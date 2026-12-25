// T7-reader-app / parity-library — reading hub (/{lang}/library), modelled on the behaviour of a third-party reading hub
// (structure, pagination, title search, tag/archive pages, ?hubtheme) and rebuilt in the BackComTrader design system.
// Pages: hub /{lang}/library (+ /page/N), /tag/<slug>, /archive/<yyyy>[/<mm>], /books (catalogue = "Book" nav item),
// /contact (no form), book detail /{lang}/library/<book>, chapter reader /{lang}/library/<book>/<n>,
// article reader /{lang}/library/articles/<slug>. Reader controls (TOC, progress, settings, bookmarks, highlights, notes,
// search in book) are a BackComTrader extension.
// Data: src/data/library/books/*.json (Project Gutenberg, public domain), src/data/library/vi/*.json (BackComTrader's Vietnamese
// introductions + chapter summaries), src/data/{lang}/posts/*.json (T5a).
import { listDescription } from '../../lib/seo-titles.mjs';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { CONTACT } from '../../config/brand.mjs';
import { esc } from '../../layout/layout.mjs';
import { applySeo, abs as absUrl, itemList, book as bookLd, chapter as chapterLd, article as articleLd } from '../../lib/seo.mjs';
import { supportedPost } from '../blog/_supported.mjs';
import { T, ICON, fmtDuration, fmtNum, fmtDate, norm, stripHtml, hubDate, excerpt, pagerItems, monthLabel, monthYear, libStr } from './shared.mjs';
import { tr as trLang } from '../../lib/i18n.mjs';

export const PER_PAGE = 12; // cards per hub page (reference)
const CSS = ['/assets/css/pages/library.css'];
const CSS_READER = ['/assets/css/pages/library.css', '/assets/css/pages/library-reader.css'];
const JS = ['/assets/js/pages/library.js'];
const JS_READER = ['/assets/js/pages/library-reader.js'];

// Theme (reference behaviour, BackComTrader key): theme = ?hubtheme || localStorage "bc-theme" || "dark", applied before first
// paint; saved only when it came from the URL or a live {type:'hubtheme', v} message; pageshow re-applies the stored value;
// every same-origin library link carries hubtheme=<current theme> (on load and on DOM mutations; hash-only links untouched).
const HUB_BOOT = `<script>(function(){var d=document.documentElement,K='bc-theme',w=window,RE=/^\\/(vi|en)\\/library(\\/|$)/;
function ok(v){return v==='dark'||v==='light'}
function get(){try{return localStorage.getItem(K)}catch(e){return null}}
function put(v){try{localStorage.setItem(K,v)}catch(e){}}
var q=null;try{q=new URLSearchParams(location.search).get('hubtheme')}catch(e){}
if(ok(q))put(q);var t=ok(q)?q:get();if(!ok(t))t='dark';d.setAttribute('data-theme',t);
function cur(){var s=get();return ok(s)?s:(ok(q)?q:'dark')}
function withTheme(h){if(!h||h.charAt(0)==='#')return h;var u;try{u=new URL(h,location.href)}catch(e){return h}
if(u.origin!==location.origin||!RE.test(u.pathname))return h;u.searchParams.set('hubtheme',cur());return u.pathname+u.search+u.hash}
function carry(root){var ls=(root&&root.querySelectorAll?root:document).querySelectorAll('a[href]');for(var i=0;i<ls.length;i++){var a=ls[i],h=a.getAttribute('href'),n=withTheme(h);if(n!==h)a.setAttribute('href',n)}}
function apply(v,save){if(!ok(v))return;if(save)put(v);if(save||!document.getElementById('rd'))d.setAttribute('data-theme',v);
var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',v==='light'?'#F6F5F1':'#0B0B0C');carry()}
w.addEventListener('message',function(e){var m=e.data;if(m&&m.type==='hubtheme'&&ok(m.v)){apply(m.v,true);try{w.dispatchEvent(new CustomEvent('bc:theme',{detail:{theme:m.v,source:'hubtheme'}}))}catch(x){}}});
w.addEventListener('pageshow',function(){var s=get();if(ok(s)&&!document.getElementById('rd'))d.setAttribute('data-theme',s);carry()});
w.addEventListener('bc:theme',function(){carry()});
w.__bcHub={ok:ok,theme:cur,withTheme:withTheme,carry:carry,apply:apply};
document.addEventListener('DOMContentLoaded',function(){carry();try{var p=0;new MutationObserver(function(){if(p)return;p=setTimeout(function(){p=0;carry()},0)}).observe(document.body,{childList:true,subtree:true})}catch(e){}});
})()</script>`;
// Reader: also apply the reader's own theme (auto/light/dark/sepia) before paint, unless ?hubtheme overrides it.
const READER_BOOT = HUB_BOOT + `<script>(function(){try{var d=document.documentElement,q=new URLSearchParams(location.search).get('hubtheme');if(q!=='dark'&&q!=='light'){var s=JSON.parse(localStorage.getItem('bc-lib:settings')||'{}');if(s.theme==='dark'||s.theme==='light')d.dataset.theme=s.theme;else if(s.theme==='sepia'){d.dataset.theme='light';d.classList.add('rd-sepia')}}}catch(e){}})()</script>`;

