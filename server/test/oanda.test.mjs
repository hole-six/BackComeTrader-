// OANDA v20 feed (lib/market/oanda.mjs), the Swissquote spot-metal fallback (lib/market/swissquote.mjs), their wiring into
// Market / MarketStream / /api/market/*, and oanda-setup.mjs. Nothing leaves the machine: OANDA answers are fixtures in the
// documented v20 wire format (fixtures/oanda/*, UNIX datetimes, fake account ids, no token), Swissquote answers were recorded
// from the public endpoint on 2026-12-04 (fixtures/swissquote/*).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startApp, quietLog } from './helpers.mjs';
import { Market } from '../lib/market/index.mjs';
import { MarketStream } from '../lib/market/stream.mjs';
import { Oanda, OandaPriceStream, parseCandles, parseStreamLine, parseTime, LineSplitter, instrumentOf, GRANULARITY } from '../lib/market/oanda.mjs';
import { parseSwissquote, swissquoteUrl } from '../lib/market/swissquote.mjs';
import { fxDay } from '../lib/market/session.mjs';
import { runSetup, writeOandaEnv, verifyOanda, scrub, HELP } from '../oanda-setup.mjs';
import { parseEnv } from '../lib/config.mjs';

const fixture = (dir, f) => readFileSync(new URL(`./fixtures/${dir}/${f}`, import.meta.url), 'utf8');
const OA = (f) => JSON.parse(fixture('oanda', f));
const SQ_XAU = JSON.parse(fixture('swissquote', 'xau-usd.json'));
const SQ_XAG = JSON.parse(fixture('swissquote', 'xag-usd.json'));
const STREAM = fixture('oanda', 'stream.ndjson');
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const U = (y, m, d, h, mi = 0) => Date.UTC(y, m, d, h, mi) / 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TOKEN = '0123456789abcdef0123456789abcdef-fedcba9876543210fedcba9876543210';
const ACCOUNT = '101-004-12345678-001';

/** A pricing-stream body the test feeds chunk by chunk. */
function pushBody() {
  let ctl;
  const body = new ReadableStream({ start(c) { ctl = c; } });
  const enc = new TextEncoder();
  return { body, push: (s) => ctl.enqueue(enc.encode(s)), end: () => ctl.close() };
}

/** Fake OANDA REST + stream hosts. `streams` collects every pricing-stream connection. */
function fakeOanda() {
  const f = {
    calls: [], streams: [], fail: 0, status: 200,
    async fetch(url, opt = {}) {
      const u = new URL(url);
      f.calls.push({ u, headers: opt.headers || {} });
      if (u.host.startsWith('stream-')) {
        const b = pushBody();
        const s = { u, ...b, signal: opt.signal };
        f.streams.push(s);
        opt.signal?.addEventListener('abort', () => { try { b.end(); } catch { /* closed */ } });
        if (f.status !== 200) return new Response('{"errorMessage":"Insufficient authorization"}', { status: f.status });
        return new Response(b.body, { status: 200 });
      }
      if (f.status !== 200) return json({ errorMessage: 'Insufficient authorization to perform request.' }, f.status);
      if (f.fail > 0) { f.fail--; return json({ errorMessage: 'Service unavailable' }, 503); }
      if (u.pathname === '/v3/accounts') return json(OA('accounts.json'));
      if (u.pathname.endsWith('/instruments')) return json(OA('instruments.json'));
      if (u.pathname.endsWith('/pricing')) return json(OA('pricing-xau.json'));
      const m = /^\/v3\/instruments\/([A-Z0-9_]+)\/candles$/.exec(u.pathname);
      if (m) {
        const g = u.searchParams.get('granularity');
        if (m[1] === 'EUR_USD' && g === 'D') return json(OA('candles-eur-d.json'));
        if (m[1] === 'XAU_USD' && g === 'W') return json(OA('candles-xau-w.json'));
        if (m[1] === 'XAU_USD' && g === 'H4') return json(OA('candles-xau-h4-summer.json'));
        return json({ ...OA('candles-xau-h1.json'), instrument: m[1], granularity: g });
      }
      return json({ errorMessage: 'unexpected ' + u.pathname }, 404);
    },
  };
  return f;
}

async function readyOanda(f, clock) {
  const o = new Oanda({ token: TOKEN, accountId: ACCOUNT, env: 'practice', fetchImpl: f.fetch, now: () => clock.t * 1000, log: quietLog, minGapMs: 0 });
  await o.loadInstruments();
  return o;
}

