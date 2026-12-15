// Shared helpers for T3 promo/event pages. Not a page module (default export returns no pages).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applySeo } from '../../lib/seo.mjs';
import { BRAND, brandHtml, brandText } from '../../config/brand.mjs';
import { readDict, hrefFor } from '../../lib/i18n.mjs';
import { LANGS } from '../../config/langs.mjs';
export { BRAND, brandHtml, brandText };

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const loadData = (name) => JSON.parse(readFileSync(join(ROOT, 'src/data/promos', name), 'utf8'));

// ---- languages (docs/i18n-inventory.md section 1, "promos") ----
// vi and en read their own half of the data files, exactly as before. Any other language is built only when
// src/data/<code>/promos-ui.json exists (ctx.langsFor, src/lib/lang-pages.mjs): the ENGLISH half of every file, with each text leaf
// replaced by that language's entry. Keys are "<file>:<path.to.leaf>" (scripts/i18n-export-promos.mjs writes the English catalogue
// src/data/en/promos-ui.json); a missing key keeps the English text. Links (href leaves) are re-pointed to /<code>.
export const DICT_FILE = 'promos-ui.json';
export const isNewLang = (lang) => lang !== 'vi' && lang !== 'en';
/** [vi, en, ...languages with src/data/<code>/promos-ui.json] (no ctx.langsFor: vi, en). */
export const promoLangs = (ctx) => (ctx && ctx.langsFor ? ctx.langsFor(DICT_FILE) : ['vi', 'en']);
/** same for the xm-lucky-draw page, which also needs its own HTML fragment src/data/<code>/promos-lucky-draw.html */
export const luckyLangs = (ctx) => { const both = ctx && ctx.langsFor ? ctx.langsFor('promos-lucky-draw.html') : ['vi', 'en']; return promoLangs(ctx).filter((l) => both.includes(l)); };
/** { vi: '/vi/x', en: '/en/x', ko: '/ko/x' } for hreflang */
export const altsFor = (langs, tail) => Object.fromEntries(langs.map((l) => [l, `/${l}${tail}`]));
/** Build one language's page; a failure in a translated language drops only that page (vi / en still throw). */
export function tryLang(lang, what, fn) {
  try { return fn(); } catch (e) {
    if (LANGS[lang]?.full) throw e;
    console.warn(`! ${what} [${lang}] skipped (stub): ${e.message}`);
    return undefined;
  }
}

const LINK_LEAF = /^(href|appHref|brokerHref)$/; // link leaves keep their English target but point to /<code>
const dictOf = (lang) => readDict(lang, DICT_FILE);
/** deep copy of the English tree `node` (dictionary path = file + segs) with the language's text; the node itself for vi / en. */
export function overlay(lang, node, file, segs = []) {
  if (!isNewLang(lang)) return node;
  const d = dictOf(lang);
  const rec = (n, p) => {
    if (typeof n === 'string') { const v = d[`${file}:${p.join('.')}`]; return typeof v === 'string' && v.trim() ? v : LINK_LEAF.test(p[p.length - 1]) ? hrefFor(lang, n) : n; }
    if (Array.isArray(n)) return n.map((x, i) => rec(x, [...p, String(i)]));
    if (n && typeof n === 'object') return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, rec(v, [...p, k])]));
    return n;
  };
  return rec(node, segs);
}
/** table = { vi, en, ... }: vi / en return their own branch, any other language the overlaid English one. */
export const branch = (lang, table, file, segs = []) => (isNewLang(lang) ? overlay(lang, table.en, file, segs) : table[lang]);
/** meta.json entry of a page (title, description, og). Other languages: the English entry with title / description translated ("meta:/path.title"). */
let metaAll;
export function metaOf(lang, url) {
  const meta = metaAll || (metaAll = loadData('meta.json'));
  if (!isNewLang(lang)) return meta[url] || {};
  const tail = url.replace(/^\/[a-z]{2,3}(?=\/|$)/, '');
  const en = meta[`/en${tail}`];
  return en ? overlay(lang, en, 'meta', [tail]) : {};
}

