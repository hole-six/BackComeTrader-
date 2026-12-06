/* BackComTrader — indicator library views (pure HTML-string builders, no DOM). Shared by the app page
 * (assets/js/app/chi-bao.js), the public teaser (assets/js/pages/indicators-public.js) and the build, which prerenders
 * the teaser for search engines (src/pages/indicators/index.mjs). Item shape: GET /api/user|public/indicators
 * (server/routes/indicators.mjs).
 *
 * ctx = { lang: 'vi'|'en', mode: 'app'|'public', partner?, emailVerified?, appBase: '/vi/app'|'/app', botEaHref }
 */
import { renderMd, escHtml as esc, plainMd } from './indicator-md.js';
import { kitHtml } from './indicators-kit.js';

export const STR = {
  vi: {
    eyebrow: 'Thư viện chỉ báo · MetaTrader', h1a: 'Chỉ báo độc quyền', h1b: 'miễn phí cho thành viên',
    lead: 'Chỉ báo MT5 do đội ngũ trader của BackComTrader chọn lọc: tải về miễn phí, xem video hướng dẫn ngay trên trang và cài đặt trong 2 phút.',
    statItems: 'chỉ báo', statDl: 'lượt tải', statFree: 'Miễn phí 100%',
    search: 'Tìm chỉ báo, mã, thẻ…', all: 'Tất cả', empty: 'Không có chỉ báo phù hợp.', emptyLib: 'Thư viện đang được cập nhật. Quay lại sớm nhé!',
    spotlight: 'Nổi bật', isNew: 'Mới', partners: 'Đối tác', version: 'Phiên bản', size: 'Dung lượng', updated: 'Cập nhật',
    format: 'Định dạng', downloads: 'Lượt tải', sha: 'SHA-256', copy: 'Sao chép', copied: 'Đã sao chép',
    by: 'Tác giả', view: 'Xem chi tiết', watch: 'Xem video hướng dẫn', play: 'Phát video hướng dẫn',
    dl: 'Tải miễn phí', dlBusy: 'Đang chuẩn bị file…', dlStarted: 'Đang tải xuống {name}',
    dlLogin: 'Đăng nhập để tải miễn phí', dlLocked: 'Dành cho đối tác BackComTrader', dlLockedHint: 'Trở thành đối tác (miễn phí) để mở khoá chỉ báo này.',
    dlLockedCta: 'Cách trở thành đối tác', dlVerify: 'Xác minh email để tải', dlNoFile: 'File đang được cập nhật',
    dlHint: 'Miễn phí · không quảng cáo · file gốc từ tác giả', dlLoginHint: 'Tạo tài khoản miễn phí trong 30 giây, tải ngay sau khi đăng nhập.',
    err429: 'Bạn tải hơi nhanh. Thử lại sau {s} giây.', errDl: 'Chưa tải được file. Thử lại sau.', errLoad: 'Không tải được thư viện.', retry: 'Thử lại',
    back: 'Thư viện chỉ báo', navAbout: 'Giới thiệu', navInstall: 'Cài đặt', navGuide: 'Hướng dẫn', navFaq: 'Hỏi đáp', navLog: 'Phiên bản',
    features: 'Điểm nổi bật', about: 'Giới thiệu', install: 'Cài đặt trong 6 bước', installN: 'Cài đặt trong {n} bước', installSub: 'Làm theo thứ tự, mất khoảng 2 phút.',
    guide: 'Hướng dẫn sử dụng', faq: 'Câu hỏi thường gặp', changelog: 'Lịch sử phiên bản', current: 'Hiện tại', risk: 'Cảnh báo rủi ro',
    step: 'Bước', openChart: 'Mở chỉ báo trên biểu đồ', openChartHint: 'Cần chỉ báo cơ bản (MA, RSI, MACD…)? Dùng ngay trên biểu đồ của BackComTrader.',
    files: 'file', sha_check: 'Đối chiếu mã này với file bạn tải về để chắc chắn file nguyên vẹn.',
    tabAll: 'Tất cả', tabMt5: 'Tải MetaTrader 5', tabMt4: 'Tải MetaTrader 4', h1Mt5: 'Tải MetaTrader 5', h1Mt4: 'Tải MetaTrader 4', h1bPlat: 'và chỉ báo miễn phí',
    leadMt5: 'Tải MetaTrader 5 chính thức, xem video cài đặt và làm theo hướng dẫn từng bước, rồi lấy chỉ báo MT5 miễn phí bên dưới.',
    leadMt4: 'Tải MetaTrader 4 chính thức, xem video cài đặt và làm theo hướng dẫn từng bước, rồi lấy chỉ báo MT4 miễn phí bên dưới.',
    emptyMt4: 'Chỉ báo MT4 đang được cập nhật', emptyMt4D: 'Đội ngũ đang chuẩn bị các bản MT4. Trong lúc chờ, bạn có thể dùng ngay các chỉ báo MT5.',
    emptyMt5: 'Chỉ báo MT5 đang được cập nhật', emptyMt5D: 'Quay lại sớm nhé, các chỉ báo mới đang được chuẩn bị.', seeMt5: 'Xem chỉ báo MT5', seeAll: 'Xem tất cả chỉ báo',
    fileFor: 'File {pf}', notesFor: 'Lưu ý cho {pf}', videoFor: 'Video {pf}',
  },
  en: {
    eyebrow: 'Indicator library · MetaTrader', h1a: 'Exclusive indicators', h1b: 'free for members',
    lead: 'MT5 indicators picked by the BackComTrader trading team: download free, watch the video guide right here and install in two minutes.',
    statItems: 'indicators', statDl: 'downloads', statFree: '100% free',
    search: 'Search indicators, symbols, tags…', all: 'All', empty: 'No indicator matches.', emptyLib: 'The library is being updated. Check back soon!',
    spotlight: 'Featured', isNew: 'New', partners: 'Partners', version: 'Version', size: 'Size', updated: 'Updated',
    format: 'Format', downloads: 'Downloads', sha: 'SHA-256', copy: 'Copy', copied: 'Copied',
    by: 'Author', view: 'View details', watch: 'Watch the video guide', play: 'Play the video guide',
    dl: 'Free download', dlBusy: 'Preparing the file…', dlStarted: 'Downloading {name}',
    dlLogin: 'Sign in to download free', dlLocked: 'For BackComTrader partners', dlLockedHint: 'Become a partner (free) to unlock this indicator.',
    dlLockedCta: 'How to become a partner', dlVerify: 'Verify your e-mail to download', dlNoFile: 'File is being updated',
    dlHint: 'Free · no ads · original file from the author', dlLoginHint: 'Create a free account in 30 seconds and download right after signing in.',
    err429: 'Too many downloads. Try again in {s} seconds.', errDl: 'Could not get the file. Try again later.', errLoad: 'Could not load the library.', retry: 'Retry',
    back: 'Indicator library', navAbout: 'About', navInstall: 'Install', navGuide: 'Guide', navFaq: 'FAQ', navLog: 'Versions',
    features: 'Highlights', about: 'About', install: 'Install in 6 steps', installN: 'Install in {n} steps', installSub: 'Follow the order; it takes about two minutes.',
    guide: 'How to use it', faq: 'Frequently asked questions', changelog: 'Version history', current: 'Current', risk: 'Risk warning',
    step: 'Step', openChart: 'Open indicators on the chart', openChartHint: 'Need the basics (MA, RSI, MACD…)? Use them right on the BackComTrader chart.',
    files: 'file', sha_check: 'Compare this code with the file you downloaded to be sure it is intact.',
    tabAll: 'All', tabMt5: 'Download MetaTrader 5', tabMt4: 'Download MetaTrader 4', h1Mt5: 'Download MetaTrader 5', h1Mt4: 'Download MetaTrader 4', h1bPlat: 'and free indicators',
    leadMt5: 'Get the official MetaTrader 5, watch the install video and follow the step-by-step guide, then pick up the free MT5 indicators below.',
    leadMt4: 'Get the official MetaTrader 4, watch the install video and follow the step-by-step guide, then pick up the free MT4 indicators below.',
    emptyMt4: 'MT4 indicators are on the way', emptyMt4D: 'The team is preparing MT4 builds. Meanwhile, the MT5 indicators are ready to use.',
    emptyMt5: 'MT5 indicators are on the way', emptyMt5D: 'Check back soon: new indicators are being prepared.', seeMt5: 'See MT5 indicators', seeAll: 'See all indicators',
    fileFor: '{pf} file', notesFor: 'Notes for {pf}', videoFor: '{pf} video',
  },
};
export const S = (lang) => STR[lang === 'en' ? 'en' : 'vi'];
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v[k] == null ? '' : v[k]));

