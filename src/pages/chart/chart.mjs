// T6-chart-app — BackComTrader trading chart: /vi/tools/chart and /en/tools/chart (?sym=XAUUSD&tf=1m, one-shot deep link)
// Shell HTML only; everything interactive lives in assets/js/pages/chart*.js on top of vendored lightweight-charts 5.2.
import { applySeo, softwareApplication } from '../../lib/seo.mjs';
import { hubBar, hubHost } from './_hub.mjs';
import { uiTree, uiStr } from '../../lib/ui-tree.mjs';

// Every string of the shell (labels, tool names, shortcut list, the extras of _extra-i18n.mjs) lives in src/data/<code>/ui-misc-chart.json:
// chart.* = the table that is also shipped to the browser as #ch-i18n, shell.* / hub.* / seo.* = page-only strings. Any language falls back to English.
const DICT = 'ui-misc-chart.json';
const chartT = (lang) => uiTree(lang, 'chart', DICT);

const P = (d) => `<path d="${d}"/>`;
const C = (x, y, r = 1.8) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const ICONS = {
  search: C(11, 11, 6.5) + P('m16 16 4.5 4.5'), chev: P('m7 10 5 5 5-5'), 'chev-r': P('m10 7 5 5-5 5'),
  candles: P('M7 4v3M7 17v3M17 4v5M17 15v5') + '<rect x="4.5" y="7" width="5" height="10" rx="1"/><rect x="14.5" y="9" width="5" height="6" rx="1"/>',
  hollow: P('M7 4v3M7 17v3M17 4v5M17 15v5') + '<rect x="4.5" y="7" width="5" height="10" rx="1"/><rect x="14.5" y="9" width="5" height="6" rx="1" stroke-dasharray="2 2"/>',
  bars: P('M7 4v16M4 8h3M7 15h3M17 6v14M14 9h3M17 17h3'), line: P('m3 17 5-6 4 3 4-7 5 5'), area: P('m3 17 5-6 4 3 4-7 5 5V20H3z'),
  ha: P('M7 3v3M7 18v3M17 3v6M17 15v6') + '<rect x="4.5" y="6" width="5" height="12" rx="2.5"/><rect x="14.5" y="9" width="5" height="6" rx="2.5"/>', baseline: P('M3 12h18M3 16l5-8 4 6 4-4 5 3'),
  't-renko': '<rect x="3" y="15" width="5" height="5" rx=".6"/><rect x="8" y="10" width="5" height="5" rx=".6"/><rect x="13" y="5" width="5" height="5" rx=".6"/>' + P('M19 9h2'),
  't-pnf': P('M4 5l4 4M8 5 4 9M4 11l4 4M8 11l-4 4') + C(16, 9, 2.5) + C(16, 16, 2.5), 't-kagi': P('M3 18h3V8h4v6h4V4h3v9h4'), 't-lb': '<rect x="3" y="12" width="4.5" height="8"/><rect x="9.5" y="6" width="4.5" height="10"/><rect x="16" y="9" width="4.5" height="6"/>',
  ind: P('M4 19V5M4 19h16M8 15l3-4 3 2 5-6'), 'ind-off': P('M4 19V5M4 19h16M8 15l3-4 3 2 5-6M3 3l18 18'),
  camera: '<rect x="3" y="6.5" width="18" height="13" rx="2.5"/>' + C(12, 13, 3.5) + P('M8.5 6.5 10 4h4l1.5 2.5'),
  gift: '<rect x="3.5" y="8" width="17" height="4" rx="1"/><rect x="5" y="12" width="14" height="8" rx="1"/>' + P('M12 8v12M12 8S10.5 3.5 8 4.5 9 8 12 8Zm0 0s1.5-4.5 4-3.5S15 8 12 8Z'),
  sun: C(12, 12, 4) + P('M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4'), moon: P('M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z'),
  gear: C(12, 12, 3) + P('M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.6 7.6 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4 1 2-3.4z'),
  expand: P('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'), compress: P('M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5'), list: P('M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'),
  menu: P('M4 7h16M4 12h16M4 17h16'), layout: '<rect x="3" y="4" width="18" height="16" rx="2"/>' + P('M12 4v16M3 12h9'), layers: P('m12 4 9 5-9 5-9-5zM3 14l9 5 9-5'),
  cursor: P('M5 3.5 18.5 10l-6 1.8L9.7 18z'), magnet: P('M6 4v7a6 6 0 0 0 12 0V4h-4v7a2 2 0 0 1-4 0V4zM6 8h4M14 8h4'),
  eye: P('M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z') + C(12, 12, 3), lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/>' + P('M8 10.5V8a4 4 0 0 1 8 0v2.5'),
  trash: P('M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5'), undo: P('M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3'), redo: P('m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3'),
  plus: P('M12 5v14M5 12h14'), x: P('M6 6l12 12M18 6 6 18'), star: P('m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z'),
  pen: P('M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4'), copy: '<rect x="8" y="8" width="12" height="12" rx="2"/>' + P('M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8'),
  download: P('M12 4v11M7 10.5l5 5 5-5M4.5 20h15'), external: P('M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'),
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/>' + P('M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M7 14h10'), info: C(12, 12, 9) + P('M12 11v5.5M12 7.5h.01'),
  drag: P('M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01'), pencil: P('M4 20l1-5L16 4l4 4L9 19zM14 6l4 4'),
  bell: P('M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0'), 'bell-off': P('M6 16V11a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2H9M10 20.5a2 2 0 0 0 4 0M3 3l18 18'),
  'lock-bell': P('M5 15v-4a5 5 0 0 1 9-3M5 15l-1.5 2h8M8 20a2 2 0 0 0 3 0') + '<rect x="13" y="13" width="8" height="7" rx="1.5"/>' + P('M15 13v-1.5a2 2 0 0 1 4 0V13'),
  // drawing tools
  't-cursor': P('M5 3.5 18.5 10l-6 1.8L9.7 18z'), 't-tline': C(5, 19) + C(19, 5) + P('m6.3 17.7 11.4-11.4'), 't-ray': C(5, 19) + P('M6.3 17.7 21 3'),
  't-extline': C(9, 15) + C(15, 9) + P('M3 21 21 3'), 't-hray': C(5, 12) + P('M6.8 12H21'), 't-hline': P('M3 12h18') + C(12, 12), 't-vline': P('M12 3v18') + C(12, 12),
  't-crossline': P('M3 12h18M12 3v18') + C(12, 12), 't-arrow': P('M4 20 19 5M12 5h7v7'), 't-infoline': C(5, 19) + C(15, 9) + P('m6.3 17.7 7.4-7.4') + '<rect x="15" y="3" width="6" height="5" rx="1"/>',
  't-channel': P('M3 14 16 4M8 20 21 10') + P('M5.5 17 18.5 7'), 't-linreg': P('M3 15 21 7') + P('M3 19l18-8M3 11l18-8'), 't-avwap': C(4, 18) + P('M5.5 17c3-1 4-6 7-6s4 3 8 1'),
  't-path': P('m3 18 5-9 5 5 7-9') + P('M16 5h4v4'), 't-rect': '<rect x="4" y="6" width="16" height="12" rx="1"/>', 't-ellipse': '<ellipse cx="12" cy="12" rx="9" ry="6"/>',
  't-triangle': P('M12 4 21 19H3z'), 't-range': '<rect x="4" y="5" width="16" height="14" rx="1" stroke-dasharray="3 2"/>' + P('M12 8v8M10 10l2-2 2 2M8 12h8'),
  't-arrowup': P('M12 4 19 12h-4v8H9v-8H5z'), 't-arrowdown': P('M12 20 5 12h4V4h6v8h4z'),
  't-fib': P('M3 5h18M3 9.5h18M3 13.5h18M3 19h18') + P('m5 19 14-14'), 't-fibext': P('m3 18 5-10 5 6') + P('M13 4h8M13 9h8M13 14h8'),
  't-fibfan': P('M4 20 20 4M4 20l16-6M4 20l16-11M4 20 13 4'), 't-fibtime': P('M4 4v16M7 4v16M10 4v16M15 4v16M21 4v16'), 't-fibchannel': P('M3 16 15 4M6 20 18 8M9 22l12-12'),
  't-pitchfork': C(4, 18) + P('M5.3 16.7 12 10M12 10l9-2M12 10l9 4M12 10h9M9 6l6 10'), 't-schiff': C(4, 14) + P('M5.5 13 12 10M12 10l9-2M12 10l9 4M12 10h9M9 6l6 10'),
  't-modschiff': C(7, 12) + P('M8.5 11.5 12 10M12 10l9-2M12 10l9 4M12 10h9M9 6l6 10'), 't-insidefork': C(4, 18) + P('M5.3 16.7 12 10M12 10l9-1M12 10l9 3M9 6l6 10'),
  't-gannfan': P('M4 20 20 4M4 20 20 12M4 20 12 4M4 20h16M4 20V4'), 't-gannbox': '<rect x="4" y="4" width="16" height="16"/>' + P('M4 20 20 4M4 4l16 16M12 4v16M4 12h16'),
  't-xabcd': P('m3 17 4-11 4 7 4-9 6 14') + C(3, 17, 1.2) + C(21, 18, 1.2), 't-abcd': P('m3 18 6-12 5 7 7-9'), 't-hns': P('m2 17 3-6 3 4 4-10 4 10 3-4 3 6M5 15h14'),
  't-elliott': P('m2 19 4-7 3 3 5-10 3 5 5-6'), 't-elliottabc': P('m3 6 6 10 5-6 7 9'),
  't-text': P('M5 6V4.5h14V6M12 4.5v15M9 19.5h6'), 't-callout': P('M4 5h16v10h-9l-5 4v-4H4z'), 't-pricelabel': P('M3 12 8 6h13v12H8z') + C(8.5, 12, 1),
  't-brush': P('M3 17c3-4 5 2 8-2s3-8 6-8 2 4 4 4'), 't-vprofile': P('M3 4v16M3 6h8M3 9h13M3 12h17M3 15h10M3 18h5'),
  't-long': P('M4 4v16M4 13h16M4 9h16') + '<path d="M4 4h16v5H4z" fill="currentColor" fill-opacity=".25" stroke="none"/>', 't-short': P('M4 4v16M4 11h16M4 15h16') + '<path d="M4 15h16v5H4z" fill="currentColor" fill-opacity=".25" stroke="none"/>',
  't-measure': P('m3.5 16.5 13-13 4 4-13 13z') + P('M7.5 12.5l1.5 1.5M10 10l2 2M12.5 7.5l1.5 1.5'),
};
const sprite = `<svg class="ch-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${Object.entries(ICONS)
  .map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${v}</symbol>`).join('')}</svg>`;
const ic = (k) => `<svg class="ic" aria-hidden="true"><use href="#i-${k}"/></svg>`;
const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function body(lang) {
  const t = chartT(lang);
  const broker = `/${lang}/broker`;
  return `${sprite}
