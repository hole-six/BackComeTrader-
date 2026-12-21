/* BackComTrader app shell runtime (ES module). OWNER: app builder 1.
 * App shell behaviour (REA ledger APP-52…APP-68; v2 shell 2026-12-02): auth guard + email gate, loading splash,
 * sidebar groups + collapse, drawer, dropdown menus, language switch (keeps route + query), theme (localStorage
 * "theme"), live ticker (REST snapshot + Binance spot/futures WebSockets), notifications polling (60 s) and the demo badge.
 *
 *   import { ready, getUser, toast, notifIcon, notifHref } from '/assets/js/app/shell.js';
 *   const user = await ready;            // resolves after the guard (never resolves on a redirect)
 */
import { boot, lang, uiLang, t, appHref, appPath, api, auth, ls, fmt, isDemo } from './api.js';
import { mountSupportWidget } from './support-widget.js';
// In-app router (owner 2026-12-03): smooth page swaps with a fixed sidebar; also remembers the app page for the Back
// button on the chart / blog / library. Evaluated before any page module (they all import this file).
import './router.js';

const D = document, W = window, H = D.documentElement;
const $ = (s, r = D) => r.querySelector(s);
const $$ = (s, r = D) => Array.from(r.querySelectorAll(s));
const escH = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const toast = (msg, o) => { if (W.BC && W.BC.toast) W.BC.toast(msg, o); };

// ----------------------------------------------------------------------------------------------- demo badge
function showDemo() { $$('[data-demo-badge]').forEach((b) => { b.hidden = false; }); }
W.addEventListener('bct:demo', showDemo);
if (isDemo()) showDemo();

// ----------------------------------------------------------------------------------------------- theme (APP-68)
function applyThemeLabels() {
  const light = H.getAttribute('data-theme') === 'light';
  $$('[data-theme-toggle]').forEach((b) => {
    b.setAttribute('aria-label', light ? b.dataset.lDark : b.dataset.lLight);
    b.title = light ? b.dataset.tDark : b.dataset.tLight;
    const l = $('.ap-theme-l', b); if (l) l.textContent = light ? l.dataset.dark : l.dataset.light;
  });
}
export function setTheme(th) {
  H.setAttribute('data-theme', th);
  ls.set('theme', th); ls.set('bc-theme', th);
  const m = $('meta[name="theme-color"]'); if (m) m.setAttribute('content', th === 'light' ? '#F6F5F1' : '#0B0B0C');
  applyThemeLabels();
  W.dispatchEvent(new CustomEvent('bc:theme', { detail: { theme: th } }));
}
D.addEventListener('click', (e) => {
  const b = e.target.closest('[data-theme-toggle]');
  if (b) setTheme(H.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
});
applyThemeLabels();

// ----------------------------------------------------------------------------------------------- language (APP-67)
// Any language of the site registry (boot.alt = the app URL of every language). The choice is remembered on this device
// (localStorage bc-lang, the same key as the public site switcher) and, when signed in, on the account (users.locale: e-mails, Telegram and push follow it).
// A language without translated app pages yet opens the redirect stub of the English app.
export function switchLanguage(code) {
  if (!code || code === uiLang) return Promise.resolve();
  const base = (boot.alt && boot.alt[code]) || (code === 'vi' ? '/vi' + location.pathname : location.pathname.replace(/^\/[a-z]{2}(?=\/app)/, ''));
  ls.set('bc-lang', code);
  const go = () => location.assign(base + location.search + location.hash);
  const saved = auth.me().then((u) => (u ? api.put('/api/user/profile', { locale: code }) : null)).catch(() => null);
  return Promise.race([saved, new Promise((r) => setTimeout(r, 700))]).then(go);
}
D.addEventListener('click', (e) => {
  const b = e.target.closest('[data-lang]'); if (!b) return;
  const code = b.getAttribute('data-lang');
  if (code === uiLang) { closeAllDd(); return; }
  switchLanguage(code);
});

// ----------------------------------------------------------------------------------------------- dropdowns
function closeAllDd(except) {
  $$('[data-dd].is-open').forEach((dd) => { if (dd === except) return; dd.classList.remove('is-open'); const b = $('[data-dd-btn]', dd); if (b) b.setAttribute('aria-expanded', 'false'); const p = b && b.nextElementSibling; if (p) p.hidden = true; });
}
D.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-dd-btn]');
  if (btn) {
    const dd = btn.closest('[data-dd]'); const panel = btn.nextElementSibling; const open = !dd.classList.contains('is-open');
    closeAllDd(dd);
    dd.classList.toggle('is-open', open); btn.setAttribute('aria-expanded', String(open)); if (panel) panel.hidden = !open;
    if (open) dd.dispatchEvent(new CustomEvent('dd:open', { bubbles: true }));
    return;
  }
  if (!e.target.closest('[data-dd]')) closeAllDd();
  else if (e.target.closest('.ap-menu a, .ap-menu-item')) closeAllDd();
});
D.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeAllDd(); closeDrawer(); } });