/** RSS autodiscovery for hub pages: the library feed and the blog feed (both emitted by rss.mjs). */
export const feedLinks = (lang) => `<link rel="alternate" type="application/rss+xml" href="/${lang}/library/rss.xml" title="${esc(trLang(T, lang).hub.name)} (RSS)"><link rel="alternate" type="application/rss+xml" href="/${lang}/blog/rss.xml" title="${esc(libStr(lang, 'rss.blogTitle'))} (RSS)">`;
export function readJSON(p, fallback) {
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return fallback; }
}
const slugify = (s) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'khac';
const jsonScript = (id, data) => `<script type="application/json" id="${id}">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

export function loadBooks(root, catalog) {
  const dir = join(root, 'src/data/library/books');
  if (!existsSync(dir)) return [];
  const books = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => readJSON(join(dir, f), null)).filter(Boolean);
  const order = catalog.order || [];
  books.sort((a, b) => (order.indexOf(a.slug) + 1 || 99) - (order.indexOf(b.slug) + 1 || 99));
  for (const b of books) b.vi = readJSON(join(root, 'src/data/library/vi', b.slug + '.json'), null);
  return books;
}

export function loadPosts(root, lang) {
  const dir = join(root, 'src/data', lang, 'posts');
  if (!existsSync(dir)) return [];
  const posts = [];
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    // the readers inherit the blog's supported-brokers filter (docs/DECISIONS.md "Supported brokers" 2026-12-02):
    // hidden-venue widgets / CTAs leave post.html before anything renders it
    const p = supportedPost(readJSON(join(dir, f), null));
    if (!p || !p.slug || !p.title) continue;
    const words = (stripHtml(p.html || '').match(/[\p{L}\p{N}]+/gu) || []).length;
    // T5a schema: category = slug ("kien-thuc"), categoryName = label ("Kiến Thức Cơ Bản"), coverCard = card thumbnail.
    const label = (typeof p.categoryName === 'string' && p.categoryName.trim()) || (typeof p.category === 'string' && p.category.trim()) || libStr(lang, 'other');
    posts.push({
      ...p,
      category: label,
      catKey: (typeof p.category === 'string' && /^[a-z0-9-]+$/.test(p.category) && p.category) || slugify(label),
      thumb: p.coverCard || p.cover || '',
      description: p.description || p.excerpt || '',
      words,
      minutes: Number(p.readingMinutes) || Math.max(1, Math.round(words / 210)),
    });
  }
  posts.sort((a, b) => String(b.published || '').localeCompare(String(a.published || '')) || a.slug.localeCompare(b.slug));
  return posts;
}

// ---------- urls ----------
const hubUrl = (lang, page = 1) => (page > 1 ? `/${lang}/library/page/${page}` : `/${lang}/library`);
const tagUrl = (lang, slug) => `/${lang}/library/tag/${slug}`;
const archUrl = (lang, y, m) => `/${lang}/library/archive/${y}${m ? '/' + m : ''}`;
const bookUrl = (lang, b) => `/${lang}/library/${b.slug}`;
const chapterUrl = (lang, b, n) => `/${lang}/library/${b.slug}/${n}`;
const articleUrl = (lang, p) => `/${lang}/library/articles/${p.slug}`;

// ---------- covers / thumbnails ----------
function cover(book, lang, cls = '') {
  if (book.cover && book.cover.src) {
    return `<span class="lib-cover ${cls}"><img src="${esc(book.cover.src)}" width="${book.cover.w}" height="${book.cover.h}" alt="${esc(trLang(T, lang).coverOf(book.title))}" loading="lazy" decoding="async"></span>`;
  }
  return `<span class="lib-cover lib-cover--gen ${cls}" aria-hidden="true"><span class="lib-cover__rule"></span><span class="lib-cover__t">${esc(book.title)}</span><span class="lib-cover__a">${esc(book.author)}</span><span class="lib-cover__y">${book.year}</span></span>`;
}
/** Landscape thumbnail for any hub item (cards, featured, sidebar). */
function thumb(it, lang, eager = false) {
  const load = eager ? 'decoding="async"' : 'loading="lazy" decoding="async"';
  if (it.kind === 'article') {
    return it.thumb
      ? `<img src="${esc(it.thumb)}" width="320" height="200" alt="" ${load}>`
      : `<span class="lib-thumb-gen" aria-hidden="true">${ICON.article}</span>`;
  }
  const b = it.book;
  if (b.thumb && b.thumb.src) return `<img src="${esc(b.thumb.src)}" width="${b.thumb.w}" height="${b.thumb.h}" alt="${esc(b.thumb.alt || '')}" ${load}>`;
  return `<span class="lib-bthumb">${cover(b, lang, 'lib-cover--in')}</span>`;
}

// ---------- catalog wording (dictionary: library.cat.<id>, library.catalog.<slug>.desc; colours stay in catalog.json) ----------
const catLabel = (lang, id, dflt = id) => libStr(lang, `cat.${id}`) || dflt;
const bookDesc = (lang, b) => libStr(lang, `catalog.${b.slug}.desc`) || trLang(b.description, lang, '');
// search aliases stay in catalog.json as { vi, en, <code> } (add a language key to overlay); other languages fall back to the English alias
const searchAlias = (b, lang) => b.search?.[lang] ?? (lang === 'vi' || lang === 'en' ? undefined : b.search?.en);

// ---------- hub model (one per language) ----------
export function buildModel(lang, books, posts, catalog) {
  const t = trLang(T, lang);
  const added = catalog.added || '2026-12-01';
  const items = [
    ...books.map((b, i) => ({
      kind: 'book', key: 'book:' + b.slug, title: b.title, url: bookUrl(lang, b), date: added, order: i, book: b,
      ex: excerpt(bookDesc(lang, b)), doc: `book:${b.slug}`, chs: b.chapters.length,
      // topic URLs: Vietnamese uses the Vietnamese label, every other language the English one (a non-Latin label has no ASCII slug)
      tag: { slug: slugify(catLabel(lang === 'vi' ? 'vi' : 'en', b.category)), label: catLabel(lang, b.category), bookCat: b.category },
    })),
    ...posts.map((p, i) => ({
      kind: 'article', key: 'article:' + p.slug, title: p.title, url: articleUrl(lang, p), date: String(p.published || '').slice(0, 10), order: 1000 + i,
      post: p, thumb: p.thumb, ex: excerpt(p.excerpt || p.description), doc: `article:${p.slug}`, chs: 1,
      tag: { slug: p.catKey, label: p.category },
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || a.order - b.order);
  const featured = items.find((it) => it.key === 'book:' + catalog.featured) || items[0];
  const stream = items.filter((it) => it !== featured);
  const pages = Math.max(1, Math.ceil(stream.length / PER_PAGE));
  // topics with counts (desc), archive years -> months (desc)
  const tagMap = new Map();
  for (const it of items) {
    const k = it.tag.slug;
    if (!tagMap.has(k)) tagMap.set(k, { ...it.tag, items: [] });
    tagMap.get(k).items.push(it);
  }
  const tags = [...tagMap.values()].sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label, lang));
  const years = new Map();
  for (const it of items) {
    const [y, m] = it.date.split('-');
    if (!y || !m) continue;
    if (!years.has(y)) years.set(y, { y, items: [], months: new Map() });
    const Y = years.get(y); Y.items.push(it);
    if (!Y.months.has(m)) Y.months.set(m, []);
    Y.months.get(m).push(it);
  }
  const archive = [...years.values()].sort((a, b) => b.y.localeCompare(a.y))
    .map((Y) => ({ y: Y.y, items: Y.items, months: [...Y.months.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([m, list]) => ({ m, items: list })) }));
  // "Featured" widget: other books (catalogue order) + newest articles, the pinned item last — 8 entries (editorial, no popularity data)
  const picks = [...items.filter((it) => it.kind === 'book' && it !== featured), ...items.filter((it) => it.kind === 'article')].slice(0, 7);
  picks.push(featured);
  return { lang, t, items, featured, stream, pages, tags, archive, picks, books, posts };
}

// ---------- hub fragments ----------
function cardHtml(it, lang, heading = 'h3') {
  const t = trLang(T, lang);
  return `<article class="lib-c" data-kind="${it.kind}" data-doc="${esc(it.doc)}" data-chs="${it.chs}">
  <a class="lib-c__thumb" href="${esc(it.url)}" tabindex="-1" aria-hidden="true">${thumb(it, lang)}</a>
  <div class="lib-c__body">
    <div class="lib-date"><time datetime="${esc(it.date)}">${esc(hubDate(it.date, lang))}</time>${it.kind === 'book' ? `<span class="lib-kind">${esc(t.hub.kindBook)}</span>` : ''}</div>
    <${heading} class="lib-c__title"><a href="${esc(it.url)}">${esc(it.title)}</a></${heading}>
    <p class="lib-excerpt">${esc(it.ex)}</p>
    <div class="lib-prog lib-prog--thin" data-prog hidden><span></span><em></em></div>
  </div>
</article>`;
}
function featuredHtml(it, lang) {
  return `<article class="lib-feat" data-kind="${it.kind}" data-doc="${esc(it.doc)}" data-chs="${it.chs}">
  <a class="lib-feat__thumb" href="${esc(it.url)}" tabindex="-1" aria-hidden="true">${thumb(it, lang, true)}</a>
  <h2 class="lib-feat__title"><a href="${esc(it.url)}">${esc(it.title)}</a></h2>
  <p class="lib-excerpt">${esc(it.ex)}</p>
  <div class="lib-date"><time datetime="${esc(it.date)}">${esc(hubDate(it.date, lang))}</time>${it.kind === 'book' ? `<span class="lib-kind">${esc(trLang(T, lang).hub.kindBook)}</span>` : ''}</div>
  <div class="lib-prog lib-prog--thin" data-prog hidden><span></span><em></em></div>
</article>`;
}
function pagerHtml(lang, page, total) {
  const t = trLang(T, lang).hub;
  const items = pagerItems(page, total);
  if (!items.length) return '';
  return `<nav class="lib-pager" aria-label="${esc(t.pagerLabel)}">${items.map((p) => {
    if (p.type === 'cur') return `<span class="is-cur" aria-current="page">${p.n}</span>`;
    if (p.type === 'dots') return '<span class="lib-pager__dots" aria-hidden="true">…</span>';
    if (p.type === 'next') return `<a class="lib-pager__next" href="${hubUrl(lang, p.n)}" rel="next">${esc(t.next)}</a>`;
    return `<a href="${hubUrl(lang, p.n)}">${p.n}</a>`;
  }).join('')}</nav>`;
}
function sidebarHtml(M, catalog) {
  const { lang, t } = M;
  const h = t.hub;
  const idx = M.items.map((it) => [it.title, it.url]);
  idx.push(...(catalog.files || []).map((file) => [file.title, `/library-files/${file.slug}.pdf`]));
  idx.push(...(catalog.externalBooks || []).map(({ title, url }) => [title, url]));
  return `<aside class="lib-side" aria-label="${esc(h.wFeatured)} · ${esc(h.wTopics)} · ${esc(h.wArchive)}">
  <div class="lib-w lib-w--search" role="search">
    <div class="lib-sbox"><input id="lib-q" type="search" placeholder="${esc(h.searchPh)}" aria-label="${esc(h.searchPh)}" autocomplete="off" data-none="${esc(h.noHits)}" data-fold="${esc(h.foldNote)}"><button type="button" data-lib-sbtn aria-label="${esc(h.searchBtn)}">${ICON.search}</button></div>
    <div id="lib-sres" class="lib-sres" aria-live="polite"></div>
    ${jsonScript('lib-idx', idx)}
  </div>
  <section class="lib-w"><h2 class="lib-w__h">${ICON.star}${esc(h.wFeatured)}</h2>
    ${M.picks.map((it) => `<div class="lib-pop"><a class="lib-pop__thumb" href="${esc(it.url)}" tabindex="-1" aria-hidden="true">${thumb(it, lang)}</a><a class="lib-pop__t" href="${esc(it.url)}">${esc(it.title)}</a></div>`).join('')}
  </section>
  <section class="lib-w"><h2 class="lib-w__h">${ICON.tag}${esc(h.wTopics)}</h2>
    <div class="lib-labels">${M.tags.map((g) => `<a href="${tagUrl(lang, g.slug)}">${esc(g.label)} <span>${g.items.length}</span></a>`).join('')}</div>
  </section>
  <section class="lib-w"><h2 class="lib-w__h">${ICON.archive}${esc(h.wArchive)}</h2>
    <div class="lib-arch">${M.archive.map((Y, i) => `<details class="lib-arch__y"${i === 0 ? ' open' : ''}><summary><a href="${archUrl(lang, Y.y)}">${Y.y}</a> <span>${Y.items.length}</span></summary><div class="lib-arch__m">${Y.months.map((Mo) => `<a href="${archUrl(lang, Y.y, Mo.m)}">${esc(monthLabel(Mo.m, lang))} <span>${Mo.items.length}</span></a>`).join('')}</div></details>`).join('')}</div>
  </section>
