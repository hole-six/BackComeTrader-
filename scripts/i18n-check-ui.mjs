#!/usr/bin/env node
// Usage: node scripts/i18n-check-ui.mjs <lang> [--allow-partial]
// Validates src/data/<lang>/ui.json (public chrome strings) and src/data/<lang>/ui-js.json (browser script strings) against the
// English files src/data/en/ui.json and ui-js.json. Exit code 1 on any error.
//   - same keys: every translatable en key present, no unknown key (--allow-partial turns "missing" into a warning for work in progress)
//   - structural keys (*.href *.rel *.icon *.img ... : links and markup) must NOT be in a translation: the build derives links
//     (/en/x -> /<lang>/x, /app/x -> /<lang>/app/x)
//   - same {placeholders}, same HTML tag/attribute skeleton (<b>, <br>, <a href="..."> ...), no empty value
//   - brand names present in the English text (BackComTrader, Exness, XM, Telegram, ...) stay in Latin letters, unchanged
//   - warns on values identical to English (untranslated) when longer than 25 characters
// Files are flat {"dotted.key": "text"}; one level of nesting is accepted ({"chrome": {"skip": "..."}}).
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NEW_LANG_CODES } from '../src/config/langs.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const lang = process.argv[2]; const partial = process.argv.includes('--allow-partial');
if (!lang || lang.startsWith('--')) { console.error('usage: i18n-check-ui.mjs <lang> [--allow-partial]'); process.exit(2); }
if (!NEW_LANG_CODES.includes(lang)) { console.error(`"${lang}" is not a translated language code of src/config/langs.mjs (${NEW_LANG_CODES.join(' ')})`); process.exit(2); }

const STRUCT_RE = /\.(href|rel|icon|img|logo|target|path|ctaHref|contactHref)$/; // keep in sync with src/lib/i18n.mjs
const BRANDS = ['BackComTrader', 'Backcom.io', 'Backcom', 'Exness', 'XM', 'Vantage', 'HFM', 'EC Markets', 'IC Markets', 'VT Markets', 'Ultima Markets', 'Tickmill', 'TMGM',
  'OKX', 'Bybit', 'Binance', 'Telegram', 'WhatsApp', 'Zalo', 'Facebook', 'YouTube', 'TikTok', 'Google', 'MetaTrader', 'MT4', 'MT5', 'Meta Pixel', 'Google Analytics'];
const brandRe = (b) => new RegExp(`(^|[^A-Za-z0-9])${b.replace(/[.]/g, '\\.')}(?![A-Za-z0-9])`);

function flat(file) {
  if (!existsSync(file)) return null;
  const out = {};
  (function rec(o, p) { for (const [k, v] of Object.entries(o)) { if (k.startsWith('_')) continue; const key = p ? `${p}.${k}` : k; if (v && typeof v === 'object' && !Array.isArray(v)) rec(v, key); else out[key] = v; } })(JSON.parse(readFileSync(file, 'utf8')), '');
  return out;
}
const skeleton = (s) => (s.match(/<\/?[a-zA-Z][^>]*>/g) || []).map((tag) => {
  const m = tag.match(/^<(\/?)([a-zA-Z0-9-]+)([\s\S]*?)(\/?)>$/); if (!m) return tag;
  const attrs = [...m[3].matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)')/g)]
    .filter((a) => !['alt', 'title', 'aria-label', 'placeholder', 'lang'].includes(a[1].toLowerCase())).map((a) => `${a[1]}=${a[3] ?? a[4]}`);
  return `<${m[1]}${m[2].toLowerCase()} ${attrs.join(' ')}>`;
}).join('');
// {article} is the English "a/an" filler (broker-videos.mjs): most languages have no such word, so translations may drop it
const placeholders = (s) => (s.match(/\{\w+\}|%[sd]/g) || []).filter((p) => p !== '{article}').sort().join('|');

let errors = 0, warnings = 0, checked = 0;
const err = (f, k, m) => { errors++; if (errors <= 80) console.log(`ERROR ${f} ${k}: ${m}`); };
const warn = (f, k, m) => { warnings++; if (warnings <= 30) console.log(`warn  ${f} ${k}: ${m}`); };

// --file=ui-home.json,ui-misc.json checks those area dictionaries instead of the default pair (same rules, same format)
const fileArg = process.argv.find((a) => a.startsWith('--file='));
for (const file of fileArg ? fileArg.slice(7).split(',').filter(Boolean) : ['ui.json', 'ui-js.json']) {
  const en = flat(join(ROOT, 'src/data/en', file));
  const tr = flat(join(ROOT, 'src/data', lang, file));
  if (!en) { err(file, '-', 'English file missing'); continue; }
  if (!tr) { err(file, '-', `src/data/${lang}/${file} does not exist`); continue; }
  const need = Object.keys(en).filter((k) => !STRUCT_RE.test(k));
  let missing = 0;
  for (const k of need) if (!(k in tr)) { missing++; if (!partial) err(file, k, 'missing'); }
  if (partial && missing) warn(file, '-', `${missing} of ${need.length} keys not translated yet`);
  for (const [k, v] of Object.entries(tr)) {
    if (!(k in en)) { err(file, k, 'unknown key (not in the English file)'); continue; }
    if (STRUCT_RE.test(k)) { err(file, k, 'structural key (link / markup): remove it, the build derives it from English'); continue; }
    if (typeof v !== 'string') { err(file, k, `expected string, got ${typeof v}`); continue; }
    checked++;
    const e = en[k];
    if (!v.trim() && e.trim()) { err(file, k, 'empty translation'); continue; }
    if (placeholders(e) !== placeholders(v)) err(file, k, `placeholders differ: "${placeholders(e)}" vs "${placeholders(v)}"`);
    if (skeleton(e) !== skeleton(v)) err(file, k, `HTML skeleton differs\n   en : ${skeleton(e).slice(0, 140)}\n   ${lang}: ${skeleton(v).slice(0, 140)}`);
    for (const b of BRANDS) if (brandRe(b).test(e) && !brandRe(b).test(v)) err(file, k, `brand name "${b}" must stay in Latin letters, unchanged`);
    if (e === v && e.length > 25) warn(file, k, 'identical to English (untranslated?)');
    if (/(^|[^\w])(Backcom\.io)\b/.test(v) !== /(^|[^\w])(Backcom\.io)\b/.test(e)) err(file, k, 'Backcom.io mentioned differently from English');
    if (/ {2,}|\s{3,}/.test(v) && !/\s{3,}/.test(e)) warn(file, k, 'unusual whitespace');
  }
}
console.log(`${lang}: ${checked} strings checked, ${errors} error(s), ${warnings} warning(s)`);
process.exit(errors ? 1 : 0);
