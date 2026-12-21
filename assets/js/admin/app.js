/* BackComTrader admin: shell runtime, auth guard and client router. OWNER: admin-ui.
 * The API confirms the single configured admin before this shell shows any management tools.
 * Router: same-language /admin links are handled with pushState; each screen lives in screens/<mod>.js and exports a
 * function named after its screen key: export async function users(ctx) {...}. ctx = {el, params, query, route, user,
 * nav(path), setTitle, onCleanup(fn), refreshCounts()}. */
import { $, $$, D, W, esc, L, lang, uiLang, tr, boot as adBoot, adminHref, adminPath, appHref, ls, ss, initial, userName } from './core.js';
import { api, isDemo, listOf, request } from './api.js';
import { matchRoute, navActive, navLinks, navLabel, NAV } from './routes.js';
import { icon, popover, closePopovers, toast, errorBox, openDialog, featureOff, pageHeader } from './ui.js';
import { cryptoOn, supportedNames } from './venues.js';
import { mountSupportWidget } from '../app/support-widget.js';

const H = D.documentElement;
const state = { user: null, cleanup: [], seq: 0, counts: {} };
let supportWidget;
W.__adState = state;

// ------------------------------------------------------------------------------------------------ theme
function paintTheme() {
  const light = H.getAttribute('data-theme') === 'light';
  $$('[data-th-dark]').forEach((e) => { e.hidden = light; });
  $$('[data-th-light]').forEach((e) => { e.hidden = !light; });
  const m = $('meta[name="theme-color"]'); if (m) m.setAttribute('content', light ? '#F5F4EF' : '#0B0B0C');
}
function setTheme(t) { H.setAttribute('data-theme', t); ls.set('theme', t); ls.set('bc-theme', t); paintTheme(); W.dispatchEvent(new CustomEvent('ad:theme', { detail: t })); }
const toggleTheme = () => setTheme(H.getAttribute('data-theme') === 'light' ? 'dark' : 'light');

// ------------------------------------------------------------------------------------------------ sidebar
const NAV_KEY = 'admin-nav-open-v1';
function navOpenMap() { return ls.json(NAV_KEY, {}); }
function paintNav(path) {
  const all = NAV.flatMap((g) => g.items);
  let act = null;
  for (const it of all) for (const h of it.children ? it.children.map((c) => c.href) : [it.href]) if (h && navActive(path, h) && (!act || h.length > act.length)) act = h;
  $$('.ad-nav a[data-href]').forEach((a) => { const on = a.dataset.href === act; a.classList.toggle('is-active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $$('.ad-nav-p').forEach((p) => { const has = !!p.querySelector('a.is-active'); p.classList.toggle('has-active', has); if (has) { p.classList.add('is-open'); $('[data-nav-p]', p).setAttribute('aria-expanded', 'true'); } });
  const open = navOpenMap();
  $$('.ad-nav-g').forEach((g) => {
    const id = g.dataset.group; const forced = !!g.querySelector('a.is-active');
    const closed = !forced && !(open[id] ?? !NAV.find((group) => group.id === id)?.collapsed);
    g.classList.toggle('is-closed', closed); $('[data-nav-g]', g).setAttribute('aria-expanded', String(!closed));
  });
}
function wireNav() {
  D.addEventListener('click', (e) => {
    const gh = e.target.closest('[data-nav-g]');
    if (gh) { const g = gh.closest('.ad-nav-g'); const closed = !g.classList.contains('is-closed'); g.classList.toggle('is-closed', closed); gh.setAttribute('aria-expanded', String(!closed)); const m = navOpenMap(); m[g.dataset.group] = !closed; ls.setJson(NAV_KEY, m); return; }
    const p = e.target.closest('[data-nav-p]');
    if (p) { const li = p.closest('.ad-nav-p'); const o = !li.classList.contains('is-open'); li.classList.toggle('is-open', o); p.setAttribute('aria-expanded', String(o)); return; }
    if (e.target.closest('[data-drawer-open]')) { openDrawer(true); return; }
    if (e.target.closest('[data-drawer-close]')) { openDrawer(false); return; }
    if (e.target.closest('[data-theme-toggle]')) { toggleTheme(); return; }
    if (e.target.closest('[data-cmd]')) { openCmd(); return; }
    const n = e.target.closest('[data-notif]'); if (n) { e.stopPropagation(); if (n.getAttribute('aria-expanded') === 'true') closePopovers(); else openNotif(n); return; }
    const u = e.target.closest('[data-user]'); if (u) { e.stopPropagation(); if (u.getAttribute('aria-expanded') === 'true') closePopovers(); else openUserMenu(u); return; }
  });
  D.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmd(); }
    else if (e.key === 'Escape' && H.classList.contains('ad-drawer-open')) openDrawer(false);
  });
}
function openDrawer(on) {
  const scrim = $('.ad-scrim');
  if (on) { scrim.hidden = false; requestAnimationFrame(() => H.classList.add('ad-drawer-open')); const f = $('.ad-side a, .ad-side button'); if (f) setTimeout(() => f.focus(), 50); }
  else { H.classList.remove('ad-drawer-open'); setTimeout(() => { if (!H.classList.contains('ad-drawer-open')) scrim.hidden = true; }, 300); }
}

