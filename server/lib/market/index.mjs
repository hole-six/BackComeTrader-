// Market-data relay behind /api/market/*: the chart's VN stocks, US stocks/ETFs, CME futures, forex and macro series.
//
// Upstreams (public, keyless, answer from the VPS over IPv4; verified 2026-12-02):
//   vn     https://dchart-api.vndirect.com.vn/dchart/history        (TradingView UDF; 1/5/15/30/60 min + D)
//          https://histdatafeed.vps.com.vn/tradingview/history       (same format; fallback when VNDirect fails)
//   yahoo  https://query1.finance.yahoo.com/v8/finance/chart/<sym>   (query2 as fallback; 1m/5m/15m/30m/60m/1d)
// Only symbols listed in the catalog are ever requested (see catalog.mjs), so no request parameter reaches an
// upstream URL unchecked. Results are cached in memory and, for the slower-changing ones, in SQLite (market_cache),
// with in-flight de-duplication and a small per-host concurrency cap.
// Daily forex bars follow TradingView's FX day (17:00 New York roll): they are built from Yahoo's hourly bars (served for
// ~2 years); older days fall back to Yahoo's own daily bars (London-midnight days). Futures / ICE dailies already follow the
// exchange session (settlement close), stocks use the exchange date.
// OANDA (lib/market/oanda.mjs, optional): when OANDA_API_TOKEN / OANDA_ACCOUNT_ID are set and the account lists the
// instrument, FX pairs, the hidden spot metals FX:XAUUSD / FX:XAGUSD and the OA:* CFDs are served from OANDA candles (17:00 New
// York alignment, also 4h and 1w), with Yahoo as the fallback for FX pairs. Without OANDA the spot metals have no relay bars
// (the chart draws Hyperliquid candles) and only a live price from Swissquote (lib/market/swissquote.mjs, via MarketStream).
import { buildCatalog, SYM_RE } from './catalog.mjs';
import { fxDay, marketLive } from './session.mjs';
import { instrumentOf, OANDA_ONLY_TFS } from './oanda.mjs';
import { SQ_INSTRUMENTS } from './swissquote.mjs';

