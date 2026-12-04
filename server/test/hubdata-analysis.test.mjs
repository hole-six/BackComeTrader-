// Hub data jobs for the Analysis tab (server/lib/hubdata/index-pe.mjs, macro.mjs, crypto.mjs) on RECORDED upstream
// payloads (server/test/fixtures/hubdata/, trimmed from real responses on 2026-12-03). The network is a fake that serves
// fixtures by URL; files go to a DataStore on a temp dir. Nothing leaves the machine.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DataStore } from '../lib/hubdata/store.mjs';
import { FetchError } from '../lib/hubdata/net.mjs';
import { stats10 } from '../integrations/hub-analysis.mjs';
import * as indexPe from '../lib/hubdata/index-pe.mjs';
import * as macro from '../lib/hubdata/macro.mjs';
import * as crypto from '../lib/hubdata/crypto.mjs';

const FIX = new URL('./fixtures/hubdata/', import.meta.url);
const fx = (name) => readFileSync(new URL(name, FIX), 'utf8');
const NOW = Date.parse('2026-12-03T13:00:00Z');
const quiet = { warn() {}, info() {}, error() {}, log() {} };

/** Fake Net: serves fixtures by URL. `fail(url)` -> true makes that request fail like an upstream 503. */
function fakeNet({ fail = () => false } = {}) {
  const net = {
    calls: [],
    async text(url, opts = {}) {
      net.calls.push({ url, headers: opts.headers || {} });
      if (fail(url)) throw new FetchError(new URL(url).host + ' HTTP 503', 503);
      const u = new URL(url);
      if (u.host === 'api-finfo.vndirect.com.vn') {
        const q = u.searchParams.get('q') || '';
        if (q.includes('code:VNINDEX~')) return fx('vn-pe-vnindex.json');
        if (q.includes('code:VN30~')) return fx('vn-pe-vn30.json');
      }
      if (u.host === 'iq.vietcap.com.vn') {
        const g = u.searchParams.get('comGroupCode');
        if (g === 'VNINDEX') return fx('vci-pe-vnindex.json');
        if (g === 'VN30') return fx('vci-pe-vn30.json');
      }
      if (u.host === 'worldperatio.com') return fx(u.pathname.includes('nasdaq-100') ? 'wpr-nasdaq-100.html' : 'wpr-germany.html');
      if (u.host === 'stockanalysis.com') return fx(u.pathname.includes('/qqq/') ? 'sa-qqq.html' : 'sa-ewg.html');
      if (u.host === 'raw.githubusercontent.com') return fx('shiller-sp500.csv');
      if (u.host === 'api.nasdaq.com') return fx('nasdaq100-list.json');
      if (u.host === 'fred.stlouisfed.org') {
        assert.ok(u.searchParams.get('cosd'), 'FRED request asks for a recent window');
        try { return fx(`fred-${u.searchParams.get('id')}.csv`); } catch { throw new FetchError('fred HTTP 404', 404); }
      }
      if (u.host === 'api.llama.fi') {
        if (u.pathname === '/lite/protocols2') return fx('llama-protocols-trim.json');
        if (u.searchParams.get('dataType') === 'dailyRevenue') return fx('llama-fees-trim.json');
        if (u.searchParams.get('dataType') === 'dailyHoldersRevenue') return fx('llama-holders-trim.json');
      }
      if (u.host === 'api.coingecko.com') {
        const all = JSON.parse(fx('gecko-price.json')), ids = (u.searchParams.get('ids') || '').split(',');
        return JSON.stringify(Object.fromEntries(ids.filter((i) => all[i]).map((i) => [i, all[i]])));
      }
      throw new FetchError('unexpected url ' + url, 599);
    },
    async json(url, opts) { return JSON.parse(await net.text(url, opts)); },
  };
  return net;
}

let dir, store;
before(() => { dir = mkdtempSync(join(tmpdir(), 'bct-hubdata-analysis-')); });
after(() => { rmSync(dir, { recursive: true, force: true }); });
const freshStore = (name) => new DataStore({ dir: join(dir, name), log: quiet });
const ctxFor = (st, net, now = NOW, extra = {}) => ({ store: st, cache: fakeCache(), net, now: () => now, log: quiet, env: {}, market: fakeMarket(), ...extra });

