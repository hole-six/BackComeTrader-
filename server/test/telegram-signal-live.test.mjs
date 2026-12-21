import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advancePosition, alertText, M5, recoverPosition, stopClass, tradeEvents } from '../telegram-signal-live.mjs';

const now = 60 * M5;
const engine = (side, opened, stop, entry = 100, initial = side === 1 ? 90 : 110) => ({
  n: side, ne: entry, nt: opened, ns: stop, x: initial, g: [{ s: side, t: opened, p: entry, x: initial }],
});
const atPrice = (position, price, offset = 500) => {
  const time = position.through + offset;
  return tradeEvents(position, { time, price }, time);
};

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
  assert.deepEqual(atPrice(position, 109, -1), []);
  assert.deepEqual(atPrice(position, 104), []);
  const [hit] = atPrice(position, 105);
  assert.equal(hit.type, 'hit');
  assert.match(alertText('btc', hit), /Chạm SL · BTCUSD SHORT/);
  assert.deepEqual(atPrice(position, 106, 501), []);
  const next = advancePosition(position, engine(1, now, 96), { high: 106 }, now + M5);
  assert.deepEqual(next.events.map(e => e.type), ['entry']);
  assert.equal(next.position.stoppedAt, null);
});

test('closed M5 can confirm a missed touch, with no invented trade price', () => {
  const { position } = advancePosition(null, engine(1, now - M5, 95), null, now);
  const next = advancePosition(position, engine(0, now, 110), { low: 94 }, now + M5);
  assert.deepEqual(next.events.map(e => e.type), ['hit', 'entry']);
  assert.equal(next.events[0].seen, null);
  assert.match(alertText('wti', next.events[0]), /Nến M5 đã đóng xác nhận giá chạm hoặc vượt SL/);
  assert.throws(() => alertText('eth', next.events[0]), /Unconfigured/);
});

test('Gold SHORT uses the revised risk from the clip and announces each target once across restart', () => {
  const opened = now - M5;
  const source = (stop) => engine(0, opened, stop, 3651, 3657.6);
  let { position } = advancePosition(null, source(3657.6), null, now);
  const changed = advancePosition(position, source(3689.5), { high: 3655, low: 3648 }, now + M5);
  position = changed.position;
  assert.equal(position.risk, 38.5);
  assert.deepEqual(changed.events.map(e => e.type), ['stop']);
  assert.match(alertText('gold', changed.events[0]), /SL: 3\.657,6 → 3\.689,5/);
  assert.match(alertText('gold', changed.events[0]), /Khoảng rủi ro 1R: 38,5/);
  assert.deepEqual(atPrice(position, 3612.51), []);

  const [tp1] = atPrice(position, 3612.5);
  assert.deepEqual([tp1.level, tp1.target], [1, 3612.5]);
  assert.match(alertText('gold', tp1), /Chạm TP1 · XAUUSD SHORT\nMức TP1: 3\.612,5 \(1R\)/);
  position = JSON.parse(JSON.stringify(position));
  assert.deepEqual(atPrice(position, 3612.5), []);
  const gap = atPrice(position, 3535.5);
  assert.deepEqual(gap.map(e => [e.id, e.target]), [[`${opened}:0:tp:2`, 3574], [`${opened}:0:tp:3`, 3535.5]]);
  assert.deepEqual(atPrice(position, 3500), []);
});

test('risk changes affect only pending targets, and breakeven and positive SL retain the latest risk', () => {
  const opened = now - M5;
  let { position } = advancePosition(null, engine(1, opened, 90), null, now);
  assert.deepEqual(atPrice(position, 110).map(e => e.level), [1]);
  ({ position } = advancePosition(position, engine(1, opened, 96), { low: 98, high: 110 }, now + M5));
  assert.equal(position.risk, 4);
  ({ position } = advancePosition(position, engine(1, opened, 100), { low: 101, high: 106 }, now + 2 * M5));
  assert.equal(position.risk, 4);
  ({ position } = advancePosition(position, engine(1, opened, 103), { low: 102, high: 106 }, now + 3 * M5));
  assert.equal(position.risk, 4);
  assert.deepEqual(atPrice(position, 112).map(e => [e.level, e.target]), [[2, 108], [3, 112]]);
  const [hit] = atPrice(position, 103, 600);
  assert.match(alertText('silver', hit), /Chạm SL · XAGUSD LONG[\s\S]*SL dương/);
  assert.deepEqual(atPrice(position, 114, 700), []);
});

test('closed M5 recovers missed targets without a tick price and prioritizes SL when order is unknown', () => {
  const opened = now - M5;
  const source = engine(1, opened, 90);
  const { position } = advancePosition(null, source, null, now);
  const recovered = advancePosition(position, source, { low: 99, high: 121 }, now + M5);
  assert.deepEqual(recovered.events.map(e => [e.type, e.level, e.seen]), [['tp', 1, null], ['tp', 2, null]]);
  assert.match(alertText('wti', recovered.events[1]), /Nến M5 đã đóng xác nhận giá chạm hoặc vượt TP2/);
  assert.deepEqual(atPrice(recovered.position, 121), []);
  const uncertain = advancePosition(position, source, { low: 89, high: 131 }, now + M5);
  assert.deepEqual(uncertain.events.map(e => e.type), ['hit']);
});

test('long outage reports the latest SL for a known signal and retains TP and stop history', () => {
  const opened = now - M5;
  const resumedAt = now + 10 * M5;
  const { position } = advancePosition(null, engine(0, opened, 110), null, now);
  assert.deepEqual(atPrice(position, 90).map(e => e.level), [1]);
  const saved = JSON.parse(JSON.stringify(position));
  const resumed = recoverPosition(saved, engine(0, opened, 105), resumedAt);
  assert.deepEqual(resumed.events.map(e => [e.type, e.before, e.stop]), [['stop', 110, 105]]);
  assert.match(alertText('btc', resumed.events[0]), /Đồng bộ lúc/);
  assert.deepEqual(atPrice(resumed.position, 90).map(e => e.level), [2]);
  assert.equal(atPrice(resumed.position, 105, 600)[0].type, 'hit');
  const stopped = recoverPosition(resumed.position, engine(0, opened, 103), resumedAt + 10 * M5);
  assert.deepEqual(stopped.events, []);
  assert.equal(stopped.position.stoppedAt, resumedAt + 600);

  const newSignal = recoverPosition(saved, engine(1, resumedAt - M5, 90), resumedAt);
  assert.deepEqual(newSignal.events, []);
  assert.equal(newSignal.position.tpReached, 0);
});

test('positions persisted before TP tracking can resume at the same boundary', () => {
  const legacy = { through: now, opened: now - M5, side: 1, entry: 100, stop: 103, stoppedAt: null };
  const resumed = advancePosition(legacy, engine(1, legacy.opened, 103), null, now);
  assert.deepEqual(resumed.events, []);
  assert.equal(resumed.position.risk, 10);
  assert.deepEqual(atPrice(resumed.position, 110).map(e => e.level), [1]);
});
