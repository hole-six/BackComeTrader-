/*! BackComTrader chart hub — "Khác → Cài đặt" as a module. OWNER: hub module more-wiki-settings.
 * Behaviour: docs/research/rea/turtle-hub/training-quant-more/LEDGER.md KHC-7 / KHC-8, screens.md §4, test vectors H-4, H-5.
 *  - GIAO DIỆN: light-theme switch (html[data-theme], localStorage "bc-theme", role=switch + aria-checked; H-4);
 *    floating-MTF-button switch with INVERTED storage ("bc_hub_settings_fab_hidden" = "1" means hidden; hiding also
 *    closes the MTF sheet; H-5 — our equivalent of the reference's corner AI-button switch, since we ship no assistant).
 *  - KHÁC: Sync thiết bị (device-to-device settings code that works today without a server; server sync groups are a
 *    stub: server/integrations/hub-sync.mjs), Hướng dẫn dùng (the shell's guide), Báo lỗi / Góp ý (form → POST
 *    /api/hub/report, stub server/integrations/hub-report.mjs; falls back to copying the text and opening our Telegram).
 *  - Full-screen overlays sharing one stack: ✕ = history.back, Back closes only the top layer.
 * The hub shell can delegate its "Cài đặt" action here: BCHub.register({id:'settings', action:true, open(ctx)}).
 * Pure helpers exported as window.BCHubSettings (module.exports in Node) for devtools/parity-hub-more.cjs.
 */
