// T5b-blog: blog index, category and author listing templates.
// Layout v3 "magazine" (docs/brand/LAYOUT-V3.md §12.7, 2026-12-02): centred display hero with a search instrument and a
// Muse scene, category tabs as a chip cloud, a cover-plate lead story over a numbered "editor's picks" rail, a mixed feed
// (two large cards, then an index list S10) beside a sticky rail, and a bento of topics. Every hook the client and the
// parity suite rely on is unchanged: [data-feat] a.bcb-feat / a.bcb-row, [data-grid] a.bcx-card, [data-pager] .bcb-pg,
// .bcb-chip[data-mkt], .bcb-stats, aside.bcb-side, #bcb-boot.
import { esc, dec, t2h, I, S, AVATARS, fmtDot, coverAttrs } from './_shared.mjs';
import { excerptOf } from './_data.mjs';
import { adSlot, authorBio } from './_article.mjs';
import { tr as trLang, langView } from '../../lib/i18n.mjs';
import { uiTree, tpl } from '../../lib/ui-tree.mjs';

export default async () => [];

export const PER = { index: 9, cat: 10, author: 12 };

// Author archives: 12 per page, but the source caps the page count (authors.json totalPages, crawled 2026-12-01) and puts
// every remaining post on the last page (VI mrdat 65 = 12,12,12,12,17; EN bermouth 92 = 12,12,12,12,44). Unpaginated
// authors (backcom, jack) show everything on one page.
export function authorSlices(blog, a) {
  const list = blog.authorPosts(a.slug);
  if (a.paginated === false || !list.length) return [list];
  let pages = Math.max(1, Math.ceil(list.length / PER.author));
  if (Number(a.totalPages) > 0) pages = Math.min(pages, Number(a.totalPages));
  return Array.from({ length: pages }, (_, i) => list.slice(i * PER.author, i === pages - 1 ? undefined : (i + 1) * PER.author));
}
// wording: src/data/<code>/ui-misc.json "blog.k.*" / "blog.i.*" (any language falls back to English)
const LATEST = langView((lang) => uiTree(lang, 'blog.k').latest, 'blog.LATEST');
// v3 section kickers ("01 / Eyebrow") and small labels
export const K = langView((lang) => { const k = uiTree(lang, 'blog.k'); return { ...k, topicsN: (n) => tpl(k.topicsN, { n }) }; }, 'blog.K');
const BI = (lang) => uiTree(lang, 'blog.i');
const kicker = (n, label) => `<p class="v3-kicker bcb-kicker"><span class="v3-kicker__n">${String(n).padStart(2, '0')} /</span>${esc(label)}</p>`;
const M3 = (name, size = 256) => `/assets/img/icons3d/${name}${size === 256 ? '-256' : ''}.webp`;

// xl:6-col grid spans used by the source for n cards (first card also spans both sm columns when n is odd)
export function spans(n) {
  const out = Array.from({ length: n }, () => 2);
  if (n % 3 === 2) { out[0] = 3; out[1] = 3; } else if (n % 3 === 1) { if (n >= 4) out.fill(3, 0, 4); else out[0] = 6; }
  return out.map((x, i) => `bcx-x${x}${i === 0 && n % 2 === 1 ? ' bcx-sm2' : ''}`);
}

// Upgrade pass (docs/brand/UPGRADE-GUIDE.md "Feature icons", docs/brand/muse/MAPPING.md): topic and market categories show
// the Muse 3D icon in their 40px+ icon slots (topic tiles, category hero). Broker categories keep their own logo/icon.
const MUSE_CAT = {
  'kien-thuc': 'academy', knowledge: 'academy', 'phan-tich-ky-thuat': 'candlestick', 'technical-analysis': 'candlestick',
  'phan-tich-co-ban': 'economic-calendar', 'fundamental-analysis': 'economic-calendar', 'chien-luoc': 'chart-tool', strategies: 'chart-tool',
  'quan-ly-von': 'security', 'risk-psychology': 'security', 'bot-cong-cu': 'ea-bot', 'bots-tools': 'ea-bot', 'danh-gia-san': 'brokers', reviews: 'brokers',
  'huong-dan': 'blog', guides: 'blog', 'hoan-phi': 'rebate', rebates: 'rebate', 'trade-quy': 'trophy', 'prop-trading': 'trophy', forex: 'forex', crypto: 'crypto',
};
const catIcon = (c, svg, px) => (MUSE_CAT[c.slug] ? `<img src="/assets/img/icons3d/bc-ic-${MUSE_CAT[c.slug]}-256.webp" alt="" width="${px}" height="${px}" loading="lazy" decoding="async" class="bcb-muse">` : svg || '');

