/* BackComTrader /app — indicator library runtime (/app/chi-bao[/mt5|/mt4], src/pages/app/chi-bao.mjs).
 * GET /api/user/indicators -> library + detail (#slug). Download: POST /api/user/indicators/:id/download {platform}
 * returns a signed URL valid for two minutes; the browser then fetches it as a normal download (Content-Disposition:
 * attachment). Logged-out visitors never get here: the shell guard sends them to /login?callbackUrl=… first.
 * Router contract: export init(root?) -> cleanup and cleanup(); the module also runs itself on a direct page load.
 */
import { api, lang, appHref } from './api.js';
import { ready, toast } from './shell.js';
import { mountLibrary } from './indicators-ui.js';
import { S } from './indicators-view.js';

let active = null;

export function cleanup() {
  if (!active) return;
  active.ui?.cleanup();
  if (active.root) delete active.root.__ib;
  active = null;
}

export async function init(rootArg) {
  const root = rootArg || document.querySelector('[data-ib-root]');
  if (!root || root.__ib) return cleanup;
  if (active && active.root !== root) cleanup();
  root.__ib = true;
  active = { root, ui: null };
  const mine = active;
  const s = S(lang);
  const platform = root.dataset.ibPlatform || '';

  async function load() {
    const user = await ready;
    const r = await api.get('/api/user/indicators');
    if (active !== mine) return;
    root.removeAttribute('aria-busy');
    if (!r.ok || !r.data || !Array.isArray(r.data.items)) {
      root.innerHTML = `<div class="ib-errbox" role="alert"><p>${s.errLoad}</p><button type="button" class="ib-ghost" data-ib-retry>${s.retry}</button></div>`;
      root.querySelector('[data-ib-retry]').addEventListener('click', () => { root.setAttribute('aria-busy', 'true'); load(); }, { once: true });
      return;
    }
    const ctx = {
      lang, mode: 'app', platform, partner: Boolean(r.data.partner), links: r.data.links || null,
      emailVerified: r.data.email_verified !== false && !(user && user.email_verified_at === null),
      appBase: appHref(''), botEaHref: appHref('/bot-ea'),
      hrefs: { all: appHref('/chi-bao'), mt5: appHref('/chi-bao/mt5'), mt4: appHref('/chi-bao/mt4') },
    };
    mine.ui = mountLibrary(root, { items: r.data.items, ctx, onDownload: download, chartNote: true });
  }

  async function download(item, btn, msg, pf) {
    if (btn.disabled) return;
    const label = btn.querySelector('[data-ib-dl-t]');
    const text = label ? label.textContent : '';
    btn.disabled = true; btn.classList.add('is-busy');
    if (label) label.textContent = s.dlBusy;
    if (msg) msg.hidden = true;
    let r;
    try { r = await api.post(`/api/user/indicators/${item.id}/download`, pf ? { platform: pf } : {}); } catch (e) { r = { ok: false }; }
    btn.disabled = false; btn.classList.remove('is-busy');
    if (label) label.textContent = text;
    if (!r.ok || !r.data || !/^\/api\/indicators\/download\//.test(r.data.url || '')) {
      const wait = r.data && r.data.retry_after;
      const t = r.status === 429 ? s.err429.replace('{s}', wait || 60) : r.status === 403 && r.message === 'indicator_partners_only' ? s.dlLockedHint : s.errDl;
      if (msg) { msg.textContent = t; msg.hidden = false; }
      return;
    }
    const a = document.createElement('a');
    a.href = r.data.url; a.rel = 'nofollow'; a.setAttribute('download', r.data.name || ''); a.setAttribute('data-no-router', '');
    a.style.display = 'none';
    root.appendChild(a); a.click(); a.remove();
    toast(s.dlStarted.replace('{name}', r.data.name || item.name));
    mine.ui?.bump(item);
  }

  await load();
  return cleanup;
}

const direct = document.querySelector('[data-ib-root]');
if (direct) init(direct);