</aside>`;
}
function headerHtml(lang, current, langHref) {
  const h = trLang(T, lang).hub;
  const other = lang === 'vi' ? 'en' : 'vi';
  const nav = [
    ['home', `/${lang}/library`, ICON.home],
    ['blog', `/${lang}/blog`, ICON.bookOpen],
    ['books', `/${lang}/library/books`, ICON.book],
    ['contact', `/${lang}/library/contact`, ICON.mail],
  ];
  return `<header class="lib-hdr">
  <div class="lib-hdr__top">
    <a class="lib-brand" href="/${lang}/library"><img class="lib-brand__ic" src="/assets/img/icons3d/bc-ic-library-256.webp" width="44" height="44" alt="" decoding="async"><span>${esc(h.name)}</span></a>
    <a class="lib-langsw" href="${esc(langHref)}" hreflang="${other}" rel="alternate" lang="${other}" title="${esc(h.langTitle)}">${ICON.globe}${esc(h.langSw)}</a>
  </div>
  <nav class="lib-nav" aria-label="${esc(h.navLabel)}">${nav.map(([k, href, ic]) => `<a href="${href}"${k === current ? ' aria-current="page"' : ''}>${ic}<span>${esc(h.nav[k])}</span></a>`).join('')}</nav>
</header>`;
}

/** Common hub page: header band + 2-column container (main + sidebar) + disclaimer. */
function hubPage(ctx, M, o) {
  const { lang, t } = M;
  const other = lang === 'vi' ? 'en' : 'vi';
  const alternates = o.alternates || { [lang]: o.url };
  const langHref = alternates[other] || `/${other}/library`;
  const body = `<main class="lib" id="main" data-lib-page="${esc(o.kind)}">
${headerHtml(lang, o.current, langHref)}
<div class="lib-container">
  <div class="lib-main">
${o.main}
  </div>
  ${M.sidebar}
</div>
<p class="lib-disclaimer">${esc(t.hub.disclaimer)}</p>
</main>`;
  const html = ctx.renderPage({
    lang, url: o.url, title: o.title, description: o.description, body, css: CSS, js: JS,
    bodyClass: `page-library page-library-${o.kind}`, chrome: 'full', alternates, head: HUB_BOOT + feedLinks(lang),
  });
  return {
    url: o.url,
    html: applySeo(html, {
      lang, url: o.url, title: o.title, description: o.description, alternates, image: o.image, imageWidth: o.imageW, imageHeight: o.imageH,
      type: o.type || 'website', pageType: o.pageType || 'CollectionPage', breadcrumbs: o.breadcrumbs, schema: o.schema || [], replaceJsonLd: true,
    }),
  };
}

// ---------- hub pages ----------
function homePages(ctx, M, O) {
  const { lang, t } = M;
  const other = lang === 'vi' ? 'en' : 'vi';
  const out = [];
  for (let page = 1; page <= M.pages; page++) {
    const url = hubUrl(lang, page);
    const list = M.stream.slice((page - 1) * PER_PAGE, page * PER_PAGE);
    const main = `<h1 class="sr-only">${esc(t.hub.h1)}${page > 1 ? ` — ${esc(t.hub.pageN(page))}` : ''}</h1>
${page === 1 ? featuredHtml(M.featured, lang) : ''}
<div class="lib-cards">${list.map((it) => cardHtml(it, lang, page > 1 ? 'h2' : 'h3')).join('\n')}</div>
${pagerHtml(lang, page, M.pages)}`;
    const alternates = { [lang]: url };
    if (O && O.pages >= page) alternates[other] = hubUrl(other, page);
    out.push(hubPage(ctx, M, {
      kind: 'hub', url, current: page === 1 ? 'home' : null, main, alternates,
      title: page > 1 ? t.hubTitle.replace(' | BackComTrader', '') + ` — ${t.hub.pageN(page)} | BackComTrader` : t.hubTitle, description: page > 1 ? listDescription(`${t.hub.name} · ${t.hub.pageN(page)}/${M.pages}`, list.map((it) => it.title)) : t.hubDesc,
      breadcrumbs: [{ name: t.library, url: hubUrl(lang) }, ...(page > 1 ? [{ name: t.hub.pageN(page), url }] : [])],
      schema: page === 1 ? [itemList(M.books.map((b) => ({ name: b.title, url: bookUrl(lang, b), image: b.cover ? b.cover.src : undefined })), { url, name: t.hub.booksH1 })] : [],
    }));
  }
  return out;
}
const listDesc = (M, h1, n) => M.t.hub.listDesc(h1, n);
function listPage(ctx, M, o) {
  const main = `<h1 class="lib-pagetitle">${esc(o.h1)}</h1>
