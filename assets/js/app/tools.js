/* BackComTrader /app — programs kit + Tools/Docs/Install runtime (ES module). OWNER: app builder 2.
 *
 * Shared by the builder-2 pages (rewards, referral, academy, support, settings, docs, install, tools):
 *   import { kit, $, $$, h } from '/assets/js/app/tools.js';
 * kit: plural t(), points formatters (source vp/FT ports), copy, modal, toast, referral-card filler, segmented
 * controls. Page runtimes: [data-at] tools index, [data-dc] documentation (search + live figures), [data-in] install.
 * Data only through api.js (the single data layer); demo handlers for docs live figures reuse mock/settings.json.
 */
import { api, t, lang, appHref, registerMock, loadMock, fmt, ls, addStrings } from './api.js';
import { ready, toast } from './shell.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const h = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ------------------------------------------------------------------------------------------- formatters (source ports)
/** vp(e, lang) — pages_dashboard_tasks/rewards L17: locale compact with max 2 decimals: 1500 -> 1.5K, 500000 -> 500K. */
export function ptsFmt(e, l = lang) {
  const a = Math.round(Number(e) || 0), s = Math.abs(a);
  const n = (x) => x.toLocaleString(l === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 2 });
  return s >= 1e9 ? `${n(a / 1e9)}B` : s >= 1e6 ? `${n(a / 1e6)}M` : s >= 1e3 ? `${n(a / 1e3)}K` : n(a);
}
/** FT(e) / h(e) — pages_dashboard_tasks L27: 1000 -> 1K, 1500 -> 1.5K, 1250000 -> 1.3M (test vectors APP-V18…V25). */
export function ptsShort(e) {
  const t2 = Number(e) || 0;
  return t2 >= 1e6 ? `${+(t2 / 1e6).toFixed(t2 % 1e6 ? 1 : 0)}M` : t2 >= 1e3 ? `${+(t2 / 1e3).toFixed(t2 % 1e3 ? 1 : 0)}K` : String(t2);
}
/** Storage URL normaliser v(url) (APP-V43…V48). */
export const storageUrl = (u) => fmt.assetUrl(u);

/** i18next plural: key_one / key_other with {{count}}. */
export function tp(key, count, vars = {}) {
  const k = `${key}_${count === 1 ? 'one' : 'other'}`;
  const s = t(k, { count, ...vars });
  return s === k ? t(key, { count, ...vars }) : s;
}
/** Count-up animation (source u.I0, duration .9 s); respects reduced motion. */
export function countUp(el, to, format = (x) => String(Math.round(x)), dur = 900) {
  if (!el) return;
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !to) { el.textContent = format(to); return; }
  const t0 = performance.now();
  const step = (now) => { const p = Math.min(1, (now - t0) / dur); const e = 1 - Math.pow(1 - p, 3); el.textContent = format(to * e); if (p < 1) requestAnimationFrame(step); else el.textContent = format(to); };
  requestAnimationFrame(step);
}

