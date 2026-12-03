// Chart hub "Phân tích / Analysis" — Vietnamese stock PRICES (contract: src/api/hub.md "Static JSON our server writes";
// consumer: assets/js/pages/hub-analysis.js startVnPollers + VN ticker page + techChart).
//
// Prices only. VN fundamentals (vn-stocks.json ratios, vn/<SYM>.json statements, iv/dcfIn) are licensed data and are NOT
// produced here.
//
// Source: VNDirect finfo (same upstream family as our chart relay; public, keyless): one bulk call returns the latest
// rows of every listed code —
//   https://api-finfo.vndirect.com.vn/v4/stock_prices?sort=date:desc&q=date:<today ICT>&size=3000&fields=…
//   (…&q=date:gte:<10 days ago>… when today has no session yet: weekends, holidays; and for the OHLC job)
// ~1 550 rows per trading day (types STOCK / ETF / IFC; prices in thousands of VND; intraday rows refresh during the
// session; ad* fields are split/dividend adjusted). The newest row per code is kept, so non-trading days and holidays
// simply show the last session. Only types STOCK and ETF with codes matching /^[A-Z0-9]{3,6}$/ are published.
// 5-year history comes from ctx.market.vnBars (dchart, the relay's VN upstream: adjusted daily bars in thousands).
//
// Jobs (wired in ./index.mjs):
//   buildPrices(ctx)  every 90 s in VN hours (≤ every 25 min outside, the scheduler uses 30 min) → analysis/vn-prices.json
//                     {updated_at: ISO time of the newest row, date, prices: {SYM: close in VND (×1000, whole dong)}};
//                     not rewritten when no price changed.
//   buildTick(ctx)    every 15 s, only Mon–Fri 09:00–15:05 ICT → analysis/vn-tick.json {t: unix s of the newest row,
//                     prices: {SYM: close in thousands}} (the page multiplies by 1000); only today's rows; skipped
//                     outside VN hours, on holidays and when nothing changed.
//   buildOhlc(ctx)    daily after 15:30 ICT → analysis/vn-ohlc/<SYM>.json {bars: [[t, o, h, l, c, v]]}, ascending,
//                     deduplicated, ~5 years: t = unix s at 00:00 UTC of the trading day, o/h/l/c adjusted prices in VND
//                     (×1000, the page's techChart labels and the price tile are both in dong), v = matched volume
//                     (shares).
//                     (a) appends / replaces the bars of the bulk call for every symbol that has a file;
//                     (b) backfills full history through ctx.market.vnBars for at most 150 symbols per run (missing
//                         files first, then the oldest full refresh beyond 60 days), progress in ctx.cache
//                         vn-ohlc/state.json;
//                     (c) a stored close that disagrees with the feed's adjusted close for the same day (a corporate
//                         action re-based the history: adClose ≠ close) or a gap older than the bulk window queues a
//                         full refetch of that symbol first.
import { vnHours } from './scheduler.mjs';

export const VND_UA = 'Mozilla/5.0 (compatible; chart-relay/1.0)';
const FIELDS = 'code,date,time,floor,type,open,high,low,close,adOpen,adHigh,adLow,adClose,nmVolume,basicPrice';
export const CODE_RE = /^[A-Z0-9]{3,6}$/;
const TYPES = new Set(['STOCK', 'ETF']);
const DAY = 86_400;
const ICT_MS = 7 * 3_600_000;
const FIVE_Y = (5 * 365 + 7) * DAY;

const ictDate = (ms) => new Date(ms + ICT_MS).toISOString().slice(0, 10);
const dayT = (date) => Date.parse(date + 'T00:00:00Z') / 1000;
const vnd = (k) => Math.round(+k * 1000);

/** today: only the current ICT session (~1 550 rows, ~330 KB); else the last `days` days, newest first (one page of 3000). */
export function bulkUrl(nowMs, { today = false, days = 10 } = {}) {
  const q = today ? `date:${ictDate(nowMs)}` : `date:gte:${ictDate(nowMs - days * DAY * 1000)}`;
  return `https://api-finfo.vndirect.com.vn/v4/stock_prices?sort=date:desc&q=${q}&size=3000&fields=${FIELDS}`;
}

