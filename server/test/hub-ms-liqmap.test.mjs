// Market Structure liquidation map (assets/js/pages/hub-ms-liqmap.js): the pure maths in `core` and the instance with a fake env.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadCore } from '../lib/hub-runtime.mjs';

const mod = loadCore('hub-ms-liqmap.js'), C = mod.core;
const NOW = 1_800_000_000_000, near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≈ ${b}`);
// price 1000, step 10; longs below, shorts above
const file = (o) => ({
  u: NOW - 60e3, sym: 'BTC', px: 1000, step: 10, band: 0.4, hl: { u: NOW - 60e3, wallets: 5, positions: 9, long_usd: 0, short_usd: 0, oi_usd: 1, cover: 0.1 }, gmx: { u: NOW - 60e3, positions: 2, long_usd: 0, short_usd: 0 },
  bins: [[99, 1, 0, 0, 0, 100, 0, 1, 0], [95, 1, 10, 20, 30, 40, 50, 4, 2], [90, 1, 200, 0, 0, 0, 0, 1, 0], [100, -1, 0, 0, 0, 60, 0, 1, 0], [105, -1, 0, 80, 0, 0, 20, 2, 1]], ...o,
});
const ALL = { hl: true, gmx: true }, base = (f = file(), w = ALL) => C.buckets(f, w);

describe('liquidation map: file', () => {
  test('sources: fresh, old and missing files', () => {
    assert.deepEqual([C.sources(file(), NOW).state, C.sources(file(), NOW).hl, C.sources(file(), NOW).gmx], ['ok', true, true]);
    assert.equal(C.sources(null, NOW).state, 'none'); assert.equal(C.sources({ u: NOW }, NOW).state, 'none');
    assert.equal(C.sources(file({ u: NOW - 31 * 60e3 }), NOW).state, 'old');
    const s = C.sources(file({ gmx: { u: NOW - 60 * 60e3, positions: 1 } }), NOW); assert.deepEqual([s.state, s.hl, s.gmx], ['ok', true, false]);
    assert.equal(C.sources(file({ gmx: null }), NOW).gmx, false);
  });
  test('buckets: sources are separable, bad rows are skipped', () => {
    const b = base().find((r) => r.k === 95); assert.equal(b.long, 150); assert.deepEqual(b.L, [10, 20, 30, 40, 50]); assert.deepEqual(b.nL, [4, 2]);
    assert.equal(base(file(), { hl: true, gmx: false }).find((r) => r.k === 95).long, 100);
    assert.deepEqual(base(file(), { hl: false, gmx: true }).map((r) => r.k), [95, 105]);
    assert.deepEqual(C.buckets(file({ bins: [null, ['x', 1, 5], [1, 0, 5], [2, 1, NaN], [3, 1, -4], [4, 1, 7, 0, 0, 0, 0, 1, 0]] }), ALL).map((r) => r.k), [4]);
  });
  test('group keeps totals and aligns to multiples', () => {
    const g = C.group(base(), 10, 10); assert.deepEqual(g.map((r) => [r.k, r.lo, r.hi, r.long, r.short]), [[9, 900, 1000, 450, 0], [10, 1000, 1100, 0, 160]]);
    assert.deepEqual(g[0].nL, [6, 2]);
  });
  test('standing drops levels the price already crossed', () => {
    assert.deepEqual(C.standing(base(), 955).map((r) => [r.k, r.long, r.short]), [[90, 200, 0], [95, 150, 0], [100, 0, 60], [105, 0, 100]]);
    assert.deepEqual(C.standing(base(), 1010).map((r) => r.k), [90, 95, 99, 105]);
  });
  test('windowed keeps buckets that touch the range', () => assert.deepEqual(C.windowed(base(), 955, 1005).map((r) => r.k), [95, 99, 100]));
});

describe('liquidation map: sums', () => {
  test('swept amounts, pro rata inside a bucket', () => {
    const b = base(); near(C.swept(b, 1000, -1), 100); near(C.swept(b, 1000, -4.5), 175); near(C.swept(b, 1000, -5), 250); near(C.swept(b, 1000, -40), 450);
    near(C.swept(b, 1000, 1), 60); near(C.swept(b, 1000, 6), 160); near(C.swept(b, 1000, 0), 0);
  });
  test('the bucket holding the price counts in full on its own side', () => {
    const b = [{ ...base()[0], k: 100, lo: 1000, hi: 1010, long: 30, short: 50 }]; near(C.between(b, 1004, 1000), 30); near(C.between(b, 1004, 1010), 50); near(C.between(b, 1004, 1007), 25);
  });
  test('cumulative curves agree with between()', () => {
    const b = base(), c = C.cumulative(b, 1000); assert.deepEqual(c.long[0], [1000, 0]); assert.deepEqual(c.long.at(-1), [900, 450]); assert.deepEqual(c.short.at(-1), [1060, 160]);
    c.long.forEach(([p, v]) => near(C.between(b, 1000, p), v)); c.short.forEach(([p, v]) => near(C.between(b, 1000, p), v));
    for (let i = 1; i < c.long.length; i++) assert.ok(c.long[i][0] < c.long[i - 1][0] && c.long[i][1] >= c.long[i - 1][1]);
    assert.deepEqual(C.cumulative([], 1000), { long: [[1000, 0]], short: [[1000, 0]] });
  });
  test('stack: by leverage and by side', () => {
    const b = base().find((r) => r.k === 95); assert.deepEqual(C.stack(b, 'lev'), [[0, 0, 10], [1, 10, 30], [2, 30, 60], [3, 60, 100], [4, 100, 150]]); assert.deepEqual(C.stack(b, 'side'), [['long', 0, 150]]);
    assert.deepEqual(C.stack({ ...b, short: 5 }, 'side'), [['long', 0, 150], ['short', 150, 155]]);
  });
});

describe('liquidation map: clusters and estimate', () => {
  const rows = (m, key = 'long') => Object.entries(m).map(([k, v]) => ({ k: +k, lo: k * 10, hi: (+k + 1) * 10, L: [0, 0, 0, 0, 0], S: [0, 0, 0, 0, 0], nL: [1, 0], nS: [0, 0], long: 0, short: 0, [key]: v }));
  test('neighbouring buckets merge; a merged zone can beat the tallest single bucket', () => {
    const cl = C.clusters(rows({ 80: 100, 90: 60, 91: 80, 92: 70, 93: 5 }), 1000, 1);
    assert.deepEqual([cl[0].lo, cl[0].hi, cl[0].usd, cl[0].n], [900, 930, 210, 3]); near(cl[0].price, (60 * 905 + 80 * 915 + 70 * 925) / 210); near(cl[0].dist, (cl[0].price / 1000 - 1) * 100);
    assert.deepEqual([cl[1].lo, cl[1].hi, cl[1].usd], [800, 810, 100]); assert.deepEqual([cl[2].lo, cl[2].hi], [930, 940]);
  });
  test('a peak with weak neighbours beats a wider run of middling buckets', () => {
    const cl = C.clusters(rows({ 80: 18, 81: 53, 82: 17, 83: 20, 84: 20, 85: 20, 86: 20 }), 1000, 1); assert.equal(cl[0].usd, 90); assert.ok(cl[0].lo <= 810 && cl[0].hi >= 820);
  });
  test('zones have a fixed maximum width and never overlap', () => { const m = {}; for (let k = 50; k < 90; k++) m[k] = 10; const cl = C.clusters(rows(m), 1000, 1, { n: 99 }); cl.forEach((c) => assert.ok(c.hi - c.lo <= 30)); near(cl.reduce((a, c) => a + c.usd, 0), 400); });
  test('sides are separate', () => { assert.equal(C.clusters(rows({ 90: 5 }), 1000, -1).length, 0); assert.equal(C.clusters(rows({ 110: 5 }, 'short'), 1000, -1)[0].side, -1); });
  test('estimate: totals are kept, evenly spaced points give an even field', () => {
    const pts = []; for (let i = 0; i < 200; i++) pts.push([900 + i * 0.4, 10, 1]); const e = C.estBuckets(pts.concat([[1100, 7, -1], [0, 5, 1], [950, NaN, 1]]), 1000);
    near(e.step, 2.5); near(e.rows.reduce((a, r) => a + r.long, 0), 2000, 1e-3); near(e.rows.reduce((a, r) => a + r.short, 0), 7);
    const mid = e.rows.filter((r) => r.lo > 905 && r.hi < 970).map((r) => r.long); assert.ok(Math.max(...mid) / Math.min(...mid) < 1.2);
    assert.deepEqual(C.estBuckets(null, 1000).rows, []); assert.deepEqual(C.estBuckets(pts, 0).rows, []);
  });
  test('scales', () => {
    assert.equal(C.niceGroup(1), 1); assert.equal(C.niceGroup(2.2), 4); assert.equal(C.niceGroup(9), 10); assert.equal(C.niceGroup(41), 50); assert.equal(C.niceStep(0.0021), 0.0025); assert.equal(C.niceTop(41e6, 5), 5e7);
    assert.equal(C.strength(2, 100, 3, 70), 0); assert.equal(C.strength(70, 100, 3, 70), 1); near(C.strength(35, 100, 3, 70), 0.5); assert.equal(C.strength(5, 0, 0, 70), 0);
    assert.equal(C.pctText(-6.04), '−6.0%'); assert.equal(C.pctText(2, 0), '+2%'); assert.equal(C.pctText(-0.01), '0.0%');
  });
});

describe('liquidation map: instance', () => {
  function setup(srv, liqModel = () => [[950, 5e6, 1], [1050, 4e6, -1]]) {
    const kv = {}, text = [], rects = []; let redraws = 0;
    const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? (s) => ({ width: s.length * 6 }) : k === 'fillText' ? (s) => text.push(s) : k === 'fillRect' ? (...a) => rects.push(a) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
    const colors = { bg: '#0b0b0c', panel: '#141416', text: '#8e8e93', ink: '#f7f6f2', grid: '#26262b', liqLong: '#ff6fb5', liqShort: '#3fd5e6' };
    const env = { lang: 'en', sym: 'BTC', store: { get: (k, d) => (k in kv ? kv[k] : d), set: (k, v) => { kv[k] = v; } }, srv, colors: () => colors, rgba: (h, a) => `${h}/${a}`, usd: (v) => '$' + Math.round(v), fmtPx: (p) => p.toFixed(0), bars: () => [{ time: 1, close: 1000 }], redraw: () => redraws++, alive: () => true, liqModel };
    const v = { W: 1000, H: 400, X: () => 0, Y: (p) => 400 - (p - 800), P: (y) => 800 + (400 - y), c: colors, cross: null };
    return { m: mod.create(env), kv, text, rects, ctx, v, redraws: () => redraws };
  }
  test('real file: bars inside 18% of the width, clusters labelled, estimate not called', async () => {
    let est = 0; const s = setup(async () => file({ u: Date.now(), hl: { ...file().hl, u: Date.now() }, gmx: null }), () => { est++; return null; });
    await s.m.load(); assert.equal(s.redraws(), 1); s.m.draw(s.ctx, s.v);
    assert.equal(est, 0); assert.ok(s.text.some((t) => /^L \$\d+ · 905 \(−9\.5%\)$/.test(t)), s.text.join('|')); assert.ok(s.text.some((t) => t.startsWith('Liquidations: real positions · 10% OI')));
    s.rects.filter((r) => r[0] + r[2] === 1000 && r[1] !== s.v.H - 16).forEach((r) => assert.ok(r[2] <= 180)); // H - 16 = the caption plate
  });
  test('no file: falls back to the estimate and says so; off draws nothing', async () => {
    const s = setup(async () => null); s.m.draw(s.ctx, s.v); assert.equal(s.text.length, 0, 'waits for the file first');
    await s.m.load(); s.m.draw(s.ctx, s.v); assert.ok(s.text.includes('Liquidations: estimate from OI (no real positions yet)')); assert.ok(s.text.some((t) => t.startsWith('≈ L $')));
    s.text.length = 0; s.m.set('src', 'off'); assert.equal(s.kv.lmap_src, 'off'); s.m.draw(s.ctx, s.v); assert.equal(s.text.length, 0);
  });
  test('an old file is never drawn as real', async () => { const s = setup(async () => file({ u: Date.now() - 45 * 60e3 }), () => null); await s.m.load(); s.m.draw(s.ctx, s.v); assert.equal(s.text.length + s.rects.length, 0); });
  test('hover reads the bar under the pointer', async () => {
    const s = setup(async () => file({ u: Date.now(), hl: { ...file().hl, u: Date.now() }, gmx: null })); await s.m.load(); s.m.draw(s.ctx, s.v);
    const h = s.m.hover({ ...s.v, cross: { x: 990, y: 245, price: 955 } }); assert.deepEqual([h.lo, h.hi, h.long, h.n, h.cum, h.down], [950, 960, 100, 4, 200, true]); assert.equal(s.m.hover({ ...s.v, cross: { x: 300, y: 245, price: 955 } }), null);
    assert.equal(s.m.get('zones'), false); s.m.destroy();
  });
});
