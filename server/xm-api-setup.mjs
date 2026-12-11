#!/usr/bin/env node
// XM Trader Verification API setup (server/integrations/xm-partner.mjs). On the VPS:
//   sudo /opt/node24/bin/node /var/www/backcomtrader/api/xm-api-setup.mjs [--login=<an XM account you know is yours>]
// Local dev: node server/xm-api-setup.mjs   (writes server/.env)
//
// XM sends each affiliate account's token in two halves (part 1 privately, part 2 by e-mail); token = part1 + part2.
// The owner has two XM affiliate accounts: the customer one (link affs.click/oetd7, code BACKCOMTRADER) and the IB one
// (PipAffiliates link). This asks for the four halves (hidden), cleans them (spaces, a closing full stop), and asks XM
// which part 1 belongs to which part 2: a token XM rejects (HTTP 401) is the wrong pairing. With --login=N it asks about a
// real account of yours instead of the probe account "1". Only HTTP statuses are printed, never a token.
// Writes XM_API_TOKEN_CLIENT and XM_API_TOKEN_IB to the env file (mode 600, other keys kept) and restarts the API as root.
import { readFileSync, existsSync, accessSync, constants } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parseEnv, SYSTEM_ENV_FILE, LOCAL_ENV_FILE } from './lib/config.mjs';
import { writeEnvKeys } from './exness-setup.mjs';
import { extractPart, validToken, pairTokens, LOGIN_RE } from './integrations/xm-partner.mjs';

export const HELP = `XM Trader Verification API setup for BackComTrader (checks that an XM account is under our partner accounts).

Usage:  sudo /opt/node24/bin/node /var/www/backcomtrader/api/xm-api-setup.mjs [--login=ACCOUNT] [--file=PATH] [--no-restart]

You will be asked (input hidden) for four values:
  customer account (link affs.click/oetd7): token part 1, token part 2
  IB account (PipAffiliates link):          token part 1, token part 2
If you are not sure which part 1 belongs to which account, enter them in any order: XM is asked and the right
pairing is used. --login=ACCOUNT checks a real XM account of yours instead of the probe account "1".
`;

const say = (s) => ({ 200: 'tìm thấy tài khoản', 404: 'token hợp lệ, không thấy tài khoản thử', 401: 'XM từ chối (401)', 400: 'XM báo sai tham số (400)', network: 'không kết nối được XM' }[s] || `HTTP ${s}`);

export async function runSetup({ args = [], read, out, fetchImpl = globalThis.fetch, target, fs, restart = null, isTTY = true, sleep }) {
  const opt = (n) => (args.find((a) => a.startsWith(n + '=')) || '').slice(n.length + 1);
  if (args.includes('--help') || args.includes('-h')) { out(HELP); return 0; }
  const login = opt('--login');
  if (login && !LOGIN_RE.test(login)) { out('  ! --login must be an XM account number (digits).'); return 1; }
  out('\nBackComTrader: XM API setup');
  out(`Config file: ${target}\n`);
  const ask = async (q) => {
    for (;;) {
      // the whole chat message may be pasted: the token half is picked out of it
      const v = extractPart(await read(q, true));
      if (v) return v;
      out('  ! No token found in that text. Paste the message (or just the code) again.');
      if (!isTTY) return null;
    }
  };
  const parts = {
    client1: await ask('Customer account: token PART 1 (hidden): '),
    client2: await ask('Customer account: token PART 2 (from the XM e-mail, hidden): '),
    ib1: await ask('IB account: token PART 1 (hidden): '),
    ib2: await ask('IB account: token PART 2 (from the XM e-mail, hidden): '),
  };
  if (Object.values(parts).some((v) => !v)) { out('  ! Nothing was written.'); return 1; }
  if (parts.client2 === parts.ib2) { out('  ! The two part 2 values are the same: each account has its own. Nothing was written.'); return 1; }

  const r = await pairTokens({ parts, probe: login || '1', fetchImpl, sleep });
  out(`  customer: ${say(r.statuses.client)} · IB: ${say(r.statuses.ib)}`);
  if (r.pairing === 'swapped') out('  The two part 1 values were the other way round: paired them correctly.');
  if (r.pairing === 'unconfirmed') {
    if (r.swappedStatuses) out(`  other pairing: customer ${say(r.swappedStatuses.client)} · IB ${say(r.swappedStatuses.ib)}`);
    if (!args.includes('--force')) {
      out('  ! XM did not accept both tokens. Check the four halves, or run again with --login=<an XM account under each program>.');
      out('    To store them anyway (the admin page then shows every check as "kiểm tay"): add --force. Nothing was written.');
      return 1;
    }
  }
  if (!validToken(r.tokens.client) || !validToken(r.tokens.ib)) { out('  ! A token has unexpected characters. Nothing was written.'); return 1; }
  writeEnvKeys(target, { XM_API_TOKEN_CLIENT: r.tokens.client, XM_API_TOKEN_IB: r.tokens.ib }, fs);
  out(`Wrote XM_API_TOKEN_CLIENT, XM_API_TOKEN_IB to ${target} (mode 600; other keys unchanged).`);
  if (restart && !args.includes('--no-restart')) {
    try { out(await restart()); } catch { out('  ! Could not restart backcomtrader-api. Run: sudo systemctl restart backcomtrader-api'); }
  } else if (target === SYSTEM_ENV_FILE) out('Restart the API to load the tokens: sudo systemctl restart backcomtrader-api');
  out('Done. New XM account requests are checked automatically; Admin > Forex links shows the answer.\n');
  return 0;
}

