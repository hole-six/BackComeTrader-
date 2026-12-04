// Hub data jobs: US stocks from SEC EDGAR (server/lib/hubdata/us-stocks.mjs) and VN prices / OHLC
// (server/lib/hubdata/vn-prices.mjs). Recorded, trimmed upstream payloads in fixtures/hubdata/ (sec-*, vnd-*); the
// network is faked by URL, nothing leaves the machine. Files land in a DataStore under os.tmpdir().
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { DataStore } from '../lib/hubdata/store.mjs';
import { Net, DEFAULT_UA } from '../lib/hubdata/net.mjs';
import { Market } from '../lib/market/index.mjs';
import * as US from '../lib/hubdata/us-stocks.mjs';
import * as VN from '../lib/hubdata/vn-prices.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIX = join(HERE, 'fixtures', 'hubdata');
const fx = (name) => JSON.parse(readFileSync(join(FIX, name), 'utf8'));
// the page's own pure core (UMD: module.exports when loaded in Node)
const CORE = createRequire(import.meta.url)(join(HERE, '..', '..', 'assets', 'js', 'pages', 'hub-analysis.js'));

// Thursday 2026-12-03 10:00 ICT (inside VN hours)
const NOW_IN = Date.UTC(2026, 11, 3, 3, 0);
// Saturday 2026-12-05 10:00 ICT
const NOW_OUT = Date.UTC(2026, 11, 5, 3, 0);
const silent = { info() {}, warn() {}, error() {} };
const json = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const CIKS = { '0000320193': 'AAPL', '0000789019': 'MSFT', '0000019617': 'JPM' };
/** Fake upstreams by URL. `fail`: hosts answering 500. Records every request and its User-Agent. */
function fakeFetch({ fail = new Set(), vnBody = null, tickers = null, subs = {} } = {}) {
  const f = {
    calls: [],
    async fetch(url, init = {}) {
      const u = new URL(url);
      f.calls.push({ url: String(url), host: u.host, ua: init.headers && init.headers['User-Agent'] });
      if (fail.has(u.host)) return json({ error: 'boom' }, 500);
      if (u.host === 'www.sec.gov' && u.pathname === '/files/company_tickers.json') return json(tickers || fx('sec-company-tickers.json'));
      if (u.host === 'api.nasdaq.com') return json(fx('nasdaq-screener.json'));
      let m = u.pathname.match(/^\/api\/xbrl\/companyfacts\/CIK(\d{10})\.json$/);
      if (u.host === 'data.sec.gov' && m) return CIKS[m[1]] ? json(fx(`sec-companyfacts-${CIKS[m[1]]}.json`)) : json({ message: 'nf' }, 404);
      m = u.pathname.match(/^\/submissions\/CIK(\d{10})\.json$/);
      if (u.host === 'data.sec.gov' && m) return subs[m[1]] ? json(subs[m[1]]) : CIKS[m[1]] ? json(fx(`sec-submissions-${CIKS[m[1]]}.json`)) : json({ message: 'nf' }, 404);
      if (u.host === 'api-finfo.vndirect.com.vn') {
        const body = vnBody || fx('vnd-stock-prices.json');
        const day = (u.searchParams.get('q') || '').match(/^date:(d{4}-d{2}-d{2})$/); // one session only
        return json(day && Array.isArray(body.data) ? { ...body, data: body.data.filter((r) => r.date === day[1]) } : body);
      }
      if (u.host === 'dchart-api.vndirect.com.vn') {
        const s = u.searchParams.get('symbol');
        try { return json(fx(`vnd-dchart-${s}.json`)); } catch { return json({ s: 'no_data', t: [], o: [], h: [], l: [], c: [], v: [] }); }
      }
      return json({ error: 'unexpected ' + u.host }, 599);
    },
  };
  return f;
}

function makeCtx({ now = NOW_IN, env = {}, fetch, quotes = null, market = null } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'bct-hubdata-usvn-'));
  const net = new Net({ fetchImpl: fetch.fetch, gapMs: 0, sleepImpl: async () => {} });
  const realMarket = new Market({ fetchImpl: fetch.fetch, now: () => now, log: silent });
  const mkt = market || {
    symbol: (id) => realMarket.symbol(id),
    catalog: () => realMarket.catalog(),
    async quotes(ids) { const o = {}; for (const id of ids) if (quotes && quotes[id] != null) o[id] = { last: quotes[id], prev: quotes[id], chgPct: 0, t: 0 }; return o; },
    vnBars: (...a) => realMarket.vnBars(...a),
  };
  const ctx = { store: new DataStore({ dir: join(root, 'data'), log: silent }), cache: new DataStore({ dir: join(root, 'cache'), log: silent }), net, market: mkt, now: () => now, log: silent, env };
  return { ctx, root, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}
const FOPTS = { secGapMs: 0, backoffMs: 0, allowSmallTickerMap: true, minPriceRows: 3, quotePauseMs: 0, symbols: ['AAPL', 'MSFT', 'JPM'] };
const PRICES = { 'US:AAPL': 280, 'US:MSFT': 480, 'US:JPM': 300 };

