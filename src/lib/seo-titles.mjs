// Search titles. pageTitle(title, url) is the <title> / og:title of a page; the visible <h1> is not touched.
//   1. src/data/seo-titles.json { "/vi/...": "shorter title" } wins: hand-made titles for pages whose own title is over 65 characters.
//   2. A title over 60 characters gives up the " | BackComTrader" suffix (Google shows the site name on its own line).
import { readFileSync } from 'node:fs';
import { BRAND, brandTitle } from '../config/brand.mjs';

const OVERRIDES = JSON.parse(readFileSync(new URL('../data/seo-titles.json', import.meta.url), 'utf8'));
const SUFFIX = ` | ${BRAND.name}`;
const SITE_SUFFIX = new RegExp(`\\s*[|–—-]\\s*${BRAND.name}\\s*$`);
export const TITLE_MAX = 60;

export function pageTitle(title, url = '') {
  const own = OVERRIDES[String(url).replace(BRAND.origin, '').replace(/\/$/, '')];
  const t = brandTitle(own || title);
  return t && t.length > TITLE_MAX ? t.replace(SITE_SUFFIX, '') || t : t;
}

/** Title of page N (N > 1) of a list: "<name>${suffix} | BackComTrader"; a name that leaves no room gives way to the short label. */
export function listTitle(title, label, suffix) {
  const base = String(title).split(SUFFIX).join('').trim();
  return ((base + suffix).length <= TITLE_MAX ? base : String(label).trim()) + suffix + SUFFIX;
}

/** Description of page N of a list: its own first titles, so no two pages of a list share one. `label` = "Trang 3/12". */
export function listDescription(label, titles, max = 158) {
  let out = label + ': ';
  for (const [i, raw] of titles.filter(Boolean).entries()) {
    const next = out + (i ? '; ' : '') + String(raw).trim().replace(/[.;]+$/, '');
    if (i && next.length > max) break;
    out = next;
  }
  return out;
}
