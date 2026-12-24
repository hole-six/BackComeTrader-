// Order-book depth history for the Market Structure liquidity heatmap: one snapshot a minute of the public REST books,
// binned by price and stored as 5-minute averages (HubData job `hub_depth`, server/lib/hub-runtime.mjs).
//
//   hub/depth/<sym>/<YYYY-MM-DD>.json {u, tf:300, step, venues:{perp:[…], spot:[…]}, cols:[[t, mid, perp, spot], …]}  UTC day, 14 days
//   hub/depth/<sym>/live.json         {u, tf:60,  step, venues, col:[t, mid, perp, spot]}                    newest snapshot
//     t = UNIX s of the bucket start; perp / spot = null or [k0, [v…]]: v = resting size in thousand USD (integer) at prices
//     [(k0+i)*step, (k0+i+1)*step), zeros trimmed at both ends. Below mid = bids, above = asks, within ±6 % of mid.
//     The last column of the day file is the running bucket (rewritten every minute).
//
// Symbols and price scale: BTC ETH SOL, and SPY QQQ GLD SLV USO on the scale of the Hyperliquid xyz:* perps the page charts.
// Venues (key-less):
//   hl   Hyperliquid l2Book: 20 levels a side per resolution, so the book is stitched from nSigFigs 5 → 4 → 3 (→ 2 when 3 does
//        not reach 6 %): every price zone uses the finest resolution that covers it, a coarser level only adds what lies beyond.
//   bnf  Binance USDⓈ-M depth, 1000 levels: BTC ≈ ±0.3 %, ETH ±0.7 %, XAU ±0.4 %, SPY/QQQ ±2 %, the others the full range
//   okx  OKX books-full, 5000 levels: BTC ≈ ±1.4 %, ETH ±3.3 %, SOL full
//   bns  Binance spot depth, 5000 levels: BTC ≈ ±2.6 %, the others full;  cb  Coinbase Exchange level 2: the full book
// COVERAGE: venues are summed, and some of them only publish the levels next to the price. The middle of a column therefore
// looks heavier than its edges partly because more venues are visible there. That is what the venues publish; it is not
// scaled up. `venues` carries the reach of each one ("Binance ±0.3%"), the page should show it.
// A venue that fails is left out of that minute; if all fail for a symbol nothing is written. The 5-minute value is the sum
// of each venue's own average over the minutes it answered, so one missed poll does not look like pulled orders.
// Budget per minute: Binance futures 160 of 2400 weight, Binance spot 750 of 6000, OKX 3 calls (limit 10 per 2 s), Coinbase
// 3 calls (10 per s), Hyperliquid ≤ 64 of 1200 weight. A 429/418/403/451 pauses that venue for PAUSE_MS.
// Runs inside the API process: one request at a time, each body scanned as text (~2 ms for 1 MB) and dropped once bucketed;
// only today's columns stay in memory. Download ≈ 1 MB a minute gzipped (≈ 1.4 GB a day), over half of it Coinbase.

const HL = 'https://api.hyperliquid.xyz/info', FAPI = 'https://fapi.binance.com/fapi/v1', SPOT = 'https://api.binance.com/api/v3', OKX = 'https://www.okx.com/api/v5/market', CB = 'https://api.exchange.coinbase.com';

