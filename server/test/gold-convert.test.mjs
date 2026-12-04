// Gold price hub core (assets/js/pages/gold-core.js, shared by /vi/gia-vang + /en/gold-price and the hub-gold job):
// unit constants, unit / price conversion, world → VND/lượng, spread, formatting, news filter, sorting, range slicing.
// Pure functions only; no network.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const G = require('../../assets/js/pages/gold-core.js');
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

describe('units', () => {
  test('1 lượng = 10 chỉ = 37.5 g', () => {
    assert.equal(G.convertUnits(1, 'luong', 'gram'), 37.5);
    assert.equal(G.convertUnits(1, 'luong', 'chi'), 10);
    assert.equal(G.convertUnits(2.5, 'chi', 'gram'), 9.375);
  });
  test('1 troy oz ≈ 0.8294 lượng, 1 lượng ≈ 1.2057 oz', () => {
    near(G.convertUnits(1, 'oz', 'luong'), 0.8294, 1e-4);
    near(G.convertUnits(1, 'oz', 'gram'), 31.1034768);
    near(G.convertUnits(1, 'luong', 'oz'), 1.20565, 1e-4);
  });
  test('round trip and bad input', () => {
    near(G.convertUnits(G.convertUnits(3.3, 'chi', 'oz'), 'oz', 'chi'), 3.3);
    assert.equal(G.convertUnits(NaN, 'luong', 'gram'), null);
    assert.equal(G.convertUnits(1, 'kg?', 'gram'), null);
  });
});

describe('prices', () => {
  test('VND value of 2.5 chỉ at a per-lượng price', () => {
    assert.equal(G.valueVnd(2.5, 'chi', 137_500_000), 34_375_000);
    assert.equal(G.valueVnd(1, 'luong', 137_500_000), 137_500_000);
    assert.equal(G.pricePerUnit(137_500_000, 'chi'), 13_750_000);
    near(G.pricePerUnit(137_500_000, 'gram'), 3_666_666.6667, 1e-3);
  });
  test('world converted = usd × usdvnd × 1.20565', () => {
    assert.equal(G.OZ_PER_LUONG, 1.20565);
    assert.equal(G.worldVnd(3699.74, 26450), Math.round(3699.74 * 26450 * 1.20565));
    assert.equal(G.worldVnd(3700, 26450), 117_990_937);
    assert.equal(G.worldVnd(null, 26450), null);
    assert.equal(G.worldVnd(3700, 0), null);
  });
  test('spread SJC − world in VND and %', () => {
    const s = G.spread(137_500_000, 118_000_000);
    assert.equal(s.vnd, 19_500_000);
    near(s.pct, 16.525, 1e-3);
    assert.equal(G.spread(null, 1), null);
  });
  test('converter from any unit / currency', () => {
    const r = G.convertAll(2.5, 'chi', 137_500_000, 26450);
    near(r.luong, 0.25); near(r.gram, 9.375); assert.equal(r.vnd, 34_375_000); near(r.usd, 34_375_000 / 26450);
    const v = G.convertAll(137_500_000, 'vnd', 137_500_000, 26450);
    near(v.luong, 1); near(v.chi, 10); near(v.oz, 37.5 / 31.1034768);
    const u = G.convertAll(1000, 'usd', 137_500_000, 26450);
    near(u.vnd, 26_450_000); near(u.luong, 26_450_000 / 137_500_000);
    const none = G.convertAll(1, 'vnd', null, null);
    assert.equal(none.luong, null); assert.equal(none.vnd, 1);
  });
});