// ------------------------------------------------------------------------------------------- UI helpers
export const ok = (msg) => toast(msg, { type: 'ok' });
export const err = (msg) => toast(msg, { type: 'error' });
export async function copy(text, msg) {
  let done = false;
  try { await navigator.clipboard.writeText(text); done = true; } catch (e) {
    try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); done = document.execCommand('copy'); ta.remove(); } catch (e2) {}
  }
  if (done && msg) ok(msg);
  return done;
}
const X_SVG = '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
/** modal(inner, {label, onClose, size, dismissable}) -> {el, close, body}. Radix-like: Escape, scrim click, focus trap. */
export function modal(inner, o = {}) {
  const prev = document.activeElement;
  const scrim = document.createElement('div');
  scrim.className = 'ap-modal-scrim pk-modal-scrim';
  scrim.innerHTML = `<div class="ap-modal pk-modal${o.size ? ' is-' + o.size : ''}" role="dialog" aria-modal="true"${o.label ? ` aria-label="${h(o.label)}"` : ''}>${o.dismissable === false ? '' : `<button type="button" class="ap-modal-x" data-pk-x aria-label="${h(t('common:close'))}">${X_SVG}</button>`}<div class="pk-modal-b">${inner}</div></div>`;
  document.body.appendChild(scrim);
  document.documentElement.style.overflow = 'hidden';
  const box = scrim.firstElementChild;
  let closed = false;
  const close = (v) => { if (closed) return; closed = true; scrim.remove(); document.documentElement.style.overflow = ''; if (prev && prev.focus) prev.focus(); if (o.onClose) o.onClose(v); };
  scrim.addEventListener('mousedown', (e) => { if (e.target === scrim && o.dismissable !== false && !box.dataset.busy) close(); });
  box.addEventListener('click', (e) => { if (e.target.closest('[data-pk-x],[data-pk-close]') && !box.dataset.busy) close(); });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && o.dismissable !== false && !box.dataset.busy) { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const q = $$('button:not([disabled]),input:not([disabled]),textarea,select,a[href]', box); if (!q.length) return;
    const a = q[0], z = q[q.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  });
  setTimeout(() => { const f = box.querySelector('[autofocus]') || box.querySelector('input,textarea,select,button:not([data-pk-x])'); if (f) f.focus(); }, 30);
  return { el: box, body: box.querySelector('.pk-modal-b'), close };
}
/** Segmented control / tab group: [data-*] buttons inside root toggle .is-on + aria-pressed/selected. */
export function seg(root, attr, onChange) {
  if (!root) return;
  root.addEventListener('click', (e) => {
    const b = e.target.closest(`[${attr}]`); if (!b || !root.contains(b)) return;
    $$(`[${attr}]`, root).forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); if (x.hasAttribute('aria-pressed')) x.setAttribute('aria-pressed', on); if (x.hasAttribute('aria-selected')) x.setAttribute('aria-selected', on); if (x.getAttribute('role') === 'radio') x.setAttribute('aria-checked', on); });
    onChange(b.getAttribute(attr), b);
  });
}
export const coin = (cls = '') => `<img class="pk-coin ${cls}" src="/assets/img/brand/logo-mark.svg" alt="" width="16" height="16">`;
export const ICON = {
  check: '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  lock: '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
  spin: '<svg class="ap-ic pk-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9"/></svg>',
  ext: '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4.5h5.5V10M19.5 4.5 11 13M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/></svg>',
  arrow: '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12h15M13.5 6l6 6-6 6"/></svg>',
  chev: '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  gift: '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11h16v9.5H4zM3 7.5h18V11H3zM12 7.5v13"/><path d="M12 7.5S10.8 3 8.2 3.5C6.4 3.9 6.6 6.6 8.6 7.5M12 7.5s1.2-4.5 3.8-4c1.8.4 1.6 3.1-.4 4"/></svg>',
  users: '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3.5 19.5c.5-3.2 2.7-5 5.5-5s5 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.6 14.6c2.4-.3 4.4 1.1 4.9 4.4"/></svg>',
  chat: '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 1 3.4 6.5L4 19.5l1.1-3.3A7.9 7.9 0 0 1 4 12Z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/></svg>',
  trash: '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/></svg>',
  clock: '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  info: '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 11.5v5m0-8.99.01-.011M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10"/></svg>',
  download: '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M4.5 19.5h15"/></svg>',
  copy: '<svg class="ap-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/></svg>',
};

// ------------------------------------------------------------------------------------------- referral card (APP-113, APP-118)
export const referralLink = (code) => `${location.origin}${appHref('/register')}?referral_code=${encodeURIComponent(code)}&skipIntro=true`;
function fillRefCards(u) {
  $$('[data-refcard]').forEach((card) => {
    const code = (u && u.referral_code) || '';
    const link = code ? referralLink(code) : '';
    const c = $('[data-ref-code]', card); if (c) c.textContent = code || '—';
    const l = $('[data-ref-link]', card); if (l) { l.textContent = link || '—'; l.title = link; }
    if (card.dataset.bound) return; card.dataset.bound = '1';
    card.addEventListener('click', async (e) => {
      if (!code) return;
      if (e.target.closest('[data-copy-code]')) copy(code, card.dataset.lCopiedCode);
      else if (e.target.closest('[data-copy-link]')) copy(link, card.dataset.lCopiedLink);
      else if (e.target.closest('[data-share]')) {
        const text = (card.dataset.lShareText || '').replace('{code}', code);
        if (navigator.share) { try { await navigator.share({ title: 'BackComTrader', text, url: link }); return; } catch (x) { if (x && x.name === 'AbortError') return; } }
        copy(link, card.dataset.lCopiedLink);
      }
    });
  });
}

export const kit = { $, $$, h, tp, ptsFmt, ptsShort, storageUrl, countUp, ok, err, copy, modal, seg, coin, ICON, referralLink };
window.BCTKit = kit;

// Extra page strings embedded by a page module (<script id="pk-i18n">), merged into the api.js dictionary.
try { const el = document.getElementById('pk-i18n'); if (el) addStrings(JSON.parse(el.textContent)); } catch (e) {}