// ------------------------------------------------------------------------------------------------ icons
const P = {
  download: '<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/>',
  folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2h3.6l2 2.2h7.4a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  paste: '<rect x="6" y="4.5" width="12" height="16" rx="2"/><path d="M9.5 4.5V3.8c0-.4.3-.8.8-.8h3.4c.5 0 .8.4.8.8v.7"/><path d="M9.5 11h5M9.5 14.5h5"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4.5V9h-4.5"/>',
  drag: '<path d="m6 3.5 12 7.2-5.3 1.4 3.4 6-2.3 1.3-3.4-6-3.9 3.9z"/>',
  check: '<circle cx="12" cy="12" r="8.5"/><path d="m8.3 12.3 2.5 2.5 5-5.3"/>',
  spark: '<path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.5l-1.9-5.7-5.6-1.9L10.1 9z"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4.5 7 7.5 6 7.5-6"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  shield: '<path d="M12 3.5 5 6.3v5.2c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6.3z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  alert: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17h.01"/>',
  chart: '<path d="M4 19.5h16"/><path d="M7 16V9M12 16V5.5M17 16v-4"/>',
  wave: '<path d="M3 12h2.5l2-5 3.5 10 3-8 2 3h5"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
};
export const icon = (name, cls = '') => `<svg class="ib-ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name] || P.spark}</svg>`;
const STEP_ICONS = ['download', 'folder', 'paste', 'refresh', 'drag', 'check'];

