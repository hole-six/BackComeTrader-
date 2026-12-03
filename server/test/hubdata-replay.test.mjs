// Chart hub replay feed (/api/hub/replay/*) + the shared hub-data infra (DataStore, Scheduler helpers).
// Upstreams are faked (Yahoo chart API, VNDirect dchart); nothing leaves the machine.
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, statSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startApp } from './helpers.mjs';
import { DataStore } from '../lib/hubdata/store.mjs';
import { Scheduler, every, dailyAfterIct, vnHours } from '../lib/hubdata/scheduler.mjs';
import { aggregateRows, mergeRows, normalizeBarsQuery } from '../lib/hubdata/replay.mjs';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Deterministic 5m / 1h / 1d bars for any window: price = 1 + t/1e9, every slot filled (FX style). */
function fakeUpstreams() {
  const f = {
    calls: [], fail: false,
    async fetch(url) {
      const u = new URL(url);
      f.calls.push(u);
      if (f.fail) return json({ error: 'boom' }, 500);
      if (u.host === 'dchart-api.vndirect.com.vn' || u.host === 'histdatafeed.vps.com.vn') {
        const res = u.searchParams.get('resolution'); const step = res === 'D' ? 86400 : Number(res) * 60;
        const from = +u.searchParams.get('from'), to = +u.searchParams.get('to');
        const t = []; for (let x = Math.ceil(from / step) * step; x < to && t.length < 20000; x += step) t.push(x);
        return json({ t, o: t.map(() => 20), h: t.map(() => 21), l: t.map(() => 19), c: t.map(() => 20.5), v: t.map(() => 100), s: 'ok' });
      }
      if (/finance\.yahoo\.com$/.test(u.host)) {
        const iv = u.searchParams.get('interval'); const step = { '5m': 300, '60m': 3600, '1d': 86400, '1m': 60, '15m': 900, '30m': 1800 }[iv];
        const from = +u.searchParams.get('period1'), to = +u.searchParams.get('period2');
        const ts = []; for (let x = Math.ceil(from / step) * step; x < to && ts.length < 20000; x += step) ts.push(x);
        const p = ts.map((x) => 1 + x / 1e9);
        return json({ chart: { result: [{ meta: { gmtoffset: 0 }, timestamp: ts, indicators: { quote: [{ open: p, high: p.map((v) => v + 0.001), low: p.map((v) => v - 0.001), close: p, volume: ts.map(() => 0) }] } }], error: null } });
      }
      return json({ error: 'unexpected host' }, 599);
    },
  };
  return f;
}

