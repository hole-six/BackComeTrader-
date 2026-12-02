// T5b-blog shared helpers: icons (verbatim from backcom.io), i18n strings, formatting, card templates.
import { filterBrokers } from '../../config/brokers.mjs';
import { SOCIALS } from '../../config/brand.mjs';
// Helper module: build.mjs imports every .mjs under src/pages, so it exports a no-op default.
export default async () => [];

export const esc = (s = '') => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// text that may already contain entities (&amp;) from the source: decode first, then escape once
export const dec = (s = '') => String(s ?? '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
export const t2h = (s) => esc(dec(s));

// ---------------------------------------------------------------- icons (copied from backcom.io markup)
const sv = (inner, { sw = 2, fill = 'none', cls = '', extra = '', cap = 'round', join = 'round' } = {}) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${fill}"${fill === 'none' ? ` stroke="currentColor" stroke-width="${sw}" stroke-linecap="${cap}"${join ? ` stroke-linejoin="${join}"` : ''}` : ''}${cls ? ` class="${cls}"` : ''}${extra}>${inner}</svg>`;
export const I = {
  list: (c = '') => sv('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', { sw: 2.2, join: '', cls: c }),
  chevDown: (c = '') => sv('<path d="m6 9 6 6 6-6"/>', { cls: c }),
  chevDownB: (c = '') => sv('<path d="m6 9 6 6 6-6"/>', { sw: 2.4, cls: c }),
  close: (c = '') => sv('<path d="M6 6l12 12M18 6 6 18"/>', { join: '', cls: c }),
  up: (c = '') => sv('<path d="M12 19V5M5 12l7-7 7 7"/>', { cls: c }),
  verified: (label) => `<svg viewBox="0 0 24 24" role="img" aria-label="${esc(label)}" class="bcp-verified"><path d="M12 1.6l2.2 1.6 2.7-.2 1 2.5 2.4 1.3-.3 2.7 1.6 2.2-1.6 2.2.3 2.7-2.4 1.3-1 2.5-2.7-.2L12 22.4l-2.2-1.6-2.7.2-1-2.5-2.4-1.3.3-2.7L2.4 12.3 4 10.1l-.3-2.7 2.4-1.3 1-2.5 2.7.2z"/><path d="M8 12.2l2.6 2.6L16.2 9.2" fill="none" stroke="var(--color-page)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  fb: (c = '') => sv('<path d="M7 10v4h3v7h4v-7h3l1-4h-4V8a1 1 0 0 1 1-1h3V3h-3a5 5 0 0 0-5 5v2H7"/>', { sw: 1.75, cls: c }),
  tg: (c = '') => sv('<path d="m15 10-4 4 6 6 4-16-18 7 4 2 2 6 3-4"/>', { sw: 1.75, cls: c }),
  x: (c = '') => sv('<path d="M4 4l11.7 16H20L8.3 4z"/><path d="m4 20 6.8-6.8m2.4-2.4L20 4"/>', { sw: 1.75, cls: c }),
  link: (c = '') => sv('<path d="m9 15 6-6"/><path d="m11 6 .46-.54a5 5 0 0 1 7.08 7.08l-.54.46"/><path d="m13 18-.4.53a5.07 5.07 0 0 1-7.12 0 4.97 4.97 0 0 1 0-7.07l.52-.46"/>', { sw: 1.75, cls: c }),
  check: (c = '') => sv('<path d="M20 6 9 17l-5-5"/>', { sw: 1.75, cls: c }),
  share: (c = '') => sv('<path d="M8 9H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1"/><path d="M12 14V3"/><path d="m9 6 3-3 3 3"/>', { sw: 1.75, cls: c }),
  summary: (c = '') => sv('<path d="M4 6h16M4 12h10M4 18h7"/>', { join: '', cls: c }),
  prev: (c = '') => sv('<path d="m15 18-6-6 6-6"/>', { sw: 2.4, cls: c }),
  next: (c = '') => sv('<path d="m9 18 6-6-6-6"/>', { sw: 2.4, cls: c }),
  star: (c = '') => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"${c ? ` class="${c}"` : ''}><path d="m12 2 2.9 6.3 6.9.7-5.1 4.6 1.4 6.8L12 17.8 5.9 20.4l1.4-6.8L2.2 9l6.9-.7z"/></svg>`,
  arrow: (c = '') => sv('<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>', { sw: 2.4, cls: c }),
  arrowR: (c = '') => sv('<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>', { sw: 2.2, cls: c }),
  warn: (c = '') => sv('<path d="m21.73 18-8-14a2 2 0 0 0-3.46 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>', { sw: 2.2, cls: c }),
  warn2: (c = '') => sv('<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/>', { sw: 2.2, cls: c }),
  info: (c = '') => sv('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', { cls: c }),
  chevR: (c = '') => sv('<path d="M9 6l6 6-6 6"/>', { cls: c }),
  clock: (c = '') => sv('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', { join: '', cls: c }),
  search: (c = '') => sv('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', { cls: c }),
  tgSolid: (c = '') => sv('<path d="m15 10-4 4 6 6 4-16-18 7 4 2 2 6 3-4"/>', { cls: c }),
  fbFill: (c = '') => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"${c ? ` class="${c}"` : ''}><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>`,
  tgFill: (c = '') => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"${c ? ` class="${c}"` : ''}><path d="M21.8 4.3 2.9 11.6c-1.1.4-1.1 1.1-.2 1.4l4.8 1.5L18.5 7c.5-.3 1-.15.6.2l-9 8.1-.35 5c.45 0 .65-.2.9-.45l2.2-2.1 4.5 3.3c.85.5 1.45.25 1.65-.8l3-14c.3-1.3-.5-1.9-1.4-1.5z"/></svg>`,
  xFill: (c = '') => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"${c ? ` class="${c}"` : ''}><path d="M18.9 1.6h3.6l-7.9 9 9.3 12.3h-7.3l-5.7-7.5-6.5 7.5H.7l8.4-9.7L0 1.6h7.5l5.1 6.8zM17.6 20.7h2L6.4 3.4h-2z"/></svg>`,
  ttFill: (c = '') => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"${c ? ` class="${c}"` : ''}><path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 1 1-2.59-2.59c.27 0 .53.04.78.12V9.77a5.76 5.76 0 0 0-.78-.06A5.69 5.69 0 1 0 15.55 15V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3a4.34 4.34 0 0 1-3.25-1.48z"/></svg>`,
  ytFill: (c = '') => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"${c ? ` class="${c}"` : ''}><path d="M23.5 6.2a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.51A3.02 3.02 0 0 0 .5 6.2 31.5 31.5 0 0 0 0 12a31.5 31.5 0 0 0 .5 5.8 3.02 3.02 0 0 0 2.12 2.14c1.88.51 9.38.51 9.38.51s7.5 0 9.38-.51a3.02 3.02 0 0 0 2.12-2.14A31.5 31.5 0 0 0 24 12a31.5 31.5 0 0 0-.5-5.8zM9.6 15.5V8.5l6.2 3.5-6.2 3.5z"/></svg>`,
  ratingStar: (size) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor" aria-hidden="true"><path d="M12 2.4l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>`,
  copy: (c = '') => sv('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>', { sw: 1.8, cls: c }),
};

// "Follow us" row of the community box: our socials from src/config/brand.mjs SOCIALS (docs/DECISIONS.md "Socials",
// 2026-12-02). backcom.io's old facebook / x / tiktok / youtube handles are not ours (X has no new account; this row has no TikTok icon).
const SOCIAL_ICON = { facebook: 'fb', telegram: 'tg', youtube: 'yt' };
const SOCIAL_ROW = SOCIALS.filter((so) => SOCIAL_ICON[so.key]).map((so) => [so.href, so.label, SOCIAL_ICON[so.key]]);

// ---------------------------------------------------------------- i18n (verbatim source strings)
export const S = {
  vi: {
    tocTitle: 'Mục Lục', tocNav: 'Mục lục', read: 'Đã đọc', leftTpl: 'còn khoảng {n} phút', close: 'Đóng', backTop: 'Lên đầu bài',
    home: 'Trang Chủ', reviewer: 'Người Duyệt:', reviewerBox: 'Người Duyệt', verified: 'Tác giả đã xác minh', published: 'Đăng', updated: 'Cập nhật',
    minRead: 'phút đọc', share: 'Chia sẻ', copy: 'Sao chép link', copied: 'Đã sao chép', summary: 'Tóm tắt',
    prev: 'Trước', next: 'Sau', ratingSr: 'Điểm đánh giá', newTab: '(mở tab mới)',
    feedback: 'Bài viết có hữu ích không?', about: 'Về Tác Giả', viewAll: 'Xem Tất Cả Bài Viết',
    discTitle: 'Tuyên bố miễn trừ trách nhiệm', discRead: 'Đọc đầy đủ', more: 'Xem thêm', less: 'Thu gọn', discHref: '/vi/risk-disclaimer',
    disc: 'Giao dịch Tài Sản Mã Hóa, Forex và CFD liên quan đến rủi ro đáng kể và có thể dẫn đến mất vốn đầu tư của bạn. Bạn không nên đầu tư nhiều hơn số tiền bạn có thể để mất và nên đảm bảo rằng bạn hiểu đầy đủ các rủi ro liên quan. Giao dịch các sản phẩm đòn bẩy có thể không phù hợp cho tất cả các nhà đầu tư. Trước khi giao dịch, vui lòng xem xét mức độ kinh nghiệm, mục tiêu đầu tư của bạn và tìm kiếm tư vấn tài chính độc lập nếu cần thiết. Vui lòng đọc tài liệu pháp lý của chúng tôi và đảm bảo rằng bạn hiểu đầy đủ các rủi ro trước khi bạn đưa ra bất kỳ quyết định giao dịch nào.',
    comTitle: 'Tham Gia Cộng Đồng', comAccent: 'BackComTrader', comTail: '',
    comDesc: 'Cập nhật thông tin hoàn phí giao dịch, kinh nghiệm trade, ưu đãi từ sàn và kết nối với hàng ngàn trader trên toàn thế giới.',
    comBtns: [{ href: 'https://t.me/+E1NRq9da-H5hYzA1', label: 'Forex Channel' }, { href: 'https://t.me/+mzGAQIpykOtjYmJl', label: 'Crypto Channel' }],
    follow: 'Theo dõi chúng tôi:',
    socials: SOCIAL_ROW,
    brokersTitle: 'Sàn Forex Uy Tín', related: 'Bài Viết Liên Quan', seeAll: 'Xem tất cả',
    zoom: 'Xem ảnh', zoomPrev: 'Ảnh trước', zoomNext: 'Ảnh sau',
    rateLabels: ['Tệ', 'Chưa tốt', 'Ổn', 'Hay', 'Rất hay'], rateAria: 'Đánh giá bài viết', votes: 'lượt bình chọn của độc giả', noVotes: 'Chưa có bình chọn của độc giả', // real reader votes (docs/DECISIONS.md: labelled as reader votes)
    tcxBadge: '★ Đề xuất', tcxTitle: 'Top sàn Forex uy tín 2026', tcxCta: 'Đăng ký',
    swipe: 'Vuốt ngang để xem đủ bảng →', codeLabel: 'Mã:', copyCodeTitle: 'Sao chép mã & mở link đăng ký', notFound: 'Không Tìm Thấy Trang', offline: 'Chưa kết nối được máy chủ dữ liệu. Bạn có thể nhắn đội hỗ trợ để được kiểm tra thủ công:', timer: 'Thời gian còn lại của ưu đãi hôm nay',
    checker: 'Mở công cụ kiểm tra tài khoản', results: 'Kết quả cho', noResults: 'Không tìm thấy bài viết nào cho từ khoá này.',
    searchTitle: 'Tìm kiếm', mktParam: 'thi-truong', dateLocale: 'dmy',
  },
  en: {
    tocTitle: 'Table of Contents', tocNav: 'Table of contents', read: 'Read', leftTpl: 'about {n} min left', close: 'Close', backTop: 'Back to top',
    home: 'Home', reviewer: 'Reviewed By', reviewerBox: 'Reviewed By', verified: 'Verified author', published: 'Published', updated: 'Updated',
    minRead: 'min read', share: 'Share', copy: 'Copy link', copied: 'Copied', summary: 'Summary',
    prev: 'Previous', next: 'Next', ratingSr: 'Rating', newTab: '(opens in a new tab)',
    feedback: 'Was this article helpful?', about: 'About The Author', viewAll: 'View All Articles',
    discTitle: 'Disclaimer', discRead: 'Read in full', more: 'Read more', less: 'Show less', discHref: '/en/risk-disclaimer',
    disc: 'Trading Crypto Assets, Forex and CFDs involves significant risk and may result in the loss of your invested capital. You should not invest more than you can afford to lose and should make sure you fully understand the risks involved. Trading leveraged products may not be suitable for all investors. Before trading, please consider your level of experience and investment objectives, and seek independent financial advice if necessary. Please read our legal documents and make sure you fully understand the risks before making any trading decision.',
    comTitle: 'Join The', comAccent: 'BackComTrader', comTail: 'Community',
    comDesc: 'Get the latest on trading rebates, trading tips, and broker deals — and connect with thousands of traders worldwide.',
    comBtns: [{ href: 'https://t.me/backcomtradervn', label: 'Join The Telegram Community' }],
    follow: 'Follow us:',
    socials: SOCIAL_ROW,
    brokersTitle: 'Trusted Forex Brokers', related: 'Related Posts', seeAll: 'View all',
    zoom: 'Image viewer', zoomPrev: 'Previous image', zoomNext: 'Next image',
    rateLabels: ['Poor', 'Fair', 'Good', 'Great', 'Excellent'], rateAria: 'Rate this post', votes: 'reader votes', noVotes: 'No reader votes yet',
    tcxBadge: '★ Recommended', tcxTitle: 'Top Trusted Forex Brokers 2026', tcxCta: 'Register',
    swipe: 'Swipe to see the full table →', codeLabel: 'Code:', copyCodeTitle: 'Copy code & open registration', notFound: 'Page Not Found', offline: 'The data server cannot be reached right now. Message our support team for a manual check:', timer: "Time left on today's offer",
    checker: 'Open the account checker', results: 'Results for', noResults: 'No articles found for this keyword.',
    searchTitle: 'Search', mktParam: 'thi-truong', dateLocale: 'dmy',
  },
};

// Article-page author box overrides (the source shows a different display name/role/bio on posts than on /author pages)
export const AUTHOR_POST = {
  vi: {
    backcom: { name: 'Ban Biên Tập BackComTrader', role: 'Đội Ngũ Biên Tập BackComTrader', bio: 'Tài khoản chung của đội ngũ biên tập BackComTrader.', avatar: '/assets/img/blog/backcom-icon.svg' },
  },
  en: {
    backcom: { name: 'BackComTrader Editorial Team', role: '', bio: 'The shared account of the BackComTrader editorial team.', avatar: '/assets/img/blog/backcom-icon.svg' },
  },
};
// local copies of the author avatars (downloaded into assets/img/blog)
export const AVATARS = {
  backcom: '/assets/img/blog/backcom-icon.svg', jack: '/assets/img/blog/jack-lambo.webp',
  mrdat: '/assets/img/blog/astro-panda.webp', bermouth: '/assets/img/blog/cyber-owl.webp',
};
// header avatar on posts (mrdat still uses the WordPress gravatar there)
export const HEADER_AVATARS = { mrdat: '/assets/img/blog/gravatar-mrdat.png' };

// Sidebar broker list + sidebar/inline ad (source: BlogPostAside / ExnessAdBanner)
// supported brokers only (src/config/brokers.mjs, docs/DECISIONS.md "Supported brokers" 2026-12-02)
export const SIDE_BROKERS = filterBrokers([
  { name: 'Exness', slug: 'exness', logo: '/assets/img/blog/exness.jpeg' },
  { name: 'HFM', slug: 'hfm', logo: '/assets/img/blog/hfm.jpg' },
  { name: 'XM', slug: 'xm', logo: '/assets/img/blog/xm.png' },
  { name: 'Vantage', slug: 'vantage', logo: '/assets/img/blog/vantage.webp' },
], 'slug');
// Top brokers carousel defaults (source chunk 12912) — used when a post has the block but no data
const TCX_ALL = [
  { name: 'Exness', href: 'https://one.toexness.com/a/bc1000', logo: '/assets/img/blog/tcx-exness.webp', pct: '100' }, // owner's partner link (docs/DECISIONS.md)
  { name: 'XM', href: 'https://go.backcom.io/xm', logo: '/assets/img/blog/tcx-xm.webp', pct: '90' },
  { name: 'HFM', href: 'https://go.backcom.io/hfm', logo: '/assets/img/blog/tcx-hfm.webp', pct: '100' },
  { name: 'Vantage', href: 'https://go.backcom.io/vantage', logo: '/assets/img/blog/vantage.webp', pct: '100' },
  { name: 'IC Markets', href: 'https://ic.com/?camp=95095', logo: '/assets/img/blog/tcx-icmarkets.webp', lot: '4' },
  { name: 'VTMarkets', href: 'https://vtm.pro/la5-com/vi/0kpZyuRX', logo: '/assets/img/blog/tcx-vtmarkets.webp', pct: '100' },
  { name: 'ECMarkets', href: 'https://go.backcom.io/ecmarkets', logo: '/assets/img/blog/tcx-ecmarkets.webp', pct: '100' },
  { name: 'Ultima', href: 'https://ultgo.com/la-com/ENGLISH/BX0KiiF3', logo: '/assets/img/blog/tcx-ultima.webp', pct: '100' },
];
// the carousel offers supported brokers only (docs/DECISIONS.md "Supported brokers" 2026-12-02); logos stay known for all
export const TCX = filterBrokers(TCX_ALL, 'name');
const LOGO_BY_NAME = Object.fromEntries(TCX_ALL.map((b) => [b.name.toLowerCase().replace(/\s+/g, ''), b.logo]));
export const tcxLogo = (name) => LOGO_BY_NAME[String(name || '').toLowerCase().replace(/\s+/g, '')] || '';

// ---------------------------------------------------------------- formatting
const pad = (n) => String(n).padStart(2, '0');
export function parseDate(s) {
  if (!s) return null;
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
}
export const fmtDot = (s) => { const d = parseDate(s); return d ? `${pad(d.d)}.${pad(d.m)}.${d.y}` : ''; }; // listing cards
export const fmtSlash = (s) => { const d = parseDate(s); return d ? `${pad(d.d)}/${pad(d.m)}/${d.y}` : ''; }; // article/related
export const isoTime = (p) => p.publishedAt || (p.published ? `${p.published}T00:00:00+00:00` : '');

// Source TOC text: capitalize each word, but keep camelCase tokens (e.g. "iPhone") as written
export const tocText = (s) => esc(dec(s)).split(/(\s+)/).map((w) => (/^[a-z]+[A-Z]/.test(w) ? `<span class="bcx-nc">${w}</span>` : w)).join('');

// srcset for images that have a "-card" variant (480w) next to the full-size one
export function coverAttrs(p, sizes) {
  const full = p.cover || '';
  const card = p.coverCard || '';
  if (card && full && card !== full) return `src="${esc(full)}" srcset="${esc(card)} 480w, ${esc(full)} 1920w" sizes="${esc(sizes)}"`;
  return `src="${esc(full || card)}"`;
}