${o.items.length ? `<div class="lib-cards">${o.items.map((it) => cardHtml(it, M.lang, 'h2')).join('\n')}</div>` : `<p class="lib-emptyline">${esc(M.t.hub.empty)}</p>`}`;
  return hubPage(ctx, M, { kind: o.kind, url: o.url, current: null, main, alternates: o.alternates, title: o.title, description: o.description,
    breadcrumbs: [{ name: M.t.library, url: hubUrl(M.lang) }, { name: o.h1, url: o.url }],
    schema: [itemList(o.items.map((it) => ({ name: it.title, url: it.url })), { url: o.url, name: o.h1 })] });
}
function tagPages(ctx, M, O) {
  const { lang, t } = M;
  const other = lang === 'vi' ? 'en' : 'vi';
  return M.tags.map((g) => {
    const url = tagUrl(lang, g.slug);
    const alternates = { [lang]: url };
    const og = O && (g.bookCat ? O.tags.find((x) => x.bookCat === g.bookCat) : O.tags.find((x) => x.slug === g.slug && !x.bookCat));
    if (og) alternates[other] = tagUrl(other, og.slug);
    return listPage(ctx, M, { kind: 'tag', url, items: g.items, h1: t.hub.tagH(g.label), alternates,
      title: `${g.label} · ${t.hub.name}`, description: listDesc(M, t.hub.tagH(g.label), g.items.length) });
  });
}
function archivePages(ctx, M, O) {
  const { lang, t } = M;
  const other = lang === 'vi' ? 'en' : 'vi';
  const out = [];
  for (const Y of M.archive) {
    const oy = O && O.archive.find((x) => x.y === Y.y);
    const url = archUrl(lang, Y.y);
    out.push(listPage(ctx, M, { kind: 'archive', url, items: Y.items, h1: t.hub.archH(Y.y), alternates: { [lang]: url, ...(oy ? { [other]: archUrl(other, Y.y) } : {}) },
      title: `${t.hub.archTitle(Y.y)} · ${t.hub.name}`, description: listDesc(M, t.hub.archH(Y.y), Y.items.length) }));
    for (const Mo of Y.months) {
      const label = monthYear(Mo.m, Y.y, lang);
      const murl = archUrl(lang, Y.y, Mo.m);
      const om = oy && oy.months.find((x) => x.m === Mo.m);
      out.push(listPage(ctx, M, { kind: 'archive', url: murl, items: Mo.items, h1: t.hub.archH(label), alternates: { [lang]: murl, ...(om ? { [other]: archUrl(other, Y.y, Mo.m) } : {}) },
        title: `${t.hub.archTitle(label)} · ${t.hub.name}`, description: listDesc(M, t.hub.archH(label), Mo.items.length) }));
    }
  }
  return out;
}
function booksPage(ctx, M, catalog) {
  const { lang, t } = M;
  const cats = catalog.categories || {};
  const wpm = catalog.wpm.en;
  const url = `/${lang}/library/books`;
  const lb = (k, vars) => libStr(lang, `books.${k}`, vars); // dictionary library.books.*
  const files = catalog.files || [];
  const externalBooks = catalog.externalBooks || [];
  const groups = [
    ['technical', lb('group.technical')],
    ['trading', lb('group.trading')],
    ['economy', lb('group.economy')]
  ];
  const chaptersTitle = lb('chaptersTitle');
  const filesTitle = lb('filesTitle');
  const externalTitle = lb('externalTitle');
  const searchLabel = lb('searchLabel');
  const openPdf = lb('openPdf');
  const downloadPdf = lb('downloadPdf');
  const downloadDocx = lb('downloadDocx');
  const fileCard = (b) => {
    const base = `/library-files/${b.slug}`;
    return `<article class="lib-file-card" data-catalog-item="${esc([b.title, b.author, searchAlias(b, lang)].filter(Boolean).join(' '))}">
      <a class="lib-file-card__cover" href="${base}.pdf" tabindex="-1" aria-hidden="true"><img src="${base}.webp" alt="" width="320" height="424" loading="lazy" decoding="async"></a>
      <div class="lib-file-card__body">
        <h4 lang="${esc(b.language)}"><a href="${base}.pdf">${esc(b.title)}</a></h4>
        ${b.author ? `<p>${esc(b.author)}</p>` : ''}
        <p class="lib-file-card__meta">${esc(lb('pagesN', { n: fmtNum(b.pages, lang) }))} · ${esc(b.language === 'en' ? lb('langEn') : lb('langVi'))}</p>
        <div class="lib-file-card__actions">
          <a href="${base}.pdf" aria-label="${esc(`${openPdf} · ${b.title}`)}">${ICON.bookOpen}${esc(openPdf)}</a>
          <a href="${base}.pdf" download aria-label="${esc(`${downloadPdf} · ${b.title}`)}">${esc(downloadPdf)}</a>
          ${b.docx ? `<a href="${base}.docx" download aria-label="${esc(`${downloadDocx} · ${b.title}`)}">${esc(downloadDocx)}</a>` : ''}
        </div>
      </div>
    </article>`;
  };
  const sourceBooks = `<ul class="lib-source-books">
${externalBooks.map(({ title, pages, url: href, edition }) => `<li data-catalog-item="${esc(title)}"><a href="${esc(href)}">
    <span class="lib-source-books__title">${esc(title)}</span>
    <small>${[edition, lb('pagesN', { n: fmtNum(pages, lang) })].filter(Boolean).map(esc).join(' · ')}</small>
  </a></li>`).join('\n')}
</ul>`;
  const card = (b) => `<article class="lib-book" data-doc="book:${esc(b.slug)}" data-chs="${b.chapters.length}" data-catalog-item="${esc(`${b.title} ${b.author}`)}">
  <a class="lib-book__link" href="${bookUrl(lang, b)}" tabindex="-1" aria-hidden="true">${cover(b, lang)}</a>
  <div class="lib-book__body">
    <p class="lib-meta"><span class="lib-dot lib-dot--${esc(cats[b.category]?.color || 'accent')}"></span><span>${esc(catLabel(lang, b.category))}</span></p>
    <h3 class="lib-book__title"><a href="${bookUrl(lang, b)}">${esc(b.title)}</a></h3>
    <p class="lib-book__by">${esc(b.author)} · ${b.year}</p>
    <p class="lib-book__stats">${esc(t.chaptersN(b.chapters.length))} · ${fmtDuration(Math.round(b.words / wpm), lang)}</p>
    <div class="lib-prog" data-prog hidden><span></span><em></em></div>
  </div>
</article>`;
  const main = `<header class="lib-catalog-head">
  <h1>${esc(t.hub.booksH1)}</h1>
  <label class="lib-catalog-search" hidden data-catalog-search>${ICON.search}<span class="sr-only">${esc(searchLabel)}</span>
    <input type="search" placeholder="${esc(searchLabel)}" autocomplete="off">
  </label>
  <nav class="lib-catalog-nav" aria-label="${esc(lb('navLabel'))}">
    ${[[files.length, 'lib-pdf-books', filesTitle, ICON.article], [M.books.length, 'lib-chapter-books', chaptersTitle, ICON.book], [externalBooks.length, 'lib-external-reading', externalTitle, ICON.globe]]
      .filter(([count]) => count).map(([count, anchor, title, icon]) => `<a href="#${anchor}">${icon}<span>${esc(title)}</span><small>${count}</small></a>`).join('')}
  </nav>
</header>
<section class="lib-continue" data-continue hidden aria-labelledby="lib-cont-t">
  <div class="lib-sec-head"><h2 id="lib-cont-t">${ICON.clock} ${esc(t.continueReading)}</h2><button type="button" class="lib-link" data-clear-recent>${esc(t.clear)}</button></div>
  <div class="lib-continue__list" data-continue-list></div>
</section>
<p class="lib-catalog-empty" data-catalog-empty role="status" hidden>${esc(lb('noMatch'))}</p>
<!--BCT-EDITORIAL-CATALOG-->
${files.length ? `<section class="lib-catalog-section" data-catalog-section aria-labelledby="lib-pdf-books">
  <div class="lib-sec-head"><h2 id="lib-pdf-books">${ICON.article} ${esc(filesTitle)}</h2></div>
  ${groups.map(([key, label]) => {
    const entries = files.filter((b) => b.category === key);
    return entries.length ? `<section class="lib-catalog-group" data-catalog-group>
      <h3>${esc(label)}</h3><div class="lib-file-grid">${entries.map(fileCard).join('\n')}</div>
    </section>` : '';
  }).join('')}
</section>` : ''}
<section class="lib-catalog-section" data-catalog-section aria-labelledby="lib-chapter-books">
  <div class="lib-sec-head"><h2 id="lib-chapter-books">${ICON.book} ${esc(chaptersTitle)}</h2></div>
  <div class="lib-books">${M.books.map(card).join('\n')}</div>
</section>
${externalBooks.length ? `<section class="lib-catalog-section" data-catalog-section aria-labelledby="lib-external-reading">
  <div class="lib-sec-head"><h2 id="lib-external-reading">${ICON.globe} ${esc(externalTitle)}</h2></div>
  ${sourceBooks}
</section>` : ''}
<section class="lib-about"><h2>${ICON.info} ${esc(t.aboutTitle)}</h2><p>${t.aboutBody}</p>
  <ul class="lib-keys"><li><kbd>←</kbd><kbd>→</kbd> ${esc(t.keyChapter)}</li><li><kbd>T</kbd> ${esc(t.keyToc)}</li><li><kbd>F</kbd> ${esc(t.keyFocus)}</li><li><kbd>/</kbd> ${esc(t.keySearch)}</li></ul></section>`;
  return hubPage(ctx, M, { kind: 'books', url, current: 'books', main, alternates: { vi: '/vi/library/books', en: '/en/library/books' },
    title: `${t.hub.booksTitle} · ${t.hub.name}`, description: t.hub.booksLead,
    breadcrumbs: [{ name: t.library, url: hubUrl(lang) }, { name: t.hub.booksH1, url }],
    schema: [itemList([
      ...files.map((b) => ({ name: b.title, url: `/library-files/${b.slug}.pdf`, image: `/library-files/${b.slug}.webp` })),
      ...M.books.map((b) => ({ name: b.title, url: bookUrl(lang, b), image: b.cover?.src }))
    ], { url, name: t.hub.booksH1 })] });
}
function contactPage(ctx, M) {
  const { lang, t } = M;
  const url = `/${lang}/library/contact`;
  const main = `<h1 class="lib-pagetitle">${esc(t.hub.contactH1)}</h1>
