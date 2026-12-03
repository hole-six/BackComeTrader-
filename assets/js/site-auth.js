/* BackComTrader site header account slot (plain script, loaded by src/layout/layout.mjs on every page with chrome).
 *
 * Slot contract (rendered by src/layout/chrome.mjs):
 *   <div class="bc-acct" data-site-auth="pending" data-site-auth-variant="bar|list">  ...signed-out login link...  </div>
 *   pending -> skeleton (CSS shimmer, same box as the login button); resolved to "out" (server markup untouched) or "in"
 *   (avatar + name; variant "bar" = button + dropdown role=menu, variant "list" = inline block for the mobile drawer).
 *
 * window.BCTSiteAuth = {
 *   user():    Promise<user|null>   GET /api/auth/me once per page (sessionStorage 'bct_me_v1', 60 s), 401 -> POST /api/auth/refresh once
 *   refresh(): Promise<user|null>   drop the cache, refetch and re-render every slot
 *   logout():  Promise<void>        POST /api/auth/logout, clear the cache, reload
 * }
 * Chart page (body.page-chart): signed out -> a sign-in panel over the chart (client fallback for the nginx gate).
 */
(function () {
  'use strict';
  var d = document, w = window;
  var KEY = 'bct_me_v1', TTL = 60000;
  var EN = (d.documentElement.lang || '').slice(0, 2) === 'en';
  var L = EN
    ? { admin: 'Admin panel', app: 'Dashboard', chart: 'Chart', home: 'Home', out: 'Sign out', menu: 'Account menu',
      gateT: 'Sign in to use the chart', gateP: 'The BackComTrader chart is free for members. Sign in or create an account to continue.',
      login: 'Sign in', register: 'Sign up', google: 'Continue with Google' }
    : { admin: 'Trang quản trị', app: 'BackComTrader App', chart: 'Biểu đồ', home: 'Trang chủ', out: 'Đăng xuất', menu: 'Menu tài khoản',
      gateT: 'Đăng nhập để dùng biểu đồ', gateP: 'Biểu đồ BackComTrader miễn phí cho thành viên. Đăng nhập hoặc tạo tài khoản để tiếp tục.',
      login: 'Đăng nhập', register: 'Đăng ký', google: 'Tiếp tục với Google' };
  var HREF = EN
    ? { admin: '/en/admin', app: '/app/dashboard', chart: '/en/tools/chart', home: '/en', login: '/app/login', register: '/app/register' }
    : { admin: '/admin', app: '/vi/app/dashboard', chart: '/vi/tools/chart', home: '/vi', login: '/vi/app/login', register: '/vi/app/register' };
  var STAFF = { admin: 1, staff: 1, editor: 1 };

  /* ---------------- session cache ---------------- */
  function readCache() {
    try {
      // coming back from the app / login / OAuth flow: the session may have just changed, skip the cache once
      var r = d.referrer && new URL(d.referrer);
      if (r && r.origin === location.origin && /^\/(vi\/)?(app|admin|en\/admin)(\/|$)|^\/api\/auth\//.test(r.pathname)) return undefined;
      var o = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      // the chart is gated by nginx: a cached "signed out" there is stale by definition (e.g. Google sign-in), so ask again
      if (o && !o.user && d.body && d.body.classList.contains('page-chart')) return undefined;
      if (o && typeof o.t === 'number' && Date.now() - o.t < TTL && 'user' in o) return o.user;
    } catch (e) { /* storage blocked */ }
    return undefined;
  }
  function writeCache(user) { try { sessionStorage.setItem(KEY, JSON.stringify({ t: Date.now(), user: user || null })); } catch (e) { /* ignore */ } }
  function clearCache() { try { sessionStorage.removeItem(KEY); } catch (e) { /* ignore */ } }

  /* ---------------- api ---------------- */
  function call(method, path) {
    var opt = { method: method, credentials: 'same-origin', headers: { Accept: 'application/json' } };
    if (method === 'POST') { opt.headers['Content-Type'] = 'application/json'; opt.body = '{}'; }
    return fetch(path, opt).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (j) {
        return { status: res.status, user: (j && j.success !== false && j.data && j.data.user) || null };
      });
    }, function () { return { status: 0, user: null }; });
  }
  // -> {user, cache}: 200 / 401 answers are cacheable; 404 / 5xx / network errors are not
  function fetchMe() {
    return call('GET', '/api/auth/me').then(function (r) {
      if (r.status === 200) return { user: r.user, cache: true };
      if (r.status !== 401) return { user: null, cache: false };
      return call('POST', '/api/auth/refresh').then(function (f) {
        if (f.status === 200 && f.user) return { user: f.user, cache: true };
        if (f.status === 200) return call('GET', '/api/auth/me').then(function (m) { return { user: m.status === 200 ? m.user : null, cache: m.status === 200 || m.status === 401 }; });
        return { user: null, cache: f.status >= 400 && f.status < 500 };
      });
    });
  }
  var pending = null;
  function user(force) {
    if (!force && pending) return pending;
    var c = force ? undefined : readCache();
    pending = c !== undefined ? Promise.resolve(c) : fetchMe().then(function (r) { if (r.cache) writeCache(r.user); return r.user; });
    return pending;
  }

  /* ---------------- rendering ---------------- */
  function el(tag, cls, text) { var e = d.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function nameOf(u) {
    var n = String(u.name || [u.first_name, u.last_name].filter(Boolean).join(' ') || u.email || '').trim();
    return n || (EN ? 'Account' : 'Tài khoản');
  }
  function initials(n) {
    var p = n.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
    var s = p.length > 1 ? p[0].charAt(0) + p[p.length - 1].charAt(0) : (p[0] || '?').slice(0, 2);
    return s.toUpperCase();
  }
  function avatar(u, n) {
    var a = el('span', 'bc-acct-av'); a.setAttribute('aria-hidden', 'true');
    var t = el('span', 'bc-acct-ini', initials(n)); a.appendChild(t);
    var src = typeof u.avatar === 'string' ? u.avatar.trim() : '';
    if (/^(https:\/\/|\/(?!\/))/i.test(src)) {
      var img = el('img'); img.alt = ''; img.width = 32; img.height = 32; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
      img.onerror = function () { img.remove(); };
      img.src = src; a.appendChild(img);
    }
    return a;
  }
  function links(u) {
    var out = [];
    if (STAFF[String(u.role || '').toLowerCase()]) out.push(['admin', L.admin, HREF.admin]);
    out.push(['app', L.app, HREF.app], ['chart', L.chart, HREF.chart], ['home', L.home, HREF.home]);
    return out;
  }
  function logoutBtn(cls, role) {
    var b = el('button', cls, L.out); b.type = 'button'; b.setAttribute('data-site-auth-logout', '');
    if (role) b.setAttribute('role', role);
    b.addEventListener('click', function () { b.disabled = true; api.logout(); });
    return b;
  }
  var uid = 0;
  function renderBar(slot, u) {
    var n = nameOf(u), id = 'bc-acct-menu-' + (++uid);
    var btn = el('button', 'bc-acct-btn'); btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', id);
    btn.setAttribute('aria-label', L.menu + ': ' + n); btn.title = n;
    btn.appendChild(avatar(u, n)); btn.appendChild(el('span', 'bc-acct-name', n));
    btn.insertAdjacentHTML('beforeend', '<svg class="bc-acct-chev" aria-hidden="true" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"></path></svg>');
    var menu = el('div', 'bc-acct-menu'); menu.id = id; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', n); menu.hidden = true;
    var head = el('div', 'bc-acct-head'); head.setAttribute('role', 'presentation');
    head.appendChild(el('b', null, n)); if (u.email && u.email !== n) head.appendChild(el('span', null, u.email));
    menu.appendChild(head);
    links(u).forEach(function (l) {
      var a = el('a', 'bc-acct-item', l[1]); a.href = l[2]; a.setAttribute('role', 'menuitem'); a.tabIndex = -1; a.setAttribute('data-acct', l[0]);
      menu.appendChild(a);
    });
    var lo = logoutBtn('bc-acct-item bc-acct-out', 'menuitem'); lo.tabIndex = -1; menu.appendChild(lo);
    slot.textContent = ''; slot.appendChild(btn); slot.appendChild(menu);

    function items() { return [].slice.call(menu.querySelectorAll('[role=menuitem]')); }
    function open(focusIdx) {
      closeAll(slot);
      menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); slot.classList.add('is-open');
      if (focusIdx != null) { var it = items(); (it[focusIdx < 0 ? it.length - 1 : focusIdx] || it[0]).focus(); }
    }
    function close(refocus) {
      if (menu.hidden) return;
      menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); slot.classList.remove('is-open');
      if (refocus) btn.focus();
    }
    slot._close = close;
    btn.addEventListener('click', function () { if (menu.hidden) open(null); else close(false); });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(0); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); open(-1); }
    });
    menu.addEventListener('keydown', function (e) {
      var it = items(), i = it.indexOf(d.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); it[(i + 1) % it.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); it[(i - 1 + it.length) % it.length].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); it[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); it[it.length - 1].focus(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (e.key === 'Tab') close(false);
      else if (e.key === ' ' && d.activeElement && d.activeElement.tagName === 'A') { e.preventDefault(); d.activeElement.click(); }
    });
  }
  function renderList(slot, u) {
    var n = nameOf(u);
    var box = el('div', 'bc-acct-card');
    var who = el('div', 'bc-acct-who'); who.appendChild(avatar(u, n));
    var tx = el('span', 'bc-acct-who-t'); tx.appendChild(el('b', 'bc-acct-name', n)); if (u.email && u.email !== n) tx.appendChild(el('span', null, u.email));
    who.appendChild(tx); box.appendChild(who);
    var ul = el('ul', 'bc-acct-links');
    links(u).forEach(function (l) { var li = el('li'); var a = el('a', 'bc-acct-link', l[1]); a.href = l[2]; a.setAttribute('data-acct', l[0]); li.appendChild(a); ul.appendChild(li); });
    var li = el('li'); li.appendChild(logoutBtn('bc-acct-link bc-acct-out')); ul.appendChild(li);
    box.appendChild(ul);
    slot.textContent = ''; slot.appendChild(box);
  }
  function slots() { return [].slice.call(d.querySelectorAll('[data-site-auth]')); }
  function closeAll(except) { slots().forEach(function (s) { if (s !== except && s._close) s._close(false); }); }
  function render(u) {
    slots().forEach(function (s) {
      if (s._out == null) s._out = s.innerHTML; // server-rendered signed-out markup
      s._close = null;
      if (u) { if (s.getAttribute('data-site-auth-variant') === 'list') renderList(s, u); else renderBar(s, u); s.setAttribute('data-site-auth', 'in'); }
      else { if (s.getAttribute('data-site-auth') === 'in') s.innerHTML = s._out; s.setAttribute('data-site-auth', 'out'); }
    });
    gate(u);
  }
  // outside click (capture: the chart canvas may stop propagation) / Escape
  d.addEventListener('pointerdown', function (e) { slots().forEach(function (s) { if (s._close && !s.contains(e.target)) s._close(false); }); }, true);
  d.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    slots().forEach(function (s) { if (s.classList.contains('is-open') && s._close) s._close(s.contains(d.activeElement)); });
  });

  /* ---------------- chart gate (client fallback; the nginx gate is primary) ---------------- */
  function gate(u) {
    if (!d.body || !d.body.classList.contains('page-chart')) return;
    var g = d.getElementById('bc-auth-gate');
    if (u) { if (g) { g.remove(); var mm = d.getElementById('main'); if (mm) mm.removeAttribute('inert'); } return; }
    if (g) return;
    var here = location.pathname + location.search, cb = encodeURIComponent(here);
    g = el('div', 'bc-gate'); g.id = 'bc-auth-gate';
    var box = el('div', 'bc-gate-box'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'bc-gate-t');
    box.appendChild(el('h2', 'bc-gate-t', L.gateT)).id = 'bc-gate-t';
    box.appendChild(el('p', 'bc-gate-p', L.gateP));
    var row = el('div', 'bc-gate-row');
    var a1 = el('a', 'bc-gate-btn is-cta', L.login); a1.href = HREF.login + '?callbackUrl=' + cb;
    var a2 = el('a', 'bc-gate-btn', L.register); a2.href = HREF.register + '?callbackUrl=' + cb;
    var a3 = el('a', 'bc-gate-btn is-google', L.google); a3.href = '/api/auth/google?next=' + cb + '&locale=' + (EN ? 'en' : 'vi');
    a3.insertAdjacentHTML('afterbegin', '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18"><path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8Z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23Z"/><path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.1a11 11 0 0 0 0 9.9l3.7-2.8Z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4Z"/></svg>');
    row.appendChild(a1); row.appendChild(a2); row.appendChild(a3); box.appendChild(row);
    g.appendChild(box); d.body.appendChild(g);
    var m = d.getElementById('main'); if (m) m.setAttribute('inert', '');
    try { a1.focus({ preventScroll: true }); } catch (e) { a1.focus(); }
  }

  /* ---------------- public api ---------------- */
  var api = {
    user: function () { return user(false); },
    refresh: function () { clearCache(); return user(true).then(function (u) { render(u); return u; }); },
    logout: function () {
      clearCache();
      return fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: '{}' })
        .catch(function () { return null; })
        .then(function () { clearCache(); location.reload(); });
    },
  };
  w.BCTSiteAuth = api;

  /* ---------------- Back to the app (owner 2026-12-03) ----------------
   * Chart / blog / library opened from the signed-in app (same-origin referrer under /app or /vi/app, or the marker
   * assets/js/app/router.js writes to sessionStorage 'bct_app_from' when an app link leads here) get a "← Quay lại"
   * control: in the slim header on the chart, a floating thumb-reachable pill (safe-area aware) on blog / library.
   * history.back() when the previous history entry is that app page, else a normal navigation to the stored URL.
   * Any other public page clears the marker, so the button never follows a visitor who left that flow. */
  var FROM = 'bct_app_from', LAND = 'bct_app_land';
  var OUT_RE = /^\/(vi|en)\/(tools\/chart|blog|library)(\/|$)/;
  var APP_RE = /^\/(vi\/)?app(\/|$)/, APP_SKIP = /^\/(vi\/)?app\/(login|register|logout|verify-email|forgot-password|reset-password|auth)(\/|$)/;
  function ssGet(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function ssSet(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  // chart / blog (index, categories, posts at /{lang}/<slug>) / library (hub, books, reader)
  function inFlow() {
    var c = d.body ? String(d.body.className) : '';
    return OUT_RE.test(location.pathname) || /(^|\s)(page-chart|page-blog|page-library[\w-]*)(\s|$)/.test(c);
  }
  function appOrigin() {
    if (!inFlow()) { ssSet(FROM, null); ssSet(LAND, null); return null; }
    var ref = null;
    try { var r = d.referrer ? new URL(d.referrer) : null; if (r && r.origin === location.origin && APP_RE.test(r.pathname) && !APP_SKIP.test(r.pathname)) ref = r.pathname + r.search + r.hash; } catch (e) { /* ignore */ }
    var here = location.pathname + location.search;
    if (ref) {
      // landed straight from the app: remember the entry so Back can use history.back() while nothing was pushed since
      var mk = ssGet(FROM);
      var url = mk && mk.url && APP_RE.test(mk.url) && mk.url.split('#')[0] === ref.split('#')[0] ? mk.url : ref;
      ssSet(FROM, { url: url, t: Date.now() });
      var land = ssGet(LAND);
      if (!land || land.page !== here || land.from !== url) ssSet(LAND, { page: here, from: url, len: history.length });
      return url;
    }
    var m = ssGet(FROM);
    return m && m.url && APP_RE.test(m.url) && !APP_SKIP.test(m.url) ? m.url : null;
  }
  function goBack(url) {
    var land = ssGet(LAND);
    var direct = land && land.from === url && history.length === land.len;
    if (direct) {
      // fall back to the stored URL if the browser had nothing to go back to
      var left = false; w.addEventListener('pagehide', function () { left = true; }, { once: true });
      history.back();
      setTimeout(function () { if (!left && !d.hidden) location.assign(url); }, 600);
    } else location.assign(url);
  }
  function backBtn(u) {
    var url = appOrigin(); // also clears the marker on any other public page
    var old = d.getElementById('bc-appback'); if (old) old.remove();
    if (!u || !url) return;
    var a = el('a', 'bc-appback'); a.id = 'bc-appback'; a.href = url;
    a.setAttribute('aria-label', EN ? 'Back to the previous app page' : 'Quay lại trang trước trong app');
    a.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 18l-6-6 6-6"></path></svg>';
    a.appendChild(el('span', 'bc-appback-t', EN ? 'Back' : 'Quay lại'));
    a.addEventListener('click', function (e) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); goBack(url);
    });
    var bar = d.querySelector('.bc-header--app .bc-app-bar');
    if (bar) { a.classList.add('is-bar'); bar.insertBefore(a, bar.firstChild); }
    else { a.classList.add('is-float'); d.body.appendChild(a); }
  }
  user(false).then(function (u) { render(u); backBtn(u); }, function () { render(null); backBtn(null); });
})();
