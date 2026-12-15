// Chart hub data runtime (server/lib/hub-runtime.mjs) + Signal/Market Structure jobs (server/integrations/hub-market.mjs).
// Recorded fixtures under fixtures/hub-market (Deribit, FRED, CFTC); no network.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync, statSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { DataStore, HubData, httpGet, loadCore } from '../lib/hub-runtime.mjs';
import { signalEntry, spotEntry, refineDaily, spotUniverse, optionRows, gexHistRow, positioningRow, oiChange, oandaRatio, unzipFirst, parseCot, cotStats, parseFredCsv, fredVotes, jobs, COT, nyClose, yahooRows, weekly, liquidity, stockQueue, inWindow, STOCKS, netDollar, etfSnapshot, ETF_HORIZON_H } from '../integrations/hub-market.mjs';
import { hubDataRoot } from '../integrations/hub-jobs.mjs';

const FIX = new URL('./fixtures/hub-market/', import.meta.url);
const fix = (f, enc = 'utf8') => readFileSync(new URL(f, FIX), enc);
const quiet = { info() {}, warn() {}, error() {} };
const tmp = () => mkdtempSync(join(tmpdir(), 'bct-hub-'));
const S = loadCore('hub-signal.js');
const MS = loadCore('hub-structure.js');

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
// same series with uneven wick lengths: the pivot engine needs strict highs/lows (equal neighbours are not pivots)
const vbars = (n, stepSec) => bars(n, stepSec).map((b, i) => ({ ...b, high: b.high + 0.013 * (i % 7), low: b.low - 0.011 * (i % 5) }));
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
  test('signalEntry = engine v2 (15m pivots, 5m triggers) + 1H/4H/1D regimes + sparklines; history kept across runs', () => {
    const c = { p15: vbars(3000, 900), t5: vbars(3000, 300), h1: vbars(1500, 3600), h4: vbars(400, 14400), d1: vbars(400, 86400) };
    c.t5 = c.t5.map((b) => ({ ...b, time: b.time + (c.p15[c.p15.length - 1].time - c.t5[c.t5.length - 1].time) })); // same end
    const st = signalEntry(c, S);
    const ref = S.engine2(c.p15.slice(0, -1), c.t5, S.PIVOT.perp);
    assert.deepEqual(st.g.map(({ entry, ...event }) => event), ref.g);
    assert.equal(st.g.at(-1).entry, ref.ne);
    assert.ok(st.g.every(({ entry, p, s }) => Number.isFinite(entry) && (s === 1 ? entry <= p : entry >= p)));
    assert.equal(st.n, ref.n); assert.equal(st.ne, ref.ne); assert.equal(st.ns, ref.ns); assert.equal(st.engine, 'bct-pivot-v2');
    assert.ok(st.g.length > 2 && st.g.every((x, i) => !i || x.s !== st.g[i - 1].s), 'sides alternate');
    assert.equal(st.p, c.h1[c.h1.length - 1].close); assert.equal(st.prevClose, c.d1[c.d1.length - 2].close);
    assert.deepEqual(st.sp, S.perpSpark(c.h1, c.h4, c.d1)); assert.equal(st.sp[7].length, 60); assert.equal(st.sp[30].length, 48); assert.equal(st.sp[365].length, 52);
    for (const k of ['rh', 'rf', 'rd']) assert.ok([-1, 0, 1, 2].includes(st[k]), `${k}=${st[k]}`);
    assert.deepEqual(st.c, S.confluence2([st.rh, st.rf, st.rd]));
    const old = [{ t: 1000, s: 1, p: 1, x: 0.5 }, { t: 2000, s: 0, p: 2, x: 3 }];
    const st2 = signalEntry(c, S, { engine: 'bct-pivot-v2', g: old });
    assert.deepEqual(st2.g[0], old[0]); assert.ok(st2.g.every((x, i) => !i || x.s !== st2.g[i - 1].s), 'merged history alternates'); // older signals kept
    assert.deepEqual(signalEntry(c, S, { engine: 'bct-sar-v1', g: old }).g, st.g); // a v1 file is never merged
  });

  test('spotEntry: D1 engine v2 + D1/W1 regimes (corr 100); entry shown = signal price; 4h refinement of the last fill', () => {
    const d = vbars(500, 86400), w = vbars(200, 604800);
    const st = spotEntry(d, w, S);
    const ref = S.engine2(d.slice(0, -1), d.slice(-1), S.PIVOT.daily);
    assert.deepEqual(st.g, ref.g.slice(-8)); assert.equal(st.n, ref.n); assert.equal(st.ns, ref.ns); assert.equal(st.lv, ref.ne);
    assert.equal(st.ne, st.g[st.g.length - 1].p); assert.equal(st.engine, 'bct-pivot-v2');
    assert.equal(st.rd, S.regimeDaily(d)); assert.equal(st.rw, S.regimeDaily(w));
    const last = st.g[st.g.length - 1], t = last.t / 1000;
    const b4 = [{ time: t, open: 1, high: last.s === 1 ? st.lv - 1 : st.lv + 1, low: last.s === 1 ? st.lv - 2 : st.lv + 0.5, close: 1 }, { time: t + 14400, open: 1, high: st.lv + 0.7, low: st.lv - 0.7, close: 1 }];
    refineDaily(st, b4);
    assert.equal(last.p, last.s === 1 ? st.lv + 0.7 : st.lv - 0.7); assert.equal(st.ne, last.p); assert.equal(st.r4, 1);
  });

  test('spotUniverse: ≥ $200K quote volume, no perp-table coins / stables / wrapped / leveraged, by volume', () => {
    const t = (symbol, q, p = 1) => ({ symbol, quoteVolume: String(q), lastPrice: String(p) });
    assert.deepEqual(spotUniverse([t('BTCUSDT', 5e9), t('USDCUSDT', 9e9), t('XRPUSDT', 7e6), t('ADAUSDT', 8e6), t('BTCUPUSDT', 8e6), t('ETHBTC', 99e9), t('DEADUSDT', 3e6, 0), t('TINYUSDT', 1e5), t('WBTCUSDT', 9e6), t('PAXGUSDT', 9e6)]), ['ADA', 'XRP']);
  });

  test('GEX: Deribit summaries (API order) → model v2 snapshot + a history row like the browser recorder', () => {
    const raw = JSON.parse(fix('deribit-btc-summary.json')), sum = raw.result;
    const rows = optionRows('BTC', sum);
    assert.equal(rows.length, sum.length); assert.ok(rows.every((r) => r.size === 1 && r.name.startsWith('BTC-')));
    assert.deepEqual(rows.map((r) => r.name), sum.map((r) => r.instrument_name)); // source order kept (ATM pick, default spot)
    const now = Date.parse(raw._recorded), s = MS.gexModel(rows, { now });
    assert.ok(s && Number.isFinite(s.net_gex) && s.levels.length > 0 && s.levels.length <= 12 && s.model === 'bct-gex-v2');
    assert.equal(s.spot, rows[0].under); // default spot = the underlying Deribit reports on its first row
    assert.ok(Math.abs(s.call_gex + s.put_gex - s.net_gex) < 1e-6 && s.put_gex <= 0 && s.gex_notional === s.call_gex - s.put_gex);
    assert.deepEqual(s.levels.map((l) => l.strike), s.levels.map((l) => l.strike).slice().sort((x, y) => x - y));
    const h = gexHistRow(s);
    assert.equal(h.length, 6); assert.equal(h[0], s.ts); assert.equal(h[3], s.max_pain); assert.equal(h[5].length, s.levels.length);
    // USDC-settled SOL options: Deribit reports their OI in SOL already — no contract size multiplier
    const sol = optionRows('SOL', [{ instrument_name: 'SOL_USDC-26DEC26-150-C', open_interest: 10, mark_iv: 80 }, { instrument_name: 'XRP_USDC-26DEC26-2-C', open_interest: 5, mark_iv: 90 }]);
    assert.deepEqual(sol.map((r) => [r.name, r.size, r.oi]), [['SOL_USDC-26DEC26-150-C', 1, 10]]);
  });

  test('GEX model v2 reproduces the reference snapshots (Deribit rows polled within 5 s, 2026-12-04)', () => {
    const N = JSON.parse(fix('ms-numbers-2026-12-04.json'));
    for (const [sym, n] of Object.entries(N.gex)) {
      const g = MS.gexModel(n.rows.map(([name, oi, iv, under]) => ({ name, oi, iv, under })), { now: n.now }), r = n.ref;
      const near = (a, b, tol, k) => assert.ok(Math.abs(Math.abs(b) - Math.abs(a)) <= tol * Math.abs(a), `${sym} ${k}: ref ${a} ours ${b}`);
      near(r.spot, g.spot, 0.001, 'spot'); near(r.net_gex, g.net_gex, 0.03, 'net'); near(r.call_gex, g.call_gex, 0.01, 'call'); near(r.put_gex, g.put_gex, 0.01, 'put');
      near(r.vanna, g.vanna, 0.01, 'vanna'); near(r.charm, g.charm, 0.01, 'charm'); near(r.gamma_flip, g.gamma_flip, 0.001, 'flip'); near(r.em1, g.em1, 0.005, 'em1');
      assert.deepEqual([g.max_pain, +g.atm_iv.toFixed(4), g.pc_ratio, g.pin_risk, g.signal, g.horizon_h, g.nearest_label], [r.max_pain, r.atm_iv, r.pc_ratio, r.pin_risk, r.gex_sig, r.touch_horizon_h, r.nearest_expiry], sym);
      assert.deepEqual(g.levels.map((l) => l.strike), r.levels.map((l) => l[0]), sym);
    }
  });

  test('net dollar: collector flow hours → ND_STEP buckets (ETF prices ÷ divisor), window, HVL = busiest bucket', () => {
    const now = Date.parse('2026-12-04T03:30:00Z'), h = Math.floor(now / 3_600_000) * 3600;
    const flow = { step: 1, hours: [[h - 30 * 3600, [[7300, 9e9, 9e9]]], [h - 3600, [[7300, 100, 50], [7306, 10, 400]]], [h, [[7301, 5, 5]]]] };
    const nd = netDollar(flow, 'SPY', now, 10); // 24 h window drops the 30 h old hour; ÷10 → 730.0 / 730.6 / 730.1 → 0.5 buckets
    assert.deepEqual(nd, [{ price: 730, buy: 105, sell: 55, net: 50 }, { price: 730.5, buy: 10, sell: 400, net: -390 }]);
    assert.equal(MS.hvlOf(nd), 730.5);
    const btc = netDollar({ step: 50, hours: [[h, [[1000, 1, 2], [1001, 3, 4]]]] }, 'BTC', now);
    assert.deepEqual(btc, [{ price: 50000, buy: 1, sell: 2, net: -1 }, { price: 50050, buy: 3, sell: 4, net: -1 }]);
    assert.deepEqual(netDollar(null, 'BTC', now), []);
  });

  test('positioningRow: venue set and readings of the reference grid (retail 3 venues, whale 2, settled funding, OI)', async () => {
    const resp = {
      globalLongShortAccountRatio: [{ longShortRatio: '4.2' }], 'market/account-ratio': { result: { list: [{ buyRatio: '0.75', sellRatio: '0.25' }] } }, 'long-short-account-ratio?ccy': { data: [['1', '3.9']] },
      topLongShortPositionRatio: [{ longShortRatio: '2.1' }], 'contract-top-trader': { data: [['1', '2.5']] }, takerlongshortRatio: [{ buySellRatio: '0.8' }], 'taker-volume-contract': { data: [['1', '100', '120']] },
      'fapi/v1/fundingRate': [{ fundingRate: '0.00007848' }], 'funding/history': { result: { list: [{ fundingRate: '0.00007148' }] } }, 'funding-rate?': { data: [{ fundingRate: '0.0000879' }] },
      'fapi/v1/openInterest': { openInterest: '100' }, premiumIndex: { markPrice: '50000' }, 'market/tickers': { result: { list: [{ openInterestValue: '3000000' }] } }, 'open-interest?': { data: [{ oiUsd: '2000000' }] },
    };
    const get = async (u) => { const k = Object.keys(resp).find((x) => u.includes(x)); if (!k) throw new Error('unexpected ' + u); return resp[k]; };
    const fng = { value: 6, cls: 'Extreme Fear' };
    const r = await positioningRow(get, 'BTC', 'BTC', { BTC: { funding: '0.0000125', openInterest: '10', markPx: '50000' } }, fng);
    assert.deepEqual(r.retailBy, { binance: 4.2, bybit: 3, okx: 3.9 }); assert.ok(Math.abs(r.retail - 11.1 / 3) < 1e-12);
    assert.deepEqual(r.whaleBy, { binance: 2.1, okx: 2.5 }); assert.equal(r.whale, 2.3);
    assert.deepEqual(r.fundingBy, { binance: 0.00007848, bybit: 0.00007148, okx: 0.0000879, hl: 0.0000125 }); // HL hourly as published
    assert.deepEqual(r.takerBy, { binance: 0.8, okx: 1.2 }); assert.deepEqual(r.oiBy, { binance: 5000000, bybit: 3000000, okx: 2000000, hl: 500000 }); assert.equal(r.oi, 10500000);
    assert.equal(r.fng, fng);
    const g = await positioningRow(async (u) => { if (/SPYUSDT|XAUUSDT/.test(u) && /globalLongShort/.test(u)) return [{ longShortRatio: '1.11' }]; if (/openInterest\?/.test(u)) return { openInterest: '10' }; if (/premiumIndex/.test(u)) return { markPrice: '700' }; if (/market\/tickers/.test(u)) return { result: { list: [{ openInterestValue: '1000' }] } }; throw new Error('unexpected ' + u); }, 'SP500', 'xyz:SP500', { 'xyz:SP500': { funding: '0.00001' } }, fng);
    assert.equal(g.retail, 1.11); assert.deepEqual(g.fundingBy, { hl: 0.00001 }); assert.deepEqual(g.oiBy, { binance: 7000, bybit: 1000 }); assert.equal(g.whale, null); assert.equal(g.fng, null);
    const t0 = Date.parse('2026-12-04T00:10:00Z'), H = Math.floor(t0 / 3_600_000) * 3600;
    const c1 = oiChange([[H - 24 * 3600, 100], [H - 30 * 3600, 1]], 110, t0);
    assert.equal(c1.chg, 10); assert.deepEqual(c1.hist, [[H - 24 * 3600, 100], [H, 110]]);
    assert.equal(oiChange([], 5, t0).chg, null);
  });

  test('TradFi retail L/S: Binance perp account ratio (indices, oil); metals from the OANDA position book when a token exists', async () => {
    assert.deepEqual(oandaRatio({ positionBook: { buckets: [{ longCountPercent: '40.0', shortCountPercent: '20.0' }, { longCountPercent: '23.9', shortCountPercent: '15.9' }] } }), { long: 63.9, short: 35.9, ratio: 1.78 });
    assert.equal(oandaRatio({ positionBook: { buckets: [] } }), null);
    const calls = [];
    const get = async (u, o) => { calls.push([u, o && o.headers]); if (/positionBook/.test(u)) return { positionBook: { buckets: [{ longCountPercent: '57', shortCountPercent: '43' }] } }; if (/globalLongShort/.test(u)) return [{ longShortRatio: '4.85' }]; if (u.includes('openInterest?')) return { openInterest: '1' }; if (/premiumIndex/.test(u)) return { markPrice: '1' }; if (u.includes('market/tickers')) return { result: { list: [{ openInterestValue: '1' }] } }; throw new Error(u); };
    const proxy = await positioningRow(get, 'SILVER', 'xyz:SILVER', {}, null, {});
    assert.equal(proxy.retail, 4.85); assert.equal(proxy.retailSrc, 'proxy'); assert.ok(!calls.some(([u]) => /oanda/.test(u)));
    const ob = await positioningRow(get, 'SILVER', 'xyz:SILVER', {}, null, { OANDA_API_TOKEN: 't' });
    assert.equal(ob.retailSrc, 'oanda'); assert.equal(ob.retail, 1.326); assert.deepEqual(ob.retailBy, { oanda: 1.326 });
    assert.match(calls.find(([u]) => /positionBook/.test(u))[0], /api-fxpractice\.oanda\.com\/v3\/instruments\/XAG_USD\/positionBook/); assert.equal(calls.find(([u]) => /positionBook/.test(u))[1].authorization, 'Bearer t');
    const spx = await positioningRow(get, 'SP500', 'xyz:SP500', {}, null, { OANDA_API_TOKEN: 't' });
    assert.equal(spx.retailSrc, 'proxy'); assert.equal(spx.retail, 4.85); // indices stay on the Binance perp even with a token
  });

  test('COT: zip → TFF / Disaggregated CSV → speculator net, 152-week z, index = Φ(z), lean 90/10', () => {
    const csv = fix('cot-tff-sample.txt', 'latin1');
    assert.equal(unzipFirst(zipOf('annual.txt', Buffer.from(csv, 'latin1'))).toString('latin1'), csv);
    const rows = parseCot(csv, [COT.BTC[0]], 'fin')['133741'];
    assert.equal(rows.length, 30); assert.ok(rows[0][0] < rows[29][0]);
    const last = rows[29]; assert.deepEqual(last, ['2026-11-24', 4787, 5728, 16679, 3467 - 2262]); // leveraged funds L/S, OI, asset-manager net
    const st = cotStats(rows), nets = rows.map((r) => r[1] - r[2]), m = nets.reduce((a, b) => a + b, 0) / 30, sd = Math.sqrt(nets.reduce((a, b) => a + (b - m) ** 2, 0) / 30);
    assert.equal(st.net, -941); assert.equal(st.ratio, 0.836); assert.equal(st.state, 'short'); assert.equal(st.chg, 270);
    assert.equal(st.z, Math.round((-941 - m) / sd * 100) / 100); assert.equal(st.index, Math.round(100 * MS.ncdf((-941 - m) / sd)));
    assert.equal(st.lean, st.index >= 90 ? -1 : st.index <= 10 ? 1 : 0);
    const gold = parseCot(fix('cot-disagg-sample.txt', 'latin1'), [COT.GOLD[0]], 'dis')['088691'];
    assert.deepEqual(gold[gold.length - 1].slice(0, 4), ['2026-11-24', 122882, 21471, 373563]); // managed money
    assert.equal(cotStats(rows.slice(0, 5)), null);
    // reference values (CFTC 2026-11-24, 152 weeks): BTC z 2.56 → index 99, SLV z −1.79 → 4, GLD z −0.90 → 18–19
    assert.equal(Math.round(100 * MS.ncdf(2.56)), 99); assert.equal(Math.round(100 * MS.ncdf(-1.79)), 4);
  });

  test('COT job: TFF + Disaggregated archives, 3 past years on the first run, one file per market', async () => {
    const root = tmp(), fin = zipOf('FinFutYY.txt', Buffer.from(fix('cot-tff-sample.txt', 'latin1'), 'latin1')), dis = zipOf('f_year.txt', Buffer.from(fix('cot-disagg-sample.txt', 'latin1'), 'latin1')), urls = [];
    const h = new HubData({ root, log: quiet, now: () => Date.parse('2026-12-03T00:00:00Z'), jobs: jobs().filter((j) => j.key === 'hub_cot'),
      fetchImpl: async (u, o) => { urls.push(u); assert.match(o.headers['user-agent'], /BackComTrader/); return new Response(/fut_fin/.test(u) ? fin : dis); } });
    const r = await h.runJob('hub_cot');
    assert.equal(r.ok, true, r.error);
    assert.deepEqual(urls.map((u) => u.split('/').pop()), ['fut_fin_txt_2023.zip', 'fut_fin_txt_2024.zip', 'fut_fin_txt_2025.zip', 'fut_fin_txt_2026.zip', 'fut_disagg_txt_2023.zip', 'fut_disagg_txt_2024.zip', 'fut_disagg_txt_2025.zip', 'fut_disagg_txt_2026.zip']);
    const btc = await h.store.read('hub/positioning/cot/BTC.json');
    assert.equal(btc.code, '133741'); assert.equal(btc.report, 'fin'); assert.equal(btc.other_label, 'inst'); assert.equal(btc.rows.length, 30); assert.equal(btc.net, -941);
    const gold = await h.store.read('hub/positioning/cot/GOLD.json');
    assert.equal(gold.report, 'dis'); assert.equal(gold.net, 122882 - 21471); assert.equal(gold.other_label, 'comm');
    assert.equal(await h.store.read('hub/positioning/cot/SILVER.json'), null); // not in these fixtures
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
    const now = rows[0].exp - 3_600_000, chain = { rows: rows.map((r) => ({ name: r.name, oi: r.oi * r.size, iv: r.iv, exp: r.exp })), spot_close: res.quote.regularMarketPrice, divisor: 10, asof: 'x' };
    const s = etfSnapshot(MS, 'SPY', chain, res.quote.regularMarketPrice * 10 * 1.01, now);
    assert.ok(s && Number.isFinite(s.net_gex) && s.levels.length > 0);
    assert.equal(s.nearest_expiry, rows[0].exp); // still live one hour before the 16:00 close (the 08:00 UTC default would drop it)
    assert.ok(Math.abs(s.spot - res.quote.regularMarketPrice * 1.01) < 1e-9); assert.equal(s.spot_src, 'live-proxy'); assert.equal(s.horizon_h, ETF_HORIZON_H.SPY);
    assert.equal(etfSnapshot(MS, 'SPY', chain, NaN, now).spot, res.quote.regularMarketPrice); // no proxy price: the close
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
    const E = 'bct-pivot-v2'; codes.slice(0, 200).forEach((c, i) => { rows[c] = { at: at(-30) + i, lq: 1, engine: E }; }); // yesterday: stale
    rows.S5 = { at: at(2), lq: 1, engine: E }; // fresh
    const cfg = { chunk: 120, win: [8.5, 16.5] };
    const outside = stockQueue(codes, { rows, skip }, at(4), cfg);
    assert.deepEqual(outside, codes.slice(200).filter((c) => c !== 'S250')); // outside the window: only the missing codes (S250 parked)
    const inside = stockQueue(codes, { rows, skip }, at(9), cfg);
    assert.equal(inside.length, 120); assert.deepEqual(inside.slice(0, 99), outside);
    assert.ok(!inside.includes('S5') && !inside.includes('S250')); assert.equal(inside[99], 'S0'); // oldest stale next
    assert.deepEqual(stockQueue(codes, { rows: {}, skip: { S0: at(-30) } }, at(4), cfg)[0], 'S0'); // a day-old skip is retried
    assert.deepEqual(stockQueue(['A', 'B'], { rows: { A: { at: at(2), lq: 1, engine: 'bct-sar-v1' }, B: { at: at(2), lq: 1, engine: E } }, skip: {} }, at(4), cfg), ['A']); // older engine → recomputed now
    assert.deepEqual(stockQueue(['A', 'B', 'C'], { rows: { A: { lq: 1, engine: 'x' }, B: { lq: 9, engine: 'x' } }, skip: {} }, at(4), cfg), ['B', 'A', 'C']); // most liquid first, new codes last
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
