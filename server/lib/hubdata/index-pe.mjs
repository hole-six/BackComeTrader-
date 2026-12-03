// Hub data job "index-pe": index P/E history for the chart hub Analysis tab (P/E card, macro pages) and the chart's
// P/E valuation sub-pane. Contract: src/api/hub.md "Analysis, News, Real estate" -> "Static JSON our server writes".
// Schedule: daily after 19:20 ICT (the browser fetches with ?d=<dayKey>, which rolls over at 12:45 UTC).
//
// Writes (public /data root):
//   analysis/index-pe/summary.json  { updated, items: [{ key, metric, name, source, source_url, basis, proxy, freq, via?,
//                                      stats: { last, last_date, first_date, n_months, mean10, std10, pct10 } }] }
//   analysis/index-pe/<key>.json    { ...same header, updated, data: [{ time: "YYYY-MM-DD", pe }] } ascending, deduped
//                                   (ndx also carries `coverage` in its header and `cov` = % of constituents per point)
//
// Sources (keyless, probed from the VPS 2026-12-03):
//   vnindex, vn30   VNDirect finfo ratios (PRICE_TO_EARNINGS, daily since 2017-12). Same UA as the market relay.
//   sp500           Robert Shiller "ie_data" monthly: P/E = price / trailing 12-month reported earnings.
//   sp500_cape      Shiller CAPE (PE10). Both read from the datasets/s-and-p-500 CSV mirror of ie_data on GitHub
//                   (www.multpl.com refuses connections from the VPS; the Yale .xls needs an XLS parser).
//   ndx             no free published Nasdaq-100 P/E series exists, so we COMPUTE an aggregate one (proxy: true), see
//                   "Nasdaq-100 aggregate P/E" below: constituents from api.nasdaq.com (keyless JSON, needs a browser UA;
//                   the default UA times out from the VPS), annual net income + share counts from the US EDGAR job's
//                   private cache (ctx.cache us-fund/<SYM>.json, written by us-stocks.mjs), month-end closes from
//                   ctx.market (Yahoo via our relay). Skipped (previous item kept) while that cache is not populated.
// Omitted on purpose (the page simply leaves the row out):
//   jp225           indexes.nikkei.co.jp answers 403 to the VPS IP (rechecked 2026-12-03: PER archive page, the
//                   historical CSV path and the homepage, browser and plain UAs). Nikkei has no other official index-data
//                   host (www.nikkei.com is the news site). JPX publishes a monthly "Average PER and PBR" .xlsx for the
//                   TSE markets (reachable from the VPS), but that is not the Nikkei 225 and needs an XLSX parser.
//   dax             no genuinely free published DAX P/E series: Deutsche Börse / STOXX (Qontigo) publish P/E only in
//                   single-date factsheets (PDF) and licensed data; Bundesbank / Destatis / ECB series carry index
//                   levels, not P/E. Computing it would need non-EDGAR (IFRS) filings, which we do not use.
//
// Failure rules: a key whose upstream fails or fails validation keeps its previous <key>.json and its previous summary
// item; the others are still written. The job then throws (after writing) so the scheduler logs it and retries.
import { stats10 } from '../../integrations/hub-analysis.mjs';

export const DIR = 'analysis/index-pe';
const DAY = 86_400_000;
const VN_UA = 'Mozilla/5.0 (compatible; chart-relay/1.0)';
const SHILLER_CSV = 'https://raw.githubusercontent.com/datasets/s-and-p-500/main/data/data.csv';

const vnUrl = (code) => `https://api-finfo.vndirect.com.vn/v4/ratios?q=code:${code}~ratioCode:PRICE_TO_EARNINGS&sort=reportDate:desc&size=10000&fields=reportDate,value`;

const VN_HEAD = { source: 'VNDirect (finfo)', source_url: 'https://www.vndirect.com.vn/', proxy: false, freq: 'daily' };
const SHILLER_HEAD = { source: 'Robert Shiller, Online Data (ie_data)', source_url: 'http://www.econ.yale.edu/~shiller/data.htm', proxy: false, freq: 'monthly', via: 'github.com/datasets/s-and-p-500 (CSV mirror of ie_data)' };

