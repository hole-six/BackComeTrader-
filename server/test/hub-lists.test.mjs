// Chart hub list API (/api/hub/list/*, server/lib/hub-lists.mjs): paging, sorting, filters, search, facets, bad
// parameters, size cap, caching headers, per-symbol rows, the symbol list, reload on file change, and the board numbers
// against the page's own core (BCHubSigCore in assets/js/pages/hub-signal.js). Fixture files are generated here.
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { HubLists, indexRow, parseQuery, runQuery, MAX_SIZE } from '../lib/hub-lists.mjs';
import { loadCore } from '../lib/hub-runtime.mjs';

const SIG = loadCore('hub-signal.js');
const T0 = Date.UTC(2026, 10, 1);
// deterministic pseudo-random rows: every 4th row LONG, some rows without price / regimes, varied names
function fakeBoard(n, kind, seed = 7) {
  let x = seed; const rnd = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  const order = [], rows = {};
  for (let i = 0; i < n; i++) {
    const sym = (kind === 'vn' ? 'V' : kind === 'us' ? 'U' : 'S') + String(i).padStart(3, '0') + (i % 10 === 3 ? 'X' : '');
    const p0 = 5 + rnd() * 200, long = i % 4 === 0;
    const g = [{ t: T0, s: 1, p: +(p0 * 0.9).toFixed(2), x: +(p0 * 0.8).toFixed(2) }, { t: T0 + 864e5 * 5, s: 0, p: +(p0 * 1.05).toFixed(2), x: +(p0 * 1.2).toFixed(2) }];
    if (long) g.push({ t: T0 + 864e5 * 9, s: 1, p: +(p0 * 0.97).toFixed(2), x: +(p0 * 0.9).toFixed(2) });
    const last = g[g.length - 1];
    const sp = { 7: Array.from({ length: 7 }, () => +(p0 * (0.9 + rnd() * 0.2)).toFixed(2)), 30: Array.from({ length: 30 }, () => +(p0 * (0.9 + rnd() * 0.2)).toFixed(2)), 365: Array.from({ length: 52 }, () => +(p0 * (0.5 + rnd())).toFixed(2)) };
    const reg = [-1, 0, 1, 2];
    rows[sym] = { g, n: long ? 1 : 0, ne: last.p, ns: +(last.p * (long ? 0.92 : 1.08)).toFixed(2), nt: last.t, nb: 3, p: i % 17 === 5 ? null : +p0.toFixed(2),
      rd: i % 13 === 7 ? null : reg[i % 4], rw: reg[(i * 7) % 4], sp, nm: kind === 'spot' ? undefined : (i % 9 === 0 ? 'Alpha Holdings ' : 'Beta Corp ') + i, lq: 1e9 - i };
    order.push(sym);
  }
  return { u: Date.now(), engine: 'bct-pivot-v2', total: n, order, rows };
}