// ------------------------------------------------------------------------------------------------ CLI wiring
function readHidden(q) {
  const { stdin, stdout } = process;
  return new Promise((resolve) => {
    stdout.write(q);
    if (!stdin.isTTY) {
      let buf = '';
      const onData = (d) => { buf += d; const i = buf.indexOf('\n'); if (i >= 0) { stdin.off('data', onData); stdin.pause(); stdout.write('\n'); resolve(buf.slice(0, i).replace(/\r$/, '')); } };
      stdin.setEncoding('utf8'); stdin.on('data', onData); stdin.resume();
      return;
    }
    stdin.setRawMode(true); stdin.setEncoding('utf8'); stdin.resume();
    const val = [];
    // a pasted chat message has several lines: keep reading until the paste stops; line breaks become spaces
    let timer = null;
    const done = () => { stdin.off('data', onData); stdin.setRawMode(false); stdin.pause(); stdout.write('\n'); resolve(val.join('')); };
    const onData = (chunk) => {
      if (timer) { clearTimeout(timer); timer = null; }
      for (const ch of chunk.replace(/\u001b\[[0-9;]*[A-Za-z~]/g, '')) {
        if (ch === '\r' || ch === '\n') { val.push(' '); timer = setTimeout(done, 400); continue; }
        if (ch === '\u0003') { stdout.write('\n'); process.exit(130); }
        if (ch === '\u007f' || ch === '\b') { if (val.length) { val.pop(); stdout.write('\b \b'); } continue; }
        if (ch < ' ') continue;
        val.push(ch); stdout.write('*');
      }
    };
    stdin.on('data', onData);
  });
}

function defaultTarget(args) {
  const f = (args.find((a) => a.startsWith('--file=')) || '').slice(7);
  if (f) return f;
  if (process.platform !== 'win32' && existsSync(SYSTEM_ENV_FILE)) {
    try { accessSync(SYSTEM_ENV_FILE, constants.W_OK); return SYSTEM_ENV_FILE; } catch { process.stdout.write(`! ${SYSTEM_ENV_FILE} is not writable: run with sudo.\n`); process.exit(1); }
  }
  return LOCAL_ENV_FILE;
}

async function restartApi(port) {
  execFileSync('systemctl', ['restart', 'backcomtrader-api'], { stdio: 'ignore' });
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    try { const h = await (await fetch(`http://127.0.0.1:${port}/api/health`)).json(); if (h?.data?.xm === 'configured') return 'backcomtrader-api restarted: /api/health reports xm "configured".'; } catch { /* starting */ }
  }
  return '! backcomtrader-api did not report xm "configured" yet: check `journalctl -u backcomtrader-api -n 50`.';
}

if (process.argv[1]?.endsWith('xm-api-setup.mjs')) {
  const args = process.argv.slice(2);
  const target = defaultTarget(args);
  let port = '4700';
  try { port = parseEnv(readFileSync(target, 'utf8')).PORT || port; } catch { /* new file */ }
  const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
  runSetup({ args, target, out: (s = '') => process.stdout.write(s + '\n'), read: readHidden, isTTY: Boolean(process.stdin.isTTY), restart: isRoot && target === SYSTEM_ENV_FILE ? () => restartApi(port) : null })
    .then((code) => process.exit(code || 0), (e) => { console.error(String(e?.message || e).replace(/Bearer\s+\S+/g, 'Bearer <redacted>')); process.exit(1); });
}
