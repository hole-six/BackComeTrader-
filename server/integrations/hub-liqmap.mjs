// Market Structure "liquidation map" from REAL open positions that are public on-chain: hub/liqmap/<sym>.json, every 2 min.
//
//   {u, sym, px, step, band:0.4, hl:{u, wallets, positions, long_usd, short_usd, oi_usd, cover}, gmx:{u, positions, long_usd, short_usd}|null,
//    bins:[[k, side, l5, l10, l20, lhi, gmx, nhl, ngmx], …]}
//   side 1 = longs liquidated in [k*step, (k+1)*step), -1 = shorts; l5…lhi = USD of Hyperliquid positions by the leverage SET on the
//   position (≤5, 6–10, 11–20, >20), gmx = USD of GMX v2 positions; USD = size × current price, integers.
//   hl.wallets = wallets of that dex read in the last 24 h (with or without a position); hl.positions / long_usd / short_usd = every
//   position of the coin read in the last 90 min, also those without a liquidation price or outside ±40 % (these are in no bin).
//   hl.cover = (long + short) / (2 × open interest): Hyperliquid reports OI one-sided, each contract has a long AND a short holder.
//   Below MIN_COVER no file is written.
//
// Hyperliquid (keyless): positions are read wallet by wallet (`clearinghouseState`, weight 2; the batch request answers 500). Wallets:
//   - the public leaderboard, daily: 40 MB of JSON, so it is STREAMED through a small scanner and never held or parsed whole (the API
//     process has little memory and one event loop); kept: account ≥ $10k with a non-zero day PnL (zero = never held a position);
//   - the public trade feed (both sides' addresses), 45 s per run: ~95 % of these wallets hold a position, and it is what finds the
//     holders of the HIP-3 markets (xyz dex = SPY QQQ GLD SLV USO), most of whom are not on the leaderboard.
//   A rolling scan spends every call where it is expected to read the most notional: due holders, new wallets, then empty ones.
// Rate: the IP limit is 1200 weight/min, shared with hub-market.mjs, the candle relay and others. This job uses ≤ 540/min, nothing
//   while hub_signals does its ~3000-weight burst after each quarter hour (QUIET): ~480/min on average; a 429 pauses it 15 s → 2 min.
// GMX v2 on Arbitrum (public Subsquid GraphQL, BTC/ETH/SOL): no liquidation price is published, see gmxLiqPx for the estimate.
// Privacy + restarts: the data root is public, so wallet addresses stay in memory. After a restart the scan starts over and the last
//   file is kept until the new coverage is comparable or 45 min have passed.

export const HL = 'https://api.hyperliquid.xyz/info', HL_WS = 'wss://api.hyperliquid.xyz/ws';
export const LEADERBOARD = 'https://stats-data.hyperliquid.xyz/Mainnet/leaderboard';
export const GMX = 'https://gmx.squids.live/gmx-synthetics-arbitrum:prod/api/graphql';
const SEC = 1000, MIN = 60 * SEC, H = 60 * MIN;

/** Our symbol → [dex, Hyperliquid coin]. */
export const SYMS = {
  BTC: ['', 'BTC'], ETH: ['', 'ETH'], SOL: ['', 'SOL'], HYPE: ['', 'HYPE'],
  SPY: ['xyz', 'xyz:SP500'], QQQ: ['xyz', 'xyz:XYZ100'], GLD: ['xyz', 'xyz:GOLD'], SLV: ['xyz', 'xyz:SILVER'], USO: ['xyz', 'xyz:CL'],
};
const SYM_OF = Object.fromEntries(Object.entries(SYMS).map(([s, [, c]]) => [c, s]));
const DEXES = ['', 'xyz'];

export const BAND = 0.4, MIN_COVER = 0.03, STALE_MS = 90 * MIN, REBUILD_MS = 45 * MIN;
export const EVERY_MS = 2 * MIN, RUN_MS = 108 * SEC;
export const RATE = 540, CALL_WEIGHT = 2, MAX_INFLIGHT = 6;
/** hub_signals starts 20 s after each quarter hour and needs ~100 s. */
export const QUIET = { every: 15 * MIN, from: 10 * SEC, to: 140 * SEC };
export const isQuiet = (ms) => { const o = ms % QUIET.every; return o >= QUIET.from && o < QUIET.to; };
const LISTEN_MS = 45 * SEC, LB_EVERY = 24 * H, LB_RETRY = 30 * MIN, LB_MIN = 10_000, XYZ_MIN = 50_000, MAX_WALLETS = 40_000;
const GMX_EVERY = 5 * MIN, GMX_STALE = 30 * MIN;

