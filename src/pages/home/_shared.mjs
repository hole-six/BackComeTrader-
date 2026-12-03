// Shared helpers for T1 (home + static pages). Not a page module: default export returns no pages.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { BRAND, brandHtml, brandText, SOCIAL, SOCIALS, socialFor } from '../../config/brand.mjs';
import { SUPPORTED, VENUES, isSupported, venueOf, isHiddenHref, isHiddenPath, kindSupported } from '../../config/brokers.mjs';
export { BRAND, brandHtml, brandText, SOCIAL, SOCIALS, SUPPORTED, VENUES, isSupported, venueOf, isHiddenHref, isHiddenPath, kindSupported };

export default async () => [];

export const esc = (s = '') => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Map a backcom.io asset URL (absolute or root-relative) to its local copy under /assets/img/home/.
// Mirrors devtools/T1-assets.cjs#localFor. Foreign hosts are returned unchanged.
// BackComTrader re-skin (docs/DECISIONS.md, binding): feature-size 3D slots use the Muse gold set in /assets/img/icons3d
// (docs/brand/muse/MAPPING.md) instead of the lime renders. Keys are source paths after the host is stripped.
export const MUSE = {
  '/brand/eco-rebates.webp': 'bc-eco-rebates-256', '/brand/eco-tools.webp': 'bc-eco-tools-256', '/brand/eco-ea.webp': 'bc-eco-ea-256',
  '/brand/eco-copy.webp': 'bc-eco-copy-256', '/brand/eco-club.webp': 'bc-eco-club-256', '/brand/eco-academy.webp': 'bc-eco-academy-256',
  '/brand/users-3d.webp': 'bc-spot-users-256', '/brand/handshake-3d.webp': 'bc-spot-handshake-256', '/brand/trophy-3d.webp': 'bc-spot-trophy-256',
  '/brand/app-mockup-v2.webp': 'bc-hero-app', '/brand/app-phone.webp': 'bc-hero-app',
};
const KIT = {
  'logo-lime': 'wordmark-light', 'logo-white': 'wordmark-white', 'logo-black': 'wordmark-ink', 'lockup-lime': 'lockup-gold', 'lockup-white': 'lockup-white',
  'badge-dark': 'badge-dark', 'badge-lime': 'badge-gold', 'icon-tile-dark': 'icon-tile-dark', 'icon-tile-lime': 'icon-tile-gold',
  'icon-lime': 'icon-gold', 'icon-white': 'icon-white', 'icon-black': 'icon-ink', 'brand-assets': 'brand-assets',
};
export function img(u) {
  if (!u) return '';
  let p = String(u).replace(/^https?:\/\/(www\.)?backcom\.io/, '');
  const muse = MUSE[p.split('?')[0]];
  if (muse) return `/assets/img/icons3d/${muse}.webp`;
  // old lime brand kit -> BackComTrader kit (devtools/reskin-pages-a-kit.mjs); mascots keep their names (recoloured rasters)
  p = p.replace(/^\/brand\/kit\/backcomio-(logo-lime|logo-white|logo-black|lockup-lime|lockup-white|badge-dark|badge-lime|icon-tile-dark|icon-tile-lime|icon-lime|icon-white|icon-black|brand-assets)\.(svg|png|zip)$/, (m, k, ext) => `/brand/kit/backcomtrader-${KIT[k]}.${ext}`);
  if (/^https?:/.test(p) || p.startsWith('/assets/') || p.startsWith('data:')) return p;
  p = p.split('?')[0].split('#')[0];
  p = p.replace(/^\/wp-content\/uploads\//, '/wp/').replace(/^\/_next\/static\/media\//, '/next/');
  return '/assets/img/home' + p;
}
// Rewrite every backcom.io asset URL inside an HTML string to local copies, and absolute backcom.io page links to root-relative.
export function localizeHtml(html = '') {
  return String(html)
    .replace(/(src|srcset|href|poster)="(https?:\/\/(?:www\.)?backcom\.io)?(\/(?:brand|brokers|wp-content\/uploads|media)\/[^"]+)"/g, (m, a, _h, p) => `${a}="${img(p)}"`)
    .replace(/url\((https?:\/\/(?:www\.)?backcom\.io)?(\/(?:brand|brokers|wp-content\/uploads|media)\/[^)]+)\)/g, (m, _h, p) => `url(${img(p)})`)
    .replace(/href="https?:\/\/(?:www\.)?backcom\.io(\/(?:vi|en)(?:\/[^"]*)?)"/g, 'href="$1"');
}

