/* BackComTrader chart — fast start: early bar prefetch + last-bars cache (docs/research/chart-perf/RESULT.md).
 * Loaded right after chart-core.js + chart-data.js and BEFORE lightweight-charts and the rest of the app, so:
 *  1. prefetch: the bars of the panes that will be on screen (URL ?sym=&tf= or the saved layout in bc_chart_v1) are
 *     requested now through BCChartData.getBars — the same in-memory cache key chart-pane.js asks for later, so the pane
 *     gets the in-flight / finished request instead of starting one after every other script has run;
 *  2. cache: the last bars of each symbol + timeframe are kept in IndexedDB ("bc-chart-bars", newest 60 entries).
 *     chart-pane.js draws them at once while the network request runs, then swaps in the fresh bars.
 * window.BCChartBoot = { FIRST, cached(symId, tf) -> Promise<bar[]|null>, store(symId, tf, bars), storeSoon(...) }.
 * Never throws: storage blocked / private mode simply means no cache.
 */
(function () {
  'use strict';
  const DATA = window.BCChartData, CORE = window.BCChartCore;
  const FIRST = 1000;          // bars in the first page (one request for every provider); older pages load on scroll
  const KEEP = 60, MAX_BARS = 1000;
  const DB = 'bc-chart-bars', STORE = 'b';
  const keyOf = (sym, tf) => sym + '|' + tf;

  // ---------- IndexedDB ----------
  let dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise((res) => {
      try {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => { const s = r.result.createObjectStore(STORE, { keyPath: 'k' }); s.createIndex('at', 'at'); };
        r.onsuccess = () => res(r.result);
        r.onerror = r.onblocked = () => res(null);
      } catch (e) { res(null); }
    });
    return dbP;
  }
  // max age of cached bars we still draw first (the fresh ones replace them a moment later anyway)
  const maxAge = (tf) => (CORE && CORE.tfSecs(tf) >= 86400 ? 45 : 4) * 86400000;
  const memo = new Map(); // key -> Promise<bar[]|null> (read once per page per key, then kept in step with store())
  function cached(sym, tf) {
    const k = keyOf(sym, tf);
    if (memo.has(k)) return memo.get(k);
    const p = db().then((d) => (!d ? null : new Promise((res) => {
      try {
        const q = d.transaction(STORE, 'readonly').objectStore(STORE).get(k);
        q.onsuccess = () => {
          const v = q.result;
          if (!v || !v.b || Date.now() - v.at > maxAge(tf)) return res(null);
          const b = v.b, out = new Array(b.length / 6);
          for (let i = 0, j = 0; i < b.length; i += 6, j++) out[j] = { time: b[i], open: b[i + 1], high: b[i + 2], low: b[i + 3], close: b[i + 4], volume: b[i + 5] };
          res(out.length ? out : null);
        };
        q.onerror = () => res(null);
      } catch (e) { res(null); }
    }))).catch(() => null);
    memo.set(k, p);
    return p;
  }
  function store(sym, tf, bars) {
    if (!sym || !tf || !bars || !bars.length) return;
    const src = bars.length > MAX_BARS ? bars.slice(-MAX_BARS) : bars;
    const flat = new Array(src.length * 6);
    for (let i = 0, j = 0; i < src.length; i++, j += 6) { const x = src[i]; flat[j] = x.time; flat[j + 1] = x.open; flat[j + 2] = x.high; flat[j + 3] = x.low; flat[j + 4] = x.close; flat[j + 5] = x.volume || 0; }
    const k = keyOf(sym, tf);
    memo.set(k, Promise.resolve(src.slice()));
    db().then((d) => {
      if (!d) return;
      try {
        const tx = d.transaction(STORE, 'readwrite'); const st = tx.objectStore(STORE);
        st.put({ k, at: Date.now(), b: flat });
        const c = st.count();
        c.onsuccess = () => {
          let extra = c.result - KEEP; if (extra <= 0) return;
          st.index('at').openCursor().onsuccess = (e) => { const cur = e.target.result; if (cur && extra-- > 0) { cur.delete(); cur.continue(); } };
        };
      } catch (e) { /* quota / closed */ }
    });
  }
  // write off the hot path (after the frame that shows the bars)
  const idle = window.requestIdleCallback ? (f) => window.requestIdleCallback(f, { timeout: 2000 }) : (f) => setTimeout(f, 300);
  function storeSoon(sym, tf, bars) { idle(() => store(sym, tf, bars)); }

  // ---------- prefetch for the panes on screen ----------
  function guess() {
    const out = [];
    let S = null;
    try { S = JSON.parse(localStorage.getItem('bc_chart_v1') || 'null'); } catch (e) { /* blocked */ }
    const cells = S && Array.isArray(S.cells) ? S.cells : [];
    const n = S && CORE ? CORE.tplCount(S.tpl) : 1;
    const phone = window.matchMedia ? window.matchMedia('(max-width: 820px), (max-height: 520px) and (pointer: coarse)').matches : false;
    const active = Math.max(0, Math.min(n - 1, (S && S.active) | 0));
    let idx;
    if (phone) { const m = Math.max(1, Math.min(n, (S && S.mobileN) || 1)); idx = m === 1 ? [active] : Array.from({ length: m }, (_, k) => k); } else if (S && S.maxed >= 0 && S.maxed < n) idx = [S.maxed];
    else idx = Array.from({ length: Math.min(n, 4) }, (_, k) => k); // at most 4 up front; the rest follow from chart.js
    for (const k of idx) {
      const c = cells[k] || {};
      out.push({ k, sym: c.sym || (k ? null : 'XAUUSD'), tf: c.wantTf || c.tf || (k ? '1h' : '1m') });
    }
    // one-shot deep link (?sym=&tf=) goes to the active pane (chart.js applies the same rule)
    try {
      const qs = new URLSearchParams(location.search); const tab = qs.get('tab');
      // ?tab=<hub tab>&sym= belongs to that hub module (chart-hub.js stashes it), not to the chart
      const dl = tab && tab !== 'chart' ? {} : CORE.parseDeepLink(location.search);
      const a = out.find((x) => x.k === active) || out[0];
      if (a && dl.sym) a.sym = dl.sym;
      if (a && dl.tf) { const t = CORE.normTf(dl.tf) || dl.tf; if (CORE.isTf(t)) a.tf = t; }
      if (qs.get('chart2')) return []; // a whole shared layout: nothing to guess
    } catch (e) { /* noop */ }
    return out;
  }
  function effectiveTf(s, want) {
    const ok = (t) => DATA.supports(s, t) && (!CORE.tfAllowed || CORE.tfAllowed(t, s.kind));
    return ok(want) ? want : ok('1h') ? '1h' : '1d';
  }
  try {
    if (DATA && CORE && /\/tools\/chart/.test(location.pathname)) {
      for (const g of guess()) {
        const s = g.sym && DATA.resolve(g.sym); if (!s) continue;
        const tf = effectiveTf(s, g.tf);
        cached(s.id, tf); // warm the IndexedDB read too
        DATA.getBars(s.id, tf, { limit: FIRST }).catch(() => {});
      }
    }
  } catch (e) { /* the pane loads normally */ }

  window.BCChartBoot = { FIRST, cached, store, storeSoon };
})();
