/* BackComTrader chart — app controller (multi-chart layout, toolbar, rail, watchlists, alerts, MTF, dialogs, keyboard, persistence).
 * Depends on: lightweight-charts (vendored), chart-core.js, chart-data.js, chart-indicators.js, chart-drawings.js, chart-pane.js */
(function () {
  'use strict';
  const app = document.querySelector('main.ch-app');
  if (!app || !window.LightweightCharts || !window.BCChartData || !window.BCChartPane) return;
  const LWC = window.LightweightCharts, DATA = window.BCChartData, IND = window.BCIndicators, CORE = window.BCChartCore, DRAW = window.BCDrawings;
  const T = JSON.parse(document.getElementById('ch-i18n').textContent);
  const LANG = app.dataset.lang || 'vi';
  const BRAND = app.dataset.brand || 'BackComTrader';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const ic = (k) => `<svg class="ic" aria-hidden="true"><use href="#i-${k}"/></svg>`;
  // phones = narrow screens AND landscape phones (short + touch); keep in sync with the CSS phone media queries
  const MQ_PHONE = window.matchMedia ? window.matchMedia('(max-width: 820px), (max-height: 520px) and (pointer: coarse)') : null;
  const isMobile = () => (MQ_PHONE ? MQ_PHONE.matches : window.innerWidth <= 820);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode / quota */ } },
  };
  function rgba(c, a) {
    if (!c) return c;
    if (c[0] === '#') { let h = c.slice(1); if (h.length === 3) h = h.split('').map((x) => x + x).join(''); const n = parseInt(h.slice(0, 6), 16); const base = h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1; return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${+(base * (a == null ? 1 : a)).toFixed(3)})`; }
    const m = c.match(/[\d.]+/g); if (m && m.length >= 3) return `rgba(${m[0]},${m[1]},${m[2]},${a == null ? (m[3] || 1) : a})`;
    return c;
  }
  function lum(c) { const m = rgba(c, 1).match(/[\d.]+/g); if (!m) return 0; const [r, g, b] = m.map(Number); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
  function toHex(c) { const m = rgba(c || '#888888', 1).match(/\d+(\.\d+)?/g); if (!m) return '#888888'; return '#' + m.slice(0, 3).map((x) => Math.round(+x).toString(16).padStart(2, '0')).join(''); }

  // ---------- state (one namespaced localStorage key) ----------
  let bootWl = true; // see afterFirstCandle (boot)
  const KEY = 'bc_chart_v1', KEY_ALERTS = 'bc_chart_alerts_v1', KEY_DRAW = (s) => 'bc-chart:draw:' + s, KEY_INDCATS = 'bc_chart_indcats';
  const DEF_SETTINGS = { bg: '', text: '', up: '', down: '', border: false, borderUp: '', borderDown: '', wick: true, wickUp: '', wickDown: '', scale: 'normal', gridV: true, gridH: true, gridColor: '', scaleBorder: '', invert: false, volume: true, legend: true, lastLine: true, watermark: false, wmOpacity: 13, follow: true, closedOnly: false, crosshair: 'normal', countdown: true, boxMode: 'atr', boxValue: 1, pnfRev: 3, lbLines: 3, volUp: '', volDown: '', macro: false, sessions: true };
  const volInst = () => ({ uid: 'vol' + Math.random().toString(36).slice(2, 6), id: 'VOL', params: IND.defaults('VOL'), visible: true, colors: {}, widths: {}, styles: {}, opac: {} });
  const CELL_SYMS = ['XAUUSD'].concat(CORE.DEFAULT_CELL_SYMS);
  function defCell(k, sym, tf) { const s = sym || CELL_SYMS[k] || 'BTCUSDT'; return { sym: s, tf: tf || (k ? '1h' : '1m'), wantTf: tf || (k ? '1h' : '1m'), type: 'candles', inds: [volInst()], s: Object.assign({}, DEF_SETTINGS), drawsHidden: false, indsHidden: false }; }
  const DEFAULT_WL = ['XAUUSD', 'XAGUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'US500', 'NAS100', 'WTI', 'BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT'];
  function freshState() {
    return { v: 2, clockOn: true, tpl: '1', trees: {}, active: 0, maxed: -1, mobileN: 1, mobileSizes: [], syncSym: false, syncInt: false, syncCross: false, syncTime: false, syncDraw: false,
      cells: Array.from({ length: 16 }, (_, k) => defCell(k)), favTfs: CORE.DEFAULT_FAV_TFS.slice(), customTfs: [], themes: [], defaultTheme: null, mtf: true,
      watchlists: [{ name: T.wlDefault, syms: DEFAULT_WL.slice() }], activeWl: 0, wlFlags: {}, wlFlagFilter: '', wlFullName: true, wlGroup: true, wlCollapsed: {}, wlOpen: true, rightw: 290,
      drawDefaults: {}, indDefaults: {}, drawFav: { favorites: ['cursor', 'tline', 'rect', 'channel', 'fib', 'path', 'text', 'long'], visible: true, position: { x: 0.5, y: 0.88 } },
      railLast: {}, tz: 'local', magnet: false, alertsHidden: false, alertsLocked: false, drawLocked: false, hudAlways: false };
  }
  function sanitize(st) {
    const f = freshState(); const S = Object.assign(f, st || {});
    if (!CORE.TEMPLATES.includes(S.tpl)) S.tpl = '1';
    if (!Array.isArray(S.cells)) S.cells = [];
    for (let k = 0; k < 16; k++) {
      const c = S.cells[k];
      if (!c || typeof c !== 'object' || !c.sym) { S.cells[k] = defCell(k); continue; }
      c.s = Object.assign({}, DEF_SETTINGS, c.s || {});
      if (!Array.isArray(c.inds)) c.inds = [volInst()];
      c.inds = c.inds.filter((x) => x && IND.BY_ID[x.id]);
      c.inds.forEach((x) => { x.uid = x.uid || Math.random().toString(36).slice(2, 9); x.colors = x.colors || {}; x.widths = x.widths || {}; x.styles = x.styles || {}; x.opac = x.opac || {}; });
      if (!CORE.isTf(c.tf)) c.tf = '1h'; if (!CORE.isTf(c.wantTf)) c.wantTf = c.tf;
      if (!c.type) c.type = 'candles';
    }
    S.cells.length = 16;
    if (!Array.isArray(S.favTfs) || !S.favTfs.length) S.favTfs = CORE.DEFAULT_FAV_TFS.slice();
    if (!Array.isArray(S.watchlists) || !S.watchlists.length) S.watchlists = [{ name: T.wlDefault, syms: DEFAULT_WL.slice() }];
    S.watchlists.forEach((l) => { l.name = String(l.name || T.wlDefault).slice(0, 40); l.syms = CORE.dedupeSyms((l.syms || []).map(String)); });
    if (!(S.activeWl >= 0 && S.activeWl < S.watchlists.length)) S.activeWl = 0;
    S.active = Math.max(0, Math.min(CORE.tplCount(S.tpl) - 1, S.active | 0));
    if (S.maxed >= CORE.tplCount(S.tpl)) S.maxed = -1;
    S.rightw = Math.max(96, Math.min(480, +S.rightw || 290));
    S.drawFav = Object.assign(f.drawFav, S.drawFav || {});
    if (((st && st.v) || 0) < 2) { const n = CORE.tplCount(S.tpl); for (let k = 0; k < Math.max(1, n); k++) S.cells[k].seen = 1; }
    S.v = 2;
    return S;
  }
  let S = LS.get(KEY, null);
  if (!S) { // migrate the single-chart layout of the first release
    const old = LS.get('bc-chart:layout', null); S = freshState();
    if (old) {
      const c = S.cells[0]; if (old.sym) c.sym = old.sym; if (old.tf) c.tf = c.wantTf = old.tf; if (old.type) c.type = old.type;
      if (Array.isArray(old.indicators)) c.inds = old.indicators.map((x) => ({ uid: x.uid, id: x.id, params: x.params || {}, visible: x.visible !== false, colors: x.colors || {}, widths: x.widths || {}, styles: {}, opac: {} }));
      if (Array.isArray(old.watchlist)) S.watchlists[0].syms = old.watchlist.slice(); if (old.tz) S.tz = old.tz; if (old.magnet) S.magnet = true;
      ['upColor', 'downColor'].forEach((k, j) => { if (old[k]) c.s[j ? 'down' : 'up'] = old[k]; }); if (old.scale) c.s.scale = old.scale; if (old.grid === false) { c.s.gridV = false; c.s.gridH = false; }
    }
  }
  // ?chart2=<lz-string | raw JSON>: a whole chart state (layout, panes, watchlists …) wins over this browser's storage when it
  // has tpl + cells[]. Its codeSrc entries are adopted into the local code store only when their hash matches the source.
  try {
    const c2 = new URLSearchParams(location.search).get('chart2'); const st2 = c2 && window.BCPine ? window.BCPine.chart2Decode(c2) : null;
    if (st2) {
      if (st2.codeSrc && window.BCLayers) { for (const [h, code] of Object.entries(window.BCPine.codeAdopt(st2.codeSrc))) if (!window.BCLayers.codeStore.get(h)) window.BCLayers.codeStore.put(code); }
      delete st2.codeSrc; S = sanitize(st2);
    }
  } catch (e) { console.error('[chart] ?chart2 restore', e); }
  S = sanitize(S);
  // one-shot URL params: ?sym=&tf= (deep link), ?wl=&wlname= (share), ?chrome=0 (embed), ?hubtheme=light|dark
  const qs = new URLSearchParams(location.search);
  let pendingSym = null;
  {
    const dl = CORE.parseDeepLink(location.search); const c = S.cells[S.active];
    if (dl.sym && DATA.resolve(dl.sym)) { c.sym = DATA.resolve(dl.sym).id; } else if (dl.sym) pendingSym = dl.sym; // resolved after loadUniverse
    if (dl.tf) { const t = CORE.normTf(dl.tf) || dl.tf; if (CORE.isTf(t)) { c.tf = t; c.wantTf = t; } }
    // ?wlt= is the legacy name of ?wlname=
    const wlSearch = qs.has('wlt') && !qs.has('wlname') ? (() => { const u = new URLSearchParams(location.search); u.set('wlname', u.get('wlt')); return '?' + u; })() : location.search;
    if (qs.get('wl')) { const r = CORE.applyWatchlistShare(wlSearch, S.watchlists, S.activeWl); S.watchlists = r.lists; S.activeWl = r.activeIndex; }
    const sh = window.BCPine ? window.BCPine.shareDecode(location.search) : {};
    if (sh.cs && ['candles', 'ha', 'hollow', 'bars', 'line', 'area', 'baseline', 'renko', 'pnf', 'kagi', 'linebreak'].includes(sh.cs)) c.type = sh.cs;
    if (sh.inds && sh.inds.length) c.inds = (c.s.volume !== false ? [volInst()] : []).concat(sh.inds.filter((x) => IND.BY_ID[x.id] && x.id !== 'VOL').slice(0, 30).map((x) => ({ uid: Math.random().toString(36).slice(2, 9), id: x.id, params: Object.assign(IND.defaults(x.id), x.p), visible: true, colors: {}, widths: {}, styles: {}, opac: {} })));
    if (sh.draws && sh.draws.length) {
      const prev = LS.get(KEY_DRAW(c.sym), []); const list = Array.isArray(prev) ? prev : []; const sig = (d) => d.type + JSON.stringify(d.pts);
      const have = new Set(list.map(sig));
      LS.set(KEY_DRAW(c.sym), list.concat(sh.draws.slice(0, 200).filter((d) => !have.has(sig(d))).map((d) => ({ id: Math.random().toString(36).slice(2, 10), type: d.type, pts: d.pts, style: d.style || {}, text: d.text }))));
    }
    // ?favtf=1m,15m,4h → favourite timeframes; ?dd=<b64url JSON | JSON> → drawing default styles per tool
    const fav = qs.get('favtf'); if (fav) { const l = fav.split(',').map((x) => CORE.normTf(x.trim()) || x.trim()).filter((x) => CORE.isTf(x)); if (l.length) S.favTfs = CORE.sortTfs([...new Set(l)]); }
    const dd = qs.get('dd'); if (dd && window.BCPine) { try { const o = dd.charAt(0) === '{' ? JSON.parse(dd) : JSON.parse(window.BCPine.b64urlDec(dd)); if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (/^[a-z]{2,20}$/i.test(k) && v && typeof v === 'object') S.drawDefaults[k] = { color: v.color, width: v.width, dash: v.dash }; } catch (e) { console.warn('[chart] ?dd', e); } }
    if (qs.get('chrome') === '0') app.classList.add('is-embed');
    const ht = qs.get('hubtheme'); if (ht === 'light' || ht === 'dark') document.documentElement.dataset.theme = ht;
    const ONE_SHOT = ['chart2', 'wl', 'wlname', 'wlt', 'favtf', 'inds', 'cs', 'draws', 'dd', 'sym', 'tf'];
    if (ONE_SHOT.some((k) => qs.has(k))) { ONE_SHOT.forEach((k) => qs.delete(k)); const q = qs.toString(); history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); }
  }
  let pendingCode = null; const pendingStrat = /^#strat=/.test(location.hash); // #strat= (Quant) goes into the strategy slot
  try { pendingCode = window.BCPine ? window.BCPine.codeFromHash(location.hash) : null; } catch (e) { console.error('[chart] code from link', e); }
  if (/^#(strat|code)=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  let saveT = 0;
  // chart-cloud.js sets __bcSyncReloading after writing a synced state from another device: never save over it
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { if (!window.__bcSyncReloading) LS.set(KEY, S); }, 200); };
  const saveNow = () => { clearTimeout(saveT); if (!window.__bcSyncReloading) LS.set(KEY, S); };
  window.addEventListener('pagehide', saveNow);

  // ---------- configuration undo/redo (whole-state snapshots, max 40) ----------
  const cfgUndo = [], cfgRedo = [];
  const snapOf = () => { const c = clone(S); delete c.drawFav; delete c.rightw; return JSON.stringify(c); };
  function pushUndo(label) {
    const s = snapOf();
    if (cfgUndo.length && cfgUndo[cfgUndo.length - 1].s === s) { cfgUndo[cfgUndo.length - 1].label = label; return; }
    cfgUndo.push({ s, label, ts: Date.now() }); if (cfgUndo.length > 40) cfgUndo.shift(); cfgRedo.length = 0;
  }
  function restoreCfg(s) { const keep = { drawFav: S.drawFav, rightw: S.rightw }; S = sanitize(Object.assign(JSON.parse(s), keep)); ctx.S = S; save(); renderGrid(true); syncAll(); }
  function undoAny() {
    const p = activePane(); const dts = p ? p.drawings.undoTs() : 0; const cts = cfgUndo.length ? cfgUndo[cfgUndo.length - 1].ts : 0;
    if (!dts && !cts) return false;
    if (dts >= cts) { p.drawings.undo(); toast('↶ ' + T.undoT + ': ' + T.uDraw); return true; }
    const u = cfgUndo.pop(); cfgRedo.push({ s: snapOf(), label: u.label, ts: Date.now() }); restoreCfg(u.s); toast('↶ ' + T.undoT + ': ' + u.label); return true;
  }
  function redoAny() {
    const p = activePane(); const dts = p ? p.drawings.redoTs() : 0; const cts = cfgRedo.length ? cfgRedo[cfgRedo.length - 1].ts : 0;
    if (!dts && !cts) return false;
    if (dts >= cts) { p.drawings.redo(); toast('↷ ' + T.redoT + ': ' + T.uDraw); return true; }
    const r = cfgRedo.pop(); cfgUndo.push({ s: snapOf(), label: r.label, ts: Date.now() }); restoreCfg(r.s); toast('↷ ' + T.redoT + ': ' + r.label); return true;
  }

  // ---------- theme ----------
  const cssv = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  let TOK = {};
  function readTokens() {
    TOK = {
      dark: document.documentElement.dataset.theme !== 'light',
      bg: cssv('--color-page'), surface: cssv('--color-surface-2'), ink: cssv('--color-ink'), text: cssv('--color-chart-label'),
      grid: rgba(cssv('--color-chart-grid')), axis: cssv('--color-chart-axis'), hair: cssv('--color-hairline'),
      up: cssv('--color-up'), down: cssv('--color-down'), accent: cssv('--color-accent'), nav: cssv('--color-nav'), info: cssv('--color-info'), warn: cssv('--color-warn'), mark: cssv('--color-mark'),
      font: '"Be Vietnam Pro", ui-sans-serif, system-ui, sans-serif',
    };
  }
  readTokens();
  function themeFor(s) {
    const th = Object.assign({}, TOK);
    if (s && s.bg) {
      const light = CORE.bgLum(toHex(s.bg)) > 0.55;
      Object.assign(th, { bg: s.bg, dark: !light, text: light ? '#3a3833' : '#cfcec8', grid: light ? '#eeede8' : '#1b1b1f', hair: light ? '#d2d0c8' : '#2c2c32', ink: light ? '#121110' : '#f7f6f2', surface: light ? '#ffffff' : '#1b1b1f', axis: light ? '#6b6963' : '#8e8e93' });
    }
    if (s) { if (s.text) th.text = s.text; if (s.gridColor) th.grid = s.gridColor; if (s.scaleBorder) th.hair = s.scaleBorder; if (s.up) th.up = s.up; if (s.down) th.down = s.down; }
    th.css = (v) => (v && String(v).startsWith('--') ? (v === '--color-up' ? th.up : v === '--color-down' ? th.down : cssv(v)) : v);
    th.onAccent = (c) => (lum(c) > 0.55 ? '#121110' : '#ffffff');
    return th;
  }
  // theme presets (BackComTrader palette; "Theo giao diện" follows the site's light/dark tokens)
  const PRESETS = [
    { id: 'site', name: T.presetSite, s: { bg: '', up: '', down: '' } },
    { id: 'dark', name: T.presetDark, s: { bg: '#0b0b0c', up: '#33d17a', down: '#ff5f57' } },
    { id: 'darkmono', name: T.presetDarkMono, s: { bg: '#0b0b0c', up: '#d4d3ce', down: '#6e6e76' } },
    { id: 'light', name: T.presetLight, s: { bg: '#ffffff', up: '#0e7a43', down: '#c42b2b' } },
    { id: 'lightmono', name: T.presetLightMono, s: { bg: '#ffffff', up: '#6b7280', down: '#1f2937' } },
  ];

  // ---------- formatting ----------
  const LOC = LANG === 'vi' ? 'vi-VN' : 'en-GB';
  const tzOpt = () => (S.tz && S.tz !== 'local' ? { timeZone: S.tz } : {});
  function fmtTime(sec, mode) {
    const d = new Date(sec * 1000), o = tzOpt();
    try {
      if (mode === 'time') return d.toLocaleTimeString(LOC, Object.assign({ hour: '2-digit', minute: '2-digit', hour12: false }, o));
      if (mode === 'date') return d.toLocaleDateString(LOC, Object.assign({ day: '2-digit', month: '2-digit', year: '2-digit' }, o));
      if (mode === 'daymonth') return d.toLocaleDateString(LOC, Object.assign({ day: '2-digit', month: '2-digit' }, o));
      if (mode === 'month') return d.toLocaleDateString(LOC, Object.assign({ month: 'short' }, o));
      if (mode === 'year') return d.toLocaleDateString(LOC, Object.assign({ year: 'numeric' }, o));
      return d.toLocaleString(LOC, Object.assign({ day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }, o));
    } catch (e) { return d.toISOString().slice(0, 16).replace('T', ' '); }
  }
  const symLabel = (s) => (s ? (s.provider === 'ratio' ? s.short : s.disp || s.id) : '');
  const fmtQuote = (id, v) => { const s = DATA.resolve(id); if (v == null || isNaN(v)) return '—'; const src = s && s.cat === 'forex' ? 'forex' : 'crypto'; return CORE.fmtHud(v, src, s && s.dp != null ? s.dp : undefined); };

  // ---------- panes & layout ----------
  const gridEl = $('#ch-grid');
  const panes = []; // index = cell index
  let hoverPane = null, syncing = false, hiddenPage = document.hidden;
  const activePane = () => panes[S.active] || panes.find(Boolean);
  const visibleCells = () => {
    const n = CORE.tplCount(S.tpl);
    if (isMobile()) { const m = Math.max(1, Math.min(n, S.mobileN || 1)); if (m === 1) return [Math.min(S.active, n - 1)]; return Array.from({ length: m }, (_, k) => k); }
    if (S.maxed >= 0 && S.maxed < n) return [S.maxed];
    return Array.from({ length: n }, (_, k) => k);
  };
  const ctx = {
    LWC, DATA, IND, CORE, T, LANG, S, esc, ic, rgba, brand: BRAND,
    theme: (s) => themeFor(s), fmtTime, isMobile, hidden: () => hiddenPage, paneCount: () => visibleCells().length, tplCount: () => CORE.tplCount(S.tpl),
    toast: (m) => toast(m), promptText: (title, init) => promptDialog(title, init), save: () => save(), pushUndo: (l) => pushUndo(l),
    onActivate: (p) => activate(p), toggleMax: (k) => { S.maxed = S.maxed === k ? -1 : k; save(); renderGrid(); },
    onSymbol: (p) => { if (p === activePane()) { syncTopbar(); renderInfo(); updateSource(); } markWlActive(); },
    onLoaded: (p) => { if (p === activePane()) { syncTopbar(); renderInfo(); updateSource(); refreshMtf(); if (pendingCode && p.layers) { const c = pendingCode; pendingCode = null; if (pendingStrat) { if (p.layers.setStrategyCode(c, QUANT_LABEL)) toast(T.stQuantApplied); } else if (p.layers.addCode(c, T.ccImported)) toast(T.ccImportedToast); } } refreshQuoteSubs(); },
    onCrosshair: (src, param) => {
      if (!S.syncCross || syncing || src !== hoverPane) return;
      syncing = true;
      const price = param && param.point && src.series ? src.series.coordinateToPrice(param.point.y) : null;
      for (const p of panes) { if (!p || p === src) continue; if (param && param.time != null && param.point) p.setCrosshair(param.time, price, src.sym.id); else p.clearCrosshair(); }
      syncing = false;
    },
    onRange: (src) => {
      if (!S.syncTime || syncing || (src !== hoverPane && src !== activePane())) return;
      if (rangeRaf) return;
      rangeRaf = requestAnimationFrame(() => { rangeRaf = 0; const r = src.getRange(); if (!r) return; syncing = true; for (const p of panes) if (p && p !== src) p.setRange(r); syncing = false; });
    },
    onTick: (sym, price) => checkAlerts(sym, price),
    onDrawChange: (p, list) => {
      LS.set(KEY_DRAW(p.sym.id), list);
      if (S.syncDraw) for (const q of panes) if (q && q !== p && drawKey(q.sym.id) === drawKey(p.sym.id)) q.drawings.load(clone(list));
    },
    loadDraw: (sym) => LS.get(KEY_DRAW(sym), []),
    onTool: (tool, p) => { syncRail(tool); if (tool === 'cursor' && isMobile()) app.classList.remove('tools-open'); },
    openSearch: () => openSearch(''), openSettings: (p) => openSettings(p), openIndSettings: (p, uid) => openIndSettings(p, uid),
    openDrawEdit: (p, d, level) => openDrawEdit(p, d, level), openDrawCtx: (p, d, x, y) => openDrawCtx(p, d, x, y),
    drawDefaults: (type) => (S.drawDefaults || {})[type] || {}, rememberDraw: (type, st) => { S.drawDefaults[type] = { color: st.color, width: st.width, dash: st.dash }; save(); },
    alertsFor: (sym) => ALERTS.filter((a) => a.sym === sym).concat(CLOUD() ? CLOUD().linesFor(sym) : []), alertsHidden: () => S.alertsHidden, alertsLocked: () => S.alertsLocked,
    moveAlert: (id, price) => { if (isSrv(id)) { if (CLOUD()) CLOUD().moveServer(id, price).then(() => toast(T.alertMoved + ' ' + fmtQuote(activePane().sym.id, +price))); return; } const a = ALERTS.find((x) => x.id === id); if (a) { a.price = +price; a.active = true; saveAlerts(); toast(T.alertMoved + ' ' + fmtQuote(a.sym, a.price)); } },
    editAlert: (id) => (isSrv(id) && window.BCHub && window.BCHub.open ? window.BCHub.open('notify') : openAlerts(id)), createAlert: (sym, price) => addAlert({ sym, price, cond: 'cross' }),
    openPaneCtx: (p, info) => openPaneCtx(p, info), openLayerSettings: (p, lid) => openLayerSettings(p, lid), openCodeEditor: (p, lid) => openCodeEditor(p, lid),
  };
  let rangeRaf = 0;
  const drawKey = (s) => String(s).replace(/^[a-z]+:/i, '').toUpperCase();

  function treeFor(tpl) {
    const saved = S.trees[tpl];
    if (saved && JSON.stringify(CORE.treeLeaves(saved)) === JSON.stringify(CORE.treeLeaves(CORE.tplTree(tpl)))) return saved;
    S.trees[tpl] = CORE.tplTree(tpl); return S.trees[tpl];
  }
  function renderGrid(reload) {
    const vis = visibleCells();
    if (!vis.includes(S.active)) S.active = vis[0];
    // destroy panes that are no longer shown (frees memory and sockets)
    panes.forEach((p, k) => { if (p && (!vis.includes(k) || reload)) { p.destroy(); panes[k] = null; } });
    gridEl.innerHTML = '';
    const fresh = [];
    const mount = (k) => { let p = panes[k]; if (!p) { const c = S.cells[k]; if (!c.seen) { if (S.defaultTheme) c.s = Object.assign({}, DEF_SETTINGS, clone(S.defaultTheme)); c.seen = 1; } p = window.BCChartPane.create(ctx, k); panes[k] = p; fresh.push(p); attachHover(p); } return p.el; };
    let node;
    if (vis.length === 1) node = mount(vis[0]);
    else if (isMobile()) node = buildSplit({ t: 'split', dir: 'col', kids: vis.map((k) => ({ t: 'leaf', i: k })), sizes: (S.mobileSizes.length === vis.length ? S.mobileSizes : vis.map(() => 1 / vis.length)) }, mount, true);
    else node = buildSplit(treeFor(S.tpl), mount, false);
    gridEl.appendChild(node);
    gridEl.classList.toggle('is-multi', vis.length > 1);
    panes.forEach((p, k) => { if (p) p.setActive(k === S.active && vis.length > 1); });
    for (const p of fresh) p.load();
    panes.forEach((p) => { if (p && !fresh.includes(p)) { p.renderLegend(); } });
    syncTopbar();
  }
  function buildSplit(node, mount, mobile) {
    if (node.t === 'leaf') return mount(node.i);
    const box = document.createElement('div'); box.className = 'ch-split ch-split-' + node.dir;
    node.kids.forEach((kid, k) => {
      if (k) {
        const dv = document.createElement('div'); dv.className = 'ch-div ch-div-' + node.dir; dv.setAttribute('role', 'separator');
        dv.addEventListener('pointerdown', (e) => startDivider(e, node, k, box, mobile)); box.appendChild(dv);
      }
      const w = document.createElement('div'); w.className = 'ch-slot'; w.style.flex = `${node.sizes[k]} 1 0`;
      w.appendChild(buildSplit(kid, mount, mobile)); box.appendChild(w);
    });
    return box;
  }
  function startDivider(e, node, k, box, mobile) {
    e.preventDefault(); const dv = e.currentTarget; dv.setPointerCapture(e.pointerId);
    const slots = [...box.children].filter((c) => c.classList.contains('ch-slot'));
    const rect = box.getBoundingClientRect(); const horiz = node.dir === 'row'; const total = horiz ? rect.width : rect.height;
    const a = node.sizes[k - 1], b = node.sizes[k]; const start = horiz ? e.clientX : e.clientY; let raf = 0;
    const move = (ev) => {
      const d = ((horiz ? ev.clientX : ev.clientY) - start) / total * node.sizes.reduce((s, v) => s + v, 0);
      const na = Math.max(0.08, a + d), nb = Math.max(0.08, b - d); if (na + nb > a + b + 1e-9) return;
      node.sizes[k - 1] = na; node.sizes[k] = nb;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; slots[k - 1].style.flex = `${na} 1 0`; slots[k].style.flex = `${nb} 1 0`; });
    };
    const up = () => { dv.removeEventListener('pointermove', move); dv.removeEventListener('pointerup', up); if (mobile) S.mobileSizes = node.sizes.slice(); save(); };
    dv.addEventListener('pointermove', move); dv.addEventListener('pointerup', up);
  }
  function attachHover(p) {
    p.el.addEventListener('pointerenter', () => { hoverPane = p; });
    p.el.addEventListener('pointerleave', () => { if (hoverPane === p) { hoverPane = null; if (S.syncCross) panes.forEach((q) => { if (q && q !== p) q.clearCrosshair(); }); } });
  }
  function activate(p) {
    if (!p || S.active === p.i) return;
    S.active = p.i; save();
    panes.forEach((q, k) => { if (q) q.setActive(k === S.active && visibleCells().length > 1); });
    syncAll(); refreshMtf();
  }
  function setTemplate(tpl) {
    if (tpl === S.tpl) return;
    pushUndo(T.uLayout); S.tpl = tpl; S.maxed = -1; if (S.active >= CORE.tplCount(tpl)) S.active = 0;
    save(); renderGrid(); closeMenus();
  }
  let lastMobile = isMobile();
  window.addEventListener('resize', () => { const m = isMobile(); if (m !== lastMobile) { lastMobile = m; renderGrid(); panes.forEach((p) => p && p.chart.applyOptions({ layout: { fontSize: m ? 12 : 11 } })); } panes.forEach((p) => p && p.layoutPaneLegends()); });

  // ---------- symbol / timeframe / type ----------
  const targets = (sync) => (sync ? visibleCells().map((k) => panes[k]).filter(Boolean) : [activePane()].filter(Boolean));
  function setSymbol(id, opts = {}) {
    const s = DATA.resolve(id); if (!s) { toast(T.noSymbol); return false; }
    const ps = targets(S.syncSym); if (!ps.length) return false;
    if (ps.every((p) => p.cell.sym === s.id)) return true;
    pushUndo(T.uSym + ' (' + symLabel(s) + ')');
    for (const p of ps) { p.cell.sym = s.id; p.load(); }
    save(); markWlActive(); return true;
  }
  function setTf(tf) {
    const p = activePane(); if (!p || !CORE.isTf(tf)) return closeMenus();
    if (!p.allowed(tf)) { toast(T.tfDisabled.replace('{tf}', CORE.tfLabel(tf))); return; }
    const ps = targets(S.syncInt).filter((q) => q.allowed(tf));
    if (ps.every((q) => q.cell.tf === tf)) return closeMenus();
    pushUndo(T.uTf + ' ' + CORE.tfLabel(tf));
    for (const q of ps) { q.cell.tf = tf; q.cell.wantTf = tf; q.load(); }
    save(); closeMenus(); syncTopbar();
  }
  function setType(type) {
    const p = activePane(); if (!p) return;
    pushUndo(T.uType); p.cell.type = type; save(); closeMenus(); p.buildMain(); p.renderLegend(); syncTopbar();
  }
  function stepSymbol(dir) {
    const list = wlSyms(); if (!list.length) return;
    const cur = activePane() ? activePane().cell.sym : '';
    let k = list.findIndex((x) => (DATA.resolve(x) || {}).id === cur);
    k = k < 0 ? (dir > 0 ? 0 : list.length - 1) : (k + dir + list.length) % list.length;
    setSymbol(list[k]);
  }
  function stepTf(dir) {
    const p = activePane(); if (!p) return;
    const favs = CORE.sortTfs(S.favTfs).filter((t) => p.allowed(t)); if (!favs.length) return;
    let k = favs.indexOf(p.cell.tf); k = k < 0 ? 0 : Math.max(0, Math.min(favs.length - 1, k + dir));
    setTf(favs[k]);
  }

  // ---------- top bar ----------
  const TYPES = [['candles', 'candles'], ['ha', 'ha'], ['hollow', 'hollow'], ['bars', 'bars'], ['line', 'line'], ['area', 'area'], ['baseline', 'baseline'], ['renko', 't-renko'], ['pnf', 't-pnf'], ['kagi', 't-kagi'], ['linebreak', 't-lb']];
  function syncTopbar() {
    const p = activePane(); if (!p) return;
    const c = p.cell; const sym = DATA.resolve(c.sym) || p.sym;
    $('#ch-sym-name').textContent = symLabel(sym);
    const favs = CORE.sortTfs(S.favTfs);
    $('#ch-tfs').innerHTML = favs.map((id) => `<button type="button" class="ch-pill${id === c.tf ? ' is-on' : ''}" data-tf="${id}"${p.allowed(id) ? '' : ` disabled title="${esc(T.tfDisabled.replace('{tf}', CORE.tfLabel(id)))}"`}>${CORE.tfLabel(id)}</button>`).join('');
    const inFav = favs.includes(c.tf); $('#ch-tf-cur').textContent = inFav ? '' : CORE.tfLabel(c.tf); $('.ch-tf-more').classList.toggle('is-on', !inFav);
    renderTfMenu();
    $('#ch-menu-type').innerHTML = TYPES.map(([id, icon]) => `<button type="button" class="ch-mi${id === c.type ? ' is-on' : ''}" data-type="${id}">${ic(icon)}${esc(T['t_' + id])}</button>`).join('');
    const ty = TYPES.find((x) => x[0] === c.type) || TYPES[0];
    $('#ch-type-ic').innerHTML = ic(ty[1]); $('#ch-type-lbl').textContent = T['ts_' + c.type] || T['t_' + c.type];
    $('#ch-layout-ic').innerHTML = tplIcon(S.tpl);
    $('#ch-live-dot').classList.toggle('is-live', !!p.bars.length && sym && sym.provider !== 'ratio' && p.sessionLive(Date.now() / 1000));
    const n = ALERTS.filter((a) => a.active).length; const badge = $('#ch-alert-n'); badge.textContent = n || ''; badge.hidden = !n;
    $('#ch-undo').disabled = false;
  }
  function renderTfMenu() {
    const p = activePane(); if (!p) return; const c = p.cell;
    const all = CORE.TF_ALL.concat(S.customTfs.filter((x) => !CORE.TF_ALL.includes(x)));
    const groups = CORE.TF_GROUPS.map(([g, u]) => [g, CORE.sortTfs(all.filter((t) => CORE.tfUnit(t) === u))]);
    $('#ch-menu-tf').innerHTML = groups.filter(([, list]) => list.length).map(([g, list]) => `<div class="ch-mh">${esc(T['g' + g])}</div>` + list.map((t) => {
      const dis = !p.allowed(t); const custom = !CORE.TF_ALL.includes(t);
      return `<div class="ch-mi ch-mi-tf${t === c.tf ? ' is-on' : ''}"><button type="button" class="ch-star${S.favTfs.includes(t) ? ' is-on' : ''}" data-fav="${t}" aria-label="★">${ic('star')}</button><button type="button" class="ch-mi-main" data-tf="${t}"${dis ? ` disabled title="${esc(T.tfDisabled.replace('{tf}', CORE.tfLabel(t)))}"` : ''}>${CORE.tfLabel(t)}</button>${custom ? `<button type="button" class="ch-star" data-tfdel="${t}" title="${esc(T.remove)}">${ic('x')}</button>` : ''}</div>`;
    }).join('')).join('') + `<form class="ch-tf-add" id="ch-tf-add"><span>${esc(T.addTf)}</span><input type="number" min="1" max="999" value="2" id="ch-tf-n" aria-label="n"><select id="ch-tf-u" aria-label="unit"><option value="m">m</option><option value="h" selected>h</option><option value="d">d</option><option value="w">w</option></select><button type="submit" class="ch-btn ch-btn-accent">${esc(T.add)}</button></form>`;
  }
  function tplIcon(id) {
    const rects = []; const walk = (n, x, y, w, h) => { if (n.t === 'leaf') { rects.push([x, y, w, h]); return; } let o = 0; const tot = n.sizes.reduce((s, v) => s + v, 0); n.kids.forEach((k, j) => { const f = n.sizes[j] / tot; if (n.dir === 'row') walk(k, x + o * w, y, w * f, h); else walk(k, x, y + o * h, w, h * f); o += f; }); };
    walk(CORE.tplTree(id), 1, 1, 26, 18);
    return `<svg class="ch-tpl-ic" viewBox="0 0 28 20" aria-hidden="true">${rects.map(([x, y, w, h]) => `<rect x="${(x + 0.6).toFixed(1)}" y="${(y + 0.6).toFixed(1)}" width="${Math.max(1, w - 1.2).toFixed(1)}" height="${Math.max(1, h - 1.2).toFixed(1)}" rx="1"/>`).join('')}</svg>`;
  }
  function renderLayoutMenu() {
    const byN = {}; CORE.TEMPLATES.forEach((t) => { const n = CORE.tplCount(t); (byN[n] = byN[n] || []).push(t); });
    const sync = [['syncSym', T.syncSym], ['syncInt', T.syncInt], ['syncCross', T.syncCross], ['syncTime', T.syncTime], ['syncDraw', T.syncDraw]];
    const n = CORE.tplCount(S.tpl);
    if (isMobile()) { // phones stack 1–4 panes vertically, so the desktop templates are noise here
      const cur = Math.max(1, Math.min(n, S.mobileN || 1));
      const stack = (k) => `<svg class="ch-tpl-ic" viewBox="0 0 28 20" aria-hidden="true">${Array.from({ length: k }, (_, j) => `<rect x="1.6" y="${(1.6 + j * (18 / k)).toFixed(1)}" width="24.8" height="${Math.max(1, 18 / k - 1.2).toFixed(1)}" rx="1"/>`).join('')}</svg>`;
      $('#ch-menu-layout').innerHTML = `<div class="ch-mh">${esc(T.mobilePanes)}</div><div class="ch-mob-n ch-mob-pick">${[1, 2, 3, 4].map((k) => `<button type="button" class="ch-mob-opt${cur === k ? ' is-on' : ''}" data-mobn="${k}" aria-pressed="${cur === k}">${stack(k)}<span>${k}</span></button>`).join('')}</div>
        <div class="ch-mh">${esc(T.sync)}</div>${sync.map(([k, l]) => `<label class="ch-mi ch-check"><input type="checkbox" data-sync="${k}"${S[k] ? ' checked' : ''}>${esc(l)}</label>`).join('')}`;
      return;
    }
    $('#ch-menu-layout').innerHTML = `<div class="ch-tpl-grid">${Object.entries(byN).map(([k, list]) => `<div class="ch-tpl-row"><span class="ch-tpl-n">${k}</span>${list.map((t) => `<button type="button" class="ch-tpl${t === S.tpl ? ' is-on' : ''}" data-tpl="${t}" title="${t}">${tplIcon(t)}</button>`).join('')}</div>`).join('')}</div>
      <div class="ch-mh">${esc(T.sync)}</div>${sync.map(([k, l]) => `<label class="ch-mi ch-check"><input type="checkbox" data-sync="${k}"${S[k] ? ' checked' : ''}>${esc(l)}</label>`).join('')}
      <div class="ch-mh">${esc(T.mobilePanes)}</div><div class="ch-mob-n">${Array.from({ length: Math.min(4, n) }, (_, k) => `<button type="button" class="ch-chip${(S.mobileN || 1) === k + 1 ? ' is-on' : ''}" data-mobn="${k + 1}">${k + 1}</button>`).join('')}</div>`;
  }

  // ---------- menus ----------
  function openMenu(name, anchor) {
    const m = $('#ch-menu-' + name); const open = m.hidden; closeMenus(); if (!open) return;
    if (name === 'layout') renderLayoutMenu();
    if (name === 'draw') renderDrawMenu();
    if (name === 'tf') renderTfMenu();
    m.hidden = false; anchor.setAttribute('aria-expanded', 'true');
    const r = anchor.getBoundingClientRect(); const w = m.offsetWidth;
    m.style.top = Math.round(r.bottom + 4) + 'px';
    m.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - w - 8, r.left))) + 'px';
  }
  function closeMenus() { $$('.ch-menu').forEach((m) => { m.hidden = true; }); $$('[data-dd]').forEach((b) => b.setAttribute('aria-expanded', 'false')); closeFly(); closeCtx(); }
  app.addEventListener('click', (e) => {
    const t = e.target;
    const tfb = t.closest('[data-tf]'); if (tfb && !tfb.disabled) return setTf(tfb.dataset.tf);
    const fav = t.closest('[data-fav]');
    if (fav) { pushUndo(T.uFav); S.favTfs = CORE.favToggle(S.favTfs, fav.dataset.fav); save(); syncTopbar(); $('#ch-menu-tf').hidden = false; return; }
    const tdel = t.closest('[data-tfdel]'); if (tdel) { const x = tdel.dataset.tfdel; S.customTfs = S.customTfs.filter((y) => y !== x); if (S.favTfs.length > 1) S.favTfs = S.favTfs.filter((y) => y !== x); save(); syncTopbar(); $('#ch-menu-tf').hidden = false; return; }
    const ty = t.closest('[data-type]'); if (ty) return setType(ty.dataset.type);
    const tp = t.closest('[data-tpl]'); if (tp) return setTemplate(tp.dataset.tpl);
    const mn = t.closest('[data-mobn]'); if (mn) { const want = +mn.dataset.mobn; if (CORE.tplCount(S.tpl) < want) { const tp2 = CORE.TEMPLATES.find((x) => CORE.tplCount(x) === want); if (tp2) { pushUndo(T.uLayout); S.tpl = tp2; S.maxed = -1; syncTopbar(); } } S.mobileN = want; S.mobileSizes = []; save(); renderLayoutMenu(); if (isMobile()) renderGrid(); return; }
    const dt = t.closest('[data-dtool]'); if (dt) { closeMenus(); return pickTool(dt.dataset.dtool); }
    const dd = t.closest('[data-dd]'); if (dd) return openMenu(dd.dataset.dd, dd);
    const sh = t.closest('[data-shot]'); if (sh) { closeMenus(); const [m, sc] = sh.dataset.shot.split(':'); return m === 'share' ? copyShare(activePane()) : snapshot(m, sc || 'pane'); }
    if (!t.closest('.ch-menu') && !t.closest('.ch-fly') && !t.closest('.ch-ctx') && !t.closest('[data-fly]')) closeMenus();
  });
  app.addEventListener('change', (e) => {
    const sy = e.target.closest('[data-sync]'); if (sy) { pushUndo(T.uSync); S[sy.dataset.sync] = sy.checked; save(); if (!S.syncCross) panes.forEach((p) => p && p.clearCrosshair()); return; }
  });
  app.addEventListener('submit', (e) => {
    if (e.target.id !== 'ch-tf-add') return; e.preventDefault();
    const r = CORE.customTfAdd($('#ch-tf-n').value + $('#ch-tf-u').value, S.customTfs, S.favTfs);
    if (!r.accepted) { toast(T.badTf); return; }
    pushUndo(T.uFav); S.customTfs = r.customTfs; S.favTfs = r.favs; save(); setTf(r.tf); syncTopbar();
  });
  $('#ch-sym').addEventListener('click', () => openSearch(''));
  $('#ch-ind-btn').addEventListener('click', () => openIndicators());
  $('#ch-settings-btn').addEventListener('click', () => openSettings(activePane()));
  $('#ch-help-btn').addEventListener('click', openHelp);
  $('#ch-alert-btn').addEventListener('click', () => openAlerts());
  $('#ch-undo').addEventListener('click', () => { if (!undoAny()) toast(T.nothingUndo); });
  $('#ch-redo').addEventListener('click', () => { if (!redoAny()) toast(T.nothingRedo); });

  // theme sync with the site
  const themeBtn = $('#ch-theme');
  const syncThemeBtn = () => { themeBtn.innerHTML = ic(TOK.dark ? 'sun' : 'moon'); };
  themeBtn.addEventListener('click', () => { const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; document.documentElement.dataset.theme = next; try { localStorage.setItem('bc-theme', next); } catch (e) { /* noop */ } });
  function applySiteTheme() { readTokens(); syncThemeBtn(); panes.forEach((p) => p && p.applyTheme()); }
  new MutationObserver(applySiteTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.addEventListener('storage', (e) => { if (e.key === 'bc-theme' && e.newValue) document.documentElement.dataset.theme = e.newValue; });
  syncThemeBtn();

  // fullscreen
  const fullBtn = $('#ch-full');
  const toggleFull = () => { if (document.fullscreenElement) document.exitFullscreen(); else if (app.requestFullscreen) app.requestFullscreen().catch(() => {}); };
  fullBtn.addEventListener('click', toggleFull);
  document.addEventListener('fullscreenchange', () => { fullBtn.innerHTML = ic(document.fullscreenElement ? 'compress' : 'expand'); app.classList.toggle('is-full', !!document.fullscreenElement); });

  // watchlist panel toggle + resize handle (--right-w, clamp 96..480, compact < 180)
  function syncSide() { app.classList.toggle('side-closed', !S.wlOpen); $('#ch-wl-toggle').setAttribute('aria-pressed', S.wlOpen); app.style.setProperty('--right-w', S.rightw + 'px'); app.classList.toggle('wl-compact', S.rightw < 180); }
  $('#ch-wl-toggle').addEventListener('click', () => { S.wlOpen = !S.wlOpen; save(); syncSide(); });
  $('#ch-rhandle').addEventListener('pointerdown', (e) => {
    e.preventDefault(); const h = e.currentTarget; h.setPointerCapture(e.pointerId); const sx = e.clientX, sw = S.rightw; let raf = 0;
    const mv = (ev) => { S.rightw = Math.max(96, Math.min(480, sw + (sx - ev.clientX))); if (!raf) raf = requestAnimationFrame(() => { raf = 0; syncSide(); }); };
    const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); save(); };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up);
  });
  syncSide();

  // ---------- drawing rail, flyouts, favourites bar ----------
  const GROUPS = [
    ['lines', ['tline', 'ray', 'extline', 'hray', 'hline', 'vline', 'crossline', 'arrow', 'infoline', 'channel', 'linreg', 'avwap', 'path']],
    ['shapes', ['rect', 'ellipse', 'triangle', 'range', 'arrowup', 'arrowdown']],
    ['fib', ['fib', 'fibext', 'fibfan', 'fibtime', 'fibchannel']],
    ['fork', ['pitchfork', 'schiff', 'modschiff', 'insidefork']],
    ['gann', ['gannfan', 'gannbox']],
    ['patterns', ['xabcd', 'abcd', 'hns', 'elliott', 'elliottabc']],
    ['text', ['text', 'callout', 'pricelabel']],
    ['position', ['long', 'short']],
  ];
  const toolName = (t) => T['tool_' + t] || t;
  const groupOf = (t) => (GROUPS.find((g) => g[1].includes(t)) || [])[0];
  function renderRail() {
    const btn = (attrs, icon, title, extra = '') => `<button type="button" class="ch-tool${extra}" ${attrs} title="${esc(title)}" aria-label="${esc(title)}">${ic(icon)}</button>`;
    let h = btn('data-tool="cursor"', 'cursor', T.tool_cursor + ' (Esc)', ' is-on');
    h += btn('data-act="favbar"', 'star', T.favBar);
    for (const [g, list] of GROUPS) { const last = S.railLast[g] && list.includes(S.railLast[g]) ? S.railLast[g] : list[0]; h += `<div class="ch-rg" data-group="${g}">${btn(`data-tool="${last}" data-g="${g}"`, 't-' + last, toolName(last))}<button type="button" class="ch-rg-more" data-fly="${g}" aria-label="${esc(T['g_' + g])}">${ic('chev')}</button></div>`; }
    h += btn('data-tool="brush"', 't-brush', toolName('brush')) + btn('data-tool="vprofile"', 't-vprofile', toolName('vprofile')) + btn('data-tool="measure"', 't-measure', toolName('measure') + ' (Shift + drag)') + btn('data-tool="alert"', 'bell', toolName('alert'));
    h += '<span class="ch-tools-sep"></span>';
    h += btn('data-act="magnet"', 'magnet', T.magnet) + btn('data-act="hide"', 'eye', T.hideDraw + ' (Shift+D)') + btn('data-act="hideInd"', 'ind-off', T.hideInds + ' (Shift+I)') + btn('data-act="hideAlerts"', 'bell-off', T.hideAlerts + ' (Shift+A)') + btn('data-act="lockAlerts"', 'lock-bell', T.lockAlerts) + btn('data-act="lock"', 'lock', T.lockDraw) + btn('data-act="clear"', 'trash', T.clearDraw);
    $('#ch-tools').innerHTML = h; syncRail();
  }
  function syncRail(tool) {
    const p = activePane(); const cur = tool || (p ? p.drawings.tool : 'cursor');
    $$('#ch-tools [data-tool]').forEach((b) => b.classList.toggle('is-on', b.dataset.tool === cur));
    const set = (act, on) => { const b = $(`#ch-tools [data-act="${act}"]`); if (b) { b.classList.toggle('is-on', !!on); b.setAttribute('aria-pressed', !!on); } };
    set('magnet', S.magnet); set('hide', p && p.cell.drawsHidden); set('hideInd', p && p.cell.indsHidden); set('hideAlerts', S.alertsHidden); set('lockAlerts', S.alertsLocked); set('lock', S.drawLocked); set('favbar', S.drawFav.visible);
    $$('.ch-fav-tools [data-tool]').forEach((b) => b.classList.toggle('is-on', b.dataset.tool === cur));
  }
  function pickTool(t) {
    const p = activePane(); if (!p) return;
    const g = groupOf(t); if (g) { S.railLast[g] = t; save(); const b = $(`#ch-tools [data-g="${g}"]`); if (b) { b.dataset.tool = t; b.innerHTML = ic('t-' + t); b.title = toolName(t); } }
    p.drawings.setTool(p.drawings.tool === t && t !== 'cursor' ? 'cursor' : t);
    closeFly();
  }
  function toggleAct(act) {
    const p = activePane();
    if (act === 'magnet') { S.magnet = !S.magnet; panes.forEach((q) => q && q.drawings.setMagnet(S.magnet)); }
    else if (act === 'hide') { if (p) p.setDrawHidden(!p.cell.drawsHidden); }
    else if (act === 'hideInd') { if (p) { p.cell.indsHidden = !p.cell.indsHidden; p.rebuildIndicators(); } }
    else if (act === 'hideAlerts') { S.alertsHidden = !S.alertsHidden; panes.forEach((q) => q && q.drawings.redraw()); }
    else if (act === 'lockAlerts') S.alertsLocked = !S.alertsLocked;
    else if (act === 'lock') { S.drawLocked = !S.drawLocked; panes.forEach((q) => q && q.drawings.setLocked(S.drawLocked)); }
    else if (act === 'favbar') { S.drawFav.visible = !S.drawFav.visible; renderFavBar(); }
    else if (act === 'clear') { confirmDialog(T.clearConfirm).then((ok) => ok && p && p.drawings.clear()); return; }
    save(); syncRail();
  }
  $('#ch-tools').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.fly) { openFly(b.dataset.fly, b); return; }
    if (b.dataset.tool) { pickTool(b.dataset.tool); return; }
    if (b.dataset.act) toggleAct(b.dataset.act);
  });
  const flyEl = $('#ch-fly');
  function openFly(g, anchor) {
    if (!flyEl.hidden && flyEl.dataset.g === g) { closeFly(); return; }
    closeMenus();
    const list = (GROUPS.find((x) => x[0] === g) || [])[1] || [];
    flyEl.dataset.g = g;
    flyEl.innerHTML = `<div class="ch-mh">${esc(T['g_' + g])}</div>` + list.map((t) => `<div class="ch-mi ch-fly-row"><button type="button" class="ch-fly-pick" data-pick="${t}">${ic('t-' + t)}<span>${esc(toolName(t))}</span></button><button type="button" class="ch-star${S.drawFav.favorites.includes(t) ? ' is-on' : ''}" data-favtool="${t}" title="${esc(T.favBar)}">${ic('star')}</button></div>`).join('');
    flyEl.hidden = false;
    const r = anchor.getBoundingClientRect();
    flyEl.style.left = Math.round(isMobile() ? Math.max(8, Math.min(window.innerWidth - 240, r.left)) : r.right + 6) + 'px';
    flyEl.style.top = Math.round(isMobile() ? Math.max(8, r.top - flyEl.offsetHeight - 6) : Math.max(8, Math.min(window.innerHeight - flyEl.offsetHeight - 8, r.top - 6))) + 'px';
  }
  function closeFly() { if (flyEl) flyEl.hidden = true; }
  flyEl.addEventListener('click', (e) => {
    const pk = e.target.closest('[data-pick]'); if (pk) return pickTool(pk.dataset.pick);
    const fv = e.target.closest('[data-favtool]'); if (fv) { toggleFavTool(fv.dataset.favtool); fv.classList.toggle('is-on', S.drawFav.favorites.includes(fv.dataset.favtool)); }
  });
  function toggleFavTool(t) { const f = S.drawFav.favorites; S.drawFav.favorites = f.includes(t) ? f.filter((x) => x !== t) : f.concat(t); save(); renderFavBar(); }
  function renderDrawMenu() {
    $('#ch-menu-draw').innerHTML = GROUPS.map(([g, list]) => `<div class="ch-mh">${esc(T['g_' + g])}</div>` + list.map((t) => `<button type="button" class="ch-mi" data-dtool="${t}">${ic('t-' + t)}${esc(toolName(t))}</button>`).join('')).join('') +
      `<div class="ch-mh">${esc(T.more)}</div>` + ['brush', 'vprofile', 'measure', 'alert'].map((t) => `<button type="button" class="ch-mi" data-dtool="${t}">${ic(t === 'alert' ? 'bell' : 't-' + t)}${esc(toolName(t))}</button>`).join('');
  }
  const favEl = $('#ch-favbar');
  function renderFavBar() {
    const f = S.drawFav;
    favEl.hidden = !f.visible;
    favEl.innerHTML = `<span class="ch-fav-drag" title="${esc(T.dragMove)}">${ic('drag')}</span><span class="ch-fav-tools">${f.favorites.map((t) => `<button type="button" class="ch-tool" data-tool="${t}" title="${esc(toolName(t))}">${ic(t === 'cursor' ? 'cursor' : t === 'alert' ? 'bell' : 't-' + t)}</button>`).join('')}</span>
      <button type="button" class="ch-tool" data-favpick title="${esc(T.favPick)}">${ic('star')}</button><button type="button" class="ch-tool" data-favhide title="${esc(T.hide)}">${ic('x')}</button>`;
    if (bootWl) requestAnimationFrame(placeFavBar); else placeFavBar(); // boot: measure in the first frame, not mid-script
    syncRail();
  }
  function placeFavBar() {
    const st = $('#ch-stage').getBoundingClientRect(); const w = favEl.offsetWidth || 300, h = favEl.offsetHeight || 40;
    const x = Math.max(0, Math.min(1, S.drawFav.position.x)), y = Math.max(0, Math.min(1, S.drawFav.position.y));
    favEl.style.left = Math.round(Math.max(4, Math.min(st.width - w - 4, x * st.width - w / 2))) + 'px';
    favEl.style.top = Math.round(Math.max(4, Math.min(st.height - h - 4, y * st.height - h / 2))) + 'px';
  }
  favEl.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tool) return pickTool(b.dataset.tool);
    if (b.hasAttribute('data-favhide')) { S.drawFav.visible = false; save(); renderFavBar(); return; }
    if (b.hasAttribute('data-favpick')) openFavPicker();
  });
  favEl.addEventListener('pointerdown', (e) => {
    const hnd = e.target.closest('.ch-fav-drag'); if (!hnd) return;
    e.preventDefault(); hnd.setPointerCapture(e.pointerId); const st = $('#ch-stage').getBoundingClientRect();
    const mv = (ev) => { S.drawFav.position = { x: Math.max(0, Math.min(1, (ev.clientX - st.left) / st.width)), y: Math.max(0, Math.min(1, (ev.clientY - st.top) / st.height)) }; placeFavBar(); };
    const up = () => { hnd.removeEventListener('pointermove', mv); hnd.removeEventListener('pointerup', up); save(); };
    hnd.addEventListener('pointermove', mv); hnd.addEventListener('pointerup', up);
  });
  function openFavPicker() {
    const all = ['cursor'].concat(...GROUPS.map((g) => g[1]), ['brush', 'vprofile', 'measure', 'alert']);
    openDialog('is-set', `${head(T.favPick)}<div class="ch-dlg-form ch-favpick">${all.map((t) => `<label class="ch-field ch-field-check"><input type="checkbox" data-ft="${t}"${S.drawFav.favorites.includes(t) ? ' checked' : ''}><span>${esc(toolName(t))}</span></label>`).join('')}</div>`);
    box.onchange = (e) => { const c = e.target.closest('[data-ft]'); if (c) toggleFavTool(c.dataset.ft); };
  }
  new ResizeObserver(() => placeFavBar()).observe($('#ch-stage'));

  // ---------- watchlists ----------
  const wl = () => S.watchlists[S.activeWl];
  const isSec = (x) => String(x).startsWith('§');
  const secLevel = (x) => String(x).match(/^§+/)[0].length;
  const secName = (x) => String(x).replace(/^§+/, '');
  const wlSyms = () => wl().syms.filter((x) => !isSec(x));
  const quotes = {}, baseline = {}, dirty = new Set();
  function wlRows() {
    const syms = wl().syms; const filter = S.wlFlagFilter;
    if (filter) return syms.filter((x) => !isSec(x) && S.wlFlags[(DATA.resolve(x) || {}).id || x] === filter).map((x) => ({ sym: x, idx: syms.indexOf(x) }));
    const out = []; const stack = [];
    syms.forEach((x, idx) => {
      if (isSec(x)) { if (!S.wlGroup) return; const lv = secLevel(x); while (stack.length && stack[stack.length - 1].lv >= lv) stack.pop(); const hiddenBy = stack.some((s) => s.collapsed); const collapsed = !!S.wlCollapsed[S.activeWl + ':' + idx]; if (!hiddenBy) out.push({ sec: true, name: secName(x), lv, idx, collapsed }); stack.push({ lv, collapsed: collapsed || hiddenBy }); return; }
      if (stack.some((s) => s.collapsed)) return;
      out.push({ sym: x, idx });
    });
    return out;
  }
  function renderWatchlist() {
    if (bootWl) return; // built right after the first candles (afterFirstCandle)
    const sel = $('#ch-wl-pick'); sel.innerHTML = S.watchlists.map((l, k) => `<option value="${k}"${k === S.activeWl ? ' selected' : ''}>${esc(l.name)}</option>`).join('');
    const scroll = $('#ch-wl').scrollTop;
    const cur = activePane() ? activePane().cell.sym : '';
    $('#ch-wl').innerHTML = wlRows().map((r) => {
      if (r.sec) return `<li class="ch-wlsec" data-idx="${r.idx}" style="--lv:${r.lv - 1}"><button type="button" class="ch-wlsec-t" data-sec="${r.idx}">${ic(r.collapsed ? 'chev-r' : 'chev')}<span>${esc(r.name)}</span></button></li>`;
      const s = DATA.resolve(r.sym); if (!s) return `<li class="ch-wli is-bad" data-idx="${r.idx}"><span class="ch-wls"><b>${esc(r.sym)}</b><small>${esc(T.noSymbol)}</small></span><span></span><span></span><button type="button" class="ch-wlx" data-rm="${r.idx}" aria-label="${esc(T.remove)}">${ic('x')}</button></li>`;
      const flag = S.wlFlags[s.id];
      return `<li class="ch-wli${s.id === cur ? ' is-on' : ''}" data-sym="${esc(s.id)}" data-idx="${r.idx}" draggable="true"${flag ? ` style="--flag:${flag}"` : ''}>
        <span class="ch-wls"><b>${esc(!s.disp && s.short && s.provider === 'binance' ? s.short : symLabel(s))}</b>${S.wlFullName ? `<small>${esc(LANG === 'vi' && s.vi ? s.vi : s.name)}</small>` : ''}</span>
        <span class="ch-wlp" data-q="last"></span><span class="ch-wlc" data-q="chg"></span>
        <button type="button" class="ch-wlx" data-rm="${r.idx}" aria-label="${esc(T.remove)}">${ic('x')}</button></li>`;
    }).join('') || `<li class="ch-sempty">${esc(T.wlEmpty)}</li>`;
    $('#ch-wl').scrollTop = scroll;
    // flag filter bar: only when at least one flag is used
    const used = CORE.FLAG_COLORS.filter((c) => wlSyms().some((x) => S.wlFlags[(DATA.resolve(x) || {}).id] === c));
    if (S.wlFlagFilter && !used.includes(S.wlFlagFilter)) { S.wlFlagFilter = ''; }
    $('#ch-wl-flags').hidden = !used.length;
    $('#ch-wl-flags').innerHTML = used.length ? `<button type="button" class="ch-chip${!S.wlFlagFilter ? ' is-on' : ''}" data-ff="">${esc(T.all)}</button>` + used.map((c) => `<button type="button" class="ch-flagf${S.wlFlagFilter === c ? ' is-on' : ''}" data-ff="${c}" style="--flag:${c}" aria-label="flag"></button>`).join('') : '';
    renderChips();
    for (const id of Object.keys(quotes)) paintQuote(id);
  }
  function renderChips() {
    const cur = activePane() ? activePane().cell.sym : '';
    $('#ch-wl-chips').innerHTML = wlSyms().map((x) => { const s = DATA.resolve(x); if (!s) return ''; return `<button type="button" class="ch-wchip${s.id === cur ? ' is-on' : ''}" data-sym="${esc(s.id)}"><b>${esc(!s.disp && s.short && s.provider === 'binance' ? s.short : symLabel(s))}</b><span class="ch-wlc" data-q="chg"></span></button>`; }).join('') + `<button type="button" class="ch-wchip ch-wchip-add" data-wladd aria-label="${esc(T.addSymbol)}">${ic('plus')}</button>`;
    for (const id of Object.keys(quotes)) paintQuote(id);
  }
  function markWlActive() { const cur = activePane() ? activePane().cell.sym : ''; $$('#ch-wl li[data-sym], #ch-wl-chips [data-sym]').forEach((li) => li.classList.toggle('is-on', li.dataset.sym === cur)); }
  function pctOf(id) {
    const q = quotes[id]; if (!q || q.last == null) return null;
    const b = baseline[id]; if (b && b.open) return CORE.pctChange(q.last, b.open).pct;
    return q.chgPct != null && !isNaN(q.chgPct) ? q.chgPct : null;
  }
  // rows / flash: from the 1-s repaint below — one DOM query for all symbols, and the up/down flash is restarted in the
  // next frame for every row at once instead of a forced reflow (offsetWidth) per row
  function paintQuote(id, prevLast, rows, flash) {
    const q = quotes[id]; if (!q) return; const pct = pctOf(id);
    for (const li of rows ? rows.get(id) || [] : $$(`[data-sym="${CSS.escape(id)}"]`, app)) {
      const p = $('[data-q=last]', li), c = $('[data-q=chg]', li);
      if (p) { p.textContent = fmtQuote(id, q.last); if (prevLast != null && q.last !== prevLast) { p.classList.remove('flash-up', 'flash-dn'); const k = q.last > prevLast ? 'flash-up' : 'flash-dn'; if (flash) flash.push([p, k]); else { void p.offsetWidth; p.classList.add(k); } } }
      if (c) { if (pct != null) { const r = CORE.pctChange(100 + pct, 100); c.textContent = r.text; c.className = 'ch-wlc ' + (pct >= 0 ? 'up' : 'dn'); } else { c.textContent = ''; } }
    }
  }
  function setQuote(id, q) {
    const old = quotes[id] || {}; const merged = Object.assign({}, old, q);
    if (q.chgPct === undefined && old.prev && merged.last) merged.chgPct = (merged.last - old.prev) / old.prev * 100;
    quotes[id] = merged; if (merged.last != null) { checkAlerts(id, merged.last); }
    dirty.add(id); dirty.prevs = dirty.prevs || {}; if (!(id in dirty.prevs)) dirty.prevs[id] = old.last;
  }
  setInterval(() => { // paint dirty rows at most once per second
    if (!dirty.size) return; const prevs = dirty.prevs || {};
    const rows = new Map(); for (const li of $$('[data-sym]', app)) { const k = li.dataset.sym; if (!rows.has(k)) rows.set(k, []); rows.get(k).push(li); }
    const flash = [];
    for (const id of dirty) { paintQuote(id, prevs[id], rows, flash); if (activePane() && id === activePane().cell.sym) renderInfo(); }
    if (flash.length) requestAnimationFrame(() => flash.forEach(([p, k]) => p.classList.add(k)));
    dirty.clear(); dirty.prevs = {};
  }, 1000);
  let unQuotes = null, quoteTimer = 0, quoteSig = '';
  function quoteIds() { return [...new Set(wlSyms().map((x) => (DATA.resolve(x) || {}).id).filter(Boolean).concat(panes.filter(Boolean).map((p) => p.cell.sym), ALERTS.filter((a) => a.active).map((a) => a.sym)))]; }
  async function refreshQuotes() { if (hiddenPage) return; const ids = quoteIds(); const q = await DATA.getQuotes(ids); for (const [id, v] of Object.entries(q)) setQuote(id, v); }
  async function refreshBaselines() { // crypto % change is measured from today's UTC daily open
    const day = Math.floor(Date.now() / 86400000);
    for (const id of quoteIds()) {
      const s = DATA.resolve(id); if (!s || s.provider !== 'binance' || (baseline[id] && baseline[id].day === day)) continue;
      try { const b = await DATA.getBars(id, '1d', { limit: 1 }); if (b.length) { baseline[id] = { day, open: b[b.length - 1].open }; dirty.add(id); } } catch (e) { /* keep exchange % */ }
    }
  }
  function refreshQuoteSubs(force) {
    const ids = quoteIds(); const sig = ids.join(',');
    if (!force && sig === quoteSig && unQuotes) return; quoteSig = sig;
    if (unQuotes) unQuotes(); unQuotes = null;
    if (hiddenPage) return;
    unQuotes = DATA.subscribeQuotes(ids, (id, q) => setQuote(id, q));
    refreshQuotes(); refreshBaselines();
    clearInterval(quoteTimer); quoteTimer = setInterval(refreshQuotes, 9000);
  }
  $('#ch-wl-pick').addEventListener('change', (e) => { pushUndo(T.uWl); S.activeWl = +e.target.value; S.wlFlagFilter = ''; save(); renderWatchlist(); refreshQuoteSubs(); });
  $('#ch-wl-flags').addEventListener('click', (e) => { const b = e.target.closest('[data-ff]'); if (!b) return; S.wlFlagFilter = b.dataset.ff; save(); renderWatchlist(); });
  function onWlClick(e) {
    const rm = e.target.closest('[data-rm]'); if (rm) { pushUndo(T.uWl); wl().syms.splice(+rm.dataset.rm, 1); save(); renderWatchlist(); refreshQuoteSubs(); return; }
    const sec = e.target.closest('[data-sec]'); if (sec) { const k = S.activeWl + ':' + sec.dataset.sec; S.wlCollapsed[k] = !S.wlCollapsed[k]; save(); renderWatchlist(); return; }
    if (e.target.closest('[data-wladd]')) return openSearch('', true);
    const li = e.target.closest('[data-sym]'); if (li) { setSymbol(li.dataset.sym); if (isMobile()) closeSheet(); }
  }
  $('#ch-wl').addEventListener('click', onWlClick); $('#ch-wl-chips').addEventListener('click', onWlClick);
  let dragIdx = null;
  $('#ch-wl').addEventListener('dragstart', (e) => { const li = e.target.closest('li[data-idx]'); dragIdx = li ? +li.dataset.idx : null; if (li) li.classList.add('is-drag'); });
  $('#ch-wl').addEventListener('dragend', () => { dragIdx = null; $$('#ch-wl li').forEach((l) => l.classList.remove('is-drag', 'is-over')); });
  $('#ch-wl').addEventListener('dragover', (e) => { if (dragIdx == null) return; e.preventDefault(); const li = e.target.closest('li[data-idx]'); $$('#ch-wl li').forEach((l) => l.classList.toggle('is-over', l === li)); });
  $('#ch-wl').addEventListener('drop', (e) => { e.preventDefault(); const li = e.target.closest('li[data-idx]'); if (!li || dragIdx == null) return; moveWl(dragIdx, +li.dataset.idx); });
  function moveWl(from, to) { if (from === to) return; pushUndo(T.uWl); const a = wl().syms; const [x] = a.splice(from, 1); a.splice(to, 0, x); save(); renderWatchlist(); } // dropped row takes the target's place
  // context menu: right-click (desktop) / long-press (touch)
  const ctxEl = $('#ch-ctx');
  function openCtxMenu(x, y, html, onClick) {
    closeMenus(); ctxEl.innerHTML = html; ctxEl.hidden = false; ctxEl.onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) { onClick(b.dataset.c, b); closeCtx(); } };
    const w = ctxEl.offsetWidth, h = ctxEl.offsetHeight;
    ctxEl.style.left = Math.round(Math.max(6, Math.min(window.innerWidth - w - 6, x))) + 'px'; ctxEl.style.top = Math.round(Math.max(6, Math.min(window.innerHeight - h - 6, y))) + 'px';
  }
  function closeCtx() { if (ctxEl) ctxEl.hidden = true; }
  function wlContext(li, x, y) {
    const idx = +li.dataset.idx; const entry = wl().syms[idx]; const sec = isSec(entry); const s = !sec && DATA.resolve(entry);
    const flags = s ? `<div class="ch-ctx-flags">${CORE.FLAG_COLORS.map((c) => `<button type="button" class="ch-flagf${S.wlFlags[s.id] === c ? ' is-on' : ''}" data-c="flag:${c}" style="--flag:${c}" aria-label="flag"></button>`).join('')}<button type="button" class="ch-flagf is-none" data-c="flag:" aria-label="${esc(T.clearFlag)}">${ic('x')}</button></div>` : '';
    openCtxMenu(x, y, `${flags}<button type="button" class="ch-mi" data-c="addsec">${ic('plus')}${esc(T.addSection)}</button>${sec ? `<button type="button" class="ch-mi" data-c="rensec">${ic('pen')}${esc(T.renameSection)}</button><button type="button" class="ch-mi" data-c="rmsec">${ic('trash')}${esc(T.removeSection)}</button>` : `<button type="button" class="ch-mi" data-c="rm">${ic('trash')}${esc(T.remove)}</button>`}`, async (c) => {
      if (c.startsWith('flag:')) { const col = c.slice(5); if (col) S.wlFlags[s.id] = col; else delete S.wlFlags[s.id]; save(); renderWatchlist(); return; }
      if (c === 'addsec') { const v = await promptDialog(T.sectionName, ''); if (v && v.trim()) { pushUndo(T.uWl); wl().syms.splice(idx, 0, '§' + v.trim().slice(0, 40)); save(); renderWatchlist(); } return; }
      if (c === 'rensec') { const v = await promptDialog(T.sectionName, secName(entry)); if (v && v.trim()) { pushUndo(T.uWl); wl().syms[idx] = '§'.repeat(secLevel(entry)) + v.trim().slice(0, 40); save(); renderWatchlist(); } return; }
      if (c === 'rmsec' || c === 'rm') { pushUndo(T.uWl); wl().syms.splice(idx, 1); save(); renderWatchlist(); refreshQuoteSubs(); }
    });
  }
  $('#ch-wl').addEventListener('contextmenu', (e) => { const li = e.target.closest('li[data-idx]'); if (!li) return; e.preventDefault(); wlContext(li, e.clientX, e.clientY); });
  let lpT = 0;
  $('#ch-wl').addEventListener('touchstart', (e) => { const li = e.target.closest('li[data-idx]'); if (!li) return; const t = e.touches[0]; lpT = setTimeout(() => wlContext(li, t.clientX, t.clientY), 500); }, { passive: true });
  ['touchend', 'touchmove', 'touchcancel'].forEach((ev) => $('#ch-wl').addEventListener(ev, () => clearTimeout(lpT), { passive: true }));
  $('#ch-wl-add').addEventListener('click', () => openSearch('', true));
  $('#ch-wl-manage').addEventListener('click', openWlManager);
  $('#ch-wl-close').addEventListener('click', closeSheet);

  function openWlManager() {
    let edit = -1;
    const render = () => {
      box.innerHTML = `${head(T.wlManage)}<div class="ch-dlg-form ch-wlm">
        <div class="ch-wlm-lists">${S.watchlists.map((l, k) => `<div class="ch-wlm-list${k === S.activeWl ? ' is-on' : ''}" data-li="${k}">${edit === k ? `<input class="ch-wlm-name" value="${esc(l.name)}" maxlength="40" data-ren="${k}" aria-label="${esc(T.rename)}">` : `<button type="button" class="ch-wlm-pick" data-lpick="${k}">${esc(l.name)} <small>${l.syms.filter((x) => !isSec(x)).length}</small></button>`}
          <button type="button" class="ch-icon ch-icon-sm" data-lren="${k}" title="${esc(T.rename)}">${ic('pen')}</button><button type="button" class="ch-icon ch-icon-sm" data-ldel="${k}" title="${esc(T.deleteList)}"${S.watchlists.length < 2 ? ' disabled' : ''}>${ic('trash')}</button></div>`).join('')}
          <button type="button" class="ch-btn ch-btn-ghost" data-lnew>${ic('plus')}${esc(T.newList)}</button></div>
        <details class="ch-wlm-bulk"><summary>${esc(T.bulkImport)}</summary><textarea id="ch-wlm-ta" rows="3" placeholder="${esc(T.bulkHint)}"></textarea><button type="button" class="ch-btn ch-btn-accent" data-bulk>${esc(T.importBtn)}</button></details>
        <div class="ch-wlm-opts"><label class="ch-field-check"><input type="checkbox" data-opt="wlFullName"${S.wlFullName ? ' checked' : ''}>${esc(T.fullName)}</label><label class="ch-field-check"><input type="checkbox" data-opt="wlGroup"${S.wlGroup ? ' checked' : ''}>${esc(T.groups)}</label></div>
        <ul class="ch-wlm-syms" id="ch-wlm-syms">${wl().syms.map((x, k) => { const sec = isSec(x); const s = !sec && DATA.resolve(x); const flag = s && S.wlFlags[s.id]; return `<li class="ch-wlm-row${sec ? ' is-sec' : ''}" data-k="${k}"><span class="ch-wlm-h" data-h="${k}" aria-label="drag">⠿</span><span class="ch-wlm-s">${esc(sec ? secName(x) : s ? symLabel(s) : x)}</span>${s ? `<button type="button" class="ch-flagf${flag ? ' is-on' : ''}" data-cyc="${k}" style="--flag:${flag || 'transparent'}" aria-label="flag"></button>` : '<span></span>'}<button type="button" class="ch-icon ch-icon-sm" data-srm="${k}" aria-label="${esc(T.remove)}">${ic('x')}</button></li>`; }).join('')}</ul></div>`;
      const inp = box.querySelector('[data-ren]'); if (inp) { inp.focus(); inp.select(); }
    };
    openDialog('is-set ch-wlm-box', ''); render();
    box.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.lpick != null) { S.activeWl = +b.dataset.lpick; save(); render(); renderWatchlist(); refreshQuoteSubs(); }
      else if (b.dataset.lren != null) { edit = +b.dataset.lren; render(); }
      else if (b.dataset.ldel != null) { const k = +b.dataset.ldel; confirmInline(T.deleteListQ, () => { pushUndo(T.uWl); S.watchlists.splice(k, 1); S.activeWl = Math.min(S.activeWl, S.watchlists.length - 1); save(); render(); renderWatchlist(); refreshQuoteSubs(); }); }
      else if (b.hasAttribute('data-lnew')) { pushUndo(T.uWl); S.watchlists.push({ name: `${T.wlDefaultBase} ${S.watchlists.length + 1}`, syms: [] }); S.activeWl = S.watchlists.length - 1; edit = S.activeWl; save(); render(); renderWatchlist(); }
      else if (b.hasAttribute('data-bulk')) { const toks = CORE.splitTokens($('#ch-wlm-ta').value).map((x) => (DATA.resolve(x) || {}).id).filter(Boolean); if (toks.length) { pushUndo(T.uWl); wl().syms = CORE.dedupeSyms(wl().syms.concat(toks)); save(); render(); renderWatchlist(); refreshQuoteSubs(); toast(T.imported.replace('{n}', toks.length)); } }
      else if (b.dataset.srm != null) { pushUndo(T.uWl); wl().syms.splice(+b.dataset.srm, 1); save(); render(); renderWatchlist(); }
      else if (b.dataset.cyc != null) { const s = DATA.resolve(wl().syms[+b.dataset.cyc]); if (s) { const cur = CORE.FLAG_COLORS.indexOf(S.wlFlags[s.id]); const nx = CORE.FLAG_COLORS[cur + 1]; if (nx) S.wlFlags[s.id] = nx; else delete S.wlFlags[s.id]; save(); render(); renderWatchlist(); } }
    };
    box.onchange = (e) => { const o = e.target.closest('[data-opt]'); if (o) { S[o.dataset.opt] = o.checked; save(); renderWatchlist(); } };
    box.onkeydown = (e) => { const r = e.target.closest('[data-ren]'); if (!r) return; if (e.key === 'Enter') { e.preventDefault(); const v = r.value.trim().slice(0, 40); if (v) { pushUndo(T.uWl); S.watchlists[+r.dataset.ren].name = v; save(); } edit = -1; render(); renderWatchlist(); } if (e.key === 'Escape') { e.stopPropagation(); edit = -1; render(); } };
    // touch-friendly reorder with the ⠿ handle (pointer events)
    box.onpointerdown = (e) => {
      const h = e.target.closest('[data-h]'); if (!h) return; e.preventDefault();
      const from = +h.dataset.h; const rows = $$('.ch-wlm-row', box); const row = rows[from]; row.classList.add('is-drag'); h.setPointerCapture(e.pointerId); let to = from;
      const mv = (ev) => { const y = ev.clientY; to = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; }); if (to < 0) to = rows.length; rows.forEach((r, k) => r.classList.toggle('is-over', k === to)); };
      const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); if (to !== from && to !== from + 1) { pushUndo(T.uWl); const a = wl().syms; const [x] = a.splice(from, 1); a.splice(to > from ? to - 1 : to, 0, x); save(); renderWatchlist(); } render(); };
      h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up);
    };
  }
  function confirmInline(msg, fn) { // in-dialog confirmation row (keeps the manager open)
    const old = box.querySelector('.ch-inline-q'); if (old) old.remove();
    const d = document.createElement('div'); d.className = 'ch-inline-q'; d.innerHTML = `<span>${esc(msg)}</span><button type="button" class="ch-btn ch-btn-danger">${esc(T.ok)}</button>`;
    d.querySelector('button').onclick = (e) => { e.stopPropagation(); fn(); }; box.querySelector('.ch-dlg-form').prepend(d);
  }

  // ---------- info card + source ----------
  function renderInfo() {
    const p = activePane(); if (!p) return; const SYM = p.sym; const q = quotes[SYM.id] || {}; const f = DATA.feedOf(SYM);
    const last = q.last != null ? q.last : p.lastPrice(); const pct = pctOf(SYM.id);
    $('#ch-info').innerHTML = `<div class="ch-info-head"><span class="ch-cat">${esc(T[SYM.cat] || SYM.cat)}</span><b>${esc(symLabel(SYM))}</b></div>
      <div class="ch-info-name">${esc(LANG === 'vi' && SYM.vi ? SYM.vi : SYM.name)}</div>
      <div class="ch-info-px"><span>${fmtQuote(SYM.id, last)}</span>${pct != null ? `<em class="${pct >= 0 ? 'up' : 'dn'}">${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%</em>` : ''}</div>
      <dl class="ch-info-dl">${q.high != null ? `<dt>${esc(T.range24)}</dt><dd>${fmtQuote(SYM.id, q.low)} – ${fmtQuote(SYM.id, q.high)}</dd>` : ''}${q.vol ? `<dt>${esc(T.vol24)}</dt><dd>$${CORE.fmtVol(q.vol)}</dd>` : ''}
        <dt>${esc(T.source)}</dt><dd>${esc(SYM.provider === 'ratio' ? T.ratio : f.fallback ? f.label : DATA.providers[f.provider].label + ' · ' + f.ref)}</dd></dl>
      ${f.note ? `<p class="ch-info-note${f.fallback ? ' is-proxy' : ''}">${ic('info')}<span>${esc(f.note[LANG] || '')}</span></p>` : ''}`;
  }
  function updateSource() {
    const p = activePane(); if (!p) return; const SYM = p.sym; const f = DATA.feedOf(SYM);
    const stream = SYM.provider !== 'ratio'; const live = stream && p.sessionLive(Date.now() / 1000);
    const srcTxt = SYM.provider === 'ratio' ? T.ratio + ' · ' + SYM.legs.map((l) => symLabel(DATA.resolve(l)) || l).join(' / ') : f.fallback ? f.label : f.provider === 'market' ? f.srcLabel + ' · ' + symLabel(SYM) : DATA.providers[f.provider].label + ' · ' + f.ref;
    $('#ch-src').innerHTML = `<span class="ch-live-dot${live ? ' is-live' : ''}"></span>${esc(T.source)}: <b>${esc(srcTxt)}</b> · ${esc(live ? T.live : stream ? T.mktClosed : T.delayed)}${f.fallback ? ` · <em>${esc(T.proxy)}</em>` : ''}`;
  }
  function syncAll() { syncTopbar(); renderInfo(); updateSource(); renderWatchlist(); syncRail(); }

  // ---------- MTF confluence card (own data: EMA20/EMA50 structure on 1H / 4H / 1D → 7 confluence states + gauge) ----------
  const MTF_TFS = ['1h', '4h', '1d'];
  let mtfTimer = 0, mtfToken = 0; const mtfState = { codes: null, k: 'neutral', zone: null, rule: 0, label: '—', sym: '', live: false, status: '' };
  function mtfPaint(p) {
    const box2 = $('#ch-mtf'); if (!box2) return; const X2 = window.BCPine; const codes = mtfState.codes;
    const has = !!codes && codes.some((c) => c !== null);
    let k = 'neutral', label = '—', detail = codes ? T.mtfNoData.replace('{sym}', mtfState.sym) : '', zone = null, rule = 0;
    if (has) { const cc = codes.map((c) => (c == null ? 0 : c)); const r = X2.mtfConfluence(cc); k = r.k; rule = r.rule; label = T['mtfL' + r.rule]; detail = T['mtfD' + r.rule]; zone = X2.mtfZone(cc); }
    Object.assign(mtfState, { k, zone, rule, label });
    const card = box2.querySelector('.ch-mtf-card'); card.className = 'ch-mtf-card is-' + k; card.querySelector('.ch-mtf-label').textContent = label; card.querySelector('.ch-mtf-detail').textContent = detail;
    box2.querySelector('.ch-mtf-needle').setAttribute('transform', `rotate(${zone == null ? 0 : 36 * (zone - 2)} 100 100)`);
    box2.querySelectorAll('.ch-mtf-arc').forEach((a, z) => a.classList.toggle('is-on', z === zone));
    const live = has && !!p && p.sessionLive(Date.now() / 1000); mtfState.live = live;
    box2.dataset.k = k; box2.classList.toggle('is-live', live);
    mtfState.status = !codes ? T.mtfLoading : !has ? 'n/a' : live ? T.mtfLive : T.mtfClosed; box2.querySelector('.ch-mtf-status').textContent = mtfState.status;
    const fab = $('#ch-mtf-fab'); if (fab) { fab.dataset.k = k; fab.classList.toggle('is-live', live); }
  }
  async function refreshMtf() {
    const p = activePane(); const box2 = $('#ch-mtf'); if (!p || !box2) return;
    app.classList.toggle('mtf-off', !S.mtf);
    if (!S.mtf && !isMobile()) return;
    const my = ++mtfToken; const sym = p.sym; const X2 = window.BCPine;
    mtfState.sym = symLabel(sym); mtfState.codes = null;
    box2.querySelector('.ch-mtf-sym').textContent = symLabel(sym);
    const rows = box2.querySelector('.ch-mtf-rows');
    rows.innerHTML = MTF_TFS.map((t) => `<div class="ch-mtf-row" data-mtf="${t}"><b>${CORE.tfLabel(t).toUpperCase()}</b><span class="ch-mtf-st is-neutral">…</span><span class="ch-mtf-v"></span></div>`).join('');
    mtfPaint(p);
    const codes = [null, null, null];
    await Promise.all(MTF_TFS.map(async (t, j) => {
      const row = rows.querySelector(`[data-mtf="${t}"]`);
      if (!DATA.supports(sym, t) || !CORE.tfAllowed(t, sym.kind)) { row.querySelector('.ch-mtf-st').textContent = '—'; return; }
      try {
        const bars = await DATA.getBars(sym.id, t, { limit: 300 }); if (my !== mtfToken) return;
        const r = CORE.mtfTrend(bars); const rsi = IND.rsiCalc(bars.map((b) => b.close), 14); const rv = rsi[rsi.length - 1];
        codes[j] = X2.MTF_STATE_CODE[r.state] != null ? X2.MTF_STATE_CODE[r.state] : 0;
        const st = row.querySelector('.ch-mtf-st'); st.className = 'ch-mtf-st is-' + r.state; st.textContent = X2.mtfChip('', codes[j]).trim() + ' ' + T['mtf_' + r.state];
        row.querySelector('.ch-mtf-v').textContent = rv != null ? `RSI ${rv.toFixed(0)}` : '';
        row.title = r.ema20 ? `EMA20 ${p.fmt(r.ema20)} · EMA50 ${p.fmt(r.ema50)}` : '';
      } catch (e) { row.querySelector('.ch-mtf-st').textContent = '—'; }
    }));
    if (my !== mtfToken) return;
    mtfState.codes = codes; mtfState.chips = MTF_TFS.map((t, j) => X2.mtfChip(CORE.tfLabel(t).toUpperCase(), codes[j])); mtfPaint(p);
    clearTimeout(mtfTimer); mtfTimer = setTimeout(refreshMtf, 5 * 60000);
  }
  $('#ch-mtf-toggle').addEventListener('click', () => { S.mtf = !S.mtf; save(); $('#ch-mtf-toggle').setAttribute('aria-pressed', S.mtf); refreshMtf(); });
  $('#ch-mtf-fab').addEventListener('click', () => { app.classList.toggle('mtf-sheet'); if (app.classList.contains('mtf-sheet')) refreshMtf(); });

  // ---------- price alerts (local; browser notification + sound; persisted) ----------
  let ALERTS = LS.get(KEY_ALERTS, []); if (!Array.isArray(ALERTS)) ALERTS = [];
  const lastPx = {};
  function saveAlerts() { LS.set(KEY_ALERTS, ALERTS); panes.forEach((p) => p && p.drawings.redraw()); syncTopbar(); refreshQuoteSubs(); if (CLOUD()) CLOUD().alertsChanged(); }
  // account cloud (chart-cloud.js): alerts mirrored to the server so they fire with the tab closed; "srv:" lines = hub price rules
  const CLOUD = () => window.BCChartCloud || null;
  const isSrv = (id) => String(id).startsWith('srv:');
  let audio = null;
  function unlockAudio() { try { if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch (e) { audio = null; } }
  function beep() {
    try {
      unlockAudio(); if (!audio) return; const t0 = audio.currentTime;
      [[880, 0], [660, 0.18], [880, 0.36]].forEach(([f, dt]) => { const o = audio.createOscillator(), g = audio.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.25, t0 + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.16); o.connect(g).connect(audio.destination); o.start(t0 + dt); o.stop(t0 + dt + 0.17); });
    } catch (e) { /* audio blocked */ }
  }
  function requestNotify() { try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {}); } catch (e) { /* noop */ } }
  function addAlert(a) {
    unlockAudio(); requestNotify();
    const s = DATA.resolve(a.sym); if (!s || !(+a.price > 0)) { toast(T.badAlert); return null; }
    const al = { id: Math.random().toString(36).slice(2, 10), sym: s.id, price: +a.price, cond: a.cond || 'cross', note: String(a.note || '').slice(0, 80), repeat: !!a.repeat, active: true, created: Date.now(), fired: 0 };
    ALERTS.push(al); saveAlerts(); toast(T.alertCreated.replace('{sym}', symLabel(s)).replace('{p}', fmtQuote(s.id, al.price)));
    return al;
  }
  function checkAlerts(sym, price) {
    const prev = lastPx[sym]; lastPx[sym] = price; if (prev == null || prev === price) return;
    let changed = false;
    for (const a of ALERTS) {
      if (!a.active || a.sym !== sym) continue;
      const up = prev < a.price && price >= a.price, dn = prev > a.price && price <= a.price;
      if ((a.cond === 'cross' && (up || dn)) || (a.cond === 'up' && up) || (a.cond === 'down' && dn)) { fireAlert(a, price); changed = true; }
    }
    if (changed) saveAlerts();
  }
  function fireAlert(a, price) {
    a.fired = (a.fired || 0) + 1; a.lastFired = Date.now(); if (!a.repeat) a.active = false;
    const s = DATA.resolve(a.sym); const msg = `${symLabel(s)} ${T['cond_' + a.cond]} ${fmtQuote(a.sym, a.price)} (${fmtQuote(a.sym, price)})${a.note ? ' — ' + a.note : ''}`;
    toast('🔔 ' + msg, 6000); beep();
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification(BRAND + ' — ' + T.alertFired, { body: msg, tag: 'bc-alert-' + a.id }); } catch (e) { /* noop */ }
    ALERT_LOG.unshift({ t: Date.now(), msg }); ALERT_LOG.length = Math.min(ALERT_LOG.length, 30);
  }
  const ALERT_LOG = [];
  function openAlerts(focusId) {
    const p = activePane(); const sym = p ? p.sym : DATA.resolve('XAUUSD'); const last = p && p.lastPrice();
    const editing = focusId ? ALERTS.find((a) => a.id === focusId) : null;
    const perm = 'Notification' in window ? Notification.permission : 'unsupported';
    const render = () => {
      box.innerHTML = `${head(T.alerts)}<form class="ch-dlg-form" id="ch-alf">
        <div class="ch-field"><label for="ch-al-sym">${esc(T.symbol)}</label><input id="ch-al-sym" value="${esc(editing ? editing.sym : sym.id)}" autocomplete="off" spellcheck="false"></div>
        <div class="ch-field"><label for="ch-al-cond">${esc(T.alertCond)}</label><select id="ch-al-cond">${['cross', 'up', 'down'].map((c) => `<option value="${c}"${(editing ? editing.cond : 'cross') === c ? ' selected' : ''}>${esc(T['cond_' + c])}</option>`).join('')}</select></div>
        <div class="ch-field"><label for="ch-al-price">${esc(T.alertPrice)}</label><input id="ch-al-price" type="number" step="any" inputmode="decimal" value="${editing ? editing.price : last != null ? (+last).toFixed(p.dp) : ''}"></div>
        <div class="ch-field"><label for="ch-al-note">${esc(T.alertNote)}</label><input id="ch-al-note" maxlength="80" value="${esc(editing ? editing.note : '')}"></div>
        <div class="ch-field ch-field-check"><input type="checkbox" id="ch-al-rep"${editing && editing.repeat ? ' checked' : ''}><label for="ch-al-rep">${esc(T.alertRepeat)}</label></div>
        ${perm === 'denied' ? `<p class="ch-info-note is-proxy">${ic('info')}<span>${esc(T.notifDenied)}</span></p>` : ''}
        <div class="ch-dlg-foot">${editing ? `<button type="button" class="ch-btn" data-aldel="${editing.id}">${esc(T.delete)}</button><span class="ch-grow"></span>` : ''}<button type="submit" class="ch-btn ch-btn-accent">${esc(editing ? T.save : T.addAlert)}</button></div>
        <div class="ch-mh">${esc(T.alertList)} (${ALERTS.length})</div>
        <ul class="ch-al-list">${ALERTS.map((a) => `<li class="ch-al${a.active ? '' : ' is-off'}" data-al="${a.id}"><span class="ch-al-dot"></span><b>${esc(symLabel(DATA.resolve(a.sym)) || a.sym)}</b><span>${esc(T['cond_' + a.cond])} ${fmtQuote(a.sym, a.price)}</span><small>${esc(a.note || '')}${a.fired ? ` · ${T.firedN.replace('{n}', a.fired)}` : ''}</small>
          <button type="button" class="ch-icon ch-icon-sm" data-altog="${a.id}" title="${esc(a.active ? T.pause : T.resume)}">${ic(a.active ? 'bell' : 'bell-off')}</button><button type="button" class="ch-icon ch-icon-sm" data-aledit="${a.id}" title="${esc(T.edit)}">${ic('pen')}</button><button type="button" class="ch-icon ch-icon-sm" data-aldel="${a.id}" title="${esc(T.delete)}">${ic('trash')}</button></li>`).join('') || `<li class="ch-sempty">${esc(T.noAlerts)}</li>`}</ul>
        ${ALERT_LOG.length ? `<div class="ch-mh">${esc(T.alertLog)}</div><ul class="ch-al-log">${ALERT_LOG.map((l) => `<li><time>${esc(fmtTime(l.t / 1000, 'time'))}</time> ${esc(l.msg)}</li>`).join('')}</ul>` : ''}
        <button type="button" class="ch-btn ch-btn-ghost" data-altest>${ic('bell')}${esc(T.alertTest)}</button></form>`;
    };
    openDialog('is-set', ''); render();
    box.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.altog) { const a = ALERTS.find((x) => x.id === b.dataset.altog); if (a) { a.active = !a.active; saveAlerts(); render(); } }
      else if (b.dataset.aldel) { ALERTS = ALERTS.filter((x) => x.id !== b.dataset.aldel); saveAlerts(); closeDialog(); openAlerts(); }
      else if (b.dataset.aledit) { closeDialog(); openAlerts(b.dataset.aledit); }
      else if (b.hasAttribute('data-altest')) { unlockAudio(); requestNotify(); beep(); toast('🔔 ' + T.alertTest); }
    };
    box.onsubmit = (e) => {
      e.preventDefault();
      const v = { sym: $('#ch-al-sym').value.trim(), cond: $('#ch-al-cond').value, price: $('#ch-al-price').value, note: $('#ch-al-note').value, repeat: $('#ch-al-rep').checked };
      if (editing) { const s = DATA.resolve(v.sym); if (!s || !(+v.price > 0)) { toast(T.badAlert); return; } Object.assign(editing, { sym: s.id, cond: v.cond, price: +v.price, note: v.note.slice(0, 80), repeat: v.repeat, active: true }); saveAlerts(); closeDialog(); openAlerts(); return; }
      if (addAlert(v)) { closeDialog(); openAlerts(); }
    };
  }

  // ---------- dialogs ----------
  const dlg = $('#ch-dlg'), box = $('#ch-dlg-box'), scrim = $('#ch-scrim');
  let dlgClose = null;
  function openDialog(cls, html, onClose) {
    closeDialog(); closeMenus();
    box.className = 'ch-dlg-box ' + cls; box.innerHTML = html; box.onclick = null; box.onchange = null; box.oninput = null; box.onsubmit = null; box.onkeydown = null; box.onpointerdown = null;
    dlg.hidden = false; scrim.hidden = false; app.classList.add('dlg-open'); dlgClose = onClose || null;
    const f = box.querySelector('[autofocus]'); if (f && window.innerWidth > 768) setTimeout(() => f.focus(), 20);
  }
  function closeDialog(v) { if (dlg.hidden) return; dlg.hidden = true; if (!app.classList.contains('sheet-open')) scrim.hidden = true; app.classList.remove('dlg-open', 'kb-open'); const c = dlgClose; dlgClose = null; box.innerHTML = ''; if (c) c(v); }
  dlg.addEventListener('pointerdown', (e) => { if (e.target === dlg) closeDialog(); });
  scrim.addEventListener('click', () => { closeDialog(); closeSheet(); app.classList.remove('mtf-sheet'); });
  box.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeDialog(); });
  box.addEventListener('click', (e) => { const t = e.target.closest('[data-tab]'); if (!t) return; $$('[data-tab]', box).forEach((x) => x.classList.toggle('is-on', x === t)); $$('[data-p]', box).forEach((q) => { q.hidden = q.dataset.p !== t.dataset.tab; }); });
  const head = (title) => `<div class="ch-dlg-head"><h2>${esc(title)}</h2><button type="button" class="ch-icon ch-icon-sm" data-close aria-label="${esc(T.close)}">${ic('x')}</button></div>`;
  function promptDialog(title, init) {
    return new Promise((resolve) => {
      let val = null;
      openDialog('is-sm', `${head(title)}<form class="ch-dlg-form" id="ch-pf"><textarea id="ch-pt" rows="3" autofocus>${esc(init || '')}</textarea>
        <div class="ch-dlg-foot"><button type="button" class="ch-btn" data-close>${esc(T.cancel)}</button><button type="submit" class="ch-btn ch-btn-accent">${esc(T.ok)}</button></div></form>`, () => resolve(val));
      const ta = $('#ch-pt'); ta.focus(); if (init) ta.select();
      setTimeout(() => { if (document.activeElement !== ta) ta.focus(); }, 30);
      ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#ch-pf').requestSubmit(); } });
      $('#ch-pf').addEventListener('submit', (e) => { e.preventDefault(); val = ta.value; closeDialog(); });
    });
  }
  function confirmDialog(msg) {
    return new Promise((resolve) => {
      let ok = false;
      openDialog('is-sm', `<div class="ch-dlg-form"><p class="ch-confirm">${esc(msg)}</p><div class="ch-dlg-foot"><button type="button" class="ch-btn" data-close>${esc(T.cancel)}</button><button type="button" class="ch-btn ch-btn-danger" id="ch-yes">${esc(T.ok)}</button></div></div>`, () => resolve(ok));
      const yes = $('#ch-yes'); yes.addEventListener('click', () => { ok = true; closeDialog(); }); setTimeout(() => yes.focus(), 20);
      box.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); ok = true; closeDialog(); } if (e.key === 'Tab') { const f = $$('button', box); const k = f.indexOf(document.activeElement); e.preventDefault(); f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } };
    });
  }

  // ---------- symbol search ----------
  // sources: HL (Hyperliquid perps), Binance, FX / VN / US / CME / Macro (BackComTrader relay, /api/market)
  const SRC_CHIPS = [['all', T.allSrc], ['HL', 'HL'], ['BN', 'Binance'], ['FX', 'FX'], ['VN', 'VN'], ['US', 'US'], ['CME', 'CME'], ['MACRO', T.srcMacro || 'Macro']];
  const CAT_CHIPS = ['all', 'crypto', 'forex', 'stock', 'commodity', 'index', 'macro'];
  let univCache = { n: -1, rows: [] };
  function universe() {
    if (univCache.n === DATA.SYMBOLS.length) return univCache.rows;
    const rows = DATA.SYMBOLS.map((s) => ({ sym: s.id, disp: s.disp || s.id, name: (LANG === 'vi' && s.vi ? s.vi + ' · ' : '') + s.name, cat: s.cat, src: s.src, exchange: s.exch || s.src, alt: [s.short, s.ref].filter(Boolean).join(' '), s }));
    univCache = { n: DATA.SYMBOLS.length, rows };
    return rows;
  }
  function openSearch(initial, addMode) {
    DATA.loadUniverse().then(() => { if (!dlg.hidden && $('#ch-sq')) render(); });
    let cat = 'all', src = 'all', items = [], shown = 0, sel = 0, ratioLeg = null, ratioOn = false, debT = 0;
    openDialog('is-search', `${head(addMode ? T.addSymbol : T.symbol)}
      <div class="ch-search-in">${ic('search')}<input id="ch-sq" type="search" autocomplete="off" spellcheck="false" placeholder="${esc(T.searchSymbol)}" value="${esc(initial)}"></div>
      <div class="ch-chips" id="ch-scat">${CAT_CHIPS.map((c) => `<button type="button" class="ch-chip${c === 'all' ? ' is-on' : ''}" data-cat="${c}">${esc(T[c])}</button>`).join('')}</div>
      <div class="ch-chips ch-chips-src" id="ch-ssrc">${SRC_CHIPS.map(([c, l]) => `<button type="button" class="ch-chip${c === 'all' ? ' is-on' : ''}" data-src="${c}">${esc(l)}</button>`).join('')}<button type="button" class="ch-chip ch-chip-ratio" id="ch-ratio" aria-pressed="false">÷ ${esc(T.ratioMode)}</button></div>
      <div class="ch-ratio-hint" id="ch-rhint" hidden></div>
      <ul class="ch-slist" id="ch-slist" role="listbox"></ul>`);
    const input = $('#ch-sq'), listEl = $('#ch-slist');
    const caretEnd = () => { try { const n = input.value.length; input.setSelectionRange(n, n); } catch (e) { /* noop */ } };
    if (window.innerWidth > 768 || initial) { input.focus(); caretEnd(); setTimeout(() => { if (document.activeElement !== input) { input.focus(); caretEnd(); } }, 30); }
    const cur = activePane() ? activePane().cell.sym : '';
    const rowHtml = (o, k) => { const inWl = wlSyms().some((x) => (DATA.resolve(x) || {}).id === o.sym); return `<li class="ch-sitem${k === sel ? ' is-sel' : ''}${o.sym === cur ? ' is-cur' : ''}" data-i="${k}" role="option"><span class="ch-src-tag" data-tag="${esc(o.src)}">${esc(o.exchange)}</span><b>${esc(o.disp)}</b><span class="ch-sname">${esc(o.name)}</span><span class="ch-cat">${esc(T[o.cat] || o.cat)}</span><button type="button" class="ch-star${inWl ? ' is-on' : ''}" data-wl="${esc(o.sym)}" title="${esc(T.watchlist)}">${ic('star')}</button></li>`; };
    function render() {
      const q = input.value.trim();
      items = CORE.searchRank(universe(), q, cat, src); // exact ticker > ticker prefix > ticker contains > name contains
      sel = Math.min(sel, Math.max(0, items.length - 1)); shown = Math.min(60, items.length);
      listEl.innerHTML = items.slice(0, shown).map(rowHtml).join('') || `<li class="ch-sempty">${esc(T.notFound)}</li>`;
      listEl.scrollTop = 0;
    }
    listEl.addEventListener('scroll', () => { if (shown < items.length && listEl.scrollTop + listEl.clientHeight > listEl.scrollHeight - 120) { const n = Math.min(items.length, shown + 60); listEl.insertAdjacentHTML('beforeend', items.slice(shown, n).map((o, k) => rowHtml(o, shown + k)).join('')); shown = n; } });
    render();
    input.addEventListener('input', () => { clearTimeout(debT); debT = setTimeout(() => { sel = 0; render(); }, 120); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); mark(); e.preventDefault(); }
      if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); mark(); e.preventDefault(); }
      if (e.key === 'Enter') { clearTimeout(debT); render(); const it = items[sel]; if (it) pick(it); else { const r = DATA.resolve(input.value.trim()); if (r) pick({ sym: r.id, s: r }); } }
    });
    function mark() { $$('.ch-sitem', listEl).forEach((li) => li.classList.toggle('is-sel', +li.dataset.i === sel)); const el = listEl.querySelector(`[data-i="${sel}"]`); if (el) el.scrollIntoView({ block: 'nearest' }); }
    $('#ch-scat').addEventListener('click', (e) => { const c = e.target.closest('[data-cat]'); if (!c) return; cat = c.dataset.cat; $$('#ch-scat .ch-chip').forEach((x) => x.classList.toggle('is-on', x === c)); sel = 0; render(); });
    $('#ch-ssrc').addEventListener('click', (e) => {
      if (e.target.closest('#ch-ratio')) { ratioOn = !ratioOn; ratioLeg = null; $('#ch-ratio').setAttribute('aria-pressed', ratioOn); $('#ch-ratio').classList.toggle('is-on', ratioOn); hint(); return; }
      const c = e.target.closest('[data-src]'); if (!c) return; src = c.dataset.src; $$('#ch-ssrc [data-src]').forEach((x) => x.classList.toggle('is-on', x === c)); sel = 0; render();
    });
    function hint() { const h = $('#ch-rhint'); h.hidden = !ratioOn; h.textContent = !ratioOn ? '' : ratioLeg ? T.ratioHint2.replace('{a}', ratioLeg) : T.ratioHint1; }
    let down = null;
    listEl.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    listEl.addEventListener('click', (e) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return; // scroll protection
      const st = e.target.closest('[data-wl]');
      if (st) { const id = st.dataset.wl; const k = wl().syms.findIndex((x) => (DATA.resolve(x) || {}).id === id); pushUndo(T.uWl); if (k >= 0) wl().syms.splice(k, 1); else wl().syms.push(id); st.classList.toggle('is-on', k < 0); save(); renderWatchlist(); refreshQuoteSubs(); return; }
      const li = e.target.closest('[data-i]'); if (li) pick(items[+li.dataset.i]);
    });
    function pick(o) {
      if (!o) return;
      if (ratioOn) {
        if (!ratioLeg) { ratioLeg = o.sym; hint(); return; }
        if (o.sym === ratioLeg) return;
        const r = DATA.resolve(`R:${ratioLeg},${o.sym}`); if (!r) return;
        if (addMode) { pushUndo(T.uWl); wl().syms.push(r.id); save(); renderWatchlist(); }
        closeDialog(); setSymbol(r.id); return;
      }
      if (addMode) { if (!wl().syms.some((x) => (DATA.resolve(x) || {}).id === o.sym)) { pushUndo(T.uWl); wl().syms.push(o.sym); save(); renderWatchlist(); refreshQuoteSubs(); } render(); return; }
      closeDialog(); setSymbol(o.sym);
    }
  }
  // pin modals to the visual viewport when the on-screen keyboard opens
  if (window.visualViewport) {
    const vv = window.visualViewport;
    const pinDlg = () => { const shrink = window.innerHeight - vv.height; const on = !dlg.hidden && shrink > 120; app.classList.toggle('kb-open', on); dlg.style.height = on ? vv.height + 'px' : ''; dlg.style.top = on ? vv.offsetTop + 'px' : ''; if (on) { const a = document.activeElement; if (a && box.contains(a) && a.scrollIntoView) a.scrollIntoView({ block: 'nearest' }); } };
    vv.addEventListener('resize', pinDlg); vv.addEventListener('scroll', pinDlg);
  }

  // ---------- indicators menu ----------
  // Indicator-menu tab bar (AUTH-102): Indicator · (Onchain: BTC/ETH) · Định giá · (Structure: when CVD is available) · Strategy ·
  // Đang bật (badge = indicators + overlays + strategy/code layers, hidden at 0). Price-structure and regime indicators are
  // accordions of the Indicator tab, as in the reference; the tab bar is rebuilt on every render (toggles, pane change).
  function indActiveCount(p) { return p.cell.inds.filter((x) => x.id !== 'VOL').length + (p.layers ? p.layers.list.length : 0) + (p.cell.ov ? Object.keys(p.cell.ov).length : 0); }
  function indTabs(p) {
    const t = [['ind', T.tabInd]];
    if (typeof OC !== 'undefined' && OC && OC.assetOf(p.sym)) t.push(['oc', T.tabOc]);
    if (typeof VAL !== 'undefined' && VAL) t.push(['val', T.tabVal]);
    if (p.layers && p.layers.cvdAvail()) t.push(['struct', T.tabStruct]);
    t.push(['strat', T.tabStrat]);
    const n = indActiveCount(p); if (n) t.push(['active', T.tabActive, n]);
    return t;
  }
  let indTab = 'ind'; // last tab of the indicator menu (page session only)
  // ---- Định giá (valuation) tab: index P/E + CAPE sub-panes and the quick switch to indices that have a P/E series ----
  const VAL = window.BCValuation || null;
  function valTabHtml(p) {
    const v = p.layers && p.layers.val; if (!VAL || !v) return `<li class="ch-inote">${ic('info')}<span>${esc(T.valNA)}</span></li>`;
    if (!VAL.summary.cur) VAL.summary().then(() => { if (!dlg.hidden && box.classList.contains('is-val') && $('#ch-ilist') && openIndicators.render) openIndicators.render(); });
    const M = v.menuInfo(); const rows = [];
    if (window.BCChartPane.NON_TIME[p.cell.type]) return `<li class="ch-inote">${ic('info')}<span>${esc(T.stNonTime)}</span></li>`;
    if (M.loading) return `<li class="ch-inote"><span class="ch-spin"></span><span>${esc(T.loading)}</span></li>`;
    const symName = M.cur ? M.name(M.cur) : '';
    if (M.cur && M.has(M.cur)) {
      for (const m of ['pe', 'cape']) {
        const k = M.keys[m]; if (!k || !M.has(k)) continue;
        const it = M.item(k) || {}; const st = it.stats || {}; const on = M.on(m); const cat = VAL.CATALOG.find((c) => c.id === m);
        const meta = [st.last != null ? (+st.last).toFixed(2) : '', st.pct10 != null ? T.valPct + ' ' + Math.round(+st.pct10) + '%' : '', it.freq === 'monthly' ? T.valMonthly : ''].filter(Boolean).join(' · ');
        rows.push(`<li class="ch-iitem ch-val-opt${on ? ' is-on' : ''}"><label><input type="checkbox" data-val="${m}"${on ? ' checked' : ''}><b style="color:${VAL.COLORS[m]}">${m === 'cape' ? 'CAPE' : 'P/E'}</b><span class="ch-iname">${esc(cat.desc[LANG] || cat.desc.vi)}<small>${esc(symName)}${meta ? ' · ' + esc(meta) : ''}</small></span></label></li>`);
      }
      if (!M.dayTf) rows.push(`<li class="ch-inote">${ic('info')}<span>${esc(T.valForceD1Hint)}</span></li>`);
    } else if (M.cur) rows.push(`<li class="ch-inote">${ic('info')}<span>${esc(M.sum && M.sum.ok ? T.valNoFeed.replace('{name}', symName) : T.valPreparing)}</span></li>`);
    else if (!(M.sum && M.sum.ok)) rows.push(`<li class="ch-inote">${ic('info')}<span>${esc(T.valPreparing)}</span></li>`);
    if (M.quick.length) {
      rows.push(`<li class="ch-val-cap">${esc(M.cur && M.has(M.cur) ? T.valOther : T.valPick)}</li>`);
      rows.push(`<li class="ch-val-quick">${M.quick.map((q) => `<button type="button" class="ch-btn ch-btn-ghost" data-valsw="${esc(q.sym)}">${esc(q.name)}</button>`).join('')}</li>`);
    }
    const srcs = [...new Set(Object.values((M.sum && M.sum.items) || {}).map((it) => it.source).filter(Boolean))];
    if (M.sum && M.sum.ok) rows.push(`<li class="ch-inote">${ic('info')}<span>${esc(T.valNote)}${srcs.length ? ' ' + esc(T.valSrc) + ' ' + esc(srcs.join(', ')) + '.' : ''}</span></li>`);
    return rows.join('');
  }
  // enable P/E or CAPE on a pane; on a minute/hour TF the pane switches to D1 first (the series only draws on D1/W/M)
  function valEnable(p, m, on) {
    if (!on) { p.layers.setOv(m, false); return; }
    if (p.tfSec() < 86400) {
      if (!p.allowed('1d')) { toast(T.tfDisabled.replace('{tf}', CORE.tfLabel('1d'))); return; }
      p.layers.setOv(m, true, { defer: true }); p.cell.tf = '1d'; p.cell.wantTf = '1d'; save(); p.load(); syncTopbar(); toast(T.valForcedD1); return;
    }
    p.layers.setOv(m, true);
  }
  // quick switch: change the symbol (all panes with symbol sync), wait for bars (250 ms × 60), then turn P/E on
  function valSwitch(id) {
    closeDialog();
    DATA.loadUniverse().then(() => {
      const s = DATA.resolve(id); if (!s) { toast(T.noSymbol); return; }
      if (!setSymbol(s.id)) return;
      syncTopbar();
      let n = 0; const tm = setInterval(() => {
        const q = activePane(); n++;
        if (q && q.loadedSym === s.id && q.bars.length) { clearInterval(tm); if (!(q.cell.ov && q.cell.ov.pe)) valEnable(q, 'pe', true); save(); renderWatchlist(); markWlActive(); }
        else if (n >= 60) clearInterval(tm);
      }, 250);
    });
  }
  // ---- Onchain tab: daily BTC/ETH on-chain series (chart-onchain.js); turning one on switches the pane to D1 ----
  const OC = window.BCOnchain || null;
  function ocTabHtml(p) {
    if (!OC || !p.layers || !p.layers.oc) return `<li class="ch-inote">${ic('info')}<span>${esc(T.ocNA)}</span></li>`;
    return OC.menuHtml({ cell: p.cell, sym: p.sym, tf: p.cell.tf, nonTime: !!window.BCChartPane.NON_TIME[p.cell.type], T, LANG, esc, ic,
      rerender: () => { if (!dlg.hidden && box.classList.contains('is-oc') && openIndicators.render) openIndicators.render(); } });
  }
  function ocEnable(p, id, on) {
    const k = OC.key(id);
    if (!on) { p.layers.setOv(k, false); return; }
    if (p.cell.tf !== '1d') {
      if (!p.allowed('1d')) { toast(T.tfDisabled.replace('{tf}', CORE.tfLabel('1d'))); return; }
      p.layers.setOv(k, true, { defer: true }); p.cell.tf = '1d'; p.cell.wantTf = '1d'; save(); p.load(); syncTopbar(); toast(T.ocForcedD1); return;
    }
    p.layers.setOv(k, true);
  }
  function openIndicators(tab0) {
    const p = activePane(); if (!p) return;
    let tab = tab0 || indTab; const open = LS.get(KEY_INDCATS, {});
    openDialog('is-ind', `${head(T.indicators)}
      <div class="ch-tabs" role="tablist" id="ch-itabs"></div>
      <div class="ch-search-in ch-ind-search">${ic('search')}<input id="ch-iq" type="search" autocomplete="off" placeholder="${esc(T.searchInd)}" autofocus></div>
      <ul class="ch-ilist" id="ch-ilist"></ul>`);
    const q = $('#ch-iq');
    function render() {
      const tabs = indTabs(p); if (!tabs.some((x) => x[0] === tab)) tab = 'ind'; // remembered tab unavailable here → Indicator
      $('#ch-itabs').innerHTML = tabs.map(([k, l, n]) => `<button type="button" class="ch-tab${k === tab ? ' is-on' : ''}" data-itab="${k}">${esc(l)}${n ? ` <span class="ch-tab-n">${n}</span>` : ''}</button>`).join('');
      const sIn = $('.ch-ind-search', box); if (sIn) sIn.hidden = tab !== 'ind';
      const f = tab === 'ind' ? q.value.trim() : '';
      box.classList.toggle('is-val', tab === 'val');
      if (tab === 'val') { $('#ch-ilist').innerHTML = valTabHtml(p); return; }
      box.classList.toggle('is-oc', tab === 'oc');
      if (tab === 'oc') { $('#ch-ilist').innerHTML = ocTabHtml(p); return; }
      if (tab === 'strat') {
        const curS = p.cell.strat && p.cell.strat.builtin;
        $('#ch-ilist').innerHTML = (window.BCChartPane.NON_TIME[p.cell.type] ? `<li class="ch-sempty">${esc(T.stNonTime)}</li>` : window.BCPine.BUILTINS.map((b) => `<li class="ch-iitem${curS === b.id ? ' is-act' : ''}" data-strat="${b.id}"><b>${esc(T['st_' + b.id])}</b><span class="ch-iname">${esc(T['stD_' + b.id])}</span>${ic(curS === b.id ? 'x' : 'plus')}</li>`).join('')
          + (LY && LY.codeStore.lastQuant() ? `<li class="ch-iitem${p.cell.strat && p.cell.strat.custom ? ' is-act' : ''}" data-stquant title="${esc(T.stQuantTip)}"><b>${esc(T.stQuantBtn)}</b><span class="ch-iname">${esc(T.stQuantTip)}</span>${ic('plus')}</li>` : '')) + `<li class="ch-inote">${ic('info')}<span>${esc(T.stNote)}</span></li>`;
        return;
      }
      if (tab === 'active') {
        const lyRows = p.layers ? p.layers.list.map((L) => `<li class="ch-iitem is-act" data-lid="${L.lid}"><span class="ch-lyr-dot" style="background:${L.isCode ? '#22d3ee' : '#a78bfa'}"></span><span class="ch-iname">${esc(p.layers.labelOf(L))}</span>${L.isCode ? `<button type="button" class="ch-icon ch-icon-sm" data-lya="edit" title="${esc(T.ccEdit)}">${ic('pen')}</button>` : ''}<button type="button" class="ch-icon ch-icon-sm" data-lya="set" title="${esc(T.settings)}">${ic('gear')}</button><button type="button" class="ch-icon ch-icon-sm" data-lya="rm" title="${esc(T.remove)}">${ic('trash')}</button></li>`).join('') : '';
        const cvdRow = (p.cell.ov && p.cell.ov.cvd ? `<li class="ch-iitem is-act" data-ovt="cvd"><span class="ch-iname">CVD · ${esc(T.cvdSrc)}</span>${ic('x')}</li>` : '') +
          (VAL ? ['pe', 'cape'].filter((m) => p.cell.ov && p.cell.ov[m]).map((m) => `<li class="ch-iitem is-act" data-ovt="${m}"><span class="ch-lyr-dot" style="background:${VAL.COLORS[m]}"></span><span class="ch-iname">${m === 'cape' ? 'CAPE' : 'P/E'} · ${esc(T.tabVal)}</span>${ic('x')}</li>`).join('') : '') +
          (OC ? OC.IDS.filter((id) => p.cell.ov && p.cell.ov[OC.key(id)]).map((id) => `<li class="ch-iitem is-act" data-ovt="${OC.key(id)}"><span class="ch-lyr-dot" style="background:${OC.BY_ID[id].color}"></span><span class="ch-iname">${esc(OC.BY_ID[id].short)} · Onchain</span>${ic('x')}</li>`).join('') : '');
        const anyInd = p.cell.inds.some((x) => x.id !== 'VOL');
        $('#ch-ilist').innerHTML = (anyInd ? `<li><button type="button" class="ch-btn ch-btn-ghost" data-hideall>${ic(p.cell.indsHidden ? 'eye' : 'ind-off')}${esc(p.cell.indsHidden ? T.showAllInds : T.hideAllInds)}</button></li>` : '') + ((p.cell.inds.map((inst) => `<li class="ch-iitem is-act" data-uid="${inst.uid}"><span class="ch-iname">${esc(p.indTitle(inst))}</span>
          <button type="button" class="ch-icon ch-icon-sm" data-ia="eye" title="${esc(T.hide)}">${ic('eye')}</button><button type="button" class="ch-icon ch-icon-sm" data-ia="set" title="${esc(T.settings)}">${ic('gear')}</button><button type="button" class="ch-icon ch-icon-sm" data-ia="rm" title="${esc(T.remove)}">${ic('trash')}</button></li>`).join('') + lyRows + cvdRow) || `<li class="ch-sempty">${esc(T.noActivePane || T.noActive)}</li>`);
        return;
      }
      const defs = tab !== 'ind' ? [] : f ? IND.search(f, LANG) : IND.DEFS;
      const cats = IND.CATS.filter((c) => defs.some((d) => d.cat === c));
      const ccRow = !f && tab === 'ind' ? `<li><button type="button" class="ch-cc-entry" data-cc-new title="${esc(T.ccEntryTip)}"><span class="ch-cc-glyph">&lt;/&gt;</span>${esc(T.ccEntry)}</button></li>` : '';
      const cvdOk = p.layers && p.layers.cvdAvail(); const cvdOn = !!(p.cell.ov && p.cell.ov.cvd);
      const ovRow = !f && tab === 'struct' ? `<li class="ch-iitem${cvdOn ? ' is-act' : ''}${cvdOk ? '' : ' is-dis'}" data-ovt="cvd"><b>CVD</b><span class="ch-iname">${esc(T.cvdName)}${cvdOk ? '' : ' — ' + esc(T.cvdNA)}</span>${ic(cvdOn ? 'x' : 'plus')}</li>` : '';
      $('#ch-ilist').innerHTML = ccRow + ovRow + cats.map((c) => {
        const list = defs.filter((d) => d.cat === c); const isOpen = f || open[c];
        return `<li class="ch-icat"><button type="button" class="ch-icat-t" data-icat="${c}" aria-expanded="${!!isOpen}">${ic(isOpen ? 'chev' : 'chev-r')}${esc(T['cat_' + c])} <small>(${list.length})</small></button></li>` +
          (isOpen ? list.map((d) => `<li class="ch-iitem" data-add="${d.id}"><b>${esc(d.short)}</b><span class="ch-iname">${esc(d.name[LANG])}</span>${ic('plus')}</li>`).join('') : '');
      }).join('') || (tab === 'ind' ? `<li class="ch-sempty">${esc(T.indNotFound || T.notFound)}</li>` : '');
    }
    render(); openIndicators.render = render;
    q.addEventListener('input', render);
    box.onclick = (e) => {
      const tb = e.target.closest('[data-itab]'); if (tb) { tab = tb.dataset.itab; indTab = tab; render(); return; }
      const vo = e.target.closest('[data-val]'); if (vo) { pushUndo(T.uAddInd); valEnable(p, vo.dataset.val, vo.checked); if (!dlg.hidden) render(); return; }
      const vs = e.target.closest('[data-valsw]'); if (vs) { valSwitch(vs.dataset.valsw); return; }
      const oo = e.target.closest('[data-oc]'); if (oo && OC) { pushUndo(T.uAddInd); ocEnable(p, oo.dataset.oc, oo.checked); if (!dlg.hidden) render(); return; }
      const os = e.target.closest('[data-ocsw]'); if (os) { closeDialog(); DATA.loadUniverse().then(() => { if (setSymbol(os.dataset.ocsw)) { syncTopbar(); renderWatchlist(); } }); return; }
      const ct = e.target.closest('[data-icat]'); if (ct) { open[ct.dataset.icat] = open[ct.dataset.icat] ? 0 : 1; if (!open[ct.dataset.icat]) delete open[ct.dataset.icat]; LS.set(KEY_INDCATS, open); render(); return; }
      if (e.target.closest('[data-hideall]')) { p.cell.indsHidden = !p.cell.indsHidden; save(); p.rebuildIndicators(); syncRail(); render(); return; }
      if (e.target.closest('[data-cc-new]')) { closeDialog(); openCodeEditor(p, null); return; }
      if (e.target.closest('[data-stquant]')) { const code = LY && LY.codeStore.get(LY.codeStore.lastQuant()); if (!code) { toast(T.stQuantGone); return; } pushUndo(T.uAddInd); if (p.layers.setStrategyCode(code, QUANT_LABEL)) { toast(T.stQuantApplied); closeDialog(); } return; }
      const sb = e.target.closest('[data-strat]');
      if (sb) { pushUndo(T.uAddInd); if (p.cell.strat && p.cell.strat.builtin === sb.dataset.strat) { p.layers.clearStrategy(); render(); return; } if (p.layers.setStrategy(sb.dataset.strat)) { toast(`${T['st_' + sb.dataset.strat]} ✓`); closeDialog(); } return; }
      const ovt = e.target.closest('[data-ovt]');
      if (ovt) { const k = ovt.dataset.ovt; const on = !(p.cell.ov && p.cell.ov[k]); if (k === 'cvd' && on && !p.layers.cvdAvail()) { toast(T.cvdNA); return; } p.layers.setOv(k, on); render(); return; }
      const lya = e.target.closest('[data-lya]');
      if (lya) { const lid = lya.closest('[data-lid]').dataset.lid; if (lya.dataset.lya === 'rm') { pushUndo(T.uRemoveInd); p.layers.removeLayer(lid); render(); } else if (lya.dataset.lya === 'edit') { closeDialog(); openCodeEditor(p, lid); } else openLayerSettings(p, lid); return; }
      const add = e.target.closest('[data-add]');
      if (add) { pushUndo(T.uAddInd); const inst = p.addIndicator(add.dataset.add); toast(`${IND.BY_ID[add.dataset.add].short} ✓`); if (inst && isMobile()) closeDialog(); else render(); return; }
      const a = e.target.closest('[data-ia]'); if (!a) return;
      const uid = a.closest('[data-uid]').dataset.uid;
      if (a.dataset.ia === 'rm') { pushUndo(T.uRemoveInd); p.removeIndicator(uid); render(); } else if (a.dataset.ia === 'eye') { p.toggleIndicator(uid); render(); } else openIndSettings(p, uid);
    };
  }

  // ---------- indicator settings (Inputs / Style / Visibility) ----------
  function openIndSettings(p, uid) {
    const inst = p.cell.inds.find((x) => x.uid === uid); if (!inst) return;
    const def = IND.BY_ID[inst.id];
    const optLbl = (v) => T['o_' + v] || String(v).toUpperCase();
    const field = (x) => {
      const v = inst.params[x.k]; const id = 'ip-' + x.k; const lbl = `<label for="${id}">${esc(x.l[LANG])}</label>`;
      if (x.t === 'select') return `<div class="ch-field">${lbl}<select id="${id}" data-k="${x.k}">${x.o.map((o) => `<option value="${o}"${o === v ? ' selected' : ''}>${esc(optLbl(o))}</option>`).join('')}</select></div>`;
      if (x.t === 'bool') return `<div class="ch-field ch-field-check"><input type="checkbox" id="${id}" data-k="${x.k}"${v ? ' checked' : ''}>${lbl}</div>`;
      return `<div class="ch-field">${lbl}<input type="number" id="${id}" data-k="${x.k}" value="${v}" min="${x.min}" max="${x.max}" step="${x.step || 1}" inputmode="decimal"></div>`;
    };
    const th = themeFor(p.cell.s);
    const plots = def.plots.filter((x) => x.t !== 'bg');
    const style = plots.map((x) => `<div class="ch-field ch-field-plot"><label>${esc(x.l)}</label><input type="color" data-c="${x.k}" value="${toHex((inst.colors && inst.colors[x.k]) || th.css(x.c === 'up' ? '--color-up' : x.c === 'down' ? '--color-down' : x.c))}" aria-label="colour">
      ${x.t === 'hist' || x.t === 'candles' ? '' : `<select data-w="${x.k}" aria-label="width">${[1, 2, 3, 4, 5].map((w) => `<option value="${w}"${((inst.widths && inst.widths[x.k]) || x.w || 2) === w ? ' selected' : ''}>${w}px</option>`).join('')}</select><select data-ls="${x.k}" aria-label="style">${[[0, T.solid], [2, T.dashed], [1, T.dotted]].map(([v, l]) => `<option value="${v}"${((inst.styles && inst.styles[x.k]) || 0) === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`}
      <input type="range" min="0" max="100" data-op="${x.k}" value="${(inst.opac && inst.opac[x.k]) != null ? inst.opac[x.k] : 100}" aria-label="opacity"></div>`).join('') +
      (def.plots.some((x) => x.t === 'bg') ? `<div class="ch-field"><label>${esc(T.bgOpacity)}</label><input type="range" min="2" max="60" data-op="bg" value="${(inst.opac && inst.opac.bg) != null ? inst.opac.bg : 12}"></div>` : '') +
      `<div class="ch-field ch-field-check"><input type="checkbox" id="ip-lastlbl" data-lastlbl${inst.lastLabel ? ' checked' : ''}><label for="ip-lastlbl">${esc(T.lastValue)}</label></div>`;
    const vis = inst.tfVis || {};
    const visHtml = Object.entries(CORE.TFVIS_LIMITS).map(([g, [mn, mx]]) => { const c = vis[g] || { on: true, min: mn, max: mx }; return `<div class="ch-field ch-field-vis"><label class="ch-field-check"><input type="checkbox" data-von="${g}"${c.on ? ' checked' : ''}>${esc(T['g' + g])}</label><input type="number" data-vmin="${g}" min="${mn}" max="${mx}" value="${c.min}" aria-label="min"><span>–</span><input type="number" data-vmax="${g}" min="${mn}" max="${mx}" value="${c.max}" aria-label="max"></div>`; }).join('');
    openDialog('is-set', `${head(def.name[LANG])}
      <div class="ch-tabs" role="tablist"><button type="button" class="ch-tab is-on" data-tab="in">${esc(T.inputs)}</button><button type="button" class="ch-tab" data-tab="st">${esc(T.style)}</button><button type="button" class="ch-tab" data-tab="vi">${esc(T.visibility)}</button></div>
      <form id="ch-isf" class="ch-dlg-form"><div class="ch-tabp" data-p="in">${def.inputs.map(field).join('') || `<p class="ch-confirm">${esc(T.noInputs)}</p>`}</div><div class="ch-tabp" data-p="st" hidden>${style}</div><div class="ch-tabp" data-p="vi" hidden>${visHtml}</div>
      <div class="ch-dlg-foot"><button type="button" class="ch-btn" id="ch-idef">${esc(T.reset)}</button><span class="ch-grow"></span><button type="button" class="ch-btn" data-close>${esc(T.cancel)}</button><button type="submit" class="ch-btn ch-btn-accent">${esc(T.apply)}</button></div></form>`);
    $('#ch-idef').addEventListener('click', () => { pushUndo(T.uSettings); inst.params = IND.defaults(inst.id); inst.colors = {}; inst.widths = {}; inst.styles = {}; inst.opac = {}; delete inst.tfVis; save(); p.rebuildIndicators(); closeDialog(); });
    $('#ch-isf').addEventListener('submit', (e) => {
      e.preventDefault(); pushUndo(T.uSettings);
      for (const el of $$('[data-k]', box)) {
        const x = def.inputs.find((y) => y.k === el.dataset.k);
        let v = x.t === 'bool' ? el.checked : x.t === 'select' ? el.value : Number(el.value);
        if (x.t === 'int') v = Math.round(v);
        if (typeof v === 'number') { if (isNaN(v)) v = x.d; v = Math.max(x.min, Math.min(x.max, v)); }
        inst.params[x.k] = v;
      }
      for (const el of $$('[data-c]', box)) { const x = def.plots.find((y) => y.k === el.dataset.c); const d0 = toHex(th.css(x.c === 'up' ? '--color-up' : x.c === 'down' ? '--color-down' : x.c)); if (el.value.toLowerCase() !== d0.toLowerCase()) inst.colors[x.k] = el.value; else delete inst.colors[x.k]; }
      for (const el of $$('[data-w]', box)) inst.widths[el.dataset.w] = +el.value;
      for (const el of $$('[data-ls]', box)) inst.styles[el.dataset.ls] = +el.value;
      for (const el of $$('[data-op]', box)) inst.opac[el.dataset.op] = +el.value;
      inst.lastLabel = $('[data-lastlbl]', box).checked;
      const tv = {}; for (const g of Object.keys(CORE.TFVIS_LIMITS)) tv[g] = { on: $(`[data-von="${g}"]`, box).checked, min: +$(`[data-vmin="${g}"]`, box).value, max: +$(`[data-vmax="${g}"]`, box).value };
      const clean = CORE.tfVisClean(tv); if (clean) inst.tfVis = clean; else delete inst.tfVis;
      S.indDefaults[inst.id] = Object.assign({}, inst.params); // last-used params seed the next instance
      save(); p.rebuildIndicators(); closeDialog();
    });
  }

  // ---------- chart settings (per pane, live preview, Cancel reverts) ----------
  function openSettings(p) {
    if (!p) return; activate(p);
    const before = clone(p.cell.s); const tzBefore = S.tz; const clockBefore = S.clockOn; let applied = false;
    const s = p.cell.s; const th = themeFor(s);
    const TZS = ['local', 'UTC', 'Asia/Ho_Chi_Minh', 'Asia/Singapore', 'Asia/Hong_Kong', 'Asia/Shanghai', 'Asia/Tokyo', 'Asia/Kolkata', 'Asia/Dubai', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Australia/Sydney'];
    const chk = (k, l) => `<div class="ch-field ch-field-check"><input type="checkbox" id="cs-${k}" data-b="${k}"${s[k] !== false && s[k] ? ' checked' : ''}><label for="cs-${k}">${esc(l)}</label></div>`;
    const col = (k, l, fb) => `<div class="ch-field ch-field-style"><label>${esc(l)}</label><input type="color" data-col="${k}" value="${toHex(s[k] || fb)}"></div>`;
    const sel = (k, opts, l, cur) => `<div class="ch-field"><label>${esc(l)}</label><select data-s="${k}">${opts.map(([v, x]) => `<option value="${v}"${(cur != null ? cur : s[k]) === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></div>`;
    const themes = PRESETS.concat((S.themes || []).map((x, k) => ({ id: 'u' + k, name: x.name, s: x.s })));
    openDialog('is-set ch-set-box', `${head(T.chartSettings + ' — ' + symLabel(p.sym))}
      <div class="ch-tabs" role="tablist"><button type="button" class="ch-tab is-on" data-tab="th">${esc(T.themeTab)}</button><button type="button" class="ch-tab" data-tab="cd">${esc(T.candlesTab)}</button><button type="button" class="ch-tab" data-tab="sc">${esc(T.scaleTab)}</button><button type="button" class="ch-tab" data-tab="ot">${esc(T.otherTab)}</button></div>
      <form id="ch-sf" class="ch-dlg-form">
        <div class="ch-tabp" data-p="th">
          <div class="ch-presets">${themes.map((t) => `<button type="button" class="ch-preset" data-preset="${t.id}" style="--pbg:${t.s.bg || th.bg};--pup:${t.s.up || th.up};--pdn:${t.s.down || th.down}"><i></i><span>${esc(t.name)}</span></button>`).join('')}</div>
          <div class="ch-row-btns"><button type="button" class="ch-btn" data-savetheme>${ic('plus')}${esc(T.saveTheme)}</button><button type="button" class="ch-btn" data-defaulttheme>${esc(T.setDefault)}</button></div>
          ${col('bg', T.background, th.bg)}<div class="ch-field ch-field-check"><input type="checkbox" id="cs-bgsite" data-bgsite${!s.bg ? ' checked' : ''}><label for="cs-bgsite">${esc(T.presetSite)}</label></div>${col('text', T.textColor, th.text)}
        </div>
        <div class="ch-tabp" data-p="cd" hidden>
          ${col('up', T.upColor, th.up)}${col('down', T.downColor, th.down)}${chk('border', T.border)}${col('borderUp', T.borderUp, th.up)}${col('borderDown', T.borderDown, th.down)}${chk('wick', T.wick)}${col('wickUp', T.wickUp, th.up)}${col('wickDown', T.wickDown, th.down)}${col('volUp', T.volUpColor, th.up)}${col('volDown', T.volDownColor, th.down)}
          ${sel('boxMode', [['atr', T.boxAtr], ['pct', T.boxPct], ['abs', T.boxAbs]], T.boxMode)}
          <div class="ch-field"><label for="cs-boxv">${esc(T.boxValue)}</label><input type="number" id="cs-boxv" data-n="boxValue" step="any" min="0" value="${s.boxValue}"></div>
          <div class="ch-field"><label for="cs-pnf">${esc(T.pnfRev)}</label><input type="number" id="cs-pnf" data-n="pnfRev" min="1" max="10" value="${s.pnfRev}"></div>
          <div class="ch-field"><label for="cs-lb">${esc(T.lbLines)}</label><input type="number" id="cs-lb" data-n="lbLines" min="1" max="10" value="${s.lbLines}"></div>
        </div>
        <div class="ch-tabp" data-p="sc" hidden>
          ${sel('scale', [['normal', T.scaleNormal], ['log', T.scaleLog], ['pct', T.scalePct], ['idx', T.scaleIdx]], T.scale)}
          ${col('gridColor', T.gridColor, th.grid)}${col('scaleBorder', T.scaleBorder, th.hair)}${chk('gridV', T.gridV)}${chk('gridH', T.gridH)}${chk('invert', T.invert + ' (Alt+I)')}
        </div>
        <div class="ch-tabp" data-p="ot" hidden>
          ${chk('volume', T.volumeBars)}${chk('legend', T.indLegend)}${chk('lastLine', T.lastLine)}${chk('countdown', T.countdown)}${chk('watermark', T.watermark)}
          <div class="ch-field"><label for="cs-wmo">${esc(T.wmOpacity)}</label><input type="range" id="cs-wmo" data-n="wmOpacity" min="4" max="40" value="${s.wmOpacity}"></div>
          ${chk('follow', T.follow)}${chk('closedOnly', T.closedOnly)}${chk('macro', T.macroBand)}${chk('sessions', T.sessionShade)}
          <div class="ch-field ch-field-check"><input type="checkbox" id="cs-clock" data-clock${S.clockOn !== false ? ' checked' : ''}><label for="cs-clock">${esc(T.showClock)}</label></div>
          ${sel('crosshair', [['normal', T.crossNormal], ['magnet', T.crossMagnet], ['ohlc', T.crossOhlc]], T.crosshair)}
          ${sel('tz', TZS.map((z) => [z, z === 'local' ? T.tzLocal : z.replace(/_/g, ' ')]), T.timezone, S.tz)}
        </div>
        <div class="ch-dlg-foot ch-set-foot"><button type="button" class="ch-btn" data-resetview>${esc(T.resetView)}</button><button type="button" class="ch-btn" data-setdef>${esc(T.setDefault)}</button><button type="button" class="ch-btn" data-applyall>${esc(T.applyAll)}</button><span class="ch-grow"></span><button type="button" class="ch-btn" data-close>${esc(T.cancel)}</button><button type="submit" class="ch-btn ch-btn-accent">${esc(T.apply)}</button></div>
      </form>`, () => { if (!applied) { p.cell.s = before; S.tz = tzBefore; S.clockOn = clockBefore; syncClock(); p.applySettings(); } });
    const form = $('#ch-sf');
    const read = () => {
      const n = clone(p.cell.s);
      for (const el of $$('[data-col]', form)) { const k = el.dataset.col; const fb = toHex({ bg: TOK.bg, text: TOK.text, up: TOK.up, down: TOK.down, borderUp: TOK.up, borderDown: TOK.down, wickUp: TOK.up, wickDown: TOK.down, gridColor: TOK.grid, scaleBorder: TOK.hair , volUp: TOK.up, volDown: TOK.down }[k] || '#888888'); n[k] = el.value.toLowerCase() === fb.toLowerCase() ? '' : el.value; }
      if ($('[data-bgsite]', form).checked) n.bg = '';
      for (const el of $$('[data-b]', form)) n[el.dataset.b] = el.checked;
      for (const el of $$('[data-n]', form)) { const v = +el.value; if (!isNaN(v)) n[el.dataset.n] = v; }
      for (const el of $$('[data-s]', form)) if (el.dataset.s !== 'tz') n[el.dataset.s] = el.value;
      return n;
    };
    const preview = () => { const n = read(); const volChanged = n.volume !== p.cell.s.volume; p.cell.s = n; S.tz = $('[data-s=tz]', form).value; S.clockOn = $('[data-clock]', form).checked; syncClock(); if (volChanged) syncVolume(p); p.applySettings(); };
    form.addEventListener('input', (e) => { if (e.target.matches('[data-col="bg"]')) $('[data-bgsite]', form).checked = false; preview(); });
    form.addEventListener('change', preview);
    box.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.preset) { const t = themes.find((x) => x.id === b.dataset.preset); Object.assign(p.cell.s, t.s); $('[data-col=bg]', form).value = toHex(t.s.bg || TOK.bg); $('[data-bgsite]', form).checked = !t.s.bg; $('[data-col=up]', form).value = toHex(t.s.up || TOK.up); $('[data-col=down]', form).value = toHex(t.s.down || TOK.down); p.applySettings(); }
      else if (b.hasAttribute('data-savetheme')) { promptDialog(T.themeName, '').then((v) => { if (v && v.trim()) { const n = read(); S.themes.push({ name: v.trim().slice(0, 30), s: { bg: n.bg, up: n.up, down: n.down, text: n.text } }); save(); toast(T.saved); } openSettings(p); }); }
      else if (b.hasAttribute('data-defaulttheme') || b.hasAttribute('data-setdef')) { S.defaultTheme = clone(read()); save(); toast(T.defaultSaved); }
      else if (b.hasAttribute('data-resetview')) { p.chart.timeScale().resetTimeScale(); p.chart.priceScale('right').applyOptions({ autoScale: true }); p.chart.timeScale().scrollToRealTime(); }
      else if (b.hasAttribute('data-applyall')) { pushUndo(T.uSettings); const n = read(); applied = true; S.cells.forEach((c) => { c.s = Object.assign(clone(n)); }); save(); panes.forEach((q) => q && q.applySettings()); closeDialog(); toast(T.appliedAll); }
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); const after = read(); p.cell.s = before; S.tz = tzBefore; pushUndo(T.uSettings); p.cell.s = after; S.tz = $('[data-s=tz]', form).value; applied = true; save(); closeDialog(); p.applySettings(); panes.forEach((q) => q && q !== p && q.renderLegend()); tick(); });
  }
  function syncVolume(p) {
    const has = p.cell.inds.some((x) => x.id === 'VOL');
    if (p.cell.s.volume && !has) p.cell.inds.unshift(volInst());
    if (!p.cell.s.volume && has) p.cell.inds = p.cell.inds.filter((x) => x.id !== 'VOL');
    p.rebuildIndicators();
  }

  // ---------- drawing edit modal + context menu ----------
  // Fibonacci levels in the drawing settings: show/hide, value and colour of each, add one, back to defaults
  function fibRow(l, def, i) {
    return `<div class="ch-fib-row"><input type="checkbox" data-on aria-label="${esc(T.fibShow)}"${l.off ? '' : ' checked'}><input type="number" data-v step="any" inputmode="decimal" value="${l.v}" aria-label="${esc(T.fibValue)}"><input type="color" data-c value="${l.c || def}" data-def="${def}" data-own="${l.c ? 1 : ''}" data-i="${i}" aria-label="${esc(T.color)}"></div>`;
  }
  function fibFields(d, th) {
    if (d.type !== 'fib' && d.type !== 'fibext') return '';
    const B = window.BCDrawings, base = d.type === 'fib' ? B.FIB : B.FIB_EXT, tone = (i) => toHex(th.css(B.FIB_TONES[i % B.FIB_TONES.length]));
    const rows = (d.style.levels || base).map((x, i) => { const l = typeof x === 'number' ? { v: x } : Object.assign({}, x); if (l.c) l.c = toHex(l.c.startsWith('--') ? th.css(l.c) : l.c); return fibRow(l, tone(i), i); }).join('');
    return `<fieldset class="ch-fib"><legend>${esc(T.fibLevels)}</legend><div class="ch-fib-list">${rows}</div><div class="ch-fib-acts"><button type="button" class="ch-btn" data-fib-add>+ ${esc(T.fibAdd)}</button><button type="button" class="ch-btn" data-fib-reset>${esc(T.reset)}</button></div></fieldset>`;
  }
  function bindFib(d, th, level) {
    const set = $('.ch-fib', box); if (!set) return;
    const B = window.BCDrawings, base = d.type === 'fib' ? B.FIB : B.FIB_EXT, tone = (i) => toHex(th.css(B.FIB_TONES[i % B.FIB_TONES.length]));
    const list = $('.ch-fib-list', set);
    set.addEventListener('input', (e) => { if (e.target.matches('[data-c]')) e.target.dataset.own = '1'; });
    set.addEventListener('click', (e) => {
      if (e.target.closest('[data-fib-add]')) { const i = list.children.length; list.insertAdjacentHTML('beforeend', fibRow({ v: '' }, tone(i), i)); list.lastElementChild.querySelector('[data-v]').focus(); }
      else if (e.target.closest('[data-fib-reset]')) list.innerHTML = base.map((v, i) => fibRow({ v }, tone(i), i)).join('');
    });
    if (level != null && list.children[level]) setTimeout(() => { const inp = list.children[level].querySelector('[data-v]'); list.children[level].classList.add('is-picked'); inp.scrollIntoView({ block: 'center' }); inp.focus(); inp.select(); }, 80);
  }
  function readFib() {
    const rows = [...box.querySelectorAll('.ch-fib-row')];
    return rows.map((r) => {
      const raw = r.querySelector('[data-v]').value.trim().replace(',', '.'), v = Number(raw), c = r.querySelector('[data-c]');
      if (!raw || !Number.isFinite(v)) return null;
      const l = { v }; if (!r.querySelector('[data-on]').checked) l.off = true;
      l.c = c.dataset.own ? c.value : c.dataset.def;
      return l;
    }).filter(Boolean).sort((a, b) => a.v - b.v);
  }
  function openDrawEdit(p, d, level) {
    const th = themeFor(p.cell.s); const st = d.style; const c = st.color && st.color.startsWith('--') ? th.css(st.color) : st.color || th.accent;
    const textual = ['text', 'callout', 'hline', 'rect', 'arrowup', 'arrowdown'].includes(d.type);
    openDialog('is-set', `${head(T.editDrawing + ' — ' + toolName(d.type))}<form id="ch-def" class="ch-dlg-form">
      <div class="ch-field ch-field-style"><label>${esc(T.color)}</label><input type="color" id="de-c" value="${toHex(c)}"></div>
      <div class="ch-field"><label for="de-w">${esc(T.width)}</label><select id="de-w">${[1, 2, 3, 4, 5].map((w) => `<option value="${w}"${(st.width || 2) === w ? ' selected' : ''}>${w}px</option>`).join('')}</select></div>
      <div class="ch-field"><label for="de-s">${esc(T.style)}</label><select id="de-s">${[['solid', T.solid], ['dashed', T.dashed], ['dotted', T.dotted]].map(([v, l]) => `<option value="${v}"${(st.dash || 'solid') === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
      ${d.type === 'pitchfork' ? `<div class="ch-field"><label for="de-v">${esc(T.variant)}</label><select id="de-v">${['andrews', 'schiff', 'modschiff', 'inside'].map((v) => `<option value="${v}"${(st.variant || 'andrews') === v ? ' selected' : ''}>${esc(T['v_' + v])}</option>`).join('')}</select></div>` : ''}
      ${textual ? `<div class="ch-field ch-field-col"><label for="de-t">${esc(T.text)}</label><textarea id="de-t" rows="2">${esc(d.text || '')}</textarea></div><div class="ch-field"><label for="de-fs">${esc(T.fontSize)}</label><input type="number" id="de-fs" min="8" max="48" value="${st.size || 14}"></div>` : ''}
      ${['tline', 'channel', 'rect', 'fib', 'fibext', 'fibchannel'].includes(d.type) ? `<div class="ch-field ch-field-check"><input type="checkbox" id="de-ext"${st.extR ? ' checked' : ''}><label for="de-ext">${esc(T.extendRight)}</label></div>` : ''}
      ${d.type === 'tline' ? `<div class="ch-field ch-field-check"><input type="checkbox" id="de-extl"${st.extL ? ' checked' : ''}><label for="de-extl">${esc(T.extendLeft)}</label></div><div class="ch-field ch-field-check"><input type="checkbox" id="de-info"${st.info ? ' checked' : ''}><label for="de-info">${esc(T.showInfo)}</label></div>` : ''}
      ${['rect', 'ellipse', 'triangle', 'channel', 'fib', 'pitchfork', 'xabcd', 'linreg', 'gannbox'].includes(d.type) ? `<div class="ch-field ch-field-check"><input type="checkbox" id="de-fill"${st.fill !== false ? ' checked' : ''}><label for="de-fill">${esc(T.fill)}</label></div>` : ''}
      ${fibFields(d, th)}
      <div class="ch-field ch-field-check"><input type="checkbox" id="de-lock"${d.locked ? ' checked' : ''}><label for="de-lock">${esc(T.lockOne)}</label></div>
      <div class="ch-dlg-foot"><button type="button" class="ch-btn" data-del>${esc(T.delete)}</button><span class="ch-grow"></span><button type="button" class="ch-btn" data-close>${esc(T.cancel)}</button><button type="submit" class="ch-btn ch-btn-accent">${esc(T.apply)}</button></div></form>`);
    $('[data-del]', box).addEventListener('click', () => { d.locked = false; p.drawings.remove(d); closeDialog(); });
    bindFib(d, th, level);
    $('#ch-def').addEventListener('submit', (e) => {
      e.preventDefault();
      const ns = Object.assign({}, st, { color: $('#de-c').value, width: +$('#de-w').value, dash: $('#de-s').value });
      const v = $('#de-v'); if (v) ns.variant = v.value;
      const fs = $('#de-fs'); if (fs) ns.size = Math.max(8, Math.min(48, +fs.value || 14));
      const ex = $('#de-ext'); if (ex) ns.extR = ex.checked; const exl = $('#de-extl'); if (exl) ns.extL = exl.checked; const inf = $('#de-info'); if (inf) ns.info = inf.checked;
      const fl = $('#de-fill'); if (fl) ns.fill = fl.checked;
      if ($('.ch-fib', box)) { const lv = readFib(); if (lv.length) ns.levels = lv; else delete ns.levels; }
      const patch = { style: ns, locked: $('#de-lock').checked }; const tx = $('#de-t'); if (tx) patch.text = tx.value;
      p.drawings.update(d, patch); S.drawDefaults[d.type] = { color: ns.color, width: ns.width, dash: ns.dash }; save(); closeDialog();
    });
  }
  function openDrawCtx(p, d, x, y) {
    openCtxMenu(x, y, `<button type="button" class="ch-mi" data-c="edit">${ic('pen')}${esc(T.editDrawing)}</button><button type="button" class="ch-mi" data-c="clone">${ic('copy')}${esc(T.clone)}</button><button type="button" class="ch-mi" data-c="copy">${ic('copy')}${esc(T.copy)} <kbd>Ctrl+C</kbd></button><button type="button" class="ch-mi" data-c="front">${ic('layers')}${esc(T.bringFront)}</button><button type="button" class="ch-mi" data-c="lock">${ic('lock')}${esc(d.locked ? T.unlock : T.lockOne)}</button><button type="button" class="ch-mi" data-c="del">${ic('trash')}${esc(T.delete)}</button>`, (c) => {
      if (c === 'edit') openDrawEdit(p, d);
      else if (c === 'clone') { p.drawings.copy(d); p.drawings.paste(); }
      else if (c === 'copy') { p.drawings.copy(d); toast(T.copied); }
      else if (c === 'front') p.drawings.toFront(d);
      else if (c === 'lock') p.drawings.update(d, { locked: !d.locked });
      else if (c === 'del') p.drawings.remove(d);
    });
  }
  function openHelp() { openDialog('is-set', `${head(T.shortcuts)}<dl class="ch-keys">${T.keys.map(([k, d]) => `<dt>${k.split(', ').map((x) => `<kbd>${esc(x)}</kbd>`).join(' ')}</dt><dd>${esc(d)}</dd>`).join('')}</dl>`); }

  // ---------- custom-code editor (sandboxed JS with Pine-like helpers; runs in a worker) ----------
  const PX = window.BCPine, LY = window.BCLayers;
  const QUANT_LABEL = 'STRATEGY (Quant)';
  if (LY) LY.runner.setText({ load: T.ccErrLoadSlow, fail: T.ccErrLoad, worker: T.ccErrWorker, timeout: T.ccErrTimeout });
  const CODE_TEMPLATES = [
    { id: 'ema-atr', name: T.tpl1, code: `// EMA + ATR band on the price pane
function onInit(ctx) {
  ctx.params.len = 50;
  ctx.params.mult = 2;
  ctx.fill_band("Upper", "Lower", "blue");
}
function onBar(bar, ctx) {
  const e = ctx.ta.ema(ctx.params.len);
  const a = ctx.ta.atr(14);
  ctx.plot("EMA", e, "gold", 0, 0, 2);
  ctx.plot("Upper", e + ctx.params.mult * a, "blue");
  ctx.plot("Lower", e - ctx.params.mult * a, "blue");
}
` },
    { id: 'rsi', name: T.tpl2, code: `// RSI with 70 / 30 levels in its own pane
function onInit(ctx) { ctx.params.len = 14; }
function onBar(bar, ctx) {
  ctx.plot("RSI", ctx.ta.rsi(ctx.params.len), "purple", 1, 0, 2);
  ctx.plot("70", 70, "gray", 1, 2);
  ctx.plot("30", 30, "gray", 1, 2);
}
` },
    { id: 'macd', name: T.tpl3, code: `// MACD with a two-colour histogram (own pane)
function onBar(bar, ctx) {
  const m = ctx.ta.macd(12, 26, 9);
  ctx.plot("Hist +", m.histogram >= 0 ? m.histogram : NaN, "teal", 1, 0, 1, "histogram");
  ctx.plot("Hist -", m.histogram < 0 ? m.histogram : NaN, "red", 1, 0, 1, "histogram");
  ctx.plot("MACD", m.macd, "blue", 1);
  ctx.plot("Signal", m.signal, "orange", 1);
}
` },
    { id: 'series', name: T.tpl4, code: `// Your own series with pine.*: linreg of (close - range mid), its EMA, and momentum
const dev = [];
function onBar(bar, ctx) {
  const n = 20;
  const mid = pine.avg(pine.highest(pine.high, n), pine.lowest(pine.low, n));
  dev.push(bar.close - mid);
  const v = pine.linreg(dev, n, 0);
  ctx.plot("Up", v >= 0 ? v : NaN, "teal", 1, 0, 1, "histogram");
  ctx.plot("Down", v < 0 ? v : NaN, "red", 1, 0, 1, "histogram");
  ctx.plot("EMA 9", pine.ema(dev, 9), "orange", 1);
  ctx.plot("Momentum 10", bar.close - pine.at(pine.close, 10), "cyan", 2);
}
` },
    { id: 'signals', name: T.tpl5, code: `// EMA cross signals: markers and a label on the last bar
function onInit(ctx) { ctx.params.fast = 9; ctx.params.slow = 21; }
function onBar(bar, ctx) {
  const f = pine.ema(pine.close, ctx.params.fast);
  const s = pine.ema(pine.close, ctx.params.slow);
  ctx.plot("Fast", f, "gold");
  ctx.plot("Slow", s, "sky");
  pine.shape(pine.crossover(f, s), { shape: "arrowUp", location: "below", color: "lime", text: "B" });
  pine.shape(pine.crossunder(f, s), { shape: "arrowDown", location: "above", color: "red", text: "S" });
  if (barstate.islast) pine.label(pine.bar_index, bar.high, "Fast " + f.toFixed(2), { style: "down", color: "#f0b90b", textcolor: "#111111" });
}
` },
  ];
  const CODE_GUIDE = `BackComTrader custom indicator API (plain JavaScript, runs in a sandboxed worker; there is no Pine runtime)
STRUCTURE: function onInit(ctx) {...} (optional, once) · function onBar(bar, ctx) {...} (required, oldest → newest). bar = {time, open, high, low, close, volume}. Variables declared outside the functions keep their value between bars.
PLOT: ctx.plot(name, value, color?, pane?, lineStyle?, lineWidth?, type?) — unique name; NaN = gap; color: green teal red blue sky cyan yellow gold orange purple pink magenta lime white gray or hex/rgba (fixed by the first call); pane 0 = price, 1, 2… = own panes; lineStyle 0 solid / 2 dashed; lineWidth 1-4; type "line" | "histogram" (pane ≥ 1). Level: ctx.plot("70", 70, "gray", 1, 2). ctx.fill_band(nameA, nameB, color) in onInit (price-pane lines). ctx.color(name, alpha).
INPUTS: ctx.params.len = 14 in onInit (numbers become editable in ⚙). ctx.bar_idx(), ctx.n_bars(), barstate.islast.
BUILT-IN (current bar, raw OHLCV): ctx.ta.sma|ema|rma|wma|hma|dema|tema(len, source?) · vwma(len) · linreg(len, off?, source?) · rsi(len, source?) · cci · roc · williams_r · mfi · obv() · atr(len) · tr() · stdev(len, source?) · highest/lowest(len, source?) · vwap() · macd(f,s,sig) → {macd, signal, histogram} · bbands/keltner/donchian(len, k) → {upper, mid, lower} · stoch(len, k, d) → {k, d} · adx(len) → {adx, plusDI, minusDI} · supertrend(len, mult) → {trend, upper, lower} · psar(step, max) · aroon(len) → {up, down}. source: close open high low hl2 hlc3 ohlc4. ctx.htf("1h"|"4h"|"1d"|"1w"…, "ema", {period: 20}) = last CLOSED higher-timeframe value of the same symbol.
pine.*: arrays pine.open/high/low/close/volume/time/hl2/hlc3/ohlc4/tr (oldest → newest), pine.bar_index; helpers take an array or a number (a number keeps its own hidden history — call it on EVERY bar): sum sma wma stdev highest lowest linreg(a, n, off) ema rma at(a, k) change(a, k) crossover crossunder nz avg pivothigh(a, L, R) pivotlow(a, L, R). close[1] → pine.at(pine.close, 1).
DRAWING (final state is drawn): pine.label(x, y, text, {color, textcolor, style: down|up|left|right|none, size}) · pine.line(x1, y1, x2, y2, {color, width, style: solid|dashed|dotted, extend: none|right|left|both}) · pine.box(l, t, r, b, {border_color, bgcolor, text}) · pine.linefill(l1, l2, color) · pine.table(id, "top_right", [[...]]) · pine.shape(cond, {shape: arrowUp|arrowDown|circle|square, location: above|below|inbar|absolute, color, text}) · pine.bgcolor(color) · pine.barcolor(color). x = bar index (pine.bar_index = current), y = price. Handles have .delete() and set_* setters.
ORDERS (optional markers): ctx.buy_market(size, sl?, tp?), ctx.sell_market(size, sl?, tp?), ctx.close_all().
NOT SUPPORTED: alertcondition, request.security for another symbol, one plot whose colour changes bar by bar (use two plots with NaN).
LIMITS: 8 custom indicators per chart, 8 s per run, no fetch / DOM / storage inside the code; the whole program re-runs when a new bar opens.`;
  const codePrompt = (pine) => `${T.ccPromptHead}\n\n${CODE_GUIDE}\n\n=== PINE SCRIPT ===\n\`\`\`pine\n${pine}\n\`\`\``;
  async function copyText(text) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; } } catch (e) { /* fall through */ }
    try { const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); if (ok) return true; } catch (e) { /* fall through */ }
    return false;
  }
  function openCodeEditor(p, lid) {
    p = p || activePane(); if (!p || !p.layers) return; activate(p);
    const L = lid ? p.layers.layer(lid) : null;
    const editing = L && L.isCode ? L : null;
    const store = LY.codeStore; const draft = store.draft() || {};
    let code;
    if (editing) code = store.get(editing.def.ch) || '';
    else {
      const norm = (s) => PX.codeStripFence(String(s || '')).replace(/\s+/g, '');
      const inPane = p.layers.list.filter((x) => x.isCode).map((x) => norm(store.get(x.def.ch)));
      code = draft.code && !inPane.includes(norm(draft.code)) ? draft.code : CODE_TEMPLATES[0].code;
    }
    const recent = store.recent().slice().reverse();
    const firstLine = (c) => (String(c).split('\n').map((s) => s.trim()).find(Boolean) || '').replace(/^\/\/\s*/, '').slice(0, 60);
    const n = p.layers.codeCount(); const symTf = `${symLabel(p.sym)} ${CORE.tfLabel(p.cell.tf)}`;
    const note = editing ? T.ccSlotEdit.replace('{name}', editing.def.label).replace('{sym}', symTf) : n >= LY.CODE_MAX ? T.ccSlotFull : T.ccSlotNew.replace('{sym}', symTf).replace('{k}', n);
    openDialog('is-cc', `${head(T.ccTitle)}
      <div class="ch-tabs" role="tablist"><button type="button" class="ch-tab is-on" data-tab="code">${esc(T.ccTabCode)}</button><button type="button" class="ch-tab" data-tab="pine">${esc(T.ccTabPine)}</button><button type="button" class="ch-tab" data-tab="help">${esc(T.ccTabHelp)}</button></div>
      <div class="ch-dlg-form ch-cc">
        <div class="ch-tabp" data-p="code">
          <p class="ch-cc-note"${note ? '' : ' hidden'}>${esc(note)}</p>
          <div class="ch-field"><label for="cc-name">${esc(T.ccName)}</label><input id="cc-name" maxlength="40" placeholder="${esc(T.ccDefaultName)}" value="${esc(editing ? editing.def.label : draft.name || '')}"></div>
          <div class="ch-cc-row"><select id="cc-tpl" aria-label="${esc(T.ccInsertTpl)}"><option value="">${esc(T.ccInsertTpl)}</option>${CODE_TEMPLATES.map((t, k) => `<option value="${k}">${esc(t.name)}</option>`).join('')}</select>
            <select id="cc-recent" aria-label="${esc(T.ccRecent)}"><option value="">${esc(recent.length ? T.ccRecentN.replace('{n}', recent.length) : T.ccRecentNone)}</option>${recent.map((h) => `<option value="${h}">${esc(firstLine(store.get(h)))}</option>`).join('')}</select>
            <button type="button" class="ch-btn" id="cc-new">${ic('plus')}${esc(T.ccNew)}</button><button type="button" class="ch-btn" id="cc-link" title="${esc(T.ccCopyLink)}">${ic('external')}</button></div>
          <textarea id="cc-code" class="ch-cc-code" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off" placeholder="function onBar(bar, ctx) { ctx.plot(&quot;EMA 20&quot;, ctx.ta.ema(20)); }">${esc(code)}</textarea>
          <div class="ch-cc-status" id="cc-status" role="status"></div>
        </div>
        <div class="ch-tabp" data-p="pine" hidden>
          <p class="ch-cc-help">${esc(T.ccPineHelp)}</p>
          <textarea id="cc-pine" class="ch-cc-code ch-cc-pine" spellcheck="false" wrap="off" placeholder="//@version=5&#10;indicator(&quot;My indicator&quot;)&#10;plot(ta.ema(close, 20))">${esc(draft.pine || '')}</textarea>
          <div class="ch-cc-row"><button type="button" class="ch-btn ch-btn-accent" id="cc-copyprompt">${ic('copy')}${esc(T.ccCopyPrompt)}</button></div>
          <div class="ch-cc-status" id="cc-pstatus" role="status"></div>
          <p class="ch-cc-help ch-cc-small">${esc(T.ccPineNote)}</p>
        </div>
        <div class="ch-tabp ch-cc-guide" data-p="help" hidden>${T.ccGuideHtml}<pre class="ch-cc-api">${esc(CODE_GUIDE)}</pre></div>
        <div class="ch-dlg-foot"><button type="button" class="ch-btn" id="cc-remove"${editing ? '' : ' hidden'}>${esc(T.ccRemove)}</button><span class="ch-grow"></span><button type="button" class="ch-btn" data-close>${esc(T.close)}</button><button type="button" class="ch-btn ch-btn-accent" id="cc-run">▶ ${esc(T.ccRun)}</button></div>
      </div>`);
    const ta = $('#cc-code'), pineTa = $('#cc-pine'), nameIn = $('#cc-name'), st = $('#cc-status');
    let cur = editing; let undoCode = null; let runSeq = 0; let draftT = 0;
    const status = (msg, cls, undo) => { st.className = 'ch-cc-status' + (cls ? ' is-' + cls : ''); st.textContent = msg; if (undo) { const b = document.createElement('button'); b.type = 'button'; b.className = 'ch-btn ch-btn-sm'; b.textContent = '↶ ' + T.ccUndo; b.onclick = () => { ta.value = undoCode; undoCode = null; status(T.ccUndone); saveDraft(); }; st.append(' ', b); } };
    const saveDraft = () => { clearTimeout(draftT); draftT = setTimeout(() => store.saveDraft({ code: ta.value, name: nameIn.value, pine: pineTa.value }), 400); };
    const replaceCode = (c) => { const old = ta.value; ta.value = c; if (old.trim() && old !== c) { undoCode = old; status(T.ccReplaced, '', true); } else status(''); saveDraft(); };
    const tabKey = (el) => el.addEventListener('keydown', (e) => {
      if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); const s = el.selectionStart, en = el.selectionEnd; el.value = el.value.slice(0, s) + '  ' + el.value.slice(en); el.selectionStart = el.selectionEnd = s + 2; saveDraft(); }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && el === ta) { e.preventDefault(); run(); }
    });
    tabKey(ta); tabKey(pineTa);
    [ta, pineTa, nameIn].forEach((el) => el.addEventListener('input', saveDraft));
    $('#cc-tpl').addEventListener('change', (e) => { const k = e.target.value; if (k !== '') replaceCode(CODE_TEMPLATES[+k].code); e.target.value = ''; });
    $('#cc-recent').addEventListener('change', (e) => { const h = e.target.value; if (h) replaceCode(store.get(h) || ''); e.target.value = ''; });
    $('#cc-link').addEventListener('click', async () => { const c = PX.codeStripFence(ta.value).trim(); if (!c) { status(T.ccEmpty, 'err'); return; } const url = location.origin + location.pathname + '?sym=' + encodeURIComponent(p.sym.id) + '&tf=' + p.cell.tf + PX.codeToHash(c); if (await copyText(url)) status(T.ccLinkCopied, 'ok'); else promptDialog(T.ccCopyLink, url); });
    $('#cc-new').addEventListener('click', () => { cur = null; ta.value = CODE_TEMPLATES[0].code; nameIn.value = ''; $('#cc-remove').hidden = true; status(T.ccDrafting); saveDraft(); });
    $('#cc-remove').addEventListener('click', () => { if (!cur || !p.layers.layer(cur.lid)) { status(T.ccNotApplied, 'err'); return; } const lbl = cur.def.label; p.layers.removeLayer(cur.lid); cur = null; $('#cc-remove').hidden = true; status(T.ccRemoved.replace('{name}', lbl)); });
    $('#cc-copyprompt').addEventListener('click', async () => {
      const ps = $('#cc-pstatus'); const src = pineTa.value.trim(); if (!src) { ps.className = 'ch-cc-status is-err'; ps.textContent = T.ccPineEmpty; return; }
      const prompt = codePrompt(src);
      if (await copyText(prompt)) { ps.className = 'ch-cc-status is-ok'; ps.textContent = T.ccPromptCopied; return; }
      ps.className = 'ch-cc-status'; ps.innerHTML = `${esc(T.ccPromptManual)}<textarea class="ch-cc-code ch-cc-manual" readonly>${esc(prompt)}</textarea>`;
    });
    function run() {
      const raw = ta.value; const c = PX.codeStripFence(raw); if (c !== raw) ta.value = c;
      if (!c.trim()) { status(T.ccEmpty, 'err'); return; }
      if (window.BCChartPane.NON_TIME[p.cell.type]) { status(T.ccNonTimeRun, 'err'); return; }
      if (p.bars.length < 3) { status(T.ccNoBars, 'err'); return; }
      const my = ++runSeq; status(T.ccRunning);
      LY.runner.run(c, p.bars, null, LANG).then((resp) => {
        if (my !== runSeq || dlg.hidden) return;
        const sum = PX.codeRunSummary(resp);
        if (!sum.lines.length && !sum.draws && !sum.trades) { status(T.ccNothing, 'err'); return; }
        const name = nameIn.value.trim();
        let verb;
        if (cur && p.layers.layer(cur.lid)) { p.layers.updateCode(cur.lid, c, name || cur.def.label); verb = T.ccUpdated; }
        else { const L2 = p.layers.addCode(c, name); if (!L2) { status(T.ccFull, 'err'); return; } cur = L2; verb = T.ccAdded; $('#cc-remove').hidden = false; }
        status(`✓ ${PX.codeSummaryText(sum, { lines: T.ccSumLines, pane: T.ccSumPane, draws: T.ccSumDraws, trades: T.ccSumTrades })} — ${verb} ${symLabel(p.sym)} ${CORE.tfLabel(p.cell.tf)}.`, 'ok');
        store.saveDraft({ code: c, name, pine: pineTa.value });
      }, (e) => { if (my === runSeq && !dlg.hidden) status(T.ccErrPrefix + ' ' + PX.codeErrText(e, LANG), 'err'); });
    }
    $('#cc-run').addEventListener('click', run);
    box.addEventListener('click', (e) => { const t = e.target.closest('[data-tab]'); if (!t) return; const codeTab = t.dataset.tab === 'code'; $('#cc-run').hidden = !codeTab; $('#cc-remove').hidden = !codeTab || !cur; });
    if (!editing && n >= LY.CODE_MAX) status(T.ccSlotFull, 'err');
    setTimeout(() => { if (window.innerWidth > 768) ta.focus(); }, 30);
  }

  // ---------- strategy / custom-layer settings (Inputs · Style · Visibility) ----------
  function openLayerSettings(p, lid) {
    const L = p.layers && p.layers.layer(lid); if (!L) return; activate(p);
    const def = L.def; const isCode = L.isCode;
    const custom = !isCode && !!def.custom; // a Quant strategy in the slot: params from its source, edited as pov overrides
    const builtin = !isCode && !custom && PX.BUILTIN_BY_ID[def.builtin];
    const prm = isCode || custom ? Object.entries((L.resp && L.resp.params) || {}).map(([k, v]) => ({ k, d: v })) : builtin.params;
    const cur = isCode || custom ? def.pov || {} : def.params || {};
    const inputs = (prm.length ? prm.map((x) => `<div class="ch-field"><label for="ly-${esc(x.k)}">${esc(isCode || custom ? x.k : T['stp_' + x.k] || x.k)}</label><input type="number" id="ly-${esc(x.k)}" data-lyp="${esc(x.k)}" step="${x.step || 'any'}"${x.min != null ? ` min="${x.min}" max="${x.max}"` : ''} value="${cur[x.k] != null ? cur[x.k] : x.d}"></div>`).join('') : `<p class="ch-confirm">${esc(T.noInputs)}</p>`)
      + (isCode ? `<button type="button" class="ch-btn ch-btn-ghost" data-lyedit>${ic('pen')}${esc(T.ccOpenEditor)}</button>` : `<p class="ch-info-note">${ic('info')}<span>${esc(custom ? T.stQuantNote : T.stOursLong)}</span></p>
        <div class="ch-field"><label for="ly-sm">${esc(T.stSignals)}</label><select id="ly-sm">${[['last', T.stSigLast], ['active', T.stSigActive], ['all', T.stSigAll]].map(([v, l]) => `<option value="${v}"${(def.signalMode || 'last') === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        <div class="ch-field"><label for="ly-sl">${esc(T.stSigN)}</label><input type="number" id="ly-sl" min="1" max="100" value="${def.signalLimit || 5}"></div>
        ${custom ? '' : `<div class="ch-field ch-field-check"><input type="checkbox" id="ly-all"><label for="ly-all">${esc(T.stApplyAll)}</label></div>`}`);
    const style = def.style || {}; const rows = (L.names || []).map(([kind, name, color]) => {
      const ov = (style[kind] || {})[name] || {}; const id = kind + ':' + name;
      return `<div class="ch-field ch-field-plot" data-lyrow="${esc(id)}"><label class="ch-field-check"><input type="checkbox" data-lyon${ov.off ? '' : ' checked'}>${esc(name)}</label><input type="color" data-lyc value="${toHex(ov.c || color || '#2962ff')}" aria-label="colour"><select data-lyw aria-label="width">${[1, 2, 3, 4, 5].map((w) => `<option value="${w}"${(ov.w || 0) === w ? ' selected' : ''}>${w}px</option>`).join('')}<option value="0"${ov.w ? '' : ' selected'}>${esc(T.reset)}</option></select>${kind === 'm' ? `<label class="ch-field-check"><input type="checkbox" data-lydash${ov.dash ? ' checked' : ''}>${esc(T.dashed)}</label>` : ''}</div>`;
    }).join('');
    const r = L.resp || {}; const hasDraw = r.drawings && Object.values(r.drawings).some((a) => Array.isArray(a) && a.length);
    const other = `<div class="ch-mh">${esc(T.lyOther)}</div>${(r.fills || []).length ? `<div class="ch-field ch-field-check"><input type="checkbox" id="ly-fill"${style.fillOff ? '' : ' checked'}><label for="ly-fill">${esc(T.lyFill)}</label></div>` : ''}${hasDraw ? `<div class="ch-field ch-field-check"><input type="checkbox" id="ly-draw"${style.drawOff ? '' : ' checked'}><label for="ly-draw">${esc(T.lyDraw)}</label></div>` : ''}<div class="ch-field ch-field-check"><input type="checkbox" id="ly-mk"${style.mkOff ? '' : ' checked'}><label for="ly-mk">${esc(T.lyMarkers)}</label></div>`;
    const vis = def.tfVis || {};
    const visHtml = `<p class="ch-cc-help">${esc(T.lyVisHint)}</p>` + Object.entries(CORE.TFVIS_LIMITS).map(([g, [mn, mx]]) => { const c = vis[g] || { on: true, min: mn, max: mx }; return `<div class="ch-field ch-field-vis"><label class="ch-field-check"><input type="checkbox" data-von="${g}"${c.on ? ' checked' : ''}>${esc(T['g' + g])}</label><input type="number" data-vmin="${g}" min="${mn}" max="${mx}" value="${c.min}" aria-label="min"><span>–</span><input type="number" data-vmax="${g}" min="${mn}" max="${mx}" value="${c.max}" aria-label="max"></div>`; }).join('');
    openDialog('is-set', `${head((isCode ? T.ccTitleShort : T.stTitle) + ' — ' + p.layers.labelOf(L))}
      <div class="ch-tabs" role="tablist"><button type="button" class="ch-tab${isCode || custom ? ' is-on' : ''}" data-tab="in">${esc(T.inputs)}</button><button type="button" class="ch-tab${isCode || custom ? '' : ' is-on'}" data-tab="st">${esc(T.style)}</button><button type="button" class="ch-tab" data-tab="vi">${esc(T.visibility)}</button></div>
      <form id="ch-lyf" class="ch-dlg-form"><div class="ch-tabp" data-p="in"${isCode || custom ? '' : ' hidden'}>${inputs}</div><div class="ch-tabp" data-p="st"${isCode || custom ? ' hidden' : ''}>${rows || ''}${other}</div><div class="ch-tabp" data-p="vi" hidden>${visHtml}</div>
      <div class="ch-dlg-foot"><span class="ch-grow"></span><button type="button" class="ch-btn" data-close>${esc(T.cancel)}</button><button type="submit" class="ch-btn ch-btn-accent">${esc(T.apply)}</button></div></form>`);
    const ed = $('[data-lyedit]', box); if (ed) ed.addEventListener('click', () => { closeDialog(); openCodeEditor(p, lid); });
    $('#ch-lyf').addEventListener('submit', (e) => {
      e.preventDefault(); pushUndo(T.uSettings);
      const np = {}; for (const el of $$('[data-lyp]', box)) { const k = el.dataset.lyp; const x = prm.find((y) => String(y.k) === k); let v = +el.value; if (!Number.isFinite(v)) continue; if (x && x.min != null) v = Math.max(x.min, Math.min(x.max, v)); if (!x || v !== x.d) np[k] = v; }
      const ns = { d: {}, m: {} };
      for (const row of $$('[data-lyrow]', box)) {
        const [kind, ...rest] = row.dataset.lyrow.split(':'); const name = rest.join(':'); const base = (L.names.find((q) => q[0] === kind && q[1] === name) || [])[2] || '#2962ff';
        const o = {}; if (!$('[data-lyon]', row).checked) o.off = true; const c = $('[data-lyc]', row).value; if (c.toLowerCase() !== toHex(base).toLowerCase()) o.c = c; const w = +$('[data-lyw]', row).value; if (w) o.w = w; const dsh = $('[data-lydash]', row); if (dsh && dsh.checked) o.dash = true;
        if (Object.keys(o).length) ns[kind][name] = o;
      }
      const fl = $('#ly-fill', box), dr = $('#ly-draw', box), mk = $('#ly-mk', box);
      if (fl && !fl.checked) ns.fillOff = true; if (dr && !dr.checked) ns.drawOff = true; if (mk && !mk.checked) ns.mkOff = true;
      if (!Object.keys(ns.d).length) delete ns.d; if (!Object.keys(ns.m).length) delete ns.m;
      const tv = {}; for (const g of Object.keys(CORE.TFVIS_LIMITS)) tv[g] = { on: $(`[data-von="${g}"]`, box).checked, min: +$(`[data-vmin="${g}"]`, box).value, max: +$(`[data-vmax="${g}"]`, box).value };
      const tfVis = CORE.tfVisClean(tv);
      const patch = { style: Object.keys(ns).length ? ns : null, tfVis };
      const paramsChanged = JSON.stringify(np) !== JSON.stringify(cur || {});
      if (isCode) patch.pov = Object.keys(np).length ? np : null; else if (custom) { patch.pov = Object.keys(np).length ? np : null; patch.signalMode = $('#ly-sm', box).value; patch.signalLimit = Math.max(1, Math.min(100, +$('#ly-sl', box).value || 5)); } else { patch.params = Object.keys(np).length ? np : null; patch.signalMode = $('#ly-sm', box).value; patch.signalLimit = Math.max(1, Math.min(100, +$('#ly-sl', box).value || 5)); }
      const how = paramsChanged || JSON.stringify(tfVis) !== JSON.stringify(def.tfVis || null) ? 'run' : 'draw';
      p.layers.applySettings(lid, patch, how);
      const all = $('#ly-all', box);
      if (all && all.checked) {
        let n = 0, skip = 0;
        for (const q of panes) { if (!q || q === p || !q.layers) continue; if (window.BCChartPane.NON_TIME[q.cell.type]) { skip++; continue; } q.layers.setStrategy(def.builtin, def.label); q.layers.applySettings('s', JSON.parse(JSON.stringify({ hidden: def.hidden, style: def.style, tfVis: def.tfVis, signalMode: def.signalMode, signalLimit: def.signalLimit, params: def.params })), 'run'); n++; }
        toast(T.stAppliedN.replace('{label}', p.layers.labelOf(L)).replace('{n}', n) + (skip ? ' · ' + T.stSkippedN.replace('{k}', skip) : ''));
      }
      save(); closeDialog();
    });
  }

  // ---------- pane context menu (right-click on an empty part of the chart) ----------
  const SCALES = ['normal', 'log', 'pct', 'idx'], SCALE_LBL = { normal: T.scaleNormal, log: T.scaleLog, pct: T.scalePct, idx: T.scaleIdx };
  const CROSS = ['normal', 'magnet', 'ohlc'], CROSS_LBL = { normal: T.crossNormal, magnet: T.crossMagnet, ohlc: T.crossOhlc };
  const THEME_KEYS = ['bg', 'text', 'up', 'down', 'border', 'borderUp', 'borderDown', 'wick', 'wickUp', 'wickDown', 'gridColor', 'scaleBorder', 'gridV', 'gridH', 'volUp', 'volDown'];
  function clearAllLayers(p) {
    pushUndo(T.uRemoveInd);
    p.cell.inds = p.cell.inds.filter((x) => x.id === 'VOL'); if (p.layers) p.layers.clearAll();
    save(); p.rebuildIndicators();
  }
  function syncThemeAll(p) {
    pushUndo(T.uSettings); const src = p.cell.s;
    S.cells.forEach((c) => { for (const k of THEME_KEYS) c.s[k] = src[k]; });
    save(); panes.forEach((q) => q && q !== p && q.applySettings()); toast(T.ctxThemeSynced);
  }
  function openPaneCtx(p, info) {
    activate(p); const s = p.cell.s; const last = p.lastPrice(); const price = info && info.price;
    const nInd = p.cell.inds.filter((x) => x.id !== 'VOL').length + (p.layers ? p.layers.count() : 0); const nDraw = p.drawings.list.length;
    const nextOf = (arr, v) => arr[(arr.indexOf(v) + 1) % arr.length];
    const sc = s.scale || 'normal', cr = s.crosshair || 'normal';
    const mi = (c, label, extra = '', cls = '') => `<button type="button" class="ch-mi${cls}" data-c="${c}"${extra}>${label}</button>`;
    const kb = (k) => ` <kbd>${k}</kbd>`;
    let html = '';
    const apx = (v) => PX.fmtAlertPrice(v, { last, src: p.sym.cat === 'forex' ? 'forex' : 'crypto', sym: p.sym.id });
    if (info && info.alert) html += mi('al-del:' + info.alert.id, `🔕 ${esc(T.ctxAlertDel.replace('{p}', apx(info.alert.price)))}`, '', ' is-danger');
    else if (price != null && Number.isFinite(price) && price > 0) html += mi('al-add', `🔔 ${esc(T.ctxAlertAdd.replace('{p}', apx(price)))}${last != null ? (price < last ? ' ▼' : ' ▲') : ''}`);
    html += mi('al-manage', `🔔 ${esc(T.ctxAlertManage)}`) + mi('al-lock', S.alertsLocked ? `🔓 ${esc(T.ctxAlertUnlock)}` : `🔒 ${esc(T.ctxAlertLock)}`);
    html += '<div class="ch-msep"></div>' + mi('autoscale', `↺ ${esc(T.ctxAutoScale)}`) + mi('scale', `${esc(T.scale)}: ${esc(SCALE_LBL[sc])} → ${esc(SCALE_LBL[nextOf(SCALES, sc)])}`) + mi('cross', `${esc(T.crosshair)}: ${esc(CROSS_LBL[cr])} → ${esc(CROSS_LBL[nextOf(CROSS, cr)])}`);
    html += mi('vol', `${esc(T.volumeBars)}${s.volume !== false ? ' ✓' : ''}`) + mi('legend', `${esc(T.indLegend)}${s.legend !== false ? ' ✓' : ''}`);
    html += mi('hideInd', `${esc(p.cell.indsHidden ? T.showAllInds : T.hideAllInds)}${kb('Shift+I')}`) + mi('hideDraw', `${esc(T.hideDraw)}${kb('Shift+D')}`) + mi('hideAlerts', `${esc(T.ctxHideAlerts)}${kb('Shift+A')}`);
    html += '<div class="ch-msep"></div>' + mi('clearDraw', `${esc(T.clearDraw)} (${nDraw})`, nDraw ? '' : ' disabled') + mi('clearAll', `🗑 ${esc(T.ctxClearAll)} (${nInd})`, nInd ? '' : ' disabled', ' is-danger');
    html += '<div class="ch-msep"></div>' + mi('copyImg', `${ic('copy')}${esc(T.copyImgPane)}`) + mi('dlImg', `${ic('download')}${esc(T.downloadPane)}`) + mi('share', `${ic('external')}${esc(T.shareLink)}`);
    html += '<div class="ch-msep"></div>' + mi('themeSync', `🎨 ${esc(T.ctxThemeSync)}`) + mi('settings', `${ic('gear')}${esc(T.chartSettings)}…`);
    openCtxMenu(info ? info.x : 100, info ? info.y : 100, html, (c) => {
      if (c === 'al-add') addAlert({ sym: p.sym.id, price: +(+price).toFixed(p.dp), cond: 'cross' });
      else if (c.startsWith('al-del:')) { const id = c.slice(7); if (isSrv(id)) { if (CLOUD()) CLOUD().delServer(id); } else { ALERTS = ALERTS.filter((a) => a.id !== id); saveAlerts(); } toast(T.alertDeleted); }
      else if (c === 'al-manage') openAlerts();
      else if (c === 'al-lock') toggleAct('lockAlerts');
      else if (c === 'autoscale') p.chart.priceScale('right').applyOptions({ autoScale: true });
      else if (c === 'scale') { pushUndo(T.uSettings); s.scale = nextOf(SCALES, sc); save(); p.applySettings(); }
      else if (c === 'cross') { pushUndo(T.uSettings); s.crosshair = nextOf(CROSS, cr); save(); p.applySettings(); }
      else if (c === 'vol') { pushUndo(T.uSettings); s.volume = s.volume === false; save(); syncVolume(p); }
      else if (c === 'legend') { s.legend = s.legend === false; save(); p.renderLegend(); }
      else if (c === 'hideInd') toggleAct('hideInd');
      else if (c === 'hideDraw') toggleAct('hide');
      else if (c === 'hideAlerts') toggleAct('hideAlerts');
      else if (c === 'clearDraw') confirmDialog(T.clearConfirm).then((ok) => ok && p.drawings.clear());
      else if (c === 'clearAll') confirmDialog(T.ctxClearAllQ).then((ok) => ok && clearAllLayers(p));
      else if (c === 'copyImg') snapshot('copy', 'pane');
      else if (c === 'dlImg') snapshot('download', 'pane');
      else if (c === 'share') copyShare(p);
      else if (c === 'themeSync') syncThemeAll(p);
      else if (c === 'settings') openSettings(p);
    });
  }

  // ---------- share links: ?sym&tf&cs&inds&draws (one-shot on open) ----------
  function shareUrl(p) {
    const c = p.cell;
    const inds = c.inds.filter((x) => x.id !== 'VOL').map((x) => { const d = IND.defaults(x.id); const o = {}; for (const [k, v] of Object.entries(x.params || {})) if (d[k] !== v) o[k] = v; return { id: x.id, p: o }; });
    const base = location.origin + location.pathname + '?';
    let q = PX.shareEncode({ sym: c.sym, tf: c.tf, cs: c.type, inds, draws: p.drawings.list });
    let trimmed = false;
    if ((base + q).length > 7000) { q = PX.shareEncode({ sym: c.sym, tf: c.tf, cs: c.type, inds }); trimmed = true; }
    return { url: base + q, trimmed };
  }
  async function copyShare(p) {
    const r = shareUrl(p || activePane());
    if (await copyText(r.url)) toast(r.trimmed ? T.shareCopiedNoDraw : T.shareCopied);
    else promptDialog(T.shareLink, r.url);
  }

  // ---------- snapshot: whole grid or the selected pane, download or copy (Safari-safe ClipboardItem) ----------
  function shotHeader(src, th, left) {
    const hh = PX.shotHeaderH(src.height); const out = document.createElement('canvas'); out.width = src.width; out.height = src.height + hh;
    const x = out.getContext('2d');
    x.fillStyle = th.bg; x.fillRect(0, 0, out.width, out.height); x.fillStyle = th.surface; x.fillRect(0, 0, out.width, hh); x.fillStyle = th.hair; x.fillRect(0, hh - 1, out.width, 1);
    x.drawImage(src, 0, hh);
    const pad = Math.round(hh * 0.36); x.textBaseline = 'middle';
    x.font = `600 ${Math.round(hh * 0.45)}px ${th.font}`; x.fillStyle = th.ink; x.textAlign = 'left'; x.fillText(left, pad, hh / 2);
    x.font = `700 ${Math.round(hh * 0.32)}px ${th.font}`; x.fillStyle = th.accent; x.textAlign = 'right'; x.fillText(BRAND, out.width - pad, hh / 2);
    return out;
  }
  const stampNow = () => { let t; try { t = new Date().toLocaleString('en-GB', Object.assign({ day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }, tzOpt())).replace(',', ''); } catch (e) { t = new Date().toISOString().slice(0, 16).replace('T', ' '); } return t + ' ' + tzName(); };
  function shotCanvas(scope) {
    const p = activePane(); const th = themeFor(p.cell.s);
    const vis = visibleCells().map((k) => panes[k]).filter(Boolean);
    if (scope !== 'grid' || vis.length < 2) return { c: shotHeader(p.snapshotBare(), th, `${symLabel(p.sym)} · ${CORE.tfLabel(p.cell.tf)}  ·  ${stampNow()}`), name: PX.shotName({ mode: scope === 'grid' ? 'grid' : 'pane', panes: 1, sym: symLabel(p.sym), tf: p.cell.tf }) };
    const gr = gridEl.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
    const c = document.createElement('canvas'); c.width = Math.round(gr.width * dpr); c.height = Math.round(gr.height * dpr);
    const x = c.getContext('2d'); x.fillStyle = TOK.hair || th.hair; x.fillRect(0, 0, c.width, c.height);
    for (const q of vis) { const r = q.chartEl.getBoundingClientRect(); const pc = q.snapshotBare(); x.drawImage(pc, Math.round((r.left - gr.left) * dpr), Math.round((r.top - gr.top) * dpr), Math.round(r.width * dpr), Math.round(r.height * dpr)); }
    return { c: shotHeader(c, th, `${vis.map((q) => symLabel(q.sym)).slice(0, 4).join(' · ')}${vis.length > 4 ? ' …' : ''}  ·  ${stampNow()}`), name: PX.shotName({ mode: 'grid', panes: vis.length }) };
  }
  function snapshot(mode, scope) {
    const p = activePane(); if (!p) return;
    let shot; try { shot = shotCanvas(scope || 'pane'); } catch (e) { console.warn(e); toast(T.shotFail); return; }
    const blobP = new Promise((res, rej) => shot.c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/png'));
    if (mode === 'copy') {
      if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) { toast(T.copyUnsupported); return; }
      let item; // built synchronously inside the click so Safari keeps the user gesture
      try { item = new ClipboardItem({ 'image/png': blobP }); } catch (e) { item = null; }
      const done = () => toast(T.copiedImg), fail = (er) => toast(T.copyFail.replace('{m}', (er && er.message) || er));
      if (item) navigator.clipboard.write([item]).then(done, fail);
      else blobP.then((b) => navigator.clipboard.write([new ClipboardItem({ 'image/png': b })])).then(done, fail);
      return;
    }
    blobP.then((blob) => {
      const url = URL.createObjectURL(blob);
      if (mode === 'open') { window.open(url, '_blank', 'noopener'); return; }
      const a = document.createElement('a'); a.href = url; a.download = shot.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000); toast(T.saved);
    }).catch(() => toast(T.shotFail));
  }

  // ---------- toast ----------
  let toastT = 0;
  function toast(msg, ms) { const t = $('#ch-toast'); t.textContent = msg; t.hidden = false; t.classList.remove('is-in'); void t.offsetWidth; t.classList.add('is-in'); clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms || 2400); }

  // ---------- horizontal strips: fade the side that has more (data-ovf = l | r | lr) ----------
  const OVF_SEL = '.ch-top, .ch-mnav, .ch-wl-chips, .ch-chips, .ch-tabs';
  function ovf(el) { const max = el.scrollWidth - el.clientWidth; const v = max > 2 ? (el.scrollLeft > 2 ? 'l' : '') + (el.scrollLeft < max - 2 ? 'r' : '') : ''; if (v) { if (el.dataset.ovf !== v) el.dataset.ovf = v; } else if (el.dataset.ovf) delete el.dataset.ovf; }
  const ovfAll = () => $$(OVF_SEL).forEach(ovf);
  document.addEventListener('scroll', (e) => { const t = e.target; if (t && t.matches && t.matches(OVF_SEL)) ovf(t); }, { capture: true, passive: true });
  if (window.ResizeObserver) { const ro = new ResizeObserver(ovfAll); $$('.ch-top, .ch-mnav, .ch-wl-chips').forEach((el) => ro.observe(el)); }
  new MutationObserver(() => requestAnimationFrame(ovfAll)).observe(box, { childList: true });
  new MutationObserver(() => requestAnimationFrame(ovfAll)).observe($('#ch-wl-chips'), { childList: true });

  // ---------- touch: double-tap on the chart resets the view (pan / zoom / price scale) ----------
  let tap0 = null, tapDown = null;
  gridEl.addEventListener('pointerdown', (e) => { tapDown = e.pointerType === 'touch' && e.isPrimary ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; }, true);
  gridEl.addEventListener('pointerup', (e) => {
    const d = tapDown; tapDown = null;
    if (!d || e.pointerType !== 'touch' || e.timeStamp - d.t > 260 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12 || !e.target.closest('.ch-chart')) { tap0 = null; return; }
    const p = activePane();
    if (tap0 && e.timeStamp - tap0.t < 320 && Math.hypot(e.clientX - tap0.x, e.clientY - tap0.y) < 32 && p && p.drawings.tool === 'cursor' && !p.drawings.pending && !p.drawings.selected) {
      tap0 = null; const ts = p.chart.timeScale(); ts.resetTimeScale(); p.chart.priceScale('right').applyOptions({ autoScale: true }); ts.scrollToRealTime(); return;
    }
    tap0 = { x: e.clientX, y: e.clientY, t: e.timeStamp };
  }, true);

  // ---------- mobile ----------
  function openSheet() { app.classList.add('sheet-open'); scrim.hidden = false; }
  function closeSheet() { app.classList.remove('sheet-open'); if (dlg.hidden) scrim.hidden = true; }
  $('.ch-mnav').addEventListener('click', (e) => {
    const b = e.target.closest('[data-m]'); if (!b) return; const m = b.dataset.m;
    if (m === 'wl') openSheet(); if (m === 'ind') openIndicators(); if (m === 'draw') app.classList.toggle('tools-open'); if (m === 'alerts') openAlerts(); if (m === 'shot') snapshot('download', 'pane');
  });

  // ---------- clock + time-zone picker ----------
  const clockEl = $('#ch-clock');
  function tzName() {
    if (S.tz !== 'local') return S.tz === 'UTC' ? 'UTC' : S.tz.split('/').pop().replace(/_/g, ' ');
    const off = -new Date().getTimezoneOffset(); return 'UTC' + (off >= 0 ? '+' : '−') + Math.floor(Math.abs(off) / 60) + (Math.abs(off) % 60 ? ':' + String(Math.abs(off) % 60).padStart(2, '0') : '');
  }
  function syncClock() { clockEl.hidden = S.clockOn === false; }
  function tick() {
    if (Math.floor(Date.now() / 1000) % 30 === 0) { const ap = activePane(); if (mtfState.codes) mtfPaint(ap); updateSource(); if (ap) $('#ch-live-dot').classList.toggle('is-live', !!ap.bars.length && ap.sym.provider !== 'ratio' && ap.sessionLive(Date.now() / 1000)); }
    let t; try { t = new Date().toLocaleTimeString(LOC, Object.assign({ hour12: false }, tzOpt())); } catch (e) { t = new Date().toISOString().slice(11, 19); }
    clockEl.innerHTML = `${t} <small>${esc(tzName())}</small>`;
    const now = Date.now() / 1000; panes.forEach((p) => p && p.tick(now));
  }
  (function loop() { tick(); setTimeout(loop, 1000 - (Date.now() % 1000) + 15); })(); // aligned to the second
  clockEl.addEventListener('click', (e) => {
    const TZS = ['local', 'UTC', 'Asia/Ho_Chi_Minh', 'Asia/Singapore', 'Asia/Hong_Kong', 'Asia/Shanghai', 'Asia/Tokyo', 'Asia/Kolkata', 'Asia/Dubai', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Australia/Sydney'];
    const r = clockEl.getBoundingClientRect();
    openCtxMenu(r.left, r.top - 8 - 15 * 34, `<div class="ch-mh">${esc(T.timezone)}</div>` + TZS.map((z) => `<button type="button" class="ch-mi${S.tz === z ? ' is-on' : ''}" data-c="${z}">${esc(z === 'local' ? T.tzLocal : z.replace(/_/g, ' '))}</button>`).join(''), (z) => { pushUndo(T.uSettings); S.tz = z; save(); panes.forEach((p) => p && p.applySettings()); tick(); });
    e.stopPropagation();
  });

  // ---------- keyboard ----------
  const tfq = $('#ch-tfq'); let tfBuf = '';
  const showTfq = () => { tfq.hidden = !tfBuf; tfq.innerHTML = `<small>${esc(T.timeframe)}</small><b>${esc(tfBuf)}</b>`; };
  const TOOLKEYS = { t: 'tline', r: 'ray', h: 'hline', v: 'vline', b: 'rect', f: 'fib', x: 'text', m: 'measure', l: 'long', s: 'short', p: null, w: null };
  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
    const p = activePane();
    if (e.key === 'Escape') {
      if (!dlg.hidden) { closeDialog(); return; }
      if (tfBuf) { tfBuf = ''; showTfq(); return; }
      if (!$$('.ch-menu').every((m) => m.hidden) || !flyEl.hidden || !ctxEl.hidden) { closeMenus(); return; }
      if (app.classList.contains('sheet-open')) { closeSheet(); return; }
      if (app.classList.contains('mtf-sheet')) { app.classList.remove('mtf-sheet'); return; }
      if (p) p.drawings.cancel(); return;
    }
    if (typing || !dlg.hidden) return;
    if (document.querySelector('[aria-modal="true"]:not([hidden]):not(#ch-dlg)')) return; // a site-level modal is open
    if (!p) return;
    const armed = p.drawings.tool !== 'cursor';
    if (e.key === 'Enter' && p.drawings.finish()) { e.preventDefault(); return; }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const code = (e.code || '').replace('Key', '').toLowerCase();
      if (code === 'i') { e.preventDefault(); pushUndo(T.uSettings); p.cell.s.invert = !p.cell.s.invert; save(); p.applySettings(); return; }
      if (TOOLKEYS[code]) { e.preventDefault(); pickTool(TOOLKEYS[code]); return; }
      if (code === 'p') { e.preventDefault(); snapshot('download', 'pane'); return; }
      if (code === 'w') { e.preventDefault(); S.wlOpen = !S.wlOpen; save(); syncSide(); return; }
      if (code === 'a') { e.preventDefault(); openAlerts(); return; }
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { if (undoAny()) e.preventDefault(); return; }
      if ((k === 'z' && e.shiftKey) || k === 'y') { if (redoAny()) e.preventDefault(); return; }
      if (k === 'c' && !window.getSelection().toString()) { if (p.drawings.copy()) { e.preventDefault(); toast(T.copied); } return; }
      if (k === 'v') { if (p.drawings.paste()) e.preventDefault(); return; }
      return;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && !tfBuf) { if (p.drawings.deleteSelected()) e.preventDefault(); return; }
    if (e.shiftKey && !armed && e.key.length === 1) {
      const k = e.key.toLowerCase();
      if (k === 'i') { e.preventDefault(); toggleAct('hideInd'); return; }
      if (k === 'd') { e.preventDefault(); toggleAct('hide'); return; }
      if (k === 'a') { e.preventDefault(); toggleAct('hideAlerts'); return; }
      if (k === 'f') { e.preventDefault(); toggleFull(); return; }
    }
    if (e.key === '?') { openHelp(); return; }
    if (e.key === '/') { e.preventDefault(); openIndicators(); return; }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); stepSymbol(e.key === 'ArrowDown' ? 1 : -1); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); stepTf(e.key === 'ArrowRight' ? 1 : -1); return; }
    if (e.key === ' ' && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) { e.preventDefault(); stepSymbol(e.shiftKey ? -1 : 1); return; }
    const ts = p.chart.timeScale();
    if (e.key === '+' || e.key === '=' || e.key === '-') { e.preventDefault(); const r = ts.getVisibleLogicalRange(); if (!r) return; const mid = r.to - 2, span = (r.to - r.from) * (e.key === '-' ? 1.25 : 0.8); ts.setVisibleLogicalRange({ from: mid - span, to: mid + 2 }); return; }
    if (e.key === 'Home') { ts.scrollToRealTime(); return; }
    if (tfBuf || /^[0-9]$/.test(e.key)) {
      if (e.key === 'Enter') { const id = CORE.normTf(tfBuf); tfBuf = ''; showTfq(); if (id && CORE.isTf(id)) setTf(id); else toast(T.badTf); e.preventDefault(); return; }
      if (e.key === 'Backspace') { tfBuf = tfBuf.slice(0, -1); showTfq(); e.preventDefault(); return; }
      if (/^[0-9mhdwMHDW]$/.test(e.key)) { tfBuf += e.key; showTfq(); e.preventDefault(); return; }
    }
    if (/^[a-zA-Z]$/.test(e.key) && !e.shiftKey) { e.preventDefault(); openSearch(e.key.toUpperCase()); }
  });

  // ---------- page visibility: stop sockets and polls while hidden ----------
  document.addEventListener('visibilitychange', () => {
    hiddenPage = document.hidden;
    if (hiddenPage) { panes.forEach((p) => { if (p) { p.stopLive(); if (p.persistBars) p.persistBars(); } }); if (unQuotes) { unQuotes(); unQuotes = null; } clearInterval(quoteTimer); DATA.pause(); }
    else { DATA.resume(); panes.forEach((p) => p && p.startLive()); refreshQuoteSubs(true); window.dispatchEvent(new Event('resize')); }
  });

  // ---------- boot ----------
  // Fast start (docs/research/chart-perf/RESULT.md): the panes are built first; the watchlist, quote feeds, MTF card and the
  // symbol-universe refresh start once the first candles are on screen (ctx.onShown) or after 2.5 s, whichever comes first.
  renderRail(); renderFavBar(); renderGrid(); syncAll(); requestAnimationFrame(ovfAll); save(); syncClock();
  $('#ch-mtf-toggle').setAttribute('aria-pressed', S.mtf);
  panes.forEach((p) => p && p.drawings.setLocked(S.drawLocked));
  const loadUniv = () => DATA.loadUniverse().then(() => { renderWatchlist(); if (pendingSym && DATA.resolve(pendingSym)) setSymbol(DATA.resolve(pendingSym).id); pendingSym = null; });
  if (pendingSym) loadUniv();
  function afterFirstCandle() {
    if (!bootWl) return;
    bootWl = false; clearTimeout(bootT);
    requestAnimationFrame(() => setTimeout(() => { renderWatchlist(); refreshQuoteSubs(true); refreshMtf(); if (!pendingSym) loadUniv(); }, 0));
  }
  ctx.onShown = afterFirstCandle;
  const bootT = setTimeout(afterFirstCandle, 2500);
  // ?panel=indicators (app sidebar "Chỉ báo", owner 2026-12-03): open the indicator menu once on load, then drop the param
  if (new URLSearchParams(location.search).get('panel') === 'indicators') {
    try { const u = new URL(location.href); u.searchParams.delete('panel'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) { /* noop */ }
    setTimeout(() => { try { openIndicators(); } catch (e) { console.error('[chart] ?panel=indicators', e); } }, 60);
  }

  // public facade (tests + console): the active pane
  window.BCChart = {
    get chart() { return activePane().chart; }, get bars() { return activePane().bars; }, get series() { return activePane().series; }, get drawings() { return activePane().drawings; },
    get pane() { return activePane(); }, panes, get state() { return S; },
    get layout() { const c = activePane().cell; return { get sym() { return c.sym; }, get tf() { return c.tf; }, get type() { return c.type; }, get indicators() { return c.inds; }, get scale() { return c.s.scale; }, get tz() { return S.tz; } }; },
    load: () => activePane().load(), setSymbol, setTf, setType, setTemplate, addIndicator: (id, params) => activePane().addIndicator(id, params), pickTool,
    alerts: { list: () => ALERTS, add: addAlert, check: checkAlerts, save: saveAlerts, redraw: () => panes.forEach((p) => p && p.drawings.redraw()) }, undo: undoAny, redo: redoAny, renderGrid, openSearch, openIndicators, openSettings: () => openSettings(activePane()), openAlerts, openWlManager,
    get layers() { return activePane().layers; }, openCodeEditor: (lid) => openCodeEditor(activePane(), lid), openLayerSettings: (lid) => openLayerSettings(activePane(), lid), openPaneCtx: (info) => openPaneCtx(activePane(), info),
    applyStrategy: (code) => { const p = activePane(); if (p && p.layers && p.layers.setStrategyCode(code, QUANT_LABEL)) { toast(T.stQuantApplied); return true; } return false; },
    snapshot, shotCanvas, shareUrl: () => shareUrl(activePane()).url, copyShare: () => copyShare(activePane()), syncThemeAll: () => syncThemeAll(activePane()), get mtf() { return mtfState; }, refreshMtf, runner: LY ? LY.runner : null, codeTemplates: CODE_TEMPLATES,
  };
})();
