// Languages of the signed-in user app (/app) and the admin panel. Same registry as the public site (src/config/langs.mjs), and the same
// LIVE-ONLY rule (src/config/live-langs.mjs): LANG_LIST / LANG_CODES / NEW_LANG_CODES exported here are the live languages, so the
// app and admin language menus never list a language that has no pages yet (ALL_* = the whole registry).
//   - vi and en ("full") are always built: /vi/app, /app (English has no prefix), /admin (VI), /en/admin.
//   - every other language gets REAL app pages only when its translated catalogue exists:
//       src/data/<code>/app-ui.json     -> /<code>/app/**
//       src/data/<code>/admin-ui.json   -> /<code>/admin/**
//     (flat { "namespace:key": "text" } maps keyed exactly like src/data/en/app-ui.json / admin-ui.json).
//     Without a catalogue /<code>/app/** is a redirect stub to the English app (src/lib/lang-pages.mjs writeLangStubs).
//   - a language that is not live (no static/home.json) has no app or admin pages even when its catalogue file exists.
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANG_LIST as ALL_LANG_LIST, LANGS, LANG_CODES as ALL_LANG_CODES, NEW_LANG_CODES as ALL_NEW_LANG_CODES, isRtl } from './langs.mjs';
import { liveLangs, liveLangCodes } from './live-langs.mjs';

export { LANGS, isRtl, ALL_LANG_LIST, ALL_LANG_CODES, ALL_NEW_LANG_CODES };
export const LANG_LIST = liveLangs();
export const LANG_CODES = liveLangCodes();
export const NEW_LANG_CODES = LANG_LIST.filter((l) => !l.full).map((l) => l.code);
// BC_I18N_ROOT (tests / dry runs): look for src/data/<code>/{app,admin}-ui.json under another repo-shaped folder
export const ROOT = process.env.BC_I18N_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const hasCatalog = (code, name, root = ROOT) => existsSync(join(root, 'src', 'data', code, `${name}.json`));
const built = (name, root) => liveLangCodes(root).filter((c) => LANGS[c].full || hasCatalog(c, name, root));

/** Languages with real user-app pages (en + vi + translated). Order = registry order. */
export const appLangCodes = (root = ROOT) => built('app-ui', root);
/** Languages with real admin pages. */
export const adminLangCodes = (root = ROOT) => built('admin-ui', root);

/** Translated catalogue of a new language (flat key -> text), {} when missing or unreadable. vi / en are never overlays. */
export function readCatalog(code, name, root = ROOT) {
  if (LANGS[code]?.full) return {};
  try {
    const j = JSON.parse(readFileSync(join(root, 'src', 'data', code, `${name}.json`), 'utf8'));
    return j && typeof j === 'object' && !Array.isArray(j) ? j : {};
  } catch { return {}; }
}
