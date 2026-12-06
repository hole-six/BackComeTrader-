// Helper module (no pages): markup for the chart hub shell — bottom tab bar, "Khác" popover, module host, icons.
// Behaviour lives in assets/js/pages/chart-hub.js (module contract at its top); styles in assets/css/pages/chart-hub.css.
// Layout follows the reference hub's bottom bar (docs/research/rea/turtle-hub/training-quant-more/screens.md §0,
// LEDGER KHC-1/KHC-2) in BackComTrader's own words, icons and gold tokens.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export default async () => [];

const JS_DIR = fileURLToPath(new URL('../../../assets/js/pages/', import.meta.url));
const CSS_DIR = fileURLToPath(new URL('../../../assets/css/pages/', import.meta.url));
export const HUB_MODULES = ['signal', 'structure', 'analysis', 'news', 'training', 'quant', 'bds', 'wiki'];
/** Module scripts that exist at build time (a tab without one shows a "coming soon" state and makes no request). */
export const builtModules = () => HUB_MODULES.filter((id) => existsSync(JS_DIR + `hub-${id}.js`));
/** Module stylesheets that exist at build time (loaded automatically before mount). */
export const builtCss = () => HUB_MODULES.filter((id) => existsSync(CSS_DIR + `hub-${id}.css`));
export const hasHubData = () => existsSync(JS_DIR + 'hub-data.js');

const P = (d) => `<path d="${d}"/>`;
const C = (x, y, r = 1.6) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
// BackComTrader's own glyphs (24×24, stroke).
const HUB_ICONS = {
  chart: P('M7 3.5v3M7 16.5V20M17 3v4.5M17 14.5V21') + '<rect x="5" y="6.5" width="4" height="10" rx="1"/><rect x="15" y="7.5" width="4" height="7" rx="1"/>',
  signal: C(12, 12, 1.8) + P('M15.5 8.5a5 5 0 0 1 0 7M8.5 15.5a5 5 0 0 1 0-7M18.4 5.6a9 9 0 0 1 0 12.8M5.6 18.4a9 9 0 0 1 0-12.8'),
  structure: P('M12 3.5 20.5 8 12 12.5 3.5 8Z') + P('M3.5 12 12 16.5 20.5 12M3.5 16 12 20.5 20.5 16'),
  analysis: C(10.5, 10.5, 6.5) + P('m15.3 15.3 5.2 5.2M8 12.5v-1.5M10.5 12.5V8.5M13 12.5V10'),
  news: P('M4 5.5h12.5V19H6.5A2.5 2.5 0 0 1 4 16.5zM16.5 9H20v7.5a2.5 2.5 0 0 1-2.5 2.5M7.5 9h5.5M7.5 12.5h5.5M7.5 16h3.5'),
  training: P('M11.5 6.5 5 12l6.5 5.5zM19.5 6.5 13 12l6.5 5.5z'),
  quant: P('M17.5 5H6.5l6 7-6 7h11'),
  more: '<circle cx="6" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
  bds: P('M3.5 20.5h17M5 20.5V10l7-5.5 7 5.5v10.5M9.5 20.5v-5h5v5'),
  wiki: P('M3 5.5c2.7-1 6-1 9 1 3-2 6.3-2 9-1V19c-2.7-1-6-1-9 1-3-2-6.3-2-9-1zM12 6.5V20'),
  blog: P('M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4'),
  bell: P('M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0'),
  belloff: P('M6 16V11a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2H9M10 20.5a2 2 0 0 0 4 0M3 3l18 18'),
  gear: C(12, 12, 3) + P('M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7'),
  install: P('M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M4.5 20h15'),
  back: P('M15 5.5 8.5 12l6.5 6.5'),
  chev: P('m9.5 6 6 6-6 6'),
  ext: P('M8 16 16 8M9.5 8H16v6.5'),
  x: P('M6 6l12 12M18 6 6 18'),
  sun: C(12, 12, 4) + P('M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4'),
  moon: P('M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'),
};
const sprite = `<svg class="hub-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${Object.entries(HUB_ICONS)
  .map(([k, v]) => `<symbol id="hubi-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${v}</symbol>`).join('')}</svg>`;
