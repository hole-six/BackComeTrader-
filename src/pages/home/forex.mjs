// T1 — /vi/forex (VI only; the source has no EN alternate). Legacy Elementor page on backcom.io:
// an inline-styled SEO article + a "Danh Sách Sàn Forex" broker carousel with registration popups.
// Data: src/data/vi/static/forex.json (devtools/T1-forexdata.cjs). Carousel behaviour = ElementorRuntime (module 23535).
import { esc, escq, data, meta, PAGES, img, ico, seoPage, hiddenVenue } from './_shared.mjs';
import { itemList } from '../../lib/seo.mjs';
import { localize, v3Find, v3Kids, v3AddCls, v3Hero, v3Sec } from './static.mjs';
import { BACKCOM_EXPLAINER } from '../../config/geo-hub.mjs';
import { rebateReadingSection } from '../../lib/rebate-reading.mjs';

const ICON = {
  copy: '<svg aria-hidden="true" viewBox="0 0 448 512" width="14" height="14" fill="currentColor"><path d="M320 448v40c0 13.255-10.745 24-24 24H24c-13.255 0-24-10.745-24-24V120c0-13.255 10.745-24 24-24h72v296c0 30.879 25.121 56 56 56h168zm0-344V0H152c-13.255 0-24 10.745-24 24v368c0 13.255 10.745 24 24 24h272c13.255 0 24-10.745 24-24V128H344c-13.2 0-24-10.8-24-24zm120.971-31.029L375.029 7.029A24 24 0 0 0 358.059 0H352v96h96v-6.059a24 24 0 0 0-7.029-16.97z"/></svg>',
  fire: '<svg aria-hidden="true" viewBox="0 0 448 512" width="15" height="15" fill="currentColor"><path d="M323.56 51.2c-20.8 19.3-39.58 39.59-56.22 59.97C240.08 73.62 206.28 35.53 168 0 69.74 91.17 0 209.96 0 281.6 0 408.85 100.29 512 224 512s224-103.15 224-230.4c0-53.27-51.98-163.14-124.44-230.4zm-19.47 340.65C282.43 407.01 255.72 416 226.86 416 154.71 416 96 368.26 96 290.75c0-38.61 24.31-72.63 72.79-130.75 6.93 7.98 98.83 125.34 98.83 125.34l58.63-66.88c4.14 6.85 7.91 13.55 11.27 19.97 27.35 52.19 15.81 118.97-33.43 153.42z"/></svg>',
  plus: '<svg aria-hidden="true" viewBox="0 0 448 512" width="15" height="15" fill="currentColor"><path d="M416 208H272V64c0-17.67-14.33-32-32-32h-32c-17.67 0-32 14.33-32 32v144H32c-17.67 0-32 14.33-32 32v32c0 17.67 14.33 32 32 32h144v144c0 17.67 14.33 32 32 32h32c17.67 0 32-14.33 32-32V304h144c17.67 0 32-14.33 32-32v-32c0-17.67-14.33-32-32-32z"/></svg>',
  info: '<svg aria-hidden="true" viewBox="0 0 192 512" width="8" height="15" fill="currentColor"><path d="M20 424.229h20V279.771H20c-11.046 0-20-8.954-20-20V212c0-11.046 8.954-20 20-20h112c11.046 0 20 8.954 20 20v212.229h20c11.046 0 20 8.954 20 20V492c0 11.046-8.954 20-20 20H20c-11.046 0-20-8.954-20-20v-47.771c0-11.046 8.954-20 20-20zM96 0C56.235 0 24 32.235 24 72s32.235 72 72 72 72-32.235 72-72S135.764 0 96 0z"/></svg>',
};
const pic = (l, cls, size) => `<picture>${l.webp ? `<source type="image/webp" srcset="${esc(img(l.webp))}">` : ''}<img src="${esc(img(l.src))}" alt="${esc(l.alt)}" width="${size}" height="${size}" loading="lazy" decoding="async" class="${cls}"></picture>`;
const href = (h) => localize(`href="${h}"`).slice(6, -1).replace(/^\/vi\/(exness|xm|hfm|vantage|ultima|ecmarkets|vtmarkets)$/, '/vi/broker/$1');

