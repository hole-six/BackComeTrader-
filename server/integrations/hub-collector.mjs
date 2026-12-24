// Chart hub trade + liquidation COLLECTOR (Signal + Market Structure tabs): a long-running HubData service
// (server/lib/hub-runtime.mjs) that keeps one WebSocket per venue open and writes public JSON under the data root:
//
//   hub/tape/<coin>/recent.json      {u, rows:[{ts, venue, side:'buy'|'sell', px, sz, usd}]}   taker trades ≥ $10k, newest last;
//                                    all of them for 2 h, ≥ TAPE.big[coin] for 3 days (TradFi proxies: 14 days), ≤ 8000 rows (≈ 0.7 MB)
//   hub/liq/<coin>/<YYYY-MM-DD>.json {rows:[{ts, venue, side:'long'|'short', px, usd}]}       every liquidation of that UTC day
//                                    (side = position liquidated), ≤ 20000 rows, files older than 30 days pruned
//   hub/cvd/<coin>.json              {step: 300, points:[[t, cumUsdM]]}  t = UNIX s start of the 5-min bucket, cumUsdM =
//                                    running Σ(buy usd − sell usd)/1e6 over ALL trades of the venues below, 30 days
//   hub/flow/<coin>.json             net taker dollars by price, see FLOW;  hub/liqagg/<coin>.json  liquidations per 15 min, see LIQAGG
//   hub/fp/<coin>/<YYYY-MM-DD>.json  {u, tf:300, step, bars:[[t, k0, [buy…], [sell…]], …]}  footprint of that UTC day: taker size
//                                    (base units) per 5 min and price bucket [(k0+i)*step, (k0+i+1)*step), t = UNIX s; 14 days
//   hub/fp/<coin>/m1.json            same with tf:60, rolling 12 h (both: every trade of every venue below, see FP)
//   hub/collector/status.json        {u, coins, venues:{<socket>: {connected, last_msg_ms, msgs, reconnects}}, ratios:{SPY|QQQ:
//                                    {<venue>: ratio}}}  sockets: binance|bybit|okx|hl and binance_tradfi|bybit_tradfi|okx_tradfi
//
// Coins: BTC/ETH/SOL (all venues below, everything incl. liquidations) and the Market Structure TradFi proxies SPY, QQQ, GLD,
// SLV, USO = Hyperliquid HIP-3 perps xyz:SP500, xyz:XYZ100, xyz:GOLD, xyz:SILVER, xyz:CL (HL_COINS) + the Binance / Bybit / OKX
// USDT perps SPY, QQQ, XAU, XAG, CL (TF_SYMS). No liquidation files for the proxies. All their prices are on the market scale of
// the Hyperliquid perps: XAU/XAG/CL are quoted that way, SPY/QQQ are quoted like the ETF and converted with a live ratio per
// venue (RATIO: median of last HL price / venue price; px × ratio, sz ÷ ratio, usd unchanged; dropped until a ratio exists).
// Venues (the row fields match BCHubMarket.trades/liquidations in assets/js/pages/hub-signal.js):
//   binance  wss://fstream.binance.com/market/stream?streams=<sym>@aggTrade/<sym>@forceOrder/...  (combined {stream, data};
//            the legacy /stream and /ws routes still accept the socket but no longer deliver market data)
//   bybit    wss://stream.bybit.com/v5/public/linear  publicTrade.<SYM>USDT + allLiquidation.<SYM>USDT, {"op":"ping"} / 20 s
//   okx      wss://ws.okx.com/ws/v5/public  trades <SYM>-USDT-SWAP + liquidation-orders SWAP (filtered), text "ping" / 25 s
//            (port 443: OKX notices say :8443 is being retired); OKX sizes are contracts → × OKX_CT
//   hl       wss://api.hyperliquid.xyz/ws  {method:'subscribe', subscription:{type:'trades', coin}} per coin (the 5 xyz
//            perps + BTC/ETH/SOL as an extra crypto venue), {"method":"ping"} / 30 s, side 'B' = buy. Every subscribe
//            replays recent trades, so HL trades are de-duplicated per coin (time + tid) and nothing before the service
//            started is counted.
// The TradFi topics of binance/bybit/okx run on their own sockets (<venue>_tradfi, trades only, one subscribe message per symbol
// on bybit/okx), so a delisted or renamed symbol can break neither the crypto feeds nor the other proxies.
//
// Sockets reconnect with exponential backoff (1 s → 60 s, jitter); a watchdog reconnects after 90 s without a data message
// (also covers Binance's 24 h disconnect and silent sockets). Nothing is written per trade: state is in memory, bounded,
// and flushed every 30 s (only files that changed; atomic ctx.write; flow ≥ 2 min and footprints ≥ 1 min apart), plus a
// final flush of everything on stop().
// CVD across restarts: on start the last stored cumulative value is the base the new trades add to; the downtime shows as
// missing 5-min buckets (a flat gap) — the flow we did not see is not estimated.
// The TradFi proxies were Hyperliquid-only before 2026-12-24; the other venues' trades simply add to the same running total.
export const VENUE_URLS = {
  binance: (coins, liq = true) => 'wss://fstream.binance.com/market/stream?streams=' + coins.flatMap((c) => [`${c.toLowerCase()}usdt@aggTrade`, ...(liq ? [`${c.toLowerCase()}usdt@forceOrder`] : [])]).join('/'),
  bybit: () => 'wss://stream.bybit.com/v5/public/linear',
  okx: () => 'wss://ws.okx.com/ws/v5/public',
  hl: () => 'wss://api.hyperliquid.xyz/ws',
};
/** Our coin → Hyperliquid coin (assets/js/pages/hub-structure.js SRC). */
export const HL_COINS = { BTC: 'BTC', ETH: 'ETH', SOL: 'SOL', SPY: 'xyz:SP500', QQQ: 'xyz:XYZ100', GLD: 'xyz:GOLD', SLV: 'xyz:SILVER', USO: 'xyz:CL' };
const HL_REV = Object.fromEntries(Object.entries(HL_COINS).map(([k, v]) => [v, k]));
/** TradFi proxy → base symbol of its USDT perp on Binance, Bybit and OKX. */
export const TF_SYMS = { SPY: 'SPY', QQQ: 'QQQ', GLD: 'XAU', SLV: 'XAG', USO: 'CL' };
const TF_REV = Object.fromEntries(Object.entries(TF_SYMS).map(([k, v]) => [v, k]));
/** Venue base symbol of a trade → our coin ('' for a perp that merely shares a proxy's name, e.g. GLDUSDT: other price scale). */
const tradeCoin = (b) => TF_REV[b] || (TF_SYMS[b] ? '' : b);
/** OKX contract size in base units (ctVal of /api/v5/public/instruments, checked 2026-12-24). */
export const OKX_CT = { BTC: 0.01, ETH: 0.1, SOL: 1, XAU: 0.001, XAG: 0.01, CL: 0.1, SPY: 1, QQQ: 1 };
/** SPY/QQQ → market scale: one sample per gapMs and venue while the last HL trade is ≤ freshMs away; median of the last n. */
export const RATIO = { coins: new Set(['SPY', 'QQQ']), n: 61, min: 5, gapMs: 2000, freshMs: 60_000 };
const CRYPTO = new Set(['BTC', 'ETH', 'SOL']);
export const TAPE = { min: 10_000, allMs: 2 * 3600_000, keepMs: 3 * 86_400_000, keepMsTradfi: 14 * 86_400_000, big: { BTC: 250_000, ETH: 100_000, SOL: 50_000, SPY: 50_000, QQQ: 50_000, GLD: 50_000, SLV: 50_000, USO: 50_000 }, cap: 8000 };
export const LIQ = { cap: 20_000, keepDays: 30 };
export const CVD = { step: 300, keepS: 30 * 86_400 };
// Net taker dollars by price (Market Structure "net dollar" panel + HVL, HUB-signal-structure-59): every trade of every
// venue above, summed per (UTC hour, price bucket) for a rolling 7 days; bucket sizes in market prices (TradFi proxies: the
// GEX job converts them to ETF prices). Written at most every FLOW.writeMs.
export const FLOW = { keepH: 168, writeMs: 120_000, step: { BTC: 50, ETH: 5, SOL: 0.1, SPY: 1, QQQ: 2, GLD: 1, SLV: 0.01, USO: 0.01 } };
// Liquidation volume per 15 min (long/short USD) for 14 days: the chart's LiqVol histogram (HUB-signal-structure-76)
export const LIQAGG = { step: 900, keepS: 14 * 86_400 };
// Footprint: taker size per price bucket in 5-min (day files) and 1-min (rolling) bars; dp = decimals stored (≈ $1–7 of size).
// A trade > maxDev away from the last accepted price is left out (one bad print would stretch the arrays), unless resetAfter
// trades in a row say the price really moved; maxW caps the buckets of one bar in any case.
export const FP = {
  tf: 300, keepDays: 14, m1: 60, m1KeepS: 12 * 3600, writeMs: 60_000, maxDev: 0.05, resetAfter: 20, maxW: 2000,
  step: { BTC: 10, ETH: 0.5, SOL: 0.02, SPY: 1, QQQ: 5, GLD: 0.5, SLV: 0.01, USO: 0.01 },
  dp: { BTC: 4, ETH: 3, SOL: 2, SPY: 3, QQQ: 4, GLD: 3, SLV: 1, USO: 1 },
};

