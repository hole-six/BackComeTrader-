// OANDA v20 data feed for the chart relay: XAUUSD, XAGUSD, FX pairs and OANDA CFDs priced like TradingView's OANDA:* symbols.
//
// Configured by server/oanda-setup.mjs (OANDA_API_TOKEN, OANDA_ACCOUNT_ID, OANDA_ENV in /etc/backcomtrader/api.env). The token
// stays on the server: browsers only see /api/market/* (bars + the shared SSE stream). Without the keys nothing here runs.
//   candles  GET  <api>/v3/instruments/{inst}/candles?price=M&granularity=…&count=…[&to=…]
//            alignmentTimezone=America/New_York + dailyAlignment=17 (+ weeklyAlignment=Friday): the 17:00 New York day and
//            17:00-anchored H4 bars TradingView draws for OANDA symbols. Daily bars are relabelled to their trading date
//            (00:00 UTC, the same fxDay label the Yahoo FX path uses), weekly bars to the Monday of their week.
//   prices   GET  <stream>/v3/accounts/{id}/pricing/stream?instruments=…   ONE shared connection for every instrument somebody
//            watches (MarketStream fans the ticks out through /api/market/stream). OANDA sends a HEARTBEAT every 5 s; no data
//            for 20 s = dead connection → reconnect. Reconnects back off 1 s → 60 s (5 min after 401/403), and never more than
//            one new connection per 2 s (OANDA allows 2 per second).
//   limits   REST ≤ 10 requests/s and ≤ 4 in flight (OANDA documents 100/s per connection); candles are cached by Market.
// Instruments: the account's own list (GET /v3/accounts/{id}/instruments, refreshed every 6 h) decides which relay ids are
// served by OANDA, so CFDs simply stay off on accounts (e.g. OANDA US) that do not offer them.
import { fxDay } from './session.mjs';

export const OANDA_HOSTS = {
  practice: { api: 'https://api-fxpractice.oanda.com', stream: 'https://stream-fxpractice.oanda.com' },
  live: { api: 'https://api-fxtrade.oanda.com', stream: 'https://stream-fxtrade.oanda.com' },
};
/** relay timeframe -> OANDA granularity */
export const GRANULARITY = { '1m': 'M1', '5m': 'M5', '15m': 'M15', '30m': 'M30', '1h': 'H1', '4h': 'H4', '1d': 'D', '1w': 'W' };
/** timeframes only OANDA-served symbols have on the relay */
export const OANDA_ONLY_TFS = new Set(['4h', '1w']);

// OANDA CFDs offered on the chart when the account has them: [relay id, instrument, name, category]
export const OANDA_CFDS = [
  ['OA:SPX500USD', 'SPX500_USD', 'US SPX 500 (OANDA CFD)', 'index'], ['OA:NAS100USD', 'NAS100_USD', 'US Nas 100 (OANDA CFD)', 'index'],
  ['OA:US30USD', 'US30_USD', 'US Wall St 30 (OANDA CFD)', 'index'], ['OA:DE30EUR', 'DE30_EUR', 'Germany 30 (OANDA CFD)', 'index'],
  ['OA:JP225USD', 'JP225_USD', 'Japan 225 (OANDA CFD)', 'index'], ['OA:WTICOUSD', 'WTICO_USD', 'West Texas Oil (OANDA CFD)', 'commodity'],
  ['OA:BCOUSD', 'BCO_USD', 'Brent Crude Oil (OANDA CFD)', 'commodity'],
];
const CFD_INST = new Map(OANDA_CFDS.map(([id, inst]) => [id, inst]));

/** OANDA instrument name for a relay id (FX:EURUSD -> EUR_USD, FX:XAUUSD -> XAU_USD, OA:SPX500USD -> SPX500_USD) or null. */
export function instrumentOf(id) {
  if (CFD_INST.has(id)) return CFD_INST.get(id);
  const m = /^FX:([A-Z]{3})([A-Z]{3})$/.exec(String(id));
  return m ? `${m[1]}_${m[2]}` : null;
}