// ------------------------------------------------------------------------------------------------ formatting
export function fmtSize(b) {
  const n = Number(b) || 0;
  if (n >= 1048576) return (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB';
  if (n >= 1024) return Math.round(n / 1024) + ' KB';
  return n + ' B';
}
export function fmtDate(iso, lang) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (x) => String(x).padStart(2, '0');
  return lang === 'en' ? `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}` : `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}
export const fmtNum = (n, lang) => Number(n || 0).toLocaleString(lang === 'en' ? 'en-US' : 'vi-VN');
/** One language's content, falling back to Vietnamese field by field. */
export function contentOf(item, lang) {
  const c = (item && item.content) || {};
  const vi = c.vi || {}; const en = c.en || {};
  if (lang !== 'en') return vi;
  const pick = (k) => (Array.isArray(en[k]) ? (en[k].length ? en[k] : vi[k]) : (en[k] || vi[k]));
  return { summary: pick('summary'), features: pick('features'), about: pick('about'), steps: pick('steps'), guide: pick('guide'), faq: pick('faq'), disclaimer: pick('disclaimer') };
}
export const ytThumb = (id) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
export const ytThumbHd = (id) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/maxresdefault.jpg`;
export const ytEmbed = (id) => `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
const fileExt = (f, pf) => (f && f.ext ? '.' + f.ext : pf === 'MT4' ? '.ex4' : '.ex5');
/** Platforms an item is offered for (from its files, else the declared platform). */
export const platformsOf = (item) => (item.platforms && item.platforms.length ? item.platforms : item.platform === 'BOTH' ? ['MT5', 'MT4'] : [item.platform || 'MT5']);
/** Current files, one per platform: [[platform, file], …] */
export const filesOf = (item) => { const m = item.files_by_platform || {}; const out = ['MT5', 'MT4'].filter((p) => m[p]).map((p) => [p, m[p]]); return out.length || !item.file ? out : [[item.file.platform || 'MT5', item.file]]; };
export const itemHash = (item) => '#' + item.slug;
/** Lower-cased haystack for search. */
export function searchText(item, lang) {
  const c = contentOf(item, lang);
  return [item.name, item.name_en, item.author, item.symbol, ...platformsOf(item), ...(item.tags || []), c.summary, ...(c.features || [])].join(' ').toLowerCase();
}

// ------------------------------------------------------------------------------------------------ pieces
/** Click-to-play YouTube: a poster button; the iframe (youtube-nocookie) is created only on click. */
/** The guide video for a platform page: the platform's own video, else the shared one. On "all": the first platform's. */
export function videoOf(item, pf) {
  const v = item.videos || {};
  if (pf) return v[pf] || item.youtube_id || '';
  for (const p of platformsOf(item)) if (v[p]) return v[p];
  return v.MT5 || v.MT4 || item.youtube_id || '';
}
/** Current files shown on a page: on /mt4 or /mt5 only that platform's. */
export const filesFor = (item, pf) => filesOf(item).filter(([p]) => !pf || p === pf);

export function videoHtml(item, lang, { size = '', pf = '' } = {}) {
  const yt = videoOf(item, pf);
  if (!yt) {
    return `<div class="ib-video ib-video--none${size ? ' ib-video--' + size : ''}" aria-hidden="true">${posterArt(item)}</div>`;
  }
  return videoFacade(yt, item.name, lang, size);
}
/** Click-to-play poster (the youtube-nocookie iframe is created on click only, assets/js/app/indicators-ui.js). */
export function videoFacade(id, title, lang, size = '', cap = '') {
  const s = S(lang);
  return `<div class="ib-video${size ? ' ib-video--' + size : ''}" data-ib-video="${esc(id)}" data-ib-title="${esc(title)}">
  <button type="button" class="ib-video-btn" aria-label="${esc(s.play)}: ${esc(title)}">
    <img src="${size === 'kit' || size === 'lg' ? ytThumbHd(id) : ytThumb(id)}" onerror="this.onerror=null;this.src='${ytThumb(id)}'" alt="" loading="${size === 'kit' ? 'eager' : 'lazy'}" decoding="async" width="${size === 'kit' || size === 'lg' ? 1280 : 480}" height="${size === 'kit' || size === 'lg' ? 720 : 360}">
    <span class="ib-video-shade"></span>
    <span class="ib-play">${icon('play')}</span>
    <span class="ib-video-cap${cap ? ' is-title' : ''}">${icon('spark')}${esc(cap || s.watch)}</span>
  </button>
</div>`;
}
/** Decorative supply/demand art when an item has neither cover nor video. */
function posterArt(item) {
  return `<svg class="ib-art" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="ibg${item.id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b1a17"/><stop offset="1" stop-color="#0c0c0e"/></linearGradient></defs><rect width="320" height="180" fill="url(#ibg${item.id})"/><rect x="0" y="28" width="320" height="26" fill="rgb(255 107 99 / .16)"/><rect x="0" y="122" width="320" height="26" fill="rgb(61 220 140 / .14)"/><path d="M10 120 40 96 62 110 92 70 120 88 150 48 182 64 210 40 242 92 272 76 310 120" fill="none" stroke="#FFC72C" stroke-width="3" stroke-linejoin="round"/></svg>`;
}
function coverHtml(item, pf) {
  const yt = videoOf(item, pf);
  if (item.cover_url) return `<img class="ib-cover-img" src="${esc(item.cover_url)}" alt="" loading="lazy" decoding="async">`;
  if (yt) return `<img class="ib-cover-img" src="${ytThumb(yt)}" alt="" loading="lazy" decoding="async" width="480" height="360">`;
  return posterArt(item);
}
function badges(item, lang, { big = false } = {}) {
  const s = S(lang);
  const out = platformsOf(item).map((p) => `<span class="ib-badge ib-badge--pf">${esc(p)}</span>`);
  if (item.is_new) out.push(`<span class="ib-badge ib-badge--new">${esc(s.isNew)}</span>`);
  if (item.partners_only) out.push(`<span class="ib-badge ib-badge--lock">${icon('lock')}${esc(s.partners)}</span>`);
  if (big && item.symbol) out.push(`<span class="ib-badge">${esc(item.symbol)}</span>`);
  return `<span class="ib-badges">${out.join('')}</span>`;
}
const tagsHtml = (item) => (item.tags && item.tags.length ? `<ul class="ib-tags">${item.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '');
function featuresHtml(c, cls = '') {
  const f = (c.features || []).filter(Boolean);
  return f.length ? `<ul class="ib-feats ${cls}">${f.map((x) => `<li>${icon('check')}<span>${esc(x)}</span></li>`).join('')}</ul>` : '';
}

/** The download area: what it shows depends on who is looking (public visitor, locked, unverified, ready). */
export function ctaHtml(item, ctx, { compact = false } = {}) {
  const s = S(ctx.lang);
  const appHref = `${ctx.appBase}/chi-bao?i=${encodeURIComponent(item.slug)}`;
  let btn; let hint;
  if (ctx.mode === 'public') {
    btn = `<a class="ib-dl" href="${appHref}" data-track="cta_click" data-track-id="indicator_login_${esc(item.slug)}">${icon('download')}<span>${esc(s.dlLogin)}</span></a>`;
    hint = s.dlLoginHint;
  } else if (!filesFor(item, ctx.platform).length) {
    btn = `<span class="ib-dl is-off" aria-disabled="true">${icon('download')}<span>${esc(s.dlNoFile)}</span></span>`;
    hint = '';
  } else if (item.locked) {
    btn = `<a class="ib-dl is-lock" href="${ctx.botEaHref}">${icon('lock')}<span>${esc(s.dlLocked)}</span></a>`;
    hint = s.dlLockedHint;
  } else if (!ctx.emailVerified) {
    btn = `<a class="ib-dl is-off" href="${ctx.appBase}/verify-email">${icon('mail')}<span>${esc(s.dlVerify)}</span></a>`;
    hint = '';
  } else {
    const fs = filesFor(item, ctx.platform);
    btn = fs.map(([pf, f]) => `<button type="button" class="ib-dl" data-ib-dl="${item.id}" data-ib-pf="${pf}" data-track="cta_click" data-track-id="indicator_download_${esc(item.slug)}_${pf.toLowerCase()}">${icon('download')}<span data-ib-dl-t>${esc(s.dl)}${fs.length > 1 ? ' ' + pf : ''} (${esc(fileExt(f, pf))})</span></button>`).join('');
    hint = s.dlHint;
  }
  return `<div class="ib-cta${compact ? ' is-compact' : ''}"><div class="ib-cta-btns">${btn}</div>${hint && !compact ? `<p class="ib-cta-hint">${icon('shield')}<span>${esc(hint)}</span></p>` : ''}<p class="ib-cta-msg" data-ib-dl-msg role="status" aria-live="polite" hidden></p></div>`;
}

// ------------------------------------------------------------------------------------------------ library
export function heroHtml(items, ctx) {
  const s = S(ctx.lang);
  const total = items.reduce((a, i) => a + (Number(i.downloads) || 0), 0);
  return `<section class="ib-hero keep-dark" aria-labelledby="ib-h1">
  <svg class="ib-hero-art" viewBox="0 0 600 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect x="0" y="52" width="600" height="46" fill="rgb(255 107 99 / .10)"/><rect x="0" y="208" width="600" height="46" fill="rgb(61 220 140 / .09)"/>
    <g stroke="rgb(255 199 44 / .55)" stroke-width="2">${[30, 70, 110, 150, 190, 230, 270, 310, 350, 390, 430, 470, 510, 550].map((x, i) => {
      const y = [190, 170, 200, 150, 120, 140, 100, 80, 110, 150, 175, 160, 210, 190][i]; const h = [30, 40, 26, 44, 36, 30, 40, 34, 30, 38, 26, 34, 28, 36][i];
      return `<path d="M${x} ${y - 14}v${h + 28}"/><rect x="${x - 7}" y="${y}" width="14" height="${h}" rx="2" fill="${i % 3 ? 'rgb(255 199 44 / .35)' : 'rgb(255 107 99 / .35)'}" stroke="none"/>`;
    }).join('')}</g>
  </svg>
  <span class="ib-hero-glow" aria-hidden="true"></span>
  <div class="ib-hero-in">
    <p class="ib-eyebrow">${icon('wave')}${esc(s.eyebrow)}</p>
    <h1 id="ib-h1" class="ib-h1">${esc(ctx.platform === 'MT4' ? s.h1Mt4 : ctx.platform === 'MT5' ? s.h1Mt5 : s.h1a)} <span class="ib-gold">${esc(ctx.platform ? s.h1bPlat : s.h1b)}</span></h1>
    <p class="ib-lead">${esc(ctx.platform === 'MT4' ? s.leadMt4 : ctx.platform === 'MT5' ? s.leadMt5 : s.lead)}</p>
    <ul class="ib-stats">
      <li><b data-ib-stat="items">${fmtNum(items.length, ctx.lang)}</b><span>${esc(s.statItems)}</span></li>
      <li><b data-ib-stat="dl">${fmtNum(total, ctx.lang)}</b><span>${esc(s.statDl)}</span></li>
      <li><b>${icon('shield')}</b><span>${esc(s.statFree)}</span></li>
    </ul>
  </div>
</section>`;
}

/** Big featured block on the library: video first, then the name, gold highlights and the download button. */
export function spotlightHtml(item, ctx) {
  const s = S(ctx.lang);
  const c = contentOf(item, ctx.lang);
  return `<article class="ib-spot" aria-labelledby="ib-spot-${item.id}">
  <div class="ib-spot-media">${videoHtml(item, ctx.lang, { pf: ctx.platform })}</div>
  <div class="ib-spot-body">
    ${item.featured ? `<p class="ib-kicker">${icon('spark')}${esc(s.spotlight)}</p>` : ''}
    ${badges(item, ctx.lang, { big: true })}
    <h2 class="ib-spot-t" id="ib-spot-${item.id}"><a href="${itemHash(item)}" data-ib-open="${esc(item.slug)}">${esc(item.name)}</a></h2>
    ${item.author ? `<p class="ib-by">${icon('user')}${esc(s.by)}: <b>${esc(item.author)}</b>${item.version ? ` · v${esc(item.version)}` : ''}</p>` : ''}
    ${c.summary ? `<p class="ib-spot-sum">${esc(c.summary)}</p>` : ''}
    ${featuresHtml(c, 'is-spot')}
    <div class="ib-spot-actions">${ctaHtml(item, ctx, { compact: true })}<a class="ib-ghost" href="${itemHash(item)}" data-ib-open="${esc(item.slug)}">${esc(s.view)}</a></div>
  </div>
</article>`;
}

export function cardHtml(item, ctx) {
  const s = S(ctx.lang);
  const c = contentOf(item, ctx.lang);
  const fl = filesFor(item, ctx.platform);
  const meta = [fl.length > 1 ? fl.map(([p, f]) => `${p} v${esc(f.version)}`).join(' · ') : item.version ? `v${esc(item.version)}` : '', fl.length === 1 ? fmtSize(fl[0][1].size) : '', `${icon('download')}${fmtNum(item.downloads, ctx.lang)}`].filter(Boolean);
  return `<li class="ib-card" data-ib-card="${esc(item.slug)}">
  <a class="ib-card-a" href="${itemHash(item)}" data-ib-open="${esc(item.slug)}">
    <span class="ib-card-cover">${coverHtml(item, ctx.platform)}${videoOf(item, ctx.platform) ? `<span class="ib-card-play">${icon('play')}</span>` : ''}${badges(item, ctx.lang)}</span>
    <span class="ib-card-body">
      <span class="ib-card-t">${esc(item.name)}</span>
      ${c.summary ? `<span class="ib-card-sum">${esc(c.summary)}</span>` : ''}
      ${tagsHtml(item)}
      <span class="ib-card-meta">${meta.map((m) => `<span>${m}</span>`).join('')}</span>
    </span>
    <span class="ib-card-go">${esc(s.view)}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>
  </a>
</li>`;
}

export function toolbarHtml(items, ctx) {
  const s = S(ctx.lang);
  const platforms = ctx.platform ? [] : [...new Set(items.flatMap(platformsOf))];
  const tags = [...new Set(items.flatMap((i) => i.tags || []))].slice(0, 10);
  const chips = [['', s.all], ...platforms.map((p) => [`pf:${p}`, p]), ...tags.map((t) => [`tag:${t}`, t])];
  return `<div class="ib-tools" role="search">
  <label class="ib-search">${icon('search')}<input type="search" data-ib-q placeholder="${esc(s.search)}" aria-label="${esc(s.search)}" autocomplete="off"></label>
  ${chips.length > 2 ? `<div class="ib-chips" role="group">${chips.map(([v, l], i) => `<button type="button" class="ib-chip" data-ib-f="${esc(v)}" aria-pressed="${i === 0}">${esc(l)}</button>`).join('')}</div>` : ''}
</div>`;
}

/** Platform tabs (app: links to /chi-bao, /chi-bao/mt5, /chi-bao/mt4). */
function tabsHtml(all, ctx) {
  const s = S(ctx.lang);
  if (!ctx.hrefs) return '';
  const cur = ctx.platform || '';
  const n = (pf) => all.filter((i) => !pf || platformsOf(i).includes(pf)).length;
  // "Tải MetaTrader 5" on wide screens, "MT5" on phones (.ib-tab-l / .ib-tab-m, swapped under 520 px)
  const lab = (label, pf) => (pf ? `<span class="ib-tab-l">${esc(label)}</span><span class="ib-tab-m">${pf}</span>` : esc(label));
  const tab = (pf, label, href) => `<a class="ib-tab${cur === pf ? ' is-on' : ''}" href="${href}"${cur === pf ? ' aria-current="page"' : ''}>${lab(label, pf)}<span class="ib-tab-n">${n(pf)}</span></a>`;
  return `<nav class="ib-tabs" aria-label="MetaTrader">${tab('', s.tabAll, ctx.hrefs.all)}${tab('MT5', s.tabMt5, ctx.hrefs.mt5)}${tab('MT4', s.tabMt4, ctx.hrefs.mt4)}</nav>`;
}
/** Empty platform page (MT4 until the first .ex4 is uploaded). */
function emptyHtml(ctx) {
  const s = S(ctx.lang);
  const mt4 = ctx.platform === 'MT4';
  let go = '';
  if (ctx.hrefs) go = mt4 ? `<a class="ib-ghost" href="${ctx.hrefs.mt5}">${esc(s.seeMt5)}</a>` : `<a class="ib-ghost" href="${ctx.hrefs.all}">${esc(s.seeAll)}</a>`;
  const title = mt4 ? s.emptyMt4 : ctx.platform === 'MT5' ? s.emptyMt5 : s.emptyLib;
  const art = '<svg class="ib-emptyart" viewBox="0 0 120 90" aria-hidden="true"><rect x="6" y="18" width="108" height="14" rx="3" fill="rgb(255 107 99 / .18)"/><rect x="6" y="60" width="108" height="14" rx="3" fill="rgb(61 220 140 / .16)"/><path d="M10 62 30 48l14 8 18-24 16 10 16-18 16 22" fill="none" stroke="#FFC72C" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  return `<section class="ib-emptybox" role="status">${art}<h2 class="ib-h2">${esc(title)}</h2><p class="ib-sub">${esc(mt4 ? s.emptyMt4D : s.emptyMt5D)}</p>${go}</section>`;
}

export function libraryHtml(all, ctx) {
  const s = S(ctx.lang);
  const items = ctx.platform ? all.filter((i) => platformsOf(i).includes(ctx.platform)) : all;
  const spot = items.find((i) => i.featured) || items[0];
  return `${heroHtml(items, ctx)}
${tabsHtml(all, ctx)}
${ctx.platform && ctx.links ? kitHtml(ctx.platform, ctx) : ''}
<span id="ib-list" class="ib-anchor" aria-hidden="true"></span>
${spot ? spotlightHtml(spot, ctx) : emptyHtml(ctx)}
${items.length > 1 ? `<section class="ib-lib" aria-label="${esc(s.back)}">${toolbarHtml(items, ctx)}<ul class="ib-grid" data-ib-grid>${items.map((i) => cardHtml(i, ctx)).join('')}</ul><p class="ib-empty" data-ib-none hidden>${esc(s.empty)}</p></section>` : ''}`;
}

// ------------------------------------------------------------------------------------------------ detail
export function detailHtml(item, ctx, { h1 = 'h1' } = {}) {
  const s = S(ctx.lang);
  const c = contentOf(item, ctx.lang);
  const L = ctx.lang;
  const steps = (c.steps || []).filter((x) => x && (x.title || x.body));
  const faq = (c.faq || []).filter((x) => x && x.q && x.a);
  const log = (item.changelog || []).filter((v) => !ctx.platform || (v.platform || 'MT5') === ctx.platform);
  const nav = [['about', s.navAbout, c.about], ['install', s.navInstall, steps.length], ['guide', s.navGuide, c.guide], ['faq', s.navFaq, faq.length], ['versions', s.navLog, log.length]].filter((x) => x[2]);
  const id = (k) => `ib-${k}-${item.id}`;
  const fl = filesFor(item, ctx.platform);
  // all-platform page: one guide video per platform when they differ (MT5 | MT4 switch above the player)
  const vids = ctx.platform ? [] : ['MT5', 'MT4'].filter((p) => (item.videos || {})[p] && platformsOf(item).includes(p));
  const vtabs = vids.length === 2 && item.videos.MT5 !== item.videos.MT4 ? `<div class="ib-vtabs" role="group" aria-label="${esc(s.watch)}">${vids.map((p, i) => `<button type="button" class="ib-vtab" data-ib-vpf="${p}" aria-pressed="${i === 0}">${icon('play')}${esc(fill(s.videoFor, { pf: p }))}</button>`).join('')}</div>` : '';
  const vnotes = platformsOf(item).filter((p) => !ctx.platform || p === ctx.platform).map((p) => [p, (item.variants || {})[p] || {}])
    .map(([p, v]) => [p, L === 'en' ? v.notes_en || v.notes : v.notes]).filter(([, n]) => n);
  const info = fl.map(([pf, f]) => `<dl class="ib-info">${fl.length > 1 ? `<p class="ib-info-h">${esc(fill(s.fileFor, { pf }))}</p>` : ''}
      <div><dt>${esc(s.version)}</dt><dd>v${esc(f.version)}</dd></div>
      <div><dt>${esc(s.size)}</dt><dd>${fmtSize(f.size)}</dd></div>
      <div><dt>${esc(s.updated)}</dt><dd>${fmtDate(f.updated_at, L)}</dd></div>
      <div><dt>${esc(s.format)}</dt><dd>${esc((f.ext || '').toUpperCase())} · ${esc(pf)}</dd></div>
      <div><dt>${esc(s.downloads)}</dt><dd data-ib-count="${item.id}">${fmtNum(item.downloads, L)}</dd></div>
      <div class="ib-info-sha"><dt>${esc(s.sha)}</dt><dd><code title="${esc(s.sha_check)}">${esc(f.sha256)}</code><button type="button" class="ib-copy" data-ib-copy="${esc(f.sha256)}" aria-label="${esc(s.copy)} SHA-256">${icon('copy')}<span>${esc(s.copy)}</span></button></dd></div>
    </dl>`).join('');
  return `<article class="ib-detail" data-ib-detail="${esc(item.slug)}" aria-labelledby="${id('h1')}">
  <a class="ib-back" href="#" data-ib-back>${icon('back')}${esc(s.back)}</a>
  <header class="ib-dhero keep-dark">
    <div class="ib-dhero-media">${vtabs}${videoHtml(item, L, { size: 'lg', pf: ctx.platform })}</div>
    <div class="ib-dhero-body">
      ${badges(item, L, { big: true })}
      <${h1} class="ib-dh1" id="${id('h1')}">${esc(item.name)}</${h1}>
      ${L === 'en' && item.name_en && item.name_en !== item.name ? `<p class="ib-dsub">${esc(item.name_en)}</p>` : ''}
      ${item.author ? `<p class="ib-by">${icon('user')}${esc(s.by)}: <b>${esc(item.author)}</b></p>` : ''}
      ${c.summary ? `<p class="ib-dsum">${esc(c.summary)}</p>` : ''}
      ${featuresHtml(c)}
      ${ctaHtml(item, ctx)}
      ${vnotes.map(([p, n]) => `<div class="ib-pnote"><p class="ib-pnote-h">${esc(fill(s.notesFor, { pf: p }))}</p><div class="ib-md">${renderMd(n)}</div></div>`).join('')}
      ${info}
    </div>
  </header>
  ${nav.length > 1 ? `<nav class="ib-dnav" aria-label="${esc(item.name)}">${nav.map(([k, l]) => `<a href="#${id(k)}" data-ib-jump="${id(k)}">${esc(l)}</a>`).join('')}</nav>` : ''}
  ${c.about ? `<section class="ib-sec" id="${id('about')}" aria-labelledby="${id('about')}-h"><h2 class="ib-h2" id="${id('about')}-h">${esc(s.about)}</h2><div class="ib-md">${renderMd(c.about)}</div></section>` : ''}
  ${steps.length ? `<section class="ib-sec" id="${id('install')}" aria-labelledby="${id('install')}-h">
    <h2 class="ib-h2" id="${id('install')}-h">${esc(fill(s.installN, { n: steps.length }))}</h2><p class="ib-sub">${esc(s.installSub)}</p>
    <ol class="ib-steps">${steps.map((st, i) => `<li class="ib-step">
      <span class="ib-step-node" aria-hidden="true"><span class="ib-step-n">${i + 1}</span></span>
      <div class="ib-step-card">
        <p class="ib-step-k">${icon(STEP_ICONS[i] || 'spark')}${esc(s.step)} ${i + 1}</p>
        ${st.title ? `<h3 class="ib-step-t">${esc(st.title)}</h3>` : ''}
        ${st.body ? `<div class="ib-md ib-step-b">${renderMd(st.body)}</div>` : ''}
        ${st.image ? `<figure class="ib-step-img"><img src="${esc(st.image)}" alt="${esc(st.title || '')}" loading="lazy" decoding="async"></figure>` : ''}
      </div>
    </li>`).join('')}</ol>
  </section>` : ''}
  ${c.guide ? `<section class="ib-sec" id="${id('guide')}" aria-labelledby="${id('guide')}-h"><h2 class="ib-h2" id="${id('guide')}-h">${esc(s.guide)}</h2><div class="ib-md ib-guide">${renderMd(c.guide)}</div></section>` : ''}
  ${faq.length ? `<section class="ib-sec" id="${id('faq')}" aria-labelledby="${id('faq')}-h"><h2 class="ib-h2" id="${id('faq')}-h">${esc(s.faq)}</h2>
    <div class="ib-faq">${faq.map((q, i) => `<details class="ib-qa"${i === 0 ? ' open' : ''}><summary><span>${esc(q.q)}</span>${icon('chev', 'ib-qa-chev')}</summary><div class="ib-md">${renderMd(q.a)}</div></details>`).join('')}</div>
  </section>` : ''}
  ${log.length ? `<section class="ib-sec" id="${id('versions')}" aria-labelledby="${id('versions')}-h"><h2 class="ib-h2" id="${id('versions')}-h">${esc(s.changelog)}</h2>
    <ol class="ib-log">${log.map((v) => `<li><span class="ib-log-v">${fl.length > 1 ? esc(v.platform) + ' · ' : ''}v${esc(v.version)}${fl.some(([, f]) => f.version === v.version && (f.platform || 'MT5') === (v.platform || 'MT5')) ? `<em>${esc(s.current)}</em>` : ''}</span><span class="ib-log-d">${fmtDate(v.date, L)}</span>${(L === 'en' ? v.notes_en || v.notes : v.notes) ? `<span class="ib-log-n">${esc(L === 'en' ? v.notes_en || v.notes : v.notes)}</span>` : ''}</li>`).join('')}</ol>
  </section>` : ''}
  ${c.disclaimer ? `<aside class="ib-risk" aria-label="${esc(s.risk)}">${icon('alert')}<div class="ib-md">${renderMd(c.disclaimer)}</div></aside>` : ''}
  <div class="ib-dfoot">${ctaHtml(item, ctx, { compact: true })}</div>
</article>`;
}

/** Bottom note on the library: the chart's built-in indicators (kept small, owner 2026-12-05). */
export function chartNoteHtml(ctx) {
  const s = S(ctx.lang);
  return `<p class="ib-chartnote">${icon('chart')}<span>${esc(s.openChartHint)}</span><a href="/${ctx.lang === 'en' ? 'en' : 'vi'}/tools/chart?panel=indicators" data-app-out>${esc(s.openChart)}</a></p>`;
}

/** Meta description for an item (public teaser). */
export const describe = (item, lang) => plainMd(contentOf(item, lang).summary || '').slice(0, 160);