const r = (x, dp) => { const f = 10 ** dp; return Math.round(x * f) / f; };
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const base = (sym, suffix) => (typeof sym === 'string' && sym.endsWith(suffix) ? sym.slice(0, -suffix.length) : '');

/** One trade/liquidation row, rounded (px 2 dp ≥ 1000, else 4; sz 6 dp; usd integer). null if not a positive fill. */
function row(kind, venue, side, px, sz, ts) {
  if (!(px > 0 && sz > 0 && ts > 0)) return null;
  const p = r(px, px >= 1000 ? 2 : 4), usd = Math.round(px * sz);
  return kind === 't' ? { ts, venue, side, px: p, sz: r(sz, 6), usd } : { ts, venue, side, px: p, usd };
}

/**
 * Parse one decoded venue message into events [{k:'t'|'l', coin, row}] for the coins in `want` (Set of 'BTC'…).
 * Side conventions as in the browser: trades = taker side, liquidations = position liquidated. Prices as quoted by the venue
 * (Collector.ingest converts SPY/QQQ to the market scale).
 */
export function parse(venue, m, want) {
  const out = [], add = (k, coin, rw, tid) => { if (rw && want.has(coin)) out.push({ k, coin, row: rw, tid }); };
  if (!m || typeof m !== 'object') return out;
  if (venue === 'binance') {
    const d = m.data;
    if (!d) return out;
    if (d.e === 'aggTrade') add('t', tradeCoin(base(d.s, 'USDT')), row('t', 'binance_perp', d.m ? 'sell' : 'buy', +d.p, +d.q, +d.T));
    else if (d.e === 'forceOrder' && d.o) { const o = d.o; add('l', base(o.s, 'USDT'), row('l', 'binance', o.S === 'SELL' ? 'long' : 'short', +(o.ap || o.p), +(o.z || o.q), +o.T)); }
  } else if (venue === 'bybit') {
    if (typeof m.topic !== 'string' || !Array.isArray(m.data)) return out;
    const [ch, sym] = m.topic.split('.'), coin = base(sym, 'USDT');
    if (ch === 'publicTrade') for (const t of m.data) add('t', tradeCoin(coin), row('t', 'bybit', t.S === 'Buy' ? 'buy' : 'sell', +t.p, +t.v, +t.T));
    else if (ch === 'allLiquidation') for (const t of m.data) add('l', base(t.s, 'USDT') || coin, row('l', 'bybit', t.S === 'Buy' ? 'long' : 'short', +t.p, +t.v, +t.T));
  } else if (venue === 'okx') {
    if (!m.arg || !Array.isArray(m.data)) return out;
    if (m.arg.channel === 'trades') for (const t of m.data) { const c = base(t.instId, '-USDT-SWAP'); add('t', tradeCoin(c), row('t', 'okx', t.side, +t.px, +t.sz * (OKX_CT[c] || 1), +t.ts)); }
    else if (m.arg.channel === 'liquidation-orders') for (const d of m.data) {
      const c = base(d.instId, '-USDT-SWAP');
      if (!want.has(c)) continue;
      for (const x of d.details || []) add('l', c, row('l', 'okx', x.side === 'sell' ? 'long' : 'short', +x.bkPx, +x.sz * (OKX_CT[c] || 1), +x.ts));
    }
  } else if (venue === 'hl') {
    if (m.channel !== 'trades' || !Array.isArray(m.data)) return out;
    for (const t of m.data) add('t', HL_REV[t.coin], row('t', 'hl', t.side === 'B' ? 'buy' : 'sell', +t.px, +t.sz, +t.time), t.tid);
  }
  return out;
}

