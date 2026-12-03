// Chart hub data runtime (server/lib/hub-runtime.mjs) + Signal/Market Structure jobs (server/integrations/hub-market.mjs).
// Recorded fixtures under fixtures/hub-market (Deribit, FRED, CFTC); no network.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync, statSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { DataStore, HubData, httpGet, loadCore } from '../lib/hub-runtime.mjs';
import { signalEntry, spotEntry, spotUniverse, optionRows, gexHistRow, positioningRow, unzipFirst, parseCot, cotStats, parseFredCsv, fredVotes, jobs, COT, nyClose, yahooRows, weekly, liquidity, stockQueue, inWindow, STOCKS } from '../integrations/hub-market.mjs';
import { hubDataRoot } from '../integrations/hub-jobs.mjs';

const FIX = new URL('./fixtures/hub-market/', import.meta.url);
const fix = (f, enc = 'utf8') => readFileSync(new URL(f, FIX), enc);
const quiet = { info() {}, warn() {}, error() {} };
const tmp = () => mkdtempSync(join(tmpdir(), 'bct-hub-'));
const S = loadCore('hub-signal.js');

// deterministic OHLC series (trend + waves) in seconds
function bars(n, stepSec, start = 1_700_000_000, base = 100) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = base + i * 0.05 + 8 * Math.sin(i / 37) + 3 * Math.sin(i / 7);
    const o = i ? out[i - 1].close : c;
    out.push({ time: start + i * stepSec, open: o, high: Math.max(o, c) + 0.6, low: Math.min(o, c) - 0.6, close: c, volume: 10 + (i % 5) });
  }
  return out;
}
// minimal ZIP writer (one deflated entry) to exercise unzipFirst like the CFTC archives
function zipOf(name, data) {
  const comp = deflateRawSync(data), nb = Buffer.from(name);
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nb.length, 26);
  const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(8, 10); cd.writeUInt32LE(comp.length, 20); cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(nb.length, 28); cd.writeUInt32LE(0, 42);
  const cdOff = 30 + nb.length + comp.length, cdLen = 46 + nb.length;
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(cdLen, 12); end.writeUInt32LE(cdOff, 16);
  return Buffer.concat([lh, nb, comp, cd, nb, end]);
}

