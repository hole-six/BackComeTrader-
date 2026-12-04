// Live relay ticks (/api/market/stream, lib/market/stream.mjs), the 17:00 New York FX day and the VN index futures.
// Upstreams are faked with responses recorded from the VPS on 2026-12-03 (fixtures/market/*.json); nothing leaves the machine.
import { test, describe, before, after, beforeEach } from 'node:test';
import { STREAM_PER_IP } from '../routes/market.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startApp, quietLog } from './helpers.mjs';
import { Market } from '../lib/market/index.mjs';
import { MarketStream } from '../lib/market/stream.mjs';
import { marketLive, fxDay, nyOffsetSec } from '../lib/market/session.mjs';

const fx = (f) => JSON.parse(readFileSync(new URL('./fixtures/market/' + f, import.meta.url), 'utf8'));
const SPARK = fx('spark.json');
const DCHART = fx('dchart-hpg-1m.json');
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const U = (y, m, d, h, mi = 0) => Date.UTC(y, m, d, h, mi);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Fake upstreams: spark answers from the recorded fixture (any requested symbol not in it gets a copy of EURUSD=X),
 * the Yahoo chart API serves hourly / daily FX bars from `hourly(t)`, dchart answers the recorded HPG minutes.
 */
function fakeUpstreams() {
  const f = {
    calls: [], status: 200, price: null,
    hourly: (t) => 1 + (t / 3600 % 100) / 1000, // deterministic close per hour
    async fetch(url) {
      const u = new URL(url); f.calls.push(u);
      if (f.status !== 200) return json({ finance: { error: 'Too Many Requests' } }, f.status);
      if (u.pathname === '/v7/finance/spark') {
        const want = u.searchParams.get('symbols').split(',');
        const rec = new Map(SPARK.spark.result.map((r) => [r.symbol, r]));
        const result = want.map((s) => {
          const r = structuredClone(rec.get(s) || { ...rec.get('EURUSD=X'), symbol: s });
          if (f.price != null) r.response[0].meta.regularMarketPrice = f.price;
          return r;
        });
        return json({ spark: { result, error: null } });
      }
      if (u.pathname.startsWith('/v8/finance/chart/')) {
        const p1 = +u.searchParams.get('period1'), p2 = +u.searchParams.get('period2');
        const step = u.searchParams.get('interval') === '60m' ? 3600 : 86400;
        const ts = [], q = { open: [], high: [], low: [], close: [], volume: [] };
        for (let t = Math.ceil(p1 / step) * step; t < p2; t += step) {
          const d = new Date(t * 1000).getUTCDay();
          if (d === 6 || (step === 86400 && d === 0)) continue;
          const c = f.hourly(t);
          ts.push(t); q.open.push(c - 0.0001); q.high.push(c + 0.0005); q.low.push(c - 0.0005); q.close.push(c); q.volume.push(0);
        }
        return json({ chart: { result: [{ meta: { gmtoffset: 0 }, timestamp: ts, indicators: { quote: [q] } }], error: null } });
      }
      if (u.host === 'dchart-api.vndirect.com.vn') return json(DCHART);
      return json({ error: 'unexpected host' }, 599);
    },
  };
  return f;
}

describe('market sessions (server copy of chart-core)', () => {
  test('New York DST, FX week and the 17:00 NY trading day', () => {
    assert.equal(nyOffsetSec(U(2026, 6, 1, 12) / 1000), -14400);
    assert.equal(nyOffsetSec(U(2026, 11, 1, 12) / 1000), -18000);
    const s = (ms) => ms / 1000;
    assert.equal(marketLive('fx', s(U(2026, 11, 4, 21, 59))), true); // Fri 16:59 NY (EST)
    assert.equal(marketLive('fx', s(U(2026, 11, 4, 22))), false);
    assert.equal(marketLive('fx', s(U(2026, 6, 10, 20, 59))), true); // Fri 16:59 NY (EDT)
    assert.equal(marketLive('fx', s(U(2026, 6, 10, 21))), false);
    assert.equal(marketLive('fx', s(U(2026, 11, 6, 22))), true); // Sun 17:00 NY
    assert.equal(marketLive('usstock', s(U(2026, 6, 7, 13, 30))), true);
    assert.equal(marketLive('usstock', s(U(2026, 11, 7, 14, 29))), false);
    assert.equal(marketLive('vn', s(U(2026, 11, 3, 5))), false); // 12:00 ICT lunch break
    assert.equal(marketLive('vn', s(U(2026, 11, 3, 6))), true);
    assert.equal(fxDay(s(U(2026, 11, 1, 21, 59))), s(U(2026, 11, 1, 0)));
    assert.equal(fxDay(s(U(2026, 11, 1, 22))), s(U(2026, 11, 2, 0)));
    assert.equal(fxDay(s(U(2026, 11, 6, 22))), s(U(2026, 11, 7, 0))); // Sunday evening belongs to Monday
  });
});