const memo = new WeakMap(); // ctx.net -> Map(url -> {at, rows})

/**
 * One bulk call → valid rows (STOCK/ETF, code regex, close > 0). Throws on a malformed answer, and on too few rows
 * (error.empty = true: e.g. today's query on a holiday).
 */
export async function fetchBulk(ctx, { today = false, maxAgeMs = 10_000, minRows = 200 } = {}) {
  const now = ctx.now();
  const url = bulkUrl(now, { today });
  let m = memo.get(ctx.net);
  if (!m) { m = new Map(); memo.set(ctx.net, m); }
  const hit = m.get(url);
  if (hit && now - hit.at < maxAgeMs) return hit.rows;
  const j = await ctx.net.json(url, { headers: { 'User-Agent': VND_UA, Accept: 'application/json' }, timeoutMs: 20_000, retries: 1, backoffMs: 1500 });
  if (!j || !Array.isArray(j.data)) throw new Error('vndirect stock_prices: malformed answer');
  const rows = j.data.filter((r) => r && TYPES.has(r.type) && CODE_RE.test(String(r.code || '')) && /^\d{4}-\d{2}-\d{2}$/.test(String(r.date || '')) && +r.close > 0);
  if (rows.length < minRows) throw Object.assign(new Error(`vndirect stock_prices: only ${rows.length} usable rows`), { empty: true });
  for (const [k, v] of m) if (now - v.at > 120_000) m.delete(k);
  m.set(url, { at: now, rows });
  return rows;
}

/** Newest row per code. */
export function latestPerCode(rows) {
  const out = new Map();
  for (const r of rows) {
    const p = out.get(r.code);
    if (!p || r.date > p.date || (r.date === p.date && String(r.time || '') > String(p.time || ''))) out.set(r.code, r);
  }
  return out;
}
const rowMs = (r) => Date.parse(`${r.date}T${/^\d{2}:\d{2}(:\d{2})?$/.test(String(r.time || '')) ? r.time : '00:00:00'}+07:00`);
const sameMap = (a, b) => { const ka = Object.keys(a || {}), kb = Object.keys(b || {}); return ka.length === kb.length && ka.every((k) => a[k] === b[k]); };
const validPrices = (min) => (j) => { if (!j || !j.prices || Object.keys(j.prices).length < min) throw new Error('too few prices'); for (const v of Object.values(j.prices)) if (!(v > 0)) throw new Error('bad price'); return true; };

const lastPricesRun = new WeakMap(); // ctx.store -> ms

/** analysis/vn-prices.json: {updated_at, date, prices: {SYM: VND}}. */
export async function buildPrices(ctx, opts = {}) {
  const now = ctx.now();
  const last = lastPricesRun.get(ctx.store) || 0;
  if (!opts.force && !vnHours(now) && last && now - last < 25 * 60_000) return { skipped: 'outside VN hours' };
  // today's session first (small); weekends, holidays and early mornings fall back to the 10-day window
  let rows;
  try { rows = await fetchBulk(ctx, { today: true, minRows: opts.minRows }); } catch (e) { if (!e.empty) throw e; rows = await fetchBulk(ctx, { minRows: opts.minRows }); }
  const latest = latestPerCode(rows);
  lastPricesRun.set(ctx.store, now);
  const prices = {};
  let maxMs = 0, maxDate = '';
  for (const [code, r] of [...latest].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    prices[code] = vnd(r.close);
    const t = rowMs(r); if (t > maxMs) maxMs = t;
    if (r.date > maxDate) maxDate = r.date;
  }
  const prev = await ctx.store.readJson('analysis/vn-prices.json');
  if (prev && sameMap(prev.prices, prices)) return { unchanged: true, n: Object.keys(prices).length };
  await ctx.store.writeJson('analysis/vn-prices.json', { updated_at: new Date(maxMs || now).toISOString(), date: maxDate, prices }, { validate: validPrices(opts.minPrices ?? 100) });
  return { n: Object.keys(prices).length, date: maxDate };
}

