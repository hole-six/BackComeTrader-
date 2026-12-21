import { createRequire } from 'node:module';
import { realpathSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { markets, sendTelegram } from './telegram-topic-signals.mjs';

export const M5 = 300_000;
const M15 = 3 * M5, LIVE_WINDOW = 35 * 60_000;
const coins = { gold: 'xyz:GOLD', silver: 'xyz:SILVER', btc: 'BTC', wti: 'xyz:CL' };
const intervalAt = (at, interval = M5) => Math.floor(at / interval) * interval;
const validPrice = (v) => Number.isFinite(v) && v > 0;
const validSide = (s) => s === 0 || s === 1;
const crossed = (side, price, stop) => side === 1 ? price <= stop : price >= stop;
const bounds = (side, candle) => side === 1 ? candle.low : candle.high;
const favorableBound = (side, candle) => side === 1 ? candle.high : candle.low;
const sign = (side) => side === 1 ? 1 : -1;
const direction = (s) => s === 1 ? 'LONG' : 'SHORT';
const BREAKEVEN_EPSILON = 1e-8;
const formatPrice = new Intl.NumberFormat('vi-VN', { maximumSignificantDigits: 12 }).format;
const formatTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'medium' }).format;

export function stopClass(side, entry, stop) {
  const pnl = (stop - entry) * sign(side);
  if (Math.abs(pnl) < BREAKEVEN_EPSILON) return 'SL hòa vốn';
  return pnl > 0 ? 'SL dương · khóa lãi theo giá' : 'SL âm · còn dưới hòa vốn';
}

function riskAtStop(side, entry, stop) {
  if (!validSide(side) || !validPrice(entry) || !validPrice(stop)) return 0;
  const risk = (entry - stop) * sign(side);
  return risk >= BREAKEVEN_EPSILON ? risk : 0;
}

function positionRisk(position, engine) {
  const initial = engine.nt === position.opened && engine.n === position.side ? engine.x : null;
  return position.risk ?? (riskAtStop(position.side, position.entry, position.stop)
    || riskAtStop(position.side, position.entry, initial));
}

function touch(position, at, seen, precision) {
  position.stoppedAt = at;
  return { id: `${position.opened}:${position.side}:hit`, type: 'hit', at, side: position.side,
    entry: position.entry, stop: position.stop, seen, precision };
}

function takeProfits(position, at, price, precision) {
  const { opened, side, entry, risk } = position;
  const events = [];
  if (!validPrice(price) || !validPrice(risk)) return events;
  for (let level = (position.tpReached ?? 0) + 1; level <= 3; level++) {
    const target = entry + sign(side) * risk * level;
    const rounding = Number.EPSILON * Math.max(entry, price, target) * 4;
    if (!validPrice(target) || (price - target) * sign(side) < -rounding) break;
    position.tpReached = level;
    events.push({ id: `${opened}:${side}:tp:${level}`, type: 'tp', level, at, side, entry,
      target, risk, seen: precision === 'trade' ? price : null, precision });
  }
  return events;
}

export function tradeEvents(position, trade, now) {
  if (!position || !validSide(position.side) || position.stoppedAt
      || !validPrice(trade.price) || !Number.isSafeInteger(trade.time)
      || trade.time < position.through || trade.time >= position.through + M5
      || trade.time < now - 60_000 || trade.time > now + 3_000) return [];
  if (validPrice(position.stop) && crossed(position.side, trade.price, position.stop)) {
    return [touch(position, trade.time, trade.price, 'trade')];
  }
  return takeProfits(position, trade.time, trade.price, 'trade');
}

