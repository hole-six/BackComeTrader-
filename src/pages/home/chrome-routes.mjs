// T1 / site chrome routes that backcom.io serves but the sitemaps do not list (docs/INTEGRATION-TODO.md, ledger HS-058):
//   /vi/canh-bao-rui-ro, /en/risk-warning     short risk warning linked from the risk bar (noindex, follow on the source)
//   /{vi,en}/go/{telegram,zalo,whatsapp}      chat redirects; the source answers 302, a static host cannot, so each is a
//                                             tiny noindex page with meta refresh + location.replace + a visible link.
// The future server should answer /go/* with a real 302 (src/api/home-static.md).
import { data, esc, seoPage, BRAND, brandHtml } from './_shared.mjs';
import { GO_TARGETS, RISK_WARNING } from '../../layout/chrome.mjs';
import { PARTNER_GO } from '../../config/brand.mjs';

const GO_NAME = { telegram: 'Telegram', zalo: 'Zalo', whatsapp: 'WhatsApp' };
const GO_TXT = {
  vi: (n) => [`Đang chuyển tới kênh ${n} của đội ngũ hỗ trợ ${BRAND.name}…`, `Nếu trình duyệt không tự chuyển, bấm vào đây để mở ${n}.`],
  en: (n) => [`Opening the ${BRAND.name} support team on ${n}…`, `If nothing happens, tap here to open ${n}.`],
};

export default async function (ctx) {
  const out = [];
  for (const lang of ['vi', 'en']) {
    // ---- risk warning page
    const d = data(ctx, lang, 'riskwarn');
    if (d) {
      const url = RISK_WARNING[lang];
      const m = { title: d.title, description: d.description };
      const page = ctx.renderPage({
        lang, url, title: d.title, description: d.description,
        body: `<main id="main" class="st-main"><div class="bc-simple bc-simple--riskwarn st-simple sv3-simple"><div aria-hidden="true" class="bc-page-band st-band"><div class="bc-hero-band"></div><div class="bc-hero-dots"></div></div><h1 class="bc-simple-title">${esc(d.h1)}</h1><div class="bc-simple-body">${d.html}</div></div></main>`,
        css: ['/assets/css/pages/home.css', '/assets/css/pages/static-upgrade.css', '/assets/css/pages/static-v3.css'], js: ['/assets/js/pages/home.js'], bodyClass: 'page-riskwarn', chrome: 'full',
        alternates: RISK_WARNING,
      });
      out.push({ url, html: await seoPage(ctx, page, { key: 'riskwarn', lang, url, m, alternates: RISK_WARNING }) });
    }
    // ---- /go/* redirect pages
    for (const [k, target] of Object.entries(GO_TARGETS)) {
      const url = `/${lang}/go/${k}`; const n = GO_NAME[k]; const [h, p] = GO_TXT[lang](n);
      const page = ctx.renderPage({
        lang, url, title: `${lang === 'vi' ? 'Mở' : 'Open'} ${n} | ${BRAND.name}`, description: `${h} ${p}`, chrome: 'none', bodyClass: 'page-go',
        head: `<meta http-equiv="refresh" content="0; url=${esc(target)}">\n<script>location.replace(${JSON.stringify(target)})</script>`,
        body: `<main id="main" class="st-main" style="min-height:60vh;display:grid;place-items:center;text-align:center;padding:24px"><div><h1 style="font-size:1.25rem;margin:0 0 12px">${esc(h)}</h1><p><a href="${esc(target)}" rel="noopener" data-go-target>${esc(p)}</a></p></div></main>`,
      });
      const seo = await import('../../lib/seo.mjs');
      out.push({ url, html: brandHtml(seo.applySeo(page, { lang, url, title: `${lang === 'vi' ? 'Mở' : 'Open'} ${n} | ${BRAND.name}`, description: `${h} ${p}`, alternates: { vi: `/vi/go/${k}`, en: `/en/go/${k}` }, robots: 'noindex, nofollow', markdownTwin: false, replaceJsonLd: true })) });
    }
    // ---- /go/<broker> signup redirects (docs/DECISIONS.md "NO backcom.io anywhere", 2026-12-02): broker signup links used
    // backcom.io's redirector; they now point here and open the target in src/config/brand.mjs PARTNER_GO
    for (const [k, { name: n, href: target }] of Object.entries(PARTNER_GO)) {
      const url = `/${lang}/go/${k}`;
      const [h, p] = lang === 'vi' ? [`Đang mở trang đăng ký ${n}…`, `Nếu trình duyệt không tự chuyển, bấm vào đây để mở ${n}.`] : [`Opening the ${n} sign-up page…`, `If nothing happens, tap here to open ${n}.`];
      const title = `${lang === 'vi' ? 'Đăng ký' : 'Sign up with'} ${n} | ${BRAND.name}`;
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