<div class="lib-prose">
  <p>${esc(t.hub.contactLead)}</p>
  <ul class="lib-contact">
    <li><strong>Telegram:</strong> <a href="${CONTACT.telegram}" rel="noopener" target="_blank">${CONTACT.telegram.slice(8)}</a></li>
    <li><strong>Zalo:</strong> <a href="https://zalo.me/0826016666" rel="noopener" target="_blank">zalo.me/0826016666</a></li>
    <li><strong>WhatsApp:</strong> <a href="https://wa.me/qr/7RCHRXO2AWDYB1" rel="noopener" target="_blank">wa.me/qr/7RCHRXO2AWDYB1</a></li>
    <li><strong>Email:</strong> <a href="mailto:backcomtrader.vn@gmail.com">backcomtrader.vn@gmail.com</a></li>
  </ul>
  <p class="lib-muted">${esc(t.hub.contactNote)}</p>
</div>`;
  return hubPage(ctx, M, { kind: 'contact', url, current: 'contact', main, alternates: { vi: '/vi/library/contact', en: '/en/library/contact' },
    title: `${t.hub.contactTitle} · ${t.hub.name}`, description: t.hub.contactLead, pageType: 'ContactPage',
    breadcrumbs: [{ name: t.library, url: hubUrl(lang) }, { name: t.hub.contactH1, url }] });
}

// ---------- book detail (hub layout, "post detail" of the reference + BackComTrader book data) ----------
const firstSentence = (s, max = 150) => { const m = String(s).match(/^.+?[.!?](\s|$)/); const x = (m ? m[0] : String(s)).trim(); return x.length > max ? x.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : x; };
function gutenbergNotice(license, url) {
  const notice = license.text.match(/This eBook is for the use[\s\S]*?before using this eBook\./)?.[0];
  if (!notice) return '';
  const text = esc(notice.replace(/\s+/g, ' ')).replace(
    'Project Gutenberg License',
    `<a href="${esc(url)}">Project Gutenberg License</a>`
  );
  return `<p lang="en">${text}</p>`;
}

function bookDetail(ctx, M, b, catalog, license) {
  const { lang, t } = M;
  const cats = catalog.categories || {};
  const wpm = catalog.wpm.en;
  const mins = Math.round(b.words / wpm);
  const desc = bookDesc(lang, b);
  const url = bookUrl(lang, b);
  const vi = lang === 'vi' && b.vi ? b.vi : null;
  const related = M.items.filter((it) => it.kind === 'book' && it.book !== b).slice(0, 3);
  const tocSub = (c) => (vi && vi.chapters[c.n] ? firstSentence(vi.chapters[c.n]) : stripHtml(c.html).replace(/\s+/g, ' ').slice(0, 120));
  const main = `<div class="lib--book" data-doc="book:${esc(b.slug)}" data-chs="${b.chapters.length}">
  <section class="lib-bk">
    <div class="lib-bk__cover">${cover(b, lang, 'lib-cover--xl')}</div>
    <div class="lib-bk__info">
      <p class="lib-meta"><span class="lib-dot lib-dot--${esc(cats[b.category]?.color || 'accent')}"></span><a href="${tagUrl(lang, M.items.find((it) => it.book === b).tag.slug)}">${esc(catLabel(lang, b.category, ''))}</a><span>${esc(t.publicDomainShort)}</span><span>${esc(t.englishOriginal)}</span></p>
      <h1 class="lib-h1 lib-h1--book">${esc(b.title)}</h1>
      ${b.subtitle ? `<p class="lib-bk__sub">${esc(b.subtitle)}</p>` : ''}
      <p class="lib-bk__by">${esc(t.by)} <strong>${esc(b.author)}</strong> · ${b.year} · <time datetime="${esc(catalog.added || '')}">${esc(hubDate(catalog.added, lang))}</time></p>
      <p class="lib-bk__desc">${esc(desc)}</p>
      <dl class="lib-bk__stats">
        <div><dt>${esc(t.chaptersCap)}</dt><dd>${b.chapters.length}</dd></div>
        <div><dt>${esc(t.wordsCap)}</dt><dd>${fmtNum(b.words, lang)}</dd></div>
        <div><dt>${esc(t.readTime)}</dt><dd>${fmtDuration(mins, lang)}</dd></div>
        <div><dt>${esc(t.progress)}</dt><dd data-book-pct>0%</dd></div>
      </dl>
      <div class="lib-prog lib-prog--lg" data-prog><span></span></div>
      <div class="lib-actions" data-doc="book:${esc(b.slug)}" data-first="${chapterUrl(lang, b, 1)}">
        <a class="lib-btn lib-btn--cta" data-resume href="${chapterUrl(lang, b, 1)}">${ICON.book}<span data-resume-label>${esc(t.startReading)}</span></a>
        <a class="lib-btn" href="#toc">${ICON.list}${esc(t.toc)}</a>
        <button type="button" class="lib-btn lib-btn--ghost" data-reset-book hidden>${ICON.trash}${esc(t.resetProgress)}</button>
      </div>
    </div>
  </section>
  ${vi ? `<section class="lib-card lib-vi" lang="vi" aria-labelledby="vi-t"><h2 class="lib-card__h" id="vi-t"><span class="lib-vi__badge">${esc(t.hub.viBadge)}</span>${esc(t.hub.viIntroH)}</h2><p>${esc(vi.intro)}</p><p class="lib-vi__note">${esc(t.hub.viNote)}</p></section>` : ''}
  <section class="lib-card" id="toc" aria-labelledby="toc-t">
    <h2 class="lib-card__h" id="toc-t">${ICON.list} ${esc(t.toc)} <span class="lib-sec-head__n">${b.chapters.length}</span></h2>
    <ol class="lib-toc">${b.chapters.map((c) => `<li data-ch="${c.n}"><a href="${chapterUrl(lang, b, c.n)}"><span class="lib-toc__n">${String(c.n).padStart(2, '0')}</span><span class="lib-toc__t"><span lang="en">${esc(c.title)}</span><small lang="${vi?.chapters[c.n] ? 'vi' : 'en'}">${esc(tocSub(c))}</small></span><span class="lib-toc__m">${fmtDuration(Math.max(1, Math.round(c.words / wpm)), lang)}</span><span class="lib-toc__s" aria-hidden="true"></span></a></li>`).join('')}</ol>
  </section>
  <section class="lib-card" data-annots hidden aria-labelledby="ann-t">
    <h2 class="lib-card__h" id="ann-t">${ICON.highlight} ${esc(t.yourNotes)}</h2>
    <div data-annots-list></div>
  </section>
  <section class="lib-card lib-card--license" aria-labelledby="lic-t">
    <h2 class="lib-card__h" id="lic-t">${ICON.info} ${esc(t.sourceLicense)}</h2>
    <p>${t.gutenbergAttr(b)}</p>
    ${b.source.credits ? `<p lang="en">${esc(b.source.credits)}</p>` : ''}
    ${b.source.credits ? gutenbergNotice(license, '#gutenberg-license') : ''}
    <details class="lib-license" id="gutenberg-license"><summary>${esc(t.fullLicense)}</summary><pre>${esc(license.text)}</pre></details>
  </section>
  <section class="lib-related" aria-labelledby="rel-t"><h2 class="lib-related__h" id="rel-t">${esc(t.hub.related)}</h2>
    <div class="lib-cards lib-cards--rel">${related.map((it) => cardHtml(it, lang)).join('\n')}</div>
    <p class="lib-allposts"><a href="/${lang}/library">${esc(t.hub.allPosts)} ${ICON.chevR}</a></p>
  </section>
