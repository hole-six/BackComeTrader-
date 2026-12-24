// Chart hub "Signal" + "Market Structure" tabs: server data jobs (static JSON under the data root, served at /data/hub/).
// OWNER: hub module signal-structure. Contract: src/api/hub.md "Signal + Market Structure". Ledger + sources:
// docs/research/rea/turtle-hub/signal-structure/LEDGER.md + DATA.md. Runtime: server/lib/hub-runtime.mjs (scheduler, atomic
// writes, retries). Every number is computed by OUR engines (the page's own UMD core, loaded with loadCore) from public
// keyless inputs; a job that cannot get its inputs throws and the last good file stays in place.
//
//   job               every   file(s)                                         source
//   hub_signals       15 min  hub/signals/bundle.json                         Hyperliquid candles (15m/5m ×5000, 1h, 4h, 1d), BCHubSigCore.engine2 (pivot SAR v2)
//   hub_signals_spot  60 min  hub/signals/spot.json                           Binance spot USDT pairs ≥ $200K/24h (spotUniverse), D1/W1 klines, engine2 daily
//   hub_gex            2 min  hub/gex/<sym>/today.json + <YYYY-MM-DD>.json    Deribit public option book summaries (BTC, ETH, SOL), BCHubSigCore.gexSnapshot
//   hub_positioning   60 s    hub/positioning/grid.json                       Binance/Bybit ratios, Binance/Bybit/OKX/Hyperliquid funding, F&G (sentiment/fear-greed.json)
//   hub_cot           12 h    hub/positioning/cot/<SYM>.json                  CFTC legacy futures-only annual file (www.cftc.gov, needs a User-Agent)
//   hub_macro         60 min  hub/macro/state.json                            Hyperliquid daily regimes (same 4 as the page) + F&G + FRED DGS10, VIXCLS (keyless CSV)
// Not built (no keyless source): OANDA retail book (key), VN30F1M
// and VN/US stock boards (licensed EOD). The trade/liquidation collector lives in hub-collector.mjs.
import { inflateRawSync } from 'node:zlib';
import { loadCore } from '../lib/hub-runtime.mjs';
import { chainRows } from '../lib/option-iv.mjs';
import { readFng, zoneKey } from './hub-sentiment.mjs';

export const meta = {
  provider: 'hub-market', name: 'Chart hub Signal / Market Structure data jobs', kind: 'market-data', docs: 'src/api/hub.md',
  env: ['HUB_DATA', 'HUB_DATA_DIR', 'OPTIONS_FEED_PROVIDER', 'OPTIONS_FEED_API_KEY', 'OANDA_API_TOKEN'],
};

export const OUT_DIR = '/data/hub';
// board rows (slug → Hyperliquid coin), same list and order as PERPS in assets/js/pages/hub-signal.js (VN30F1M has no source)
export const PERPS = [['btc', 'BTC'], ['gold', 'xyz:GOLD'], ['wti', 'xyz:CL'], ['sp500', 'xyz:SP500'], ['eth', 'ETH'], ['sol', 'SOL'], ['hype', 'HYPE'], ['silver', 'xyz:SILVER'], ['us100', 'xyz:XYZ100'], ['jp225', 'xyz:JP225']];
export const GEX_SYMS = ['BTC', 'ETH', 'SOL'];
export const MS_SYMBOLS = { BTC: 'deribit', ETH: 'deribit', SOL: 'deribit', SPY: 'feed', QQQ: 'feed', GLD: 'feed', SLV: 'feed', USO: 'feed' };
// positioning grid keys: crypto base, or the Hyperliquid HIP-3 coin for TradFi (funding only), as the page's positioning(base, hl)
export const POS_CRYPTO = ['BTC', 'ETH', 'SOL', 'HYPE'];
export const POS_TRADFI = ['xyz:GOLD', 'xyz:SILVER', 'xyz:CL', 'xyz:SP500', 'xyz:XYZ100', 'xyz:JP225'];
// CFTC contract market codes (legacy report, non-commercial = "speculators")
// [contract market code, market, report]: 'fin' = Traders in Financial Futures (speculators = leveraged funds, other =
// asset managers), 'dis' = Disaggregated (speculators = managed money, other = producer/merchant); futures only.
export const COT = {
  BTC: ['133741', 'BITCOIN - CME', 'fin'], ETH: ['146021', 'ETHER CASH SETTLED - CME', 'fin'], SOL: ['177741', 'SOL - CME', 'fin'],
  GOLD: ['088691', 'GOLD - COMEX', 'dis'], SILVER: ['084691', 'SILVER - COMEX', 'dis'], WTI: ['067411', 'CRUDE OIL, LIGHT SWEET-WTI - ICE FUTURES EUROPE', 'dis'],
  SP500: ['13874A', 'E-MINI S&P 500 - CME', 'fin'], US100: ['209742', 'NASDAQ MINI - CME', 'fin'], JP225: ['240743', 'NIKKEI STOCK AVERAGE YEN DENOM - CME', 'fin'],
};
const OKX_CT = { BTC: 0.01, ETH: 0.1, SOL: 1, HYPE: 0.1 };
const HL = 'https://api.hyperliquid.xyz/info', FAPI = 'https://fapi.binance.com', SPOT = 'https://api.binance.com/api/v3', DERIBIT = 'https://www.deribit.com/api/v2/public';

// File shapes (same field names the browser already uses, so the client can switch source without code changes)
export const SHAPES = {
  'signals/bundle.json': '{u: updatedMs, engine: "bct-pivot-v2", coins: {<slug>: {g:[{t, s:1|0, p, x, entry?}], triggerMin, triggerReadAt, n, ne, nt, ns, nb, x, rh, rf, rd, c:{k, rule}, p, prevClose, sp:{7:[], 30:[], 365:[]}}}}',
  'signals/spot.json': '{u, engine: "bct-pivot-v2", rows: {<BASE>: {g (last 8), n, ne, lv, nt, ns, nb, x, rd, rw, p, sp, r4?}}, order: [BASE by 24h quote volume]}',
  'tape/<coin>/recent.json': '{u, rows:[{ts, venue, side:"buy"|"sell", px, sz, usd}]}  (≥ $10k, newest last)',
  'cvd/<coin>.json': '{step: 300, points:[[t, cumUsdM]]}',
  'liq/<coin>/<day>.json': '{rows:[{ts, venue, side:"long"|"short", px, usd}]}',
  'gex/<sym>/today.json': 'BCHubSigCore.gexSnapshot output: {spot, net_gex, zero_dte_gex, call_gex, put_gex, pc_ratio, vanna, charm, regime, signal, gamma_flip, max_pain, pin_risk, atm_iv, em1, em2, up1, dn1, up2, dn2, horizon_h, nearest_expiry, levels[12], profile[], hvl, ts}',
  'gex/<sym>/<day>.json': '[[ts, spot, flip, maxPain, netGex, [[strike, gex]×12]]]  (the browser recorder writes the same rows to localStorage)',
  'positioning/grid.json': '{u, rows:{<BTC|ETH|SOL|HYPE|xyz:GOLD…>: {retail, retailBy, whale, whaleBy, funding, fundingBy, fng:{value, cls}, cot:{z, net, index, state, lean, date}}}}',
  'positioning/cot/<SYM>.json': '{u, sym, code, market, source, date, net, oi, index, z, state, lean, rows:[[date, net, oi]]}',
  'macro/state.json': '{u, state:"risk_on"|"risk_off"|"neutral", confidence, votes:{spx, btc, gold, usd, fng, dgs10, vix}, inputs:{…}}',
};

export class NotConfigured extends Error {
  constructor(what) { super(`${what}: not configured (see docs/KEYS.md "Chart hub Signal / Market Structure data")`); this.code = 'not_configured'; this.status = 501; }
}

