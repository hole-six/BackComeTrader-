// T4-tools shared helpers (not a page: default export returns no routes).
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { applySeo, faqPage, howTo, softwareApplication } from '../../lib/seo.mjs';
import { readableLangFile, uiDict, readDict, hrefFor, normLang, ROOT as I18N_ROOT, STRUCT_RE } from '../../lib/i18n.mjs';
import { NEW_LANG_CODES, langUrl } from '../../lib/lang-pages.mjs';

export default async function () { return []; }

// ---- language layer of the tools pages --------------------------------------------------------------------------------
// The wording that used to sit in this folder as { vi, en } tables lives in src/data/<code>/ui-tools.json (flat "dotted.key": "text";
// English <- the language file, so a key a language does not translate shows English). tt(lang, 'gold') rebuilds the nested object a
// table had ("a.b.c" -> a.b.c, "x.0 x.1" -> array), tl(lang)('key', vars) reads one string. The long page bodies stay data files:
// src/data/tools/pages/<code>.<name>.json, messages.<code>.json, account.<code>.json, candlestick.<code>.json.
export const TOOLS_DICT = 'ui-tools.json';
const treeCache = new Map();
const toTree = (flat) => {
  const root = {};
  for (const [k, v] of Object.entries(flat)) {
    const parts = k.split('.'); let o = root;
    for (let i = 0; i < parts.length - 1; i++) o = (o[parts[i]] && typeof o[parts[i]] === 'object') ? o[parts[i]] : (o[parts[i]] = {});
    o[parts[parts.length - 1]] = v;
  }
  const arr = (n) => {
    if (!n || typeof n !== 'object') return n;
    for (const k of Object.keys(n)) n[k] = arr(n[k]);
    const ks = Object.keys(n);
    return ks.length && ks.every((k) => /^\d+$/.test(k)) ? ks.sort((a, b) => a - b).map((k) => n[k]) : n;
  };
  return arr(root);
};
/** The entries "<prefix>.*" of the tools dictionary as the nested object / array the old inline table had. Fresh copy on every call. */
export function tt(lang, prefix) {
  const c = normLang(lang), k = c + '|' + prefix;
  if (!treeCache.has(k)) {
    const d = uiDict(c, TOOLS_DICT), en = uiDict('en', TOOLS_DICT), p = prefix + '.', flat = {};
    for (const key of Object.keys(d)) {
      if (!key.startsWith(p)) continue;
      // links are structure: a translated language takes the English one and rewrites /en/x -> /<code>/x
      flat[key.slice(p.length)] = c !== 'en' && c !== 'vi' && STRUCT_RE.test(key) ? hrefFor(c, en[key] ?? d[key]) : d[key];
    }
    treeCache.set(k, toTree(flat));
  }
  return structuredClone(treeCache.get(k));
}
/** page-config block with the strings a browser script holds inline for vi / en: only translated languages carry it ({ x: {...} }), so vi / en pages stay byte-identical. */
export const jsx = (lang, prefix, extra = {}) => (lang === 'vi' || lang === 'en' ? {} : { x: { ...tt(lang, prefix), ...Object.fromEntries(Object.entries(extra).map(([k, p]) => [k, tt(lang, p)])) } });
/** t(key, vars) over the tools dictionary ({name} placeholders). A missing key gives ''. */
export const tl = (lang) => { const d = uiDict(lang, TOOLS_DICT); return (key, vars) => { const v = d[key]; return v === undefined ? '' : vars ? String(v).replace(/\{(\w+)\}/g, (m, n) => (vars[n] === undefined ? m : vars[n])) : v; }; };

