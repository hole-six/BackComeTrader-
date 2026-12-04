// Hub data jobs: VN fundamentals, ticker news and corporate-action calendar (server/lib/hubdata/vn-fundamentals.mjs).
// Recorded, trimmed VNDirect finfo payloads in fixtures/hubdata/vn-fund/ (HPG = non-finance, VCB = bank; statements
// trimmed to FY 2016+ and the quarters after FY 2025). The network is faked by URL and the clock is fake, so the
// one-request-per-second pacing is measured without waiting. Files land in DataStores under os.tmpdir().
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { DataStore } from '../lib/hubdata/store.mjs';
import { Net } from '../lib/hubdata/net.mjs';
import * as V from '../lib/hubdata/vn-fundamentals.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIX = join(HERE, 'fixtures', 'hubdata', 'vn-fund');
const fx = (name) => JSON.parse(readFileSync(join(FIX, name), 'utf8'));
// the page's own pure core (UMD: module.exports when loaded in Node)
const CORE = createRequire(import.meta.url)(join(HERE, '..', '..', 'assets', 'js', 'pages', 'hub-analysis.js'));

// Thursday 2026-12-03 16:00 ICT (after the close)
const NOW = Date.UTC(2026, 11, 3, 9, 0);
const DAY = 86_400_000;
const silent = { info() {}, warn() {}, error() {} };
const json = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const OPTS = { minRows: 1, minYearRows: 1, minMetaRows: 1, backoffMs: 0 };

/** Fake finfo by URL. fail / malformed: sets of endpoint names ('statements:VCB', 'news', 'events', 'bulk', …). */
function fakeFinfo(clock, { fail = new Set(), malformed = new Set() } = {}) {
  const ye = fx('yearend.json');
  const f = {
    calls: [],
    async fetch(url, init = {}) {
      const u = new URL(url), q = u.searchParams.get('q') || '', path = u.pathname.replace('/v4/', '');
      let name = path, sym = null;
      if (path === 'financial_statements') { sym = (q.match(/code:([A-Z0-9]+)~/) || [])[1]; name = 'statements:' + sym; }
      else if (path === 'ratios/latest') { sym = (u.searchParams.get('where') || '').replace('code:', ''); name = 'ratios:' + sym; }
      else if (path === 'news') { sym = (q.match(/tagCodes:([A-Z0-9]+)/) || [])[1]; name = 'news'; }
      else if (path === 'stock_prices') name = u.searchParams.get('sort') ? 'bulk' : 'yearend';
      f.calls.push({ t: clock.t, url: String(url), name, ua: init.headers && init.headers['User-Agent'] });
      if (fail.has(name) || fail.has(path)) return json({ error: 'boom' }, 500);
      if (malformed.has(name) || malformed.has(path)) return json({ nope: true });
      switch (name) {
        case 'bulk': return json(fx('stock-prices.json'));
        case 'yearend': { const d = (q.match(/date:(\d{4}-\d{2}-\d{2})/) || [])[1]; return json({ data: ye[d] || [] }); }
        case 'stocks': return json(fx('stocks.json'));
        case 'company_profiles': return json(fx('profiles.json'));
        case 'industry_classification': return json(fx('industry.json'));
        case 'news': try { return json(fx(`news-${sym}.json`)); } catch { return json({ data: [] }); }
        case 'events': return json(f.events || fx('events.json'));
        default:
          if (name.startsWith('statements:')) { try { return json(fx(`statements-${sym}.json`)); } catch { return json({ data: [] }); } }
          if (name.startsWith('ratios:')) { try { return json(fx(`ratios-${sym}.json`)); } catch { return json({ data: [] }); } }
          return json({ error: 'unexpected ' + url }, 599);
      }
    },
  };
  return f;
}

