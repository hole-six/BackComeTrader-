// Chart hub "Phân tích / Analysis" tab — server data jobs, documented STUB (not wired into jobs.mjs or any route yet).
// OWNER: hub module analysis-news-bds. Contract: src/api/hub.md "Analysis, News, Real estate". Keys: docs/KEYS.md
// "Chart hub Analysis / News / Real-estate data".
//
// What works TODAY without a server (assets/js/pages/hub-analysis.js):
//   - Crypto fundamentals screener + compare: DefiLlama lite/protocols2 + overview/fees (revenue, holders revenue) and
//     CoinGecko simple/price, all keyless with CORS open, computed in the browser (P/E = mcap ÷ 1y revenue,
//     real yield = holders revenue ÷ mcap). A server cache (/data/analysis/crypto.json) is preferred when present.
//   - Macro data panel: alternative.me Fear & Greed, World Bank GDP/CPI, chart quotes (Hyperliquid/Binance).
//   - Every formula (index P/E statistics, screener filters, DCF, verdicts, watchlists, CSV) runs client-side.
//
// What needs THIS server (static JSON the browser reads; a missing file shows an honest empty state):
//   /data/analysis/index-pe/summary.json + /data/analysis/index-pe/<key>.json   daily after 19:20 ICT (keyless sources,
//        no CORS): Shiller "ie_data" (S&P 500 P/E + CAPE, monthly), Nikkei Indexes PER archive, VN-Index/VN30 P/E from a
//        VN statistics source. Nasdaq 100 / DAX need an index-data licence (INDEX_PE_PROVIDER) or are omitted.
//   /data/analysis/us-stocks.json            weekly: SEC EDGAR companyfacts (keyless, needs SEC_USER_AGENT) + EOD prices
//   /data/analysis/us-index.json             reduced index (s, n, sector, p, iv, mc, pe) used when us-stocks.json is missing
//   /data/analysis/us/<SYM>.json             weekly, same EDGAR job: { s, n, desc (our own words), years: [4], series: { rev, ni, fcf,
//        capex, equity, buyback (raw sign; the page flips it), gm, om, nm, roe } } (USD; percentages as numbers)
//   /data/analysis/macro.json                daily: FRED CSV series (keyless; FRED_API_KEY optional for the JSON API)
//   /data/analysis/crypto.json               hourly (optional cache of the browser computation)
//   /data/analysis/vn-stocks.json, vn-prices.json (90 s), vn-tick.json (15 s, VN hours only)
//        LICENSED: VN financial statements + intraday quotes (VN_DATA_PROVIDER + VN_DATA_API_KEY, or SSI FastConnect).
//   /data/analysis/vn/<SYM>.json             LICENSED, daily: { s, n, ex, ind, profile (our own words), p, ref, vol, hi, lo,
//        price_ts, years: [15], partial, series: { rev, np, eps, fcf, mc, gm, icr, roe, roic, eq, sh, de, payout, dy, dso,
//        dio, cr, at }, iv, dcfIn: { base, g1, r, gT, netcash, shares, method }, ratios: { years, rows: [[key, ...values]] } }
//   /data/analysis/vn-ohlc/<SYM>.json        daily: { bars: [[t, o, h, l, c, v]] } 5 years (VNDirect finfo daily, server cache)
//   /data/analysis/vn-news/<SYM>.json        10 min: { items: [{ title, url, source, ts, preview }] } (our RSS aggregator
//        filtered by ticker or company name; titles + links only)

export const meta = {
  provider: 'hub-analysis', name: 'Chart hub Analysis data jobs', kind: 'market-data', docs: 'src/api/hub.md',
  env: ['VN_DATA_PROVIDER', 'VN_DATA_API_KEY', 'SSI_CONSUMER_ID', 'SSI_CONSUMER_SECRET', 'SEC_USER_AGENT', 'FRED_API_KEY', 'INDEX_PE_PROVIDER', 'INDEX_PE_API_KEY'],
};

export const OUT_DIR = '/data/analysis';
export const INDEX_KEYS = ['vnindex', 'vn30', 'sp500', 'sp500_cape', 'ndx', 'jp225', 'dax'];
export const SOURCES = {
  shiller: { url: 'http://www.econ.yale.edu/~shiller/data/ie_data.xls', keys: ['sp500', 'sp500_cape'], freq: 'monthly', key: false },
  nikkei: { url: 'https://indexes.nikkei.co.jp/en/nkave/archives/data?list=per', keys: ['jp225'], freq: 'daily', key: false },
  fred: { url: 'https://fred.stlouisfed.org/graph/fredgraph.csv?id={id}', series: ['DFF', 'CPIAUCSL', 'DGS10', 'DTWEXBGS', 'DCOILWTICO'], key: false },
  edgar: { url: 'https://data.sec.gov/api/xbrl/companyfacts/CIK{cik10}.json', key: false, needs: 'SEC_USER_AGENT' },
  vnVendor: { providers: ['fiingroup', 'vietstock', 'ssi'], key: true, needs: 'VN_DATA_PROVIDER + VN_DATA_API_KEY' },
};
export const VN_HOURS = { days: [1, 2, 3, 4, 5], fromMin: 540, toMin: 905, tz: 'Asia/Ho_Chi_Minh' };