describe('us-stocks: EDGAR extraction and ratios', () => {
  const aapl = US.extractFundamentals(fx('sec-companyfacts-AAPL.json'), fx('sec-submissions-AAPL.json'), 'AAPL', NOW_IN);
  const msft = US.extractFundamentals(fx('sec-companyfacts-MSFT.json'), fx('sec-submissions-MSFT.json'), 'MSFT', NOW_IN);
  const jpm = US.extractFundamentals(fx('sec-companyfacts-JPM.json'), fx('sec-submissions-JPM.json'), 'JPM', NOW_IN);

  test('annual 10-K series: fiscal years, concept fallbacks, latest filed wins', () => {
    assert.deepEqual(aapl.years.slice(-4), [2023, 2024, 2025, 2026]);
    assert.equal(aapl.ends.at(-1), '2026-09-26');
    const S = aapl.series;
    assert.equal(S.rev.at(-1), 478834e6); // RevenueFromContractWithCustomerExcludingAssessedTax FY2026
    assert.equal(S.ni.at(-1), 132175e6);
    assert.equal(S.fcf.at(-1), 145097e6 - 9041e6); // OCF − capex
    assert.equal(S.debt.at(-1), 78114e6 + 1997e6); // LongTermDebt + CommercialPaper
    assert.equal(S.cash.at(-1), 36305e6 + 20417e6); // cash + MarketableSecuritiesCurrent
    assert.equal(S.gp.at(-1), 233602e6);
    assert.equal(S.div.at(-1), 15721e6);
    assert.ok(S.buyback.at(-1) < 0, 'buyback raw sign: cash out is negative');
    assert.equal(aapl.shares, 14532182000); // dei cover page, within 0.75–1.33 × diluted
    assert.equal(aapl.sharesSrc, 'dei');
    assert.equal(US.sectorOf(aapl), 'Technology');
    // MSFT: combined cash + short-term investments concept
    assert.ok(msft.series.cash.at(-1) > 0 && msft.series.gp.at(-1) > 0);
    // JPM: bank → no gross profit, no capex/FCF, no long-term debt fact
    assert.equal(jpm.fin, true);
    assert.ok(jpm.series.gp.every((v) => v == null));
    assert.ok(jpm.series.fcf.every((v) => v == null));
    assert.ok(jpm.series.debt.every((v) => v == null));
  });

  test('share count: multi-class fallback, forward split after the 10-K, diluted scale error', () => {
    const withShares = (dei, dil) => {
      const f = fx('sec-companyfacts-AAPL.json');
      f.facts.dei.EntityCommonStockSharesOutstanding.units.shares = [{ end: '2026-10-23', val: dei, form: '10-K', filed: '2026-11-03' }];
      const d = f.facts['us-gaap'].WeightedAverageNumberOfDilutedSharesOutstanding.units.shares;
      for (const x of d) if (x.end === '2026-09-26') x.val = dil;
      return US.extractFundamentals(f, fx('sec-submissions-AAPL.json'), 'AAPL', NOW_IN);
    };
    assert.deepEqual([withShares(7e9, 14.7e9).shares, withShares(7e9, 14.7e9).sharesSrc], [14.7e9, 'diluted']); // one class only
    assert.deepEqual([withShares(25 * 14.6e9, 14.7e9).shares, withShares(25 * 14.6e9, 14.7e9).sharesSrc], [25 * 14.6e9, 'dei']); // 25:1 split
    assert.deepEqual([withShares(14.5e9, 14700).shares, withShares(14.5e9, 14700).sharesSrc], [14.5e9, 'dei']); // diluted tagged in thousands
  });

  test('screener row: ratio math on the fixture (hand-checked)', () => {
    const r = US.deriveRow(aapl, 280, 'Apple Inc.');
    // mc = 280 × 14 532 182 000 = 4 069 010 960 000
    assert.equal(r.mc, 4069010960000);
    assert.equal(r.pe, 30.79); // 4069.01096 / 132.175
    assert.equal(r.ps, 8.5); // / 478.834
    assert.equal(r.pb, 36.3); // / 112.093
    assert.equal(r.roe, 117.92); // 132.175 / 112.093
    assert.equal(r.roa, 32.67); // 132.175 / 404.548
    assert.equal(r.nm, 27.6); // 132.175 / 478.834
    assert.equal(r.gm, 48.79); // 233.602 / 478.834
    assert.equal(r.dy, 0.39); // 15.721 / 4069.01096
    assert.equal(r.de, 0.71); // 80.111 / 112.093
    assert.equal(r.rg, 7.7); // (478.834 / 383.285)^(1/3) − 1
    assert.equal(r.fcf3, true);
    assert.equal(r.moat, null);
    assert.equal(r.sector, 'Technology');
    // reference hub (2026-12-04): FCF avg 3y 114.5 B, g1 9.3 % (mean of revenue and net income 3-year CAGR), r 10 % (Technology),
    // net cash −23.4 B, 14.5 B shares
    assert.deepEqual(r.dcfIn, { base: 114543333333, g1: 0.0928, r: 0.1, gT: 0.025, netcash: 56722e6 - 80111e6, shares: 14532182000, method: 'FCF avg 3y' });
    assert.equal(US.deriveRow(aapl, 280, 'Apple Inc.', null, 'Utilities').dcfIn.r, 0.075, 'r by Nasdaq sector');
    assert.equal(US.deriveRow(aapl, 280, 'Apple Inc.', null, 'Utilities').dcfIn.g1, 0.06, 'Utilities cap 6 %');
    const m = US.deriveRow(msft, 480, 'Microsoft Corporation');
    assert.equal(m.dcfIn.g1, 0.15, 'g1 clamped to 15 %');
    assert.ok(m.dcfIn.netcash > 0);
    const j = US.deriveRow(jpm, 300, 'JP Morgan Chase & Co.');
    assert.equal(j.sector, 'Finance', 'our SIC group renamed to the Nasdaq sector name');
    assert.equal(j.gm, null); assert.equal(j.de, null); assert.equal(j.fcf3, null);
    // banks: net-income base (reference JPM: NPAT avg 3y, g1 capped at 10 %, r 9.5 %)
    assert.equal(j.dcfIn.method, 'NPAT avg 3y'); assert.equal(j.dcfIn.r, 0.095); assert.ok(j.dcfIn.g1 <= 0.1);
    assert.equal(j.dcfIn.base, Math.round(jpm.series.ni.slice(-3).reduce((a, b) => a + b, 0) / 3));
    assert.ok(j.iv > 0);
    // FCF below half of net income in one of the 3 years → unreliable → net-income base (reference: AMZN, KO, TSLA)
    const lowFcf = { ...aapl, series: { ...aapl.series, fcf: [...aapl.series.fcf.slice(0, -1), aapl.series.ni.at(-1) * 0.4] } };
    assert.equal(US.dcfBase(lowFcf, 'Technology').method, 'NPAT avg 3y');
    assert.equal(US.dcfBase(aapl, 'Technology').method, 'FCF avg 3y');
    assert.ok(j.pe > 5 && j.pe < 30 && j.pb > 0 && j.roe > 0);
  });

  test("iv equals the page's own 3-stage DCF for the same dcfIn", () => {
    for (const [f, p] of [[aapl, 280], [msft, 480]]) {
      const r = US.deriveRow(f, p, f.s), d = r.dcfIn;
      assert.equal(US.dcf3(d.base, d.g1, d.r, d.gT), CORE.dcf3(d.base, d.g1, d.r, d.gT));
      // the card's base scenario (g = g1) with the shares we publish == iv, bit for bit
      assert.equal(CORE.scenarioIv({ base: d.base, g1: d.g1, r: d.r, gT: d.gT, iv: r.iv }, d.netcash, d.g1, d.shares), r.iv);
      assert.equal(CORE.scenarioIvR({ base: d.base, g1: d.g1, r: d.r, gT: d.gT, iv: r.iv }, d.netcash, d.g1, d.r, d.shares), r.iv);
      // and the shares the page would imply from iv match ours
      assert.ok(Math.abs(CORE.impliedShares({ base: d.base, g1: d.g1, r: d.r, gT: d.gT, iv: r.iv }, d.netcash) / d.shares - 1) < 1e-12);
      // the table's DCF ±% column is computed by the page from iv and p
      assert.ok(Number.isFinite((r.iv - r.p) / r.p * 100));
    }
  });

  test('stock page: 4 years, our own description, raw signs as the page expects', () => {
    const pg = US.stockPage(aapl, 'Apple Inc.');
    assert.equal(pg.s, 'AAPL'); assert.equal(pg.n, 'Apple Inc.');
    assert.deepEqual(pg.years, [2023, 2024, 2025, 2026]);
    for (const k of ['rev', 'ni', 'fcf', 'capex', 'equity', 'buyback', 'gm', 'om', 'nm', 'roe']) assert.equal(pg.series[k].length, 4, k);
    assert.ok(pg.series.capex.every((v) => v < 0), 'capex as cash out (the page shows |v|)');
    assert.ok(pg.series.buyback.every((v) => v < 0), 'net buybacks raw (the page flips the sign)');
    assert.equal(pg.series.gm[3], 48.79);
    assert.match(pg.desc, /SIC 3571: Electronic Computers/);
    assert.equal(pg.series.de[3], 0.71, 'borrowings / equity'); // 80.111 / 112.093
    assert.equal(pg.series.at[3], Math.round(478834 / ((404548 + aapl.series.assets.at(-2) / 1e6) / 2) * 100) / 100);
    for (const k of ['rev', 'gp', 'opInc', 'ni', 'assets', 'equity', 'debt', 'cash', 'ocf', 'capex', 'fcf', 'buyback', 'div', 'dilShares']) assert.equal(pg.fin[k].length, 4, 'fin.' + k);
    assert.equal(pg.fin.rev[3], 478834e6);
    assert.match(pg.desc_en, /Fiscal year ends in September/);
  });

  test('universe: every catalog US stock, minus ETFs and fund-like / non-common listings', () => {
    const m = new Market({ log: silent });
    const u = US.usUniverse(m), syms = new Set(u.map((x) => x.s));
    assert.ok(u.length > 2000, String(u.length));
    for (const s of ['AAPL', 'GOOG', 'GOOGL', 'BRK.B', 'JPM', 'O']) assert.ok(syms.has(s), s);
    for (const s of ['SPY', 'QQQ', 'GOOGM', 'TBB', 'BRKRP', 'IBIT']) assert.ok(!syms.has(s), s); // ETF, depositary, notes, preferred
    assert.ok(u.every((x) => m.symbol('US:' + x.s)), 'priced by the relay catalog');
    assert.equal(u[0].s, 'AAPL', 'catalog order (largest first)');
  });

  test('concept fallbacks of each kind (recorded filers + one synthetic payload)', () => {
    const X = (name, sic) => US.extractFundamentals(fx(`sec-companyfacts-${name}.json`), { sic }, name, NOW_IN);
    // equity: PartnersCapital; gross margin: Revenues − CostOfGoodsAndServicesSold (no GrossProfit tag); debt + finance
    // lease; distributions paid as dividends (Enterprise Products Partners, an LP)
    const epd = X('EPD', '4922'), e = epd.series;
    assert.equal(e.equity.at(-1), 29739e6);
    assert.equal(e.gp.at(-1), 52596e6 - 38566e6);
    assert.equal(e.debt.at(-1), 32770e6 + 1625e6); // LongTermDebtNoncurrent + LongTermDebtCurrent (finance leases not added)
    assert.equal(e.div.at(-1), 4678e6);
    // debt: LongTermDebtAndCapitalLeaseObligations (the only long-term concept filed, leases inside) + DebtCurrent
    // (current maturities 6 200 + commercial paper 3 059 + other) (ExxonMobil)
    assert.equal(X('XOM', '2911').series.debt.at(-1), 34241e6 + 9296e6);
    // capex: PaymentsToAcquireOtherPropertyPlantAndEquipment (Eli Lilly)
    assert.equal(X('LLY', '2834').series.capex.at(-1), 7841e6);
    // revenue: RegulatedAndUnregulatedOperatingRevenue (Xcel Energy)
    assert.equal(X('XEL', '4931').series.rev.at(-1), 14669e6);
    // a partial cost line (< 30 % of CostsAndExpenses) is not a cost of revenue → gross margin stays null (UnitedHealth,
    // read here as a non-financial filer to reach the rule)
    assert.equal(X('UNH', '8000').series.gp.at(-1), null);
    // synthetic: lease revenue only, OCF (continuing operations), oil & gas capex, equity incl. NCI, CostOfGoodsSold +
    // CostOfServices, LongTermDebtNoncurrent + DebtCurrent (holds the short-term borrowings) + finance-lease pieces
    const sy = X('SYNTH', '4400').series;
    assert.deepEqual(sy.rev, [1000e6, 1100e6, 1210e6, 1331e6]);
    assert.equal(sy.ocf.at(-1), 360e6); assert.equal(sy.capex.at(-1), 60e6); assert.equal(sy.fcf.at(-1), 300e6);
    assert.equal(sy.equity.at(-1), 2000e6);
    assert.equal(sy.gp.at(-1), 1331e6 - 300e6 - 200e6);
    assert.equal(sy.debt.at(-1), 500e6 + 80e6, 'borrowings only: finance-lease pieces are not added');
  });

  test('history block for other jobs: annual net income with end + filed, shares outstanding over time', () => {
    const f = US.extractFundamentals(fx('sec-companyfacts-AAPL.json'), fx('sec-submissions-AAPL.json'), 'AAPL', NOW_IN);
    // up to 11 fiscal years kept (the fixture holds 7), with the first 10-K filing date of each
    assert.deepEqual(f.years, [2020, 2021, 2022, 2023, 2024, 2025, 2026]);
    assert.equal(f.filed.length, f.ends.length);
    assert.deepEqual(f.filed.slice(-3), ['2024-11-01', '2025-10-31', '2026-11-03']);
    assert.ok(f.filed.every((d, i) => d > f.ends[i]), 'filed after the period end');
    assert.equal(f.series.dilShares.length, f.years.length);
    // statements in another currency (a Canadian 10-K filer) are skipped, not mixed with USD prices
    const cad = { cik: 1, facts: { 'us-gaap': { NetIncomeLoss: { units: { CAD: [{ start: '2025-01-01', end: '2025-12-31', val: 1, form: '10-K', filed: '2026-02-20' }] } } } } };
    assert.equal(US.extractFundamentals(cad, {}, 'CP', NOW_IN).skip, 'financial statements in CAD, not USD');
    const last = f.hist.ni.at(-1);
    assert.deepEqual(last, { fy: 2026, end: '2026-09-26', filed: '2026-11-03', val: 132175e6 });
    assert.ok(f.hist.ni.every((x, i) => i === 0 || x.fy > f.hist.ni[i - 1].fy));
    assert.ok(f.hist.shares.some((x) => x.src === 'dei' && x.val === 14532182000));
    assert.ok(f.hist.shares.some((x) => x.src === 'diluted' && x.end === '2026-09-26'));
    assert.ok(f.hist.shares.every((x, i) => i === 0 || x.end >= f.hist.shares[i - 1].end));
  });
});

