// /{lang}/okx-bot — OKX Bot landing hero (source: WordPress page rendered by the Next shell). Copy: src/data/promos/okx-bot.json
// Source defect fixed on purpose: the source CTA is href="#" (dead link, REA PROMO-30). backcom.io has no separate OKX bot
// destination, so the CTA uses the OKX referral link backcom.io itself uses (home exchange cards: okx.com/join/VIPBACKCOM).
import { loadData, esc, attr, heroBand, extAttrs, pageCss, pageJs, finish, promoLangs, altsFor, branch, metaOf, tryLang } from './_shared.mjs';
import { isHiddenPath } from '../../config/brokers.mjs';

const data = loadData('okx-bot.json');

// Not built while OKX is hidden (docs/DECISIONS.md "Supported brokers" 2026-12-02; switch: src/config/brokers.mjs).
export default async (ctx) => { const langs = promoLangs(ctx); return langs.filter((lang) => !isHiddenPath(`/${lang}/okx-bot`)).map((lang) => tryLang(lang, 'okx-bot', () => {
  const t = branch(lang, data, 'okx-bot');
  const url = `/${lang}/okx-bot`;
  const m = metaOf(lang, url);
  const body = `<main id="main" tabindex="-1" class="pr pr-okx"><div class="pr-rel">${heroBand()}
<section class="okx">
  <div class="pr-band__glow okx__band" aria-hidden="true"></div><div class="pr-band__dots okx__band" aria-hidden="true"></div>
  <div class="okx__in">
    <div>
      <h1><span class="okx__pre">${esc(t.pre)}</span><span class="okx__name">${esc(t.name)}</span></h1>
      <p class="okx__lead">${esc(t.lead)}</p>
      <div class="okx__cta" data-md-skip><a class="pr-btn pr-btn--cta okx__btn" href="${attr(t.cta.href)}"${extAttrs(t.cta.href)} data-track="cta_click" data-track-id="okx_bot_join">${esc(t.cta.text)}</a></div>
    </div>
    <div class="okx__media"><div class="okx__glow" aria-hidden="true"></div><img src="/assets/img/promos/okx/okx-bot-style-2.webp" alt="${attr(t.alt)}" width="800" height="800" fetchpriority="high" decoding="async"></div>
  </div>
</section></div></main>`;
  const page = { lang, url, title: m.title, description: m.description, body, css: pageCss, js: pageJs, bodyClass: 'page-promos page-okx-bot',
    alternates: altsFor(langs, '/okx-bot') };
  return finish(ctx, page, { meta: m, pageType: 'WebPage', breadcrumbs: [{ name: 'OKX Bot', url }] });
})).filter(Boolean); };
