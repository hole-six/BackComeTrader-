// SEO helpers: meta / Open Graph / Twitter tags, hreflang, JSON-LD builders, sitemap + robots builders, JSON-LD lint.
// OWNER: S1-seo-geo-foundation. Zero dependencies. Every export is a pure function (no I/O), so page modules can
// call them at build time today and from a server later (docs/DECISIONS.md "Dynamic site").
//
// Quick use inside a page module (see docs/seo/INTEGRATION.md for each page type):
//   import { applySeo, article, faqPage } from '../../lib/seo.mjs';
//   const page = { lang, url, title, description, alternates, image, type: 'article',
//                  breadcrumbs: [{ name: 'Blog', url: '/vi/blog' }, { name: title, url }],
//                  schema: [article({...}), faqPage(faq)] };
//   return { url, html: applySeo(ctx.renderPage({ lang, url, title, description, alternates, body, ... }), page) };
//
// applySeo() is layout-agnostic: it removes every <head> tag it is about to set (title, description, canonical,
// hreflang, og:*, twitter:*, robots, article:*) from the rendered document and inserts the full set plus ONE JSON-LD
// @graph before </head>. seoHead() is the alternative for the `head:` argument; it skips the tags renderPage prints
// today (LAYOUT_OWNS below), so keep LAYOUT_OWNS in sync if T0 changes layout.mjs.

import { BRAND, CONTACT, brandText, SOCIAL, SAME_AS, FOUNDERS } from '../config/brand.mjs';
import { pageTitle } from './seo-titles.mjs';
import { filterBrokers, kindSupported } from '../config/brokers.mjs';
import { LANG_CODES, NEW_LANG_CODES, htmlLang, hreflangOf, ogLocale, hasHome } from './lang-pages.mjs';
import { langView, uiDict } from './i18n.mjs';
import { tpl } from './ui-tree.mjs';

// Entity wording lives in src/data/<code>/ui-misc.json "seo.*" (any language code is safe: English fills the gaps).
const seoT = (lang, key, vars) => { const v = uiDict(lang, 'ui-misc.json')[`seo.${key}`]; return v === undefined ? '' : tpl(v, vars); };

export const ORIGIN = 'https://backcomtrader.vn';
// every site language (src/config/langs.mjs); vi and en first, as always. A language has pages only where its translated data exists.
export const LANGS = ['vi', 'en', ...NEW_LANG_CODES];
export const X_DEFAULT_LANG = 'en'; // backcom.io: "/" 301 -> /en, and every page's x-default points at the EN URL
export const HTML_LANG = Object.fromEntries(LANGS.map((l) => [l, htmlLang(l)])); // must match <html lang> printed by renderPage
export const OG_LOCALE = Object.fromEntries(LANGS.map((l) => [l, ogLocale(l)]));

// ------------------------------------------------------------------ entity: ONE definition of BackCom for every page
// AI engines merge facts per entity. Same @id, same name, same description, same claims on every page and in llms.txt.
// Wording of `description` and `nonCustodial` is taken from the live backcom.io llms.txt (2026-12-01).
const editorialEntity = () => { const names = langView((l) => seoT(l, 'editorial'), 'seo.editorial'); const url = { vi: '/vi/author/backcom', en: '/en/author/backcom' }; return new Proxy({ url }, { get: (t, p) => (p === 'url' ? t.url : names[p]) }); };
export const ENTITY = {
  id: `${ORIGIN}/#organization`,
  websiteId: `${ORIGIN}/#website`,
  logoId: `${ORIGIN}/#logo`,
  serviceId: `${ORIGIN}/#rebate-service`,
  name: BRAND.name, // BackComTrader (docs/DECISIONS.md 2026-12-01). No alternateName: the old site name is not used
  // ("NO backcom.io anywhere", owner 2026-12-02), and bare "Backcom" is the generic VI/EN word for a rebate.
  alternateName: undefined,
  url: ORIGIN,
  // >=112x112, square. Swap for a 1024px tile when T0 ships one (live site: /brand/kit/backcomio-icon-tile-dark.png 1024x1024).
  logo: { url: `${ORIGIN}/assets/img/brand/icon-512.png`, width: 512, height: 512 },
  email: 'backcomtrader.vn@gmail.com',
  twitter: '@' + SOCIAL.x.split('/').at(-1),
  sameAs: [...SAME_AS], // src/config/brand.mjs SOCIALS: the owner's accounts (docs/DECISIONS.md "Socials")
  description: langView((l) => seoT(l, 'description'), 'seo.description'),
  nonCustodial: langView((l) => seoT(l, 'nonCustodial'), 'seo.nonCustodial'),
  // crypto is named only while an exchange is supported (src/config/brokers.mjs, docs/DECISIONS.md "Supported brokers")
  serviceType: langView((l) => seoT(l, kindSupported('crypto') ? 'serviceTypeCrypto' : 'serviceType'), 'seo.serviceType'),
  // .url stays structural (the author page of the language); the name is a view over the dictionary
  editorial: editorialEntity(),
  defaultImage: { vi: `${ORIGIN}/assets/img/brand/og-home-vi.jpg`, en: `${ORIGIN}/assets/img/brand/og-home-en.jpg`, width: 1200, height: 630 },
};

// languages without their own copy of the entity wording / images speak the English one (the page text itself is translated)
for (const c of NEW_LANG_CODES) {
  ENTITY.defaultImage[c] ??= ENTITY.defaultImage.en;
  ENTITY.editorial.url[c] ??= ENTITY.editorial.url.en;
}