describe('hub replay feed', () => {
  let t, up, c, dir;
  before(async () => {
    dir = mkdtempSync(join(tmpdir(), 'bct-replay-'));
    t = await startApp({ google: false, smtp: false, env: { HUB_REPLAY_DIR: join(dir, 'replay'), HUB_DATA_DIR: join(dir, 'data') } });
    up = fakeUpstreams();
    t.app.market.fetchImpl = up.fetch;
    c = t.client();
  });
  after(async () => { await t.close(); rmSync(dir, { recursive: true, force: true }); });
  beforeEach(() => { up.calls.length = 0; up.fail = false; t.app.limiter.reset('rp:127.0.0.1'); });
  const nowS = () => Math.floor(t.app.now() / 1000);

  test('manifest: FX, metals, oil, indices, VN and US symbols with their relay source', async () => {
    const r = await c.get('/api/hub/replay/manifest');
    assert.equal(r.status, 200);
    const m = r.body.data;
    assert.equal(m.v, 1); assert.equal(m.tf, '5m');
    for (const k of ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'XAGUSD', 'WTI', 'SPX500', 'NAS100', 'DE30', 'JP225', 'VNINDEX', 'VN30', 'HPG', 'FPT', 'AAPL', 'SPY']) assert.ok(m.symbols[k], k);
    assert.equal(m.symbols.XAUUSD.src, 'FUT:GC');
    assert.equal(m.symbols.EURUSD.fx, true);
    assert.equal(m.symbols.HPG.src, 'VN:HPG');
    assert.equal(m.symbols.HPG.group, 'vn');
    // before the first sync, `first` sits inside the relay's own intraday window
    assert.ok(m.symbols.EURUSD.first > nowS() - 60 * 86400 && m.symbols.EURUSD.first < nowS());
    assert.match(r.headers.get('cache-control'), /max-age=300/);
  });

  test('bars: strict query validation, unknown symbols are 404, no upstream call', async () => {
    for (const [q, code] of [['sym=EUR/USD&tf=5m', 'bad_symbol'], ['sym=EURUSD&tf=2m', 'bad_timeframe'], ['sym=EURUSD&tf=5m&limit=0', 'bad_limit'], ['sym=EURUSD&tf=5m&limit=5001', 'bad_limit'], ['sym=EURUSD&tf=5m&end=12', 'bad_end'], ['sym=EURUSD&tf=5m&end=abc', 'bad_end']]) {
      const r = await c.get('/api/hub/replay/bars?' + q);
      assert.equal(r.status, 400, q); assert.equal(r.body.message, code, q);
    }
    const r = await c.get('/api/hub/replay/bars?sym=ZZZZ&tf=5m');
    assert.equal(r.status, 404);
    assert.equal(up.calls.length, 0);
  });

  test('normalizeBarsQuery clamps a forward page to the forming bar', () => {
    const n = 1_800_000_000;
    const q = normalizeBarsQuery(new URLSearchParams(`sym=eurusd&tf=5m&end=${n + 5 * 86400}&limit=1000`), n);
    assert.equal(q.sym, 'EURUSD'); assert.equal(q.end, n + 86400); assert.equal(q.limit, 1000);
  });

  test('sync copies closed 5m bars into monthly files; bars read the store, are ascending, t < end, and respect limit', async () => {
    const info = await t.app.hubdata.replay.syncAll();
    assert.ok(info.symbols >= 60); assert.deepEqual(info.failed, []);
    const files = readdirSync(join(dir, 'replay', 'EURUSD'));
    assert.ok(files.some((f) => /^\d{4}-\d{2}\.json$/.test(f)));
    // atomic writes leave no temp files, and nginx-readable modes are set explicitly (POSIX only)
    assert.ok(!files.some((f) => f.endsWith('.tmp')));
    if (process.platform !== 'win32') assert.equal(statSync(join(dir, 'replay', 'EURUSD', files[0])).mode & 0o777, 0o644);
    const rows = JSON.parse(readFileSync(join(dir, 'replay', 'EURUSD', files[files.length - 1]), 'utf8'));
    assert.ok(rows.every((r) => r[0] + 300 <= nowS()), 'only closed bars are stored');
    // VN symbols sync from VNDirect
    assert.ok(up.calls.some((u) => u.host === 'dchart-api.vndirect.com.vn' && u.searchParams.get('symbol') === 'HPG' && u.searchParams.get('resolution') === '5'));
    // a second sync adds nothing new
    up.calls.length = 0;
    const again = await t.app.hubdata.replay.sync('EURUSD');
    assert.equal(again.added, 0);

    up.calls.length = 0;
    const end = nowS() - 10 * 86400;
    const r = await c.get(`/api/hub/replay/bars?sym=EURUSD&tf=5m&end=${end}&limit=500`);
    assert.equal(r.status, 200);
    const bars = r.body.data;
    assert.equal(bars.length, 500);
    assert.ok(bars.every((b, i) => b.length === 6 && b[0] < end && (!i || b[0] > bars[i - 1][0])));
    assert.equal(bars[bars.length - 1][0], Math.floor((end - 1) / 300) * 300);
    assert.equal(up.calls.length, 0, 'history inside the store needs no upstream call');
    assert.match(r.headers.get('cache-control'), /max-age=3600/);

    const m = (await c.get('/api/hub/replay/manifest')).body.data;
    assert.ok(m.symbols.EURUSD.first <= bars[0][0]);
  });

  test('15m / 30m aggregate the stored 5m bars; 4h folds 1h bars from the relay', async () => {
    const end = nowS() - 5 * 86400;
    const r15 = (await c.get(`/api/hub/replay/bars?sym=EURUSD&tf=15m&end=${end}&limit=100`)).body.data;
    assert.equal(r15.length, 100);
    assert.ok(r15.every((b) => b[0] % 900 === 0 && b[0] < end));
    const r4 = (await c.get('/api/hub/replay/bars?sym=XAUUSD&tf=4h&limit=50')).body.data;
    assert.equal(r4.length, 50);
    assert.ok(r4.every((b) => b[0] % 14400 === 0));
    assert.ok(up.calls.some((u) => u.searchParams.get('interval') === '60m'));
  });

  test('latest page merges the relay tail after the store; 1d history comes from the relay', async () => {
    const r = (await c.get('/api/hub/replay/bars?sym=AAPL&tf=5m&limit=3')).body.data;
    assert.equal(r.length, 3);
    assert.ok(r[2][0] >= Math.floor(nowS() / 300) * 300 - 300);
    const d = (await c.get('/api/hub/replay/bars?sym=VNINDEX&tf=1d&limit=200')).body.data;
    assert.equal(d.length, 200);
    assert.ok(d.every((b) => b[0] % 86400 === 0));
  });

  test('upstream failure on an uncached window is a 502 JSON error', async () => {
    up.fail = true;
    const r = await c.get('/api/hub/replay/bars?sym=GBPJPY&tf=1h&end=' + (nowS() - 400 * 86400) + '&limit=10');
    assert.equal(r.status, 502);
    assert.equal(r.body.message, 'upstream_unavailable');
  });
});

