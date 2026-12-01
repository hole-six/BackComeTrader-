#!/usr/bin/env node
// rebrand-pages-b: rename the visible brand (Backcom.io / Backcom / BackCom -> BackComTrader) in the data and code
// owned by task reskin-pages-B, using the shared rules of src/config/brand.mjs (URLs, e-mails, handles, partner codes
// and lower-case domain forms are never touched). Idempotent.
//   node devtools/rebrand-pages-b.mjs [--dry] [--check]
// JSON files: every string value is passed through brandHtml (when it holds markup) or brandText; keys never change.
// Code files (.mjs/.js): brandText over the source text, except lines marked `brand:keep`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { brandHtml, brandText } from '../src/config/brand.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DRY = process.argv.includes('--dry');
const ls = (d, re = /\.json$/) => (fs.existsSync(path.join(ROOT, d)) ? fs.readdirSync(path.join(ROOT, d)).filter((f) => re.test(f)).map((f) => path.join(d, f)) : []);
const walk = (d, re) => { const out = []; const abs = path.join(ROOT, d); if (!fs.existsSync(abs)) return out; for (const e of fs.readdirSync(abs, { withFileTypes: true })) { const rel = path.join(d, e.name); if (e.isDirectory()) out.push(...walk(rel, re)); else if (re.test(e.name)) out.push(rel); } return out; };

const JSON_FILES = [
  'src/data/brokers.json',
  ...ls('src/data/tools'), ...ls('src/data/tools/pages'),
  ...walk('src/data/library', /\.json$/),
  ...ls('src/data/vi/posts'), ...ls('src/data/en/posts'),
  'src/pages/blog/_taxonomy.json', 'src/pages/blog/_postmeta.json', 'src/pages/blog/_checker-i18n.json',
];
const CODE_FILES = [
  ...ls('src/pages/brokers', /\.mjs$/), ...ls('src/pages/tools', /\.mjs$/), ...ls('src/pages/blog', /\.mjs$/),
  ...ls('src/pages/chart', /\.mjs$/), ...ls('src/pages/library', /\.mjs$/),
  ...ls('assets/js/pages', /^(brokers|blog|library|library-reader|tools-[\w-]+|chart[\w-]*)\.js$/),
];

const isHtml = (s) => /<[a-zA-Z!/][^>]*>/.test(s);
const fixStr = (s) => (/Back[cC]om|BACKCOM/.test(s) ? (isHtml(s) ? brandHtml(s) : brandText(s)) : s);
function mapJson(v) {
  if (typeof v === 'string') return fixStr(v);
  if (Array.isArray(v)) return v.map(mapJson);
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = mapJson(x); return o; }
  return v;
}
function indentOf(src) { const m = /^[{[]\r?\n([ \t]+)/.exec(src); return m ? m[1] : (/^[{[]\r?\n/.test(src) ? '' : null); }

let changed = 0, mentions = 0;
for (const rel of JSON_FILES) {
  const f = path.join(ROOT, rel);
  if (!fs.existsSync(f)) continue;
  const src = fs.readFileSync(f, 'utf8');
  if (!/Back[cC]om|BACKCOM/.test(src)) continue;
  const data = JSON.parse(src);
  const ind = indentOf(src);
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  const trail = /\r?\n$/.test(src) ? eol : '';
  const ser = (d) => { let s = ind == null ? JSON.stringify(d) : JSON.stringify(d, null, ind); if (eol !== '\n') s = s.replace(/\n/g, eol); return s + trail; };
  if (ser(data) !== src) { console.warn(`!! ${rel}: JSON round-trip is not byte-exact, string-level fallback`); }
  const before = (src.match(/Back[cC]om/g) || []).length;
  let out = ser(mapJson(data));
  if (ser(data) !== src) {
    // fallback: replace inside JSON string literals only, preserving formatting
    out = src.replace(/"(?:[^"\\]|\\.)*"/g, (lit) => { if (!/Back[cC]om/.test(lit)) return lit; const v = JSON.parse(lit); const w = fixStr(v); return w === v ? lit : JSON.stringify(w); });
  }
  const after = (out.match(/Back[cC]om(?!Trader)/g) || []).length;
  if (out !== src) { changed++; mentions += before - after; if (!DRY) fs.writeFileSync(f, out); }
}
for (const rel of CODE_FILES) {
  const f = path.join(ROOT, rel);
  const src = fs.readFileSync(f, 'utf8');
  const out = src.split('\n').map((line) => (line.includes('brand:keep') ? line : brandText(line))).join('\n');
  if (out !== src) { changed++; if (!DRY) fs.writeFileSync(f, out); console.log('code', rel); }
}
console.log(`${changed} files changed, ~${mentions} JSON mentions renamed${DRY ? ' (dry run)' : ''}`);
