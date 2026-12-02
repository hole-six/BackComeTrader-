// T4-tools shared helpers (not a page: default export returns no routes).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applySeo, faqPage, howTo, softwareApplication } from '../../lib/seo.mjs';

export default async function () { return []; }

export const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function readJSON(ctx, rel) {
  return JSON.parse(readFileSync(join(ctx.root, rel), 'utf8'));
}

// backcom.io titleCase(): uppercase the first letter of every word (vi-VN locale rules)
export function titleCase(s) {
  return s ? s.replace(/(?<![\p{L}\p{N}'’])(?<![\p{L}\p{N}]\.)(\p{L})/gu, (c) => c.toLocaleUpperCase('vi-VN')) : s;
}

// Route map (source slugs differ per language)
export const ROUTES = {
  hub: { vi: '/vi/tools', en: '/en/tools' },
  candlestick: { vi: '/vi/tools/candlestick-patterns', en: '/en/tools/candlestick-patterns' },
  feargreed: { vi: '/vi/tools/chi-so-so-hai-tham-lam', en: '/en/tools/fear-greed-index' },
  econcal: { vi: '/vi/tools/economic-calendar', en: '/en/tools/economic-calendar' },
  sessions: { vi: '/vi/tools/gio-giao-dich-forex', en: '/en/tools/forex-market-hours' },
  account: { vi: '/vi/tools/kiem-tra-tai-khoan', en: '/en/tools/account-checker' },
  lotsize: { vi: '/vi/tools/position-size-calculator', en: '/en/tools/position-size-calculator' },
  chart: { vi: '/vi/tools/chart', en: '/en/tools/chart' },
};
export const alts = (key) => ({ vi: ROUTES[key].vi, en: ROUTES[key].en });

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
// no ratings, no superlatives, no performance claims. Counts that depend on data are computed from the data (functions).
export const FEATURES = {
  lotsize: {
    vi: ['Tính khối lượng lot từ số dư, % rủi ro và cắt lỗ', 'Cắt lỗ theo pip hoặc theo giá vào và giá dừng', 'EURUSD, GBPUSD, AUDUSD, NZDUSD, USDJPY, USDCHF, USDCAD, XAUUSD', 'Số tiền rủi ro, giá trị pip và mức lỗ khi chạm cắt lỗ'],
    en: ['Lot size from balance, risk % and stop loss', 'Stop by pips or by entry and stop price', 'EURUSD, GBPUSD, AUDUSD, NZDUSD, USDJPY, USDCHF, USDCAD, XAUUSD', 'Risk amount, pip value and loss at the stop'],
  },
  econcal: {
    vi: ['Lịch tin kinh tế 30 ngày trước và 30 ngày tới', 'Lọc theo mức tác động và đồng tiền', 'Xem theo ngày, tuần hoặc khoảng ngày tự chọn', 'Giờ Việt Nam'],
    en: ['Economic events for the past and next 30 days', 'Filter by impact and currency', 'Day, week or custom date-range views', 'Times converted to your time zone'],
  },
  sessions: {
    vi: ['Trạng thái phiên Sydney, Tokyo, London, New York', 'Quy đổi theo múi giờ, tự xử lý giờ mùa hè', 'Thời gian giao nhau giữa các phiên và mức hoạt động theo 15 phút', 'Đếm ngược tới giờ mở và đóng phiên'],
    en: ['Sydney, Tokyo, London and New York session status', 'Converted to any time zone with daylight saving handled', 'Session overlaps and a 15-minute activity profile', 'Countdowns to each open and close'],
  },
  candlestick: {
    vi: (n) => [n + ' mô hình nến và mô hình giá', 'Tìm theo tên tiếng Việt, tiếng Anh và tên gọi khác', 'Biểu đồ ví dụ có điểm vào lệnh, cắt lỗ và chốt lời', 'Mức độ tin cậy và 4 bước giao dịch cho từng mô hình'],
    en: (n) => [n + ' candlestick and chart patterns', 'Search by Vietnamese or English name and aliases', 'Example chart with entry, stop loss and take profit', 'Reliability level and 4 trading steps for each pattern'],
  },
  feargreed: {
    vi: ['Chỉ số Sợ hãi & Tham lam crypto hôm nay', 'So sánh với hôm qua, 7 ngày và 30 ngày trước', 'Biểu đồ 30 ngày gần nhất', 'Dữ liệu từ alternative.me'],
    en: ['Crypto Fear & Greed Index today', 'Comparison with yesterday, 7 and 30 days ago', 'Chart of the last 30 days', 'Data from alternative.me'],
  },
};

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

function guideHtml(g) {
  if (!g) return '';
  return `<section class="bct-guide" aria-labelledby="${esc(g.id)}"><h2 id="${esc(g.id)}">${esc(g.h2)}</h2>${g.intro.map((p) => `<p>${rewriteHtml(p)}</p>`).join('')}
<ol class="bct-guide-steps">${g.steps.map((s) => `<li><div class="bct-guide-body"><span class="bct-guide-num" data-md-skip>${esc(s.num)}</span><div class="tl-minw0"><h3>${esc(s.h3)}</h3>${rewriteHtml(s.html)}</div></div>${s.img ? `<img class="bct-guide-shot" src="${esc(localImg(s.img))}" alt="${esc(s.alt)}" width="${esc(s.w || 1280)}" height="${esc(s.h || 800)}" loading="lazy" decoding="async">` : ''}</li>`).join('')}</ol>
${g.tips ? `<div class="bct-guide-tips"><p class="bct-guide-tips-label">${esc(g.tipsLabel)}</p><ul>${rewriteHtml(g.tips)}</ul></div>` : ''}</section>`;
}

export function faqHtml(faq, cls = '') {
  if (!faq) return '';
  return `<section class="tl-faq ${cls}"><h2 id="${esc(faq.id || 'cau-hoi-thuong-gap')}" class="tl-faq-h">${esc(faq.h2)}</h2><div class="tl-faq-list">${faq.items.map((it) => `<details class="tl-faq-item"><summary><span class="tl-faq-plus" aria-hidden="true">+</span>${esc(it.q)}</summary><div class="tl-faq-a">${rewriteHtml(it.a)}</div></details>`).join('')}</div></section>`;
}

export function asideHtml(d) {
  const app = d.app ? `<div class="tl-appcard"><p class="tl-eyebrow">${esc(d.app.eyebrow)}</p><p class="tl-appcard-t">${esc(d.app.title)}</p><p class="tl-appcard-p">${esc(d.app.text)}</p><a href="${esc(d.app.href)}" target="_blank" rel="noopener" class="tl-cta tl-appcard-cta">${esc(d.app.cta)}${ICON.arrow}</a></div>` : '';
  const more = d.more ? `<section class="tl-more"><h3><span class="tl-more-bar"></span>${esc(d.more.title)}</h3><ul>${d.more.items.map((it) => `<li><a href="${esc(it.href)}"><span aria-hidden="true" class="tl-more-ico">${it.icon}</span><span class="tl-more-l">${esc(it.label)}</span>${ICON.chev}</a></li>`).join('')}</ul><a href="${esc(d.more.all.href)}" class="tl-more-all">${esc(d.more.all.label)}${ICON.arrowSm}</a></section>` : '';
  const toc = d.toc ? `<nav aria-label="${esc(d.toc.label)}" class="tl-toc-side"><p>${ICON.toc}${esc(d.toc.label)}</p><ol>${d.toc.items.map((t) => `<li><a href="${esc(t.href)}" data-tocl="true">${esc(t.label)}</a></li>`).join('')}</ol></nav>` : '';
  return `<aside class="tl-aside">${app}<div class="tl-aside-sticky">${more}${toc}</div></aside>`;
}

// Standard tool page (calendar, sessions, lot size, candlestick, fear & greed)
export function toolPage(ctx, { lang, key, d, tool, toolAttr, js = [], head = '', extraBelow = '', features = FEATURES[key] && FEATURES[key][lang] }) {
  const url = ROUTES[key][lang];
  const g = d.guide;
  const mobileToc = (!d.articleNested && d.toc) ? `<div class="tl-mt14"><nav aria-label="${esc(d.tocTitle || d.toc.label)}" class="tl-toc-inline"><p>${esc(d.tocTitle || d.toc.label)}</p><ol class="bct-toc">${d.toc.items.filter((t) => !g || t.href !== '#' + g.id).map((t) => `<li><a href="${esc(t.href)}">${esc(t.label)}</a></li>`).join('')}</ol></nav></div>` : '<div class="tl-mt14"></div>';
  const article = d.articleNested
    ? `<div>${`<article class="bct-article">${rewriteHtml(d.article)}</article>`}</div>`
    : `<div>${rewriteHtml(d.article)}</div>`;
  const body = `<main id="main" class="tl-main"><div class="tl-wrap">${band()}
${crumbs(d.crumbs, d.crumbAria)}
<header class="tl-head"><div aria-hidden="true" class="tl-aurora"></div><h1>${esc(d.h1)}</h1><p class="tl-lead">${esc(d.lead)}</p>${d.howto ? `<a href="${esc(d.howto.href)}" class="tl-howto" data-md-skip>${esc(d.howto.label)}${ICON.down}</a>` : ''}</header>
<section class="bct-tool tl-tool" data-tool="${esc(toolAttr)}" data-md-skip>${tool}</section>
<div class="bct-below"><div class="bct-article tl-minw0">${guideHtml(g)}${mobileToc}${article}${d.faq ? faqHtml(d.faq) : ''}${extraBelow}</div>${asideHtml(d)}</div>
</div></main>`;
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
    return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${lang === 'vi' ? 'và' : 'and'} ${names[names.length - 1]}`;
  });
  if (!kindSupported('crypto')) {
    out = out.replace(/part of the fees you pay on a linked exchange still <b>comes back to you as a rebate through BackComTrader<\/b>\. See the <a href="\/en\/exchange">list of crypto exchanges with rebates<\/a> for the rate on each one\./,
      'part of the fees you pay at a supported forex broker still <b>comes back to you as a rebate through BackComTrader</b>. See the <a href="/en/broker">forex broker rebate table</a> for the rate at each one.');
  }
  return out;
}
export const supportedDeep = (v, lang) => (typeof v === 'string' ? supportedText(v, lang) : Array.isArray(v) ? v.map((x) => supportedDeep(x, lang)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, supportedDeep(x, lang)])) : v);
