/*! BackComTrader chart hub — "Khác → Bật thông báo" as a module. OWNER: hub module more-wiki-settings.
 * Behaviour: docs/research/rea/turtle-hub/training-quant-more/LEDGER.md KHC-3…KHC-6, DATA-4; screens.md §5; vectors H-1…H-3.
 *  - State machine: unsupported (no service worker / PushManager / Notification) → no menu row; denied → "blocked" row whose
 *    click explains how to unblock for OUR host; on (a push subscription exists) / off.
 *  - Modal tabs: Tín hiệu · Giá · Chỉ báo · Thanh lý · Cá mập · Sự kiện · Lịch sử (green-dot = tab has selections).
 *  - Choices persist in localStorage "bc_hub_notif_v1" (same key and shape as the shell's built-in modal: th_notif_v1 shape),
 *    legacy reads (coins → signal, liq/whale arrays → {coin: 250000}), invalid rules dropped on load.
 *  - Save: nothing selected → unsubscribe; else permission → VAPID key → service worker (/sw-hub.js) → PushSubscription →
 *    POST /api/hub/push/subscribe (contract src/api/hub.md §1, stub server/integrations/hub-push.mjs). Any failure keeps
 *    the choices on this device and says why. First enable pings POST /api/hub/push/test.
 *  - History tab: per-device list written by the service worker (IndexedDB "bc-hub-push"/"hist"), never synced.
 * The hub shell can delegate its "Bật thông báo" action here: BCHub.register({id:'notify', action:true, open(ctx), state()}).
 * Pure helpers exported as window.BCHubNotify (module.exports in Node) for devtools/parity-hub-more.cjs.
 */