export function advancePosition(position, engine, previousCandle, boundary) {
  if (position?.through >= boundary) {
    return { position: { ...position, risk: positionRisk(position, engine) }, events: [] };
  }
  const events = [];
  const next = position ? { ...position, through: boundary, risk: positionRisk(position, engine) } : { through: boundary };
  if (previousCandle && validSide(next.side) && !next.stoppedAt) {
    const extreme = bounds(next.side, previousCandle);
    if (validPrice(next.stop) && validPrice(extreme) && crossed(next.side, extreme, next.stop)) {
      // A closed candle cannot tell which level was touched first.
      events.push(touch(next, boundary, null, 'candle'));
    } else {
      events.push(...takeProfits(next, boundary, favorableBound(next.side, previousCandle), 'candle'));
    }
  }
  if (!validSide(engine.n) || !validPrice(engine.ne) || !Number.isSafeInteger(engine.nt)) return { position: next, events };
  const stop = validPrice(engine.ns) ? engine.ns : null;
  const trade = engine.g.at(-1);
  if (engine.nt !== next.opened || engine.n !== next.side) {
    const opened = { through: boundary, opened: engine.nt, side: engine.n, entry: engine.ne, stop, stoppedAt: null, tpReached: 0 };
    opened.risk = positionRisk(opened, engine);
    // On first startup establish the current trade, without publishing historical entries.
    if (position && engine.nt + M5 === boundary && trade?.t === engine.nt && trade.s === engine.n) {
      events.push({ id: `${opened.opened}:${opened.side}:entry`, type: 'entry', at: boundary,
        side: opened.side, entry: opened.entry, stop, initial: trade.x, price: trade.p, risk: opened.risk });
    }
    return { position: opened, events };
  }
  if (!next.stoppedAt && stop !== null && stop !== next.stop) {
    next.risk = riskAtStop(next.side, next.entry, stop) || next.risk;
    events.push({ id: `${next.opened}:${next.side}:stop:${boundary}`, type: 'stop', at: boundary,
      side: next.side, entry: next.entry, before: next.stop, stop, risk: next.risk });
    next.stop = stop;
  }
  return { position: next, events };
}

export function recoverPosition(saved, engine, boundary) {
  const sameTrade = saved && saved.opened === engine.nt && saved.side === engine.n;
  // Reconcile the latest stop for a known trade without inferring touches during the outage.
  const result = advancePosition(sameTrade ? saved : null, engine, null, boundary);
  for (const event of result.events) event.precision = 'resync';
  return result;
}

export function alertText(symbol, e) {
  if (!Object.hasOwn(markets, symbol)) throw Error('Unconfigured Signal product');
  const name = `${markets[symbol]} ${direction(e.side)}`;
  const price = (v) => validPrice(v) ? formatPrice(v) : '—';
  const lines = [];
  if (e.type === 'entry') {
    lines.push(`🔔 Tín hiệu S/R · ${name}`, `Điểm vào S/R: ${price(e.entry)}`, `Giá tín hiệu: ${price(e.price)}`,
      `SL ban đầu: ${price(e.initial)}`);
    if (e.stop !== e.initial) lines.push(`SL hiện hành: ${price(e.stop)}`);
    lines.push('Nến xác nhận: M5');
  } else if (e.type === 'stop') {
    lines.push(`🔁 Cập nhật SL · ${name}`, `SL: ${price(e.before)} → ${price(e.stop)}`,
      `Điểm vào S/R: ${price(e.entry)}`, stopClass(e.side, e.entry, e.stop));
  } else if (e.type === 'tp') {
    lines.push(`🎯 Chạm TP${e.level} · ${name}`, `Mức TP${e.level}: ${price(e.target)} (${e.level}R)`,
      `Điểm vào S/R: ${price(e.entry)}`);
    if (e.precision === 'candle') lines.push(`Nến M5 đã đóng xác nhận giá chạm hoặc vượt TP${e.level}`);
  } else if (e.type === 'hit') {
    lines.push(`🛑 Chạm SL · ${name}`, `Mức SL: ${price(e.stop)}`, `Điểm vào S/R: ${price(e.entry)}`,
      stopClass(e.side, e.entry, e.stop));
    if (e.precision === 'candle') lines.push('Nến M5 đã đóng xác nhận giá chạm hoặc vượt SL');
  } else {
    throw Error('Unconfigured Signal event');
  }
  if (validPrice(e.risk)) lines.push(`Khoảng rủi ro 1R: ${price(e.risk)}`);
  if (e.precision === 'trade') lines.push(`Giá giao dịch quan sát: ${price(e.seen)}`);
  const timeLabel = e.precision === 'candle' ? 'Nến đóng' : e.precision === 'resync' ? 'Đồng bộ lúc' : 'Thời điểm';
  return [...lines, `${timeLabel}: ${formatTime(e.at)} (giờ Việt Nam)`,
    `https://backcomtrader.vn/vi/tools/chart?tab=signal&sig=${symbol}`].join('\n');
}