const sig = () => loadCore('hub-signal.js');
const msCore = () => loadCore('hub-structure.js'); // BCHubMsCore: gexModel (v2), cotRead, hvlOf
const num = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : +v);
const avg = (a) => { const v = a.filter((x) => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const sleep = (ms) => new Promise((r) => { const t = setTimeout(r, ms); t.unref?.(); });
const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);

// ================================================================== signals
const agg = (bars, sec) => { const out = []; for (const b of bars) { const t = Math.floor(b.time / sec) * sec, l = out[out.length - 1]; if (l && l.time === t) { l.high = Math.max(l.high, b.high); l.low = Math.min(l.low, b.low); l.close = b.close; l.volume += b.volume; } else out.push({ ...b, time: t }); } return out; };
const hlBar = (c) => ({ time: c.t / 1000, open: +c.o, high: +c.h, low: +c.l, close: +c.c, volume: +c.v });

export const ENGINE = 'bct-pivot-v2';
const sparkOf = (d1, S) => { const dc = d1.map((b) => b.close); return { 7: dc.slice(-7), 30: dc.slice(-30), 365: S.downsample(dc.slice(-365), 52) }; };
const HIST_MAX = 400; // signals kept per perp (the history grows past the 5 000-bar API window, run after run)
/** Perp board entry (engine v2, same code as the page's loadAsset fallback): 15m pivots + 5m triggers, 1H/4H/1D regimes.
 *  c = { p15, t5, h1, h4, d1 } bars [{time (s), open, high, low, close, volume}]; prev = the row of the previous run. */
export function signalEntry(c, S = sig(), prev = null) {
  const st = S.engine2(c.p15.slice(0, -1), c.t5, { ...S.PIVOT.perp, includeEntry: true });
  // older signals than this window (+ 3 days to settle the state) come from the previous run when it used the same engine
  if (prev && prev.engine === ENGINE && Array.isArray(prev.g) && c.p15.length) st.g = S.mergeHistory(prev.g, st.g, c.p15[0].time * 1000 + 3 * 86_400_000);
  st.g = st.g.slice(-HIST_MAX);
  st.rh = S.regimePerp(c.h1); st.rf = S.regimePerp(c.h4); st.rd = S.regimePerp(c.d1);
  st.c = S.confluence2([st.rh, st.rf, st.rd]); st.p = c.h1.length ? c.h1[c.h1.length - 1].close : st.p;
  st.sp = S.perpSpark(c.h1, c.h4, c.d1); st.prevClose = c.d1.length > 1 ? c.d1[c.d1.length - 2].close : null;
  st.engine = ENGINE; delete st.ph; delete st.pl;
  return st;
}
/** Daily board row (Binance spot, VN and US stocks): D1 pivots, D1/W1 regimes; the board shows the signal price as entry
 *  (long-only display: a short state reads FLAT). g trimmed to the last 8 signals (the board reads the tail). */
export function spotEntry(d1, w1, S = sig()) {
  const st = S.engine2(d1.slice(0, -1), d1.slice(-1), S.PIVOT.daily);
  st.lv = st.ne; if (st.n >= 0 && st.g.length) st.ne = st.g[st.g.length - 1].p;
  st.rd = S.regimeDaily(d1); st.rw = S.regimeDaily(w1); st.p = d1.length ? d1[d1.length - 1].close : null;
  st.sp = sparkOf(d1, S); st.g = st.g.slice(-8); st.engine = ENGINE; delete st.ph; delete st.pl;
  return st;
}
/** The reference fills a daily breakout at the extreme of the first 4h bar that crossed the level: refine the last signal. */
export function refineDaily(st, bars4h) {
  const last = st.g[st.g.length - 1]; if (!last || st.lv == null) return st;
  const b = (bars4h || []).find((x) => x.time * 1000 >= last.t && x.time * 1000 < last.t + 86_400_000 && (last.s === 1 ? x.high > st.lv : x.low < st.lv));
  if (b) { last.p = last.s === 1 ? b.high : b.low; st.ne = last.p; st.r4 = 1; }
  return st;
}
// Same windows as BCChartData's hyperliquid provider: [now − limit·tf, now].
async function hlCandles(get, coin, iv, limit, tfSec, now) {
  const rows = await get(HL, { body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval: iv, startTime: Math.max(0, now - limit * tfSec * 1000), endTime: now } }), timeoutMs: 30_000 });
  if (!Array.isArray(rows) || !rows.length) throw new Error(`no ${iv} candles for ${coin}`);
  return rows.map(hlBar);
}
const binanceKlines = async (get, sym, iv, limit, extra = '') => (await get(`${SPOT}/klines?symbol=${sym}&interval=${iv}&limit=${limit}${extra}`, { timeoutMs: 15_000 })).map((k) => ({ time: k[0] / 1000, open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] }));
// same universe as loadSpotBoard() in hub-signal.js (BCHubSigCore.spotUniverse)
export function spotUniverse(tickers, n) { return sig().spotUniverse(tickers, n ? { max: n } : undefined); }

async function runSignals(ctx) {
  const S = sig(), coins = {}, errs = [];
  const prev = await ctx.read('hub/signals/bundle.json', null);
  for (const [slug, coin] of PERPS) {
    try {
      const c = {};
      let triggerReadAt;
      // Hyperliquid info weight: 5 snapshot calls per coin, spaced out to stay far below 1 200/min
      for (const [k, iv, n, sec] of [['p15', '15m', 5000, 900], ['t5', '5m', 5000, 300], ['h1', '1h', 1500, 3600], ['h4', '4h', 400, 14400], ['d1', '1d', 400, 86400]]) {
        const now = ctx.now();
        if (k === 't5') triggerReadAt = now;
        c[k] = await hlCandles(ctx.get, coin, iv, n, sec, now);
        await sleep(1500);
      }
      coins[slug] = { ...signalEntry(c, S, prev?.engine === ENGINE ? prev.coins?.[slug] : null), triggerMin: 5, triggerReadAt };
    } catch (e) { errs.push(`${slug}: ${e.message}`); }
  }
  // VN30F1M (front-month VN30 futures): VNDirect bars through the /api/market relay; 15m pivots/triggers when the relay
  // has 15m bars, else 1h. The row also carries its last 500 hourly candles for the asset page chart.
  if (ctx.market) {
    try {
      const nowS = Math.floor(ctx.now() / 1000), map = (b) => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v });
      const hourlyReadAt = ctx.now();
      const h = (await ctx.market.vnBars('VN30F1M', '1h', nowS - 430 * 86400, nowS + 3600)).map(map).slice(-1500);
      const d = (await ctx.market.vnBars('VN30F1M', '1d', nowS - 600 * 86400, nowS + 86400)).map(map).slice(-400);
      if (h.length < 100 || d.length < 30) throw new Error(`only ${h.length} 1h / ${d.length} 1d bars`);
      const quarterReadAt = ctx.now();
      let m15 = []; try { m15 = (await ctx.market.vnBars('VN30F1M', '15m', nowS - 60 * 86400, nowS + 900)).map(map); } catch { m15 = []; }
      const useQuarter = m15.length > 200, piv = useQuarter ? m15 : h;
      const opt = useQuarter ? { ...S.PIVOT.perp, trigSec: 900 } : { ...S.PIVOT.perp, sec: 3600, trigSec: 3600 };
      const st = S.engine2(piv.slice(0, -1), piv.slice(-1), { ...opt, includeEntry: true });
      st.rh = S.regimePerp(h); st.rf = S.regimePerp(agg(h, 14400)); st.rd = S.regimePerp(d); st.c = S.confluence2([st.rh, st.rf, st.rd]);
      st.p = h[h.length - 1].close; st.sp = sparkOf(d, S); st.prevClose = d.length > 1 ? d[d.length - 2].close : null; st.engine = ENGINE; delete st.ph; delete st.pl;
      coins.vn30f1m = { ...st, triggerMin: opt.trigSec / 60, triggerReadAt: useQuarter ? quarterReadAt : hourlyReadAt, bars: h.slice(-500).map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume]) };
    } catch (e) { errs.push(`vn30f1m: ${e.message}`); }
  }
  if (!Object.keys(coins).length) throw new Error(`no coin computed (${errs.join('; ')})`);
  for (const [slug] of [...PERPS, ['vn30f1m']]) if (!coins[slug] && prev?.coins?.[slug]) coins[slug] = { ...prev.coins[slug], stale: true }; // keep last good row
  await ctx.write('hub/signals/bundle.json', { u: ctx.now(), engine: ENGINE, coins });
  return `coins=${Object.keys(coins).length}${errs.length ? ' errors=' + errs.join('; ') : ''}`;
}

