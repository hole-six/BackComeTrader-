// Paged query API over the chart hub's big static boards (owner 2026-12-04: "the Signal tab loads everything at once").
// The jobs keep writing the full files (/data/hub/signals/{spot,vn,us}.json: SEO, fallback, per-symbol history); this
// module keeps a compact in-memory index of each file and answers one page at a time:
//   GET /api/hub/list/:board?page=1&size=50&sort=<key>&dir=asc|desc&q=&side=&cf=&rd=&rw=&syms=&range=7|30|365
//       -> {board, u, engine, all, total, page, size, pages, sort, dir, range, cols, rows: [[…]], facets}
//   GET /api/hub/list/:board/item/:sym  -> {board, u, engine, sym, row}  the full file row (signal history, sparklines)
//   GET /api/hub/list/:board/names      -> {board, u, rows: [[sym, name]]}  every symbol in board order (watchlist picker)
// Boards: signal-spot, signal-vn, signal-us. The index is rebuilt when the file changes (mtime checked at most every
// CHECK_MS, so it follows the job's atomic rename without a hook and works when the jobs run in another process).
// Per row it keeps only what the board shows: ~100 bytes of numbers + three sparklines scaled to 0…100 integers (the
// board draws them with min/max scaling, so the shape is unchanged). Sorting / filtering / facets run on that array
// (≤ 3 000 rows: well under a millisecond); responses are cached per query string until the file changes.
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

export const BOARDS = {
  'signal-spot': { file: 'hub/signals/spot.json', kind: 'spot' },
  'signal-vn': { file: 'hub/signals/vn.json', kind: 'vn' },
  'signal-us': { file: 'hub/signals/us.json', kind: 'us' },
};
export const MAX_SIZE = 200;
const CHECK_MS = 5000;
const RANGES = ['7', '30', '365'];
const SORTS = ['sym', 'side', 'price', 'entry', 'stop', 'pnl', 'lastr', 'rd', 'rw', 'label'];
const CF_KEYS = ['uptrend', 'downtrend', 'sideways', 'neutral'];
const REG = ['-1', '0', '1', '2'];
// rows: [sym, name, n (1 long · 0 short · -1 none), price, entry, stop, x (last signal's stop/exit, 1R), lastR of the
// previous long, rd, rw, spark (0…100 ints)]; entry/stop are null unless the row is LONG (daily boards are long/flat)
export const COLS = ['s', 'nm', 'n', 'p', 'ne', 'ns', 'x', 'lr', 'rd', 'rw', 'sp'];

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const rp = (v) => (!isNum(v) ? null : Math.abs(v) >= 1 ? Math.round(v * 1e4) / 1e4 : +v.toPrecision(6));
export class BadQuery extends Error { constructor(msg) { super(msg); this.status = 400; } }

// own copies of the page's formulas (BCHubSigCore openPnl / pairHistory / confluence2, assets/js/pages/hub-signal.js);
// server/test/hub-lists.test.mjs checks them against the page core on the fixture rows
function openPct(entry, mark) { return isNum(entry) && isNum(mark) && entry ? (mark - entry) / entry * 100 : null; }
function pairR(a, b) { const sg = a.s === 1 ? 1 : -1; const oneR = isNum(a.x) ? Math.abs(a.p - a.x) : 0; return oneR ? (b.p - a.p) * sg / oneR : null; }
export function confluence2(codes) {
  const c = (codes || []).filter((x) => x != null);
  if (!c.length) return { k: 'neutral', rule: 9 };
  if (c.length === 1) return { k: 'neutral', rule: 8, one: c[0] };
  let up = 0, dn = 0, sw = 0; c.forEach((x) => { if (x === 1) up++; else if (x === -1) dn++; else if (x === 2) sw++; });
  if (up === c.length) return { k: 'uptrend', rule: 1 };
  if (dn === c.length) return { k: 'downtrend', rule: 2 };
  if (sw === c.length) return { k: 'sideways', rule: 5 };
  if (up && dn) return { k: 'sideways', rule: 6 };
  const d = up ? 1 : dn ? -1 : 0, t = up || dn;
  if (d && (t * 2 > c.length || c[0] === d)) return d === 1 ? { k: 'uptrend', rule: 3 } : { k: 'downtrend', rule: 4 };
  return { k: 'neutral', rule: 7 };
}
function scale(values) {
  const v = (values || []).filter(isNum); if (v.length < 2) return null;
  const mn = Math.min(...v), mx = Math.max(...v), rg = mx - mn || 1;
  const out = v.map((y) => Math.round((y - mn) / rg * 100));
  // keep the colour (up = last ≥ first) when rounding makes a small fall look flat
  if (v[v.length - 1] < v[0] && out[out.length - 1] >= out[0]) out[out.length - 1] = out[0] - 1;
  return out;
}

