// Chart hub "Phân tích / Analysis" — Vietnamese stock FUNDAMENTALS, ticker news and corporate-action calendar
// (contract: src/api/hub.md "Static JSON our server writes"; consumers: assets/js/pages/hub-analysis.js VN screener
// `loadVn`/`vnRow`/`overlay`, VN ticker page `viewTicker` (VN_CHARTS, valuation card, ratios table, news panel) and
// assets/js/pages/hub-news.js calendar "VN events").
//
// Source: VNDirect finfo public API (https://api-finfo.vndirect.com.vn/v4/, keyless, unofficial; the same upstream family
// as our chart relay and ./vn-prices.mjs; public data, check its terms of use). Every request to that host from these jobs
// goes through ONE serialised pacer (default gap 1.1 s, env VND_GAP_MS, never below 1 s), so the jobs together never send
// more than one request per second. The User-Agent is the relay's ("Mozilla/5.0 (compatible; chart-relay/1.0)").
//
// Endpoints (exact templates; <S> = symbol, <Y> = current ICT year):
//   statements  /financial_statements?q=code:<S>~reportType:ANNUAL,QUARTER~modelType:<MODELS>~itemCode:<ITEMS>
//                 ~fiscalDate:gte:<Y-17>-01-01&sort=fiscalDate&size=10000&fields=itemCode,modelType,numericValue,fiscalDate,reportType
//               (one call per symbol: ~17 fiscal years + all quarters, only the item codes below; values in VND)
//   market      /ratios/latest?filter=ratioCode:OUTSTANDING_SHARES,PRICE_HIGHEST_CR_52W,PRICE_LOWEST_CR_52W,NMVOLUME_AVG_CR_10D
//                 &where=code:<S>&order=reportDate&fields=ratioCode,value          (taken as-is: share count, 52-week range,
//               10-day average volume; every valuation ratio is OUR math)
//   meta (bulk, weekly)  /stocks?q=type:STOCK~status:listed&size=3000&fields=code,floor,companyName,shortName,listedDate,indexCode
//                        /company_profiles?size=4000&fields=code,foundDate,employees   (vnSummary is NOT read)
//                        /industry_classification?size=1000&fields=industryCode,industryLevel,vietnameseName,codeList (ICB)
//   year-end closes (bulk, once per year)  /stock_prices?q=date:<YYYY-12-dd>&size=3000&fields=code,close
//               (last trading day of each year from 2013, the first year the feed has; raw close in thousands)
//   news        /news?q=tagCodes:<S>~locale:VN&size=30&sort=newsDate:desc
//   events      /events?q=effectiveDate:gte:<−7 d>~effectiveDate:lte:<+60 d>~locale:VN&size=3000&sort=effectiveDate:asc
//   prices      the bulk /stock_prices call of ./vn-prices.mjs (fetchBulk), else analysis/vn-prices.json
//
// Company form = the statement model set the symbol reports in (VNDirect `financial_models`, notes TT200/TT202,
// TT334 securities, TT49 banks, TT199 insurers): NON_FINANCE 1/2/3, SECURITIES 89/90/91, BANK 101/102/103,
// INSURANCE 411/412/413. Item codes read (from financial_models, verified 2026-12-03) are in ITEMS below.
//
// Units written (exactly what the page formats):
//   p, iv, ref, hi, lo, eps             VND (per share)            mc, rev, np, fcf, eq, dcfIn.base, dcfIn.netcash   tỷ đồng (bn VND)
//   roe, roic, roa, nm, gm, dy, payout, rg, pg   % as numbers (15.2 = 15.2 %)     pe, pb, ps, ev, de, icr, cr, at   plain ratios (×)
//   sh (series) million shares          dso, dio  days             vol  shares             yd  whole years
//   dcfIn.shares  BILLION shares (so that tỷ ÷ bn shares = VND per share: iv = (dcf3 + max(0, netcash)) / shares)
//
// Formulas (FY = fiscal year values; TTM = sum of the last 4 quarters when the newest quarter is after the last FY,
// else the last FY; B = newest balance sheet (quarter or FY); eq = parent equity = owners' equity − non-controlling
// interests; debt = short + long borrowings; cash = cash & equivalents; stInv = short-term financial investments):
//   mc     = p × shares / 1e9                     shares = OUTSTANDING_SHARES (as-is) else charter capital / 10 000
//   pe     = mc / np_TTM (np > 0)   pb = mc / eq_B (eq > 0)   ps = mc / rev_TTM   nm = np_TTM / rev_TTM × 100
//   ev     = (mc + debt_B − cash_B − stInv_B) / EBITDA_TTM, EBITDA = pretax + interest expense + depreciation (> 0)
//   roe    = np_TTM / eq_B × 100      roa = np_TTM / assets_B × 100
//   roic   = EBIT × (1 − t) / (owners' equity + debt − cash) × 100, EBIT = pretax + interest, t = tax / pretax in [0, 50 %]
//            else 20 % (VN CIT)
//   dy     = cash dividends paid (cash-flow statement, TTM) / mc × 100     yd = consecutive FYs up to the last one with
//            cash dividends paid ≥ 5 % of that year's profit (> 0 in a loss year)   de = debt_B / eq_B
//   fcf    = (OCF − capex) of the last FY > 0 (null for financials)
//   rg, pg = 5-year CAGR % of FY revenue / net profit: (v_L / v_L−5)^(1/5) − 1, both > 0, else null
//   vol    = 10-session average matched volume (analysis/vn-ohlc/<S>.json when present, else NMVOLUME_AVG_CR_10D, else
//            the last session's matched volume)
//   Per-year series (ticker page): mc = year-end close × charter-capital shares; eps = np / charter-capital shares;
//   gm = gross profit / revenue; icr = EBIT / interest expense; roe, roa, at use the average of opening and closing
//   balances (closing alone for the first year); payout = dividends paid / np; dy = dividends paid / year-end mc;
//   dso = trade receivables / revenue × 365; dio = inventories / COGS × 365; cr = current assets / current liabilities.
//   Banks: revenue = total operating income; gm, icr, roic, de, fcf, ev, dso, dio, cr, at = null (not meaningful).
//   Securities / insurers: gm, icr, roic, fcf, ev, dso, dio, at = null; de and cr kept.
//   The current partial year (quarters after the last December FY) is the last column, flagged `partial`: YTD flows,
//   newest balance sheet, mc at today's price; ratios that need a full year are null there.
//
// DCF rule (reference HUB-…-47: "FCF average 5 years, g1 from history, phase-2 fade, gT 3.5 %, discount by industry,
// shares from charter capital, net cash, MOS 30 %"), computed with the page's own dcf3 (5 years at g1, 5 years fading
// linearly to gT, Gordon terminal value, all discounted at r):
//   base    non-finance: mean FCF of the last 5 FYs (≥ 3 known, mean > 0) → method "FCF avg Ny"; else (FCF unreliable)
//           mean net profit of the last 5 FYs (≥ 3 known, mean > 0) → "NPAT avg Ny". Banks, securities, insurers:
//           always the NPAT average (FCF is meaningless when deposits/loans/margin books run through operating cash flow).
//   g1      min(3-year revenue CAGR, 3-year profit CAGR) (whichever exist), clamped to [0, cap by industry]
//           (G1_CAP: utilities 8 %, telecom 10 %, food/health 12 %, technology 18 %, else 15 %); none → 0
//   r       by ICB industry (R_BY_ICB2: utilities 10 %, staples/health/telecom 10.5 %, tech/retail 11 %, insurance 11.5 %,
//           banks/industrials/materials/energy 12 %, mining/construction 12.5 %, real estate/brokers 13 %; default 12 %)
//   gT      3.5 %
//   netcash non-finance: cash + short-term investments − debt (B); finance: null (the page adds it only when positive)
//   shares  current share count in billions
//   iv      (dcf3(base, g1, r, gT) + max(0, netcash)) / shares, VND/share — bit-for-bit the page's scenarioIvR at g1, r.
//   No base → iv = null, dcfIn = null and `noValReason` says why.
// Moat stays null (the page shows "—"). Profile = our own sentence from industry, exchange, listing year, founding year,
// employees and the last FY figures (never the upstream company summary).
//
// Jobs (wired in ./index.mjs):
//   buildFundamentals(ctx, {maxSymbols = 400, refreshDays = 7, budgetMs = 25 min, symbols?})  nightly, incremental:
//       universe = every STOCK of the bulk price call (~1 550); never-fetched symbols first (most traded first), then the
//       oldest beyond `refreshDays`; ≈ 2 requests per symbol (statements + market) + 3 weekly meta calls + year-end
//       closes once per year; progress in ctx.cache vn-fund/state.json, raw annual + quarterly series in
//       vn-fund/<S>.json, so a cut-short run resumes where it stopped. Writes analysis/vn/<S>.json for each refreshed symbol.
//   build(ctx)          daily, after the close: cached fundamentals + one bulk price call → analysis/vn-stocks.json (every
//                       symbol with ≥ 3 fiscal years and a price) and refreshed analysis/vn/<S>.json (price fields, mc).
//   buildNews(ctx, {perRun = 40})   every 30 min: round-robin over the ~150 most-traded symbols (+ VN30) →
//                       analysis/vn-news/<S>.json {items:[{title, url, source, ts, preview}]} (15 newest; titles + links;
//                       preview only for the issuer's own disclosures).
//   buildEvents(ctx)    hourly: one call → news/vn-events.json {events:[{ts, title, note, s}], updated}: dividends, bonus
//                       shares, rights issues, AGMs and record dates of the same liquid set, from 7 days ago to 60 days
//                       ahead; ts = the effective (ex-) date at 09:00 ICT; note is our own wording from the fields.
// Every payload is validated before writing; a malformed upstream answer throws and the last good file stays.
import { fetchBulk, latestPerCode, VND_UA, CODE_RE } from './vn-prices.mjs';