// A language other than vi / en gets a tool page when its translated data exists: src/data/tools/pages/<code>.<name>.json
// (gold price: its own text lives in the dictionary, so a language file with "gold.title" is enough).
const PAGE_DATA = { hub: 'hub', candlestick: 'candlestick', feargreed: 'feargreed', econcal: 'econcal', sessions: 'sessions', account: 'account', lotsize: 'lotsize' };
export const toolHas = (code, key) => (key === 'gold' ? Object.hasOwn(readDict(code, TOOLS_DICT), 'gold.title') : !!PAGE_DATA[key] && existsSync(join(I18N_ROOT, 'src/data/tools/pages', `${code}.${PAGE_DATA[key]}.json`)));
/** Languages a tool page module builds: vi, en (always) + every translated language that has the page's data. */
export const toolLangs = (ctx, key) => (ctx.langs.includes('vi') && ctx.langs.includes('en') ? [...ctx.langs, ...NEW_LANG_CODES.filter((c) => toolHas(c, key))] : ctx.langs);

const NEWC = new Set(NEW_LANG_CODES);
// /en/x -> /<code>/x for every translated language inside a data file (whole-string links and href="..." in HTML strings)
const relink = (v, code) => {
  if (typeof v === 'string') return hrefFor(code, v).replace(/(href=")(\/(?:en|app)(?:[/?#][^"]*)?)(")/g, (m, a, h, z) => a + hrefFor(code, h) + z);
  if (Array.isArray(v)) return v.map((x) => relink(x, code));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, relink(x, code)]));
  return v;
};

export const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// per-language files (messages.<lang>.json, pages/<lang>.hub.json ...): a language without its own file reads the English one
export function readJSON(ctx, rel) {
  const data = JSON.parse(readFileSync(readableLangFile(join(ctx.root, rel)), 'utf8'));
  const code = (/(?<=[./\\])([a-z]{2})(?=\.)/.exec(rel) || [])[1];
  return code && NEWC.has(code) ? relink(data, code) : data;
}