// ----------------------------------------------------------------------------------------------- sidebar groups + collapse (APP-53/54)
D.addEventListener('click', (e) => {
  const g = e.target.closest('[data-group-toggle]'); if (!g) return;
  const li = g.closest('[data-group]'); const sub = li.querySelector('ul');
  const open = !li.classList.contains('is-open');
  if (H.classList.contains('ap-collapsed') && g.closest('.ap-aside')) { H.classList.remove('ap-collapsed'); syncCollapse(); }
  li.classList.toggle('is-open', open); g.setAttribute('aria-expanded', String(open));
  if (open) { sub.hidden = false; sub.animate && sub.animate([{ height: '0px', opacity: 0 }, { height: sub.scrollHeight + 'px', opacity: 1 }], { duration: 200, easing: 'ease-out' }); }
  else if (sub.animate) { const a = sub.animate([{ height: sub.scrollHeight + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 200, easing: 'ease-in' }); a.onfinish = () => { sub.hidden = true; }; }
  else sub.hidden = true;
});
function syncCollapse() {
  const c = H.classList.contains('ap-collapsed');
  $$('[data-collapse]').forEach((b) => b.setAttribute('aria-pressed', String(c)));
}
D.addEventListener('click', (e) => { if (e.target.closest('[data-collapse]')) { H.classList.toggle('ap-collapsed'); syncCollapse(); syncGroups(); } });

// ----------------------------------------------------------------------------------------------- expandable nav groups (Bot EA)
// Markup: src/pages/app/_shell.mjs navGroup() (sidebar + drawer). Open state per group key, remembered in localStorage
// ("bct_navgrp_<key>" = 1 / 0); a group whose child is the current page is always open. On the collapsed desktop rail the
// children show in a flyout next to the icon (hover, focus or tap) instead of the inline list.
const GRP_KEY = (k) => 'bct_navgrp_' + k;
const grpStore = { get(k) { try { return localStorage.getItem(GRP_KEY(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(GRP_KEY(k), v ? '1' : '0'); } catch (e) { /* storage blocked */ } } };
const grpOpen = {}; // key -> boolean (inline open state)
const railCollapsed = (li) => H.classList.contains('ap-collapsed') && !!li.closest('.ap-aside') && W.matchMedia('(min-width: 1024px)').matches;
function grpActive(li) { return !!li.querySelector('.ap-grp-panel a[aria-current="page"]'); }
function paintGroup(li) {
  const key = li.dataset.navgrp, btn = $('[data-grp-btn]', li); if (!btn) return;
  const act = grpActive(li);
  li.classList.toggle('has-active', act); btn.classList.toggle('is-current', act);
  const sq = $('.ap-dsq', btn); if (sq) sq.classList.toggle('is-on', act);
  const open = railCollapsed(li) ? li.classList.contains('is-fly') : !!grpOpen[key];
  btn.setAttribute('aria-expanded', String(open));
  li.classList.toggle('is-open', open); // split rows (a parent that is a link + a chevron button): the panel follows the li
}
function syncGroups(fromRouter) {
  $$('[data-navgrp]').forEach((li) => {
    const key = li.dataset.navgrp;
    if (!(key in grpOpen)) { const s = grpStore.get(key); grpOpen[key] = s === '1'; }
    if (grpActive(li) && (fromRouter || !grpOpen.__init)) grpOpen[key] = true; // auto-expand on a child page
    if (!railCollapsed(li)) closeFly(li);
    paintGroup(li);
  });
  grpOpen.__init = true;
}
function toggleGroup(li) {
  const key = li.dataset.navgrp; const open = !grpOpen[key];
  grpOpen[key] = open; grpStore.set(key, open);
  $$(`[data-navgrp="${key}"]`).forEach(paintGroup);
}
// flyout (collapsed rail): the panel is position:fixed next to the button (escapes the rail's overflow clip)
let flyTimer = 0;
function openFly(li) {
  $$('[data-navgrp].is-fly').forEach((x) => { if (x !== li) closeFly(x); });
  clearTimeout(flyTimer);
  const btn = $('[data-grp-btn]', li), panel = $('.ap-grp-panel', li); if (!btn || !panel) return;
  const r = ($('.ap-grp-row', li) || btn).getBoundingClientRect();
  panel.style.setProperty('--fly-top', Math.max(8, Math.min(r.top - 6, W.innerHeight - 200)) + 'px');
  panel.style.setProperty('--fly-left', (r.right + 10) + 'px');
  li.classList.add('is-fly'); paintGroup(li);
}
function closeFly(li) { if (!li.classList.contains('is-fly')) return; li.classList.remove('is-fly'); paintGroup(li); }
D.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-grp-btn]');
  if (btn) {
    const li = btn.closest('[data-navgrp]'); if (!li) return;
    if (railCollapsed(li)) { if (li.classList.contains('is-fly')) closeFly(li); else openFly(li); }
    else toggleGroup(li);
    return;
  }
  const fly = e.target.closest('[data-navgrp].is-fly');
  if (fly && e.target.closest('a')) { closeFly(fly); return; }
  if (!fly) $$('[data-navgrp].is-fly').forEach(closeFly);
});
D.addEventListener('mouseover', (e) => {
  const li = e.target.closest && e.target.closest('.ap-aside [data-navgrp]');
  if (li && railCollapsed(li)) { clearTimeout(flyTimer); if (!li.classList.contains('is-fly')) openFly(li); }
});
D.addEventListener('mouseout', (e) => {
  const li = e.target.closest && e.target.closest('.ap-aside [data-navgrp].is-fly'); if (!li) return;
  if (e.relatedTarget && li.contains(e.relatedTarget)) return;
  clearTimeout(flyTimer); flyTimer = setTimeout(() => closeFly(li), 220);
});
D.addEventListener('focusin', (e) => {
  const li = e.target.closest && e.target.closest('.ap-aside [data-navgrp]');
  $$('[data-navgrp].is-fly').forEach((x) => { if (x !== li) closeFly(x); });
});
D.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const li = $('[data-navgrp].is-fly'); if (!li) return;
  closeFly(li); const b = $('[data-grp-btn]', li); if (b) b.focus();
});
D.addEventListener('scroll', () => $$('[data-navgrp].is-fly').forEach(closeFly), { passive: true, capture: true }); // page or rail scroll
W.addEventListener('resize', () => syncGroups());
W.addEventListener('app:navigate', () => syncGroups(true));
syncGroups();
requestAnimationFrame(() => requestAnimationFrame(() => H.classList.add('ap-grp-ready'))); // animate user toggles only

