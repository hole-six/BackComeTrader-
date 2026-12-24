// Liquidation map job (server/integrations/hub-liqmap.mjs). No network: fake fetch, WebSocket and clock.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HubData } from '../lib/hub-runtime.mjs';
import {
  binStep, binRows, totals, coverOf, inBand, mayPublish, readPositions, applyRead, refreshEvery, score, pickDue, Wallets, LeaderboardScanner,
  readLeaderboard, gmxLiqPx, gmxRows, scan, newState, isQuiet, jobs, HL, GMX, LEADERBOARD, STALE_MS, REBUILD_MS, MIN_COVER, RATE,
} from '../integrations/hub-liqmap.mjs';

const MIN = 60_000, H = 60 * MIN, T0 = Date.parse('2026-12-24T10:05:00Z');
const addr = (n) => '0x' + n.toString(16).padStart(40, '0');
const pos = (coin, szi, liq, lev, px) => ({ position: { coin, szi: String(szi), entryPx: String(px), liquidationPx: liq == null ? null : String(liq), leverage: { type: 'cross', value: lev }, positionValue: String(Math.abs(szi) * px) } });

describe('bins', () => {
  test('step: nice number near 0.2 %, kept inside a decade', () => {
    assert.deepEqual([48_531, 1568.8, 60.5, 27_922].map((p) => binStep(p)), [100, 2, 0.1, 50]);
    assert.equal(binStep(99_000, { px: 48_000, step: 100 }), 100);
    assert.equal(binStep(101_000, { px: 99_000, step: 100 }), 200);
    assert.equal(binStep(9.99), 0.02);
  });
  test('sides, leverage columns, band, inconsistent prices', () => {
    const rows = binRows(100, 1, [
      [2, 90.5, 5], [1, 90.1, 6], [1, 90.9, 10], [3, 90, 20], [1, 90.2, 40],
      [-1, 110, 25], [-2, 110.99, 3],
      [1, 105, 5], [-1, 95, 5],            // long above / short below the price
      [1, 59, 5], [-1, 141, 5], [1, 0, 5], // out of the band, no liquidation price
    ], [[4, 90.4], [-1, 110.5], [1, 0]]);
    assert.deepEqual(rows, [[90, 1, 200, 200, 300, 100, 400, 5, 1], [110, -1, 200, 0, 0, 100, 100, 2, 1]]);
  });
  test('a fractional step does not shift a price that sits on a bucket edge', () => {
    assert.equal(binRows(65, 0.1, [[1, 60.3, 5]])[0][0], 603);
  });
  test('both sides may share the bucket that contains the price', () => {
    assert.deepEqual(binRows(100.5, 1, [[1, 100.1, 50], [-1, 100.9, 50]]).map((r) => r.slice(0, 2)), [[100, 1], [100, -1]]);
    assert.equal(inBand(1, 100, 100), false);
  });
  test('coverage: both sides against twice the one-sided open interest', () => {
    const t = totals([[2, 0, 1], [-1, 50, 1]], 100);
    assert.deepEqual(t, { positions: 2, long_usd: 200, short_usd: 100 });
    assert.equal(coverOf(t, 300), 0.5);
    assert.equal(coverOf(t, 0), 0);
  });
  test('publish rule: thin → never; the very first file needs 10 % or 10 min; after a restart wait for comparable coverage or 45 min', () => {
    const prev = { hl: { cover: 0.3 } };
    assert.equal(mayPublish(MIN_COVER - 0.001, null, 1e9), false);
    assert.deepEqual([[0.05, 0], [0.05, 10 * MIN], [0.1, 0]].map(([c, t]) => mayPublish(c, null, t)), [false, true, true]);
    assert.equal(mayPublish(0.2, prev, MIN), false);
    assert.equal(mayPublish(0.24, prev, MIN), true);
    assert.equal(mayPublish(0.1, prev, REBUILD_MS), true);
  });
});

