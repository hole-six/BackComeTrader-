#!/usr/bin/env node
// restore-source: undo the blunt "Backcom -> BackComTrader" rename that an early draft of the brand rule applied to the
// data/code of the reskin-pages-B area, then re-apply the decided rule (src/config/brand.mjs).
//
// For every "BackComTrader" in a target file, the original token is looked up in the backcom.io captures under
// docs/research (raw HTML/RSC/gz caches) by its normalised text context (letters/digits around it, at 16 / 10 / 7 chars
// per side). When the captures agree on one token ("Backcom", "BackCom", "Backcom.io" …), that token is restored, and
// then brandText/brandHtml decide again: company/site/product uses become BackComTrader, the generic rebate word stays
// exactly as the source wrote it. Occurrences with no match in the captures are our own copy and are left as they are.
//   node scripts/brand/restore-source.mjs [--dry] [--code] [--report=path.json]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { brandHtml, brandText, BRAND } from '../../src/config/brand.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DRY = process.argv.includes('--dry');
const REPORT = (process.argv.find((a) => a.startsWith('--report=')) || '').slice(9);
const T = BRAND.name;

// ------------------------------------------------------------------ normalisation
const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…' };
function decode(s) {
  for (let k = 0; k < 2; k++) {
    s = s.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\\[nrt]/g, ' ').replace(/\\(["'\\/])/g, '$1');
  }
  return s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
}
const TOK_ANY = /BackComTrader|Back[cC]om\.io|BACKCOM\.IO|Back[cC]om(?![a-z])/g;
const norm = (s) => s.replace(TOK_ANY, '§').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}§]+/gu, '');
const stripTags = (s) => s.replace(/<[^<>]*>/g, ' ').replace(/^[^<]*>/, ' ').replace(/<[^>]*$/, ' ');