describe('MarketStream (server polls, fan-out)', () => {
  let up, clock, m;
  beforeEach(() => {
    up = fakeUpstreams();
    clock = { t: U(2026, 11, 3, 15) }; // Thu 10:00 New York: US, FX and futures open; VN closed (22:00 ICT)
    m = new Market({ fetchImpl: up.fetch, now: () => clock.t, log: quietLog });
  });

  test('one spark request for every watched Yahoo symbol; ticks parsed; unchanged ticks are not re-sent', async () => {
    const st = new MarketStream(m, { now: () => clock.t, log: quietLog });
    const got = [];
    const off = st.subscribe(['US:AAPL', 'FUT:GC', 'FX:EURUSD'], (t) => got.push(...t));
    await sleep(60);
    const spark = up.calls.filter((u) => u.pathname === '/v7/finance/spark');
    assert.equal(spark.length, 1);
    assert.deepEqual(spark[0].searchParams.get('symbols').split(',').sort(), ['AAPL', 'EURUSD=X', 'GC=F']);
    assert.equal(spark[0].searchParams.get('_'), String(clock.t)); // per-poll value: Yahoo's edge caches identical URLs
    const by = Object.fromEntries(got.map((k) => [k.s, k]));
    assert.deepEqual(by['US:AAPL'], { s: 'US:AAPL', p: 350.95, t: 1796245201, pc: 351.19 });
    assert.deepEqual(by['FUT:GC'], { s: 'FUT:GC', p: 3755.4, t: 1796295706, pc: 3679.5 });
    // FX: previous close of the 17:00 NY day comes from the relay's own daily bars (hourly fake: close of the hour before)
    const prevDayEnd = fxDay(clock.t / 1000) - 7 * 3600 + 5 * 3600 - 3600; // Wed 16:00 NY hour (EST) = last hour of Wed
    assert.equal(by['FX:EURUSD'].pc, +up.hourly(prevDayEnd).toPrecision(7));
    // the next poll sees the same quotes: nothing is pushed
    const n = got.length;
    st.loops.yahoo.ms = 0; await st.run('yahoo');
    assert.equal(got.length, n);
    up.price = 3760; await st.run('yahoo');
    assert.equal(got.slice(n).length, 3);
    off(); st.close();
    assert.equal(st.watch.size, 0);
  });

  test('429 doubles the poll interval up to 30 s; success resets it', async () => {
    const st = new MarketStream(m, { now: () => clock.t, log: quietLog, timers: { setTimeout: () => 0, clearTimeout() {} } });
    st.subscribe(['US:AAPL'], () => {});
    up.status = 429;
    await st.run('yahoo'); assert.equal(st.loops.yahoo.ms, 4000);
    await st.run('yahoo'); assert.equal(st.loops.yahoo.ms, 8000);
    for (let k = 0; k < 5; k++) await st.run('yahoo');
    assert.equal(st.loops.yahoo.ms, 30_000);
    up.status = 200; await st.run('yahoo');
    assert.equal(st.loops.yahoo.ms, 2000);
  });

  test('closed markets and unwatched symbols are never polled', async () => {
    clock.t = U(2026, 11, 5, 12); // Saturday
    const st = new MarketStream(m, { now: () => clock.t, log: quietLog, timers: { setTimeout: () => 0, clearTimeout() {} } });
    st.subscribe(['US:AAPL', 'FX:EURUSD', 'VN:HPG'], () => {});
    await st.run('yahoo'); await st.run('vn');
    assert.equal(up.calls.length, 0);
  });

  test('VN: the last VNDirect minute bar is the tick', async () => {
    clock.t = U(2026, 11, 3, 3); // 10:00 ICT
    const st = new MarketStream(m, { now: () => clock.t, log: quietLog, timers: { setTimeout: () => 0, clearTimeout() {} } });
    const got = [];
    st.subscribe(['VN:HPG'], (t) => got.push(...t));
    await st.run('vn');
    assert.equal(got.length, 1);
    assert.equal(got[0].s, 'VN:HPG');
    assert.equal(got[0].p, DCHART.c[DCHART.c.length - 1]);
    assert.ok(up.calls.some((u) => u.host === 'dchart-api.vndirect.com.vn' && u.searchParams.get('resolution') === '1'));
  });
});