const byTs = (a, b) => a.ts - b.ts;
const sortIfNeeded = (rows) => { for (let i = 1; i < rows.length; i++) if (rows[i].ts < rows[i - 1].ts) return rows.sort(byTs); return rows; };

/**
 * Keep the tape bounded: all rows for TAPE.allMs, big ones for TAPE.keepMs, at most TAPE.cap. BTC prints ~10 trades ≥ $10k
 * a second, so the cap bites within the 2 h window: over it, the oldest SMALL rows go first and the 3-day big rows stay
 * (only if big rows alone exceed the cap are the oldest big ones dropped).
 */
export function trimTape(rows, coin, nowMs) {
  const big = TAPE.big[coin] || 100_000, all = nowMs - TAPE.allMs, keep = nowMs - (CRYPTO.has(coin) ? TAPE.keepMs : TAPE.keepMsTradfi);
  const out = sortIfNeeded(rows).filter((x) => x.ts >= keep && (x.ts >= all || x.usd >= big));
  if (out.length <= TAPE.cap) return out;
  let nBig = 0; for (const x of out) if (x.usd >= big) nBig++;
  let keepBig = Math.min(nBig, TAPE.cap), keepSmall = TAPE.cap - keepBig;
  const res = [];
  for (let i = out.length - 1; i >= 0; i--) { const x = out[i]; if (x.usd >= big ? keepBig-- > 0 : keepSmall-- > 0) res.push(x); }
  return res.reverse();
}

/** Add size to price bucket k of the footprint bar at t (i: 0 buy, 1 sell). Bar = {k0, v:[buy[], sell[]], enc: cached JSON row}. */
function fpAdd(bars, t, k, i, sz) {
  let b = bars.get(t);
  if (!b) bars.set(t, (b = { k0: k, v: [[0], [0]], enc: null }));
  const len = b.v[0].length, lo = Math.max(0, b.k0 - k), hi = Math.max(0, k - b.k0 - len + 1);
  if (len + lo + hi > FP.maxW) return;
  if (lo) { const z = new Array(lo).fill(0); b.v = b.v.map((a) => z.concat(a)); b.k0 = k; }
  if (hi) for (const a of b.v) for (let j = 0; j < hi; j++) a.push(0);
  b.v[i][k - b.k0] += sz; b.enc = null;
}
const fpFile = (u, tf, coin, bars) => {
  const dp = FP.dp[coin], enc = (a) => a.map((x) => r(x, dp));
  return { u, tf, step: FP.step[coin], bars: [...bars.entries()].sort((a, b) => a[0] - b[0]).map(([t, b]) => (b.enc ||= [t, b.k0, enc(b.v[0]), enc(b.v[1])])) };
};
/** Add the bars of a stored footprint file (ignored when it is missing, corrupt or has another bucket size). */
function fpMerge(bars, f, tf, coin, from = 0) {
  if (!f || f.tf !== tf || f.step !== FP.step[coin] || !Array.isArray(f.bars)) return;
  for (const x of f.bars) {
    if (!Array.isArray(x) || !Number.isFinite(x[0]) || x[0] < from || !Number.isInteger(x[1])) continue;
    for (const i of [0, 1]) if (Array.isArray(x[2 + i])) x[2 + i].forEach((sz, j) => { if (sz > 0) fpAdd(bars, x[0], x[1] + j, i, sz); });
  }
}

