// Chart hub "Phân tích / Analysis" — US stocks from SEC EDGAR (contract: src/api/hub.md "Static JSON our server writes";
// consumer: assets/js/pages/hub-analysis.js US screener + stock page + valuation card).
//
// Universe: EVERY US stock of server/lib/market/catalog.json `us` (~2 600 listings, market cap >= US$1 B), minus ETFs
// (exchange "ETF") and fund-like / non-common listings (FUNDLIKE_RE: funds, ETNs, preferred, depositary shares, notes,
// warrants, rights, units, "x %" coupons). Listings are grouped by SEC CIK (GOOG + GOOGL = one company). Skipped and
// counted: no CIK in https://www.sec.gov/files/company_tickers.json, foreign / fund filers (20-F, 40-F, N-CSR without a
// 10-K in the submissions), blank-check companies (SIC 6770), no us-gaap facts, companyfacts over 60 MB, latest 10-K
// older than 30 months, statements in a currency other than USD (Canadian 10-K filers). CIK_PREDECESSOR covers a
// ticker that moved to a new holding-company registrant before that registrant's first 10-K.
//
// Jobs (wired in ./index.mjs):
//   buildFundamentals(ctx)  incremental EDGAR refresh. Each run takes the companies whose cache entry is missing or older
//                           than 7 days, oldest first, never-fetched ones in catalog order = market cap, largest first (so
//                           the first run fills the Nasdaq-100 / S&P-500-sized names; that ordering is the resume cursor:
//                           every company is persisted as soon as it is done, so a cut-short run resumes where it stopped), at most 500 companies and
//                           80 min per run. Recommended cadence: DAILY (e.g. 02:00 ICT) → the ~2 450 companies refresh about
//                           every 5 days. SEC requests are spaced >= 220 ms (≈ 4.5 req/s; SEC allows 10/s); submissions
//                           (name, SIC, state, forms) are re-read at most every 30 days; companyfacts (3–60 MB) one company
//                           at a time, released right after extraction. Writes the private cache (below) and the public
//                           stock page analysis/us/<SYM>.json for every listing of the company. Measured on a desktop line:
//                           ~40 companies/min, RSS peak < 300 MB.
//   build(ctx)              daily. Cached fundamentals (companies with >= 3 fiscal years) + prices → analysis/us-stocks.json
//                           (full screener) + analysis/us-index.json (reduced: s, n, sector, p, iv, mc, pe; same set).
//                           Prices: ONE bulk call to the Nasdaq screener (api.nasdaq.com/api/screener/stocks, last sale +
//                           market cap of every listing); symbols it lacks fall back to ctx.market.quotes (our relay, daily
//                           close). Runs the EDGAR job first when the cache is empty.
//
// SEC needs a descriptive User-Agent: env SEC_USER_AGENT, else "BackComTrader/1.0 (+https://backcomtrader.vn)".
//
// Private cache (ctx.cache, not served):
//   us-fund/_index.json        {at, map: {SYM: cik}, skipped: {SYM: reason}}   (catalog listing → CIK, last run's view)
//   us-fund/_tickers.json      {at, map: {SYM: cik}}                           (company_tickers.json, reused for 24 h)
//   us-fund/_state.json        {lastRun, refreshed, skipped: {reason: n}, failed, queued, remaining, companies}
//   us-fund/<SYM>.json         one record per listing (listings of one CIK carry the same company data; fetched once):
//     {v: 2, s, cik, tickers: [SYM…], name, entity, sic, sicDesc, state, city, hq, fye, exchanges,
//      meta: {…submissions fields, forms: [annual forms seen], metaAt},
//      fin (bank/insurer: no DCF, no gross margin), fetched (ISO, companyfacts read),
//      skip? (reason; nothing below then),
//      years: [fy…]  last 11 fiscal years, ascending (the stock page shows the last 4)
//      ends:  ['YYYY-MM-DD'…]  fiscal year end of each year
//      filed: ['YYYY-MM-DD'…]  first 10-K filing that reported that year (no look-ahead for history jobs)
//      series: {rev, ni, ocf, capex (payments, positive), fcf, equity, assets, gp, opInc, debt, cash, buyback (raw sign),
//               div (paid, positive), dilShares (diluted weighted average)} — arrays aligned with years; USD (shares for
//               dilShares); null = not filed,
//      shares (current share count used for mc), sharesSrc ('dei' | 'diluted'), sharesEnd,
//      hist: {ni: [{fy, end, filed (first report), val}]  every annual net income on file (up to 25 years),
//             shares: [{end, val, filed, form, src: 'dei' | 'diluted'}]  cover-page shares outstanding per date (latest
//             filing per date) + annual diluted weighted average}}
//   Field names ends / filed / series.ni / series.dilShares / shares are a stable contract (index P/E job).
//   readFundamentals(cache, sym) returns the record; readCompanyHistory(cache, sym) the hist block (+ cik, name, fye).
//
// Fact selection (us-gaap, money in USD, shares in "shares"):
//   annual   = form 10-K / 10-K/A, duration 340–380 days; instants (balance sheet) taken at the same fiscal year ends.
//   per fiscal year end, per concept: the value from the latest `filed` filing (restatements win). Fiscal year label =
//   calendar year of the end date (an end in Jan 1–15 counts for the previous year: 52/53-week years).
//   Concept fallbacks (first found per year unless "max"):
//     rev     max of Revenues, RevenueFromContractWithCustomerExcludingAssessedTax, …IncludingAssessedTax, SalesRevenueNet,
//             SalesRevenueGoodsNet, SalesRevenueServicesNet, RevenuesNetOfInterestExpense, RegulatedAndUnregulatedOperatingRevenue;
//             else first of RegulatedOperatingRevenue, ElectricUtilityRevenue, OilAndGasRevenue, RealEstateRevenueNet,
//             OperatingLeasesIncomeStatementLeaseRevenue, HealthCareOrganizationRevenue, InterestAndDividendIncomeOperating
//     ni      NetIncomeLoss, NetIncomeLossAvailableToCommonStockholdersBasic, ProfitLoss
//     ocf     NetCashProvidedByUsedInOperatingActivities, …ContinuingOperations, NetCashProvidedByOperatingActivities
//     capex   max of PaymentsToAcquirePropertyPlantAndEquipment, PaymentsToAcquireProductiveAssets, PaymentsForCapitalImprovements,
//             PaymentsToAcquireOther{PropertyPlantAndEquipment|ProductiveAssets}, PaymentsToAcquireOilAndGasPropertyAndEquipment,
//             PaymentsToAcquireOilAndGasProperty, PaymentsToExploreAndDevelopOilAndGasProperties
//     fcf     ocf − capex (null when either is missing)
//     equity  StockholdersEquity, …IncludingPortionAttributableToNoncontrollingInterest, PartnersCapital (…IncludingPortion…), MembersEquity
//     gp      GrossProfit, else rev − cost of revenue: CostOfRevenue | CostOfGoodsAndServicesSold |
//             CostOfGoodsAndServiceExcludingDepreciationDepletionAndAmortization, else CostOfGoodsSold + CostOfServices
//             (either); a cost line under 30 % of CostsAndExpenses is a partial line (e.g. a health insurer's product
//             costs) and is not used. null for financials (SIC 6000–6411).
//     opInc   OperatingIncomeLoss
//     debt    LongTermDebt (incl. current maturities) + (ShortTermBorrowings | CommercialPaper); else noncurrent
//             (LongTermDebtNoncurrent | LongTermDebtAndCapitalLeaseObligations | LongTermNotesPayable) + current (DebtCurrent,
//             which already holds short-term borrowings, else LongTermDebtCurrent | …AndCapitalLeaseObligationsCurrent, +
//             ShortTermBorrowings | CommercialPaper; short-term alone is not used: it would understate a bank's debt);
//             else DebtLongtermAndShorttermCombinedAmount. Finance-lease liabilities are not added (borrowings only, like the
//             reference hub's D/E and net cash). null only without any debt fact.
//     cash    CashCashEquivalentsAndShortTermInvestments, else CashAndCashEquivalentsAtCarryingValue (or the restricted-cash
//             total) + ShortTermInvestments | MarketableSecuritiesCurrent | AvailableForSaleSecuritiesDebtSecuritiesCurrent
//     buyback net buybacks, raw cash-flow sign: −PaymentsForRepurchaseOfCommonStock (|…OfEquity) + ProceedsFromIssuanceOfCommonStock
//             (negative = cash returned; the page flips the sign)
//     div     PaymentsOfDividendsCommonStock, else PaymentsOfDividends, DividendsCommonStockCash, PaymentsOfOrdinaryDividends,
//             DistributionMadeToLimitedPartnerCashDistributionsPaid (partnerships)
//   shares   dei:EntityCommonStockSharesOutstanding at its latest date (cover page), unless it is missing or outside
//            0.75–1.33 × the last fiscal year's WeightedAverageNumberOfDilutedSharesOutstanding (multi-class issuers report
//            one class only) → then the diluted weighted average. A cover page newer than the 10-K at ~N× (N >= 2) the
//            diluted count is a forward split and is kept (prices are split-adjusted); a diluted count under 1 M is a
//            filer's scale error and is ignored. At build time, when the Nasdaq screener's class-equivalent share count
//            (market cap ÷ last sale) differs from ours by more than 35 % (unequal share classes, e.g. BRK.A / BRK.B), the
//            screener's count is used for that listing.
//
// Screener row (us-stocks.json; L = last fiscal year; money in USD, percentages as numbers, ratios as plain numbers):
//   p      last price (USD)                             mc   p × shares (USD; the page shows $…B / filters mc/1e9)
//   pe     mc / ni_L            (null when ni_L <= 0)   ps   mc / rev_L        pb   mc / equity_L (null when equity <= 0)
//   roe    ni_L / equity_L × 100 (null when equity <= 0)                       roa  ni_L / assets_L × 100
//   nm     ni_L / rev_L × 100   gm  gp_L / rev_L × 100  dy   div_L / mc × 100  de   debt_L / equity_L
//   rg     revenue CAGR over the last 3 fiscal years, % ((rev_L / rev_L-3)^(1/3) − 1; both > 0, else null)
//   pg     same on net income   fcf3  fcf > 0 in each of the last 3 fiscal years (null with < 3 known years)
//   moat   null (moat analysis is AI text: out of scope; the page shows "—")
//   dcfIn  {base, g1, r, gT, netcash, shares, method} — the page's 3-stage DCF (dcf3 in hub-analysis.js: 5 years at g1,
//          5 years fading linearly to gT, Gordon terminal value, all discounted at r):
//            base    = mean FCF of the last 3 fiscal years, or mean net income when FCF is unreliable (dcfBase)
//            g1      = mean of rg and pg (whichever exist) / 100, clamped to [0, sector cap]   (US_SECTOR_PARAMS)
//            r       = by Nasdaq sector (US_SECTOR_PARAMS), gT = 2.5 %
//            netcash = cash_L − debt_L (null when debt is unknown; the page adds it only when positive)
//            shares  = the share count used for mc
//          banks, brokers, exchanges and insurers are valued on the net-income base; not produced when an input is missing.
//   sector the Nasdaq screener's sector of the listing (same names as the reference hub), else our SIC grouping renamed.
//   iv     (dcf3(base, g1, r, gT) + max(0, netcash)) / shares  — exactly the page's scenarioIv() at g = g1, so the card,
//          the "Base" scenario and the table agree.
// Stock page (us/<SYM>.json): {s, n, desc (our own words from EDGAR facts), years (last 4 fiscal years), series{rev, ni,
//   fcf, capex (−payments, raw sign), equity, buyback (raw sign), gm, om, nm, roe (%, per year), de (×), at (×)},
//   fin{rev, gp, opInc, ni, assets, equity, debt, cash, ocf, capex, fcf, buyback, div, dilShares} (statement tables)}.
import { DEFAULT_UA } from './net.mjs';