const NDX_HEAD = {
  source: 'BackComTrader computation from SEC EDGAR filings + exchange prices', source_url: 'https://www.sec.gov/edgar', proxy: true, freq: 'monthly',
  basis: 'Aggregate P/E computed by BackComTrader, not an official index figure: sum of market caps / sum of latest fiscal-year net ' +
    'income (10-K, SEC EDGAR; losses included) over the current Nasdaq-100 constituents, at each month-end close (last point: latest ' +
    'close). A 10-K counts only from its filing date (fiscal year end + 90 days when the filing date is not cached), so there is ' +
    'no look-ahead (except that restated figures replace the original ones). Shares: the diluted weighted average of that fiscal year, ' +
    'split-adjusted (the latest cover-page count after the last 10-K). One count per company: share classes (e.g. GOOGL/GOOG) ' +
    'are not added twice and every class is valued at the price of the listed class. Companies without EDGAR 10-K data (foreign ' +
    '20-F/40-F filers) or with missing data that month are skipped; a month needs >= 85 % of the listed constituents. ' +
    'Survivorship bias: past months use the current constituents, not the historical index membership.',
};

/** Series definitions, in the page's display order. `group` shares one upstream fetch. maxAgeDays = staleness limit. */
export const SERIES = [
  { key: 'vnindex', metric: 'pe', name: 'VN-Index', ...VN_HEAD, basis: 'Trailing 12-month P/E of the VN-Index (VNDirect finfo ratio PRICE_TO_EARNINGS)', group: 'vn:VNINDEX', maxAgeDays: 15 },
  { key: 'vn30', metric: 'pe', name: 'VN30', ...VN_HEAD, basis: 'Trailing 12-month P/E of the VN30 index (VNDirect finfo ratio PRICE_TO_EARNINGS)', group: 'vn:VN30', maxAgeDays: 15 },
  { key: 'sp500', metric: 'pe', name: 'S&P 500', ...SHILLER_HEAD, basis: 'Monthly average price / trailing 12-month reported earnings (Shiller ie_data, via the datasets/s-and-p-500 CSV mirror)', group: 'shiller', col: 'pe', maxAgeDays: 270 },
  { key: 'sp500_cape', metric: 'cape', name: 'S&P 500 CAPE', ...SHILLER_HEAD, basis: 'Cyclically adjusted P/E: real price / 10-year average real earnings (Shiller PE10, via the datasets/s-and-p-500 CSV mirror)', group: 'shiller', col: 'cape', maxAgeDays: 270 },
  { key: 'ndx', metric: 'pe', name: 'Nasdaq-100', ...NDX_HEAD, group: 'ndx', maxAgeDays: 40 },
];

const HEADER_KEYS = ['key', 'metric', 'name', 'source', 'source_url', 'basis', 'proxy', 'freq', 'via'];
const header = (s) => Object.fromEntries(HEADER_KEYS.filter((k) => s[k] !== undefined).map((k) => [k, s[k]]));
const round = (v, d = 4) => Math.round(v * 10 ** d) / 10 ** d;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Sort ascending, dedupe dates (last one wins), drop non-positive / non-finite values. */
export function cleanRows(rows) {
  const by = new Map();
  for (const r of rows) {
    const pe = Number(r.pe);
    if (!r.time || !DATE_RE.test(r.time) || !Number.isFinite(pe) || pe <= 0) continue;
    by.set(r.time, round(pe));
  }
  return [...by.keys()].sort().map((time) => ({ time, pe: by.get(time) }));
}

/** VNDirect finfo payload -> rows. Throws on an empty / malformed payload. */
export function parseVn(j) {
  if (!j || !Array.isArray(j.data) || !j.data.length) throw new Error('VNDirect: empty or malformed payload');
  return cleanRows(j.data.map((r) => ({ time: String(r.reportDate || '').slice(0, 10), pe: r.value })));
}

/** Simple CSV line split (the Shiller mirror has no quoted fields; quotes are stripped anyway). */
function splitCsv(line) { return line.split(',').map((c) => c.trim().replace(/^"|"$/g, '')); }