describe('us-stocks: jobs', () => {
  test('SEC User-Agent: env SEC_USER_AGENT wins, default otherwise', async () => {
    assert.equal(US.secUa({}), DEFAULT_UA);
    assert.equal(US.secUa({ SEC_USER_AGENT: '  ' }), DEFAULT_UA);
    for (const [env, want] of [[{}, DEFAULT_UA], [{ SEC_USER_AGENT: 'Example Research ops@example.org' }, 'Example Research ops@example.org']]) {
      const f = fakeFetch();
      const { ctx, cleanup } = makeCtx({ fetch: f, env });
      try {
        await US.buildFundamentals(ctx, { ...FOPTS, symbols: ['AAPL'] });
        const sec = f.calls.filter((c) => /sec\.gov$/.test(c.host));
        assert.ok(sec.length >= 3);
        assert.ok(sec.every((c) => c.ua === want), JSON.stringify(sec.map((c) => c.ua)));
      } finally { cleanup(); }
    }
  });

  test('fundamentals → private cache + us/<SYM>.json; daily build → us-stocks.json + us-index.json', async () => {
    const f = fakeFetch();
    const { ctx, root, cleanup } = makeCtx({ fetch: f, quotes: PRICES });
    try {
      const info = await US.buildFundamentals(ctx, FOPTS);
      assert.equal(info.refreshed, 3);
      assert.ok(statSync(join(root, 'cache', 'us-fund', 'AAPL.json')).isFile());
      assert.equal(await ctx.store.readJson('us-fund/AAPL.json'), null, 'the fundamentals cache is not public');
      const hist = await US.readCompanyHistory(ctx.cache, 'AAPL');
      assert.deepEqual(Object.keys(hist).sort(), ['cik', 'fye', 'name', 'ni', 's', 'shares']);
      assert.equal(hist.cik, '320193'); assert.equal(hist.ni.at(-1).val, 132175e6);
      assert.equal(await US.readCompanyHistory(ctx.cache, 'NOPE'), null);
      const page = await ctx.store.readJson('analysis/us/AAPL.json');
      assert.deepEqual(Object.keys(page).sort(), ['desc', 'desc_en', 'fin', 'n', 's', 'series', 'updated', 'years']);
      assert.equal(page.n, 'Apple Inc.');
      // fresh cache: a second run fetches nothing
      const n0 = f.calls.length;
      assert.equal((await US.buildFundamentals(ctx, FOPTS)).refreshed, 0);
      assert.equal(f.calls.length, n0);

      const b = await US.build(ctx, FOPTS);
      assert.deepEqual(b, { rows: 3, priced: 3, bulk: 3, valued: 3 }); // prices from the one Nasdaq screener call
      assert.ok(!f.calls.some((c) => /yahoo/.test(c.host)), 'no per-symbol quotes needed');
      const full = await ctx.store.readJson('analysis/us-stocks.json');
      assert.equal(full.updated, '2026-12-03');
      assert.deepEqual(full.rows.map((r) => r.s), ['AAPL', 'MSFT', 'JPM'], 'sorted by market cap');
      const want = ['s', 'n', 'sector', 'moat', 'p', 'ps', 'iv', 'mc', 'pe', 'pb', 'roe', 'roa', 'nm', 'gm', 'dy', 'de', 'rg', 'pg', 'fcf3', 'dcfIn'];
      for (const r of full.rows) for (const k of want) assert.ok(k in r, `${r.s}.${k}`);
      const a = full.rows[0];
      assert.equal(a.p, 350.95); assert.equal(a.mc, 5100069272900); assert.equal(a.pe, 38.59); // 5100.07 / 132.175
      assert.equal(a.iv, US.ivFromDcf(a.dcfIn));
      const idx = await ctx.store.readJson('analysis/us-index.json');
      assert.deepEqual(Object.keys(idx.rows[0]).sort(), ['iv', 'mc', 'n', 'p', 'pe', 's', 'sector']);
      assert.equal(idx.rows[0].iv, a.iv);
    } finally { cleanup(); }
  });

  test('incremental: per-run cap, oldest first, one fetch per company, foreign filers skipped before companyfacts', async () => {
    // GOOG + GOOGL share Apple's recorded CIK here (one company, two listings); TSM is a 20-F filer; ZZZZ has no CIK
    const tickers = { 0: { cik_str: 320193, ticker: 'GOOGL' }, 1: { cik_str: 320193, ticker: 'GOOG' }, 2: { cik_str: 789019, ticker: 'MSFT' },
      3: { cik_str: 19617, ticker: 'JPM' }, 4: { cik_str: 1046179, ticker: 'TSM' } };
    const subs = { '0001046179': { name: 'Taiwan Semiconductor', sic: '3674', filings: { recent: { form: ['6-K', '20-F', '6-K'] } } } };
    const f = fakeFetch({ tickers, subs });
    const { ctx, cleanup } = makeCtx({ fetch: f });
    const facts = () => f.calls.filter((c) => c.url.includes('/companyfacts/')).map((c) => c.url.match(/CIK(\d+)/)[1]);
    try {
      const o = { ...FOPTS, symbols: ['GOOGL', 'GOOG', 'MSFT', 'JPM', 'TSM', 'ZZZZ'], perRun: 2 };
      const r1 = await US.buildFundamentals(ctx, o);
      assert.deepEqual([r1.refreshed, r1.queued, r1.remaining, r1.companies], [2, 4, 2, 4]);
      assert.deepEqual(r1.skipped, { 'no CIK in company_tickers.json': 1 });
      assert.deepEqual(facts(), ['0000320193', '0000789019'], 'catalog order, one companyfacts for GOOGL + GOOG');
      for (const s of ['GOOGL', 'GOOG']) assert.ok(await ctx.store.readJson(`analysis/us/${s}.json`), s);
      for (const s of ['GOOGL', 'GOOG']) assert.equal((await ctx.cache.readJson(`us-fund/${s}.json`)).s, s, 'one cache record per listing');
      // next run resumes with the companies not done yet; the foreign filer stops at its submissions
      const r2 = await US.buildFundamentals(ctx, o);
      assert.deepEqual([r2.refreshed, r2.queued, r2.remaining], [1, 2, 0]);
      assert.equal(r2.skipped['foreign filer (20-F / 40-F)'], 1);
      assert.deepEqual(facts(), ['0000320193', '0000789019', '0000019617'], 'no companyfacts download for TSM');
      assert.equal((await ctx.cache.readJson('us-fund/TSM.json')).skip, 'foreign filer (20-F / 40-F)');
      assert.equal((await ctx.cache.readJson('us-fund/_state.json')).refreshed, 1);
      // everything fresh → nothing to do, no request at all
      const n = f.calls.length;
      assert.equal((await US.buildFundamentals(ctx, o)).queued, 0);
      assert.equal(f.calls.length, n);
      // a week later the oldest entries come back first
      ctx.now = () => NOW_IN + 8 * 86_400_000;
      await US.buildFundamentals(ctx, { ...o, perRun: 1 });
      assert.equal(facts().at(-1), '0000320193');
    } finally { cleanup(); }
  });

  test('unequal share classes: the screener class-equivalent count replaces ours when far off', async () => {
    // BRK.B mapped to a recorded filer: our share count (Apple's 14.5 B) vs the screener's 1 271.7 B $ / 576.41 $ = 2.2 B
    const f = fakeFetch({ tickers: { 0: { cik_str: 320193, ticker: 'BRK.B' }, 1: { cik_str: 789019, ticker: 'MSFT' }, 2: { cik_str: 19617, ticker: 'JPM' } } });
    const { ctx, cleanup } = makeCtx({ fetch: f });
    try {
      await US.build(ctx, { ...FOPTS, symbols: ['BRK.B', 'MSFT', 'JPM'] });
      const r = (await ctx.store.readJson('analysis/us-stocks.json')).rows.find((x) => x.s === 'BRK.B');
      assert.equal(r.p, 576.41);
      assert.ok(Math.abs(r.mc / 1271739937358 - 1) < 1e-9, String(r.mc));
      assert.equal(r.n, 'Berkshire Hathaway Inc.');
      assert.equal(r.dcfIn.shares * r.p, r.mc);
    } finally { cleanup(); }
  });

  test('build() with an empty cache runs the EDGAR job first', async () => {
    const { ctx, cleanup } = makeCtx({ fetch: fakeFetch(), quotes: PRICES });
    try {
      const b = await US.build(ctx, FOPTS);
      assert.equal(b.rows, 3);
      assert.ok(await ctx.store.readJson('analysis/us/MSFT.json'));
    } finally { cleanup(); }
  });

  test('failing upstreams throw and keep the last good files', async () => {
    const { ctx, cleanup } = makeCtx({ fetch: fakeFetch(), quotes: PRICES });
    try {
      await US.build(ctx, FOPTS);
      const before = readFileSync(join(ctx.store.dir, 'analysis', 'us-stocks.json'), 'utf8');
      const pageBefore = readFileSync(join(ctx.store.dir, 'analysis', 'us', 'AAPL.json'), 'utf8');
      // prices unavailable → throw, file untouched
      ctx.market = { ...ctx.market, quotes: async () => ({}) };
      ctx.net = new Net({ fetchImpl: fakeFetch({ fail: new Set(['api.nasdaq.com']) }).fetch, gapMs: 0, sleepImpl: async () => {} });
      await assert.rejects(() => US.build(ctx, FOPTS), /prices/);
      assert.equal(readFileSync(join(ctx.store.dir, 'analysis', 'us-stocks.json'), 'utf8'), before);
      // SEC down → fundamentals job throws, stock pages untouched
      const down = fakeFetch({ fail: new Set(['data.sec.gov']) });
      ctx.net = new Net({ fetchImpl: down.fetch, gapMs: 0, sleepImpl: async () => {} });
      await assert.rejects(() => US.buildFundamentals(ctx, { ...FOPTS, force: true }), /SEC|failed/);
      assert.equal(readFileSync(join(ctx.store.dir, 'analysis', 'us', 'AAPL.json'), 'utf8'), pageBefore);
    } finally { cleanup(); }
  });

  test('ticker moved to a new registrant without a 10-K yet → predecessor CIK history is used', async () => {
    assert.equal(US.CIK_PREDECESSOR.XOM, 34088);
    const base = fakeFetch(), seen = [];
    const fetch = async (url, init) => {
      const u = new URL(url); seen.push(u.pathname);
      if (u.pathname === '/files/company_tickers.json') return json({ 0: { cik_str: 2115436, ticker: 'XOM', title: 'Holdings' } });
      if (u.pathname === '/submissions/CIK0002115436.json') return json({ name: 'New Holdings Corp', sic: '2911' });
      if (u.pathname === '/api/xbrl/companyfacts/CIK0002115436.json') return json({ message: 'nf' }, 404);
      // the predecessor's payload (any recorded filer will do for the routing check)
      if (/CIK0000034088.json$/.test(u.pathname)) return base.fetch(String(url).replace('CIK0000034088', 'CIK0000320193'), init);
      return base.fetch(url, init);
    };
    const { ctx, cleanup } = makeCtx({ fetch: { fetch } });
    try {
      const r = await US.buildFundamentals(ctx, { ...FOPTS, symbols: ['XOM'] });
      assert.equal(r.refreshed, 1);
      assert.ok(seen.includes('/api/xbrl/companyfacts/CIK0000034088.json'));
      assert.deepEqual((await ctx.store.readJson('analysis/us/XOM.json')).years, [2023, 2024, 2025, 2026]);
    } finally { cleanup(); }
  });

  test('empty cache and EDGAR unreachable → clear error, nothing written', async () => {
    const { ctx, cleanup } = makeCtx({ fetch: fakeFetch({ fail: new Set(['data.sec.gov']) }), quotes: PRICES });
    try {
      await assert.rejects(() => US.build(ctx, FOPTS));
      assert.equal(await ctx.store.readJson('analysis/us-stocks.json'), null);
    } finally { cleanup(); }
  });
});

