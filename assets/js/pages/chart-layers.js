/* BackComTrader chart — per-pane overlay layers on top of chart-pane.js:
 *  - one strategy slot (BackComTrader built-ins: MA cross, RSI reversal, breakout) + up to 8 custom-code layers,
 *    all rendered from the same response contract (declared/manual lines, fills, trades, pos, code drawings);
 *  - CVD sub-pane from real trades (Binance taker-buy split per bar + live aggTrades for the forming bar);
 *  - macro-events band (high-impact events from our economic-calendar snapshot) on the price pane;
 *  - valuation sub-panes (index P/E and CAPE, chart-valuation.js) toggled per pane via cell.ov.pe / cell.ov.cape;
 *  - on-chain series for BTC/ETH (chart-onchain.js) toggled per pane via cell.ov.oc_<id>;
 *  - divergence drawing on oscillator panes.
 * Created by chart-pane.js: window.BCLayers.create(host). Needs BCPine, BCIndicators, BCChartCore, BCChartData.
 */
(function () {
  'use strict';
  const X = window.BCPine, IND = window.BCIndicators;
  const LSK = { code: 'bc_chart_code_v1', recent: 'bc_chart_code_recent_v1', draft: 'bc_chart_codedraft_v1', quant: 'bc_chart_quant_last_v1' };
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* quota / private mode */ } },
  };
  const CODE_MAX = 8;
  const STRAT_DOT = '#a78bfa', CODE_DOT = '#22d3ee', EXIT_COLOR = '#c084fc';

  // ---------- local source store for custom code (hash → code, LRU 24) + recent list (12) + draft ----------
  const codeStore = {
    all() { const s = LS.get(LSK.code, null); if (!s || !s.src || !Array.isArray(s.order)) return { order: [], src: {} }; const src = X.codeAdopt(s.src); return { order: s.order.filter((h) => src[h]), src }; },
    get(h) { return this.all().src[h] || null; },
    put(code) { const s = this.all(); const r = X.lruPut(s.src, s.order, code, 24); LS.set(LSK.code, { order: r.order, src: s.src }); return r.hash; },
    recent() { const s = this.all(); return (LS.get(LSK.recent, []) || []).filter((h) => s.src[h]); },
    addRecent(h) { LS.set(LSK.recent, X.codeRecentAdd(LS.get(LSK.recent, []) || [], h, 12)); },
    draft() { return LS.get(LSK.draft, null); }, saveDraft(d) { LS.set(LSK.draft, d); },
    // the last strategy applied from Quant (hash of its source in this store), for "📥 Từ Quant (gần nhất)"
    lastQuant() { return LS.get(LSK.quant, null); }, setQuant(h) { LS.set(LSK.quant, h); },
  };

  // ---------- shared sandbox worker: FIFO, one job at a time, 25 s load / 8 s run limits ----------
  const runner = (() => {
    let w = null, ready = false, cur = null, loadT = 0, runT = 0, seq = 0; const q = [];
    let TXT = { load: 'engine load timeout', fail: 'engine failed to load', worker: 'worker unavailable', timeout: 'run time limit exceeded' };
    const url = (document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/chart-layers\.js.*$/, '') : '/assets/js/pages/') + 'chart-code-worker.js';
    function kill() { if (w) { try { w.terminate(); } catch (e) { /* noop */ } } w = null; ready = false; clearTimeout(loadT); }
    function failAll(msg) { const all = q.splice(0); if (cur) { all.unshift(cur); cur = null; } clearTimeout(runT); all.forEach((c) => c.reject(new Error(msg))); }
    function boot() {
      try { w = new Worker(url); } catch (e) { failAll(TXT.worker + ': ' + e.message); return; }
      ready = false;
      w.onmessage = (e) => {
        const d = e.data || {};
        if (d.ready) { ready = true; clearTimeout(loadT); next(); return; }
        if (!cur || d.id !== cur.id) return;
        clearTimeout(runT); const c = cur; cur = null;
        if (d.error) c.reject(Object.assign(new Error(d.error.message), { stack: d.error.stack }));
        else c.resolve(d.resp);
        next();
      };
      w.onerror = (e) => { if (!ready) { e.preventDefault && e.preventDefault(); failAll(TXT.fail + (e.message ? ': ' + e.message : '')); kill(); } };
      loadT = setTimeout(() => { failAll(TXT.load); kill(); }, 25000);
    }
    function next() {
      if (cur || !q.length) return;
      if (!w) { boot(); return; }
      if (!ready) return;
      cur = q.shift(); const job = cur;
      runT = setTimeout(() => { if (cur !== job) return; cur = null; kill(); job.reject(new Error(TXT.timeout)); next(); }, 8000);
      try { w.postMessage({ id: job.id, code: job.code, bars: job.bars, params: job.params, lang: job.lang }); } catch (e) { clearTimeout(runT); cur = null; job.reject(e); next(); }
    }
    return {
      setText(t) { TXT = Object.assign(TXT, t || {}); },
      run(code, bars, params, lang) { return new Promise((resolve, reject) => { q.push({ id: ++seq, code, bars: bars.map((b) => ({ time: b.time, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume || 0 })), params, lang, resolve, reject }); next(); }); },
      get busy() { return !!cur || q.length > 0; },
    };
  })();

  // ---------- economic events (our live calendar /data/econ, server/integrations/hub-econ.mjs; static copy as fallback) ----------
  let econP = null;
  function loadEcon(lang) {
    const get = (u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
    if (!econP) econP = get(`/data/econ/econcal.${lang}.json`).catch(() => get(`/${lang}/tools/economic-calendar/econcal.json`)).then((j) => X.econFromSnapshot(j)).catch(() => []);
    return econP;
  }

  function create(h) {
    const { chart, LWC, ctx, T } = h;
    const CORE = ctx.CORE, DATA = ctx.DATA;
    const layers = []; // runtime: { lid, def, isCode, resp, seq, status, err, series:Map, prim, subPrims:[], markers:[], tables:[], barc }
    let codeN = 0, destroyed = false, lastBarT = null;
    const cell = () => h.cell();
    const esc = ctx.esc, ic = ctx.ic;

    // ---- coordinate helpers ----
    const disp = () => h.disp();
    const spacingSec = () => { const d = disp(); return d.length > 1 ? Math.max(1, d[1].time - d[0].time) : h.tfSec(); };
    function logicalOf(t) {
      const d = disp(); const n = d.length; if (!n) return null;
      if (t < d[0].time) return (t - d[0].time) / Math.max(1, (d[n - 1].time - d[0].time) / Math.max(1, n - 1));
      if (t > d[n - 1].time) return n - 1 + (t - d[n - 1].time) / h.tfSec();
      let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (d[m].time < t) lo = m + 1; else hi = m; } return lo;
    }
    const xOfT = (t) => { const l = logicalOf(t); return l == null ? null : chart.timeScale().logicalToCoordinate(l); };
    const xOfX = (x) => { if (!x) return null; const n = disp().length; const l = x.f != null ? n - 1 + x.f : logicalOf(x.t); return l == null ? null : chart.timeScale().logicalToCoordinate(Math.round(l)); };
    const barPx = () => { const ts = chart.timeScale(); const a = ts.logicalToCoordinate(0), b = ts.logicalToCoordinate(1); return a == null || b == null ? 6 : Math.abs(b - a); };

    function makePrim(drawBottom, drawTop) {
      const prim = {
        _req: null, attached(p) { this._req = p.requestUpdate; }, detached() { this._req = null; }, updateAllViews() {},
        paneViews() { return views; }, update() { if (this._req) this._req(); },
      };
      const view = (z, fn) => ({ zOrder: () => z, renderer: () => ({ draw(target) { target.useMediaCoordinateSpace(({ context: c, mediaSize }) => { try { fn(c, mediaSize); } catch (e) { /* stale geometry */ } }); } }) });
      const views = [view('bottom', drawBottom), view('top', drawTop)];
      return prim;
    }

    // ================= layer model =================
    const isTimeChart = () => !h.isNonTime();
    function tfOk(def) { return CORE.tfVisible(def.tfVis, h.tf()); }
    function persist() {
      const c = cell();
      const s = layers.find((l) => l.lid === 's');
      if (s) c.strat = s.def; else delete c.strat;
      const codes = layers.filter((l) => l.isCode).map((l) => l.def);
      if (codes.length) c.codes = codes; else delete c.codes;
      ctx.save();
    }
    function load() {
      layers.length = 0; codeN = 0;
      const c = cell();
      if (c.strat && c.strat.builtin && X.BUILTIN_BY_ID[c.strat.builtin]) layers.push(rt('s', c.strat, false));
      else if (c.strat && c.strat.custom && c.strat.ch && codeStore.get(c.strat.ch)) layers.push(rt('s', c.strat, false)); // Quant strategy in the slot
      else if (c.strat && c.strat.custom) { delete c.strat; ctx.save(); } // its source is not on this device: drop, not a dead row
      for (const d of c.codes || []) { if (!d || !d.ch || !codeStore.get(d.ch)) continue; layers.push(rt('c' + (++codeN), d, true)); }
      if (c.codes && layers.filter((l) => l.isCode).length !== c.codes.length) persist();
    }
    function rt(lid, def, isCode) { return { lid, def, isCode, resp: null, seq: 0, status: 'idle', err: '', series: new Map(), prim: null, subPrims: [], markers: [], tables: [], barc: null, names: [] }; }

    // ---- run ----
    function runLayer(L) {
      if (destroyed) return;
      const my = ++L.seq;
      if (!isTimeChart() || L.def.hidden) { L.status = 'idle'; draw(L); return; }
      if (!tfOk(L.def)) { L.status = 'tf'; L.resp = null; draw(L); h.legend(); return; }
      const bars = h.bars(); if (bars.length < 3) return;
      L.status = 'loading'; h.legend();
      if (!L.isCode && !L.def.custom) {
        try { L.resp = X.builtinStrategy(L.def.builtin, bars, L.def.params || {}, IND); L.status = 'ok'; L.err = ''; } catch (e) { L.status = 'err'; L.err = e.message; }
        draw(L); h.legend(); return;
      }
      const code = codeStore.get(L.def.ch); if (!code) { L.status = 'err'; L.err = L.def.custom ? (T.stQuantMissing || T.ccMissing) : T.ccMissing; h.legend(); return; }
      runner.run(code, bars, L.def.pov || null, ctx.LANG).then((resp) => {
        if (destroyed || my !== L.seq || !layers.includes(L)) return;
        L.resp = resp; L.status = 'ok'; L.err = ''; draw(L); h.legend();
      }, (e) => {
        if (destroyed || my !== L.seq || !layers.includes(L)) return;
        L.status = 'err'; L.err = X.codeErrText(e, ctx.LANG); draw(L); h.legend();
      });
    }
    function runAll() { const b = h.bars(); lastBarT = b.length ? b[b.length - 1].time : null; layers.forEach(runLayer); cvdLoad(); if (val) val.refresh(); if (oc) oc.refresh(); }
    function onTick() {
      const b = h.bars(); if (!b.length) return;
      const t = b[b.length - 1].time;
      if (t !== lastBarT) { lastBarT = t; layers.forEach(runLayer); if (val) val.realign(); if (oc) oc.realign(); return; }
      // same bar: refresh only the open-position badge text (no re-run, no legend rebuild)
      const S0 = layers.find((l) => !l.isCode && l.resp && l.resp.pos && l.status === 'ok');
      if (S0) { const el = h.cellEl.querySelector('.ch-lyr[data-lid="s"] .ch-lyr-v'); if (el) el.textContent = valueText(S0); }
    }

    // ---- render ----
    function detachLayer(L) {
      for (const s of L.series.values()) { try { chart.removeSeries(s); } catch (e) { /* gone with its pane */ } }
      L.series.clear();
      if (L.prim) { try { h.series().detachPrimitive(L.prim); } catch (e) { /* main series rebuilt */ } }
      L.prim = null; L.subPrims = []; L.markers.forEach((m) => { try { m.detach(); } catch (e) { /* noop */ } }); L.markers = [];
      L.tables.forEach((el) => el.remove()); L.tables = [];
      if (L.barc) { try { chart.removeSeries(L.barc); } catch (e) { /* noop */ } L.barc = null; }
    }
    function view(L) {
      const resp = L.resp || {};
      if (L.isCode) return { manual: resp.manual || {}, trades: resp.trades || [] };
      return X.stratSignalView(resp, L.def);
    }
    const ovOf = (L, kind, name) => ((L.def.style || {})[kind] || {})[name] || {};
    function draw(L) {
      detachLayer(L);
      if (destroyed || !L.resp || L.status !== 'ok' || L.def.hidden || !isTimeChart() || !h.series()) { h.relayout(); return; }
      const resp = L.resp; const V = view(L); const st = L.def.style || {};
      const times = new Set(h.disp().map((b) => b.time));
      // sub-pane allocation (each distinct pane number ≥1 gets a new LWC pane, in order of appearance)
      const paneMap = new Map(); const newPane = (n) => { if (!paneMap.has(n)) paneMap.set(n, chart.panes().length + paneMap.size); return paneMap.get(n); };
      const subSeries = new Map(); // pane n -> first series
      L.names = [];
      for (const [name, d] of Object.entries(resp.declared || {})) {
        const ov = ovOf(L, 'd', name); L.names.push(['d', name, d.color]); if (ov.off) continue;
        const pts = (d.pts || []).filter((p) => times.has(p[0]) && Number.isFinite(+p[1])).map((p) => ({ time: p[0], value: +p[1] }));
        if (!pts.length) continue;
        const pi = d.pane >= 1 ? newPane(d.pane) : 0;
        const s = chart.addSeries(LWC.LineSeries, { color: ov.c || d.color || '#888', lineWidth: ov.w || d.lineWidth || 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, title: '' }, pi);
        s.setData(pts); L.series.set('d:' + name, s); if (pi && !subSeries.has(d.pane)) subSeries.set(d.pane, s);
      }
      const order = resp.order || Object.keys(resp.manual || {});
      for (const name of order) {
        const cfg = (resp.manualConfig || {})[name] || {}; L.names.push(['m', name, cfg.color]);
        if (!(cfg.pane >= 1)) continue;
        const ov = ovOf(L, 'm', name); if (ov.off) continue;
        const pi = newPane(cfg.pane);
        const data = []; for (const p of (V.manual[name] || [])) { if (p.brk || !times.has(p.time)) continue; if (p.value == null || !Number.isFinite(+p.value)) { if (data.length) data.push({ time: p.time }); continue; } data.push({ time: p.time, value: +p.value }); }
        while (data.length && data[data.length - 1].value == null) data.pop();
        if (!data.length) continue;
        const color = ov.c || cfg.color || '#2962ff';
        const prec = IND.panePrecision(data.map((p) => p.value).filter((v) => v != null));
        const s = cfg.type === 'histogram'
          ? chart.addSeries(LWC.HistogramSeries, { color, priceLineVisible: false, lastValueVisible: false, title: '', priceFormat: { type: 'price', precision: prec, minMove: 1 / 10 ** prec } }, pi)
          : chart.addSeries(LWC.LineSeries, { color, lineWidth: ov.w || cfg.lineWidth || 1, lineStyle: (ov.dash != null ? ov.dash : cfg.lineStyle === 2) ? 2 : 0, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false, title: '', priceFormat: { type: 'price', precision: prec, minMove: 1 / 10 ** prec } }, pi);
        s.setData(data); L.series.set('m:' + name, s); if (!subSeries.has(cfg.pane)) subSeries.set(cfg.pane, s);
      }
      // pane-0 geometry primitive
      const dr = resp.drawings || null;
      const bs = spacingSec();
      L.prim = makePrim((c, size) => drawBottom(L, V, c, size, 0, (p) => h.series().priceToCoordinate(p)), (c, size) => drawTop(L, V, c, size, 0, (p) => h.series().priceToCoordinate(p), bs));
      h.series().attachPrimitive(L.prim);
      if (dr && !st.drawOff) {
        for (const [n, s] of subSeries) {
          const y = (p) => s.priceToCoordinate(p);
          const pr = makePrim((c, size) => drawBg(dr, c, size, n), (c, size) => drawShapes(dr, c, size, n, y));
          s.attachPrimitive(pr); L.subPrims.push(pr);
        }
        // plotshape markers
        const tArr = h.disp().map((b) => b.time);
        const byPane = new Map(); for (const sh of dr.shapes || []) { const k = sh.pane || 0; if (!byPane.has(k)) byPane.set(k, []); byPane.get(k).push(sh); }
        for (const [n, list] of byPane) { const target = n ? subSeries.get(n) : h.series(); if (!target) continue; try { L.markers.push(LWC.createSeriesMarkers(target, X.codeMarks(list, tArr))); } catch (e) { /* noop */ } }
        // tables
        for (const t of dr.tables || []) L.tables.push(tableEl(t));
        // barcolor
        if ((dr.barc || []).length && ['candles', 'hollow', 'ha', 'bars'].includes(cell().type)) {
          const d = h.disp(); const idx = new Map(d.map((b, k) => [b.time, k])); const pts = [];
          for (const b of dr.barc) { if (!b.x || b.x.t == null || !idx.has(b.x.t)) continue; const k = d[idx.get(b.x.t)]; pts.push({ time: k.time, open: k.open, high: k.high, low: k.low, close: k.close, color: b.color, borderColor: b.color, wickColor: b.color }); }
          if (pts.length) { L.barc = chart.addSeries(cell().type === 'bars' ? LWC.BarSeries : LWC.CandlestickSeries, { priceLineVisible: false, lastValueVisible: false, title: '' }, 0); L.barc.setData(pts); }
        }
      }
      h.relayout();
    }
    function polyline(c, pts, color, w, dash) { if (pts.length < 1) return; c.strokeStyle = color; c.lineWidth = w; c.setLineDash(dash || []); c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, k) => (k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); if (pts.length === 1) c.lineTo(pts[0][0] + 1, pts[0][1]); c.stroke(); c.setLineDash([]); }
    function drawBottom(L, V, c, size, n, Y) {
      const resp = L.resp; const st = L.def.style || {}; const bs = spacingSec();
      if (!st.fillOff) for (const f of resp.fills || []) {
        const cfgA = (resp.manualConfig || {})[f.a] || {}; if (cfgA.pane >= 1) continue;
        for (const seg of X.stratFillSegs(V.manual[f.a], V.manual[f.b], bs)) {
          const top = [], bot = []; for (const p of seg) { const x = xOfT(p.time), y1 = Y(p.top), y2 = Y(p.bottom); if (x == null || y1 == null || y2 == null) continue; top.push([x, y1]); bot.push([x, y2]); }
          if (top.length < 2) continue;
          c.fillStyle = f.color || 'rgba(41,98,255,0.12)'; c.beginPath(); top.forEach((p, k) => (k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); for (let k = bot.length - 1; k >= 0; k--) c.lineTo(bot[k][0], bot[k][1]); c.closePath(); c.fill();
        }
      }
      if (resp.drawings && !st.drawOff) drawBg(resp.drawings, c, size, 0);
    }
    function drawBg(dr, c, size, pane) {
      const w = Math.max(1, barPx());
      for (const b of dr.bg || []) { if ((b.pane || 0) !== pane) continue; const x = xOfX(b.x); if (x == null) continue; c.fillStyle = b.color; c.fillRect(x - w / 2, 0, w, size.height); }
    }
    function drawTop(L, V, c, size, n, Y, bs) {
      const resp = L.resp; const st = L.def.style || {};
      for (const name of resp.order || Object.keys(V.manual || {})) {
        const cfg = (resp.manualConfig || {})[name] || {}; if (cfg.pane >= 1) continue;
        const ov = ovOf(L, 'm', name); if (ov.off) continue;
        const dash = (ov.dash != null ? ov.dash : cfg.lineStyle === 2) ? [4, 3] : [];
        for (const seg of X.stratSplitLines(V.manual[name], bs)) {
          const pts = []; for (const p of seg) { const x = xOfT(p.time), y = Y(p.value); if (x != null && y != null) pts.push([x, y]); }
          polyline(c, pts, ov.c || cfg.color || '#2962ff', ov.w || cfg.lineWidth || 1, dash);
        }
      }
      if (!st.mkOff) drawTrades(L, V, c, Y);
      if (resp.drawings && !st.drawOff) drawShapes(resp.drawings, c, size, 0, Y);
    }
    function drawTrades(L, V, c, Y) {
      const resp = L.resp; const TH = h.theme();
      const tri = (x, y, dir, color) => { c.fillStyle = color; c.beginPath(); if (dir > 0) { c.moveTo(x, y); c.lineTo(x - 10, y - 5); c.lineTo(x - 10, y + 5); } else { c.moveTo(x, y); c.lineTo(x + 10, y - 5); c.lineTo(x + 10, y + 5); } c.closePath(); c.fill(); };
      c.textBaseline = 'middle';
      for (const t of V.trades) { if (t.closeTime == null || t.exit == null) continue; const x = xOfT(t.closeTime), y = Y(t.exit); if (x == null || y == null) continue; tri(x, y, -1, EXIT_COLOR); c.font = `10px ${TH.font}`; c.textAlign = 'left'; c.fillStyle = EXIT_COLOR; c.fillText(X.stratExitLabel(t), x + 13, y); }
      const entries = V.trades.filter((t) => !t.partial).map((t) => ({ t: t.openTime, p: t.entry, side: t.side }));
      const pos = resp.pos; if (pos && !entries.some((e) => e.t === pos.openTime && e.side === pos.side && e.p === pos.entry)) entries.push({ t: pos.openTime != null ? pos.openTime : h.disp()[h.disp().length - 1].time, p: pos.entry, side: pos.side });
      for (const e of entries) { const x = xOfT(e.t), y = Y(e.p); if (x == null || y == null) continue; const col = e.side > 0 ? '#26a69a' : '#ef4444'; tri(x, y, 1, col); c.font = `11px ${TH.font}`; c.textAlign = 'right'; c.fillStyle = col; c.fillText(e.side > 0 ? 'BUY' : 'SELL', x - 13, y); }
      c.textAlign = 'left';
    }
    function drawShapes(dr, c, size, pane, Y) {
      const TH = h.theme(); const W = size.width;
      for (const b of dr.boxes || []) {
        if ((b.pane || 0) !== pane) continue; let x1 = xOfX(b.a), x2 = xOfX(b.b); const y1 = Y(b.top), y2 = Y(b.bottom); if (x1 == null || x2 == null || y1 == null || y2 == null) continue;
        if (b.extend === 'right' || b.extend === 'both') x2 = W; if (b.extend === 'left' || b.extend === 'both') x1 = 0;
        const L0 = Math.min(x1, x2), T0 = Math.min(y1, y2), w = Math.abs(x2 - x1), hh = Math.abs(y2 - y1);
        c.fillStyle = b.bgcolor; c.fillRect(L0, T0, w, hh);
        if (b.border_width > 0) { c.strokeStyle = b.border_color; c.lineWidth = b.border_width; c.setLineDash(X.codeDash(b.border_style, b.border_width)); c.strokeRect(L0, T0, w, hh); c.setLineDash([]); }
        if (b.text) { c.font = `11px ${TH.font}`; c.fillStyle = b.text_color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(b.text, L0 + w / 2, T0 + hh / 2); c.textAlign = 'left'; }
      }
      const lineXY = (l) => { const x1 = xOfX(l.a), x2 = xOfX(l.b), y1 = Y(l.y1), y2 = Y(l.y2); if (x1 == null || x2 == null || y1 == null || y2 == null) return null; return X.codeLineExt({ x1, y1, x2, y2, extend: l.extend }, W); };
      for (const f of dr.fills || []) { if ((f.l1.pane || 0) !== pane) continue; const a = lineXY(f.l1), b = lineXY(f.l2); if (!a || !b) continue; c.fillStyle = f.color; c.beginPath(); c.moveTo(a.x1, a.y1); c.lineTo(a.x2, a.y2); c.lineTo(b.x2, b.y2); c.lineTo(b.x1, b.y1); c.closePath(); c.fill(); }
      for (const l of dr.lines || []) { if ((l.pane || 0) !== pane) continue; const g = lineXY(l); if (!g) continue; c.strokeStyle = l.color; c.lineWidth = l.width || 1; c.setLineDash(X.codeDash(l.style, l.width || 1)); c.beginPath(); c.moveTo(g.x1, g.y1); c.lineTo(g.x2, g.y2); c.stroke(); c.setLineDash([]); }
      for (const lb of dr.labels || []) {
        if ((lb.pane || 0) !== pane) continue; const x = xOfX(lb.x), y = Y(lb.y); if (x == null || y == null) continue;
        const fs = X.CODE_FS[lb.size] || 11; c.font = `600 ${fs}px ${TH.font}`; const lines = String(lb.text).split('\n'); const tw = Math.max(...lines.map((s) => c.measureText(s).width)); const bw = tw + 8, bh = lines.length * (fs + 2) + 6;
        let bx = x - bw / 2, by = y - bh / 2; const st = lb.style;
        if (st === 'down') by = y - bh - 5; else if (st === 'up') by = y + 5; else if (st === 'left') { bx = x + 5; } else if (st === 'right') { bx = x - bw - 5; }
        c.fillStyle = lb.color; c.beginPath(); if (c.roundRect) c.roundRect(bx, by, bw, bh, 3); else c.rect(bx, by, bw, bh); c.fill();
        if (st === 'down' || st === 'up' || st === 'left' || st === 'right') { c.beginPath(); if (st === 'down') { c.moveTo(x - 5, by + bh); c.lineTo(x + 5, by + bh); c.lineTo(x, y); } else if (st === 'up') { c.moveTo(x - 5, by); c.lineTo(x + 5, by); c.lineTo(x, y); } else if (st === 'left') { c.moveTo(bx, y - 5); c.lineTo(bx, y + 5); c.lineTo(x, y); } else { c.moveTo(bx + bw, y - 5); c.lineTo(bx + bw, y + 5); c.lineTo(x, y); } c.fill(); }
        c.fillStyle = lb.textcolor; c.textAlign = 'center'; c.textBaseline = 'top'; lines.forEach((s, k) => c.fillText(s, bx + bw / 2, by + 3 + k * (fs + 2))); c.textAlign = 'left';
      }
    }
    function tableEl(t) {
      const el = document.createElement('table'); el.className = 'ch-cc-table';
      const pos = String(t.position || 'top_right'); const [v, hz] = pos.split('_');
      const fs = X.CODE_FS[t.text_size] || 11;
      const axisW = (() => { try { return chart.priceScale('right').width(); } catch (e) { return 60; } })();
      const tsH = (() => { try { return chart.timeScale().height(); } catch (e) { return 26; } })();
      Object.assign(el.style, { fontSize: fs + 'px' });
      if (hz === 'left') el.style.left = '6px'; else if (hz === 'center') { el.style.left = '50%'; el.style.transform = 'translateX(-50%)'; } else el.style.right = (6 + axisW) + 'px';
      if (v === 'top') el.style.top = '6px'; else if (v === 'middle') { el.style.top = '50%'; el.style.transform = (el.style.transform || '') + ' translateY(-50%)'; } else el.style.bottom = (6 + tsH) + 'px';
      if (t.bgcolor) el.style.background = t.bgcolor; if (t.border_color) el.style.borderColor = t.border_color;
      el.innerHTML = t.cells.map((r) => `<tr>${r.map((cl) => `<td style="${cl.bg ? `background:${esc(cl.bg)};` : ''}${cl.color ? `color:${esc(cl.color)}` : ''}">${esc(cl.text)}</td>`).join('')}</tr>`).join('');
      h.chartEl.appendChild(el); return el;
    }

    // ---- legend ----
    function valueText(L) {
      if (L.def.hidden) return '';
      if (!isTimeChart()) return '—';
      if (L.status === 'loading') return T.lyLoading;
      if (L.status === 'tf') return T.lyHiddenTf;
      if (L.status === 'err') return (T.lyErr || 'error: ') + L.err;
      if (!L.resp) return '';
      if (!L.isCode && !(L.def.custom && !L.resp.pos && !(L.resp.trades || []).length)) { const b = h.bars(); return X.stratText(L.resp.pos, b.length ? b[b.length - 1].close : 0); }
      return X.codeLegendValue(X.codeRunSummary(L.resp), false);
    }
    function labelOf(L) { return (L.def.label || (L.isCode ? T.ccDefaultName : T['st_' + L.def.builtin])) + ((L.isCode || L.def.custom ? L.def.pov && Object.keys(L.def.pov).length : L.def.params && Object.keys(L.def.params).length) ? ' ✎' : ''); }
    function dotOf(L) { if (!L.isCode) return STRAT_DOT; const r = L.resp; const first = r && (r.order || [])[0]; return (first && r.manualConfig[first] && r.manualConfig[first].color) || CODE_DOT; }
    function legendHtml() {
      if (cell().s.legend === false) return '';
      const rows = layers.map((L) => `<div class="ch-lrow ch-lyr${L.def.hidden || L.status === 'tf' ? ' is-off' : ''}${L.status === 'err' ? ' is-err' : ''}" data-lid="${L.lid}"><span class="ch-lyr-dot" style="background:${esc(dotOf(L))}"></span><span class="ch-lname">${esc(labelOf(L))}</span>${L.isCode || L.def.custom ? '' : `<span class="ch-lyr-own">${esc(T.stOurs)}</span>`}<span class="ch-lyr-v">${esc(valueText(L))}</span>
        <span class="ch-lact">${L.isCode ? `<button type="button" data-ly="edit" title="${esc(T.ccEdit)}">${ic('pen')}</button>` : ''}<button type="button" data-ly="eye" title="${esc(L.def.hidden ? T.show : T.hide)}">${ic('eye')}</button><button type="button" data-ly="set" title="${esc(T.settings)}">${ic('gear')}</button><button type="button" data-ly="rm" title="${esc(T.remove)}">${ic('x')}</button></span></div>`).join('');
      return rows + (val ? val.legendHtml() : '') + (oc ? oc.legendHtml() : '');
    }
    function paneLegendHtml() {
      const vh = (val ? val.paneLegendHtml() : '') + (oc ? oc.paneLegendHtml() : '');
      if (!cvd.series || cell().s.legend === false) return vh;
      const idx = chart.panes().findIndex((p) => p.getSeries && p.getSeries().includes(cvd.series));
      if (idx < 1) return vh;
      const last = cvd.candles.length ? cvd.candles[cvd.candles.length - 1].close : null;
      return `<div class="ch-plg" data-pane="${idx}"><div class="ch-lrow" data-ov="cvd"><span class="ch-lname">CVD</span><span class="ch-lv">${last == null ? '—' : (last >= 0 ? '+' : '') + last.toFixed(2) + ' $M'}</span><small class="ch-lyr-own">${esc(T.cvdSrc)}</small><span class="ch-lact"><button type="button" data-ov-rm="cvd" title="${esc(T.remove)}">${ic('x')}</button></span></div></div>` + vh;
    }

    // ---- public layer ops ----
    function setStrategy(id, label) {
      if (!isTimeChart()) { ctx.toast(T.stNonTime); return false; }
      clearStrategy(true);
      const prev = cell().strat;
      const def = { builtin: id, label: label || '', hidden: false, style: null, tfVis: null, signalMode: 'last', signalLimit: 5, params: prev && prev.builtin === id ? prev.params || null : null };
      const L = rt('s', def, false); layers.unshift(L); persist(); runLayer(L); h.legend(); return true;
    }
    // a Quant (or any code) strategy in the slot: {custom:true, ch, label, pov, signalMode:'last', signalLimit:5}
    function setStrategyCode(code, label) {
      if (!isTimeChart()) { ctx.toast(T.stNonTime); return false; }
      clearStrategy(true);
      const ch = codeStore.put(code); codeStore.setQuant(ch);
      const def = { custom: true, ch, label: String(label || 'STRATEGY (Quant)').slice(0, 40), pov: null, hidden: false, style: null, tfVis: null, signalMode: 'last', signalLimit: 5 };
      const L = rt('s', def, false); layers.unshift(L); persist(); runLayer(L); h.legend(); return true;
    }
    function clearStrategy(quiet) { const L = layers.find((x) => x.lid === 's'); if (!L) return; detachLayer(L); layers.splice(layers.indexOf(L), 1); if (!quiet) { persist(); h.legend(); h.relayout(); } }
    function addCode(code, label) {
      if (!isTimeChart()) { ctx.toast(T.ccNonTime); return null; }
      if (layers.filter((l) => l.isCode).length >= CODE_MAX) { ctx.toast(T.ccMax); return null; }
      const ch = codeStore.put(code); codeStore.addRecent(ch);
      const L = rt('c' + (++codeN), { ch, label: String(label || '').slice(0, 40) || T.ccDefaultName, hidden: false, pov: null, style: null, tfVis: null }, true);
      layers.push(L); persist(); runLayer(L); h.legend(); return L;
    }
    function updateCode(lid, code, label) {
      const L = layers.find((x) => x.lid === lid); if (!L) return null;
      const ch = codeStore.put(code); codeStore.addRecent(ch);
      if (ch !== L.def.ch) { const keep = X.stratParseParams(code).map((p) => p.name); if (L.def.pov) { for (const k of Object.keys(L.def.pov)) if (!keep.includes(k)) delete L.def.pov[k]; if (!Object.keys(L.def.pov).length) L.def.pov = null; } }
      L.def.ch = ch; if (label != null) L.def.label = String(label).slice(0, 40) || T.ccDefaultName;
      persist(); runLayer(L); h.legend(); return L;
    }
    function removeLayer(lid) { const L = layers.find((x) => x.lid === lid); if (!L) return; detachLayer(L); layers.splice(layers.indexOf(L), 1); persist(); h.legend(); h.relayout(); }
    function toggleLayer(lid) { const L = layers.find((x) => x.lid === lid); if (!L) return; L.def.hidden = !L.def.hidden; persist(); if (L.def.hidden) draw(L); else runLayer(L); h.legend(); }
    function applySettings(lid, patch, how) {
      const L = layers.find((x) => x.lid === lid); if (!L) return;
      Object.assign(L.def, patch); persist();
      if (how === 'run') runLayer(L); else draw(L);
      h.legend();
    }
    function clearAll() { layers.slice().forEach((L) => detachLayer(L)); layers.length = 0; persist(); setOv('cvd', false); if (val) { setOv('pe', false); setOv('cape', false); } if (oc) { oc.clearAll(); ctx.save(); oc.refresh(); } h.legend(); h.relayout(); }

    // ================= CVD from real trades =================
    const cvd = { series: null, candles: [], key: '', un: null, seq: 0, lastTradeId: 0, ref: null };
    function cvdAvail() { const s = h.sym(); return !!(DATA.flowRef && DATA.flowRef(s)) && !!DATA.TF_BY_ID[h.tf()] && isTimeChart(); }
    // opts.defer: only persist the flag (the caller reloads the pane, e.g. P/E forcing D1)
    function setOv(k, on, opts) { const c = cell(); c.ov = Object.assign({}, c.ov || {}); if (on) c.ov[k] = true; else delete c.ov[k]; if (!Object.keys(c.ov).length) delete c.ov; ctx.save(); if (opts && opts.defer) return; if (k === 'cvd') { if (on) cvdLoad(); else cvdDetach(true); } else if (val && (k === 'pe' || k === 'cape')) val.refresh(); else if (oc && oc.owns(k)) oc.refresh(); h.legend(); }
    function cvdDetach(full) {
      if (cvd.series) { try { chart.removeSeries(cvd.series); } catch (e) { /* noop */ } cvd.series = null; }
      if (full) { if (cvd.un) { cvd.un(); cvd.un = null; } cvd.candles = []; cvd.key = ''; cvd.seq++; }
      h.relayout();
    }
    function cvdAttach() {
      if (cvd.series || !cvd.candles.length || !(cell().ov && cell().ov.cvd) || !isTimeChart()) return;
      const TH = h.theme();
      const s = chart.addSeries(LWC.CandlestickSeries, { upColor: TH.up, downColor: TH.down, wickUpColor: TH.up, wickDownColor: TH.down, borderVisible: false, priceLineVisible: false, lastValueVisible: true, title: '', priceFormat: { type: 'price', precision: 2, minMove: 0.01 } }, chart.panes().length);
      s.priceScale().applyOptions({ scaleMargins: { top: 0.15, bottom: 0.15 } });
      const times = new Set(h.disp().map((b) => b.time));
      s.setData(cvd.candles.filter((c) => times.has(c.time)).map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
      cvd.series = s;
    }
    async function cvdLoad() {
      if (!(cell().ov && cell().ov.cvd)) { cvdDetach(true); return; }
      if (!cvdAvail()) { cvdDetach(true); return; }
      const s = h.sym(); const tf = h.tf(); const ref = DATA.flowRef(s); const bars = h.bars(); if (!bars.length) return;
      const key = ref + '|' + tf + '|' + bars[0].time;
      if (cvd.key === key && cvd.candles.length) { h.rebuild(); return; }
      cvdDetach(true); const my = cvd.seq; cvd.key = key; cvd.ref = ref;
      try {
        const rows = await DATA.takerBars(ref, tf, { limit: Math.min(5000, bars.length + 2) });
        if (my !== cvd.seq || destroyed) return;
        const times = new Set(bars.map((b) => b.time));
        const aligned = rows.filter((r) => times.has(r.time));
        cvd.candles = X.cvdFromTaker(aligned);
        // forming bar: exact intrabar path from individual trades when the bar's trades fit in a few pages
        const last = cvd.candles[cvd.candles.length - 1];
        if (last) {
          try {
            const trades = await DATA.aggTrades(ref, last.time * 1000, { pages: 3 });
            if (my !== cvd.seq) return;
            if (trades.length && trades.length < 3000) { const p = X.tradePath(trades); last.close = last.open + p.delta; last.high = last.open + p.hi; last.low = last.open + p.lo; last.high = Math.max(last.high, last.open, last.close); last.low = Math.min(last.low, last.open, last.close); cvd.lastTradeId = trades[trades.length - 1].a; }
            else cvd.lastTradeId = trades.length ? trades[trades.length - 1].a : 0;
          } catch (e) { cvd.lastTradeId = 0; }
        }
        cvd.un = DATA.streamAggTrades(ref, onTrade);
        h.rebuild();
      } catch (e) { cvd.key = ''; }
    }
    function onTrade(t) {
      if (destroyed || !cvd.candles.length || (cvd.lastTradeId && t.a <= cvd.lastTradeId)) return;
      cvd.lastTradeId = t.a;
      const bt = CORE.bucketStart(Math.floor(t.T / 1000), h.tf());
      let last = cvd.candles[cvd.candles.length - 1];
      if (bt > last.time) { last = { time: bt, open: last.close, high: last.close, low: last.close, close: last.close }; cvd.candles.push(last); }
      else if (bt < last.time) return;
      last.close += (t.m ? -1 : 1) * t.p * t.q / 1e6; last.high = Math.max(last.high, last.close); last.low = Math.min(last.low, last.close);
      if (cvd.series && !cvd.raf) cvd.raf = requestAnimationFrame(() => { cvd.raf = 0; if (!cvd.series) return; const c = cvd.candles[cvd.candles.length - 1]; const times = h.disp(); if (!times.length || c.time > times[times.length - 1].time) return; try { cvd.series.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }); } catch (e) { /* out of order */ } });
    }

    // ================= valuation sub-panes (index P/E, CAPE) =================
    const val = window.BCValuation ? window.BCValuation.create(h) : null;
    // ================= on-chain series (BTC/ETH, daily) =================
    const oc = window.BCOnchain ? window.BCOnchain.create(h) : null;

    // ================= macro-events band =================
    const macro = { events: null, prim: null, groupsKey: '', groups: [], tip: null };
    function macroOn() { return !!cell().s.macro && isTimeChart(); }
    function macroGroups() {
      const d = h.disp(); if (!macro.events || !d.length) return [];
      const key = d.length + ':' + d[d.length - 1].time + ':' + h.tf() + ':' + h.sym().id;
      if (key !== macro.groupsKey) { macro.groupsKey = key; macro.groups = X.econGroups(macro.events, d.map((b) => b.time), h.tfSec(), h.sym().id); }
      return macro.groups;
    }
    function macroAttach() {
      if (!macroOn() || !h.series()) return;
      if (!macro.events) { loadEcon(ctx.LANG).then((ev) => { macro.events = ev; macro.groupsKey = ''; if (macro.prim) macro.prim.update(); }); }
      const TH = h.theme();
      macro.prim = makePrim((c, size) => {
        const w = Math.max(2, Math.min(14, barPx())); c.fillStyle = ctx.rgba(TH.down || '#ef4444', 0.09);
        for (const g of macroGroups()) { const x = chart.timeScale().logicalToCoordinate(g.l); if (x == null || x < -w || x > size.width + w) continue; c.fillRect(x - w / 2, 0, w, size.height); }
      }, (c, size) => {
        const col = TH.down || '#ef4444'; let lastX = -1e9; const H0 = (chart.panes()[0] && chart.panes()[0].getHeight()) || size.height;
        c.font = `700 9px ${TH.font}`; c.textBaseline = 'middle'; c.textAlign = 'center';
        for (const g of macroGroups()) {
          const x = chart.timeScale().logicalToCoordinate(g.l); if (x == null || x < 0 || x > size.width) continue; if (x - lastX < 26) continue; lastX = x;
          const txt = g.titles.length > 1 ? `${g.ccy}·${g.titles.length}` : g.ccy; const tw = c.measureText(txt).width + 8; const y = H0 - 10;
          c.fillStyle = ctx.rgba(col, 0.18); c.strokeStyle = ctx.rgba(col, 0.85); c.lineWidth = 1; c.beginPath(); if (c.roundRect) c.roundRect(x - tw / 2, y - 7, tw, 14, 7); else c.rect(x - tw / 2, y - 7, tw, 14); c.fill(); c.stroke();
          c.fillStyle = col; c.fillText(txt, x, y + 0.5);
        }
        c.textAlign = 'left';
      });
      h.series().attachPrimitive(macro.prim);
    }
    function macroDetach() { if (macro.prim) { try { h.series().detachPrimitive(macro.prim); } catch (e) { /* noop */ } macro.prim = null; } macroTip(null); }
    function macroTip(param) {
      if (!macro.tip) { macro.tip = document.createElement('div'); macro.tip.className = 'ch-macro-tip'; macro.tip.hidden = true; h.cellEl.appendChild(macro.tip); }
      const tip = macro.tip;
      if (!param || !param.point || !macroOn() || !macro.events) { tip.hidden = true; return; }
      const H0 = (chart.panes()[0] && chart.panes()[0].getHeight()) || 0; if (param.point.y < H0 - 30 || param.point.y > H0) { tip.hidden = true; return; }
      const l = chart.timeScale().coordinateToLogical(param.point.x); if (l == null) { tip.hidden = true; return; }
      const near = macroGroups().filter((g) => Math.abs(g.l - l) <= Math.max(0.6, 8 / Math.max(1, barPx()))); if (!near.length) { tip.hidden = true; return; }
      const evs = near.flatMap((g) => g.events);
      const d0 = new Date(evs[0].ts * 1000);
      const head = d0.toLocaleDateString(ctx.LANG === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
      tip.innerHTML = `<b>${esc(head)}</b>` + evs.slice(0, 5).map((e) => `<div><span>${esc(ctx.fmtTime(e.ts, 'time'))} · ${esc(e.ccy)} ${esc(e.title)}</span><small>${esc(T.mActual)} ${esc(e.actual || '—')} · ${esc(T.mForecast)} ${esc(e.forecast || '—')} · ${esc(T.mPrev)} ${esc(e.previous || '—')}</small></div>`).join('') + (evs.length > 5 ? `<em>+${evs.length - 5} ${esc(T.mMore)}</em>` : '');
      tip.hidden = false;
      const w = tip.offsetWidth; tip.style.left = Math.max(4, Math.min(h.cellEl.clientWidth - w - 4, param.point.x - w / 2)) + 'px'; tip.style.top = Math.max(4, H0 - 34 - tip.offsetHeight) + 'px';
    }

    // ================= divergence on oscillator panes =================
    function divAttach(series, div, calcB) {
      if (!series || !div) return null;
      const tOf = (i) => (calcB[i] ? calcB[i].time : null);
      const prim = makePrim(() => {}, (c) => {
        for (const ln of div.lines) {
          const pts = ln.pts.map((p) => { const t = tOf(p.idx); const x = t == null ? null : chart.timeScale().logicalToCoordinate(logicalOf(t)); const y = series.priceToCoordinate(p.val); return x == null || y == null ? null : [x, y]; });
          if (pts.some((p) => !p)) continue; polyline(c, pts, ln.color, ln.lineWidth, ln.dash);
        }
      });
      series.attachPrimitive(prim);
      let mk = null; try { mk = LWC.createSeriesMarkers(series, div.marks.filter((m) => tOf(m.idx) != null).map((m) => ({ time: tOf(m.idx), position: m.position, shape: 'circle', color: m.color, text: m.text, size: 1 }))); } catch (e) { /* noop */ }
      return { detach() { try { series.detachPrimitive(prim); } catch (e) { /* noop */ } if (mk) { try { mk.detach(); } catch (e) { /* noop */ } } } };
    }

    // ================= lifecycle hooks used by chart-pane =================
    function detach() { layers.forEach(detachLayer); cvdDetach(false); macroDetach(); if (val) val.detach(); if (oc) oc.detach(); }
    function attach() { layers.forEach((L) => { if (L.resp) draw(L); }); cvdAttach(); if (val) val.attach(); if (oc) oc.attach(); macroAttach(); }

    return {
      get list() { return layers; }, get cvd() { return cvd; }, get macro() { return macro; }, get val() { return val; }, get oc() { return oc; },
      load, runAll, onTick, detach, attach, legendHtml, paneLegendHtml, setStrategy, setStrategyCode, clearStrategy, addCode, updateCode, removeLayer, toggleLayer, applySettings, clearAll,
      setOv, cvdAvail, macroTip, divAttach, count: () => layers.length + (cell().ov && cell().ov.cvd ? 1 : 0) + (val ? val.count() : 0) + (oc ? oc.count() : 0),
      onHistory: () => { if (val) val.realign(); if (oc) oc.realign(); }, paneSF: (pane, base0) => (val && val.paneSF(pane, base0)) || (oc && oc.paneSF(pane, base0)) || null, onPaneResize: () => { if (val) val.onPaneResize(); if (oc) oc.onPaneResize(); }, codeCount: () => layers.filter((l) => l.isCode).length,
      layer: (lid) => layers.find((l) => l.lid === lid), labelOf, valueText,
      destroy() { destroyed = true; detach(); if (cvd.un) cvd.un(); if (macro.tip) macro.tip.remove(); if (val) val.destroy(); if (oc) oc.destroy(); },
    };
  }

  window.BCLayers = { create, runner, codeStore, CODE_MAX, loadEcon };
})();
