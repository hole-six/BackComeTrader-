// Market Structure Big Tape window (assets/js/pages/hub-ms-tape.js): the pure core, loaded in Node like the other hub cores.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { TAPE, Collector } from '../integrations/hub-collector.mjs';

const { core: C } = createRequire(import.meta.url)('../../assets/js/pages/hub-ms-tape.js');
const tr = (ts, usd, o = {}) => ({ ts, venue: 'binance_perp', side: 'buy', px: 100, sz: usd / 100, usd, ...o });
const ix = (rows, sym = 'BTC') => C.index(rows, sym);
const N = (t, sym = 'BTC') => C.norm(t, sym);
const at = (...a) => new Date(...a).getTime(); // local time

describe('ladder', () => {
  test('history floors are the ones the collector keeps', () => { for (const s of C.SYMS) assert.equal(C.FLOOR[s], TAPE.big[s], s); assert.equal(C.SYMS.length, Object.keys(TAPE.big).length); });
  test('1-2-5 from $10k to $50M plus the market floor', () => {
    assert.deepEqual(C.ladder('ETH'), [1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6, 2e6, 5e6, 1e7, 2e7, 5e7]);
    assert.ok(C.ladder('BTC').includes(250000)); assert.ok(C.ladder('all').includes(250000));
    for (const m of ['all', ...C.SYMS]) { const l = C.ladder(m); assert.equal(l[C.ladderIndex(l, C.floorOf(m))], C.floorOf(m)); }
  });
  test('nearest step, clamped at both ends', () => { const l = C.ladder('SOL'); assert.equal(l[C.ladderIndex(l, 3e6)], 2e6); assert.equal(l[C.ladderIndex(l, 1)], 1e4); assert.equal(l[C.ladderIndex(l, 1e12)], 5e7); });
  test('says which markets only keep the last 2 hours at this minimum', () => {
    assert.deepEqual(C.shortKept('BTC', 250000), []); assert.deepEqual(C.shortKept('BTC', 200000), [['BTC', 250000]]);
    assert.deepEqual(C.shortKept('all', 100000), [['BTC', 250000]]); assert.deepEqual(C.shortKept('all', 250000), []); assert.equal(C.shortKept('all', 10000).length, 8);
  });
});

describe('merge', () => {
  test('bad rows are dropped, history is sorted', () => {
    const r = ix([tr(3, 2e4), null, tr(1, 2e4), tr(2, 2e4, { side: 'x' }), tr(2, 2e4, { px: 0 }), tr(0, 2e4)]).rows; assert.deepEqual(r.map((x) => x.ts), [1, 3]);
  });
  test('the same trade from the file and the live stream is listed once (raw live numbers, both venue spellings)', () => {
    const col = new Collector(['BTC']); const px = 97123.45678, sz = 1.23456789;
    col.ingest('binance', { data: { e: 'aggTrade', s: 'BTCUSDT', p: px, q: sz, T: 1000, m: false } });
    const live = [N({ ts: 1000, venue: 'binance_perp', side: 'buy', px, sz, usd: px * sz }), N(tr(1500, 5e5, { venue: 'binance_spot' }))];
    const out = C.merge(ix(col.tape.BTC), live); assert.deepEqual(out.map((r) => r.ts), [1000, 1500]);
    assert.equal(C.merge(ix([tr(1, 2e4, { venue: 'binance' })]), [N(tr(1, 2e4))]).length, 1);
  });
  test('equal fills of one millisecond inside the file all stay', () => { assert.equal(C.merge(ix([tr(1, 2e4), tr(1, 2e4)]), [N(tr(1, 2e4)), N(tr(1, 2e4))]).length, 2); });
  test('live rows land in time order, also older ones', () => { assert.deepEqual(C.merge(ix([tr(10, 2e4), tr(30, 2e4)]), [N(tr(40, 2e4)), N(tr(20, 2e4)), N(tr(5, 2e4))]).map((r) => r.ts), [5, 10, 20, 30, 40]); });
  test('a Hyperliquid replay is ignored, equal fills at the newest time are not', () => {
    const live = [], hl = (ts, usd = 2e4) => N(tr(ts, usd, { venue: 'hl' }));
    assert.ok(C.pushLive(live, hl(1))); assert.ok(C.pushLive(live, hl(2))); assert.ok(C.pushLive(live, hl(2)));
    assert.equal(C.pushLive(live, hl(1)), false); assert.ok(C.pushLive(live, hl(1, 3e4))); assert.equal(live.length, 4);
  });
  test('over the cap the small old rows go first', () => {
    const live = []; for (let i = 0; i < 200; i++) live.push(N(tr(i + 1, i % 20 ? 2e4 : 5e5)));
    const out = C.trimLive(live, 250000, 100); assert.equal(out.length, 70); assert.equal(out.filter((r) => r.usd === 5e5).length, 10);
    assert.ok(out.every((r, i) => !i || r.ts >= out[i - 1].ts)); assert.equal(out.at(-1).ts, 200); assert.equal(C.trimLive(live, 250000, 200), live);
  });
});