// ------------------------------------------------------------------------------------------- PWA (APP-124)
// The app ships its own manifest + service worker (the source had none). The page head links the site manifest
// (layout), so point it at the app manifest for this language and register /app-sw.js for the language scope.
(function pwa() {
  const vi = lang === 'vi';
  const href = vi ? '/vi/app/manifest.json' : '/app-manifest.webmanifest';
  const links = $$('link[rel="manifest"]');
  links.forEach((l, i) => { if (i === 0) l.setAttribute('href', href); else if (!l.hasAttribute('data-app-manifest')) l.remove(); });
  if (!links.length) { const l = document.createElement('link'); l.rel = 'manifest'; l.href = href; document.head.appendChild(l); }
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !/[?&]nosw=1/.test(location.search)) {
    navigator.serviceWorker.register('/app-sw.js', { scope: vi ? '/vi/app/' : '/app/' }).catch(() => {});
  }
})();

// ------------------------------------------------------------------------------------------- page runtimes
ready.then((u) => {
  fillRefCards(u);
  const dc = $('[data-dc]'); if (dc) initDocs(dc);
  const ins = $('[data-in]'); if (ins) initInstall(ins);
});
// Sortable tables (Tools > rebate comparison): header buttons [data-k] sort tbody rows by data-<k> (numbers high -> low
// first, text A -> Z first); a second click flips the order. Runs at once (no account data involved).
$$('[data-at-sort]').forEach((root) => {
  const table = $('table', root); if (!table || root.dataset.bound) return; root.dataset.bound = '1';
  const tb = table.tBodies[0];
  table.tHead.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-k]'); if (!b) return;
    const k = b.getAttribute('data-k'), th = b.closest('th');
    const rows = Array.from(tb.rows);
    const num = rows.every((r) => r.dataset[k] !== '' && !isNaN(Number(r.dataset[k])));
    const cur = th.getAttribute('aria-sort');
    const dir = cur === 'none' || !cur ? (num ? -1 : 1) : cur === 'ascending' ? -1 : 1;
    rows.sort((x, y) => { const a = x.dataset[k], c = y.dataset[k]; return dir * (num ? Number(a) - Number(c) : String(a).localeCompare(String(c))) || String(x.dataset.name).localeCompare(String(y.dataset.name)); });
    rows.forEach((r) => tb.appendChild(r));
    $$('th[aria-sort]', table.tHead).forEach((x) => x.setAttribute('aria-sort', x === th ? (dir === 1 ? 'ascending' : 'descending') : 'none'));
  });
});

// ---------------------------------------------------------------- Documentation (APP-123): search + live figures
// Demo handlers for the public/live figures the docs embed (GET /api/user/networks, /api/user/checkin/config,
// /api/user/redemption/inventory are also registered by settings.js / rewards.js on their own pages).
registerMock('GET', '/api/user/networks', async () => ({ message: 'Success.', data: (await loadMock('settings'))['GET /user/networks'].data }));
registerMock('GET', '/api/user/checkin/config', async () => ({ message: 'Success.', data: (await loadMock('rewards'))['GET /user/checkin/config'].data }));
registerMock('GET', '/api/user/redemption/inventory', async () => ({ message: 'Success.', data: (await loadMock('rewards'))['GET /user/redemption/inventory'].data }));
registerMock('GET', '/api/user/referral/reward-summary', async () => ({ message: 'Reward summary retrieved successfully', data: (await loadMock('referral'))['GET /user/referral/reward-summary'].data }));

function initDocs(root) {
  const input = $('[data-dc-search]', root);
  const out = $('[data-dc-results]', root);
  if (input && out) {
    let index = null;
    const load = async () => {
      if (index) return index;
      try { const r = await fetch(`${appHref('/docs')}/search.json`, { credentials: 'same-origin' }); index = r.ok ? await r.json() : []; } catch (e) { index = []; }
      return index;
    };
    const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
    input.addEventListener('input', async () => {
      const q = input.value.trim();
      if (q.length < 2) { out.hidden = true; out.innerHTML = ''; return; }
      const idx = await load();
      const nq = norm(q);
      const hits = idx.filter((x) => norm(x.title).includes(nq) || norm(x.text).includes(nq)).slice(0, 8);
      out.hidden = false;
      out.innerHTML = hits.length
        ? `<p class="dc-res-h">${h(t('dashboard/docs:folders_ui.results', { n: hits.length, q }))}</p><ul>${hits.map((x) => `<li><a href="${h(x.href)}"><span class="dc-res-t">${h(x.title)}</span><span class="dc-res-f">${h(x.folder)}</span></a></li>`).join('')}</ul>`
        : `<p class="dc-res-none">${h(t('dashboard/docs:no_results', { q }))}</p>`;
    });
  }
  $$('[data-dc-live]', root).forEach((el) => fillLive(el, el.getAttribute('data-dc-live')));
}

