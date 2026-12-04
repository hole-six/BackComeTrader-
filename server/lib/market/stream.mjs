// Live ticks for the chart relay: GET /api/market/stream (Server-Sent Events) fans out the server's own upstream polls.
//
// Only symbols somebody is watching are polled, only while their market is open, and only while at least one stream is
// connected. Each upstream has its own loop:
//   yahoo  one v7 "spark" request per 20 symbols (meta.regularMarketPrice / regularMarketTime / chartPreviousClose),
//          every 2 s — Yahoo's own quotes change every ~2-4 s (FX majors, futures) — doubling to 30 s on errors / 429
//   vn     VNDirect dchart 1-minute history for the last minutes of each symbol (the bars the chart draws), every
//          max(2 s, 0.25 s per symbol) with the Market's per-host concurrency cap of 4
//   sq     Swissquote public bid/ask (lib/market/swissquote.mjs) for the spot metals FX:XAUUSD / FX:XAGUSD while OANDA is off:
//          one request per symbol every ~1 s, mid of the tightest spread profile
//   oanda  not polled: ONE shared OANDA pricing stream (lib/market/oanda.mjs OandaPriceStream) for every watched
//          OANDA-served symbol; its prices are coalesced per symbol and pushed every 250 ms
// A tick is {s: id, p: last price, t: source time (s), pc: previous session close}; only changed ticks are pushed.
import { marketLive, fxDay } from './session.mjs';
import { OandaPriceStream } from './oanda.mjs';
import { parseSwissquote, swissquoteUrl } from './swissquote.mjs';

const SPARK = 'https://query1.finance.yahoo.com/v7/finance/spark';
const BASE_MS = { yahoo: 2000, vn: 2000, sq: 1000 };
const OANDA_FLUSH_MS = 250;
const MAX_MS = 30_000;

export class MarketStream {
  /** @param {import('./index.mjs').Market} market */
  constructor(market, { now = Date.now, log = console, timers = { setTimeout, clearTimeout }, oandaOpts = {} } = {}) {
    this.m = market;
    this.now = now;
    this.log = log;
    this.timers = timers;
    this.watch = new Map(); // id -> Set(client)
    this.clients = new Set();
    this.last = new Map(); // id -> tick
    this.pc = new Map(); // id -> {day, pc} previous close cache (FX / VN)
    this.loops = { yahoo: { t: 0, ms: BASE_MS.yahoo, busy: false }, vn: { t: 0, ms: BASE_MS.vn, busy: false }, sq: { t: 0, ms: BASE_MS.sq, busy: false } };
    this.stats = { polls: 0, errors: 0, pushed: 0 };
    this.oq = new Map(); // OANDA ticks waiting for the next flush: id -> tick
    this.oT = 0;
    const o = market.oanda;
    if (o) {
      this.ostream = new OandaPriceStream(o, { onPrice: (m) => this.onOanda(m), log, now, ...oandaOpts });
      this.offReady = o.onReady(() => { this.syncOanda(); this.kick(); }); // instruments arrived: move symbols off Yahoo / Swissquote
      this.instIds = new Map(); // OANDA instrument -> watched relay ids
    }
  }

  /** (Re)point the shared OANDA pricing stream at the instruments of the watched OANDA-served symbols. */
  syncOanda() {
    if (!this.ostream) return;
    const by = new Map();
    for (const id of this.watch.keys()) {
      const inst = this.m.oandaInst(this.m.symbol(id));
      if (!inst) continue;
      if (!by.has(inst)) by.set(inst, []);
      by.get(inst).push(id);
    }
    this.instIds = by;
    this.ostream.setInstruments([...by.keys()]);
  }

  onOanda(m) {
    const ids = this.instIds?.get(m.instrument);
    if (!ids || !m.tradeable) return;
    const nowS = Math.floor(this.now() / 1000);
    for (const id of ids) this.oq.set(id, { s: id, p: px(m.mid), t: Math.min(m.t || nowS, nowS), pc: this.pcCached(id, nowS) });
    if (!this.oT) { this.oT = this.timers.setTimeout(() => { this.oT = 0; const ticks = [...this.oq.values()]; this.oq.clear(); this.publish(ticks); }, OANDA_FLUSH_MS); this.oT.unref?.(); }
  }