/** In-memory state of all coins (pure: no sockets, no disk). Tests drive it directly. */
export class Collector {
  /** liqCoins: coins that have liquidation feeds (day files); since: ms, HL trades before it are ignored (replays). */
  constructor(coins = ['BTC', 'ETH', 'SOL'], { liqCoins = coins, since = 0 } = {}) {
    this.coins = coins; this.want = new Set(coins); this.liqCoins = liqCoins.filter((c) => this.want.has(c));
    this.hlSeen = {}; this.since = since; // per coin {ts, tids:Set of the tids AT ts}: drops HL's replayed trades
    this.tape = {}; this.cvd = {}; this.liq = {}; this.flow = {}; this.liqAgg = {}; this.dirty = { tape: new Set(), cvd: new Set(), flow: new Set(), liqAgg: new Set() }; this.flowAt = {};
    this.fp = {}; this.m1 = {}; this.fpRef = {}; this.fpAt = {}; this.dirty.fp = new Set(); // fp: day → {bars, loaded, dirty}
    this.hlPx = {}; this.ratios = {}; // last HL trade {px, ts} and samples {ts, a:[]} per coin (and venue)
    for (const c of coins) { this.fp[c] = new Map(); this.m1[c] = new Map(); this.fpRef[c] = { px: 0, bad: 0 }; this.tape[c] = []; this.cvd[c] = []; this.liq[c] = new Map(); this.flow[c] = new Map(); this.liqAgg[c] = new Map(); }
  }

  ingest(venue, msg) {
    for (const e of parse(venue, msg, this.want)) {
      if (venue === 'hl' && !this.freshHl(e.coin, e.row.ts, e.tid)) continue;
      if (e.k === 'l') { if (this.liqCoins.includes(e.coin)) this.addLiq(e.coin, e.row); continue; } // OKX sends every SWAP's liquidations
      if (RATIO.coins.has(e.coin)) {
        if (venue === 'hl') this.hlPx[e.coin] = { px: e.row.px, ts: e.row.ts };
        else if (!this.toMarket(venue, e.coin, e.row)) continue;
      }
      this.addTrade(e.coin, e.row);
    }
  }

  /** ETF-quoted trade → market scale, in place (usd unchanged). false while the venue has no ratio yet. */
  toMarket(venue, coin, t) {
    const s = ((this.ratios[coin] ||= {})[venue] ||= { ts: 0, a: [], med: 0 }), hl = this.hlPx[coin];
    if (hl && Math.abs(t.ts - hl.ts) <= RATIO.freshMs && t.ts - s.ts >= RATIO.gapMs) {
      s.ts = t.ts; s.a.push(hl.px / t.px); if (s.a.length > RATIO.n) s.a.shift();
      if (s.a.length >= RATIO.min) s.med = [...s.a].sort((a, b) => a - b)[s.a.length >> 1];
    }
    if (!s.med) return false; // HL silent later on: the last ratio stays (it only drifts with the index basis)
    t.px = r(t.px * s.med, 2); t.sz = r(t.sz / s.med, 6);
    return true;
  }
  ratioTable() {
    const out = {};
    for (const [c, m] of Object.entries(this.ratios)) for (const [v, s] of Object.entries(m)) if (s.med) (out[c] ||= {})[v] = r(s.med, 5);
    return out;
  }

  /** HL trades are replayed on every (re)subscribe: accept only newer than the last seen (same ms: unseen tid). */
  freshHl(coin, ts, tid) {
    const s = (this.hlSeen[coin] ||= { ts: this.since, tids: new Set() });
    if (ts < s.ts || (ts === s.ts && (s.tids.has(tid) || tid == null))) return false;
    if (ts > s.ts) { s.ts = ts; s.tids.clear(); }
    s.tids.add(tid);
    return true;
  }

  addTrade(coin, t) {
    // CVD: points [[t, cumUsd]] in memory (raw USD, unrounded); a late trade for an older bucket updates it and every later point
    const pts = this.cvd[coin], b = Math.floor(t.ts / 1000 / CVD.step) * CVD.step, d = t.side === 'buy' ? t.usd : -t.usd;
    let i = pts.length - 1;
    while (i >= 0 && pts[i][0] > b) pts[i--][1] += d;
    if (i >= 0 && pts[i][0] === b) pts[i][1] += d;
    else pts.splice(i + 1, 0, [b, (i >= 0 ? pts[i][1] : 0) + d]);
    this.dirty.cvd.add(coin);
    this.addFlow(coin, t); this.addFp(coin, t);
    if (t.usd >= TAPE.min) {
      const rows = this.tape[coin];
      rows.push(t); this.dirty.tape.add(coin);
      if (rows.length > TAPE.cap * 1.5) this.tape[coin] = trimTape(rows, coin, t.ts); // burst guard between flushes
    }
  }

