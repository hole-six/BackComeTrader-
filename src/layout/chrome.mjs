// Shared site chrome (header, footer, site-wide overlays). OWNER: T0-foundation.
// Markup mirrors backcom.io's rendered DOM (Next.js) with Tailwind utility soup re-expressed as semantic
// classes defined in /assets/css/components.css. Behaviour lives in /assets/js/core.js.
//
// header({ lang, url, alternates, chrome })  chrome: 'full' (v3: utility row with rate ticker + promo, three header islands,
//                                             large mega panels, mobile bottom sheet) | 'app' (slim header)
// Layout v3 (docs/brand/LAYOUT-V3.md §9-10): behaviour hooks unchanged (details[data-bcnav], data-bcnav-bar, data-bc-drawer,
// .bc-nav, .bc-dr-list, .bc-hd-theme, .bc-lang*, #ldtb, footer ftnav-* ids, data-cookie-settings).
// footer({ lang, url })                       full site footer
// overlays({ lang, url, chrome })             floating support buttons, risk bar, cookie consent mount (+ disclaimer)
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NAV, FOOTER, FEATURED } from './nav-data.mjs';
import { logoSvg } from './logo.mjs';
import { SUPPORTED } from '../config/brokers.mjs';
import { isSupported } from '../config/brokers.mjs';
import { brandText, CONTACT, BRAND } from '../config/brand.mjs';
import { geoHubIndex } from '../config/geo-hub.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const jsonCache = new Map();
function staticData(lang, name) {
  const k = `${lang}/${name}`;
  if (!jsonCache.has(k)) {
    const f = `${ROOT}src/data/${lang}/static/${name}.json`;
    jsonCache.set(k, existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);
  }
  return jsonCache.get(k);
}
// /{lang}/go/* chat redirects (static redirect pages; 302 on the future server). EN has no Zalo in the support FAB.
export const GO_TARGETS = { telegram: CONTACT.telegram, zalo: CONTACT.zalo, whatsapp: CONTACT.whatsapp };
// Thank-you page after a successful consult submission (signupThanksPath in the source).
export const THANKS = { vi: '/vi/dang-ky-hoan-phi-giao-dich-thanh-cong', en: '/en/rebate-signup-success' };
// Short risk-warning page linked from the risk bar (noindex on the source).
export const RISK_WARNING = { vi: '/vi/canh-bao-rui-ro', en: '/en/risk-warning' };

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// text that was extracted with entities already decoded -> escape for HTML
const t = esc;

export const LANGS = { vi: { name: 'Tiếng Việt', flag: '/assets/img/brand/lang/vi.svg' }, en: { name: 'English', flag: '/assets/img/brand/lang/en.svg' } };

export const STR = {
  vi: {
    skip: 'Bỏ Qua Tới Nội Dung', langLabel: 'Ngôn ngữ', theme: 'Đổi chế độ sáng/tối', menu: 'Menu', newBadge: 'Mới',
    ldtbAria: 'Exness Turbo – Thưởng Thêm Cho Lệnh Đóng Trong 5 Phút', ldtbTxt: 'Thưởng thêm tới <b>+5% hoa hồng</b> cho lệnh Exness đóng trong 5 phút',
    ldtbShort: '<b>+5% hoa hồng</b> lệnh ≤ 5 phút', ldtbGo: 'Xem Chi Tiết', ldtbClose: 'Đóng thông báo',
    dcTitle: 'Miễn Trừ Trách Nhiệm', dcP1: 'Tất cả nội dung trên website này đều vì mục đích cung cấp thông tin và không phải lời khuyên đầu tư.',
    dcP2: 'Tại Việt Nam, giao dịch CFD có các rủi ro nhất định, trong đó bao gồm rủi ro về pháp lý. Độc giả nên tìm hiểu kỹ trước khi đưa ra quyết định tham gia.',
    dcOk: 'ĐỒNG Ý', dcMore: 'Đọc Thông báo Rủi ro đầy đủ',
    support: 'Liên hệ hỗ trợ', supportClose: 'Đóng', top: 'Lên đầu trang',
    rbAria: 'Cảnh báo rủi ro', rbTitle: 'Cảnh báo Rủi ro:', rbText: 'Có rủi ro vốn. Các sản phẩm có đòn bẩy có thể không phù hợp với tất cả mọi người.',
    rbPre: 'Hãy đọc kỹ', rbLink: 'Thông báo Rủi ro', rbPost: 'của chúng tôi.', rbClose: 'Đóng cảnh báo',
    newTab: '(mở tab mới)',
  },
  en: {
    skip: 'Skip To Content', langLabel: 'Language', theme: 'Switch light/dark theme', menu: 'Menu', newBadge: 'New',
    ldtbAria: 'Exness Turbo – Extra Rewards On 5-Minute Trades', ldtbTxt: 'Up to <b>+5% extra</b> on your rebate for Exness trades closed within 5 minutes',
    ldtbShort: '<b>+5% extra</b> on trades ≤ 5 min', ldtbGo: 'See Details', ldtbClose: 'Dismiss',
    dcTitle: 'Disclaimer', dcP1: 'All content on this website is for informational purposes only and does not constitute investment advice.',
    dcP2: 'Trading CFDs involves significant risks, including legal and regulatory risks in certain jurisdictions. Please research carefully before deciding to participate.',
    dcOk: 'I UNDERSTAND', dcMore: 'Read the full Risk Disclosure',
    support: 'Contact support', supportClose: 'Close', top: 'Back to top',
    rbAria: 'Risk warning', rbTitle: 'Risk Warning:', rbText: 'Your capital is at risk. Leveraged products may not be suitable for everyone.',
    rbPre: 'Please read our', rbLink: 'Risk Disclosure', rbPost: 'carefully.', rbClose: 'Close warning',
    newTab: '(opens in a new tab)',
  },
};

// ---------- icons (verbatim from source) ----------
const CHEV = '<svg class="bc-chev" aria-hidden="true" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"></path></svg>';
const ARROW = '<svg class="bc-arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>';
const MI_ARROW = '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" class="bc-mi-arrow"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
const SUN = '<svg aria-hidden="true" class="bc-theme-sun" viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="10" cy="10" r="3.6"></circle><path d="M10 1.8v1.7M10 16.5v1.7M1.8 10h1.7M16.5 10h1.7M4.4 4.4l1.2 1.2M14.4 14.4l1.2 1.2M15.6 4.4l-1.2 1.2M5.6 14.4l-1.2 1.2"></path></svg>';
const MOON = '<svg aria-hidden="true" class="bc-theme-moon" viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M16.2 12.6A6.9 6.9 0 0 1 7.4 3.8a6.9 6.9 0 1 0 8.8 8.8Z"></path></svg>';
const LOGIN_IC = '<svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" class="bc-login-ic" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H4.5A1.5 1.5 0 0 0 3 4.5v11A1.5 1.5 0 0 0 4.5 17H8"></path><path d="M12.5 6.5 16 10l-3.5 3.5M16 10H7"></path></svg>';
const BURGER = '<svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 5h14" class="bc-burger-a"></path><path d="M3 10h14" class="bc-burger-b"></path><path d="M3 15h14" class="bc-burger-a"></path><path d="M3 10h14" class="bc-burger-c"></path></svg>';
const WARN_TRI = '<svg aria-hidden="true" viewBox="0 0 24 24" class="bc-dc-ico" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.46 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"></path><path d="M12 9v4M12 17h.01"></path></svg>';

