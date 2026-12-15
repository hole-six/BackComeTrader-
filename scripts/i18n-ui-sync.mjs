#!/usr/bin/env node
// UI-string sync + parity check (public chrome: src/data/<code>/ui.json, browser scripts: src/data/<code>/ui-js.json).
//
//   node scripts/i18n-ui-sync.mjs [lang ...]     check: en <-> vi key parity for both files, en ui.json against the code skeletons
//                                                (nav / footer / featured / v3 / qm), en+vi ui-js.json against the BC.t() call sites
//                                                in assets/js/**; every extra <lang> is checked for key coverage against en.
//                                                Exit code 1 on any error. Warnings (missing translations) do not fail.
//   node scripts/i18n-ui-sync.mjs --write-js     regenerate src/data/{en,vi}/ui-js.json from the call sites (BC.t / site-auth / announce)
//   node scripts/i18n-ui-sync.mjs --write-en     rewrite the skeleton-backed en values of ui.json from the code (after editing nav-data.mjs / ui-tables.mjs)
//
// Where the English text lives:
//   ui.json  chrome.* (header / footer / widgets strings): ONLY in src/data/en/ui.json (src/layout/ui-tables.mjs reads it).
//            nav.* footer.* featured.* v3.* qm.*: the English skeleton in src/layout/nav-data.mjs / ui-tables.mjs holds the structure,
//            links and English default; ui.json carries the same text (checked here) and every other language's text.
//   ui-js.json  generated from the inline vi/en text of the scripts (assets/js/core.js BC.t calls, site-auth.js, announce.js).
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const langs = args.filter((a) => !a.startsWith('--'));
const { walkTree, STRUCT_RE } = await import(pathToFileURL(join(ROOT, 'src/lib/i18n.mjs')).href);

const readFlat = (code, file) => {
  const f = join(ROOT, 'src/data', code, file);
  if (!existsSync(f)) return null;
  const out = {};
  (function rec(o, p) { for (const [k, v] of Object.entries(o)) { if (k.startsWith('_')) continue; const key = p ? `${p}.${k}` : k; if (v && typeof v === 'object' && !Array.isArray(v)) rec(v, key); else out[key] = v; } })(JSON.parse(readFileSync(f, 'utf8')), '');
  return out;
};
let errors = 0, warnings = 0;
const err = (m) => { errors++; console.log('ERROR ' + m); };
const warn = (m) => { warnings++; console.log('warn  ' + m); };

// ---------- ui-js.json extraction from the scripts ----------
const lit = (s) => new Function(`return ${s}`)();
const STRLIT = String.raw`('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")`;
function jsFiles(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return /^(admin|app)$/.test(n) ? [] : jsFiles(p); // I4 owns assets/js/admin and /app
    return n.endsWith('.js') ? [p] : [];
  });
}
export function extractJs() {
  const en = {}, vi = {};
  const add = (k, v, e, where) => { if (k in en && (en[k] !== e || vi[k] !== v)) err(`${where}: key "${k}" is defined twice with different text`); en[k] = e; vi[k] = v; };
  for (const f of jsFiles(join(ROOT, 'assets/js'))) {
    const src = readFileSync(f, 'utf8'); const rel = f.slice(ROOT.length + 1).replace(/\\/g, '/');
    for (const m of src.matchAll(new RegExp(String.raw`BC\.t\(\s*'([\w.-]+)'\s*,\s*${STRLIT}\s*,\s*${STRLIT}`, 'g'))) add(m[1], lit(m[2]), lit(m[3]), rel);
    if (rel === 'assets/js/site-auth.js') { // rows ['name', vi, en] under the `L` getters
      const blk = src.slice(src.indexOf('var L = {}'), src.indexOf('var P = '));
      for (const m of blk.matchAll(new RegExp(String.raw`\[\s*'(\w+)'\s*,\s*${STRLIT}\s*,\s*${STRLIT}\s*\]`, 'g'))) add(`auth.${m[1]}`, lit(m[2]), lit(m[3]), rel);
    }
    if (rel === 'assets/js/announce.js') { // STR = { vi: {...}, en: {...} }
      const a = src.indexOf('var STR = {'); const b = src.indexOf('\n  };', a);
      const t = lit(src.slice(a + 'var STR = '.length, b + 4));
      for (const k of Object.keys(t.en)) add(`announce.${k}`, t.vi[k], t.en[k], rel);
    }
  }
  return { en, vi };
}
const writeJson = (code, file, o) => writeFileSync(join(ROOT, 'src/data', code, file), JSON.stringify(o, null, 1) + '\n');