const tick = () => new Promise((r) => setImmediate(r));
/** Loops over all wallets hand the event loop back every SLICE items (the API answers customers on the same loop). */
const SLICE = 1000;

// ---------- binning ----------
/** 1/2/5 × 10^n nearest (log scale) to 0.2 % of the price; the previous step is kept while the price stays in its decade. */
export function binStep(px, prev = null) {
  const dec = (x) => Math.floor(Math.log10(x));
  if (prev && prev.step > 0 && prev.px > 0 && dec(prev.px) === dec(px)) return prev.step;
  const want = px * 0.002, e = dec(want);
  let best = 0, d = Infinity;
  for (const [m, x] of [[1, e], [2, e], [5, e], [1, e + 1]]) { const v = Number(`${m}e${x}`), q = Math.abs(Math.log(v / want)); if (q < d) { d = q; best = v; } }
  return best;
}
const levCol = (lev) => (lev <= 5 ? 2 : lev <= 10 ? 3 : lev <= 20 ? 4 : 5);
/** Is this liquidation price on the right side of the price and inside the band? */
export const inBand = (side, liq, px) => liq > 0 && (side > 0 ? liq < px : liq > px) && Math.abs(liq / px - 1) <= BAND;

/** hl: [[size (signed), liqPx|0, leverage]], gmx: [[size (signed), liqPx|0]] → rows sorted by price bucket. */
export function binRows(px, step, hl, gmx = []) {
  const m = new Map();
  const row = (size, liq) => {
    const side = size > 0 ? 1 : -1;
    if (!size || !inBand(side, liq, px)) return null;
    const k = Math.floor(liq / step + 1e-9), id = k * 2 + (side > 0 ? 1 : 0);
    let r = m.get(id);
    if (!r) m.set(id, (r = [k, side, 0, 0, 0, 0, 0, 0, 0]));
    return r;
  };
  for (const [size, liq, lev] of hl) { const r = row(size, liq); if (r) { r[levCol(lev)] += Math.abs(size) * px; r[7]++; } }
  for (const [size, liq] of gmx) { const r = row(size, liq); if (r) { r[6] += Math.abs(size) * px; r[8]++; } }
  return [...m.values()].map((r) => { for (let i = 2; i < 7; i++) r[i] = Math.round(r[i]); return r; }).sort((a, b) => a[0] - b[0] || b[1] - a[1]);
}
/** Dollar totals of [[size, …]] at px. */
export function totals(rows, px) {
  let l = 0, s = 0;
  for (const [size] of rows) if (size > 0) l += size; else s -= size;
  return { positions: rows.length, long_usd: Math.round(l * px), short_usd: Math.round(s * px) };
}
export const coverOf = (t, oiUsd) => (oiUsd > 0 ? Math.min(1, Math.round((t.long_usd + t.short_usd) / (2 * oiUsd) * 1e4) / 1e4) : 0);

/** First file of this process for a symbol? prev = the previous process' file (null: none), sinceMs = time since the scan began. */
export function mayPublish(cover, prev, sinceMs) {
  if (!(cover >= MIN_COVER)) return false;
  return prev ? sinceMs >= REBUILD_MS || cover >= 0.8 * (prev.hl?.cover || 0) : sinceMs >= 10 * MIN || cover >= 0.1;
}

// ---------- wallets ----------
/** clearinghouseState → [[sym, size, liqPx|0, leverage, usd]] of our markets (a user can hold any other coin too). */
export function readPositions(j) {
  if (!j || !Array.isArray(j.assetPositions)) throw new Error('clearinghouseState: bad shape');
  const out = [];
  for (const { position: p } of j.assetPositions) {
    const sym = p && SYM_OF[p.coin], size = p && +p.szi;
    if (sym && size) out.push([sym, size, +p.liquidationPx || 0, +p.leverage?.value || 1, Math.abs(+p.positionValue) || 0]);
  }
  return out;
}

