import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

export const markets = { gold: 'XAUUSD', silver: 'XAGUSD', btc: 'BTCUSD', wti: 'WTI (OIL)' };
const minute = 60_000;
const vietnamTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short',
});

export function readSignals(source, since, now) {
  const symbols = Object.keys(markets);
  const placeholders = symbols.map(() => '?').join(', ');
  const statement = source.prepare(`SELECT id, symbol, source_at, payload, expires_at FROM pwa_events
    WHERE topic = 'signal' AND symbol IN (${placeholders}) AND source_at >= ? AND source_at <= ?
      AND expires_at > ? AND source_at > ? ORDER BY source_at, id`);
  return statement.all(...symbols, since, now, now, now - 35 * minute).flatMap(row => {
    const parts = /^signal:([a-z]+):\d+:(LONG|SHORT)$/.exec(row.id);
    if (!parts || parts[1] !== row.symbol) return [];
    let message;
    try { message = JSON.parse(row.payload)?.vi; } catch { return []; }
    if (typeof message?.body !== 'string' || !message.body.trim()) return [];
    const label = message.title?.startsWith?.('Tín hiệu S/R') ? 'Tín hiệu S/R' : 'Tín hiệu Chart';
    const url = `https://backcomtrader.vn/vi/tools/chart?tab=signal&sig=${row.symbol}`;
    return [{ ...row, text: [
      `🔔 ${label} · ${markets[row.symbol]} ${parts[2]}`,
      message.body,
      `Xác nhận lúc ${vietnamTime.format(row.source_at)} (giờ Việt Nam)`,
      url,
    ].join('\n') }];
  });
}

export function deliverSignals(source, state, { chat, thread, now, send, log = console }) {
  state.exec(`CREATE TABLE IF NOT EXISTS cutoffs (destination TEXT PRIMARY KEY, start_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS deliveries (destination TEXT NOT NULL, event_id TEXT NOT NULL,
      status TEXT NOT NULL, next_at INTEGER NOT NULL, message_id INTEGER,
      PRIMARY KEY (destination, event_id));`);
  const destination = `${chat}:${thread}`;
  state.prepare('INSERT OR IGNORE INTO cutoffs VALUES (?, ?)').run(destination, now);
  const since = state.prepare('SELECT start_at FROM cutoffs WHERE destination=?').get(destination).start_at;
  const get = state.prepare('SELECT status, next_at FROM deliveries WHERE destination=? AND event_id=?');
  const claim = state.prepare(`INSERT INTO deliveries VALUES (?, ?, 'uncertain', 0, NULL)
    ON CONFLICT(destination, event_id) DO UPDATE SET status='uncertain', next_at=0
    WHERE status='retry' AND next_at<=?`);
  const mark = state.prepare('UPDATE deliveries SET status=?, next_at=?, message_id=? WHERE destination=? AND event_id=?');
  let pending = 0;
  for (const signal of readSignals(source, since, now)) {
    const entry = get.get(destination, signal.id);
    if (entry && (entry.status !== 'retry' || entry.next_at > now)) continue;
    if (!claim.run(destination, signal.id, now).changes) continue;
    pending++;
    const result = send(chat, thread, signal.text);
    const status = result.status;
    mark.run(status, result.retryAt || 0, result.messageId || null, destination, signal.id);
    log[status === 'sent' ? 'log' : 'warn'](JSON.stringify({ signal: signal.id, thread, ...result }));
  }
  if (!pending) log.log(`Topic ${thread}: no new confirmed signals due`);
}

export function sendTelegram(token, chat, thread, message) {
  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  const payload = JSON.stringify({ chat_id: chat, message_thread_id: thread, text: message,
    link_preview_options: { is_disabled: true } });
  const request = spawnSync('/usr/bin/curl', ['-4', '--silent', '--show-error', '--max-time', '15', '--config', '-'], {
    input: `url = ${JSON.stringify(url)}\nheader = "Content-Type: application/json"\ndata = ${JSON.stringify(payload)}\n`,
    encoding: 'utf8',
  });
  const retry = (seconds = 60) => ({ status: 'retry', retryAt: Date.now() + seconds * 1000 });
  if (request.status !== 0) {
    // Only retry definite pre-connection failures. A timeout can follow an accepted message.
    return [5, 6, 7].includes(request.status) ? retry() : { status: 'uncertain', transport: request.status };
  }
  let result;
  try { result = JSON.parse(request.stdout); } catch { return { status: 'uncertain' }; }
  if (result?.ok === false && result.error_code === 429) {
    return retry(Math.max(60, Number(result.parameters?.retry_after) || 0));
  }
  if (result?.ok === false) return { status: 'failed', errorCode: result.error_code };
  const sent = result?.result;
  if (result?.ok !== true || sent?.chat?.id !== chat || sent.message_thread_id !== thread
      || sent.is_topic_message !== true || !Number.isSafeInteger(sent.message_id)) return { status: 'uncertain' };
  return { status: 'sent', messageId: sent.message_id };
}

function main() {
  const env = process.env;
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  const chat = Number(env.TELEGRAM_SIGNAL_CHAT_ID);
  const thread = Number(env.TELEGRAM_SIGNAL_THREAD_ID);
  if (!/^\d+:[\w-]+$/.test(token ?? '') || !/^-100\d+$/.test(String(chat))
      || !Number.isSafeInteger(chat) || !Number.isSafeInteger(thread) || thread <= 1) {
    throw Error('Telegram token, supergroup and specific forum topic are required');
  }
  const source = new DatabaseSync(env.DB_PATH || '/var/lib/backcomtrader/app.db', { readOnly: true });
  const state = new DatabaseSync(join(env.STATE_DIRECTORY || '/var/lib/backcomtrader-topic-signals', 'delivery.db'));
  try {
    deliverSignals(source, state, { chat, thread, now: Date.now(),
      send: (chatId, threadId, message) => sendTelegram(token, chatId, threadId, message) });
  } finally {
    source.close();
    state.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