const snapshotUrl = 'https://api.hyperliquid.xyz/info';
function mergeBars(base, extra, limit) {
  return [...new Map([...base, ...extra].map(b => [b.time, b])).values()].sort((a, b) => a.time - b.time).slice(-limit);
}

async function fetchBars(symbol, interval, duration, base, end, limit) {
  const last = base.at(-1)?.time * 1000;
  const startTime = Number.isFinite(last) ? Math.max(end - limit * duration, last - 3 * duration) : end - limit * duration;
  const response = await fetch(snapshotUrl, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'candleSnapshot', req: { coin: coins[symbol], interval, startTime, endTime: end } }),
    signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw Error(`HTTP ${response.status} (${interval})`);
  const rows = await response.json();
  if (!Array.isArray(rows)) throw Error(`Invalid ${interval} market response`);
  const bars = rows.filter(r => r.s === coins[symbol] && r.i === interval && Number.isSafeInteger(r.t) && r.t % duration === 0)
    .map(r => ({ time: r.t / 1000, open: +r.o, high: +r.h, low: +r.l, close: +r.c, volume: +r.v }));
  return mergeBars(base, bars, limit);
}

function main() {
  const env = process.env;
  const observe = process.argv.includes('--observe');
  const chat = Number(env.TELEGRAM_SIGNAL_CHAT_ID), thread = Number(env.TELEGRAM_SIGNAL_THREAD_ID);
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  if (!observe && (!/^\d+:[\w-]+$/.test(token ?? '') || !/^-100\d+$/.test(String(chat)) || thread !== 62)) {
    throw Error('The Telegram forum destination and token must be configured');
  }
  const data = new DatabaseSync(observe ? ':memory:' : join(env.STATE_DIRECTORY || '/var/lib/backcomtrader-topic-signals', 'live.db'));
  data.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS live_positions (symbol TEXT PRIMARY KEY, body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS live_outbox (id TEXT PRIMARY KEY, symbol TEXT NOT NULL, payload TEXT NOT NULL,
      created_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'queued', next_at INTEGER NOT NULL DEFAULT 0, message_id INTEGER);`);
  const update = data.prepare('INSERT INTO live_positions VALUES (?,?) ON CONFLICT(symbol) DO UPDATE SET body=excluded.body');
  const add = data.prepare('INSERT OR IGNORE INTO live_outbox (id,symbol,payload,created_at) VALUES (?,?,?,?)');
  const due = data.prepare(`SELECT item.* FROM live_outbox item
    WHERE item.status='queued' AND item.next_at<=$now AND item.created_at>$cutoff
      AND NOT EXISTS (SELECT 1 FROM live_outbox earlier
        WHERE earlier.symbol=item.symbol AND earlier.rowid<item.rowid AND earlier.status='queued'
          AND earlier.created_at>$cutoff)
    ORDER BY item.rowid LIMIT 1`);
  const mark = data.prepare('UPDATE live_outbox SET status=?, next_at=?, message_id=? WHERE id=?');
  const positions = new Map(data.prepare('SELECT symbol,body FROM live_positions').all().map(r => [r.symbol, JSON.parse(r.body)]));
  const caches = new Map(Object.keys(coins).map(symbol => [symbol, { p15: [], t5: [], through: 0, p15At: 0, retryAt: 0 }]));
  const quoteBuffer = new Map(Object.keys(coins).map(symbol => [symbol, []]));
  const publicState = {};
  const published = env.TELEGRAM_SIGNAL_SNAPSHOT || '/var/lib/backcomtrader/data/hub/signals/live.json';
  const require = createRequire(import.meta.url);
  const coreFile = env.HUB_SIGNAL_CORE || '/var/www/backcomtrader/current/assets/js/pages/hub-signal.js';
  let loadedPath, core;
  const signalCore = () => {
    const path = realpathSync(coreFile);
    if (path !== loadedPath) {
      const loaded = require(path);
      if (typeof loaded.engine2 !== 'function') throw Error('Chart Signal engine unavailable');
      if (loadedPath) delete require.cache[loadedPath];
      loadedPath = path;
      core = loaded;
    }
    return core;
  };
  const persist = (symbol, position, events) => {
    data.exec('BEGIN IMMEDIATE');
    try {
      update.run(symbol, JSON.stringify(position));
      for (const e of events) add.run(`${symbol}:${e.id}`, symbol, JSON.stringify(e), e.at);
      data.exec('COMMIT');
      positions.set(symbol, position);
    } catch (error) { data.exec('ROLLBACK'); throw error; }
  };
  const publish = () => {
    if (observe) return;
    const temp = `${published}.tmp`;
    writeFileSync(temp, JSON.stringify({ u: Date.now(), engine: 'bct-pivot-v2', coins: publicState }), { mode: 0o644 });
    renameSync(temp, published);
  };
  const onTrade = (symbol, trade) => {
    const position = positions.get(symbol);
    if (!position || trade.time >= position.through + M5) {
      const pending = quoteBuffer.get(symbol);
      if (pending.length < 4000) pending.push(trade);
      return;
    }
    const next = { ...position };
    const events = tradeEvents(next, trade, Date.now());
    if (!events.length) return;
    persist(symbol, next, events);
    if (next.stoppedAt && publicState[symbol]) { publicState[symbol].stoppedAt = next.stoppedAt; publish(); }
  };
  const refreshMarket = async (symbol, boundary) => {
    const cache = caches.get(symbol);
    if (cache.through >= boundary || cache.retryAt > Date.now()) return;
    const pivotBoundary = intervalAt(boundary, M15);
    const readAt = Date.now();
    const [p15, t5] = await Promise.all([
      cache.p15At >= pivotBoundary ? cache.p15 : fetchBars(symbol, '15m', M15, cache.p15, readAt, 2000),
      fetchBars(symbol, '5m', M5, cache.t5, readAt, 1500),
    ]);
    if (p15.length < 40 || t5.length < 40) throw Error('Insufficient candle history');
    Object.assign(cache, { p15, t5, p15At: pivotBoundary });
    const barMap = new Map(t5.map(b => [b.time * 1000 + M5, b]));
    const saved = positions.get(symbol);
    const current = saved && boundary - saved.through <= LIVE_WINDOW ? saved : null;
    const start = current ? current.through + M5 : boundary;
    const clock = signalCore();
    const evaluate = at => clock.engine2(p15.filter(b => b.time * 1000 + M15 <= at),
      t5.filter(b => b.time * 1000 + M5 <= at), { ...clock.PIVOT.perp, includeEntry: true });
    let engine, pos = current;
    const events = [];
    for (let at = start; at <= boundary; at += M5) {
      engine = evaluate(at);
      const next = current ? advancePosition(pos, engine, barMap.get(at), at) : recoverPosition(saved, engine, at);
      pos = next.position;
      events.push(...next.events);
    }
    if (!engine) {
      // Resume inside a boundary already processed before restart, including rows saved before TP tracking.
      engine = evaluate(boundary);
      pos = advancePosition(pos, engine, null, boundary).position;
    }
    persist(symbol, pos, events);
    cache.through = boundary;
    const { n, ne, nt, ns, x, nb, g } = engine;
    publicState[symbol] = { n, ne, nt, ns, x, nb, g: g.slice(-16), through: boundary, stoppedAt: pos.stoppedAt || null };
    const pending = quoteBuffer.get(symbol);
    quoteBuffer.set(symbol, []);
    for (const trade of pending.sort((a, b) => a.time - b.time)) if (trade.time >= boundary) onTrade(symbol, trade);
    console.log(JSON.stringify({ market: markets[symbol], through: new Date(boundary).toISOString(), engine: engine.engine,
      side: validSide(n) ? direction(n) : null, sl: ns, stopped: Boolean(pos.stoppedAt), events: events.map(e => e.type) }));
  };

  let refreshing = false;
  async function refresh() {
    if (refreshing) return;
    const boundary = intervalAt(Date.now() - 5_000);
    const pending = Object.keys(coins).filter(symbol => {
      const cache = caches.get(symbol);
      return cache.through < boundary && cache.retryAt <= Date.now();
    });
    if (!pending.length) return;
    refreshing = true;
    try {
      await Promise.all(pending.map(symbol => refreshMarket(symbol, boundary).catch(error => {
        caches.get(symbol).retryAt = Date.now() + 25_000;
        console.warn(`Signal feed ${symbol}: ${error.message}`);
      })));
      if (Object.keys(publicState).length) publish();
    } finally { refreshing = false; }
  }

  let delay = 1000;
  const byCoin = new Map(Object.entries(coins).map(([symbol, coin]) => [coin, symbol]));
  function connect() {
    const ws = new WebSocket('wss://api.hyperliquid.xyz/ws');
    let ping, lastMessage = Date.now();
    const deadline = setTimeout(() => ws.close(), 15_000);
    ws.addEventListener('open', () => {
      clearTimeout(deadline);
      for (const coin of byCoin.keys()) ws.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'trades', coin } }));
      ping = setInterval(() => {
        if (Date.now() - lastMessage > 55_000) ws.close();
        else if (ws.readyState === WebSocket.OPEN) ws.send('{"method":"ping"}');
      }, 20_000);
    });
    ws.addEventListener('message', event => {
      lastMessage = Date.now();
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg.channel === 'subscriptionResponse') {
        const symbol = byCoin.get(msg.data?.subscription?.coin);
        if (symbol && msg.data.subscription.type === 'trades') console.log(`Signal live trades subscribed: ${markets[symbol]}`);
        delay = 1000;
        return;
      }
      if (msg.channel !== 'trades' || !Array.isArray(msg.data)) return;
      for (const trade of msg.data) {
        const symbol = byCoin.get(trade.coin);
        if (symbol && Number.isSafeInteger(trade.time) && validPrice(+trade.px)) onTrade(symbol, { time: trade.time, price: +trade.px });
      }
    });
    ws.addEventListener('error', () => console.warn('Signal trade stream error'));
    ws.addEventListener('close', () => {
      clearTimeout(deadline);
      clearInterval(ping);
      setTimeout(connect, delay);
      delay = Math.min(delay * 2, 30_000);
    });
  }

  const flush = () => {
    const now = Date.now();
    const row = due.get({ now, cutoff: now - LIVE_WINDOW });
    if (!row) return;
    const event = JSON.parse(row.payload);
    const text = alertText(row.symbol, event);
    mark.run('uncertain', 0, null, row.id); // never blindly repeat an ambiguously accepted post
    const result = observe ? { status: 'observed' } : sendTelegram(token, chat, thread, text);
    mark.run(result.status === 'retry' ? 'queued' : result.status, result.retryAt || 0, result.messageId || null, row.id);
    console.log(JSON.stringify({ event: row.id, type: event.type, ...result }));
  };
  connect();
  refresh().catch(error => console.error(error.message));
  setInterval(() => {
    refresh().catch(error => console.error(error.message));
  }, 5_000);
  setInterval(flush, 1000);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
