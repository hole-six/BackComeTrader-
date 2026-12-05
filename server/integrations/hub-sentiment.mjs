// Crypto Fear & Greed (/vi/tools/chi-so-so-hai-tham-lam, /en/tools/fear-greed-index, the in-app tool, hub Signal /
// Structure positioning cell, macro state, outlook). Research + live match: docs/research/fear-greed/README.md.
//
// Which index: the one Binance shows (app "Trading insight" mini program, binance.com/<lang>/price/bitcoin "Fear & Greed
// Index" card) is CoinMarketCap's CMC Crypto Fear and Greed Index: Binance's page reads it from its own proxy of CMC's
// /v3/fear-and-greed/latest. Its numbers differ from alternative.me's index (mean |Δ| 7.7 points over the last year).
//
// Source (official, documented): CoinMarketCap API, https://pro-api.coinmarketcap.com
//   with CMC_API_KEY (written by server/cmc-setup.mjs): /v3/fear-and-greed/{latest,historical}, header X-CMC_PRO_API_KEY.
//     Free Basic plan = 10 000 credits / month; this job spends ~3 000 (latest ≤ 4 per hour = 1 credit each, historical
//     limit=500 every 6 h = 1 credit per request "no matter query size"; CMC docs: latest is updated every 15 minutes).
//   without a key: CMC's Keyless Public API, the same paths under /public-api (no key, no signup, shared IP rate pool,
//     same JSON envelope): https://coinmarketcap.com/api/documentation/pro-api-reference/keyless-public-api.md
//   A keyed call that fails (401/403/429, credits used up) falls back to keyless for that run.
//   alternative.me (api.alternative.me/fng) only when CoinMarketCap has never answered (empty DB): the file then says
//   src "alternative.me" and the page labels it; the two indexes are never mixed in one history.
// Cadence: CMC recomputes the index every 15 min (update_time …:08:10, …:23:10, observed 2026-12-05). The job runs
// 90 s after the next expected update (≤ 15 min apart); the history is re-read every 6 h and after 00:00 UTC.
// Storage: private SQLite (SENTIMENT_DB_PATH, default /var/lib/backcomtrader/sentiment.db next to data/):
//   daily (src, day, t, v, cls)  one row per UTC day as published by the source's historical endpoint
//   tick  (src, t, v, cls, seen) every distinct "latest" reading (update_time)
// File (hub data root, served at https://backcomtrader.vn/data/sentiment/fear-greed.json), written atomically:
//   { v: 1, u, src: "cmc"|"alternative.me", api: "key"|"keyless"|"public", source: { name, url }, stale,
//     zones: [[lo, hi, k]…], now: { v, k, cls, t }, yesterday|lastWeek|lastMonth: { v, k, cls, day } | null,
//     yearHigh|yearLow: { v, k, day } | null, history: [[day, v]…] (≤ 366 UTC days, oldest first, today = now) }
//   k: xfear | fear | neutral | greed | xgreed.  yesterday / last week / last month = the daily rows 1 / 7 / 30 days before
//   the UTC day of `now`; yearHigh / yearLow = extremes of the daily rows of the last 365 days (today's live reading not
//   included). Both as CoinMarketCap's own page shows them (its chart data "historicalValues", checked in the tests).
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const meta = {
  provider: 'hub-sentiment', name: 'Crypto Fear & Greed (CoinMarketCap, the index Binance shows)', kind: 'poll', docs: 'docs/research/fear-greed/README.md',
  env: ['CMC_API_KEY', 'SENTIMENT_DB_PATH'],
};

