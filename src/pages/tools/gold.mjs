// Gold price hub: /vi/gia-vang + /en/gold-price (public, indexable, hreflang twins).
// The build bakes no prices: it renders the shell (hero, brand tables, charts, converter, news, daily summary, Telegram
// CTA, FAQ) with "—" placeholders, and assets/js/pages/gold.js fills it from the server job's static files:
//   /data/gold/latest.json            hero (SJC bar, 9999 ring, world XAU/USD + VND/lượng, USD/VND, spread), brand tables, summary
//   /data/gold/history/index.json     chart series list;  /data/gold/history/<id>.json  daily buy/sell OHLC (world: USD/oz)
//   /api/market/stream?syms=FX:XAUUSD live world tick (SSE);  /api/public/gold-config  {telegram_url}
//   /data/news/feed.json              gold headlines (title + source + time + link only)
// Written by server/integrations/hub-gold.mjs. Math and formatting: assets/js/pages/gold-core.js (shared with Node).
import { esc, crumbs, jsonScript, ROUTES, alts, museImg, kick, faqHtml, tt, tl, jsx, toolLangs } from './_shared.mjs';
import { applySeo, faqPage, ENTITY, ORIGIN } from '../../lib/seo.mjs';
import { htmlLang } from '../../lib/lang-pages.mjs';

const TG_DEFAULT = 'https://t.me/backcomtrader_vn';
const LW_SRC = '/assets/vendor/lightweight-charts/lightweight-charts.standalone.production.js';
const SOURCES = [
  { name: 'SJC', url: 'https://sjc.com.vn', what: 'sjc' },
  { name: 'DOJI', url: 'https://doji.vn', what: 'doji' },
  { name: 'PNJ', url: 'https://www.pnj.com.vn' },
  { name: 'Bảo Tín Minh Châu', url: 'https://btmc.vn' },
  { name: 'Phú Quý', url: 'https://phuquygroup.vn' },
  { name: 'Bảo Tín Mạnh Hải', url: 'https://baotinmanhhai.vn' },
  { name: 'Mi Hồng', url: 'https://www.mihong.vn' },
  { name: 'Ngọc Thẩm', url: 'https://ngoctham.com' },
  { name: 'Vietcombank', url: 'https://www.vietcombank.com.vn', what: 'vietcombank' },
  { name: 'Swissquote', url: 'https://www.swissquote.com', what: 'swissquote' },
];

// Page text: src/data/<code>/ui-tools.json "gold.*" (English <- language), read with tt(lang, 'gold'); the product ids of the chart's
// default series and the range tokens are data and stay here.
const CHART_DEFAULT_IDS = ['pnj-sjc-hcm', 'pnj-ring-hcm'];
const CHART_RANGES = ['7D', '1M', '3M', '1Y', 'ALL'];
function goldText(lang) {
  const t = tt(lang, 'gold'), c = t.chart;
  t.chart = { tabs: c.tabs, series: c.series, ranges: CHART_RANGES, rangeLabels: c.rangeLabels, aria: c.aria, defaults: CHART_DEFAULT_IDS.map((id, i) => [id, c.defaultLabels[i]]), loading: c.loading };
  return t;
}

const DASH = '—';
const ARROW = '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const TG_ICON = '<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M21.4 4.3 2.9 11.4c-1.3.5-1.3 1.2-.2 1.5l4.7 1.5 1.8 5.6c.2.6.1.9.8.9.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.7c.3-1.3-.5-1.9-1.5-1.4ZM8.9 14l8.5-5.4c.4-.3.8-.1.5.2l-7.3 6.6-.3 3.1-1.4-4.5Z"/></svg>';
const LIVE = (lang) => `<span class="gd-live" data-gd-live hidden><span class="gd-live__dot" aria-hidden="true"></span>${tl(lang)('gold.live')}</span>`;

