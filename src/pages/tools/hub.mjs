// T4-tools: /vi/tools + /en/tools (tools hub) — includes cards for the new /{lang}/tools/chart (T6), /{lang}/library (T7) and the
// gold price hub (/vi/gia-vang, /en/gold-price).
import { readJSON, supportedDeep, esc, crumbs, jsonScript, localImg, ROUTES, alts, ICON, museImg, museFor, kick, tt, tl, jsx, toolLangs } from './_shared.mjs';
import { CONTACT } from '../../config/brand.mjs';
import { applySeo, itemList, faqPage } from '../../lib/seo.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isSupported } from '../../config/brokers.mjs';
import { hrefFor } from '../../lib/i18n.mjs';

// Text of the tiles, the market-now card and the section labels: src/data/<code>/ui-tools.json "hub.chart|library|mn|gold|ui.*".
// "Highest rebate" card: the source's SSR prop was ECMarkets $38 XAUUSD (snapshot 2026-12-01). It is computed from the forex hub
// table (src/data/brokers.json) among the supported brokers only (docs/DECISIONS.md "Supported brokers" 2026-12-02): the highest
// gold (XAUUSD) rebate, exact figures before spread-based estimates, then by name.
function topRebate(ctx) {
  const data = JSON.parse(readFileSync(join(ctx.root, 'src/data/brokers.json'), 'utf8'));
  const rows = ((((data.pages['/en/broker'] || {}).islands || {}).FxTable || [])[0] || {}).rows || [];
  const top = rows.filter((r) => isSupported(r.slug) && r.gold && r.gold !== 'unknown')
    .sort((x, y) => y.gold.amount - x.gold.amount || Number(x.gold.est) - Number(y.gold.est) || x.name.localeCompare(y.name, 'en'))[0];
  return top ? { name: top.name, amount: '$' + Number(top.gold.amount.toFixed(2)), symbol: 'XAUUSD' } : null;
}

// ---- Layout v3 (docs/brand/LAYOUT-V3.md §12.5): centred display hero + tool-switcher instrument, one asymmetric bento of
// every tool, a frameless 5-step timeline, an index list of guides and a two-pane FAQ. Hooks kept: data-mn* (market-now
// script), .mn-s / .mn-mini, .hub-groups a (tool links in source order), .hub-cards, .hub-faq details, #cong-cu, #cau-hoi-thuong-gap.
// (hub.ui.* in ui-tools.json: section kickers, tab names, help box)
const CONTACTS = (lang) => [
  { href: `/${lang}/go/zalo`, t: 'Zalo', s: CONTACT.phone },
  { href: CONTACT.telegram, t: 'Telegram', s: '@' + CONTACT.telegram.split('/').at(-1) },
  { href: `/${lang}/go/whatsapp`, t: 'WhatsApp', s: tl(lang)('hub.directMessage') },
];
const EXT = '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>';
// Bento spans (12 cols ≥ 1024): one XL (chart, live preview), one LG (library scene), then asymmetric rows of MD / SM / WIDE tiles.
// Desktop rows: chart+library | gold (wide) + econcal | sessions feargreed lotsize | candlestick compare account | app (full
// width, tools.css .hub3-bento > .hub-app): no orphan tile.
const SPAN = { chart: 'b-xl', library: 'b-lg', app: 'b-wide', gold: 'b-wide' };
const keyOf = (href = '') => (/\/tools\/chart/.test(href) ? 'chart' : /\/library/.test(href) ? 'library' : /\/gia-vang|\/gold-price/.test(href) ? 'gold' : /register|\/app/.test(href) ? 'app' : 'tool');
function tile(c, group, lang) {
  const k = keyOf(c.href);
  const cls = SPAN[k] || 'b-md';
  if (c.app) {
    return `<a href="${esc(c.href)}" target="_blank" rel="noopener" class="hub-app hub-tile v3-panel v3-panel--gold ${cls}">${museImg('app', 96, 'hub-tile__ic hub-app__ic')}<span class="hub-tile__body"><span class="tl-eyebrow">${esc(c.eyebrow)}</span><span class="hub-app-t">${esc(c.title)}</span><span class="hub-app-p">${esc(c.text)}</span></span><span class="tl-cta hub-app-cta v3-btn v3-btn--gold">${esc(c.cta)}${ICON.arrowEm}</span></a>`;
  }
  const big = k === 'chart' || k === 'library';
  const media = big
    ? `<span class="hub-tile__media v3-inset"><img src="${esc(c.img)}" alt="${esc(c.alt)}" width="768" height="432" loading="lazy" decoding="async" class="hub-card-img"></span>`
    : '';
  return `<a href="${esc(c.href)}" class="hub-card hub-tile v3-panel ${cls} hub-tile--${k}">${big ? '' : museImg(museFor(c.href), 64, 'hub-tile__ic')}<span class="hub-card-body hub-tile__body"><span class="hub-tile__g">${esc(group)}</span><span class="hub-card-t">${esc(c.title)}</span><span class="hub-card-p">${esc(c.text)}</span><span class="hub-card-open">${esc(c.open)}${ICON.arrowEm}</span></span>${media}${big ? museImg(museFor(c.href), 72, 'hub-tile__badge') : ''}</a>`;
}