const catChip = (c) => (c ?`<span class="bcx-card-cat"><span aria-hidden="true" class="bcx-dot" style="background:${esc(c.dot || c.color)}"></span>${t2h(c.label)}</span>` : '');

function editorGroup(post) {
 if (post.series === 'free-chart') return post.seriesGroup;
 const title = dec(post.title);
 if (post.seriesGroup === 'rebates' || post.seriesGroup === 'reports' || post.category === 'quan-ly-von') return 'reports';
 if (/\b(?:EA|MQL[45]|VPS|backtest)\b/i.test(title) || ['testing', 'vps'].includes(post.seriesGroup)) return 'automation';
 if (/chỉ báo|\bindicator\b/i.test(title)) return 'indicators';
 if (post.seriesGroup === 'tools') return 'automation';
 if (post.seriesGroup === 'charts' || post.category === 'phan-tich-ky-thuat') return 'charts';
 if (['orders', 'basics'].includes(post.seriesGroup) || post.category === 'kien-thuc') return 'orders';
 return 'setup';
}

export function gridCard(blog, p, cls = '', noCat = false, filterable = false) {
  const s = S[blog.lang];
  const c = noCat ? null : blog.primaryCat(p);
  const filterData = filterable
    ? ` data-editor-item data-editor-text="${esc(dec([p.title, p.description, ...p.tags].filter(Boolean).join(' ')))}" data-editor-date="${esc(p.publishedAt || p.published || '')}" data-editor-group="${esc(editorGroup(p))}"`
    : '';
  return `<a href="/${blog.lang}/${esc(p.slug)}" class="bcx-card bcx-card--grid bc-spot ${cls}"${filterData}>
<img ${coverAttrs(p, 'auto, (max-width:639px) 112px, (max-width:1023px) calc(50vw - 34px), 418px')} alt="${esc(p.coverAlt || p.title)}" width="1920" height="1080" loading="lazy" fetchpriority="low" decoding="async" class="bcx-card-img">
<span class="bcx-card-body"><span class="bcx-card-meta">${c ? `${catChip(c)}<span aria-hidden="true">·</span>` : ''}<span>${fmtDot(p.published)}</span></span>
<h3 class="bcx-card-title">${t2h(p.title)}</h3>
<p class="bcx-card-ex">${t2h(excerptOf(p, 18))}</p>
<span class="bcx-card-min">${I.clock('bcp-ic14')}${p.listMinutes} ${esc(s.minRead)}</span></span><span aria-hidden="true" class="bcx-card-go">${I.arrowR('bcp-ic18')}</span></a>`;
}

// v3 lead story: a cover plate (cover in an inset, copy on the frame) with a display title and a "read" pill
function featCard(blog, p, pill) {
  const s = S[blog.lang];
  return `<a href="/${blog.lang}/${esc(p.slug)}" class="bcb-feat bc-spot">
<span class="bcb-feat-img"><img ${coverAttrs(p, '(max-width:639px) calc(100vw - 52px), (max-width:1023px) calc(100vw - 72px), (max-width:1439px) 54vw, 760px')} alt="${esc(p.coverAlt || p.title)}" width="1920" height="1080" loading="lazy" decoding="async"></span>
<span class="bcb-feat-body"><span class="bcb-feat-meta"><span class="bcb-pill">${t2h(pill)}</span><span>${fmtDot(p.published)}</span><span aria-hidden="true">•</span><span>${p.listMinutes} ${esc(s.minRead)}</span></span>
<h3 class="bcb-feat-title">${t2h(p.title)}</h3>
<p class="bcb-feat-ex">${t2h(excerptOf(p, 24))}</p>
<span class="bcb-feat-go">${esc(K[blog.lang].read)}${I.arrowR('bcp-ic16')}</span></span></a>`;
}

