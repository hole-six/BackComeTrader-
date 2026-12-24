// Market Structure resting-order heatmap (assets/js/pages/hub-ms-heat.js): pure maths + loading rules, offline.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { core: C, create, DEFAULTS } = createRequire(import.meta.url)('../../assets/js/pages/hub-ms-heat.js');
const kit = createRequire(import.meta.url)('../../assets/js/pages/hub-ms-kit.js');
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) <= e, `${a} ≈ ${b}`);
const sum = (a) => a.reduce((x, y) => x + y, 0);
const T0 = Date.UTC(2026, 11, 20) / 1000;

describe('days', () => {
  test('UTC days of the range, oldest first', () => assert.deepEqual(C.dayList(T0 + 3600, T0 + 90000, T0 + 5 * 86400), ['2026-12-20', '2026-12-21']));
  test('at most 7 days back and never the future', () => {
    const d = C.dayList(0, Infinity, T0 + 100); assert.equal(d.length, 8); assert.equal(d[0], '2026-12-13'); assert.equal(d[7], '2026-12-20');
    assert.deepEqual(C.dayList(T0 - 30 * 86400, T0 - 20 * 86400, T0), []);
  });
});

describe('columns', () => {
  test('perp + spot on different ranges are added; one missing side is allowed', () => {
    const c = [T0, 101, [10, [1, 2]], [11, [5, 7]]];
    const b = C.readCol(c, 10, 10, 'both'); assert.equal(b.k0, 10); assert.deepEqual([...b.v], [1, 7, 7]);
    assert.deepEqual([...C.readCol(c, 10, 10, 'spot').v], [5, 7]);
    assert.equal(C.readCol([T0, 101, [10, [1]], null], 10, 10, 'spot'), null);
    assert.deepEqual([...C.readCol([T0, 101, [10, [1]], null], 10, 10, 'both').v], [1]);
  });
  test('rebin keeps the total size', () => {
    const up = C.rebin(3, [4, 6, 8], 10, 25); assert.equal(up.k0, 1); near(sum([...up.v]), 18); near(up.v[0], 10); near(up.v[1], 8);
    const down = C.rebin(2, [10], 10, 5); assert.deepEqual([down.k0, ...down.v], [4, 5, 5]);
  });
  test('files with another step, wrong rows and duplicates', () => {
    const cols = C.columns([{ step: 10, cols: [[T0 + 300, 100, [9, [2, 2]], null], null, [T0, 0, [1, [1]], null]] }, { step: 5, cols: [[T0, 100, [18, [1, 1]], null], [T0 + 300, 100, [18, [3, 3]], null]] }, null], 'perp', 10);
    assert.deepEqual(cols.map((c) => c.t), [T0, T0 + 300]); assert.deepEqual([...cols[1].v], [6]);
  });
});

describe('aggregate', () => {
  const col = (i, mid, k0, v) => ({ t: T0 + i * 300, mid, k0, v: Float32Array.from(v) });
  test('average over the bar, with the ask part kept when mid moves', () => {
    const m = C.aggregate([col(0, 100, 9, [3, 3]), col(1, 120, 10, [6, 9]), col(2, 120, 10, [0, 0]), col(3, 100, 9, [1])], 900, 10);
    assert.deepEqual([...m.keys()], [T0, T0 + 900]); const b = m.get(T0);
    assert.equal(b.n, 3); assert.equal(b.k0, 9); near(b.v[0], 1); near(b.v[1], 3); near(b.v[2], 3); near(b.ask[1], 1); near(b.ask[2], 0); near(b.mid, 340 / 3);
  });
  test('1m bars repeat the 5-minute column; no data stays empty', () => {
    const m = C.aggregate([col(0, 100, 9, [3, 4]), col(4, 100, 9, [1, 1])], 60, 10);
    assert.equal(m.size, 10); assert.equal(m.get(T0 + 240), m.get(T0)); assert.equal(m.get(T0 + 300), undefined);
    assert.equal(C.askPart(m.get(T0), 0, 10), 0); assert.equal(C.askPart(m.get(T0), 1, 10), 4);
  });
});