// backcom.io titleCase(): uppercase the first letter of every word (vi-VN locale rules)
export function titleCase(s) {
  return s ? s.replace(/(?<![\p{L}\p{N}'’])(?<![\p{L}\p{N}]\.)(\p{L})/gu, (c) => c.toLocaleUpperCase('vi-VN')) : s;
}

// Route map (source slugs differ per language). A translated language uses /<code> + the English path (ROUTES.x.ko).
const routeView = (o) => new Proxy(o, { get: (t, k) => (k in t || typeof k !== 'string' || !NEWC.has(k) ? t[k] : langUrl(k, t.en)) });
const ROUTE_TABLE = {
  hub: { vi: '/vi/tools', en: '/en/tools' },
  candlestick: { vi: '/vi/tools/candlestick-patterns', en: '/en/tools/candlestick-patterns' },
  feargreed: { vi: '/vi/tools/chi-so-so-hai-tham-lam', en: '/en/tools/fear-greed-index' },
  econcal: { vi: '/vi/tools/economic-calendar', en: '/en/tools/economic-calendar' },
  sessions: { vi: '/vi/tools/gio-giao-dich-forex', en: '/en/tools/forex-market-hours' },
  account: { vi: '/vi/tools/kiem-tra-tai-khoan', en: '/en/tools/account-checker' },
  lotsize: { vi: '/vi/tools/position-size-calculator', en: '/en/tools/position-size-calculator' },
  chart: { vi: '/vi/tools/chart', en: '/en/tools/chart' },
  gold: { vi: '/vi/gia-vang', en: '/en/gold-price' },
};
export const ROUTES = Object.fromEntries(Object.entries(ROUTE_TABLE).map(([k, v]) => [k, routeView(v)]));
export const alts = (key) => ({ vi: ROUTES[key].vi, en: ROUTES[key].en, ...Object.fromEntries(NEW_LANG_CODES.filter((c) => toolHas(c, key)).map((c) => [c, ROUTES[key][c]])) });

// local image paths for source assets
export const localImg = (src = '') => src
  .replace(/^\/anh\/cong-cu\//, '/assets/img/tools/guide/')
  .replace(/^\/tools\//, '/assets/img/tools/hub/')
  .replace(/^\/brokers\/sq\//, '/assets/img/tools/brokers/')
  .replace(/^\/flags\//, '/assets/img/tools/flags/');
export const rewriteHtml = (html = '') => html
  .replace(/(src|href)="\/anh\/cong-cu\//g, '$1="/assets/img/tools/guide/')
  .replace(/(src)="\/flags\//g, '$1="/assets/img/tools/flags/')
  // article images sit below the tool widget, so none of them is the LCP image
  .replace(/<img\b(?![^>]*\bloading=)/g, '<img loading="lazy" decoding="async"');

export const ICON = {
  down: '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  arrow: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="tl-ico16"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>',
  arrowSm: '<svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  arrowEm: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="tl-ico-em"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  chev: '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="tl-more-chev"><path d="M9 6l6 6-6 6"/></svg>',
  toc: '<svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 6h16M4 12h10M4 18h13"/></svg>',
};

// featureList for the WebApplication node of each tool (docs/seo/SPEC.md §3 "Tool page"). Plain capability statements:
// no ratings, no superlatives, no performance claims. Text: ui-tools.json "features.<tool>.<n>" ({n} = pattern count for candlestick).
export const featuresFor = (key, lang, n) => { const f = tt(lang, 'features.' + key); return Array.isArray(f) ? f.map((x) => String(x).replace('{n}', n)) : undefined; };

// SEO wiring for one tool page (docs/seo/INTEGRATION.md, T4): WebPage + breadcrumbs + WebApplication + the visible FAQ
// (+ HowTo when the guide shows numbered steps). The visible title, description and H1 stay exactly as cloned.
export function toolSeo(html, { lang, url, key, d, title, description, features, faq, steps, stepsName }) {
  const crumbsSeo = (d.crumbs || []).slice(1).map((c) => ({ name: c.label, url: c.href || url }));
  const app = softwareApplication({ url, lang, name: d.h1 || title, description, features });
  app.offers.url = app.url; // recommended Offer.url: the free tool page itself
  const schema = [app];
  if (faq && faq.length) schema.push(faqPage(faq.map((it) => ({ q: it.q, a: it.a }))));
  if (steps && steps.length) schema.push(howTo({ url, lang, name: stepsName, steps }));
  return applySeo(html, { lang, url, title, description, alternates: alts(key), type: 'website', pageType: 'WebPage', breadcrumbs: crumbsSeo, schema, replaceJsonLd: true });
}

export function band() {
  return '<div class="tl-band" aria-hidden="true"><div class="tl-band-glow"></div><div class="tl-band-dots"></div></div>';
}

export function crumbs(items, aria) {
  return `<nav aria-label="${esc(aria)}" class="tl-crumbs"><ol>${items.map((c, i) => `<li>${c.href ? `<a href="${esc(c.href)}">${esc(c.label)}</a>` : `<span aria-current="page">${esc(c.label)}</span>`}${i < items.length - 1 ? '<span aria-hidden="true" class="tl-crumb-sep">›</span>' : ''}</li>`).join('')}</ol></nav>`;
}

// ---- Layout v3 "Gold Vault" (docs/brand/LAYOUT-V3.md §12.5 / §12.6) helpers shared by the hub and every tool page ----
// Muse 3D icon per tool route (docs/brand/muse/MAPPING.md). Decorative: the slot's heading carries the meaning.
const MUSE_BY_HREF = [['economic-calendar', 'economic-calendar'], ['gio-giao-dich-forex', 'market-hours'], ['forex-market-hours', 'market-hours'],
  ['position-size-calculator', 'position-size'], ['candlestick-patterns', 'candlestick'], ['so-sanh-hoan-phi', 'compare'], ['compare', 'compare'],
  ['kiem-tra-tai-khoan', 'account-check'], ['account-checker', 'account-check'], ['chi-so-so-hai-tham-lam', 'fear-greed'], ['fear-greed', 'fear-greed'],
  ['/tools/chart', 'chart-tool'], ['/gia-vang', 'coins'], ['/gold-price', 'coins'], ['/library', 'library'], ['/app', 'app'], ['/register', 'app']];
export const museFor = (href = '') => { const m = MUSE_BY_HREF.find(([k]) => href.includes(k)); return m ? m[1] : 'calculator'; };
export const museImg = (name, size = 64, cls = '', eager = false) => `<img class="${cls}" src="/assets/img/icons3d/bc-ic-${name}-256.webp" alt="" width="${size}" height="${size}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
export const MUSE_KEY = { lotsize: 'position-size', econcal: 'economic-calendar', sessions: 'market-hours', candlestick: 'candlestick', feargreed: 'fear-greed', account: 'account-check' };
// Section index "01 / Eyebrow" (S2)
export const kick = (n, label) => `<p class="v3-kicker"><span class="v3-kicker__n">${String(n).padStart(2, '0')} /</span>${esc(label)}</p>`;
const CHECK = '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg>';

// Tool header band (§12.6): full-bleed band, centred crumbs, Muse medallion on a lit ring, centred H1 + lead, pill chips.
// Replaces backcom.io's left-aligned title block. ids, H1 text and the "how to" anchor are unchanged.
export function toolBand({ lang, key, crumbsHtml, h1, lead, howto, kicker }) {
  return `<header class="tl3-band"><div aria-hidden="true" class="tl3-band__fx"><span class="tl3-band__ring"></span><span class="tl3-band__grid"></span></div>
<div class="v3-wrap tl3-band__in">${crumbsHtml}
<div class="tl3-medal" aria-hidden="true">${museImg(MUSE_KEY[key] || 'calculator', 96, 'tl3-medal__img', true)}</div>
<p class="v3-kicker tl3-band__k"><span class="v3-kicker__n">${esc(tl(lang)('common.tool'))} /</span>${esc(kicker || tl(lang)('common.kicker'))}</p>
<h1 class="tl3-h1">${esc(h1)}</h1>${lead ? `<p class="tl-lead tl3-lead">${esc(lead)}</p>` : ''}
<ul class="tl3-chips" data-md-skip>${tt(lang, 'common.chips').map((c) => `<li class="v3-chip">${CHECK}${esc(c)}</li>`).join('')}${howto ? `<li><a href="${esc(howto.href)}" class="tl-howto v3-chip">${esc(howto.label)}${ICON.down}</a></li>` : ''}</ul>
</div></header>`;
}

// Guide = frameless numbered timeline (S4 look) inside the article column; same ids, headings, steps and images.
function guideHtml(g) {
  if (!g) return '';
  return `<section class="bct-guide" aria-labelledby="${esc(g.id)}"><h2 id="${esc(g.id)}">${esc(g.h2)}</h2>${g.intro.map((p) => `<p>${rewriteHtml(p)}</p>`).join('')}
<ol class="bct-guide-steps">${g.steps.map((s) => `<li><div class="bct-guide-body"><span class="bct-guide-num" data-md-skip>${esc(s.num)}</span><div class="tl-minw0"><h3>${esc(s.h3)}</h3>${rewriteHtml(s.html)}</div></div>${s.img ? `<img class="bct-guide-shot" src="${esc(localImg(s.img))}" alt="${esc(s.alt)}" width="${esc(s.w || 1280)}" height="${esc(s.h || 800)}" loading="lazy" decoding="async">` : ''}</li>`).join('')}</ol>
${g.tips ? `<div class="bct-guide-tips"><p class="bct-guide-tips-label">${esc(g.tipsLabel)}</p><ul>${rewriteHtml(g.tips)}</ul></div>` : ''}</section>`;
}

// FAQ: rounded accordion rows with a numbered index (S7 rows); native <details> kept.
export function faqHtml(faq, cls = '') {
  if (!faq) return '';
  return `<section class="tl-faq ${cls}"><h2 id="${esc(faq.id || 'cau-hoi-thuong-gap')}" class="tl-faq-h">${esc(faq.h2)}</h2><div class="tl-faq-list">${faq.items.map((it, i) => `<details class="tl-faq-item"><summary><span class="tl-faq-n" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><span class="tl-faq-q">${esc(it.q)}</span><span class="tl-faq-plus" aria-hidden="true">+</span></summary><div class="tl-faq-a">${rewriteHtml(it.a)}</div></details>`).join('')}</div></section>`;
}

// Sticky rail of layered panels (S9): numbered TOC pill list first, then the app panel. The related-tools list moved to the
// bento strip under the article (relatedStrip), so the rail no longer repeats backcom.io's "other tools" list.
export function asideHtml(d) {
  const app = d.app ? `<div class="tl-appcard v3-panel v3-panel--gold">${museImg('app', 64, 'tl-appcard-ic')}<p class="tl-eyebrow">${esc(d.app.eyebrow)}</p><p class="tl-appcard-t">${esc(d.app.title)}</p><p class="tl-appcard-p">${esc(d.app.text)}</p><a href="${esc(d.app.href)}" target="_blank" rel="noopener" class="tl-cta tl-appcard-cta v3-btn v3-btn--gold v3-btn--block">${esc(d.app.cta)}${ICON.arrow}</a></div>` : '';
  const toc = d.toc ? `<nav aria-label="${esc(d.toc.label)}" class="tl-toc-side v3-panel"><p>${ICON.toc}${esc(d.toc.label)}</p><ol>${d.toc.items.map((t) => `<li><a href="${esc(t.href)}" data-tocl="true">${esc(t.label)}</a></li>`).join('')}</ol></nav>` : '';
  return `<aside class="tl-aside"><div class="tl-aside-sticky">${toc}${app}</div></aside>`;
}

// Related tools as a bento strip of small tiles with Muse icons (§12.6 "Bento strip"), replacing the aside list.
export function relatedStrip(d, n = 4) {
  if (!d.more) return '';
  return `<section class="v3-band tl3-more" aria-labelledby="tl3-more-t"><div class="v3-wrap--wide">
<div class="v3-head tl3-more__head">${kick(n, d.more.title)}<div class="v3-head__row"><h2 id="tl3-more-t" class="v3-h2">${esc(d.more.title)}</h2><p class="v3-lead"><a href="${esc(d.more.all.href)}" class="v3-link tl-more-all">${esc(d.more.all.label)}${ICON.arrowSm}</a></p></div></div>
<ul class="tl3-strip tl-more">${d.more.items.map((it) => `<li><a href="${esc(it.href)}" class="tl3-tile v3-panel">${museImg(museFor(it.href), 64, 'tl3-tile__ic')}<span class="tl-more-l">${esc(it.label)}</span>${ICON.chev}</a></li>`).join('')}</ul>
</div></section>`;
}

// Standard tool page (calendar, sessions, lot size, candlestick, fear & greed): header band → full-width instrument panel
// (control rail + result hero, laid out per tool in tools.css) → 8/4 article + sticky rail → related-tools bento strip.
// The /app tool pages embed this page's tool by matching `<section class="bct-tool tl-tool"…</section>` directly followed by
// `<div class="bct-below">` (src/pages/app/tools.mjs), so that class string and adjacency are kept on purpose.
export function toolPage(ctx, { lang, key, d, tool, toolAttr, js = [], head = '', extraBelow = '', features = featuresFor(key, lang) }) {
  const url = ROUTES[key][lang];
  const g = d.guide;
  const mobileToc = (!d.articleNested && d.toc) ? `<div class="tl-mt14"><nav aria-label="${esc(d.tocTitle || d.toc.label)}" class="tl-toc-inline"><p>${esc(d.tocTitle || d.toc.label)}</p><ol class="bct-toc">${d.toc.items.filter((t) => !g || t.href !== '#' + g.id).map((t) => `<li><a href="${esc(t.href)}">${esc(t.label)}</a></li>`).join('')}</ol></nav></div>` : '<div class="tl-mt14"></div>';
  const article = d.articleNested
    ? `<div>${`<article class="bct-article">${rewriteHtml(d.article)}</article>`}</div>`
    : `<div>${rewriteHtml(d.article)}</div>`;
  const body = `<main id="main" class="tl-main tl3 tl3--${esc(key)}">
${toolBand({ lang, key, crumbsHtml: crumbs(d.crumbs, d.crumbAria), h1: d.h1, lead: d.lead, howto: d.howto })}
<div class="v3-wrap--wide tl3-stage"><section class="bct-tool tl-tool" data-tool="${esc(toolAttr)}" data-md-skip>${tool}</section>
<div class="bct-below"><div class="bct-article tl-minw0">${guideHtml(g)}${mobileToc}${article}${d.faq ? faqHtml(d.faq) : ''}${extraBelow}</div>${asideHtml(d)}</div></div>
${relatedStrip(d)}
</main>`;
  const html = ctx.renderPage({
    lang, url, title: d.title, description: d.description, body,
    css: ['/assets/css/pages/tools.css'],
    js: ['/assets/js/pages/tools-common.js', ...js],
    bodyClass: `page-tools page-tool-${key}`,
    chrome: 'full', alternates: alts(key), head,
  });
  const steps = g && g.steps ? g.steps.map((s) => ({ name: s.h3, text: s.html })) : null;
  return { url, html: toolSeo(html, { lang, url, key, d, title: d.title, description: d.description, features, faq: d.faq && d.faq.items, steps, stepsName: g && g.h2 }) };
}

export function jsonScript(id, data) {
  return `<script type="application/json" id="${id}">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

// ---- Supported brokers (docs/DECISIONS.md "Supported brokers" 2026-12-02; switch: src/config/brokers.mjs).
// Copy written for the full venue list is limited to the supported ones: "Exness, XM, HFM, Vantage, ECMarkets…" lists, and
// the crypto-exchange rebate CTA on the EN fear & greed page (no exchange is offered while crypto is hidden).
import { isSupported, kindSupported } from '../../config/brokers.mjs';
const VENUE_NAME = String.raw`Exness|XM|Vantage|HFM|HF Markets|EC ?Markets|IC Markets|VT ?Markets|Ultima(?: Markets)?|Tickmill|TMGM|OKX|Bybit|BingX|Binance|Bitget|MEXC|Gate\.io|KuCoin|Bitunix`;
const LIST_RE = new RegExp(String.raw`\b(?:${VENUE_NAME})(?:, (?:${VENUE_NAME})){2,}\b(?:…| and more)?`, 'g');
export function supportedText(s, lang) {
  if (typeof s !== 'string') return s;
  let out = s.replace(LIST_RE, (run) => {
    const names = run.replace(/(?:…| and more)$/, '').split(', ').filter((n) => isSupported(n));
    return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${tl(lang)('common.and')} ${names[names.length - 1]}`;
  });
  if (!kindSupported('crypto')) {
    out = out.replace(/part of the fees you pay on a linked exchange still <b>comes back to you as a rebate through BackComTrader<\/b>\. See the <a href="\/en\/exchange">list of crypto exchanges with rebates<\/a> for the rate on each one\./,
      'part of the fees you pay at a supported forex broker still <b>comes back to you as a rebate through BackComTrader</b>. See the <a href="/en/broker">forex broker rebate table</a> for the rate at each one.');
  }
  return out;
}
export const supportedDeep = (v, lang) => (typeof v === 'string' ? supportedText(v, lang) : Array.isArray(v) ? v.map((x) => supportedDeep(x, lang)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, supportedDeep(x, lang)])) : v);