function rowCard(blog, p, noCat = false) {
  const s = S[blog.lang];
  const c = noCat ? null : blog.primaryCat(p);
  return `<a href="/${blog.lang}/${esc(p.slug)}" class="bcb-row">
<img ${coverAttrs(p, 'auto, (max-width:639px) 112px, 128px')} alt="${esc(p.coverAlt || p.title)}" width="1920" height="1080" loading="lazy" fetchpriority="low" decoding="async">
<span class="bcb-row-body">${c ? `<span class="bcb-row-cat"><span aria-hidden="true" class="bcx-dot" style="background:${esc(c.dot || c.color)}"></span>${t2h(c.label)}</span>` : ''}
<h3 class="bcb-row-title">${t2h(p.title)}</h3>
<span class="bcb-row-ex">${t2h(excerptOf(p, 18))}</span>
<span class="bcb-row-date">${fmtDot(p.published)} · ${p.listMinutes} ${esc(s.minRead)}</span></span></a>`;
}

// lead story + numbered picks rail (the rows are numbered 01-03 by a CSS counter)
function featRow(blog, feat, rows, { pill, title, date, noCat = false }) {
  if (!feat) return '';
  return `<div class="bcb-featrow">${featCard(blog, feat, pill)}${rows.length ? `<section class="bcb-side-list">
<div class="bcb-side-head"><span class="bcb-side-k">${esc(K[blog.lang].picks)}</span><h2 class="bcb-side-h">${t2h(title)}</h2>${date ? `<span class="bcb-side-date"><span aria-hidden="true" class="bcx-dot" style="background:var(--color-accent)"></span>${date}</span>` : ''}</div>
<div class="bcb-rows">${rows.map((p) => rowCard(blog, p, noCat)).join('')}</div></section>` : ''}</div>`;
}

export function pager(cur, total, href) {
  if (total <= 1) return '';
  const nums = [];
  const push = (n) => nums.push(n);
  // WordPress paginate_links(mid_size=2? end_size=1) shape: 1 2 3 … 30 ›
  const win = new Set([1, total, cur - 1, cur, cur + 1, cur + 2, cur - 2].filter((n) => n >= 1 && n <= total));
  if (cur <= 3) [1, 2, 3].forEach((n) => n <= total && win.add(n));
  let last = 0;
  for (const n of [...win].sort((a, b) => a - b)) { if (last && n - last > 1) push('…'); push(n); last = n; }
  const cls = 'bcb-pg';
  const item = (n) => (n === '…' ? `<span class="${cls} bcb-pg--dots">…</span>` : n === cur ? `<span aria-current="page" class="${cls} is-cur">${n}</span>` : `<a class="${cls}" href="${esc(href(n))}">${n}</a>`);
  return `<nav class="bcb-pager">${cur > 1 ? `<a class="${cls}" href="${esc(href(cur - 1))}">‹</a>` : ''}${nums.map(item).join('')}${cur < total ? `<a class="${cls}" href="${esc(href(cur + 1))}">›</a>` : ''}</nav>`;
}

function searchForm(blog, extraCls = '') {
  const { t, lang } = blog;
  return `<form class="bcb-search ${extraCls}" data-md-skip role="search" action="/${lang}/blog" method="get" data-blog-search>
<span class="bcb-search-ic">${I.search('bcp-ic18')}</span>
<input type="text" placeholder="${esc(t.searchPh)}" autocomplete="off" aria-label="${esc(t.searchPh)}" name="q" value="">
<button type="submit">${t2h(t.searchBtn)}</button></form>`;
}