export const CMC_HOST = 'https://pro-api.coinmarketcap.com';
export const CMC_KEYLESS = CMC_HOST + '/public-api';
export const ALT_ME = 'https://api.alternative.me/fng/?limit=400&format=json';
export const FILE = 'sentiment/fear-greed.json';
export const SOURCES = {
  cmc: { name: 'CoinMarketCap', url: 'https://coinmarketcap.com/charts/fear-and-greed-index/' },
  'alternative.me': { name: 'alternative.me', url: 'https://alternative.me/crypto/fear-and-greed-index/' },
};
// Zone bounds (inclusive) of each source's own classification. CMC: dialConfig 0–20–40–60–80–100 (a 20 is "Fear",
// a 40 "Neutral", …: checked on a year of its data); alternative.me: 0–25 / 26–46 / 47–54 / 55–75 / 76–100.
export const ZONES = {
  cmc: [[0, 19, 'xfear'], [20, 39, 'fear'], [40, 59, 'neutral'], [60, 79, 'greed'], [80, 100, 'xgreed']],
  'alternative.me': [[0, 25, 'xfear'], [26, 46, 'fear'], [47, 54, 'neutral'], [55, 75, 'greed'], [76, 100, 'xgreed']],
};
const MIN = 60_000, H = 60 * MIN, DAY = 24 * H;
export const UPDATE_EVERY = 15 * MIN, AFTER_UPDATE = 90_000, HIST_EVERY = 6 * H, STALE_AFTER = 2 * H;

export const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
const dayMs = (day) => Date.parse(day + 'T00:00:00Z');
const CLS = { 'extreme fear': 'xfear', fear: 'fear', neutral: 'neutral', greed: 'greed', 'extreme greed': 'xgreed' };
/** Zone key from the source's classification text, else from the value. */
export function zoneKey(v, cls, src = 'cmc') {
  const k = CLS[String(cls || '').trim().toLowerCase()];
  if (k) return k;
  for (const [lo, hi, z] of ZONES[src] || ZONES.cmc) if (v >= lo && v <= hi) return z;
  return v > 100 ? 'xgreed' : 'xfear';
}
const val = (x) => { const n = Math.round(Number(x)); return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null; };

// ---------------------------------------------------------------- parsers (CMC envelope: { data, status: { error_code } })
function cmcData(j) {
  const code = j && j.status ? String(j.status.error_code ?? '0') : '0';
  if (!j || code !== '0' || j.data == null) throw new Error(`CMC error ${code}${j?.status?.error_message ? ': ' + String(j.status.error_message).slice(0, 120) : ''}`);
  return j.data;
}
/** /v3/fear-and-greed/latest → { t (ms), v, cls } */
export function parseCmcLatest(j) {
  const d = cmcData(j), v = val(d.value), t = Date.parse(d.update_time);
  if (v == null || !Number.isFinite(t)) throw new Error('CMC latest: bad shape');
  return { t, v, cls: String(d.value_classification || '') };
}
/** /v3/fear-and-greed/historical → [{ day, t (s), v, cls }] newest first as sent */
export function parseCmcHistorical(j) {
  const d = cmcData(j);
  if (!Array.isArray(d)) throw new Error('CMC historical: bad shape');
  return d.map((r) => ({ t: Number(r.timestamp), v: val(r.value), cls: String(r.value_classification || '') }))
    .filter((r) => Number.isFinite(r.t) && r.t > 0 && r.v != null).map((r) => ({ day: ymd(r.t * 1000), ...r }));
}
/** alternative.me /fng → { now: { t, v, cls }, daily: [...] } (its newest row is today's value) */
export function parseAlt(j) {
  const rows = (j && Array.isArray(j.data) ? j.data : []).map((r) => ({ t: Number(r.timestamp), v: val(r.value), cls: String(r.value_classification || '') }))
    .filter((r) => Number.isFinite(r.t) && r.t > 0 && r.v != null).map((r) => ({ day: ymd(r.t * 1000), ...r }));
  if (!rows.length) throw new Error('alternative.me: no rows');
  return { now: { t: rows[0].t * 1000, v: rows[0].v, cls: rows[0].cls }, daily: rows };
}