export default async function (ctx) {
  const out = [];
  const TOP = topRebate(ctx);
  for (const lang of toolLangs(ctx, 'hub')) {
    const d = supportedDeep(readJSON(ctx, `src/data/tools/pages/${lang}.hub.json`), lang); // supported brokers only (src/config/brokers.mjs)
    const url = ROUTES.hub[lang], m = tt(lang, 'hub.mn'), L = (k) => ROUTES[k][lang], u = tt(lang, 'hub.ui'), T = tl(lang);
    const consultHref = lang === 'vi' ? '/vi/dang-ky-hoan-phi' : hrefFor(lang, '/en/rebate-signup'); // vi has its own slug
    const dataLang = lang === 'vi' ? 'vi' : 'en'; // the live calendar files exist for vi and en only
    // + the two new utilities (T6 chart, T7 library): 9 tools instead of the source's 7
    const groups = d.groups.map((g, i) => ({ ...g, cards: g.cards.map((c) => (c.app ? c : { ...c, img: c.img ? localImg(c.img).replace(/\.jpg$/, '.webp') : '' })) }));
    groups[1].cards.push({ href: L('chart'), img: '/assets/img/tools/hub/trading-chart-768x432.svg', alt: tt(lang, 'hub.chart').alt, title: tt(lang, 'hub.chart').title, text: tt(lang, 'hub.chart').text, open: groups[1].cards[0].open });
    groups[1].cards.push({ href: `/${lang}/library`, img: '/assets/img/tools/hub/trading-library-768x432.svg', alt: tt(lang, 'hub.library').alt, title: tt(lang, 'hub.library').title, text: tt(lang, 'hub.library').text, open: groups[1].cards[0].open });
    groups[0].cards.unshift({ href: L('gold'), title: tt(lang, 'hub.gold').title, text: tt(lang, 'hub.gold').text, open: groups[0].cards[0].open });
    const eyebrow = d.eyebrow.replace(/^7\b/, '10');
    const faqItems = d.faq.items.map((it, i) => (i === 0 ? { ...it, a: it.a.replace(/\b7\b/, '10') } : it));
    const sessionsLink = { label: d.groups[0].cards[1].title };
    // bento order: XL chart + LG library first, then the source order (the link-order obligation filters to the source tools)
    const flat = groups.flatMap((g) => g.cards.map((c) => ({ c, g: g.h3 })));
    const lead2 = flat.filter((x) => ['chart', 'library'].includes(keyOf(x.c.href)) && !x.c.app);
    const rest = flat.filter((x) => !lead2.includes(x));
    const hl = esc(T('hub.h1Hl')).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // the accent word of the headline (hub.h1Hl); English: only at the start
    const h1 = esc(d.h1).replace(new RegExp(lang === 'en' ? `^(${hl})` : `(${hl})`), '<span class="v3-gold">$1</span>');
    const tabs = [[L('sessions'), 'market-hours'], [L('econcal'), 'economic-calendar'], [L('lotsize'), 'position-size'], [`/${lang}/so-sanh-hoan-phi-cac-san`, 'compare']];
    const openCta = (i) => `<span class="mn-go"><span class="mn-go__ic">${museImg(tabs[i][1], 56, '')}</span><span class="v3-btn v3-btn--line mn-go__btn">${esc(u.open)}${ICON.arrowEm}</span></span>`;
    const body = `<main id="main" class="tl-main tl3 tl3--hub">
<section class="hub3-hero"><div aria-hidden="true" class="hub3-scene" data-v3-parallax="depth"><img class="hub3-scene__main" src="/assets/img/icons3d/bc-eco-tools.webp" srcset="/assets/img/icons3d/bc-eco-tools-768.webp 768w, /assets/img/icons3d/bc-eco-tools.webp 1600w" sizes="(max-width: 639px) 250px, 720px" alt="" width="1600" height="1600" fetchpriority="high" decoding="async"><img class="hub3-scene__a" src="/assets/img/icons3d/bc-ic-candlestick-256.webp" alt="" width="256" height="256" decoding="async"><img class="hub3-scene__b" src="/assets/img/icons3d/bc-ic-economic-calendar-256.webp" alt="" width="256" height="256" decoding="async"></div>
<div class="v3-wrap hub3-hero__in">${crumbs(d.crumbs, d.crumbAria)}
<header class="hub-head hub3-head"><ul class="hub-chips hub3-chips">${d.chips.map((c) => `<li class="v3-chip v3-chip--glass">${c.icon}${esc(c.text)}</li>`).join('')}</ul>
<p class="v3-kicker hub3-kicker"><span class="v3-kicker__n">${esc(eyebrow.split(' ')[0])} /</span>${esc(eyebrow.split(' ').slice(1).join(' '))}</p>
<h1 class="hub3-h1">${h1}</h1><p class="hub-lead hub3-lead">${esc(d.lead)}</p>
<div class="hub-ctas hub3-ctas" data-md-skip><a href="${esc(d.ctas[0].href)}" class="tl-cta hub-cta v3-btn v3-btn--gold v3-btn--lg">${esc(d.ctas[0].label)}${d.ctas[0].icon}</a><a href="${esc(d.ctas[1].href)}" class="hub-cta2 v3-btn v3-btn--glass v3-btn--lg">${esc(d.ctas[1].label)}${d.ctas[1].icon}</a></div>
</header></div>
<div class="v3-wrap--wide"><div class="mn hub3-ins v3-panel" data-mn-root data-hub-switch data-md-skip>
<div class="mn-top"><p class="mn-title"><span aria-hidden="true"></span>${esc(d.marketNow.title)}</p><div role="tablist" aria-label="${esc(d.marketNow.title)}" class="mn-tabs">${u.tabs.map((t, i) => `<button type="button" role="tab" id="mn-tab-${i}" aria-controls="mn-pane-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" class="mn-tab">${museImg(tabs[i][1], 28, 'mn-tab__ic')}<span>${esc(t)}</span></button>`).join('')}</div><p class="mn-clock">${esc(m.clock)} <span data-mn="clock">--:--</span></p></div>
<div class="mn-panes">
<a href="${L('sessions')}" class="mn-box mn-box--first mn-pane" role="tabpanel" id="mn-pane-0" aria-labelledby="mn-tab-0"><span class="mn-k"><span>${esc(m.sessions)}</span><span class="mn-link">${esc(sessionsLink.label)}${ICON.arrowEm}</span></span><span class="mn-sess" data-mn="sessions">${['sydney', 'tokyo', 'london', 'newyork'].map((n) => `<span class="mn-s"><span class="mn-s-n">${esc(T('js.fx.market.' + n))}</span><span class="mn-s-h">--:--–--:--</span><span class="mn-s-st">—</span></span>`).join('')}</span><span class="mn-next" data-mn="next">—</span>${openCta(0)}</a>
<a href="${L('econcal')}" class="mn-box mn-pane" role="tabpanel" id="mn-pane-1" aria-labelledby="mn-tab-1" data-pane-off><span class="mn-k"><span>${esc(m.news)}</span><span class="mn-link">${esc(d.groups[0].cards[0].title)}${ICON.arrowEm}</span></span><span class="mn-news" data-mn="news"><span class="mn-muted">${esc(m.newsLoading)}</span></span>${openCta(1)}</a>
<a href="${L('lotsize')}" class="mn-box mn-mini mn-pane" role="tabpanel" id="mn-pane-2" aria-labelledby="mn-tab-2" data-pane-off><span class="mn-k">${esc(m.lot)}</span><span class="mn-big">0.05 lot</span><span class="mn-small">${esc(m.lotNote)}</span>${openCta(2)}</a>
${TOP ? `<a href="/${lang}/so-sanh-hoan-phi-cac-san" class="mn-box mn-mini mn-pane" role="tabpanel" id="mn-pane-3" aria-labelledby="mn-tab-3" data-pane-off><span class="mn-k">${esc(m.top)}</span><span class="mn-big">${TOP.amount}/lot</span><span class="mn-small">${TOP.name} · ${TOP.symbol}</span>${openCta(3)}</a>` : ''}
</div></div></div>
</section>
<section class="v3-sec hub-sec hub3-sec" aria-labelledby="cong-cu"><div class="v3-wrap--wide">
<div class="v3-head">${kick(1, u.k[0])}<div class="v3-head__row"><h2 id="cong-cu" class="v3-h2">${esc(d.secs[0].h2)}</h2><p class="v3-lead hub-sub">${esc(d.secs[0].p)}</p></div></div>
<div class="hub-groups"><div class="hub-cards v3-bento hub3-bento">${[...lead2, ...rest].map((x) => tile(x.c, x.g, lang)).join('')}</div></div>
</div></section>
<section class="v3-sec v3-band hub-sec hub3-steps" aria-labelledby="hub3-steps-t"><div class="v3-wrap--wide">
<div class="v3-head">${kick(2, u.k[1])}<div class="v3-head__row"><h2 id="hub3-steps-t" class="v3-h2">${esc(d.secs[1].h2)}</h2><p class="v3-lead hub-sub">${esc(d.secs[1].p)}</p></div></div>
<ol class="hub-steps hub3-tl" data-hub-tl>${d.steps.map((s) => `<li class="hub3-tl__node"><span class="hub3-tl__mark"><span aria-hidden="true" class="hub-step-n hub3-tl__n">${esc(s.n)}</span>${museImg(museFor(s.href), 80, 'hub-step-ico hub3-tl__img')}<span class="hub3-tl__dot" aria-hidden="true"></span></span><div><h3>${esc(s.h3)}</h3><p>${esc(s.p)}</p><a href="${esc(s.href)}">${esc(s.link)}${ICON.arrowEm}</a></div></li>`).join('')}</ol>
</div></section>
<section class="v3-sec hub-sec hub3-guides" aria-labelledby="hub3-guides-t"><div class="v3-wrap">
<div class="v3-head">${kick(3, u.k[2])}<div class="v3-head__row"><h2 id="hub3-guides-t" class="v3-h2">${esc(d.secs[2].h2)}</h2></div></div>
<div class="hub-guides hub3-index">${d.guides.map((g, i) => `<a href="${esc(g.href)}" class="hub3-row"><span class="hub3-row__n num" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><span class="hub3-row__main"><span class="hub-guide-cat"><span aria-hidden="true" style="background:${esc(g.color)}"></span>${esc(g.cat)}</span><span class="hub-guide-t">${esc(g.title)}</span><span class="hub-guide-w">${esc(g.with)}</span></span><span class="hub3-row__go" aria-hidden="true">${ICON.arrowEm}</span></a>`).join('')}</div>
</div></section>
<section class="v3-sec v3-band hub-sec hub-faq hub3-faq" aria-labelledby="cau-hoi-thuong-gap"><div class="v3-wrap">
<div class="v3-head">${kick(4, u.k[3])}<div class="v3-head__row"><h2 id="cau-hoi-thuong-gap" class="v3-h2">${esc(d.faq.h2)}</h2><p class="v3-lead hub-sub">${esc(d.faq.p)}</p></div></div>
<div class="hub3-faq__grid"><div class="hub-faq-list">${faqItems.map((it, i) => `<details${i === 0 ? ' open' : ''}><summary><span class="hub3-faq__n num" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><span class="hub3-faq__q">${esc(it.q)}</span><span aria-hidden="true" class="hub-plus">+</span><span aria-hidden="true" class="hub-minus">−</span></summary><p>${esc(it.a)}</p></details>`).join('')}</div>
<aside class="v3-panel v3-panel--gold hub3-help" data-md-skip>${museImg('faq', 72, 'hub3-help__img')}<h3 class="v3-h3">${esc(u.help)}</h3><p>${esc(u.helpSub)}</p>
<ul class="hub3-help__list">${CONTACTS(lang).map((c) => `<li><a href="${esc(c.href)}" target="_blank" rel="noopener" class="hub3-help__row v3-inset"><b>${esc(c.t)}</b><span>${esc(c.s)}</span>${EXT}</a></li>`).join('')}</ul>
<a href="${consultHref}" class="v3-btn v3-btn--gold v3-btn--block">${esc(u.consult)}${ICON.arrowEm}</a></aside></div>
</div></section>
</main>${jsonScript('mn-config', { lang, live: `/data/econ/econcal.${dataLang}.json`, snapshot: `${ROUTES.econcal[dataLang]}/econcal.json`, ...jsx(lang, 'js.hub', { market: 'js.fx.market' }) })}`;
    const html = ctx.renderPage({ lang, url, title: d.title, description: d.description, body, css: ['/assets/css/pages/tools.css'],
      js: ['/assets/js/pages/tools-fxcore.js', '/assets/js/pages/tools-hub.js'], bodyClass: 'page-tools page-tools-hub', chrome: 'full', alternates: alts('hub') });
    // SEO (docs/seo/INTEGRATION.md T4 hub): CollectionPage + ItemList of the tool cards shown + the visible FAQ
    const tools = groups.flatMap((g) => g.cards.filter((c) => !c.app).map((c) => ({ name: c.title, url: c.href, image: c.img || undefined })));
    out.push({ url, html: applySeo(html, { lang, url, title: d.title, description: d.description, alternates: alts('hub'), type: 'website', pageType: 'CollectionPage',
      breadcrumbs: d.crumbs.slice(1).map((c) => ({ name: c.label, url: c.href || url })), schema: [itemList(tools, { url, name: d.h1 }), faqPage(faqItems)], replaceJsonLd: true }) });
  }
  return out;
}
