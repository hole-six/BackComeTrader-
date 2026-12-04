// Hub data job "outlook": macro outlook cards for the chart hub (Phân tích → Vĩ mô, Signal macro card).
// Engine (rules, templates): server/lib/outlook/engine.mjs; optional AI summary: server/lib/outlook/ai.mjs.
// Decision: docs/DECISIONS.md "Macro outlook: deterministic engine + optional AI summary" (owner request 2026-12-04).
//
// When: the scheduler asks every 5 min; a full run happens only
//   - after 08:00 and after 15:30 ICT (once per slot),
//   - after a high-impact US release got its actual (≥ 3 min after the release, ≥ 30 min after the previous run),
//   - when an output file is missing (first deploy).
// Inputs (all ours or public, already collected by other jobs; nothing is invented):
//   market relay daily bars   M:DXY, M:US10Y, M:US13W, M:VIX, M:SPX, M:NDX, M:RUT, VN:VNINDEX, VN:VN30, VN:VN30F1M,
//                             FUT:GC, FUT:CL, FX:USDVND (Yahoo / VNDirect via server/lib/market), Binance BTCUSDT 1D klines
//   analysis/macro.json       FRED DFF, DGS2, DFII10, CPIAUCSL …            analysis/index-pe/summary.json  P/E percentiles
//   econ/calendar.json + econ/<yyyy-mm>.json (this + last month) + econ/history.json   surprises, next FOMC / release
//   hub/positioning/grid.json (BTC funding, F&G), hub/positioning/cot/<SYM>.json, gold/latest.json (Vietcombank USD/VND)
//   news/feed.json            headlines for the optional AI summary only
// Writes (atomic, last good file kept on failure):
//   analysis/outlook/<asset>.json   one card (engine.buildOutlook shape + history[] + ai?)   asset: vn us gold usd oil crypto
//   analysis/outlook/index.json     { v, updated, state, reason, assets: [{ asset, verdict, prob, confidence, headline, updated }] }
// History: SQLite OUTLOOK_DB_PATH (default <data root>/../outlook.db): table outlook_runs (one row per asset and run),
// ai_usage (monthly AI spend), outlook_meta (last run, last release handled).
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { factors, stats, riskState, buildOutlook, nextEvent, ASSET_KEYS } from '../outlook/engine.mjs';
import { aiConfig, makeClient, narrate, AI_LABEL } from '../outlook/ai.mjs';

export const DIR = 'analysis/outlook';
export const SLOTS = [[8, 0], [15, 30]];
const ICT = 7 * 3_600_000, DAY = 86_400_000, MIN = 60_000;
export const BARS = { DXY: 'M:DXY', US10Y: 'M:US10Y', US13W: 'M:US13W', VIX: 'M:VIX', SPX: 'M:SPX', NDX: 'M:NDX', RUT: 'M:RUT', VNINDEX: 'VN:VNINDEX', VN30: 'VN:VN30', VN30F1M: 'VN:VN30F1M', GC: 'FUT:GC', CL: 'FUT:CL', USDVND: 'FX:USDVND' };
export const BINANCE_BTC = 'https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=260';
const STALE_DAYS = 10;
// news filter per asset (titles of our own feed; for the AI summary only)
export const NEWS_RE = {
  vn: /VN-?Index|VN30|chứng khoán|cổ phiếu|Ngân hàng Nhà nước|NHNN|tỷ giá|lãi suất|khối ngoại|HOSE/i,
  us: /S&P|Nasdaq|Wall Street|Dow\b|stocks?\b|equities|Fed\b|FOMC|Treasury/i,
  gold: /\bgold\b|vàng|bullion/i,
  usd: /dollar|\bUSD\b|Fed\b|FOMC|tỷ giá|Treasury yields?/i,
  oil: /\boil\b|crude|OPEC|Brent|\bWTI\b|giá dầu|xăng dầu/i,
  crypto: /bitcoin|\bBTC\b|crypto|ether(eum)?\b|stablecoin/i,
};

