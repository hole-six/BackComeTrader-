// Market relay stale-while-revalidate (docs/research/chart-perf/RESULT.md): a first-page bars request (limit >= 100) for an
// expired latest window is answered from memory at once while one background request refreshes it; small live polls
// (limit 3) and entries past the stale window wait for fresh data. Upstream is faked; nothing leaves the machine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Market } from '../lib/market/index.mjs';

function setup() {
  let nowMs = Date.UTC(2026, 11, 2, 3, 0, 0); // Tuesday 10:00 Asia/Ho_Chi_Minh (HOSE session)
  let price = 20;
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    const nowS = Math.floor(nowMs / 1000); const step = 60; const end = Math.floor(nowS / step) * step;
    const t = [end - 2 * step, end - step, end];
    const body = { t, o: [price, price, price], h: [price, price, price], l: [price, price, price], c: [price, price, price], v: [1, 2, 3], s: 'ok' };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const m = new Market({ fetchImpl, now: () => nowMs, log: {} });
  return { m, calls, tick: (ms) => { nowMs += ms; }, setPrice: (p) => { price = p; } };
}
const settle = () => new Promise((r) => setTimeout(r, 20));

test('expired first-page window is served stale at once and refreshed once in the background', async () => {
  const { m, calls, tick, setPrice } = setup();
  const a = await m.bars('VN:HPG', '1m', { limit: 500 });
  const n0 = calls.length;
  assert.ok(n0 >= 1 && a.bars.length > 0);
  tick(20_000); setPrice(21); // past the 15 s TTL, inside the 2-bar (120 s) stale window
  const b = await m.bars('VN:HPG', '1m', { limit: 500 });
  assert.equal(b.bars.at(-1).c, 20, 'answered from the stale entry');
  assert.equal(m.stats.staleHit, 1);
  await settle();
  assert.ok(calls.length > n0, 'one background refresh went upstream');
  const c = await m.bars('VN:HPG', '1m', { limit: 500 });
  assert.equal(c.bars.at(-1).c, 21, 'the refreshed entry is served next');
});

test('small live polls and entries past the stale window wait for fresh data', async () => {
  const { m, calls, tick, setPrice } = setup();
  await m.bars('VN:HPG', '1m', { limit: 3 });
  tick(20_000); setPrice(22);
  const p = await m.bars('VN:HPG', '1m', { limit: 3 });
  assert.equal(p.bars.at(-1).c, 22, 'limit 3 is never stale');
  await m.bars('VN:HPG', '1m', { limit: 500 });
  const n = calls.length;
  tick(200_000); setPrice(23); // past TTL + 120 s
  const q = await m.bars('VN:HPG', '1m', { limit: 500 });
  assert.equal(q.bars.at(-1).c, 23);
  assert.ok(calls.length > n);
});
