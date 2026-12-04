#!/usr/bin/env node
// Optional AI summary for the macro outlook (chart hub Phân tích → Vĩ mô; docs/KEYS.md "Claude API (AI macro summary)").
// On the VPS:  sudo /opt/node24/bin/node /var/www/backcomtrader/api/ai-setup.mjs
// Local dev:   node server/ai-setup.mjs            (writes server/.env)
// Options:     --file=/path/api.env  --model=<id>  --budget=<USD per month>  --no-restart  --help
//
// What it does:
//   1. asks for the Anthropic API key (hidden input; Enter keeps the current one), the model (default claude-sonnet-5-5)
//      and the monthly budget in USD (default 10);
//   2. checks the key with a free call (GET /v1/models/<model>: no tokens are billed);
//   3. writes ANTHROPIC_API_KEY, OUTLOOK_AI_MODEL, OUTLOOK_AI_BUDGET_USD to the env file (mode 600, every other key kept)
//      and restarts backcomtrader-api when run as root.
// The key is never printed, logged or echoed (only its last 4 characters). Without a key the outlook keeps its
// rule-based text; with one, each run asks the model for the headline + summary only and falls back on any failure.
import { readFileSync, writeFileSync, chmodSync, mkdirSync, accessSync, constants, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseEnv, quoteEnv, SYSTEM_ENV_FILE, LOCAL_ENV_FILE } from './lib/config.mjs';
import { DEFAULT_MODEL, DEFAULT_BUDGET_USD, PRICES } from './lib/outlook/ai.mjs';

export const HELP = `AI summary setup for the BackComTrader macro outlook (Claude API).

Usage:  sudo /opt/node24/bin/node /var/www/backcomtrader/api/ai-setup.mjs [options]
        (local: node server/ai-setup.mjs)

You will be asked for the Anthropic API key (input hidden; from console.anthropic.com > Settings > API keys),
the model (default ${DEFAULT_MODEL}) and a monthly budget in USD (default ${DEFAULT_BUDGET_USD}; the server stops
calling the API for the rest of the month once it is reached). The key is checked with a free request.
Writes ANTHROPIC_API_KEY, OUTLOOK_AI_MODEL, OUTLOOK_AI_BUDGET_USD to /etc/backcomtrader/api.env (mode 600,
other keys kept) and restarts backcomtrader-api. The key is never printed.

Options:
  --file=PATH       env file to write (default /etc/backcomtrader/api.env, else server/.env)
  --model=ID        skip the model question
  --budget=USD      skip the budget question
  --no-restart      do not restart backcomtrader-api
  --help            this text
`;

export const KEY_RE = /^sk-[A-Za-z0-9_-]{20,300}$/;
export const last4 = (s) => '…' + String(s || '').slice(-4);
/** Remove the key from any text before it is shown. */
export const scrub = (text, key) => {
  let t = String(text ?? '');
  if (key && key.length >= 8) t = t.split(key).join('<key>');
  return t.replace(/sk-[A-Za-z0-9_-]{20,}/g, '<key>');
};

/** Check the key + model with the free models endpoint. Returns { model, name }. */
export async function verifyKey({ key, model, fetchImpl }) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: key, maxRetries: 1, timeout: 20_000, ...(fetchImpl ? { fetch: fetchImpl } : {}) });
  try {
    const m = await client.models.retrieve(model);
    return { model: m.id || model, name: m.display_name || m.id || model };
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e?.status === 401) throw new Error('Anthropic rejected the key (HTTP 401): check it was pasted whole and is not revoked');
    if (e instanceof Anthropic.PermissionDeniedError || e?.status === 403) throw new Error('the key has no access to the API (HTTP 403): check the workspace / billing in the Console');
    if (e instanceof Anthropic.NotFoundError || e?.status === 404) throw new Error(`model "${model}" is not available to this key (HTTP 404)`);
    throw new Error(`Anthropic API check failed: ${e?.status ? 'HTTP ' + e.status + ' ' : ''}${e?.message || e}`);
  }
}

