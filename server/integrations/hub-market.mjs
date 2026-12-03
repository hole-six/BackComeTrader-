// Chart hub "Signal" + "Market Structure" tabs: server data jobs (static JSON under the data root, served at /data/hub/).
// OWNER: hub module signal-structure. Contract: src/api/hub.md "Signal + Market Structure". Ledger + sources:
// docs/research/rea/turtle-hub/signal-structure/LEDGER.md + DATA.md. Runtime: server/lib/hub-runtime.mjs (scheduler, atomic
// writes, retries). Every number is computed by OUR engines (the page's own UMD core, loaded with loadCore) from public
// keyless inputs; a job that cannot get its inputs throws and the last good file stays in place.
//
//   job               every   file(s)                                         source
//   hub_signals       15 min  hub/signals/bundle.json                         Hyperliquid candles (1h ×1500, 1d ×400), BCHubSigCore.engine
//   hub_signals_spot  60 min  hub/signals/spot.json                           Binance spot top-324 USDT pairs, D1/W1 klines, same engine (look 20)
//   hub_gex            2 min  hub/gex/<sym>/today.json + <YYYY-MM-DD>.json    Deribit public option book summaries (BTC, ETH, SOL), BCHubSigCore.gexSnapshot
//   hub_positioning   60 s    hub/positioning/grid.json                       Binance/Bybit ratios, Binance/Bybit/OKX/Hyperliquid funding, alternative.me F&G
//   hub_cot           12 h    hub/positioning/cot/<SYM>.json                  CFTC legacy futures-only annual file (www.cftc.gov, needs a User-Agent)
//   hub_macro         60 min  hub/macro/state.json                            Hyperliquid daily regimes (same 4 as the page) + F&G + FRED DGS10, VIXCLS (keyless CSV)
// Not built (no keyless source): TradFi option chains for SPY/QQQ/GLD/SLV/USO (paid feed), OANDA retail book (key), VN30F1M
// and VN/US stock boards (licensed EOD). The trade/liquidation collector lives in hub-collector.mjs.
import { inflateRawSync } from 'node:zlib';
import { loadCore } from '../lib/hub-runtime.mjs';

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
export const COT = {
  BTC: ['133741', 'BITCOIN - CME'], ETH: ['146021', 'ETHER CASH SETTLED - CME'], SOL: ['177741', 'SOL - CME'],
  GOLD: ['088691', 'GOLD - COMEX'], SILVER: ['084691', 'SILVER - COMEX'], WTI: ['067651', 'WTI-PHYSICAL - NYMEX'],
  SP500: ['13874A', 'E-MINI S&P 500 - CME'], US100: ['209742', 'NASDAQ MINI - CME'], JP225: ['240743', 'NIKKEI STOCK AVERAGE YEN DENOM - CME'],
};
const OKX_CT = { BTC: 0.01, ETH: 0.1, SOL: 1, HYPE: 0.1 };
const HL = 'https://api.hyperliquid.xyz/info', FAPI = 'https://fapi.binance.com', SPOT = 'https://api.binance.com/api/v3', DERIBIT = 'https://www.deribit.com/api/v2/public';