export const SEC_DEFAULT_UA = DEFAULT_UA;
export const DCF = { r: 0.09, gT: 0.025, g1Min: 0, g1Max: 0.15, method: 'FCF avg 3y', npatMethod: 'NPAT avg 3y', fcfMinShare: 0.5 };
/**
 * Discount rate and growth cap by Nasdaq screener sector (the sector names the reference hub shows). Values read off the
 * reference's stock pages on 2026-12-04 (r: Technology 10 %, Consumer Discretionary / Finance / Energy / Basic Materials
 * 9.5 %, Health Care / Industrials / Telecommunications 9 %, Real Estate 8.5 %, Consumer Staples 8 %, Utilities 7.5 %;
 * cap: Finance 10 %, Utilities 6 %, else 15 %). Unknown sector → DCF.r / DCF.g1Max.
 */
export const US_SECTOR_PARAMS = {
  Technology: { r: 0.10, cap: 0.15 }, 'Consumer Discretionary': { r: 0.095, cap: 0.15 }, Finance: { r: 0.095, cap: 0.10 },
  Energy: { r: 0.095, cap: 0.15 }, 'Basic Materials': { r: 0.095, cap: 0.15 }, 'Health Care': { r: 0.09, cap: 0.15 },
  Industrials: { r: 0.09, cap: 0.15 }, Telecommunications: { r: 0.09, cap: 0.15 }, 'Real Estate': { r: 0.085, cap: 0.15 },
  'Consumer Staples': { r: 0.08, cap: 0.15 }, Utilities: { r: 0.075, cap: 0.06 },
};
/** Our SIC grouping → the Nasdaq sector name (only used when the screener has no sector for the listing). */
const SIC_TO_NASDAQ = { Financials: 'Finance', Materials: 'Basic Materials', Communication: 'Telecommunications' };
export const nasdaqSector = (ours) => SIC_TO_NASDAQ[ours] || ours || null;
export const LIMITS = { maxAgeDays: 7, perRun: 500, budgetMin: 80, secGapMs: 220, metaDays: 30, maxFactsMB: 60, minYears: 3 };
const KEEP_YEARS = 11; // the stock page shows the last 4; the index P/E job reads all of them
const DAYMS = 86_400_000;
const RELAY_UA = 'Mozilla/5.0 (compatible; chart-relay/1.0)';
const NASDAQ_URL = 'https://api.nasdaq.com/api/screener/stocks?tableonly=true&download=true';

/** Listings that are not common stock of an operating company. */
export const FUNDLIKE_RE = /\b(ETF|ETN|Funds?|Preferred|Depositary|Warrants?|Rights|Units?|Notes|Debentures|Subordinated|Baby Bonds?)\b|%/i;
/** Registrants whose ticker moved to a new holding company that has not filed a 10-K yet (2026 reorganizations). */
export const CIK_PREDECESSOR = { XOM: 34088 };

