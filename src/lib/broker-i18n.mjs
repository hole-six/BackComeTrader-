// Broker-area copy (owner: i18n extraction agent X2 "brokers"). The text of every language lives in src/data/<code>/ui-brokers.json
// (flat "dotted.key": "text with {placeholders}"); a language without that file shows the English text (src/lib/i18n.mjs uiDict).
//   bt(lang)               t(key, vars) -> string ('' + a recorded missing key when no language knows it)
//   plural(n)              'one' | 'other' suffix for keys such as r.licUnit.one / r.licUnit.other
//   joinNames(names, t)    "A, B and C" with the list separators / "and" of the language (keys list.sep, list.last)
// Browser strings of the broker pages are in ui-brokers-js.json (keys "brokers.*", see assets/js/pages/brokers.js, broker-live.js).
import { uiDict } from './i18n.mjs';

export const BROKERS_DICT = 'ui-brokers.json';
const missing = new Set();
/** keys asked for that no dictionary knows (diagnostics) */
export const missingBrokerKeys = () => [...missing];
const fill = (s, vars) => (vars ? String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : vars[k])) : s);

export function bt(lang) {
  const d = uiDict(lang, BROKERS_DICT);
  return (key, vars) => {
    const v = d[key];
    if (v === undefined) { missing.add(key); return ''; }
    return fill(v, vars);
  };
}
export const plural = (n) => (n === 1 ? 'one' : 'other');
/** names joined the way the language writes a list: [] -> '', [a] -> a, [a, b] -> "a and b", [a, b, c] -> "a, b and c" */
export function joinNames(names, t) {
  if (names.length < 2) return names.join('');
  return t('list.last', { init: names.slice(0, -1).join(t('list.sep')), last: names[names.length - 1] });
}