</div>`;
  return hubPage(ctx, M, { kind: 'book', url, current: null, main, alternates: { vi: bookUrl('vi', b), en: bookUrl('en', b) },
    title: t.bookTitle(b), description: desc, type: 'book', pageType: 'ItemPage',
    image: b.cover ? b.cover.src : (b.thumb ? b.thumb.src : undefined), imageW: b.cover ? b.cover.w : b.thumb?.w, imageH: b.cover ? b.cover.h : b.thumb?.h,
    breadcrumbs: [{ name: t.library, url: hubUrl(lang) }, { name: b.title, url }],
    schema: [bookLd({ url, lang, book: { ...b, description: { vi: desc, en: desc, [lang]: desc } }, chapterUrl: (n) => chapterUrl(lang, b, n) })] });
}

// ---------- reader (book chapter or article) ----------
function readerShell(lang, o) {
  const t = trLang(T, lang);
  const i18n = t.reader;
  const tocItems = o.toc.map((c) => `<li data-ch="${esc(c.key)}"${c.current ? ' class="is-current" aria-current="page"' : ''}><a href="${esc(c.href)}"><span class="rd-toc__n">${esc(c.num)}</span><span class="rd-toc__t">${esc(c.title)}</span><span class="rd-toc__s" aria-hidden="true"></span></a></li>`).join('');
  const navBtn = (href, label, sub, dir) => href
    ? `<a class="rd-endnav__a rd-endnav__a--${dir}" href="${esc(href)}" rel="${dir}"><small>${dir === 'prev' ? ICON.chevL : ''}${esc(label)}${dir === 'next' ? ICON.chevR : ''}</small><strong>${esc(sub)}</strong></a>`
    : `<span class="rd-endnav__a rd-endnav__a--${dir} is-off"><small>${esc(label)}</small><strong>${esc(dir === 'next' ? t.reader.theEnd : t.reader.theStart)}</strong></span>`;
  return `<div class="rd" id="rd" data-doc="${esc(o.doc)}" data-ch="${esc(o.chKey)}" data-ch-title="${esc(o.chTitle)}" data-title="${esc(o.docTitle)}"
  data-words="${o.words}" data-words-after="${o.wordsAfter}" data-wpm="${o.wpm}" data-lang="${lang}"
  ${o.searchUrl ? `data-search="${esc(o.searchUrl)}"` : ''} data-base="${esc(o.baseUrl)}" data-doc-url="${esc(o.docUrl)}"
  ${o.prev ? `data-prev="${esc(o.prev.href)}"` : ''} ${o.next ? `data-next="${esc(o.next.href)}"` : ''} data-ch-label="${esc(o.chLabel)}">
  <div class="rd-progress" aria-hidden="true"><span></span></div>
  <header class="rd-bar rd-bar--top">
    <a class="rd-ib" href="${esc(o.docUrl)}" aria-label="${esc(i18n.back)}" title="${esc(i18n.back)}">${ICON.back}</a>
    <button type="button" class="rd-ib" data-act="toc" aria-label="${esc(i18n.toc)} (T)" title="${esc(i18n.toc)} (T)" aria-controls="rd-drawer" aria-expanded="false">${ICON.list}</button>
    <div class="rd-bar__title"><span class="rd-bar__doc">${esc(o.docTitle)}</span><span class="rd-bar__ch">${esc(o.chTitle)}</span></div>
    <button type="button" class="rd-ib" data-act="search" aria-label="${esc(i18n.search)} (/)" title="${esc(i18n.search)} (/)" aria-controls="rd-search" aria-expanded="false">${ICON.search}</button>
    <button type="button" class="rd-ib" data-act="bookmark" aria-label="${esc(i18n.bookmark)} (B)" title="${esc(i18n.bookmark)} (B)" aria-pressed="false">${ICON.bookmark}</button>
    <button type="button" class="rd-ib" data-act="settings" aria-label="${esc(i18n.settings)}" title="${esc(i18n.settings)}" aria-controls="rd-settings" aria-expanded="false">${ICON.type}</button>
    <button type="button" class="rd-ib rd-hide-sm" data-act="focus" aria-label="${esc(i18n.focus)} (F)" title="${esc(i18n.focus)} (F)" aria-pressed="false">${ICON.focus}</button>
  </header>

  <main class="rd-main" id="rd-main">
    <article class="rd-page" id="main" tabindex="-1" lang="${esc(o.textLang)}">
      <header class="rd-head" lang="${lang}">
        <p class="rd-kicker">${o.kicker}</p>
        <h1 class="rd-h1">${esc(o.chTitle)}</h1>
        <p class="rd-meta">${ICON.clock}<span>${fmtDuration(Math.max(1, Math.round(o.words / o.wpm)), lang)}</span><span>·</span><span>${esc(t.wordsN(fmtNum(o.words, lang)))}</span>${o.metaExtra || ''}</p>
      </header>
${o.before || ''}
      <div class="rd-text" id="rd-text">
${o.html}
      </div>
      <nav class="rd-endnav" aria-label="${esc(i18n.chapterNav)}" lang="${lang}">
        ${navBtn(o.prev && o.prev.href, i18n.prev, o.prev && o.prev.title, 'prev')}
        ${navBtn(o.next && o.next.href, i18n.next, o.next && o.next.title, 'next')}
      </nav>
      <p class="rd-attrib" lang="${lang}">${o.attribution}</p>
