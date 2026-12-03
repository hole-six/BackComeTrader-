/* BackComTrader chart — account cloud: background alerts (Web Push) and settings sync for the signed-in user.
 * window.BCChartCloud. Server: server/routes/hub.mjs. Contracts: src/api/hub.md §1 + "Settings / Sync", src/api/chart.md §1–2.
 *
 *  Push      ensurePush(): VAPID key -> /sw-hub.js (scope "/") -> PushSubscription -> POST /api/hub/push/subscribe {device,
 *            subscription, lang}. Used by the "Khác → Bật thông báo" modal (chart-hub.js) and, once notification permission
 *            is granted, by the chart's own alerts so they fire with the tab closed.
 *  Alerts    the chart's local alerts (localStorage bc_chart_alerts_v1) are mirrored to PUT /api/chart/alerts: merge by id
 *            against the last synced list (local edits win, deletions on either side stick, a rule the server fired comes
 *            back inactive); the hub modal's price rules come back as extra "server lines" on the chart (linesFor).
 *  Settings  per-key last-writer-wins sync of the chart state to GET/PUT /api/hub/sync (layouts, watchlists, indicators,
 *            drawings, custom code, theme, hub choices), every 30 s while the chart is open + on change + on hide.
 *            Per-device parts are stripped (cells[].view, active pane). A remote change to the chart's own state is
 *            applied at boot (one reload) or offered with a "reload" bar while the page is in use, so the chart never
 *            overwrites it from memory.
 */