function makeCtx({ now = NOW, fail, malformed, env = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'bct-hubdata-vnfund-'));
  const clock = { t: now };
  const fake = fakeFinfo(clock, { fail, malformed });
  const net = new Net({ fetchImpl: fake.fetch, gapMs: 0, sleepImpl: async () => {} });
  // fake clock: the pacer "sleeps" by moving the clock forward
  const pacer = new V.Pacer({ gapMs: 1000, now: () => clock.t, sleep: async (ms) => { clock.t += ms; } });
  const ctx = { store: new DataStore({ dir: join(root, 'data'), log: silent }), cache: new DataStore({ dir: join(root, 'cache'), log: silent }), net, vndPacer: pacer, now: () => clock.t, log: silent, env };
  return { ctx, clock, fake, pacer, root, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

// ---- hand math straight from the raw fixture rows (VND → tỷ), independent of the module's extraction ----
function raw(sym, rt, date, model, item) {
  const r = fx(`statements-${sym}.json`).data.find((x) => x.reportType === rt && x.fiscalDate === date && +x.modelType === model && +x.itemCode === item);
  return r ? r.numericValue / 1e9 : null;
}
const Q4 = ['2025-12-31', '2026-03-31', '2026-06-30', '2026-09-30'];
const r2 = (x) => Math.round(x * 100) / 100;

describe('vn-fundamentals: extraction and ratio math', () => {
  const hpg = { s: 'HPG', ...V.extractStatements(fx('statements-HPG.json').data), mkt: V.extractMarket(fx('ratios-HPG.json').data) };
  const vcb = { s: 'VCB', ...V.extractStatements(fx('statements-VCB.json').data), mkt: V.extractMarket(fx('ratios-VCB.json').data) };

  test('company form, fiscal years, quarters and item codes', () => {
    assert.equal(hpg.form, 'NON_FINANCE');
    assert.equal(vcb.form, 'BANK');
    assert.deepEqual(hpg.fy.years, [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]);
    assert.deepEqual(hpg.q.ends, Q4);
    const i24 = hpg.fy.years.indexOf(2024);
    assert.equal(hpg.fy.v.rev[i24], 138855.1121); // 21001 net sales, tỷ (4 dp)
    assert.equal(hpg.fy.v.np[i24], 12021.4438); // 23000 NPAT of the parent
    assert.equal(hpg.fy.v.cap[i24], 63962.502); // 14148 common shares (charter capital)
    assert.ok(hpg.fy.v.capex[i24] < 0 && hpg.fy.v.ocf[i24] > 0);
    // bank: revenue = total operating income (421701), no gross profit / inventories items
    const j24 = vcb.fy.years.indexOf(2024);
    assert.equal(Math.round(vcb.fy.v.rev[j24]), 68578);
    assert.equal(Math.round(vcb.fy.v.np[j24]), 33831);
    assert.equal(vcb.fy.v.gp, undefined);
    assert.deepEqual(V.extractMarket(fx('ratios-HPG.json').data), { shares: 8442964520, hi: 26246, lo: 19600, vol10: 14790291.7 });
    assert.throws(() => V.extractStatements({ nope: 1 }));
  });

  test('TTM flows + newest balance sheet', () => {
    const c = V.current(hpg);
    assert.equal(c.ttm, true);
    assert.equal(c.asOf, '2026-09-30');
    const np = Q4.reduce((s, d) => s + raw('HPG', 'QUARTER', d, 2, 23000), 0);
    assert.ok(Math.abs(c.flows.np - np) < 1e-3);
    assert.ok(Math.abs(c.bal.eqTot - raw('HPG', 'QUARTER', '2026-09-30', 1, 14000)) < 1e-3);
  });

  test('screener row: hand-checked ratios (HPG, p = 20 050 VND)', () => {
    const meta = { stocks: { HPG: { n: 'Công ty Cổ phần Tập đoàn Hòa Phát', ex: 'HOSE' } }, ind: { HPG: { l2: '1700', l3: 'Kim loại công nghiệp' } } };
    const yearEnds = { 2025: { date: '2025-12-31', prices: { HPG: 26.4 } } };
    const r = V.deriveRow(hpg, meta, { p: 20050, vol: 15158200 }, { yearEnds });
    const shares = 8442964520, mc = 20050 * shares / 1e9; // 169 281.44 tỷ (today's price × today's share count)
    assert.equal(r.mc, Math.round(mc * 10) / 10);
    // ratio columns = FY 2025 on the reference hub's convention (year-end close 26 400 VND); reference values in comments
    const A = (y, m, it) => raw('HPG', 'ANNUAL', y + '-12-31', m, it);
    const sh25 = A(2025, 1, 14148) * 1e5, sh24 = A(2024, 1, 14148) * 1e5, mcY = 26400 * sh25 / 1e9;
    const capQ = A(2025, 1, 14148); // the fixture keeps only the 2025-12-31 quarter of FY 2025
    const eps = A(2025, 2, 23000) * 1e9 / ((sh24 + capQ * 1e5) / 2);
    assert.equal(r.pe, r2(26400 / eps)); assert.equal(r.pe, 12.02); // ref 11.98
    assert.equal(r.pb, r2(26400 / (A(2025, 1, 14000) * 1e9 / sh25))); assert.equal(r.pb, 1.54); // ref 1.54 (BVPS 17 096)
    assert.equal(r.ps, r2(mcY / A(2025, 2, 21001)));
    assert.equal(r.nm, r2(A(2025, 2, 23000) / A(2025, 2, 21001) * 100)); assert.equal(r.nm, 9.9); // ref 9.9 (parent NPAT)
    assert.equal(r2(V.fyRatios(hpg, hpg.fy.years.length - 1, 26.4).nmAll), r2(A(2025, 2, 23003) / A(2025, 2, 21001) * 100)); // ratios table: ref 9.94
    const peq = (y) => A(y, 1, 14000) - A(y, 1, 14240);
    assert.equal(r.roe, r2(A(2025, 2, 23000) / ((peq(2025) + peq(2024)) / 2) * 100)); // ref 12.57
    assert.equal(r.roa, r2(A(2025, 2, 23000) / ((A(2025, 1, 12700) + A(2024, 1, 12700)) / 2) * 100)); assert.equal(r.roa, 6.41); // ref 6.41
    assert.equal(r.de, r2((A(2025, 1, 12700) - A(2025, 1, 14000)) / A(2025, 1, 14000))); assert.equal(r.de, 0.97); // ref 0.97
    const debt = (y) => A(y, 1, 13110) + A(y, 1, 13340), ebit = A(2025, 2, 23800) + A(2025, 2, 22510);
    assert.equal(r.ev, r2((mcY + debt(2025) - A(2025, 1, 11100)) / (ebit + A(2025, 3, 22230)))); // ref 9.74
    assert.equal(r.dy, r2(Math.abs(A(2025, 3, 33600)) / mcY * 100));
    const t = A(2025, 2, 22070) / A(2025, 2, 23800), ic = (y) => A(y, 1, 14000) + debt(y);
    assert.equal(r.roic, r2(ebit * (1 - t) / ((ic(2025) + ic(2024)) / 2) * 100)); assert.equal(r.roic, 8.64); // ref 8.6
    const i20 = hpg.fy.years.indexOf(2020), i25 = hpg.fy.years.indexOf(2025);
    assert.equal(r.rg, r2((Math.pow(hpg.fy.v.rev[i25] / hpg.fy.v.rev[i20], 1 / 5) - 1) * 100)); // 5-year CAGR %
    assert.equal(r.pg, r2((Math.pow(hpg.fy.v.np[i25] / hpg.fy.v.np[i20], 1 / 5) - 1) * 100));
    assert.equal(r.vol, 14790292, 'vol = 10-session average (ratios fallback when no OHLC file)');
    assert.equal(r.yd, hpg.fy.v.div.filter((x) => x != null && x !== 0).length, 'years with any cash dividend paid');
    assert.equal(r.fcf, false); // FY 2025 OCF − capex < 0
    assert.equal(r.moat, null);
    assert.equal(r.ind, 'Kim loại công nghiệp');
    // the page's overlay rescales the stored base values linearly with the live price
    const o = CORE.overlay({ _p0: r.p, _mc0: r.mc, _pe0: r.pe, _pb0: r.pb, _ps0: r.ps, iv: r.iv }, r.p * 1.1);
    assert.ok(Math.abs(o.pe - r.pe * 1.1) < 1e-9 && Math.abs(o.mc - r.mc * 1.1) < 1e-6);
    assert.equal(o.disc, CORE.disc(r.iv, r.p * 1.1));
  });

  test('dividend-year streak and DCF parameters', () => {
    assert.equal(V.paidDividend({ div: -5, np: 12000 }), false);
    assert.equal(V.paidDividend({ div: -3000, np: 12000 }), true);
    assert.equal(V.paidDividend({ div: -10, np: -50 }), true);
    assert.deepEqual(V.industryParams('7500'), { r: 0.10, cap: 0.08 });
    assert.deepEqual(V.industryParams('500'), { r: 0.12, cap: 0.15 }); // ICB 0500 written without the leading zero
    assert.deepEqual(V.industryParams(null), { r: 0.12, cap: 0.15 });
    assert.equal(V.cagrN([100, null, 121], 2), 10.000000000000009);
    assert.equal(V.cagrN([-1, 5, 6], 2), null);
  });

  test("iv equals the page's own 3-stage DCF for the published dcfIn (non-finance + bank)", () => {
    for (const [f, icb2] of [[hpg, '1700']]) {
      const shares = f.mkt.shares;
      const { dcfIn: d, iv } = V.valuation(f, shares, icb2);
      assert.ok(d && iv > 0);
      assert.equal(V.dcf3(d.base, d.g1, d.r, d.gT), CORE.dcf3(d.base, d.g1, d.r, d.gT));
      assert.equal(iv, (CORE.dcf3(d.base, d.g1, d.r, d.gT) + Math.max(0, d.netcash || 0)) / d.shares);
      // the ticker card: base scenario (g1, r) with the published shares == iv, bit for bit
      const card = { base: d.base, g1: d.g1, r: d.r, gT: d.gT, iv };
      assert.equal(CORE.scenarioIvR(card, d.netcash, d.g1, d.r, d.shares), iv);
      assert.ok(Math.abs(CORE.impliedShares(card, d.netcash) / d.shares - 1) < 1e-12);
      const sc = CORE.vnScenarios(d);
      assert.ok(CORE.scenarioIvR(card, d.netcash, sc[2][1], sc[2][2], d.shares) < iv, 'bad scenario below base');
      assert.equal(d.gT, 0.035);
      assert.equal(d.shares, Math.round(shares / 1e9 * 1e6) / 1e6, 'shares in billions (tỷ ÷ bn shares = VND)');
    }
    // HPG: 5-year mean FCF ≤ 0 (heavy capex) → NPAT average; ICB 1700 → r 12.5 %; net debt → netcash < 0 (not added)
    const h = V.valuation(hpg, hpg.mkt.shares, '1700').dcfIn;
    assert.equal(h.method, 'NPAT avg 5y');
    assert.equal(h.r, 0.125);
    const np5 = hpg.fy.v.np.slice(-5);
    assert.equal(h.base, Math.round(np5.reduce((s, x) => s + x, 0) / 5 * 10) / 10);
    const g = Math.min(V.cagrN(hpg.fy.v.rev, 3), V.cagrN(hpg.fy.v.np, 3)) / 100;
    assert.equal(h.g1, Math.round(Math.max(0, Math.min(0.15, g)) * 1000) / 1000);
    assert.ok(h.netcash < 0);
    // bank: residual income model (reference: VCB BVPS 30 370, ROE 19.0 %, 15 %, ke 10.3 %, g 3.5 %, payout 6 % → 93 925)
    const bv = V.valuation(vcb, vcb.mkt.shares, '8300'), b = bv.dcfIn;
    assert.equal(b.method, 'RIM'); assert.equal(b.ke, 0.103); assert.equal(b.roeL, 0.15); assert.equal(b.g, 0.035);
    assert.ok(Math.abs(b.b0 - 30370) < 50, 'book value per share from the newest balance sheet');
    assert.ok(Math.abs(b.roe1 - 0.19) < 0.005 && Math.abs(b.payout - 0.06) < 0.005);
    assert.equal(bv.iv, V.rimValue(b));
    assert.equal(bv.iv, CORE.rimValue(b), 'server and page compute the same RIM value');
    assert.ok(Math.abs(bv.iv / 93925 - 1) < 0.02, 'within 2 % of the reference fair value');
    // hand check of the model on the reference's own published parameters (rounded) → 94 386 (reference 93 925)
    assert.equal(Math.round(V.rimValue({ b0: 30370, roe1: 0.19, roeL: 0.15, ke: 0.103, g: 0.035, payout: 0.06 })), 94386);
    // no positive base → no valuation and a reason
    const neg = { ...hpg, fy: { ...hpg.fy, v: { ...hpg.fy.v, np: hpg.fy.v.np.map((x) => -Math.abs(x || 1)) } } };
    const nv = V.valuation(neg, hpg.mkt.shares, '1700');
    assert.equal(nv.iv, null); assert.equal(nv.dcfIn, null); assert.ok(nv.noValReason);
  });

  test('bank row: meaningless ratios are null, the rest is computed', () => {
    const r = V.deriveRow(vcb, { stocks: {}, ind: { VCB: { l2: '8300', l3: 'Ngân hàng' } } }, { p: 49350 });
    for (const k of ['ev', 'roic', 'fcf']) assert.equal(r[k], null, k);
    assert.equal(r.de, 9.87, 'liabilities / equity (reference 9.87)');
    assert.ok(r.pe > 5 && r.pe < 20 && r.pb > 0.8 && r.pb < 4 && r.roe > 10 && r.roa > 0.5 && r.roa < 3, JSON.stringify(r));
    assert.ok(r.iv > 0);
    const page = V.stockPage(vcb, { stocks: {}, prof: {}, ind: {} }, { p: 49350, ref: 49500, vol: 1205900, ts: 1 }, {}, {});
    for (const k of ['gm', 'icr', 'roic', 'fcf', 'dso', 'dio', 'cr', 'at']) assert.equal(page.series[k], undefined, k);
    assert.equal(page.dcfIn.method, 'RIM');
    assert.ok(page.ratios.rows.every((row) => !['ev', 'roic', 'gm', 'cr', 'icr'].includes(row[0])));
  });
});

describe('vn-fundamentals: jobs', () => {
  test('nightly batch: shapes the page reads, units, profile in our own words', async () => {
    const { ctx, fake, cleanup } = makeCtx();
    try {
      const res = await V.buildFundamentals(ctx, { ...OPTS, symbols: ['HPG', 'VCB'] });
      assert.equal(res.fetched, 2); assert.equal(res.pages, 2); assert.equal(res.failed, 0);
      assert.ok(fake.calls.every((c) => c.ua === 'Mozilla/5.0 (compatible; chart-relay/1.0)'), 'relay User-Agent on every call');
      const p = await ctx.store.readJson('analysis/vn/HPG.json');
      for (const k of ['s', 'n', 'ex', 'ind', 'profile', 'p', 'ref', 'vol', 'hi', 'lo', 'price_ts', 'years', 'partial', 'series', 'iv', 'dcfIn', 'ratios']) assert.ok(k in p, k);
      assert.equal(p.s, 'HPG'); assert.equal(p.ex, 'HOSE'); assert.equal(p.ind, 'Kim loại công nghiệp');
      assert.equal(p.p, 20050); assert.equal(p.ref, 20050); assert.equal(p.vol, 15158200); assert.equal(p.hi, 26246); assert.equal(p.lo, 19600);
      assert.equal(p.price_ts, Date.parse('2026-12-03T11:30:09+07:00') / 1000);
      assert.equal(p.partial, true);
      assert.deepEqual(p.years, [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
      const y = (yr) => p.years.indexOf(yr);
      for (const [k, v] of Object.entries(p.series)) assert.equal(v.length, p.years.length, k);
      // units: tỷ đồng, VND, million shares, %, ×, days
      assert.equal(p.series.rev[y(2024)], 138855.1);
      assert.equal(p.series.np[y(2024)], 12021.4);
      assert.equal(p.series.sh[y(2024)], 6396.25); // million shares = 63 962.502 tỷ charter capital / 10 000 VND
      assert.equal(p.series.eps[y(2024)], Math.round(12021.4438 / 63962.502 * 1e4)); // ≈ 1 879 VND
      assert.equal(p.series.mc[y(2024)], Math.round(26.65 * 63962.502 * 0.1 * 10) / 10); // year-end close 26.65k × shares
      assert.equal(p.series.gm[y(2024)], r2(raw('HPG', 'ANNUAL', '2024-12-31', 2, 23100) / raw('HPG', 'ANNUAL', '2024-12-31', 2, 21001) * 100));
      assert.equal(p.series.dio[y(2024)], Math.round(raw('HPG', 'ANNUAL', '2024-12-31', 1, 11400) / raw('HPG', 'ANNUAL', '2024-12-31', 2, 22100) * 365 * 10) / 10);
      assert.ok(p.series.icr[y(2024)] > 1 && p.series.cr[y(2024)] > 0.5 && p.series.at[y(2024)] > 0.2);
      assert.equal(p.series.roe[y(2026)], null, 'partial year: no full-year ratios');
      assert.equal(p.series.sh[y(2026)], 8442.96);
      assert.ok(p.series.rev[y(2026)] > 150000, 'partial year = 9-month YTD revenue');
      assert.deepEqual(p.ratios.years, [2022, 2023, 2024, 2025]);
      assert.deepEqual(p.ratios.rows.map((r) => r[0]), ['pe', 'pb', 'roe', 'roa', 'eps', 'bvps', 'dy', 'ev', 'gm', 'nm', 'ps', 'roic', 'de', 'cr', 'icr']);
      assert.ok(p.ratios.rows.every((r) => r.length === 5));
      assert.equal(p.iv, V.ivOf(p.dcfIn));
      assert.match(p.profile, /^Công ty Cổ phần Tập đoàn Hòa Phát \(mã HPG\) hoạt động trong ngành Kim loại công nghiệp – Thép, niêm yết trên sàn HOSE từ năm 2007\./);
      assert.match(p.profile, /32\.780 nhân viên/);
      // the ticker card's own math on this file
      const v = CORE.verdict(p.p, p.iv, 'vi');
      assert.ok(['cheap', 'fair', 'expensive'].includes(v.band));
      // raw annual series cached for the daily job; progress recorded
      const c = await ctx.cache.readJson('vn-fund/HPG.json');
      assert.equal(c.form, 'NON_FINANCE'); assert.ok(c.fy.years.length === 10 && c.q.ends.length === 4);
      const st = await ctx.cache.readJson('vn-fund/state.json');
      assert.ok(st.fetched.HPG && st.fetched.VCB);
    } finally { cleanup(); }
  });

  test('daily build: vn-stocks.json rows the screener reads (array, nulls, ≥ 3 years, sorted by mc)', async () => {
    const { ctx, cleanup } = makeCtx();
    try {
      await V.buildFundamentals(ctx, { ...OPTS, symbols: ['HPG', 'VCB', 'FPT'] }); // FPT: no statements in the fixture
      const res = await V.build(ctx, OPTS);
      assert.equal(res.rows, 2);
      const rows = await ctx.store.readJson('analysis/vn-stocks.json');
      assert.ok(Array.isArray(rows));
      assert.deepEqual(rows.map((r) => r.s), ['VCB', 'HPG']); // mc desc
      const KEYS = ['s', 'n', 'ex', 'ind', 'moat', 'p', 'iv', 'mc', 'pe', 'pb', 'ps', 'ev', 'roe', 'roic', 'roa', 'nm', 'dy', 'yd', 'vol', 'de', 'rg', 'pg', 'fcf'];
      for (const r of rows) assert.deepEqual(Object.keys(r), KEYS);
      const h = rows.find((r) => r.s === 'HPG');
      assert.equal(h.p, 20050); assert.equal(h.mc, 169281.4); assert.equal(h.pe, 12.02, 'FY 2025 P/E at the cached year-end close');
      assert.ok(CORE.disc(h.iv, h.p) != null);
      // daily page refresh keeps the valuation and updates the price fields
      const p = await ctx.store.readJson('analysis/vn/VCB.json');
      assert.equal(p.p, 49350); assert.equal(p.ref, 49500);
      // < 3 fiscal years → not in the screener
      const few = { s: 'NEW', form: 'NON_FINANCE', fy: { years: [2024, 2025], ends: ['2024-12-31', '2025-12-31'], v: { rev: [1, 2], np: [1, 1], div: [0, 0] } }, q: { ends: [], v: {} } };
      assert.equal(V.deriveRow(few, {}, { p: 1000 }), null);
    } finally { cleanup(); }
  });

  test('incremental: most-traded first, resume across runs, 7-day refresh, failed symbol retried after a day', async () => {
    const fail = new Set();
    const { ctx, clock, fake, cleanup } = makeCtx({ fail });
    // unique, in order (Net retries a 500 once on its own)
    const stmts = () => [...new Set(fake.calls.filter((c) => c.name.startsWith('statements:')).map((c) => c.name.slice(11)))];
    try {
      // universe from the bulk call (STOCK rows): FPT > HPG > SSI > VCB > ABB by traded value
      fail.add('statements:VCB');
      let r = await V.buildFundamentals(ctx, { ...OPTS, maxSymbols: 2 });
      assert.deepEqual(stmts(), ['FPT', 'HPG']); assert.equal(r.fetched, 2); assert.equal(r.universe, 5); assert.equal(r.remaining, 3);
      fake.calls.length = 0;
      r = await V.buildFundamentals(ctx, { ...OPTS, maxSymbols: 2 });
      assert.deepEqual(stmts(), ['SSI', 'VCB']); assert.equal(r.fetched, 1); assert.equal(r.failed, 1);
      fake.calls.length = 0;
      r = await V.buildFundamentals(ctx, { ...OPTS, maxSymbols: 2 });
      assert.deepEqual(stmts(), ['ABB'], 'VCB failed < 24 h ago: skipped');
      fake.calls.length = 0;
      r = await V.buildFundamentals(ctx, { ...OPTS, maxSymbols: 5 });
      assert.deepEqual(stmts(), []); assert.equal(r.queued, 0);
      clock.t += DAY + 60_000; fail.clear(); fake.calls.length = 0;
      r = await V.buildFundamentals(ctx, { ...OPTS, maxSymbols: 5 });
      assert.deepEqual(stmts(), ['VCB'], 'retried after a day; the others are < 7 days old');
      clock.t += 7 * DAY; fake.calls.length = 0;
      r = await V.buildFundamentals(ctx, { ...OPTS, maxSymbols: 2 });
      assert.deepEqual(stmts(), ['FPT', 'HPG'], 'oldest refreshed first after 7 days');
      // a cut-short run (time budget spent) does nothing, throws nothing, and the next run continues
      fake.calls.length = 0;
      r = await V.buildFundamentals(ctx, { ...OPTS, maxSymbols: 5, budgetMs: -1 });
      assert.equal(r.fetched, 0); assert.equal(r.stopped, 'budget');
      r = await V.buildFundamentals(ctx, { ...OPTS, maxSymbols: 5 });
      assert.deepEqual(stmts(), ['SSI', 'ABB', 'VCB']);
    } finally { cleanup(); }
  });

  test('pacing: one request per second for the whole host (fake clock), Net gap never below 1 s', async () => {
    const { ctx, fake, pacer, cleanup } = makeCtx();
    try {
      await V.buildFundamentals(ctx, { ...OPTS, symbols: ['HPG', 'VCB'] });
      await V.buildNews(ctx, { ...OPTS, symbols: ['HPG', 'VCB'] });
      await V.buildEvents(ctx, { ...OPTS, symbols: ['HPG'] });
      const ts = fake.calls.map((c) => c.t);
      assert.ok(ts.length >= 20, 'bulk + meta + year-ends + 2×(statements + market) + news + events');
      for (let i = 1; i < ts.length; i++) assert.ok(ts[i] - ts[i - 1] >= 1000, `gap ${i}: ${ts[i] - ts[i - 1]} ms`);
      assert.ok(pacer.count >= ts.length);
      // per-symbol budget: statements + market (2 requests)
      assert.equal(fake.calls.filter((c) => c.name.startsWith('statements:') || c.name.startsWith('ratios:')).length, 4);
      // the default pacer (no ctx.vndPacer) clamps env VND_GAP_MS to ≥ 1 s and is shared by every job on ctx.net
      const ctx2 = { ...ctx, vndPacer: undefined, env: { VND_GAP_MS: '200' } };
      assert.equal(V.pacerOf(ctx2).gapMs, 1000);
      assert.equal(V.pacerOf(ctx2), V.pacerOf({ ...ctx2 }));
    } finally { cleanup(); }
  });

  test('failures keep the last good files', async () => {
    const fail = new Set(), malformed = new Set();
    const { ctx, clock, cleanup } = makeCtx({ fail, malformed });
    try {
      // daily job before any fundamentals: throws, writes nothing
      await assert.rejects(V.build(ctx, OPTS), /cache is empty/);
      assert.equal(await ctx.store.readJson('analysis/vn-stocks.json'), null);
      await V.buildFundamentals(ctx, { ...OPTS, symbols: ['HPG', 'VCB'] });
      await V.build(ctx, OPTS);
      await V.buildNews(ctx, { ...OPTS, symbols: ['HPG'] });
      await V.buildEvents(ctx, { ...OPTS, symbols: ['BVH', 'GVR'] });
      const before = {
        stocks: await ctx.store.readJson('analysis/vn-stocks.json'), page: await ctx.store.readJson('analysis/vn/HPG.json'),
        news: await ctx.store.readJson('analysis/vn-news/HPG.json'), events: await ctx.store.readJson('news/vn-events.json'),
      };
      // prices gone (bulk 500 and no vn-prices.json): daily job throws, screener file untouched
      fail.add('bulk'); clock.t += 180_000; // past vn-prices.mjs' 60 s bulk memo
      await assert.rejects(V.build(ctx, OPTS), /no prices/);
      assert.deepEqual(await ctx.store.readJson('analysis/vn-stocks.json'), before.stocks);
      // … but our own vn-prices.json (written by vn-prices.mjs) is a valid fallback
      await ctx.store.writeJson('analysis/vn-prices.json', { updated_at: '2026-12-03T08:00:00.000Z', prices: { HPG: 21000, VCB: 50000 } });
      await V.build(ctx, OPTS);
      assert.equal((await ctx.store.readJson('analysis/vn-stocks.json')).find((r) => r.s === 'HPG').p, 21000);
      before.page = await ctx.store.readJson('analysis/vn/HPG.json');
      assert.equal(before.page.p, 21000);
      fail.clear();
      // malformed statements: the symbol fails, its page and cache stay
      malformed.add('statements:HPG');
      await assert.rejects(V.buildFundamentals(ctx, { ...OPTS, symbols: ['HPG'] }), /no symbol fetched/);
      assert.deepEqual(await ctx.store.readJson('analysis/vn/HPG.json'), before.page);
      assert.ok((await ctx.cache.readJson('vn-fund/HPG.json')).fy.years.length === 10);
      // malformed news / events: throw, files unchanged
      malformed.add('news'); malformed.add('events');
      await assert.rejects(V.buildNews(ctx, { ...OPTS, symbols: ['HPG'] }), /all 1 fetches failed/);
      await assert.rejects(V.buildEvents(ctx, { ...OPTS, symbols: ['BVH'] }), /malformed/);
      assert.deepEqual(await ctx.store.readJson('analysis/vn-news/HPG.json'), before.news);
      assert.deepEqual(await ctx.store.readJson('news/vn-events.json'), before.events);
      // validators reject what the page could not use
      assert.throws(() => V.validateStocks([{ s: 'HPG', n: '', ind: '', moat: null, p: 0 }]), /bad price/);
      assert.throws(() => V.validatePage({ s: 'HPG', years: [2024], series: { rev: [1, 2] }, ratios: { years: [], rows: [] } }), /bad series/);
    } finally { cleanup(); }
  });

  test('events: window −7…+60 days, our types and liquid codes only, VN rows, ts 09:00 ICT, our own note', async () => {
    const now = Date.UTC(2026, 11, 4, 9, 0); // Fri 2026-12-04 16:00 ICT → window 2026-11-27 … 2027-02-02
    const { ctx, fake, cleanup } = makeCtx({ now });
    try {
      const ev = fx('events.json');
      ev.data.push({ ...ev.data.find((e) => e.code === 'BVH'), locale: 'EN_GB', typeDesc: 'Cash dividend' });
      ev.data.push({ ...ev.data.find((e) => e.code === 'BVH'), effectiveDate: '2027-03-01' });
      ev.data.push({ ...ev.data.find((e) => e.code === 'VPX'), effectiveDate: '2026-12-10', expiredDate: '2026-12-11' });
      fake.events = ev;
      const res = await V.buildEvents(ctx, { ...OPTS, symbols: ['BVH', 'GVR', 'VPX', 'GDA', 'DAC', 'TLD', 'MHL', 'BTG'] });
      const out = (await ctx.store.readJson('news/vn-events.json')).events;
      assert.equal(res.events, out.length);
      // 2026-11-26 rows are before the window; LISTED / lastTradeUpcom / delisted / POLL are not ours; EN_GB dropped
      assert.deepEqual(out.map((e) => e.title), ['BTG — Họp đại hội cổ đông', 'VPX — Cổ phiếu thưởng', 'VPX — Cổ phiếu thưởng']);
      assert.equal(out[0].ts, Date.parse('2026-11-27T09:00:00+07:00') / 1000);
      assert.equal(out[2].ts, Date.parse('2026-12-10T09:00:00+07:00') / 1000);
      assert.equal(out[1].note, 'tỷ lệ 100:45 · ngày giao dịch không hưởng quyền');
      assert.match(out[0].note, /^Đại hội cổ đông/);
      for (const e of out) assert.deepEqual(Object.keys(e), ['ts', 'title', 'note', 's']); // never kind/ccy/flag (the page sets them)
      // the request asks the server for the same window, VN rows, ascending
      assert.match(decodeURIComponent(fake.calls.at(-1).url), /effectiveDate:gte:2026-11-27~effectiveDate:lte:2027-02-02~locale:VN/);
      // note wording for a cash dividend
      assert.equal(V.eventNote({ type: 'DIVIDEND', dividend: 1600, divYear: 2025, effectiveDate: '2027-01-04', actualDate: '2027-01-20' }), '1.600 đ/cổ phiếu · năm 2025 · ngày giao dịch không hưởng quyền · thanh toán 20/01/2027');
    } finally { cleanup(); }
  });

  test('news: shape, 15 newest, preview only for issuer disclosures, round-robin over the liquid set', async () => {
    const { ctx, fake, cleanup } = makeCtx();
    try {
      const res = await V.buildNews(ctx, { ...OPTS, symbols: ['HPG', 'VCB'] });
      assert.equal(res.symbols, 2);
      const raw = fx('news-HPG.json').data;
      const j = await ctx.store.readJson('analysis/vn-news/HPG.json');
      assert.equal(j.items.length, 15);
      for (const it of j.items) {
        assert.deepEqual(Object.keys(it), ['title', 'url', 'source', 'ts', 'preview']);
        assert.match(it.url, /^https:\/\//);
        const src = raw.find((r) => r.newsTitle.replace(/\s+/g, ' ').trim() === it.title);
        assert.ok(src, it.title);
        assert.equal(it.preview !== null, src.newsGroup === 'disclosure', 'preview only for disclosures');
        assert.equal(it.ts, Date.parse(`${src.newsDate}T${src.newsTime}+07:00`) / 1000);
        assert.ok(!it.preview || CORE.cut(it.preview, 200).length <= 201);
      }
      for (let i = 1; i < j.items.length; i++) assert.ok(j.items[i - 1].ts >= j.items[i].ts, 'newest first');
      assert.equal(j.items[0].source, 'HOSE');
      assert.ok(j.items.some((it) => it.source === 'Tạp chí Công Thương'));
      assert.equal(CORE.newsAge(j.items[0].ts, NOW, 'vi'), '6 ngày trước');
      // round-robin: liquid set from the bulk call (+ VN30 from meta), cursor advances perRun each run
      fake.calls.length = 0;
      await V.buildNews(ctx, { ...OPTS, perRun: 2 });
      await V.buildNews(ctx, { ...OPTS, perRun: 2 });
      const asked = fake.calls.filter((c) => c.name === 'news').map((c) => decodeURIComponent(c.url).match(/tagCodes:([A-Z0-9]+)/)[1]);
      assert.deepEqual(asked, ['FPT', 'HPG', 'SSI', 'VCB']);
      assert.deepEqual((await ctx.cache.readJson('vn-fund/liquid.json')).codes, ['FPT', 'HPG', 'SSI', 'VCB', 'ABB']);
      assert.equal((await ctx.cache.readJson('vn-fund/news-state.json')).cursor, 4);
    } finally { cleanup(); }
  });
});