/** step: about 0.12–0.24 % of price (2026-12), fixed so that columns of different days line up. ct: OKX contract size. ratio: venue quoted like the ETF. */
export const SYMS = {
  BTC: { step: 100, hl: 'BTC', bnf: 'BTCUSDT', okx: 'BTC-USDT-SWAP', ct: 0.01, bns: 'BTCUSDT', cb: 'BTC-USD' },
  ETH: { step: 2.5, hl: 'ETH', bnf: 'ETHUSDT', okx: 'ETH-USDT-SWAP', ct: 0.1, bns: 'ETHUSDT', cb: 'ETH-USD' },
  SOL: { step: 0.1, hl: 'SOL', bnf: 'SOLUSDT', okx: 'SOL-USDT-SWAP', ct: 1, bns: 'SOLUSDT', cb: 'SOL-USD' },
  SPY: { step: 10, hl: 'xyz:SP500', bnf: 'SPYUSDT', ratio: true },
  QQQ: { step: 50, hl: 'xyz:XYZ100', bnf: 'QQQUSDT', ratio: true },
  GLD: { step: 5, hl: 'xyz:GOLD', bnf: 'XAUUSDT' },
  SLV: { step: 0.1, hl: 'xyz:SILVER', bnf: 'XAGUSDT' },
  USO: { step: 0.1, hl: 'xyz:CL', bnf: 'CLUSDT' },
};
// Order = preference for the reference mid (Hyperliquid first: the page's candles come from there)
export const VENUES = {
  hl: { name: 'Hyperliquid', kind: 'perp' }, bnf: { name: 'Binance', kind: 'perp' }, okx: { name: 'OKX', kind: 'perp' },
  bns: { name: 'Binance spot', kind: 'spot' }, cb: { name: 'Coinbase', kind: 'spot' },
};
export const RANGE = 0.06, TF = 300, KEEP_DAYS = 14, PAUSE_MS = 5 * 60_000;
const REACH = RANGE + 0.01;       // kept around a venue's own mid before the reference mid is known
const MAX_OFF = 0.02;             // a same-scale venue further than this from the reference is not the same market
const REQ_MS = 6000, DEADLINE_MS = 34_000;   // DEADLINE + REQ < job timeout: a run never outlives its slot
const EPS = 1e-9;
const dir = (sym) => `hub/depth/${sym.toLowerCase()}`;
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);

// ---------------------------------------------------------------- books → { mid, cov, bids, asks }, pieces [lo, hi, usd]
const ROW = /\s*\[\s*"?([\d.eE+-]+)"?\s*,\s*"?([\d.eE+-]+)"?[^\]]*\]\s*,?/y;
/**
 * Exact book from the raw body with "bids" / "asks" rows ([px, size, …], best first). Read row by row up to the range kept
 * instead of JSON.parse: most of a 1 MB Coinbase body is far from the price, and this runs on the event loop of the API.
 * cov = share of price reached on the shorter side (≥ the range when the rows go past it). null when empty or crossed.
 */
export function exactBook(txt, ct = 1) {
  const start = (key) => { const i = txt.indexOf(`"${key}"`), j = i < 0 ? -1 : txt.indexOf('[', i); return j < 0 ? txt.length : j + 1; };
  const at = { bids: start('bids'), asks: start('asks') };
  const first = (key) => { ROW.lastIndex = at[key]; return +(ROW.exec(txt)?.[1]); };
  const bb = first('bids'), ba = first('asks');
  if (!(bb > 0 && ba > bb)) return null;
  const mid = (bb + ba) / 2;
  let cov = Infinity;
  const side = (key) => {
    const out = [];
    let far = 0;
    ROW.lastIndex = at[key];
    for (let m; (m = ROW.exec(txt));) {
      const p = +m[1], z = +m[2] * ct;
      far = Math.abs(p / mid - 1);
      if (far > REACH) break;
      if (z > 0) out.push([p, p, z * p]);
    }
    cov = Math.min(cov, far);
    return out;
  };
  const bids = side('bids'), asks = side('asks');
  return { mid, cov, bids, asks };
}

const tick = (p, sig) => 10 ** (+p.toExponential().split('e')[1] - sig + 1);

/**
 * Stitch Hyperliquid books of falling resolution ([{sig, levels:[bids, asks]}], finest first). A bid level at p holds the
 * orders in [p, p+tick), an ask level those in (p-tick, p]. Where a coarse level reaches past the finer book, only its
 * remainder (its size minus the finer levels inside it) counts, spread evenly over the part the finer book does not show.
 */
