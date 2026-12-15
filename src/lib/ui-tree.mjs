// Nested view over a flat area dictionary (src/data/<code>/ui-<area>.json, see src/lib/i18n.mjs): the old inline tables
// ({ vi: {...}, en: {...} }) become uiTree(lang, 'prefix', 'ui-<area>.json') without touching the call sites that read s.title / s.rows[2].
//   - keys "prefix.a.b.c" -> { a: { b: { c } } }; sibling keys that are all integers ("rows.0", "rows.1") -> an array
//   - function-valued old entries become templates: tpl(str, { n: 3 }) fills "{n}" (unknown placeholders stay as written)
//   - any language code is safe: English fills every key the language file does not have (uiDict semantics)
import { uiDict, normLang } from './i18n.mjs';

export const tpl = (s, vars) => (vars ? String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : vars[k])) : String(s));

const arrify = (o) => {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return o;
  for (const k of Object.keys(o)) o[k] = arrify(o[k]);
  const ks = Object.keys(o);
  if (ks.length && ks.every((k) => /^\d+$/.test(k))) return ks.sort((a, b) => a - b).map((k) => o[k]);
  return o;
};
const cache = new Map();
/** nested { ... } of every "prefix.*" entry (merged over English). A shared object per (lang, prefix, file): do not mutate it. */
export function uiTree(lang, prefix, file = 'ui-misc.json') {
  const c = normLang(lang); const ck = `${file}|${c}|${prefix}`;
  if (!cache.has(ck)) {
    const d = uiDict(c, file); const p = prefix ? `${prefix}.` : ''; const root = {};
    for (const key of Object.keys(d)) {
      if (p && !key.startsWith(p)) continue;
      const parts = key.slice(p.length).split('.'); let o = root;
      for (let i = 0; i < parts.length - 1; i++) o = (o[parts[i]] && typeof o[parts[i]] === 'object') ? o[parts[i]] : (o[parts[i]] = {});
      o[parts[parts.length - 1]] = d[key];
    }
    cache.set(ck, arrify(root));
  }
  return cache.get(ck);
}
/** one string of an area dictionary ('' when unknown), optional {placeholders}. */
export const uiStr = (lang, key, vars, file = 'ui-misc.json') => { const v = uiDict(lang, file)[key]; return v === undefined ? '' : tpl(v, vars); };
