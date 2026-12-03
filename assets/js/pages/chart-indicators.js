/* BackComTrader chart — technical indicators (pure JS, no dependencies). UMD: window.BCIndicators / module.exports.
 * Definition: { id, short, name:{vi,en}, pane:'main'|'own', cat, inputs:[...], plots:[...], levels?(p), range?, fills?, calc(bars, p, ctx) }
 * calc returns arrays aligned 1:1 with bars ({ <plotKey>: Array<number|null>, <plotKey>Color?: Array<token> }) plus optional
 *   markers: [{ i, pos:'above'|'below'|'at', shape:'up'|'down'|'circle', color, text }]
 *   boxes:   [{ i1, i2, p1, p2, color, alpha, text, border }]   segs: [{ i1, p1, i2, p2, color, dash, text }]
 *   profile: { rows:[{ lo, hi, vol, buy }], poc, vah, val, i1, i2 }          bg: Array<token|null> (regime shading)
 * Colour tokens: 'up' | 'down' | 'side' | 'muted' | a CSS custom property ('--color-…') | a hex colour.
 * Plot types (t): line (default) | hist | dots | step | sparse (only non-null points, connected) | candles | bg.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BCIndicators = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- primitives ----------
  const N = (n) => new Array(n).fill(null);
  const src = (bars, s) => bars.map((b) => {
    switch (s) {
      case 'open': return b.open; case 'high': return b.high; case 'low': return b.low;
      case 'hl2': return (b.high + b.low) / 2; case 'hlc3': return (b.high + b.low + b.close) / 3;
      case 'ohlc4': return (b.open + b.high + b.low + b.close) / 4; default: return b.close;
    }
  });
  const firstIdx = (v) => { let s = 0; while (s < v.length && v[s] == null) s++; return s; };
  function sma(v, n) {
    const out = N(v.length); const s = firstIdx(v); let sum = 0;
    for (let i = s; i < v.length; i++) {
      sum += v[i] == null ? 0 : v[i];
      if (i - s >= n) sum -= v[i - n] == null ? 0 : v[i - n];
      if (i - s >= n - 1) out[i] = sum / n;
    }
    return out;
  }
  // SMA over the available (non-null) values of the window — used where the reference averages partial windows
  function smaPartial(v, n) {
    const out = N(v.length);
    for (let i = 0; i < v.length; i++) {
      let s = 0, c = 0; for (let j = Math.max(0, i - n + 1); j <= i; j++) if (v[j] != null) { s += v[j]; c++; }
      if (c) out[i] = s / c;
    }
    return out;
  }
  function ema(v, n) {
    const out = N(v.length); const k = 2 / (n + 1); let prev = null, seed = 0, cnt = 0;
    for (let i = 0; i < v.length; i++) {
      const x = v[i]; if (x == null) continue;
      if (prev == null) { seed += x; cnt++; if (cnt === n) { prev = seed / n; out[i] = prev; } continue; }
      prev = x * k + prev * (1 - k); out[i] = prev;
    }
    return out;
  }
  function rma(v, n) {
    const out = N(v.length); let prev = null, seed = 0, cnt = 0;
    for (let i = 0; i < v.length; i++) {
      const x = v[i]; if (x == null) continue;
      if (prev == null) { seed += x; cnt++; if (cnt === n) { prev = seed / n; out[i] = prev; } continue; }
      prev = (prev * (n - 1) + x) / n; out[i] = prev;
    }
    return out;
  }
  function wma(v, n) {
    const out = N(v.length); const den = n * (n + 1) / 2;
    for (let i = n - 1; i < v.length; i++) {
      let s = 0, ok = true;
      for (let j = 0; j < n; j++) { const x = v[i - j]; if (x == null) { ok = false; break; } s += x * (n - j); }
      if (ok) out[i] = s / den;
    }
    return out;
  }
  function hma(v, n) {
    const half = Math.max(1, Math.round(n / 2)), sq = Math.max(1, Math.round(Math.sqrt(n)));
    const a = wma(v, half), b = wma(v, n);
    return wma(a.map((x, i) => (x == null || b[i] == null ? null : 2 * x - b[i])), sq);
  }
  function vwma(v, vol, n) {
    const out = N(v.length);
    for (let i = n - 1; i < v.length; i++) { let s = 0, w = 0; for (let j = i - n + 1; j <= i; j++) { s += v[j] * (vol[j] || 0); w += vol[j] || 0; } out[i] = w ? s / w : v[i]; }
    return out;
  }
  function stdev(v, n, mean) {
    const out = N(v.length);
    for (let i = n - 1; i < v.length; i++) {
      if (mean[i] == null) continue; let s = 0;
      for (let j = i - n + 1; j <= i; j++) s += (v[j] - mean[i]) ** 2;
      out[i] = Math.sqrt(s / n);
    }
    return out;
  }
  function highest(v, n) { const o = N(v.length); for (let i = n - 1; i < v.length; i++) { let m = -Infinity; for (let j = i - n + 1; j <= i; j++) if (v[j] > m) m = v[j]; o[i] = m; } return o; }
  function lowest(v, n) { const o = N(v.length); for (let i = n - 1; i < v.length; i++) { let m = Infinity; for (let j = i - n + 1; j <= i; j++) if (v[j] < m) m = v[j]; o[i] = m; } return o; }
  const trueRange = (b) => b.map((x, i) => (i === 0 ? x.high - x.low : Math.max(x.high - x.low, Math.abs(x.high - b[i - 1].close), Math.abs(x.low - b[i - 1].close))));
  const MA = { sma, ema, rma, wma, hma };
  const maOf = (type, v, n, vol) => (type === 'vwma' ? vwma(v, vol, n) : (MA[type] || sma)(v, n));
  const sub = (a, b) => a.map((x, i) => (x == null || b[i] == null ? null : x - b[i]));
  const shift = (v, k) => { const o = N(v.length); for (let i = 0; i < v.length; i++) { const j = i + k; if (j >= 0 && j < v.length) o[j] = v[i]; } return o; };
  function linregAt(v, end, n) { // least squares over v[end-n+1..end]; returns {a (value at end), slope}
    let sx = 0, sy = 0, sxy = 0, sxx = 0;
    for (let k = 0; k < n; k++) { const y = v[end - n + 1 + k]; sx += k; sy += y; sxy += k * y; sxx += k * k; }
    const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1); const icpt = (sy - slope * sx) / n;
    return { a: icpt + slope * (n - 1), slope, icpt };
  }
  function linreg(v, n) { const o = N(v.length); for (let i = n - 1; i < v.length; i++) o[i] = linregAt(v, i, n).a; return o; }
  function percentRank(v, n) { const o = N(v.length); for (let i = n - 1; i < v.length; i++) { if (v[i] == null) continue; let c = 0, t = 0; for (let j = i - n + 1; j < i; j++) { if (v[j] == null) continue; t++; if (v[j] < v[i]) c++; } o[i] = t ? c / t * 100 : null; } return o; }
  function anchorKey(t, anchor) {
    if (anchor === 'week') return Math.floor((t - 345600) / 604800);
    if (anchor === 'month') { const d = new Date(t * 1000); return d.getUTCFullYear() * 12 + d.getUTCMonth(); }
    return Math.floor(t / 86400);
  }
  function pivots(b, left, right) { // swing highs / lows confirmed `right` bars later
    const ph = N(b.length), pl = N(b.length);
    for (let i = left; i < b.length - right; i++) {
      let isH = true, isL = true;
      for (let j = i - left; j <= i + right; j++) { if (j === i) continue; if (b[j].high >= b[i].high && (j > i || b[j].high > b[i].high)) isH = false; if (b[j].low <= b[i].low && (j > i || b[j].low < b[i].low)) isL = false; if (!isH && !isL) break; }
      if (isH) ph[i] = b[i].high; if (isL) pl[i] = b[i].low;
    }
    return { ph, pl };
  }

  // ---------- core calculations (exported for the parity vectors) ----------
  function rsiCalc(v, n) {
    const out = N(v.length); if (v.length <= n) return out;
    let ag = 0, al = 0;
    for (let i = 1; i <= n; i++) { const d = v[i] - v[i - 1]; if (d > 0) ag += d; else al -= d; }
    ag /= n; al /= n; out[n] = 100 - 100 / (1 + ag / (al || 1e-10));
    for (let i = n + 1; i < v.length; i++) {
      const d = v[i] - v[i - 1];
      ag = (ag * (n - 1) + Math.max(d, 0)) / n; al = (al * (n - 1) + Math.max(-d, 0)) / n;
      out[i] = 100 - 100 / (1 + ag / (al || 1e-10));
    }
    return out;
  }
  function macdCalc(v, f, s, g) {
    const m = sub(ema(v, f), ema(v, s)); const sig = ema(m, g); const hist = sub(m, sig);
    return { macd: m, sig, hist };
  }
  function atrCalc(b, n, smoothing) { return (MA[smoothing || 'rma'] || rma)(trueRange(b), n); }
  function stochCalc(b, n, sk, sd) {
    const hh = highest(b.map((x) => x.high), n), ll = lowest(b.map((x) => x.low), n);
    const raw = b.map((x, i) => (hh[i] == null ? null : hh[i] === ll[i] ? 50 : (x.close - ll[i]) / (hh[i] - ll[i]) * 100));
    const k = smaPartial(raw, sk); return { raw, k, d: smaPartial(k, sd) };
  }
  function cciCalc(b, n) {
    const tp = b.map((x) => (x.high + x.low + x.close) / 3); const m = sma(tp, n); const out = N(b.length);
    for (let i = n - 1; i < b.length; i++) { let md = 0; for (let j = i - n + 1; j <= i; j++) md += Math.abs(tp[j] - m[i]); md /= n; out[i] = md ? (tp[i] - m[i]) / (0.015 * md) : 0; }
    return out;
  }
  function willrCalc(b, n) {
    const hh = highest(b.map((x) => x.high), n), ll = lowest(b.map((x) => x.low), n);
    return b.map((x, i) => (hh[i] == null ? null : hh[i] === ll[i] ? -50 : -100 * (hh[i] - x.close) / (hh[i] - ll[i])));
  }
  function mfiCalc(b, n) {
    const tp = b.map((x) => (x.high + x.low + x.close) / 3); const out = N(b.length);
    for (let i = n; i < b.length; i++) {
      let pos = 0, neg = 0;
      for (let j = i - n + 1; j <= i; j++) { const f = tp[j] * (b[j].volume || 0); if (tp[j] > tp[j - 1]) pos += f; else if (tp[j] < tp[j - 1]) neg += f; }
      out[i] = neg === 0 ? 100 : 100 - 100 / (1 + pos / neg);
    }
    return out;
  }
  function obvCalc(b) { const o = []; let s = 0; b.forEach((x, i) => { if (i) { if (x.close > b[i - 1].close) s += x.volume || 0; else if (x.close < b[i - 1].close) s -= x.volume || 0; } o.push(s); }); return o; }
  function vwapCalc(b, anchor, source, nbars) {
    const v = src(b, source || 'hlc3'); const out = []; let key = null, pv = 0, vol = 0;
    if (anchor === 'nbars') { for (let i = 0; i < b.length; i++) { let a = 0, w = 0; for (let j = Math.max(0, i - nbars + 1); j <= i; j++) { a += v[j] * (b[j].volume || 0); w += b[j].volume || 0; } out.push(w ? a / w : v[i]); } return out; }
    b.forEach((bar, i) => { const k = anchorKey(bar.time, anchor); if (k !== key) { key = k; pv = 0; vol = 0; } pv += v[i] * (bar.volume || 0); vol += bar.volume || 0; out.push(vol > 0 ? pv / vol : v[i]); });
    return out;
  }
  function donchianCalc(b, n) { const u = highest(b.map((x) => x.high), n), l = lowest(b.map((x) => x.low), n); return { upper: u, lower: l, middle: u.map((x, i) => (x == null ? null : (x + l[i]) / 2)) }; }
  function supertrendCalc(b, n, m) {
    const atr = atrCalc(b, n); const line = N(b.length), dir = N(b.length);
    let fu = null, fd = null, d = 0;
    for (let i = 0; i < b.length; i++) {
      if (atr[i] == null) continue;
      const hl2 = (b[i].high + b[i].low) / 2; const bu = hl2 - m * atr[i], bd = hl2 + m * atr[i];
      if (fu == null) { fu = bu; fd = bd; d = b[i].close > hl2 ? 1 : -1; }
      else {
        const pc = b[i - 1].close; const pfu = fu, pfd = fd;
        fu = bu > pfu || pc < pfu ? bu : pfu; fd = bd < pfd || pc > pfd ? bd : pfd;
        if (d === -1 && b[i].close > pfd) d = 1; else if (d === 1 && b[i].close < pfu) d = -1;
      }
      line[i] = d === 1 ? fu : fd; dir[i] = d;
    }
    return { line, dir };
  }
  function psarCalc(b, step, max) {
    const sar = N(b.length), dir = N(b.length); if (b.length < 2) return { sar, dir };
    let up = b[1].close >= b[0].close; let s = up ? b[0].low : b[0].high; let ep = up ? b[0].high : b[0].low; let af = step;
    for (let i = 1; i < b.length; i++) {
      s = s + af * (ep - s);
      if (up) {
        s = Math.min(s, b[i - 1].low, i > 1 ? b[i - 2].low : b[i - 1].low);
        if (b[i].low < s) { up = false; s = ep; ep = b[i].low; af = step; }
        else if (b[i].high > ep) { ep = b[i].high; af = Math.min(af + step, max); }
      } else {
        s = Math.max(s, b[i - 1].high, i > 1 ? b[i - 2].high : b[i - 1].high);
        if (b[i].high > s) { up = true; s = ep; ep = b[i].high; af = step; }
        else if (b[i].low < ep) { ep = b[i].low; af = Math.min(af + step, max); }
      }
      sar[i] = s; dir[i] = up ? 1 : -1;
    }
    return { sar, dir };
  }
  function adxCalc(b, n) {
    const L = b.length; const pdi = N(L), mdi = N(L), adx = N(L), dx = N(L);
    let trS = 0, pS = 0, mS = 0;
    for (let i = 1; i < L; i++) {
      const up = b[i].high - b[i - 1].high, dn = b[i - 1].low - b[i].low;
      const pdm = up > dn && up > 0 ? up : 0, mdm = dn > up && dn > 0 ? dn : 0;
      const tr = Math.max(b[i].high - b[i].low, Math.abs(b[i].high - b[i - 1].close), Math.abs(b[i].low - b[i - 1].close));
      if (i <= n) { trS += tr; pS += pdm; mS += mdm; } else { trS = trS - trS / n + tr; pS = pS - pS / n + pdm; mS = mS - mS / n + mdm; }
      if (i >= n) { pdi[i] = trS ? 100 * pS / trS : 0; mdi[i] = trS ? 100 * mS / trS : 0; const s = pdi[i] + mdi[i]; dx[i] = s ? 100 * Math.abs(pdi[i] - mdi[i]) / s : 0; }
    }
    let prev = null;
    for (let i = n; i < L; i++) {
      if (i === 2 * n - 1) { let s = 0; for (let j = n; j <= i; j++) s += dx[j]; prev = s / n; adx[i] = prev; }
      else if (i > 2 * n - 1) { prev = (prev * (n - 1) + dx[i]) / n; adx[i] = prev; }
    }
    return { adx, pdi, mdi };
  }
  function keltnerCalc(b, n, an, m) {
    const mid = ema(b.map((x) => x.close), n), atr = atrCalc(b, an);
    return { middle: mid, upper: mid.map((x, i) => (x == null || atr[i] == null ? null : x + m * atr[i])), lower: mid.map((x, i) => (x == null || atr[i] == null ? null : x - m * atr[i])) };
  }
  function heikinAshi(bars) {
    const out = []; let po = null, pc = null;
    for (const b of bars) {
      const c = (b.open + b.high + b.low + b.close) / 4; const o = po == null ? (b.open + b.close) / 2 : (po + pc) / 2;
      out.push({ time: b.time, open: o, high: Math.max(b.high, o, c), low: Math.min(b.low, o, c), close: c, volume: b.volume });
      po = o; pc = c;
    }
    return out;
  }
  function zigzagCalc(b, devPct, depth) {
    const out = N(b.length); const piv = [];
    let dir = 0, ei = 0, ev = b.length ? b[0].close : 0;
    for (let i = 1; i < b.length; i++) {
      const h = b[i].high, l = b[i].low;
      if (dir >= 0) {
        if (h > ev || dir === 0 && h > ev) { ev = h; ei = i; if (!dir) dir = 1; }
        if ((ev - l) / ev * 100 >= devPct && i - ei >= Math.min(depth, 1)) { piv.push({ i: ei, p: ev, hi: true }); dir = -1; ev = l; ei = i; }
      } else {
        if (l < ev) { ev = l; ei = i; }
        if ((h - ev) / ev * 100 >= devPct && i - ei >= Math.min(depth, 1)) { piv.push({ i: ei, p: ev, hi: false }); dir = 1; ev = h; ei = i; }
      }
    }
    if (b.length) piv.push({ i: ei, p: ev, hi: dir > 0, live: true });
    // enforce depth: drop pivots closer than `depth` bars, keeping the more extreme one
    const clean = [];
    for (const p of piv) {
      const last = clean[clean.length - 1];
      if (last && p.i - last.i < depth && last.hi === p.hi) { if ((p.hi && p.p > last.p) || (!p.hi && p.p < last.p)) clean[clean.length - 1] = p; continue; }
      clean.push(p);
    }
    clean.forEach((p) => { out[p.i] = p.p; });
    return { zz: out, pivots: clean };
  }

  // regime helper: map a numeric classifier to bg tokens
  const bgOf = (arr, f) => arr.map((x, i) => (x == null ? null : f(x, i)));
  function hurst(v, n) {
    const out = N(v.length); const ret = v.map((x, i) => (i ? Math.log(x / v[i - 1]) : 0));
    for (let i = n; i < v.length; i += 1) {
      const rs = (len) => { let acc = 0, cnt = 0; for (let s = i - n + 1; s + len - 1 <= i; s += len) { let m = 0; for (let k = s; k < s + len; k++) m += ret[k]; m /= len; let cum = 0, mx = -Infinity, mn = Infinity, sd = 0; for (let k = s; k < s + len; k++) { cum += ret[k] - m; mx = Math.max(mx, cum); mn = Math.min(mn, cum); sd += (ret[k] - m) ** 2; } sd = Math.sqrt(sd / len); if (sd > 0) { acc += (mx - mn) / sd; cnt++; } } return cnt ? acc / cnt : null; };
      const a = rs(Math.floor(n / 4)), c = rs(n);
      if (a && c) out[i] = Math.log(c / a) / Math.log(4);
    }
    return out;
  }
  function choppiness(b, n) {
    const tr = trueRange(b); const hh = highest(b.map((x) => x.high), n), ll = lowest(b.map((x) => x.low), n); const out = N(b.length);
    for (let i = n - 1; i < b.length; i++) { let s = 0; for (let j = i - n + 1; j <= i; j++) s += tr[j]; const r = hh[i] - ll[i]; out[i] = r > 0 ? 100 * Math.log10(s / r) / Math.log10(n) : null; }
    return out;
  }

  // ---------- definitions ----------
  const T = (vi, en) => ({ vi, en: en || vi });
  const SRC = { t: 'select', k: 'source', l: T('Nguồn', 'Source'), d: 'close', o: ['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4'] };
  const LEN = (d, k = 'length', l) => ({ t: 'int', k, l: l || T('Độ dài', 'Length'), d, min: 1, max: 1000 });
  const INT = (k, vi, en, d, min = 1, max = 500) => ({ t: 'int', k, l: T(vi, en), d, min, max });
  const FLT = (k, vi, en, d, min = 0, max = 100, step = 0.1) => ({ t: 'float', k, l: T(vi, en), d, min, max, step });
  const SEL = (k, vi, en, d, o) => ({ t: 'select', k, l: T(vi, en), d, o });
  const BOOL = (k, vi, en, d) => ({ t: 'bool', k, l: T(vi, en), d });
  const SMC_COL = { fvgUp: '#26a69a', fvgDn: '#ef5350', ifvgUp: '#00bfa5', ifvgDn: '#ff5252', obUp: '#2962ff', obDn: '#ff6d00', struct: '#facc15', choch: '#ff6d00', swing: '#787b86', eqh: '#ab47bc', eql: '#ab47bc', prem: '#ef5350', disc: '#26a69a' };
  const P = (k, l, c, extra) => Object.assign({ k, l, c, w: 2 }, extra || {});
  const regime = (id, short, vi, en, inputs, f) => ({ id, short, name: T(vi, en), pane: 'main', cat: 'regime', inputs, plots: [{ k: 'bg', l: 'Regime', c: 'up', t: 'bg' }], calc: f });

  const DEFS = [
    // ----- Trend & MA -----
    { id: 'SMA', short: 'SMA', name: T('Trung bình động đơn giản (SMA)', 'Simple Moving Average'), pane: 'main', cat: 'trend', syn: 'ma trung binh', inputs: [LEN(20), SRC], plots: [P('ma', 'SMA', '--color-mark')], calc: (b, p) => ({ ma: sma(src(b, p.source), p.length) }) },
    { id: 'EMA', short: 'EMA', name: T('Trung bình động hàm mũ (EMA)', 'Exponential Moving Average'), pane: 'main', cat: 'trend', syn: 'ma', inputs: [LEN(9), SRC], plots: [P('ma', 'EMA', '--color-nav')], calc: (b, p) => ({ ma: ema(src(b, p.source), p.length) }) },
    { id: 'WMA', short: 'WMA', name: T('Trung bình động có trọng số (WMA)', 'Weighted Moving Average'), pane: 'main', cat: 'trend', inputs: [LEN(20), SRC], plots: [P('ma', 'WMA', '--color-info')], calc: (b, p) => ({ ma: wma(src(b, p.source), p.length) }) },
    { id: 'HMA', short: 'HMA', name: T('Trung bình động Hull (HMA)', 'Hull Moving Average'), pane: 'main', cat: 'trend', inputs: [LEN(20), SRC], plots: [P('ma', 'HMA', '--color-violet')], calc: (b, p) => ({ ma: hma(src(b, p.source), p.length) }) },
    { id: 'VWMA', short: 'VWMA', name: T('Trung bình động theo khối lượng (VWMA)', 'Volume Weighted Moving Average'), pane: 'main', cat: 'trend', inputs: [LEN(20), SRC], plots: [P('ma', 'VWMA', '--color-warn')], calc: (b, p) => ({ ma: vwma(src(b, p.source), b.map((x) => x.volume || 0), p.length) }) },
    {
      id: 'MACROSS', short: 'MA Cross', name: T('Giao cắt MA (tín hiệu mua/bán)', 'MA Cross (buy/sell signals)'), pane: 'main', cat: 'trend', syn: 'cat',
      inputs: [SEL('type', 'Loại MA', 'MA type', 'ema', ['ema', 'sma', 'wma', 'hma']), INT('fast', 'MA nhanh', 'Fast', 9), INT('slow', 'MA chậm', 'Slow', 21), SRC],
      plots: [P('fast', 'Fast', '--color-nav'), P('slow', 'Slow', '--color-warn')],
      calc: (b, p) => { const v = src(b, p.source); const f = maOf(p.type, v, p.fast), s = maOf(p.type, v, p.slow); const markers = []; for (let i = 1; i < b.length; i++) { if ([f[i], s[i], f[i - 1], s[i - 1]].some((x) => x == null)) continue; if (f[i - 1] <= s[i - 1] && f[i] > s[i]) markers.push({ i, pos: 'below', shape: 'up', color: 'up', text: 'Buy' }); if (f[i - 1] >= s[i - 1] && f[i] < s[i]) markers.push({ i, pos: 'above', shape: 'down', color: 'down', text: 'Sell' }); } return { fast: f, slow: s, markers }; },
    },
    {
      id: 'ICHIMOKU', short: 'Ichimoku', name: T('Mây Ichimoku', 'Ichimoku Cloud'), pane: 'main', cat: 'trend', syn: 'may',
      inputs: [INT('conv', 'Tenkan', 'Conversion', 9), INT('base', 'Kijun', 'Base', 26), INT('spanB', 'Span B', 'Span B', 52), INT('disp', 'Dịch chuyển', 'Displacement', 26)],
      plots: [P('tenkan', 'Tenkan', '--color-info', { w: 1 }), P('kijun', 'Kijun', '--color-down', { w: 1 }), P('spanA', 'Span A', 'up', { w: 1 }), P('spanB', 'Span B', 'down', { w: 1 }), P('chikou', 'Chikou', '--color-ink-dim', { w: 1 })],
      fills: [['spanA', 'spanB', 'cloud', 0.12]],
      calc: (b, p) => { const mid = (n) => { const h = highest(b.map((x) => x.high), n), l = lowest(b.map((x) => x.low), n); return h.map((x, i) => (x == null ? null : (x + l[i]) / 2)); }; const t = mid(p.conv), k = mid(p.base); const a = t.map((x, i) => (x == null || k[i] == null ? null : (x + k[i]) / 2)); return { tenkan: t, kijun: k, spanA: shift(a, p.disp - 1), spanB: shift(mid(p.spanB), p.disp - 1), chikou: shift(b.map((x) => x.close), -(p.disp - 1)) }; },
    },
    { id: 'SUPERTREND', short: 'Supertrend', name: T('Supertrend', 'Supertrend'), pane: 'main', cat: 'trend', inputs: [INT('period', 'Chu kỳ ATR', 'ATR period', 10), FLT('mult', 'Hệ số', 'Multiplier', 3, 0.1, 20)], plots: [P('line', 'Supertrend', 'up', { colored: true })], calc: (b, p) => { const r = supertrendCalc(b, p.period, p.mult); const markers = []; for (let i = 1; i < b.length; i++) if (r.dir[i - 1] != null && r.dir[i] !== r.dir[i - 1]) markers.push({ i, pos: r.dir[i] > 0 ? 'below' : 'above', shape: r.dir[i] > 0 ? 'up' : 'down', color: r.dir[i] > 0 ? 'up' : 'down' }); return { line: r.line, lineColor: r.dir.map((d) => (d == null ? null : d > 0 ? 'up' : 'down')), dir: r.dir, markers }; } },
    { id: 'PSAR', short: 'SAR', name: T('Parabolic SAR', 'Parabolic SAR'), pane: 'main', cat: 'trend', inputs: [FLT('step', 'Bước', 'Step', 0.02, 0.001, 1, 0.001), FLT('max', 'Tối đa', 'Maximum', 0.2, 0.01, 1, 0.01)], plots: [P('sar', 'SAR', '--color-info', { t: 'dots', colored: true })], calc: (b, p) => { const r = psarCalc(b, p.step, p.max); return { sar: r.sar, sarColor: r.dir.map((d) => (d == null ? null : d > 0 ? 'up' : 'down')), dir: r.dir }; } },
    { id: 'ALLIGATOR', short: 'Alligator', name: T('Cá sấu Williams (Alligator)', 'Williams Alligator'), pane: 'main', cat: 'trend', inputs: [INT('jaw', 'Hàm', 'Jaw', 13), INT('teeth', 'Răng', 'Teeth', 8), INT('lips', 'Môi', 'Lips', 5)], plots: [P('jaw', 'Jaw', '--color-info', { w: 1 }), P('teeth', 'Teeth', '--color-down', { w: 1 }), P('lips', 'Lips', 'up', { w: 1 })], calc: (b, p) => { const v = src(b, 'hl2'); return { jaw: shift(rma(v, p.jaw), 8), teeth: shift(rma(v, p.teeth), 5), lips: shift(rma(v, p.lips), 3) }; } },
    { id: 'LINREG', short: 'LinReg', name: T('Kênh hồi quy tuyến tính', 'Linear Regression Channel'), pane: 'main', cat: 'trend', syn: 'hoi quy', inputs: [LEN(100), FLT('dev', 'Độ lệch', 'Deviation', 2, 0.1, 10)], plots: [P('mid', 'Mid', '--color-info', { w: 1 }), P('upper', 'Upper', '--color-ink-dim', { w: 1 }), P('lower', 'Lower', '--color-ink-dim', { w: 1 })], fills: [['upper', 'lower', '--color-info', 0.06]], calc: (b, p) => { const v = b.map((x) => x.close); const n = Math.min(p.length, b.length); const mid = N(b.length), up = N(b.length), lo = N(b.length); if (n >= 2) { const e = b.length - 1; const r = linregAt(v, e, n); let sd = 0; for (let k = 0; k < n; k++) sd += (v[e - n + 1 + k] - (r.icpt + r.slope * k)) ** 2; sd = Math.sqrt(sd / n); for (let k = 0; k < n; k++) { const y = r.icpt + r.slope * k; mid[e - n + 1 + k] = y; up[e - n + 1 + k] = y + p.dev * sd; lo[e - n + 1 + k] = y - p.dev * sd; } } return { mid, upper: up, lower: lo }; } },
    { id: 'LRCANDLE', short: 'LR Candles', name: T('Nến hồi quy tuyến tính', 'Linear Regression Candles'), pane: 'main', cat: 'trend', inputs: [LEN(11), INT('signal', 'Tín hiệu', 'Signal', 7)], plots: [P('candles', 'Candles', 'up', { t: 'candles' }), P('sig', 'Signal', '--color-warn', { w: 1 })], calc: (b, p) => { const o = linreg(src(b, 'open'), p.length), h = linreg(src(b, 'high'), p.length), l = linreg(src(b, 'low'), p.length), c = linreg(src(b, 'close'), p.length); return { candles: c.map((x, i) => (x == null ? null : { open: o[i], high: Math.max(h[i], o[i], x), low: Math.min(l[i], o[i], x), close: x })), sig: sma(c, p.signal) }; } },
    { id: 'UTBOT', short: 'UT Bot', name: T('UT Bot (dừng lỗ ATR + tín hiệu)', 'UT Bot (ATR trailing stop)'), pane: 'main', cat: 'trend', inputs: [FLT('key', 'Độ nhạy', 'Key value', 1, 0.1, 10), INT('atr', 'Chu kỳ ATR', 'ATR period', 10)], plots: [P('stop', 'Trailing stop', '--color-warn', { w: 1, colored: true })], calc: (b, p) => { const atr = atrCalc(b, p.atr); const stop = N(b.length), col = N(b.length); const markers = []; let s = null; for (let i = 0; i < b.length; i++) { if (atr[i] == null) continue; const c = b[i].close, nl = p.key * atr[i]; const pc = i ? b[i - 1].close : c; if (s == null) s = c - nl; else if (c > s && pc > s) s = Math.max(s, c - nl); else if (c < s && pc < s) s = Math.min(s, c + nl); else s = c > s ? c - nl : c + nl; stop[i] = s; col[i] = c > s ? 'up' : 'down'; if (i && stop[i - 1] != null) { if (pc <= stop[i - 1] && c > s) markers.push({ i, pos: 'below', shape: 'up', color: 'up', text: 'Buy' }); if (pc >= stop[i - 1] && c < s) markers.push({ i, pos: 'above', shape: 'down', color: 'down', text: 'Sell' }); } } return { stop, stopColor: col, markers }; } },

    // ----- Oscillators -----
    {
      id: 'RSI', short: 'RSI', name: T('Chỉ số sức mạnh tương đối (RSI)', 'Relative Strength Index'), pane: 'own', cat: 'osc', syn: 'suc manh',
      inputs: [LEN(14), INT('emaLen', 'EMA trên RSI', 'EMA on RSI', 9, 0, 500), INT('wmaLen', 'WMA trên RSI', 'WMA on RSI', 45, 0, 500), SRC, INT('ob', 'Quá mua', 'Overbought', 70, 50, 100), INT('mid', 'Giữa', 'Middle', 50, 0, 100), INT('os', 'Quá bán', 'Oversold', 30, 0, 50)],
      plots: [P('rsi', 'RSI', '--color-violet'), P('ema', 'EMA', '--color-warn', { w: 1, when: (p) => p.emaLen > 0 }), P('wma', 'WMA', '--color-info', { w: 1, when: (p) => p.wmaLen > 0 })],
      levels: (p) => [p.ob, p.mid, p.os], range: [0, 100],
      calc: (b, p) => { const r = rsiCalc(src(b, p.source), p.length); return { rsi: r, ema: p.emaLen > 0 ? ema(r, p.emaLen) : [], wma: p.wmaLen > 0 ? wma(r, p.wmaLen) : [] }; },
    },
    {
      id: 'MACD', short: 'MACD', name: T('MACD', 'MACD'), pane: 'own', cat: 'osc',
      inputs: [INT('fast', 'EMA nhanh', 'Fast length', 12), INT('slow', 'EMA chậm', 'Slow length', 26), INT('signal', 'Tín hiệu', 'Signal length', 9, 1, 200), SRC],
      plots: [P('hist', 'Histogram', 'up', { t: 'hist' }), P('macd', 'MACD', '--color-info'), P('sig', 'Signal', '--color-warn')], levels: () => [0],
      calc: (b, p) => { const r = macdCalc(src(b, p.source), p.fast, p.slow, p.signal); const h = r.hist; r.histColor = h.map((x, i) => (x == null ? null : x >= 0 ? (i && h[i - 1] != null && x < h[i - 1] ? 'upFade' : 'up') : (i && h[i - 1] != null && x > h[i - 1] ? 'downFade' : 'down'))); return r; },
    },
    { id: 'STOCH', short: 'Stoch', name: T('Dao động ngẫu nhiên (Stochastic)', 'Stochastic'), pane: 'own', cat: 'osc', syn: 'ngau nhien', inputs: [INT('k', '%K độ dài', '%K length', 14), INT('ks', '%K làm mượt', '%K smoothing', 3, 1, 50), INT('d', '%D làm mượt', '%D smoothing', 3, 1, 50)], plots: [P('k', '%K', '--color-info'), P('d', '%D', '--color-warn')], levels: () => [80, 50, 20], range: [0, 100], calc: (b, p) => { const r = stochCalc(b, p.k, p.ks, p.d); return { k: r.k, d: r.d }; } },
    { id: 'CCI', short: 'CCI', name: T('Chỉ số kênh hàng hóa (CCI)', 'Commodity Channel Index'), pane: 'own', cat: 'osc', inputs: [LEN(20)], plots: [P('cci', 'CCI', '--color-info')], levels: () => [100, 0, -100], calc: (b, p) => ({ cci: cciCalc(b, p.length) }) },
    { id: 'WILLR', short: '%R', name: T('Williams %R', 'Williams %R'), pane: 'own', cat: 'osc', syn: 'williams', inputs: [LEN(14)], plots: [P('r', '%R', '--color-violet')], levels: () => [-20, -50, -80], range: [-100, 0], calc: (b, p) => ({ r: willrCalc(b, p.length) }) },
    { id: 'ROC', short: 'ROC', name: T('Tốc độ thay đổi (ROC)', 'Rate of Change'), pane: 'own', cat: 'osc', inputs: [LEN(9), SRC], plots: [P('roc', 'ROC', '--color-info')], levels: () => [0], calc: (b, p) => { const v = src(b, p.source); return { roc: v.map((x, i) => (i < p.length || !v[i - p.length] ? null : (x - v[i - p.length]) / v[i - p.length] * 100)) }; } },
    { id: 'MOM', short: 'MOM', name: T('Động lượng (Momentum)', 'Momentum'), pane: 'own', cat: 'osc', syn: 'dong luong', inputs: [LEN(10), SRC], plots: [P('mom', 'MOM', '--color-nav')], levels: () => [0], calc: (b, p) => { const v = src(b, p.source); return { mom: v.map((x, i) => (i < p.length ? null : x - v[i - p.length])) }; } },
    { id: 'AO', short: 'AO', name: T('Awesome Oscillator', 'Awesome Oscillator'), pane: 'own', cat: 'osc', inputs: [INT('fast', 'Nhanh', 'Fast', 5), INT('slow', 'Chậm', 'Slow', 34)], plots: [P('ao', 'AO', 'up', { t: 'hist' })], levels: () => [0], calc: (b, p) => { const v = src(b, 'hl2'); const ao = sub(sma(v, p.fast), sma(v, p.slow)); return { ao, aoColor: ao.map((x, i) => (x == null ? null : i && ao[i - 1] != null && x < ao[i - 1] ? 'down' : 'up')) }; } },
    { id: 'ADX', short: 'ADX', name: T('Chỉ số định hướng trung bình (ADX/DMI)', 'Average Directional Index'), pane: 'own', cat: 'osc', syn: 'dmi xu huong', inputs: [LEN(14)], plots: [P('adx', 'ADX', '--color-warn'), P('pdi', '+DI', 'up', { w: 1 }), P('mdi', '−DI', 'down', { w: 1 })], levels: () => [40, 20], calc: (b, p) => adxCalc(b, p.length) },
    { id: 'TRIX', short: 'TRIX', name: T('TRIX', 'TRIX'), pane: 'own', cat: 'osc', inputs: [LEN(18), INT('signal', 'Tín hiệu', 'Signal', 9)], plots: [P('trix', 'TRIX', '--color-info'), P('sig', 'Signal', '--color-warn', { w: 1 })], levels: () => [0], calc: (b, p) => { const e = ema(ema(ema(b.map((x) => x.close), p.length), p.length), p.length); const t = e.map((x, i) => (x == null || e[i - 1] == null ? null : 10000 * (x - e[i - 1]) / e[i - 1])); return { trix: t, sig: ema(t, p.signal) }; } },
    { id: 'TSI', short: 'TSI', name: T('True Strength Index', 'True Strength Index'), pane: 'own', cat: 'osc', inputs: [INT('long', 'Dài', 'Long', 25), INT('short', 'Ngắn', 'Short', 13), INT('signal', 'Tín hiệu', 'Signal', 13)], plots: [P('tsi', 'TSI', '--color-info'), P('sig', 'Signal', '--color-warn', { w: 1 })], levels: () => [0], calc: (b, p) => { const c = b.map((x) => x.close); const m = c.map((x, i) => (i ? x - c[i - 1] : null)); const n1 = ema(ema(m, p.long), p.short), d1 = ema(ema(m.map((x) => (x == null ? null : Math.abs(x))), p.long), p.short); const t = n1.map((x, i) => (x == null || !d1[i] ? null : 100 * x / d1[i])); return { tsi: t, sig: ema(t, p.signal) }; } },
    { id: 'ULT', short: 'UO', name: T('Ultimate Oscillator', 'Ultimate Oscillator'), pane: 'own', cat: 'osc', inputs: [INT('a', 'Ngắn', 'Fast', 7), INT('b', 'Vừa', 'Middle', 14), INT('c', 'Dài', 'Slow', 28)], plots: [P('uo', 'UO', '--color-violet')], levels: () => [70, 30], range: [0, 100], calc: (b, p) => { const bp = b.map((x, i) => x.close - Math.min(x.low, i ? b[i - 1].close : x.low)); const tr = b.map((x, i) => Math.max(x.high, i ? b[i - 1].close : x.high) - Math.min(x.low, i ? b[i - 1].close : x.low)); const avg = (n, i) => { let s = 0, t = 0; for (let j = i - n + 1; j <= i; j++) { s += bp[j]; t += tr[j]; } return t ? s / t : 0; }; return { uo: b.map((x, i) => (i < p.c ? null : 100 * (4 * avg(p.a, i) + 2 * avg(p.b, i) + avg(p.c, i)) / 7)) }; } },
    { id: 'AROON', short: 'Aroon', name: T('Aroon', 'Aroon'), pane: 'own', cat: 'osc', inputs: [LEN(14)], plots: [P('up', 'Aroon Up', 'up', { w: 1 }), P('down', 'Aroon Down', 'down', { w: 1 })], levels: () => [70, 30], range: [0, 100], calc: (b, p) => { const n = p.length; const up = N(b.length), dn = N(b.length); for (let i = n; i < b.length; i++) { let hi = i, lo = i; for (let j = i - n; j <= i; j++) { if (b[j].high >= b[hi].high) hi = j; if (b[j].low <= b[lo].low) lo = j; } up[i] = 100 * (n - (i - hi)) / n; dn[i] = 100 * (n - (i - lo)) / n; } return { up, down: dn }; } },
    { id: 'ELDER', short: 'Elder', name: T('Elder Ray (sức mua/bán)', 'Elder Ray Index'), pane: 'own', cat: 'osc', inputs: [LEN(13)], plots: [P('bull', 'Bull', 'up', { t: 'hist' }), P('bear', 'Bear', 'down', { t: 'hist' })], levels: () => [0], calc: (b, p) => { const e = ema(b.map((x) => x.close), p.length); return { bull: b.map((x, i) => (e[i] == null ? null : x.high - e[i])), bear: b.map((x, i) => (e[i] == null ? null : x.low - e[i])), bullColor: b.map(() => 'upFade'), bearColor: b.map(() => 'downFade') }; } },
    { id: 'VORTEX', short: 'VI', name: T('Vortex Indicator', 'Vortex Indicator'), pane: 'own', cat: 'osc', inputs: [LEN(14)], plots: [P('vip', 'VI+', 'up', { w: 1 }), P('vim', 'VI−', 'down', { w: 1 })], levels: () => [1], calc: (b, p) => { const n = p.length; const tr = trueRange(b); const vip = N(b.length), vim = N(b.length); for (let i = n; i < b.length; i++) { let a = 0, c = 0, t = 0; for (let j = i - n + 1; j <= i; j++) { a += Math.abs(b[j].high - b[j - 1].low); c += Math.abs(b[j].low - b[j - 1].high); t += tr[j]; } vip[i] = t ? a / t : null; vim[i] = t ? c / t : null; } return { vip, vim }; } },

    // ----- Channels & bands -----
    {
      id: 'BB', short: 'BB', name: T('Dải Bollinger', 'Bollinger Bands'), pane: 'main', cat: 'band', syn: 'bollinger bang',
      inputs: [LEN(20), FLT('mult', 'Độ lệch chuẩn', 'StdDev', 2, 0.1, 10), SRC, FLT('fill', 'Độ đậm nền %', 'Fill %', 8, 0, 100, 1)],
      plots: [P('basis', 'Basis', '--color-warn', { w: 1 }), P('upper', 'Upper', '--color-info', { w: 1 }), P('lower', 'Lower', '--color-info', { w: 1 })], fills: [['upper', 'lower', '--color-info', 'fill']],
      calc: (b, p) => { const v = src(b, p.source), m = sma(v, p.length), sd = stdev(v, p.length, m); return { basis: m, upper: m.map((x, i) => (x == null ? null : x + p.mult * sd[i])), lower: m.map((x, i) => (x == null ? null : x - p.mult * sd[i])) }; },
    },
    { id: 'DONCHIAN', short: 'DC', name: T('Kênh Donchian', 'Donchian Channels'), pane: 'main', cat: 'band', syn: 'donchian kenh', inputs: [LEN(20)], plots: [P('upper', 'Upper', '--color-info', { w: 1 }), P('middle', 'Basis', '--color-warn', { w: 1 }), P('lower', 'Lower', '--color-info', { w: 1 })], fills: [['upper', 'lower', '--color-info', 0.05]], calc: (b, p) => donchianCalc(b, p.length) },
    { id: 'KELTNER', short: 'KC', name: T('Kênh Keltner', 'Keltner Channels'), pane: 'main', cat: 'band', syn: 'keltner kenh', inputs: [LEN(20), INT('atrPeriod', 'Chu kỳ ATR', 'ATR length', 10), FLT('mult', 'Hệ số', 'Multiplier', 2, 0.1, 10)], plots: [P('upper', 'Upper', '--color-nav', { w: 1 }), P('middle', 'Basis', '--color-warn', { w: 1 }), P('lower', 'Lower', '--color-nav', { w: 1 })], fills: [['upper', 'lower', '--color-nav', 0.05]], calc: (b, p) => keltnerCalc(b, p.length, p.atrPeriod, p.mult) },
    { id: 'ENVELOPE', short: 'Env', name: T('Đường bao (Envelope)', 'Envelope'), pane: 'main', cat: 'band', syn: 'duong bao', inputs: [LEN(20), FLT('pct', 'Phần trăm', 'Percent', 2.5, 0.01, 50, 0.01), SRC], plots: [P('upper', 'Upper', '--color-info', { w: 1 }), P('basis', 'Basis', '--color-warn', { w: 1 }), P('lower', 'Lower', '--color-info', { w: 1 })], calc: (b, p) => { const m = sma(src(b, p.source), p.length); return { basis: m, upper: m.map((x) => (x == null ? null : x * (1 + p.pct / 100))), lower: m.map((x) => (x == null ? null : x * (1 - p.pct / 100))) }; } },
    { id: 'CHANDELIER', short: 'CE', name: T('Chandelier Exit', 'Chandelier Exit'), pane: 'main', cat: 'band', inputs: [LEN(22), FLT('mult', 'Hệ số ATR', 'ATR multiplier', 3, 0.1, 10)], plots: [P('long', 'Long stop', 'up', { w: 1, t: 'step' }), P('short', 'Short stop', 'down', { w: 1, t: 'step' })], calc: (b, p) => { const atr = atrCalc(b, p.length); const hh = highest(b.map((x) => x.high), p.length), ll = lowest(b.map((x) => x.low), p.length); return { long: hh.map((x, i) => (x == null || atr[i] == null ? null : x - p.mult * atr[i])), short: ll.map((x, i) => (x == null || atr[i] == null ? null : x + p.mult * atr[i])) }; } },

    // ----- Volatility -----
    { id: 'ATR', short: 'ATR', name: T('Biên độ dao động trung bình (ATR)', 'Average True Range'), pane: 'own', cat: 'vol', syn: 'bien do', inputs: [LEN(14), SEL('smoothing', 'Làm mượt', 'Smoothing', 'rma', ['rma', 'sma', 'ema', 'wma'])], plots: [P('atr', 'ATR', '--color-down')], calc: (b, p) => ({ atr: atrCalc(b, p.length, p.smoothing) }) },
    { id: 'HV', short: 'HV', name: T('Biến động lịch sử (HV, năm hóa)', 'Historical Volatility'), pane: 'own', cat: 'vol', inputs: [LEN(20)], plots: [P('hv', 'HV %', '--color-warn')], calc: (b, p, ctx) => { const r = b.map((x, i) => (i ? Math.log(x.close / b[i - 1].close) : null)); const m = sma(r, p.length); const sd = N(b.length); for (let i = p.length; i < b.length; i++) { let s = 0; for (let j = i - p.length + 1; j <= i; j++) s += (r[j] - m[i]) ** 2; sd[i] = Math.sqrt(s / (p.length - 1 || 1)); } const per = 365 * 86400 / ((ctx && ctx.tfSec) || 86400); return { hv: sd.map((x) => (x == null ? null : x * Math.sqrt(per) * 100)) }; } },
    { id: 'BBW', short: 'BBW', name: T('Độ rộng dải Bollinger (%)', 'Bollinger Band Width'), pane: 'own', cat: 'vol', inputs: [LEN(20), FLT('mult', 'Độ lệch chuẩn', 'StdDev', 2, 0.1, 10)], plots: [P('bbw', 'BBW %', '--color-info')], calc: (b, p) => { const v = b.map((x) => x.close), m = sma(v, p.length), sd = stdev(v, p.length, m); return { bbw: m.map((x, i) => (x == null ? null : 2 * p.mult * sd[i] / x * 100)) }; } },
    { id: 'VOLPCT', short: 'Vol %ile', name: T('Phân vị biến động', 'Volatility Percentile'), pane: 'own', cat: 'vol', inputs: [INT('atr', 'Chu kỳ ATR', 'ATR length', 14), INT('look', 'Cửa sổ', 'Lookback', 100, 10, 2000)], plots: [P('pct', 'Percentile', '--color-violet')], levels: () => [80, 50, 20], range: [0, 100], calc: (b, p) => { const atr = atrCalc(b, p.atr); return { pct: percentRank(atr.map((x, i) => (x == null ? null : x / b[i].close)), p.look) }; } },
    { id: 'CHOP', short: 'CHOP', name: T('Chỉ số Choppiness', 'Choppiness Index'), pane: 'own', cat: 'vol', syn: 'sideway di ngang', inputs: [LEN(14)], plots: [P('chop', 'CHOP', '--color-warn')], levels: () => [61.8, 38.2], range: [0, 100], calc: (b, p) => ({ chop: choppiness(b, p.length) }) },
    { id: 'COMPRESS', short: 'Squeeze', name: T('Nén biến động & phá vỡ', 'Breakout Compression'), pane: 'main', cat: 'vol', syn: 'squeeze nen breakout', inputs: [LEN(20), INT('look', 'Cửa sổ phân vị', 'Percentile lookback', 120, 20, 2000), INT('th', 'Ngưỡng nén (%)', 'Compression threshold %', 20, 1, 60)], plots: [{ k: 'bg', l: 'Compression', c: '--color-warn', t: 'bg' }], calc: (b, p) => { const v = b.map((x) => x.close), m = sma(v, p.length), sd = stdev(v, p.length, m); const w = m.map((x, i) => (x == null ? null : sd[i] / x)); const pr = percentRank(w, p.look); const hh = highest(b.map((x) => x.high), p.length), ll = lowest(b.map((x) => x.low), p.length); const markers = []; let wasC = false; const bg = pr.map((x, i) => { const c = x != null && x <= p.th; if (!c && wasC && i) { if (b[i].close > hh[i - 1]) markers.push({ i, pos: 'below', shape: 'up', color: 'up', text: 'BO' }); else if (b[i].close < ll[i - 1]) markers.push({ i, pos: 'above', shape: 'down', color: 'down', text: 'BD' }); } wasC = c; return c ? 'side' : null; }); return { bg, markers }; } },

    // ----- Volume -----
    { id: 'VOL', short: 'Vol', name: T('Khối lượng (Volume)', 'Volume'), pane: 'main', cat: 'volume', syn: 'khoi luong', inputs: [BOOL('showMa', 'Hiện đường MA', 'Show MA', true), INT('maLength', 'Độ dài MA', 'MA length', 20), SEL('place', 'Vị trí', 'Placement', 'overlay', ['overlay', 'pane'])], plots: [P('vol', 'Volume', 'up', { t: 'hist' }), P('ma', 'MA', '--color-info', { w: 1, when: (p) => p.showMa })], calc: (b, p) => { const vol = b.map((x) => x.volume || 0); return { vol, volColor: b.map((x) => (x.close >= x.open ? 'upVol' : 'downVol')), ma: p.showMa ? sma(vol, p.maLength) : [] }; } },
    { id: 'VWAP', short: 'VWAP', name: T('Giá trung bình theo khối lượng (VWAP)', 'Volume Weighted Average Price'), pane: 'main', cat: 'volume', inputs: [SEL('anchor', 'Chu kỳ neo', 'Anchor period', 'session', ['session', 'week', 'month', 'nbars']), INT('nbars', 'Số nến (N)', 'Bars (N)', 20), Object.assign({}, SRC, { d: 'hlc3' })], plots: [P('vwap', 'VWAP', '--color-violet')], calc: (b, p) => ({ vwap: vwapCalc(b, p.anchor, p.source, p.nbars) }) },
    { id: 'OBV', short: 'OBV', name: T('Khối lượng cân bằng (OBV)', 'On Balance Volume'), pane: 'own', cat: 'volume', inputs: [], plots: [P('obv', 'OBV', '--color-info')], calc: (b) => ({ obv: obvCalc(b) }) },
    { id: 'MFI', short: 'MFI', name: T('Chỉ số dòng tiền (MFI)', 'Money Flow Index'), pane: 'own', cat: 'volume', syn: 'dong tien', inputs: [LEN(14)], plots: [P('mfi', 'MFI', '--color-nav')], levels: () => [80, 20], range: [0, 100], calc: (b, p) => ({ mfi: mfiCalc(b, p.length) }) },
    { id: 'AD', short: 'A/D', name: T('Tích lũy/Phân phối (A/D)', 'Accumulation/Distribution'), pane: 'own', cat: 'volume', syn: 'tich luy phan phoi', inputs: [], plots: [P('ad', 'A/D', '--color-warn')], calc: (b) => { let s = 0; return { ad: b.map((x) => { const r = x.high - x.low; s += r ? ((x.close - x.low) - (x.high - x.close)) / r * (x.volume || 0) : 0; return s; }) }; } },
    { id: 'CMF', short: 'CMF', name: T('Dòng tiền Chaikin (CMF)', 'Chaikin Money Flow'), pane: 'own', cat: 'volume', inputs: [LEN(20)], plots: [P('cmf', 'CMF', '--color-info')], levels: () => [0], calc: (b, p) => { const mfv = b.map((x) => { const r = x.high - x.low; return r ? ((x.close - x.low) - (x.high - x.close)) / r * (x.volume || 0) : 0; }); const out = N(b.length); for (let i = p.length - 1; i < b.length; i++) { let a = 0, v = 0; for (let j = i - p.length + 1; j <= i; j++) { a += mfv[j]; v += b[j].volume || 0; } out[i] = v ? a / v : 0; } return { cmf: out }; } },
    { id: 'DELTA', short: 'Delta', name: T('Delta khối lượng (ước tính mua − bán)', 'Volume Delta (estimated)'), pane: 'own', cat: 'volume', inputs: [BOOL('cum', 'Hiện delta tích lũy', 'Show cumulative delta', true)], plots: [P('delta', 'Delta', 'up', { t: 'hist' }), P('cvd', 'CVD', '--color-warn', { w: 1, when: (p) => p.cum, scale: 'cvd' })], levels: () => [0], calc: (b, p) => { const d = b.map((x) => { const r = x.high - x.low; return r ? (x.volume || 0) * (2 * x.close - x.high - x.low) / r : 0; }); let s = 0; return { delta: d, deltaColor: d.map((x) => (x >= 0 ? 'up' : 'down')), cvd: p.cum ? d.map((x) => (s += x)) : [] }; } },
    { id: 'VPROFILE', short: 'VP', name: T('Hồ sơ khối lượng (vùng nhìn thấy / phiên)', 'Volume Profile (visible range / sessions)'), pane: 'main', cat: 'volume', syn: 'volume profile poc vah val value area vpvr phien',
      inputs: [SEL('mode', 'Chế độ', 'Mode', 'visible', ['visible', 'session']), INT('rows', 'Số hàng giá', 'Price rows', 24, 5, 100), INT('widthPct', 'Độ rộng (%)', 'Width (%)', 30, 10, 60), INT('sessions', 'Số phiên (chế độ phiên)', 'Sessions (session mode)', 5, 1, 15),
        BOOL('poc', 'POC', 'POC', true), BOOL('vaLines', 'Value Area 70% (VAH/VAL)', 'Value Area 70% (VAH/VAL)', true), INT('fillOp', 'Độ đậm cột (%)', 'Row opacity (%)', 45, 5, 100)],
      // colour pickers only; the pane bins the bars of the VISIBLE range (or each session) on every pan/zoom (vpBin)
      plots: [P('upC', 'Up', 'up', { t: 'hist', when: () => false }), P('dnC', 'Down', 'down', { t: 'hist', when: () => false }), P('pocC', 'POC / VA', '#ff9800', { t: 'hist', when: () => false })],
      calc: (b, p) => ({ vp: { mode: p.mode === 'session' ? 'session' : 'visible' } }) },

    // ----- Structure -----
    { id: 'PIVOTHL', short: 'Pivot HL', name: T('Đỉnh/đáy Pivot', 'Pivot Points High/Low'), pane: 'main', cat: 'structure', syn: 'dinh day swing', inputs: [INT('left', 'Trái', 'Left bars', 5), INT('right', 'Phải', 'Right bars', 5)], plots: [], calc: (b, p) => { const r = pivots(b, p.left, p.right); const markers = []; r.ph.forEach((v, i) => { if (v != null) markers.push({ i, pos: 'above', shape: 'down', color: 'down', text: String(+v.toPrecision(6)) }); }); r.pl.forEach((v, i) => { if (v != null) markers.push({ i, pos: 'below', shape: 'up', color: 'up', text: String(+v.toPrecision(6)) }); }); return { markers }; } },
    { id: 'PIVOTS', short: 'Pivots', name: T('Pivot MT4 + CPR (ngày)', 'Pivot Points MT4 + CPR (daily)'), pane: 'main', cat: 'structure', syn: 'cpr pivot', inputs: [SEL('period', 'Chu kỳ', 'Period', 'session', ['session', 'week', 'month']), BOOL('cpr', 'Hiện CPR', 'Show CPR', true)], plots: [P('r3', 'R3', 'down', { w: 1, t: 'step' }), P('r2', 'R2', 'down', { w: 1, t: 'step' }), P('r1', 'R1', 'down', { w: 1, t: 'step' }), P('p', 'P', '--color-warn', { w: 1, t: 'step' }), P('s1', 'S1', 'up', { w: 1, t: 'step' }), P('s2', 'S2', 'up', { w: 1, t: 'step' }), P('s3', 'S3', 'up', { w: 1, t: 'step' }), P('tc', 'TC', '--color-info', { w: 1, t: 'step', when: (q) => q.cpr }), P('bc', 'BC', '--color-info', { w: 1, t: 'step', when: (q) => q.cpr })], fills: [['tc', 'bc', '--color-info', 0.1]], calc: (b, p) => { const keys = ['r3', 'r2', 'r1', 'p', 's1', 's2', 's3', 'tc', 'bc']; const out = Object.fromEntries(keys.map((k) => [k, N(b.length)])); let key = null, cur = null, prev = null; for (let i = 0; i < b.length; i++) { const k = anchorKey(b[i].time, p.period); if (k !== key) { if (cur) prev = cur; key = k; cur = { h: b[i].high, l: b[i].low, c: b[i].close }; } else { cur.h = Math.max(cur.h, b[i].high); cur.l = Math.min(cur.l, b[i].low); cur.c = b[i].close; } if (!prev) continue; const { h, l, c } = prev; const pp = (h + l + c) / 3; const bc = (h + l) / 2; const tc = 2 * pp - bc; const v = { p: pp, r1: 2 * pp - l, s1: 2 * pp - h, r2: pp + (h - l), s2: pp - (h - l), r3: h + 2 * (pp - l), s3: l - 2 * (h - pp), tc: Math.max(tc, bc), bc: Math.min(tc, bc) }; for (const kk of keys) out[kk][i] = v[kk]; } return out; } },
    { id: 'ZIGZAG', short: 'ZigZag', name: T('ZigZag', 'ZigZag'), pane: 'main', cat: 'structure', syn: 'zig zag song', inputs: [FLT('dev', 'Độ lệch %', 'Deviation %', 5, 0.05, 50, 0.05), INT('depth', 'Độ sâu', 'Depth', 10, 1, 200), BOOL('labels', 'Nhãn HH/HL/LH/LL', 'HH/HL/LH/LL labels', true)], plots: [P('zz', 'ZigZag', '--color-warn', { t: 'sparse' })], calc: (b, p) => { const r = zigzagCalc(b, p.dev, p.depth); const markers = []; if (p.labels) { let lh = null, ll = null; r.pivots.forEach((q) => { if (q.live) return; if (q.hi) { markers.push({ i: q.i, pos: 'above', shape: 'none', color: 'down', text: lh == null ? 'H' : q.p > lh ? 'HH' : 'LH' }); lh = q.p; } else { markers.push({ i: q.i, pos: 'below', shape: 'none', color: 'up', text: ll == null ? 'L' : q.p < ll ? 'LL' : 'HL' }); ll = q.p; } }); } return { zz: r.zz, markers }; } },
    { id: 'FRACTAL', short: 'Fractal', name: T('Fractal Williams', 'Williams Fractals'), pane: 'main', cat: 'structure', inputs: [INT('n', 'Số nến mỗi bên', 'Bars each side', 2, 1, 20)], plots: [], calc: (b, p) => { const r = pivots(b, p.n, p.n); const markers = []; r.ph.forEach((v, i) => { if (v != null) markers.push({ i, pos: 'above', shape: 'down', color: 'down' }); }); r.pl.forEach((v, i) => { if (v != null) markers.push({ i, pos: 'below', shape: 'up', color: 'up' }); }); return { markers }; } },
    { id: 'SMC', short: 'SMC', name: T('Smart Money Concepts (BOS/CHoCH, OB, FVG)', 'Smart Money Concepts (BOS/CHoCH, OB, FVG)'), pane: 'main', cat: 'structure', syn: 'smart money bos choch order block fvg ifvg inversion eqh eql liquidity thanh khoan premium discount',
      inputs: [INT('swing', 'Độ dài swing', 'Swing length', 5, 2, 50), INT('maxBoxes', 'Tối đa vùng đang hiện', 'Max active zones shown', 5, 1, 30),
        BOOL('bos', 'BOS (phá cấu trúc)', 'BOS (break of structure)', true), BOOL('choch', 'CHoCH (đảo cấu trúc)', 'CHoCH (change of character)', true), BOOL('swings', 'Swing HH/HL/LH/LL', 'Swing HH/HL/LH/LL', true),
        BOOL('fvg', 'Fair Value Gap', 'Fair Value Gap', true), BOOL('ifvg', 'Inversion FVG', 'Inversion FVG', true), BOOL('ob', 'Order Block', 'Order Block', true),
        BOOL('eqh', 'Thanh khoản đỉnh (EQH)', 'Equal highs liquidity (EQH)', true), BOOL('eql', 'Thanh khoản đáy (EQL)', 'Equal lows liquidity (EQL)', true), BOOL('pdz', 'Premium/Discount', 'Premium/Discount', false),
        INT('fillOp', 'Độ đậm nền vùng (%)', 'Zone fill opacity (%)', 14, 1, 100)],
      // colour pickers only (no series): the pane reads inst.colors[ck] / inst.opac[ck] when it draws the SMC geometry
      plots: [['fvgUp', 'FVG ↑'], ['fvgDn', 'FVG ↓'], ['ifvgUp', 'IFVG ↑'], ['ifvgDn', 'IFVG ↓'], ['obUp', 'OB ↑'], ['obDn', 'OB ↓'], ['struct', 'BOS'], ['choch', 'CHoCH'], ['swing', 'Swing'], ['eqh', 'EQH'], ['eql', 'EQL'], ['prem', 'Premium'], ['disc', 'Discount']].map(([k, l]) => P(k, l, SMC_COL[k], { t: 'hist', when: () => false })),
      calc: (b, p) => smcCalc(b, p) },
    { id: 'HTF', short: 'HTF', name: T('Nến khung lớn (HTF)', 'Higher-timeframe candles'), pane: 'main', cat: 'structure', syn: 'khung lon htf', inputs: [SEL('tf', 'Khung', 'Timeframe', '1d', ['1h', '4h', '1d', '1w', '1M']), INT('count', 'Số nến', 'Candles', 20, 1, 200)], plots: [], calc: (b, p) => htfCalc(b, p) },

    // ----- Regimes (background shading on the price pane) -----
    regime('RG_TREND', 'Trend Regime', 'Trạng thái xu hướng (EMA 50/200)', 'Trend regime (EMA 50/200)', [INT('fast', 'EMA nhanh', 'Fast EMA', 50), INT('slow', 'EMA chậm', 'Slow EMA', 200)], (b, p) => { const c = b.map((x) => x.close); const f = ema(c, p.fast), s = ema(c, p.slow); return { bg: bgOf(s, (x, i) => (c[i] > f[i] && f[i] > x ? 'up' : c[i] < f[i] && f[i] < x ? 'down' : 'side')) }; }),
    regime('RG_ADX', 'ADX Regime', 'Trạng thái ADX (xu hướng/đi ngang)', 'ADX regime (trend / range)', [LEN(14), INT('trend', 'Ngưỡng xu hướng', 'Trend level', 25), INT('range', 'Ngưỡng đi ngang', 'Range level', 20)], (b, p) => { const r = adxCalc(b, p.length); return { bg: bgOf(r.adx, (x, i) => (x >= p.trend ? (r.pdi[i] >= r.mdi[i] ? 'up' : 'down') : x <= p.range ? 'side' : null)) }; }),
    regime('RG_VOL', 'Vol Regime', 'Trạng thái biến động (phân vị ATR)', 'Volatility regime (ATR percentile)', [INT('atr', 'ATR', 'ATR', 14), INT('look', 'Cửa sổ', 'Lookback', 200, 20, 2000)], (b, p) => { const atr = atrCalc(b, p.atr); const pr = percentRank(atr.map((x, i) => (x == null ? null : x / b[i].close)), p.look); return { bg: bgOf(pr, (x) => (x >= 80 ? 'down' : x <= 20 ? 'side' : null)) }; }),
    regime('RG_SQUEEZE', 'Squeeze', 'Squeeze (Bollinger trong Keltner)', 'Squeeze (Bollinger inside Keltner)', [LEN(20), FLT('bb', 'BB σ', 'BB σ', 2, 0.5, 5), FLT('kc', 'KC ×ATR', 'KC ×ATR', 1.5, 0.5, 5)], (b, p) => { const v = b.map((x) => x.close), m = sma(v, p.length), sd = stdev(v, p.length, m); const k = keltnerCalc(b, p.length, p.length, p.kc); return { bg: bgOf(m, (x, i) => (k.upper[i] != null && x + p.bb * sd[i] < k.upper[i] && x - p.bb * sd[i] > k.lower[i] ? 'side' : null)) }; }),
    regime('RG_CHOP', 'Chop Regime', 'Trạng thái Choppiness', 'Choppiness regime', [LEN(14)], (b, p) => { const ch = choppiness(b, p.length); const c = b.map((x) => x.close); return { bg: bgOf(ch, (x, i) => (x > 61.8 ? 'side' : x < 38.2 ? (c[i] >= c[Math.max(0, i - p.length)] ? 'up' : 'down') : null)) }; }),
    regime('RG_ER', 'ER Regime', 'Hiệu suất xu hướng Kaufman (ER)', 'Kaufman efficiency ratio regime', [LEN(20), FLT('th', 'Ngưỡng', 'Threshold', 0.3, 0.05, 0.95, 0.05)], (b, p) => { const c = b.map((x) => x.close); const er = c.map((x, i) => { if (i < p.length) return null; let s = 0; for (let j = i - p.length + 1; j <= i; j++) s += Math.abs(c[j] - c[j - 1]); return s ? (x - c[i - p.length]) / s : 0; }); return { bg: bgOf(er, (x) => (x >= p.th ? 'up' : x <= -p.th ? 'down' : 'side')) }; }),
    regime('RG_HURST', 'Hurst', 'Số mũ Hurst (xu hướng / hồi quy)', 'Hurst exponent regime', [INT('length', 'Cửa sổ', 'Window', 100, 32, 1000)], (b, p) => { const h = hurst(b.map((x) => x.close), p.length); const c = b.map((x) => x.close); return { bg: bgOf(h, (x, i) => (x > 0.55 ? (c[i] >= c[Math.max(0, i - 20)] ? 'up' : 'down') : x < 0.45 ? 'side' : null)), hurst: h }; }),
    regime('RG_ST', 'ST Regime', 'Trạng thái Supertrend', 'Supertrend regime', [INT('period', 'ATR', 'ATR', 10), FLT('mult', 'Hệ số', 'Multiplier', 3, 0.5, 10)], (b, p) => { const r = supertrendCalc(b, p.period, p.mult); return { bg: bgOf(r.dir, (d) => (d > 0 ? 'up' : 'down')) }; }),
    regime('RG_CLOUD', 'Cloud Regime', 'Trạng thái mây Ichimoku', 'Ichimoku cloud regime', [], (b) => { const mid = (n) => { const h = highest(b.map((x) => x.high), n), l = lowest(b.map((x) => x.low), n); return h.map((x, i) => (x == null ? null : (x + l[i]) / 2)); }; const t = mid(9), k = mid(26); const a = shift(t.map((x, i) => (x == null || k[i] == null ? null : (x + k[i]) / 2)), 25), s = shift(mid(52), 25); return { bg: bgOf(a, (x, i) => (s[i] == null ? null : b[i].close > Math.max(x, s[i]) ? 'up' : b[i].close < Math.min(x, s[i]) ? 'down' : 'side')) }; }),
    regime('RG_RIBBON', 'MA Ribbon', 'Dải MA (8–55) đồng thuận', 'MA ribbon alignment (8–55)', [], (b) => { const c = b.map((x) => x.close); const r = [8, 13, 21, 34, 55].map((n) => ema(c, n)); return { bg: c.map((x, i) => { const v = r.map((a) => a[i]); if (v.some((y) => y == null)) return null; let up = true, dn = true; for (let k = 1; k < v.length; k++) { if (v[k - 1] <= v[k]) up = false; if (v[k - 1] >= v[k]) dn = false; } return up ? 'up' : dn ? 'down' : 'side'; }) }; }),
    regime('RG_RSI', 'RSI Regime', 'Vùng RSI (bò/gấu)', 'RSI regime (bull / bear zones)', [LEN(14), INT('bull', 'Vùng bò', 'Bull above', 55), INT('bear', 'Vùng gấu', 'Bear below', 45)], (b, p) => { const r = rsiCalc(b.map((x) => x.close), p.length); return { bg: bgOf(r, (x) => (x >= p.bull ? 'up' : x <= p.bear ? 'down' : null)) }; }),
    regime('RG_RVOL', 'RVOL Regime', 'Khối lượng tương đối (RVOL)', 'Relative volume regime', [LEN(20), FLT('th', 'Ngưỡng', 'Threshold', 1.5, 1, 10)], (b, p) => { const v = b.map((x) => x.volume || 0); const m = sma(v, p.length); return { bg: bgOf(m, (x, i) => (x && v[i] / x >= p.th ? (b[i].close >= b[i].open ? 'up' : 'down') : null)) }; }),
  ];

  // Volume Profile binning (ledger AUTH-121): rows over [min low, max high] of bars i0..i1, each bar's volume spread over
  // the rows its range overlaps (a zero-span bar evenly), up when close ≥ open; POC = first max row; VA grows from the POC
  // toward the larger neighbour (ties up, an exhausted side counts −1) until ≥ 70 %. Returns null when there is no volume.
  function vpBin(bars, i0, i1, rows) {
    rows = Math.max(1, Math.round(rows) || 24); let min = Infinity, max = -Infinity;
    for (let i = i0; i <= i1; i++) { const b = bars[i]; if (b.low < min) min = b.low; if (b.high > max) max = b.high; }
    if (!isFinite(min) || !isFinite(max)) return null;
    if (!(max > min)) max = min + Math.abs(min || 1) * 1e-4;
    const rowH = (max - min) / rows, up = new Array(rows).fill(0), dn = new Array(rows).fill(0); let total = 0;
    for (let i = i0; i <= i1; i++) {
      const b = bars[i]; const v = b.volume || 0; if (!v) continue;
      const lo = b.low, hi = b.high, isUp = b.close >= b.open, span = hi - lo;
      const r0 = Math.max(0, Math.min(rows - 1, Math.floor((lo - min) / rowH))), r1 = Math.max(0, Math.min(rows - 1, Math.floor((hi - min) / rowH - 1e-9)));
      for (let r = r0; r <= r1; r++) { const part = span > 0 ? (Math.min(hi, min + (r + 1) * rowH) - Math.max(lo, min + r * rowH)) / span : 1 / (r1 - r0 + 1); if (part <= 0) continue; const dv = v * part; if (isUp) up[r] += dv; else dn[r] += dv; total += dv; }
    }
    if (total <= 0) return null;
    const sums = up.map((u, k) => u + dn[k]); let poc = 0, maxV = 0;
    for (let k = 0; k < rows; k++) if (sums[k] > maxV) { maxV = sums[k]; poc = k; }
    let vaLo = poc, vaHi = poc, acc = sums[poc];
    while (acc < total * 0.7 && (vaLo > 0 || vaHi < rows - 1)) { const d = vaLo > 0 ? sums[vaLo - 1] : -1, u = vaHi < rows - 1 ? sums[vaHi + 1] : -1; if (u >= d) { vaHi++; acc += sums[vaHi]; } else { vaLo--; acc += sums[vaLo]; } }
    return { min, max, rowH, up, dn, sums, maxV, total, poc, vaLo, vaHi, pocPrice: min + (poc + 0.5) * rowH, vah: min + (vaHi + 1) * rowH, val: min + vaLo * rowH };
  }
  // fixed-range profile (drawing tool + legacy callers): same binning / POC / 70 % VA rules as vpBin, row objects for drawing
  function volumeProfile(b, i1, i2, rows) {
    if (i2 < i1 || !b.length) return null;
    const q = vpBin(b, i1, i2, rows); if (!q) return null;
    const R = q.sums.map((v, k) => ({ lo: q.min + k * q.rowH, hi: q.min + (k + 1) * q.rowH, vol: v, buy: q.up[k] }));
    return { rows: R, poc: q.pocPrice, vah: q.vah, val: q.val, i1, i2, total: q.total };
  }
  // ----- SMC (ledger AUTH-132…138): swings, BOS/CHoCH, order blocks, FVG + inversion FVG, equal highs/lows,
  // premium/discount, and the "nearest active zones" budget with one reserved slot per kind. Index-based (i = bar index).
  function smcCompute(bars, p) {
    const n = bars.length, L = Math.max(2, Math.round(p.swingLen || p.swing || 5));
    let fvg = [], ifvg = [], ob = [], struct = [], liq = [], swings = []; const pdz = [];
    const empty = { fvg, ifvg, ob, pdz, struct, liq, swings };
    if (n < L * 2 + 3) return empty;
    const ext = n - 1; const phs = [], pls = [];
    for (let i = L; i < n - L; i++) {
      const hi = bars[i].high, lo = bars[i].low; let isH = true, isL = true;
      for (let j = i - L; j <= i + L; j++) { if (j === i) continue; if (bars[j].high >= hi) isH = false; if (bars[j].low <= lo) isL = false; }
      if (isH) phs.push({ idx: i, price: hi }); if (isL) pls.push({ idx: i, price: lo });
    }
    for (let a = 1; a < phs.length; a++) swings.push({ i: phs[a].idx, price: phs[a].price, label: phs[a].price > phs[a - 1].price ? 'HH' : 'LH', high: true });
    for (let a = 1; a < pls.length; a++) swings.push({ i: pls[a].idx, price: pls[a].price, label: pls[a].price < pls[a - 1].price ? 'LL' : 'HL', high: false });
    swings.sort((x, y) => x.i - y.i); if (swings.length > 150) swings = swings.slice(-150);
    let rs = 0; for (let k = 1; k < n; k++) rs += bars[k].high - bars[k].low; const tol = (n > 1 ? rs / (n - 1) : 0) * 0.25;
    for (let e = 1; e < phs.length; e++) if (Math.abs(phs[e].price - phs[e - 1].price) <= tol) { const lv = Math.max(phs[e].price, phs[e - 1].price); let te = ext; for (let z = phs[e].idx + 1; z < n; z++) if (bars[z].high > lv) { te = z; break; } liq.push({ i1: phs[e - 1].idx, i2: te, price: lv, bull: false }); }
    for (let f = 1; f < pls.length; f++) if (Math.abs(pls[f].price - pls[f - 1].price) <= tol) { const lv = Math.min(pls[f].price, pls[f - 1].price); let te = ext; for (let z = pls[f].idx + 1; z < n; z++) if (bars[z].low < lv) { te = z; break; } liq.push({ i1: pls[f - 1].idx, i2: te, price: lv, bull: true }); }
    if (liq.length > 60) liq = liq.slice(-60);
    let trend = 0, lph = null, lpl = null, hp = 0, lp = 0;
    for (let i = 0; i < n; i++) {
      while (hp < phs.length && phs[hp].idx + L <= i) { lph = { idx: phs[hp].idx, price: phs[hp].price, broken: false }; hp++; }
      while (lp < pls.length && pls[lp].idx + L <= i) { lpl = { idx: pls[lp].idx, price: pls[lp].price, broken: false }; lp++; }
      const c = bars[i].close;
      if (lph && !lph.broken && c > lph.price) {
        struct.push({ i1: lph.idx, i2: i, price: lph.price, bull: true, choch: trend === -1 }); lph.broken = true;
        let oi = -1; for (let g = i - 1; g >= lph.idx; g--) if (bars[g].close < bars[g].open) { oi = g; break; }
        if (oi >= 0) { let end = ext, act = true; for (let z = i + 1; z < n; z++) if (bars[z].low <= bars[oi].low) { end = z; act = false; break; } ob.push({ i1: oi, i2: end, top: bars[oi].high, bottom: bars[oi].low, bull: true, active: act }); }
        trend = 1;
      } else if (lpl && !lpl.broken && c < lpl.price) {
        struct.push({ i1: lpl.idx, i2: i, price: lpl.price, bull: false, choch: trend === 1 }); lpl.broken = true;
        let oi = -1; for (let g = i - 1; g >= lpl.idx; g--) if (bars[g].close > bars[g].open) { oi = g; break; }
        if (oi >= 0) { let end = ext, act = true; for (let z = i + 1; z < n; z++) if (bars[z].high >= bars[oi].high) { end = z; act = false; break; } ob.push({ i1: oi, i2: end, top: bars[oi].high, bottom: bars[oi].low, bull: false, active: act }); }
        trend = -1;
      }
    }
    if (struct.length > 80) struct = struct.slice(-80);
    // FVG: the remaining gap shrinks with wicks; the first CLOSED bar that closes beyond the original far edge creates an
    // inversion FVG over the original bounds (a wick sweep alone consumes the gap without an IFVG)
    function trackGap(mid, top, bottom, bull) {
      let remTop = top, remBottom = bottom, active = true, filledAt = ext, inv = -1;
      for (let z = mid + 2; z < n; z++) {
        if (active) { if (bull) remTop = Math.min(remTop, Math.max(bottom, bars[z].low)); else remBottom = Math.max(remBottom, Math.min(top, bars[z].high)); if (remTop <= remBottom) { active = false; filledAt = z; } }
        if (z < n - 1 && (bull ? bars[z].close < bottom : bars[z].close > top)) { inv = z; break; }
      }
      fvg.push({ i1: mid, i2: filledAt, top: remTop, bottom: remBottom, bull, active });
      if (inv < 0) return;
      let iT = top, iB = bottom, iA = true, iE = ext;
      for (let z = inv + 1; z < n; z++) { if (bull) iB = Math.max(iB, Math.min(top, bars[z].high)); else iT = Math.min(iT, Math.max(bottom, bars[z].low)); if (iT <= iB) { iA = false; iE = z; break; } }
      ifvg.push({ i1: inv, i2: iE, top: iT, bottom: iB, bull: !bull, active: iA });
    }
    for (let m = 1; m < n - 1; m++) {
      if (bars[m - 1].high < bars[m + 1].low) trackGap(m, bars[m + 1].low, bars[m - 1].high, true);
      else if (bars[m - 1].low > bars[m + 1].high) trackGap(m, bars[m - 1].low, bars[m + 1].high, false);
    }
    const maxZ = Math.max(1, Math.round(+(p.maxZones || p.maxBoxes) || 5)), last = bars[n - 1].close, hid = p.hidden || {};
    const dist = (x) => (last < x.bottom ? x.bottom - last : last > x.top ? last - x.top : 0);
    let near = [];
    if (!hid.fvg) fvg.forEach((x) => { if (x.active) near.push({ kind: 'fvg', z: x }); });
    if (!hid.ifvg) ifvg.forEach((x) => { if (x.active) near.push({ kind: 'ifvg', z: x }); });
    if (!hid.ob) ob.forEach((x) => { if (x.active) near.push({ kind: 'ob', z: x }); });
    near.sort((a, b) => dist(a.z) - dist(b.z) || b.z.i1 - a.z.i1);
    const reps = [], kinds = {};
    near.forEach((x) => { if (!kinds[x.kind]) { kinds[x.kind] = true; reps.push(x); } });
    if (reps.length <= maxZ) { near.forEach((x) => { if (reps.length < maxZ && reps.indexOf(x) < 0) reps.push(x); }); near = reps; } else near = near.slice(0, maxZ);
    const pick = (k) => near.filter((x) => x.kind === k).map((x) => x.z).sort((a, b) => a.i1 - b.i1);
    fvg = pick('fvg'); ifvg = pick('ifvg'); ob = pick('ob');
    if (phs.length && pls.length) {
      const H = phs[phs.length - 1], Lo = pls[pls.length - 1]; const start = Math.min(H.idx, Lo.idx);
      let valid = H.price > Lo.price && H.idx !== Lo.idx;
      for (let w = start; valid && w < n; w++) if (bars[w].high > H.price || bars[w].low < Lo.price) valid = false;
      if (valid) { const eq = (H.price + Lo.price) / 2; pdz.push({ i1: start, i2: ext, top: H.price, bottom: eq, prem: true }); pdz.push({ i1: start, i2: ext, top: eq, bottom: Lo.price, prem: false }); }
    }
    return { fvg, ifvg, ob, pdz, struct, liq, swings };
  }
  // compute → pane geometry: boxes (fill at fillOp %), dashed segments (BOS/CHoCH [4,3], EQH/EQL [2,2]) and markers.
  // `ck` names the colour key so the pane applies the user's colour/opacity (inst.colors / inst.opac) at draw time.
  function smcCalc(b, p) {
    const on = (k) => p[k] !== false;
    const hidden = { fvg: !on('fvg'), ifvg: !on('ifvg'), ob: !on('ob') };
    const r = smcCompute(b, { swingLen: p.swing, maxZones: p.maxBoxes, hidden });
    const a = Math.max(1, Math.min(100, p.fillOp == null ? 14 : p.fillOp)) / 100;
    const boxes = [], segs = [], markers = [];
    const box = (arr, ckUp, ckDn, kind, isUp) => arr.forEach((x) => { const ck = isUp(x) ? ckUp : ckDn; boxes.push({ i1: x.i1, i2: b.length - 1, p1: x.top, p2: x.bottom, color: SMC_COL[ck], ck, alpha: a, kind }); });
    if (p.pdz === true) box(r.pdz, 'prem', 'disc', 'pdz', (x) => x.prem);
    if (on('fvg')) box(r.fvg, 'fvgUp', 'fvgDn', 'fvg', (x) => x.bull);
    if (on('ifvg')) box(r.ifvg, 'ifvgUp', 'ifvgDn', 'ifvg', (x) => x.bull);
    if (on('ob')) box(r.ob, 'obUp', 'obDn', 'ob', (x) => x.bull);
    r.struct.forEach((x) => {
      if (x.choch ? !on('choch') : !on('bos')) return; const ck = x.choch ? 'choch' : 'struct';
      segs.push({ i1: x.i1, p1: x.price, i2: x.i2, p2: x.price, color: SMC_COL[ck], ck, dash: [4, 3], kind: x.choch ? 'choch' : 'bos' });
      markers.push({ i: x.i2, pos: x.bull ? 'above' : 'below', shape: x.bull ? 'down' : 'up', color: SMC_COL[ck], ck, text: x.choch ? 'CHoCH' : 'BOS' });
    });
    if (on('swings')) r.swings.forEach((x) => markers.push({ i: x.i, pos: x.high ? 'above' : 'below', shape: 'circle', color: SMC_COL.swing, ck: 'swing', text: x.label }));
    r.liq.forEach((x) => { const eqh = !x.bull; if (eqh ? !on('eqh') : !on('eql')) return; const ck = eqh ? 'eqh' : 'eql'; segs.push({ i1: x.i1, p1: x.price, i2: x.i2, p2: x.price, color: SMC_COL[ck], ck, dash: [2, 2], kind: ck }); });
    markers.sort((x, y) => x.i - y.i);
    return { boxes, segs, markers, smc: r };
  }
  function htfCalc(b, p) {
    const sec = { '1h': 3600, '4h': 14400, '1d': 86400, '1w': 604800, '1M': 2592000 }[p.tf] || 86400;
    const key = (t) => (p.tf === '1M' ? (() => { const d = new Date(t * 1000); return d.getUTCFullYear() * 12 + d.getUTCMonth(); })() : p.tf === '1w' ? Math.floor((t - 345600) / 604800) : Math.floor(t / sec));
    const groups = []; let k = null, g = null;
    for (let i = 0; i < b.length; i++) { const kk = key(b[i].time); if (kk !== k) { k = kk; g = { i1: i, i2: i, o: b[i].open, h: b[i].high, l: b[i].low, c: b[i].close }; groups.push(g); } else { g.i2 = i; g.h = Math.max(g.h, b[i].high); g.l = Math.min(g.l, b[i].low); g.c = b[i].close; } }
    const boxes = groups.slice(-p.count).map((q) => ({ i1: q.i1, i2: q.i2, p1: q.h, p2: q.l, body: [q.o, q.c], color: q.c >= q.o ? 'up' : 'down', alpha: 0.08, kind: 'htf' }));
    return { boxes };
  }

  // ----- divergence between price pivots and an oscillator (RSI / MACD line / Stoch %K / OBV / MFI) -----
  // Pivots are taken on the oscillator (strictly above/below every value within ±look, confirmed `look` bars later);
  // consecutive same-type pivots ≤ maxGap bars apart are compared on price: HH+LH = Bear, LH+HH = H.Bear, LL+HL = Bull, HL+LL = H.Bull.
  function computeDivergence(osc, highs, lows, look = 5, mode = 'both', maxGap = 60) {
    const n = osc.length; const hi = [], lo = [];
    const fin = (x) => x != null && Number.isFinite(x);
    for (let i = look; i < n - look; i++) {
      const v = osc[i]; if (!fin(v)) continue;
      let isH = true, isL = true, bad = false;
      for (let j = i - look; j <= i + look; j++) { if (j === i) continue; const w = osc[j]; if (!fin(w)) { bad = true; break; } if (!(v > w)) isH = false; if (!(v < w)) isL = false; }
      if (bad) continue;
      if (isH) hi.push({ idx: i, val: v }); if (isL) lo.push({ idx: i, val: v });
    }
    const reg = mode !== 'hidden', hid = mode !== 'regular'; const lines = [], marks = [];
    const GREEN = '#26a69a', RED = '#ef5350';
    const add = (a, b, kind, bull) => {
      const regular = kind === 'Bull' || kind === 'Bear'; const color = bull ? GREEN : RED;
      lines.push({ color, lineWidth: regular ? 2 : 1, dash: regular ? null : [4, 3], pts: [a, b] });
      marks.push({ idx: b.idx, text: kind, position: bull ? 'belowBar' : 'aboveBar', color });
    };
    for (let k = 1; k < lo.length; k++) {
      const a = lo[k - 1], b = lo[k]; if (b.idx - a.idx > maxGap) continue; const pa = lows[a.idx], pb = lows[b.idx];
      if (reg && pb < pa && b.val > a.val) add(a, b, 'Bull', true); else if (hid && pb > pa && b.val < a.val) add(a, b, 'H.Bull', true);
    }
    for (let k = 1; k < hi.length; k++) {
      const a = hi[k - 1], b = hi[k]; if (b.idx - a.idx > maxGap) continue; const pa = highs[a.idx], pb = highs[b.idx];
      if (reg && pb > pa && b.val < a.val) add(a, b, 'Bear', false); else if (hid && pb < pa && b.val > a.val) add(a, b, 'H.Bear', false);
    }
    const count = marks.length; marks.sort((x, y) => x.idx - y.idx);
    const gap = Math.max(look, 4); const lastAt = {}; const kept = [];
    for (const m of marks) { if (lastAt[m.position] != null && m.idx - lastAt[m.position] <= gap) continue; lastAt[m.position] = m.idx; kept.push(m); }
    return { pivots: { hi, lo }, count, lines, marks: kept };
  }
  const DIV_KEYS = { RSI: 'rsi', MACD: 'macd', STOCH: 'k', OBV: 'obv', MFI: 'mfi' };
  for (const d of DEFS) {
    const key = DIV_KEYS[d.id]; if (!key) continue;
    d.inputs = d.inputs.concat([BOOL('div', 'Hiện phân kỳ', 'Show divergences', false), SEL('divType', 'Loại phân kỳ', 'Divergence type', 'both', ['regular', 'hidden', 'both']), INT('divLook', 'Độ nhạy pivot (2–50)', 'Pivot sensitivity (2–50)', 5, 2, 50)]);
    const calc = d.calc;
    d.calc = (b, p, c) => { const out = calc(b, p, c); if (p.div && out[key]) out.div = computeDivergence(out[key], b.map((x) => x.high), b.map((x) => x.low), p.divLook || 5, p.divType || 'both'); return out; };
  }

  const BY_ID = Object.fromEntries(DEFS.map((d) => [d.id, d]));
  const CATS = ['trend', 'osc', 'band', 'vol', 'volume', 'structure', 'regime'];
  function defaults(id) { const d = BY_ID[id]; const p = {}; if (d) d.inputs.forEach((i) => { p[i.k] = i.d; }); return p; }
  function search(q, lang) {
    const f = String(q || '').trim().toLowerCase(); if (!f) return DEFS.slice();
    return DEFS.filter((d) => [d.id, d.short, d.name.vi, d.name.en, d.syn || ''].join(' ').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(f.normalize('NFD').replace(/[̀-ͯ]/g, '')) || (f === 'rsi' && d.id === 'RG_HURST'));
  }
  // sub-pane precision from the median magnitude of the last 2000 points
  function panePrecision(arr) {
    const v = []; for (let i = Math.max(0, arr.length - 2000); i < arr.length; i++) if (arr[i] != null && isFinite(arr[i])) v.push(Math.abs(arr[i]));
    if (!v.length) return 2; v.sort((a, b) => a - b); const med = v[v.length >> 1] || 1;
    return Math.min(10, Math.max(2, 1 - Math.floor(Math.log10(med))));
  }

  return {
    DEFS, BY_ID, CATS, defaults, search, heikinAshi, panePrecision, volumeProfile, vpBin, smcCompute,
    sma, ema, rma, wma, hma, vwma, stdev, highest, lowest, trueRange, smaPartial,
    rsiCalc, macdCalc, atrCalc, stochCalc, cciCalc, willrCalc, mfiCalc, obvCalc, vwapCalc, donchianCalc, supertrendCalc, psarCalc, adxCalc, keltnerCalc, zigzagCalc, computeDivergence,
    src,
  };
});