export class NotConfigured extends Error {
  constructor(what) { super(`${what}: not configured (see docs/KEYS.md "Chart hub Analysis / News / Real-estate data")`); this.code = 'not_configured'; this.status = 501; }
}

/** Which env vars each job is missing. Keyless jobs report only their non-secret config (e.g. the EDGAR User-Agent). */
export function status(env = process.env) {
  const has = (k) => Boolean(String(env[k] || '').trim());
  return {
    index_pe: { ok: true, keyless: ['sp500', 'sp500_cape', 'jp225', 'vnindex', 'vn30'], licensed: has('INDEX_PE_PROVIDER') && has('INDEX_PE_API_KEY') ? ['ndx', 'dax'] : [], missing: has('INDEX_PE_PROVIDER') ? [] : ['INDEX_PE_PROVIDER (optional: Nasdaq 100 / DAX)'] },
    us_stocks: { ok: has('SEC_USER_AGENT'), missing: has('SEC_USER_AGENT') ? [] : ['SEC_USER_AGENT'] },
    macro: { ok: true, missing: [] },
    vn_stocks: (() => { const keyOk = has('VN_DATA_API_KEY') || (has('SSI_CONSUMER_ID') && has('SSI_CONSUMER_SECRET')); const missing = []; if (!has('VN_DATA_PROVIDER')) missing.push('VN_DATA_PROVIDER'); if (!keyOk) missing.push('VN_DATA_API_KEY (or SSI_CONSUMER_ID + SSI_CONSUMER_SECRET)'); return { ok: !missing.length, missing }; })(),
  };
}

/** Daily cache key used by the browser (`?d=`): rolls over at 12:45 UTC, right after the 19:20 ICT build. */
export function dayKey(nowMs = Date.now()) { return Math.floor((nowMs - 12.75 * 3_600_000) / 86_400_000); }

/** Month-end statistics the summary carries for the 10-year window (same rule as the browser: population σ, midrank). */
export function stats10(rows) {
  const pos = rows.filter((r) => r.pe > 0); if (!pos.length) return null;
  const last = pos[pos.length - 1], cut = (Number(last.time.slice(0, 4)) - 10) + last.time.slice(4, 10);
  const me = []; let m = null;
  for (const r of pos) { if (r.time < cut) continue; const k = r.time.slice(0, 7); if (k === m) me[me.length - 1] = r; else { me.push(r); m = k; } }
  if (me.length < 24) return { last: last.pe, last_date: last.time, first_date: pos[0].time, n_months: me.length, mean10: null, std10: null, pct10: null };
  const v = me.map((r) => r.pe), n = v.length, mean = v.reduce((a, b) => a + b, 0) / n, std = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
  const below = v.filter((x) => x < last.pe).length, eq = v.filter((x) => x === last.pe).length;
  return { last: last.pe, last_date: last.time, first_date: pos[0].time, n_months: n, mean10: mean, std10: std, pct10: 100 * (below + eq / 2) / n };
}

/** Shape check for one VN screener row (what hub-analysis.js reads). */
export function validateVnRow(r) {
  const errs = [];
  if (!r || typeof r.s !== 'string' || !/^[A-Z0-9]{3,6}$/.test(r.s)) errs.push('s');
  for (const k of ['p', 'iv', 'mc', 'pe', 'pb', 'ps', 'ev', 'roe', 'roic', 'roa', 'nm', 'dy', 'yd', 'vol', 'de', 'rg', 'pg']) if (r && r[k] != null && !Number.isFinite(Number(r[k]))) errs.push(k);
  if (r && r.moat != null && !['wide', 'narrow', 'none', 'eroding'].includes(r.moat)) errs.push('moat');
  return errs;
}

export async function buildIndexPe() { throw new NotConfigured('index-pe job (fetch + parse not built yet; sources in SOURCES)'); }
export async function buildUsStocks(env = process.env) { if (!status(env).us_stocks.ok) throw new NotConfigured('us-stocks (SEC_USER_AGENT)'); throw new NotConfigured('us-stocks job (EDGAR parse + DCF inputs not built yet)'); }
export async function buildMacro() { throw new NotConfigured('macro job (FRED CSV fetch not built yet)'); }
export async function buildVnStocks(env = process.env) { if (!status(env).vn_stocks.ok) throw new NotConfigured('vn-stocks (licensed VN feed)'); throw new NotConfigured('vn-stocks job (vendor client not built yet)'); }