// chip nav (3 groups). ctx: { kind: 'index'|'cat', cat }
function chips(blog, ctx) {
  const { t, tax, lang } = blog;
  const cats = tax.order.map((s) => tax.cats[s]).filter(Boolean);
  const count = (slug) => blog.catPosts(slug).length;
  const mk = (p) => p.param;
  const cur = ctx.cat;
  const groups = [[], [], []];
  const market = cats.filter((c) => c.group === 'market');
  const topic = cats.filter((c) => c.group === 'topic');
  const broker = cats.filter((c) => c.group === 'broker');
  const chip = ({ href, label, n, dot, current, nofollow, data = '' }) => `<a href="${esc(href)}"${current ? ' aria-current="page"' : ''}${nofollow ? ' rel="nofollow"' : ''} class="bcb-chip${current ? ' is-cur' : ''}"${data}>${dot ? `<span aria-hidden="true" class="bcx-dot" style="background:${esc(dot)}"></span>` : ''}${t2h(label)}${n == null ? '' : `<span class="bcb-chip-n">${n}</span>`}</a>`;
  const mp = trLang(S, lang).mktParam;
  const inter = (a, b) => blog.catPosts(a).filter((p) => blog.inCat(p, b)).length;
  if (!cur || cur.group === 'broker') {
    groups[0].push(chip({ href: `/${lang}/blog`, label: t.allLabel, n: blog.all.length, current: !cur && !ctx.extraTopics?.some((entry) => entry.current) }));
    for (const c of market) groups[0].push(chip({ href: `/${lang}/blog/${c.slug}`, label: c.label, n: count(c.slug) }));
    for (const c of topic) groups[1].push(chip({ href: `/${lang}/blog/${c.slug}`, label: c.label, n: count(c.slug), dot: c.dot || c.color }));
  } else if (cur.group === 'topic') {
    groups[0].push(chip({ href: `/${lang}/blog/${cur.slug}`, label: t.allLabel, n: count(cur.slug), current: true, data: ' data-mkt=""' }));
    for (const c of market) groups[0].push(chip({ href: `/${lang}/blog/${cur.slug}?${mp}=${c.slug}`, label: c.label, n: inter(cur.slug, c.slug), nofollow: true, data: ` data-mkt="${c.slug}"` }));
    for (const c of topic) groups[1].push(chip({ href: `/${lang}/blog/${c.slug}`, label: c.label, n: count(c.slug), dot: c.dot || c.color, current: c.slug === cur.slug }));
  } else { // market page
    groups[0].push(chip({ href: `/${lang}/blog`, label: t.allLabel, n: blog.all.length }));
    for (const c of market) groups[0].push(chip({ href: `/${lang}/blog/${c.slug}`, label: c.label, n: count(c.slug), current: c.slug === cur.slug }));
    for (const c of topic) groups[1].push(chip({ href: `/${lang}/blog/${c.slug}?${mp}=${cur.slug}`, label: c.label, n: inter(c.slug, cur.slug), dot: c.dot || c.color, nofollow: true }));
  }
  for (const entry of ctx.extraTopics || []) groups[1].push(chip(entry));
  for (const c of broker) groups[2].push(chip({ href: `/${lang}/blog/${c.slug}`, label: c.label, n: count(c.slug), current: cur && c.slug === cur.slug }));
  void mk;
  return `<nav aria-label="${esc(t.chipsAria)}" class="bcb-chips">${groups.map((g, i) => `<div class="bcb-chips-g"><span class="bcb-chips-l">${t2h(t.groups[i] || '')}</span><div class="bcb-chips-row">${g.join('')}</div></div>`).join('')}</nav>`;
}

function sidebar(blog, trackId) {
  const { t } = blog;
  return `<aside class="bcb-side"><div class="bcp-app bcb-app"><img src="${M3('bc-ic-app')}" alt="" width="72" height="72" loading="lazy" decoding="async" class="bcb-app-ic"><p class="bcp-kicker bcp-kicker--plain">${t2h(t.app.kicker)}</p><h4 class="bcp-app-t">${t2h(t.app.title)}</h4><p class="bcp-app-d">${t2h(t.app.desc)}</p>
<a href="${esc(t.app.href)}" target="_blank" rel="noopener" data-track="cta_click" data-track-id="blog_app" class="bc-cta bcp-app-btn">${t2h(t.app.cta)}${I.arrowR('bcp-ic16')}</a></div>${adSlot(t, blog.lang, trackId)}</aside>`;
}

// topics as an asymmetric bento: two feature tiles (7/5) over rows of four
export function topicTiles(blog, title, entries, { extraHead = '', guides = false } = {}) {
  const { t } = blog;
  return `<section class="bcb-topics${guides ? ' bcb-topics--guides' : ''}">${extraHead}<h2 class="bcb-h2">${t2h(title)}</h2><div class="bcb-topics-grid">${entries.map((entry, i) => {
    const size = i < 2 ? 96 : 48;
    const icon = entry.muse
      ? `<img src="${M3('bc-ic-' + entry.muse)}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async" class="bcb-muse">`
      : catIcon(entry, entry.icon, size);
    return `<a href="${esc(entry.href)}" class="bcb-topic${i < 2 ? ' bcb-topic--lg' : ''}" style="--fc1:${esc(entry.color || 'var(--color-accent)')}">
<span aria-hidden="true" class="bcb-topic-ic">${icon}</span>
<span class="bcb-topic-hd"><h3>${t2h(entry.label)}</h3><span>${esc((t.countTpl || '{n}').replace('{n}', entry.n))}</span></span>
<span class="bcb-topic-d">${t2h(entry.cardDesc || '')}</span>
<span class="bcb-topic-go">${t2h(t.viewCat)}${I.arrowR('bcp-ic14')}</span></a>`;
  }).join('')}</div></section>`;
}