const L = (k, v) => t(`dashboard/docs:live.${k}`, v);
async function fillLive(el, kind) {
  const body = $('.dc-live-body', el);
  const table = (head, rows) => `<div class="dc-tbl-w"><table class="dc-tbl"><thead><tr>${head.map((x, i) => `<th${i ? ' class="is-r"' : ''}>${h(x)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="is-r"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  try {
    if (kind === 'networks') {
      const r = await api.get('/api/user/networks');
      const list = Object.entries(r.data || {}).filter(([, n]) => n.status === 'active').sort((a, b) => (/_internal_transfer$/.test(a[0]) ? 0 : 1) - (/_internal_transfer$/.test(b[0]) ? 0 : 1) || a[1].name.localeCompare(b[1].name));
      body.innerHTML = table([L('network'), L('fee'), L('min')], list.map(([, n]) => [h(n.name), Number(n.fee) ? `${h(n.fee)} USDT` : `<span class="t-primary">${h(L('free'))}</span>`, `${h(n.min_amount)} USDT`]));
    } else if (kind === 'checkin') {
      const r = await api.get('/api/user/checkin/config');
      const c = r.data || {}; const max = c.max_streak || 7;
      body.innerHTML = table([L('day', { d: '' }).trim(), L('points')], Array.from({ length: max }, (_, i) => { const p = Array.isArray(c.points_per_day) ? c.points_per_day[i] : (c.points_per_day || {})[String(i + 1)]; return [h(L('day', { d: i + 1 })), h(ptsFmt(p || 0))]; }));
    } else if (kind === 'vouchers') {
      const r = await api.get('/api/user/redemption/inventory');
      const items = (r.data || []).slice().sort((a, b) => a.point - b.point);
      body.innerHTML = table([L('reward'), L('points')], items.map((x) => [h(x.type === 'cash' && x.cash_amount ? `Voucher ${x.cash_amount} USDT` : lang === 'vi' ? x.name : x.en_name || x.name) + (x.remaining_stock <= 0 ? ` <span class="dc-out">· ${h(L('out'))}</span>` : ''), h(ptsFmt(x.point))]));
    } else if (kind === 'rates' || kind === 'guides') {
      const r = await fetch(`${appHref('/docs')}/guides.json`, { credentials: 'same-origin' });
      const g = r.ok ? await r.json() : [];
      if (kind === 'rates') body.innerHTML = ['crypto', 'forex'].filter((k) => g.some((x) => x.kind === k)).map((k) => `<p class="dc-live-sub">${h(L(k === 'crypto' ? 'crypto_group' : 'forex_group'))}</p>${table([L('exchange'), L('total')], g.filter((x) => x.kind === k).map((x) => [`<a href="${h(x.href)}">${h(x.name)}</a>`, h(x.rate)]))}`).join('');
      else body.innerHTML = `<div class="dc-gcards is-sm">${g.map((x) => `<a class="ap-card dc-gcard" href="${h(x.href)}"><img src="${h(x.logo)}" alt="" width="28" height="28" loading="lazy"><span class="dc-gname">${h(x.name)}</span><span class="dc-grate">${h(x.rate)}</span></a>`).join('')}</div>`;
    } else body.innerHTML = '';
  } catch (e) { body.innerHTML = ''; }
}

// ---------------------------------------------------------------- Install App (APP-124): device detection + install prompt
let deferred = null;
const promptListeners = new Set();
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; promptListeners.forEach((f) => f()); });
window.addEventListener('appinstalled', () => { deferred = null; ls.set('bct_app_installed', '1'); promptListeners.forEach((f) => f()); });
/** Device detection, exact port of the source hook Fy() (pretty/1584 L1284). */
export function detectDevice(ua = navigator.userAgent, touch = navigator.maxTouchPoints || 0, standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true) {
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1);
  const ios = ipad || /iPhone|iPod/.test(ua);
  const android = /Android/.test(ua);
  return { ios, ipad, android, standalone: !!standalone, inApp: /FBAN|FBAV|FB_IAB|Instagram|Zalo|Line\/|musical_ly|TikTok|Messenger/i.test(ua), mobile: ios || android };
}
function initInstall(root) {
  const N = (k, v) => t(`dashboard/navigation:install.${k}`, v);
  $$('[data-in-host]', root).forEach((e) => { e.textContent = location.host + (lang === 'vi' ? '/vi/app' : '/app'); });
  const dev = detectDevice();
  const name = dev.ipad ? 'iPad' : dev.ios ? 'iPhone' : dev.android ? 'Android' : N('dev_desktop');
  // order of the guide cards: android first on Android, desktop first on computers, iOS first otherwise
  const cards = { ios: $('[data-in-card=ios]', root), android: $('[data-in-card=android]', root), desktop: $('[data-in-card=desktop]', root) };
  const order = dev.android ? ['android', 'ios', 'desktop'] : !dev.mobile ? ['desktop', 'ios', 'android'] : ['ios', 'android', 'desktop'];
  const host = $('[data-in-cards]', root);
  order.forEach((k) => { if (cards[k]) host.appendChild(cards[k]); });
  const mine = dev.ios ? 'ios' : dev.android ? 'android' : 'desktop';
  $$('[data-in-badge]', root).forEach((b) => { b.hidden = b.getAttribute('data-in-badge') !== mine; });
  const head = $('[data-in-device]', root);
  head.innerHTML = `<span class="in-dev">${h(name)}</span><span class="in-dot">·</span><span class="${dev.standalone ? 't-primary' : 't-g400'}">${h(dev.standalone ? N('mode_installed') : N('mode_browser'))}</span>`;
  const status = $('[data-in-status]', root);
  const render = () => {
    if (dev.standalone || ls.get('bct_app_installed') === '1' && !deferred) status.innerHTML = `<p class="in-ok">${ICON.check}${h(N('installed_note'))}</p>`;
    else if (deferred) {
      status.innerHTML = `<p class="in-txt">${h(N('prompt_ready'))}</p><button type="button" class="ap-btn" data-in-install>${ICON.download}${h(N('install_now'))}</button>`;
      $('[data-in-install]', status).addEventListener('click', async () => {
        const e = deferred; if (!e) return; deferred = null;
        try { await e.prompt(); const c = await e.userChoice; if (c && c.outcome === 'accepted') ls.set('bct_app_installed', '1'); } catch (x) {}
        render();
      });
    } else if (dev.inApp) {
      status.innerHTML = `<p class="in-txt">${h(N('inapp_warn'))}</p><button type="button" class="ap-btn-ghost" data-in-copy>${ICON.copy}${h(N('copy_link'))}</button>`;
      $('[data-in-copy]', status).addEventListener('click', async (e) => { const b = e.currentTarget; if (await copy(location.href)) { b.lastChild.textContent = N('copied'); setTimeout(() => render(), 2000); } });
    } else if (dev.ios) {
      status.innerHTML = `<p class="in-txt">${h(N('ios_status'))}</p><button type="button" class="ap-btn" data-in-how>${h(N('how_to'))}</button>`;
      $('[data-in-how]', status).addEventListener('click', () => { const c = cards.ios; if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    } else status.innerHTML = `<p class="in-txt">${h(N('manual_status'))}</p>`;
  };
  promptListeners.add(render);
  render();
  // iPhone 4-step stepper
  const st = $('[data-in-steps]', root);
  if (st) {
    let i = 0;
    const steps = $$('[data-in-step]', st);
    const dots = $$('[data-in-dot]', st);
    const show = () => {
      steps.forEach((s, k) => { s.hidden = k !== i; });
      dots.forEach((d, k) => { d.classList.toggle('is-on', k === i); d.classList.toggle('is-done', k < i); d.setAttribute('aria-current', k === i ? 'step' : 'false'); });
      $('[data-in-of]', st).textContent = N('step_of', { n: i + 1, total: steps.length }).toUpperCase();
      $('[data-in-back]', st).disabled = i === 0;
      $('[data-in-next]', st).textContent = i === steps.length - 1 ? N('restart') : N('next');
    };
    st.addEventListener('click', (e) => {
      if (e.target.closest('[data-in-back]') && i > 0) { i -= 1; show(); }
      else if (e.target.closest('[data-in-next]')) { i = i === steps.length - 1 ? 0 : i + 1; show(); }
      else { const d = e.target.closest('[data-in-dot]'); if (d) { i = Number(d.getAttribute('data-in-dot')); show(); } }
    });
    show();
  }
}
