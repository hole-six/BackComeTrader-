#!/usr/bin/env node
// Regenerates the translator catalogues of the broker pages (reference files, English = source of truth):
//   src/data/en/brokers-ui.json   what a language must translate  (flat "key": "English text", HTML allowed)
//   src/data/vi/brokers-ui.json   the Vietnamese wording of the same keys, for terminology reference only (not every key has one)
// A new language ships src/data/<code>/brokers-ui.json with a subset of these keys (missing key = English), see
// src/lib/broker-data.mjs for how the build puts it on top of the English page data, and docs/i18n-inventory.md section 4.
//
// Keys:   "<slug>:i18n.<path>"  leaf of brokers.json brokers[slug].i18n.en   (name, h1, chips, offer, specs, steps, faq ...)
//         "<slug>:hub.<path>"   leaf of brokers[slug].hub.en                  (type, tier labels, payout wording, hq)
//         "t:<hash>"            one piece of text of the BUILT English pages (the real builder is run, so generated text is
//                               included): paragraphs, headings, list items, cells, button text, alt/title/aria-label/placeholder,
//                               page title + description, wording strings of the calculators / tables (page islands).
// Numbers, urls, ids, codes, flags and enum keys are never exported. Texts already covered by a "<slug>:..." value are not repeated.
//
// usage: node scripts/i18n-export-brokers.mjs [--all] [--check]
//   (default: the supported venues only, src/config/brokers.mjs; --all: every venue in brokers.json, hidden pages' structured data too)
//   --check: write nothing, exit 1 when the committed files differ from what the current data + builder produce.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { SUPPORTED } from '../src/config/brokers.mjs';
import { scanHtml, keyOf, mapI18n, mapHub, mapIslands, coverTexts, EN_FILE, VI_FILE } from '../src/lib/broker-data.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const all = process.argv.includes('--all'), check = process.argv.includes('--check');
const data = JSON.parse(readFileSync(join(ROOT, 'src/data/brokers.json'), 'utf8'));
const slugs = Object.keys(data.brokers).filter((s) => all || SUPPORTED.includes(s)).sort((a, b) => (SUPPORTED.includes(b) - SUPPORTED.includes(a)) || 0);

// 1. run the real page builder once, in capture mode (vi + en pages after composition, before translation)
const work = join(ROOT, '.i18n-work');
mkdirSync(work, { recursive: true });
const capFile = join(work, '_brokers-capture.json'), outDir = '.i18n-work/_brokers-dist';
const r = spawnSync(process.execPath, ['build.mjs', '--only=brokers'], { cwd: ROOT, env: { ...process.env, BUILD_OUT: outDir, BC_BROKERS_EXPORT: capFile }, encoding: 'utf8' });
if (r.status !== 0 || !existsSync(capFile)) { console.error(r.stdout, r.stderr); console.error('broker build failed'); process.exit(1); }
const cap = JSON.parse(readFileSync(capFile, 'utf8'));
rmSync(capFile, { force: true }); rmSync(join(ROOT, outDir), { recursive: true, force: true });

const getPath = (obj, path) => path.match(/[^.[\]]+/g).reduce((o, k) => (o == null ? o : o[k]), obj);
const en = {}, vi = {};
// 2. structured data: brokers[slug].i18n / .hub
for (const slug of slugs) {
  const b = data.brokers[slug];
  for (const [side, map] of [['i18n', mapI18n], ['hub', mapHub]]) {
    if (!b[side] || !b[side].en) continue;
    map(b[side].en, (path, v) => {
      const key = `${slug}:${side}.${path}`; en[key] = v;
      const w = b[side].vi && getPath(b[side].vi, path);
      if (typeof w === 'string') vi[key] = w;
    });
  }
}
// 3. built pages: pieces of text not already covered by a path key
const cover = coverTexts(en);
const byKey = new Map(); // t:key -> english text (collision guard)
const add = (text, viText) => {
  if (cover.has(text)) return;
  const k = keyOf(text);
  if (byKey.has(k) && byKey.get(k) !== text) throw new Error(`hash collision ${k}: ${byKey.get(k)} / ${text}`);
  if (byKey.has(k)) return;
  byKey.set(k, text); en[k] = text; if (typeof viText === 'string') vi[k] = viText;
};
for (const url of Object.keys(cap).filter((u) => u.startsWith('/en/'))) {
  const e = cap[url], v = cap['/vi' + url.slice(3)];
  add(e.head.title, v && v.head.title); add(e.head.description, v && v.head.description);
  for (const it of scanHtml(e.body)) add(it.text);
  if (e.islands) mapIslands(e.islands, (path, text) => add(text, v && v.islands && typeof getPath(v.islands, path) === 'string' ? getPath(v.islands, path) : undefined));
}
// "t:" pieces whose English text a path key covers were skipped above; drop vi pieces equal to their English text
for (const k of Object.keys(vi)) if (vi[k] === en[k] && /\s/.test(en[k] || '')) delete vi[k];

const ser = (o) => JSON.stringify(o, null, 1) + '\n';
let stale = 0;
for (const [file, obj] of [[EN_FILE, en], [VI_FILE, vi]]) {
  const f = join(ROOT, file);
  if (check) { if (!existsSync(f) || readFileSync(f, 'utf8') !== ser(obj)) { console.error(`stale: ${file}`); stale++; } continue; }
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, ser(obj));
}
const nPath = Object.keys(en).filter((k) => !k.startsWith('t:')).length, nT = Object.keys(en).length - nPath;
const kb = (o) => (Buffer.byteLength(Object.values(o).join('')) / 1024).toFixed(0);
console.log(`${check ? 'checked' : 'wrote'} brokers-ui: en ${Object.keys(en).length} keys (${nPath} structured for ${slugs.length} venue(s) + ${nT} page pieces), ${kb(en)} KB of text; vi ${Object.keys(vi).length} keys`);
if (stale) process.exit(1);