/** Write the keys into the env file body (other lines kept) with mode 600. */
export function writeAiEnv(target, v, fs = { readFileSync, writeFileSync, chmodSync, mkdirSync }) {
  fs.mkdirSync(dirname(target), { recursive: true, mode: 0o750 });
  let existing = '';
  try { existing = fs.readFileSync(target, 'utf8'); } catch { /* new file */ }
  const done = new Set();
  const body = (existing ? existing.split(/\r?\n/) : []).map((line) => {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (m && m[1] in v) { done.add(m[1]); return `${m[1]}=${quoteEnv(v[m[1]])}`; }
    return line;
  });
  while (body.length && body.at(-1) === '') body.pop();
  for (const k of Object.keys(v)) if (!done.has(k)) body.push(`${k}=${quoteEnv(v[k])}`);
  fs.writeFileSync(target, body.join('\n') + '\n', { mode: 0o600 });
  try { fs.chmodSync(target, 0o600); } catch { /* Windows */ }
}

/** Rough monthly cost: 6 assets × (2 scheduled + ~0.5 release-triggered) runs a day × 30 days, ≈ 3 000 in / 800 out tokens. */
export function monthlyEstimate(model) {
  const [pi, po] = PRICES[model] || [10, 50];
  const calls = 6 * 2.5 * 30;
  return { calls, usd: calls * (3000 * pi + 800 * po) / 1e6 };
}

/** The whole flow with injectable I/O (tests). Returns the exit code. */
export async function runSetup({ args = [], read, out, fetchImpl, target, fs, isRoot = false, restart = null, isTTY = true }) {
  const flag = (n) => args.includes(n);
  const opt = (n) => (args.find((a) => a.startsWith(n + '=')) || '').slice(n.length + 1);
  if (flag('--help') || flag('-h')) { out(HELP); return 0; }
  let current = {};
  try { current = parseEnv((fs?.readFileSync || readFileSync)(target, 'utf8')); } catch { /* new file */ }
  out('\nBackComTrader AI summary setup (Claude API)');
  out(`Config file: ${target}\n`);

  let key = '';
  for (;;) {
    const v = String(await read(`ANTHROPIC_API_KEY (hidden)${current.ANTHROPIC_API_KEY ? ' [Enter = keep current]' : ''}: `, true)).trim();
    key = v || current.ANTHROPIC_API_KEY || '';
    if (KEY_RE.test(key)) break;
    out('  ! That does not look like an Anthropic API key (console.anthropic.com > Settings > API keys > Create key).');
    if (!isTTY) return 1;
  }
  let model = opt('--model');
  if (!model) model = String(await read(`Model [${current.OUTLOOK_AI_MODEL || DEFAULT_MODEL}]: `)).trim() || current.OUTLOOK_AI_MODEL || DEFAULT_MODEL;
  if (!/^[a-z0-9][a-z0-9.-]{2,60}$/.test(model)) { out('  ! Model id looks wrong. Nothing was written.'); return 1; }
  let budget = opt('--budget');
  if (!budget) budget = String(await read(`Monthly budget in USD [${current.OUTLOOK_AI_BUDGET_USD || DEFAULT_BUDGET_USD}]: `)).trim() || current.OUTLOOK_AI_BUDGET_USD || String(DEFAULT_BUDGET_USD);
  if (!(Number(budget) >= 0 && Number(budget) <= 1000)) { out('  ! Budget must be a number of USD between 0 and 1000. Nothing was written.'); return 1; }

  let res;
  try { res = await verifyKey({ key, model, fetchImpl }); } catch (e) { out(`  ! ${scrub(e.message, key)}. Nothing was written.`); return 1; }
  const est = monthlyEstimate(res.model);
  out(`ok: key ${last4(key)} works, model ${res.name} (${res.model}). Expected use ≈ ${est.calls} calls ≈ ${est.usd.toFixed(2)} USD/month (cap ${Number(budget)} USD).`);

  writeAiEnv(target, { ANTHROPIC_API_KEY: key, OUTLOOK_AI_MODEL: res.model, OUTLOOK_AI_BUDGET_USD: String(Number(budget)) }, fs);
  out(`Wrote ANTHROPIC_API_KEY, OUTLOOK_AI_MODEL, OUTLOOK_AI_BUDGET_USD to ${target} (mode 600; other keys unchanged).`);
  if (!flag('--no-restart') && isRoot && restart) {
    try { out(await restart()); } catch (e) { out(`  ! Could not restart backcomtrader-api (${scrub(e.message, key)}). Run: sudo systemctl restart backcomtrader-api`); }
  } else if (target === SYSTEM_ENV_FILE) out('Restart the API to load the key: sudo systemctl restart backcomtrader-api');
  out('Done. The next outlook run (08:00 / 15:30 ICT or after a high-impact US release) writes the AI summary, labelled "Tóm tắt do AI viết từ dữ liệu".');
  out('Turn it off any time: set OUTLOOK_AI=off (or delete ANTHROPIC_API_KEY) in the env file and restart.\n');
  return 0;
}

