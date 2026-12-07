/* BackComTrader chart — drawing tools on a canvas overlay above pane 0 of a lightweight-charts chart.
 * Points are stored as {t: unix seconds, p: price} so drawings survive timeframe changes; they snap to bar centres.
 * Every tool turns its points into a list of primitives (line / poly / rect / ellipse / label / glyph) that are both
 * drawn and hit-tested, so selection and dragging behave the same for all ~40 tools.
 *
 * Event model: the overlay canvas never takes pointer events. A capture-phase pointerdown listener on the chart
 * container decides whether a gesture belongs to a drawing (create / select / drag / alert line). If so, the matching
 * mousedown/touchstart is stopped before lightweight-charts sees it, so the chart doesn't pan; elsewhere pan, zoom
 * and the crosshair keep working.
 */
(function () {
  'use strict';
  const CORE = window.BCChartCore;
  const FIB = CORE.FIB_LEVELS, FIB_EXT = CORE.FIB_EXT_LEVELS, FIB_FAN = CORE.FIB_FAN_LEVELS, FIB_TIME = CORE.FIB_TIME;

  // n: points to place (Infinity = path, 'free' = brush). g: rail group.
  const TOOLS = {
    cursor: { n: 0, g: 'cursor' },
    tline: { n: 2, g: 'lines' }, ray: { n: 2, g: 'lines' }, extline: { n: 2, g: 'lines' }, hray: { n: 1, g: 'lines' }, hline: { n: 1, g: 'lines' },
    vline: { n: 1, g: 'lines' }, crossline: { n: 1, g: 'lines' }, arrow: { n: 2, g: 'lines' }, infoline: { n: 2, g: 'lines' }, channel: { n: 3, g: 'lines' },
    linreg: { n: 2, g: 'lines' }, avwap: { n: 1, g: 'lines' }, path: { n: Infinity, g: 'lines' },
    rect: { n: 2, g: 'shapes' }, ellipse: { n: 2, g: 'shapes' }, triangle: { n: 3, g: 'shapes' }, range: { n: 2, g: 'shapes' },
    arrowup: { n: 1, g: 'shapes' }, arrowdown: { n: 1, g: 'shapes' },
    fib: { n: 2, g: 'fib' }, fibext: { n: 3, g: 'fib' }, fibfan: { n: 2, g: 'fib' }, fibtime: { n: 2, g: 'fib' }, fibchannel: { n: 3, g: 'fib' },
    pitchfork: { n: 3, g: 'fork' }, schiff: { n: 3, g: 'fork', as: 'pitchfork', variant: 'schiff' }, modschiff: { n: 3, g: 'fork', as: 'pitchfork', variant: 'modschiff' }, insidefork: { n: 3, g: 'fork', as: 'pitchfork', variant: 'inside' },
    gannfan: { n: 2, g: 'gann' }, gannbox: { n: 2, g: 'gann' },
    xabcd: { n: 5, g: 'patterns' }, abcd: { n: 4, g: 'patterns' }, hns: { n: 5, g: 'patterns' }, elliott: { n: 6, g: 'patterns' }, elliottabc: { n: 4, g: 'patterns' },
    text: { n: 1, g: 'text' }, callout: { n: 2, g: 'text' }, pricelabel: { n: 1, g: 'text' },
    brush: { n: 'free', g: 'brush' }, vprofile: { n: 2, g: 'vprofile' }, long: { n: 2, g: 'position' }, short: { n: 2, g: 'position' },
    measure: { n: 2, g: 'measure' }, alert: { n: 1, g: 'alert' },
  };
  const SWATCHES = ['--color-accent', '--color-nav', '--color-info', '--color-mark', '--color-warn', '--color-down', '--color-violet', '--color-ink'];
  const DEF_COLOR = { hline: '--color-nav', hray: '--color-nav', fib: '--color-ink-4', fibext: '--color-ink-4', fibchannel: '--color-ink-4', fibtime: '--color-ink-4', fibfan: '--color-ink-4', text: '--color-ink', callout: '--color-info', pricelabel: '--color-info', avwap: '--color-violet', vprofile: '--color-info', gannbox: '--color-warn', gannfan: '--color-warn', pitchfork: '--color-info', xabcd: '--color-info', abcd: '--color-info', hns: '--color-warn', elliott: '--color-nav', elliottabc: '--color-nav', arrowup: '--color-up', arrowdown: '--color-down', linreg: '--color-info', channel: '--color-info' };
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  let CLIP = null; // shared across panes

  const FIB_TONES = ['--color-ink-4', '--color-down', '--color-warn', '--color-mark', '--color-accent', '--color-nav', '--color-info', '--color-violet', '--color-alert'];
  function distSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
    let t = L ? ((px - x1) * dx + (py - y1) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  function inPoly(x, y, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y || 1e-9) + a.x) c = !c; } return c; }

  function create(o) {
    // o: { chart, container, series(), bars(), tfSec(), fmt(price), fmtTime(t), theme(), t(key), promptText(init)->Promise,
    //      onChange(list), onTool(tool), onSelect(d), onEdit(d), onContext(d,x,y), onPaneContext({price, alert, x, y}), toast(msg), defaults(type)->style,
    //      alerts()->[{id,price,cond,note}], alertsHidden(), alertsLocked(), onAlertMove(id,price), onAlertEdit(id), onAlertCreate(price) }
    const canvas = document.createElement('canvas');
    canvas.className = 'ch-draw-canvas';
    o.container.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const tb = document.createElement('div');
    tb.className = 'ch-dtb'; tb.hidden = true;
    o.container.appendChild(tb);

    let list = [], tool = 'cursor', sel = null, hover = null, pending = null, measure = null, brushOn = false;
    let touchK = 1, guide = null; // touch: bigger hit radius + handles, crosshair guide on the point being dragged
    let drag = null, magnet = false, hidden = false, locked = false, consumed = false, sig = '', ctrl = false;
    let undo = [], redo = [], W = 0, H = 0, dpr = 1, map = null, version = 0, cycleAt = null, lastTap = 0, alertDrag = null, alive = true;
    const bump = () => { version++; };

    // ---------- coordinate mapping ----------
    function computeMap() {
      const ts = o.chart.timeScale(); const s = o.series();
      if (!s) return null;
      const xa = ts.logicalToCoordinate(0), xb = ts.logicalToCoordinate(1000);
      if (xa == null || xb == null) return null;
      return { xa, sp: (xb - xa) / 1000, s };
    }
    const lx = (l) => map.xa + l * map.sp;
    const xl = (x) => (x - map.xa) / map.sp;
    const py = (p) => { const y = map.s.priceToCoordinate(p); return y == null ? NaN : y; };
    const yp = (y) => map.s.coordinateToPrice(y);
    function tToL(t) {
      const b = o.bars(), n = b.length, sec = o.tfSec();
      if (!n) return 0;
      if (t <= b[0].time) return (t - b[0].time) / sec;
      if (t >= b[n - 1].time) return n - 1 + (t - b[n - 1].time) / sec;
      let lo = 0, hi = n - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (b[m].time <= t) lo = m; else hi = m; }
      return lo + (t - b[lo].time) / ((b[hi].time - b[lo].time) || 1);
    }
    function lToT(l) {
      const b = o.bars(), n = b.length, sec = o.tfSec();
      if (!n) return 0;
      if (l <= 0) return b[0].time + l * sec;
      if (l >= n - 1) return b[n - 1].time + (l - (n - 1)) * sec;
      const i = Math.floor(l), f = l - i;
      return b[i].time + f * (b[i + 1].time - b[i].time);
    }
    const ptX = (pt) => lx(tToL(pt.t));
    function toPoint(x, y, snapBar = true) {
      let l = xl(x); if (snapBar) l = Math.round(l);
      let p = yp(y);
      if (magnet !== ctrl) {
        const b = o.bars()[Math.round(l)];
        if (b) {
          let best = p, bd = Infinity;
          for (const v of [b.open, b.high, b.low, b.close]) { const d = Math.abs(py(v) - y); if (d < bd) { bd = d; best = v; } }
          if (bd < 40) p = best;
        }
      }
      return { t: lToT(l), p };
    }
    const barIndex = (t) => Math.max(0, Math.min(o.bars().length - 1, Math.round(tToL(t))));

    // ---------- primitives per tool ----------
    const col = (v) => (v && String(v).startsWith('--') ? o.theme().css(v) : v);
    function alpha(c, a) {
      c = col(c) || '#888888';
      if (c.startsWith('#')) { let h = c.slice(1); if (h.length === 3) h = h.split('').map((x) => x + x).join(''); return '#' + h.slice(0, 6) + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0'); }
      const m = c.match(/[\d.]+/g); return m ? `rgba(${m[0]},${m[1]},${m[2]},${a})` : c;
    }
    function far(a, b) { const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy); if (!L) return b; const k = (W + H) * 4 / L; return { x: a.x + dx * k, y: a.y + dy * k }; }
    const dashOf = (s) => (s === 'dashed' ? [7, 5] : s === 'dotted' ? [2, 4] : null);
    function fmtDelta(p0, p1, t0, t1) {
      const dp = p1 - p0, pct = p0 ? dp / p0 * 100 : 0;
      const bars = Math.round(tToL(t1) - tToL(t0));
      return [`${dp >= 0 ? '+' : ''}${o.fmt(dp)} (${pct >= 0 ? '+' : ''}${pct.toFixed(Math.abs(p0) < 10 ? 4 : 2)}%)`, `${bars} ${o.t('bars')} · ${CORE.fmtDur(Math.abs(t1 - t0))}`];
    }
    function shapes(d) {
      const th = o.theme(); const c = col(d.style.color) || th.accent; const w = d.style.width || 2; const dash = dashOf(d.style.dash);
      const P = d.pts.map((pt) => ({ x: ptX(pt), y: py(pt.p) }));
      const [a, b, cc] = P; const out = [];
      const L = (p, q, extra) => out.push(Object.assign({ k: 'line', a: p, b: q, c, w, dash }, extra || {}));
      const lab = (x, y, text, extra) => out.push(Object.assign({ k: 'label', x, y, text, bg: c, fg: th.onAccent(c), align: 'left' }, extra || {}));
      const fill = d.style.fill !== false;
      switch (d.type) {
        case 'tline': { let p = a, q = b; if (d.style.extL) p = far(b, a); if (d.style.extR) q = far(a, b); L(p, q); if (d.style.info) lab(b.x + 6, b.y - 10, fmtDelta(d.pts[0].p, d.pts[1].p, d.pts[0].t, d.pts[1].t), { bg: th.surface, fg: th.ink }); break; }
        case 'ray': L(a, far(a, b)); break;
        case 'extline': L(far(b, a), far(a, b)); break;
        case 'hray': L(a, { x: W + 10, y: a.y }); lab(W - 2, a.y - 10, o.fmt(d.pts[0].p), { align: 'right' }); break;
        case 'hline': L({ x: -10, y: a.y }, { x: W + 10, y: a.y }, { w: d === sel ? Math.min(4, w + 2) : w }); lab(W - 2, a.y - 10, o.fmt(d.pts[0].p), { align: 'right' }); if (d.text) lab(8, a.y - 22, d.text, { bg: 'transparent', fg: c }); break;
        case 'vline': L({ x: a.x, y: -10 }, { x: a.x, y: H + 10 }); lab(a.x, H - 22, o.fmtTime(d.pts[0].t), { align: 'center' }); break;
        case 'crossline': L({ x: -10, y: a.y }, { x: W + 10, y: a.y }); L({ x: a.x, y: -10 }, { x: a.x, y: H + 10 }); lab(W - 2, a.y - 10, o.fmt(d.pts[0].p), { align: 'right' }); lab(a.x, H - 22, o.fmtTime(d.pts[0].t), { align: 'center' }); break;
        case 'arrow': L(a, b, { arrow: true }); break;
        case 'infoline': {
          L(a, b);
          const ang = Math.atan2(-(b.y - a.y), b.x - a.x) * 180 / Math.PI;
          lab(b.x + 8, b.y - 8, fmtDelta(d.pts[0].p, d.pts[1].p, d.pts[0].t, d.pts[1].t).concat(`${ang.toFixed(1)}°`), { bg: th.surface, fg: th.ink }); break;
        }
        case 'path': for (let i = 1; i < P.length; i++) L(P[i - 1], P[i], { arrow: i === P.length - 1 && d.style.arrow }); break;
        case 'brush': out.push({ k: 'poly', pts: P, c, w, closed: false, smooth: true }); break;
        case 'channel': {
          if (!cc) { L(a, b); break; }
          const yOn = (x) => a.y + (b.y - a.y) * (x - a.x) / ((b.x - a.x) || 1e-9); const dy = cc.y - yOn(cc.x);
          const a2 = { x: a.x, y: a.y + dy }, b2 = { x: b.x, y: b.y + dy };
          const e1 = d.style.extR ? far(a, b) : b, e2 = d.style.extR ? far(a2, b2) : b2;
          if (fill) out.push({ k: 'poly', pts: [a, e1, e2, a2], c, w: 0, fill: alpha(c, 0.08), closed: true });
          L(a, e1); L(a2, e2); L({ x: a.x, y: a.y + dy / 2 }, d.style.extR ? far({ x: a.x, y: a.y + dy / 2 }, { x: b.x, y: b.y + dy / 2 }) : { x: b.x, y: b.y + dy / 2 }, { w: 1, dash: [5, 5] }); break;
        }
        case 'linreg': {
          const bars = o.bars(); let i1 = barIndex(d.pts[0].t), i2 = barIndex(d.pts[1].t); if (i1 > i2) { const x = i1; i1 = i2; i2 = x; }
          const n = i2 - i1 + 1; if (n < 2) { L(a, b); break; }
          let sx = 0, sy = 0, sxy = 0, sxx = 0; for (let k = 0; k < n; k++) { const y = bars[i1 + k].close; sx += k; sy += y; sxy += k * y; sxx += k * k; }
          const sl = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), ic = (sy - sl * sx) / n; let sd = 0; for (let k = 0; k < n; k++) sd += (bars[i1 + k].close - (ic + sl * k)) ** 2; sd = Math.sqrt(sd / n);
          const dev = d.style.dev || 2; const mk = (off) => [{ x: lx(i1), y: py(ic + off) }, { x: lx(i2), y: py(ic + sl * (n - 1) + off) }];
          const [m1, m2] = mk(0), [u1, u2] = mk(dev * sd), [l1, l2] = mk(-dev * sd);
          if (fill) out.push({ k: 'poly', pts: [u1, u2, l2, l1], c, w: 0, fill: alpha(c, 0.07), closed: true });
          L(m1, m2, { dash: [6, 4] }); L(u1, u2, { w: 1 }); L(l1, l2, { w: 1 }); break;
        }
        case 'avwap': {
          const bars = o.bars(); const i0 = barIndex(d.pts[0].t); const pts = []; let pv = 0, vv = 0;
          for (let i = i0; i < bars.length; i++) { const x = bars[i]; const tp = (x.high + x.low + x.close) / 3; pv += tp * (x.volume || 0); vv += x.volume || 0; pts.push({ x: lx(i), y: py(vv ? pv / vv : tp) }); }
          if (pts.length) { out.push({ k: 'poly', pts, c, w, closed: false }); lab(pts[pts.length - 1].x + 6, pts[pts.length - 1].y - 10, 'AVWAP', { bg: th.surface, fg: c }); }
          out.push({ k: 'glyph', x: a.x, y: a.y, shape: 'dot', c, size: 5 }); break;
        }
        case 'rect': { const x1 = Math.min(a.x, b.x), y1 = Math.min(a.y, b.y); out.push({ k: 'rect', x1, y1, x2: d.style.extR ? W + 10 : Math.max(a.x, b.x), y2: Math.max(a.y, b.y), c, w, dash, fill: fill ? alpha(c, 0.14) : null }); if (d.text) lab(x1 + 4, y1 + 4, d.text, { bg: 'transparent', fg: c }); break; }
        case 'ellipse': out.push({ k: 'ell', cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, rx: Math.abs(b.x - a.x) / 2, ry: Math.abs(b.y - a.y) / 2, c, w, dash, fill: fill ? alpha(c, 0.12) : null }); break;
        case 'triangle': out.push({ k: 'poly', pts: P, c, w, dash, closed: P.length === 3, fill: fill && P.length === 3 ? alpha(c, 0.12) : null }); break;
        case 'range': {
          const up = d.pts[1].p >= d.pts[0].p; const mc = up ? th.info : th.down;
          const x1 = Math.min(a.x, b.x), y1 = Math.min(a.y, b.y), x2 = Math.max(a.x, b.x), y2 = Math.max(a.y, b.y);
          out.push({ k: 'rect', x1, y1, x2, y2, c: mc, w: 1, fill: alpha(mc, 0.14) });
          L({ x: (x1 + x2) / 2, y: a.y }, { x: (x1 + x2) / 2, y: b.y }, { c: mc, w: 1, arrow: true }); L({ x: a.x, y: (y1 + y2) / 2 }, { x: b.x, y: (y1 + y2) / 2 }, { c: mc, w: 1, arrow: true });
          const bars = o.bars(); let i1 = barIndex(d.pts[0].t), i2 = barIndex(d.pts[1].t); if (i1 > i2) { const x = i1; i1 = i2; i2 = x; } let vol = 0; for (let i = i1; i <= i2; i++) vol += (bars[i] && bars[i].volume) || 0;
          lab((x1 + x2) / 2, up ? y1 - 58 : y2 + 6, fmtDelta(d.pts[0].p, d.pts[1].p, d.pts[0].t, d.pts[1].t).concat(`Vol ${CORE.fmtVol(vol)}`), { bg: mc, fg: '#ffffff', align: 'center' }); break;
        }
        case 'arrowup': case 'arrowdown': out.push({ k: 'glyph', x: a.x, y: a.y, shape: d.type === 'arrowup' ? 'up' : 'down', c, size: 9 + w * 2 }); if (d.text) lab(a.x, d.type === 'arrowup' ? a.y + 22 : a.y - 40, d.text, { align: 'center', bg: 'transparent', fg: c }); break;
        case 'fib': {
          const x1 = Math.min(a.x, b.x), x2 = d.style.extR ? W + 10 : Math.max(a.x, b.x);
          const p0 = d.pts[0].p, p1 = d.pts[1].p; const tones = fibTones(th);
          const lv = levelsOf(d, FIB, tones, th).filter((l) => !l.off);
          const ys = lv.map((l) => py(p1 + (p0 - p1) * l.v));
          if (fill) for (let i = 0; i < lv.length - 1; i++) out.push({ k: 'rect', x1, y1: Math.min(ys[i], ys[i + 1]), x2, y2: Math.max(ys[i], ys[i + 1]), c: 'transparent', w: 0, fill: alpha(lv[i + 1].c, 0.07), nohit: true });
          lv.forEach((l, i) => { L({ x: x1, y: ys[i] }, { x: x2, y: ys[i] }, { c: l.c, w: 1 }); out.push({ k: 'text', x: x1 + 4, y: ys[i] - 2, text: `${l.v} (${o.fmt(p1 + (p0 - p1) * l.v)})`, c: l.c, lvl: l.i }); });
          L(a, b, { c: alpha(c, 0.6), w: 1, dash: [4, 4] }); break;
        }
        case 'fibext': {
          if (!cc) { L(a, b, { dash: [4, 4], w: 1 }); break; }
          const tones = fibTones(th); const dp = d.pts[1].p - d.pts[0].p; const x1 = cc.x, x2 = d.style.extR ? W + 10 : cc.x + Math.max(60, Math.abs(b.x - a.x));
          L(a, b, { dash: [4, 4], w: 1, c: alpha(c, 0.7) }); L(b, cc, { dash: [4, 4], w: 1, c: alpha(c, 0.7) });
          levelsOf(d, FIB_EXT, tones, th).filter((l) => !l.off).forEach((l) => { const p = d.pts[2].p + dp * l.v; const y = py(p); L({ x: x1, y }, { x: x2, y }, { c: l.c, w: 1 }); out.push({ k: 'text', x: x1 + 4, y: y - 2, text: `${l.v} (${o.fmt(p)})`, c: l.c, lvl: l.i }); });
          break;
        }
        case 'fibfan': {
          const tones = fibTones(th); L(a, far(a, b), { w: 1 });
          FIB_FAN.forEach((l, i) => { const q = { x: b.x, y: b.y + (a.y - b.y) * l }; L(a, far(a, q), { c: tones[(i + 1) % tones.length], w: 1 }); out.push({ k: 'text', x: b.x + 4, y: q.y - 2, text: String(l), c: tones[(i + 1) % tones.length] }); });
          L({ x: b.x, y: a.y }, { x: b.x, y: b.y }, { w: 1, dash: [3, 4], c: alpha(c, 0.6) }); break;
        }
        case 'fibtime': {
          const tones = fibTones(th); const l0 = tToL(d.pts[0].t), unit = tToL(d.pts[1].t) - l0;
          FIB_TIME.forEach((n, i) => { const x = lx(l0 + unit * n); L({ x, y: -10 }, { x, y: H + 10 }, { c: tones[i % tones.length], w: 1 }); out.push({ k: 'text', x: x + 3, y: 14, text: String(n), c: tones[i % tones.length] }); });
          L(a, b, { w: 1, dash: [4, 4], c: alpha(c, 0.6) }); break;
        }
        case 'fibchannel': {
          if (!cc) { L(a, b); break; }
          const tones = fibTones(th); const yOn = (x) => a.y + (b.y - a.y) * (x - a.x) / ((b.x - a.x) || 1e-9); const dy = cc.y - yOn(cc.x);
          [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618].forEach((l, i) => { const p = { x: a.x, y: a.y + dy * l }, q = { x: b.x, y: b.y + dy * l }; L(p, d.style.extR === false ? q : far(p, q), { c: tones[i % tones.length], w: 1 }); out.push({ k: 'text', x: a.x + 4, y: p.y - 2, text: String(l), c: tones[i % tones.length] }); });
          break;
        }
        case 'pitchfork': {
          if (!cc) { L(a, b); break; }
          const v = d.style.variant || 'andrews';
          const M = { x: (b.x + cc.x) / 2, y: (b.y + cc.y) / 2 };
          let O = a;
          if (v === 'schiff') O = { x: a.x, y: (a.y + b.y) / 2 };
          else if (v === 'modschiff') O = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          else if (v === 'inside') O = { x: (a.x + M.x) / 2, y: (a.y + M.y) / 2 };
          const vx = M.x - O.x, vy = M.y - O.y, k = (W + H) * 4 / (Math.hypot(vx, vy) || 1);
          const ext = (p) => ({ x: p.x + vx * k, y: p.y + vy * k });
          if (fill) out.push({ k: 'poly', pts: [b, ext(b), ext(cc), cc], c, w: 0, fill: alpha(c, 0.07), closed: true });
          L(O, ext(O)); L(b, ext(b)); L(cc, ext(cc)); L(b, cc, { w: 1, dash: [4, 4] });
          if (v !== 'andrews') L(a, O, { w: 1, dash: [3, 4] });
          const h1 = { x: (M.x + b.x) / 2, y: (M.y + b.y) / 2 }, h2 = { x: (M.x + cc.x) / 2, y: (M.y + cc.y) / 2 };
          L(h1, ext(h1), { w: 1, dash: [2, 4], c: alpha(c, 0.7) }); L(h2, ext(h2), { w: 1, dash: [2, 4], c: alpha(c, 0.7) });
          break;
        }
        case 'gannfan': {
          const dx = b.x - a.x, dy = b.y - a.y;
          CORE.GANN_FAN.forEach(([pp, tt]) => { const q = { x: a.x + dx, y: a.y + dy * pp / tt }; const one = pp === tt; L(a, far(a, q), { w: one ? w : 1, c: one ? c : alpha(c, 0.75) }); const e = { x: a.x + dx * 1.15, y: a.y + dy * pp / tt * 1.15 }; out.push({ k: 'text', x: e.x + 3, y: e.y, text: `${pp}x${tt}`, c }); });
          break;
        }
        case 'gannbox': {
          const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
          out.push({ k: 'rect', x1, y1, x2, y2, c, w: 1, fill: fill ? alpha(c, 0.05) : null });
          CORE.GANN_BOX.forEach((l) => { const x = x1 + (x2 - x1) * l, y = y1 + (y2 - y1) * l; L({ x, y: y1 }, { x, y: y2 }, { w: 1, dash: [3, 4], c: alpha(c, 0.6) }); L({ x: x1, y }, { x: x2, y }, { w: 1, dash: [3, 4], c: alpha(c, 0.6) }); out.push({ k: 'text', x: x1 - 2, y: y + 4, text: String(l), c, align: 'right' }); out.push({ k: 'text', x: x + 2, y: y2 + 12, text: String(l), c }); });
          L({ x: x1, y: y2 }, { x: x2, y: y1 }, { w: 1 }); L({ x: x1, y: y1 }, { x: x2, y: y2 }, { w: 1 }); break;
        }
        case 'xabcd': case 'abcd': {
          const names = d.type === 'xabcd' ? ['X', 'A', 'B', 'C', 'D'] : ['A', 'B', 'C', 'D'];
          if (d.type === 'xabcd' && fill && P.length >= 3) out.push({ k: 'poly', pts: [P[0], P[1], P[2]], c, w: 0, fill: alpha(c, 0.1), closed: true });
          if (d.type === 'xabcd' && fill && P.length >= 5) out.push({ k: 'poly', pts: [P[2], P[3], P[4]], c, w: 0, fill: alpha(c, 0.1), closed: true });
          for (let i = 1; i < P.length; i++) L(P[i - 1], P[i]);
          const pr = d.pts.map((q) => q.p); const leg = (i, j) => Math.abs(pr[j] - pr[i]);
          const ratio = (num, den, p, q) => { if (!den) return; const r = num / den; const okc = CORE.harmonicLegValid(r); L(p, q, { w: 1, dash: [4, 4], c: alpha(c, 0.6) }); out.push({ k: 'label', x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 - 9, text: r.toFixed(3), bg: okc ? alpha(th.up, 0.9) : th.surface, fg: okc ? th.onAccent(th.up) : th.ink, align: 'center', small: true }); };
          if (d.type === 'xabcd') { if (P.length >= 3) ratio(leg(1, 2), leg(0, 1), P[0], P[2]); if (P.length >= 4) ratio(leg(2, 3), leg(1, 2), P[1], P[3]); if (P.length >= 5) { ratio(leg(3, 4), leg(2, 3), P[2], P[4]); ratio(leg(1, 4), leg(0, 1), P[0], P[4]); } }
          else { if (P.length >= 3) ratio(leg(1, 2), leg(0, 1), P[0], P[2]); if (P.length >= 4) ratio(leg(2, 3), leg(1, 2), P[1], P[3]); }
          P.forEach((q, i) => pointLabel(out, q, names[i], P, i, c, th)); break;
        }
        case 'hns': {
          for (let i = 1; i < P.length; i++) L(P[i - 1], P[i]);
          if (P.length >= 4) L(far(P[3], P[1]), far(P[1], P[3]), { w: 1, dash: [6, 4] });
          [[0, 'LS'], [2, 'H'], [4, 'RS']].forEach(([i, n]) => { if (P[i]) pointLabel(out, P[i], n, P, i, c, th); }); break;
        }
        case 'elliott': case 'elliottabc': {
          const names = d.type === 'elliott' ? ['0', '1', '2', '3', '4', '5'] : ['0', 'A', 'B', 'C'];
          for (let i = 1; i < P.length; i++) L(P[i - 1], P[i]);
          P.forEach((q, i) => pointLabel(out, q, `(${names[i]})`, P, i, c, th)); break;
        }
        case 'text': { out.push({ k: 'label', x: a.x, y: a.y, text: String(d.text || '').split('\n'), bg: d.style.bg === false ? 'transparent' : alpha(c, 0.18), fg: c, size: d.style.size || 14, valign: 'bottom', box: true }); break; }
        case 'callout': { L(a, b, { w: 1 }); out.push({ k: 'glyph', x: a.x, y: a.y, shape: 'dot', c, size: 3 }); out.push({ k: 'label', x: b.x, y: b.y, text: String(d.text || '').split('\n'), bg: c, fg: th.onAccent(c), size: d.style.size || 13, valign: 'middle', align: 'center', box: true }); break; }
        case 'pricelabel': { out.push({ k: 'glyph', x: a.x, y: a.y, shape: 'dot', c, size: 3 }); out.push({ k: 'label', x: a.x + 8, y: a.y - 26, text: o.fmt(d.pts[0].p), bg: c, fg: th.onAccent(c), box: true }); L(a, { x: a.x + 8, y: a.y - 12 }, { w: 1 }); break; }
        case 'vprofile': {
          const bars = o.bars(); let i1 = barIndex(d.pts[0].t), i2 = barIndex(d.pts[1].t); if (i1 > i2) { const x = i1; i1 = i2; i2 = x; }
          const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x);
          const IND = window.BCIndicators; const prof = IND && IND.volumeProfile(bars, i1, i2, d.style.rows || 24, 70);
          out.push({ k: 'rect', x1, y1: Math.min(a.y, b.y), x2, y2: Math.max(a.y, b.y), c: alpha(c, 0.4), w: 1, dash: [3, 3], fill: null, nohit: false, frame: true });
          if (prof) {
            const max = Math.max(...prof.rows.map((r) => r.vol)) || 1; const span = (x2 - x1) * 0.7;
            out.push({ k: 'rect', x1, y1: py(prof.vah), x2, y2: py(prof.val), c: 'transparent', w: 0, fill: alpha(c, 0.06), nohit: true });
            prof.rows.forEach((r) => { const y1 = py(r.hi), y2 = py(r.lo); const len = span * r.vol / max; const inVa = r.lo >= prof.val - 1e-12 && r.hi <= prof.vah + 1e-12; out.push({ k: 'rect', x1, y1: y1 + 0.5, x2: x1 + len * (r.buy / (r.vol || 1)), y2: y2 - 0.5, c: 'transparent', w: 0, fill: alpha(th.up, inVa ? 0.5 : 0.25), nohit: true }); out.push({ k: 'rect', x1: x1 + len * (r.buy / (r.vol || 1)), y1: y1 + 0.5, x2: x1 + len, y2: y2 - 0.5, c: 'transparent', w: 0, fill: alpha(th.down, inVa ? 0.5 : 0.25), nohit: true }); });
            const yp0 = py(prof.poc); L({ x: x1, y: yp0 }, { x: x2, y: yp0 }, { c: th.mark || c, w: 2 }); lab(x2 + 4, yp0 - 9, `POC ${o.fmt(prof.poc)}`, { bg: th.surface, fg: th.ink });
          }
          break;
        }
        case 'long': case 'short': {
          const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), yE = a.y, yS = b.y, yT = py(d.tp), wdt = Math.max(x2 - x1, 1);
          out.push({ k: 'rect', x1, y1: Math.min(yE, yT), x2: x1 + wdt, y2: Math.max(yE, yT), c: 'transparent', w: 0, fill: alpha(th.up, 0.18) });
          out.push({ k: 'rect', x1, y1: Math.min(yE, yS), x2: x1 + wdt, y2: Math.max(yE, yS), c: 'transparent', w: 0, fill: alpha(th.down, 0.18) });
          L({ x: x1, y: yE }, { x: x2, y: yE }, { c: th.ink, w: 1 }); L({ x: x1, y: yT }, { x: x2, y: yT }, { c: th.up, w: 1 }); L({ x: x1, y: yS }, { x: x2, y: yS }, { c: th.down, w: 1 });
          const e = d.pts[0].p, st = d.pts[1].p, tp = d.tp; const rr = Math.abs(tp - e) / Math.max(Math.abs(e - st), 1e-12);
          const pc = (v) => `${(Math.abs(v - e) / e * 100).toFixed(2)}%`; const cx = (x1 + x2) / 2;
          out.push({ k: 'label', x: cx, y: yT < yE ? yT - 24 : yT + 4, text: `TP ${o.fmt(tp)}  +${pc(tp)}`, bg: th.up, fg: th.onAccent(th.up), align: 'center' });
          out.push({ k: 'label', x: cx, y: yS < yE ? yS - 24 : yS + 4, text: `SL ${o.fmt(st)}  -${pc(st)}`, bg: th.down, fg: '#ffffff', align: 'center' });
          if (d === sel || d === hover) out.push({ k: 'label', x: cx, y: yE - 10, text: `${d.type === 'long' ? 'Long' : 'Short'} · R:R ${rr.toFixed(2)}`, bg: th.surface, fg: th.ink, align: 'center' });
          break;
        }
        case 'measure': {
          const up = d.pts[1].p >= d.pts[0].p; const mc = up ? th.info : th.down;
          const x1 = Math.min(a.x, b.x), y1 = Math.min(a.y, b.y);
          out.push({ k: 'rect', x1, y1, x2: Math.max(a.x, b.x), y2: Math.max(a.y, b.y), c: 'transparent', w: 0, fill: alpha(mc, 0.16) });
          L({ x: a.x, y: (a.y + b.y) / 2 }, { x: b.x, y: (a.y + b.y) / 2 }, { c: mc, w: 1, arrow: true }); L({ x: (a.x + b.x) / 2, y: a.y }, { x: (a.x + b.x) / 2, y: b.y }, { c: mc, w: 1, arrow: true });
          const bars = o.bars(); let i1 = barIndex(d.pts[0].t), i2 = barIndex(d.pts[1].t); if (i1 > i2) { const x = i1; i1 = i2; i2 = x; } let vol = 0; for (let i = i1; i <= i2; i++) vol += (bars[i] && bars[i].volume) || 0;
          const m = CORE.measure({ price: d.pts[0].p, time: d.pts[0].t }, { price: d.pts[1].p, time: d.pts[1].t });
          out.push({ k: 'label', x: (a.x + b.x) / 2, y: up ? y1 - 58 : Math.max(a.y, b.y) + 6, text: [`${m.dPrice >= 0 ? '+' : ''}${o.fmt(m.dPrice)} (${m.pct >= 0 ? '+' : ''}${m.pct.toFixed(m.decimals)}%)`, `${Math.abs(i2 - i1)} ${o.t('bars')} · ${m.duration}`, `Vol ${CORE.fmtVol(vol)}`], bg: mc, fg: '#ffffff', align: 'center' });
          break;
        }
        default: if (a && b) L(a, b);
      }
      return { prims: out, P };
    }
    function fibTones(th) { return FIB_TONES.map((v) => th.css(v)); }
    function pointLabel(out, q, text, P, i, c, th) {
      const prev = P[i - 1], next = P[i + 1]; const isHigh = (prev ? q.y <= prev.y : true) && (next ? q.y <= next.y : true);
      out.push({ k: 'label', x: q.x, y: isHigh ? q.y - 24 : q.y + 6, text, bg: th.surface, fg: c, align: 'center', small: true });
    }
    function handles(d, g) {
      const P = g.P;
      switch (d.type) {
        case 'hline': case 'hray': return [{ x: d.type === 'hline' ? W - 70 : P[0].x, y: P[0].y, k: 0 }];
        case 'vline': return [{ x: P[0].x, y: H / 2, k: 0 }];
        case 'text': case 'brush': return [];
        case 'rect': case 'gannbox': case 'range': case 'vprofile': case 'ellipse': {
          const [a, b] = P;
          return [{ x: a.x, y: a.y, k: 0 }, { x: b.x, y: b.y, k: 1 }, { x: a.x, y: b.y, k: 'ab' }, { x: b.x, y: a.y, k: 'ba' }];
        }
        case 'long': case 'short': { const yT = py(d.tp); return [{ x: P[0].x, y: P[0].y, k: 'entry' }, { x: P[0].x, y: P[1].y, k: 'stop' }, { x: P[0].x, y: yT, k: 'tp' }, { x: P[1].x, y: P[0].y, k: 'end' }]; }
        default: return P.map((p, i) => ({ x: p.x, y: p.y, k: i }));
      }
    }

    // ---------- hit testing ----------
    function levelsOf(d, def, tones, th) {
      return (d.style.levels || def).map((x, i) => {
        const l = typeof x === 'number' ? { v: x } : x;
        const c = l.c ? (l.c.startsWith('--') ? th.css(l.c) : l.c) : tones[i % tones.length];
        return { v: l.v, c, off: !!l.off, i };
      });
    }
    // box of a Fibonacci level number (drawn with its baseline at the bottom)
    function levelBox(pr) { ctx.font = `500 11px ${o.theme().font}`; return { x: pr.x - 4, y: pr.y - 15, w: ctx.measureText(pr.text).width + 8, h: 18 }; }
    const levelAt = (d, x, y) => geo(d).prims.find((q) => q.k === 'text' && q.lvl != null && hitPrim(q, x, y, 3 * touchK));
    function labelBox(pr) {
      const size = pr.size || (pr.small ? 10.5 : 11); const lines = [].concat(pr.text);
      ctx.font = `${pr.box ? 500 : 600} ${size}px ${o.theme().font}`;
      const lh = size + (pr.box ? 6 : 4); const w = Math.max(...lines.map((l) => ctx.measureText(String(l)).width)) + (pr.box ? 16 : 12); const h = lines.length * lh + (pr.box ? 8 : 6);
      let x = pr.align === 'right' ? pr.x - w : pr.align === 'center' ? pr.x - w / 2 : pr.x;
      let y = pr.valign === 'bottom' ? pr.y - h : pr.valign === 'middle' ? pr.y - h / 2 : pr.y;
      if (!pr.box) { x = Math.max(2, Math.min(W - w - 2, x)); y = Math.max(2, Math.min(H - h - 2, y)); }
      return { x, y, w, h, lines, size, lh };
    }
    function hitPrim(pr, x, y, tol) {
      switch (pr.k) {
        case 'line': return distSeg(x, y, pr.a.x, pr.a.y, pr.b.x, pr.b.y) <= tol;
        case 'poly': { if (pr.fill && pr.closed && inPoly(x, y, pr.pts)) return true; for (let i = 1; i < pr.pts.length; i++) if (distSeg(x, y, pr.pts[i - 1].x, pr.pts[i - 1].y, pr.pts[i].x, pr.pts[i].y) <= tol) return true; return pr.closed && pr.pts.length > 2 && distSeg(x, y, pr.pts[0].x, pr.pts[0].y, pr.pts[pr.pts.length - 1].x, pr.pts[pr.pts.length - 1].y) <= tol; }
        case 'rect': { const x1 = Math.min(pr.x1, pr.x2), x2 = Math.max(pr.x1, pr.x2), y1 = Math.min(pr.y1, pr.y2), y2 = Math.max(pr.y1, pr.y2); if (pr.fill || pr.frame) return x >= x1 - tol && x <= x2 + tol && y >= y1 - tol && y <= y2 + tol; return (x >= x1 - tol && x <= x2 + tol && (Math.abs(y - y1) <= tol || Math.abs(y - y2) <= tol)) || (y >= y1 - tol && y <= y2 + tol && (Math.abs(x - x1) <= tol || Math.abs(x - x2) <= tol)); }
        case 'ell': { if (!pr.rx || !pr.ry) return false; const v = ((x - pr.cx) / pr.rx) ** 2 + ((y - pr.cy) / pr.ry) ** 2; return pr.fill ? v <= 1.1 : Math.abs(Math.sqrt(v) - 1) * Math.min(pr.rx, pr.ry) <= tol; }
        case 'label': { if (pr.bg === 'transparent' && !pr.box) return false; const r = labelBox(pr); return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
        case 'glyph': return Math.hypot(x - pr.x, y - pr.y) <= (pr.size || 8) + 4;
        case 'text': { if (pr.lvl == null) return false; const r = levelBox(pr); return x >= r.x - tol / 2 && x <= r.x + r.w + tol / 2 && y >= r.y - tol / 2 && y <= r.y + r.h + tol / 2; }
        default: return false;
      }
    }
    const geoCache = new Map();
    function geo(d) { const k = d.id + ':' + version + ':' + sig; const c = geoCache.get(d.id); if (c && c.k === k) return c.g; const g = shapes(d); geoCache.set(d.id, { k, g }); return g; }
    function hitAll(x, y) {
      const hits = [];
      const order = list.slice().reverse();
      for (const d of order) {
        const g = geo(d);
        if (d === sel) for (const h of handles(d, g)) if (Math.hypot(h.x - x, h.y - y) <= 8 * touchK) { hits.unshift({ d, handle: h.k }); break; }
        if (g.prims.some((pr) => !pr.nohit && hitPrim(pr, x, y, 6 * touchK))) hits.push({ d, handle: 'body' });
        else if (d !== sel) for (const h of handles(d, g)) if (Math.hypot(h.x - x, h.y - y) <= 7 * touchK) { hits.push({ d, handle: h.k }); break; }
      }
      return hits;
    }
    function hitTest(x, y, cycle) {
      const hits = hitAll(x, y); if (!hits.length) return null;
      if (cycle && sel) { const ids = hits.map((h) => h.d); const i = ids.indexOf(sel); return hits[(i + 1) % hits.length]; }
      return hits[0];
    }
    function hitAlert(x, y) {
      if (!o.alerts || o.alertsHidden()) return null;
      for (const al of o.alerts()) { const yy = py(al.price); if (Math.abs(yy - y) <= 6 * touchK && x >= 0 && x <= W) return al; }
      return null;
    }

    // ---------- rendering ----------
    function resize() {
      const ts = o.chart.timeScale(); const panes = o.chart.panes();
      const w = Math.max(0, Math.floor(ts.width())), h = Math.max(0, Math.floor(panes[0] ? panes[0].getHeight() : 0));
      const r = Math.min(3, window.devicePixelRatio || 1); // crisp up to 3×; 3.5–4× phones gain nothing visible
      if (w !== W || h !== H || r !== dpr) { W = w; H = h; dpr = r; canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; return true; }
      return false;
    }
    function frame() {
      if (!alive) return;
      requestAnimationFrame(frame);
      const changed = resize();
      map = computeMap();
      if (!map) { if (sig) { ctx.clearRect(0, 0, canvas.width, canvas.height); sig = ''; } return; }
      const al = o.alerts && !o.alertsHidden() ? o.alerts().map((x) => x.price + (x.active ? 'a' : 'i')).join(',') : '';
      const s = [W, H, map.xa.toFixed(2), map.sp.toFixed(4), py(1).toFixed(3), py(1000).toFixed(3), list.length, version, o.bars().length, al].join('|');
      if (!changed && s === sig) return;
      sig = s; draw();
    }
    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (!map) return;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
      const th = o.theme();
      const items = hidden ? [] : list.slice();
      if (pending) items.push(pending);
      if (measure) items.push(measure);
      for (const d of items) drawOne(d, th, d === sel || d === pending, d === hover);
      drawAlerts(th);
      if (guide) { // touch drag: dashed crosshair through the point under (not hidden by) the finger
        ctx.strokeStyle = th.accent; ctx.lineWidth = 1; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(0, guide.y); ctx.lineTo(W, guide.y); ctx.moveTo(guide.x, 0); ctx.lineTo(guide.x, H); ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(guide.x, guide.y, 10, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
      placeToolbar();
    }
    function drawPrim(pr, th) {
      ctx.setLineDash(pr.dash || []);
      switch (pr.k) {
        case 'line': {
          ctx.strokeStyle = pr.c; ctx.lineWidth = pr.w; ctx.beginPath(); ctx.moveTo(pr.a.x, pr.a.y); ctx.lineTo(pr.b.x, pr.b.y); ctx.stroke();
          if (pr.arrow) { const ang = Math.atan2(pr.b.y - pr.a.y, pr.b.x - pr.a.x), s = 7 + pr.w * 1.5; ctx.setLineDash([]); ctx.fillStyle = pr.c; ctx.beginPath(); ctx.moveTo(pr.b.x, pr.b.y); ctx.lineTo(pr.b.x - s * Math.cos(ang - 0.45), pr.b.y - s * Math.sin(ang - 0.45)); ctx.lineTo(pr.b.x - s * Math.cos(ang + 0.45), pr.b.y - s * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill(); }
          break;
        }
        case 'poly': {
          if (pr.pts.length < 2) break;
          ctx.beginPath(); ctx.moveTo(pr.pts[0].x, pr.pts[0].y);
          if (pr.smooth && pr.pts.length > 2) { for (let i = 1; i < pr.pts.length - 1; i++) { const mx = (pr.pts[i].x + pr.pts[i + 1].x) / 2, my = (pr.pts[i].y + pr.pts[i + 1].y) / 2; ctx.quadraticCurveTo(pr.pts[i].x, pr.pts[i].y, mx, my); } const l = pr.pts[pr.pts.length - 1]; ctx.lineTo(l.x, l.y); } else for (let i = 1; i < pr.pts.length; i++) ctx.lineTo(pr.pts[i].x, pr.pts[i].y);
          if (pr.closed) ctx.closePath();
          if (pr.fill) { ctx.fillStyle = pr.fill; ctx.fill(); }
          if (pr.w) { ctx.strokeStyle = pr.c; ctx.lineWidth = pr.w; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
          break;
        }
        case 'rect': { const x = Math.min(pr.x1, pr.x2), y = Math.min(pr.y1, pr.y2), w = Math.abs(pr.x2 - pr.x1), h = Math.abs(pr.y2 - pr.y1); if (pr.fill) { ctx.fillStyle = pr.fill; ctx.fillRect(x, y, w, h); } if (pr.w) { ctx.strokeStyle = pr.c; ctx.lineWidth = pr.w; ctx.strokeRect(x, y, w, h); } break; }
        case 'ell': ctx.beginPath(); ctx.ellipse(pr.cx, pr.cy, Math.max(0.5, pr.rx), Math.max(0.5, pr.ry), 0, 0, Math.PI * 2); if (pr.fill) { ctx.fillStyle = pr.fill; ctx.fill(); } ctx.strokeStyle = pr.c; ctx.lineWidth = pr.w; ctx.stroke(); break;
        case 'text': ctx.setLineDash([]); ctx.font = `500 11px ${th.font}`; ctx.fillStyle = pr.c; ctx.textBaseline = 'bottom'; ctx.textAlign = pr.align || 'left'; ctx.fillText(pr.text, pr.x, pr.y); ctx.textAlign = 'left'; break;
        case 'label': {
          ctx.setLineDash([]); const r = labelBox(pr);
          if (pr.bg && pr.bg !== 'transparent') { ctx.fillStyle = pr.bg; roundRect(r.x, r.y, r.w, r.h, 4); ctx.fill(); }
          ctx.fillStyle = pr.fg; ctx.textBaseline = 'top';
          r.lines.forEach((l, i) => ctx.fillText(String(l), r.x + (pr.box ? 8 : 6), r.y + (pr.box ? 5 : 3) + i * r.lh));
          break;
        }
        case 'glyph': {
          ctx.setLineDash([]); ctx.fillStyle = pr.c; const s = pr.size || 8; ctx.beginPath();
          if (pr.shape === 'dot') ctx.arc(pr.x, pr.y, s, 0, Math.PI * 2);
          else if (pr.shape === 'up') { ctx.moveTo(pr.x, pr.y); ctx.lineTo(pr.x + s, pr.y + s * 1.3); ctx.lineTo(pr.x + s * 0.4, pr.y + s * 1.3); ctx.lineTo(pr.x + s * 0.4, pr.y + s * 2.1); ctx.lineTo(pr.x - s * 0.4, pr.y + s * 2.1); ctx.lineTo(pr.x - s * 0.4, pr.y + s * 1.3); ctx.lineTo(pr.x - s, pr.y + s * 1.3); }
          else { ctx.moveTo(pr.x, pr.y); ctx.lineTo(pr.x + s, pr.y - s * 1.3); ctx.lineTo(pr.x + s * 0.4, pr.y - s * 1.3); ctx.lineTo(pr.x + s * 0.4, pr.y - s * 2.1); ctx.lineTo(pr.x - s * 0.4, pr.y - s * 2.1); ctx.lineTo(pr.x - s * 0.4, pr.y - s * 1.3); ctx.lineTo(pr.x - s, pr.y - s * 1.3); }
          ctx.closePath(); ctx.fill(); break;
        }
      }
      ctx.setLineDash([]);
    }
    function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    function drawOne(d, th, isSel, isHover) {
      const g = d === pending || d === measure ? shapes(d) : geo(d);
      for (const pr of g.prims) drawPrim(pr, th);
      if ((isSel || (isHover && d.type !== 'text')) && d !== measure) {
        const c = col(d.style.color) || th.accent;
        for (const h of handles(d, g)) { ctx.beginPath(); ctx.arc(h.x, h.y, touchK > 1 ? 7 : 4.5, 0, Math.PI * 2); ctx.fillStyle = th.bg; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = c; ctx.stroke(); }
        if (d.type === 'text' && isSel) { const r = labelBox(g.prims[0]); ctx.strokeStyle = c; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.strokeRect(r.x, r.y, r.w, r.h); ctx.setLineDash([]); }
        if (d.locked && isSel) { ctx.font = `600 11px ${th.font}`; ctx.fillStyle = th.warn || c; ctx.fillText('🔒', g.P[0].x + 6, g.P[0].y - 6); }
      }
    }
    function drawAlerts(th) {
      if (!o.alerts || o.alertsHidden()) return;
      for (const al of o.alerts()) {
        const y = alertDrag && alertDrag.id === al.id ? alertDrag.y : py(al.price); if (isNaN(y)) continue;
        const c = al.active ? th.warn : th.css('--color-ink-dim');
        ctx.strokeStyle = c; ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); ctx.setLineDash([]);
        const price = alertDrag && alertDrag.id === al.id ? yp(y) : al.price;
        drawPrim({ k: 'label', x: W - 2, y: y - 10, text: `🔔 ${o.fmt(price)}${al.note ? ' · ' + al.note : ''}`, bg: c, fg: th.onAccent(c), align: 'right' }, th);
      }
    }

    // ---------- selection toolbar ----------
    function renderToolbar() {
      if (!sel || sel.type === 'measure') { tb.hidden = true; return; }
      const lineLike = !['text', 'long', 'short', 'fib', 'fibext', 'fibtime', 'fibfan', 'fibchannel', 'range', 'arrowup', 'arrowdown', 'pricelabel', 'vprofile'].includes(sel.type);
      tb.innerHTML = SWATCHES.map((v) => `<button type="button" class="ch-sw${sel.style.color === v ? ' is-on' : ''}" data-c="${v}" style="--sw:var(${v})" title="${v.replace('--color-', '')}"></button>`).join('') +
        '<span class="ch-dtb-sep"></span>' +
        (lineLike ? [1, 2, 3, 4].map((w) => `<button type="button" class="ch-dtb-w${(sel.style.width || 2) === w ? ' is-on' : ''}" data-w="${w}" title="${w}px"><i style="height:${w}px"></i></button>`).join('') +
          `<button type="button" class="ch-dtb-b${sel.style.dash && sel.style.dash !== 'solid' ? ' is-on' : ''}" data-dash="1" title="${o.t('lineStyle')}">┄</button>` : '') +
        `<button type="button" class="ch-dtb-b" data-edit="1" title="${o.t('editDraw')}"><svg><use href="#i-pen"/></svg></button>` +
        `<button type="button" class="ch-dtb-b" data-clone="1" title="${o.t('clone')}"><svg><use href="#i-copy"/></svg></button>` +
        `<button type="button" class="ch-dtb-b${sel.locked ? ' is-on' : ''}" data-lock="1" title="${o.t('lockOne')}"><svg><use href="#i-lock"/></svg></button>` +
        `<button type="button" class="ch-dtb-b ch-dtb-del" data-del="1" title="${o.t('delete')} (Del)"><svg><use href="#i-trash"/></svg></button>`;
      tb.hidden = false; placeToolbar();
    }
    function placeToolbar() {
      if (tb.hidden || !sel) return;
      // fixed place (top centre of the price pane): it must not follow the drawing and cover the prices being set
      tb.style.maxWidth = Math.max(120, W - 8) + 'px';
      const w = tb.offsetWidth || 260;
      tb.style.left = Math.max(4, Math.round((W - w) / 2)) + 'px';
      tb.style.top = '6px';
    }
    // out of sight while a drawing is being moved or resized
    const dim = (on) => tb.classList.toggle('is-dragging', on);
    // presses on the toolbar belong to the toolbar: the capture listeners on the chart must not treat them as chart presses
    const onBar = (e) => tb.contains(e.target);
    tb.addEventListener('pointerdown', (e) => e.stopPropagation());
    tb.addEventListener('click', (e) => {
      const btn = e.target.closest('button'); if (!btn || !sel) return;
      if (btn.dataset.edit) { if (o.onEdit) o.onEdit(sel); return; }
      if (btn.dataset.del) { api.deleteSelected(); return; }
      if (btn.dataset.lock) { snapshot(); sel.locked = !sel.locked; commit(); renderToolbar(); return; }
      if (sel.locked && !btn.dataset.clone) { lockedToast(); return; }
      snapshot();
      if (btn.dataset.c) sel.style.color = btn.dataset.c;
      else if (btn.dataset.w) sel.style.width = +btn.dataset.w;
      else if (btn.dataset.dash) sel.style.dash = { solid: 'dashed', dashed: 'dotted', dotted: 'solid' }[sel.style.dash || 'solid'];
      else if (btn.dataset.clone) { const c = clone(sel); c.id = uid(); c.locked = false; const sec = o.tfSec() * 5; c.pts.forEach((p) => { p.t += sec; }); list.push(c); select(c); }
      if (o.remember && sel && (btn.dataset.c || btn.dataset.w || btn.dataset.dash)) o.remember(sel.type, sel.style);
      commit(); renderToolbar();
    });
    const lockedToast = () => o.toast && o.toast(o.t('lockedDraw'));

    // ---------- interaction ----------
    function local(e) { const r = o.container.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    const inPane = (p) => p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H;
    function select(d) { sel = d; bump(); renderToolbar(); if (o.onSelect) o.onSelect(d); }
    function snapshot() { undo.push({ s: JSON.stringify(list), ts: Date.now() }); if (undo.length > 80) undo.shift(); redo = []; }
    function commit() { bump(); geoCache.clear(); o.onChange(list.map((d) => d)); }
    function setTool(t) {
      if (!TOOLS[t]) t = 'cursor';
      tool = t; pending = null; brushOn = false; if (t !== 'cursor') select(null);
      o.container.classList.toggle('is-drawing', t !== 'cursor'); bump();
      if (t === 'path' && o.toast) o.toast(o.t('pathHint'));
      if (o.onTool) o.onTool(t);
    }
    function newDrawing(t, pt) {
      const spec = TOOLS[t]; const type = spec.as || t;
      const st = Object.assign({ color: type === 'measure' ? '' : DEF_COLOR[type] || '--color-accent', width: type === 'brush' ? 3 : 2, dash: 'solid' }, o.defaults ? o.defaults(type) : {});
      if (spec.variant) st.variant = spec.variant;
      if (type === 'text') st.size = st.size || 14;
      const d = { id: uid(), type, pts: [pt, Object.assign({}, pt)], style: st };
      if (spec.n === 1) d.pts.length = 1;
      return d;
    }
    function needed(d) { const spec = TOOLS[d.type] || TOOLS[tool]; return d.type === 'pitchfork' ? 3 : spec.n; }
    async function finishPending() {
      const d = pending; pending = null; drag = null;
      if (!d) return;
      if (d.type === 'measure') { measure = d; bump(); setTool('cursor'); return; }
      if (d.type === 'long' || d.type === 'short') fixPosition(d);
      if (d.type === 'path' && d.pts.length > 2) d.pts.pop(); // drop the floating preview point
      if (d.type === 'callout' || d.type === 'text') {
        setTool('cursor');
        const v = await o.promptText('');
        if (v == null || !v.trim()) return;
        d.text = v;
      }
      snapshot(); list.push(d); commit(); setTool('cursor'); select(d);
    }
    function fixPosition(d) {
      const e = d.pts[0].p; let st = d.pts[1].p; const isLong = d.type === 'long';
      if (Math.abs(st - e) < Math.abs(e) * 0.0005) st = isLong ? e - Math.abs(e) * 0.005 : e + Math.abs(e) * 0.005;
      if (isLong && st > e) st = e - (st - e);
      if (!isLong && st < e) st = e + (e - st);
      d.pts[1].p = st; d.tp = e + (e - st) * 2;
      if (Math.abs(tToL(d.pts[1].t) - tToL(d.pts[0].t)) < 3) d.pts[1].t = lToT(tToL(d.pts[0].t) + 20);
    }

    function onDown(e) {
      consumed = false; ctrl = !!(e.ctrlKey || e.metaKey); touchK = e.pointerType === 'touch' ? 2.2 : 1; guide = null;
      if (onBar(e)) return;
      if (e.button !== undefined && e.button !== 0) return;
      if (!map) return;
      const p = local(e); if (!inPane(p)) return;
      if (measure && tool === 'cursor' && !e.shiftKey) { measure = null; bump(); }
      if (tool === 'alert') { consumed = true; if (o.onAlertCreate) o.onAlertCreate(yp(p.y)); setTool('cursor'); return; }
      if (tool !== 'cursor' || (e.shiftKey && tool === 'cursor')) {
        const t = tool !== 'cursor' ? tool : 'measure';
        consumed = true;
        const pt = toPoint(p.x, p.y);
        if (t === 'brush') { pending = newDrawing('brush', pt); pending.pts = [pt]; brushOn = true; drag = { mode: 'brush', id: e.pointerId }; bump(); return; }
        if (pending) {
          const n = needed(pending);
          pending.pts[pending.pts.length - 1] = pt;
          if (pending.pts.length >= n) { finishPending(); return; }
          if (pending.type === 'path') { const now = Date.now(); if (now - lastTap < 350) { finishPending(); return; } lastTap = now; }
          pending.pts.push(Object.assign({}, pt)); bump(); return;
        }
        const d = newDrawing(t, pt);
        if (TOOLS[t].n === 1) { pending = d; finishPending(); return; }
        pending = d; lastTap = Date.now();
        drag = { mode: 'create', sx: p.x, sy: p.y, id: e.pointerId };
        bump(); return;
      }
      const al = hitAlert(p.x, p.y);
      if (al && !o.alertsLocked()) { consumed = true; alertDrag = { id: al.id, y: p.y, moved: false }; bump(); return; }
      if (locked || hidden) return;
      const h = hitTest(p.x, p.y, e.altKey);
      if (!h) { if (sel) select(null); return; }
      consumed = true;
      select(h.d);
      if (h.d.locked) { drag = null; return; }
      snapshot();
      drag = { mode: h.handle, d: h.d, sx: p.x, sy: p.y, orig: clone(h.d), moved: false, id: e.pointerId };
      if (h.handle === 'body') { const lp = levelAt(h.d, p.x, p.y); if (lp) drag.lvl = lp.lvl; }
      if (touchK > 1 && h.handle !== 'body') { const hh = handles(h.d, geo(h.d)).find((q) => q.k === h.handle); if (hh) { drag.hx = hh.x; drag.hy = hh.y; } }
    }
    function onMove(e) {
      if (!map) return;
      ctrl = !!(e.ctrlKey || e.metaKey);
      const p = local(e);
      if (alertDrag) { alertDrag.y = p.y; alertDrag.moved = true; sig = ''; return; }
      if (drag && drag.mode === 'brush') { const pt = toPoint(p.x, p.y, false); const last = pending.pts[pending.pts.length - 1]; if (Math.hypot(ptX(last) - p.x, py(last.p) - p.y) > 2) { pending.pts.push(pt); bump(); } return; }
      if (drag && drag.mode === 'create') { if (touchK > 1) guide = { x: p.x, y: p.y }; if (pending) { pending.pts[pending.pts.length - 1] = toPoint(p.x, p.y); bump(); } return; }
      if (drag) {
        if (drag.lvl != null && !drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) < 5 * touchK) return;   // still a tap
        drag.moved = true; dim(true);
        const d = drag.d, or = drag.orig;
        if (drag.hx != null && drag.mode !== 'body') { p.x = drag.hx + (p.x - drag.sx); p.y = drag.hy + (p.y - drag.sy); guide = { x: p.x, y: p.y }; }
        if (drag.mode === 'body') {
          const dl = Math.round(xl(p.x) - xl(drag.sx)), dpz = yp(p.y) - yp(drag.sy);
          d.pts = or.pts.map((q) => ({ t: lToT(tToL(q.t) + dl), p: q.p + dpz }));
          if (or.tp != null) d.tp = or.tp + dpz;
        } else if (drag.mode === 'ab' || drag.mode === 'ba') {
          const pt = toPoint(p.x, p.y);
          if (drag.mode === 'ab') { d.pts[0].t = pt.t; d.pts[1].p = pt.p; } else { d.pts[1].t = pt.t; d.pts[0].p = pt.p; }
        } else if (drag.mode === 'entry') { const pt = toPoint(p.x, p.y); const dp = pt.p - d.pts[0].p; d.pts[0] = pt; d.pts[1].p += dp; d.tp += dp; }
        else if (drag.mode === 'stop') d.pts[1].p = toPoint(p.x, p.y).p;
        else if (drag.mode === 'tp') d.tp = toPoint(p.x, p.y).p;
        else if (drag.mode === 'end') d.pts[1].t = toPoint(p.x, p.y).t;
        else d.pts[drag.mode] = toPoint(p.x, p.y);
        geoCache.delete(d.id); bump(); placeToolbar();
        return;
      }
      if (pending) { pending.pts[pending.pts.length - 1] = toPoint(p.x, p.y); bump(); return; }
      if (tool === 'cursor' && inPane(p)) {
        const h = !hidden ? hitTest(p.x, p.y) : null; const al = hitAlert(p.x, p.y);
        const nh = h ? h.d : null;
        if (nh !== hover) { hover = nh; bump(); }
        o.container.classList.toggle('is-over-draw', !!h || !!al);
        o.container.classList.toggle('is-over-handle', (!!h && h.handle !== 'body') || (!!al && !o.alertsLocked()));
      }
    }
    function onUp(e) {
      dim(false);
      if (guide) { guide = null; sig = ''; }
      if (alertDrag) { const a = alertDrag; alertDrag = null; if (a.moved && map) o.onAlertMove(a.id, yp(a.y)); sig = ''; return; }
      if (!drag) return;
      const p = local(e);
      if (drag.mode === 'brush') { drag = null; brushOn = false; if (pending && pending.pts.length > 1) finishPending(); else { pending = null; bump(); } return; }
      if (drag.mode === 'create') {
        const far2 = Math.hypot(p.x - drag.sx, p.y - drag.sy) > 5;
        drag = null;
        if (far2 && pending) {
          pending.pts[pending.pts.length - 1] = toPoint(p.x, p.y);
          const n = needed(pending);
          if (pending.pts.length >= n) finishPending(); else { pending.pts.push(Object.assign({}, pending.pts[pending.pts.length - 1])); bump(); }
        }
        return; // otherwise click-click mode: wait for the next click
      }
      const { moved, lvl, d } = drag; drag = null;
      if (moved) commit(); else { undo.pop(); if (lvl != null && e.type === 'pointerup' && o.onEdit) setTimeout(() => o.onEdit(d, lvl), 60); }
    }
    const stopIfConsumed = (e) => { if (consumed) { e.stopPropagation(); if (e.cancelable) e.preventDefault(); } };
    const onTouchMove = (e) => { if (drag || pending || alertDrag) { e.stopPropagation(); if (e.cancelable) e.preventDefault(); } };
    const onWinMove = (e) => { if (drag || alertDrag) onMove(e); };
    const onDbl = async (e) => {
      if (!map || onBar(e)) return; const p = local(e);
      if (pending && pending.type === 'path') { e.stopPropagation(); finishPending(); return; }
      const al = hitAlert(p.x, p.y); if (al) { e.stopPropagation(); if (o.onAlertEdit) o.onAlertEdit(al.id); return; }
      const h = hitTest(p.x, p.y); if (!h) return;
      e.stopPropagation();
      if (o.onEdit) o.onEdit(h.d);
    };
    const onCtx = (e) => {
      if (!map || onBar(e)) return; const p = local(e); if (!inPane(p)) return;
      const h = hidden ? null : hitTest(p.x, p.y);
      if (!h) { // empty chart: pane context menu (price at the pointer, alert line under it)
        if (!o.onPaneContext || pending) return;
        const ser = o.series(); const price = ser ? ser.coordinateToPrice(p.y) : null;
        e.preventDefault(); e.stopPropagation(); o.onPaneContext({ price, alert: hitAlert(p.x, p.y), x: e.clientX, y: e.clientY }); return;
      }
      e.preventDefault(); e.stopPropagation(); select(h.d);
      if (o.onContext) o.onContext(h.d, e.clientX, e.clientY);
    };
    o.container.addEventListener('pointerdown', onDown, true);
    o.container.addEventListener('mousedown', stopIfConsumed, true);
    o.container.addEventListener('touchstart', stopIfConsumed, { capture: true, passive: false });
    o.container.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
    o.container.addEventListener('pointermove', onMove, true);
    o.container.addEventListener('dblclick', onDbl, true);
    o.container.addEventListener('contextmenu', onCtx, true);
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    requestAnimationFrame(frame);

    const api = {
      canvas, TOOLS,
      get tool() { return tool; },
      get selected() { return sel; },
      get list() { return list; },
      get pending() { return pending; },
      get measuring() { return measure; },
      setTool, select: (d) => select(d),
      load(arr) { list = Array.isArray(arr) ? arr.filter((d) => d && d.type && Array.isArray(d.pts) && d.pts.length) : []; sel = null; hover = null; pending = null; measure = null; undo = []; redo = []; geoCache.clear(); renderToolbar(); bump(); },
      add(d) { const x = Object.assign({ id: uid(), style: { color: DEF_COLOR[d.type] || '--color-accent', width: 2 } }, d); snapshot(); list.push(x); commit(); return x; },
      clear() { if (!list.length) return; snapshot(); list = []; select(null); commit(); },
      deleteSelected() {
        if (!sel && measure) { measure = null; bump(); return true; }
        if (!sel) return false;
        if (sel.locked) { lockedToast(); return true; }
        snapshot(); list = list.filter((d) => d !== sel); select(null); commit(); return true;
      },
      cancel() { if (pending) { pending = null; drag = null; bump(); return true; } if (measure) { measure = null; bump(); return true; } if (tool !== 'cursor') { setTool('cursor'); return true; } if (sel) { select(null); return true; } return false; },
      finish() { if (pending && (pending.type === 'path' || pending.pts.length >= 2)) { finishPending(); return true; } return false; },
      undoTs: () => (undo.length ? undo[undo.length - 1].ts : 0),
      redoTs: () => (redo.length ? redo[redo.length - 1].ts : 0),
      undo() { if (!undo.length) return false; const u = undo.pop(); redo.push({ s: JSON.stringify(list), ts: Date.now() }); list = JSON.parse(u.s); select(null); geoCache.clear(); bump(); o.onChange(list); return true; },
      redo() { if (!redo.length) return false; const r = redo.pop(); undo.push({ s: JSON.stringify(list), ts: Date.now() }); list = JSON.parse(r.s); select(null); geoCache.clear(); bump(); o.onChange(list); return true; },
      copy(target) { const d = target || sel || hover; if (!d) return false; CLIP = clone(d); return true; },
      paste() { if (!CLIP) return false; const c = clone(CLIP); c.id = uid(); c.locked = false; const sec = o.tfSec() * 5; c.pts.forEach((p) => { p.t += sec; }); snapshot(); list.push(c); commit(); select(c); return true; },
      update(d, patch) { if (!d) return; snapshot(); Object.assign(d, patch || {}); geoCache.delete(d.id); commit(); renderToolbar(); },
      remove(d) { if (!d) return; if (d.locked) { lockedToast(); return; } snapshot(); list = list.filter((x) => x !== d); if (sel === d) select(null); commit(); },
      toFront(d) { snapshot(); list = list.filter((x) => x !== d).concat(d); commit(); },
      setMagnet(v) { magnet = !!v; },
      setHidden(v) { hidden = !!v; if (hidden) select(null); bump(); },
      setLocked(v) { locked = !!v; if (locked) select(null); },
      get hidden() { return hidden; },
      redraw() { sig = ''; geoCache.clear(); },
      refreshToolbar: renderToolbar,
      size: () => ({ w: W, h: H }),
      // test hooks: page coordinates of a price/time
      coordOf(t, p) { map = map || computeMap(); if (!map) return null; return { x: ptX({ t }), y: py(p) }; },
      destroy() {
        alive = false;
        o.container.removeEventListener('pointerdown', onDown, true); o.container.removeEventListener('mousedown', stopIfConsumed, true);
        o.container.removeEventListener('touchstart', stopIfConsumed, true); o.container.removeEventListener('touchmove', onTouchMove, true);
        o.container.removeEventListener('pointermove', onMove, true); o.container.removeEventListener('dblclick', onDbl, true); o.container.removeEventListener('contextmenu', onCtx, true);
        window.removeEventListener('pointermove', onWinMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
        canvas.remove(); tb.remove();
      },
    };
    return api;
  }

  window.BCDrawings = { create, TOOLS, FIB, FIB_EXT, FIB_TONES };
})();