// ------------------------------------------------------------------------------------------------ header menus
function openUserMenu(btn) {
  const u = state.user || {};
  const p = popover(btn, `<div class="ad-pop-h"><div class="ad-row nw"><span class="ad-av md">${esc(initial(u))}</span><div style="min-width:0"><p class="ad-b ad-trunc">${esc(userName(u))}</p><p class="ad-xs ad-muted ad-trunc">${esc(u.email || '')}</p></div></div><div class="ad-row" style="margin-top:.5rem"><span class="ad-badge t-gold nodot">${esc(u.role === 'editor' ? L('Biên tập viên', 'Editor') : 'Admin')}</span>${u.is_root || u.root_admin ? `<span class="ad-badge t-info nodot">Root admin</span>` : ''}${isDemo() ? `<span class="ad-badge t-warn nodot">Demo</span>` : ''}</div></div>
    <a class="ad-mi" href="${appHref('/dashboard')}">${icon('userCircle')}BackComTrader App</a>
    <a class="ad-mi" href="/${uiLang}">${icon('home')}${L('Trang chủ', 'Home')}</a>
    <button type="button" class="ad-mi" data-m-theme>${icon(H.dataset.theme === 'light' ? 'moon' : 'sun')}${H.dataset.theme === 'light' ? L('Giao diện tối', 'Dark mode') : L('Giao diện sáng', 'Light mode')}</button>
    <label class="ad-mi ad-mi-lang">${icon('translate')}<select class="ad-lang-sel" data-m-lang aria-label="${esc(L('Ngôn ngữ', 'Language'))}">${langOptions()}</select></label>
    <div style="height:1px;background:var(--ad-line);margin:.375rem 0"></div>
    <button type="button" class="ad-mi is-danger" data-m-logout>${icon('logout')}Sign out</button>`, { cls: '' });
  p.style.width = '15rem';
  p.addEventListener('change', (e) => { const sel = e.target.closest('[data-m-lang]'); if (sel) switchLang(sel.value); });
  p.addEventListener('click', async (e) => {
    if (e.target.closest('[data-m-theme]')) { toggleTheme(); closePopovers(); }
    if (e.target.closest('[data-m-logout]')) { await api.post('/api/auth/logout', {}); ss.del('ad_demo_role'); try { sessionStorage.removeItem('bct_me_v1'); } catch (er) { /* site header cache */ } location.href = appHref('/login'); }
  });
}
async function openNotif(btn) {
  const p = popover(btn, `<div class="ad-notif-h"><b>${L('Thông báo', 'Notifications')}</b><span class="ad-xs ad-muted">${L('Việc đang chờ', 'Pending work')}</span></div><div class="ad-notif-l"><div style="padding:1rem">${'<span class="ad-sk-line w80"></span>'}</div></div><div class="ad-notif-f"><a class="ad-link" href="${adminHref('/admin')}" data-nav>${L('Mở Trung Tâm Điều Hành', 'Open Control Center')}</a></div>`, { cls: 'ad-notif' });
  const r = await api.get('/api/admin/notifications');
  const items = (r.ok && r.data && (r.data.items || r.data)) || [];
  const list = $('.ad-notif-l', p); if (!list) return;
  list.innerHTML = Array.isArray(items) && items.length ? items.map((n) => `<a class="ad-notif-i" href="${esc(adminHref(n.href || '/admin'))}" data-nav><span class="ad-notif-ic ${esc(n.tone || '')}">${icon(n.icon || 'bell', 's4')}</span><div style="min-width:0"><p class="ad-b ad-sm">${esc(n.title)}</p><p class="ad-xs ad-muted">${esc(n.text || '')}</p></div></a>`).join('') : `<div class="ad-state" style="padding:2rem">${icon('checkCircle')}<p>${L('Không có việc nào đang chờ.', 'Nothing is waiting.')}</p></div>`;
}
async function refreshCounts() {
  const r = await api.get('/api/admin/notifications');
  const items = (r.ok && r.data && (r.data.items || r.data)) || [];
  const dot = $('[data-notif-dot]'); if (dot) dot.hidden = !(Array.isArray(items) && items.length);
  const counts = (r.ok && r.data && r.data.counts) || {};
  state.counts = counts;
  supportWidget?.updateBadge(counts['/admin/tickets']);
  $$('[data-count]').forEach((el) => { const n = counts[el.dataset.count]; el.hidden = !n; el.textContent = n > 99 ? '99+' : n || ''; });
}

