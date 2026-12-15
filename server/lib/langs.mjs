// Server-side view of the site language registry (src/config/langs.mjs, 15 languages). Every locale / lang list in the
// API validates against this registry instead of a hard-coded ['vi','en'].
//
// Texts the server writes itself (e-mail templates, Telegram bot, notification titles, push payloads) exist in vi and en
// only. Every other registry language falls back to ENGLISH (tplLang) and never throws. Pages of the user app exist for
// vi, en and the languages with a translated catalogue (src/data/<code>/app-ui.json): appBase() points a user to the
// right one and to the English app otherwise.
import { LANG_LIST, LANGS, LANG_CODES, NEW_LANG_CODES, isRtl } from '../../src/config/langs.mjs';
import { appLangCodes, adminLangCodes, ROOT } from '../../src/config/app-langs.mjs';

export { LANG_LIST, LANGS, LANG_CODES, NEW_LANG_CODES, isRtl, adminLangCodes };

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

/** Languages whose user-app pages are real (vi, en, and any language with src/data/<code>/app-ui.json). */
const memo = new Map();
export function appLangs(root = ROOT) {
  const hit = memo.get(root);
  if (hit && Date.now() - hit.t < 30_000) return hit.v;
  const v = appLangCodes(root);
  memo.set(root, { t: Date.now(), v });
  return v;
}

/** URL prefix of the user app for a locale: EN /app, VI /vi/app, a translated language /<code>/app, otherwise English. */
export function appBase(locale, root = ROOT) {
  if (locale === 'en') return '/app';
  if (locale === 'vi') return '/vi/app';
  if (isLang(locale) && appLangs(root).includes(locale)) return `/${locale}/app`;
  return isLang(locale) ? '/app' : '/vi/app';
}