/** One compact index row from a file row (board semantics of rowCalc() in hub-signal.js: long/flat display). */
export function indexRow(sym, st, kind, i) {
  const g = Array.isArray(st.g) ? st.g : [];
  const long = st.n === 1, x = g.length ? g[g.length - 1].x : null;
  let lr = null; for (let k = g.length - 2; k >= 0; k--) if (g[k].s === 1) { lr = pairR(g[k], g[k + 1]); break; }
  const p = isNum(st.p) ? st.p : null;
  const cf = confluence2([st.rd, st.rw]);
  const nm = kind === 'spot' ? sym + ' / USDT' : String(st.nm || sym);
  const sp = {}; for (const r of RANGES) sp[r] = scale(st.sp && st.sp[r]);
  return {
    i, s: sym, nm, n: long ? 1 : st.n === 0 ? 0 : -1, p: rp(p), ne: long ? rp(st.ne) : null, ns: long ? rp(st.ns) : null, x: rp(x), lr: isNum(lr) ? Math.round(lr * 1e4) / 1e4 : null,
    rd: st.rd == null ? null : st.rd, rw: st.rw == null ? null : st.rw, cf: cf.k, rule: cf.rule, pct: long ? openPct(st.ne, p) : null, sp,
    hay: (sym + ' ' + nm + ' ' + (kind === 'spot' ? 's:' : kind[0] + ':') + sym).toLowerCase(),
  };
}

function sortVal(r, key) {
  switch (key) {
    case 'sym': return r.s.toLowerCase();
    case 'side': return r.n === 1 ? 'long' : 'flat';
    case 'price': return r.p; case 'entry': return r.ne; case 'stop': return r.ns; case 'pnl': return r.pct; case 'lastr': return r.lr;
    case 'rd': return r.rd; case 'rw': return r.rw;
    case 'label': return CF_KEYS.indexOf(r.cf) * 10 + r.rule;
    default: return r.i;
  }
}
// same order rules as BCHubSigCore.sortRows: empty values always last, numbers numerically, otherwise text
function cmp(x, y, dir) {
  if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
  if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir;
  return String(x).localeCompare(String(y)) * dir;
}

const one = (q, k) => { const v = q.getAll(k); if (v.length > 1) throw new BadQuery(`${k}: given more than once`); return v.length ? v[0] : null; };
const list = (v, ok, k) => { if (v == null || v === '') return null; const a = String(v).split(','); if (a.some((x) => !ok.includes(x))) throw new BadQuery(`${k}: expected ${ok.join('|')}`); return new Set(a); };
const int = (v, k, lo, hi, d) => { if (v == null || v === '') return d; if (!/^\d{1,6}$/.test(v)) throw new BadQuery(`${k}: integer expected`); const n = +v; if (n < lo || n > hi) throw new BadQuery(`${k}: ${lo}…${hi}`); return n; };