/** Shiller CSV mirror -> { pe: rows, cape: rows }. Months with an empty Earnings (or PE10) cell are skipped per series. */
export function parseShiller(text) {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error('Shiller CSV: empty');
  const head = splitCsv(lines[0]).map((h) => h.toLowerCase());
  const iD = head.indexOf('date'), iP = head.indexOf('sp500'), iE = head.indexOf('earnings'), iC = head.indexOf('pe10');
  if (iD < 0 || iP < 0 || iE < 0 || iC < 0) throw new Error('Shiller CSV: unexpected header ' + lines[0].slice(0, 120));
  const pe = [], cape = [];
  for (let i = 1; i < lines.length; i++) {
    const c = splitCsv(lines[i]);
    const m = /^(\d{4})[-./](\d{1,2})/.exec(c[iD] || ''); if (!m) continue;
    const time = `${m[1]}-${m[2].padStart(2, '0')}-01`;
    const p = c[iP] === '' ? NaN : Number(c[iP]), e = c[iE] === '' ? NaN : Number(c[iE]), k = c[iC] === '' ? NaN : Number(c[iC]);
    if (Number.isFinite(p) && Number.isFinite(e) && e > 0) pe.push({ time, pe: p / e });
    if (Number.isFinite(k)) cape.push({ time, pe: k });
  }
  return { pe: cleanRows(pe), cape: cleanRows(cape) };
}

/** Throws unless the series spans >= 24 months and its last point is fresh enough. */
export function checkSeries(s, rows, nowMs) {
  const months = new Set(rows.map((r) => r.time.slice(0, 7))).size;
  if (months < 24) throw new Error(`${s.key}: only ${months} months of data`);
  const last = rows[rows.length - 1].time, age = (nowMs - Date.parse(last + 'T00:00:00Z')) / DAY;
  if (!(age < s.maxAgeDays)) throw new Error(`${s.key}: last point ${last} is ${Math.round(age)} days old (limit ${s.maxAgeDays})`);
  if (age < -2) throw new Error(`${s.key}: last point ${last} is in the future`);
}

async function fetchGroup(ctx, group) {
  if (group.startsWith('vn:')) {
    const j = await ctx.net.json(vnUrl(group.slice(3)), { timeoutMs: 30000, headers: { 'User-Agent': VN_UA, Accept: 'application/json' } });
    return { rows: parseVn(j) };
  }
  if (group === 'shiller') return parseShiller(await ctx.net.text(SHILLER_CSV, { timeoutMs: 30000 }));
  if (group === 'ndx') return buildNdx(ctx);
  throw new Error('unknown group ' + group);
}

/** @param {{store, net, now: Function, log?: object}} ctx */
export async function build(ctx) {
  const now = ctx.now ? ctx.now() : Date.now(), updated = new Date(now).toISOString(), log = ctx.log || console;
  const prev = await ctx.store.readJson(`${DIR}/summary.json`, null);
  const prevItems = new Map(((prev && prev.items) || []).filter((it) => it && it.key).map((it) => [it.key, it]));
  const groups = new Map(), errors = {}, items = [], info = { written: [], kept: [], errors };
  for (const s of SERIES) {
    let item = null;
    try {
      if (!groups.has(s.group)) groups.set(s.group, fetchGroup(ctx, s.group).catch((e) => ({ error: e })));
      const g = await groups.get(s.group);
      if (g.error) throw g.error;
      const rows = g[s.col || 'rows'];
      if (!rows || !rows.length) throw new Error(`${s.key}: no rows`);
      checkSeries(s, rows, now);
      const stats = stats10(rows);
      if (!stats) throw new Error(`${s.key}: no positive values`);
      const head = g.extra ? { ...header(s), ...g.extra } : header(s);
      await ctx.store.writeJson(`${DIR}/${s.key}.json`, { ...head, updated, stats, data: rows }, {
        validate: (o) => Array.isArray(o.data) && o.data.length >= 24 && o.data.every((r) => DATE_RE.test(r.time) && r.pe > 0 && Number.isFinite(r.pe)),
      });
      item = { ...head, stats };
      info.written.push(s.key);
      info[s.key] = { n: rows.length, last: stats.last, last_date: stats.last_date, ...(g.extra && g.extra.coverage ? { coverage: g.extra.coverage.count_pct } : {}) };
    } catch (e) {
      errors[s.key] = String(e.message || e);
      log.warn?.(`[hubdata] index-pe ${s.key}: ${errors[s.key]}`);
      item = prevItems.get(s.key) || null;
      if (item) info.kept.push(s.key);
    }
    if (item) items.push(item);
  }
  groups.clear();
  if (info.written.length) { // nothing fresh -> leave the previous summary exactly as it was
    await ctx.store.writeJson(`${DIR}/summary.json`, { updated, items }, {
      validate: (o) => o.items.length > 0 && o.items.every((it) => it.key && it.stats && Number.isFinite(it.stats.last)),
    });
  }
  const failed = Object.keys(errors);
  if (failed.length) {
    const err = new Error(`index-pe: ${failed.length} of ${SERIES.length} series failed (${failed.map((k) => `${k}: ${errors[k]}`).join('; ')})`);
    err.info = info;
    throw err;
  }
  return info;
}

