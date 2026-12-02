// T4-tools: /vi/tools + /en/tools (tools hub) — includes cards for the new /{lang}/tools/chart (T6) and /{lang}/library (T7) apps.
import { readJSON, supportedDeep, esc, band, crumbs, jsonScript, localImg, ROUTES, alts, ICON } from './_shared.mjs';
import { applySeo, itemList, faqPage } from '../../lib/seo.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isSupported } from '../../config/brokers.mjs';

const CHART = {
  vi: { title: 'Biểu Đồ Giao Dịch', text: 'Biểu đồ nến trực tiếp cho forex, vàng và crypto: đổi khung thời gian, thêm chỉ báo và vẽ ngay trên trình duyệt.', alt: 'Biểu đồ nến giao dịch XAUUSD với các khung thời gian M15, H1, H4, D1' },
  en: { title: 'Trading Chart', text: 'Live candlestick charts for forex, gold and crypto: switch timeframes, add indicators and draw right in your browser.', alt: 'XAUUSD candlestick trading chart with M15, H1, H4 and D1 timeframes' },
};
const LIBRARY = {
  vi: { title: 'Thư Viện Trading', text: 'Đọc sách trading kinh điển và bài viết BackComTrader trong trình đọc riêng: chỉnh cỡ chữ, đánh dấu, ghi chú và đọc tiếp đúng chỗ đã dừng.', alt: 'Kệ sách trading và trang đọc với đoạn văn được đánh dấu' },
  en: { title: 'Trading Library', text: 'Read classic trading books and BackComTrader articles in a focused reader: adjust the text, bookmark, highlight, take notes and pick up where you left off.', alt: 'Trading book shelf and a reader page with a highlighted passage' },
};
const MN = {
  vi: { clock: 'Giờ Việt Nam', sessions: 'Phiên giao dịch', news: 'Tin tác động cao kế tiếp', newsLoading: 'Đang tải lịch tin…', lot: 'Ví dụ tính lot', lotNote: '$1,000 · rủi ro 1% · cắt lỗ 20 pip EURUSD', top: 'Hoàn phí cao nhất' },
  en: { clock: 'Your time', sessions: 'Trading sessions', news: 'Next high-impact event', newsLoading: 'Loading the calendar…', lot: 'Lot size example', lotNote: '$1,000 · 1% risk · 20-pip stop on EURUSD', top: 'Highest rebate' },
};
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

// Muse 3D icons (docs/brand/muse/MAPPING.md) for feature-size slots: the image-less tool card and the 5 workflow steps
const MUSE = [['economic-calendar', 'economic-calendar'], ['gio-giao-dich-forex', 'market-hours'], ['forex-market-hours', 'market-hours'],
  ['position-size-calculator', 'position-size'], ['candlestick-patterns', 'candlestick'], ['so-sanh-hoan-phi', 'compare'],
  ['kiem-tra-tai-khoan', 'account-check'], ['account-checker', 'account-check']];
const muse = (href = '') => { const m = MUSE.find(([k]) => href.includes(k)); return m ? `/assets/img/icons3d/bc-ic-${m[1]}-256.webp` : ''; };

function card(c) {
  const ico3d = !c.img && muse(c.href);
  const media = c.img
    ? `<img src="${esc(c.img)}" alt="${esc(c.alt)}" width="768" height="432" loading="lazy" decoding="async" class="hub-card-img">`
    : ico3d
      ? `<span aria-hidden="true" class="hub-card-ico hub-card-ico--3d"><img src="${ico3d}" alt="" width="256" height="256" loading="lazy" decoding="async"></span>`
      : `<span aria-hidden="true" class="hub-card-ico"><span>${c.icon}</span></span>`;
  return `<a href="${esc(c.href)}" class="hub-card"><span class="hub-card-media">${media}</span><span class="hub-card-body"><span class="hub-card-t">${esc(c.title)}</span><span class="hub-card-p">${esc(c.text)}</span><span class="hub-card-open">${esc(c.open)}${ICON.arrowEm}</span></span></a>`;
}

