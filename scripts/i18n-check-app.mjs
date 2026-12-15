// Validates the translated catalogues of the user app and the admin panel against English.
//   node scripts/i18n-check-app.mjs <lang> [<lang> ...] [--only=app|admin] [--strict]
// For every language it reads src/data/<lang>/app-ui.json and src/data/<lang>/admin-ui.json (both required unless --only) and
// compares them with src/data/en/app-ui.json / admin-ui.json:
//   ERROR  missing or extra key, value is not a non-empty string, a {{placeholder}} (app) / {n} placeholder (admin) added, lost or
//          renamed, HTML tags / attributes (other than alt title aria-label placeholder text and internal hrefs) changed,
//          a newline count / markup character set that differs (<br>, **bold**), Latin brand names dropped.
//   WARN   value identical to English for a long string (> 25 % of strings with more than 3 words = left untranslated),
//          digits / numbers that are not in the English text, a link still pointing to /en/ or /vi/.
// Exit code 1 when any ERROR was found (--strict: also on WARN). Regenerate the English source with
//   node scripts/i18n-export-app.mjs && node scripts/i18n-export-admin.mjs
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANG_CODES } from '../src/config/langs.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7);
const strict = args.includes('--strict');
const langs = args.filter((a) => !a.startsWith('--'));
if (!langs.length) { console.error('usage: node scripts/i18n-check-app.mjs <lang> [<lang> ...] [--only=app|admin] [--strict]'); process.exit(2); }

const BRANDS = ['BackComTrader', 'BackCom', 'Exness', 'Vantage', 'MetaTrader', 'Telegram', 'WhatsApp', 'Zalo', 'Binance', 'OKX', 'Bybit', 'MT4', 'MT5', 'USDT', 'TRC20', 'BEP20'];
const TEXT_ATTRS = new Set(['alt', 'title', 'aria-label', 'placeholder', 'data-title']);
const TEXT_ATTR_RE = /\s(alt|title|aria-label|placeholder|data-title)="[^"]*"/g;

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const placeholders = (s, kind) => (s.match(kind === 'app' ? /\{\{\s*[\w.]+\s*\}\}/g : /\{\d+\}/g) || []).map((x) => x.replace(/\s+/g, '')).sort();
const tags = (s, lang) => (s.match(/<\/?[a-zA-Z][^>]*>/g) || []).map((t) => t
  .replace(TEXT_ATTR_RE, '')
  .replace(new RegExp(`(href|src|action)="/${lang}(?=[/"?#])`, 'g'), '$1="/en')
  .replace(/\s+/g, ' ').trim());
