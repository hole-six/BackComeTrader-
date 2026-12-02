// BackComTrader /app — shared SSR helpers for the "programs + settings" pages (app builder 2).
// Used by rewards*, referral*, academy*, tools*, support*, settings*, docs*, install* page modules.
// Renders no pages itself (the build walker imports every .mjs).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { T, esc, appUrl, icon } from './_shell.mjs';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const readJSON = (rel) => JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
export const mock = (name) => readJSON(`assets/js/app/mock/${name}.json`);

// Kit stylesheet + runtime are shared by every page of this builder (see top of tools.css / tools.js).
export const KIT_CSS = '/assets/css/app/tools.css';
export const KIT_JS = '/assets/js/app/tools.js';

/** Plural key helper for i18next "_one/_other" keys. */
export const tp = (t, key, count, vars = {}) => {
  const k = `${key}_${count === 1 ? 'one' : 'other'}`;
  const s = t(k, { count, ...vars });
  return s === k ? t(key, { count, ...vars }) : s;
};

/** Muse 3D icon <img> (feature-size slots only, >= 40px). */
export const muse = (name, size = 48, alt = '', cls = '') =>
  `<img class="pk-muse${cls ? ' ' + cls : ''}" src="/assets/img/icons3d/${name}${size <= 128 ? '-256' : ''}.webp" alt="${esc(alt)}" width="${size}" height="${size}" loading="lazy" decoding="async">`;

/** Page header: h1 + subtitle (+ optional right slot). */
export const pageHead = ({ title, sub = '', right = '', badge = '' }) =>
  `<header class="pk-head"><div class="pk-head-l"><h1 class="pk-h1">${esc(title)}${badge}</h1>${sub ? `<p class="pk-sub">${esc(sub)}</p>` : ''}</div>${right ? `<div class="pk-head-r">${right}</div>` : ''}</header>`;

export const skel = (cls = '') => `<span class="ap-shimmer pk-skel ${cls}" aria-hidden="true"></span>`;

/** Brand logo-coin used as the "points" glyph (source: /images/logo-icon.png). */
export const coin = (cls = '') => `<img class="pk-coin ${cls}" src="/assets/img/brand/logo-mark.svg" alt="" width="16" height="16">`;

export const link = (lang, path) => appUrl(lang, path);

/** Referral code card (Referral page + Settings > Profile). Filled by the kit runtime (tools.js: [data-refcard]). */
export function refCodeCard(lang, { view = false, cls = '' } = {}) {
  const t = T(lang);
  return `<section class="pk-hero pk-refcard keep-dark ${cls}" data-refcard data-l-copied-code="${esc(t('dashboard/settings:referral.copied_code'))}" data-l-copied-link="${esc(t('dashboard/settings:referral.copied_link'))}" data-l-share-text="${esc(t('dashboard/settings:referral.share_text', { code: '{code}' }))}">
<span class="pk-hero-glow" aria-hidden="true"></span>
<p class="pk-eyebrow">${esc(t('dashboard/settings:referral.title'))}</p>
<p class="pk-refcard-sub">${esc(t('dashboard/settings:referral.subtitle'))}</p>
<div class="pk-refcard-row"><div class="pk-refcode"><span class="pk-refcode-v" data-ref-code>${skel('is-w44')}</span><button type="button" class="pk-iconbtn" data-copy-code aria-label="${esc(t('dashboard/settings:referral.copy_code'))}" title="${esc(t('dashboard/settings:referral.copy_code'))}">${icon('copy')}</button></div>
<button type="button" class="ap-btn pk-refshare" data-share aria-label="${esc(t('dashboard/settings:referral.share'))}">${icon('send')}<span class="pk-sm-up">${esc(t('dashboard/settings:referral.share'))}</span></button></div>
<p class="pk-reflink-l">${icon('external', 'is-12')}${esc(t('dashboard/settings:referral.link'))}</p>
<div class="pk-reflink"><span class="pk-reflink-v" data-ref-link>&nbsp;</span><button type="button" class="pk-linkbtn" data-copy-link>${icon('copy', 'is-14')}<span>${esc(t('dashboard/settings:referral.copy_link'))}</span></button></div>
${view ? `<a class="pk-refview" href="${appUrl(lang, '/referral')}">${esc(t('dashboard/settings:referral.view'))}${icon('arrowRight', 'is-16')}</a>` : ''}
</section>`;
}
export { T, esc, appUrl, icon };

export default async () => [];