// SIC code → broad sector (our grouping; first match wins, specific ranges first). Overrides where the SIC code of the
// filer says little about the business.
const SIC_SECTORS = [
  [1300, 1399, 'Energy'], [2900, 2999, 'Energy'], [4922, 4925, 'Energy'],
  [2830, 2836, 'Health Care'], [3840, 3851, 'Health Care'], [5122, 5122, 'Health Care'], [8000, 8099, 'Health Care'], [8731, 8731, 'Health Care'],
  [2840, 2844, 'Consumer Staples'], [2000, 2199, 'Consumer Staples'], [100, 999, 'Consumer Staples'], [5140, 5149, 'Consumer Staples'],
  [5400, 5499, 'Consumer Staples'], [5912, 5912, 'Consumer Staples'], [5331, 5331, 'Consumer Staples'], [5399, 5399, 'Consumer Staples'],
  [3570, 3579, 'Technology'], [3660, 3699, 'Technology'], [3820, 3829, 'Technology'], [3861, 3861, 'Technology'], [7370, 7379, 'Technology'],
  [3630, 3639, 'Consumer Discretionary'], [3711, 3716, 'Consumer Discretionary'], [3750, 3751, 'Consumer Discretionary'],
  [3100, 3199, 'Consumer Discretionary'], [2200, 2399, 'Consumer Discretionary'], [2500, 2599, 'Consumer Discretionary'],
  [3900, 3999, 'Consumer Discretionary'], [4700, 4799, 'Consumer Discretionary'], [5200, 5999, 'Consumer Discretionary'],
  [7000, 7099, 'Consumer Discretionary'], [7200, 7299, 'Consumer Discretionary'],
  [2700, 2799, 'Communication'], [4800, 4899, 'Communication'], [7800, 7999, 'Communication'],
  [4900, 4999, 'Utilities'],
  [6324, 6324, 'Health Care'], [6500, 6553, 'Real Estate'], [6798, 6798, 'Real Estate'], [6000, 6799, 'Financials'],
  [1000, 1499, 'Materials'], [2400, 2499, 'Materials'], [2600, 2699, 'Materials'], [2800, 2899, 'Materials'], [3000, 3399, 'Materials'],
  [1500, 1799, 'Industrials'], [3400, 3599, 'Industrials'], [3600, 3659, 'Industrials'], [3700, 3799, 'Industrials'], [3800, 3899, 'Industrials'],
  [4000, 4699, 'Industrials'], [5000, 5199, 'Industrials'], [7300, 7399, 'Industrials'], [8100, 8999, 'Industrials'],
];
const SECTOR_OVERRIDE = {
  GOOGL: 'Communication', GOOG: 'Communication', META: 'Communication', AMZN: 'Consumer Discretionary', ABNB: 'Consumer Discretionary',
  DASH: 'Consumer Discretionary', BKNG: 'Consumer Discretionary', MELI: 'Consumer Discretionary', UBER: 'Industrials',
  V: 'Financials', MA: 'Financials', PYPL: 'Financials', SPGI: 'Financials', MCO: 'Financials', ADP: 'Industrials', PAYX: 'Industrials',
};
export function sicSector(sic) {
  const n = Number(sic);
  if (!n) return null;
  for (const [a, b, s] of SIC_SECTORS) if (n >= a && n <= b) return s;
  return 'Other';
}
/** Banks, credit, brokers, exchanges, insurers: FCF-based DCF and gross margin do not apply. */
export const isFinancialSic = (sic) => { const n = Number(sic); return n >= 6000 && n <= 6411; };

/** User-Agent for SEC: env SEC_USER_AGENT when set, else ours. */
export function secUa(env) { return String((env && env.SEC_USER_AGENT) || '').trim() || SEC_DEFAULT_UA; }

// ---------------- 3-stage DCF (same arithmetic as hub-analysis.js dcf3 / scenarioIv) ----------------
export function dcf3(base, g1, r, gT) {
  let cf = base, pv = 0, t;
  for (t = 1; t <= 5; t++) { cf *= 1 + g1; pv += cf / Math.pow(1 + r, t); }
  for (t = 6; t <= 10; t++) { cf *= 1 + (g1 + (gT - g1) * (t - 5) / 5); pv += cf / Math.pow(1 + r, t); }
  return pv + cf * (1 + gT) / (r - gT) / Math.pow(1 + r, 10);
}
export function ivFromDcf(d) { return (dcf3(d.base, d.g1, d.r, d.gT) + Math.max(0, d.netcash || 0)) / d.shares; }

// ---------------- fact extraction ----------------
const REV = ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax',
  'SalesRevenueNet', 'SalesRevenueGoodsNet', 'SalesRevenueServicesNet', 'RevenuesNetOfInterestExpense', 'RegulatedAndUnregulatedOperatingRevenue'];
const REV2 = ['RegulatedOperatingRevenue', 'ElectricUtilityRevenue', 'OilAndGasRevenue', 'RealEstateRevenueNet',
  'OperatingLeasesIncomeStatementLeaseRevenue', 'HealthCareOrganizationRevenue', 'InterestAndDividendIncomeOperating'];
const NI = ['NetIncomeLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic', 'ProfitLoss'];
const OCF = ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations', 'NetCashProvidedByOperatingActivities'];
const CAPEX = ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets', 'PaymentsForCapitalImprovements',
  'PaymentsToAcquireOtherPropertyPlantAndEquipment', 'PaymentsToAcquireOtherProductiveAssets', 'PaymentsToAcquireOilAndGasPropertyAndEquipment',
  'PaymentsToAcquireOilAndGasProperty', 'PaymentsToExploreAndDevelopOilAndGasProperties'];
const EQUITY = ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest', 'PartnersCapital',
  'PartnersCapitalIncludingPortionAttributableToNoncontrollingInterest', 'MembersEquity'];
const COGS = ['CostOfRevenue', 'CostOfGoodsAndServicesSold', 'CostOfGoodsAndServiceExcludingDepreciationDepletionAndAmortization'];
const STI = ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'];
const CASH = ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'];
const DIV = ['PaymentsOfDividendsCommonStock', 'PaymentsOfDividends', 'DividendsCommonStockCash', 'PaymentsOfOrdinaryDividends',
  'DistributionMadeToLimitedPartnerCashDistributionsPaid'];
const REPO = ['PaymentsForRepurchaseOfCommonStock', 'PaymentsForRepurchaseOfEquity'];
const DEBT = ['LongTermDebt', 'LongTermDebtNoncurrent', 'LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligations',
  'LongTermDebtAndCapitalLeaseObligationsCurrent', 'LongTermNotesPayable', 'DebtCurrent', 'ShortTermBorrowings', 'CommercialPaper',
  'DebtLongtermAndShorttermCombinedAmount', 'FinanceLeaseLiability', 'FinanceLeaseLiabilityNoncurrent', 'FinanceLeaseLiabilityCurrent'];
/** Every us-gaap concept the job reads (the fixtures keep only these). */
export const CONCEPTS = [...new Set([...REV, ...REV2, ...NI, ...OCF, ...CAPEX, ...EQUITY, 'GrossProfit', ...COGS, 'CostOfGoodsSold',
  'CostOfServices', 'CostsAndExpenses', 'OperatingIncomeLoss', 'Assets', ...DEBT, 'CashCashEquivalentsAndShortTermInvestments', ...CASH, ...STI,
  ...DIV, ...REPO, 'ProceedsFromIssuanceOfCommonStock', 'WeightedAverageNumberOfDilutedSharesOutstanding'])];