function card(c, i, n) {
  const [reg, guide] = c.links.filter((l) => l.text !== 'HOT');
  const regBtn = reg.popup
    ? `<button type="button" class="fx-btn fx-btn--reg" data-dialog="fx-pop-${reg.popup}">${ICON.plus}<span>${esc(reg.text)}</span></button>`
    : `<a class="fx-btn fx-btn--reg" href="${esc(reg.href === '#' ? '#' : href(reg.href))}"${reg.external ? ' target="_blank" rel="noopener"' : ''}>${ICON.plus}<span>${esc(reg.text)}</span></a>`;
  return `<div class="fx-slide" role="group" aria-roledescription="slide" aria-label="${i + 1} of ${n}"><article class="fx-card">
    ${c.hot ? `<span class="fx-hot">${ICON.fire}HOT</span>` : ''}
    <header class="fx-card__head">${pic(c.logo, 'fx-logo', 70)}<div><h3>${esc(c.name)}</h3><p class="fx-joined"><span data-count-to="${c.joined.to}" data-count-dur="${c.joined.duration}">${c.joined.to}</span>${esc(c.joined.suffix)}</p></div></header>
    <dl class="fx-rows">
      <div class="fx-row fx-row--code"><dt>${esc(c.codeLabel)}</dt><dd><button type="button" class="fx-code" data-copy="${esc(c.code)}"><span>${esc(c.code)}</span>${ICON.copy}</button></dd></div>
      ${c.rows.map(([k, v], j) => `<div class="fx-row"><dt>${esc(k)}</dt><dd${j === c.rows.length - 1 ? ' class="is-accent"' : ''}>${esc(v)}</dd></div>`).join('')}
    </dl>
    <div class="fx-actions">${regBtn}<a class="fx-btn fx-btn--guide" href="${esc(href(guide.href))}">${ICON.info}<span>${esc(guide.text)}</span></a></div>
  </article></div>`;
}
function popup(id, p) {
  return `<dialog class="fx-pop" id="fx-pop-${id}" aria-label="${esc(p.title)}"><div class="fx-pop__in">
    <button type="button" class="fx-pop__x" data-close aria-label="Close">${ico.close({ size: 18 })}</button>
    ${pic(p.logo, 'fx-pop__logo', 80)}<h2>${esc(p.title)}</h2><p class="fx-pop__desc">${esc(p.desc)}</p>
    <div class="fx-pop__table" role="table"><div class="fx-pop__tr fx-pop__th" role="row">${p.head.map((h) => `<p role="columnheader">${esc(h)}</p>`).join('')}</div>
    ${p.rows.map((r) => `<div class="fx-pop__tr" role="row"><p role="cell">${esc(r.type)}</p><p role="cell">${esc(r.spread)}</p><p role="cell" class="is-accent">${esc(r.rebate)}</p><p role="cell"><a class="fx-btn fx-btn--reg fx-btn--sm" href="${esc(r.href)}" target="_blank" rel="noopener">${esc(r.text)}</a></p></div>`).join('')}</div>
  </div></dialog>`;
}