describe('wallet scheduling', () => {
  const W = (o) => ({ a: addr(1), dex: '', base: 0, seen: 0, seenAt: 0, at: 0, n: 0, retry: 0, usd: 0, near: false, pos: null, ...o });
  test('positions of our markets only', () => {
    const j = { assetPositions: [pos('BTC', -2, 120, 20, 100), pos('DOGE', 5, 1, 3, 1), pos('xyz:GOLD', 1, null, 5, 3640)] };
    assert.deepEqual(readPositions(j), [['BTC', -2, 120, 20, 200], ['GLD', 1, 0, 5, 3640]]);
    assert.throws(() => readPositions({}), /bad shape/);
  });
  test('holders come back by size and by distance to liquidation, always before they go stale', () => {
    const w = W(); applyRead(w, [['BTC', 1, 98, 20, 100]], T0);
    assert.equal(w.near, true); assert.equal(refreshEvery(w), 10 * MIN);
    applyRead(w, [['BTC', 1, 50, 20, 100]], T0);
    assert.equal(w.near, false); assert.ok(refreshEvery(w) < STALE_MS);
    assert.ok(refreshEvery(W({ usd: 6e6 })) < refreshEvery(W({ usd: 2e6 })) && refreshEvery(W({ usd: 2e6 })) < refreshEvery(W({ usd: 2e5 })));
    assert.equal(score(w, T0 + 69 * MIN), 0); assert.equal(score(w, T0 + 70 * MIN), 100);
  });
  test('empty wallets are read rarely, sooner when they trade', () => {
    const w = W({ base: 1e6 }); applyRead(w, [], T0);
    assert.equal(score(w, T0 + 3 * H), 0); assert.ok(score(w, T0 + 4 * H) > 0);
    applyRead(w, [], T0); assert.equal(score(w, T0 + 7 * H), 0);
    w.seen = 5000; w.seenAt = T0 + MIN;
    assert.equal(score(w, T0 + 10 * MIN), 0); assert.equal(score(w, T0 + 20 * MIN), 1e6);
  });
  test('due list: most notional first, limited, failed wallets wait', () => {
    const l = [W({ a: 'new', base: 1000 }), W({ a: 'big', base: 9e6 }), W({ a: 'held', at: T0 - 80 * MIN, usd: 3e5, pos: [] }), W({ a: 'fresh', at: T0, usd: 1e9, pos: [] }), W({ a: 'err', base: 1e9, retry: T0 + 1 })];
    assert.deepEqual(pickDue(l, T0, 9).map((w) => w.a), ['big', 'held', 'new']);
    assert.deepEqual(pickDue(l, T0, 1).map((w) => w.a), ['big']);
  });
  test('trades and leaderboard fill the list; stale positions leave the map; quiet strangers are forgotten', async () => {
    const w = new Wallets();
    w.trade({ coin: 'xyz:GOLD', px: '3640', sz: '2', users: [addr(0xAB).toUpperCase().replace('0X', '0x'), addr(2)] }, T0);
    w.trade({ coin: 'DOGE', px: '1', sz: '2', users: [addr(3), addr(4)] }, T0);
    assert.equal(w.size, 2); assert.equal(w.dex.xyz.get(addr(0xab)).seen, 7280);
    await w.leaderboard([[addr(5), 1e6, true], [addr(6), 1e6, false], [addr(7), 2e4, true]], T0);
    assert.equal(w.dex[''].size, 3); assert.deepEqual([...w.dex.xyz.keys()], [addr(0xab), addr(2), addr(5)]);
    assert.ok(w.dex[''].get(addr(5)).base > w.dex[''].get(addr(6)).base);
    applyRead(w.dex.xyz.get(addr(2)), [['GLD', 1, 3000, 5, 3640]], T0);
    applyRead(w.dex.xyz.get(addr(0xab)), [], T0);
    const c = await w.collect(T0 + STALE_MS);
    assert.deepEqual(c.by.GLD, [[1, 3000, 5]]); assert.deepEqual(c.read.xyz, { n: 2, u: T0 });
    assert.equal((await w.collect(T0 + STALE_MS + 1)).by.GLD.length, 0);
    await w.prune(T0 + 2 * H); assert.deepEqual([...w.dex.xyz.keys()], [addr(2), addr(5)]);
    await w.prune(T0 + 7 * H); assert.deepEqual([...w.dex.xyz.keys()], [addr(5)]);
  });
});