export function hlBook(books) {
  const b0 = books[0]?.levels, bb = +b0?.[0]?.[0]?.px, ba = +b0?.[1]?.[0]?.px;
  if (!(bb > 0 && ba > bb)) return null;
  const mid = (bb + ba) / 2;
  const side = (i, s) => {            // s = -1 bids, 1 asks; d = distance from mid, so both sides read the same
    const out = [];
    let cover = 0;
    for (const { sig, levels } of books) {
      let far = cover;
      for (const l of levels?.[i] || []) {
        const p = +l.px, z = +l.sz, T = tick(s > 0 ? p * (1 - EPS) : p, sig), e = T * 1e-6;
        const d1 = s * (p - mid), d0 = Math.max(0, d1 - T);
        if (!(d1 > cover + e && z >= 0)) continue;
        let from = d0, sz = z;
        if (cover > d0 + e) { from = cover; for (const q of out) if (q[0] >= d0 - e && q[1] <= cover + e) sz -= q[2]; }
        far = Math.max(far, d1);
        if (sz > 0) out.push([from, d1, sz]);
      }
      cover = far;
    }
    return { cover, rows: out.map(([a, b, sz]) => { const lo = mid + (s > 0 ? a : -b), hi = mid + (s > 0 ? b : -a); return [lo, hi, sz * (lo + hi) / 2]; }) };
  };
  const b = side(0, -1), a = side(1, 1);
  return { mid, cov: Math.min(b.cover, a.cover) / mid, bids: b.rows, asks: a.rows };
}

/**
 * Add one venue book to `acc` (Map k → usd) on the reference scale. Venues trade up to ~0.1 % apart: orders that cross the
 * reference mid are counted at the mid, so bids stay below it and asks above. Wide pieces are spread by overlap.
 */
export function addBook(acc, book, mid, step, ratio = 1) {
  const min = mid * (1 - RANGE), max = mid * (1 + RANGE), k = (p) => Math.floor(p / step + 1e-6);
  const put = (i, v) => acc.set(i, (acc.get(i) || 0) + v);
  const add = (rows, cl) => {
    for (const [l, h, usd] of rows) {
      const lo = cl(l * ratio), hi = cl(h * ratio);
      if (hi < min || lo > max) continue;
      const k0 = k(lo), w = hi - lo;
      if (w <= step * 1e-6 || k(hi - step * 2e-6) <= k0) { put(k0, usd); continue; }
      for (let i = k0; i * step < Math.min(hi, max); i++) {
        const part = Math.min(hi, max, (i + 1) * step) - Math.max(lo, min, i * step);
        if (part > 0) put(i, usd * part / w);
      }
    }
  };
  const below = mid * (1 - EPS);
  add(book.bids, (p) => Math.min(p, below)); add(book.asks, (p) => Math.max(p, mid));
  return acc;
}

/** Map k → usd  ⇒  [k0, [thousand USD…]] or null. */
export function pack(m) {
  let a = Infinity, b = -Infinity;
  for (const [k, v] of m) if (v >= 500) { if (k < a) a = k; if (k > b) b = k; }
  if (a > b) return null;
  const out = new Array(b - a + 1);
  for (let i = a; i <= b; i++) out[i - a] = Math.round((m.get(i) || 0) / 1000);
  return [a, out];
}

/**
 * Bucket one venue book into the running snapshot { mid, venues: Map key → Map k → usd, reach } of a symbol, so the book itself
 * can be dropped. The first venue sets the reference mid. false = not usable.
 */
export function addVenue(snap, sym, k, book) {
  const cfg = SYMS[sym], conv = !!cfg.ratio && k !== 'hl';
  if (conv && !snap.mid) return false;                 // an ETF-quoted book has no market scale without Hyperliquid
  const mid = snap.mid || book.mid;
  if (!conv && Math.abs(book.mid / mid - 1) > MAX_OFF) return false;
  snap.mid = mid;
  snap.venues.set(k, addBook(new Map(), book, mid, cfg.step, conv ? mid / book.mid : 1));
  snap.reach[k] = Math.min(RANGE, book.cov);
  return true;
}
export const newSnap = () => ({ mid: 0, venues: new Map(), reach: {} });