  /** Net dollar flow: hour → Map(bucket index → [buy usd, sell usd]). */
  addFlow(coin, t) {
    const step = FLOW.step[coin]; if (!step) return;
    const h = Math.floor(t.ts / 3600_000) * 3600, m = this.flow[coin];
    let hm = m.get(h); if (!hm) { m.set(h, (hm = new Map())); }
    const k = Math.floor(t.px / step + 1e-9), v = hm.get(k) || [0, 0];
    v[t.side === 'buy' ? 0 : 1] += t.usd; hm.set(k, v); this.dirty.flow.add(coin);
  }
  /** Aggregated flow rows [{price, buy, sell}] ascending (all hours kept). */
  flowRows(coin) {
    const step = FLOW.step[coin], acc = new Map();
    for (const hm of this.flow[coin].values()) for (const [k, v] of hm) { const a = acc.get(k) || [0, 0]; a[0] += v[0]; a[1] += v[1]; acc.set(k, a); }
    return [...acc.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => ({ price: r(k * step, 6), buy: Math.round(v[0]), sell: Math.round(v[1]) }));
  }

  addFp(coin, t) {
    const step = FP.step[coin]; if (!step) return;
    const ref = this.fpRef[coin];
    if (ref.px && Math.abs(t.px / ref.px - 1) > FP.maxDev && ++ref.bad < FP.resetAfter) return;
    ref.px = t.px; ref.bad = 0;
    const s = t.ts / 1000, k = Math.floor(t.px / step + 1e-9), i = t.side === 'buy' ? 0 : 1, dk = day(t.ts);
    let d = this.fp[coin].get(dk);
    if (!d) this.fp[coin].set(dk, (d = { bars: new Map(), loaded: false, dirty: false }));
    fpAdd(d.bars, Math.floor(s / FP.tf) * FP.tf, k, i, t.sz); d.dirty = true;
    fpAdd(this.m1[coin], Math.floor(s / FP.m1) * FP.m1, k, i, t.sz);
    this.dirty.fp.add(coin);
  }

  /** Bring a day's stored bars into memory once; what was collected before that is added to them. */
  async mergeFpDay(ctx, c, k) {
    let d = this.fp[c].get(k);
    if (d && d.loaded) return d;
    const f = await ctx.read(`hub/fp/${c.toLowerCase()}/${k}.json`, null);
    d = this.fp[c].get(k); if (!d) this.fp[c].set(k, (d = { bars: new Map(), loaded: false, dirty: false }));
    fpMerge(d.bars, f, FP.tf, c); d.loaded = true;
    return d;
  }

  /** Footprint files of one coin. Flags clear before each write, so trades arriving meanwhile mark it changed again. */
  async flushFp(ctx, c) {
    const nowMs = ctx.now(), today = day(nowMs), oldest = day(nowMs - FP.keepDays * 86_400_000), dir = `hub/fp/${c.toLowerCase()}`, m1 = this.m1[c];
    let n = 0;
    this.dirty.fp.delete(c);
    try {
      const cut = Math.floor(nowMs / 1000) - FP.m1KeepS;
      for (const t of [...m1.keys()]) if (t < cut) m1.delete(t);
      await ctx.write(`${dir}/m1.json`, fpFile(nowMs, FP.m1, c, m1)); n++;
      for (const [k, d] of [...this.fp[c]]) {
        if (k < oldest) { this.fp[c].delete(k); continue; }
        if (d.dirty) {
          if (!d.loaded) await this.mergeFpDay(ctx, c, k); // rollover, or a late trade of a day that already left memory
          d.dirty = false;
          try { await ctx.write(`${dir}/${k}.json`, fpFile(nowMs, FP.tf, c, d.bars)); n++; } catch (e) { d.dirty = true; throw e; }
        }
        if (k !== today && !d.dirty) this.fp[c].delete(k);
      }
    } catch (e) { this.dirty.fp.add(c); throw e; }
    this.fpAt[c] = nowMs;
    return n;
  }

  addLiq(coin, l) {
    const b = Math.floor(l.ts / 1000 / LIQAGG.step) * LIQAGG.step, la = this.liqAgg[coin];
    if (la) { const v = la.get(b) || [0, 0]; v[l.side === 'long' ? 0 : 1] += l.usd; la.set(b, v); this.dirty.liqAgg.add(coin); }
    const k = day(l.ts), days = this.liq[coin];
    let d = days.get(k);
    if (!d) days.set(k, (d = { rows: [], loaded: false, dirty: false }));
    d.rows.push(l); d.dirty = true;
    if (d.rows.length > LIQ.cap) d.rows.splice(0, d.rows.length - LIQ.cap);
  }