// ------------------------------------------------------------------ small utils
export const esc = (s = '') => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const stripTags = (s = '') => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/\s+/g, ' ').trim();
/** Root-relative or absolute -> absolute URL on ORIGIN. Leaves other origins untouched. */
export const abs = (u = '/') => (u == null ? undefined : /^https?:\/\//.test(u) ? u : ORIGIN + (String(u).startsWith('/') ? u : '/' + u));
const clean = (o) => {
  if (Array.isArray(o)) { const a = o.map(clean).filter((v) => v !== undefined); return a.length ? a : undefined; }
  if (o && typeof o === 'object') {
    const r = {};
    for (const [k, v] of Object.entries(o)) { const c = clean(v); if (c !== undefined && c !== '' && c !== null) r[k] = c; }
    return Object.keys(r).length ? r : undefined;
  }
  return o === '' || o === null ? undefined : o;
};
const langOf = (url, lang) => {
  if (lang) return lang;
  const c = (/^\/([a-z]{2})(?:[/?#]|$)/.exec(String(url || '')) || [])[1];
  return LANG_CODES.includes(c) ? c : 'vi';
};
const isoDate = (d) => (!d ? undefined : /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T00:00:00+07:00` : String(d));

/** Cut at a word boundary to `max` chars, adding an ellipsis. Titles <=60, descriptions <=160 (SPEC.md). */
export function truncate(s = '', max = 160) {
  const t = stripTags(s);
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6)).replace(/[\s,.;:–—-]+$/, '') + '…';
}

/** Title pattern: "<page title> | BackComTrader" when it fits in `max` chars, otherwise the page title alone. */
export function formatTitle(title, { brand = ENTITY.name, max = 60 } = {}) {
  const t = stripTags(title);
  // Judged after the brand rule (src/config/brand.mjs): "Backcom.io" counts as the brand, the generic word "Backcom" does not.
  if (!brand || t.includes(brand) || (brand === ENTITY.name && brandText(t).includes(brand))) return t;
  const full = `${t} | ${brand}`;
  return full.length <= max ? full : t;
}

// ------------------------------------------------------------------ hreflang / meta tags
const CODE_BY_HREFLANG = Object.fromEntries(LANGS.map((l) => [hreflangOf(l), l]));
/** Normalise alternates to the site languages and add x-default. Input keys: a language code or its hreflang value (pt-BR);
 * output keys are hreflang values (vi, en, ko, pt-BR ...). Callers must pass only languages that have a REAL page. */
export function normalizeAlternates(alternates = {}, { xDefault = X_DEFAULT_LANG } = {}) {
  const src = {};
  for (const [k, v] of Object.entries(alternates)) src[CODE_BY_HREFLANG[k] || k] = v;
  const out = {};
  for (const l of LANGS) if (src[l]) out[hreflangOf(l)] = src[l];
  const xd = alternates['x-default'] || out[hreflangOf(xDefault)] || out[hreflangOf(LANGS[0])];
  if (xd && Object.keys(out).length) out['x-default'] = xd;
  return out;
}

/** <link rel="alternate" hreflang> for vi, en and x-default. `only` limits output (e.g. ['x-default']). */
export function hreflangLinks(alternates = {}, { only } = {}) {
  return Object.entries(normalizeAlternates(alternates))
    .filter(([l]) => !only || only.includes(l))
    .map(([l, href]) => `<link rel="alternate" hreflang="${l}" href="${esc(abs(href))}">`).join('\n');
}

// Tags renderPage (src/layout/layout.mjs) prints itself as of 2026-12-01. seoHead() leaves these out.
// x-default is printed by the layout only when alternates.en exists; og:image only when `head` has none (and it is relative there,
// so seoHead always sends an absolute og:image, which makes the layout skip its own).
export const LAYOUT_OWNS = ['title', 'name:description', 'canonical', 'hreflang:vi', 'hreflang:en', 'hreflang:x-default',
  'prop:og:title', 'prop:og:description', 'prop:og:url', 'prop:og:site_name', 'prop:og:locale', 'name:twitter:card'];

/**
 * Meta tags as [{ key, html }]. o: { lang, url, title, description, alternates, image, imageAlt, imageWidth, imageHeight,
 *   type: 'website'|'article'|'profile'|'book', robots, published, modified, author, section, tags[], twitterCard, siteName, markdownTwin:true }
 */
export function metaEntries(o = {}) {
  const lang = langOf(o.url, o.lang);
  const url = abs(o.url || `/${lang}`);
  // Brand wording rule on every title/description (generic "Backcom" stays; "Backcom.io" -> BackComTrader; one site suffix).
  const title = pageTitle(stripTags(o.title || ENTITY.name), o.url || '');
  const desc = truncate(brandText(o.description || ENTITY.description[lang]), 160);
  const img = o.image ? abs(o.image) : ENTITY.defaultImage[lang];
  const imgW = o.image ? o.imageWidth : ENTITY.defaultImage.width;
  const imgH = o.image ? o.imageHeight : ENTITY.defaultImage.height;
  const alts = normalizeAlternates(o.alternates || { [lang]: o.url });
  const type = o.type === 'article' || o.type === 'profile' || o.type === 'book' ? o.type : 'website';
  const robots = o.robots || 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
  const E = [];
  const m = (k, v, attr = 'property') => { if (v != null && v !== '') E.push({ key: `${attr === 'property' ? 'prop' : 'name'}:${k}`, html: `<meta ${attr}="${k}" content="${esc(v)}">` }); };
  E.push({ key: 'title', html: `<title>${esc(title)}</title>` });
  m('description', desc, 'name');
  E.push({ key: 'canonical', html: `<link rel="canonical" href="${esc(url)}">` });
  for (const [l, h] of Object.entries(alts)) E.push({ key: `hreflang:${l}`, html: `<link rel="alternate" hreflang="${l}" href="${esc(abs(h))}">` });
  m('robots', robots, 'name');
  if (o.markdownTwin !== false && !/noindex/.test(robots) && !isPaginated(o.url)) E.push({ key: 'markdown', html: `<link rel="alternate" type="text/markdown" href="${esc(abs(twinPath(o.url || `/${lang}`)))}" title="Markdown">` });
  m('og:type', type); m('og:site_name', o.siteName || ENTITY.name); m('og:locale', OG_LOCALE[lang]);
  for (const l of LANGS) if (l !== lang && alts[hreflangOf(l)]) m('og:locale:alternate', OG_LOCALE[l]);
  m('og:url', url); m('og:title', title); m('og:description', desc);
  m('og:image', img); m('og:image:width', imgW); m('og:image:height', imgH); m('og:image:alt', brandText(o.imageAlt) || title);
  m('twitter:card', o.twitterCard || 'summary_large_image', 'name'); m('twitter:site', ENTITY.twitter, 'name');
  m('twitter:title', title, 'name'); m('twitter:description', desc, 'name'); m('twitter:image', img, 'name'); m('twitter:image:alt', brandText(o.imageAlt) || title, 'name');
  if (type === 'article') {
    m('article:published_time', isoDate(o.published)); m('article:modified_time', isoDate(o.modified || o.published));
    m('article:section', o.section); for (const t of (o.tags || []).slice(0, 6)) m('article:tag', t);
    if (o.author) m('author', typeof o.author === 'string' ? o.author : o.author.name, 'name');
  }
  return E;
}

/**
 * Meta tags as HTML. With full=false (default) the tags in LAYOUT_OWNS are left out, except x-default when the layout
 * cannot print it (no `en` alternate). `omit` overrides LAYOUT_OWNS.
 */
export function metaTags(o = {}) {
  const omit = new Set(o.full ? [] : o.omit || LAYOUT_OWNS);
  if (!o.full && !o.omit && !(o.alternates || {}).en) omit.delete('hreflang:x-default');
  return metaEntries(o).filter((e) => !omit.has(e.key)).map((e) => e.html).join('\n');
}

const tagKey = (tag) => {
  if (/^<title/i.test(tag)) return 'title';
  const a = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) a[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5];
  if (/^<meta/i.test(tag)) return a.property ? `prop:${a.property}` : a.name ? `name:${a.name}` : null;
  const rel = (a.rel || '').toLowerCase();
  if (rel === 'canonical') return 'canonical';
  if (rel === 'alternate' && a.hreflang) return `hreflang:${a.hreflang}`;
  if (rel === 'alternate' && /markdown/.test(a.type || '')) return 'markdown';
  return null;
};

/**
 * Post-process a rendered document: drop every <head> tag that the SEO set defines (any key metaEntries produces, plus all
 * og:/twitter:/article: tags and hreflang links), then insert the full SEO set and one JSON-LD @graph before </head>.
 * page: seoHead() options + { replaceJsonLd:false } (true also removes JSON-LD blocks already in the document).
 */
export function applySeo(html, page) {
  const entries = metaEntries(page);
  const keys = new Set(entries.map((e) => e.key));
  const headEnd = html.search(/<\/head>/i);
  if (headEnd < 0) throw new Error('applySeo: no </head> in document');
  let head = html.slice(0, headEnd);
  head = head.replace(/<title[^>]*>[\s\S]*?<\/title>\s*|<meta\b[^>]*>\s*|<link\b[^>]*>\s*/gi, (tag) => {
    const k = tagKey(tag.trim());
    if (!k) return tag;
    if (keys.has(k) || /^prop:(og|article):/.test(k) || /^name:twitter:/.test(k) || k.startsWith('hreflang:')) return '';
    return tag;
  });
  if (page.replaceJsonLd) head = head.replace(/<script[^>]+application\/ld\+json[^>]*>[\s\S]*?<\/script>\s*/gi, '');
  let rest = html.slice(headEnd);
  if (page.replaceJsonLd) rest = rest.replace(/<script[^>]+application\/ld\+json[^>]*>[\s\S]*?<\/script>\s*/gi, (s, i) => (i < rest.search(/<body/i) ? '' : s));
  return `${head.replace(/\s*$/, '\n')}${entries.map((e) => e.html).join('\n')}\n${jsonLdScript(graph(...seoNodes(page)))}\n${rest}`;
}

/** '/vi/broker/exness' -> '/vi/broker/exness.md' (mirrors geo.mjs twinUrl; kept here so seo.mjs has no imports). */
export const isPaginated = (url) => /\/page\/\d+\/?$/.test(String(url));

export function twinPath(url) {
  const p = String(url || '/').replace(/\/+$/, '') || '/';
  return p === '/' ? '/index.md' : `${p}.md`;
}

// ------------------------------------------------------------------ JSON-LD core
/** Serialise JSON-LD into a <script> tag. Escapes "<" so "</script>" in strings cannot break out. */
export function jsonLdScript(data) {
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')}</script>`;
}

/** Wrap nodes (nested arrays allowed, falsy skipped) into one { @context, @graph }. Duplicate @id nodes are merged. */
export function graph(...nodes) {
  const flat = nodes.flat(Infinity).filter(Boolean).map(clean).filter(Boolean);
  const byId = new Map(), out = [];
  for (const n of flat) {
    if (n['@id'] && byId.has(n['@id'])) { Object.assign(byId.get(n['@id']), n); continue; }
    if (n['@id']) byId.set(n['@id'], n);
    out.push(n);
  }
  assertNoRatings(out);
  return { '@context': 'https://schema.org', '@graph': out };
}

const ref = (id) => (id ? { '@id': id } : undefined);
const pageId = (url) => `${abs(url)}#webpage`;
const imageObj = (img, caption) => {
  if (!img) return undefined;
  if (typeof img === 'string') return { '@type': 'ImageObject', url: abs(img), caption };
  return { '@type': 'ImageObject', url: abs(img.src || img.url), width: img.w || img.width, height: img.h || img.height, caption: img.alt || caption };
};

// ------------------------------------------------------------------ site-wide nodes
/** BackCom Organization. The same node (same @id) on every page. */
export function organization(lang = 'vi') {
  return {
    '@type': 'Organization', '@id': ENTITY.id, name: ENTITY.name, alternateName: ENTITY.alternateName, url: ENTITY.url,
    logo: { '@type': 'ImageObject', '@id': ENTITY.logoId, url: ENTITY.logo.url, contentUrl: ENTITY.logo.url, width: ENTITY.logo.width, height: ENTITY.logo.height, caption: ENTITY.name },
    image: ref(ENTITY.logoId), email: ENTITY.email,
    description: `${ENTITY.description[lang]} ${ENTITY.nonCustodial[lang]}`,
    sameAs: ENTITY.sameAs,
    founder: FOUNDERS.map((f) => ({
      ...(f.authorSlug ? person({ name: f.name, slug: f.authorSlug }, lang) : {
        '@type': 'Person', '@id': `${ORIGIN}/vi/about-us#${f.aboutAnchor}`, name: f.name, url: `${ORIGIN}/${lang}/about-us#${f.aboutAnchor}`,
      }),
      jobTitle: f.role[lang] || f.role.en,
    })),
    contactPoint: [{ '@type': 'ContactPoint', email: ENTITY.email, telephone: CONTACT.telephone, contactType: 'customer support', availableLanguage: ['Vietnamese', 'English'] }],
  };
}

/**
 * WebSite node. SearchAction is emitted ONLY when `searchUrl` points to a page that really handles the query
 * (e.g. '/vi/blog?q={search_term_string}'). The live site's '/en?s=' (WordPress) target does not exist in the rebuild.
 */
export function website(lang = 'vi', { searchUrl } = {}) {
  return {
    '@type': 'WebSite', '@id': ENTITY.websiteId, url: ORIGIN, name: ENTITY.name, alternateName: ENTITY.alternateName,
    inLanguage: LANGS.filter((l) => hasHome(l)).map((l) => HTML_LANG[l]), publisher: ref(ENTITY.id),
    potentialAction: searchUrl ? { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: abs(searchUrl) }, 'query-input': 'required name=search_term_string' } : undefined,
  };
}

/**
 * WebPage (or subtype: CollectionPage, AboutPage, ContactPage, ProfilePage, FAQPage, ItemPage, SearchResultsPage, CheckoutPage).
 * o: { url, lang, name, description, type, image, datePublished, dateModified, about, mainEntity, breadcrumb (bool), speakable }
 */
export function webPage(o) {
  const lang = langOf(o.url, o.lang);
  return {
    '@type': o.type || 'WebPage', '@id': pageId(o.url), url: abs(o.url), name: stripTags(o.name), description: o.description ? truncate(o.description, 300) : undefined,
    inLanguage: HTML_LANG[lang], isPartOf: ref(ENTITY.websiteId), publisher: ref(ENTITY.id),
    about: o.about, mainEntity: o.mainEntity, primaryImageOfPage: imageObj(o.image),
    datePublished: isoDate(o.datePublished), dateModified: isoDate(o.dateModified),
    breadcrumb: o.breadcrumb === false ? undefined : ref(`${abs(o.url)}#breadcrumb`),
    // speakable / "key facts" selectors help answer engines pick the summary block
    speakable: o.speakable ? { '@type': 'SpeakableSpecification', cssSelector: [].concat(o.speakable) } : undefined,
  };
}

/**
 * BreadcrumbList. items: [{ name, url }] from home to the current page. The home crumb is added when missing.
 * Uses the language home (/vi or /en) as position 1, never the bare origin.
 */
export function breadcrumbs(url, items = [], lang) {
  const l = langOf(url, lang);
  const home = { name: seoT(l, 'home'), url: `/${l}` };
  const list = items.length && (items[0].url === `/${l}` || items[0].url === `/${l}/`) ? items : [home, ...items];
  return {
    '@type': 'BreadcrumbList', '@id': `${abs(url)}#breadcrumb`,
    itemListElement: list.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: stripTags(it.name || it.text), item: it.url || it.href ? abs(it.url || it.href) : undefined })),
  };
}