export { SYM_RE };
export const TFS = { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1d': 86400, '1w': 604800 };
const VN_RES = { '1m': '1', '5m': '5', '15m': '15', '30m': '30', '1h': '60', '1d': 'D' };
const Y_INT = { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '60m', '1d': '1d' };
// Yahoo serves intraday only this far back (seconds): 1m for 30 days in <= 7-day windows, 5-30m for 60 days, 1h for 730 days
const Y_BACK = { '1m': 29 * 86400, '5m': 59 * 86400, '15m': 59 * 86400, '30m': 59 * 86400, '1h': 729 * 86400 };
// trading minutes per weekday, used to turn "N bars" into a calendar window
const SESSION_MIN = { vn: 225, usstock: 390, idx: 450, fx: 1380 };
const LIMIT_BUCKETS = [10, 300, 1000, 2000, 5000];
// Yahoo answers 429 to full browser UA strings sent without a browser fingerprint (and to curl); this one passes.
const UA = 'Mozilla/5.0 (compatible; chart-relay/1.0)';

export class UpstreamError extends Error {
  constructor(msg, status = 502) { super(msg); this.status = status; }
}

export class Market {
  /**
   * @param {object} o
   * @param {import('node:sqlite').DatabaseSync} [o.db]  SQLite handle for the disk cache (optional)
   * @param {Function} [o.fetchImpl]  fetch (tests inject a fake)
   * @param {Function} [o.now]        clock in ms
   */
  constructor({ db = null, fetchImpl = globalThis.fetch, now = Date.now, log = console, timeoutMs = 8000, catalog = null, oanda = null } = {}) {
    this.db = db;
    this.oanda = oanda && oanda.configured ? oanda : null; // lib/market/oanda.mjs Oanda client (optional)
    this.fetchImpl = fetchImpl;
    this.now = now;
    this.log = log;
    this.timeoutMs = timeoutMs;
    this.cat = catalog || buildCatalog();
    this.mem = new Map(); // key -> {exp, data}
    this.inflight = new Map();
    this.active = new Map(); // host -> running count
    this.waiters = new Map();
    this.stats = { upstream: 0, memHit: 0, diskHit: 0 };
    if (db) {
      db.exec('CREATE TABLE IF NOT EXISTS market_cache (k TEXT PRIMARY KEY, exp INTEGER NOT NULL, body TEXT NOT NULL)');
      this.qGet = db.prepare('SELECT exp, body FROM market_cache WHERE k = ?');
      this.qPut = db.prepare('INSERT OR REPLACE INTO market_cache (k, exp, body) VALUES (?, ?, ?)');
      this.qSweep = db.prepare('DELETE FROM market_cache WHERE exp < ?');
    }
  }

  symbol(id) { return this.cat.byId.get(id) || null; }

  /** OANDA instrument serving this symbol now (configured, account lists it, token not rejected), else null. */
  oandaInst(s) {
    if (!this.oanda || !s) return null;
    const i = instrumentOf(s.id);
    return this.oanda.serves(i) ? i : null;
  }
  /** Which live feed MarketStream uses for a symbol: 'oanda' | 'sq' (Swissquote) | s.up ('yahoo' | 'vn'). */
  liveUp(s) { return this.oandaInst(s) ? 'oanda' : SQ_INSTRUMENTS[s.id] ? 'sq' : s.up; }
  /** 4h / 1w bars exist only for OANDA-served symbols. */
  tfAllowed(s, tf) { return !OANDA_ONLY_TFS.has(tf) || !!this.oandaInst(s); }
  /** What the client needs to pick feeds: OANDA on/off and the relay ids it serves, plus the spot-price fallbacks. */
  sources() {
    const on = !!(this.oanda && this.oanda.ready);
    const syms = on ? this.cat.items.filter((s) => this.oandaInst(s)).map((s) => s.id) : [];
    const extra = on ? this.cat.items.filter((s) => s.src === 'OANDA' && this.oandaInst(s)).map((s) => [s.id, s.name, s.exch, s.cat]) : [];
    return { oanda: { on, env: on ? this.oanda.env : null, syms, extra }, spot: { src: 'swissquote', syms: Object.keys(SQ_INSTRUMENTS) } };
  }

  /** The catalog payload for the client (rows are [id, name, exchange, category(, extra)]). */
  catalog() {
    if (!this._payload) this._payload = { v: 1, generated: this.cat.generated, count: this.cat.rows.length, rows: this.cat.rows };
    return this._payload;
  }

  sweep() {
    const t = this.now();
    for (const [k, v] of this.mem) if (v.exp <= t) this.mem.delete(k);
    try { this.qSweep?.run(t); } catch (e) { this.log.warn?.('[market] sweep', e.message); }
  }

  // ---------- cache ----------
  // staleMs > 0: stale-while-revalidate — an entry up to staleMs past its expiry is answered at once (memory, ~1 ms)
  // while one background request refreshes it, so a popular chart never waits for the upstream after its TTL ran out.
  async cached(key, ttlMs, persist, fn, staleMs = 0) {
    const t = this.now();
    const m = this.mem.get(key);
    if (m && m.exp > t) { this.stats.memHit++; return m.data; }
    if (m && staleMs && m.exp + staleMs > t) {
      this.stats.staleHit = (this.stats.staleHit || 0) + 1;
      if (!this.inflight.has(key)) this.cached(key, ttlMs, persist, fn).catch((e) => this.log.warn?.('[market] refresh', e.message));
      return m.data;
    }
    if (persist && this.qGet) {
      const row = this.qGet.get(key);
      if (row && row.exp > t) {
        try { const data = JSON.parse(row.body); this.memPut(key, row.exp, data); this.stats.diskHit++; return data; } catch { /* rebuild */ }
      }
    }
    if (this.inflight.has(key)) return this.inflight.get(key);
    const p = (async () => {
      const data = await fn();
      const exp = this.now() + ttlMs;
      this.memPut(key, exp, data);
      if (persist && this.qPut) { try { this.qPut.run(key, exp, JSON.stringify(data)); } catch (e) { this.log.warn?.('[market] cache write', e.message); } }
      return data;
    })();
    this.inflight.set(key, p);
    try { return await p; } finally { this.inflight.delete(key); }
  }
  memPut(key, exp, data) {
    this.mem.set(key, { exp, data });
    if (this.mem.size > 3000) this.mem.delete(this.mem.keys().next().value);
  }

  // ---------- upstream fetch (timeout, per-host concurrency 4) ----------
  async getJson(url) {
    const host = new URL(url).host;
    while ((this.active.get(host) || 0) >= 4) await new Promise((r) => { const q = this.waiters.get(host) || []; q.push(r); this.waiters.set(host, q); });
    this.active.set(host, (this.active.get(host) || 0) + 1);
    this.stats.upstream++;
    try {
      const r = await this.fetchImpl(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: AbortSignal.timeout(this.timeoutMs) });
      const text = await r.text();
      let j = null;
      try { j = JSON.parse(text); } catch { /* not JSON */ }
      if (!r.ok && !(j && j.chart)) throw new UpstreamError(`${host} HTTP ${r.status}`);
      if (!j) throw new UpstreamError(`${host} sent no JSON`);
      return j;
    } catch (e) {
      if (e instanceof UpstreamError) throw e;
      throw new UpstreamError(`${host} ${e.name === 'TimeoutError' ? 'timeout' : e.message}`);
    } finally {
      this.active.set(host, this.active.get(host) - 1);
      const q = this.waiters.get(host);
      if (q && q.length) q.shift()();
    }
  }

  // ---------- bars ----------
  /** Calendar window [from, to) (seconds) that holds about `n` bars of `tf` for this symbol's market hours. */
  window(s, tf, n, to) {
    const sec = TFS[tf];
    let days;
    if (tf === '1d') days = n * 7 / 5 + 10;
    else {
      const perDay = (SESSION_MIN[s.session] || 1380) * 60 / sec;
      days = n / perDay * 7 / 5 + 3.5; // + a weekend / holiday
    }
    return { from: Math.floor(to - days * 86400), to };
  }

  /**
   * Bars for a catalog symbol. Returns {sym, tf, bars:[{t,o,h,l,c,v}], note?}. `to` (exclusive, seconds) pages back.
   * @throws {UpstreamError} when every upstream failed
   */
  async bars(id, tf, { limit = 500, to = null } = {}) {
    const s = this.symbol(id);
    if (!s) throw new UpstreamError('unknown_symbol', 404);
    const nowS = Math.floor(this.now() / 1000);
    const latest = !to || to > nowS - TFS[tf];
    const end = latest ? nowS + 86400 : Math.floor(to);
    const bucket = LIMIT_BUCKETS.find((b) => b >= limit) || 5000;
    if (s.daily && tf !== '1d') return { sym: id, tf, bars: [], note: 'daily_only' };
    const inst = this.oandaInst(s);
    if (inst) {
      const key = `o|${id}|${tf}|${bucket}|${latest ? 'L' : end}`;
      const ttl = latest ? (tf === '1d' || tf === '1w' ? 60_000 : 10_000) : 6 * 3600_000;
      const stale = latest && limit >= 100 ? Math.min(300_000, 2 * TFS[tf] * 1000) : 0;
      try {
        const all = await this.cached(key, ttl, !latest, async () => ({ bars: await this.oanda.candles(inst, tf, { count: bucket, to: latest ? null : end }) }), stale);
        return { sym: id, tf, bars: all.bars.filter((b) => b.t < end).slice(-limit), src: 'oanda' };
      } catch (e) {
        this.log.warn?.('[market] oanda', id, tf, e.message);
        if (!s.us || OANDA_ONLY_TFS.has(tf)) throw new UpstreamError(e.message, e.status === 404 ? 404 : 502);
      } // FX pairs fall back to Yahoo below
    }
    if (!s.us) return { sym: id, tf, bars: [], note: 'oanda_unavailable' }; // spot metal / OANDA CFD while OANDA is off
    if (OANDA_ONLY_TFS.has(tf)) return { sym: id, tf, bars: [], note: 'tf_unavailable' };
    // latest windows: 15 s intraday / 60 s daily, in memory; history pages: 6 h, in memory and on disk
    const key = `b|${id}|${tf}|${bucket}|${latest ? 'L' : end}`;
    const ttl = latest ? (tf === '1d' ? 60_000 : 15_000) : 6 * 3600_000;
    // latest windows of a first page (limit >= 100) may be served up to min(2 bars, 5 min) stale while refreshing: the
    // chart's live poll / stream (limit 3) covers that span, so no bar is skipped. Small live polls always wait for fresh data.
    const stale = latest && limit >= 100 ? Math.min(300_000, 2 * TFS[tf] * 1000) : 0;
    const all = await this.cached(key, ttl, !latest, () => this.fetchBars(s, tf, bucket, end, nowS), stale);
    const bars = all.bars.filter((b) => b.t < end).slice(-limit);
    const out = { sym: id, tf, bars };
    if (all.note) out.note = all.note;
    return out;
  }

  async fetchBars(s, tf, n, end, nowS) {
    let { from, to } = this.window(s, tf, n, Math.min(end, nowS + 86400));
    if (s.up === 'vn') return { bars: await this.vnBars(s.us, tf, from, to) };
    if (tf === '1d' && s.src === 'FX') return { bars: await this.fxDaily(s, from, to, nowS) };
    if (Y_BACK[tf]) {
      const floor = nowS - Y_BACK[tf];
      if (to <= floor) return { bars: [], note: 'intraday_history_limit' };
      from = Math.max(from, floor);
      if (tf === '1m') from = Math.max(from, to - 7 * 86400 + 60);
    }
    const bars = await this.yahooBars(s.us, tf, from, to);
    if (!bars.length && tf !== '1d' && end > nowS) return { bars, note: 'intraday_unavailable' };
    return { bars };
  }

  /** FX daily bars on the 17:00 New York day (see the header). Hours older than two trading days are cached for 6 h. */
  async fxDaily(s, from, to, nowS) {
    const floor = nowS - Y_BACK['1h'];
    let days = [];
    if (to > floor) {
      const f = Math.max(from - 86400, floor);
      const pivot = fxDay(nowS) - 2 * 86400; // label of the oldest day that is still re-read live
      let hours;
      if (to > pivot && f < pivot - 86400) {
        const older = await this.cached(`fxd|${s.id}|${Math.floor(f / 86400)}|${pivot}`, 6 * 3600_000, true,
          async () => aggDays((await this.yahooBars(s.us, '1h', f, pivot)).filter((b) => fxDay(b.t) < pivot)));
        const recent = aggDays((await this.yahooBars(s.us, '1h', pivot - 86400, to)).filter((b) => fxDay(b.t) >= pivot));
        days = older.concat(recent);
      } else {
        hours = await this.yahooBars(s.us, '1h', f, to);
        days = aggDays(hours);
      }
      if (days.length && f > floor) days = days.filter((d) => d.t > fxDay(f)); // first day was cut by the window
      days = days.filter((d) => d.t < to);
    }
    if (from < (days.length ? days[0].t : to)) {
      const first = days.length ? days[0].t : to;
      const old = (await this.yahooBars(s.us, '1d', from, first)).filter((b) => b.t < first);
      days = old.concat(days);
    }
    return days;
  }

  async vnBars(sym, tf, from, to) {
    const q = `?resolution=${VN_RES[tf]}&symbol=${encodeURIComponent(sym)}&from=${from}&to=${to}`;
    let err;
    for (const base of ['https://dchart-api.vndirect.com.vn/dchart/history', 'https://histdatafeed.vps.com.vn/tradingview/history']) {
      try {
        const j = await this.getJson(base + q);
        if (!Array.isArray(j.t)) throw new UpstreamError('vn: bad payload');
        const out = [];
        for (let i = 0; i < j.t.length; i++) {
          const o = +j.o[i], h = +j.h[i], l = +j.l[i], c = +j.c[i];
          if (!(c > 0) || !(o > 0)) continue;
          const t = tf === '1d' ? Math.floor(j.t[i] / 86400) * 86400 : j.t[i];
          out.push({ t, o, h: Math.max(h, o, c), l: Math.min(l, o, c), c, v: +j.v[i] || 0 });
        }
        return dedupe(out);
      } catch (e) { err = e; }
    }
    throw err;
  }

  async yahooBars(sym, tf, from, to) {
    const path = `/v8/finance/chart/${encodeURIComponent(sym)}?interval=${Y_INT[tf]}&period1=${from}&period2=${to}&includePrePost=false&events=`;
    let err;
    for (const host of ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com']) {
      try {
        const j = await this.getJson(host + path);
        const r = j.chart && j.chart.result && j.chart.result[0];
        if (!r) {
          const code = j.chart && j.chart.error && j.chart.error.code;
          if (code === 'Not Found' || /no data/i.test(String(j.chart?.error?.description || ''))) return [];
          throw new UpstreamError('yahoo: ' + (code || 'no result'));
        }
        const ts = r.timestamp || [];
        const q = (r.indicators && r.indicators.quote && r.indicators.quote[0]) || {};
        const off = (r.meta && r.meta.gmtoffset) || 0;
        const sec = TFS[tf];
        const phase = ts.length ? ((ts[0] % sec) + sec) % sec : 0;
        const out = [];
        for (let i = 0; i < ts.length; i++) {
          const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i];
          if (c == null || o == null || h == null || l == null) continue;
          // daily: the exchange-local date at 00:00 UTC; intraday: snap the live partial point onto its bar
          const t = tf === '1d' ? Math.floor((ts[i] + off) / 86400) * 86400 : ts[i] - ((((ts[i] - phase) % sec) + sec) % sec);
          const O = px(o), C = px(c);
          out.push({ t, o: O, h: Math.max(px(h), O, C), l: Math.min(px(l), O, C), c: C, v: +(q.volume?.[i] || 0) });
        }
        return dedupe(out);
      } catch (e) { err = e; }
    }
    throw err;
  }

  /** Last price and day change from the daily bars: {id: {last, prev, chgPct}}. Failed symbols are left out. */
  async quotes(ids) {
    const out = {};
    await Promise.all(ids.map(async (id) => {
      try {
        const { bars } = await this.bars(id, '1d', { limit: 5 });
        const a = bars[bars.length - 1], b = bars[bars.length - 2];
        if (!a) return;
        out[id] = { last: a.c, prev: b ? b.c : a.o, chgPct: b && b.c ? (a.c - b.c) / b.c * 100 : 0, t: a.t };
      } catch { /* skip */ }
    }));
    return out;
  }
}

// Yahoo sends float32 values (359.0499877929688): float32 carries ~7 significant digits, keep 7
const px = (x) => +(+x).toPrecision(7);

/** Hourly FX bars -> 17:00 New York trading days (Sun 17:00+ belongs to Monday; weekend quotes are dropped). */
function aggDays(hours) {
  const out = [];
  for (const b of hours) {
    if (!marketLive('fx', b.t)) continue; // stray weekend quotes (Fri 17:00 → Sun 17:00 NY)
    const t = fxDay(b.t); const last = out[out.length - 1];
    if (last && last.t === t) { last.h = Math.max(last.h, b.h); last.l = Math.min(last.l, b.l); last.c = b.c; last.v += b.v; } else out.push({ t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v });
  }
  return out;
}

/** Sort by time and merge duplicate times (the live partial point repeats the forming bar). */
function dedupe(bars) {
  bars.sort((a, b) => a.t - b.t);
  const out = [];
  for (const b of bars) {
    const last = out[out.length - 1];
    if (last && last.t === b.t) { last.h = Math.max(last.h, b.h); last.l = Math.min(last.l, b.l); last.c = b.c; last.v = Math.max(last.v, b.v); } else out.push(b);
  }
  return out;
}