export const BASE = 'https://api-finfo.vndirect.com.vn/v4';
const DAY_MS = 86_400_000;
const ICT_MS = 7 * 3_600_000;
const ictDate = (ms) => new Date(ms + ICT_MS).toISOString().slice(0, 10);
const ictYear = (ms) => +ictDate(ms).slice(0, 4);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------- pacing: one request per second for the whole host ----------------
/** Serialised pacer: every run(fn) starts ≥ gapMs after the previous start, one at a time. */
export class Pacer {
  constructor({ gapMs = 1100, now = Date.now, sleep: sl = sleep } = {}) {
    this.gapMs = gapMs; this.now = now; this.sleep = sl;
    this.last = -Infinity; this.chain = Promise.resolve(); this.count = 0;
  }
  run(fn) {
    const p = this.chain.then(async () => {
      const wait = this.last + this.gapMs - this.now();
      if (wait > 0) await this.sleep(wait);
      this.last = this.now(); this.count++;
      return fn();
    });
    this.chain = p.catch(() => {});
    return p;
  }
}
const pacers = new WeakMap(); // ctx.net -> Pacer (shared by every job of this module)
export function pacerOf(ctx, opts = {}) {
  if (opts.pacer) return opts.pacer;
  if (ctx.vndPacer) return ctx.vndPacer;
  let p = pacers.get(ctx.net);
  if (!p) { p = new Pacer({ gapMs: Math.max(1000, +(ctx.env && ctx.env.VND_GAP_MS) || 1100) }); pacers.set(ctx.net, p); }
  return p;
}
async function vnd(ctx, path, opts = {}) {
  const url = BASE + path;
  const j = await pacerOf(ctx, opts).run(() => ctx.net.json(url, { headers: { 'User-Agent': VND_UA, Accept: 'application/json' }, timeoutMs: 30_000, retries: 1, backoffMs: opts.backoffMs ?? 3000 }));
  if (!j || !Array.isArray(j.data)) throw new Error(`vndirect ${path.split('?')[0]}: malformed answer`);
  return j.data;
}

// ---------------- statement items per company form ----------------
// key -> candidates [modelType, itemCode] (first non-null wins). Money in VND upstream, stored in tỷ (÷ 1e9).
const NF = {
  rev: [[2, 21001]], cogs: [[2, 22100]], gp: [[2, 23100]], pretax: [[2, 23800]], intExp: [[2, 22510]], tax: [[2, 22070]],
  np: [[2, 23000], [2, 23003]], npAll: [[2, 23003]], epsR: [[2, 23001]], da: [[3, 22230]], ocf: [[3, 32000]], capex: [[3, 32100]], div: [[3, 33600]],
  cash: [[1, 11100]], stInv: [[1, 11200]], recv: [[1, 11310]], inv: [[1, 11400]], ca: [[1, 11000]], cl: [[1, 13100]],
  ta: [[1, 12700]], eqTot: [[1, 14000]], nci: [[1, 14240]], cap: [[1, 14148], [1, 14110]], debtS: [[1, 13110]], debtL: [[1, 13340]],
};
export const FORMS = {
  // 21001 net sales · 22100 COGS · 23100 gross profit · 23800 pretax · 22510 of which interest expense · 22070 CIT ·
  // 23000 NPAT of the parent (23003 NPAT) · 22230 depreciation · 32000 net operating cash flow · 32100 purchases of
  // fixed assets · 33600 dividends paid · 11100 cash & equivalents · 11200 short-term financial investments ·
  // 11310 trade receivables · 11400 inventories · 11000 current assets · 13100 current liabilities · 12700 total assets ·
  // 14000 owners' equity · 14240 non-controlling interests · 14148 common shares (14110 paid-in capital) ·
  // 13110 short-term borrowings · 13340 long-term borrowings
  NON_FINANCE: { models: [1, 2, 3], map: NF },
  // 421701 total operating income · 23800 · 22070 · 23000 · 32000 · 32100 · 33600 · 12700 · 14000 · 14240 · 14110
  BANK: { models: [101, 102, 103], fin: true, map: {
    rev: [[102, 421701]], pretax: [[102, 23800]], tax: [[102, 22070]], np: [[102, 23000], [102, 23003]], npAll: [[102, 23003]], epsR: [[102, 23001]], nii: [[102, 421900]],
    ocf: [[103, 32000]], capex: [[103, 32100]], div: [[103, 33600]], ta: [[101, 12700]], eqTot: [[101, 14000]],
    nci: [[101, 14240]], cap: [[101, 14110]],
  } },
  // 21001 operating revenue · 22509 interest expense · 610006 purchases of fixed assets · rest as NON_FINANCE
  SECURITIES: { models: [89, 90, 91], fin: true, map: {
    rev: [[90, 21001]], pretax: [[90, 23800]], intExp: [[90, 22509]], tax: [[90, 22070]], np: [[90, 23000], [90, 23003]], npAll: [[90, 23003]], epsR: [[90, 23001]],
    da: [[91, 22230]], ocf: [[91, 32000]], capex: [[91, 610006]], div: [[91, 33600]], cash: [[89, 11100]], ca: [[89, 11000]],
    cl: [[89, 13100]], ta: [[89, 12700]], eqTot: [[89, 14000]], nci: [[89, 14240]], cap: [[89, 14110]],
    debtS: [[89, 13110]], debtL: [[89, 13340]],
  } },
  // 21001 net revenue · 600118 purchases of fixed assets · 600142 dividends paid · 13111 short-term loans · rest as above
  INSURANCE: { models: [411, 412, 413], fin: true, map: {
    rev: [[412, 21001]], pretax: [[412, 23800]], tax: [[412, 22070]], np: [[412, 23000], [412, 23003]], npAll: [[412, 23003]], epsR: [[412, 23001]], da: [[413, 22230]],
    ocf: [[413, 32000]], capex: [[413, 600118]], div: [[413, 600142], [413, 33600]], cash: [[411, 11100]], stInv: [[411, 11200]],
    recv: [[411, 11310]], ca: [[411, 11000]], cl: [[411, 13100]], ta: [[411, 12700]], eqTot: [[411, 14000]], nci: [[411, 14240]],
    cap: [[411, 14110]], debtS: [[411, 13111], [411, 13110]], debtL: [[411, 13340]],
  } },
};
const FLOW_KEYS = new Set(['rev', 'cogs', 'gp', 'pretax', 'intExp', 'tax', 'np', 'npAll', 'nii', 'da', 'ocf', 'capex', 'div']);
/** Bump when the extracted keys change: cached symbols of an older version are re-fetched first (≤ 400 per run). */
export const EXTRACT_V = 2;
export const MODELS = [...new Set(Object.values(FORMS).flatMap((f) => f.models))].sort((a, b) => a - b);
export const ITEMS = [...new Set(Object.values(FORMS).flatMap((f) => Object.values(f.map).flat().map((c) => c[1])))].sort((a, b) => a - b);
const FORM_OF_MODEL = new Map(Object.entries(FORMS).flatMap(([k, f]) => f.models.map((m) => [m, k])));

