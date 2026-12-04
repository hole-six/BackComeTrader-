#!/usr/bin/env node
// OANDA v20 data feed setup for the chart relay (docs/KEYS.md "OANDA (chart gold/FX)"). On the VPS:
//   sudo /opt/node24/bin/node /var/www/backcomtrader/api/oanda-setup.mjs
// Local dev:  node server/oanda-setup.mjs            (writes server/.env)
// Options:    --file=/path/api.env  --env=practice|live  --no-restart  --help
//
// What it does:
//   1. asks for the OANDA personal access token (hidden input; Enter keeps the current one) and the environment
//      (practice = fxTrade Practice / demo, the default; live = fxTrade);
//   2. finds the account id with GET /v3/accounts (asks which one when the token sees several);
//   3. test-fetches the XAU_USD price (GET /v3/accounts/{id}/pricing);
//   4. writes OANDA_API_TOKEN, OANDA_ACCOUNT_ID, OANDA_ENV to the env file (mode 600, every other key kept) and restarts
//      backcomtrader-api when run as root.
// The token is never printed, logged or echoed; the account id is shown as its last 4 characters only.
import { readFileSync, writeFileSync, chmodSync, mkdirSync, accessSync, constants, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseEnv, quoteEnv, SYSTEM_ENV_FILE, LOCAL_ENV_FILE } from './lib/config.mjs';
import { OANDA_HOSTS } from './lib/market/oanda.mjs';

export const HELP = `OANDA data feed setup for the BackComTrader chart (XAUUSD, XAGUSD, FX pairs, OANDA CFDs).

Usage:  sudo /opt/node24/bin/node /var/www/backcomtrader/api/oanda-setup.mjs [options]
        (local: node server/oanda-setup.mjs)

You will be asked for the OANDA personal access token (input hidden; from oanda.com > My Account >
Manage API Access) and the environment (practice = fxTrade Practice / demo, default; live).
The account id is found automatically. Writes OANDA_API_TOKEN, OANDA_ACCOUNT_ID, OANDA_ENV to
/etc/backcomtrader/api.env (mode 600, other keys kept) and restarts backcomtrader-api.
The token is never printed.

Options:
  --file=PATH       env file to write (default /etc/backcomtrader/api.env, else server/.env)
  --env=practice|live   skip the environment question
  --no-restart      do not restart backcomtrader-api
  --help            this text
`;

// Personal access tokens look like <32 hex>-<32 hex>; accept any similar opaque string.
export const TOKEN_RE = /^[A-Za-z0-9][A-Za-z0-9-]{19,199}$/;
export const ACCOUNT_RE = /^\d{3}-\d{3}-\d{4,12}-\d{3}$/;
export const last4 = (s) => '…' + String(s || '').slice(-4);

/** Remove the token from any text before it is shown. */
export const scrub = (text, token) => {
  let t = String(text ?? '');
  if (token && token.length >= 8) t = t.split(token).join('<token>');
  return t.replace(/[0-9a-f]{32}-[0-9a-f]{32}/gi, '<token>').replace(/Bearer\s+\S+/gi, 'Bearer <token>');
};