// area browser dictionaries ui-<area>-js.json (ui-brokers-js.json ...): their keys are not written to ui-js.json
const areaJs = () => { const a = { en: {}, vi: {} }; for (const n of readdirSync(join(ROOT, 'src/data/en')).filter((f) => /^ui-.+-js.json$/.test(f))) { Object.assign(a.en, readFlat('en', n) || {}); Object.assign(a.vi, readFlat('vi', n) || {}); } return a; };

if (flag('--write-js')) {
  const { en, vi } = extractJs();
  const own = areaJs(); for (const k of Object.keys(own.en)) { delete en[k]; delete vi[k]; }
  writeJson('en', 'ui-js.json', en); writeJson('vi', 'ui-js.json', vi);
  console.log(`wrote src/data/{en,vi}/ui-js.json: ${Object.keys(en).length} keys`);
  process.exit(errors ? 1 : 0);
}

// ---------- skeleton-backed keys of ui.json ----------
async function skeletonValues() {
  const nav = await import(pathToFileURL(join(ROOT, 'src/layout/nav-data.mjs')).href);
  const tabs = await import(pathToFileURL(join(ROOT, 'src/layout/ui-tables.mjs')).href);
  const out = {};
  const grab = (skel, prefix) => walkTree(skel, prefix, (key, val) => { out[key] = val; });
  grab(nav.NAV_SKELETON, 'nav'); grab(nav.FOOTER_SKELETON, 'footer'); grab(nav.FEATURED_SKELETON, 'featured');
  out['featured.label'] = nav.FEATURED_LABEL_SKELETON;
  grab(tabs.V3_SKELETON, 'v3'); grab(tabs.QM_KEYS, 'qm');
  return out;
}
const SKEL_RE = /^(nav|footer|featured|v3|qm)\./;

const en = readFlat('en', 'ui.json'), vi = readFlat('vi', 'ui.json');
if (!en || !vi) { err('src/data/en/ui.json and src/data/vi/ui.json must both exist'); process.exit(1); }

if (flag('--write-en')) {
  const sk = await skeletonValues(); let n = 0;
  for (const k of Object.keys(en)) if (SKEL_RE.test(k) && k in sk && en[k] !== sk[k]) { en[k] = sk[k]; n++; }
  writeJson('en', 'ui.json', en); console.log(`rewrote ${n} en values from the code skeletons`);
  process.exit(0);
}

// 1. en <-> vi parity
function parity(a, b, na, nb, file) {
  const ka = Object.keys(a), kb = new Set(Object.keys(b));
  for (const k of ka) if (!kb.has(k)) err(`${file}: key "${k}" is in ${na} but not in ${nb}`);
  for (const k of kb) if (!(k in a)) err(`${file}: key "${k}" is in ${nb} but not in ${na}`);
  for (const [k, v] of Object.entries(a)) if (typeof v !== 'string') err(`${file} ${na}: "${k}" is not a string`);
  for (const [k, v] of Object.entries(b)) if (typeof v !== 'string') err(`${file} ${nb}: "${k}" is not a string`);
}
parity(en, vi, 'en', 'vi', 'ui.json');
const enJs = readFlat('en', 'ui-js.json') || {}, viJs = readFlat('vi', 'ui-js.json') || {};
parity(enJs, viJs, 'en', 'vi', 'ui-js.json');
// area dictionaries (src/data/{en,vi}/ui-<area>.json and ui-<area>-js.json: home, brokers, tools ...): en <-> vi key parity
for (const file of readdirSync(join(ROOT, 'src/data/en')).filter((n) => /^ui-.+.json$/.test(n) && n !== 'ui-js.json')) {
  const a = readFlat('en', file), b = readFlat('vi', file);
  if (!b) { err(`${file}: src/data/vi/${file} is missing`); continue; }
  // ui-misc.json: the blog category slugs differ per language (vi "kien-thuc" / en "knowledge"), so blog.cat.<slug>.* and blog.meta.cat.<slug>.* are per-language sets
  const own = file === 'ui-misc.json' ? /^blog\.(cat|meta\.cat)\./ : null;
  const pick = (o) => (own ? Object.fromEntries(Object.entries(o).filter(([k]) => !own.test(k))) : o);
  parity(pick(a), pick(b), 'en', 'vi', file);
}