describe('hubdata runtime', () => {
  test('DataStore: atomic world-readable writes, safe paths only, prune by day name', async () => {
    const root = tmp(), st = new DataStore(root);
    await st.write('hub/a/b.json', { x: 1 });
    assert.deepEqual(await st.read('hub/a/b.json'), { x: 1 });
    assert.equal(existsSync(join(root, 'hub/a/b.json.' + process.pid + '.tmp')), false);
    if (process.platform !== 'win32') assert.equal(statSync(join(root, 'hub/a/b.json')).mode & 0o777, 0o644);
    for (const bad of ['../x.json', '/etc/passwd', 'hub/../../x', 'a//b', '.hidden', 'hub/./x']) await assert.rejects(st.write(bad, {}), /bad data path/);
    await st.write('hub/g/2026-10-01.json', []); await st.write('hub/g/2026-11-30.json', []); await st.write('hub/g/today.json', {});
    assert.equal(await st.prune('hub/g', 30, Date.parse('2026-12-03')), 1);
    assert.deepEqual((await st.list('hub/g')).sort(), ['2026-11-30.json', 'today.json']);
    assert.equal(await st.read('hub/none.json', 'd'), 'd');
    rmSync(root, { recursive: true, force: true });
  });

  test('httpGet: retries 5xx/429 with backoff, not 4xx; sends our User-Agent', async () => {
    let calls = 0, ua = '';
    const f = async (url, o) => { calls++; ua = o.headers['user-agent']; return calls < 3 ? new Response('busy', { status: 503 }) : Response.json({ ok: 1 }); };
    assert.deepEqual(await httpGet('https://x.test/a', { fetchImpl: f, backoffMs: 1 }), { ok: 1 });
    assert.equal(calls, 3); assert.match(ua, /^BackComTrader\/1\.0 \(\+https:\/\/backcomtrader\.vn\)$/);
    calls = 0;
    await assert.rejects(httpGet('https://x.test/b', { fetchImpl: async () => { calls++; return new Response('no', { status: 404 }); }, backoffMs: 1 }), (e) => e.status === 404);
    assert.equal(calls, 1);
    await assert.rejects(httpGet('https://x.test/c', { fetchImpl: (u, o) => new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(o.signal.reason))), timeoutMs: 20, retries: 0 }), /timeout/);
  });

  test('HubData: a failing job keeps the last good file and never throws; first run waits for the file age', async () => {
    const root = tmp(); let fail = false;
    const job = { key: 'j', everyMs: 3_600_000, file: 'hub/j.json', run: async (ctx) => { if (fail) throw new Error('upstream down'); await ctx.write('hub/j.json', { v: 1 }); return 'v=1'; } };
    const h = new HubData({ root, log: quiet, jobs: [job] });
    assert.equal((await h.runJob('j')).ok, true);
    fail = true;
    const r = await h.runJob('j');
    assert.equal(r.ok, false); assert.match(r.error, /upstream down/);
    assert.deepEqual(await h.store.read('hub/j.json'), { v: 1 });
    assert.equal(h.status().jobs[0].fails, 1);
    // fresh file → first run delayed ~everyMs, stale file → soon
    let delay = null; h.schedule = (j, ms) => { delay = ms; };
    h.stopped = true; await h.start(); assert.ok(delay > 3_500_000, `delay ${delay}`);
    const old = (Date.now() - 2 * 3_600_000) / 1000; utimesSync(join(root, 'hub/j.json'), old, old);
    h.stopped = true; await h.start(); assert.ok(delay < 10_000, `delay ${delay}`);
    h.stop();
    rmSync(root, { recursive: true, force: true });
  });

  test('hubDataRoot: next to the DB, overridable, off for in-memory DBs', () => {
    assert.equal(hubDataRoot({ dbPath: '/var/lib/backcomtrader/app.db', env: {} }).replace(/\\/g, '/'), '/var/lib/backcomtrader/data');
    assert.equal(hubDataRoot({ dbPath: ':memory:', env: {} }), null);
    assert.equal(hubDataRoot({ dbPath: ':memory:', env: { HUB_DATA_DIR: '/tmp/d' } }), '/tmp/d');
  });
});