/** analysis/vn-tick.json: {t, prices: {SYM: thousands}} — VN hours only, today's rows only. */
export async function buildTick(ctx, opts = {}) {
  const now = ctx.now();
  if (!opts.force && !vnHours(now)) return { skipped: 'outside VN hours' };
  let rows;
  try { rows = await fetchBulk(ctx, { today: true, minRows: opts.minRows }); } catch (e) { if (e.empty) return { skipped: 'no session today' }; throw e; }
  const latest = latestPerCode(rows);
  const today = ictDate(now);
  const prices = {};
  let maxMs = 0;
  for (const [code, r] of [...latest].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (r.date !== today) continue;
    prices[code] = +r.close;
    const t = rowMs(r); if (t > maxMs) maxMs = t;
  }
  if (!Object.keys(prices).length) return { skipped: 'no session today' };
  const prev = await ctx.store.readJson('analysis/vn-tick.json');
  if (prev && sameMap(prev.prices, prices)) return { unchanged: true, n: Object.keys(prices).length };
  await ctx.store.writeJson('analysis/vn-tick.json', { t: Math.floor((maxMs || now) / 1000), prices }, { validate: validPrices(opts.minPrices ?? 100) });
  return { n: Object.keys(prices).length };
}

// ---------------- daily OHLC files ----------------
/** Feed row → [t, o, h, l, c, v] in VND (adjusted fields). */
export function feedBar(r) {
  const o = vnd(r.adOpen ?? r.open), c = vnd(r.adClose ?? r.close);
  const h = Math.max(vnd(r.adHigh ?? r.high), o, c), l = Math.min(vnd(r.adLow ?? r.low), o, c);
  return [dayT(r.date), o, h, l, c, Math.round(+r.nmVolume || 0)];
}
/** Relay bar {t,o,h,l,c,v} (thousands) → [t, o, h, l, c, v] in VND. */
const relayBar = (b) => [Math.floor(b.t / DAY) * DAY, vnd(b.o), vnd(b.h), vnd(b.l), vnd(b.c), Math.round(+b.v || 0)];

/** Ascending, one bar per day (later entries win), trimmed to ~5 years from the newest bar. */
export function normBars(bars) {
  const m = new Map();
  for (const b of bars) if (Array.isArray(b) && b.length >= 6 && b[4] > 0) m.set(b[0], b);
  const out = [...m.values()].sort((a, b) => a[0] - b[0]);
  if (!out.length) return out;
  const cut = out[out.length - 1][0] - FIVE_Y;
  return out.filter((b) => b[0] >= cut);
}

/**
 * Merge the bulk-call bars of one symbol into its stored bars. Returns {bars, refetch: reason|null}.
 * Refetch when a stored close disagrees with the adjusted close of the same day (corporate action), or when the
 * stored history ends before the bulk window starts (a gap we cannot fill from the bulk call).
 */
