#!/usr/bin/env node
// Telegram bot setup for the BackComTrader API (docs/KEYS.md §4). On the VPS:
//   sudo /opt/node24/bin/node /var/www/backcomtrader/api/telegram-setup.mjs
// Local dev:  node server/telegram-setup.mjs            (writes server/.env; then TELEGRAM_MODE=polling for local tests)
// Options:    --file=/path/api.env  --no-restart  --no-webhook  --rotate-webhook-secret
//
// What it does:
//   1. asks for the bot token from @BotFather (hidden input; Enter keeps the current one) and checks it with getMe,
//      which also fills TELEGRAM_BOT_USERNAME;
//   2. generates TELEGRAM_WEBHOOK_SECRET (kept on later runs) and asks for TELEGRAM_ADMIN_CHAT_ID (it can find the id:
//      send a message to the bot, or /id in your group, and press Enter);
//   3. writes the env file (mode 600, every other key kept), restarts backcomtrader-api when run as root;
//   4. calls setWebhook to <APP_ORIGIN>/api/telegram/webhook/<secret path> with the secret_token, and sets the command
//      menu (setMyCommands, VI + EN) and the bot description.
// The token and the webhook secret are never printed.
import { readFileSync, writeFileSync, chmodSync, mkdirSync, accessSync, constants, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { parseEnv, quoteEnv, SYSTEM_ENV_FILE, LOCAL_ENV_FILE } from './lib/config.mjs';
import { Telegram, parseChatIds } from './lib/telegram.mjs';
import { COMMANDS, SUPPORT } from './lib/telegram-bot.mjs';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => (args.find((a) => a.startsWith(n + '=')) || '').slice(n.length + 1);
const { stdin, stdout } = process;
const out = (s = '') => stdout.write(s + '\n');

export const TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{30,64}$/;

export const DESCRIPTIONS = {
  vi: {
    short: 'BackComTrader: thông báo hoàn phí, rút tiền và tài khoản sàn Exness, XM, Vantage.',
    long: `Bot chính thức của BackComTrader (backcomtrader.vn).\n\n• Thông báo hoàn phí, trạng thái rút tiền, duyệt tài khoản sàn\n• Xem nhanh số dư, hoàn phí 7/30 ngày, link giới thiệu\n\nLiên kết: App → Cài đặt → Telegram. Hỗ trợ: Zalo 0826.016.666 · ${SUPPORT.telegram.slice(8)}`,
  },
  en: {
    short: 'BackComTrader: rebate, withdrawal and broker-account updates for Exness, XM and Vantage.',
    long: `The official BackComTrader bot (backcomtrader.vn).\n\n• Rebate, withdrawal and broker-account notifications\n• Your balance, 7/30-day rebates and referral link at a glance\n\nLink it in App → Settings → Telegram. Support: Zalo 0826.016.666 · ${SUPPORT.telegram.slice(8)}`,
  },
};

// ------------------------------------------------------------------------------------------------ prompts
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
const read = (q, mask = false) => (stdin.isTTY ? readTty(q, mask) : readPiped(q));

function defaultTarget() {
  if (opt('--file')) return opt('--file');
  if (process.env.CONFIG_FILE) return process.env.CONFIG_FILE;
  if (process.platform !== 'win32') {
    try { if (existsSync(SYSTEM_ENV_FILE)) { accessSync(SYSTEM_ENV_FILE, constants.W_OK); return SYSTEM_ENV_FILE; } } catch { /* not root */ }
    if (existsSync(SYSTEM_ENV_FILE)) { out(`! ${SYSTEM_ENV_FILE} exists but is not writable: run with sudo.`); process.exit(1); }
  }
  return LOCAL_ENV_FILE;
}

export function webhookUrl(origin, path) { return `${String(origin).replace(/\/+$/, '')}/api/telegram/webhook/${path}`; }

/** setWebhook + commands + descriptions. `tg` is a configured Telegram client. */
export async function registerBot(tg, origin) {
  await tg.call('setWebhook', { url: webhookUrl(origin, tg.webhookPath), secret_token: tg.webhookSecret, allowed_updates: ['message', 'callback_query', 'my_chat_member', 'chat_member'], max_connections: 20 });
  const list = (l) => COMMANDS[l].map(([command, description]) => ({ command, description }));
  await tg.call('setMyCommands', { commands: list('en') });
  await tg.call('setMyCommands', { commands: list('en'), language_code: 'en' });
  await tg.call('setMyCommands', { commands: list('vi'), language_code: 'vi' });
  for (const [lc, d] of [['', DESCRIPTIONS.en], ['en', DESCRIPTIONS.en], ['vi', DESCRIPTIONS.vi]]) {
    const l = lc ? { language_code: lc } : {};
    await tg.call('setMyShortDescription', { short_description: d.short, ...l }).catch(() => {});
    await tg.call('setMyDescription', { description: d.long, ...l }).catch(() => {});
  }
  return tg.call('getWebhookInfo');
}

/** Chats seen by getUpdates (only works while no webhook is set). */
async function findChats(tg) {
  try {
    const ups = await tg.call('getUpdates', { timeout: 0, allowed_updates: ['message', 'my_chat_member'] });
    const chats = new Map();
    for (const u of ups) {
      const c = u.message?.chat || u.my_chat_member?.chat;
      if (c) chats.set(String(c.id), c.title || [c.first_name, c.username ? '@' + c.username : ''].filter(Boolean).join(' ') || c.type);
    }
    return { chats: [...chats] };
  } catch (e) {
    return { error: e.code === 409 ? 'webhook_active' : e.description || e.message };
  }
}

async function main() {
  initPiped();
  const target = defaultTarget();
  let current = {};
  try { current = parseEnv(readFileSync(target, 'utf8')); } catch { /* new file */ }
  const origin = (current.APP_ORIGIN || (target === SYSTEM_ENV_FILE ? 'https://backcomtrader.vn' : 'http://localhost:4700')).replace(/\/+$/, '');
  out('\nBackComTrader Telegram bot setup');
  out(`Config file: ${target}${existsSync(target) ? '' : ' (new)'} | site: ${origin}\n`);

  // 1. token
  let token = '';
  for (;;) {
    const v = (await read(`TELEGRAM_BOT_TOKEN (from @BotFather, hidden)${current.TELEGRAM_BOT_TOKEN ? ' [Enter = keep current]' : ''}: `, true)).trim();
    token = v || current.TELEGRAM_BOT_TOKEN || '';
    if (TOKEN_RE.test(token)) break;
    out('  ! That does not look like a bot token (format 123456789:AA... from @BotFather /newbot or /token).');
    if (!stdin.isTTY) process.exit(1);
  }
  const probe = new Telegram({ token });
  let me;
  try { me = await probe.call('getMe'); } catch (e) {
    out(`  ! Telegram rejected the token (${e.code === 401 || e.code === 404 ? 'invalid or revoked token' : e.description || e.message}). Nothing was written.`);
    process.exit(1);
  }
  out(`  ok: the token belongs to @${me.username} (${me.first_name || ''})`);

  // 2. secrets and admin chats
  let secret = current.TELEGRAM_WEBHOOK_SECRET || '';
  if (!/^[A-Za-z0-9_-]{32,256}$/.test(secret) || flag('--rotate-webhook-secret')) {
    secret = randomBytes(32).toString('base64url');
    out('  TELEGRAM_WEBHOOK_SECRET: generated a new random secret.');
  } else out('  TELEGRAM_WEBHOOK_SECRET: kept the existing secret.');

  out('\nAdmin alerts (new leads, withdrawals, UID links, failed jobs/mail) go to TELEGRAM_ADMIN_CHAT_ID.');
  out(`  To find an id now: open Telegram, send any message to @${me.username} (or add the bot to your ops group and send /id),`);
  out('  then press Enter here. Type "skip" to leave it unchanged; you can also paste ids (comma-separated) directly.');
  let adminIds = current.TELEGRAM_ADMIN_CHAT_ID || '';
  const a = (await read(`TELEGRAM_ADMIN_CHAT_ID${adminIds ? ` [${adminIds}]` : ''} (Enter = look up chats): `)).trim();
  if (a && a.toLowerCase() !== 'skip') {
    adminIds = parseChatIds(a).join(',');
    if (!adminIds) out('  ! No valid chat id in that input; keeping the previous value.');
    adminIds ||= current.TELEGRAM_ADMIN_CHAT_ID || '';
  } else if (!a) {
    const f = await findChats(probe);
    if (f.error === 'webhook_active') out('  The webhook is already active, so chats cannot be listed here. Send /id to the bot (in the chat or group) or use /admin → Tích Hợp & Khoá → Telegram → "Lấy chat id".');
    else if (f.error) out(`  ! Could not list chats: ${f.error}`);
    else if (!f.chats.length) out('  No messages yet. Keep the current value; re-run this script after messaging the bot, or use /admin later.');
    else {
      f.chats.forEach(([id, name], i) => out(`   ${i + 1}. ${id}  ${name}`));
      const pick = (await read('  Use which? (numbers, comma-separated; Enter = all listed): ')).trim();
      const idx = pick ? pick.split(/[,\s]+/).map((n) => Number(n) - 1).filter((n) => f.chats[n]) : f.chats.map((_, i) => i);
      adminIds = idx.map((i) => f.chats[i][0]).join(',') || adminIds;
    }
  }

  // 3. write the env file
  const v = { ...current, TELEGRAM_BOT_TOKEN: token, TELEGRAM_BOT_USERNAME: me.username, TELEGRAM_WEBHOOK_SECRET: secret, TELEGRAM_ADMIN_CHAT_ID: adminIds };
  mkdirSync(dirname(target), { recursive: true, mode: 0o750 });
  let existing = '';
  try { existing = readFileSync(target, 'utf8'); } catch { /* new file */ }
  const lines = existing ? existing.split(/\r?\n/) : [];
  const done = new Set();
  const body = lines.map((line) => {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (m && m[1].startsWith('TELEGRAM_') && m[1] in v) { done.add(m[1]); return `${m[1]}=${quoteEnv(v[m[1]])}`; }
    return line;
  });
  while (body.length && body.at(-1) === '') body.pop();
  for (const k of ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_BOT_USERNAME', 'TELEGRAM_WEBHOOK_SECRET', 'TELEGRAM_ADMIN_CHAT_ID']) if (!done.has(k)) body.push(`${k}=${quoteEnv(v[k])}`);
  writeFileSync(target, body.join('\n') + '\n', { mode: 0o600 });
  try { chmodSync(target, 0o600); } catch { /* Windows */ }
  out(`\nWrote the TELEGRAM_* keys to ${target} (mode 600; other keys unchanged).`);

  // 4. restart the API so it loads the new keys (root on the VPS)
  const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
  if (!flag('--no-restart') && isRoot && target === SYSTEM_ENV_FILE) {
    try {
      execFileSync('systemctl', ['restart', 'backcomtrader-api'], { stdio: 'ignore' });
      const port = v.PORT || '4700';
      let healthy = false;
      for (let i = 0; i < 20 && !healthy; i++) {
        await new Promise((r) => setTimeout(r, 1000));
        try { const h = await (await fetch(`http://127.0.0.1:${port}/api/health`)).json(); healthy = h?.data?.telegram === 'configured'; } catch { /* starting */ }
      }
      out(healthy ? '  backcomtrader-api restarted: /api/health reports telegram "configured".' : '  ! backcomtrader-api did not report telegram "configured" yet: check `journalctl -u backcomtrader-api -n 50`.');
    } catch (e) { out(`  ! Could not restart backcomtrader-api (${e.message}). Run: sudo systemctl restart backcomtrader-api`); }
  } else if (target === SYSTEM_ENV_FILE) out('  Restart the API to load the keys: sudo systemctl restart backcomtrader-api');

  // 5. webhook + commands
  if (flag('--no-webhook') || !/^https:\/\//.test(origin)) {
    out(`\nWebhook not registered (${flag('--no-webhook') ? '--no-webhook' : 'APP_ORIGIN is not https'}). For local tests set TELEGRAM_MODE=polling and start the API.`);
  } else {
    const tg = new Telegram({ token, webhookSecret: secret });
    try {
      const info = await registerBot(tg, origin);
      out(`\nWebhook set: ${origin}/api/telegram/webhook/… (secret path + secret header). Commands and description set (VI + EN).`);
      if (info?.last_error_message) out(`  Telegram's last delivery error: ${info.last_error_message}`);
    } catch (e) {
      out(`\n! setWebhook failed: ${e.description || e.message}. Use /admin → Tích Hợp & Khoá → Telegram → "Đặt webhook" after fixing it.`);
    }
  }
  out(`\nDone. Bot: https://t.me/${me.username} · admin chats: ${parseChatIds(adminIds).length}`);
  out('Next: open /admin → Tích Hợp & Khoá → Telegram → "Gửi thử", then link your own account in /app → Cài đặt → Telegram.\n');
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('telegram-setup.mjs')) {
  main().then(() => process.exit(0), (e) => { console.error(String(e?.message || e).replace(/\d{5,15}:[A-Za-z0-9_-]{30,}/g, '<token>')); process.exit(1); });
}