/** One wallet on one dex. base = notional we expect to find there (from the leaderboard), at = last read, n = empty reads in a row. */
const wallet = (a, dex) => ({ a, dex, base: 0, seen: 0, seenAt: 0, at: 0, n: 0, retry: 0, usd: 0, near: false, pos: null });

export function refreshEvery(w) {
  if (w.near || w.usd >= 5e6) return 10 * MIN;
  return w.usd >= 1e6 ? 20 * MIN : w.usd >= 1e5 ? 40 * MIN : 70 * MIN;
}
/** Expected notional of reading this wallet now, 0 = not due. */
export function score(w, now) {
  if (w.retry > now) return 0;
  const age = now - w.at;
  if (w.pos) return age >= refreshEvery(w) ? Math.max(1, w.usd) : 0;
  const traded = w.seenAt > w.at, exp = Math.max(w.base, traded ? 20_000 + 20 * w.seen : 0, 1);
  if (!w.at || (traded && age >= 20 * MIN)) return exp;
  return age >= 4 * H * Math.min(3, w.n) ? Math.max(1, w.base * 0.1) : 0;
}
/** The n best due wallets, best first to within a factor of two (log2 buckets: one pass, no sort of 30k rows on the event loop). */
export function pickDue(wallets, now, n) {
  const b = [];
  for (const w of wallets) { const s = score(w, now); if (s > 0) (b[Math.max(0, Math.ceil(Math.log2(s)))] ??= []).push(w); }
  const out = [];
  for (let i = b.length - 1; i >= 0 && out.length < n; i--) if (b[i]) for (const w of b[i]) { if (out.length >= n) break; out.push(w); }
  return out;
}

/** Store what a wallet holds now. */
export function applyRead(w, pos, now) {
  w.at = now; w.seen = 0; w.retry = 0;
  w.usd = pos.reduce((s, p) => s + p[4], 0);
  w.near = pos.some(([, size, liq, , usd]) => liq > 0 && usd > 0 && Math.abs(liq / (usd / Math.abs(size)) - 1) < 0.03);
  w.pos = pos.length ? pos.map((p) => p.slice(0, 4)) : null;
  w.n = pos.length ? 0 : w.n + 1;
}

export class Wallets {
  constructor() { this.dex = { '': new Map(), xyz: new Map() }; }
  *all() { for (const d of DEXES) yield* this.dex[d].values(); }
  get size() { return this.dex[''].size + this.dex.xyz.size; }
  at(a, dex) {
    const m = this.dex[dex]; let w = m.get(a);
    if (!w && this.size < MAX_WALLETS) m.set(a, (w = wallet(a, dex)));
    return w;
  }
  /** Weights measured 2026-12-24 on 520 + 400 wallets: notional ≈ 0.8 × account when it traded this week, else ≈ 0.1; xyz ≈ 0.15 / 0. */
  async leaderboard(rows, now) {
    let i = 0;
    for (const w of this.all()) { w.base = 0; if (++i % SLICE === 0) await tick(); }
    await this.prune(now);
    for (const [a, v, active] of rows) {
      if (++i % SLICE === 0) await tick();
      const w = this.at(a, ''); if (w) w.base = v * (active ? 0.8 : 0.1);
      if (active && v >= XYZ_MIN) { const x = this.at(a, 'xyz'); if (x) x.base = v * 0.15; }
    }
  }
  /** Forget wallets that are only known from trades: empty and quiet for 1 h, or not read / seen for 6 h. */
  async prune(now) {
    let i = 0;
    for (const d of DEXES) for (const [a, w] of this.dex[d]) {
      if (++i % SLICE === 0) await tick();
      if (!w.base && now - (w.at && !w.pos ? w.seenAt : Math.max(w.at, w.seenAt)) > (w.at && !w.pos ? H : 6 * H)) this.dex[d].delete(a);
    }
  }
  /** A trade of the public feed: {coin, px, sz, users:[buyer, seller]}. */
  trade(t, now) {
    const sym = t && SYM_OF[t.coin], usd = t && t.px * t.sz;
    if (!sym || !(usd > 0) || !Array.isArray(t.users)) return;
    for (const u of t.users) if (/^0x[0-9a-f]{40}$/i.test(u)) { const w = this.at(u.toLowerCase(), SYMS[sym][0]); if (w) { w.seen += usd; w.seenAt = now; } }
  }
  /** Fresh positions per symbol [[size, liqPx, leverage]] and, per dex, the wallets read in the last 24 h + the newest read. */
  async collect(now) {
    let i = 0;
    const by = Object.fromEntries(Object.keys(SYMS).map((s) => [s, []])), read = { '': { n: 0, u: 0 }, xyz: { n: 0, u: 0 } };
    for (const w of this.all()) {
      if (++i % SLICE === 0) await tick();
      if (!w.at) continue;
      const r = read[w.dex];
      if (now - w.at <= 24 * H) r.n++;
      if (w.at > r.u) r.u = w.at;
      if (w.pos && now - w.at <= STALE_MS) for (const [sym, size, liq, lev] of w.pos) by[sym].push([size, liq, lev]);
    }
    return { by, read };
  }
}

