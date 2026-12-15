// Regenerates the reference catalogues of the admin panel: src/data/en/admin-ui.json and src/data/vi/admin-ui.json.
//
// The admin screens write their texts inline as L('<vi>', '<en>') (assets/js/admin/**, src/pages/admin/index.mjs) and keep the
// sidebar labels in assets/js/admin/routes.js. This script scans those calls (no dependencies, see scripts/lib/js-calls.mjs) and
// writes flat maps keyed by the ENGLISH source text:
//     src/data/en/admin-ui.json   { "Save": "Save", ... }                 the key list translators work from
//     src/data/vi/admin-ui.json   { "Save": "Lưu", ... }                  the Vietnamese text of the same key (reference)
//     src/data/<code>/admin-ui.json   { "Save": "<translation>", ... }    one per new language, SAME keys
// A key with {0} {1} placeholders is a template the screens build with ${...}: the runtime matches the finished text against it
// (assets/js/admin/core.js tr()). Keep every {n} of the key in the translation (order may change). Strings the screens build by
// concatenation or computed expressions cannot be keyed and stay English (reported below).
// usage: node scripts/i18n-export-admin.mjs [--stats]
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { calls, withPlaceholders } from './lib/js-calls.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : []; });

const entries = new Map(); // en key -> { vi: Map(viText -> count), where: Set(file) }
const stats = { files: {}, calls: 0, keyed: 0, dynamicKeyed: 0, skipped: 0 };
function add(en, vi, file) {
  if (!en || !String(en).trim()) return;
  // a template with (almost) no fixed text around its {n} would match every string: it cannot be keyed
  if (/\{\d+\}/.test(en) && en.replace(/\{\d+\}/g, '').replace(/[\s.,:;·()\-–—|/]/g, '').length < 2) { stats.skipped++; return; }
  if (!entries.has(en)) entries.set(en, { vi: new Map(), where: new Set() });
  const e = entries.get(en);
  if (vi) e.vi.set(vi, (e.vi.get(vi) || 0) + 1);
  e.where.add(file);
}

/** One L(...) call -> [en key, vi text] or null. `off` = 1 when the call has a leading `lang` argument (SSR helper). */
function fromCall(c, off = 0) {
  const a = c.args.slice(off);
  if (!a.length || a.some((x) => !x)) return null;
  const viA = a[0], enA = a[1] || a[0];
  const map = new Map();
  const en = enA.dynamic ? withPlaceholders(enA, map) : enA.value;
  const vi = viA.dynamic ? withPlaceholders(viA, map) : viA.value;
  if (viA.dynamic && !enA.dynamic) return [en, null]; // key is static, the VI text depends on values: no VI reference
  return [en, vi, enA.dynamic];
}

for (const f of walk(join(ROOT, 'assets/js/admin'))) {
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  const src = readFileSync(f, 'utf8');
  let n = 0;
  for (const c of calls(src, 'L')) {
    stats.calls++;
    const r = fromCall(c);
    if (!r) { stats.skipped++; continue; }
    add(r[0], r[1], rel); n++; stats.keyed++; if (r[2]) stats.dynamicKeyed++;
  }
  stats.files[rel] = n;
}
{
  const f = join(ROOT, 'src/pages/admin/index.mjs');
  const src = readFileSync(f, 'utf8');
  for (const c of calls(src, 'L')) {
    stats.calls++;
    const r = fromCall(c, 1);
    if (!r) { stats.skipped++; continue; }
    add(r[0], r[1], 'src/pages/admin/index.mjs'); stats.keyed++;
  }
}
// sidebar / route labels (VI label -> EN label)
{
  const routes = await import(pathToFileURL(join(ROOT, 'assets/js/admin/routes.js')).href);
  const en = (vi) => routes.EN[vi] || vi;
  const seen = new Set();
  const label = (vi) => { if (vi && !seen.has(vi)) { seen.add(vi); add(en(vi), vi, 'assets/js/admin/routes.js'); stats.keyed++; } };
  for (const g of routes.NAV) { label(g.title); for (const it of g.items) { label(it.name); for (const ch of it.children || []) label(ch.name); } }
  for (const r of routes.ROUTES) label(r.title);
  for (const [vi] of Object.entries(routes.EN)) label(vi);
}

const keys = [...entries.keys()].sort((a, b) => a.localeCompare(b, 'en'));
const mostCommon = (m) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
const out = {
  en: Object.fromEntries(keys.map((k) => [k, k])),
  vi: Object.fromEntries(keys.map((k) => [k, mostCommon(entries.get(k).vi) ?? k])),
};
for (const lang of ['en', 'vi']) {
  const file = join(ROOT, 'src', 'data', lang, 'admin-ui.json');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(out[lang], null, 1) + '\n');
}
const templates = keys.filter((k) => /\{\d+\}/.test(k)).length;
console.log(`admin-ui: ${keys.length} strings (${templates} templates with {n}) from ${stats.keyed} L() calls; ${stats.skipped} calls build their text with an expression and stay English`);
console.log('-> src/data/en/admin-ui.json, src/data/vi/admin-ui.json');
if (process.argv.includes('--stats')) console.log(JSON.stringify(stats, null, 1));