function heroCard(kind, h, lang) {
  const title = h[kind];
  if (kind === 'world') {
    return `<article class="gd-card gd-card--world" data-gd-card="world"><header class="gd-card__h"><span class="gd-card__t">${esc(title)}</span>${LIVE(lang)}</header>
<p class="gd-card__sub">${esc(h.worldSub)}</p>
<p class="gd-world"><span class="gd-world__p num" data-gd="world-usd">${DASH}</span><span class="gd-chg num" data-gd="world-chg">${DASH}</span></p>
<p class="gd-card__conv"><span>${esc(h.conv)}</span><b class="num" data-gd="world-vnd">${DASH}</b><span class="gd-card__u">${esc(h.perLuong)}</span></p>
<p class="gd-card__src" data-gd="world-src"></p></article>`;
  }
  return `<article class="gd-card gd-card--${kind}" data-gd-card="${kind}"><header class="gd-card__h"><span class="gd-card__t">${esc(title)}</span><span class="gd-card__unit">${esc(h.unitL)}</span></header>
<dl class="gd-bs"><div class="gd-bs__row"><dt>${esc(h.buy)}</dt><dd><span class="gd-bs__p num" data-gd="${kind}-buy">${DASH}</span><span class="gd-chg num" data-gd="${kind}-chgBuy"></span></dd></div>
<div class="gd-bs__row gd-bs__row--sell"><dt>${esc(h.sell)}</dt><dd><span class="gd-bs__p num" data-gd="${kind}-sell">${DASH}</span><span class="gd-chg num" data-gd="${kind}-chgSell"></span></dd></div></dl>
<p class="gd-card__src" data-gd="${kind}-src"></p></article>`;
}

