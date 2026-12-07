// Live economic calendar (/vi|en/tools/economic-calendar, chart macro band, hub News "Lịch", hub calendar alerts).
// Sources and terms: docs/DECISIONS.md "Economic calendar: live sources". Contract: src/api/tools.md §1.
//
// Sources (public, keyless, server-side only; never investing.com):
//   schedule  FairEconomy / Forex Factory weekly feed nfs.faireconomy.media/ff_calendar_{thisweek,nextweek}.xml: title,
//             currency, UTC date + time (or All Day / Tentative), impact, forecast, previous. No "actual" column. Polled
//             with conditional requests (ETag / If-Modified-Since): this week ≤ once per 10 min, next week ≤ once per hour
//             (the feed itself changes about hourly; FairEconomy blocks clients that poll it more often).
//   actuals   Nasdaq economic events api.nasdaq.com/api/calendar/economicevents?date= (the JSON behind nasdaq.com's public
//             calendar; the same API host as the earnings job in hub-news.mjs, browser-like headers): actual, consensus,
//             previous, US-Eastern wall-clock times. Its `date` query is one day ahead of the US-Eastern date of the rows
//             it returns (observed 2026-12-03); the shift is re-detected on every fetch by matching the rows to the Forex
//             Factory schedule. Rows are matched to schedule events (currency + time ± 5 min + title tokens + equal
//             forecast/previous); unmatched rows of every known country (server/lib/econ-class.mjs COUNTRIES: majors plus
//             India, Brazil, South Korea, South Africa…) are kept as their own events (impact guessed from the title).
// Upcoming days (next 8) are asked too, a few per run, so the week ahead is as full as the days already past.
// Cadence: one job every 5 min; every 1 min while a high-impact event without its actual is within ±15 min, every 15 s
// within ±5 min of it (Nasdaq only, one date, no retries; the Forex Factory limits above still apply). A Nasdaq 429 pauses
// Nasdaq with an exponential back-off (15 s · 2^n, ≤ 10 min). Nasdaq: today + yesterday (US Eastern) per run, plus ≤ 4
// older days per run until the last 190 days are filled once. Nasdaq answers some dates with "No record found" for a
// while (seen 2026-12-03 for the two days before yesterday, then back), so an empty answer never deletes what we hold,
// today and yesterday are asked on every run, and an older day is retried up to 6 times (state nqr:<day> = filled,
// nqx:<day> = empty answers).
// History: private SQLite (ECON_DB_PATH, default /var/lib/backcomtrader/econ.db next to data/): every event ever seen,
// with its actual kept after the week ends, plus every raw Nasdaq row (table nq) for the per-series history.
// Files (hub data root, served at https://backcomtrader.vn/data/):
//   econ/calendar.json         { v, generated, snapshotAt, sources, from, to, months, events: [Event] }  last week → next week
//   econ/live.json             { v, generated, snapshotAt, hot: { id, time, fast } | null, events }    now − 3 h … now + 6 h
//   econ/history.json          { v, generated, series: { <sk>: { h: [[time, actual, forecast, previous]…], n: next time } } }
//   econ/<yyyy-mm>.json        { v, month, generated, events: [Event] }                                  per-month archive
//   econ/index.json            { v, generated, months: [{ month, count }] }
//   econ/econcal.<vi|en>.json  legacy snapshot shape { snapshotAt, data: { from, to, days: [{ key, high, rows }] } } read
//                              by hub-alerts, the chart macro band, hub News and the /tools "Market right now" tile (majors)
// Event: { id, time (UTC ISO), allDay?, tentative?, currency, country, impact: low|med|high|hol, title, title_vi, actual,
//          forecast, previous, revised, unit, better: better|worse|same|null, src: ff|ff+nasdaq|nasdaq,
//          category, speech?, info?, freq?, org?, sk }   (category … org: server/lib/econ-class.mjs)
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { viTitle, titleCountry } from '../lib/econ-vi.mjs';
import { nasdaqCountry, classify, direction, isHoliday } from '../lib/econ-class.mjs';

export const meta = {
  provider: 'hub-econ', name: 'Economic calendar (Forex Factory weekly feed + Nasdaq economic events)', kind: 'poll', docs: 'src/api/tools.md',
  env: ['ECON_DB_PATH', 'ECON_NASDAQ'],
};

export const FF_THIS = 'https://nfs.faireconomy.media/ff_calendar_thisweek.xml';
export const FF_NEXT = 'https://nfs.faireconomy.media/ff_calendar_nextweek.xml';
export const NASDAQ_ECON = 'https://api.nasdaq.com/api/calendar/economicevents?date=';
const NASDAQ_HEADERS = { accept: 'application/json, text/plain, */*', 'accept-language': 'en-US,en;q=0.9', origin: 'https://www.nasdaq.com', referer: 'https://www.nasdaq.com/' };
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const UA = 'BackComTrader/1.0 (+https://backcomtrader.vn)';

export const MAJORS = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'NZD', 'CAD', 'CHF', 'CNY'];
const MIN = 60_000, H = 60 * MIN, DAY = 24 * H;
// cadence: EVERY_MS normally, HOT_MS while a high-impact release without its actual is within ±HOT_WINDOW, FAST_MS
// (Nasdaq only) within ±FAST_WINDOW of it; Nasdaq 429 → exponential back-off (state nq_backoff)
export const EVERY_MS = 5 * MIN, HOT_MS = MIN, HOT_WINDOW = 15 * MIN, FAST_MS = 15_000, FAST_WINDOW = 5 * MIN;
// upcoming US-Eastern days (Nasdaq lists them ahead of time): ≤ AHEAD_PER_RUN per run, each at most every AHEAD_EVERY
export const AHEAD_DAYS = 8, AHEAD_PER_RUN = 3, AHEAD_EVERY = 3 * H;
const FF_THIS_EVERY = 10 * MIN, FF_NEXT_EVERY = H, BACKFILL_DAYS = 190, BACKFILL_PER_RUN = 4, EMPTY_TRIES = 6;
const LIVE_BEFORE = 3 * H, LIVE_AFTER = 6 * H, FULL_EVERY_HOT = MIN, HIST_N = 8, HIST_MAX_AGE = 400 * DAY;
const ET = 'America/New_York';
const IMPACT = { high: 'high', medium: 'med', low: 'low', holiday: 'hol', 'non-economic': 'low' };
const CCY_COUNTRY = { USD: 'us', EUR: 'eu', GBP: 'gb', JPY: 'jp', AUD: 'au', NZD: 'nz', CAD: 'ca', CHF: 'ch', CNY: 'cn', ALL: 'world' };