describe('OANDA candles: mapping and 17:00 New York alignment', () => {
  test('granularity map covers the relay timeframes', () => {
    assert.deepEqual(GRANULARITY, { '1m': 'M1', '5m': 'M5', '15m': 'M15', '30m': 'M30', '1h': 'H1', '4h': 'H4', '1d': 'D', '1w': 'W' });
    assert.equal(instrumentOf('FX:XAUUSD'), 'XAU_USD');
    assert.equal(instrumentOf('FX:EURUSD'), 'EUR_USD');
    assert.equal(instrumentOf('OA:SPX500USD'), 'SPX500_USD');
    assert.equal(instrumentOf('OA:DE30EUR'), 'DE30_EUR');
    assert.equal(instrumentOf('US:AAPL'), null);
    assert.equal(parseTime('1796350591.115000000'), 1796350591);
    assert.equal(parseTime('2026-12-04T10:00:00.123456789Z'), U(2026, 11, 4, 10));
  });

  test('H1: candle start times, mid OHLC, tick volume; the forming candle is kept', () => {
    const bars = parseCandles(OA('candles-xau-h1.json'), '1h');
    assert.equal(bars.length, 3);
    assert.deepEqual(bars[0], { t: 1796342400, o: 3721.405, h: 3725.99, l: 3719.87, c: 3724.615, v: 5120 });
    assert.equal(bars[2].c, 3727.19);
  });

  test('D: OANDA days start 17:00 New York and are labelled with their trading date (00:00 UTC), like the Yahoo FX path', () => {
    const bars = parseCandles(OA('candles-eur-d.json'), '1d');
    // Tue 1 Dec 22:00 UTC (17:00 EST) -> "Wed 2 Dec"
    assert.deepEqual(bars.map((b) => b.t), [U(2026, 11, 2, 0), U(2026, 11, 3, 0), U(2026, 11, 4, 0)]);
    for (const b of bars) assert.equal(b.t, fxDay(b.t - 7200)); // a label is its own trading day
  });

  test('H4 (summer): bars start 17:00 EDT = 21:00 UTC, 4 h apart (TradingView OANDA 4h grid)', () => {
    const bars = parseCandles(OA('candles-xau-h4-summer.json'), '4h');
    assert.deepEqual(bars.map((b) => new Date(b.t * 1000).toISOString()), ['2026-07-14T21:00:00.000Z', '2026-07-15T01:00:00.000Z']);
  });

  test('W: the week that opens Friday 17:00 NY (weeklyAlignment=Friday) is labelled with its Monday', () => {
    const [w] = parseCandles(OA('candles-xau-w.json'), '1w');
    assert.equal(new Date(w.t * 1000).toISOString(), '2026-11-30T00:00:00.000Z');
  });

  test('request: price=M, granularity, count, to, America/New_York + dailyAlignment=17, Bearer + UNIX datetime headers', async () => {
    const f = fakeOanda(); const clock = { t: U(2026, 11, 4, 10) };
    const o = await readyOanda(f, clock);
    await o.candles('XAU_USD', '1h', { count: 300, to: U(2026, 11, 3, 0) });
    const c = f.calls.at(-1);
    assert.equal(c.u.host, 'api-fxpractice.oanda.com');
    assert.equal(c.u.pathname, '/v3/instruments/XAU_USD/candles');
    const q = Object.fromEntries(c.u.searchParams);
    assert.deepEqual({ price: q.price, granularity: q.granularity, count: q.count, to: q.to, tz: q.alignmentTimezone, da: q.dailyAlignment, wa: q.weeklyAlignment },
      { price: 'M', granularity: 'H1', count: '300', to: String(U(2026, 11, 3, 0)), tz: 'America/New_York', da: '17', wa: 'Friday' });
    assert.equal(c.headers.Authorization, 'Bearer ' + TOKEN);
    assert.equal(c.headers['Accept-Datetime-Format'], 'UNIX');
    assert.equal(o.available.has('SPX500_USD'), true);
    assert.equal(o.serves('NAS100_USD'), false); // not on this account
  });

  test('401 pauses OANDA for 5 minutes and the error never carries the token', async () => {
    const f = fakeOanda(); const clock = { t: U(2026, 11, 4, 10) };
    const o = await readyOanda(f, clock);
    f.status = 401;
    await assert.rejects(o.candles('XAU_USD', '1h'), (e) => e.status === 401 && !e.message.includes(TOKEN));
    assert.equal(o.ready, false);
    clock.t += 301;
    assert.equal(o.ready, true);
  });
});

