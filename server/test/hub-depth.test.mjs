// Order-book depth history (server/integrations/hub-depth.mjs): stitching, binning, 5-minute averages, files. No network.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HubData } from '../lib/hub-runtime.mjs';
import { exactBook as exactText, hlBook, addBook, pack, addVenue, newSnap, loadDay, jobs, SYMS, RANGE } from '../integrations/hub-depth.mjs';

const silent = { info() {}, warn() {}, error() {} };
const exactBook = (bids, asks, ct) => exactText(JSON.stringify({ lastUpdateId: 1, bids, asks }), ct);
/** Venue books of one symbol through addVenue, in order. */
const combine = (sym, books) => { const c = newSnap(); for (const [k, b] of Object.entries(books)) addVenue(c, sym, k, b); return c.mid ? c : null; };
const total = (m) => [...m.values()].reduce((a, b) => a + b, 0);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${msg || ''} ${a} vs ${b}`);

/** The l2Book answer of Hyperliquid for full books: bids rounded down, asks up to nSigFigs, best 20 levels. */
function hlAgg(bids, asks, sig) {
  const side = (rows, up) => {
    const m = new Map();
    for (const [p, s] of rows) {
      const T = 10 ** (Math.floor(Math.log10(p) + 1e-12) - sig + 1), q = p / T, k = +((up ? Math.ceil(q - 1e-9) : Math.floor(q + 1e-9)) * T).toPrecision(8);
      m.set(k, (m.get(k) || 0) + s);
    }
    return [...m].sort((a, b) => (up ? a[0] - b[0] : b[0] - a[0])).slice(0, 20).map(([p, s]) => ({ px: String(p), sz: String(s), n: 1 }));
  };
  return [side(bids, false), side(asks, true)];
}
const ladder = (mid, stepPx, n, size) => {
  const b = [], a = [];
  for (let i = 1; i <= n; i++) { b.push([+(mid - i * stepPx).toFixed(4), size(i)]); a.push([+(mid + i * stepPx).toFixed(4), size(i)]); }
  return [b, a];
};

describe('books', () => {
  test('exact book: contract size, usd, reach; crossed and empty books are refused', () => {
    const b = exactBook([['99', '10'], ['98', '5'], ['50', '9']], [['101', '10'], ['102', '1']], 0.1);
    assert.equal(b.mid, 100);
    assert.deepEqual(b.bids, [[99, 99, 99], [98, 98, 49]]);   // 50 is outside the range kept
    near(b.cov, 0.02, 1e-9);
    // OKX envelope with asks first, Coinbase / Binance numbers and spaces
    const o = exactText('{"code":"0","data":[{"asks":[["101","10","0","3"]],"bids":[["99","10","0","1"],["98.5","5","0","1"]],"ts":"1"}]}', 0.1);
    assert.deepEqual([o.bids, o.asks], [[[99, 99, 99], [98.5, 98.5, 49.25]], [[101, 101, 101]]]);
    assert.deepEqual(exactText('{"bids": [[99, 1, 2], [98, 1e0, 1]], "asks": [[101, 1, 1]], "time": "x"}').bids, [[99, 99, 99], [98, 98, 98]]);
    assert.equal(exactText('{"code":"50011","data":[]}'), null);
    assert.equal(exactBook([['101', '1']], [['100', '1']]), null);
    assert.equal(exactBook([], [['100', '1']]), null);
    assert.equal(exactBook(undefined, undefined), null);
  });

  test('Hyperliquid: overlapping resolutions are not counted twice and agree with the full book', () => {
    for (const mid of [48550.5, 100_010.5, 3641.25]) {
      const u = mid > 10_000 ? 1 : 0.1;
      const [b, a] = ladder(mid, u, Math.ceil(mid * 0.09 / u), (i) => 1 + (i % 7) / 7);
      const st = hlBook([5, 4, 3, 2].map((sig) => ({ sig, levels: hlAgg(b, a, sig) })));
      const step = mid > 10_000 ? 100 : 5;
      const got = addBook(new Map(), st, mid, step), want = addBook(new Map(), exactBook(b, a), mid, step);
      near(total(got), total(want), 0.005, `total at ${mid}`);
      for (const [k, v] of want) if ((k + 1) * step < mid * 1.058 && k * step > mid * 0.942) near(got.get(k) || 0, v, 0.12, `bucket ${k * step}`);
    }
  });

  test('Hyperliquid: a coarse level that is partly covered only adds its remainder, spread over the hidden part', () => {
    // fine book reaches 98 on the bid side; the coarse level [90, 100) holds 10, of which 4 are already seen
    const fine = { sig: 3, levels: [[{ px: '99', sz: '1' }, { px: '98', sz: '3' }], [{ px: '101', sz: '1' }]] };
    const coarse = { sig: 1, levels: [[{ px: '90', sz: '10' }], [{ px: '200', sz: '1' }]] };
    const b = hlBook([fine, coarse]);
    assert.equal(b.bids.length, 3);
    const [lo, hi, usd] = b.bids[2];
    near(lo, 90, 1e-9); near(hi, 98, 1e-9); near(usd, 6 * 94, 1e-9);
    // fully seen by the finer book: nothing is added
    assert.equal(hlBook([fine, { sig: 3, levels: fine.levels }]).bids.length, 2);
    assert.equal(hlBook([]), null);
  });

  test('wide pieces are spread by overlap, points go to one bucket, nothing outside ±6 %', () => {
    const m = addBook(new Map(), { bids: [[96, 98, 200], [95, 95, 7], [90, 90, 1e6]], asks: [[101, 102, 50], [104, 104, 9]] }, 100, 1);
    assert.deepEqual([...m].sort((a, b) => a[0] - b[0]).map(([k, v]) => [k, Math.round(v * 1e6) / 1e6]), [[95, 7], [96, 100], [97, 100], [101, 50], [104, 9]]);
  });

  test('decimal steps: a price on a bucket edge belongs to the bucket that starts there', () => {
    for (let i = 400; i < 450; i++) {
      const p = +(i * 0.1).toFixed(1), m = addBook(new Map(), { bids: [[p, p, 1]], asks: [] }, p + 0.05, 0.1);
      assert.deepEqual([...m.keys()], [i]);
    }
  });

  test('pack: thousand USD, trimmed', () => {
    assert.deepEqual(pack(new Map([[5, 100], [6, 1500], [8, 2600], [9, 499]])), [6, [2, 0, 3]]);
    assert.equal(pack(new Map([[1, 10]])), null);
  });
});

describe('combine', () => {
  const bk = (mid, usd = 1e6) => ({ mid, cov: 0.1, bids: [[mid * 0.99, mid * 0.99, usd]], asks: [[mid * 1.01, mid * 1.01, usd]] });
  test('bids of a venue that trades higher stay below the reference mid', () => {
    const hi = { mid: 48_650, cov: 0.1, bids: [[48_640, 48_640, 1e6]], asks: [[48_660, 48_660, 1e6]] };
    const c = combine('BTC', { hl: bk(48_550), bns: hi });
    assert.equal(c.mid, 48_550);
    assert.deepEqual([...c.venues.get('bns').keys()].sort(), [485, 486]);
  });
  test('ETF quotes are converted with the ratio of mids and need the Hyperliquid mid', () => {
    const c = combine('SPY', { hl: bk(7390), bnf: bk(737) });
    assert.equal(c.mid, 7390);
    assert.deepEqual([...c.venues.get('bnf')], [...c.venues.get('hl')]);
    assert.equal(combine('SPY', { bnf: bk(737) }), null);
    assert.equal(combine('GLD', { bnf: bk(3640) }).mid, 3640);
    assert.equal(combine('GLD', {}), null);
  });
  test('a same-scale venue far from the reference is left out', () => {
    assert.deepEqual([...combine('GLD', { hl: bk(3640), bnf: bk(364) }).venues.keys()], ['hl']);
  });
});

describe('job', () => {
  const T0 = Date.parse('2026-12-24T10:00:08Z'), D = 'hub/depth/btc/2026-12-24.json';
  const MID = { BTC: 48_550, ETH: 1568, SOL: 60.5, SPY: 7390, QQQ: 27_920, GLD: 3640, SLV: 42.5, USO: 80.6 };
  const MIDV = { ...MID, SPY: 737, QQQ: 680 };
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
  /** One wall 1 % below and above; size in USD; fail: Set of venue keys that answer 500 (or {venue: status}). */
  function setup() {
    const dir = mkdtempSync(join(tmpdir(), 'bct-depth-')), env = { now: T0, usd: 1e6, fail: {}, calls: [], open: 0, maxOpen: 0 };
    const rows = (mid, ct = 1) => [[-0.0001, 0], [-0.01, 1]].map(([d, w]) => [String(mid * (1 + d)), String((w * env.usd + 1) / (mid * (1 + d)) / ct), '1']);
    const book = (mid, ct) => ({ bids: rows(mid, ct), asks: rows(mid, ct).map(([p, s]) => [String(2 * mid - p), s, '1']) });
    const fetchImpl = async (url, opt = {}) => {
      const body = opt.body ? JSON.parse(opt.body) : null;
      const v = body ? 'hl' : /fapi/.test(url) ? 'bnf' : /okx/.test(url) ? 'okx' : /coinbase/.test(url) ? 'cb' : 'bns';
      env.calls.push(v); env.maxOpen = Math.max(env.maxOpen, ++env.open);
      await new Promise((r) => setImmediate(r)); env.open--;
      if (env.fail[v]) return json({}, env.fail[v]);
      const sym = Object.keys(SYMS).find((s) => (body ? SYMS[s].hl === body.coin : url.includes(SYMS[s][v])));
      const b = book(body ? MID[sym] : MIDV[sym], v === 'okx' ? SYMS[sym].ct : 1);
      if (v === 'okx') return json({ code: '0', data: [b] });
      if (v === 'hl') return json({ levels: hlAgg(b.bids.map((x) => x.map(Number)), b.asks.map((x) => x.map(Number)), body.nSigFigs) });
      return json(b);
    };
    const mk = () => new HubData({ root: join(dir, 'data'), fetchImpl, now: () => env.now, log: silent, jobs: jobs() });
    return { env, mk, dir, h: mk(), done: () => rmSync(dir, { recursive: true, force: true }) };
  }
  const W = 1010;   // thousand USD a side and venue: 1M of bids, the same size 2 % higher on the ask side
  const sum = (b) => b[1].reduce((x, y) => x + y, 0);

  test('files, venues, sides and summary', async () => {
    const { h, done } = setup();
    try {
      const r = await h.runJob('hub_depth');
      assert.ok(r.ok, r.error);
      assert.match(r.info, /BTC 3p\+2s .*USO 2p/);
      const live = await h.store.read('hub/depth/btc/live.json'), day = await h.store.read(D);
      assert.equal(live.tf, 60); assert.equal(live.step, 100); assert.equal(live.u, T0);
      assert.equal(live.col[0], Date.parse('2026-12-24T10:00:00Z') / 1000);
      assert.equal(day.tf, 300); assert.equal(day.cols.length, 1);
      const [t, mid, perp, spot] = day.cols[0];
      assert.equal(t % 300, 0); near(mid, 48_550, 0.001);
      near(sum(perp), 6 * W, 0.01); near(sum(spot), 4 * W, 0.01);
      assert.equal(perp[0], 480); assert.equal(perp[0] + perp[1].length - 1, 490);
      assert.deepEqual(live.venues.perp.map((s) => s.replace(/ ±.*/, '')), ['Hyperliquid', 'Binance', 'OKX']);
      assert.match(live.venues.spot[1], /^Coinbase ±1%$/);
      const spy = await h.store.read('hub/depth/spy/live.json');
      assert.equal(spy.col[3], null); assert.deepEqual(spy.venues.spot, []); near(spy.col[1], 7390, 0.001);
      near(sum(spy.col[2]), 4 * W, 0.02);
      const k = [spy.col[2][0], spy.col[2][0] + spy.col[2][1].length];
      assert.ok(k[0] * 10 > 7390 * (1 - RANGE) && k[1] * 10 < 7390 * (1 + RANGE));
    } finally { done(); }
  });

  test('5-minute average is over the minutes with data; failed minutes and symbols write nothing', async () => {
    const { env, h, done } = setup();
    try {
      await h.runJob('hub_depth');
      env.now += 60_000; env.usd = 3e6; await h.runJob('hub_depth');
      env.now += 60_000; env.fail = { bns: 500, cb: 500 }; env.usd = 5e6; await h.runJob('hub_depth');
      let day = await h.store.read(D);
      assert.equal(day.cols.length, 1);
      near(sum(day.cols[0][2]), 6 * 3 * W, 0.01); near(sum(day.cols[0][3]), 4 * 2 * W, 0.01);
      assert.equal((await h.store.read('hub/depth/btc/live.json')).col[3], null);
      env.now += 60_000; env.fail = { bns: 500, cb: 500, hl: 500, bnf: 500, okx: 500 };
      const r = await h.runJob('hub_depth');
      assert.equal(r.ok, false); assert.match(r.error, /no book/);
      assert.deepEqual(await h.store.read(D), day);
      env.fail = {}; env.now += 120_000; await h.runJob('hub_depth');
      day = await h.store.read(D);
      assert.equal(day.cols.length, 2); assert.equal(day.cols[1][0] - day.cols[0][0], 300);
    } finally { done(); }
  });

  test('one venue missing for a minute does not lower the average', async () => {
    const { env, h, done } = setup();
    try {
      await h.runJob('hub_depth');
      env.now += 60_000; env.fail = { okx: 500 }; await h.runJob('hub_depth');
      near(sum((await h.store.read(D)).cols[0][2]), 6 * W, 0.01);
    } finally { done(); }
  });

  test('restart continues the day; a new UTC day starts a new file; old files are pruned', async () => {
    const { env, mk, h, done } = setup();
    try {
      await h.store.write('hub/depth/btc/2026-12-01.json', {}); await h.store.write('hub/depth/btc/2026-12-11.json', {});
      await h.runJob('hub_depth');
      assert.deepEqual((await h.store.list('hub/depth/btc')).sort(), ['2026-12-11.json', '2026-12-24.json', 'live.json']);
      env.now += 60_000; env.fail = { bns: 500, cb: 500 };
      const h2 = mk(); await h2.runJob('hub_depth');
      let day = await h2.store.read(D);
      assert.equal(day.cols.length, 1); assert.ok(day.cols[0][3], 'spot of the stored column is kept');
      assert.equal(day.venues.spot.length, 2);
      env.now += 300_000; await h2.runJob('hub_depth');
      assert.equal((await h2.store.read(D)).cols.length, 2);
      env.now = Date.parse('2026-12-25T00:00:08Z'); await h2.runJob('hub_depth');
      day = await h2.store.read('hub/depth/btc/2026-12-25.json');
      assert.equal(day.cols.length, 1); assert.equal(day.cols[0][0], Date.parse('2026-12-25T00:00:00Z') / 1000);
      assert.equal((await h2.store.read(D)).cols.length, 2);
    } finally { done(); }
  });

  test('429 pauses only that venue, for five minutes, without retries', async () => {
    const { env, h, done } = setup();
    try {
      env.fail = { bnf: 429 }; await h.runJob('hub_depth');
      assert.equal(env.calls.filter((v) => v === 'bnf').length, 1);
      env.fail = {}; env.now += 60_000; const r = await h.runJob('hub_depth');
      assert.match(r.info, /bnf paused/); assert.match(r.info, /BTC 2p\+2s/);
      assert.equal(env.calls.filter((v) => v === 'bnf').length, 1);
      env.now += 240_000; await h.runJob('hub_depth');
      assert.equal(env.calls.filter((v) => v === 'bnf').length, 9);
    } finally { done(); }
  });

  test('a dead venue is given up after two failures; requests never overlap', async () => {
    const { env, h, done } = setup();
    try {
      env.fail = { bnf: 500 }; const r = await h.runJob('hub_depth');
      assert.ok(r.ok); assert.equal(env.calls.filter((v) => v === 'bnf').length, 2);
      assert.match(r.info, /BTC 2p\+2s .*USO 1p/); assert.equal(env.maxOpen, 1);
    } finally { done(); }
  });

  test('all venues of an ETF symbol down: no file', async () => {
    const { env, h, done } = setup();
    try {
      env.fail = { hl: 500 }; const r = await h.runJob('hub_depth');
      assert.ok(r.ok); assert.match(r.info, /SPY –/);
      assert.equal(existsSync(h.store.path('hub/depth/spy/live.json')), false);
      assert.ok(await h.store.read('hub/depth/gld/live.json'));   // same scale: Binance alone is enough
    } finally { done(); }
  });

  test('a stored file with another step is not continued', () => {
    const f = { tf: 300, step: 50, venues: {}, cols: [[Date.parse('2026-12-24T10:00:00Z') / 1000, 1, null, null]] };
    assert.equal(loadDay(f, '2026-12-24', 100).cols.length, 0);
    assert.equal(loadDay({ ...f, step: 100 }, '2026-12-24', 100).cols.length, 1);
    assert.equal(loadDay({ ...f, step: 100 }, '2026-12-23', 100).cols.length, 0);
    assert.equal(jobs()[0].key, 'hub_depth'); assert.equal(jobs()[0].timeoutMs, 45_000);
  });
});
