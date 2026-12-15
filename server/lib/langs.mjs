// Server-side view of the site language registry (15 languages). SELF-CONTAINED on purpose: only server/ is deployed to the VPS
// (deploy/deploy-api.sh), so this file must not import from ../../src. The list below is a copy of src/config/langs.mjs;
// server/test/languages.test.mjs fails when the two drift apart (same pattern as lib/supported.mjs <-> src/config/brokers.mjs).
//
// Every locale / lang list in the API validates against this registry instead of a hard-coded ['vi','en'].
//
// Texts the server writes itself (e-mail templates, Telegram bot, notification titles, push payloads) exist in vi and en
// only. Every other registry language falls back to ENGLISH (tplLang) and never throws. Pages of the user app exist for
// every registry language today (each has a translated app catalogue, src/data/<code>/app-ui.json): appBase() points a user
// to /<code>/app. In dev and tests a repo-shaped `root` can be passed to look at which catalogues really exist.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// code, native name, <html lang>, dir, full (vi / en: every page type exists)
const RAW = [
  ['en', 'English', 'en', 'ltr', true], ['vi', 'Tiếng Việt', 'vi', 'ltr', true], ['ko', '한국어', 'ko', 'ltr'], ['fr', 'Français', 'fr', 'ltr'],
  ['id', 'Bahasa Indonesia', 'id', 'ltr'], ['th', 'ไทย', 'th', 'ltr'], ['ja', '日本語', 'ja', 'ltr'], ['ms', 'Bahasa Melayu', 'ms', 'ltr'],
  ['ar', 'العربية', 'ar', 'rtl'], ['pt', 'Português', 'pt-BR', 'ltr'], ['uz', 'O‘zbekcha', 'uz', 'ltr'], ['hi', 'हिन्दी', 'hi', 'ltr'],
  ['ur', 'اردو', 'ur', 'rtl'], ['bn', 'বাংলা', 'bn', 'ltr'], ['am', 'አማርኛ', 'am', 'ltr'],
];
export const LANG_LIST = RAW.map(([code, name, html, dir, full]) => ({ code, name, html, dir, full: !!full, flag: `/assets/img/brand/lang/${code}.svg` }));
export const LANGS = Object.fromEntries(LANG_LIST.map((l) => [l.code, l]));
export const LANG_CODES = LANG_LIST.map((l) => l.code);
export const NEW_LANG_CODES = LANG_LIST.filter((l) => !l.full).map((l) => l.code);
export const isRtl = (code) => LANGS[code]?.dir === 'rtl';

/** True for a registry language code (vi, en, ko, fr, ...). */
export const isLang = (c) => typeof c === 'string' && Object.hasOwn(LANGS, c);

/** The code when it is a registry language, else `fallback` (default 'vi', the historic default locale). */
export const normLocale = (v, fallback = 'vi') => {
  const c = String(v ?? '').trim().toLowerCase();
  return isLang(c) ? c : fallback;
};

/** Language of the TEXT a server template has: 'vi' for Vietnamese, 'en' for English and every other registry language
 *  (they fall back to English). Unknown values keep the historic default, vi. */
export const tplLang = (locale) => (locale === 'vi' ? 'vi' : isLang(locale) ? 'en' : 'vi');

// Which languages have real pages of the user app / the admin panel. Production: all of them (all catalogues ship with the site).
// With a repo-shaped `root` (dev, tests): vi + en always, every other language only when src/data/<code>/<name>.json exists.
const built = (name, root) => (root ? LANG_CODES.filter((c) => LANGS[c].full || existsSync(join(root, 'src', 'data', c, `${name}.json`))) : LANG_CODES);
export const appLangs = (root) => built('app-ui', root);
export const adminLangCodes = (root) => built('admin-ui', root);

/** URL prefix of the user app for a locale: EN /app, VI /vi/app, any other registry language /<code>/app (or the English app when a
 *  `root` is given and that language has no catalogue there), unknown -> VI app. */
export function appBase(locale, root) {
  if (locale === 'en') return '/app';
  if (locale === 'vi') return '/vi/app';
  if (isLang(locale) && appLangs(root).includes(locale)) return `/${locale}/app`;
  return isLang(locale) ? '/app' : '/vi/app';
}