// 2. en ui.json vs the code skeletons
const sk = await skeletonValues();
for (const k of Object.keys(en)) if (SKEL_RE.test(k)) {
  if (!(k in sk)) err(`ui.json: "${k}" has no counterpart in the code skeleton (stale key?)`);
  else if (!STRUCT_RE.test(k) && sk[k] !== en[k]) err(`ui.json: en text of "${k}" differs from the code skeleton (run --write-en or fix the skeleton)`);
}
for (const k of Object.keys(sk)) if (!(k in en) && /\.(label|title|desc|heading|text|sr|intro|copyright|logoAlt|menuLabel)$/.test(k) && sk[k] && !/\.socials\.|\.links\.[^.]+\.label$/.test(k)) warn(`ui.json: skeleton text "${k}" is not in en ui.json (it is not translatable)`);

// 3. ui-js.json vs the call sites
const code = extractJs();
const own = areaJs();
for (const k of Object.keys(code.en)) {
  if (k in own.en) { if (own.en[k] !== code.en[k] || own.vi[k] !== code.vi[k]) err(`area ui-*-js.json: text of "${k}" differs from the call site`); continue; }
  if (!(k in enJs)) err(`ui-js.json: call site key "${k}" missing in en (run --write-js)`);
  else if (enJs[k] !== code.en[k] || viJs[k] !== code.vi[k]) err(`ui-js.json: text of "${k}" differs from the call site (run --write-js)`);
}
for (const k of Object.keys(enJs)) if (!(k in code.en)) err(`ui-js.json: key "${k}" is not used by any script (stale; run --write-js)`);
for (const k of Object.keys(own.en)) if (!(k in code.en)) warn(`area ui-*-js.json: key "${k}" has no BC.t call site in assets/js`);

// 4. requested languages: coverage against en (the strict content check is scripts/i18n-check-ui.mjs)
for (const l of langs) {
  for (const [file, base] of [['ui.json', en], ['ui-js.json', enJs]]) {
    const o = readFlat(l, file);
    if (!o) { warn(`${l}: no ${file}`); continue; }
    const need = Object.keys(base).filter((k) => !STRUCT_RE.test(k));
    const miss = need.filter((k) => !(k in o)); const extra = Object.keys(o).filter((k) => !(k in base));
    console.log(`${l}/${file}: ${need.length - miss.length}/${need.length} keys${miss.length ? `, missing ${miss.length} (e.g. ${miss.slice(0, 3).join(', ')})` : ''}${extra.length ? `, UNKNOWN ${extra.length} (e.g. ${extra.slice(0, 3).join(', ')})` : ''}`);
    if (extra.length) errors++;
  }
}
console.log(`ui.json: ${Object.keys(en).length} keys (${Object.keys(en).filter((k) => !STRUCT_RE.test(k)).length} translatable), ui-js.json: ${Object.keys(enJs).length} keys; en/vi parity ${errors ? 'FAILED' : 'ok'}; ${errors} error(s), ${warnings} warning(s)`);
process.exit(errors ? 1 : 0);
