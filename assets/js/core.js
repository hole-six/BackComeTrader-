/* BackComTrader core runtime — site-wide behaviour. OWNER: T0-foundation. Loaded (deferred) on every page.
 *
 * Re-implements backcom.io's MenuBehaviour, ThemeToggle, SupportToggle, BackToTop, RevealRoot, SpotlightRoot,
 * CountUp, CookieConsent, disclaimer + risk bar + promo bar scripts in vanilla JS.
 *
 * ---------------------------------------------------------------------------------------------------------
 * HOOKS FOR PAGE TICKETS (declarative, no JS needed):
 *
 *   data-rv | data-rv="pop|left|right|fade"   reveal on scroll (staggered, like source RevealRoot)
 *   class="bc-spot"                           pointer spotlight (sets --fx-x/--fx-y)
 *   data-countup="$8.2M+"                     animates the number inside when 40% visible (locale-aware separators)
 *   data-bc-tabs                              tabs: container with [role=tablist] > [role=tab][aria-controls] and
 *                                             [role=tabpanel] ids. Arrow keys supported. Optional data-bc-tabs-hash
 *                                             to sync with location.hash. Emits 'bc:tab' {detail:{tab,panel}}.
 *   details[data-bc-accordion-group="x"]      only one <details> of the same group open at a time
 *   data-bc-copy="text" | data-bc-copy-target="#sel"   copy to clipboard; adds .is-done for 1.6s; toast
 *   data-bc-toast="Message"                   shows a toast on click
 *   input.bc-range[data-bc-range]             keeps --p (fill %) in sync for the range track
 *   data-bc-modal-open="id" / <div data-bc-modal="id" hidden>   simple modal (Esc / backdrop / [data-bc-modal-close])
 *   data-cookie-settings                      opens the cookie preferences panel (also #cookie-settings / #cai-dat-cookie)
 *   data-bc-theme-toggle                      toggles light/dark (persists localStorage 'bc-theme')
 *   details[data-bcnav]                       closes on outside click / Escape; data-bcnav-bar opens on hover (fine pointer)
 *                                             (slim app header, header[data-chrome="app"]: click only, closes on leave/scroll)
 *
 * JS API: window.BC = { toast(msg, {type:'ok'|'error'|'warn', ms}), copy(text) -> Promise<bool>, lang,
 *                       theme(), setTheme('light'|'dark'), consent() -> {analytics, marketing}|null }
 * Events: 'bc:theme' {detail:{theme}}, 'bc:consent' {detail:{analytics, marketing}}
 *
 * QA / automated tests: overlays that block clicks can be pre-dismissed with localStorage before navigation:
 *   localStorage.bc_disc_v1 = Date.now()            // disclaimer dialog #bcdc (30 days)
 *   localStorage.bc_consent_v1 = JSON.stringify({rev:2, ts:Date.now(), analytics:false, marketing:false})  // cookie bar
 *   localStorage.bc_riskbar_v1 = '1'                // risk bar (.bc-ck-bar)
 * ---------------------------------------------------------------------------------------------------------
 */