// ---------------------------------------------------------------- small helpers
const p2 = (n) => String(n).padStart(2, '0');
export const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
const addDays = (day, n) => ymd(Date.parse(day + 'T00:00:00Z') + n * DAY);
function tzOffsetMin(tz, ms) {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new Date(ms)).find((x) => x.type === 'timeZoneName').value;
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(p); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +(m[3] || 0)) : 0;
}
/** UTC ms of a wall-clock time in a zone (DST-correct). */
export function zonedMs(day, h, m, tz) {
  const [y, mo, d] = day.split('-').map(Number), guess = Date.UTC(y, mo - 1, d, h, m);
  let t = guess - tzOffsetMin(tz, guess) * MIN;
  t = guess - tzOffsetMin(tz, t) * MIN;
  return t;
}
/** Calendar date (YYYY-MM-DD) of an instant in a zone. */
export function zonedDay(ms, tz) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }
function decodeXml(s) {
  return String(s).replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (m, k) => {
    const l = k.toLowerCase();
    if (l[0] === '#') { const c = l[1] === 'x' ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10); return Number.isFinite(c) ? String.fromCodePoint(c) : m; }
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[l];
  });
}
/** Display value: entities decoded, blank → ''. Forex Factory joins two auction figures with "|": keep the first. */
export function cleanVal(v) {
  const s = decodeXml(v == null ? '' : v).replace(/ /g, ' ').trim();
  return s.split('|')[0].trim();
}
/** "1,720K" → 1720, "-0.3%" → -0.3, "3.12|2.5" → 3.12, "" → null. Scale letters are dropped (both sides share them). */
export function num(v) {
  const s = cleanVal(v).replace(/[,\s]/g, '');
  const m = /^([<>]?)(-?\d+(?:\.\d+)?)(%|[KMBT])?$/i.exec(s);
  return m ? Number(m[2]) : null;
}
export function unitOf(...vals) {
  for (const v of vals) { const m = /(%|[KMBT])$/i.exec(cleanVal(v)); if (m) return m[1].toUpperCase(); }
  return '';
}
// events that never get an actual figure (speeches, statements…): never "hot"
const NO_FLAG = /speaks|speech|meeting|minutes|statement|press conference|election|holiday|auction|inventor|storage|cftc|bulletin|testif|summit|report\b|outlook/i;
/**
 * better|worse|same vs forecast (else vs previous); null when not meaningful. "better" = good for the currency: the
 * direction table (server/lib/econ-class.mjs direction()) says higher is better for growth, jobs, inflation, prices and
 * policy rates, lower for jobless measures, deficits and debt, none for speeches, auctions, inventories, reserves…
 */
export function betterFlag(title, actual, forecast, previous) {
  const a = num(actual), dir = direction(title); if (a == null || !dir) return null;
  let ref = num(forecast); if (ref == null) ref = num(previous); if (ref == null) return null;
  if (Math.abs(a - ref) < 1e-9) return 'same';
  return (a > ref) === (dir > 0) ? 'better' : 'worse';
}
const HIGH_RE = /^(?:non-?farm payrolls|non-farm employment change|(?:core )?cpi|interest rate decision|fed interest rate decision|gdp|gdp annualized|retail sales|core retail sales|unemployment rate|ism (?:manufacturing|non-manufacturing|services) pmi|core pce price index|fomc statement)$/i;
const MED_RE = /pmi|ppi|employment|jobless|claims|confidence|sentiment|trade balance|industrial production|durable|housing|home sales|zew|ifo|speaks|jolts|pce|average (?:hourly )?earnings|current account/i;
/** Impact for an event outside the schedule feed's weeks (archive backfill). Inside them Nasdaq-only rows are "low". */
export function guessImpact(title, country) {
  if (HIGH_RE.test(title) && ['us', 'eu', 'gb', 'jp', 'au', 'nz', 'ca', 'ch', 'cn'].includes(country)) return /speaks/i.test(title) ? 'med' : 'high';
  return MED_RE.test(title) ? 'med' : 'low';
}

// US releases the Vietnamese calendars traders compare with (three stars) show as top importance although the schedule
// feed rates some of them lower: raised on output only, never lowered; the stored source rating stays as it came.
const KEY_US_RE = /^(?:crude oil inventories|existing home sales|new home sales|jolts job openings|adp non-?farm employment change|cb consumer confidence|unemployment claims|initial jobless claims|ism (?:manufacturing|services|non-manufacturing) pmi)$/i;
export function impactOf(title, country, impact) {
  return country === 'us' && impact !== 'hol' && KEY_US_RE.test(String(title).trim()) ? 'high' : impact;
}

// ---------------------------------------------------------------- Forex Factory XML
/**
 * ff_calendar_*.xml (windows-1252) → [{ title, ccy, t, allDay, tentative, impact, forecast, previous }]. Times in the XML are UTC.
 * @param {string|Buffer|Uint8Array} src
 */
