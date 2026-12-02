// Chart hub "News" tab — server aggregation jobs, documented STUB (not wired into jobs.mjs or any route yet).
// OWNER: hub module analysis-news-bds. Contract: src/api/hub.md "Analysis, News, Real estate". Keys: docs/KEYS.md
// "Chart hub Analysis / News / Real-estate data".
//
// What works TODAY without a server (assets/js/pages/hub-news.js): MarketWatch RSS (feeds.content.dowjones.io, CORS open),
// GitHub search API (repos), Polymarket Gamma + CLOB prices-history, and the macro calendar from our own econ-calendar
// snapshot (/{lang}/tools/economic-calendar/econcal.json). Topic rules, hot clustering (≥2 sources within 6 h), search,
// suggest, pagination, the "N new items" poll and the calendar countdown/hot cadence all run in the browser.
//
// What needs THIS server (outlets send no CORS header or need a User-Agent):
//   /data/news/feed.json       every 10 min: RSS/Atom of reputable outlets (VnExpress, CafeF, CoinDesk, Cointelegraph,
//                              Federal Reserve press, SEC press), YouTube channel RSS (tier video), Reddit .rss (tier
//                              community). Titles only + link + source + time; never article bodies. Keyless.
//   /data/news/earnings.json   every 15 min: api.nasdaq.com earnings calendar (keyless, needs a browser-like User-Agent).
//   /data/news/vn-events.json  daily: VN corporate actions (AGM, dividends) — check the source's licence first.
//   /data/news/kalshi.json     every 2 min: Kalshi public markets (403 to plain requests; KALSHI_API_KEY_ID optional).
//   /data/news/picks.json      editor-curated reading list (written by an admin, no AI).

export const meta = {
  provider: 'hub-news', name: 'Chart hub News aggregation jobs', kind: 'content', docs: 'src/api/hub.md',
  env: ['NEWS_USER_AGENT', 'KALSHI_API_KEY_ID', 'KALSHI_PRIVATE_KEY_PEM'],
};

export const OUT_DIR = '/data/news';
export const TIERS = ['news', 'analysis', 'community', 'video', 'repo'];
export const TOPICS = ['geopolitics', 'markets', 'crypto', 'tech', 'vn-biz', 'vn-policy', 'vn-society', 'philosophy'];
// per-feed mapping (source, tier, default topic); the job adds keyword topic rules identical to hub-news.js topicOf()
export const FEEDS = [
  { url: 'https://vnexpress.net/rss/kinh-doanh.rss', source: 'VnExpress', tier: 'news', topic: 'vn-biz' },
  { url: 'https://cafef.vn/thi-truong-chung-khoan.rss', source: 'CafeF', tier: 'news', topic: 'vn-biz' },
  { url: 'https://www.coindesk.com/arc/outboundfeeds/rss/', source: 'CoinDesk', tier: 'news', topic: 'crypto' },
  { url: 'https://cointelegraph.com/rss', source: 'Cointelegraph', tier: 'news', topic: 'crypto' },
  { url: 'https://www.federalreserve.gov/feeds/press_all.xml', source: 'Federal Reserve', tier: 'news', topic: 'markets' },
];
export const HOT = { minSources: 2, windowSec: 6 * 3600 };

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

/** Normalise one parsed RSS item into the feed.json row the browser reads (title only, no body). */
export function toItem(raw, feed) {
  const ts = Math.floor(Date.parse(raw.pubDate || raw.published || raw.updated || '') / 1000);
  const title = String(raw.title || '').replace(/\s+/g, ' ').trim();
  const url = String(raw.link || '').trim();
  if (!title || !/^https?:\/\//.test(url) || !Number.isFinite(ts)) return null;
  return { title, url, source: feed.source, ts, tier: feed.tier, topic: feed.topic };
}

/** Kalshi market → kalshi.json row (merged with Polymarket by normalised question in the browser). */
export function kalshiRow(m) {
  return { question: m.title, category: m.category || '', outcomes: (m.outcomes || []).slice(0, 5), vol24: Number(m.volume_24h) || 0, end: String(m.close_time || '').slice(0, 10), url: m.url };
}

export async function buildFeed() { throw new NotConfigured('news feed job (RSS fetch + parse not built yet; FEEDS listed)'); }
export async function buildEarnings() { throw new NotConfigured('earnings job (Nasdaq calendar client not built yet)'); }
export async function buildKalshi() { throw new NotConfigured('kalshi job (client not built yet)'); }
