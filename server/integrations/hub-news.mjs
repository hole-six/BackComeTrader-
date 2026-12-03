// Chart hub "News" tab — server aggregation jobs for the HubData scheduler (server/lib/hub-runtime.mjs): jobs() below.
// OWNER: hub module analysis-news-bds. Contract: src/api/hub.md "Analysis, News, Real estate". Keys: docs/KEYS.md
// "Chart hub Analysis / News / Real-estate data". Consumer: assets/js/pages/hub-news.js (loadFeed, loadCal, renderPred).
//
// What works TODAY without a server (assets/js/pages/hub-news.js): MarketWatch RSS (feeds.content.dowjones.io, CORS open),
// GitHub search API (repos), Polymarket Gamma + CLOB prices-history, and the macro calendar from our own econ-calendar
// snapshot (/{lang}/tools/economic-calendar/econcal.json). Topic rules, hot clustering (≥2 sources within 6 h), search,
// suggest, pagination, the "N new items" poll and the calendar countdown/hot cadence all run in the browser.
//
// What THIS module writes (outlets send no CORS header or need a User-Agent), keyless:
//   news/feed.json      every 10 min  RSS/RDF/Atom of the outlets in FEEDS (VN + international, central banks, SEC,
//                                     YouTube channel RSS as tier video). Titles + link + source + time only, never
//                                     article bodies. Reddit .rss answers 404/429 from the VPS → no community tier yet.
//   news/earnings.json  every 15 min  api.nasdaq.com earnings calendar, US-Eastern today + 6 days (browser-like headers).
//   news/kalshi.json    every 2 min   Kalshi: the public search endpoint kalshi.com itself uses (trending, sports
//                                     excluded, 24 h volume per event) with the documented trade-api v2 as fallback.
// Not built: news/vn-events.json (VN corporate actions: check the source's licence first), news/picks.json (editors).
// Every job THROWS instead of writing when it got nothing usable, so the scheduler keeps the last good file.
import { loadCore } from '../lib/hub-runtime.mjs';

export const meta = {
  provider: 'hub-news', name: 'Chart hub News aggregation jobs', kind: 'content', docs: 'src/api/hub.md',
  env: ['NEWS_USER_AGENT', 'KALSHI_API_KEY_ID', 'KALSHI_PRIVATE_KEY_PEM'],
};