const lbRow = (i, v, pnl = '5.5', vlm = '10.0') => ({ ethAddress: addr(i), accountValue: String(v), windowPerformances: [['day', { pnl, roi: '0.1', vlm: '0.0' }], ['week', { pnl: '-1.0', roi: '0.0', vlm }], ['month', { pnl: '1', roi: '0', vlm: '99.0' }]], prize: 0, displayName: i % 2 ? 'a "b" {c' : null });
describe('leaderboard scanner', () => {
  const doc = { leaderboardRows: [lbRow(1, '52886022.99'), lbRow(2, '9999.9'), lbRow(3, '50000.0', '0.0'), lbRow(4, '70000.5', '-3.1', '0.0'), lbRow(5, '10000')] };
  const want = [[addr(1), 52886022.99, true], [addr(4), 70000.5, false], [addr(5), 10000, true]];
  for (const [name, text] of [['indented', JSON.stringify(doc, null, 2)], ['compact', JSON.stringify(doc)]]) {
    test(`same rows wherever a chunk ends (${name})`, () => {
      for (const size of [1, 2, 7, 13, 64, 501, 1e6]) {
        const got = [], s = new LeaderboardScanner((...r) => got.push(r));
        for (let i = 0; i < text.length; i += size) s.push(text.slice(i, i + size));
        assert.equal(s.end(), 5, `chunk ${size}`); assert.deepEqual(got, want, `chunk ${size}`);
      }
      for (let cut = 0; cut <= text.length; cut++) {   // one split at every position of the document
        const got = [], s = new LeaderboardScanner((...r) => got.push(r));
        s.push(text.slice(0, cut)); s.push(text.slice(cut)); s.end();
        assert.deepEqual(got, want, `cut ${cut}`);
      }
    });
  }
  test('the buffer holds one row, not the document; a body without rows is refused', () => {
    const s = new LeaderboardScanner(() => {}), text = JSON.stringify(Array.from({ length: 3000 }, (_, i) => lbRow(i, 5)));
    let max = 0;
    for (let i = 0; i < text.length; i += 4096) { s.push(text.slice(i, i + 4096)); max = Math.max(max, s.buf.length); }
    assert.equal(s.end(), 3000); assert.ok(max < 1000, `buffer ${max}`);
    s.push('"ethAddress"'); assert.throws(() => s.push('x'.repeat(200_001)), /bad shape/);
  });
  test('readLeaderboard streams the body and lets the event loop run in between', async () => {
    const bytes = Buffer.from(JSON.stringify({ leaderboardRows: Array.from({ length: 2000 }, (_, i) => lbRow(i + 1, 20_000 + i)) }));
    let left = 0, turns = 0;
    const body = new ReadableStream({ pull(c) { if (left >= bytes.length) return c.close(); c.enqueue(new Uint8Array(bytes.subarray(left, left += 9973))); } });
    const iv = setInterval(() => turns++, 0);
    const rows = await readLeaderboard({ fetch: async () => new Response(body) });
    clearInterval(iv);
    assert.equal(rows.length, 2000); assert.deepEqual(rows[1999], [addr(2000), 21_999, true]); assert.ok(turns > 0);
    await assert.rejects(readLeaderboard({ fetch: async () => new Response('{"leaderboardRows":[]}') }), /only 0 rows/);
    await assert.rejects(readLeaderboard({ fetch: async () => new Response('x', { status: 503 }) }), /HTTP 503/);
  });
});