const isExt = (h = '') => /^https?:|^mailto:/.test(h);
const relAttr = (o) => (o.rel ? ` rel="${esc(o.rel)}"` : isExt(o.href) && !/^mailto:/.test(o.href) ? ' rel="noopener noreferrer"' : '') + (o.target ? ` target="${esc(o.target)}"` : '');
const cur = (href, url) => (href && url && href.split('?')[0] === url ? ' aria-current="page"' : '');
const flag = (lang) => `<span aria-hidden="true" class="bc-flag" style="background-image:url(${LANGS[lang].flag})"></span>`;
const badge = (txt) => (txt ? `<em class="bc-badge-new">${t(txt)}</em>` : '');

// language switcher target: alternates map, else /{lang}
export function langHref(target, alternates = {}) { return alternates[target] || `/${target}`; }

function themeBtn(lang, extra = '') {
  return `<button type="button" class="bc-icon-btn bc-press bc-theme-toggle${extra}" data-bc-theme-toggle aria-label="${esc(STR[lang].theme)}" title="${esc(STR[lang].theme)}">${SUN}${MOON}</button>`;
}

// Account slot: renders the signed-out login link in a pending skeleton state; /assets/js/site-auth.js resolves it to
// data-site-auth="out" (markup untouched) or "in" (avatar + name; variant bar = button + dropdown, list = inline drawer block).
const ACCT_SHORT = { vi: 'Đăng nhập', en: 'Sign in' };
const acctSlot = (inner, variant = 'bar', cls = 'bc-acct') => `<div class="${cls}" data-site-auth="pending" data-site-auth-variant="${variant}">${inner}</div>`;

function langSwitcher(lang, alternates, url) {
  // LocaleSwitcher: a page without a counterpart in a locale renders that locale as disabled text (e.g. /vi/forex).
  const known = Object.keys(alternates || {}).length > 0;
  const items = ['en', 'vi'].map((l) => l === lang
    ? `<li><a lang="${l}" aria-current="page" class="bc-lang-opt is-current" href="${esc(alternates[l] || url || `/${l}`)}">${flag(l)}${LANGS[l].name}</a></li>`
    : known && !alternates[l]
      ? `<li><span lang="${l}" class="bc-lang-opt is-disabled" aria-disabled="true" style="opacity:.45;cursor:not-allowed">${flag(l)}${LANGS[l].name}</span></li>`
      : `<li><a hreflang="${l}" lang="${l}" class="bc-lang-opt" data-bc-lang-link="${l}" href="${esc(langHref(l, alternates))}">${flag(l)}${LANGS[l].name}</a></li>`).join('');
  return `<details data-bcnav data-bc-lang class="bc-lang"><summary aria-label="${esc(STR[lang].langLabel)}: ${LANGS[lang].name}" class="bc-lang-sum">${flag(lang)}<span class="bc-lang-name">${LANGS[lang].name}</span>${CHEV}</summary><ul class="bc-lang-menu">${items}</ul></details>`;
}

// ---------- desktop mega menus ----------
// Muse 3D gold icons for the mega-menu feature tiles (docs/brand/muse/MAPPING.md); items without a match keep their SVG glyph.
const MUSE_NAV = [[/\/exchange$/, 'crypto'], [/\/broker$/, 'forex'], [/\/vip$/, 'vip'], [/\/bonus$/, 'promo'], [/\/copy-trading$/, 'copy-trade'], [/\/lamboea$/, 'ea-bot'],
  [/kiem-tra-tai-khoan$/, 'account-check'], [/gio-giao-dich-forex$/, 'market-hours'], [/position-size-calculator$/, 'position-size'], [/economic-calendar$/, 'economic-calendar'],
  [/candlestick-patterns$/, 'candlestick'], [/chi-so-so-hai-tham-lam$/, 'fear-greed'], [/so-sanh-hoan-phi-cac-san$/, 'compare'], [/\/tools\/chart$/, 'chart-tool'], [/\/library$/, 'library'], [/\/app\/hoc-vien$/, 'academy'],
  [/\/contact-us$/, 'contact'], [/\/partner$/, 'partner'], [/\/partner-training$/, 'academy']];
const MUSE_NAV_MG = [[/^Check /, 'account-check'], [/App\b/, 'app']]; // 'mg' groups have no href: match on the title
const navIcon = (i) => {
  const m = i.href ? MUSE_NAV.find(([re]) => re.test(i.href.split('?')[0])) : MUSE_NAV_MG.find(([re]) => re.test(String(i.title || '')));
  return m ? `<img src="/assets/img/icons3d/bc-ic-${m[1]}-256.webp" alt="" width="34" height="34" loading="lazy" decoding="async" class="bc-ni-3d">` : i.icon;
};
function megaItem(i, lang, url) {
  if (i.kind === 'mg') {
    return `<li class="${i.span2 ? 'bc-span2' : ''}"><div class="bc-mg bc-lens"><span aria-hidden="true" class="bc-ni bc-lens">${navIcon(i)}</span><div class="bc-mg-body"><p class="bc-mi-title">${t(i.title)}</p><p class="bc-mi-desc">${t(i.desc)}</p><ul class="bc-mg-chips">${i.chips.map((c) => `<li><a class="bc-mg-chip bc-lens" href="${esc(c.href)}"${relAttr(c)}>${t(c.label)}</a></li>`).join('')}</ul></div></div></li>`;
  }
  const b = i.badge || (i.isNew ? STR[lang].newBadge : '');
  return `<li${i.span2 ? ' class="bc-span2"' : ''}${i.sub ? ` data-sub="${i.sub}"` : ''}><a href="${esc(i.href)}" class="bc-mi"${relAttr(i)}${cur(i.href, url)}><span aria-hidden="true" class="bc-ni bc-lens">${navIcon(i)}</span><span class="bc-mi-body"><span class="bc-mi-title">${t(i.title)}${badge(b)}</span>${i.desc ? `<span class="bc-mi-desc">${t(i.desc)}</span>` : ''}</span>${MI_ARROW}</a></li>`;
}

function megaSubs(subs) {
  return `<div class="bc-subs bc-lens">${subs.map((s) => `<div class="bc-sub bc-sub-${s.key}"><p class="bc-sub-head">${t(s.heading)}</p>${s.links.length ? `<ul class="bc-sub-grid">${s.links.map((l) => `<li><a class="bc-sub-link" href="${esc(l.href)}"><img src="${esc(l.img)}" alt="" width="22" height="22" loading="lazy" decoding="async">${t(l.label)}</a></li>`).join('')}</ul>` : ''}${s.all ? `<a class="bc-sub-all" href="${esc(s.all.href)}">${t(s.all.label)} ${ARROW}</a>` : ''}${s.notice ? `<div class="bc-sub-notice bc-lens"><span class="bc-sub-notice-ic bc-lens" aria-hidden="true">${s.notice.icon}</span><p class="bc-sub-notice-t">${t(s.notice.title)}</p><p class="bc-sub-notice-d">${t(s.notice.text)}</p><a class="bc-sub-notice-cta" href="${esc(s.notice.cta.href)}">${t(s.notice.cta.label)} ${ARROW}</a></div>` : ''}</div>`).join('')}</div>`;
}