describe('vn-prices', () => {
  const VOPTS = { minRows: 5, minPrices: 3 };

  test('vn-prices.json: full dong, newest row per code, STOCK/ETF with 3–6 char codes only; unchanged → not rewritten', async () => {
    const f = fakeFetch();
    const { ctx, cleanup } = makeCtx({ fetch: f });
    try {
      const r = await VN.buildPrices(ctx, VOPTS);
      assert.equal(r.date, '2026-12-03');
      const j = await ctx.store.readJson('analysis/vn-prices.json');
      assert.equal(j.prices.HPG, 20150); // 20.15 thousand → 20 150 VND
      assert.equal(j.prices.ABB, 14000); // newest row (2026-12-03), not the 16.6 of the day before
      assert.equal(j.prices.HMS, 26000);
      assert.ok(!('FUETPVND' in j.prices), 'ETF with an 8-char code is out');
      assert.ok(!('VNDBF' in j.prices), 'IFC rows are out');
      assert.ok(Object.keys(j.prices).every((k) => VN.CODE_RE.test(k)));
      assert.ok(Object.values(j.prices).every((v) => Number.isInteger(v) && v > 1000));
      assert.ok(Date.parse(j.updated_at) > Date.UTC(2026, 11, 3, 0, 0) && /Z$/.test(j.updated_at));
      const mt = statSync(join(ctx.store.dir, 'analysis', 'vn-prices.json')).mtimeMs;
      const again = await VN.buildPrices(ctx, { ...VOPTS, force: true });
      assert.equal(again.unchanged, true);
      assert.equal(statSync(join(ctx.store.dir, 'analysis', 'vn-prices.json')).mtimeMs, mt);
      assert.ok(f.calls.every((c) => c.ua === VN.VND_UA));
    } finally { cleanup(); }
  });

  test('vn-tick.json: VN hours only, prices in thousands (the page × 1000 = vn-prices)', async () => {
    const out = makeCtx({ fetch: fakeFetch(), now: NOW_OUT });
    try {
      assert.deepEqual(await VN.buildTick(out.ctx, VOPTS), { skipped: 'outside VN hours' });
      assert.equal(await out.ctx.store.readJson('analysis/vn-tick.json'), null);
    } finally { out.cleanup(); }
    // 08:30 ICT on a weekday is outside too; 15:06 ICT as well
    for (const t of [Date.UTC(2026, 11, 3, 1, 30), Date.UTC(2026, 11, 3, 8, 6)]) {
      const c = makeCtx({ fetch: fakeFetch(), now: t });
      try { assert.ok((await VN.buildTick(c.ctx, VOPTS)).skipped); } finally { c.cleanup(); }
    }
    const { ctx, cleanup } = makeCtx({ fetch: fakeFetch(), now: NOW_IN });
    try {
      await VN.buildTick(ctx, VOPTS);
      await VN.buildPrices(ctx, VOPTS);
      const tick = await ctx.store.readJson('analysis/vn-tick.json');
      const snap = await ctx.store.readJson('analysis/vn-prices.json');
      assert.equal(tick.prices.HPG, 20.15);
      assert.ok(Number.isInteger(tick.t) && tick.t > 1.7e9 && tick.t < 2e9);
      for (const [k, v] of Object.entries(tick.prices)) assert.equal(Math.round(v * 1000), snap.prices[k], k);
    } finally { cleanup(); }
  });

  test('a weekday without a session (holiday): tick skipped, snapshot falls back to the last session', async () => {
    const { ctx, cleanup } = makeCtx({ fetch: fakeFetch(), now: Date.UTC(2026, 11, 4, 3, 0) }); // Fri 10:00 ICT, no rows
    try {
      assert.deepEqual(await VN.buildTick(ctx, VOPTS), { skipped: 'no session today' });
      const r = await VN.buildPrices(ctx, VOPTS);
      assert.equal(r.date, '2026-12-03');
      assert.equal((await ctx.store.readJson('analysis/vn-prices.json')).prices.HPG, 20150);
    } finally { cleanup(); }
  });

  test('failing or malformed upstream throws and keeps the previous file', async () => {
    const { ctx, cleanup } = makeCtx({ fetch: fakeFetch() });
    try {
      await VN.buildPrices(ctx, VOPTS);
      const before = readFileSync(join(ctx.store.dir, 'analysis', 'vn-prices.json'), 'utf8');
      ctx.net = new Net({ fetchImpl: fakeFetch({ fail: new Set(['api-finfo.vndirect.com.vn']) }).fetch, gapMs: 0, sleepImpl: async () => {} });
      await assert.rejects(() => VN.buildPrices(ctx, { ...VOPTS, force: true }));
      ctx.net = new Net({ fetchImpl: fakeFetch({ vnBody: { data: [] } }).fetch, gapMs: 0, sleepImpl: async () => {} });
      await assert.rejects(() => VN.buildPrices(ctx, { ...VOPTS, force: true }), /usable rows/);
      ctx.net = new Net({ fetchImpl: fakeFetch({ vnBody: { error: 'x' } }).fetch, gapMs: 0, sleepImpl: async () => {} });
      await assert.rejects(() => VN.buildTick(ctx, VOPTS), /malformed/);
      assert.equal(readFileSync(join(ctx.store.dir, 'analysis', 'vn-prices.json'), 'utf8'), before);
      await assert.rejects(() => VN.buildOhlc(ctx, VOPTS));
    } finally { cleanup(); }
  });
});

