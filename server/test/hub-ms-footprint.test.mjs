// Market Structure footprint module (assets/js/pages/hub-ms-footprint.js): pure core + the data side of an instance.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { core: K, create } = createRequire(import.meta.url)('../../assets/js/pages/hub-ms-footprint.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} ≈ ${b}`), sum = (x) => x.reduce((p, q) => p + q, 0);

describe('rows', () => {
  test('aggregate: 5-min buckets → 15 min, rows aligned by price, u and first bucket kept', () => {
    const f = { u: 5000, tf: 300, step: 10, bars: [[900, 100, [1, 2], [3, 0]], [1200, 99, [5], [1]], [1800, 101, [7], [0]]] }, a = K.aggregate([f, null, { step: 0 }], 900);
    assert.equal(a.u, 5000); assert.equal(a.first, 900); assert.deepEqual([...a.bars.keys()], [900, 1800]);
    const b = a.bars.get(900); assert.equal(b.k0, 99); assert.deepEqual(b.b, [5, 1, 2]); assert.deepEqual(b.s, [1, 3, 0]);
  });
  test('files with different steps: coarsest step wins, totals stay exact', () => {
    const a = K.aggregate([{ u: 1, tf: 300, step: 20, bars: [[0, 5, [4, 8], [2, 0]]] }, { u: 2, tf: 300, step: 50, bars: [[300, 2, [10], [1]]] }], 900);
    assert.equal(a.step, 50); const b = a.bars.get(0); near(sum(b.b), 22); near(sum(b.s), 3); assert.equal(b.k0, 2); assert.equal(b.b.length, 1);
    const c = K.newAgg(0, 50); K.addRows(c, 2, [10], [0], 20); assert.deepEqual([c.k0, c.b], [0, [5, 5]]); // 40–60 is split over 0–50 and 50–100
  });
  test('addCell grows both ways and refuses a broken print', () => {
    const a = K.newAgg(0, 1); K.addCell(a, 10, 1, 0); K.addCell(a, 8, 0, 2); K.addCell(a, 11, 3, 0); assert.deepEqual([a.k0, a.b, a.s], [8, [0, 0, 1, 3], [2, 0, 0, 0]]);
    assert.equal(K.addCell(a, 1e9, 1, 1), false); assert.equal(a.b.length, 4);
  });
  test('row of a price on a decimal step', () => { assert.equal(K.rowOf(0.3, 0.1), 3); assert.equal(K.rowOf(61.54, 0.01), 6154); assert.equal(K.rowOf(61.549, 0.01), 6154); });
  test('mergeRows aligns to multiples of the merge, also below zero offsets', () => { const m = K.mergeRows({ k0: 13, b: [1, 2, 3], s: [1, 0, 1], step: 2 }, 5); assert.deepEqual([m.k0, m.b, m.s, m.step], [2, [3, 3], [1, 1], 10]); });
  test('mergeStep: tall enough rows, bounded row count, no flicker around the limit', () => {
    assert.equal(K.mergeStep(12, { minPx: 10 }), 1); assert.equal(K.mergeStep(3, { minPx: 10 }), 5); assert.equal(K.mergeStep(4, { minPx: 3, medRows: 100, maxRows: 28 }), 5);
    assert.equal(K.mergeStep(9.5, { minPx: 10, prev: 1 }), 1); assert.equal(K.mergeStep(8, { minPx: 10, prev: 1 }), 2); assert.equal(K.mergeStep(10.5, { minPx: 10, prev: 2 }), 2); assert.equal(K.mergeStep(12, { minPx: 10, prev: 2 }), 1); assert.equal(K.mergeStep(0, {}), 1);
  });
  test('POC and value area', () => {
    assert.equal(K.pocRow([1, 5, 2, 5, 1, 1]), 3); // tie → nearer the middle
    assert.deepEqual(K.valueArea([1, 2, 10, 4, 1], 2, 0.7), [2, 3]); assert.deepEqual(K.valueArea([1, 2, 10, 4, 1], 2, 0.5), [2, 2]); assert.deepEqual(K.valueArea([1, 2, 10, 4, 1], 2, 0.94), [1, 4]);
  });
  test('voidBands: only valleys between heavier nodes', () => { assert.deepEqual(K.voidBands([10, 1, 1, 9, 5, 1]), [[1, 2]]); assert.deepEqual(K.voidBands([1, 2, 3]), []); assert.deepEqual(K.voidBands([10, 2.9, 5]), []); });
  test('fmtQ fits half a cell', () => { [[0, '0'], [0.04, '.04'], [0.004, '0'], [1.26, '1.3'], [12.4, '12'], [999.6, '1.0k'], [1234, '1.2k'], [45678, '46k'], [999600, '1.0M'], [-2500, '-2.5k'], [3.2e9, '3.2B']].forEach(([v, s]) => assert.equal(K.fmtQ(v), s)); });
});

