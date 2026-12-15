#!/usr/bin/env node
// Usage: node scripts/i18n-check.mjs <lang> [name ...]
// Compares src/data/<lang>/static/<name>.json against the English source src/data/en/static/<name>.json.
// A translation must keep: identical JSON shape, identical HTML tag/attribute skeleton (text attrs like alt/title/
// aria-label/placeholder excepted), identical {placeholders}, and non-text values (urls, paths, numbers, ids) untouched
// (internal links /en/... must become /<lang>/...). Exit code 1 on any error.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const lang = process.argv[2];
if (!lang) { console.error('usage: i18n-check.mjs <lang> [name ...]'); process.exit(2); }
let names = process.argv.slice(3);
if (!names.length) names = readdirSync(join(ROOT, 'src/data/en/static')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));

const TEXT_ATTRS = new Set(['alt', 'title', 'aria-label', 'placeholder', 'aria-description', 'content', 'data-tip', 'data-label', 'label', 'data-done', 'data-copied', 'lang']);
const skeleton = (s) => (s.match(/<\/?[a-zA-Z][^>]*>/g) || []).map((tag) => {
  const m = tag.match(/^<(\/?)([a-zA-Z0-9-]+)([\s\S]*?)(\/?)>$/); if (!m) return tag;
  const attrs = [...m[3].matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)')/g)]
    .filter((a) => !TEXT_ATTRS.has(a[1].toLowerCase())).map((a) => `${a[1]}=${a[3] ?? a[4]}`);
  return `<${m[1]}${m[2].toLowerCase()} ${attrs.join(' ')}>`;
}).join('');
const placeholders = (s) => (s.match(/\{\{?[^{}]*\}?\}|%[sd]|\$\{[^}]*\}/g) || []).sort().join('|');
// a string needs translating only if it holds >= 2 consecutive latin letters outside tags and is not a url/path/token
const translatable = (s) => {
  if (s === '/lot') return true; // per-lot suffix ("/lote", "/Lot", "/手") is wording, not a path
  if (/^(https?:|mailto:|tel:|#)\S*$/.test(s) || /^(\/|\.\/)\S*$/.test(s)) return false;
  // data-like tokens (slug, id, file name, hex, number) are not text; plain words such as "Copy" or "Close" are text
  if (/^[a-z0-9_.:\/#?&=%@+,;-]+$/.test(s) && /[-_.\/:0-9@#]/.test(s)) return false;
  if (!/[a-zA-Z]{2,}/.test(s.replace(/<[^>]*>/g, ' '))) return false;
  return true;
};
const swapLang = (s) => s.replace(/(backcom\.io)\/en\//g, `$1/${lang}/`).replace(/(^|["'(=\s])\/en\//g, `$1/${lang}/`).replace(/^\/en$/, `/${lang}`).replace(/"\/en"/g, `"/${lang}"`);

let errors = 0, warnings = 0;
const err = (f, p, msg) => { errors++; if (errors <= 60) console.log(`ERROR ${f} ${p}: ${msg}`); };
function walk(f, a, b, path, stat) {
  if (typeof a === 'string') {
    if (/(^|\.)locale$/.test(path)) { if (b !== lang) err(f, path, `locale must be "${lang}"`); return; }
    if (typeof b !== 'string') return err(f, path, `expected string, got ${typeof b}`);
    if (!translatable(a)) { if (swapLang(a) !== b && a !== b) err(f, path, `non-text value changed: ${JSON.stringify(a).slice(0, 80)} -> ${JSON.stringify(b).slice(0, 80)}`); return; }
    stat.total++;
    if (a.trim() && !b.trim()) return err(f, path, 'empty translation');
    if (a === b && a.length > 25) stat.same++;
    if (skeleton(swapLang(a)) !== skeleton(b)) err(f, path, `HTML skeleton differs\n   en : ${skeleton(a).slice(0, 160)}\n   ${lang}: ${skeleton(b).slice(0, 160)}`);
    if (placeholders(a) !== placeholders(b)) err(f, path, `placeholders differ: ${placeholders(a)} vs ${placeholders(b)}`);
    return;
  }
  if (Array.isArray(a)) {
    if (!Array.isArray(b)) return err(f, path, 'expected array');
    if (a.length !== b.length) return err(f, path, `array length ${a.length} -> ${b.length}`);
    return a.forEach((x, i) => walk(f, x, b[i], `${path}[${i}]`, stat));
  }
  if (a && typeof a === 'object') {
    if (!b || typeof b !== 'object' || Array.isArray(b)) return err(f, path, 'expected object');
    for (const k of Object.keys(a)) { if (!(k in b)) err(f, `${path}.${k}`, 'missing key'); else walk(f, a[k], b[k], `${path}.${k}`, stat); }
    for (const k of Object.keys(b)) if (!(k in a)) err(f, `${path}.${k}`, 'extra key');
    return;
  }
  if (a !== b) err(f, path, `value changed ${JSON.stringify(a)} -> ${JSON.stringify(b)}`);
}
for (const name of names) {
  const fa = join(ROOT, 'src/data/en/static', `${name}.json`), fb = join(ROOT, 'src/data', lang, 'static', `${name}.json`);
  if (!existsSync(fb)) { err(name, '', `missing file src/data/${lang}/static/${name}.json`); continue; }
  let a, b; try { a = JSON.parse(readFileSync(fa, 'utf8')); } catch (e) { err(name, '', 'en source unreadable: ' + e.message); continue; }
  try { b = JSON.parse(readFileSync(fb, 'utf8')); } catch (e) { err(name, '', 'invalid JSON: ' + e.message); continue; }
  const stat = { total: 0, same: 0 };
  const before = errors; walk(name, a, b, '', stat);
  const pct = stat.total ? Math.round((stat.same / stat.total) * 100) : 0;
  if (pct > 25 && stat.same > 5) { warnings++; console.log(`WARN  ${name}: ${stat.same}/${stat.total} long strings still identical to English (${pct}%)`); }
  console.log(`${errors === before ? 'ok   ' : 'FAIL '} ${lang}/${name}  (${stat.total} strings)`);
}
console.log(`\n${errors ? 'FAILED' : 'PASSED'}: ${errors} errors, ${warnings} warnings`);
process.exit(errors ? 1 : 0);