const isAnnualForm = (f) => f === '10-K' || f === '10-K/A';

/** Map end → fact for one concept: annual durations (or instants), latest filed wins. */
function factMap(gaap, concept, unit, instant) {
  const c = gaap[concept];
  const arr = c && c.units && c.units[unit];
  const best = new Map();
  if (!Array.isArray(arr)) return best;
  for (const f of arr) {
    if (!isAnnualForm(f.form) || f.val == null || !Number.isFinite(+f.val) || !f.end) continue;
    if (instant) { if (f.start) continue; } else {
      if (!f.start) continue;
      const days = (Date.parse(f.end) - Date.parse(f.start)) / DAYMS;
      if (!(days >= 340 && days <= 380)) continue;
    }
    const prev = best.get(f.end);
    if (!prev || String(f.filed) > String(prev.filed)) best.set(f.end, f);
  }
  return best;
}

function fyLabel(end) {
  const y = +end.slice(0, 4), m = +end.slice(5, 7), d = +end.slice(8, 10);
  return m === 1 && d <= 15 ? y - 1 : y;
}

/**
 * Extract the annual series from a companyfacts payload (+ submissions meta). Pure; returns {s, skip} when the filer
 * has no usable us-gaap annual data.
 */
export function extractFundamentals(facts, sub, sym, nowMs) {
  const gaap = facts && facts.facts && facts.facts['us-gaap'];
  if (!gaap) return { s: sym, skip: 'no us-gaap facts' };
  const M = (list, unit = 'USD', instant = false) => list.map((c) => factMap(gaap, c, unit, instant));
  const val = (m, end) => (m.has(end) ? +m.get(end).val : null);
  const first = (maps) => (end) => { for (const m of maps) if (m.has(end)) return val(m, end); return null; };
  const max = (maps) => (end) => { let v = null; for (const m of maps) if (m.has(end) && (v == null || val(m, end) > v)) v = val(m, end); return v; };
  const one = (c, unit = 'USD', instant = false) => { const m = factMap(gaap, c, unit, instant); return (end) => val(m, end); };
  const I = (c) => one(c, 'USD', true);

  const revM = M(REV), rev2M = M(REV2), niM = M(NI);
  const endsSet = new Set();
  for (const m of [...revM, ...rev2M, ...niM]) for (const e of m.keys()) endsSet.add(e);
  // one end per fiscal-year label (the latest), ascending
  const byLabel = new Map();
  for (const e of [...endsSet].sort()) byLabel.set(fyLabel(e), e);
  const allLabels = [...byLabel.keys()].sort((a, b) => a - b);
  const labels = allLabels.slice(-KEEP_YEARS);
  if (!labels.length) {
    const other = NI.map((c) => gaap[c] && gaap[c].units && Object.keys(gaap[c].units).find((u) => u !== 'USD')).find(Boolean);
    return { s: sym, skip: other ? `financial statements in ${other}, not USD` : 'no annual 10-K revenue or net income' };
  }
  const ends = labels.map((l) => byLabel.get(l));
  // when each fiscal year was first reported (earliest 10-K filing carrying its net income, else its revenue)
  const firstFiled = new Map();
  for (const list of [NI, [...REV, ...REV2]]) for (const c of list) {
    const arr = gaap[c] && gaap[c].units && gaap[c].units.USD;
    if (!Array.isArray(arr)) continue;
    for (const f of arr) {
      if (!isAnnualForm(f.form) || !f.start || !f.end || !f.filed) continue;
      const days = (Date.parse(f.end) - Date.parse(f.start)) / DAYMS;
      if (days < 340 || days > 380) continue;
      const k = list === NI ? 'n:' + f.end : 'r:' + f.end, p = firstFiled.get(k);
      if (!p || f.filed < p) firstFiled.set(k, f.filed);
    }
  }
  const filedOf = (e) => firstFiled.get('n:' + e) || firstFiled.get('r:' + e) || null;
  const lastEnd = ends[ends.length - 1];
  if (nowMs - Date.parse(lastEnd) > 30 * 31 * DAYMS) return { s: sym, skip: 'latest 10-K older than 30 months' };

  const rev1 = max(revM), rev2 = first(rev2M), ni = first(niM), ocf = first(M(OCF)), capex = max(M(CAPEX)), equity = first(M(EQUITY, 'USD', true));
  const gp = one('GrossProfit'), cogs = first(M(COGS)), cgs = one('CostOfGoodsSold'), csv = one('CostOfServices'), costs = one('CostsAndExpenses');
  const opInc = one('OperatingIncomeLoss'), assets = I('Assets');
  const ltd = I('LongTermDebt'), ltdN = I('LongTermDebtNoncurrent'), ltdC = I('LongTermDebtCurrent'), ltlN = I('LongTermDebtAndCapitalLeaseObligations');
  const ltlC = I('LongTermDebtAndCapitalLeaseObligationsCurrent'), notes = I('LongTermNotesPayable'), dCur = I('DebtCurrent');
  const stb = I('ShortTermBorrowings'), cp = I('CommercialPaper'), debtAll = I('DebtLongtermAndShorttermCombinedAmount');
  const cashSti = I('CashCashEquivalentsAndShortTermInvestments'), cash = first(M(CASH, 'USD', true)), sti = first(M(STI, 'USD', true));
  const div = first(M(DIV)), repo = first(M(REPO)), iss = one('ProceedsFromIssuanceOfCommonStock'), dil = one('WeightedAverageNumberOfDilutedSharesOutstanding', 'shares');
  const fin = isFinancialSic(sub && sub.sic);

  const S = { rev: [], ni: [], ocf: [], capex: [], fcf: [], equity: [], assets: [], gp: [], opInc: [], debt: [], cash: [], buyback: [], div: [], dilShares: [] };
  for (const e of ends) {
    const r = rev1(e) ?? rev2(e), n = ni(e), o = ocf(e), cx = capex(e);
    S.rev.push(r); S.ni.push(n); S.ocf.push(o); S.capex.push(cx);
    S.fcf.push(o != null && cx != null ? o - cx : null);
    S.equity.push(equity(e)); S.assets.push(assets(e));
    // gross profit, else revenue − a full cost-of-revenue line
    let g = null;
    if (!fin) {
      g = gp(e);
      if (g == null && r != null) {
        let c = cogs(e);
        if (c == null && (cgs(e) != null || csv(e) != null)) c = (cgs(e) || 0) + (csv(e) || 0);
        const tot = costs(e);
        if (c != null && c > 0 && !(tot != null && c < 0.3 * tot)) g = r - c;
      }
    }
    S.gp.push(g); S.opInc.push(opInc(e));
    // debt
    const st = stb(e) ?? cp(e);
    let debt = null;
    if (ltd(e) != null) debt = ltd(e) + (st || 0);
    else {
      const nc = ltdN(e) ?? ltlN(e) ?? notes(e), cu = ltdC(e) ?? ltlC(e);
      if (nc != null || cu != null || dCur(e) != null) {
        debt = (nc || 0) + (dCur(e) != null ? dCur(e) : (cu || 0) + (st || 0));
      } else if (debtAll(e) != null) debt = debtAll(e);
    }
    // finance-lease liabilities are NOT added (2026-12-04: the reference hub's D/E and net cash use borrowings only, e.g.
    // MSFT D/E 0.09, AMZN 0.16); lease-inclusive concepts still count when they are the only debt facts filed
    S.debt.push(debt);
    // cash: the larger of the combined concept and cash + short-term investments (some filers drop the combined line
    // in a later year, e.g. NVDA FY2026, which would otherwise lose its marketable securities)
    const cs = cashSti(e), cc = cash(e) != null ? cash(e) + (sti(e) || 0) : null;
    S.cash.push(cs != null && cc != null ? Math.max(cs, cc) : cs != null ? cs : cc);
    const rp = repo(e), is = iss(e);
    S.buyback.push(rp == null && is == null ? null : -(rp || 0) + (is || 0));
    S.div.push(div(e)); S.dilShares.push(dil(e));
  }

  // share count: cover-page shares at their latest date, checked against the diluted weighted average
  let shares = null, sharesSrc = null, sharesEnd = null;
  const dei = facts.facts.dei && facts.facts.dei.EntityCommonStockSharesOutstanding;
  const deiArr = (dei && dei.units && Array.isArray(dei.units.shares)) ? dei.units.shares : [];
  if (deiArr.length) {
    let lastE = '';
    for (const f of deiArr) if (f.end > lastE) lastE = f.end;
    const atEnd = deiArr.filter((f) => f.end === lastE);
    const lastFiled = atEnd.reduce((a, f) => (String(f.filed) > a ? String(f.filed) : a), '');
    const vals = [...new Set(atEnd.filter((f) => String(f.filed) === lastFiled).map((f) => +f.val))];
    const sum = vals.reduce((a, b) => a + b, 0);
    if (sum > 0) { shares = sum; sharesSrc = 'dei'; sharesEnd = lastE; }
  }
  // a few filers tag the diluted count in millions (scale error) → ignore values under 1 M shares
  const dilRaw = S.dilShares[S.dilShares.length - 1], dilL = dilRaw > 1e6 ? dilRaw : null;
  let deiOk = false;
  if (shares && dilL) {
    const k = shares / dilL;
    // same order as the diluted average, or a forward split after the fiscal year end (cover page newer than the 10-K)
    deiOk = (k >= 0.75 && k <= 1.33) || (sharesEnd > lastEnd && k >= 1.9 && Math.abs(k - Math.round(k)) <= 0.05 * k);
  }
  if (dilL && (!shares || !deiOk)) { shares = dilL; sharesSrc = 'diluted'; sharesEnd = lastEnd; }

  // history for other jobs: every annual net income, cover-page shares per date, annual diluted average
  const hist = { ni: [], shares: [] };
  for (const l of allLabels.slice(-25)) {
    const e = byLabel.get(l);
    for (const m of niM) if (m.has(e)) { const f = m.get(e); hist.ni.push({ fy: l, end: e, filed: filedOf(e), val: +f.val }); break; }
  }
  const deiBy = new Map();
  for (const f of deiArr) { if (!(+f.val > 0)) continue; const p = deiBy.get(f.end); if (!p || String(f.filed) > String(p.filed)) deiBy.set(f.end, f); }
  for (const f of [...deiBy.values()].sort((a, b) => (a.end < b.end ? -1 : 1)).slice(-80)) hist.shares.push({ end: f.end, val: +f.val, filed: f.filed || null, form: f.form || null, src: 'dei' });
  for (const f of factMap(gaap, 'WeightedAverageNumberOfDilutedSharesOutstanding', 'shares', false).values()) if (+f.val > 1e6) hist.shares.push({ end: f.end, val: +f.val, filed: f.filed || null, form: f.form || null, src: 'diluted' });
  hist.shares.sort((a, b) => (a.end < b.end ? -1 : a.end > b.end ? 1 : 0));

  return {
    v: 2, s: sym, cik: facts.cik != null ? String(facts.cik) : null, entity: facts.entityName || null,
    name: (sub && sub.name) || facts.entityName || null, sic: (sub && sub.sic) || null, sicDesc: (sub && sub.sicDescription) || null,
    state: (sub && (sub.stateOfIncorporationDescription || sub.stateOfIncorporation)) || null,
    city: (sub && sub.addresses && sub.addresses.business && sub.addresses.business.city) || null,
    hq: (sub && sub.addresses && sub.addresses.business && sub.addresses.business.stateOrCountry) || null,
    fye: (sub && sub.fiscalYearEnd) || null, exchanges: (sub && sub.exchanges) || [], fin,
    years: labels, ends, filed: ends.map(filedOf), series: S, shares, sharesSrc, sharesEnd, hist,
    fetched: new Date(nowMs).toISOString(),
  };
}