describe('scale', () => {
  test('percentiles in auto, maximum otherwise', () => {
    const s = Array.from({ length: 101 }, (_, i) => i);
    assert.deepEqual(C.scaleOf(s, 500, 60, 99, 'auto', kit.quantile), { lo: 60, hi: 99 });
    assert.deepEqual(C.scaleOf(s, 500, 60, 99, 'vmax', kit.quantile), { lo: 60, hi: 500 });
    const flat = C.scaleOf([5, 5, 5], 5, 60, 99, 'auto', kit.quantile); assert.ok(flat.hi > flat.lo); assert.deepEqual(C.scaleOf([], 0, 60, 99, 'auto', kit.quantile), { lo: 0, hi: 0 });
  });
  test('curves run 0..1 and rise; below the cut-off is hidden', () => {
    for (const k of ['sqrt', 'linear', 'log']) { let p = -1; for (let v = 10; v <= 100; v += 10) { const t = C.norm(v, 10, 100, k); assert.ok(t >= p && t >= 0 && t <= 1); p = t; } assert.equal(p, 1); assert.equal(C.norm(9, 10, 100, k), -1); assert.equal(C.norm(0, 0, 100, k), -1); }
    near(C.norm(25, 0, 100, 'sqrt'), 0.5); near(C.norm(25, 0, 100, 'linear'), 0.25); near(C.norm(10, 1, 100, 'log'), 0.5);
  });
  test('rows are merged until they are tall enough', () => { assert.equal(C.rowFactor(4, 3), 1); assert.equal(C.rowFactor(1, 3), 3); assert.equal(C.rowFactor(0.4, 3), 10); assert.equal(C.rowFactor(0.02, 3), 200); });
  test('distance weights lift thin far rows only', () => {
    const v = Array.from({ length: 200 }, (_, i) => (Math.abs(i - 99.5) < 40 ? 100 : 10)), w = C.distWeights(C.distProfile([{ mid: 100, k0: 0, v }], 1));
    near(w[5], 1); near(w[80], 10 > 8 ? 8 : 10); assert.ok(w.every((x) => x >= 1 && x <= 8));
  });
  test('light pages: the biggest size is dark, on dark pages it is bright', () => {
    const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    for (const p of ['ember', 'viridis', 'deep', 'ocean', 'gold', 'ink']) { assert.ok(lum(C.shade(kit.ramp, p, 1, true)) < 110, p); assert.ok(lum(C.shade(kit.ramp, p, 1, false)) > 180, p); }
  });
});

describe('walls', () => {
  const mk = (n, at, gap) => Array.from({ length: n }, (_, i) => { const v = new Float32Array(40).fill(10); at(i).forEach(([k, s]) => { v[k] = s; }); return { t: T0 + i * 300 + (gap && i >= gap ? 3000 : 0), mid: 20, k0: 0, v }; });
  test('needs height and three columns in a row, may drift by one row', () => {
    const m = C.walls(mk(6, (i) => [[8, i < 2 ? 90 : 10], [30 + (i > 2 ? 1 : 0), 80], [15, 20]]));
    assert.equal(sum(m.map((x) => x[8])), 0); assert.equal(m[0][30], 1); assert.equal(m[5][31], 1); assert.equal(sum(m.map((x) => sum([...x]))), 6);
  });
  test('a hole in the recording breaks the run', () => assert.equal(sum(C.walls(mk(4, () => [[30, 80]], 2)).map((x) => x[30])), 0));
  test('follows the price row when the column starts elsewhere', () => {
    const c = mk(3, () => [[30, 80]]); c[1] = { ...c[1], k0: 5, v: c[1].v.slice(5) }; assert.deepEqual(C.walls(c).map((x, i) => x[i === 1 ? 25 : 30]), [1, 1, 1]);
  });
  test('largest live size per side', () => {
    assert.deepEqual(C.topLevels({ mid: 100, k0: 8, v: [5, 9, 7, 30] }, 10), { bid: { k: 9, v: 9 }, ask: { k: 11, v: 30 } }); assert.deepEqual(C.topLevels(null, 10), { bid: null, ask: null });
  });
});

describe('instance', () => {
  const now = Math.floor(Date.now() / 1000), today = new Date(now * 1000).toISOString().slice(0, 10), t5 = Math.floor(now / 300) * 300 - 300;
  const mkEnv = (files, o = {}) => {
    const st = new Map(Object.entries(o.store || {})), log = [];
    return { log, st, lang: 'en', sym: o.sym || 'BTC', crypto: o.crypto !== false, tfSec: () => o.tf || 900, alive: () => true, redraw() {}, later() {}, store: { get: (k, d) => (st.has(k) ? st.get(k) : d), set: (k, v) => st.set(k, v) }, srv: async (p) => { log.push(p); return files[p] || null; } };
  };
  test('loads the needed days and the live book, reports the start', async () => {
    const files = { [`depth/btc/${today}.json`]: { u: now * 1000, step: 10, venues: { perp: ['Binance'], spot: [] }, cols: [[t5, 100, [9, [1, 2]], null]] }, 'depth/btc/live.json': { u: now * 1000, step: 10, venues: { perp: ['Binance'] }, col: [now, 100, [9, [1, 2]], null] } };
    const env = mkEnv(files), h = create(env); await h.load();
    assert.ok(env.log.includes(`depth/btc/${today}.json`) && env.log.includes('depth/btc/live.json')); const s = h.status(); assert.equal(s.from, t5 * 1000); assert.equal(s.live, true); h.destroy();
  });
  test('no files: empty, no error', async () => { const h = create(mkEnv({}, { sym: 'GLD', crypto: false })); await h.load(); assert.deepEqual(h.status(), { from: null, live: false, more: false }); });
  test('settings: defaults, stored values are checked, both key forms work', () => {
    const env = mkEnv({}, { store: { heat_low: 400, heat_pal: 'nope', heat_view: 'walls' } }), h = create(env);
    assert.equal(h.get('low'), 90); assert.equal(h.get('heat_pal'), DEFAULTS.pal); assert.equal(h.get('view'), 'walls'); h.set('heat_smooth', true); assert.equal(env.st.get('heat_smooth'), true); h.set('low', 20); assert.equal(env.st.get('heat_low'), 20);
  });
});