function topicsSection(blog, extraTopics) {
  const { t, tax, lang } = blog;
  const entries = tax.order.map((s) => tax.cats[s]).filter((c) => c && c.group === 'topic')
    .map((c) => ({ ...c, href: `/${lang}/blog/${c.slug}`, n: blog.catPosts(c.slug).length }));
  return topicTiles(blog, t.topicsTitle, [...entries, ...extraTopics], { extraHead: kicker(3, trLang(K, lang).topics) });
}

// hero backdrop: gold wash + dot field + a low-contrast Muse scene with pointer parallax (blog.js, [data-v3-parallax])
function scene(main = 'bc-hero-library', a = 'bc-ic-blog', b = 'bc-ic-academy') {
  const responsive = main === 'bc-hero-library' ? ` srcset="/assets/img/icons3d/bc-hero-library-768.webp 768w, /assets/img/icons3d/bc-hero-library-1024.webp 1024w, ${M3(main, 512)} 1536w" sizes="(max-width: 639px) 250px, (max-width: 1023.98px) 92vw, min(640px, 46vw)"` : '';
  return `<div aria-hidden="true" class="bcb-scene" data-v3-parallax><span class="bcb-scene-glow"></span><span class="bcb-scene-dots"></span>
<img src="${M3(main, 512)}"${responsive} alt="" width="1536" height="1024" fetchpriority="high" decoding="async" class="bcb-scene-main" data-v3-depth="0.6">
<img src="${M3(a)}" alt="" width="256" height="256" decoding="async" class="bcb-scene-a" data-v3-depth="1.2">
<img src="${M3(b)}" alt="" width="256" height="256" decoding="async" class="bcb-scene-b" data-v3-depth="1.6"></div>`;
}

function mainList(blog, title, pageLabel, list, pagerHtml, extraHead = '', noCat = false, n = 2, filterable = false) {
  const sp = spans(list.length);
  return `<div class="bcb-main">${kicker(n, K[blog.lang].feed)}<div class="bcb-main-head"><h2 class="bcb-h2" data-list-title>${t2h(title)}</h2>${pageLabel ? `<span class="bcb-pagelabel" data-page-label>${esc(pageLabel)}</span>` : ''}</div>${extraHead}
<div class="bcb-grid" data-grid${filterable ? ' data-editor-results' : ''}>${list.map((p, i) => gridCard(blog, p, sp[i], noCat, filterable)).join('')}</div>
<div data-pager>${pagerHtml}</div></div>`;
}

const maxDate = (list) => list.reduce((m, p) => (String(p.published || '') > m ? String(p.published) : m), '');

// client bootstrap data for search / ?pg= / ?thi-truong= (rendered by assets/js/pages/blog.js)
function boot(blog, cfg) {
  return `<script type="application/json" id="bcb-boot">${JSON.stringify({ lang: blog.lang, ...cfg }).replace(/</g, '\\u003c')}</script>`;
}