// ------------------------------------------------------------------------------------------------ command palette
function openCmd() {
  if ($('.ad-cmd[open]')) return;
  const links = state.user ? navLinks({ crypto: cryptoOn() }) : [];
  const d = openDialog({ title: '', size: 'ad-cmd', body: '' });
  d.el.classList.add('ad-cmd');
  d.el.innerHTML = `<div class="ad-cmd-in">${icon('search')}<input type="text" placeholder="${L('Tìm trang, khách (email / tên)…', 'Search pages, customers (email / name)…')}" aria-label="${L('Tìm kiếm', 'Search')}" autocomplete="off"><kbd class="ad-kbd">Esc</kbd></div><div class="ad-cmd-l" role="listbox"></div>`;
  const inp = $('input', d.el); const list = $('.ad-cmd-l', d.el);
  let items = []; let on = 0; let seq = 0;
  const paint = (users = []) => {
    const q = inp.value.trim().toLowerCase();
    const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
    const pages = links.filter((l) => !q || norm(navLabel(l.name, uiLang, tr) + ' ' + (l.parent ? navLabel(l.parent, uiLang, tr) : '') + ' ' + navLabel(l.group, uiLang, tr) + ' ' + l.href).includes(norm(q))).slice(0, 12);
    const acts = [{ name: H.dataset.theme === 'light' ? L('Chuyển giao diện tối', 'Switch to dark mode') : L('Chuyển giao diện sáng', 'Switch to light mode'), icon: 'sun', run: toggleTheme }, { name: lang === 'vi' ? 'Switch to English' : 'Chuyển sang Tiếng Việt', icon: 'translate', run: () => { location.href = altLangHref(); } }, { name: L('Mở BackComTrader App', 'Open BackComTrader App'), icon: 'userCircle', run: () => { location.href = appHref('/dashboard'); } }, { name: L('Về Trang chủ', 'Go to Home'), icon: 'home', run: () => { location.href = lang === 'en' ? '/en' : '/vi'; } }].filter((a) => !q || norm(a.name).includes(norm(q)));
    items = [...pages.map((l) => ({ kind: 'page', ...l })), ...users.map((u) => ({ kind: 'user', u })), ...acts.map((a) => ({ kind: 'act', ...a }))];
    on = Math.min(on, Math.max(0, items.length - 1));
    let html = ''; let i = 0;
    if (pages.length) html += `<p class="ad-cmd-g">${L('Trang', 'Pages')}</p>` + pages.map((l) => `<button type="button" class="ad-cmd-i" data-i="${i++}">${icon(l.icon || 'doc')}<span>${esc(l.parent ? navLabel(l.parent, uiLang, tr) + ' › ' : '')}${esc(navLabel(l.name, uiLang, tr))}</span><small>${esc(navLabel(l.group, uiLang, tr))}</small></button>`).join('');
    if (users.length) html += `<p class="ad-cmd-g">${L('Khách hàng', 'Customers')}</p>` + users.map((u) => `<button type="button" class="ad-cmd-i" data-i="${i++}">${icon('user')}<span>${esc(userName(u))}</span><small>${esc(u.email || '')}</small></button>`).join('');
    if (acts.length) html += `<p class="ad-cmd-g">${L('Thao tác', 'Actions')}</p>` + acts.map((a) => `<button type="button" class="ad-cmd-i" data-i="${i++}">${icon(a.icon)}<span>${esc(a.name)}</span></button>`).join('');
    list.innerHTML = html || `<div class="ad-state" style="padding:2rem">${icon('search')}<p>${L('Không tìm thấy', 'No results')}</p></div>`;
    $$('.ad-cmd-i', list).forEach((b) => b.classList.toggle('is-on', +b.dataset.i === on));
  };
  const go = (it) => { if (!it) return; d.close(); if (it.kind === 'page') nav(it.href); else if (it.kind === 'user') nav('/admin/users?q=' + encodeURIComponent(it.u.email || it.u.name || '')); else it.run(); };
  const searchUsers = async () => {
    const q = inp.value.trim(); const my = ++seq;
    if (q.length < 2) { paint(); return; }
    paint();
    const r = await api.get('/api/admin/users/select', { search: q, limit: 6 });
    if (my !== seq) return;
    paint(r.ok ? listOf(r).rows.slice(0, 6) : []);
  };
  let t; inp.addEventListener('input', () => { on = 0; clearTimeout(t); t = setTimeout(searchUsers, 200); paint(); });
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); on = Math.min(items.length - 1, on + 1); paint.call(null, items.filter((x) => x.kind === 'user').map((x) => x.u)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); on = Math.max(0, on - 1); paint.call(null, items.filter((x) => x.kind === 'user').map((x) => x.u)); }
    else if (e.key === 'Enter') { e.preventDefault(); go(items[on]); }
    else if (e.key === 'Escape') d.close();
  });
  list.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) go(items[+b.dataset.i]); });
  paint(); setTimeout(() => inp.focus(), 20);
}

