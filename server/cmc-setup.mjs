#!/usr/bin/env node
// CoinMarketCap API key for the crypto Fear & Greed job (server/integrations/hub-sentiment.mjs; docs/KEYS.md §4d).
// Optional: without a key the job uses CMC's Keyless Public API (same numbers, shared IP rate limit).
// On the VPS:  sudo /opt/node24/bin/node /var/www/backcomtrader/api/cmc-setup.mjs
// Local dev:   node server/cmc-setup.mjs            (writes server/.env)
// Options:     --file=/path/api.env  --no-restart  --help
//
// What it does:
//   1. asks for the CoinMarketCap API key (hidden input; Enter keeps the current one);
//   2. checks it with GET /v1/key/info (plan + credits used) and GET /v3/fear-and-greed/latest (1 credit);
//   3. writes CMC_API_KEY to the env file (mode 600, every other key kept) and restarts backcomtrader-api when run as root.
// The key is never printed, logged or echoed (only its last 4 characters).
import { readFileSync, writeFileSync, chmodSync, mkdirSync, accessSync, constants, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseEnv, quoteEnv, SYSTEM_ENV_FILE, LOCAL_ENV_FILE } from './lib/config.mjs';

export const CMC_HOST = 'https://pro-api.coinmarketcap.com';
export const HELP = `CoinMarketCap API key for the BackComTrader Fear & Greed index (optional).

Usage:  sudo /opt/node24/bin/node /var/www/backcomtrader/api/cmc-setup.mjs [options]
        (local: node server/cmc-setup.mjs)

You will be asked for the CoinMarketCap API key (input hidden; free Basic plan at
https://pro.coinmarketcap.com/signup → Dashboard → API Key → Copy). The key is checked with
GET /v1/key/info and one Fear & Greed request (1 credit). Writes CMC_API_KEY to
/etc/backcomtrader/api.env (mode 600, other keys kept) and restarts backcomtrader-api.
The server then spends about 3 000 of the 10 000 monthly credits. The key is never printed.

Options:
  --file=PATH       env file to write (default /etc/backcomtrader/api.env, else server/.env)
  --no-restart      do not restart backcomtrader-api
  --help            this text
`;

// CMC keys are UUIDs (8-4-4-4-12 hex); accept any similar opaque string.
export const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9-]{19,79}$/;
export const last4 = (s) => '…' + String(s || '').slice(-4);
/** Remove the key from any text before it is shown. */
export const scrub = (text, key) => {
  let t = String(text ?? '');
  if (key && key.length >= 8) t = t.split(key).join('<key>');
  return t.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<key>');
};

async function cmcGet(fetchImpl, key, path) {
  const r = await fetchImpl(CMC_HOST + path, { headers: { 'X-CMC_PRO_API_KEY': key, Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
  let j = null; try { j = JSON.parse(await r.text()); } catch { /* not JSON */ }
  const code = j?.status ? String(j.status.error_code ?? '0') : '';
  if (!r.ok || code !== '0') {
    const msg = j?.status?.error_message ? `: ${j.status.error_message}` : '';
    const e = new Error(r.status === 401 || r.status === 403 ? `CoinMarketCap rejected the key (HTTP ${r.status}${msg}): copy it again from pro.coinmarketcap.com → API Key` : `CoinMarketCap HTTP ${r.status}${msg}`);
    e.status = r.status; throw e;
  }
  return j.data;
}

/** Check a key. Returns { plan: { limit, used, left } | null, fng: { value, cls, at } }. */
export async function verifyCmc({ key, fetchImpl = globalThis.fetch }) {
  const info = await cmcGet(fetchImpl, key, '/v1/key/info');
  const m = info?.usage?.current_month || {}, p = info?.plan || {};
  const plan = Number.isFinite(+p.credit_limit_monthly) ? { limit: +p.credit_limit_monthly, used: +m.credits_used || 0, left: Number.isFinite(+m.credits_left) ? +m.credits_left : null } : null;
  const d = await cmcGet(fetchImpl, key, '/v3/fear-and-greed/latest');
  return { plan, fng: { value: d.value, cls: d.value_classification, at: d.update_time } };
}

/** Write CMC_API_KEY into the env file body (other lines kept) with mode 600. */
export function writeCmcEnv(target, key, fs = { readFileSync, writeFileSync, chmodSync, mkdirSync }) {
  fs.mkdirSync(dirname(target), { recursive: true, mode: 0o750 });
  let existing = '';
  try { existing = fs.readFileSync(target, 'utf8'); } catch { /* new file */ }
  let done = false;
  const body = (existing ? existing.split(/\r?\n/) : []).map((line) => {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (m && m[1] === 'CMC_API_KEY') { done = true; return `CMC_API_KEY=${quoteEnv(key)}`; }
    return line;
  });
  while (body.length && body.at(-1) === '') body.pop();
  if (!done) body.push(`CMC_API_KEY=${quoteEnv(key)}`);
  fs.writeFileSync(target, body.join('\n') + '\n', { mode: 0o600 });
  try { fs.chmodSync(target, 0o600); } catch { /* Windows */ }
}

/** The whole flow with injectable I/O (tests). Returns the exit code. */
export async function runSetup({ args = [], read, out, fetchImpl = globalThis.fetch, target, fs, isRoot = false, restart = null, isTTY = true }) {
  const flag = (n) => args.includes(n);
  if (flag('--help') || flag('-h')) { out(HELP); return 0; }
  let current = {};
  try { current = parseEnv((fs?.readFileSync || readFileSync)(target, 'utf8')); } catch { /* new file */ }
  out('\nBackComTrader CoinMarketCap (Fear & Greed) setup');
  out(`Config file: ${target}\n`);

  let key = '';
  for (;;) {
    const v = String(await read(`CMC_API_KEY (CoinMarketCap API key, hidden)${current.CMC_API_KEY ? ' [Enter = keep current]' : ''}: `, true)).trim();
    key = v || current.CMC_API_KEY || '';
    if (KEY_RE.test(key)) break;
    out('  ! That does not look like a CoinMarketCap API key (pro.coinmarketcap.com → Dashboard → API Key → Copy).');
    if (!isTTY) return 1;
  }
  let res;
  try { res = await verifyCmc({ key, fetchImpl }); } catch (e) { out(`  ! ${scrub(e.message, key)}. Nothing was written.`); return 1; }
  out(`ok: key ${last4(key)}${res.plan ? `, plan ${res.plan.limit} credits/month (${res.plan.used} used this month)` : ''}, Fear & Greed now ${res.fng.value} (${res.fng.cls})`);

  writeCmcEnv(target, key, fs);
  out(`Wrote CMC_API_KEY to ${target} (mode 600; other keys unchanged).`);
  if (!flag('--no-restart') && isRoot && restart) {
    try { out(await restart()); } catch (e) { out(`  ! Could not restart backcomtrader-api (${scrub(e.message, key)}). Run: sudo systemctl restart backcomtrader-api`); }
  } else if (target === SYSTEM_ENV_FILE) out('Restart the API to load the key: sudo systemctl restart backcomtrader-api');
  out('Done. The Fear & Greed job uses the key from its next run (≤ 15 min; /data/sentiment/fear-greed.json "api": "key").\n');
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
    try { const r = await fetch(`http://127.0.0.1:${port}/api/health`); if (r.ok) return 'backcomtrader-api restarted.'; } catch { /* starting */ }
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

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('cmc-setup.mjs')) {
  main().then((code) => process.exit(code || 0), (e) => { console.error(scrub(e?.message || e)); process.exit(1); });
}
