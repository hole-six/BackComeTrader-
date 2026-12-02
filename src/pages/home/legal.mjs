// T1 — legal documents: privacy, terms, cookie policy, risk disclaimer (VI + EN).
// Markup is the source's semantic bc-ldoc document (Tailwind utilities stripped), data in src/data/{lang}/static/<key>.json.
import { data, meta, PAGES, localizeHtml, seoPage } from './_shared.mjs';

const KEYS = ['privacy', 'terms', 'cookie', 'risk'];

export default async function (ctx) {
  const out = [];
  for (const key of KEYS) {
    for (const lang of ['vi', 'en']) {
      const d = data(ctx, lang, key); if (!d) continue;
      const url = PAGES[key][lang]; const m = meta(ctx, lang, key);
      const html = localizeHtml(d.html).replace('<button type="button" class="bc-ldoc-btn">', '<button type="button" class="bc-ldoc-btn" data-print data-md-skip>');
      const page = ctx.renderPage({
          lang, url, title: m.title, description: m.description,
          body: `<main id="main" class="st-main"><div class="bc-legal-page st-legal"><div aria-hidden="true" class="bc-page-band st-band"><div class="bc-hero-band"></div><div class="bc-hero-dots"></div></div>${html}</div></main>`,
          css: ['/assets/css/pages/home.css', '/assets/css/pages/static-upgrade.css'], js: ['/assets/js/pages/home.js'], bodyClass: 'page-legal', chrome: 'full',
          alternates: PAGES[key],
        });
      out.push({ url, html: await seoPage(ctx, page, { key, lang, url, m, alternates: PAGES[key] }) });
    }
  }
  return out;
}