// ------------------------------------------------------------------------------------------------ CLI wiring
const { stdin, stdout } = process;
const pipedLines = [];
let pipedEnded = false;
const pipedWaiters = [];
function initPiped() {
  if (stdin.isTTY) return;
  let buf = '';
  stdin.setEncoding('utf8');
  stdin.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) { pipedLines.push(buf.slice(0, i).replace(/\r$/, '')); buf = buf.slice(i + 1); }
    while (pipedWaiters.length && pipedLines.length) pipedWaiters.shift()(pipedLines.shift());
  });
  stdin.on('end', () => {
    if (buf) pipedLines.push(buf);
    pipedEnded = true;
    while (pipedWaiters.length) pipedWaiters.shift()(pipedLines.shift() ?? '');
  });
}
function readPiped(q) {
  stdout.write(q);
  return new Promise((resolve) => {
    if (pipedLines.length) return resolve(pipedLines.shift());
    if (pipedEnded) return resolve('');
    pipedWaiters.push(resolve);
  }).then((v) => { stdout.write('\n'); return v; });
}
function readTty(q, mask) {
  return new Promise((resolve) => {
    stdout.write(q);
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.resume();
    const val = [];
    const finish = () => { stdin.off('data', onData); stdin.setRawMode(false); stdin.pause(); stdout.write('\n'); resolve(val.join('')); };
    const onData = (chunk) => {
      for (const ch of chunk.replace(/\u001b\[[0-9;]*[A-Za-z~]/g, '')) {
        if (ch === '\r' || ch === '\n') return finish();
        if (ch === '\u0003') { stdout.write('\n'); process.exit(130); }
        if (ch === '\u007f' || ch === '\b') { if (val.length) { val.pop(); stdout.write('\b \b'); } continue; }
        if (ch < ' ') continue;
        val.push(ch);
        stdout.write(mask ? '*' : ch);
      }
    };
    stdin.on('data', onData);
  });
}

function defaultTarget(args) {
  const f = (args.find((a) => a.startsWith('--file=')) || '').slice(7);
  if (f) return f;
  if (process.env.CONFIG_FILE) return process.env.CONFIG_FILE;
  if (process.platform !== 'win32') {
    try { if (existsSync(SYSTEM_ENV_FILE)) { accessSync(SYSTEM_ENV_FILE, constants.W_OK); return SYSTEM_ENV_FILE; } } catch { /* not root */ }
    if (existsSync(SYSTEM_ENV_FILE)) { stdout.write(`! ${SYSTEM_ENV_FILE} exists but is not writable: run with sudo.\n`); process.exit(1); }
  }
  return LOCAL_ENV_FILE;
}

async function restartApi(port) {
  execFileSync('systemctl', ['restart', 'backcomtrader-api'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    try { const h = await (await fetch(`http://127.0.0.1:${port}/api/health`)).json(); if (h?.ok !== false) return 'backcomtrader-api restarted.'; } catch { /* starting */ }
  }
  return '! backcomtrader-api did not answer /api/health yet: check `journalctl -u backcomtrader-api -n 50`.';
}

async function main() {
  const args = process.argv.slice(2);
  const out = (s = '') => stdout.write(s + '\n');
  if (args.includes('--help') || args.includes('-h')) { out(HELP); return 0; }
  initPiped();
  const target = defaultTarget(args);
  let port = '4700';
  try { port = parseEnv(readFileSync(target, 'utf8')).PORT || port; } catch { /* new file */ }
  const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
  return runSetup({
    args, out, target, isRoot: isRoot && target === SYSTEM_ENV_FILE, isTTY: !!stdin.isTTY,
    read: (q, mask = false) => (stdin.isTTY ? readTty(q, mask) : readPiped(q)),
    restart: () => restartApi(port),
  });
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('ai-setup.mjs')) {
  main().then((code) => process.exit(code || 0), (e) => { console.error(scrub(e?.message || e)); process.exit(1); });
}