// ---------- featured five (owner 2026-12-03): gold "Nổi bật" menu (desktop) + gold tile row (mobile drawer) ----------
const STAR = '<svg aria-hidden="true" class="bc-feat-star" viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 2.5l2.4 6.1 6.6.5-5 4.3 1.6 6.4L12 16.3 6.4 19.8 8 13.4 3 9.1l6.6-.5z"/></svg>';
const featList = (lang) => FEATURED[lang] || FEATURED.vi;
const featLabel = (lang) => FEATURED.label[lang] || FEATURED.label.vi;
function featMenu(lang) {
  const subs = (f) => (f.children ? `<ul class="bc-feat-subs" aria-label="${esc(f.title)}">${f.children.map((c) => `<li><a href="${esc(c.href)}" class="bc-feat-sub">${t(c.title)}</a></li>`).join('')}</ul>` : '');
  const items = featList(lang).map((f) => `<li${f.children ? ' class="bc-feat-has-subs"' : ''}><a href="${esc(f.href)}" class="bc-feat-it" data-feat="${f.key}"><span class="bc-feat-ic" aria-hidden="true">${FEATURED.icon[f.key]}</span><span class="bc-feat-tx"><b>${t(f.title)}</b><span>${t(f.desc)}</span></span></a>${subs(f)}</li>`).join('');
  return `<li class="bc-feat-li"><details data-bcnav data-bcnav-bar data-bc-feat class="bc-sec bc-feat"><summary class="bc-bar-item bc-feat-sum" title="${esc(featList(lang).map((f) => f.title).join(' · '))}">${STAR}<span class="bc-feat-sum-t">${t(featLabel(lang))}</span>${CHEV}</summary><div class="bc-mega bc-glass-menu bc-feat-menu"><ul class="bc-feat-list">${items}</ul></div></details></li>`;
}
function featRow(lang) {
  const items = featList(lang).map((f) => `<li><a href="${esc(f.href)}" class="bc-feat-tile" data-feat="${f.key}"><span class="bc-feat-ic" aria-hidden="true">${FEATURED.icon[f.key]}</span><span class="bc-feat-l">${t(f.title)}</span></a></li>`).join('');
  const groups = featList(lang).filter((f) => f.children).map((f) => `<p class="bc-feat-subrow"><span class="bc-feat-subrow-t">${t(f.title)}</span>${f.children.map((c) => `<a href="${esc(c.href)}" class="bc-feat-sub">${t(c.title)}</a>`).join('')}</p>`).join('');
  return `<nav class="bc-feat-row" aria-label="${esc(featLabel(lang))}"><ul>${items}</ul>${groups}</nav>`;
}

function desktopNav(n, lang, url, v3 = false) {
  let mi = 0;
  const li = n.bar.map((b) => {
    if (b.type === 'link') return `<li><a href="${esc(b.href)}" class="bc-bar-item"${cur(b.href, url)}>${t(b.label)}</a></li>`;
    const list = `<ul class="bc-mega-list${b.cols === 2 ? ' is-2col' : ''}${b.subs ? ' is-stack' : ''}">${b.items.map((i) => megaItem(i, lang, url)).join('')}</ul>`;
    const base = b.subs ? `<div class="bc-mega-split">${list}${megaSubs(b.subs)}</div>` : list;
    const feat = v3 ? (b.feature || (V3[lang] || V3.vi).feat[mi++]) : null;
    const inner = feat ? `<div class="bc-mega3">${base}${megaFeat(feat)}</div>` : base;
    return `<li><details data-bcnav data-bcnav-bar class="bc-sec"><summary class="bc-bar-item${v3 && b.items.some((i) => i.href && i.href.split('?')[0] === url) ? ' is-here' : ''}">${t(b.label)}${CHEV}</summary><div class="bc-mega bc-glass-menu">${inner}</div></details></li>`;
  }).join('');
  const first = li.indexOf('</li>') + 5; // the featured menu goes right after "Trang Chủ"
  return `<nav aria-label="${esc(n.menuLabel)}" class="bc-nav"><ul class="bc-nav-list">${li.slice(0, first)}${featMenu(lang)}${li.slice(first)}</ul></nav>`;
}

// ---------- mobile drawer ----------
function drawerNav(n, lang, url, v3 = false, alternates = {}) {
  const li = n.drawer.map((s) => {
    if (s.type === 'link') return `<li><a href="${esc(s.href)}" class="bc-sub-link bc-dr-item"${cur(s.href, url)}>${t(s.label)}</a></li>`;
    const items = s.items.map((i) => {
      if (i.kind === 'group') return `<li><div class="bc-dr-group"><p class="bc-dr-group-t">${t(i.title)}</p><p class="bc-dr-group-d">${t(i.desc)}</p><ul class="bc-dr-chips">${i.chips.map((c) => `<li><a class="bc-dr-chip" href="${esc(c.href)}"${relAttr(c)}>${t(c.label)}</a></li>`).join('')}</ul></div></li>`;
      const isNew = /\/(tools\/chart|library|app\/hoc-vien)$/.test(i.href || '');
      return `<li><a href="${esc(i.href)}" class="bc-sub-link bc-dr-link"${relAttr(i)}${cur(i.href, url)}><span class="bc-dr-link-t">${t(i.title)}${badge(i.badge || (isNew ? STR[lang].newBadge : ''))}</span>${i.desc ? `<span class="bc-dr-link-d">${t(i.desc)}</span>` : ''}</a></li>`;
    }).join('');
    return `<li><details data-bcnav class="bc-sec"><summary class="bc-sub-link bc-dr-item">${t(s.label)}${CHEV}</summary><ul class="bc-dr-sub">${items}</ul></details></li>`;
  }).join('');
  if (v3) {
    const v = V3[lang] || V3.vi; const other = lang === 'vi' ? 'en' : 'vi';
    const langLink = !Object.keys(alternates).length || alternates[other] ? `<a class="bc-sheet-lang" hreflang="${other}" lang="${other}" data-bc-lang-link="${other}" href="${esc(langHref(other, alternates))}">${flag(other)}${other.toUpperCase()}</a>` : '';
    const quick = brokerTicker(lang).map((b) => `<a href="${esc(b.href)}" data-bl="${b.slug}"><img src="${esc(b.logo)}" alt="" width="36" height="36" loading="lazy" decoding="async" data-bl-f="logo"><b data-bl-f="name">${t(b.name)}</b><span data-bl-f="per">${b.est ? '≈' : ''}${money(b.amount)}/lot</span></a>`).join('');
    const more = lang === 'vi' ? 'Thêm' : 'More';
    const close = lang === 'vi' ? 'Đóng menu' : 'Close menu';
    return `<details data-bcnav data-bc-drawer class="bc-burger"><summary class="bc-bottom-item">${BURGER}<span>${more}</span></summary><div class="bc-glass-menu bc-glass-menu--drawer bc-drawer"><span class="bc-sheet-grip" aria-hidden="true"></span><div class="bc-sheet-head"><strong>${t(n.menuLabel)}</strong><button type="button" data-bc-drawer-close aria-label="${close}">${fic('m6 6 12 12M18 6 6 18', 'bc-bn-ic')}</button></div><div class="bc-drawer-in">${featRow(lang)}${quick ? `<div class="bc-sheet-quick">${quick}</div>` : ''}<nav aria-label="${esc(n.menuLabel)}"><ul class="bc-dr-list">${li}</ul></nav></div><div class="bc-sheet-foot"><a class="bc-sheet-cta" href="${esc(v.ctaHref)}">${t(v.cta)} ${ARROW}</a>${acctSlot(`<a class="bc-sheet-login" href="${esc(n.login.href)}">${t(n.login.label)}</a>`, 'list', 'bc-acct-list')}${langLink}${themeBtn(lang, ' bc-drawer-theme')}</div></div></details>`;
  }
  return `<details data-bcnav data-bc-drawer class="bc-burger"><summary aria-label="${esc(n.menuLabel)}" class="bc-burger-btn">${BURGER}</summary><div class="bc-glass-menu bc-glass-menu--drawer bc-drawer"><div class="bc-drawer-in">${featRow(lang)}<nav aria-label="${esc(n.menuLabel)}"><ul class="bc-dr-list">${li}</ul></nav>${acctSlot(`<a class="bc-sheet-login" href="${esc(n.login.href)}">${t(ACCT_SHORT[lang] || ACCT_SHORT.vi)}</a>`, 'list', 'bc-acct-list bc-dr-acct')}</div>${themeBtn(lang, ' bc-drawer-theme')}</div></details>`;
}