// ---------- leaderboard (streamed) ----------
// A regexp match is a slice that keeps its whole 64 KB chunk alive: copy the few bytes we keep.
const own = (s) => Buffer.from(s, 'latin1').toString('latin1');
/** Feed text in any pieces; keep(address, accountValue, tradedThisWeek) is called for wallets worth reading. */
export class LeaderboardScanner {
  constructor(keep) { this.keep = keep; this.buf = ''; this.rows = 0; }
  push(text) {
    const b = this.buf + text, MARK = '"ethAddress"';
    let from = b.indexOf(MARK);
    if (from < 0) { this.buf = b.slice(-MARK.length); return; }
    for (let next; (next = b.indexOf(MARK, from + 1)) >= 0; from = next) this.row(b.slice(from, next));
    if (b.length - from > 200_000) throw new Error('leaderboard: bad shape');
    this.buf = own(b.slice(from));
  }
  end() { if (this.buf) this.row(this.buf); this.buf = ''; return this.rows; }
  row(s) {
    const m = /^"ethAddress"\s*:\s*"(0x[0-9a-fA-F]{40})"\s*,\s*"accountValue"\s*:\s*"(-?[\d.]+)"/.exec(s);
    if (!m) return;
    this.rows++;
    const v = +m[2];
    if (!(v >= LB_MIN)) return;
    const pnl = /"day"\s*,\s*\{\s*"pnl"\s*:\s*"(-?[\d.]+)"/.exec(s), vlm = /"week"\s*,\s*\{[^}]*"vlm"\s*:\s*"([\d.]+)"/.exec(s);
    if (pnl && +pnl[1] === 0) return;
    this.keep(own(m[1]).toLowerCase(), v, !!vlm && +vlm[1] > 0);
  }
}
export async function readLeaderboard(ctx) {
  const r = await ctx.fetch(LEADERBOARD, { signal: AbortSignal.timeout(90_000) });
  if (!r.ok) { await r.body?.cancel().catch(() => {}); throw new Error(`leaderboard HTTP ${r.status}`); }
  const rows = [], sc = new LeaderboardScanner((a, v, act) => rows.push([a, v, act]));
  for await (const c of r.body) {
    const b = Buffer.from(c.buffer, c.byteOffset, c.byteLength);
    for (let i = 0; i < b.length; i += 65_536) { sc.push(b.latin1Slice(i, Math.min(b.length, i + 65_536))); await tick(); }  // let requests in between
  }
  sc.end();
  if (sc.rows < 1000 || !rows.length) throw new Error(`leaderboard: only ${sc.rows} rows`);
  return rows;
}

// ---------- GMX v2 ----------
/** Index tokens (lower case) → [symbol, decimals]; also the collaterals whose dollar value we can follow ('USD' = stablecoin). */
const GMX_INDEX = { '0x47904963fc8b2340414262125af798b9655e58cd': ['BTC', 8], '0x82af49447d8a07e3bd95bd0d56f35241523fbab1': ['ETH', 18], '0x2bcc6d6cdbbdc0a4071e48bb3b969b06b3330c07': ['SOL', 9] };
const GMX_COLL = {
  '0x82af49447d8a07e3bd95bd0d56f35241523fbab1': ['ETH', 18], '0x2f2a2543b76a4166549f7aab2e75bef0aefc5b0f': ['BTC', 8], '0x6c84a8f1c29108f47a79964b5fe888d4f4d0de40': ['BTC', 18],
  '0x2bcc6d6cdbbdc0a4071e48bb3b969b06b3330c07': ['SOL', 9], '0xaf88d065e77c8cc2239327c5edb3a432268e5831': ['USD', 6], '0xff970a61a04b1ca14834a43f5de4533ebddb5cc8': ['USD', 6],
  '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9': ['USD', 6], '0x004b506865409877c9fa29bfb1eba929984b9bbc': ['USD', 6], '0x5d3a1ff2b6bab83b63cd9ad0787074081a52ef34': ['USD', 18],
};
const CLOSE_FEE = 0.0006;
/**
 * Liquidation price ESTIMATE: the price where collateral + PnL − closing fee falls to size × minimum collateral factor (min. $1).
 * usd = size at entry, tokens = index tokens, coll = collateral amount; collateral in the index token gains and loses with it, any
 * other collateral is taken at today's dollar value (collUsd). Left out because the feed has no per-position value: pending
 * borrowing / funding fees and price impact, so the real price is a little closer to the market. 0 = cannot be liquidated.
 */
export function gmxLiqPx({ long, usd, tokens, collUsd = 0, coll = 0, sameToken = false, mcf = 0.005 }) {
  const need = Math.max(1, usd * mcf) + usd * CLOSE_FEE, c = sameToken ? coll : 0, fixed = sameToken ? 0 : collUsd;
  const p = long ? (usd + need - fixed) / (tokens + c) : tokens > c ? (usd + fixed - need) / (tokens - c) : 0;
  return p > 0 && Number.isFinite(p) ? p : 0;
}
/** GraphQL positions → {sym: [[size (signed), liqPx|0]]}. markets: {address: {sym, dec, mcf}}, px: {BTC, ETH, SOL}. */
export function gmxRows(positions, markets, px) {
  const out = { BTC: [], ETH: [], SOL: [] };
  for (const p of positions) {
    const m = markets[String(p.market).toLowerCase()];
    if (!m) continue;
    const usd = +p.sizeInUsd / 1e30, tokens = +p.sizeInTokens / 10 ** m.dec, c = GMX_COLL[String(p.collateralToken).toLowerCase()];
    if (!(usd > 0) || !(tokens > 0)) continue;
    const coll = c ? +p.collateralAmount / 10 ** c[1] : 0, cpx = c ? (c[0] === 'USD' ? 1 : px[c[0]]) : 0;
    const liq = c && cpx > 0 ? gmxLiqPx({ long: p.isLong, usd, tokens, coll, collUsd: coll * cpx, sameToken: c[0] === m.sym, mcf: m.mcf }) : 0;
    out[m.sym].push([p.isLong ? tokens : -tokens, liq]);
  }
  return out;
}
async function gmxQuery(ctx, query) {
  const j = await ctx.get(GMX, { body: JSON.stringify({ query }), timeoutMs: 20_000, retries: 1 });
  if (!j?.data) throw new Error(`gmx: ${j?.errors?.[0]?.message || 'bad shape'}`);
  return j.data;
}
async function refreshGmx(ctx, rt) {
  const now = ctx.now();
  if (!rt.gmxMarkets || now - rt.gmxMarketsAt > 24 * H) {
    const d = await gmxQuery(ctx, '{marketInfos(limit:500){marketTokenAddress indexTokenAddress minCollateralFactorForLiquidation}}'), mk = {};
    for (const m of d.marketInfos) { const i = GMX_INDEX[m.indexTokenAddress.toLowerCase()]; if (i) mk[m.marketTokenAddress.toLowerCase()] = { id: m.marketTokenAddress, sym: i[0], dec: i[1], mcf: +m.minCollateralFactorForLiquidation / 1e30 || 0.005 }; }
    if (!Object.keys(mk).length) throw new Error('gmx: no markets');
    rt.gmxMarkets = mk; rt.gmxMarketsAt = now;
  }
  // 1000 largest = 99.9 % of the dollars; a larger page is refused ("response might exceed the size limit")
  const ids = JSON.stringify(Object.values(rt.gmxMarkets).map((m) => m.id));
  const d = await gmxQuery(ctx, `{positions(limit:1000,orderBy:sizeInUsd_DESC,where:{isSnapshot_eq:false,sizeInUsd_gt:"0",market_in:${ids}}){market isLong sizeInUsd sizeInTokens collateralAmount collateralToken}}`);
  rt.gmx = { u: ctx.now(), positions: d.positions };
}

// ---------- the job ----------
const info = (ctx, body, opt) => ctx.get(HL, { body: JSON.stringify(body), timeoutMs: 10_000, ...opt });
async function readMarkets(ctx) {
  const out = {};
  for (const dex of DEXES) {
    const [meta, ctxs] = await info(ctx, dex ? { type: 'metaAndAssetCtxs', dex } : { type: 'metaAndAssetCtxs' }, { retries: 1 });
    meta.universe.forEach((u, i) => { const s = SYM_OF[u.name], px = +ctxs[i]?.markPx; if (s && px > 0) out[s] = { px, oi_usd: Math.round(+ctxs[i].openInterest * px) }; });
  }
  return out;
}

/** Listen to the public trades for a while: who trades our markets now. Resolves on time, close or error; never throws. */
export function listen(WS, wallets, ms, now) {
  if (!WS) return { done: Promise.resolve(0), stop() {} };
  let stop, n = 0;
  const done = new Promise((resolve) => {
    let ws, tm;
    stop = () => { clearTimeout(tm); try { ws?.close(); } catch { /* closed */ } resolve(n); };
    tm = setTimeout(stop, ms); tm.unref?.();
    try {
      ws = new WS(HL_WS);
      ws.onopen = () => { for (const [, coin] of Object.values(SYMS)) ws.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'trades', coin } })); };
      ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.channel === 'trades' && Array.isArray(m.data)) for (const t of m.data) { n++; wallets.trade(t, now()); } };
      ws.onerror = ws.onclose = stop;
    } catch { stop(); }
  });
  return { done, stop };
}