export function parseFfXml(src) {
  const xml = typeof src === 'string' ? src : new TextDecoder('windows-1252').decode(src);
  const out = [];
  for (const m of xml.matchAll(/<event>([\s\S]*?)<\/event>/g)) {
    const f = (tag) => { const x = new RegExp(`<${tag}>\\s*(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([\\s\\S]*?))\\s*</${tag}>`).exec(m[1]); return x ? decodeXml((x[1] ?? x[2] ?? '').trim()) : ''; };
    const title = f('title').replace(/\s+/g, ' '), cur = f('country').toUpperCase(), dm = /^(\d{2})-(\d{2})-(\d{4})$/.exec(f('date')), time = f('time');
    if (!title || !dm || !/^[A-Z]{3}$/.test(cur)) continue;
    const tm = /^(\d{1,2}):(\d{2})\s*(am|pm)$/i.exec(time);
    const h = tm ? (+tm[1] % 12) + (tm[3].toLowerCase() === 'pm' ? 12 : 0) : 0;
    out.push({
      title, ccy: cur, t: Date.UTC(+dm[3], +dm[1] - 1, +dm[2], h, tm ? +tm[2] : 0),
      allDay: !tm && !/tentative/i.test(time), tentative: /tentative/i.test(time),
      impact: IMPACT[f('impact').toLowerCase()] || 'low', forecast: cleanVal(f('forecast')), previous: cleanVal(f('previous')),
    });
  }
  return out;
}

// ---------------------------------------------------------------- Nasdaq economic events
/**
 * One Nasdaq payload → rows of every country we know (server/lib/econ-class.mjs COUNTRIES; unknown names are skipped), on
 * the given US-Eastern date: [{ ccy, country, title, t, allDay, actual, consensus, previous }].
 */
export function parseNasdaq(j, etDate) {
  const rows = j && j.data && Array.isArray(j.data.rows) ? j.data.rows : [];
  const out = [];
  for (const r of rows) {
    const cc = nasdaqCountry(r.country);
    const title = cleanVal(r.eventName).replace(/\s+/g, ' ');
    if (!cc || !title) continue;
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(r.gmt || '').trim());
    out.push({ ccy: cc.ccy, country: cc.code, title, t: m ? zonedMs(etDate, +m[1], +m[2], ET) : zonedMs(etDate, 0, 0, ET), allDay: !m, actual: cleanVal(r.actual), consensus: cleanVal(r.consensus), previous: cleanVal(r.previous) });
  }
  return out;
}

const STOP = new Set(['the', 'of', 's', 'p', 'global', 'hcob', 'final', 'prelim', 'flash', 'estimate', 'german', 'germany', 'french', 'france', 'italian', 'italy', 'spanish', 'spain', 'eurozone', 'euro', 'zone', 'index', 'and', 'mm', 'yy', 'qq', 'm', 'y', 'q', 'change', 'sa', 'nsa', 'level']);
const SYN = { jobless: 'unemployment', initial: '', nonfarm: 'nfp', 'non': '', farm: 'nfp', payrolls: 'employment', 'non-manufacturing': 'services', nonmanufacturing: 'services', inventories: 'stock', stocks: 'stock', ism: 'ism', approvals: 'approvals', permits: 'approvals', consents: 'approvals', hpi: 'house', expectations: 'expectations' };
function tokens(s) {
  return new Set(String(s).toLowerCase().replace(/&/g, ' ').replace(/\b(?:m\/m|y\/y|q\/q|3m\/y|w\/w)\b/g, ' ').split(/[^a-z0-9]+/)
    .map((w) => (w in SYN ? SYN[w] : w)).filter((w) => w && !STOP.has(w)));
}
function jaccard(a, b) { let n = 0; for (const x of a) if (b.has(x)) n++; const u = a.size + b.size - n; return u ? n / u : 0; }
const numEq = (a, b) => { const x = num(a), y = num(b); return x != null && y != null && Math.abs(x - y) < 1e-9; };

/**
 * Pair Nasdaq rows with schedule events. events: [{ id, ccy, country, title, t, forecast, previous }]. Returns
 * { pairs: [[event, row, score]], rest: [row] } (greedy by score; each side used once).
 */
export function matchRows(events, rows) {
  const cand = [];
  rows.forEach((r, ri) => {
    const rt = tokens(r.title);
    for (const e of events) {
      const dt = Math.abs(e.t - r.t);
      if (e.ccy !== r.ccy || dt > 90 * MIN) continue;
      if (e.ccy === 'EUR' && (e.country || 'eu') !== r.country) continue;
      const tok = jaccard(tokens(e.title), rt);
      const fc = e.forecast && r.consensus ? (numEq(e.forecast, r.consensus) ? 2 : -1.5) : 0;
      const pv = e.previous && r.previous ? (numEq(e.previous, r.previous) ? 1.5 : -0.5) : 0;
      const score = tok * 2 + fc + pv;
      if (dt > 5 * MIN && !(fc > 0 && pv > 0 && tok >= 0.5)) continue;   // times disagree: only an exact title + forecast + previous match
      if (score >= 1 && (tok > 0 || fc > 0)) cand.push([score - (dt > 5 * MIN ? 0.5 : 0), e, ri]);
    }
  });
  cand.sort((a, b) => b[0] - a[0]);
  const usedE = new Set(), usedR = new Set(), pairs = [];
  for (const [score, e, ri] of cand) { if (usedE.has(e.id) || usedR.has(ri)) continue; usedE.add(e.id); usedR.add(ri); pairs.push([e, rows[ri], score]); }
  return { pairs, rest: rows.filter((_, i) => !usedR.has(i)) };
}

