// BackCom static site generator. Zero dependencies. Output: plain HTML/CSS/JS in dist/.
// Usage: node build.mjs            -> builds everything into dist/
//        node build.mjs --only=T4  -> builds only page modules whose filename/dir contains "T4"-mapped section (see ARCHITECTURE.md)
// Serve:  npx serve dist   (or any static server)
import { readdirSync, statSync, mkdirSync, writeFileSync, readFileSync, cpSync, rmSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const DIST = process.env.BUILD_OUT ? join(ROOT, process.env.BUILD_OUT) : join(ROOT, 'dist'); // BUILD_OUT=dist-release for an isolated release build
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.mjs') ? [p] : [];
  });
}

// LIVE-ONLY languages (src/config/live-langs.mjs): a language other than vi / en is built only once src/data/<code>/static/home.json
// exists. BC_LIVE_LANGS=all|zh,tw forces more of them live for a PREVIEW build (switcher / stub proof); it is never allowed in CI.
if ((process.env.BC_LIVE_LANGS || process.env.BC_LIVE_ONLY !== undefined) && (process.env.GITHUB_ACTIONS || process.env.CI)) { console.error('BC_LIVE_LANGS / BC_LIVE_ONLY are preview switches and must not be set for a CI / release build'); process.exit(1); }
const { renderPage } = await import(pathToFileURL(join(ROOT, 'src/layout/layout.mjs')).href);
// ctx.langs = the fully built-out languages (vi, en): every page module iterates these. Other languages (src/config/langs.mjs) get
// a page only when their translated data exists; modules ask ctx.langsFor(marker) / ctx.hasStatic(lang, key), and
// every missing English URL gets a redirect stub at the end of the build (src/lib/lang-pages.mjs).
const LP = await import(pathToFileURL(join(ROOT, 'src/lib/lang-pages.mjs')).href);
// allLangs / newLangs are the LIVE languages only (LP.LANG_CODES / LP.NEW_LANG_CODES): a language without home.json is invisible.
const ctx = {
  root: ROOT, renderPage, langs: [...LP.FULL_LANG_CODES],
  allLangs: [...LP.LANG_CODES], newLangs: [...LP.NEW_LANG_CODES],
  hasStatic: (lang, key) => LP.hasStatic(lang, key, ROOT),
  langsFor: (file) => [...LP.FULL_LANG_CODES, ...LP.NEW_LANG_CODES.filter((c) => LP.hasData(c, file, ROOT))],
};
// Supported brokers switch (src/config/brokers.mjs, docs/DECISIONS.md 2026-12-02): pages of hidden brokers / exchanges are
// never written, whatever module returns them (modules also skip them; this is the safety net).
const { isHiddenPath } = await import(pathToFileURL(join(ROOT, 'src/config/brokers.mjs')).href);
let hiddenSkipped = 0;

console.log(`live languages (${LP.LANG_CODES.length}/${LP.ALL_LANG_CODES.length}): ${LP.LANG_CODES.join(' ')}${process.env.BC_LIVE_LANGS || process.env.BC_LIVE_ONLY !== undefined ? `  [PREVIEW build (BC_LIVE_LANGS=${process.env.BC_LIVE_LANGS || ''} BC_LIVE_ONLY=${process.env.BC_LIVE_ONLY ?? ''}), do not deploy]` : ''}`);
const notLive = LP.ALL_LANG_CODES.filter((c) => !LP.LANG_CODES.includes(c));
if (notLive.length) console.log(`not live yet (no src/data/<code>/static/home.json, invisible): ${notLive.join(' ')}`);

if (!only) rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

const seen = new Map();
let pages = 0, failed = 0;
for (const file of walk(join(ROOT, 'src/pages'))) {
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  if (only && !rel.includes(only)) continue;
  try {
    const mod = await import(pathToFileURL(file).href);
    const list = (await mod.default(ctx)) || [];
    for (const { url, html } of list) {
      if (isHiddenPath(url)) { hiddenSkipped++; rmSync(join(DIST, url), { recursive: true, force: true }); rmSync(join(DIST, url + '.md'), { force: true }); continue; } // partial builds drop stale output too
      if (seen.has(url)) console.warn(`! duplicate route ${url} (${seen.get(url)} vs ${rel})`);
      seen.set(url, rel);
      const out = url.endsWith('.html') || url.endsWith('.xml') || url.endsWith('.txt') || url.endsWith('.json')
        ? join(DIST, url) : join(DIST, url, 'index.html');
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, html);
      pages++;
    }
  } catch (e) {
    failed++;
    console.error(`x ${rel}: ${e.stack || e}`);
  }
}

// partial builds: modules skip hidden pages, so also drop stale output of every known hidden route (docs/routes-hidden.json)
if (only && existsSync(join(ROOT, 'docs/routes-hidden.json'))) {
  for (const r of JSON.parse(readFileSync(join(ROOT, 'docs/routes-hidden.json'), 'utf8')).routes || []) if (isHiddenPath(r.path)) rmSync(join(DIST, r.path), { recursive: true, force: true });
  for (const l of ctx.langs) if (isHiddenPath(`/${l}/exchange`)) rmSync(join(DIST, l, 'exchange'), { recursive: true, force: true });
}
cpSync(join(ROOT, 'assets'), join(DIST, 'assets'), { recursive: true });
// browser UI dictionaries of the translated languages: src/data/<code>/ui-js.json -> dist/assets/i18n/<code>.json (src/lib/i18n.mjs)
{ const { writeJsDicts } = await import(pathToFileURL(join(ROOT, 'src/lib/i18n.mjs')).href); const w = writeJsDicts(DIST, ctx.allLangs || []); if (w.length) console.log('ui-js dictionaries: ' + w.join(' ')); }
if (existsSync(join(ROOT, 'public'))) cpSync(join(ROOT, 'public'), DIST, { recursive: true });
// Languages without a translated page: a redirect stub /<code>/<same path> -> the English page for every English URL (skipped on partial builds)
let stubs = null;
if (!only) {
  const t0 = Date.now();
  stubs = LP.writeLangStubs(DIST);
  const real = Object.fromEntries(LP.NEW_LANG_CODES.map((c) => [c, [...seen.keys()].filter((u) => u === '/' + c || u.startsWith('/' + c + '/')).length]).filter(([, n]) => n));
  console.log(`lang stubs: ${stubs.total} redirect pages (${(stubs.bytes / 1024).toFixed(0)} KB) in ${Date.now() - t0} ms; real pages per new language:`, real);
}
console.log(`built ${pages} pages${hiddenSkipped ? ` (${hiddenSkipped} hidden-venue pages skipped)` : ""}${failed ? `, ${failed} module(s) FAILED` : ''} -> dist/`);
if (failed) process.exitCode = 1;