// ---------------- derived numbers ----------------
const pct = (a, b) => (a != null && b != null && b > 0 ? a / b * 100 : null);
const rnd = (x, d = 2) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
const at = (arr, i) => (i >= 0 && i < arr.length ? arr[i] : null);
/** CAGR (%) between the value 3 fiscal years back and the last one; both must be positive. */
export function cagr3(arr) {
  const L = arr.length - 1, a = at(arr, L - 3), b = at(arr, L);
  if (a == null || b == null || !(a > 0) || !(b > 0)) return null;
  return (Math.pow(b / a, 1 / 3) - 1) * 100;
}

export function sectorOf(f) { return SECTOR_OVERRIDE[f.s] || sicSector(f.sic) || f.sicDesc || null; }

/** Display name: the catalog name without share-class suffixes, else the SEC name. */
export function cleanName(catName, f) {
  const n = String(catName || '').replace(/\s+(Class [A-Z]\b.*|Common Stock.*|Ordinary Shares.*|Capital Stock.*)$/i, '').trim();
  return n || (f && (f.name || f.entity)) || '';
}

/**
 * DCF base: mean FCF of the last 3 fiscal years, unless free cash flow is "unreliable" — any of those years missing,
 * ≤ 0, or below half of that year's (positive) net income, or a bank / insurer / Finance-sector company — then the mean
 * net income of the same 3 years ("NPAT avg 3y"). null when the chosen mean is not positive or a year is missing.
 */
export function dcfBase(f, sector) {
  const S = f.series, fcf = S.fcf.slice(-3), ni = S.ni.slice(-3);
  const mean = (a) => (a.length === 3 && a.every((v) => v != null) ? a.reduce((x, y) => x + y, 0) / 3 : null);
  const finCo = f.fin || sector === 'Finance';
  const fcfOk = !finCo && fcf.length === 3 && fcf.every((v, i) => v != null && v > 0 && !(ni[i] > 0 && v < DCF.fcfMinShare * ni[i]));
  if (fcfOk) { const m = mean(fcf); if (m > 0) return { base: m, method: DCF.method }; }
  const m = mean(ni);
  return m > 0 ? { base: m, method: DCF.npatMethod } : null;
}

