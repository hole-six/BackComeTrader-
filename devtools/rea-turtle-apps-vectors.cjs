// Generates docs/research/rea/turtle-apps/test-vectors.json from the formulas written in LEDGER.md
// (independent re-implementation of the specified behaviour; no third-party code). The vectors were then
// cross-checked against the reference app's observed functions in a scratch-only harness.
// Usage: node devtools/rea-turtle-apps-vectors.cjs [outPath]
const fs = require('fs');
const out = process.argv[2] || require('path').join(__dirname, '..', 'docs/research/rea/turtle-apps/test-vectors.json');

// ---------- spec implementations ----------
const unit = k => (k || '').replace(/[0-9]/g, '');
const tfMins = k => (parseInt(k, 10) || 1) * ({ m: 1, h: 60, d: 1440, w: 10080, M: 43200 }[unit(k)] || 1);
const tfSecs = k => tfMins(k) * 60;
const LADDER = [['1d', 86400], ['4h', 14400], ['1h', 3600], ['15m', 900], ['5m', 300], ['1m', 60]];
function calcTfBase(tf) { const s = tfSecs(tf); for (const [b, sec] of LADDER) if (s >= sec && s % sec === 0) return { base: b, mult: s / sec }; return { base: '1m', mult: Math.max(1, tfMins(tf)) }; }
const TFMAP = { '1m': ['1m', 1], '3m': ['1m', 3], '5m': ['5m', 1], '15m': ['15m', 1], '30m': ['15m', 2], '1h': ['1h', 1], '2h': ['1h', 2], '3h': ['1h', 3], '4h': ['4h', 1], '6h': ['1h', 6], '8h': ['1h', 8], '12h': ['1h', 12] };
const tfBase = tf => TFMAP[tf] ? { base: TFMAP[tf][0], mult: TFMAP[tf][1] } : calcTfBase(tf);
function gateSec(kind) { return kind === 'macro' ? 86400 : (kind === 'stock' || kind === 'index' || kind === 'usstock') ? 3600 : kind === 'derivative' ? 900 : 0; }
const tfGate = (tf, kind) => tfSecs(tf) >= gateSec(kind);
const TF_CAT = k => ({ m: 'MINUTES', h: 'HOURS', d: 'DAYS', w: 'WEEKS' }[unit(k)] || 'MONTHS');
function tfVisMatch(tv, tf) { if (!tv) return true; const c = tv[TF_CAT(tf)]; if (!c) return true; if (c.on === false) return false; let n = parseInt(tf, 10); if (!(n > 0)) n = 1; return n >= (c.min ?? 0) && n <= (c.max ?? 1e9); }
function pricePrec(v, src, cross) { const a = Math.abs(+v) || 0; if (src === 'forex') return a >= 1000 ? 2 : a >= 50 ? 3 : 5; if (cross) return a >= 0.01 ? 5 : 8; if (a >= 1000) return 2; if (a >= 1) return 3; if (a >= 0.01) return 5; return 8; }
function fmt(v, src, cross) { if (v == null || isNaN(v)) return '—'; const a = Math.abs(v); let max; if (src === 'forex') max = a >= 1000 ? 2 : a >= 50 ? 3 : 5; else if (cross) max = a >= 0.01 ? 5 : 8; else max = a >= 1000 ? 1 : a >= 1 ? 3 : a >= 0.01 ? 5 : a >= 0.0001 ? 6 : 8; return v.toLocaleString('en-US', { maximumFractionDigits: max }); }
function fmtVol(v) { if (v == null || !isFinite(v)) return '—'; const a = Math.abs(v); if (a >= 1e9) return (v / 1e9).toFixed(2) + 'B'; if (a >= 1e6) return (v / 1e6).toFixed(2) + 'M'; if (a >= 1e3) return (v / 1e3).toFixed(2) + 'K'; return v.toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function fmtDur(sec) { sec = Math.abs(Math.round(sec)); const d = Math.floor(sec / 86400); sec -= d * 86400; const h = Math.floor(sec / 3600); sec -= h * 3600; const m = Math.floor(sec / 60); if (d) return d + 'd ' + h + 'h'; if (h) return h + 'h ' + m + 'm'; if (m) return m + 'm'; return sec + 's'; }
function fmtCountdown(n) { if (n < 60) return '0:' + String(Math.floor(n)).padStart(2, '0'); if (n < 3600) return Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0'); const h = Math.floor(n / 3600); if (h >= 24) return Math.floor(h / 24) + 'd ' + (h % 24) + 'h'; return h + 'h ' + Math.floor(n % 3600 / 60) + 'm'; }
function countdownRemain(tf, now) { const u = tf[tf.length - 1]; let next; if (u === 'M') { const d = new Date(now * 1000); next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000; } else { const s = tfSecs(tf); if (u === 'w') { const A = 345600; next = Math.floor((now - A) / s) * s + A + s; } else next = Math.floor(now / s) * s + s; } return next - now; }
function aggregate(bars, tf) {
  const n = new Map(); const u = tf[tf.length - 1], a = parseInt(tf, 10);
  const push = (t, b) => { const c = n.get(t); if (!c) { n.set(t, { time: t, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume || 0 }); return; } c.high = Math.max(c.high, b.high); c.low = Math.min(c.low, b.low); c.close = b.close; c.volume += b.volume || 0; };
  if (u === 'M') bars.forEach(b => { const d = new Date(b.time * 1000); push(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000, b); });
  else { const r = { m: 60, h: 3600, d: 86400, w: 604800 }[u] * a; if (u === 'w') bars.forEach(b => push(Math.floor((b.time - 345600) / r) * r + 345600, b)); else bars.forEach(b => push(Math.floor(b.time / r) * r, b)); }
  return [...n.values()].sort((x, y) => x.time - y.time);
}
const fill = n => new Array(n).fill(null);
function sma(v, p) { const o = fill(v.length); if (v.length < p) return o; let s = 0; for (let i = 0; i < p; i++) s += v[i]; o[p - 1] = s / p; for (let j = p; j < v.length; j++) { s += v[j] - v[j - p]; o[j] = s / p; } return o; }
function ema(v, p) { const o = fill(v.length); if (v.length < p) return o; const k = 2 / (p + 1); let s = 0; for (let i = 0; i < p; i++) s += v[i]; let prev = s / p; o[p - 1] = prev; for (let j = p; j < v.length; j++) { prev = v[j] * k + prev * (1 - k); o[j] = prev; } return o; }
function wma(v, p) { const o = fill(v.length); if (v.length < p) return o; const d = p * (p + 1) / 2; for (let i = p - 1; i < v.length; i++) { let s = 0; for (let j = 0; j < p; j++) s += v[i - p + 1 + j] * (j + 1); o[i] = s / d; } return o; }
function rma(v, p) { const o = fill(v.length); if (v.length < p) return o; let s = 0; for (let i = 0; i < p; i++) s += v[i]; let prev = s / p; o[p - 1] = prev; for (let j = p; j < v.length; j++) { prev = (prev * (p - 1) + v[j]) / p; o[j] = prev; } return o; }
function maOnSeries(arr, p, kind) { const o = fill(arr.length); let f = 0; while (f < arr.length && arr[f] == null) f++; if (f >= arr.length) return o; const seg = arr.slice(f), m = kind === 'wma' ? wma(seg, p) : ema(seg, p); m.forEach((x, i) => o[f + i] = x); return o; }
function stdev(v, p) { const o = fill(v.length); for (let i = p - 1; i < v.length; i++) { let s = 0; for (let j = i - p + 1; j <= i; j++) s += v[j]; const m = s / p; let q = 0; for (let j = i - p + 1; j <= i; j++) q += (v[j] - m) ** 2; o[i] = Math.sqrt(q / p); } return o; }
function atr(b, p) { const n = b.length, tr = b.map((x, i) => i === 0 ? x.high - x.low : Math.max(x.high - x.low, Math.abs(x.high - b[i - 1].close), Math.abs(x.low - b[i - 1].close))); const o = fill(n); if (n < p) return o; let s = 0; for (let k = 0; k < p; k++) s += tr[k]; o[p - 1] = s / p; for (let j = p; j < n; j++) o[j] = (o[j - 1] * (p - 1) + tr[j]) / p; return o; }
function macd(v, f, s, g) { const a = ema(v, f), b = ema(v, s); const line = v.map((_, i) => a[i] != null && b[i] != null ? a[i] - b[i] : null); const fi = line.findIndex(x => x !== null); const sig = fi < 0 ? fill(v.length) : fill(fi).concat(ema(line.slice(fi), g)); return { macd: line, signal: sig, histogram: line.map((m, i) => m != null && sig[i] != null ? m - sig[i] : null) }; }
function rsi(c, p) { const o = fill(c.length); if (c.length < p + 1) return o; let g = 0, l = 0; for (let i = 1; i <= p; i++) { const d = c[i] - c[i - 1]; if (d > 0) g += d; else l -= d; } let ag = g / p, al = l / p; o[p] = 100 - 100 / (1 + ag / (al || 1e-10)); for (let j = p + 1; j < c.length; j++) { const d = c[j] - c[j - 1]; ag = (ag * (p - 1) + (d > 0 ? d : 0)) / p; al = (al * (p - 1) + (d < 0 ? -d : 0)) / p; o[j] = 100 - 100 / (1 + ag / (al || 1e-10)); } return o; }
function stoch(b, p, sk, sd) { const raw = fill(b.length); for (let i = p - 1; i < b.length; i++) { let hi = -Infinity, lo = Infinity; for (let j = i - p + 1; j <= i; j++) { hi = Math.max(hi, b[j].high); lo = Math.min(lo, b[j].low); } raw[i] = hi === lo ? 50 : (b[i].close - lo) / (hi - lo) * 100; } const k = sma(raw.map(x => x == null ? 0 : x), sk).map((x, i) => raw[i] == null ? null : x); const d = sma(k.map(x => x == null ? 0 : x), sd).map((x, i) => k[i] == null ? null : x); return { k, d }; }
function cci(b, p) { const tp = b.map(x => (x.high + x.low + x.close) / 3), o = fill(b.length); for (let k = p - 1; k < b.length; k++) { let s = 0; for (let j = k - p + 1; j <= k; j++) s += tp[j]; const m = s / p; let md = 0; for (let j = k - p + 1; j <= k; j++) md += Math.abs(tp[j] - m); md /= p; o[k] = md > 0 ? (tp[k] - m) / (0.015 * md) : 0; } return o; }
function willr(b, p) { const o = fill(b.length); for (let k = p - 1; k < b.length; k++) { let hh = -Infinity, ll = Infinity; for (let j = k - p + 1; j <= k; j++) { hh = Math.max(hh, b[j].high); ll = Math.min(ll, b[j].low); } o[k] = hh === ll ? -50 : -100 * (hh - b[k].close) / (hh - ll); } return o; }
function mfi(b, p) { const tp = b.map(x => (x.high + x.low + x.close) / 3), o = fill(b.length); for (let k = p; k < b.length; k++) { let pos = 0, neg = 0; for (let j = k - p + 1; j <= k; j++) { const r = tp[j] * (b[j].volume || 0); if (tp[j] > tp[j - 1]) pos += r; else if (tp[j] < tp[j - 1]) neg += r; } o[k] = neg === 0 ? 100 : 100 - 100 / (1 + pos / neg); } return o; }
function obv(b) { const o = fill(b.length); if (!b.length) return o; let v = 0; o[0] = 0; for (let k = 1; k < b.length; k++) { if (b[k].close > b[k - 1].close) v += b[k].volume || 0; else if (b[k].close < b[k - 1].close) v -= b[k].volume || 0; o[k] = v; } return o; }
function vwapSession(b) { const o = fill(b.length); let num = 0, den = 0, cur = null; b.forEach((x, k) => { const key = Math.floor(x.time / 86400); if (key !== cur) { cur = key; num = 0; den = 0; } const tp = (x.high + x.low + x.close) / 3, v = x.volume || 0; num += tp * v; den += v; o[k] = den > 0 ? num / den : null; }); return o; }
function donchian(b, p) { const up = fill(b.length), lo = fill(b.length), mid = fill(b.length); for (let k = p - 1; k < b.length; k++) { let h = -Infinity, l = Infinity; for (let j = k - p + 1; j <= k; j++) { h = Math.max(h, b[j].high); l = Math.min(l, b[j].low); } up[k] = h; lo[k] = l; mid[k] = (h + l) / 2; } return { upper: up, lower: lo, middle: mid }; }
function supertrend(b, p, mult) { const A = atr(b, p), line = fill(b.length), dir = fill(b.length); let pu = null, pl = null, pline = null, pdir = null, pc = null; b.forEach((x, i) => { if (A[i] == null) { pc = x.close; return; } const hl2 = (x.high + x.low) / 2; let bu = hl2 + mult * A[i], bl = hl2 - mult * A[i]; if (pu != null && bu > pu && pc <= pu) bu = pu; if (pl != null && bl < pl && pc >= pl) bl = pl; let d; if (pline == null) d = x.close > hl2 ? 1 : -1; else if (pdir === 1 && x.close < pl) d = -1; else if (pdir === -1 && x.close > pu) d = 1; else d = pdir; line[i] = d === 1 ? bl : bu; dir[i] = d; pu = bu; pl = bl; pline = line[i]; pdir = d; pc = x.close; }); return { line, dir }; }
function psar(b, step, maxAf) { const n = b.length, sar = fill(n), dir = fill(n); if (n < 2) return { sar, dir }; let up = b[1].close >= b[0].close, af = step, ep = up ? b[0].high : b[0].low, s = up ? b[0].low : b[0].high; for (let i = 1; i < n; i++) { s = s + af * (ep - s); const p1 = b[i - 1], p2 = i >= 2 ? b[i - 2] : b[i - 1]; if (up) { s = Math.min(s, p1.low, p2.low); if (b[i].low < s) { up = false; s = ep; ep = b[i].low; af = step; } else if (b[i].high > ep) { ep = b[i].high; af = Math.min(af + step, maxAf); } } else { s = Math.max(s, p1.high, p2.high); if (b[i].high > s) { up = true; s = ep; ep = b[i].high; af = step; } else if (b[i].low < ep) { ep = b[i].low; af = Math.min(af + step, maxAf); } } sar[i] = s; dir[i] = up ? 1 : -1; } return { sar, dir }; }
function heikin(b) { const o = []; let prev = null; b.forEach(x => { const hc = (x.open + x.high + x.low + x.close) / 4, ho = prev ? (prev.open + prev.close) / 2 : (x.open + x.close) / 2; const h = { time: x.time, open: ho, high: Math.max(x.high, ho, hc), low: Math.min(x.low, ho, hc), close: hc }; o.push(h); prev = h; }); return o; }

// ---------- fixture ----------
const T0 = 1699999200; // divisible by 3600 and 86400? (1699999200/86400 = 19675.916) -> hourly-aligned only
function makeBars(n, stepSec, t0) { const out = []; let prev = 100; for (let i = 0; i < n; i++) { const close = +(100 + 10 * Math.sin(i / 5) + i * 0.3).toFixed(4); const open = prev; const high = +(Math.max(open, close) + 1 + (i % 3) * 0.5).toFixed(4); const low = +(Math.min(open, close) - 1 - (i % 2) * 0.5).toFixed(4); out.push({ time: t0 + i * stepSec, open, high, low, close, volume: 1000 + (i * 37) % 500 }); prev = close; } return out; }
const bars = makeBars(80, 3600, T0);
const closes = bars.map(b => b.close);
const r6 = v => v == null ? null : +(+v).toFixed(6);
const tail = (arr, n = 3) => arr.slice(-n).map(r6);
const firstIdx = arr => arr.findIndex(x => x != null);

const V = [];
const add = (feature, inputs, expected, ledger) => V.push({ feature, inputs, expected, ledger });

// timeframes
['1m', '3m', '45m', '2h', '1d', '1w', '1M'].forEach(k => add('tf.minutes', { tf: k }, { minutes: tfMins(k), seconds: tfSecs(k) }, 'C-TF-2'));
['7h', '90m', '5h', '2d', '45m', '10m', '1w'].forEach(k => add('tf.calcBase', { tf: k }, calcTfBase(k), 'C-TF-3'));
['30m', '12h', '3m'].forEach(k => add('tf.baseMap', { tf: k }, tfBase(k), 'C-TF-3'));
[['15m', 'stock'], ['1h', 'stock'], ['5m', 'derivative'], ['15m', 'derivative'], ['4h', 'macro'], ['1d', 'macro'], ['1m', 'crypto'], ['30m', 'usstock']].forEach(([tf, kind]) => add('tf.gate', { tf, kind }, { allowed: tfGate(tf, kind) }, 'C-TF-5'));
const tv = { MINUTES: { on: true, min: 5, max: 30 }, HOURS: { on: false, min: 1, max: 24 } };
[['1m', tv], ['15m', tv], ['4h', tv], ['1d', tv], ['1h', null]].forEach(([tf, t]) => add('indicator.tfVisibility', { tfVis: t, tf }, { visible: tfVisMatch(t, tf) }, 'C-IND-6'));
// formatting
[[60511.5, 'crypto', false], [1.16542, 'forex', false], [157.123, 'forex', false], [3631.95, 'forex', false], [0.00001234, 'crypto', false], [0.0345, 'binance-spot', true], [0.9998, 'binance-spot', true], [12.5, 'crypto', false]].forEach(([v, s, c]) => add('format.pricePrecision', { value: v, src: s, cross: c }, { decimals: pricePrec(v, s, c), hud: fmt(v, s, c) }, 'C-FMT-1'));
[[999, null], [18620, null], [2500000, null], [3.2e9, null], [null, null]].forEach(([v]) => add('format.volume', { value: v }, { text: fmtVol(v) }, 'C-FMT-2'));
[45, 600, 3725, 90061, 0].forEach(s => add('format.duration', { seconds: s }, { text: fmtDur(s) }, 'C-DRAW-7'));
[5, 59, 61, 3599, 3600, 7322, 90000].forEach(s => add('format.countdown', { seconds: s }, { text: fmtCountdown(s) }, 'C-UI-6'));
const NOW = 1796097330; // 2026-12-01T04:35:30Z
['1m', '5m', '1h', '4h', '1d', '1w', '1M'].forEach(tf => add('countdown.remaining', { tf, nowSec: NOW }, { seconds: countdownRemain(tf, NOW), text: fmtCountdown(countdownRemain(tf, NOW)) }, 'C-UI-6'));
// aggregation
const m1 = makeBars(12, 60, 1796097000 - (1796097000 % 300));
add('data.aggregate', { tf: '5m', bars: m1 }, { bars: aggregate(m1, '5m') }, 'C-DATA-4');
const d1 = makeBars(10, 86400, 1795996800 - (1795996800 % 86400));
add('data.aggregate', { tf: '1w', weekAnchorSec: 345600, bars: d1 }, { bars: aggregate(d1, '1w') }, 'C-DATA-4');
add('data.aggregate', { tf: '1M', bars: d1 }, { bars: aggregate(d1, '1M') }, 'C-DATA-4');
// indicators (fixture: bars[] below, 80 hourly bars)
const ind = (type, params, res, idx) => add('indicator.' + type, { fixture: 'hourly80', params }, Object.assign({ firstNonNullIndex: idx }, res), 'C-IND-' + type);
ind('sma', { period: 20, source: 'close' }, { last3: tail(sma(closes, 20)) }, firstIdx(sma(closes, 20)));
ind('ema', { period: 9, source: 'close' }, { last3: tail(ema(closes, 9)) }, firstIdx(ema(closes, 9)));
ind('wma', { period: 20 }, { last3: tail(wma(closes, 20)) }, firstIdx(wma(closes, 20)));
const hRaw = (() => { const p = 20, w1 = wma(closes, 10), w2 = wma(closes, p); return maOnSeries(closes.map((_, i) => w1[i] != null && w2[i] != null ? 2 * w1[i] - w2[i] : null), Math.round(Math.sqrt(p)), 'wma'); })();
ind('hma', { period: 20 }, { last3: tail(hRaw) }, firstIdx(hRaw));
ind('rma', { period: 14 }, { last3: tail(rma(closes, 14)) }, firstIdx(rma(closes, 14)));
const R = rsi(closes, 14); ind('rsi', { period: 14, emaLen: 9, wmaLen: 45 }, { rsiLast3: tail(R), emaOnRsiLast: r6(maOnSeries(R, 9, 'ema').at(-1)), wmaOnRsiLast: r6(maOnSeries(R, 45, 'wma').at(-1)) }, firstIdx(R));
const M = macd(closes, 12, 26, 9); ind('macd', { fast: 12, slow: 26, signal: 9 }, { macdLast: r6(M.macd.at(-1)), signalLast: r6(M.signal.at(-1)), histLast: r6(M.histogram.at(-1)), firstSignalIndex: firstIdx(M.signal) }, firstIdx(M.macd));
const mid = sma(closes, 20), sd = stdev(closes, 20); ind('bb', { period: 20, stddev: 2 }, { middleLast: r6(mid.at(-1)), upperLast: r6(mid.at(-1) + 2 * sd.at(-1)), lowerLast: r6(mid.at(-1) - 2 * sd.at(-1)) }, 19);
ind('atr', { period: 14 }, { last3: tail(atr(bars, 14)) }, 13);
const S = stoch(bars, 14, 3, 3); ind('stoch', { period: 14, smoothK: 3, smoothD: 3 }, { kLast: r6(S.k.at(-1)), dLast: r6(S.d.at(-1)) }, firstIdx(S.k));
ind('cci', { period: 20 }, { last3: tail(cci(bars, 20)) }, 19);
ind('willr', { period: 14 }, { last3: tail(willr(bars, 14)) }, 13);
ind('mfi', { period: 14 }, { last3: tail(mfi(bars, 14)) }, 14);
ind('obv', {}, { last3: tail(obv(bars)) }, 0);
ind('vwap', { anchor: 'session' }, { last3: tail(vwapSession(bars)), resetRule: 'new UTC day: floor(time/86400) changes' }, 0);
const D = donchian(bars, 20); ind('donchian', { period: 20 }, { upperLast: r6(D.upper.at(-1)), lowerLast: r6(D.lower.at(-1)), middleLast: r6(D.middle.at(-1)) }, 19);
const ST = supertrend(bars, 10, 3); ind('supertrend', { period: 10, mult: 3 }, { lineLast: r6(ST.line.at(-1)), dirLast: ST.dir.at(-1) }, firstIdx(ST.line));
const P = psar(bars, 0.02, 0.2); ind('psar', { step: 0.02, max: 0.2 }, { sarLast: r6(P.sar.at(-1)), dirLast: P.dir.at(-1) }, 1);
ind('roc', { period: 9 }, { last: r6((closes.at(-1) - closes.at(-10)) / closes.at(-10) * 100) }, 9);
ind('momentum', { period: 10 }, { last: r6(closes.at(-1) - closes.at(-11)) }, 10);
const med = bars.map(b => (b.high + b.low) / 2), aof = sma(med, 5), aos = sma(med, 34); ind('ao', { fast: 5, slow: 34 }, { last: r6(aof.at(-1) - aos.at(-1)) }, 33);
const km = ema(closes, 20), ka = atr(bars, 10); ind('keltner', { period: 20, atrPeriod: 10, mult: 2 }, { middleLast: r6(km.at(-1)), upperLast: r6(km.at(-1) + 2 * ka.at(-1)), lowerLast: r6(km.at(-1) - 2 * ka.at(-1)) }, 19);
add('chart.heikinAshi', { fixture: 'hourly80', first: 3 }, { bars: heikin(bars).slice(0, 3).map(h => ({ time: h.time, open: r6(h.open), high: r6(h.high), low: r6(h.low), close: r6(h.close) })) }, 'C-CHART-3');
// misc rules
add('watchlist.pctChange', { price: 3633.21, baseline: 3600 }, { pct: +((3633.21 - 3600) / 3600 * 100).toFixed(2), text: '+0.92%', cls: 'up' }, 'C-WL-5');
add('watchlist.pctChange', { price: 59000, baseline: 60000 }, { pct: -1.67, text: '-1.67%', cls: 'down' }, 'C-WL-5');
add('tf.favorites.toggle', { favs: ['1h'], toggle: '1h' }, { favs: ['1h'], note: 'last favourite cannot be removed' }, 'C-TF-6');
add('tf.custom.add', { input: '7h' }, { accepted: true, addedToFavorites: true }, 'C-TF-7');
add('tf.custom.add', { input: '7x' }, { accepted: false }, 'C-TF-7');
add('tf.custom.add', { input: '4h' }, { accepted: true, note: 'already a built-in TF: not added to customTfs, only pinned' }, 'C-TF-7');
add('drawing.fibLevels', {}, { levels: [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.618] }, 'C-DRAW-4');
add('drawing.fibExtLevels', {}, { levels: [0, 0.382, 0.618, 1, 1.272, 1.618, 2, 2.618] }, 'C-DRAW-4');
add('drawing.harmonicLegValid', { ratio: 0.63, tolerance: 0.03 }, { valid: true }, 'C-DRAW-5');
add('drawing.harmonicLegValid', { ratio: 0.55 }, { valid: false }, 'C-DRAW-5');
add('measure.tool', { from: { price: 100, time: 0 }, to: { price: 112.5, time: 3725 } }, { dPrice: 12.5, pct: 12.5, decimals: 2, duration: '1h 2m' }, 'C-DRAW-7');
add('url.deepLink', { query: '?sym=eth&tf=4h' }, { activeCell: { sym: 'ETH', tf: '4h' }, urlAfterBoot: 'sym and tf removed via history.replaceState' }, 'C-URL-1');
add('url.deepLink', { query: '?sym=BTC/ETH' }, { activeCell: { sym: 'R:BTC,ETH' }, display: 'BTC/ETH' }, 'C-URL-1');
add('url.watchlistShare', { query: '?wl=BTC,eth,%22SOL%22', activeList: ['BTC'] }, { activeList: ['BTC', 'ETH', 'SOL'] }, 'C-URL-3');
add('url.watchlistShare', { query: '?wl=VIC,HPG&wlname=Phan%20tich', lists: [{ name: 'Watchlist 1', syms: ['BTC'] }] }, { lists: [{ name: 'Watchlist 1', syms: ['BTC'] }, { name: 'Phan tich', syms: ['VIC', 'HPG'] }], activeIndex: 1 }, 'C-URL-3');
add('symbol.normalize', { input: 'btc.d' }, { sym: 'bn:btcdomusdt', display: 'BTC.D' }, 'C-SYM-4');
add('symbol.normalize', { input: 'ES1!' }, { sym: 'fut:ES' }, 'C-SYM-4');
add('symbol.normalize', { input: 'XYZ:XYZ:GOLD' }, { sym: 'xyz:GOLD' }, 'C-SYM-4');
[['r:BTC,ETH', 'ratio'], ['xyz:GOLD', 'hip3'], ['bs:PEPEUSDT', 'binance-spot'], ['bn:BTCUSDT', 'binance'], ['fx:EURUSD', 'forex'], ['us:AAPL', 'usstock'], ['m:CPI', 'macro'], ['fut:ES', 'fut'], ['VN30F1M', 'derivative'], ['VNINDEX', 'index']].forEach(([s, c]) => add('symbol.classify', { sym: s }, { source: c }, 'C-SYM-3'));
add('search.filter', { query: 'eth', category: 'all', source: 'all', universe: [{ sym: 'ETH', name: 'Ethereum', cat: 'crypto', src: 'hl' }, { sym: 'ETC', name: 'Ethereum Classic', cat: 'crypto', src: 'hl' }, { sym: 'EURUSD', name: 'Euro / US Dollar', cat: 'forex', src: 'oanda' }, { sym: 'BNETHUSDT', name: 'Ethereum', cat: 'crypto', src: 'binance' }] }, { syms: ['ETH', 'ETC', 'BNETHUSDT'], note: 'substring on sym, name or exchange; order = universe order; 60 rows per lazy page' }, 'C-SYM-6');
add('search.filter', { query: 'zzqqxx' }, { rows: [], message: 'Không tìm thấy' }, 'C-SYM-6');
add('blog.titleSearch', { query: 'TOÁN', titles: ['Toán học vui', 'Học toán', 'Lịch sử', 'Toan khong dau'] }, { results: ['Toán học vui', 'Học toán'], max: 8, note: 'case-insensitive substring via toLowerCase; NO diacritic folding' }, 'R-HUB-4');
add('blog.titleSearch', { query: 'toan hoc', titles: ['Toán học vui'] }, { results: [], message: 'Không thấy bài nào.' }, 'R-HUB-4');
add('blog.titleSearch', { query: '   ', titles: ['A'] }, { results: [], html: '' }, 'R-HUB-4');
add('theme.param', { query: '?hubtheme=light', stored: 'dark' }, { theme: 'light', storedAfter: 'light' }, 'R-THEME-1');
add('theme.param', { query: '', stored: 'light' }, { theme: 'light', storedAfter: 'light' }, 'R-THEME-1');
add('theme.param', { query: '', stored: null }, { theme: 'dark', storedAfter: null }, 'R-THEME-1');
add('theme.linkCarry', { theme: 'dark', href: '/page/2' }, { href: '/page/2?hubtheme=dark' }, 'R-THEME-2');
add('blog.pagination', { page: 1, totalPages: 10 }, { links: ['2', '10', 'Sau ›'], prev: false }, 'R-HUB-3');

fs.writeFileSync(out, JSON.stringify({ generated: '2026-12-01', area: 'turtle-apps', fixtures: { hourly80: { note: 'close=round4(100+10*sin(i/5)+0.3i); open=prev close (first 100); high=round4(max(o,c)+1+(i%3)*0.5); low=round4(min(o,c)-1-(i%2)*0.5); volume=1000+(37i)%500; time=1699999200+3600i', bars } }, vectors: V }, null, 1));
console.log('vectors', V.length, '->', out);
module.exports = { sma, ema, wma, rma, rsi, macd, atr, stoch, cci, willr, mfi, obv, vwapSession, donchian, supertrend, psar, heikin, aggregate, calcTfBase, pricePrec, fmt, fmtVol, fmtDur, fmtCountdown, countdownRemain, tfVisMatch, bars };