/** Validates the query string → a normalised query object (BadQuery on anything unknown or out of range). */
export function parseQuery(sp) {
  const known = new Set(['page', 'size', 'sort', 'dir', 'q', 'side', 'cf', 'rd', 'rw', 'syms', 'range', 'v']);
  for (const k of sp.keys()) if (!known.has(k)) throw new BadQuery(`unknown parameter ${k}`);
  const page = int(one(sp, 'page'), 'page', 1, 100000, 1);
  const size = int(one(sp, 'size'), 'size', 1, MAX_SIZE, 50);
  const sort = one(sp, 'sort') || 'rank';
  if (sort !== 'rank' && !SORTS.includes(sort)) throw new BadQuery(`sort: rank|${SORTS.join('|')}`);
  const dirS = one(sp, 'dir') || 'asc'; if (dirS !== 'asc' && dirS !== 'desc') throw new BadQuery('dir: asc|desc');
  const q = String(one(sp, 'q') || '').trim().toLowerCase(); if (q.length > 64) throw new BadQuery('q: at most 64 characters');
  const side = list(one(sp, 'side'), ['long', 'flat'], 'side');
  const cf = list(one(sp, 'cf'), CF_KEYS, 'cf');
  const rd = list(one(sp, 'rd'), REG, 'rd'), rw = list(one(sp, 'rw'), REG, 'rw');
  const symsV = one(sp, 'syms');
  let syms = null;
  if (symsV != null && symsV !== '') {
    const a = symsV.split(',');
    if (a.length > 500 || a.some((s) => !/^[A-Za-z0-9.\-]{1,15}$/.test(s))) throw new BadQuery('syms: up to 500 symbols, A-Z 0-9 . -');
    syms = new Set(a.map((s) => s.toUpperCase()));
  }
  const range = one(sp, 'range') || '7'; if (!RANGES.includes(range)) throw new BadQuery('range: 7|30|365');
  return { page, size, sort, dir: dirS === 'desc' ? -1 : 1, q, side, cf, rd, rw, syms, range };
}

function filterRows(rows, Q, skip) {
  return rows.filter((r) => {
    if (Q.q && !r.hay.includes(Q.q)) return false;
    if (Q.syms && !Q.syms.has(r.s.toUpperCase())) return false;
    if (skip !== 'side' && Q.side && !Q.side.has(r.n === 1 ? 'long' : 'flat')) return false;
    if (skip !== 'cf' && Q.cf && !Q.cf.has(r.cf)) return false;
    if (skip !== 'rd' && Q.rd && !Q.rd.has(String(r.rd))) return false;
    if (skip !== 'rw' && Q.rw && !Q.rw.has(String(r.rw))) return false;
    return true;
  });
}
const count = (rows, f) => { const o = {}; for (const r of rows) { const k = f(r); o[k] = (o[k] || 0) + 1; } return o; };

/** Runs a parsed query on an index → the response body (data part). Facet counts ignore their own filter. */
export function runQuery(idx, Q, board) {
  let rows = filterRows(idx.rows, Q);
  if (Q.sort !== 'rank') { const k = Q.sort; rows = rows.map((r) => ({ r, v: sortVal(r, k) })).sort((a, b) => cmp(a.v, b.v, Q.dir) || a.r.i - b.r.i).map((x) => x.r); }
  else if (Q.dir === -1) rows = rows.slice().reverse();
  const total = rows.length, pages = Math.max(1, Math.ceil(total / Q.size));
  const page = rows.slice((Q.page - 1) * Q.size, Q.page * Q.size);
  const facets = {
    side: count(filterRows(idx.rows, Q, 'side'), (r) => (r.n === 1 ? 'long' : 'flat')),
    cf: count(filterRows(idx.rows, Q, 'cf'), (r) => r.cf),
    rd: count(filterRows(idx.rows, Q, 'rd'), (r) => String(r.rd)),
    rw: count(filterRows(idx.rows, Q, 'rw'), (r) => String(r.rw)),
  };
  return {
    board, u: idx.u, engine: idx.engine, all: idx.rows.length, total, page: Q.page, size: Q.size, pages, sort: Q.sort, dir: Q.dir === -1 ? 'desc' : 'asc', range: Q.range, cols: COLS,
    rows: page.map((r) => [r.s, r.nm, r.n, r.p, r.ne, r.ns, r.x, r.lr, r.rd, r.rw, r.sp[Q.range]]), facets,
  };
}

