// Chart hub trade/liquidation collector (server/integrations/hub-collector.mjs): venue parsers against recorded real
// messages (fixtures/hub-collector/*.json, captured from the public sockets) and checked row-for-row against the browser's
// own parsing (BCHubMarket in assets/js/pages/hub-signal.js, run in a vm with a fake WebSocket), CVD buckets + restart
// continuation, Hyperliquid replay de-duplication, tape thresholds/caps, liquidation day files + rollover, and the service
// lifecycle with a fake WebSocket (reconnect, watchdog, stop). Nothing leaves the machine.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse, Collector, trimTape, service, TAPE, LIQ, CVD, OKX_CT, HL_COINS, FLOW, LIQAGG } from '../integrations/hub-collector.mjs';

const FIX = new URL('./fixtures/hub-collector/', import.meta.url);
const fixture = (v) => JSON.parse(readFileSync(new URL(`${v}.json`, FIX), 'utf8')); // array of raw socket frames (strings)
const WANT = new Set(['BTC', 'ETH', 'SOL']), TRADFI = ['SPY', 'QQQ', 'GLD', 'SLV', 'USO']; // TradFi = Hyperliquid xyz perps
const decode = (s) => { try { return JSON.parse(s); } catch { return null; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (x, dp) => Math.round(x * 10 ** dp) / 10 ** dp;
const NOW = 1796271000000; // just after the fixtures were recorded (2026-12-03 UTC)
const waitFor = async (fn, ms = 2000) => { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('waitFor timeout'); await sleep(5); } };

/** Fake HubData ctx: an in-memory data root. */
function fakeCtx(t = NOW) {
  const files = new Map(), logs = [], pruned = [];
  const ctx = {
    t, files, logs, pruned, writes: 0,
    now: () => ctx.t,
    write: async (rel, obj) => { ctx.writes++; files.set(rel, JSON.parse(JSON.stringify(obj))); },
    read: async (rel, d) => (files.has(rel) ? structuredClone(files.get(rel)) : d),
    store: { prune: async (...a) => { pruned.push(a); return 0; } },
    log: { info: (m) => logs.push(m), warn: (m) => logs.push(m) },
  };
  return ctx;
}

// ---------- the browser's parsing, executed from the real page file ----------
function browserMarket() {
  const socks = [];
  class BrowserWS { constructor(url) { this.url = url; this.readyState = 0; socks.push(this); } send() {} close() {} }
  const g = { console, setTimeout, clearTimeout, setInterval, clearInterval, WebSocket: BrowserWS, BCHubSigTest: {}, document: { hidden: false, addEventListener() {} } };
  g.window = g; g.self = g;
  vm.runInNewContext(readFileSync(new URL('../../assets/js/pages/hub-signal.js', import.meta.url), 'utf8'), g);
  return { M: g.BCHubMarket, socks };
}

/** Rows the browser would emit for one coin, given the recorded frames (Binance per-symbol sockets get the unwrapped data). */
function browserRows(coin, frames) {
  const { M, socks } = browserMarket();
  const trades = [], liqs = [];
  const hl = HL_COINS[coin] || coin;
  const t = M.trades({ base: coin, hl, venues: ['binance_perp', 'bybit', 'okx', 'hl'] }, (r) => trades.push(r));
  const l = M.liquidations({ base: coin }, (r) => liqs.push(r));
  const lo = coin.toLowerCase() + 'usdt';
  for (const ws of socks) {
    for (const [venue, raw] of frames) {
      const m = decode(raw);
      if (!m) continue;
      // the page opens one socket per coin, so it only ever sees that coin's frames (OKX liquidations: all SWAPs)
      if (venue === 'binance') {
        if (m.stream === `${lo}@aggTrade` && ws.url.endsWith(`/${lo}@aggTrade`) && ws.url.includes('fstream')) ws.onmessage?.({ data: JSON.stringify(m.data) });
        if (m.data?.e === 'forceOrder' && m.data.o?.s === coin + 'USDT' && ws.url.endsWith(`/${lo}@forceOrder`)) ws.onmessage?.({ data: JSON.stringify(m.data) });
      } else if (ws.url.includes(venue === 'hl' ? 'hyperliquid' : venue)) {
        if (venue === 'bybit' && m.topic && !m.topic.endsWith(`.${coin}USDT`)) continue;
        if (venue === 'hl' && m.channel === 'trades' && m.data?.[0]?.coin !== hl) continue;
        if (venue === 'okx' && m.arg?.instId && m.arg.instId !== `${coin}-USDT-SWAP`) continue;
        ws.onmessage?.({ data: raw });
      }
    }
  }
  t.close(); l.close();
  const plain = (a) => JSON.parse(JSON.stringify(a)); // vm-realm objects → this realm
  return {
    trades: plain(trades).map((r) => ({ ts: r.ts, venue: r.venue, side: r.side, px: rnd(r.px, r.px >= 1000 ? 2 : 4), sz: rnd(r.sz, 6), usd: Math.round(r.usd) })),
    liqs: plain(liqs).map((r) => ({ ts: r.ts, venue: r.venue, side: r.side, px: rnd(r.px, r.px >= 1000 ? 2 : 4), usd: Math.round(r.usd) })),
  };
}

const allFrames = () => ['binance', 'bybit', 'okx', 'hl'].flatMap((v) => fixture(v).map((raw) => [v, raw]));

describe('venue parsers (recorded frames)', () => {
  test('rows identical to the browser BCHubMarket.trades / liquidations, per coin', () => {
    const frames = allFrames();
    // liquidations of our coins are rare: the recorded liquidation frames of other USDT perps exercise the same code paths
    const extra = new Set();
    for (const [, raw] of frames) {
      const m = decode(raw);
      if (m?.data?.o?.s?.endsWith('USDT')) extra.add(m.data.o.s.slice(0, -4));
      if (m?.topic?.startsWith('allLiquidation.')) extra.add(m.topic.slice(15, -4));
      if (m?.arg?.channel === 'liquidation-orders') for (const d of m.data || []) if (d.instId.endsWith('-USDT-SWAP')) extra.add(d.instId.slice(0, -10));
    }
    const want = new Set([...WANT, ...TRADFI, ...extra]);
    let nT = 0, nL = 0;
    for (const coin of want) {
      const ours = { trades: [], liqs: [] };
      for (const [v, raw] of frames) for (const e of parse(v, decode(raw), want)) if (e.coin === coin) (e.k === 't' ? ours.trades : ours.liqs).push(e.row);
      const ref = browserRows(coin, frames);
      const key = (r) => `${r.venue}|${r.ts}|${r.px}|${r.usd}`;
      const sort = (a) => [...a].sort((x, y) => key(x).localeCompare(key(y)));
      assert.deepEqual(sort(ours.trades), sort(ref.trades), `${coin} trades`);
      assert.deepEqual(sort(ours.liqs), sort(ref.liqs), `${coin} liquidations`);
      nT += ours.trades.length; nL += ours.liqs.length;
    }
    for (const c of TRADFI) assert.ok(frames.some(([v, raw]) => v === 'hl' && parse(v, decode(raw), want).some((e) => e.coin === c)), `${c} recorded`);
    assert.ok(nT >= 40 && nL >= 1, `fixtures exercise the parsers (${nT} trades, ${nL} liqs)`);
  });

  test('every venue yields trades with the right venue id, side and OKX contract size', () => {
    const seen = new Set();
    for (const [v, raw] of allFrames()) for (const e of parse(v, decode(raw), WANT)) {
      seen.add(`${e.k}:${e.row.venue}`);
      assert.ok(e.row.px > 0 && e.row.usd >= 0 && Number.isInteger(e.row.usd));
      if (e.k === 't') assert.ok(['buy', 'sell'].includes(e.row.side)); else assert.ok(['long', 'short'].includes(e.row.side));
    }
    for (const k of ['t:binance_perp', 't:bybit', 't:okx', 't:hl']) assert.ok(seen.has(k), k);
    const hl = { channel: 'trades', data: [{ coin: 'xyz:GOLD', side: 'A', px: '4000.5', sz: '3', time: 1796272992269, tid: 7 }] };
    assert.deepEqual(parse('hl', hl, new Set(['GLD'])), [{ k: 't', coin: 'GLD', row: { ts: 1796272992269, venue: 'hl', side: 'sell', px: 4000.5, sz: 3, usd: 12002 }, tid: 7 }]);
    const okx = { arg: { channel: 'trades', instId: 'ETH-USDT-SWAP' }, data: [{ instId: 'ETH-USDT-SWAP', px: '2000', sz: '50', side: 'buy', ts: '1796270763207' }] };
    assert.deepEqual(parse('okx', okx, WANT)[0].row, { ts: 1796270763207, venue: 'okx', side: 'buy', px: 2000, sz: 50 * OKX_CT.ETH, usd: 10000 });
  });

  test('other symbols, acks, pongs and junk are ignored', () => {
    const none = (v, m) => assert.deepEqual(parse(v, m, WANT), []);
    none('binance', { stream: '!forceOrder@arr', data: { e: 'forceOrder', o: { s: '1000PEPEUSDT', S: 'BUY', ap: '0.0034', z: '1000', T: 1 } } });
    none('bybit', { success: true, ret_msg: 'pong', op: 'ping' });
    none('bybit', { topic: 'allLiquidation.XRPUSDT', data: [{ T: 1, s: 'XRPUSDT', S: 'Buy', v: '10', p: '2' }] });
    none('okx', { event: 'subscribe', arg: { channel: 'trades', instId: 'BTC-USDT-SWAP' } });
    none('okx', { arg: { channel: 'liquidation-orders', instType: 'SWAP' }, data: [{ instId: 'TRUMP-USDT-SWAP', details: [{ side: 'buy', bkPx: '0.78', sz: '3913', ts: '1' }] }] });
    none('okx', { arg: { channel: 'trades', instId: 'BTC-USD-SWAP' }, data: [{ instId: 'BTC-USD-SWAP', px: '1', sz: '1', side: 'buy', ts: '1' }] });
    none('binance', null); none('okx', 'pong');
    none('binance', { stream: 'btcusdt@aggTrade', data: { e: 'aggTrade', s: 'BTCUSDT', p: '0', q: '1', T: 1, m: true } }); // zero price
  });
});

describe('Collector state', () => {
  const T = (ts, side, usd, venue = 'bybit') => ({ ts, venue, side, px: 100, sz: usd / 100, usd });

  test('CVD: 5-min buckets, running cum in $M (3 dp), late trades, 30-day trim', async () => {
    const c = new Collector(['BTC']), b0 = Math.floor(NOW / 300_000) * 300; // bucket start, seconds
    c.addTrade('BTC', T(b0 * 1000 + 1000, 'buy', 1_000_000));
    c.addTrade('BTC', T(b0 * 1000 + 2000, 'sell', 250_000));
    c.addTrade('BTC', T((b0 + 300) * 1000 + 5, 'buy', 600));
    c.addTrade('BTC', T((b0 + 900) * 1000, 'sell', 2_000_000)); // a bucket gap (no trades at b0+600)
    c.addTrade('BTC', T((b0 + 299) * 1000, 'buy', 100_000)); // late trade for the first bucket
    const ctx = fakeCtx(NOW + 1000_000);
    await c.flush(ctx);
    assert.deepEqual(ctx.files.get('hub/cvd/btc.json'), { step: 300, points: [[b0, 0.85], [b0 + 300, 0.851], [b0 + 900, -1.149]] });
    // trim: points older than 30 days go (the last point always stays)
    c.cvd.BTC.unshift([b0 - CVD.keepS - 600, 0]);
    c.addTrade('BTC', T((b0 + 900) * 1000, 'buy', 0.4));
    await c.flush(ctx);
    assert.equal(ctx.files.get('hub/cvd/btc.json').points[0][0], b0);
  });

  test('CVD continues across a restart (cum resumes from the stored last point; downtime = missing buckets)', async () => {
    const ctx = fakeCtx(NOW), b0 = Math.floor(NOW / 300_000) * 300;
    const a = new Collector(['BTC']);
    a.addTrade('BTC', T(b0 * 1000, 'buy', 3_000_000));
    await a.flush(ctx);
    const b = new Collector(['BTC']);
    await b.load(ctx);
    b.addTrade('BTC', T((b0 + 3600) * 1000, 'sell', 1_000_000)); // back one hour later
    await b.flush(ctx);
    assert.deepEqual(ctx.files.get('hub/cvd/btc.json').points, [[b0, 3], [b0 + 3600, 2]]);
  });

  test('Hyperliquid replays (every subscribe re-sends recent trades) are counted once; nothing before start', () => {
    const frames = fixture('hl').map(decode).filter((m) => m?.channel === 'trades');
    const t0 = Math.min(...frames.flatMap((m) => m.data.map((x) => x.time)));
    const c = new Collector(['BTC', ...TRADFI], { since: t0 + 1 });
    for (const m of frames) c.ingest('hl', m);
    const sum = () => Object.values(c.cvd).flat().reduce((a, p) => a + Math.abs(p[1]), 0), once = sum(), rows = c.tape.BTC.length;
    assert.ok(once > 0);
    for (const m of frames) c.ingest('hl', m); // reconnect: the same trades again
    assert.equal(sum(), once); assert.equal(c.tape.BTC.length, rows);
    // same millisecond, new tid → a new trade; same tid → a replay; before `since` → ignored
    const last = frames.filter((m) => m.data[0].coin === 'BTC').flatMap((m) => m.data).reduce((a, x) => (x.time > a.time ? x : a));
    const one = (tid, time = last.time) => ({ channel: 'trades', data: [{ ...last, tid, time, px: '50000', sz: '1', side: 'B' }] });
    c.ingest('hl', one(last.tid)); assert.equal(c.tape.BTC.length, rows);
    c.ingest('hl', one(123)); assert.equal(c.tape.BTC.length, rows + 1);
    const d = new Collector(['BTC'], { since: last.time + 1 });
    d.ingest('hl', one(5)); assert.equal(d.cvd.BTC.length, 0);
    assert.deepEqual(d.liqCoins, ['BTC']);
  });

  test('tape thresholds: ≥ $10k kept 2 h, big ones (BTC $250k / ETH $100k / SOL $50k) 3 days, cap 8000', () => {
    const h = 3600_000;
    const rows = [
      T(NOW - 1 * h, 'buy', 12_000), T(NOW - 3 * h, 'buy', 200_000), T(NOW - 3 * h, 'sell', 260_000),
      T(NOW - 71 * h, 'buy', 300_000), T(NOW - 73 * h, 'buy', 9e6), T(NOW - 1.9 * h, 'sell', 60_000),
    ];
    assert.deepEqual(trimTape(rows.slice(), 'BTC', NOW).map((r) => r.usd), [300_000, 260_000, 60_000, 12_000]);
    assert.deepEqual(trimTape(rows.slice(), 'ETH', NOW).map((r) => r.usd), [300_000, 200_000, 260_000, 60_000, 12_000]);
    assert.ok(TAPE.big.SOL === 50_000 && trimTape([T(NOW - 5 * h, 'buy', 55_000)], 'SOL', NOW).length === 1);
    assert.deepEqual(trimTape([T(NOW - 13 * 24 * h, 'buy', 210_000), T(NOW - 15 * 24 * h, 'buy', 9e6), T(NOW - 3 * h, 'buy', 20_000)], 'GLD', NOW).map((r) => r.usd), [210_000]); // TradFi proxies: big rows 14 days
    const c = new Collector(['BTC']);
    c.addTrade('BTC', T(NOW, 'buy', 9_999)); // below $10k: CVD only
    assert.equal(c.tape.BTC.length, 0);
    const many = Array.from({ length: 9000 }, (_, i) => T(NOW - 9000 + i, 'buy', 20_000));
    const out = trimTape(many, 'BTC', NOW);
    assert.equal(out.length, TAPE.cap);
    assert.equal(out[0].ts, NOW - 8000); // oldest dropped, newest last
    assert.equal(out.at(-1).ts, NOW - 1);
    // over the cap the 3-day big rows survive; the oldest small ones make room
    const olds = Array.from({ length: 100 }, (_, i) => T(NOW - 48 * h + i, 'sell', 300_000));
    const mixed = trimTape(olds.concat(many), 'BTC', NOW);
    assert.equal(mixed.length, TAPE.cap);
    assert.equal(mixed.filter((r) => r.usd === 300_000).length, 100);
    assert.equal(mixed[100].ts, NOW - 7900); // newest 7900 small rows, still sorted
  });

  test('tape flush sorts newest last, trims and restores on load', async () => {
    const ctx = fakeCtx(), c = new Collector(['ETH']);
    c.addTrade('ETH', T(NOW - 5000, 'buy', 20_000, 'okx'));
    c.addTrade('ETH', T(NOW - 9000, 'sell', 15_000, 'binance_perp'));
    c.addTrade('ETH', T(NOW - 4 * 86_400_000, 'sell', 9e6));
    await c.flush(ctx);
    const f = ctx.files.get('hub/tape/eth/recent.json');
    assert.equal(f.u, NOW);
    assert.deepEqual(f.rows.map((r) => r.ts), [NOW - 9000, NOW - 5000]);
    const writes = ctx.writes; await c.flush(ctx);
    assert.equal(ctx.writes, writes, 'nothing changed → nothing written');
    const d = new Collector(['ETH']); await d.load(ctx);
    assert.equal(d.tape.ETH.length, 2);
  });

  test('net dollar flow: hourly price buckets for 7 days, written at most every 2 min, restored on load', async () => {
    const t0 = Date.UTC(2026, 11, 3, 10, 5), ctx = fakeCtx(t0), c = new Collector(['BTC', 'SPY']);
    const T = (ts, side, px, usd) => ({ ts, venue: 'binance_perp', side, px, sz: usd / px, usd });
    c.addTrade('BTC', T(t0 - 8 * 86_400_000, 'buy', 52000, 1e6)); // older than 7 days: dropped at flush
    c.addTrade('BTC', T(t0, 'buy', 52010, 2000)); c.addTrade('BTC', T(t0 + 1, 'sell', 52049.9, 500)); c.addTrade('BTC', T(t0 + 2, 'sell', 52050, 700));
    c.addTrade('SPY', T(t0, 'buy', 7301.4, 100));
    await c.flush(ctx);
    const f = ctx.files.get('hub/flow/btc.json');
    assert.equal(f.step, FLOW.step.BTC); assert.equal(f.window_h, 168);
    assert.deepEqual(f.rows, [{ price: 52000, buy: 2000, sell: 500 }, { price: 52050, buy: 0, sell: 700 }]);
    assert.deepEqual(f.hours.map((h) => h[0]), [Math.floor(t0 / 3_600_000) * 3600]);
    assert.deepEqual(ctx.files.get('hub/flow/spy.json').rows, [{ price: 7301, buy: 100, sell: 0 }]); // proxy price units
    const n = ctx.writes; c.addTrade('BTC', T(t0 + 3, 'buy', 52000, 1)); ctx.t = t0 + 60_000; await c.flush(ctx);
    assert.equal(ctx.files.get('hub/flow/btc.json').rows[0].buy, 2000, 'not rewritten within FLOW.writeMs'); assert.ok(ctx.writes > n);
    ctx.t = t0 + FLOW.writeMs + 1; await c.flush(ctx); assert.equal(ctx.files.get('hub/flow/btc.json').rows[0].buy, 2001);
    const d = new Collector(['BTC']); await d.load(ctx); assert.deepEqual(d.flowRows('BTC'), ctx.files.get('hub/flow/btc.json').rows);
  });

  test('liquidation volume: 15-min long/short sums for 14 days (LiqVol histogram), restored on load', async () => {
    const t0 = Date.UTC(2026, 11, 3, 10, 7), ctx = fakeCtx(t0), c = new Collector(['ETH']);
    c.addLiq('ETH', { ts: t0, venue: 'bybit', side: 'long', px: 1600, usd: 1000 }); c.addLiq('ETH', { ts: t0 + 60_000, venue: 'okx', side: 'short', px: 1601, usd: 300 });
    c.addLiq('ETH', { ts: t0 - 15 * 86_400_000, venue: 'okx', side: 'short', px: 1601, usd: 9 }); // too old
    await c.flush(ctx);
    const a = ctx.files.get('hub/liqagg/eth.json');
    assert.equal(a.interval, LIQAGG.step); assert.deepEqual(a.bars, [[Math.floor(t0 / 900_000) * 900, 1000, 300]]);
    const d = new Collector(['ETH']); await d.load(ctx); assert.deepEqual([...d.liqAgg.ETH.entries()], [[a.bars[0][0], [1000, 300]]]);
  });

  test('liquidations: one file per UTC day, rollover, late rows merged into the stored file, cap', async () => {
    const ctx = fakeCtx(Date.UTC(2026, 11, 3, 0, 0, 30)), c = new Collector(['SOL']);
    ctx.files.set('hub/liq/sol/2026-12-02.json', { rows: [{ ts: Date.UTC(2026, 11, 2, 12), venue: 'okx', side: 'long', px: 140, usd: 5000 }] });
    await c.load(ctx); // today (12-03) has no file yet
    const L = (ts, venue = 'bybit') => ({ ts, venue, side: 'short', px: 141.5, usd: 1234 });
    c.addLiq('SOL', L(Date.UTC(2026, 11, 2, 23, 59, 59))); // late row of yesterday
    c.addLiq('SOL', L(Date.UTC(2026, 11, 3, 0, 0, 10), 'binance'));
    await c.flush(ctx);
    assert.deepEqual(ctx.files.get('hub/liq/sol/2026-12-02.json').rows.map((r) => r.venue), ['okx', 'bybit']);
    assert.deepEqual(ctx.files.get('hub/liq/sol/2026-12-03.json').rows.map((r) => r.venue), ['binance']);
    assert.deepEqual([...c.liq.SOL.keys()], ['2026-12-03'], 'past days leave memory once written');
    for (let i = 0; i < LIQ.cap + 5; i++) c.addLiq('SOL', L(Date.UTC(2026, 11, 3, 1) + i));
    await c.flush(ctx);
    const rows = ctx.files.get('hub/liq/sol/2026-12-03.json').rows;
    assert.equal(rows.length, LIQ.cap);
    assert.equal(rows.at(-1).ts, Date.UTC(2026, 11, 3, 1) + LIQ.cap + 4);
    const d = new Collector(['SOL']); await d.load(ctx); // restart keeps today's rows
    assert.equal(d.liq.SOL.get('2026-12-03').rows.length, LIQ.cap);
  });

  test('a failed write keeps the data dirty for the next flush', async () => {
    const ctx = fakeCtx(), c = new Collector(['BTC']);
    c.addTrade('BTC', T(NOW, 'buy', 50_000));
    const ok = ctx.write; ctx.write = async () => { throw new Error('disk full'); };
    await assert.rejects(c.flush(ctx));
    ctx.write = ok; await c.flush(ctx);
    assert.equal(ctx.files.get('hub/tape/btc/recent.json').rows.length, 1);
  });
});

// ---------- service with a fake WebSocket (same event API as Node's global WebSocket: addEventListener) ----------
class FakeWS {
  static all = []; static fail = false;
  constructor(url) { if (FakeWS.fail) throw new Error('boom'); this.url = url; this.sent = []; this.l = {}; this.readyState = 0; this.closed = false; FakeWS.all.push(this); }
  addEventListener(t, f) { (this.l[t] ||= []).push(f); }
  emit(t, ev = {}) { for (const f of this.l[t] || []) f(ev); }
  open() { this.readyState = 1; this.emit('open'); }
  msg(data) { this.emit('message', { data }); }
  send(s) { if (this.readyState !== 1) throw new Error('not open'); this.sent.push(s); }
  close() { this.closed = true; this.readyState = 3; }
  static live(v) { return FakeWS.all.filter((w) => w.url.includes(v) && !w.closed); }
}

describe('service', () => {
  test('subscribes, collects recorded frames, reconnects, watchdog, flushes and stops cleanly', async () => {
    FakeWS.all = [];
    const ctx = fakeCtx();
    const svc = service({ WebSocketImpl: FakeWS, flushMs: 40, watchdogMs: 150, backoff: [5, 20], pingMs: { bybit: 15, okx: 15, hl: 15 } });
    assert.equal(svc.key, 'collector');
    await svc.start(ctx);
    try {
      assert.equal(FakeWS.all.length, 4);
      const [bn, by, ok, hl] = ['fstream.binance.com/market/stream', 'bybit', 'okx', 'hyperliquid'].map((v) => FakeWS.live(v)[0]);
      assert.match(bn.url, /streams=btcusdt@aggTrade\/btcusdt@forceOrder\/ethusdt@aggTrade\/ethusdt@forceOrder\/solusdt@aggTrade\/solusdt@forceOrder$/);
      for (const w of [bn, by, ok, hl]) w.open();
      assert.deepEqual(hl.sent.map((x) => JSON.parse(x).subscription.coin), ['BTC', 'ETH', 'SOL', 'xyz:SP500', 'xyz:XYZ100', 'xyz:GOLD', 'xyz:SILVER', 'xyz:CL']);
      assert.deepEqual(JSON.parse(by.sent[0]).args, ['publicTrade.BTCUSDT', 'allLiquidation.BTCUSDT', 'publicTrade.ETHUSDT', 'allLiquidation.ETHUSDT', 'publicTrade.SOLUSDT', 'allLiquidation.SOLUSDT']);
      assert.deepEqual(JSON.parse(ok.sent[0]).args.at(-1), { channel: 'liquidation-orders', instType: 'SWAP' });
      for (const [v, raw] of allFrames()) ({ binance: bn, bybit: by, okx: ok, hl })[v].msg(raw);
      await sleep(60);
      assert.ok(by.sent.includes('{"op":"ping"}') && ok.sent.includes('ping') && hl.sent.includes('{"method":"ping"}'), 'keep-alive pings');
      for (const c of TRADFI) assert.ok(ctx.files.has(`hub/cvd/${c.toLowerCase()}.json`), `${c} cvd`);
      assert.ok(ctx.files.get('hub/tape/spy/recent.json').rows.every((r) => r.venue === 'hl' && r.usd >= TAPE.min));
      assert.ok(ctx.files.get('hub/tape/btc/recent.json').rows.some((r) => r.venue === 'hl'), 'hl is an extra crypto venue');
      assert.ok(![...ctx.files.keys()].some((k) => /^hub\/liq\/(spy|qqq|gld|slv|uso)\//.test(k)), 'no liquidation files for HL-only coins');
      for (const f of ['hub/cvd/btc.json', 'hub/cvd/eth.json', 'hub/cvd/sol.json', 'hub/tape/btc/recent.json', 'hub/collector/status.json']) assert.ok(ctx.files.has(f), f);
      assert.ok([...ctx.files.keys()].some((k) => k.startsWith('hub/liq/')), 'a liquidation day file');
      const st = ctx.files.get('hub/collector/status.json');
      assert.ok(st.venues.binance.connected && st.venues.okx.msgs > 0);

      // Binance drops the socket (24 h limit): a new one opens after the backoff
      bn.emit('close', { code: 1006 });
      const bn2 = await waitFor(() => FakeWS.live('binance').find((w) => w !== bn));
      assert.ok(bn.closed);
      bn2.open();
      // watchdog: bybit/okx keep answering pings only (no data) → replaced after watchdogMs
      by.msg('{"success":true,"ret_msg":"pong","op":"ping"}'); ok.msg('pong');
      await waitFor(() => by.closed && ok.closed);
      await waitFor(() => FakeWS.all.filter((w) => w.url.includes('okx')).length > 1 && FakeWS.all.filter((w) => w.url.includes('bybit')).length > 1);
      for (const v of ['binance', 'bybit', 'okx', 'hyperliquid']) assert.ok(FakeWS.live(v).length <= 1, `never two ${v} sockets at once`);
      assert.ok(ctx.logs.some((m) => m.startsWith('[collector] binance reconnect: closed 1006')));

      // a socket error + a throwing constructor never escape (retried with backoff)
      const o = await waitFor(() => FakeWS.live('okx')[0]);
      FakeWS.fail = true; o.emit('error', { message: 'ECONNRESET' });
      await sleep(30); FakeWS.fail = false;

      // stop: closes sockets, clears timers, final flush
      (await waitFor(() => FakeWS.live('bybit')[0])).open();
      const before = ctx.writes;
      await svc.stop();
      const n = FakeWS.all.length;
      assert.ok(ctx.writes > before, 'final flush');
      assert.equal(FakeWS.live('').length, 0, 'all sockets closed');
      assert.equal(ctx.files.get('hub/collector/status.json').venues.bybit.connected, false);
      const w = ctx.writes;
      await sleep(120);
      assert.equal(FakeWS.all.length, n, 'no reconnect after stop');
      assert.equal(ctx.writes, w, 'no flush after stop');
      assert.equal(svc.status().running, false);
      assert.ok(ctx.pruned.some(([dir, days]) => dir === 'hub/liq/btc' && days === 30));
      assert.ok(!ctx.pruned.some(([dir]) => dir === 'hub/liq/spy'));
    } finally { FakeWS.fail = false; await svc.stop(); }
  });

  test('restart restores tape + cvd from the data root', async () => {
    FakeWS.all = [];
    const ctx = fakeCtx(), b0 = Math.floor(NOW / 300_000) * 300;
    ctx.files.set('hub/cvd/btc.json', { step: 300, points: [[b0 - 600, 12.5]] });
    ctx.files.set('hub/tape/btc/recent.json', { u: NOW, rows: [{ ts: NOW - 1000, venue: 'okx', side: 'buy', px: 59000, sz: 1, usd: 59000 }] });
    const svc = service({ WebSocketImpl: FakeWS, flushMs: 1e6 });
    await svc.start(ctx);
    const by = FakeWS.live('bybit')[0]; by.open();
    by.msg(JSON.stringify({ topic: 'publicTrade.BTCUSDT', type: 'snapshot', ts: NOW, data: [{ T: NOW, s: 'BTCUSDT', S: 'Sell', v: '10', p: '50000' }] }));
    await svc.stop();
    assert.deepEqual(ctx.files.get('hub/cvd/btc.json').points, [[b0 - 600, 12.5], [b0, 12]]);
    assert.deepEqual(ctx.files.get('hub/tape/btc/recent.json').rows.map((r) => r.usd), [59000, 500000]);
  });
});
