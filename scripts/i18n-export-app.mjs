// Regenerates the reference catalogues of the user app: src/data/en/app-ui.json and src/data/vi/app-ui.json.
// Flat { "namespace:key": "text" } maps = every string the built app pages actually show or embed for the client
// (the captured source dictionaries + the BackComTrader additions in src/pages/app/_shell.mjs, brand wording applied).
// English is the source of truth for translators; a new language ships src/data/<code>/app-ui.json with the SAME keys
// (+ same {{placeholders}} and HTML skeleton), checked by scripts/i18n-check-app.mjs.
// usage: node scripts/i18n-export-app.mjs [--all]   (--all = every captured string, also the ones no page uses)
import { writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const all = process.argv.includes('--all');
globalThis.__APP_I18N_USED = new Set();
const { exportCatalog } = await import('../src/pages/app/_shell.mjs');
const { renderPage } = await import('../src/layout/layout.mjs');
const ctx = { root: ROOT, renderPage, langs: ['vi', 'en'] };
if (!all) {
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.mjs') ? [join(d, e.name)] : []));
  for (const f of [...walk(join(ROOT, 'src/pages/app')), join(ROOT, 'src/pages/editorial.mjs')]) {
    const mod = await import(pathToFileURL(f).href);
    try { await mod.default(ctx); } catch (e) { console.error(`! ${f}: ${e.message}`); }
  }
}
const used = new Set(globalThis.__APP_I18N_USED); globalThis.__APP_I18N_USED = null;
for (const lang of ['en', 'vi']) {
  const cat = exportCatalog(lang);
  const keys = Object.keys(cat).filter((k) => all || used.has(k)).sort();
  const file = join(ROOT, 'src', 'data', lang, 'app-ui.json');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(Object.fromEntries(keys.map((k) => [k, cat[k]])), null, 1) + '\n');
  console.log(`${lang}: ${keys.length} strings -> src/data/${lang}/app-ui.json`);
}