export function data(ctx, lang, name) {
  const f = join(ctx.root, 'src/data', lang, 'static', `${name}.json`);
  return existsSync(f) ? withCounts(JSON.parse(readFileSync(f, 'utf8')), ctx) : null;
}

// ---- partner count, computed from src/data/brokers.json (docs/DECISIONS.md: 19 = 10 forex brokers + 9 crypto exchanges).
// The source copy mixes 10+ / 15+ / 19+; every partner-count phrase is rewritten from data at build time. Phrases that are
// explicitly about forex brokers ("10+ Sàn Forex") get the forex count, every other partner phrase gets the total.
// Supported brokers (docs/DECISIONS.md "Supported brokers", 2026-12-02): only the venues in src/config/brokers.mjs SUPPORTED
// are counted and listed, and the count is exact ("3 sàn đối tác", not "3+").
let COUNTS = null;
export function partnerCounts(ctx) {
  if (COUNTS) return COUNTS;
  const b = JSON.parse(readFileSync(join(ctx.root, 'src/data/brokers.json'), 'utf8')).brokers || {};
  const list = Object.values(b).filter((x) => isSupported(x.slug));
  const forex = list.filter((x) => x.kind === 'forex').length;
  const crypto = list.filter((x) => x.kind === 'crypto').length;
  COUNTS = { forex, crypto, total: forex + crypto, list };
  return COUNTS;
}
// [{ name, url, kind }] in data order: forex -> /{lang}/broker/<slug>, crypto -> /en/exchange/<slug> (no VI exchange pages)
export function brokersFromData(ctx, lang) {
  return partnerCounts(ctx).list.map((x) => {
    const i = x.i18n[lang] || x.i18n.en || Object.values(x.i18n)[0];
    const hub = x.kind === 'crypto' ? 'exchange' : 'broker';
    const l = x.i18n[lang] ? lang : 'en';
    return { name: i.name, url: `/${l}/${hub}/${x.slug}`, kind: x.kind };
  });
}
const COUNT_RE = /\b(?:10|15|19)\+(?=(\s+(?:Sàn Forex|sàn forex|Forex Brokers|forex brokers)(?:\s+(?:and|&|và))?)|\s+(?:sàn|Sàn|partner|partners|Partners|brokers|Brokers|Exchanges|exchanges|top|đối tác))/g;
export function countText(str, ctx) {
  if (typeof str !== 'string' || !/(?:10|15|19)\+/.test(str)) return str;
  const { forex, total } = partnerCounts(ctx);
  // "10+ Sàn Forex" (forex only) -> forex count; "... forex brokers and crypto exchanges" and every other phrase -> total
  return str.replace(COUNT_RE, (m, fx) => `${fx && !/\s(?:and|&|và)$/.test(fx) ? forex : total}`);
}
export function withCounts(v, ctx) {
  if (typeof v === 'string') return supportedText(countText(v, ctx));
  if (Array.isArray(v)) return v.map((x) => withCounts(x, ctx));
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = withCounts(x, ctx); return o; }
  return v;
}
// ---- Supported brokers in captured copy (docs/DECISIONS.md "Supported brokers", 2026-12-02; switch src/config/brokers.mjs).
// Runs over every string read from src/data/{lang}/static (data() -> withCounts), so it is reversible with SUPPORTED:
//  - <option> of a hidden venue (signup selects) and the <optgroup> it leaves empty are dropped;
//  - an innermost <li> that only names / shows the logo of a hidden venue, or links to a hidden page / partner link, is dropped;
//  - a <figure> whose image is about hidden venues only (the crypto VIP bonus table) is dropped;
//  - lists of venue names in copy keep only the supported ones ("Exness, XM, Vantage và HFM" -> "Exness, XM và Vantage");
//  - while no exchange is supported, phrases that offer crypto rebates become forex-only.
const VENUE_WORDS = ['Exness', 'XM', 'Vantage', 'HFM', 'HF Markets', 'HotForex', 'EC Markets', 'ECMarkets', 'IC Markets', 'VT Markets', 'VTMarkets',
  'Ultima Markets', 'Ultima', 'Tickmill', 'TMGM', 'OKX', 'Bybit', 'BingX', 'Binance', 'Bitget', 'MEXC', 'Gate.io', 'KuCoin', 'Kucoin', 'Bitunix'];