  /** Previous close without waiting: the cached value of today's trading day, refreshed in the background. */
  pcCached(id, nowS) {
    const s = this.m.symbol(id);
    const day = fxDay(nowS);
    const c = this.pc.get(id);
    if (!c || c.day !== day) {
      if (!this.pcBusy) this.pcBusy = new Set();
      if (!this.pcBusy.has(id)) { this.pcBusy.add(id); this.prevClose(s, nowS).finally(() => this.pcBusy.delete(id)); }
    }
    return c ? c.pc : undefined;
  }

  /**
   * Register a client for `ids`; `send(ticks[])` is called with the latest known ticks now and with every change, `end()`
   * when the stream shuts down. Returns unsubscribe.
   */
  subscribe(ids, send, end = null) {
    const c = { ids: new Set(ids), send, end };
    this.clients.add(c);
    for (const id of c.ids) { if (!this.watch.has(id)) this.watch.set(id, new Set()); this.watch.get(id).add(c); }
    const snap = [...c.ids].map((id) => this.last.get(id)).filter(Boolean);
    if (snap.length) this.safeSend(c, snap);
    this.kick();
    this.syncOanda();
    return () => {
      this.clients.delete(c);
      for (const id of c.ids) { const w = this.watch.get(id); if (w) { w.delete(c); if (!w.size) this.watch.delete(id); } }
      this.syncOanda();
    };
  }

  close() {
    this.ostream?.close(); this.offReady?.(); this.timers.clearTimeout(this.oT); this.oT = 0;
    for (const l of Object.values(this.loops)) { this.timers.clearTimeout(l.t); l.t = 0; }
    for (const c of [...this.clients]) { try { c.end?.(); } catch { /* gone */ } }
    this.clients.clear(); this.watch.clear();
  }

  safeSend(c, ticks) { try { c.send(ticks); this.stats.pushed += ticks.length; } catch (e) { this.log.warn?.('[market-stream] send', e.message); } }

  /** Watched symbols of one upstream whose market is open now. */
  liveIds(up) {
    const nowS = this.now() / 1000;
    const out = [];
    for (const id of this.watch.keys()) {
      const s = this.m.symbol(id);
      if (!s || s.daily || (this.m.liveUp ? this.m.liveUp(s) : s.up) !== up) continue;
      if (marketLive(s.session === 'idx' ? 'fx' : s.session, nowS)) out.push(s);
    }
    return out;
  }

  kick() { for (const up of Object.keys(this.loops)) this.schedule(up, 0); }
  schedule(up, ms) {
    const l = this.loops[up];
    if (l.t || l.busy) return;
    l.t = this.timers.setTimeout(() => { l.t = 0; this.run(up); }, ms);
    l.t.unref?.();
  }

  async run(up) {
    const l = this.loops[up];
    if (!this.watch.size) { l.ms = BASE_MS[up]; return; } // nobody watching: stop until the next subscribe
    const syms = this.liveIds(up);
    const t0 = this.now();
    l.busy = true;
    try {
      if (syms.length) {
        const ticks = up === 'yahoo' ? await this.pollYahoo(syms) : up === 'sq' ? await this.pollSq(syms) : await this.pollVn(syms);
        this.publish(ticks);
      }
      l.ms = up === 'vn' ? Math.max(BASE_MS.vn, syms.length * 250) : BASE_MS[up];
    } catch (e) {
      this.stats.errors++;
      l.ms = Math.min(MAX_MS, l.ms * 2);
      this.log.warn?.(`[market-stream] ${up}: ${e.message}; next poll in ${l.ms / 1000}s`);
    } finally { l.busy = false; }
    // sq: every ~1 s from the start of the last poll (a Swissquote answer takes ~0.5 s); others: l.ms after it finished
    const wait = up === 'sq' && l.ms === BASE_MS.sq ? Math.max(250, l.ms - (this.now() - t0)) : l.ms;
    this.schedule(up, syms.length ? wait : 10_000); // markets closed: look again in 10 s (cheap: no upstream call)
  }