/** Read due wallets at an even pace until `end`. */
export async function scan(ctx, rt, end) {
  const gap = 60_000 / (rt.rate / CALL_WEIGHT), st = { ok: 0, err: 0, limited: 0 }, busy = new Set();
  let queue = [], qAt = 0, i = 0, row = 0, next = ctx.now();
  const read = async (w) => {
    try {
      applyRead(w, readPositions(await info(ctx, { type: 'clearinghouseState', user: w.a, ...(w.dex ? { dex: w.dex } : {}) }, { retries: 0 })), ctx.now());
      st.ok++; row = 0;
      if (ctx.now() - rt.limitedAt > 5 * MIN) rt.back = 0;
    } catch (e) {
      const now = ctx.now();
      w.retry = now + 5 * MIN; st.err++; row++;
      if (e.status === 429 && now >= rt.until) { st.limited++; w.retry = 0; rt.limitedAt = now; rt.back = Math.min(2 * MIN, rt.back * 2 || 15 * SEC); rt.until = now + rt.back; }
    }
  };
  while (ctx.now() < end && row < 25) {   // 25 failures in a row: the API is down, try again next run
    const now = ctx.now();
    if (isQuiet(now) || now < rt.until) { await rt.sleep(Math.min(1000, end - now)); next = ctx.now(); continue; }
    if (i >= queue.length) {
      if (now - qAt < 5000 && qAt) { await rt.sleep(1000); next = ctx.now(); continue; }
      queue = pickDue(rt.wallets.all(), now, Math.ceil(30_000 / gap)); i = 0; qAt = now;
      if (!queue.length) continue;
    }
    if (busy.size >= MAX_INFLIGHT) { await Promise.race(busy); continue; }
    if (next > now) { await rt.sleep(next - now); continue; }
    next = Math.max(next + gap, now);     // a slow answer is not made up for with a burst
    const p = read(queue[i++]).finally(() => busy.delete(p));
    busy.add(p);
  }
  await Promise.all(busy);
  return st;
}