describe('FX daily bars on the 17:00 New York day', () => {
  test('daily OHLC are folded from hourly bars by fxDay; weekends never become a bar', async () => {
    const up = fakeUpstreams();
    const clock = { t: U(2026, 11, 3, 15) };
    const m = new Market({ fetchImpl: up.fetch, now: () => clock.t, log: quietLog });
    const { bars } = await m.bars('FX:EURUSD', '1d', { limit: 10 });
    assert.ok(up.calls.every((u) => u.pathname.startsWith('/v8/finance/chart/') && u.searchParams.get('interval') === '60m'));
    assert.ok(bars.length >= 7);
    for (const b of bars) {
      assert.equal(b.t % 86400, 0);
      assert.ok(![0, 6].includes(new Date(b.t * 1000).getUTCDay()), 'no weekend label ' + new Date(b.t * 1000).toISOString());
    }
    // Tue 2026-12-01 = hours from Mon 22:00 UTC to Tue 21:00 UTC (EST): open = first hour's open, close = 21:00 bar close
    const tue = bars.find((b) => b.t === U(2026, 11, 1, 0) / 1000);
    assert.equal(tue.o, +(up.hourly(U(2026, 10, 30, 22) / 1000) - 0.0001).toPrecision(7));
    assert.equal(tue.c, +up.hourly(U(2026, 11, 1, 21) / 1000).toPrecision(7));
    // Monday's bar holds Sunday evening (Sun 22:00 UTC onwards)
    const mon = bars.find((b) => b.t === U(2026, 10, 30, 0) / 1000);
    assert.equal(mon.o, +(up.hourly(U(2026, 10, 29, 22) / 1000) - 0.0001).toPrecision(7));
  });
});

describe('GET /api/market/stream', () => {
  let t, up;
  before(async () => {
    t = await startApp({ google: false, smtp: false });
    t.clock.t = U(2026, 11, 3, 15);
    up = fakeUpstreams();
    t.app.market.fetchImpl = up.fetch;
  });
  after(() => t.close());
  beforeEach(() => { up.calls.length = 0; t.app.limiter.reset('mkt:127.0.0.1'); });

  async function open(q) {
    const ac = new AbortController();
    const r = await fetch(t.base + '/api/market/stream?' + q, { signal: ac.signal });
    return { r, ac };
  }

  test('event-stream headers, retry hint, a tick message; disconnect unsubscribes', async () => {
    const { r, ac } = await open('syms=US:AAPL,FUT:GC');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /^text\/event-stream/);
    assert.equal(r.headers.get('x-accel-buffering'), 'no');
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const rd = r.body.getReader(); const dec = new TextDecoder();
    let buf = '';
    while (!/data: /.test(buf)) buf += dec.decode((await rd.read()).value);
    assert.match(buf, /^retry: 3000\n\n/);
    const msg = JSON.parse(buf.split('data: ')[1].split('\n\n')[0]);
    assert.deepEqual(msg.map((k) => k.s).sort(), ['FUT:GC', 'US:AAPL']);
    assert.equal(t.app.marketStream.watch.size, 2);
    ac.abort();
    for (let k = 0; k < 50 && t.app.marketStream.watch.size; k++) await sleep(10);
    assert.equal(t.app.marketStream.watch.size, 0);
  });

  test('validation and the per-IP stream cap', async () => {
    assert.equal((await fetch(t.base + '/api/market/stream')).status, 400);
    assert.equal((await fetch(t.base + '/api/market/stream?syms=http://x')).status, 400);
    assert.equal((await fetch(t.base + '/api/market/stream?syms=VN:ZZZZ9')).status, 404);
    assert.equal((await fetch(t.base + '/api/market/stream?syms=' + Array.from({ length: 61 }, (_, k) => 'VN:A' + k).join(','))).status, 400);
    const opened = [];
    for (let k = 0; k < STREAM_PER_IP; k++) opened.push(await open('syms=US:MSFT'));
    assert.ok(opened.every((o) => o.r.status === 200));
    const fifth = await fetch(t.base + '/api/market/stream?syms=US:MSFT');
    assert.equal(fifth.status, 429);
    assert.equal(fifth.headers.get('retry-after'), '30');
    opened.forEach((o) => o.ac.abort());
    await sleep(50);
  });

  test('catalog carries the VN30 index futures (VNDirect VN30F1M / VN30F2M)', async () => {
    const r = await fetch(t.base + '/api/market/symbols');
    const rows = new Map((await r.json()).data.rows.map((x) => [x[0], x]));
    assert.deepEqual(rows.get('VN:VN30F1M').slice(2, 4), ['HNX', 'index']);
    assert.ok(rows.has('VN:VN30F2M'));
  });
});