  publish(ticks) {
    const byClient = new Map();
    for (const k of ticks) {
      const prev = this.last.get(k.s);
      if (prev && prev.p === k.p && prev.t === k.t && prev.pc === k.pc) continue;
      this.last.set(k.s, k);
      for (const c of this.watch.get(k.s) || []) { if (!byClient.has(c)) byClient.set(c, []); byClient.get(c).push(k); }
    }
    for (const [c, arr] of byClient) this.safeSend(c, arr);
  }

  async pollYahoo(syms) {
    const out = [];
    for (let i = 0; i < syms.length; i += 20) {
      const chunk = syms.slice(i, i + 20);
      // Yahoo's edge caches an identical spark URL for minutes (Cache-Control max-age=300): a per-poll query value
      // makes every poll reach the live quote (measured: fresh USDJPY every 1-3 s instead of one frozen answer)
      const url = `${SPARK}?symbols=${chunk.map((s) => encodeURIComponent(s.us)).join(',')}&range=1d&interval=1d&_=${this.now()}`;
      this.stats.polls++;
      const j = await this.m.getJson(url);
      const rows = j?.spark?.result;
      if (!Array.isArray(rows)) throw new Error('spark: bad payload');
      const byUs = new Map(chunk.map((s) => [s.us, s]));
      for (const r of rows) {
        const s = byUs.get(r.symbol); const meta = r.response?.[0]?.meta;
        if (!s || !meta || !(meta.regularMarketPrice > 0)) continue;
        let pc = +meta.chartPreviousClose || undefined;
        if (s.src === 'FX') pc = await this.prevClose(s, (this.now() / 1000)) ?? pc; // 17:00 NY day, like the FX daily bars
        out.push({ s: s.id, p: px(meta.regularMarketPrice), t: +meta.regularMarketTime || Math.floor(this.now() / 1000), pc: pc && px(pc) });
      }
    }
    return out;
  }

  /** Swissquote spot metals: one bboquotes request per symbol; the tick is the mid of the tightest spread profile. */
  async pollSq(syms) {
    const nowS = Math.floor(this.now() / 1000);
    const res = await Promise.all(syms.map(async (s) => {
      try {
        this.stats.polls++;
        const q = parseSwissquote(await this.m.getJson(swissquoteUrl(s.id) + '?_=' + this.now()));
        if (!q) throw new Error('no price');
        return { s: s.id, p: px(q.mid), t: Math.min(q.t || nowS, nowS) };
      } catch { this.stats.errors++; return null; }
    }));
    const ok = res.filter(Boolean);
    if (syms.length && !ok.length) throw new Error('swissquote: every symbol failed');
    return ok;
  }

  async pollVn(syms) {
    const nowS = Math.floor(this.now() / 1000);
    const res = await Promise.all(syms.map(async (s) => {
      try {
        const bars = await this.m.vnBars(s.us, '1m', nowS - 1800, nowS + 60);
        const b = bars[bars.length - 1];
        if (!b) return null;
        this.stats.polls++;
        return { s: s.id, p: b.c, t: Math.min(nowS, b.t + 59), pc: await this.prevClose(s, nowS) };
      } catch (e) { this.stats.errors++; return null; }
    }));
    const ok = res.filter(Boolean);
    if (syms.length && !ok.length) throw new Error('vn: every symbol failed');
    return ok;
  }

  /** Previous session close from the relay's own daily bars, cached per trading day (FX: 17:00 NY day; VN: ICT date). */
  async prevClose(s, nowS) {
    const day = s.src === 'FX' || s.src === 'OANDA' ? fxDay(nowS) : Math.floor((nowS + 25200) / 86400) * 86400;
    const c = this.pc.get(s.id);
    if (c && c.day === day) return c.pc;
    try {
      const { bars } = await this.m.bars(s.id, '1d', { limit: 5 });
      const prev = bars.filter((b) => b.t < day).pop();
      const pc = prev ? prev.c : undefined;
      this.pc.set(s.id, { day, pc });
      return pc;
    } catch { return c ? c.pc : undefined; }
  }
}

const px = (x) => +(+x).toPrecision(7);
