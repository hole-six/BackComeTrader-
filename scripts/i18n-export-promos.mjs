// Regenerates the translation catalogues of the promotions pages (bonus, lamboea, exness-turbo, okx-bot, xm-lucky-draw, events):
//   src/data/en/promos-ui.json           flat { "<file>:<path.to.leaf>": "English text" }  (translators copy it per language)
//   src/data/vi/promos-ui.json           the Vietnamese half of the same files, same key scheme (reference only)
//   src/data/en/promos-lucky-draw.html   the XM Lucky Draw page fragment (translators copy + translate it per language)
//   src/data/vi/promos-lucky-draw.html   Vietnamese reference
// The page modules (src/pages/promos/*.mjs) keep reading src/data/promos/*.json for vi and en, byte for byte as before. A new language
// ships src/data/<code>/promos-ui.json (+ promos-lucky-draw.html): the modules lay it over the English structure (_shared.mjs overlay()).
// Keys: <file> is bonus | lamboea | turbo | okx-bot | su-kien-san | meta | the page names for module strings (xm-lucky-draw, lamboea, bonus ":ui.*").
//   bonus:listing.<path>                    data.listing.<lang>.<path>            bonus:details.<slug>.<path>   data.details.<slug>.<lang>.<path>
//   lamboea:landing.<path>                  data.landing.<lang>.<path>            lamboea:bots.<slug>.<path>    data.bots.<slug>.<lang>.<path>
//   turbo:<path>, okx-bot:<path>, su-kien-san:<path>   data.<lang>.<path>        (su-kien-san exists in vi only)
//   meta:/<page path>.title | .description  meta.json entry "/<lang>/<page path>"  (language neutral key; en and vi share it)
//   bonus:ui.kick.N, xm-lucky-draw:ui.<label>, lamboea:ui.dlPartner   strings that live in the page modules (UI table of _shared.mjs)
// Only text is exported: numbers, urls, ids, dates in ISO form, css / svg / structural keys are skipped (scripts/lib/i18n-flat.mjs).
// usage: node scripts/i18n-export-promos.mjs [--check]   (--check: exit 1 when the files on disk differ from a fresh export)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collect, isTranslatable } from './lib/i18n-flat.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const read = (n) => JSON.parse(readFileSync(join(ROOT, 'src/data/promos', n), 'utf8'));
const { UI } = await import('../src/pages/promos/_shared.mjs');

const out = { en: {}, vi: {} };
for (const L of ['en', 'vi']) {
  const o = out[L];
  const bonus = read('bonus.json');
  collect(bonus.listing[L], 'bonus', ['listing'], o);
  for (const [slug, v] of Object.entries(bonus.details)) if (v[L]) collect(v[L], 'bonus', ['details', slug], o);
  const lb = read('lamboea.json');
  collect(lb.landing[L], 'lamboea', ['landing'], o);
  for (const [slug, v] of Object.entries(lb.bots)) if (v[L]) collect(v[L], 'lamboea', ['bots', slug], o);
  const turbo = read('turbo.json');
  collect(turbo[L], 'turbo', [], o);
  const okx = read('okx-bot.json');
  collect(okx[L], 'okx-bot', [], o);
  const ev = read('su-kien-san.json');
  if (ev[L]) collect(ev[L], 'su-kien-san', [], o);
  // titles / descriptions of every page (language neutral key "/<path>")
  const meta = read('meta.json');
  for (const [url, e] of Object.entries(meta)) {
    if (!url.startsWith(`/${L}/`) && url !== `/${L}`) continue;
    const tail = url.slice(L.length + 1);
    for (const k of ['title', 'description']) if (isTranslatable([k], e[k])) o[`meta:${tail}.${k}`] = e[k];
  }
  Object.assign(o, UI[L]); // strings that live in the page modules
}

const json = (o) => JSON.stringify(o, null, 1) + '\n';
const files = [
  ['src/data/en/promos-ui.json', json(out.en)],
  ['src/data/vi/promos-ui.json', json(out.vi)],
  ['src/data/en/promos-lucky-draw.html', readFileSync(join(ROOT, 'src/data/promos/xm-lucky-draw.en.html'), 'utf8')],
  ['src/data/vi/promos-lucky-draw.html', readFileSync(join(ROOT, 'src/data/promos/xm-lucky-draw.vi.html'), 'utf8')],
];
let drift = 0;
for (const [rel, text] of files) {
  const f = join(ROOT, rel);
  const same = existsSync(f) && readFileSync(f, 'utf8') === text;
  if (check) { if (!same) { console.error(`DRIFT ${rel}`); drift++; } continue; }
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, text);
  console.log(`${rel}: ${rel.endsWith('.json') ? Object.keys(JSON.parse(text)).length + ' keys, ' : ''}${(Buffer.byteLength(text) / 1024).toFixed(1)} KB`);
}
if (check) { console.log(drift ? `${drift} file(s) out of date: run node scripts/i18n-export-promos.mjs` : 'promos catalogues up to date'); process.exit(drift ? 1 : 0); }