<div class="hub-shell" id="hub-shell">
<main class="ch-app" id="main" data-lang="${lang}" data-broker="${broker}" data-brand="BackComTrader">
  <h1 class="ch-sr">${esc(t.h1)}</h1>
  <p class="ch-sr" id="ch-about">${esc(t.about)}</p>
  <div class="ch-top" role="toolbar" aria-label="${esc(t.chart)}" data-md-skip>
    <button type="button" class="ch-sym" id="ch-sym" title="${esc(t.symbol)}"><span class="ch-live-dot" id="ch-live-dot"></span><b id="ch-sym-name">XAUUSD</b>${ic('search')}</button>
    <div class="ch-tfs" id="ch-tfs" role="group" aria-label="${esc(t.timeframe)}"></div>
    <div class="ch-dd" id="ch-dd-tf"><button type="button" class="ch-btn ch-tf-more" data-dd="tf" title="${esc(t.moreTf)}"><span id="ch-tf-cur"></span>${ic('chev')}</button></div>
    <span class="ch-vsep"></span>
    <button type="button" class="ch-btn" data-dd="layout" title="${esc(t.layout)}"><span id="ch-layout-ic"></span><span class="ch-lbl">${esc(t.layout)}</span>${ic('chev')}</button>
    <button type="button" class="ch-btn" id="ch-ind-btn" title="${esc(t.indicators)} (/)">${ic('ind')}<span class="ch-lbl">${esc(t.indicators)}</span></button>
    <button type="button" class="ch-btn" data-dd="type" title="${esc(t.chartType)}"><span id="ch-type-ic">${ic('candles')}</span><span class="ch-lbl" id="ch-type-lbl">${esc(t.t_candles)}</span>${ic('chev')}</button>
    <button type="button" class="ch-btn ch-hide-m" data-dd="draw" title="${esc(t.draw)}">${ic('pencil')}<span class="ch-lbl">${esc(t.draw)}</span>${ic('chev')}</button>
    <button type="button" class="ch-btn" id="ch-alert-btn" title="${esc(t.alerts)} (Alt+A)">${ic('bell')}<span class="ch-lbl">${esc(t.alerts)}</span><span class="ch-badge" id="ch-alert-n" hidden></span></button>
    <button type="button" class="ch-btn ch-hide-m" data-dd="shot" title="${esc(t.screenshot)} (Alt+P)">${ic('camera')}<span class="ch-lbl">${esc(t.screenshot)}</span></button>
    <span class="ch-grow"></span>
    <a class="ch-rebate" href="${broker}">${ic('gift')}<span>${esc(t.rebate)}</span></a>
    <button type="button" class="ch-icon ch-hide-m" id="ch-undo" title="${esc(t.undoT)} (Ctrl+Z)" aria-label="${esc(t.undoT)}">${ic('undo')}</button>
    <button type="button" class="ch-icon ch-hide-m" id="ch-redo" title="${esc(t.redoT)} (Ctrl+Y)" aria-label="${esc(t.redoT)}">${ic('redo')}</button>
    <button type="button" class="ch-icon ch-hide-m" id="ch-help-btn" title="${esc(t.help)} (?)" aria-label="${esc(t.help)}">${ic('keyboard')}</button>
    <button type="button" class="ch-icon" id="ch-theme" title="${esc(t.theme)}" aria-label="${esc(t.theme)}">${ic('sun')}</button>
    <button type="button" class="ch-icon" id="ch-settings-btn" title="${esc(t.chartSettings)}" aria-label="${esc(t.chartSettings)}">${ic('gear')}</button>
    <button type="button" class="ch-icon ch-hide-m" id="ch-full" title="${esc(t.fullscreen)} (Shift+F)" aria-label="${esc(t.fullscreen)}">${ic('expand')}</button>
    <button type="button" class="ch-icon ch-hide-m" id="ch-wl-toggle" title="${esc(t.watchlist)} (Alt+W)" aria-label="${esc(t.watchlist)}" aria-pressed="true">${ic('list')}</button>
  </div>
  <div class="ch-wl-chips" id="ch-wl-chips" data-md-skip></div>
  <div class="ch-body" data-md-skip>
    <nav class="ch-tools" id="ch-tools" aria-label="${esc(t.draw)}"></nav>
    <section class="ch-stage" id="ch-stage">
      <div class="ch-grid" id="ch-grid"></div>
      <div class="ch-favbar" id="ch-favbar" hidden></div>
      <button type="button" class="ch-mtf-fab" id="ch-mtf-fab">MTF</button>
    </section>
    <div class="ch-rhandle" id="ch-rhandle" role="separator" aria-orientation="vertical" aria-label="${esc(t.watchlist)}"></div>
    <aside class="ch-side" id="ch-side" aria-label="${esc(t.watchlist)}">
      <div class="ch-side-head">
        <select class="ch-wl-pick" id="ch-wl-pick" aria-label="${esc(t.watchlist)}"></select>
        <button type="button" class="ch-icon ch-icon-sm" id="ch-wl-add" title="${esc(t.addSymbol)}" aria-label="${esc(t.addSymbol)}">${ic('plus')}</button>
        <button type="button" class="ch-icon ch-icon-sm" id="ch-wl-manage" title="${esc(t.wlManage)}" aria-label="${esc(t.wlManage)}">${ic('menu')}</button>
        <button type="button" class="ch-icon ch-icon-sm ch-show-m" id="ch-wl-close" aria-label="${esc(t.close)}">${ic('x')}</button>
      </div>
      <div class="ch-wl-flags" id="ch-wl-flags" hidden></div>
      <div class="ch-wl-cols"><span>${esc(t.symbol)}</span><span>${esc(uiStr(lang, 'shell.last', null, DICT))}</span><span>%</span></div>
      <ul class="ch-wl" id="ch-wl"></ul>
      <section class="ch-mtf" id="ch-mtf" aria-label="${esc(t.mtf)}" data-k="neutral">
        <div class="ch-mtf-head"><span class="ch-mtf-dot" aria-hidden="true"></span><b>MTF — <span class="ch-mtf-sym"></span></b><span class="ch-mtf-status"></span><button type="button" class="ch-mtf-toggle" id="ch-mtf-toggle" aria-pressed="true">MTF</button></div>
        <div class="ch-mtf-body">
          <div class="ch-mtf-card is-neutral"><b class="ch-mtf-label">—</b><small class="ch-mtf-detail"></small></div>
          <svg class="ch-mtf-gauge" viewBox="0 0 200 130" aria-hidden="true"><path class="ch-mtf-arc" d="M20 100 A80 80 0 0 1 35.28 52.98" style="stroke:var(--color-gauge-1)"/><path class="ch-mtf-arc" d="M35.28 52.98 A80 80 0 0 1 75.28 23.92" style="stroke:var(--color-gauge-2)"/><path class="ch-mtf-arc" d="M75.28 23.92 A80 80 0 0 1 124.72 23.92" style="stroke:var(--color-gauge-3)"/><path class="ch-mtf-arc" d="M124.72 23.92 A80 80 0 0 1 164.72 52.98" style="stroke:var(--color-gauge-4)"/><path class="ch-mtf-arc" d="M164.72 52.98 A80 80 0 0 1 180 100" style="stroke:var(--color-gauge-5)"/>
            <text x="20" y="122">${esc(t.mtfDown)}</text><text x="180" y="122" text-anchor="end">${esc(t.mtfUp)}</text>
            <polygon class="ch-mtf-needle" points="96,100 100,28 104,100" transform="rotate(0 100 100)"/><circle class="ch-mtf-pivot" cx="100" cy="100" r="7"/></svg>
          <div class="ch-mtf-rows"></div><small class="ch-mtf-note">${esc(t.mtfNote)}</small>
        </div>
      </section>
      <div class="ch-info" id="ch-info"></div>
      <a class="ch-rebate-card" href="${broker}">
        <span class="ch-rebate-ic">${ic('gift')}</span>
        <span><b>${esc(t.rebate)}</b><small>${esc(t.rebateLong)}</small><em>${esc(t.rebateCta)} →</em></span>
      </a>
    </aside>
  </div>
  <footer class="ch-status" data-md-skip>
    <span class="ch-src" id="ch-src"></span>
    <span class="ch-grow"></span>
    <span class="ch-disc ch-hide-m">${esc(t.disclaimer)}</span>
    <a class="ch-attr" href="https://www.tradingview.com/" target="_blank" rel="noopener">${esc(t.attribution)}</a>
    <button type="button" class="ch-clock" id="ch-clock" title="${esc(t.timezone)}"></button>
  </footer>
  <nav class="ch-mnav" aria-label="${esc(t.chart)}" data-md-skip>
    <button type="button" data-m="wl">${ic('list')}<span>${esc(t.mWl)}</span></button>
    <button type="button" data-m="ind">${ic('ind')}<span>${esc(t.indicators)}</span></button>
    <button type="button" data-m="draw">${ic('pencil')}<span>${esc(t.draw)}</span></button>
    <button type="button" data-m="alerts">${ic('bell')}<span>${esc(t.mAlerts)}</span></button>
    <a href="${broker}" class="ch-mnav-cta" title="${esc(t.rebate)}">${ic('gift')}<span>${esc(t.mRebate)}</span></a>
  </nav>
  <div class="ch-menu ch-menu-tf" id="ch-menu-tf" hidden data-md-skip></div>
  <div class="ch-menu" id="ch-menu-type" hidden data-md-skip></div>
  <div class="ch-menu ch-menu-layout" id="ch-menu-layout" hidden data-md-skip></div>
  <div class="ch-menu ch-menu-draw" id="ch-menu-draw" hidden data-md-skip></div>
  <div class="ch-menu" id="ch-menu-shot" hidden data-md-skip>
    <button type="button" class="ch-mi" data-shot="download:grid">${ic('download')}${esc(t.downloadGrid)}</button>
    <button type="button" class="ch-mi" data-shot="copy:grid">${ic('copy')}${esc(t.copyGrid)}</button>
    <button type="button" class="ch-mi" data-shot="download:pane">${ic('download')}${esc(t.downloadPane)}</button>
    <button type="button" class="ch-mi" data-shot="copy:pane">${ic('copy')}${esc(t.copyImgPane)}</button>
    <button type="button" class="ch-mi" data-shot="open:pane">${ic('external')}${esc(t.openImg)}</button>
    <div class="ch-msep"></div>
    <button type="button" class="ch-mi" data-shot="share">${ic('external')}${esc(t.shareLink)}</button>
  </div>
  <div class="ch-menu ch-fly" id="ch-fly" hidden data-md-skip></div>
  <div class="ch-menu ch-ctx" id="ch-ctx" hidden data-md-skip></div>
  <div class="ch-scrim" id="ch-scrim" hidden></div>
  <div class="ch-modal" id="ch-dlg" role="dialog" aria-modal="true" hidden data-md-skip><div class="ch-dlg-box" id="ch-dlg-box"></div></div>
  <div class="ch-tfq" id="ch-tfq" hidden></div>
  <div class="ch-toast" id="ch-toast" role="status" hidden></div>
  <noscript><p class="ch-nojs">${esc(uiStr(lang, 'shell.noscript', null, DICT))}</p></noscript>