describe('imbalances and levels', () => {
  test('diagonal: buyers vs the row below, sellers vs the row above', () => {
    //                 row:       0   1   2
    assert.deepEqual([...K.imbalances([0, 30, 5], [10, 6, 5], 300)], [0, 1, 0]);
    assert.deepEqual([...K.imbalances([0, 30, 5], [10, 6, 5], 310)], [0, 0, 0]);
    assert.deepEqual([...K.imbalances([5, 5, 10], [5, 30, 0], 300)], [0, 2, 0]);
    assert.deepEqual([...K.imbalances([0, 30, 5], [10, 6, 5], 300, 31)], [0, 0, 0]); // minimum size
  });
  test('edges, tiny rows and rows heavy both ways are not imbalances', () => {
    assert.deepEqual([...K.imbalances([50, 1], [0, 50], 300)], [0, 0]); // no partner row below / above
    assert.equal(K.imbalances([0.1, 0.1, 100, 100], [0, 0, 100, 100], 300)[1], 0);
    assert.equal(K.imbalances([1, 50, 1], [1, 50, 1], 300)[1], 0);
  });
  test('stacks need consecutive rows of one side', () => { assert.deepEqual(K.stacks([1, 1, 1, 0, 2, 2, 1, 1], 3), [{ lo: 0, hi: 2, dir: 1 }]); assert.deepEqual(K.stacks([1, 1, 2, 2], 2), [{ lo: 0, hi: 1, dir: 1 }, { lo: 2, hi: 3, dir: -1 }]); });
  const bar = (low, high, close = high) => ({ low, high, close, open: low });
  test('zones end only when price trades through them', () => {
    const bars = [bar(10, 20), bar(12, 22), bar(11, 15), bar(9, 14), bar(8, 30)];
    assert.equal(K.zones(bars, [{ i: 0, lo: 11, hi: 13, dir: 1 }])[0].end, 3); // touching 11 is not through
    assert.equal(K.zones(bars, [{ i: 0, lo: 11, hi: 13, dir: 1 }], 3)[0].end, -1);
    assert.equal(K.zones(bars, [{ i: 1, lo: 23, hi: 25, dir: -1 }])[0].end, 4);
    assert.equal(K.zones([bar(10, 20, 10)], [{ i: 0, lo: 11, hi: 13, dir: 1 }]).length, 0); // lost at its own close
  });
  test('naked POCs end at the first touch', () => { const bars = [bar(10, 20), bar(16, 22), bar(15, 18), bar(17, 30)]; assert.deepEqual(K.nakedPocs(bars, [{ i: 0, p: 15 }, { i: 0, p: 12 }]).map((x) => x.end), [2, -1]); });
  test('unfinished auction', () => { assert.deepEqual(K.unfinished([5, 1, 1, 0], [5, 1, 1, 6]), { hi: false, lo: true }); assert.deepEqual(K.unfinished([5, 5], [5, 5]), { hi: false, lo: false }); });
  test('view: one bar with everything derived', () => {
    const v = K.view({ t: 1, step: 10, k0: 100, b: [0, 30, 5], s: [10, 6, 5], ver: 1 }, 1, { va: 0.6, ratio: 300, run: 1 });
    assert.deepEqual([v.buy, v.sell, v.delta, v.tot, v.poc], [35, 21, 14, 56, 1]); assert.deepEqual(v.stacks, [{ lo: 1, hi: 1, dir: 1 }]); assert.equal(K.rowMid(v, v.poc), 1015); near(v.vwap, 1015);
    assert.equal(K.view({ t: 1, step: 10, k0: 100, b: [0, 30, 5], s: [10, 6, 5], ver: 1 }, 1, { va: 0.6, ratio: 300, run: 1, minUsd: 40000 }).stacks.length, 0);
  });
});