// ------------------------------------------------------------------------------------------------ router
// ------------------------------------------------------------------------------------------------ language (every language of src/config/langs.mjs)
// boot.langs = [{ c: code, n: native name, b: 1 when admin pages exist in that language }]. A language without admin pages yet opens the
// English admin; the choice is still remembered (localStorage bc-lang, the key of the public site switcher, + the account's locale).
const LANGS = Array.isArray(adBoot.langs) ? adBoot.langs : [];
function langHref(code) {
  const built = LANGS.some((l) => l.c === code && l.b);
  const p = location.pathname.replace(/^\/[a-z]{2}(?=\/admin)/, '');
  return (code === 'vi' ? '' : '/' + (built ? code : 'en')) + p + location.search;
}
function langOptions() { return LANGS.map((l) => `<option value="${esc(l.c)}"${l.c === uiLang ? ' selected' : ''}>${esc(l.n)}${l.b ? '' : ' · EN'}</option>`).join(''); }
function switchLang(code) {
  if (!code || code === uiLang) return;
  ls.set('bc-lang', code);
  const go = () => location.assign(langHref(code) + location.hash);
  const saved = api.put('/api/user/profile', { locale: code }).catch(() => null);
  Promise.race([saved, new Promise((r) => setTimeout(r, 700))]).then(go);
}
D.addEventListener('click', (e) => {
  const a = e.target.closest('[data-langlink]'); if (!a) return;
  e.preventDefault(); closePopovers(); switchLang(a.getAttribute('data-langlink'));
});
D.addEventListener('change', (e) => { const sel = e.target.closest('select[data-lang-sel]'); if (sel) switchLang(sel.value); });
export function nav(path, { replace = false } = {}) {
  const url = new URL(adminHref(path.replace(/^\/[a-z]{2}(?=\/admin)/, '')), location.origin);
  if (replace) history.replaceState({}, '', url.pathname + url.search); else history.pushState({}, '', url.pathname + url.search);
  render();
}
W.__adNav = nav;
function onLinkClick(e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest('a[href]'); if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
  const u = new URL(a.getAttribute('href'), location.href);
  if (u.origin !== location.origin) return;
  const isAdmin = (uiLang === 'vi' ? /^\/admin(\/|$)/ : new RegExp('^/' + uiLang + '/admin(/|$)')).test(u.pathname);
  if (!isAdmin) return;
  if (u.pathname === location.pathname && u.search === location.search && u.hash) return;
  e.preventDefault();
  if (H.classList.contains('ad-drawer-open')) openDrawer(false);
  closePopovers();
  history.pushState({}, '', u.pathname + u.search);
  render();
}
function runCleanup() { const c = state.cleanup; state.cleanup = []; c.forEach((f) => { try { f(); } catch (e) {} }); }