// ------------------------------------------------------------------ BackCom service
/**
 * The BackCom rebate service as FinancialService (home, /forex, /crypto, about). No address is invented:
 * it is an online service, so areaServed + availableLanguage are given instead.
 * o: { lang, url, name, description, brokers:[{name,url}], feesUrl, areaServed }
 */
export function financialService(o = {}) {
  const lang = langOf(o.url, o.lang);
  // offers list only the supported brokers (src/config/brokers.mjs), whatever the caller passes
  if (o.brokers) o = { ...o, brokers: filterBrokers(o.brokers.filter((b) => b && (b.url || b.name)), 'url').filter((b) => filterBrokers([b], 'name').length) };
  return {
    '@type': 'FinancialService', '@id': ENTITY.serviceId, name: o.name || ENTITY.name, url: abs(o.url || `/${lang}`),
    description: o.description || `${ENTITY.description[lang]} ${ENTITY.nonCustodial[lang]}`,
    serviceType: ENTITY.serviceType[lang], provider: ref(ENTITY.id), parentOrganization: undefined,
    logo: ENTITY.logo.url, image: ENTITY.defaultImage[lang], email: ENTITY.email, sameAs: ENTITY.sameAs,
    areaServed: o.areaServed || 'Worldwide', availableLanguage: ['vi', 'en'],
    feesAndCommissionsSpecification: o.feesUrl ? abs(o.feesUrl) : undefined, // URL of the public rebate rate table
    isAccessibleForFree: true,
    hasOfferCatalog: o.brokers?.length ? {
      '@type': 'OfferCatalog', name: seoT(lang, 'offerCatalog'),
      itemListElement: o.brokers.map((b, i) => ({ '@type': 'Offer', position: i + 1, url: abs(b.url), itemOffered: { '@type': 'Service', name: b.service || seoT(lang, 'rebatesOf', { n: b.name }).trim(), serviceType: ENTITY.serviceType[lang], provider: ref(ENTITY.id) } })),
    } : undefined,
  };
}

