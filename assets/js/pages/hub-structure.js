/*! BackComTrader chart hub — "Market Structure" tab (options GEX, order flow, liquidations, books, positioning).
 *
 * Behaviour rebuilt from docs/research/rea/turtle-hub/signal-structure/LEDGER.md (HUB-signal-structure-46…85) in the
 * BackComTrader brand; no reference code/text/data is reused. Candles via BCChartData (Hyperliquid perps / HIP-3 xyz
 * proxies), everything else via BCHubMarket (hub-signal.js) from public keyless APIs: Deribit options → our own GEX model,
 * Binance/Bybit/OKX/Hyperliquid/Coinbase trade + liquidation streams (since page open), REST order books, Binance
 * open-interest history → our own liquidation-zone model, positioning ratios and funding. Server-only products (COT,
 * multi-week tape/footprint history, TradFi option chains, GEX history archive) are stubbed in
 * server/integrations/hub-market.mjs and documented in src/api/hub.md.
 *
 *   1. MsCore — pure math (UMD; module.exports in Node for devtools/parity-hub-signal-structure.cjs)
 *   2. Market Structure module UI — window.BCHub.register({ id: 'structure', ... })
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BCHubMsCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var isNum = function (v) { return typeof v === 'number' && isFinite(v); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };

  // ---------- symbols (HUB-signal-structure-48) ----------
  var SYMS = ['BTC', 'ETH', 'SOL', 'SPY', 'QQQ', 'GLD', 'SLV', 'USO'];
  var STOCKS = { SPY: 1, QQQ: 1, GLD: 1, SLV: 1, USO: 1 };
  var TFS = ['1m', '5m', '15m', '30m', '1h', '4h', '1d'];
  var TF_SEC = { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1d': 86400 };
  function candleWindow(tfSec) { var full = Math.max(500, Math.min(5000, Math.ceil(2592000 / tfSec))); return { full: full, first: Math.min(full, 1500) }; }

  // ---------- money ladder (HUB-signal-structure-70) ----------
  var STEPS = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8], LADDER = [];
  for (var e = 4; e <= 8; e++) STEPS.forEach(function (s) { LADDER.push(+(s * Math.pow(10, e)).toPrecision(6)); });
  LADDER.push(1e9);
  function ladderIndex(v) { var best = 0, bd = Infinity; for (var i = 0; i < LADDER.length; i++) { var d = Math.abs(Math.log(LADDER[i]) - Math.log(Math.max(1, v))); if (d < bd) { bd = d; best = i; } } return best; }
  function money(v) { return v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : '$' + Math.round(v / 1e3) + 'k'; }
  var TAPE_DEFAULT = { BTC: 5e6, ETH: 2e6, SOL: 2e5, SPY: 2e5, QQQ: 2e5, GLD: 2e5, SLV: 1e5, USO: 1e5 };
  function tapeRange(sym) { var d = TAPE_DEFAULT[sym] || 2e5; return [ladderIndex(d / 25), ladderIndex(d * 100), ladderIndex(d)]; }
  function imbDefault(sym) { return LADDER[ladderIndex((TAPE_DEFAULT[sym] || 2e5) * 0.2)]; }
  var LIQ_RANGE = [ladderIndex(2e4), ladderIndex(5e7)];

  // ---------- formats ----------
  function usd(v) { if (!isNum(v)) return '—'; var a = Math.abs(v), s = v < 0 ? '-$' : '$'; if (a >= 1e9) return s + (a / 1e9).toFixed(2) + 'B'; if (a >= 1e6) return s + (a / 1e6).toFixed(1) + 'M'; if (a >= 1e3) return s + Math.round(a / 1e3) + 'k'; return s + Math.round(a); }
  function countdown(sec) {
    sec = Math.max(0, Math.floor(sec));
    if (sec < 60) return '0:' + pad2(sec);
    if (sec < 3600) return Math.floor(sec / 60) + ':' + pad2(sec % 60);
    if (sec < 86400) return Math.floor(sec / 3600) + 'h ' + Math.floor((sec % 3600) / 60) + 'm';
    return Math.floor(sec / 86400) + 'd ' + Math.floor((sec % 86400) / 3600) + 'h';
  }
  function horizon(h) { return h >= 24 ? '~' + Math.round(h / 24) + 'd' : '~' + (Math.round(h * 10) / 10) + 'h'; }
  function distPct(spot, k) { var v = (k - spot) / spot * 100; return (v > 0 ? '+' : '') + v.toFixed(2) + '%'; }
  function touchRole(p) { return p > 0.6 ? 'up' : p > 0.3 ? 'flip' : 'muted'; }

  // ---------- GEX rendering helpers (HUB-signal-structure-54…57) ----------
  function liveRegime(spot, flip) { return isNum(flip) && isNum(spot) ? (spot >= flip ? 'positive' : 'negative') : null; }
  function levelWidth(gex, max) { return 1 + Math.round(3 * Math.abs(gex) / (max || 1)); }
  function badgeDark(rgb) { return 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2] > 150; }
  function profileBand(spot, rows, pct) { var lo = pct ? 1 - pct : 0.5, hi = pct ? 1 + pct : 1.6; return rows.filter(function (r) { var k = typeof r === 'number' ? r : r.strike; return k >= lo * spot && k <= hi * spot; }); }
  // the n biggest GEX strikes, with at least minSide of each sign when they exist (so support is never crowded out by calls)
  function mainLevels(rows, n, minSide) {
    var s = rows.filter(function (r) { return r.gex; }).sort(function (x, y) { return Math.abs(y.gex) - Math.abs(x.gex); }), m = Math.min(minSide == null ? 2 : minSide, Math.floor(n / 2)), out = [];
    [1, -1].forEach(function (sg) { out = out.concat(s.filter(function (r) { return r.gex * sg > 0; }).slice(0, m)); });
    s.forEach(function (r) { if (out.length < n && out.indexOf(r) < 0) out.push(r); });
    return out.sort(function (x, y) { return y.strike - x.strike; }).map(function (r) { return { strike: r.strike, gex: r.gex, side: r.gex >= 0 ? 'call' : 'put' }; });
  }
  // plain-language reading: side of the flip, nearest big resistance (call strike above) and support (put strike below).
  // "Big" = at least 20 % of the largest strike; when a side has no strike of its own sign, the nearest big one of either sign.
  function quickRead(rows, spot, flip) {
    var near = rows.filter(function (r) { return r.gex && Math.abs(r.strike / spot - 1) <= 0.15; }), mx = near.reduce(function (m, r) { return Math.max(m, Math.abs(r.gex)); }, 0), big = near.filter(function (r) { return Math.abs(r.gex) >= 0.2 * mx; });
    var pick = function (up) { var side = big.filter(function (r) { return up ? r.strike > spot : r.strike < spot; }).sort(function (x, y) { return Math.abs(x.strike - spot) - Math.abs(y.strike - spot); }); return side.filter(function (r) { return up ? r.gex > 0 : r.gex < 0; })[0] || side[0] || null; };
    return { above: isNum(flip) ? spot >= flip : null, flip: isNum(flip) ? flip : null, res: pick(true), sup: pick(false) };
  }
  // badges ≥ 15 px apart, pushed down in price order (y ascending)
  function layoutBadges(ys, gap) { gap = gap || 15; var out = [], last = -Infinity; ys.map(function (y, i) { return { y: y, i: i }; }).sort(function (a, b) { return a.y - b.y; }).forEach(function (o) { var y = Math.max(o.y, last + gap); out[o.i] = y; last = y; }); return out; }

  // ---------- CVD (HUB-signal-structure-65/66) ----------
  function cvdBucket(points, tfSec) {
    var out = [], prevClose = null;
    points.forEach(function (p) {
      var t = Math.floor(p.t / tfSec) * tfSec, last = out[out.length - 1];
      if (!last || last.time !== t) { var o = prevClose == null ? p.c : prevClose; last = { time: t, open: o, high: Math.max(o, p.c), low: Math.min(o, p.c), close: p.c }; out.push(last); }
      else { last.high = Math.max(last.high, p.c); last.low = Math.min(last.low, p.c); last.close = p.c; }
      prevClose = last.close;
    });
    return out;
  }
  function pivots(v, left, right) {
    left = left || 5; right = right == null ? left : right; var hi = [], lo = [];
    for (var i = left; i < v.length - right; i++) {
      var h = true, l = true;
      for (var j = i - left; j <= i + right; j++) { if (j === i) continue; if (!(v[i] > v[j])) h = false; if (!(v[i] < v[j])) l = false; }
      if (h) hi.push(i); if (l) lo.push(i);
    }
    return { hi: hi, lo: lo };
  }
  // divergences between consecutive confirmed CVD pivots ≤ maxGap bars apart; price extreme = max/min within ±5 bars
  function divergences(cvd, highs, lows, opt) {
    opt = opt || {}; var look = opt.look || 5, maxGap = opt.maxGap || 60, w = 5, out = [], pv = pivots(cvd, look, look);
    var ext = function (arr, i, f) { var s = Math.max(0, i - w), e2 = Math.min(arr.length - 1, i + w), m = arr[s]; for (var j = s; j <= e2; j++) m = f(m, arr[j]); return m; };
    for (var a = 1; a < pv.hi.length; a++) { var i0 = pv.hi[a - 1], i1 = pv.hi[a]; if (i1 - i0 > maxGap) continue; var p0 = ext(highs, i0, Math.max), p1 = ext(highs, i1, Math.max);
      if (p1 > p0 && cvd[i1] < cvd[i0]) out.push({ k: 'bear', i0: i0, i1: i1 }); else if (p1 < p0 && cvd[i1] > cvd[i0]) out.push({ k: 'hbear', i0: i0, i1: i1 }); }
    for (var b = 1; b < pv.lo.length; b++) { var j0 = pv.lo[b - 1], j1 = pv.lo[b]; if (j1 - j0 > maxGap) continue; var q0 = ext(lows, j0, Math.min), q1 = ext(lows, j1, Math.min);
      if (q1 < q0 && cvd[j1] > cvd[j0]) out.push({ k: 'bull', i0: j0, i1: j1 }); else if (q1 > q0 && cvd[j1] < cvd[j0]) out.push({ k: 'hbull', i0: j0, i1: j1 }); }
    // declutter labels: minimum gap of max(5, look) bars per side
    var gap = Math.max(5, 4), lastBear = -Infinity, lastBull = -Infinity;
    return out.sort(function (x, y) { return x.i1 - y.i1; }).filter(function (d) { var bear = d.k.indexOf('bear') >= 0; if (bear) { if (d.i1 - lastBear < gap) return false; lastBear = d.i1; } else { if (d.i1 - lastBull < gap) return false; lastBull = d.i1; } return true; });
  }

  // ---------- level behaviour (HUB-signal-structure-60) ----------
  function levelClass(c, prevClose, level, tol, trades, minUsd, tfSec) {
    if (!(c.high >= level - tol && c.low <= level + tol) || prevClose === level) return null;
    var fromBelow = prevClose < level;
    if (fromBelow ? c.close > level : c.close < level) return 'break';
    var heavy = 0; (trades || []).forEach(function (t) { if (t.ts >= c.t && t.ts < c.t + tfSec && Math.abs(t.px - level) <= tol && (fromBelow ? t.side === 'buy' : t.side === 'sell')) heavy += t.usd; });
    if (heavy >= minUsd) return 'heavy_flow_held';
    if (fromBelow ? c.high > level : c.low < level) return 'fakeout';
    return 'respect';
  }
  function levelStats(candles, levels, trades, spot, minUsd, tfSec) {
    var tol = spot * 0.0008, n = { respect: 0, heavy_flow_held: 0, fakeout: 0, break: 0 }, tests = 0, cs = candles.slice(-241);
    for (var i = 1; i < cs.length; i++) levels.forEach(function (lv) { var k = levelClass({ t: cs[i].time, high: cs[i].high, low: cs[i].low, close: cs[i].close }, cs[i - 1].close, lv, tol, trades, minUsd, tfSec); if (k) { n[k]++; tests++; } });
    return { n: n, tests: tests, share: function (k) { return tests ? Math.round(n[k] / tests * 100) : 0; } };
  }

  // ---------- GEX history change log (HUB-signal-structure-61) ----------
  // snaps: [t, spot, flip, maxPain, netGex, [[strike, gex]…]]; a change applies only when the next snapshot agrees
  function wallHistory(snaps) {
    var ev = [], wall = function (top, sign) { var best = null; top.forEach(function (r) { if (sign > 0 ? r[1] > 0 && (!best || r[1] > best[1]) : r[1] < 0 && (!best || r[1] < best[1])) best = r; }); return best ? best[0] : null; };
    if (!snaps.length) return ev;
    var set = {}; snaps[0][5].forEach(function (r) { set[r[0]] = 1; }); var cw = wall(snaps[0][5], 1), pw = wall(snaps[0][5], -1);
    for (var i = 1; i < snaps.length; i++) {
      var s = snaps[i], nx = snaps[i + 1], last = i === snaps.length - 1, cur = {}, nxt = {};
      s[5].forEach(function (r) { cur[r[0]] = 1; }); if (nx) nx[5].forEach(function (r) { nxt[r[0]] = 1; });
      Object.keys(cur).forEach(function (k) { if (!set[k] && (last || nxt[k])) { ev.push(['add', s[0], +k]); set[k] = 1; } });
      Object.keys(set).forEach(function (k) { if (!cur[k] && (last || !nxt[k])) { ev.push(['del', s[0], +k]); delete set[k]; } });
      var c2 = wall(s[5], 1), p2 = wall(s[5], -1);
      if (c2 !== cw && (last || wall(nx[5], 1) === c2)) { ev.push(['cw', s[0], cw, c2]); cw = c2; }
      if (p2 !== pw && (last || wall(nx[5], -1) === p2)) { ev.push(['pw', s[0], pw, p2]); pw = p2; }
    }
    return ev;
  }

  // ---------- TradFi axis (HUB-signal-structure-62) ----------
  function axisRatio(lastCloses, etfSpot) { var c = lastCloses.slice(-3); if (!c.length || !etfSpot) return null; return c.reduce(function (a, b) { return a + b; }, 0) / c.length / etfSpot; }

  // ---------- regime strip (HUB-signal-structure-78) ----------
  function fundingPos(f) { return 0.5 + clamp(f / 0.0005 * 0.5, -0.5, 0.5); }
  function lsPos(r) { return 0.5 + clamp(Math.log(r) / Math.log(4) * 0.5, -0.5, 0.5); }
  function markerPct(pos) { return clamp(pos * 100, 3, 97); }
  function posColor(pos) { return pos > 0.58 ? 'green' : pos < 0.42 ? 'red' : 'grey'; }
  function regimeVerdict(o) {
    var net = 0;
    if (isNum(o.funding)) net += o.funding > 0.00005 ? -1 : o.funding < -0.00005 ? 1 : 0;
    if (isNum(o.retail)) net += o.retail > 1.3 ? -1 : o.retail < 0.77 ? 1 : 0;
    if (isNum(o.whale)) net += o.whale > 1.15 ? 1 : o.whale < 0.87 ? -1 : 0;
    if (isNum(o.cotLean)) net += o.cotLean;
    if (isNum(o.fng)) net += o.fng >= 75 ? -1 : o.fng <= 25 ? 1 : 0;
    return { net: net, k: net >= 2 ? 'long' : net <= -2 ? 'short' : 'mixed', text: 'net ' + net };
  }

  // ---------- liquidation layers (HUB-signal-structure-73…76) ----------
  function liqZoneColor(v, max) { var r = Math.sqrt(v / (max || 1)); if (r < 0.08) return null; return { c: r < 0.4 ? 'blue' : r < 0.7 ? 'amber' : 'red', a: +Math.min(0.72, 0.14 + 0.58 * r).toFixed(3) }; }
  function liqFlowRadius(total) { return clamp(3 + 6 * Math.log10(total / 20000), 3, 26); }
  function tapeRadius(u, floor) { return clamp(Math.sqrt(u / floor) * 6, 4, 30); }
  function imbRadius(u, thr) { return clamp(Math.sqrt(u / thr) * 5, 3, 26); }

  // ---------- footprint lenses (HUB-signal-structure-68) ----------
  function valueArea(vols, poc, pct) {
    pct = pct || 0.7; var tot = vols.reduce(function (a, b) { return a + b; }, 0), lo = poc, hi = poc, s = vols[poc];
    while (s < tot * pct && (lo > 0 || hi < vols.length - 1)) {
      var dn = lo > 0 ? vols[lo - 1] : -1, up = hi < vols.length - 1 ? vols[hi + 1] : -1;
      if (up >= dn) { hi++; s += up; } else { lo--; s += dn; }
    }
    return [lo, hi];
  }
  function voids(vols) {
    var mx = Math.max.apply(null, vols), low = function (v) { return v <= 0.3 * mx; };
    return vols.map(function (v, i) {
      if (!low(v)) return false;
      var side = function (d) { for (var j = i + d; j >= 0 && j < vols.length; j += d) if (!low(vols[j])) return vols[j] >= 3 * v; return false; };
      return side(-1) && side(1);
    });
  }
  function stacks(cells, minRun, ratio) {
    minRun = minRun || 3; ratio = ratio || 3; var out = [], run = 0, dir = 0;
    var flush = function (i) { if (run >= minRun) out.push([i - 1, run, dir]); };
    cells.forEach(function (c, i) { var b = c[0], s = c[1], d = b > 0 && b >= ratio * s ? 1 : s > 0 && s >= ratio * b ? -1 : 0; if (d && d === dir) run++; else { flush(i); run = d ? 1 : 0; dir = d; } });
    flush(cells.length);
    return out;
  }

  // ---------- books (HUB-signal-structure-71) ----------
  function bookFresh(ageSec, maxAgeSec) { if (ageSec < -5) return 'future'; return ageSec <= (maxAgeSec || 15) ? 'fresh' : 'stale'; }
  var DEPTH_STEP = { BTC: 50, ETH: 5, SOL: 0.1 };
  function depthBucket(levels, step) { var m = {}; levels.forEach(function (l) { var k = +(Math.floor(l[0] / step) * step).toFixed(8); m[k] = +((m[k] || 0) + l[1]).toFixed(10); }); return m; }
  // live candle gap guard (HUB-signal-structure-51): older → drop; same bar → replace; next bar → append; a bar more than
  // 1.5 periods after the last one → heal (full refetch), unless a refetch succeeded < 30 s ago (a real session gap).
  function barAction(lastT, barT, tfSec, healedAgoMs) {
    if (barT < lastT) return 'drop'; if (barT === lastT) return 'replace';
    if (barT > lastT + 1.5 * tfSec && !(healedAgoMs != null && healedAgoMs < 30000)) return 'heal';
    return 'append';
  }
  function fpHealth(sources, now, maxAge) { maxAge = maxAge || 15; var live = sources.filter(function (s) { return s.connected && now - s.last_received_at <= maxAge && now - s.last_exchange_at <= maxAge; }).length; return 'Footprint · ' + live + '/' + sources.length; }

  // ---------- options snapshot model v2 (HUB-signal-structure-53/54; conventions fitted to the reference's published
  // numbers on 2026-12-04, see docs/research/rea/turtle-hub/signal-structure/GAP-structure-2026-12-04.md §Numbers) ----------
  // rows: [{name: 'BTC-5DEC26-60000-C' | 'SOL_USDC-…' | 'SPY-4DEC26-700-C', oi (underlying units), iv (%), under?, exp? (ms)}]
  // in SOURCE ORDER (the ATM pick and the default spot depend on it). o: {now (ms), spot?, expHourUtc (crypto 1),
  // horizonH? (fixed touch horizon, US ETFs), emCapH (24)}.
  //  · expiry day of a crypto option ends at expHourUtc (01:00 UTC = 08:00 Vietnam time); US rows carry their own exp;
  //  · spot = o.spot, else the underlying price the source reports on its first row (Deribit: a futures-based forward);
  //  · GEX per row = ±Γ·OI·S²·1% (call +, put −); vanna = ±vanna·OI·S; charm = ±(φ(d1)·d2 / 2T)·OI·S;
  //  · 0DTE = rows expiring within 24 h; max pain over every live expiry; gamma flip = zero of Σ GEX(S) nearest to spot;
  //  · ATM IV = iv of the first row (source order) whose strike is closest to spot; touch horizon = hours to the nearest
  //    expiry (or o.horizonH); 1σ move uses min(horizon, emCapH) hours; pin = max(0, 1 − |spot − max pain| / spot / 1%);
  //  · signal: net / (call + |put|) ≥ 0.25 → POS_GEX_PIN, ≤ −0.25 → ELEVATED_NEG_GEX, else POS_GEX / NEG_GEX;
  //  · levels = the 12 strikes with the largest |GEX|, ascending by strike.
  var SQ2PI = Math.sqrt(2 * Math.PI), YEAR_MS = 365 * 86400000;
  function npdf(x) { return Math.exp(-0.5 * x * x) / SQ2PI; }
  function ncdf(x) { var t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; }
  var MON3 = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
  function optName(name) { var m = /^([A-Z]+)(?:_[A-Z]+)?-(\d{1,2})([A-Z]{3})(\d{2})-(\d+(?:d\d+)?)-([CP])$/.exec(name || ''); if (!m) return null; return { day: Date.UTC(2000 + +m[4], MON3[m[3]], +m[2]), label: m[2] + m[3] + m[4], strike: +m[5].replace('d', '.'), call: m[6] === 'C' }; }
  function greeks(S, K, T, sig) { var sq = Math.sqrt(T), d1 = (Math.log(S / K) + 0.5 * sig * sig * T) / (sig * sq), d2 = d1 - sig * sq, pd = npdf(d1); return { gamma: pd / (S * sig * sq), vanna: -pd * d2 / sig, charm: pd * d2 / (2 * T) }; }
  function touchP(S, K, sig, T) { if (!(sig > 0) || !(T > 0)) return 0; return Math.min(1, 2 * ncdf(-Math.abs(Math.log(K / S)) / (sig * Math.sqrt(T)))); }
  function gexSignal(net, call, put) { var gross = Math.abs(call) + Math.abs(put), r = gross ? net / gross : 0; return r >= 0.25 ? 'POS_GEX_PIN' : r <= -0.25 ? 'ELEVATED_NEG_GEX' : net >= 0 ? 'POS_GEX' : 'NEG_GEX'; }
  function pinRisk(spot, maxPain) { return isNum(maxPain) && spot ? Math.round(Math.max(0, 1 - Math.abs(spot - maxPain) / spot / 0.01) * 100) / 100 : 0; }
  // expiry (ms) of a row exactly as gexModel reads it: its own exp, else the instrument day at expHourUtc
  function expOf(r, hourUtc) { if (isNum(r.exp)) return r.exp; var p = optName(r.name); return p ? p.day + (hourUtc == null ? 1 : hourUtc) * 3600000 : null; }
  // o: now, spot, horizonH, emCapH, expHourUtc; atmIv = a volatility measured by the caller (else the nearest strike's);
  // yearDays = days per year of the 1σ move (365 = trades every day, 252 = US session days)
  function gexModel(src, o) {
    o = o || {}; var now = o.now || Date.now(), hourUtc = o.expHourUtc == null ? 1 : o.expHourUtc, all = [];
    (src || []).forEach(function (r) { var p = optName(r.name); if (!p) return; var exp = isNum(r.exp) ? r.exp : p.day + hourUtc * 3600000; all.push({ K: p.strike, call: p.call, exp: exp, label: p.label, oi: +r.oi || 0, vol: +r.vol || 0, iv: (+r.iv || 0) / 100, under: +r.under || 0 }); });
    var spot = isNum(o.spot) ? o.spot : (all.length ? all[0].under : null);
    var live = all.filter(function (r) { return r.exp > now; }); if (!live.length || !(spot > 0)) return null;
    var rows = live.filter(function (r) { return r.oi > 0 && r.iv > 0; }); if (!rows.length) return null;
    var minT = 3600000 / YEAR_MS, Tof = function (r) { return Math.max(minT, (r.exp - now) / YEAR_MS); };
    var call = 0, put = 0, zdte = 0, vanna = 0, charm = 0, coi = 0, poi = 0, cvol = 0, pvol = 0, byK = {}, byE = {};
    live.forEach(function (r) { if (r.call) cvol += r.vol; else pvol += r.vol; });
    rows.forEach(function (r) {
      var be = byE[r.exp] || (byE[r.exp] = { label: r.label, exp: r.exp, oi: 0, net_gex: 0, rows: [] });
      var g = greeks(spot, r.K, Tof(r), r.iv), sg = r.call ? 1 : -1, gx = sg * g.gamma * r.oi * spot * spot * 0.01;
      if (r.call) { call += gx; coi += r.oi; } else { put += gx; poi += r.oi; }
      be.oi += r.oi; be.net_gex += gx; be.rows.push(r);
      if (r.exp - now <= 86400000) zdte += gx;
      vanna += sg * g.vanna * r.oi * spot; charm += sg * g.charm * r.oi * spot;
      var b = byK[r.K] || (byK[r.K] = { strike: r.K, gex: 0, call_oi: 0, put_oi: 0 }); b.gex += gx; if (r.call) b.call_oi += r.oi; else b.put_oi += r.oi;
    });
    var net = call + put;
    var gexAt = function (S) { var s = 0; for (var i = 0; i < rows.length; i++) { var r = rows[i]; s += (r.call ? 1 : -1) * greeks(S, r.K, Tof(r), r.iv).gamma * r.oi * S * S * 0.01; } return s; };
    var flip = null, best = Infinity, pS = null, pG = null;
    for (var i = 0; i <= 200; i++) {
      var S = spot * (0.5 + i / 200), G = gexAt(S);
      if (pG != null && (pG <= 0) !== (G <= 0)) { var a = pS, b2 = S, ga = pG; for (var it = 0; it < 30; it++) { var m = (a + b2) / 2, gm = gexAt(m); if ((ga <= 0) === (gm <= 0)) { a = m; ga = gm; } else b2 = m; } var z = (a + b2) / 2; if (Math.abs(z - spot) < best) { best = Math.abs(z - spot); flip = z; } }
      pS = S; pG = G;
    }
    var strikes = Object.keys(byK).map(Number).sort(function (x, y) { return x - y; });
    var painOf = function (rs) { var best = null, low = Infinity, ks = {}; rs.forEach(function (r) { ks[r.K] = 1; }); Object.keys(ks).map(Number).sort(function (x, y) { return x - y; }).forEach(function (k) { var pain = 0; rs.forEach(function (r) { pain += r.oi * (r.call ? Math.max(0, k - r.K) : Math.max(0, r.K - k)); }); if (pain < low) { low = pain; best = k; } }); return best; };
    var maxPain = painOf(rows);
    var expiries = Object.keys(byE).map(function (k) { return byE[k]; }).sort(function (x, y) { return x.exp - y.exp; }).map(function (e) { return { label: e.label, exp: e.exp, oi: e.oi, net_gex: Math.round(e.net_gex), max_pain: painOf(e.rows) }; });
    var atm = null; live.forEach(function (r) { if (r.iv > 0 && (!atm || Math.abs(r.K - spot) < Math.abs(atm.K - spot))) atm = r; });
    var atmIv = isNum(o.atmIv) && o.atmIv > 0 ? o.atmIv : atm ? atm.iv : null, nearR = live.reduce(function (x, r) { return !x || r.exp < x.exp ? r : x; }, null);
    var hz = isNum(o.horizonH) ? o.horizonH : Math.max(0.1, Math.round((nearR.exp - now) / 360000) / 10), emH = Math.min(hz, o.emCapH || 24);
    var em1 = atmIv ? spot * atmIv * Math.sqrt(emH / (24 * (o.yearDays || 365))) : null;
    var levels = strikes.map(function (k) { return byK[k]; }).sort(function (x, y) { return Math.abs(y.gex) - Math.abs(x.gex); }).slice(0, 12).sort(function (x, y) { return x.strike - y.strike; }).map(function (b) {
      var d = (b.strike - spot) / spot; return { strike: b.strike, gex: b.gex, side: b.gex >= 0 ? 'call' : 'put', rel: d, call_oi: b.call_oi, put_oi: b.put_oi, dist: d, touch_prob: touchP(spot, b.strike, atmIv, hz / 8760) };
    });
    return {
      spot: spot, net_gex: net, zero_dte_gex: zdte, call_gex: call, put_gex: put, gex_notional: call - put, notional: (coi + poi) * spot, pc_ratio: coi ? Math.round(poi / coi * 100) / 100 : null, pc_vol: cvol ? Math.round(pvol / cvol * 100) / 100 : null,
      vanna: vanna, charm: charm, regime: net >= 0 ? 'positive' : 'negative', signal: gexSignal(net, call, put), gamma_flip: flip, max_pain: maxPain, pin_risk: pinRisk(spot, maxPain),
      atm_iv: atmIv, em1: em1, em2: em1 && 2 * em1, up1: em1 && spot + em1, dn1: em1 && spot - em1, up2: em1 && spot + 2 * em1, dn2: em1 && spot - 2 * em1, horizon_h: hz, nearest_expiry: nearR.exp, nearest_label: nearR.label,
      levels: levels, profile: strikes.map(function (k) { return { strike: k, gex: byK[k].gex }; }), expiries: expiries, hvl: null, ts: now, model: 'bct-gex-v2',
    };
  }
  // net taker dollars by price bucket (HUB-signal-structure-59): HVL = the bucket with the largest buy + sell volume
  function hvlOf(rows) { var best = null; (rows || []).forEach(function (r) { if (!best || r.buy + r.sell > best.buy + best.sell) best = r; }); return best ? best.price : null; }
  // CFTC COT reading (HUB-signal-structure-78): z over ≤ 152 weekly rows (population σ), index = round(100·Φ(z)),
  // contrarian lean −1 at index ≥ 90 (speculators crowded long), +1 at ≤ 10. rows: [[date, long, short, …]] ascending.
  function cotRead(rows, weeks) {
    var w = (rows || []).slice(-(weeks || 152)); if (w.length < 8) return null;
    var nets = w.map(function (r) { return r[1] - r[2]; }), last = w[w.length - 1], net = nets[nets.length - 1], mean = nets.reduce(function (a, b) { return a + b; }, 0) / nets.length;
    var sd = Math.sqrt(nets.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / nets.length), z = sd ? (net - mean) / sd : 0, index = Math.round(100 * ncdf(z));
    return { date: last[0], long: last[1], short: last[2], net: net, ratio: last[2] ? Math.round(last[1] / last[2] * 1000) / 1000 : null, z: Math.round(z * 100) / 100, index: index, state: net < 0 ? 'short' : 'long', lean: index >= 90 ? -1 : index <= 10 ? 1 : 0, weeks: w.length };
  }

  return {
    SYMS: SYMS, STOCKS: STOCKS, TFS: TFS, TF_SEC: TF_SEC, candleWindow: candleWindow, LADDER: LADDER, ladderIndex: ladderIndex, money: money, TAPE_DEFAULT: TAPE_DEFAULT, tapeRange: tapeRange, imbDefault: imbDefault, LIQ_RANGE: LIQ_RANGE,
    usd: usd, countdown: countdown, horizon: horizon, distPct: distPct, touchRole: touchRole, liveRegime: liveRegime, levelWidth: levelWidth, badgeDark: badgeDark, profileBand: profileBand, layoutBadges: layoutBadges,
    cvdBucket: cvdBucket, pivots: pivots, divergences: divergences, levelClass: levelClass, levelStats: levelStats, wallHistory: wallHistory, axisRatio: axisRatio,
    fundingPos: fundingPos, lsPos: lsPos, markerPct: markerPct, posColor: posColor, regimeVerdict: regimeVerdict, liqZoneColor: liqZoneColor, liqFlowRadius: liqFlowRadius, tapeRadius: tapeRadius, imbRadius: imbRadius,
    valueArea: valueArea, voids: voids, stacks: stacks, bookFresh: bookFresh, DEPTH_STEP: DEPTH_STEP, depthBucket: depthBucket, fpHealth: fpHealth, barAction: barAction,
    ncdf: ncdf, optName: optName, expOf: expOf, gexModel: gexModel, mainLevels: mainLevels, quickRead: quickRead, gexSignal: gexSignal, pinRisk: pinRisk, hvlOf: hvlOf, cotRead: cotRead,
  };
});

/* ======================================================================================================================
 * 2. Market Structure module (hub tab id "structure"). URL params: ms=<SYM>, mtf=<TF>, mlayers=<JSON array>.
 * ==================================================================================================================== */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const K = window.BCHubMsCore;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const L = {
    vi: {
      brand: 'Market Structure', guide: 'Hướng dẫn', axisReal: 'Trục: giá thật', axisEtf: 'Trục: ETF', axisNa: 'Cần dữ liệu quyền chọn ETF (máy chủ) để quy đổi trục',
      of: 'dòng lệnh', ob: 'sổ lệnh', lq: 'thanh khoản', fp: 'Footprint', cvd: 'CVD', tape: 'Big Tape', obs: 'OB Spot', obp: 'OB Perp', liq: 'Liq', heat: 'Liquidity Heatmap', heatTip: 'Lệnh chờ trên sổ lệnh theo thời gian: ô càng sáng, lệnh chờ càng nhiều', set: 'Cài đặt', lensT: { imb: 'Imb', profile: 'Profile', void: 'Void', delta: 'Δ Delta' }, lensTip: { imb: 'Khoanh tròn chỗ mua hoặc bán lệch mạnh', profile: 'Khối lượng theo giá của đoạn đang xem', void: 'Tô vùng giá có rất ít giao dịch', delta: 'Mở khung delta (mua trừ bán) bên dưới' },
      tapeT: 'Tape', imbT: 'Imb', liqFlowT: 'Liq Flow', gexlv: 'GEX lv', vol: 'Vol', volTip: 'Thanh GEX theo giá ở mép trái biểu đồ', gexhist: 'GEX History', div: '⤢ Phân kỳ', heatFrom: 'Heatmap: bắt đầu ghi từ {t}, dữ liệu dày dần theo thời gian.', heatNone: 'Heatmap: máy chủ chưa có dữ liệu sổ lệnh cho {s}.', dvol: 'Δ dạng khối lượng',
      aboveFlip: '▲ trên flip', belowFlip: '▼ dưới flip', flipTip: 'Trên gamma flip: dealer long gamma → giá có xu hướng hồi về (mean-revert). Dưới flip: dealer short gamma → giá dễ chạy xu hướng/gap.', flipDiff: '⚡ khác với chế độ của snapshot',
      spot: 'Spot', netGex: 'Net GEX', zdte: '0DTE', callGex: 'Call GEX', putGex: 'Put GEX', pc: 'P/C', flip: 'Flip', maxPain: 'Max Pain', pin: 'Pin', atmIv: 'ATM IV', sigma: '1σ', vanna: 'Vanna', charm: 'Charm',
      gexProfile: 'GEX profile', strikeProfile: 'Strike profile', regime: 'Định vị → chế độ', bigTape: 'Big Tape', levelB: 'Hành vi tại mức GEX', netDollar: 'Dòng tiền ròng (mua − bán)', gexHist: 'Lịch sử GEX',
      legendCall: 'call γ (kháng cự)', legendPut: 'put γ (hỗ trợ)', strike: 'Strike', oiC: 'OI call', oiP: 'OI put', dist: 'Cách', touch: 'Chạm',
      funding: 'Funding', retail: 'Retail L/S', whale: 'Whale L/S', cot: 'COT Index', fng: 'Sợ hãi/Tham lam', fngK: { xfear: 'cực kỳ sợ hãi', fear: 'sợ hãi', neutral: 'trung tính', greed: 'tham lam', xgreed: 'cực kỳ tham lam' }, longHeavy: 'nghiêng long', shortHeavy: 'nghiêng short', balanced: 'cân bằng',
      cLong: 'Đám đông đang nghiêng bán', cShort: 'Đám đông đang nghiêng mua', crowdMixed: 'Đám đông chưa nghiêng rõ bên nào', posLink: 'Định vị chéo tài sản →', cotNa: 'cần máy chủ (CFTC)',
      respect: 'Tôn trọng', held: 'Giữ sau lực lớn', fakeout: 'Phá giả', brk: 'Phá vỡ', tests: 'lần test', levelNote: 'Thống kê 240 nến gần nhất — chỉ mô tả quá khứ.',
      noGex: 'Chưa có dữ liệu quyền chọn', noFlow: 'Chưa có dữ liệu dòng tiền', updated: 'cập nhật', since: 'từ lúc mở trang', sinceSrv: 'từ {d} (máy chủ lưu) + trực tiếp', tapeSrc: 'nguồn: hợp đồng {p} trên Hyperliquid, Binance, Bybit, OKX', cotSt: { crowded_long: 'long cực độ', crowded_short: 'short cực độ', net_long: 'net long', net_short: 'net short' }, noTape: 'Chưa có lệnh ≥ ngưỡng',
      changes: 'thay đổi', from: 'từ', recStart: 'Bắt đầu ghi lịch sử GEX trên trình duyệt này…', range24: '24 giờ', rangeD: '{n} ngày', fullTape: 'Xem đầy đủ →',
      potential: 'Vùng tiềm năng', happened: 'Đã xảy ra', liqLayer: 'Liq Map trên biểu đồ', liqFull: 'Mở bản đồ thanh lý đầy đủ', liqFlow: 'Liq Flow', liqNote: 'Vùng tiềm năng là giá có thể bị thanh lý. Liq Flow là thanh lý đã xảy ra. Đây là hai loại dữ liệu khác nhau.',
      rl: 'Đang tải lại (giới hạn tần suất)…', reconnect: 'Đang kết nối lại…', noData: 'Không có dữ liệu cho {s}', srvErr: 'Lỗi máy chủ (HTTP {n})', tradfiNa: '{s}: dữ liệu quyền chọn đang gián đoạn nên chưa vẽ mức GEX. Nến {p} vẫn chạy trực tiếp.',
      basic: 'Cơ bản', adv: 'Nâng cao', modeTip: 'Cơ bản: nến và 4 mức chính. Nâng cao: đầy đủ số liệu.', m5: 'M5', m5Tip: 'Xem nhanh khung 5 phút, các mức giữ nguyên. Bấm lần nữa để về khung cũ.', liqmap: 'Liq Map', liqmapTip: 'Bản đồ thanh lý: giá nào sẽ có nhiều vị thế bị thanh lý',
      model: 'Mô hình', mExp: 'Kỳ đáo hạn', mAll: 'Tất cả (45 ngày)', mAllC: 'Tất cả', mNlv: 'Số mức vẽ trên nến', mBand: 'GEX profile quanh giá', mHow: 'GEX mỗi strike = gamma × OI × 100 × Spot² × 0,01. Call tính dương, put tính âm. IV do BackComTrader tự tính từ giá quyền chọn (Black-Scholes). 1σ là mức dao động trong 1 phiên.', mHowC: 'GEX mỗi strike = gamma × OI × Spot² × 0,01. Call tính dương, put tính âm. IV lấy từ Deribit. 1σ là mức dao động trong 1 ngày.', alerts: 'Cảnh báo khi giá chạm mức',
      helpBtn: 'Hỏi', askAi: 'Hỏi Lisa (trợ lý AI)', chatUs: 'Chat với hỗ trợ', readGuide: 'Đọc hướng dẫn', quick: 'Đọc nhanh', qAbove: 'Giá đang <b>trên Flip {f}</b>: thường êm hơn, hay quay về các mức lớn.', qBelow: 'Giá đang <b>dưới Flip {f}</b>: dễ chạy mạnh, dễ phá mức.', qNoFlip: 'Chưa xác định được Flip.', qRes: 'Kháng cự gần nhất: <b class="is-up">{p}</b> ({d})', qSup: 'Hỗ trợ gần nhất: <b class="is-down">{p}</b> ({d})', qNone: 'không có mức lớn trong ±15%', res: 'Kháng cự', sup: 'Hỗ trợ',
      optAt: 'Quyền chọn: {t}', mktOpen: 'phiên Mỹ đang mở', mktClosed: 'phiên Mỹ đã đóng', closedTip: 'Thị trường Mỹ đang đóng cửa. OI và IV lấy từ phiên gần nhất, còn giá trên biểu đồ vẫn chạy trực tiếp.', openTip: 'Dữ liệu quyền chọn trễ khoảng 15 phút, máy chủ cập nhật mỗi 10 phút.', expired: 'Kỳ đáo hạn đã chọn không còn, đang hiện tất cả các kỳ.',
      disc: 'Dữ liệu chỉ để tham khảo, không phải khuyến nghị mua bán. Giao dịch CFD có đòn bẩy có rủi ro cao.', all: 'Tất cả', buys: 'Mua', sells: 'Bán', fullT: 'Big Tape: toàn bộ lệnh lớn', nTrades: '{n} lệnh', retry: 'Chưa tải được nến, đang thử lại…',
      tip: { spot: 'Giá hiện tại của thị trường.', netGex: 'Tổng gamma của call trừ put. Dương: giá thường êm hơn. Âm: giá dễ chạy mạnh.', zdte: 'Phần GEX của các quyền chọn đáo hạn trong 24 giờ tới.', callGex: 'Gamma từ quyền chọn mua. Mức lớn thường là kháng cự.', putGex: 'Gamma từ quyền chọn bán. Mức lớn thường là hỗ trợ.', pc: 'Tỉ lệ put/call theo OI (số hợp đồng đang mở). Trên 1 là put nhiều hơn call.', pcv: 'Tỉ lệ put/call theo khối lượng giao dịch của phiên gần nhất.', flip: 'Mức giá mà gamma đổi dấu. Trên Flip giá thường êm, dưới Flip giá dễ biến động mạnh.', maxPain: 'Mức giá mà tổng tiền chi trả cho người mua quyền chọn là thấp nhất. Chọn kỳ đáo hạn để xem riêng từng kỳ; mặc định là tính gộp mọi kỳ.', pin: 'Khả năng giá bị giữ quanh Max Pain. Càng gần Max Pain số này càng cao.', atmIv: 'Biến động kỳ vọng một năm, suy ra từ giá quyền chọn quanh giá hiện tại.', sigma: 'Mức dao động kỳ vọng trong 1 ngày. Khoảng 2/3 số ngày giá nằm trong khoảng này.', vanna: 'Mức thay đổi vị thế phòng hộ khi độ biến động thay đổi.', charm: 'Mức thay đổi vị thế phòng hộ khi thời gian trôi qua.', gex: 'GEX (gamma exposure): ước tính lượng phòng hộ của bên bán quyền chọn ở từng mức giá.', strike: 'Các mức giá quyền chọn lớn nhất, kèm số hợp đồng call và put đang mở (OI).', tape: 'Các lệnh lớn đã khớp thật. Xanh là mua chủ động, đỏ là bán chủ động.', regime: 'Các bên đang nghiêng mua hay bán.', levelB: 'Giá đã phản ứng thế nào khi chạm các mức này trong 240 nến gần nhất.', netDollar: 'Tiền mua chủ động trừ bán chủ động theo từng vùng giá.', close: 'Giá lúc phiên Mỹ gần nhất đóng cửa.' },
      focus: 'Chế độ tập trung', fit: 'Fit', stale: 'Sổ lệnh cũ — không vẽ', venues: 'Sàn', loading: 'Đang tải…',
      guideT: 'Cách đọc Market Structure', guideBody: '<h3>Dữ liệu gộp từ đâu</h3><p>Nến lấy từ hợp đồng vĩnh cửu Hyperliquid (cổ phiếu/ETF dùng hợp đồng HIP-3 tương ứng). Lệnh khớp và thanh lý được gộp trực tiếp từ Binance (spot + perp), Bybit, OKX, Hyperliquid và Coinbase. Big Tape có sẵn lịch sử do máy chủ lưu. Với GLD, SLV, USO, SPY, QQQ, lệnh lớn là của hợp đồng tương ứng trên Hyperliquid, Binance, Bybit và OKX, không phải lệnh mua bán ETF.</p><h3>Khối lượng đã khớp và lệnh chờ</h3><p>Footprint, CVD, Big Tape và Liq Flow là giao dịch <b>đã xảy ra</b>. Liquidity Heatmap và OB là lệnh <b>đang chờ</b> trên sổ lệnh, có thể bị rút bất cứ lúc nào. Heatmap được máy chủ chụp mỗi phút.</p><h3>Liq Map</h3><p>Bản đồ thanh lý đọc vị thế thật của các ví trên Hyperliquid (giá thanh lý do sàn công bố) và GMX (giá thanh lý ước tính). Đây chỉ là một phần thị trường, nên số tiền thấp hơn thực tế. Đường ước tính toàn thị trường được suy từ open interest.</p><h3>Lớp mô hình</h3><p>Mức GEX, gamma flip, max pain, xác suất chạm và pin là <b>kết quả mô hình</b> của BackComTrader trên dữ liệu quyền chọn công khai: Deribit cho crypto, Yahoo Finance (trễ) cho các ETF Mỹ. Với ETF, OI cập nhật mỗi ngày một lần và IV do BackComTrader tự tính từ giá quyền chọn (Black-Scholes). Đây không phải dữ liệu vị thế thật của dealer.</p><h3>Cách đọc nhanh</h3><p>Giá trên flip: thị trường thường hồi về các mức GEX lớn. Giá dưới flip: biến động mạnh hơn, dễ phá mức. Kết hợp với dòng tiền (CVD, Big Tape) và định vị đám đông trước khi ra quyết định.</p>',
      perpSrc: 'nguồn: OI perp {p}', perpRatio: 'perp Binance', close: 'Đóng', closeW: 'đóng cửa', ndWin: 'cửa sổ {h}',
      sigTip: { POS_GEX: 'Net GEX dương: dealer long gamma, biến động thường bị nén.', NEG_GEX: 'Net GEX âm: dealer short gamma, giá dễ chạy mạnh.', POS_GEX_PIN: 'Net GEX dương mạnh (≥ 25% tổng gamma): giá dễ bị "ghim" quanh các strike lớn.', ELEVATED_NEG_GEX: 'Net GEX âm mạnh (≥ 25% tổng gamma): rủi ro biến động cao.' },
    },
    en: {
      brand: 'Market Structure', guide: 'Guide', axisReal: 'Axis: real price', axisEtf: 'Axis: ETF', axisNa: 'Needs ETF option data (server) to convert the axis',
      of: 'order flow', ob: 'order book', lq: 'liquidity', fp: 'Footprint', cvd: 'CVD', tape: 'Big Tape', obs: 'OB Spot', obp: 'OB Perp', liq: 'Liq', heat: 'Liquidity Heatmap', heatTip: 'Resting orders on the book over time: the brighter the cell, the more orders wait there', set: 'Settings', lensT: { imb: 'Imb', profile: 'Profile', void: 'Void', delta: 'Δ Delta' }, lensTip: { imb: 'Circle prices where buying or selling is strongly one-sided', profile: 'Volume by price of the visible range', void: 'Shade prices with very little trading', delta: 'Open the delta (buy minus sell) pane below' },
      tapeT: 'Tape', imbT: 'Imb', liqFlowT: 'Liq Flow', gexlv: 'GEX lv', vol: 'Vol', volTip: 'GEX bars by price at the left edge of the chart', gexhist: 'GEX History', div: '⤢ Divergence', heatFrom: 'Heatmap: recording started {t}; it fills up over time.', heatNone: 'Heatmap: the server has no order-book data for {s} yet.', dvol: 'Δ volume style',
      aboveFlip: '▲ above flip', belowFlip: '▼ below flip', flipTip: 'Above the gamma flip dealers are long gamma, so price tends to mean-revert. Below it dealers are short gamma, so price trends and gaps more easily.', flipDiff: '⚡ differs from the snapshot regime',
      spot: 'Spot', netGex: 'Net GEX', zdte: '0DTE', callGex: 'Call GEX', putGex: 'Put GEX', pc: 'P/C', flip: 'Flip', maxPain: 'Max Pain', pin: 'Pin', atmIv: 'ATM IV', sigma: '1σ', vanna: 'Vanna', charm: 'Charm',
      gexProfile: 'GEX profile', strikeProfile: 'Strike profile', regime: 'Positioning → regime', bigTape: 'Big Tape', levelB: 'Behaviour at GEX levels', netDollar: 'Net dollar flow (buy − sell)', gexHist: 'GEX history',
      legendCall: 'call γ (resistance)', legendPut: 'put γ (support)', strike: 'Strike', oiC: 'Call OI', oiP: 'Put OI', dist: 'Dist', touch: 'Touch',
      funding: 'Funding', retail: 'Retail L/S', whale: 'Whale L/S', cot: 'COT Index', fng: 'Fear/Greed', fngK: { xfear: 'extreme fear', fear: 'fear', neutral: 'neutral', greed: 'greed', xgreed: 'extreme greed' }, longHeavy: 'long-heavy', shortHeavy: 'short-heavy', balanced: 'balanced',
      cLong: 'The crowd is leaning short', cShort: 'The crowd is leaning long', crowdMixed: 'No clear crowd lean', posLink: 'Cross-asset positioning →', cotNa: 'needs the server (CFTC)',
      respect: 'Respect', held: 'Held after heavy flow', fakeout: 'Fakeout', brk: 'Break', tests: 'tests', levelNote: 'Last 240 candles — describes the past only.',
      noGex: 'No GEX data', noFlow: 'No flow data yet', updated: 'updated', since: 'since page open', sinceSrv: 'since {d} (server) + live', tapeSrc: 'source: {p} contracts on Hyperliquid, Binance, Bybit, OKX', cotSt: { crowded_long: 'crowded long', crowded_short: 'crowded short', net_long: 'net long', net_short: 'net short' }, noTape: 'No prints at or above the threshold yet',
      changes: 'changes', from: 'since', recStart: 'Starting to record GEX history in this browser…', range24: '24 hours', rangeD: '{n} days', fullTape: 'Full list →',
      potential: 'Potential zones', happened: 'Already happened', liqLayer: 'Liq Map on the chart', liqFull: 'Open the full liquidation map', liqFlow: 'Liq Flow', liqNote: 'Potential zones are prices where positions could be liquidated. Liq Flow is liquidations that already happened. They are different data.',
      rl: 'Reloading (rate limit)…', reconnect: 'Reconnecting…', noData: 'No data for {s}', srvErr: 'Server error (HTTP {n})', tradfiNa: '{s}: option data is interrupted, so no GEX levels are drawn. The {p} candles are still live.',
      basic: 'Basic', adv: 'Advanced', modeTip: 'Basic: candles and the 4 main levels. Advanced: everything.', m5: 'M5', m5Tip: 'Quick look at the 5-minute chart with the same levels. Press again to go back.', liqmap: 'Liq Map', liqmapTip: 'Liquidation map: the prices where many positions would be liquidated',
      model: 'Model', mExp: 'Expiry', mAll: 'All (45 days)', mAllC: 'All', mNlv: 'Levels drawn on the candles', mBand: 'GEX profile around price', mHow: 'GEX per strike = gamma × OI × 100 × Spot² × 0.01. Calls count positive, puts negative. BackComTrader solves IV itself from option prices (Black-Scholes). 1σ is the move of one session.', mHowC: 'GEX per strike = gamma × OI × Spot² × 0.01. Calls count positive, puts negative. IV comes from Deribit. 1σ is the move of one day.', alerts: 'Alert me when price reaches a level',
      helpBtn: 'Ask', askAi: 'Ask Lisa (AI assistant)', chatUs: 'Chat with support', readGuide: 'Read the guide', quick: 'Quick read', qAbove: 'Price is <b>above the flip {f}</b>: usually calmer, tends to return to big levels.', qBelow: 'Price is <b>below the flip {f}</b>: moves run further and break levels more easily.', qNoFlip: 'No flip level right now.', qRes: 'Nearest resistance: <b class="is-up">{p}</b> ({d})', qSup: 'Nearest support: <b class="is-down">{p}</b> ({d})', qNone: 'no big level within ±15%', res: 'Resistance', sup: 'Support',
      optAt: 'Options: {t}', mktOpen: 'US session open', mktClosed: 'US session closed', closedTip: 'The US market is closed. OI and IV come from the latest session; the price on the chart is still live.', openTip: 'Option data is about 15 minutes delayed and refreshed every 10 minutes.', expired: 'The chosen expiry is gone; showing all expiries.',
      disc: 'Data is for reference only and is not a recommendation to buy or sell. Trading leveraged CFDs carries a high level of risk.', all: 'All', buys: 'Buys', sells: 'Sells', fullT: 'Big Tape: every large trade', nTrades: '{n} trades', retry: 'Candles did not load, retrying…',
      tip: { spot: 'The current market price.', netGex: 'Total call gamma minus put gamma. Positive: price is usually calmer. Negative: price can run.', zdte: 'The part of GEX from options that expire within 24 hours.', callGex: 'Gamma from calls. Big strikes often act as resistance.', putGex: 'Gamma from puts. Big strikes often act as support.', pc: 'Put/call ratio by OI (open contracts). Above 1 means more puts than calls.', pcv: 'Put/call ratio by the traded volume of the latest session.', flip: 'The price where gamma changes sign. Above it price is usually calm, below it moves get larger.', maxPain: 'The price at which option buyers are paid the least in total. Pick an expiry to see each one on its own; the default pools all of them.', pin: 'How likely price is to be held near max pain. Higher when price is closer to it.', atmIv: 'Expected yearly volatility, read from option prices around the current price.', sigma: 'Expected move within one day. Price stays inside it on roughly two days out of three.', vanna: 'How hedging changes when volatility changes.', charm: 'How hedging changes as time passes.', gex: 'GEX (gamma exposure): an estimate of option sellers’ hedging at each price.', strike: 'The biggest option strikes with their open call and put contracts (OI).', tape: 'Large trades that really happened. Green = aggressive buy, red = aggressive sell.', regime: 'Which way each group is leaning.', levelB: 'How price reacted at these levels over the last 240 candles.', netDollar: 'Aggressive buying minus selling in dollars, by price zone.', close: 'Price at the latest US session close.' },
      focus: 'Focus mode', fit: 'Fit', stale: 'Stale book — not drawn', venues: 'Venues', loading: 'Loading…',
      guideT: 'How to read Market Structure', guideBody: '<h3>Where the data comes from</h3><p>Candles come from Hyperliquid perpetuals (stocks/ETFs use the matching HIP-3 contracts). Trades and liquidations are merged live from Binance (spot + perp), Bybit, OKX, Hyperliquid and Coinbase. Big Tape includes the history our server keeps. For GLD, SLV, USO, SPY and QQQ the large trades are those of the matching contracts on Hyperliquid, Binance, Bybit and OKX, not trades in the ETF.</p><h3>Executed volume vs resting orders</h3><p>Footprint, CVD, Big Tape and Liq Flow are trades that <b>happened</b>. Liquidity Heatmap and OB are <b>resting</b> orders on the book and can be pulled at any time. The server photographs the book every minute for the heatmap.</p><h3>Liq Map</h3><p>The liquidation map reads real positions of wallets on Hyperliquid (liquidation prices published by the exchange) and GMX (estimated). It covers part of the market, so the amounts are below the real total. The whole-market line is an estimate from open interest.</p><h3>Model layers</h3><p>GEX levels, the gamma flip, max pain, touch and pin probabilities are <b>model outputs</b> by BackComTrader on public option data: Deribit for crypto, Yahoo Finance (delayed) for the US ETFs. For ETFs open interest updates once a day and BackComTrader solves IV itself from option prices (Black-Scholes). None of this is real dealer positioning.</p><h3>Quick read</h3><p>Above the flip, price tends to revert to large GEX levels. Below it, moves are larger and levels break more easily. Combine with flow (CVD, Big Tape) and crowd positioning before deciding.</p>',
      perpSrc: 'source: {p} perp OI', perpRatio: 'Binance perp', close: 'Close', closeW: 'close', ndWin: '{h} window',
      sigTip: { POS_GEX: 'Positive net GEX: dealers long gamma, moves tend to be damped.', NEG_GEX: 'Negative net GEX: dealers short gamma, moves can extend.', POS_GEX_PIN: 'Strongly positive net GEX (≥ 25% of gross gamma): price tends to pin near big strikes.', ELEVATED_NEG_GEX: 'Strongly negative net GEX (≥ 25% of gross gamma): elevated volatility risk.' },
    },
  };
  const HL = (coin) => ({ id: 'HL:' + coin, name: coin + ' perp', cat: 'crypto', provider: 'hyperliquid', ref: coin });
  const SRC = {
    BTC: { sym: HL('BTC'), base: 'BTC', hl: 'BTC', opt: 'BTC', crypto: true }, ETH: { sym: HL('ETH'), base: 'ETH', hl: 'ETH', opt: 'ETH', crypto: true }, SOL: { sym: HL('SOL'), base: 'SOL', hl: 'SOL', opt: 'SOL', crypto: true },
    // US ETFs: candles/tape on the Hyperliquid HIP-3 proxy; liquidation layers on the Binance/Bybit TradFi perp of the same
    // market (perp; perpUnit 'etf' = quoted like the ETF, 'proxy' = quoted like the underlying the chart shows)
    SPY: { sym: 'US500', hl: 'xyz:SP500', proxy: 'S&P 500', perp: 'SPY', perpUnit: 'etf' }, QQQ: { sym: 'NAS100', hl: 'xyz:XYZ100', proxy: 'Nasdaq-100', perp: 'QQQ', perpUnit: 'etf' }, GLD: { sym: 'XAUUSD', hl: 'xyz:GOLD', proxy: 'GOLD', perp: 'XAU', perpUnit: 'proxy' },
    SLV: { sym: 'XAGUSD', hl: 'xyz:SILVER', proxy: 'SILVER', perp: 'XAG', perpUnit: 'proxy' }, USO: { sym: 'WTI', hl: 'xyz:CL', proxy: 'WTI', perp: 'CL', perpUnit: 'proxy' },
  };
  const LAYERS = ['cvd', 'liq', 'liqb', 'fp', 'heat', 'book', 'bookp', 'tape'];
  const LENSES = ['imb', 'profile', 'void', 'delta'];
  // feature modules (window.BCMs.*): one file each, optional — a module that did not load only hides its button
  const MODS = { fp: 'footprint', heat: 'heat', lmap: 'liqmap', tape: 'tape' };

  let ctx = null, root = null, T = L.vi, SC = null, M = null, S = null, R = null, GEN = 0, timers = [], offs = [], mountOffs = [];
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  const keyOn = (fn) => (ctx && ctx.onKey ? ctx.onKey(fn) : (document.addEventListener('keydown', fn), () => document.removeEventListener('keydown', fn)));
  const every = (fn, ms) => { const t = setInterval(() => { if (!document.hidden) fn(); }, ms); timers.push(t); return t; };
  const cssv = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const rgba = (hex, a) => { const m = /^#?([0-9a-f]{6})/i.exec(hex || ''); if (!m) return hex; const n = parseInt(m[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const hexRgb = (hex) => { const m = /^#?([0-9a-f]{6})/i.exec(hex || ''); const n = m ? parseInt(m[1], 16) : 0; return [n >> 16, (n >> 8) & 255, n & 255]; };
  const P = (n) => String(n).padStart(2, '0');
  const hms = (ms) => { const d = new Date(ms); return `${P(d.getHours())}:${P(d.getMinutes())}:${P(d.getSeconds())}`; };
  function colors() {
    return { bg: cssv('--color-page') || '#0b0b0c', panel: cssv('--color-surface-1') || '#141416', text: cssv('--color-ink-dim') || '#8e8e93', ink: cssv('--color-ink') || '#f7f6f2', grid: cssv('--color-hairline') || '#26262b',
      up: cssv('--color-up') || '#33d17a', down: cssv('--color-down') || '#ff5f57', accent: cssv('--color-accent') || '#ffc72c', flip: cssv('--color-gauge-3') || '#ffc72c', pain: cssv('--color-violet') || '#a78bfa',
      hvl: cssv('--color-info') || '#6cb4ff', muted: cssv('--color-series-2') || '#8e9aaf', warn: cssv('--color-warn') || '#ff9f1a', blue: '#4c8dff', perpBid: '#4c8dff', perpAsk: '#ff9f1a', liqLong: '#ff6fb5', liqShort: '#3fd5e6', hlLong: '#ff9f1a', hlShort: '#a78bfa' };
  }

  // ================================================================== settings
  function loadSettings() {
    const st = ctx.store;
    let sym = String(ctx.param('ms') || st.get('sym', 'BTC')).toUpperCase(); if (!SRC[sym]) sym = 'BTC';
    let tf = ctx.param('mtf') || st.get('tf', '15m'); if (!K.TF_SEC[tf]) tf = '15m';
    let layers = null; const raw = ctx.param('mlayers'); if (raw) { try { const a = JSON.parse(raw); if (Array.isArray(a)) layers = a; } catch (e) { /* ignore */ } }
    if (!layers) layers = st.get('layers', ['tape']);
    const on = {}; LAYERS.forEach((k) => { on[k] = layers.includes(k); });
    S = { sym, tf, on, axis: st.get('axis', 'real'), showlv: st.get('showlv', true), showvpvr: st.get('showvpvr', true), showwh: st.get('showwh', false), whdays: st.get('whdays', 3),
      cvddiv: st.get('cvddiv', true), lens: st.get('fplens', []).filter((l) => LENSES.includes(l)), deltavol: st.get('deltavol', false), liqmin: st.get('liqmin', K.LIQ_RANGE[0]),
      mode: st.get('mode', 'adv') === 'basic' ? 'basic' : 'adv', nlv: [3, 5, 8, 12].includes(st.get('nlv', 5)) ? st.get('nlv', 5) : 5, band: [5, 10, 20, 50].includes(st.get('band', 10)) ? st.get('band', 10) : 10, prevTf: st.get('prevtf', '1h'), exp: st.get('exp_' + sym, 'all') };
    loadThresholds();
  }
  function loadThresholds() { const r = K.tapeRange(S.sym); S.tapeIdx = Math.max(r[0], Math.min(r[1], ctx.store.get('tapemin_' + S.sym, r[2]))); S.tapeRange = r; S.imbIdx = ctx.store.get('imbmin_' + S.sym, K.ladderIndex(K.imbDefault(S.sym))); }
  function save() {
    const st = ctx.store; st.set('sym', S.sym); st.set('tf', S.tf); st.set('layers', LAYERS.filter((k) => S.on[k])); st.set('axis', S.axis); st.set('showlv', S.showlv); st.set('showvpvr', S.showvpvr);
    st.set('showwh', S.showwh); st.set('whdays', S.whdays); st.set('cvddiv', S.cvddiv); st.set('fplens', S.lens); st.set('deltavol', S.deltavol); st.set('liqmin', S.liqmin);
    st.set('tapemin_' + S.sym, S.tapeIdx); st.set('imbmin_' + S.sym, S.imbIdx);
    st.set('mode', S.mode); st.set('nlv', S.nlv); st.set('band', S.band); st.set('prevtf', S.prevTf); st.set('exp_' + S.sym, S.exp);
    ctx.setParam('ms', S.sym); ctx.setParam('mtf', S.tf); ctx.setParam('mlayers', null);
  }
  const tapeMin = () => K.LADDER[S.tapeIdx], imbMin = () => K.LADDER[S.imbIdx], liqMin = () => K.LADDER[S.liqmin];

  // ================================================================== mount
  async function mount(el, c) {
    ctx = c; root = el; T = L[c.lang] || L.en; root.classList.add('ms-host');
    root.innerHTML = `<div class="ms-root"><p class="ms-boot">${esc(T.loading)}</p></div>`;
    if (!window.BCHubMarket || !window.BCHubSigCore) { const hb = document.getElementById('hub-bar'); try { await ctx.loadScript('/assets/js/pages/hub-signal.js' + (hb && hb.dataset.v ? '?v=' + hb.dataset.v : '')); } catch (e) { /* noop */ } }
    if (!window.BCMs || !window.BCMs.kit) {
      const hb = document.getElementById('hub-bar'), v = hb && hb.dataset.v ? '?v=' + hb.dataset.v : '', get = (n) => ctx.loadScript(`/assets/js/pages/hub-ms-${n}.js${v}`).catch(() => {});
      await get('kit'); await Promise.all(Object.values(MODS).map(get));
    }
    if (root !== el || !root.isConnected) return;
    SC = window.BCHubSigCore; M = window.BCHubMarket;
    loadSettings(); ctx.setParam('ms', S.sym); ctx.setParam('mtf', S.tf); ctx.setParam('mlayers', null); render(); boot();
    const vis = () => { if (!document.hidden && R) resume(); }; document.addEventListener('visibilitychange', vis); mountOffs.push(() => document.removeEventListener('visibilitychange', vis));
    if (ctx.onTheme) mountOffs.push(ctx.onTheme(() => { if (R && R.chart) { applyTheme(); draw(); } }));
  }
  const onBody = (v) => document.body.classList.toggle('ms-on', v); // hides the floating chat buttons: the header has one "Ask" button instead
  function unmount() { stopAll(); onBody(false); mountOffs.forEach((f) => { try { f(); } catch (e) { /* noop */ } }); mountOffs = []; document.querySelectorAll('.ms-menu, .ms-modal, .ms-tip').forEach((n) => n.remove()); if (root) { root.innerHTML = ''; root.classList.remove('ms-host', 'ms-focus-host'); } R = null; }
  function stopAll() {
    if (window.BCMs && window.BCMs.kit) window.BCMs.kit.closeAll(); if (R && R.mod) Object.values(R.mod).forEach((m) => { try { m.destroy(); } catch (e) { /* noop */ } });
    timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); timers = []; offs.forEach((f) => { try { f(); } catch (e) { /* noop */ } }); offs = [];
    if (R) { (R.streams || []).forEach((s) => { try { s.close(); } catch (e) { /* noop */ } }); if (R.ro) R.ro.disconnect(); if (R.chart) { try { R.chart.remove(); } catch (e) { /* noop */ } } }
    R = null; // the run is over: pending fetches / timers see !R and stop instead of painting into the removed chart
  }

  // ================================================================== layout
  function render() {
    onBody(true);
    const h4 = (title, tip, small) => `<h4><span class="ms-term" tabindex="0" data-tip="${esc(T.tip[tip] || '')}">${esc(title)}</span>${small || ''}</h4>`;
    root.innerHTML = `<div class="ms-root${S.mode === 'basic' ? ' is-basic' : ''}">
  <header class="ms-head">
    <div class="ms-cmd">
      <span class="ms-brand"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 20V9M10 20V4M16 20v-8M22 20H2" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>${esc(T.brand)}</span>
      <div class="ms-dd" data-dd="sym"><button type="button" class="ms-ddb" aria-haspopup="listbox"><span data-k="symv">${S.sym}</span> ▾</button></div>
      <div class="ms-dd" data-dd="tf"><button type="button" class="ms-ddb" aria-haspopup="listbox"><span data-k="tfv">${S.tf}</span> ▾</button></div>
      <button type="button" class="ms-lay ms-m5${S.tf === '5m' ? ' is-on' : ''}" data-act="m5" data-k="m5" title="${esc(T.m5Tip)}">${esc(T.m5)}</button>
      <button type="button" class="ms-axis" data-act="axis" data-k="axis" hidden></button>
      <button type="button" class="ms-sq" data-act="guide" aria-label="${esc(T.guide)}"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2V5zM4 19a2 2 0 012-2h13" fill="none" stroke="currentColor" stroke-width="1.8"/></svg><span>${esc(T.guide)}</span></button>
      <div class="ms-layers" data-k="layers"></div>
    </div>
    <div class="ms-status" data-k="status"></div>
    <div class="ms-tools"><span class="ms-seg" role="group" aria-label="${esc(T.modeTip)}" title="${esc(T.modeTip)}"><button type="button" data-mode="basic" aria-pressed="${S.mode === 'basic'}">${esc(T.basic)}</button><button type="button" data-mode="adv" aria-pressed="${S.mode !== 'basic'}">${esc(T.adv)}</button></span><button type="button" class="ms-lay" data-act="model" aria-haspopup="menu">${esc(T.model)} ▾</button><button type="button" class="ms-lay" data-act="alerts" title="${esc(T.alerts)}" aria-label="${esc(T.alerts)}"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 20.5a2 2 0 004 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg></button><button type="button" class="ms-lay ms-help" data-act="help" aria-haspopup="menu"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>${esc(T.helpBtn)}<i data-k="unread" hidden></i></button></div>
    <div class="ms-metrics" data-k="metrics"></div>
  </header>
  <main class="ms-main">
    <section class="ms-chartpane" data-k="pane">
      <div class="ms-chart" data-k="chart"></div><canvas class="ms-ovl" data-k="ovl"></canvas>
      <button type="button" class="ms-focus" data-act="focus" title="${esc(T.focus)}" aria-label="${esc(T.focus)}"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
      <button type="button" class="ms-fit" data-act="fit">${esc(T.fit)}</button>
      <div class="ms-cd" data-k="cd" hidden></div>
      <div class="ms-banner" data-k="banner" hidden></div>
    </section>
    <div class="ms-col">
      <section class="ms-box ms-quick"><h4>${esc(T.quick)}</h4><ul data-k="quick"><li>${esc(T.loading)}</li></ul></section>
      <section class="ms-box ms-adv">${h4(T.gexProfile, 'gex', '<small data-k="gpnet"></small>')}<div class="ms-list" data-k="gp"><p class="ms-empty">${esc(T.loading)}</p></div><p class="ms-legend"><span class="is-call">▮ ${esc(T.legendCall)}</span><span class="is-put">▮ ${esc(T.legendPut)}</span></p></section>
      <section class="ms-box ms-adv">${h4(T.regime, 'regime')}<div class="ms-regime" data-k="regime"></div><p class="ms-verdict" data-k="verdict"></p><button type="button" class="ms-link" data-act="poslink">${esc(T.posLink)}</button></section>
      <section class="ms-box ms-grow">${h4(T.bigTape, 'tape', `<small data-k="tapeh"></small><button type="button" class="ms-h4b" data-act="fulltape">${esc(T.fullTape)}</button>`)}<div class="ms-tape" data-k="tapel"></div><p class="ms-meta" data-k="tapes">${esc(T.since)}</p></section>
    </div>
    <div class="ms-col ms-adv">
      <section class="ms-box">${h4(T.strikeProfile, 'strike', '<small data-k="hz"></small>')}<div class="ms-strikes" data-k="strikes"><p class="ms-empty">${esc(T.loading)}</p></div></section>
      <section class="ms-box ms-wh" data-k="wh" hidden></section>
      <section class="ms-box">${h4(T.levelB, 'levelB')}<p class="ms-lb" data-k="lb">—</p><p class="ms-meta">${esc(T.levelNote)}</p></section>
      <section class="ms-box ms-grow">${h4(T.netDollar, 'netDollar')}<div class="ms-list" data-k="nd"><p class="ms-empty">${esc(T.noFlow)}</p></div><p class="ms-meta" data-k="ndu"></p></section>
    </div>
  </main>
  <p class="ms-disc">${esc(T.disc)}</p>
</div>`;
    // the host element outlives a render: named handlers register once
    root.addEventListener('click', onClick); root.addEventListener('input', onInput); root.addEventListener('change', onChange);
    ['pointerover', 'focusin', 'pointerout', 'focusout'].forEach((n) => root.addEventListener(n, onTip));
    renderLayers(); renderStatus(); renderAxis();
    const pane = q('pane'); pane.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) toggleFocus(); });
  }
  const q = (k) => root.querySelector(`[data-k="${k}"]`);
  function renderLayers() {
    const stock = !!K.STOCKS[S.sym], has = (k) => R && R.mod && R.mod[k], gear = (act) => `<button type="button" class="ms-lay ms-gear" data-act="${act}" aria-haspopup="dialog"><svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>${esc(T.set)}</button>`;
    const lens = (l) => { const on = l === 'delta' ? S.lens.includes(l) : !!R.mod.fp.get(l); return `<button type="button" class="ms-lay${on ? ' is-on' : ''}" data-lens="${l}" aria-pressed="${on}" title="${esc(T.lensTip[l])}">${esc(T.lensT[l])}</button>`; };
    const b = (k, label, tip) => `<button type="button" class="ms-lay${S.on[k] ? ' is-on' : ''}" data-l="${k}" aria-pressed="${!!S.on[k]}"${tip ? ` title="${esc(tip)}"` : ''}>${esc(label)}</button>`;
    const fpL = S.on.fp && R && R.tradeSock ? K.fpHealth(R.tradeSock.health().map((h) => ({ connected: h.connected, last_received_at: h.last_received_at / 1000, last_exchange_at: h.last_exchange_at / 1000 })), Date.now() / 1000) : T.fp;
    const html = `${has('lmap') ? `<button type="button" class="ms-lay ms-strong" data-act="liqmap" aria-haspopup="dialog" title="${esc(T.liqmapTip)}">${esc(T.liqmap)}</button>` : ''}<span class="ms-grp">${has('fp') ? b('fp', fpL, T.of) : ''}${S.on.fp && has('fp') ? `<span class="ms-sub">${gear('fpset')}${LENSES.map(lens).join('')}</span>` : ''}${b('cvd', T.cvd)}${S.on.cvd ? `<button type="button" class="ms-lay${S.cvddiv ? ' is-on' : ''}" data-act="cvddiv" aria-pressed="${!!S.cvddiv}">${esc(T.div)}</button>` : ''}${b('tape', T.tape, T.tip.tape)}</span><span class="ms-sep">|</span><span class="ms-grp">${has('heat') ? b('heat', T.heat, T.heatTip) + (S.on.heat ? gear('heatset') : '') : ''}${b('book', stock ? 'OB' : T.obs, R && R.bookTip && R.bookTip.book)}${stock ? '' : b('bookp', T.obp, R && R.bookTip && R.bookTip.bookp)}</span>`;
    const box = q('layers'); if (box.innerHTML !== html) box.innerHTML = html;
  }
  function renderStatus() {
    const r = S.tapeRange;
    const nLiq = ['liq', 'liqb'].filter((k) => S.on[k]).length;
    let html = `<button type="button" class="ms-lay ms-liqbtn${nLiq ? ' is-on' : ''}" data-act="liqmenu" aria-haspopup="menu">${esc(T.liq)}${nLiq ? ' · ' + nLiq : ''} ▾</button><label class="ms-sl"><span data-k="tapelbl">${T.tapeT} ≥${K.money(tapeMin())}</span><input type="range" data-in="tape" min="${r[0]}" max="${r[1]}" value="${S.tapeIdx}" aria-label="${T.tapeT}"></label>`;
    if (S.on.fp && R && R.mod && R.mod.fp && R.mod.fp.get('imb')) html += `<label class="ms-sl"><span data-k="imblbl">${T.imbT} ≥${K.money(imbMin())}</span><input type="range" data-in="imb" min="${r[0]}" max="${r[1]}" value="${S.imbIdx}" aria-label="${T.imbT}"></label>`;
    html += `<span class="ms-tg" data-k="toggles"><label><input type="checkbox" data-tg="showlv"${S.showlv ? ' checked' : ''}> ${T.gexlv}</label><label title="${esc(T.volTip)}"><input type="checkbox" data-tg="showvpvr"${S.showvpvr ? ' checked' : ''}> ${T.vol}</label><label><input type="checkbox" data-tg="showwh"${S.showwh ? ' checked' : ''}> ${T.gexhist}</label>${S.showwh ? `<select data-in="whdays" aria-label="${T.gexhist}">${[1, 3, 7, 30].map((d) => `<option value="${d}"${d === S.whdays ? ' selected' : ''}>${d === 1 ? T.range24 : T.rangeD.replace('{n}', d)}</option>`).join('')}</select>` : ''}</span>`;
    if (S.on.fp && S.lens.includes('delta')) html += `<label class="ms-chk"><input type="checkbox" data-tg="deltavol"${S.deltavol ? ' checked' : ''}> ${T.dvol}</label>`;
    const box = q('status'); if (box.innerHTML !== html) box.innerHTML = html;
  }
  function renderAxis() { const b = q('axis'); const stock = !!K.STOCKS[S.sym]; b.hidden = !stock; if (!stock) return; b.textContent = S.axis === 'etf' ? T.axisEtf : T.axisReal; b.disabled = !R || !R.ratio; b.title = b.disabled ? T.axisNa : ''; }

  // ================================================================== controls
  function onClick(e) {
    const term = e.target.closest('[data-tip]'); if (term && !e.target.closest('button')) { showTip(term); return; }
    const t = e.target.closest('button,[data-dd]'); if (!t || !root.contains(t)) return;
    const dd = t.closest('[data-dd]'); if (dd && t.classList.contains('ms-ddb')) return openDD(dd);
    if (t.dataset.opt) { const dd2 = t.closest('[data-dd]'); closeDD(); if (dd2.dataset.dd === 'sym') setSym(t.dataset.opt); else setTf(t.dataset.opt); return; }
    if (t.dataset.l) return toggleLayer(t.dataset.l);
    if (t.dataset.lens) { const l = t.dataset.lens; if (l === 'delta') { S.lens = S.lens.includes(l) ? [] : [l]; save(); rebuildChart(); } else { R.mod.fp.set(l, !R.mod.fp.get(l)); draw(); } renderLayers(); renderStatus(); return; }
    if (t.dataset.mode) { if (t.dataset.mode === S.mode) return; S.mode = t.dataset.mode; save(); root.querySelector('.ms-root').classList.toggle('is-basic', S.mode === 'basic'); root.querySelectorAll('[data-mode]').forEach((n) => n.setAttribute('aria-pressed', String(n.dataset.mode === S.mode))); ['gp', 'nd'].forEach((k) => { q(k).dataset.spot = ''; }); paintAll(); return; }
    const act = t.dataset.act;
    if (act === 'm5') { if (S.tf !== '5m') { S.prevTf = S.tf; setTf('5m'); } else setTf(S.prevTf && S.prevTf !== '5m' ? S.prevTf : '1h'); return; }
    if (act === 'model') return modelMenu(t);
    if (act === 'help') return helpMenu(t);
    if (act === 'fulltape') return R.mod.tape ? R.mod.tape.open({ minUsd: tapeMin() }) : fullTape();
    if (act === 'liqmap') return R.mod.lmap.openMap();
    if (act === 'fpset') return R.mod.fp.panel(t);
    if (act === 'heatset') return R.mod.heat.panel(t);
    if (act === 'cvddiv') { S.cvddiv = !S.cvddiv; save(); renderLayers(); paintDivergence(); return; }
    if (act === 'alerts') { if (window.BCHub && window.BCHub.open) window.BCHub.open('notify'); return; }
    if (act === 'axis') { if (!R.ratio) return; S.axis = S.axis === 'etf' ? 'real' : 'etf'; save(); renderAxis(); paintAll(); R.chart.priceScale('right').applyOptions({ autoScale: true }); resetView(); }
    else if (act === 'guide') guide();
    else if (act === 'focus') toggleFocus();
    else if (act === 'fit') { R.chart.priceScale('right').applyOptions({ autoScale: true }); resetView(); }
    else if (act === 'liqmenu') liqMenu(t);
    else if (act === 'poslink') ctx.go('signal', { sig: 'all' });
  }
  function onInput(e) {
    const t = e.target, k = t.dataset.in; if (!k) return;
    if (k === 'tape') { S.tapeIdx = +t.value; q('tapelbl').textContent = `${T.tapeT} ≥${K.money(tapeMin())}`; save(); paintTape(); draw(); paintLevelBehaviour(); }
    else if (k === 'imb') { S.imbIdx = +t.value; q('imblbl').textContent = `${T.imbT} ≥${K.money(imbMin())}`; save(); R.mod.fp.set('imbMin', imbMin()); draw(); }
    else if (k === 'liq') { S.liqmin = +t.value; const l = document.querySelector('.ms-menu [data-k="liqlbl"]'); if (l) l.textContent = `${T.liqFlowT} ≥${K.money(liqMin())}`; save(); draw(); }
  }
  function onChange(e) {
    const t = e.target;
    if (t.dataset.tg) { S[t.dataset.tg] = t.checked; save(); if (t.dataset.tg === 'showwh') { renderStatus(); paintGexHistory(); } else if (t.dataset.tg === 'deltavol') rebuildChart(); else { paintLevels(); draw(); } }
    else if (t.dataset.in === 'whdays') { S.whdays = +t.value; save(); paintGexHistory(); }
  }
  function openDD(dd) { let offKey = null;
    closeDD(); const opts = dd.dataset.dd === 'sym' ? K.SYMS : K.TFS, cur = dd.dataset.dd === 'sym' ? S.sym : S.tf;
    const ul = document.createElement('div'); ul.className = 'ms-ddl'; ul.setAttribute('role', 'listbox');
    ul.innerHTML = opts.map((o) => `<button type="button" role="option" data-opt="${o}" class="${o === cur ? 'is-on' : ''}" aria-selected="${o === cur}">${o}${dd.dataset.dd === 'sym' && K.STOCKS[o] ? ` <small>${SRC[o].proxy}</small>` : ''}</button>`).join('');
    dd.appendChild(ul);
    const out = (e) => { if (!dd.contains(e.target)) closeDD(); }; const key = (e) => { if (e.key === 'Escape') closeDD(); };
    document.addEventListener('pointerdown', out, true); offKey = keyOn(key); // sync: opened on click, after its pointerdown
    R.ddClose = () => { document.removeEventListener('pointerdown', out, true); (offKey && offKey()); };
  }
  function closeDD() { root.querySelectorAll('.ms-ddl').forEach((n) => n.remove()); if (R && R.ddClose) { R.ddClose(); R.ddClose = null; } }
  function setSym(sym) { if (sym === S.sym) return; S.sym = sym; S.exp = ctx.store.get('exp_' + sym, 'all'); loadThresholds(); save(); stopAll(); render(); boot(); }
  function setTf(tf) { if (tf === S.tf) return; if (tf === '5m') S.prevTf = S.tf; S.tf = tf; save(); q('tfv').textContent = tf; q('m5').classList.toggle('is-on', tf === '5m'); R.token = ++GEN; R.bars = []; R.loadingOlder = false; R.healing = false; startBars(); R.fp = new Map(); R.liqBars = liqBarsOf(R.liqs); R.cvdBars = null; Object.values(R.mod).forEach((m) => { if (m.setTf) m.setTf(); }); rebuildChart(); loadCandles(true).then(() => { if (S.on.cvd) loadCvd(); paintAll(); resetView(); }); }
  function toggleLayer(k) {
    S.on[k] = !S.on[k]; save(); renderLayers(); renderStatus();
    if (k === 'cvd') { rebuildChart(); if (S.on.cvd) loadCvd(); }
    else if (k === 'fp') { if (S.on.fp && R.mod.fp) R.mod.fp.load(); rebuildChart(); renderLayers(); renderStatus(); fpZoom(); }
    else if (k === 'book' || k === 'bookp') { if (S.on[k]) pollBooks(); draw(); }
    else if (k === 'liq') { if (S.on.liq) { loadLiqZones(); if (R.mod.lmap) R.mod.lmap.load(); } draw(); }
    else if (k === 'heat') { if (S.on.heat) R.mod.heat.load().then(heatNote); else banner(null); draw(); }
    else draw();
    if (k === 'tape') paintTape();
  }
  // cell numbers need bars about 52 px wide: turning the footprint on zooms to the newest bars, turning it off goes back
  function fpZoom() {
    if (!R.chart || !R.bars.length) return; const ts = R.chart.timeScale(), n = R.bars.length;
    if (S.on.fp) { R.preFp = ts.getVisibleLogicalRange(); const k = Math.max(4, Math.floor(ts.width() / 52)); if (!R.preFp || R.preFp.to - R.preFp.from > k) ts.setVisibleLogicalRange({ from: n - k + 1.5, to: n + 1.5 }); } else if (R.preFp) { ts.setVisibleLogicalRange(R.preFp); R.preFp = null; }
  }
  function popMenu(btn, html) { let offKey = null;
    document.querySelectorAll('.ms-menu').forEach((n) => n.remove());
    const m = document.createElement('div'); m.className = 'ms-menu'; m.setAttribute('role', 'menu'); m.innerHTML = html;
    document.body.appendChild(m); const r = btn.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.left)) + 'px'; m.style.top = Math.max(8, Math.min(innerHeight - m.offsetHeight - 8, r.bottom + 6)) + 'px';
    const close = () => { m.remove(); document.removeEventListener('pointerdown', out, true); (offKey && offKey()); removeEventListener('scroll', sc, true); };
    const out = (e) => { if (!m.contains(e.target) && !btn.contains(e.target)) close(); }; const key = (e) => { if (e.key === 'Escape') { close(); btn.focus(); } }; const sc = (e) => { if (e.target.contains(btn)) close(); }; // the side lists scroll by themselves every few seconds: only a scroll that moves the button closes it
    document.addEventListener('pointerdown', out, true); setTimeout(() => addEventListener('scroll', sc, true)); offKey = keyOn(key); offs.push(close);
    return { m, close };
  }
  const expText = (label) => { const p = /^(\d{1,2})([A-Z]{3})(\d{2})$/.exec(label || ''); return p ? `${P(+p[1])}/${P(['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'].indexOf(p[2]) + 1)}` : label; };
  function modelMenu(btn) {
    const stock = !!K.STOCKS[S.sym], ex = (R && R.base && R.base.expiries) || [], opt = (v, l, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`;
    const { m } = popMenu(btn, `<h5>${esc(T.model)}</h5><label class="ms-mrow">${esc(T.mExp)}<select data-m="exp">${opt('all', stock ? T.mAll : T.mAllC, S.exp)}${ex.map((e) => opt(e.label, expText(e.label), S.exp)).join('')}</select></label>
      <label class="ms-mrow">${esc(T.mNlv)}<select data-m="nlv">${[3, 5, 8, 12].map((n) => opt(n, n, S.nlv)).join('')}</select></label><label class="ms-mrow">${esc(T.mBand)}<select data-m="band">${[5, 10, 20, 50].map((n) => opt(n, '±' + n + '%', S.band)).join('')}</select></label><p class="ms-mnote">${esc(stock ? T.mHow : T.mHowC)}</p>`);
    m.addEventListener('change', (e) => { const k = e.target.dataset.m; if (!k || !R) return; if (k === 'exp') setExp(e.target.value); else { S[k] = +e.target.value; save(); q('gp').dataset.spot = ''; paintLevels(); paintProfile(); draw(); } });
  }
  function setExp(v) { S.exp = v; save(); applyExpiry().then(() => { if (R) paintSnapshot(); }); }
  function helpMenu(btn) {
    const ai = document.querySelector('.ai-launch'), sw = document.querySelector('.sw-launch');
    const { m, close } = popMenu(btn, `${ai ? `<button type="button" class="ms-mbtn" data-h="ai">${esc(T.askAi)}</button>` : ''}${sw ? `<button type="button" class="ms-mbtn" data-h="sw">${esc(T.chatUs)}</button>` : ''}<button type="button" class="ms-mbtn" data-h="guide">${esc(T.readGuide)}</button>`);
    m.addEventListener('click', (e) => { const h = e.target.dataset.h; if (!h) return; close(); if (h === 'ai') ai.click(); else if (h === 'sw') sw.click(); else guide(); });
  }
  // one-sentence explanations: hover, keyboard focus or a tap on the term
  function onTip(e) { const el = e.target.closest && e.target.closest('[data-tip]'); if (!el) return; if (e.type === 'pointerout' || e.type === 'focusout') { if (!el.contains(e.relatedTarget)) hideTip(); } else if (e.pointerType !== 'touch') showTip(el); }
  function hideTip() { document.querySelectorAll('.ms-tip').forEach((n) => n.remove()); }
  function showTip(el) {
    hideTip(); const txt = el.dataset.tip; if (!txt) return; const n = document.createElement('div'); n.className = 'ms-tip'; n.setAttribute('role', 'tooltip'); n.textContent = txt; document.body.appendChild(n);
    const r = el.getBoundingClientRect(); n.style.left = Math.max(8, Math.min(innerWidth - n.offsetWidth - 8, r.left)) + 'px'; n.style.top = (r.bottom + 6 + n.offsetHeight > innerHeight ? r.top - n.offsetHeight - 6 : r.bottom + 6) + 'px';
    later(() => n.remove(), 8000);
  }
  function fullTape() { let offKey = null, side = '';
    const m = document.createElement('div'); m.className = 'ms-modal';
    m.innerHTML = `<div class="ms-modal-bg" data-x="1"></div><div class="ms-modal-card" role="dialog" aria-modal="true" aria-labelledby="ms-t-t"><header><h3 id="ms-t-t">${esc(T.fullT)} · ${S.sym}</h3><button type="button" data-x="1" aria-label="${esc(T.close)}">×</button></header><div class="ms-ftbar"><span class="ms-seg">${[['', T.all], ['buy', T.buys], ['sell', T.sells]].map(([k, l]) => `<button type="button" data-side="${k}" aria-pressed="${k === ''}">${esc(l)}</button>`).join('')}</span><span data-k="ftsum"></span></div><div class="ms-ft"></div><p class="ms-meta">${esc(tapeNote())}</p></div>`;
    document.body.appendChild(m);
    const paint = () => { const all = R.trades.filter((t) => t.usd >= tapeMin()), rows = all.filter((t) => !side || t.side === side), sum = (k) => all.filter((t) => t.side === k).reduce((a, t) => a + t.usd, 0); m.querySelector('.ms-ft').innerHTML = rows.slice(-1000).reverse().map(tapeRow).join('') || `<p class="ms-empty">${esc(T.noTape)}</p>`; m.querySelector('[data-k=ftsum]').innerHTML = `≥${K.money(tapeMin())} · ${esc(T.nTrades.replace('{n}', rows.length))} · <b class="is-up">${esc(T.buys)} ${K.usd(sum('buy'))}</b> · <b class="is-down">${esc(T.sells)} ${K.usd(sum('sell'))}</b>`; };
    paint(); const close = () => { m.remove(); (offKey && offKey()); }; const key = (e) => { if (e.key === 'Escape') close(); };
    m.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) return close(); const b = e.target.closest('[data-side]'); if (b) { side = b.dataset.side; m.querySelectorAll('[data-side]').forEach((n) => n.setAttribute('aria-pressed', String(n === b))); paint(); } });
    offKey = keyOn(key); offs.push(close); m.querySelector('header button').focus();
  }
  function liqMenu(btn) { let offKey = null;
    document.querySelectorAll('.ms-menu').forEach((n) => n.remove());
    const m = document.createElement('div'); m.className = 'ms-menu'; m.setAttribute('role', 'menu');
    const row = (k, label, dis, note) => `<label class="ms-mrow${dis ? ' is-dis' : ''}"><input type="checkbox" data-ml="${k}"${S.on[k] ? ' checked' : ''}${dis ? ' disabled' : ''}> ${esc(label)}${note ? ` <small>${esc(note)}</small>` : ''}</label>`;
    m.innerHTML = `<h5>${esc(T.potential)}</h5>${row('liq', T.liqLayer)}${R.mod.lmap ? `<div class="ms-mbtns"><button type="button" class="ms-lay" data-lq="set">${esc(T.set)}</button><button type="button" class="ms-lay" data-lq="map">${esc(T.liqFull)}</button></div>` : ''}
      <h5>${esc(T.happened)}</h5>${row('liqb', T.liqFlow)}<label class="ms-sl"><span data-k="liqlbl">${T.liqFlowT} ≥${K.money(liqMin())}</span><input type="range" data-in="liq" min="${K.LIQ_RANGE[0]}" max="${K.LIQ_RANGE[1]}" value="${S.liqmin}"></label><p class="ms-mnote">${esc(T.liqNote)}</p>`;
    document.body.appendChild(m); const r = btn.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(innerWidth - 258, r.left)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
    m.addEventListener('change', (e) => { const k = e.target.dataset.ml; if (k) toggleLayer(k); });
    m.addEventListener('input', onInput); m.addEventListener('click', (e) => { const h = e.target.dataset.lq; if (!h) return; close(); if (h === 'map') R.mod.lmap.openMap(); else R.mod.lmap.panel(q('status').querySelector('[data-act=liqmenu]')); });
    const close = () => { m.remove(); document.removeEventListener('pointerdown', out, true); (offKey && offKey()); removeEventListener('scroll', sc, true); };
    const out = (e) => { if (!m.contains(e.target) && !btn.contains(e.target)) close(); }; const key = (e) => { if (e.key === 'Escape') { close(); btn.focus(); } }; const sc = (e) => { if (e.target.contains(btn)) close(); }; // the side lists scroll by themselves every few seconds: only a scroll that moves the button closes it
    document.addEventListener('pointerdown', out, true); setTimeout(() => addEventListener('scroll', sc, true)); offKey = keyOn(key); offs.push(close);
  }
  function guide() { let offKey = null;
    const m = document.createElement('div'); m.className = 'ms-modal';
    m.innerHTML = `<div class="ms-modal-bg" data-x="1"></div><div class="ms-modal-card" role="dialog" aria-modal="true" aria-labelledby="ms-g-t"><header><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2V5z" fill="none" stroke="currentColor" stroke-width="1.8"/></svg><h3 id="ms-g-t">${esc(T.guideT)}</h3><button type="button" data-x="1" aria-label="${esc(T.close)}">×</button></header><div class="ms-modal-body">${T.guideBody}</div></div>`;
    document.body.appendChild(m); const close = () => { m.remove(); (offKey && offKey()); }; const key = (e) => { if (e.key === 'Escape') close(); };
    m.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) close(); }); offKey = keyOn(key); offs.push(close); m.querySelector('header button').focus();
  }
  function toggleFocus() { let offKey = null;
    const pane = root.querySelector('.ms-root');
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    if (root.classList.contains('ms-focus-host')) { root.classList.remove('ms-focus-host'); later(() => draw(), 60); return; }
    const fb = () => { root.classList.add('ms-focus-host'); later(() => draw(), 60); };
    if (pane.requestFullscreen) pane.requestFullscreen().then(() => { root.classList.add('ms-focus-host'); later(() => draw(), 120); }).catch(fb); else fb();
    const key = (e) => { if (e.key === 'Escape' && root.classList.contains('ms-focus-host') && !document.fullscreenElement) { root.classList.remove('ms-focus-host'); later(() => draw(), 60); } };
    const fs = () => { if (!document.fullscreenElement) { root.classList.remove('ms-focus-host'); later(() => draw(), 60); document.removeEventListener('fullscreenchange', fs); } };
    offKey = keyOn(key); document.addEventListener('fullscreenchange', fs); offs.push(() => { (offKey && offKey()); document.removeEventListener('fullscreenchange', fs); });
  }

  // ================================================================== chart
  function buildChart() {
    const LWC = window.LightweightCharts, box = q('chart'); if (!LWC || !box) return;
    R.footF = null; const ch = LWC.createChart(box, {
      autoSize: true, layout: { attributionLogo: true, fontFamily: 'Inter, "Be Vietnam Pro", system-ui, sans-serif', fontSize: 11, panes: { separatorColor: cssv('--color-hairline') } },
      crosshair: { mode: LWC.CrosshairMode.Normal }, timeScale: { timeVisible: true, secondsVisible: false, rightOffset: 8, tickMarkFormatter: (t, type) => { const d = new Date(t * 1000); return type <= 2 ? `${P(d.getDate())}/${P(d.getMonth() + 1)}` : `${P(d.getHours())}:${P(d.getMinutes())}`; } },
      localization: { timeFormatter: (t) => { const d = new Date(t * 1000); return `${P(d.getDate())}/${P(d.getMonth() + 1)} ${P(d.getHours())}:${P(d.getMinutes())}`; } },
      handleScroll: { vertTouchDrag: window.innerWidth >= 700 }, handleScale: { axisPressedMouseMove: { price: true, time: true }, axisDoubleClickReset: { price: true, time: true } },
    });
    // Phones: a vertical swipe on the chart scrolls the page, but a swipe that starts on the price ruler drags the price scale (as on the Chart tab).
    if (box._axisTouch) box.removeEventListener('touchstart', box._axisTouch, true);
    box._axisTouch = (e) => { const t = e.touches && e.touches[0]; if (!t) return; const w = ch.priceScale('right').width(); ch.applyOptions({ handleScroll: { vertTouchDrag: window.innerWidth >= 700 || t.clientX >= box.getBoundingClientRect().right - w } }); };
    box.addEventListener('touchstart', box._axisTouch, { capture: true, passive: true });
    R.chart = ch;
    R.candle = ch.addSeries(LWC.CandlestickSeries, { borderVisible: false, priceLineVisible: true });
    R.liqvol = ch.addSeries(LWC.HistogramSeries, { priceScaleId: 'liqvol', title: 'LiqVol', lastValueVisible: !!R.src.crypto, priceLineVisible: false, priceFormat: { type: 'custom', formatter: (v) => K.usd(v) } });
    fitScales();
    const mk = (opt) => ch.addSeries(LWC.LineSeries, Object.assign({ lineWidth: 2, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false, autoscaleInfoProvider: () => null, lineType: LWC.LineType.WithSteps }, opt), 0);
    const dots = { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.5 }; // a wall can jump between two far strikes: dots, not vertical lines
    R.wh = { cw: mk(dots), pw: mk(dots), flip: mk({ lineStyle: LWC.LineStyle.Dashed }) };
    let pane = 1;
    if (S.on.cvd) { R.cvd = ch.addSeries(LWC.CandlestickSeries, { priceFormat: { type: 'custom', formatter: (v) => v.toFixed(1) + 'M' } }, pane); R.cvdPane = pane++; R.cvdMarkers = LWC.createSeriesMarkers ? LWC.createSeriesMarkers(R.cvd, []) : null; R.divLines = []; } else R.cvd = null;
    if (S.on.fp && S.lens.includes('delta')) { R.delta = ch.addSeries(LWC.HistogramSeries, { priceFormat: { type: 'volume' } }, pane); R.deltaPane = pane++; } else R.delta = null;
    try { const panes = ch.panes(); if (R.cvd) panes[R.cvdPane].setHeight(120); if (R.delta) panes[R.deltaPane].setHeight(90); } catch (e) { /* older API */ }
    applyTheme();
    let raf = 0; const sched = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
    ch.timeScale().subscribeVisibleLogicalRangeChange((r) => { sched(); if (r && r.from < 30) loadOlder(); });
    ch.subscribeCrosshairMove((p) => { const pt = p && p.point && p.paneIndex !== 1 && p.paneIndex !== 2 ? p.point : null; R.cross = pt ? { x: pt.x, y: pt.y, time: p.time || null, price: unPx(R.candle.coordinateToPrice(pt.y)) } : null; if (S.on.fp || S.on.heat || S.on.liq) sched();
      const cd = q('cd'); if (!cd || cd.hidden) return; const y = p && p.point ? p.point.y : null; cd.classList.toggle('is-faded', y != null && Math.abs(y - (parseFloat(cd.style.top) || 0)) < 24); });
    // after a resize (or when the pane was hidden) the candles must still be in view; otherwise go back to the latest ones
    R.ro = new ResizeObserver(() => { sched(); if (!R || !R.chart || !R.bars.length || !box.clientWidth) return; const r = R.chart.timeScale().getVisibleLogicalRange(); if (!r || r.to < 1 || r.from > R.bars.length - 1) resetView(); }); R.ro.observe(box); R.sched = sched;
    R.levelLines = [];
  }
  // the footprint totals rows sit at the bottom of pane 0: keep candles and the liquidation bars above them
  function fitScales() {
    if (!R || !R.chart) return; let H = 0; try { H = R.chart.panes()[0].getHeight(); } catch (e) { /* older API */ } H = H || q('chart').clientHeight || 500;
    const f = S.on.fp && R.mod.fp && R.mod.fp.footerHeight ? Math.min(0.3, R.mod.fp.footerHeight() / H) : 0; if (R.footF === f) return; R.footF = f;
    R.chart.priceScale('liqvol').applyOptions({ scaleMargins: { top: Math.max(0.5, 0.82 - f), bottom: f }, visible: false }); R.chart.priceScale('right').applyOptions({ scaleMargins: { top: 0.06, bottom: 0.1 + f } });
  }
  function rebuildChart() { if (!R) return; const range = R.chart ? R.chart.timeScale().getVisibleLogicalRange() : null; if (R.ro) R.ro.disconnect(); if (R.chart) R.chart.remove(); R.chart = null; buildChart(); paintAll(); if (range && R.bars.length && range.to <= R.bars.length + 40 && range.from > -40) R.chart.timeScale().setVisibleLogicalRange(range); else resetView(); }
  function applyTheme() {
    const c = colors(), ch = R.chart; if (!ch) return; R.c = c; R.fpMode = S.on.fp;
    ch.applyOptions({ layout: { background: { type: 'solid', color: c.bg }, textColor: c.text }, grid: { vertLines: { color: rgba(c.grid, 0.5) }, horzLines: { color: rgba(c.grid, 0.5) } }, rightPriceScale: { borderColor: c.grid }, timeScale: { borderColor: c.grid } });
    const hollow = S.on.fp ? { upColor: 'rgba(0,0,0,0)', downColor: 'rgba(0,0,0,0)', borderVisible: true, borderUpColor: c.muted, borderDownColor: c.muted, wickUpColor: c.muted, wickDownColor: c.muted } : { upColor: c.up, downColor: c.down, borderVisible: false, wickUpColor: c.up, wickDownColor: c.down };
    R.candle.applyOptions(hollow);
    R.wh.cw.applyOptions({ color: c.up }); R.wh.pw.applyOptions({ color: c.down }); R.wh.flip.applyOptions({ color: c.flip });
    if (R.cvd) R.cvd.applyOptions({ upColor: c.up, downColor: c.down, borderVisible: false, wickUpColor: c.up, wickDownColor: c.down });
  }
  // price axis: crypto ratio 1; stocks "real" multiplies option prices, "etf" divides candles/tape/book
  const optPx = (p) => (R.ratio && S.axis === 'real' ? p * R.ratio : p);
  const mktPx = (p) => (R.ratio && S.axis === 'etf' ? p / R.ratio : p);
  const unPx = (p) => (p == null ? null : R.ratio && S.axis === 'etf' ? p * R.ratio : p);
  // points outside the candles add empty bars to the shared time scale, and every bar index (view, footprint, scroll) shifts
  const onBars = (t) => R.bars.length > 0 && t >= R.bars[0].time && t <= R.bars[R.bars.length - 1].time;
  function resetView() { if (!R || !R.chart || !R.bars.length) return; const n = R.bars.length; R.chart.timeScale().setVisibleLogicalRange({ from: n - 120, to: n + 6 }); }

  // ================================================================== boot + data
  function boot() {
    const src = SRC[S.sym];
    R = { token: ++GEN, bars: [], src, snap: null, snapErr: null, trades: [], fp: new Map(), nd: new Map(), liqs: [], liqBars: new Map(), books: {}, bookTip: {}, cvdPts: [], streams: [], whSnaps: [], ratio: null, done: false, loadingOlder: false, fullN: 0 };
    makeMods(); buildChart(); renderLayers(); renderStatus();
    const isStock = !!K.STOCKS[S.sym];
    const jobs = [loadCandles(), loadSnapshot()];
    const my = R.token, done = () => { if (R && R.token === my) afterBoot(); };
    if (isStock) { Promise.resolve().then(() => jobs[1]).then(() => jobs[0]).then(done); }
    else Promise.allSettled(jobs).then(done);
    if (S.on.cvd) loadCvd();
    loadLiqZones(); loadMods();
    loadPositioning();
    startStreams();
    loadHistory(); loadLiqAgg();
    every(() => { if (!R) return; if (!R.bars.length && !R.loadingBars) loadCandles(true).then((ok) => { if (ok) { startBars(); paintAll(); resetView(); } }); if (!R.tapeSeeded) loadHistory(); unread(); }, 10000);
    every(tick1s, 1000); every(loadSnapshot, 45000); every(correctLast, 15000); every(() => { if (S.on.cvd) loadCvd(); loadLiqZones(); loadMods(); loadPositioning(); loadLiqAgg(); }, 60000);
    every(() => { if (S.on.fp) { renderLayers(); draw(); } paintNetDollar(); }, 4000);
    every(() => { if (S.on.book || S.on.bookp) pollBooks(); }, 3000);
    every(paintTape, 10000);
  }
  function makeMods() {
    const my = R.token, alive = () => !!R && R.token0 === my; R.token0 = my; R.mod = {}; const B = window.BCMs || {};
    const env = { lang: ctx.lang, sym: S.sym, crypto: !!R.src.crypto, tf: () => S.tf, tfSec: () => K.TF_SEC[S.tf], store: ctx.store, srv: (p, a, t) => (M.srv ? M.srv(p, a, t) : Promise.resolve(null)), colors: () => (R && R.c) || colors(), rgba, usd: K.usd,
      fmtPx: (p) => { const v = R ? mktPx(p) : p; return SC.fmtNum(v, v >= 1000 ? 0 : v >= 10 ? 2 : 4); }, bars: () => (R ? R.bars : []), redraw: () => { if (alive() && R.sched) R.sched(); }, alive, liqModel: () => (R && R.liqNow) || null, go: (t, p) => ctx.go(t, p), later, every };
    Object.entries(MODS).forEach(([k, n]) => { if (B[n] && B[n].create) { try { R.mod[k] = B[n].create(env); } catch (e) { console.warn('[ms] ' + n, e); } } });
    if (R.mod.fp) R.mod.fp.set('imbMin', imbMin());
  }
  function loadMods() { if (!R) return; if (S.on.fp && R.mod.fp) R.mod.fp.load(); if (S.on.heat && R.mod.heat) R.mod.heat.load().then(heatNote); if (S.on.liq && R.mod.lmap) R.mod.lmap.load(); }
  // the heatmap only exists from the day our server started recording: say so once per run instead of showing an empty layer
  function heatNote() {
    if (!R || !S.on.heat || !R.mod.heat || R.heatSaid) return; const st = R.mod.heat.status(), d = st && st.from ? new Date(st.from) : null; if (d && Date.now() - st.from > 3 * 86400000) return; R.heatSaid = true;
    banner(d ? T.heatFrom.replace('{t}', `${P(d.getHours())}:${P(d.getMinutes())} ${P(d.getDate())}/${P(d.getMonth() + 1)}`) : T.heatNone.replace('{s}', S.sym)); later(() => { if (R && !R.candleErr) banner(null); }, 7000);
  }
  function afterBoot() { if (!R) return; resetView(); paintAll(); }
  async function loadCandles(full, once) {
    const D = window.BCChartData, my = R.token, tfSec = K.TF_SEC[S.tf], w = K.candleWindow(tfSec); R.fullN = w.full; R.done = false; R.loadingBars = my;
    try {
    for (let i = 0; i < (once ? 1 : 3); i++) {
      try {
        const bars = await D.getBars(R.src.sym, S.tf, { limit: w.first }); if (!R || my !== R.token) return false;
        if (!bars.length) throw new Error('empty'); const old = full ? [] : R.bars.filter((b) => b.time < bars[0].time); // a refresh keeps the older bars already loaded, or the view would jump back
        const join = old.length && bars[0].time - old[old.length - 1].time <= tfSec * 4, cut = old.length && !join; R.bars = join ? old.concat(bars) : bars; if (bars.length < w.first * 0.5) R.done = true; computeRatio(); paintCandles(); if (R.candleErr) { R.candleErr = false; banner(null); } if (full || cut) resetView(); return true;
      } catch (e) { if (!once) await new Promise((r) => setTimeout(r, 500 * (i + 1))); }
    }
    if (!once && R && my === R.token) { R.candleErr = true; banner(T.retry); } return false;
    } finally { if (R && R.loadingBars === my) R.loadingBars = 0; }
  }
  async function loadOlder() {
    if (!R || R.loadingOlder || R.done || !R.bars.length || R.bars.length >= R.fullN) return;
    R.loadingOlder = true; const my = R.token, D = window.BCChartData;
    try {
      const want = Math.min(1500, R.fullN - R.bars.length); const older = await D.getBars(R.src.sym, S.tf, { limit: want, endSec: R.bars[0].time });
      if (my !== R.token) return; const fresh = older.filter((b) => b.time < R.bars[0].time);
      if (fresh.length < want * 0.9) R.done = true;
      if (fresh.length) { const range = R.chart.timeScale().getVisibleLogicalRange(); R.bars = fresh.concat(R.bars); paintCandles(); if (range) R.chart.timeScale().setVisibleLogicalRange({ from: range.from + fresh.length, to: range.to + fresh.length }); }
    } catch (e) { /* retry on next scroll */ } finally { if (R) R.loadingOlder = false; }
  }
  // ETF price → market price: the server's ratio (both prices at the same moment). The old "last 3 candles ÷ ETF price" depended
  // on the timeframe, so the same level moved between 1h and 1d; it is only the fallback when the server has no ratio.
  function computeRatio() { const was = R.ratio, s = R.base || R.snap; R.ratio = K.STOCKS[S.sym] && s ? (s.flow_divisor > 0 ? s.flow_divisor : R.ratio || (R.bars.length ? K.axisRatio(R.bars.map((b) => b.close), s.spot) : null)) : null; renderAxis(); if (S.axis === 'etf' && R.ratio !== was && R.bars.length) paintCandles(); }
  // the snapshot the page may draw: for ETFs only once the ratio is known, so ETF prices never appear on the market axis
  const snapNow = () => (R && R.snap && (!K.STOCKS[S.sym] || R.ratio) ? R.snap : null);
  async function applyExpiry() {
    if (!R || !R.base) return; const my = R.token, b = R.base; R.snap = b; if (S.exp === 'all') return;
    if (!(b.expiries || []).some((e) => e.label === S.exp)) { if ((b.expiries || []).length) { S.exp = 'all'; save(); banner(T.expired); later(() => banner(null), 6000); } return; }
    const j = M.srv ? await M.srv('gex/' + (R.src.opt || S.sym).toLowerCase() + '/exp.json', 30 * 60000, 55000) : null; if (!R || my !== R.token || R.base !== b) return;
    const x = j && j.expiries && j.expiries[S.exp]; if (x) R.snap = Object.assign({}, b, x, { expiries: b.expiries, netdollar: b.netdollar, nd_bucket: b.nd_bucket, hvl: b.hvl, one_exp: S.exp });
  }
  function startBars() {
    const D = window.BCChartData, src = R.src, my = R.token; if (R.offBars) { try { R.offBars(); } catch (e) { /* noop */ } }
    // live candle with gap guard: a bar > 1.5 periods after the last bar triggers a full refetch (heal)
    const off = D.subscribeBars(src.sym, S.tf, R.onBar = (b) => {
      if (!R || my !== R.token || !R.bars.length) return; const last = R.bars[R.bars.length - 1];
      const act = K.barAction(last.time, b.time, K.TF_SEC[S.tf], R.healedOk ? Date.now() - R.healedOk : null);
      if (act === 'drop') return; if (act === 'heal') { heal(); return; }
      if (act === 'replace') R.bars[R.bars.length - 1] = b; else R.bars.push(b);
      R.candle.update(barOut(b)); R.lastTick = Date.now(); if (!R.drawT) R.drawT = setTimeout(() => { if (R) { R.drawT = 0; draw(); paintMetrics(); } }, 1200);
    });
    R.offBars = off;
  }
  function startStreams() {
    const src = R.src; startBars(); offs.push(() => { if (R && R.offBars) R.offBars(); });
    const venues = src.crypto ? ['binance_perp', 'binance_spot', 'bybit', 'okx', 'hl', 'coinbase_spot'] : ['hl', 'binance_perp', 'bybit', 'okx'];
    // SPY/QQQ perps on Binance/Bybit/OKX are quoted like the ETF: put them on the scale of the candles
    const conv = src.perpUnit === 'etf' ? (t) => { if (t.venue !== 'hl') { if (!R || !R.ratio) return; t = Object.assign({}, t, { px: t.px * R.ratio, sz: t.sz / R.ratio }); } onTrade(t); } : onTrade;
    R.tradeSock = M.trades({ base: src.base || src.perp, hl: src.hl, venues }, conv); R.streams.push(R.tradeSock);
    if (src.crypto || src.perp) R.streams.push(M.liquidations({ base: src.base || src.perp }, onLiq));
  }
  async function heal() {
    if (!R || R.healing) return; R.healing = true; R.heals = (R.heals || 0) + 1; const my = R.token;
    for (let i = 1; i <= 5; i++) {
      const ok = await loadCandles(false, true); if (!R || my !== R.token) return;
      if (ok) { R.healedOk = Date.now(); break; }
      await new Promise((r) => setTimeout(r, 600 * i));
    }
    if (R) R.healing = false;
  }
  async function correctLast() { if (!R || !R.bars.length) return; try { const b = await window.BCChartData.getBars(R.src.sym, S.tf, { limit: 2 }); b.forEach((x) => { const i = R.bars.findIndex((y) => y.time === x.time); if (i >= 0) { R.bars[i] = x; R.candle.update(barOut(x)); } }); } catch (e) { /* noop */ } }
  function resume() { loadSnapshot(); const hiddenFor = Date.now() - (R.lastTick || 0); if (hiddenFor < 2 * K.TF_SEC[S.tf] * 1000) correctLast(); else heal(); if (S.on.cvd) loadCvd(); }
  const lqPx = (p) => mktPx(R.src.perpUnit === 'etf' ? (R.ratio ? p * R.ratio : NaN) : p);
  const barOut = (b) => ({ time: b.time, open: mktPx(b.open), high: mktPx(b.high), low: mktPx(b.low), close: mktPx(b.close) });
  const refPx = (px) => (R.bars.length ? R.bars[R.bars.length - 1].close : px || 100);
  const fpStep = (px) => SC.niceStep(refPx(px) * 0.0005);
  const ndStep = (px) => R.ndS || (R.ndS = SC.niceStep(refPx(px) * 0.001));
  function onTrade(t) {
    if (!R) return; const tfSec = K.TF_SEC[S.tf], bt = Math.floor(t.ts / 1000 / tfSec) * tfSec;
    if (t.usd >= 1e4) { R.trades.push(t); if (R.trades.length > 6000) R.trades.splice(0, 1000); if (t.usd >= tapeMin() && !R.tapeT) R.tapeT = setTimeout(() => { if (R) { R.tapeT = 0; paintTape(); if (S.on.tape) draw(); } }, 1000); }
    if (R.mod.fp) R.mod.fp.onTrade(t); if (R.mod.tape && R.mod.tape.onTrade) R.mod.tape.onTrade(t);
    const st = fpStep(t.px), k = Math.floor(t.px / st) * st; let bar = R.fp.get(bt); if (!bar) { bar = { step: st, cells: new Map(), buy: 0, sell: 0 }; R.fp.set(bt, bar); if (R.fp.size > 400) R.fp.delete(R.fp.keys().next().value); }
    const cell = bar.cells.get(k) || [0, 0]; cell[t.side === 'buy' ? 0 : 1] += t.sz; bar.cells.set(k, cell); bar[t.side] += t.sz;
    const ns = ndStep(t.px), nk = Math.floor(t.px / ns) * ns, nd = R.nd.get(nk) || { price: nk, buy: 0, sell: 0 }; nd[t.side] += t.usd; R.nd.set(nk, nd); R.ndAt = Date.now();
    const lastBar = R.bars.length ? R.bars[R.bars.length - 1].time : 0;
    if ((R.src.crypto ? t.venue === 'binance_spot' : R.cvdSrv) && R.cvd && R.cvdBars && R.cvdBars.length && bt <= lastBar) { const last = R.cvdBars[R.cvdBars.length - 1]; if (bt >= last.time) { const v = (t.side === 'buy' ? 1 : -1) * t.usd / 1e6; if (bt > last.time) R.cvdBars.push({ time: bt, open: last.close, high: last.close, low: last.close, close: last.close }); const b = R.cvdBars[R.cvdBars.length - 1]; b.close += v; b.high = Math.max(b.high, b.close); b.low = Math.min(b.low, b.close); R.cvd.update(b); } }
    if (!R.src.crypto && R.cvd && !R.cvdSrv) cvdFromLive();
  }
  // collector history (server/integrations/hub-collector.mjs, BTC/ETH/SOL): Big Tape prints up to 3 days and realized
  // liquidations per UTC day (the candle window, ≤ 7 days), merged in front of what the live streams collected so far
  async function loadHistory() {
    if (!R) return; const my = R.token, base = R.src.base || S.sym; // TradFi: Hyperliquid HIP-3 tape under the ETF name (no public liquidations)
    const [tape, liq] = await Promise.all([M.tapeHistory ? M.tapeHistory(base) : null, M.liqHistory && R.src.crypto ? M.liqHistory(base, 7) : null]);
    if (!R || my !== R.token) return;
    if (tape && tape.length) {
      const first = R.trades.length ? R.trades[0].ts : Infinity;
      R.trades = tape.filter((t) => t.ts < first).slice(-5000).concat(R.trades); R.tapeSeeded = true;
      paintTape(); if (S.on.tape) draw();
    }
    if (liq && liq.length) {
      const first = R.liqs.length ? R.liqs[0].ts : Infinity;
      R.liqs = liq.filter((l) => l.ts < first).concat(R.liqs).slice(-30000); R.liqBars = liqBarsOf(R.liqs); paintLiqVol(); if (S.on.liqb) draw();
    }
  }
  // LiqVol (HUB-signal-structure-76): the collector's 15-min long/short sums (14 days, hub/liqagg) + live rows newer than that file
  function liqBarsOf(rows) {
    const tfSec = K.TF_SEC[S.tf], m = new Map(), add = (bt, side, usd) => { const v = m.get(bt) || { long: 0, short: 0 }; v[side] += usd; m.set(bt, v); };
    // rows (day files + live) fill what the aggregate does not cover: before its first bucket and after its write time
    const agg = R && R.liqAgg, after = agg ? agg.u : 0, before = agg && agg.bars.length ? agg.bars[0][0] * 1000 : Infinity;
    if (agg) agg.bars.forEach(([t, lo, sh]) => { const bt = Math.floor(t / tfSec) * tfSec; add(bt, 'long', lo); add(bt, 'short', sh); });
    (rows || []).forEach((l) => { if (l.ts > after || l.ts < before) add(Math.floor(l.ts / 1000 / tfSec) * tfSec, l.side, l.usd); });
    return m;
  }
  async function loadLiqAgg() {
    if (!R || !R.src.crypto || !M.srv) return; const my = R.token;
    const j = await M.srv('liqagg/' + R.src.base.toLowerCase() + '.json', 30 * 60000, 55000); if (!R || my !== R.token || !j || !Array.isArray(j.bars)) return;
    R.liqAgg = j; R.liqBars = liqBarsOf(R.liqs); paintLiqVol();
  }
  function onLiq(l) {
    if (!R) return; const tfSec = K.TF_SEC[S.tf], bt = Math.floor(l.ts / 1000 / tfSec) * tfSec;
    R.liqs.push(l); if (R.liqs.length > 32000) R.liqs.splice(0, 2000);
    if (!R.liqAgg || l.ts > R.liqAgg.u) { const v = R.liqBars.get(bt) || { long: 0, short: 0 }; v[l.side] += l.usd; R.liqBars.set(bt, v); paintLiqVol(); }
  }
  async function loadSnapshot() {
    if (!R) return; const src = R.src, my = R.token;
    if (!src.opt) {
      // US ETFs: the server computes the snapshot from free delayed option chains (Yahoo, every 10 min)
      const s = M.serverGex ? await M.serverGex(S.sym, 30 * 60000) : null; if (!R || my !== R.token) return;
      if (s) { R.base = s; R.snapAt = Date.now(); if (!R.candleErr) banner(null); await applyExpiry(); if (!R || my !== R.token) return; computeRatio(); paintSnapshot(); return; }
      R.snap = R.base = null; banner(T.tradfiNa.replace('{s}', S.sym).replace('{p}', src.proxy)); paintSnapshot(); return;
    }
    try {
      let s = M.serverGex ? await M.serverGex(src.opt) : null; if (!R || my !== R.token) return;
      if (!s) { const o = await M.options(src.opt); if (!R || my !== R.token) return; s = K.gexModel(o.rows, { now: Date.now() }); }
      if (!s) throw Object.assign(new Error('empty'), { status: 404 });
      R.base = s; R.snapAt = Date.now(); if (!R.candleErr) banner(null); recordHistory(s); await applyExpiry(); if (!R || my !== R.token) return; computeRatio(); paintSnapshot();
    } catch (e) {
      if (!R) return; const st = e.status;
      banner(st === 403 || st === 429 ? T.rl : !st ? T.reconnect : st === 404 ? T.noData.replace('{s}', S.sym) : T.srvErr.replace('{n}', st));
      if (!R.snap) paintSnapshot();
    }
  }
  function banner(msg) { const b = q('banner'); if (!b) return; b.hidden = !msg; b.textContent = msg || ''; }
  async function loadCvd() {
    if (!R || !R.cvd) return; const my = R.token;
    if (!R.src.crypto) {
      const j = M.srv ? await M.srv('cvd/' + S.sym.toLowerCase() + '.json', 30 * 60000, 55000) : null; if (!R || my !== R.token || !R.cvd) return;
      if (j && Array.isArray(j.points) && j.points.length > 1) { R.cvdSrv = true; R.cvdBars = K.cvdBucket(j.points.map(([t, c]) => ({ t, c })), K.TF_SEC[S.tf]); setCvd(); paintDivergence(); } else cvdFromLive();
      return;
    }
    try {
      const D = window.BCChartData, ref = R.src.base + 'USDT', step = S.tf === '1m' ? '1m' : '5m', lim = S.tf === '1m' ? 4320 : 5000;
      const tb = await D.takerBars(ref, step, { limit: lim }); if (!R || my !== R.token || !R.cvd) return;
      let cum = 0; const pts = tb.map((b) => { cum += (2 * b.tbq - b.qv) / 1e6; return { t: b.time, c: cum }; });
      R.cvdBars = K.cvdBucket(pts, K.TF_SEC[S.tf]); setCvd(); paintDivergence();
    } catch (e) { /* keep last */ }
  }
  function setCvd() { if (R.cvd && R.cvdBars) R.cvd.setData(R.cvdBars.filter((b) => onBars(b.time))); }
  function cvdFromLive() { if (!R.cvd) return; let cum = 0; const pts = R.trades.concat().sort((a, b) => a.ts - b.ts).map((t) => { cum += (t.side === 'buy' ? 1 : -1) * t.usd / 1e6; return { t: Math.floor(t.ts / 1000), c: cum }; }); R.cvdBars = K.cvdBucket(pts, K.TF_SEC[S.tf]); setCvd(); }
  function paintDivergence() {
    if (!R || !R.cvd) return; const LWC = window.LightweightCharts; (R.divLines || []).forEach((s) => { try { R.chart.removeSeries(s); } catch (e) { /* noop */ } }); R.divLines = [];
    if (R.cvdMarkers) R.cvdMarkers.setMarkers([]);
    if (!S.cvddiv || !R.cvdBars || R.cvdBars.length < 20) return;
    const byT = new Map(R.bars.map((b) => [b.time, b])); const cb = R.cvdBars.filter((b) => byT.has(b.time)); if (cb.length < 20) return;
    const dv = K.divergences(cb.map((b) => b.close), cb.map((b) => byT.get(b.time).high), cb.map((b) => byT.get(b.time).low)).slice(-12);
    const c = R.c, ms = [];
    dv.forEach((d) => { const bear = d.k.indexOf('bear') >= 0, col = bear ? c.down : c.up; const s = R.chart.addSeries(LWC.LineSeries, { color: col, lineWidth: 2, lineStyle: d.k[0] === 'h' ? LWC.LineStyle.Dashed : LWC.LineStyle.Solid, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false }, R.cvdPane); s.setData([{ time: cb[d.i0].time, value: cb[d.i0].close }, { time: cb[d.i1].time, value: cb[d.i1].close }]); R.divLines.push(s); ms.push({ time: cb[d.i1].time, position: bear ? 'aboveBar' : 'belowBar', color: col, shape: 'circle', size: 0.5, text: { bear: 'Bear', hbear: 'H.Bear', bull: 'Bull', hbull: 'H.Bull' }[d.k] }); });
    if (R.cvdMarkers) R.cvdMarkers.setMarkers(ms.sort((a, b) => a.time - b.time));
  }
  async function loadLiqZones() {
    if (!R || !(R.src.crypto || R.src.perp)) return; const my = R.token;
    try {
      const rows = await M.oiRows(R.src.base || R.src.perp); if (!R || my !== R.token) return;
      const price = rows.length ? rows[rows.length - 1].c : 0, w = price * 0.0025, cols = [];
      // per hourly column: outstanding modelled liquidity per bin (consumed on touch inside the model)
      const model = SC.liqModel(rows, { cols: true }); model.cols.forEach((col) => { const m = new Map(); col.open.forEach(([, p, v]) => { if (Math.abs(p / price - 1) > 0.28) return; const k = Math.floor(p / w); m.set(k, (m.get(k) || 0) + v); }); cols.push({ t: col.t / 1000, bins: m }); });
      const last = model.cols[model.cols.length - 1], k = R.src.perpUnit === 'etf' ? R.ratio : 1;
      R.liqNow = last && k ? last.open.map(([sd, p, v]) => [p * k, v, sd ? -1 : 1]) : null;
      R.liqZones = { cols, w }; draw();
    } catch (e) { /* keep last */ }
  }
  async function loadPositioning() {
    if (!R) return; const my = R.token;
    try { const p = await M.positioning(R.src.base || S.sym, R.src.hl); if (R && my === R.token) { R.pos = p; paintRegime(); } } catch (e) { /* noop */ }
  }
  async function pollBooks() {
    if (!R) return; const src = R.src, kinds = [];
    if (S.on.book) kinds.push(['book', src.crypto ? 'spot' : 'perp']); if (S.on.bookp && src.crypto) kinds.push(['bookp', 'perp']);
    await Promise.all(kinds.map(async ([k, kind]) => { try { R.books[k] = await M.book(kind, src.base || S.sym, src.hl); } catch (e) { /* noop */ } }));
    draw();
  }

  // ================================================================== GEX history (recorded locally; server archive is a stub)
  function histKey() { return 'gexhist_' + S.sym; }
  function recordHistory(s) {
    const arr = ctx.store.get(histKey(), []); const last = arr[arr.length - 1];
    if (last && s.ts - last[0] < 170000) return;
    const top = s.levels.map((l) => [l.strike, Math.round(l.gex)]);
    arr.push([s.ts, +s.spot.toFixed(2), s.gamma_flip ? +s.gamma_flip.toFixed(2) : null, s.max_pain, Math.round(s.net_gex), top]);
    const cut = Date.now() - 30 * 86400000; while (arr.length && (arr[0][0] < cut || arr.length > 1500)) arr.shift();
    ctx.store.set(histKey(), arr); if (S.showwh) paintGexHistory();
  }
  // server rows first, local rows fill gaps (≥ 60 s apart from any server row)
  function mergeSnaps(a, b) { const out = (a || []).slice(); if (b && b.length) { const ts = out.map((r) => r[0]); b.forEach((r) => { if (!ts.some((t) => Math.abs(t - r[0]) < 60000)) out.push(r); }); } return out.sort((x, y) => x[0] - y[0]); }
  function paintGexHistory() {
    if (!R || !R.chart) return; const box = q('wh');
    if (!S.showwh) { box.hidden = true; ['cw', 'pw', 'flip'].forEach((k) => R.wh[k].setData([])); return; }
    // ETFs: server rows of the current chain version only (older rows were computed from placeholder volatility)
    const since = Date.now() - S.whdays * 86400000, stock = !!K.STOCKS[S.sym], snaps = (stock ? (R.srvHist || []).filter((r) => r[6] >= 3) : mergeSnaps(R.srvHist, ctx.store.get(histKey(), []))).filter((s) => s[0] >= since);
    if (M.gexHistory && (!R.srvHistAt || Date.now() - R.srvHistAt > 300000 || (R.srvHistDays || 0) < S.whdays)) { const my = R.token, days = S.whdays; R.srvHistAt = Date.now(); R.srvHistDays = days; M.gexHistory(R.src.opt || S.sym, days).then((rows) => { if (R && my === R.token && rows.length) { R.srvHist = rows; paintGexHistory(); } }).catch(() => {}); }
    box.hidden = false;
    if (snaps.length < 2) { box.innerHTML = `<h4><span>${esc(T.gexHist)}</span></h4><p class="ms-empty">${esc(T.recStart)}</p>`; ['cw', 'pw', 'flip'].forEach((k) => R.wh[k].setData([])); return; }
    const ev = K.wallHistory(snaps).slice(-80).reverse(), d0 = new Date(snaps[0][0]);
    box.innerHTML = `<h4><span>${esc(T.gexHist)}</span><small>${ev.length} ${esc(T.changes)} · ${esc(T.from)} ${P(d0.getDate())}/${P(d0.getMonth() + 1)} ${P(d0.getHours())}:${P(d0.getMinutes())}</small></h4><div class="ms-whl">${ev.map((e) => { const d = new Date(e[1]); const tm = `${P(d.getDate())}/${P(d.getMonth() + 1)} ${P(d.getHours())}:${P(d.getMinutes())}`; const txt = e[0] === 'add' ? `+ ${e[2]}` : e[0] === 'del' ? `− ${e[2]}` : e[0] === 'cw' ? `call wall ${e[2]} → ${e[3]}` : `put wall ${e[2]} → ${e[3]}`; return `<div class="is-${e[0]}"><span>${tm}</span><b>${esc(txt)}</b></div>`; }).join('')}</div>`;
    // step lines snapped to candle times; a bar with no snapshot within 30 min before its close is a gap
    const tfSec = K.TF_SEC[S.tf], line = { cw: [], pw: [], flip: [] }; let j = 0;
    R.bars.forEach((b) => {
      const close = (b.time + tfSec) * 1000; while (j + 1 < snaps.length && snaps[j + 1][0] <= close) j++;
      const s = snaps[j]; const ok = s && s[0] <= close && close - s[0] <= 1800000 + tfSec * 1000;
      if (!ok) { ['cw', 'pw', 'flip'].forEach((k) => line[k].push({ time: b.time })); return; }
      const cw = s[5].filter((r) => r[1] > 0).sort((a, c) => c[1] - a[1])[0], pw = s[5].filter((r) => r[1] < 0).sort((a, c) => a[1] - c[1])[0];
      line.cw.push(cw ? { time: b.time, value: optPx(cw[0]) } : { time: b.time }); line.pw.push(pw ? { time: b.time, value: optPx(pw[0]) } : { time: b.time }); line.flip.push(s[2] ? { time: b.time, value: optPx(s[2]) } : { time: b.time });
    });
    ['cw', 'pw', 'flip'].forEach((k) => R.wh[k].setData(line[k]));
  }

  // ================================================================== painting
  function paintAll() { paintCandles(); paintSnapshot(); paintTape(); paintRegime(); paintNetDollar(); paintLiqVol(); if (S.on.cvd) paintDivergence(); paintGexHistory(); draw(); }
  function precisionFor(p) { return p >= 10000 ? 0 : p >= 1000 ? 1 : p >= 10 ? 2 : 4; }
  function paintCandles() { if (!R || !R.candle) return; if (R.bars.length) { const dp = precisionFor(mktPx(R.bars[R.bars.length - 1].close)); R.candle.applyOptions({ priceFormat: { type: 'price', precision: dp, minMove: 1 / 10 ** dp } }); } R.candle.setData(R.bars.map(barOut)); if (R.delta) paintDelta(); setCvd(); paintLiqVol(); }
  function paintSnapshot() { paintQuick(); paintMetrics(); paintLevels(); paintProfile(); paintStrikes(); paintLevelBehaviour(); draw(); }
  function paintMetrics() {
    const box = q('metrics'); if (!box || !R) return; const s = snapNow();
    const spot = R.bars.length ? R.bars[R.bars.length - 1].close : s ? s.spot * (R.ratio || 1) : null; paintQuick();
    if (!s) { box.innerHTML = `<span class="ms-badge is-flat">${esc(T.noGex)}</span>` + stat(T.spot, spot ? SC.fmtNum(mktPx(spot), 2) : '—'); return; }
    const live = K.liveRegime(spot / (K.STOCKS[S.sym] && R.ratio ? R.ratio : 1), s.gamma_flip), above = live === 'positive', diff = live && live !== s.regime;
    const sg = (v) => (v == null ? '' : v < 0 ? 'is-down' : 'is-up');
    const stock = !!K.STOCKS[S.sym], liveTag = !stock || s.spot_src === 'live-proxy' ? '@live' : '@close';
    const drift = stock && s.spot_close && R.ratio ? Math.abs(spot / R.ratio / s.spot_close - 1) : 0, closeTxt = drift >= 0.0005 ? stat(T.closeW, SC.fmtNum(optPx(s.spot_close), 1), '', 'close') : '';
    const at = stock ? s.asof_ms : s.ts, d = at ? new Date(at) : null, sameDay = d && d.toDateString() === new Date().toDateString(), when = d ? `${P(d.getHours())}:${P(d.getMinutes())}${sameDay ? '' : ` ${P(d.getDate())}/${P(d.getMonth() + 1)}`}` : '—';
    const asof = `<span class="ms-asof ms-term${stock && s.market !== 'open' ? ' is-closed' : ''}" tabindex="0" data-tip="${esc(stock ? (s.market === 'open' ? T.openTip : T.closedTip) : 'Deribit')}">${esc(T.optAt.replace('{t}', when))}${stock ? ' · ' + esc(s.market === 'open' ? T.mktOpen : T.mktClosed) : ''}${s.one_exp ? ' · ' + esc(T.mExp) + ' ' + esc(expText(s.one_exp)) : ''}</span>`;
    if (S.mode === 'basic') {
      const qr = K.quickRead(s.profile, optSpot(s), s.gamma_flip), cw = qr.res, pw = qr.sup;
      box.innerHTML = asof + `<span class="ms-badge ${above ? 'is-up' : 'is-down'}">${above ? T.aboveFlip : T.belowFlip}</span>` + stat(T.spot, SC.fmtNum(mktPx(spot), 2), '', 'spot') + stat(T.flip, s.gamma_flip ? SC.fmtNum(optPx(s.gamma_flip), 0) : '—', 'is-flip', 'flip') + stat(T.res, cw ? SC.fmtNum(optPx(cw.strike), 0) : '—', 'is-up', 'callGex') + stat(T.sup, pw ? SC.fmtNum(optPx(pw.strike), 0) : '—', 'is-down', 'putGex') + stat(T.maxPain, s.max_pain ? SC.fmtNum(optPx(s.max_pain), 0) : '—', 'is-pain', 'maxPain'); return;
    }
    box.innerHTML = asof + `<span class="ms-badge ${above ? 'is-up' : 'is-down'}" title="${esc(T.flipTip + (diff ? ' ' + T.flipDiff : ''))}">${above ? T.aboveFlip : T.belowFlip}${diff ? ' ⚡' : ''}</span><span class="ms-badge ${s.regime === 'negative' ? 'is-down' : 'is-up'}" title="${esc(T.sigTip[s.signal] || '')}">${s.signal}<small>${liveTag}</small></span>`
      + stat(T.spot, SC.fmtNum(mktPx(spot), 2), '', 'spot') + closeTxt + stat(T.netGex, K.usd(s.net_gex), sg(s.net_gex), 'netGex') + stat(T.zdte, K.usd(s.zero_dte_gex), sg(s.zero_dte_gex), 'zdte') + stat(T.callGex, K.usd(s.call_gex), 'is-up', 'callGex') + stat(T.putGex, K.usd(Math.abs(s.put_gex)), 'is-down', 'putGex')
      + stat(T.pc + ' OI', s.pc_ratio != null ? (+s.pc_ratio).toFixed(2) : '—', '', 'pc') + (s.pc_vol != null ? stat(T.pc + ' Vol', (+s.pc_vol).toFixed(2), '', 'pcv') : '') + stat(T.flip, s.gamma_flip ? SC.fmtNum(optPx(s.gamma_flip), 0) : '—', 'is-flip', 'flip') + stat(T.maxPain, s.max_pain ? SC.fmtNum(optPx(s.max_pain), 0) : '—', 'is-pain', 'maxPain')
      + stat(T.pin, s.pin_risk != null ? (s.pin_risk * 100).toFixed(0) + '%' : '—', '', 'pin') + stat(T.atmIv, s.atm_iv != null ? (s.atm_iv * 100).toFixed(1) + '%' : '—', '', 'atmIv') + stat(T.sigma, s.em1 ? '±' + SC.fmtNum(optPx(s.em1), optPx(s.em1) < 10 ? 2 : 0) : '—', '', 'sigma') + stat(T.vanna, K.usd(s.vanna), sg(s.vanna), 'vanna') + stat(T.charm, K.usd(s.charm), sg(s.charm), 'charm');
  }
  // strikes drawn on the candles: basic = the nearest big resistance and support, advanced = S.nlv biggest with at least two per side
  // plus the nearest resistance and support of the quick read, so every level named in words is also on the chart
  const mainRows = (s) => {
    const r = K.quickRead(s.profile, optSpot(s), s.gamma_flip), near = [r.res, r.sup].filter(Boolean).map((x) => ({ strike: x.strike, gex: x.gex, side: x.gex >= 0 ? 'call' : 'put' })); if (S.mode === 'basic') return near;
    const main = K.mainLevels(K.profileBand(s.spot, s.profile, 0.25), S.nlv, 2); return main.concat(near.filter((x) => !main.some((m) => m.strike === x.strike)));
  };
  function paintQuick() {
    const box = q('quick'); if (!box || !R) return; const s = snapNow(); if (!s) { box.innerHTML = `<li>${esc(R.snapAt || R.base === null ? T.noGex : T.loading)}</li>`; return; }
    const spot = optSpot(s), r = K.quickRead(s.profile, spot, s.gamma_flip), px = (v) => SC.fmtNum(optPx(v), optPx(v) < 100 ? 2 : 0), lv = (t, l) => (l ? t.replace('{p}', px(l.strike)).replace('{d}', K.distPct(spot, l.strike)) : t.replace('{p}', '—').replace('{d}', T.qNone));
    const html = `<li>${r.above == null ? esc(T.qNoFlip) : (r.above ? T.qAbove : T.qBelow).replace('{f}', px(r.flip))}</li><li>${lv(T.qRes, r.res)}</li><li>${lv(T.qSup, r.sup)}</li>`; if (box.innerHTML !== html) box.innerHTML = html;
  }
  function unread() { const b = document.querySelector('.sw-badge'), n = q('unread'); if (n) n.hidden = !b || b.hidden; }
  const stat = (k, v, cls, tip) => `<span class="ms-stat${tip ? ' ms-term' : ''}"${tip ? ` tabindex="0" data-tip="${esc(T.tip[tip])}"` : ''}><i${tip === 'sigma' ? ' class="is-raw"' : ''}>${esc(k)}</i><b class="${cls || ''}">${esc(v)}</b></span>`;
  function paintLevels() {
    if (!R || !R.candle) return; (R.levelLines || []).forEach((l) => { try { R.candle.removePriceLine(l); } catch (e) { /* noop */ } }); R.levelLines = []; R.badges = [];
    const s = snapNow(), c = R.c || colors(), basic = S.mode === 'basic'; if (!s || (!S.showlv && !basic)) return; const LWC = window.LightweightCharts;
    const add = (price, color, width, style, label) => { const p = optPx(price); R.levelLines.push(R.candle.createPriceLine({ price: p, color, lineWidth: width, lineStyle: style, axisLabelVisible: false, title: '' })); R.badges.push({ p, color, label }); };
    const rows = mainRows(s), max = Math.max(...rows.map((l) => Math.abs(l.gex))) || 1;
    rows.forEach((l) => add(l.strike, rgba(l.side === 'call' ? c.up : c.down, 0.7), K.levelWidth(l.gex, max), LWC.LineStyle.Solid, (l.side === 'call' ? 'C ' : 'P ') + K.usd(l.gex).replace('-', '')));
    if (s.gamma_flip) add(s.gamma_flip, c.flip, 2, LWC.LineStyle.Dashed, 'FLIP');
    if (s.max_pain) add(s.max_pain, c.pain, 1, LWC.LineStyle.Dotted, 'MaxPain');
    if (basic) return;
    [[s.up1, 0.55, '+1σ'], [s.dn1, 0.55, '−1σ']].concat(S.nlv > 5 ? [[s.up2, 0.32, '+2σ'], [s.dn2, 0.32, '−2σ']] : []).filter((x) => x[0]).forEach(([p, a, lb]) => add(p, rgba(c.muted, a), 1, LWC.LineStyle.Dashed, lb));
    if (s.hvl) add(s.hvl, c.hvl, 1, LWC.LineStyle.Solid, 'HVL');
  }
  // live spot in option-chain units (US ETFs: the proxy candle ÷ the axis ratio, in both axis modes)
  function optSpot(s) { return R.bars.length ? R.bars[R.bars.length - 1].close / (K.STOCKS[S.sym] && R.ratio ? R.ratio : 1) : s ? s.spot : null; }
  function barList(rows, spot, maxAbs, key, fmt) {
    let spotIdx = rows.findIndex((r) => r.k <= spot); if (spotIdx < 0) spotIdx = rows.length - 1;
    return { html: rows.map((r, i) => { const w = Math.abs(r.v) / (maxAbs || 1) * 50; return `<div class="ms-row${i === spotIdx ? ' is-spot' : ''}"><span>${fmt(r.k)}</span><i class="ms-track"><b class="${r.v >= 0 ? 'is-pos' : 'is-neg'}" style="width:${w.toFixed(1)}%;${r.v >= 0 ? 'left:50%' : 'right:50%'}"></b></i></div>`; }).join(''), spotIdx, key };
  }
  function scrollSpot(box, idx, key) { const row = box.children[idx]; if (!row || !box.clientHeight) return; if (box.dataset.spot !== String(key)) { box.dataset.spot = String(key); box.scrollTop = row.offsetTop - box.clientHeight / 2 + row.offsetHeight / 2; } }
  function paintProfile() {
    const box = q('gp'); if (!box) return; const s = snapNow(); if (!s) { box.innerHTML = `<p class="ms-empty">${esc(T.noGex)}</p>`; q('gpnet').textContent = ''; return; }
    const spot = optSpot(s);
    const rows = K.profileBand(spot, s.profile.filter((p) => p.gex !== 0), S.band / 100).sort((a, b) => b.strike - a.strike).map((p) => ({ k: p.strike, v: p.gex }));
    const mx = Math.max(...rows.map((r) => Math.abs(r.v))) || 1, r = barList(rows, spot, mx, 'gp', (k) => SC.fmtNum(optPx(k), 0));
    q('gpnet').textContent = 'net ' + K.usd(s.net_gex); box.innerHTML = r.html; scrollSpot(box, r.spotIdx, rows[r.spotIdx] && rows[r.spotIdx].k);
  }
  const fmtOi = (v) => (!v ? '·' : v >= 1000 ? Math.floor(v / 1000) + 'k' : String(Math.round(v))); // contracts, compact like the reference table
  function paintStrikes() {
    const box = q('strikes'); if (!box) return; const s = snapNow(); if (!s) { box.innerHTML = `<p class="ms-empty">${esc(T.noGex)}</p>`; q('hz').textContent = ''; return; }
    const spot = optSpot(s);
    q('hz').textContent = K.horizon(s.horizon_h);
    const lv = s.levels.slice().sort((a, b) => b.touch_prob - a.touch_prob);
    box.innerHTML = `<table class="ms-tbl"><thead><tr><th>${esc(T.strike)}</th><th>$GEX</th><th>${esc(T.oiC)}</th><th>${esc(T.oiP)}</th><th>${esc(T.dist)}</th><th>${esc(T.touch)}</th></tr></thead><tbody>${lv.map((l) => `<tr><td class="is-${l.side}">${SC.fmtNum(optPx(l.strike), 0)}</td><td>${K.usd(l.gex)}</td><td>${fmtOi(l.call_oi)}</td><td>${fmtOi(l.put_oi)}</td><td>${K.distPct(spot, l.strike)}</td><td class="is-t-${K.touchRole(l.touch_prob)}">${Math.round(l.touch_prob * 100)}%</td></tr>`).join('')}</tbody></table>`;
  }
  function paintLevelBehaviour() {
    const box = q('lb'); if (!box || !R) return; const s = snapNow(); if (!s || R.bars.length < 10) { box.textContent = '—'; return; }
    const spot = R.bars[R.bars.length - 1].close, lv = s.levels.map((l) => optPx(l.strike)).concat(s.gamma_flip ? [optPx(s.gamma_flip)] : []);
    const tr = R.trades.map((t) => ({ ts: t.ts / 1000, px: mktPx(t.px), usd: t.usd, side: t.side }));
    const st = K.levelStats(R.bars, lv, tr, spot, tapeMin(), K.TF_SEC[S.tf]);
    box.innerHTML = `<b class="is-up">${esc(T.respect)} ${st.share('respect')}%</b> · <b class="is-flip">${esc(T.held)} ${st.share('heavy_flow_held')}%</b> · <b class="is-warn">${esc(T.fakeout)} ${st.share('fakeout')}%</b> · <b class="is-down">${esc(T.brk)} ${st.share('break')}%</b> <span>· ${st.tests} ${esc(T.tests)}</span>`;
  }
  const TAPE_VENUE = { binance_perp: 'BN·P', binance_spot: 'BN·S', coinbase_spot: 'CB·S', bybit: 'BYBIT', okx: 'OKX', hl: 'HL' };
  const tapeRow = (t) => { const d = new Date(t.ts); return `<div class="ms-trow"><span>${P(d.getDate())}/${P(d.getMonth() + 1)}</span><span>${P(d.getHours())}:${P(d.getMinutes())}</span><b class="${t.side === 'buy' ? 'is-up' : 'is-down'}">${esc(t.side === 'buy' ? T.buys : T.sells)}</b><span>${SC.fmtNum(mktPx(t.px), 2)}</span><b class="${t.side === 'buy' ? 'is-up' : 'is-down'}">${K.usd(t.usd)}</b><i title="${esc(SC.venueLabel(t.venue))}">${esc(TAPE_VENUE[t.venue] || SC.venueLabel(t.venue))}</i></div>`; };
  function tapeNote() { const d = R.tapeSeeded && R.trades.length ? new Date(R.trades[0].ts) : null; return (d ? T.sinceSrv.replace('{d}', `${P(d.getDate())}/${P(d.getMonth() + 1)}`) : T.since) + (K.STOCKS[S.sym] ? ' · ' + T.tapeSrc.replace('{p}', R.src.proxy) : ''); }
  function paintTape() {
    if (R && q('tapes')) q('tapes').textContent = tapeNote();
    const box = q('tapel'); if (!box || !R) return; const min = tapeMin(); q('tapeh').textContent = '≥' + K.money(min);
    const rows = R.trades.filter((t) => t.usd >= min).slice(-50).reverse();
    box.innerHTML = rows.length ? rows.map(tapeRow).join('') : `<p class="ms-empty">${esc(T.noTape)}</p>`;
  }
  function paintRegime() {
    const box = q('regime'); if (!box || !R) return; const p = R.pos || {};
    const cell = (label, pos, val, sub, tip) => { const has = pos != null; return `<div class="ms-rcell" title="${esc(tip || '')}"><i>${esc(label)}</i><span class="ms-rbar"><b class="is-${has ? K.posColor(pos) : 'grey'}" style="left:${has ? K.markerPct(pos) : 50}%"></b></span><strong class="is-${has ? K.posColor(pos) : 'grey'}">${esc(val)}</strong><small>${esc(sub)}</small></div>`; };
    const side = (pos) => (pos == null ? '' : pos > 0.58 ? T.longHeavy : pos < 0.42 ? T.shortHeavy : T.balanced);
    const by = (o) => Object.entries(o || {}).filter(([, v]) => v != null).map(([k, v]) => `${k}: ${(+v).toFixed(5)}`).join(' · ');
    // funding is a fraction per period (0.0000785 = 0.00785 %); the marker scale and the lean thresholds are the reference's,
    // which work on percent values (full scale 0.0005 %, lean beyond ±0.00005 %)
    const fPct = p.funding != null ? p.funding * 100 : null, stock = !!K.STOCKS[S.sym];
    const fp = fPct != null ? K.fundingPos(fPct) : null, rp = p.retail != null ? K.lsPos(p.retail) : null, wp = p.whale != null ? K.lsPos(p.whale) : null, gv = p.fng ? p.fng.value : null;
    const pct = (v) => (v * 100).toFixed(4) + '%', byPct = (o) => Object.entries(o || {}).filter(([, v]) => v != null).map(([k, v]) => `${k}: ${pct(+v)}`).join(' · ');
    const c = p.cot, cotPos = c ? (c.ratio > 0 ? K.lsPos(c.ratio) : c.net >= 0 ? 0.75 : 0.25) : null;
    const cotCell = c ? cell(T.cot, cotPos, `${c.z > 0 ? '+' : ''}${(+c.z).toFixed(1)}σ`, `net ${c.state} ${(Math.abs(c.net) / 1000).toFixed(1)}K`, `CFTC ${c.date}${c.market ? ' · ' + c.market : ''} · index ${c.index} · L/S ${c.ratio}`) : cell(T.cot, null, '—', T.cotNa);
    box.innerHTML = cell(T.funding, fp, fPct != null ? pct(p.funding) : '—', side(fp), byPct(p.fundingBy))
      + (p.retail != null || !stock ? cell(T.retail, rp, p.retail != null ? p.retail.toFixed(2) : '—', side(rp) + (stock && p.retailSrc ? ' · ' + (p.retailSrc === 'oanda' ? 'OANDA' : T.perpRatio) : ''), by(p.retailBy)) : '')
      + (stock ? '' : cell(T.whale, wp, p.whale != null ? p.whale.toFixed(2) : '—', side(wp), by(p.whaleBy)))
      + cotCell + (stock ? '' : cell(T.fng, gv != null ? gv / 100 : null, gv != null ? String(gv) : '—', p.fng ? (T.fngK && T.fngK[p.fng.k]) || String(p.fng.cls).replace('Extreme ', 'x') : '', p.fng && p.fng.src ? (p.fng.src === 'cmc' ? 'CoinMarketCap' : p.fng.src) : ''));
    const v = K.regimeVerdict({ funding: fPct, retail: p.retail, whale: p.whale, cotLean: c ? c.lean : null, fng: gv }); const vb = q('verdict');
    vb.textContent = v.k === 'long' ? T.cLong : v.k === 'short' ? T.cShort : `${T.crowdMixed} (${v.text})`; vb.className = 'ms-verdict is-' + (v.k === 'mixed' ? 'grey' : 'amber');
  }
  function paintNetDollar() {
    const box = q('nd'); if (!box || !R) return; const sn = snapNow(), srv = sn && Array.isArray(sn.netdollar) && sn.netdollar.length;
    // server: every trade of the venues, by price bucket (crypto 7 days, ETFs 24 h, ETF prices) — HUB-signal-structure-59
    const rows = srv ? sn.netdollar.slice().sort((a, b) => b.price - a.price).map((r) => ({ k: r.price, v: r.buy - r.sell, opt: true }))
      : [...R.nd.values()].sort((a, b) => b.price - a.price).map((r) => ({ k: r.price, v: r.buy - r.sell }));
    if (!rows.length) { box.innerHTML = `<p class="ms-empty">${esc(T.noFlow)}</p>`; q('ndu').textContent = ''; return; }
    const spot = srv ? optSpot(sn) : R.bars.length ? R.bars[R.bars.length - 1].close : rows[0].k, mx = Math.max(...rows.map((r) => Math.abs(r.v))) || 1;
    const fmt = (k) => { const p = srv ? optPx(k) : mktPx(k); return SC.fmtNum(p, p >= 100 ? 0 : 2); };
    const r = barList(rows, spot, mx, 'nd', fmt);
    box.innerHTML = r.html; scrollSpot(box, r.spotIdx, rows[r.spotIdx] && rows[r.spotIdx].k);
    q('ndu').textContent = srv ? `${T.updated} ${hms(R.snapAt || Date.now())} · ${sn.nd_bucket ? T.ndWin.replace('{h}', K.STOCKS[S.sym] ? '24h' : '7d') : ''}` : R.ndAt ? `${T.updated} ${hms(R.ndAt)} · ${T.since}` : '';
  }
  function paintLiqVol() {
    if (!R || !R.liqvol || !R.src.crypto) return; const c = R.c || colors();
    R.liqvol.setData([...R.liqBars.entries()].filter(([t]) => onBars(t)).sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ time: t, value: v.long + v.short, color: rgba(v.long >= v.short ? c.liqLong : c.liqShort, 0.6) })));
  }
  function paintDelta() {
    if (!R.delta) return; const c = R.c || colors();
    const hist = R.mod.fp && R.mod.fp.deltaBars ? R.mod.fp.deltaBars() : null;
    if (hist && hist.length) { R.delta.setData(hist.filter((b) => onBars(b.time)).map((b) => { const d = b.buy - b.sell; return { time: b.time, value: S.deltavol ? Math.abs(d) : d, color: rgba(d >= 0 ? c.up : c.down, 0.7) }; })); return; }
    R.delta.setData([...R.fp.entries()].filter(([t]) => onBars(t)).sort((a, b) => a[0] - b[0]).map(([t, b]) => { const px = R.bars.length ? R.bars[R.bars.length - 1].close : 1, d = (b.buy - b.sell) * px; return { time: t, value: S.deltavol ? Math.abs(d) : d, color: rgba(d >= 0 ? c.up : c.down, 0.7) }; }));
  }
  function tick1s() {
    if (!R || !R.chart || !R.bars.length) return; const cd = q('cd'), last = R.bars[R.bars.length - 1], tfSec = K.TF_SEC[S.tf];
    const remain = last.time + tfSec - Date.now() / 1000; const y = R.candle.priceToCoordinate(mktPx(last.close));
    if (y == null || remain < 0) { cd.hidden = true; } else {
      const aw = R.chart.priceScale('right').width(); cd.hidden = false; cd.textContent = K.countdown(remain); cd.style.top = (y + 12) + 'px';
      cd.style.fontSize = Math.max(9, Math.min(13, Math.round(aw / 6))) + 'px'; cd.style.minWidth = Math.max(30, aw - 6) + 'px'; cd.classList.toggle('cd-dn', last.close < last.open);
    }
    if (R.delta) paintDelta();
  }

  // ================================================================== overlay canvas (pane 0)
  function draw() {
    if (!R || !R.chart) return; const cv = q('ovl'); if (!cv) return; const ch = R.chart, c = R.c || colors();
    let H = 0; try { H = ch.panes()[0].getHeight(); } catch (e) { H = q('chart').clientHeight; }
    const W = ch.timeScale().width(), dpr = window.devicePixelRatio || 1;
    cv.style.width = W + 'px'; cv.style.height = H + 'px'; if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    if (!R.bars.length) return;
    const ts = ch.timeScale(), X = (t) => ts.timeToCoordinate(t), Y = (p) => R.candle.priceToCoordinate(p), tfSec = K.TF_SEC[S.tf];
    const lr = ts.getVisibleLogicalRange(), nb = R.bars.length, ix = (v) => R.bars[Math.max(0, Math.min(nb - 1, v))].time; const t0 = lr ? ix(Math.floor(lr.from)) : 0, t1 = lr ? (lr.to >= nb - 1 ? Infinity : ix(Math.ceil(lr.to))) : Infinity;
    const barW = Math.max(1, ts.options().barSpacing || 6);
    const v = { W, H, X, Y: (p) => Y(mktPx(p)), P: (y) => unPx(R.candle.coordinateToPrice(y)), t0, t1, barW, tfSec, c, cross: R.cross || null }, mod = (k) => { try { g.save(); R.mod[k].draw(g, v); } catch (e) { if (!R.modErr) { R.modErr = true; console.warn('[ms] draw ' + k, e); } } finally { g.restore(); } };
    fitScales();
    if (S.on.heat && R.mod.heat) mod('heat');
    if (S.on.liq && R.liqZones && (!R.mod.lmap || R.mod.lmap.get('zones'))) drawLiqZones(g, X, Y, W, H, c, t0, t1);
    const sn = snapNow(); if (S.showvpvr && sn && S.mode !== 'basic') { const pr = K.profileBand(sn.spot, sn.profile, 0.25), mx = Math.max(...pr.map((p) => Math.abs(p.gex))) || 1, maxW = Math.min(110, W * 0.15); pr.forEach((p) => { if (!p.gex) return; const y = Y(optPx(p.strike)); if (y == null || y < 0 || y > H) return; g.fillStyle = rgba(p.gex >= 0 ? c.up : c.down, 0.42); g.fillRect(0, y - 1.5, maxW * Math.abs(p.gex) / mx, 3); }); }
    if (S.on.fp && R.mod.fp) mod('fp');
    if (S.on.tape) { const floor = tapeMin(); R.trades.forEach((t) => { if (t.usd < floor) return; const bt = Math.floor(t.ts / 1000 / tfSec) * tfSec; if (bt < t0 - tfSec || bt > t1 + tfSec) return; const x = X(bt), y = Y(mktPx(t.px)); if (x == null || y == null) return; const r = K.tapeRadius(t.usd, floor), col = t.side === 'buy' ? c.up : c.down; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = rgba(col, 0.45); g.fill(); g.strokeStyle = rgba(col, 0.9); g.lineWidth = 1; g.stroke(); }); }
    if (S.on.liqb) { const min = liqMin(), m = new Map(); R.liqs.forEach((l) => { const bt = Math.floor(l.ts / 1000 / tfSec) * tfSec, k = bt + ':' + Math.round(l.px / fpStep()); const o = m.get(k) || { t: bt, px: l.px, long: 0, short: 0 }; o[l.side] += l.usd; m.set(k, o); }); m.forEach((o) => { const tot = o.long + o.short; if (tot < min) return; const bar = R.bars.find((b) => b.time === o.t); let p = lqPx(o.px); if (bar) p = Math.max(mktPx(bar.low), Math.min(mktPx(bar.high), p)); const x = X(o.t), y = Y(p); if (x == null || y == null) return; const r = K.liqFlowRadius(tot), col = o.long >= o.short ? c.liqLong : c.liqShort; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = rgba(col, 0.4); g.fill(); g.strokeStyle = col; g.stroke(); if (o.long && o.short) { g.setLineDash([2, 2]); g.beginPath(); g.arc(x, y, r + 3, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); } }); }
    if (S.on.book || S.on.bookp) drawBooks(g, Y, W, H, c);
    if (S.on.liq && R.mod.lmap) mod('lmap');
    if (R.badges && R.badges.length) drawBadges(g, Y, H);
  }
  function drawLiqZones(g, X, Y, W, H, c, t0, t1) {
    const z = R.liqZones, cols = z.cols; let max = 0; cols.forEach((col) => col.bins.forEach((v) => { if (v > max) max = v; }));
    const ramp = { blue: c.blue, amber: c.flip, red: c.down }, lastT = R.bars[R.bars.length - 1].time;
    for (let i = 0; i < cols.length; i++) {
      const col = cols[i], next = cols[i + 1]; const ta = col.t, tb = next ? next.t : lastT; if (tb < t0 || ta > t1) continue;
      const xa = X(ta) != null ? X(ta) : 0, xb = next ? (X(tb) != null ? X(tb) : W) : (X(lastT) != null ? X(lastT) + 6 : W); if (xb <= xa) continue;
      col.bins.forEach((v, k) => { const cl = K.liqZoneColor(v, max); if (!cl) return; const ya = Y(lqPx((k + 1) * z.w)), yb = Y(lqPx(k * z.w)); if (ya == null || yb == null) return; const h = Math.min(4, Math.max(1, yb - ya)); g.fillStyle = rgba(ramp[cl.c], cl.a); g.fillRect(xa, (ya + yb) / 2 - h / 2, xb - xa, h); });
    }
  }
  function drawBooks(g, Y, W, H, c) {
    const now = Date.now(), maxW = Math.min(130, W * 0.18), step = K.DEPTH_STEP[R.src.base] || SC.niceStep((R.bars[R.bars.length - 1].close) * 0.0005), tip = {};
    [['book', c.up, c.down], ['bookp', c.perpBid, c.perpAsk]].forEach(([k, cb, ca]) => {
      if (!S.on[k]) return; const srcs = (R.books[k] || []).filter((b) => K.bookFresh((now - b.rx) / 1000, 15) === 'fresh' && K.bookFresh((now - b.ts) / 1000, 15) !== 'future');
      tip[k] = srcs.length ? `${T.venues}: ${srcs.map((b) => b.venue).join(', ')}` : T.stale; if (!srcs.length) return;
      const bids = {}, asks = {}; srcs.forEach((b) => { const bb = K.depthBucket(b.bids, step), aa = K.depthBucket(b.asks, step); Object.entries(bb).forEach(([p, q2]) => { bids[p] = (bids[p] || 0) + q2; }); Object.entries(aa).forEach(([p, q2]) => { asks[p] = (asks[p] || 0) + q2; }); });
      const vis = []; [[bids, cb], [asks, ca]].forEach(([m, col]) => Object.entries(m).forEach(([p, qq]) => { const y = Y(mktPx(+p)); if (y != null && y >= 0 && y <= H) vis.push([y, qq, col]); }));
      const mx = Math.max(...vis.map((v) => v[1])) || 1; vis.forEach(([y, qq, col]) => { const r = qq / mx; g.fillStyle = rgba(col, Math.min(0.8, 0.18 + 0.6 * r)); g.fillRect(W - maxW * r, y - 1, maxW * r, 2); });
    });
    if (JSON.stringify(tip) !== JSON.stringify(R.bookTip)) { R.bookTip = tip; renderLayers(); }
  }
  function drawBadges(g, Y, H) {
    const items = R.badges.map((b) => ({ b, y: Y(b.p) })).filter((o) => o.y != null && o.y >= 0 && o.y <= H);
    const ys = K.layoutBadges(items.map((o) => o.y - 7), 15);
    g.font = '700 10px "JetBrains Mono", ui-monospace, monospace'; g.textBaseline = 'middle'; g.textAlign = 'left';
    items.forEach((o, i) => {
      const y = ys[i], w = g.measureText(o.b.label).width + 8, col = o.b.color.indexOf('rgba') === 0 ? o.b.color.replace(/,[\d.]+\)$/, ',1)') : o.b.color;
      if (Math.abs(y + 7 - o.y) > 2) { g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.moveTo(w + 2, y + 7); g.lineTo(w + 10, o.y); g.stroke(); }
      g.fillStyle = col; roundRect(g, 2, y, w, 14, 3); g.fill();
      const rgb = /rgba?\((\d+),(\d+),(\d+)/.exec(col); const dark = K.badgeDark(rgb ? [+rgb[1], +rgb[2], +rgb[3]] : hexRgb(col));
      g.fillStyle = dark ? '#111' : '#fff'; g.fillText(o.b.label, 6, y + 7.5);
    });
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  window.BCHubMsTest = { state: () => R && S && ({ sym: S.sym, tf: S.tf, on: Object.assign({}, S.on), lens: S.lens.slice(), tapeIdx: S.tapeIdx, tapeRange: S.tapeRange, imbIdx: S.imbIdx, liqmin: S.liqmin, showlv: S.showlv, showvpvr: S.showvpvr, showwh: S.showwh, whdays: S.whdays, axis: S.axis, mode: S.mode, exp: S.exp, nlv: S.nlv, ratio: R.ratio, seeded: !!R.tapeSeeded, flip: snapNow() && snapNow().gamma_flip ? optPx(snapNow().gamma_flip) : null, badges: (R.badges || []).map((b) => b.label), bars: R.bars.length, fullN: R.fullN, snap: !!R.snap, levels: R.levelLines ? R.levelLines.length : 0, trades: R.trades.length, nd: R.nd.size, fp: R.fp.size, liqZones: !!R.liqZones, zcols: R.liqZones ? R.liqZones.cols.length : 0, range: R.chart ? R.chart.timeScale().getVisibleLogicalRange() : null, first: R.bars.length ? R.bars[0].time : 0, last: R.bars.length ? R.bars[R.bars.length - 1].time : 0, pos: !!R.pos, books: Object.keys(R.books), cvd: !!R.cvd, delta: !!R.delta }), inject: (t) => onTrade(t), injectLiq: (l) => onLiq(l), injectBar: (b) => R.onBar(b), heals: () => R.heals || 0, liqvol: () => (R.liqvol ? R.liqvol.data().map((d) => ({ time: d.time, value: d.value, color: d.color })) : []), draw: () => draw(), reset: () => resetView(), scrollTo: (from, to) => R.chart.timeScale().setVisibleLogicalRange({ from, to }) };

  // keep-alive + pausable (HUB-signal-structure-81): hidden → timers, sockets, book polls stop; shown → restart and reload
  window.BCHubMsTest.mod = (k) => R && R.mod && R.mod[k];
  const MOD = { id: 'structure', css: true, keepAlive: true, mount, unmount, onHide() { stopAll(); onBody(false); document.querySelectorAll('.ms-menu, .ms-modal, .ms-tip').forEach((n) => n.remove()); }, onShow() { if (S && root) { render(); boot(); } } };
  if (window.BCHub && typeof window.BCHub.register === 'function') window.BCHub.register(MOD);
  else (window.BCHubQueue = window.BCHubQueue || []).push(MOD);
})();