// ---------------------------------------------------------------- index
export function renderIndex(blog, page = 1, extraTopics = []) {
  const { t, lang, tax } = blog;
  const all = blog.all;
  const total = Math.max(1, Math.ceil(all.length / PER.index));
  const nTopics = tax.order.filter((s) => tax.cats[s] && tax.cats[s].group === 'topic').length + extraTopics.length;
  const facts = `<ul class="bcb-facts" data-md-skip><li><b>${esc(String(all.length))}</b> ${esc((t.postsTpl || '{n}').replace('{n}', '').trim())}</li><li>${esc(trLang(K, lang).topicsN(nTopics))}</li><li>${esc((t.updatedTpl || '{d}').replace('{d}', fmtDot(maxDate(all))))}</li></ul>`;
  const head = `<header class="bcb-hero bcb-head bcb-head--index">${scene()}<div class="bcb-hero-in">
<nav class="bcb-crumb" aria-label="Breadcrumb"><a href="/${lang}">${t2h(t.home)}</a><span aria-hidden="true">›</span><span class="bcb-crumb-cur">${t2h(t.blogName)}</span></nav>
<h1 class="bcb-h1">${t2h(t.h1Lead)} <span class="v3-gold">${t2h(t.h1Accent)}</span></h1>
<p class="bcb-sub">${t2h(t.sub)}</p>
<div class="bcb-searchcard">${searchForm(blog)}${t.suggestions && t.suggestions.length ? `<div class="bcb-suggest" data-md-skip><span>${t2h(t.suggestLabel)}</span>${t.suggestions.map((x) => `<a href="${esc(x.href)}" rel="nofollow">${t2h(x.label)}</a>`).join('')}</div>` : ''}${facts}</div></div></header>`;
  let feat = '';
  let list;
  let title;
  if (page === 1) {
    const [f, ...rest] = all;
    const rows = rest.slice(0, 3);
    list = rest.slice(3, PER.index - 1);
    const c = f ? blog.primaryCat(f) : null;
    feat = featRow(blog, f, rows, { pill: c ? c.label : '', title: t.updatedTitle, date: rows[0] ? fmtDot(rows[0].published) : '' });
    title = t.latestTitle;
  } else {
    list = all.slice((page - 1) * PER.index, page * PER.index);
    title = t.allPostsTitle || t.latestTitle;
  }
  const href = (n) => (n === 1 ? `/${lang}/blog` : `/${lang}/blog?pg=${n}`);
  const body = `<main id="main" tabindex="-1" class="bcb-mainwrap bcb-v3">${head}<div class="bcb-wrap bcb-wrap--index" data-blog-list="index">
${chips(blog, { extraTopics })}
<!--BCT-EDITORIAL-CATALOG-->
<div data-feat>${feat ? `${kicker(1, trLang(K, lang).feat)}${feat}` : ''}</div>
<div class="bcb-layout">${mainList(blog, title, (t.pageTpl || '').replace('{n}', page).replace('{t}', total), list, pager(page, total, href))}${sidebar(blog, 'blog_archive_ad')}</div>
${topicsSection(blog, extraTopics)}
</div>${boot(blog, { kind: 'index', base: `/${lang}/blog`, per: PER.index, t: { latest: t.latestTitle, all: t.allPostsTitle, pageTpl: t.pageTpl, updated: t.updatedTitle, results: BI(lang).results, resultsFor: trLang(S, lang).results, postsTpl: t.postsTpl, empty: trLang(S, lang).noResults, minRead: trLang(S, lang).minRead, notFound: trLang(S, lang).notFound, read: trLang(K, lang).read } })}</main>`;
  return { url: `/${lang}/blog`, body, posts: page === 1 ? all.slice(0, PER.index) : list, total };
}

