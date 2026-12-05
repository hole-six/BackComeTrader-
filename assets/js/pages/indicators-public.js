/* BackComTrader — public indicator library teaser (/vi/chi-bao, /en/indicators; src/pages/indicators/index.mjs).
 * The page is prerendered from the seed; this module loads the live list (GET /api/public/indicators: names, texts,
 * videos, versions; never a file URL) and mounts the shared library UI. Download buttons lead to the app page, where
 * sign-in is required. If the API is unreachable the prerendered list stays and still works (from the embedded seed JSON).
 */
import { mountLibrary } from '../app/indicators-ui.js';

const root = document.querySelector('[data-ib-public]');
if (root) {
  const lang = root.dataset.lang === 'en' ? 'en' : 'vi';
  const ctx = { lang, mode: 'public', appBase: lang === 'vi' ? '/vi/app' : '/app' };
  let items = null;
  try {
    const r = await fetch('/api/public/indicators', { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    const j = r.ok ? await r.json() : null;
    if (j && j.data && Array.isArray(j.data.items) && j.data.items.length) items = j.data.items;
  } catch (e) { /* offline / API down: keep the prerendered seed */ }
  if (!items) { try { items = JSON.parse(document.getElementById('ib-seed').textContent); } catch (e) { items = null; } }
  if (items) mountLibrary(root, { items, ctx });
}
