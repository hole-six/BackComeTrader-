#!/usr/bin/env node
// Usage: node scripts/i18n-merge.mjs <lang> <name>
// Assembles src/data/<lang>/static/<name>.json from .i18n-work/<lang>/<name>/<topLevelKey>.json parts
// (each part file holds the translated JSON value of that top-level key), in the key order of the English source.
// Lets a translator write a large file in several smaller Write calls. Missing parts are reported and the merge aborts.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [lang, name] = process.argv.slice(2);
if (!lang || !name) { console.error('usage: i18n-merge.mjs <lang> <name>'); process.exit(2); }
const en = JSON.parse(readFileSync(join(ROOT, 'src/data/en/static', `${name}.json`), 'utf8'));
const out = {}; const missing = [];
for (const k of Object.keys(en)) {
  const f = join(ROOT, '.i18n-work', lang, name, `${k}.json`);
  if (!existsSync(f)) { missing.push(k); continue; }
  out[k] = JSON.parse(readFileSync(f, 'utf8'));
}
if (missing.length) { console.error('missing parts: ' + missing.join(', ')); process.exit(1); }
const dir = join(ROOT, 'src/data', lang, 'static'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, `${name}.json`), JSON.stringify(out, null, 1) + '\n');
console.log(`wrote src/data/${lang}/static/${name}.json (${Object.keys(out).length} keys)`);