describe('Market with OANDA', () => {
  let f, clock, o, m;
  before(async () => {
    f = fakeOanda(); clock = { t: U(2026, 11, 4, 10) }; // Fri 05:00 New York: FX open
    o = await readyOanda(f, clock);
    m = new Market({ fetchImpl: f.fetch, now: () => clock.t * 1000, log: quietLog, oanda: o });
  });

  test('XAUUSD / EURUSD bars come from OANDA (cached), 4h and 1w exist only for OANDA-served symbols', async () => {
    const r = await m.bars('FX:XAUUSD', '1h', { limit: 500 });
    assert.equal(r.src, 'oanda');
    assert.equal(r.bars.at(-1).c, 3727.19);
    const n = f.calls.length;
    await m.bars('FX:XAUUSD', '1h', { limit: 500 });
    assert.equal(f.calls.length, n, 'second call is served from the cache');
    const d = await m.bars('FX:EURUSD', '1d', { limit: 10 });
    assert.equal(d.bars.at(-1).t, U(2026, 11, 4, 0));
    assert.equal(m.tfAllowed(m.symbol('FX:XAUUSD'), '4h'), true);
    assert.equal(m.tfAllowed(m.symbol('US:AAPL'), '4h'), false);
    assert.equal(m.liveUp(m.symbol('FX:XAUUSD')), 'oanda');
    assert.equal(m.liveUp(m.symbol('FX:AUDUSD')), 'yahoo'); // not on this account
    assert.equal(m.liveUp(m.symbol('US:AAPL')), 'yahoo');
  });

  test('sources(): OANDA on, the ids it serves and the CFD rows the account has', () => {
    const s = m.sources();
    assert.equal(s.oanda.on, true);
    assert.equal(s.oanda.env, 'practice');
    for (const id of ['FX:XAUUSD', 'FX:XAGUSD', 'FX:EURUSD', 'FX:USDJPY', 'OA:SPX500USD', 'OA:DE30EUR']) assert.ok(s.oanda.syms.includes(id), id);
    assert.ok(!s.oanda.syms.includes('FX:AUDUSD'));
    assert.deepEqual(s.oanda.extra.map((r) => r[0]).sort(), ['OA:DE30EUR', 'OA:SPX500USD']);
    assert.ok(!m.catalog().rows.some((r) => r[0] === 'FX:XAUUSD' || r[0].startsWith('OA:')), 'hidden ids stay out of the catalog rows');
  });

  test('without OANDA: spot metals have no relay bars, live price from Swissquote; 4h is refused', async () => {
    const plain = new Market({ fetchImpl: f.fetch, now: () => clock.t * 1000, log: quietLog });
    assert.deepEqual(await plain.bars('FX:XAUUSD', '1h'), { sym: 'FX:XAUUSD', tf: '1h', bars: [], note: 'oanda_unavailable' });
    assert.equal(plain.liveUp(plain.symbol('FX:XAUUSD')), 'sq');
    assert.equal(plain.tfAllowed(plain.symbol('FX:EURUSD'), '4h'), false);
    assert.deepEqual(plain.sources(), { oanda: { on: false, env: null, syms: [], extra: [] }, spot: { src: 'swissquote', syms: ['FX:XAUUSD', 'FX:XAGUSD'] } });
  });
});

