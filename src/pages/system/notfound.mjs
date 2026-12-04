import { CONTACT } from '../../config/brand.mjs';

// 404 page (matches backcom.io's not-found page). Emits /404.html (VI, served by scripts/serve.mjs for any
// missing path) and /en/404.html; the VI document swaps itself for the EN one when the missing path is under /en/.
// OWNER: T0-foundation.
const I = {
  doc: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path><path d="M14 3v5h5"></path><path d="M9 13h6"></path><path d="M9 17h4"></path></svg>',
  chart: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"></path><path d="m7 15 4-4 3 3 5-6"></path></svg>',
  calc: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"></rect><path d="M8 7h8"></path><path d="M8 12h2"></path><path d="M14 12h2"></path><path d="M8 16h2"></path><path d="M14 16h2"></path></svg>',
  phone: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"></rect><path d="M11 18h2"></path></svg>',
  warn: '<svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4"></path><path d="M12 17h.01"></path><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"></path></svg>',
  search: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg>',
};
const P = '/assets/img/brand/partners/';
const PARTNERS = [['exness', 'Exness', 'exness-300x300.jpeg', '$7.96'], ['xm', 'XM', 'xm-300x300.png', '$18'], ['hfm', 'HFM', 'hfm-300x300.jpg', '$18'], ['vantage', 'Vantage', 'idQAXq_VIl_logos.webp', '$18']];

const T = {
  vi: {
    title: 'Không Tìm Thấy Trang | BackComTrader', chip: 'Không có trang tại', alt: 'Vòng hoàn tiền bị đứt: không tìm thấy trang này',
    h1: 'Không Tìm&nbsp;Thấy Trang&nbsp;Này', lead: 'Đường dẫn có thể đã đổi, bị gõ nhầm hoặc trang đã được gỡ. Thử tìm lại, hoặc chọn một lối đi bên dưới.',
    sLabel: 'Tìm trên Backcom.io', sPh: 'Tìm bài viết, sàn, công cụ…', sBtn: 'Tìm',
    readsH: 'Bài Nên Đọc', readsP: 'Chưa thấy trang nào giống đường dẫn này. Bạn có thể bắt đầu từ những bài dưới đây.',
    reads: [['/vi/cach-dang-nhap-exness-khi-bi-chan', 'Cách Đăng Nhập Exness Khi Bị Chặn Mới Nhất 2026'], ['/vi/hoan-phi-exness-muc-hoan-cach-tinh-va-thoi-gian-nhan', 'Hoàn phí Exness: Mức hoàn, cách tính và thời gian nhận'], ['/vi/backcom-1-lot-btc-exness', 'Backcom 1 Lot BTC Exness Là Bao Nhiêu? [Cập Nhật Mới Nhất]']],
    partnersH: 'Sàn Đối Tác', partnersP: 'Mức hoàn tối đa mỗi lot, theo dữ liệu Backcom.io.', upTo: 'Hoàn tới',
    mostH: 'Mục Được Xem Nhiều Nhất',
    most: [['/vi/broker', I.chart, 'Sàn Forex', 'Hoàn phí mọi sàn đối tác'], ['/vi/tools', I.calc, 'Công Cụ', 'Lịch kinh tế, tính lot, mô hình nến'], ['/vi/blog', I.doc, 'Blog', 'Hướng dẫn, đánh giá sàn, kiến thức'], ['/vi/app/register', I.phone, 'Backcom App', 'Theo dõi hoàn phí mỗi ngày']],
    help: 'Vẫn chưa thấy thứ bạn cần? Nhắn đội hỗ trợ:', helpLinks: [['https://zalo.me/0826016666', 'Zalo 0826016666'], [CONTACT.telegram, 'Telegram'], ['https://wa.me/qr/7RCHRXO2AWDYB1', 'WhatsApp']], home: 'Về Trang Chủ',
  },
  en: {
    title: 'Page Not Found | BackComTrader', chip: 'No page at', alt: 'A broken return loop: this page was not found',
    h1: 'Page Not Found', lead: 'The link may have changed, been mistyped, or the page was removed. Try a search, or pick a path below.',
    sLabel: 'Search Backcom.io', sPh: 'Search articles, brokers, tools…', sBtn: 'Search',
    readsH: 'Recommended Reads', readsP: 'Nothing looks like this link yet. These articles are a good place to start.',
    reads: [['/en/exness-review', 'Exness Review: Is Exness Legit? Regulation, Fees and Real Experience'], ['/en/exness-rebate-rates-calculation-payout-time', 'Exness Rebate: Rates, How It Is Calculated and When You Get Paid'], ['/en/access-broker-sites-with-1-1-1-1-app', 'How to Access Broker Sites With the 1.1.1.1 App When Blocked']],
    partnersH: 'Partner Brokers', partnersP: 'Maximum rebate per lot, from Backcom.io data.', upTo: 'Up to',
    mostH: 'Most Visited',
    most: [['/en/broker', I.chart, 'Forex Brokers', 'Rebates on every partner broker'], ['/en/tools', I.calc, 'Tools', 'Economic calendar, lot size, candlestick patterns'], ['/en/blog', I.doc, 'Blog', 'Guides, broker reviews, trading knowledge'], ['/app/register', I.phone, 'Backcom App', 'Track your rebates every day']],
    help: 'Still can’t find it? Message our support team:', helpLinks: [[CONTACT.telegram, 'Telegram'], ['https://wa.me/qr/7RCHRXO2AWDYB1', 'WhatsApp'], ['mailto:support%40backcom.io', 'Email']], home: 'Back To Home',
  },
};