describe('vn-ohlc', () => {
  const VOPTS = { minRows: 5, gapMs: 0 };
  const T = (d) => Date.parse(d + 'T00:00:00Z') / 1000;

  test('first run backfills full history (VND, ascending, deduped); later runs append; adjustment → refetch', async () => {
    const f = fakeFetch();
    const { ctx, cleanup } = makeCtx({ fetch: f, now: Date.UTC(2026, 11, 3, 9, 0) });
    try {
      const r1 = await VN.buildOhlc(ctx, VOPTS);
      assert.equal(r1.full, 8, 'every code without a file is backfilled');
      const hpg = await ctx.store.readJson('analysis/vn-ohlc/HPG.json');
      const dc = fx('vnd-dchart-HPG.json');
      assert.equal(hpg.bars.length, dc.t.length);
      assert.deepEqual(hpg.bars.at(-1), [T('2026-12-03'), 20250, 20500, 20050, 20150, 14205300]);
      assert.ok(hpg.bars.every((b, i) => i === 0 || b[0] > hpg.bars[i - 1][0]), 'ascending, unique days');
      assert.ok(hpg.bars.every((b) => b[0] % 86400 === 0 && b.slice(1, 5).every(Number.isInteger)));
      // a code the relay has no history for still gets the bulk-call bars (MWG)
      const mwg = await ctx.store.readJson('analysis/vn-ohlc/MWG.json');
      assert.deepEqual(mwg.bars, [[T('2026-12-03'), 68500, 68700, 67700, 68200, 1060900]]);
      const state = await ctx.cache.readJson('vn-ohlc/state.json');
      assert.equal(state.full.HPG, '2026-12-03');

      // next day: the bulk call carries a new session → appended, no history refetch
      const body = fx('vnd-stock-prices.json');
      const next = body.data.filter((r) => r.date === '2026-12-03').map((r) => ({ ...r, date: '2026-12-04', time: '15:10:00', close: +r.close + 0.1, adClose: +r.adClose + 0.1, adHigh: Math.max(+r.adHigh, +r.adClose + 0.1) }));
      const f2 = fakeFetch({ vnBody: { data: [...next, ...body.data] } });
      ctx.net = new Net({ fetchImpl: f2.fetch, gapMs: 0, sleepImpl: async () => {} });
      ctx.now = () => Date.UTC(2026, 11, 4, 9, 0);
      const dchart = () => f.calls.filter((c) => c.host === 'dchart-api.vndirect.com.vn');
      const d0 = dchart().length;
      const r2 = await VN.buildOhlc(ctx, VOPTS);
      assert.equal(r2.full, 0);
      assert.ok(r2.appended >= 7);
      assert.equal(dchart().length, d0, 'no history call');
      const hpg2 = await ctx.store.readJson('analysis/vn-ohlc/HPG.json');
      assert.equal(hpg2.bars.length, hpg.bars.length + 1);
      assert.deepEqual(hpg2.bars.at(-1).slice(0, 1).concat(hpg2.bars.at(-1)[4]), [T('2026-12-04'), 20250]);

      // our stored ABB still on the old scale for 2026-12-02 (16 600) while the feed re-based it (adClose 13.28 ≠ close
      // 16.6) → the whole history is refetched
      await ctx.store.writeJson('analysis/vn-ohlc/ABB.json', { bars: [[T('2026-12-01'), 17000, 17700, 16800, 17700, 1], [T('2026-12-02'), 17700, 17700, 16300, 16600, 1], [T('2026-12-02'), 17700, 17700, 16300, 16600, 1]] });
      const r3 = await VN.buildOhlc(ctx, VOPTS);
      assert.equal(r3.reasons.adjusted, 1);
      assert.deepEqual(dchart().slice(d0).map((c) => new URL(c.url).searchParams.get('symbol')), ['ABB'], 'only ABB history via ctx.market.vnBars');
      const abb = await ctx.store.readJson('analysis/vn-ohlc/ABB.json');
      const d2 = abb.bars.find((b) => b[0] === T('2026-12-02'));
      assert.equal(d2[4], 13280, 'adjusted close');
      assert.equal(abb.bars.filter((b) => b[0] === T('2026-12-02')).length, 1, 'deduped');
    } finally { cleanup(); }
  });

  test('merge helpers: replace same-day bar, dedupe, gap → refetch, 5-year trim', () => {
    const row = (date, c, ad = c) => ({ code: 'X', date, time: '15:00:00', open: c, high: c, low: c, close: c, adOpen: ad, adHigh: ad, adLow: ad, adClose: ad, nmVolume: 10 });
    const stored = [[T('2026-12-01'), 10000, 10000, 10000, 10000, 5], [T('2026-12-02'), 10100, 10100, 10100, 10100, 5]];
    // intraday partial bar of 12-02 replaced by the final one (no corporate action → no refetch)
    const m = VN.mergeFeed(stored, [row('2026-12-02', 10.2), row('2026-12-03', 10.3)]);
    assert.equal(m.refetch, null);
    assert.deepEqual(m.bars.map((b) => b[4]), [10000, 10200, 10300]);
    assert.equal(VN.mergeFeed(stored, [row('2026-12-02', 12, 10.1 * 0.8)]).refetch, 'adjusted');
    assert.equal(VN.mergeFeed([[T('2026-10-01'), 1, 1, 1, 1, 1]], [row('2026-12-02', 10)]).refetch, 'gap');
    const old = [[T('2019-01-02'), 1000, 1000, 1000, 1000, 1], [T('2021-12-31'), 1000, 1000, 1000, 1000, 1], [T('2026-12-03'), 1000, 1000, 1000, 1000, 1]];
    assert.deepEqual(VN.normBars(old).map((b) => b[0]), [T('2021-12-31'), T('2026-12-03')]);
  });
});
