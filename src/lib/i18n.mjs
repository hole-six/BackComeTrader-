// UI-string layer shared by every page module and by the build scripts (owner: I3 "UI strings").
//
//  tr(table, lang)      pick a value out of a { vi, en, ... } table. ANY language code is safe: lang -> en -> vi -> first value
//                       -> '' (never throws, never returns undefined for a non-empty table). `pick` is the same function.
//  uiT(lang)            t(key, vars) over the UI dictionary: src/data/en/ui.json <- src/data/vi/ui.json | src/data/<code>/ui.json
//                       (flat "dotted.key": "string", nested objects are flattened). A key a language does not define falls
//                       back to English, an unknown key gives '' (and is recorded in missingKeys()).
//  uiGroup(lang, 'chrome')  every "chrome.*" entry as a plain { suffix: string } object (merged over English).
//  localizeTree(skel, 'nav', lang)  deep copy of an English skeleton (nav / footer / quick menu ...) with every string leaf replaced
//                       by dict["nav.<path>"] when present. Path segments of array items are STABLE ids (see itemId), not
//                       indexes, so hiding a broker never shifts a key. Link leaves (href ...) of a language without its own
//                       entry are derived from the English one with hrefFor().
//  langView(fn)         object that answers view[lang] for every language code (memoised): the old `STR[lang] || STR.vi` tables
//                       become views without changing a single call site.
//  jsDict(lang)         browser-side dictionary (src/data/<code>/ui-js.json merged over English), see build copy + assets/js/i18n.js.
//
// Rules for the three data files per language (checked by scripts/i18n-check-ui.mjs):
//   src/data/<code>/ui.json     text of the public site chrome / widgets (this module)
//   src/data/<code>/ui-js.json  strings of the browser scripts (assets/js/**), shipped as /assets/i18n/<code>.json
// A key that ends in a LINK property (.href .rel .icon .img ...) is structural: en and vi carry them, translated languages do not.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NEW_LANG_CODES as NEW_REGISTRY_CODES } from '../config/langs.mjs';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const BASE_LANG = 'en';
/** keys whose last segment is one of these are structure (links, markup), never translated */
export const STRUCT_RE = /\.(href|rel|icon|img|logo|target|path|ctaHref|contactHref)$/;

/** 'pt-BR' -> 'pt', anything odd -> 'en'. */
export const normLang = (lang) => {
  const c = String(lang == null ? '' : lang).toLowerCase().split(/[-_]/)[0];
  return /^[a-z]{2,3}$/.test(c) ? c : BASE_LANG;
};

const firstValue = (table) => { for (const k of Object.keys(table)) if (table[k] !== undefined) return table[k]; return undefined; };
const emptyLike = (v) => (Array.isArray(v) ? [] : v && typeof v === 'object' ? {} : '');

/** value of a {vi, en, ...} table for any language; falls back lang -> en -> vi -> first value -> dflt -> '' (or {} / [] by type). */
export function tr(table, lang, dflt) {
  if (table == null) return dflt === undefined ? '' : dflt;
  if (typeof table !== 'object') return table; // a plain string / number is the same in every language
  const c = normLang(lang);
  for (const k of [lang, c, BASE_LANG, 'vi']) { const v = table[k]; if (v !== undefined && v !== null) return v; }
  const v = firstValue(table);
  return v !== undefined ? v : dflt !== undefined ? dflt : '';
}
export const pick = tr;
/** like tr() for tables whose values are objects: guarantees an object back (never undefined). */
export const trObj = (table, lang) => { const v = tr(table, lang, {}); return v && typeof v === 'object' ? v : {}; };

// ---------- dictionaries ----------
function flatten(o, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(o || {})) {
    if (k.startsWith('_')) continue; // "_comment" and friends
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}
const fileCache = new Map();
/** flat dictionary of ONE language file (no fallback). {} when the file does not exist. */
export function readDict(code, file = 'ui.json', root = ROOT) {
  const k = `${root}|${code}|${file}`;
  if (!fileCache.has(k)) {
    const f = `${root}src/data/${code}/${file}`;
    let d = {};
    if (existsSync(f)) { try { d = flatten(JSON.parse(readFileSync(f, 'utf8'))); } catch (e) { console.error(`i18n: cannot read ${f}: ${e.message}`); } }
    fileCache.set(k, d);
  }
  return fileCache.get(k);
}
const dictCache = new Map();
/** merged dictionary for a language: English <- language file. */
export function uiDict(lang, file = 'ui.json') {
  const c = normLang(lang); const k = `${file}|${c}`;
  if (!dictCache.has(k)) dictCache.set(k, c === BASE_LANG ? readDict(BASE_LANG, file) : { ...readDict(BASE_LANG, file), ...readDict(c, file) });
  return dictCache.get(k);
}
export const jsDict = (lang) => uiDict(lang, 'ui-js.json');
/** forget cached dictionaries (tests, watch mode, scripts that write a file and re-read it). */
export const resetI18nCache = () => { fileCache.clear(); dictCache.clear(); groupCache.clear(); viewCache.clear(); };