// File shapes (same field names the browser already uses, so the client can switch source without code changes)
export const SHAPES = {
  'signals/bundle.json': '{u: updatedMs, engine: "bct-sar-v1", coins: {<slug>: {g:[{t, s:1|0, p, x}], n, ne, nt, ns, nb, rh, rf, rd, c:{k, rule}, p, prevClose, sp:{7:[], 30:[], 365:[]}}}}',
  'signals/spot.json': '{u, engine, rows: {<BASE>: {g (last 6), n, ne, nt, ns, nb, rd, rw, p, sp}}, order: [BASE by 24h quote volume]}',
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
const num = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : +v);
const avg = (a) => { const v = a.filter((x) => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const sleep = (ms) => new Promise((r) => { const t = setTimeout(r, ms); t.unref?.(); });
const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);

// ================================================================== signals
const agg = (bars, sec) => { const out = []; for (const b of bars) { const t = Math.floor(b.time / sec) * sec, l = out[out.length - 1]; if (l && l.time === t) { l.high = Math.max(l.high, b.high); l.low = Math.min(l.low, b.low); l.close = b.close; l.volume += b.volume; } else out.push({ ...b, time: t }); } return out; };
const hlBar = (c) => ({ time: c.t / 1000, open: +c.o, high: +c.h, low: +c.l, close: +c.c, volume: +c.v });

/** One board entry, computed exactly like loadAsset() in hub-signal.js. Bars: [{time (s), open, high, low, close, volume}]. */
export function signalEntry(bars1h, bars1d, S = sig()) {
  const st = S.engine(bars1h.slice(0, -1));
  st.rh = S.regimeCode(bars1h); st.rf = S.regimeCode(agg(bars1h, 14400)); st.rd = S.regimeCode(bars1d);
  st.c = S.confluence([st.rh, st.rf, st.rd]); st.p = bars1h.length ? bars1h[bars1h.length - 1].close : null;
  const dc = bars1d.map((b) => b.close); st.sp = { 7: dc.slice(-7), 30: dc.slice(-30), 365: S.downsample(dc.slice(-365), 52) };
  st.prevClose = bars1d.length > 1 ? bars1d[bars1d.length - 2].close : null;
  return st;
}
/** Spot row (D1/W1), exactly like loadSpotRow() in hub-signal.js; g trimmed to the last 6 signals (the board reads the tail). */
export function spotEntry(d1, w1, S = sig()) {
  const st = S.engine(d1.slice(0, -1), { look: 20 }); st.rd = S.regimeCode(d1); st.rw = S.regimeCode(w1); st.p = d1.length ? d1[d1.length - 1].close : null;
  const dc = d1.map((b) => b.close); st.sp = { 7: dc.slice(-7), 30: dc.slice(-30), 365: S.downsample(dc.slice(-365), 52) };
  st.g = st.g.slice(-6);
  return st;
}
// Same windows as BCChartData's hyperliquid provider: [now − limit·tf, now].
async function hlCandles(get, coin, iv, limit, tfSec, now) {
  const rows = await get(HL, { body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval: iv, startTime: Math.max(0, now - limit * tfSec * 1000), endTime: now } }), timeoutMs: 20_000 });
  if (!Array.isArray(rows) || !rows.length) throw new Error(`no ${iv} candles for ${coin}`);
  return rows.map(hlBar);
}
const binanceKlines = async (get, sym, iv, limit) => (await get(`${SPOT}/klines?symbol=${sym}&interval=${iv}&limit=${limit}`, { timeoutMs: 15_000 })).map((k) => ({ time: k[0] / 1000, open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] }));
// same filter as loadSpotBoard() in hub-signal.js
export function spotUniverse(tickers, n = 324) {
  return tickers.filter((t) => /USDT$/.test(t.symbol) && !/(UP|DOWN|BULL|BEAR)USDT$/.test(t.symbol) && !/^(USDC|FDUSD|TUSD|USDP|DAI|EUR|AEUR|BUSD|USD1|XUSD)USDT$/.test(t.symbol) && +t.lastPrice > 0)
    .sort((a, b) => +b.quoteVolume - +a.quoteVolume).slice(0, n).map((t) => t.symbol.replace(/USDT$/, ''));
}