async function runSpot(ctx) {
  const S = sig();
  const tk = await ctx.get(`${SPOT}/ticker/24hr?type=MINI`, { timeoutMs: 30_000 });
  const prev = await ctx.read('hub/signals/spot.json', null), old = prev?.engine === ENGINE ? prev.rows || {} : {};
  const order = spotUniverse(tk), rows = {}; let fails = 0, refined = 0;
  for (const base of order) {
    try {
      const d1 = await binanceKlines(ctx.get, base + 'USDT', '1d', 500), w1 = await binanceKlines(ctx.get, base + 'USDT', '1w', 400);
      const st = spotEntry(d1, w1, S), last = st.g[st.g.length - 1], was = old[base] && old[base].g && old[base].g[old[base].g.length - 1];
      // 4h refinement of the newest signal, once per signal (reused from the previous file afterwards)
      if (last && was && was.t === last.t && was.s === last.s && old[base].r4) { last.p = was.p; st.ne = was.p; st.r4 = 1; }
      else if (last && Date.now() - last.t < 160 * 86_400_000) { try { refineDaily(st, await binanceKlines(ctx.get, base + 'USDT', '4h', 6, `&startTime=${last.t}`)); refined++; } catch { /* keep the D1 extreme */ } }
      rows[base] = st;
    } catch { fails++; }
    await sleep(250);
  }
  if (Object.keys(rows).length < order.length / 2) throw new Error(`only ${Object.keys(rows).length}/${order.length} spot rows`);
  await ctx.write('hub/signals/spot.json', { u: ctx.now(), engine: ENGINE, order: order.filter((b) => rows[b]), rows });
  return `rows=${Object.keys(rows).length} fails=${fails} refined=${refined}`;
}

// ================================================================== GEX (Deribit, BTC/ETH/SOL)
/** Deribit summaries → gexSnapshot input rows, like BCHubMarket.options() (SOL options are USDC-settled: SOL_USDC-…). */
export function optionRows(base, summaries, instruments) {
  const size = {}; (instruments || []).forEach((i) => { size[i.instrument_name] = i.contract_size; });
  return (summaries || []).filter((r) => r.instrument_name.indexOf(base + '-') === 0 || r.instrument_name.indexOf(base + '_USDC-') === 0)
    .map((r) => ({ name: r.instrument_name, oi: +r.open_interest || 0, iv: +r.mark_iv || 0, size: 1, under: +r.underlying_price || 0 }));
}
/** History row, exactly like recordHistory() in hub-structure.js. */
export function gexHistRow(s) {
  return [s.ts, +s.spot.toFixed(2), s.gamma_flip ? +s.gamma_flip.toFixed(2) : null, s.max_pain, Math.round(s.net_gex), s.levels.map((l) => [l.strike, Math.round(l.gex)])];
}
// net-dollar bucket per symbol (in the symbol's own price: ETF prices for the US ETFs) and the flow window
export const ND_STEP = { BTC: 50, ETH: 5, SOL: 0.1, SPY: 0.5, QQQ: 1, GLD: 0.5, SLV: 0.1, USO: 0.1 };
export const ND_WINDOW_H = { BTC: 168, ETH: 168, SOL: 168, SPY: 24, QQQ: 24, GLD: 24, SLV: 24, USO: 24 };
/** Collector flow file (hub/flow/<coin>.json) → net dollar rows by ND_STEP[sym] (prices ÷ divisor), last windowH hours. */
export function netDollar(flow, sym, nowMs, divisor = 1, windowH = ND_WINDOW_H[sym] || 168) {
  if (!flow || !Array.isArray(flow.hours) || !(flow.step > 0)) return [];
  const step = ND_STEP[sym], cut = Math.floor(nowMs / 3600_000) * 3600 - (windowH - 1) * 3600, acc = new Map();
  for (const [h, rows] of flow.hours) {
    if (h < cut) continue;
    for (const [k, buy, sell] of rows) { const p = Math.floor(k * flow.step / divisor / step + 1e-9), a = acc.get(p) || [0, 0]; a[0] += buy; a[1] += sell; acc.set(p, a); }
  }
  const dp = step < 1 ? 1 : 0;
  return [...acc.entries()].sort((x, y) => x[0] - y[0]).map(([p, [buy, sell]]) => ({ price: +(p * step).toFixed(dp), buy, sell, net: buy - sell }));
}
async function withFlow(ctx, snap, sym, divisor) {
  const flow = await ctx.read(`hub/flow/${sym.toLowerCase()}.json`, null);
  snap.netdollar = netDollar(flow, sym, ctx.now(), divisor); snap.nd_bucket = ND_STEP[sym]; snap.hvl = msCore().hvlOf(snap.netdollar);
  return snap;
}
let gexPrunedAt = 0;
async function runGex(ctx) {
  const K = msCore(), out = [];
  for (const base of GEX_SYMS) {
    const cur = base === 'SOL' ? 'USDC' : base;
    const sum = await ctx.get(`${DERIBIT}/get_book_summary_by_currency?currency=${cur}&kind=option`, { timeoutMs: 25_000 });
    const rows = optionRows(base, sum.result), now = ctx.now(), snap = K.gexModel(rows, { now });
    if (!snap) { out.push(`${base}:empty`); continue; }
    await withFlow(ctx, snap, base, 1);
    const dir = `hub/gex/${base.toLowerCase()}`;
    await ctx.write(`${dir}/today.json`, snap);
    const dk = `${dir}/${dayKey(now)}.json`, hist = await ctx.read(dk, []), last = hist[hist.length - 1];
    if (!last || snap.ts - last[0] >= 170_000) { hist.push(gexHistRow(snap)); await ctx.write(dk, hist); }
    await ctx.write(`${dir}/exp.json`, expirySnaps(K, rows, snap, { now, spot: snap.spot }));
    out.push(`${base}:${rows.length}`);
  }
  if (ctx.now() - gexPrunedAt > 6 * 3_600_000) { gexPrunedAt = ctx.now(); for (const b of GEX_SYMS) await ctx.store.prune(`hub/gex/${b.toLowerCase()}`, 30, ctx.now()); }
  if (out.every((x) => x.endsWith(':empty'))) throw new Error('no option snapshot');
  return out.join(' ');
}

