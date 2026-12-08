// Candle cache behind /api/market/candles: cached first page, tail-only refresh, bounded upstream use.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CandleCache } from '../lib/market/candles.mjs';

function setup() {
  let t = Date.UTC(2026, 11, 8, 3, 0, 0);
  const calls = [];
  const fetchImpl = async (url, opts) => {
    const { req } = JSON.parse(opts.body); calls.push(req);
    const rows = [];
    for (let s = Math.ceil(req.startTime / 300000) * 300000; s <= req.endTime; s += 300000) rows.push({ t: s, o: '1', h: '2', l: '0.5', c: String(1 + (s % 7)), v: '10' });
    return new Response(JSON.stringify(rows), { status: 200 });
  };
  return { c: new CandleCache({ fetchImpl, now: () => t, log: { warn() {} } }), calls, later: (ms) => { t += ms; } };
}

test('only known sources, symbols and timeframes', () => {
  const { c } = setup();
  assert.ok(c.valid('hl', 'xyz:GOLD', '5m'));
  assert.ok(c.valid('bn', 'BTCUSDT', '1h'));
  for (const bad of [['x', 'BTCUSDT', '5m'], ['bn', 'btc/../x', '5m'], ['hl', 'BTC&x=1', '5m'], ['hl', 'BTC', '7m']]) assert.ok(!c.valid(...bad), bad.join());
});

test('a fresh page is served from memory; later only the tail is asked, in the background', async () => {
  const { c, calls, later } = setup();
  const first = await c.get('hl', 'BTC', '5m', 1000);
  assert.equal(first.bars.length, 1000);
  await c.get('hl', 'BTC', '5m', 300);
  assert.equal(calls.length, 1);
  later(20_000);
  const stale = await c.get('hl', 'BTC', '5m', 1000);          // answered at once from memory
  assert.equal(stale.at, first.at);
  await new Promise((r) => setImmediate(r));
  assert.equal(calls.length, 2);
  assert.ok((calls[1].endTime - calls[1].startTime) / 300000 < 10, 'tail only');
  later(3_600_000);                                             // too old: waits for the provider
  const fresh = await c.get('hl', 'BTC', '5m', 1000);
  assert.ok(fresh.at > first.at && fresh.bars.length === 1000);
  const times = fresh.bars.map((b) => b[0]);
  assert.equal(new Set(times).size, times.length);
});

test('upstream requests are capped per minute', async () => {
  const { c } = setup();
  await assert.rejects(async () => { for (let i = 0; i < 120; i++) await c.get('hl', 'C' + i, '5m', 500); }, /budget/);
});