// ---------- promo bar (Exness Turbo) ----------
function promoBar(lang) {
  const s = STR[lang];
  return `<script>try{var u=parseInt(localStorage.getItem('bc_turbo_bar_until')||'0',10);if(u>Date.now()||Date.now()>Date.parse('2027-04-28T23:59:59Z'))document.documentElement.classList.add('ldtb-off');}catch(e){}</script>
<div class="ldtb ldtb--turbo" id="ldtb" role="region" aria-label="${esc(s.ldtbAria)}" data-start="2026-10-01T00:00:00+07:00" data-end="2027-04-28T23:59:59Z"><a class="ldtb-link" href="/${lang}/exness-turbo"><span class="ldtb-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z"></path></svg></span><span class="ldtb-tag"><span class="ldtb-ex">Exness</span> Turbo</span><span class="ldtb-sep" aria-hidden="true"></span><span class="ldtb-txt">${s.ldtbTxt}</span><span class="ldtb-short">${s.ldtbShort}</span><span class="ldtb-go">${s.ldtbGo}${ARROW}</span></a><button class="ldtb-x" type="button" id="ldtbClose" aria-label="${esc(s.ldtbClose)}">×</button></div>`;
}

// ---------- disclaimer dialog (shown once per 30 days, key bc_disc_v1) ----------
function disclaimer(lang) {
  const s = STR[lang];
  return `<div id="bcdc" hidden role="dialog" aria-modal="true" aria-labelledby="bcdc-t" tabindex="-1" class="bc-dc-scrim"><div class="bc-glass-dialog bc-dc">${WARN_TRI}<h3 id="bcdc-t" class="bc-dc-title">${s.dcTitle}</h3><p class="bc-dc-p">${s.dcP1}</p><p class="bc-dc-p">${s.dcP2}</p><button type="button" id="bcdc-ok" class="bc-dc-ok">${s.dcOk}</button><a href="/${lang}/risk-disclaimer" class="bc-dc-more">${s.dcMore}</a></div></div>
<script>try{if(Date.now()-(+localStorage.getItem('bc_disc_v1')||0)>=2592000000)document.getElementById('bcdc').hidden=false}catch(e){}</script>`;
}