  /** Restore state written by a previous run (missing/corrupt files = empty). */
  async load(ctx) {
    const today = day(ctx.now());
    for (const c of this.coins) {
      const lc = c.toLowerCase();
      const tp = await ctx.read(`hub/tape/${lc}/recent.json`, null);
      if (tp && Array.isArray(tp.rows)) this.tape[c] = tp.rows.filter((x) => x && x.ts > 0);
      // CVD continues from the last stored point: new buckets are cum(last) + new flow (sockets open after load)
      const cv = await ctx.read(`hub/cvd/${lc}.json`, null);
      if (cv && Array.isArray(cv.points)) this.cvd[c] = cv.points.filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p) => [p[0], p[1] * 1e6]);
      if (this.liqCoins.includes(c)) await this.mergeLiqDay(ctx, c, today);
      const fl = await ctx.read(`hub/flow/${lc}.json`, null);
      if (fl && Array.isArray(fl.hours) && fl.step === FLOW.step[c]) for (const [h, rows] of fl.hours) if (Number.isFinite(h) && Array.isArray(rows)) this.flow[c].set(h, new Map(rows.map(([k, b, s]) => [k, [b, s]])));
      if (FP.step[c]) {
        await this.mergeFpDay(ctx, c, today);
        fpMerge(this.m1[c], await ctx.read(`hub/fp/${lc}/m1.json`, null), FP.m1, c, Math.floor(ctx.now() / 1000) - FP.m1KeepS);
      }
      const la = await ctx.read(`hub/liqagg/${lc}.json`, null);
      if (la && Array.isArray(la.bars)) for (const [t, l, s] of la.bars) if (Number.isFinite(t)) this.liqAgg[c].set(t, [l, s]);
    }
  }

  async mergeLiqDay(ctx, c, k) {
    const days = this.liq[c];
    let d = days.get(k);
    if (d && d.loaded) return d;
    const f = await ctx.read(`hub/liq/${c.toLowerCase()}/${k}.json`, null);
    const old = f && Array.isArray(f.rows) ? f.rows : [];
    if (!d) days.set(k, (d = { rows: [], loaded: true, dirty: false }));
    d.rows = sortIfNeeded(old.concat(d.rows)); d.loaded = true;
    if (d.rows.length > LIQ.cap) d.rows.splice(0, d.rows.length - LIQ.cap);
    return d;
  }

  /** Write every changed file; trims memory. Returns the number of files written. force: ignore the write intervals (stop). */
  async flush(ctx, force = false) {
    const nowMs = ctx.now(), today = day(nowMs), cut = Math.floor(nowMs / 1000) - CVD.keepS;
    let n = 0;
    for (const c of this.coins) {
      const lc = c.toLowerCase();
      if (this.dirty.tape.has(c)) {
        this.tape[c] = trimTape(this.tape[c], c, nowMs);
        await ctx.write(`hub/tape/${lc}/recent.json`, { u: nowMs, rows: this.tape[c] }); n++;
        this.dirty.tape.delete(c); // flags clear only after a successful write (a failed one is retried next flush)
      }
      if (this.dirty.cvd.has(c)) {
        const pts = this.cvd[c]; let i = 0;
        while (i < pts.length - 1 && pts[i][0] < cut) i++; // always keep the last point (the running total)
        if (i) pts.splice(0, i);
        await ctx.write(`hub/cvd/${lc}.json`, { step: CVD.step, points: pts.map((p) => [p[0], r(p[1] / 1e6, 3)]) }); n++;
        this.dirty.cvd.delete(c);
      }
      if (this.dirty.flow.has(c) && (force || !(nowMs - (this.flowAt[c] || 0) < FLOW.writeMs))) {
        const cutH = Math.floor(nowMs / 3600_000) * 3600 - FLOW.keepH * 3600;
        for (const h of [...this.flow[c].keys()]) if (h < cutH) this.flow[c].delete(h);
        const hours = [...this.flow[c].entries()].sort((a, b) => a[0] - b[0]).map(([h, hm]) => [h, [...hm.entries()].map(([k, v]) => [k, Math.round(v[0]), Math.round(v[1])])]);
        await ctx.write(`hub/flow/${lc}.json`, { u: nowMs, step: FLOW.step[c], window_h: FLOW.keepH, rows: this.flowRows(c), hours }); n++;
        this.dirty.flow.delete(c); this.flowAt[c] = nowMs;
      }
      if (this.dirty.fp.has(c) && (force || !(nowMs - (this.fpAt[c] || 0) < FP.writeMs))) n += await this.flushFp(ctx, c);
      if (this.dirty.liqAgg.has(c)) {
        const cutS = Math.floor(nowMs / 1000) - LIQAGG.keepS, la = this.liqAgg[c];
        for (const t of [...la.keys()]) if (t < cutS) la.delete(t);
        await ctx.write(`hub/liqagg/${lc}.json`, { u: nowMs, interval: LIQAGG.step, bars: [...la.entries()].sort((a, b) => a[0] - b[0]).map(([t, v]) => [t, Math.round(v[0]), Math.round(v[1])]) }); n++;
        this.dirty.liqAgg.delete(c);
      }
      for (const [k, d] of [...this.liq[c]]) {
        if (d.dirty) {
          if (!d.loaded) await this.mergeLiqDay(ctx, c, k); // a day not in memory (late row, rollover): append to its file
          sortIfNeeded(d.rows);
          await ctx.write(`hub/liq/${lc}/${k}.json`, { rows: d.rows }); n++;
          d.dirty = false;
        }
        if (k !== today && !d.dirty) this.liq[c].delete(k); // past days leave memory once written
      }
    }
    return n;
  }
}