/** One screener row (us-stocks.json) from cached fundamentals + a price (+ optional share count override). */
export function deriveRow(f, price, name, sharesOverride = null, sector = null) {
  const S = f.series, L = S.rev.length - 1;
  const p = price != null && price > 0 ? price : null;
  const sh = sharesOverride > 0 ? sharesOverride : f.shares > 0 ? f.shares : null;
  const mc = p != null && sh ? p * sh : null;
  const ni = at(S.ni, L), rev = at(S.rev, L), eq = at(S.equity, L), assets = at(S.assets, L), debt = at(S.debt, L);
  const eqPos = eq != null && eq > 0;
  const rg = cagr3(S.rev), pg = cagr3(S.ni);
  const last3 = S.fcf.slice(-3);
  const fcf3 = last3.length === 3 && last3.every((v) => v != null) ? last3.every((v) => v > 0) : null;
  const sec = sector || nasdaqSector(sectorOf(f));
  let dcfIn = null, iv = null;
  const b = dcfBase(f, sec);
  if (b && sh && p) {
    const prm = US_SECTOR_PARAMS[sec] || { r: DCF.r, cap: DCF.g1Max };
    const gs = [rg, pg].filter((x) => x != null);
    const g = gs.length ? gs.reduce((a, x) => a + x, 0) / gs.length / 100 : 0;
    const cash = at(S.cash, L);
    dcfIn = {
      base: Math.round(b.base), g1: rnd(Math.min(prm.cap, Math.max(DCF.g1Min, g)), 4), r: prm.r, gT: DCF.gT,
      netcash: cash != null && debt != null ? cash - debt : null, shares: sh, method: b.method,
    };
    iv = ivFromDcf(dcfIn);
    if (!(iv > 0) || !Number.isFinite(iv)) { iv = null; dcfIn = null; }
  }
  return {
    s: f.s, n: name || f.name || f.s, sector: sec, moat: null,
    p, ps: mc != null && rev > 0 ? rnd(mc / rev) : null, iv, mc: mc != null ? Math.round(mc) : null,
    pe: mc != null && ni > 0 ? rnd(mc / ni) : null, pb: mc != null && eqPos ? rnd(mc / eq) : null,
    roe: eqPos ? rnd(pct(ni, eq)) : null, roa: rnd(pct(ni, assets)), nm: rnd(pct(ni, rev)), gm: rnd(pct(at(S.gp, L), rev)),
    dy: mc != null && at(S.div, L) != null ? rnd(at(S.div, L) / mc * 100) : null,
    de: debt != null && eqPos ? rnd(debt / eq) : null, rg: rnd(rg), pg: rnd(pg), fcf3, dcfIn,
    fy: f.years[L] ?? null,
  };
}