// ---- Nasdaq-100 inputs: in-memory us-fund cache + month-end bars (hand-checkable aggregate) ----
// Every company: FY ends 2020..2025-12-31, net income 5 B$ (FY2025: 4 B$), 1 B diluted shares, close 100 $ every month.
// So P/E = 100 B$ / 5 B$ = 20 until FY2025's 10-K counts (2025-12-31 + 90 days = 2026-03-31), then 100 / 4 = 25.
// NO_FUND companies (10 of the 100 after merging GOOG into GOOGL) have no EDGAR data -> coverage 90 %.
const NO_FUND = ['ASML', 'SHOP', 'PDD', 'ARM', 'TRI', 'CCEP', 'FER', 'NBIS', 'CRWV', 'SPCX'];
function fundFor(s) {
  return { v: 1, s, ends: ['2020-12-31', '2021-12-31', '2022-12-31', '2023-12-31', '2024-12-31', '2025-12-31'], years: [2020, 2021, 2022, 2023, 2024, 2025],
    series: { ni: [5e9, 5e9, 5e9, 5e9, 5e9, 4e9], dilShares: [1e9, 1e9, 1e9, 1e9, 1e9, 1e9] }, shares: 1e9, sharesSrc: 'dei' };
}
function fakeCache({ funds = true } = {}) {
  const m = new Map();
  if (funds) for (const r of JSON.parse(fx('nasdaq100-list.json')).data.data.rows) if (!NO_FUND.includes(r.symbol) && r.symbol !== 'GOOG') m.set(`us-fund/${r.symbol}.json`, fundFor(r.symbol));
  return { m, async readJson(rel, fb = null) { return m.has(rel) ? structuredClone(m.get(rel)) : fb; }, async writeJson(rel, o) { m.set(rel, structuredClone(o)); return { path: rel }; } };
}
function fakeMarket({ lastDay = '2026-12-02' } = {}) {
  const mk = { calls: 0, async bars(id, tf, { limit }) {
    mk.calls++; assert.equal(tf, '1d'); assert.ok(limit > 0 && limit <= 5000);
    const bars = [];
    for (let y = 2019; y <= 2026; y++) for (let mo = 1; mo <= 12; mo++) {
      const d = `${y}-${String(mo).padStart(2, '0')}-28`;
      if (d > lastDay) break;
      bars.push({ t: Date.parse(d + 'T00:00:00Z') / 1000, o: 100, h: 100, l: 100, c: 100, v: 1 });
    }
    const c = id === 'M:SPX' ? 7404.2 : 100; // S&P 500 close for the index P/E "current" point
    bars.push({ t: Date.parse(lastDay + 'T00:00:00Z') / 1000, o: c, h: c, l: c, c, v: 1 });
    return { sym: id, tf, bars };
  } };
  return mk;
}
const raw = (st, rel) => readFile(st.path(rel), 'utf8');