/** One reconnecting socket. handler(msg) parses a decoded message and returns true when it carried market data. */
function conn({ name, url, WebSocketImpl, onOpen, onMsg, ping, pingMs, watchdogMs, backoff, log, now = Date.now }) { // wall clock (ctx.now may be faked)
  let ws = null, tries = 0, retryT = null, pingT = null, dogT = null, dead = false, lastLog = 0, quiet = 0, lastData = 0, lastBug = 0;
  const st = { connected: false, last_msg_ms: 0, msgs: 0, reconnects: 0 };
  const note = (why) => { // one log line per reconnect, at most one a minute per venue
    const t = now();
    if (t - lastLog >= 60_000) { log.warn?.(`[collector] ${name} reconnect: ${why}${quiet ? ` (+${quiet} more)` : ''}`); lastLog = t; quiet = 0; } else quiet++;
  };
  const drop = (w) => { try { w.close(); } catch { /* noop */ } };
  function later(why) {
    st.connected = false; clearInterval(pingT); pingT = null;
    if (ws) { const w = ws; ws = null; drop(w); }
    if (dead || retryT) return;
    st.reconnects++; note(why);
    const ms = Math.min(backoff[1], backoff[0] * 2 ** tries++) * (0.75 + Math.random() * 0.5);
    retryT = setTimeout(() => { retryT = null; open(); }, ms); retryT.unref?.();
  }
  function open() {
    if (dead) return;
    let w;
    try { w = new WebSocketImpl(url); } catch (e) { return later(e.message); }
    ws = w; lastData = now();
    w.addEventListener('open', () => {
      if (ws !== w) return;
      st.connected = true;
      try { onOpen?.((s) => w.send(s)); } catch (e) { return later(`subscribe: ${e.message}`); }
      if (ping) { pingT = setInterval(() => { try { w.send(ping); } catch { /* close event follows */ } }, pingMs); pingT.unref?.(); }
    });
    w.addEventListener('message', (e) => {
      if (ws !== w) return;
      st.msgs++; st.last_msg_ms = now();
      const s = typeof e.data === 'string' ? e.data : String(e.data);
      if (s === 'pong') return;
      let m; try { m = JSON.parse(s); } catch { return; }
      if (!m || typeof m !== 'object') return;
      try { if (onMsg(m)) { lastData = st.last_msg_ms; tries = 0; } } catch (er) { // never throws out of the socket; ≤ 1 line a minute
        if (st.last_msg_ms - lastBug >= 60_000) { log.warn?.(`[collector] ${name} handler: ${er.message}`); lastBug = st.last_msg_ms; }
      }
    });
    w.addEventListener('error', (e) => { if (ws === w) later(`error ${e?.message || e?.error?.message || e?.error?.cause?.code || ''}`.trim()); });
    w.addEventListener('close', (e) => { if (ws === w) later(`closed ${e?.code ?? ''}`.trim()); });
  }
  dogT = setInterval(() => { if (ws && now() - lastData > watchdogMs) later(`no data ${Math.round(watchdogMs / 1000)} s`); }, Math.max(10, Math.min(15_000, watchdogMs / 3)));
  dogT.unref?.();
  open();
  return {
    status: () => ({ ...st }),
    close() { dead = true; clearTimeout(retryT); clearInterval(pingT); clearInterval(dogT); st.connected = false; if (ws) { const w = ws; ws = null; drop(w); } },
  };
}

/**
 * HubData service. coins: crypto on binance/bybit/okx (+ hl when hlCrypto); hlCoins: TradFi proxies (HL_COINS keys), on hl and,
 * unless tradfi is false, also on binance/bybit/okx (TF_SYMS) through separate trade-only sockets. Those can be quiet for a
 * while outside US hours, so their watchdog waits 3 × watchdogMs.
 * Options for tests: flushMs, watchdogMs, backoff [minMs, maxMs], pingMs {bybit, okx, hl}, urls {socket: url}.
 * start() resolves once the stored state is loaded and the sockets are opening; stop() resolves after the final flush.
 */