describe('hub-market jobs', () => {
  test('signalEntry = the page engine on closed 1h bars + 1h/4h/1d regimes + sparklines', () => {
    const h = bars(1500, 3600), d = bars(400, 86400);
    const st = signalEntry(h, d, S);
    const ref = S.engine(h.slice(0, -1));
    assert.deepEqual(st.g, ref.g); assert.equal(st.n, ref.n); assert.equal(st.ne, ref.ne); assert.equal(st.nb, ref.nb);
    assert.ok(st.g.length > 2);
    assert.equal(st.p, h[h.length - 1].close); assert.equal(st.prevClose, d[d.length - 2].close);
    assert.deepEqual(st.sp[7], d.slice(-7).map((b) => b.close)); assert.equal(st.sp[365].length, 52);
    for (const k of ['rh', 'rf', 'rd']) assert.ok([-1, 0, 1, 2].includes(st[k]), `${k}=${st[k]}`);
    assert.deepEqual(st.c, S.confluence([st.rh, st.rf, st.rd]));
  });

  test('spotEntry: D1 engine (look 20) + D1/W1 regimes, tail of the signal list only', () => {
    const d = bars(400, 86400), w = bars(200, 604800);
    const st = spotEntry(d, w, S);
    const ref = S.engine(d.slice(0, -1), { look: 20 });
    assert.deepEqual(st.g, ref.g.slice(-6)); assert.equal(st.n, ref.n); assert.equal(st.ns, ref.ns);
    assert.ok('rw' in st && 'rd' in st);
  });

  test('spotUniverse filters stables/leveraged tokens and sorts by quote volume', () => {
    const t = (symbol, q, p = 1) => ({ symbol, quoteVolume: String(q), lastPrice: String(p) });
    assert.deepEqual(spotUniverse([t('BTCUSDT', 5), t('USDCUSDT', 9), t('ETHUSDT', 7), t('BTCUPUSDT', 8), t('ETHBTC', 99), t('DEADUSDT', 3, 0)]), ['ETH', 'BTC']);
  });

  test('GEX: Deribit summaries → the page snapshot + a history row like the browser recorder', () => {
    const sum = JSON.parse(fix('deribit-btc-summary.json')).result;
    const rows = optionRows('BTC', sum, null);
    assert.equal(rows.length, sum.length); assert.ok(rows.every((r) => r.size === 1 && r.name.startsWith('BTC-')));
    const spot = rows[0].under, now = Date.parse(JSON.parse(fix('deribit-btc-summary.json'))._recorded);
    const s = S.gexSnapshot(rows, spot, now);
    assert.ok(s && Number.isFinite(s.net_gex) && s.levels.length > 0 && s.levels.length <= 12);
    const h = gexHistRow(s);
    assert.equal(h.length, 6); assert.equal(h[0], s.ts); assert.equal(h[3], s.max_pain); assert.equal(h[5].length, s.levels.length);
    // SOL options are USDC-settled with a per-instrument contract size
    const sol = optionRows('SOL', [{ instrument_name: 'SOL_USDC-26DEC26-150-C', open_interest: 10, mark_iv: 80 }, { instrument_name: 'XRP_USDC-26DEC26-2-C', open_interest: 5, mark_iv: 90 }], [{ instrument_name: 'SOL_USDC-26DEC26-150-C', contract_size: 10 }]);
    assert.deepEqual(sol.map((r) => [r.name, r.size]), [['SOL_USDC-26DEC26-150-C', 10]]);
  });

  test('positioningRow averages venues like BCHubMarket.positioning (TradFi: Hyperliquid funding only)', async () => {
    const resp = {
      globalLongShortAccountRatio: [{ longShortRatio: '2.0' }], 'account-ratio': { result: { list: [{ buyRatio: '0.6', sellRatio: '0.4' }] } },
      topLongShortPositionRatio: [{ longShortRatio: '1.2' }], premiumIndex: { lastFundingRate: '0.0001' }, tickers: { result: { list: [{ fundingRate: '0.0003' }] } }, 'funding-rate': { data: [{ fundingRate: 'x' }] },
    };
    const get = async (u) => { const k = Object.keys(resp).find((x) => u.includes(x)); if (!k) throw new Error('unexpected ' + u); return resp[k]; };
    const fng = { value: 13, cls: 'Extreme Fear' };
    const r = await positioningRow(get, 'BTC', 'BTC', { BTC: { funding: '0.0000125' } }, fng);
    assert.equal(r.retail, (2 + 1.5) / 2); assert.equal(r.whale, 1.2);
    assert.deepEqual(r.fundingBy, { binance: 0.0001, bybit: 0.0003, hl: 0.0001 });
    assert.ok(Math.abs(r.funding - 0.0005 / 3) < 1e-12); assert.equal(r.fng, fng);
    const g = await positioningRow(async () => { throw new Error('no venue call for TradFi'); }, 'GOLD', 'xyz:GOLD', { 'xyz:GOLD': { funding: '0.00001' } }, null);
    assert.equal(g.retail, null); assert.deepEqual(g.fundingBy, { hl: 0.00008 });
  });

  test('COT: zip → legacy CSV → net spec, 52-week index, z-score, contrarian lean', () => {
    const csv = fix('cot-legacy-sample.txt', 'latin1');
    assert.equal(unzipFirst(zipOf('annual.txt', Buffer.from(csv, 'latin1'))).toString('latin1'), csv);
    const by = parseCot(csv, [COT.BTC[0]]), rows = by['133741'];
    assert.equal(rows.length, 30); assert.ok(rows[0][0] < rows[29][0]);
    assert.ok(rows.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r[0]) && Number.isInteger(r[1]) && r[2] > 0));
    const st = cotStats(rows);
    const nets = rows.map((r) => r[1]), lo = Math.min(...nets), hi = Math.max(...nets);
    assert.equal(st.net, nets[29]); assert.equal(st.index, Math.round((nets[29] - lo) / (hi - lo) * 1000) / 10);
    assert.equal(st.lean, st.index >= 80 ? -1 : st.index <= 20 ? 1 : 0);
    assert.deepEqual(cotStats([['2026-01-06', 10, 1], ['2026-01-13', 20, 1], ['2026-01-20', 30, 1], ['2026-01-27', 40, 1], ['2026-02-03', 50, 1], ['2026-02-10', 60, 1], ['2026-02-17', 70, 1], ['2026-02-24', 100, 1]]).state, 'crowded_long');
    assert.equal(cotStats(rows.slice(0, 5)), null);
  });

  test('COT job writes one file per market from the CFTC archive (current + previous year on first run)', async () => {
    const root = tmp(), zip = zipOf('annual.txt', Buffer.from(fix('cot-legacy-sample.txt', 'latin1'), 'latin1')), urls = [];
    const h = new HubData({ root, log: quiet, now: () => Date.parse('2026-12-03T00:00:00Z'), jobs: jobs().filter((j) => j.key === 'hub_cot'),
      fetchImpl: async (u, o) => { urls.push(u); assert.match(o.headers['user-agent'], /BackComTrader/); return new Response(zip); } });
    const r = await h.runJob('hub_cot');
    assert.equal(r.ok, true, r.error);
    assert.deepEqual(urls.map((u) => u.split('/').pop()), ['deacot2026.zip', 'deacot2025.zip']);
    const btc = await h.store.read('hub/positioning/cot/BTC.json');
    assert.equal(btc.code, '133741'); assert.equal(btc.rows.length, 30); assert.ok('index' in btc && 'z' in btc && 'lean' in btc);
    assert.equal(await h.store.read('hub/positioning/cot/GOLD.json'), null); // not in this fixture
    rmSync(root, { recursive: true, force: true });
  });

  test('macro: FRED CSV parsing and the documented DGS10 / VIX votes', () => {
    const d = parseFredCsv(fix('fred-dgs10.csv')), v = parseFredCsv(fix('fred-vixcls.csv'));
    assert.ok(d.length > 21 && d.every(([dt, x]) => /^\d{4}-\d{2}-\d{2}$/.test(dt) && Number.isFinite(x)));
    assert.deepEqual(parseFredCsv('observation_date,X\n2026-01-01,.\n2026-01-02,4.5\n'), [['2026-01-02', 4.5]]);
    const fv = fredVotes(d, v);
    const chg = +(d[d.length - 1][1] - d[d.length - 21][1]).toFixed(2);
    assert.equal(fv.dgs10, chg >= 0.25 ? -1 : chg <= -0.25 ? 1 : 0); assert.equal(fv.inputs.dgs10.chg20d, chg);
    const last = v[v.length - 1][1]; assert.equal(fv.vix, last <= 15 ? 1 : last >= 22 ? -1 : 0);
    assert.equal(fredVotes([], [['2026-01-01', 30]]).vix, -1);
    assert.equal(fredVotes([], [['2026-01-01', 12]]).vix, 1);
  });

  test('ETF GEX: Yahoo contracts → snapshot with the real 16:00 New York expiry and the 100-share multiplier', () => {
    assert.equal(new Date(nyClose(Date.parse('2026-12-18T00:00:00Z'))).toISOString(), '2026-12-18T21:00:00.000Z'); // EST
    assert.equal(new Date(nyClose(Date.parse('2026-07-17T00:00:00Z'))).toISOString(), '2026-07-17T20:00:00.000Z'); // EDT
    const j = JSON.parse(fix('yahoo-spy-options.json')), res = j.optionChain.result[0], o = res.options[0];
    const rows = [...yahooRows('SPY', o.calls, true), ...yahooRows('SPY', o.puts, false)];
    assert.ok(rows.length > 10 && rows.every((r) => /^SPY-[0-9]{1,2}[A-Z]{3}[0-9]{2}-[0-9]+(d[0-9]+)?-[CP]$/.test(r.name) && r.size === 100 && r.iv >= 1 && r.oi > 0));
    assert.ok(rows.every((r) => S.parseInstrument(r.name) && r.exp > S.parseInstrument(r.name).expiry)); // later than Deribit 08:00 UTC
    assert.equal(yahooRows('SPY', [{ strike: 600.5, expiration: 1797552000, openInterest: 5, impliedVolatility: 0.2 }], true)[0].name.split('-')[2], '600d5');
    assert.equal(yahooRows('SPY', [{ strike: 600, expiration: 1797552000, openInterest: 5, impliedVolatility: 0.00001 }], true).length, 0); // junk IV dropped
    const now = rows[0].exp - 3_600_000, s = S.gexSnapshot(rows, res.quote.regularMarketPrice, now);
    assert.ok(s && Number.isFinite(s.net_gex) && s.levels.length > 0);
    assert.equal(s.nearest_expiry, rows[0].exp); // still live one hour before the 16:00 close (the 08:00 UTC default would drop it)
  });

  test('stock boards: weekly bars start Monday 00:00 UTC; liquidity = 20-day average traded value', () => {
    const d = bars(30, 86400, Date.parse('2026-11-02T00:00:00Z') / 1000); // Monday
    const w = weekly(d);
    assert.equal(w.length, 5); assert.equal(new Date(w[0].time * 1000).getUTCDay(), 1);
    assert.equal(w[0].close, d[6].close); assert.equal(w[0].high, Math.max(...d.slice(0, 7).map((b) => b.high)));
    assert.equal(liquidity(d), d.slice(-20).reduce((a, b) => a + b.close * b.volume, 0) / 20);
  });

  test('stock boards: every code, batched — missing rows first, daily refresh only inside the post-close window', () => {
    const day = Date.parse('2026-12-03T00:00:00Z'), at = (h) => day + h * 3_600_000;
    assert.equal(inWindow(at(9), STOCKS.vn.win), true); assert.equal(inWindow(at(3), STOCKS.vn.win), false);
    assert.equal(inWindow(at(23), STOCKS.us.win), true); assert.equal(inWindow(at(2), STOCKS.us.win), true); assert.equal(inWindow(at(12), STOCKS.us.win), false);
    const codes = Array.from({ length: 300 }, (_, i) => 'S' + i), rows = {}, skip = { S250: at(1) };
    codes.slice(0, 200).forEach((c, i) => { rows[c] = { at: at(-30) + i, lq: 1 }; }); // yesterday: stale
    rows.S5 = { at: at(2), lq: 1 }; // fresh
    const cfg = { chunk: 120, win: [8.5, 16.5] };
    const outside = stockQueue(codes, { rows, skip }, at(4), cfg);
    assert.deepEqual(outside, codes.slice(200).filter((c) => c !== 'S250')); // outside the window: only the missing codes (S250 parked)
    const inside = stockQueue(codes, { rows, skip }, at(9), cfg);
    assert.equal(inside.length, 120); assert.deepEqual(inside.slice(0, 99), outside);
    assert.ok(!inside.includes('S5') && !inside.includes('S250')); assert.equal(inside[99], 'S0'); // oldest stale next
    assert.deepEqual(stockQueue(codes, { rows: {}, skip: { S0: at(-30) } }, at(4), cfg)[0], 'S0'); // a day-old skip is retried
  });

  test('job table: cadences and output files', () => {
    const t = Object.fromEntries(jobs().map((j) => [j.key, [j.everyMs, j.file]]));
    assert.deepEqual(t.hub_signals, [900_000, 'hub/signals/bundle.json']);
    assert.deepEqual(t.hub_gex, [120_000, 'hub/gex/btc/today.json']);
    assert.deepEqual(t.hub_positioning, [60_000, 'hub/positioning/grid.json']);
    assert.deepEqual(t.hub_macro, [3_600_000, 'hub/macro/state.json']);
    assert.equal(t.hub_cot[0], 12 * 3_600_000);
  });
});
