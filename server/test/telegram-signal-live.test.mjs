import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advancePosition, alertText, M5, stopClass, tradeTouch } from '../telegram-signal-live.mjs';

const now = 60 * M5;
const engine = (side, opened, stop) => ({ n: side, ne: 100, nt: opened, ns: stop,
  g: [{ s: side, t: opened, p: 100, x: side === 1 ? 90 : 110 }] });

test('entry, SL changes on both sides of breakeven, and no replay or duplicate', () => {
  let { position, events } = advancePosition(null, engine(1, now - M5, 90), null, now);
  assert.deepEqual(events, []);
  ({ position, events } = advancePosition(position, engine(1, now - M5, 95), { low: 96 }, now + M5));
  assert.deepEqual(events.map(e => [e.type, e.before, e.stop]), [['stop', 90, 95]]);
  assert.match(alertText('gold', events[0]), /SL âm/);
  ({ position, events } = advancePosition(position, engine(1, now - M5, 100), { low: 96 }, now + 2 * M5));
  assert.match(alertText('gold', events[0]), /hòa vốn/);
  ({ position, events } = advancePosition(position, engine(1, now - M5, 102), { low: 101 }, now + 3 * M5));
  assert.match(alertText('gold', events[0]), /SL dương/);
  assert.deepEqual(advancePosition(position, engine(1, now - M5, 102), { low: 110 }, now + 3 * M5).events, []);
  assert.equal(stopClass(0, 100, 99), 'SL dương · khóa lãi theo giá');
  assert.equal(stopClass(0, 100, 101), 'SL âm · còn dưới hòa vốn');
});

test('live touch only after the SL is effective, once per trade, followed by confirmed reversal', () => {
  const { position } = advancePosition(null, engine(0, now - M5, 105), null, now);
  assert.equal(tradeTouch(position, { time: now - 1, price: 109 }, now + 500), null);
  assert.equal(tradeTouch(position, { time: now + 500, price: 104 }, now + 500), null);
  const hit = tradeTouch(position, { time: now + 500, price: 105 }, now + 500);
  assert.equal(hit.type, 'hit');
  assert.match(alertText('btc', hit), /Chạm SL · BTCUSD SHORT/);
  assert.equal(tradeTouch(position, { time: now + 501, price: 106 }, now + 501), null);
  const next = advancePosition(position, engine(1, now, 96), { high: 106 }, now + M5);
  assert.deepEqual(next.events.map(e => e.type), ['entry']);
  assert.equal(next.position.stoppedAt, null);
});

test('closed M5 can confirm a missed touch, with no invented trade price', () => {
  const { position } = advancePosition(null, engine(1, now - M5, 95), null, now);
  const next = advancePosition(position, engine(0, now, 110), { low: 94 }, now + M5);
  assert.deepEqual(next.events.map(e => e.type), ['hit', 'entry']);
  assert.equal(next.events[0].seen, null);
  assert.match(alertText('wti', next.events[0]), /biên độ nến M5/);
  assert.throws(() => alertText('eth', next.events[0]), /Unconfigured/);
});