function body(lang, t) {
  const h = t.hero, s = t.secs, url = ROUTES.gold[lang];
  const opt = (v, l, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(l)}</option>`;
  const convUnits = Object.entries(t.conv.units);
  const sources = SOURCES.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener nofollow">${esc(x.name)}</a>${x.what ? ` <span>(${esc(tl(lang)('gold.what.' + x.what))})</span>` : ''}</li>`).join('');
  return `<main id="main" class="tl-main tl3 gd" data-gd-root>
<header class="tl3-band gd-band"><div aria-hidden="true" class="tl3-band__fx"><span class="tl3-band__ring"></span><span class="tl3-band__grid"></span></div>
<div class="v3-wrap tl3-band__in">${crumbs(t.crumbs, t.crumbAria)}
<div class="tl3-medal" aria-hidden="true">${museImg('coins', 96, 'tl3-medal__img', true)}</div>
<p class="v3-kicker tl3-band__k"><span class="v3-kicker__n">${esc(t.kicker)} /</span>${esc(t.kickerT)}</p>
<h1 class="tl3-h1">${esc(t.h1)}</h1><p class="tl3-lead">${esc(t.lead)}</p>
<p class="gd-status" data-gd="status" role="status"><span class="gd-status__dot" aria-hidden="true"></span><span data-gd="status-t">${esc(t.loadingStatus)}</span></p>
</div></header>
<div class="v3-wrap--wide tl3-stage gd-stage">
<section class="gd-hero v3-panel" aria-label="${esc(h.aria)}" data-md-skip>
<p class="gd-banner" data-gd="banner" hidden></p>
<div class="gd-hero__grid">${heroCard('sjc', h, lang)}${heroCard('ring', h, lang)}${heroCard('world', h, lang)}</div>
<ul class="gd-hero__foot">
<li class="gd-stat"><span class="gd-stat__k">${esc(h.spreadSjc)}</span><span class="gd-stat__v"><b class="num" data-gd="spread-sjc">${DASH}</b><span class="gd-pill num" data-gd="spread-sjcPct"></span></span></li>
<li class="gd-stat"><span class="gd-stat__k">${esc(h.spreadRing)}</span><span class="gd-stat__v"><b class="num" data-gd="spread-ring">${DASH}</b><span class="gd-pill num" data-gd="spread-ringPct"></span></span></li>
<li class="gd-stat"><span class="gd-stat__k">${esc(h.fx)}</span><span class="gd-stat__v"><b class="num" data-gd="fx">${DASH}</b></span></li>
</ul></section>
<p class="gd-disclaimer"><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5h.01"/></svg><span>${esc(t.disclaimer)}</span></p>
</div>

<section class="v3-sec gd-sec" id="bang-gia" aria-labelledby="gd-table-h"><div class="v3-wrap--wide">
<div class="v3-head">${kick(1, s.table.k)}<div class="v3-head__row"><h2 id="gd-table-h" class="v3-h2">${esc(s.table.h2)}</h2><p class="v3-lead">${esc(s.table.p)}</p></div></div>
<div class="gd-tools" data-md-skip>
<div class="gd-field gd-field--brands"><span class="gd-field__l" id="gd-brand-l">${esc(t.filters.brand)}</span><div class="gd-chips" role="group" aria-labelledby="gd-brand-l" data-gd="brands"><button type="button" class="gd-chip" aria-pressed="true" data-brand="">${esc(t.filters.all)}</button></div></div>
<label class="gd-field"><span class="gd-field__l">${esc(t.filters.region)}</span><select class="gd-select" data-gd="region">${opt('', t.filters.allRegions, true)}</select></label>
<div class="gd-field"><span class="gd-field__l" id="gd-unit-l">${esc(t.filters.unit)}</span><div class="gd-seg" role="group" aria-labelledby="gd-unit-l" data-gd="unit"><button type="button" aria-pressed="true" data-unit="luong">${esc(t.filters.luong)}</button><button type="button" aria-pressed="false" data-unit="chi">${esc(t.filters.chi)}</button></div></div>
</div>
<div class="gd-tables" data-gd="tables" data-md-skip><p class="gd-empty">${esc(t.tableLoading)}</p></div>
<p class="gd-errs" data-gd="errs" hidden></p>
</div></section>

<section class="v3-sec v3-band gd-sec" id="bieu-do" aria-labelledby="gd-chart-h"><div class="v3-wrap--wide">
<div class="v3-head">${kick(2, s.chart.k)}<div class="v3-head__row"><h2 id="gd-chart-h" class="v3-h2">${esc(s.chart.h2)}</h2><p class="v3-lead">${esc(s.chart.p)}</p></div></div>
<div class="gd-chart v3-panel" data-gd="chart" data-lw-src="${LW_SRC}" data-md-skip>
<div class="gd-chart__bar"><div class="gd-tabs" role="tablist" aria-label="${esc(s.chart.h2)}">${t.chart.tabs.map((x, i) => `<button type="button" role="tab" class="gd-tab" aria-selected="${i === 0}" data-tab="${['dom', 'world', 'cmp'][i]}">${esc(x)}</button>`).join('')}</div>
<label class="gd-field gd-field--inline" data-gd="series-wrap"><span class="gd-field__l">${esc(t.chart.series)}</span><select class="gd-select" data-gd="series">${t.chart.defaults.map(([v, l], i) => opt(v, l, i === 0)).join('')}</select></label>
<div class="gd-seg gd-seg--range" role="group" aria-label="${esc(t.chart.aria)}" data-gd="range">${t.chart.ranges.map((r, i) => `<button type="button" aria-pressed="${r === '3M'}" data-range="${r}">${esc(t.chart.rangeLabels[i])}</button>`).join('')}</div></div>
<div class="gd-chart__legend" data-gd="legend"></div>
<div class="gd-chart__box"><div class="gd-chart__cv" data-gd="cv"></div><p class="gd-chart__msg" data-gd="chart-msg">${esc(t.chart.loading)}</p></div>
</div></div></section>

<section class="v3-sec gd-sec" id="quy-doi" aria-labelledby="gd-conv-h"><div class="v3-wrap--wide">
<div class="v3-head">${kick(3, s.conv.k)}<div class="v3-head__row"><h2 id="gd-conv-h" class="v3-h2">${esc(s.conv.h2)}</h2><p class="v3-lead">${esc(s.conv.p)}</p></div></div>
<div class="gd-conv v3-panel v3-panel--gold" data-gd="conv" data-md-skip>
<div class="gd-conv__in">
<label class="gd-field"><span class="gd-field__l">${esc(t.conv.amount)}</span><input class="gd-input num" type="text" inputmode="decimal" autocomplete="off" value="1" data-gd="amount"></label>
<label class="gd-field"><span class="gd-field__l">${esc(t.conv.from)}</span><select class="gd-select" data-gd="from">${convUnits.map(([v, l], i) => opt(v, l, i === 0)).join('')}</select></label>
<label class="gd-field"><span class="gd-field__l">${esc(t.conv.basis)}</span><select class="gd-select" data-gd="basis">${Object.entries(t.conv.bases).map(([v, l], i) => opt(v, l, i === 0)).join('')}</select></label>
<p class="gd-conv__price"><span>${esc(t.conv.price)}</span><b class="num" data-gd="basis-price">${DASH}</b></p>
</div>
<ul class="gd-conv__out" aria-live="polite">${convUnits.map(([v, l]) => `<li class="gd-out" data-out="${v}"><span class="gd-out__k">${esc(l)}</span><b class="gd-out__v num" data-gd="out-${v}">${DASH}</b></li>`).join('')}</ul>
<p class="gd-conv__note">${esc(t.conv.note)}</p>
</div></div></section>

<section class="v3-sec v3-band gd-sec" id="tin-vang" aria-labelledby="gd-news-h"><div class="v3-wrap--wide">
<div class="v3-head">${kick(4, s.news.k)}<div class="v3-head__row"><h2 id="gd-news-h" class="v3-h2">${esc(s.news.h2)}</h2><p class="v3-lead">${esc(s.news.p)}</p></div></div>
<div class="gd-news" data-md-skip>
<article class="gd-sum v3-panel v3-panel--gold" data-gd="summary" hidden><header class="gd-sum__h"><h3 class="v3-h3">${esc(t.summary)}</h3><time class="gd-sum__t num" data-gd="summary-t"></time></header><div class="gd-sum__body" data-gd="summary-body"></div></article>
<div class="gd-feed v3-panel"><h3 class="gd-feed__h">${esc(t.newsH)}</h3><ol class="gd-feed__list" data-gd="news"><li class="gd-empty">${esc(t.newsLoading)}</li></ol></div>
</div></div></section>

<section class="gd-tg-sec" aria-labelledby="gd-tg-h"><div class="v3-wrap--wide"><div class="gd-tg v3-panel v3-panel--gold">
<span class="gd-tg__ic" aria-hidden="true">${TG_ICON}</span>
<div class="gd-tg__tx"><p class="v3-kicker">${esc(t.tg.k)}</p><h2 id="gd-tg-h" class="gd-tg__h">${esc(t.tg.h)}</h2><p class="gd-tg__p">${esc(t.tg.p)}</p></div>
<a class="v3-btn v3-btn--gold v3-btn--lg gd-tg__btn" href="${TG_DEFAULT}" target="_blank" rel="noopener" data-gd="tg">${TG_ICON}<span>${esc(t.tg.cta)}</span>${ARROW}</a>
</div></div></section>

<section class="v3-sec gd-sec gd-faq" id="hoi-dap" aria-labelledby="cau-hoi-thuong-gap"><div class="v3-wrap">
<div class="v3-head">${kick(5, s.faq.k)}</div>
${faqHtml({ id: 'cau-hoi-thuong-gap', h2: s.faq.h2, items: t.faq.map((x) => ({ q: x.q, a: esc(x.a) })) })}
<aside class="gd-sources"><h2 class="gd-sources__h">${esc(t.sourcesH)}</h2><p>${esc(t.sourcesP)}:</p><ul>${sources}</ul><p class="gd-sources__note">${esc(t.disclaimer)} ${esc(t.sourcesNote)}</p></aside>
</div></section>
</main>${jsonScript('gold-config', {
    lang, url,
    data: '/data/gold/latest.json', hist: '/data/gold/history/', news: '/data/news/feed.json', cfg: '/api/public/gold-config',
    stream: '/api/market/stream?syms=FX:XAUUSD', tg: TG_DEFAULT,
    m: tt(lang, 'gold.m'), conv: t.conv, cols: t.cols, filters: t.filters, chart: t.chart, hero: t.hero,
    ...jsx(lang, 'js.gold'),
  })}`;
}

