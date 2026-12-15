// BackComTrader /app — Trading tools (source /dashboard/tools/**). Ledger APP-26…APP-32, APP-115.
// The in-app tool pages reuse the public tool modules built by T4 (src/pages/tools/*.mjs) without forking their logic:
// each public module is rendered through a capturing ctx and only its tool section (.bct-tool) is embedded here, with
// the public tool CSS/JS. Rebate comparison links to the public comparison page; the chart app is linked as an extra.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isSupported, VENUES } from '../../config/brokers.mjs';
import { pathToFileURL } from 'node:url';
import { appPage, both, forLangs, VERSION } from './_shell.mjs';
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

// ---------------------------------------------------------------- rebate comparison table (APP-28)
// Rows: the public comparison page snapshot (src/data/brokers.json, page /<lang>/so-sanh-hoan-phi-cac-san: type, max
// rebate, payout, platforms) + each broker's licences (same order of sources as the public page's licOf). Sorted by
// max rebate, high -> low; tools.js [data-at-sort] re-sorts on a header click.
const LIC = { en: { col: 'Licences', n: (n) => `${n} licence${n === 1 ? '' : 's'}` }, vi: { col: 'Giấy phép', n: (n) => `${n} giấy phép` } };
function compareRows(lang) {
  const data = JSON.parse(readFileSync(join(ROOT, 'src/data/brokers.json'), 'utf8'));
  const page = data.pages[`/${lang}/so-sanh-hoan-phi-cac-san`];
  const P = page && (page.islands.SortTable || []).find((x) => x.rows);
  if (!P) return [];
  const trs = Object.fromEntries([...page.body.matchAll(/<tr\b[^>]*data-name="([^"]+)"[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [((m[2].match(/href="\/\w+\/broker\/([\w-]+)"/) || [])[1] || ''), m[2]]));
  const cells = (tr) => [...(tr || '').matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  return P.rows.map((r) => {
    const slug = String(r.id || '').split('/').pop();
    if (!isSupported(slug)) return null;
    const b = data.brokers[slug] || {}; const i = (b.i18n || {})[lang] || (b.i18n || {}).en || {};
    const hub = ((b.hub || {})[lang] || (b.hub || {}).en || {});
    const lic = hub.lic && hub.lic.length ? hub.lic.slice() : (i.licenses || []).map((l) => l.code);
    const c = cells(trs[slug]);
    return { slug, name: (VENUES[slug] || {}).name || r.name, logo: i.logo || '', type: r.type || c[1] || '', max: Number(r.maxnum) || 0, freq: r.freq || c[4] || '', platforms: c[5] || '', lic };
  }).filter(Boolean).sort((a, b) => b.max - a.max || a.name.localeCompare(b.name));
}
function compareTable(lang) {
  const t = T(lang); const k = (x, v) => t(`dashboard/tools/rebate-comparison:${x}`, v);
  const rows = compareRows(lang); if (!rows.length) return '';
  const L = LIC[lang] || LIC.en;
  const money = (n) => `$${Number.isInteger(n) ? n : n.toFixed(1)}`;
  const th = (key, label, cls = '') => `<th scope="col" class="${cls}"${key === 'max' ? ' aria-sort="descending"' : key ? ' aria-sort="none"' : ''}>${key ? `<button type="button" data-k="${key}" title="${esc(k('sortBy', { column: label }))}"><span>${esc(label)}</span><svg class="at-sort-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 9 4-4 4 4M8 15l4 4 4-4"/></svg></button>` : esc(label)}</th>`;
  const body = rows.map((r) => `<tr data-name="${esc(r.name.toLowerCase())}" data-type="${esc(r.type.toLowerCase())}" data-lic="${r.lic.length}" data-max="${r.max}">
<th scope="row"><span class="at-cmp-b"><span class="at-cmp-logo">${r.logo ? `<img src="${esc(r.logo)}" alt="" width="36" height="36" loading="lazy" decoding="async">` : ''}</span><a class="at-cmp-name" href="/${lang}/broker/${r.slug}" target="_blank" rel="noopener">${esc(r.name)}</a></span></th>
<td class="at-cmp-ty">${esc(r.type)}</td>
<td class="at-cmp-lic"><span class="at-cmp-n">${r.lic.length}</span><span class="at-cmp-ln" title="${esc(L.n(r.lic.length) + ': ' + r.lic.join(', '))}">${esc(r.lic.join(' · '))}</span></td>
<td class="is-r at-cmp-max">${esc(money(r.max))} / lot</td>
<td class="at-cmp-opt">${esc(r.freq)}</td>
<td class="at-cmp-opt">${esc(r.platforms)}</td>
<td class="is-r at-cmp-v"><a class="ap-btn-ghost is-sm" href="/${lang}/broker/${r.slug}" target="_blank" rel="noopener" aria-label="${esc(k('viewAria', { broker: r.name }))}"><span class="at-cmp-vt">${esc(k('view'))}</span>${icon('external')}</a></td>
</tr>`).join('');
  return `<div class="ap-card at-cmp" data-at-sort>
<div class="at-cmp-w"><table class="at-cmp-t"><caption class="sr-only">${esc(k('caption', { n: rows.length }))}</caption>
<thead><tr>${th('name', k('broker'))}${th('type', k('type'), 'at-cmp-ty')}${th('lic', L.col)}${th('max', k('maxRebate'), 'is-r')}${th('', k('payout'), 'at-cmp-opt')}${th('', k('platforms'), 'at-cmp-opt')}<th scope="col" class="at-cmp-v"><span class="sr-only">${esc(k('view'))}</span></th></tr></thead>
<tbody>${body}</tbody></table></div>
</div>
<div class="ap-card at-cmp-note">${icon('alert')}<p>${k('note')}</p></div>`;
}

// The public tool scripts (classic, deferred), with a cache key so a deploy never pairs new markup with a stale script
// (the app service worker serves /assets/* stale-while-revalidate). The in-app router re-runs /assets/js/pages/*
// scripts on every visit (assets/js/app/router.js), so a tool initialises on a direct load and after a sidebar swap.
const toolScripts = (x) => [...x.js, '/assets/js/pages/tools-common.js'].map((s) => `<script src="${s}?v=${VERSION}" defer></script>`).join('\n');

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
    await forLangs(async (lang) => {
      let inner = '';
      try { inner = await publicTool(ctx, x, lang); } catch (e) { console.warn(`! app tools: ${x.slug} ${lang}: ${e.message}`); }
      const t = T(lang);
      if (!inner) inner = `<div class="ap-card at-fallback"><p>${esc(t(`dashboard/tools:items.${x.slug}.desc`))}</p><a class="ap-btn" href="${x.pub[lang]}">${esc(t('dashboard/tools:open_tool'))}${icon('arrowRight')}</a></div>`;
      const lead = t(`dashboard/tools/${x.slug}:description`) !== `dashboard/tools/${x.slug}:description` ? t(`dashboard/tools/${x.slug}:description`) : t(`dashboard/tools:items.${x.slug}.desc`);
      out.push(appPage(ctx, { wrap: false, lang, path: `/tools/${x.slug}`, title: t(`dashboard/tools:items.${x.slug}.title`), body: toolBody(lang, x, inner, lead), css: [KIT_CSS, '/assets/css/pages/tools.css', ...(x.css || [])], modules: [KIT_JS], i18n: NS, head: toolScripts(x), bodyClass: 'page-tools at-page' }));
    });
  }
  // Rebate comparison: routed (not listed). The source app showed a sortable table here (APP-28); it is rebuilt from
  // the public comparison data, supported brokers only, licences instead of self-scored ratings (docs/DECISIONS.md).
  out.push(...both((lang) => {
    const t = T(lang);
    let inner = '';
    try { inner = compareTable(lang); } catch (e) { console.warn(`! app tools: rebate-comparison ${lang}: ${e.message}`); }
    if (!inner) inner = `<div class="ap-card at-launch"><span class="at-launch-ic">${muse(COMPARE.muse, 96, '')}</span><div class="pk-minw0"><p class="at-launch-d">${esc(t('dashboard/tools:items.rebate-comparison.desc'))}</p><a class="ap-btn" href="${COMPARE.pub[lang]}">${esc(t('dashboard/tools:open_tool'))}${icon('arrowRight')}</a></div></div>`;
    return appPage(ctx, { wrap: false, lang, path: '/tools/rebate-comparison', title: t('dashboard/tools:items.rebate-comparison.title'), body: toolBody(lang, COMPARE, inner, t('dashboard/tools/rebate-comparison:description')), css: [KIT_CSS], modules: [KIT_JS], i18n: NS });
  }));
  return out;
};