const label = (k, cov) => `${VENUES[k].name} ±${+(cov * 100).toFixed(1)}%`;
const px = (p) => +p.toPrecision(7);
const sumKind = (venues, kind) => {
  const m = new Map();
  let any = false;
  for (const [k, v] of venues) if (VENUES[k].kind === kind) { any = true; for (const [i, usd] of v) m.set(i, (m.get(i) || 0) + usd); }
  return any ? pack(m) : null;
};
const venueList = (reach) => {
  const of = (kind) => Object.keys(VENUES).filter((k) => VENUES[k].kind === kind && reach[k] != null).map((k) => label(k, reach[k]));
  return { perp: of('perp'), spot: of('spot') };
};

/** Running 5-minute bucket of one symbol. */
export class Bucket {
  constructor(t) { this.t = t; this.n = 0; this.mid = 0; this.v = new Map(); }
  add(snap) {
    this.n++; this.mid += snap.mid;
    for (const [k, m] of snap.venues) {
      let a = this.v.get(k);
      if (!a) this.v.set(k, a = { n: 0, m: new Map() });
      a.n++;
      for (const [i, usd] of m) a.m.set(i, (a.m.get(i) || 0) + usd);
    }
  }
  col() {
    const avg = new Map();
    for (const [k, a] of this.v) { const m = new Map(); for (const [i, usd] of a.m) m.set(i, usd / a.n); avg.set(k, m); }
    return [this.t, px(this.mid / this.n), sumKind(avg, 'perp'), sumKind(avg, 'spot')];
  }
}

// ---------------------------------------------------------------- fetch
const FETCH = {
  bnf: async (get, c) => exactBook(await get(`${FAPI}/depth?symbol=${c.bnf}&limit=1000`)),
  bns: async (get, c) => exactBook(await get(`${SPOT}/depth?symbol=${c.bns}&limit=5000`)),
  okx: async (get, c) => exactBook(await get(`${OKX}/books-full?instId=${c.okx}&sz=5000`), c.ct),
  cb: async (get, c) => exactBook(await get(`${CB}/products/${c.cb}/book?level=2`)),
  // one missing resolution = no Hyperliquid this minute: a book with a hole would drag the average down
  hl: async (get, c) => {
    const books = [];
    let out = null;
    for (const sig of [5, 4, 3, 2]) {
      if (sig === 2 && out && out.cov >= RANGE) break;
      const j = JSON.parse(await get(HL, { body: JSON.stringify({ type: 'l2Book', coin: c.hl, nSigFigs: sig }) }));
      if (!Array.isArray(j?.levels)) return null;
      books.push({ sig, levels: j.levels }); out = hlBook(books);
    }
    return out;
  },
};
const blocked = (e) => [403, 418, 429, 451].includes(e?.status);

/** One symbol's snapshot, venue after venue: at most one raw book is in memory and the event loop is free between them. */
async function snapshot(ctx, rt, sym, t0, fails, notes) {
  const cfg = SYMS[sym], snap = newSnap();
  const get = async (url, opt = {}) => {
    if (ctx.now() - t0 > DEADLINE_MS) throw new Error('out of time');
    // no retry inside the minute: the next snapshot is the retry, and hammering a 429 gets the server IP banned
    return ctx.get(url, { as: 'text', timeoutMs: REQ_MS, retries: 0, ...opt });
  };
  for (const v of Object.keys(VENUES)) {
    // a dead venue must not eat the time of the others: two failures and it is skipped for the rest of the minute
    if (!cfg[v] || rt.pause[v] > t0 || fails[v] >= 2) continue;
    try {
      const b = await FETCH[v](get, cfg);
      if (!b || !addVenue(snap, sym, v, b)) notes.push(`${v} ${sym} ${b ? 'not used' : 'bad book'}`);
    } catch (e) {
      fails[v] = (fails[v] || 0) + 1;
      if (blocked(e)) rt.pause[v] = t0 + PAUSE_MS;
      notes.push(`${v} ${sym} ${String(e.message).slice(0, 60)}`);
    }
  }
  return snap.mid ? snap : null;
}

