// Home v2 (BackComTrader identity pass, docs/research/home-v2/NOTES.md). Not a page module: the default export returns no
// pages. home.mjs imports these helpers so the homepage keeps its layout, data and behaviour and only gains:
//  - BackComTrader's own hero copy (headline, eyebrow, sub) in VI + EN, same length/structure as before;
//  - small Muse 3D icons on the hero stat cards and the 3 step cards;
//  - the "BackComTrader Hub" section (our own utilities: chart, library, tools, AI hub, calculator, fee comparison).
import { esc, kindSupported } from './_shared.mjs';
import { enFallback } from '../../lib/lang-pages.mjs';
import { geoHubIndex } from '../../config/geo-hub.mjs';
import { tr as trLang } from '../../lib/i18n.mjs';

export default async () => [];

const ICON = (name) => `/assets/img/icons3d/${name}-256.webp`;
const museImg = (name, size, cls) => `<img src="${ICON(name)}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async" class="${cls}">`;

// Hero copy in BackComTrader's voice. h1html keeps the gradient span + block span structure (.bc-grad-text / .hm-h1__b).
export const HERO_V2 = {
  vi: {
    h1a: 'Hoàn Phí Forex', h1b: 'Mỗi Lot Đều Quay Về Ví Bạn',
    h1html: '<span class="bc-grad-text">Hoàn Phí Forex</span> <span class="hm-h1__b">Mỗi Lot Đều Quay Về Ví Bạn</span>',
    sub: 'Mở tài khoản qua mã đối tác BackComTrader và nhận lại tới 100% hoa hồng IB trên từng lot — tự động, minh bạch, không giới hạn thời gian.',
  },
  en: {
    h1a: 'Trading Rebates', h1b: 'Paid Back On Every Lot',
    h1html: '<span class="bc-grad-text">Trading Rebates</span> <span class="hm-h1__b">Paid Back On Every Lot</span>',
    // crypto fees are offered only while an exchange is supported (docs/DECISIONS.md "Supported brokers", 2026-12-02)
    sub: kindSupported('crypto')
      ? 'Open your account with a BackComTrader partner code and get up to 100% of the IB commission back on Forex and up to 60% of crypto trading fees — automatic, transparent, no expiry.'
      : 'Open your account with a BackComTrader partner code and get up to 100% of the IB commission back on every Forex lot — automatic, transparent, no expiry.',
  },
};

// Stat order in home.json: partners, rebates paid, happy clients.
const STAT_ICONS = ['bc-ic-brokers', 'bc-ic-coins', 'bc-ic-community'];
export const statIcon = (i) => (STAT_ICONS[i] ? `<span aria-hidden="true" class="hm-stat__ic">${museImg(STAT_ICONS[i], 40, 'hm-stat__img')}</span>` : '');

const STEP_ICONS = ['bc-ic-step-register', 'bc-ic-step-link', 'bc-ic-step-receive'];
export const stepIcon = (i, fallback) => (STEP_ICONS[i] ? museImg(STEP_ICONS[i], 48, 'hs-img') : fallback);

const HUB = {
  vi: {
    eyebrow: 'Hệ sinh thái BackComTrader',
    h2: 'Mọi Công Cụ Trader Cần, Ở Cùng Một Nơi',
    sub: 'Ngoài hoàn phí, BackComTrader có sẵn biểu đồ, thư viện, công cụ tính toán và trang so sánh dữ liệu để bạn giao dịch có kế hoạch.',
    open: 'Mở',
    items: [
      { icon: 'bc-ic-chart-tool', title: 'Biểu Đồ Giao Dịch', desc: 'Biểu đồ nến, chỉ báo và công cụ vẽ ngay trên trình duyệt.', href: '/vi/tools/chart', isNew: true },
      { icon: 'bc-ic-library', title: 'Thư Viện', desc: 'Sách và bài đọc về giao dịch, đọc trực tuyến miễn phí.', href: '/vi/library', isNew: true },
      { icon: 'bc-ic-calculator', title: 'Công Cụ Trader', desc: 'Khối lượng vào lệnh, giờ giao dịch, lịch kinh tế, mô hình nến.', href: '/vi/tools' },
      { icon: 'bc-ic-compare', title: 'So Sánh Hoàn Phí', desc: 'Đặt mức hoàn của các sàn cạnh nhau để chọn sàn phù hợp.', href: '/vi/so-sanh-hoan-phi-cac-san' },
      { icon: 'bc-ic-lots', title: 'Máy Tính Hoàn Phí', desc: 'Kéo số lot để xem khoản hoàn mỗi tháng và mỗi năm.', href: '#bc-calc' },
      { icon: 'bc-ic-transparency', title: 'So sánh sàn', desc: 'Hỏi đáp và so sánh sàn từ dữ liệu có nguồn và ngày kiểm tra.', href: geoHubIndex('vi') },
    ],
  },
  en: {
    eyebrow: 'The BackComTrader ecosystem',
    h2: 'Everything A Trader Needs, In One Place',
    sub: 'Beyond rebates, BackComTrader gives you a chart, a library, trading calculators and a sourced data hub so every trade starts with a plan.',
    open: 'Open',
    items: [
      { icon: 'bc-ic-chart-tool', title: 'Trading Chart', desc: 'Candles, indicators and drawing tools right in your browser.', href: '/en/tools/chart', isNew: true },
      { icon: 'bc-ic-library', title: 'Library', desc: 'Trading books and reading, free to read online.', href: '/en/library', isNew: true },
      { icon: 'bc-ic-calculator', title: 'Trader Tools', desc: 'Position size, market hours, economic calendar, candlestick patterns.', href: '/en/tools' },
      { icon: 'bc-ic-compare', title: 'Rebate Comparison', desc: 'Broker rebates side by side, so you can pick the right one.', href: '/en/so-sanh-hoan-phi-cac-san' },
      { icon: 'bc-ic-lots', title: 'Rebate Calculator', desc: 'Drag your lots to see the rebate per month and per year.', href: '#bc-calc' },
      { icon: 'bc-ic-transparency', title: 'Forex Broker Comparisons', desc: 'Broker Q&A and comparisons built from sourced, dated facts.', href: geoHubIndex('en') },
    ],
  },
};
const NEW = enFallback({ vi: 'Mới', en: 'New' });
const ARROW = '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

export function hubSection(lang) {
  const h = trLang(HUB, lang) || HUB.en; const items = h.items;
  return `<section class="hm-wrap hm-sec hv-hub-s" aria-labelledby="hv-hub-t">
    <div class="hm-head"><div class="hm-head__txt"><p data-rv class="hv-eyebrow">${esc(h.eyebrow)}</p><h2 id="hv-hub-t" data-rv class="hm-h2">${esc(h.h2)}</h2><p data-rv class="hm-sub">${esc(h.sub)}</p></div></div>
    <ul class="hv-hub">${items.map((it, i) => `<li data-rv style="--i:${i}"><a href="${esc(it.href)}" class="hv-card"><span aria-hidden="true" class="hv-card__ic">${museImg(it.icon, 64, 'hv-card__img')}</span><span class="hv-card__body"><span class="hv-card__t">${esc(it.title)}${it.isNew ? `<em class="hv-new">${trLang(NEW, lang)}</em>` : ''}</span><span class="hv-card__d">${esc(it.desc)}</span></span><span class="hv-card__go"><span class="sr-only">${esc(h.open)} </span>${ARROW}</span></a></li>`).join('')}</ul>
  </section>`;
}
