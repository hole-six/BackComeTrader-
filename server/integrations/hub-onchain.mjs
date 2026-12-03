// Chart "Onchain" overlays: daily on-chain series for BTC and ETH, written as static JSON for assets/js/pages/chart-onchain.js.
//
//   hub/onchain/index.json               { v, updated, source, assets: { btc: { last, metrics: { <id>: {first, last, n, value} } }, eth } }
//   hub/onchain/<btc|eth>/<metric>.json   { v, asset, metric, updated, source, unit, cols, rows: [[YYYY-MM-DD, v (, v2)], ...] }
//
// Source (keyless): Coin Metrics Community API v4, one request per asset for the whole daily history (~4 MB BTC, ~3 MB ETH).
// Only metrics the community tier serves are used; everything else is computed here, per day, from data up to that day
// (no look-ahead, no forward fill):
//   mvrv     CapMVRVCur (market cap / realized cap)
//   rprice   realized price = (market cap / MVRV) / current supply                       USD
//   nupl     net unrealized profit/loss = 1 − 1 / MVRV                                   ratio (client shows %)
//   mvrvp    MVRV percentile vs every earlier day: 100·(below + ½·equal) / count, from the 365th valid day on
//   mvrvz    MVRV Z-score = (market cap − realized cap) / std-dev of market cap up to that day, from the 365th day on
//   nf       exchange net flow = FlowInExNtv − FlowOutExNtv                              coins (+ = into exchanges)
//   nfp      flow pressure 7D / 30D = 100 · net flow over N days / exchange balance the day before the window   %
//   res      exchange balance SplyExNtv                                                  coins
//   aa       active addresses AdrActCnt
//   hr       hash rate (BTC only) HashRate TH/s → EH/s
//   puell    Puell multiple (BTC only) = daily issuance USD / its 365-day average
// A metric file is written only when it has enough rows and a recent last day; otherwise the last good file stays.
// Scheduler: server/lib/hub-runtime.mjs via server/integrations/hub-jobs.mjs, every 6 h (Coin Metrics publishes once a day).

export const DIR = 'hub/onchain';
export const SOURCE = 'Coin Metrics Community';
const CM = 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics';
const DAY = 86_400_000, H = 3_600_000;
const BASE_METRICS = ['PriceUSD', 'CapMrktCurUSD', 'CapMVRVCur', 'SplyCur', 'AdrActCnt', 'FlowInExNtv', 'FlowOutExNtv', 'SplyExNtv', 'IssTotUSD'];

/** Metric catalogue: id → unit, assets, minimum rows for the file to be written. */
export const METRICS = {
  mvrv: { unit: 'ratio', assets: ['btc', 'eth'] },
  rprice: { unit: 'USD', assets: ['btc', 'eth'] },
  nupl: { unit: 'ratio', assets: ['btc', 'eth'] },
  mvrvp: { unit: '%', assets: ['btc', 'eth'] },
  mvrvz: { unit: 'z', assets: ['btc', 'eth'] },
  nf: { unit: 'coins', assets: ['btc', 'eth'] },
  nfp: { unit: '%', assets: ['btc', 'eth'], cols: ['d', 'p7', 'p30'] },
  res: { unit: 'coins', assets: ['btc', 'eth'] },
  aa: { unit: 'addresses', assets: ['btc', 'eth'] },
  hr: { unit: 'EH/s', assets: ['btc'] },
  puell: { unit: 'ratio', assets: ['btc'] },
};
export const ASSETS = ['btc', 'eth'];
const MIN_ROWS = 300, MAX_STALE_DAYS = 10, WARMUP = 365;

export function cmUrl(asset) {
  const m = BASE_METRICS.concat(asset === 'btc' ? ['HashRate'] : []);
  return `${CM}?assets=${asset}&metrics=${m.join(',')}&frequency=1d&page_size=10000`;
}

const num = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : +v);
const sig = (v, p = 6) => (v == null || !Number.isFinite(v) ? null : +v.toPrecision(p));

/** Coin Metrics rows → [{d: 'YYYY-MM-DD', day: epoch day, ...numbers}] ascending, one per day. Throws when malformed. */
export function parseCm(pages, asset) {
  const out = [];
  for (const j of pages) {
    if (!j || !Array.isArray(j.data)) throw new Error(`coinmetrics ${asset}: malformed response${j && j.error ? ' (' + (j.error.message || j.error.type) + ')' : ''}`);
    for (const r of j.data) {
      const d = String(r.time || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
      out.push({
        d, day: Math.round(Date.parse(d + 'T00:00:00Z') / DAY),
        price: num(r.PriceUSD), mcap: num(r.CapMrktCurUSD), mvrv: num(r.CapMVRVCur), sply: num(r.SplyCur), aa: num(r.AdrActCnt),
        fin: num(r.FlowInExNtv), fout: num(r.FlowOutExNtv), res: num(r.SplyExNtv), iss: num(r.IssTotUSD), hr: num(r.HashRate),
      });
    }
  }
  out.sort((a, b) => a.day - b.day);
  return out.filter((r, i) => i === out.length - 1 || out[i + 1].day !== r.day);
}

/** Binary search: first index in sorted `a` with a[i] >= v (lo) or > v (hi). */
function bound(a, v, upper) {
  let lo = 0, hi = a.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (upper ? a[m] <= v : a[m] < v) lo = m + 1; else hi = m; }
  return lo;
}

/** Sum of xs over the N consecutive days ending at index i (null if any day is missing or not consecutive). */
function windowOk(rows, i, n, f) {
  if (i - n + 1 < 0) return null;
  let s = 0;
  for (let k = i - n + 1; k <= i; k++) {
    const v = f(rows[k]); if (v == null) return null;
    if (k > i - n + 1 && rows[k].day !== rows[k - 1].day + 1) return null;
    s += v;
  }
  return s;
}