// ---------------------------------------------------------------- storage
export function dbPath(ctx) {
  const env = ctx.env || process.env;
  if (env.SENTIMENT_DB_PATH) return env.SENTIMENT_DB_PATH;
  return join(dirname(ctx.store.root), 'sentiment.db');
}
export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout = 15000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;
    CREATE TABLE IF NOT EXISTS daily (src TEXT NOT NULL, day TEXT NOT NULL, t INTEGER NOT NULL, v INTEGER NOT NULL, cls TEXT NOT NULL DEFAULT '', PRIMARY KEY (src, day));
    CREATE TABLE IF NOT EXISTS tick (src TEXT NOT NULL, t INTEGER NOT NULL, v INTEGER NOT NULL, cls TEXT NOT NULL DEFAULT '', seen INTEGER NOT NULL, PRIMARY KEY (src, t));
    CREATE TABLE IF NOT EXISTS state (k TEXT PRIMARY KEY, v TEXT NOT NULL);`);
  return db;
}
export function getState(db, k, d = null) { const r = db.prepare('SELECT v FROM state WHERE k = ?').get(k); return r ? JSON.parse(r.v) : d; }
export function setState(db, k, v) { db.prepare('INSERT INTO state (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, JSON.stringify(v)); }
function tx(db, fn) { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }

export function storeDaily(db, src, rows) {
  const up = db.prepare('INSERT INTO daily (src, day, t, v, cls) VALUES (?, ?, ?, ?, ?) ON CONFLICT(src, day) DO UPDATE SET t = excluded.t, v = excluded.v, cls = excluded.cls');
  tx(db, () => { for (const r of rows) up.run(src, r.day, r.t, r.v, r.cls); });
  return rows.length;
}
/** Returns true when the reading is new. */
export function storeTick(db, src, r, seen) {
  return db.prepare('INSERT OR IGNORE INTO tick (src, t, v, cls, seen) VALUES (?, ?, ?, ?, ?)').run(src, r.t, r.v, r.cls, seen).changes > 0;
}
export const latestTick = (db, src) => db.prepare('SELECT t, v, cls FROM tick WHERE src = ? ORDER BY t DESC LIMIT 1').get(src) || null;
const lastDay = (db, src) => (db.prepare('SELECT MAX(day) AS d FROM daily WHERE src = ?').get(src) || {}).d || null;
const dayCount = (db, src) => (db.prepare('SELECT COUNT(*) AS n FROM daily WHERE src = ?').get(src) || {}).n || 0;

// ---------------------------------------------------------------- output
/** The public file for `src` from the DB (null when there is no reading). */
export function buildFile(db, src, nowMs, api = null) {
  const now = latestTick(db, src);
  if (!now) return null;
  const today = ymd(now.t), from = ymd(dayMs(today) - 365 * DAY);
  const rows = db.prepare('SELECT day, v, cls FROM daily WHERE src = ? AND day >= ? AND day < ? ORDER BY day').all(src, from, today);
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const back = (n) => { const d = ymd(dayMs(today) - n * DAY), r = byDay.get(d); return r ? { v: r.v, k: zoneKey(r.v, r.cls, src), cls: r.cls, day: d } : null; };
  const history = rows.map((r) => [r.day, r.v]);
  history.push([today, now.v]);
  let hi = null, lo = null;
  for (const { day, v } of rows) { if (!hi || v > hi.v) hi = { v, day }; if (!lo || v < lo.v) lo = { v, day }; }
  const mark = (x) => x && { ...x, k: zoneKey(x.v, null, src) };
  return {
    v: 1, u: nowMs, src, api, source: SOURCES[src], stale: nowMs - now.t > STALE_AFTER,
    zones: ZONES[src],
    now: { v: now.v, k: zoneKey(now.v, now.cls, src), cls: now.cls, t: now.t },
    yesterday: back(1), lastWeek: back(7), lastMonth: back(30),
    yearHigh: mark(hi), yearLow: mark(lo),
    history,
  };
}

/** Delay from now to the poll after CMC's next expected recompute (update_time + k·15 min + 90 s), within [1 min, 15 min]. */
export function nextDelay(lastUpdateMs, nowMs) {
  if (!lastUpdateMs) return UPDATE_EVERY;
  let target = lastUpdateMs + UPDATE_EVERY + AFTER_UPDATE;
  if (target <= nowMs + MIN) target += Math.ceil((nowMs + MIN - target) / UPDATE_EVERY) * UPDATE_EVERY;
  return Math.max(MIN, Math.min(UPDATE_EVERY, target - nowMs));
}

// ---------------------------------------------------------------- job
async function cmcGet(ctx, path, key) {
  const opt = { timeoutMs: 15_000, retries: 1 };
  if (key) {
    try { return { j: await ctx.get(CMC_HOST + path, { ...opt, headers: { 'X-CMC_PRO_API_KEY': key } }), api: 'key' }; }
    catch (e) { ctx.log?.warn?.(`[hub-data] sentiment: CMC keyed call failed (${String(e.message).split(key).join('<key>').slice(0, 120)}); using the keyless API`); }
  }
  return { j: await ctx.get(CMC_KEYLESS + path, opt), api: 'keyless' };
}

export async function refresh(ctx, rt) {
  if (!rt.db) rt.db = openDb(dbPath(ctx));
  const db = rt.db, now = ctx.now(), key = String((ctx.env || {}).CMC_API_KEY || '').trim();
  const notes = [];
  let api = null;
  try {
    const { j, api: a } = await cmcGet(ctx, '/v3/fear-and-greed/latest', key);
    const r = parseCmcLatest(j); api = a;
    notes.push(`now ${r.v}${storeTick(db, 'cmc', r, now) ? ' new' : ''} @${new Date(r.t).toISOString().slice(11, 16)}Z ${a}`);
    setState(db, 'cmc_ok', now);
  } catch (e) { notes.push(`latest FAIL ${e.message}`.slice(0, 160)); }

  const last = lastDay(db, 'cmc'), tick = latestTick(db, 'cmc');
  const histAt = getState(db, 'cmc_hist_at', 0);
  const behind = tick && last && last < ymd(dayMs(ymd(tick.t)) - DAY);   // the day before `now` is not stored yet
  if (tick && (dayCount(db, 'cmc') < 300 || now - histAt >= HIST_EVERY || (behind && now - histAt >= 30 * MIN))) {
    setState(db, 'cmc_hist_at', now);
    try {
      const { j, api: a } = await cmcGet(ctx, '/v3/fear-and-greed/historical?limit=500', key);
      notes.push(`history ${storeDaily(db, 'cmc', parseCmcHistorical(j))} ${a}`); api = api || a;
    } catch (e) { notes.push(`history FAIL ${e.message}`.slice(0, 160)); }
  }

  let src = 'cmc';
  if (!latestTick(db, 'cmc')) {
    // CoinMarketCap never answered: alternative.me, labelled as such (a different index)
    src = 'alternative.me';
    try {
      const a = parseAlt(await ctx.get(ALT_ME, { timeoutMs: 15_000, retries: 1 }));
      storeDaily(db, src, a.daily.slice(1)); storeTick(db, src, a.now, now); api = 'public';
      notes.push(`fallback alternative.me ${a.now.v}`);
    } catch (e) { notes.push(`alternative.me FAIL ${e.message}`.slice(0, 120)); }
  }
  rt.last = (latestTick(db, 'cmc') || {}).t || 0;
  const file = buildFile(db, src, now, api || getState(db, 'api', null));
  if (!file) throw new Error(notes.join('; '));
  if (api) setState(db, 'api', api);
  await ctx.write(FILE, file);
  return `${src} ${file.now.v} (${file.now.k}) y=${file.yesterday?.v ?? '—'} w=${file.lastWeek?.v ?? '—'} m=${file.lastMonth?.v ?? '—'} n=${file.history.length}${file.stale ? ' STALE' : ''} · ${notes.join('; ')}`;
}

/** { value, cls, k, src } from the written file for other jobs (positioning grid, macro state), or null when missing / old. */
export async function readFng(ctx, maxAgeMs = 6 * H) {
  const f = await ctx.read(FILE, null);
  if (!f || !f.now || !Number.isFinite(f.now.v) || ctx.now() - (f.u || 0) > maxAgeMs) return null;
  return { value: f.now.v, cls: f.now.cls, k: f.now.k, src: f.src, t: f.now.t };
}

export function jobs() {
  const rt = { db: null, last: 0 };
  return [{
    key: 'sentiment_fng', everyMs: UPDATE_EVERY, file: FILE, timeoutMs: 60_000,
    nextMs: () => nextDelay(rt.last, Date.now()),
    run: (ctx) => refresh(ctx, rt),
  }];
}
