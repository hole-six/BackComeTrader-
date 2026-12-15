#!/usr/bin/env node
// Regenerates the translator catalogues of the chart-hub Wiki (src/pages/chart/hub-wiki.mjs):
//   src/data/en/wiki-ui.json   flat "key": "English text" (what a language translates; markdown-ish lines kept: ## heading, - bullet,
//                              $ formula, **bold**, `code`, [[slug]] / [[slug|label]] wiki links)
//   src/data/vi/wiki-ui.json   the Vietnamese wording of the same keys, for terminology reference
// Keys: meta:title meta:tagline | domain:<id>.t domain:<id>.s | tag:<k> | tool:<k> | <slug>:title <slug>:sum <slug>:body[<i>]
// A translated language ships src/data/<code>/wiki-ui.json with a subset of these keys (missing = English). One body line = one key;
// keep the [[slug]] targets exactly (a page whose link set differs from English keeps its English body and warns at build time).
// usage: node scripts/i18n-export-wiki.mjs [--check]
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { wikiTexts } from '../src/pages/chart/hub-wiki.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const en = wikiTexts('en', ROOT), viAll = wikiTexts('vi', ROOT);
const vi = Object.fromEntries(Object.keys(en).filter((k) => k in viAll).map((k) => [k, viAll[k]]));
const ser = (o) => JSON.stringify(o, null, 1) + '\n';
let stale = 0;
for (const [lang, obj] of [['en', en], ['vi', vi]]) {
  const f = join(ROOT, 'src/data', lang, 'wiki-ui.json');
  if (check) { if (!existsSync(f) || readFileSync(f, 'utf8') !== ser(obj)) { console.error(`stale: src/data/${lang}/wiki-ui.json`); stale++; } continue; }
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, ser(obj));
}
console.log(`${check ? 'checked' : 'wrote'} wiki-ui: en ${Object.keys(en).length} keys, ${(Buffer.byteLength(Object.values(en).join('')) / 1024).toFixed(0)} KB of text; vi ${Object.keys(vi).length} keys`);
if (stale) process.exit(1);