async function runSignals(ctx) {
  const S = sig(), coins = {}, errs = [];
  for (const [slug, coin] of PERPS) {
    try {
      const now = ctx.now();
      const b1h = await hlCandles(ctx.get, coin, '1h', 1500, 3600, now);
      const b1d = await hlCandles(ctx.get, coin, '1d', 400, 86400, now);
      coins[slug] = signalEntry(b1h, b1d, S);
    } catch (e) { errs.push(`${slug}: ${e.message}`); }
    await sleep(800); // Hyperliquid info weight: stay far below 1200/min
  }
  // VN30F1M (front-month VN30 futures): VNDirect bars through the /api/market relay; the page has no public source for
  // it, so the row also carries its last 500 hourly candles for the asset page chart
  if (ctx.market) {
    try {
      const nowS = Math.floor(ctx.now() / 1000), map = (b) => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v });
      const h = (await ctx.market.vnBars('VN30F1M', '1h', nowS - 430 * 86400, nowS + 3600)).map(map).slice(-1500);
      const d = (await ctx.market.vnBars('VN30F1M', '1d', nowS - 600 * 86400, nowS + 86400)).map(map).slice(-400);
      if (h.length < 100 || d.length < 30) throw new Error(`only ${h.length} 1h / ${d.length} 1d bars`);
      coins.vn30f1m = { ...signalEntry(h, d, S), bars: h.slice(-500).map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume]) };
    } catch (e) { errs.push(`vn30f1m: ${e.message}`); }
  }
  if (!Object.keys(coins).length) throw new Error(`no coin computed (${errs.join('; ')})`);
  const prev = await ctx.read('hub/signals/bundle.json', null);
  for (const [slug] of [...PERPS, ['vn30f1m']]) if (!coins[slug] && prev?.coins?.[slug]) coins[slug] = { ...prev.coins[slug], stale: true }; // keep last good row
  await ctx.write('hub/signals/bundle.json', { u: ctx.now(), engine: 'bct-sar-v1', coins });
  return `coins=${Object.keys(coins).length}${errs.length ? ' errors=' + errs.join('; ') : ''}`;
}

async function runSpot(ctx) {
  const S = sig();
  const tk = await ctx.get(`${SPOT}/ticker/24hr?type=MINI`, { timeoutMs: 30_000 });
  const order = spotUniverse(tk), rows = {}; let fails = 0;
  for (const base of order) {
    try { const [d1, w1] = [await binanceKlines(ctx.get, base + 'USDT', '1d', 400), await binanceKlines(ctx.get, base + 'USDT', '1w', 200)]; rows[base] = spotEntry(d1, w1, S); } catch { fails++; }
    await sleep(250);
  }
  if (Object.keys(rows).length < order.length / 2) throw new Error(`only ${Object.keys(rows).length}/${order.length} spot rows`);
  await ctx.write('hub/signals/spot.json', { u: ctx.now(), engine: 'bct-sar-v1', order: order.filter((b) => rows[b]), rows });
  return `rows=${Object.keys(rows).length} fails=${fails}`;
}

// ================================================================== GEX (Deribit, BTC/ETH/SOL)
/** Deribit summaries → gexSnapshot input rows, like BCHubMarket.options() (SOL options are USDC-settled: SOL_USDC-…). */
export function optionRows(base, summaries, instruments) {
  const size = {}; (instruments || []).forEach((i) => { size[i.instrument_name] = i.contract_size; });
  return (summaries || []).filter((r) => r.instrument_name.indexOf(base + '-') === 0 || r.instrument_name.indexOf(base + '_USDC-') === 0)
    .map((r) => ({ name: r.instrument_name, oi: +r.open_interest || 0, iv: +r.mark_iv || 0, size: size[r.instrument_name] || 1, under: +r.underlying_price || 0 }));
}
/** History row, exactly like recordHistory() in hub-structure.js. */
export function gexHistRow(s) {
  return [s.ts, +s.spot.toFixed(2), s.gamma_flip ? +s.gamma_flip.toFixed(2) : null, s.max_pain, Math.round(s.net_gex), s.levels.map((l) => [l.strike, Math.round(l.gex)])];
}
const instCache = { at: 0, rows: null };
let gexPrunedAt = 0;
async function runGex(ctx) {
  const S = sig(), out = [];
  for (const base of GEX_SYMS) {
    const cur = base === 'SOL' ? 'USDC' : base;
    const sum = await ctx.get(`${DERIBIT}/get_book_summary_by_currency?currency=${cur}&kind=option`, { timeoutMs: 25_000 });
    const idx = await ctx.get(`${DERIBIT}/get_index_price?index_name=${base.toLowerCase()}_usd${cur === 'USDC' ? 'c' : ''}`).catch(() => null);
    let inst = null;
    if (cur === 'USDC') {
      if (!instCache.rows || ctx.now() - instCache.at > 3_600_000) { const j = await ctx.get(`${DERIBIT}/get_instruments?currency=USDC&kind=option`, { timeoutMs: 25_000 }); instCache.rows = j.result || []; instCache.at = ctx.now(); }
      inst = instCache.rows;
    }
    const rows = optionRows(base, sum.result, inst);
    const spot = (idx && idx.result && +idx.result.index_price) || (rows.find((r) => r.under) || {}).under || null;
    const now = ctx.now(), snap = S.gexSnapshot(rows, spot, now);
    if (!snap) { out.push(`${base}:empty`); continue; }
    const dir = `hub/gex/${base.toLowerCase()}`;
    await ctx.write(`${dir}/today.json`, snap);
    const dk = `${dir}/${dayKey(now)}.json`, hist = await ctx.read(dk, []), last = hist[hist.length - 1];
    if (!last || snap.ts - last[0] >= 170_000) { hist.push(gexHistRow(snap)); await ctx.write(dk, hist); }
    out.push(`${base}:${rows.length}`);
  }
  if (ctx.now() - gexPrunedAt > 6 * 3_600_000) { gexPrunedAt = ctx.now(); for (const b of GEX_SYMS) await ctx.store.prune(`hub/gex/${b.toLowerCase()}`, 30, ctx.now()); }
  if (out.every((x) => x.endsWith(':empty'))) throw new Error('no option snapshot');
  return out.join(' ');
}