/**
 * Per-broker / per-exchange rebate offer (broker/exchange pages). Factual, no rating.
 * o: { lang, url, broker:{ name, website, logo, slug, type:'broker'|'exchange' }, code, payout, rates:[{ name, value, unit }], checked, source }
 * rates become PropertyValue entries (e.g. { name: 'XAUUSD Standard', value: 7.96, unit: 'USD/lot' }).
 */
export function rebateOffer(o) {
  const lang = langOf(o.url, o.lang);
  const b = o.broker || {};
  const brokerNode = { '@type': 'Organization', '@id': `${abs(o.url)}#${b.type === 'exchange' ? 'exchange' : 'broker'}`, name: b.name, url: b.website, logo: b.logo ? abs(b.logo) : undefined, sameAs: b.website };
  return [brokerNode, {
    '@type': 'Service', '@id': `${abs(o.url)}#rebate`, name: seoT(lang, 'rebatesOf', { n: b.name }), url: abs(o.url),
    serviceType: ENTITY.serviceType[lang], provider: ref(ENTITY.id), about: ref(brokerNode['@id']), areaServed: 'Worldwide', isAccessibleForFree: true,
    description: o.description,
    termsOfService: o.source ? abs(o.source) : undefined,
    additionalProperty: [
      o.code && { '@type': 'PropertyValue', name: seoT(lang, 'partnerCode'), value: o.code },
      o.payout && { '@type': 'PropertyValue', name: seoT(lang, 'payoutSchedule'), value: o.payout },
      ...(o.rates || []).map((r) => ({ '@type': 'PropertyValue', name: r.name, value: r.value, unitText: r.unit })),
      o.checked && { '@type': 'PropertyValue', name: seoT(lang, 'checkedOn'), value: o.checked },
    ].filter(Boolean),
  }];
}