// Strings that live in the page modules (not in the data files). Same keys in src/data/<code>/promos-ui.json.
export const UI = {
  en: {
    'bonus:ui.kick.0': 'Events & offers', 'bonus:ui.kick.1': 'Live now', 'bonus:ui.kick.2': 'Stack them', 'bonus:ui.kick.3': 'Archive',
    'xm-lucky-draw:ui.before': 'Starts in', 'xm-lucky-draw:ui.running': 'Time remaining', 'xm-lucky-draw:ui.ended': 'Promotion has ended', 'xm-lucky-draw:ui.video': 'Video guide',
    'lamboea:ui.dlPartner': 'Get the free Bot EA (partners)',
  },
  vi: {
    'bonus:ui.kick.0': 'Sự kiện & ưu đãi', 'bonus:ui.kick.1': 'Đang diễn ra', 'bonus:ui.kick.2': 'Cộng dồn', 'bonus:ui.kick.3': 'Lưu trữ',
    'xm-lucky-draw:ui.before': 'Sự kiện bắt đầu sau', 'xm-lucky-draw:ui.running': 'Thời gian còn lại', 'xm-lucky-draw:ui.ended': 'Chương trình đã kết thúc', 'xm-lucky-draw:ui.video': 'Video hướng dẫn',
    'lamboea:ui.dlPartner': 'Nhận Bot EA miễn phí cho đối tác',
  },
};
export const ui = (lang, key) => {
  if (!isNewLang(lang)) return UI[lang][key];
  const v = dictOf(lang)[key];
  return typeof v === 'string' && v.trim() ? v : UI.en[key];
};

export const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const attr = esc;

const svg = (body, { size = 18, sw = 2.2, cls = '', vb = '0 0 24 24' } = {}) =>
  `<svg viewBox="${vb}" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${cls ? ` class="${cls}"` : ''}>${body}</svg>`;

export const icon = {
  arrow: (o = {}) => svg('<path d="M5 12h14M13 6l6 6-6 6"/>', { sw: 2.2, cls: 'pr-ic-1em', ...o }),
  chevR: (o = {}) => svg('<path d="M9 6l6 6-6 6"/>', { sw: 2.4, ...o }),
  chevD: (o = {}) => svg('<path d="M6 9l6 6 6-6"/>', { sw: 2.2, ...o }),
  warn: (o = {}) => svg('<path d="M12 9v4M12 17h.01M10.3 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.7 3.86a2 2 0 0 0-3.4 0z"/>', { sw: 2.2, ...o }),
  cal: (o = {}) => svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>', { size: 14, sw: 2, ...o }),
  shield: (o = {}) => svg('<path d="M12 3 5 6v5.5c0 4.4 2.9 7.9 7 9.5 4.1-1.6 7-5.1 7-9.5V6l-7-3Z"/><path d="m9 12 2.2 2.2L15.5 10"/>', { sw: 1.8, ...o }),
  checkCircle: (o = {}) => svg('<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>', { sw: 2, ...o }),
  info: (o = {}) => svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/>', { sw: 2, size: 16, ...o }),
  copy: (o = {}) => svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>', { size: 14, sw: 1.8, ...o }),
  tick: (o = {}) => svg('<path d="M20 6L9 17l-5-5"/>', { size: 14, sw: 2.4, ...o }),
  close: (o = {}) => svg('<path d="M6 6l12 12M18 6 6 18"/>', { size: 14, sw: 2.2, ...o }),
  plus: (o = {}) => svg('<path d="M12 5v14M5 12h14"/>', { size: 14, sw: 2.4, ...o }),
  play: (o = {}) => svg('<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z" fill="currentColor" stroke="none"/>', { size: 18, sw: 1.8, ...o }),
};