export async function publish(ctx, rt) {
  const mk = await readMarkets(ctx), now = ctx.now(), { by, read } = await rt.wallets.collect(now), out = [];
  const px = Object.fromEntries(['BTC', 'ETH', 'SOL'].map((s) => [s, mk[s]?.px]));
  const g = rt.gmx && now - rt.gmx.u <= GMX_STALE ? gmxRows(rt.gmx.positions, rt.gmxMarkets, px) : null;
  for (const [sym, [dex]] of Object.entries(SYMS)) {
    const m = mk[sym]; if (!m) continue;
    const file = `hub/liqmap/${sym.toLowerCase()}.json`;
    const prev = sym in rt.prev ? rt.prev[sym] : (rt.prev[sym] = await ctx.read(file, null));
    const hl = totals(by[sym], m.px), cover = coverOf(hl, m.oi_usd);
    const ok = rt.live.has(sym) ? cover >= MIN_COVER : mayPublish(cover, prev, now - rt.t0);
    out.push(`${sym}:${(cover * 100).toFixed(1)}%/${hl.positions}${ok ? '' : ' kept'}`);
    if (!ok) continue;
    const step = binStep(m.px, prev), gr = g?.[sym] || null;
    await ctx.write(file, {
      u: now, sym, px: m.px, step, band: BAND, hl: { u: read[dex].u, wallets: read[dex].n, ...hl, oi_usd: m.oi_usd, cover },
      gmx: gr ? { u: rt.gmx.u, ...totals(gr, m.px) } : null, bins: binRows(m.px, step, by[sym], gr || []),
    });
    rt.live.add(sym); rt.prev[sym] = { step, px: m.px };
    await tick();
  }
  return out;
}