/**
 * Promotion / broker event (bonus pages). Offer with validity dates; the seller is the broker, not BackCom.
 * o: { url, name, description, image, validFrom, validThrough, seller:{ name, url }, category }
 */
export function promotion(o) {
  return {
    '@type': 'Offer', '@id': `${abs(o.url)}#offer`, name: stripTags(o.name), url: abs(o.url), description: o.description, image: o.image ? abs(o.image) : undefined,
    category: o.category, validFrom: o.validFrom, validThrough: o.validThrough, availability: o.validThrough && new Date(o.validThrough) < new Date(o.now || Date.now()) ? 'https://schema.org/Discontinued' : undefined,
    seller: o.seller ? { '@type': 'Organization', name: o.seller.name, url: abs(o.seller.url) } : undefined,
    offeredBy: ref(ENTITY.id),
  };
}

// ------------------------------------------------------------------ editorial content
/** Person or the editorial team. a: { name, url, slug, image, jobTitle, sameAs, description } | slug string. */
export function person(a, lang = 'vi') {
  if (!a || a === 'backcom' || a.slug === 'backcom') {
    return { '@type': 'Organization', '@id': `${abs(ENTITY.editorial.url[lang])}#author`, name: ENTITY.editorial[lang], url: abs(ENTITY.editorial.url[lang]), parentOrganization: ref(ENTITY.id) };
  }
  const url = a.url || (a.slug ? `/${lang}/author/${a.slug}` : undefined);
  return {
    '@type': 'Person', '@id': url ? `${abs(url)}#person` : undefined, name: a.name, url: url ? abs(url) : undefined,
    image: a.image || a.avatar ? abs(a.image || a.avatar) : undefined, jobTitle: a.jobTitle, description: a.bio ? truncate(a.bio, 300) : a.description,
    sameAs: a.sameAs, worksFor: ref(ENTITY.id),
  };
}

/** Author page: ProfilePage with the author as mainEntity. */
export function profilePage(o) {
  const p = person(o.author, langOf(o.url, o.lang));
  return [p, { ...webPage({ ...o, type: 'ProfilePage', mainEntity: ref(p['@id']) }), dateCreated: isoDate(o.dateCreated) }];
}

/**
 * Article / BlogPosting / TechArticle / NewsArticle.
 * o: { type='BlogPosting', url, lang, headline, description, image (string|{src,w,h,alt}|array), datePublished, dateModified,
 *      author (author object | 'backcom'), section, keywords[], wordCount, about, citations:[url] }
 */
export function article(o) {
  const lang = langOf(o.url, o.lang);
  const authorNode = person(o.author, lang);
  const images = [].concat(o.image || []).map((i) => imageObj(i)).filter(Boolean);
  return {
    '@type': o.type || 'BlogPosting', '@id': `${abs(o.url)}#article`, headline: truncate(o.headline || o.title, 110), description: o.description ? truncate(o.description, 300) : undefined,
    url: abs(o.url), mainEntityOfPage: ref(pageId(o.url)), isPartOf: ref(pageId(o.url)), inLanguage: HTML_LANG[lang],
    image: images.length ? images : undefined, datePublished: isoDate(o.datePublished), dateModified: isoDate(o.dateModified || o.datePublished),
    author: [authorNode], publisher: ref(ENTITY.id), articleSection: o.section, keywords: o.keywords?.length ? [].concat(o.keywords).join(', ') : undefined,
    wordCount: o.wordCount, about: o.about, citation: o.citations?.length ? o.citations.map(abs) : undefined,
  };
}
export const blogPosting = (o) => article({ ...o, type: 'BlogPosting' });

/** FAQPage from [{ q, a }] (a may contain HTML; it is reduced to text plus <a>/<p>/<ul>/<li>/<strong>, which Google accepts). */
export function faqPage(items = [], { url } = {}) {
  const keep = (h) => String(h).replace(/<(?!\/?(a|p|br|ul|ol|li|b|strong|i|em|h[2-6])\b)[^>]+>/gi, '').replace(/\s+/g, ' ').trim();
  const mainEntity = items.filter(({ q, a }) => stripTags(q) && stripTags(a).length >= 2)
    .map(({ q, a }) => ({ '@type': 'Question', name: stripTags(q), acceptedAnswer: { '@type': 'Answer', text: keep(a) } }));
  if (!mainEntity.length) return undefined;
  return {
    '@type': 'FAQPage', '@id': url ? `${abs(url)}#faq` : undefined,
    mainEntity,
  };
}

/**
 * HowTo (signup / link-account / KYC steps). o: { url, name, steps:[{ name, text, url, image }], id='howto' (set a distinct id for a 2nd HowTo on the page) }. Google no longer shows HowTo rich results,
 * but the structure is read by answer engines; keep it only where the page really shows numbered steps.
 */
export function howTo(o) {
  const lang = langOf(o.url, o.lang);
  return {
    '@type': 'HowTo', '@id': `${abs(o.url)}#${o.id || 'howto'}`, name: stripTags(o.name), description: o.description, inLanguage: HTML_LANG[lang], totalTime: o.totalTime,
    estimatedCost: o.cost != null ? { '@type': 'MonetaryAmount', currency: o.currency || 'USD', value: o.cost } : undefined,
    tool: o.tools?.map((t) => ({ '@type': 'HowToTool', name: t })), supply: o.supplies?.map((s) => ({ '@type': 'HowToSupply', name: s })),
    step: (o.steps || []).map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: stripTags(s.name || s.text).slice(0, 110), text: stripTags(s.text || s.name), url: s.url ? abs(s.url) : `${abs(o.url)}#step-${i + 1}`, image: s.image ? abs(s.image) : undefined })),
  };
}