async function oandaGet(fetchImpl, env, token, path) {
  const r = await fetchImpl(OANDA_HOSTS[env].api + path, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Accept-Datetime-Format': 'UNIX' }, signal: AbortSignal.timeout(15_000) });
  let j = null; try { j = JSON.parse(await r.text()); } catch { /* not JSON */ }
  if (!r.ok) {
    const e = new Error(r.status === 401 || r.status === 403 ? `OANDA rejected the token (HTTP ${r.status}): check it was created for the ${env} environment and pasted whole` : `OANDA HTTP ${r.status}${j?.errorMessage ? ': ' + j.errorMessage : ''}`);
    e.status = r.status; throw e;
  }
  return j || {};
}

/**
 * Check a token against OANDA, pick the account, test-price XAU_USD. Returns {accountId, env, xau: {bid, ask} | null}.
 * `pick(accounts)` chooses when the token sees several accounts.
 */
export async function verifyOanda({ token, env = 'practice', fetchImpl = globalThis.fetch, pick = async (a) => a[0] }) {
  if (!OANDA_HOSTS[env]) throw new Error('env must be practice or live');
  const acc = await oandaGet(fetchImpl, env, token, '/v3/accounts');
  const ids = (acc.accounts || []).map((a) => String(a.id || '')).filter((id) => ACCOUNT_RE.test(id));
  if (!ids.length) throw new Error(`no ${env} account is visible to this token`);
  const accountId = ids.length === 1 ? ids[0] : await pick(ids);
  if (!ids.includes(accountId)) throw new Error('no account chosen');
  let xau = null;
  try {
    const p = await oandaGet(fetchImpl, env, token, `/v3/accounts/${encodeURIComponent(accountId)}/pricing?instruments=XAU_USD`);
    const row = (p.prices || [])[0];
    const bid = +(row?.bids?.[0]?.price ?? row?.closeoutBid), ask = +(row?.asks?.[0]?.price ?? row?.closeoutAsk);
    if (bid > 0 && ask > 0) xau = { bid, ask };
  } catch (e) { if (e.status === 401 || e.status === 403) throw e; } // XAU_USD not offered on this account: FX still works
  return { accountId, env, xau };
}

/** Write the OANDA_* keys into the env file body (other lines kept) with mode 600. */
export function writeOandaEnv(target, { token, accountId, env }, fs = { readFileSync, writeFileSync, chmodSync, mkdirSync }) {
  const v = { OANDA_API_TOKEN: token, OANDA_ACCOUNT_ID: accountId, OANDA_ENV: env };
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

/** The whole flow with injectable I/O (tests). Returns the exit code. */
export async function runSetup({ args = [], read, out, fetchImpl = globalThis.fetch, target, fs, isRoot = false, restart = null, isTTY = true }) {
  const flag = (n) => args.includes(n);
  const opt = (n) => (args.find((a) => a.startsWith(n + '=')) || '').slice(n.length + 1);
  if (flag('--help') || flag('-h')) { out(HELP); return 0; }
  let current = {};
  try { current = parseEnv((fs?.readFileSync || readFileSync)(target, 'utf8')); } catch { /* new file */ }
  out('\nBackComTrader OANDA data feed setup');
  out(`Config file: ${target}\n`);

  let token = '';
  for (;;) {
    const v = String(await read(`OANDA_API_TOKEN (personal access token, hidden)${current.OANDA_API_TOKEN ? ' [Enter = keep current]' : ''}: `, true)).trim();
    token = v || current.OANDA_API_TOKEN || '';
    if (TOKEN_RE.test(token)) break;
    out('  ! That does not look like an OANDA token (oanda.com > My Account > Manage API Access > Generate).');
    if (!isTTY) return 1;
  }
  let env = opt('--env');
  if (!env) {
    const cur = current.OANDA_ENV === 'live' ? 'live' : 'practice';
    const a = String(await read(`Environment: practice (fxTrade Practice / demo) or live [${cur}]: `)).trim().toLowerCase();
    env = !a ? cur : a.startsWith('l') ? 'live' : a.startsWith('p') || a === 'demo' ? 'practice' : '';
  }
  if (!OANDA_HOSTS[env]) { out('  ! Environment must be "practice" or "live". Nothing was written.'); return 1; }

  let res;
  try {
    res = await verifyOanda({ token, env, fetchImpl, pick: async (ids) => {
      out(`  This token sees ${ids.length} ${env} accounts:`);
      ids.forEach((id, i) => out(`   ${i + 1}. account ${last4(id)}`));
      const n = Number(String(await read('  Use which? (number, Enter = 1): ')).trim() || 1);
      return ids[n - 1];
    } });
  } catch (e) {
    out(`  ! ${scrub(e.message, token)}. Nothing was written.`);
    return 1;
  }
  out(`ok: account ${last4(res.accountId)} (${env}), XAU_USD bid/ask ${res.xau ? `${res.xau.bid}/${res.xau.ask}` : 'not offered on this account (FX pairs still work)'}`);

  writeOandaEnv(target, { token, accountId: res.accountId, env }, fs);
  out(`Wrote OANDA_API_TOKEN, OANDA_ACCOUNT_ID, OANDA_ENV to ${target} (mode 600; other keys unchanged).`);

  if (!flag('--no-restart') && isRoot && restart) {
    try { out(await restart()); } catch (e) { out(`  ! Could not restart backcomtrader-api (${scrub(e.message, token)}). Run: sudo systemctl restart backcomtrader-api`); }
  } else if (target === SYSTEM_ENV_FILE) out('Restart the API to load the keys: sudo systemctl restart backcomtrader-api');
  out('Done. The chart picks OANDA for XAUUSD, XAGUSD and FX within a minute (legend: "OANDA · trực tiếp").\n');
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
    try { const h = await (await fetch(`http://127.0.0.1:${port}/api/health`)).json(); if (h?.data?.oanda === 'configured') return 'backcomtrader-api restarted: /api/health reports oanda "configured".'; } catch { /* starting */ }
  }
  return '! backcomtrader-api did not report oanda "configured" yet: check `journalctl -u backcomtrader-api -n 50`.';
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

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('oanda-setup.mjs')) {
  main().then((code) => process.exit(code || 0), (e) => { console.error(scrub(e?.message || e)); process.exit(1); });
}