// ================================================================== positioning grid (60 s) — read by BCHubMarket.positioning()
// Venues and readings (fitted to the reference's published per-venue numbers, GAP-structure-2026-12-04.md §Numbers):
//   retail  = mean of Binance global account L/S, Bybit buy/sell account ratio, OKX account L/S (rubik, per coin)
//   whale   = mean of Binance top-trader POSITION L/S and OKX top-trader account L/S
//   taker   = mean of Binance taker buy/sell volume ratio and OKX taker buy/sell volume (last closed hour)
//   funding = mean of Binance and Bybit LAST SETTLED 8 h rates, OKX current-period rate and Hyperliquid's hourly rate
//             (fractions, e.g. 0.0000785 = 0.00785 %)
//   oi      = USD open interest per venue (Binance qty × mark, Bybit value, OKX oiUsd, Hyperliquid qty × mark)
// TradFi rows (Hyperliquid HIP-3 coins): Hyperliquid funding + the Binance/Bybit TradFi perp of the same market for the
// account L/S ratio (Binance) and open interest (Binance + Bybit).
export const TRADFI_PERP = { 'xyz:SP500': 'SPYUSDT', 'xyz:XYZ100': 'QQQUSDT', 'xyz:GOLD': 'XAUUSDT', 'xyz:SILVER': 'XAGUSDT', 'xyz:CL': 'CLUSDT' };
// Retail L/S source per TradFi row, as the reference grid (retail_src): indices + oil = the Binance TradFi perp's global
// account ratio ("proxy"); gold + silver = OANDA's retail position book (long % / short %), which needs OANDA_API_TOKEN —
// without it the metals keep the Binance perp ratio, tagged retailSrc 'proxy' (a different crowd: compare with care).
export const OANDA_BOOK = { 'xyz:GOLD': 'XAU_USD', 'xyz:SILVER': 'XAG_USD' };
/** OANDA position book → {long, short, ratio} from the bucket percentages (long % / short % of open positions). */
export function oandaRatio(book) {
  const b = book && book.positionBook && Array.isArray(book.positionBook.buckets) ? book.positionBook.buckets : null; if (!b || !b.length) return null;
  let L = 0, S = 0; for (const x of b) { L += +x.longCountPercent || 0; S += +x.shortCountPercent || 0; }
  return S > 0 ? { long: Math.round(L * 10) / 10, short: Math.round(S * 10) / 10, ratio: Math.round(L / S * 1000) / 1000 } : null;
}
async function oandaBook(get, env, ins) {
  const host = /^(live|fxtrade)$/i.test(env.OANDA_ENV || '') ? 'https://api-fxtrade.oanda.com' : 'https://api-fxpractice.oanda.com';
  return oandaRatio(await get(`${host}/v3/instruments/${ins}/positionBook`, { timeoutMs: 10_000, retries: 1, headers: { authorization: `Bearer ${env.OANDA_API_TOKEN}` } }));
}
export async function positioningRow(get, base, hlCoin, ctxs, fng, env = {}) {
  const tradfi = /^xyz:/.test(hlCoin || ''), sym = tradfi ? TRADFI_PERP[hlCoin] : base + 'USDT';
  const o = { retailBy: {}, fundingBy: {}, whaleBy: {}, takerBy: {}, oiBy: {} };
  const q = (u) => get(u, { timeoutMs: 10_000, retries: 1 });
  const last = (a) => (Array.isArray(a) && a.length ? a[a.length - 1] : null);
  const jobs = [];
  if (sym) {
    jobs.push(
      q(`${FAPI}/futures/data/globalLongShortAccountRatio?symbol=${sym}&period=1h&limit=1`).then((j) => { o.retailBy.binance = num(last(j) && last(j).longShortRatio); }),
      Promise.all([q(`${FAPI}/fapi/v1/openInterest?symbol=${sym}`), q(`${FAPI}/fapi/v1/premiumIndex?symbol=${sym}`)]).then(([oi, pi]) => { const v = num(oi.openInterest) * num(pi.markPrice); if (v > 0) o.oiBy.binance = v; }),
      q(`https://api.bybit.com/v5/market/tickers?category=linear&symbol=${sym}`).then((j) => { const r = j.result && j.result.list && j.result.list[0]; const v = num(r && r.openInterestValue); if (v > 0) o.oiBy.bybit = v; }));
  }
  if (!tradfi) jobs.push(
    q(`https://api.bybit.com/v5/market/account-ratio?category=linear&symbol=${sym}&period=1h&limit=1`).then((j) => { const r = j.result && j.result.list && j.result.list[0]; if (r && +r.sellRatio) o.retailBy.bybit = +r.buyRatio / +r.sellRatio; }),
    q(`https://www.okx.com/api/v5/rubik/stat/contracts/long-short-account-ratio?ccy=${base}&period=1H`).then((j) => { o.retailBy.okx = num(j.data && j.data[0] && j.data[0][1]); }),
    q(`${FAPI}/futures/data/topLongShortPositionRatio?symbol=${sym}&period=1h&limit=1`).then((j) => { o.whaleBy.binance = num(last(j) && last(j).longShortRatio); }),
    q(`https://www.okx.com/api/v5/rubik/stat/contracts/long-short-account-ratio-contract-top-trader?instId=${base}-USDT-SWAP&period=1H&limit=1`).then((j) => { o.whaleBy.okx = num(j.data && j.data[0] && j.data[0][1]); }),
    q(`${FAPI}/futures/data/takerlongshortRatio?symbol=${sym}&period=1h&limit=1`).then((j) => { o.takerBy.binance = num(last(j) && last(j).buySellRatio); }),
    q(`https://www.okx.com/api/v5/rubik/stat/taker-volume-contract?instId=${base}-USDT-SWAP&period=1H&limit=1`).then((j) => { const r = j.data && j.data[0]; if (r && +r[1]) o.takerBy.okx = +r[2] / +r[1]; }),
    q(`${FAPI}/fapi/v1/fundingRate?symbol=${sym}&limit=1`).then((j) => { o.fundingBy.binance = num(last(j) && last(j).fundingRate); }),
    q(`https://api.bybit.com/v5/market/funding/history?category=linear&symbol=${sym}&limit=1`).then((j) => { o.fundingBy.bybit = num(j.result && j.result.list && j.result.list[0] && j.result.list[0].fundingRate); }),
    q(`https://www.okx.com/api/v5/public/funding-rate?instId=${base}-USDT-SWAP`).then((j) => { o.fundingBy.okx = num(j.data && j.data[0] && j.data[0].fundingRate); }),
    q(`https://www.okx.com/api/v5/public/open-interest?instType=SWAP&instId=${base}-USDT-SWAP`).then((j) => { const v = num(j.data && j.data[0] && j.data[0].oiUsd); if (v > 0) o.oiBy.okx = v; }));
  await Promise.allSettled(jobs);
  const c = ctxs && ctxs[hlCoin || base];
  if (c) { o.fundingBy.hl = num(c.funding); const v = num(c.openInterest) * num(c.markPx); if (!tradfi && v > 0) o.oiBy.hl = v; }
  for (const k of ['retailBy', 'whaleBy', 'fundingBy', 'takerBy', 'oiBy']) for (const [v, x] of Object.entries(o[k])) if (x == null || !Number.isFinite(x)) delete o[k][v];
  o.retail = avg(Object.values(o.retailBy)); o.whale = avg(Object.values(o.whaleBy)); o.funding = avg(Object.values(o.fundingBy)); o.taker = avg(Object.values(o.takerBy));
  const oiv = Object.values(o.oiBy); o.oi = oiv.length ? Math.round(oiv.reduce((a, b2) => a + b2, 0)) : null;
  for (const k of Object.keys(o.oiBy)) o.oiBy[k] = Math.round(o.oiBy[k]);
  o.retailSrc = tradfi ? 'proxy' : 'crypto';
  if (tradfi && OANDA_BOOK[hlCoin] && env.OANDA_API_TOKEN) {
    try { const ob = await oandaBook(get, env, OANDA_BOOK[hlCoin]); if (ob) { o.retailBy = { oanda: ob.ratio }; o.retail = ob.ratio; o.retailSrc = 'oanda'; o.oanda = ob; } } catch { /* keep the perp ratio */ }
  }
  o.fng = tradfi ? null : fng || null;
  return o;
}
/** Hourly OI points kept in the grid file for the 24 h change (our own record; the first day after a deploy has none). */
export function oiChange(hist, oi, nowMs) {
  const h = Math.floor(nowMs / 3600_000) * 3600, out = (hist || []).filter((p) => p[0] >= h - 26 * 3600 && p[0] !== h);
  if (oi > 0) out.push([h, oi]);
  const ago = out.find((p) => p[0] === h - 24 * 3600);
  return { hist: out, chg: ago && oi > 0 ? Math.round((oi / ago[1] - 1) * 10000) / 100 : null };
}
async function hlContexts(get, dex) {
  const [meta, ctxs] = await get(HL, { body: JSON.stringify(dex ? { type: 'metaAndAssetCtxs', dex } : { type: 'metaAndAssetCtxs' }), timeoutMs: 15_000, retries: 1 });
  const out = {}; meta.universe.forEach((u, i) => { out[u.name] = ctxs[i]; }); return out;
}
// Crypto Fear & Greed: the CoinMarketCap reading written by hub-sentiment.mjs (the index Binance shows); alternative.me
// only while that file is missing or older than 6 h. → { value, cls, k, src }
async function fearGreed(ctx) {
  const f = await readFng(ctx).catch(() => null);
  if (f) return { value: f.value, cls: f.cls, k: f.k, src: f.src };
  const j = await ctx.get('https://api.alternative.me/fng/?limit=1', { timeoutMs: 10_000, retries: 1 }), d = j && j.data && j.data[0];
  return d ? { value: +d.value, cls: d.value_classification, k: zoneKey(+d.value, d.value_classification, 'alternative.me'), src: 'alternative.me' } : null;
}
const COT_OF = { BTC: 'BTC', ETH: 'ETH', SOL: 'SOL', 'xyz:GOLD': 'GOLD', 'xyz:SILVER': 'SILVER', 'xyz:CL': 'WTI', 'xyz:SP500': 'SP500', 'xyz:XYZ100': 'US100', 'xyz:JP225': 'JP225' };
async function runPositioning(ctx) {
  const get = ctx.get;
  const [fngR, main, xyz] = await Promise.allSettled([fearGreed(ctx), hlContexts(get), hlContexts(get, 'xyz')]);
  const fng = fngR.status === 'fulfilled' ? fngR.value : null;
  const ctxs = { ...(main.value || {}), ...(xyz.value || {}) };
  const rows = {};
  for (const b of POS_CRYPTO) rows[b] = await positioningRow(get, b, b, ctxs, fng);
  for (const c of POS_TRADFI) rows[c] = await positioningRow(get, c.slice(4), c, ctxs, fng, ctx.env || {});
  for (const [k, sym] of Object.entries(COT_OF)) { const cot = await ctx.read(`hub/positioning/cot/${sym}.json`, null); if (cot && rows[k] && cot.ratio !== undefined) rows[k].cot = { z: cot.z, net: cot.net, long: cot.long, short: cot.short, ratio: cot.ratio, index: cot.index, state: cot.state, lean: cot.lean, date: cot.date, market: cot.market }; }
  const prev = await ctx.read('hub/positioning/grid.json', null);
  for (const [k, r] of Object.entries(rows)) { const c = oiChange(prev && prev.rows && prev.rows[k] && prev.rows[k].oiHist, r.oi, ctx.now()); r.oiHist = c.hist; r.oi_chg_24h = c.chg; }
  const filled = Object.values(rows).filter((r) => r.funding != null || r.retail != null).length;
  if (!filled) throw new Error('every venue failed');
  await ctx.write('hub/positioning/grid.json', { u: ctx.now(), rows });
  return `rows=${filled}/${Object.keys(rows).length} fng=${fng ? fng.value : '—'}`;
}