(function () {
  'use strict';
  var w = window, d = document;
  var LANG = (d.documentElement.lang || 'vi').slice(0, 2) === 'en' ? 'en' : 'vi';
  var T = function (vi, en) { return LANG === 'en' ? en : vi; };
  var LS_OFF = 'bc_push_off', LS_DEV = 'bc_hub_notif_device', LS_STATE = 'bc_sync_acct_v1', LS_ALSYNC = 'bc_chart_alerts_sync_v1', KEY_ALERTS = 'bc_chart_alerts_v1';
  var SW_URL = '/sw-hub.js';
  var SYNC_KEYS = ['bc-theme', 'bc_chart_v1', 'bc_chart_code_v1', 'bc_chart_indcats', 'bc_hub_notif_v1', 'bc_hub_settings_fab_hidden',
    'bc_hub_wiki_reader', 'bc_hub_wiki_tree', 'bc_hub_signal_watchlist', 'bc_hub_analysis_watchlists.v1', 'bc_hub_structure_layers'];
  var DRAW_RE = /^bc-chart:draw:[A-Za-z0-9:._,^=&-]{1,48}$/;
  var CHART_KEYS = { bc_chart_v1: 1, bc_chart_code_v1: 1, bc_chart_indcats: 1 }; // read once by chart.js at boot
  var LABELS = {
    'bc-theme': T('Giao diện sáng/tối', 'Light/dark theme'), bc_chart_v1: T('Biểu đồ: bố cục, chỉ báo, danh sách theo dõi', 'Chart: layouts, indicators, watchlists'),
    bc_chart_code_v1: T('Chỉ báo code của bạn', 'Your code indicators'), bc_chart_indcats: T('Nhóm chỉ báo', 'Indicator groups'), bc_hub_notif_v1: T('Lựa chọn thông báo', 'Alert choices'),
    bc_hub_settings_fab_hidden: T('Nút MTF nổi', 'Floating MTF button'), bc_hub_wiki_reader: T('Wiki — chế độ đọc', 'Wiki — reader mode'), bc_hub_wiki_tree: T('Wiki — thư mục', 'Wiki — folders'),
    bc_hub_signal_watchlist: T('Signal — danh sách theo dõi', 'Signal — watchlist'), 'bc_hub_analysis_watchlists.v1': T('Phân tích — danh sách theo dõi', 'Analysis — watchlists'), bc_hub_structure_layers: T('Market Structure — lớp hiển thị', 'Market Structure — layers')
  };

  // ------------------------------------------------------------------ small helpers
  var ls = {
    raw: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* quota / private */ } },
    json: function (k, f) { try { var v = localStorage.getItem(k); return v == null ? f : JSON.parse(v); } catch (e) { return f; } },
    keys: function () { var out = []; try { for (var i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)); } catch (e) { /* blocked */ } return out; }
  };
  function hash(s) { var h = 5381; s = String(s); for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + ':' + s.length; }
  function device() { var v = ls.raw(LS_DEV); if (!v || !/^[A-Za-z0-9_-]{6,64}$/.test(v)) { v = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); ls.set(LS_DEV, v); } return v; }
  function api(method, path, body) {
    var o = { method: method, credentials: 'same-origin', headers: { accept: 'application/json' } };
    if (body !== undefined) { o.headers['content-type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(path, o).then(function (r) {
      return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* not json */ } return { ok: r.ok, status: r.status, j: j, data: j && j.data !== undefined ? j.data : j }; });
    });
  }
  function urlB64ToUint8(b64) { var p = '='.repeat((4 - b64.length % 4) % 4); var s = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/')); var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  var signedOut = false; // a 401 stops every loop on this page

  // ------------------------------------------------------------------ push
  var pushSupported = function () { return 'serviceWorker' in navigator && 'PushManager' in w && 'Notification' in w; };
  function registration() { return navigator.serviceWorker.register(SW_URL, { scope: '/' }).then(function () { return navigator.serviceWorker.ready; }); }
  function currentSub() {
    if (!pushSupported()) return Promise.resolve(null);
    return navigator.serviceWorker.getRegistration('/').then(function (r) { return r && r.pushManager ? r.pushManager.getSubscription() : null; }).catch(function () { return null; });
  }
  /** Subscribe this device (permission must be granted or grantable). extra = {prefs, price_alerts, indicator_alerts}. */
  function ensurePush(extra) {
    if (!pushSupported()) return Promise.reject(new Error(T('Trình duyệt không hỗ trợ thông báo đẩy', 'This browser does not support push')));
    var perm = Notification.permission === 'granted' ? Promise.resolve('granted') : Promise.resolve(Notification.requestPermission());
    return perm.then(function (p) {
      if (p !== 'granted') throw Object.assign(new Error(T('Bạn chưa cấp quyền thông báo.', 'Notification permission was not granted.')), { denied: p === 'denied' });
      return api('GET', '/api/hub/push/vapid');
    }).then(function (res) {
      var key = res.j && (res.j.publicKey || (res.data && res.data.publicKey));
      if (!res.ok || !key) throw new Error(T('máy chủ thông báo đẩy chưa sẵn sàng', 'the push server is not ready'));
      return registration().then(function (reg) {
        return reg.pushManager.getSubscription().then(function (s) {
          // a subscription made with another server key cannot receive our pushes: replace it
          if (s && s.options && s.options.applicationServerKey) {
            var a = new Uint8Array(s.options.applicationServerKey), b = urlB64ToUint8(key);
            if (a.length !== b.length || a.some(function (x, i) { return x !== b[i]; })) return s.unsubscribe().then(function () { return null; });
          }
          return s;
        }).then(function (s) { return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(key) }); });
      });
    }).then(function (sub) {
      ls.set(LS_OFF, null); // an explicit enable lifts "Tắt hết"
      var body = Object.assign({ device: device(), subscription: sub.toJSON ? sub.toJSON() : sub, lang: LANG }, extra || {});
      return api('POST', '/api/hub/push/subscribe', body).then(function (r) {
        if (!r.ok) throw Object.assign(new Error((r.j && (r.j.message || r.j.error)) || 'HTTP ' + r.status), { status: r.status });
        return r;
      });
    });
  }
  function disablePush() {
    ls.set(LS_OFF, '1'); // "Tắt hết": the chart's alerts do not re-subscribe this device on their own
    return currentSub().then(function (s) { return s ? s.unsubscribe().catch(function () {}) : null; })
      .then(function () { return api('POST', '/api/hub/push/unsubscribe', { device: device() }).catch(function () { return null; }); });
  }
  /** History rows written by /sw-hub.js on this device (IndexedDB), newest first. */
  function readHistory() {
    if (!w.indexedDB) return Promise.resolve([]);
    return new Promise(function (res) {
      var req; try { req = indexedDB.open('bc-hub-push'); } catch (e) { res([]); return; }
      req.onerror = function () { res([]); };
      req.onsuccess = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('hist')) { db.close(); res([]); return; }
        try { var all = db.transaction('hist', 'readonly').objectStore('hist').getAll(); all.onsuccess = function () { db.close(); res((all.result || []).sort(function (a, b) { return (b.t || 0) - (a.t || 0); }).slice(0, 120)); }; all.onerror = function () { db.close(); res([]); }; }
        catch (e) { db.close(); res([]); }
      };
    });
  }

  // ------------------------------------------------------------------ chart alerts <-> /api/chart/alerts
  var hubLines = [];            // hub modal price rules [{id, key, price, cond, note}]
  var alBusy = false, alAgain = false, alTimer = 0, applying = false, pushTried = false;
  var sig = function (a) { return [a.sym, +a.price, a.cond, a.note || '', !!a.repeat, a.active !== false].join('|'); };
  function chartApi() { return w.BCChart && w.BCChart.alerts && w.BCChart.alerts.list ? w.BCChart.alerts : null; }
  function localAlerts() { var A = chartApi(); var l = A ? A.list() : ls.json(KEY_ALERTS, []); return Array.isArray(l) ? l : []; }
  function lastPrice(sym) {
    try { var ps = (w.BCChart && w.BCChart.panes) || []; for (var i = 0; i < ps.length; i++) { var p = ps[i]; if (p && p.sym && p.sym.id === sym && p.bars && p.bars.length) return +p.bars[p.bars.length - 1].close; } } catch (e) { /* not ready */ }
    return null;
  }
  function applyAlerts(list) {
    var A = chartApi();
    applying = true;
    try {
      if (A) { var arr = A.list(); arr.length = 0; list.forEach(function (x) { arr.push(x); }); if (A.save) A.save(); else ls.set(KEY_ALERTS, JSON.stringify(arr)); }
      else ls.set(KEY_ALERTS, JSON.stringify(list));
    } finally { applying = false; }
  }
  function redraw() { try { var A = chartApi(); if (A && A.redraw) A.redraw(); } catch (e) { /* noop */ } }
  /** One reconcile round: GET, merge, PUT when the merged list differs from the server's. */
  function syncAlerts() {
    if (signedOut) return Promise.resolve();
    if (alBusy) { alAgain = true; return Promise.resolve(); }
    alBusy = true;
    var st = ls.json(LS_ALSYNC, null) || { s: {} }; // s: id -> signature at the last successful sync
    return api('GET', '/api/chart/alerts').then(function (r) {
      if (r.status === 401) { signedOut = true; return; }
      if (!r.ok || !r.data) return;
      hubLines = Array.isArray(r.data.hub) ? r.data.hub : [];
      var server = (r.data.rules || []).map(function (x) { return { id: x.id, sym: x.key, price: x.price, cond: x.cond, note: x.note || '', repeat: !!x.repeat, active: !!x.active, fired: x.fired || 0, created: 0 }; });
      var local = localAlerts(), byId = {}, out = [], changed = false;
      local.forEach(function (a) { byId[a.id] = a; });
      var onServer = {};
      server.forEach(function (s) {
        onServer[s.id] = 1;
        var l = byId[s.id];
        if (!l) { if (st.s[s.id]) return; out.push(s); changed = true; return; }        // deleted here / new from another device
        if (sig(l) !== st.s[s.id]) { out.push(l); return; }                               // edited here: local wins
        var m = Object.assign({}, l, { price: s.price, cond: s.cond, note: s.note, repeat: s.repeat, active: s.active, fired: Math.max(l.fired || 0, s.fired) });
        if (sig(m) !== sig(l) || (m.fired !== l.fired)) changed = true;
        out.push(m);
      });
      local.forEach(function (a) { if (!onServer[a.id]) { if (st.s[a.id]) changed = true; else out.push(a); } }); // removed elsewhere / new here
      if (changed) applyAlerts(out);
      var srvSig = server.map(function (s) { return s.id + '=' + sig(s); }).sort().join(';');
      var outSig = out.map(function (a) { return a.id + '=' + sig(a); }).sort().join(';');
      var save = function (rules) { var s = {}; rules.forEach(function (x) { s[x.id] = sig({ sym: x.key, price: x.price, cond: x.cond, note: x.note, repeat: x.repeat, active: x.active }); }); ls.set(LS_ALSYNC, JSON.stringify({ s: s, t: Date.now() })); };
      if (srvSig === outSig) { save(r.data.rules || []); redraw(); return; }
      var rules = out.map(function (a) { var dirty = sig(a) !== st.s[a.id]; return { id: a.id, sym: a.sym, price: +a.price, cond: a.cond, note: a.note || '', repeat: !!a.repeat, active: a.active !== false, fired: a.fired || 0, last: dirty ? lastPrice(a.sym) : null }; });
      return api('PUT', '/api/chart/alerts', { rules: rules }).then(function (p) {
        if (p.status === 401) { signedOut = true; return; }
        if (!p.ok) { if (p.status === 422 && w.console) console.warn('[BCChartCloud] alerts not synced:', p.j && p.j.message, p.data); return; }
        hubLines = Array.isArray(p.data.hub) ? p.data.hub : hubLines;
        save(p.data.rules || []);
        redraw();
      });
    }).catch(function () { /* offline: next round */ }).then(function () {
      alBusy = false;
      if (alAgain) { alAgain = false; schedAlerts(300); }
      maybeSubscribeForAlerts();
    });
  }
  function schedAlerts(ms) { clearTimeout(alTimer); alTimer = setTimeout(syncAlerts, ms == null ? 800 : ms); }
  /** Background delivery for chart alerts needs a push subscription: make one quietly once permission is granted. */
  function maybeSubscribeForAlerts() {
    // never on automated browsers (incognito-like profiles log "no Push API"); a person gets it after granting permission
    if (pushTried || signedOut || navigator.webdriver || !pushSupported() || Notification.permission !== 'granted' || ls.raw(LS_OFF)) return;
    if (!localAlerts().some(function (a) { return a.active !== false; })) return;
    pushTried = true;
    currentSub().then(function (s) { return ensurePush().then(function () { if (!s) toast(T('Cảnh báo sẽ báo cả khi bạn đóng tab.', 'Alerts will reach you even with the tab closed.')); }); }).catch(function () { /* stays local */ });
  }
  function toast(msg) {
    var el = d.getElementById('ch-toast'); if (!el) return;
    el.textContent = msg; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { el.hidden = true; }, 3500);
  }
  /** Server lines for the chart's drawing layer: the hub modal's price rules on this symbol. */
  function linesFor(sym) {
    return hubLines.filter(function (x) { return x.key === sym; }).map(function (x) { return { id: 'srv:' + x.id, sym: sym, price: x.price, cond: x.cond === 'below' ? 'down' : 'up', note: x.note || '', active: true, server: true }; });
  }
  function serverLast(sym) { var l = lastPrice(sym); return l; }
  function moveServer(id, price) {
    var rid = String(id).slice(4), last = serverLast((hubLines.filter(function (x) { return x.id === rid; })[0] || {}).key);
    hubLines.forEach(function (x) { if (x.id === rid) x.price = +price; });
    return api('POST', '/api/chart/alerts/rule', { id: rid, level: +price, dir: last != null && +price < last ? 'below' : 'above' }).then(function (r) { if (r.ok && r.data) hubLines = r.data.hub || hubLines; redraw(); });
  }
  function delServer(id) {
    var rid = String(id).slice(4);
    hubLines = hubLines.filter(function (x) { return x.id !== rid; }); redraw();
    return api('POST', '/api/chart/alerts/rule', { id: rid, del: true }).then(function () { syncAlerts(); });
  }

  // ------------------------------------------------------------------ settings sync <-> /api/hub/sync
  var sy = { busy: false, last: 0, err: null, pending: {}, timer: 0, listeners: [] };
  function syncState() { var s = ls.json(LS_STATE, null); return s && typeof s === 'object' && s.h ? s : { rev: 0, h: {}, first: true }; }
  function setSyncState(s) { delete s.first; ls.set(LS_STATE, JSON.stringify(s)); }
  var allowed = function (k) { return SYNC_KEYS.indexOf(k) >= 0 || DRAW_RE.test(k); };
  /** The value as synced: bc_chart_v1 without the per-device view and active pane. */
  function stripChart(v) {
    try {
      var o = JSON.parse(v); if (!o || typeof o !== 'object') return v;
      delete o.active; delete o.maxed;
      if (Array.isArray(o.cells)) o.cells.forEach(function (c) { if (c && typeof c === 'object') delete c.view; });
      return JSON.stringify(o);
    } catch (e) { return v; }
  }
  /** Local value -> merged with the incoming chart state: keep this device's view + active pane. */
  function graftChart(incoming) {
    try {
      var o = JSON.parse(incoming), cur = ls.json('bc_chart_v1', null);
      if (cur && o && Array.isArray(o.cells) && Array.isArray(cur.cells)) { o.cells.forEach(function (c, i) { if (c && cur.cells[i] && cur.cells[i].view && cur.cells[i].sym === c.sym) c.view = cur.cells[i].view; }); }
      if (cur && cur.active != null) o.active = cur.active;
      return JSON.stringify(o);
    } catch (e) { return incoming; }
  }
  function snapshot() {
    var out = {};
    ls.keys().forEach(function (k) { if (!allowed(k)) return; var v = ls.raw(k); if (v == null) return; out[k] = k === 'bc_chart_v1' ? stripChart(v) : v; });
    return out;
  }
  function displayedSyms() { var s = {}; try { ((w.BCChart && w.BCChart.panes) || []).forEach(function (p) { if (p && p.sym) s[p.sym.id] = 1; }); } catch (e) { /* noop */ } return s; }
  var bootAt = Date.now(), interacted = false;
  ['pointerdown', 'keydown'].forEach(function (t) { d.addEventListener(t, function () { interacted = true; }, { capture: true, once: true, passive: true }); });
  /**
   * Apply incoming {k: {v | del}}. `canReload`: the chart's own keys may be written now because the page reloads right
   * after (boot); otherwise they wait in sy.pending behind the "Reload" bar, so chart.js never saves its in-memory state
   * over them. Returns the keys that need that reload.
   */
  function applyIncoming(keys, st, canReload) {
    var boot = canReload;
    var needReload = [];
    var shown = displayedSyms();
    Object.keys(keys).forEach(function (k) {
      if (!allowed(k)) return;
      var e = keys[k];
      if (e.dev && e.dev === device()) return; // our own write (any tab of this browser shares its storage): nothing to apply
      var local = ls.raw(k);
      var localS = local == null ? null : (k === 'bc_chart_v1' ? stripChart(local) : local);
      var dirty = localS != null && st.h[k] && hash(localS) !== st.h[k];
      if (dirty) return; // edited here since the last sync (or our own echo is older than this tab): this device's write goes out next
      if (e.del) {
        if (local == null) { delete st.h[k]; return; }
        if (CHART_KEYS[k] || (DRAW_RE.test(k) && shown[k.slice(14)])) { if (boot) { ls.set(k, null); needReload.push(k); delete st.h[k]; } else sy.pending[k] = e; return; }
        ls.set(k, null); delete st.h[k]; return;
      }
      if (localS === e.v) { st.h[k] = hash(e.v); return; }
      var heavy = CHART_KEYS[k] || (DRAW_RE.test(k) && shown[k.slice(14)]);
      if (heavy && !boot) { sy.pending[k] = e; return; }
      ls.set(k, k === 'bc_chart_v1' ? graftChart(e.v) : e.v);
      st.h[k] = hash(e.v);
      if (heavy) needReload.push(k);
      if (k === 'bc-theme') { try { d.documentElement.setAttribute('data-theme', e.v); } catch (x) { /* noop */ } }
    });
    return needReload;
  }
  function pendingBar() {
    var n = Object.keys(sy.pending).length;
    var bar = d.getElementById('bc-sync-bar');
    if (!n) { if (bar) bar.hidden = true; return; }
    if (!bar) {
      bar = d.createElement('div'); bar.id = 'bc-sync-bar'; bar.setAttribute('role', 'status');
      bar.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--hub-bar-h,56px) + 12px);z-index:60;display:flex;gap:10px;align-items:center;padding:8px 12px;border-radius:10px;background:var(--color-surface-2,#1b1b1e);color:var(--color-ink,#f7f6f2);border:1px solid var(--color-line,#333);box-shadow:0 6px 24px rgba(0,0,0,.35);font:13px/1.4 system-ui,sans-serif;max-width:calc(100vw - 32px)';
      bar.innerHTML = '<span>' + T('Cài đặt biểu đồ vừa đổi trên thiết bị khác.', 'Chart settings changed on another device.') + '</span><button type="button" style="font:inherit;padding:4px 10px;border-radius:8px;border:0;background:var(--color-accent,#ffc72c);color:#111;cursor:pointer">' + T('Tải lại', 'Reload') + '</button>';
      bar.querySelector('button').addEventListener('click', applyPendingAndReload);
      d.body.appendChild(bar);
    }
    bar.hidden = false;
  }
  function applyPendingAndReload() {
    var st = syncState();
    Object.keys(sy.pending).forEach(function (k) { var e = sy.pending[k]; if (e.del) { ls.set(k, null); delete st.h[k]; } else { ls.set(k, k === 'bc_chart_v1' ? graftChart(e.v) : e.v); st.h[k] = hash(e.v); } });
    sy.pending = {}; setSyncState(st);
    w.__bcSyncReloading = true; location.reload();
  }
  /** Pull, apply, push dirty keys. `force` pushes even without a known change (button "Đồng bộ ngay"). */
  function syncNow(opts) {
    opts = opts || {};
    if (signedOut || sy.busy || w.__bcSyncReloading) return Promise.resolve();
    sy.busy = true;
    var st = syncState();
    var pre = w.__bcSyncBoot; w.__bcSyncBoot = null;
    if (st.first && pre) { // chart-hub.js already wrote the account's values before chart.js read them (first visit)
      st = { rev: pre.rev || 0, h: {} };
      Object.keys(pre.keys || {}).forEach(function (k) { var e = pre.keys[k]; if (!e.del && typeof e.v === 'string' && allowed(k)) st.h[k] = hash(e.v); });
      setSyncState(st);
    }
    var boot = !!opts.boot;
    return api('GET', '/api/hub/sync?since=' + (st.first ? 0 : st.rev || 0)).then(function (r) {
      if (r.status === 401) { signedOut = true; throw new Error('signed out'); }
      if (!r.ok || !r.data) throw new Error('HTTP ' + r.status);
      var first = st.first;
      var guard = 'bc_sync_reload_' + (r.data.rev || 0), reloaded = false;
      try { reloaded = !!sessionStorage.getItem(guard); } catch (e) { /* noop */ }
      var canReload = (first || boot) && Date.now() - bootAt < 15000 && !reloaded && !interacted;
      var reload = applyIncoming(r.data.keys || {}, st, canReload);
      st.rev = Math.max(st.rev || 0, r.data.rev || 0);
      setSyncState(st);
      if (reload.length) {
        try { sessionStorage.setItem(guard, '1'); } catch (e) { /* noop */ }
        w.__bcSyncReloading = true; location.replace(w.__bcBootUrl || location.href); return;
      }
      pendingBar();
      // push: keys whose local value differs from the last synced hash (or that the server does not have yet)
      var snap = snapshot(), out = {}, n = 0, now = Date.now();
      Object.keys(snap).forEach(function (k) { if (sy.pending[k]) return; var h = hash(snap[k]); if (st.h[k] !== h) { out[k] = { v: snap[k], at: now }; n++; } });
      Object.keys(st.h).forEach(function (k) { if (!(k in snap) && !sy.pending[k] && allowed(k)) { out[k] = { del: true, at: now }; n++; } });
      if (!n) return;
      return api('PUT', '/api/hub/sync', { dev: device(), keys: out }).then(function (p) {
        if (p.status === 401) { signedOut = true; return; }
        if (!p.ok) throw new Error((p.j && p.j.message) || 'HTTP ' + p.status);
        // st.rev stays at the pulled revision: another device may have written between our GET and PUT
        (p.data.applied || []).forEach(function (k) { if (out[k].del) delete st.h[k]; else st.h[k] = hash(out[k].v); });
        var cf = p.data.conflicts || [];
        if (cf.length) { cf.forEach(function (k) { if (!out[k].del) st.h[k] = hash(out[k].v); }); st.rev = 0; } // a newer value elsewhere wins: re-pull, it applies next round
        setSyncState(st);
      });
    }).then(function () { sy.err = null; sy.last = Date.now(); }, function (e) { sy.err = e && e.message; })
      .then(function () { sy.busy = false; sy.listeners.forEach(function (f) { try { f(); } catch (e) { /* noop */ } }); });
  }
  function schedSync(ms) { clearTimeout(sy.timer); sy.timer = setTimeout(function () { syncNow(); }, ms == null ? 2000 : ms); }

  // ------------------------------------------------------------------ settings modal section ("Khác → Cài đặt")
  function fmtT(ms) { return ms ? new Date(ms).toLocaleString(LANG === 'en' ? 'en-GB' : 'vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit' }) : '—'; }
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function labelOf(k) { return LABELS[k] || (DRAW_RE.test(k) ? T('Hình vẽ ', 'Drawings ') + k.slice(14) : k); }
  function mountSettings(host) {
    if (!host || host.dataset.mounted) return;
    host.dataset.mounted = '1';
    host.innerHTML = '<h3 class="hub-sec">' + esc(T('Đồng bộ', 'Sync')) + '</h3>' +
      '<div class="hub-row"><div><b data-sy-head>' + esc(T('Đồng bộ với tài khoản', 'Synced to your account')) + '</b><small data-sy-stat>…</small></div>' +
      '<button type="button" class="hub-btn" data-sy-now>' + esc(T('Đồng bộ ngay', 'Sync now')) + '</button></div>' +
      '<button type="button" class="hub-row hub-row-link" data-sy-hist><div><b>' + esc(T('Lịch sử phiên bản', 'Version history')) + '</b><small>' + esc(T('Mỗi mục giữ 20 bản gần nhất; khôi phục áp cho mọi thiết bị.', 'Each item keeps its last 20 versions; a restore applies to every device.')) + '</small></div></button>' +
      '<div data-sy-list hidden></div>';
    var stat = host.querySelector('[data-sy-stat]'), head = host.querySelector('[data-sy-head]'), list = host.querySelector('[data-sy-list]');
    function paint() {
      if (signedOut) { head.textContent = T('Chưa đăng nhập', 'Not signed in'); stat.textContent = T('Đăng nhập để đồng bộ cài đặt giữa các thiết bị.', 'Sign in to sync settings across devices.'); return; }
      head.textContent = '✅ ' + T('Đã đồng bộ với tài khoản của bạn', 'Synced to your account');
      stat.textContent = sy.busy ? T('Đang đồng bộ…', 'Syncing…') : sy.err ? T('Lỗi: ', 'Error: ') + sy.err : T('Lần cuối: ', 'Last: ') + fmtT(sy.last) + ' · ' + T('tự đồng bộ mỗi 30 giây', 'every 30 s automatically');
    }
    sy.listeners.push(paint); paint();
    host.querySelector('[data-sy-now]').addEventListener('click', function () { stat.textContent = T('Đang đồng bộ…', 'Syncing…'); syncNow().then(syncAlerts); });
    host.querySelector('[data-sy-hist]').addEventListener('click', function () {
      list.hidden = !list.hidden; if (list.hidden) return;
      list.innerHTML = '<p class="hub-nempty">…</p>';
      api('GET', '/api/hub/sync/versions').then(function (r) {
        if (!r.ok || !r.data) { list.innerHTML = '<p class="hub-nempty">' + esc(T('Không tải được lịch sử — thử lại sau.', 'Could not load the history — try again later.')) + '</p>'; return; }
        var by = {}; (r.data.versions || []).forEach(function (v) { (by[v.k] = by[v.k] || []).push(v); });
        var ks = Object.keys(by);
        list.innerHTML = ks.length ? ks.map(function (k) {
          return '<h4 class="hub-ngrp">' + esc(labelOf(k)) + '</h4><ul class="hub-nlist">' + by[k].slice(0, 20).map(function (v) {
            return '<li><small>' + esc(fmtT(v.at)) + '</small><span>' + (v.del ? esc(T('đã xoá', 'deleted')) : esc(Math.max(1, Math.round(v.size / 1024)) + ' KB')) + (v.dev ? ' · ' + esc(T('máy ', 'device ') + String(v.dev).slice(0, 6)) : '') + '</span><button type="button" class="hub-btn" data-sy-restore="' + v.id + '" data-k="' + esc(k) + '">' + esc(T('Khôi phục', 'Restore')) + '</button></li>';
          }).join('') + '</ul>';
        }).join('') : '<p class="hub-nempty">' + esc(T('Chưa có bản cũ nào. Mỗi mục giữ 20 bản gần nhất.', 'No older versions yet. Each item keeps its last 20.')) + '</p>';
      });
    });
    list.addEventListener('click', function (e) {
      var b = e.target.closest('[data-sy-restore]'); if (!b) return;
      if (!w.confirm(T('Khôi phục "' + labelOf(b.dataset.k) + '" về bản này? Bản hiện tại được giữ lại trong lịch sử.', 'Restore "' + labelOf(b.dataset.k) + '" to this version? The current one stays in the history.'))) return;
      api('POST', '/api/hub/sync/restore', { k: b.dataset.k, id: +b.dataset.syRestore }).then(function (r) {
        if (!r.ok) { w.alert(T('Không khôi phục được.', 'Could not restore.')); return; }
        var st = syncState(); delete st.h[b.dataset.k]; st.rev = 0; setSyncState(st); // pull the restored value
        syncNow({ boot: true }).then(function () { if (!w.__bcSyncReloading) { w.__bcSyncReloading = true; location.reload(); } });
      });
    });
  }

  // ------------------------------------------------------------------ boot + loops
  function onSwMessage(e) { if (e.data && e.data.bcAlertFired) { schedAlerts(1500); } }
  if ('serviceWorker' in navigator) { try { navigator.serviceWorker.addEventListener('message', onSwMessage); } catch (e) { /* noop */ } }
  function loop() {
    if (signedOut) return;
    if (!d.hidden) { syncNow(); schedAlerts(500); }
  }
  // start once the page knows who is signed in (site-auth.js caches /api/auth/me): signed out = no requests at all
  function whenSignedIn(cb) {
    var tries = 0;
    (function wait() {
      var A = w.BCTSiteAuth;
      if (A && A.user) { A.user().then(function (u) { if (u) cb(); else signedOut = true; }, function () { signedOut = true; }); return; }
      if (++tries < 50) setTimeout(wait, 100); else cb(); // no site-auth on this page: just try (a 401 stops the loops)
    })();
  }
  whenSignedIn(function () { syncNow({ boot: true }).then(function () { setTimeout(syncAlerts, 1500); }); });
  setInterval(loop, 30000);
  d.addEventListener('visibilitychange', function () { if (d.hidden) syncNow(); else loop(); });
  w.addEventListener('pagehide', function () { syncNow(); });
  w.addEventListener('storage', function (e) { if (e.key && allowed(e.key)) schedSync(3000); if (e.key === KEY_ALERTS) schedAlerts(); });
  // cheap local dirty check every 5 s (no network when nothing changed)
  setInterval(function () {
    if (signedOut || sy.busy || d.hidden) return;
    var st = syncState(); if (st.first) return;
    var snap = snapshot();
    var dirty = Object.keys(snap).some(function (k) { return !sy.pending[k] && st.h[k] !== hash(snap[k]); }) || Object.keys(st.h).some(function (k) { return !(k in snap) && !sy.pending[k]; });
    if (dirty) schedSync(1000);
  }, 5000);

  w.BCChartCloud = {
    ensurePush: ensurePush, disablePush: disablePush, currentSub: currentSub, readHistory: readHistory, device: device, pushSupported: pushSupported,
    alertsChanged: function () { if (!applying) schedAlerts(); }, syncAlerts: syncAlerts, linesFor: linesFor, moveServer: moveServer, delServer: delServer,
    syncNow: syncNow, mountSettings: mountSettings, prefs: function () { return api('GET', '/api/hub/push/prefs'); },
    get hubLines() { return hubLines; }, get state() { return { sync: syncState(), err: sy.err, last: sy.last, pending: Object.keys(sy.pending), signedOut: signedOut }; },
    _hash: hash, _stripChart: stripChart
  };
})();