// ================================================================== positioning grid (60 s) — mirrors BCHubMarket.positioning()
export async function positioningRow(get, base, hlCoin, ctxs, fng) {
  const sym = base + 'USDT', o = { retailBy: {}, fundingBy: {}, whaleBy: {} }, tradfi = /^xyz:/.test(hlCoin || '');
  const q = (u) => get(u, { timeoutMs: 10_000, retries: 1 });
  const jobs = [];
  if (!tradfi) jobs.push(
    q(`${FAPI}/futures/data/globalLongShortAccountRatio?symbol=${sym}&period=1h&limit=1`).then((j) => { o.retailBy.binance = num(j[0] && j[0].longShortRatio); }),
    q(`https://api.bybit.com/v5/market/account-ratio?category=linear&symbol=${sym}&period=1h&limit=1`).then((j) => { const r = j.result && j.result.list && j.result.list[0]; if (r && +r.sellRatio) o.retailBy.bybit = +r.buyRatio / +r.sellRatio; }),
    q(`${FAPI}/futures/data/topLongShortPositionRatio?symbol=${sym}&period=1h&limit=1`).then((j) => { o.whaleBy.binance = num(j[0] && j[0].longShortRatio); }),
    q(`${FAPI}/fapi/v1/premiumIndex?symbol=${sym}`).then((j) => { o.fundingBy.binance = num(j.lastFundingRate); }),
    q(`https://api.bybit.com/v5/market/tickers?category=linear&symbol=${sym}`).then((j) => { const r = j.result && j.result.list && j.result.list[0]; o.fundingBy.bybit = num(r && r.fundingRate); }),
    q(`https://www.okx.com/api/v5/public/funding-rate?instId=${base}-USDT-SWAP`).then((j) => { o.fundingBy.okx = num(j.data && j.data[0] && j.data[0].fundingRate); }));
  await Promise.allSettled(jobs);
  const c = ctxs && ctxs[hlCoin || base]; if (c) { const f = num(c.funding); o.fundingBy.hl = f == null ? null : f * 8; }
  for (const k of ['retailBy', 'whaleBy', 'fundingBy']) for (const [v, x] of Object.entries(o[k])) if (x == null) delete o[k][v];
  o.retail = avg(Object.values(o.retailBy)); o.whale = avg(Object.values(o.whaleBy)); o.funding = avg(Object.values(o.fundingBy));
  o.fng = fng || null;
  return o;
}
async function hlContexts(get, dex) {
  const [meta, ctxs] = await get(HL, { body: JSON.stringify(dex ? { type: 'metaAndAssetCtxs', dex } : { type: 'metaAndAssetCtxs' }), timeoutMs: 15_000, retries: 1 });
  const out = {}; meta.universe.forEach((u, i) => { out[u.name] = ctxs[i]; }); return out;
}
const COT_OF = { BTC: 'BTC', ETH: 'ETH', SOL: 'SOL', 'xyz:GOLD': 'GOLD', 'xyz:SILVER': 'SILVER', 'xyz:CL': 'WTI', 'xyz:SP500': 'SP500', 'xyz:XYZ100': 'US100', 'xyz:JP225': 'JP225' };
async function runPositioning(ctx) {
  const get = ctx.get;
  const [fngJ, main, xyz] = await Promise.allSettled([get('https://api.alternative.me/fng/?limit=1', { timeoutMs: 10_000, retries: 1 }), hlContexts(get), hlContexts(get, 'xyz')]);
  const d = fngJ.status === 'fulfilled' && fngJ.value.data && fngJ.value.data[0];
  const fng = d ? { value: +d.value, cls: d.value_classification } : null;
  const ctxs = { ...(main.value || {}), ...(xyz.value || {}) };
  const rows = {};
  for (const b of POS_CRYPTO) rows[b] = await positioningRow(get, b, b, ctxs, fng);
  for (const c of POS_TRADFI) rows[c] = await positioningRow(get, c.slice(4), c, ctxs, fng);
  for (const [k, sym] of Object.entries(COT_OF)) { const cot = await ctx.read(`hub/positioning/cot/${sym}.json`, null); if (cot && rows[k]) rows[k].cot = { z: cot.z, net: cot.net, index: cot.index, state: cot.state, lean: cot.lean, date: cot.date }; }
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
/** Legacy COT CSV text → {code: [[date, net, oi]]} for the wanted codes (net = non-commercial long − short). */
export function parseCot(text, codes) {
  const want = new Set(codes), out = {}; let hdr = null, iD, iC, iOi, iL, iS;
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    if (!hdr) { hdr = csvLine(line).map((h) => h.trim()); iD = hdr.indexOf('As of Date in Form YYYY-MM-DD'); iC = hdr.indexOf('CFTC Contract Market Code'); iOi = hdr.indexOf('Open Interest (All)'); iL = hdr.indexOf('Noncommercial Positions-Long (All)'); iS = hdr.indexOf('Noncommercial Positions-Short (All)'); if ([iD, iC, iOi, iL, iS].some((i) => i < 0)) throw new Error('cot: unexpected header'); continue; }
    const r = csvLine(line), code = (r[iC] || '').trim(); if (!want.has(code)) continue;
    (out[code] ||= []).push([r[iD].trim(), +r[iL] - +r[iS], +r[iOi]]);
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return out;
}
/** COT index (position of net in its 52-week range, 0..100), z-score over the same window, state and contrarian lean. */
export function cotStats(rows, weeks = 52) {
  const w = rows.slice(-weeks); if (w.length < 8) return null;
  const nets = w.map((r) => r[1]), last = w[w.length - 1], lo = Math.min(...nets), hi = Math.max(...nets);
  const mean = nets.reduce((a, b) => a + b, 0) / nets.length, sd = Math.sqrt(nets.reduce((a, b) => a + (b - mean) ** 2, 0) / nets.length);
  const index = hi > lo ? Math.round((last[1] - lo) / (hi - lo) * 1000) / 10 : 50, z = sd ? Math.round((last[1] - mean) / sd * 100) / 100 : 0;
  const state = index >= 80 ? 'crowded_long' : index <= 20 ? 'crowded_short' : last[1] >= 0 ? 'net_long' : 'net_short';
  return { date: last[0], net: last[1], oi: last[2], index, z, state, lean: index >= 80 ? -1 : index <= 20 ? 1 : 0, weeks: w.length };
}
async function cotYear(ctx, year) {
  const buf = Buffer.from(await ctx.get(`https://www.cftc.gov/files/dea/history/deacot${year}.zip`, { as: 'buffer', timeoutMs: 60_000 }));
  return parseCot(unzipFirst(buf).toString('latin1'), Object.values(COT).map((c) => c[0]));
}
async function runCot(ctx) {
  const y = new Date(ctx.now()).getUTCFullYear();
  let cur = {}; try { cur = await cotYear(ctx, y); } catch (e) { if (e.status !== 404) throw e; }
  const have = await ctx.read('hub/positioning/cot/BTC.json', null);
  const needPrev = !have || (have.rows || []).length < 60 || !Object.keys(cur).length;
  const prev = needPrev ? await cotYear(ctx, y - 1) : {};
  let n = 0, date = '';
  for (const [sym, [code, market]] of Object.entries(COT)) {
    const old = (await ctx.read(`hub/positioning/cot/${sym}.json`, null))?.rows || [];
    const m = new Map(); for (const r of [...old, ...(prev[code] || []), ...(cur[code] || [])]) m.set(r[0], r);
    const rows = [...m.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-156); // 3 years
    const st = cotStats(rows); if (!st) continue;
    await ctx.write(`hub/positioning/cot/${sym}.json`, { u: ctx.now(), sym, code, market, source: 'CFTC Commitments of Traders, legacy futures-only, non-commercial net', ...st, rows });
    n++; date = st.date > date ? st.date : date;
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
  const fj = await ctx.get('https://api.alternative.me/fng/?limit=1', { timeoutMs: 10_000 }).catch(() => null), f = fj && fj.data && fj.data[0];
  const fred = async (id) => { try { return parseFredCsv(await ctx.get(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${since}`, { as: 'text', timeoutMs: 30_000 })); } catch { return []; } };
  const fv = fredVotes(await fred('DGS10'), await fred('VIXCLS'));
  const v = (c, sign) => (c === 1 ? sign : c === -1 ? -sign : 0);
  const votes = { spx: v(spx, 1), btc: v(btc, 1), gold: v(gold, -1), usd: v(eur, 1), fng: f ? (+f.value >= 55 ? 1 : +f.value <= 45 ? -1 : 0) : 0, dgs10: fv.dgs10, vix: fv.vix };
  const got = [spx, btc, gold, eur].filter((x) => x != null).length + (f ? 1 : 0) + Object.keys(fv.inputs).length;
  if (got < 3) throw new Error('too few macro inputs');
  const r = S.macroRegime(Object.values(votes));
  await ctx.write('hub/macro/state.json', { u: now, state: r.state, confidence: Math.round(r.confidence * 100) / 100, votes, inputs: { regimes: { spx, btc, gold, eurusd: eur }, fng: f ? { value: +f.value, cls: f.value_classification } : null, ...fv.inputs }, rules: 'regimes: BCChartCore.mtfTrend on Hyperliquid daily candles (S&P 500, BTC, gold inverted, EURUSD = weaker USD); F&G ≥ 55 → +1, ≤ 45 → −1; FRED DGS10 + VIXCLS rules above; state = BCHubSigCore.macroRegime' });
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
  const missing = codes.filter((c) => (!rows[c] || rows[c].lq == null) && !(skip[c] > old)); // rows from the old format count as missing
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
  await ctx.write(file, { u: ctx.now(), engine: 'bct-sar-v1', total: names.size, order, rows, skip });
  return `rows=${order.length}/${names.size} batch=${done}/${queue.length} skip=${Object.keys(skip).length} fails=${fails} rss_peak=${Math.round(peak / 1048576)}MB`;
}

// ================================================================== GEX for the US ETFs (SPY, QQQ, GLD, SLV, USO)
// Free delayed chains: Yahoo Finance options (cookie + crumb, like the browser), open interest + implied volatility per
// contract, expiries within 45 days. Contracts become Deribit-style names for the same gexSnapshot core, with the real
// expiry (16:00 New York) passed as o.exp and the 100-share multiplier as size. CBOE's delayed-quotes CDN answers the
// VPS with a Cloudflare 403, so it is not used.
export const ETF_GEX = ['SPY', 'QQQ', 'GLD', 'SLV', 'USO'];
const YQ = 'https://query2.finance.yahoo.com', Y_UA = 'Mozilla/5.0 (compatible; chart-relay/1.0)';
const MON3 = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const nyFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' });
/** 16:00 New York on the UTC calendar day of expiryMidnightMs. */
export function nyClose(ms) { const off = 12 - Number(nyFmt.format(new Date(ms + 12 * 3_600_000))); return ms + (16 + off) * 3_600_000; }
/** Yahoo contracts → gexSnapshot rows. */
export function yahooRows(sym, contracts, call) {
  const out = [];
  for (const c of contracts || []) {
    const iv = +c.impliedVolatility, oi = +c.openInterest, k = +c.strike, e = +c.expiration * 1000;
    if (!(oi > 0) || !(iv >= 0.01 && iv <= 3) || !(k > 0) || !e) continue;
    const d = new Date(e), ks = String(k).replace('.', 'd');
    out.push({ name: `${sym}-${d.getUTCDate()}${MON3[d.getUTCMonth()]}${String(d.getUTCFullYear()).slice(2)}-${ks}-${call ? 'C' : 'P'}`, oi, iv: iv * 100, size: 100, exp: nyClose(e) });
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
  const spot = +(res.quote && (res.quote.regularMarketPrice || res.quote.postMarketPrice)) || null;
  const cut = ctx.now() / 1000 + maxDays * 86400, rows = [];
  const add = (o) => { if (o) { rows.push(...yahooRows(sym, o.calls, true), ...yahooRows(sym, o.puts, false)); } };
  add(res.options && res.options[0]);
  for (const d of (res.expirationDates || []).slice(1).filter((d) => d <= cut).slice(0, 14)) {
    await sleep(300);
    try { const x = await q(`&date=${d}`); add(x.optionChain.result[0].options[0]); } catch { /* one expiry missing: keep the rest */ }
  }
  return { rows, spot };
}
async function runEtfGex(ctx) {
  const S = sig(), out = [];
  for (const sym of ETF_GEX) {
    try {
      const { rows, spot } = await yahooChain(ctx, sym);
      const now = ctx.now(), snap = S.gexSnapshot(rows, spot, now);
      if (!snap) { out.push(`${sym}:empty`); continue; }
      snap.source = 'Yahoo Finance options (delayed)';
      const dir = `hub/gex/${sym.toLowerCase()}`;
      await ctx.write(`${dir}/today.json`, snap);
      const dk = `${dir}/${dayKey(now)}.json`, hist = await ctx.read(dk, []), last = hist[hist.length - 1];
      if (!last || snap.ts - last[0] >= 170_000) { hist.push(gexHistRow(snap)); await ctx.write(dk, hist); }
      out.push(`${sym}:${rows.length}`);
    } catch (e) { out.push(`${sym}:${e.message}`); }
  }
  for (const b of ETF_GEX) await ctx.store.prune(`hub/gex/${b.toLowerCase()}`, 30, ctx.now());
  if (!out.some((x) => /:\d+$/.test(x))) throw new Error(out.join(' '));
  return out.join(' ');
}

/** Scheduler entries for server/lib/hub-runtime.mjs. */
export function jobs() {
  return [
    { key: 'hub_positioning', everyMs: 60_000, timeoutMs: 50_000, file: 'hub/positioning/grid.json', run: runPositioning },
    { key: 'hub_gex', everyMs: 120_000, timeoutMs: 110_000, file: 'hub/gex/btc/today.json', run: runGex },
    { key: 'hub_signals', everyMs: 15 * 60_000, alignMs: 15 * 60_000, offsetMs: 20_000, timeoutMs: 5 * 60_000, file: 'hub/signals/bundle.json', run: runSignals },
    { key: 'hub_macro', everyMs: 60 * 60_000, timeoutMs: 3 * 60_000, file: 'hub/macro/state.json', run: runMacro },
    { key: 'hub_cot', everyMs: 12 * 3_600_000, timeoutMs: 4 * 60_000, file: 'hub/positioning/cot/BTC.json', run: runCot },
    { key: 'hub_signals_spot', everyMs: 60 * 60_000, timeoutMs: 15 * 60_000, file: 'hub/signals/spot.json', run: runSpot },
    { key: 'hub_gex_etf', everyMs: 10 * 60_000, timeoutMs: 8 * 60_000, file: 'hub/gex/spy/today.json', run: runEtfGex },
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
