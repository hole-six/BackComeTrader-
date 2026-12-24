/* BackComTrader announcement banner (owner request 2026-12-03, "Thông báo tổng"). Plain script, loaded deferred by
 * src/layout/layout.mjs (site pages, chart, library) and by the app shell (src/pages/app/_shell.mjs). Styles:
 * /assets/css/announce.css, injected only when there is something to show. API: server/routes/announcements.mjs.
 *
 * After the page has loaded (never blocks rendering, nothing in the page flow moves) it asks
 * GET /api/public/announcement?for=visitor|user and shows the single current announcement as a centred card over a
 * soft blurred backdrop (a bottom sheet on phones): image, title, body (**bold** and [links](url) only), CTA,
 * close and "Đã hiểu". Focus is trapped, Escape closes, the page behind does not scroll.
 *
 * Frequency (owner 2026-12-22): it shows on EVERY visit, once outside the web (public site pages) and once inside the app.
 * Closing stores "id:version" per area in sessionStorage (try/catch), so it stays closed while that visit lasts (page
 * changes and reloads) and comes back on the next visit (new tab, browser reopened). Nothing is remembered for good.
 * Never on /admin or the sign-in / sign-up pages. Waits while the cookie bar, the risk disclaimer or any other modal
 * dialog is open (the chart's sign-in panel included), and while the tab is hidden. Once per page load: the app's
 * client router swaps only <main>, and window.BCAnnounce guards against a second copy of this script.
 *
 * window.BCAnnounce = { render(data, {lang, preview, theme}) -> HTMLElement, fmtBody(text) -> html, show(data), version }
 * (the admin screen renders its live preview with render(..., {preview: true})).
 */
