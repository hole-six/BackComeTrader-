#!/usr/bin/env node
// Keeps src/data/{en,vi}/ui-tools.json (text of the tools pages: gold, hub, account, calculators, calendar ...) in step with the code.
//   node scripts/i18n-tools-sync.mjs           check (exit 1 on a problem): en/vi parity, string values only, and the English / Vietnamese
//                                              halves of the keys that mirror the server tables equal those tables
//   node scripts/i18n-tools-sync.mjs --write   (re)write those mirrored keys from the server tables, then check
// Mirrored keys: econcal.country.<code>  <- server/lib/econ-class.mjs COUNTRIES[code].{en,vi}
//                econcal.info.<key>      <- server/lib/econ-info.mjs INFO[key].{en,vi}
// (vi / en pages read the server tables directly, so the job and the page never disagree; a translated language overlays these keys.)
// Translators validate their file with:  node scripts/i18n-check-ui.mjs <code> --file=ui-tools.json
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = 'ui-tools.json';
const read = (c) => JSON.parse(readFileSync(join(ROOT, 'src/data', c, FILE), 'utf8'));
const { COUNTRIES } = await import(pathToFileURL(join(ROOT, 'server/lib/econ-class.mjs')).href);
const { INFO } = await import(pathToFileURL(join(ROOT, 'server/lib/econ-info.mjs')).href);
const en = read('en'), vi = read('vi');
const mirrored = {};
for (const [code, c] of Object.entries(COUNTRIES)) mirrored[`econcal.country.${code}`] = { en: c.en, vi: c.vi };
for (const [key, v] of Object.entries(INFO)) mirrored[`econcal.info.${key}`] = { en: v.en, vi: v.vi };

let errors = 0;
const err = (m) => { errors++; if (errors <= 60) console.log('ERROR ' + m); };
if (process.argv.includes('--write')) {
  for (const k of Object.keys(en)) if (k.startsWith('econcal.country.') || k.startsWith('econcal.info.')) { delete en[k]; delete vi[k]; }
  for (const [k, v] of Object.entries(mirrored)) { en[k] = v.en; vi[k] = v.vi; }
  writeFileSync(join(ROOT, 'src/data/en', FILE), JSON.stringify(en, null, 1) + '\n');
  writeFileSync(join(ROOT, 'src/data/vi', FILE), JSON.stringify(vi, null, 1) + '\n');
  console.log(`wrote ${Object.keys(mirrored).length} mirrored keys`);
}
const ke = Object.keys(en), kv = new Set(Object.keys(vi));
for (const k of ke) if (!kv.has(k)) err(`${k}: in en, not in vi`);
for (const k of kv) if (!(k in en)) err(`${k}: in vi, not in en`);
for (const [l, o] of [['en', en], ['vi', vi]]) for (const [k, v] of Object.entries(o)) if (typeof v !== 'string') err(`${l} ${k}: not a string`);
for (const [k, v] of Object.entries(mirrored)) {
  if (en[k] !== v.en) err(`${k}: en differs from the server table (run --write)`);
  if (vi[k] !== v.vi) err(`${k}: vi differs from the server table (run --write)`);
}
for (const k of ke) if (/^econcal\.(country|info)\./.test(k) && !(k in mirrored)) err(`${k}: no longer in the server tables (run --write)`);
console.log(`ui-tools.json: ${ke.length} keys, ${Object.keys(mirrored).length} mirrored from the server tables; en/vi parity ${errors ? 'FAILED' : 'ok'}; ${errors} error(s)`);
process.exit(errors ? 1 : 0);