// context of the token at [i, j) in raw text s (already decoded): attribute value when inside a tag, else visible text
function ctx(s, i, j) {
  const lt = s.lastIndexOf('<', i), gt = s.lastIndexOf('>', i - 1);
  let b, a;
  if (lt > gt && /^<[a-zA-Z]/.test(s.slice(lt, lt + 2))) {
    const q = Math.max(s.lastIndexOf('"', i - 1), s.lastIndexOf("'", i - 1));
    b = s.slice(Math.max(q + 1, i - 300), i);
    const e = s.slice(j, j + 300).search(/["']/);
    a = s.slice(j, e < 0 ? j + 300 : j + e);
  } else {
    b = stripTags(s.slice(Math.max(0, i - 400), i));
    a = stripTags(s.slice(j, j + 400));
  }
  return [norm(b), norm(a)];
}
const LEVELS = [16, 10, 7];
// two-sided keys (both sides must be at least n chars long), then one-sided keys for text at a string boundary
const keys = ([b, a]) => LEVELS.map((n) => (b.length >= n && a.length >= n ? `${n}|${b.slice(-n)}|${a.slice(0, n)}` : null));
const ONE = { min: 3, max: 16 };
const indexKeys = ([b, a]) => {
  const out = keys([b, a]);
  for (let n = ONE.min; n <= ONE.max; n++) { if (a.length >= n) out.push(`A${n}|${a.slice(0, n)}`); if (b.length >= n) out.push(`B${n}|${b.slice(-n)}`); }
  return out;
};
// lookup order for a data occurrence: two-sided 16/10/7; then the side that is cut by the string boundary is ignored
const lookupKeys = ([b, a]) => {
  const out = keys([b, a]);
  const na = Math.min(a.length, ONE.max), nb = Math.min(b.length, ONE.max);
  if (b.length < 7 && na >= ONE.min) out.push(`A${na}|${a.slice(0, na)}`);
  if (a.length < 7 && nb >= ONE.min) out.push(`B${nb}|${b.slice(-nb)}`);
  if (nb >= 12) out.push(`B${nb}|${b.slice(-nb)}`); // after-context replaced by our own markup (CTA blocks …)
  if (na >= 12) out.push(`A${na}|${a.slice(0, na)}`);
  return out;
};

// ------------------------------------------------------------------ index of the captures
const CAPTURE_DIRS = ['T0-foundation', 'T1-home-static', 'T2-brokers-exchanges', 'T3-promos-events', 'T4-tools', 'T5a-content-scraper', 'T5b-blog', 'G1-entity-facts'];
const walk = (d) => { const out = []; if (!fs.existsSync(d)) return out; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (!/^(shots|css|js|chunks|img|images)$/.test(e.name)) out.push(...walk(p)); } else if (/\.(html|txt|json|md|gz|rsc)$/i.test(e.name)) out.push(p); } return out; };
const index = new Map();
let capFiles = 0, capToks = 0;
for (const d of CAPTURE_DIRS) {
  for (const f of walk(path.join(ROOT, 'docs/research', d))) {
    let buf = fs.readFileSync(f);
    if (f.endsWith('.gz')) { try { buf = zlib.gunzipSync(buf); } catch { continue; } }
    if (buf.length > 40e6) continue;
    const raw = buf.toString('utf8');
    if (!/Back[cC]om|BACKCOM\.IO/.test(raw)) continue;
    const s = decode(raw);
    if (s.includes(T)) continue; // a capture of our own rebranded output, not the source
    capFiles++;
    const re = /(?<![\w@./:#-])(?:Back[cC]om\.io|BACKCOM\.IO|Back[cC]om)(?![\w@/-]|\.\w)/g;
    for (let m; (m = re.exec(s));) {
      capToks++;
      for (const k of indexKeys(ctx(s, m.index, m.index + m[0].length))) {
        if (!k) continue;
        let e = index.get(k); if (!e) index.set(k, (e = new Map()));
        e.set(m[0], (e.get(m[0]) || 0) + 1);
      }
    }
  }
}

const cls = (t) => (/.io$/i.test(t) ? 'io' : 'bare');
function lookup(c) {
  for (const k of lookupKeys(c)) {
    if (!k) continue;
    const e = index.get(k);
    if (!e) continue;
    const tot = [...e.values()].reduce((x, y) => x + y, 0);
    const by = {}; for (const [t, n] of e) by[cls(t)] = (by[cls(t)] || 0) + n;
    const [best, bn] = Object.entries(by).sort((x, y) => y[1] - x[1])[0];
    // the exact token: most common spelling in the winning class, preferring mixed case over BACKCOM.IO
    const tok = [...e.entries()].filter(([t]) => cls(t) === best).sort((x, y) => (y[1] - x[1]) || (x[0] === 'BACKCOM.IO') - (y[0] === 'BACKCOM.IO'))[0][0];
    if (bn / tot >= 0.9) return { tok: tok === 'BACKCOM.IO' ? 'Backcom.io' : tok, level: k.split('|')[0] };
    // ambiguous: "Backcom" vs "Backcom.io" at this level -> try a longer level only (we go from long to short), so stop
    return { tok: null, level: k.split('|')[0], ambiguous: Object.fromEntries(e) };
  }
  return { tok: null };
}

// ------------------------------------------------------------------ targets
const ls = (d, re = /\.json$/) => (fs.existsSync(path.join(ROOT, d)) ? fs.readdirSync(path.join(ROOT, d)).filter((f) => re.test(f)).map((f) => path.join(d, f)) : []);
const walkRel = (d, re) => walk(path.join(ROOT, d)).filter((f) => re.test(f)).map((f) => path.relative(ROOT, f));
const JSON_FILES = [
  'src/data/brokers.json',
  ...ls('src/data/tools'), ...ls('src/data/tools/pages'),
  ...walkRel('src/data/library', /\.json$/),
  ...ls('src/data/vi/posts'), ...ls('src/data/en/posts'),
  'src/data/vi/authors.json', 'src/data/en/authors.json', 'src/data/vi/blog-index.json', 'src/data/en/blog-index.json',
  ...ls('src/data/vi/static'), ...ls('src/data/en/static'), ...walkRel('src/data/promos', /\.json$/),
  'src/pages/blog/_taxonomy.json', 'src/pages/blog/_postmeta.json', 'src/pages/blog/_checker-i18n.json',
];
// Page modules only with --code: a module's regexes may list BackComTrader as an alternative on purpose
// (src/pages/brokers/index.mjs), which a context lookup cannot tell from copy. Review the diff after a --code run.
const CODE_FILES = !process.argv.includes('--code') ? [] : ['brokers', 'tools', 'blog', 'chart', 'library', 'home', 'promos', 'system'].flatMap((d) => ls(`src/pages/${d}`, /\.mjs$/));

const stats = { files: 0, changed: 0, occ: 0, restored: {}, unresolved: 0, ambiguous: 0, rebranded: 0 };
const unresolved = [], changes = [];
const isHtml = (s) => /<[a-zA-Z!/][^>]*>/.test(s);

// restore every BackComTrader in string s (decoded text); returns the new string
function restoreStr(s, file) {
  if (!s.includes(T)) return s;
  let out = '', last = 0;
  for (let i = s.indexOf(T); i >= 0; i = s.indexOf(T, i + T.length)) {
    stats.occ++;
    const pre = s.slice(0, i).toLowerCase();
    if (pre.lastIndexOf('<script') > pre.lastIndexOf('</script') || pre.lastIndexOf('<style') > pre.lastIndexOf('</style')) { stats.inScript = (stats.inScript || 0) + 1; continue; }
    const r = lookup(ctx(s, i, i + T.length));
    if (r.tok) { stats.restored[r.tok] = (stats.restored[r.tok] || 0) + 1; out += s.slice(last, i) + r.tok; last = i + T.length; }
    else { if (r.ambiguous) stats.ambiguous++; stats.unresolved++; unresolved.push({ file, ctx: s.slice(Math.max(0, i - 70), i + T.length + 70).replace(/\s+/g, ' '), ambiguous: r.ambiguous }); }
  }
  const restored = out + s.slice(last);
  if (restored === s) return s;
  const re = isHtml(restored) ? brandHtml(restored) : brandText(restored);
  if (changes.length < 4000) changes.push({ file, before: s.length > 400 ? undefined : s, after: re.length > 400 ? undefined : re });
  return re;
}
function mapJson(v, file) {
  if (typeof v === 'string') return restoreStr(v, file);
  if (Array.isArray(v)) return v.map((x) => mapJson(x, file));
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = mapJson(x, file); return o; }
  return v;
}

for (const rel of [...new Set(JSON_FILES)]) {
  const f = path.join(ROOT, rel);
  if (!fs.existsSync(f)) continue;
  const src = fs.readFileSync(f, 'utf8');
  if (!src.includes(T)) continue;
  stats.files++;
  // replace inside JSON string literals only, preserving the file's formatting byte for byte elsewhere
  const out = src.replace(/"(?:[^"\\]|\\.)*"/g, (lit) => {
    if (!lit.includes(T)) return lit;
    const v = JSON.parse(lit); const w = restoreStr(v, rel);
    if (w === v) return lit;
    // keep the literal's escaping style (non-ASCII kept raw, like the source files)
    return JSON.stringify(w);
  });
  JSON.parse(out); // must stay valid
  if (out !== src) { stats.changed++; if (!DRY) fs.writeFileSync(f, out); }
}
// code: template/string text in page modules (raw source; JS escapes are left as they are)
for (const rel of CODE_FILES) {
  const f = path.join(ROOT, rel);
  const src = fs.readFileSync(f, 'utf8');
  if (!src.includes(T)) continue;
  stats.files++;
  // line by line so brandText sees the line, never the whole module; lines marked brand:keep are skipped
  const out = src.split('\n').map((line) => (line.includes(T) && !/brand:keep/.test(line) ? restoreStr(line, rel) : line)).join('\n');
  if (out !== src) { stats.changed++; if (!DRY) fs.writeFileSync(f, out); }
}

console.log(`captures: ${capFiles} files, ${capToks} legacy tokens, ${index.size} keys`);
console.log(JSON.stringify(stats));
if (REPORT) fs.writeFileSync(REPORT, JSON.stringify({ stats, unresolved, changes }, null, 1));
