// Market-data relay (/api/market/*): catalog, bar shape, caching (memory + SQLite), strict symbol validation (no SSRF),
// upstream fallback and failure -> 502 JSON, quotes, per-IP limit. Upstreams are faked; nothing leaves the machine.
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers.mjs';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Fake upstreams: TradingView-UDF history for the VN feeds and the Yahoo chart API. `fail` lists hosts that answer 500. */
function fakeUpstreams(nowMs) {
  const f = {
    calls: [], fail: new Set(),
    async fetch(url) {
      const u = new URL(url);
      f.calls.push(u);
      if (f.fail.has(u.host)) return json({ error: 'boom' }, 500);
      const nowS = Math.floor(nowMs() / 1000);
      if (u.host === 'dchart-api.vndirect.com.vn' || u.host === 'histdatafeed.vps.com.vn') {
        const res = u.searchParams.get('resolution');
        const step = res === 'D' ? 86400 : Number(res) * 60;
        const end = Math.floor(nowS / step) * step;
        const t = [end - 2 * step, end - step, end];
        return json({ t, o: [20, 20.1, 20.2], h: [20.3, 20.4, 20.5], l: [19.9, 20, 20.1], c: [20.1, 20.2, 20.3], v: [100, 200, 300], s: 'ok' });
      }
      if (/finance\.yahoo\.com$/.test(u.host)) {
        const sym = decodeURIComponent(u.pathname.split('/').pop());
        if (sym === 'NOPE') return json({ chart: { result: null, error: { code: 'Not Found', description: 'No data found' } } }, 404);
        const daily = u.searchParams.get('interval') === '1d';
        const step = daily ? 86400 : 300;
        // daily points at 14:30 UTC (exchange open, gmtoffset -18000), intraday aligned + one live partial point
        const base = daily ? Math.floor(nowS / 86400) * 86400 - 2 * 86400 + 52200 : Math.floor(nowS / 300) * 300 - 600;
        const ts = [base, base + step, base + 2 * step];
        const q = { open: [100, 101, 102], high: [101.5, 102.5, 103.5], low: [99.5, 100.5, 101.5], close: [101.00000244140625, 102, 103], volume: [10, 20, 30] };
        if (!daily) { ts.push(base + 2 * step + 17); q.open.push(103); q.high.push(104); q.low.push(102); q.close.push(103.5); q.volume.push(31); }
        return json({ chart: { result: [{ meta: { symbol: sym, gmtoffset: -18000 }, timestamp: ts, indicators: { quote: [q] } }], error: null } });
      }
      return json({ error: 'unexpected host' }, 599);
    },
  };
  return f;
}