// ============================== Nasdaq-100 aggregate P/E (key ndx, proxy) ==============================
// P/E(month) = Σ price × shares / Σ net income over the constituents covered that month (see NDX_HEAD.basis).
// Inputs per company (us-fund/<SYM>.json, us-stocks.mjs extractFundamentals): ends[] (fiscal year ends, ascending),
// series.ni[] and series.dilShares[] aligned with ends, shares (latest cover-page / diluted count), optional filed[]
// (10-K filing dates aligned with ends; when absent a 10-K counts from its fiscal year end + 90 days).
export const NDX_URL = 'https://api.nasdaq.com/api/quote/list-type/nasdaq100';
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const NDX_LIST_CACHE = 'index-pe/ndx-constituents.json';
/** Second listed share class -> the class the EDGAR cache is keyed by (one company, counted once). */
export const SHARE_CLASS = { GOOG: 'GOOGL', FOXA: 'FOX', NWS: 'NWSA', 'BRK.A': 'BRK.B' };
const NDX_MIN_COV = 0.85, FILE_LAG_DAYS = 90, MAX_FY_AGE_DAYS = 730;

/** api.nasdaq.com list-type payload -> [{s, mc}] (mc in USD from the list, used only for weight coverage). */
export function parseNdxList(j, minRows = 90) {
  const rows = j && j.data && j.data.data && j.data.data.rows;
  if (!Array.isArray(rows) || rows.length < minRows) throw new Error(`Nasdaq-100 list: ${Array.isArray(rows) ? rows.length : 'no'} rows`);
  const out = [];
  for (const r of rows) {
    const s = String(r.symbol || '').trim().toUpperCase().replace('/', '.');
    if (!/^[A-Z]{1,5}(\.[A-Z])?$/.test(s)) continue;
    const mc = Number(String(r.marketCap || '').replace(/[^0-9.]/g, ''));
    out.push({ s, mc: mc > 0 ? mc : null });
  }
  if (out.length < minRows) throw new Error(`Nasdaq-100 list: only ${out.length} valid symbols`);
  return out;
}

