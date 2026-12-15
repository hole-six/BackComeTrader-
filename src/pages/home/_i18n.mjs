// Copy of the home page and of the shared static pages (home-v3 / home / static / _shared / chrome-routes), read from
// src/data/<code>/ui-home.json (flat "dotted.key": "text"; vi + en are complete, every other language overlays the keys it
// translated and falls back to English, see src/lib/i18n.mjs). Not a page module: the default export returns no pages.
//   homeT(lang)            t(key, vars) -> text, '{name}' placeholders filled from vars, unknown key -> ''
//   homeTree(lang, 'v3')   every "v3.*" entry as a nested object (numeric path segments become arrays)
//   homeView('v3')         langView over homeTree: view[lang] works for any language code (memoised)
// Structural values (hrefs, icons, ids, which items are flagged "New") stay in the page modules, not in the dictionary.
import { uiDict, langView, normLang } from '../../lib/i18n.mjs';

export const HOME_FILE = 'ui-home.json';
export default async () => [];

export const fill = (s, vars) => (vars ? String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : vars[k])) : s);
export const homeDict = (lang) => uiDict(lang, HOME_FILE);
/** t(key, vars) over ui-home.json (English under every other language). */
export function homeT(lang) {
  const d = homeDict(lang);
  return (key, vars) => { const v = d[key]; return v === undefined ? '' : fill(v, vars); };
}
const isIdx = (k) => /^\d+$/.test(k);
const arrayify = (o) => {
  if (o && typeof o === 'object') {
    for (const k of Object.keys(o)) o[k] = arrayify(o[k]);
    const ks = Object.keys(o);
    if (ks.length && ks.every(isIdx)) return ks.sort((a, b) => a - b).map((k) => o[k]);
  }
  return o;
};
/** "prefix.a.b.0" ... -> { a: { b: [..] } } (English merged under the language). */
export function homeTree(lang, prefix) {
  const d = homeDict(lang); const p = `${prefix}.`; const root = {};
  for (const key of Object.keys(d)) {
    if (!key.startsWith(p)) continue;
    const parts = key.slice(p.length).split('.'); let o = root;
    parts.forEach((seg, i) => { if (i === parts.length - 1) o[seg] = d[key]; else o = (o[seg] = o[seg] && typeof o[seg] === 'object' ? o[seg] : {}); });
  }
  return arrayify(root);
}
export const homeView = (prefix, name = `home:${prefix}`) => langView((lang) => homeTree(lang, prefix), name);
export { normLang };