async function render() {
  const my = ++state.seq;
  runCleanup();
  const path = adminPath();
  const query = new URLSearchParams(location.search);
  if (path === '/admin/inbox' && query.get('tab') === 'tickets') {
    nav('/admin/tickets', { replace: true });
    return;
  }
  const legacy = [
    [/^\/admin\/(?:blog|categories|site\/(?:posts|categories))(?:\/|$)/, '/admin/editorial'],
    [/^\/admin\/academy(?:\/|$)/, '/admin/editorial?kind=academy'],
    [/^\/admin\/site\/(?:exchanges|account-types)(?:\/|$)/, '/admin/exchanges'],
    [/^\/admin\/feedback$/, '/admin/inbox?tab=feedback'],
    [/^\/admin\/(?:consult|leads)$/, '/admin/inbox?tab=consult'],
  ].find(([pattern]) => pattern.test(path));
  if (legacy) { nav(legacy[1], { replace: true }); return; }
  const m = matchRoute(path, query) || matchRoute('/admin/404');
  const { route, params } = m;
  const u = state.user;
  paintNav(path.replace(/\/_$/, ''));
  const crumb = $('[data-crumb]'); if (crumb) crumb.textContent = navLabel(route.title, uiLang, tr);
  const cg = $('[data-crumb-g]'); if (cg) { const base = path.replace(/\/_$/, ''); let g = null, best = 0; for (const grp of NAV) for (const it of grp.items) for (const h of it.children ? it.children.map((x) => x.href) : [it.href]) if (h && navActive(base, h) && h.length > best) { best = h.length; g = grp; } cg.textContent = g ? navLabel(g.title, uiLang, tr) : ''; }
  $$('[data-langlink]').forEach((a) => a.setAttribute('href', langHref(a.getAttribute('data-langlink'))));
  const el = $('#ad-page');
  el.dataset.screen = route.screen;
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  el.innerHTML = `<div class="ad-stack" aria-busy="true"><span class="ad-sk-line h8 w40"></span><span class="ad-sk-line w60"></span><span class="ad-sk-line h8" style="height:7rem"></span><span class="ad-sk-line h8" style="height:14rem"></span></div>`;
  W.scrollTo(0, 0);
  D.title = `${navLabel(route.title, uiLang, tr)} - BackComTrader Admin`;
  // Owner 2026-12-17: deposit / withdrawal screens are hidden for now (routes flagged hidden: true in routes.js); the data is kept
  if (route.hidden) {
    el.innerHTML = `${pageHeader({ title: navLabel(route.title, uiLang, tr) })}<section class="ad-card"><div class="ad-state" data-feature-off>${icon('lock')}<p class="ad-state-t">${esc(L('Tạm ẩn', 'Hidden for now'))}</p><p style="max-width:34rem">${esc(L('Nạp và rút tiền đang tạm ẩn vì tiền hoàn phí về thẳng sàn. Dữ liệu cũ vẫn được giữ nguyên.', 'Deposits and withdrawals are hidden for now because rebates go straight to the broker. Existing data is kept.'))}</p><a class="ad-btn-2 is-sm" href="${esc(adminHref('/admin'))}" data-nav>${esc(L('Về Trung Tâm Điều Hành', 'Back to Control Center'))}</a></div></section>`;
    W.__adRendered = { screen: route.screen, path, at: Date.now(), disabled: true };
    W.dispatchEvent(new CustomEvent('ad:rendered', { detail: { screen: route.screen, path, disabled: true } }));
    return;
  }
  // crypto-only screen while no crypto venue is offered (Supported brokers): notice instead of the screen
  if (route.crypto && !cryptoOn()) {
    el.innerHTML = featureOff({ title: navLabel(route.title, uiLang, tr), names: supportedNames().join(', '), back: `<a class="ad-btn-2 is-sm" href="${esc(adminHref(route.path === '/admin/user-exchanges' ? '/admin/user-forex-exchanges' : '/admin/affiliate-import'))}" data-nav>${esc(route.path === '/admin/user-exchanges' ? L('Mở kết nối Forex', 'Open forex links') : L('Mở nhập file affiliate', 'Open affiliate import'))}</a>` });
    W.__adRendered = { screen: route.screen, path, at: Date.now(), disabled: true };
    W.dispatchEvent(new CustomEvent('ad:rendered', { detail: { screen: route.screen, path, disabled: true } }));
    return;
  }
  let mod;
  try { mod = await import(`./screens/${route.mod}.js`); } catch (e) { el.innerHTML = errorBox(L('Không tải được màn hình này.', 'Could not load this screen.') + ' ' + (e && e.message || '')); console.error(e); return; }
  if (my !== state.seq) return;
  const fn = mod[route.screen];
  const ctx = {
    el, params, query, route, user: u, lang, path,
    nav, onCleanup: (f) => state.cleanup.push(f), refreshCounts,
    alive: () => my === state.seq,
    setTitle: (t) => { D.title = `${t} - BackComTrader Admin`; if (crumb) crumb.textContent = t; },
  };
  try {
    if (!fn) throw new Error('screen ' + route.screen + ' missing');
    await fn(ctx);
    W.__adRendered = { screen: route.screen, path, at: Date.now() };
    W.dispatchEvent(new CustomEvent('ad:rendered', { detail: { screen: route.screen, path } }));
  } catch (e) {
    console.error(e);
    if (my === state.seq) el.innerHTML = `<div class="ad-card">${errorBox(L('Màn hình gặp lỗi: ', 'This screen failed: ') + (e && e.message || e), false)}</div>`;
  }
}