/** Constituents: live list (cached on success), else the cached list. */
async function ndxConstituents(ctx, now) {
  try {
    const list = parseNdxList(await ctx.net.json(NDX_URL, { timeoutMs: 30000, headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' } }));
    if (ctx.cache) await ctx.cache.writeJson(NDX_LIST_CACHE, { at: new Date(now).toISOString(), list });
    return { list, at: new Date(now).toISOString(), cached: false };
  } catch (e) {
    const old = ctx.cache ? await ctx.cache.readJson(NDX_LIST_CACHE, null) : null;
    if (old && Array.isArray(old.list) && old.list.length) { (ctx.log || console).warn?.(`[hubdata] index-pe ndx: list refresh failed (${e.message}); using the cached list of ${old.at}`); return { list: old.list, at: old.at, cached: true }; }
    throw e;
  }
}

/** Constituent rows -> companies (share classes merged; weight = summed list market cap). */
export function ndxCompanies(list) {
  const syms = new Set(list.map((r) => r.s)), by = new Map();
  for (const r of list) {
    const key = SHARE_CLASS[r.s] && syms.has(SHARE_CLASS[r.s]) ? SHARE_CLASS[r.s] : r.s;
    const c = by.get(key) || { s: key, classes: [], w: 0 };
    c.classes.push(r.s); c.w += r.mc || 0;
    by.set(key, c);
  }
  return [...by.values()];
}

/** Split ratio implied by newer / older share counts: an integer split (>= 2:1) or reverse split, else 1. */
export function splitFactor(r) {
  if (!(r > 0)) return 1;
  if (r >= 1.8) { const k = Math.round(r); if (Math.abs(r - k) <= 0.08 * k) return k; }
  if (r <= 0.56) { const k = Math.round(1 / r); if (Math.abs(1 / r - k) <= 0.08 * k) return 1 / k; }
  return 1;
}

/** Diluted shares per fiscal year restated to today's share basis (Yahoo closes are split-adjusted). */
export function adjustShares(raw, current) {
  const vals = (raw || []).map((v) => (v > 1e6 ? v : null)); // under 1 M = a filer's scale error (same rule as us-stocks)
  const out = new Array(vals.length).fill(null);
  let F = 1, next = current > 1e6 ? current : null;
  for (let i = vals.length - 1; i >= 0; i--) {
    const v = vals[i]; if (v == null) continue;
    if (next != null) F *= splitFactor(next / v);
    out[i] = v * F; next = v;
  }
  return out;
}

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const addDays = (d, n) => iso(Date.parse(d + 'T00:00:00Z') + n * DAY);

/** Per-company view of the cached EDGAR fundamentals: [{avail, end, ni, shares}] by fiscal year, or null when unusable. */
export function fundYears(f) {
  if (!f || f.skip || !Array.isArray(f.ends) || !f.series || !Array.isArray(f.series.ni)) return null;
  const adj = adjustShares(f.series.dilShares, f.shares);
  const cur = f.shares > 1e6 ? f.shares : null, anyDil = adj.some((v) => v != null);
  const ys = f.ends.map((end, i) => {
    const filed = Array.isArray(f.filed) && DATE_RE.test(String(f.filed[i] || '')) ? String(f.filed[i]) : null;
    const ni = f.series.ni[i];
    return { end, avail: filed || addDays(end, FILE_LAG_DAYS), ni: ni == null || !Number.isFinite(+ni) ? null : +ni, shares: adj[i] ?? (anyDil ? null : cur) };
  });
  return { ys, cur, currentOnly: !anyDil && cur != null, hasFiled: Array.isArray(f.filed) };
}

/** Month-end closes from daily bars: Map 'YYYY-MM' -> {date, c}. */
export function monthCloses(bars) {
  const m = new Map();
  for (const b of bars || []) { if (!(b.c > 0)) continue; const d = iso(b.t * 1000); m.set(d.slice(0, 7), { date: d, c: b.c }); }
  return m;
}

/**
 * Pure aggregate. companies: [{s, w, fund: fundYears(...) | null, closes: Map | null}]. Returns {rows, coverage}.
 * A company is "listed" in a month when it has a close then (or has no price history at all: counted as missing).
 */
export function ndxAggregate(companies) {
  const months = new Set();
  for (const c of companies) if (c.closes) for (const k of c.closes.keys()) months.add(k);
  const rows = [];
  let last = null;
  for (const mk of [...months].sort()) {
    let date = '', listed = 0, covered = 0, mc = 0, ni = 0, wAll = 0, wCov = 0;
    const missing = [];
    for (const c of companies) {
      const px = c.closes && c.closes.get(mk);
      if (c.closes && c.closes.size && !px) continue; // not listed yet that month
      listed++; wAll += c.w || 0;
      if (px && px.date > date) date = px.date;
      let y = null;
      if (px && c.fund) for (const q of c.fund.ys) if (q.avail <= px.date) y = q; // latest 10-K already filed
      const fresh = y && (Date.parse(px.date) - Date.parse(y.end)) / DAY <= MAX_FY_AGE_DAYS;
      // after the last 10-K: the latest cover-page count (what the screener uses), else that fiscal year's diluted count
      const sh = !fresh ? null : y === c.fund.ys[c.fund.ys.length - 1] && c.fund.cur ? c.fund.cur : y.shares;
      if (!fresh || y.ni == null || !(sh > 0)) { missing.push(c.s); continue; }
      covered++; mc += px.c * sh; ni += y.ni; wCov += c.w || 0;
    }
    if (!listed || !date) continue;
    const cov = covered / listed;
    last = { date, listed, covered, cov, wAll, wCov, missing };
    if (cov >= NDX_MIN_COV && ni > 0) rows.push({ time: date, pe: round(mc / ni), cov: Math.round(cov * 1000) / 10 });
  }
  const coverage = last ? {
    companies: companies.length, listed: last.listed, covered: last.covered, count_pct: Math.round(last.cov * 1000) / 10,
    weight_pct: last.wAll ? Math.round(last.wCov / last.wAll * 1000) / 10 : null, as_of: last.date, missing: last.missing.sort(),
    min_count_pct: NDX_MIN_COV * 100,
  } : null;
  return { rows, coverage };
}

/** Fetch everything the aggregate needs; throws (ndx skipped, previous item kept) when the inputs are not there. */
export async function buildNdx(ctx) {
  const now = ctx.now ? ctx.now() : Date.now();
  if (!ctx.cache) throw new Error('ndx: no private cache (us-fund) in ctx');
  if (!ctx.market || typeof ctx.market.bars !== 'function') throw new Error('ndx: no market data source in ctx');
  const { list, at, cached } = await ndxConstituents(ctx, now);
  const companies = ndxCompanies(list);
  // fundamentals first (cheap, local): no point asking for 100 price histories when the EDGAR cache is not there yet
  let withFund = 0, earliest = null, currentOnly = 0, filedKnown = 0;
  for (const c of companies) {
    let f = null;
    for (const s of [c.s, ...c.classes]) { f = await ctx.cache.readJson(`us-fund/${s}.json`, null); if (f) break; }
    c.fund = fundYears(f);
    if (!c.fund || !c.fund.ys.length) { c.fund = null; continue; }
    withFund++; if (c.fund.currentOnly) currentOnly++; if (c.fund.hasFiled) filedKnown++;
    const a = c.fund.ys[0].avail; if (!earliest || a < earliest) earliest = a;
  }
  if (withFund < companies.length * NDX_MIN_COV) throw new Error(`ndx: EDGAR cache (us-fund) covers ${withFund}/${companies.length} constituents (needs ${Math.round(NDX_MIN_COV * 100)} %); skipped this run`);
  // daily bars back to the first usable 10-K (+ a margin), one company at a time (4 in flight), reduced to month-ends at once
  const days = Math.max(60, (now - Date.parse(earliest + 'T00:00:00Z')) / DAY);
  const limit = Math.min(5000, Math.ceil(days * 252 / 365) + 40);
  let priced = 0, i = 0;
  const worker = async () => {
    while (i < companies.length) {
      const c = companies[i++];
      if (!c.fund) { c.closes = null; continue; }
      try { const r = await ctx.market.bars('US:' + c.s, '1d', { limit }); c.closes = monthCloses(r && r.bars); if (c.closes.size) priced++; } catch { c.closes = null; }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  const { rows, coverage } = ndxAggregate(companies);
  if (!rows.length) throw new Error(`ndx: no month reaches ${Math.round(NDX_MIN_COV * 100)} % coverage (latest ${coverage ? coverage.count_pct : 0} %)`);
  Object.assign(coverage, { with_fundamentals: withFund, priced, current_shares_only: currentOnly, filing_dates: filedKnown ? 'cached' : 'fiscal year end + 90 days', list_date: at, list_cached: cached });
  return { rows, extra: { coverage } };
}