// ------------------------------------------------------------------------------------------------ history store
const dbs = new Map();
export function openDb(path) {
  if (dbs.has(path)) return dbs.get(path);
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS outlook_runs (id INTEGER PRIMARY KEY, asset TEXT NOT NULL, at INTEGER NOT NULL, verdict TEXT NOT NULL,
      prob INTEGER, confidence INTEGER, score REAL, state TEXT, reason TEXT, by TEXT, headline TEXT, contribs TEXT);
    CREATE INDEX IF NOT EXISTS outlook_runs_asset ON outlook_runs (asset, at);
    CREATE TABLE IF NOT EXISTS outlook_meta (k TEXT PRIMARY KEY, v TEXT);
    CREATE TABLE IF NOT EXISTS ai_usage (month TEXT PRIMARY KEY, usd REAL NOT NULL DEFAULT 0, calls INTEGER NOT NULL DEFAULT 0, fails INTEGER NOT NULL DEFAULT 0);`);
  dbs.set(path, db);
  return db;
}
export const closeDb = (path) => { const db = dbs.get(path); if (db) { db.close(); dbs.delete(path); } };
const meta = (db, k, v) => {
  if (v === undefined) return db.prepare('SELECT v FROM outlook_meta WHERE k = ?').get(k)?.v ?? null;
  db.prepare('INSERT INTO outlook_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, String(v));
};
/** Runs of one asset, newest first. */
export function runsOf(db, asset, limit = 60) {
  return db.prepare('SELECT * FROM outlook_runs WHERE asset = ? ORDER BY at DESC, id DESC LIMIT ?').all(asset, limit)
    .map((r) => ({ at: r.at, verdict: r.verdict, prob: r.prob, confidence: r.confidence, score: r.score, state: r.state, reason: r.reason, by: r.by, headline: r.headline, contribs: JSON.parse(r.contribs || '[]') }));
}
const monthKey = (ms) => new Date(ms + ICT).toISOString().slice(0, 7);
export function budgetTracker(db, nowMs) {
  const m = monthKey(nowMs);
  return {
    spent: () => db.prepare('SELECT usd FROM ai_usage WHERE month = ?').get(m)?.usd || 0,
    add: (usd, ok) => db.prepare(`INSERT INTO ai_usage (month, usd, calls, fails) VALUES (?, ?, 1, ?)
      ON CONFLICT(month) DO UPDATE SET usd = usd + excluded.usd, calls = calls + 1, fails = fails + excluded.fails`).run(m, usd || 0, ok ? 0 : 1),
  };
}

// ------------------------------------------------------------------------------------------------ when to run
/** Most recent 08:00 / 15:30 ICT slot at or before t (ms). */
export function lastSlot(t) {
  const d = new Date(t + ICT), base = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - ICT;
  const cands = [];
  for (const off of [0, -DAY]) for (const [h, m] of SLOTS) cands.push(base + off + (h * 60 + m) * MIN);
  return Math.max(...cands.filter((x) => x <= t));
}
/** High-impact US releases with an actual, released in (since, now − 3 min]. */
export function newReleases(events, since, now) {
  return (events || []).filter((e) => e && e.impact === 'high' && e.country === 'us' && e.actual && Date.parse(e.time) > since && Date.parse(e.time) <= now - 3 * MIN);
}
/** Why to run now, or null. */
export function dueReason({ now, lastRun, calendar, filesMissing }) {
  if (filesMissing) return 'init';
  if (!lastRun || lastRun < lastSlot(now)) { const d = new Date(lastSlot(now) + ICT); return `slot ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} ICT`; }
  if (now - lastRun >= 30 * MIN) {
    const rel = newReleases(calendar?.events, lastRun, now);
    if (rel.length) return 'release: ' + rel.map((e) => e.title).slice(0, 3).join(', ');
  }
  return null;
}

// ------------------------------------------------------------------------------------------------ inputs
const fresh = (st, now) => st && now - Date.parse(st.date + 'T00:00:00Z') <= STALE_DAYS * DAY;
export async function gather(ctx, now) {
  const read = (rel) => ctx.store.readJson(rel, null);
  const st = {}, missing = [];
  await Promise.all(Object.entries(BARS).map(async ([k, id]) => {
    try { const r = await ctx.market.bars(id, '1d', { limit: 260 }); const s = stats(r?.bars); if (fresh(s, now)) st[k] = s; else missing.push(k); } catch { missing.push(k); }
  }));
  try {
    const k = await ctx.net.json(BINANCE_BTC, { timeoutMs: 15000 });
    const s = stats((k || []).map((x) => ({ t: Math.floor(x[0] / 1000), o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] })));
    if (fresh(s, now)) st.BTC = s; else missing.push('BTC');
  } catch { missing.push('BTC'); }
  const [macro, pe, grid, gold, cal, hist, feed, ...cots] = await Promise.all([
    read('analysis/macro.json'), read('analysis/index-pe/summary.json'), read('hub/positioning/grid.json'), read('gold/latest.json'),
    read('econ/calendar.json'), read('econ/history.json'), read('news/feed.json'),
    ...['GOLD', 'WTI', 'SP500', 'BTC'].map((s) => read(`hub/positioning/cot/${s}.json`)),
  ]);
  const months = [monthKey(now), monthKey(now - 32 * DAY)];
  const arch = await Promise.all(months.map((m) => read(`econ/${m}.json`)));
  const byId = new Map();
  for (const src of [...arch, cal]) for (const e of src?.events || []) if (e && e.id) byId.set(e.id, e);
  const fred = {};
  for (const s of macro?.series || []) fred[s.id] = { raw: s.raw, date: s.date };
  const peMap = {};
  for (const it of pe?.items || []) peMap[it.key] = it;
  const cot = {};
  ['GOLD', 'WTI', 'SP500', 'BTC'].forEach((k, i) => { if (cots[i] && Number.isFinite(cots[i].index)) cot[k] = cots[i]; });
  const btc = grid?.rows?.BTC;
  const fx = gold?.hero?.fx;
  return {
    I: {
      now, st, fred, pe: peMap, cot, events: [...byId.values()], series: hist?.series || null,
      crypto: btc ? { funding: Number.isFinite(btc.funding) ? btc.funding : null, fng: btc.fng || null, at: grid.u || null } : null,
      gold: fx && fx.usdvnd ? { usdvnd: fx.usdvnd, at: (fx.t || 0) * 1000 } : null,
    },
    calendar: cal, news: feed?.items || [], missing,
  };
}

/** Recent headlines (≤ 72 h, ≤ 8) for one asset from our feed. */
export function newsFor(asset, items, now) {
  const re = NEWS_RE[asset], from = now / 1000 - 72 * 3600, seen = new Set();
  return (items || []).filter((n) => n && n.title && n.ts >= from && re.test(n.title)).sort((a, b) => b.ts - a.ts)
    .filter((n) => { const k = n.title.toLowerCase().slice(0, 60); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8)
    .map((n) => ({ title: n.title, source: n.source, url: n.url, ts: n.ts }));
}

// ------------------------------------------------------------------------------------------------ the job
const dbPathOf = (ctx) => (ctx.env?.OUTLOOK_DB_PATH) || join(dirname(ctx.store.dir), 'outlook.db');

/**
 * @param {object} ctx  hub data ctx (store, net, market, env, now, log) + optional aiClient (tests)
 * @param {{force?: boolean, reason?: string}} [opt]
 */
export async function build(ctx, opt = {}) {
  const now = ctx.now ? ctx.now() : Date.now(), log = ctx.log || console;
  const db = openDb(dbPathOf(ctx));
  const lastRun = Number(meta(db, 'last_run_at')) || 0;
  let reason = opt.reason || null;
  if (!opt.force) {
    const filesMissing = !(await ctx.store.mtime(`${DIR}/index.json`));
    const calendar = filesMissing || !lastRun || lastRun >= lastSlot(now) ? await ctx.store.readJson('econ/calendar.json', null) : null;
    reason = dueReason({ now, lastRun, calendar, filesMissing });
    if (!reason) return { skipped: true, last_run: lastRun ? new Date(lastRun).toISOString() : null };
  }
  reason ||= 'manual';
  const { I, news, missing } = await gather(ctx, now);
  const F = factors(I);
  const risk = riskState(F);
  const ev = nextEvent(I.events, now, I.series);
  const cfg = aiConfig(ctx.env || {});
  let client = null;
  if (cfg.enabled) { try { client = ctx.aiClient || await makeClient(cfg, ctx.aiFetch); } catch (e) { log.warn?.(`[outlook] AI client unavailable: ${e.message}`); } }
  const budget = budgetTracker(db, now);
  const cards = [], ai = { calls: 0, ok: 0, cost: 0, reasons: [] };
  const insert = db.prepare('INSERT INTO outlook_runs (asset, at, verdict, prob, confidence, score, state, reason, by, headline, contribs) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  for (const key of ASSET_KEYS) {
    const hist = runsOf(db, key, 400);
    const card = buildOutlook(key, F, I, { prev: hist[0] || null, hist: hist.slice(1), state: risk.key, ev });
    if (!card) { log.warn?.(`[outlook] ${key}: too little data, last file kept`); continue; }
    const S = card._score; delete card._score;
    card.reason = reason;
    if (client) {
      const nws = newsFor(key, news, now);
      const r = await narrate({ client, cfg, card, news: nws, budget, log });
      ai.calls += r.cost > 0 || r.ok ? 1 : 0; ai.cost += r.cost || 0;
      if (r.ok) {
        ai.ok++;
        // the deterministic text stays in the file (the page can show it next to the AI one)
        card.ai = { model: r.model, label: AI_LABEL, at: card.updated, news: nws, rules: { headline: card.headline, summary: card.summary } };
        card.headline = { ...r.headline, by: 'ai' }; card.summary = { ...r.summary, by: 'ai' };
      } else ai.reasons.push(`${key}: ${r.reason}`);
    }
    insert.run(key, now, S.verdict, S.prob, S.confidence, S.score, risk.key, reason, card.headline.by, card.headline.vi, JSON.stringify(S.contribs.map((c) => ({ id: c.id, pts: c.pts }))));
    card.history = runsOf(db, key, 60).map(({ at, verdict, prob, confidence, score, reason: why, by }) => ({ at: new Date(at).toISOString(), verdict, prob, confidence, score, reason: why, by }));
    cards.push(card);
  }
  if (cards.length < 3) throw new Error(`outlook: only ${cards.length} assets had enough data (missing series: ${missing.join(', ') || 'none'}); last files kept`);
  for (const c of cards) await ctx.store.writeJson(`${DIR}/${c.asset}.json`, c, { validate: (o) => o.verdict && o.why.length > 0 && o.wrong_if.length > 0 });
  const index = {
    v: 1, updated: new Date(now).toISOString(), reason, state: { key: risk.key, score: risk.score },
    assets: cards.map((c) => ({ asset: c.asset, name: c.name, verdict: c.verdict.key, prob: c.prob, confidence: c.confidence, score: c.score, headline: c.headline, by: c.headline.by, updated: c.updated })),
    missing, ai: cfg.enabled ? { model: cfg.model, ok: ai.ok, calls: ai.calls } : null,
  };
  await ctx.store.writeJson(`${DIR}/index.json`, index, { validate: (o) => o.assets.length >= 3 });
  meta(db, 'last_run_at', now);
  db.prepare('DELETE FROM outlook_runs WHERE at < ?').run(now - 400 * DAY);
  return { reason, assets: cards.map((c) => `${c.asset}:${c.verdict.key}/${c.prob}%/${c.confidence}%`).join(' '), state: risk.key, missing, ai: cfg.enabled ? { ...ai, cost: +ai.cost.toFixed(4), spent_month: +budget.spent().toFixed(4) } : 'off' };
}

