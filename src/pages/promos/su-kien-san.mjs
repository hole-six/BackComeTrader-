// /vi/su-kien-san — "Tổng Hợp Sự Kiện" (event posts roundup). Data: src/data/promos/su-kien-san.json. VI only on source.
import { loadData, esc, attr, pageCss, pageJs, finish } from './_shared.mjs';
import { itemList } from '../../lib/seo.mjs';
import { isSupported, venueOf, kindSupported } from '../../config/brokers.mjs';

// Supported brokers (docs/DECISIONS.md "Supported brokers" 2026-12-02; switch: src/config/brokers.mjs): an event that names a
// hidden broker / exchange (or any crypto exchange while none is supported, e.g. LBank) is not listed.
const VENUE_RE = /\b(Exness|XM|Vantage|HFM|HF Markets|EC ?Markets|IC Markets|VT ?Markets|Ultima|Tickmill|TMGM|OKX|Bybit|BingX|Binance|Bitget|MEXC|Gate\.io|KuCoin|Bitunix)\b/gi;
const OTHER_EXCHANGES = /\b(LBank|HTX|Huobi|Coinbase|Kraken|BitMart|Phemex|WEEX|CoinEx)\b/i;
const offered = (it) => {
  const text = `${it.title} ${it.href}`.replace(/-/g, ' ');
  if (OTHER_EXCHANGES.test(text) && !kindSupported('crypto')) return false;
  return (text.match(VENUE_RE) || []).every((n) => !venueOf(n) || isSupported(n));
};

const data = loadData('su-kien-san.json');
const meta = loadData('meta.json');
const cal = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="ev-date__ic"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
const arrow = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>';

export default async (ctx) => Object.keys(data).map((lang) => {
  const t = { ...data[lang], items: data[lang].items.filter(offered) };
  const url = `/${lang}/su-kien-san`;
  const m = meta[url] || {};
  // Layout v3: centred hero over a Muse scene, then event tickets (cover, copy, perforated date stub); a single event spreads
  // into a wide horizontal ticket. Hooks kept: .ev-card (one link per event) with its h4 and .ev-date.
  const body = `<main id="main" tabindex="-1" class="pr pr-events pr3"><div class="pr-rel">
<section class="pr3-hero pr3-hero--sm"><div class="pr3-hero__fx" aria-hidden="true"><img class="pr-3d pr3-hero__a" src="/assets/img/icons3d/bc-ic-event-256.webp" width="200" height="200" alt="" decoding="async"><img class="pr-3d pr3-hero__b" src="/assets/img/icons3d/bc-ic-lucky-draw-256.webp" width="160" height="160" alt="" decoding="async"></div>
<div class="ev pr3-hero__in"><p class="v3-kicker"><span class="v3-kicker__n">${String(t.items.length).padStart(2, '0')} /</span>${lang === 'vi' ? 'Sự kiện của sàn' : 'Broker events'}</p><h1 class="pr-t-h1 ev__h1 pr3-h1">${esc(t.h1)}</h1></div></section>
<div class="ev">
  <ul class="ev__grid ev3-grid" role="list">${t.items.map((it) => `<li><a class="ev-card ev3" href="${attr(it.href)}">
    <span class="ev-card__media ev3__media"><img src="${attr(it.img)}" alt="${attr(it.alt)}" width="768" height="432" loading="lazy" decoding="async"></span>
    <span class="ev-card__body ev3__body"><h4>${esc(it.title)}</h4><p>${esc(it.excerpt)}</p></span>
    <span class="ev-card__foot ev3__stub">${it.date ? `<span class="ev-date ev3__date">${cal}<span>${esc(it.date)}</span></span>` : '<span></span>'}<span class="ev-card__go ev3__go">${arrow}</span></span>
  </a></li>`).join('')}</ul>
</div></div></main>`;
  const page = { lang, url, title: m.title, description: m.description, body, css: pageCss, js: pageJs, bodyClass: 'page-promos page-su-kien-san', alternates: { [lang]: url } };
  return finish(ctx, page, {
    meta: m, pageType: 'CollectionPage', breadcrumbs: [{ name: t.h1, url }],
    schema: [itemList(t.items.map((it) => ({ name: it.title, url: it.href, image: it.img })), { url, name: t.h1 })],
  });
});