// strings only the script needs: "gold.m.*" (read with tt(lang, 'gold.m'))

function dataset(lang, url, t) {
  return {
    '@type': 'Dataset', '@id': `${ORIGIN}${url}#dataset`, name: t.h1, description: t.description, url: `${ORIGIN}${url}`,
    inLanguage: htmlLang(lang), isAccessibleForFree: true, creator: { '@id': ENTITY.id }, publisher: { '@id': ENTITY.id },
    keywords: tt(lang, 'gold.dataset.keywords'),
    spatialCoverage: { '@type': 'Place', name: tl(lang)('gold.dataset.place') },
    variableMeasured: tt(lang, 'gold.dataset.vars'),
    isBasedOn: SOURCES.map((x) => x.url),
    dateModified: new Date().toISOString().slice(0, 10), // the prices behind the page change every few minutes
    distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${ORIGIN}/data/gold/latest.json` }],
  };
}

export default async function (ctx) {
  const out = [];
  for (const lang of toolLangs(ctx, 'gold')) {
    const t = goldText(lang), url = ROUTES.gold[lang];
    const html = ctx.renderPage({
      lang, url, title: t.title, description: t.description, body: body(lang, t),
      css: ['/assets/css/pages/tools.css', '/assets/css/pages/gold.css'],
      js: ['/assets/js/pages/gold-core.js', '/assets/js/pages/gold.js'],
      bodyClass: 'page-tools page-gold', chrome: 'full', alternates: alts('gold'),
    });
    out.push({ url, html: applySeo(html, {
      lang, url, title: t.title, description: t.description, alternates: alts('gold'), type: 'website', pageType: 'WebPage',
      breadcrumbs: t.crumbs.slice(1).map((c) => ({ name: c.label, url: c.href || url })),
      schema: [dataset(lang, url, t), faqPage(t.faq, { url })], replaceJsonLd: true,
    }) });
  }
  return out;
}