describe('signals', () => {
  // quiet market: 25 bars, volume 100, delta ±4, range 100–110
  const quiet = (n = 25) => Array.from({ length: n }, (_, i) => ({ t: i * 60, open: 104, close: 106, high: 110, low: 100, buy: i % 2 ? 52 : 48, sell: i % 2 ? 48 : 52, b: [6, 19, 19, 6], s: [6, 19, 19, 6] }));
  const add = (seq, o) => { const p = seq[seq.length - 1], b = o.b || [6, 19, 19, 6], s = o.s || [6, 19, 19, 6]; seq.push(Object.assign({ t: p.t + 60, open: 104, close: 106, high: 110, low: 100, buy: sum(b), sell: sum(s), b, s }, o)); return seq; };
  const run = (seq, on) => K.signals(seq, on).map((x) => `${x.type}${x.dir > 0 ? '+' : '-'}@${x.i}`);
  test('a quiet market gives none, and no signal without enough history', () => { assert.deepEqual(run(quiet(60), { mismatch: true }), []); assert.deepEqual(run(add(quiet(5), { b: [10, 20, 20, 10], s: [90, 20, 20, 10], close: 108 })), []); });
  test('absorption: sellers hit a heavy low, the bar closes high', () => {
    const o = { b: [30, 20, 20, 10], s: [90, 20, 20, 10], open: 107, close: 108 };
    assert.deepEqual(run(add(quiet(), o), { trap: false }), ['absorb+@25']); assert.deepEqual(run(add(quiet(), { ...o, close: 102 })), []); assert.deepEqual(run(add(quiet(), { ...o, partial: true })), []); assert.deepEqual(run(add(quiet(), o), { absorb: false }), []);
    assert.deepEqual(run(add(quiet(), { b: [10, 20, 20, 90], s: [10, 20, 20, 30], open: 103, close: 102 })), ['absorb-@25']);
  });
  test('trapped: strong buying bar, next bar closes under its open', () => {
    const chase = { b: [20, 20, 20, 10], s: [10, 10, 10, 10], open: 101, close: 109 };
    assert.deepEqual(run(add(add(quiet(), chase), { close: 100.5 })), ['trap-@26']); assert.deepEqual(run(add(add(quiet(), chase), { close: 103 })), []);
  });
  test('divergence: new high while cumulative delta falls', () => {
    const s = quiet(); s[15].high = 112; for (let i = 20; i < 25; i++) { s[i].buy = 45; s[i].sell = 55; }
    assert.deepEqual(run(add(s, { high: 113, buy: 48, sell: 52 }), { exh: false }), ['div-@25']); assert.deepEqual(run(add(quiet(), { high: 113 }), { exh: false }), []);
  });
  test('candle against delta is off unless asked for', () => { const s = () => add(quiet(), { open: 101, close: 109, b: [6, 15, 15, 4], s: [6, 22, 22, 10] }); assert.deepEqual(run(s()), []); assert.deepEqual(run(s(), { mismatch: true }), ['mismatch-@25']); });
  test('exhaustion: new low, little trading at the tip, close off it', () => { assert.deepEqual(run(add(quiet(), { low: 98, close: 104, b: [2, 15, 15, 10], s: [3, 15, 15, 10] })), ['exh+@25']); assert.deepEqual(run(add(quiet(), { low: 98, close: 104, b: [20, 10, 10, 5], s: [20, 10, 10, 5] })), []); });
  test('the same signal is muted for 3 bars', () => { const s = quiet(), o = { b: [30, 20, 20, 10], s: [90, 20, 20, 10], close: 106 }; for (let i = 0; i < 5; i++) add(s, o); assert.deepEqual(run(s, { trap: false }), ['absorb+@25', 'absorb+@29']); });
  test('day delta restarts at 00:00 UTC', () => assert.deepEqual(K.dayCum([{ t: 86000, buy: 5, sell: 1 }, { t: 86399, buy: 1, sell: 0 }, { t: 86400, buy: 0, sell: 3 }]), [4, 5, -3]));
});