export default async function (ctx) {
  const d = data(ctx, 'vi', 'forex'); if (!d) return [];
  // only the supported brokers' cards and their registration popups (docs/DECISIONS.md "Supported brokers", 2026-12-02)
  d.cards = d.cards.filter((c) => !hiddenVenue(c.name));
  const pops = new Set(d.cards.flatMap((c) => c.links.map((l) => l.popup).filter(Boolean)).map(String));
  d.popups = Object.fromEntries(Object.entries(d.popups || {}).filter(([id]) => pops.has(String(id))));
  const m = meta(ctx, 'vi', 'forex'); const url = PAGES.forex.vi;
  const s = d.settings;
  // Layout v3 (docs/brand/LAYOUT-V3.md §12.9, instrument-first): the article's H1 + lead become a centred display hero, the
  // broker carousel is the full-width instrument, the rest of the article follows in a reading band (numbered heads, perk
  // tiles, frameless step timeline). Carousel markup, settings and popups are unchanged (HS-050/HS-051).
  const intro = localize(d.intro).replace(/ class="(?!bc-seo-page)[^"]*"/g, '');
  const article = v3Find(intro, '.bc-seo-page');
  const parts = article ? v3Kids(article.inner) : [];
  const h1 = parts.find((n) => n.tag === 'h1'); const lead = parts.find((n) => n.tag === 'p');
  const rest = parts.filter((n) => n !== h1 && n !== lead).map((n) => (n.tag === 'ol' ? v3AddCls(n.outer, 'sv3-tl sv3-tl--text') : n.tag === 'ul' && /<strong>/.test(n.outer) ? v3AddCls(n.outer, 'sv3-perks') : n.tag === 'ul' ? v3AddCls(n.outer, 'sv3-fxchips') : n.outer)).join('');
  const list = `<section class="fx-list" aria-labelledby="fx-list-t">
    <div class="fx-list__head"><h2 id="fx-list-t">${esc(d.title)}</h2><div class="fx-list__more">${esc(d.more)}</div></div>
    <p><a href="${esc(BACKCOM_EXPLAINER.vi)}">Backcom là gì? Xem cách tính chi phí sau hoàn</a></p>
    <div class="fx-car" data-fx-car='${escq(JSON.stringify(s))}' role="region" aria-roledescription="carousel" aria-label="Carousel">
      <div class="fx-track" aria-live="off">${d.cards.map((c, i) => card(c, i, d.cards.length)).join('')}</div>
      <div class="fx-dots" role="tablist" data-md-skip>${d.cards.map((c, i) => `<button type="button" class="fx-dot${i === 0 ? ' is-on' : ''}" aria-label="Go to slide ${i + 1}" data-go="${i}"></button>`).join('')}</div>
    </div>
  </section>`;
  const body = h1 && lead
    ? `<main id="main" class="st-main fx-page sv3"><div class="sv3-page">${v3Hero({ key: 'forex', h1: h1.outer, lead: lead.outer, instr: `<div class="v3-panel sv3-panel sv3-fxpanel">${list}</div>`, scene: 'bc-ic-forex' })}${v3Sec(`<div class="fx-seo sv3-read"><div class="bc-seo-page">${rest}${rebateReadingSection('vi')}</div></div>`, { band: true, cls: 'sv3-fxread' })}</div>
  ${Object.entries(d.popups || {}).map(([id, p]) => popup(id, p)).join('')}
</main>`
    : `<main id="main" class="st-main fx-page"><div class="fx-seo">${intro}${rebateReadingSection('vi')}</div>${list}${Object.entries(d.popups || {}).map(([id, p]) => popup(id, p)).join('')}</main>`;
  const page = ctx.renderPage({ lang: 'vi', url, title: m.title, description: m.description, body, css: ['/assets/css/pages/home.css', '/assets/css/pages/static-upgrade.css', '/assets/css/pages/static-v3.css'], js: ['/assets/js/pages/home.js'], bodyClass: 'page-forex', chrome: 'full', alternates: { vi: url } });
  // itemList of the brokers shown in the carousel (their guide links), per INTEGRATION.md T1 table
  const items = d.cards.map((c) => { const g = c.links.filter((l) => l.text !== 'HOT')[1]; return { name: c.name, url: g && g.href && g.href !== '#' ? href(g.href) : url }; });
  return [{ url, html: await seoPage(ctx, page, { key: 'forex', lang: 'vi', url, m, alternates: { vi: url }, schema: [itemList(items, { url, name: d.title })] }) }];
}