// ================================================================== COT (CFTC legacy futures-only annual file)
/** Extract the first file of a ZIP (deflate or stored). Small and strict: enough for the CFTC history archives. */
export function unzipFirst(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip: no end of central directory');
  const cd = buf.readUInt32LE(e + 16);
  if (buf.readUInt32LE(cd) !== 0x02014b50) throw new Error('zip: bad central directory');
  const method = buf.readUInt16LE(cd + 10), csize = buf.readUInt32LE(cd + 20), lho = buf.readUInt32LE(cd + 42);
  if (buf.readUInt32LE(lho) !== 0x04034b50) throw new Error('zip: bad local header');
  const start = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28), data = buf.subarray(start, start + csize);
  if (method === 0) return data;
  if (method === 8) return inflateRawSync(data);
  throw new Error(`zip: method ${method}`);
}
function csvLine(l) { const o = []; let c = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"') { if (l[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"') q = true; else if (ch === ',') { o.push(c); c = ''; } else c += ch; } o.push(c); return o; }
export const COT_COLS = {
  fin: { long: 'Lev_Money_Positions_Long_All', short: 'Lev_Money_Positions_Short_All', oL: 'Asset_Mgr_Positions_Long_All', oS: 'Asset_Mgr_Positions_Short_All', other: 'inst', file: (y) => `fut_fin_txt_${y}.zip` },
  dis: { long: 'M_Money_Positions_Long_All', short: 'M_Money_Positions_Short_All', oL: 'Prod_Merc_Positions_Long_All', oS: 'Prod_Merc_Positions_Short_All', other: 'comm', file: (y) => `fut_disagg_txt_${y}.zip` },
};
/** TFF / Disaggregated CSV text → {code: [[date, specLong, specShort, oi, otherNet]]} ascending, for the wanted codes. */
export function parseCot(text, codes, kind = 'fin') {
  const want = new Set(codes), out = {}, C = COT_COLS[kind]; let hdr = null, iD, iC, iOi, iL, iS, iOL, iOS;
  // line by line without splitting the whole text (a disaggregated annual file is ~20 MB)
  for (let at = 0; at < text.length;) {
    let nl = text.indexOf('\n', at); if (nl < 0) nl = text.length;
    const line = text.slice(at, nl).replace(/\r$/, ''); at = nl + 1;
    if (!line) continue;
    if (!hdr) {
      hdr = csvLine(line).map((h) => h.trim()); iD = hdr.indexOf('Report_Date_as_YYYY-MM-DD'); iC = hdr.indexOf('CFTC_Contract_Market_Code'); iOi = hdr.indexOf('Open_Interest_All');
      iL = hdr.indexOf(C.long); iS = hdr.indexOf(C.short); iOL = hdr.indexOf(C.oL); iOS = hdr.indexOf(C.oS);
      if ([iD, iC, iOi, iL, iS, iOL, iOS].some((i) => i < 0)) throw new Error('cot: unexpected header'); continue;
    }
    let hit = false; for (const c of want) if (line.includes(',' + c + ',')) { hit = true; break; } // cheap pre-filter
    if (!hit) continue;
    const r = csvLine(line), code = (r[iC] || '').trim(); if (!want.has(code)) continue;
    (out[code] ||= []).push([r[iD].trim(), +r[iL], +r[iS], +r[iOi], +r[iOL] - +r[iOS]]);
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return out;
}
/** COT reading (BCHubMsCore.cotRead): 152-week z-score, index = round(100·Φ(z)), state by net sign, lean at 90/10. */
export function cotStats(rows, weeks = 152) {
  const st = msCore().cotRead(rows, weeks); if (!st) return null;
  const last = rows[rows.length - 1], prev = rows[rows.length - 2];
  return { ...st, oi: last[3], other_net: last[4], chg: prev ? st.net - (prev[1] - prev[2]) : null };
}
async function cotYear(ctx, year, kind) {
  const buf = Buffer.from(await ctx.get(`https://www.cftc.gov/files/dea/history/${COT_COLS[kind].file(year)}`, { as: 'buffer', timeoutMs: 90_000 }));
  return parseCot(unzipFirst(buf).toString('latin1'), Object.values(COT).filter((c) => c[2] === kind).map((c) => c[0]), kind);
}
async function runCot(ctx) {
  const y = new Date(ctx.now()).getUTCFullYear();
  let n = 0, date = '';
  for (const kind of ['fin', 'dis']) {
    const mk = Object.entries(COT).filter(([, c]) => c[2] === kind);
    const have = await ctx.read(`hub/positioning/cot/${mk[0][0]}.json`, null);
    // the first run (or a file from the old legacy format) loads 3 past years for the 152-week window; later runs the current year only
    const backfill = !have || have.report !== kind || (have.rows || []).length < 150;
    const by = {};
    for (const yr of backfill ? [y - 3, y - 2, y - 1, y] : [y]) {
      let part = {}; try { part = await cotYear(ctx, yr, kind); } catch (e) { if (e.status !== 404) throw e; }
      for (const [code, rows] of Object.entries(part)) (by[code] ||= []).push(...rows);
    }
    for (const [sym, [code, market]] of mk) {
      const old = !backfill ? (await ctx.read(`hub/positioning/cot/${sym}.json`, null))?.rows || [] : [];
      const m = new Map(); for (const r of [...old, ...(by[code] || [])]) if (r.length >= 5) m.set(r[0], r);
      const rows = [...m.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-160);
      const st = cotStats(rows); if (!st) continue;
      await ctx.write(`hub/positioning/cot/${sym}.json`, { u: ctx.now(), sym, code, market, report: kind, other_label: COT_COLS[kind].other, source: `CFTC Commitments of Traders, ${kind === 'fin' ? 'Traders in Financial Futures (leveraged funds)' : 'Disaggregated (managed money)'}, futures only`, ...st, rows });
      n++; date = st.date > date ? st.date : date;
    }
  }
  if (!n) throw new Error('no COT market found');
  return `markets=${n} latest=${date}`;
}

// ================================================================== macro badge (hourly)
/** FRED graph CSV → [[date, value]] (missing "." rows dropped). */
export function parseFredCsv(text) {
  const out = []; for (const l of String(text).split(/\r?\n/).slice(1)) { const [d, v] = l.split(','); if (d && v && v !== '.' && Number.isFinite(+v)) out.push([d, +v]); } return out;
}
// Our documented rules (no LLM). Each votes +1 risk-on / −1 risk-off / 0. The first five are the page's own loadMacro().
export function fredVotes(dgs10, vix) {
  const out = { dgs10: 0, vix: 0, inputs: {} };
  if (dgs10.length > 21) { const last = dgs10[dgs10.length - 1], ago = dgs10[dgs10.length - 21], chg = +(last[1] - ago[1]).toFixed(2); out.dgs10 = chg >= 0.25 ? -1 : chg <= -0.25 ? 1 : 0; out.inputs.dgs10 = { last: last[1], date: last[0], chg20d: chg, rule: '20-day change ≥ +0.25 pt → −1, ≤ −0.25 pt → +1' }; }
  if (vix.length) { const last = vix[vix.length - 1]; out.vix = last[1] <= 15 ? 1 : last[1] >= 22 ? -1 : 0; out.inputs.vix = { last: last[1], date: last[0], rule: '≤ 15 → +1, ≥ 22 → −1' }; }
  return out;
}
async function runMacro(ctx) {
  const S = sig(), now = ctx.now(), since = dayKey(now - 120 * 86_400_000);
  const code = async (coin) => { try { return S.regimeCode(await hlCandles(ctx.get, coin, '1d', 300, 86400, now)); } catch { return null; } };
  const spx = await code('xyz:SP500'), btc = await code('BTC'), gold = await code('xyz:GOLD'), eur = await code('xyz:EUR');
  const f = await fearGreed(ctx).catch(() => null);
  const fred = async (id) => { try { return parseFredCsv(await ctx.get(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${since}`, { as: 'text', timeoutMs: 30_000 })); } catch { return []; } };
  const fv = fredVotes(await fred('DGS10'), await fred('VIXCLS'));
  const v = (c, sign) => (c === 1 ? sign : c === -1 ? -sign : 0);
  const votes = { spx: v(spx, 1), btc: v(btc, 1), gold: v(gold, -1), usd: v(eur, 1), fng: f ? (f.value >= 55 ? 1 : f.value <= 45 ? -1 : 0) : 0, dgs10: fv.dgs10, vix: fv.vix };
  const got = [spx, btc, gold, eur].filter((x) => x != null).length + (f ? 1 : 0) + Object.keys(fv.inputs).length;
  if (got < 3) throw new Error('too few macro inputs');
  const r = S.macroRegime(Object.values(votes));
  await ctx.write('hub/macro/state.json', { u: now, state: r.state, confidence: Math.round(r.confidence * 100) / 100, votes, inputs: { regimes: { spx, btc, gold, eurusd: eur }, fng: f || null, ...fv.inputs }, rules: 'regimes: BCChartCore.mtfTrend on Hyperliquid daily candles (S&P 500, BTC, gold inverted, EURUSD = weaker USD); F&G ≥ 55 → +1, ≤ 45 → −1; FRED DGS10 + VIXCLS rules above; state = BCHubSigCore.macroRegime' });
  return `${r.state} ${Math.round(r.confidence * 100)}% inputs=${got}`;
}

// ================================================================== VN + US stock boards (D1/W1, every listed code)
// Same engine and row shape as the spot board (spotEntry). Bars come from the /api/market relay (VNDirect for VN,
// Yahoo for US). Universe: EVERY catalog stock — VN = all HOSE/HNX/UPCOM codes (~1 550), US = the whole US list (market
// cap ≥ 1 B + curated ETFs, ~2 700). To keep the API light the work is batched over the day: each run (every 15 min)
// streams the next chunk symbol by symbol (fetch → compute → drop the bars and the relay's cached copy), merges the rows
// into the published file and writes it, so the file grows/refreshes incrementally and memory stays flat. A row is
// refreshed once per day inside the post-close window (VN 08:30–16:30 UTC = 15:30–23:30 ICT, US 21:15–05:00 UTC);
// missing rows are filled at any time. Codes with < 60 daily bars or no trade for 10 days are parked for a day ("skip").
// Rows are ordered by 20-day average traded value (lq).
export const STOCKS = {
  vn: { pre: 'VN:', chunk: 200, gap: 200, win: [8.5, 16.5] },
  us: { pre: 'US:', chunk: 300, gap: 300, win: [21.25, 5] },
};
const weekOf = (t) => Math.floor((t - 345600) / 604800) * 604800 + 345600; // Monday 00:00 UTC, like BCChartData.bucketStart
export function weekly(d1) { const out = []; for (const b of d1) { const t = weekOf(b.time), l = out[out.length - 1]; if (l && l.time === t) { l.high = Math.max(l.high, b.high); l.low = Math.min(l.low, b.low); l.close = b.close; l.volume += b.volume; } else out.push({ ...b, time: t }); } return out; }
export function liquidity(d1, n = 20) { const w = d1.slice(-n); return w.length ? w.reduce((a, b) => a + b.close * b.volume, 0) / w.length : 0; }
export const inWindow = (ms, [a, b]) => { const h = (ms % 86_400_000) / 3_600_000; return a <= b ? h >= a && h < b : h >= a || h < b; };
const sig5 = (v) => (Number.isFinite(v) ? +v.toPrecision(5) : v);
/** Which codes this run should (re)compute: missing first, then rows older than 20 h when inside the window. */
export function stockQueue(codes, file, nowMs, cfg) {
  const rows = (file && file.rows) || {}, skip = (file && file.skip) || {}, old = nowMs - 20 * 3_600_000, inWin = inWindow(nowMs, cfg.win);
  // rows from the old format or an older engine count as missing (recomputed first, any time of day)
  const missing = codes.filter((c) => (!rows[c] || rows[c].lq == null || rows[c].engine !== ENGINE) && !(skip[c] > old));
  missing.sort((a, b) => ((rows[b] && rows[b].lq) || 0) - ((rows[a] && rows[a].lq) || 0)); // most liquid (top of the board) first
  const stale = inWin ? codes.filter((c) => rows[c] && !(rows[c].at > old)).sort((a, b) => (rows[a].at || 0) - (rows[b].at || 0)) : [];
  return [...missing, ...stale].slice(0, cfg.chunk);
}
async function runStocks(ctx, kind) {
  if (!ctx.market) throw new Error('market relay not available');
  const S = sig(), cfg = STOCKS[kind], file = `hub/signals/${kind}.json`;
  const cat = ctx.market.cat.rows.filter((r) => r[0].startsWith(cfg.pre) && r[3] === 'stock' && (kind === 'us' || /^(HOSE|HNX|UPCOM)$/.test(r[2])));
  const names = new Map(cat.map((r) => [r[0].slice(cfg.pre.length), r[1]]));
  const prev = await ctx.read(file, null);
  const rows = {}, skip = {};
  for (const [c, r] of Object.entries((prev && prev.rows) || {})) if (names.has(c)) rows[c] = r;       // delisted codes drop out
  for (const [c, t] of Object.entries((prev && prev.skip) || {})) if (names.has(c) && t > ctx.now() - 86_400_000) skip[c] = t;
  const queue = stockQueue([...names.keys()], { rows, skip }, ctx.now(), cfg);
  if (!queue.length) return `idle rows=${Object.keys(rows).length}/${names.size}`;
  let done = 0, fails = 0, peak = process.memoryUsage().rss;
  for (const sym of queue) {
    const id = cfg.pre + sym;
    try {
      const j = await ctx.market.bars(id, '1d', { limit: 1000 });
      if (ctx.market.mem) for (const k of [...ctx.market.mem.keys()]) if (k.startsWith(`b|${id}|`)) ctx.market.mem.delete(k);
      const d1 = j.bars.map((b) => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v }));
      if (d1.length < 60 || ctx.now() / 1000 - d1[d1.length - 1].time > 10 * 86400) { skip[sym] = ctx.now(); delete rows[sym]; continue; }
      const st = spotEntry(d1.slice(-400), weekly(d1).slice(-200), S);
      st.sp = { 7: st.sp[7].map(sig5), 30: st.sp[30].map(sig5), 365: st.sp[365].map(sig5) };
      rows[sym] = { ...st, nm: names.get(sym), lq: Math.round(liquidity(d1)), at: ctx.now() }; done++;
    } catch { fails++; }
    peak = Math.max(peak, process.memoryUsage().rss);
    await sleep(cfg.gap);
  }
  const order = Object.keys(rows).sort((a, b) => (rows[b].lq || 0) - (rows[a].lq || 0));
  if (!order.length) throw new Error(`no ${kind} rows yet (fails ${fails})`);
  await ctx.write(file, { u: ctx.now(), engine: ENGINE, total: names.size, order, rows, skip });
  return `rows=${order.length}/${names.size} batch=${done}/${queue.length} skip=${Object.keys(skip).length} fails=${fails} rss_peak=${Math.round(peak / 1048576)}MB`;
}

// ================================================================== GEX for the US ETFs (SPY, QQQ, GLD, SLV, USO)
// Free delayed chains: Yahoo Finance options (cookie + crumb, like the browser), open interest + prices per contract,
// expiries within 45 days. Yahoo's impliedVolatility is NOT used: without live quotes it holds placeholders (3.125 %, 0.001 %)
// — server/lib/option-iv.mjs solves our own from the bid/ask or the last trades. Contracts become Deribit-style names for
// the same gexModel core, with the real expiry (16:00 New York) as exp and the 100-share multiplier in oi. CBOE's delayed-quotes CDN answers the
// VPS with a Cloudflare 403, so it is not used.
export const ETF_GEX = ['SPY', 'QQQ', 'GLD', 'SLV', 'USO'];
const YQ = 'https://query2.finance.yahoo.com', Y_UA = 'Mozilla/5.0 (compatible; chart-relay/1.0)';
const MON3 = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const nyFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' });
/** 16:00 New York on the UTC calendar day of expiryMidnightMs. */
export function nyClose(ms) { const off = 12 - Number(nyFmt.format(new Date(ms + 12 * 3_600_000))); return ms + (16 + off) * 3_600_000; }
/** Yahoo contracts of one side → {name, k, call, oi, volume, bid, ask, last, lastAt} (its IV field is ignored on purpose). */
export function yahooContracts(sym, contracts, call) {
  const out = [];
  for (const c of contracts || []) {
    const k = +c.strike, e = +c.expiration * 1000; if (!(k > 0) || !e) continue;
    const d = new Date(e), ks = String(k).replace('.', 'd');
    out.push({ name: `${sym}-${d.getUTCDate()}${MON3[d.getUTCMonth()]}${String(d.getUTCFullYear()).slice(2)}-${ks}-${call ? 'C' : 'P'}`, k, call: !!call, oi: +c.openInterest || 0, volume: +c.volume || 0, bid: +c.bid || 0, ask: +c.ask || 0, last: +c.lastPrice || 0, lastAt: (+c.lastTradeDate || 0) * 1000 });
  }
  return out;
}
const yauth = { cookie: '', crumb: '', at: 0 };
async function yahooAuth(ctx, force) {
  if (!force && yauth.crumb && ctx.now() - yauth.at < 6 * 3_600_000) return yauth;
  const r = await ctx.fetch('https://fc.yahoo.com/', { headers: { 'user-agent': Y_UA }, redirect: 'manual', signal: AbortSignal.timeout(15_000) }).catch(() => null);
  const cookie = r && r.headers.getSetCookie ? r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') : '';
  const crumb = String(await ctx.get(`${YQ}/v1/test/getcrumb`, { as: 'text', ua: Y_UA, headers: { cookie }, retries: 1 })).trim();
  if (!crumb || crumb.length > 40 || /[<{]/.test(crumb)) throw new Error('yahoo: no crumb');
  Object.assign(yauth, { cookie, crumb, at: ctx.now() });
  return yauth;
}
async function yahooChain(ctx, sym, maxDays = 45) {
  let a = await yahooAuth(ctx);
  const q = (extra) => ctx.get(`${YQ}/v7/finance/options/${sym}?crumb=${encodeURIComponent(a.crumb)}${extra}`, { ua: Y_UA, headers: { cookie: a.cookie }, retries: 1, timeoutMs: 20_000 });
  let j; try { j = await q(''); } catch (e) { if (e.status !== 401) throw e; a = await yahooAuth(ctx, true); j = await q(''); }
  const res = j.optionChain && j.optionChain.result && j.optionChain.result[0]; if (!res) throw new Error(`yahoo: no chain for ${sym}`);
  const spot = +(res.quote && (res.quote.regularMarketPrice || res.quote.postMarketPrice)) || null, time = res.quote && +res.quote.regularMarketTime ? res.quote.regularMarketTime * 1000 : null;
  const cut = ctx.now() / 1000 + maxDays * 86400, expiries = [];
  const add = (o) => { if (o) expiries.push({ exp: nyClose(+o.expirationDate * 1000), contracts: [...yahooContracts(sym, o.calls, true), ...yahooContracts(sym, o.puts, false)] }); };
  add(res.options && res.options[0]);
  for (const d of (res.expirationDates || []).slice(1).filter((d) => d <= cut).slice(0, 14)) {
    await sleep(300);
    try { const x = await q(`&date=${d}`); add(x.optionChain.result[0].options[0]); } catch { /* one expiry missing: keep the rest */ }
  }
  let bars = [];
  try { const c = (await ctx.get(`${YQ}/v8/finance/chart/${sym}?interval=5m&range=5d`, { ua: Y_UA, headers: { cookie: a.cookie }, retries: 1, timeoutMs: 20_000 })).chart.result[0], q5 = c.indicators.quote[0].close; bars = c.timestamp.map((t, i) => [t, q5[i]]); } catch { /* live quotes still work */ }
  return { expiries, spot, time, bars, live: !!res.quote && res.quote.marketState === 'REGULAR' };
}
/** The listed 30-day volatility index of the same market: an independent check of our own ATM IV (free, Yahoo). */
export const IV_INDEX = { SPY: '^VIX', QQQ: '^VXN', GLD: '^GVZ', SLV: '^VXSLV', USO: '^OVX' };
async function ivIndex(ctx, sym) {
  try { const v = +(await ctx.get(`${YQ}/v8/finance/chart/${encodeURIComponent(IV_INDEX[sym])}?interval=1d&range=5d`, { ua: Y_UA, retries: 1, timeoutMs: 15_000 })).chart.result[0].meta.regularMarketPrice; return v > 0 ? v / 100 : null; } catch { return null; }
}
/** ATM IV of the expiry closest to 30 days (the convention of VIX/GVZ); expiries under 3 days are skipped when others exist. */
export function atm30(atm, nowMs) {
  const e = Object.entries(atm).map(([x, v]) => [(+x - nowMs) / 86_400_000, v]).filter(([d, v]) => d > 0 && v > 0), far = e.filter(([d]) => d >= 3), list = far.length ? far : e;
  return list.length ? list.reduce((a, b) => (Math.abs(b[0] - 30) < Math.abs(a[0] - 30) ? b : a))[1] : null;
}
/**
 * Yahoo chain → the model input kept in memory, or a thrown reason: the caller then keeps the previous good chain, so a bad
 * answer (half a chain, open interest missing, volatility far from the listed index) never reaches the page.
 */
export function buildEtfChain(sym, y, { divisor = null, index = null, prev = null, nowMs }) {
  const at = y.time || nowMs, r = chainRows(y.expiries, { S: y.spot, at, bars: y.bars, live: y.live });
  const nCall = r.rows.filter((x) => x.name.endsWith('-C')).length, nPut = r.rows.length - nCall, oi = r.rows.reduce((s, x) => s + x.oi, 0), atm = atm30(r.atm, nowMs);
  if (nCall < 10 || nPut < 10) throw new Error(`thin chain (${nCall} calls, ${nPut} puts)`);
  if (!(atm > 0) || (index && (atm < index * 0.5 || atm > index * 1.5))) throw new Error(`ATM IV ${atm ? (atm * 100).toFixed(1) : '-'}% vs index ${index ? (index * 100).toFixed(1) : '-'}%`);
  if (prev && prev.oi > 0 && oi < prev.oi * 0.4 && nowMs - prev.built < 36 * 3_600_000) throw new Error('open interest missing');
  return { rows: r.rows, atm, atms: r.atm, oi, nCall, nPut, built: nowMs, index, live: y.live, iv_src: r.quoted > r.traded ? 'quotes' : 'trades', spot_close: y.spot, divisor, asof_ms: y.time || null, asof: y.time ? new Date(y.time).toISOString().slice(0, 16).replace('T', ' ') + 'Z' : null };
}
// Live re-pricing (HUB-signal-structure-62): the chain (OI, IV) refreshes every 10 min, but spot follows the Hyperliquid
// HIP-3 perp of the same market every minute: spot = perp mid ÷ divisor, divisor = perp price at the ETF's last regular
// trade ÷ that trade price. Touch horizon: 1 day for the index ETFs (daily expiries), 1 week for the commodity ETFs.
export const ETF_PROXY = { SPY: 'xyz:SP500', QQQ: 'xyz:XYZ100', GLD: 'xyz:GOLD', SLV: 'xyz:SILVER', USO: 'xyz:CL' };
export const ETF_HORIZON_H = { SPY: 24, QQQ: 24, GLD: 168, SLV: 168, USO: 168 };
const etfChains = {}; // sym → {rows (model input, OI in shares), spot_close, asof, divisor}; ≈ 5 × 5k small rows
async function hlPriceAt(ctx, coin, ms) {
  const k = await ctx.get(HL, { body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval: '1m', startTime: ms - 5 * 60_000, endTime: ms } }), timeoutMs: 15_000 });
  const c = Array.isArray(k) ? k.filter((x) => x.t < ms).pop() : null; return c ? +c.c : null;
}
async function hlMids(ctx) { return ctx.get(HL, { body: JSON.stringify({ type: 'allMids', dex: 'xyz' }), timeoutMs: 15_000, retries: 1 }); }
/** Snapshot of one ETF at live spot (null when the chain or the price is missing). */
export function etfSnapshot(K, sym, chain, mid, nowMs) {
  if (!chain || !chain.rows.length) return null;
  const spot = mid > 0 && chain.divisor > 0 ? mid / chain.divisor : chain.spot_close;
  const snap = K.gexModel(chain.rows, { now: nowMs, spot, horizonH: ETF_HORIZON_H[sym], atmIv: chain.atm, yearDays: 252 }); // 1σ of one US trading day
  if (!snap) return null;
  snap.levels.forEach((l) => { l.call_oi = Math.round(l.call_oi / 100); l.put_oi = Math.round(l.put_oi / 100); }); // table OI in contracts
  return Object.assign(snap, { sym, chain_v: CHAIN_V, source: 'Yahoo Finance options (delayed)', asof: chain.asof, asof_ms: chain.asof_ms ?? null, market: chain.live ? 'open' : 'closed', iv_src: chain.iv_src || null, iv_index: chain.index ? { sym: IV_INDEX[sym].slice(1), value: chain.index } : null, n_call: chain.nCall ?? null, n_put: chain.nPut ?? null, chain_at: chain.built ?? null, spot_close: chain.spot_close, spot_src: mid > 0 && chain.divisor > 0 ? 'live-proxy' : 'close', flow_sym: ETF_PROXY[sym], flow_divisor: chain.divisor, live_ts: nowMs });
}
// chain_v 3 = own IV (2026-12-24). History rows and alert states from older chains (junk IV) are not comparable: the 7th
// column marks the good ones and readers skip the rest for ETFs.
export const CHAIN_V = 3;
/** hub/gex/<sym>/exp.json: one compact snapshot per expiry (GEX levels, profile, flip, max pain), loaded when a user picks one. */
export function expirySnaps(K, rows, base, { now, spot, atms = {}, yearDays, scale = 1 }) {
  const out = {};
  for (const e of base.expiries || []) {
    const hz = Math.min(base.horizon_h, Math.max(1, (e.exp - now) / 3_600_000)), s = K.gexModel(rows.filter((r) => K.expOf(r) === e.exp), { now, spot, horizonH: hz, atmIv: atms[e.exp], yearDays }); if (!s) continue;
    s.levels.forEach((l) => { l.call_oi = Math.round(l.call_oi / scale); l.put_oi = Math.round(l.put_oi / scale); });
    s.profile = s.profile.filter((p) => Math.abs(p.strike / spot - 1) <= 0.25 && p.gex).map((p) => ({ strike: p.strike, gex: Math.round(p.gex) })); delete s.expiries; out[e.label] = s;
  }
  return { ts: now, spot, expiries: out };
}
async function writeEtf(ctx, sym, snap) {
  await withFlow(ctx, snap, sym, snap.flow_divisor || 1);
  const dir = `hub/gex/${sym.toLowerCase()}`;
  await ctx.write(`${dir}/today.json`, snap);
  const dk = `${dir}/${dayKey(snap.ts)}.json`, hist = await ctx.read(dk, []), last = hist[hist.length - 1];
  if (!last || snap.ts - last[0] >= 170_000) { hist.push([...gexHistRow(snap), CHAIN_V]); await ctx.write(dk, hist); }
  const ch = etfChains[sym]; if (ch) await ctx.write(`${dir}/exp.json`, expirySnaps(msCore(), ch.rows, snap, { now: snap.ts, spot: snap.spot, atms: ch.atms, yearDays: 252, scale: 100 }));
}
async function runEtfGex(ctx) {
  const K = msCore(), out = [];
  let mids = {}; try { mids = await hlMids(ctx); } catch { /* close price */ }
  for (const sym of ETF_GEX) {
    try {
      const y = await yahooChain(ctx, sym), { spot, time } = y;
      let divisor = null;
      if (spot > 0 && time) { const px = ctx.now() - time < 5 * 60_000 ? +mids[ETF_PROXY[sym]] : await hlPriceAt(ctx, ETF_PROXY[sym], time).catch(() => null); if (px > 0) divisor = px / spot; }
      if (!divisor && etfChains[sym]) divisor = etfChains[sym].divisor;
      etfChains[sym] = buildEtfChain(sym, y, { divisor, index: await ivIndex(ctx, sym), prev: etfChains[sym], nowMs: ctx.now() });
      const snap = etfSnapshot(K, sym, etfChains[sym], +mids[ETF_PROXY[sym]], ctx.now());
      if (!snap) { out.push(`${sym}:empty`); continue; }
      await writeEtf(ctx, sym, snap);
      out.push(`${sym}:${etfChains[sym].rows.length}`);
    } catch (e) { out.push(`${sym}:${e.message}`); }
  }
  for (const b of ETF_GEX) await ctx.store.prune(`hub/gex/${b.toLowerCase()}`, 30, ctx.now());
  if (!out.some((x) => /:\d+$/.test(x))) throw new Error(out.join(' '));
  return out.join(' ');
}
async function runEtfLive(ctx) {
  const K = msCore(), have = ETF_GEX.filter((s) => etfChains[s]); if (!have.length) return 'no chain yet';
  const mids = await hlMids(ctx), out = [];
  for (const sym of have) { const snap = etfSnapshot(K, sym, etfChains[sym], +mids[ETF_PROXY[sym]], ctx.now()); if (snap) { await writeEtf(ctx, sym, snap); out.push(`${sym}:${snap.spot.toFixed(2)}`); } }
  return out.join(' ');
}

/** Scheduler entries for server/lib/hub-runtime.mjs. */
export function jobs() {
  return [
    { key: 'hub_positioning', everyMs: 60_000, timeoutMs: 50_000, file: 'hub/positioning/grid.json', run: runPositioning },
    { key: 'hub_gex', everyMs: 120_000, timeoutMs: 110_000, file: 'hub/gex/btc/today.json', run: runGex },
    { key: 'hub_signals', everyMs: 15 * 60_000, alignMs: 15 * 60_000, offsetMs: 20_000, timeoutMs: 9 * 60_000, file: 'hub/signals/bundle.json', run: runSignals },
    { key: 'hub_macro', everyMs: 60 * 60_000, timeoutMs: 3 * 60_000, file: 'hub/macro/state.json', run: runMacro },
    { key: 'hub_cot', everyMs: 12 * 3_600_000, timeoutMs: 10 * 60_000, file: 'hub/positioning/cot/BTC.json', run: runCot },
    { key: 'hub_signals_spot', everyMs: 60 * 60_000, timeoutMs: 15 * 60_000, file: 'hub/signals/spot.json', run: runSpot },
    { key: 'hub_gex_etf', everyMs: 10 * 60_000, timeoutMs: 8 * 60_000, run: runEtfGex }, // no file gate: the live job needs the chains in memory after a restart
    { key: 'hub_gex_etf_live', everyMs: 60_000, timeoutMs: 50_000, run: runEtfLive },
    // every listed VN / US stock, batched: one chunk every 15 min (see STOCKS)
    { key: 'hub_signals_vn', everyMs: 15 * 60_000, timeoutMs: 10 * 60_000, file: 'hub/signals/vn.json', run: (ctx) => runStocks(ctx, 'vn') },
    { key: 'hub_signals_us', everyMs: 15 * 60_000, timeoutMs: 12 * 60_000, file: 'hub/signals/us.json', run: (ctx) => runStocks(ctx, 'us') },
  ];
}

export function create({ env = {} } = {}) {
  const has = (k) => Boolean(env[k]);
  return {
    meta,
    status: () => ({ enabled: env.HUB_DATA !== 'off', tradfiOptions: has('OPTIONS_FEED_PROVIDER') && has('OPTIONS_FEED_API_KEY'), oanda: has('OANDA_API_TOKEN') }),
    async gexTradfi(sym) { throw new NotConfigured(`TradFi option chain for ${sym}`); },
  };
}