</main>
${hubHost(lang)}
</div>
${hubBar(lang)}
<script type="application/json" id="ch-i18n">${JSON.stringify(t).replace(/</g, '\\u003c')}</script>`;
}

export default async function (ctx) {
  const alternates = { vi: '/vi/tools/chart', en: '/en/tools/chart' };
  return ctx.langs.map((lang) => {
    const url = alternates[lang]; const t = chartT(lang);
    const html = ctx.renderPage({
      lang, url, title: t.title, description: t.description,
      body: body(lang), css: ['/assets/css/pages/chart.css', '/assets/css/pages/chart-hub.css'],
      // chart-core + chart-data + chart-boot run first: chart-boot starts the bars request of the panes on screen while the
      // rest downloads / runs (docs/research/chart-perf/RESULT.md)
      js: ['/assets/js/pages/chart-core.js', '/assets/js/pages/chart-data.js', '/assets/js/pages/chart-boot.js', '/assets/vendor/lightweight-charts/lightweight-charts.standalone.production.js', '/assets/js/pages/chart-hub.js',
        '/assets/js/pages/chart-indicators.js', '/assets/js/pages/chart-pine.js', '/assets/js/pages/chart-drawings.js', '/assets/js/pages/chart-valuation.js', '/assets/js/pages/chart-onchain.js', '/assets/js/pages/chart-layers.js', '/assets/js/pages/chart-pane.js', '/assets/js/pages/chart.js'],
      bodyClass: 'page-chart', chrome: 'app', alternates,
      head: '<link rel="preconnect" href="https://api.hyperliquid.xyz" crossorigin><link rel="preconnect" href="https://api.binance.com" crossorigin><link rel="dns-prefetch" href="//stream.binance.com">',
    });
    // phones: draw under the notch / home indicator (viewport-fit=cover) — the chart CSS pads with env(safe-area-inset-*)
    const htmlFit = html.replace('content="width=device-width, initial-scale=1"', 'content="width=device-width, initial-scale=1, viewport-fit=cover"');
    return {
      url,
      html: applySeo(htmlFit, {
        lang, url, title: t.title, description: t.description, alternates, pageType: 'WebPage',
        breadcrumbs: [{ name: uiStr(lang, 'shell.breadcrumbTools', null, DICT), url: `/${lang}/tools` }, { name: t.h1, url }],
        schema: [softwareApplication({ url, lang, name: t.h1, description: t.description, features: uiTree(lang, 'seo', DICT).features })],
      }),
    };
  });
}