const missing = new Set();
/** keys asked for that no dictionary knows (build diagnostics). */
export const missingKeys = () => [...missing];
const fill = (s, vars) => (vars ? String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : vars[k])) : s);
/** t(key, vars) for a language. Missing everywhere -> ''. */
export function uiT(lang) {
  const d = uiDict(lang);
  return (key, vars) => { const v = d[key]; if (v === undefined) { missing.add(key); return ''; } return fill(v, vars); };
}
export const ui = (lang, key, vars) => uiT(lang)(key, vars);

const groupCache = new Map();
/** all "prefix.*" entries as { suffix: value } (merged over English). */
export function uiGroup(lang, prefix, file = 'ui.json') {
  const c = normLang(lang); const k = `${file}|${c}|${prefix}`;
  if (!groupCache.has(k)) {
    const d = uiDict(c, file); const p = `${prefix}.`; const o = {};
    for (const key of Object.keys(d)) if (key.startsWith(p)) o[key.slice(p.length)] = d[key];
    groupCache.set(k, o);
  }
  return groupCache.get(k);
}

// ---------- link rewriting for translated languages ----------
/** /en/x -> /<code>/x, /app/x -> /<code>/app/x (English app root), external and other links untouched. vi/en: unchanged. */
export function hrefFor(lang, href) {
  const c = normLang(lang);
  if (c === 'en' || c === 'vi' || typeof href !== 'string') return href;
  if (/^\/en(?=[/?#]|$)/.test(href)) return `/${c}${href.slice(3)}`;
  if (/^\/app(?=[/?#]|$)/.test(href)) return `/${c}${href}`;
  return href;
}
const isLinkKey = (key) => /\.(href|ctaHref|contactHref)$/.test(key);

// ---------- skeleton trees ----------
const slug = (s) => String(s).toLowerCase().replace(/<[^>]*>/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const hrefId = (h) => slug(String(h).replace(/^\/(?:en|vi|[a-z]{2})(?=[/?#]|$)/, '').replace(/^\//, '').replace(/#.*$/, (m) => m.replace('#', '-')));
/** stable id of one array item (English skeleton): key | id | href | label/title/heading | index, made unique among siblings. */
export function itemId(el, i, used) {
  let id = '';
  if (el && typeof el === 'object') {
    id = el.key || el.id || (el.href && hrefId(el.href)) || slug(el.label || el.title || el.heading || el.name || el.k || '');
  }
  id = id || String(i);
  if (used.has(id)) id = `${id}-${i}`;
  used.add(id);
  return id;
}
/**
 * Visit every string leaf of a skeleton: cb(key, value, propName). Arrays of plain strings use the index as id and
 * inherit the property name of their parent.
 */
export function walkTree(node, prefix, cb, prop = '') {
  if (typeof node === 'string') return cb(prefix, node, prop);
  if (Array.isArray(node)) {
    const used = new Set();
    node.forEach((el, i) => walkTree(el, `${prefix}.${el && typeof el === 'object' ? itemId(el, i, used) : i}`, cb, prop));
  } else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) walkTree(v, `${prefix}.${k}`, cb, k);
  }
}
/** deep copy of `skel` with string leaves replaced by dictionary entries (see header). */
export function localizeTree(skel, prefix, lang, file = 'ui.json') {
  const d = uiDict(lang, file); const c = normLang(lang);
  const rec = (node, path) => {
    if (typeof node === 'string') {
      const v = d[path];
      if (v !== undefined && !(c !== 'en' && c !== 'vi' && STRUCT_RE.test(path))) return v;
      return isLinkKey(path) ? hrefFor(c, node) : node;
    }
    if (Array.isArray(node)) {
      const used = new Set();
      return node.map((el, i) => rec(el, `${path}.${el && typeof el === 'object' ? itemId(el, i, used) : i}`));
    }
    if (node && typeof node === 'object') {
      const o = {};
      for (const [k, v] of Object.entries(node)) o[k] = rec(v, `${path}.${k}`);
      return o;
    }
    return node;
  };
  return rec(skel, prefix);
}

// ---------- per-language views ----------
const viewCache = new Map();
/** view[lang] for any language code, memoised per (view, language). The own keys are the two full languages. */
export function langView(build, name = build.name || String(Math.random())) {
  return new Proxy({}, {
    get(_t, prop) {
      if (typeof prop !== 'string') return undefined;
      const code = normLang(prop); const k = `${name}|${code}`;
      if (!viewCache.has(k)) viewCache.set(k, build(code));
      return viewCache.get(k);
    },
    has: () => true,
    ownKeys: () => ['vi', 'en'],
    getOwnPropertyDescriptor: (_t, p) => (p === 'vi' || p === 'en' ? { enumerable: true, configurable: true, value: undefined } : undefined),
  });
}

// ---------- browser dictionaries (assets/js/i18n.js) ----------
// /assets/i18n/<code>.json = the strings a language translated in src/data/<code>/ui-js.json (vi and en keep their text inline in
// the scripts and ship nothing). The URL carries a content hash, which nginx caches immutably (BCT-ASSET-CACHE).
import { createHash } from 'node:crypto';
import { writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
// ui-js.json plus the area files ui-<area>-js.json (ui-brokers-js.json ...): one browser dictionary per language
const jsFilesOf = (code) => { const dir = `${ROOT}src/data/${code}`; return existsSync(dir) ? readdirSync(dir).filter((n) => n === 'ui-js.json' || /^ui-.+-js.json$/.test(n)).sort() : []; };
const jsOwn = (code) => { const o = {}; for (const f of jsFilesOf(code)) for (const [k, v] of Object.entries(readDict(code, f))) if (typeof v === 'string') o[k] = v; return o; };
/** serialised dictionary of one translated language ('' when it has none, or for vi / en). */
export function jsDictJson(lang) {
  const c = normLang(lang);
  if (c === 'vi' || c === 'en') return '';
  const o = jsOwn(c);
  return Object.keys(o).length ? JSON.stringify(o) : '';
}
/** URL of the browser dictionary of a language, '' when it has none. */
export function jsDictHref(lang) {
  const j = jsDictJson(lang);
  return j ? `/assets/i18n/${normLang(lang)}.json?h=${createHash('sha1').update(j).digest('hex').slice(0, 8)}` : '';
}
/** <head> preload + deferred loader script for a language ('' for vi / en / a language without ui-js.json). Script goes right after core.js. */
export function jsDictTags(lang) {
  const href = jsDictHref(lang);
  return href ? { head: `<link rel="preload" as="fetch" crossorigin="anonymous" href="${href}" data-bc-i18n>`, script: '<script src="/assets/js/i18n.js" defer></script>\n' } : { head: '', script: '' };
}
/** build step: write dist/assets/i18n/<code>.json for every language that has a ui-js.json. Returns the codes written. */
export function writeJsDicts(dist, codes) {
  const out = [];
  for (const c of codes) {
    const j = jsDictJson(c); if (!j) continue;
    mkdirSync(join(dist, 'assets/i18n'), { recursive: true });
    writeFileSync(join(dist, 'assets/i18n', `${c}.json`), j);
    out.push(c);
  }
  return out;
}

// ---------- data loaders: English fallback for languages without their own data file ----------
// every registry language except vi / en (built from src/config/langs.mjs: a new language needs no edit here)
const NEW_CODE_RE = new RegExp(`(?<=[./\\\\])(${NEW_REGISTRY_CODES.join('|')})(?=\\.)`);
/**
 * Path of a per-language data file that exists. A path naming a translated language (".ko.", "/ko.", "pages/ko.hub.json") whose
 * file is missing falls back to the English twin (same path with "en"), so a loader never crashes or yields an empty page.
 * Any other missing file is returned unchanged (the caller's own error / default applies).
 */
export function readableLangFile(file) {
  if (existsSync(file)) return file;
  const alt = file.replace(NEW_CODE_RE, 'en');
  return alt !== file && existsSync(alt) ? alt : file;
}
/** same for a path relative to the repo root: JSON.parse of the (fallback) file, `dflt` when nothing exists. */
export function readLangJson(rel, dflt) {
  const f = readableLangFile(ROOT + rel);
  if (!existsSync(f)) return dflt;
  return JSON.parse(readFileSync(f, 'utf8'));
}
