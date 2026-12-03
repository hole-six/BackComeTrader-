// BackComTrader /app — Trading tools (source /dashboard/tools/**). Ledger APP-26…APP-32, APP-115.
// The in-app tool pages reuse the public tool modules built by T4 (src/pages/tools/*.mjs) without forking their logic:
// each public module is rendered through a capturing ctx and only its tool section (.bct-tool) is embedded here, with
// the public tool CSS/JS. Rebate comparison links to the public comparison page; the chart app is linked as an extra.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { appPage, both } from './_shell.mjs';
import { T, esc, icon, pageHead, muse, KIT_CSS, KIT_JS, link, ROOT } from './tools-kit.mjs';

// Index order = source order (5 listed tools; rebate comparison is routed but not listed).
export const TOOLS = [
  { slug: 'forex-market-hours', cat: 'forex', ic: 'clock', muse: 'bc-ic-market-hours', mod: 'sessions', js: ['/assets/js/pages/tools-fxcore.js', '/assets/js/pages/tools-sessions.js'], pub: { vi: '/vi/tools/gio-giao-dich-forex', en: '/en/tools/forex-market-hours' } },
  { slug: 'economic-calendar', cat: 'forex', ic: 'calendar', muse: 'bc-ic-economic-calendar', mod: 'econcal', js: ['/assets/js/pages/tools-econcal.js'], css: ['/assets/css/pages/tools-econcal.css'], pub: { vi: '/vi/tools/economic-calendar', en: '/en/tools/economic-calendar' } },
  { slug: 'position-size-calculator', cat: 'forex', ic: 'scale', muse: 'bc-ic-position-size', mod: 'lotsize', js: ['/assets/js/pages/tools-lotsize.js'], pub: { vi: '/vi/tools/position-size-calculator', en: '/en/tools/position-size-calculator' } },
  { slug: 'candlestick-patterns', cat: 'reference', ic: 'bars', muse: 'bc-ic-candlestick', mod: 'candlestick', js: ['/assets/js/pages/tools-candlestick.js'], pub: { vi: '/vi/tools/candlestick-patterns', en: '/en/tools/candlestick-patterns' } },
  { slug: 'fear-greed-index', cat: 'sentiment', ic: 'bolt', muse: 'bc-ic-fear-greed', mod: 'feargreed', js: ['/assets/js/pages/tools-feargreed.js'], pub: { vi: '/vi/tools/chi-so-so-hai-tham-lam', en: '/en/tools/fear-greed-index' } },
];
const COMPARE = { slug: 'rebate-comparison', cat: 'forex', ic: 'compare', muse: 'bc-ic-compare', pub: { vi: '/vi/so-sanh-hoan-phi-cac-san', en: '/en/so-sanh-hoan-phi-cac-san' } };
const EXTRA = {
  en: [
    { title: 'Trading Chart', desc: 'Live candlestick chart with drawing tools and indicators', href: '/en/tools/chart', muse: 'bc-ic-chart-tool' },
    { title: 'Account Checker', desc: 'Check whether your broker account earns rebates', href: '/en/tools/account-checker', muse: 'bc-ic-account-check' },
  ],
  vi: [
    { title: 'Biểu Đồ Giao Dịch', desc: 'Biểu đồ nến trực tiếp với công cụ vẽ và chỉ báo', href: '/vi/tools/chart', muse: 'bc-ic-chart-tool' },
    { title: 'Kiểm Tra Tài Khoản', desc: 'Kiểm tra tài khoản sàn của bạn có nhận hoàn phí không', href: '/vi/tools/kiem-tra-tai-khoan', muse: 'bc-ic-account-check' },
  ],
};
const MORE = { en: 'More from BackComTrader', vi: 'Thêm từ BackComTrader' };
const OPEN_FULL = { en: 'Open full page', vi: 'Mở trang đầy đủ' };
const NS = ['dashboard/tools'];

// Small glyphs for the "Other Tools" strip (<= 24 px, so SVG per the Muse rule).
const GLYPH = {
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  scale: '<path d="M7 7.5a2.5 2.5 0 1 0 0 .01M17 7.5a2.5 2.5 0 1 0 0 .01M5 20l2-6 2 6M15 20l2-6 2 6M7 14V10M17 14v-4"/>',
  bars: '<path d="M5 20V12M10 20V8M15 20v-5M20 20V5M3.5 20.5h17"/>',
  bolt: '<path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12z"/>',
  compare: '<path d="M4.5 8.5h14L15 5M19.5 15.5h-14L9 19"/>',
};
const glyph = (k) => `<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPH[k]}</svg>`;

function toolCard(lang, t, x) {
  const it = (k) => t(`dashboard/tools:items.${x.slug}.${k}`);
  return `<a class="ap-card at-card" href="${link(lang, `/tools/${x.slug}`)}"><div class="at-card-top"><span class="at-ic">${muse(x.muse, 40, '')}</span><span class="pk-tag">${esc(t(`dashboard/tools:categories.${x.cat}`))}</span></div>
<h2 class="at-card-t">${esc(it('title'))}</h2><p class="at-card-d">${esc(it('desc'))}</p><span class="at-open">${esc(t('dashboard/tools:open_tool'))}${icon('arrowRight')}</span></a>`;
}