export function mergeFeed(stored, feedRows) {
  const rows = [...feedRows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const fb = rows.map(feedBar);
  if (!fb.length) return { bars: stored, refetch: null };
  const byT = new Map(stored.map((b) => [b[0], b]));
  for (let i = 0; i < fb.length; i++) {
    const s = byT.get(fb[i][0]), r = rows[i];
    // the feed re-based this day (adjusted close ≠ raw close) and our copy still has the old scale → whole history
    const rebased = r.adClose != null && Math.abs(+r.adClose - +r.close) > 1e-9;
    if (s && rebased && Math.abs(s[4] - fb[i][4]) > Math.max(1, fb[i][4] * 0.005)) return { bars: stored, refetch: 'adjusted' };
  }
  const lastStored = stored.length ? stored[stored.length - 1][0] : 0;
  if (lastStored && lastStored < fb[0][0] - 7 * DAY && !byT.has(fb[0][0])) return { bars: stored, refetch: 'gap' };
  return { bars: normBars([...stored, ...fb]), refetch: null };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const validOhlc = (j) => { if (!j || !Array.isArray(j.bars) || !j.bars.length) throw new Error('no bars'); return true; };
const sameBars = (a, b) => a.length === b.length && a.every((x, i) => x.length === b[i].length && x.every((v, k) => v === b[i][k]));

/**
 * Daily OHLC files. opts: maxFull (default 150 full-history fetches per run), refreshDays (60), budgetMs (50 min),
 * gapMs (150 ms between relay history calls).
 */
export async function buildOhlc(ctx, opts = {}) {
  const t0 = Date.now(), now = ctx.now();
  const maxFull = opts.maxFull ?? 150, refreshDays = opts.refreshDays ?? 60, budget = opts.budgetMs ?? 50 * 60_000, gap = opts.gapMs ?? 150;
  const rows = await fetchBulk(ctx, { maxAgeMs: 60_000, minRows: opts.minRows });
  const byCode = new Map();
  for (const r of rows) { if (!byCode.has(r.code)) byCode.set(r.code, []); byCode.get(r.code).push(r); }
  const universe = [...byCode.keys()].sort();
  const state = (await ctx.cache.readJson('vn-ohlc/state.json')) || { full: {} };
  state.full = state.full || {};
  const today = ictDate(now);
  const queue = []; // [priority, code, reason]
  let appended = 0, unchanged = 0;
  for (const code of universe) {
    const rel = `analysis/vn-ohlc/${code}.json`;
    const cur = await ctx.store.readJson(rel);
    if (!cur || !Array.isArray(cur.bars) || !cur.bars.length) { queue.push([1, code, 'missing']); continue; }
    const { bars, refetch } = mergeFeed(cur.bars, byCode.get(code));
    if (refetch) { queue.push([0, code, refetch]); continue; }
    if (sameBars(bars, cur.bars)) { unchanged++; } else { await ctx.store.writeJson(rel, { bars }, { validate: validOhlc }); appended++; }
    const lastFull = state.full[code] ? Date.parse(state.full[code]) : 0;
    if (now - lastFull > refreshDays * DAY * 1000) queue.push([2, code, 'refresh', lastFull]);
  }
  queue.sort((a, b) => a[0] - b[0] || (a[0] === 2 ? a[3] - b[3] : a[1] < b[1] ? -1 : 1));
  let full = 0, failed = 0, consecutive = 0;
  const reasons = {};
  for (const [, code, reason] of queue) {
    if (full >= maxFull || Date.now() - t0 > budget || consecutive >= 10) break;
    try {
      if (full + failed) await sleep(gap);
      const hist = await ctx.market.vnBars(code, '1d', Math.floor(now / 1000) - FIVE_Y, Math.floor(now / 1000) + DAY);
      // the bulk call's bars win on the same day (same snapshot as vn-prices; identical after the close)
      const bars = normBars([...(hist || []).map(relayBar), ...(byCode.get(code) || []).map(feedBar)]);
      consecutive = 0;
      if (!bars.length) { failed++; continue; }
      await ctx.store.writeJson(`analysis/vn-ohlc/${code}.json`, { bars }, { validate: validOhlc });
      state.full[code] = today;
      full++; reasons[reason] = (reasons[reason] || 0) + 1;
    } catch (e) {
      failed++; consecutive++;
      ctx.log?.warn?.(`[vn-ohlc] ${code}: ${e.message}`);
    }
  }
  state.lastRun = new Date(now).toISOString();
  await ctx.cache.writeJson('vn-ohlc/state.json', state);
  if (!appended && !full && !unchanged && failed) throw new Error(`vn-ohlc: nothing written (${failed} history fetches failed)`);
  return { symbols: universe.length, appended, unchanged, full, failed, queued: queue.length, reasons };
}