const MONTHS = ['tháng 1', 'tháng 2', 'tháng 3', 'tháng 4', 'tháng 5', 'tháng 6', 'tháng 7', 'tháng 8', 'tháng 9', 'tháng 10', 'tháng 11', 'tháng 12'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const title = (s) => String(s || '').toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** Our own short neutral description from EDGAR facts (SIC label, state, HQ city, fiscal year end, exchange). */
export function describe(f) {
  const m = f.fye && /^\d{4}$/.test(f.fye) ? +f.fye.slice(0, 2) - 1 : null;
  const ex = (f.exchanges || []).filter(Boolean)[0];
  const vi = [], en = [];
  if (f.sicDesc) { vi.push(`Ngành theo mã SIC ${f.sic}: ${f.sicDesc}.`); en.push(`Industry (SIC ${f.sic}): ${f.sicDesc}.`); }
  if (f.state) { vi.push(`Đăng ký thành lập tại ${f.state}${f.city ? `, trụ sở tại ${title(f.city)}${f.hq ? ` (${f.hq})` : ''}` : ''}.`); en.push(`Incorporated in ${f.state}${f.city ? `, headquartered in ${title(f.city)}${f.hq ? ` (${f.hq})` : ''}` : ''}.`); }
  if (m != null && m >= 0 && m < 12) { vi.push(`Năm tài chính kết thúc vào ${MONTHS[m]}.`); en.push(`Fiscal year ends in ${MONTHS_EN[m]}.`); }
  if (ex) { vi.push(`Niêm yết trên ${ex}; báo cáo năm (10-K) nộp cho SEC.`); en.push(`Listed on ${ex}; files annual reports (10-K) with the SEC.`); }
  return { vi: vi.join(' '), en: en.join(' ') };
}

/** Stock page payload (us/<SYM>.json). */
export function stockPage(f, name) {
  const S = f.series, n = f.years.length, from = Math.max(0, n - 4);
  const sl = (a) => a.slice(from);
  const per = (num, den) => sl(num).map((v, i) => rnd(pct(v, sl(den)[i])));
  const d = describe(f);
  return {
    s: f.s, n: name || f.name || f.s, desc: d.vi, desc_en: d.en, years: sl(f.years),
    series: {
      rev: sl(S.rev), ni: sl(S.ni), fcf: sl(S.fcf), capex: sl(S.capex).map((v) => (v == null ? null : -v)), equity: sl(S.equity),
      buyback: sl(S.buyback), gm: per(S.gp, S.rev), om: per(S.opInc, S.rev), nm: per(S.ni, S.rev),
      roe: sl(S.ni).map((v, i) => { const e = sl(S.equity)[i]; return e != null && e > 0 ? rnd(pct(v, e)) : null; }),
      // borrowings / equity and revenue / average total assets (opening + closing), per fiscal year
      de: sl(S.debt).map((v, i) => { const e = sl(S.equity)[i]; return v != null && e != null && e > 0 ? rnd(v / e) : null; }),
      at: sl(S.rev).map((v, i) => { const k = from + i, a = S.assets[k], a0 = k > 0 ? S.assets[k - 1] : null, avg = a != null && a0 != null ? (a + a0) / 2 : a; return v != null && avg > 0 ? rnd(v / avg) : null; }),
    },
    // statement lines for the 4-year tables (USD, raw filer signs except capex / dividends as cash out, positive)
    fin: {
      rev: sl(S.rev), gp: sl(S.gp), opInc: sl(S.opInc), ni: sl(S.ni), assets: sl(S.assets), equity: sl(S.equity), debt: sl(S.debt),
      cash: sl(S.cash), ocf: sl(S.ocf), capex: sl(S.capex), fcf: sl(S.fcf), buyback: sl(S.buyback), div: sl(S.div), dilShares: sl(S.dilShares),
    },
    updated: f.fetched,
  };
}

// ---------------- validation ----------------
const NUMK = ['p', 'ps', 'iv', 'mc', 'pe', 'pb', 'roe', 'roa', 'nm', 'gm', 'dy', 'de', 'rg', 'pg'];
export function validateStocks(j) {
  if (!j || !Array.isArray(j.rows) || !j.rows.length) throw new Error('no rows');
  for (const r of j.rows) {
    if (!r || typeof r.s !== 'string' || !r.s) throw new Error('row without symbol');
    for (const k of NUMK) if (r[k] != null && !Number.isFinite(r[k])) throw new Error(`${r.s}.${k} not a number`);
  }
  return true;
}
function validatePage(j) {
  if (!j || !Array.isArray(j.years) || !j.years.length || !j.series) throw new Error('empty page');
  for (const [k, v] of Object.entries(j.series)) if (!Array.isArray(v) || v.length !== j.years.length) throw new Error('series ' + k);
  return true;
}

// ---------------- universe ----------------
/**
 * Every US common-stock listing of the relay catalog: [{s, name}] in catalog order (market cap, largest first).
 * ETFs (exchange "ETF") and FUNDLIKE_RE names are left out.
 */
export function usUniverse(market) {
  const rows = (market && typeof market.catalog === 'function' && market.catalog().rows) || [];
  const out = [];
  for (const r of rows) {
    if (!Array.isArray(r) || typeof r[0] !== 'string' || !r[0].startsWith('US:')) continue;
    if (r[2] === 'ETF' || FUNDLIKE_RE.test(String(r[1] || ''))) continue;
    out.push({ s: r[0].slice(3), name: r[1] });
  }
  return out;
}

// ---------------- SEC access ----------------
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const lastSec = { t: 0 };
async function secJson(ctx, url, opts, extra = {}) {
  const gap = opts.secGapMs ?? LIMITS.secGapMs;
  const wait = lastSec.t + gap - Date.now();
  if (wait > 0) await pause(wait);
  lastSec.t = Date.now();
  try {
    return await ctx.net.json(url, { headers: { 'User-Agent': secUa(ctx.env), Accept: 'application/json' }, timeoutMs: 90_000, retries: 2, backoffMs: opts.backoffMs ?? 3000, ...extra });
  } finally { lastSec.t = Date.now(); }
}
export const cik10 = (cik) => String(cik).padStart(10, '0');
const symRel = (sym) => `us-fund/${sym}.json`;

async function tickerMap(ctx, opts) {
  const cached = await ctx.cache.readJson('us-fund/_tickers.json');
  if (cached && cached.map && ctx.now() - Date.parse(cached.at || 0) < DAYMS && !opts.force) return cached.map;
  try {
    const j = await secJson(ctx, 'https://www.sec.gov/files/company_tickers.json', opts);
    const map = {};
    // first entry per ticker wins (the file lists the primary registrant first)
    for (const r of Object.values(j || {})) if (r && r.ticker && r.cik_str) { const t = String(r.ticker).toUpperCase(); if (!(t in map)) map[t] = r.cik_str; }
    if (Object.keys(map).length < 1000 && !opts.allowSmallTickerMap) throw new Error('company_tickers.json: too few rows');
    await ctx.cache.writeJson('us-fund/_tickers.json', { at: new Date(ctx.now()).toISOString(), map });
    return map;
  } catch (e) {
    const old = cached;
    if (old && old.map) { ctx.log?.warn?.(`[us-stocks] ticker map refresh failed (${e.message}); using the cached one`); return old.map; }
    throw e;
  }
}
const cikOf = (map, s) => map[s] || map[s.replace('.', '-')] || map[s.replace('.', '')] || null;

/** Submissions → the meta we keep (+ the annual forms seen, to skip foreign / fund filers before companyfacts). */
async function readMeta(ctx, cik, opts) {
  const sub = await secJson(ctx, `https://data.sec.gov/submissions/CIK${cik10(cik)}.json`, opts);
  const forms = [...new Set(((sub.filings && sub.filings.recent && sub.filings.recent.form) || []).filter((f) => /^(10-K|10-KT|20-F|40-F|N-CSR|N-CEN)(\/A)?$/.test(f)))];
  const older = Boolean(sub.filings && Array.isArray(sub.filings.files) && sub.filings.files.length);
  return { name: sub.name, sic: sub.sic, sicDescription: sub.sicDescription, stateOfIncorporation: sub.stateOfIncorporation,
    stateOfIncorporationDescription: sub.stateOfIncorporationDescription, fiscalYearEnd: sub.fiscalYearEnd, exchanges: sub.exchanges,
    addresses: { business: sub.addresses && sub.addresses.business ? { city: sub.addresses.business.city, stateOrCountry: sub.addresses.business.stateOrCountry } : null },
    forms, older, metaAt: new Date(ctx.now()).toISOString() };
}
/** Why a filer is out before its companyfacts is downloaded (null = go ahead). */
function metaSkip(meta) {
  if (String(meta.sic) === '6770') return 'blank-check company (SIC 6770)';
  const has10K = meta.forms.some((f) => f.startsWith('10-K'));
  if (!has10K && meta.forms.some((f) => /^(20-F|40-F)/.test(f))) return 'foreign filer (20-F / 40-F)';
  if (!has10K && meta.forms.some((f) => /^N-C/.test(f))) return 'investment company (N-CSR)';
  return null;
}

/** Submissions (cached 30 days) + companyfacts of one CIK → extracted fundamentals or {skip}. */
async function fetchCompany(ctx, s, cik, prev, opts) {
  const metaDays = opts.metaDays ?? LIMITS.metaDays;
  let meta = prev && prev.meta && String(prev.cik) === String(cik) && ctx.now() - Date.parse(prev.meta.metaAt || 0) < metaDays * DAYMS ? prev.meta : null;
  if (!meta) meta = await readMeta(ctx, cik, opts);
  const why = metaSkip(meta);
  if (why) return { s, skip: why, meta };
  let facts;
  const maxBytes = (opts.maxFactsMB ?? LIMITS.maxFactsMB) * 1024 * 1024;
  try { facts = await secJson(ctx, `https://data.sec.gov/api/xbrl/companyfacts/CIK${cik10(cik)}.json`, opts, { maxBytes, retries: 1 }); } catch (e) {
    if (e.status === 404) return { s, skip: 'no XBRL companyfacts', meta };
    if (e.status === 413) return { s, skip: `companyfacts over ${opts.maxFactsMB ?? LIMITS.maxFactsMB} MB`, meta };
    throw e;
  }
  const f = extractFundamentals(facts, meta, s, ctx.now());
  facts = null; // release the parsed payload before the next company
  return { ...f, meta };
}

/**
 * Incremental EDGAR refresh (see the header). opts: symbols (subset), maxAgeDays (7), perRun (500 companies),
 * budgetMs (80 min), secGapMs (220), metaDays (30), maxFactsMB (60), force.
 */
export async function buildFundamentals(ctx, opts = {}) {
  const t0 = Date.now(), now = ctx.now();
  const cat = usUniverse(ctx.market);
  const names = new Map(cat.map((x) => [x.s, x.name]));
  const universe = opts.symbols || cat.map((x) => x.s);
  const maxAge = (opts.maxAgeDays ?? LIMITS.maxAgeDays) * DAYMS, perRun = opts.perRun ?? LIMITS.perRun, budget = opts.budgetMs ?? LIMITS.budgetMin * 60_000;
  const map = await tickerMap(ctx, opts);
  // listing → CIK, grouped by company (catalog order)
  const byCik = new Map(), noCik = {}, idx = {};
  for (const s of universe) {
    const cik = cikOf(map, s);
    if (!cik) { noCik[s] = 'no CIK in company_tickers.json'; continue; }
    idx[s] = cik;
    if (!byCik.has(String(cik))) byCik.set(String(cik), []);
    byCik.get(String(cik)).push(s);
  }
  await ctx.cache.writeJson('us-fund/_index.json', { at: new Date(now).toISOString(), map: idx, skipped: noCik });
  const queue = [];
  let order = 0;
  for (const [cik, syms] of byCik) {
    const c = await ctx.cache.readJson(symRel(syms[0]));
    const at0 = c && c.fetched ? Date.parse(c.fetched) : 0;
    if (opts.force || now - at0 >= maxAge) queue.push({ cik, syms, at0, order: order++, prev: c });
    else order++;
  }
  queue.sort((a, b) => a.at0 - b.at0 || a.order - b.order);
  const skipped = {}, bump = (why) => { skipped[why] = (skipped[why] || 0) + 1; };
  if (Object.keys(noCik).length) skipped['no CIK in company_tickers.json'] = Object.keys(noCik).length;
  let ok = 0, failed = 0, consecutive = 0, done = 0, lastErr = null;
  for (const q of queue) {
    if (done >= perRun) break;
    if (Date.now() - t0 > budget) { ctx.log?.info?.(`[us-stocks] fundamentals budget reached after ${done} companies`); break; }
    const s = q.syms[0];
    done++;
    try {
      let f = await fetchCompany(ctx, s, q.cik, q.prev, opts);
      // a new holding-company registrant without a 10-K yet: the history lives under the predecessor's CIK
      const pred = q.syms.map((x) => CIK_PREDECESSOR[x]).find(Boolean);
      if (f.skip && pred && String(pred) !== String(q.cik)) f = await fetchCompany(ctx, s, pred, null, opts);
      consecutive = 0;
      const rec = { ...f, cik: String(q.cik), tickers: q.syms, fetched: new Date(ctx.now()).toISOString() };
      // one record per listing (same company data; GOOG and GOOGL both get one)
      for (const sym of q.syms) await ctx.cache.writeJson(symRel(sym), { ...rec, s: sym });
      if (f.skip) { bump(f.skip); ctx.log?.info?.(`[us-stocks] ${s}: skipped (${f.skip})`); continue; }
      for (const sym of q.syms) await ctx.store.writeJson(`analysis/us/${sym}.json`, stockPage({ ...f, s: sym }, cleanName(names.get(sym), f)), { validate: validatePage });
      ok++;
    } catch (e) {
      failed++; consecutive++; lastErr = e;
      ctx.log?.warn?.(`[us-stocks] ${s} (CIK ${q.cik}): ${e.message}`);
      if (e.status === 403 || e.status === 429 || consecutive >= 5) {
        await saveState(ctx, now, { refreshed: ok, skipped, failed, queued: queue.length, stopped: e.message });
        throw new Error(`us-stocks fundamentals: SEC refused or failing (${e.message}); ${ok} companies refreshed`);
      }
    }
  }
  const info = { refreshed: ok, skipped, failed, queued: queue.length, remaining: Math.max(0, queue.length - done), companies: byCik.size };
  await saveState(ctx, now, info);
  if (!ok && failed) throw new Error(`us-stocks fundamentals: every company failed (${lastErr && lastErr.message})`);
  return info;
}
async function saveState(ctx, now, info) {
  try { await ctx.cache.writeJson('us-fund/_state.json', { lastRun: new Date(now).toISOString(), ...info }); } catch { /* best effort */ }
}

/** The cached company record behind a listing (null when unknown or skipped). */
export async function readFundamentals(cache, sym) {
  const f = await cache.readJson(symRel(sym));
  return f && !f.skip && f.series ? f : null;
}

/**
 * For other jobs (e.g. an index P/E history): annual net income by fiscal year with period end and filing date, and
 * the shares-outstanding history. Returns {s, cik, name, fye, ni: [{fy, end, filed, val}], shares: [{end, val, filed,
 * form, src}]} or null.
 */
export async function readCompanyHistory(cache, sym) {
  const f = await readFundamentals(cache, sym);
  if (!f || !f.hist) return null;
  return { s: sym, cik: f.cik, name: f.name, fye: f.fye, ni: f.hist.ni, shares: f.hist.shares };
}

// ---------------- prices ----------------
/** One call for every listing: {SYM: {p, sh}} (sh = market cap ÷ last sale, class-equivalent shares). */
export async function nasdaqPrices(ctx, { minRows = 500 } = {}) {
  const j = await ctx.net.json(NASDAQ_URL, { headers: { 'User-Agent': RELAY_UA, Accept: 'application/json' }, timeoutMs: 60_000, retries: 1, backoffMs: 3000 });
  const rows = j && j.data && Array.isArray(j.data.rows) ? j.data.rows : null;
  if (!rows) throw new Error('nasdaq screener: malformed answer');
  const out = {};
  for (const r of rows) {
    const s = String(r.symbol || '').trim().replace('/', '.');
    const p = parseFloat(String(r.lastsale || '').replace(/[$,]/g, ''));
    const mc = parseFloat(String(r.marketCap || '').replace(/,/g, ''));
    const sec = String(r.sector || '').trim();
    if (s && p > 0) out[s] = { p, sh: mc > 0 ? mc / p : null, sector: sec && sec !== 'N/A' ? sec : null };
  }
  if (Object.keys(out).length < minRows) throw new Error('nasdaq screener: too few rows');
  return out;
}

async function loadCached(ctx, universe, minYears) {
  const out = [];
  for (const s of universe) {
    const f = await ctx.cache.readJson(symRel(s));
    if (f && !f.skip && f.series && Array.isArray(f.years) && f.years.length >= minYears) out.push({ ...f, s });
  }
  return out;
}

/** Daily: prices + cached fundamentals → analysis/us-stocks.json + analysis/us-index.json. */
export async function build(ctx, opts = {}) {
  const cat = usUniverse(ctx.market);
  const names = new Map(cat.map((x) => [x.s, x.name]));
  const universe = opts.symbols || cat.map((x) => x.s);
  const minYears = opts.minYears ?? LIMITS.minYears;
  let funds = await loadCached(ctx, universe, minYears);
  if (!funds.length) {
    ctx.log?.info?.('[us-stocks] fundamentals cache empty: running the EDGAR job first');
    await buildFundamentals(ctx, opts);
    funds = await loadCached(ctx, universe, minYears);
    if (!funds.length) throw new Error('us-stocks: fundamentals cache is empty (EDGAR job produced nothing); kept the last good files');
  }
  let bulk = {};
  try { bulk = await nasdaqPrices(ctx, { minRows: opts.minPriceRows }); } catch (e) { ctx.log?.warn?.(`[us-stocks] bulk prices failed (${e.message}); using the relay`); }
  const missing = funds.filter((f) => !bulk[f.s]).map((f) => 'US:' + f.s);
  const quotes = {};
  for (let i = 0; i < missing.length; i += 100) {
    Object.assign(quotes, (await ctx.market.quotes(missing.slice(i, i + 100))) || {});
    if (i + 100 < missing.length) await pause(opts.quotePauseMs ?? 1000);
  }
  const priceOf = (s) => (bulk[s] ? bulk[s].p : quotes['US:' + s] && quotes['US:' + s].last > 0 ? quotes['US:' + s].last : null);
  const priced = funds.filter((f) => priceOf(f.s) != null).length;
  if (priced < Math.max(1, Math.ceil(funds.length * 0.5))) throw new Error(`us-stocks: only ${priced}/${funds.length} prices; kept the last good files`);
  const rows = funds.map((f) => {
    const b = bulk[f.s];
    // unequal share classes: the screener's class-equivalent count when ours is far off
    const over = b && b.sh && f.shares && Math.abs(b.sh / f.shares - 1) > 0.35 ? b.sh : null;
    return deriveRow(f, priceOf(f.s), cleanName(names.get(f.s), f), over, b && b.sector);
  }).sort((a, b) => (b.mc ?? -1) - (a.mc ?? -1));
  const updated = new Date(ctx.now()).toISOString().slice(0, 10);
  await ctx.store.writeJson('analysis/us-stocks.json', { updated, rows }, { validate: validateStocks });
  await ctx.store.writeJson('analysis/us-index.json', { updated, rows: rows.map((r) => ({ s: r.s, n: r.n, sector: r.sector, p: r.p, iv: r.iv, mc: r.mc, pe: r.pe })) }, { validate: validateStocks });
  return { rows: rows.length, priced, bulk: funds.filter((f) => bulk[f.s]).length, valued: rows.filter((r) => r.iv != null).length };
}