/** ItemList of links (hubs, category pages, tool lists). items: [{ name, url, image? }] */
export function itemList(items = [], { url, name, ordered = false, id = 'itemlist' } = {}) {
  return {
    '@type': 'ItemList', '@id': url ? `${abs(url)}#${id}` : undefined, name, numberOfItems: items.length,
    itemListOrder: ordered ? 'https://schema.org/ItemListOrderAscending' : 'https://schema.org/ItemListUnordered',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: stripTags(it.name), url: abs(it.url), image: it.image ? abs(it.image) : undefined })),
  };
}

/**
 * Comparison table without ratings or reviews. Emits an ItemList (one Service per row, every cell as PropertyValue)
 * plus a Dataset describing the table (columns, sources, date). Unknown cells are omitted, never guessed.
 * o: { url, lang, name, description, columns:[{ key, label, unit }], rows:[{ name, url, values:{ key: value } }],
 *      sources:[url], dateModified, sortedBy (column key, sets itemListOrder) }
 */
export function comparisonTable(o) {
  const lang = langOf(o.url, o.lang);
  const cols = o.columns || [];
  const list = {
    '@type': 'ItemList', '@id': `${abs(o.url)}#comparison`, name: o.name, numberOfItems: o.rows.length,
    itemListOrder: o.sortedBy ? 'https://schema.org/ItemListOrderDescending' : 'https://schema.org/ItemListUnordered',
    itemListElement: o.rows.map((r, i) => ({
      '@type': 'ListItem', position: i + 1, url: r.url ? abs(r.url) : undefined,
      item: {
        '@type': 'Service', name: stripTags(r.name), url: r.url ? abs(r.url) : undefined, provider: ref(ENTITY.id), serviceType: r.serviceType || ENTITY.serviceType[lang],
        additionalProperty: cols.filter((c) => r.values?.[c.key] != null && r.values[c.key] !== '').map((c) => ({ '@type': 'PropertyValue', name: c.label, value: r.values[c.key], unitText: c.unit })),
      },
    })),
  };
  const dataset = {
    '@type': 'Dataset', '@id': `${abs(o.url)}#dataset`, name: o.name, description: o.description || o.name, url: abs(o.url), inLanguage: HTML_LANG[lang],
    creator: ref(ENTITY.id), publisher: ref(ENTITY.id), isAccessibleForFree: true, dateModified: isoDate(o.dateModified),
    license: o.license, isBasedOn: o.sources?.map(abs), citation: o.sources?.map(abs),
    variableMeasured: cols.map((c) => ({ '@type': 'PropertyValue', name: c.label, unitText: c.unit })),
    mainEntity: ref(list['@id']),
  };
  return [list, dataset];
}

/** Tool / app page (calculators, chart, reader). Rendered as WebApplication, free, no rating. */
export function softwareApplication(o) {
  const lang = langOf(o.url, o.lang);
  return {
    '@type': 'WebApplication', '@id': `${abs(o.url)}#app`, name: stripTags(o.name), url: abs(o.url), description: o.description, inLanguage: HTML_LANG[lang],
    applicationCategory: o.category || 'FinanceApplication', applicationSubCategory: o.subCategory, operatingSystem: 'Any (web browser)', browserRequirements: 'Requires JavaScript',
    isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', url: abs(o.url) },
    featureList: o.features?.length ? o.features : undefined, screenshot: o.screenshot ? imageObj(o.screenshot) : undefined,
    publisher: ref(ENTITY.id), creator: ref(ENTITY.id), dateModified: isoDate(o.dateModified),
  };
}

/**
 * Book (library). o: { url, lang (UI language), book: src/data/library/books/<slug>.json shape, chapterUrl:(n)=>url }
 * Public-domain texts: license points to the Project Gutenberg terms; author is the original author, publisher is not BackCom.
 */
export function book(o) {
  const b = o.book || o;
  const lang = langOf(o.url, o.lang);
  return {
    '@type': 'Book', '@id': `${abs(o.url)}#book`, name: b.title, alternativeHeadline: b.subtitle, url: abs(o.url),
    author: { '@type': 'Person', name: b.author }, datePublished: b.year ? String(b.year) : undefined, inLanguage: b.language || 'en',
    description: b.description?.[lang] || b.description, genre: b.category, bookFormat: 'https://schema.org/EBook', isAccessibleForFree: true,
    image: b.cover ? imageObj(b.cover, b.title) : undefined, wordCount: b.words,
    copyrightNotice: b.rights, license: b.source?.url ? 'https://www.gutenberg.org/policy/license.html' : undefined,
    isBasedOn: b.source?.url, provider: ref(ENTITY.id),
    hasPart: o.chapterUrl && b.chapters ? b.chapters.map((c) => ({ '@type': 'Chapter', '@id': `${abs(o.chapterUrl(c.n))}#chapter`, position: c.n, name: c.title, url: abs(o.chapterUrl(c.n)), isPartOf: ref(`${abs(o.url)}#book`) })) : undefined,
  };
}

/** Chapter page. o: { url, lang, bookUrl, book, chapter:{ n, title, words }, prevUrl, nextUrl } */
export function chapter(o) {
  const b = o.book || {};
  return {
    '@type': 'Chapter', '@id': `${abs(o.url)}#chapter`, name: o.chapter.title, position: o.chapter.n, url: abs(o.url), wordCount: o.chapter.words,
    inLanguage: b.language || 'en', isAccessibleForFree: true, author: b.author ? { '@type': 'Person', name: b.author } : undefined,
    isPartOf: { '@type': 'Book', '@id': `${abs(o.bookUrl)}#book`, name: b.title, url: abs(o.bookUrl), inLanguage: b.language || 'en', bookFormat: 'https://schema.org/EBook', author: b.author ? { '@type': 'Person', name: b.author } : undefined },
  };
}