// ---------------------------------------------------------------- category
export function renderCategory(blog, cat, page = 1, { extraTopics = [], guideTiles = '' } = {}) {
  const { t, lang } = blog;
  const list = blog.catPosts(cat.slug);
  const per = PER.cat;
  const total = Math.max(1, Math.ceil(list.length / per));
  const slice = list.slice((page - 1) * per, page * per);
  const [f, ...rest] = slice;
  const rows = rest.slice(0, 3);
  const grid = rest.slice(3);
  const head = `<header class="bcb-hero bcb-hero--cat bcb-head bcb-head--card">${scene(MUSE_CAT[cat.slug] ? `bc-ic-${MUSE_CAT[cat.slug]}` : 'bc-hero-library', 'bc-ic-blog', 'bc-ic-coins')}<div class="bcb-hero-in">
<span class="bcb-crumb"><a href="/${lang}/blog">${t2h(t.crumbBlog)}</a><span aria-hidden="true">›</span><span class="bcb-crumb-cur">${t2h(cat.h1 || cat.label)}</span></span>
<div class="bcb-titlerow"><span aria-hidden="true" class="bcb-cat-ic" style="--fc1:${esc(cat.heroColor || cat.color)}">${catIcon(cat, cat.heroIcon || cat.icon, 96)}</span><h1 class="bcb-h1">${t2h(cat.h1 || cat.label)}</h1></div>
<div class="bcb-sub">${cat.heroHtml || ''}</div>
<div class="bcb-stats"><span data-stat-count>${esc((t.postsTpl || '{n}').replace('{n}', list.length))}</span><span>${esc((t.updatedTpl || '{d}').replace('{d}', fmtDot(maxDate(list))))}</span></div>
<div class="bcb-searchcard bcb-searchcard--slim">${searchForm(blog)}</div></div></header>`;
  const pill = page === 1 ? trLang(LATEST, lang) : fmtDot(f && f.published);
  const href = (n) => (n === 1 ? `/${lang}/blog/${cat.slug}` : `/${lang}/blog/${cat.slug}/page/${n}`);
  const url = href(page);
  const body = `<main id="main" tabindex="-1" class="bcb-mainwrap bcb-v3">${head}<div class="bcb-wrap" data-blog-list="cat">
${chips(blog, { cat, extraTopics })}
<div data-feat>${f ? kicker(1, trLang(K, lang).feat) : ''}${featRow(blog, f, rows, { pill, title: t.catUpdatedTitle, date: '', noCat: true })}</div>
${guideTiles}
<div class="bcb-layout">${mainList(blog, cat.allTitle, (t.pageTpl || '').replace('{n}', page).replace('{t}', total), grid, pager(page, total, href), '', true)}${sidebar(blog, 'blog_archive_ad')}</div>
</div>${boot(blog, { kind: 'cat', cat: cat.slug, group: cat.group, base: `/${lang}/blog/${cat.slug}`, page, per, t: { pageTpl: t.pageTpl, latest: trLang(LATEST, lang), postsTpl: t.postsTpl, minRead: trLang(S, lang).minRead, notFound: trLang(S, lang).notFound, read: trLang(K, lang).read, feat: trLang(K, lang).feat, picks: trLang(K, lang).picks } })}</main>`;
  return { url, body, posts: slice, total };
}

export function renderEditorialArchive(blog, options) {
  const { lang, t } = blog;
  const { title, description, parent, posts, pageLabel, pagination = '', extraTopics, topicMenu = '', controls = '', empty = '' } = options;
  const icon = parent ? 'academy' : 'economic-calendar';
  const header = `<header class="bcb-hero bcb-hero--cat bcb-head bcb-head--card">${scene(`bc-ic-${icon}`, 'bc-ic-blog', 'bc-ic-coins')}<div class="bcb-hero-in">
<nav class="bcb-crumb" aria-label="${BI(lang).crumbAria}"><a href="/${lang}/blog">${t2h(t.crumbBlog)}</a><span aria-hidden="true">›</span>${parent ? `<a href="${esc(parent.url)}">${t2h(parent.title)}</a><span aria-hidden="true">›</span>` : ''}<span class="bcb-crumb-cur">${t2h(title)}</span></nav>
<div class="bcb-titlerow"><span class="bcb-cat-ic" aria-hidden="true"><img class="bcb-muse" src="${M3('bc-ic-' + icon)}" alt="" width="96" height="96"></span><h1 class="bcb-h1">${t2h(title)}</h1></div>
<p class="bcb-sub">${t2h(description)}</p>
${parent ? '' : `<div class="bcb-searchcard bcb-searchcard--slim">${searchForm(blog)}</div>`}</div></header>`;
  const heading = parent ? t.allPostsTitle : t.latestTitle;
  const list = mainList(blog, heading, pageLabel, posts, pagination, controls, false, 1, Boolean(controls));
  return `<main id="main" tabindex="-1" class="bcb-mainwrap bcb-v3">${header}<div class="bcb-wrap">
${chips(blog, { cat: options.cat, extraTopics })}
${topicMenu}
<div class="bcb-layout">${controls ? `<div data-editor-topic>${list}<p role="status" data-editor-empty hidden>${esc(empty)}</p></div>` : list}${sidebar(blog, 'blog_archive_ad')}</div>
</div></main>`;
}

