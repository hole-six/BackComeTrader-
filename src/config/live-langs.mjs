// Which registry languages are LIVE (src/config/langs.mjs lists every language the site can have; this decides which ones exist today).
//
//   vi, en                always live ("full" languages).
//   every other language  live ONLY when src/data/<code>/static/home.json exists (its translated home page).
//
// A language that is not live is invisible and costs nothing: no pages, no redirect stubs, not in the language switcher, not in
// hreflang / og:locale alternates, sitemaps, llms.txt, the app / admin language menus, and no browser dictionary. So translators can
// fill src/data/<code>/ for weeks without the public site (or a CI build) noticing; the day static/home.json is written the
// language switches on everywhere at once. nginx and deploy.yml carry the whole registry (scripts/sync-lang-lists.mjs); a rule
// for a language that is not live matches nothing.
//
// The answer is computed ONCE per process and root (a translator writing home.json in the middle of a build must not give half of
// the build pages one idea of "live" and the other half another). resetLiveLangs() forgets it (tests, watch mode).
//
// Environment switches for preview / test builds ONLY, never for a deploy (build.mjs refuses them under GitHub Actions):
//   BC_LIVE_LANGS=all            every registry language counts as live (28 languages in the switcher, a stub tree for each)
//   BC_LIVE_LANGS=zh,tw          those languages count as live in addition to the ones that have a home.json
//   BC_LIVE_ONLY=ko,fr,id        EXACTLY these languages (plus vi, en) are live, whatever src/data holds (reproduce an older site state)
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANG_LIST, LANGS } from './langs.mjs';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** BC_LIVE_LANGS parsed: { all: boolean, codes: Set }. */
export function forcedLive(env = process.env.BC_LIVE_LANGS) {
  const v = String(env || '').trim().toLowerCase();
  if (!v) return { all: false, codes: new Set() };
  if (v === 'all' || v === '*') return { all: true, codes: new Set() };
  return { all: false, codes: new Set(v.split(/[\s,]+/).filter((c) => LANGS[c])) };
}
/** True when a language's translated home page data exists (the go-live switch of a new language). */
export const hasHomeData = (code, root = ROOT) => existsSync(join(root, 'src', 'data', code, 'static', 'home.json'));

const cache = new Map();
/** Registry entries of the live languages, in registry order (= switcher order). */
export function liveLangs(root = ROOT) {
  const forced = process.env.BC_LIVE_LANGS || '', only = process.env.BC_LIVE_ONLY;
  const key = [root, forced, only ?? ''].join('|');
  if (!cache.has(key)) {
    const f = forcedLive(forced), exact = only === undefined ? null : forcedLive(only).codes;
    cache.set(key, LANG_LIST.filter((l) => l.full || (exact ? exact.has(l.code) : f.all || f.codes.has(l.code) || hasHomeData(l.code, root))));
  }
  return cache.get(key);
}
/** Codes of the live languages, registry order. */
export const liveLangCodes = (root = ROOT) => liveLangs(root).map((l) => l.code);
/** Live languages that are not vi / en. */
export const liveNewLangCodes = (root = ROOT) => liveLangs(root).filter((l) => !l.full).map((l) => l.code);
export const isLiveLang = (code, root = ROOT) => liveLangs(root).some((l) => l.code === code);
/** Forget the memoised answer (tests, watch mode). */
export const resetLiveLangs = () => cache.clear();

/**
 * Live languages of a BUILT site (dist/): vi and en, plus every other language that has a folder with an index.html in dist (a real
 * home page or the redirect stub the build writes for a live language). Post-build checks use this instead of the source tree, so
 * they judge the build they were given, not whatever translators have written since.
 */
export function liveLangCodesInDist(dist) {
  return LANG_LIST.filter((l) => l.full || existsSync(join(dist, l.code, 'index.html'))).map((l) => l.code);
}