const NAME = `(?:${[...VENUE_WORDS].sort((a, b) => b.length - a.length).map((w) => w.replace(/\./g, '\\.')).join('|')})(?: \\((?:HotForex|HF Markets)\\))?`;
const SEP = '(?:, (?:and |và )?| và | and | & )';
const TAIL = '(?:…|\\.\\.\\.|,? (?:và (?:nhiều|các) (?:sàn|đối tác)[^.:<;)—]*|and (?:other|many)[^.:<;)—]*))?';
const LIST_RE = new RegExp(`(?<![\\w/.-])${NAME}(?:${SEP}${NAME})+${TAIL}(?![\\w-])`, 'g');
const venueName = (s) => venueOf(String(s).replace(/\s*\(.*\)\s*$/, '').trim());
export const hiddenVenue = (s) => { const v = venueName(s); return !!v && !isSupported(v); };
export const supportedNames = () => SUPPORTED.map((s) => VENUES[s].name);
export const joinNames = (names, lang) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')}${lang === 'en' ? ' and ' : ' và '}${names[names.length - 1]}`);
const txtOf = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const VI_CHARS = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
function cleanLists(str) {
  return str.replace(LIST_RE, (m, off, all) => {
    const names = m.match(new RegExp(NAME, 'g')) || [];
    if (!names.some(hiddenVenue)) return m;
    const keep = [...new Set(names.filter((n) => !hiddenVenue(n)).map((n) => VENUES[venueName(n)].name))];
    if (!keep.length) return m; // nothing left to list: the figure / li / FAQ rules handle those
    const lang = / và /.test(m) || VI_CHARS.test(all.slice(Math.max(0, off - 80), off)) ? 'vi' : 'en';
    return joinNames(keep, lang) + (/(?:…|\.\.\.)$/.test(m) ? ',' : '');
  });
}
const CRYPTO_PHRASES = [
  [/partner brokers and exchanges/g, 'partner brokers'], [/(forex|Forex) brokers (?:and|&amp;|&) crypto exchanges/g, '$1 brokers'],
  [/top Crypto &(?:amp;)? Forex brokers/g, 'top Forex brokers'], [/every exchange you use/g, 'every broker you use'],
  [/Forex &(?:amp;)? Crypto Rebates/g, 'Forex Rebates'], [/\((?:crypto or forex|crypto \/ forex)\)/g, '(forex)'],
  [/rebate bot for crypto exchanges, /g, 'rebate bot, '], [/\b(\d+) Exchanges\b/g, '$1 Brokers'], [/\bSupported Exchanges\b/g, 'Supported Brokers'], [/\bAll Exchanges\b/g, 'All Brokers'],
];
export function supportedText(str) {
  if (typeof str !== 'string' || !str) return str;
  let s = str;
  if (/<option\b/.test(s)) {
    s = s.replace(/<option\b[^>]*\bvalue="([^"]*)"[^>]*>[\s\S]*?<\/option>/g, (m, v) => (hiddenVenue(v) ? '' : m))
      .replace(/<optgroup\b[^>]*>\s*<\/optgroup>/g, '');
  }
  if (/<figure\b/.test(s)) {
    s = s.replace(/<figure\b[^>]*>(?:(?!<\/figure>)[\s\S])*?<img\b[^>]*\balt="([^"]*)"[^>]*>(?:(?!<\/figure>)[\s\S])*?<\/figure>/g, (m, alt) => {
      const names = alt.match(new RegExp(NAME, 'g')) || [];
      return names.length && names.every(hiddenVenue) ? '' : m;
    });
  }
  s = cleanLists(s);
  if (/<li\b/.test(s)) {
    s = s.replace(/<li\b[^>]*>((?:(?!<li\b|<\/li>)[\s\S])*)<\/li>/g, (m, inner) => {
      const t = txtOf(inner);
      if (t && hiddenVenue(t)) return '';                                                        // <li>HFM (HotForex)</li>
      const alt = /^\s*<img\b[^>]*\balt="([^"]*)"[^>]*>\s*$/.exec(inner);
      if (alt && hiddenVenue(alt[1])) return '';                                                 // logo strip
      for (const a of inner.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)) if (isHiddenHref(a[1])) return ''; // card to a hidden page / partner link
      return m;
    });
  }
  if (!kindSupported('crypto')) for (const [a, b] of CRYPTO_PHRASES) s = s.replace(a, b);
  return s.replace(OLD_TG_HANDLES, '@backcomtradervn'); // retired Telegram handles shown as text (docs/DECISIONS.md "Telegram")
}

