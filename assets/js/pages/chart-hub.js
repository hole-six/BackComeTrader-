/*! BackComTrader chart hub shell: bottom tab bar, "Khác" popover, module loader, overlays.
 *
 * ============================ MODULE CONTRACT (v1) ============================
 * Every hub tab other than "chart" is a module. A module is ONE script file
 *   /assets/js/pages/hub-<id>.js      (required; loaded lazily the first time its tab opens)
 * whose code calls, when it loads:
 *
 *   window.BCHub.register({
 *     id: '<id>',                  // signal | structure | analysis | news | training | quant | bds | wiki
 *     mount(el, ctx) { ... },      // el = empty <div class="hub-mod" data-mod="<id>">. Build your UI inside it.
 *                                  // May return a Promise (the skeleton stays until it settles).
 *     unmount() { ... },           // optional: stop timers / sockets / observers. The hub empties el afterwards.
 *     keepAlive: <bool>,           // optional. true = hidden/shown on tab switch (state survives);
 *                                  // false = unmount on leave, mount again on return. Default per tab:
 *                                  // signal, structure, analysis, training, quant, wiki keep alive; news, bds don't.
 *                                  // At most 7 hidden keep-alive modules (4 on iOS); the least recently used is unmounted.
 *     onShow(ctx) {}, onHide() {}, // optional, for keep-alive modules: called on every switch back / away, and when
 *                                  // the browser tab is hidden / shown. Pause live sockets in onHide.
 *     css: true | 'path' | [...],  // optional extra CSS, loaded BEFORE mount(). /assets/css/pages/hub-<id>.css is
 *                                  // loaded automatically when it exists at build time (no need to declare it).
 *   });
 *
 * If your script can run before chart-hub.js: (window.BCHubQueue = window.BCHubQueue || []).push(def)
 * The build (src/pages/chart/chart.mjs) lists which hub-<id>.js files exist; a tab whose file is missing
 * shows a "coming soon" placeholder and makes no request. /assets/js/pages/hub-data.js (shared public-data
 * adapter, window.BCHubData) is loaded before the first module mounts, when it exists.
 *
 * ctx (one object per mount):
 *   ctx.id, ctx.lang ('vi'|'en'), ctx.t(vi, en)   -> pick a string by language
 *   ctx.theme() 'dark'|'light';  ctx.onTheme(cb) -> unsubscribe
 *   ctx.params        URLSearchParams of this tab's query when mounted (deep link ?tab=<id>&k=v)
 *   ctx.param(k)      live read;  ctx.setParam(k, v|null) -> replaceState (kept per tab while you switch)
 *   ctx.store         localStorage scoped to "bc_hub_<id>_": get(k, fallback) / set(k, v) / del(k)  (JSON, never throws)
 *   ctx.sym()         current chart symbol (e.g. 'XAUUSD');  ctx.onSym(cb) -> unsubscribe
 *   ctx.openChart(sym, tf)   switch to the Chart tab and load that symbol / timeframe
 *   ctx.applyStrategy(code)  switch to the Chart tab and put a Quant strategy in the active pane's strategy slot
 *   ctx.go(tabId, params)    open another hub tab with query params
 *   ctx.isMobile()    true at <= 768 px
 *   ctx.active()      true while this module's tab is the visible one
 *   ctx.signal        AbortSignal, aborted on unmount (fetch / addEventListener)
 *   ctx.every(fn, ms, {visibleOnly = true})  interval paused while the page or this tab is hidden; auto-cleared
 *   ctx.onKey(fn)     keydown handler while this tab is active (document-level keys are NOT delivered to
 *                     document listeners while a module tab is open, so the chart's shortcuts stay quiet)
 *   ctx.toast(msg)    small status toast
 *   ctx.data          window.BCHubData (hub-data.js) or null;  ctx.chartData = window.BCChartData
 *   ctx.loadScript(src) / ctx.loadCss(href)  -> Promise (de-duplicated)
 *
 * Design: use the page tokens (--color-*, --space-*, --radius-*, --font-*); light theme is html[data-theme=light].
 * Prefix your classes with your module id (.sig-*, .ms-*, .ana-*, ...). Desktop + 390 px, VI + EN.
 * Data only from public keyless sources (chart-data.js / hub-data.js). Never call the reference product's backend.
 * ==============================================================================
 */
