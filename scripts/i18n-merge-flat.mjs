#!/usr/bin/env node
// Usage: node scripts/i18n-merge-flat.mjs <lang> <kind>
//   kind = a flat catalogue: app | admin | promos | brokers | wiki  (file src/data/<lang>/<kind>-ui.json)
//          or a full file name such as ui-brokers.json | ui-brokers-js.json | ui-misc.json (file src/data/<lang>/<that name>)
// Assembles the language file from part files .i18n-work/<lang>/<kind>/*.json (any file names; each part is a flat
// JSON object {"<english key>": "<translated value>"} holding a subset of the keys). Output follows the key order of
// the English file src/data/en/<file>. Reports keys still missing (the merge is written anyway with English for those, so the build never
// breaks, but the checker will warn about untranslated strings) and unknown keys (ignored).
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [lang, kind] = process.argv.slice(2);
if (!lang || !kind) { console.error('usage: i18n-merge-flat.mjs <lang> <app|admin|promos|brokers|wiki|ui-brokers.json|...>'); process.exit(2); }
const FILE = kind.endsWith('.json') ? kind : `${kind}-ui.json`;
const enPath = join(ROOT, 'src/data/en', FILE);
if (!existsSync(enPath)) { console.error(`English source ${enPath} not found`); process.exit(2); }
const en = JSON.parse(readFileSync(enPath, 'utf8'));
const dir = join(ROOT, '.i18n-work', lang, kind);
const have = {};
if (existsSync(dir)) for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
  try { Object.assign(have, JSON.parse(readFileSync(join(dir, f), 'utf8'))); } catch (e) { console.error(`bad JSON in ${f}: ${e.message}`); process.exit(1); }
}
const out = {}; let missing = 0, same = 0;
for (const k of Object.keys(en)) { if (k in have) { out[k] = have[k]; if (have[k] === en[k] && en[k].length > 25) same++; } else { out[k] = en[k]; missing++; } }
const unknown = Object.keys(have).filter((k) => !(k in en)).length;
mkdirSync(join(ROOT, 'src/data', lang), { recursive: true });
writeFileSync(join(ROOT, 'src/data', lang, FILE), JSON.stringify(out, null, 1) + '\n');
console.log(`wrote src/data/${lang}/${FILE}: ${Object.keys(out).length} keys, ${missing} still English (missing from parts), ${unknown} unknown part keys ignored, ${same} long strings identical to English`);
