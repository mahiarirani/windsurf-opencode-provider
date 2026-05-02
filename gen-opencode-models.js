#!/usr/bin/env node
/**
 * Generate an OpenCode provider config from WindsurfAPI's OpenAI-compatible
 * model list.
 *
 * Usage:
 *   node scripts/gen-opencode-models.js
 *   node scripts/gen-opencode-models.js --output opencode-windsurf.json
 */

import { writeFileSync } from 'node:fs';

const DEFAULT_BASE_URL = 'http://localhost:3003/v1';
const DEFAULT_API_KEY = 'sk-ws-demo';

const TOKEN_LABELS = new Map([
  ['api', 'API'],
  ['claude', 'Claude'],
  ['codex', 'Codex'],
  ['deepseek', 'DeepSeek'],
  ['gemini', 'Gemini'],
  ['glm', 'GLM'],
  ['gpt', 'GPT'],
  ['grok', 'Grok'],
  ['kimi', 'Kimi'],
  ['ocr', 'OCR'],
  ['oss', 'OSS'],
  ['qwen', 'Qwen'],
  ['swe', 'SWE'],
  ['tts', 'TTS'],
  ['ui', 'UI'],
  ['vl', 'VL'],
]);

function parseArgs(argv) {
  const opts = {
    baseURL: DEFAULT_BASE_URL,
    apiKey: DEFAULT_API_KEY,
    providerKey: 'windsurf',
    providerName: 'Windsurf',
    output: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    }

    const next = argv[i + 1];
    if (!next || next.startsWith('--')) {
      throw new Error(`Missing value for ${arg}`);
    }

    if (arg === '--base-url') opts.baseURL = next;
    else if (arg === '--api-key') opts.apiKey = next;
    else if (arg === '--provider-key') opts.providerKey = next;
    else if (arg === '--provider-name') opts.providerName = next;
    else if (arg === '--output' || arg === '-o') opts.output = next;
    else throw new Error(`Unknown option: ${arg}`);
    i += 1;
  }

  opts.baseURL = opts.baseURL.replace(/\/+$/, '');
  return opts;
}

function printHelp() {
  console.log(`Generate an OpenCode Windsurf provider config.

Options:
  --base-url <url>       OpenAI-compatible base URL (default: ${DEFAULT_BASE_URL})
  --api-key <key>        API key written into the config (default: ${DEFAULT_API_KEY})
  --provider-key <key>   Provider key in the generated object (default: windsurf)
  --provider-name <name> Provider display name (default: Windsurf)
  --output, -o <path>    Write output to a file instead of stdout
  --help, -h             Show this help
`);
}

function modelsURL(baseURL) {
  return new URL(`${baseURL}/models`);
}

async function fetchModelList({ baseURL, apiKey }) {
  const response = await fetch(modelsURL(baseURL), {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`GET ${response.url} failed with ${response.status}: ${body}`);
  }

  const payload = await response.json();
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.data)) return payload.data;
  throw new Error('Expected /v1/models to return an array or an object with a data array');
}

function formatToken(token) {
  const lower = token.toLowerCase();
  const label = TOKEN_LABELS.get(lower);
  if (label) return label;
  if (/^[a-z]{1,3}\d/.test(lower)) return lower.toUpperCase();
  if (/^\d/.test(lower)) return token;
  return lower[0].toUpperCase() + lower.slice(1);
}

function mergeVersionTokens(tokens) {
  const out = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (/^\d+$/.test(tok)) {
      const prev = out[out.length - 1];
      if (prev && /\d$/.test(prev)) {
        // Attach to previous token ending in a digit: k2 + 6 -> k2.6
        out[out.length - 1] = `${prev}.${tok}`;
      } else {
        const run = [tok];
        while (i + 1 < tokens.length && /^\d+$/.test(tokens[i + 1])) {
          run.push(tokens[i + 1]);
          i += 1;
        }
        out.push(run.join('.'));
      }
    } else {
      out.push(tok);
    }
  }
  return out;
}

function formatModelName(id) {
  const tokens = id.split(/[-_]+/).filter(Boolean);
  return mergeVersionTokens(tokens).map(formatToken).join(' ');
}

function modelName(model, id) {
  if (model && typeof model.name === 'string' && model.name.trim()) return model.name.trim();
  if (model && typeof model.display_name === 'string' && model.display_name.trim()) {
    return model.display_name.trim();
  }
  return formatModelName(id);
}

function buildModels(models) {
  const entries = {};
  for (const model of models) {
    const id = typeof model === 'string' ? model : model?.id;
    if (typeof id !== 'string' || !id.trim() || entries[id]) continue;
    entries[id] = { name: modelName(model, id) };
  }
  return entries;
}

function buildConfig(opts, models) {
  return {
    [opts.providerKey]: {
      npm: '@ai-sdk/openai-compatible',
      name: opts.providerName,
      options: {
        baseURL: opts.baseURL,
        apiKey: opts.apiKey,
      },
      models,
    },
  };
}

function stringifyConfig(config, { providerKey }) {
  return `${JSON.stringify(providerKey)}: ${JSON.stringify(config[providerKey], null, 2)}\n`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const list = await fetchModelList(opts);
  const models = buildModels(list);
  const config = buildConfig(opts, models);
  const output = stringifyConfig(config, opts);

  if (opts.output) {
    writeFileSync(opts.output, output, 'utf8');
    console.error(`Wrote ${Object.keys(models).length} models to ${opts.output}`);
    return;
  }

  process.stdout.write(output);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