// ---------------------------------------------------------------- storage (private SQLite, not the app DB)
export function dbPath(ctx) {
  const env = ctx.env || process.env;
  if (env.ECON_DB_PATH) return env.ECON_DB_PATH;
  return join(dirname(ctx.store.root), 'econ.db');   // /var/lib/backcomtrader/econ.db next to data/
}
export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout = 15000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;
    CREATE TABLE IF NOT EXISTS ev (id TEXT PRIMARY KEY, t INTEGER NOT NULL, ccy TEXT NOT NULL, country TEXT NOT NULL, imp TEXT NOT NULL,
      title TEXT NOT NULL, fc TEXT NOT NULL DEFAULT '', pv TEXT NOT NULL DEFAULT '', act TEXT NOT NULL DEFAULT '', rev TEXT NOT NULL DEFAULT '',
      all_day INTEGER NOT NULL DEFAULT 0, tent INTEGER NOT NULL DEFAULT 0, src TEXT NOT NULL, seen INTEGER NOT NULL, upd INTEGER NOT NULL, act_at INTEGER);
    CREATE INDEX IF NOT EXISTS ev_t ON ev (t);
    CREATE INDEX IF NOT EXISTS ev_series ON ev (ccy, country, title);
    CREATE TABLE IF NOT EXISTS nq (day TEXT NOT NULL, t INTEGER NOT NULL, ccy TEXT NOT NULL, country TEXT NOT NULL, title TEXT NOT NULL,
      act TEXT NOT NULL DEFAULT '', cons TEXT NOT NULL DEFAULT '', pv TEXT NOT NULL DEFAULT '');
    CREATE INDEX IF NOT EXISTS nq_day ON nq (day);
    CREATE TABLE IF NOT EXISTS state (k TEXT PRIMARY KEY, v TEXT NOT NULL);`);
  return db;
}
export function getState(db, k, d = null) { const r = db.prepare('SELECT v FROM state WHERE k = ?').get(k); return r ? JSON.parse(r.v) : d; }
export function setState(db, k, v) { db.prepare('INSERT INTO state (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, JSON.stringify(v)); }
function tx(db, fn) { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }
const month = (t) => ymd(t).slice(0, 7);

/** Upsert one Forex Factory week. Keeps actual / revised; drops vanished events (rescheduled or removed) that have no actual. */
export function storeFf(db, list, now, dirty) {
  if (!list.length) return { n: 0, removed: 0 };
  const lo = Math.min(...list.map((e) => e.t)), hi = Math.max(...list.map((e) => e.t));
  const ids = new Set();
  const get = db.prepare('SELECT * FROM ev WHERE id = ?');
  const ins = db.prepare(`INSERT INTO ev (id, t, ccy, country, imp, title, fc, pv, all_day, tent, src, seen, upd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ff', ?, ?)`);
  const upd = db.prepare('UPDATE ev SET imp = ?, fc = ?, rev = ?, all_day = ?, tent = ?, upd = ? WHERE id = ?');
  const setPv = db.prepare('UPDATE ev SET pv = ? WHERE id = ?');
  let removed = 0;
  tx(db, () => {
    for (const e of list) {
      const id = 'f' + fnv(`${e.ccy}|${e.title}|${e.t}`);
      if (ids.has(id)) continue;
      ids.add(id);
      const country = e.ccy === 'EUR' ? (titleCountry(e.title) || 'eu') : CCY_COUNTRY[e.ccy] || e.ccy.toLowerCase();
      const old = get.get(id);
      if (!old) { ins.run(id, e.t, e.ccy, country, e.impact, e.title, e.forecast, e.previous, e.allDay ? 1 : 0, e.tentative ? 1 : 0, now, now); dirty.add(month(e.t)); continue; }
      const fc = e.forecast || old.fc;
      if (!old.pv && e.previous) { setPv.run(e.previous, id); dirty.add(month(e.t)); }
      // "previous" keeps the first figure we saw; a later different one is the revision
      const rev = old.pv && e.previous && e.previous !== old.pv ? e.previous : old.rev;
      if (old.imp !== e.impact || old.fc !== fc || old.rev !== rev || old.all_day !== (e.allDay ? 1 : 0) || old.tent !== (e.tentative ? 1 : 0)) {
        upd.run(e.impact, fc, rev, e.allDay ? 1 : 0, e.tentative ? 1 : 0, now, id); dirty.add(month(e.t));
      }
    }
    for (const r of db.prepare("SELECT id, t, act FROM ev WHERE src LIKE 'ff%' AND t BETWEEN ? AND ?").all(lo, hi)) {
      if (!ids.has(r.id) && !r.act) { db.prepare('DELETE FROM ev WHERE id = ?').run(r.id); removed++; dirty.add(month(r.t)); }
    }
  });
  return { n: ids.size, removed };
}

/**
 * Impact of a Nasdaq-only row: holidays "hol"; inside the schedule weeks the majors are "low" (Forex Factory already lists
 * their important releases), other countries and older days are guessed from the title (never "high" outside the majors).
 */
export function nasdaqImpact(r, inSchedule) {
  if (isHoliday(r.title)) return 'hol';
  if (inSchedule && MAJORS.includes(r.ccy)) return 'low';
  return guessImpact(r.title, r.country);
}