const ic = (k) => `<svg class="hub-ic" aria-hidden="true"><use href="#hubi-${k}"/></svg>`;
const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const L = {
  vi: { bar: 'Công cụ', tabs: 'Chọn công cụ', back: 'Quay lại', more: 'Khác', moreTitle: 'Công cụ khác', analysis: 'Phân tích', bds: 'BĐS',
    install: 'Cài đặt app', notify: 'Bật thông báo', settings: 'Cài đặt', blogTip: 'Mở thư viện bài viết' },
  en: { bar: 'Tools', tabs: 'Choose a tool', back: 'Back', more: 'More', moreTitle: 'More tools', analysis: 'Analysis', bds: 'Real estate',
    install: 'Install app', notify: 'Turn on alerts', settings: 'Settings', blogTip: 'Open the article library' },
};

/** The module host goes next to <main class="ch-app">, inside .hub-shell. */
export const hubHost = (lang) => `<section class="hub-host" id="hub-host" role="tabpanel" tabindex="-1" hidden aria-label="${esc(L[lang].bar)}"></section>`;

/** Bottom tab bar + "Khác" popover + scrim. */
export function hubBar(lang) {
  const t = L[lang];
  const tab = (id, text, extra = '') => `<button type="button" role="tab" class="hub-tab${id === 'chart' ? ' is-on' : ''}" id="hub-tab-${id}" data-tab="${id}" aria-selected="${id === 'chart'}" tabindex="${id === 'chart' ? 0 : -1}"${id === 'chart' ? '' : ' aria-controls="hub-host"'}${extra}>${ic(id)}<span class="hub-tl">${text}</span></button>`;
  const item = (go, icon, text, extra = '') => `<button type="button" role="menuitem" class="hub-pop-i" data-go="${go}"${extra}>${ic(icon)}<span class="hub-pop-l">${esc(text)}</span></button>`;
  const mods = builtModules();
  return `${sprite}
<nav class="hub-bar" id="hub-bar" aria-label="${esc(t.bar)}" data-md-skip data-mods="${mods.join(',')}" data-css="${builtCss().join(',')}" data-hubdata="${hasHubData() ? 1 : 0}" data-v="${Date.now().toString(36)}">
  <button type="button" class="hub-back" id="hub-back" aria-label="${esc(t.back)}" title="${esc(t.back)}" hidden>${ic('back')}</button>
  <div class="hub-tabs" role="tablist" aria-label="${esc(t.tabs)}">
    ${tab('chart', 'Chart')}
    ${tab('signal', 'Signal')}
    ${tab('structure', '<span class="hub-lw">Market Structure</span><span class="hub-ln">Structure</span>', ' aria-label="Market Structure"')}
    ${tab('analysis', esc(t.analysis))}
    ${tab('news', 'News')}
    ${tab('training', 'Training')}
    ${tab('quant', 'Quant')}
  </div>
  <button type="button" class="hub-more" id="hub-tab-more" aria-haspopup="menu" aria-expanded="false" aria-controls="hub-pop" title="${esc(t.moreTitle)}">${ic('more')}<span class="hub-tl">${esc(t.more)}</span></button>
  <div class="hub-pop" id="hub-pop" role="menu" aria-label="${esc(t.moreTitle)}" hidden>
    <div class="hub-pop-h" role="presentation">${esc(t.moreTitle)}</div>
    ${item('install', 'install', t.install, ' hidden')}
    ${item('quant', 'quant', 'Quant', ' data-mobile-only')}
    ${item('bds', 'bds', t.bds)}
    ${item('wiki', 'wiki', 'Wiki')}
    <a role="menuitem" class="hub-pop-i" data-go="blog" href="/${lang}/library" title="${esc(t.blogTip)}">${ic('blog')}<span class="hub-pop-l">Blog</span><span class="hub-pop-ext">${ic('ext')}</span></a>
    ${lang === 'vi' ? `<a role="menuitem" class="hub-pop-i" href="/vi/blog/kien-thuc/bieu-do-mien-phi">${ic('chart')}<span class="hub-pop-l">Hướng dẫn Chart miễn phí</span><span class="hub-pop-ext">${ic('ext')}</span></a>` : ''}
    ${item('notify', 'bell', t.notify, ' data-state="off"')}
    ${item('settings', 'gear', t.settings)}
  </div>
</nav>
<div class="hub-scrim" id="hub-scrim" hidden></div>`;
}
