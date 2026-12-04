#!/usr/bin/env node
// Gold group setup for the twice-daily gold summary (server/integrations/hub-gold.mjs). On the VPS:
//   sudo /opt/node24/bin/node /var/www/backcomtrader/api/gold-telegram-setup.mjs            (asks for the chat id)
//   sudo /opt/node24/bin/node /var/www/backcomtrader/api/gold-telegram-setup.mjs -1001234567890
// Options: --file=/path/api.env  --no-restart  --no-test  --remove (stop posting to the group)  --help
//
// Before running it (owner, in Telegram):
//   1. add the BackComTrader bot (TELEGRAM_BOT_USERNAME, the bot already configured by telegram-setup.mjs) to the gold group
//      and make it an admin (or at least allow it to post messages; in a channel it must be an admin);
//   2. send /id in the group: the bot answers with the chat id (a negative number such as -1001234567890);
//   3. run this script with that id.
// It checks the id by sending one test message to the group with the existing bot token (never printed), writes
// TELEGRAM_GOLD_CHAT_ID to the env file (mode 600, every other key kept) and restarts backcomtrader-api when run as root.
// The gold summary is then posted to the admin chats and to this group at 08:30 and 15:30 (Vietnam time).
import { readFileSync, writeFileSync, chmodSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { parseEnv, quoteEnv, findEnvFile, SYSTEM_ENV_FILE } from './lib/config.mjs';
import { Telegram, parseChatIds } from './lib/telegram.mjs';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => (args.find((a) => a.startsWith(n + '=')) || '').slice(n.length + 1);
const out = (s = '') => process.stdout.write(s + '\n');

export const KEY = 'TELEGRAM_GOLD_CHAT_ID';

/** Set (or remove when value is null) one key in an env file body, keeping every other line. */
export function setEnvKey(text, key, value) {
  let done = false;
  const body = String(text || '').split(/\r?\n/).flatMap((line) => {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (m && m[1] === key) { if (done || value == null) return []; done = true; return [`${key}=${quoteEnv(value)}`]; }
    return [line];
  });
  while (body.length && body.at(-1) === '') body.pop();
  if (!done && value != null) body.push(`${key}=${quoteEnv(value)}`);
  return body.join('\n') + '\n';
}

async function main() {
  if (flag('--help')) { out(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 14).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); return 0; }
  const target = opt('--file') || findEnvFile();
  let existing = '';
  try { existing = readFileSync(target, 'utf8'); } catch { /* new file */ }
  const env = parseEnv(existing);
  if (flag('--remove')) {
    writeFileSync(target, setEnvKey(existing, KEY, null), { mode: 0o600 });
    out(`${KEY} removed from ${target}. The summary now goes to the admin chats only.`);
  } else {
    let id = args.find((a) => /^-?\d{5,20}$|^@[A-Za-z0-9_]{4,64}$/.test(a));
    if (!id) {
      out('Gold group chat id: add the bot to the group, send /id there, paste the number (e.g. -1001234567890).');
      if (env[KEY]) out(`Current: ${env[KEY]} (Enter keeps it)`);
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      id = (await rl.question('Chat id: ')).trim() || env[KEY] || '';
      rl.close();
    }
    if (!parseChatIds(id).length || parseChatIds(id)[0] !== id) { out(`! "${id}" is not a Telegram chat id (a number like -1001234567890, or @channelname).`); return 1; }
    const token = String(process.env.TELEGRAM_BOT_TOKEN || env.TELEGRAM_BOT_TOKEN || '').trim();
    if (!token) { out('! TELEGRAM_BOT_TOKEN is not set: run telegram-setup.mjs first.'); return 1; }
    if (!flag('--no-test')) {
      const tg = new Telegram({ token, log: { info() {}, warn() {}, error() {} } });
      try {
        await tg.send('BackComTrader: nhóm này sẽ nhận bản tóm tắt giá vàng lúc 08:30 và 15:30 mỗi ngày (giá tham khảo). Chi tiết: https://backcomtrader.vn/vi/gia-vang', id);
        out('  Test message sent to the group.');
      } catch (e) { out(`! The bot could not post to ${id}: ${String(e.message).replace(token, '<token>')}. Is the bot in the group and allowed to post?`); return 1; }
    }
    mkdirSync(dirname(target), { recursive: true, mode: 0o750 });
    writeFileSync(target, setEnvKey(existing, KEY, id), { mode: 0o600 });
    out(`  ${KEY}=${id} written to ${target}.`);
  }
  try { chmodSync(target, 0o600); } catch { /* Windows */ }
  const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
  if (!flag('--no-restart') && isRoot && target === SYSTEM_ENV_FILE) {
    try { execFileSync('systemctl', ['restart', 'backcomtrader-api'], { stdio: 'ignore' }); out('  backcomtrader-api restarted.'); } catch (e) { out(`  ! Restart failed (${e.message}): sudo systemctl restart backcomtrader-api`); }
  } else if (target === SYSTEM_ENV_FILE) out('  Restart the API to apply: sudo systemctl restart backcomtrader-api');
  return 0;
}

if (/gold-telegram-setup.mjs$/.test(process.argv[1] || '')) {
  main().then((c) => { process.exitCode = c; }, (e) => { out('! ' + e.message); process.exitCode = 1; });
}
