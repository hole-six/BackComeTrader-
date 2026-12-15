// /{lang}/xm-lucky-draw — XM Lucky Draw landing (source: WordPress block `.ld` with inline countdown script).
// Content fragments: src/data/promos/xm-lucky-draw.{vi,en}.html (verbatim from backcom.io, assets localised). Any other language: its own
// fragment src/data/<code>/promos-lucky-draw.html (copy of src/data/en/promos-lucky-draw.html, translated) + countdown labels in <code>/promos-ui.json.
// Source defect fixed on purpose: the source lightbox injects <iframe src="about:blank" data-src=…> that no lazy-loader ever swaps,
// so the guide video never plays (REA PROMO-18). promos.js sets the youtube-nocookie src directly.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attr, heroBand, pageCss, pageJs, finish, brokerSeller, luckyLangs, altsFor, metaOf, ui, tryLang, isNewLang } from './_shared.mjs';
import { promotion } from '../../lib/seo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export default async (ctx) => { const langs = luckyLangs(ctx); return langs.map((lang) => tryLang(lang, 'xm-lucky-draw', () => {
  const url = `/${lang}/xm-lucky-draw`;
  const m = metaOf(lang, url);
  const L = Object.fromEntries(['before', 'running', 'ended', 'video'].map((k) => [k, attr(ui(lang, `xm-lucky-draw:ui.${k}`))]));
  let frag = readFileSync(isNewLang(lang) ? join(ROOT, 'src/data', lang, 'promos-lucky-draw.html') : join(ROOT, 'src/data/promos', `xm-lucky-draw.${lang}.html`), 'utf8');
  const win = { validFrom: (frag.match(/data-start="([^"]+)"/) || [])[1], validThrough: (frag.match(/data-end="([^"]+)"/) || [])[1] };
  frag = frag.replace('<div class="ld"', `<div class="ld" data-ld data-l-before="${L.before}" data-l-running="${L.running}" data-l-ended="${L.ended}" data-l-video="${L.video}"`);
  const body = `<main id="main" tabindex="-1" class="pr pr-ld"><div class="pr-rel">${heroBand()}${frag}</div></main>`;
  const page = { lang, url, title: m.title, description: m.description, body, css: pageCss, js: pageJs, bodyClass: 'page-promos page-xm-lucky-draw',
    alternates: altsFor(langs, '/xm-lucky-draw') };
  return finish(ctx, page, {
    meta: m, pageType: 'WebPage', breadcrumbs: [{ name: 'XM Lucky Draw', url }],
    // the window comes from the countdown's own data-start/data-end, so an ended draw is marked Discontinued automatically
    schema: [promotion({ url, name: m.title || 'XM Lucky Draw', description: m.description, ...win, seller: brokerSeller('XM', lang), category: 'Lucky Draw' })],
  });
})).filter(Boolean); };