// ---- Socials (docs/DECISIONS.md "Socials", 2026-12-02; src/config/brand.mjs SOCIALS). For the captured static pages:
// old backcom.io x / instagram cards and icons are dropped (no new account: the slot is hidden), old facebook /
// youtube / tiktok cards point to our accounts (creators' TikTok channels are hidden) and show our handle, cards that now point to the same account are deduplicated, and
// the retired Telegram handles shown as text read @backcomtrader16666 (the channel every Telegram link already opens).
const OLD_TG_HANDLES = /@(?:TM_Backcom|BackcomTradingClub|BackcomGlobal)\b/g;
export function socialsStatic(html) {
  const firstHref = (h) => (/<a\b[^>]*\bhref="([^"]*)"/.exec(h) || [])[1];
  const s = String(html).replace(/<ul\b[^>]*>((?:(?!<ul\b|<\/ul>)[\s\S])*)<\/ul>/g, (ul, inner) => {
    const seen = new Set();
    const out = inner.replace(/<li\b[^>]*>((?:(?!<li\b|<\/li>)[\s\S])*)<\/li>/g, (li, body) => {
      const href = firstHref(body);
      if (!href) return li;
      // TikTok: only our account (SOCIAL.tiktok, or backcom.io's old handle rewritten to it); creators' channels are hidden
      if (/^https?:\/\/(?:www\.)?tiktok\.com\//i.test(href) && href !== SOCIAL.tiktok && !socialFor(href)) return '';
      const to = socialFor(href);
      if (to === null) return '';
      let res = li;
      if (to) {
        res = li.split(`href="${href}"`).join(`href="${to}"`)
          .replace(/>@backcom\.io</g, to === SOCIAL.tiktok ? '>@backcomtrader.vn<' : to.includes("t.me/") ? '>@backcomtrader16666<' : '>@backcomtradervn<')
          .replace(/>@backcom(?:io|vn|global|vietnam)</g, to.includes("t.me/") ? '>@backcomtrader16666<' : '>@backcomtradervn<')
          .replace(/>(YouTube|TikTok) Backcom\.io</g, '>$1 BackComTrader<').replace(/>backcom\.io</g, '>BackComTrader<');
      }
      const key = firstHref(res);
      if (key !== SOCIAL.telegram && SOCIALS.some((so) => so.href === key)) { if (seen.has(key)) return ''; seen.add(key); }
      return res;
    });
    return ul.replace(inner, () => out);
  });
  return s.replace(OLD_TG_HANDLES, '@backcomtradervn');
}

export function meta(ctx, lang, key) {
  const m = data(ctx, lang, 'meta') || {};
  return m[key] || { title: BRAND.name, description: '' };
}

// VI <-> EN alternates, taken from each source page's hreflang links.
export const PAGES = {
  home: { vi: '/vi', en: '/en' },
  about: { vi: '/vi/about-us', en: '/en/about-us' },
  brand: { vi: '/vi/brand-assets', en: '/en/brand-assets' },
  cookie: { vi: '/vi/chinh-sach-cookie', en: '/en/cookie-policy' },
  referral: { vi: '/vi/chuong-trinh-gioi-thieu', en: '/en/refer-a-friend' },
  community: { vi: '/vi/cong-dong', en: '/en/community' },
  contact: { vi: '/vi/contact-us', en: '/en/contact-us' },
  copy: { vi: '/vi/copy-trading', en: '/en/copy-trading' },
  signup: { vi: '/vi/dang-ky-hoan-phi', en: '/en/rebate-signup' },
  signupOk: { vi: '/vi/dang-ky-hoan-phi-giao-dich-thanh-cong', en: '/en/rebate-signup-success' },
  forex: { vi: '/vi/forex' },
  mediakit: { vi: '/vi/media-kit', en: '/en/media-kit' },
  partner: { vi: '/vi/partner', en: '/en/partner' },
  privacy: { vi: '/vi/privacy-policy', en: '/en/privacy-policy' },
  risk: { vi: '/vi/risk-disclaimer', en: '/en/risk-disclaimer' },
  terms: { vi: '/vi/term-of-service', en: '/en/term-of-service' },
  vip: { vi: '/vi/vip', en: '/en/vip' },
  cryptocodes: { en: '/en/ma-gioi-thieu-backcom-crypto' },
};