export class HubLists {
  constructor({ root, now = Date.now, log = console } = {}) {
    this.root = root; this.now = now; this.log = log;
    this.boards = new Map(); // name -> {mtime, checkedAt, idx, raw, loading, cache: Map(key -> {etag, body, gz})}
  }

  async load(name) {
    const def = BOARDS[name]; if (!def) return null;
    let b = this.boards.get(name);
    if (!b) { b = { mtime: 0, checkedAt: 0, idx: null, raw: null, loading: null, cache: new Map() }; this.boards.set(name, b); }
    if (!this.root) return b;
    const t = this.now();
    if (b.idx && t - b.checkedAt < CHECK_MS) return b;
    if (b.loading) { if (!b.idx) await b.loading; return b; } // a rebuild is running: keep serving the old index
    b.loading = (async () => {
      const p = join(this.root, def.file);
      try {
        const st = await stat(p); b.checkedAt = this.now();
        if (b.idx && st.mtimeMs === b.mtime) return;
        const j = JSON.parse(await readFile(p, 'utf8'));
        const order = Array.isArray(j.order) ? j.order : Object.keys(j.rows || {});
        const rows = []; const raw = new Map();
        order.forEach((sym) => { const st2 = j.rows && j.rows[sym]; if (!st2) return; rows.push(indexRow(sym, st2, def.kind, rows.length)); raw.set(String(sym).toUpperCase(), st2); });
        b.idx = { u: j.u || null, engine: j.engine || null, rows }; b.raw = raw; b.mtime = st.mtimeMs; b.cache.clear();
      } catch (e) {
        b.checkedAt = this.now();
        if (e.code !== 'ENOENT') this.log.warn?.(`[hub-lists] ${name}: ${e.message}`);
        if (e.code === 'ENOENT') { b.idx = null; b.raw = null; b.mtime = 0; b.cache.clear(); }
      } finally { b.loading = null; }
    })();
    await b.loading;
    return b;
  }

  /** {status, etag, body (JSON string), gz?} for one request; cached per (board, kind, query) until the file changes. */
  async respond(name, kind, sp, sym) {
    if (!BOARDS[name]) return { status: 404, error: 'unknown_board' };
    let Q = null;
    if (kind === 'list') { try { Q = parseQuery(sp); } catch (e) { if (e instanceof BadQuery) return { status: 400, error: e.message }; throw e; } }
    else if (kind === 'item' && !/^[A-Za-z0-9.\-]{1,15}$/.test(sym || '')) return { status: 400, error: 'bad symbol' };
    const b = await this.load(name);
    if (!b || !b.idx) return { status: 404, error: 'board_not_ready' };
    const key = kind + '|' + (kind === 'item' ? String(sym).toUpperCase() : kind === 'list' ? JSON.stringify(Q, (k, v) => (v instanceof Set ? [...v].sort() : v)) : '');
    let hit = b.cache.get(key);
    if (!hit) {
      let data;
      if (kind === 'list') data = runQuery(b.idx, Q, name);
      else if (kind === 'names') data = { board: name, u: b.idx.u, rows: b.idx.rows.map((r) => [r.s, r.nm]) };
      else {
        const row = b.raw.get(String(sym).toUpperCase());
        if (!row) return { status: 404, error: 'unknown_symbol' };
        data = { board: name, u: b.idx.u, engine: b.idx.engine, sym: String(sym).toUpperCase(), row };
      }
      const body = JSON.stringify({ success: true, message: null, data });
      const etag = 'W/"' + createHash('sha1').update(b.mtime + '|' + key).digest('base64url').slice(0, 20) + '"';
      hit = { etag, body, gz: body.length >= 1024 ? gzipSync(body, { level: 5 }) : null };
      if (b.cache.size >= 300) b.cache.delete(b.cache.keys().next().value); // oldest first
      b.cache.set(key, hit);
    }
    return { status: 200, ...hit };
  }

  /** Warm the indexes (called once after start so the first visitor does not pay the parse). */
  warm() { return Promise.all(Object.keys(BOARDS).map((n) => this.load(n).catch(() => null))); }
}