(function () {
  'use strict';
  var TABS = [
    { id: 'chart', vi: 'Chart', en: 'Chart' },
    { id: 'signal', vi: 'Signal', en: 'Signal' },
    { id: 'structure', vi: 'Market Structure', en: 'Market Structure', short: 'Structure' },
    { id: 'analysis', vi: 'Phân tích', en: 'Analysis' },
    { id: 'news', vi: 'News', en: 'News' },
    { id: 'training', vi: 'Training', en: 'Training' },
    { id: 'quant', vi: 'Quant', en: 'Quant', mobileInMore: true }
  ];
  var MORE = [
    { id: 'install', vi: 'Cài đặt app', en: 'Install app', kind: 'install' },
    { id: 'quant', vi: 'Quant', en: 'Quant', kind: 'tab', mobileOnly: true },
    { id: 'bds', vi: 'BĐS', en: 'Real estate', kind: 'tab' },
    { id: 'wiki', vi: 'Wiki', en: 'Wiki', kind: 'tab' },
    { id: 'blog', vi: 'Blog', en: 'Blog', kind: 'link', href: '/{lang}/library' },
    { id: 'notify', vi: 'Bật thông báo', en: 'Turn on alerts', kind: 'action' },
    { id: 'settings', vi: 'Cài đặt', en: 'Settings', kind: 'action' }
  ];
  var MODULES = ['signal', 'structure', 'analysis', 'news', 'training', 'quant', 'bds', 'wiki'];
  var KEEP_ALIVE = { signal: 1, structure: 1, analysis: 1, training: 1, quant: 1, wiki: 1 };
  var ALIAS = { signals: 'signal', gex: 'structure', 'market-structure': 'structure', phantich: 'analysis', phantichcoban: 'analysis', replay: 'training', library: 'blog', alerts: 'notify', notifications: 'notify' };

  var registry = {};
  var BCHub = window.BCHub = window.BCHub || {};
  BCHub.version = 1;
  BCHub.TABS = TABS;
  BCHub.MORE = MORE;
  BCHub.MODULES = MODULES;
  BCHub.register = function (def) {
    if (!def || typeof def.id !== 'string' || typeof def.mount !== 'function') { console.warn('[BCHub] module ignored: needs {id, mount}', def); return; }
    registry[def.id] = def;
    if (typeof BCHub._onRegister === 'function') BCHub._onRegister(def.id);
  };
  BCHub.registered = function (id) { return !!registry[id]; };

  // ---- virtual table body (owner 2026-12-04 "big lists are laggy"): a long <tbody> keeps only the rows near the visible
  // part of its scroll container in the DOM, between spacer rows that stand in for the rest, so a 2 000-row screener
  // costs ~60 rows. Bodies with ≤ opts.threshold rows (default 100) are rendered whole, exactly as before.
  //   var v = BCHub.vrows(tbody, { cols: 11, html: function (i) { return '<tr>…</tr>'; }, onEnd: fn, rowH: 40 });
  //   v.update(count[, toTop])  re-render (new rows / order); v.append(count) rows added at the end; v.refresh() after a
  //   layout change; v.destroy()
  // onEnd fires when the rendered window reaches the last row (or the bottom of a short body comes near the viewport):
  // infinite loading of the next page. While scrolling, every live body first measures (one layout for all of them),
  // then writes, and only the rows entering / leaving the window are added / removed (no full re-render per frame).
  var VR_LIVE = [], vrRaf = 0;
  function vrFrame() {
    vrRaf = 0;
    var plans = VR_LIVE.slice().map(function (x) { return [x, x.plan()]; });
    plans.forEach(function (p) { if (p[1]) p[0].apply(p[1]); });
  }
  function vrSchedule() { if (!vrRaf) vrRaf = requestAnimationFrame(vrFrame); }
  BCHub.vrows = function (tbody, o) {
    o = o || {};
    var TH = o.threshold == null ? 100 : o.threshold, OV = o.overscan || 30, MARGIN = 8;
    var count = 0, rowH = o.rowH || 34, first = -1, last = -1, clips = null, dead = false, endAt = -1, padded = false;
    // the top spacer is two rows (the second 0 px high) so :nth-child(even) striping keeps its parity (windows start on even rows)
    function pad(h) { return '<tr class="hub-vpad" aria-hidden="true" style="background:transparent;cursor:default"><td colspan="' + (o.cols || 1) + '" style="height:' + Math.round(h) + 'px;padding:0;border:0;background:transparent"></td></tr>'; }
    function rows(a, b) { var h = []; for (var j = a; j < b; j++) h.push(o.html(j)); return h.join(''); }
    function clipAncestors() {
      var out = [];
      for (var n = tbody.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
        var cs = getComputedStyle(n); if (cs.overflowY !== 'visible' || cs.overflowX !== 'visible') out.push(n);
      }
      return out;
    }
    function view() {
      if (!clips) clips = clipAncestors();
      var top = 0, bot = window.innerHeight || 800;
      for (var k = 0; k < clips.length; k++) { var r = clips[k].getBoundingClientRect(); if (r.top > top) top = r.top; if (r.bottom < bot) bot = r.bottom; }
      return [top, bot];
    }
    // read phase: the window [a, b) the body should show now (null = nothing to change)
    function plan(force) {
      if (dead) return null;
      if (!tbody.isConnected) { destroy(); return null; }
      var v = view(), tb = tbody.getBoundingClientRect();
      if (count <= TH) {
        var near = o.onEnd && endAt !== count && count && (tb.height || tb.width) && tb.bottom - v[1] < 600;
        return force || first !== 0 || last !== count || near ? { small: true, near: near, force: force } : null;
      }
      if (!tb.height && !tb.width && first >= 0 && !force) return null; // hidden (display:none): keep what is there
      // row height from what is rendered (rows wrap on phones)
      if (padded && last > first) {
        var fr = tbody.children[2], lr = tbody.lastElementChild && tbody.lastElementChild.previousElementSibling;
        if (fr && lr && fr !== lr.nextElementSibling) { var hh = (lr.getBoundingClientRect().bottom - fr.getBoundingClientRect().top) / (last - first); if (hh > 8) rowH = hh; }
      }
      var top = Math.floor((v[0] - tb.top) / rowH), bot = Math.ceil((v[1] - tb.top) / rowH);
      // hysteresis: keep the window while it still covers the visible rows + MARGIN; every change re-lays out the whole
      // table, so the window moves in big steps (re-centred with OV rows on each side), not row by row
      if (!force && padded && last > first && first <= Math.max(0, top - MARGIN) && last >= Math.min(count, Math.max(0, bot) + MARGIN)) return null;
      var a = top - OV, b = bot + OV;
      a = Math.max(0, Math.min(count, a)); b = Math.max(a, Math.min(count, b));
      if (b - a < OV) { if (a > 0) a = Math.max(0, b - OV); else b = Math.min(count, OV); } // scrolled past / still below: keep a few rows
      a -= a % 2; // even start: the striping parity (see pad)
      return force || a !== first || b !== last ? { a: a, b: b, force: force } : null;
    }
    // write phase
    function apply(p) {
      if (dead) return;
      if (p.small) {
        if (p.append && !padded && first === 0 && last >= 0 && last < count && tbody.children.length === last) { tbody.insertAdjacentHTML('beforeend', rows(last, count)); last = count; }
        else if (p.force || first !== 0 || last !== count) { tbody.innerHTML = rows(0, count); first = 0; last = count; padded = false; }
        if (p.near) { endAt = count; o.onEnd(); }
        return;
      }
      var a = p.a, b = p.b;
      if (!padded || p.force || b <= first || a >= last) {
        tbody.innerHTML = pad(a * rowH) + pad(0) + rows(a, b) + pad((count - b) * rowH); padded = true;
      } else {
        var bot = tbody.lastElementChild, k;
        if (a > first) for (k = first; k < a; k++) tbody.removeChild(tbody.children[2]);
        else if (a < first) tbody.children[1].insertAdjacentHTML('afterend', rows(a, first));
        if (b < last) for (k = b; k < last; k++) tbody.removeChild(bot.previousElementSibling);
        else if (b > last) bot.insertAdjacentHTML('beforebegin', rows(last, b));
        tbody.firstElementChild.firstElementChild.style.height = Math.round(a * rowH) + 'px';
        bot.firstElementChild.style.height = Math.round((count - b) * rowH) + 'px';
      }
      first = a; last = b;
      if (o.onEnd && b >= count && endAt !== count) { endAt = count; o.onEnd(); }
    }
    function destroy() { dead = true; var i = VR_LIVE.indexOf(self); if (i >= 0) VR_LIVE.splice(i, 1); if (!VR_LIVE.length) { document.removeEventListener('scroll', vrSchedule, true); window.removeEventListener('resize', vrSchedule); } }
    var self = { plan: function () { return plan(false); }, apply: apply };
    if (!VR_LIVE.length) { document.addEventListener('scroll', vrSchedule, { capture: true, passive: true }); window.addEventListener('resize', vrSchedule, { passive: true }); }
    VR_LIVE.push(self);
    function now(force) { var p = plan(force); if (p) apply(p); }
    return {
      update: function (n, toTop) { count = n; endAt = -1; if (toTop) first = last = -1; now(true); },
      // rows were added at the end (next page): only the new rows / the bottom spacer change
      append: function (n) {
        count = n; endAt = -1; var p = plan(false);
        if (p) { p.append = true; apply(p); } else if (padded && tbody.lastElementChild) tbody.lastElementChild.firstElementChild.style.height = Math.round((count - last) * rowH) + 'px';
      },
      refresh: function () { clips = null; now(true); },
      destroy: destroy,
      range: function () { return [first, last]; },
    };
  };
  var q0 = window.BCHubQueue;
  if (Array.isArray(q0)) q0.splice(0).forEach(BCHub.register);
  window.BCHubQueue = { push: BCHub.register };

  // ------------------------------------------------------------------ shell
  var d = document, w = window, de = d.documentElement;
  var bar = d.getElementById('hub-bar');
  if (!bar) return; // contract only (page without the hub)
  var app = d.getElementById('main');
  var host = d.getElementById('hub-host');
  var pop = d.getElementById('hub-pop');
  var scrim = d.getElementById('hub-scrim');
  var moreBtn = d.getElementById('hub-tab-more');
  var backBtn = d.getElementById('hub-back');
  var tablist = bar.querySelector('[role=tablist]');
  var LANG = (app && app.dataset.lang) || de.lang || 'vi';
  var tt = function (vi, en) { return LANG === 'en' ? en : vi; };
  var BUILT = (bar.dataset.mods || '').split(',').filter(Boolean);
  var BUILT_CSS = (bar.dataset.css || '').split(',').filter(Boolean);
  var HAS_DATA = bar.dataset.hubdata === '1';
  var V = bar.dataset.v ? '?v=' + bar.dataset.v : '';
  // account cloud: background alerts (Web Push) + settings sync for the signed-in user (assets/js/pages/chart-cloud.js)
  if (!w.BCChartCloud) { var cloudJs = d.createElement('script'); cloudJs.src = '/assets/js/pages/chart-cloud.js' + V; d.head.appendChild(cloudJs); }
  w.__bcBootUrl = location.href; // chart.js strips one-shot params (?sym, ?wl, …); a sync reload restores them
  // first visit of this browser (no sync state yet): adopt the account's chart settings BEFORE chart.js reads them, with
  // one request, so a new device opens with the user's layouts / watchlists / drawings and share-link params still apply
  (function () {
    try {
      if (localStorage.getItem('bc_sync_acct_v1')) return;
      var x = new XMLHttpRequest(); x.open('GET', '/api/hub/sync?since=0', false); x.setRequestHeader('Accept', 'application/json'); x.send();
      if (x.status !== 200) return;
      var data = JSON.parse(x.responseText).data || {}, keys = data.keys || {};
      Object.keys(keys).forEach(function (k) { if (!/^bc[-_]/.test(k)) return; if (keys[k].del) localStorage.removeItem(k); else if (typeof keys[k].v === 'string') { localStorage.setItem(k, keys[k].v); if (k === 'bc-theme' && /^(light|dark)$/.test(keys[k].v)) de.setAttribute('data-theme', keys[k].v); } });
      w.__bcSyncBoot = data; // chart-cloud.js records the revision and the hashes
    } catch (e) { /* storage blocked / offline: chart-cloud.js syncs later */ }
  })();
  var mq = w.matchMedia ? w.matchMedia('(max-width: 768px)') : { matches: false, addListener: function () {} };
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var KA_CAP = IOS ? 4 : 7;
  var LS_TAB = 'bc_hub_tab';
  var LS_NOTIF = 'bc_hub_notif_v1';
  var LS_HIST = 'bc_hub_notif_hist';

  var ls = {
    get: function (k, f) { try { var v = localStorage.getItem(k); return v == null ? f : JSON.parse(v); } catch (e) { return f; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
    raw: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    rawSet: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* noop */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* noop */ } }
  };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var isMain = function (id) { return TABS.some(function (t) { return t.id === id; }); };
  var isTab = function (id) { return id === 'chart' || MODULES.indexOf(id) >= 0; };
  var norm = function (id) { id = String(id || '').toLowerCase().trim(); return ALIAS[id] || id; };
  var label = function (id) {
    var t = TABS.concat(MORE).filter(function (x) { return x.id === id; })[0];
    return t ? (LANG === 'en' ? t.en : t.vi) : id;
  };

  // ---- deep link stash: runs BEFORE chart.js (script order), so ?tab=signal&sym=btc keeps its sym for the
  // module instead of the chart consuming it as its own one-shot ?sym=.
  var tabQs = {};
  var qs0 = new URLSearchParams(location.search);
  var bootTab = norm(qs0.get('tab'));
  var bootAction = null;
  if (bootTab === 'notify' || bootTab === 'settings') { bootAction = bootTab; bootTab = ''; }
  if (bootTab === 'blog') { try { location.replace('/' + LANG + '/library'); } catch (e) { /* noop */ } bootTab = ''; }
  if (bootTab && !isTab(bootTab)) bootTab = '';
  if (bootTab && bootTab !== 'chart') {
    var rest = new URLSearchParams(location.search); rest.delete('tab');
    tabQs[bootTab] = rest.toString();
    try { history.replaceState(history.state, '', location.pathname + '?tab=' + bootTab + location.hash); } catch (e) { /* noop */ }
    // a ?tab=<module> link: fetch the module's script + CSS now, in parallel with the chart's own scripts, instead of
    // after DOMContentLoaded (boot) — the tab's first rows arrive one round trip + one download earlier on phones
    if (BUILT.indexOf(bootTab) >= 0) {
      [['script', '/assets/js/pages/hub-' + bootTab + '.js' + V]].concat(BUILT_CSS.indexOf(bootTab) >= 0 ? [['style', '/assets/css/pages/hub-' + bootTab + '.css' + V]] : []).forEach(function (x) {
        var l = d.createElement('link'); l.rel = 'preload'; l.as = x[0]; l.href = x[1]; d.head.appendChild(l);
      });
    }
  }

  // ---- state
  var active = null;
  var recs = {};          // id -> {el, def, ctx, mounted, loading, hiddenAt}
  var kaOrder = [];       // keep-alive LRU, most recent last
  var seq = 0, curIdx = 0;
  var overlayStack = [];  // [{el, hide}]
  var loaded = {};        // url -> Promise

  function loadScript(src) {
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise(function (res, rej) {
      var s = d.createElement('script'); s.src = src; s.async = true;
      s.onload = function () { res(); };
      s.onerror = function () { delete loaded[src]; s.remove(); rej(new Error('load ' + src)); };
      d.head.appendChild(s);
    });
    return loaded[src];
  }
  function loadCss(href) {
    if (loaded[href]) return loaded[href];
    loaded[href] = new Promise(function (res) {
      var l = d.createElement('link'); l.rel = 'stylesheet'; l.href = href;
      l.onload = function () { res(); }; l.onerror = function () { res(); };
      d.head.appendChild(l);
    });
    return loaded[href];
  }

  // ---- theme + symbol subscriptions (shared)
  var themeSubs = [], symSubs = [];
  var theme = function () { return de.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; };
  new MutationObserver(function () { var t = theme(); themeSubs.slice().forEach(function (f) { try { f(t); } catch (e) { console.error(e); } }); syncSettings(); })
    .observe(de, { attributes: true, attributeFilter: ['data-theme'] });
  function chartSym() { try { return w.BCChart && w.BCChart.layout ? w.BCChart.layout.sym : 'XAUUSD'; } catch (e) { return 'XAUUSD'; } }
  var symEl = d.getElementById('ch-sym-name');
  if (symEl) {
    var lastSym = null;
    new MutationObserver(function () { var s = chartSym(); if (s === lastSym) return; lastSym = s; symSubs.slice().forEach(function (f) { try { f(s); } catch (e) { console.error(e); } }); })
      .observe(symEl, { childList: true, characterData: true, subtree: true });
  }
  function setTheme(t) {
    if (w.BC && typeof w.BC.setTheme === 'function') w.BC.setTheme(t);
    else { de.setAttribute('data-theme', t); ls.rawSet('bc-theme', t); }
  }

  // ---- toast
  var toastEl = null, toastT = 0;
  function toast(msg, ms) {
    if (!toastEl) { toastEl = d.createElement('div'); toastEl.className = 'hub-toast'; toastEl.setAttribute('role', 'status'); d.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('is-in');
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('is-in'); }, ms || 2600);
  }

  // ---- chart pause / resume (the chart is the "pausable" tab: its live feed stops while hidden)
  function pauseChart() { BCHub.chartPaused = true; try { (w.BCChart.panes || []).forEach(function (p) { if (p) p.stopLive(); }); } catch (e) { /* chart not booted */ } }
  function resumeChart() {
    BCHub.chartPaused = false;
    try { (w.BCChart.panes || []).forEach(function (p) { if (p) p.startLive(); }); } catch (e) { /* noop */ }
    w.dispatchEvent(new Event('resize'));
  }
  // a pane that finishes loading restarts its own feed; keep it stopped while a module tab is open
  setInterval(function () { if (active && active !== 'chart' && !d.hidden) pauseChart(); }, 4000);

  // ---- URL helpers
  function addrFor(id) {
    if (id === 'chart') return location.pathname + location.hash;
    var extra = tabQs[id] ? '&' + tabQs[id] : '';
    return location.pathname + '?tab=' + id + extra;
  }
  function currentRest() { var p = new URLSearchParams(location.search); p.delete('tab'); return p.toString(); }

  // ---- buttons
  function tabButtons() { return Array.prototype.slice.call(tablist.querySelectorAll('[role=tab]')); }
  function visibleTabs() { return tabButtons().filter(function (b) { return b.offsetParent !== null; }); }
  function syncButtons() {
    tabButtons().forEach(function (b) {
      var on = b.dataset.tab === active;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var vis = visibleTabs();
    var cur = vis.filter(function (b) { return b.dataset.tab === active; })[0] || vis[0];
    tabButtons().forEach(function (b) { b.tabIndex = b === cur ? 0 : -1; });
    var inMore = active && (!isMain(active) || (active === 'quant' && mq.matches));
    moreBtn.classList.toggle('is-on', !!inMore);
    pop.querySelectorAll('[data-go]').forEach(function (a) { a.classList.toggle('is-on', a.dataset.go === active); if (a.dataset.go === active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }
  function syncBack() { if (backBtn) backBtn.hidden = !(curIdx > 0); }

  // ---- activation
  function activate(id, opts) {
    opts = opts || {};
    id = norm(id);
    if (!isTab(id)) return;
    if (id === active && !opts.force) { syncBack(); return; }
    var prev = active;
    if (prev && prev !== 'chart') { tabQs[prev] = currentRest(); leave(prev); }
    active = id;
    BCHub.active = id;
    if (app) app.dataset.hubTab = id;
    d.body.classList.toggle('hub-mod-on', id !== 'chart');
    if (id === 'chart') { host.hidden = true; if (prev && prev !== 'chart') resumeChart(); }
    else {
      host.hidden = false;
      host.setAttribute('aria-labelledby', 'hub-tab-' + (isMain(id) ? id : 'more'));
      if (prev === 'chart' || prev === null) pauseChart();
      enter(id);
    }
    if (isMain(id)) ls.rawSet(LS_TAB, id);
    syncButtons();
    if (!opts.noHistory) pushHistory(id, prev);
    syncBack();
    try { w.dispatchEvent(new CustomEvent('bchub:tab', { detail: { id: id, prev: prev } })); } catch (e) { /* noop */ }
  }
  function pushHistory(id, prev) {
    var st = { hubTab: id, idx: curIdx };
    // first activation (boot, a timer that can run before chart.js has executed on a slow network): the chart tab keeps
    // its own one-shot query (?sym=&tf=, ?wl=, ?chart2= …) for chart.js, which strips it after reading
    if (prev === null) { var keep = id === 'chart' ? currentRest() : ''; try { history.replaceState(st, '', keep ? location.pathname + '?' + keep + location.hash : addrFor(id)); } catch (e) { /* noop */ } return; }
    st.idx = curIdx = ++seq;
    try { history.pushState(st, '', addrFor(id)); } catch (e) { /* noop */ }
  }
  w.addEventListener('popstate', function (e) {
    var top = overlayStack.pop();
    if (top) { top.hide(); return; }
    var s = e.state;
    if (s && s.hubTab) {
      curIdx = s.idx || 0;
      var id = norm(s.hubTab);
      if (id !== 'chart') tabQs[id] = currentRest();
      activate(id, { noHistory: true });
      syncBack();
    } else if (active !== 'chart') { curIdx = 0; activate('chart', { noHistory: true }); }
  });

  function rec(id) {
    if (!recs[id]) {
      var el = d.createElement('div');
      el.className = 'hub-mod'; el.dataset.mod = id; el.hidden = true;
      host.appendChild(el);
      recs[id] = { id: id, el: el, def: null, ctx: null, mounted: false, loading: null };
    }
    return recs[id];
  }
  function leave(id) {
    var r = recs[id]; if (!r) return;
    if (!r.mounted) { r.el.hidden = true; return; }
    // onHide / unmount run BEFORE the element is hidden, so a module can dispose its canvases (lightweight-charts)
    // before a zero-size resize is queued for them.
    var def = r.def, ka = def && (def.keepAlive != null ? def.keepAlive : KEEP_ALIVE[id]);
    if (ka) {
      r.hiddenAt = Date.now();
      if (def.onHide) { try { def.onHide(); } catch (e) { console.error('[BCHub]', id, e); } }
      r.el.hidden = true;
      var i = kaOrder.indexOf(id); if (i >= 0) kaOrder.splice(i, 1); kaOrder.push(id);
      evict();
    } else { unmount(r); r.el.hidden = true; }
  }
  function evict() {
    var hidden = kaOrder.filter(function (k) { return k !== active && recs[k] && recs[k].mounted; });
    while (hidden.length > KA_CAP) { var k = hidden.shift(); kaOrder.splice(kaOrder.indexOf(k), 1); unmount(recs[k]); }
  }
  function unmount(r) {
    if (!r || !r.mounted) return;
    try { if (r.def && r.def.unmount) r.def.unmount(); } catch (e) { console.error('[BCHub] unmount', r.id, e); }
    if (r.ctx) r.ctx._dispose();
    r.ctx = null; r.mounted = false; r.el.innerHTML = '';
    var i = kaOrder.indexOf(r.id); if (i >= 0) kaOrder.splice(i, 1);
  }
  function enter(id) {
    var r = rec(id);
    Object.keys(recs).forEach(function (k) { if (k !== id) recs[k].el.hidden = true; });
    r.el.hidden = false;
    if (id === 'signal') {
      if (r.accessPending) return;
      if (!r.mounted) skeleton(r);
      else r.el.hidden = true;
      r.accessPending = true;
      fetch('/api/auth/resource', { credentials: 'same-origin', cache: 'no-store' }).then(function (res) {
        if (active !== id) return;
        r.el.hidden = false;
        if (res.status === 204) { enterModule(r); return; }
        if (r.mounted) unmount(r);
        if (res.status !== 401 && res.status !== 403) throw new Error(tt('Chưa kiểm tra được quyền truy cập Signal.', 'Could not verify Signal access.'));
        var app = /^\/vi\//.test(location.pathname) ? '/vi/app' : '/app';
        var signedIn = res.status === 403;
        var href = signedIn ? app + '/bot-ea#check-account' : app + '/login?callbackUrl=' + encodeURIComponent(location.pathname + location.search);
        var cta = signedIn ? tt('Kiểm tra tài khoản sàn', 'Check linked account') : tt('Đăng nhập', 'Sign in');
        r.el.classList.add('is-ph');
        r.el.innerHTML = stateHtml(id, 'Signal', tt('Mở Signal sau khi tài khoản sàn liên kết hoặc đăng ký IB được duyệt.', 'Signal becomes available after your linked broker account or IB registration is approved.'), '<a class="hub-btn is-pri" href="' + esc(href) + '">' + esc(cta) + '</a>');
      }).catch(function (err) {
        if (active === id) { r.el.hidden = false; if (r.mounted) unmount(r); errorState(r, err); }
      }).finally(function () { r.accessPending = false; });
      return;
    }
    enterModule(r);
  }
  function enterModule(r) {
    var id = r.id;
    if (r.mounted) {
      var i = kaOrder.indexOf(id); if (i >= 0) kaOrder.splice(i, 1); kaOrder.push(id);
      if (r.def.onShow) { try { r.def.onShow(r.ctx); } catch (e) { console.error('[BCHub]', id, e); } }
      return;
    }
    if (!registry[id] && BUILT.indexOf(id) < 0) { placeholder(r); return; }
    skeleton(r);
    var p = registry[id] ? Promise.resolve() : (r.loading || (r.loading = loadScript('/assets/js/pages/hub-' + id + '.js' + V)));
    var pd = HAS_DATA && !w.BCHubData ? loadScript('/assets/js/pages/hub-data.js' + V).catch(function () { /* optional */ }) : Promise.resolve();
    Promise.all([p, pd]).then(function () {
      r.loading = null;
      if (!registry[id]) throw new Error('hub-' + id + '.js did not call BCHub.register({id:"' + id + '"})');
      return mount(r);
    }).catch(function (err) {
      r.loading = null;
      console.error('[BCHub]', err);
      if (active === id) errorState(r, err);
    });
  }
  function mount(r) {
    var def = registry[r.id]; r.def = def;
    var own = '/assets/css/pages/hub-' + r.id + '.css' + V;
    var css = def.css === true || BUILT_CSS.indexOf(r.id) >= 0 ? [own] : [];
    if (def.css && def.css !== true) css = css.concat(def.css);
    return Promise.all(css.map(loadCss)).then(function () {
      if (r.mounted) return;
      var ctx = makeCtx(r.id);
      r.ctx = ctx; r.mounted = true;
      r.el.innerHTML = ''; r.el.classList.remove('is-ph');
      var out;
      try { out = def.mount(r.el, ctx); } catch (e) { r.mounted = false; ctx._dispose(); throw e; }
      if (active !== r.id && def.onHide) { try { def.onHide(); } catch (e) { /* noop */ } }
      return out;
    });
  }
  var MUSE = { signal: 'fear-greed', structure: 'chart-tool', analysis: 'compare', news: 'announcement', training: 'academy', quant: 'calculator', bds: 'partner', wiki: 'library' };
  function stateHtml(id, title, body, extra) {
    return '<div class="hub-state"><img src="/assets/img/icons3d/bc-ic-' + (MUSE[id] || 'chart-tool') + '-256.webp" alt="" width="96" height="96" loading="lazy">' +
      '<h2>' + esc(title) + '</h2><p>' + esc(body) + '</p><div class="hub-state-act">' + (extra || '') +
      '<button type="button" class="hub-btn" data-hub-go="chart">' + esc(tt('Về Chart', 'Back to Chart')) + '</button></div></div>';
  }
  function placeholder(r) {
    r.el.classList.add('is-ph');
    r.el.innerHTML = stateHtml(r.id, label(r.id), tt('Công cụ này đang được xây dựng và sẽ có mặt ở đây sớm.', 'This tool is being built and will appear here soon.'));
  }
  function skeleton(r) {
    r.el.classList.add('is-ph');
    r.el.innerHTML = '<div class="hub-skel" aria-busy="true" aria-label="' + esc(tt('Đang tải', 'Loading')) + '"><i></i><i></i><i></i><i></i><i></i></div>';
  }
  function errorState(r, err) {
    r.el.classList.add('is-ph');
    r.el.innerHTML = stateHtml(r.id, tt('Không tải được ', 'Could not load ') + label(r.id), (err && err.message) || '',
      '<button type="button" class="hub-btn is-pri" data-hub-retry="' + r.id + '">' + esc(tt('Thử lại', 'Retry')) + '</button>');
  }
  host.addEventListener('click', function (e) {
    var g = e.target.closest('[data-hub-go]'); if (g) { activate(g.dataset.hubGo); return; }
    var rt = e.target.closest('[data-hub-retry]'); if (rt) { var r = recs[rt.dataset.hubRetry]; if (r) { r.mounted = false; enter(r.id); } }
  });
  BCHub._onRegister = function (id) {
    var r = recs[id];
    if (r && active === id && !r.mounted && !r.loading) enter(id);
  };

  // ---- ctx
  var keySubs = {};
  function makeCtx(id) {
    var ac = typeof AbortController === 'function' ? new AbortController() : { signal: undefined, abort: function () {} };
    var timers = [], unsubs = [];
    var prefix = 'bc_hub_' + id + '_';
    var sub = function (list, cb) { list.push(cb); var off = function () { var i = list.indexOf(cb); if (i >= 0) list.splice(i, 1); }; unsubs.push(off); return off; };
    var ctx = {
      id: id, lang: LANG, t: tt, theme: theme,
      onTheme: function (cb) { return sub(themeSubs, cb); },
      params: new URLSearchParams(tabQs[id] || ''),
      param: function (k) { return active === id ? new URLSearchParams(location.search).get(k) : new URLSearchParams(tabQs[id] || '').get(k); },
      setParam: function (k, v) {
        var p = new URLSearchParams(active === id ? currentRest() : (tabQs[id] || ''));
        if (v == null || v === '') p.delete(k); else p.set(k, String(v));
        tabQs[id] = p.toString();
        if (active === id) { try { history.replaceState(history.state, '', addrFor(id)); } catch (e) { /* noop */ } }
      },
      store: {
        get: function (k, f) { return ls.get(prefix + k, f); },
        set: function (k, v) { ls.set(prefix + k, v); },
        del: function (k) { ls.del(prefix + k); }
      },
      sym: chartSym,
      onSym: function (cb) { return sub(symSubs, cb); },
      openChart: function (sym, tf) {
        activate('chart');
        try { if (sym) w.BCChart.setSymbol(sym); if (tf) w.BCChart.setTf(tf); } catch (e) { console.error(e); }
      },
      // Quant "Apply to Chart": switch to the Chart tab and put the strategy in the active pane's strategy slot
      applyStrategy: function (code) {
        activate('chart');
        try { return !!(w.BCChart && w.BCChart.applyStrategy && w.BCChart.applyStrategy(code)); } catch (e) { console.error(e); return false; }
      },
      go: function (tab, params) {
        tab = norm(tab);
        if (params) { var p = new URLSearchParams(); Object.keys(params).forEach(function (k) { if (params[k] != null) p.set(k, params[k]); }); tabQs[tab] = p.toString(); }
        if (tab === active && params) { try { history.replaceState(history.state, '', addrFor(tab)); } catch (e) { /* noop */ } }
        activate(tab);
      },
      isMobile: function () { return mq.matches; },
      active: function () { return active === id && !d.hidden; },
      signal: ac.signal,
      every: function (fn, ms, o) {
        var vis = !o || o.visibleOnly !== false;
        var h = setInterval(function () { if (vis && (d.hidden || active !== id)) return; try { fn(); } catch (e) { console.error('[BCHub]', id, e); } }, ms);
        timers.push(h); return h;
      },
      onKey: function (cb) { keySubs[id] = keySubs[id] || []; return sub(keySubs[id], cb); },
      toast: toast,
      get data() { return w.BCHubData || null; },
      get chartData() { return w.BCChartData || null; },
      loadScript: loadScript, loadCss: loadCss,
      _dispose: function () { try { ac.abort(); } catch (e) { /* noop */ } timers.forEach(clearInterval); unsubs.slice().forEach(function (f) { f(); }); timers = []; unsubs = []; }
    };
    return ctx;
  }

  // ---- tab bar events
  tablist.addEventListener('click', function (e) {
    var b = e.target.closest('[role=tab]'); if (!b) return;
    var id = b.dataset.tab;
    closePop();
    activate(id);
    if (e.detail > 0) { // pointer: hand the keyboard to the tool (chart keys / module), like the reference
      if (id === 'chart') b.blur(); else { try { host.focus({ preventScroll: true }); } catch (x) { host.focus(); } }
    }
  });
  tablist.addEventListener('keydown', function (e) {
    var k = e.key;
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(k) < 0) return;
    var vis = visibleTabs(); var i = vis.indexOf(d.activeElement); if (i < 0) return;
    e.preventDefault(); e.stopPropagation();
    var n = k === 'Home' ? 0 : k === 'End' ? vis.length - 1 : (i + (k === 'ArrowRight' ? 1 : -1) + vis.length) % vis.length;
    vis.forEach(function (b, j) { b.tabIndex = j === n ? 0 : -1; });
    vis[n].focus();
  });
  if (backBtn) backBtn.addEventListener('click', function () { history.back(); });

  // ---- "Khác" popover
  function popItems() { return Array.prototype.slice.call(pop.querySelectorAll('[role=menuitem]')).filter(function (a) { return !a.hidden && a.offsetParent !== null; }); }
  function openPop(focusFirst) {
    renderNotifItem();
    pop.hidden = false; scrim.hidden = false;
    moreBtn.setAttribute('aria-expanded', 'true');
    if (focusFirst) { var it = popItems(); if (it[0]) it[0].focus(); }
  }
  function closePop(refocus) {
    if (pop.hidden) return;
    pop.hidden = true; scrim.hidden = true;
    moreBtn.setAttribute('aria-expanded', 'false');
    if (refocus) moreBtn.focus();
  }
  moreBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    if (pop.hidden) openPop(e.detail === 0); else closePop();
  });
  moreBtn.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); openPop(true); }
  });
  scrim.addEventListener('click', function () { closePop(); });
  pop.addEventListener('keydown', function (e) {
    var it = popItems(), i = it.indexOf(d.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(true); return; }
    if (e.key === 'Tab') { closePop(); return; }
    var n = null;
    if (e.key === 'ArrowDown') n = (i + 1) % it.length;
    else if (e.key === 'ArrowUp') n = (i - 1 + it.length) % it.length;
    else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = it.length - 1;
    if (n != null) { e.preventDefault(); e.stopPropagation(); it[n].focus(); }
  });
  pop.addEventListener('click', function (e) {
    var a = e.target.closest('[data-go]'); if (!a) return;
    var go = a.dataset.go;
    if (go === 'blog') { closePop(); return; } // plain link to /library
    e.preventDefault();
    closePop();
    if (go === 'install') { promptInstall(); return; }
    if (go === 'notify') { onNotifClick(); return; }
    if (go === 'settings') { openSettings(); return; }
    activate(go);
    if (e.detail > 0) { try { host.focus({ preventScroll: true }); } catch (x) { host.focus(); } } else host.focus();
  });

  // ---- PWA install row (only when the browser offers it)
  var deferredInstall = null;
  var installRow = pop.querySelector('[data-go=install]');
  w.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstall = e; if (installRow) installRow.hidden = false; });
  w.addEventListener('appinstalled', function () { deferredInstall = null; if (installRow) installRow.hidden = true; });
  function promptInstall() {
    if (!deferredInstall) return;
    try { deferredInstall.prompt(); } catch (e) { /* noop */ }
    deferredInstall = null; if (installRow) installRow.hidden = true;
  }

  // ---- keyboard routing: while a module tab (or a hub overlay) is open, the chart's document-level shortcuts
  // must not fire. html is the last element before document in the bubble path, so stopping there keeps every
  // listener inside the module working and silences the chart's document listener.
  de.addEventListener('keydown', function (e) {
    if (overlayStack.length) {
      if (e.key === 'Escape') { e.preventDefault(); history.back(); }
      else if (e.key === 'Tab') trapFocus(e);
      e.stopPropagation(); return;
    }
    if (!pop.hidden && e.key === 'Escape') { closePop(true); e.stopPropagation(); return; }
    if (active && active !== 'chart') {
      (keySubs[active] || []).slice().forEach(function (f) { try { f(e); } catch (x) { console.error(x); } });
      e.stopPropagation();
    }
  });
  function trapFocus(e) {
    var top = overlayStack[overlayStack.length - 1]; if (!top) return;
    var f = Array.prototype.slice.call(top.el.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(function (x) { return !x.disabled && x.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && d.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && d.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  // ---- page visibility: keep-alive modules get onHide/onShow; the chart stays paused while a module is open
  d.addEventListener('visibilitychange', function () {
    var r = active && recs[active];
    if (r && r.mounted && r.def) {
      try { if (d.hidden) { if (r.def.onHide) r.def.onHide(); } else if (r.def.onShow) r.def.onShow(r.ctx); } catch (e) { console.error(e); }
    }
    if (!d.hidden && active && active !== 'chart') setTimeout(pauseChart, 0); // chart.js restarts its feed on show
  });
  // leaving mobile width with Quant open via "Khác" keeps it; entering mobile keeps the open tab too
  var onMq = function () { syncButtons(); };
  if (mq.addEventListener) mq.addEventListener('change', onMq); else mq.addListener(onMq);

  // ------------------------------------------------------------------ overlays (shared stack, Back closes the top one)
  function openOverlay(el, onClose) {
    if (!el.parentNode) d.body.appendChild(el);
    var prevFocus = d.activeElement;
    el.hidden = false;
    var entry = { el: el, hide: function () { el.hidden = true; if (onClose) onClose(); if (prevFocus && prevFocus.focus) try { prevFocus.focus({ preventScroll: true }); } catch (e) { /* noop */ } } };
    overlayStack.push(entry);
    try { history.pushState({ hubTab: active, idx: curIdx, hubOverlay: overlayStack.length }, '', location.href); } catch (e) { /* noop */ }
    var f = el.querySelector('[data-autofocus]') || el.querySelector('button'); if (f) f.focus();
  }
  function ovShell(id, title, bodyHtml, footHtml) {
    var el = d.createElement('div');
    el.className = 'hub-ov'; el.id = id; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', id + '-t');
    el.innerHTML = '<div class="hub-ov-top"><h2 id="' + id + '-t">' + title + '</h2><span class="hub-ov-x-slot"></span><button type="button" class="hub-ov-x" data-ov-close aria-label="' + esc(tt('Đóng', 'Close')) + '"><svg class="hub-ic" aria-hidden="true"><use href="#hubi-x"/></svg></button></div>' +
      '<div class="hub-ov-body">' + bodyHtml + '</div>' + (footHtml ? '<div class="hub-ov-foot">' + footHtml + '</div>' : '');
    el.addEventListener('click', function (e) { if (e.target.closest('[data-ov-close]')) history.back(); });
    return el;
  }

  // ---- Cài đặt
  var settingsEl = null;
  function openSettings() {
    if (!settingsEl) {
      settingsEl = ovShell('hub-settings', esc(label('settings')),
        '<div class="hub-wrap">' +
        '<h3 class="hub-sec">' + esc(tt('Giao diện', 'Appearance')) + '</h3>' +
        '<div class="hub-row"><div><b>' + esc(tt('Giao diện sáng', 'Light theme')) + '</b><small>' + esc(tt('Đổi giữa nền sáng và tối', 'Switch between light and dark')) + '</small></div>' +
        '<span class="hub-row-ic" id="hub-theme-ic" aria-hidden="true"></span><button type="button" class="hub-sw" id="hub-theme-sw" role="switch" aria-checked="false" aria-label="' + esc(tt('Giao diện sáng', 'Light theme')) + '"><i></i></button></div>' +
        '<div id="hub-sync-sec"></div>' +
        '<h3 class="hub-sec">' + esc(tt('Khác', 'More')) + '</h3>' +
        '<button type="button" class="hub-row hub-row-link" id="hub-open-guide"><div><b>' + esc(tt('Hướng dẫn dùng', 'How to use')) + '</b><small>' + esc(tt('Giới thiệu các công cụ & mẹo', 'The tools and tips')) + '</small></div><svg class="hub-ic" aria-hidden="true"><use href="#hubi-chev"/></svg></button>' +
        '<a class="hub-row hub-row-link" href="https://t.me/SP_BackComTrader" target="_blank" rel="noopener"><div><b>' + esc(tt('Báo lỗi / Góp ý', 'Report a bug / feedback')) + '</b><small>' + esc(tt('Nhắn cho đội ngũ BackComTrader qua Telegram', 'Message the BackComTrader team on Telegram')) + '</small></div><svg class="hub-ic" aria-hidden="true"><use href="#hubi-ext"/></svg></a>' +
        '</div>');
      settingsEl.querySelector('#hub-theme-sw').addEventListener('click', function () { setTheme(theme() === 'light' ? 'dark' : 'light'); });
      settingsEl.querySelector('#hub-open-guide').addEventListener('click', openGuide);
    }
    syncSettings();
    if (w.BCChartCloud) w.BCChartCloud.mountSettings(settingsEl.querySelector('#hub-sync-sec'));
    openOverlay(settingsEl);
  }
  function syncSettings() {
    if (!settingsEl) return;
    var on = theme() === 'light';
    settingsEl.querySelector('#hub-theme-sw').setAttribute('aria-checked', on ? 'true' : 'false');
    settingsEl.querySelector('#hub-theme-ic').innerHTML = '<svg class="hub-ic" aria-hidden="true"><use href="#hubi-' + (on ? 'sun' : 'moon') + '"/></svg>';
  }

  // ---- Hướng dẫn dùng (static guide, our own words)
  var guideEl = null;
  function openGuide() {
    if (!guideEl) {
      var tools = [
        ['chart', tt('Biểu đồ giá realtime: nhiều khung, chỉ báo, công cụ vẽ, cảnh báo giá.', 'Real-time price chart: multi-pane layouts, indicators, drawing tools, price alerts.')],
        ['signal', tt('Bảng tín hiệu theo từng tài sản: hướng, điểm vào, cắt lỗ, lãi/lỗ đang mở.', 'Per-asset signal board: direction, entry, stop, open profit and loss.')],
        ['structure', tt('Cấu trúc thị trường: GEX, dòng lệnh, thanh lý, sổ lệnh.', 'Market structure: GEX, order flow, liquidations, order books.')],
        ['analysis', tt('Phân tích cơ bản: định giá chỉ số, sàng lọc, so sánh.', 'Fundamentals: index valuation, screeners, compare.')],
        ['news', tt('Tin tức và lịch kinh tế.', 'News and the economic calendar.')],
        ['training', tt('Luyện giao dịch trên dữ liệu quá khứ (replay) với tài khoản ảo.', 'Practise trading on replayed history with a virtual account.')],
        ['quant', tt('Backtest chiến lược ngay trong trình duyệt.', 'Backtest strategies in the browser.')]
      ];
      guideEl = ovShell('hub-guide', esc(tt('Hướng dẫn dùng', 'How to use')),
        '<div class="hub-wrap"><p class="hub-lead">' + esc(tt('Thanh tab dưới cùng chuyển giữa các công cụ. Mỗi tab nhớ trạng thái khi bạn quay lại, và đường dẫn ?tab= mở thẳng tab đó.', 'The bottom tab bar switches between tools. Each tab keeps its state when you come back, and a ?tab= link opens that tab directly.')) + '</p>' +
        '<h3 class="hub-sec">' + esc(tt('Công cụ', 'Tools')) + '</h3>' +
        tools.map(function (x) { return '<div class="hub-tool"><svg class="hub-ic" aria-hidden="true"><use href="#hubi-' + x[0] + '"/></svg><div><b>' + esc(label(x[0])) + '</b><small>' + esc(x[1]) + '</small></div></div>'; }).join('') +
        '<h3 class="hub-sec">' + esc(tt('Bàn phím', 'Keyboard')) + '</h3><ul class="hub-tips">' +
        '<li>' + tt('<kbd>←</kbd> <kbd>→</kbd> trên thanh tab: chuyển giữa các tab, <kbd>Enter</kbd> để mở.', '<kbd>←</kbd> <kbd>→</kbd> on the tab bar: move between tabs, <kbd>Enter</kbd> opens one.') + '</li>' +
        '<li>' + tt('Trên Chart: <kbd>↑</kbd> <kbd>↓</kbd> đổi mã, <kbd>←</kbd> <kbd>→</kbd> đổi khung, <kbd>?</kbd> xem mọi phím tắt.', 'On Chart: <kbd>↑</kbd> <kbd>↓</kbd> change symbol, <kbd>←</kbd> <kbd>→</kbd> change timeframe, <kbd>?</kbd> lists every shortcut.') + '</li>' +
        '<li>' + tt('<kbd>Esc</kbd> đóng menu Khác hoặc cửa sổ đang mở.', '<kbd>Esc</kbd> closes the More menu or the open window.') + '</li></ul>' +
        '<h3 class="hub-sec">' + esc(tt('Thêm vào màn hình chính', 'Add to home screen')) + '</h3><ul class="hub-tips">' +
        '<li>' + esc(tt('Android / Chrome: menu ⋮ → Cài đặt ứng dụng (hoặc dòng "Cài đặt app" trong Khác).', 'Android / Chrome: ⋮ menu → Install app (or the "Install app" row under More).')) + '</li>' +
        '<li>' + esc(tt('iPhone: mở bằng Safari → Chia sẻ → Thêm vào MH chính.', 'iPhone: open in Safari → Share → Add to Home Screen.')) + '</li></ul></div>');
    }
    openOverlay(guideEl);
  }

  // ------------------------------------------------------------------ notifications ("Bật thông báo")
  // State machine: unsupported (no SW / PushManager / Notification) -> no row; denied -> "blocked" row;
  // on (a push subscription exists) / off. Push delivery needs the server (server/integrations/hub-push.mjs).
  var notifState = 'off';
  function notifSupported() { return 'serviceWorker' in navigator && 'PushManager' in w && 'Notification' in w; }
  function refreshNotifState() {
    if (!notifSupported()) { notifState = 'unsupported'; renderNotifItem(); return Promise.resolve(notifState); }
    if (Notification.permission === 'denied') { notifState = 'denied'; renderNotifItem(); return Promise.resolve(notifState); }
    return navigator.serviceWorker.getRegistration().then(function (reg) {
      return reg && reg.pushManager ? reg.pushManager.getSubscription() : null;
    }).then(function (sub) { notifState = sub ? 'on' : 'off'; renderNotifItem(); return notifState; })
      .catch(function () { notifState = 'off'; renderNotifItem(); return notifState; });
  }
  BCHub.notifState = function () { return notifState; };
  function renderNotifItem() {
    var row = pop.querySelector('[data-go=notify]'); if (!row) return;
    row.hidden = notifState === 'unsupported';
    row.dataset.state = notifState;
    var txt = notifState === 'denied' ? tt('Thông báo bị chặn', 'Alerts blocked') : notifState === 'on' ? tt('Thông báo', 'Alerts') : tt('Bật thông báo', 'Turn on alerts');
    row.querySelector('.hub-pop-l').textContent = txt;
    row.querySelector('use').setAttribute('href', notifState === 'denied' ? '#hubi-belloff' : '#hubi-bell');
  }
  function onNotifClick() {
    if (notifState === 'denied') {
      w.alert(tt('Thông báo đang bị chặn. Hãy bật lại quyền Thông báo cho ' + location.host + ' trong cài đặt trình duyệt.', 'Notifications are blocked. Allow notifications for ' + location.host + ' in your browser settings.'));
      return;
    }
    openNotif();
  }
  var NSYMS = [
    [tt('Vàng & hàng hoá', 'Metals & commodities'), [['XAUUSD', tt('Vàng', 'Gold')], ['XAGUSD', tt('Bạc', 'Silver')]]],
    ['Crypto', [['BTCUSDT', 'Bitcoin'], ['ETHUSDT', 'Ethereum'], ['SOLUSDT', 'Solana'], ['BNBUSDT', 'BNB'], ['XRPUSDT', 'XRP'], ['DOGEUSDT', 'Dogecoin']]],
    ['Forex', [['EURUSD', 'Euro / Dollar'], ['GBPUSD', 'Pound / Dollar'], ['USDJPY', 'Dollar / Yen'], ['AUDUSD', 'Aussie / Dollar']]]
  ];
  var NCOINS = ['BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'BNB'];
  var NTHR = [100000, 250000, 500000, 1000000, 2000000, 5000000];
  var NTF = [['5m', tt('5 phút', '5 min')], ['15m', tt('15 phút', '15 min')], ['30m', tt('30 phút', '30 min')], ['1h', tt('1 giờ', '1 hour')], ['2h', tt('2 giờ', '2 hours')], ['4h', tt('4 giờ', '4 hours')], ['12h', tt('12 giờ', '12 hours')], ['1d', tt('1 ngày', '1 day')], ['1w', tt('1 tuần', '1 week')]];
  var NKIND = [['rsi_level', tt('RSI cắt mức', 'RSI crosses a level')], ['rsi_wma', tt('RSI cắt WMA của RSI', 'RSI crosses its WMA')], ['price_ema', tt('Giá cắt EMA', 'Price crosses EMA')], ['ema_ema', tt('EMA cắt EMA', 'EMA crosses EMA')], ['macd_signal', tt('MACD cắt signal', 'MACD crosses signal')], ['price_band', tt('Giá ra ngoài dải', 'Price leaves the band')]];
  var NCCY = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD', 'CNY'];
  var fmtUsd = function (n) { return n >= 1e6 ? '≥$' + (n / 1e6) + 'M' : '≥$' + (n / 1e3) + 'K'; };
  function loadNotif() {
    var s = ls.get(LS_NOTIF, null) || {};
    var o = { signal: Array.isArray(s.signal) ? s.signal : (Array.isArray(s.coins) ? s.coins : []), liq: {}, whale: {}, price_alerts: [], indicator_alerts: [], mtf: !!s.mtf, repeat: Math.max(0, Math.min(2, +s.repeat || 0)), more: { calendar: false, radar: false, gex: false, calendarCcy: [] } };
    ['liq', 'whale'].forEach(function (k) {
      var v = s[k];
      if (Array.isArray(v)) v.forEach(function (c) { o[k][c] = 250000; });
      else if (v && typeof v === 'object') Object.keys(v).forEach(function (c) { if (NTHR.indexOf(+v[c]) >= 0) o[k][c] = +v[c]; });
    });
    (Array.isArray(s.price_alerts) ? s.price_alerts : []).forEach(function (r) { if (r && r.coin && +r.level > 0 && (r.dir === 'above' || r.dir === 'below')) o.price_alerts.push({ coin: r.coin, level: +r.level, dir: r.dir, note: String(r.note || '').slice(0, 80), rule_key: r.rule_key || rk() }); });
    (Array.isArray(s.indicator_alerts) ? s.indicator_alerts : []).forEach(function (r) { if (r && r.coin && r.tf && r.kind && /^(up|down|both)$/.test(r.dir)) o.indicator_alerts.push({ coin: r.coin, tf: r.tf, kind: r.kind, dir: r.dir, params: r.params || {} }); });
    if (s.more) { o.more.calendar = !!s.more.calendar; o.more.radar = !!s.more.radar; o.more.gex = !!s.more.gex; o.more.calendarCcy = Array.isArray(s.more.calendarCcy) ? s.more.calendarCcy.filter(function (c) { return NCCY.indexOf(c) >= 0; }) : []; }
    return o;
  }
  BCHub._loadNotif = loadNotif;
  function rk() { return Math.random().toString(36).slice(2, 10); }
  function notifPayload(o) {
    var prefs = { mtf: o.mtf, repeat: o.repeat };
    if (o.signal.length) prefs.signal = o.signal.slice();
    if (Object.keys(o.liq).length) prefs.liq = Object.assign({}, o.liq);
    if (Object.keys(o.whale).length) prefs.whale = Object.assign({}, o.whale);
    if (o.more.calendar) prefs.calendar = o.more.calendarCcy.length ? o.more.calendarCcy.slice() : null;
    if (o.more.radar) prefs.radar = null;
    if (o.more.gex) prefs.gex = null;
    return { prefs: prefs, price_alerts: o.price_alerts, indicator_alerts: o.indicator_alerts };
  }
  BCHub._notifPayload = notifPayload;
  function notifEmpty(o) { return !o.signal.length && !Object.keys(o.liq).length && !Object.keys(o.whale).length && !o.price_alerts.length && !o.indicator_alerts.length && !o.more.calendar && !o.more.radar && !o.more.gex; }

  var notifEl = null, N = null, nTab = 'signal';
  var NTABS = [['signal', tt('Tín hiệu', 'Signals')], ['price', tt('Giá', 'Price')], ['ind', tt('Chỉ báo', 'Indicators')], ['liq', tt('Thanh lý', 'Liquidations')], ['whale', tt('Cá mập', 'Whales')], ['event', tt('Sự kiện', 'Events')], ['hist', tt('Lịch sử', 'History')]];
  function nHas(t) {
    if (!N) return false;
    return t === 'signal' ? N.signal.length > 0 : t === 'price' ? N.price_alerts.length > 0 : t === 'ind' ? N.indicator_alerts.length > 0 :
      t === 'liq' ? Object.keys(N.liq).length > 0 : t === 'whale' ? Object.keys(N.whale).length > 0 : t === 'event' ? (N.more.calendar || N.more.radar || N.more.gex) : false;
  }
  function openNotif(tab) {
    if (!notifSupported()) {
      w.alert(tt('Trình duyệt chưa hỗ trợ thông báo đẩy. Trên iPhone: mở bằng Safari → Chia sẻ → Thêm vào MH chính, rồi mở app vừa thêm.', 'This browser does not support push notifications. On iPhone: open in Safari → Share → Add to Home Screen, then open the added app.'));
      return;
    }
    N = loadNotif();
    if (tab) nTab = tab;
    if (!notifEl) {
      notifEl = ovShell('hub-notif', '<svg class="hub-ic" aria-hidden="true"><use href="#hubi-bell"/></svg> ' + esc(tt('Thông báo', 'Alerts')), '<div class="hub-ntabs" role="tablist"></div><div class="hub-nbody"></div><p class="hub-nstat" role="status"></p>',
        '<button type="button" class="hub-btn" data-ov-close>' + esc(tt('Huỷ', 'Cancel')) + '</button><button type="button" class="hub-btn is-pri" id="hub-nsave">' + esc(tt('Lưu', 'Save')) + '</button>');
      var slot = notifEl.querySelector('.hub-ov-x-slot');
      slot.innerHTML = '<button type="button" class="hub-btn is-danger" id="hub-noff" hidden>' + esc(tt('Tắt hết', 'Turn all off')) + '</button>';
      notifEl.querySelector('.hub-ntabs').addEventListener('click', function (e) { var b = e.target.closest('[data-nt]'); if (b) { nTab = b.dataset.nt; renderNotif(); } });
      notifEl.querySelector('.hub-nbody').addEventListener('click', onNotifBody);
      notifEl.querySelector('.hub-nbody').addEventListener('change', onNotifBody);
      notifEl.querySelector('.hub-nbody').addEventListener('input', function (e) { if (e.target.id === 'hub-nq') filterNotif(e.target.value); });
      notifEl.querySelector('#hub-nsave').addEventListener('click', saveNotif);
      notifEl.querySelector('#hub-noff').addEventListener('click', function () {
        if (!w.confirm(tt('Tắt tất cả thông báo (mọi loại)?', 'Turn off every alert (all types)?'))) return;
        N = loadNotif(); N.signal = []; N.liq = {}; N.whale = {}; N.price_alerts = []; N.indicator_alerts = []; N.more.calendar = false; N.more.radar = false; N.more.gex = false;
        saveNotif();
      });
    }
    notifEl.querySelector('.hub-nstat').textContent = '';
    refreshNotifState().then(function () { var off = notifEl.querySelector('#hub-noff'); off.hidden = notifState !== 'on'; });
    renderNotif();
    openOverlay(notifEl);
    if (w.BCChartCloud && notifState === 'on') w.BCChartCloud.prefs().then(function (r) {
      if (!r.ok || !r.data || !r.data.prefs || !N) return; // nothing on the server yet: keep this device's choices
      N.price_alerts = (r.data.price_alerts || []).map(function (x) { return { coin: x.coin, level: x.level, dir: x.dir, note: x.note || '', rule_key: x.rule_key || rk() }; });
      N.indicator_alerts = (r.data.indicator_alerts || []).map(function (x) { return { coin: x.coin, tf: x.tf, kind: x.kind, dir: x.dir, params: x.params || {} }; });
      if (!notifEl.hidden) renderNotif();
    }).catch(function () { /* offline */ });
  }
  BCHub.openNotif = openNotif;
  function symOpts(sel) { return NSYMS.map(function (g) { return '<optgroup label="' + esc(g[0]) + '">' + g[1].map(function (s) { return '<option value="' + s[0] + '"' + (s[0] === sel ? ' selected' : '') + '>' + s[0] + '</option>'; }).join('') + '</optgroup>'; }).join(''); }
  function renderNotif() {
    notifEl.querySelector('.hub-ntabs').innerHTML = NTABS.map(function (t) {
      return '<button type="button" role="tab" data-nt="' + t[0] + '" aria-selected="' + (t[0] === nTab) + '" class="' + (t[0] === nTab ? 'is-on' : '') + '">' + esc(t[1]) + (nHas(t[0]) ? '<i class="hub-dot" aria-label="' + esc(tt('có lựa chọn', 'has selections')) + '"></i>' : '') + '</button>';
    }).join('');
    var b = notifEl.querySelector('.hub-nbody'), h = '';
    if (nTab === 'signal') {
      h = '<p class="hub-ndesc">' + esc(tt('Tín hiệu mua/bán từ tab Signal.', 'Buy/sell signals from the Signal tab.')) + '</p>' +
        '<label class="hub-card-ck"><input type="checkbox" data-nk="mtf"' + (N.mtf ? ' checked' : '') + '><span><b>' + esc(tt('Chỉ nhận tín hiệu thuận xu hướng', 'Only signals with the trend')) + '</b><small>' + esc(tt('Bỏ qua tín hiệu ngược xu hướng khung lớn.', 'Skip signals against the higher-timeframe trend.')) + '</small></span></label>' +
        '<input type="search" class="hub-in" id="hub-nq" placeholder="' + esc(tt('Tìm mã…', 'Search symbol…')) + '" autocomplete="off">' +
        '<p class="hub-nsel">' + esc(tt('Đã chọn', 'Selected')) + ': <b>' + N.signal.length + '</b> · <button type="button" class="hub-link" data-nclear="signal">' + esc(tt('bỏ hết', 'clear')) + '</button></p>' +
        NSYMS.map(function (g) { return '<h4 class="hub-ngrp">' + esc(g[0]) + '</h4>' + g[1].map(function (s) { return '<label class="hub-ck" data-q="' + esc((s[0] + ' ' + s[1]).toLowerCase()) + '"><input type="checkbox" data-nsig="' + s[0] + '"' + (N.signal.indexOf(s[0]) >= 0 ? ' checked' : '') + '><b>' + s[0] + '</b><span>' + esc(s[1]) + '</span></label>'; }).join(''); }).join('');
    } else if (nTab === 'price') {
      h = '<p class="hub-ndesc">' + esc(tt('Báo khi giá chạm mốc bạn đặt.', 'Alert when the price reaches your level.')) + '</p>' +
        '<div class="hub-nform"><select class="hub-in" id="hub-np-sym">' + symOpts(chartSym()) + '</select><input class="hub-in" id="hub-np-lv" type="number" inputmode="decimal" step="any" min="0" placeholder="' + esc(tt('Mức giá', 'Price level')) + '">' +
        '<div class="hub-pills" role="group"><button type="button" class="is-on" data-npdir="above">' + esc(tt('Vượt lên', 'Crosses above')) + '</button><button type="button" data-npdir="below">' + esc(tt('Giảm xuống', 'Drops below')) + '</button></div>' +
        '<input class="hub-in" id="hub-np-note" maxlength="80" placeholder="' + esc(tt('Ghi chú (tuỳ chọn)', 'Note (optional)')) + '"><button type="button" class="hub-btn is-pri is-block" data-nadd="price">' + esc(tt('Thêm cảnh báo', 'Add alert')) + '</button></div>' +
        (N.price_alerts.length ? '<ul class="hub-nlist">' + N.price_alerts.map(function (r, i) { return '<li><b>' + esc(r.coin) + '</b><span>' + (r.dir === 'above' ? '↑ ' : '↓ ') + esc(r.level) + (r.note ? ' · ' + esc(r.note) : '') + '</span><button type="button" class="hub-x" data-ndel="price:' + i + '" aria-label="' + esc(tt('Xoá', 'Delete')) + '">×</button></li>'; }).join('') + '</ul>'
          : '<p class="hub-nempty">' + esc(tt('Chưa có cảnh báo giá nào.', 'No price alerts yet.')) + '</p>');
    } else if (nTab === 'ind') {
      h = '<p class="hub-ndesc">' + esc(tt('Báo khi chỉ báo giao cắt, tính trên nến đã đóng.', 'Alert when an indicator crosses, on closed candles.')) + '</p>' +
        '<div class="hub-nform"><select class="hub-in" id="hub-ni-sym">' + symOpts(chartSym()) + '</select>' +
        '<select class="hub-in" id="hub-ni-tf">' + NTF.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === '1h' ? ' selected' : '') + '>' + esc(t[1]) + '</option>'; }).join('') + '</select>' +
        '<select class="hub-in" id="hub-ni-kind">' + NKIND.map(function (t) { return '<option value="' + t[0] + '">' + esc(t[1]) + '</option>'; }).join('') + '</select>' +
        '<div class="hub-pills" role="group"><button type="button" data-nidir="up">' + esc(tt('Cắt lên', 'Crosses up')) + '</button><button type="button" data-nidir="down">' + esc(tt('Cắt xuống', 'Crosses down')) + '</button><button type="button" class="is-on" data-nidir="both">' + esc(tt('Cả hai', 'Both')) + '</button></div>' +
        '<button type="button" class="hub-btn is-pri is-block" data-nadd="ind">' + esc(tt('Thêm cảnh báo', 'Add alert')) + '</button></div>' +
        (N.indicator_alerts.length ? '<ul class="hub-nlist">' + N.indicator_alerts.map(function (r, i) { var k = NKIND.filter(function (x) { return x[0] === r.kind; })[0]; return '<li><b>' + esc(r.coin) + '</b><span>' + esc(r.tf) + ' · ' + esc(k ? k[1] : r.kind) + ' · ' + esc(r.dir) + '</span><button type="button" class="hub-x" data-ndel="ind:' + i + '" aria-label="' + esc(tt('Xoá', 'Delete')) + '">×</button></li>'; }).join('') + '</ul>'
          : '<p class="hub-nempty">' + esc(tt('Chưa có cảnh báo chỉ báo nào.', 'No indicator alerts yet.')) + '</p>');
    } else if (nTab === 'liq' || nTab === 'whale') {
      var m = N[nTab];
      h = '<p class="hub-ndesc">' + esc(nTab === 'liq' ? tt('Báo khi có lệnh thanh lý lớn hơn ngưỡng.', 'Alert on liquidations above the threshold.') : tt('Báo khi cá mập mở/đóng vị thế lớn hơn ngưỡng.', 'Alert when a whale opens or closes a position above the threshold.')) + '</p>' +
        NCOINS.map(function (c) { var on = m[c] != null; return '<div class="hub-ck hub-ck-thr"><label><input type="checkbox" data-nthr="' + nTab + ':' + c + '"' + (on ? ' checked' : '') + '><b>' + c + '</b></label><select class="hub-in hub-in-sm" data-nthrv="' + nTab + ':' + c + '" aria-label="' + esc(tt('Ngưỡng', 'Threshold')) + ' ' + c + '">' + NTHR.map(function (v) { return '<option value="' + v + '"' + ((on ? m[c] : 250000) === v ? ' selected' : '') + '>' + fmtUsd(v) + '</option>'; }).join('') + '</select></div>'; }).join('');
    } else if (nTab === 'event') {
      h = '<label class="hub-card-ck"><input type="checkbox" data-nk="calendar"' + (N.more.calendar ? ' checked' : '') + '><span><b>' + esc(tt('Lịch sự kiện', 'Economic calendar')) + '</b><small>' + esc(tt('Khoảng 1 giờ trước FOMC / CPI / NFP / lãi suất. Lọc theo tiền tệ (để trống = tất cả):', 'About 1 hour before FOMC / CPI / NFP / rate decisions. Filter by currency (empty = all):')) + '</small></span></label>' +
        '<div class="hub-chips">' + NCCY.map(function (c) { return '<button type="button" data-nccy="' + c + '" aria-pressed="' + (N.more.calendarCcy.indexOf(c) >= 0) + '">' + c + '</button>'; }).join('') + '</div>' +
        '<label class="hub-card-ck"><input type="checkbox" data-nk="radar"' + (N.more.radar ? ' checked' : '') + '><span><b>' + esc(tt('Radar quá tải đòn bẩy', 'Leverage overload radar')) + '</b><small>' + esc(tt('Khi một coin vào vùng đòn bẩy quá tải (dễ bị squeeze).', 'When a coin enters an overloaded-leverage zone (squeeze risk).')) + '</small></span></label>' +
        '<label class="hub-card-ck"><input type="checkbox" data-nk="gex"' + (N.more.gex ? ' checked' : '') + '><span><b>' + esc(tt('GEX đổi dấu gamma', 'GEX gamma flip')) + '</b><small>' + esc(tt('Khi giá vượt mức gamma flip của BTC/ETH.', 'When price crosses the BTC/ETH gamma-flip level.')) + '</small></span></label>' +
        '<label class="hub-row"><div><b>' + esc(tt('Nhắc lại tới khi mình xem', 'Repeat until I look')) + '</b><small>' + esc(tt('Gửi lại sau ~1 phút rồi ~3 phút.', 'Re-send after ~1 min, then ~3 min.')) + '</small></div><select class="hub-in hub-in-sm" data-nrep>' + [0, 1, 2].map(function (v) { return '<option value="' + v + '"' + (N.repeat === v ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select></label>';
    } else {
      h = '<p class="hub-ndesc">' + esc(tt('Thông báo đã nhận trên thiết bị này', 'Alerts received on this device')) + '</p><div id="hub-nhist"></div>';
    }
    b.innerHTML = h;
    if (nTab === 'hist') fillHist(b.querySelector('#hub-nhist'));
  }
  function fillHist(box) {
    var local = ls.get(LS_HIST, []); local = Array.isArray(local) ? local : [];
    var paint = function (rows) {
      rows = rows.concat(local).sort(function (a, b) { return (b.t || 0) - (a.t || 0); }).slice(0, 120);
      box.innerHTML = rows.length ? '<ul class="hub-nlist">' + rows.map(function (x) { return '<li' + (x.url ? ' data-nurl="' + esc(x.url) + '" tabindex="0" style="cursor:pointer"' : '') + '><small>' + esc(new Date(x.t).toLocaleString(LANG)) + '</small><b>' + esc(x.title) + '</b><span>' + esc(x.body || '') + '</span></li>'; }).join('') + '</ul>'
        : '<p class="hub-nempty">' + esc(tt('Chưa có thông báo nào.', 'No alerts yet.')) + '</p>';
    };
    paint([]);
    if (w.BCChartCloud) w.BCChartCloud.readHistory().then(function (rows) { if (box.isConnected && rows.length) paint(rows); });
  }
  function filterNotif(q) {
    q = String(q || '').toLowerCase().trim();
    notifEl.querySelectorAll('.hub-ck[data-q]').forEach(function (l) { l.hidden = !!q && l.dataset.q.indexOf(q) < 0; });
  }
  function onNotifBody(e) {
    var t = e.target, isChange = e.type === 'change';
    if (isChange && t.dataset.nk) { if (t.dataset.nk === 'mtf') N.mtf = t.checked; else N.more[t.dataset.nk] = t.checked; renderTabsOnly(); return; }
    if (isChange && t.dataset.nsig) { var i = N.signal.indexOf(t.dataset.nsig); if (t.checked && i < 0) N.signal.push(t.dataset.nsig); if (!t.checked && i >= 0) N.signal.splice(i, 1); var sel = notifEl.querySelector('.hub-nsel b'); if (sel) sel.textContent = N.signal.length; renderTabsOnly(); return; }
    if (isChange && (t.dataset.nthr || t.dataset.nthrv)) {
      var key = (t.dataset.nthr || t.dataset.nthrv).split(':'), m = N[key[0]];
      var ck = notifEl.querySelector('[data-nthr="' + key.join(':') + '"]'), sv = notifEl.querySelector('[data-nthrv="' + key.join(':') + '"]');
      if (t.dataset.nthrv && !ck.checked) ck.checked = true;
      if (ck.checked) m[key[1]] = +sv.value; else delete m[key[1]];
      renderTabsOnly(); return;
    }
    if (isChange && t.hasAttribute('data-nrep')) { N.repeat = +t.value; return; }
    if (isChange) return;
    var hl = t.closest('[data-nurl]'); if (hl) { location.href = hl.dataset.nurl; return; }
    var c = t.closest('button'); if (!c) return;
    if (c.dataset.nclear === 'signal') { N.signal = []; renderNotif(); return; }
    if (c.dataset.npdir || c.dataset.nidir) { c.parentNode.querySelectorAll('button').forEach(function (x) { x.classList.toggle('is-on', x === c); }); return; }
    if (c.dataset.nccy) { var j = N.more.calendarCcy.indexOf(c.dataset.nccy); if (j >= 0) N.more.calendarCcy.splice(j, 1); else N.more.calendarCcy.push(c.dataset.nccy); c.setAttribute('aria-pressed', j < 0); return; }
    if (c.dataset.nadd === 'price') {
      var lv = +notifEl.querySelector('#hub-np-lv').value;
      if (!(lv > 0)) { notifEl.querySelector('#hub-np-lv').focus(); return; }
      N.price_alerts.push({ coin: notifEl.querySelector('#hub-np-sym').value, level: lv, dir: notifEl.querySelector('[data-npdir].is-on').dataset.npdir, note: notifEl.querySelector('#hub-np-note').value.trim().slice(0, 80), rule_key: rk() });
      renderNotif(); return;
    }
    if (c.dataset.nadd === 'ind') {
      N.indicator_alerts.push({ coin: notifEl.querySelector('#hub-ni-sym').value, tf: notifEl.querySelector('#hub-ni-tf').value, kind: notifEl.querySelector('#hub-ni-kind').value, dir: notifEl.querySelector('[data-nidir].is-on').dataset.nidir, params: {} });
      renderNotif(); return;
    }
    if (c.dataset.ndel) { var p = c.dataset.ndel.split(':'); (p[0] === 'price' ? N.price_alerts : N.indicator_alerts).splice(+p[1], 1); renderNotif(); }
  }
  function renderTabsOnly() {
    notifEl.querySelectorAll('.hub-ntabs [data-nt]').forEach(function (b) {
      var has = nHas(b.dataset.nt), dot = b.querySelector('.hub-dot');
      if (has && !dot) b.insertAdjacentHTML('beforeend', '<i class="hub-dot" aria-label="' + esc(tt('có lựa chọn', 'has selections')) + '"></i>');
      if (!has && dot) dot.remove();
    });
  }
  function saveNotif() {
    var btn = notifEl.querySelector('#hub-nsave'), stat = notifEl.querySelector('.hub-nstat');
    var payload = notifPayload(N);
    ls.set(LS_NOTIF, { signal: N.signal, liq: N.liq, whale: N.whale, price_alerts: N.price_alerts, indicator_alerts: N.indicator_alerts, mtf: N.mtf, repeat: N.repeat, more: N.more });
    var done = function (msg, ok) { btn.disabled = false; btn.textContent = tt('Lưu', 'Save'); stat.textContent = msg; stat.className = 'hub-nstat ' + (ok ? 'is-ok' : 'is-err'); };
    btn.disabled = true; btn.textContent = tt('Đang lưu…', 'Saving…');
    if (notifEmpty(N)) {
      if (w.BCChartCloud) w.BCChartCloud.disablePush(); else fetch('/api/hub/push/unsubscribe', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: '{}' }).catch(function () { /* offline */ });
      notifState = notifState === 'unsupported' || notifState === 'denied' ? notifState : 'off'; renderNotifItem();
      done(tt('Đã tắt thông báo.', 'Alerts turned off.'), true);
      setTimeout(function () { if (overlayStack.length && overlayStack[overlayStack.length - 1].el === notifEl) history.back(); }, 700);
      return;
    }
    var perm = Notification.permission === 'granted' ? Promise.resolve('granted') : Promise.resolve(Notification.requestPermission());
    perm.then(function (p) {
      if (p !== 'granted') { if (p === 'denied') { notifState = 'denied'; renderNotifItem(); } done(tt('Bạn chưa cấp quyền thông báo.', 'Notification permission was not granted.'), false); return; }
      var C = w.BCChartCloud, first = notifState !== 'on';
      var dev = C ? C.device() : (ls.raw('bc_hub_notif_device') || '');
      var plain = function () {
        return fetch('/api/hub/push/subscribe', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ device: dev, lang: LANG }, payload)) })
          .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); });
      };
      // push first (VAPID -> /sw-hub.js -> subscription -> POST with the choices); if this device cannot do push, still save
      // the choices (Telegram copies keep working) and say why push is off here. A server error from the POST is final.
      var go = !C ? plain() : C.ensurePush(payload).then(function () { return { ok: true, push: true }; }, function (e) {
        if (e && e.status) return { ok: false, status: e.status, j: { message: e.message } };
        return plain().then(function (res) { res.pushErr = (e && e.message) || ''; return res; });
      });
      return go
        .then(function (res) {
          if (res.ok && res.push) {
            notifState = 'on'; renderNotifItem();
            if (first) fetch('/api/hub/push/test', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ device: dev, lang: LANG }) }).catch(function () { /* optional */ });
            done(tt('Đã lưu. Thông báo đã bật.', 'Saved. Alerts are on.'), true); return;
          }
          if (res.ok) { done(tt('Đã lưu. Thông báo đẩy chưa bật trên thiết bị này', 'Saved. Push is not on for this device') + (res.pushErr ? ': ' + res.pushErr : '') + '.', true); return; }
          var why = (res.j && (res.j.message || res.j.error)) || (res.status === 404 || res.status === 501 ? tt('máy chủ thông báo đẩy chưa được bật', 'the push server is not enabled yet') : 'HTTP ' + res.status);
          done(tt('Không lưu được: ', 'Could not save: ') + why + tt('. Lựa chọn đã được giữ trên máy này.', '. Your choices are kept on this device.'), false);
        });
    }).catch(function (err) { done(tt('Không lưu được: ', 'Could not save: ') + (err && err.message ? err.message : err), false); });
  }

  // ------------------------------------------------------------------ bar height (fixed-position chart bits sit above it)
  function syncBarH() { de.style.setProperty('--hub-bar-h', bar.offsetHeight + 'px'); }
  if (typeof ResizeObserver === 'function') new ResizeObserver(syncBarH).observe(bar);
  syncBarH();

  // ------------------------------------------------------------------ boot
  function boot() {
    var initial = 'chart';
    var saved = ls.raw(LS_TAB);
    if (saved && isMain(saved)) initial = saved;
    if (bootTab) initial = bootTab;                        // a shared ?tab= link wins over the remembered tab
    if (mq.matches && initial === 'quant' && !bootTab) initial = 'chart'; // Quant lives in "Khác" on phones
    activate(initial, { force: true });
    refreshNotifState();
    if (bootAction === 'settings') openSettings();
    if (bootAction === 'notify') onNotifClick();
    d.body.classList.add('hub-ready');
  }
  BCHub.open = function (id, params) { if (id === 'settings') return openSettings(); if (id === 'notify') return onNotifClick(); if (params) { var p = new URLSearchParams(); Object.keys(params).forEach(function (k) { p.set(k, params[k]); }); tabQs[norm(id)] = p.toString(); } activate(id); };
  BCHub.openSettings = openSettings;
  BCHub._setKaCap = function (n) { KA_CAP = n; evict(); }; // tests
  BCHub._kaOrder = function () { return kaOrder.slice(); };
  BCHub.openGuide = openGuide;
  Object.defineProperty(BCHub, 'mounted', { get: function () { return Object.keys(recs).filter(function (k) { return recs[k].mounted; }); } });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);
})();