export default async function (ctx) {
  const out = [];
  const TOP = topRebate(ctx);
  for (const lang of ctx.langs) {
    const d = supportedDeep(readJSON(ctx, `src/data/tools/pages/${lang}.hub.json`), lang); // supported brokers only (src/config/brokers.mjs)
    const url = ROUTES.hub[lang], m = MN[lang], L = (k) => ROUTES[k][lang];
    // + the two new utilities (T6 chart, T7 library): 9 tools instead of the source's 7
    const groups = d.groups.map((g, i) => ({ ...g, cards: g.cards.map((c) => (c.app ? c : { ...c, img: c.img ? localImg(c.img).replace(/\.jpg$/, '.webp') : '' })) }));
    groups[1].cards.push({ href: L('chart'), img: '/assets/img/tools/hub/trading-chart-768x432.svg', alt: CHART[lang].alt, title: CHART[lang].title, text: CHART[lang].text, open: groups[1].cards[0].open });
    groups[1].cards.push({ href: `/${lang}/library`, img: '/assets/img/tools/hub/trading-library-768x432.svg', alt: LIBRARY[lang].alt, title: LIBRARY[lang].title, text: LIBRARY[lang].text, open: groups[1].cards[0].open });
    const eyebrow = d.eyebrow.replace(/^7\b/, '9');
    const faqItems = d.faq.items.map((it, i) => (i === 0 ? { ...it, a: it.a.replace(/\b7\b/, '9') } : it));
    const sessionsLink = { label: d.groups[0].cards[1].title };
    const body = `<main id="main" class="tl-main"><div class="tl-wrap tl-wrap--hub">${band()}
${crumbs(d.crumbs, d.crumbAria)}
<header class="hub-head"><div aria-hidden="true" class="tl-aurora"></div><div class="tl-minw0"><p class="tl-eyebrow">${esc(eyebrow)}</p><h1>${esc(d.h1)}</h1><p class="hub-lead">${esc(d.lead)}</p>
<ul class="hub-chips">${d.chips.map((c) => `<li>${c.icon}${esc(c.text)}</li>`).join('')}</ul>
<div class="hub-ctas" data-md-skip><a href="${esc(d.ctas[0].href)}" class="tl-cta hub-cta">${esc(d.ctas[0].label)}${d.ctas[0].icon}</a><a href="${esc(d.ctas[1].href)}" class="hub-cta2">${esc(d.ctas[1].label)}${d.ctas[1].icon}</a></div></div>
<div class="mn" data-mn-root data-md-skip><div class="mn-top"><p class="mn-title"><span aria-hidden="true"></span>${esc(d.marketNow.title)}</p><p class="mn-clock">${esc(m.clock)} <span data-mn="clock">--:--</span></p></div>
<a href="${L('sessions')}" class="mn-box mn-box--first"><span class="mn-k"><span>${esc(m.sessions)}</span><span class="mn-link">${esc(sessionsLink.label)}${ICON.arrowEm}</span></span><span class="mn-sess" data-mn="sessions">${['Sydney', 'Tokyo', 'London', 'New York'].map((n) => `<span class="mn-s"><span class="mn-s-n">${n}</span><span class="mn-s-h">--:--–--:--</span><span class="mn-s-st">—</span></span>`).join('')}</span><span class="mn-next" data-mn="next">—</span></a>
<a href="${L('econcal')}" class="mn-box"><span class="mn-k"><span>${esc(m.news)}</span><span class="mn-link">${esc(d.groups[0].cards[0].title)}${ICON.arrowEm}</span></span><span class="mn-news" data-mn="news"><span class="mn-muted">${esc(m.newsLoading)}</span></span></a>
<div class="mn-two"><a href="${L('lotsize')}" class="mn-box mn-mini"><span class="mn-k">${esc(m.lot)}</span><span class="mn-big">0.05 lot</span><span class="mn-small">${esc(m.lotNote)}</span></a>
${TOP ? `<a href="/${lang}/so-sanh-hoan-phi-cac-san" class="mn-box mn-mini"><span class="mn-k">${esc(m.top)}</span><span class="mn-big">${TOP.amount}/lot</span><span class="mn-small">${TOP.name} · ${TOP.symbol}</span></a>` : ''}</div></div>
</header>
<section class="hub-sec"><h2 id="cong-cu">${esc(d.secs[0].h2)}</h2><p class="hub-sub">${esc(d.secs[0].p)}</p><div class="hub-groups">${groups.map((g) => `<div class="hub-group"><div><h3>${esc(g.h3)}</h3><p>${esc(g.p)}</p></div><div class="hub-cards${g.cards.length === 4 ? ' hub-cards--4' : ''}">${g.cards.map((c) => (c.app
      ? `<a href="${esc(c.href)}" target="_blank" rel="noopener" class="hub-app"><span class="tl-eyebrow">${esc(c.eyebrow)}</span><span class="hub-app-t">${esc(c.title)}</span><span class="hub-app-p">${esc(c.text)}</span><span class="tl-cta hub-app-cta">${esc(c.cta)}${ICON.arrowEm}</span></a>`
      : card(c))).join('')}</div></div>`).join('')}</div></section>
<section class="hub-sec"><h2>${esc(d.secs[1].h2)}</h2><p class="hub-sub">${esc(d.secs[1].p)}</p><ol class="hub-steps">${d.steps.map((s) => `<li><span aria-hidden="true" class="hub-step-n">${esc(s.n)}</span>${muse(s.href) ? `<img class="hub-step-ico" src="${muse(s.href)}" alt="" width="256" height="256" loading="lazy" decoding="async">` : ''}<div><h3>${esc(s.h3)}</h3><p>${esc(s.p)}</p><a href="${esc(s.href)}">${esc(s.link)}${ICON.arrowEm}</a></div></li>`).join('')}</ol></section>
<section class="hub-sec"><h2>${esc(d.secs[2].h2)}</h2><div class="hub-guides">${d.guides.map((g) => `<a href="${esc(g.href)}"><span class="hub-guide-cat"><span aria-hidden="true" style="background:${esc(g.color)}"></span>${esc(g.cat)}</span><span class="hub-guide-t">${esc(g.title)}</span><span class="hub-guide-w">${esc(g.with)}</span></a>`).join('')}</div></section>
<section class="hub-sec hub-faq"><div><h2 id="cau-hoi-thuong-gap">${esc(d.faq.h2)}</h2><p class="hub-sub">${esc(d.faq.p)}</p></div><div class="hub-faq-list">${faqItems.map((it, i) => `<details${i === 0 ? ' open' : ''}><summary>${esc(it.q)}<span aria-hidden="true" class="hub-plus">+</span><span aria-hidden="true" class="hub-minus">−</span></summary><p>${esc(it.a)}</p></details>`).join('')}</div></section>
</div></main>${jsonScript('mn-config', { lang, snapshot: `${ROUTES.econcal[lang]}/econcal.json` })}`;
    const html = ctx.renderPage({ lang, url, title: d.title, description: d.description, body, css: ['/assets/css/pages/tools.css'],
      js: ['/assets/js/pages/tools-fxcore.js', '/assets/js/pages/tools-hub.js'], bodyClass: 'page-tools page-tools-hub', chrome: 'full', alternates: alts('hub') });
    // SEO (docs/seo/INTEGRATION.md T4 hub): CollectionPage + ItemList of the tool cards shown + the visible FAQ
    const tools = groups.flatMap((g) => g.cards.filter((c) => !c.app).map((c) => ({ name: c.title, url: c.href, image: c.img || undefined })));
    out.push({ url, html: applySeo(html, { lang, url, title: d.title, description: d.description, alternates: alts('hub'), type: 'website', pageType: 'CollectionPage',
      breadcrumbs: d.crumbs.slice(1).map((c) => ({ name: c.label, url: c.href || url })), schema: [itemList(tools, { url, name: d.h1 }), faqPage(faqItems)], replaceJsonLd: true }) });
  }
  return out;
}
