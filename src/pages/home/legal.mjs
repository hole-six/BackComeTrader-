// T1 — legal documents: privacy, terms, cookie policy, risk disclaimer (VI + EN).
// Markup is the source's semantic bc-ldoc document (Tailwind utilities stripped), data in src/data/{lang}/static/<key>.json.
import { data, meta, PAGES, localizeHtml, seoPage } from './_shared.mjs';
import { staticLangs, guardLang } from '../../lib/lang-pages.mjs';

const KEYS = ['privacy', 'terms', 'cookie', 'risk'];

export default async function (ctx) {
  const out = [];
  for (const key of KEYS) {
    for (const lang of staticLangs(key)) {
      const d = data(ctx, lang, key); if (!d) continue;
      await guardLang(lang, `legal/${key}`, async () => {
      const url = PAGES[key][lang]; const m = meta(ctx, lang, key);
      // Layout v3 (docs/brand/LAYOUT-V3.md §12.10): sv3-legal = title band + 8/4 rail page with a sticky numbered side index;
      // data-toc turns on home.js tocSpy() so the side index marks the section being read (aria-current)
      const html = localizeHtml(d.html).replace('<button type="button" class="bc-ldoc-btn">', '<button type="button" class="bc-ldoc-btn" data-print data-md-skip>')
        .replace('<nav class="bc-ldoc-toc"', '<nav data-toc class="bc-ldoc-toc"');
      const page = ctx.renderPage({
          lang, url, title: m.title, description: m.description,
          body: `<main id="main" class="st-main"><div class="bc-legal-page st-legal sv3-legal"><div aria-hidden="true" class="bc-page-band st-band"><div class="bc-hero-band"></div><div class="bc-hero-dots"></div></div>${html}</div></main>`,
          css: ['/assets/css/pages/home.css', '/assets/css/pages/static-upgrade.css', '/assets/css/pages/static-v3.css'], js: ['/assets/js/pages/home.js'], bodyClass: 'page-legal', chrome: 'full',
          alternates: PAGES[key],
        });
      out.push({ url, html: await seoPage(ctx, page, { key, lang, url, m, alternates: PAGES[key] }) });
      });
    }
  }
  return out;
}