describe('GMX estimate', () => {
  // equity at the estimated price = the requirement
  const left = (o, p) => (o.sameToken ? o.coll * p : o.collUsd) + (o.long ? 1 : -1) * (o.tokens * p - o.usd) - o.usd * 0.0006 - Math.max(1, o.usd * o.mcf);
  test('stable and index-token collateral, long and short', () => {
    for (const o of [
      { long: true, usd: 50_000, tokens: 1, collUsd: 5000, coll: 5000, mcf: 0.005 }, { long: false, usd: 50_000, tokens: 1, collUsd: 5000, coll: 5000, mcf: 0.005 },
      { long: true, usd: 50_000, tokens: 1, coll: 0.1, sameToken: true, mcf: 0.005 }, { long: false, usd: 50_000, tokens: 1, coll: 0.1, sameToken: true, mcf: 0.005 },
    ]) { const p = gmxLiqPx(o); assert.ok(Math.abs(left(o, p)) < 1e-6, JSON.stringify(o)); assert.ok(o.long ? p < 50_000 : p > 50_000); }
    assert.ok(Math.abs(gmxLiqPx({ long: true, usd: 50_000, tokens: 1, collUsd: 5000 }) - 45_280) < 1e-6);
    assert.equal(gmxLiqPx({ long: false, usd: 50_000, tokens: 1, coll: 1.2, sameToken: true }), 0);   // fully covered short
    assert.equal(gmxLiqPx({ long: true, usd: 1000, tokens: 1, collUsd: 1200 }), 0);                   // more collateral than size
  });
  test('GraphQL rows: decimals, foreign collateral at today\'s price, unknown collateral has no liquidation price', () => {
    const mk = { '0xm1': { sym: 'BTC', dec: 8, mcf: 0.005 } }, e30 = '0'.repeat(30);
    const p = { market: '0xM1', isLong: true, sizeInUsd: '50000' + e30, sizeInTokens: '100000000' };
    const r = gmxRows([
      { ...p, collateralToken: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', collateralAmount: '5000000000' },
      { ...p, collateralToken: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1', collateralAmount: '2500000000000000000' },
      { ...p, isLong: false, collateralToken: '0x0000000000000000000000000000000000000001', collateralAmount: '1' },
      { ...p, market: '0xother' },
    ], mk, { BTC: 50_000, ETH: 2000, SOL: 60 });
    assert.equal(r.BTC.length, 3); assert.ok(Math.abs(r.BTC[0][1] - 45_280) < 1e-6 && Math.abs(r.BTC[1][1] - 45_280) < 1e-6);
    assert.deepEqual(r.BTC[2], [-1, 0]);
  });
});

/** Fake exchange + clock. holders: {address: [assetPositions]} on the main dex. */
function world({ now = T0, holders = {}, fail = () => 0, gmxPos = [], lb = [] } = {}) {
  const w = { t: now, reads: [], other: 0 };
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
  w.fetch = async (url, opt = {}) => {
    if (url === LEADERBOARD) return lb.length ? json({ leaderboardRows: lb }) : json({}, 500);
    const b = JSON.parse(opt.body);
    if (url === GMX) return json({ data: /marketInfos/.test(b.query) ? { marketInfos: [{ marketTokenAddress: '0xM1', indexTokenAddress: '0x47904963fc8b2340414262125aF798B9655E58Cd', minCollateralFactorForLiquidation: '5' + '0'.repeat(27) }] } : { positions: gmxPos } });
    assert.equal(url, HL);
    const code = fail(b, w); if (code) { w.reads.push(w.t); return json({}, code); }
    if (b.type === 'metaAndAssetCtxs') { w.other++; return json(b.dex ? [{ universe: [{ name: 'xyz:GOLD' }] }, [{ markPx: '3640', openInterest: '100' }]] : [{ universe: [{ name: 'BTC' }, { name: 'ETH' }] }, [{ markPx: '50000', openInterest: '10' }, { markPx: '2000', openInterest: '1000000' }]]); }
    w.reads.push(w.t);
    return json({ assetPositions: b.dex ? [] : holders[b.user] || [] });
  };
  w.now = () => w.t;
  w.sleep = async (ms) => { w.t += Math.max(1, ms); await new Promise((r) => setImmediate(r)); };
  return w;
}
const ctxOf = (w) => new HubData({ root: tmpdir(), fetchImpl: w.fetch, now: w.now, log: {} }).ctx('t');

describe('scan pace', () => {
  const fill = (rt, n) => { for (let i = 1; i <= n; i++) rt.wallets.at(addr(i), '').base = i; };
  test('even pace at the weight budget, no two calls closer than the gap', async () => {
    const w = world(), rt = newState({ sleep: w.sleep, WebSocketImpl: null }); fill(rt, 1000);
    const st = await scan(ctxOf(w), rt, T0 + MIN);
    assert.ok(st.ok <= RATE / 2 + 1 && st.ok >= RATE / 2 * 0.9, `${st.ok} reads`);
    for (let i = 1; i < w.reads.length; i++) assert.ok(w.reads[i] - w.reads[i - 1] >= 200, `gap ${w.reads[i] - w.reads[i - 1]}`);
  });
  test('silent while hub_signals uses the limit', async () => {
    const q = Date.parse('2026-12-24T10:15:00Z');
    assert.deepEqual([q + 5000, q + 10_000, q + 139_000, q + 140_000].map(isQuiet), [false, true, true, false]);
    const w = world({ now: q }), rt = newState({ sleep: w.sleep, WebSocketImpl: null }); fill(rt, 1000);
    await scan(ctxOf(w), rt, q + 3 * MIN);
    assert.ok(w.reads.length > 100 && w.reads.every((t) => !isQuiet(t)));
  });
  test('429: pause, doubled when it happens again; the wallet stays due', async () => {
    let n = 0;
    const w = world({ fail: () => (n++ < 2 ? 429 : 0) }), rt = newState({ sleep: w.sleep, WebSocketImpl: null }); fill(rt, 50);
    const st = await scan(ctxOf(w), rt, T0 + 2 * MIN);
    assert.equal(st.limited, 2);
    assert.ok(w.reads[1] - w.reads[0] >= 15_000 && w.reads[2] - w.reads[1] >= 30_000);
    assert.equal(rt.wallets.at(addr(50), '').n, 1);
  });
  test('API down: the scan ends early', async () => {
    const w = world({ fail: () => 500 }), rt = newState({ sleep: w.sleep, WebSocketImpl: null }); fill(rt, 1000);
    const st = await scan(ctxOf(w), rt, T0 + 2 * MIN);
    assert.ok(st.err >= 25 && st.err < 40 && !st.ok);
  });
});

describe('job', () => {
  const holders = { [addr(1)]: [pos('BTC', 2, 45_050, 10, 50_000), pos('ETH', 1, 1900, 5, 2000)], [addr(2)]: [pos('BTC', -1, 60_000, 25, 50_000)] };
  class WS {
    constructor() { setImmediate(() => { this.onopen(); this.onmessage({ data: JSON.stringify({ channel: 'trades', data: [{ coin: 'BTC', px: '50000', sz: '1', users: [addr(1), addr(2)] }] }) }); }); }
    send(s) { WS.sent.push(JSON.parse(s)); }
    close() { WS.closed++; }
  }
  WS.sent = []; WS.closed = 0;
  const e30 = '0'.repeat(30);
  const gmxPos = [{ market: '0xM1', isLong: true, sizeInUsd: '50000' + e30, sizeInTokens: '100000000', collateralToken: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', collateralAmount: '5000000000' }];
  const hub = (dir, w, opt = {}) => new HubData({ root: dir, fetchImpl: w.fetch, now: w.now, log: {}, jobs: jobs({ sleep: w.sleep, WebSocketImpl: WS, runMs: 20_000, ...opt }) });
  const file = (dir, s) => JSON.parse(readFileSync(join(dir, 'hub/liqmap', s + '.json'), 'utf8'));

  test('trades → wallets → positions → file; thin symbols have no file; no address is written; restart and outage keep the file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bct-liqmap-'));
    try {
      const w = world({ holders, gmxPos });
      const r = await hub(dir, w).runJob('hub_liqmap');
      assert.equal(r.ok, true, r.error);
      const f = file(dir, 'btc');
      assert.deepEqual({ ...f, u: 0, hl: { ...f.hl, u: 0 }, gmx: { ...f.gmx, u: 0 } }, {
        u: 0, sym: 'BTC', px: 50_000, step: 100, band: 0.4,
        hl: { u: 0, wallets: 2, positions: 2, long_usd: 100_000, short_usd: 50_000, oi_usd: 500_000, cover: 0.15 },
        gmx: { u: 0, positions: 1, long_usd: 50_000, short_usd: 0 },
        bins: [[450, 1, 0, 100_000, 0, 0, 0, 1, 0], [452, 1, 0, 0, 0, 0, 50_000, 0, 1], [600, -1, 0, 0, 0, 50_000, 0, 1, 0]],
      });
      assert.equal(existsSync(join(dir, 'hub/liqmap/eth.json')), false);
      assert.deepEqual(readdirSync(join(dir, 'hub/liqmap')), ['btc.json']);
      assert.ok(!/0x[0-9a-f]{8}/i.test(JSON.stringify(f)));
      assert.equal(WS.sent.length, 9); assert.ok(WS.closed >= 1);

      // new process that has found only the small holder so far
      const half = world({ now: w.t + MIN, holders: { [addr(2)]: holders[addr(2)] } }), h2 = hub(dir, half);
      assert.match((await h2.runJob('hub_liqmap')).info, /BTC:5\.0%\/1 kept/);
      assert.equal(file(dir, 'btc').u, f.u);
      half.t += REBUILD_MS;
      await h2.runJob('hub_liqmap');
      assert.equal(file(dir, 'btc').hl.cover, 0.05);

      // exchange down
      const u = file(dir, 'btc').u, down = await hub(dir, world({ now: half.t, fail: () => 500 })).runJob('hub_liqmap');
      assert.equal(down.ok, false); assert.match(down.error, /no wallet read/); assert.equal(file(dir, 'btc').u, u);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  test('works without WebSocket and without GMX, from the leaderboard alone', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bct-liqmap-'));
    try {
      const w = world({ holders, lb: Array.from({ length: 1200 }, (_, i) => lbRow(i + 1, i < 2 ? 1e6 : 100)) }), f0 = w.fetch;
      w.fetch = (u, o) => (u === GMX ? Promise.resolve(new Response('{"errors":[{"message":"nope"}]}')) : f0(u, o));
      const r = await hub(dir, w, { WebSocketImpl: null }).runJob('hub_liqmap');
      assert.equal(r.ok, true, r.error); assert.match(r.info, /gmx: nope/);
      const f = file(dir, 'btc'); assert.equal(f.gmx, null); assert.equal(f.hl.positions, 2);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
