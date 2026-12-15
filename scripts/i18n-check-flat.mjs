// Generic checker of a translated file against its English source: same keys, placeholders, HTML skeleton, brand names.
//   node scripts/i18n-check-flat.mjs <code> <file> [<file> ...] [--strict]
// <file> is one of
//   promos-ui.json            src/data/<code>/promos-ui.json   vs src/data/en/promos-ui.json         (flat { "file:path": "text" })
//   <name>.json               any other flat catalogue src/data/en/<name>.json (same layout)
//   promos-lucky-draw.html    src/data/<code>/promos-lucky-draw.html vs src/data/en/... (HTML fragment: tags, attributes, links, numbers)
//   tools/messages | tools/account | tools/candlestick     src/data/tools/<name>.<code>.json vs <name>.en.json   (nested JSON)
//   tools/pages/<name>        src/data/tools/pages/<code>.<name>.json vs en.<name>.json                   (hub account candlestick econcal feargreed lotsize sessions)
// ERROR (exit 1): file missing / not valid JSON, missing or extra key (or JSON path), value type changed, empty value, {placeholder} / %s added,
//   lost or renamed, HTML tags / attributes (other than alt title aria-label placeholder text and internal hrefs) changed, line breaks or
//   markup characters (** `) changed, a Latin brand name dropped, <code>/<lang> unknown.
// WARN: value identical to English for a long string (> 25 % of the strings with more than 3 words = left untranslated), numbers that are
//   not in the English text, a link still pointing to /en/ or /vi/, (nested files) a structural value (id, url, css, number ...) changed.
// Regenerate the English source of the promos catalogue with: node scripts/i18n-export-promos.mjs
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANG_CODES } from '../src/config/langs.mjs';
import { isTranslatable, BRANDS, tags, placeholders, words, numbers, hasBrand } from './lib/i18n-flat.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const strict = args.includes('--strict');
const pos = args.filter((a) => !a.startsWith('--'));
const [lang, ...files] = pos;
if (!lang || !files.length) { console.error('usage: node scripts/i18n-check-flat.mjs <code> <file> [<file> ...] [--strict]\n  files: promos-ui.json | promos-lucky-draw.html | tools/messages | tools/account | tools/candlestick | tools/pages/<name>'); process.exit(2); }
if (lang === 'en' || lang === 'vi' || !LANG_CODES.includes(lang)) { console.error(`${lang}: not a translated language code of src/config/langs.mjs`); process.exit(2); }

const nl = (s) => (s.match(/\n/g) || []).length;
const marks = (s) => ((s.match(/\*\*/g) || []).length / 2 | 0) + '|' + (s.match(/`/g) || []).length;
const show = (arr, tag) => { for (const m of arr.slice(0, 40)) console.log(`  ${tag} ${m}`); if (arr.length > 40) console.log(`  ... ${arr.length - 40} more ${tag}`); };

function resolve(f) {
  if (f.endsWith('.html')) return { kind: 'html', en: join(ROOT, 'src/data/en', f), tr: join(ROOT, 'src/data', lang, f), label: `${lang}/${f}` };
  if (f.startsWith('tools/pages/')) { const n = f.slice(12); return { kind: 'nested', en: join(ROOT, `src/data/tools/pages/en.${n}.json`), tr: join(ROOT, `src/data/tools/pages/${lang}.${n}.json`), label: `tools/pages/${lang}.${n}.json` }; }
  if (f.startsWith('tools/')) { const n = f.slice(6); return { kind: 'nested', en: join(ROOT, `src/data/tools/${n}.en.json`), tr: join(ROOT, `src/data/tools/${n}.${lang}.json`), label: `tools/${n}.${lang}.json` }; }
  const name = f.endsWith('.json') ? f : `${f}.json`;
  return { kind: 'flat', en: join(ROOT, 'src/data/en', name), tr: join(ROOT, 'src/data', lang, name), label: `${lang}/${name}` };
}

/** the text rules shared by every kind. e / v = English / translated string, at = message prefixer. Returns nothing, pushes to errors / warns. */
function compareText(e, v, at, errors, warns, stat) {
  const pe = placeholders(e).join(' '), pv = placeholders(v).join(' ');
  if (pe !== pv) errors.push(at(`placeholders differ: English [${pe}] vs [${pv}]`));
  const te = tags(e, 'en'), tv = tags(v, lang);
  if (te.join('') !== tv.join('')) errors.push(at(`HTML differs: English [${te.join('')}] vs [${tv.join('')}]`.slice(0, 240)));
  if (nl(e) !== nl(v)) errors.push(at(`line breaks: English ${nl(e)} vs ${nl(v)}`));
  if (marks(e) !== marks(v)) errors.push(at('markup characters (** or `) differ from English'));
  const plain = e.replace(/<[^>]*>/g, ' ');
  for (const b of BRANDS) if (hasBrand(plain, b) && !hasBrand(v.replace(/<[^>]*>/g, ' '), b)) { errors.push(at(`brand name "${b}" must stay in Latin`)); break; }
  if (words(e) > 3) { stat.long++; if (v === e) stat.same++; }
  const ne = new Set(numbers(e));
  const extra = numbers(v).filter((n) => !ne.has(n));
  if (extra.length && /\d/.test(e)) warns.push(at(`numbers not in English: ${extra.slice(0, 3).join(', ')}`));
  if (/(href|src)="\/(en|vi)\//.test(v)) warns.push(at(`link still points to /${/(?:href|src)="\/(en|vi)\//.exec(v)[1]}/`));
}

function finish(label, errors, warns, stat, nEn, nTr) {
  if (stat.long >= 12 && stat.same / stat.long > 0.25) warns.push(`${stat.same} of ${stat.long} long strings (${Math.round((stat.same / stat.long) * 100)} %) are identical to English: translate them`);
  console.log(`${label}: ${nEn} English entries, ${nTr} in the file`);
  show(errors, 'ERROR'); show(warns, 'WARN ');
  console.log(errors.length ? `  FAILED (${errors.length} errors, ${warns.length} warnings)` : `  PASSED (${warns.length} warnings)`);
  return [errors.length, warns.length];
}

const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));
const flatNested = (o) => { const m = new Map(); const rec = (n, p) => { if (Array.isArray(n)) { m.set(p + '#len', n.length); n.forEach((x, i) => rec(x, `${p}.${i}`)); } else if (n && typeof n === 'object') { for (const [k, v] of Object.entries(n)) rec(v, p ? `${p}.${k}` : k); } else m.set(p, n); }; rec(o, ''); return m; };