describe('hub data infra', () => {
  test('DataStore: atomic write, validation keeps the last good file, path traversal refused', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bct-store-'));
    try {
      const s = new DataStore({ dir });
      await s.writeJson('analysis/a.json', { rows: [1] }, { validate: (o) => o.rows.length > 0 });
      await assert.rejects(s.writeJson('analysis/a.json', { rows: [] }, { validate: (o) => o.rows.length > 0 }), /kept the last good file/);
      assert.deepEqual(await s.readJson('analysis/a.json'), { rows: [1] });
      await assert.rejects(s.writeJson('../x.json', {}), /bad data path/);
      await assert.rejects(s.writeJson('analysis/../../x.json', {}), /bad data path/);
      await assert.rejects(s.writeJson('/etc/x.json', {}), /bad data path/);
      assert.deepEqual(readdirSync(join(dir, 'analysis')), ['a.json']);
      writeFileSync(join(dir, 'analysis', 'broken.json'), '{');
      assert.equal(await s.readJson('analysis/broken.json', 'fallback'), 'fallback');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('aggregateRows / mergeRows', () => {
    assert.deepEqual(aggregateRows([[0, 1, 2, 0.5, 1.5, 1], [300, 1.5, 3, 1, 2, 2], [900, 2, 2, 2, 2, 1]], 900), [[0, 1, 3, 0.5, 2, 3], [900, 2, 2, 2, 2, 1]]);
    assert.deepEqual(mergeRows([[0, 1, 1, 1, 1, 0], [300, 2, 2, 2, 2, 0]], [[300, 3, 3, 3, 3, 0], [600, 4, 4, 4, 4, 0]]).map((r) => r[1]), [1, 3, 4]);
  });

  test('schedule helpers: every, daily after hh:mm ICT, VN hours', () => {
    const t = Date.UTC(2026, 11, 3, 12, 0); // 19:00 ICT Thursday
    assert.equal(every(60_000)(t, 0, 0), true);
    assert.equal(every(60_000)(t, t - 1000, t - 1000), false);
    const d = dailyAfterIct(19, 20);
    assert.equal(d(t, Date.UTC(2026, 11, 2, 12, 30)), false, '19:00 ICT: yesterday 19:30 run still counts');
    assert.equal(d(t + 25 * 60_000, Date.UTC(2026, 11, 2, 12, 30)), true, '19:25 ICT: due again');
    assert.equal(d(t + 25 * 60_000, t + 21 * 60_000), false);
    assert.equal(vnHours(Date.UTC(2026, 11, 3, 2, 0)), true); // 09:00 ICT Thu
    assert.equal(vnHours(Date.UTC(2026, 11, 3, 8, 6)), false); // 15:06 ICT
    assert.equal(vnHours(Date.UTC(2026, 11, 5, 3, 0)), false); // Saturday
  });

  test('Scheduler: one run at a time, failure recorded and retried after retryMs', async () => {
    let clock = 1_000_000, n = 0, fail = true;
    const s = new Scheduler({ jobs: [{ key: 'j', due: every(1000), retryMs: 5000, run: async () => { n++; if (fail) throw new Error('nope'); return { ok: 1 }; } }], ctx: {}, now: () => clock, log: { warn() {} } });
    s.tick(); await new Promise((r) => setImmediate(r));
    assert.equal(n, 1); assert.equal(s.status().j.last_error, 'nope');
    clock += 2000; s.tick(); await new Promise((r) => setImmediate(r));
    assert.equal(n, 1, 'waits retryMs after a failure');
    clock += 4000; fail = false; s.tick(); await new Promise((r) => setImmediate(r));
    assert.equal(n, 2); assert.equal(s.status().j.last_error, null); assert.deepEqual(s.status().j.info, { ok: 1 });
  });
});