export function service({ coins = ['BTC', 'ETH', 'SOL'], hlCoins = ['SPY', 'QQQ', 'GLD', 'SLV', 'USO'], hlCrypto = true, tradfi = true, WebSocketImpl = globalThis.WebSocket, flushMs = 30_000, watchdogMs = 90_000, backoff = [1000, 60_000], pingMs = {}, urls = {}, pruneMs = 6 * 3600_000 } = {}) {
  pingMs = { bybit: 20_000, okx: 25_000, hl: 30_000, ...pingMs };
  const hlSubs = [...(hlCrypto ? coins : []), ...hlCoins].filter((c) => HL_COINS[c]);
  const tfSyms = tradfi ? hlCoins.map((c) => TF_SYMS[c]).filter(Boolean) : [];
  const all = [...coins, ...hlCoins.filter((c) => !coins.includes(c))];
  const col = new Collector(all, { liqCoins: coins }), conns = {};
  let ctx = null, flushT = null, flushing = Promise.resolve(), started = null, lastPrune = 0, lastErr = 0;
  const url = (v) => urls[v] || VENUE_URLS[v](coins);
  const handle = (v, name = v) => (m) => {
    if (m.event === 'error' || m.success === false || m.channel === 'error') { ctx.log.warn?.(`[collector] ${name}: ${JSON.stringify(m).slice(0, 200)}`); return false; }
    const data = v === 'binance' ? !!m.data : v === 'bybit' ? typeof m.topic === 'string' : v === 'hl' ? m.channel === 'trades' : !!(m.arg && m.data);
    if (data) col.ingest(v, m);
    return data;
  };

  async function flushNow(force) {
    try {
      await col.flush(ctx, force);
      const venues = {}; for (const [k, c] of Object.entries(conns)) venues[k] = c.status();
      await ctx.write('hub/collector/status.json', { u: ctx.now(), coins: all, venues, ratios: col.ratioTable() });
      if (ctx.now() - lastPrune >= pruneMs) {
        lastPrune = ctx.now();
        for (const c of coins) await ctx.store?.prune?.(`hub/liq/${c.toLowerCase()}`, LIQ.keepDays, ctx.now());
        for (const c of all) await ctx.store?.prune?.(`hub/fp/${c.toLowerCase()}`, FP.keepDays, ctx.now());
      }
    } catch (e) {
      if (ctx.now() - lastErr > 300_000) { ctx.log.warn?.(`[collector] flush failed: ${e.message}`); lastErr = ctx.now(); }
    }
  }
  const flush = (force = false) => (flushing = flushing.then(() => flushNow(force)));

  return {
    key: 'collector',
    start(c) {
      if (started) return started;
      ctx = c; col.since = ctx.now(); // HL replays from before this start are not counted (the previous run had them)
      const me = (started = (async () => {
        try { await col.load(ctx); } catch (e) { ctx.log.warn?.(`[collector] load: ${e.message}`); }
        if (started !== me) return; // stopped while loading
        const common = { WebSocketImpl, watchdogMs, backoff, log: ctx.log };
        conns.binance = conn({ ...common, name: 'binance', url: url('binance'), onMsg: handle('binance') });
        conns.bybit = conn({ ...common, name: 'bybit', url: url('bybit'), ping: '{"op":"ping"}', pingMs: pingMs.bybit, onMsg: handle('bybit'),
          onOpen: (send) => send(JSON.stringify({ op: 'subscribe', args: coins.flatMap((s) => [`publicTrade.${s}USDT`, `allLiquidation.${s}USDT`]) })) });
        conns.okx = conn({ ...common, name: 'okx', url: url('okx'), ping: 'ping', pingMs: pingMs.okx, onMsg: handle('okx'),
          onOpen: (send) => send(JSON.stringify({ op: 'subscribe', args: [...coins.map((s) => ({ channel: 'trades', instId: `${s}-USDT-SWAP` })), { channel: 'liquidation-orders', instType: 'SWAP' }] })) });
        if (hlSubs.length) conns.hl = conn({ ...common, name: 'hl', url: url('hl'), ping: '{"method":"ping"}', pingMs: pingMs.hl, onMsg: handle('hl'),
          onOpen: (send) => { for (const c of hlSubs) send(JSON.stringify({ method: 'subscribe', subscription: { type: 'trades', coin: HL_COINS[c] } })); } });
        if (tfSyms.length) {
          const tf = { ...common, watchdogMs: watchdogMs * 3 }, each = (msgs) => (send) => { for (const m of msgs) send(JSON.stringify(m)); };
          conns.binance_tradfi = conn({ ...tf, name: 'binance_tradfi', url: urls.binance_tradfi || VENUE_URLS.binance(tfSyms, false), onMsg: handle('binance', 'binance_tradfi') });
          conns.bybit_tradfi = conn({ ...tf, name: 'bybit_tradfi', url: urls.bybit_tradfi || VENUE_URLS.bybit(), ping: '{"op":"ping"}', pingMs: pingMs.bybit, onMsg: handle('bybit', 'bybit_tradfi'),
            onOpen: each(tfSyms.map((s) => ({ op: 'subscribe', args: [`publicTrade.${s}USDT`] }))) });
          conns.okx_tradfi = conn({ ...tf, name: 'okx_tradfi', url: urls.okx_tradfi || VENUE_URLS.okx(), ping: 'ping', pingMs: pingMs.okx, onMsg: handle('okx', 'okx_tradfi'),
            onOpen: each(tfSyms.map((s) => ({ op: 'subscribe', args: [{ channel: 'trades', instId: `${s}-USDT-SWAP` }] }))) });
        }
        flushT = setInterval(() => flush(), flushMs); flushT.unref?.();
        ctx.log.info?.(`[collector] started: ${coins.join(',')} on binance, bybit, okx${hlSubs.length ? `; hl: ${hlSubs.join(',')}` : ''}${tfSyms.length ? `; tradfi on binance, bybit, okx: ${tfSyms.join(',')}` : ''}`);
      })());
      return me;
    },
    async stop() {
      if (!started) return;
      const s = started; started = null;
      clearInterval(flushT); flushT = null;
      await s.catch(() => {}); // a start() still loading returns without opening sockets
      for (const c of Object.values(conns)) c.close();
      await flush(true); // the final status.json still lists the (now closed) venues
    },
    status() {
      const venues = {}; for (const [k, c] of Object.entries(conns)) venues[k] = c.status();
      return { running: !!started, venues, tapeRows: Object.fromEntries(coins.map((c) => [c, col.tape[c].length])) };
    },
    collector: col, // tests + debugging
  };
}