describe('formatting', () => {
  test('numbers by locale', () => {
    assert.equal(G.fmtInt(137_500_000, 'vi'), '137.500.000');
    assert.equal(G.fmtInt(137_500_000, 'en'), '137,500,000');
    assert.equal(G.fmtChg(500_000, 'vi'), '+500.000');
    assert.equal(G.fmtChg(-200_000, 'en'), '−200,000');
    assert.equal(G.fmtChg(0, 'vi'), '0');
    assert.equal(G.fmtChg(null, 'vi'), '—');
    assert.equal(G.fmtPct(16.525, 'vi'), '16,5%');
    assert.equal(G.fmtPct(0.26, 'en', 2, true), '+0.26%');
    assert.equal(G.fmtUsd(3699.74, 'en'), '3,699.74');
    assert.equal(G.fmtCompactVnd(137_500_000, 'vi'), '137,5 tr');
    assert.equal(G.fmtCompactVnd(137_500_000, 'en'), '137.5M');
  });
  test('Vietnam time', () => {
    // 2026-12-04T03:10:00Z = 10:10 ICT
    assert.equal(G.fmtTime(Date.parse('2026-12-04T03:10:00Z') / 1000, 'vi'), '10:10 04/12/2026');
    assert.equal(G.vnDay(Date.parse('2026-12-03T17:30:00Z') / 1000), '2026-12-04');
  });
  test('typed numbers', () => {
    assert.equal(G.parseNum('2,5', 'vi'), 2.5);
    assert.equal(G.parseNum('1.000.000', 'vi'), 1_000_000);
    assert.equal(G.parseNum('2.5', 'vi'), 2.5);
    assert.equal(G.parseNum('1,000,000', 'en'), 1_000_000);
    assert.equal(G.parseNum('abc', 'en'), null);
    assert.equal(G.parseNum('', 'vi'), null);
  });
});

describe('page helpers', () => {
  test('gold news filter', () => {
    assert.ok(G.isGoldNews('Giá vàng hôm nay 4/12: SJC tăng'));
    assert.ok(G.isGoldNews('Spot gold hits record as dollar slips'));
    assert.ok(G.isGoldNews('XAU/USD breaks 3,700'));
    assert.ok(!G.isGoldNews('Goldman Sachs raises S&P target'));
    assert.ok(!G.isGoldNews('Trải nghiệm cư dân tại Celesta Gold'));
    const items = [{ title: 'Giá vàng A', url: 'https://a/1', ts: 1 }, { title: 'Oil up', url: 'https://a/2', ts: 3 }, { title: 'Gold rises', url: 'https://a/3', ts: 2 }, { title: 'Giá vàng A', url: 'https://a/4', ts: 0 }];
    assert.deepEqual(G.goldNews(items, 8).map((i) => i.url), ['https://a/3', 'https://a/1']);
  });
  test('telegram url guard', () => {
    assert.equal(G.telegramUrl('https://t.me/somegroup'), 'https://t.me/somegroup');
    assert.equal(G.telegramUrl('http://t.me/x'), G.TG_DEFAULT);
    assert.equal(G.telegramUrl('https://evil.example/t.me/x'), G.TG_DEFAULT);
    assert.equal(G.telegramUrl('javascript:alert(1)'), G.TG_DEFAULT);
    assert.equal(G.TG_DEFAULT, 'https://t.me/backcomtrader16666');
  });
  test('sorting keeps nulls last', () => {
    const rows = [{ product: 'b', sell: 2 }, { product: 'a', sell: null }, { product: 'c', sell: 3 }];
    assert.deepEqual(G.sortRows(rows, 'sell', 'desc').map((r) => r.product), ['c', 'b', 'a']);
    assert.deepEqual(G.sortRows(rows, 'sell', 'asc').map((r) => r.product), ['b', 'c', 'a']);
    assert.deepEqual(G.sortRows(rows, 'product', 'asc').map((r) => r.product), ['a', 'b', 'c']);
  });
  test('history range slicing + world row', () => {
    const days = Array.from({ length: 40 }, (_, i) => [new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10), i]);
    assert.equal(G.sliceRange(days, '7D').length, 7);
    assert.equal(G.sliceRange(days, '1M').length, 31);
    assert.equal(G.sliceRange(days, 'ALL').length, 40);
    assert.equal(G.worldRowVnd(['2026-12-03', 1, 2, 0, 3700, 26450, null]), 117_990_937);
    assert.equal(G.worldRowVnd(['2026-12-03', 1, 2, 0, 3700, 26450, 118_000_000]), 118_000_000);
  });
});
