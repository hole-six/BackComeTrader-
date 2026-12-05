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
  gold: { vi: '/vi/gia-vang', en: '/en/gold-price' },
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
    vi: ['Lịch tin kinh tế trực tiếp, số thực tế tự cập nhật', 'Đếm ngược tới tin tác động cao kế tiếp', 'Lọc theo mức tác động, đồng tiền và tìm theo tên', 'Xem hôm qua, hôm nay, ngày mai, tuần này, tuần sau hoặc khoảng ngày tự chọn', 'Giờ Việt Nam mặc định, đổi được múi giờ'],
    en: ['Live economic calendar with actuals that update on their own', 'Countdown to the next high-impact release', 'Filter by impact and currency, search by name', 'Yesterday, today, tomorrow, this week, next week or a custom range', 'Vietnam time by default, any time zone on request'],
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
    vi: ['Chỉ số Sợ hãi & Tham lam crypto, cập nhật ~15 phút', 'So sánh với hôm qua, tuần trước và tháng trước', 'Biểu đồ lịch sử 7 ngày, 30 ngày và 1 năm', 'Dữ liệu CoinMarketCap — cùng chỉ số trên Binance'],
    en: ['Crypto Fear & Greed Index, updated ~every 15 min', 'Comparison with yesterday, last week and last month', 'History chart: 7 days, 30 days and 1 year', 'CoinMarketCap data — the same index Binance shows'],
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
const BAND_CHIPS = { vi: ['Miễn phí', 'Không cần đăng ký', 'Chạy ngay trên trình duyệt'], en: ['Free', 'No sign-up', 'Runs in your browser'] };
const BAND_KICK = { vi: 'Công cụ BackComTrader', en: 'BackComTrader tool' };
const CHECK = '<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg>';

// Tool header band (§12.6): full-bleed band, centred crumbs, Muse medallion on a lit ring, centred H1 + lead, pill chips.
// Replaces backcom.io's left-aligned title block. ids, H1 text and the "how to" anchor are unchanged.
export function toolBand({ lang, key, crumbsHtml, h1, lead, howto, kicker }) {
  return `<header class="tl3-band"><div aria-hidden="true" class="tl3-band__fx"><span class="tl3-band__ring"></span><span class="tl3-band__grid"></span></div>
<div class="v3-wrap tl3-band__in">${crumbsHtml}
<div class="tl3-medal" aria-hidden="true">${museImg(MUSE_KEY[key] || 'calculator', 96, 'tl3-medal__img', true)}</div>
<p class="v3-kicker tl3-band__k"><span class="v3-kicker__n">${esc(lang === 'vi' ? 'Công cụ' : 'Tool')} /</span>${esc(kicker || BAND_KICK[lang])}</p>
<h1 class="tl3-h1">${esc(h1)}</h1>${lead ? `<p class="tl-lead tl3-lead">${esc(lead)}</p>` : ''}
<ul class="tl3-chips" data-md-skip>${BAND_CHIPS[lang].map((c) => `<li class="v3-chip">${CHECK}${esc(c)}</li>`).join('')}${howto ? `<li><a href="${esc(howto.href)}" class="tl-howto v3-chip">${esc(howto.label)}${ICON.down}</a></li>` : ''}</ul>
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
export function toolPage(ctx, { lang, key, d, tool, toolAttr, js = [], head = '', extraBelow = '', features = FEATURES[key] && FEATURES[key][lang] }) {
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
    return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${lang === 'vi' ? 'và' : 'and'} ${names[names.length - 1]}`;
  });
  if (!kindSupported('crypto')) {
    out = out.replace(/part of the fees you pay on a linked exchange still <b>comes back to you as a rebate through BackComTrader<\/b>\. See the <a href="\/en\/exchange">list of crypto exchanges with rebates<\/a> for the rate on each one\./,
      'part of the fees you pay at a supported forex broker still <b>comes back to you as a rebate through BackComTrader</b>. See the <a href="/en/broker">forex broker rebate table</a> for the rate at each one.');
  }
  return out;
}
export const supportedDeep = (v, lang) => (typeof v === 'string' ? supportedText(v, lang) : Array.isArray(v) ? v.map((x) => supportedDeep(x, lang)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, supportedDeep(x, lang)])) : v);