/* hub sprite ids: the shell renders <symbol id="hubi-*"> (older builds: "hub-*") */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.BCHubSettings = api; api.boot(); }
})(this, function () {
  'use strict';
  function SPR(id) { try { return '#' + (document.getElementById('hubi-' + id) ? 'hubi-' : 'hub-') + id; } catch (e) { return '#hubi-' + id; } }
  var KEY_FAB = 'bc_hub_settings_fab_hidden';
  var KEY_CONTACT = 'bc_hub_settings_report_contact';
  var TELEGRAM = 'https://t.me/backcomtrader16666';
  /** Keys carried by the settings code (Sync thiết bị) with their labels (KHC-8 device-sync labels, our keys). */
  var SYNC_KEYS = [
    ['bc-theme', 'Giao diện sáng/tối', 'Light/dark theme', 'raw'],
    ['bc_hub_settings_fab_hidden', 'Nút MTF nổi — ẩn/hiện', 'Floating MTF button — shown/hidden', 'raw'],
    ['bc_hub_notif_v1', 'Thông báo', 'Alerts', 'json'],
    ['bc_hub_tab', 'Tab mở gần nhất', 'Last open tab', 'raw'],
    ['bc_chart_v1', 'Bố cục, chỉ báo và danh sách theo dõi của biểu đồ', 'Chart layout, indicators and watchlists', 'json'],
    ['bc_chart_alerts_v1', 'Cảnh báo giá trên biểu đồ', 'Chart price alerts', 'json'],
    ['bc_hub_wiki_reader', 'Wiki — chế độ đọc', 'Wiki — reader mode', 'json'],
    ['bc_hub_wiki_tree', 'Wiki — thư mục đang mở', 'Wiki — open folders', 'json']
  ];
  var CODE_PREFIX = 'BCT1.';

  // ------------------------------------------------------------------ pure helpers
  /** H-5: the switch shows VISIBILITY; storage holds the inverse ("1" = hidden). */
  function fabHiddenFromStore(v) { return v === '1'; }
  function fabStoreValue(visible) { return visible ? '0' : '1'; }
  function b64e(s) { return typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(s))) : Buffer.from(s, 'utf8').toString('base64'); }
  function b64d(s) { return typeof atob === 'function' ? decodeURIComponent(escape(atob(s))) : Buffer.from(s, 'base64').toString('utf8'); }
  /** Settings code: "BCT1." + base64(JSON {v:1, t:ms, k:{key:value}}) of the SYNC_KEYS that have a value. */
  function encodeSettings(get, now) {
    var k = {};
    SYNC_KEYS.forEach(function (x) { var v = get(x[0]); if (v != null && v !== '') k[x[0]] = v; });
    return CODE_PREFIX + b64e(JSON.stringify({ v: 1, t: now || Date.now(), k: k }));
  }
  /** Returns {ok, keys:{key:value}} for a valid code; unknown keys and malformed JSON values are rejected. */
  function decodeSettings(code) {
    code = String(code || '').trim().replace(/\s+/g, '');
    if (code.indexOf(CODE_PREFIX) !== 0) return { ok: false, error: 'prefix' };
    var o;
    try { o = JSON.parse(b64d(code.slice(CODE_PREFIX.length))); } catch (e) { return { ok: false, error: 'decode' }; }
    if (!o || o.v !== 1 || !o.k || typeof o.k !== 'object') return { ok: false, error: 'shape' };
    var out = {}, allowed = {};
    SYNC_KEYS.forEach(function (x) { allowed[x[0]] = x[3]; });
    for (var key in o.k) {
      if (!Object.prototype.hasOwnProperty.call(allowed, key)) continue;
      var v = o.k[key];
      if (typeof v !== 'string' || v.length > 400000) continue;
      if (allowed[key] === 'json') { try { JSON.parse(v); } catch (e) { continue; } }
      if (key === 'bc-theme' && v !== 'light' && v !== 'dark') continue;
      if (key === KEY_FAB && v !== '0' && v !== '1') continue;
      out[key] = v;
    }
    return { ok: true, keys: out, t: +o.t || 0 };
  }
  /** Validates the report form the same way the server stub does. */
  function reportBody(kind, message, contact, context) {
    var m = String(message || '').trim();
    if (m.length < 10) return { ok: false, error: 'short' };
    return { ok: true, value: { kind: kind === 'idea' ? 'idea' : 'bug', message: m.slice(0, 4000), contact: String(contact || '').trim().slice(0, 120), context: context || {} } };
  }

  // ------------------------------------------------------------------ overlay stack (shared with hub-notify.js)
  function ovApi() {
    if (typeof window === 'undefined') return null;
    if (window.BCHubOv) return window.BCHubOv;
    var d = document, stack = [];
    window.addEventListener('popstate', function (e) {
      var depth = (e.state && e.state.bcMoreOv) || 0;
      while (stack.length > depth) stack.pop().hide();
    });
    function trap(el, e) {
      var f = Array.prototype.slice.call(el.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && d.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && d.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
    function shell(id, titleHtml, bodyHtml, footHtml, closeLabel) {
      var el = d.createElement('div');
      el.className = 'hub-ov'; el.id = id; el.hidden = true;
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', id + '-t');
      el.innerHTML = '<div class="hub-ov-top"><h2 id="' + id + '-t">' + titleHtml + '</h2><span class="hub-ov-x-slot"></span><button type="button" class="hub-ov-x" data-ov-close aria-label="' + closeLabel + '"><svg class="hub-ic" aria-hidden="true"><use href="' + SPR('x') + '"/></svg></button></div>' +
        '<div class="hub-ov-body">' + bodyHtml + '</div>' + (footHtml ? '<div class="hub-ov-foot">' + footHtml + '</div>' : '');
      el.addEventListener('click', function (e) { if (e.target.closest('[data-ov-close]')) history.back(); });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); history.back(); }
        else if (e.key === 'Tab') trap(el, e);
        e.stopPropagation(); // keep the chart's document-level shortcuts quiet while typing here
      });
      return el;
    }
    function open(el, onClose) {
      if (!el.parentNode) d.body.appendChild(el);
      var prev = d.activeElement;
      el.hidden = false;
      stack.push({ el: el, hide: function () { el.hidden = true; if (onClose) onClose(); if (prev && prev.focus) { try { prev.focus({ preventScroll: true }); } catch (x) { /* noop */ } } } });
      try { history.pushState(Object.assign({}, history.state || {}, { bcMoreOv: stack.length }), '', location.href); } catch (x) { /* noop */ }
      var f = el.querySelector('[data-autofocus]') || el.querySelector('.hub-ov-body button, .hub-ov-body input, .hub-ov-x'); if (f) f.focus();
    }
    window.BCHubOv = { open: open, shell: shell, close: function () { history.back(); }, depth: function () { return stack.length; }, top: function () { return stack.length ? stack[stack.length - 1].el : null; } };
    return window.BCHubOv;
  }

  // ------------------------------------------------------------------ browser module
  function miniCtx() {
    var de = document.documentElement, lang = (de.lang || 'vi').slice(0, 2) === 'en' ? 'en' : 'vi';
    return { lang: lang, t: function (vi, en) { return lang === 'en' ? en : vi; }, theme: function () { return de.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; } };
  }
  var raw = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* noop */ } }
  };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var icon = function (id) { return '<svg class="hub-ic" aria-hidden="true"><use href="' + SPR(id) + '"/></svg>'; };
  function theme() { return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
  function setTheme(t) {
    if (window.BC && typeof window.BC.setTheme === 'function') window.BC.setTheme(t);
    else { document.documentElement.setAttribute('data-theme', t); raw.set('bc-theme', t); }
  }
  var CSS = '/assets/css/pages/hub-more.css';
  function ensureCss() {
    if (document.querySelector('link[data-hub-more]') || document.querySelector('link[href^="' + CSS + '"]')) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = CSS; l.setAttribute('data-hub-more', ''); document.head.appendChild(l);
  }
  /** Apply saved preferences (call at boot; idempotent). */
  function applySaved() {
    var hidden = fabHiddenFromStore(raw.get(KEY_FAB));
    document.documentElement.classList.toggle('bc-hide-mtf-fab', hidden);
    if (hidden) { var app = document.querySelector('.ch-app'); if (app) app.classList.remove('mtf-sheet'); }
  }
  function setFabVisible(visible) {
    raw.set(KEY_FAB, fabStoreValue(visible));
    applySaved();
  }

  var els = {};
  function bodyHtml(T) {
    return '<div class="hub-wrap hs">' +
      '<h3 class="hub-sec">' + esc(T('Giao diện', 'Appearance')) + '</h3>' +
      '<div class="hub-row"><div><b>' + esc(T('Giao diện sáng', 'Light theme')) + '</b><small>' + esc(T('Đổi giữa nền sáng và tối', 'Switch between light and dark')) + '</small></div>' +
        '<span class="hub-row-ic" data-hs="theme-ic" aria-hidden="true"></span><button type="button" class="hub-sw" data-hs="theme" role="switch" aria-checked="false" aria-label="' + esc(T('Giao diện sáng', 'Light theme')) + '"><i></i></button></div>' +
      '<div class="hub-row"><div><b>' + esc(T('Nút MTF nổi', 'Floating MTF button')) + '</b><small>' + esc(T('Hiện nút MTF ở góc biểu đồ trên điện thoại', 'Show the MTF button in the chart corner on phones')) + '</small></div>' +
        '<button type="button" class="hub-sw" data-hs="fab" role="switch" aria-checked="true" aria-label="' + esc(T('Nút MTF nổi', 'Floating MTF button')) + '"><i></i></button></div>' +
      '<h3 class="hub-sec">' + esc(T('Khác', 'More')) + '</h3>' +
      '<button type="button" class="hub-row hub-row-link" data-hs="sync"><div><b>' + esc(T('Sync thiết bị', 'Sync devices')) + '</b><small>' + esc(T('Đồng bộ cài đặt giữa các máy', 'Carry your settings to another device')) + '</small></div>' + icon('chev') + '</button>' +
      '<button type="button" class="hub-row hub-row-link" data-hs="guide"><div><b>' + esc(T('Hướng dẫn dùng', 'How to use')) + '</b><small>' + esc(T('Giới thiệu các công cụ & mẹo', 'The tools and tips')) + '</small></div>' + icon('chev') + '</button>' +
      '<button type="button" class="hub-row hub-row-link" data-hs="report"><div><b>' + esc(T('Báo lỗi / Góp ý', 'Report a bug / feedback')) + '</b><small>' + esc(T('Gửi phản hồi tới đội ngũ BackComTrader', 'Send feedback to the BackComTrader team')) + '</small></div>' + icon('chev') + '</button>' +
      '</div>';
  }
  function sync(root) {
    var on = theme() === 'light';
    root.querySelectorAll('[data-hs="theme"]').forEach(function (b) { b.setAttribute('aria-checked', on ? 'true' : 'false'); });
    root.querySelectorAll('[data-hs="theme-ic"]').forEach(function (s) { s.innerHTML = icon(on ? 'sun' : 'moon'); });
    var vis = !fabHiddenFromStore(raw.get(KEY_FAB));
    root.querySelectorAll('[data-hs="fab"]').forEach(function (b) { b.setAttribute('aria-checked', vis ? 'true' : 'false'); });
  }
  function wire(root, ctx) {
    var T = ctx.t;
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-hs]'); if (!b) return;
      var k = b.dataset.hs;
      if (k === 'theme') { setTheme(theme() === 'light' ? 'dark' : 'light'); sync(root); }
      else if (k === 'fab') { setFabVisible(b.getAttribute('aria-checked') !== 'true'); sync(root); }
      else if (k === 'sync') openSync(ctx);
      else if (k === 'guide') { if (window.BCHub && typeof window.BCHub.openGuide === 'function') window.BCHub.openGuide(); else openGuide(ctx); }
      else if (k === 'report') openReport(ctx);
    });
    new MutationObserver(function () { sync(root); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    window.addEventListener('storage', function (e) { if (e.key === KEY_FAB || e.key === 'bc-theme') { applySaved(); sync(root); } });
    sync(root);
  }

  function open(ctx) {
    ctx = ctx && ctx.t ? ctx : miniCtx();
    ensureCss();
    var ov = ovApi();
    if (!els.settings) {
      els.settings = ov.shell('hub-settings-m', esc(ctx.t('Cài đặt', 'Settings')), bodyHtml(ctx.t), '', esc(ctx.t('Đóng', 'Close')));
      wire(els.settings, ctx);
    }
    sync(els.settings);
    ov.open(els.settings);
    return els.settings;
  }

  function openSync(ctx) {
    var T = ctx.t, ov = ovApi();
    if (!els.sync) {
      els.sync = ov.shell('hub-sync-m', esc(T('Sync thiết bị', 'Sync devices')),
        '<div class="hub-wrap hs">' +
        '<p class="hs-note">' + esc(T('Sao chép mã cài đặt trên máy này rồi dán vào máy kia (Khác → Cài đặt → Sync thiết bị). Mã chỉ nằm trong trình duyệt của bạn, không gửi lên máy chủ.', 'Copy the settings code on this device and paste it on the other one (More → Settings → Sync devices). The code stays in your browser; nothing is sent to a server.')) + '</p>' +
        '<h3 class="hub-sec">' + esc(T('Mã sẽ mang theo', 'What the code carries')) + '</h3><ul class="hs-keys">' +
        SYNC_KEYS.map(function (x) { return '<li><span>' + esc(T(x[1], x[2])) + '</span><code data-hs-has="' + x[0] + '"></code></li>'; }).join('') + '</ul>' +
        '<h3 class="hub-sec">' + esc(T('Máy này → máy khác', 'This device → another')) + '</h3>' +
        '<button type="button" class="hub-btn is-pri is-block" data-hs-copy>' + esc(T('Sao chép mã cài đặt', 'Copy settings code')) + '</button>' +
        '<h3 class="hub-sec">' + esc(T('Máy khác → máy này', 'Another device → this one')) + '</h3>' +
        '<div class="hs-form"><label><span>' + esc(T('Dán mã cài đặt', 'Paste a settings code')) + '</span><textarea class="hub-in" rows="3" data-hs-code spellcheck="false" autocomplete="off" placeholder="BCT1.…"></textarea></label>' +
        '<button type="button" class="hub-btn is-block" data-hs-apply>' + esc(T('Áp dụng trên máy này', 'Apply on this device')) + '</button>' +
        '<p class="hs-stat" role="status" data-hs-stat></p></div>' +
        '<p class="hs-note">' + esc(T('Nhóm đồng bộ tự động qua tài khoản cần máy chủ và sẽ có sau.', 'Automatic sync groups need the server and will come later.')) + ' <span class="hs-badge">' + esc(T('Sắp có', 'Coming')) + '</span></p>' +
        '</div>', '', esc(T('Đóng', 'Close')));
      var root = els.sync, stat = root.querySelector('[data-hs-stat]');
      var say = function (msg, ok) { stat.textContent = msg; stat.className = 'hs-stat ' + (ok ? 'is-ok' : 'is-err'); };
      root.querySelector('[data-hs-copy]').addEventListener('click', function () {
        var code = encodeSettings(raw.get);
        var done = function () { say(T('Đã sao chép mã. Dán nó trên máy kia.', 'Code copied. Paste it on the other device.'), true); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, function () { root.querySelector('[data-hs-code]').value = code; say(T('Không sao chép tự động được; mã đã nằm trong ô bên dưới.', 'Could not copy automatically; the code is in the box below.'), false); });
        else { root.querySelector('[data-hs-code]').value = code; say(T('Mã đã nằm trong ô bên dưới, hãy sao chép thủ công.', 'The code is in the box below; copy it by hand.'), true); }
      });
      root.querySelector('[data-hs-apply]').addEventListener('click', function () {
        var r = decodeSettings(root.querySelector('[data-hs-code]').value);
        if (!r.ok) { say(T('Mã không hợp lệ. Hãy sao chép lại toàn bộ mã bắt đầu bằng BCT1.', 'Invalid code. Copy the whole code starting with BCT1.'), false); return; }
        var n = 0; Object.keys(r.keys).forEach(function (k) { if (raw.set(k, r.keys[k])) n++; });
        if (r.keys['bc-theme']) setTheme(r.keys['bc-theme']);
        applySaved(); fill();
        say(T('Đã áp dụng ' + n + ' mục. Tải lại trang để biểu đồ dùng bố cục mới.', 'Applied ' + n + ' items. Reload the page so the chart picks up the new layout.'), true);
      });
      var fill = function () { root.querySelectorAll('[data-hs-has]').forEach(function (c) { var v = raw.get(c.dataset.hsHas); c.textContent = v ? (v.length > 24 ? Math.round(v.length / 102.4) / 10 + ' KB' : v) : '—'; }); };
      root._fill = fill;
    }
    els.sync._fill();
    els.sync.querySelector('[data-hs-stat]').textContent = '';
    ov.open(els.sync);
  }

  function openReport(ctx) {
    var T = ctx.t, ov = ovApi();
    if (!els.report) {
      els.report = ov.shell('hub-report-m', esc(T('Báo lỗi / Góp ý', 'Report a bug / feedback')),
        '<div class="hub-wrap hs"><form class="hs-form" data-hs-form novalidate>' +
        '<div class="hub-pills" role="radiogroup" aria-label="' + esc(T('Loại', 'Type')) + '"><button type="button" class="is-on" role="radio" aria-checked="true" data-kind="bug">' + esc(T('Báo lỗi', 'Bug')) + '</button><button type="button" role="radio" aria-checked="false" data-kind="idea">' + esc(T('Góp ý', 'Idea')) + '</button></div>' +
        '<label><span>' + esc(T('Nội dung', 'Message')) + '</span><textarea class="hub-in" name="message" maxlength="4000" required placeholder="' + esc(T('Bạn gặp gì, ở tab nào, các bước để lặp lại…', 'What happened, on which tab, steps to reproduce…')) + '"></textarea></label>' +
        '<label><span>' + esc(T('Liên hệ (tuỳ chọn): email hoặc Telegram', 'Contact (optional): email or Telegram')) + '</span><input class="hub-in" name="contact" maxlength="120" autocomplete="email"></label>' +
        '<p class="hs-note">' + esc(T('Kèm theo tự động: trang, tab đang mở, kích thước màn hình và trình duyệt. Không gửi dữ liệu tài khoản.', 'Attached automatically: page, open tab, screen size and browser. No account data is sent.')) + '</p>' +
        '<button type="submit" class="hub-btn is-pri is-block" data-hs-send>' + esc(T('Gửi', 'Send')) + '</button>' +
        '<p class="hs-stat" role="status" data-hs-rstat></p></form></div>', '', esc(T('Đóng', 'Close')));
      var root = els.report, form = root.querySelector('[data-hs-form]'), stat = root.querySelector('[data-hs-rstat]'), btn = root.querySelector('[data-hs-send]');
      form.contact.value = raw.get(KEY_CONTACT) || '';
      root.querySelector('.hub-pills').addEventListener('click', function (e) {
        var b = e.target.closest('[data-kind]'); if (!b) return;
        root.querySelectorAll('[data-kind]').forEach(function (x) { var on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', on); });
      });
      var say = function (msg, ok) { stat.textContent = msg; stat.className = 'hs-stat ' + (ok ? 'is-ok' : 'is-err'); };
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var kind = root.querySelector('[data-kind].is-on').dataset.kind;
        var context = { url: location.pathname + location.search, tab: (window.BCHub && window.BCHub.active) || 'chart', lang: ctx.lang, vw: innerWidth, vh: innerHeight, theme: theme(), ua: navigator.userAgent.slice(0, 200) };
        var r = reportBody(kind, form.message.value, form.contact.value, context);
        if (!r.ok) { say(T('Hãy viết ít nhất 10 ký tự.', 'Please write at least 10 characters.'), false); form.message.focus(); return; }
        raw.set(KEY_CONTACT, r.value.contact);
        btn.disabled = true; btn.textContent = T('Đang gửi…', 'Sending…');
        var finish = function () { btn.disabled = false; btn.textContent = T('Gửi', 'Send'); };
        fetch('/api/hub/report', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(r.value) })
          .then(function (res) {
            finish();
            if (res.ok) { form.message.value = ''; say(T('Đã gửi. Cảm ơn bạn!', 'Sent. Thank you!'), true); return; }
            throw new Error('HTTP ' + res.status);
          })
          .catch(function () {
            finish();
            var text = '[' + (kind === 'idea' ? T('Góp ý', 'Idea') : T('Lỗi', 'Bug')) + '] ' + r.value.message + '\n— ' + context.url + ' · ' + context.vw + '×' + context.vh + (r.value.contact ? ' · ' + r.value.contact : '');
            var go = function (copied) {
              say(copied ? T('Máy chủ góp ý chưa bật. Nội dung đã được sao chép, hãy dán vào Telegram vừa mở.', 'The feedback server is not on yet. Your message was copied; paste it into the Telegram chat that just opened.')
                : T('Máy chủ góp ý chưa bật. Hãy gửi nội dung qua Telegram vừa mở.', 'The feedback server is not on yet. Please send your message in the Telegram chat that just opened.'), false);
              try { window.open(TELEGRAM, '_blank', 'noopener'); } catch (x) { /* popup blocked */ }
            };
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { go(true); }, function () { go(false); }); else go(false);
          });
      });
    }
    els.report.querySelector('[data-hs-rstat]').textContent = '';
    ovApi().open(els.report);
  }

  function openGuide(ctx) {
    var T = ctx.t, ov = ovApi();
    if (!els.guide) {
      els.guide = ov.shell('hub-guide-m', esc(T('Hướng dẫn dùng', 'How to use')), '<div class="hub-wrap"><p>' + esc(T('Thanh tab dưới cùng chuyển giữa các công cụ; Khác chứa Wiki, Blog, thông báo và cài đặt.', 'The bottom tab bar switches tools; More holds the Wiki, Blog, alerts and settings.')) + '</p></div>', '', esc(T('Đóng', 'Close')));
    }
    ov.open(els.guide);
  }

  var def = {
    id: 'settings',
    action: true,
    css: CSS,
    open: open,
    // When opened as a tab (?tab=settings in a future shell), render the same rows inline.
    mount: function (el, ctx) { el.innerHTML = '<div class="hub-ov-body">' + bodyHtml(ctx.t) + '</div>'; wire(el, ctx); }
  };
  function boot() {
    try { applySaved(); if (fabHiddenFromStore(raw.get(KEY_FAB))) ensureCss(); } catch (e) { /* storage blocked */ }
    if (window.BCHub && typeof window.BCHub.register === 'function') window.BCHub.register(def);
    else (window.BCHubQueue = window.BCHubQueue || []).push(def);
  }
  return { KEY_FAB: KEY_FAB, KEY_CONTACT: KEY_CONTACT, SYNC_KEYS: SYNC_KEYS, fabHiddenFromStore: fabHiddenFromStore, fabStoreValue: fabStoreValue,
    encodeSettings: encodeSettings, decodeSettings: decodeSettings, reportBody: reportBody, open: open, applySaved: applySaved, def: def, boot: boot, ovApi: ovApi };
});