let errT = 0, warnT = 0;
for (const f of files) {
  const r = resolve(f);
  const errors = [], warns = [], stat = { long: 0, same: 0 };
  if (!existsSync(r.en)) { console.error(`${r.label}: English source ${r.en} is missing`); errT++; continue; }
  if (!existsSync(r.tr)) { console.error(`ERROR ${r.label}: file is missing (${r.tr})`); errT++; continue; }

  if (r.kind === 'html') {
    const e = readFileSync(r.en, 'utf8'), v = readFileSync(r.tr, 'utf8');
    if (!v.trim()) { console.error(`ERROR ${r.label}: empty`); errT++; continue; }
    compareText(e, v, (m) => m, errors, warns, stat);
    const [a, b] = [tags(e, 'en'), tags(v, lang)];
    if (a.length !== b.length) errors.push(`tag count: English ${a.length} vs ${b.length}`);
    else { const i = a.findIndex((t, j) => t !== b[j]); if (i >= 0) errors.push(`first different tag #${i}: English [${a[i]}] vs [${b[i]}]`.slice(0, 240)); }
    const [x, y] = finish(r.label, errors, warns, { long: 0, same: 0 }, a.length + ' tags', b.length + ' tags'); errT += x; warnT += y; continue;
  }

  let en, tr;
  try { en = readJson(r.en); } catch (e) { console.error(`English source is not valid JSON: ${e.message}`); errT++; continue; }
  try { tr = readJson(r.tr); } catch (e) { console.error(`ERROR ${r.label}: not valid JSON: ${e.message}`); errT++; continue; }

  if (r.kind === 'flat') {
    if (!tr || typeof tr !== 'object' || Array.isArray(tr)) { console.error(`ERROR ${r.label}: must be a flat { key: text } object`); errT++; continue; }
    const ek = Object.keys(en), tk = new Set(Object.keys(tr));
    for (const k of ek) if (!tk.has(k)) errors.push(`missing key: ${JSON.stringify(k).slice(0, 100)}`);
    for (const k of tk) if (!(k in en)) errors.push(`extra key (not in English): ${JSON.stringify(k).slice(0, 100)}`);
    for (const k of ek) {
      if (!tk.has(k)) continue;
      const e = en[k], v = tr[k];
      const at = (m) => `${JSON.stringify(k).slice(0, 80)}: ${m}`;
      if (typeof v !== 'string' || !v.trim()) { errors.push(at('value must be a non-empty string')); continue; }
      compareText(e, v, at, errors, warns, stat);
    }
    const [x, y] = finish(r.label, errors, warns, stat, ek.length, tk.size); errT += x; warnT += y; continue;
  }

  // nested JSON (tools data): identical shape; text leaves follow the text rules, every other leaf must stay as it is
  const E = flatNested(en), T = flatNested(tr);
  for (const k of E.keys()) if (!T.has(k)) errors.push(`missing: ${k.slice(0, 100)}`);
  for (const k of T.keys()) if (!E.has(k)) errors.push(`extra: ${k.slice(0, 100)}`);
  const linkFix = (s) => s.replace(new RegExp(`^/${lang}(?=[/?#]|$)`), '/en').replace(new RegExp(`^/${lang}/app(?=[/?#]|$)`), '/app');
  for (const [k, e] of E) {
    if (!T.has(k)) continue;
    const v = T.get(k);
    const at = (m) => `${k.slice(0, 80)}: ${m}`;
    if (typeof e !== typeof v) { errors.push(at(`type changed: ${typeof e} -> ${typeof v}`)); continue; }
    if (typeof e !== 'string') { if (e !== v) warns.push(at(`value changed: ${e} -> ${v}`)); continue; }
    const segs = k.split('.');
    if (isTranslatable(segs, e)) {
      if (!v.trim()) { errors.push(at('value must not be empty')); continue; }
      compareText(e, v, at, errors, warns, stat);
    } else if (e !== v && linkFix(v) !== e) warns.push(at(`structural value changed: ${JSON.stringify(e).slice(0, 40)} -> ${JSON.stringify(v).slice(0, 40)}`));
  }
  const [x, y] = finish(r.label, errors, warns, stat, E.size, T.size); errT += x; warnT += y;
}
console.log(errT ? `\n${errT} error(s)` : `\nOK${warnT ? ` (${warnT} warning(s))` : ''}`);
process.exit(errT || (strict && warnT) ? 1 : 0);