export const OUT_DIR = '/data/news';
export const TIERS = ['news', 'analysis', 'community', 'video', 'repo'];
export const TOPICS = ['geopolitics', 'markets', 'crypto', 'tech', 'vn-biz', 'vn-policy', 'vn-society', 'philosophy'];
const YT = 'https://www.youtube.com/feeds/videos.xml?channel_id=';
// Curated outlets (source, tier, default topic; lang 'vi' = Vietnamese titles, tz for date strings without an offset).
// Every URL answered 200 + valid XML from the production VPS (VN, IPv4) on 2026-12-03. The browser already reads
// MarketWatch itself, so it is not repeated here. Nikkei Asia (RDF without dates), Yahoo Finance (404), Reddit (404/429)
// and Investing.com (TLS errors from some networks) were probed and left out.
export const FEEDS = [
  // Vietnam
  { url: 'https://vnexpress.net/rss/kinh-doanh.rss', source: 'VnExpress', tier: 'news', topic: 'vn-biz', lang: 'vi' },
  { url: 'https://cafef.vn/thi-truong-chung-khoan.rss', source: 'CafeF', tier: 'news', topic: 'vn-biz', lang: 'vi' },
  { url: 'https://cafef.vn/vi-mo-dau-tu.rss', source: 'CafeF', tier: 'news', topic: 'vn-biz', lang: 'vi' },
  { url: 'https://tuoitre.vn/rss/kinh-doanh.rss', source: 'Tuổi Trẻ', tier: 'news', topic: 'vn-biz', lang: 'vi', tz: '+07:00' },
  { url: 'https://thanhnien.vn/rss/kinh-te.rss', source: 'Thanh Niên', tier: 'news', topic: 'vn-biz', lang: 'vi' },
  { url: 'https://vietnambiz.vn/chung-khoan.rss', source: 'VietnamBiz', tier: 'news', topic: 'vn-biz', lang: 'vi' },
  { url: 'https://vietstock.vn/144/chung-khoan.rss', source: 'Vietstock', tier: 'news', topic: 'vn-biz', lang: 'vi' },
  { url: 'https://vneconomy.vn/chung-khoan.rss', source: 'VnEconomy', tier: 'news', topic: 'vn-biz', lang: 'vi' },
  // international markets
  { url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html', source: 'CNBC', tier: 'news', topic: 'markets' },
  { url: 'https://www.cnbc.com/id/10000664/device/rss/rss.html', source: 'CNBC', tier: 'news', topic: 'markets' },
  { url: 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain', source: 'WSJ', tier: 'news', topic: 'markets' },
  { url: 'https://www.bloomberg.com/feeds/markets/news.rss', source: 'Bloomberg', tier: 'news', topic: 'markets' },
  { url: 'https://www.ft.com/markets?format=rss', source: 'Financial Times', tier: 'news', topic: 'markets' },
  { url: 'https://feeds.bbci.co.uk/news/business/rss.xml', source: 'BBC', tier: 'news', topic: 'markets' },
  // crypto
  { url: 'https://www.coindesk.com/arc/outboundfeeds/rss/', source: 'CoinDesk', tier: 'news', topic: 'crypto' },
  { url: 'https://cointelegraph.com/rss', source: 'Cointelegraph', tier: 'news', topic: 'crypto' },
  { url: 'https://www.theblock.co/rss.xml', source: 'The Block', tier: 'news', topic: 'crypto' },
  { url: 'https://decrypt.co/feed', source: 'Decrypt', tier: 'news', topic: 'crypto' },
  // regulators + central banks
  { url: 'https://www.federalreserve.gov/feeds/press_all.xml', source: 'Federal Reserve', tier: 'news', topic: 'markets' },
  { url: 'https://www.sec.gov/news/pressreleases.rss', source: 'SEC', tier: 'news', topic: 'markets' },
  { url: 'https://www.ecb.europa.eu/rss/press.html', source: 'ECB', tier: 'news', topic: 'markets' },
  { url: 'https://www.federalreserve.gov/feeds/speeches.xml', source: 'Federal Reserve', tier: 'analysis', topic: 'markets' },
  { url: 'https://www.ecb.europa.eu/rss/blog.html', source: 'ECB', tier: 'analysis', topic: 'markets' },
  { url: 'https://www.bis.org/doclist/cbspeeches.rss', source: 'BIS', tier: 'analysis', topic: 'markets' },
  // video (YouTube channel RSS)
  { url: YT + 'UCIALMKvObZNtJ6AmdCLP7Lg', source: 'Bloomberg Television', tier: 'video', topic: 'markets' },
  { url: YT + 'UCrp_UI8XtuYfpiqluWLD7Lw', source: 'CNBC Television', tier: 'video', topic: 'markets' },
  { url: YT + 'UCEAZeUIeJs0IjQiqTCdVSIg', source: 'Yahoo Finance', tier: 'video', topic: 'markets' },
  { url: YT + 'UCK7tptUDHh-RYDsdxO1-5QQ', source: 'The Wall Street Journal', tier: 'video', topic: 'markets' },
];
export const HOT = { minSources: 2, windowSec: 6 * 3600 };
export const LIMITS = { days: 7, futureSec: 3600, perSource: 60, total: 600, concurrency: 6 };

export class NotConfigured extends Error {
  constructor(what) { super(`${what}: not configured (see docs/KEYS.md "Chart hub Analysis / News / Real-estate data")`); this.code = 'not_configured'; this.status = 501; }
}

export function status(env = process.env) {
  const has = (k) => Boolean(String(env[k] || '').trim());
  return {
    feed: { ok: true, missing: has('NEWS_USER_AGENT') ? [] : ['NEWS_USER_AGENT (recommended: identifies our fetcher to outlets)'] },
    earnings: { ok: true, missing: [] },
    kalshi: { ok: true, optional: has('KALSHI_API_KEY_ID') && has('KALSHI_PRIVATE_KEY_PEM') ? [] : ['KALSHI_API_KEY_ID', 'KALSHI_PRIVATE_KEY_PEM'] },
  };
}

// The page's own core (BCHubNewsCore: topicOf, tokens) so topics and the Kalshi merge key match the browser exactly.
function core() { try { return loadCore('hub-news.js'); } catch { return null; } }

// ============================ RSS 2.0 / RDF 1.0 / Atom ============================

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', laquo: '«', raquo: '»', reg: '®', trade: '™', copy: '©', euro: '€', pound: '£', yen: '¥', deg: '°', middot: '·', bull: '•', times: '×', szlig: 'ß', aelig: 'æ', oslash: 'ø', aring: 'å' };
const MARK = { acute: '́', grave: '̀', circ: '̂', tilde: '̃', uml: '̈', cedil: '̧' };
/** Decode XML/HTML entities: numeric, the common named ones and letter+accent (&ocirc; &aacute; …). Unknown → kept. */
export function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m; }
    if (NAMED[e] != null) return NAMED[e];
    const a = /^([a-z])(acute|grave|circ|tilde|uml|cedil)$/i.exec(e);
    return a ? (a[1] + MARK[a[2].toLowerCase()]).normalize('NFC') : m;
  });
}
const unCdata = (s) => String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
/** Plain one-line text: CDATA unwrapped, entities decoded (twice: some outlets double-encode inside CDATA), tags stripped. */
export function cleanText(s) {
  return decodeEntities(decodeEntities(unCdata(s)).replace(/<[^>]*>/g, ' ')).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
const tag = (blk, name) => { const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(blk); return m ? m[1] : ''; };

/** Parse a date string to UNIX seconds. `tz` (e.g. '+07:00') applies to strings without an offset, incl. "12/3/2026 9:41:00 AM". */
export function parseDate(s, tz = 'Z') {
  s = cleanText(s);
  if (!s) return NaN;
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i.exec(s);
  if (us) {
    let h = +us[4] % (us[7] ? 12 : 24); if (/pm/i.test(us[7] || '')) h += 12;
    const p2 = (n) => String(n).padStart(2, '0');
    s = `${us[3]}-${p2(us[1])}-${p2(us[2])}T${p2(h)}:${us[5]}:${us[6] || '00'}${tz}`;
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) s += tz;
  return Math.floor(Date.parse(s) / 1000);
}

/** XML → [{title, link, ts}] for every <item> (RSS 2.0, RDF 1.0) or <entry> (Atom). Titles/links only, no bodies. */
export function parseFeed(xml, { tz = 'Z', base } = {}) {
  const out = [];
  for (const m of String(xml).matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const blk = m[2];
    let link = cleanText(tag(blk, 'link'));
    if (!link) { const a = /<link\b[^>]*\brel=["']alternate["'][^>]*>/i.exec(blk) || /<link\b[^>]*>/i.exec(blk); link = a ? decodeEntities((/\bhref=["']([^"']+)["']/i.exec(a[0]) || [])[1] || '') : ''; }
    const vid = cleanText(tag(blk, 'yt:videoId'));
    if (vid) link = `https://youtu.be/${vid}`;   // the page dedupes on URL minus query: watch?v=… would collapse to one
    if (!link && /isPermaLink=["']true["']/i.test(blk)) link = cleanText(tag(blk, 'guid'));
    try { link = new URL(link, base).href; } catch { link = ''; }
    const ts = parseDate(tag(blk, 'pubDate') || tag(blk, 'published') || tag(blk, 'dc:date') || tag(blk, 'updated'), tz);
    out.push({ title: cleanText(tag(blk, 'title')), link, ts });
  }
  return out;
}

/** Topic: the page's keyword rules (BCHubNewsCore.topicOf); its catch-all 'markets' falls back to the feed's default. */
export function topicFor(title, feed, c = core()) {
  if (!c || typeof c.topicOf !== 'function') return feed.topic || 'markets';
  // Vietnamese "ai" means "who": only an upper-case "AI" may trigger the tech rule on Vietnamese titles
  const t = c.topicOf(feed.lang === 'vi' ? title.replace(/\b[Aa]i\b/g, ' ') : title);
  return t === 'markets' ? (feed.topic || 'markets') : t;
}

/** Normalise one parsed RSS item into the feed.json row the browser reads (title only, no body). null = unusable. */
export function toItem(raw, feed, c) {
  const ts = Number.isFinite(raw.ts) ? raw.ts : Math.floor(Date.parse(raw.pubDate || raw.published || raw.updated || '') / 1000);
  const title = String(raw.title || '').replace(/\s+/g, ' ').trim();
  const url = String(raw.link || '').trim();
  if (!title || !/^https?:\/\/[^/\s]+/i.test(url) || !Number.isFinite(ts) || ts <= 0) return null;
  return { title, url, source: feed.source, ts, tier: feed.tier, topic: c === undefined ? feed.topic : topicFor(title, feed, c) };
}

const urlKey = (u) => u.replace(/[?#].*$/, '');
/**
 * Window (7 d back, ≤ 1 h ahead), dedupe by URL without query/hash, newest first, ≤ perSource per source, ≤ total.
 * The total cap is shared fairly: every source keeps its newest k items with the largest k ≤ perSource that fits, so a
 * busy outlet cannot push a quiet one (a central bank's two releases this week) out of the file.
 */
export function mergeItems(items, nowSec, lim = LIMITS) {
  const lo = nowSec - lim.days * 86400, hi = nowSec + lim.futureSec, seen = new Set(), by = new Map();
  for (const it of [...items].sort((a, b) => b.ts - a.ts)) {
    if (it.ts < lo || it.ts > hi) continue;
    const k = urlKey(it.url); if (seen.has(k)) continue;
    seen.add(k);
    if (!by.has(it.source)) by.set(it.source, []);
    by.get(it.source).push(it);
  }
  const lists = [...by.values()], fit = (k) => lists.reduce((s, l) => s + Math.min(l.length, k), 0);
  let k = lim.perSource; while (k > 0 && fit(k) > lim.total) k--;
  const out = lists.flatMap((l) => l.slice(0, k));
  // leftover slots (k was rounded down): the next-newest item of the sources that still have some
  const extra = lists.flatMap((l) => l.slice(k, k + 1)).sort((a, b) => b.ts - a.ts).slice(0, Math.max(0, lim.total - out.length));
  return out.concat(k < lim.perSource ? extra : []).sort((a, b) => b.ts - a.ts);
}

async function pool(list, n, fn) {
  const res = new Array(list.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; res[k] = await fn(list[k]); } }));
  return res;
}

/** Fetch + parse every feed. Returns {items, failed:[{source, url, error}], ok: number of feeds that gave items}. */
export async function buildFeed(ctx, feeds = FEEDS) {
  const c = core(), nowSec = Math.floor(ctx.now() / 1000), failed = [];
  const ua = String(process.env.NEWS_USER_AGENT || '').trim() || undefined;
  const parts = await pool(feeds, LIMITS.concurrency, async (f) => {
    try {
      const xml = await ctx.get(f.url, { as: 'text', timeoutMs: 15_000, retries: 1, ua, headers: { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5' } });
      const rows = parseFeed(xml, { tz: f.tz, base: f.url }).map((r) => toItem(r, f, c)).filter(Boolean);
      if (!rows.length) throw new Error('no items (not RSS/Atom?)');
      return rows;
    } catch (e) { failed.push({ source: f.source, url: f.url, error: String(e.message || e).slice(0, 120) }); return []; }
  });
  return { items: mergeItems(parts.flat(), nowSec), failed, ok: parts.filter((p) => p.length).length };
}

// ============================ Nasdaq earnings calendar ============================

export const NASDAQ = 'https://api.nasdaq.com/api/calendar/earnings?date=';
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const NASDAQ_HEADERS = { accept: 'application/json, text/plain, */*', 'accept-language': 'en-US,en;q=0.9', origin: 'https://www.nasdaq.com', referer: 'https://www.nasdaq.com/' };
const ET = 'America/New_York';

/** "$1.23" → 1.23, "($0.05)" → -0.05, "$1,234,567" → 1234567, "N/A" / "" → null. */
export function parseMoney(s) {
  const t = String(s ?? '').trim();
  if (!t || /^n\/?a$/i.test(t) || t === '--') return null;
  const n = Number(t.replace(/[$,()\s]/g, ''));
  return Number.isFinite(n) ? (/^\(.*\)$/.test(t) || t.startsWith('-') ? -Math.abs(n) : n) : null;
}
/** UTC offset of US Eastern at a UTC instant, in minutes (-300 EST, -240 EDT). */
function etOffsetMin(ms) {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: ET, timeZoneName: 'longOffset' }).formatToParts(new Date(ms)).find((x) => x.type === 'timeZoneName').value;
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(p); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +(m[3] || 0)) : 0;
}
/** UNIX seconds of YYYY-MM-DD hh:00 in US Eastern (DST-correct). */
export function etTs(day, hour) {
  const [y, mo, d] = day.split('-').map(Number), guess = Date.UTC(y, mo - 1, d, hour);
  return Math.floor((guess - etOffsetMin(guess + 5 * 3600e3) * 60e3) / 1000);
}
/** The US-Eastern calendar date of a UTC instant, plus n days (YYYY-MM-DD). */
export function etDay(ms, plus = 0) {
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: ET, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  const [y, mo, dd] = d.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, dd + plus)).toISOString().slice(0, 10);
}
export const SESSIONS = { 'time-pre-market': ['pre-market', 8], 'time-after-hours': ['after-hours', 16] };
/** One Nasdaq calendar row → earnings.json event (pre-market 08:00 ET, after-hours 16:00 ET, unknown 12:00 ET). */
export function nasdaqRow(r, day) {
  const sym = String(r.symbol || '').trim(); if (!sym) return null;
  const [session, hour] = SESSIONS[r.time] || ['', 12], name = String(r.name || '').replace(/\s+/g, ' ').trim();
  return { ts: etTs(day, hour), title: name ? `${sym} — ${name}` : sym, eps_forecast: parseMoney(r.epsForecast), eps_last: parseMoney(r.lastYearEPS), session, mcap: parseMoney(r.marketCap) };
}

/** US-Eastern today + 6 days. A failed day keeps that day's events from the previous file. */
export async function buildEarnings(ctx, days = 7) {
  const now = ctx.now(), dates = Array.from({ length: days }, (_, i) => etDay(now, i)), failed = [];
  const prev = (await ctx.read('news/earnings.json', null))?.events || [];
  const per = await Promise.all(dates.map(async (day) => {
    try {
      const j = await ctx.get(NASDAQ + day, { ua: BROWSER_UA, headers: NASDAQ_HEADERS, timeoutMs: 20_000, retries: 1 });
      if (!j || !j.data) throw new Error(`bad payload ${JSON.stringify(j?.status || '').slice(0, 80)}`);
      return (j.data.rows || []).map((r) => nasdaqRow(r, day)).filter(Boolean);   // weekends/holidays: rows null
    } catch (e) {
      failed.push(`${day}: ${String(e.message || e).slice(0, 80)}`);
      return prev.filter((ev) => etDay(ev.ts * 1000) === day);
    }
  }));
  const events = per.flat().sort((a, b) => a.ts - b.ts || (b.mcap || 0) - (a.mcap || 0));
  return { events, failed, days: dates.length };
}

// ============================ Kalshi ============================

export const KALSHI = 'https://api.elections.kalshi.com';
export const KALSHI_SEARCH = `${KALSHI}/v1/search/series?order_by=trending&page_size=100&status=open&excluded_categories=Sports`;
export const KALSHI_EVENTS = `${KALSHI}/trade-api/v2/events?status=open&with_nested_markets=true&limit=200`;
const SKIP_FREQ = new Set(['fifteen_min', 'hourly']);   // expire before anyone reads them
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const r1 = (x) => Math.round(x * 10) / 10;

/** Kalshi market → kalshi.json row (merged with Polymarket by normalised question in the browser). */
export function kalshiRow(m) {
  return { question: m.title, category: m.category || '', outcomes: (m.outcomes || []).slice(0, 5), vol24: Number(m.volume_24h) || 0, end: String(m.close_time || '').slice(0, 10), url: m.url };
}

/**
 * Event + its markets (v1 search or v2 shape) → kalshi.json row. p = yes chance in % (last trade, else bid/ask mid),
 * d = change vs the previous day's price in percentage points (null when there is none) — the units hub-news.js uses
 * for Polymarket (outcomePrices × 100, oneDayPriceChange × 100).
 */
export function kalshiEvent(e, nowMs = Date.now(), c = core()) {
  const ms = (e.markets || []).filter((m) => !m.result && (m.status == null || m.status === 'active') && Date.parse(m.close_ts || m.close_time || '') > nowMs);
  if (!ms.length) return null;
  const outs = ms.map((m) => {
    const last = num(m.last_price_dollars), bid = num(m.yes_bid_dollars), ask = num(m.yes_ask_dollars), prev = num(m.previous_price_dollars);
    const yes = last > 0 ? last : bid > 0 && ask > 0 ? (bid + ask) / 2 : last;
    return { label: String(m.yes_subtitle || m.yes_sub_title || m.title || '').trim(), p: r1(yes * 100), d: last > 0 && prev > 0 ? r1((last - prev) * 100) : null, close: m.close_ts || m.close_time };
  });
  let outcomes;
  if (outs.length === 1) outcomes = [{ label: 'Yes', p: outs[0].p, d: outs[0].d }, { label: 'No', p: r1(100 - outs[0].p), d: null }];
  else outcomes = outs.sort((a, b) => b.p - a.p).map(({ label, p, d }) => ({ label, p, d }));
  const title = String(e.event_title || e.title || '').trim(), sub = String(e.event_subtitle || e.sub_title || '').trim();
  const series = String(e.series_ticker || e.event_ticker || '').toLowerCase();
  if (!title || !series) return null;
  const vol = e.recent_volume != null ? num(e.recent_volume) : ms.reduce((s, m) => s + num(m.volume_24h_fp ?? m.volume_24h), 0);
  // add the subtitle ("On Dec 9, 2026") unless it only repeats the title ("In 2028" on "2028 … winner?")
  const subNew = sub && sub.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !/^(in|on|by|before|after|at|the)$/.test(w)).some((w) => !title.toLowerCase().includes(w));
  const row = kalshiRow({ title: subNew ? `${title} (${sub})` : title, category: e.category, outcomes, volume_24h: Math.round(vol), close_time: outs.map((o) => o.close).sort().pop(), url: `https://kalshi.com/markets/${series}` });
  if (c && typeof c.tokens === 'function') row.key = c.tokens(title).sort().join(' ');   // = the page's normQ(question)
  return row;
}

/** Top ~60 non-sports events by 24 h volume. Search endpoint first, trade-api v2 (first 400 open events) as fallback. */
export async function buildKalshi(ctx, top = 60) {
  const now = ctx.now(), c = core(), opt = { timeoutMs: 25_000, retries: 1 };
  let events, via = 'search';
  try {
    const j = await ctx.get(KALSHI_SEARCH, opt);
    events = (j?.current_page || []).filter((e) => e.type !== 'competition' && !SKIP_FREQ.has(e.product_metadata?.series_frequency));
    if (!events.length) throw new Error('search: empty');
  } catch (e1) {
    via = `v2 (search failed: ${String(e1.message || e1).slice(0, 60)})`; events = [];
    let cur = '';
    try {
      for (let i = 0; i < 2; i++) {
        const j = await ctx.get(KALSHI_EVENTS + (cur ? `&cursor=${encodeURIComponent(cur)}` : ''), opt);
        events.push(...(j?.events || [])); cur = j?.cursor; if (!cur) break;
      }
    } catch (e2) { if (!events.length) throw new Error(`kalshi unreachable: search ${e1.message}; v2 ${e2.message}`); }
  }
  const markets = events.filter((e) => !/sport/i.test(e.category || '')).map((e) => kalshiEvent(e, now, c)).filter((m) => m && m.outcomes.length)
    .sort((a, b) => b.vol24 - a.vol24).slice(0, top);
  return { markets, via };
}

// ============================ scheduler jobs ============================

export function jobs() {
  return [
    {
      key: 'news_feed', everyMs: 10 * 60_000, file: 'news/feed.json', timeoutMs: 120_000,
      run: async (ctx) => {
        const r = await buildFeed(ctx);
        if (!r.items.length) throw new Error(`no feed items (failed ${r.failed.length}: ${r.failed.slice(0, 3).map((f) => `${f.source} ${f.error}`).join('; ')})`);
        await ctx.write('news/feed.json', { updated: Math.floor(ctx.now() / 1000), items: r.items });
        const fail = r.failed.length ? ` failed=${r.failed.length} [${r.failed.map((f) => f.source).join(', ')}]` : ' failed=0';
        return `items=${r.items.length} sources=${new Set(r.items.map((i) => i.source)).size} feeds=${r.ok}/${r.ok + r.failed.length}${fail}`;
      },
    },
    {
      key: 'news_earnings', everyMs: 15 * 60_000, file: 'news/earnings.json', timeoutMs: 120_000,
      run: async (ctx) => {
        const r = await buildEarnings(ctx);
        if (!r.events.length) throw new Error(`no earnings events (${r.failed.join('; ') || 'all days empty'})`);
        await ctx.write('news/earnings.json', { updated: Math.floor(ctx.now() / 1000), events: r.events });
        return `events=${r.events.length} days=${r.days} failed=${r.failed.length}${r.failed.length ? ' [' + r.failed.join('; ') + ']' : ''}`;
      },
    },
    {
      key: 'news_kalshi', everyMs: 2 * 60_000, file: 'news/kalshi.json', timeoutMs: 90_000,
      run: async (ctx) => {
        const r = await buildKalshi(ctx);
        if (!r.markets.length) throw new Error(`no kalshi markets (via ${r.via})`);
        await ctx.write('news/kalshi.json', { updated: Math.floor(ctx.now() / 1000), markets: r.markets });
        return `markets=${r.markets.length} via=${r.via}`;
      },
    },
  ];
}