// ============================== index P/E ==============================
const KEYS = ['vnindex', 'vn30', 'sp500', 'sp500_cape', 'ndx', 'dax'];
describe('index-pe job', () => {
  before(() => { store = freshStore('pe'); });

  test('writes summary + per-key files in the shape the P/E card and the chart sub-pane read', async () => {
    const net = fakeNet();
    const info = await indexPe.build(ctxFor(store, net));
    assert.deepEqual(info.written, KEYS);
    const sum = await store.readJson('analysis/index-pe/summary.json');
    assert.deepEqual(sum.items.map((i) => i.key), KEYS);
    for (const it of sum.items) {
      for (const k of ['key', 'metric', 'name', 'source', 'source_url', 'basis', 'freq']) assert.equal(typeof it[k], 'string', `${it.key}.${k}`);
      assert.equal(it.proxy, it.key === 'dax', 'only the DAX row is a proxy (EWG, MSCI Germany)');
      assert.ok(['pe', 'cape'].includes(it.metric));
      for (const k of ['last', 'last_date', 'first_date', 'n_months', 'mean10', 'std10', 'pct10']) assert.ok(it.stats[k] != null, `${it.key}.stats.${k}`);
      assert.ok(it.stats.pct10 >= 0 && it.stats.pct10 <= 100);
      const s = await store.readJson(`analysis/index-pe/${it.key}.json`);
      // header repeated in the series file, freq included for the chart's valuation pane
      for (const k of ['key', 'metric', 'name', 'source', 'source_url', 'basis', 'proxy', 'freq']) assert.deepEqual(s[k], it[k], `${it.key} header ${k}`);
      assert.ok(Array.isArray(s.data) && s.data.length >= 24);
      for (let i = 0; i < s.data.length; i++) {
        assert.match(s.data[i].time, /^\d{4}-\d{2}-\d{2}$/);
        assert.ok(s.data[i].pe > 0 && Number.isFinite(s.data[i].pe));
        if (i) assert.ok(s.data[i - 1].time < s.data[i].time, 'ascending, no duplicate dates');
      }
      assert.deepEqual(it.stats, stats10(s.data), 'summary stats = stats10 over the written series');
    }
    // Vietcap: daily, browser UA; same numbers as the reference card on 2026-12-03 (10.55 on 2026-12-02)
    const vn = sum.items[0];
    assert.equal(vn.freq, 'daily'); assert.equal(vn.metric, 'pe'); assert.equal(vn.stats.last_date, '2026-12-02');
    assert.equal(vn.source, 'Vietcap (VCI)'); assert.equal(Math.round(vn.stats.last * 100) / 100, 10.55);
    const vnCall = net.calls.find((c) => c.url.includes('iq.vietcap.com.vn'));
    assert.match(vnCall.headers['User-Agent'], /^Mozilla\/5\.0 \(Windows/);
    assert.ok(!net.calls.some((c) => c.url.includes('api-finfo.vndirect.com.vn')), 'VNDirect only as a fallback');
    assert.ok(!net.calls.some((c) => /multpl|nikkei/.test(c.url)), 'no multpl / nikkei requests');
    // ETF proxies: worldperatio monthly history + today's stockanalysis P/E as the last point
    const ndx = await store.readJson('analysis/index-pe/ndx.json'), dax = await store.readJson('analysis/index-pe/dax.json');
    assert.deepEqual(ndx.data.at(-1), { time: '2026-12-03', pe: 25.7 }); assert.deepEqual(dax.data.at(-1), { time: '2026-12-03', pe: 17.37 });
    assert.equal(ndx.data.find((r) => r.time === '2017-01-01').pe, 21.87, 'same history point as the reference chart');
    assert.equal(dax.data.find((r) => r.time === '2021-11-01').pe, 13.8788);
    assert.match(dax.basis, /not the DAX itself/);
  });

  test('Shiller: monthly, first-of-month times, trailing months with empty Earnings skipped for P/E but kept for CAPE', async () => {
    const pe = await store.readJson('analysis/index-pe/sp500.json'), cape = await store.readJson('analysis/index-pe/sp500_cape.json');
    assert.equal(pe.freq, 'monthly'); assert.equal(cape.freq, 'monthly'); assert.equal(cape.metric, 'cape');
    // fixture: 2026-10 and 2026-11 have no Earnings (but a PE10); then the current point from the latest close (7404.2)
    assert.ok(pe.data.slice(0, -1).every((r) => r.time.endsWith('-01')));
    assert.equal(pe.data.at(-2).time, '2026-09-01');
    assert.equal(pe.data.at(-2).pe, Math.round((7669.414285714285 / 295.5184) * 1e4) / 1e4);
    assert.deepEqual(pe.data.at(-1), { time: '2026-12-02', pe: Math.round(7404.2 / 295.5184 * 1e4) / 1e4 });
    assert.equal(cape.data.at(-2).time, '2026-11-01');
    assert.equal(cape.data.at(-2).pe, 39.37);
    assert.deepEqual(cape.data.at(-1), { time: '2026-12-02', pe: Math.round(39.37 * 7404.2 / 7619.38 * 1e4) / 1e4 });
    assert.equal(pe.data.length, 39); assert.equal(cape.data.length, 41);
    assert.match(pe.via, /datasets\/s-and-p-500/);
  });

  test('parseShiller sorts unsorted rows, dedupes dates and ignores blank cells; parseVn rejects empty payloads', () => {
    const csv = 'Date,SP500,Dividend,Earnings,Consumer Price Index,Long Interest Rate,Real Price,Real Dividend,Real Earnings,PE10\n' +
      '2020-03-01,300,1,15,1,1,1,1,1,30\n2020-01-01,100,1,10,1,1,1,1,1,10\n2020-02-01,200,1,0,1,1,1,1,1,\n2020-01-01,110,1,10,1,1,1,1,1,11\n';
    const r = indexPe.parseShiller(csv);
    assert.deepEqual(r.pe, [{ time: '2020-01-01', pe: 11 }, { time: '2020-03-01', pe: 20 }]);
    assert.deepEqual(r.cape, [{ time: '2020-01-01', pe: 11 }, { time: '2020-03-01', pe: 30 }]);
    assert.throws(() => indexPe.parseVn({ data: [] }), /empty/);
    assert.throws(() => indexPe.parseShiller('Date,Foo\n2020-01-01,1'), /header/);
    assert.deepEqual(indexPe.cleanRows([{ time: '2020-01-02', pe: -1 }, { time: '2020-01-01', pe: 'x' }, { time: '2020-01-03', pe: 9.123456 }]), [{ time: '2020-01-03', pe: 9.1235 }]);
  });

  test('failing upstream -> throws and every previous file stays untouched', async () => {
    const before = { sum: await raw(store, 'analysis/index-pe/summary.json'), vn: await raw(store, 'analysis/index-pe/vnindex.json') };
    await assert.rejects(indexPe.build(ctxFor(store, fakeNet({ fail: () => true }), NOW + 3600e3)), /6 of 6 series failed/);
    assert.equal(await raw(store, 'analysis/index-pe/summary.json'), before.sum, 'summary untouched when nothing is fresh');
    assert.equal(await raw(store, 'analysis/index-pe/vnindex.json'), before.vn);
  });

  test('a stale series is rejected like a failure (VN older than 15 days)', async () => {
    const st = freshStore('pe-stale');
    await assert.rejects(indexPe.build(ctxFor(st, fakeNet(), Date.parse('2026-12-25T13:00:00Z'))), /vnindex: last point 2026-12-02/);
    const sum = await st.readJson('analysis/index-pe/summary.json');
    assert.deepEqual(sum.items.map((i) => i.key), ['sp500', 'sp500_cape', 'ndx', 'dax'], 'fresh Shiller + ETF keys still written');
    assert.equal(await st.readJson('analysis/index-pe/vnindex.json'), null);
  });

  test('one failing key keeps its previous file and summary item; the others are refreshed', async () => {
    const st = freshStore('pe-partial');
    await indexPe.build(ctxFor(st, fakeNet()));
    const prevSum = await st.readJson('analysis/index-pe/summary.json'), prevVn30 = await raw(st, 'analysis/index-pe/vn30.json');
    const later = NOW + 86_400_000;
    const err = await indexPe.build(ctxFor(st, fakeNet({ fail: (u) => /comGroupCode=VN30\b|code:VN30~/.test(u) }), later)).catch((e) => e);
    assert.match(err.message, /1 of 6 series failed \(vn30: /);
    assert.deepEqual(err.info.written, ['vnindex', 'sp500', 'sp500_cape', 'ndx', 'dax']); assert.deepEqual(err.info.kept, ['vn30']);
    const sum = await st.readJson('analysis/index-pe/summary.json');
    assert.deepEqual(sum.items.map((i) => i.key), KEYS);
    assert.deepEqual(sum.items[1], prevSum.items[1], 'vn30 item carried over');
    assert.equal(sum.updated, new Date(later).toISOString());
    assert.equal(await raw(st, 'analysis/index-pe/vn30.json'), prevVn30, 'vn30.json untouched');
    assert.equal((await st.readJson('analysis/index-pe/vnindex.json')).updated, new Date(later).toISOString());
  });
});

// ============================== Nasdaq-100 aggregate ==============================
// Library function only since 2026-12-04 (the scheduled ndx row now follows the QQQ ETF P/E, like the reference card).
describe('index-pe buildNdx (aggregate P/E from EDGAR cache + month-end closes, not scheduled)', () => {
  test('rows: hand-checked aggregate, coverage, no look-ahead', async () => {
    const st = freshStore('ndx');
    const market = fakeMarket(), net = fakeNet();
    const g = await indexPe.buildNdx(ctxFor(st, net, NOW, { market }));
    const j = { data: g.rows, coverage: g.extra.coverage };
    assert.match(indexPe.NDX_HEAD.basis, /survivorship/i);
    const by = Object.fromEntries(j.data.map((r) => [r.time, r]));
    assert.equal(by['2026-02-28'].pe, 20, 'FY2025 10-K not counted before end + 90 days');
    assert.equal(by['2026-03-28'].pe, 20);
    assert.equal(by['2026-04-28'].pe, 25, 'FY2025 net income from April 2026');
    assert.equal(j.data.at(-1).time, '2026-12-02'); assert.equal(j.data.at(-1).pe, 25);
    assert.equal(j.data[0].time, '2021-04-28', 'first month-end after the first 10-K became available (2020-12-31 + 90 days = 2021-03-31)');
    assert.ok(j.data.every((r) => r.cov === 90));
    assert.equal(j.coverage.companies, 100); assert.equal(j.coverage.covered, 90); assert.equal(j.coverage.count_pct, 90);
    assert.deepEqual(j.coverage.missing, [...NO_FUND].sort());
    assert.ok(j.coverage.weight_pct > 0 && j.coverage.weight_pct < 100);
    assert.equal(market.calls, 90, 'prices asked only for companies with fundamentals');
    // GOOG and GOOGL are one company: Alphabet is counted once
    assert.ok(!j.coverage.missing.includes('GOOG'));
  });

  test('pure helpers: split detection, share restatement, aggregate with a missing company and the coverage floor', () => {
    assert.equal(indexPe.splitFactor(9.7), 10); assert.equal(indexPe.splitFactor(4.1), 4); assert.equal(indexPe.splitFactor(1.33), 1);
    assert.equal(indexPe.splitFactor(0.1), 0.1); assert.equal(indexPe.splitFactor(1.02), 1);
    // NVDA-like: 4:1 between FY0 and FY1, 10:1 between FY2 and the current count
    assert.deepEqual(indexPe.adjustShares([0.62e9, 2.5e9, 2.47e9], 24.4e9), [0.62e9 * 40, 2.5e9 * 10, 2.47e9 * 10]);
    const f = (ni, sh) => indexPe.fundYears({ ends: ['2023-12-31', '2024-12-31'], series: { ni, dilShares: [sh, sh] }, shares: sh });
    const closes = (c) => new Map([['2025-06', { date: '2025-06-30', c }], ['2025-07', { date: '2025-07-31', c }]]);
    // A: mc 50*2e9=100e9, ni 4e9; B: mc 10*1e9=10e9, ni -1e9 (losses included); C: listed only in July, no fundamentals
    const comps = [{ s: 'A', w: 3, fund: f([5e9, 4e9], 2e9), closes: closes(50) }, { s: 'B', w: 1, fund: f([1e9, -1e9], 1e9), closes: closes(10) },
      { s: 'C', w: 1, fund: null, closes: new Map([['2025-07', { date: '2025-07-31', c: 5 }]]) }];
    const r = indexPe.ndxAggregate(comps);
    assert.deepEqual(r.rows, [{ time: '2025-06-30', pe: Math.round(110e9 / 3e9 * 1e4) / 1e4, cov: 100 }], 'July: 2 of 3 listed = 66.7 % < 85 % -> dropped');
    assert.equal(r.coverage.count_pct, 66.7); assert.equal(r.coverage.weight_pct, 80); assert.deepEqual(r.coverage.missing, ['C']);
    assert.deepEqual(indexPe.ndxCompanies([{ s: 'GOOGL', mc: 2 }, { s: 'GOOG', mc: 1 }, { s: 'AAPL', mc: 5 }]).map((c) => [c.s, c.classes.join('+'), c.w]), [['GOOGL', 'GOOGL+GOOG', 3], ['AAPL', 'AAPL', 5]]);
  });

  test('EDGAR cache not populated -> throws before any price request', async () => {
    const market = fakeMarket();
    await assert.rejects(indexPe.buildNdx(ctxFor(freshStore('ndx-empty'), fakeNet(), NOW, { cache: fakeCache({ funds: false }), market })), /EDGAR cache \(us-fund\) covers 0\/100/);
    assert.equal(market.calls, 0);
  });

  test('constituent list down -> the cached list is used', async () => {
    const st = freshStore('ndx-list'), cache = fakeCache();
    await indexPe.buildNdx(ctxFor(st, fakeNet(), NOW, { cache }));
    assert.ok(cache.m.has('index-pe/ndx-constituents.json'));
    const g = await indexPe.buildNdx(ctxFor(st, fakeNet({ fail: (u) => u.includes('api.nasdaq.com') }), NOW, { cache }));
    assert.equal(g.extra.coverage.list_cached, true);
  });

  test('ETF parsers: worldperatio chart array, stockanalysis PE row, current point replaces later rows', () => {
    const rows = indexPe.parseWpr(fx('wpr-nasdaq-100.html'));
    assert.equal(rows[0].time, '1990-05-01'); assert.ok(rows.length > 400);
    assert.equal(indexPe.parseSaPe(fx('sa-qqq.html')), 25.7);
    assert.throws(() => indexPe.parseSaPe('<td>PE Ratio</td><td>n/a</td>'), /no PE Ratio/);
    assert.throws(() => indexPe.parseWpr('<html></html>'), /no detailPE_data/);
    assert.deepEqual(indexPe.withCurrent([{ time: '2026-11-01', pe: 9 }, { time: '2026-12-01', pe: 10 }], '2026-12-01', 11), [{ time: '2026-11-01', pe: 9 }, { time: '2026-12-01', pe: 11 }]);
    assert.throws(() => indexPe.parseVci({ data: { values: [] } }), /empty/);
  });

  test('Vietcap down -> VNDirect fallback, source says so', async () => {
    const st = freshStore('vn-fallback');
    const info = await indexPe.build(ctxFor(st, fakeNet({ fail: (u) => u.includes('iq.vietcap.com.vn') })));
    assert.ok(info.written.includes('vnindex'));
    const j = await st.readJson('analysis/index-pe/vnindex.json');
    assert.equal(j.source, 'VNDirect (finfo)'); assert.ok(j.data[0].time >= '2017-12-01');
  });

});

// ============================== macro ==============================
describe('macro job', () => {
  const SLUGS = ['vn30', 'us500', 'crypto', 'gold', 'wti'];

  test('macro.json has the series the macro pages read, with formatted values', async () => {
    const st = freshStore('macro');
    const info = await macro.build(ctxFor(st, fakeNet()));
    assert.equal(info.series, macro.SERIES.length);
    const j = await st.readJson('analysis/macro.json');
    assert.ok(Array.isArray(j.series) && j.series.length === macro.SERIES.length);
    for (const s of j.series) {
      for (const k of ['name', 'vi', 'en', 'value', 'date', 'source']) assert.equal(typeof s[k], 'string', `${s.id}.${k}`);
      assert.match(s.date, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(s.source, 'FRED (St. Louis Fed)');
      assert.ok(s.for.length && s.for.every((x) => SLUGS.includes(x)), s.id);
    }
    const by = Object.fromEntries(j.series.map((s) => [s.id, s]));
    assert.equal(by.DFF.value, '3.89%'); assert.equal(by.DFF.date, '2026-12-01');
    assert.match(by.DCOILWTICO.value, /^\$\d+\.\d{2}$/);
    assert.match(by.DTWEXBGS.value, /^\d+\.\d$/);
    // CPI y/y: Oct 2025 was never published, so the latest computable month is Sep 2026 (336.298 / 324.245)
    assert.equal(by.CPIAUCSL.date, '2026-09-01');
    assert.equal(by.CPIAUCSL.value, ((336.298 / 324.245 - 1) * 100).toFixed(2) + '%');
    for (const slug of SLUGS) assert.ok(j.series.some((s) => s.for.includes(slug)), 'every macro page gets at least one series: ' + slug);
  });

  test('FRED CSV parsing skips "." and blank cells; accepts the DATE header', () => {
    assert.deepEqual(macro.parseFredCsv('DATE,DGS10\n2026-01-02,.\n2026-01-01,4.1\n2026-01-03,\n', 'DGS10'), [{ date: '2026-01-01', v: 4.1 }]);
    assert.throws(() => macro.parseFredCsv('<html>', 'X'), /empty CSV|header/);
  });

  test('a failing series is skipped; fewer than half -> throws and the previous file stays', async () => {
    const st = freshStore('macro-fail');
    const some = await macro.build(ctxFor(st, fakeNet({ fail: (u) => /id=(VIXCLS|DGS2)&/.test(u) })));
    assert.equal(some.series, macro.SERIES.length - 2);
    assert.ok(some.errors.VIXCLS && some.errors.DGS2);
    const before = await raw(st, 'analysis/macro.json');
    await assert.rejects(macro.build(ctxFor(st, fakeNet({ fail: (u) => !/id=(DFF|DGS10)&/.test(u) }))), /only 2 of 13/);
    assert.equal(await raw(st, 'analysis/macro.json'), before);
  });
});

// ============================== crypto ==============================
/** The browser's own computation (hub-analysis.js buildCryptoFromPublic), cut out of the IIFE and run on the fixtures. */
function browserCrypto() {
  const src = readFileSync(new URL('../../assets/js/pages/hub-analysis.js', import.meta.url), 'utf8');
  const a = src.indexOf('function buildCryptoFromPublic()'), b = src.indexOf('var CR_COLS', a);
  assert.ok(a > 0 && b > a, 'buildCryptoFromPublic found in hub-analysis.js');
  const net = fakeNet();
  const pubJson = (url) => net.json(url);
  const num = (v) => (v == null || v === '' || !isFinite(+v) ? null : +v);
  // eslint-disable-next-line no-new-func
  return new Function('pubJson', 'num', src.slice(a, b) + '\nreturn buildCryptoFromPublic;')(pubJson, num)();
}

describe('crypto job', () => {
  test('crypto.json rows equal the browser computation on the same payloads', async () => {
    const st = freshStore('crypto');
    const info = await crypto.build(ctxFor(st, fakeNet()));
    const j = await st.readJson('analysis/crypto.json');
    const expect = await browserCrypto();
    assert.ok(expect.length >= 20);
    assert.deepEqual(j.rows, JSON.parse(JSON.stringify(expect)), 'same rows, same order, same numbers');
    assert.equal(info.rows, expect.length);
    assert.match(j.updated, /^\d{4}-\d{2}-\d{2}T/);
  });

  test('row shape, M$ units, P/E and real-yield formulas, moat null', async () => {
    const st = freshStore('crypto2');
    await crypto.build(ctxFor(st, fakeNet()));
    const { rows } = await st.readJson('analysis/crypto.json');
    const lite = JSON.parse(fx('llama-protocols-trim.json')), hold = JSON.parse(fx('llama-holders-trim.json')), price = JSON.parse(fx('gecko-price.json'));
    for (const r of rows) {
      for (const k of ['s', 'n', 'slug', 'cat', 'p', 'mc', 'rev', 'tvl', 'pe', 'ry', 'moat']) assert.ok(k in r, k);
      assert.equal(r.moat, null);
      assert.equal(r.s, r.s.toUpperCase());
      assert.ok(r.mc > 10, 'mcap > 10 M$');
      assert.equal(r.pe, r.rev > 0 ? r.mc / r.rev : null);
      if (price[r.gecko]) assert.equal(r.p, price[r.gecko].usd);
    }
    // real yield by hand for a parent protocol: sum of its children's holders revenue / parent mcap
    const aave = rows.find((r) => r.slug === 'aave');
    const parent = lite.parentProtocols.find((p) => p.id === 'parent#aave');
    const h = hold.protocols.filter((p) => p.parentProtocol === 'parent#aave').reduce((s, p) => s + Number(p.total1y), 0);
    assert.ok(aave && h > 0);
    assert.equal(aave.mc, parent.mcap / 1e6);
    assert.ok(Math.abs(aave.ry - h / parent.mcap * 100) < 1e-9);
    // sorted by mcap desc, filtered rows (no gecko id / tiny mcap / no revenue) absent
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].mc >= rows[i].mc);
    assert.equal(rows.length, 32);
  });

  test('holders revenue down -> real yield null everywhere (as in the browser), file still written', async () => {
    const st = freshStore('crypto3');
    await crypto.build(ctxFor(st, fakeNet({ fail: (u) => u.includes('dailyHoldersRevenue') })));
    const { rows } = await st.readJson('analysis/crypto.json');
    assert.ok(rows.length >= 20 && rows.every((r) => r.ry === null) && rows.some((r) => r.pe != null));
  });

  test('DefiLlama or CoinGecko down -> throws and the previous file stays', async () => {
    const st = freshStore('crypto4');
    await crypto.build(ctxFor(st, fakeNet()));
    const before = await raw(st, 'analysis/crypto.json');
    await assert.rejects(crypto.build(ctxFor(st, fakeNet({ fail: (u) => u.includes('/lite/protocols2') }))), /503/);
    await assert.rejects(crypto.build(ctxFor(st, fakeNet({ fail: (u) => u.includes('dataType=dailyRevenue') }))), /503/);
    await assert.rejects(crypto.build(ctxFor(st, fakeNet({ fail: (u) => u.includes('coingecko') }))), /CoinGecko/);
    const empty = fakeNet(); const t = empty.text; empty.text = async (u, o) => (u.includes('/lite/') ? '{"protocols":[],"parentProtocols":[]}' : t(u, o));
    await assert.rejects(crypto.build(ctxFor(st, empty)), /empty or malformed/);
    assert.equal(await raw(st, 'analysis/crypto.json'), before);
  });
});