export function statementsPath(sym, nowMs) {
  return `/financial_statements?q=code:${sym}~reportType:ANNUAL,QUARTER~modelType:${MODELS.join(',')}~itemCode:${ITEMS.join(',')}` +
    `~fiscalDate:gte:${ictYear(nowMs) - 17}-01-01&sort=fiscalDate&size=10000&fields=itemCode,modelType,numericValue,fiscalDate,reportType`;
}
export const marketPath = (sym) => `/ratios/latest?filter=ratioCode:OUTSTANDING_SHARES,PRICE_HIGHEST_CR_52W,PRICE_LOWEST_CR_52W,NMVOLUME_AVG_CR_10D&where=code:${sym}&order=reportDate&fields=ratioCode,value`;
export const STOCKS_PATH = '/stocks?q=type:STOCK~status:listed&size=3000&fields=code,floor,companyName,shortName,listedDate,indexCode';
export const PROFILES_PATH = '/company_profiles?size=4000&fields=code,foundDate,employees';
export const INDUSTRY_PATH = '/industry_classification?size=1000&fields=industryCode,industryLevel,vietnameseName,codeList';
export const yearEndPath = (date) => `/stock_prices?q=date:${date}&size=3000&fields=code,close`;
export const newsPath = (sym) => `/news?q=tagCodes:${sym}~locale:VN&size=30&sort=newsDate:desc`;
export function eventsPath(nowMs) {
  return `/events?q=effectiveDate:gte:${ictDate(nowMs - 7 * DAY_MS)}~effectiveDate:lte:${ictDate(nowMs + 60 * DAY_MS)}~locale:VN&size=3000&sort=effectiveDate:asc`;
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const rnd = (v, d) => (isNum(v) ? Math.round(v * 10 ** d) / 10 ** d + 0 : null);
const ty = (vnd) => vnd / 1e9; // VND → tỷ

/**
 * Upstream statement rows → {form, fy: {years, ends, v: {key: [tỷ]}}, q: {ends, v}}. The form is the model set of the
 * newest rows. Throws on a malformed row set.
 */
export function extractStatements(rows) {
  if (!Array.isArray(rows)) throw new Error('statements: not an array');
  const ok = rows.filter((r) => r && r.numericValue != null && isNum(+r.numericValue) && /^\d{4}-\d{2}-\d{2}$/.test(String(r.fiscalDate || '')) && (r.reportType === 'ANNUAL' || r.reportType === 'QUARTER'));
  if (!ok.length) return { form: null, fy: { years: [], ends: [], v: {} }, q: { ends: [], v: {} } };
  let newest = '', form = null;
  for (const r of ok) { const f = FORM_OF_MODEL.get(+r.modelType); if (f && r.fiscalDate >= newest) { if (r.fiscalDate > newest || !form) form = f; newest = r.fiscalDate; } }
  if (!form) return { form: null, fy: { years: [], ends: [], v: {} }, q: { ends: [], v: {} } };
  const { map, models } = FORMS[form];
  const val = new Map(); // `${rt}|${date}|${model}|${item}` -> VND
  for (const r of ok) if (models.includes(+r.modelType)) val.set(`${r.reportType}|${r.fiscalDate}|${+r.modelType}|${+r.itemCode}`, +r.numericValue);
  const pick = (rt, date) => {
    const o = {};
    for (const [k, cands] of Object.entries(map)) {
      let v = null;
      for (const [m, it] of cands) { const x = val.get(`${rt}|${date}|${m}|${it}`); if (isNum(x)) { v = x; break; } }
      o[k] = v == null ? null : k === 'epsR' ? rnd(v, 0) : rnd(ty(v), 4);
    }
    return o;
  };
  const datesOf = (rt) => [...new Set(ok.filter((r) => r.reportType === rt && models.includes(+r.modelType)).map((r) => r.fiscalDate))].sort();
  // annual: one entry per calendar year of the fiscal end (a later end in the same year wins)
  const byYear = new Map();
  for (const d of datesOf('ANNUAL')) byYear.set(+d.slice(0, 4), d);
  const years = [...byYear.keys()].sort((a, b) => a - b), ends = years.map((y) => byYear.get(y));
  const fyv = {}, qv = {};
  for (const k of Object.keys(map)) { fyv[k] = []; qv[k] = []; }
  for (const d of ends) { const o = pick('ANNUAL', d); for (const k in o) fyv[k].push(o[k]); }
  const qends = datesOf('QUARTER');
  for (const d of qends) { const o = pick('QUARTER', d); for (const k in o) qv[k].push(o[k]); }
  return { form, fy: { years, ends, v: fyv }, q: { ends: qends, v: qv } };
}

/** ratios/latest rows → {shares, hi, lo, vol10} (shares count, VND, VND, shares). */
export function extractMarket(rows) {
  if (!Array.isArray(rows)) throw new Error('ratios: not an array');
  const g = (code) => { const r = rows.find((x) => x && x.ratioCode === code); return r && isNum(+r.value) && +r.value > 0 ? +r.value : null; };
  return { shares: g('OUTSTANDING_SHARES'), hi: g('PRICE_HIGHEST_CR_52W'), lo: g('PRICE_LOWEST_CR_52W'), vol10: g('NMVOLUME_AVG_CR_10D') };
}

// ---------------- industry parameters ----------------
// discount rate r by ICB level-2 code (our rule: VN 10-year yield ≈ 3–4 % + an equity premium by business risk)
export const R_BY_ICB2 = {
  7500: 0.10, 3500: 0.105, 4500: 0.105, 6500: 0.105, 3700: 0.11, 9500: 0.11, 5300: 0.11, 5500: 0.115, 5700: 0.115, 8500: 0.115,
  '0500': 0.12, 1300: 0.12, 2700: 0.12, 3300: 0.12, 8300: 0.12, 1700: 0.125, 2300: 0.125, 8600: 0.13, 8700: 0.13,
};
export const G1_CAP_BY_ICB2 = { 7500: 0.08, 6500: 0.10, 3500: 0.12, 4500: 0.12, 9500: 0.18 };
export const DCF = { gT: 0.035, rDefault: 0.12, g1CapDefault: 0.15 };

// ---------------- math ----------------
/** The page's 3-stage DCF (hub-analysis.js dcf3), same arithmetic in the same order. */
export function dcf3(base, g1, r, gT) {
  let cf = base, pv = 0, t;
  for (t = 1; t <= 5; t++) { cf *= 1 + g1; pv += cf / Math.pow(1 + r, t); }
  for (t = 6; t <= 10; t++) { cf *= 1 + (g1 + (gT - g1) * (t - 5) / 5); pv += cf / Math.pow(1 + r, t); }
  return pv + cf * (1 + gT) / (r - gT) / Math.pow(1 + r, 10);
}
export const ivOf = (d) => (dcf3(d.base, d.g1, d.r, d.gT) + Math.max(0, d.netcash || 0)) / d.shares;

/** CAGR % over n years ending at the last index (both values > 0), else null. */
export function cagrN(arr, n) {
  const L = arr.length - 1;
  if (L - n < 0) return null;
  const a = arr[L - n], b = arr[L];
  if (!isNum(a) || !isNum(b) || a <= 0 || b <= 0) return null;
  return (Math.pow(b / a, 1 / n) - 1) * 100;
}
const div0 = (a, b) => (isNum(a) && isNum(b) && b !== 0 ? a / b : null);
const pos = (a, b) => (isNum(a) && isNum(b) && b > 0 ? a / b : null);
const sumN = (...xs) => (xs.some((x) => !isNum(x)) ? null : xs.reduce((s, x) => s + x, 0));
const add0 = (...xs) => (xs.every((x) => !isNum(x)) ? null : xs.reduce((s, x) => s + (isNum(x) ? x : 0), 0));
const avg2 = (a, b) => (isNum(a) && isNum(b) ? (a + b) / 2 : isNum(a) ? a : null);
const absv = (x) => (isNum(x) ? Math.abs(x) : null);
const eqOf = (o) => (isNum(o.eqTot) ? o.eqTot - (isNum(o.nci) ? o.nci : 0) : null);
const debtOf = (o) => add0(o.debtS, o.debtL);
const fcfOf = (o) => (isNum(o.ocf) && isNum(o.capex) ? o.ocf - Math.abs(o.capex) : null);
const taxRate = (o) => { const t = pos(o.tax, o.pretax); return t != null && t >= 0 && t <= 0.5 ? t : 0.2; };
const ebitOf = (o) => (isNum(o.pretax) ? o.pretax + (isNum(o.intExp) ? o.intExp : 0) : null);

/**
 * A fiscal year counts as a dividend year when the cash dividends paid reach 5 % of that year's net profit (or are > 0
 * in a loss year): token amounts (odd-lot cash, payouts to minorities) in stock-dividend years do not count.
 */
export function paidDividend(o) {
  if (!isNum(o.div) || o.div === 0) return false;
  return isNum(o.np) && o.np > 0 ? Math.abs(o.div) >= 0.05 * o.np : true;
}
/** Per-period record from the stored arrays. */
const at = (v, i) => { const o = {}; for (const k in v) o[k] = v[k][i] ?? null; return o; };

/**
 * TTM flows + newest balance sheet: {flows, bal, ttm: bool, asOf}. TTM when the newest quarter ends after the last FY
 * end and the last 4 quarters are consecutive; a key missing in any of them falls back to the FY value.
 */
export function current(f) {
  const nF = f.fy.years.length, lastFY = nF ? at(f.fy.v, nF - 1) : {}, fyEnd = nF ? f.fy.ends[nF - 1] : '';
  const qe = f.q.ends, nQ = qe.length;
  let ttm = false, flows = { ...lastFY }, bal = { ...lastFY }, asOf = fyEnd;
  if (nQ && qe[nQ - 1] > fyEnd) {
    const lastQ = at(f.q.v, nQ - 1);
    for (const k in lastQ) if (!FLOW_KEYS.has(k) && lastQ[k] != null) bal[k] = lastQ[k];
    asOf = qe[nQ - 1];
    if (nQ >= 4 && consecutive(qe.slice(-4))) {
      ttm = true;
      const q4 = [0, 1, 2, 3].map((j) => at(f.q.v, nQ - 4 + j));
      for (const k of FLOW_KEYS) { const s = sumN(...q4.map((o) => o[k])); if (s != null) flows[k] = s; }
    }
  }
  return { flows, bal, ttm, asOf };
}
function monthIdx(d) { return +d.slice(0, 4) * 12 + +d.slice(5, 7); }
function consecutive(ends) { for (let i = 1; i < ends.length; i++) if (monthIdx(ends[i]) - monthIdx(ends[i - 1]) !== 3) return false; return true; }

/** Current share count: OUTSTANDING_SHARES as-is, else charter capital / 10 000 VND par. */
export function sharesNow(f, bal) {
  if (f.mkt && isNum(f.mkt.shares) && f.mkt.shares > 0) return f.mkt.shares;
  return isNum(bal.cap) && bal.cap > 0 ? bal.cap * 1e5 : null; // tỷ × 1e9 / 1e4
}

/** Industry rows → {r, cap} for a symbol's ICB level-2 code. */
export function industryParams(icb2) {
  const k = icb2 == null ? null : String(icb2).padStart(4, '0');
  const pick = (tbl, d) => { if (k == null) return d; for (const kk of [k, String(+k)]) if (tbl[kk] != null) return tbl[kk]; return d; };
  return { r: pick(R_BY_ICB2, DCF.rDefault), cap: pick(G1_CAP_BY_ICB2, DCF.g1CapDefault) };
}

/**
 * DCF inputs + iv. Returns {dcfIn, iv, noValReason}. `shares` = current share count.
 */
export function valuation(f, shares, icb2) {
  const fin = !!FORMS[f.form]?.fin, n = f.fy.years.length;
  if (fin) return rimValuation(f, shares);
  const last5 = (k) => { const out = []; for (let i = Math.max(0, n - 5); i < n; i++) out.push(k === 'fcf' ? fcfOf(at(f.fy.v, i)) : f.fy.v[k][i]); return out; };
  const meanOf = (arr) => { const v = arr.filter(isNum); return v.length >= 3 ? { m: v.reduce((s, x) => s + x, 0) / v.length, n: v.length } : null; };
  let base = null, method = null;
  if (!fin) { const m = meanOf(last5('fcf')); if (m && m.m > 0) { base = m.m; method = `FCF avg ${m.n}y`; } }
  if (base == null) { const m = meanOf(last5('np')); if (m && m.m > 0) { base = m.m; method = `NPAT avg ${m.n}y`; } }
  if (base == null) return { dcfIn: null, iv: null, noValReason: n < 3 ? 'Chưa đủ 3 năm báo cáo tài chính.' : 'Dòng tiền tự do và lợi nhuận bình quân 5 năm không dương: không định giá DCF.' };
  if (!(shares > 0)) return { dcfIn: null, iv: null, noValReason: 'Thiếu số cổ phiếu lưu hành.' };
  const { r, cap } = industryParams(icb2);
  const gs = [cagrN(f.fy.v.rev, 3), cagrN(f.fy.v.np, 3)].filter(isNum);
  const g1 = rnd(Math.max(0, Math.min(cap, gs.length ? Math.min(...gs) / 100 : 0)), 3);
  const bal = current(f).bal;
  const netcash = fin ? null : rnd(add0(bal.cash, bal.stInv) != null ? add0(bal.cash, bal.stInv) - (debtOf(bal) || 0) : null, 1);
  const dcfIn = { base: rnd(base, 1), g1, r, gT: DCF.gT, netcash, shares: rnd(shares / 1e9, 6), method };
  const iv = ivOf(dcfIn);
  if (!(iv > 0) || !Number.isFinite(iv)) return { dcfIn: null, iv: null, noValReason: 'Giá trị DCF không dương.' };
  return { dcfIn, iv, noValReason: null };
}

/**
 * Last-fiscal-year ratios on the reference hub's convention (GAP-analysis-2026-12-04.md "numbers"): what a VN screener
 * row and the ratios table show. i = FY index, ye = that year-end close (thousands of VND) or null.
 *   shares      FY-end charter capital / 10 000 VND;   epsAvg = parent NPAT / average of the share counts at the previous
 *               FY end and the FY's quarter ends (bonus shares issued during the year weigh in like a 4-quarter EPS)
 *   pe          year-end close / epsAvg               pb  year-end close / BVPS, BVPS = total equity (incl. minorities) / shares
 *   roe, roa    parent NPAT / average parent equity, / average total assets (opening + closing)
 *   nm          parent NPAT / revenue (nmAll: total NPAT incl. minorities; banks: / net interest income)
 *   de          total liabilities (assets − equity) / total equity
 *   roic        EBIT × (1 − tax rate) / average (total equity + borrowings)      dy  cash dividends paid / year-end cap
 *   ev          (year-end cap + borrowings − cash) / EBITDA      ps  year-end cap / revenue
 */
export function fyRatios(f, i, ye) {
  if (i < 0 || i >= f.fy.years.length) return null;
  const fin = !!FORMS[f.form]?.fin, bank = f.form === 'BANK';
  const o = at(f.fy.v, i), p = i > 0 ? at(f.fy.v, i - 1) : {};
  const sh = isNum(o.cap) && o.cap > 0 ? o.cap * 1e5 : null; // shares
  const end = f.fy.ends[i], start = i > 0 ? f.fy.ends[i - 1] : null;
  const caps = [];
  if (isNum(p.cap) && p.cap > 0) caps.push(p.cap);
  f.q.ends.forEach((d, k) => { const c = f.q.v.cap && f.q.v.cap[k]; if (start && d > start && d <= end && isNum(c) && c > 0) caps.push(c); });
  if (!caps.length && sh) caps.push(o.cap);
  const shAvg = caps.length ? caps.reduce((s, x) => s + x, 0) / caps.length * 1e5 : null;
  const px = isNum(ye) && ye > 0 ? ye * 1000 : null; // VND
  const mc = px && sh ? px * sh / 1e9 : null; // tỷ
  const eps = isNum(o.np) && shAvg ? o.np * 1e9 / shAvg : null;
  const bvps = isNum(o.eqTot) && o.eqTot > 0 && sh ? o.eqTot * 1e9 / sh : null;
  const eqA = avg2(eqOf(o), i > 0 ? eqOf(p) : null), taA = avg2(o.ta, i > 0 ? p.ta : null);
  const debt = debtOf(o), ebit = ebitOf(o);
  const ebitda = !fin && isNum(ebit) && isNum(o.da) ? ebit + o.da : null;
  const icA = avg2(add0(o.eqTot, debt), i > 0 ? add0(p.eqTot, debtOf(p)) : null);
  const npAll = isNum(o.npAll) ? o.npAll : o.np, revN = bank && o.nii > 0 ? o.nii : o.rev;
  return {
    year: f.fy.years[i], sh, mc, eps, bvps,
    pe: px && eps > 0 ? px / eps : null, pb: px && bvps > 0 ? px / bvps : null, ps: mc && o.rev > 0 ? mc / o.rev : null,
    ev: mc && ebitda > 0 ? (mc + (debt || 0) - (o.cash || 0)) / ebitda : null,
    roe: isNum(o.np) && eqA > 0 ? o.np / eqA * 100 : null, roa: isNum(o.np) && taA > 0 ? o.np / taA * 100 : null,
    // net margin: parent NPAT (screener column); nmAll: total NPAT incl. minorities (ratios table). Banks: / net interest income
    nm: isNum(o.np) && revN > 0 ? o.np / revN * 100 : null, nmAll: isNum(npAll) && revN > 0 ? npAll / revN * 100 : null,
    gm: fin || pos(o.gp, o.rev) == null ? null : o.gp / o.rev * 100,
    de: isNum(o.ta) && o.eqTot > 0 ? (o.ta - o.eqTot) / o.eqTot : null,
    roic: !fin && isNum(ebit) && icA > 0 ? ebit * (1 - taxRate(o)) / icA * 100 : null,
    dy: isNum(o.div) && mc > 0 ? Math.abs(o.div) / mc * 100 : null,
    cr: bank ? null : pos(o.ca, o.cl), icr: fin ? null : isNum(o.intExp) && o.intExp > 0 && isNum(ebit) ? ebit / o.intExp : null,
  };
}

// ---------------- residual income model (banks, securities firms, insurers) ----------------
// Same structure as the reference hub's financial-company valuation (observed parameters for VCB / ACB, 2026-12-04):
// book value per share B0 (newest balance sheet), ROE_1 held 5 years, fading linearly to the long-run ROE over years
// 6–10, cost of equity ke, long-run growth g, book value growing by ROE × (1 − payout); terminal value of the year-10
// residual income as a growing perpetuity. Value = B0 + Σ PV(residual income) + PV(terminal).
export const RIM = { roeL: 0.15, ke: 0.103, g: 0.035, roeMax: 0.3 };
export function rimValue(d) {
  let B = d.b0, v = d.b0;
  for (let t = 1; t <= 10; t++) {
    const roe = t <= 5 ? d.roe1 : d.roe1 + (d.roeL - d.roe1) * (t - 5) / 5;
    v += (roe - d.ke) * B / Math.pow(1 + d.ke, t);
    B *= 1 + roe * (1 - d.payout);
  }
  return v + (d.roeL - d.ke) * B / (d.ke - d.g) / Math.pow(1 + d.ke, 10);
}

/** RIM inputs + value for a financial company: {dcfIn: {method: 'RIM', …}, iv, noValReason}. */
export function rimValuation(f, shares) {
  const n = f.fy.years.length;
  if (n < 3) return { dcfIn: null, iv: null, noValReason: 'Chưa đủ 3 năm báo cáo tài chính.' };
  if (!(shares > 0)) return { dcfIn: null, iv: null, noValReason: 'Thiếu số cổ phiếu lưu hành.' };
  const eq = eqOf(current(f).bal);
  if (!(eq > 0)) return { dcfIn: null, iv: null, noValReason: 'Vốn chủ sở hữu không dương: không định giá RIM.' };
  const roes = [], pays = [];
  for (let i = Math.max(1, n - 3); i < n; i++) { const r = fyRatios(f, i, null); if (r && isNum(r.roe)) roes.push(r.roe / 100); }
  for (let i = Math.max(0, n - 5); i < n; i++) { const o = at(f.fy.v, i); if (isNum(o.div) && o.np > 0) pays.push(Math.min(0.9, Math.abs(o.div) / o.np)); else if (o.np > 0) pays.push(0); }
  if (!roes.length) return { dcfIn: null, iv: null, noValReason: 'Thiếu ROE lịch sử: không định giá RIM.' };
  const roe1 = rnd(Math.min(RIM.roeMax, roes.reduce((s, x) => s + x, 0) / roes.length), 4);
  const payout = rnd(pays.length ? pays.reduce((s, x) => s + x, 0) / pays.length : 0, 4);
  const d = { method: 'RIM', b0: Math.round(eq * 1e9 / shares), roe1, roeL: RIM.roeL, ke: RIM.ke, g: RIM.g, payout, shares: rnd(shares / 1e9, 6) };
  const iv = rimValue(d);
  if (!(iv > 0) || !Number.isFinite(iv)) return { dcfIn: null, iv: null, noValReason: 'Giá trị RIM không dương.' };
  return { dcfIn: d, iv, noValReason: null };
}

/** Year-end close (thousands) for each FY from the cached bulk closes. */
const yeClose = (yearEnds, sym, year) => { const y = yearEnds && yearEnds[year]; const v = y && y.prices && y.prices[sym]; return isNum(v) && v > 0 ? v : null; };

/** One FY's metrics (ticker series / ratios table). */
function yearMetrics(f, i, ye) {
  const fin = !!FORMS[f.form]?.fin, bank = f.form === 'BANK';
  const o = at(f.fy.v, i), p = i > 0 ? at(f.fy.v, i - 1) : {};
  const eq = eqOf(o), fcf = fcfOf(o), ebit = ebitOf(o);
  const shM = isNum(o.cap) && o.cap > 0 ? o.cap * 0.1 : null; // million shares = charter capital (tỷ) × 1e9 / 10 000 / 1e6
  const mc = isNum(ye) && isNum(o.cap) && o.cap > 0 ? ye * o.cap * 0.1 : null; // close (thousands) × 1000 × cap×1e5 / 1e9
  const R = fyRatios(f, i, ye) || {};
  const m = {
    rev: o.rev, np: o.np, eps: isNum(o.epsR) && o.epsR !== 0 ? o.epsR : isNum(o.np) && shM ? o.np / o.cap * 1e4 : null, fcf: fin ? null : fcf, mc,
    gm: fin || pos(o.gp, o.rev) == null ? null : o.gp / o.rev * 100,
    icr: fin ? null : isNum(o.intExp) && o.intExp > 0 && isNum(ebit) ? ebit / o.intExp : null,
    // chart convention (reference 15-year grid): ROE on closing total equity, equity incl. minorities, D/E = liabilities / equity
    roe: isNum(o.np) && o.eqTot > 0 ? o.np / o.eqTot * 100 : null,
    roic: R.roic ?? null, eq: isNum(o.eqTot) ? o.eqTot : eq, sh: shM,
    de: R.de ?? null,
    payout: isNum(o.div) && isNum(o.np) && o.np > 0 ? Math.abs(o.div) / o.np * 100 : null,
    dy: isNum(o.div) && mc > 0 ? Math.abs(o.div) / mc * 100 : null,
    dso: fin ? null : isNum(o.recv) && o.rev > 0 ? o.recv / o.rev * 365 : null,
    dio: fin ? null : isNum(o.inv) && isNum(o.cogs) && Math.abs(o.cogs) > 0 ? o.inv / Math.abs(o.cogs) * 365 : null,
    cr: bank ? null : pos(o.ca, o.cl),
    at: fin ? null : pos(o.rev, avg2(o.ta, i > 0 ? p.ta : null)),
    // ratios table (fyRatios: the screener's last-FY convention, per year)
    pe: R.pe ?? null, pb: R.pb ?? null, ps: R.ps ?? null, ev: fin ? null : R.ev ?? null, roeA: R.roe ?? null, roa: R.roa ?? null,
    nm: R.nmAll ?? null, epsA: R.eps ?? null, bvps: R.bvps ?? null, dyA: R.dy ?? null, deA: R.de ?? null,
  };
  return m;
}

const SERIES_KEYS = ['rev', 'np', 'eps', 'fcf', 'mc', 'gm', 'icr', 'roe', 'roic', 'eq', 'sh', 'de', 'payout', 'dy', 'dso', 'dio', 'cr', 'at'];
const SERIES_DP = { rev: 1, np: 1, eps: 0, fcf: 1, mc: 1, gm: 2, icr: 2, roe: 2, roic: 2, eq: 1, sh: 2, de: 2, payout: 2, dy: 2, dso: 1, dio: 1, cr: 2, at: 2 };
// ratios table rows: [key in the page file, key in yearMetrics]
const RATIO_ROWS = [['pe', 'pe'], ['pb', 'pb'], ['roe', 'roeA'], ['roa', 'roa'], ['eps', 'epsA'], ['bvps', 'bvps'], ['dy', 'dyA'], ['ev', 'ev'], ['gm', 'gm'], ['nm', 'nm'], ['ps', 'ps'], ['roic', 'roic'], ['de', 'deA'], ['cr', 'cr'], ['icr', 'icr']];

/** Partial current year: YTD flows of the quarters after a December FY, newest balance sheet, today's mc. */
function partialYear(f, pNow, sharesCur) {
  const n = f.fy.years.length; if (!n) return null;
  const fyEnd = f.fy.ends[n - 1]; if (!fyEnd.endsWith('-12-31')) return null;
  const y = +fyEnd.slice(0, 4) + 1, idx = [];
  f.q.ends.forEach((d, i) => { if (d > fyEnd && +d.slice(0, 4) === y) idx.push(i); });
  if (!idx.length) return null;
  const qs = idx.map((i) => at(f.q.v, i)), last = qs[qs.length - 1], fin = !!FORMS[f.form]?.fin, bank = f.form === 'BANK';
  const ytd = (k) => sumN(...qs.map((o) => o[k]));
  const rev = ytd('rev'), np = ytd('np'), gp = ytd('gp'), ocf = ytd('ocf'), capex = ytd('capex'), pretax = ytd('pretax'), ie = ytd('intExp');
  const eq = eqOf(last), debt = debtOf(last), shCur = sharesCur || (isNum(last.cap) ? last.cap * 1e5 : null);
  return {
    year: y,
    m: {
      rev, np, eps: isNum(np) && shCur ? np * 1e9 / shCur : null, fcf: fin || !isNum(ocf) || !isNum(capex) ? null : ocf - Math.abs(capex),
      mc: isNum(pNow) && shCur ? pNow * shCur / 1e9 : null, gm: fin || !isNum(gp) || !(rev > 0) ? null : gp / rev * 100,
      icr: fin || !(ie > 0) || !isNum(pretax) ? null : (pretax + ie) / ie, roe: null, roic: null, eq,
      sh: shCur ? shCur / 1e6 : null, de: bank ? null : eq > 0 && debt != null ? debt / eq : null, payout: null, dy: null,
      dso: null, dio: null, cr: bank ? null : pos(last.ca, last.cl), at: null,
    },
  };
}

/** Our own neutral profile sentence (never the upstream summary). */
export function profileText(sym, meta, f) {
  const st = (meta.stocks || {})[sym] || {}, pr = (meta.prof || {})[sym] || {}, ind = (meta.ind || {})[sym] || {};
  const nf = (v) => Math.round(v).toLocaleString('vi-VN');
  const parts = [];
  let s1 = `${st.n || sym} (mã ${sym})`;
  if (ind.l3) s1 += ` hoạt động trong ngành ${ind.l3}${ind.l4 && ind.l4 !== ind.l3 ? ' – ' + ind.l4 : ''}`;
  if (st.ex) s1 += `${ind.l3 ? ',' : ''} niêm yết trên sàn ${st.ex}${/^\d{4}/.test(st.listed || '') ? ' từ năm ' + st.listed.slice(0, 4) : ''}`;
  parts.push(s1 + '.');
  const fy = /^\d{4}/.test(pr.found || '') && +pr.found.slice(0, 4) > 1900 ? +pr.found.slice(0, 4) : null;
  if (fy || pr.emp > 0) parts.push((fy ? `Doanh nghiệp đăng ký thành lập năm ${fy}` : 'Doanh nghiệp') + (pr.emp > 0 ? `${fy ? ',' : ''} có khoảng ${nf(pr.emp)} nhân viên` : '') + '.');
  const n = f.fy.years.length;
  if (n) {
    const o = at(f.fy.v, n - 1), lbl = f.form === 'BANK' ? 'tổng thu nhập hoạt động' : 'doanh thu';
    const bits = [];
    if (isNum(o.rev)) bits.push(`${lbl} ${nf(o.rev)} tỷ đồng`);
    if (isNum(o.np)) bits.push(`lợi nhuận sau thuế ${nf(o.np)} tỷ đồng`);
    if (bits.length) parts.push(`Năm tài chính ${f.fy.years[n - 1]}: ${bits.join(', ')}.`);
  }
  return parts.join(' ');
}

/**
 * Screener row (vn-stocks.json) for one symbol, or null (< 3 fiscal years, no price).
 * px = {p (VND), vol?, ...}; extra = {vol10?}.
 */
export function deriveRow(f, meta, px, extra = {}) {
  const sym = f.s, n = f.fy.years.length;
  const years3 = f.fy.years.filter((_, i) => isNum(f.fy.v.rev[i]) || isNum(f.fy.v.np[i])).length;
  if (years3 < 3 || !px || !(px.p > 0)) return null;
  const fin = !!FORMS[f.form]?.fin, bank = f.form === 'BANK';
  const st = (meta.stocks || {})[sym] || {}, ind = (meta.ind || {})[sym] || {};
  const { bal: B } = current(f);
  const shares = sharesNow(f, B);
  const mc = shares ? px.p * shares / 1e9 : null;
  // ratio columns: last fiscal year on the reference's convention (fyRatios); without a year-end close, today's price
  const yeK = yeClose(extra.yearEnds, sym, f.fy.years[n - 1]) ?? px.p / 1000;
  const R = fyRatios(f, n - 1, yeK) || {};
  // dividend years: fiscal years with any dividend paid in cash (cash-flow statement), over the whole history on file
  const yd = (f.fy.v.div || []).filter((x) => isNum(x) && x !== 0).length;
  const lastFcf = n ? fcfOf(at(f.fy.v, n - 1)) : null;
  const val = valuation(f, shares, ind.l2);
  return {
    s: sym, n: st.n || '', ex: st.ex || px.ex || '', ind: ind.l3 || '', moat: null,
    p: px.p, iv: val.iv, mc: rnd(mc, 1),
    pe: rnd(R.pe, 2), pb: rnd(R.pb, 2), ps: rnd(R.ps, 2), ev: rnd(fin ? null : R.ev, 2),
    roe: rnd(R.roe, 2), roic: rnd(fin ? null : R.roic, 2), roa: rnd(R.roa, 2), nm: rnd(R.nm, 2), dy: rnd(R.dy, 2), yd,
    vol: isNum(extra.vol10) ? Math.round(extra.vol10) : isNum(f.mkt && f.mkt.vol10) ? Math.round(f.mkt.vol10) : isNum(px.vol) ? px.vol : null,
    de: rnd(R.de, 2),
    rg: rnd(cagrN(bank && (f.fy.v.nii || []).some(isNum) ? f.fy.v.nii : f.fy.v.rev, 5), 2), pg: rnd(cagrN(f.fy.v.np, 5), 2),
    fcf: fin || lastFcf == null ? null : lastFcf > 0,
  };
}

/** Ticker page (vn/<S>.json). px = {p, ref, vol, ts}; hl = {hi, lo} (VND). */
export function stockPage(f, meta, px, yearEnds, hl = {}) {
  const sym = f.s, st = (meta.stocks || {})[sym] || {}, ind = (meta.ind || {})[sym] || {};
  const { bal: B } = current(f);
  const shares = sharesNow(f, B);
  const n = f.fy.years.length, pNow = px && px.p > 0 ? px.p : null;
  const part = partialYear(f, pNow, shares);
  const keep = Math.min(n, part ? 14 : 15), i0 = n - keep;
  const years = [], series = Object.fromEntries(SERIES_KEYS.map((k) => [k, []]));
  const metrics = [];
  for (let i = i0; i < n; i++) {
    const m = yearMetrics(f, i, yeClose(yearEnds, sym, f.fy.years[i]));
    metrics.push([f.fy.years[i], m]); years.push(f.fy.years[i]);
    for (const k of SERIES_KEYS) series[k].push(rnd(m[k], SERIES_DP[k]));
  }
  if (part) { years.push(part.year); for (const k of SERIES_KEYS) series[k].push(rnd(part.m[k], SERIES_DP[k])); }
  for (const k of SERIES_KEYS) if (series[k].every((v) => v == null)) delete series[k];
  const last4 = metrics.slice(-4);
  const rows = RATIO_ROWS.map(([k, mk]) => [k, ...last4.map(([, m]) => rnd(m[mk], k === 'eps' || k === 'bvps' ? 0 : 2))]).filter((r) => r.slice(1).some((v) => v != null));
  const val = valuation(f, shares, ind.l2);
  return {
    s: sym, n: st.n || '', ex: st.ex || (px && px.ex) || '', ind: ind.l3 || '', profile: profileText(sym, meta, f),
    p: pNow, ref: px && px.ref > 0 ? px.ref : null, vol: px && isNum(px.vol) ? px.vol : null,
    hi: isNum(hl.hi) ? hl.hi : f.mkt && isNum(f.mkt.hi) ? f.mkt.hi : null, lo: isNum(hl.lo) ? hl.lo : f.mkt && isNum(f.mkt.lo) ? f.mkt.lo : null,
    price_ts: px && isNum(px.ts) ? px.ts : null,
    years, partial: !!part, series, iv: val.iv, dcfIn: val.dcfIn, noValReason: val.noValReason,
    ratios: { years: last4.map(([y]) => y), rows },
    form: f.form, as_of: current(f).asOf || null,
  };
}

// ---------------- validation ----------------
const nOrNull = (v) => v === null || isNum(v);
export function validateStocks(rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('no rows');
  const NUM = ['p', 'iv', 'mc', 'pe', 'pb', 'ps', 'ev', 'roe', 'roic', 'roa', 'nm', 'dy', 'yd', 'vol', 'de', 'rg', 'pg'];
  for (const r of rows) {
    if (!r || !CODE_RE.test(r.s) || typeof r.n !== 'string' || typeof r.ind !== 'string' || r.moat !== null) throw new Error('bad row ' + (r && r.s));
    if (!(r.p > 0)) throw new Error('bad price ' + r.s);
    for (const k of NUM) if (!nOrNull(r[k])) throw new Error(`bad ${k} for ${r.s}`);
    if (!(r.fcf === null || typeof r.fcf === 'boolean')) throw new Error('bad fcf ' + r.s);
  }
  return true;
}
export function validatePage(j) {
  if (!j || !CODE_RE.test(j.s) || !Array.isArray(j.years) || !j.years.length || typeof j.series !== 'object') throw new Error('bad page');
  for (const [k, v] of Object.entries(j.series)) {
    if (!SERIES_KEYS.includes(k) || !Array.isArray(v) || v.length !== j.years.length || !v.every(nOrNull)) throw new Error('bad series ' + k);
  }
  const d = j.dcfIn;
  if (j.iv != null && !(j.iv > 0 && d && d.shares > 0 && (d.method === 'RIM' ? d.b0 > 0 && d.ke > d.g : d.base > 0 && d.r > d.gT))) throw new Error('bad valuation');
  if (!j.ratios || !Array.isArray(j.ratios.years) || !Array.isArray(j.ratios.rows)) throw new Error('bad ratios');
  return true;
}
function validateNews(j) {
  if (!j || !Array.isArray(j.items)) throw new Error('no items');
  for (const it of j.items) if (!it || typeof it.title !== 'string' || !it.title || !/^https?:\/\//.test(it.url) || !isNum(it.ts) || !(it.preview === null || typeof it.preview === 'string')) throw new Error('bad item');
  return true;
}
function validateEvents(j) {
  if (!j || !Array.isArray(j.events)) throw new Error('no events');
  for (const e of j.events) if (!e || !isNum(e.ts) || typeof e.title !== 'string' || !e.title || typeof e.note !== 'string') throw new Error('bad event');
  return true;
}

// ---------------- prices ----------------
const rowTs = (r) => Math.floor(Date.parse(`${r.date}T${/^\d{2}:\d{2}(:\d{2})?$/.test(String(r.time || '')) ? r.time : '15:00:00'}+07:00`) / 1000);
/**
 * Latest price info per code: Map(code -> {p, ref, vol, ts, ex, value, type}) from the bulk call (today, else the last
 * sessions); falls back to analysis/vn-prices.json (p only). Throws when neither is available.
 */
export async function priceMap(ctx, opts = {}) {
  let rows = null;
  try {
    const pc = pacerOf(ctx, opts);
    try { rows = await pc.run(() => fetchBulk(ctx, { today: true, maxAgeMs: 60_000, minRows: opts.minRows })); } catch (e) { if (!e.empty) throw e; rows = await pc.run(() => fetchBulk(ctx, { maxAgeMs: 60_000, minRows: opts.minRows })); }
  } catch (e) {
    ctx.log?.warn?.(`[vn-fund] bulk prices failed (${e.message}); using analysis/vn-prices.json`);
  }
  const out = new Map();
  if (rows) {
    for (const [code, r] of latestPerCode(rows)) {
      out.set(code, { p: Math.round(+r.close * 1000), ref: +r.basicPrice > 0 ? Math.round(+r.basicPrice * 1000) : null, vol: isNum(+r.nmVolume) ? Math.round(+r.nmVolume) : null, ts: rowTs(r), ex: r.floor || '', type: r.type, value: +r.close * 1000 * (+r.nmVolume || 0) });
    }
    return out;
  }
  const j = await ctx.store.readJson('analysis/vn-prices.json');
  if (!j || !j.prices || !Object.keys(j.prices).length) throw new Error('vn-fund: no prices (bulk call failed and analysis/vn-prices.json is missing)');
  const ts = Math.floor(Date.parse(j.updated_at) / 1000);
  for (const [code, p] of Object.entries(j.prices)) if (p > 0) out.set(code, { p, ref: null, vol: null, ts: isNum(ts) ? ts : null, ex: '', type: 'STOCK', value: 0 });
  return out;
}

/** 52-week range + 10-session average volume from our OHLC file (adjusted VND bars), or {}. */
export async function ohlcStats(ctx, sym) {
  const j = await ctx.store.readJson(`analysis/vn-ohlc/${sym}.json`);
  const bars = j && Array.isArray(j.bars) ? j.bars.filter((b) => Array.isArray(b) && b.length >= 6) : [];
  if (bars.length < 5) return {};
  const lastT = bars[bars.length - 1][0], yr = bars.filter((b) => b[0] >= lastT - 365 * 86_400);
  const ten = bars.slice(-10);
  return { hi: Math.max(...yr.map((b) => b[2])), lo: Math.min(...yr.map((b) => b[3])), vol10: ten.reduce((s, b) => s + (+b[5] || 0), 0) / ten.length };
}

// ---------------- meta + year-end closes ----------------
export async function loadMeta(ctx, opts = {}) {
  const now = ctx.now();
  const old = await ctx.cache.readJson('vn-fund/meta.json');
  if (old && !opts.forceMeta && (opts.cacheOnly || now - Date.parse(old.at) < 7 * DAY_MS)) return old;
  try {
    const stocks = await vnd(ctx, STOCKS_PATH, opts);
    if (stocks.length < (opts.minMetaRows ?? 100)) throw new Error(`stocks: only ${stocks.length} rows`);
    const meta = { at: new Date(now).toISOString(), stocks: {}, prof: {}, ind: {} };
    for (const r of stocks) if (r && CODE_RE.test(r.code || '')) meta.stocks[r.code] = { n: String(r.companyName || r.shortName || '').trim(), ex: r.floor || '', listed: r.listedDate || null, idx: r.indexCode || null };
    try {
      for (const r of await vnd(ctx, PROFILES_PATH, opts)) if (r && meta.stocks[r.code]) meta.prof[r.code] = { found: r.foundDate || null, emp: isNum(+r.employees) && +r.employees > 0 ? Math.round(+r.employees) : null };
    } catch (e) { ctx.log?.warn?.(`[vn-fund] profiles: ${e.message}`); if (old) meta.prof = old.prof || {}; }
    try {
      const ind = await vnd(ctx, INDUSTRY_PATH, opts);
      for (const r of ind) {
        const lvl = +r.industryLevel; if (!(lvl >= 1 && lvl <= 4)) continue;
        for (const c of String(r.codeList || '').split(',')) {
          if (!meta.stocks[c]) continue;
          const o = meta.ind[c] || (meta.ind[c] = {});
          if (lvl === 2) o.l2 = String(r.industryCode); if (lvl === 3) o.l3 = String(r.vietnameseName || '').trim(); if (lvl === 4) o.l4 = String(r.vietnameseName || '').trim();
          if (lvl === 1) o.l1 = String(r.industryCode);
        }
      }
    } catch (e) { ctx.log?.warn?.(`[vn-fund] industries: ${e.message}`); if (old) meta.ind = old.ind || {}; }
    await ctx.cache.writeJson('vn-fund/meta.json', meta);
    return meta;
  } catch (e) {
    if (old) { ctx.log?.warn?.(`[vn-fund] meta refresh failed (${e.message}); using the cached copy`); return old; }
    ctx.log?.warn?.(`[vn-fund] meta unavailable (${e.message})`);
    return { at: null, stocks: {}, prof: {}, ind: {} };
  }
}

/** {year: {date, prices{code: close thousands}}} for 2013 … lastYear; missing years fetched once (bulk by date). */
export async function yearEndCloses(ctx, lastYear, opts = {}) {
  const out = {};
  for (let y = 2013; y <= lastYear; y++) {
    const rel = `vn-fund/yearend/${y}.json`;
    let c = await ctx.cache.readJson(rel);
    if (!c || (!c.date && ctx.now() - Date.parse(c.checked || 0) > 30 * DAY_MS)) {
      c = { date: null, prices: {}, checked: new Date(ctx.now()).toISOString() };
      for (let d = 31; d >= 24; d--) {
        const date = `${y}-12-${String(d).padStart(2, '0')}`;
        const rows = await vnd(ctx, yearEndPath(date), opts);
        if (rows.length >= (opts.minYearRows ?? 100)) {
          c.date = date;
          for (const r of rows) if (r && CODE_RE.test(r.code || '') && +r.close > 0) c.prices[r.code] = +r.close;
          break;
        }
      }
      await ctx.cache.writeJson(rel, c);
    }
    out[y] = c;
  }
  return out;
}

// ---------------- jobs ----------------
const symRel = (s) => `vn-fund/${s}.json`;
async function loadState(ctx) { const s = await ctx.cache.readJson('vn-fund/state.json'); return { fetched: {}, fails: {}, ...(s || {}) }; }

/** Fetch + extract one symbol and cache it. Returns the cached record. */
export async function fetchSymbol(ctx, sym, opts = {}) {
  const rows = await vnd(ctx, statementsPath(sym, ctx.now()), opts);
  const ex = extractStatements(rows);
  const prev = await ctx.cache.readJson(symRel(sym));
  let mkt = prev && prev.mkt ? prev.mkt : null;
  try { mkt = { ...extractMarket(await vnd(ctx, marketPath(sym), opts)), at: new Date(ctx.now()).toISOString() }; } catch (e) { ctx.log?.warn?.(`[vn-fund] ${sym} market: ${e.message}`); }
  const rec = { s: sym, v: EXTRACT_V, form: ex.form, at: new Date(ctx.now()).toISOString(), fy: ex.fy, q: ex.q, mkt };
  await ctx.cache.writeJson(symRel(sym), rec);
  return rec;
}

async function writePage(ctx, f, meta, px, yearEnds) {
  if (!f.form || !f.fy.years.length) return false;
  const hl = await ohlcStats(ctx, f.s);
  await ctx.store.writeJson(`analysis/vn/${f.s}.json`, stockPage(f, meta, px, yearEnds, hl), { validate: validatePage });
  return true;
}

/** Nightly incremental statements batch (see header). */
export async function buildFundamentals(ctx, opts = {}) {
  const t0 = Date.now(), now = ctx.now();
  const maxSymbols = opts.maxSymbols ?? 400, refreshMs = (opts.refreshDays ?? 7) * DAY_MS, budget = opts.budgetMs ?? 25 * 60_000;
  const prices = await priceMap(ctx, opts);
  const meta = await loadMeta(ctx, opts);
  const state = await loadState(ctx);
  const universe = opts.symbols ? opts.symbols.filter((s) => CODE_RE.test(s))
    : [...prices.entries()].filter(([c, p]) => p.type === 'STOCK' && CODE_RE.test(c)).map(([c]) => c);
  const valueOf = (s) => (prices.get(s) || {}).value || 0;
  const fresh = [], due = [];
  for (const s of universe) {
    const failAt = state.fails[s] ? Date.parse(state.fails[s]) : 0;
    if (!opts.symbols && failAt && now - failAt < DAY_MS) continue;
    const last = state.fetched[s] ? Date.parse(state.fetched[s]) : 0;
    const old = !state.ver || state.ver[s] !== EXTRACT_V; // fetched before the current extraction version
    if (!last) fresh.push(s); else if (opts.symbols || old || now - last >= refreshMs) due.push([s, old ? 0 : last]);
  }
  fresh.sort((a, b) => valueOf(b) - valueOf(a) || (a < b ? -1 : 1));
  due.sort((a, b) => a[1] - b[1] || valueOf(b[0]) - valueOf(a[0]));
  const queue = [...fresh, ...due.map((d) => d[0])].slice(0, maxSymbols);
  const lastYear = ictYear(now) - 1;
  const yearEnds = queue.length ? await yearEndCloses(ctx, lastYear, opts) : {};
  let done = 0, pages = 0, failed = 0, consecutive = 0, stopped = null;
  for (const s of queue) {
    if (Date.now() - t0 > budget) { stopped = 'budget'; break; }
    if (consecutive >= (opts.maxConsecutiveFails ?? 10)) { stopped = 'failures'; break; }
    try {
      const rec = await fetchSymbol(ctx, s, opts);
      state.fetched[s] = rec.at; delete state.fails[s]; (state.ver ||= {})[s] = EXTRACT_V;
      done++; consecutive = 0;
      const px = prices.get(s);
      if (await writePage(ctx, rec, meta, px, yearEnds)) pages++;
    } catch (e) {
      failed++; consecutive++; state.fails[s] = new Date(ctx.now()).toISOString();
      ctx.log?.warn?.(`[vn-fund] ${s}: ${e.message}`);
    }
    if ((done + failed) % 10 === 0) await ctx.cache.writeJson('vn-fund/state.json', state);
  }
  state.lastRun = new Date(now).toISOString();
  await ctx.cache.writeJson('vn-fund/state.json', state);
  if (queue.length && !done && failed) throw new Error(`vn-fund: no symbol fetched (${failed} failures); kept the last good files`);
  return { universe: universe.length, queued: queue.length, fetched: done, pages, failed, stopped, remaining: fresh.length + due.length - done - failed };
}

async function loadCachedAll(ctx) {
  const out = [];
  for (const name of await ctx.cache.list('vn-fund')) {
    const m = name.match(/^([A-Z0-9]{3,6})\.json$/); if (!m) continue;
    const f = await ctx.cache.readJson(symRel(m[1]));
    if (f && f.form && f.fy && Array.isArray(f.fy.years) && f.fy.years.length) out.push(f);
  }
  return out;
}

/** Daily: cached fundamentals + prices → analysis/vn-stocks.json and refreshed analysis/vn/<S>.json. */
export async function build(ctx, opts = {}) {
  const funds = await loadCachedAll(ctx);
  if (!funds.length) throw new Error('vn-stocks: fundamentals cache is empty (vn_fund has not run yet); kept the last good files');
  const prices = await priceMap(ctx, opts);
  const meta = await loadMeta(ctx, { ...opts, cacheOnly: true });
  const lastYear = ictYear(ctx.now()) - 1;
  const yearEnds = {};
  for (let y = 2013; y <= lastYear; y++) { const c = await ctx.cache.readJson(`vn-fund/yearend/${y}.json`); if (c) yearEnds[y] = c; }
  const rows = [];
  let pages = 0;
  for (const f of funds) {
    const px = prices.get(f.s);
    const hl = await ohlcStats(ctx, f.s);
    const r = deriveRow(f, meta, px, { vol10: hl.vol10, yearEnds });
    if (r) rows.push(r);
    if (opts.pages !== false && px) {
      try { await ctx.store.writeJson(`analysis/vn/${f.s}.json`, stockPage(f, meta, px, yearEnds, hl), { validate: validatePage }); pages++; } catch (e) { ctx.log?.warn?.(`[vn-stocks] ${f.s}: ${e.message}`); }
    }
  }
  rows.sort((a, b) => (b.mc ?? -1) - (a.mc ?? -1));
  await ctx.store.writeJson('analysis/vn-stocks.json', rows, { validate: validateStocks });
  return { cached: funds.length, rows: rows.length, valued: rows.filter((r) => r.iv != null).length, pages };
}

// ---------------- liquid set (news + events) ----------------
export async function liquidSet(ctx, opts = {}) {
  const now = ctx.now();
  const c = await ctx.cache.readJson('vn-fund/liquid.json');
  if (c && Array.isArray(c.codes) && c.codes.length && now - Date.parse(c.at) < 20 * 3_600_000 && !opts.forceLiquid) return c.codes;
  const prices = await priceMap(ctx, opts);
  const meta = await ctx.cache.readJson('vn-fund/meta.json') || { stocks: {} };
  const top = [...prices.entries()].filter(([code, p]) => p.type === 'STOCK' && CODE_RE.test(code)).sort((a, b) => b[1].value - a[1].value).slice(0, opts.liquidN ?? 150).map(([code]) => code);
  const vn30 = Object.entries(meta.stocks || {}).filter(([, v]) => v.idx === 'VN30').map(([k]) => k);
  const codes = [...new Set([...vn30, ...top])];
  if (!codes.length) throw new Error('vn-news: no liquid symbols');
  await ctx.cache.writeJson('vn-fund/liquid.json', { at: new Date(now).toISOString(), codes });
  return codes;
}

const stripHtml = (s) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const SOURCES = { HOSE: 'HOSE', HNX: 'HNX', UPCOM: 'UPCoM', VNDIRECT: 'VNDIRECT', TAPCHICONGTHUONG: 'Tạp chí Công Thương', VIETSTOCK: 'Vietstock', CAFEF: 'CafeF', NDH: 'NDH', VNEXPRESS: 'VnExpress', VIETNAMBIZ: 'VietnamBiz', TINNHANHCHUNGKHOAN: 'Tin nhanh Chứng khoán', BAODAUTU: 'Báo Đầu tư', VNECONOMY: 'VnEconomy' };

/** Upstream news rows → our items (15 newest, deduplicated; preview only for the issuer's own disclosures). */
export function newsItems(rows, max = 15) {
  const out = [], seen = new Set();
  const sorted = rows.filter((r) => r && r.newsTitle && /^\d{4}-\d{2}-\d{2}$/.test(String(r.newsDate || '')))
    .map((r) => ({ r, ts: Math.floor(Date.parse(`${r.newsDate}T${/^\d{2}:\d{2}:\d{2}$/.test(String(r.newsTime || '')) ? r.newsTime : '00:00:00'}+07:00`) / 1000) }))
    .filter((x) => isNum(x.ts)).sort((a, b) => b.ts - a.ts);
  for (const { r, ts } of sorted) {
    const att = Array.isArray(r.attachments) ? r.attachments.find((a) => a && /^https?:\/\//.test(a.url || '')) : null;
    const url = [r.newsUrl, att && att.url, r.dstockUrl].find((u) => /^https?:\/\/[^\s]+$/.test(String(u || '')) && !/\/null\//.test(u));
    const title = stripHtml(r.newsTitle);
    if (!url || !title) continue;
    const key = title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (seen.has(url) || seen.has(key)) continue;
    seen.add(url); seen.add(key);
    let preview = null;
    if (r.newsGroup === 'disclosure') { const t = stripHtml(r.newsAbstract) || stripHtml(r.newsContent); if (t) preview = t.length > 300 ? t.slice(0, 300) : t; }
    const src = String(r.newsSource || '').trim();
    out.push({ title, url, source: SOURCES[src.toUpperCase()] || src || 'VNDirect', ts, preview });
    if (out.length >= max) break;
  }
  return out;
}

/** Every ~30 min: round-robin vn-news files for the liquid set. */
export async function buildNews(ctx, opts = {}) {
  const codes = opts.symbols || await liquidSet(ctx, opts);
  const st = (await ctx.cache.readJson('vn-fund/news-state.json')) || { cursor: 0 };
  const per = Math.min(opts.perRun ?? 40, codes.length);
  const start = opts.symbols ? 0 : (st.cursor || 0) % codes.length;
  let ok = 0, failed = 0, items = 0;
  for (let k = 0; k < per; k++) {
    const s = codes[(start + k) % codes.length];
    try {
      const list = newsItems(await vnd(ctx, newsPath(s), opts));
      await ctx.store.writeJson(`analysis/vn-news/${s}.json`, { items: list, updated: new Date(ctx.now()).toISOString() }, { validate: validateNews });
      ok++; items += list.length;
    } catch (e) { failed++; ctx.log?.warn?.(`[vn-news] ${s}: ${e.message}`); }
  }
  if (!opts.symbols) await ctx.cache.writeJson('vn-fund/news-state.json', { cursor: (start + per) % codes.length, at: new Date(ctx.now()).toISOString() });
  if (!ok && failed) throw new Error(`vn-news: all ${failed} fetches failed; kept the last good files`);
  return { symbols: ok, failed, items, of: codes.length };
}

// corporate actions we publish (VN rows): type -> our label
const EVENT_TYPES = { DIVIDEND: 'Cổ tức tiền mặt', STOCKDIV: 'Cổ tức bằng cổ phiếu', KINDDIV: 'Cổ phiếu thưởng', ISSUE: 'Phát hành thêm cổ phiếu', MEETING: 'Họp đại hội cổ đông', meetingRight: 'Chốt quyền dự họp cổ đông' };
const dmy = (d) => (/^\d{4}-\d{2}-\d{2}/.test(String(d || '')) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : null);
const nfv = (v) => Math.round(v).toLocaleString('vi-VN');
/** Our own note from the structured fields. */
export function eventNote(e) {
  const bits = [];
  if (e.type === 'DIVIDEND') {
    if (isNum(+e.dividend) && +e.dividend > 0) bits.push(`${nfv(+e.dividend)} đ/cổ phiếu`);
    if (isNum(+e.divYear) && +e.divYear > 1990) bits.push(`năm ${+e.divYear}`);
    bits.push('ngày giao dịch không hưởng quyền');
    if (dmy(e.actualDate) && e.actualDate !== e.effectiveDate) bits.push(`thanh toán ${dmy(e.actualDate)}`);
  } else if (e.type === 'STOCKDIV' || e.type === 'KINDDIV') {
    if (isNum(+e.ratio) && +e.ratio > 0) bits.push(`tỷ lệ 100:${+e.ratio}`);
    if (e.type === 'STOCKDIV' && isNum(+e.divYear) && +e.divYear > 1990) bits.push(`năm ${+e.divYear}`);
    bits.push('ngày giao dịch không hưởng quyền');
  } else if (e.type === 'ISSUE') {
    if (isNum(+e.numberOfShares) && +e.numberOfShares > 0) bits.push(`${nfv(+e.numberOfShares)} cổ phiếu`);
    if (isNum(+e.price) && +e.price > 0) bits.push(`giá ${nfv(+e.price)} đ`);
    if (isNum(+e.ratio) && +e.ratio > 0) bits.push(`tỷ lệ ${+e.ratio}%`);
    bits.push('ngày giao dịch không hưởng quyền');
  } else if (e.type === 'MEETING' || e.type === 'meetingRight') {
    const kind = /bất thường/i.test(e.note || '') ? 'bất thường' : /thường niên/i.test(e.note || '') ? 'thường niên' : '';
    bits.push(`Đại hội cổ đông${kind ? ' ' + kind : ''}${isNum(+e.divYear) && +e.divYear > 1990 ? ' năm ' + +e.divYear : ''}`);
    if (e.type === 'meetingRight' && dmy(e.expiredDate) && e.expiredDate !== e.effectiveDate) bits.push(`ngày họp dự kiến ${dmy(e.expiredDate)}`);
  }
  return bits.join(' · ');
}

/** Hourly: corporate-action calendar of the liquid set, −7 … +60 days. */
export async function buildEvents(ctx, opts = {}) {
  const now = ctx.now();
  const codes = new Set(opts.symbols || await liquidSet(ctx, opts));
  const rows = await vnd(ctx, eventsPath(now), opts);
  const from = ictDate(now - 7 * DAY_MS), to = ictDate(now + 60 * DAY_MS), seen = new Set(), events = [];
  for (const e of rows) {
    if (!e || e.locale !== 'VN' || !EVENT_TYPES[e.type] || !codes.has(e.code)) continue;
    const d = String(e.effectiveDate || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < from || d > to) continue;
    const key = `${e.code}|${e.type}|${d}`; if (seen.has(key)) continue; seen.add(key);
    events.push({ ts: Math.floor(Date.parse(`${d}T09:00:00+07:00`) / 1000), title: `${e.code} — ${EVENT_TYPES[e.type]}`, note: eventNote(e), s: e.code });
  }
  events.sort((a, b) => a.ts - b.ts || (a.title < b.title ? -1 : 1));
  await ctx.store.writeJson('news/vn-events.json', { events, updated: new Date(now).toISOString() }, { validate: validateEvents });
  return { events: events.length, upstream: rows.length };
}