// Inline icons (stroke = currentColor), same paths as the source.
const svg = (d, { size = 16, sw = 2, cls = '' } = {}) => `<svg aria-hidden="true" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${cls ? ` class="${cls}"` : ''}>${[].concat(d).map((p) => `<path d="${p}"/>`).join('')}</svg>`;
export const ico = {
  arrow: (o = {}) => svg('M5 12h14M13 6l6 6-6 6', { size: 16, sw: 2.2, ...o }),
  check: (o = {}) => svg('M20 6 9 17l-5-5', { size: 12, sw: 3, ...o }),
  x: (o = {}) => svg('M6 6l12 12M18 6 6 18', { size: 12, sw: 3, ...o }),
  ext: (o = {}) => svg('M7 17 17 7M9 7h8v8', { size: 16, sw: 2, ...o }),
  chev: (o = {}) => svg('m6 9 6 6 6-6', { size: 16, sw: 2, ...o }),
  close: (o = {}) => svg('M6 6l12 12M18 6 6 18', { size: 14, sw: 2.2, ...o }),
  copy: (o = {}) => `<svg aria-hidden="true" viewBox="0 0 24 24" width="${o.size || 12}" height="${o.size || 12}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>`,
  youtube: (size = 20) => `<svg aria-hidden="true" viewBox="0 0 24 24" width="${size}" height="${size}"><path fill="#ff0033" d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8z"/><path fill="#fff" d="m9.8 15.1 5.8-3.1-5.8-3.1z"/></svg>`,
  svg,
};

// Shared bits used by several static pages ------------------------------------------------------

export function crumbs(items, label) {
  return `<nav class="st-crumbs" aria-label="${esc(label || 'Breadcrumb')}"><ol>${items.map((it, i) => i < items.length - 1
    ? `<li><a href="${esc(it.href)}">${esc(it.text)}</a></li>`
    : `<li aria-current="page">${esc(it.text)}</li>`).join('')}</ol></nav>`;
}

export function reviews(r, cls = '') {
  // r: { label, items:[{href, name, label, sr}] }
  if (!r) return '';
  return `<div class="st-reviews ${cls}">${r.label ? `<p class="st-reviews__label">${esc(r.label)}</p>` : ''}<ul>${r.items.map((it) => `<li><a href="${esc(it.href)}" target="_blank" rel="noopener noreferrer" class="st-review">
    <span class="st-review__body"><span class="st-review__brand">${/trustpilot/i.test(it.href)
      ? `<img src="/assets/img/home/brand/reviews/trustpilot-logo-white.svg" alt="Trustpilot" width="90" height="22" class="st-on-dark"><img src="/assets/img/home/brand/reviews/trustpilot-logo-black.svg" alt="Trustpilot" width="90" height="22" class="st-on-light">`
      : `<img src="/assets/img/home/brand/reviews/myfxbook-icon.webp" alt="" width="22" height="22" class="st-review__ic"><span>${esc(it.name || 'Myfxbook')}</span>`}</span>
    <span class="st-review__label">${esc(it.label)}</span></span>${ico.ext({ size: 14 })}<span class="sr-only">${esc(it.sr || '')}</span></a></li>`).join('')}</ul></div>`;
}

export const LOGOS = [
  ['exness.svg', 12], ['xm.svg', 12], ['vantage.png', 15], ['hfm.png', 19], ['ecmarkets.png', 18],
  ['icmarkets.png', 12], ['vtmarkets.png', 14], ['ultima.png', 15], ['tickmill.png', 11], ['tmgm.png', 11],
];

