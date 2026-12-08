/* BackComTrader chart — one chart pane (a cell of the multi-chart layout).
 * Owns a lightweight-charts instance, the main series (10 chart types incl. Renko / P&F / Kagi / Line Break),
 * indicators (series + one overlay primitive for fills, zones, regime shading, volume profile and P&F glyphs),
 * the drawing layer, legend/HUD, bar-close countdown, lazy history and live updates.
 * Created by chart.js: window.BCChartPane.create(ctx, index). ctx is the app context (state, theme, dialogs, sync hooks).
 */
(function () {
  'use strict';
  const NON_TIME = { renko: 1, pnf: 1, kagi: 1, linebreak: 1 };
  // Main-thread pressure (Chromium long-task API): while tasks run long (thousands of visible bars, many indicators, a
  // trade-by-trade feed) live ticks are applied at most every busyGap ms (5 × the longest recent task, 100 ms…1 s: at most ~20 % of the main thread) instead
  // of every frame, so streaming never piles up long tasks and pan / zoom stay smooth; at rest every tick is drawn in the
  // next frame. Browsers without the API keep the fast path.
  let busyUntil = 0, busyGap = 0;
  try {
    new PerformanceObserver((l) => {
      const now = performance.now();
      for (const e of l.getEntries()) if (e.duration > 50) { busyGap = Math.min(1000, Math.max(100, now < busyUntil ? Math.max(busyGap, 5 * e.duration) : 5 * e.duration)); busyUntil = now + 3000; }
    }).observe({ type: 'longtask' });
  } catch (e) { /* no long-task API */ }

  function create(ctx, i) {
    const { LWC, DATA, IND, CORE, T, LANG } = ctx;
    const cell = () => ctx.S.cells[i];
    const esc = ctx.esc, ic = ctx.ic;
    const el = document.createElement('div');
    el.className = 'ch-cell'; el.dataset.i = i;
    el.innerHTML = `<div class="ch-chart"${i === 0 ? ' id="ch-chart"' : ''}></div><div class="ch-legend"></div><div class="ch-pane-legends"></div>
      <div class="ch-countdown" hidden></div><div class="ch-state"${i === 0 ? ' id="ch-state"' : ''} hidden></div>
      <button type="button" class="ch-golive" hidden title="${esc(T.realtime)} (Home)">${ic('chev')}</button>`;
    const chartEl = el.querySelector('.ch-chart'), legendEl = el.querySelector('.ch-legend'), paneLegEl = el.querySelector('.ch-pane-legends');
    const cdEl = el.querySelector('.ch-countdown'), stateEl = el.querySelector('.ch-state'), goEl = el.querySelector('.ch-golive');

    let TH = ctx.theme(cell().s);
    let SYM = DATA.resolve(cell().sym) || DATA.resolve('XAUUSD'), DP = 2;
    let shownId = '';
    const BOOT = window.BCChartBoot || null;
    let bars = [], disp = [], calcB = [], mainSeries = null, markersApi = null, wm = null, hasMore = true, loadingMore = false, token = 0, unLive = null, lastShown = null, daily = null, crossY = null;
    let tvBox = null; // TradingView widget overlay (toggleTv)
    let mainKind = '', lastIndAt = 0, indTimer = 0, destroyed = false, viewReady = false, viewT = 0, loadedId = '';
    const ind = new Map();
    const fmt = (p) => (p == null || isNaN(p) ? '—' : Number(p).toFixed(DP));
    const tf = () => cell().tf;
    const tfSec = () => DATA.tfSecOf(tf()) || CORE.tfSecs(tf());
    const isNonTime = () => !!NON_TIME[cell().type];
    const rgba = ctx.rgba;
    const PX = window.BCPine;
    // market-session family of the symbol: fx (forex / metals / energy / indices: Sun 17:00 → Fri 17:00 New York), usstock, daily, crypto
    const sessionKind = () => (SYM.provider === 'ratio' ? 'ratio' : SYM.kind === 'daily' ? 'daily' : SYM.session ? SYM.session : ['forex', 'commodity', 'index'].includes(SYM.cat) ? 'fx' : SYM.cat === 'stock' ? 'usstock' : 'crypto'); // SYM.session: vn | usstock | fx | idx (relay symbols)
    const sessionLive = (now) => (PX ? PX.sessionLive(sessionKind(), now, CORE) : true);

    // ---------- chart ----------
    function options() {
      const s = cell().s;
      return {
        autoSize: true,
        layout: {
          background: { type: LWC.ColorType.Solid, color: TH.bg }, textColor: TH.text, fontFamily: TH.font, fontSize: ctx.isMobile() ? 12 : 11, attributionLogo: i === 0,
          panes: { separatorColor: TH.hair, separatorHoverColor: rgba(TH.accent, 0.25), enableResize: true },
        },
        grid: { vertLines: { color: TH.grid, visible: s.gridV !== false }, horzLines: { color: TH.grid, visible: s.gridH !== false } },
        crosshair: {
          mode: { normal: LWC.CrosshairMode.Normal, magnet: LWC.CrosshairMode.Magnet, ohlc: LWC.CrosshairMode.MagnetOHLC }[s.crosshair] || 0,
          vertLine: { color: rgba(TH.axis, 0.7), labelBackgroundColor: TH.surface, style: LWC.LineStyle.Dashed },
          horzLine: { color: rgba(TH.axis, 0.7), labelBackgroundColor: TH.surface, style: LWC.LineStyle.Dashed },
        },
        rightPriceScale: { borderColor: TH.hair, borderVisible: true, scaleMargins: { top: 0.08, bottom: 0.08 }, mode: { normal: 0, log: 1, pct: 2, idx: 3 }[s.scale] || 0, invertScale: !!s.invert },
        timeScale: {
          borderColor: TH.hair, timeVisible: true, secondsVisible: false, rightOffset: 10, barSpacing: 8, minBarSpacing: 0.3, shiftVisibleRangeOnNewBar: s.follow !== false,
          tickMarkFormatter: (time, type) => { switch (type) { case 0: return ctx.fmtTime(time, 'year'); case 1: return ctx.fmtTime(time, 'month'); case 2: return ctx.fmtTime(time, 'daymonth'); default: return ctx.fmtTime(time, 'time'); } },
        },
        localization: { locale: LANG === 'vi' ? 'vi-VN' : 'en-US', timeFormatter: (t) => (tfSec() >= 86400 ? ctx.fmtTime(t, 'date') : ctx.fmtTime(t)), priceFormatter: (p) => fmt(p) },
        kineticScroll: { touch: true, mouse: false },
        handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
      };
    }
    const chart = LWC.createChart(chartEl, options());

    // ---------- overlay primitive: indicator fills/zones/segments/profile, regime shading, P&F glyphs ----------
    const overlay = {
      _req: null,
      attached(p) { this._req = p.requestUpdate; },
      detached() { this._req = null; },
      updateAllViews() {},
      paneViews() { return [overlayView]; },
      update() { if (this._req) this._req(); },
    };
    const overlayView = {
      zOrder: () => 'normal',
      renderer: () => ({
        drawBackground(target) { target.useMediaCoordinateSpace(({ context: c, mediaSize }) => drawBg(c, mediaSize)); },
        draw(target) { target.useMediaCoordinateSpace(({ context: c, mediaSize }) => drawFg(c, mediaSize)); },
      }),
    };
    const tok = (c, a) => { const v = c === 'up' ? TH.up : c === 'down' ? TH.down : c === 'side' ? TH.warn : c === 'muted' ? TH.axis : TH.css(c); return a == null ? v : rgba(v, a); };
    function visRange() { const r = chart.timeScale().getVisibleLogicalRange(); if (!r) return null; return { a: Math.max(0, Math.floor(r.from) - 1), b: Math.min(calcB.length - 1, Math.ceil(r.to) + 1) }; }
    const X = (l) => chart.timeScale().logicalToCoordinate(l);
    const Y = (p) => (mainSeries ? mainSeries.priceToCoordinate(p) : null);
    function drawBg(c, size) {
      const r = visRange(); if (!r || !mainSeries) return;
      const sp = (X(1) || 0) - (X(0) || 0);
      if (PX && sessionKind() === 'fx' && !isNonTime() && tfSec() < 86400 && cell().s.sessions !== false) { // closed forex session (weekend) shading
        let runX = null; const half = sp / 2; c.fillStyle = rgba(TH.axis, TH.dark ? 0.07 : 0.08);
        for (let k = r.a; k <= r.b + 1; k++) {
          const b = k <= r.b ? calcB[k] : null; const closed = !!b && !PX.fxOpen(b.time + Math.min(tfSec(), 3600) / 2);
          if (closed && runX == null) { const x = X(k); if (x != null) runX = x - half; }
          else if (!closed && runX != null) { const x = X(k); const xe = x == null ? size.width : x - half; c.fillRect(runX, 0, Math.max(1, xe - runX), size.height); runX = null; }
        }
        if (runX != null) c.fillRect(runX, 0, size.width - runX, size.height);
      }
      for (const rt of ind.values()) {
        if (!rt.vis || rt.inst.visible === false || rt.own || !rt.out || !rt.out.bg) continue;
        const bg = rt.out.bg; const op = ((rt.inst.opac && rt.inst.opac.bg) != null ? rt.inst.opac.bg : 12) / 100;
        // run-length merge: one rect per run of equal state (5000 bars zoomed out = a handful of rects)
        let runT = null, runX = 0;
        const side = rt.def.plots[0] && rt.def.plots[0].c !== 'up' ? rt.def.plots[0].c : 'side';
        const flush = (xEnd) => { if (runT) { c.fillStyle = tok(runT === 'side' ? side : runT, op); c.fillRect(runX, 0, Math.max(0.6, xEnd - runX), size.height); } };
        for (let k = r.a; k <= r.b + 1; k++) {
          const t = k <= r.b ? bg[k] || null : null; if (t === runT) continue;
          const x = X(k); const xe = x == null ? null : x - sp / 2; if (xe == null) continue;
          flush(xe); runT = t; runX = xe;
        }
      }
    }
    // user colour / opacity for keyed geometry (SMC zones, lines, labels): inst.colors[ck] over the default, × inst.opac[ck] %
    function ckCol(rt, o, a) { const col = (rt.inst.colors && rt.inst.colors[o.ck]) || o.color; const op = rt.inst.opac && rt.inst.opac[o.ck]; return tok(col, a * (op != null ? op / 100 : 1)); }
    // ---------- volume profile (AUTH-121/122): bins the bars of the VISIBLE time range (right-anchored) or of each of the
    // last N sessions (anchored at the session start; VN symbols bucket by the ICT day, others by the UTC day), POC + 70 % VA.
    // Re-binned only when the range / bar count / last close changes (cache on the runtime), so pan and zoom stay cheap.
    function drawVP(c, size, rt) {
      const p = rt.inst.params; const B = calcB; if (B.length < 2 || !mainSeries) return;
      const ts = chart.timeScale(); let vis = null; try { vis = ts.getVisibleRange(); } catch (e) { /* no data */ } if (!vis) return;
      const rows = Math.max(5, Math.min(100, Math.round(p.rows) || 24)), wp = Math.max(10, Math.min(60, p.widthPct || 30)) / 100;
      const last = B[B.length - 1]; const C = rt.vpc || (rt.vpc = { key: '', bins: [] }); const profs = [];
      if (p.mode === 'session') {
        const vn = sessionKind() === 'vn' || SYM.src === 'VN'; const sk = (t) => Math.floor((t + (vn ? 25200 : 0)) / 86400);
        const nS = Math.max(1, Math.min(15, Math.round(p.sessions) || 5)); const ranges = []; let end = B.length - 1;
        while (end >= 0 && ranges.length < nS) { const k = sk(B[end].time); let st = end; while (st > 0 && sk(B[st - 1].time) === k) st--; ranges.unshift([st, end]); end = st - 1; }
        const key = 's:' + ranges.length + ':' + (ranges.length ? ranges[0][0] : 0) + ':' + B.length + ':' + last.time + ':' + last.close + ':' + rows;
        if (C.key !== key) { C.key = key; C.bins = ranges.map((g) => ({ bin: IND.vpBin(B, g[0], g[1], rows), i0: g[0], i1: g[1] })); }
        for (const g of C.bins) {
          if (!g.bin || B[g.i1].time < vis.from || B[g.i0].time > vis.to) continue;
          let xa = ts.timeToCoordinate(B[g.i0].time); const xb = ts.timeToCoordinate(B[g.i1].time); if (xb == null) continue; if (xa == null) xa = 0;
          profs.push({ bin: g.bin, right: false, x0: xa, wMax: Math.max(8, Math.max(10, xb - xa) * wp) });
        }
      } else {
        let i0 = 0, i1 = B.length - 1; while (i0 < i1 && B[i0].time < vis.from) i0++; while (i1 > i0 && B[i1].time > vis.to) i1--;
        if (i1 - i0 < 1) return;
        const key = 'v:' + i0 + ':' + i1 + ':' + B.length + ':' + last.time + ':' + last.close + ':' + rows;
        if (C.key !== key) { C.key = key; C.bins = [{ bin: IND.vpBin(B, i0, i1, rows), i0, i1 }]; }
        if (C.bins[0].bin) profs.push({ bin: C.bins[0].bin, right: true, x0: size.width, wMax: size.width * wp });
      }
      if (!profs.length) return;
      const op = Math.max(5, Math.min(100, p.fillOp || 45)) / 100; const col = (k, d) => (rt.inst.colors && rt.inst.colors[k]) || d;
      const upC = col('upC', TH.up), dnC = col('dnC', TH.down), lnC = col('pocC', '#ff9800');
      for (const P of profs) {
        const q = P.bin; const dir = P.right ? -1 : 1;
        for (let r = 0; r < q.sums.length; r++) {
          if (!q.sums[r]) continue; const y0 = Y(q.min + (r + 1) * q.rowH), y1 = Y(q.min + r * q.rowH); if (y0 == null || y1 == null) continue;
          const w = q.sums[r] / q.maxV * P.wMax, wUp = w * (q.up[r] / q.sums[r]), wDn = w - wUp; const inVa = r >= q.vaLo && r <= q.vaHi;
          const y = Math.min(y0, y1), h = Math.max(1, Math.abs(y1 - y0) - 1);
          c.fillStyle = rgba(TH.css(upC), inVa ? op : op * 0.45); if (wUp > 0) c.fillRect(dir < 0 ? P.x0 - wUp : P.x0, y, wUp, h);
          c.fillStyle = rgba(TH.css(dnC), inVa ? op : op * 0.45); if (wDn > 0) c.fillRect(dir < 0 ? P.x0 - wUp - wDn : P.x0 + wUp, y, wDn, h);
        }
        const xs = dir < 0 ? P.x0 - P.wMax : P.x0, xe = dir < 0 ? P.x0 : P.x0 + P.wMax;
        const hl = (price, dash) => { const y = Y(price); if (y == null) return; c.beginPath(); c.setLineDash(dash); c.lineWidth = 1; c.strokeStyle = TH.css(lnC); c.moveTo(xs, y); c.lineTo(xe, y); c.stroke(); c.setLineDash([]); };
        if (p.poc !== false) hl(q.pocPrice, []);
        if (p.vaLines !== false) { hl(q.vah, [3, 3]); hl(q.val, [3, 3]); }
      }
    }
    function drawFg(c, size) {
      const r = visRange(); if (!r || !mainSeries) return;
      for (const rt of ind.values()) {
        if (!rt.vis || rt.inst.visible === false || rt.own || !rt.out) continue;
        const o = rt.out;
        for (const f of rt.def.fills || []) {
          const A = o[f[0]], B = o[f[1]]; if (!A || !B) continue;
          const a = typeof f[3] === 'string' ? (rt.inst.params[f[3]] || 0) / 100 : f[3];
          let seg = []; const flush = () => { if (seg.length > 1) { c.beginPath(); seg.forEach((q, k) => (k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); for (let k = seg.length - 1; k >= 0; k--) c.lineTo(seg[k][0], seg[k][2]); c.closePath(); c.fillStyle = seg.col; c.fill(); } seg = []; };
          for (let k = r.a; k <= r.b; k++) {
            if (A[k] == null || B[k] == null) { flush(); continue; }
            const col = f[2] === 'cloud' ? tok(A[k] >= B[k] ? 'up' : 'down', a) : tok(f[2], a);
            if (seg.length && seg.col !== col) { const last = seg[seg.length - 1]; flush(); seg.push(last); }
            seg.col = col; const x = X(k), y1 = Y(A[k]), y2 = Y(B[k]); if (x == null || y1 == null || y2 == null) continue; seg.push([x, y1, y2]);
          }
          flush();
        }
        for (const z of o.boxes || []) {
          const x1 = X(z.i1), x2 = X(z.i2 + 0.5); const y1 = Y(z.p1), y2 = Y(z.p2); if (x1 == null || x2 == null || y1 == null || y2 == null) continue;
          if (z.i2 < r.a - 2 || z.i1 > r.b + 2) continue;
          c.fillStyle = z.ck ? ckCol(rt, z, z.alpha || 0.1) : tok(z.color, z.alpha || 0.1); c.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
          if (z.kind === 'htf') { c.strokeStyle = tok(z.color, 0.55); c.lineWidth = 1; c.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)); if (z.body) { const b1 = Y(z.body[0]), b2 = Y(z.body[1]); c.fillStyle = tok(z.color, 0.16); c.fillRect(Math.min(x1, x2), Math.min(b1, b2), Math.abs(x2 - x1), Math.max(1, Math.abs(b2 - b1))); } }
          if (z.text) { c.font = `600 10px ${TH.font}`; c.fillStyle = tok(z.color, 0.9); c.textBaseline = 'top'; c.fillText(z.text, Math.min(x1, x2) + 3, Math.min(y1, y2) + 2); }
        }
        for (const s of o.segs || []) {
          const x1 = X(s.i1), x2 = X(s.i2), y = Y(s.p1), y2 = Y(s.p2); if (x1 == null || x2 == null || y == null) continue;
          c.strokeStyle = s.ck ? ckCol(rt, s, 1) : tok(s.color); c.lineWidth = 1; c.setLineDash(Array.isArray(s.dash) ? s.dash : s.dash ? [4, 3] : []); c.beginPath(); c.moveTo(x1, y); c.lineTo(x2, y2); c.stroke(); c.setLineDash([]);
          if (s.text) { c.font = `600 10px ${TH.font}`; c.fillStyle = tok(s.color); c.textAlign = 'center'; c.textBaseline = 'bottom'; c.fillText(s.text, (x1 + x2) / 2, y - 2); c.textAlign = 'left'; }
        }
        if (o.vp) drawVP(c, size, rt);
        if (o.profile) {
          const P = o.profile; const max = Math.max(...P.rows.map((q) => q.vol)) || 1; const span = size.width * 0.22; const right = size.width - 2;
          for (const q of P.rows) {
            const y1 = Y(q.hi), y2 = Y(q.lo); if (y1 == null || y2 == null) continue; const len = span * q.vol / max; const inVa = q.lo >= P.val - 1e-12 && q.hi <= P.vah + 1e-12;
            const h = Math.max(1, Math.abs(y2 - y1) - 1); const top = Math.min(y1, y2) + 0.5; const bl = len * (q.buy / (q.vol || 1));
            c.fillStyle = rgba(TH.up, inVa ? 0.42 : 0.2); c.fillRect(right - len, top, bl, h); c.fillStyle = rgba(TH.down, inVa ? 0.42 : 0.2); c.fillRect(right - len + bl, top, len - bl, h);
          }
          const yp = Y(P.poc); if (yp != null) { c.strokeStyle = TH.mark; c.lineWidth = 1.5; c.beginPath(); c.moveTo(right - span, yp); c.lineTo(right, yp); c.stroke(); }
        }
      }
      if (cell().type === 'pnf' && disp.length) drawPnf(c, r);
    }
    function drawPnf(c, r) {
      const sp = Math.abs((X(1) || 0) - (X(0) || 0));
      for (let k = Math.max(0, r.a); k <= Math.min(disp.length - 1, r.b); k++) {
        const b = disp[k]; const x = X(k); if (x == null) continue; const n = Math.round((b.high - b.low) / b.box);
        const yb = Math.abs((Y(b.low) || 0) - (Y(b.low + b.box) || 0)); const s = Math.max(2, Math.min(sp * 0.42, yb * 0.42));
        c.lineWidth = Math.max(1, Math.min(2, s / 4)); c.strokeStyle = b.dir > 0 ? TH.up : TH.down;
        for (let q = 0; q < n; q++) {
          const y = Y(b.low + (q + 0.5) * b.box); if (y == null) continue;
          c.beginPath();
          if (b.dir > 0) { c.moveTo(x - s, y - s); c.lineTo(x + s, y + s); c.moveTo(x + s, y - s); c.lineTo(x - s, y + s); } else c.arc(x, y, s, 0, Math.PI * 2);
          c.stroke();
        }
      }
    }

    // ---------- main series ----------
    function precision() {
      if (SYM.dp != null) return SYM.dp;
      const last = bars.length ? bars[bars.length - 1].close : 1;
      return CORE.pricePrecision(last, SYM.cat === 'forex' ? 'forex' : SYM.cat === 'ratio' ? 'crypto' : 'crypto', false);
    }
    function transform() {
      const s = cell().s; const t = cell().type;
      const src = s.closedOnly && !NON_TIME[t] && bars.length > 1 ? bars.slice(0, -1) : bars;
      if (t === 'ha') { disp = IND.heikinAshi(src); calcB = bars; return; }
      if (!NON_TIME[t]) { disp = src; calcB = bars; return; }
      const box = CORE.boxSize(bars, s.boxMode || 'atr', s.boxValue);
      if (t === 'renko') disp = CORE.renko(bars, box);
      else if (t === 'linebreak') disp = CORE.lineBreak(bars, s.lbLines || 3);
      else if (t === 'pnf') disp = CORE.pnf(bars, box, s.pnfRev || 3);
      else if (t === 'kagi') disp = CORE.kagi(bars, box).map((k) => ({ time: k.time, open: k.value, high: k.value, low: k.value, close: k.value, value: k.value, yang: k.yang, volume: 0 }));
      calcB = disp;
    }
    // one main-series point (live ticks build only the last one or two instead of mapping every bar)
    function mainPoint(k, t) {
      const b = disp[k];
      if (t === 'line' || t === 'area' || t === 'baseline') return { time: b.time, value: b.close };
      if (t === 'kagi') return { time: b.time, value: b.value, color: b.yang ? TH.up : TH.down };
      if (t === 'hollow') { const pc = k ? disp[k - 1].close : null; const up = pc == null || b.close >= pc; const col = up ? TH.up : TH.down; return { time: b.time, open: b.open, high: b.high, low: b.low, close: b.close, color: b.close >= b.open ? 'rgba(0,0,0,0)' : col, borderColor: col, wickColor: col }; }
      return { time: b.time, open: b.open, high: b.high, low: b.low, close: b.close };
    }
    function mainData() {
      const t = cell().type; const n = disp.length; const out = new Array(n);
      for (let k = 0; k < n; k++) out[k] = mainPoint(k, t);
      return out;
    }
    function mainSpec() {
      const s = cell().s; const up = TH.up, dn = TH.down;
      const pf = { priceFormat: { type: 'price', precision: DP, minMove: 1 / 10 ** DP }, priceLineVisible: s.lastLine !== false, priceLineColor: TH.axis, priceLineStyle: LWC.LineStyle.Dotted, lastValueVisible: true };
      const cs = { upColor: up, downColor: dn, borderVisible: !!s.border, borderUpColor: s.borderUp || up, borderDownColor: s.borderDown || dn, wickVisible: s.wick !== false, wickUpColor: s.wickUp || up, wickDownColor: s.wickDown || dn };
      switch (cell().type) {
        case 'bars': return [LWC.BarSeries, Object.assign(pf, { upColor: up, downColor: dn, thinBars: false })];
        case 'line': return [LWC.LineSeries, Object.assign(pf, { color: TH.accent, lineWidth: 2 })];
        case 'kagi': return [LWC.LineSeries, Object.assign(pf, { color: up, lineWidth: 2, lineType: LWC.LineType.WithSteps, crosshairMarkerVisible: false })];
        case 'area': return [LWC.AreaSeries, Object.assign(pf, { lineColor: TH.accent, topColor: rgba(TH.accent, 0.32), bottomColor: rgba(TH.accent, 0), lineWidth: 2 })];
        case 'baseline': { const base = disp.length ? disp[Math.max(0, disp.length - 200)].close : 0; return [LWC.BaselineSeries, Object.assign(pf, { baseValue: { type: 'price', price: base }, topLineColor: up, topFillColor1: rgba(up, 0.28), topFillColor2: rgba(up, 0.04), bottomLineColor: dn, bottomFillColor1: rgba(dn, 0.04), bottomFillColor2: rgba(dn, 0.28) })]; }
        case 'pnf': { const z = 'rgba(0,0,0,0)'; return [LWC.CandlestickSeries, Object.assign(pf, { upColor: z, downColor: z, borderVisible: false, wickVisible: false })]; }
        case 'hollow': return [LWC.CandlestickSeries, Object.assign(pf, cs, { borderVisible: true })];
        default: return [LWC.CandlestickSeries, Object.assign(pf, cs, NON_TIME[cell().type] ? { borderVisible: true, wickVisible: false } : {})];
      }
    }
    function buildMain() {
      transform();
      const old = mainSeries; const [Type, opts] = mainSpec();
      if (old) { try { old.detachPrimitive(overlay); } catch (e) { /* noop */ } }
      mainSeries = chart.addSeries(Type, opts, 0);
      if (old) chart.removeSeries(old);
      mainKind = cell().type;
      mainSeries.setData(mainData());
      mainSeries.attachPrimitive(overlay);
      markersApi = LWC.createSeriesMarkers(mainSeries, []);
      applyWatermark();
    }
    function applyWatermark() {
      const s = cell().s;
      if (wm) { try { wm.detach(); } catch (e) { /* noop */ } wm = null; }
      if (!s.watermark) return;
      try { wm = LWC.createTextWatermark(chart.panes()[0], { horzAlign: 'center', vertAlign: 'center', lines: [{ text: SYM.disp || SYM.short || SYM.id, color: rgba(TH.ink, (s.wmOpacity || 13) / 100), fontSize: 72, fontStyle: 'bold' }, { text: CORE.tfLabel(tf()), color: rgba(TH.ink, (s.wmOpacity || 13) / 100), fontSize: 22 }] }); } catch (e) { /* older engine */ }
    }

    // ---------- indicators ----------
    const histTok = { up: () => TH.up, down: () => TH.down, upFade: () => rgba(TH.up, 0.45), downFade: () => rgba(TH.down, 0.45), upVol: () => (cell().s.volUp ? cell().s.volUp : rgba(TH.up, TH.dark ? 0.38 : 0.45)), downVol: () => (cell().s.volDown ? cell().s.volDown : rgba(TH.down, TH.dark ? 0.38 : 0.45)) };
    const colorOf = (t) => (histTok[t] ? histTok[t]() : tok(t));
    function plotColor(inst, p) { const c = (inst.colors && inst.colors[p.k]) || tok(p.c); const op = inst.opac && inst.opac[p.k]; return op != null && op < 100 ? rgba(c, op / 100) : c; }
    function isOwn(inst, def) { return inst.id === 'VOL' ? inst.params.place === 'pane' : def.pane === 'own'; }
    function removeAllIndicators() {
      for (const rt of ind.values()) for (const s of Object.values(rt.series)) { try { chart.removeSeries(s); } catch (e) { /* gone */ } }
      ind.clear();
      for (let k = chart.panes().length - 1; k > 0; k--) { try { chart.removePane(k); } catch (e) { /* noop */ } }
    }
    function safeCalc(def, b, p) { try { return def.calc(b, p, { tfSec: tfSec() }) || {}; } catch (e) { console.warn('indicator', def.id, e); return {}; } }
    function rebuildIndicators() {
      if (layers) layers.detach();
      for (const rt of ind.values()) if (rt.divX) { rt.divX.detach(); rt.divX = null; }
      removeAllIndicators();
      let paneN = 1;
      for (const inst of cell().inds) {
        const def = IND.BY_ID[inst.id]; if (!def) continue;
        inst.params = Object.assign(IND.defaults(inst.id), inst.params);
        const own = isOwn(inst, def);
        const vis = !cell().indsHidden && CORE.tfVisible(inst.tfVis, tf()) && !(inst.id === 'VOL' && (cell().type === 'kagi' || cell().type === 'pnf'));
        const rt = { inst, def, series: {}, lines: [], pane: 0, own, vis, out: null };
        ind.set(inst.uid, rt);
        if (!vis) continue;
        rt.out = safeCalc(def, calcB, inst.params);
        const plots = def.plots.filter((p) => (!p.when || p.when(inst.params)) && p.t !== 'bg');
        if (own && !plots.length) continue;
        rt.pane = own ? paneN++ : 0;
        const first = plots.map((p) => rt.out[p.k]).find((a) => a && a.length);
        const prec = def.range ? 2 : own ? IND.panePrecision(first || []) : DP; rt.prec = prec;
        for (const p of plots) {
          const common = { lastValueVisible: own || !!inst.lastLabel, priceLineVisible: false, visible: inst.visible !== false, title: '', crosshairMarkerVisible: p.t !== 'hist' && p.t !== 'candles',
            priceFormat: inst.id === 'VOL' && p.k === 'vol' ? { type: 'volume' } : { type: 'price', precision: prec, minMove: 1 / 10 ** prec } };
          const scaleOpt = !own && inst.id === 'VOL' ? { priceScaleId: 'vol-' + inst.uid } : p.scale ? { priceScaleId: p.scale + '-' + inst.uid } : {};
          const rangeOpt = def.range ? { autoscaleInfoProvider: () => ({ priceRange: { minValue: def.range[0], maxValue: def.range[1] } }) } : {};
          let s;
          if (p.t === 'hist') s = chart.addSeries(LWC.HistogramSeries, Object.assign(common, { color: plotColor(inst, p) }, scaleOpt), rt.pane);
          else if (p.t === 'candles') { const u = rgba(TH.up, 0.55), d = rgba(TH.down, 0.55); s = chart.addSeries(LWC.CandlestickSeries, Object.assign(common, { upColor: u, downColor: d, borderUpColor: TH.up, borderDownColor: TH.down, wickUpColor: u, wickDownColor: d }), rt.pane); }
          else s = chart.addSeries(LWC.LineSeries, Object.assign(common, { color: plotColor(inst, p), lineWidth: (inst.widths && inst.widths[p.k]) || p.w || 2, lineStyle: (inst.styles && inst.styles[p.k]) || 0,
            lineType: p.t === 'step' ? LWC.LineType.WithSteps : LWC.LineType.Simple, lineVisible: p.t !== 'dots', pointMarkersVisible: p.t === 'dots', pointMarkersRadius: 1.6 }, scaleOpt, rangeOpt), rt.pane);
          if (scaleOpt.priceScaleId && scaleOpt.priceScaleId.startsWith('vol-')) s.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
          rt.series[p.k] = s;
        }
        if (def.levels && own) { const firstS = Object.values(rt.series)[0]; if (firstS) for (const lv of def.levels(inst.params)) rt.lines.push(firstS.createPriceLine({ price: lv, color: rgba(TH.axis, 0.6), lineWidth: 1, lineStyle: LWC.LineStyle.Dashed, axisLabelVisible: false, title: '' })); }
        setSeriesData(rt);
        attachDiv(rt);
      }
      if (layers) layers.attach();
      relayout();
      applyMarkers(); overlay.update(); renderLegend();
      requestAnimationFrame(() => requestAnimationFrame(layoutPaneLegends)); setTimeout(layoutPaneLegends, 300);
    }
    function attachDiv(rt) {
      if (rt.divX) { rt.divX.detach(); rt.divX = null; }
      if (!layers || !rt.own || !rt.vis || !rt.out || !rt.out.div || rt.inst.visible === false) return;
      const pk = rt.def.plots.find((p) => rt.series[p.k] && ['rsi', 'macd', 'k', 'obv', 'mfi'].includes(p.k)); if (!pk) return;
      rt.divX = layers.divAttach(rt.series[pk.k], rt.out.div, calcB);
    }
    // stretch factors (price pane larger) and empty-pane cleanup after layers add or remove sub-panes
    function relayout() {
      let panes = chart.panes();
      for (let k = panes.length - 1; k > 0; k--) { try { if (panes[k].getSeries && !panes[k].getSeries().length) chart.removePane(k); } catch (e) { /* noop */ } }
      panes = chart.panes();
      const base0 = panes.length > 2 ? 2.4 : 3; // overlay sub-panes may carry a persisted height (layers.paneSF)
      panes.forEach((p, k) => { try { p.setStretchFactor(k === 0 ? base0 : (layers && layers.paneSF && layers.paneSF(p, base0)) || 1); } catch (e) { /* noop */ } });
      requestAnimationFrame(layoutPaneLegends);
    }
    function pointsFor(rt, p) {
      const arr = rt.out[p.k] || []; const colors = rt.out[p.k + 'Color']; const data = [];
      for (let k = 0; k < calcB.length; k++) {
        const v = arr[k]; const time = calcB[k].time;
        if (p.t === 'candles') { if (v) data.push({ time, open: v.open, high: v.high, low: v.low, close: v.close }); else if (data.length) data.push({ time }); continue; }
        if (v == null || isNaN(v)) { if (data.length && p.t !== 'sparse') data.push({ time }); continue; }
        const o = { time, value: v };
        if (colors && colors[k]) o.color = colorOf(colors[k]);
        data.push(o);
      }
      return data;
    }
    function setSeriesData(rt) { for (const p of rt.def.plots) { const s = rt.series[p.k]; if (s) s.setData(pointsFor(rt, p)); } }
    function applyMarkers() {
      if (!markersApi) return;
      const out = [];
      for (const rt of ind.values()) {
        if (!rt.vis || rt.inst.visible === false || !rt.out || !rt.out.markers) continue;
        for (const m of rt.out.markers) {
          const b = calcB[m.i]; if (!b) continue;
          out.push({ time: b.time, position: m.pos === 'above' ? 'aboveBar' : m.pos === 'below' ? 'belowBar' : 'inBar', shape: m.shape === 'up' ? 'arrowUp' : m.shape === 'down' ? 'arrowDown' : 'circle', color: m.ck ? ckCol(rt, m, 1) : tok(m.color), text: m.text || '', size: m.shape === 'none' ? 0 : 1 });
        }
      }
      out.sort((a, b) => a.time - b.time);
      try { markersApi.setMarkers(out); } catch (e) { /* noop */ }
    }
    // same values (NaN-safe) in two indicator output arrays of the same length
    const sameArr = (a, b) => { if (a === b) return true; if (!a || !b || a.length !== b.length) return false; for (let k = a.length - 1; k >= 0; k--) { const x = a[k], y = b[k]; if (x !== y && !(x !== x && y !== y)) return false; } return true; };
    let indCost = 0; // ms of the last tick-time recompute: live ticks recompute at most every max(250 ms, 8 × cost)
    function recomputeIndicators(full) {
      const t0 = performance.now();
      for (const rt of ind.values()) {
        if (!rt.vis) continue;
        const prev = rt.out;
        rt.out = safeCalc(rt.def, calcB, rt.inst.params);
        for (const p of rt.def.plots) {
          const s = rt.series[p.k]; if (!s) continue;
          if (full || p.t === 'sparse' || rt.def.id === 'LINREG' || rt.def.id === 'ICHIMOKU' || rt.def.id === 'ALLIGATOR') {
            // repainting plots: re-set only when something changed (a live tick rarely moves a zigzag / regression line)
            if (!full && prev && p.t !== 'candles' && sameArr(prev[p.k], rt.out[p.k]) && sameArr(prev[p.k + 'Color'], rt.out[p.k + 'Color'])) continue;
            s.setData(pointsFor(rt, p)); continue;
          }
          // only the points that can change: the last bar, plus the one before it when a bar was appended since the last
          // pass (updating an older point than the series' last one throws, which used to fall back to a full setData of
          // every plot on every tick); anything else (prepended history, several new bars) re-sets the plot
          const n = calcB.length; const arr = rt.out[p.k] || []; const cols = rt.out[p.k + 'Color'];
          const from = rt.lastN === n ? n - 1 : rt.lastN === n - 1 ? n - 2 : -1;
          if (from < 0) { s.setData(pointsFor(rt, p)); continue; }
          for (let k = Math.max(0, from); k < n; k++) {
            const v = arr[k], time = calcB[k].time;
            try {
              if (p.t === 'candles') s.update(v ? { time, open: v.open, high: v.high, low: v.low, close: v.close } : { time });
              else if (v != null && !isNaN(v)) { const o = { time, value: v }; if (cols && cols[k]) o.color = colorOf(cols[k]); s.update(o); } else s.update({ time });
            } catch (e) { s.setData(pointsFor(rt, p)); break; }
          }
        }
        rt.lastN = calcB.length;
      }
      if (full) for (const rt of ind.values()) if (rt.vis && rt.own && ((rt.out && rt.out.div) || rt.divX)) attachDiv(rt);
      applyMarkers(); overlay.update();
      if (!full) indCost = performance.now() - t0;
    }
    function addIndicator(id, params) {
      const def = IND.BY_ID[id]; if (!def) return null;
      const inst = { uid: Math.random().toString(36).slice(2, 9), id, params: Object.assign(IND.defaults(id), (ctx.S.indDefaults || {})[id] || {}, params || {}), visible: true, colors: {}, widths: {}, styles: {}, opac: {} };
      cell().inds.push(inst); ctx.save(); rebuildIndicators();
      return inst;
    }
    function removeIndicator(uid) { cell().inds = cell().inds.filter((x) => x.uid !== uid); ctx.save(); rebuildIndicators(); }
    function toggleIndicator(uid) {
      const inst = cell().inds.find((x) => x.uid === uid); if (!inst) return;
      inst.visible = inst.visible === false; ctx.save();
      const rt = ind.get(uid); if (rt) Object.values(rt.series).forEach((s) => s.applyOptions({ visible: inst.visible }));
      applyMarkers(); overlay.update(); renderLegend();
    }
    function indTitle(inst) {
      const def = IND.BY_ID[inst.id]; if (!def) return inst.id;
      if (inst.id === 'SMC') return `SMC(${inst.params.swing}, ${T.smcZones || 'vùng'} ${inst.params.maxBoxes})`;
      if (inst.id === 'VPROFILE') return inst.params.mode === 'session' ? `VP ${T.vpSess || 'Phiên'}(${inst.params.sessions})` : `VP ${T.vpVis || 'Visible'}`;
      const NT = { ob: 1, mid: 1, os: 1, fill: 1, maxBoxes: 1, look: 1, th: 1, rows: 1, va: 1, divLook: 1 };
      const vals = def.inputs.filter((x) => (x.t === 'int' || x.t === 'float') && !NT[x.k] && !(x.k === 'nbars' && inst.params.anchor !== 'nbars')).map((x) => inst.params[x.k]);
      const s = def.inputs.find((x) => x.k === 'source'); if (s && inst.params.source !== s.d) vals.push(inst.params.source);
      if (def.inputs.find((x) => x.k === 'anchor')) vals.unshift(inst.params.anchor);
      if (inst.id === 'VOL') return def.short;
      return def.short + (vals.length ? `(${vals.join(',')})` : '');
    }

    // ---------- legend / HUD ----------
    function feed() { return DATA.feedOf(SYM); }
    function indRowHtml(inst) {
      const rt = ind.get(inst.uid); if (!rt) return '';
      const off = inst.visible === false || !rt.vis;
      const vals = rt.vis ? rt.def.plots.filter((p) => rt.series[p.k]).map((p) => `<span class="ch-lv" data-v="${inst.uid}:${p.k}" style="color:${p.t === 'hist' || p.t === 'candles' ? 'inherit' : plotColor(inst, p)}"></span>`).join('') : '';
      return `<div class="ch-lrow${off ? ' is-off' : ''}" data-uid="${inst.uid}"><span class="ch-lname">${esc(indTitle(inst))}</span>${vals}
        <span class="ch-lact"><button type="button" class="leg-eye" data-la="eye" title="${esc(inst.visible === false ? T.show : T.hide)}">${ic('eye')}</button><button type="button" class="leg-gear" data-la="set" title="${esc(T.settings)}">${ic('gear')}</button><button type="button" class="leg-close" data-la="rm" title="${esc(T.remove)}">${ic('x')}</button></span></div>`;
    }
    function renderLegend() {
      if (tvBox && tvBox.dataset.k !== SYM.id + '|' + tf()) { tvBox.dataset.k = SYM.id + '|' + tf(); if (!DATA.tvWidget(tvBox.firstChild, SYM.id, tf(), { dark: TH.dark !== false, lang: LANG })) { tvBox.remove(); tvBox = null; } } // follow symbol / TF changes
      const f = feed(); const s = cell().s; const many = ctx.tplCount() > 1;
      const srcLbl = SYM.provider === 'ratio' ? T.ratio : f.fallback ? f.label + ' — ' + T.proxy : f.srcLabel || DATA.providers[f.provider].label;
      legendEl.innerHTML = `<div class="ch-lhead"><span class="ch-pdot"></span><button type="button" class="ch-lsym" data-la="sym">${esc(SYM.provider === 'ratio' ? SYM.short : SYM.disp || SYM.id)}</button><span class="ch-ldot">·</span><span class="ch-ltf">${esc(CORE.tfLabel(tf()))}</span><span class="ch-ldot">·</span><span class="ch-lsrc${f.fallback ? ' is-proxy' : ''}" title="${esc((f.note || {})[LANG] || '')}">${esc(srcLbl)}</span><span class="ch-llag" hidden></span>
        ${isNonTime() ? `<span class="ch-ltype">${esc(T['t_' + cell().type] || cell().type)}</span>` : ''}
        <span class="ch-lhead-act">${DATA.tvSymbol && DATA.tvSymbol(SYM.id) ? `<button type="button" class="ch-ltv${tvBox ? ' is-on' : ''}" data-la="tv" title="${esc(LANG === 'en' ? 'View on TradingView (official widget)' : 'Xem bằng TradingView (widget chính thức)')}">TV</button>` : ''}${many ? `<button type="button" data-la="max" title="${esc(T.maximize)}">${ic(ctx.S.maxed === i ? 'compress' : 'expand')}</button>` : ''}<button type="button" class="p2-gear" data-la="gear" title="${esc(T.chartSettings)}">${ic('gear')}</button></span></div>
        <div class="ch-ohlc"></div>
        ${s.legend === false ? '' : cell().inds.filter((x) => ind.get(x.uid) && ind.get(x.uid).pane === 0).map(indRowHtml).join('')}${layers ? layers.legendHtml() : ''}`;
      paneLegEl.innerHTML = (s.legend === false ? '' : cell().inds.filter((x) => ind.get(x.uid) && ind.get(x.uid).pane > 0).map((x) => `<div class="ch-plg" data-pane="${ind.get(x.uid).pane}">${indRowHtml(x)}</div>`).join('')) + (layers ? layers.paneLegendHtml() : '');
      updateLegend(lastShown);
      layoutPaneLegends();
    }
    function updateLegend(idx) {
      const o = legendEl.querySelector('.ch-ohlc');
      if (!disp.length) { if (o) o.textContent = ''; return; }
      const hovering = idx != null && idx >= 0 && idx < disp.length;
      if (o) {
        if (!hovering && !ctx.S.hudAlways) o.innerHTML = '';
        else {
          const k = hovering ? idx : disp.length - 1; const b = disp[k]; const cls = b.close >= b.open ? 'up' : 'dn';
          let pct = null;
          if (!isNonTime()) { if (tfSec() >= 86400) { const p = disp[k - 1]; pct = p && p.close ? (b.close - p.close) / p.close * 100 : null; } else pct = CORE.dayPct(daily, b.time, b.close); }
          if (pct == null) { const p = disp[k - 1]; pct = p && p.close ? (b.close - p.close) / p.close * 100 : 0; }
          const v = calcB[k] && calcB[k].volume != null ? calcB[k].volume : b.volume;
          o.innerHTML = `<span>O<b class="${cls}">${fmt(b.open)}</b></span><span>H<b class="${cls}">${fmt(b.high)}</b></span><span>L<b class="${cls}">${fmt(b.low)}</b></span><span>C<b class="${cls}">${fmt(b.close)}</b></span>${v ? `<span>V<b>${CORE.fmtVol(v)}</b></span>` : ''}<span><b class="${pct >= 0 ? 'up' : 'dn'}">${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%</b></span>`;
        }
      }
      const k = hovering ? idx : calcB.length - 1;
      for (const sp of el.querySelectorAll('[data-v]')) {
        const [uid, key] = sp.dataset.v.split(':'); const rt = ind.get(uid); if (!rt || !rt.out) continue;
        const v = (rt.out[key] || [])[k]; const p = rt.def.plots.find((x) => x.k === key);
        if (p && p.t === 'candles') { sp.textContent = v ? fmt(v.close) : '—'; continue; }
        sp.textContent = v == null || isNaN(v) ? '—' : rt.inst.id === 'VOL' && key === 'vol' ? CORE.fmtVol(v) : rt.def.range ? v.toFixed(2) : rt.own ? Number(v).toFixed(rt.prec != null ? rt.prec : 2) : fmt(v);
        if (p && p.t === 'hist' && rt.out[key + 'Color']) sp.style.color = colorOf(rt.out[key + 'Color'][k]);
      }
    }
    function layoutPaneLegends() {
      const nodes = paneLegEl.querySelectorAll('.ch-plg'); if (!nodes.length) return; // no sub-pane legend: no layout read
      const panes = chart.panes(); const base = chartEl.getBoundingClientRect();
      for (const node of nodes) {
        const p = panes[+node.dataset.pane]; if (!p) continue;
        let top = 0; const h = p.getHTMLElement && p.getHTMLElement();
        if (h) top = h.getBoundingClientRect().top - base.top; else for (let k = 0; k < +node.dataset.pane; k++) top += panes[k].getHeight() + 1;
        node.style.top = top + 4 + 'px';
      }
    }
    function onLegendClick(e) {
      const ly = e.target.closest('[data-ly]');
      if (ly && layers) { ctx.onActivate(api); const lid = ly.closest('[data-lid]').dataset.lid; const a = ly.dataset.ly; if (a === 'eye') layers.toggleLayer(lid); else if (a === 'rm') { ctx.pushUndo(T.uRemoveInd); layers.removeLayer(lid); } else if (a === 'set') ctx.openLayerSettings(api, lid); else if (a === 'edit') ctx.openCodeEditor(api, lid); return; }
      const ovr = e.target.closest('[data-ov-rm]'); if (ovr && layers) { layers.setOv(ovr.dataset.ovRm, false); return; }
      const b = e.target.closest('[data-la]'); if (!b) return;
      ctx.onActivate(api);
      const la = b.dataset.la;
      if (la === 'sym') return ctx.openSearch();
      if (la === 'gear') return ctx.openSettings(api);
      if (la === 'max') return ctx.toggleMax(i);
      if (la === 'tv') return toggleTv();
      const uid = b.closest('[data-uid]').dataset.uid;
      if (la === 'eye') toggleIndicator(uid); else if (la === 'rm') { ctx.pushUndo(T.uRemoveInd); removeIndicator(uid); } else if (la === 'set') ctx.openIndSettings(api, uid);
    }
    legendEl.addEventListener('click', onLegendClick); paneLegEl.addEventListener('click', onLegendClick);
    el.addEventListener('pointerdown', () => ctx.onActivate(api), true);
    goEl.addEventListener('click', () => chart.timeScale().scrollToRealTime());

    function findIndex(t, arr = disp) { let lo = 0, hi = arr.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m].time === t) return m; if (arr[m].time < t) lo = m + 1; else hi = m - 1; } return Math.max(0, hi); }
    chart.subscribeCrosshairMove((param) => {
      if (destroyed) return;
      if (!param || param.time == null || !param.point) { lastShown = null; crossY = null; updateLegend(null); } else { lastShown = findIndex(param.time); crossY = param.point.y; updateLegend(lastShown); }
      ctx.onCrosshair(api, param);
      if (layers) layers.macroTip(param);
    });
    chart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (destroyed || !r || !disp.length) return;
      goEl.hidden = r.to > disp.length - 2;
      if (r.from < 40 && hasMore && !loadingMore) loadMore();
      ctx.onRange(api);
      if (viewReady) { clearTimeout(viewT); viewT = setTimeout(saveView, 400); }
    });

    // ---------- data ----------
    function setState(kind, msg) {
      if (!kind) { stateEl.hidden = true; return; }
      stateEl.hidden = false; stateEl.className = 'ch-state is-' + kind;
      stateEl.innerHTML = kind === 'loading' ? `<span class="ch-spin"></span>${esc(T.loading)}` : `${esc(msg || T.loadFail)} <button type="button" class="ch-btn ch-btn-accent" data-retry>${esc(T.retry)}</button>`;
      const r = stateEl.querySelector('[data-retry]'); if (r) r.onclick = () => load();
    }
    function allowed(t) { return DATA.supports(SYM, t) && CORE.tfAllowed(t, SYM.kind); }
    function effectiveTf(want) { if (allowed(want)) return want; if (allowed('1h')) return '1h'; return '1d'; }
    async function load(opts = {}) {
      const my = ++token; stopLive();
      SYM = DATA.resolve(cell().sym) || DATA.resolve('XAUUSD'); cell().sym = SYM.id;
      const want = cell().wantTf || cell().tf;
      const eff = effectiveTf(want);
      if (eff !== cell().tf) { cell().tf = eff; if (want !== eff) ctx.toast(T.tfFallback.replace('{tf}', CORE.tfLabel(want))); }
      DP = SYM.dp != null ? SYM.dp : 2;
      ctx.onSymbol(api);
      setState('loading'); hasMore = true; lastShown = null; daily = null; viewReady = false; loadedId = ''; shownId = '';
      if (layers) { layers.detach(); layers.load(); }
      drawings.load(ctx.loadDraw(SYM.id)); drawings.setHidden(!!cell().drawsHidden);
      try {
        // first page: one request for every provider (older pages load on scroll); chart-boot.js may already have it in flight
        const limit = opts.limit || (BOOT ? BOOT.FIRST : tfSec() < 3600 ? 1500 : 1000);
        const freshP = DATA.getBars(SYM.id, tf(), { limit });
        let early = false;
        if (BOOT && !opts.limit) {
          // cached-first: the last bars of this symbol · TF (IndexedDB) are drawn at once unless the fresh ones are already here
          let settled = false; freshP.then(() => { settled = true; }, () => { settled = true; });
          const c = await BOOT.cached(SYM.id, tf());
          if (c) await yieldTask();
          if (my !== token || destroyed) return;
          if (c && c.length && !settled) { early = true; showBars(c); }
        }
        const data = await freshP;
        if (my !== token || destroyed) return;
        if (!data.length) throw new Error('empty');
        if (early) swapBars(data); else showBars(data);
        loadedId = SYM.id;
        setTimeout(() => { if (my === token) viewReady = true; }, 600);
        startLive(); ctx.onLoaded(api);
        patchTail(my);
        if (layers) layers.runAll();
        if (BOOT) BOOT.storeSoon(SYM.id, tf(), bars);
        if (tfSec() < 86400 && SYM.provider !== 'ratio' && DATA.supports(SYM, '1d')) DATA.getBars(SYM.id, '1d', { limit: 400 }).then((d) => { if (my === token) daily = d; }).catch(() => {});
      } catch (e) {
        if (my !== token || destroyed) return;
        console.warn('chart load', SYM.id, tf(), e && e.message); bars = []; disp = []; calcB = []; shownId = ''; if (mainSeries) mainSeries.setData([]);
        setState('error');
      }
    }
    // the first page may come from our candle cache: fetch the newest few straight from the provider and fold them in
    function patchTail(my) {
      if (SYM.provider === 'ratio') return;
      DATA.getBars(SYM.id, tf(), { limit: 12 }).then((tail) => {
        if (my !== token || destroyed || !tail.length || !bars.length) return;
        const last = bars[bars.length - 1];
        let merged = bars.filter((b) => b.time < tail[0].time).concat(tail);
        // the live socket may already be ahead of this answer: keep its forming bar then (newer time, or more volume)
        const end = merged[merged.length - 1];
        if (end.time < last.time || (end.time === last.time && last.volume > end.volume)) merged = merged.filter((x) => x.time < last.time).concat(last);
        const same = merged.length === bars.length && merged.every((b, i) => b.time === bars[i].time && b.close === bars[i].close && b.high === bars[i].high && b.low === bars[i].low);
        if (!same) swapBars(merged);
      }).catch(() => {});
    }
    const yieldTask = () => new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); });
    function showBars(data) {
      bars = data; shownId = SYM.id;
      DP = precision();
      chart.applyOptions(options());
      buildMain(); rebuildIndicators();
      const n = disp.length;
      if (!restoreView()) chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - (ctx.isMobile() ? 70 : 160)), to: n + 8 });
      setState(null); renderLegend(); drawings.redraw();
      if (ctx.onShown) ctx.onShown(api);
    }
    // fresh bars replace the cached ones drawn first: same series, view kept at the same distance from the last bar
    function swapBars(data) {
      const ts = chart.timeScale(); const r = ts.getVisibleLogicalRange(); const before = disp.length;
      const dp = DP; bars = data; DP = precision();
      if (DP !== dp) { chart.applyOptions(options()); buildMain(); rebuildIndicators(); } else {
        transform(); mainSeries.setData(mainData());
        for (const rt of ind.values()) if (rt.vis) { rt.out = safeCalc(rt.def, calcB, rt.inst.params); setSeriesData(rt); }
        applyMarkers(); overlay.update();
      }
      if (r) { const off = before - 1 - r.to; const to = disp.length - 1 - off; ts.setVisibleLogicalRange({ from: to - (r.to - r.from), to }); }
      renderLegend(); drawings.redraw();
    }
    function persistBars() { if (BOOT && loadedId === SYM.id && bars.length) BOOT.store(SYM.id, tf(), bars); }
    function startLive() {
      stopLive();
      if (!bars.length || ctx.hidden()) return;
      if (SYM.provider === 'ratio') return;
      unLive = DATA.subscribeBars(SYM.id, tf(), onLive);
    }
    function stopLive() { if (unLive) { unLive(); unLive = null; } }
    // Live ticks: the main series gets each tick at once (lightweight-charts paints it in its next frame); everything
    // else (watchlist / alert hook, indicators, legend, layers) runs once per animation frame for all ticks of that frame.
    // The first tick of a frame is applied at once; further ticks in the same frame (bursts of trades) are folded into one
    // update at the frame (flushLive), so a busy feed never costs more than two series updates per frame.
    let liveRaf = 0, liveAppended = false, liveFull = false, livePending = false, liveDidNow = false, liveNewBar = false, indIdle = 0, liveAt = 0, liveT = 0;
    // while the user wheels / drags / pinches this pane, ticks wait until the gesture pauses (250 ms): pan and zoom frames
    // only redraw the view, never a data update on top of it
    let interactUntil = 0;
    const markInteract = (e) => { if (e.type !== 'pointermove' || e.buttons) interactUntil = performance.now() + 250; };
    for (const ev of ['wheel', 'pointermove', 'touchmove']) chartEl.addEventListener(ev, markInteract, { passive: true, capture: true });
    const liveGap = () => { const now = performance.now(); return Math.max(now < busyUntil ? busyGap : 0, interactUntil > now ? interactUntil - now + (now - liveAt) : 0); };
    function applyMain() {
      livePending = false; liveAt = performance.now();
      if (liveFull) return;
      const prevLen = disp.length; transform(); const n = disp.length; const t = cell().type;
      if (n < prevLen) { liveFull = true; return; }
      const nb = liveNewBar; liveNewBar = false; // (for candles disp is bars itself, so its length already counts the new bar)
      try { if ((nb || n > prevLen) && n > 1) mainSeries.update(mainPoint(n - 2, t)); mainSeries.update(mainPoint(n - 1, t)); } catch (e) { liveFull = true; }
    }
    function onLive(bar) {
      if (destroyed || !bars.length || !mainSeries) return;
      const last = bars[bars.length - 1];
      if (bar.time > last.time) { bars.push(bar); liveAppended = true; liveNewBar = true; } else if (bar.time === last.time) bars[bars.length - 1] = bar; else return;
      if (isNonTime() || cell().s.closedOnly) liveFull = true;
      else if (!liveDidNow && performance.now() - liveAt >= liveGap()) { liveDidNow = true; applyMain(); } else livePending = true;
      if (liveRaf || liveT) return;
      const wait = liveGap() - (performance.now() - liveAt);
      if (livePending && wait > 16) liveT = setTimeout(() => { liveT = 0; if (!liveRaf) liveRaf = requestAnimationFrame(flushLive); }, wait);
      else liveRaf = requestAnimationFrame(flushLive);
    }
    function flushLive() {
      liveRaf = 0; liveDidNow = false; if (destroyed || !bars.length || !mainSeries) { liveAppended = liveFull = livePending = false; return; }
      const hold = interactUntil - performance.now();
      if (hold > 0) { if (!liveT) liveT = setTimeout(() => { liveT = 0; if (!liveRaf) liveRaf = requestAnimationFrame(flushLive); }, hold + 5); return; }
      if (livePending) applyMain();
      const appended = liveAppended, full = liveFull; liveAppended = liveFull = false;
      const last = bars[bars.length - 1];
      ctx.onTick(SYM.id, last.close);
      if (full) { transform(); mainSeries.setData(mainData()); }
      const now = performance.now();
      if (full) { clearTimeout(indTimer); indTimer = 0; recomputeIndicators(true); lastIndAt = now; }
      else if (appended) {
        // new bar: last points now, the full re-set (repainting indicators, divergences) when the main thread is idle
        clearTimeout(indTimer); indTimer = 0; recomputeIndicators(false); lastIndAt = now;
        if (!indIdle) indIdle = idleCb(() => { indIdle = 0; if (!destroyed && bars.length) recomputeIndicators(true); });
      } else if (now - lastIndAt > Math.max(250, 8 * indCost)) { recomputeIndicators(false); lastIndAt = now; }
      else if (!indTimer) indTimer = setTimeout(() => { indTimer = 0; if (!destroyed) { recomputeIndicators(false); lastIndAt = performance.now(); } }, Math.max(260, 8 * indCost + 10));
      if (lastShown == null) updateLegend(null);
      if (layers) layers.onTick();
    }
    const idleCb = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));
    async function loadMore() {
      if (!bars.length || loadedId !== SYM.id) return;
      loadingMore = true; const my = token;
      try {
        const older = (await DATA.getBars(SYM.id, tf(), { endSec: bars[0].time, limit: 1000 })).filter((b) => b.time < bars[0].time);
        if (my !== token || destroyed) return;
        if (!older.length) { hasMore = false; return; }
        const ts = chart.timeScale(); const r = ts.getVisibleLogicalRange(); const before = disp.length;
        bars = older.concat(bars);
        transform(); mainSeries.setData(mainData());
        for (const rt of ind.values()) if (rt.vis) { rt.out = safeCalc(rt.def, calcB, rt.inst.params); setSeriesData(rt); }
        applyMarkers(); overlay.update();
        if (layers && layers.onHistory) layers.onHistory();
        const added = disp.length - before;
        if (r) ts.setVisibleLogicalRange({ from: r.from + added, to: r.to + added });
        drawings.redraw();
      } catch (e) { hasMore = false; } finally { loadingMore = false; }
    }
    // one older page on request (valuation backfill): waits ≤ 30 s for an in-flight page; false when history is exhausted
    async function loadOlder() {
      const my = token;
      for (let w = 0; loadingMore && w < 120; w++) await new Promise((r) => setTimeout(r, 250));
      if (my !== token || destroyed || loadingMore || !hasMore || !bars.length) return false;
      await loadMore();
      return my === token && hasMore;
    }

    // ---------- drawings ----------
    const drawings = window.BCDrawings.create({
      chart, container: chartEl, series: () => mainSeries, bars: () => calcB, tfSec, fmt, fmtTime: (t) => ctx.fmtTime(t), theme: () => TH, t: (k) => T[k] || k,
      promptText: (init) => ctx.promptText(T.textPrompt, init),
      onChange: (list) => ctx.onDrawChange(api, list),
      onTool: (t) => ctx.onTool(t, api),
      onEdit: (d, level) => ctx.openDrawEdit(api, d, level),
      onContext: (d, x, y) => ctx.openDrawCtx(api, d, x, y),
      onPaneContext: (info) => ctx.openPaneCtx && ctx.openPaneCtx(api, info),
      toast: ctx.toast,
      defaults: (type) => ctx.drawDefaults(type), remember: (type, st) => ctx.rememberDraw(type, st),
      alerts: () => ctx.alertsFor(SYM.id), alertsHidden: () => ctx.alertsHidden(), alertsLocked: () => ctx.alertsLocked(),
      onAlertMove: (id, price) => ctx.moveAlert(id, price), onAlertEdit: (id) => ctx.editAlert(id), onAlertCreate: (price) => ctx.createAlert(SYM.id, price),
    });
    drawings.setMagnet(!!ctx.S.magnet);

    // ---------- overlay layers (strategy slot, custom code, CVD, macro band, divergence) ----------
    const layers = window.BCLayers ? window.BCLayers.create({
      chart, LWC, ctx, T, chartEl, cellEl: el, cell, disp: () => disp, bars: () => bars, tfSec, tf, isNonTime, series: () => mainSeries, sym: () => SYM, theme: () => TH, loadOlder: () => loadOlder(),
      legend: () => { if (!destroyed) renderLegend(); }, relayout: () => { if (!destroyed) relayout(); }, rebuild: () => { if (!destroyed && bars.length) rebuildIndicators(); },
    }) : null;

    // ---------- per-pane zoom / scroll memory (bars from the right edge + visible span, per symbol · TF · type) ----------
    const viewKey = () => SYM.id + '|' + tf() + '|' + cell().type;
    function saveView() {
      const r = chart.timeScale().getVisibleLogicalRange(); if (!r || !disp.length) return;
      cell().view = { k: viewKey(), span: Math.round((r.to - r.from) * 100) / 100, off: Math.round((disp.length - 1 - r.to) * 100) / 100 }; ctx.save();
    }
    function restoreView() {
      const v = cell().view; if (!v || v.k !== viewKey() || !(v.span > 2)) return false;
      const n = disp.length; const to = n - 1 - v.off; chart.timeScale().setVisibleLogicalRange({ from: to - v.span, to }); return true;
    }

    // ---------- countdown ----------
    let paneSig = '';
    // live-feed lag next to the source badge: source event → received (when the source stamps ticks), else the tick age
    // "Xem bằng TradingView": the same symbol in TradingView's official Advanced Chart widget, over this pane (toggle)
    function toggleTv(force) {
      const on = force != null ? force : !tvBox;
      if (!on) { if (tvBox) { tvBox.remove(); tvBox = null; } renderLegend(); return; }
      tvBox = document.createElement('div'); tvBox.className = 'ch-tvw';
      const x = document.createElement('button'); x.type = 'button'; x.className = 'ch-tvw-x'; x.textContent = '×'; x.title = LANG === 'en' ? 'Back to our chart' : 'Quay lại biểu đồ'; x.onclick = () => toggleTv(false);
      const body = document.createElement('div'); body.className = 'ch-tvw-body';
      tvBox.appendChild(body); tvBox.appendChild(x); el.appendChild(tvBox); tvBox.dataset.k = SYM.id + '|' + tf();
      if (!DATA.tvWidget(body, SYM.id, tf(), { dark: TH.dark !== false, lang: LANG })) { tvBox.remove(); tvBox = null; }
      renderLegend();
    }
    function lagTick() {
      const el = legendEl.querySelector('.ch-llag'); if (!el) return;
      const li = DATA.liveInfo && SYM.provider !== 'ratio' ? DATA.liveInfo(SYM.id) : null;
      if (!li || li.age == null || li.age > 120000) { el.hidden = true; return; }
      const ms = li.lag != null ? li.lag : li.age; const en = LANG === 'en';
      const sx = (ms / 1000).toFixed(ms < 10000 ? 1 : 0) + ' s';
      el.textContent = ms < 1000 ? ms + ' ms' : li.lag != null ? (en ? 'lag ~' : 'trễ ~') + sx : '· ' + sx; // tick age when the source has no event time
      el.title = li.lag != null ? (en ? 'Source event → this screen (last tick ' : 'Từ sự kiện ở nguồn → màn hình này (tick cuối ') + Math.round(li.age / 1000) + ' s)' : (en ? 'Seconds since the last live tick' : 'Thời gian từ tick trực tiếp gần nhất');
      el.classList.toggle('is-slow', ms >= 5000); el.hidden = false;
    }
    function tick(nowSec) {
      const s = cell().s;
      lagTick();
      const sig = chart.panes().map((q) => q.getHeight()).join(','); if (sig !== paneSig) { paneSig = sig; layoutPaneLegends(); if (layers && layers.onPaneResize) layers.onPaneResize(); }
      if (s.countdown === false || !disp.length || !mainSeries || isNonTime() || SYM.daily || SYM.provider === 'ratio' || !sessionLive(nowSec)) { cdEl.hidden = true; return; }
      const last = disp[disp.length - 1];
      const ses = DATA.sessionOf ? DATA.sessionOf(SYM) : null; // FX 4h bars end on the 17:00 NY grid, US 4h on 09:30 NY
      const left = PX && sessionKind() === 'fx' && tfSec() >= 86400 ? PX.fxCountdown(tfSec(), nowSec) : ses && CORE.sessionBucket && tfSec() > 3600 && tfSec() < 86400 ? Math.max(0, Math.round(CORE.sessionBucket(nowSec, tf(), ses) + tfSec() - nowSec)) : CORE.countdownRemaining(tf(), nowSec);
      const y = mainSeries.priceToCoordinate(last.close);
      const paneH = chart.panes()[0] ? chart.panes()[0].getHeight() : 0;
      if (y == null || y < 0 || y > paneH - 10 || (crossY != null && Math.abs(crossY - (y + 18)) < 14)) { cdEl.hidden = true; return; }
      cdEl.textContent = CORE.fmtCountdown(left);
      cdEl.hidden = false;
      const axisW = chart.priceScale('right').width();
      cdEl.style.top = (y + 11) + 'px'; cdEl.style.left = chart.timeScale().width() + 'px'; cdEl.style.width = axisW + 'px';
      cdEl.style.fontSize = Math.max(9, Math.min(13, Math.round(axisW / 6))) + 'px';
      cdEl.classList.toggle('dn', last.close < last.open);
    }

    // ---------- crosshair / range sync ----------
    function setCrosshair(time, price, srcSym) {
      if (!mainSeries || !disp.length) return;
      const k = findIndex(time); const b = disp[k]; if (!b) return;
      const p = srcSym === SYM.id && price != null ? price : b.close;
      try { chart.setCrosshairPosition(p, b.time, mainSeries); } catch (e) { /* noop */ }
    }
    function clearCrosshair() { try { chart.clearCrosshairPosition(); } catch (e) { /* noop */ } }
    function getRange() { try { return chart.timeScale().getVisibleRange(); } catch (e) { return null; } }
    function setRange(r) { if (!r || !disp.length) return; try { chart.timeScale().setVisibleRange(r); } catch (e) { /* noop */ } }

    // ---------- snapshot ----------
    // bare: chart + drawings only (the app adds the shared header strip)
    function snapshotBare() {
      const shot = chart.takeScreenshot(true);
      const ratio = shot.width / chartEl.clientWidth;
      const c = document.createElement('canvas'); c.width = shot.width; c.height = shot.height;
      const x = c.getContext('2d'); x.fillStyle = TH.bg; x.fillRect(0, 0, c.width, c.height); x.drawImage(shot, 0, 0);
      const dc = drawings.canvas; const sz = drawings.size();
      if (sz.w && sz.h) x.drawImage(dc, 0, 0, dc.width, dc.height, 0, 0, sz.w * ratio, sz.h * ratio);
      return c;
    }
    async function snapshotCanvas() {
      const shot = chart.takeScreenshot(true);
      const ratio = shot.width / chartEl.clientWidth; const hh = Math.round(40 * ratio);
      const c = document.createElement('canvas'); c.width = shot.width; c.height = shot.height + hh;
      const x = c.getContext('2d');
      x.fillStyle = TH.bg; x.fillRect(0, 0, c.width, c.height); x.drawImage(shot, 0, hh);
      const dc = drawings.canvas; const sz = drawings.size();
      if (sz.w && sz.h) x.drawImage(dc, 0, 0, dc.width, dc.height, 0, hh, sz.w * ratio, sz.h * ratio);
      x.font = `600 ${15 * ratio}px ${TH.font}`; x.textBaseline = 'middle'; x.fillStyle = TH.ink;
      const last = bars[bars.length - 1];
      x.fillText(`${SYM.provider === 'ratio' ? SYM.short : SYM.disp || SYM.id} · ${CORE.tfLabel(tf())} · ${SYM.provider === 'ratio' ? T.ratio : feed().srcLabel || DATA.providers[feed().provider].label}${last ? '   ' + fmt(last.close) : ''}`, 14 * ratio, hh / 2);
      x.textAlign = 'right'; x.fillStyle = TH.accent; x.font = `700 ${15 * ratio}px ${TH.font}`; x.fillText(ctx.brand, c.width - 14 * ratio, hh / 2);
      return c;
    }

    function applyTheme() { TH = ctx.theme(cell().s); chart.applyOptions(options()); if (bars.length) { buildMain(); rebuildIndicators(); } drawings.redraw(); drawings.refreshToolbar(); }
    function applySettings() { applyTheme(); renderLegend(); }
    function destroy() { destroyed = true; token++; stopLive(); clearTimeout(indTimer); clearTimeout(viewT); if (layers) layers.destroy(); drawings.destroy(); try { chart.remove(); } catch (e) { /* noop */ } el.remove(); }

    const api = {
      i, el, chart, drawings, chartEl,
      get bars() { return bars; }, get disp() { return disp; }, get calcBars() { return calcB; }, get series() { return mainSeries; }, get sym() { return SYM; }, get cell() { return cell(); }, get dp() { return DP; }, get ind() { return ind; }, get loadedSym() { return loadedId; }, get shownSym() { return shownId; }, persistBars,
      fmt, load, buildMain: () => { if (!bars.length) return; const before = disp.length; buildMain(); rebuildIndicators(); if (disp.length !== before) { const n = disp.length; chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - (ctx.isMobile() ? 70 : 160)), to: n + 8 }); } if (layers) layers.runAll(); },
      layers, snapshotBare, sessionKind, sessionLive, saveView, restoreView, relayout, rebuildIndicators, addIndicator, removeIndicator, toggleIndicator, indTitle, applyTheme, applySettings, renderLegend, layoutPaneLegends,
      tick, setCrosshair, clearCrosshair, getRange, setRange, startLive, stopLive, snapshotCanvas, destroy, allowed, tfSec, overlay,
      setActive(on) { el.classList.toggle('is-active', !!on); },
      lastPrice() { return bars.length ? bars[bars.length - 1].close : null; },
      setDrawHidden(v) { cell().drawsHidden = !!v; drawings.setHidden(!!v); },
    };
    return api;
  }

  window.BCChartPane = { create, NON_TIME };
})();
