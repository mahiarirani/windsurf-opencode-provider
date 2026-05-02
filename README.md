# windsurf-opencode-provider

Use your Windsurf subscription as a model provider in [opencode](https://opencode.ai), via the [WindsurfAPI](https://github.com/dwgx/WindsurfAPI) OpenAI-compatible proxy.

## What this does

1. Runs the WindsurfAPI proxy locally in Docker (exposes `http://localhost:3003`).
2. You log in to your Windsurf account once through the proxy's dashboard.
3. A small Node script fetches the live model list from the proxy and emits an opencode provider block.
4. You drop that block into `~/.config/opencode/opencode.json` and pick Windsurf models in opencode.

## Prerequisites

- Docker + Docker Compose
- Node.js 20+ (for the generator script)
- An active Windsurf account

## 1. Configure environment

Copy the example env file and adjust if you want non-default credentials:

```bash
cp .env.example .env
```

`.env` defines:

- `API_KEY` &mdash; bearer token clients (opencode, curl) use to talk to the proxy. Default: `sk-ws-demo`.
- `DASHBOARD_PASSWORD` &mdash; password for the proxy's web dashboard. Default: `password`.

Change both before exposing the proxy beyond `localhost`.

## 2. Start the proxy

```bash
docker compose up -d
```

The proxy is now reachable at `http://localhost:3003`. Persistent state (auth, telemetry) lives under `./.docker-data/` and survives restarts.

## 3. Log in to Windsurf through the dashboard

The proxy needs a logged-in Windsurf session before it can serve models.

1. Open <http://localhost:3003/dashboard> in your browser.
2. Sign in to the dashboard with the `DASHBOARD_PASSWORD` from your `.env`.
3. Follow the dashboard's "Login to Windsurf" / account flow to authenticate your Windsurf account.
Detailed, up-to-date login steps (including device-code flow and troubleshooting) live in the upstream project &mdash; see the [WindsurfAPI English README](https://github.com/dwgx/WindsurfAPI/blob/master/README.en.md) for specifics.

Verify the proxy can list models:

```bash
curl -s http://localhost:3003/v1/models -H "Authorization: Bearer sk-ws-demo" | head
```

(Replace `sk-ws-demo` with your `API_KEY` if you changed it.)

## 4. Generate the opencode provider block

```bash
node gen-opencode-models.js
```

This emits the `"windsurf": { ... }` property, ready to paste into an existing `provider` block in `opencode.json`.

Flags:

- `--base-url <url>` &mdash; default `http://localhost:3003/v1`.
- `--api-key <key>` &mdash; default `sk-ws-demo` (must match `API_KEY` in `.env`).
- `--provider-key <key>` / `--provider-name <name>` &mdash; customize the opencode provider id and display name.
- `-o <path>` &mdash; write to a file instead of stdout.

## 5. Wire it into opencode

Edit `~/.config/opencode/opencode.json` and add the generated block under `provider`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "provider": {
    "windsurf": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "Windsurf",
      "options": {
        "baseURL": "http://localhost:3003/v1",
        "apiKey": "sk-ws-demo"
      },
      "models": {
        "claude-4.5-sonnet": { "name": "Claude 4.5 Sonnet" },
        "gpt-5.1-fast":      { "name": "GPT 5.1 Fast" }
      }
    }
  }
}
```

Replace the `models` map with the one produced in step 4 (it will include every model your Windsurf plan exposes).

Restart opencode &mdash; Windsurf models now appear in the model picker.

## Updating the model list

Whenever Windsurf adds new models, `docker compose pull && docker compose up -d` and then re-run step 4 to replace the `models` block in `opencode.json`.

## Stopping the proxy

```bash
docker compose down
```

## Notes

State in `./.docker-data/` is preserved, so your Windsurf login persists across restarts.