/** All derived series for one asset: { <metric>: [[d, v (, v2)], ...] } (no look-ahead, no forward fill). */
export function derive(rows, asset) {
  const S = {}; for (const k of Object.keys(METRICS)) if (METRICS[k].assets.includes(asset)) S[k] = [];
  const sorted = []; let n = 0, mean = 0, m2 = 0; // MVRV history (percentile) + Welford on market cap (Z-score)
  const nf = (r) => (r.fin != null && r.fout != null ? r.fin - r.fout : null);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], d = r.d;
    if (r.mvrv > 0 && r.mcap > 0) {
      const rcap = r.mcap / r.mvrv;
      S.mvrv.push([d, sig(r.mvrv, 5)]);
      S.nupl.push([d, sig(1 - 1 / r.mvrv, 5)]);
      if (r.sply > 0) S.rprice.push([d, sig(rcap / r.sply)]);
      sorted.splice(bound(sorted, r.mvrv, false), 0, r.mvrv);
      n++; const dl = r.mcap - mean; mean += dl / n; m2 += dl * (r.mcap - mean);
      if (n >= WARMUP) {
        const below = bound(sorted, r.mvrv, false), eq = bound(sorted, r.mvrv, true) - below;
        S.mvrvp.push([d, +(100 * (below + 0.5 * eq) / n).toFixed(2)]);
        const sd = Math.sqrt(m2 / (n - 1));
        if (sd > 0) S.mvrvz.push([d, sig((r.mcap - rcap) / sd, 5)]);
      }
    }
    const f = nf(r);
    if (f != null) S.nf.push([d, sig(f)]);
    if (r.res != null && r.res > 0) S.res.push([d, sig(r.res)]);
    if (r.aa != null && r.aa > 0) S.aa.push([d, r.aa]);
    // flow pressure: N-day net flow as % of the exchange balance just before the window opens
    const p = [7, 30].map((N) => {
      const s = windowOk(rows, i, N, nf); const open = i - N >= 0 ? rows[i - N] : null;
      if (s == null || !open || !(open.res > 0) || open.day !== rows[i - N + 1].day - 1) return null;
      return +(100 * s / open.res).toFixed(4);
    });
    if (p[0] != null || p[1] != null) S.nfp.push([d, p[0], p[1]]);
    if (S.hr && r.hr > 0) S.hr.push([d, sig(r.hr / 1e6, 5)]);
    if (S.puell && r.iss > 0) {
      const s = windowOk(rows, i, WARMUP, (x) => (x.iss > 0 ? x.iss : null));
      if (s > 0) S.puell.push([d, sig(r.iss / (s / WARMUP), 5)]);
    }
  }
  return S;
}

async function fetchAsset(ctx, asset) {
  const pages = []; let url = cmUrl(asset);
  for (let p = 0; p < 4 && url; p++) {
    const j = await ctx.get(url, { timeoutMs: 90_000, retries: 2, backoffMs: 3000 });
    pages.push(j);
    const next = j && j.next_page_url;
    url = next && new URL(next).host === new URL(CM).host ? next : null;
  }
  return parseCm(pages, asset);
}

/** One full run. ctx: { get(url, opt) → JSON, write(rel, obj), read(rel, d), now(), log }. */
export async function run(ctx) {
  const now = ctx.now ? ctx.now() : Date.now(), log = ctx.log || console, updated = new Date(now).toISOString();
  const prev = (ctx.read ? await ctx.read(`${DIR}/index.json`, null) : null) || {};
  const index = { v: 1, updated, source: SOURCE, assets: {} };
  const out = { files: 0, skipped: [] };
  let anyAsset = false;
  for (const asset of ASSETS) {
    let rows;
    try { rows = await fetchAsset(ctx, asset); } catch (e) {
      log.warn?.(`[hub-data] onchain ${asset}: ${e.message}`);
      if (prev.assets && prev.assets[asset]) index.assets[asset] = prev.assets[asset]; // files on disk are unchanged
      out.skipped.push(asset); continue;
    }
    const S = derive(rows, asset);
    const meta = { last: null, metrics: {} };
    const keep = (prev.assets && prev.assets[asset] && prev.assets[asset].metrics) || {};
    for (const [id, list] of Object.entries(S)) {
      const last = list[list.length - 1];
      const stale = !last || (now - Date.parse(last[0] + 'T00:00:00Z')) / DAY > MAX_STALE_DAYS;
      if (list.length < MIN_ROWS || stale) { out.skipped.push(`${asset}/${id}`); if (keep[id]) meta.metrics[id] = keep[id]; continue; }
      const def = METRICS[id];
      await ctx.write(`${DIR}/${asset}/${id}.json`, { v: 1, asset, metric: id, updated, source: SOURCE, unit: def.unit, cols: def.cols || ['d', 'v'], rows: list });
      out.files++;
      meta.metrics[id] = { first: list[0][0], last: last[0], n: list.length, value: id === 'nfp' ? last.slice(1) : last[1] };
      if (!meta.last || last[0] > meta.last) meta.last = last[0];
    }
    if (Object.keys(meta.metrics).length) { index.assets[asset] = meta; anyAsset = true; }
  }
  if (!anyAsset) throw new Error('onchain: no asset produced data (kept the last good files)');
  await ctx.write(`${DIR}/index.json`, index);
  out.files++;
  return `files=${out.files}` + (out.skipped.length ? ` skipped=${out.skipped.join(',')}` : '');
}

export function jobs() {
  return [{ key: 'onchain', everyMs: 6 * H, file: `${DIR}/index.json`, timeoutMs: 5 * 60_000, run }];
}