${o.after || ''}
    </article>
  </main>

  <footer class="rd-bar rd-bar--bottom" lang="${lang}">
    ${o.prev ? `<a class="rd-ib" href="${esc(o.prev.href)}" aria-label="${esc(i18n.prev)} (←)" title="${esc(i18n.prev)} (←)">${ICON.chevL}</a>` : `<span class="rd-ib is-off" aria-hidden="true">${ICON.chevL}</span>`}
    <div class="rd-bar__stat"><span class="rd-pct" data-pct>0%</span><span class="rd-left" data-left></span></div>
    ${o.next ? `<a class="rd-ib" href="${esc(o.next.href)}" aria-label="${esc(i18n.next)} (→)" title="${esc(i18n.next)} (→)">${ICON.chevR}</a>` : `<span class="rd-ib is-off" aria-hidden="true">${ICON.chevR}</span>`}
  </footer>

  <aside class="rd-drawer" id="rd-drawer" aria-label="${esc(i18n.toc)}" hidden>
    <div class="rd-drawer__head">
      <div class="rd-tabs" role="tablist">
        <button type="button" role="tab" class="rd-tab is-on" aria-selected="true" data-tab="toc">${esc(i18n.toc)}</button>
        <button type="button" role="tab" class="rd-tab" aria-selected="false" data-tab="bm">${esc(i18n.bookmarks)} <span data-count-bm></span></button>
        <button type="button" role="tab" class="rd-tab" aria-selected="false" data-tab="hl">${esc(i18n.notes)} <span data-count-hl></span></button>
      </div>
      <button type="button" class="rd-ib" data-close aria-label="${esc(i18n.close)}">${ICON.close}</button>
    </div>
    <div class="rd-drawer__body">
      <div class="rd-pane" data-pane="toc"><p class="rd-pane__doc"><a href="${esc(o.docUrl)}">${esc(o.docTitle)}</a></p><ol class="rd-toc">${tocItems}</ol></div>
      <div class="rd-pane" data-pane="bm" hidden><ul class="rd-annlist" data-list-bm></ul><p class="rd-pane__empty" data-empty-bm>${esc(i18n.noBookmarks)}</p></div>
      <div class="rd-pane" data-pane="hl" hidden><div class="rd-pane__tools"><button type="button" class="rd-mini" data-export>${ICON.copy}${esc(i18n.exportNotes)}</button></div><ul class="rd-annlist" data-list-hl></ul><p class="rd-pane__empty" data-empty-hl>${esc(i18n.noNotes)}</p></div>
    </div>
  </aside>

  <section class="rd-pop rd-settings" id="rd-settings" aria-label="${esc(i18n.settings)}" hidden>
    <div class="rd-pop__head"><h2>${esc(i18n.settings)}</h2><button type="button" class="rd-ib" data-close aria-label="${esc(i18n.close)}">${ICON.close}</button></div>
    <div class="rd-set">
      <span class="rd-set__k">${esc(i18n.theme)}</span>
      <div class="rd-seg rd-seg--theme" role="radiogroup" aria-label="${esc(i18n.theme)}">
        ${['auto', 'light', 'sepia', 'dark'].map((k) => `<button type="button" role="radio" data-set="theme" data-val="${k}" class="rd-swatch rd-swatch--${k}" aria-checked="false"><span></span>${esc(i18n.themes[k])}</button>`).join('')}
      </div>
    </div>
    <div class="rd-set">
      <span class="rd-set__k">${esc(i18n.font)}</span>
      <div class="rd-seg" role="radiogroup" aria-label="${esc(i18n.font)}">
        ${['sans', 'serif', 'mono'].map((k) => `<button type="button" role="radio" data-set="font" data-val="${k}" class="rd-segbtn rd-font--${k}" aria-checked="false">${esc(i18n.fonts[k])}</button>`).join('')}
      </div>
    </div>
    <label class="rd-set"><span class="rd-set__k">${esc(i18n.size)} <output data-out="size"></output></span>
      <span class="rd-range-row"><button type="button" class="rd-step" data-step="size" data-d="-1" aria-label="A-">A</button><input class="rd-range" type="range" min="14" max="28" step="1" data-set="size"><button type="button" class="rd-step rd-step--lg" data-step="size" data-d="1" aria-label="A+">A</button></span></label>
    <label class="rd-set"><span class="rd-set__k">${esc(i18n.lineHeight)} <output data-out="lh"></output></span>
      <input class="rd-range" type="range" min="1.3" max="2.2" step="0.05" data-set="lh"></label>
    <label class="rd-set"><span class="rd-set__k">${esc(i18n.width)} <output data-out="width"></output></span>
      <input class="rd-range" type="range" min="480" max="960" step="20" data-set="width"></label>
    <div class="rd-set">
      <span class="rd-set__k">${esc(i18n.align)}</span>
      <div class="rd-seg" role="radiogroup" aria-label="${esc(i18n.align)}">
        <button type="button" role="radio" data-set="align" data-val="left" class="rd-segbtn" aria-checked="false">${ICON.alignLeft}${esc(i18n.alignLeft)}</button>
        <button type="button" role="radio" data-set="align" data-val="justify" class="rd-segbtn" aria-checked="false">${ICON.alignJustify}${esc(i18n.alignJustify)}</button>
      </div>
    </div>
    <div class="rd-set rd-set--row">
      <label class="rd-toggle"><input type="checkbox" data-set="dim"><span class="rd-toggle__ui"></span>${esc(i18n.focusDim)}</label>
      <button type="button" class="rd-mini" data-reset-settings>${esc(i18n.reset)}</button>
    </div>
    <p class="rd-set__keys">${i18n.keysHelp}</p>
  </section>

  <section class="rd-pop rd-search" id="rd-search" aria-label="${esc(i18n.search)}" hidden>
    <div class="rd-pop__head">
      <label class="rd-search__box">${ICON.search}<input type="search" placeholder="${esc(o.searchUrl ? i18n.searchBook : i18n.searchDoc)}" data-search-q autocomplete="off"></label>
      <button type="button" class="rd-ib" data-close aria-label="${esc(i18n.close)}">${ICON.close}</button>
    </div>
    <p class="rd-search__sum" data-search-sum>${esc(i18n.searchHint)}</p>
    <ol class="rd-search__list" data-search-list></ol>
  </section>

  <div class="rd-selpop" id="rd-selpop" role="toolbar" aria-label="${esc(i18n.highlight)}" hidden>
    ${['yellow', 'green', 'blue', 'pink'].map((c) => `<button type="button" class="rd-selpop__c rd-hl-c--${c}" data-hl="${c}" aria-label="${esc(i18n.highlight)} ${esc(i18n.colors[c])}"></button>`).join('')}
    <span class="rd-selpop__sep"></span>
    <button type="button" class="rd-selpop__b" data-sel="note" title="${esc(i18n.addNote)}">${ICON.note}<span>${esc(i18n.note)}</span></button>
    <button type="button" class="rd-selpop__b" data-sel="copy" title="${esc(i18n.copy)}">${ICON.copy}</button>
    <button type="button" class="rd-selpop__b" data-sel="find" title="${esc(i18n.findInBook)}">${ICON.search}</button>
    <button type="button" class="rd-selpop__b rd-selpop__del" data-sel="delete" title="${esc(i18n.remove)}" hidden>${ICON.trash}</button>
  </div>

  <section class="rd-pop rd-note" id="rd-note" aria-label="${esc(i18n.note)}" hidden>
    <div class="rd-pop__head"><h2>${esc(i18n.note)}</h2><button type="button" class="rd-ib" data-close aria-label="${esc(i18n.close)}">${ICON.close}</button></div>
    <blockquote class="rd-note__q" data-note-quote></blockquote>
    <textarea class="rd-note__ta" rows="5" placeholder="${esc(i18n.notePh)}" data-note-text></textarea>
    <div class="rd-note__actions"><button type="button" class="rd-mini" data-close>${esc(i18n.cancel)}</button><button type="button" class="lib-btn lib-btn--cta lib-btn--sm" data-note-save>${esc(i18n.save)}</button></div>
  </section>

  <div class="rd-zoom" id="rd-zoom" role="dialog" aria-modal="true" aria-label="${esc(i18n.zoom || 'Image')}" hidden>
    <button type="button" class="rd-ib rd-zoom__x" data-zoom-close aria-label="${esc(i18n.close)}">${ICON.close}</button>
    <figure class="rd-zoom__fig"><img alt="" data-zoom-img><figcaption data-zoom-cap></figcaption></figure>
  </div>

  <div class="rd-scrim" data-scrim hidden></div>
  <button type="button" class="rd-focus-exit" data-act="focus" aria-label="${esc(i18n.exitFocus)}">${ICON.close}<span>${esc(i18n.exitFocus)}</span></button>
  <div class="rd-toast" role="status" aria-live="polite" hidden></div>
  <script type="application/json" id="rd-i18n">${JSON.stringify(i18n.js).replace(/</g, '\\u003c')}</script>