(function () {
  'use strict';
  var d = document, de = d.documentElement, w = window;
  var HL = (function (t) { t = (t || 'vi').toLowerCase(); return t === 'zh-tw' ? 'tw' : t === 'fil' ? 'tl' : t.slice(0, 2); })(de.lang);   // site language code of <html lang>: vi, en, ko, ... (src/config/langs.mjs); zh-TW -> tw, fil -> tl (not the first two letters)
  var LANG = HL === 'vi' ? 'vi' : 'en';                    // inline tables exist for vi and en only: every other language starts from the English one
  var reduce = function () { return w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches; };
  var ls = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  var BC = w.BC = w.BC || {};
  BC.lang = LANG;
  /* ---- i18n: BC.t(key, vi, en, vars). vi and en text stays inline at the call site (vi / en pages load nothing extra); any other
     language gets its strings from /assets/i18n/<code>.json (src/data/<code>/ui-js.json, fetched by /assets/js/i18n.js, which only
     those pages load). Until that file has arrived, and for a key a language does not translate, BC.t returns the English text.
     BC.i18n.ready(fn) runs fn now (vi, en) or once the dictionary is in. Keys: scripts/i18n-ui-sync.mjs --js lists every BC.t call. ---- */
  var I18N = BC.i18n = BC.i18n || { lang: HL, dict: {}, loaded: HL === 'vi' || HL === 'en' || !d.querySelector('link[data-bc-i18n]'), q: [] };
  I18N.set = function (o) {
    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) I18N.dict[k] = o[k];
    I18N.loaded = true; var q = I18N.q.splice(0);
    for (var i = 0; i < q.length; i++) { try { q[i](); } catch (e) {} }
  };
  I18N.ready = function (fn) { if (I18N.loaded) fn(); else I18N.q.push(fn); };
  BC.t = function (key, vi, en, vars) {
    var v = I18N.dict[key]; if (v == null) v = LANG === 'vi' ? vi : en; if (v == null) v = en == null ? '' : en;
    return vars ? String(v).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] == null ? m : vars[k]; }) : String(v);
  };

  /* ---------------- theme ---------------- */
  function setTheme(t) {
    de.setAttribute('data-theme', t);
    ls.set('bc-theme', t);
    var m = d.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', t === 'light' ? '#F6F5F1' : '#0B0B0C');
    w.dispatchEvent(new CustomEvent('bc:theme', { detail: { theme: t } }));
  }
  BC.theme = function () { return de.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; };
  BC.setTheme = setTheme;
  d.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-bc-theme-toggle]');
    if (b) setTheme(BC.theme() === 'light' ? 'dark' : 'light');
  });
  // sync across tabs
  w.addEventListener('storage', function (e) { if (e.key === 'bc-theme' && e.newValue) de.setAttribute('data-theme', e.newValue === 'light' ? 'light' : 'dark'); });

  /* ---------------- menus (MenuBehaviour port) ---------------- */
  function openNavs() { return [].slice.call(d.querySelectorAll('details[data-bcnav][open]')); }
  d.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var open = openNavs(); if (!open.length) return;
    open.forEach(function (x) { x.open = false; });
    var a = d.activeElement, n = (a && a.closest && a.closest('details[data-bcnav]')) || open[open.length - 1];
    var s = n && n.querySelector('summary'); if (s) s.focus();
  });
  // capture phase: the chart canvas / toolbar / hub may stop propagation, the menus must still close
  d.addEventListener('pointerdown', function (e) {
    var t = e.target;
    openNavs().forEach(function (o) {
      if (o.contains(t)) return;
      var p = o.parentElement && o.parentElement.closest('details[data-bcnav][open]');
      if (!(p && p.contains(t))) o.open = false;
    });
  }, true);
  // Slim app header (chart / library, header[data-chrome="app"]): it sits right above the chart toolbar, so its menus
  // open on click / tap only (never on hover) and close on outside click, Escape, the pointer leaving the menu, scroll
  // or wheel outside the menu, and on load / bfcache restore (no menu may be open when the page appears).
  function inApp(el) { return !!(el && el.closest && el.closest('header[data-chrome="app"]')); }
  function appNavs() { return openNavs().filter(inApp); }
  function closeAppNavs(e) {
    var t = e && e.target;
    appNavs().forEach(function (o) { if (!(t instanceof Node && o.contains(t))) o.open = false; });
  }
  d.addEventListener('scroll', closeAppNavs, true);
  d.addEventListener('wheel', closeAppNavs, { capture: true, passive: true });
  w.addEventListener('pageshow', function () { closeAppNavs(); });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { closeAppNavs(); }); else closeAppNavs();
  d.addEventListener('toggle', function (e) {
    var t = e.target;
    if (!(t instanceof HTMLDetailsElement) || !t.open) return;
    if (t.hasAttribute('data-bcnav')) {
      openNavs().forEach(function (o) { if (o !== t && !o.contains(t) && !t.contains(o)) o.open = false; });
    }
    var g = t.getAttribute('data-bc-accordion-group');
    if (g) [].forEach.call(d.querySelectorAll('details[data-bc-accordion-group="' + g + '"][open]'), function (o) { if (o !== t) o.open = false; });
  }, true);
  var fine = w.matchMedia('(hover: hover) and (pointer: fine)'), hoverT = 0, subT = 0;
  d.addEventListener('mouseover', function (e) {
    if (!(e.target instanceof Element)) return;
    // Rebates mega: switch forex/crypto sub panel
    var sub = e.target.closest('[data-sub]'), mega = sub && sub.closest('.bc-mega');
    if (sub && mega && mega.dataset.active !== sub.dataset.sub) {
      var apply = function () { if (sub.matches(':hover')) mega.dataset.active = sub.dataset.sub; };
      clearTimeout(subT); mega.dataset.active ? (subT = setTimeout(apply, 150)) : apply();
    }
    if (!fine.matches) return;
    var o = e.target.closest('details[data-bcnav-bar]');
    if (o && !inApp(o)) { clearTimeout(hoverT); if (!o.open) o.open = true; } // app header: click only
    else if (o) clearTimeout(hoverT); // back inside an open app menu: keep it open
  });
  d.addEventListener('focusin', function (e) {
    var sub = e.target.closest && e.target.closest('[data-sub]'), mega = sub && sub.closest('.bc-mega');
    if (sub && mega) mega.dataset.active = sub.dataset.sub;
  });
  d.addEventListener('mouseout', function (e) {
    if (!fine.matches || !(e.target instanceof Element)) return;
    var app = inApp(e.target);
    var o = e.target.closest(app ? 'details[data-bcnav]' : 'details[data-bcnav-bar]'); if (!o || (app && !o.open)) return;
    if (app && o.hasAttribute('data-bc-drawer')) return; // mobile drawer: closes by tap / Escape only
    var r = e.relatedTarget; if (r instanceof Node && o.contains(r)) return;
    clearTimeout(hoverT);
    // app header: leaving the opened menu closes it even though its summary still has focus from the click
    hoverT = setTimeout(function () { if (!o.matches(':hover') && (app || !o.contains(d.activeElement))) o.open = false; }, app ? 250 : 180);
  });
  // bottom sheets (Thêm / quick menu): a tap anywhere outside the open sheet closes it (header, dimmed page, other tabs)
  d.addEventListener('click', function (e) {
    var open = d.querySelectorAll('.bc-bottom-nav details[data-bc-drawer][open]');
    for (var i = 0; i < open.length; i++) if (!open[i].contains(e.target)) open[i].open = false;
  });
  // close the drawer after choosing a same-page anchor
  d.addEventListener('click', function (e) {
    var close = e.target.closest && e.target.closest('[data-bc-drawer-close]');
    if (close) {
      var drawer = close.closest('details[data-bc-drawer]');
      drawer.open = false;
      drawer.querySelector('summary').focus();
      return;
    }
    var a = e.target.closest && e.target.closest('details[data-bc-drawer] a[href^="#"]');
    if (a) a.closest('details[data-bc-drawer]').open = false;
  });

  /* ---------------- language switch: keep hash/query when the alternate is the same page ---------------- */
  d.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-bc-lang-link]');
    if (!a) return;
    ls.set('bc-lang', a.getAttribute('data-bc-lang-link'));
    // same page in the other language (not a "language home" fallback): carry the query string and #hash over
    if (!a.hasAttribute('data-bc-lang-home') && !/[?#]/.test(a.getAttribute('href') || '')) a.href = a.getAttribute('href') + w.location.search + w.location.hash;
  });
  // the mobile sheet's language list opens inline at the bottom of the sheet: scroll it into view
  d.addEventListener('toggle', function (e) {
    var t = e.target;
    if (t.open && t.classList && t.classList.contains('bc-lang--sheet')) setTimeout(function () { t.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 30);
  }, true);

  /* ---------------- promo bar (ldtb) ---------------- */
  d.addEventListener('click', function (e) {
    var n = e.target.closest && e.target.closest('#ldtbClose'); if (!n) return;
    e.preventDefault(); de.classList.add('ldtb-off');
    ls.set('bc_turbo_bar_until', String(Date.now() + 7 * 864e5));
  });

  /* ---------------- disclaimer dialog (bc_disc_v1, 30 days) ---------------- */
  (function () {
    var p = d.getElementById('bcdc'); if (!p || p.hidden) return;
    var prev = d.activeElement, done = false;
    p.style.opacity = '1';
    function items() { return [].slice.call(p.querySelectorAll('a[href],button:not([disabled])')).filter(function (n) { return n.getClientRects().length > 0; }); }
    function ok() {
      if (done) return; done = true;
      ls.set('bc_disc_v1', String(Date.now()));
      p.style.opacity = ''; p.style.pointerEvents = 'none';
      p.classList.add('is-closing'); d.removeEventListener('keydown', key);
      setTimeout(function () { p.hidden = true; p.classList.remove('is-closing'); p.style.pointerEvents = ''; if (prev && prev.focus) prev.focus(); w.dispatchEvent(new CustomEvent('bc:disclaimer')); }, 220);
    }
    function key(e) {
      if (e.key === 'Escape') { ok(); return; }
      if (e.key !== 'Tab') return;
      var f = items(); if (!f.length) return;
      var first = f[0], last = f[f.length - 1], cur = d.activeElement, inside = p.contains(cur);
      if (e.shiftKey) { if (!inside || cur === first || cur === p) { e.preventDefault(); last.focus(); } }
      else if (!inside || cur === last) { e.preventDefault(); first.focus(); }
    }
    requestAnimationFrame(function () { setTimeout(function () { try { p.focus({ preventScroll: true }); } catch (e) { p.focus(); } }, 0); });
    var b = d.getElementById('bcdc-ok'); if (b) b.addEventListener('click', ok);
    d.addEventListener('keydown', key);
  })();

  /* ---------------- risk bar (bc_riskbar_v1) ---------------- */
  (function () {
    var b = d.getElementById('bc-rb'); if (!b) return;
    if (ls.get('bc_riskbar_v1') === '1') return;
    function pad() {
      var h = b.hidden ? 0 : b.offsetHeight; if (h > 0) h += parseFloat(getComputedStyle(b).bottom) || 0;
      de.style.paddingBottom = h > 0 ? h + 'px' : ''; de.style.setProperty('--bc-rb-h', (h > 0 ? h : 0) + 'px');
    }
    b.hidden = false; requestAnimationFrame(function () { b.classList.add('is-in'); });
    if (w.ResizeObserver) new ResizeObserver(pad).observe(b); else { pad(); w.addEventListener('resize', pad); }
    var x = d.getElementById('bc-rb-x');
    if (x) x.addEventListener('click', function () {
      ls.set('bc_riskbar_v1', '1'); b.classList.remove('is-in');
      de.style.paddingBottom = ''; de.style.setProperty('--bc-rb-h', '0px');
      setTimeout(function () { b.hidden = true; }, 320);
    });
  })();

  /* ---------------- floating support + back to top ---------------- */
  (function () {
    var s = d.querySelector('[data-bc-support]'); if (!s) return;
    var tg = s.querySelector('.bc-sup-toggle');
    function set(open) {
      s.toggleAttribute('data-open', open); tg.setAttribute('aria-expanded', String(open));
      var l = open ? tg.dataset.labelClose : tg.dataset.labelOpen; tg.setAttribute('aria-label', l); tg.title = l;
    }
    if (tg) {
      tg.addEventListener('click', function () { set(!s.hasAttribute('data-open')); });
      d.addEventListener('pointerdown', function (e) { if (s.hasAttribute('data-open') && !s.contains(e.target)) set(false); });
      d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && s.hasAttribute('data-open')) { set(false); tg.focus(); } });
    }
    var top = s.querySelector('[data-bc-top]');
    if (top) {
      var on = false;
      var upd = function () {
        var v = w.scrollY > 500; if (v === on) return; on = v;
        top.classList.toggle('is-on', v); top.setAttribute('aria-hidden', String(!v)); v ? top.removeAttribute('tabindex') : top.setAttribute('tabindex', '-1');
      };
      upd(); w.addEventListener('scroll', upd, { passive: true });
      top.addEventListener('click', function () { if (on) w.scrollTo({ top: 0, behavior: reduce() ? 'auto' : 'smooth' }); });
    }
  })();

  /* ---------------- cookie consent (bc_consent_v1, rev 2, 1 year) ---------------- */
  BC.i18n.ready(function () {
    var K = 'bc_consent_v1';
    var T = {
      region: BC.t('core.cookie.region', 'Thông báo cookie', 'Cookie notice'),
      barTitle: BC.t('core.cookie.barTitle', 'Cookie Trên BackComTrader', 'Cookies On BackComTrader'),
      barText: BC.t('core.cookie.barText', 'BackComTrader dùng cookie cần thiết và cookie đo lường (Google Analytics) để cải thiện nội dung. Cookie quảng cáo chỉ bật khi bạn đồng ý. Không muốn được đo lường, bấm Từ Chối.', 'BackComTrader uses necessary cookies and measurement cookies (Google Analytics) to improve the content. Advertising cookies only run if you agree. Choose Reject to turn measurement off too.'),
      policy: BC.t('core.cookie.policy', 'Chính Sách Cookie', 'Cookie Policy'),
      customize: BC.t('core.cookie.customize', 'Tuỳ Chỉnh', 'Customise'),
      reject: BC.t('core.cookie.reject', 'Từ Chối', 'Reject'),
      accept: BC.t('core.cookie.accept', 'Đồng Ý', 'Accept'),
      panelTitle: BC.t('core.cookie.panelTitle', 'Tuỳ Chọn Cookie', 'Cookie Preferences'),
      close: BC.t('core.cookie.close', 'Đóng', 'Close'),
      intro: BC.t('core.cookie.intro', 'Chọn loại cookie bạn cho phép. Bạn đổi lại được bất cứ lúc nào bằng nút Cài Đặt Cookie ở chân trang.', 'Choose which cookies you allow. You can change this at any time with the Cookie Settings button in the footer.'),
      nec: BC.t('core.cookie.nec', 'Cần Thiết', 'Necessary'),
      necD: BC.t('core.cookie.necD', 'Ngôn ngữ, bảo mật và ghi nhớ lựa chọn này. Thiếu chúng website không chạy được.', 'Language, security and remembering this choice. The site cannot work without them.'),
      always: BC.t('core.cookie.always', 'Luôn bật', 'Always on'),
      an: BC.t('core.cookie.an', 'Đo Lường', 'Measurement'),
      anD: BC.t('core.cookie.anD', 'Đếm lượt xem và nút được bấm để cải thiện nội dung (Google Analytics). Bật sẵn, tắt được.', 'Counts page views and clicks so we can improve the content (Google Analytics). On by default; you can turn it off.'),
      mk: BC.t('core.cookie.mk', 'Quảng Cáo', 'Advertising'),
      mkD: BC.t('core.cookie.mkD', 'Đo hiệu quả quảng cáo trên Facebook và Instagram (Meta Pixel).', 'Measures how our ads perform on Facebook and Instagram (Meta Pixel).'),
      rejectAll: BC.t('core.cookie.rejectAll', 'Từ Chối Tất Cả', 'Reject All'),
      acceptAll: BC.t('core.cookie.acceptAll', 'Đồng Ý Tất Cả', 'Accept All'),
      save: BC.t('core.cookie.save', 'Lưu Lựa Chọn', 'Save Choices'),
      policyHref: LANG === 'vi' ? '/vi/chinh-sach-cookie' : '/' + (HL === 'en' ? 'en' : HL) + '/cookie-policy',
    };
    var IC = function (p, s) { return '<svg aria-hidden="true" viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>'; };
    var COOKIE = '<path d="M12 2.5a9.5 9.5 0 1 0 9.5 9.5 4 4 0 0 1-4.75-4.75A4 4 0 0 1 12 2.5z"></path><path d="M8.5 8.5h.01M16 15.5h.01M12 12h.01M11 17h.01M7 14h.01" stroke-width="2.6"></path>';
    var TUNE = '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"></path><circle cx="16" cy="7" r="2"></circle><circle cx="8" cy="17" r="2"></circle>';
    var SHIELD = '<path d="M12 3l7.5 3v5.2c0 4.6-3.1 8.3-7.5 9.8-4.4-1.5-7.5-5.2-7.5-9.8V6L12 3z"></path><path d="M9 12l2 2 4-4"></path>';
    var CHART = '<path d="M4 20h16M7.5 16v-4M12 16V7M16.5 16v-6.5"></path>';
    var MEGA = '<path d="M3 10.5v3a1 1 0 0 0 1 1h3l9 4.5V5L7 9.5H4a1 1 0 0 0-1 1z"></path><path d="M7 14.5l1.4 5h2.4l-1.2-4.4M19.5 9.5a3.5 3.5 0 0 1 0 5"></path>';
    var X = '<path d="M6 6l12 12M18 6L6 18"></path>';
    function read() {
      try { var o = JSON.parse(ls.get(K) || 'null'); var now = Date.now();
        if (!o || o.rev !== 2 || typeof o.ts !== 'number' || now - o.ts > 31536e6 || o.ts > now + 6e4) return null;
        return { analytics: o.analytics === true, marketing: o.marketing === true };
      } catch (e) { return null; }
    }
    T.previewTag = BC.t('core.cookie.previewTag', 'Xem trước', 'Preview');
    T.previewNote = BC.t('core.cookie.previewNote', 'Chế độ xem trước: lựa chọn ở đây không được lưu.', 'Preview mode: choices made here are not saved.');
    var preview = false; try { preview = new URLSearchParams(location.search).has('cookie-preview'); } catch (e) {}
    var saved = read(), cur = saved || { analytics: true, marketing: false };
    BC.consent = function () { return read(); };
    // gtag consent update + Meta consent (source fn r()); a valid stored choice is re-applied on load
    function signal(c) {
      var g = function (b) { return b ? 'granted' : 'denied'; };
      try { if (w.gtag) w.gtag('consent', 'update', { analytics_storage: g(!c || c.analytics), ad_storage: g(c && c.marketing), ad_user_data: g(c && c.marketing), ad_personalization: g(c && c.marketing) }); } catch (e) {}
      try { if (w.fbq) w.fbq('consent', c.marketing ? 'grant' : 'revoke'); } catch (e) {}
    }
    if (saved) signal(saved);
    function dropGaCookies() {
      try {
        var names = d.cookie.split(';').map(function (x) { return (x.split('=')[0] || '').trim(); }).filter(function (x) { return /^_ga($|_)|^_gid$|^_gat/.test(x); });
        if (!names.length) return;
        var parts = location.hostname.split('.'), doms = [null];
        for (var i = 0; i < parts.length - 1; i++) doms.push('.' + parts.slice(i).join('.'));
        names.forEach(function (n) { doms.forEach(function (dm) { d.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + (dm ? '; domain=' + dm : ''); }); });
      } catch (e) {}
    }
    var root = d.getElementById('bc-ck-root'), bar = null, scrim = null, opener = null;
    function store(c) {
      var was = cur.analytics;
      if (!preview) ls.set(K, JSON.stringify({ rev: 2, ts: Date.now(), analytics: c.analytics, marketing: c.marketing }));
      cur = c; signal(c);
      if (!preview && was && !c.analytics) dropGaCookies();
      w.dispatchEvent(new CustomEvent('bc:consent', { detail: c }));
      if (bar) { bar.remove(); bar = null; }
      closePanel();
    }
    function showBar() {
      if (bar || !root) return;
      bar = d.createElement('div'); bar.className = 'bc-ck-bar bc-glass'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', T.region);
      bar.innerHTML = (preview ? '<span class="bc-ck-tag" style="position:absolute;top:-10px;left:16px;padding:2px 10px;border-radius:9999px;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;background:var(--color-accent);color:var(--color-cta-ink,#0a0c06)" title="' + T.previewNote + '">' + T.previewTag + '</span>' : '') + '<span class="bc-ck-ic" aria-hidden="true">' + IC(COOKIE) + '</span><p class="bc-ck-title">' + T.barTitle + '</p><p class="bc-ck-text">' + T.barText + ' <a href="' + T.policyHref + '">' + T.policy + '</a></p><div class="bc-ck-actions"><button type="button" class="bc-ck-btn is-quiet bc-press" data-ck="custom">' + IC(TUNE, 18) + T.customize + '</button><button type="button" class="bc-ck-btn is-solid bc-press" data-ck="reject">' + T.reject + '</button><button type="button" class="bc-ck-btn is-solid bc-press" data-ck="accept">' + T.accept + '</button></div>';
      root.appendChild(bar);
    }
    function closePanel() {
      if (!scrim) return; scrim.remove(); scrim = null; de.style.overflow = '';
      if (bar) bar.removeAttribute('inert');
      if (opener && d.contains(opener)) { var o = opener; requestAnimationFrame(function () { o.focus(); }); } opener = null;
    }
    function openPanel(from) {
      if (scrim || !root) return; opener = from || d.activeElement;
      scrim = d.createElement('div'); scrim.className = 'bc-ck-scrim';
      scrim.innerHTML = '<div class="bc-ck-panel" role="dialog" aria-modal="true" aria-labelledby="bc-ck-t" aria-describedby="bc-ck-i"><span class="bc-ck-grip" aria-hidden="true"></span><div class="bc-ck-head"><span class="bc-ck-ic" aria-hidden="true">' + IC(COOKIE) + '</span><h2 id="bc-ck-t">' + T.panelTitle + '</h2><button type="button" class="bc-ck-x bc-press" aria-label="' + T.close + '" data-ck="close">' + IC(X) + '</button></div><p id="bc-ck-i" class="bc-ck-intro">' + T.intro + ' <a href="' + T.policyHref + '">' + T.policy + '</a></p><ul class="bc-ck-cats">'
        + '<li class="bc-ck-cat"><div class="bc-ck-row"><span class="bc-ck-cat-ic" aria-hidden="true">' + IC(SHIELD) + '</span><span class="bc-ck-cat-body"><span class="bc-ck-t">' + T.nec + '</span><span class="bc-ck-d">' + T.necD + '</span></span><span class="bc-ck-pill">' + T.always + '</span></div></li>'
        + '<li class="bc-ck-cat"><label class="bc-ck-row" for="bc-ck-an"><span class="bc-ck-cat-ic" aria-hidden="true">' + IC(CHART) + '</span><span class="bc-ck-cat-body"><span id="bc-ck-an-t" class="bc-ck-t">' + T.an + '</span><span id="bc-ck-an-d" class="bc-ck-d">' + T.anD + '</span></span><span class="bc-ck-switch"><input id="bc-ck-an" role="switch" aria-labelledby="bc-ck-an-t" aria-describedby="bc-ck-an-d" type="checkbox"' + (cur.analytics ? ' checked' : '') + '><span class="bc-ck-track" aria-hidden="true"></span></span></label></li>'
        + '<li class="bc-ck-cat"><label class="bc-ck-row" for="bc-ck-mk"><span class="bc-ck-cat-ic" aria-hidden="true">' + IC(MEGA) + '</span><span class="bc-ck-cat-body"><span id="bc-ck-mk-t" class="bc-ck-t">' + T.mk + '</span><span id="bc-ck-mk-d" class="bc-ck-d">' + T.mkD + '</span></span><span class="bc-ck-switch"><input id="bc-ck-mk" role="switch" aria-labelledby="bc-ck-mk-t" aria-describedby="bc-ck-mk-d" type="checkbox"' + (cur.marketing ? ' checked' : '') + '><span class="bc-ck-track" aria-hidden="true"></span></span></label></li>'
        + '</ul><div class="bc-ck-foot"><button type="button" class="bc-ck-btn is-line bc-press" data-ck="reject">' + T.rejectAll + '</button><button type="button" class="bc-ck-btn is-line bc-press" data-ck="accept">' + T.acceptAll + '</button><button type="button" class="bc-ck-btn is-cta bc-cta bc-press" data-ck="save">' + T.save + '</button></div></div>';
      root.appendChild(scrim); de.style.overflow = 'hidden'; if (bar) bar.setAttribute('inert', '');
      var panel = scrim.firstChild; var f = panel.querySelector('button,input,a[href]'); if (f) f.focus();
      scrim.addEventListener('mousedown', function (e) { if (e.target === scrim) closePanel(); });
      panel.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); closePanel(); return; }
        if (e.key !== 'Tab') return;
        var q = [].slice.call(panel.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href]')); if (!q.length) return;
        var a = q[0], z = q[q.length - 1];
        if (e.shiftKey && d.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && d.activeElement === z) { e.preventDefault(); a.focus(); }
      });
    }
    d.addEventListener('click', function (e) {
      var s = e.target.closest && e.target.closest('[data-cookie-settings]');
      if (s) { e.preventDefault(); openPanel(s); return; }
      var b = e.target.closest && e.target.closest('[data-ck]'); if (!b) return;
      var a = b.getAttribute('data-ck');
      if (a === 'custom') openPanel(b);
      else if (a === 'close') closePanel();
      else if (a === 'reject') store({ analytics: false, marketing: false });
      else if (a === 'accept') store({ analytics: true, marketing: true });
      else if (a === 'save') store({ analytics: !!d.getElementById('bc-ck-an').checked, marketing: !!d.getElementById('bc-ck-mk').checked });
    });
    function hash() { if (location.hash === '#cai-dat-cookie' || location.hash === '#cookie-settings') openPanel(null); }
    w.addEventListener('hashchange', hash); hash();
    if (!saved || preview) {
      // the bar waits until the disclaimer dialog is closed (MutationObserver on its hidden attribute, as the source)
      var dc = d.getElementById('bcdc');
      if (dc && !dc.hidden && w.MutationObserver) {
        var mo = new MutationObserver(function () { if (dc.hidden) { mo.disconnect(); showBar(); } });
        mo.observe(dc, { attributes: true, attributeFilter: ['hidden'] });
      } else showBar();
    }
  });

  /* ---------------- reveal on scroll (RevealRoot port) ---------------- */
  (function () {
    if (!('IntersectionObserver' in w) || reduce()) return;
    var els = [].slice.call(d.querySelectorAll('[data-rv]')); if (!els.length) return;
    var vh = w.innerHeight, seen = new WeakSet(), armed = false, queue = [], raf = 0;
    var flush = function () {
      raf = 0;
      queue.sort(function (a, b) { return Math.round(a.r.top / 24) - Math.round(b.r.top / 24) || a.r.left - b.r.left; })
        .forEach(function (q, i) { var dl = 70 * Math.min(i, 6); q.el.style.setProperty('--rv-d', dl + 'ms'); q.el.classList.add('rv-in'); setTimeout(function () { q.el.classList.add('rv-done'); }, dl + 950); });
      queue = [];
    };
    var io = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) {
        if (!seen.has(en.target)) {
          seen.add(en.target); var r = en.boundingClientRect;
          if (r.width && r.top < 0.94 * vh && r.bottom > 0) { en.target.classList.add('rv-in', 'rv-done'); io.unobserve(en.target); return; }
          if (!armed) return;
        }
        if (en.isIntersecting) { io.unobserve(en.target); queue.push({ el: en.target, r: en.boundingClientRect }); }
      });
      if (!armed) { armed = true; de.classList.add('bc-rv'); }
      if (queue.length && !raf) raf = requestAnimationFrame(flush);
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    els.forEach(function (e) { io.observe(e); });
    var loop = new IntersectionObserver(function (ents) { ents.forEach(function (t) { t.target.toggleAttribute('data-off', !t.isIntersecting); }); }, { rootMargin: '160px 0px' });
    [].forEach.call(d.querySelectorAll('[data-loop]'), function (e) { loop.observe(e); });
  })();

  /* ---------------- spotlight (.bc-spot) ---------------- */
  if (w.matchMedia && w.matchMedia('(hover: hover)').matches) {
    d.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      var o = e.target.closest && e.target.closest('.bc-spot, .vtp-whycard, .vtp-trust-card, .bca-card, .bca-member'); if (!o) return;
      var r = o.getBoundingClientRect();
      o.style.setProperty('--fx-x', Math.round(e.clientX - r.left) + 'px'); o.style.setProperty('--fx-y', Math.round(e.clientY - r.top) + 'px');
    }, { passive: true });
  }

  /* ---------------- count up ([data-countup]) — CountUp port (module 9753) ---------------- */
  // value regex /^([^\d]*)([\d.,]+)(.*)$/ -> prefix/number/suffix; separators by locale; a sr-only span always holds the
  // final value; if the first observation happens after 1200 ms with the element already visible, no animation.
  (function () {
    var els = d.querySelectorAll('[data-countup]'); if (!els.length) return;
    [].forEach.call(els, function (el) {
      if (el.hasAttribute('data-countup-ready')) return; el.setAttribute('data-countup-ready', '');
      var val = el.getAttribute('data-countup') || el.textContent.trim();
      var sr = d.createElement('span'); sr.className = 'sr-only'; sr.textContent = val;
      var vis = d.createElement('span'); vis.setAttribute('aria-hidden', 'true'); vis.textContent = val;
      el.textContent = ''; el.appendChild(sr); el.appendChild(vis);
      if (!('IntersectionObserver' in w) || reduce()) return;
      var m = /^([^\d]*)([\d.,]+)(.*)$/.exec(val); if (!m) return;
      var vi = (el.getAttribute('data-countup-locale') || 'en') === 'vi', th = vi ? '.' : ',', dec = vi ? ',' : '.';
      var n = Number(m[2].split(th).join('').replace(dec, '.')), fd = (m[2].split(dec)[1] || '').length, grouped = m[2].indexOf(th) >= 0;
      if (!isFinite(n)) return;
      var dur = +el.getAttribute('data-countup-ms') || 1400, first = true;
      var fmt = function (c) { return m[1] + (grouped ? c.toLocaleString(vi ? 'vi-VN' : 'en-US', { minimumFractionDigits: fd, maximumFractionDigits: fd }) : c.toFixed(fd).replace('.', dec)) + m[3]; };
      var io = new IntersectionObserver(function (ents) {
        var wasFirst = first; first = false;
        if (wasFirst && performance.now() > 1200 && ents.some(function (e) { return e.isIntersecting; })) { io.disconnect(); return; }
        if (!ents.some(function (e) { return e.isIntersecting && e.intersectionRatio >= 0.4; })) return;
        io.disconnect(); var t0 = performance.now();
        el.setAttribute('data-counting', '');
        var step = function (t) {
          var p = Math.min(1, (t - t0) / dur), c = n * (1 - Math.pow(1 - p, 3));
          vis.textContent = fmt(c);
          if (p < 1) requestAnimationFrame(step); else { vis.textContent = val; el.removeAttribute('data-counting'); }
        };
        vis.textContent = fmt(0); requestAnimationFrame(step);
      }, { threshold: [0, 0.4] });
      io.observe(el);
    });
  })();

  /* ---------------- toast ---------------- */
  var box = null;
  BC.toast = function (msg, o) {
    o = o || {};
    if (!box) { box = d.createElement('div'); box.className = 'bc-toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); d.body.appendChild(box); }
    var t = d.createElement('div'); t.className = 'bc-toast' + (o.type && o.type !== 'ok' ? ' bc-toast--' + o.type : ''); t.textContent = msg;
    box.appendChild(t);
    setTimeout(function () { t.classList.add('is-out'); setTimeout(function () { t.remove(); }, 220); }, o.ms || 2600);
    return t;
  };
  d.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-bc-toast]'); if (b) BC.toast(b.getAttribute('data-bc-toast'));
  });

  /* ---------------- clipboard ---------------- */
  BC.copy = function (text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { return true; }, fallback);
    return Promise.resolve(fallback());
    function fallback() {
      var ta = d.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      d.body.appendChild(ta); ta.select(); var ok = false; try { ok = d.execCommand('copy'); } catch (e) {} ta.remove(); return ok;
    }
  };
  d.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-bc-copy],[data-bc-copy-target]'); if (!b) return;
    e.preventDefault();
    var txt = b.getAttribute('data-bc-copy');
    if (txt == null) { var t = d.querySelector(b.getAttribute('data-bc-copy-target')); txt = t ? (t.value != null && t.tagName !== 'DIV' ? t.value : t.textContent).trim() : ''; }
    BC.copy(txt).then(function (ok) {
      if (!ok) return;
      b.classList.add('is-done'); setTimeout(function () { b.classList.remove('is-done'); }, 1600);
      if (!b.hasAttribute('data-bc-silent')) BC.toast(BC.t('core.copied', 'Đã sao chép', 'Copied'));
    });
  });

  /* ---------------- tabs ([data-bc-tabs]) ---------------- */
  function initTabs(root) {
    var tabs = [].slice.call(root.querySelectorAll('[role=tab]')).filter(function (t) { return t.closest('[data-bc-tabs]') === root; });
    if (!tabs.length) return;
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab, p = d.getElementById(t.getAttribute('aria-controls'));
        t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; if (p) p.hidden = !on;
      });
      if (focus) tab.focus();
      if (root.hasAttribute('data-bc-tabs-hash') && tab.id) history.replaceState(null, '', '#' + tab.id);
      root.dispatchEvent(new CustomEvent('bc:tab', { bubbles: true, detail: { tab: tab, panel: d.getElementById(tab.getAttribute('aria-controls')) } }));
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(t); });
      t.addEventListener('keydown', function (e) {
        var k = e.key, j = k === 'ArrowRight' ? i + 1 : k === 'ArrowLeft' ? i - 1 : k === 'Home' ? 0 : k === 'End' ? tabs.length - 1 : null;
        if (j == null) return; e.preventDefault(); select(tabs[(j + tabs.length) % tabs.length], true);
      });
    });
    var h = root.hasAttribute('data-bc-tabs-hash') && location.hash && root.querySelector(location.hash.replace(/[^#\w-]/g, ''));
    select(h && h.getAttribute('role') === 'tab' ? h : tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0] || tabs[0]);
  }
  [].forEach.call(d.querySelectorAll('[data-bc-tabs]'), initTabs);
  BC.initTabs = initTabs;

  /* ---------------- range fill ---------------- */
  function rangeFill(r) { var min = +r.min || 0, max = +r.max || 100; r.style.setProperty('--p', ((r.value - min) / (max - min || 1)) * 100 + '%'); }
  [].forEach.call(d.querySelectorAll('input[data-bc-range]'), rangeFill);
  d.addEventListener('input', function (e) { if (e.target.matches && e.target.matches('input[data-bc-range]')) rangeFill(e.target); });
  BC.rangeFill = rangeFill;

  /* ---------------- modals ---------------- */
  var modalOpener = null;
  function openModal(id, from) {
    var m = d.querySelector('[data-bc-modal="' + id + '"]'); if (!m) return;
    modalOpener = from || d.activeElement; m.hidden = false; de.style.overflow = 'hidden';
    var f = m.querySelector('button,input,select,textarea,a[href]'); if (f) f.focus();
  }
  function closeModal(m) { m.hidden = true; de.style.overflow = ''; if (modalOpener && modalOpener.focus) modalOpener.focus(); modalOpener = null; }
  BC.openModal = openModal;
  d.addEventListener('click', function (e) {
    var o = e.target.closest && e.target.closest('[data-bc-modal-open]');
    if (o) { e.preventDefault(); openModal(o.getAttribute('data-bc-modal-open'), o); return; }
    var c = e.target.closest && e.target.closest('[data-bc-modal-close]');
    var m = e.target.closest && e.target.closest('[data-bc-modal]');
    if (m && (c || e.target === m)) closeModal(m);
  });
  d.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var m = d.querySelector('[data-bc-modal]:not([hidden])'); if (m) closeModal(m);
  });

  /* ---------------- Meta Pixel, only after marketing consent (source inline script #17) ---------------- */
  // The fbq queue is created exactly as the source does; the fbevents.js network request is skipped on local/dev hosts
  // so test runs never reach Meta (product decision until the production domain exists).
  // DECISIONS "NO backcom.io anywhere": the old site's pixel id is not ours, so nothing loads until the owner's own
  // META_PIXEL_ID is published as <meta name="bc-meta-pixel" content="…"> (docs/KEYS.md, analytics section).
  (function () {
    var pm = d.querySelector('meta[name="bc-meta-pixel"]');
    var ID = (pm && /^\d{6,20}$/.test(pm.content || '') && pm.content) || '', PROD = !/^(localhost|127\.|0\.0\.0\.0|\[::1\]|$)/.test(location.hostname);
    function load() {
      if (!ID || w.fbq) return;
      var n = w.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!w._fbq) w._fbq = n; n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
      if (PROD) { var t = d.createElement('script'); t.async = true; t.src = 'https://connect.facebook.net/en_US/fbevents.js'; var s0 = d.getElementsByTagName('script')[0]; s0.parentNode.insertBefore(t, s0); }
      w.fbq('init', ID); w.fbq('track', 'PageView');
    }
    var c = BC.consent && BC.consent(); if (c && c.marketing === true) load();
    w.addEventListener('bc:consent', function (e) { if (e && e.detail && e.detail.marketing === true) load(); });
  })();

  /* ---------------- click tracking + ad-source attribution (TrackClicks port, module 13409) ---------------- */
  (function () {
    var CAMP = {} /* backcom.io's Exness ad campaign 44806 is not ours (docs/DECISIONS.md: Exness partner codes) */, BASE = { exness: 'https://one.toexness.com/a/bc1000/' };
    var GO_RE = /(^|\.)(go\.backcom\.io|ic\.com|ultgo\.com)$/i, EX_RE = /(^|\.)(toexness\.com|exnessonelink\.com)$/i, EX2_RE = /(^|\.)exness\.[a-z]+$/i;
    var KEY = 'bc_ad_src', P = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id', 'fbclid'];
    var U = P.filter(function (x) { return x !== 'fbclid'; }), ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
    var isEx = function (u) { return (u.protocol === 'https:' || u.protocol === 'http:') && (EX_RE.test(u.hostname) || (EX2_RE.test(u.hostname) && /^\/a\/[^/]+/i.test(u.pathname))); };
    var pick = function (o, k) { for (var x in o) if (x.trim().toLowerCase() === k) return o[x]; return ''; };
    var norm = function (o, luc) { var r = { luc: luc }; P.forEach(function (k) { var v = o[k]; if (typeof v === 'string' && v.trim()) r[k] = v.trim().slice(0, 500); }); return r.utm_source || r.utm_campaign || r.fbclid ? r : null; };
    var url = function (h, b) { try { var u = new URL(h, b); return u.protocol === 'https:' || u.protocol === 'http:' ? u : null; } catch (e) { return null; } };
    var ss = function () { try { return w.sessionStorage; } catch (e) { return null; } };
    var mem = null, seenHref = '';
    function capture() {
      try {
        if (location.href === seenHref) return; seenHref = location.href;
        var q = new URLSearchParams(location.search), o = {}; P.forEach(function (k) { var v = q.get(k); if (v !== null) o[k] = v; });
        var r = norm(o, Date.now()); if (!r) return; mem = r;
        var s = ss(); if (s) try { s.setItem(KEY, JSON.stringify(r)); } catch (e) {}
      } catch (e) {}
    }
    function stored() {
      var s = ss(); if (!s) return null;
      try { var j = JSON.parse(s.getItem(KEY) || 'null'); if (!j || typeof j !== 'object') return null; return norm(j, typeof j.luc === 'number' && isFinite(j.luc) ? j.luc : 0); } catch (e) { return null; }
    }
    function rewrite(a) {
      try {
        capture();
        var src = mem || stored(); if (!src) return;
        var h = a.getAttribute('href'); if (!h) return;
        var out = null, c = src.utm_campaign && src.utm_campaign.trim().toLowerCase(), camp = '';
        if (c) { var v = String(pick(CAMP, c)).trim(); camp = ID_RE.test(v) ? v : ''; }
        if (camp) {
          var u = url(h, location.href);
          if (u && u.hostname.toLowerCase() === 'go.backcom.io') { var tg = pick(BASE, u.pathname.replace(/^\/+|\/+$/g, '').toLowerCase()); u = tg ? url(tg) : null; }
          if (u && isEx(u) && /^\/a\/bc1000\/?$/i.test(u.pathname)) {
            u.pathname = u.pathname.replace(/\/?$/, '/'); u.searchParams.set('campaign', camp);
            var sx = u.toString(); if (sx !== new URL(h, location.href).toString()) out = sx;
          }
        }
        if (!out) {
          var ap = url(h, location.href);
          if (ap && ap.hostname.toLowerCase() === 'app.backcom.io') {
            var has = false; ap.searchParams.forEach(function (_, k) { if (k.toLowerCase().indexOf('utm_') === 0) has = true; });
            if (!has) { var ch = false; U.forEach(function (k) { if (src[k]) { ap.searchParams.set(k, src[k]); ch = true; } }); if (ch) out = ap.toString(); }
          }
        }
        if (out) a.setAttribute('href', out);
      } catch (e) {}
    }
    function infer(h) {
      var u; try { u = new URL(h, location.origin); } catch (e) { return null; }
      if (isEx(u)) return { name: 'broker_signup', params: { broker: 'exness', link_url: u.href } };
      if (GO_RE.test(u.hostname) || u.searchParams.has('camp')) return { name: 'broker_signup', params: { broker: u.hostname === 'go.backcom.io' ? u.pathname.replace(/^\/+|\/+$/g, '') : u.hostname.replace(/^www\./, ''), link_url: u.href } };
      if (u.hostname === 'app.backcom.io') return { name: 'app_open', params: { link_url: u.href } };
      // our own signup redirect pages /{lang}/go/<broker> (PARTNER_GO in src/config/brand.mjs)
      var gm = (u.hostname === location.hostname || u.hostname === 'localhost' || u.hostname === '127.0.0.1') && u.pathname.match(/^\/[a-z]{2}\/go\/(exness|xm|vantage)\/?$/);
      if (gm) return { name: 'broker_signup', params: { broker: gm[1], link_url: u.href } };
      var same = u.hostname === location.hostname || u.hostname === 'localhost' || u.hostname === '127.0.0.1';
      if (same && /-checker\/?$/.test(u.pathname)) return { name: 'checker_open', params: { checker: u.pathname.split('/').filter(Boolean).pop() || '' } };
      if (same && /\/(dang-ky-hoan-phi|rebate-signup|register-rebate|contact|lien-he)\/?$/.test(u.pathname)) return { name: 'consult_open', params: { link_url: u.pathname } };
      return null;
    }
    BC.trackInfer = infer;
    function send(ev) {
      try {
        if (w.dataLayer) w.dataLayer.push(Object.assign({ event: ev.name }, ev.params));
        if (w.gtag) w.gtag('event', ev.name, ev.params);
        if (w.fbq) { if (ev.name === 'broker_signup') w.fbq('track', 'Lead', ev.params); else w.fbq('trackCustom', ev.name, ev.params); }
      } catch (e) {}
    }
    var link = function (t) { return t instanceof Element ? t.closest('a[href]') : null; };
    d.addEventListener('click', function (e) {
      var t = e.target; if (!(t instanceof Element)) return;
      var a = link(t), el = t.closest('[data-track]:not([data-track=""])'), ev = null;
      if (el) {
        var p = {};
        for (var k in el.dataset) if (k.indexOf('track') === 0 && k !== 'track' && el.dataset[k]) p[k.slice(5).replace(/^./, function (c) { return c.toLowerCase(); })] = el.dataset[k];
        ev = { name: el.dataset.track, params: p };
      } else if (a) ev = infer(a.getAttribute('href') || '');
      if (ev) {
        var sec = (el || t).closest('section'), hd = sec && sec.querySelector('h1, h2');
        ev.params.section = ((hd && hd.textContent) || '').replace(/\s+/g, ' ').trim().slice(0, 60); ev.params.page = location.pathname;
        send(ev);
      }
      if (a) rewrite(a);
    }, true);
    var aux = function (e) { var a = link(e.target); if (a) rewrite(a); };
    d.addEventListener('auxclick', aux, true); d.addEventListener('contextmenu', aux, true);
    if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(capture, { timeout: 3000 }); else setTimeout(capture, 1);
  })();

  /* ---------------- consult form (ConsultForm port, module 19052) - every form[data-consult] ---------------- */
  // POST /api/consult same-origin with the exact source contract (src/api/home-static.md). Offline fallback: when the endpoint
  // is missing or unreachable (static hosting: 404/405/5xx gateway or network error), the "failed" alert lists the chat channels.
  var URL_RE = /(https?:\/\/|www\.|<|>)/i, EMAIL_RE = /^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[A-Za-z]{2,}$/, FIELDS = ['name', 'email', 'phone', 'telegram', 'exchange'];
  function validateConsult(v) {
    var errs = {}, digits = v.phone.replace(/\D/g, ''), tg = v.telegram.replace(/^(https?:\/\/)?(t\.me|telegram\.me)\//i, '');
    if (!v.name) errs.name = 'required'; else if (v.name.length > 80 || URL_RE.test(v.name)) errs.name = 'name';
    if (!v.email) errs.email = 'required'; else if (v.email.length > 191 || !EMAIL_RE.test(v.email)) errs.email = 'email';
    if (!v.phone) errs.phone = 'required'; else if (!/^\+?[0-9 ().-]+$/.test(v.phone) || digits.length < 6 || digits.length > 15 || v.phone.length > 32) errs.phone = 'phone';
    if (tg && (tg.length > 64 || URL_RE.test(tg))) errs.telegram = 'telegram';
    return errs;
  }
  BC.validateConsult = validateConsult;
  function initConsultForm(form) {
    if (form.__bcf) return; form.__bcf = true;
    var t0 = performance.now(), busy = false, cfg = {};
    try { cfg = JSON.parse(form.getAttribute('data-consult') || '{}'); } catch (e) { cfg = {}; }
    var E = cfg.errors || {}, endpoint = form.getAttribute('action') || '/api/consult';
    var field = function (k) { return form.elements[k]; };
    var setErr = function (k, code) {
      var inp = field(k); if (!inp) return;
      var item = inp.closest('.bcf-item'), id = inp.id + '-msg', e = d.getElementById(id);
      if (item) item.classList.toggle('bcf-error', !!code);
      if (code) {
        inp.setAttribute('aria-invalid', 'true'); inp.setAttribute('aria-describedby', id);
        if (!e && item) { e = d.createElement('p'); e.id = id; e.className = 'bcf-msg'; item.appendChild(e); }
        if (e) e.textContent = E[code] || '';
      } else { inp.removeAttribute('aria-invalid'); inp.removeAttribute('aria-describedby'); if (e) e.remove(); }
    };
    FIELDS.forEach(function (k) { var inp = field(k); if (inp) inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', function () { setErr(k, null); }); });
    [].forEach.call(form.querySelectorAll('.bcf-field'), function (f) { f.addEventListener('mousedown', function (e) { if (e.target === f) { e.preventDefault(); var c = f.querySelector('input, select'); if (c) c.focus(); } }); });
    var submit = form.querySelector('[type=submit]'), alertEl = form.querySelector('[data-alert]');
    if (!alertEl && submit) { alertEl = d.createElement('div'); alertEl.setAttribute('role', 'alert'); alertEl.className = 'bcf-alert'; alertEl.hidden = true; alertEl.setAttribute('data-alert', ''); submit.parentNode.insertBefore(alertEl, submit); }
    var label = function (txt) { if (!submit || !txt) return; var n = [].find.call(submit.childNodes, function (x) { return x.nodeType === 3 && x.textContent.trim(); }); if (n) n.textContent = txt; };
    var showAlert = function (msg, offline) {
      if (!alertEl) return;
      alertEl.textContent = msg || '';
      if (offline && cfg.channels && cfg.channels.length) {
        var p = d.createElement('span'); p.className = 'bcf-alert-chans'; p.setAttribute('data-offline', '');
        p.appendChild(d.createTextNode(' ' + (cfg.chatTitle || '') + ' '));
        cfg.channels.forEach(function (ch, i) {
          if (i) p.appendChild(d.createTextNode(' · '));
          var a = d.createElement('a'); a.href = ch.href; a.textContent = ch.label || ch.name;
          a.setAttribute('data-track', 'cta_click'); a.setAttribute('data-track-id', 'consult_fallback_' + String(ch.name).toLowerCase());
          if (ch.newTab) { a.target = '_blank'; a.rel = 'noopener'; }
          a.style.textDecoration = 'underline'; a.style.fontWeight = '600'; p.appendChild(a);
        });
        alertEl.appendChild(p);
      }
      alertEl.hidden = false;
    };
    form.addEventListener('submit', function (ev) {
      ev.preventDefault(); if (busy) return;
      if (alertEl) { alertEl.hidden = true; alertEl.textContent = ''; }
      var v = function (k) { var f = field(k); return f ? String(f.value || '').trim() : ''; };
      var vals = { name: v('name'), email: v('email'), phone: v('phone'), telegram: v('telegram') };
      var errs = validateConsult(vals);
      ['name', 'email', 'phone', 'telegram'].forEach(function (k) { setErr(k, errs[k] || null); });
      var firstBad = FIELDS.filter(function (k) { return errs[k]; })[0];
      if (firstBad) { field(firstBad).focus(); return; }
      busy = true; form.setAttribute('aria-busy', 'true'); if (submit) submit.disabled = true; label(cfg.sending);
      var body = { name: vals.name, email: vals.email, phone: vals.phone, telegram: vals.telegram, exchange: v('exchange'), website: v('website'), locale: cfg.locale, source: cfg.source || 'page', page: location.pathname, fillMs: Math.round(performance.now() - t0) };
      fetch(endpoint, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) {
          if (r.status === 201 || r.status === 200) return { kind: 'ok' };
          if (r.status === 429) return { kind: 'tooMany' };
          if (r.status === 422) return r.json().catch(function () { return null; }).then(function (j) {
            var f = {}, tooFast = false;
            if (j && j.errors && typeof j.errors === 'object') Object.keys(j.errors).forEach(function (k) { if (k === 'fillMs') tooFast = true; if (FIELDS.indexOf(k) >= 0) f[k] = k; });
            return tooFast || Object.keys(f).length ? { kind: 'invalid', fields: f, tooFast: tooFast } : { kind: 'failed' };
          });
          // no backend behind the static build (404/405/501/502-504) -> offline fallback to the chat channels
          return { kind: 'failed', offline: r.status === 404 || r.status === 405 || r.status === 501 || (r.status >= 502 && r.status <= 504) };
        }, function () { return { kind: 'failed', offline: true }; })
        .then(function (res) {
          if (res.kind === 'ok') { location.assign(cfg.thanks || '/'); return; }
          busy = false; form.setAttribute('aria-busy', 'false'); if (submit) submit.disabled = false; label(cfg.submit);
          if (res.kind === 'invalid') {
            FIELDS.forEach(function (k) { if (res.fields[k]) setErr(k, k); });
            var fb = FIELDS.filter(function (k) { return res.fields[k]; })[0]; if (fb && field(fb)) field(fb).focus();
            if (res.tooFast) showAlert(E.tooFast);
          } else if (res.kind === 'tooMany') showAlert(E.tooMany);
          else showAlert(E.failed, res.offline);
        });
    });
  }
  BC.initConsultForm = initConsultForm;
  [].forEach.call(d.querySelectorAll('form[data-consult]'), initConsultForm);

  /* ---------------- consult modal (ConsultModal port, module 38332) ---------------- */
  (function () {
    var SIGNUP_PATH_RE = /^\/(?:(?:vi|en|ko)\/(?:dang-ky-hoan-phi|rebate-signup)|[a-z]{2}\/rebate-signup)\/?$/;
    BC.SIGNUP_PATH_RE = SIGNUP_PATH_RE;
    var tpl = d.getElementById('bc-consult-tpl'); if (!tpl) return;
    var root = null, panel = null, opener = null, open = false, cssP = null, prevOv = '', prevPad = '';
    function signupLink(t) {
      var a = t instanceof Element ? t.closest('a[href]') : null; if (!a) return null;
      try { var u = new URL(a.href, location.href); return u.origin === location.origin && SIGNUP_PATH_RE.test(u.pathname) ? a : null; } catch (e) { return null; }
    }
    // the source lazy-loads the form chunk on pointerover/focusin of a signup link; here the modal stylesheet
    function prefetch() {
      if (cssP) return cssP;
      cssP = new Promise(function (res) {
        var l = d.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/css/consult.css'; l.setAttribute('data-consult-css', '');
        l.onload = l.onerror = function () { res(); }; d.head.appendChild(l);
      });
      return cssP;
    }
    function mount() {
      if (root) return;
      root = tpl.content.firstElementChild.cloneNode(true); d.body.appendChild(root);
      panel = root.querySelector('[role=dialog]');
      [].forEach.call(root.querySelectorAll('[data-consult-close]'), function (b) { b.addEventListener('click', close); });
      var f = root.querySelector('form[data-consult]'); if (f) initConsultForm(f);
    }
    function key(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      var q = [].slice.call(panel.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea, iframe, [tabindex]:not([tabindex="-1"])')).filter(function (x) { return x.offsetParent !== null; });
      if (!q.length) return;
      var a = q[0], z = q[q.length - 1], cur = d.activeElement;
      if (!panel.contains(cur)) { e.preventDefault(); a.focus(); }
      else if (e.shiftKey && (cur === a || cur === panel)) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && cur === z) { e.preventDefault(); a.focus(); }
    }
    function show(from) {
      mount(); opener = from || null;
      if (open) return; open = true;
      // reveal once the lazy stylesheet is in (it is usually prefetched on hover/focus); never wait more than 1.2 s
      var shown = false, reveal = function () { if (shown || !open) return; shown = true; root.hidden = false; try { panel.focus({ preventScroll: true }); } catch (e) { panel.focus(); } };
      prefetch().then(reveal); setTimeout(reveal, 1200);
      var sw = w.innerWidth - de.clientWidth; prevOv = de.style.overflow; prevPad = de.style.paddingRight;
      de.style.overflow = 'hidden'; if (sw > 0) de.style.paddingRight = sw + 'px';
      d.addEventListener('keydown', key);
    }
    function close() {
      if (!open) return; open = false; root.hidden = true;
      d.removeEventListener('keydown', key); de.style.overflow = prevOv; de.style.paddingRight = prevPad;
      if (opener && d.contains(opener)) { try { opener.focus({ preventScroll: true }); } catch (e) { opener.focus(); } }
    }
    BC.openConsult = show; BC.closeConsult = close;
    d.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = signupLink(e.target);
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || SIGNUP_PATH_RE.test(location.pathname) || a.closest('.bc-consult')) return;
      e.preventDefault(); show(a);
    }, true);
    var pre = function (e) { if (signupLink(e.target)) prefetch(); };
    d.addEventListener('pointerover', pre, { passive: true }); d.addEventListener('focusin', pre);
  })();
})();


/* Anchor landing with content-visibility sections (perf 2026-12-14): the sections below the fold are laid out only when they
 * get near the viewport and have an estimated height until then (components.css `.v3-sec`), so a jump to #anchor can land
 * off target while the sections between settle. Re-aim a few times; any wheel / touch / key press cancels it. */
(function () {
  var timer = 0, stop = 0;
  function cancel() { stop = 1; clearTimeout(timer); }
  function aim() {
    var id = ''; try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { return; }
    var el = id && document.getElementById(id);
    if (!el) return;
    stop = 0; clearTimeout(timer);
    var n = 0;
    (function step() {
      if (stop) return;
      var want = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
      if (Math.abs(el.getBoundingClientRect().top - want) > 4) el.scrollIntoView({ block: 'start', behavior: 'instant' });
      if (++n < 8) timer = setTimeout(step, 150);
    })();
  }
  ['wheel', 'touchstart', 'keydown'].forEach(function (t) { addEventListener(t, cancel, { passive: true }); });
  addEventListener('hashchange', aim);
  if (location.hash) { if (document.readyState === 'complete') setTimeout(aim, 60); else addEventListener('load', function () { setTimeout(aim, 60); }); }
})();