describe('instance data', () => {
  const NOW = Date.now(), today = Math.floor(NOW / 864e5) * 86400, slot = Math.floor(NOW / 3e5) * 300, key = new Date(NOW).toISOString().slice(0, 10);
  function make(files, tf = 300) {
    const st = {}, o = { tf, paths: [] }; o.f = create({ lang: 'vi', sym: 'BTC', crypto: true, tf: () => '', tfSec: () => o.tf, store: { get: (k, d) => (k in st ? st[k] : d), set: (k, v) => { st[k] = v; } }, srv: async (p) => { o.paths.push(p); return files[p.split('/').pop().replace('.json', '')] || null; }, colors: () => ({}), rgba: (h) => h, usd: String, fmtPx: String, bars: () => [], redraw() {}, alive: () => true, later: () => 1, every() {} }); o.st = st; return o;
  }
  const at = (o, t) => o.f.deltaBars().find((b) => b.time === t);
  test('live trades continue after u and are never counted twice', async () => {
    const files = {}, u = NOW - 1000, o = make(files), px = 1005; const old = { ts: u - 10, side: 'buy', px, sz: 1 }, fresh = { ts: u + 10, side: 'sell', px, sz: 2 }, bt = (t) => Math.floor(t.ts / 3e5) * 300;
    o.f.onTrade(old); o.f.onTrade(fresh); await o.f.load(); assert.deepEqual(o.f.summary(), { hasHistory: false, from: bt(old) }); near(sum(o.f.deltaBars().map((b) => b.buy)), 1005, 5);
    files[key] = { u, tf: 300, step: 10, bars: [[bt(old), 100, [7], [0]]] }; await o.f.load(); // the file already contains `old`
    near(sum(o.f.deltaBars().map((b) => b.buy)), 7 * 1005); near(sum(o.f.deltaBars().map((b) => b.sell)), 2 * 1005); assert.equal(o.f.summary().hasHistory, true);
    files[key] = { u: u + 500, tf: 300, step: 10, bars: [[bt(old), 100, [7], [2]]] }; await o.f.load(); near(sum(o.f.deltaBars().map((b) => b.sell)), 2 * 1005);
    o.f.onTrade({ ts: u + 100, side: 'buy', px, sz: 50 }); near(sum(o.f.deltaBars().map((b) => b.buy)), 7 * 1005); // late print, already in the file
  });
  test('1m reads the rolling file, other timeframes the day files', async () => {
    const m = { u: NOW - 5000, tf: 60, step: 10, bars: [[slot, 100, [1], [0]]] }, d = { u: NOW - 5000, tf: 300, step: 10, bars: [[today, 100, [3], [0]], [slot, 100, [4], [0]]] };
    const o = make({ m1: m, [key]: d }, 60); await o.f.load(); assert.deepEqual(o.paths, ['fp/btc/m1.json']); near(at(o, slot).buy, 1005); o.tf = 86400; await o.f.setTf(); near(at(o, today).buy, 7 * 1005); assert.equal(new Set(o.paths).size, 9); assert.ok(o.paths.includes(`fp/btc/${key}.json`));
  });
  test('settings: prefixed in the store, lenses are plain booleans, the page owns imbMin', () => {
    const o = make({}); assert.deepEqual([o.f.get('style'), o.f.get('imb'), o.f.get('ratio'), o.f.get('merge')], ['bidask', false, 300, 'auto']); assert.equal(o.f.footerHeight(), 48);
    o.f.set('imb', true); o.f.set('fp2_tpct', true); o.f.set('imbMin', 5e5); assert.deepEqual([o.st.fp2_imb, o.st.fp2_tpct, 'fp2_imbMin' in o.st, o.f.get('imbMin')], [true, true, false, 5e5]); assert.equal(o.f.footerHeight(), 64);
  });
});