describe('filter and summary', () => {
  const rows = ix([tr(1, 2e4), tr(2, 6e5, { side: 'sell', venue: 'okx' }), tr(3, 9e5, { venue: 'coinbase' }), tr(4, 3e5, { side: 'sell', venue: 'binance_spot' })]).rows;
  test('minimum, side, type, time range (end excluded)', () => {
    const f = (o) => C.filter(rows, o).map((r) => r.ts);
    assert.deepEqual(f({}), [1, 2, 3, 4]); assert.deepEqual(f({ min: 3e5 }), [2, 3, 4]); assert.deepEqual(f({ side: 'sell' }), [2, 4]);
    assert.deepEqual(f({ type: 'spot' }), [3, 4]); assert.deepEqual(f({ type: 'perp' }), [1, 2]); assert.deepEqual(f({ from: 2, to: 4 }), [2, 3]); assert.deepEqual(f({ min: 3e5, side: 'buy', type: 'perp' }), []);
  });
  test('totals, share and the largest trade', () => {
    const s = C.summary(rows); assert.equal(s.n, 4); assert.equal(s.buy, 920000); assert.equal(s.sell, 900000); assert.equal(s.net, 20000); assert.equal(s.top.ts, 3); assert.ok(Math.abs(s.share - 92 / 182) < 1e-9);
    assert.deepEqual(C.summary([]), { n: 0, buy: 0, sell: 0, net: 0, share: null, top: null });
  });
});

describe('days (local time)', () => {
  const now = at(2026, 11, 24, 10, 0);
  test('earlier days that have rows, newest first, without today', () => {
    const rows = ix([at(2026, 11, 20, 23, 59, 59), at(2026, 11, 22, 0, 0), at(2026, 11, 22, 12, 0), at(2026, 11, 23, 23, 0), at(2026, 11, 24, 0, 0), now].map((t) => tr(t, 2e4))).rows;
    assert.deepEqual(C.dayList(rows, now), ['2026-12-23', '2026-12-22', '2026-12-20']); assert.deepEqual(C.dayList([], now), []); assert.deepEqual(C.dayList(rows.slice(-2), now), []);
  });
  test('ranges', () => {
    assert.deepEqual(C.dayRange('2026-12-31', now), [at(2026, 11, 31), at(2027, 0, 1)]); assert.deepEqual(C.dayRange('today', now), [at(2026, 11, 24), Infinity]); assert.deepEqual(C.dayRange('all', now), [0, Infinity]);
  });
});

describe('formats and list updates', () => {
  test('amounts, prices, sizes, time', () => {
    assert.deepEqual([1e4, 25e4, 1e6, 5e7].map(C.amount), ['$10k', '$250k', '$1M', '$50M']);
    assert.deepEqual([97123.45, 3640.5, 737.2, 62.3456].map(C.price), ['97,123.5', '3,640.50', '737.20', '62.346']);
    assert.deepEqual([12345.6, 123.45, 1.234, 0.12345].map(C.size), ['12,346', '123.5', '1.23', '0.1235']);
    const t = at(2026, 11, 3, 4, 5, 6); assert.deepEqual(C.when(t, t + 1), ['03/12', '04:05', ':06']); assert.equal(C.when(t, t)[0], '');
  });
  test('tint grows with the multiple of the minimum', () => { assert.deepEqual([1, 2, 5, 10, 20, 500].map((x) => C.tint(x * 1e4, 1e4)), [0, 1, 2, 3, 4, 4]); });
  test('prepended: new rows on top, or a full redraw', () => {
    const v = (...k) => k.map((x) => ({ k: x }));
    assert.equal(C.prepended(['b', 'c'], v('a', 'b', 'c', 'd')), 1); assert.equal(C.prepended(['b', 'c'], v('b', 'c')), 0);
    assert.equal(C.prepended(['b', 'c'], v('a', 'b', 'x', 'c')), -1); assert.equal(C.prepended([], v('a')), -1); assert.equal(C.prepended(['a', 'a', 'b'], v('a', 'a', 'a', 'b')), 1);
  });
  test('status', () => {
    const s = (o) => C.status({ now: 1e6, online: true, ...o }).state;
    assert.equal(s({ u: 95e4 }), 'live'); assert.equal(s({ u: 5e5 }), 'quiet'); assert.equal(s({ u: 5e5, liveAt: 1e6 }), 'live'); assert.equal(s({ u: 5e5, lost: true }), 'off'); assert.equal(s({}), 'off'); assert.equal(s({ u: 1e6, online: false }), 'off');
  });
});