describe('hub list API', () => {
  let t, c, dir, boards;
  const sig = (p) => join(dir, 'data', 'hub', 'signals', p);
  before(async () => {
    dir = mkdtempSync(join(tmpdir(), 'bct-lists-'));
    mkdirSync(join(dir, 'data', 'hub', 'signals'), { recursive: true });
    boards = { us: fakeBoard(260, 'us'), vn: fakeBoard(120, 'vn', 11), spot: fakeBoard(80, 'spot', 3) };
    for (const k of ['us', 'vn', 'spot']) writeFileSync(sig(k + '.json'), JSON.stringify(boards[k]));
    t = await startApp({ google: false, env: { HUB_DATA_DIR: join(dir, 'data') } });
    c = t.client();
    const email = 'reader@example.com', password = 'Secret123';
    await c.post('/api/auth/register', { name: 'Reader', email, password });
    const verification = linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=');
    await c.get(verification.replace(ORIGIN, ''));
    assert.equal((await c.post('/api/auth/login', { email, password })).status, 200);
  });
  after(async () => { await t.close(); rmSync(dir, { recursive: true, force: true }); });
  beforeEach(() => t.app.limiter.reset('hublist:127.0.0.1'));
  const get = (q) => c.get('/api/hub/list/' + q);

  test('signal boards reject guests without exposing rows', async () => {
    const denied = await t.client().get('/api/hub/list/signal-vn');
    assert.equal(denied.status, 401);
    assert.equal(denied.headers.get('cache-control'), 'private, no-store');
  });

  test('a signed-in reader can open Signal without a linked broker account or approved IB', async () => {
    assert.equal((await c.get('/api/auth/check')).status, 204);
    assert.equal((await c.get('/api/auth/resource')).status, 403);
    const board = await get('signal-vn');
    assert.equal(board.status, 200);
    assert.equal(board.headers.get('cache-control'), 'private, no-store');
    assert.ok(board.body.data.rows.length > 0);
  });

  test('paging: 50 rows by default in file order, total / pages, last page, page past the end', async () => {
    const r = await get('signal-us');
    assert.equal(r.status, 200);
    const d = r.body.data;
    assert.equal(d.total, 260); assert.equal(d.all, 260); assert.equal(d.pages, 6); assert.equal(d.page, 1); assert.equal(d.size, 50);
    assert.deepEqual(d.cols, ['s', 'nm', 'n', 'p', 'ne', 'ns', 'x', 'lr', 'rd', 'rw', 'sp']);
    assert.deepEqual(d.rows.map((x) => x[0]), boards.us.order.slice(0, 50));
    const last = (await get('signal-us?page=6')).body.data;
    assert.deepEqual(last.rows.map((x) => x[0]), boards.us.order.slice(250));
    assert.equal((await get('signal-us?page=7')).body.data.rows.length, 0);
    const big = (await get('signal-us?size=200&page=2')).body.data;
    assert.equal(big.rows.length, 60); assert.equal(big.pages, 2);
    assert.deepEqual((await get('signal-us?dir=desc&size=3')).body.data.rows.map((x) => x[0]), boards.us.order.slice(-3).reverse());
  });

  test('row content: LONG rows carry entry / stop, FLAT rows none; names; sparkline of the asked range scaled 0…100', async () => {
    const d = (await get('signal-vn?size=10&range=30')).body.data;
    const [s, nm, n, p, ne, ns, x, lr, rd, rw, sp] = d.rows[0];
    const src = boards.vn.rows[s];
    assert.equal(nm, src.nm); assert.equal(n, 1); assert.equal(p, src.p); assert.equal(ne, src.ne); assert.equal(ns, src.ns); assert.equal(x, src.g[src.g.length - 1].x);
    assert.equal(rd, src.rd); assert.equal(rw, src.rw);
    assert.equal(sp.length, 30); assert.ok(Math.min(...sp) >= -1 && Math.min(...sp) <= 0); assert.equal(Math.max(...sp), 100);
    // same shape: the page's spark() of the scaled values equals the one of the raw closes
    assert.deepEqual(SIG.spark(sp).up, SIG.spark(src.sp[30]).up);
    const flat = d.rows[1]; assert.equal(flat[2], 0); assert.equal(flat[4], null); assert.equal(flat[5], null);
    const spot = (await get('signal-spot?size=1')).body.data.rows[0]; assert.equal(spot[1], spot[0] + ' / USDT');
  });

  test('board numbers match the page core (openPnl, lastR of the previous long, confluence2)', async () => {
    for (const sym of boards.us.order) {
      const st = boards.us.rows[sym], r = indexRow(sym, st, 'us', 0), g = st.g;
      const x = g[g.length - 1].x;
      if (st.n === 1 && st.p != null) assert.ok(Math.abs(r.pct - SIG.openPnl(1, st.ne, st.p, x).pct) < 1e-9, sym);
      let lr = null; for (let i = g.length - 2; i >= 0; i--) if (g[i].s === 1) { lr = SIG.lastR([g[i], g[i + 1]]); break; }
      assert.ok(lr == null ? r.lr == null : Math.abs(r.lr - lr) < 1e-3, sym);
      const cf = SIG.confluence2([st.rd, st.rw]); assert.equal(r.cf, cf.k); assert.equal(r.rule, cf.rule);
    }
  });

  test('sorting: numbers numerically, empty values last in both directions, text by symbol', async () => {
    const asc = (await get('signal-us?sort=price&dir=asc&size=200&page=2')).body.data.rows.map((x) => x[3]);
    const nulls = asc.filter((v) => v == null).length;
    assert.ok(nulls > 0, 'fixture has rows without price');
    assert.ok(asc.slice(-nulls).every((v) => v == null), 'nulls last (asc)');
    const all = []; for (let p = 1; p <= 2; p++) all.push(...(await get(`signal-us?sort=price&dir=desc&size=200&page=${p}`)).body.data.rows.map((x) => x[3]));
    const vals = all.filter((v) => v != null);
    assert.deepEqual(vals, vals.slice().sort((a, b) => b - a));
    assert.ok(all.slice(-nulls).every((v) => v == null), 'nulls last (desc)');
    const sym = (await get('signal-us?sort=sym&dir=desc&size=5')).body.data.rows.map((x) => x[0]);
    assert.deepEqual(sym, boards.us.order.slice().sort((a, b) => b.toLowerCase().localeCompare(a.toLowerCase())).slice(0, 5));
    const pnl = (await get('signal-us?sort=pnl&dir=desc&size=200')).body.data.rows;
    const longs = pnl.filter((x) => x[2] === 1 && x[3] != null).length;
    assert.ok(pnl.slice(0, longs).every((x) => x[2] === 1), 'open PnL exists only for LONG rows; the rest sort last');
    for (const k of ['side', 'entry', 'stop', 'lastr', 'rd', 'rw', 'label', 'rank']) assert.equal((await get('signal-us?sort=' + k)).status, 200, k);
  });

  test('search (symbol or name, any case), filters and facet counts', async () => {
    const q = (await get('signal-vn?q=ALPHA&size=200')).body.data;
    assert.ok(q.total > 0 && q.rows.every((x) => /alpha/i.test(x[1])));
    assert.equal(q.total, boards.vn.order.filter((s) => /alpha/i.test(boards.vn.rows[s].nm)).length);
    assert.deepEqual((await get('signal-vn?q=v003x')).body.data.rows.map((x) => x[0]), ['V003X']);
    const lng = (await get('signal-us?side=long&size=200')).body.data;
    assert.equal(lng.total, 65); assert.ok(lng.rows.every((x) => x[2] === 1));
    // facet of the filtered dimension ignores its own filter; the others follow it
    assert.equal(lng.facets.side.long + lng.facets.side.flat, 260);
    assert.equal(Object.values(lng.facets.cf).reduce((a, b) => a + b, 0), 65);
    const cf = (await get('signal-us?cf=uptrend,downtrend&size=200')).body.data;
    assert.equal(cf.total, (cf.facets.cf.uptrend || 0) + (cf.facets.cf.downtrend || 0));
    const rd = (await get('signal-us?rd=1&rw=-1,2&size=200')).body.data;
    assert.ok(rd.rows.every((x) => x[8] === 1 && (x[9] === -1 || x[9] === 2)));
    const wl = (await get('signal-us?syms=u001,U002,U250')).body.data;
    assert.deepEqual(wl.rows.map((x) => x[0]), ['U001', 'U002', 'U250']);
    const empty = (await get('signal-us?q=zzzz')).body.data; assert.equal(empty.total, 0); assert.equal(empty.pages, 1);
  });

  test('bad parameters → 400, size capped at 200', async () => {
    for (const q of ['size=0', 'size=201', 'size=abc', 'size=1e3', 'page=0', 'page=-1', 'page=1.5', 'sort=bogus', 'dir=up', 'range=5', 'side=short', 'cf=up', 'rd=3',
      'syms=a;b', 'foo=1', 'q=' + 'x'.repeat(65), 'page=1&page=2']) {
      const r = await get('signal-us?' + q);
      assert.equal(r.status, 400, q); assert.equal(r.body.success, false, q);
    }
    assert.equal(MAX_SIZE, 200);
    assert.equal((await get('signal-us?size=200')).body.data.rows.length, 200);
    assert.throws(() => parseQuery(new URLSearchParams('size=1000')));
  });

  test('unknown board / symbol → 404; bad symbol → 400; board file missing → 404 board_not_ready', async () => {
    assert.equal((await get('signal-xx')).status, 404);
    assert.equal((await get('signal-us/item/NOPE')).status, 404);
    assert.equal((await get('signal-us/item/' + encodeURIComponent('a b'))).status, 400);
    const sp = new HubLists({ root: join(dir, 'nowhere') });
    assert.equal((await sp.respond('signal-us', 'list', new URLSearchParams())).status, 404);
  });

  test('item: the full file row of one symbol (any case); names: every [sym, name] in board order', async () => {
    const r = await get('signal-us/item/u004');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.data.row, boards.us.rows.U004); assert.equal(r.body.data.engine, 'bct-pivot-v2'); assert.equal(r.body.data.sym, 'U004');
    const n = (await get('signal-vn/names')).body.data.rows;
    assert.equal(n.length, 120); assert.deepEqual(n[0], ['V000', boards.vn.rows.V000.nm]);
  });

  test('caching: ETag + 304, private Cache-Control, gzip when accepted', async () => {
    const r1 = await get('signal-us?size=100');
    assert.equal(r1.headers.get('cache-control'), 'private, no-store');
    const etag = r1.headers.get('etag'); assert.ok(etag);
    const r2 = await c.get('/api/hub/list/signal-us?size=100', { headers: { 'If-None-Match': etag } });
    assert.equal(r2.status, 304);
    const raw = await fetch(t.base + '/api/hub/list/signal-us?size=100', { headers: { 'Accept-Encoding': 'gzip', Cookie: c.cookieHeader() } });
    assert.equal(raw.headers.get('content-encoding'), 'gzip');
    assert.equal((await get('signal-us?size=0')).headers.get('cache-control'), 'no-store');
  });

  test('the index follows the file: a new file (new mtime) is picked up after the check interval', async () => {
    const b2 = fakeBoard(30, 'us', 99); b2.order = b2.order.slice(0, 30);
    writeFileSync(sig('us.json'), JSON.stringify(b2));
    const future = new Date(Date.now() + 60_000); utimesSync(sig('us.json'), future, future);
    assert.equal((await get('signal-us')).body.data.total, 260, 'still the cached index inside the check interval');
    t.advance(6000);
    assert.equal((await get('signal-us')).body.data.total, 30);
    writeFileSync(sig('us.json'), JSON.stringify(boards.us)); const f2 = new Date(Date.now() + 120_000); utimesSync(sig('us.json'), f2, f2); t.advance(6000);
    assert.equal((await get('signal-us')).body.data.total, 260);
  });

  test('runQuery is cheap on a 3 000-row index (< 50 ms for a sorted, searched page)', () => {
    const b = fakeBoard(3000, 'us', 5);
    const idx = { u: 1, engine: 'x', rows: b.order.map((s, i) => indexRow(s, b.rows[s], 'us', i)) };
    const t0 = performance.now();
    const d = runQuery(idx, parseQuery(new URLSearchParams('sort=pnl&dir=desc&q=beta&page=3')), 'signal-us');
    assert.ok(performance.now() - t0 < 50); assert.equal(d.rows.length, 50);
    assert.ok(gunzipSync !== null);
  });
});