// ---------- v3 chrome data (docs/brand/LAYOUT-V3.md §9-10) ----------
// Rate ticker + bottom-sheet quick grid: the supported brokers' XAUUSD rebate from src/data/brokers.json (hub.gold).
// data-bl / data-bl-f: assets/js/broker-live.js swaps in the admin-edited values from GET /api/public/brokers.
let BROKER_HUB = null;
function brokerTicker(lang) {
  if (!BROKER_HUB) { const f = `${ROOT}src/data/brokers.json`; BROKER_HUB = existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')).brokers || {}) : {}; }
  return SUPPORTED.map((slug) => {
    const h = BROKER_HUB[slug]?.hub?.[lang] || BROKER_HUB[slug]?.hub?.vi; if (!h) return null;
    return { slug, name: h.name, logo: h.logo, amount: h.gold?.amount, est: !!h.gold?.est, href: `/${lang}/broker/${slug}` };
  }).filter(Boolean);
}
const V3 = {
  vi: { tick: 'Mức hoàn vàng', cta: 'Nhận Hoàn Phí', ctaHref: '/vi/dang-ky-hoan-phi', line: ['Mỗi lot đều', 'quay về ví bạn'], contact: 'Liên Hệ', contactHref: '/vi/contact-us', ib: 'Đối tác IB chính thức của Exness · XM · Vantage', ibK: 'Đối tác IB chính thức',
    feat: [
      { k: 'Rebate Terminal', t: 'Bạn được hoàn bao nhiêu?', d: 'Kéo số lot một lần, xem mức hoàn của Exness, XM và Vantage cùng lúc.', href: '/vi#bc-calc', img: 'bc-hero-home', go: 'Tính ngay' },
      { k: 'BackComTrader App', t: 'Theo dõi hoàn phí mỗi ngày', d: 'Phí, volume và hoàn phí theo từng sàn, rút về ví ở cùng một nơi.', href: '/vi/app', img: 'bc-hero-app', go: 'Mở App' },
      { k: 'Mới', t: 'Biểu đồ BackComTrader', d: 'Nến, chỉ báo, công cụ vẽ cùng các tab Signal, News, Training và Quant.', href: '/vi/tools/chart', img: 'bc-hero-chart', go: 'Mở biểu đồ' },
      { k: 'Cộng đồng', t: 'Telegram BackComTrader', d: 'Hỏi đáp, cập nhật mức hoàn và sự kiện sàn mỗi ngày.', href: 'https://t.me/backcomtrader_vn', img: 'bc-spot-users', go: 'Tham gia' },
    ],
    soc: { Facebook: 'BackComTrader', YouTube: '@backcomtradervn', Telegram: BRAND.handles.telegramClub.slice(8), TikTok: '@backcomtrader.vn', X: '@backcomtradervn' } },
  en: { tick: 'Gold rebate', cta: 'Get Rebates', ctaHref: '/en/rebate-signup', line: ['Every lot', 'pays you back'], contact: 'Contact', contactHref: '/en/contact-us', ib: 'Official IB partner of Exness · XM · Vantage', ibK: 'Official IB partner',
    feat: [
      { k: 'Rebate Terminal', t: 'How much do you get back?', d: 'Drag your lots once and see the Exness, XM and Vantage rebates side by side.', href: '/en#bc-calc', img: 'bc-hero-home', go: 'Calculate' },
      { k: 'BackComTrader App', t: 'Track rebates every day', d: 'Fees, volume and rebates by broker, withdrawals in one place.', href: '/app', img: 'bc-hero-app', go: 'Open the App' },
      { k: 'New', t: 'BackComTrader chart', d: 'Candles, indicators and drawing tools plus Signal, News, Training and Quant tabs.', href: '/en/tools/chart', img: 'bc-hero-chart', go: 'Open the chart' },
      { k: 'Community', t: 'BackComTrader on Telegram', d: 'Q&A, rebate updates and broker events every day.', href: 'https://t.me/backcomtrader_vn', img: 'bc-spot-users', go: 'Join' },
    ],
    soc: { Facebook: 'BackComTrader', YouTube: '@backcomtradervn', Telegram: BRAND.handles.telegramClub.slice(8), TikTok: '@backcomtrader.vn', X: '@backcomtradervn' } },
};
const money = (v) => (v == null ? '' : `${v}`);
function megaFeat(f) {
  const ext = /^https?:/.test(f.href);
  return `<a class="bc-mega-feat" href="${esc(f.href)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}><img src="/assets/img/icons3d/${f.img}.webp" alt="" width="480" height="320" loading="lazy" decoding="async"><span class="bc-mega-feat-k">${t(f.k)}</span><span class="bc-mega-feat-t">${t(f.t)}</span><span class="bc-mega-feat-d">${t(f.d)}</span><span class="bc-mega-feat-go">${t(f.go)} ${ARROW}</span></a>`;
}

// ---------- centre "quick menu": the raised Home button opens a sheet with every main destination, grouped ----------
const QM = {
  vi: {
    title: 'Menu nhanh', home: 'Về trang chủ', homeD: 'Trang chủ BackComTrader', close: 'Đóng menu',
    brokers: 'Mở tài khoản & nhận hoàn phí', tools: 'Công cụ giao dịch', learn: 'Học, ưu đãi & cộng đồng',
    tool: [
      ['Giá vàng', '/vi/gia-vang', 'M12 3 4 9l8 12 8-12-8-6Zm-8 6h16M12 3v18'],
      ['Lịch kinh tế', '/vi/tools/economic-calendar', 'M4 6h16v14H4zM4 10h16M8 3v4m8-4v4'],
      ['Tính khối lượng', '/vi/tools/position-size-calculator', 'M6 3h12v18H6zM9 7h6M9 12h1m4 0h1M9 16h1m4 0h1'],
      ['Kiểm tra tài khoản', '/vi/tools/kiem-tra-tai-khoan', 'M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6l-7-3Zm-3 9 2 2 4-4'],
      ['So sánh hoàn phí', '/vi/so-sanh-hoan-phi-cac-san', 'M4 20V10m6 10V4m6 16v-7m4 7H2'],
      ['Giờ giao dịch', '/vi/tools/gio-giao-dich-forex', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2'],
      ['Sợ hãi & Tham lam', '/vi/tools/chi-so-so-hai-tham-lam', 'M4 16a8 8 0 0 1 16 0M12 16l4-5M7 16h.01M17 16h.01M12 8v.01'],
      ['Tất cả công cụ', '/vi/tools', 'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z'],
    ],
    learnL: [
      ['Học viện', '/vi/app/hoc-vien', 'M3 9l9-5 9 5-9 5-9-5Zm4 3v5c3 2 7 2 10 0v-5'],
      ['Thư viện', '/vi/library', 'M5 4h4v16H5zm6 0h4v16h-4zm6 2 3 .8-3.6 13.2-3-.8'],
      ['Blog', '/vi/blog', 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h4'],
      ['VIP', '/vi/vip', 'm3 8 4 4 5-7 5 7 4-4-2 11H5L3 8Z'],
      ['Khuyến mãi', '/vi/bonus', 'M20 12v8H4v-8m16 0H4m16 0V8H4v4m8-4v12m0-12c-2 0-5-1-5-3s3-2 5 3c2-5 5-5 5-3s-3 3-5 3Z'],
      ['Copy Trading', '/vi/copy-trading', 'M9 9h10v11H9zM5 15V4h10'],
      ['Đối tác IB', '/vi/partner', 'M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-5 8c0-3 2-5 5-5s5 2 5 5m1-4c3 0 6 1 6 4'],
      ['Telegram', 'https://t.me/backcomtrader_vn', 'M21 4 3 11l6 2m12-9-3 16-6-5m9-11-12 9m3 2v4l2-2'],
    ],
  },
  en: {
    title: 'Quick menu', home: 'Go to Home', homeD: 'BackComTrader home page', close: 'Close menu',
    brokers: 'Open an account & get rebates', tools: 'Trading tools', learn: 'Learn, perks & community',
    tool: [
      ['Gold price', '/en/gold-price', 'M12 3 4 9l8 12 8-12-8-6Zm-8 6h16M12 3v18'],
      ['Economic calendar', '/en/tools/economic-calendar', 'M4 6h16v14H4zM4 10h16M8 3v4m8-4v4'],
      ['Position size', '/en/tools/position-size-calculator', 'M6 3h12v18H6zM9 7h6M9 12h1m4 0h1M9 16h1m4 0h1'],
      ['Account checker', '/en/tools/account-checker', 'M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6l-7-3Zm-3 9 2 2 4-4'],
      ['Compare rebates', '/en/so-sanh-hoan-phi-cac-san', 'M4 20V10m6 10V4m6 16v-7m4 7H2'],
      ['Market hours', '/en/tools/forex-market-hours', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2'],
      ['Fear & Greed', '/en/tools/fear-greed-index', 'M4 16a8 8 0 0 1 16 0M12 16l4-5M7 16h.01M17 16h.01M12 8v.01'],
      ['All tools', '/en/tools', 'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z'],
    ],
    learnL: [
      ['Academy', '/app/hoc-vien', 'M3 9l9-5 9 5-9 5-9-5Zm4 3v5c3 2 7 2 10 0v-5'],
      ['Library', '/en/library', 'M5 4h4v16H5zm6 0h4v16h-4zm6 2 3 .8-3.6 13.2-3-.8'],
      ['Blog', '/en/blog', 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h4'],
      ['VIP', '/en/vip', 'm3 8 4 4 5-7 5 7 4-4-2 11H5L3 8Z'],
      ['Promotions', '/en/bonus', 'M20 12v8H4v-8m16 0H4m16 0V8H4v4m8-4v12m0-12c-2 0-5-1-5-3s3-2 5 3c2-5 5-5 5-3s-3 3-5 3Z'],
      ['Copy Trading', '/en/copy-trading', 'M9 9h10v11H9zM5 15V4h10'],
      ['IB partner', '/en/partner', 'M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-5 8c0-3 2-5 5-5s5 2 5 5m1-4c3 0 6 1 6 4'],
      ['Telegram', 'https://t.me/backcomtrader_vn', 'M21 4 3 11l6 2m12-9-3 16-6-5m9-11-12 9m3 2v4l2-2'],
    ],
  },
};
function quickMenu(lang, url) {
  const vi = lang === 'vi'; const q = QM[vi ? 'vi' : 'en']; const v = V3[lang] || V3.vi;
  const here = url.replace(/\/$/, '') === '/' + lang;
  const grid = (list) => '<ul class="bc-qm-grid">' + list.map(([label, href, path]) => {
    const ext = /^https?:/.test(href);
    return '<li><a href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') + '><span class="bc-qm-ic" aria-hidden="true">' + fic(path, 'bc-bn-ic') + '</span><span class="bc-qm-l">' + label + '</span></a></li>';
  }).join('') + '</ul>';
  const brokers = brokerTicker(lang).map((b) => '<a href="' + esc(b.href) + '" data-bl="' + b.slug + '"><img src="' + esc(b.logo) + '" alt="" width="36" height="36" loading="lazy" decoding="async" data-bl-f="logo"><b data-bl-f="name">' + t(b.name) + '</b><span data-bl-f="per">' + (b.est ? '≈' : '') + money(b.amount) + '/lot</span></a>').join('');
  const summary = '<summary class="bc-bottom-item bc-bottom-home"' + (here ? ' aria-current="page"' : '') + ' aria-label="' + q.title + '">' + fic('m3 10 9-7 9 7v10h-6v-6H9v6H3z', 'bc-bn-ic') + '<span>' + (vi ? 'Trang chủ' : 'Home') + '</span></summary>';
  return '<details data-bcnav data-bc-drawer class="bc-burger bc-quick">' + summary
    + '<div class="bc-glass-menu bc-glass-menu--drawer bc-drawer bc-qm"><span class="bc-sheet-grip" aria-hidden="true"></span>'
    + '<div class="bc-sheet-head"><strong>' + q.title + '</strong><button type="button" data-bc-drawer-close aria-label="' + q.close + '">' + fic('m6 6 12 12M18 6 6 18', 'bc-bn-ic') + '</button></div>'
    + '<div class="bc-drawer-in"><a class="bc-qm-home" href="/' + lang + '"><span class="bc-qm-ic" aria-hidden="true">' + fic('m3 10 9-7 9 7v10h-6v-6H9v6H3z', 'bc-bn-ic') + '</span><span><b>' + q.home + '</b><small>' + q.homeD + '</small></span>' + ARROW + '</a>'
    + featRow(lang)
    + '<h3 class="bc-qm-h">' + q.brokers + '</h3><div class="bc-sheet-quick">' + brokers + '</div>'
    + '<h3 class="bc-qm-h">' + q.tools + '</h3>' + grid(q.tool)
    + '<h3 class="bc-qm-h">' + q.learn + '</h3>' + grid(q.learnL) + '</div>'
    + '<div class="bc-sheet-foot"><a class="bc-sheet-cta" href="' + esc(v.ctaHref) + '">' + t(v.cta) + ' ' + ARROW + '</a><a class="bc-sheet-login" href="' + esc(v.contactHref) + '">' + t(v.contact) + '</a></div></div></details>';
}

function bottomNav(lang, url, alternates) {
  const vi = lang === 'vi';
  // Home is the middle slot, a raised round button; the other tabs are two on each side (burger is last).
  const items = [
    [ `/${lang}/broker`, vi ? 'Hoàn phí' : 'Rebates', 'M5 6h14v13H5zM8 6V4h8v2m-5 6h5m-5 3h3' ],
    [ `/${lang}/tools/chart`, vi ? 'Biểu đồ' : 'Chart', 'M5 4v16m7-16v16m7-16v16M3 8h4v7H3zm7 2h4v7h-4zm7-3h4v7h-4z' ],
    null, // centre slot: quickMenu()
    [ `/${lang}/lamboea`, 'Bot EA', 'M12 7V4m-6 5h12v10H6zm3 4v1m6-1v1M3 12v4m18-4v4' ],
  ];
  const links = items.map((it) => {
    if (!it) return quickMenu(lang, url);
    const [href, label, path] = it;
    const here = url.replace(/\/$/, '');
    const active = here === href || url.startsWith(href + '/');
    return `<a class="bc-bottom-item" href="${href}"${active ? ' aria-current="page"' : ''}>${fic(path, 'bc-bn-ic')}<span>${label}</span></a>`;
  }).join('');
  return `<nav class="bc-bottom-nav" aria-label="${vi ? 'Điều hướng nhanh' : 'Quick navigation'}"><div class="bc-bottom-in">${links}${drawerNav(NAV[lang] || NAV.vi, lang, url, true, alternates)}</div></nav>`;
}

export function header({ lang = 'vi', url = '', alternates = {}, chrome = 'full' } = {}) {
  const n = NAV[lang] || NAV.vi; const s = STR[lang] || STR.vi;
  // BackComTrader lockup (concept A + wordmark), inline so the wordmark follows currentColor and the light theme gets the gold tile
  const logo = `<a href="/${lang}" class="bc-logo-link">${logoSvg(brandText(n.logoAlt))}</a>`;
  const login = acctSlot(`<a href="${esc(n.login.href)}" class="bc-press bc-cta bc-login" aria-label="${esc(n.login.label)}" rel="noopener noreferrer">${LOGIN_IC}<span class="bc-login-t">${t(n.login.label)}</span></a>`);
  const short = ACCT_SHORT[lang] || ACCT_SHORT.vi;
  const appLogin = acctSlot(`<a href="${esc(n.login.href)}" class="bc-press bc-cta bc-login" aria-label="${esc(short)}">${LOGIN_IC}<span class="bc-login-t">${t(short)}</span></a>`);
  const skip = `<a href="#main" class="bc-skip">${s.skip}</a>`;
  if (chrome === 'app') {
    // slim variant for full-screen apps (chart / library): logo, compact nav (desktop), lang + theme, drawer on mobile
    return `${skip}
<header class="bc-header bc-header--app" data-chrome="app"><div class="bc-app-bar">${logo}${desktopNav(n, lang, url)}<div class="bc-hd-actions"><span class="bc-hd-theme">${themeBtn(lang)}</span>${langSwitcher(lang, alternates, url)}${appLogin}${drawerNav(n, lang, url)}</div></div></header>
${disclaimer(lang)}`;
  }
  const v3 = V3[lang] || V3.vi;
  const tick = brokerTicker(lang).map((b) => `<li><a href="${esc(b.href)}" data-bl="${b.slug}"><b data-bl-f="name">${t(b.name)}</b> <span class="num" data-bl-f="per">${b.est ? '≈' : ''}${money(b.amount)}/lot</span></a></li>`).join('');
  return `${skip}
<div class="bc-hd3-util" data-md-skip><div class="bc-hd3-util-in"><p class="bc-hd3-tick"><span class="bc-hd3-live" aria-hidden="true"></span>${t(v3.tick)}</p><ul class="bc-hd3-tick-list">${tick}</ul>${promoBar(lang)}</div></div>
${disclaimer(lang)}
<header class="bc-header bc-hd3" data-chrome="full"><div class="bc-hd3-main">${logo.replace('class="bc-logo-link"', 'class="bc-logo-link bc-hd3-glass"')}<div class="bc-hd3-pill bc-hd3-glass">${desktopNav(n, lang, url, true)}</div><div class="bc-hd-actions bc-hd3-actions bc-hd3-glass"><span class="bc-hd-theme">${themeBtn(lang)}</span>${langSwitcher(lang, alternates, url)}${login}<a class="bc-hd3-cta" href="${esc(v3.ctaHref)}"><span class="bc-hd3-cta-t">${t(v3.cta)}</span>${ARROW}</a></div></div></header>
${bottomNav(lang, url, alternates)}`;
}

// ---------- footer ----------
export function footer({ lang = 'vi', url = '' } = {}) {
  const f = FOOTER[lang] || FOOTER.vi; const s = STR[lang] || STR.vi;
  // DECISIONS "NO backcom.io anywhere": the old site's Myfxbook / Trustpilot review pages are not linked
  const reviews = (f.reviews || []).filter((r) => !/backcom\.io|\/backcom\//i.test(r.href)).map((r) => r.label
    ? `<li><a class="bc-ft-review" href="${esc(r.href)}" target="_blank" rel="noopener noreferrer" data-track="cta_click" data-track-id="${esc(r.track)}"><span class="bc-ft-review-in"><img src="/assets/img/brand/reviews/myfxbook-icon.webp" alt="" width="16" height="16" class="bc-ft-review-ic" loading="lazy">${t(r.label)}</span><span class="sr-only">${t(r.sr)}</span></a></li>`
    : `<li><a class="bc-ft-review" href="${esc(r.href)}" target="_blank" rel="noopener noreferrer" data-track="cta_click" data-track-id="${esc(r.track)}"><img class="bc-rv-ondark" src="/assets/img/brand/reviews/trustpilot-logo-white.svg" alt="Trustpilot" width="61" height="15" loading="lazy"><img class="bc-rv-onlight" src="/assets/img/brand/reviews/trustpilot-logo-black.svg" alt="Trustpilot" width="61" height="15" loading="lazy"><span class="sr-only">${t(r.sr)}</span></a></li>`).join('');
  // every page links the sourced comparison hub from the broker column
  const hubLink = { label: lang === 'en' ? 'Rebate comparison (sourced)' : 'So sánh hoàn phí (có nguồn)', href: geoHubIndex(lang === 'en' ? 'en' : 'vi') };
  const cols = f.cols.map((c) => `<nav class="bc-ft-col" aria-labelledby="${c.id}"><p class="bc-ft-h" id="${c.id}">${t(c.title)}</p><ul class="bc-ft-links">${(c.id === 'ftnav-ft-col-forex' ? [...c.links, hubLink] : c.links).map((l) => l.button
    ? `<li><button type="button" class="bc-ft-link" data-cookie-settings>${t(l.label)}</button></li>`
    : `<li><a class="bc-ft-link" href="${esc(l.href)}"${relAttr(l)}${cur(l.href, url)}>${t(l.label)}</a></li>`).join('')}</ul></nav>`).join('');
  const infoLinks = [...f.infoLinks, {
    href: `tel:${CONTACT.telephone}`,
    text: CONTACT.phone,
    sr: lang === 'vi' ? 'Điện thoại: ' : 'Phone: ',
    icon: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 4h4l2 5-2 2a11 11 0 0 0 4 4l2-2 5 2v4a1 1 0 0 1-1 1C10 20 4 14 4 5a1 1 0 0 1 1-1z"/></svg>',
  }];
  const info = infoLinks.map((i) => `<li><a class="bc-ft-info" href="${esc(i.href)}"${relAttr(i)}><span class="bc-ft-info-ic" aria-hidden="true">${i.icon || ''}</span><span>${i.sr ? `<span class="sr-only">${t(i.sr)}</span>` : ''}${t(i.text)}</span></a></li>`).join('');
  const socials = f.socials.map((so) => `<li><a class="bc-ft-social" href="${esc(so.href)}" aria-label="${esc(so.label)}"${relAttr(so)}><img src="${esc(so.img)}" alt="" width="16" height="16" loading="lazy"><span class="sr-only">${t(so.label)}</span></a></li>`).join('');
  const v3 = V3[lang] || V3.vi;
  const SOC = ['Facebook', 'YouTube', 'Telegram', 'TikTok', 'X'];
  const socTiles = SOC.map((k) => f.socials.find((so) => so.label.toLowerCase() === k.toLowerCase())).filter(Boolean)
    .map((so) => `<li><a class="v3-panel bc-ft3-soc" href="${esc(so.href)}"${relAttr({ ...so, target: '_blank' })}><span class="bc-ft3-soc-ic"><img src="${esc(so.img)}" alt="" width="26" height="26" loading="lazy"></span><span><b>${t(so.label)}</b><span>${t(v3.soc[so.label] || '')}</span></span>${ARROW}</a></li>`).join('');
  const others = f.socials.filter((so) => !SOC.some((k) => k.toLowerCase() === so.label.toLowerCase()));
  return `<footer class="bc-footer bc-ft3"><div class="bc-ft3-in">
<div class="v3-panel v3-panel--gold bc-ft3-brand"><svg class="bc-ft3-arcs" viewBox="0 0 200 200" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M100 20a80 80 0 1 1-56.6 23.4"/><path d="M36 40l7.4 3.4L40 51"/><path d="M100 50a50 50 0 1 1-35.4 14.6"/><path d="M58 62l6.6 2.6L62 71"/><path d="M100 80a20 20 0 1 1-14.1 5.9"/></svg><div>${logoSvg(brandText(NAV[lang].logoAlt), 'bc-ft-logo bc-ft3-logo')}<p class="bc-ft3-line">${t(v3.line[0])} <span class="v3-gold">${t(v3.line[1])}</span></p><p class="bc-ft3-intro">${t(f.intro)}</p></div><div class="bc-ft3-ctas"><a class="v3-btn v3-btn--gold v3-btn--lg bc-ft-cta" href="${esc(f.cta.href)}" data-track="cta_click" data-track-id="footer">${t(f.cta.label)} ${ARROW}</a><a class="v3-btn v3-btn--line v3-btn--lg" href="${esc(v3.contactHref)}">${t(v3.contact)}</a></div></div>
<ul class="bc-ft3-social" aria-label="${esc(f.followTitle)}">${socTiles}</ul>
<div class="bc-ft3-grid">${cols}<div class="v3-panel bc-ft3-info"><p class="bc-ft-h">${t(f.infoTitle)}</p><ul class="bc-ft-infos">${info}</ul>${others.length ? `<p class="bc-ft-h bc-ft-follow">${t(f.followTitle)}</p><ul class="bc-ft-socials">${others.map((so) => `<li><a class="bc-ft-social" href="${esc(so.href)}" aria-label="${esc(so.label)}"${relAttr(so)}><img src="${esc(so.img)}" alt="" width="16" height="16" loading="lazy"><span class="sr-only">${t(so.label)}</span></a></li>`).join('')}</ul>` : ''}</div></div>
<div class="bc-ft3-strip"><div class="bc-ft3-trust">${reviews ? `<span class="bc-ft-reviews-l">${t(f.reviewsLabel)}</span><ul>${reviews}</ul>` : `<span class="bc-ft-reviews-l">${t(v3.ibK)}</span><ul class="bc-ft3-ib">${brokerTicker(lang).map((b) => `<li><a href="${esc(b.href)}" data-bl="${b.slug}">${b.logo ? `<img src="${esc(b.logo)}" alt="" width="18" height="18" loading="lazy" data-bl-f="logo">` : ''}${t(b.name)}</a></li>`).join('')}</ul>`}</div><div class="bc-ft3-risk"><h3 class="bc-ft-risk-h">${f.riskIcon ? f.riskIcon.replace(/ class="[^"]*"/, ' class="bc-ft-risk-ic"') : ''}${t(f.riskTitle)}</h3>${f.riskPs.map((p) => `<p class="bc-ft-risk-p">${p}</p>`).join('')}</div></div>
<div class="bc-ft3-bottom"><p class="bc-ft-copy">${t(f.copyright)}</p><p>${t(v3.ib)}</p></div>
</div></footer>`;
}

// ---------- floating support, risk bar, cookie consent ----------
export function overlays({ lang = 'vi', chrome = 'full' } = {}) {
  if (chrome !== 'full') return '';
  const s = STR[lang] || STR.vi;
  const mid = lang === 'vi'
    ? `<a href="/${lang}/go/zalo" class="bc-sup-btn is-zalo" aria-label="Zalo" target="_blank" rel="noopener"><img src="/assets/img/brand/support/zalo.svg" alt="" width="28" height="28" decoding="async"></a>`
    : `<a href="mailto:support%40backcom.io" class="bc-sup-btn is-mail" aria-label="Email"><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#805B00" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 6.5h17v11h-17zm0 0 8.5 6.5 8.5-6.5"></path></svg></a>`;
  return `<div class="bc-support" data-bc-support><div id="bc-support-links" class="bc-support-links"><a href="/${lang}/go/telegram" class="bc-sup-btn is-tg" aria-label="Telegram" target="_blank" rel="noopener"><img src="/assets/img/brand/support/telegram.svg" alt="" width="44" height="44" decoding="async"></a>${mid}<a href="/${lang}/go/whatsapp" class="bc-sup-btn is-wa" aria-label="WhatsApp" target="_blank" rel="noopener"><img src="/assets/img/brand/support/whatsapp.svg" alt="" width="24" height="24" decoding="async"></a></div><button type="button" class="bc-glass bc-sup-toggle" aria-expanded="false" aria-controls="bc-support-links" aria-label="${esc(s.support)}" title="${esc(s.support)}" data-label-open="${esc(s.support)}" data-label-close="${esc(s.supportClose)}"><svg class="bc-sup-ic-chat" aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 1 3.4 6.5L4 19.5l1.1-3.3A7.9 7.9 0 0 1 4 12Z"></path><path d="M8.5 11h.01M12 11h.01M15.5 11h.01" stroke-width="2.6"></path></svg><svg class="bc-sup-ic-x" aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"></path></svg><span aria-hidden="true" class="bc-sup-dot"></span></button><button type="button" class="bc-top" data-bc-top aria-label="${esc(s.top)}" aria-hidden="true" tabindex="-1"><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"></path></svg></button></div>
<div id="bc-rb" hidden role="region" aria-label="${esc(s.rbAria)}" class="bc-glass bc-rb"><div class="bc-rb-in"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" class="bc-rb-ic" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><path d="M12 9v4"></path><path d="M12 17h.01"></path></svg><p class="bc-rb-p"><b>${s.rbTitle}</b> ${s.rbText} ${s.rbPre} <a href="${RISK_WARNING[lang] || RISK_WARNING.vi}">${s.rbLink}</a> ${s.rbPost}</p><button type="button" id="bc-rb-x" class="bc-rb-x" aria-label="${esc(s.rbClose)}"><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"></path></svg></button></div></div>
<div id="bc-ck-root" data-lang="${lang}"></div>
${consultModal(lang)}`;
}

// ---------- consult modal (ConsultModal + ConsultForm, source "popup") ----------
// Rendered as a <template> so the form ids (bcf-p-*) only exist once core.js opens the modal; core.js intercepts clicks on
// signup links (SIGNUP_PATH_RE), lazy-loads /assets/css/consult.css on hover/focus (the source prefetches the form chunk),
// and posts to the same-origin /api/consult (contract: src/api/home-static.md) with a chat-channel fallback offline.
const FIELD_IC = {
  name: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 20c1.6-3.6 4.6-5.4 8-5.4s6.4 1.8 8 5.4',
  email: 'M5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9A2.5 2.5 0 0 1 5.5 5ZM4 7l8 6 8-6',
  phone: 'M5 4h3.5l1.8 4.6-2.2 1.4a11 11 0 0 0 5.9 5.9l1.4-2.2L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5C10.6 20 4 13.4 3.5 5.6A1.5 1.5 0 0 1 5 4z',
  telegram: 'M21 4L3 11l6.5 2.5L18 7l-6.5 7.5L17 20z',
  exchange: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
};
const fic = (d, cls = 'bcf-icon') => `<svg class="${cls}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"></path></svg>`;
const localAsset = (u = '') => String(u).replace(/^\/brand\/support\//, '/assets/img/brand/support/');

// channels with local /go/* hrefs, shared by the modal and the offline fallback of every consult form
export function consultChannels(lang) {
  const c = staticData(lang, 'consult');
  return ((c && c.copy.channels) || []).map((ch) => ({ name: ch.name, label: ch.label, href: ch.href, icon: ch.icon ? localAsset(ch.icon) : null, newTab: !!ch.newTab }));
}

// config read by core.js for every form[data-consult]
export function consultConfig(lang, source, extra = {}) {
  const c = staticData(lang, 'consult'); if (!c) return null;
  const f = c.copy.form;
  return { locale: lang, source, thanks: THANKS[lang] || THANKS.en, submit: f.submit, sending: f.sending, errors: f.errors, chatTitle: c.copy.chatTitle, channels: consultChannels(lang), ...extra };
}

export function consultFormHtml(lang, prefix = 'p', source = 'popup') {
  const c = staticData(lang, 'consult'); if (!c) return '';
  const f = c.copy.form; const L = f.labels; const P = f.placeholders; const id = (k) => `bcf-${prefix}-${k}`;
  const field = (k, type, attrs, half = false) => `<div class="bcf-item${half ? ' bcf-half' : ''}"><div class="bcf-field">${fic(FIELD_IC[k])}<label for="${id(k)}" class="bcf-label">${t(L[k])}</label><input id="${id(k)}" type="${type}" ${attrs} placeholder="${esc(P[k])}" name="${k}" value=""></div></div>`;
  // only the supported brokers can be picked (src/config/brokers.mjs, docs/DECISIONS.md "Supported brokers" 2026-12-02)
  const groups = (f.exchangeGroups || []).map((g) => ({ ...g, options: g.options.filter((o) => isSupported(o)) })).filter((g) => g.options.length).map((g) => `<optgroup label="${esc(g.label)}">${g.options.map((o) => `<option value="${esc(o)}">${t(o)}</option>`).join('')}</optgroup>`).join('');
  return `<form class="bcf-form" action="/api/consult" method="post" novalidate aria-busy="false" data-consult='${esc(JSON.stringify(consultConfig(lang, source)))}'><div class="bcf-grid">`
    + field('name', 'text', 'autocomplete="name" required')
    + field('email', 'email', 'autocomplete="email" inputmode="email" required')
    + field('phone', 'tel', 'autocomplete="tel" inputmode="tel" required', true)
    + field('telegram', 'text', 'autocomplete="off"', true)
    + `<div class="bcf-item"><div class="bcf-field bcf-select">${fic(FIELD_IC.exchange)}<label for="${id('exchange')}" class="bcf-label">${t(L.exchange)}</label><select id="${id('exchange')}" name="exchange"><option value="" selected>${t(P.exchange)}</option>${groups}<option value="Sàn Khác">${t(f.otherExchange)}</option></select>${fic('M6 9l6 6 6-6', 'bcf-chevron')}</div></div></div>`
    + `<div class="bcf-hp" aria-hidden="true"><label>Website<input type="text" tabindex="-1" autocomplete="off" name="website" value=""></label></div>`
    + `<button type="submit" class="bcf-submit">${t(f.submit)}${fic('M5 12h14M13 6l6 6-6 6', 'bcf-arrow')}</button>`
    + (f.note ? `<p class="bcf-note">${t(f.note.text)} <a href="${esc(f.note.href)}">${t(f.note.link)}</a></p>` : '')
    + '</form>';
}

function consultModal(lang) {
  const c = staticData(lang, 'consult'); if (!c) return '';
  const k = c.copy;
  const chan = consultChannels(lang).map((ch) => `<a href="${esc(ch.href)}"${ch.newTab ? ' target="_blank" rel="noopener"' : ''} data-track="cta_click" data-track-id="consult_${esc(ch.name.toLowerCase())}" class="bc-press bcm-chan">${ch.name === 'Zalo'
    ? `<span class="bcm-chan-zalo"><img src="${esc(ch.icon)}" alt="" width="20" height="20" decoding="async"></span>`
    : ch.icon ? `<img src="${esc(ch.icon)}" alt="" width="22" height="22" decoding="async" class="bcm-chan-ic">`
      : '<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" class="bcm-chan-ic bcm-chan-mail" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 6.5h17v11h-17zm0 0 8.5 6.5 8.5-6.5"></path></svg>'}${t(ch.label || ch.name)}</a>`).join('');
  const trust = (k.trust || []).map((e, i) => `<span>${i > 0 ? ' · ' : ''}<strong>${t(e.val)}</strong> ${t(e.label)}</span>`).join('');
  return `<template id="bc-consult-tpl"><div class="bc-consult" hidden><div aria-hidden="true" class="bc-consult-scrim" data-consult-close></div><div role="dialog" aria-modal="true" aria-labelledby="bc-consult-t" tabindex="-1" class="bc-consult-panel"><span aria-hidden="true" class="bcm-grip"></span><button type="button" data-consult-close aria-label="${esc(k.close)}" class="bc-press bcm-x"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"></path></svg></button><div class="bcm-team"><span class="bcm-av"><img src="/assets/img/home/brand/mascot-consult-128.webp" alt="" width="64" height="61" decoding="async"></span><span class="bcm-team-t"><span class="bcm-team-n">${t(k.team)}</span><span class="bcm-tag"><span aria-hidden="true" class="bcm-dot"></span>${t(k.tag)}</span></span></div><div class="bcm-head"><h2 id="bc-consult-t" class="bcm-title">${t(k.title)}</h2><p class="bcm-intro">${t(k.intro)}</p></div>${consultFormHtml(lang, 'p', 'popup')}<div class="bcm-chat"><p class="bcm-chat-t">${t(k.chatTitle)}</p><div class="bcm-chans">${chan}</div></div><p class="bcm-trust"><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg><span>${trust}</span></p></div></div></template>`;
}
