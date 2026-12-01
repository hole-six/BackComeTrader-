#!/usr/bin/env node
// apply-data: run the brand wording rule (src/config/brand.mjs) over every JSON data file, so the data says the same as
// the rendered page (the layout runs brandHtml at render time too; this matters for JSON that pages embed for client JS).
// Strings with markup go through brandHtml, plain strings through brandText. Keys, URLs, e-mails, codes and handles
// never change. Idempotent. Not touched: src/data/geo (sourced facts: names are quoted as published).
//   node scripts/brand/apply-data.mjs [--dry]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { brandHtml, brandText } from '../../src/config/brand.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DRY = process.argv.includes('--dry');
const walk = (d) => { const out = []; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) out.push(...walk(p)); else if (e.name.endsWith('.json')) out.push(p); } return out; };
const files = [...walk(path.join(ROOT, 'src/data')), ...walk(path.join(ROOT, 'src/pages'))]
  .filter((f) => !path.relative(ROOT, f).replace(/\\/g, '/').startsWith('src/data/geo/'));
const isHtml = (s) => /<[a-zA-Z!/][^>]*>/.test(s);
const fix = (s) => (isHtml(s) ? brandHtml(s) : brandText(s));
let changed = 0, strings = 0;
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  if (!/Back[cC]om|BACKCOM\.IO/.test(src)) continue;
  const out = src.replace(/"(?:[^"\\]|\\.)*"/g, (lit, at) => {
    if (!/Back[cC]om|BACKCOM\.IO/.test(lit)) return lit;
    if (/^\s*:/.test(src.slice(at + lit.length, at + lit.length + 3))) return lit; // an object key
    const v = JSON.parse(lit); const w = fix(v);
    if (w === v) return lit;
    strings++;
    return JSON.stringify(w);
  });
  JSON.parse(out);
  if (out !== src) { changed++; if (!DRY) fs.writeFileSync(f, out); console.log(`${DRY ? '[dry] ' : ''}${path.relative(ROOT, f)}`); }
}
console.log(`${changed} files, ${strings} strings changed`);