// ---------------------------------------------------------------- job
const newDay = (date) => ({ date, cols: [], reach: {} });

/** Today's file back into memory after a restart (a file with another step cannot be continued). */
export function loadDay(f, date, step) {
  const d = newDay(date);
  if (!f || f.tf !== TF || f.step !== step || !Array.isArray(f.cols)) return d;
  d.cols = f.cols.filter((c) => Array.isArray(c) && c[0] > 0 && ymd(c[0] * 1000) === date).sort((a, b) => a[0] - b[0]);
  for (const kind of ['perp', 'spot']) for (const s of f.venues?.[kind] || []) {
    const m = /^(.+) ±([\d.]+)%$/.exec(s), k = m && Object.keys(VENUES).find((x) => VENUES[x].name === m[1] && VENUES[x].kind === kind);
    if (k) d.reach[k] = m[2] / 100;
  }
  return d;
}

export async function run(ctx, rt) {
  const t0 = ctx.now(), date = ymd(t0), sec = Math.floor(t0 / 1000), bt = sec - sec % TF, notes = [];
  const done = [], fails = {};
  for (const v of Object.keys(VENUES)) if (rt.pause[v] > t0) notes.push(`${v} paused`);
  for (const [sym, cfg] of Object.entries(SYMS)) {
    const snap = await snapshot(ctx, rt, sym, t0, fails, notes);
    if (!snap) { done.push(`${sym} –`); continue; }
    const st = (rt.sym[sym] ||= { day: null, bucket: null });
    if (st.day?.date !== date) st.day = loadDay(await ctx.read(`${dir(sym)}/${date}.json`, null), date, cfg.step);
    if (st.bucket?.t !== bt) st.bucket = new Bucket(bt);
    st.bucket.add(snap);
    const col = st.bucket.col(), { cols, reach } = st.day, last = cols[cols.length - 1];
    if (!last || last[0] < bt) cols.push(col);
    // after a restart inside a bucket the stored column may hold a side that has not answered since
    else if (last[0] === bt) cols[cols.length - 1] = [bt, col[1], col[2] || last[2], col[3] || last[3]];
    Object.assign(reach, snap.reach);
    await ctx.write(`${dir(sym)}/live.json`, { u: t0, tf: 60, step: cfg.step, venues: venueList(snap.reach), col: [sec - sec % 60, px(snap.mid), sumKind(snap.venues, 'perp'), sumKind(snap.venues, 'spot')] });
    await ctx.write(`${dir(sym)}/${date}.json`, { u: t0, tf: TF, step: cfg.step, venues: venueList(reach), cols });
    const n = (kind) => [...snap.venues.keys()].filter((k) => VENUES[k].kind === kind).length;
    done.push(`${sym} ${n('perp')}p${cfg.bns ? `+${n('spot')}s` : ''}`);
  }
  if (rt.pruned !== date) {
    rt.pruned = date;
    for (const sym of Object.keys(SYMS)) await ctx.store.prune(dir(sym), KEEP_DAYS, t0);
  }
  if (done.every((s) => s.endsWith('–'))) throw new Error(`no book: ${notes.join('; ')}`);
  return done.join(' ') + (notes.length ? ` · ${notes.join('; ')}` : '');
}

export const newState = () => ({ sym: {}, pause: {}, pruned: '' });

export function jobs() {
  const rt = newState();
  // aligned to the clock so that every 5-minute bucket gets five snapshots
  return [{ key: 'hub_depth', everyMs: 60_000, alignMs: 60_000, offsetMs: 8000, timeoutMs: 45_000, run: (ctx) => run(ctx, rt) }];
}
