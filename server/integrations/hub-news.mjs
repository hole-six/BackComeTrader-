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
//                                     YouTube channel RSS as tier video, Hacker News as community). Titles + link +
//                                     source + time only, never article bodies.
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
// Curated reputable outlets, keyless RSS/RDF/Atom, titles + links only. Every URL answered 200 + valid XML with items
// from the production VPS (VN, IPv4) on 2026-12-03 and had items inside the 7-day window unless marked "slow" (official
// feeds that publish weekly). lang 'vi' → dates without an offset are ICT (+07:00) and the "ai" guard in topicFor;
// ua 'browser' → the outlet only answers a browser-like User-Agent. Probed and left out (reason):
//   VN: Lao Động (JS cookie wall), Báo Đầu tư (empty channels), VIR (404), Việt Nam News (UTF-16 XML), Saigon Times
//       (/feed is HTML), SBV (no RSS), NLD (tuoitre.vn/nld/rss frozen since mid-2026), Nhân Dân kinh-te (≥ 9 days stale),
//       CafeF thi-truong, Thanh Niên chung-khoan / kinh-te-the-gioi, VTV tai-chinh (stale or duplicates).
//   Intl: Barron's (403), Forbes money (404), Kitco RSS (404/HTML), Yahoo Finance RSS (404), Investing.com (timeout from
//       the VPS), CryptoSlate (403 Cloudflare), Treasury / IMF / World Bank (no keyless RSS: 403/404), BLS (one static
//       item), Liberty Street Economics (3 MB per fetch), Blockworks / Calculated Risk / Bruegel / RBA / Real Vision
//       (months stale), Bloomberg Wealth (empty), Reddit (404/429 and an HTML wall from the VPS), MarketWatch (the
//       browser reads it itself).
const YT = 'https://www.youtube.com/feeds/videos.xml?channel_id=';
const vn = (url, source, tier = 'news', topic = 'vn-biz') => ({ url, source, tier, topic, lang: 'vi' });
const en = (url, source, tier = 'news', topic = 'markets', o = {}) => ({ url, source, tier, topic, ...o });
const yt = (id, source, topic = 'markets', o = {}) => ({ url: YT + id, source, tier: 'video', topic, ...o });
export const FEEDS = [
  // ---- Vietnam (Vietnamese unless noted)
  vn('https://vnexpress.net/rss/kinh-doanh.rss', 'VnExpress'),
  vn('https://vnexpress.net/rss/bat-dong-san.rss', 'VnExpress'),
  en('https://e.vnexpress.net/rss/business.rss', 'VnExpress International', 'news', 'vn-biz'),
  vn('https://cafef.vn/thi-truong-chung-khoan.rss', 'CafeF'),
  vn('https://cafef.vn/vi-mo-dau-tu.rss', 'CafeF'),
  vn('https://cafef.vn/tai-chinh-ngan-hang.rss', 'CafeF'),
  vn('https://cafef.vn/bat-dong-san.rss', 'CafeF'),
  vn('https://cafef.vn/doanh-nghiep.rss', 'CafeF'),
  vn('https://cafef.vn/tai-chinh-quoc-te.rss', 'CafeF', 'news', 'markets'),
  vn('https://tuoitre.vn/rss/kinh-doanh.rss', 'Tuổi Trẻ'),
  vn('https://thanhnien.vn/rss/kinh-te.rss', 'Thanh Niên'),
  vn('https://thanhnien.vn/rss/kinh-te/ngan-hang.rss', 'Thanh Niên'),
  vn('https://dantri.com.vn/rss/kinh-doanh.rss', 'Dân trí'),
  vn('https://dantri.com.vn/rss/bat-dong-san.rss', 'Dân trí'),
  vn('https://vietnamnet.vn/rss/kinh-doanh.rss', 'VietNamNet'),
  vn('https://znews.vn/rss/kinh-doanh-tai-chinh.rss', 'Znews'),
  vn('https://vov.vn/rss/kinh-te.rss', 'VOV'),
  vn('https://vtv.vn/rss/kinh-te.rss', 'VTV'),
  vn('https://www.vietnamplus.vn/rss/kinhte-311.rss', 'VietnamPlus'),
  vn('https://www.tinnhanhchungkhoan.vn/rss/home.rss', 'Đầu tư Chứng khoán'),
  vn('https://thoibaotaichinhvietnam.vn/rss_feed/tai-chinh', 'Thời báo Tài chính'),
  vn('https://vietnambiz.vn/chung-khoan.rss', 'VietnamBiz'),
  vn('https://vietnambiz.vn/tai-chinh.rss', 'VietnamBiz'),
  vn('https://vietnambiz.vn/doanh-nghiep.rss', 'VietnamBiz'),
  vn('https://vietnambiz.vn/hang-hoa.rss', 'VietnamBiz', 'news', 'markets'),
  vn('https://vietstock.vn/144/chung-khoan.rss', 'Vietstock'),
  vn('https://vietstock.vn/761/kinh-te/vi-mo.rss', 'Vietstock'),
  vn('https://vietstock.vn/757/tai-chinh/ngan-hang.rss', 'Vietstock'),
  vn('https://vietstock.vn/763/bat-dong-san.rss', 'Vietstock'),
  vn('https://vietstock.vn/733/doanh-nghiep.rss', 'Vietstock'),
  vn('https://vietstock.vn/2/hang-hoa.rss', 'Vietstock', 'news', 'markets'),
  vn('https://vietstock.vn/772/the-gioi/tai-chinh-quoc-te.rss', 'Vietstock', 'news', 'markets'),
  vn('https://vietstock.vn/1636/nhan-dinh-phan-tich/nhan-dinh-thi-truong.rss', 'Vietstock', 'analysis'),
  vn('https://vietstock.vn/145/chung-khoan/y-kien-chuyen-gia.rss', 'Vietstock', 'analysis'),
  vn('https://vietstock.vn/582/nhan-dinh-phan-tich/phan-tich-co-ban.rss', 'Vietstock', 'analysis'),      // slow
  vn('https://vneconomy.vn/chung-khoan.rss', 'VnEconomy'),
  vn('https://vneconomy.vn/tai-chinh.rss', 'VnEconomy'),
  vn('https://vneconomy.vn/dau-tu.rss', 'VnEconomy'),
  vn('https://vneconomy.vn/dia-oc.rss', 'VnEconomy'),
  vn('https://vneconomy.vn/thi-truong.rss', 'VnEconomy'),
  vn('https://vneconomy.vn/kinh-te-the-gioi.rss', 'VnEconomy', 'news', 'markets'),
  // ---- international business + markets
  en('https://www.cnbc.com/id/100003114/device/rss/rss.html', 'CNBC'),
  en('https://www.cnbc.com/id/100727362/device/rss/rss.html', 'CNBC'),
  en('https://www.cnbc.com/id/10000664/device/rss/rss.html', 'CNBC'),
  en('https://www.cnbc.com/id/20910258/device/rss/rss.html', 'CNBC'),
  en('https://www.cnbc.com/id/15839069/device/rss/rss.html', 'CNBC'),
  en('https://feeds.content.dowjones.io/public/rss/RSSMarketsMain', 'WSJ'),
  en('https://feeds.content.dowjones.io/public/rss/WSJcomUSBusiness', 'WSJ'),
  en('https://feeds.content.dowjones.io/public/rss/socialeconomyfeed', 'WSJ'),
  en('https://feeds.content.dowjones.io/public/rss/RSSOpinion', 'WSJ', 'analysis'),
  en('https://www.bloomberg.com/feeds/markets/news.rss', 'Bloomberg'),
  en('https://feeds.bloomberg.com/economics/news.rss', 'Bloomberg'),
  en('https://www.ft.com/markets?format=rss', 'Financial Times'),
  en('https://www.ft.com/companies?format=rss', 'Financial Times'),
  en('https://www.ft.com/global-economy?format=rss', 'Financial Times'),
  en('https://www.ft.com/opinion?format=rss', 'Financial Times', 'analysis'),
  en('https://rss.nytimes.com/services/xml/rss/nyt/Business.xml', 'New York Times'),
  en('https://rss.nytimes.com/services/xml/rss/nyt/Economy.xml', 'New York Times'),
  en('https://rss.nytimes.com/services/xml/rss/nyt/Dealbook.xml', 'New York Times'),
  en('https://www.economist.com/finance-and-economics/rss.xml', 'The Economist', 'analysis'),
  en('https://www.economist.com/business/rss.xml', 'The Economist', 'analysis'),
  en('https://feeds.bbci.co.uk/news/business/rss.xml', 'BBC'),
  en('https://www.theguardian.com/uk/business/rss', 'The Guardian'),
  en('https://www.theguardian.com/business/economics/rss', 'The Guardian'),
  en('https://fortune.com/feed/', 'Fortune'),
  en('https://www.forbes.com/business/feed/', 'Forbes'),
  en('https://markets.businessinsider.com/rss/news', 'Business Insider'),
  en('https://feeds.businessinsider.com/custom/all', 'Business Insider'),
  en('https://www.nasdaq.com/feed/rssoutbound?category=Markets', 'Nasdaq', 'news', 'markets', { ua: 'browser' }),
  en('https://www.nasdaq.com/feed/rssoutbound?category=Earnings', 'Nasdaq', 'news', 'markets', { ua: 'browser' }),
  en('https://seekingalpha.com/market_currents.xml', 'Seeking Alpha'),
  en('https://seekingalpha.com/feed.xml', 'Seeking Alpha', 'analysis'),
  en('https://oilprice.com/rss/main', 'OilPrice'),
  en('https://www.scmp.com/rss/92/feed', 'SCMP'),
  en('https://www.straitstimes.com/news/business/rss.xml', 'The Straits Times'),
  en('https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6936', 'CNA'),
  en('https://www.aljazeera.com/xml/rss/all.xml', 'Al Jazeera', 'news', 'geopolitics'),
  // ---- crypto
  en('https://www.coindesk.com/arc/outboundfeeds/rss/', 'CoinDesk', 'news', 'crypto'),
  en('https://cointelegraph.com/rss', 'Cointelegraph', 'news', 'crypto'),
  en('https://www.theblock.co/rss.xml', 'The Block', 'news', 'crypto'),
  en('https://decrypt.co/feed', 'Decrypt', 'news', 'crypto'),
  en('https://bitcoinmagazine.com/feed', 'Bitcoin Magazine', 'news', 'crypto'),
  en('https://thedefiant.io/feed', 'The Defiant', 'news', 'crypto'),
  en('https://www.dlnews.com/arc/outboundfeeds/rss/', 'DL News', 'news', 'crypto'),
  // ---- central banks, regulators, statistics (speeches / notes / blogs = analysis)
  en('https://www.federalreserve.gov/feeds/press_all.xml', 'Federal Reserve'),
  en('https://www.federalreserve.gov/feeds/press_monetary.xml', 'Federal Reserve'),                        // slow
  en('https://www.federalreserve.gov/feeds/speeches.xml', 'Federal Reserve', 'analysis'),                // slow
  en('https://www.federalreserve.gov/feeds/testimony.xml', 'Federal Reserve', 'analysis'),               // slow
  en('https://www.federalreserve.gov/feeds/feds_notes.xml', 'Federal Reserve', 'analysis'),              // slow
  en('https://www.sec.gov/news/pressreleases.rss', 'SEC'),
  en('https://www.cftc.gov/RSS/RSSGP/rssgp.xml', 'CFTC'),
  en('https://apps.bea.gov/rss/rss.xml', 'BEA'),
  en('https://www.ecb.europa.eu/rss/press.html', 'ECB'),
  en('https://www.ecb.europa.eu/rss/blog.html', 'ECB', 'analysis'),
  en('https://www.bankofengland.co.uk/rss/news', 'Bank of England'),
  en('https://www.bankofengland.co.uk/rss/speeches', 'Bank of England', 'analysis'),
  en('https://www.boj.or.jp/en/rss/whatsnew.xml', 'Bank of Japan'),
  en('https://www.bankofcanada.ca/content_type/press-releases/feed/', 'Bank of Canada'),
  en('https://www.bis.org/doclist/all_pressrels.rss', 'BIS'),                                            // slow
  en('https://www.bis.org/doclist/cbspeeches.rss', 'BIS', 'analysis'),                                   // slow
  en('https://www.project-syndicate.org/rss', 'Project Syndicate', 'analysis'),
  en('https://cepr.org/rss/vox-content', 'VoxEU', 'analysis'),
  // ---- community (Reddit is blocked from the VPS; Hacker News is the one reachable community feed)
  en('https://news.ycombinator.com/rss', 'Hacker News', 'community', 'tech'),
  // ---- video (YouTube channel RSS)
  yt('UCIALMKvObZNtJ6AmdCLP7Lg', 'Bloomberg Television'),
  yt('UCUMZ7gohGI9HcU9VNsr2FJQ', 'Bloomberg Originals'),
  yt('UCrp_UI8XtuYfpiqluWLD7Lw', 'CNBC Television'),
  yt('UCvJJ_dzjViJCoLf5uKUTwoA', 'CNBC'),
  yt('UCo7a6riBFJ3tkeHjvkXPn1g', 'CNBC International'),
  yt('UCEAZeUIeJs0IjQiqTCdVSIg', 'Yahoo Finance'),
  yt('UCK7tptUDHh-RYDsdxO1-5QQ', 'The Wall Street Journal'),
  yt('UCoUxsWakJucWg46KW5RsvPw', 'Financial Times'),
  yt('UChqUTb7kYRX8-EiaN3XFrSQ', 'Reuters'),
  yt('UC0p5jTq6Xx_DosDFxVXnWaQ', 'The Economist'),
  yt('UCCXoCcu9Rp7NPbTzIvogpZg', 'Fox Business'),
  yt('UC9ijza42jVR3T6b8bColgvg', 'Kitco News'),
  yt('UCqK_GSMbpiV8spgD3ZGloSw', 'Coin Bureau', 'crypto'),
  yt('UCAl9Ld79qaZxp9JzEOwd3aA', 'Bankless', 'crypto'),
  yt('UCASM0cgfkJxQ1ICmRilfHLw', 'Patrick Boyle'),
  yt('UCabsTV34JwALXKGMqHpvUiA', 'VTV24', 'vn-society', { lang: 'vi' }),
];
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
export const HOT = { minSources: 2, windowSec: 6 * 3600 };
// ≤ 60 newest per source + tier, ≥ 6 kept per source + tier, ≤ 1200 in the file (see mergeItems); 10 feeds at a time
export const LIMITS = { days: 7, futureSec: 3600, perSource: 60, floor: 6, total: 1200, concurrency: 10 };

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
 * Window (7 d back, ≤ 1 h ahead), dedupe by URL without query/hash, ≤ perSource per source + tier (an outlet's YouTube
 * channel keeps its own quota), ≤ total, newest first. Every source + tier keeps its newest `floor` items whatever their
 * age (a central bank's two releases this week survive); the remaining slots go to the newest items overall, so the
 * file is one coherent recent time window across outlets (what the page's ≥ 2-sources-in-6-h "hot" clustering needs).
 */
export function mergeItems(items, nowSec, lim = LIMITS) {
  const lo = nowSec - lim.days * 86400, hi = nowSec + lim.futureSec, seen = new Set(), by = new Map();
  for (const it of [...items].sort((a, b) => b.ts - a.ts)) {
    if (it.ts < lo || it.ts > hi) continue;
    const k = urlKey(it.url); if (seen.has(k)) continue;
    seen.add(k);
    const g = `${it.source}|${it.tier}`;
    if (!by.has(g)) by.set(g, []);
    if (by.get(g).length < lim.perSource) by.get(g).push(it);
  }
  const floor = Math.min(lim.floor ?? 6, lim.perSource), lists = [...by.values()];
  const kept = lists.flatMap((l) => l.slice(0, floor)).sort((a, b) => b.ts - a.ts).slice(0, lim.total);
  const rest = lists.flatMap((l) => l.slice(floor)).sort((a, b) => b.ts - a.ts).slice(0, lim.total - kept.length);
  return kept.concat(rest).sort((a, b) => b.ts - a.ts);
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
      const xml = await ctx.get(f.url, { as: 'text', timeoutMs: 15_000, retries: 1, ua: f.ua === 'browser' ? BROWSER_UA : ua, headers: { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5' } });
      const rows = parseFeed(xml, { tz: f.tz || (f.lang === 'vi' ? '+07:00' : 'Z'), base: f.url }).map((r) => toItem(r, f, c)).filter(Boolean);
      if (!rows.length) throw new Error('no items (not RSS/Atom?)');
      return rows;
    } catch (e) { failed.push({ source: f.source, url: f.url, error: String(e.message || e).slice(0, 120) }); return []; }
  });
  return { items: mergeItems(parts.flat(), nowSec), failed, ok: parts.filter((p) => p.length).length };
}

// ============================ Nasdaq earnings calendar ============================

export const NASDAQ = 'https://api.nasdaq.com/api/calendar/earnings?date=';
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
