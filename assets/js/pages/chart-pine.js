/* BackComTrader chart — pure engine for the custom-code indicators, strategy overlays and chart extras.
 * UMD: window.BCPine in the page, self.BCPine in the code worker, module.exports in Node (devtools/parity-chart.cjs).
 * No DOM. Everything here is deterministic so the parity suite can check it against the ledger test vectors.
 *
 *  - makePine(): Pine-like helper library (history arrays, ta helpers, drawing objects) used by user code.
 *  - runProgram(code, bars, opts): runs one user program (onInit/onBar) over bars and returns the overlay response
 *      { declared, manual, manualConfig, fills, trades, pos, drawings, params }.
 *  - code helpers (fence strip, error line, run summary, number format, markers, line extension, hashing, params).
 *  - strategy helpers (line splitting, fill bands, signal view, P&L text) and three BackComTrader built-in strategies.
 *  - divergence-free extras: MTF confluence, economic-event band, CVD bucketing, snapshot helpers, FX session hours,
 *    share-link encoding.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BCPine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const isF = (x) => typeof x === 'number' && Number.isFinite(x);

  // ======================================================================================
  // Pine-like helper library
  // ======================================================================================
  const COLORS = { green: '#26a69a', teal: '#26a69a', red: '#ef5350', blue: '#2962ff', sky: '#38bdf8', cyan: '#22d3ee', yellow: '#facc15', gold: '#f0b90b',
    orange: '#ff9800', purple: '#a78bfa', pink: '#f472b6', magenta: '#d946ef', lime: '#84cc16', white: '#e6e6e6', gray: '#8b8f98', grey: '#8b8f98' };
  const colorOf = (c, d) => { if (c == null || c === '') return d; const k = String(c).toLowerCase(); return COLORS[k] || String(c); };
  function rgbaOf(c, a) {
    const h = colorOf(c, '#888888');
    if (h[0] === '#') { let s = h.slice(1); if (s.length === 3) s = s.split('').map((x) => x + x).join(''); const n = parseInt(s.slice(0, 6), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a == null ? 1 : a})`; }
    const m = h.match(/[\d.]+/g); return m && m.length >= 3 ? `rgba(${m[0]},${m[1]},${m[2]},${a == null ? 1 : a})` : h;
  }
  const LIMITS = { obj: 500, shapes: 3000, rows: 40, cols: 12 };

  function makePine() {
    const P = { open: [], high: [], low: [], close: [], volume: [], time: [], hl2: [], hlc3: [], ohlc4: [], tr: [], bar_index: -1 };
    let site = 0; const hidden = [];
    const inc = new WeakMap();
    const seq = { n: 0 };
    const store = { labels: [], lines: [], boxes: [], fills: [], tables: new Map(), shapes: [], bg: [], barc: [] };
    const A = (a) => { if (Array.isArray(a)) return a; const k = site++; let h = hidden[k]; if (!h) h = hidden[k] = []; h.push(a); return h; };
    const tail = (a, n) => { n = Math.floor(n); if (!(n >= 1) || a.length < n) return null; const t = a.slice(a.length - n); for (const x of t) if (!isF(x)) return null; return t; };
    function incr(a, kind, n) {
      let m = inc.get(a); if (!m) { m = new Map(); inc.set(a, m); }
      const key = kind + n; let st = m.get(key); if (!st) { st = { i: 0, buf: [], v: null }; m.set(key, st); }
      const al = kind === 'ema' ? 2 / (n + 1) : 1 / n;
      for (; st.i < a.length; st.i++) {
        const x = a[st.i]; if (!isF(x)) continue;
        if (st.v == null) { st.buf.push(x); if (st.buf.length >= n) { st.v = st.buf.reduce((s, y) => s + y, 0) / st.buf.length; st.buf = null; } }
        else st.v = al * x + (1 - al) * st.v;
      }
      return st.v == null ? NaN : st.v;
    }
    const xOf = (x) => { x = Math.round(+x); if (!isF(x)) return null; if (x < 0) x = 0; const last = P.time.length - 1; return x <= last ? { t: P.time[x] } : { f: x - last }; };
    const live = (arr) => arr.filter((o) => !o.deleted);
    const pine = {
      _push(bar) {
        const pc = P.close.length ? P.close[P.close.length - 1] : NaN;
        const h = +bar.high, l = +bar.low, o = +bar.open, c = +bar.close;
        P.open.push(o); P.high.push(h); P.low.push(l); P.close.push(c); P.volume.push(isF(+bar.volume) ? +bar.volume : 0); P.time.push(bar.time);
        P.hl2.push((h + l) / 2); P.hlc3.push((h + l + c) / 3); P.ohlc4.push((o + h + l + c) / 4);
        P.tr.push(isF(pc) ? Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)) : h - l);
        P.bar_index = P.close.length - 1; site = 0;
      },
      sum(a, n) { const t = tail(A(a), n); return t ? t.reduce((s, x) => s + x, 0) : NaN; },
      sma(a, n) { const t = tail(A(a), n); return t ? t.reduce((s, x) => s + x, 0) / t.length : NaN; },
      wma(a, n) { const t = tail(A(a), n); if (!t) return NaN; let s = 0, w = 0; t.forEach((x, i) => { s += x * (i + 1); w += i + 1; }); return s / w; },
      stdev(a, n) { const t = tail(A(a), n); if (!t) return NaN; const m = t.reduce((s, x) => s + x, 0) / t.length; return Math.sqrt(t.reduce((s, x) => s + (x - m) ** 2, 0) / t.length); },
      highest(a, n) { const t = tail(A(a), n); return t ? Math.max(...t) : NaN; },
      lowest(a, n) { const t = tail(A(a), n); return t ? Math.min(...t) : NaN; },
      linreg(a, n, off = 0) {
        const t = tail(A(a), n); if (!t) return NaN; n = t.length;
        let sx = 0, sy = 0, sxy = 0, sxx = 0; t.forEach((y, x) => { sx += x; sy += y; sxy += x * y; sxx += x * x; });
        const den = n * sxx - sx * sx; const sl = den ? (n * sxy - sx * sy) / den : 0;
        return (sy - sl * sx) / n + sl * (n - 1 - off);
      },
      ema(a, n) { return incr(A(a), 'ema', Math.max(1, Math.floor(n))); },
      rma(a, n) { return incr(A(a), 'rma', Math.max(1, Math.floor(n))); },
      at(a, k = 0) { a = A(a); const v = a[a.length - 1 - k]; return v == null ? NaN : v; },
      change(a, k = 1) { a = A(a); return pine.at(a, 0) - pine.at(a, k); },
      crossover(a, b) { a = A(a); b = A(b); return pine.at(a, 0) > pine.at(b, 0) && pine.at(a, 1) <= pine.at(b, 1); },
      crossunder(a, b) { a = A(a); b = A(b); return pine.at(a, 0) < pine.at(b, 0) && pine.at(a, 1) >= pine.at(b, 1); },
      nz(x, y = 0) { return isF(x) ? x : y; },
      avg(...xs) { return xs.reduce((s, x) => s + x, 0) / xs.length; },
      pivothigh(a, L, R) { return piv(A(a), L, R == null ? L : R, 1); },
      pivotlow(a, L, R) { return piv(A(a), L, R == null ? L : R, -1); },
      // ---- drawing objects (only the final state is drawn) ----
      label(x, y, text, o = {}) {
        const d = { k: 'label', id: seq.n++, x, y, text: String(text == null ? '' : text), color: o.color || '#2962ff', textcolor: o.textcolor || '#ffffff', style: o.style || 'down', size: o.size || 'normal', pane: o.pane || 0 };
        store.labels.push(d);
        return handle(d, { x: 'x', y: 'y', text: 'text', color: 'color', textcolor: 'textcolor', style: 'style', size: 'size' }, { set_xy: (h, x2, y2) => { d.x = x2; d.y = y2; } });
      },
      line(x1, y1, x2, y2, o = {}) {
        const d = { k: 'line', id: seq.n++, x1, y1, x2, y2, color: o.color || '#2962ff', width: o.width || 1, style: o.style || 'solid', extend: o.extend || 'none', pane: o.pane || 0 };
        store.lines.push(d);
        return handle(d, { x1: 'x1', y1: 'y1', x2: 'x2', y2: 'y2', color: 'color', width: 'width', style: 'style', extend: 'extend' }, { set_xy1: (h, a, b) => { d.x1 = a; d.y1 = b; }, set_xy2: (h, a, b) => { d.x2 = a; d.y2 = b; } });
      },
      box(left, top, right, bottom, o = {}) {
        const d = { k: 'box', id: seq.n++, left, top, right, bottom, border_color: o.border_color || '#2962ff', bgcolor: o.bgcolor || 'rgba(41,98,255,0.15)', border_width: o.border_width == null ? 1 : o.border_width,
          border_style: o.border_style || 'solid', text: o.text || '', text_color: o.text_color || '#e6edf3', extend: o.extend || 'none', pane: o.pane || 0 };
        store.boxes.push(d);
        return handle(d, { left: 'left', top: 'top', right: 'right', bottom: 'bottom', border_color: 'border_color', bgcolor: 'bgcolor', border_width: 'border_width', text: 'text', text_color: 'text_color', extend: 'extend' },
          { set_lefttop: (h, a, b) => { d.left = a; d.top = b; }, set_rightbottom: (h, a, b) => { d.right = a; d.bottom = b; } });
      },
      linefill(l1, l2, color) {
        const d = { k: 'fill', id: seq.n++, l1: l1 && l1._d, l2: l2 && l2._d, color: color || 'rgba(41,98,255,0.15)' };
        store.fills.push(d);
        const h = { _d: d, set_color(c) { d.color = c; }, get_line1: () => l1, get_line2: () => l2, delete() { d.deleted = true; } };
        return h;
      },
      table(id, position, a3, a4) {
        const cells = Array.isArray(a3) ? a3 : null; const o = (Array.isArray(a3) ? a4 : a3) || {};
        let t = store.tables.get(id);
        if (!t) { t = { id: String(id), position: position || 'top_right', bgcolor: null, border_color: null, text_size: 'normal', cells: [] }; store.tables.set(id, t); }
        if (position) t.position = position;
        if (o.bgcolor !== undefined) t.bgcolor = o.bgcolor; if (o.border_color !== undefined) t.border_color = o.border_color; if (o.text_size) t.text_size = o.text_size;
        if (cells) t.cells = cells.map((r) => (Array.isArray(r) ? r : [r]).map(cellOf));
        t.deleted = false;
        const h = {
          cell(col, row, text, co) { if (row >= LIMITS.rows || col >= LIMITS.cols || row < 0 || col < 0) return h; while (t.cells.length <= row) t.cells.push([]); const r = t.cells[row]; while (r.length <= col) r.push({ text: '', bg: null, color: null }); r[col] = cellOf(co ? Object.assign({ text }, co) : text); return h; },
          clear() { t.cells = []; return h; }, delete() { t.deleted = true; },
        };
        return h;
      },
      table_cell(t, col, row, text, o) { if (t && t.cell) t.cell(col, row, text, o); },
      shape(cond, o = {}) {
        if (!cond || P.bar_index < 0) return;
        store.shapes.push({ x: P.bar_index, shape: o.shape || 'circle', location: o.location || 'above', price: o.price == null ? null : o.price, color: o.color || '#2962ff', text: o.text || '', size: o.size || 'small', pane: o.pane || 0 });
      },
      bgcolor(color, o = {}) { if (!color || P.bar_index < 0) return; store.bg.push({ x: P.bar_index, color, pane: o.pane || 0 }); },
      barcolor(color) { if (!color || P.bar_index < 0) return; const last = store.barc[store.barc.length - 1]; if (last && last.x === P.bar_index) last.color = color; else store.barc.push({ x: P.bar_index, color }); },
      _collect() {
        const cap = (arr, n) => (arr.length > n ? arr.slice(arr.length - n) : arr);
        const okXY = (...v) => v.every((x) => isF(+x));
        const lineOut = (d) => { if (d.deleted || !okXY(d.x1, d.y1, d.x2, d.y2)) return null; return { a: xOf(d.x1), b: xOf(d.x2), y1: +d.y1, y2: +d.y2, color: d.color, width: d.width, style: d.style, extend: d.extend, pane: d.pane }; };
        const lines = []; const lineMap = new Map();
        for (const d of cap(live(store.lines), LIMITS.obj)) { const o = lineOut(d); if (o) { lineMap.set(d, o); lines.push(o); } }
        const labels = cap(live(store.labels), LIMITS.obj).filter((d) => okXY(d.x, d.y)).map((d) => ({ x: xOf(d.x), y: +d.y, text: d.text, color: d.color, textcolor: d.textcolor, style: d.style, size: d.size, pane: d.pane }));
        const boxes = cap(live(store.boxes), LIMITS.obj).filter((d) => okXY(d.left, d.top, d.right, d.bottom)).map((d) => ({ a: xOf(d.left), b: xOf(d.right), top: +d.top, bottom: +d.bottom, border_color: d.border_color, bgcolor: d.bgcolor, border_width: d.border_width, border_style: d.border_style, text: d.text, text_color: d.text_color, extend: d.extend, pane: d.pane }));
        const fills = cap(live(store.fills), LIMITS.obj).filter((f) => f.l1 && f.l2 && lineMap.has(f.l1) && lineMap.has(f.l2)).map((f) => ({ l1: lineMap.get(f.l1), l2: lineMap.get(f.l2), color: f.color }));
        const tables = [...store.tables.values()].filter((t) => !t.deleted).map((t) => ({ id: t.id, position: t.position, bgcolor: t.bgcolor, border_color: t.border_color, text_size: t.text_size, cells: t.cells.slice(0, LIMITS.rows).map((r) => r.slice(0, LIMITS.cols)) }));
        const shapes = cap(store.shapes, LIMITS.shapes).map((s) => Object.assign({}, s, { x: xOf(s.x) }));
        const bg = store.bg.map((b) => ({ x: xOf(b.x), color: b.color, pane: b.pane }));
        const barc = store.barc.map((b) => ({ x: xOf(b.x), color: b.color }));
        return { labels, lines, fills, barc, boxes, tables, shapes, bg };
      },
    };
    function cellOf(c) { if (c && typeof c === 'object') return { text: String(c.text == null ? '' : c.text), bg: c.bgcolor || c.bg || null, color: c.text_color || c.color || null }; return { text: String(c == null ? '' : c), bg: null, color: null }; }
    function piv(a, L, R, sign) {
      const c = a.length - 1 - R; if (c - L < 0 || !isF(a[c])) return NaN;
      for (let j = c - L; j < a.length; j++) { if (j === c) continue; if (!(sign > 0 ? a[c] > a[j] : a[c] < a[j])) return NaN; }
      return a[c];
    }
    function handle(d, setters, extra) {
      const h = { _d: d, delete() { d.deleted = true; } };
      for (const [k, f] of Object.entries(setters)) h['set_' + k] = (v) => { d[f] = v; return h; };
      for (const [k, fn] of Object.entries(extra || {})) h[k] = (...a) => { fn(h, ...a); return h; };
      for (const k of Object.keys(setters)) h['get_' + k] = () => d[setters[k]];
      return h;
    }
    Object.defineProperty(pine, 'bar_index', { get: () => P.bar_index, enumerable: true });
    for (const k of ['open', 'high', 'low', 'close', 'volume', 'time', 'hl2', 'hlc3', 'ohlc4', 'tr']) Object.defineProperty(pine, k, { get: () => P[k], enumerable: true });
    return pine;
  }

  // ======================================================================================
  // Program runner (used by the worker; also runs directly in Node for the parity suite)
  // ======================================================================================
  const TA_SRC = ['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4'];
  function makeTa(bars, IND, iRef) {
    const cache = new Map();
    const memo = (key, fn) => { let v = cache.get(key); if (!v) { v = fn(); cache.set(key, v); } return v; };
    const cur = (arr) => { const v = arr ? arr[iRef.i] : null; return v == null || !isF(v) ? NaN : v; };
    const S = (s) => memo('src:' + s, () => IND.src(bars, TA_SRC.includes(s) ? s : 'close'));
    const one = (name, fn) => (...a) => cur(memo(name + ':' + a.join(','), () => fn(...a)));
    const obj = (name, fn, keys) => (...a) => { const o = memo(name + ':' + a.join(','), () => fn(...a)); const r = {}; for (const [k, src] of Object.entries(keys)) r[k] = cur(o[src]); return r; };
    const vol = () => memo('vol', () => bars.map((b) => b.volume || 0));
    const ta = {
      sma: one('sma', (n, s) => IND.sma(S(s), n)), ema: one('ema', (n, s) => IND.ema(S(s), n)), rma: one('rma', (n, s) => IND.rma(S(s), n)), wma: one('wma', (n, s) => IND.wma(S(s), n)),
      hma: one('hma', (n, s) => IND.hma(S(s), n)), dema: one('dema', (n, s) => { const e = IND.ema(S(s), n); const e2 = IND.ema(e, n); return e.map((x, i) => (x == null || e2[i] == null ? null : 2 * x - e2[i])); }),
      tema: one('tema', (n, s) => { const e = IND.ema(S(s), n), e2 = IND.ema(e, n), e3 = IND.ema(e2, n); return e.map((x, i) => (x == null || e2[i] == null || e3[i] == null ? null : 3 * x - 3 * e2[i] + e3[i])); }),
      vwma: one('vwma', (n) => IND.vwma(S('close'), vol(), n)),
      linreg: one('linreg', (n, off = 0, s) => { const v = S(s); const o = new Array(v.length).fill(null); const pl = makePine(); const arr = []; for (let i = 0; i < v.length; i++) { arr.push(v[i]); const r = pl.linreg(arr, n, off); o[i] = isF(r) ? r : null; } return o; }),
      rsi: one('rsi', (n = 14, s) => IND.rsiCalc(S(s), n)), cci: one('cci', (n = 20) => IND.cciCalc(bars, n)),
      roc: one('roc', (n = 10, s) => { const v = S(s); return v.map((x, i) => (i >= n && v[i - n] ? (x - v[i - n]) / v[i - n] * 100 : null)); }),
      williams_r: one('willr', (n = 14) => IND.willrCalc(bars, n)), mfi: one('mfi', (n = 14) => IND.mfiCalc(bars, n)), obv: one('obv', () => IND.obvCalc(bars)),
      atr: one('atr', (n = 14) => IND.atrCalc(bars, n)), tr: one('tr', () => IND.trueRange(bars)),
      stdev: one('stdev', (n = 20, s) => { const v = S(s); return IND.stdev(v, n, IND.sma(v, n)); }),
      highest: one('highest', (n, s = 'high') => IND.highest(S(s), n)), lowest: one('lowest', (n, s = 'low') => IND.lowest(S(s), n)),
      vwap: one('vwap', () => IND.vwapCalc(bars, 'session', 'hlc3')),
      macd: obj('macd', (f = 12, sl = 26, sg = 9, s) => IND.macdCalc(S(s), f, sl, sg), { macd: 'macd', signal: 'sig', histogram: 'hist' }),
      bbands: obj('bb', (n = 20, k = 2, s) => { const v = S(s); const m = IND.sma(v, n); const sd = IND.stdev(v, n, m); return { u: m.map((x, i) => (x == null ? null : x + k * sd[i])), m, l: m.map((x, i) => (x == null ? null : x - k * sd[i])) }; }, { upper: 'u', mid: 'm', lower: 'l' }),
      keltner: obj('kc', (n = 20, k = 2) => IND.keltnerCalc(bars, n, 10, k), { upper: 'upper', mid: 'middle', lower: 'lower' }),
      donchian: obj('dc', (n = 20) => IND.donchianCalc(bars, n), { upper: 'upper', mid: 'middle', lower: 'lower' }),
      stoch: obj('stoch', (n = 14, ks = 1, ds = 3) => IND.stochCalc(bars, n, ks, ds), { k: 'k', d: 'd' }),
      adx: obj('adx', (n = 14) => IND.adxCalc(bars, n), { adx: 'adx', plusDI: 'pdi', minusDI: 'mdi' }),
      supertrend: obj('st', (n = 10, k = 3) => { const r = IND.supertrendCalc(bars, n, k); return { trend: r.dir, line: r.line, up: r.line.map((x, i) => (r.dir[i] > 0 ? x : null)), dn: r.line.map((x, i) => (r.dir[i] < 0 ? x : null)) }; }, { trend: 'trend', upper: 'dn', lower: 'up' }),
      psar: one('psar', (st = 0.02, mx = 0.2) => IND.psarCalc(bars, st, mx).sar),
      aroon: obj('aroon', (n = 25) => { const L = bars.length; const up = new Array(L).fill(null), dn = new Array(L).fill(null); for (let i = n; i < L; i++) { let hi = i, lo = i; for (let j = i - n; j <= i; j++) { if (bars[j].high >= bars[hi].high) hi = j; if (bars[j].low <= bars[lo].low) lo = j; } up[i] = 100 * (n - (i - hi)) / n; dn[i] = 100 * (n - (i - lo)) / n; } return { up, dn }; }, { up: 'up', down: 'dn' }),
    };
    return ta;
  }

  function aggregateHtf(bars, sec) {
    const out = []; let cur = null;
    const key = (t) => (sec >= 2419200 ? (() => { const d = new Date(t * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000; })() : sec === 604800 ? Math.floor((t - 345600) / 604800) * 604800 + 345600 : Math.floor(t / sec) * sec);
    for (const b of bars) {
      const k = key(b.time);
      if (!cur || cur.time !== k) { cur = { time: k, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume || 0 }; out.push(cur); }
      else { cur.high = Math.max(cur.high, b.high); cur.low = Math.min(cur.low, b.low); cur.close = b.close; cur.volume += b.volume || 0; }
    }
    return out;
  }
  const HTF_SEC = { '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1d': 86400, '1w': 604800, '1M': 2592000 };

  function runProgram(code, bars, opts = {}) {
    const IND = opts.IND; const lang = opts.lang || 'vi';
    const pine = makePine();
    const resp = { declared: {}, manual: {}, manualConfig: {}, fills: [], trades: [], pos: null, drawings: null, params: {} };
    const iRef = { i: -1 };
    const order = []; const htfCache = new Map();
    const ctx = {
      params: {},
      plot(name, value, color, pane, lineStyle, lineWidth, type) {
        name = String(name);
        let cfg = resp.manualConfig[name];
        if (!cfg) {
          cfg = resp.manualConfig[name] = { color: colorOf(color, '#2962ff'), lineWidth: Math.max(1, Math.min(4, +lineWidth || 1)), lineStyle: +lineStyle === 2 ? 2 : 0, pane: Math.max(0, Math.floor(+pane || 0)), type: type === 'histogram' ? 'histogram' : 'line' };
          resp.manual[name] = []; order.push(name);
        }
        const t = bars[iRef.i] && bars[iRef.i].time; const arr = resp.manual[name];
        const v = typeof value === 'boolean' ? +value : +value;
        if (arr.length && arr[arr.length - 1].time === t) arr[arr.length - 1].value = isF(v) ? v : null;
        else arr.push({ time: t, value: isF(v) ? v : null });
      },
      fill_band(a, b, color) { resp.fills.push({ a: String(a), b: String(b), color: rgbaOf(color || 'blue', 0.12) }); },
      color: (name, alpha) => rgbaOf(name, alpha == null ? 1 : alpha),
      bar_idx: () => iRef.i, n_bars: () => bars.length,
      ta: IND ? makeTa(bars, IND, iRef) : {},
      htf(tf, ind, p = {}) {
        const sec = HTF_SEC[tf]; if (!sec || !IND) return NaN;
        const key = tf + ':' + ind + ':' + JSON.stringify(p);
        let st = htfCache.get(key);
        if (!st) {
          const hb = aggregateHtf(bars, sec); const r = { i: 0 }; const ta = makeTa(hb, IND, r); const f = ta[ind]; const args = Object.values(p);
          st = { hb, vals: hb.map((_, k) => { r.i = k; return f ? f(...args) : NaN; }) }; htfCache.set(key, st);
        }
        const t = bars[iRef.i].time; let k = st.hb.length - 1; while (k >= 0 && st.hb[k].time > t) k--;
        const closed = k - 1; return closed >= 0 ? st.vals[closed] : NaN;
      },
      buy_market(size, sl, tp) { order_(1, sl, tp); }, sell_market(size, sl, tp) { order_(-1, sl, tp); }, close_all() { closePos(bars[iRef.i].close, false); },
    };
    let pos = null;
    function closePos(px, partial) { if (!pos) return; const b = bars[iRef.i]; resp.trades.push({ openTime: pos.openTime, closeTime: b.time, entry: pos.entry, exit: px, side: pos.side, pnl: (px - pos.entry) * pos.side, partial: !!partial || undefined }); if (!partial) pos = null; }
    function order_(side, sl, tp) { const b = bars[iRef.i]; if (pos && pos.side === side) return; if (pos) closePos(b.close, false); pos = { openTime: b.time, entry: b.close, side, sl: isF(+sl) ? +sl : null, tp: isF(+tp) ? +tp : null }; }
    // Pine-style aliases on ctx.ta for the stateless history helpers (pine.crossover(a, b) works the same way)
    Object.assign(ctx.ta, { crossover: pine.crossover, crossunder: pine.crossunder, change: pine.change });
    const barstate = { get islast() { return iRef.i === bars.length - 1; }, get isfirst() { return iRef.i === 0; } };
    let fns;
    try {
      // new Function adds two header lines, so stack line N maps to user line N - 2 (codeErrLine)
      fns = new Function('pine', 'barstate', 'na', code + '\n;return { onInit: typeof onInit === "function" ? onInit : null, onBar: typeof onBar === "function" ? onBar : null };')(pine, barstate, NaN);
    } catch (e) { throw e; }
    if (!fns.onBar) throw new Error(lang === 'vi' ? 'Thiếu hàm onBar(bar, ctx)' : 'Missing function onBar(bar, ctx)');
    if (fns.onInit) fns.onInit(ctx);
    if (opts.params) for (const [k, v] of Object.entries(opts.params)) if (k in ctx.params && isF(+v)) ctx.params[k] = +v;
    for (const [k, v] of Object.entries(ctx.params)) if (typeof v === 'number' || typeof v === 'boolean') resp.params[k] = +v;
    const deadline = opts.deadline || 0;
    for (let i = 0; i < bars.length; i++) {
      iRef.i = i; const b = bars[i];
      if (pos && i > 0) { // stop / target set with the order
        if (pos.sl != null && (pos.side > 0 ? b.low <= pos.sl : b.high >= pos.sl)) closePos(pos.sl, false);
        else if (pos.tp != null && (pos.side > 0 ? b.high >= pos.tp : b.low <= pos.tp)) closePos(pos.tp, false);
      }
      pine._push(b);
      fns.onBar({ time: b.time, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume || 0 }, ctx);
      if (deadline && (i & 255) === 0 && Date.now() > deadline) throw new Error('timeout');
    }
    if (pos) resp.pos = { openTime: pos.openTime, entry: pos.entry, side: pos.side };
    resp.drawings = pine._collect();
    // drop all-null manual lines' trailing whitespace is left to the renderer; keep plot order
    resp.order = order;
    return resp;
  }

  // ======================================================================================
  // Code helpers
  // ======================================================================================
  function codeStripFence(text) { const s = String(text == null ? '' : text); const m = s.match(/```[a-zA-Z]*[ \t]*\n([\s\S]*?)```/); return m ? m[1] : s; }
  function codeNum(v) {
    if (!isF(v)) return '—';
    const a = Math.abs(v);
    if (a >= 1000) return v.toFixed(2);
    if (a >= 1) return String(+v.toFixed(3));
    if (a === 0) return '0';
    return String(+v.toPrecision(4));
  }
  function codeErrLine(e) { const m = String((e && e.stack) || '').match(/(?:<anonymous>|Function):(\d+):\d+/); return m ? Math.max(1, +m[1] - 2) : null; }
  function codeErrText(e, lang = 'vi') { const msg = String((e && e.message) || e || 'error'); const n = codeErrLine(e); return n ? `${msg} (${lang === 'vi' ? 'dòng' : 'line'} ${n})` : msg; }
  function codeRunSummary(resp) {
    resp = resp || {}; const lines = [];
    for (const [name, d] of Object.entries(resp.declared || {})) { const pts = (d.pts || []).filter((p) => isF(+p[1])); const last = pts[pts.length - 1]; if (last) lines.push({ name, last: +last[1], t: last[0], pane: d.pane || 0 }); }
    const man = resp.manual || {};
    for (const name of (resp.order || Object.keys(man)).filter((k) => man[k])) {
      const arr = man[name]; const fin = (arr || []).filter((p) => p && !p.brk && isF(+p.value)); if (!fin.length) continue;
      const last = fin[fin.length - 1]; const cfg = (resp.manualConfig || {})[name] || {};
      lines.push({ name, last: +last.value, t: last.time, pane: cfg.pane || 0, flat: fin.every((p) => +p.value === +last.value) });
    }
    const maxT = Math.max(-Infinity, ...lines.map((l) => l.t));
    lines.forEach((l) => { l.stale = l.t < maxT; });
    const dr = resp.drawings || {}; let draws = 0; for (const k of Object.keys(dr)) draws += Array.isArray(dr[k]) ? dr[k].length : 0;
    return { lines, trades: (resp.trades || []).length + (resp.pos ? 1 : 0), draws };
  }
  function codeSummaryText(sum, L) {
    L = L || { lines: '{n} lines', pane: 'pane', draws: 'drawings', trades: 'trades' };
    const parts = sum.lines.slice(0, 8).map((l) => `${l.name}${l.pane ? ` [${L.pane} ${l.pane}]` : ''} = ${codeNum(l.last)}`);
    let s = L.lines.replace('{n}', sum.lines.length) + (parts.length ? ': ' + parts.join(' · ') : '');
    if (sum.draws) s += ` · ${sum.draws} ${L.draws}`;
    if (sum.trades) s += ` · ${sum.trades} ${L.trades}`;
    return s;
  }
  function codeLegendValue(sum, isQuant) {
    const ok = sum.lines.filter((l) => !l.flat && !l.stale).slice(0, 4);
    if (!ok.length) return isQuant ? '⚪ no pos' : '';
    return ok.map((l) => `${l.name} ${codeNum(l.last)}`).join(' · ');
  }
  const MK_SIZE = { tiny: 0.6, small: 1, normal: 1.4, large: 2, huge: 2.6, auto: 1 };
  function codeMarks(shapes, barTimes) {
    const set = new Set(barTimes); const out = [];
    for (const s of shapes || []) {
      if (!s.x || s.x.t == null || !set.has(s.x.t)) continue;
      const sh = String(s.shape || ''); const loc = String(s.location || '');
      const m = { time: s.x.t, shape: /up/i.test(sh) ? 'arrowUp' : /down/i.test(sh) ? 'arrowDown' : /square/i.test(sh) ? 'square' : 'circle', color: s.color || '#2962ff', size: MK_SIZE[s.size] || 1 };
      if (/abs/i.test(loc) && isF(+s.price)) { m.position = 'atPriceMiddle'; m.price = +s.price; }
      else if (/below/i.test(loc)) m.position = 'belowBar';
      else if (/in_?bar/i.test(loc)) m.position = 'inBar';
      else m.position = 'aboveBar';
      if (s.text) m.text = String(s.text);
      out.push(m);
    }
    return out.sort((a, b) => a.time - b.time);
  }
  function codeLineExt(L, W) {
    const ext = (L.l && L.l.extend) || L.extend || 'none'; let { x1, y1, x2, y2 } = L;
    const sl = x2 !== x1 ? (y2 - y1) / (x2 - x1) : 0;
    if (ext === 'left' || ext === 'both') { y1 = y1 + sl * (0 - x1); x1 = 0; }
    if (ext === 'right' || ext === 'both') { y2 = L.y2 + sl * (W - L.x2); x2 = W; }
    return { x1, y1, x2, y2 };
  }
  const codeDash = (style, w = 1) => (style === 'dashed' ? [6 * w, 4 * w] : style === 'dotted' ? [w, 3 * w] : []);
  function stratCodeHash(code) { const s = String(code); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i); return (h >>> 0).toString(36) + '-' + s.length.toString(36); }
  function stratParseParams(code) {
    const re = /ctx\.params(?:\.([A-Za-z_$][\w$]*)|\[\s*["']([^"']+)["']\s*\])\s*=\s*(-?\d+(?:\.\d+)?(?:e[-+]?\d+)?)\b(?!\s*[.\w])/g;
    const seen = new Map(); let m;
    while ((m = re.exec(code))) { const name = m[1] || m[2]; seen.delete(name); seen.set(name, true); }
    // keep the FIRST literal as the default but order by the last assignment (matches the reference parser)
    const first = new Map(); re.lastIndex = 0; while ((m = re.exec(code))) { const name = m[1] || m[2]; if (!first.has(name)) first.set(name, +m[3]); }
    return [...seen.keys()].map((name) => ({ name, def: first.get(name) }));
  }
  function stratInjectParams(code, ov) {
    if (!ov) return code;
    return String(code).replace(/(ctx\.params(?:\.([A-Za-z_$][\w$]*)|\[\s*["']([^"']+)["']\s*\])\s*=\s*)(-?\d+(?:\.\d+)?(?:e[-+]?\d+)?)\b(?!\s*[.\w])/g,
      (all, head, a, b, num) => { const k = a || b; return Object.prototype.hasOwnProperty.call(ov, k) && isF(+ov[k]) ? head + String(+ov[k]) : all; });
  }
  // keep only entries whose key is the hash of their code (guards a corrupted or tampered local store)
  function codeAdopt(src) { const out = {}; for (const [h, c] of Object.entries(src || {})) if (typeof c === 'string' && stratCodeHash(c) === h) out[h] = c; return out; }
  function codeRecentAdd(list, h, max = 12) { const out = (list || []).filter((x) => x !== h); out.push(h); while (out.length > max) out.shift(); return out; }
  function lruPut(store, order, code, max = 24) {
    const h = stratCodeHash(code); const o = order.filter((x) => x !== h); o.push(h); store[h] = code;
    while (o.length > max) { const ev = o.shift(); delete store[ev]; }
    return { hash: h, order: o };
  }

  // ======================================================================================
  // Strategy overlay helpers
  // ======================================================================================
  function stratSplitLines(pts, barSpacing) {
    const segs = []; let cur = []; let prevT = null;
    const flush = () => { if (cur.length) segs.push(cur); cur = []; prevT = null; };
    for (const p of pts || []) {
      if (!p || p.brk) { flush(); continue; }
      if (p.value == null || !isF(+p.value)) { flush(); continue; }
      if (prevT != null && p.time - prevT > 1.5 * barSpacing) flush();
      cur.push({ time: p.time, value: +p.value }); prevT = p.time;
    }
    flush(); return segs;
  }
  function stratFillSegs(top, bot, barSpacing) {
    const bm = new Map(); for (const p of bot || []) if (p && !p.brk && isF(+p.value)) bm.set(p.time, +p.value);
    const segs = []; let cur = []; let prevT = null;
    const flush = () => { if (cur.length > 1) segs.push(cur); cur = []; prevT = null; };
    for (const p of top || []) {
      if (!p || p.brk || !isF(+p.value)) { flush(); continue; }
      const b = bm.get(p.time); if (b == null) { flush(); continue; }
      if (prevT != null && p.time - prevT > 1.5 * barSpacing) flush();
      cur.push({ time: p.time, top: +p.value, bottom: b }); prevT = p.time;
    }
    flush(); return segs;
  }
  function stratSignalView(resp, st) {
    const mode = ['all', 'last', 'active'].includes(st && st.signalMode) ? st.signalMode : 'all';
    const trades = (resp.trades || []).slice(); const manual = resp.manual || {};
    if (mode === 'all') return { manual, trades };
    let cut;
    if (mode === 'last') {
      const N = Math.max(1, Math.min(100, (st.signalLimit | 0) || 5));
      const opens = trades.filter((t) => !t.partial && t.openTime != null).map((t) => t.openTime).sort((a, b) => a - b);
      cut = opens.length > N ? opens[opens.length - N] : -Infinity;
    } else cut = resp.pos && resp.pos.openTime != null ? resp.pos.openTime : Infinity;
    const out = {};
    if (cut === Infinity) { for (const k of Object.keys(manual)) out[k] = []; return { manual: out, trades: [] }; } for (const [k, arr] of Object.entries(manual)) out[k] = (arr || []).filter((p) => p.brk || p.time >= cut);
    return { manual: out, trades: trades.filter((t) => t.openTime >= cut) };
  }
  function stratPnlFmt(v) { const a = Math.abs(v); return a >= 1000 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : v.toFixed(2); }
  function stratExitLabel(t) { return (t.partial ? 'TP½' : 'EXIT ' + (t.side > 0 ? 'BUY' : 'SELL')) + ' ' + (t.pnl >= 0 ? '+' : '') + stratPnlFmt(t.pnl); }
  function stratText(pos, lastClose) {
    if (!pos) return '⚪ no pos';
    const pct = (lastClose - pos.entry) / pos.entry * 100 * pos.side;
    return (pos.side > 0 ? '🟢 LONG ' : '🔴 SHORT ') + (pct >= 0 ? '+' : '-') + Math.abs(pct).toFixed(2) + '%';
  }
  const tfVisMatch = (tfVis, tf, CORE) => (CORE ? CORE.tfVisible(tfVis, tf) : true);

  // ---- BackComTrader built-in strategies (our own simple rules, computed in the browser) ----
  const BUILTINS = [
    { id: 'macross', params: [{ k: 'fast', d: 20, min: 2, max: 400 }, { k: 'slow', d: 50, min: 3, max: 800 }, { k: 'atrMult', d: 2, min: 0.2, max: 20, step: 0.1 }, { k: 'rr', d: 2, min: 0.2, max: 20, step: 0.1 }] },
    { id: 'rsirev', params: [{ k: 'len', d: 14, min: 2, max: 200 }, { k: 'ob', d: 70, min: 51, max: 99 }, { k: 'os', d: 30, min: 1, max: 49 }, { k: 'atrMult', d: 1.5, min: 0.2, max: 20, step: 0.1 }, { k: 'rr', d: 2, min: 0.2, max: 20, step: 0.1 }] },
    { id: 'breakout', params: [{ k: 'len', d: 20, min: 2, max: 400 }, { k: 'atrMult', d: 2, min: 0.2, max: 20, step: 0.1 }, { k: 'rr', d: 2.5, min: 0.2, max: 20, step: 0.1 }] },
  ];
  const BUILTIN_BY_ID = Object.fromEntries(BUILTINS.map((b) => [b.id, b]));
  function builtinDefaults(id) { const b = BUILTIN_BY_ID[id]; const o = {}; if (b) b.params.forEach((p) => { o[p.k] = p.d; }); return o; }
  function simTrades(bars, sig, atr, P, resp) {
    let pos = null; const SL = [], TP = [];
    const close = (b, px) => { resp.trades.push({ openTime: pos.openTime, closeTime: b.time, entry: pos.entry, exit: px, side: pos.side, pnl: (px - pos.entry) * pos.side }); pos = null; SL.push({ brk: true }); TP.push({ brk: true }); };
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      if (pos && i > pos.i) {
        if (pos.side > 0 ? b.low <= pos.sl : b.high >= pos.sl) close(b, pos.sl);
        else if (pos.side > 0 ? b.high >= pos.tp : b.low <= pos.tp) close(b, pos.tp);
      }
      const s = sig[i];
      if (s && atr[i] != null && (!pos || pos.side !== s)) {
        if (pos) close(b, b.close);
        const risk = atr[i] * P.atrMult;
        pos = { i, openTime: b.time, entry: b.close, side: s, sl: b.close - s * risk, tp: b.close + s * risk * P.rr };
      }
      if (pos) { SL.push({ time: b.time, value: pos.sl }); TP.push({ time: b.time, value: pos.tp }); }
    }
    resp.manual.SL = SL; resp.manual.TP = TP;
    resp.manualConfig.SL = { color: '#ef5350', lineWidth: 1, lineStyle: 2, pane: 0 };
    resp.manualConfig.TP = { color: '#26a69a', lineWidth: 1, lineStyle: 2, pane: 0 };
    resp.pos = pos ? { openTime: pos.openTime, entry: pos.entry, side: pos.side } : null;
    return resp;
  }
  function builtinStrategy(id, bars, params, IND) {
    const P = Object.assign(builtinDefaults(id), params || {});
    const resp = { declared: {}, manual: {}, manualConfig: {}, fills: [], trades: [], pos: null };
    if (!bars || bars.length < 3 || !BUILTIN_BY_ID[id]) return resp;
    const c = bars.map((b) => b.close); const atr = IND.atrCalc(bars, 14);
    const pts = (arr) => arr.map((v, i) => [bars[i].time, v]).filter((p) => p[1] != null && isF(p[1]));
    const sig = new Array(bars.length).fill(0);
    if (id === 'macross') {
      const f = IND.ema(c, P.fast | 0), s = IND.ema(c, P.slow | 0);
      for (let i = 1; i < bars.length; i++) { if (f[i] == null || s[i] == null || f[i - 1] == null || s[i - 1] == null) continue; if (f[i] > s[i] && f[i - 1] <= s[i - 1]) sig[i] = 1; else if (f[i] < s[i] && f[i - 1] >= s[i - 1]) sig[i] = -1; }
      resp.declared['EMA ' + (P.fast | 0)] = { pts: pts(f), color: '#f0b90b', lineWidth: 1, pane: 0 };
      resp.declared['EMA ' + (P.slow | 0)] = { pts: pts(s), color: '#38bdf8', lineWidth: 1, pane: 0 };
    } else if (id === 'rsirev') {
      const r = IND.rsiCalc(c, P.len | 0);
      for (let i = 1; i < bars.length; i++) { if (r[i] == null || r[i - 1] == null) continue; if (r[i - 1] < P.os && r[i] >= P.os) sig[i] = 1; else if (r[i - 1] > P.ob && r[i] <= P.ob) sig[i] = -1; }
      resp.declared.RSI = { pts: pts(r), color: '#a78bfa', lineWidth: 1, pane: 1 };
      resp.declared[String(P.ob)] = { pts: pts(r.map((x) => (x == null ? null : P.ob))), color: '#8b8f98', lineWidth: 1, pane: 1 };
      resp.declared[String(P.os)] = { pts: pts(r.map((x) => (x == null ? null : P.os))), color: '#8b8f98', lineWidth: 1, pane: 1 };
    } else if (id === 'breakout') {
      const n = P.len | 0; const hi = IND.highest(bars.map((b) => b.high), n), lo = IND.lowest(bars.map((b) => b.low), n);
      for (let i = 1; i < bars.length; i++) { if (hi[i - 1] == null) continue; if (c[i] > hi[i - 1]) sig[i] = 1; else if (c[i] < lo[i - 1]) sig[i] = -1; }
      resp.declared['High ' + n] = { pts: pts(hi), color: '#26a69a', lineWidth: 1, pane: 0 };
      resp.declared['Low ' + n] = { pts: pts(lo), color: '#ef5350', lineWidth: 1, pane: 0 };
    }
    return simTrades(bars, sig, atr, P, resp);
  }

  // ---- alert price label: fixed decimals by market + magnitude, en-US grouping (context-menu labels) ----
  function alertPrec(v, src, cross) {
    const a = Math.abs(v);
    if (src === 'forex') return a >= 1000 ? 2 : a >= 50 ? 3 : 5;
    if (cross) return a >= 0.01 ? 5 : 8;
    return a >= 1000 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 5 : 8;
  }
  const isCrossPair = (sym) => /^bs:/i.test(sym || '') && !/(USDT|USDC|FDUSD|TUSD|DAI)$/i.test(sym);
  function fmtAlertPrice(v, pane) {
    const p = alertPrec(pane && pane.last != null ? pane.last : v, pane && pane.src, isCrossPair(pane && pane.sym));
    return (+v).toLocaleString('en-US', { minimumFractionDigits: p, maximumFractionDigits: p });
  }

  // ======================================================================================
  // MTF confluence (7 states) + gauge zone
  // ======================================================================================
  function mtfConfluence(codes) {
    const up = codes.filter((x) => x === 1).length, dn = codes.filter((x) => x === -1).length, sw = codes.filter((x) => x === 2).length;
    if (up === 3) return { k: 'uptrend', rule: 1 };
    if (dn === 3) return { k: 'downtrend', rule: 2 };
    if (up >= 2 && dn === 0) return { k: 'uptrend', rule: 3 };
    if (dn >= 2 && up === 0) return { k: 'downtrend', rule: 4 };
    if (sw === 3) return { k: 'sideways', rule: 5 };
    if (up > 0 && dn > 0) return { k: 'sideways', rule: 6 };
    return { k: 'sideways', rule: 7 };
  }
  function mtfZone(codes) {
    const up = codes.filter((x) => x === 1).length, dn = codes.filter((x) => x === -1).length;
    if (up === 3) return 4; if (dn === 3) return 0; if (up >= 2 && dn === 0) return 3; if (dn >= 2 && up === 0) return 1; return 2;
  }
  const mtfChip = (label, code) => `${label} ${code === 1 ? '↑' : code === -1 ? '↓' : code === 2 ? '~' : '—'}`;
  const MTF_STATE_CODE = { up: 1, down: -1, side: 2, neutral: 0 };

  // ======================================================================================
  // Economic event band
  // ======================================================================================
  const ECON_CCYS = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'NZD', 'CAD', 'CHF', 'CNY'];
  function econCcys(sym) {
    const s = String(sym || '').replace(/^[a-z]+:/i, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    const out = ['All']; const last = s.slice(-3);
    if (ECON_CCYS.includes(last)) out.push(last);
    if (s.length === 6 && ECON_CCYS.includes(s.slice(0, 3)) && !out.includes(s.slice(0, 3))) out.push(s.slice(0, 3));
    if (out.length === 1) out.push('USD');
    return out;
  }
  function econGroups(events, barTimes, tfSec, sym) {
    const ccys = econCcys(sym); const n = barTimes.length; if (!n) return [];
    const lastT = barTimes[n - 1]; const groups = new Map();
    for (const e of events || []) {
      if (e.ts == null || !ccys.includes(e.ccy)) continue;
      let l;
      if (e.ts >= lastT + tfSec) { l = (n - 1) + (e.ts - lastT) / tfSec; if (l > n - 1 + 60) continue; }
      else {
        let lo = 0, hi = n - 1, k = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (barTimes[m] <= e.ts) { k = m; lo = m + 1; } else hi = m - 1; }
        if (k < 0) continue; l = k + Math.min(0.99, (e.ts - barTimes[k]) / tfSec);
      }
      const key = Math.round(l * 4) / 4;
      let g = groups.get(key); if (!g) { g = { l: key, ccy: e.ccy, titles: [], events: [] }; groups.set(key, g); }
      g.titles.push(e.title); g.events.push(e);
    }
    return [...groups.values()].sort((a, b) => a.l - b.l);
  }
  // our economic-calendar snapshot (/{lang}/tools/economic-calendar/econcal.json) → [{ts, ccy, title, actual, forecast, previous}]
  function econFromSnapshot(snap, minImp = 'high') {
    const days = (snap && snap.data && snap.data.days) || []; const out = [];
    for (const d of days) for (const r of d.rows || []) {
      if (minImp === 'high' && r.imp !== 'high') continue;
      const ts = Date.parse(r.iso); if (!isF(ts)) continue;
      out.push({ ts: ts / 1000, ccy: r.cur || 'All', title: r.name, actual: r.actual, forecast: r.forecast, previous: r.previous });
    }
    return out.sort((a, b) => a.ts - b.ts);
  }

  // ======================================================================================
  // CVD: bucketing, candles, bar delta, trades → cumulative rows
  // ======================================================================================
  function tfParts(tf) { const m = String(tf).match(/^(\d*)([mhdwM])$/); return m ? { n: +m[1] || 1, u: m[2] } : { n: 1, u: 'h' }; }
  function ovBucket(ts, tf) {
    const { n, u } = tfParts(tf);
    if (u === 'w') { const w = 604800 * n; return Math.floor((ts - 345600) / w) * w + 345600; }
    if (u === 'M') { const d = new Date(ts * 1000); const k = Math.floor((12 * d.getUTCFullYear() + d.getUTCMonth()) / n) * n; return Date.UTC(Math.floor(k / 12), k % 12, 1) / 1000; }
    const sec = n * ({ m: 60, h: 3600, d: 86400 }[u]);
    return Math.floor(ts / sec) * sec;
  }
  function cvdCandles(rows, tf, barTimes) {
    const keep = new Set(barTimes); const map = new Map();
    for (const r of rows || []) {
      const t = r.ts != null ? r.ts : r.t; const c = r.cum != null ? r.cum : r.c; if (!isF(+c)) continue;
      const b = ovBucket(t, tf); let o = map.get(b);
      if (!o) { o = { time: b, open: +c, high: +c, low: +c, close: +c }; map.set(b, o); } else { o.high = Math.max(o.high, +c); o.low = Math.min(o.low, +c); o.close = +c; }
    }
    return [...map.values()].filter((o) => keep.has(o.time)).sort((a, b) => a.time - b.time);
  }
  function deltaFlow(rows, tf, barTimes) {
    const sorted = (rows || []).map((r) => ({ t: r.t != null ? r.t : r.ts, c: r.c != null ? r.c : r.cum })).filter((r) => isF(+r.c)).sort((a, b) => a.t - b.t);
    const lastIn = new Map(); for (const r of sorted) lastIn.set(ovBucket(r.t, tf), r);
    const delta = barTimes.map((bt) => {
      const inBar = lastIn.get(bt); if (!inBar) return null;
      let prev = null; for (const r of sorted) { if (ovBucket(r.t, tf) < bt) prev = r; else break; }
      return prev ? Math.round((inBar.c - prev.c) * 1e4) / 1e4 : null;
    });
    return { delta, avail: true };
  }
  // per-bar taker split (quote volume, taker-buy quote volume) → cumulative CVD candles in $M aligned to bar times
  function cvdFromTaker(rows) {
    let cum = 0; const out = [];
    for (const r of rows) { const d = (2 * r.tbq - r.qv) / 1e6; const open = cum; cum += d; out.push({ time: r.time, open, high: Math.max(open, cum, r.hiCum != null ? r.hiCum : -Infinity), low: Math.min(open, cum, r.loCum != null ? r.loCum : Infinity), close: cum, delta: d }); }
    return out;
  }
  // aggTrades ({p, q, m(isBuyerMaker), T}) → per-trade signed $ delta path within one bar (returns {delta, hi, lo})
  function tradePath(trades) { let d = 0, hi = 0, lo = 0; for (const t of trades) { d += (t.m ? -1 : 1) * (+t.p) * (+t.q) / 1e6; if (d > hi) hi = d; if (d < lo) lo = d; } return { delta: d, hi, lo }; }

  // ======================================================================================
  // Snapshot helpers
  // ======================================================================================
  const shotHeaderH = (h) => Math.max(44, Math.round(0.05 * h));
  function shotName(o) { return o.mode === 'grid' ? `multichart-${o.panes}panes.png` : `${String(o.sym).replace(/[^A-Za-z0-9._-]/g, '')}-${o.tf}.png`; }

  // ======================================================================================
  // Forex session hours (week opens Sun 17:00 New York, closes Fri 17:00 New York; daily roll 17:00 NY)
  // ======================================================================================
  function nyOffsetMin(sec) {
    const y = new Date(sec * 1000).getUTCFullYear();
    const dow1 = (m) => new Date(Date.UTC(y, m, 1)).getUTCDay();
    const start = Date.UTC(y, 2, 1 + ((7 - dow1(2)) % 7) + 7, 7) / 1000;   // 2nd Sunday of March, 02:00 EST
    const end = Date.UTC(y, 10, 1 + ((7 - dow1(10)) % 7), 6) / 1000;       // 1st Sunday of November, 02:00 EDT
    return sec >= start && sec < end ? -240 : -300;
  }
  function nyParts(sec) { const loc = sec + nyOffsetMin(sec) * 60; const d = new Date(loc * 1000); return { dow: d.getUTCDay(), mins: d.getUTCHours() * 60 + d.getUTCMinutes(), loc }; }
  function fxOpen(sec) { const { dow, mins } = nyParts(sec); if (dow === 6) return false; if (dow === 5 && mins >= 1020) return false; if (dow === 0 && mins < 1020) return false; return true; }
  function ny17After(sec) {
    const { loc } = nyParts(sec); const day0 = Math.floor(loc / 86400) * 86400;
    for (let k = 0; k < 9; k++) { const localT = day0 + k * 86400 + 61200; let utc = localT - nyOffsetMin(localT + 300 * 60) * 60; utc = localT - nyOffsetMin(utc) * 60; if (utc > sec) return utc; }
    return sec + 86400;
  }
  function fxNextChange(sec) {
    const open = fxOpen(sec); let t = ny17After(sec);
    for (let k = 0; k < 9; k++) { if (fxOpen(t + 1) !== open) return t; t = ny17After(t + 1); }
    return t;
  }
  function sessionLive(kind, sec, CORE) { return kind === 'fx' ? fxOpen(sec) : CORE ? CORE.marketLive(kind, sec) : true; }
  // seconds left in the bar: daily+ forex bars roll at 17:00 New York; intraday bars use the UTC grid
  function fxCountdown(tfSec, sec) {
    if (tfSec >= 604800) { let t = ny17After(sec); for (let k = 0; k < 8 && nyParts(t).dow !== 5; k++) t = ny17After(t + 1); return Math.max(0, Math.round(t - sec)); }
    if (tfSec >= 86400) return Math.max(0, Math.round(ny17After(sec) - sec));
    return Math.max(0, Math.round(Math.floor(sec / tfSec) * tfSec + tfSec - sec));
  }

  // ======================================================================================
  // Share links (one-shot params: inds, cs, draws)
  // ======================================================================================
  function b64urlEnc(str) {
    const bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(str) : Buffer.from(str, 'utf8');
    let bin = ''; bytes.forEach((b) => { bin += String.fromCharCode(b); });
    const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bin, 'binary').toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDec(s) {
    const b64 = String(s).replace(/-/g, '+').replace(/_/g, '/'); const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = typeof atob === 'function' ? atob(pad) : Buffer.from(pad, 'base64').toString('binary');
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return typeof TextDecoder !== 'undefined' ? new TextDecoder().decode(bytes) : Buffer.from(bytes).toString('utf8');
  }
  // custom code in the URL hash: #code=<base64(UTF-8)> (also accepts #strat= links); malformed escapes throw URIError
  function codeFromHash(hash) { const m = String(hash || '').match(/^#(?:strat|code)=(.+)$/); if (!m) return null; return decodeURIComponent(escape(atob(decodeURIComponent(m[1])))); }
  function codeToHash(code) { return '#code=' + encodeURIComponent(btoa(unescape(encodeURIComponent(String(code))))); }
  function shareEncode(o) {
    const q = new URLSearchParams();
    if (o.sym) q.set('sym', o.sym); if (o.tf) q.set('tf', o.tf); if (o.cs && o.cs !== 'candles') q.set('cs', o.cs);
    if (o.inds && o.inds.length) q.set('inds', b64urlEnc(JSON.stringify(o.inds.map((x) => (x.p && Object.keys(x.p).length ? [x.id, x.p] : [x.id])))));
    if (o.draws && o.draws.length) q.set('draws', b64urlEnc(JSON.stringify(o.draws.map((d) => ({ t: d.type, p: d.pts.map((p) => [p.t, p.p]), s: d.style, x: d.text || undefined })))));
    return q.toString();
  }
  // ---- ?chart2= whole-state blob (reference hub format): lz-string "EncodedURIComponent" or raw JSON starting with "{" ----
  // LZ-based compression (lz-string 1.5 format, MIT, re-implemented): 6 bits per URI-safe character.
  const LZ_KEY = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-$';
  function lzCompress(src, bits, toChar) {
    if (src == null) return '';
    const dict = new Map(), create = new Set(); let w = '', size = 3, enlarge = 2, nb = 2; const out = []; let val = 0, pos = 0;
    const put = (v, n) => { for (let i = 0; i < n; i++) { val = (val << 1) | (v & 1); if (pos === bits - 1) { pos = 0; out.push(toChar(val)); val = 0; } else pos++; v >>= 1; } };
    const grow = () => { if (--enlarge === 0) { enlarge = 2 ** nb; nb++; } };
    const emit = () => {
      if (create.has(w)) { const cc = w.charCodeAt(0); if (cc < 256) { put(0, nb); put(cc, 8); } else { put(1, nb); put(cc, 16); } grow(); create.delete(w); }
      else put(dict.get(w), nb);
      grow();
    };
    for (let k = 0; k < src.length; k++) {
      const c = src.charAt(k); if (!dict.has(c)) { dict.set(c, size++); create.add(c); }
      const wc = w + c; if (dict.has(wc)) { w = wc; continue; }
      emit(); dict.set(wc, size++); w = c;
    }
    if (w !== '') emit();
    put(2, nb);
    for (;;) { val <<= 1; if (pos === bits - 1) { out.push(toChar(val)); break; } pos++; }
    return out.join('');
  }
  function lzDecompress(length, reset, next) {
    const dict = [0, 1, 2]; let enlarge = 4, size = 4, nb = 3, w, entry, c; const res = [];
    const d = { val: next(0), pos: reset, idx: 1 };
    const read = (n) => { let b = 0, p = 1; const max = 2 ** n; while (p !== max) { const r = d.val & d.pos; d.pos >>= 1; if (d.pos === 0) { d.pos = reset; d.val = next(d.idx++); } b |= (r > 0 ? 1 : 0) * p; p <<= 1; } return b; };
    const first = read(2);
    if (first === 0) c = String.fromCharCode(read(8)); else if (first === 1) c = String.fromCharCode(read(16)); else return '';
    dict[3] = c; w = c; res.push(c);
    for (;;) {
      if (d.idx > length) return '';
      c = read(nb);
      if (c === 0 || c === 1) { dict[size++] = String.fromCharCode(read(c === 0 ? 8 : 16)); c = size - 1; enlarge--; }
      else if (c === 2) return res.join('');
      if (enlarge === 0) { enlarge = 2 ** nb; nb++; }
      if (dict[c]) entry = dict[c]; else if (c === size) entry = w + w.charAt(0); else return null;
      res.push(entry); dict[size++] = w + entry.charAt(0); enlarge--; w = entry;
      if (enlarge === 0) { enlarge = 2 ** nb; nb++; }
    }
  }
  const lzToUri = (s) => (s == null ? '' : lzCompress(String(s), 6, (a) => LZ_KEY.charAt(a)));
  function lzFromUri(s) { if (s == null) return ''; if (s === '') return null; s = String(s).replace(/ /g, '+'); return lzDecompress(s.length, 32, (i) => LZ_KEY.indexOf(s.charAt(i))); }
  // returns the decoded state only when it looks like a chart state ({tpl, cells[]}); anything else → null
  function chart2Decode(v) {
    if (!v) return null; let o = null;
    try { o = String(v).charAt(0) === '{' ? JSON.parse(v) : JSON.parse(lzFromUri(v) || 'null'); } catch (e) { return null; }
    return o && typeof o === 'object' && o.tpl && Array.isArray(o.cells) ? o : null;
  }
  const chart2Encode = (state) => lzToUri(JSON.stringify(state));
  function shareDecode(query) {
    const q = new URLSearchParams(String(query || '').replace(/^\?/, '')); const out = {};
    if (q.get('cs')) out.cs = q.get('cs');
    try { if (q.get('inds')) out.inds = JSON.parse(b64urlDec(q.get('inds'))).filter(Array.isArray).map((a) => ({ id: String(a[0]), p: a[1] && typeof a[1] === 'object' ? a[1] : {} })); } catch (e) { out.indsError = true; }
    try { if (q.get('draws')) out.draws = JSON.parse(b64urlDec(q.get('draws'))).filter((d) => d && d.t && Array.isArray(d.p)).map((d) => ({ type: String(d.t), pts: d.p.map((p) => ({ t: +p[0], p: +p[1] })), style: d.s || {}, text: d.x })); } catch (e) { out.drawsError = true; }
    return out;
  }

  return {
    COLORS, colorOf, rgbaOf, makePine, runProgram, makeTa, aggregateHtf,
    codeStripFence, codeNum, codeErrLine, codeErrText, codeRunSummary, codeSummaryText, codeLegendValue, codeMarks, codeLineExt, codeDash, CODE_FS: { tiny: 9, small: 10, normal: 11, large: 13, huge: 16, auto: 11 },
    stratCodeHash, stratParseParams, stratInjectParams, codeRecentAdd, lruPut, codeAdopt,
    fmtAlertPrice, alertPrec, stratSplitLines, stratFillSegs, stratSignalView, stratPnlFmt, stratExitLabel, stratText, tfVisMatch, BUILTINS, BUILTIN_BY_ID, builtinDefaults, builtinStrategy,
    mtfConfluence, mtfZone, mtfChip, MTF_STATE_CODE, econCcys, econGroups, econFromSnapshot, ovBucket, cvdCandles, deltaFlow, cvdFromTaker, tradePath,
    shotHeaderH, shotName, nyOffsetMin, fxOpen, ny17After, fxNextChange, sessionLive, fxCountdown, b64urlEnc, b64urlDec, shareEncode, shareDecode, codeFromHash, codeToHash, lzToUri, lzFromUri, chart2Decode, chart2Encode,
  };
});