// ------------------------------------------------------------------ one-call head
/**
 * The JSON-LD nodes for a page: Organization + WebSite (site-wide, merged by @id), WebPage, BreadcrumbList, then page.schema.
 * page: { url, lang, title, description, image, published, modified, pageType:'WebPage'|'CollectionPage'|'AboutPage'|...,
 *         breadcrumbs:[{ name, url }] (current page last), schema:[nodes], site:true, searchUrl, speakable }
 */
export function seoNodes(page) {
  const lang = langOf(page.url, page.lang);
  return [
    page.site !== false && organization(lang),
    page.site !== false && website(lang, { searchUrl: page.searchUrl }),
    webPage({ url: page.url, lang, name: page.title, description: page.description, type: page.pageType, image: page.image, datePublished: page.published, dateModified: page.modified, breadcrumb: !!page.breadcrumbs?.length, speakable: page.speakable }),
    page.breadcrumbs?.length && breadcrumbs(page.url, page.breadcrumbs, lang),
    ...(page.schema || []),
  ];
}

/** Everything a page needs in <head> beyond renderPage's own tags (pass as renderPage's `head`). page: metaEntries() + seoNodes() options. */
export function seoHead(page) {
  return [metaTags(page), jsonLdScript(graph(...seoNodes(page)))].join('\n');
}

// ------------------------------------------------------------------ rules: no ratings, lint
const RATING_TYPES = new Set(['Review', 'Rating', 'AggregateRating', 'EmployerAggregateRating']);
/** Throws when any Review / Rating / AggregateRating / reviewRating / aggregateRating appears (docs/DECISIONS.md: no invented ratings). */
export function assertNoRatings(data) {
  const walk = (o, path) => {
    if (Array.isArray(o)) return o.forEach((v, i) => walk(v, `${path}[${i}]`));
    if (!o || typeof o !== 'object') return;
    for (const t of [].concat(o['@type'] || [])) if (RATING_TYPES.has(t)) throw new Error(`seo: ${t} at ${path} is not allowed (no ratings/reviews in structured data)`);
    for (const k of ['review', 'reviews', 'reviewRating', 'aggregateRating']) if (k in o) throw new Error(`seo: "${k}" at ${path} is not allowed`);
    for (const [k, v] of Object.entries(o)) walk(v, `${path}.${k}`);
  };
  walk(data, '$');
  return true;
}

// Required (error) and recommended (warn) properties per type. Based on Google rich-result docs + schema.org.
const RULES = {
  Organization: { req: ['name', 'url'], rec: [] }, // logo/sameAs are checked for the BackCom entity only (check.mjs)
  WebSite: { req: ['name', 'url'], rec: ['publisher', 'inLanguage'] },
  WebPage: { req: ['url', 'name', 'inLanguage'], rec: ['isPartOf', 'description'] },
  BreadcrumbList: { req: ['itemListElement'] },
  ListItem: { req: ['position'] },
  FinancialService: { req: ['name', 'url', 'provider'], rec: ['serviceType', 'areaServed'] },
  Service: { req: ['name'], rec: ['provider', 'serviceType'] },
  Article: { req: ['headline', 'author', 'datePublished', 'publisher'], rec: ['image', 'dateModified', 'mainEntityOfPage', 'inLanguage'] },
  FAQPage: { req: ['mainEntity'] },
  Question: { req: ['name', 'acceptedAnswer'] },
  Answer: { req: ['text'] },
  HowTo: { req: ['name', 'step'] },
  HowToStep: { req: ['text'] },
  ItemList: { req: ['itemListElement'], rec: ['name'] },
  Dataset: { req: ['name', 'description'], rec: ['creator', 'dateModified', 'variableMeasured'] },
  WebApplication: { req: ['name', 'url', 'applicationCategory', 'offers'], rec: ['operatingSystem', 'description'] },
  Book: { req: ['name', 'author'], rec: ['inLanguage', 'url', 'bookFormat'] },
  Chapter: { req: ['name', 'isPartOf'], rec: ['position', 'url'] },
  Person: { req: ['name'], rec: ['url'] },
  Offer: { req: [], rec: ['url'] },
  ProfilePage: { req: ['mainEntity'] },
  ImageObject: { req: [], rec: ['url'] },
};
const SUPER = { BlogPosting: 'Article', NewsArticle: 'Article', TechArticle: 'Article', CollectionPage: 'WebPage', AboutPage: 'WebPage', ContactPage: 'WebPage', ItemPage: 'WebPage', SearchResultsPage: 'WebPage', CheckoutPage: 'WebPage', SoftwareApplication: 'WebApplication' };

/**
 * Validate JSON-LD shape. Accepts a parsed object/array (one or many <script> blocks). Returns [{ level:'error'|'warn', path, msg }].
 * Checks: @context, required/recommended props, ISO dates, absolute URLs, BreadcrumbList positions 1..n, dangling @id refs,
 * duplicate @id with conflicting @type, no ratings/reviews, inLanguage matches `lang`, FAQ answers non-empty.
 */