/** OANDA time ("1796350591.000000000" with Accept-Datetime-Format: UNIX, or RFC 3339) -> unix seconds. */
export function parseTime(s) {
  const v = String(s ?? '');
  if (/^\d+(\.\d+)?$/.test(v)) return Math.floor(+v);
  const ms = Date.parse(v.replace(/(\.\d{3})\d+/, '$1'));
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

const px = (x) => +(+x).toPrecision(8);
/** Mid OHLC of a candle (price=M gives .mid; price=BA gives .bid/.ask, averaged). */
function midOf(c) {
  if (c.mid) return c.mid;
  if (c.bid && c.ask) { const o = {}; for (const k of ['o', 'h', 'l', 'c']) o[k] = (+c.bid[k] + +c.ask[k]) / 2; return o; }
  return null;
}

/**
 * GET …/candles answer -> relay bars [{t, o, h, l, c, v}] (v = OANDA tick volume, like TradingView's OANDA volume).
 * 1d: labelled with the trading date (the 17:00 NY day Tue 17:00 → Wed 17:00 is Wed 00:00 UTC); 1w: the Monday of the week.
 */
export function parseCandles(j, tf) {
  const out = [];
  for (const c of j?.candles || []) {
    const q = midOf(c); let t = parseTime(c.time);
    if (!q || t == null) continue;
    const o = px(q.o), h = px(q.h), l = px(q.l), cl = px(q.c);
    if (!(o > 0) || !(cl > 0)) continue;
    if (tf === '1d') t = fxDay(t);
    else if (tf === '1w') { t = fxDay(t); const dow = new Date(t * 1000).getUTCDay(); t += dow === 6 ? 2 * 86400 : dow === 0 ? 86400 : -((dow + 6) % 7) * 86400; }
    out.push({ t, o, h: Math.max(h, o, cl), l: Math.min(l, o, cl), c: cl, v: +c.volume || 0 });
  }
  out.sort((a, b) => a.t - b.t);
  const dd = [];
  for (const b of out) { const last = dd[dd.length - 1]; if (last && last.t === b.t) dd[dd.length - 1] = b; else dd.push(b); }
  return dd;
}

/** One pricing-stream line -> {type:'PRICE', instrument, t, bid, ask, mid, tradeable} | {type:'HEARTBEAT', t} | null. */
export function parseStreamLine(line) {
  const s = String(line).trim();
  if (!s) return null;
  let m; try { m = JSON.parse(s); } catch { return null; }
  if (m?.type === 'HEARTBEAT') return { type: 'HEARTBEAT', t: parseTime(m.time) };
  if (m?.type !== 'PRICE' || !m.instrument) return null;
  const bid = +(m.bids?.[0]?.price ?? m.closeoutBid), ask = +(m.asks?.[0]?.price ?? m.closeoutAsk);
  if (!(bid > 0) || !(ask > 0)) return null;
  return { type: 'PRICE', instrument: String(m.instrument), t: parseTime(m.time), bid, ask, mid: px((bid + ask) / 2), tradeable: m.tradeable !== false };
}

/** Splits a chunked byte stream into newline-delimited messages. */
export class LineSplitter {
  constructor() { this.buf = ''; this.dec = new TextDecoder(); }
  push(chunk) {
    this.buf += typeof chunk === 'string' ? chunk : this.dec.decode(chunk, { stream: true });
    const lines = this.buf.split('\n');
    this.buf = lines.pop();
    if (this.buf.length > 1 << 20) this.buf = ''; // no newline in 1 MB: not a pricing stream
    return lines.map(parseStreamLine).filter(Boolean);
  }
}

export class OandaError extends Error {
  constructor(msg, status = 502) { super(msg); this.status = status; }
}

/** REST client (candles, pricing, account instruments). The token never appears in errors or logs. */
export class Oanda {
  constructor({ token, accountId, env = 'practice', price = 'M', fetchImpl = globalThis.fetch, now = Date.now, log = console, timeoutMs = 10_000, minGapMs = 100 } = {}) {
    this.token = String(token || '').trim();
    this.accountId = String(accountId || '').trim();
    this.env = env === 'live' ? 'live' : 'practice';
    this.hosts = OANDA_HOSTS[this.env];
    this.price = price === 'BA' ? 'BA' : 'M';
    this.fetchImpl = fetchImpl;
    this.now = now;
    this.log = log;
    this.timeoutMs = timeoutMs;
    this.minGapMs = minGapMs;
    this.nextAt = 0; this.inFlight = 0; this.waiters = [];
    this.available = null; // Set of instrument names on the account (null until loaded)
    this.instAt = 0;
    this.unauthorizedUntil = 0;
    this.readyHandlers = new Set();
    this.stats = { requests: 0, errors: 0 };
  }

  get configured() { return Boolean(this.token && this.accountId); }
  /** Configured, instruments known and the token not rejected recently. */
  get ready() { return this.configured && !!this.available && this.now() >= this.unauthorizedUntil; }
  serves(inst) { return !!inst && this.ready && this.available.has(inst); }
  onReady(fn) { this.readyHandlers.add(fn); return () => this.readyHandlers.delete(fn); }

  headers() { return { Authorization: `Bearer ${this.token}`, 'Accept-Datetime-Format': 'UNIX', Accept: 'application/json' }; }

  async slot() {
    while (this.inFlight >= 4) await new Promise((r) => this.waiters.push(r));
    this.inFlight++;
    const t = this.now(), wait = Math.max(0, this.nextAt - t);
    this.nextAt = Math.max(t, this.nextAt) + this.minGapMs;
    if (wait) await new Promise((r) => setTimeout(r, wait));
  }
  release() { this.inFlight--; const w = this.waiters.shift(); if (w) w(); }

  /** GET <api><path> -> JSON. 401/403 pause OANDA use for 5 min (the relay falls back to its public sources). */
  async get(path) {
    if (!this.configured) throw new OandaError('oanda: not configured', 503);
    await this.slot();
    this.stats.requests++;
    try {
      const r = await this.fetchImpl(this.hosts.api + path, { headers: this.headers(), signal: AbortSignal.timeout(this.timeoutMs) });
      const text = await r.text();
      let j = null; try { j = JSON.parse(text); } catch { /* not JSON */ }
      if (r.status === 401 || r.status === 403) { this.unauthorizedUntil = this.now() + 300_000; throw new OandaError(`oanda: HTTP ${r.status} (token rejected)`, r.status); }
      if (!r.ok) throw new OandaError(`oanda: HTTP ${r.status}${j?.errorMessage ? ' ' + String(j.errorMessage).slice(0, 120) : ''}`, r.status === 404 || r.status === 400 ? r.status : 502);
      if (!j) throw new OandaError('oanda: no JSON');
      return j;
    } catch (e) {
      this.stats.errors++;
      if (e instanceof OandaError) throw e;
      throw new OandaError(`oanda: ${e.name === 'TimeoutError' ? 'timeout' : e.message}`);
    } finally { this.release(); }
  }

  /** The account's instrument names (cached 6 h; a failed refresh keeps the last list). */
  async loadInstruments(force = false) {
    if (!force && this.available && this.now() - this.instAt < 6 * 3600_000) return this.available;
    const was = this.ready;
    const j = await this.get(`/v3/accounts/${encodeURIComponent(this.accountId)}/instruments`);
    const names = (j.instruments || []).map((i) => i && i.name).filter((n) => /^[A-Z0-9]{2,12}_[A-Z]{3}$/.test(n));
    if (!names.length) throw new OandaError('oanda: the account lists no instruments');
    this.available = new Set(names); this.instAt = this.now();
    if (!was && this.ready) for (const fn of this.readyHandlers) { try { fn(); } catch (e) { this.log.warn?.('[oanda] ready handler', e.message); } }
    return this.available;
  }

  /** Start: load the instrument list now (retry in 1 min on failure) and refresh it every 6 h. */
  start() {
    if (!this.configured || this.timer) return;
    const run = async () => {
      let ms = 6 * 3600_000;
      try { await this.loadInstruments(true); } catch (e) { ms = 60_000; this.log.warn?.('[oanda] instruments:', e.message); }
      this.timer = setTimeout(run, ms); this.timer.unref?.();
    };
    this.timer = setTimeout(run, 0); this.timer.unref?.();
  }
  stop() { clearTimeout(this.timer); this.timer = null; }

  /** Candles for `tf` (relay timeframe): the latest `count`, or the `count` before `to` (unix s, exclusive). */
  async candles(inst, tf, { count = 500, to = null } = {}) {
    const g = GRANULARITY[tf];
    if (!g) throw new OandaError('oanda: bad timeframe', 400);
    const q = new URLSearchParams({ price: this.price, granularity: g, count: String(Math.max(1, Math.min(5000, count))), alignmentTimezone: 'America/New_York', dailyAlignment: '17', weeklyAlignment: 'Friday' });
    if (to) q.set('to', String(Math.floor(to)));
    const j = await this.get(`/v3/instruments/${encodeURIComponent(inst)}/candles?${q}`);
    return parseCandles(j, tf); // Market.bars() cuts at `to` on the relabelled times
  }

  /** Current prices: [{instrument, bid, ask, mid, t}] */
  async pricing(insts) {
    const j = await this.get(`/v3/accounts/${encodeURIComponent(this.accountId)}/pricing?instruments=${insts.map(encodeURIComponent).join(',')}`);
    return (j.prices || []).map((p) => parseStreamLine(JSON.stringify({ ...p, type: 'PRICE' }))).filter(Boolean);
  }
}

/**
 * The one shared OANDA pricing stream. setInstruments() is called whenever the watched set changes; the connection is
 * (re)opened with the new list after a short debounce and closed `idleMs` after nobody watches anything.
 */
export class OandaPriceStream {
  constructor(oanda, { onPrice, log = console, now = Date.now, timers = { setTimeout, clearTimeout, setInterval, clearInterval }, idleMs = 30_000, staleMs = 20_000, debounceMs = 500, minConnectGapMs = 2000 } = {}) {
    this.o = oanda; this.onPrice = onPrice; this.log = log; this.now = now; this.timers = timers;
    this.idleMs = idleMs; this.staleMs = staleMs; this.debounceMs = debounceMs; this.minConnectGapMs = minConnectGapMs;
    this.want = new Set(); this.cur = ''; this.ac = null; this.backoff = 0; this.lastConnect = 0; this.lastData = 0;
    this.t = 0; this.dog = 0; this.closed = false; this.gen = 0;
    this.stats = { connects: 0, prices: 0, heartbeats: 0, errors: 0 };
  }

  get connected() { return !!this.ac; }

  setInstruments(list) {
    this.want = new Set(list);
    const key = [...this.want].sort().join(',');
    if (key === this.cur && (this.ac || !key)) { if (key) this.timers.clearTimeout(this.idleT); return; }
    this.timers.clearTimeout(this.t);
    if (!key) { // nobody watches: keep the connection a little (page reloads, symbol switches), then close it
      this.timers.clearTimeout(this.idleT);
      this.idleT = this.timers.setTimeout(() => { if (!this.want.size) this.disconnect(); }, this.idleMs); this.idleT?.unref?.();
      return;
    }
    this.timers.clearTimeout(this.idleT);
    this.t = this.timers.setTimeout(() => this.connect(), this.debounceMs); this.t?.unref?.();
  }

  disconnect() {
    this.gen++;
    try { this.ac?.abort(); } catch { /* gone */ }
    this.ac = null; this.cur = '';
    this.timers.clearInterval(this.dog); this.dog = 0;
  }

  close() { this.closed = true; this.timers.clearTimeout(this.t); this.timers.clearTimeout(this.idleT); this.disconnect(); }

  /** Reconnect after a failure: 1 s doubling to 60 s (5 min when OANDA rejected the token). */
  retry(status) {
    if (this.closed) return;
    this.backoff = status === 401 || status === 403 ? 300_000 : Math.min(60_000, this.backoff ? this.backoff * 2 : 1000);
    this.timers.clearTimeout(this.t);
    this.t = this.timers.setTimeout(() => this.connect(), this.backoff); this.t?.unref?.();
  }

  async connect() {
    if (this.closed) return;
    const insts = [...this.want].sort();
    if (!insts.length || !this.o.configured) { this.disconnect(); return; }
    const gap = this.lastConnect + this.minConnectGapMs - this.now();
    if (gap > 0) { this.timers.clearTimeout(this.t); this.t = this.timers.setTimeout(() => this.connect(), gap); this.t?.unref?.(); return; }
    this.disconnect();
    const gen = this.gen, ac = new AbortController();
    this.ac = ac; this.cur = insts.join(','); this.lastConnect = this.now(); this.lastData = this.now();
    this.stats.connects++;
    const url = `${this.o.hosts.stream}/v3/accounts/${encodeURIComponent(this.o.accountId)}/pricing/stream?instruments=${insts.map(encodeURIComponent).join(',')}&snapshot=true`;
    this.dog = this.timers.setInterval(() => {
      if (gen === this.gen && this.now() - this.lastData > this.staleMs) { this.log.warn?.('[oanda] pricing stream: no heartbeat for 20 s, reconnecting'); this.stats.errors++; this.disconnect(); this.retry(); }
    }, 5000);
    this.dog?.unref?.();
    let status = 0;
    try {
      const r = await this.o.fetchImpl(url, { headers: this.o.headers(), signal: ac.signal });
      status = r.status;
      if (!r.ok || !r.body) {
        try { await r.body?.cancel(); } catch { /* ignore */ }
        if (status === 401 || status === 403) this.o.unauthorizedUntil = this.o.now() + 300_000;
        throw new OandaError(`pricing stream HTTP ${status}${status === 401 || status === 403 ? ' (token rejected)' : ''}`, status);
      }
      const split = new LineSplitter();
      for await (const chunk of r.body) {
        if (gen !== this.gen) break;
        this.lastData = this.now();
        for (const m of split.push(chunk)) this.handle(m);
      }
      if (gen === this.gen) throw new OandaError('pricing stream ended');
    } catch (e) {
      if (gen !== this.gen || this.closed) return; // replaced / closed on purpose
      this.stats.errors++;
      this.log.warn?.(`[oanda] ${e.message}; reconnecting in ${Math.round(Math.min(60_000, this.backoff ? this.backoff * 2 : 1000) / 1000)} s`);
      this.disconnect();
      this.retry(status);
    }
  }

  handle(m) {
    if (m.type === 'HEARTBEAT') { this.stats.heartbeats++; this.backoff = 0; return; }
    this.stats.prices++; this.backoff = 0;
    try { this.onPrice?.(m); } catch (e) { this.log.warn?.('[oanda] onPrice', e.message); }
  }
}