/** Apply one Nasdaq day (US-Eastern date) to the store: actuals onto schedule events, the rest as Nasdaq-only events. */
export function storeNasdaq(db, rows, etDate, now, dirty) {
  const lo = zonedMs(etDate, 0, 0, ET), hi = zonedMs(addDays(etDate, 1), 0, 0, ET);
  const sched = db.prepare("SELECT id, t, ccy, country, title, fc AS forecast, pv AS previous, act, rev, src FROM ev WHERE src LIKE 'ff%' AND t >= ? AND t < ?").all(lo - 10 * MIN, hi + 10 * MIN);
  const { pairs, rest } = matchRows(sched, rows);
  let actuals = 0, added = 0;
  tx(db, () => {
    // raw rows (twins included) feed the per-series history (seriesHistory); replaced wholesale per day
    if (rows.length) {
      db.prepare('DELETE FROM nq WHERE day = ?').run(etDate);
      const ins = db.prepare('INSERT INTO nq (day, t, ccy, country, title, act, cons, pv) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
      for (const r of rows) if (!r.allDay || r.actual) ins.run(etDate, r.t, r.ccy, r.country, r.title, r.actual, r.consensus, r.previous);
    }
    for (const [e, r] of pairs) {
      const act = r.actual, fc = e.forecast || r.consensus;
      if ((act && act !== e.act) || fc !== e.forecast || e.src !== 'ff+nasdaq') {
        db.prepare("UPDATE ev SET act = CASE WHEN ? <> '' THEN ? ELSE act END, fc = ?, src = 'ff+nasdaq', upd = ?, act_at = CASE WHEN ? <> '' AND act = '' THEN ? ELSE act_at END WHERE id = ?")
          .run(act, act, fc, now, act, now, e.id);
        if (act && act !== e.act) actuals++;
        dirty.add(month(e.t));
      }
    }
    // Nasdaq-only rows of this day are replaced wholesale (a row matched later to a schedule event disappears here)
    const old = new Map(db.prepare("SELECT id, act, act_at FROM ev WHERE src = 'nasdaq' AND t >= ? AND t < ?").all(lo, hi).map((r) => [r.id, r]));
    const dup = new Map();
    for (const r of rest) { const k = `${r.ccy}|${r.country}|${r.title}|${r.t}`; dup.set(k, (dup.get(k) || 0) + 1); }
    const keep = new Set();
    for (const r of rest) {
      if (dup.get(`${r.ccy}|${r.country}|${r.title}|${r.t}`) > 1) continue;               // m/m + y/y under one name: ambiguous
      const rt = tokens(r.title);
      if (sched.some((e) => e.ccy === r.ccy && Math.abs(e.t - r.t) <= 5 * MIN && jaccard(tokens(e.title), rt) >= 0.34)) continue; // same release, other measure
      const id = 'n' + fnv(`${r.ccy}|${r.country}|${r.title}|${r.t}`);
      keep.add(id);
      const o = old.get(id);
      db.prepare(`INSERT INTO ev (id, t, ccy, country, imp, title, fc, pv, act, all_day, src, seen, upd, act_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'nasdaq', ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET fc = excluded.fc, pv = excluded.pv, act = CASE WHEN excluded.act <> '' THEN excluded.act ELSE ev.act END, upd = excluded.upd,
        act_at = CASE WHEN ev.act = '' AND excluded.act <> '' THEN excluded.act_at ELSE ev.act_at END`)
        .run(id, r.t, r.ccy, r.country, nasdaqImpact(r, sched.length > 0), r.title, r.consensus, r.previous, r.actual, r.allDay ? 1 : 0, now, now, r.actual ? now : null);
      if (!o) added++;
      if (!o || (r.actual && r.actual !== o.act)) dirty.add(month(r.t));
    }
    for (const id of old.keys()) if (!keep.has(id)) { db.prepare('DELETE FROM ev WHERE id = ?').run(id); dirty.add(month(lo)); }
  });
  return { rows: rows.length, matched: pairs.length, actuals, added };
}

// ---------------------------------------------------------------- output
/** History series key of an event (same currency, country and title). */
export const seriesKey = (r) => 's' + fnv(`${r.ccy}|${r.country}|${r.title}`);
const clsCache = new Map();
function cls(title, country) {
  const k = country + '|' + title;
  let c = clsCache.get(k);
  if (!c) { if (clsCache.size > 20000) clsCache.clear(); c = classify(title, country); clsCache.set(k, c); }
  return c;
}
export function toEvent(r) {
  const c = cls(r.title, r.country);
  const e = {
    id: r.id, time: new Date(r.t).toISOString(), currency: r.ccy, country: r.country, impact: impactOf(r.title, r.country, r.imp), title: r.title,
    title_vi: viTitle(r.title) || r.title, actual: r.act, forecast: r.fc, previous: r.pv, revised: r.rev || '',
    unit: unitOf(r.act, r.fc, r.pv), better: betterFlag(r.title, r.act, r.fc, r.rev || r.pv), src: r.src,
    category: c.cat, sk: seriesKey(r),
  };
  if (c.speech) e.speech = true;
  if (c.info) e.info = c.info;
  if (c.freq) e.freq = c.freq;
  if (c.org) e.org = c.org;
  if (r.all_day) e.allDay = true;
  if (r.tent) e.tentative = true;
  if (r.act_at) e.released = new Date(r.act_at).toISOString();
  return e;
}

// ---------------------------------------------------------------- per-series history (drawer "last releases")
const tokKey = (title) => [...tokens(title)].sort().join(' ');
/**
 * Releases of one series, newest first (≤ HIST_N): our own events with the same currency + country + title, then older
 * Nasdaq rows of the same token key followed backwards by value: at each older release the row whose actual equals the
 * "previous" we are looking for wins (Nasdaq lists m/m and y/y twins under one name); a release with a single row is taken
 * as is (revisions). own: [{ t, act, fc, pv }] (any order), raw: [{ t, act, cons, pv }] of the token key.
 */
export function seriesHistory(own, raw, now) {
  const rel = own.filter((r) => r.act && r.t <= now).sort((a, b) => b.t - a.t);
  const out = rel.slice(0, HIST_N).map((r) => ({ t: r.t, act: r.act, fc: r.fc, pv: r.pv }));
  const anchor = rel.length ? rel[rel.length - 1] : own.filter((r) => r.pv).sort((a, b) => a.t - b.t)[0];
  if (!anchor || out.length >= HIST_N || !raw || !raw.length) return out;
  const slots = new Map();
  for (const r of raw) { if (!r.act || r.t >= anchor.t - 6 * H || anchor.t - r.t > HIST_MAX_AGE) continue; const k = Math.round(r.t / MIN); if (!slots.has(k)) slots.set(k, []); slots.get(k).push(r); }
  let want = anchor.pv;
  for (const k of [...slots.keys()].sort((a, b) => b - a)) {
    if (out.length >= HIST_N) break;
    const rows = slots.get(k);
    let pick = null;
    if (rows.length === 1) pick = rows[0];
    else {
      const w = num(want); if (w == null) break;
      const sc = rows.map((r) => [Math.abs((num(r.act) ?? Infinity) - w), r]).sort((a, b) => a[0] - b[0]);
      if (sc[0][0] === Infinity || (sc.length > 1 && sc[0][0] === sc[1][0])) break;   // cannot tell the twins apart
      pick = sc[0][1];
    }
    out.push({ t: pick.t, act: pick.act, fc: pick.cons, pv: pick.pv });
    want = pick.pv;
  }
  return out;
}

/** econ/history.json payload for the series of the given events: { sk: { h: [[iso, act, fc, pv]…], n: next ISO | null } }. */
export function buildHistory(db, events, now) {
  const own = db.prepare('SELECT t, act, fc, pv FROM ev WHERE ccy = ? AND country = ? AND title = ?');
  let raw = null;
  const series = {};
  for (const e of events) {
    if (series[e.sk] || e.impact === 'hol' || e.speech) continue;
    const country = e.country, ccy = e.currency, title = e.title;
    const mine = own.all(ccy, country, title);
    if (!raw) { raw = new Map(); for (const r of db.prepare("SELECT t, ccy, country, title, act, cons, pv FROM nq WHERE act <> ''").all()) { const k = `${r.ccy}|${r.country}|${tokKey(r.title)}`; if (!raw.has(k)) raw.set(k, []); raw.get(k).push(r); } }
    const h = seriesHistory(mine, raw.get(`${ccy}|${country}|${tokKey(title)}`), now);
    const next = mine.filter((r) => r.t > now).sort((a, b) => a.t - b.t)[0];
    if (!h.length && !next) continue;
    series[e.sk] = { h: h.map((r) => [new Date(r.t).toISOString(), r.act, r.fc || '', r.pv || '']), n: next ? new Date(next.t).toISOString() : null };
  }
  return series;
}
const ORDER = 'ORDER BY t, CASE imp WHEN \'high\' THEN 0 WHEN \'med\' THEN 1 WHEN \'low\' THEN 2 ELSE 3 END, ccy, title';
export const eventsBetween = (db, lo, hi) => db.prepare(`SELECT * FROM ev WHERE t >= ? AND t < ? ${ORDER}`).all(lo, hi).map(toEvent);

const FLAG = { us: '🇺🇸', eu: '🇪🇺', de: '🇩🇪', fr: '🇫🇷', it: '🇮🇹', es: '🇪🇸', gb: '🇬🇧', jp: '🇯🇵', au: '🇦🇺', nz: '🇳🇿', ca: '🇨🇦', ch: '🇨🇭', cn: '🇨🇳', world: '🌐' };
const LEGACY_IMP = { high: 'high', med: 'medium', low: 'low', hol: 'low' };
/** Legacy snapshot (src/api/tools.md §1 "snapshot shape") for one language: VI groups by Vietnam date, EN by UTC date. */
export function legacySnapshot(events, lang, now) {
  const tz = lang === 'vi' ? 'Asia/Ho_Chi_Minh' : 'UTC';
  const hm = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const days = new Map();
  for (const e of events) {
    if (!MAJORS.includes(e.currency) && e.currency !== 'ALL') continue;   // its readers know the majors only
    const t = Date.parse(e.time), key = zonedDay(t, tz);
    if (!days.has(key)) days.set(key, { key, high: 0, rows: [] });
    const d = days.get(key), off = lang === 'vi' ? '+07:00' : '+00:00';
    const local = new Date(t + (lang === 'vi' ? 7 * H : 0)).toISOString().slice(0, 19) + off;
    const row = { iso: local, time: e.allDay ? (lang === 'vi' ? 'Cả ngày' : 'All day') : hm.format(t), cur: e.currency === 'ALL' ? 'All' : e.currency, flag: FLAG[e.country] || '', imp: LEGACY_IMP[e.impact] || 'low',
      name: lang === 'vi' ? e.title_vi : e.title, actual: e.actual || '—', forecast: e.forecast || '—', previous: e.previous || '—', past: t < now };
    if (lang === 'vi' && e.title_vi !== e.title) row.titleEn = e.title;
    if (lang === 'en') row.titleEn = e.title;
    if (e.better === 'better' || e.better === 'worse') row.trend = (e.better === 'better') === (direction(e.title) > 0) ? 'up' : 'down';
    if (e.impact === 'high') d.high++;
    d.rows.push(row);
  }
  const list = [...days.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
  const stamp = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric', hourCycle: 'h23' }).format(new Date(now)).replace(',', '');
  const [dmy, time] = stamp.split(' ');
  return { snapshotAt: new Date(now).toISOString(), source: 'live', updatedAtLabel: `${time} ${dmy}${lang === 'en' ? ' UTC' : ''}`, data: { from: list[0]?.key || '', to: list[list.length - 1]?.key || '', days: list } };
}

/** Monday 00:00 UTC of the week containing ms. */
const mondayUtc = (ms) => { const d = new Date(ms); const day = (d.getUTCDay() + 6) % 7; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day); };

/**
 * Files. Always econ/live.json (events of now − 3 h … now + 6 h + the hot release: what the page polls every ~12 s around a
 * high-impact release). light (a 15-s run with nothing new): only live.json. history: also econ/history.json.
 */
export async function writeOutputs(ctx, db, { now, dirty, all = false, sources, light = false, history = true, hot = null }) {
  const generated = new Date(now).toISOString();
  const snapshotAt = new Date(Math.max(sources.ff?.at || 0, sources.nasdaq?.at || 0) || now).toISOString();
  const liveEvents = eventsBetween(db, now - LIVE_BEFORE, now + LIVE_AFTER);
  await ctx.write('econ/live.json', { v: 1, generated, snapshotAt, hot: hot ? { id: hot.id, time: new Date(hot.t).toISOString(), fast: Math.abs(hot.t - now) <= FAST_WINDOW } : null, events: liveEvents });
  if (light) return { events: liveEvents.length, months: 0, light: true };
  const lo = mondayUtc(now) - 7 * DAY;
  const maxT = db.prepare('SELECT MAX(t) AS m FROM ev').get().m || now;
  const hi = Math.max(mondayUtc(now) + 14 * DAY, Math.min(maxT + 1, mondayUtc(now) + 21 * DAY));
  const events = eventsBetween(db, lo, hi);
  const months = db.prepare("SELECT strftime('%Y-%m', t / 1000, 'unixepoch') AS month, COUNT(*) AS count FROM ev GROUP BY month ORDER BY month").all();
  await ctx.write('econ/calendar.json', { v: 1, generated, snapshotAt, sources, from: ymd(lo), to: ymd(hi - 1), months: months.map((m) => m.month), events });
  for (const lang of ['vi', 'en']) await ctx.write(`econ/econcal.${lang}.json`, legacySnapshot(events, lang, now));
  const todo = all ? months.map((m) => m.month) : [...dirty];
  for (const m of todo) {
    const [y, mo] = m.split('-').map(Number);
    await ctx.write(`econ/${m}.json`, { v: 1, month: m, generated, events: eventsBetween(db, Date.UTC(y, mo - 1, 1), Date.UTC(y, mo, 1)) });
  }
  await ctx.write('econ/index.json', { v: 1, generated, months });
  if (history) await ctx.write('econ/history.json', { v: 1, generated, series: buildHistory(db, events, now) });
  return { events: events.length, months: todo.length };
}

// ---------------------------------------------------------------- fetching
/** Conditional GET of a Forex Factory feed. Returns { status: 200|304|404, body?: Uint8Array, etag, lm }. */
export async function fetchFf(ctx, url, prev = {}) {
  const headers = { 'user-agent': UA, accept: 'application/xml, text/xml;q=0.9, */*;q=0.5' };
  if (prev.etag) headers['if-none-match'] = prev.etag;
  if (prev.lm) headers['if-modified-since'] = prev.lm;
  const r = await ctx.fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
  if (r.status === 304 || r.status === 404) return { status: r.status, etag: prev.etag, lm: prev.lm };
  if (!r.ok) throw new Error(`HTTP ${r.status} ${new URL(url).host}`);
  const body = new Uint8Array(await r.arrayBuffer());
  return { status: 200, body, etag: r.headers.get('etag') || '', lm: r.headers.get('last-modified') || '' };
}

/** High-impact schedule event within ±15 min of now that still waits for its actual (drives the 1-min / 15-s cadence). */
export function hotEvent(db, now) {
  const list = db.prepare("SELECT id, t, title, ccy FROM ev WHERE imp = 'high' AND all_day = 0 AND tent = 0 AND t BETWEEN ? AND ? AND act = '' ORDER BY t")
    .all(now - HOT_WINDOW, now + HOT_WINDOW).filter((e) => !NO_FLAG.test(e.title));   // speeches etc. never get an actual
  // the one closest to now (several releases can share the window)
  return list.sort((a, b) => Math.abs(a.t - now) - Math.abs(b.t - now))[0] || null;
}
/** Next run delay: 15 s within ±5 min of the hot release, 1 min within ±15 min, else 5 min. */
export function nextDelay(hot, now) {
  if (!hot) return EVERY_MS;
  return Math.abs(hot.t - now) <= FAST_WINDOW ? FAST_MS : HOT_MS;
}

const sleep = (ms) => new Promise((r) => { const t = setTimeout(r, ms); t.unref?.(); });

/**
 * One refresh. rt: per-process runtime { db, hot } (tests pass their own). Returns a log summary.
 * @param {object} ctx HubData job ctx (+ optional env, pauseMs for tests)
 */
export async function refresh(ctx, rt) {
  const now = ctx.now();
  const db = rt.db || (rt.db = openDb(dbPath(ctx)));
  const env = ctx.env || process.env;
  const dirty = new Set(), info = [];
  const sources = getState(db, 'sources', {});
  const hot = hotEvent(db, now);
  const pause = ctx.pauseMs ?? 1500;

  // 1. schedule (Forex Factory): this week ≤ every 10 min, next week ≤ hourly; never in a 1-min "hot" run unless due
  for (const [key, url, every] of [['ff_this', FF_THIS, FF_THIS_EVERY], ['ff_next', FF_NEXT, FF_NEXT_EVERY]]) {
    const st = getState(db, key, {});
    if (st.at && now - st.at < every) continue;
    try {
      const r = await fetchFf(ctx, url, st);
      setState(db, key, { at: now, etag: r.etag, lm: r.lm, status: r.status });
      if (r.status === 200) {
        const list = parseFfXml(r.body);
        const s = storeFf(db, list, now, dirty);
        info.push(`${key}=${s.n}${s.removed ? `(-${s.removed})` : ''}`);
        sources.ff = { at: now, ok: true };
      } else { info.push(`${key}=${r.status}`); if (r.status === 304) sources.ff = { at: now, ok: true }; }
    } catch (e) { setState(db, key, { ...st, at: now - every + 2 * MIN }); info.push(`${key}=ERR ${String(e.message).slice(0, 60)}`); sources.ff = { ...(sources.ff || {}), ok: false }; }
  }

  // 2. actuals (Nasdaq); a 429 pauses Nasdaq for 30 s, 60 s, 2 min … ≤ 10 min (state nq_backoff)
  const fast = !!hot && Math.abs(hot.t - now) <= FAST_WINDOW;
  const backoff = getState(db, 'nq_backoff', { until: 0, n: 0 });
  if (env.ECON_NASDAQ !== 'off' && now < backoff.until) info.push(`nasdaq backoff ${Math.round((backoff.until - now) / 1000)}s`);
  else if (env.ECON_NASDAQ !== 'off') {
    const today = zonedDay(now, ET);
    let dates;
    const ahead = new Set();
    if (hot) dates = [zonedDay(hot.t, ET)];
    else {
      dates = [today, addDays(today, -1)];
      const back = [];
      // older days once (raw rows kept for the history drawer: state nqr:<day>; nqx:<day> counts empty answers)
      for (let i = 2; i <= BACKFILL_DAYS && back.length < BACKFILL_PER_RUN; i++) {
        const d = addDays(today, -i), done = getState(db, 'nqr:' + d);
        if ((!done || done < zonedMs(addDays(d, 1), 3, 0, ET)) && getState(db, 'nqx:' + d, 0) < EMPTY_TRIES) back.push(d);
      }
      dates.push(...back);
      for (let i = 1; i <= AHEAD_DAYS && ahead.size < AHEAD_PER_RUN; i++) {
        const d = addDays(today, i);
        if (now - getState(db, 'nqf:' + d, 0) >= AHEAD_EVERY) ahead.add(d);
      }
      dates.push(...ahead);
    }
    let shift = getState(db, 'nq_shift', 1), ok = 0, bad = 0, acts = 0, added = 0, limited = false;
    for (const [i, d] of dates.entries()) {
      if (limited) break;
      if (i) await sleep(pause);
      try {
        const j = await ctx.get(NASDAQ_ECON + addDays(d, shift), { ua: BROWSER_UA, headers: NASDAQ_HEADERS, timeoutMs: fast ? 10_000 : 20_000, retries: fast ? 0 : 1 });
        if (!j || !('data' in j)) throw new Error('bad payload');
        // re-detect the date shift: which US-Eastern date do these rows line up with?
        const pd = addDays(d, shift), score = (day) => {
          const rows = parseNasdaq(j, day), lo = zonedMs(day, 0, 0, ET);
          const sched = db.prepare("SELECT id, t, ccy, country, title, fc AS forecast, pv AS previous FROM ev WHERE src LIKE 'ff%' AND t >= ? AND t < ?").all(lo - 10 * MIN, lo + DAY + 10 * MIN);
          return matchRows(sched, rows).pairs.length;
        };
        const s0 = score(pd), s1 = score(addDays(pd, -1));
        let day = d;
        if (Math.max(s0, s1) >= 3 && Math.abs(s0 - s1) >= 3) { const ns = s0 > s1 ? 0 : 1; if (ns !== shift) { shift = ns; setState(db, 'nq_shift', shift); } day = addDays(pd, -shift); }
        if (day !== d) { bad++; continue; }   // the shift changed: this response is another day, fetch it next run
        const rows = parseNasdaq(j, d);
        ok++;
        // an empty answer ("No record found") never wipes a day we already hold; old empty days count as done
        if (rows.length) { const s = storeNasdaq(db, rows, d, now, dirty); acts += s.actuals; added += s.added; }
        // an upcoming day only remembers when it was asked: it must still be filled with actuals once it has passed
        if (ahead.has(d)) setState(db, 'nqf:' + d, now);
        else if (rows.length) setState(db, 'nqr:' + d, now); else setState(db, 'nqx:' + d, getState(db, 'nqx:' + d, 0) + 1);
      } catch (e) {
        bad++; info.push(`nq ${d} ERR ${String(e.message).slice(0, 60)}`);
        if (e.status === 429) { limited = true; const n = Math.min(backoff.n + 1, 6); setState(db, 'nq_backoff', { until: now + Math.min(10 * MIN, 15_000 * 2 ** n), n }); }
      }
    }
    if (!limited && backoff.n) setState(db, 'nq_backoff', { until: 0, n: 0 });
    if (ok) sources.nasdaq = { at: now, ok: true }; else if (bad) sources.nasdaq = { ...(sources.nasdaq || {}), ok: false };
    info.push(`nasdaq days=${ok}/${dates.length} shift=${shift} actuals+=${acts} new=${added}`);
  }
  setState(db, 'sources', sources);

  // 3. files: a 15-s run that brought nothing new writes live.json only (the full set at most once a minute)
  const first = !getState(db, 'months_written');
  const lastFull = getState(db, 'full_at', 0);
  const light = fast && !dirty.size && !first && now - lastFull < FULL_EVERY_HOT;
  rt.hot = hotEvent(db, ctx.now());
  const out = await writeOutputs(ctx, db, { now, dirty, all: first, sources, light, history: !hot, hot: rt.hot });
  if (!light) setState(db, 'full_at', now);
  if (first) setState(db, 'months_written', now);
  return `${info.join(' ')} events=${out.events} months=${out.months}${light ? ' light' : ''}${rt.hot ? ` hot=${rt.hot.ccy} ${rt.hot.title}` : ''}`;
}

export function jobs() {
  const rt = { db: null, hot: null, now: Date.now };
  return [{
    key: 'econ_calendar', everyMs: EVERY_MS, file: 'econ/calendar.json', timeoutMs: 110_000,
    nextMs: () => nextDelay(rt.hot, rt.now()),
    run: (ctx) => { rt.now = ctx.now; return refresh(ctx, rt); },
  }];
}