export function lintJsonLd(data, { lang, url } = {}) {
  const issues = [];
  const add = (level, path, msg) => issues.push({ level, path, msg });
  const blocks = [].concat(data);
  const ids = new Map(), refs = [];
  blocks.forEach((b, bi) => {
    if (!b || typeof b !== 'object') return add('error', `$[${bi}]`, 'not an object');
    const ctx = b['@context'];
    if (!ctx || !/schema\.org/.test(JSON.stringify(ctx))) add('error', `$[${bi}]`, 'missing @context https://schema.org');
    if (/^http:/.test(String(ctx))) add('warn', `$[${bi}]`, '@context should use https');
  });
  const walk = (o, path, top) => {
    if (Array.isArray(o)) return o.forEach((v, i) => walk(v, `${path}[${i}]`, top));
    if (!o || typeof o !== 'object') return;
    const types = [].concat(o['@type'] || []);
    const keys = Object.keys(o);
    if (keys.length === 1 && o['@id']) { refs.push([o['@id'], path]); return; }
    if (o['@id'] && types.length) {
      const prev = ids.get(o['@id']);
      if (prev && prev.join() !== types.join()) add('error', path, `@id ${o['@id']} reused with different @type (${prev} vs ${types})`);
      ids.set(o['@id'], types);
    }
    for (const t of types) {
      if (RATING_TYPES.has(t)) add('error', path, `${t} is not allowed (no ratings/reviews)`);
      const rule = RULES[t] || RULES[SUPER[t]];
      if (rule) {
        for (const k of rule.req) if (o[k] == null || (Array.isArray(o[k]) && !o[k].length) || o[k] === '') add('error', path, `${t}: missing required "${k}"`);
        for (const k of rule.rec || []) if (o[k] == null) add('warn', path, `${t}: missing recommended "${k}"`);
      }
      if (t === 'BreadcrumbList') {
        const items = [].concat(o.itemListElement || []);
        items.forEach((it, i) => {
          if (it.position !== i + 1) add('error', `${path}.itemListElement[${i}]`, `position should be ${i + 1}`);
          const name = it.name || it.item?.name;
          if (!name) add('error', `${path}.itemListElement[${i}]`, 'ListItem needs name');
          if (i < items.length - 1 && !it.item) add('error', `${path}.itemListElement[${i}]`, 'only the last crumb may omit item');
        });
        if (url && items.length) { const last = items[items.length - 1]; const u = last.item?.['@id'] || last.item; if (u && abs(url) !== u) add('warn', path, `last crumb ${u} != page ${abs(url)}`); }
      }
      if (t === 'Answer' && stripTags(o.text || '').length < 2) add('error', path, 'empty FAQ answer');
      if ((t === 'Article' || SUPER[t] === 'Article') && o.headline && o.headline.length > 110) add('warn', path, 'headline > 110 chars');
    }
    for (const k of ['review', 'reviews', 'reviewRating', 'aggregateRating']) if (k in o) add('error', path, `"${k}" is not allowed`);
    for (const k of ['datePublished', 'dateModified', 'dateCreated', 'validFrom', 'validThrough']) if (o[k] && !/^\d{4}(-\d{2}(-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?)?)?$/.test(o[k])) add('error', `${path}.${k}`, `not ISO 8601: ${o[k]}`);
    for (const k of ['url', 'logo', 'image', 'item', 'contentUrl', 'sameAs', 'mainEntityOfPage']) {
      for (const v of [].concat(o[k] ?? [])) if (typeof v === 'string' && !/^https:\/\//.test(v)) add('error', `${path}.${k}`, `URL must be absolute https: ${v}`);
    }
    if (lang && o.inLanguage && top && !String([].concat(o.inLanguage)).toLowerCase().includes(lang)) {
      if (!types.includes('WebSite') && !types.includes('Book') && !types.includes('Chapter')) add('warn', `${path}.inLanguage`, `inLanguage ${o.inLanguage} does not match page lang ${lang}`);
    }
    for (const [k, v] of Object.entries(o)) if (k !== '@context') walk(v, `${path}.${k}`, false);
  };
  blocks.forEach((b, bi) => {
    const g = b?.['@graph'];
    if (g) g.forEach((n, i) => walk(n, `$[${bi}].@graph[${i}]`, true)); else walk(b, `$[${bi}]`, true);
  });
  for (const [id, path] of refs) if (!ids.has(id) && id.startsWith(ORIGIN) && /#/.test(id)) add('warn', path, `@id reference ${id} is not defined on this page`);
  return issues;
}

// ------------------------------------------------------------------ sitemaps / robots (for the public/* owner)
/**
 * sitemap.xml with hreflang alternates. entries: [{ loc:'/vi/x', lastmod:'2026-11-20', alternates:{ vi, en }, images:[url] }]
 * One <url> per language version; each lists every alternate including itself and x-default (Google's recommended form).
 */
export function sitemapXml(entries = []) {
  const x = (s) => esc(s);
  const urls = entries.map((e) => {
    const alts = normalizeAlternates(e.alternates || {});
    return `<url><loc>${x(abs(e.loc))}</loc>${e.lastmod ? `<lastmod>${x(String(e.lastmod).slice(0, 10))}</lastmod>` : ''}`
      + Object.entries(alts).map(([l, h]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${x(abs(h))}"/>`).join('')
      + (e.images || []).slice(0, 20).map((i) => `<image:image><image:loc>${x(abs(i))}</image:loc></image:image>`).join('') + '</url>';
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>\n`;
}
export function sitemapIndexXml(sitemaps = []) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemaps.map((s) => `<sitemap><loc>${esc(abs(s.loc || s))}</loc>${s.lastmod ? `<lastmod>${esc(s.lastmod)}</lastmod>` : ''}</sitemap>`).join('\n')}\n</sitemapindex>\n`;
}

// AI crawlers by role. Search/answer bots fetch pages to cite them live; training bots collect for model training.
export const AI_BOTS = {
  answer: ['OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'DuckAssistBot', 'MistralAI-User'],
  training: ['GPTBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Meta-ExternalAgent', 'Amazonbot', 'cohere-ai'],
};
/**
 * robots.txt. o: { sitemaps:['/sitemap.xml'], training:'allow'|'disallow', disallow:['/api/'], blockBots:['Bytespider'] }
 * Default policy (SPEC.md §AI crawlers): everyone may crawl; answer and training bots are allowed explicitly; /api/ is closed.
 */
export function robotsTxt(o = {}) {
  const dis = o.disallow || ['/api/'];
  const lines = ['# BackComTrader robots.txt', '# Selected Markdown pages: /llms.txt', '', 'User-agent: *', ...dis.map((d) => `Disallow: ${d}`), 'Allow: /', ''];
  lines.push('# AI answer engines (live retrieval, cite pages)', ...AI_BOTS.answer.map((b) => `User-agent: ${b}`), ...dis.map((d) => `Disallow: ${d}`), 'Allow: /', '');
  lines.push('# AI training crawlers', ...AI_BOTS.training.map((b) => `User-agent: ${b}`), ...(o.training === 'disallow' ? ['Disallow: /'] : [...dis.map((d) => `Disallow: ${d}`), 'Allow: /']), '');
  if (o.blockBots?.length) lines.push(...o.blockBots.map((b) => `User-agent: ${b}`), 'Disallow: /', '');
  for (const s of o.sitemaps || ['/sitemap.xml']) lines.push(`Sitemap: ${abs(s)}`);
  return lines.join('\n') + '\n';
}
