#!/usr/bin/env node
// Mechanical post-translation fixes (no translation): for each new-language static file
//   https://backcom.io/en/...  ->  https://backcom.io/<lang>/...
//   lang="en" (legal wrappers) ->  lang="<lang>"
// Usage: node scripts/i18n-sweep.mjs [lang ...]   (default: all new languages)
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NEW_LANG_CODES, LANGS } from '../src/config/langs.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const langs = process.argv.slice(2).length ? process.argv.slice(2) : NEW_LANG_CODES;
let changed = 0;
for (const lang of langs) {
  const dir = join(ROOT, 'src/data', lang, 'static');
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const p = join(dir, f);
    const a = readFileSync(p, 'utf8');
    const b = a.replace(/(backcom\.io)\/en\//g, `$1/${lang}/`).replace(/\blang=\\"en\\"/g, `lang=\\"${LANGS[lang].html}\\"`).replace(new RegExp(String.raw`\blang=\\"${lang}\\"`, 'g'), `lang=\\"${LANGS[lang].html}\\"`);
    if (a !== b) { writeFileSync(p, b); changed++; console.log(`fixed ${lang}/${f}`); }
  }
}
console.log(`${changed} files changed`);