export const youtubeIcon = (size = 18) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path fill="#FF0000" d="M23.5 6.2a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.51A3.02 3.02 0 0 0 .5 6.2 31.5 31.5 0 0 0 0 12a31.5 31.5 0 0 0 .5 5.8 3.02 3.02 0 0 0 2.12 2.14c1.88.51 9.38.51 9.38.51s7.5 0 9.38-.51a3.02 3.02 0 0 0 2.12-2.14A31.5 31.5 0 0 0 24 12a31.5 31.5 0 0 0-.5-5.8z"/><path fill="#fff" d="M9.6 15.5V8.5l6.2 3.5-6.2 3.5z"/></svg>`;

// Decorative top band used by every promo page (bc-page-band + bc-hero-band + bc-hero-dots on source)
export const heroBand = () => `<div class="pr-band" aria-hidden="true"><div class="pr-band__glow"></div><div class="pr-band__dots"></div></div>`;

// Muse 3D icon (docs/brand/muse/MAPPING.md) for feature-size slots (40 px and up). Decorative: the slot's heading carries the meaning.
export const ic3d = (name, size = 48, cls = '') => `<img class="pr-3d${cls ? ' ' + cls : ''}" src="/assets/img/icons3d/${name}-256.webp" width="${size}" height="${size}" alt="" loading="lazy" decoding="async">`;

// Breadcrumb. items: [{text, href?}]  style: 'chev' (bonus pages) | 'slash' (turbo/lamboea)
export function crumbs(items, style = 'chev', label = 'breadcrumb') {
  const sep = style === 'chev' ? icon.chevR() : '<span class="pr-crumbs__slash" aria-hidden="true">/</span>';
  return `<nav class="pr-crumbs pr-crumbs--${style}" aria-label="${attr(label)}">${items.map((it, i) => {
    const last = i === items.length - 1;
    const node = it.href && !last ? `<a href="${attr(it.href)}">${esc(it.text)}</a>` : `<span${last ? ' aria-current="page"' : ''} class="pr-crumbs__here">${esc(it.text)}</span>`;
    return (i ? sep : '') + node;
  }).join('')}</nav>`;
}

// External links open in a new tab. Partner/affiliate signups keep rel="sponsored nofollow" (docs/seo/SPEC.md §4); plain external
// links (Google Form, Telegram, YouTube) keep the source's rel="noopener noreferrer".
const NON_AFFILIATE = /^https:\/\/(forms\.gle|docs\.google\.com|t\.me|(www\.)?youtube\.com|youtu\.be)\//;
export const extAttrs = (href) => {
  if (!/^https?:/.test(href || '') || /^https:\/\/backcom\.io\//.test(href)) return '';
  return NON_AFFILIATE.test(href) ? ' target="_blank" rel="noopener noreferrer"' : ' target="_blank" rel="sponsored nofollow noopener"';
};

export const pageCss = ['/assets/css/pages/promos.css'];
export const pageJs = ['/assets/js/pages/promos.js'];

// ---- SEO (docs/seo/INTEGRATION.md §1): every promo page goes through applySeo with one JSON-LD @graph built by the helpers.
// No module hand-writes <script type=application/ld+json>; no Review/Rating anywhere (graph() rejects them).
/** Page crumbs [{text, href}] -> seo breadcrumbs [{name, url}] (the current page, which has no href, gets the page url). */
export const seoCrumbs = (list, url) => list.map((it) => ({ name: it.text, url: it.href || url }));

/** Render through the frozen layout, then apply the full SEO head (canonical, hreflang + x-default, OG/Twitter, md twin, @graph). */
export function finish(ctx, page, seo = {}) {
  const html = ctx.renderPage(page);
  const m = seo.meta || {};
  // BackComTrader re-skin: visible brand name from src/config/brand.mjs (head/JSON-LD strings get brandText, the page brandHtml).
  const bt = (v) => (typeof v === 'string' ? brandText(v) : v);
  const deep = (v) => (typeof v === 'string' ? brandText(v) : Array.isArray(v) ? v.map(deep) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /^(@id|url|@type|image|logo|sameAs|email)$/.test(k) ? x : deep(x)])) : v);
  if (seo.schema) seo = { ...seo, schema: deep(seo.schema) };
  const crumbs = seo.breadcrumbs ? { breadcrumbs: seo.breadcrumbs.map((b) => ({ ...b, name: bt(b.name) })) } : {};
  return {
    url: page.url,
    html: brandHtml(applySeo(html, {
      lang: page.lang, url: page.url, title: bt(page.title), description: bt(page.description), alternates: page.alternates,
      image: m.og, imageWidth: m.og ? 1200 : undefined, imageHeight: m.og ? 630 : undefined,
      replaceJsonLd: true, ...seo, ...crumbs, meta: undefined,
    })),
  };
}

const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
/** "01/12/2026" | "1 Dec 2026" -> "2026-12-01" (null for "Không giới hạn" / "No expiry"). */
export function parseDay(s = '') {
  let m = String(s).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = String(s).match(/(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})/);
  if (m && MON[m[2]]) return `${m[3]}-${String(MON[m[2]]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}
/** Program window "A → B" (VN time) -> { validFrom, validThrough } ISO strings. */
export function period(s = '') {
  const [a, b] = String(s).replace(/<[^>]+>/g, '').split('→');
  const from = parseDay(a), to = parseDay(b);
  return { validFrom: from ? `${from}T00:00:00+07:00` : undefined, validThrough: to ? `${to}T23:59:59+07:00` : undefined };
}
/** Broker name -> its local rebate page (only for brokers the site has a page for). */
const BROKER_SLUGS = { XM: 'xm', Vantage: 'vantage', Exness: 'exness' };
export const brokerSeller = (name, lang) => (BROKER_SLUGS[name] ? { name, url: `/${lang}/broker/${BROKER_SLUGS[name]}` } : undefined);

export default async () => [];