async function run(ctx, rt) {
  const t = ctx.now(), notes = [], end = t + rt.runMs;
  rt.t0 ||= t;
  if (t >= rt.lbNext && !rt.lbBusy) {
    rt.lbBusy = readLeaderboard(ctx).then(async (rows) => { await rt.wallets.leaderboard(rows, ctx.now()); rt.lbNext = ctx.now() + LB_EVERY; ctx.log?.info?.(`[hub-data] ${ctx.key} leaderboard: ${rows.length} wallets`); })
      .catch((e) => { rt.lbNext = ctx.now() + LB_RETRY; ctx.log?.warn?.(`[hub-data] ${ctx.key} ${e.message}`); }).finally(() => { rt.lbBusy = null; });
  }
  const gmx = !rt.gmx || t - rt.gmx.u >= GMX_EVERY - 5000 ? refreshGmx(ctx, rt).catch((e) => { notes.push(e.message.slice(0, 100)); }) : null;
  const ear = listen(rt.WebSocketImpl, rt.wallets, LISTEN_MS, ctx.now);
  let st;
  try { st = await scan(ctx, rt, end); } finally { ear.stop(); }
  await gmx;
  if (st.err && !st.ok) throw new Error(`no wallet read (${st.err} errors${st.limited ? ', rate limited' : ''})`);
  const files = await publish(ctx, rt);
  if (rt.wallets.size > 0.8 * MAX_WALLETS) await rt.wallets.prune(ctx.now());
  return `reads=${st.ok} err=${st.err}${st.limited ? ` 429=${st.limited}` : ''} trades=${await ear.done} wallets=${rt.wallets.size} ${files.join(' ')}${notes.length ? ' · ' + notes.join('; ') : ''}`;
}

const sleepMs = (ms) => new Promise((r) => { const tm = setTimeout(r, Math.max(0, ms)); tm.unref?.(); });
export function newState({ WebSocketImpl = globalThis.WebSocket, sleep = sleepMs, rate = RATE, runMs = RUN_MS } = {}) {
  return { WebSocketImpl, sleep, rate, runMs, wallets: new Wallets(), t0: 0, lbNext: 0, lbBusy: null, gmx: null, gmxMarkets: null, gmxMarketsAt: 0, until: 0, back: 0, limitedAt: 0, prev: {}, live: new Set() };
}
/** Scheduler entry for server/lib/hub-runtime.mjs: one run = scan ~108 s, then publish. */
export function jobs(opt = {}) {
  const rt = newState(opt);
  return [{ key: 'hub_liqmap', everyMs: EVERY_MS, timeoutMs: 3 * MIN, run: (ctx) => run(ctx, rt) }];
}