</div>`;
}

// Chapter text starts at <h3>; under the page <h1> its headings must start at <h2>. The classes keep the h3 / h4 look (library-reader.css).
const upOne = (html, from, cls) => html.replace(new RegExp(`<h${from}(\\s[^>]*)?>`, 'g'), (m, a = '') => (/class="/.test(a) ? `<h${from - 1}${a.replace('class="', `class="${cls} `)}>` : `<h${from - 1} class="${cls}"${a}>`)).replace(new RegExp(`</h${from}>`, 'g'), `</h${from - 1}>`);
const chapterHeadings = (html) => (/<h2[\s>]/.test(html) ? html : upOne(upOne(html, 3, 'rd-sub'), 4, 'rd-sub4'));
function chapterPage(ctx, lang, book, ch, catalog, license) {
  const t = trLang(T, lang);
  const wpm = catalog.wpm.en;
  const idx = book.chapters.indexOf(ch);
  const prev = book.chapters[idx - 1], next = book.chapters[idx + 1];
  const url = chapterUrl(lang, book, ch.n);
  const wordsAfter = book.chapters.slice(idx + 1).reduce((s, c) => s + c.words, 0);
  const viSum = lang === 'vi' && book.vi && book.vi.chapters[ch.n];
  const before = viSum ? `      <aside class="rd-vi" lang="vi" data-vi-summary>
        <details open><summary><span class="rd-vi__badge">${esc(t.hub.viBadge)}</span><span class="rd-vi__h">${esc(t.hub.viChapterH)}</span></summary>
          <p>${esc(viSum)}</p>
          <p class="rd-vi__note">${esc(t.hub.viNote)}</p>
        </details>
      </aside>` : '';
  const body = readerShell(lang, {
    doc: `book:${book.slug}`, chKey: String(ch.n), chTitle: ch.title, docTitle: book.title, words: ch.words, wordsAfter, wpm,
    chLabel: t.reader.chapterOf(ch.n, book.chapters.length),
    searchUrl: `/library-data/${book.slug}.json`, baseUrl: `/${lang}/library/${book.slug}/`, docUrl: bookUrl(lang, book), textLang: 'en',
    prev: prev && { href: chapterUrl(lang, book, prev.n), title: prev.title },
    next: next && { href: chapterUrl(lang, book, next.n), title: next.title },
    toc: book.chapters.map((c) => ({ key: String(c.n), num: String(c.n).padStart(2, '0'), title: c.title, href: chapterUrl(lang, book, c.n), current: c === ch })),
    kicker: `<a href="${bookUrl(lang, book)}">${esc(book.title)}</a><span>·</span><span>${esc(t.reader.chapterOf(ch.n, book.chapters.length))}</span>`,
    html: chapterHeadings(ch.html), before: before + (book.source.credits ? gutenbergNotice(license, bookUrl(lang, book) + '#gutenberg-license') : ''),
    attribution: t.reader.attribBook(book, lang),
  });
  const title = `${ch.title} · ${book.title} | BackComTrader`;
  const description = viSum ? `${book.title} — ${ch.title}. ${firstSentence(viSum, 120)}` : `${book.title} — ${book.author} (${book.year}). ${ch.title}. ${t.readFree}`;
  const alternates = { vi: chapterUrl('vi', book, ch.n), en: chapterUrl('en', book, ch.n) };
  const html = ctx.renderPage({ lang, url, title, description, body, css: CSS_READER, js: JS_READER, bodyClass: 'page-library page-reader', chrome: 'app', alternates, head: READER_BOOT });
  return {
    url,
    html: applySeo(html, { lang, url, title, description, alternates, type: 'book', pageType: 'WebPage',
      breadcrumbs: [{ name: t.library, url: hubUrl(lang) }, { name: book.title, url: bookUrl(lang, book) }, { name: ch.title, url }],
      schema: [chapterLd({ url, lang, book, chapter: ch, bookUrl: bookUrl(lang, book) })], replaceJsonLd: true }),
  };
}

function articlePage(ctx, lang, M, post, coll, catalog, otherLang, authors) {
  const t = trLang(T, lang);
  const wpm = catalog.wpm[lang] ?? catalog.wpm.en;
  const idx = coll.indexOf(post);
  const prev = coll[idx - 1], next = coll[idx + 1];
  const url = articleUrl(lang, post);
  const alternates = { [lang]: url };
  if (otherLang) alternates[otherLang.lang] = articleUrl(otherLang.lang, otherLang.post);
  // 3 related cards (same topic, the ones after this article, wrapping) + "all posts" (reference post page)
  const rel = [];
  for (let k = 1; k < coll.length && rel.length < 3; k++) rel.push(coll[(idx + k) % coll.length]);
  const relItems = rel.map((p) => M.items.find((it) => it.post === p)).filter(Boolean);
  const after = `<section class="rd-related" lang="${lang}" aria-labelledby="rd-rel-t"><h2 id="rd-rel-t">${esc(t.hub.related)}</h2>
  <div class="lib-cards lib-cards--rel">${relItems.map((it) => cardHtml(it, lang)).join('\n')}</div>
  <p class="lib-allposts"><a href="/${lang}/library">${esc(t.hub.allPosts)} ${ICON.chevR}</a></p></section>`;
  const body = readerShell(lang, {
    doc: `article:${post.slug}`, chKey: post.slug, chTitle: post.title, docTitle: `${t.articles} · ${post.category}`, words: post.words || post.minutes * wpm,
    wordsAfter: 0, wpm, chLabel: post.category,
    searchUrl: null, baseUrl: `/${lang}/library/articles/`, docUrl: tagUrl(lang, post.catKey), textLang: lang,
    prev: prev && { href: articleUrl(lang, prev), title: prev.title },
    next: next && { href: articleUrl(lang, next), title: next.title },
    toc: coll.map((p, i) => ({ key: p.slug, num: String(i + 1).padStart(2, '0'), title: p.title, href: articleUrl(lang, p), current: p === post })),
    kicker: `<a href="/${lang}/library">${esc(t.library)}</a><span>·</span><a href="${tagUrl(lang, post.catKey)}">${esc(post.category)}</a>${post.published ? `<span>·</span><time datetime="${esc(post.published)}">${esc(hubDate(post.published, lang))}</time>` : ''}`,
    html: (post.cover ? `<figure class="rd-cover"><img src="${esc(post.cover)}" alt="" decoding="async"></figure>` : '') + (post.html || ''),
    attribution: t.reader.attribPost(post), after,
  });
  const title = `${post.title} | ${t.library} BackComTrader`;
  const description = post.description || post.title;
  const html = ctx.renderPage({ lang, url, title, description, body, css: CSS_READER, js: JS_READER, bodyClass: 'page-library page-reader', chrome: 'app', alternates,
    head: READER_BOOT });
  const author = authors.find((a) => a.slug === post.author) || 'backcom';
  // The reader page is a second view of a blog article. It stays crawlable (no noindex) but declares the original blog URL
  // as canonical, so search engines consolidate both URLs on the blog article. hreflang mirrors the canonical's own set
  // (the blog article's alternates), og:url follows the canonical, and the Markdown twin is left to the blog page.
  const canon = canonicalOf(post);
  const seoAlternates = canon ? blogAlternates(post, canon) : alternates;
  const node = articleLd({ type: 'Article', url, lang, headline: post.title, description, image: post.cover, datePublished: post.published, dateModified: post.updated, author, section: post.category, wordCount: post.words });
  if (canon) Object.assign(node, { url: absUrl(canon), mainEntityOfPage: absUrl(canon) });
  let out = applySeo(html, { lang, url, title, description, alternates: seoAlternates, markdownTwin: false, type: 'article', pageType: 'WebPage',
    published: post.published, modified: post.updated, section: post.category, image: post.cover,
    breadcrumbs: [{ name: t.library, url: hubUrl(lang) }, { name: post.category, url: tagUrl(lang, post.catKey) }, canon ? { name: post.title } : { name: post.title, url }], // last crumb has no item when canonical is the blog URL
    schema: [node], replaceJsonLd: true });
  if (canon) {
    const from = esc(absUrl(url)), to = esc(absUrl(canon));
    out = out.replace(`<link rel="canonical" href="${from}">`, `<link rel="canonical" href="${to}">`)
      .replace(`<meta property="og:url" content="${from}">`, `<meta property="og:url" content="${to}">`);
  }
  return { url, html: out };
}
/** Original blog URL of a post ("/vi/<slug>"), or null when the post has no usable one. */
const canonicalOf = (post) => (typeof post.url === 'string' && /^\/(vi|en)\/[^?#\s]+$/.test(post.url) && post.url.startsWith(`/${post.lang || post.url.slice(1, 3)}/`) ? post.url : null);
/** hreflang set of the canonical blog article: its own alternates (vi/en paths), always including itself. */
function blogAlternates(post, canon) {
  const lang = canon.slice(1, 3);
  const out = { [lang]: canon };
  for (const [l, p] of Object.entries(post.alternates || {})) if ((l === 'vi' || l === 'en') && l !== lang && typeof p === 'string' && /^\/(vi|en)\//.test(p)) out[l] = p;
  return out;
}

export default async function library(ctx) {
  const root = ctx.root;
  const catalog = readJSON(join(root, 'src/data/library/catalog.json'), { order: [], categories: {}, wpm: { en: 230, vi: 210 } });
  const license = readJSON(join(root, 'src/data/library/gutenberg-license.json'), { text: '' });
  const books = loadBooks(root, catalog);
  const pages = [];
  const models = {};
  for (const lang of ctx.langs) {
    const M = buildModel(lang, books, loadPosts(root, lang), catalog);
    M.sidebar = sidebarHtml(M, catalog);
    models[lang] = M;
  }

  // Search index for "search inside book" (plain text per chapter), language independent.
  for (const b of books) {
    pages.push({ url: `/library-data/${b.slug}.json`, html: JSON.stringify({ slug: b.slug, title: b.title,
      chapters: b.chapters.map((c) => ({ n: c.n, title: c.title, text: stripHtml(c.html) })) }) });
  }

  for (const lang of ctx.langs) {
    const M = models[lang];
    const O = models[ctx.langs.find((l) => l !== lang)];
    const authors = readJSON(join(root, 'src/data', lang, 'authors.json'), []);
    pages.push(...homePages(ctx, M, O), ...tagPages(ctx, M, O), ...archivePages(ctx, M, O), booksPage(ctx, M, catalog), contactPage(ctx, M));
    for (const b of books) {
      pages.push(bookDetail(ctx, M, b, catalog, license));
      for (const c of b.chapters) pages.push(chapterPage(ctx, lang, b, c, catalog, license));
    }
    // Articles: collections by topic, reading order newest -> oldest.
    const byCat = new Map();
    for (const p of M.posts) { const k = p.catKey; if (!byCat.has(k)) byCat.set(k, []); byCat.get(k).push(p); }
    const other = ctx.langs.find((l) => l !== lang);
    for (const coll of byCat.values()) {
      for (const p of coll) {
        let otherLang = null;
        const altPath = p.alternates && p.alternates[other];
        if (altPath && O) {
          const op = O.posts.find((x) => x.url === altPath || altPath.endsWith('/' + x.slug));
          if (op) otherLang = { lang: other, post: op };
        }
        pages.push(articlePage(ctx, lang, M, p, coll, catalog, otherLang, Array.isArray(authors) ? authors : []));
      }
    }
  }
  return pages;
}