/* hub sprite ids: the shell renders <symbol id="hubi-*"> (older builds: "hub-*") */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.BCHubNotify = api; api.boot(); }
})(this, function () {
  'use strict';
  function SPR(id) { try { return '#' + (document.getElementById('hubi-' + id) ? 'hubi-' : 'hub-') + id; } catch (e) { return '#hubi-' + id; } }
  var LS = 'bc_hub_notif_v1', LS_HIST = 'bc_hub_notif_hist', LS_DEV = 'bc_hub_notif_device';
  var SW_URL = '/sw-hub.js';
  var THR = [100000, 250000, 500000, 1000000, 2000000, 5000000];
  var DEF_THR = 250000;
  var TF = ['5m', '15m', '30m', '1h', '2h', '4h', '12h', '1d', '1w'];
  var KINDS = ['rsi_level', 'rsi_wma', 'price_ema', 'ema_ema', 'macd_signal', 'price_band'];
  var CCY = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD', 'CNY'];

  // ------------------------------------------------------------------ pure helpers
  /** KHC-3 state from capabilities. */
  function stateOf(caps) {
    if (!caps || !caps.sw || !caps.push || !caps.notif) return 'unsupported';
    if (caps.permission === 'denied') return 'denied';
    return caps.hasSub ? 'on' : 'off';
  }
  /** H-3: the "Khác" row per state (null = no row). Labels are ours; the icon id is a hub sprite symbol. */
  function menuItem(state) {
    if (state === 'unsupported') return null;
    if (state === 'denied') return { icon: 'belloff', vi: 'Thông báo bị chặn', en: 'Alerts blocked' };
    if (state === 'on') return { icon: 'bell', vi: 'Thông báo', en: 'Alerts' };
    return { icon: 'bell', vi: 'Bật thông báo', en: 'Turn on alerts' };
  }
  function blockedText(host, lang) {
    return lang !== 'vi' ? 'Notifications are blocked. Allow notifications for ' + host + ' in your browser settings, then try again.'
      : 'Thông báo đang bị chặn. Hãy bật lại quyền Thông báo cho ' + host + ' trong cài đặt trình duyệt rồi thử lại.';
  }
  function unsupportedText(lang) {
    return lang !== 'vi' ? 'This browser does not support push notifications. On iPhone: open the page in Safari → Share → Add to Home Screen, then open the added app.'
      : 'Trình duyệt chưa hỗ trợ thông báo đẩy. Trên iPhone: mở trang bằng Safari → Chia sẻ → Thêm vào MH chính, rồi mở app vừa thêm.';
  }
  /** H-1 legacy list → per-coin map at the default ≥$250K; map values must be one of the presets. */
  function thrMap(v) {
    var m = {};
    if (Array.isArray(v)) v.forEach(function (c) { if (typeof c === 'string' && c) m[c] = DEF_THR; });
    else if (v && typeof v === 'object') Object.keys(v).forEach(function (c) { if (THR.indexOf(+v[c]) >= 0) m[c] = +v[c]; });
    return m;
  }
  function rk() { return Math.random().toString(36).slice(2, 10); }
  /** KHC-5: load the store, accept legacy fields, drop invalid rules. */
  function normalize(s) {
    s = s && typeof s === 'object' ? s : {};
    var o = {
      signal: (Array.isArray(s.signal) ? s.signal : Array.isArray(s.coins) ? s.coins : []).filter(function (x) { return typeof x === 'string' && x; }),
      liq: thrMap(s.liq), whale: thrMap(s.whale), price_alerts: [], indicator_alerts: [],
      mtf: !!s.mtf, repeat: Math.max(0, Math.min(2, Math.round(+s.repeat || 0))),
      more: { calendar: false, radar: false, gex: false, calendarCcy: [] }
    };
    (Array.isArray(s.price_alerts) ? s.price_alerts : []).forEach(function (r) {
      if (r && typeof r.coin === 'string' && +r.level > 0 && (r.dir === 'above' || r.dir === 'below')) o.price_alerts.push({ coin: r.coin, level: +r.level, dir: r.dir, note: String(r.note || '').slice(0, 80), rule_key: String(r.rule_key || rk()) });
    });
    (Array.isArray(s.indicator_alerts) ? s.indicator_alerts : []).forEach(function (r) {
      if (r && typeof r.coin === 'string' && TF.indexOf(r.tf) >= 0 && KINDS.indexOf(r.kind) >= 0 && /^(up|down|both)$/.test(r.dir)) o.indicator_alerts.push({ coin: r.coin, tf: r.tf, kind: r.kind, dir: r.dir, params: r.params && typeof r.params === 'object' ? r.params : {} });
    });
    var m = s.more || {};
    o.more.calendar = !!m.calendar; o.more.radar = !!m.radar; o.more.gex = !!m.gex;
    o.more.calendarCcy = Array.isArray(m.calendarCcy) ? m.calendarCcy.filter(function (c) { return CCY.indexOf(c) >= 0; }) : [];
    return o;
  }
  /** H-2: push prefs — a type key only when that tab has a selection; calendar = [ccy] | null (all); radar/gex = null when on. */
  function prefsPayload(o) {
    var p = { mtf: !!o.mtf, repeat: o.repeat | 0 };
    if (o.signal && o.signal.length) p.signal = o.signal.slice();
    if (o.liq && Object.keys(o.liq).length) p.liq = Object.assign({}, o.liq);
    if (o.whale && Object.keys(o.whale).length) p.whale = Object.assign({}, o.whale);
    var m = o.more || {};
    if (m.calendar) p.calendar = m.calendarCcy && m.calendarCcy.length ? m.calendarCcy.slice() : null;
    if (m.radar) p.radar = null;
    if (m.gex) p.gex = null;
    return p;
  }
  function isEmpty(o) {
    return !o.signal.length && !Object.keys(o.liq).length && !Object.keys(o.whale).length && !o.price_alerts.length && !o.indicator_alerts.length && !o.more.calendar && !o.more.radar && !o.more.gex;
  }
  /** Which tabs show the selection dot. */
  function tabHas(o, t) {
    return t === 'signal' ? o.signal.length > 0 : t === 'price' ? o.price_alerts.length > 0 : t === 'ind' ? o.indicator_alerts.length > 0 :
      t === 'liq' ? Object.keys(o.liq).length > 0 : t === 'whale' ? Object.keys(o.whale).length > 0 : t === 'event' ? !!(o.more.calendar || o.more.radar || o.more.gex) : false;
  }
  function fmtThr(n) { return n >= 1e6 ? '≥$' + (n / 1e6) + 'M' : '≥$' + (n / 1e3) + 'K'; }
  function urlB64ToUint8(b64) {
    var pad = '='.repeat((4 - b64.length % 4) % 4), s = (b64 + pad).replace(/-/g, '+').replace(/_/g, '/');
    var bin = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary'), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  // ------------------------------------------------------------------ browser module
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var raw = {
    get: function (k, f) { try { var v = localStorage.getItem(k); return v == null ? f : JSON.parse(v); } catch (e) { return f; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* noop */ } },
    str: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    strSet: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* noop */ } }
  };
  function miniCtx() {
    var de = document.documentElement, lang = (de.lang || 'vi').slice(0, 2) === 'vi' ? 'vi' : 'en';
    return { lang: lang, t: function (vi, en) { return lang !== 'vi' ? en : vi; }, sym: function () { try { return window.BCChart.layout.sym; } catch (e) { return 'XAUUSD'; } } };
  }
  function caps() { return { sw: 'serviceWorker' in navigator, push: 'PushManager' in window, notif: 'Notification' in window, permission: 'Notification' in window ? Notification.permission : 'default', hasSub: false }; }
  function currentSub() {
    if (!('serviceWorker' in navigator)) return Promise.resolve(null);
    return navigator.serviceWorker.getRegistration('/').then(function (reg) { return reg && reg.pushManager ? reg.pushManager.getSubscription() : null; }).catch(function () { return null; });
  }
  var lastState = 'off';
  function refreshState() {
    var c = caps();
    if (!c.sw || !c.push || !c.notif || c.permission === 'denied') { lastState = stateOf(c); return Promise.resolve(lastState); }
    return currentSub().then(function (s) { c.hasSub = !!s; lastState = stateOf(c); return lastState; });
  }
  function device() { var d = raw.str(LS_DEV); if (!d) { d = 'd' + Date.now().toString(36) + rk(); raw.strSet(LS_DEV, d); } return d; }
  function symGroups(T) {
    var S = (window.BCChartData && window.BCChartData.SYMBOLS) || [];
    var cats = [['crypto', 'Crypto', 'Crypto'], ['commodity', 'Hàng hóa', 'Commodities'], ['forex', 'Forex', 'Forex'], ['index', 'Chỉ số', 'Indices'], ['stock', 'Cổ phiếu Mỹ', 'US stocks']];
    var g = cats.map(function (c) { return { label: T(c[1], c[2]), items: S.filter(function (s) { return s.cat === c[0] && !s.dyn; }).map(function (s) { return [s.id, (s.vi && T(s.vi, s.name)) || s.name]; }) }; }).filter(function (x) { return x.items.length; });
    if (!g.length) g = [{ label: 'Crypto', items: [['BTCUSDT', 'Bitcoin'], ['ETHUSDT', 'Ethereum'], ['SOLUSDT', 'Solana']] }, { label: T('Hàng hóa', 'Commodities'), items: [['XAUUSD', T('Vàng', 'Gold')], ['XAGUSD', T('Bạc', 'Silver')]] }];
    return g;
  }
  function coins() {
    var S = (window.BCChartData && window.BCChartData.SYMBOLS) || [];
    var c = S.filter(function (s) { return s.cat === 'crypto' && !s.dyn && s.id !== 'PAXGUSDT'; }).map(function (s) { return s.short || s.id.replace(/USDT$/, ''); }).slice(0, 12);
    return c.length ? c : ['BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'BNB'];
  }
  function readHistory() {
    var local = raw.get(LS_HIST, []);
    local = Array.isArray(local) ? local : [];
    if (!window.indexedDB) return Promise.resolve(local);
    return new Promise(function (res) {
      var done = function (rows) { res(rows.concat(local).sort(function (a, b) { return (b.t || 0) - (a.t || 0); }).slice(0, 100)); };
      var req;
      try { req = indexedDB.open('bc-hub-push'); } catch (e) { done([]); return; }
      req.onupgradeneeded = function () { /* created by the service worker; nothing to read yet */ };
      req.onerror = function () { done([]); };
      req.onsuccess = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('hist')) { db.close(); done([]); return; }
        try {
          var all = db.transaction('hist', 'readonly').objectStore('hist').getAll();
          all.onsuccess = function () { db.close(); done(all.result || []); };
          all.onerror = function () { db.close(); done([]); };
        } catch (e) { db.close(); done([]); }
      };
    });
  }

  var el = null, N = null, tab = 'signal', C = null, serverOk = null;
  var TABS = [['signal', 'Tín hiệu', 'Signals'], ['price', 'Giá', 'Price'], ['ind', 'Chỉ báo', 'Indicators'], ['liq', 'Thanh lý', 'Liquidations'], ['whale', 'Cá mập', 'Whales'], ['event', 'Sự kiện', 'Events'], ['hist', 'Lịch sử', 'History']];
  var KIND_L = { rsi_level: ['RSI cắt mức', 'RSI crosses a level'], rsi_wma: ['RSI cắt WMA của RSI', 'RSI crosses its WMA'], price_ema: ['Giá cắt EMA', 'Price crosses an EMA'], ema_ema: ['EMA cắt EMA', 'EMA crosses EMA'], macd_signal: ['MACD cắt signal', 'MACD crosses signal'], price_band: ['Giá ra ngoài dải Bollinger', 'Price leaves the Bollinger band'] };
  var TF_L = { '5m': ['5 phút', '5 min'], '15m': ['15 phút', '15 min'], '30m': ['30 phút', '30 min'], '1h': ['1 giờ', '1 hour'], '2h': ['2 giờ', '2 hours'], '4h': ['4 giờ', '4 hours'], '12h': ['12 giờ', '12 hours'], '1d': ['1 ngày', '1 day'], '1w': ['1 tuần', '1 week'] };

  function onClick(ctx) {
    ctx = ctx && ctx.t ? ctx : miniCtx();
    return refreshState().then(function (st) {
      if (st === 'denied') { window.alert(blockedText(location.host, ctx.lang)); return null; }
      return open(ctx);
    });
  }
  function open(ctx) {
    C = ctx && ctx.t ? ctx : miniCtx();
    var T = C.t;
    if (!document.querySelector('link[href^="/assets/css/pages/hub-more.css"]')) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/css/pages/hub-more.css'; l.setAttribute('data-hub-more', ''); document.head.appendChild(l); }
    if (stateOf(caps()) === 'unsupported') { window.alert(unsupportedText(C.lang)); return null; }
    var ov = window.BCHubSettings && window.BCHubSettings.ovApi ? window.BCHubSettings.ovApi() : null;
    if (!ov) { ensureOv(); ov = window.BCHubOv; }
    N = normalize(raw.get(LS, null));
    if (!el) {
      el = ov.shell('hub-notif-m', '<svg class="hub-ic" aria-hidden="true"><use href="' + SPR('bell') + '"/></svg> ' + esc(T('Thông báo', 'Alerts')),
        '<div class="hub-ntabs" role="tablist" aria-label="' + esc(T('Loại thông báo', 'Alert types')) + '"></div><div class="hub-nbody" role="tabpanel"></div><p class="hn-stat" role="status"></p>',
        '<button type="button" class="hub-btn" data-ov-close>' + esc(T('Huỷ', 'Cancel')) + '</button><button type="button" class="hub-btn is-pri" data-hn-save>' + esc(T('Lưu', 'Save')) + '</button>', esc(T('Đóng', 'Close')));
      el.classList.add('hn');
      el.querySelector('.hub-ov-x-slot').innerHTML = '<button type="button" class="hub-btn is-danger" data-hn-off hidden>' + esc(T('Tắt hết', 'Turn all off')) + '</button>';
      el.querySelector('.hub-ntabs').addEventListener('click', function (e) { var b = e.target.closest('[data-nt]'); if (b) { tab = b.dataset.nt; render(); } });
      el.querySelector('.hub-ntabs').addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var i = TABS.findIndex(function (x) { return x[0] === tab; }); i = (i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length;
        tab = TABS[i][0]; render(); el.querySelector('[data-nt="' + tab + '"]').focus();
      });
      var body = el.querySelector('.hub-nbody');
      body.addEventListener('click', onBody); body.addEventListener('change', onBody);
      body.addEventListener('input', function (e) { if (e.target.dataset.hnq != null) filter(e.target.value); });
      el.querySelector('[data-hn-save]').addEventListener('click', save);
      el.querySelector('[data-hn-off]').addEventListener('click', function () {
        if (!window.confirm(T('Tắt tất cả thông báo (mọi loại)?', 'Turn off every alert (all types)?'))) return;
        N = normalize({}); save();
      });
    }
    el.querySelector('.hn-stat').textContent = '';
    refreshState().then(function (st) { el.querySelector('[data-hn-off]').hidden = st !== 'on'; });
    if (serverOk === null) {
      fetch('/api/hub/push/vapid', { credentials: 'same-origin' }).then(function (r) { serverOk = r.ok; if (el && !el.hidden) render(); }).catch(function () { serverOk = false; if (el && !el.hidden) render(); });
    }
    render();
    ov.open(el);
    return el;
  }
  function ensureOv() { /* hub-settings.js provides the shared overlay stack; load it synchronously-safe if missing */
    if (window.BCHubOv) return;
    var d = document, stack = [];
    window.addEventListener('popstate', function (e) { var depth = (e.state && e.state.bcMoreOv) || 0; while (stack.length > depth) stack.pop().hide(); });
    window.BCHubOv = {
      shell: function (id, t, b, f, x) {
        var e = d.createElement('div'); e.className = 'hub-ov'; e.id = id; e.hidden = true; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-labelledby', id + '-t');
        e.innerHTML = '<div class="hub-ov-top"><h2 id="' + id + '-t">' + t + '</h2><span class="hub-ov-x-slot"></span><button type="button" class="hub-ov-x" data-ov-close aria-label="' + x + '"><svg class="hub-ic" aria-hidden="true"><use href="' + SPR('x') + '"/></svg></button></div><div class="hub-ov-body">' + b + '</div>' + (f ? '<div class="hub-ov-foot">' + f + '</div>' : '');
        e.addEventListener('click', function (ev) { if (ev.target.closest('[data-ov-close]')) history.back(); });
        e.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { ev.preventDefault(); history.back(); } ev.stopPropagation(); });
        return e;
      },
      open: function (e) { if (!e.parentNode) d.body.appendChild(e); e.hidden = false; stack.push({ el: e, hide: function () { e.hidden = true; } }); try { history.pushState(Object.assign({}, history.state || {}, { bcMoreOv: stack.length }), '', location.href); } catch (x) { /* noop */ } var f = e.querySelector('.hub-ov-x'); if (f) f.focus(); },
      close: function () { history.back(); }, depth: function () { return stack.length; }, top: function () { return stack.length ? stack[stack.length - 1].el : null; }
    };
  }
  function symOptions(sel) {
    return symGroups(C.t).map(function (g) { return '<optgroup label="' + esc(g.label) + '">' + g.items.map(function (s) { return '<option value="' + esc(s[0]) + '"' + (s[0] === sel ? ' selected' : '') + '>' + esc(s[0]) + '</option>'; }).join('') + '</optgroup>'; }).join('');
  }
  function render() {
    var T = C.t;
    el.querySelector('.hub-ntabs').innerHTML = TABS.map(function (t) {
      var on = t[0] === tab;
      return '<button type="button" role="tab" data-nt="' + t[0] + '" aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '" class="' + (on ? 'is-on' : '') + '">' + esc(T(t[1], t[2])) + (tabHas(N, t[0]) ? '<i class="hub-dot" role="img" aria-label="' + esc(T('có lựa chọn', 'has selections')) + '"></i>' : '') + '</button>';
    }).join('');
    var h = serverOk === false && tab !== 'hist' ? '<p class="hn-srv"><b>' + esc(T('Máy chủ thông báo đẩy chưa bật.', 'The push server is not on yet.')) + '</b> ' + esc(T('Bạn vẫn chọn và lưu được trên máy này; thông báo sẽ chạy khi máy chủ sẵn sàng.', 'You can still choose and save on this device; alerts start once the server is ready.')) + '</p>' : '';
    if (tab === 'signal') {
      h += '<p class="hub-ndesc">' + esc(T('Tín hiệu mua/bán từ tab Signal.', 'Buy/sell signals from the Signal tab.')) + '</p>' +
        '<label class="hub-card-ck"><input type="checkbox" data-hnk="mtf"' + (N.mtf ? ' checked' : '') + '><span><b>' + esc(T('Chỉ nhận tín hiệu thuận xu hướng', 'Only signals with the trend')) + '</b><small>' + esc(T('Bỏ qua tín hiệu ngược xu hướng khung lớn.', 'Skip signals against the higher-timeframe trend.')) + '</small></span></label>' +
        '<input type="search" class="hub-in" data-hnq placeholder="' + esc(T('Tìm mã…', 'Search symbol…')) + '" autocomplete="off" aria-label="' + esc(T('Tìm mã', 'Search symbol')) + '">' +
        '<p class="hub-nsel">' + esc(T('Đã chọn', 'Selected')) + ': <b data-hn-n>' + N.signal.length + '</b> · <button type="button" class="hub-link" data-hn-clear>' + esc(T('bỏ hết', 'clear')) + '</button></p>' +
        symGroups(T).map(function (g) { return '<h4 class="hub-ngrp">' + esc(g.label) + '</h4>' + g.items.map(function (s) { return '<label class="hub-ck" data-q="' + esc((s[0] + ' ' + s[1]).toLowerCase()) + '"><input type="checkbox" data-hns="' + esc(s[0]) + '"' + (N.signal.indexOf(s[0]) >= 0 ? ' checked' : '') + '><b>' + esc(s[0]) + '</b><span>' + esc(s[1]) + '</span></label>'; }).join(''); }).join('');
    } else if (tab === 'price') {
      h += '<p class="hub-ndesc">' + esc(T('Báo khi giá chạm mốc bạn đặt. Áp dụng cho mọi máy dùng chung mã Sync thiết bị.', 'Alert when the price reaches your level. Applies to every device that shares your settings code.')) + '</p>' +
        '<div class="hub-nform"><select class="hub-in" data-hnp="sym" aria-label="' + esc(T('Mã', 'Symbol')) + '">' + symOptions(C.sym ? C.sym() : 'XAUUSD') + '</select><input class="hub-in" data-hnp="lv" type="number" inputmode="decimal" step="any" min="0" placeholder="' + esc(T('Mức giá', 'Price level')) + '" aria-label="' + esc(T('Mức giá', 'Price level')) + '">' +
        '<div class="hub-pills" role="group"><button type="button" class="is-on" data-hnpd="above">' + esc(T('Vượt lên', 'Crosses above')) + '</button><button type="button" data-hnpd="below">' + esc(T('Giảm xuống', 'Drops below')) + '</button></div>' +
        '<input class="hub-in" data-hnp="note" maxlength="80" placeholder="' + esc(T('Ghi chú (tuỳ chọn)', 'Note (optional)')) + '"><button type="button" class="hub-btn is-pri is-block" data-hn-add="price">' + esc(T('Thêm cảnh báo', 'Add alert')) + '</button></div>' +
        (N.price_alerts.length ? '<ul class="hub-nlist">' + N.price_alerts.map(function (r, i) { return '<li><b>' + esc(r.coin) + '</b><span>' + (r.dir === 'above' ? '↑ ' : '↓ ') + esc(r.level) + (r.note ? ' · ' + esc(r.note) : '') + '</span><button type="button" class="hub-x" data-hn-del="price:' + i + '" aria-label="' + esc(T('Xoá', 'Delete')) + '">×</button></li>'; }).join('') + '</ul>'
          : '<p class="hub-nempty">' + esc(T('Chưa có cảnh báo giá nào.', 'No price alerts yet.')) + '</p>');
    } else if (tab === 'ind') {
      h += '<p class="hub-ndesc">' + esc(T('Báo khi chỉ báo giao cắt, tính trên nến đã đóng.', 'Alert when an indicator crosses, on closed candles.')) + '</p>' +
        '<div class="hub-nform"><select class="hub-in" data-hni="sym" aria-label="' + esc(T('Mã', 'Symbol')) + '">' + symOptions(C.sym ? C.sym() : 'XAUUSD') + '</select>' +
        '<select class="hub-in" data-hni="tf" aria-label="' + esc(T('Khung thời gian', 'Timeframe')) + '">' + TF.map(function (t) { return '<option value="' + t + '"' + (t === '1h' ? ' selected' : '') + '>' + esc(T(TF_L[t][0], TF_L[t][1])) + '</option>'; }).join('') + '</select>' +
        '<select class="hub-in" data-hni="kind" aria-label="' + esc(T('Kiểu', 'Kind')) + '">' + KINDS.map(function (k) { return '<option value="' + k + '">' + esc(T(KIND_L[k][0], KIND_L[k][1])) + '</option>'; }).join('') + '</select>' +
        '<div class="hub-pills" role="group"><button type="button" data-hnid="up">' + esc(T('Cắt lên', 'Crosses up')) + '</button><button type="button" data-hnid="down">' + esc(T('Cắt xuống', 'Crosses down')) + '</button><button type="button" class="is-on" data-hnid="both">' + esc(T('Cả hai', 'Both')) + '</button></div>' +
        '<button type="button" class="hub-btn is-pri is-block" data-hn-add="ind">' + esc(T('Thêm cảnh báo', 'Add alert')) + '</button></div>' +
        (N.indicator_alerts.length ? '<ul class="hub-nlist">' + N.indicator_alerts.map(function (r, i) { return '<li><b>' + esc(r.coin) + '</b><span>' + esc(T(TF_L[r.tf][0], TF_L[r.tf][1])) + ' · ' + esc(T(KIND_L[r.kind][0], KIND_L[r.kind][1])) + ' · ' + esc(r.dir === 'up' ? T('cắt lên', 'up') : r.dir === 'down' ? T('cắt xuống', 'down') : T('cả hai', 'both')) + '</span><button type="button" class="hub-x" data-hn-del="ind:' + i + '" aria-label="' + esc(T('Xoá', 'Delete')) + '">×</button></li>'; }).join('') + '</ul>'
          : '<p class="hub-nempty">' + esc(T('Chưa có cảnh báo chỉ báo nào.', 'No indicator alerts yet.')) + '</p>');
    } else if (tab === 'liq' || tab === 'whale') {
      var m = N[tab];
      h += '<p class="hub-ndesc">' + esc(tab === 'liq' ? T('Báo khi có lệnh thanh lý lớn hơn ngưỡng (futures crypto).', 'Alert on liquidations above the threshold (crypto futures).') : T('Báo khi có giao dịch cá mập lớn hơn ngưỡng.', 'Alert on whale trades above the threshold.')) + '</p>' +
        coins().map(function (c) { var on = m[c] != null; return '<div class="hub-ck hub-ck-thr"><label><input type="checkbox" data-hnt="' + tab + ':' + c + '"' + (on ? ' checked' : '') + '><b>' + c + '</b></label><select class="hub-in hub-in-sm" data-hntv="' + tab + ':' + c + '" aria-label="' + esc(T('Ngưỡng', 'Threshold')) + ' ' + c + '">' + THR.map(function (v) { return '<option value="' + v + '"' + ((on ? m[c] : DEF_THR) === v ? ' selected' : '') + '>' + fmtThr(v) + '</option>'; }).join('') + '</select></div>'; }).join('');
    } else if (tab === 'event') {
      h += '<label class="hub-card-ck"><input type="checkbox" data-hnk="calendar"' + (N.more.calendar ? ' checked' : '') + '><span><b>' + esc(T('Lịch sự kiện', 'Economic calendar')) + '</b><small>' + esc(T('Khoảng 1 giờ trước FOMC / CPI / NFP / lãi suất. Lọc theo tiền tệ (để trống = tất cả):', 'About 1 hour before FOMC / CPI / NFP / rate decisions. Filter by currency (none = all):')) + '</small></span></label>' +
        '<div class="hub-chips">' + CCY.map(function (c) { return '<button type="button" data-hnc="' + c + '" aria-pressed="' + (N.more.calendarCcy.indexOf(c) >= 0) + '">' + c + '</button>'; }).join('') + '</div>' +
        '<label class="hub-card-ck"><input type="checkbox" data-hnk="radar"' + (N.more.radar ? ' checked' : '') + '><span><b>' + esc(T('Radar quá tải đòn bẩy', 'Leverage overload radar')) + '</b><small>' + esc(T('Khi open interest và funding cùng tăng nóng (rủi ro quét thanh lý).', 'When open interest and funding run hot together (liquidation-sweep risk).')) + '</small></span></label>' +
        '<label class="hub-card-ck"><input type="checkbox" data-hnk="gex"' + (N.more.gex ? ' checked' : '') + '><span><b>' + esc(T('Mức GEX: Flip và mức lớn', 'GEX levels: flip and big strikes')) + '</b><small>' + esc(T('Khi giá cắt Flip hoặc chạm mức kháng cự/hỗ trợ lớn nhất: BTC, ETH, SOL, vàng, bạc, dầu, S&P 500, Nasdaq.', 'When price crosses the flip or reaches the biggest resistance/support level: BTC, ETH, SOL, gold, silver, oil, S&P 500, Nasdaq.')) + '</small></span></label>' +
        '<label class="hub-row"><div><b>' + esc(T('Nhắc lại tới khi mình xem', 'Repeat until I look')) + '</b><small>' + esc(T('Gửi lại sau khoảng 1 phút rồi 3 phút.', 'Re-send after about 1 min, then 3 min.')) + '</small></div><select class="hub-in hub-in-sm" data-hn-rep aria-label="' + esc(T('Số lần nhắc lại', 'Repeats')) + '">' + [0, 1, 2].map(function (v) { return '<option value="' + v + '"' + (N.repeat === v ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select></label>';
    } else {
      h += '<p class="hub-ndesc">' + esc(T('Thông báo đã nhận trên thiết bị này', 'Alerts received on this device')) + '</p><div data-hn-hist><p class="hub-nempty">…</p></div>';
      readHistory().then(function (rows) {
        var box = el.querySelector('[data-hn-hist]'); if (!box) return;
        box.innerHTML = rows.length ? '<ul class="hn-hist">' + rows.map(function (x) { return '<li' + (x.url ? ' data-url="' + esc(x.url) + '" tabindex="0"' : '') + '><small>' + esc(new Date(x.t).toLocaleString(C.lang !== 'vi' ? 'en-GB' : 'vi-VN')) + '</small><b>' + esc(x.title) + '</b><span>' + esc(x.body || '') + '</span></li>'; }).join('') + '</ul>'
          : '<p class="hub-nempty">' + esc(T('Chưa có thông báo nào.', 'No alerts yet.')) + '</p>';
      });
    }
    el.querySelector('.hub-nbody').innerHTML = h;
  }
  function dots() {
    el.querySelectorAll('.hub-ntabs [data-nt]').forEach(function (b) {
      var has = tabHas(N, b.dataset.nt), d = b.querySelector('.hub-dot');
      if (has && !d) b.insertAdjacentHTML('beforeend', '<i class="hub-dot" role="img" aria-label="' + esc(C.t('có lựa chọn', 'has selections')) + '"></i>');
      if (!has && d) d.remove();
    });
  }
  function filter(q) { q = String(q || '').toLowerCase().trim(); el.querySelectorAll('.hub-ck[data-q]').forEach(function (l) { l.hidden = !!q && l.dataset.q.indexOf(q) < 0; }); }
  function onBody(e) {
    var t = e.target, ch = e.type === 'change';
    if (ch && t.dataset.hnk) { if (t.dataset.hnk === 'mtf') N.mtf = t.checked; else N.more[t.dataset.hnk] = t.checked; dots(); return; }
    if (ch && t.dataset.hns) { var i = N.signal.indexOf(t.dataset.hns); if (t.checked && i < 0) N.signal.push(t.dataset.hns); if (!t.checked && i >= 0) N.signal.splice(i, 1); el.querySelector('[data-hn-n]').textContent = N.signal.length; dots(); return; }
    if (ch && (t.dataset.hnt || t.dataset.hntv)) {
      var key = (t.dataset.hnt || t.dataset.hntv).split(':'), m = N[key[0]];
      var ck = el.querySelector('[data-hnt="' + key.join(':') + '"]'), sv = el.querySelector('[data-hntv="' + key.join(':') + '"]');
      if (t.dataset.hntv) ck.checked = true;
      if (ck.checked) m[key[1]] = +sv.value; else delete m[key[1]];
      dots(); return;
    }
    if (ch && t.hasAttribute('data-hn-rep')) { N.repeat = +t.value; return; }
    if (ch) return;
    var li = t.closest('.hn-hist li[data-url]'); if (li) { location.href = li.dataset.url; return; }
    var b = t.closest('button'); if (!b) return;
    if (b.hasAttribute('data-hn-clear')) { N.signal = []; render(); return; }
    if (b.dataset.hnpd || b.dataset.hnid) { b.parentNode.querySelectorAll('button').forEach(function (x) { x.classList.toggle('is-on', x === b); }); return; }
    if (b.dataset.hnc) { var j = N.more.calendarCcy.indexOf(b.dataset.hnc); if (j >= 0) N.more.calendarCcy.splice(j, 1); else N.more.calendarCcy.push(b.dataset.hnc); b.setAttribute('aria-pressed', j < 0); return; }
    if (b.dataset.hnAdd === 'price') {
      var lvEl = el.querySelector('[data-hnp="lv"]'), lv = +lvEl.value;
      if (!(lv > 0)) { lvEl.focus(); return; }
      N.price_alerts.push({ coin: el.querySelector('[data-hnp="sym"]').value, level: lv, dir: el.querySelector('[data-hnpd].is-on').dataset.hnpd, note: el.querySelector('[data-hnp="note"]').value.trim().slice(0, 80), rule_key: rk() });
      render(); return;
    }
    if (b.dataset.hnAdd === 'ind') {
      N.indicator_alerts.push({ coin: el.querySelector('[data-hni="sym"]').value, tf: el.querySelector('[data-hni="tf"]').value, kind: el.querySelector('[data-hni="kind"]').value, dir: el.querySelector('[data-hnid].is-on').dataset.hnid, params: {} });
      render(); return;
    }
    if (b.dataset.hnDel) { var p = b.dataset.hnDel.split(':'); (p[0] === 'price' ? N.price_alerts : N.indicator_alerts).splice(+p[1], 1); render(); }
  }
  function post(path, body) {
    return fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); });
  }
  function save() {
    var T = C.t, btn = el.querySelector('[data-hn-save]'), stat = el.querySelector('.hn-stat');
    raw.set(LS, { signal: N.signal, liq: N.liq, whale: N.whale, price_alerts: N.price_alerts, indicator_alerts: N.indicator_alerts, mtf: N.mtf, repeat: N.repeat, more: N.more });
    var done = function (msg, ok) { btn.disabled = false; btn.textContent = T('Lưu', 'Save'); stat.textContent = msg; stat.className = 'hn-stat ' + (ok ? 'is-ok' : 'is-err'); };
    var why = function (res) { return (res.j && (res.j.message || res.j.error)) || (res.status === 404 || res.status === 501 ? T('máy chủ thông báo đẩy chưa được bật', 'the push server is not enabled yet') : 'HTTP ' + res.status); };
    btn.disabled = true; btn.textContent = T('Đang lưu…', 'Saving…');
    if (isEmpty(N)) {
      currentSub().then(function (s) { return s ? s.unsubscribe().catch(function () {}) : null; })
        .then(function () { return post('/api/hub/push/unsubscribe', { device: device() }).catch(function () { return null; }); })
        .then(function () { lastState = 'off'; el.querySelector('[data-hn-off]').hidden = true; done(T('Đã tắt thông báo.', 'Alerts turned off.'), true); render(); });
      return;
    }
    var perm = Notification.permission === 'granted' ? Promise.resolve('granted') : Promise.resolve(Notification.requestPermission());
    perm.then(function (p) {
      if (p !== 'granted') { if (p === 'denied') lastState = 'denied'; done(T('Bạn chưa cấp quyền thông báo.', 'Notification permission was not granted.'), false); return; }
      return fetch('/api/hub/push/vapid', { credentials: 'same-origin' }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
        .then(function (res) {
          if (!res.ok || !res.j.publicKey) { serverOk = false; done(T('Không lưu được: ', 'Could not save: ') + why(res) + T('. Lựa chọn đã được giữ trên máy này.', '. Your choices are kept on this device.'), false); return; }
          serverOk = true;
          var first = lastState !== 'on';
          return navigator.serviceWorker.register(SW_URL, { scope: '/' })
            .then(function (reg) { return navigator.serviceWorker.ready.then(function () { return reg; }); })
            .then(function (reg) { return reg.pushManager.getSubscription().then(function (s) { return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(res.j.publicKey) }); }); })
            .then(function (sub) {
              var payload = { device: device(), subscription: sub.toJSON ? sub.toJSON() : sub, lang: C.lang, prefs: prefsPayload(N), price_alerts: N.price_alerts, indicator_alerts: N.indicator_alerts };
              return post('/api/hub/push/subscribe', payload);
            })
            .then(function (r2) {
              if (!r2.ok) { done(T('Không lưu được: ', 'Could not save: ') + why(r2) + T('. Lựa chọn đã được giữ trên máy này.', '. Your choices are kept on this device.'), false); return; }
              lastState = 'on'; el.querySelector('[data-hn-off]').hidden = false;
              if (first) post('/api/hub/push/test', { device: device(), lang: C.lang }).catch(function () {});
              done(T('Đã lưu. Thông báo đã bật.', 'Saved. Alerts are on.'), true);
            });
        });
    }).catch(function (err) { done(T('Không lưu được: ', 'Could not save: ') + (err && err.message ? err.message : err), false); });
  }

  var def = { id: 'notify', action: true, css: '/assets/css/pages/hub-more.css', open: onClick, state: function () { return lastState; }, refresh: refreshState, menuItem: menuItem,
    mount: function (elm, ctx) { elm.innerHTML = ''; onClick(ctx); } };
  function boot() {
    if (window.BCHub && typeof window.BCHub.register === 'function') window.BCHub.register(def);
    else (window.BCHubQueue = window.BCHubQueue || []).push(def);
  }
  return { LS: LS, THR: THR, DEF_THR: DEF_THR, stateOf: stateOf, menuItem: menuItem, blockedText: blockedText, unsupportedText: unsupportedText, thrMap: thrMap,
    normalize: normalize, prefsPayload: prefsPayload, isEmpty: isEmpty, tabHas: tabHas, fmtThr: fmtThr, urlB64ToUint8: urlB64ToUint8,
    open: open, onClick: onClick, refreshState: refreshState, def: def, boot: boot };
});
