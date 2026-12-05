#!/usr/bin/env node
// XM / Vantage partner automation setup (docs/KEYS.md §5.4 XM, §5.5 Vantage, §5.6 report mailbox). On the VPS:
//   sudo /opt/node24/bin/node /var/www/backcomtrader/api/xm-setup.mjs        (or vantage-setup.mjs)
// Local dev:  node server/xm-setup.mjs            (writes server/.env)
// Options:    --file=/path/api.env  --dry-run  --postback-only  --inbox-only  --rotate  --no-restart  --help
//
// Neither broker has a reporting API, so there is no broker key to paste. What this sets up:
//   1. the postback token: a random secret this script generates (never typed, never printed) that makes the webhook
//      URL https://backcomtrader.vn/api/partner/postback/<broker>/<token> unguessable. The full URL is written to
//      <env dir>/<broker>-postback-url.txt (mode 600) for the owner to copy to the partner manager; and, when known,
//      the sub-ID parameter the broker echoes back (XM_SUBID_PARAM / VANTAGE_SUBID_PARAM);
//   2. the report mailbox (shared by both brokers): REPORT_INBOX_USER + REPORT_INBOX_APP_PASSWORD (hidden input, Enter
//      keeps the current one), tested with a real IMAP login before anything is written.
// --dry-run runs the same questions and the IMAP test but writes nothing.
import { readFileSync, writeFileSync, chmodSync, mkdirSync, accessSync, constants, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { parseEnv, quoteEnv, SYSTEM_ENV_FILE, LOCAL_ENV_FILE } from './lib/config.mjs';
import { ImapClient, scrubImap, imapDate } from './lib/imap.mjs';
import { BROKERS } from './integrations/partner-brokers.mjs';

export const help = (b) => `${b.name} partner automation setup for BackComTrader (no ${b.name} API exists: postback + report mailbox).

Usage:  sudo /opt/node24/bin/node /var/www/backcomtrader/api/${b.slug}-setup.mjs [options]
        (local: node server/${b.slug}-setup.mjs)

1. Postback token for ${b.name}'s registration / first-deposit webhook (generated here, never printed;
   the full URL is saved to <env dir>/${b.slug}-postback-url.txt, mode 600: sudo cat it to send it to ${b.name}).
   Optional: the sub-ID parameter ${b.name} echoes back (${b.subIdParamEnv}).
2. Report mailbox shared by XM and Vantage: e-mail address + app password (hidden input), tested by IMAP login.
Writes ${b.postbackEnv}, ${b.subIdParamEnv}, REPORT_INBOX_* to /etc/backcomtrader/api.env (mode 600, other keys kept)
and restarts backcomtrader-api. Secrets are never printed.

Options:
  --file=PATH       env file to write (default /etc/backcomtrader/api.env, else server/.env)
  --dry-run         ask and test, write nothing
  --postback-only   skip the mailbox part      --inbox-only   skip the postback part
  --rotate          replace an existing postback token (the old URL stops working)
  --no-restart      do not restart backcomtrader-api
  --help            this text
`;

export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
export const PARAM_RE = /^[A-Za-z0-9_.-]{1,40}$/;
export const HOST_RE = /^[A-Za-z0-9.-]{3,253}$/;
export const last4 = (s) => '…' + String(s || '').slice(-4);
export const newToken = () => randomBytes(32).toString('base64url');

/** Write keys into the env file body (other lines kept) with mode 600. */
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

/** IMAP login + SELECT; returns {unseen}. Throws a scrubbed error. */
export async function testMailbox({ host, port = 993, user, pass, imapFactory = (o) => new ImapClient(o), now = Date.now() }) {
  const imap = imapFactory({ host, port });
  try {
    await imap.open();
    await imap.login(user, pass);
    await imap.select('INBOX');
    const unseen = await imap.search(`UNSEEN SINCE ${imapDate(now - 14 * 86_400_000)}`);
    return { unseen: unseen.length };
  } catch (e) {
    throw new Error(scrubImap(e.message, pass));
  } finally {
    await imap.logout();
  }
}

/** The whole flow with injectable I/O (tests). Returns the exit code. */
export async function runSetup({ broker, args = [], read, out, target, fs, isRoot = false, restart = null, isTTY = true, imapFactory, appOrigin = 'https://backcomtrader.vn', now = Date.now }) {
  const b = BROKERS[broker];
  if (!b) { out('Unknown broker. Use xm-setup.mjs or vantage-setup.mjs.'); return 2; }
  const flag = (n) => args.includes(n);
  if (flag('--help') || flag('-h')) { out(help(b)); return 0; }
  const dry = flag('--dry-run');
  const io = fs || { readFileSync, writeFileSync, chmodSync, mkdirSync };
  let current = {};
  try { current = parseEnv(io.readFileSync(target, 'utf8')); } catch { /* new file */ }
  out(`\nBackComTrader ${b.name} partner automation setup${dry ? ' (DRY RUN: nothing will be written)' : ''}`);
  out(`Config file: ${target}\n`);
  const values = {};
  let urlFile = null, postbackUrl = null;
  const yes = async (q, def) => { const a = String(await read(q)).trim().toLowerCase(); return a ? a.startsWith('y') || a === 'c' || a === 'có' : def; };

  // ------------------------------------------------------------------------------ 1. postback
  if (!flag('--inbox-only')) {
    out(`1) ${b.name} postback (registration / first deposit -> the customer's account is linked automatically)`);
    const have = String(current[b.postbackEnv] || '');
    let token = have;
    if (have && !flag('--rotate')) out(`   ${b.postbackEnv}: already set (${last4(have)}), kept. Use --rotate to replace it.`);
    else if (await yes(`   ${have ? 'Replace the postback token (the old URL stops working)' : 'Create the postback token now'}? [Y/n]: `, true)) {
      token = newToken();
      out(`   New token generated (${last4(token)}).`);
    }
    if (token) {
      values[b.postbackEnv] = token;
      postbackUrl = `${appOrigin}/api/partner/postback/${b.slug}/${token}`;
    }
    const curParam = String(current[b.subIdParamEnv] || '');
    const hint = broker === 'vantage' ? 'Cellxpert links: afp' : 'ask your XM Partner Relations Manager';
    for (;;) {
      const v = String(await read(`   Sub-ID parameter ${b.name} passes back (${hint}; blank = ${curParam ? 'keep ' + curParam : 'not known yet'}; "-" = clear): `)).trim();
      if (!v) { if (curParam) values[b.subIdParamEnv] = curParam; break; }
      if (v === '-') { values[b.subIdParamEnv] = ''; break; }
      if (PARAM_RE.test(v)) { values[b.subIdParamEnv] = v; break; }
      out('   ! Letters, digits, _ . - only (for example afp, subid, s1).');
      if (!isTTY) return 1;
    }
    out('');
  }

  // ------------------------------------------------------------------------------ 2. report mailbox
  if (!flag('--postback-only')) {
    out('2) Report mailbox (shared by XM and Vantage): commission exports e-mailed here are previewed for you to confirm');
    const haveInbox = Boolean(current.REPORT_INBOX_USER && current.REPORT_INBOX_APP_PASSWORD);
    if (await yes(`   ${haveInbox ? `Change or re-test the mailbox (${String(current.REPORT_INBOX_USER).replace(/^(.{2}).*(@.*)$/, '$1…$2')})` : 'Set up the report mailbox now'}? [${haveInbox ? 'y/N' : 'Y/n'}]: `, !haveInbox)) {
      let user = '';
      for (;;) {
        const v = String(await read(`   Mailbox address${current.REPORT_INBOX_USER ? ' [Enter = keep current]' : ''}: `)).trim();
        user = v || current.REPORT_INBOX_USER || '';
        if (EMAIL_RE.test(user)) break;
        out('   ! That is not an e-mail address.');
        if (!isTTY) return 1;
      }
      let pass = '';
      for (;;) {
        const v = String(await read(`   App password (hidden)${current.REPORT_INBOX_APP_PASSWORD ? ' [Enter = keep current]' : ''}: `, true)).replace(/\s+/g, '');
        pass = v || current.REPORT_INBOX_APP_PASSWORD || '';
        if (pass.length >= 8) break;
        out('   ! Paste the app password (Gmail: myaccount.google.com > Security > App passwords; 16 letters).');
        if (!isTTY) return 1;
      }
      let host = current.REPORT_INBOX_HOST || 'imap.gmail.com';
      const h = String(await read(`   IMAP server [${host}]: `)).trim();
      if (h) { if (!HOST_RE.test(h)) { out('   ! Not a host name. Nothing was written.'); return 1; } host = h; }
      try {
        const r = await testMailbox({ host, user, pass, imapFactory, now: now() });
        out(`   ok: logged in to ${host}, INBOX readable (${r.unseen} unread mail in the last 14 days).`);
      } catch (e) {
        out(`   ! ${scrubImap(e.message, pass)}. Nothing was written.`);
        return 1;
      }
      Object.assign(values, { REPORT_INBOX_USER: user, REPORT_INBOX_APP_PASSWORD: pass, REPORT_INBOX_HOST: host });
    } else out('   Mailbox unchanged.');
    out('');
  }

  const names = Object.keys(values);
  if (!names.length) { out('Nothing to change.'); return 0; }
  if (dry) {
    out(`DRY RUN: would write ${names.join(', ')} to ${target}${postbackUrl ? ` and the postback URL to ${join(dirname(target), `${b.slug}-postback-url.txt`)}` : ''}. Nothing was written.`);
    return 0;
  }
  writeEnvKeys(target, values, io);
  out(`Wrote ${names.join(', ')} to ${target} (mode 600; other keys unchanged).`);
  if (postbackUrl) {
    urlFile = join(dirname(target), `${b.slug}-postback-url.txt`);
    io.writeFileSync(urlFile, `${postbackUrl}\n`, { mode: 0o600 });
    try { io.chmodSync(urlFile, 0o600); } catch { /* Windows */ }
    out(`Postback URL saved to ${urlFile} (mode 600). Show it only when you send it to ${b.name}: sudo cat ${urlFile}`);
  }
  if (!flag('--no-restart') && isRoot && restart) {
    try { out(await restart()); } catch (e) { out(`  ! Could not restart backcomtrader-api (${scrubImap(e.message, values.REPORT_INBOX_APP_PASSWORD)}). Run: sudo systemctl restart backcomtrader-api`); }
  } else if (target === SYSTEM_ENV_FILE) out('Restart the API to load the keys: sudo systemctl restart backcomtrader-api');
  out(`Done. Admin → Affiliate Import shows the report mailbox, the auto-approve switch and ${b.name} clients to invite (docs/KEYS.md §5).\n`);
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
    try { const h = await (await fetch(`http://127.0.0.1:${port}/api/health`)).json(); if (h?.data?.status === 'ok') return 'backcomtrader-api restarted (/api/health ok).'; } catch { /* starting */ }
  }
  return '! backcomtrader-api did not answer /api/health yet: check `journalctl -u backcomtrader-api -n 50`.';
}

/** CLI entry used by xm-setup.mjs and vantage-setup.mjs. */
export async function main(broker, argv = process.argv.slice(2)) {
  const out = (s = '') => stdout.write(s + '\n');
  if (argv.includes('--help') || argv.includes('-h')) { out(help(BROKERS[broker])); return 0; }
  initPiped();
  const target = defaultTarget(argv);
  let env = {};
  try { env = parseEnv(readFileSync(target, 'utf8')); } catch { /* new file */ }
  const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
  return runSetup({
    broker, args: argv, out, target, isRoot: isRoot && target === SYSTEM_ENV_FILE, isTTY: !!stdin.isTTY,
    appOrigin: String(env.APP_ORIGIN || 'https://backcomtrader.vn').replace(/\/+$/, ''),
    read: (q, mask = false) => (stdin.isTTY ? readTty(q, mask) : readPiped(q)),
    restart: () => restartApi(env.PORT || '4700'),
  });
}

export function cli(broker) {
  main(broker).then((code) => process.exit(code || 0), (e) => { console.error(scrubImap(e?.message || e)); process.exit(1); });
}