// ------------------------------------------------------------------------------------------------ boot + auth guard
async function guard() {
  const msg = $('[data-gate-msg]');
  const r = await api.get('/api/auth/me');
  if (r.status === 401 || (r.ok && !(r.data && (r.data.user || r.data.id)))) {
    if (msg) msg.textContent = L('Cần đăng nhập — đang chuyển…', 'Sign-in required — redirecting…');
    location.replace(appHref('/login') + '?callbackUrl=' + encodeURIComponent(location.pathname + location.search));
    return null;
  }
  if (!r.ok) {
    if (msg) msg.innerHTML = `${esc(L('Không kiểm tra được quyền admin.', 'Could not check admin access.'))} <button type="button" class="ad-link" onclick="location.reload()">${esc(L('Thử lại', 'Retry'))}</button>`;
    return null;
  }
  const user = { ...(r.data.user || r.data) };
  const me = await api.get('/api/admin/me');
  if (me.status === 403 && me.message === 'two_factor_setup_required') {
    if (msg) msg.textContent = L('Bật xác thực hai bước trong Cài đặt để vào Admin.', 'Enable two-factor authentication in Settings to open Admin.');
    if (msg) msg.insertAdjacentHTML('beforeend', ` <a class="ad-link" href="${appHref('/settings')}">${L('Cài đặt', 'Settings')}</a>`);
    return null;
  }
  if (me.status === 403 || (me.ok && me.data?.role !== 'admin')) {
    if (msg) msg.textContent = L('Tài khoản không có quyền admin — đang chuyển về App…', 'This account has no admin access — redirecting to the app…');
    location.replace(appHref('/dashboard'));
    return null;
  }
  if (!me.ok) {
    if (msg) msg.textContent = L('Không xác nhận được quyền Admin. Vui lòng tải lại trang.', 'Admin access could not be verified. Reload the page to try again.');
    return null;
  }
  user.role = me.data.role;
  user.is_root = !!me.data.root;
  user.permissions = me.data.permissions || [];
  if (me.data.features) W.BC_FEATURES = me.data.features;
  return user;
}
async function boot() {
  paintTheme(); wireNav();
  D.addEventListener('click', onLinkClick);
  W.addEventListener('popstate', render);
  W.addEventListener('ad:demo', () => { $$('[data-demo]').forEach((b) => { b.hidden = false; }); });
  if (isDemo()) $$('[data-demo]').forEach((b) => { b.hidden = false; });
  const user = await guard();
  if (!user) return;
  state.user = user;
  const n = $('[data-u-name]'); if (n) n.textContent = userName(user);
  const i = $('[data-u-initial]'); if (i) i.textContent = initial(user);
  H.classList.remove('ad-checking');
  W.__adUser = user;
  await render();
  supportWidget = mountSupportWidget({
    api, write: (path, payload) => request('POST', path, payload), label: L, staff: true,
    href: id => adminHref(id ? '/admin/tickets/' + id : '/admin/tickets'), refreshUnread: refreshCounts,
  });
  const update = () => { if (!D.hidden) refreshCounts(); };
  update();
  setInterval(update, 12000);
  D.addEventListener('visibilitychange', update);
}
boot();