const nl = (s) => (s.match(/\n/g) || []).length;
const marks = (s) => ((s.match(/\*\*/g) || []).length / 2 | 0) + '|' + (s.match(/`/g) || []).length;
const words = (s) => s.replace(/<[^>]*>/g, ' ').split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
const numbers = (s) => (s.replace(/<[^>]*>/g, ' ').replace(/\{\{[^}]*\}\}|\{\d+\}/g, ' ').match(/\d+(?:[.,]\d+)*/g) || []);

let errorsTotal = 0, warnsTotal = 0;
function check(lang, kind) {
  const label = `${lang}/${kind}-ui.json`;
  const enFile = join(ROOT, 'src/data/en', `${kind}-ui.json`);
  const file = join(ROOT, 'src/data', lang, `${kind}-ui.json`);
  const errors = [], warns = [];
  if (!existsSync(enFile)) { console.error(`${label}: English source ${enFile} is missing (run the export scripts)`); errorsTotal++; return; }
  if (!existsSync(file)) { console.error(`ERROR ${label}: file is missing`); errorsTotal++; return; }
  let en, tr;
  try { en = readJson(enFile); } catch (e) { console.error(`English source is not valid JSON: ${e.message}`); errorsTotal++; return; }
  try { tr = readJson(file); } catch (e) { console.error(`ERROR ${label}: not valid JSON: ${e.message}`); errorsTotal++; return; }
  if (!tr || typeof tr !== 'object' || Array.isArray(tr)) { console.error(`ERROR ${label}: must be a flat { key: text } object`); errorsTotal++; return; }
  const ek = Object.keys(en), tk = new Set(Object.keys(tr));
  for (const k of ek) if (!tk.has(k)) errors.push(`missing key: ${JSON.stringify(k).slice(0, 100)}`);
  for (const k of tk) if (!(k in en)) errors.push(`extra key (not in English): ${JSON.stringify(k).slice(0, 100)}`);
  let long = 0, same = 0;
  for (const k of ek) {
    if (!tk.has(k)) continue;
    const e = en[k], v = tr[k];
    const at = (m) => `${JSON.stringify(k).slice(0, 70)}: ${m}`;
    if (typeof v !== 'string' || !v.trim()) { errors.push(at('value must be a non-empty string')); continue; }
    const pe = placeholders(e, kind).join(' '), pv = placeholders(v, kind).join(' ');
    if (pe !== pv) errors.push(at(`placeholders differ: English [${pe}] vs [${pv}]`));
    const te = tags(e, 'en'), tv = tags(v, lang);
    if (te.join('') !== tv.join('')) errors.push(at(`HTML differs: English [${te.join('')}] vs [${tv.join('')}]`.slice(0, 220)));
    if (nl(e) !== nl(v)) errors.push(at(`line breaks: English ${nl(e)} vs ${nl(v)}`));
    if (marks(e) !== marks(v)) errors.push(at('markup characters (** or `) differ from English'));
    for (const b of BRANDS) if (new RegExp(`(^|[^\\p{L}])${b}([^\\p{L}]|$)`, 'u').test(e.replace(/<[^>]*>/g, ' ')) && !v.includes(b)) { errors.push(at(`brand name "${b}" must stay in Latin`)); break; }
    if (words(e) > 3) { long++; if (v === e) same++; }
    const ne = new Set(numbers(e));
    const extra = numbers(v).filter((n) => !ne.has(n));
    if (extra.length && /\d/.test(e)) warns.push(at(`numbers not in English: ${extra.slice(0, 3).join(', ')}`));
    if (/href="\/(en|vi)\//.test(v) && lang !== 'vi' && lang !== 'en') warns.push(at(`link still points to /${/href="\/(en|vi)\//.exec(v)[1]}/`));
  }
  if (long >= 12 && same / long > 0.25) warns.push(`${same} of ${long} long strings (${Math.round((same / long) * 100)} %) are identical to English: translate them`);
  const show = (arr, tag) => { for (const m of arr.slice(0, 40)) console.log(`  ${tag} ${m}`); if (arr.length > 40) console.log(`  ... ${arr.length - 40} more ${tag}`); };
  console.log(`${label}: ${ek.length} English keys, ${tk.size} keys in the file`);
  show(errors, 'ERROR'); show(warns, 'WARN ');
  errorsTotal += errors.length; warnsTotal += warns.length;
  console.log(errors.length ? `  FAILED (${errors.length} errors, ${warns.length} warnings)` : `  PASSED (${warns.length} warnings)`);
}

for (const lang of langs) {
  if (lang === 'en' || lang === 'vi') { console.error(`${lang} is a reference language: check a new language`); errorsTotal++; continue; }
  if (!LANG_CODES.includes(lang)) { console.error(`${lang} is not in the language registry (src/config/langs.mjs)`); errorsTotal++; continue; }
  if (!only || only === 'app') check(lang, 'app');
  if (!only || only === 'admin') check(lang, 'admin');
}
console.log(errorsTotal ? `\n${errorsTotal} error(s)` : `\nOK${warnsTotal ? ` (${warnsTotal} warning(s))` : ''}`);
process.exit(errorsTotal || (strict && warnsTotal) ? 1 : 0);
