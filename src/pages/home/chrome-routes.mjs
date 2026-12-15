// T1 / site chrome routes that backcom.io serves but the sitemaps do not list (docs/INTEGRATION-TODO.md, ledger HS-058):
//   /vi/canh-bao-rui-ro, /en/risk-warning     short risk warning linked from the risk bar (noindex, follow on the source)
//   /{vi,en}/go/{telegram,zalo,whatsapp}      chat redirects; the source answers 302, a static host cannot, so each is a
//                                             tiny noindex page with meta refresh + location.replace + a visible link.
// The future server should answer /go/* with a real 302 (src/api/home-static.md).
import { data, esc, seoPage, BRAND, brandHtml } from './_shared.mjs';
import { GO_TARGETS, RISK_WARNING } from '../../layout/chrome.mjs';
import { PARTNER_GO } from '../../config/brand.mjs';
import { NEW_LANG_CODES, hasStatic, langUrl, guardLang } from '../../lib/lang-pages.mjs';
import { homeT } from './_i18n.mjs';

// risk-warning page URL per language: vi / en as always, the others (same path as English) once their riskwarn.json exists
const RW = { ...RISK_WARNING };
for (const c of NEW_LANG_CODES) if (hasStatic(c, 'riskwarn')) RW[c] = langUrl(c, RISK_WARNING.en);

const GO_NAME = { telegram: 'Telegram', zalo: 'Zalo', whatsapp: 'WhatsApp' };
// wording of the redirect pages: ui-home.json "go.*"

export default async function (ctx) {
  const out = [];
  // /go/* pages are text-free redirects, so every language gets its own (English wording where a language has none)
  for (const lang of ctx.allLangs || ['vi', 'en']) {
    // ---- risk warning page
    const d = RW[lang] ? data(ctx, lang, 'riskwarn') : null;
    if (d) await guardLang(lang, 'riskwarn', async () => {
      const url = RW[lang];
      const m = { title: d.title, description: d.description };
      const page = ctx.renderPage({
        lang, url, title: d.title, description: d.description,
        body: `<main id="main" class="st-main"><div class="bc-simple bc-simple--riskwarn st-simple sv3-simple"><div aria-hidden="true" class="bc-page-band st-band"><div class="bc-hero-band"></div><div class="bc-hero-dots"></div></div><h1 class="bc-simple-title">${esc(d.h1)}</h1><div class="bc-simple-body">${d.html}</div></div></main>`,
        css: ['/assets/css/pages/home.css', '/assets/css/pages/static-upgrade.css', '/assets/css/pages/static-v3.css'], js: ['/assets/js/pages/home.js'], bodyClass: 'page-riskwarn', chrome: 'full',
        alternates: RW,
      });
      out.push({ url, html: await seoPage(ctx, page, { key: 'riskwarn', lang, url, m, alternates: RW }) });
    });
    // ---- /go/* redirect pages
    for (const [k, target] of Object.entries(GO_TARGETS)) {
      const url = `/${lang}/go/${k}`; const n = GO_NAME[k]; const tx = homeT(lang); const [h, p] = [tx('go.chat.h', { n, brand: BRAND.name }), tx('go.chat.p', { n })]; const title = `${tx('go.chat.title', { n })} | ${BRAND.name}`;
      const page = ctx.renderPage({
        lang, url, title, description: `${h} ${p}`, chrome: 'none', bodyClass: 'page-go',
        head: `<meta http-equiv="refresh" content="0; url=${esc(target)}">\n<script>location.replace(${JSON.stringify(target)})</script>`,
        body: `<main id="main" class="st-main" style="min-height:60vh;display:grid;place-items:center;text-align:center;padding:24px"><div><h1 style="font-size:1.25rem;margin:0 0 12px">${esc(h)}</h1><p><a href="${esc(target)}" rel="noopener" data-go-target>${esc(p)}</a></p></div></main>`,
      });
      const seo = await import('../../lib/seo.mjs');
      out.push({ url, html: brandHtml(seo.applySeo(page, { lang, url, title, description: `${h} ${p}`, alternates: { vi: `/vi/go/${k}`, en: `/en/go/${k}` }, robots: 'noindex, nofollow', markdownTwin: false, replaceJsonLd: true })) });
    }
    // ---- /go/<broker> signup redirects (docs/DECISIONS.md "NO backcom.io anywhere", 2026-12-02): broker signup links used
    // backcom.io's redirector; they now point here and open the target in src/config/brand.mjs PARTNER_GO
    for (const [k, { name: n, href: target }] of Object.entries(PARTNER_GO)) {
      const url = `/${lang}/go/${k}`;
      const tx = homeT(lang); const [h, p] = [tx('go.broker.h', { n }), tx('go.broker.p', { n })];
      const title = `${tx('go.broker.title', { n })} | ${BRAND.name}`;
      const page = ctx.renderPage({
        lang, url, title, description: `${h} ${p}`, chrome: 'none', bodyClass: 'page-go',
        head: `<meta http-equiv="refresh" content="0; url=${esc(target)}">
<script>location.replace(${JSON.stringify(target)})</script>`,
        body: `<main id="main" class="st-main" style="min-height:60vh;display:grid;place-items:center;text-align:center;padding:24px"><div><h1 style="font-size:1.25rem;margin:0 0 12px">${esc(h)}</h1><p><a href="${esc(target)}" rel="noopener sponsored nofollow" data-go-target>${esc(p)}</a></p></div></main>`,
      });
      const seo = await import('../../lib/seo.mjs');
      out.push({ url, html: brandHtml(seo.applySeo(page, { lang, url, title, description: `${h} ${p}`, alternates: { vi: `/vi/go/${k}`, en: `/en/go/${k}` }, robots: 'noindex, nofollow', markdownTwin: false, replaceJsonLd: true })) });
    }
  }
  return out;
}
