// Language routing helpers shared by build.mjs, the page modules, seo.mjs and the post-build scripts.
// Registry: src/config/langs.mjs. Rules (docs/DECISIONS.md "15 languages"):
//   - vi and en ("full" languages) build every page type.
//   - every other language gets a REAL page only when its translated data exists (src/data/<code>/...), e.g. a static page
//     when src/data/<code>/static/<name>.json exists. The URL is /<code> + the English path (/ko/about-us, /ko/privacy-policy).
//   - for every other English URL a tiny noindex stub /<code>/<same path> redirects to the English page, so nothing 404s.
//     Stubs are never hreflang alternates, never in a sitemap, llms.txt or Markdown twin.
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANG_LIST, LANGS, LANG_CODES, NEW_LANG_CODES } from '../config/langs.mjs';

export { LANG_LIST, LANGS, LANG_CODES, NEW_LANG_CODES };
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ORIGIN = 'https://backcomtrader.vn';
/** Fully built-out languages, in the build order the page modules have always used. */
export const FULL_LANG_CODES = ['vi', 'en'].filter((c) => LANGS[c]?.full);

// <html lang> (vi keeps its historic vi-VN), hreflang value and Open Graph locale per language code.
const HTML_LANG_OVERRIDE = { vi: 'vi-VN' };
export const htmlLang = (code) => HTML_LANG_OVERRIDE[code] || LANGS[code]?.html || 'en';
export const hreflangOf = (code) => (code === 'x-default' ? code : LANGS[code]?.html || code);
export const OG_LOCALES = { vi: 'vi_VN', en: 'en_US', ko: 'ko_KR', fr: 'fr_FR', id: 'id_ID', th: 'th_TH', ja: 'ja_JP', ms: 'ms_MY', ar: 'ar_AR', pt: 'pt_BR', uz: 'uz_UZ', hi: 'hi_IN', ur: 'ur_PK', bn: 'bn_BD', am: 'am_ET' };
export const ogLocale = (code) => OG_LOCALES[code] || 'en_US';
export const dirOf = (code) => LANGS[code]?.dir || 'ltr';

/** /en/about-us -> /ko/about-us ; /en -> /ko */
export const langUrl = (code, enUrl) => `/${code}${String(enUrl).replace(/^\/en(?=\/|$)/, '')}`;

// ---- which translated data exists (read from disk at build time; translators add files while the site is built) ----
const dirCache = new Map();
function list(dir) {
  if (!dirCache.has(dir)) dirCache.set(dir, existsSync(dir) ? new Set(readdirSync(dir)) : new Set());
  return dirCache.get(dir);
}
/** Forget cached directory listings (tests / watch mode). */
export const resetLangCache = () => dirCache.clear();
/** src/data/<code>/static/<name>.json exists. */
export const hasStatic = (code, name, root = ROOT) => list(join(root, 'src/data', code, 'static')).has(`${name}.json`);
/** src/data/<code>/<file> exists (e.g. 'blog-index.json'). */
export const hasData = (code, file, root = ROOT) => list(join(root, 'src/data', code)).has(file);
/** The home page of a language is real (vi / en always; others once static/home.json exists). */
export const hasHome = (code, root = ROOT) => LANGS[code]?.full || hasStatic(code, 'home', root);
/** Languages whose translated home page exists: the switcher falls back to these when the current page has no counterpart. */
export function homeFallbacks(root = ROOT) {
  const o = {};
  for (const c of LANG_CODES) if (hasHome(c, root)) o[c] = `/${c}`;
  return o;
}
/** Languages that have a translated static page `key` (vi / en are decided by their own data files, as before). */
export const staticLangs = (key, root = ROOT) => [...FULL_LANG_CODES, ...NEW_LANG_CODES.filter((c) => hasStatic(c, key, root))];

// ---- stubs -------------------------------------------------------------------------------------------------------
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
/** Tiny noindex page that sends the visitor to the English page (<=600 bytes). `to` is the English URL path. */
export function stubHtml(code, to) {
  const t = escAttr(to);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>BackComTrader</title><meta name="robots" content="noindex,follow"><meta name="bc-lang-stub" content="${code}"><link rel="canonical" href="${ORIGIN}${t}"><meta http-equiv="refresh" content="0;url=${t}"><script>location.replace(${JSON.stringify(to).replace(/</g, '\\u003c')}+location.search+location.hash)</script></head><body><a href="${t}">BackComTrader</a></body></html>`;
}
export const isStub = (html) => html.includes('name="bc-lang-stub"');

const walkIndex = (dir) => (existsSync(dir) ? readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? walkIndex(p) : n === 'index.html' ? [p] : [];
}) : []);

/**
 * Write a redirect stub for every English page (dist/en/** and the English app, which lives at /app/**) that a language
 * does not have as a real page. Returns { total, perLang, bytes }.
 * dist: build output dir. codes: languages to stub (default: all non-full languages).
 */
export function writeLangStubs(dist, { codes = NEW_LANG_CODES } = {}) {
  const sources = []; // [path under dist/<code>, English url]
  for (const f of walkIndex(join(dist, 'en'))) {
    const rel = relative(join(dist, 'en'), dirname(f)).replace(/\\/g, '/');
    sources.push([rel, rel ? `/en/${rel}` : '/en']);
  }
  for (const f of walkIndex(join(dist, 'app'))) { // the English app is /app/**, other languages get /<code>/app/**
    const rel = relative(dist, dirname(f)).replace(/\\/g, '/');
    sources.push([rel, `/${rel}`]);
  }
  const perLang = {}; let bytes = 0, total = 0;
  for (const code of codes) {
    let n = 0;
    for (const [rel, to] of sources) {
      const out = join(dist, code, rel, 'index.html');
      if (existsSync(out)) continue; // a real page (or an earlier stub) is already there
      const html = stubHtml(code, to);
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, html);
      bytes += html.length; n++;
    }
    perLang[code] = n; total += n;
  }
  return { total, perLang, bytes };
}

// CLI: node src/lib/lang-pages.mjs stubs [dist]
if (process.argv[1] && /lang-pages\.mjs$/.test(process.argv[1].replace(/\\/g, '/')) && process.argv[2] === 'stubs') {
  const r = writeLangStubs(process.argv[3] || join(ROOT, 'dist'));
  console.log(`lang stubs: ${r.total} written (${(r.bytes / 1024).toFixed(0)} KB)`, r.perLang);
}

/** Run `fn` for one language. A failure in vi / en is a build error; a failure in any other language only drops that page
 * (a redirect stub to the English page takes its place), so one bad translation can never break the build. */
export async function guardLang(code, what, fn) {
  try { return await fn(); } catch (e) {
    if (LANGS[code]?.full) throw e;
    console.warn(`! ${what} [${code}] skipped (stub): ${e.message}`);
    return undefined;
  }
}

/** Per-language string table with an English fallback: table[code] for a language without its own entry (ko, fr ...) is table.en.
 * Wraps the `{ vi: {...}, en: {...} }` constants of the page modules so they never crash on a language that has no entry. */
export const enFallback = (table) => new Proxy(table, {
  get: (t, k) => (k in t || typeof k !== 'string' || !LANGS[k] ? t[k] : t.en),
  has: (t, k) => k in t || !!LANGS[k],
});