// ---------------------------------------------------------------- author
export function renderAuthor(blog, a, page = 1) {
  const { t, tax, lang } = blog;
  const list = blog.authorPosts(a.slug);
  const slices = authorSlices(blog, a);
  const total = slices.length;
  const slice = slices[page - 1] || [];
  let feat = '';
  let grid;
  if (page === 1) {
    const [f, ...rest] = slice;
    feat = featRow(blog, f, rest.slice(0, 3), { pill: trLang(LATEST, lang), title: a.updatedTitle || '', date: '' });
    grid = rest.slice(3);
  } else grid = slice;
  // "topics written most": top 4 topic categories among the author's posts
  const topics = tax.order.map((s) => tax.cats[s]).filter((c) => c && c.group === 'topic')
    .map((c) => ({ c, n: list.filter((p) => blog.inCat(p, c.slug)).length })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n).slice(0, 4);
  const cnt = (n) => tpl(n === 1 ? BI(lang).article1 : BI(lang).articles, { n });
  // v3 author hero: centred portrait in a gold ring, name, role, computed bio and stats; the "topics written most" box
  // becomes a horizontal strip of topic tiles under the hero
  const head = `<header class="bcb-hero bcb-hero--author bcb-head bcb-head--card">${scene('bc-hero-library', 'bc-ic-blog', 'bc-ic-community')}<div class="bcb-hero-in"><nav class="bcb-crumb" aria-label="Breadcrumb"><a href="/${lang}/blog">${t2h(t.crumbBlog)}</a><span aria-hidden="true">›</span><span>${t2h(t.authorCrumb)}</span><span aria-hidden="true">›</span><span class="bcb-crumb-cur">${t2h(a.name)}</span></nav>
<div class="bcb-titlerow"><span class="bcb-author-ring"><img src="${esc(AVATARS[a.slug] || a.avatarLocal || '')}" alt="${esc(a.name)}" width="112" height="112" class="bcb-author-av"></span><div><h1 class="bcb-h1">${t2h(a.name)}</h1><p class="bcb-author-role">${t2h(a.role || '')}</p></div></div>
<p class="bcb-sub">${t2h(authorBio(blog, a.slug, a.bio || ''))}</p>
<div class="bcb-stats"><span>${esc((t.postsTpl || '{n}').replace('{n}', list.length))}</span><span>${esc((t.updatedTpl || '{d}').replace('{d}', fmtDot(maxDate(list))))}</span>${a.team ? `<a href="${esc(a.team.href)}" class="bcb-stat-link">${t2h(a.team.label)}${I.arrowR('bcp-ic14')}</a>` : ''}</div>
${topics.length ? `<div class="bcb-author-topics"><p>${t2h(a.topicsLabel || '')}</p><ul>${topics.map(({ c, n }) => `<li><span class="bcb-at-row"><span class="bcb-at-n"><span aria-hidden="true" class="bcx-dot" style="background:${esc(c.dot || c.color)}"></span><span>${t2h(c.label)}</span></span><em>${esc(cnt(n))}</em></span></li>`).join('')}</ul></div>` : ''}</div></header>`;
  const href = (n) => (n === 1 ? `/${lang}/author/${a.slug}` : `/${lang}/author/${a.slug}/page/${n}`);
  const body = `<main id="main" tabindex="-1" class="bcb-mainwrap bcb-v3">${head}<div class="bcb-wrap" data-blog-list="author">
<div data-feat>${feat ? kicker(1, trLang(K, lang).feat) + feat : ''}</div>
<div class="bcb-layout">${mainList(blog, a.allTitle || a.name, total > 1 ? (t.pageTpl || '').replace('{n}', page).replace('{t}', total) : (t.pageTpl || '').replace('{n}', 1).replace('{t}', 1), grid, pager(page, total, href))}${sidebar(blog, 'blog_archive_ad')}</div>
</div></main>`;
  return { url: href(page), body, posts: slice, total };
}

// compact client index used for search / client-side pagination / market filter
export function clientIndex(blog) {
  return blog.all.map((p) => {
    const c = blog.primaryCat(p);
    return {
      s: p.slug, t: p.title, e: excerptOf(p, 18), e2: excerptOf(p, 24), d: p.published, m: p.listMinutes,
      c: c ? c.slug : '', k: blog.tax.order.filter((slug) => blog.inCat(p, slug)), i: p.cover || '', ic: p.coverCard || '', a: p.coverAlt || '', au: p.author,
      x: dec([p.description, p.summary, p.excerptFull || p.excerpt, p.tags.join(' ')].filter(Boolean).join(' ')),
      h: dec(p.toc.map((it) => it.text).join(' | ')),
    };
  });
}
export function clientCats(blog) {
  const out = {};
  for (const s of blog.tax.order) { const c = blog.tax.cats[s]; if (c) out[s] = { l: dec(c.label), d: c.dot || c.color, g: c.group }; }
  return out;
}