describe('OANDA pricing stream: parsing, heartbeats, reconnects', () => {
  test('lines split across chunks, heartbeats recognised, junk ignored', () => {
    const sp = new LineSplitter();
    const text = STREAM + 'not json\n';
    const out = [];
    for (let i = 0; i < text.length; i += 37) out.push(...sp.push(new TextEncoder().encode(text.slice(i, i + 37))));
    assert.deepEqual(out.map((x) => x.type), ['PRICE', 'PRICE', 'HEARTBEAT', 'PRICE', 'HEARTBEAT']);
    assert.deepEqual(out[0], { type: 'PRICE', instrument: 'XAU_USD', t: 1796350590, bid: 3726.875, ask: 3727.505, mid: 3727.19, tradeable: true });
    assert.equal(out[1].mid, 1.16455);
    assert.equal(parseStreamLine('{"type":"PRICE","instrument":"EUR_USD","bids":[],"asks":[]}'), null);
  });

  test('one connection for the watched instruments; prices reach onPrice; a new set reconnects; empty set closes when idle', async () => {
    const f = fakeOanda(); const clock = { t: U(2026, 11, 4, 10) };
    const o = await readyOanda(f, clock);
    const got = [];
    const ps = new OandaPriceStream(o, { onPrice: (p) => got.push(p), log: quietLog, debounceMs: 5, minConnectGapMs: 0, idleMs: 20 });
    ps.setInstruments(['XAU_USD', 'EUR_USD']); ps.setInstruments(['EUR_USD', 'XAU_USD']); // same set: one connection
    await sleep(30);
    assert.equal(f.streams.length, 1);
    const s0 = f.streams[0];
    assert.equal(s0.u.host, 'stream-fxpractice.oanda.com');
    assert.equal(s0.u.pathname, `/v3/accounts/${ACCOUNT}/pricing/stream`);
    assert.equal(s0.u.searchParams.get('instruments'), 'EUR_USD,XAU_USD');
    s0.push(STREAM.slice(0, 100)); s0.push(STREAM.slice(100));
    await sleep(10);
    assert.deepEqual(got.map((p) => p.instrument), ['XAU_USD', 'EUR_USD', 'XAU_USD']);
    assert.equal(ps.stats.heartbeats, 2);
    ps.setInstruments(['XAU_USD']);
    await sleep(30);
    assert.equal(f.streams.length, 2);
    assert.equal(s0.signal.aborted, true, 'the old connection is closed');
    ps.setInstruments([]);
    await sleep(40);
    assert.equal(ps.connected, false);
    ps.close();
  });

  test('backoff: 1 s doubling to 60 s on errors, 5 min after 401; a dead connection (no heartbeat) is replaced', async () => {
    const delays = [];
    const timers = { setTimeout: (fn, ms) => { delays.push(ms); return 0; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {} };
    const ps = new OandaPriceStream({ configured: true }, { timers, log: quietLog });
    for (let i = 0; i < 8; i++) ps.retry();
    assert.deepEqual(delays, [1000, 2000, 4000, 8000, 16000, 32000, 60000, 60000]);
    ps.retry(401);
    assert.equal(delays.at(-1), 300_000);

    const f = fakeOanda(); const clock = { t: U(2026, 11, 4, 10) };
    const o = await readyOanda(f, { t: clock.t });
    let nowMs = 0;
    let dog = null;
    const t2 = { setTimeout: (fn, ms) => setTimeout(fn, Math.min(ms, 5)), clearTimeout, setInterval: (fn) => { dog = fn; return 1; }, clearInterval() {} };
    const ps2 = new OandaPriceStream(o, { timers: t2, log: quietLog, now: () => nowMs, debounceMs: 0, minConnectGapMs: 0 });
    ps2.setInstruments(['XAU_USD']);
    await sleep(20);
    assert.equal(f.streams.length, 1);
    nowMs += 21_000; dog(); // 21 s without a byte
    await sleep(30);
    assert.equal(f.streams.length, 2);
    assert.equal(f.streams[0].signal.aborted, true);
    ps2.close();
  });

  test('a rejected token (401) is not retried quickly', async () => {
    const f = fakeOanda(); const clock = { t: U(2026, 11, 4, 10) };
    const o = await readyOanda(f, clock);
    f.status = 401;
    const delays = [];
    const timers = { setTimeout: (fn, ms) => { delays.push(ms); if (ms <= 5) setTimeout(fn, 0); return 0; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {} };
    const ps = new OandaPriceStream(o, { timers, log: quietLog, debounceMs: 0, minConnectGapMs: 0 });
    ps.setInstruments(['XAU_USD']);
    await sleep(20);
    assert.equal(f.streams.length, 1);
    assert.equal(delays.at(-1), 300_000);
    assert.equal(o.ready, false, 'the relay stops using OANDA until the token works again');
    ps.close();
  });
});

describe('MarketStream fan-out', () => {
  test('two SSE clients, one OANDA connection; ticks coalesced per symbol and pushed to the clients watching them', async () => {
    const f = fakeOanda(); const clock = { t: U(2026, 11, 4, 10) };
    const o = await readyOanda(f, clock);
    const m = new Market({ fetchImpl: f.fetch, now: () => clock.t * 1000, log: quietLog, oanda: o });
    const st = new MarketStream(m, { now: () => clock.t * 1000, log: quietLog, oandaOpts: { debounceMs: 5, minConnectGapMs: 0 } });
    const a = [], b = [];
    const offA = st.subscribe(['FX:XAUUSD'], (t) => a.push(...t));
    const offB = st.subscribe(['FX:XAUUSD', 'FX:EURUSD'], (t) => b.push(...t));
    await sleep(40);
    assert.equal(f.streams.length, 1, 'one upstream connection for every browser');
    assert.equal(f.streams[0].u.searchParams.get('instruments'), 'EUR_USD,XAU_USD');
    assert.equal(f.calls.filter((c) => c.u.pathname === '/v7/finance/spark').length, 0, 'OANDA symbols are not polled on Yahoo');
    f.streams[0].push(STREAM);
    await sleep(300);
    assert.deepEqual(a.map((k) => [k.s, k.p]), [['FX:XAUUSD', 3727.31]], 'two XAU prices in one flush window -> the last one');
    assert.deepEqual(b.map((k) => k.s).sort(), ['FX:EURUSD', 'FX:XAUUSD']);
    assert.equal(b.find((k) => k.s === 'FX:EURUSD').p, 1.16455);
    offA(); offB();
    st.close();
    assert.equal(f.streams[0].signal.aborted, true);
  });

  test('without OANDA the spot metals poll Swissquote (mid of the tightest profile) and fan out', async () => {
    const calls = [];
    const fetchImpl = async (url) => { const u = new URL(url); calls.push(u); return json(u.pathname.endsWith('/XAU/USD') ? SQ_XAU : SQ_XAG); };
    const clock = { t: U(2026, 11, 4, 10) };
    const m = new Market({ fetchImpl, now: () => clock.t * 1000, log: quietLog });
    const st = new MarketStream(m, { now: () => clock.t * 1000, log: quietLog, timers: { setTimeout: () => 0, clearTimeout() {} } });
    const got = [];
    st.subscribe(['FX:XAUUSD', 'FX:XAGUSD'], (t) => got.push(...t));
    await st.run('sq');
    assert.equal(calls.length, 2);
    assert.equal(calls[0].host, 'forex-data-feed.swissquote.com');
    assert.deepEqual(Object.fromEntries(got.map((k) => [k.s, k.p])), { 'FX:XAUUSD': 3727.19, 'FX:XAGUSD': 45.46905 });
    assert.equal(got[0].t, 1796350591);
    await st.run('yahoo');
    assert.equal(calls.length, 2, 'spot metals never go to Yahoo');
    st.close();
  });
});

describe('Swissquote parser', () => {
  test('elite profile mid, newest platform row; prime when elite is missing; bad payloads -> null', () => {
    assert.deepEqual(parseSwissquote(SQ_XAU), { bid: 3726.938, ask: 3727.442, mid: 3727.19, t: 1796350591, profile: 'elite' });
    const noElite = SQ_XAU.map((r) => ({ ...r, spreadProfilePrices: r.spreadProfilePrices.filter((p) => p.spreadProfile !== 'elite') }));
    assert.equal(parseSwissquote(noElite).profile, 'prime');
    assert.equal(parseSwissquote(noElite).mid, +((3726.871 + 3727.509) / 2).toPrecision(8)); // first platform row of the newest ts
    assert.equal(parseSwissquote(null), null);
    assert.equal(parseSwissquote([{ spreadProfilePrices: [{ spreadProfile: 'elite', bid: 3727, ask: 3600 }] }]), null); // crossed
    assert.equal(swissquoteUrl('FX:XAUUSD'), 'https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD');
    assert.equal(swissquoteUrl('FX:EURUSD'), null);
  });
});

describe('/api/market/sources and OANDA-only timeframes over HTTP (OANDA not configured)', () => {
  let t;
  before(async () => { t = await startApp({ google: false, smtp: false }); });
  after(() => t.close());

  test('sources says OANDA is off and names the Swissquote spot ids; 4h on a Yahoo symbol is a 400', async () => {
    const r = await fetch(t.base + '/api/market/sources');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('cache-control'), /max-age=60/);
    const j = await r.json();
    assert.equal(j.data.oanda.on, false);
    assert.deepEqual(j.data.spot.syms, ['FX:XAUUSD', 'FX:XAGUSD']);
    const b = await fetch(t.base + '/api/market/bars?sym=FX:EURUSD&tf=4h');
    assert.equal(b.status, 400);
    assert.equal((await b.json()).message, 'bad_timeframe');
    const h = await (await fetch(t.base + '/api/health')).json();
    assert.equal(h.data.oanda, 'not_configured');
  });
});

describe('oanda-setup.mjs', () => {
  function memFs(initial = '') {
    const files = new Map(); const modes = new Map();
    if (initial) files.set('/etc/backcomtrader/api.env', initial);
    return {
      files, modes,
      readFileSync: (p) => { if (!files.has(p)) { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e; } return files.get(p); },
      writeFileSync: (p, body, o) => { files.set(p, body); modes.set(p, o?.mode); },
      chmodSync: (p, mode) => modes.set(p, mode),
      mkdirSync() {},
    };
  }
  const target = '/etc/backcomtrader/api.env';

  test('--help works without a config file or network', async () => {
    const lines = [];
    const code = await runSetup({ args: ['--help'], out: (s) => lines.push(s), read: async () => { throw new Error('no prompt'); }, target, fs: memFs() });
    assert.equal(code, 0);
    assert.equal(lines.join('\n'), HELP);
    assert.match(HELP, /oanda-setup\.mjs/);
  });

  test('writes OANDA_* (mode 600, other keys kept), finds the account, test-prices XAU_USD, never prints the token', async () => {
    const f = fakeOanda();
    const fs = memFs('SESSION_SECRET=keepme-keepme-keepme-keepme-keepme\nOANDA_ENV=live\n');
    const lines = []; const prompts = [];
    let restarted = 0;
    const answers = [TOKEN, ''];
    const code = await runSetup({ args: [], out: (s) => lines.push(s), read: async (q, mask) => { prompts.push([q, mask]); return answers.shift(); }, fetchImpl: f.fetch, target, fs,
      isRoot: true, restart: async () => { restarted++; return 'restarted'; } });
    assert.equal(code, 0);
    assert.equal(prompts[0][1], true, 'the token prompt is masked');
    const printed = lines.join('\n') + prompts.map((p) => p[0]).join('\n');
    assert.ok(!printed.includes(TOKEN), 'token never printed');
    assert.ok(!printed.includes(ACCOUNT), 'only the last 4 characters of the account id');
    assert.ok(lines.includes('ok: account …-001 (live), XAU_USD bid/ask 3726.875/3727.505'), lines.join('\n'));
    // the env file
    const env = parseEnv(fs.files.get(target));
    assert.deepEqual({ t: env.OANDA_API_TOKEN, a: env.OANDA_ACCOUNT_ID, e: env.OANDA_ENV, s: env.SESSION_SECRET },
      { t: TOKEN, a: ACCOUNT, e: 'live', s: 'keepme-keepme-keepme-keepme-keepme' });
    assert.equal(fs.modes.get(target), 0o600);
    assert.equal(restarted, 1);
    assert.equal(f.calls.find((c) => c.u.pathname === '/v3/accounts').u.host, 'api-fxtrade.oanda.com', 'current env "live" kept on Enter');
  });

  test('a rejected token writes nothing and the message is scrubbed', async () => {
    const f = fakeOanda(); f.status = 401;
    const fs = memFs('PORT=4700\n');
    const lines = [];
    const answers = [TOKEN, 'practice'];
    const code = await runSetup({ args: [], out: (s) => lines.push(s), read: async () => answers.shift(), fetchImpl: f.fetch, target, fs, isTTY: false });
    assert.equal(code, 1);
    assert.equal(fs.files.get(target), 'PORT=4700\n');
    assert.match(lines.join('\n'), /rejected the token/);
    assert.ok(!lines.join('\n').includes(TOKEN));
    assert.equal(scrub(`Bearer ${TOKEN} failed`, TOKEN), 'Bearer <token> failed');
  });

  test('several accounts: asks which one (by last 4 only); writeOandaEnv replaces existing keys in place', async () => {
    const f = fakeOanda();
    const base = f.fetch;
    f.fetch = async (url, o) => (new URL(url).pathname === '/v3/accounts' ? json(OA('accounts-two.json')) : base(url, o));
    const shown = [];
    const r = await verifyOanda({ token: TOKEN, env: 'practice', fetchImpl: f.fetch, pick: async (ids) => { shown.push(...ids); return ids[1]; } });
    assert.equal(r.accountId, '101-004-12345678-002');
    assert.deepEqual(r.xau, { bid: 3726.875, ask: 3727.505 });
    const fs = memFs(`A=1\nOANDA_API_TOKEN=old\nB=2\n`);
    writeOandaEnv(target, { token: TOKEN, accountId: r.accountId, env: 'practice' }, fs);
    assert.equal(fs.files.get(target), `A=1\nOANDA_API_TOKEN=${TOKEN}\nB=2\nOANDA_ACCOUNT_ID=101-004-12345678-002\nOANDA_ENV=practice\n`);
  });
});
