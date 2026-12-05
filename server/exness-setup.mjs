#!/usr/bin/env node
// Exness Partnership API setup (docs/KEYS.md §5.2, docs/research/exness-api/README.md). On the VPS:
//   sudo /opt/node24/bin/node /var/www/backcomtrader/api/exness-setup.mjs
// Local dev:  node server/exness-setup.mjs            (writes server/.env)
// Options:    --file=/path/api.env  --base=https://host  --expires=YYYY-MM-DD  --no-test  --no-restart  --help
//
// What it does:
//   1. asks (hidden) for the API key id shown in Key Management and the PRIVATE signing key: paste the 128 hex characters
//      Exness generated ("Tạo khóa cho tôi"), paste a PEM block (several lines, ends at -----END …-----), or type the path
//      of the downloaded key file;
//   2. asks for the API host from the DNS widget in Key Management and the key's expiry date (for the 14-day reminder);
//   3. read-only test: default partner link, client count, latest reward day -> prints only
//      "ok: N clients, last reward date …";
//   4. writes EXNESS_PARTNER_API_KEY, EXNESS_PARTNER_API_SECRET, EXNESS_PARTNER_API_BASE, EXNESS_PARTNER_KEY_EXPIRES to
//      the env file (mode 600, every other key kept) and restarts backcomtrader-api when run as root.
// The key id and the private key are never printed, logged or echoed (input shows "*").
import { readFileSync, writeFileSync, chmodSync, mkdirSync, accessSync, constants, existsSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { homedir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { parseEnv, quoteEnv, SYSTEM_ENV_FILE, LOCAL_ENV_FILE } from './lib/config.mjs';
import { createExnessClient, parsePrivateKey, normaliseBase, scrubSecrets } from './integrations/exness-partner.mjs';

export const HELP = `Exness Partnership API setup for BackComTrader (rebate sync + account checks).

Usage:  sudo /opt/node24/bin/node /var/www/backcomtrader/api/exness-setup.mjs [options]
        (local: node server/exness-setup.mjs)

You will be asked for (input hidden):
  - the API key id (Key Management > your key "backcomtrader");
  - the private signing key: paste the 128 hex characters Exness generated, paste the PEM block,
    or type the path of the downloaded key file;
then the API host (DNS widget in Key Management) and the key's expiry date.
A read-only test call runs; only "ok: N clients, last reward date ..." is printed.
Writes EXNESS_PARTNER_API_KEY, EXNESS_PARTNER_API_SECRET, EXNESS_PARTNER_API_BASE, EXNESS_PARTNER_KEY_EXPIRES
to /etc/backcomtrader/api.env (mode 600, other keys kept) and restarts backcomtrader-api.

Options:
  --file=PATH          env file to write (default /etc/backcomtrader/api.env, else server/.env)
  --base=HOST          API host (skips the question)
  --expires=YYYY-MM-DD key expiry date (skips the question)
  --no-test            write without the test call (not recommended)
  --no-restart         do not restart backcomtrader-api
  --help               this text
`;

export const KEY_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{5,199}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Extract the private key from pasted text or a key file's content: a JSON object with private_key, a 128 (or 64) hex
 * run, or a PEM block. Returns the value to store (hex lower-case, or "b64:" + base64(PEM)) or null.
 */
export function extractSecret(text) {
  let t = String(text || '').trim();
  if (!t) return null;
  if (t.startsWith('{')) { try { const j = JSON.parse(t); t = String(j.private_key || j.privateKey || j.secret || '').trim(); } catch { /* not JSON */ } }
  const pem = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]+?-----END [A-Z ]*PRIVATE KEY-----/.exec(t);
  if (pem) return 'b64:' + Buffer.from(pem[0].replace(/\r/g, '') + '\n').toString('base64');
  const hex = /(?:^|[^0-9a-f])([0-9a-f]{128})(?:[^0-9a-f]|$)/i.exec(t) || /^([0-9a-f]{64})$/i.exec(t);
  if (hex) return hex[1].toLowerCase();
  return null;
}

/** Pasted value or a path to a key file -> {secret, fromFile} (secret null when unreadable). */
export function readSecretInput(input, fs = { readFileSync, existsSync, statSync }) {
  const v = String(input || '').trim();
  const looksPath = /^(\/|~\/|\.{1,2}\/|[A-Za-z]:[\\/])/.test(v) && !v.includes('\n') && v.length < 1024;
  if (looksPath) {
    const p = v.startsWith('~/') ? homedir() + v.slice(1) : v;
    try {
      if (!fs.existsSync(p) || fs.statSync(p).size > 64 * 1024) return { secret: null, fromFile: p };
      return { secret: extractSecret(fs.readFileSync(p, 'utf8')), fromFile: p };
    } catch { return { secret: null, fromFile: p }; }
  }
  return { secret: extractSecret(v), fromFile: null };
}

/** Write the given keys into the env file body (other lines kept) with mode 600. */
export function writeEnvKeys(target, values, fs = { readFileSync, writeFileSync, chmodSync, mkdirSync }) {
  fs.mkdirSync(dirname(target), { recursive: true, mode: 0o750 });
  let existing = '';
  try { existing = fs.readFileSync(target, 'utf8'); } catch { /* new file */ }
  const done = new Set();
  const body = (existing ? existing.split(/\r?\n/) : []).map((line) => {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (m && m[1] in values) { done.add(m[1]); return `${m[1]}=${quoteEnv(values[m[1]])}`; }
    return line;
  });
  while (body.length && body.at(-1) === '') body.pop();
  for (const k of Object.keys(values)) if (!done.has(k)) body.push(`${k}=${quoteEnv(values[k])}`);
  fs.writeFileSync(target, body.join('\n') + '\n', { mode: 0o600 });
  try { fs.chmodSync(target, 0o600); } catch { /* Windows */ }
}

/** The whole flow with injectable I/O (tests). Returns the exit code. */
export async function runSetup({ args = [], read, readSecret = read, out, fetchImpl = globalThis.fetch, target, fs, isRoot = false, restart = null, isTTY = true, now = Date.now }) {
  const flag = (n) => args.includes(n);
  const opt = (n) => (args.find((a) => a.startsWith(n + '=')) || '').slice(n.length + 1);
  if (flag('--help') || flag('-h')) { out(HELP); return 0; }
  let current = {};
  try { current = parseEnv((fs?.readFileSync || readFileSync)(target, 'utf8')); } catch { /* new file */ }
  const hidden = [];
  const safe = (s) => scrubSecrets(s, hidden);
  out('\nBackComTrader: Exness Partnership API setup');
  out(`Config file: ${target}\n`);

  let apiKey = '';
  for (;;) {
    const v = String(await read(`API key id (Key Management, hidden)${current.EXNESS_PARTNER_API_KEY ? ' [Enter = keep current]' : ''}: `, true)).trim();
    apiKey = v || current.EXNESS_PARTNER_API_KEY || '';
    if (KEY_ID_RE.test(apiKey)) break;
    out('  ! That does not look like an API key id (Key Management shows it next to the key name).');
    if (!isTTY) return 1;
  }
  hidden.push(apiKey);

  let secret = null;
  for (;;) {
    const v = String(await readSecret(`Private key: paste the 128 hex characters or the PEM block, or type the downloaded file's path (hidden)${current.EXNESS_PARTNER_API_SECRET ? ' [Enter = keep current]' : ''}: `, true));
    if (!v.trim() && current.EXNESS_PARTNER_API_SECRET) { secret = current.EXNESS_PARTNER_API_SECRET; break; }
    const r = readSecretInput(v);
    if (r.secret) {
      try { parsePrivateKey(r.secret); secret = r.secret; if (r.fromFile) out(`  key read from ${r.fromFile} (you may delete that file after this setup: shred -u <file>)`); break; } catch (e) { out(`  ! ${e.message}.`); }
    } else out(r.fromFile ? '  ! Could not read a private key from that file.' : '  ! That is not a private key (expected 128 hex characters, a PEM block or a file path).');
    if (!isTTY) return 1;
  }
  hidden.push(secret, secret.startsWith('b64:') ? secret.slice(4) : '');

  let base = normaliseBase(opt('--base'));
  while (!base) {
    const cur = current.EXNESS_PARTNER_API_BASE || '';
    const v = String(await read(`API host (DNS widget in Key Management, e.g. https://xxxx.exness.com)${cur ? ` [${cur}]` : ''}: `)).trim();
    base = normaliseBase(v || cur);
    if (!base) { out('  ! Enter the https host shown by the DNS widget (no path).'); if (!isTTY) return 1; }
  }

  let expires = opt('--expires');
  if (!expires) {
    const cur = current.EXNESS_PARTNER_KEY_EXPIRES || '';
    for (;;) {
      const v = String(await read(`Key expiry date YYYY-MM-DD (from Key Management; Enter = ${cur || 'skip'}): `)).trim();
      expires = v || cur;
      if (!expires || DATE_RE.test(expires)) break;
      out('  ! Use YYYY-MM-DD.');
      if (!isTTY) return 1;
    }
  }
  if (expires && !DATE_RE.test(expires)) { out('  ! --expires must be YYYY-MM-DD. Nothing was written.'); return 1; }

  if (!flag('--no-test')) {
    const client = createExnessClient({ env: { EXNESS_PARTNER_API_KEY: apiKey, EXNESS_PARTNER_API_SECRET: secret, EXNESS_PARTNER_API_BASE: base }, fetchImpl, now, log: { warn() {} }, sleep: (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 3000))) });
    try {
      const r = await client.ping();
      out(`ok: ${r.clients} clients, last reward date ${r.last_reward_date || 'none in the last 10 days'}${r.default_code ? ` (default link ${r.default_code})` : ''}`);
    } catch (e) {
      out(`  ! Test call failed: ${safe(e.message)}. Nothing was written.`);
      out('    Check: key id + private key from the SAME key, Partnership read-only scope, allowed IP 14.225.255.110, host from the DNS widget, server clock.');
      return 1;
    }
  }

  const values = { EXNESS_PARTNER_API_KEY: apiKey, EXNESS_PARTNER_API_SECRET: secret, EXNESS_PARTNER_API_BASE: base };
  if (expires) values.EXNESS_PARTNER_KEY_EXPIRES = expires;
  writeEnvKeys(target, values, fs);
  out(`Wrote ${Object.keys(values).join(', ')} to ${target} (mode 600; other keys unchanged).`);

  if (!flag('--no-restart') && isRoot && restart) {
    try { out(await restart()); } catch (e) { out(`  ! Could not restart backcomtrader-api (${safe(e.message)}). Run: sudo systemctl restart backcomtrader-api`); }
  } else if (target === SYSTEM_ENV_FILE) out('Restart the API to load the keys: sudo systemctl restart backcomtrader-api');
  out('Done. Admin > Tích Hợp & Khoá > Exness Partnership API: "Chạy thử (dry-run)" first; money is credited only after you turn dry run off.\n');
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
function nextPiped() {
  return new Promise((resolve) => {
    if (pipedLines.length) return resolve(pipedLines.shift());
    if (pipedEnded) return resolve('');
    pipedWaiters.push(resolve);
  });
}
async function readPiped(q, _mask, multiline = false) {
  stdout.write(q);
  let v = await nextPiped();
  if (multiline && /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(v)) {
    while (!/-----END [A-Z ]*PRIVATE KEY-----/.test(v)) { const l = await nextPiped(); if (l === '' && pipedEnded) break; v += '\n' + l; }
  }
  stdout.write('\n');
  return v;
}
/** Raw-mode reader; masked input shows "*". multiline: a PEM block continues past Enter until its END line. */
function readTty(q, mask, multiline = false) {
  return new Promise((resolve) => {
    stdout.write(q);
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.resume();
    const val = [];
    const finish = () => { stdin.off('data', onData); stdin.setRawMode(false); stdin.pause(); stdout.write('\n'); resolve(val.join('')); };
    const inPem = () => { const s = val.join(''); return /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(s) && !/-----END [A-Z ]*PRIVATE KEY-----/.test(s); };
    const onData = (chunk) => {
      for (const ch of chunk.replace(/\u001b\[[0-9;]*[A-Za-z~]/g, '')) {
        if (ch === '\r' || ch === '\n') { if (multiline && inPem()) { val.push('\n'); continue; } return finish(); }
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
    try { const h = await (await fetch(`http://127.0.0.1:${port}/api/health`)).json(); if (h?.data?.exness === 'configured') return 'backcomtrader-api restarted: /api/health reports exness "configured".'; } catch { /* starting */ }
  }
  return '! backcomtrader-api did not report exness "configured" yet: check `journalctl -u backcomtrader-api -n 50`.';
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
    read: (q, mask = false) => (stdin.isTTY ? readTty(q, mask) : readPiped(q, mask)),
    readSecret: (q) => (stdin.isTTY ? readTty(q, true, true) : readPiped(q, true, true)),
    restart: () => restartApi(port),
  });
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('exness-setup.mjs')) {
  main().then((code) => process.exit(code || 0), (e) => { console.error(scrubSecrets(e?.message || e)); process.exit(1); });
}