function indexBody(lang) {
  const t = T(lang);
  const extra = EXTRA[lang].map((x) => `<a class="ap-card at-card is-extra" href="${x.href}"><div class="at-card-top"><span class="at-ic">${muse(x.muse, 40, '')}</span></div><h2 class="at-card-t">${esc(x.title)}</h2><p class="at-card-d">${esc(x.desc)}</p><span class="at-open">${esc(t('dashboard/tools:open_tool'))}${icon('arrowRight')}</span></a>`).join('');
  return `<div class="ap-page at" data-at="index">
${pageHead({ title: t('dashboard/tools:title'), sub: t('dashboard/tools:description'), badge: ` <span class="at-count">${TOOLS.length}</span>` })}
<div class="at-grid">${TOOLS.map((x) => toolCard(lang, t, x)).join('')}</div>
<h2 class="pk-h2 at-more-h">${esc(MORE[lang])}</h2><div class="at-grid">${extra}</div>
</div>`;
}

function otherTools(lang, t, current) {
  const items = TOOLS.filter((x) => x.slug !== current).map((x) => `<a class="at-other" href="${link(lang, `/tools/${x.slug}`)}"><span class="pk-icsq is-36">${glyph(x.ic)}</span><span class="pk-minw0"><span class="at-other-t">${esc(t(`dashboard/tools:items.${x.slug}.title`))}</span><span class="at-other-d">${esc(t(`dashboard/tools:items.${x.slug}.desc`))}</span></span></a>`).join('');
  return `<section class="ap-card at-others" aria-labelledby="at-o-h"><h2 id="at-o-h" class="pk-h2">${esc(t('dashboard/tools:other_tools'))}</h2><div class="at-others-g">${items}</div></section>`;
}

// Render a public T4 tool module through a capturing ctx and keep only its tool section.
async function publicTool(ctx, x, lang) {
  const mod = await import(pathToFileURL(join(ROOT, `src/pages/tools/${x.mod}.mjs`)).href);
  const cap = { ...ctx, langs: [lang], renderPage: (o) => `<!doctype html><html><head><title>x</title></head><body><!--cap-->${o.body}</body></html>` };
  const pages = await mod.default(cap);
  const page = pages.find((p) => p.html && p.html.includes('<!--cap-->'));
  if (!page) return '';
  const m = page.html.match(/<section class="bct-tool tl-tool"[\s\S]*?<\/section>(?=\s*<div class="bct-below">)/);
  return m ? m[0] : '';
}

function toolBody(lang, x, inner, lead) {
  const t = T(lang);
  const title = t(`dashboard/tools:items.${x.slug}.title`);
  return `<div class="ap-page at" data-at="tool" data-tool="${x.slug}">
<nav class="pk-crumbs" aria-label="Breadcrumb"><a href="${link(lang, '/tools')}">${esc(t('dashboard/tools:breadcrumb'))}</a>${icon('chevronRight')}<span aria-current="page">${esc(title)}</span></nav>
${pageHead({ title, sub: lead, right: `<a class="ap-btn-ghost is-sm" href="${x.pub[lang]}" target="_blank" rel="noopener">${esc(OPEN_FULL[lang])}${icon('external')}</a>` })}
<div class="at-tool tl-main">${inner}</div>
${otherTools(lang, t, x.slug)}
</div>`;
}

export default async (ctx) => {
  const out = [];
  out.push(...both((lang) => appPage(ctx, { wrap: false, lang, path: '/tools', title: T(lang)('dashboard/tools:title'), body: indexBody(lang), css: [KIT_CSS], modules: [KIT_JS], i18n: NS })));
  for (const x of TOOLS) {
    for (const lang of ['en', 'vi']) {
      let inner = '';
      try { inner = await publicTool(ctx, x, lang); } catch (e) { console.warn(`! app tools: ${x.slug} ${lang}: ${e.message}`); }
      const t = T(lang);
      if (!inner) inner = `<div class="ap-card at-fallback"><p>${esc(t(`dashboard/tools:items.${x.slug}.desc`))}</p><a class="ap-btn" href="${x.pub[lang]}">${esc(t('dashboard/tools:open_tool'))}${icon('arrowRight')}</a></div>`;
      const lead = t(`dashboard/tools/${x.slug}:description`) !== `dashboard/tools/${x.slug}:description` ? t(`dashboard/tools/${x.slug}:description`) : t(`dashboard/tools:items.${x.slug}.desc`);
      out.push(appPage(ctx, { wrap: false, lang, path: `/tools/${x.slug}`, title: t(`dashboard/tools:items.${x.slug}.title`), body: toolBody(lang, x, inner, lead), css: [KIT_CSS, '/assets/css/pages/tools.css', ...(x.css || [])], modules: [KIT_JS], i18n: NS, head: x.js.map((s) => `<script src="${s}" defer></script>`).join('\n') + '\n<script src="/assets/js/pages/tools-common.js" defer></script>', bodyClass: 'page-tools at-page' }));
    }
  }
  // Rebate comparison: routed (not listed). Links to the public comparison table.
  out.push(...both((lang) => {
    const t = T(lang);
    const inner = `<div class="ap-card at-launch"><span class="at-launch-ic">${muse(COMPARE.muse, 96, '')}</span><div class="pk-minw0"><p class="at-launch-d">${esc(t('dashboard/tools:items.rebate-comparison.desc'))}</p><a class="ap-btn" href="${COMPARE.pub[lang]}">${esc(t('dashboard/tools:open_tool'))}${icon('arrowRight')}</a></div></div>`;
    return appPage(ctx, { wrap: false, lang, path: '/tools/rebate-comparison', title: t('dashboard/tools:items.rebate-comparison.title'), body: toolBody(lang, COMPARE, inner, t('dashboard/tools:items.rebate-comparison.desc')), css: [KIT_CSS], modules: [KIT_JS], i18n: NS });
  }));
  return out;
};