function body(lang) {
  const t = T[lang];
  const ext = (h) => (/^https?:|^mailto:/.test(h) ? ' target="_blank" rel="noopener"' : '');
  return `<main id="main" tabindex="-1"><div class="bc-nf">
<section class="bc-nf-hero">
<p class="bc-nf-chip">${I.warn}<span>${t.chip}</span><code data-nf-path>/${lang}/…</code></p>
<p aria-hidden="true" class="bc-nf-num">404</p>
<span class="bc-nf-art"><img src="/assets/img/icons3d/bc-empty-state.webp" width="440" height="440" alt="${t.alt}" decoding="async"></span>
<h1 class="bc-nf-h1">${t.h1}</h1>
<p class="bc-nf-lead">${t.lead}</p>
<form role="search" class="bc-nf-search bc-input-group" action="/${lang}/blog" method="get"><label for="bc-nf-q" class="sr-only">${t.sLabel}</label>${I.search}<input id="bc-nf-q" type="search" name="q" placeholder="${t.sPh}" autocomplete="off"><button type="submit" class="bc-btn bc-btn--cta bc-cta">${t.sBtn}</button></form>
</section>
<div class="bc-nf-grid">
<section class="bc-nf-box"><h2>${t.readsH}</h2><p>${t.readsP}</p><ul class="bc-nf-posts">${t.reads.map(([h, x]) => `<li><a class="bc-nf-post" href="${h}"><span class="bc-nf-post-ic" aria-hidden="true">${I.doc}</span><span class="bc-nf-post-b"><span class="bc-nf-post-t">${x}</span><span class="bc-nf-post-u">${h}</span></span><span class="bc-nf-tag">Blog</span></a></li>`).join('')}</ul></section>
<section class="bc-nf-box"><h2>${t.partnersH}</h2><p>${t.partnersP}</p><ul class="bc-nf-partners">${PARTNERS.map(([s, n, img, v]) => `<li><a class="bc-broker-row" href="/${lang}/broker/${s}" data-track="cta_click" data-track-id="404_partner_${s}"><img src="${P + img}" alt="${n}" width="36" height="36" loading="lazy"><span class="bc-broker-row-name">${n}</span><span class="bc-broker-row-val">${t.upTo} <b>${v}</b>/lot</span></a></li>`).join('')}</ul></section>
</div>
<section style="margin-top:2.5rem"><h2 class="t-small t-ink-3" style="font-weight:600">${t.mostH}</h2><div class="bc-nf-tiles">${t.most.map(([h, ic, a, b]) => `<a class="bc-nf-tile" href="${h}"${ext(h)}><span class="bc-card-ic" aria-hidden="true">${ic}</span><span><span class="t-small t-ink" style="display:block;font-weight:600">${a}</span><span class="t-caption t-ink-4" style="display:block">${b}</span></span></a>`).join('')}</div></section>
<section class="bc-nf-help"><p class="t-small t-ink-3">${t.help}</p><div style="display:flex;flex-wrap:wrap;gap:.5rem">${t.helpLinks.map(([h, x]) => `<a class="bc-btn bc-btn--outline bc-btn--md bc-btn--square" href="${h}"${ext(h)}>${x}</a>`).join('')}</div><a class="bc-btn bc-btn--cta bc-btn--md bc-btn--square bc-cta" href="/${lang}">${t.home}</a></section>
</div></main>
<script>(function(){var p=location.pathname,c=document.querySelector('[data-nf-path]'),q=document.getElementById('bc-nf-q');if(c)c.textContent=p;if(q){var s=decodeURIComponent(p.split('/').filter(Boolean).slice(1).join(' ')).replace(/[-_/]+/g,' ').replace(/\\.html?$/,'').trim();if(s)q.value=s}})();</script>`;
}

export default async function (ctx) {
  const swap = `<meta name="robots" content="noindex"><script>if(/^\\/en(\\/|$)/.test(location.pathname)&&location.pathname!=='/en/404.html'){document.documentElement.style.visibility='hidden';fetch('/en/404.html').then(function(r){return r.text()}).then(function(t){document.open();document.write(t);document.close()}).catch(function(){document.documentElement.style.visibility=''})}</script>`;
  return ['vi', 'en'].map((lang) => ({
    url: lang === 'vi' ? '/404.html' : '/en/404.html',
    html: ctx.renderPage({ lang, url: `/${lang}`, title: T[lang].title, description: T[lang].lead, body: body(lang), bodyClass: 'page-404', head: lang === 'vi' ? swap : '<meta name="robots" content="noindex">' }),
  }));
}