(function () {
  'use strict';
  var w = window, d = document, de = d.documentElement;
  if (w.BCAnnounce) return;
  var CSS = '/assets/css/announce.css?v=4';
  var AREA = d.body && d.body.classList.contains('ap') ? 'app' : 'site'; // inside the app shell, or the public site
  var SKEY = 'bc_ann_visit:' + AREA;
  var HKEY = 'bc_ann_header_visit:' + AREA;
  var TZ = 'Asia/Ho_Chi_Minh';
  var STR = {
    vi: { kicker: 'Thông báo', close: 'Đóng thông báo', details: 'Xem chi tiết', ok: 'Đã hiểu', until: 'Đến hết ', region: 'Thông báo từ BackComTrader' },
    en: { kicker: 'Announcement', close: 'Close announcement', details: 'View details', ok: 'Got it', until: 'Until ', region: 'Announcement from BackComTrader' },
  };
  var HL = (de.lang || '').slice(0, 2).toLowerCase(); // html language; vi and en have inline tables, every other language starts from English + BC.t overlay
  var langOf = function () { return HL === 'vi' ? 'vi' : 'en'; };
  var strOf = function (lang) {
    if (HL === 'vi' || HL === 'en' || !w.BC || !w.BC.t) return STR[lang];
    var o = {}; Object.keys(STR.en).forEach(function (k) { o[k] = w.BC.t('announce.' + k, STR.vi[k], STR.en[k]); }); return o;
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  /** https://… or a site-relative path (not //host). Same rule as the server (safeUrl). */
  function safeUrl(u) {
    u = String(u || '');
    if (!u || u.length > 500 || /[\s<>"'`\\]/.test(u)) return false;
    if (u.charAt(0) === '/') return u.charAt(1) !== '/';
    return /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{2,5})?(\/\S*)?$/i.test(u);
  }
  function external(u) {
    if (u.charAt(0) === '/') return false;
    try { return new URL(u).host !== location.host; } catch (e) { return true; }
  }
  /** Plain text -> HTML: everything escaped, then only **bold**, [text](url) and line breaks. */
  function fmtBody(text) {
    var e = esc(String(text || '').replace(/\r\n?/g, '\n').trim());
    if (!e) return '';
    e = e.replace(/\[([^\]\n]{1,200})\]\(([^)\s]{1,600})\)/g, function (m, label, href) {
      var raw = href.replace(/&amp;/g, '&');
      if (!safeUrl(raw)) return label;
      return '<a href="' + href + '"' + (external(raw) ? ' target="_blank" rel="noopener"' : '') + '>' + label + '</a>';
    });
    e = e.replace(/\*\*([^*\n](?:[^*\n]|\*(?!\*)){0,300}?)\*\*/g, '<strong>$1</strong>');
    return e.split(/\n{2,}/).map(function (p) { return '<p>' + p.replace(/\n/g, '<br>') + '</p>'; }).join('');
  }
  function untilText(ms, lang) {
    if (!ms) return '';
    try {
      var dt = new Date(Number(ms) - 1);
      var s = dt.toLocaleDateString(HL && HL !== 'vi' && HL !== 'en' ? HL : lang === 'en' ? 'en-GB' : 'vi-VN', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' });
      return strOf(lang).until + s;
    } catch (e) { return ''; }
  }
  var X_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var ARROW = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var MEGA = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5v3a1 1 0 0 0 1 1h3l9 4.5V5L7 9.5H4a1 1 0 0 0-1 1z"/><path d="M19.5 9.5a3.5 3.5 0 0 1 0 5"/></svg>';

  /** Gold sparks drifting up inside the card (decorative; pure CSS motion, hidden for reduced motion). */
  function sparks() {
    var s = '<span class="bca-sparks" aria-hidden="true">';
    for (var i = 0; i < 16; i++) {
      var x = Math.round((i * 37 + 11) % 97), dl = ((i * 0.53) % 5).toFixed(2), du = (3.6 + (i % 5) * 0.9).toFixed(1), sz = 4 + (i % 5);
      s += '<i style="--x:' + x + '%;--d:' + dl + 's;--t:' + du + 's;--z:' + sz + 'px"></i>';
    }
    return s + '</span>';
  }

  /** Build the overlay element (not attached). o: {lang, preview, theme: 'light'|'dark'}. */
  function render(a, o) {
    o = o || {};
    var lang = o.lang === 'en' || o.lang === 'vi' ? o.lang : langOf();
    var S = strOf(lang);
    var root = d.createElement('div');
    root.className = 'bca' + (o.preview ? ' is-preview' : '');
    if (o.theme) root.setAttribute('data-bca-theme', o.theme);
    var cta = a.cta_url && a.cta_label && safeUrl(a.cta_url)
      ? '<a class="bca-cta" data-bca-cta href="' + esc(a.cta_url) + '"' + (external(a.cta_url) ? ' target="_blank" rel="noopener"' : '') + '>' + esc(a.cta_label) + ARROW + '</a>' : '';
    var img = a.image && /^\/(api\/storage-file|assets)\//.test(a.image) || (o.preview && a.image && /^(blob:|data:image\/)/.test(a.image))
      ? '<div class="bca-media"><img src="' + esc(a.image) + '" alt="" decoding="async"></div>' : '';
    var until = untilText(a.ends_at, lang);
    var body = fmtBody(a.body);
    root.innerHTML = '<div class="bca-scrim" data-bca-close></div>'
      + '<div class="bca-card' + (img ? ' has-media' : '') + '" role="dialog" aria-modal="' + (o.preview ? 'false' : 'true') + '" aria-labelledby="bca-t" ' + (body ? 'aria-describedby="bca-b" ' : '') + 'tabindex="-1">'
      + '<span class="bca-glow" aria-hidden="true"></span>' + sparks()
      + '<button type="button" class="bca-x" data-bca-close aria-label="' + esc(S.close) + '">' + X_SVG + '</button>'
      + img
      + '<div class="bca-body">'
      + '<p class="bca-kicker"><span class="bca-kic">' + MEGA + '</span>' + esc(S.kicker) + (until ? '<span class="bca-sep" aria-hidden="true">·</span><span class="bca-until">' + esc(until) + '</span>' : '') + '</p>'
      + '<h2 class="bca-title" id="bca-t">' + esc(a.title || '') + '</h2>'
      + (body ? '<div class="bca-text" id="bca-b">' + body + '</div>' : '')
      + '<div class="bca-actions">' + cta + '<button type="button" class="bca-ok' + (cta ? '' : ' is-solo') + '" data-bca-close>' + esc(S.ok) + '</button></div>'
      + '</div></div>';
    return root;
  }

  /* ---------------- storage ---------------- */
  function readList(k) { try { var v = JSON.parse(sessionStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function addTo(k, key) {
    try { var l = readList(k).filter(function (x) { return x !== key; }); l.push(key); sessionStorage.setItem(k, JSON.stringify(l.slice(-20))); } catch (e) { /* storage blocked */ }
  }

  function showInHeader(a, key, remember) {
    var bar = d.getElementById('ldtb');
    if (!bar) return;
    if (readList(HKEY).indexOf(key) >= 0) {
      de.classList.add('ldtb-off');
      return;
    }
    var s = strOf(langOf());
    bar.classList.add('ldtb--announcement');
    bar.setAttribute('aria-label', s.region);
    bar.innerHTML = '<button type="button" class="ldtb-link" aria-haspopup="dialog">'
      + '<span class="ldtb-ico" aria-hidden="true">' + MEGA + '</span>'
      + '<span class="ldtb-title" title="' + esc(a.title) + '">' + esc(a.title) + '</span>'
      + '<span class="ldtb-go">' + esc(s.details) + ARROW + '</span></button>'
      + '<button type="button" class="ldtb-x" aria-label="' + esc(s.close) + '">×</button>';
    bar.querySelector('.ldtb-link').addEventListener('click', function () {
      loadCss().then(function () { show(a, remember); });
    });
    bar.querySelector('.ldtb-x').addEventListener('click', function () {
      addTo(HKEY, key);
      remember();
      de.classList.add('ldtb-off');
    });
    de.classList.remove('ldtb-off');
  }

  /* ---------------- show ---------------- */
  var open = null;
  function loadCss() {
    return new Promise(function (res) {
      if (d.querySelector('link[data-bca-css]')) return res();
      var l = d.createElement('link'); l.rel = 'stylesheet'; l.href = CSS; l.setAttribute('data-bca-css', '');
      var done = function () { res(); }; l.onload = done; l.onerror = done; setTimeout(done, 3000);
      d.head.appendChild(l);
    });
  }
  function preload(src) {
    return new Promise(function (res) {
      if (!src) return res(false);
      var i = new Image(), t = setTimeout(function () { res(false); }, 4000);
      i.onload = function () { clearTimeout(t); res(true); }; i.onerror = function () { clearTimeout(t); res(false); };
      i.decoding = 'async'; i.src = src;
    });
  }
  function focusables(el) {
    return [].slice.call(el.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter(function (x) { return x.getClientRects().length; });
  }
  /** Show `a` now. onClose(reason) runs once. */
  function show(a, onClose) {
    if (open) return;
    var root = render(a, {});
    var card = root.querySelector('.bca-card');
    var prevFocus = d.activeElement, prevOverflow = de.style.overflow, closed = false;
    root.setAttribute('aria-label', strOf(langOf()).region);
    function close(reason) {
      if (closed) return; closed = true;
      d.removeEventListener('keydown', onKey, true);
      try { if (onClose) onClose(reason); } catch (e) { /* ignore */ }
      root.classList.add('is-out');
      var gone = function () { if (root.parentNode) root.parentNode.removeChild(root); };
      var reduce = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(gone, reduce ? 0 : 220);
      de.style.overflow = prevOverflow; open = null;
      if (prevFocus && prevFocus.focus && d.contains(prevFocus)) { try { prevFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }
    function onKey(e) {
      if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); e.stopPropagation(); close('escape'); return; }
      if (e.key !== 'Tab') return;
      var f = focusables(card); if (!f.length) { e.preventDefault(); card.focus(); return; }
      var first = f[0], last = f[f.length - 1];
      if (!card.contains(d.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && d.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && d.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    root.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest && t.closest('[data-bca-cta]')) { close('cta'); return; }
      if (t.closest && t.closest('[data-bca-close]')) { e.preventDefault(); close(t.closest('.bca-scrim') ? 'backdrop' : 'close'); }
    });
    d.addEventListener('keydown', onKey, true);
    d.body.appendChild(root);
    de.style.overflow = 'hidden';
    open = { root: root, close: close };
    // focus the dialog itself (screen readers read the title; no focus ring on a button nobody chose); Tab enters it
    requestAnimationFrame(function () { root.classList.add('is-in'); try { card.focus({ preventScroll: true }); } catch (e) { card.focus(); } });
  }

  /* ---------------- when ---------------- */
  function visible(el) {
    if (el.hidden || !el.getClientRects().length) return false;
    var cs = w.getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
  }
  /** Something else needs the visitor first: cookie bar / panel, risk disclaimer, another modal dialog, hidden tab. */
  function blocked() {
    if (d.hidden) return true;
    if (d.querySelector('.bc-ck-bar, .bc-ck-scrim')) return true;
    var m = d.querySelectorAll('[aria-modal="true"], dialog[open]');
    for (var i = 0; i < m.length; i++) if (!(m[i].closest && m[i].closest('.bca')) && visible(m[i])) return true;
    return false;
  }
  function whenFree(fn) {
    var tries = 0, t = null, done = false;
    var check = function () {
      if (done) return;
      if (!blocked()) { done = true; clearInterval(t); w.removeEventListener('bc:consent', soon); d.removeEventListener('visibilitychange', soon); setTimeout(fn, 400); return; }
      if (++tries > 1500) { done = true; clearInterval(t); } // ~20 min: give up for this page load
    };
    var soon = function () { setTimeout(check, 450); };
    w.addEventListener('bc:consent', soon); d.addEventListener('visibilitychange', soon);
    t = setInterval(check, 800); check();
  }
  function currentUser() {
    try {
      if (w.BCTApp && w.BCTApp.ready && w.BCTApp.ready.then) return w.BCTApp.ready.then(function (u) { return u || null; }, function () { return null; });
      if (w.BCTSiteAuth && w.BCTSiteAuth.user) return w.BCTSiteAuth.user().then(function (u) { return u || null; }, function () { return null; });
    } catch (e) { /* fall through */ }
    return Promise.resolve(null);
  }
  function run() {
    currentUser().then(function (u) {
      var uid = u && (u.id != null ? u.id : u.user && u.user.id);
      var signed = uid != null && uid !== '';
      return fetch('/api/public/announcement?for=' + (signed ? 'user' : 'visitor'), { credentials: 'omit', headers: { Accept: 'application/json' } })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          var a = j && j.data; if (!a || !a.id || !a.title) return;
          if (a.audience === 'visitors' && signed) return;
          if (a.audience === 'users' && !signed) return;
          var key = a.key || (a.id + ':' + a.version);
          var mine = SKEY;
          var dismissed = false;
          var remember = function () { dismissed = true; addTo(mine, key); };
          showInHeader(a, key, remember);
          if (readList(mine).indexOf(key) >= 0) return;
          return Promise.all([loadCss(), preload(a.image)]).then(function (r) {
            if (!r[1]) a = Object.assign({}, a, { image: null });
            whenFree(function () {
              // the session may have changed while waiting (signed in from another tab): re-check the list
              if (dismissed || readList(mine).indexOf(key) >= 0) return;
              show(a, remember);
            });
          });
        });
    }).catch(function () { /* offline / API down: nothing to show */ });
  }

  w.BCAnnounce = { render: render, fmtBody: fmtBody, show: show, version: 1 };

  // never on the admin or the sign-in / sign-up / account-recovery pages
  var SKIP = /^\/(?:en\/)?admin(?:\/|$)|^\/(?:vi\/)?app\/(?:login|register|logout|verify-email|forgot-password|reset-password|auth|2fa|complete-profile|install)(?:\/|$)/;
  var me = d.currentScript;
  if (SKIP.test(location.pathname) || (me && me.hasAttribute('data-no-auto')) || !('fetch' in w) || !w.Promise) return;
  var start = function () {
    if (d.body && d.body.classList.contains('page-chart')) return; // never over a chart: the same message shows on the next normal page
    var idle = w.requestIdleCallback ? function (f) { w.requestIdleCallback(f, { timeout: 2500 }); } : function (f) { setTimeout(f, 1); };
    setTimeout(function () { idle(run); }, 700);
  };
  if (d.readyState === 'complete') start(); else w.addEventListener('load', start, { once: true });
})();