// ----------------------------------------------------------------------------------------------- drawer + mobile top bar (APP-56)
let lastFocus = null, drawerHideTimer = 0, drawerOpenFrame = 0;
function openDrawer() {
  const d = $('#ap-drawer'); if (!d) return; lastFocus = D.activeElement;
  clearTimeout(drawerHideTimer);
  cancelAnimationFrame(drawerOpenFrame);
  d.hidden = false; $('[data-drawer-scrim]').hidden = false;
  drawerOpenFrame = requestAnimationFrame(() => { H.classList.add('ap-drawer-open'); });
  $$('[data-drawer-open]').forEach((b) => b.setAttribute('aria-expanded', 'true'));
  const x = $('[data-drawer-close]', d); if (x) x.focus();
}
function closeDrawer() {
  const d = $('#ap-drawer'); if (!d || d.hidden) return;
  cancelAnimationFrame(drawerOpenFrame);
  clearTimeout(drawerHideTimer);
  H.classList.remove('ap-drawer-open');
  $$('[data-drawer-open]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  drawerHideTimer = setTimeout(() => { d.hidden = true; $('[data-drawer-scrim]').hidden = true; }, 260);
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
D.addEventListener('click', (e) => {
  if (e.target.closest('[data-drawer-open]')) openDrawer();
  else if (e.target.closest('[data-drawer-close]') || e.target.closest('[data-drawer-scrim]')) closeDrawer();
  else if (e.target.closest('#ap-drawer a')) closeDrawer();
});
const mtop = $('[data-mtop]');
if (mtop) {
  const onScroll = () => mtop.classList.toggle('is-scrolled', W.scrollY > 8);
  W.addEventListener('scroll', onScroll, { passive: true }); onScroll();
}

// ----------------------------------------------------------------------------------------------- user fill + auth guard (APP-57/58)
let currentUser = null;
export const getUser = () => currentUser;
function fillUser(u) {
  const name = (u && (u.name || u.email)) || 'User';
  $$('[data-u-name]').forEach((e) => { e.textContent = name; e.title = name; });
  $$('[data-u-email]').forEach((e) => { e.textContent = (u && u.email) || ''; e.title = (u && u.email) || ''; });
  const legacyAdmin = u?.role === 'user' && u.email?.toLowerCase() === 'administrator@local.invalid';
  $$('[data-legacy-admin-note]').forEach((e) => { e.hidden = !legacyAdmin; });
  $$('[data-u-avatar]').forEach((e) => {
    if (u && u.avatar) e.innerHTML = `<img src="${escH(fmt.assetUrl(u.avatar))}" alt="${escH(name)}">`;
    else e.innerHTML = `<span data-u-initial>${escH(fmt.initial(u))}</span>`;
  });
  $$('[data-u-tierchip]').forEach((e) => { if (u && u.tier) { e.textContent = u.tier; e.hidden = false; } });
  $$('[data-u-uid]').forEach((e) => { e.textContent = u && u.uid ? 'UID ' + u.uid : ''; });
}
// in-app navigation (router.js) swaps <main>: its [data-u-*] slots (dashboard greeting name, UID) are filled again
W.addEventListener('app:navigate', () => { if (currentUser) fillUser(currentUser); });
function finishBoot() { H.classList.remove('ap-boot'); const s = $('[data-splash]'); if (s) s.remove(); }
/** Admin / staff accounts get a clear way into the admin panel from anywhere in the user app. */
function showAdminEntry(u) {
  const role = u && (u.role || (u.user && u.user.role));
  if (!(role === 'admin' || role === 'staff' || role === 'editor' || (u && u.is_admin)) || $('[data-admin-entry]')) return;
  // shell markup (_shell.mjs RESOURCES "admin"): sidebar, drawer and user-menu links rendered hidden for everyone else
  $$('[data-admin-link]').forEach((e) => { e.hidden = false; });
  const en = lang === 'en' || /^\/en\b/.test(location.pathname) || (H.lang || '').startsWith('en');
  const a = document.createElement('a');
  a.href = en ? '/en/admin' : '/admin';
  a.setAttribute('data-admin-entry', '');
  a.textContent = (role === 'admin' ? '★ ' : '') + (en ? 'Admin panel' : 'Trang quản trị');
  a.style.cssText = 'position:fixed;right:16px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:60;padding:10px 16px;border-radius:999px;background:linear-gradient(135deg,#FFD457,#F2B50C);color:#141416;font:700 13px/1 var(--font-sans,system-ui);box-shadow:0 8px 24px rgba(0,0,0,.35);text-decoration:none';
  document.body.appendChild(a);
  const role0 = $$('[data-u-tier], .ap-tier, [data-tier]');
  role0.forEach((e) => { e.textContent = role === 'admin' ? 'Admin' : e.textContent; });
}

let supportWidget;
export const ready = new Promise((resolve) => {
  if (boot.public) { finishBoot(); resolve(null); return; }
  auth.me().then((u) => {
    if (!u) {
      const cb = encodeURIComponent(location.pathname + location.search + location.hash);
      location.replace(appHref('/login') + '?callbackUrl=' + cb);
      return;
    }
    if (u.email_verified_at === null && appPath() !== '/verify-email') { location.replace(appHref('/verify-email')); return; }
    currentUser = u; ls.set('user_info', JSON.stringify({ id: u.id, name: u.name, email: u.email }));
    fillUser(u); finishBoot();
    showAdminEntry(u);
    W.BCTApp.user = u;
    W.dispatchEvent(new CustomEvent('app:user', { detail: u }));
    resolve(u);
    supportWidget = mountSupportWidget({
      api, write: (path, payload) => api.request('POST', path, payload),
      label: (vi, en) => lang === 'vi' ? vi : en,
      href: id => appHref(id ? `/support/ticket?id=${id}` : '/support'),
      refreshUnread: () => notifications.refresh?.(),
    });
    startNotifications();
  }).catch(() => { finishBoot(); resolve(null); });
});
W.BCTApp = Object.assign(W.BCTApp || {}, { ready, getUser, setTheme, toast });

// ----------------------------------------------------------------------------------------------- live ticker (APP-61…63)
export const INSTRUMENTS = [
  { key: 'XAU', label: 'XAU/USD', binance: 'XAUUSDT', source: 'fut', digits: 2, group: 'metal' },
  { key: 'BTC', label: 'BTC', binance: 'BTCUSDT', source: 'spot', digits: 0, group: 'crypto' },
  { key: 'EUR', label: 'EUR/USD', binance: 'EURUSDT', source: 'spot', digits: 4, group: 'fx' },
  { key: 'ETH', label: 'ETH', binance: 'ETHUSDT', source: 'spot', digits: 2, group: 'crypto' },
  { key: 'XAG', label: 'XAG/USD', binance: 'XAGUSDT', source: 'fut', digits: 3, group: 'metal' },
  { key: 'WTI', label: 'WTI', binance: 'CLUSDT', source: 'fut', digits: 2, group: 'energy' },
  { key: 'SOL', label: 'SOL', binance: 'SOLUSDT', source: 'spot', digits: 2, group: 'crypto' },
  { key: 'BRENT', label: 'Brent', binance: 'BZUSDT', source: 'fut', digits: 2, group: 'energy' },
  { key: 'BNB', label: 'BNB', binance: 'BNBUSDT', source: 'spot', digits: 2, group: 'crypto' },
  { key: 'SPY', label: 'S&P 500 (SPY)', binance: 'SPYUSDT', source: 'fut', digits: 2, group: 'equity' },
  { key: 'XRP', label: 'XRP', binance: 'XRPUSDT', source: 'spot', digits: 4, group: 'crypto' },
  { key: 'QQQ', label: 'Nasdaq (QQQ)', binance: 'QQQUSDT', source: 'fut', digits: 2, group: 'equity' },
  { key: 'DOGE', label: 'DOGE', binance: 'DOGEUSDT', source: 'spot', digits: 5, group: 'crypto' },
  { key: 'XPT', label: 'XPT/USD', binance: 'XPTUSDT', source: 'fut', digits: 2, group: 'metal' },
  { key: 'TON', label: 'TON', binance: 'TONUSDT', source: 'spot', digits: 3, group: 'crypto' },
  { key: 'NVDA', label: 'NVDA', binance: 'NVDAUSDT', source: 'fut', digits: 2, group: 'equity' },
  { key: 'ADA', label: 'ADA', binance: 'ADAUSDT', source: 'spot', digits: 4, group: 'crypto' },
  { key: 'TSLA', label: 'TSLA', binance: 'TSLAUSDT', source: 'fut', digits: 2, group: 'equity' },
  { key: 'LINK', label: 'LINK', binance: 'LINKUSDT', source: 'spot', digits: 2, group: 'crypto' },
  { key: 'TRX', label: 'TRX', binance: 'TRXUSDT', source: 'spot', digits: 4, group: 'crypto' },
  { key: 'SUI', label: 'SUI', binance: 'SUIUSDT', source: 'spot', digits: 4, group: 'crypto' },
  { key: 'AVAX', label: 'AVAX', binance: 'AVAXUSDT', source: 'spot', digits: 2, group: 'crypto' },
];
const BY_SYMBOL = Object.fromEntries(INSTRUMENTS.map((m) => [m.binance, m]));
const ICON_FILES = { BTC: 'crypto/btc', ETH: 'crypto/eth', BNB: 'crypto/bnb', DOGE: 'crypto/doge', ADA: 'crypto/ada', EUR: 'flags/eu' };
/** Pure ports used by the parity suite. */
export const backoff = (n) => Math.min(30000, 1000 * 2 ** (n - 1));
/** map (optional) = { BINANCESYMBOL: key } like the ported vector; default = every instrument. */
export function wsQuote(msg, map) {
  const a = msg && msg.data; const k = a && (map ? map[a.s] : BY_SYMBOL[a.s] && BY_SYMBOL[a.s].key); if (!k) return null;
  const p = Number(a.c), c = Number(a.P);
  return Number.isFinite(p) && p > 0 ? { key: k, price: p, changePct: c } : null;
}
export const marqueeSeconds = (w) => Math.max(20, Math.round(w / 60));
export const badgeText = (n) => (n > 0 ? (n > 9 ? '9+' : String(n)) : null);

function initTicker() {
  const root = $('[data-ticker]'); if (!root) return;
  // The price ticker lives in the desktop header. Avoid REST and WebSocket work while that header is hidden.
  const desktop = W.matchMedia('(min-width: 1024px)');
  const mask = $('.ap-tick-mask', root), pill = $('[data-live]', root);
  const L24 = root.dataset.lChange || '24h change';
  let quotes = {}, flash = {}, pending = {}, flashTimer = 0, track = null, firstList = null;
  const sockets = {}, attempts = {}, retry = {};
  let running = false, pollTimer = 0, quoteTimer = 0;
  const live = () => Object.values(sockets).some((s) => s && s.readyState === 1);
  const setLive = () => {
    const on = live(); pill.classList.toggle('is-on', on);
    pill.title = on ? pill.dataset.lLive : pill.dataset.lWait;
  };
  const itemHtml = (m, q) => {
    const up = q.changePct >= 0, f = flash[m.key];
    const ic = ICON_FILES[m.key] ? `<img src="/assets/img/brokers/symbols/${ICON_FILES[m.key]}.svg" alt="" width="15" height="15" decoding="async" class="ap-tk-img">` : `<span class="ap-tk-dot is-${m.group}" aria-hidden="true"></span>`;
    return `<li class="ap-tk" data-k="${m.key}" title="${escH(m.label)} · ${escH(L24)}: ${up ? '+' : ''}${q.changePct.toFixed(2)}%"><span class="ap-tk-l">${ic}${escH(m.label)}</span><span class="ap-tk-p${f ? ' is-' + f : ''}">${fmt.price(q.price, m.digits)}</span><span class="ap-tk-c ${up ? 'is-up' : 'is-down'}">${up ? '▲' : '▼'}${Math.abs(q.changePct).toFixed(2)}%</span><span class="ap-tk-sep" aria-hidden="true"></span></li>`;
  };
  const render = () => {
    const rows = INSTRUMENTS.filter((m) => quotes[m.key]);
    if (!rows.length) return;
    const html = rows.map((m) => itemHtml(m, quotes[m.key])).join('');
    if (track && firstList.children.length !== rows.length) track = null; // instrument set grew: rebuild once
    if (!track) {
      mask.innerHTML = `<div class="lg-marquee ap-tick-track"><ul class="ap-tk-list">${html}</ul><ul class="ap-tk-list" aria-hidden="true">${html}</ul></div>`;
      track = mask.firstChild; firstList = track.firstChild;
      const size = () => track.style.setProperty('--lg-marquee-duration', marqueeSeconds(firstList.scrollWidth) + 's');
      size(); if (W.ResizeObserver) new ResizeObserver(size).observe(firstList);
    } else {
      // patch in place so the marquee animation does not restart
      for (const list of track.children) {
        for (const m of rows) {
          const li = list.querySelector(`[data-k="${m.key}"]`);
          if (!li) continue;
          const q = quotes[m.key], up = q.changePct >= 0, f = flash[m.key];
          const p = li.children[1], c = li.children[2];
          p.textContent = fmt.price(q.price, m.digits); p.className = 'ap-tk-p' + (f ? ' is-' + f : '');
          c.textContent = (up ? '▲' : '▼') + Math.abs(q.changePct).toFixed(2) + '%'; c.className = 'ap-tk-c ' + (up ? 'is-up' : 'is-down');
          li.title = `${m.label} · ${L24}: ${up ? '+' : ''}${q.changePct.toFixed(2)}%`;
        }
      }
    }
  };
  const apply = (next) => {
    const fl = {};
    for (const [k, q] of Object.entries(next)) { const old = quotes[k] && quotes[k].price; if (old && q.price !== old) fl[k] = q.price > old ? 'up' : 'down'; }
    quotes = Object.assign({}, quotes, next);
    if (Object.keys(fl).length) { flash = fl; clearTimeout(flashTimer); flashTimer = setTimeout(() => { flash = {}; render(); }, 700); }
    render();
  };
  // REST snapshot: our API first, then the public keyless Binance REST, then the demo snapshot.
  async function snapshot() {
    const r = await api.get('/api/market/ticker');
    if (!running) return;
    if (r.ok && !r.demo && r.data && Array.isArray(r.data.quotes) && r.data.quotes.length) { apply(Object.fromEntries(r.data.quotes.map((q) => [q.key, q]))); return; }
    const got = {};
    try {
      const spot = INSTRUMENTS.filter((m) => m.source === 'spot').map((m) => m.binance);
      const res = await fetch('https://data-api.binance.vision/api/v3/ticker/24hr?symbols=' + encodeURIComponent(JSON.stringify(spot)));
      if (res.ok) for (const x of await res.json()) { const q = wsQuote({ data: { s: x.symbol, c: x.lastPrice, P: x.priceChangePercent } }); if (q) got[q.key] = q; }
    } catch (e) {}
    if (!running) return;
    try {
      const res = await fetch('https://fapi.binance.com/fapi/v1/ticker/24hr');
      if (res.ok) for (const x of await res.json()) { if (!BY_SYMBOL[x.symbol] || BY_SYMBOL[x.symbol].source !== 'fut') continue; const q = wsQuote({ data: { s: x.symbol, c: x.lastPrice, P: x.priceChangePercent } }); if (q) got[q.key] = q; }
    } catch (e) {}
    if (!running) return;
    if (Object.keys(got).length) { apply(got); return; }
    if (r.ok && r.data && Array.isArray(r.data.quotes)) apply(Object.fromEntries(r.data.quotes.map((q) => [q.key, q])));
  }
  const streamUrl = (src) => (src === 'spot' ? 'wss://stream.binance.com:9443/stream?streams=' : 'wss://fstream.binance.com/market/stream?streams=')
    + INSTRUMENTS.filter((m) => m.source === src).map((m) => m.binance.toLowerCase() + '@ticker').join('/');
  function connect(src) {
    if (!running || sockets[src] || !('WebSocket' in W)) return;
    let ws; try { ws = new WebSocket(streamUrl(src)); } catch (e) { return; }
    sockets[src] = ws;
    ws.onopen = () => { attempts[src] = 0; setLive(); };
    ws.onmessage = (ev) => { try { const q = wsQuote(JSON.parse(ev.data)); if (q) pending[q.key] = q; } catch (e) {} };
    ws.onclose = () => {
      if (sockets[src] !== ws) return;
      delete sockets[src];
      setLive();
      if (!running) return;
      const n = attempts[src] = (attempts[src] || 0) + 1;
      retry[src] = setTimeout(() => connect(src), backoff(n));
    };
    ws.onerror = () => ws.close();
  }
  function closeAll() { for (const s of ['spot', 'fut']) { clearTimeout(retry[s]); const ws = sockets[s]; delete sockets[s]; if (ws) ws.close(); } setLive(); }
  const poll = () => {
    clearTimeout(pollTimer);
    if (!running) return;
    pollTimer = setTimeout(async () => { if (!live()) await snapshot(); poll(); }, 30000);
  };
  const stop = () => {
    running = false; pending = {};
    clearTimeout(pollTimer); clearTimeout(flashTimer); clearInterval(quoteTimer);
    closeAll();
  };
  const sync = () => {
    const visible = desktop.matches && D.visibilityState === 'visible';
    if (visible === running) return;
    if (!visible) { stop(); return; }
    running = true;
    quoteTimer = setInterval(() => { if (Object.keys(pending).length) { const p = pending; pending = {}; apply(p); } }, 1000);
    snapshot(); connect('spot'); connect('fut'); poll();
  };
  desktop.addEventListener('change', sync);
  D.addEventListener('visibilitychange', sync);
  W.addEventListener('pagehide', stop);
  W.addEventListener('pageshow', sync);
  sync();
}

// ----------------------------------------------------------------------------------------------- notifications (APP-64/65)
const NIC = {
  transaction_approved: ['ok', '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.3 2.3 4.7-4.8"/>'],
  transaction_rejected: ['bad', '<circle cx="12" cy="12" r="8.5"/><path d="m9 9 6 6M15 9l-6 6"/>'],
  forex_approved: ['ok', '<path d="M4 4v16h16"/><path d="m7.5 14.5 3.5-4 3 2.5 4.5-6"/>'],
  ticket_reply: ['info', '<path d="M4 12a8 8 0 1 1 3.4 6.5L4 19.5l1.1-3.3A7.9 7.9 0 0 1 4 12Z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/>'],
  wallet_verified: ['ok', '<path d="M12 3.5 4.5 6.5v5.2c0 4.4 3.2 7.8 7.5 8.8 4.3-1 7.5-4.4 7.5-8.8V6.5z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>'],
  wallet_rejected: ['bad', '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4M12 17h.01"/>'],
  deposit: ['ok', '<path d="M12 4v11M7 10.5l5 5 5-5M4.5 19.5h15"/>'],
  _: ['muted', '<path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>'],
};
export function notifIcon(n) {
  if (n.exchange_logo) return `<span class="ap-ni"><img src="${escH(fmt.assetUrl(n.exchange_logo))}" alt=""></span>`;
  const [tone, p] = NIC[n.type] || NIC._;
  return `<span class="ap-ni is-${tone}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg></span>`;
}
export function notifHref(n) {
  if (n.link && n.link[0] === '/') return appHref(n.link.replace(/^\/(vi\/)?app/, ''));
  const ty = String(n.type || '');
  if (ty.startsWith('transaction') || ty === 'deposit') return appHref('/rebates/transactions');
  if (ty.startsWith('forex')) return appHref('/rebates/forex');
  if (ty.startsWith('ticket')) return appHref('/support');
  if (ty.startsWith('wallet')) return appHref('/settings/wallets');
  return appHref('/notifications');
}
export function notifItemHtml(n, compact = true) {
  return `<a href="${escH(notifHref(n))}" class="ap-nitem${n.read ? '' : ' is-unread'}" data-nid="${escH(n.id)}">${notifIcon(n)}<span class="ap-nbody"><span class="ap-ntitle">${escH(n.title)}</span>${compact ? '' : `<span class="ap-nmsg">${escH(n.message || '')}</span>`}<span class="ap-ntime">${escH(fmt.timeAgo(n.created_at))}</span></span>${n.read ? '' : '<span class="ap-ndot" aria-hidden="true"></span>'}</a>`;
}
export const notifications = { items: [], loaded: false, unread: 0, refresh: null, markRead: null, markAllRead: null };
function startNotifications() {
  const list = $('[data-notif-list]'); const count = $('[data-notif-count]'); const all = $('[data-notif-readall]');
  const paint = () => {
    const items = notifications.items; const unread = items.filter((n) => n.read !== true).length; notifications.unread = unread;
    const b = badgeText(unread);
    $$('[data-bell-badge]').forEach((e) => { e.hidden = !b; e.textContent = b || ''; });
    const supportUnread = items.filter(n => !n.read && n.type === 'ticket_reply').length;
    const supportBadge = badgeText(supportUnread);
    $$('[data-support-badge]').forEach(e => { e.hidden = !supportBadge; e.textContent = supportBadge || ''; });
    supportWidget?.updateBadge(supportUnread);
    if (count) { count.hidden = !unread; count.textContent = count.dataset.tpl.replace('{n}', unread); }
    if (all) all.hidden = !unread;
    if (list && notifications.loaded) list.innerHTML = items.length ? items.slice(0, 6).map((n) => notifItemHtml(n)).join('') : `<div class="ap-notif-empty"><span class="ap-notif-empty-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/></svg></span><p>${escH(list.dataset.empty)}</p></div>`;
    W.dispatchEvent(new CustomEvent('app:notifications', { detail: notifications }));
  };
  notifications.refresh = async () => {
    const r = await api.get('/api/user/notifications');
    if (r.ok && Array.isArray(r.data)) {
      if (notifications.loaded && JSON.stringify(notifications.items) === JSON.stringify(r.data)) return;
      notifications.items = r.data; notifications.loaded = true; paint();
    }
    else if (!notifications.loaded) { notifications.loaded = true; paint(); }
  };
  notifications.markRead = async (id) => {
    const n = notifications.items.find((x) => String(x.id) === String(id)); if (!n || n.read) return;
    n.read = true; paint(); api.patch(`/api/user/notifications/${id}/read`);
  };
  notifications.markAllRead = async () => { notifications.items.forEach((n) => { n.read = true; }); paint(); await api.patch('/api/user/notifications/read-all'); };
  D.addEventListener('click', (e) => {
    const a = e.target.closest('[data-nid]'); if (a) notifications.markRead(a.dataset.nid);
    if (e.target.closest('[data-notif-readall]')) { e.preventDefault(); notifications.markAllRead(); }
  });
  D.addEventListener('dd:open', (e) => { if (e.target.matches('[data-bell]')) notifications.refresh(); });
  notifications.refresh();
  setInterval(() => { if (!D.hidden) notifications.refresh(); }, 12000);
  W.addEventListener('focus', () => notifications.refresh());
  D.addEventListener('visibilitychange', () => { if (!D.hidden) notifications.refresh(); });
}

if (!boot.public) initTicker();