describe('market relay', () => {
  let t, up, c;
  before(async () => {
    t = await startApp({ google: false, smtp: false });
    up = fakeUpstreams(t.app.now);
    t.app.market.fetchImpl = up.fetch;
    c = t.client();
  });
  after(() => t.close());
  beforeEach(() => { up.calls.length = 0; up.fail.clear(); t.app.limiter.reset('mkt:127.0.0.1'); });

  test('symbols: catalog of VN, US, CME, FX and macro rows, cacheable', async () => {
    const r = await c.get('/api/market/symbols');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('cache-control'), /max-age=86400/);
    const rows = new Map(r.body.data.rows.map((x) => [x[0], x]));
    assert.ok(r.body.data.count > 3000);
    assert.deepEqual(rows.get('VN:HPG').slice(2, 4), ['HOSE', 'stock']);
    for (const id of ['VN:HHP', 'VN:PHP', 'VN:VNINDEX', 'VN:VN30', 'VN:HNXINDEX', 'VN:UPCOMINDEX', 'US:AAPL', 'US:HPE', 'US:HPQ', 'US:MCHP', 'US:DOC', 'US:SPY',
      'FUT:ES', 'FUT:NQ', 'FUT:GC', 'FUT:CL', 'FUT:ZN', 'FUT:6E', 'FUT:6J', 'FX:EURUSD', 'FX:USDJPY', 'M:DXY', 'M:US10Y', 'M:VIX']) assert.ok(rows.has(id), id);
    assert.equal(rows.get('M:DXY')[4], 'fx');
    assert.equal(rows.get('FUT:CC')[4], 'd');
    assert.equal(up.calls.length, 0);
  });

  test('bars: VN shape, upstream mapping, memory cache for 15 s', async () => {
    const r = await c.get('/api/market/bars?sym=VN:HPG&tf=5m&limit=2');
    assert.equal(r.status, 200, r.text);
    assert.equal(r.body.success, true);
    const { sym, tf, bars } = r.body.data;
    assert.equal(sym, 'VN:HPG'); assert.equal(tf, '5m');
    assert.equal(bars.length, 2);
    assert.deepEqual(Object.keys(bars[0]).sort(), ['c', 'h', 'l', 'o', 't', 'v']);
    assert.ok(bars[0].t < bars[1].t && bars[1].t % 300 === 0);
    assert.equal(up.calls.length, 1);
    assert.equal(up.calls[0].host, 'dchart-api.vndirect.com.vn');
    assert.equal(up.calls[0].searchParams.get('symbol'), 'HPG');
    assert.equal(up.calls[0].searchParams.get('resolution'), '5');
    // same limit bucket -> served from memory
    assert.equal((await c.get('/api/market/bars?sym=VN:HPG&tf=5m&limit=3')).body.data.bars.length, 3);
    assert.equal(up.calls.length, 1);
    t.advance(16_000);
    await c.get('/api/market/bars?sym=VN:HPG&tf=5m&limit=3');
    assert.equal(up.calls.length, 2);
  });

  test('bars: VN indices map to the upstream index codes', async () => {
    await c.get('/api/market/bars?sym=VN:HNXINDEX&tf=1d&limit=5');
    assert.equal(up.calls[0].searchParams.get('symbol'), 'HNX');
    assert.equal(up.calls[0].searchParams.get('resolution'), 'D');
  });

  test('bars: history pages are cached on disk (SQLite) and survive a memory flush', async () => {
    const to = Math.floor(t.app.now() / 1000) - 10 * 86400;
    const r = await c.get(`/api/market/bars?sym=VN:VCB&tf=1h&limit=100&to=${to}`);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('cache-control'), /max-age=3600/);
    const n = t.app.db.prepare("SELECT COUNT(*) AS n FROM market_cache WHERE k LIKE 'b|VN:VCB|1h|%'").get().n;
    assert.equal(n, 1);
    t.app.market.mem.clear();
    const again = await c.get(`/api/market/bars?sym=VN:VCB&tf=1h&limit=100&to=${to}`);
    assert.deepEqual(again.body.data, r.body.data);
    assert.equal(up.calls.length, 1);
    assert.ok(t.app.market.stats.diskHit >= 1);
  });

  test('bars: Yahoo for US/CME/FX/macro, daily bars at 00:00 UTC, live point merged, float noise trimmed', async () => {
    const d = await c.get('/api/market/bars?sym=US:BRK.B&tf=1d&limit=10');
    assert.equal(d.status, 200, d.text);
    assert.equal(decodeURIComponent(up.calls[0].pathname), '/v8/finance/chart/BRK-B');
    assert.equal(up.calls[0].searchParams.get('interval'), '1d');
    assert.ok(d.body.data.bars.every((b) => b.t % 86400 === 0));
    assert.equal(d.body.data.bars[0].c, 101);
    const i = await c.get('/api/market/bars?sym=FUT:GC&tf=5m&limit=50');
    assert.equal(decodeURIComponent(up.calls[1].pathname), '/v8/finance/chart/GC=F');
    const bars = i.body.data.bars;
    assert.equal(bars.length, 3);
    assert.ok(bars.every((b) => b.t % 300 === 0));
    assert.equal(bars[2].c, 103.5);
    await c.get('/api/market/bars?sym=FX:EURUSD&tf=1h&limit=10');
    await c.get('/api/market/bars?sym=M:US10Y&tf=15m&limit=10');
    assert.deepEqual(up.calls.slice(2).map((u) => decodeURIComponent(u.pathname.split('/').pop())), ['EURUSD=X', '^TNX']);
    assert.equal(up.calls[2].searchParams.get('interval'), '60m');
  });

  test('bars: daily-only symbols answer intraday with an empty list and a note', async () => {
    const r = await c.get('/api/market/bars?sym=FUT:CC&tf=5m&limit=10');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.data.bars, []);
    assert.equal(r.body.data.note, 'daily_only');
    assert.equal(up.calls.length, 0);
  });

  test('validation: strict symbol regex + catalog whitelist, tf/limit/to checks; nothing reaches an upstream', async () => {
    const bad = [
      ['sym=http://169.254.169.254/latest&tf=1d', 400, 'bad_symbol'],
      ['sym=VN:HPG/../../x&tf=1d', 400, 'bad_symbol'],
      ['sym=VN:HPG%3Fx%3D1&tf=1d', 400, 'bad_symbol'],
      ['sym=US:AAPL%23&tf=1d', 400, 'bad_symbol'],
      ['sym=hpg&tf=1d', 400, 'bad_symbol'],
      ['sym=XX:HPG&tf=1d', 400, 'bad_symbol'],
      ['sym=US:%5EGSPC&tf=1d', 400, 'bad_symbol'],
      ['sym=VN:ZZZZ9&tf=1d', 404, 'unknown_symbol'],
      ['sym=VN:HPG&tf=2h', 400, 'bad_timeframe'],
      ['sym=VN:HPG&tf=1d&limit=0', 400, 'bad_limit'],
      ['sym=VN:HPG&tf=1d&limit=9999', 400, 'bad_limit'],
      ['sym=VN:HPG&tf=1d&to=abc', 400, 'bad_to'],
      ['sym=VN:HPG&tf=1d&to=99999999999', 400, 'bad_to'],
    ];
    for (const [q, status, msg] of bad) {
      const r = await c.get('/api/market/bars?' + q);
      assert.equal(r.status, status, q);
      assert.equal(r.body.success, false);
      assert.equal(r.body.message, msg, q);
    }
    assert.equal((await c.get('/api/market/quotes?syms=VN:HPG,javascript:alert(1)')).status, 400);
    assert.equal((await c.get('/api/market/quotes?syms=' + Array.from({ length: 41 }, (_, k) => 'VN:A' + k).join(','))).status, 400);
    assert.equal(up.calls.length, 0);
    assert.equal((await c.post('/api/market/bars?sym=VN:HPG&tf=1d', {})).status, 405);
  });

  test('upstream failure: VN falls back to the second feed; all feeds down -> 502 JSON', async () => {
    up.fail.add('dchart-api.vndirect.com.vn');
    const r = await c.get('/api/market/bars?sym=VN:FPT&tf=1d&limit=5');
    assert.equal(r.status, 200);
    assert.deepEqual(up.calls.map((u) => u.host), ['dchart-api.vndirect.com.vn', 'histdatafeed.vps.com.vn']);
    up.fail.add('histdatafeed.vps.com.vn');
    const r2 = await c.get('/api/market/bars?sym=VN:MWG&tf=1d&limit=5');
    assert.equal(r2.status, 502);
    assert.match(r2.headers.get('content-type'), /application\/json/);
    assert.deepEqual(r2.body, { success: false, message: 'upstream_unavailable', data: null });
    up.fail.add('query1.finance.yahoo.com'); up.fail.add('query2.finance.yahoo.com');
    const r3 = await c.get('/api/market/bars?sym=US:MSFT&tf=1h&limit=5');
    assert.equal(r3.status, 502);
    assert.equal(r3.body.message, 'upstream_unavailable');
    // failures are not cached: the next call retries
    up.fail.clear();
    assert.equal((await c.get('/api/market/bars?sym=US:MSFT&tf=1h&limit=5')).status, 200);
  });

  test('quotes: last + day change from daily bars; upstream down -> 502', async () => {
    const r = await c.get('/api/market/quotes?syms=VN:SSI,US:NVDA,US:NVDA');
    assert.equal(r.status, 200);
    assert.deepEqual(Object.keys(r.body.data).sort(), ['US:NVDA', 'VN:SSI']);
    const q = r.body.data['VN:SSI'];
    assert.equal(q.last, 20.3);
    assert.equal(q.prev, 20.2);
    assert.ok(Math.abs(q.chgPct - (20.3 - 20.2) / 20.2 * 100) < 1e-9);
    up.fail.add('dchart-api.vndirect.com.vn'); up.fail.add('histdatafeed.vps.com.vn');
    assert.equal((await c.get('/api/market/quotes?syms=VN:ACB')).status, 502);
  });

  test('per-IP limit: 240 market requests a minute, then 429 with Retry-After', async () => {
    let last;
    for (let k = 0; k < 241; k++) last = await c.get('/api/market/symbols');
    assert.equal(last.status, 429);
    assert.ok(Number(last.headers.get('retry-after')) > 0);
    t.advance(61_000);
    assert.equal((await c.get('/api/market/symbols')).status, 200);
  });
});