// Intrinsic size of a local image (webp/png/jpeg) so width/height attributes match the real asset.
export function dims(root, localUrl) {
  try {
    const b = readFileSync(join(root, localUrl.replace(/^\//, '')));
    if (b.toString('ascii', 0, 4) === 'RIFF') {
      const t = b.toString('ascii', 12, 16);
      if (t === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
      if (t === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
      if (t === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
    }
    if (b[0] === 0x89) return [b.readUInt32BE(16), b.readUInt32BE(20)];
    if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i < b.length) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; const len = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + len; }
    }
  } catch { /* ignore */ }
  return null;
}
export const wh = (root, localUrl, fallback = [400, 400]) => { const d = dims(root, localUrl) || fallback; return `width="${d[0]}" height="${d[1]}"`; };

// ---- SEO wiring (docs/seo/INTEGRATION.md §1 + T1 table) ------------------------------------------------------------
const CRUMB = {
  about: ['Về chúng tôi', 'About'], contact: ['Liên hệ', 'Contact'], signup: ['Đăng ký hoàn phí', 'Rebate signup'],
  signupOk: ['Đăng ký thành công', 'Signup complete'], vip: ['VIP', 'VIP'], partner: ['Đối tác', 'Partner'],
  referral: ['Giới thiệu bạn bè', 'Refer a friend'], privacy: ['Chính sách bảo mật', 'Privacy policy'],
  terms: ['Điều khoản dịch vụ', 'Terms of service'], risk: ['Thông báo rủi ro', 'Risk disclaimer'],
  cookie: ['Chính sách cookie', 'Cookie policy'], brand: ['Tài nguyên thương hiệu', 'Brand assets'],
  mediakit: ['Media kit', 'Media kit'], forex: ['Forex', 'Forex'], community: ['Cộng đồng', 'Community'],
  copy: ['Copy trading', 'Copy trading'], cryptocodes: ['Mã giới thiệu crypto', 'Crypto referral codes'],
  riskwarn: ['Cảnh báo rủi ro', 'Risk warning'],
};
const PAGE_TYPE = { about: 'AboutPage', contact: 'ContactPage' };
const NOINDEX = new Set(['signupOk', 'riskwarn']);
const txt = (h = '') => String(h).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#8217;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

// numbered steps shown on the page (first <ol> whose <li> carry a heading + paragraph) -> howTo steps
export function stepsFromHtml(html = '') {
  const ol = /<ol\b[^>]*>([\s\S]*?)<\/ol>/.exec(html); if (!ol) return [];
  return [...ol[1].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => {
    const h = /<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/.exec(m[1]); const p = /<p[^>]*>([\s\S]*?)<\/p>/.exec(m[1]);
    return h ? { name: txt(h[1]), text: txt(p ? p[1] : h[1]) } : null;
  }).filter(Boolean);
}
// links shown on the page that match `re` (href) -> itemList entries (unique by href)
export function linksFromHtml(html = '', re = /^https?:/) {
  const seen = new Set(); const out = [];
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
    const href = (/\shref="([^"]+)"/.exec(m[1]) || [])[1]; if (!href || !re.test(href) || seen.has(href)) continue;
    const name = (/\saria-label="([^"]+)"/.exec(m[1]) || [])[1] || txt(m[2]).slice(0, 90); if (!name) continue;
    seen.add(href); out.push({ name, url: href });
  }
  return out;
}

export const brandDeep = (v) => (typeof v === 'string' ? brandText(v) : Array.isArray(v) ? v.map(brandDeep) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /^(@id|url|@type|image|logo|sameAs|email)$/.test(k) ? x : brandDeep(x)])) : v);
export async function seoPage(ctx, html, { key, lang, url, m, alternates, schema = [], pageType }) {
  schema = brandDeep(schema);
  const seo = await import('../../lib/seo.mjs');
  const name = brandText((CRUMB[key] || [m.title, m.title])[lang === 'vi' ? 0 : 1]);
  const noindex = NOINDEX.has(key);
  // BackComTrader re-skin: visible brand name from src/config/brand.mjs (titles/JSON-LD get brandText, the page brandHtml).
  return brandHtml(seo.applySeo(html, {
    lang, url, title: brandText(m.title), description: brandText(m.description), alternates,
    image: m.og || undefined, imageWidth: m.og ? 1200 : undefined, imageHeight: m.og ? 630 : undefined,
    type: 'website', pageType: pageType || PAGE_TYPE[key] || 'WebPage', replaceJsonLd: true,
    breadcrumbs: [{ name, url }], schema,
    ...(noindex ? { robots: 'noindex, follow', markdownTwin: false } : {}),
  }));
}

// BackComTrader mark (logo concept A, Return Loop) inline: gold mark on dark, gold tile + ink glyph on light
// (docs/brand/BRAND.md §2: never the bare gold mark on a white surface). .lg-d/.lg-l are toggled by components.css.
const MARK_PATHS = (c) => `<g fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 10.5V54"/><path stroke-linecap="butt" d="M20.34 44.79A14 14 0 1 0 37.38 26.54"/></g><path fill="${c}" stroke="${c}" stroke-width="2" stroke-linejoin="round" d="M39.07 17.69L27.46 24.07L34.71 35.15Z"/>`;
export const brandMark = (size = 24, cls = '') => `<svg class="bc-logo-svg bc-mark${cls ? ' ' + cls : ''}" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" focusable="false"><g class="lg-d">${MARK_PATHS('#FFC72C')}</g><g class="lg-l"><rect x="2" y="2" width="60" height="60" rx="16" fill="#FFC72C"/><g transform="translate(9.6 9.6) scale(.7)">${MARK_PATHS('#121110')}</g></g></svg>`;
