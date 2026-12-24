// Chart hub data runtime (server/lib/hub-runtime.mjs) + Signal/Market Structure jobs (server/integrations/hub-market.mjs).
// Recorded fixtures under fixtures/hub-market (Deribit, FRED, CFTC); no network.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync, statSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { DataStore, HubData, httpGet, loadCore } from '../lib/hub-runtime.mjs';
import { signalEntry, spotEntry, refineDaily, spotUniverse, optionRows, gexHistRow, positioningRow, oiChange, oandaRatio, unzipFirst, parseCot, cotStats, parseFredCsv, fredVotes, jobs, COT, nyClose, yahooContracts, buildEtfChain, expirySnaps, atm30, CHAIN_V, weekly, liquidity, stockQueue, inWindow, STOCKS, netDollar, etfSnapshot, ETF_HORIZON_H } from '../integrations/hub-market.mjs';
import { bsPrice, impliedVol, priceAt, parityForward, chainRows } from '../lib/option-iv.mjs';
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
  test('DataStore: two jobs writing the same file at once do not take each other\'s temporary file', async () => {
    const st = new DataStore(tmp()), r = await Promise.allSettled(Array.from({ length: 12 }, (_, i) => st.write('a/x.json', { i })));
    assert.deepEqual(r.filter((x) => x.status === 'rejected' && x.reason.code === 'ENOENT'), []); // Windows may answer EPERM to simultaneous renames
    assert.ok(r.some((x) => x.status === 'fulfilled'));
  });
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

  // A GLD-like chain whose true volatility is known (25 % at the money, higher for low strikes). Every contract carries the
  // placeholder volatility Yahoo sends when the US market is closed; prices are last trades made at different ETF prices.
  const AT = Date.parse('2026-12-23T21:00:00Z'), S0 = 331.31, YR = 365 * 86_400_000;
  const trueIv = (k, s) => 0.25 - 0.25 * Math.log(k / s) * (k < s ? 1 : 0.2);
  const px5 = (ms) => S0 + 3 * Math.sin((AT - ms) / 5_000_000);
  const bars5 = Array.from({ length: 400 }, (_, i) => [AT / 1000 - (399 - i) * 300, px5(AT - (399 - i) * 300_000)]);
  const yahoo = (day, call) => Array.from({ length: 61 }, (_, i) => 300 + i).map((k, i) => {
    const e = Date.parse(day + 'T00:00:00Z'), last = Math.floor((AT - (i % 12) * 600_000) / 300_000) * 300_000, sp = px5(last);
    return { strike: k, expiration: e / 1000, openInterest: 100 + i * 10, volume: 5, impliedVolatility: 0.00001, bid: 0, ask: 0, lastPrice: bsPrice(sp, k, (nyClose(e) - last) / YR, trueIv(k, sp), call), lastTradeDate: last / 1000 };
  });
  const chainOf = (days, mut = (x) => x) => ({ expiries: days.map((d) => ({ exp: nyClose(Date.parse(d + 'T00:00:00Z')), contracts: mut([...yahooContracts('GLD', yahoo(d, true), true), ...yahooContracts('GLD', yahoo(d, false), false)]) })), spot: S0, time: AT, bars: bars5, live: false });
  const DAYS = ['2026-12-31', '2027-01-08', '2027-01-22'];

  test('option IV: Black-Scholes inversion, price at the time of the trade, parity on live quotes', () => {
    for (const [k, call] of [[300, false], [331, true], [331, false], [360, true]]) assert.ok(Math.abs(impliedVol(bsPrice(S0, k, 0.08, 0.27, call), S0, k, 0.08, call) - 0.27) < 1e-6);
    assert.equal(impliedVol(0.5, 331, 300, 0.05, true), null); // below intrinsic value
    assert.equal(priceAt([[1000, 10], [1300, 11], [1600, null]], 1_650_000), 11); assert.equal(priceAt([[1000, 10]], 9_000_000), null); assert.equal(priceAt([], 5), null);
    const q = [-2, -1, 0, 1, 2].flatMap((d) => [true, false].map((call) => { const p = bsPrice(333, 331 + d, 0.05, 0.25, call); return { k: 331 + d, call, bid: p - 0.02, ask: p + 0.02 }; }));
    assert.ok(Math.abs(parityForward(q, 331) - 333) < 0.01); assert.equal(parityForward(q.slice(0, 2), 331), null);
  });

  test('ETF GEX: closed US market (placeholder IV, no quotes) still gives puts, the true ATM IV and the documented GEX formula', () => {
    assert.equal(new Date(nyClose(Date.parse('2026-12-18T00:00:00Z'))).toISOString(), '2026-12-18T21:00:00.000Z'); // EST
    assert.equal(new Date(nyClose(Date.parse('2026-07-17T00:00:00Z'))).toISOString(), '2026-07-17T20:00:00.000Z'); // EDT
    assert.equal(yahooContracts('SPY', [{ strike: 600.5, expiration: 1797552000 }], true)[0].name.split('-')[2], '600d5');
    const now = AT + 6 * 3_600_000, c = buildEtfChain('GLD', chainOf(DAYS), { divisor: 10.9, index: 0.27, nowMs: now });
    assert.equal(c.nCall, 183); assert.equal(c.nPut, 183); assert.equal(c.iv_src, 'trades');
    assert.ok(Math.abs(c.atm - 0.25) < 0.006, String(c.atm)); assert.ok(Object.values(c.atms).every((v) => Math.abs(v - 0.25) < 0.01));
    const s = etfSnapshot(MS, 'GLD', c, 3650, now);
    assert.ok(s.put_gex < -0.3 * s.call_gex && s.call_gex > 0); assert.ok(s.levels.every((l) => l.call_oi > 0 && l.put_oi > 0)); assert.equal(s.pc_ratio, 1);
    assert.equal(s.market, 'closed'); assert.equal(s.asof_ms, AT); assert.equal(s.chain_v, CHAIN_V); assert.equal(s.spot_src, 'live-proxy'); assert.ok(Math.abs(s.spot - 3650 / 10.9) < 1e-9);
    assert.ok(Math.abs(s.em1 - s.spot * c.atm * Math.sqrt(1 / 252)) < 1e-9); // 1σ of one session
    // five strikes by hand: gamma × OI × 100 × Spot² × 0.01, calls +, puts −
    for (const k of [320, 328, 335, 340, 350]) {
      let hand = 0; for (const e of DAYS) for (const sg of [1, -1]) { const x = nyClose(Date.parse(e + 'T00:00:00Z')), T = (x - now) / YR, iv = c.rows.find((r) => r.exp === x && r.name.includes('-' + k + '-')).iv / 100, d1 = Math.log(s.spot / k) / (iv * Math.sqrt(T)) + iv * Math.sqrt(T) / 2; hand += sg * Math.exp(-d1 * d1 / 2) / Math.sqrt(2 * Math.PI) / (s.spot * iv * Math.sqrt(T)) * (100 + (k - 300) * 10) * 100 * s.spot ** 2 * 0.01; }
      assert.ok(Math.abs(s.profile.find((p) => p.strike === k).gex - hand) < 1, 'strike ' + k);
    }
    const x = expirySnaps(MS, c.rows, s, { now, spot: s.spot, atms: c.atms, yearDays: 252, scale: 100 });
    assert.deepEqual(Object.keys(x.expiries), ['31DEC26', '8JAN27', '22JAN27']); assert.equal(x.expiries['8JAN27'].max_pain, s.expiries[1].max_pain);
    assert.ok(Math.abs(Object.values(x.expiries).reduce((t, e) => t + e.net_gex, 0) - s.net_gex) < 1);
  });

  test('ETF GEX: a bad chain is refused (the caller keeps the previous one)', () => {
    const now = AT + 3_600_000, ok = buildEtfChain('GLD', chainOf(DAYS), { index: 0.27, nowMs: now });
    assert.throws(() => buildEtfChain('GLD', chainOf(DAYS, (a) => a.filter((c) => c.call)), { nowMs: now }), /thin chain/);
    assert.throws(() => buildEtfChain('GLD', chainOf(DAYS), { index: 0.9, nowMs: now }), /ATM IV/);
    assert.throws(() => buildEtfChain('GLD', chainOf(DAYS, (a) => a.map((c, i) => (i % 4 ? { ...c, oi: 0 } : c))), { index: 0.27, prev: ok, nowMs: now }), /open interest/);
    assert.throws(() => buildEtfChain('GLD', { ...chainOf(DAYS), bars: [] }, { nowMs: now }), /thin chain/); // no way to price the trades
    assert.equal(chainRows([], { S: 1, at: 0 }).rows.length, 0); assert.equal(atm30({ [now + 2 * 86_400_000]: 0.5, [now + 28 * 86_400_000]: 0.25 }, now), 0.25);
  });

  test('page helpers: levels keep both sides, quick read, profile band', () => {
    const rows = [[90, -5], [95, -40], [98, 3], [102, 100], [105, 90], [110, 80], [115, 70]].map(([strike, gex]) => ({ strike, gex }));
    assert.deepEqual(MS.mainLevels(rows, 5, 2).map((l) => l.strike), [110, 105, 102, 95, 90]);
    assert.deepEqual(MS.mainLevels(rows, 2, 1).map((l) => [l.strike, l.side]), [[102, 'call'], [95, 'put']]);
    const r = MS.quickRead(rows, 100, 99); assert.equal(r.above, true); assert.equal(r.res.strike, 102); assert.equal(r.sup.strike, 95);
    assert.equal(MS.quickRead([], 100, null).above, null); assert.deepEqual(MS.profileBand(100, rows, 0.05).map((x) => x.strike), [95, 98, 102, 105]);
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
