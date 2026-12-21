/*! BackComTrader chart hub — "Signal" tab (per-asset signal page + multi-asset board).
 *
 * Behaviour rebuilt from docs/research/rea/turtle-hub/signal-structure/LEDGER.md (HUB-signal-structure-1…45) in the
 * BackComTrader brand. Nothing here is copied from the reference: the signal engine, the liquidation model, the GEX
 * model and every text are our own. Data comes only from public keyless APIs (Hyperliquid, Binance, Bybit, OKX,
 * Deribit, Coinbase, alternative.me) through BCChartData (candles) and the BCHubMarket adapter below. Anything that needs
 * a server is stubbed in server/integrations/hub-market.mjs (see src/api/hub.md).
 *
 * File layout:
 *   1. SigCore  — pure math/formatting (UMD: module.exports in Node for devtools/parity-hub-signal-structure.cjs)
 *   2. BCHubMarket — browser data adapter for public market endpoints (shared with hub-structure.js)
 *   3. Signal module UI — registered with window.BCHub.register({ id: 'signal', ... })
 */
(function (root, factory) {
  var CC = null;
  if (typeof module === 'object' && module.exports && typeof require === 'function') { try { CC = require('./chart-core.js'); } catch (e) { CC = null; } }
  else CC = root.BCChartCore || null;
  var api = factory(CC);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BCHubSigCore = api;
})(typeof self !== 'undefined' ? self : this, function (CC) {
  'use strict';

  // ---------------------------------------------------------------- formatting
  var isNum = function (v) { return typeof v === 'number' && isFinite(v); };
  var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
  function fmtNum(v, maxDp, minDp) { return (+v).toLocaleString('en-US', { minimumFractionDigits: minDp || 0, maximumFractionDigits: maxDp }); }
  // "$" + en-US grouping, at most 2 decimals; "—" for null/0/NaN (HUB-signal-structure-16)
  function fmtUsdPrice(v) { return !isNum(v) || v === 0 ? '—' : '$' + fmtNum(v, 2); }
  function signed(v, dp, suffix) { if (!isNum(v)) return '—'; var s = v.toFixed(dp); return (v > 0 ? '+' : '') + s + (suffix || ''); }
  // USD amounts: ≥1e9 "x.xxB", ≥1e6 "x.xM", ≥1e3 "xK", else integer; sign before "$"
  function fmtUsdShort(v) {
    if (!isNum(v)) return '—'; var a = Math.abs(v), s = v < 0 ? '-$' : '$';
    if (a >= 1e9) return s + (a / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return s + (a / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return s + Math.round(a / 1e3) + 'K';
    return s + Math.round(a);
  }
  // duration: <60 s "Ns"; <60 min "Nm"; <48 h "x.xh"; <7 d "Nd Hh" (or "Nd"); else "Nd"
  function duration(ms) {
    if (!isNum(ms) || ms < 0) return '—';
    var s = ms / 1000;
    if (s < 60) return Math.floor(s) + 's';
    if (s < 3600) return Math.floor(s / 60) + 'm';
    var h = s / 3600;
    if (h < 48) return h.toFixed(1) + 'h';
    var d = Math.floor(h / 24);
    if (h < 168) { var hh = Math.round(h - d * 24); if (hh === 24) { d++; hh = 0; } return hh ? d + 'd ' + hh + 'h' : d + 'd'; }
    return Math.floor(h / 24) + 'd';
  }
  // local "YYYY-MM-DD HH:mm (UTC+h)"
  function fmtLocal(ms, tzMin) {
    var off = tzMin == null ? -new Date(ms).getTimezoneOffset() : tzMin;
    var d = new Date(ms + off * 60000);
    var oh = off / 60, os = (oh >= 0 ? '+' : '-') + (Math.abs(oh) % 1 ? Math.abs(oh).toFixed(1) : Math.abs(oh));
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()) + ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) + ' (UTC' + os + ')';
  }
  // daily pages: local date "YYYY-MM-DD" and whole days held
  function fmtDay(ms, tzMin) { return fmtLocal(ms, tzMin).slice(0, 10); }
  function days(ms, lang) { if (!isNum(ms) || ms < 0) return '—'; var d = Math.floor(ms / 86400000); return d + (lang !== 'vi' ? (d === 1 ? ' day' : ' days') : ' ngày'); }
  function fmtHMS(ms, tzMin) { var off = tzMin == null ? -new Date(ms).getTimezoneOffset() : tzMin; var d = new Date(ms + off * 60000); return pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) + ':' + pad2(d.getUTCSeconds()); }

  // ---------------------------------------------------------------- multi-TF state (HUB-signal-structure-11/12)
  // Same label table and gauge as the chart tool's MTF card (AUTH-127/128): codes 1 up, -1 down, 2 sideways, 0 neutral.
  function confluence(codes) {
    var up = 0, dn = 0, sw = 0; codes.forEach(function (x) { if (x === 1) up++; else if (x === -1) dn++; else if (x === 2) sw++; });
    if (up === 3) return { k: 'uptrend', rule: 1 };
    if (dn === 3) return { k: 'downtrend', rule: 2 };
    if (up >= 2 && dn === 0) return { k: 'uptrend', rule: 3 };
    if (dn >= 2 && up === 0) return { k: 'downtrend', rule: 4 };
    if (sw === 3) return { k: 'sideways', rule: 5 };
    if (up > 0 && dn > 0) return { k: 'sideways', rule: 6 };
    return { k: 'sideways', rule: 7 };
  }
  function gaugeZone(codes) {
    var up = 0, dn = 0; codes.forEach(function (x) { if (x === 1) up++; else if (x === -1) dn++; });
    if (up === 3) return 4; if (dn === 3) return 0; if (up >= 2 && dn === 0) return 3; if (dn >= 2 && up === 0) return 1; return 2;
  }
  var needle = function (zone) { return 'rotate(' + ((zone - 2) * 36) + ' 100 100)'; };
  var glyph = function (c) { return c === 1 ? '↑' : c === -1 ? '↓' : c === 2 ? '~' : '—'; };
  var boardGlyph = function (c) { return c === 1 ? '↑' : c === -1 ? '↓' : c === 2 ? '→' : '—'; };
  function chipsText(codes) { var L = ['1H', '4H', '1D']; return codes.map(function (c, i) { return L[i] + ' ' + glyph(c); }).join(' '); }
  var STATE_CODE = { up: 1, down: -1, side: 2, neutral: 0 };
  function regimeCode(bars) { if (!CC || !CC.mtfTrend) return 0; var r = CC.mtfTrend(bars); return STATE_CODE[r.state] != null ? STATE_CODE[r.state] : 0; }
  var REGIME_KEY = { 1: 'uptrend', '-1': 'downtrend', 2: 'sideways', 0: 'neutral' };

  // ---------------------------------------------------------------- BackComTrader signal engine v1 (own rules)
  // Stop-and-reverse breakout on closed bars. Not the reference's rule (that one is not observable).
  //   ATR = Wilder ATR(atr). Long when close > highest high of the previous `look` bars; short when close < lowest low.
  //   Original stop x = entry ∓ stopAtr × ATR. Trailing stop ns = best close since entry ∓ trailAtr × ATR (never looser
  //   than x). A close through ns reverses the position at that close (so every signal closes the previous one).
  var ENGINE = { look: 24, atr: 14, stopAtr: 2, trailAtr: 3 };
  function wilderAtr(bars, n) {
    var out = new Array(bars.length).fill(null), tr = 0, a = null;
    for (var i = 1; i < bars.length; i++) {
      var b = bars[i], pc = bars[i - 1].close; var t = Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc));
      if (i <= n) { tr += t; if (i === n) { a = tr / n; out[i] = a; } } else { a = (a * (n - 1) + t) / n; out[i] = a; }
    }
    return out;
  }
  function engine(bars, opt) {
    var o = Object.assign({}, ENGINE, opt || {}); var g = [];
    var st = { g: g, n: -1, ne: null, nt: null, ns: null, nb: 0, p: bars.length ? bars[bars.length - 1].close : null };
    if (!bars || bars.length < o.look + o.atr + 2) return st;
    var atr = wilderAtr(bars, o.atr), side = -1, entry = 0, x = 0, best = 0, ns = 0, entryIdx = 0;
    var tfMs = bars.length > 1 ? (bars[1].time - bars[0].time) * 1000 : 3600000;
    function open(i, s) {
      var c = bars[i].close, a = atr[i]; side = s; entry = c; entryIdx = i; best = c;
      x = s === 1 ? c - o.stopAtr * a : c + o.stopAtr * a; ns = x;
      g.push({ t: bars[i].time * 1000 + tfMs, s: s, p: c, x: +x.toFixed(10) });
    }
    for (var i = o.look; i < bars.length; i++) {
      if (atr[i] == null) continue;
      var hh = -Infinity, ll = Infinity; for (var j = i - o.look; j < i; j++) { if (bars[j].high > hh) hh = bars[j].high; if (bars[j].low < ll) ll = bars[j].low; }
      var c = bars[i].close;
      if (side === 1) { best = Math.max(best, c); ns = Math.max(x, best - o.trailAtr * atr[i]); }
      else if (side === 0) { best = Math.min(best, c); ns = Math.min(x, best + o.trailAtr * atr[i]); }
      if (side !== 1 && (c > hh || (side === 0 && c > ns))) open(i, 1);
      else if (side !== 0 && (c < ll || (side === 1 && c < ns))) open(i, 0);
    }
    if (side >= 0) { st.n = side; st.ne = entry; st.nt = g[g.length - 1].t; st.ns = ns; st.nb = bars.length - 1 - entryIdx; }
    return st;
  }

  // ---------------------------------------------------------------- BackComTrader signal engine v2 (pivot stop-and-reverse)
  // Parameters fitted 2026-12-04 so the board numbers line up with what the reference publishes for the same public
  // candles (docs/research/rea/turtle-hub/signal-structure/GAP-signal-2026-12-04.md §Numeric parity). Our own code.
  //   Pivot high at bar k (closed bars of the pivot TF) = high strictly above the L bars before and the R bars after it;
  //   it becomes usable once bar k+R has closed. Same for pivot lows. A finer "trigger" TF (perps: 15m pivots / 5m
  //   triggers; daily boards: D1 pivots / D1 triggers) is scanned bar by bar: high above the latest pivot high → LONG,
  //   low below the latest pivot low → SHORT (always in the market, every signal closes the previous one).
  //   Signal price p = the trigger bar's extreme (high for a long, low for a short); live entry level ne = the pivot that
  //   was crossed (the bar's open when it gapped through); original stop x = the latest opposite pivot at entry; current
  //   stop ns = the latest opposite pivot now (the level that would reverse the position).
  var PIVOT = { perp: { L: 26, R: 10, sec: 900, trigSec: 300 }, daily: { L: 11, R: 6, sec: 86400, trigSec: 86400 } };
  function rp(v) { return !isNum(v) ? null : Math.abs(v) >= 1 ? Math.round(v * 100) / 100 : +v.toPrecision(6); }
  function pivotEvents(bars, L, R, sec) {
    var ev = [];
    for (var i = L + R; i < bars.length; i++) {
      var k = i - R, hk = bars[k].high, lk = bars[k].low, H = true, Lo = true;
      for (var j = k - L; j <= i && (H || Lo); j++) { if (j === k) continue; if (bars[j].high >= hk) H = false; if (bars[j].low <= lk) Lo = false; }
      var at = bars[i].time + sec; if (H) ev.push({ at: at, t: 'h', v: hk }); if (Lo) ev.push({ at: at, t: 'l', v: lk });
    }
    return ev;
  }
  // pivotBars: CLOSED bars of the pivot TF; trigBars: finer bars (the forming one may be last). Before trigBars[0] the
  // closed pivot bars act as triggers, so the history reaches as far back as the pivot data.
  function engine2(pivotBars, trigBars, opt) {
    var o = Object.assign({}, PIVOT.perp, opt || {}), g = [];
    var st = { g: g, n: -1, ne: null, nt: null, ns: null, nb: 0, x: null, ph: null, pl: null, engine: 'bct-pivot-v2' };
    pivotBars = pivotBars || []; trigBars = trigBars || [];
    if (pivotBars.length < o.L + o.R + 2) return st;
    var ev = pivotEvents(pivotBars, o.L, o.R, o.sec), e = 0, ph = null, pl = null, side = -1, ne = null, x = null, entryI = 0;
    var t0 = trigBars.length ? trigBars[0].time : Infinity, seq = [];
    for (var i = 0; i < pivotBars.length; i++) if (pivotBars[i].time < t0) seq.push(pivotBars[i]);
    for (var j = 0; j < trigBars.length; j++) seq.push(trigBars[j]);
    for (var n = 0; n < seq.length; n++) {
      var b = seq[n];
      while (e < ev.length && ev[e].at <= b.time) { if (ev[e].t === 'h') ph = ev[e].v; else pl = ev[e].v; e++; }
      if (ph != null && side !== 1 && b.high > ph) { side = 1; ne = b.open > ph ? b.open : ph; x = pl; entryI = n; g.push({ t: b.time * 1000, s: 1, p: b.high, x: rp(pl) }); }
      else if (pl != null && side !== 0 && b.low < pl) { side = 0; ne = b.open < pl ? b.open : pl; x = ph; entryI = n; g.push({ t: b.time * 1000, s: 0, p: b.low, x: rp(ph) }); }
      if (o.includeEntry && side >= 0 && entryI === n) g[g.length - 1].entry = ne;
    }
    while (e < ev.length) { if (ev[e].t === 'h') ph = ev[e].v; else pl = ev[e].v; e++; } // pivots confirmed by the last closed bar
    st.ph = ph; st.pl = pl;
    if (side >= 0) { st.n = side; st.ne = ne; st.nt = g[g.length - 1].t; st.x = rp(x); st.ns = rp(side === 1 ? pl : ph); st.nb = seq.length - 1 - entryI; }
    st.p = seq.length ? seq[seq.length - 1].close : null;
    return st;
  }
  // Keep the signals of an earlier run that are older than this run's data window (the server keeps growing the history
  // past the 5 000-bar API window); newer ones always come from the fresh computation.
  function mergeHistory(oldG, newG, fromMs) {
    var keep = (oldG || []).filter(function (s) { return s.t < fromMs; });
    var fresh = (newG || []).filter(function (s) { return s.t >= fromMs; });
    if (keep.length && fresh.length && keep[keep.length - 1].s === fresh[0].s) keep.pop(); // the side must alternate
    return keep.concat(fresh);
  }

  // Regime per timeframe, v2 (fitted the same way). Perp board (1H/4H/1D): share of the last 80 closes above SMA(30)
  // ≥ 60 % with the close above SMA(200) → up; ≤ 40 % with the close below SMA(200) → down; else sideways; < 200 bars →
  // neutral. Daily boards (D1/W1): correlation of log close with time over 100 bars, |r| ≥ 0.36 → up/down by sign, else
  // sideways; < 101 bars → null ("not enough data").
  function smaAt(bars, n, end) { if (end - n + 1 < 0) return null; var s = 0; for (var i = end - n + 1; i <= end; i++) s += bars[i].close; return s / n; }
  function regimePerp(bars, o) {
    o = Object.assign({ sp: 200, sr: 30, sw: 80, lo: 40, hi: 60 }, o || {});
    if (!bars || bars.length < o.sp) return 0;
    var n = bars.length - 1, up = 0, cnt = 0;
    for (var i = n - o.sw + 1; i <= n; i++) { var m = smaAt(bars, o.sr, i); if (m == null) continue; cnt++; if (bars[i].close > m) up++; }
    var share = cnt ? up / cnt * 100 : 50, sp = smaAt(bars, o.sp, n), last = bars[n].close;
    return share >= o.hi && last > sp ? 1 : share <= o.lo && last < sp ? -1 : 2;
  }
  function trendCorr(bars, n) {
    var e = bars.length - 1, sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
    for (var i = 0; i < n; i++) { var y = Math.log(bars[e - n + 1 + i].close); sx += i; sy += y; sxx += i * i; sxy += i * y; syy += y * y; }
    var d = Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy)); return d ? (n * sxy - sx * sy) / d : 0;
  }
  function regimeDaily(bars, o) {
    o = Object.assign({ n: 100, t: 0.36 }, o || {});
    if (!bars || bars.length < o.n + 1) return null;
    var r = trendCorr(bars, o.n); return Math.abs(r) >= o.t ? (r > 0 ? 1 : -1) : 2;
  }
  // Multi-timeframe label, codes ordered fast → slow (null = timeframe unavailable, 0 = neutral). Rules:
  //   1 all up · 2 all down · 3 mostly up · 4 mostly down · 5 all sideways · 6 up and down at once · 7 in transition
  //   8 only one timeframe available · 9 not enough data. "Mostly" = the trend holds a strict majority, or the fastest
  //   timeframe carries it with no opposite trend; otherwise a lone trend next to sideways frames is a transition.
  function confluence2(codes) {
    var c = (codes || []).filter(function (x) { return x != null; });
    if (!c.length) return { k: 'neutral', rule: 9 };
    if (c.length === 1) return { k: 'neutral', rule: 8, one: c[0] };
    var up = 0, dn = 0, sw = 0; c.forEach(function (x) { if (x === 1) up++; else if (x === -1) dn++; else if (x === 2) sw++; });
    if (up === c.length) return { k: 'uptrend', rule: 1 };
    if (dn === c.length) return { k: 'downtrend', rule: 2 };
    if (sw === c.length) return { k: 'sideways', rule: 5 };
    if (up && dn) return { k: 'sideways', rule: 6 };
    var d = up ? 1 : dn ? -1 : 0, t = up || dn;
    if (d && (t * 2 > c.length || c[0] === d)) return d === 1 ? { k: 'uptrend', rule: 3 } : { k: 'downtrend', rule: 4 };
    return { k: 'neutral', rule: 7 };
  }

  // Binance spot board universe: every USDT pair with ≥ $200K 24 h quote volume, minus the coins already on the perp
  // table (BTC, ETH, SOL), stablecoins, wrapped coins, gold tokens and leveraged tokens; by volume, at most 450.
  var SPOT_SKIP = /^(BTC|ETH|SOL|USDC|FDUSD|TUSD|USDP|DAI|EUR|AEUR|BUSD|USD1|XUSD|BFUSD|RLUSD|RWUSD|USDE|PYUSD|UST|USTC|WBTC|WBETH|BETH|PAXG|XAUT)USDT$/;
  function spotUniverse(tickers, opt) {
    var o = Object.assign({ minVol: 2e5, max: 450 }, opt || {});
    return (tickers || []).filter(function (t) { return /^[A-Z0-9]+USDT$/.test(t.symbol) && !/(UP|DOWN|BULL|BEAR)USDT$/.test(t.symbol) && !SPOT_SKIP.test(t.symbol) && +t.lastPrice > 0 && +t.quoteVolume >= o.minVol; })
      .sort(function (a, b) { return +b.quoteVolume - +a.quoteVolume; }).slice(0, o.max).map(function (t) { return t.symbol.replace(/USDT$/, ''); });
  }

  // ---------------------------------------------------------------- trade panel (HUB-signal-structure-14/15)
  function openPnl(side, entry, mark, x) {
    if (!isNum(entry) || !isNum(mark) || (side !== 1 && side !== 0)) return { pct: null, r: null, pctText: '—', rText: '—' };
    var sg = side === 1 ? 1 : -1; var pct = (mark - entry) / entry * 100 * sg;
    var oneR = isNum(x) ? Math.abs(entry - x) : 0; var r = oneR ? (mark - entry) * sg / oneR : null;
    return { pct: pct, r: r, pctText: signed(pct, 2, '%'), rText: r == null ? '—' : signed(r, 2, 'R') };
  }
  function pairHistory(g) {
    var out = [];
    for (var i = 0; i + 1 < (g || []).length; i++) {
      var a = g[i], b = g[i + 1], sg = a.s === 1 ? 1 : -1;
      var pct = (b.p - a.p) / a.p * 100 * sg; var oneR = isNum(a.x) ? Math.abs(a.p - a.x) : 0;
      out.push({ side: a.s, t0: a.t, t1: b.t, entry: a.p, exit: b.p, pct: pct, r: oneR ? (b.p - a.p) * sg / oneR : null, dur: b.t - a.t });
    }
    return out.reverse();
  }
  var HIST_VISIBLE = 5;
  function lastR(g) { if (!g || g.length < 2) return null; var h = pairHistory(g.slice(-2)); return h[0].r; }

  // ---------------------------------------------------------------- header + countdown (HUB-signal-structure-9/10)
  function livePct(price, prevClose) {
    if (!isNum(price) || !isNum(prevClose) || !prevClose) return { text: '—', cls: 'flat', v: null };
    var v = (price - prevClose) / prevClose * 100;
    return { text: signed(v, 2, '%'), cls: v > 0.005 ? 'up' : v < -0.005 ? 'down' : 'flat', v: v };
  }
  var TF_MS = { '1h': 3600000, '4h': 14400000, '1d': 86400000 };
  function remainTo(tfMs, now) { return tfMs - (now % tfMs); }
  function countdown(remainMs, tf) {
    var s = Math.max(0, Math.floor(remainMs / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    if (tf === '1h') return pad2(Math.floor(s / 60)) + ':' + pad2(ss);
    if (tf === '4h') return pad2(h) + ':' + pad2(m) + ':' + pad2(ss);
    return h + 'h' + pad2(m) + 'm';
  }

  // ---------------------------------------------------------------- sidebar cards
  var WHALE_STEPS = [1e4, 2.5e4, 5e4, 1e5, 2.5e5, 5e5, 1e6, 2e6, 5e6];
  function whaleLabel(i) { var v = WHALE_STEPS[i]; if (v < 1e6) return '$' + (v / 1e3) + 'K'; return '$' + (v / 1e6).toFixed(v >= 1e7 ? 1 : 2) + 'M'; }
  function venueLabel(v) { v = String(v || ''); return /_spot$/i.test(v) ? v.replace(/_spot$/i, '').toUpperCase() + '·S' : v.toUpperCase(); }
  var MACRO_CLS = { risk_on: 'up', bullish: 'up', defensive_up: 'up', risk_off: 'down', bearish: 'down', defensive_down: 'down', neutral: 'flat' };
  var MACRO_LABEL = { risk_on: 'Risk-On', risk_off: 'Risk-Off', neutral: 'Neutral', bullish: 'Bullish', bearish: 'Bearish', defensive_up: 'Defensive ↑', defensive_down: 'Defensive ↓' };
  function macroBadge(state, conf, lang) {
    if (!state) return { text: '—', cls: 'flat' };
    var lbl = MACRO_LABEL[state] || state, word = lang !== 'vi' ? 'confidence' : 'tin cậy';
    return { text: lbl + (isNum(conf) ? ' · ' + word + ' ' + Math.round(conf * 100) + '%' : ''), cls: MACRO_CLS[state] || 'flat' };
  }
  // Own rule-based macro regime from public inputs; each rule votes +1 (risk-on) / -1 (risk-off) / 0.
  function macroRegime(votes) {
    var v = votes.filter(function (x) { return x === 1 || x === -1; }); if (!v.length) return { state: 'neutral', confidence: 0 };
    var s = v.reduce(function (a, b) { return a + b; }, 0), up = v.filter(function (x) { return x === 1; }).length, dn = v.length - up;
    var state = s >= 2 ? 'risk_on' : s <= -2 ? 'risk_off' : 'neutral';
    return { state: state, confidence: (state === 'risk_on' ? up : state === 'risk_off' ? dn : v.length - Math.abs(s)) / v.length };
  }
  function liqSummary(bins) {
    var L = 0, S = 0; (bins || []).forEach(function (b) { L += b.long || 0; S += b.short || 0; });
    var shortHeavy = S >= L, hi = shortHeavy ? S : L, lo = shortHeavy ? L : S;
    var ratio = lo ? hi / lo : Infinity;
    return { sumLong: L, sumShort: S, shortHeavy: shortHeavy, ratio: ratio, head: (shortHeavy ? '↑ ' : '↓ ') + (isFinite(ratio) ? ratio.toFixed(2) + '×' : '∞'), cls: shortHeavy ? 'up' : 'down' };
  }
  function liqPriceLabel(p) { return p >= 10000 ? (p / 1000).toFixed(1) + 'K' : p >= 100 ? String(Math.round(p)) : p >= 1 ? p.toFixed(2) : p.toFixed(4); }
  function rescaleBins(bins, filePrice, livePrice) {
    if (!isNum(livePrice) || !isNum(filePrice) || !filePrice || Math.abs(Math.log(livePrice / filePrice)) <= 0.05) return bins;
    var k = livePrice / filePrice; return bins.map(function (b) { return Object.assign({}, b, { p: b.p * k }); });
  }
  function ratioSide(v) { return !isNum(v) ? '' : v > 1.05 ? 'long' : v < 0.95 ? 'short' : 'balanced'; }
  function posLeans(row) {
    var l = { retail: 0, whale: 0, cot: 0, fng: 0 };
    if (isNum(row.retail)) l.retail = row.retail > 1.3 ? -1 : row.retail < 0.77 ? 1 : 0;
    if (isNum(row.whale)) l.whale = row.whale > 1.15 ? 1 : row.whale < 0.87 ? -1 : 0;
    if (isNum(row.cot_lean)) l.cot = row.cot_lean;
    if (isNum(row.fng)) l.fng = row.fng >= 75 ? -1 : row.fng <= 25 ? 1 : 0;
    var net = l.retail + l.whale + l.cot + l.fng;
    return { leans: l, net: net, verdict: net >= 2 ? 'long' : net <= -2 ? 'short' : 'neutral' };
  }
  function optLevels(spot, levels) {
    var res = null, sup = null;
    (levels || []).forEach(function (l) {
      if (l.side === 'call' && l.strike >= spot && (res == null || l.strike < res)) res = l.strike;
      if (l.side === 'put' && l.strike <= spot && (sup == null || l.strike > sup)) sup = l.strike;
    });
    return { resistance: res, support: sup };
  }

  // ---------------------------------------------------------------- layout (HUB-signal-structure-26)
  var LAYOUT = { sidebar: [200, 700, 320], panel: [80, 800, 140], main: [30, 78, 60], sub: [20, 80, 50] };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  function layoutAfterDrag(sidebar, dx, panel, dy) { return { w: String(clamp(sidebar - dx, LAYOUT.sidebar[0], LAYOUT.sidebar[1])), ph: String(clamp(panel - dy, LAYOUT.panel[0], LAYOUT.panel[1])) }; }

  // ---------------------------------------------------------------- watchlist (HUB-signal-structure-23/25)
  function wlCounts(universe, wl) {
    var set = {}; (wl || []).forEach(function (s) { set[s] = 1; });
    var out = {}; Object.keys(universe).forEach(function (cat) { out[cat] = universe[cat].filter(function (s) { return !set[s]; }).length; });
    return out;
  }
  function wlParse(raw, known) {
    try { var a = JSON.parse(raw); if (!Array.isArray(a)) return null; return a.map(String).filter(function (s, i, arr) { return known(s) && arr.indexOf(s) === i; }); } catch (e) { return null; }
  }

  // ---------------------------------------------------------------- board (HUB-signal-structure-35…41)
  function boardPrice(v) { if (!isNum(v) || v === 0) return '—'; var a = Math.abs(v); if (a >= 1000) return fmtNum(Math.round(v), 0); if (a >= 1) return fmtNum(v, 2); return v.toFixed(4); }
  function rowPrice(v) { if (!isNum(v) || v === 0) return '—'; var a = Math.abs(v); return a >= 1 ? v.toFixed(2) : a >= 0.01 ? v.toFixed(4) : a >= 0.0001 ? v.toFixed(6) : v.toFixed(8); }
  function spark(values, w, h) {
    w = w || 72; h = h || 24; var v = (values || []).filter(isNum); if (v.length < 2) return { up: true, points: '' };
    var mn = Math.min.apply(null, v), mx = Math.max.apply(null, v), rg = mx - mn || 1, P = 2;
    var pts = v.map(function (y, i) { return (P + i * (w - 2 * P) / (v.length - 1)).toFixed(1) + ',' + (P + (1 - (y - mn) / rg) * (h - 2 * P)).toFixed(1); }).join(' ');
    return { up: v[v.length - 1] >= v[0], points: pts };
  }
  function confColor(label) { var s = String(label || '').toLowerCase(); if (/giảm|down/.test(s)) return 'downtrend'; if (/tăng|up\b|up /.test(s) || / up$/.test(s)) return 'uptrend'; if (/ngang|sideways/.test(s)) return 'sideways'; return 'neutral'; }
  // perp sparklines: 7D = hourly closes (60 points), 30D = 4-hour closes (48 points), 1Y = daily closes (52 points)
  function perpSpark(h1, h4, d1) { var c = function (b) { return b.close; }; return { 7: downsample((h1 || []).slice(-168).map(c), 60), 30: downsample((h4 || []).slice(-180).map(c), 48), 365: downsample((d1 || []).slice(-365).map(c), 52) }; }
  function downsample(arr, n) { if (arr.length <= n) return arr.slice(); var out = []; for (var i = 0; i < n; i++) out.push(arr[Math.round(i * (arr.length - 1) / (n - 1))]); return out; }
  function sortValue(text) { var s = String(text == null ? '' : text).replace(/[,$%R×]/g, '').trim(); if (!s || s === '—' || s === '·') return null; var m = s.match(/^[+-]?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : s.toLowerCase(); }
  function sortRows(rows, dir) {
    return rows.slice().sort(function (a, b) {
      var x = a.v, y = b.v; if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir; return String(x).localeCompare(String(y)) * dir;
    });
  }

  // ---------------------------------------------------------------- liquidation model v1 (own, HUB-signal-structure-19 input)
  // New open interest (ΔOI > 0, USD) is opened at the hour's typical price, split long/short by the hour's taker-buy share,
  // and spread over leverage tiers; each tier's liquidation price gets that notional. A level is consumed the first time
  // a later bar trades through it; ΔOI < 0 closes a pro-rata share of everything still open.
  var LIQ_TIERS = [[5, 0.10], [10, 0.25], [25, 0.30], [50, 0.20], [100, 0.15]], LIQ_MM = 0.005;
  function liqModel(rows, opt) {
    // rows: [{t, oi (USD), h, l, c, buyShare}] ascending hourly
    var o = Object.assign({ binPct: 0.0025, window: 0.28 }, opt || {}); var open = [];
    if (!rows || rows.length < 2) return { bins: [], price: null, cols: [] };
    var cols = [];
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i], d = r.oi - rows[i - 1].oi;
      for (var k = open.length - 1; k >= 0; k--) { var q = open[k]; if ((q.side === 'long' && r.l <= q.p) || (q.side === 'short' && r.h >= q.p)) open.splice(k, 1); }
      if (d > 0) {
        var tp = (r.h + r.l + r.c) / 3, bs = isNum(r.buyShare) ? clamp(r.buyShare, 0, 1) : 0.5;
        LIQ_TIERS.forEach(function (tw) { var L = tw[0], w = tw[1];
          open.push({ side: 'long', p: tp * (1 - 1 / L + LIQ_MM), v: d * bs * w, t0: r.t });
          open.push({ side: 'short', p: tp * (1 + 1 / L - LIQ_MM), v: d * (1 - bs) * w, t0: r.t }); });
      } else if (d < 0 && r.oi > 0) { var f = Math.max(0, 1 + d / rows[i - 1].oi); open.forEach(function (q) { q.v *= f; }); }
      if (opt && opt.cols) cols.push({ t: r.t, open: open.map(function (q) { return [q.side === 'long' ? 0 : 1, q.p, q.v]; }) });
    }
    var price = rows[rows.length - 1].c, w = price * o.binPct, map = {};
    open.forEach(function (q) {
      if (Math.abs(q.p / price - 1) > o.window) return;
      var key = Math.floor(q.p / w); var b = map[key] || (map[key] = { p: (key + 0.5) * w, long: 0, short: 0 }); b[q.side] += q.v;
    });
    var bins = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return a.p - b.p; });
    return { bins: bins, price: price, cols: cols, binW: w };
  }

  // ---------------------------------------------------------------- options model v1 (own GEX, HUB-signal-structure-21/53)
  var SQ2PI = Math.sqrt(2 * Math.PI);
  function npdf(x) { return Math.exp(-0.5 * x * x) / SQ2PI; }
  function ncdf(x) { // Abramowitz-Stegun 26.2.17
    var t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2);
    var p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p;
  }
  var MON = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
  function parseInstrument(name) { // BTC-27DEC26-60000-C | SOL_USDC-27DEC26-150-C (expiry 08:00 UTC)
    var m = /^([A-Z]+)(?:_[A-Z]+)?-(\d{1,2})([A-Z]{3})(\d{2})-(\d+(?:d\d+)?)-([CP])$/.exec(name || ''); if (!m) return null;
    return { base: m[1], expiry: Date.UTC(2000 + +m[4], MON[m[3]], +m[2], 8), strike: +m[5].replace('d', '.'), call: m[6] === 'C' };
  }
  function bsGreeks(S, K, T, sig) {
    var sq = Math.sqrt(T), d1 = (Math.log(S / K) + 0.5 * sig * sig * T) / (sig * sq), d2 = d1 - sig * sq, pd = npdf(d1);
    return { d1: d1, d2: d2, gamma: pd / (S * sig * sq), vanna: -pd * d2 / sig, charm: pd * d2 / (2 * T) };
  }
  var YEAR_MS = 365 * 86400000;
  // opts: [{name, oi (contracts), iv (%), size (contract multiplier)}]; spot; now
  function gexSnapshot(opts, spot, now, cfg) {
    cfg = cfg || {}; var rows = [];
    (opts || []).forEach(function (o) {
      // o.exp (ms) overrides the name-derived expiry (Deribit 08:00 UTC): US-listed options expire at 16:00 New York
      var p = parseInstrument(o.name), exp = p && (isNum(o.exp) ? o.exp : p.expiry); if (!p || !(o.oi > 0) || !(o.iv > 0) || exp <= now) return;
      rows.push({ K: p.strike, call: p.call, exp: exp, oi: o.oi * (o.size || 1), iv: o.iv / 100 });
    });
    if (!rows.length || !isNum(spot)) return null;
    var minT = 3600000 / YEAR_MS;
    function gexAt(S) { var s = 0; rows.forEach(function (r) { var T = Math.max(minT, (r.exp - now) / YEAR_MS); var g = bsGreeks(S, r.K, T, r.iv).gamma; s += (r.call ? 1 : -1) * g * r.oi * S * S * 0.01; }); return s; }
    var net = 0, callG = 0, putG = 0, zdte = 0, vanna = 0, charm = 0, callOi = 0, putOi = 0, byK = {};
    rows.forEach(function (r) {
      var T = Math.max(minT, (r.exp - now) / YEAR_MS), gk = bsGreeks(spot, r.K, T, r.iv), sg = r.call ? 1 : -1;
      var gx = sg * gk.gamma * r.oi * spot * spot * 0.01; net += gx; if (r.call) { callG += gx; callOi += r.oi; } else { putG += gx; putOi += r.oi; }
      if (r.exp - now <= 86400000) zdte += gx;
      vanna += sg * gk.vanna * r.oi * spot * 0.01; charm += sg * gk.charm * r.oi * spot / 365;
      var b = byK[r.K] || (byK[r.K] = { strike: r.K, gex: 0, call_oi: 0, put_oi: 0 }); b.gex += gx; if (r.call) b.call_oi += r.oi; else b.put_oi += r.oi;
    });
    var exps = rows.map(function (r) { return r.exp; }).sort(function (a, b) { return a - b; }); var near = exps[0];
    var nearRows = rows.filter(function (r) { return r.exp === near; });
    // ATM IV: nearest-expiry strike closest to spot (mean of its call and put)
    var atmK = null; nearRows.forEach(function (r) { if (atmK == null || Math.abs(r.K - spot) < Math.abs(atmK - spot)) atmK = r.K; });
    var atmRows = nearRows.filter(function (r) { return r.K === atmK; }); var atmIv = atmRows.reduce(function (a, r) { return a + r.iv; }, 0) / (atmRows.length || 1);
    // max pain at the nearest expiry
    var strikesNear = nearRows.map(function (r) { return r.K; }).filter(function (k, i, a) { return a.indexOf(k) === i; }).sort(function (a, b) { return a - b; });
    var maxPain = null, best = Infinity;
    strikesNear.forEach(function (k) { var pain = 0; nearRows.forEach(function (r) { pain += r.oi * (r.call ? Math.max(0, k - r.K) : Math.max(0, r.K - k)); }); if (pain < best) { best = pain; maxPain = k; } });
    // gamma flip: zero crossing of the total gamma profile nearest to spot
    var flip = null, prevS = null, prevG = null, fd = Infinity;
    for (var i = 0; i <= 120; i++) {
      var S = spot * (0.7 + 0.6 * i / 120), G = gexAt(S);
      if (prevG != null && (prevG <= 0) !== (G <= 0)) { var z = prevS + (S - prevS) * (-prevG) / (G - prevG); if (Math.abs(z - spot) < fd) { fd = Math.abs(z - spot); flip = z; } }
      prevS = S; prevG = G;
    }
    var hzH = Math.max(1, (near - now) / 3600000), Th = hzH * 3600000 / YEAR_MS, sd = atmIv * Math.sqrt(Th);
    var em1 = spot * sd;
    var profile = Object.keys(byK).map(function (k) { return { strike: +k, gex: byK[k].gex }; }).sort(function (a, b) { return a.strike - b.strike; });
    var all = Object.keys(byK).map(function (k) { return byK[k]; });
    var hvl = all.slice().sort(function (a, b) { return (b.call_oi + b.put_oi) - (a.call_oi + a.put_oi); })[0];
    var levels = all.slice().sort(function (a, b) { return Math.abs(b.gex) - Math.abs(a.gex); }).slice(0, 12).map(function (b) {
      var dist = (b.strike - spot) / spot;
      return { strike: b.strike, gex: b.gex, side: b.gex >= 0 ? 'call' : 'put', rel: dist, call_oi: b.call_oi, put_oi: b.put_oi, dist: dist, touch_prob: touchProb(spot, b.strike, atmIv, Th) };
    });
    var pinBand = cfg.pinBand || 0.005, pin = null;
    if (maxPain && sd > 0) { var lo = Math.log(maxPain * (1 - pinBand) / spot) / sd, hi = Math.log(maxPain * (1 + pinBand) / spot) / sd; pin = ncdf(hi) - ncdf(lo); }
    return {
      spot: spot, net_gex: net, zero_dte_gex: zdte, call_gex: callG, put_gex: putG, notional: (callOi + putOi) * spot, pc_ratio: callOi ? putOi / callOi : null,
      vanna: vanna, charm: charm, regime: net >= 0 ? 'positive' : 'negative', signal: net >= 0 ? 'POS_GEX' : 'NEG_GEX', gamma_flip: flip, max_pain: maxPain, pin_risk: pin,
      atm_iv: atmIv, em1: em1, em2: 2 * em1, up1: spot + em1, dn1: spot - em1, up2: spot + 2 * em1, dn2: spot - 2 * em1, horizon_h: hzH, nearest_expiry: near,
      levels: levels, profile: profile, hvl: hvl ? hvl.strike : null, ts: now,
    };
  }
  function touchProb(S, K, sig, T) { if (!(sig > 0) || !(T > 0)) return 0; var x = Math.abs(Math.log(K / S)) / (sig * Math.sqrt(T)); return Math.min(1, 2 * ncdf(-x)); }
  function niceStep(x) { if (!(x > 0)) return 1; var e = Math.pow(10, Math.floor(Math.log10(x))), f = x / e; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * e; }

  return {
    fmtNum: fmtNum, fmtUsdPrice: fmtUsdPrice, signed: signed, fmtUsdShort: fmtUsdShort, duration: duration, fmtLocal: fmtLocal, fmtDay: fmtDay, days: days, fmtHMS: fmtHMS,
    confluence: confluence, gaugeZone: gaugeZone, needle: needle, glyph: glyph, boardGlyph: boardGlyph, chipsText: chipsText, regimeCode: regimeCode, REGIME_KEY: REGIME_KEY, STATE_CODE: STATE_CODE,
    ENGINE: ENGINE, engine: engine, wilderAtr: wilderAtr, PIVOT: PIVOT, rp: rp, pivotEvents: pivotEvents, engine2: engine2, mergeHistory: mergeHistory,
    regimePerp: regimePerp, regimeDaily: regimeDaily, trendCorr: trendCorr, confluence2: confluence2, spotUniverse: spotUniverse, openPnl: openPnl, pairHistory: pairHistory, HIST_VISIBLE: HIST_VISIBLE, lastR: lastR,
    livePct: livePct, TF_MS: TF_MS, remainTo: remainTo, countdown: countdown,
    WHALE_STEPS: WHALE_STEPS, whaleLabel: whaleLabel, venueLabel: venueLabel, macroBadge: macroBadge, macroRegime: macroRegime,
    liqSummary: liqSummary, liqPriceLabel: liqPriceLabel, rescaleBins: rescaleBins, ratioSide: ratioSide, posLeans: posLeans, optLevels: optLevels,
    LAYOUT: LAYOUT, clamp: clamp, layoutAfterDrag: layoutAfterDrag, wlCounts: wlCounts, wlParse: wlParse,
    boardPrice: boardPrice, rowPrice: rowPrice, spark: spark, perpSpark: perpSpark, confColor: confColor, downsample: downsample, sortValue: sortValue, sortRows: sortRows,
    LIQ_TIERS: LIQ_TIERS, liqModel: liqModel, ncdf: ncdf, npdf: npdf, parseInstrument: parseInstrument, bsGreeks: bsGreeks, gexSnapshot: gexSnapshot, touchProb: touchProb, niceStep: niceStep,
  };
});

/* ======================================================================================================================
 * 2. BCHubMarket — browser adapter for public keyless market endpoints (CORS verified 2026-12-02, see
 *    docs/research/rea/turtle-hub/signal-structure/DATA.md). Shared by hub-signal.js and hub-structure.js.
 *    Candles always go through BCChartData; this adapter only covers what chart-data.js does not: trade/liquidation
 *    streams across venues, order books, positioning ratios, funding, open interest, Deribit options, Fear & Greed.
 *    Every request passes a token bucket (14 tokens, +2/s; user actions may overdraw) — HUB-signal-structure-63.
 * ==================================================================================================================== */
(function () {
  'use strict';
  if (typeof window === 'undefined' || window.BCHubMarket) return;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const bucket = { tokens: 14, cap: 14, rate: 2, at: Date.now() };
  async function take(urgent) {
    for (;;) {
      const now = Date.now(); bucket.tokens = Math.min(bucket.cap, bucket.tokens + (now - bucket.at) / 1000 * bucket.rate); bucket.at = now;
      if (bucket.tokens >= 1 || urgent) { bucket.tokens -= 1; return; }
      await sleep(Math.ceil((1 - bucket.tokens) / bucket.rate * 1000));
    }
  }
  const CACHE = new Map();
  // GET/POST JSON. 403/429 wait 10 s before one retry; other failures retry after 0.3 s and 0.9 s.
  async function getJSON(url, opt = {}) {
    const key = opt.cacheKey || (opt.ttl ? url + '|' + (opt.body || '') : null);
    if (key) { const c = CACHE.get(key); if (c && Date.now() - c.at < opt.ttl) return c.p; }
    const run = (async () => {
      let err;
      for (let i = 0; i < 3; i++) {
        await take(opt.urgent);
        try {
          const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), opt.timeout || 12000);
          if (opt.signal) opt.signal.addEventListener('abort', () => ctl.abort(), { once: true });
          const r = await fetch(url, { method: opt.body ? 'POST' : 'GET', headers: opt.body ? { 'content-type': 'application/json' } : undefined, body: opt.body, signal: ctl.signal });
          clearTimeout(tm);
          if (r.ok) return await r.json();
          err = new Error('HTTP ' + r.status); err.status = r.status;
          if (r.status === 403 || r.status === 429) { if (i) break; await sleep(10000); continue; }
          if (r.status === 404 || r.status === 400) break;
        } catch (e) { err = e; if (opt.signal && opt.signal.aborted) break; }
        await sleep(i ? 900 : 300);
      }
      throw err || new Error('fetch failed');
    })();
    if (key) { CACHE.set(key, { at: Date.now(), p: run }); run.catch(() => CACHE.delete(key)); if (CACHE.size > 300) CACHE.delete(CACHE.keys().next().value); }
    return run;
  }
  const hlPost = (body, opt) => getJSON('https://api.hyperliquid.xyz/info', Object.assign({ body: JSON.stringify(body) }, opt || {}));
  const FAPI = 'https://fapi.binance.com', SPOT = 'https://api.binance.com/api/v3', DERIBIT = 'https://www.deribit.com/api/v2/public';
  const OKX_CT = { BTC: 0.01, ETH: 0.1, SOL: 1, HYPE: 0.1 };

  // ---------- reconnecting socket (back-off 1 s doubling to 30 s; closed while the page is hidden) ----------
  const SOCKS = new Set();
  // close quietly: a socket still CONNECTING is closed shortly after it opens (closing it mid-handshake, or right as the
  // venue sends its first ping, makes the browser log a console error)
  const shut = (w) => { w.onmessage = w.onerror = w.onclose = null; if (w.readyState === 0) w.onopen = () => { setTimeout(() => { try { w.close(1000); } catch (e) { /* noop */ } }, 1500); }; else { w.onopen = null; try { w.close(1000); } catch (e) { /* noop */ } } };
  function Sock(url, { onOpen, onMsg, ping, pingMs = 25000, raw }) {
    let ws = null, retry = 0, pingT = 0, retryT = 0, dead = false;
    const s = { connected: false, url };
    function connect() {
      if (dead || ws || document.hidden) return;
      try { ws = new WebSocket(url); } catch (e) { return later(); }
      ws.onopen = () => { s.connected = true; retry = 0; try { if (onOpen) onOpen(ws); } catch (e) { /* noop */ } if (ping) pingT = setInterval(() => { try { ws.send(typeof ping === 'string' ? ping : JSON.stringify(ping)); } catch (e) { /* noop */ } }, pingMs); };
      ws.onmessage = (e) => { if (raw) return onMsg(e.data); let m; try { m = JSON.parse(e.data); } catch (er) { return; } try { onMsg(m); } catch (er) { console.error(er); } };
      ws.onclose = () => { s.connected = false; ws = null; clearInterval(pingT); later(); };
      ws.onerror = () => { try { ws.close(); } catch (e) { /* noop */ } };
    }
    function later() { if (dead || document.hidden) return; clearTimeout(retryT); retryT = setTimeout(connect, Math.min(30000, 1000 * 2 ** retry++)); }
    s.close = () => { dead = true; clearTimeout(retryT); clearInterval(pingT); if (ws) shut(ws); ws = null; s.connected = false; SOCKS.delete(s); };
    s.pause = () => { clearTimeout(retryT); clearInterval(pingT); if (ws) { const w = ws; ws = null; shut(w); } s.connected = false; };
    s.resume = () => { if (dead) return; retry = 0; connect(); };
    SOCKS.add(s); connect();
    return s;
  }
  document.addEventListener('visibilitychange', () => SOCKS.forEach((s) => (document.hidden ? s.pause() : s.resume())));

  // ---------- trade + liquidation streams for one asset ----------
  // spec: { base: 'BTC', hl: 'BTC' | 'xyz:SP500', venues: ['binance_perp','binance_spot','bybit','okx','hl','coinbase_spot'] }
  // onTrade({ ts, venue, side: 'buy'|'sell', px, sz, usd })  (taker side)
  function trades(spec, onTrade) {
    const b = spec.base, lo = (b + 'usdt').toLowerCase(), socks = [], health = {};
    const H = (v) => (health[v] = health[v] || { venue: v, sock: null, last_received_at: 0, last_exchange_at: 0 });
    const emit = (venue, side, px, sz, ts) => { const h = H(venue); h.last_received_at = Date.now(); h.last_exchange_at = ts; if (px > 0 && sz > 0) onTrade({ ts, venue, side, px, sz, usd: px * sz }); };
    const want = (v) => spec.venues.includes(v);
    const track = (v, s) => { socks.push(s); H(v).sock = s; };
    if (want('binance_perp')) track('binance_perp', Sock(`wss://fstream.binance.com/market/ws/${lo}@aggTrade`, { onMsg: (m) => { if (m.e === 'aggTrade') emit('binance_perp', m.m ? 'sell' : 'buy', +m.p, +m.q, m.T); } }));
    if (want('binance_spot')) track('binance_spot', Sock(`wss://stream.binance.com:9443/ws/${lo}@aggTrade`, { onMsg: (m) => { if (m.e === 'aggTrade') emit('binance_spot', m.m ? 'sell' : 'buy', +m.p, +m.q, m.T); } }));
    if (want('bybit')) track('bybit', Sock('wss://stream.bybit.com/v5/public/linear', { ping: { op: 'ping' }, pingMs: 20000, onOpen: (ws) => ws.send(JSON.stringify({ op: 'subscribe', args: ['publicTrade.' + b + 'USDT'] })), onMsg: (m) => { if (m.topic && m.topic.indexOf('publicTrade') === 0 && Array.isArray(m.data)) m.data.forEach((t) => emit('bybit', t.S === 'Buy' ? 'buy' : 'sell', +t.p, +t.v, t.T)); } }));
    if (want('okx')) track('okx', Sock('wss://ws.okx.com:8443/ws/v5/public', { ping: 'ping', onOpen: (ws) => ws.send(JSON.stringify({ op: 'subscribe', args: [{ channel: 'trades', instId: b + '-USDT-SWAP' }] })), onMsg: (m) => { if (m.arg && m.arg.channel === 'trades' && Array.isArray(m.data)) m.data.forEach((t) => emit('okx', t.side, +t.px, +t.sz * (OKX_CT[b] || 1), +t.ts)); } }));
    if (want('hl')) track('hl', Sock('wss://api.hyperliquid.xyz/ws', { ping: { method: 'ping' }, pingMs: 30000, onOpen: (ws) => ws.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'trades', coin: spec.hl || b } })), onMsg: (m) => { if (m.channel === 'trades' && Array.isArray(m.data)) m.data.forEach((t) => emit('hl', t.side === 'B' ? 'buy' : 'sell', +t.px, +t.sz, t.time)); } }));
    if (want('coinbase_spot')) track('coinbase_spot', Sock('wss://ws-feed.exchange.coinbase.com', { onOpen: (ws) => ws.send(JSON.stringify({ type: 'subscribe', product_ids: [b + '-USD'], channels: ['matches'] })), onMsg: (m) => { if (m.type === 'match') emit('coinbase_spot', m.side === 'buy' ? 'sell' : 'buy', +m.price, +m.size, Date.parse(m.time)); } }));
    return {
      health: () => Object.values(health).map((h) => ({ venue: h.venue, connected: !!(h.sock && h.sock.connected), last_received_at: h.last_received_at, last_exchange_at: h.last_exchange_at })),
      close: () => socks.forEach((s) => s.close()),
    };
  }
  // onLiq({ ts, venue, side: 'long'|'short' (position liquidated), px, sz, usd })
  function liquidations(spec, onLiq) {
    const b = spec.base, lo = (b + 'usdt').toLowerCase(), socks = [];
    const emit = (venue, side, px, sz, ts) => { if (px > 0 && sz > 0) onLiq({ ts, venue, side, px, sz, usd: px * sz }); };
    socks.push(Sock(`wss://fstream.binance.com/market/ws/${lo}@forceOrder`, { onMsg: (m) => { const o = m.o; if (o) emit('binance', o.S === 'SELL' ? 'long' : 'short', +(o.ap || o.p), +(o.z || o.q), o.T); } }));
    socks.push(Sock('wss://stream.bybit.com/v5/public/linear', { ping: { op: 'ping' }, pingMs: 20000, onOpen: (ws) => ws.send(JSON.stringify({ op: 'subscribe', args: ['allLiquidation.' + b + 'USDT'] })), onMsg: (m) => { if (m.topic && m.topic.indexOf('allLiquidation') === 0 && Array.isArray(m.data)) m.data.forEach((t) => emit('bybit', t.S === 'Buy' ? 'long' : 'short', +t.p, +t.v, t.T)); } }));
    socks.push(Sock('wss://ws.okx.com:8443/ws/v5/public', { ping: 'ping', onOpen: (ws) => ws.send(JSON.stringify({ op: 'subscribe', args: [{ channel: 'liquidation-orders', instType: 'SWAP' }] })), onMsg: (m) => { if (m.arg && m.arg.channel === 'liquidation-orders' && Array.isArray(m.data)) m.data.forEach((d) => { if (d.instId !== b + '-USDT-SWAP') return; (d.details || []).forEach((x) => emit('okx', x.side === 'sell' ? 'long' : 'short', +x.bkPx, +x.sz * (OKX_CT[b] || 1), +x.ts)); }); } }));
    return { close: () => socks.forEach((s) => s.close()) };
  }

  // ---------- order books (REST snapshots; caller polls every 3 s) ----------
  async function book(kind, base, hlCoin) {
    const sym = base + 'USDT', out = [], tradfi = /^xyz:/.test(hlCoin || '');
    const norm = (rows) => (rows || []).map((r) => [+r[0], +r[1]]);
    const hlBook = () => hlPost({ type: 'l2Book', coin: hlCoin || base }, { timeout: 5000 }).then((j) => out.push({ venue: 'hl_perp', ts: j.time || Date.now(), rx: Date.now(), bids: (j.levels[0] || []).map((l) => [+l.px, +l.sz]), asks: (j.levels[1] || []).map((l) => [+l.px, +l.sz]) }));
    let jobs;
    if (tradfi) jobs = [hlBook()];
    else if (kind === 'spot') jobs = [
      getJSON(`${SPOT}/depth?symbol=${sym}&limit=500`, { timeout: 5000 }).then((j) => out.push({ venue: 'binance_spot', ts: Date.now(), rx: Date.now(), bids: norm(j.bids), asks: norm(j.asks) })),
      getJSON(`https://api.exchange.coinbase.com/products/${base}-USD/book?level=2`, { timeout: 5000 }).then((j) => out.push({ venue: 'coinbase', ts: j.time ? Date.parse(j.time) : Date.now(), rx: Date.now(), bids: norm(j.bids), asks: norm(j.asks) })),
    ];
    else jobs = [getJSON(`${FAPI}/fapi/v1/depth?symbol=${sym}&limit=500`, { timeout: 5000 }).then((j) => out.push({ venue: 'binance_perp', ts: j.E || Date.now(), rx: Date.now(), bids: norm(j.bids), asks: norm(j.asks) })), hlBook()];
    await Promise.allSettled(jobs);
    return out;
  }

  // ---------- positioning, funding, OI, F&G ----------
  // ---------- our server's static JSON (/data/hub/*: server/integrations/hub-market.mjs + hub-collector.mjs) ----------
  // Same origin, no token bucket. Missing (404), unreachable, or older than maxAgeMs (by its "u"/"ts" field) → null, and
  // every caller keeps its client-side path, so the page works the same with or without the data server.
  const SRV = new Map();
  function fresh(j, maxAgeMs) { if (!j || !maxAgeMs || Array.isArray(j)) return j; const u = j.u || j.ts; return u && Date.now() - u <= maxAgeMs ? j : null; }
  function srv(path, maxAgeMs, ttl) {
    let hit = SRV.get(path);
    if (!hit || Date.now() - hit.at >= (ttl || 30000)) {
      hit = { at: Date.now(), p: fetch('/data/hub/' + path, { headers: { accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null)).catch(() => null) };
      SRV.set(path, hit); if (SRV.size > 200) SRV.delete(SRV.keys().next().value);
    }
    return hit.p.then((j) => fresh(j, maxAgeMs));
  }
  const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);
  const lastDays = (n) => Array.from({ length: n }, (_, i) => dayKey(Date.now() - (n - 1 - i) * 86400000));
  // collector history (BTC/ETH/SOL): large taker prints (≥ $10k, up to 3 days) and realized liquidations per UTC day
  async function tapeHistory(base) { const j = await srv('tape/' + String(base).toLowerCase() + '/recent.json', 15 * 60000, 60000); return j && Array.isArray(j.rows) ? j.rows : null; }
  async function liqHistory(base, days) {
    const files = await Promise.all(lastDays(Math.max(1, Math.min(30, days || 1))).map((d, i, a) => srv('liq/' + String(base).toLowerCase() + '/' + d + '.json', 0, i === a.length - 1 ? 60000 : 3600000)));
    const out = []; let any = false; files.forEach((f) => { if (f && Array.isArray(f.rows)) { any = true; f.rows.forEach((r) => out.push(r)); } });
    return any ? out : null;
  }
  // options snapshot computed by the server with the same BCHubSigCore.gexSnapshot (Deribit; BTC/ETH/SOL), ≤ 6 min old
  // (US ETFs SPY/QQQ/GLD/SLV/USO: delayed Yahoo chains every 10 min → pass a longer maxAgeMs)
  const serverGex = (base, maxAgeMs) => srv('gex/' + String(base).toLowerCase() + '/today.json', maxAgeMs || 6 * 60000, 60000);
  // GEX history rows [ts, spot, flip, maxPain, netGex, top12] for the last `days` UTC days (server archive, 30 days)
  async function gexHistory(base, days) {
    const files = await Promise.all(lastDays(Math.max(1, Math.min(31, (days || 1) + 1))).map((d, i, a) => srv('gex/' + String(base).toLowerCase() + '/' + d + '.json', 0, i === a.length - 1 ? 120000 : 3600000)));
    const out = []; files.forEach((f) => { if (Array.isArray(f)) f.forEach((r) => out.push(r)); }); return out;
  }
  // CFTC Commitments of Traders (weekly) per asset key (crypto base or Hyperliquid HIP-3 coin)
  const COT_OF = { BTC: 'BTC', ETH: 'ETH', SOL: 'SOL', 'xyz:GOLD': 'GOLD', 'xyz:SILVER': 'SILVER', 'xyz:CL': 'WTI', 'xyz:SP500': 'SP500', 'xyz:XYZ100': 'US100', 'xyz:JP225': 'JP225' };
  async function cot(key) { const s = COT_OF[key]; if (!s) return null; const c = await srv('positioning/cot/' + s + '.json', 21 * 86400000, 3600000); return c ? { z: c.z, net: c.net, index: c.index, state: c.state, lean: c.lean, date: c.date } : null; }

  const num = (v) => (v == null || v === '' || !isFinite(+v) ? null : +v);
  const avg = (a) => { const v = a.filter((x) => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  // Crypto Fear & Greed: our server file (CoinMarketCap, the index Binance shows; server/integrations/hub-sentiment.mjs),
  // alternative.me only when that file is missing or older than 6 h. → { value, cls, k, src }
  let FNG = null;
  function fng() {
    if (FNG && Date.now() - FNG.at < 300000) return FNG.p;
    const p = fetch('/data/sentiment/fear-greed.json', { headers: { accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then(async (f) => {
      if (f && f.now && isFinite(f.now.v) && Date.now() - (f.u || 0) < 6 * 3600000) return { value: f.now.v, cls: f.now.cls, k: f.now.k, src: f.src };
      const j = await getJSON('https://api.alternative.me/fng/?limit=1', { ttl: 600000 }); const d = j && j.data && j.data[0];
      return d ? { value: +d.value, cls: d.value_classification, src: 'alternative.me' } : null;
    });
    FNG = { at: Date.now(), p }; p.catch(() => { FNG = null; });
    return p;
  }
  async function positioning(base, hlCoin) {
    const sym = base + 'USDT', o = { retailBy: {}, fundingBy: {}, whaleBy: {} }, tradfi = /^xyz:/.test(hlCoin || ''), key = tradfi ? hlCoin : base;
    // server grid (60 s, same venues and averaging) first; it also carries the CFTC COT reading
    const grid = await srv('positioning/grid.json', 180000, 30000);
    if (grid && grid.rows && grid.rows[key]) return Object.assign({ src: 'server' }, grid.rows[key]);
    const jobs = [fng().then((f) => { o.fng = f; }), cot(key).then((c) => { o.cot = c; })];
    if (!tradfi) jobs.push(
      getJSON(`${FAPI}/futures/data/globalLongShortAccountRatio?symbol=${sym}&period=1h&limit=1`, { ttl: 60000 }).then((j) => { o.retailBy.binance = num(j[0] && j[0].longShortRatio); }),
      getJSON(`https://api.bybit.com/v5/market/account-ratio?category=linear&symbol=${sym}&period=1h&limit=1`, { ttl: 60000 }).then((j) => { const r = j.result && j.result.list && j.result.list[0]; if (r && +r.sellRatio) o.retailBy.bybit = +r.buyRatio / +r.sellRatio; }),
      getJSON(`${FAPI}/futures/data/topLongShortPositionRatio?symbol=${sym}&period=1h&limit=1`, { ttl: 60000 }).then((j) => { o.whaleBy.binance = num(j[0] && j[0].longShortRatio); }),
      getJSON(`${FAPI}/fapi/v1/premiumIndex?symbol=${sym}`, { ttl: 60000 }).then((j) => { o.fundingBy.binance = num(j.lastFundingRate); }),
      getJSON(`https://api.bybit.com/v5/market/tickers?category=linear&symbol=${sym}`, { ttl: 60000 }).then((j) => { const r = j.result && j.result.list && j.result.list[0]; o.fundingBy.bybit = num(r && r.fundingRate); }),
      getJSON(`https://www.okx.com/api/v5/public/funding-rate?instId=${base}-USDT-SWAP`, { ttl: 60000 }).then((j) => { o.fundingBy.okx = num(j.data && j.data[0] && j.data[0].fundingRate); }));
    const dex = tradfi ? 'xyz' : undefined;
    jobs.push(hlPost(dex ? { type: 'metaAndAssetCtxs', dex } : { type: 'metaAndAssetCtxs' }, { ttl: 60000 }).then(([meta, ctx]) => { const i = meta.universe.findIndex((u) => u.name === (hlCoin || base)); if (i >= 0) { const f = num(ctx[i].funding); o.fundingBy.hl = f == null ? null : f * 8; } }));
    await Promise.allSettled(jobs);
    o.retail = avg(Object.values(o.retailBy)); o.whale = avg(Object.values(o.whaleBy)); o.funding = avg(Object.values(o.fundingBy));
    return o;
  }
  // hourly OI (USD) joined with futures klines: input rows for BCHubSigCore.liqModel
  async function oiRows(base) {
    const sym = base + 'USDT';
    const [oi, kl] = await Promise.all([
      getJSON(`${FAPI}/futures/data/openInterestHist?symbol=${sym}&period=1h&limit=500`, { ttl: 300000 }),
      getJSON(`${FAPI}/fapi/v1/klines?symbol=${sym}&interval=1h&limit=500`, { ttl: 300000 }),
    ]);
    const k = new Map(kl.map((r) => [r[0], r]));
    return oi.map((x) => { const r = k.get(x.timestamp - 3600000) || k.get(x.timestamp); return r ? { t: r[0], oi: +x.sumOpenInterestValue, h: +r[2], l: +r[3], c: +r[4], buyShare: +r[5] ? +r[9] / +r[5] : 0.5 } : null; }).filter(Boolean);
  }
  // Deribit options → BCHubSigCore.gexSnapshot input. SOL options are USDC-settled (SOL_USDC-…).
  async function options(base) {
    const cur = base === 'SOL' ? 'USDC' : base;
    const [sum, idx, inst] = await Promise.all([
      getJSON(`${DERIBIT}/get_book_summary_by_currency?currency=${cur}&kind=option`, { ttl: 60000, timeout: 20000 }),
      getJSON(`${DERIBIT}/get_index_price?index_name=${base.toLowerCase()}_usd${cur === 'USDC' ? 'c' : ''}`, { ttl: 30000 }).catch(() => null),
      cur === 'USDC' ? getJSON(`${DERIBIT}/get_instruments?currency=USDC&kind=option`, { ttl: 3600000, timeout: 20000 }).catch(() => null) : Promise.resolve(null),
    ]);
    const size = {}; if (inst && inst.result) inst.result.forEach((i) => { size[i.instrument_name] = i.contract_size; });
    const rows = (sum.result || []).filter((r) => r.instrument_name.indexOf(base + '-') === 0 || r.instrument_name.indexOf(base + '_USDC-') === 0)
      .map((r) => ({ name: r.instrument_name, oi: +r.open_interest || 0, iv: +r.mark_iv || 0, size: size[r.instrument_name] || 1, under: +r.underlying_price || 0 }));
    const spot = (idx && idx.result && +idx.result.index_price) || (rows.find((r) => r.under) || {}).under || null;
    return { rows, spot };
  }
  // raw Hyperliquid candles (no session filter, no other feed): the signal engine needs the exact public HL bars
  const HL_SEC = { '5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '1d': 86400 };
  async function hlCandles(coin, iv, n, opt) {
    const sec = HL_SEC[iv], end = Date.now(), start = end - Math.min(5000, n || 1500) * sec * 1000;
    const rows = await hlPost({ type: 'candleSnapshot', req: { coin, interval: iv, startTime: start, endTime: end } }, Object.assign({ ttl: sec <= 300 ? 60000 : 240000, timeout: 20000 }, opt || {}));
    return (rows || []).map((c) => ({ time: c.t / 1000, open: +c.o, high: +c.h, low: +c.l, close: +c.c, volume: +c.v }));
  }
  // one Hyperliquid socket for live trades (+ optional 1h candles) of several coins
  function hlLive(coins, { onTrade, onCandle, iv }) {
    return Sock('wss://api.hyperliquid.xyz/ws', {
      ping: { method: 'ping' }, pingMs: 30000,
      onOpen: (ws) => coins.forEach((coin) => { ws.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'trades', coin } })); if (onCandle) ws.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'candle', coin, interval: iv || '1h' } })); }),
      onMsg: (m) => {
        if (m.channel === 'trades' && Array.isArray(m.data) && onTrade) m.data.forEach((t) => onTrade(t.coin, +t.px, t.time));
        else if (m.channel === 'candle' && m.data && onCandle) { const c = m.data; onCandle(c.s, { time: c.t / 1000, open: +c.o, high: +c.h, low: +c.l, close: +c.c, volume: +c.v }); }
      },
    });
  }
  // spot coin → its Binance USDT-M perp (funding, OI in USD, crowd + top-trader L/S); null when no perp exists
  async function spotDeriv(base) {
    const sym = base + 'USDT', o = {};
    const pi = await getJSON(`${FAPI}/fapi/v1/premiumIndex?symbol=${sym}`, { ttl: 60000 }).catch(() => null);
    if (!pi || pi.symbol !== sym) return null;
    o.funding = num(pi.lastFundingRate); const mark = num(pi.markPrice);
    await Promise.allSettled([
      getJSON(`${FAPI}/fapi/v1/openInterest?symbol=${sym}`, { ttl: 60000 }).then((j) => { const q = num(j.openInterest); o.oiUsd = q != null && mark ? q * mark : null; }),
      getJSON(`${FAPI}/futures/data/globalLongShortAccountRatio?symbol=${sym}&period=5m&limit=1`, { ttl: 60000 }).then((j) => { o.retail = num(j[0] && j[0].longShortRatio); }),
      getJSON(`${FAPI}/futures/data/topLongShortPositionRatio?symbol=${sym}&period=5m&limit=1`, { ttl: 60000 }).then((j) => { o.whale = num(j[0] && j[0].longShortRatio); }),
    ]);
    return o;
  }
  async function spotTickers() { return getJSON(`${SPOT}/ticker/24hr?type=MINI`, { ttl: 600000, timeout: 20000 }); }
  async function binanceKlines(sym, iv, limit) { const rows = await getJSON(`${SPOT}/klines?symbol=${sym}&interval=${iv}&limit=${limit}`, { ttl: 900000 }); return rows.map((k) => ({ time: k[0] / 1000, open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] })); }

  window.BCHubMarket = { getJSON, hlPost, hlCandles, hlLive, spotDeriv, Sock, trades, liquidations, book, fng, positioning, oiRows, options, spotTickers, binanceKlines, OKX_CT, sockets: SOCKS, srv, tapeHistory, liqHistory, serverGex, gexHistory, cot };
})();

/* ======================================================================================================================
 * 3. Signal module (hub tab id "signal"): per-asset signal page (?sig=<slug>) and the multi-asset board (?sig=all).
 * ==================================================================================================================== */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined' || window.BCHubSigTest) return;
  const C = window.BCHubSigCore, M = window.BCHubMarket;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SS = { get(k, d) { try { const v = sessionStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* noop */ } } };

  const L = {
    vi: {
      back: 'Về bảng tín hiệu', note: 'Lưu ý', fund: 'Phân tích cơ bản', chart: 'Mở biểu đồ', add: 'Thêm', addSym: 'Thêm vào danh sách', manage: 'Quản lý danh sách',
      mtf: 'Trạng thái đa khung', taker: 'Lệnh taker lớn', macro: 'Trạng thái vĩ mô', liq: 'Áp lực thanh lý', pos: 'Vị thế đám đông', opt: 'Vị thế quyền chọn', news: 'Tin liên quan',
      strongDown: 'giảm mạnh', strongUp: 'tăng mạnh', orders: 'lệnh', since: 'từ lúc mở trang', since24: '24 giờ qua (máy chủ) + trực tiếp', noTrades: 'Chưa có lệnh nào ≥ ngưỡng', bigTape: 'Xem Big Tape trong Market Structure →',
      macroLink: 'Xem bảng vĩ mô →', liqLong: 'Long (dưới giá)', liqShort: 'Short (trên giá)', heavier: 'nặng hơn', liqNone: 'Chưa có dữ liệu vị thế phái sinh cho mã này', liqErr: 'Không tải được dữ liệu thanh lý',
      crowd: 'Đám đông L/S', whale: 'Cá voi L/S', cot: 'COT', fng: 'Sợ hãi/Tham lam', fngK: { xfear: 'cực kỳ sợ hãi', fear: 'sợ hãi', neutral: 'trung tính', greed: 'tham lam', xgreed: 'cực kỳ tham lam' },  long: 'long', short: 'short', balanced: 'cân bằng', cLong: 'ngược đám đông: LONG', cShort: 'ngược đám đông: SHORT', neutral: 'trung tính',
      posLink: 'Định vị chi tiết trong Market Structure →', netGex: 'Net GEX', flip: 'Gamma flip', maxPain: 'Max Pain', res: 'Kháng cự (call)', sup: 'Hỗ trợ (put)', above: 'giá trên', below: 'giá dưới',
      optLink: 'Mở Market Structure →', optNone: 'Chưa có dữ liệu quyền chọn công khai cho mã này', serverNeeded: 'cần máy chủ dữ liệu', cotSt: { crowded_long: 'đầu cơ long cực độ', crowded_short: 'đầu cơ short cực độ', net_long: 'đầu cơ net long', net_short: 'đầu cơ net short' }, cotIdx: 'chỉ số 52 tuần', noNews: 'Chưa có tin mới cho mã này',
      newsNone: 'Nguồn tin theo mã cần máy chủ tổng hợp RSS của BackComTrader.', newsMore: 'Tìm thêm tin trong tab News →', newsErr: 'Lỗi tải tin',
      openTab: 'Lệnh đang mở', histTab: 'Lịch sử tín hiệu', side: 'Chiều', entry: 'Vào lệnh', price: 'Giá', stop: 'Dừng lỗ', pnlPct: 'Lãi/lỗ %', pnlR: 'Lãi/lỗ R', opened: 'Mở lúc', closed: 'Đóng lúc', exit: 'Thoát', hold: 'Nắm giữ',
      noOpen: 'Không có lệnh đang mở', noHist: 'Chưa có lịch sử tín hiệu', more: 'Xem thêm', collapse: 'Thu gọn', loading: 'Đang tải…', retry: 'Không tải được nến, thử lại sau 3 giây…',
      state: 'Trạng thái', uptrend: 'TĂNG', downtrend: 'GIẢM', sideways: 'ĐI NGANG', neutralS: 'TRUNG TÍNH',
      foot: '<b>Lưu ý:</b> tín hiệu được tính <b>tự động</b> từ hành động giá, có thể sai, <b>không phải lời khuyên đầu tư</b>.',
      riskT: 'Cách đọc tín hiệu', riskBody: '<p>Signal tính từ các đỉnh và đáy đã xác nhận. Perp sử dụng mẫu 15 phút và nến kích hoạt 5 phút. Các mã ngày sử dụng D1 và hiển thị trạng thái xu hướng D1/W1. Lịch sử đi theo nguồn dữ liệu của từng mã.</p><h4>Miễn trừ trách nhiệm</h4><p>Đây là công cụ tham khảo. Kết quả quá khứ không đảm bảo tương lai. BackComTrader không chịu trách nhiệm cho quyết định giao dịch của bạn.</p>',
      close: 'Đóng', bTitle: 'Tín hiệu — đa tài sản', bSub: 'Trạng thái LONG/SHORT, xu hướng đa khung và lãi/lỗ mở của từng tài sản, cập nhật mỗi 15 phút.',
      bAlerts: 'Thông báo', bTape: 'Big Tape', bRadar: 'Radar perp', bStruct: 'Market Structure', bRisk: '⚠ Tín hiệu tự động, có thể sai — đọc lưu ý trước khi dùng', search: 'Tìm mã, tên…',
      secCoin: 'Perp crypto · phái sinh VN · hàng hoá · chỉ số', secVn: 'Cổ phiếu VN thanh khoản cao (D1/W1)', secSpot: 'Coin spot Binance (D1/W1)', secUs: 'Cổ phiếu Mỹ S&P 500 + ETF (D1/W1)', secSoon: 'Sàn Việt Nam',
      soon: 'Sắp ra mắt.', pending: 'Cần máy chủ dữ liệu thị trường của BackComTrader (chưa bật).', sym: 'Mã', unreal: 'Lãi/lỗ mở', prevR: 'R lệnh trước', prevLongR: 'R lệnh mua trước', label: 'Đa khung',
      showMore: 'Xem thêm {n} ↓', showLess: 'Thu gọn ↑', loadMore: 'Tải thêm {n} ↓', star: 'Theo dõi', calc: 'đang tính…',
      cf: { 1: 'Cả {n} khung tăng', 2: 'Cả {n} khung giảm', 3: 'Nghiêng về tăng', 4: 'Nghiêng về giảm', 5: 'Cả {n} khung đi ngang', 6: 'Trái chiều', 7: 'Đang chuyển trạng thái', 8: 'Chỉ có 1 khung: {s}', 9: 'Chưa đủ dữ liệu' },
      cfD: { 1: 'Mọi khung đang trong xu hướng tăng.', 2: 'Mọi khung đang trong xu hướng giảm.', 3: 'Xu hướng tăng chiếm ưu thế, không khung nào giảm.', 4: 'Xu hướng giảm chiếm ưu thế, không khung nào tăng.', 5: 'Không khung nào có xu hướng rõ.', 6: 'Có khung tăng và có khung giảm cùng lúc.', 7: 'Khung nhanh chưa theo xu hướng của khung lớn.', 8: 'Khung còn lại chưa đủ lịch sử.', 9: 'Chưa đủ nến để xác định trạng thái.' },
      st: { 1: 'tăng', '-1': 'giảm', 2: 'đi ngang', 0: 'trung tính' },
      deriv: 'Vị thế phái sinh', liquidity: 'Thanh khoản', hours: 'Giờ giao dịch', h247: '24/7, không nghỉ', hVn: '9:00–11:30 · 13:00–14:45', hUs: '9:30–16:00 (giờ New York)', funding: 'Funding (8 giờ)', oi: 'Open interest', longPays: 'long trả', shortPays: 'short trả', noDeriv: 'Coin này chưa có hợp đồng perp trên Binance', avgValue: 'GTGD TB 20 phiên', bnVnd: 'tỷ/phiên',
      selectSymbol: 'Đổi mã biểu đồ', allSymbols: 'Tất cả', tabFx: 'Forex', tabIndices: 'Chỉ số & vĩ mô', catalogLoading: 'Đang tải thêm danh mục mã…', noData: 'Chưa có nến cho mã này. Hãy chọn mã khác hoặc tải lại.',
      tabPerp: 'Perp', tabFut: 'Phái sinh', tabSpot: 'Spot', tabVn: 'Cổ phiếu VN', tabUs: 'Cổ phiếu Mỹ', noMatch: 'Không có mã phù hợp', allAdded: 'Đã thêm tất cả', pickSearch: 'Tìm mã…', remove: 'Bỏ', fut: 'Dữ liệu phái sinh VN cần máy chủ (chưa bật).',
    },
    en: {
      back: 'Back to the signal board', note: 'Read me', fund: 'Fundamentals', chart: 'Open chart', add: 'Add', addSym: 'Add to watchlist', manage: 'Manage watchlist',
      mtf: 'Multi-timeframe state', taker: 'Large taker trades', macro: 'Macro state', liq: 'Liquidation pressure', pos: 'Crowd positioning', opt: 'Options positioning', news: 'Related news',
      strongDown: 'strong down', strongUp: 'strong up', orders: 'trades', since: 'since page open', since24: 'last 24 h (server) + live', noTrades: 'No trades at or above the threshold yet', bigTape: 'Open Big Tape in Market Structure →',
      macroLink: 'Open the macro board →', liqLong: 'Long (below price)', liqShort: 'Short (above price)', heavier: 'heavier', liqNone: 'No derivatives positioning data for this symbol', liqErr: 'Could not load liquidation data',
      crowd: 'Crowd L/S', whale: 'Whale L/S', cot: 'COT', fng: 'Fear/Greed', fngK: { xfear: 'extreme fear', fear: 'fear', neutral: 'neutral', greed: 'greed', xgreed: 'extreme greed' },  long: 'long', short: 'short', balanced: 'balanced', cLong: 'contrarian LONG', cShort: 'contrarian SHORT', neutral: 'neutral',
      posLink: 'Full positioning in Market Structure →', netGex: 'Net GEX', flip: 'Gamma flip', maxPain: 'Max Pain', res: 'Resistance (call)', sup: 'Support (put)', above: 'price above', below: 'price below',
      optLink: 'Open Market Structure →', optNone: 'No public options data for this symbol', serverNeeded: 'needs the data server', cotSt: { crowded_long: 'specs crowded long', crowded_short: 'specs crowded short', net_long: 'specs net long', net_short: 'specs net short' }, cotIdx: '52-week index', noNews: 'No recent headlines for this symbol',
      newsNone: 'Per-symbol news needs the BackComTrader RSS server.', newsMore: 'Search more news in the News tab →', newsErr: 'Error loading news',
      openTab: 'Open signal', histTab: 'Signal history', side: 'Side', entry: 'Entry', price: 'Price', stop: 'Stop', pnlPct: 'PnL %', pnlR: 'PnL R', opened: 'Opened', closed: 'Closed', exit: 'Exit', hold: 'Hold',
      noOpen: 'No open signal', noHist: 'No signal history yet', more: 'Show more', collapse: 'Collapse', loading: 'Loading…', retry: 'Could not load candles, retrying in 3 s…',
      state: 'State', uptrend: 'UPTREND', downtrend: 'DOWNTREND', sideways: 'SIDEWAYS', neutralS: 'NEUTRAL',
      foot: '<b>Note:</b> signals are computed <b>automatically</b> from price action, may be wrong and are <b>not investment advice</b>.',
      riskT: 'How to read these signals', riskBody: '<p>Signal uses confirmed swing highs and lows. Perpetuals use 15-minute pivots and 5-minute triggers. Daily markets use D1 candles and display D1/W1 trend states. History follows the data source of each symbol.</p><h4>Disclaimer</h4><p>This is a reference tool. Past results do not guarantee future results. BackComTrader is not responsible for your trading decisions.</p>',
      close: 'Close', bTitle: 'Signals — multi-asset', bSub: 'LONG/SHORT state, multi-timeframe trend and open PnL for every asset, refreshed every 15 minutes.',
      bAlerts: 'Alerts', bTape: 'Big Tape', bRadar: 'Perp radar', bStruct: 'Market Structure', bRisk: '⚠ Automated signals that may be wrong — read the note first', search: 'Search symbol, name…',
      secCoin: 'Crypto perps · VN futures · commodities · indices', secVn: 'Liquid VN stocks (D1/W1)', secSpot: 'Binance spot coins (D1/W1)', secUs: 'US S&P 500 + ETFs (D1/W1)', secSoon: 'Vietnamese exchanges',
      soon: 'Coming soon.', pending: 'Needs the BackComTrader market-data server (not enabled yet).', sym: 'Symbol', unreal: 'Open PnL', prevR: 'Prev. trade R', prevLongR: 'Prev. long R', label: 'Multi-TF',
      showMore: 'Show {n} more ↓', showLess: 'Collapse ↑', loadMore: 'Load {n} more ↓', star: 'Watch', calc: 'computing…',
      cf: { 1: 'All {n} timeframes up', 2: 'All {n} timeframes down', 3: 'Leaning up', 4: 'Leaning down', 5: 'All {n} timeframes sideways', 6: 'Mixed', 7: 'Changing state', 8: 'One timeframe only: {s}', 9: 'Not enough data' },
      cfD: { 1: 'Every timeframe is trending up.', 2: 'Every timeframe is trending down.', 3: 'The up trend dominates and no timeframe is down.', 4: 'The down trend dominates and no timeframe is up.', 5: 'No timeframe has a clear trend.', 6: 'Some timeframes are up while others are down.', 7: 'The fast timeframe has not joined the higher-timeframe trend.', 8: 'The other timeframe has too little history.', 9: 'Not enough candles to classify yet.' },
      st: { 1: 'up', '-1': 'down', 2: 'sideways', 0: 'neutral' },
      deriv: 'Derivatives positioning', liquidity: 'Liquidity', hours: 'Trading hours', h247: '24/7, no breaks', hVn: '9:00–11:30 · 13:00–14:45', hUs: '9:30–16:00 (New York time)', funding: 'Funding (8 h)', oi: 'Open interest', longPays: 'longs pay', shortPays: 'shorts pay', noDeriv: 'No Binance perp contract for this coin', avgValue: 'Avg traded value, 20 sessions', bnVnd: 'bn VND/session',
      selectSymbol: 'Change chart symbol', allSymbols: 'All markets', tabFx: 'Forex', tabIndices: 'Indices & macro', catalogLoading: 'Loading more symbols…', noData: 'No candles available for this symbol. Choose another symbol or reload.',
      tabPerp: 'Perp', tabFut: 'Futures', tabSpot: 'Spot', tabVn: 'VN stocks', tabUs: 'US stocks', noMatch: 'No matching symbol', allAdded: 'Everything is already added', pickSearch: 'Search symbol…', remove: 'Remove', fut: 'VN futures data needs the server (not enabled yet).',
    },
  };

  // ---------- universe ----------
  const HLs = (coin, name) => ({ id: 'HL:' + coin, name, cat: 'crypto', provider: 'hyperliquid', ref: coin });
  const PERPS = [
    { slug: 'btc', label: 'BTC', name: 'Bitcoin', sym: HLs('BTC', 'Bitcoin perp'), chart: 'BTCUSDT', base: 'BTC', hl: 'BTC', opt: 'BTC', crypto: true },
    { slug: 'gold', label: 'GOLD', name: { vi: 'Vàng', en: 'Gold' }, sym: 'XAUUSD', chart: 'XAUUSD', hl: 'xyz:GOLD', tradfi: true },
    { slug: 'wti', label: 'WTI', name: { vi: 'Dầu WTI', en: 'WTI crude' }, sym: 'WTI', chart: 'WTI', hl: 'xyz:CL', tradfi: true },
    { slug: 'vn30f1m', label: 'VN30F1M', name: { vi: 'HĐTL VN30 tháng gần', en: 'VN30 front-month futures' }, server: true, chart: 'VN:VN30F1M', cat: 'fut', points: true },
    { slug: 'sp500', label: 'SP500', name: 'S&P 500', sym: 'US500', chart: 'US500', hl: 'xyz:SP500', tradfi: true },
    { slug: 'eth', label: 'ETH', name: 'Ethereum', sym: HLs('ETH', 'Ethereum perp'), chart: 'ETHUSDT', base: 'ETH', hl: 'ETH', opt: 'ETH', crypto: true },
    { slug: 'sol', label: 'SOL', name: 'Solana', sym: HLs('SOL', 'Solana perp'), chart: 'SOLUSDT', base: 'SOL', hl: 'SOL', opt: 'SOL', crypto: true },
    { slug: 'hype', label: 'HYPE', name: 'Hyperliquid', sym: HLs('HYPE', 'Hyperliquid perp'), chart: 'xyz:HYPE', base: 'HYPE', hl: 'HYPE', crypto: true },
    { slug: 'silver', label: 'SILVER', name: { vi: 'Bạc', en: 'Silver' }, sym: 'XAGUSD', chart: 'XAGUSD', hl: 'xyz:SILVER', tradfi: true },
    { slug: 'us100', label: 'US100', name: 'Nasdaq-100', sym: 'NAS100', chart: 'NAS100', hl: 'xyz:XYZ100', tradfi: true },
    { slug: 'jp225', label: 'JP225', name: 'Nikkei 225', sym: 'JP225', chart: 'JP225', hl: 'xyz:JP225', tradfi: true },
  ];
  PERPS.forEach((p) => { p.cat = p.cat || 'perp'; if (p.slug === 'hype') p.chart = 'HYPEUSDT'; });
  const BY_SLUG = Object.fromEntries(PERPS.map((p) => [p.slug, p]));
  function spotAsset(slug) {
    const base = slug.slice(2).toUpperCase(); const ref = base + 'USDT';
    return { slug, label: base, name: base + ' / USDT', cat: 'spot', sym: { id: ref, name: base + ' / Tether', cat: 'crypto', provider: 'binance', ref }, chart: ref, base, venues: ['binance_spot'], spot: true, daily: true };
  }
  // VN / US stock pages (v:<code>, u:<code>): D1 engine rows from the server boards, D1 chart through the market relay
  const STOCK_NAMES = { vn: {}, us: {} };
  const MARKET_GROUP = { VN: 'vn', US: 'us', FX: 'fx', FUT: 'fut', M: 'index' };
  function stockAsset(slug) {
    const kind = slug[0] === 'v' ? 'vn' : 'us';
    const code = slug.slice(2).toUpperCase();
    const id = (kind === 'vn' ? 'VN:' : 'US:') + code;
    const s = window.BCChartData?.resolve(id);
    const contract = kind === 'vn' && /^VN30F[12]M$/.test(code);
    return {
      slug, label: code, name: s?.name || STOCK_NAMES[kind][code] || code,
      cat: contract ? 'fut' : s?.cat === 'index' ? 'index' : kind, sym: id, chart: id, stock: !contract && s?.cat !== 'index' ? kind : null,
      marketGroup: kind, exch: s?.exch, points: contract || s?.cat === 'index',
      daily: true, catalog: 'mkt',
    };
  }
  function relayAsset(slug) {
    const [pfx, code] = slug.toUpperCase().split(':');
    const id = pfx + ':' + code;
    const s = window.BCChartData?.resolve(id);
    return { slug, label: code, name: s?.name || code, cat: MARKET_GROUP[pfx], exch: s?.exch || pfx, sym: id, chart: id, daily: true, catalog: 'mkt' };
  }
  function perpAsset(slug) {
    const label = slug.slice(2).toUpperCase();
    const id = 'HL:' + label;
    const s = window.BCChartData?.resolve(id);
    const coin = s?.ref || label;
    return { slug, label, name: s?.name || label, cat: 'perp', sym: HLs(coin, label), chart: id, base: label, hl: coin, crypto: true, catalog: 'hl' };
  }
  function assetOf(slug) {
    slug = String(slug || '').toLowerCase();
    if (Object.hasOwn(BY_SLUG, slug)) return BY_SLUG[slug];
    if (/^s:[a-z0-9]{1,15}$/.test(slug)) return spotAsset(slug);
    if (/^[vu]:[a-z0-9.-]{1,16}$/.test(slug)) return stockAsset(slug);
    if (/^(?:fx|fut|m):[a-z0-9.-]{1,16}$/.test(slug)) return relayAsset(slug);
    if (/^p:[a-z0-9]{1,20}$/.test(slug)) return perpAsset(slug);
    return null;
  }
  function slugForSymbol(s) {
    if (!s) return '';
    const id = s.id.toUpperCase(), code = id.split(':')[1]?.toLowerCase();
    if (s.provider === 'market') {
      if (id === 'VN:VN30F1M') return 'vn30f1m';
      if (id.startsWith('VN:')) return 'v:' + code;
      if (id.startsWith('US:')) return 'u:' + code;
      if (/^(?:FX|FUT|M):/.test(id)) return id.toLowerCase();
    }
    if (s.provider === 'binance' && s.cat === 'crypto' && /^[A-Z0-9]{1,15}USDT$/.test(id)) return 's:' + id.slice(0, -4).toLowerCase();
    const existing = PERPS.find((a) => a.chart === s.id || a.hl === s.ref);
    if (existing) return existing.slug;
    if (s.provider === 'hyperliquid' && /^HL:[A-Z0-9]{1,20}$/.test(id)) return 'p:' + code;
    return '';
  }
  function signalSlug(raw) {
    if (raw === 'all') return 'all';
    const text = String(raw || '').trim().toLowerCase();
    if (/^vn:[a-z0-9.-]{1,16}$/.test(text)) {
      const code = text.slice(3);
      return code === 'vn30f1m' ? code : 'v:' + code;
    }
    if (/^us:[a-z0-9.-]{1,16}$/.test(text)) return 'u:' + text.slice(3);
    return assetOf(text)?.slug || slugForSymbol(window.BCChartData?.resolve(raw));
  }
  function universe() {
    const u = { perp: new Set(), fut: new Set(), spot: new Set(), vn: new Set(), us: new Set(), fx: new Set(), index: new Set() };
    for (const a of PERPS) u[a.cat].add(a.slug);
    for (const kind of ['vn', 'us']) {
      for (const code of Object.keys(STOCK_NAMES[kind])) {
        const slug = kind[0] + ':' + code.toLowerCase();
        if (known(slug)) u[kind].add(slug);
      }
    }
    for (const s of window.BCChartData?.SYMBOLS || []) {
      const slug = slugForSymbol(s);
      if (!slug) continue;
      const kind = BY_SLUG[slug]?.cat || (/^VN:VN30F[12]M$/.test(s.id) ? 'fut' : s.cat === 'index' && s.provider === 'market' ? 'index' : MARKET_GROUP[s.id.split(':')[0]]) ||
        (s.provider === 'binance' ? 'spot' : s.provider === 'hyperliquid' ? 'perp' : '');
      if (kind && known(slug)) u[kind].add(slug);
    }
    return Object.fromEntries(Object.entries(u).map(([kind, values]) => [kind, [...values]]));
  }
  const known = (s) => !!assetOf(s);

  // ---------- data: per-asset signal state (shared cache; refreshed at each 15-min boundary) ----------
  const STATE = {}; // slug -> { at, p: Promise<{bars1h,bars4h,bars1d,st}> }
  // Signal state comes from the server bundle (engine v2, every 15 min, history kept beyond the API window) when it is
  // fresh; otherwise the page computes the same engine on the raw public candles. Chart candles are always raw
  // Hyperliquid (perps) or Binance (spot) bars, the same feed the numbers are computed from.
  const ENGINE_V2 = 'bct-pivot-v2';
  const LIVE_SIGNALS = new Set(['gold', 'silver', 'btc', 'wti']);
  const currentSignals = () => M.srv('signals/live.json', 7 * 60000, 8500);
  function liveSignalState(st, snapshot, asset) {
    const row = snapshot?.engine === ENGINE_V2 ? snapshot.coins?.[asset.slug] : null;
    if (!row || !Number.isFinite(row.through) || row.through < (st.through || 0)
        || Date.now() - row.through > 7 * 60000 || !Array.isArray(row.g)) return st;
    const g = row.g.length ? C.mergeHistory(st.g, row.g, row.g[0].t) : st.g;
    return { ...st, ...row, g };
  }
  const sparkOf = (d1) => { const dc = d1.map((b) => b.close); return { 7: dc.slice(-7), 30: dc.slice(-30), 365: C.downsample(dc.slice(-365), 52) }; };
  // light = the board's fallback: 2 000 × 15m + 1 500 × 5m bars give the same open state (checked on the reference
  // snapshot, GAP §Numeric parity); the asset page asks for the full 5 000-bar windows (longer history)
  function loadAsset(a, force, light) {
    const hit = STATE[a.slug];
    if (hit && !force && Date.now() - hit.at < 14 * 60000) return hit.p;
    const p = (async () => {
      if (a.server) throw Object.assign(new Error('server'), { server: true });
      if (a.spot) return loadSpotAsset(a);
      if (a.catalog === 'mkt') return loadMarketAsset(a);
      if (a.catalog === 'hl' && !window.BCChartData?.resolve(a.chart)) {
        await window.BCChartData?.loadUniverse('hl');
        const symbol = window.BCChartData?.resolve(a.chart);
        if (!symbol) throw new Error('Unknown signal symbol ' + a.chart);
        a.hl = symbol.ref; a.name = symbol.name;
      }
      const [bundle, confirmed] = await Promise.all([
        M.srv('signals/bundle.json', 20 * 60000, force ? 1 : 30000),
        LIVE_SIGNALS.has(a.slug) ? currentSignals() : null,
      ]);
      const row = bundle && bundle.engine === ENGINE_V2 && bundle.coins && bundle.coins[a.slug];
      const [b1h, b1d] = await Promise.all([M.hlCandles(a.hl, '1h', 1500), M.hlCandles(a.hl, '1d', 400)]);
      if (!b1h.length) throw new Error('No hourly bars ' + a.hl);
      let st, b4h = null;
      if (row && !row.stale) st = Object.assign({ src: 'server' }, row);
      else {
        let p15, t5; [p15, t5, b4h] = await Promise.all([M.hlCandles(a.hl, '15m', light ? 2000 : 5000), M.hlCandles(a.hl, '5m', light ? 1500 : 5000), M.hlCandles(a.hl, '4h', 400)]);
        st = C.engine2(p15.slice(0, -1), t5, C.PIVOT.perp);
        st.rh = C.regimePerp(b1h); st.rf = C.regimePerp(b4h); st.rd = C.regimePerp(b1d); st.src = 'client';
      }
      st.c = C.confluence2([st.rh, st.rf, st.rd]);
      if (!st.sp || st.src === 'client') st.sp = C.perpSpark(b1h, b4h, b1d);
      st.prevClose = b1d.length > 1 ? b1d[b1d.length - 2].close : st.prevClose;
      st.p = b1h.length ? b1h[b1h.length - 1].close : st.p;
      st = liveSignalState(st, confirmed, a);
      return { bars1h: b1h, bars1d: b1d, st };
    })();
    STATE[a.slug] = { at: Date.now(), p };
    p.catch(() => { if (STATE[a.slug] && STATE[a.slug].p === p) delete STATE[a.slug]; });
    return p;
  }
  // spot coin page: D1 engine (long/flat display on the board), 1H chart from Binance
  // one row of a big board: the list API's item endpoint (a few KB) instead of the whole file (0.5–2.9 MB); the file is
  // the fallback when the API is unreachable. -> {engine, u, row} | null (symbol not on the board / data too old)
  const ITEMS = {};
  function boardItem(kind, sym, maxAgeMs) {
    const k = kind + ':' + sym, hit = ITEMS[k];
    if (hit && Date.now() - hit.at < 600000) return hit.p;
    const file = () => M.srv('signals/' + kind + '.json', maxAgeMs, 600000).then((f) => (f && f.rows && f.rows[sym] ? { engine: f.engine, u: f.u, row: f.rows[sym] } : null));
    const p = fetch('/api/hub/list/signal-' + kind + '/item/' + encodeURIComponent(sym), { headers: { accept: 'application/json' } })
      .then((r) => r.json().catch(() => null).then((j) => (r.ok && j && j.data ? j.data : r.status === 404 && j && j.message === 'unknown_symbol' ? null : file())), file)
      .then((it) => (it && it.u && Date.now() - it.u > maxAgeMs ? null : it));
    ITEMS[k] = { at: Date.now(), p }; p.catch(() => { delete ITEMS[k]; });
    return p;
  }
  async function loadSpotAsset(a) {
    const [d1, w1, it] = await Promise.all([M.binanceKlines(a.base + 'USDT', '1d', 1000), M.binanceKlines(a.base + 'USDT', '1w', 400), boardItem('spot', a.base, 3 * 3600000).catch(() => null)]);
    const row = it && it.engine === ENGINE_V2 && it.row;
    return dailyData(row ? Object.assign({ src: 'server' }, row) : spotState(d1, w1), d1, w1);
  }
  async function loadMarketAsset(a) {
    const D = window.BCChartData;
    if (!D.resolve(a.sym)) await D.loadUniverse('mkt');
    const s = D.resolve(a.sym);
    if (!s) throw new Error('Unknown symbol ' + a.sym);
    a.name = s.name || a.name; a.exch = s.exch || a.exch;
    if (a.marketGroup === 'vn' && s.cat === 'index') { a.points = true; a.stock = null; }
    const names = a.stock ? boardItem(a.stock, a.label, 4 * 86400000).catch(() => null) : null;
    const [d1, it] = await Promise.all([D.getBars(s, '1d', { limit: 1000 }), names]);
    if (!d1.length) throw new Error('No daily bars ' + a.sym);
    const row = it && it.engine === ENGINE_V2 && it.row;
    const st = row ? Object.assign({ src: 'server' }, row) : spotState(d1, D.aggregate(d1, 604800));
    return dailyData(st, d1);
  }
  // daily pages chart the D1 bars (the field keeps its historical name bars1h)
  function dailyData(st, d1, w1) {
    if (!d1.length) throw new Error('No daily bars');
    st.c = C.confluence2([st.rd, st.rw]); st.prevClose = d1.length > 1 ? d1[d1.length - 2].close : null; st.p = d1.length ? d1[d1.length - 1].close : st.p;
    if (!st.sp) st.sp = sparkOf(d1);
    return { bars1h: d1, bars1d: d1, bars1w: w1, st, daily: true, tf: '1d' };
  }
  function spotState(d1, w1) {
    const st = C.engine2(d1.slice(0, -1), d1.slice(-1), C.PIVOT.daily); st.ne = st.n >= 0 && st.g.length ? st.g[st.g.length - 1].p : st.ne; // daily boards show the signal price as entry
    st.rd = C.regimeDaily(d1); st.rw = C.regimeDaily(w1); st.p = d1.length ? d1[d1.length - 1].close : null; st.sp = sparkOf(d1);
    return st;
  }
  // spot rows on the board: D1/W1 from Binance daily/weekly klines (long-only display)
  const SPOT_STATE = {};
  function loadSpotRow(base) {
    if (SPOT_STATE[base] && Date.now() - SPOT_STATE[base].at < 30 * 60000) return SPOT_STATE[base].p;
    const p = (async () => {
      const [d1, w1] = await Promise.all([M.binanceKlines(base + 'USDT', '1d', 1000), M.binanceKlines(base + 'USDT', '1w', 400)]);
      return spotState(d1, w1);
    })();
    SPOT_STATE[base] = { at: Date.now(), p }; p.catch(() => delete SPOT_STATE[base]);
    return p;
  }
  // own rule-based macro regime (public inputs, hour cache)
  let MACRO = null;
  function loadMacro() {
    const hour = Math.floor(Date.now() / 3600000);
    if (MACRO && MACRO.hour === hour) return MACRO.p;
    const p = M.srv('macro/state.json', 2 * 3600000).then((j) => (j && j.state ? { state: j.state, confidence: j.confidence, src: 'server' } : clientMacro()));
    MACRO = { hour, p }; p.catch(() => { MACRO = null; });
    return p;
  }
  function clientMacro() {
    const D = window.BCChartData;
    const code = (id) => D.getBars(id, '1d', { limit: 300 }).then((b) => C.regimeCode(b)).catch(() => 0);
    const p = Promise.all([code('US500'), code('BTCUSDT'), code('XAUUSD'), code('EURUSD'), M.fng().catch(() => null)]).then(([spx, btc, gold, eur, f]) => {
      const v = (c, sign) => (c === 1 ? sign : c === -1 ? -sign : 0);
      const votes = [v(spx, 1), v(btc, 1), v(gold, -1), v(eur, 1), f ? (f.value >= 55 ? 1 : f.value <= 45 ? -1 : 0) : 0];
      return C.macroRegime(votes);
    });
    return p;
  }

  // ---------- module state ----------
  let ctx = null, root = null, T = L.vi, view = null, timers = [], offs = [], mountOffs = [], chart = null, ro = null, runGen = 0;
  const cfLabel = (cf, n) => (T.cf[cf.rule] || '').replace('{n}', n).replace('{s}', T.st[cf.one] || '');
  const nameOf = (a) => (typeof a.name === 'object' ? a.name[ctx.lang] || a.name.en : a.name);
  const cssv = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  let chartAtHide = '';
  const currentChart = () => window.BCChart?.layout?.sym || '';
  const keyOn = (fn) => (ctx && ctx.onKey ? ctx.onKey(fn) : (document.addEventListener('keydown', fn), () => document.removeEventListener('keydown', fn)));
  const every = (fn, ms) => { const t = setInterval(() => { if (!document.hidden) fn(); }, ms); timers.push(t); return t; };
  function clearAll() { timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); timers = []; offs.forEach((f) => { try { f(); } catch (e) { /* noop */ } }); offs = []; if (ro) { ro.disconnect(); ro = null; } if (chart) { try { chart.remove(); } catch (e) { /* noop */ } chart = null; } series = vol = markers = null; runGen++; }
  const ICON = {
    back: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    warn: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 3l10 18H2L12 3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 10v5M12 18v.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    fund: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    chart: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8M15 7h6v6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    list: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    search: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    bell: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M6 16V11a6 6 0 0112 0v5l2 2H4l2-2zM10 20a2 2 0 004 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    tape: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="7" cy="14" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="16" cy="9" r="5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    radar: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 12l6-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    layers: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  };

  // ---------- watchlist (ctx.store "watchlist" = {order:[slug…]}; ?wl= JSON array wins) ----------
  function wlLoad() {
    const raw = ctx.param('wl');
    if (raw) { const a = C.wlParse(raw, known); ctx.setParam('wl', null); if (a) { ctx.store.set('watchlist', { order: a }); return a; } }
    const s = ctx.store.get('watchlist', null); return s && Array.isArray(s.order) ? s.order.filter(known) : [];
  }
  function wlSave(order) { ctx.store.set('watchlist', { order }); }

  // ================================================================== mount / routing
  function mount(el, c) {
    ctx = c; root = el; T = L[c.lang] || L.vi; root.classList.add('sig-host');
    const explicit = ctx.param('sig') || ctx.params?.get('sig') || ctx.param('sym') || ctx.params?.get('sym');
    chartAtHide = currentChart();
    const initial = signalSlug(explicit) || (!explicit && signalSlug(chartAtHide));
    if (explicit && !initial) {
      root.innerHTML = '<p class="sig-empty">' + esc(T.loading) + '</p>';
      const generation = runGen;
      Promise.resolve(window.BCChartData?.loadUniverse('mkt')).then(() => {
        if (runGen === generation && root.isConnected) route(signalSlug(explicit) || 'all');
      });
    } else route(initial || ctx.store.get('last', 'btc'));
    const onPop = () => {
      const v = signalSlug(ctx.param('sig') || ctx.param('sym'));
      if (v && v !== view && window.BCHub?.active === 'signal') route(v);
    };
    window.addEventListener('popstate', onPop); mountOffs.push(() => window.removeEventListener('popstate', onPop));
    if (ctx.onTheme) mountOffs.push(ctx.onTheme(() => { if (chart) applyChartTheme(); redrawLiq(); }));
  }
  function unmount() { clearAll(); closeOverlays(); mountOffs.forEach((f) => { try { f(); } catch (e) { /* noop */ } }); mountOffs = []; if (root) { root.innerHTML = ''; root.classList.remove('sig-host'); } view = null; }
  function route(v) {
    v = signalSlug(v) || 'btc';
    clearAll(); closeOverlays(); view = v; ctx.setParam('sig', v);
    if (v === 'all') renderBoard();
    else { board = null; ctx.store.set('last', v); renderAsset(assetOf(v)); }
  }
  let closePicker = null;
  function closeOverlays() {
    closePicker?.();
    document.querySelectorAll('.sig-modal').forEach((n) => n.remove());
  }

  // ================================================================== asset page
  let A = null, data = null, live = { px: null, prev: null, lastTick: 0, dir: 0 }, series = null, vol = null, markers = null, whale = { list: [], thr: 4, sock: null }, liqData = null;
  const VIEW_INTERVALS = { '1h': [3600, 'H1'], '4h': [14400, 'H4'], '1d': [86400, 'D1'], '1w': [604800, 'W1'] };
  const viewIntervals = (a) => a.daily ? ['1d', '1w'] : ['1h', '4h', '1d'];
  let chartInterval = '1h', hoveredBar = null, candlesShown = [], volumeShown = true, markersShown = true;
  function renderAsset(a) {
    A = a; data = null; rendered = false; histOpen = false; phBefore = null; live = { px: null, prev: null, lastTick: 0, dir: 0 }; whale = { list: [], thr: ctx.store.get('whale-thr', 4), sock: null }; liqData = null;
    const saved = ctx.param('sigTf');
    chartInterval = viewIntervals(a).includes(saved) ? saved : viewIntervals(a)[0];
    if (saved && saved !== chartInterval) ctx.setParam('sigTf', null);
    hoveredBar = null;
    candlesShown = [];
    volumeShown = ctx.store.get('show-chart-volume', true);
    markersShown = ctx.store.get('show-chart-markers', true);
    const en = ctx.lang !== 'vi';
    const timeLabel = en ? 'Chart timeframe' : 'Khung thời gian biểu đồ';
    const sb = C.clamp(+ctx.store.get('layout-sidebar-w', C.LAYOUT.sidebar[2]) || 320, C.LAYOUT.sidebar[0], C.LAYOUT.sidebar[1]);
    const ph = C.clamp(+ctx.store.get('panel-h-px', C.LAYOUT.panel[2]) || 140, C.LAYOUT.panel[0], C.LAYOUT.panel[1]);
    root.innerHTML = `<div class="sig-root sig-asset" style="--sig-sb:${sb}px;--sig-ph:${ph}px">
  <header class="sig-head">
    <div class="sig-head-l">
      <button type="button" class="sig-back" data-act="board" title="${esc(T.back)}" aria-label="${esc(T.back)}">${ICON.back}</button>
      <h2 class="sig-sym"><button type="button" class="sig-sym-pick" data-act="switch" aria-haspopup="dialog" aria-label="${esc(T.selectSymbol + ': ' + a.label)}">${esc(a.label)} <span aria-hidden="true">▾</span></button></h2>
      <span class="sig-live"><i class="sig-dot" aria-hidden="true"></i><b class="sig-px" data-k="px">—</b><small class="sig-unit" data-k="unit">${esc(priceUnit(a))}</small></span>
      <span class="sig-chg is-flat" data-k="chg">—</span>
      <button type="button" class="sig-note" data-act="risk">${ICON.warn}<span>${esc(T.note)}</span></button>
    </div>
    <div class="sig-head-r">
      ${!a.catalog || a.stock ? `<button type="button" class="sig-out" data-act="fund" title="${esc(T.fund)}">${ICON.fund}<span>${esc(T.fund)}</span></button>` : ''}
      <button type="button" class="sig-out" data-act="alerts" title="${esc(T.bAlerts)}" aria-label="${esc(T.bAlerts)}">${ICON.bell}</button>
      <button type="button" class="sig-pri" data-act="chart" title="${esc(T.chart)}">${ICON.chart}<span>${esc(T.chart)}</span></button>
    </div>
  </header>
  <div class="sig-wl" data-k="wl"></div>
  <div class="sig-grid">
    <div class="sig-charts">
      <div class="sig-chart-tools">
        <div class="sig-view-tfs" role="group" aria-label="${timeLabel}">${viewIntervals(a).map((key) => `<button type="button" data-sig-tf="${key}" aria-pressed="${key === chartInterval}">${VIEW_INTERVALS[key][1]}</button>`).join('')}</div>
        <button type="button" data-act="volume" aria-pressed="${volumeShown}">${en ? 'Volume' : 'Khối lượng'}</button>
        <button type="button" data-act="markers" aria-pressed="${markersShown}">${en ? 'Markers' : 'Dấu tín hiệu'}</button>
        <button type="button" data-act="fit">${en ? 'Latest' : 'Nến mới nhất'}</button>
      </div>
      <div class="sig-chart-reading">
        <p data-k="chartSource"></p>
        <p class="sig-ohlc" data-k="ohlc"></p>
      </div>
      <div class="sig-plot">
        <div class="sig-chart" data-k="chart"></div>
        <div class="sig-chip" data-k="chip">${esc(nameOf(a))} ${a.daily ? 'D1' : '1H'} · ${esc(T.state)}: <b class="is-neutral">…</b></div>
        <div class="sig-cd" data-k="cd" hidden></div>
        <div class="sig-msg" data-k="msg">${esc(T.loading)}</div>
      </div>
    </div>
    <div class="sig-rx" data-rs="x" role="separator" aria-orientation="vertical"></div>
    <aside class="sig-side" data-k="side">${a.daily ? dailySidebarHtml(a) : sidebarHtml()}</aside>
    <div class="sig-ry" data-rs="y" role="separator" aria-orientation="horizontal"></div>
    <section class="sig-panel" data-k="panel">
      <div class="sig-tabs" role="tablist">
        <button type="button" class="sig-tab is-on" role="tab" aria-selected="true" data-pane="pos">▮ ${esc(T.openTab)} <i data-k="nOpen"></i></button>
        <button type="button" class="sig-tab" role="tab" aria-selected="false" data-pane="hist">▤ ${esc(T.histTab)} <i data-k="nHist"></i></button>
      </div>
      <div class="sig-pbody"><div class="sig-pane" data-pane-b="pos"></div><div class="sig-pane" data-pane-b="hist" hidden></div></div>
    </section>
  </div>
  <footer class="sig-foot">${T.foot}</footer>
</div>`;
    bindAsset(); renderWl(); buildChart(); boot(); startCards();
  }
  const q = (k) => root.querySelector(`[data-k="${k}"]`);
  function mtfHtml() {
    return `<section class="sig-sec" data-sec="mtf"><h3>${esc(T.mtf)}</h3>
      <div class="sig-mtf is-neutral" data-k="mtf"><div class="sig-mtf-l"><i>●</i> <span data-k="mtfL">${esc(T.loading)}</span></div><div class="sig-mtf-d" data-k="mtfD"></div><div class="sig-chips" data-k="chips"></div>
      <svg class="sig-gauge" viewBox="0 0 200 112" aria-hidden="true">${[0, 1, 2, 3, 4].map((z) => { const a0 = Math.PI * (1 - z / 5), a1 = Math.PI * (1 - (z + 1) / 5); const p = (a) => `${(100 + 80 * Math.cos(a)).toFixed(2)},${(100 - 80 * Math.sin(a)).toFixed(2)}`; return `<path class="sig-arc z${z}" d="M${p(a0)} A80 80 0 0 1 ${p(a1)}"/>`; }).join('')}<g class="sig-needle" data-k="needle" transform="rotate(0 100 100)"><path d="M97 100 L100 30 L103 100 Z"/><circle cx="100" cy="100" r="6"/></g><text x="22" y="111">${esc(T.strongDown)}</text><text x="178" y="111" text-anchor="end">${esc(T.strongUp)}</text></svg></div></section>`;
  }
  const macroHtml = () => `<section class="sig-sec" data-sec="macro"><h3>${esc(T.macro)} <i class="sig-badge is-flat" data-k="macro">—</i></h3><p class="sig-sum sig-ol" data-k="ol" hidden></p><button type="button" class="sig-link" data-act="macro">${esc(T.macroLink)}</button></section>`;
  const newsHtml = () => `<section class="sig-sec" data-sec="news"><h3>${esc(T.news)}</h3><div class="sig-news" data-k="news"><p class="sig-empty">${esc(T.newsNone)}</p></div><button type="button" class="sig-link" data-act="news">${esc(T.newsMore)}</button></section>`;
  // spot coins: derivatives positioning of the same coin's USDT perp + trading hours; stocks: liquidity + trading hours
  function hoursHtml(a) {
    const label = a.spot ? 'Binance spot' : a.exch || (a.stock === 'vn' ? 'HOSE · HNX · UPCOM' : 'NYSE · Nasdaq');
    return `<section class="sig-sec" data-sec="hours"><h3>${esc(T.hours)}</h3><div class="sig-kv"><div class="sig-kvr"><span>${esc(label)}</span><b>${esc(a.spot ? T.h247 : a.stock === 'vn' ? T.hVn : T.hUs)}</b></div></div></section>`;
  }
  function dailySidebarHtml(a) {
    const kv = (k) => `<div class="sig-kv" data-k="${k}"><p class="sig-empty">${esc(T.loading)}</p></div>`;
    return mtfHtml() + macroHtml()
      + (a.spot ? `<section class="sig-sec" data-sec="deriv"><h3>${esc(T.deriv)} <i class="sig-tbadge is-flat" data-k="drvB">—</i></h3>${kv('drvKv')}</section>` : '')
      + (a.stock ? `<section class="sig-sec" data-sec="liqd"><h3>${esc(T.liquidity)}</h3>${kv('lqKv')}</section>` : '')
      + (a.spot || a.stock ? hoursHtml(a) : '')
      + newsHtml();
  }
  function sidebarHtml() {
    const opts = C.WHALE_STEPS.map((_, i) => i).length - 1;
    return mtfHtml() + `
    <section class="sig-sec" data-sec="whale"><h3>${esc(T.taker)} <i class="sig-cnt" data-k="wcnt">—</i></h3>
      <label class="sig-thr"><span data-k="wthr">≥ ${C.whaleLabel(whale.thr)}</span><input type="range" min="0" max="${opts}" step="1" value="${whale.thr}" data-k="wrange" aria-label="${esc(T.taker)}"></label>
      <div class="sig-wrows" data-k="wrows"><p class="sig-empty">${esc(T.noTrades)}</p></div><p class="sig-meta" data-k="wsince">${esc(T.since)}</p>
      <button type="button" class="sig-link" data-act="tape">${esc(T.bigTape)}</button></section>
    ${macroHtml()}
    <section class="sig-sec" data-sec="liq"><h3>${esc(T.liq)} <i class="sig-ratio" data-k="liqR"></i></h3><p class="sig-sum" data-k="liqS">${esc(T.loading)}</p>
      <canvas class="sig-liqc" data-k="liqC" height="95"></canvas><p class="sig-legend"><span class="is-down">▮ ${esc(T.liqLong)}</span><span class="is-up">▮ ${esc(T.liqShort)}</span></p></section>
    <section class="sig-sec" data-sec="pos"><h3>${esc(T.pos)} <i class="sig-tbadge is-flat" data-k="posB">—</i></h3><div class="sig-kv" data-k="posKv"></div><button type="button" class="sig-link" data-act="pos">${esc(T.posLink)}</button></section>
    <section class="sig-sec" data-sec="opt"><h3>${esc(T.opt)} <i class="sig-tbadge is-flat" data-k="optB">—</i></h3><div class="sig-kv" data-k="optKv"></div><button type="button" class="sig-link" data-act="opt">${esc(T.optLink)}</button></section>
    ${newsHtml()}`;
  }
  function bindAsset() {
    root.addEventListener('click', onAssetClick);
    if (q('wrange')) q('wrange').addEventListener('input', (e) => { whale.thr = +e.target.value; ctx.store.set('whale-thr', whale.thr); q('wthr').textContent = '≥ ' + C.whaleLabel(whale.thr); renderWhale(); });
    root.querySelectorAll('[data-rs]').forEach((h) => h.addEventListener('mousedown', startResize));
  }
  function onAssetClick(e) {
    if (!A) return;
    const b = e.target.closest('[data-act],[data-pane],[data-wl],[data-wlx],[data-sig-tf],[data-sig-time],.sig-more-h');
    if (!b || !root.contains(b)) return;
    if (b.dataset.sigTf) return selectInterval(b.dataset.sigTf);
    if (b.dataset.sigTime) return focusCandle(Number(b.dataset.sigTime));
    if (b.dataset.pane) return switchTab(b.dataset.pane);
    if (b.classList.contains('sig-more-h')) return toggleHist();
    if (b.dataset.wlx != null) return wlRemoveTap(e, b.dataset.wlx);
    if (b.dataset.wl) { e.preventDefault(); return route(b.dataset.wl); }
    const act = b.dataset.act; const a = A;
    if (act === 'board') route('all');
    else if (act === 'switch') openPicker(b, 'switch');
    else if (act === 'risk') riskModal();
    else if (act === 'alerts') window.BCHub?.open('notify');
    else if (act === 'fit') fitInitial();
    else if (act === 'volume' || act === 'markers') {
      const enabled = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(enabled));
      if (act === 'volume') {
        volumeShown = enabled;
        ctx.store.set('show-chart-volume', enabled);
        vol?.applyOptions({ visible: enabled });
        chart?.priceScale('right').applyOptions({ scaleMargins: { top: 0.05, bottom: enabled ? 0.25 : 0.08 } });
      } else {
        markersShown = enabled;
        ctx.store.set('show-chart-markers', enabled);
        paintMarkers();
      }
    }
    else if (act === 'chart') {
      if (a.catalog === 'mkt') window.BCChartData?.loadUniverse('mkt').then(() => { if (A === a) ctx.openChart(a.chart, chartInterval); });
      else ctx.openChart(a.chart || a.sym?.id, chartInterval);
    }
    else if (act === 'fund') ctx.go('analysis', { sym: a.label });
    else if (act === 'tape') ctx.go('structure', { ms: msSym(a), mlayers: '["tape"]' });
    else if (act === 'pos' || act === 'opt') ctx.go('structure', { ms: msSym(a) });
    else if (act === 'macro') ctx.go('analysis', { a_v: 'macro-' + (OL_PAGE[olKey(a)] || 'vn30') });
    else if (act === 'news') ctx.go('news', { q: a.label });
    else if (act === 'wladd') { const o = wlLoad(); if (!o.includes(a.slug)) { o.push(a.slug); wlSave(o); renderWl(); } }
    else if (act === 'wlpick') openPicker(b, 'add');
    else if (act === 'wlmgr') openPicker(b, 'manage');
  }
  const MS_MAP = { btc: 'BTC', eth: 'ETH', sol: 'SOL', sp500: 'SPY', us100: 'QQQ', gold: 'GLD', silver: 'SLV', wti: 'USO' };
  const msSym = (a) => MS_MAP[a.slug] || 'BTC';

  // ---------- watchlist strip + picker ----------
  let armed = null;
  function renderWl() {
    const box = q('wl'); if (!box) return; const order = wlLoad(); const has = order.includes(A.slug);
    box.innerHTML = `<button type="button" class="sig-wl-mgr" data-act="wlmgr" title="${esc(T.manage)}" aria-label="${esc(T.manage)}">${ICON.list}</button>
      ${has ? '' : `<button type="button" class="sig-wl-add" data-act="wladd">+ ${esc(T.add)} ${esc(A.label)}</button>`}
      <button type="button" class="sig-wl-plus" data-act="wlpick" title="${esc(T.addSym)}" aria-label="${esc(T.addSym)}">+</button>
      <div class="sig-pills">${order.map((s) => { const x = assetOf(s); return `<a href="#" class="sig-pill${s === A.slug ? ' is-on' : ''}" draggable="true" data-wl="${esc(s)}">${esc(x.label)}<i class="sig-pill-x${armed && armed.s === s ? ' is-armed' : ''}" data-wlx="${esc(s)}" aria-label="${esc(T.remove)}">×</i></a>`; }).join('')}</div>`;
    const pills = box.querySelector('.sig-pills'); let drag = null;
    pills.addEventListener('dragstart', (e) => { const p = e.target.closest('.sig-pill'); if (p) { drag = p.dataset.wl; e.dataTransfer.effectAllowed = 'move'; } });
    pills.addEventListener('dragover', (e) => { if (drag) e.preventDefault(); });
    pills.addEventListener('drop', (e) => { e.preventDefault(); const p = e.target.closest('.sig-pill'); if (!drag || !p || p.dataset.wl === drag) return; const o = wlLoad().filter((s) => s !== drag); o.splice(o.indexOf(p.dataset.wl), 0, drag); wlSave(o); drag = null; renderWl(); });
  }
  // mobile two-tap remove: the first tap arms (session storage, 5 s TTL) and lets the pill navigate; the second removes
  function wlRemoveTap(e, s) {
    e.preventDefault(); e.stopPropagation();
    const st = SS.get('bc_hub_signal_rmArmed', null);
    if (st && st.s === s && Date.now() - st.at < 5000) { SS.set('bc_hub_signal_rmArmed', null); armed = null; wlSave(wlLoad().filter((x) => x !== s)); renderWl(); return; }
    if (!ctx.isMobile()) { wlSave(wlLoad().filter((x) => x !== s)); renderWl(); return; }
    armed = { s, at: Date.now() }; SS.set('bc_hub_signal_rmArmed', armed); renderWl();
    later(() => { armed = null; renderWl(); }, 2500);
    if (s !== A.slug) route(s);
  }
  // VN / US symbols + names for the picker (the board pages only bring what is on screen): one small list per kind
  const NAMES = {};
  function loadNames(kind) {
    if (NAMES[kind]) return NAMES[kind];
    NAMES[kind] = fetch('/api/hub/list/signal-' + kind + '/names', { headers: { accept: 'application/json' } }).then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
      .then((j) => { (j.data.rows || []).forEach(([sym, nm]) => { STOCK_NAMES[kind][sym] = nm; }); })
      .catch(() => M.srv('signals/' + kind + '.json', 4 * 86400000, 600000).then((f) => { if (f && Array.isArray(f.order)) f.order.forEach((sym) => { STOCK_NAMES[kind][sym] = (f.rows[sym] && f.rows[sym].nm) || sym; }); }))
      .catch(() => { delete NAMES[kind]; });
    return NAMES[kind];
  }
  const pickFold = (s) => String(s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/gi, 'd').toLowerCase();
  const pickCode = (a) => (typeof a.sym === 'string' ? a.sym : a.chart || a.label);
  function pickerSearch(assets, query) {
    const terms = pickFold(query).trim().split(/\s+/).filter(Boolean);
    if (!terms.length) return assets;
    const key = terms.join(' ');
    return assets.map((a, i) => {
      const code = pickFold(pickCode(a)), ticker = pickFold(a.label), name = pickFold(nameOf(a));
      const text = [ticker, code, name, pickFold(a.exch)].join(' ');
      const rank = ticker === key || code === key ? 0 : ticker.startsWith(key) ? 1 : ticker.includes(key) ? 2 : 3;
      return { a, i, hit: terms.every((term) => text.includes(term)), rank };
    }).filter((r) => r.hit).sort((a, b) => a.rank - b.rank || a.i - b.i).map((r) => r.a);
  }
  function openPicker(anchor, mode) {
    closeOverlays();
    const add = mode === 'add' || mode === 'manage';
    const manage = mode === 'manage';
    const pk = document.createElement('div');
    pk.className = 'sig-picker';
    pk.setAttribute('role', 'dialog');
    pk.setAttribute('aria-label', mode === 'switch' ? T.selectSymbol : manage ? T.manage : T.addSym);
    if (ctx.theme?.() === 'light') pk.classList.add('is-light');
    document.body.appendChild(pk);
    anchor.setAttribute('aria-expanded', 'true');
    pk.innerHTML = `<label class="sig-pk-search">${ICON.search}<input type="search" placeholder="${esc(T.pickSearch)}" aria-label="${esc(T.pickSearch)}"></label>
<div class="sig-pk-tabs"></div><p class="sig-pk-status" role="status"></p>
${manage ? '<div class="sig-pk-list"></div>' : ''}<div class="sig-pk-cands"></div>`;
    const TABS = [['all', T.allSymbols], ['vn', T.tabVn], ['us', T.tabUs], ['perp', T.tabPerp], ['spot', T.tabSpot], ['fut', T.tabFut], ['fx', T.tabFx], ['index', T.tabIndices]];
    const list = pk.querySelector('.sig-pk-cands'), input = pk.querySelector('input'), tabs = pk.querySelector('.sig-pk-tabs');
    const status = pk.querySelector('.sig-pk-status');
    let cat = 'all', shown = 80, pending = 3, currentUniverse = universe(), closed = false;
    let cancelDrag = null;
    const pageSize = 80;
    function paint() {
      const order = wlLoad(), set = new Set(order);
      const groups = Object.fromEntries(Object.entries(currentUniverse).map(([k, items]) => [k, items.filter((s) => !add || !set.has(s))]));
      groups.all = [...new Set(Object.values(groups).flat())];
      const candidates = pickerSearch((groups[cat] || []).map(assetOf).filter(Boolean), input.value);
      tabs.innerHTML = TABS.map(([key, label]) => `<button type="button" class="${key === cat ? 'is-on' : ''}" data-cat="${key}" aria-pressed="${key === cat}">${esc(label)} <small>${groups[key].length}</small></button>`).join('');
      const watch = pk.querySelector('.sig-pk-list');
      if (watch) watch.innerHTML = order.map((s, i) => `<div class="sig-pk-row" data-i="${i}"><span class="sig-pk-h" aria-hidden="true">⠿</span><a href="#" data-go="${esc(s)}">${esc(assetOf(s).label)}</a><button type="button" data-rm="${esc(s)}" aria-label="${esc(T.remove)}">×</button></div>`).join('');
      list.innerHTML = candidates.length ? candidates.slice(0, shown).map((a) => `<button type="button" class="sig-pk-result" data-pick-go="${esc(a.slug)}"${add ? ` data-add="${esc(a.slug)}"` : ''}><b>${esc(a.label)}</b><span>${esc(nameOf(a))}</span><small>${esc(a.exch || TABS.find(([key]) => key === a.cat)?.[1] || '')}</small></button>`).join('') + (candidates.length > shown ? `<button type="button" class="sig-pk-more" data-pick-more>${esc(T.loadMore.replace('{n}', Math.min(pageSize, candidates.length - shown)))}</button>` : '') : `<p class="sig-empty">${esc(pending ? T.loading : input.value ? T.noMatch : add ? T.allAdded : T.noMatch)}</p>`;
      status.textContent = pending ? T.catalogLoading : '';
      place();
    }
    function place() {
      const rect = anchor.getBoundingClientRect();
      const width = Math.min(460, innerWidth - 16);
      const below = innerHeight - rect.bottom - 14, above = rect.top - 14;
      const up = below < 300 && above > below;
      const maxHeight = Math.max(100, Math.min(480, up ? above : below));
      pk.style.width = width + 'px'; pk.style.maxHeight = maxHeight + 'px';
      pk.style.left = Math.max(8, Math.min(innerWidth - width - 8, rect.left)) + 'px';
      pk.style.top = (up ? Math.max(8, rect.top - 6 - Math.min(maxHeight, pk.scrollHeight + 2)) : rect.bottom + 6) + 'px';
    }
    function select(slug) {
      const order = wlLoad();
      if (add && !order.includes(slug)) wlSave([...order, slug]);
      close(); route(slug);
    }
    input.addEventListener('input', () => { shown = pageSize; paint(); });
    pk.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target === input && list.querySelector('[data-pick-go]')) {
        e.preventDefault(); list.querySelector('[data-pick-go]').click();
      }
      if (e.key === 'ArrowDown' && e.target === input) {
        e.preventDefault(); list.querySelector('[data-pick-go]')?.focus();
      }
    });
    pk.addEventListener('click', (e) => {
      const b = e.target.closest('button,a');
      if (!b || !pk.contains(b)) return;
      e.preventDefault();
      if (b.dataset.cat) { cat = b.dataset.cat; shown = pageSize; paint(); input.focus(); }
      else if (b.matches('[data-pick-more]')) {
        const previous = shown; shown += pageSize; paint();
        list.querySelectorAll('[data-pick-go]')[previous]?.focus({ preventScroll: true });
      } else if (b.dataset.pickGo || b.dataset.go) select(b.dataset.pickGo || b.dataset.go);
      else if (b.dataset.rm) {
        wlSave(wlLoad().filter((s) => s !== b.dataset.rm)); refreshWatchlist();
      }
    });
    function refreshWatchlist() {
      if (A) {
        renderWl();
        anchor = root.querySelector('.sig-wl-mgr') || anchor;
        anchor.setAttribute('aria-expanded', 'true');
      }
      paint();
    }
    // Manager handles can reorder the watchlist by pointer.
    pk.addEventListener('pointerdown', (e) => {
      const handle = e.target.closest('.sig-pk-h'); if (!handle) return;
      e.preventDefault();
      const from = +handle.parentElement.dataset.i;
      const above = (ev) => document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.sig-pk-row');
      const move = (ev) => { const target = above(ev); pk.querySelectorAll('.sig-pk-row').forEach((row) => row.classList.toggle('is-over', row === target)); };
      const up = (ev) => {
        const target = above(ev); cancelDrag();
        if (!target || !pk.contains(target)) return;
        const order = wlLoad(), [item] = order.splice(from, 1);
        order.splice(+target.dataset.i, 0, item);
        wlSave(order); refreshWatchlist();
      };
      cancelDrag = () => {
        removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancelDrag);
      };
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancelDrag);
    });
    const outside = (e) => { if (!pk.contains(e.target) && !anchor.contains(e.target)) close(); };
    const key = (e) => { if (e.key === 'Escape') { close(); anchor.focus({ preventScroll: true }); } };
    const offKey = keyOn(key);
    function close() {
      if (closed) return;
      closed = true; closePicker = null; pk.remove(); anchor.setAttribute('aria-expanded', 'false');
      cancelDrag?.(); offKey(); document.removeEventListener('pointerdown', outside, true);
      removeEventListener('resize', place); removeEventListener('scroll', place, true);
    }
    document.addEventListener('pointerdown', outside, true);
    addEventListener('resize', place); addEventListener('scroll', place, true);
    closePicker = close; paint(); input.focus({ preventScroll: true });
    const D = window.BCChartData;
    for (const part of ['mkt', 'bn', 'hl']) {
      const loaded = Promise.resolve(D?.loadUniverse(part)).then(() => {
        if (part === 'mkt' && !D?.resolve('VN:HPG')) return Promise.all([loadNames('vn'), loadNames('us')]);
      });
      loaded.catch(() => {}).finally(() => {
        if (closed) return;
        pending--; currentUniverse = universe(); paint();
      });
    }
  }

  // ---------- 1H chart ----------
  function themeColors() { return { bg: cssv('--color-surface-1') || '#141416', text: cssv('--color-ink-dim') || '#8e8e93', grid: cssv('--color-hairline') || '#26262b', up: cssv('--color-up') || '#33d17a', down: cssv('--color-down') || '#ff5f57', accent: cssv('--color-accent') || '#ffc72c' }; }
  const rgba = (hex, a) => { const m = /^#?([0-9a-f]{6})/i.exec(hex || ''); if (!m) return hex; const n = parseInt(m[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const localDate = (t) => new Date(t * 1000);
  function buildChart() {
    const LWC = window.LightweightCharts; const box = q('chart'); if (!LWC || !box) return;
    const P = (n) => String(n).padStart(2, '0');
    const vertTouchDrag = window.innerWidth >= 700;
    chart = LWC.createChart(box, {
      autoSize: true, layout: { attributionLogo: true, fontFamily: 'Inter, "Be Vietnam Pro", system-ui, sans-serif', fontSize: 11 },
      crosshair: { mode: LWC.CrosshairMode.Normal }, rightPriceScale: { scaleMargins: { top: 0.05, bottom: volumeShown ? 0.25 : 0.08 } },
      timeScale: { timeVisible: VIEW_INTERVALS[chartInterval][0] < 86400, secondsVisible: false, rightOffset: 6, tickMarkFormatter: (t, type) => { const d = localDate(t); return type <= 2 ? `${P(d.getDate())}/${P(d.getMonth() + 1)}` : `${P(d.getHours())}:${P(d.getMinutes())}`; } },
      localization: { timeFormatter: (t) => { const d = localDate(t); return `${P(d.getDate())}/${P(d.getMonth() + 1)} ${P(d.getHours())}:${P(d.getMinutes())}`; }, priceFormatter: (p) => C.fmtNum(p, p >= 1000 ? 2 : p >= 1 ? 3 : 6) },
      handleScroll: { vertTouchDrag }, handleScale: { axisPressedMouseMove: true },
    });
    series = chart.addSeries(LWC.CandlestickSeries, { borderVisible: false, priceLineVisible: true, lastValueVisible: true });
    vol = chart.addSeries(LWC.HistogramSeries, { priceScaleId: 'vol', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false, visible: volumeShown });
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    // Lightweight Charts also checks vertTouchDrag for price-axis gestures.
    const priceAxis = box.querySelector('.tv-lightweight-charts tr:first-child > td:last-child > div');
    priceAxis?.classList.add('sig-price-touch');
    if (!vertTouchDrag && priceAxis) {
      const instance = chart;
      const allowDrag = (enabled) => {
        if (chart === instance) instance.applyOptions({ handleScroll: { vertTouchDrag: enabled } });
      };
      priceAxis.addEventListener('touchstart', () => allowDrag(true), { passive: true });
      priceAxis.addEventListener('touchend', () => allowDrag(false), { passive: true });
      priceAxis.addEventListener('touchcancel', () => allowDrag(false), { passive: true });
    }
    markers = LWC.createSeriesMarkers ? LWC.createSeriesMarkers(series, []) : null;
    applyChartTheme();
    chart.subscribeCrosshairMove((p) => {
      const cd = q('cd'); if (!cd) return;
      const y = p.point?.y; const cy = parseFloat(cd.style.top) || 0;
      cd.classList.toggle('is-faded', y != null && Math.abs(y - cy) < 24);
      const bar = p.seriesData.get(series);
      hoveredBar = bar ? { ...bar, volume: p.seriesData.get(vol)?.value } : null;
      paintReading(hoveredBar);
    });
    ro = new ResizeObserver(() => positionCountdown()); ro.observe(box);
  }
  function applyChartTheme() {
    if (!chart) return; const c = themeColors();
    chart.applyOptions({ layout: { background: { type: 'solid', color: c.bg }, textColor: c.text }, grid: { vertLines: { color: rgba(c.grid, 0.6) }, horzLines: { color: rgba(c.grid, 0.6) } }, rightPriceScale: { borderColor: c.grid }, timeScale: { borderColor: c.grid } });
    series.applyOptions({ upColor: c.up, downColor: c.down, wickUpColor: c.up, wickDownColor: c.down });
    if (data) paintChartData();
  }
  function markerDate(times, ms, seconds) {
    const t = ms / 1000;
    let lo = 0, hi = times.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (times[mid] <= t) lo = mid + 1; else hi = mid;
    }
    const bar = times[lo - 1];
    return t - bar < seconds ? bar : null;
  }
  function barsForView() {
    if (chartInterval === '1h' || (data.daily && chartInterval === '1d')) return data.bars1h;
    if (chartInterval === '1d' && data.bars1d.length) return data.bars1d;
    if (chartInterval === '1w' && data.bars1w?.length) return data.bars1w;
    return window.BCChartData.aggregate(data.bars1h, VIEW_INTERVALS[chartInterval][0]);
  }
  function paintReading(bar) {
    const readout = q('ohlc');
    if (!readout) return;
    const b = bar || candlesShown.at(-1);
    if (!b) { readout.textContent = ''; return; }
    const date = new Intl.DateTimeFormat(ctx.lang !== 'vi' ? 'en-GB' : 'vi-VN', {
      dateStyle: 'short', ...(VIEW_INTERVALS[chartInterval][0] < 86400 ? { timeStyle: 'short' } : {}),
    }).format(new Date(b.time * 1000));
    const size = Number.isFinite(b.volume) && b.volume > 0 ? ' · Vol ' + C.fmtNum(b.volume, 2) : '';
    readout.textContent = `${date} · O ${assetPrice(b.open)} · H ${assetPrice(b.high)} · L ${assetPrice(b.low)} · C ${assetPrice(b.close)}${size}`;
  }
  function chartSource() {
    const D = window.BCChartData;
    if (A.hl) return 'Hyperliquid · ' + A.hl;
    if (A.spot) return 'Binance Spot · ' + A.sym.ref;
    const symbol = D.resolve(A.chart);
    return symbol ? D.feedOf(symbol).source || 'BackComTrader Market' : 'BackComTrader Market';
  }
  function paintMarkers() {
    if (!markers || !data) return;
    if (!markersShown) { markers.setMarkers([]); return; }
    const seen = new Set(), ms = [], c = themeColors();
    const times = candlesShown.map((b) => b.time);
    const seconds = VIEW_INTERVALS[chartInterval][0];
    for (const signal of data.st.g) {
      const time = markerDate(times, signal.t, seconds);
      const key = time + ':' + signal.s;
      if (time == null || seen.has(key)) continue;
      seen.add(key);
      const long = signal.s === 1;
      ms.push({ time, position: long ? 'belowBar' : 'aboveBar', color: long ? c.up : c.down, shape: long ? 'arrowUp' : 'arrowDown', text: long ? 'Long' : 'Short' });
    }
    markers.setMarkers(ms.sort((a, b) => a.time - b.time));
  }
  function volumePoint(b, c) {
    return { time: b.time, value: Number.isFinite(b.volume) ? b.volume : 0, color: rgba(b.close >= b.open ? c.up : c.down, 0.5) };
  }
  function paintChartData() {
    if (!chart || !series || !data) return;
    const c = themeColors();
    candlesShown = barsForView();
    series.setData(candlesShown.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
    vol.setData(candlesShown.map((b) => volumePoint(b, c)));
    q('chartSource').textContent = chartSource() + ' · ' + VIEW_INTERVALS[chartInterval][1];
    paintReading(hoveredBar);
    paintMarkers();
  }
  function selectInterval(tf) {
    if (tf === chartInterval || !viewIntervals(A).includes(tf)) return;
    chartInterval = tf;
    ctx.setParam('sigTf', tf);
    hoveredBar = null;
    root.querySelectorAll('[data-sig-tf]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sigTf === tf)));
    chart?.applyOptions({ timeScale: { timeVisible: VIEW_INTERVALS[tf][0] < 86400 } });
    paintChartData();
    paintHist();
    fitInitial();
    positionCountdown();
  }
  function focusCandle(time) {
    const index = candlesShown.findIndex((b) => b.time === time);
    if (!chart || index < 0) return;
    const bar = candlesShown[index];
    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, index - 24), to: Math.min(candlesShown.length + 5, index + 24) });
    chart.setCrosshairPosition(bar.close, bar.time, series);
    hoveredBar = bar;
    paintReading(bar);
    if (ctx.isMobile()) q('chart').scrollIntoView({ block: 'nearest' });
  }
  function fitInitial() {
    if (!chart || !candlesShown.length) return; const n = candlesShown.length; let tries = 0;
    const apply = () => { const box = q('chart'); if (!box) return; if ((box.clientWidth < 50 || box.clientHeight < 50) && tries++ < 40) return later(apply, 100); chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 120), to: n + 5 }); };
    apply();
  }

  // ---------- boot + refresh ----------
  let rendered = false;
  async function boot(force) {
    const a = A, g = runGen; const msg = q('msg');
    if (a.server) {
      const b = await M.srv('signals/bundle.json', 26 * 3600000), st = b && b.coins && b.coins[a.slug]; if (A !== a || g !== runGen || !root.isConnected) return;
      if (!st?.bars?.length) { msg.textContent = T.fut; msg.hidden = false; paintMtf(null); paintPanel(); return; }
      const first = !rendered;
      const bars1h = st.bars.map((x) => ({ time: x[0], open: x[1], high: x[2], low: x[3], close: x[4], volume: x[5] }));
      data = { bars1h, bars4h: [], bars1d: [], st }; rendered = true; msg.hidden = true; live.px = st.p; live.prev = st.prevClose;
      paintChartData(); if (first) fitInitial(); paintHead(); paintMtf(st); paintPanel(); paintChip();
      if (first) window.BCChartData?.loadUniverse('mkt').then(() => { if (A === a && g === runGen) subscribeLive(); });
      return;
    }
    try {
      const d = await loadAsset(a, force); if (A !== a || g !== runGen || !root.isConnected) return; // hidden / re-routed meanwhile: the chart is gone
      const first = !rendered;
      data = d; rendered = true; msg.hidden = true;
      if (live.px == null) live.px = d.st.p; live.prev = d.st.prevClose;
      paintChartData(); if (first) fitInitial(); paintHead(); paintMtf(d.st); paintPanel(); paintChip();
      const heading = root.querySelector('.sig-sym');
      if (heading) heading.title = nameOf(a);
      if (a.points && a.catalog === 'mkt') {
        root.querySelector('[data-sec="liqd"]')?.remove();
        root.querySelector('[data-act="fund"]')?.remove();
        root.querySelector('[data-sec="hours"]')?.remove();
      }
      if (a.stock) paintLiqd(a);
      if (first) subscribeLive();
    } catch (e) {
      if (A !== a || g !== runGen) return;
      if (!rendered) {
        msg.textContent = force ? T.noData : T.retry;
        msg.hidden = false;
        if (!force) later(() => boot(true), 3000);
      }
    }
  }
  function scheduleBoundary() { // next 15-minute boundary + 5 s, then every boundary
    const now = Date.now(), next = Math.ceil((now + 1) / 900000) * 900000 + 5000;
    later(() => { if (!document.hidden) boot(true); scheduleBoundary(); }, next - now);
  }
  async function refreshLiveSignal() {
    const a = A, g = runGen;
    if (!LIVE_SIGNALS.has(a.slug) || !data?.st) return;
    const snapshot = await currentSignals();
    if (A !== a || g !== runGen || !root?.isConnected || !data?.st) return;
    const old = data.st;
    const updated = liveSignalState(old, snapshot, a);
    if (old.through === updated.through && old.stoppedAt === updated.stoppedAt) return;
    data.st = updated;
    if (old.nt !== updated.nt || old.n !== updated.n) paintChartData();
    paintPanel();
  }
  function onLiveBar(b) {
    if (!data || !series) return; const arr = data.bars1h, last = arr[arr.length - 1];
    if (last && b.time < last.time) return;
    if (last && b.time === last.time) arr[arr.length - 1] = b; else arr.push(b);
    const seconds = VIEW_INTERVALS[chartInterval][0];
    const displayed = chartInterval === '1h' || (data.daily && chartInterval === '1d') ? b
      : window.BCChartData.aggregate(arr.slice(-48), seconds).at(-1);
    const previous = candlesShown.at(-1);
    if (!displayed || displayed.time < (previous?.time ?? 0)) return b;
    if (candlesShown !== arr) {
      if (previous?.time === displayed.time) candlesShown[candlesShown.length - 1] = displayed;
      else candlesShown.push(displayed);
    }
    series.update({ time: displayed.time, open: displayed.open, high: displayed.high, low: displayed.low, close: displayed.close });
    vol.update(volumePoint(displayed, themeColors()));
    if (!hoveredBar) paintReading();
    return b;
  }
  // Perps: the public Hyperliquid socket (trades move the price, the 1h candle channel moves the forming bar), the same
  // feed the numbers come from. Spot coins: the chart's Binance stream.
  function subscribeLive() {
    const a = A, generation = runGen;
    const activeAsset = () => A === a && runGen === generation;
    if (a.hl) {
      const coin = a.hl; let cur = null;
      const s = M.hlLive([coin], {
        iv: '1h',
        onCandle: (c, b) => { if (c !== coin || !activeAsset()) return; cur = onLiveBar(b) || cur; },
        onTrade: (c, px) => {
          if (c !== coin || !activeAsset() || !(px > 0)) return;
          if (cur) { cur.close = px; if (px > cur.high) cur.high = px; if (px < cur.low) cur.low = px; onLiveBar(Object.assign({}, cur)); }
          tick(px, cur ? (cur.close >= cur.open ? 1 : -1) : 1);
        },
      });
      offs.push(() => s.close()); return;
    }
    const D = window.BCChartData, sym = a.sym || a.chart; if (!D || !sym) return;
    offs.push(D.subscribeBars(sym, data && data.daily ? '1d' : '1h', (b) => { if (activeAsset() && onLiveBar(b)) tick(b.close, b.close >= b.open ? 1 : -1); }));
  }
  function tick(px, dir) {
    if (!(px > 0)) return; const prev = live.px; live.px = px; live.lastTick = Date.now(); live.dir = dir;
    const el = q('px'); if (el && prev != null && px !== prev) { el.classList.remove('is-up', 'is-down'); void el.offsetWidth; el.classList.add(px > prev ? 'is-up' : 'is-down'); }
    paintHead(); paintOpen(); positionCountdown();
  }
  function priceUnit(a) {
    if (a.points) return ctx.lang === 'vi' ? 'điểm' : 'pts';
    if (a.marketGroup === 'vn') return ctx.lang === 'vi' ? 'nghìn ₫' : 'k VND';
    if (a.marketGroup === 'us') return 'USD';
    if (a.cat === 'fx' && /^[A-Z]{6}$/.test(a.label)) return a.label.slice(3);
    return '';
  }
  function assetPrice(v) {
    if (!A?.catalog && !A?.points) return C.fmtUsdPrice(v);
    if (!Number.isFinite(v)) return '—';
    const digits = A.cat === 'fx' ? 5 : 2;
    return v.toLocaleString(ctx.lang === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: digits });
  }
  function paintHead() {
    const px = q('px'), chg = q('chg'); if (!px) return;
    px.textContent = assetPrice(live.px);
    q('unit').textContent = priceUnit(A);
    const lp = C.livePct(live.px, live.prev); chg.textContent = lp.text; chg.className = 'sig-chg is-' + lp.cls;
  }
  function paintChip() {
    const ch = q('chip'); if (!ch || !data) return; const k = C.REGIME_KEY[data.daily ? data.st.rd : data.st.rh] || 'neutral';
    ch.innerHTML = `${esc(nameOf(A))} ${data.daily ? 'D1' : '1H'} · ${esc(T.state)}: <b class="is-${k}">${esc(T[k === 'neutral' ? 'neutralS' : k])}</b>`;
  }
  function positionCountdown() {
    const cd = q('cd'); if (!cd || !series || !chart || !data) return;
    const fresh = (A.hl || A.spot) && chartInterval !== '1w' && Date.now() - live.lastTick < 60000;
    const y = live.px != null ? series.priceToCoordinate(live.px) : null;
    if (!fresh || y == null) { cd.hidden = true; return; }
    const ps = chart.priceScale('right').width();
    const tf = chartInterval; cd.hidden = false; cd.textContent = C.countdown(C.remainTo(C.TF_MS[tf], Date.now()), tf);
    cd.style.top = (y + 18) + 'px'; cd.style.right = '0px'; cd.style.minWidth = Math.max(40, ps - 4) + 'px';
    cd.classList.toggle('cd-dn', live.dir < 0);
  }

  // ---------- multi-TF card ----------
  function paintMtf(st) {
    const card = q('mtf'); if (!card) return;
    if (!st) { card.className = 'sig-mtf is-neutral'; q('mtfL').textContent = '—'; q('mtfD').textContent = A.server ? T.fut : ''; q('chips').innerHTML = ''; q('needle').setAttribute('transform', 'rotate(0 100 100)'); root.querySelectorAll('.sig-arc').forEach((a) => a.classList.remove('is-on')); return; }
    const codes = data && data.daily ? [st.rd, st.rw] : [st.rh, st.rf, st.rd], tfs = data && data.daily ? ['D1', 'W1'] : ['1H', '4H', '1D'];
    const cf = C.confluence2(codes), z = codes.length === 3 ? C.gaugeZone(codes) : ({ 1: 4, 3: 3, 2: 0, 4: 1 })[cf.rule] ?? 2;
    card.className = 'sig-mtf is-' + cf.k; q('mtfL').textContent = cfLabel(cf, codes.length); q('mtfD').textContent = T.cfD[cf.rule] || '';
    q('chips').innerHTML = codes.map((c, i) => `<span class="sig-chipx is-${C.REGIME_KEY[c] || 'neutral'}">${tfs[i]} ${c == null ? '·' : C.glyph(c)}</span>`).join('');
    q('needle').setAttribute('transform', C.needle(z)); root.querySelectorAll('.sig-arc').forEach((a, i) => a.classList.toggle('is-on', i === z));
  }

  // ---------- trade panel ----------
  let histOpen = false;
  function switchTab(p) {
    root.querySelectorAll('.sig-tab').forEach((t) => { const on = t.dataset.pane === p; t.classList.toggle('is-on', on); t.setAttribute('aria-selected', on); });
    root.querySelectorAll('[data-pane-b]').forEach((b) => { b.hidden = b.dataset.paneB !== p; });
  }
  function paintPanel() { paintOpen(); paintHist(); }
  function paintOpen() {
    const box = root && root.querySelector('[data-pane-b="pos"]'); if (!box) return; const st = data && data.st;
    const daily = data && data.daily, hasOpen = st && !st.stoppedAt && (daily ? st.n === 1 : st.n === 1 || st.n === 0) && st.ne != null;
    q('nOpen').textContent = hasOpen ? '(1)' : '';
    if (!hasOpen) { box.innerHTML = `<p class="sig-empty">${esc(st?.stoppedAt ? (ctx.lang === 'vi' ? 'Tín hiệu đã chạm SL' : 'The signal hit its stop') : T.noOpen)}</p>`; return; }
    const g = st.g, mark = live.px != null ? live.px : st.p, pn = C.openPnl(st.n, st.ne, mark, g.length ? g[g.length - 1].x : null);
    const cls = (v) => (v == null ? '' : v >= 0 ? 'is-up' : 'is-down');
    box.innerHTML = `<table class="sig-tbl"><thead><tr><th>${esc(T.side)}</th><th class="r">${esc(T.entry)}</th><th class="r">${esc(T.price)}</th><th class="r">${esc(T.stop)}</th><th class="r">${esc(T.pnlPct)}</th><th class="r">${esc(T.pnlR)}</th><th>${esc(T.opened)}</th><th>${esc(T.hold)}</th></tr></thead>
      <tbody><tr><td class="sig-side-${st.n === 1 ? 'long' : 'short'}">${st.n === 1 ? 'LONG' : 'SHORT'}</td><td class="r">${assetPrice(st.ne)}</td><td class="r" data-k="opx">${assetPrice(mark)}</td><td class="r">${assetPrice(daily ? (g.length ? g[g.length - 1].x : st.ns) : st.ns)}</td><td class="r ${cls(pn.pct)}">${pn.pctText}</td><td class="r ${cls(pn.r)}">${pn.rText}</td><td>${esc(daily ? C.fmtDay(st.nt) : C.fmtLocal(st.nt))}</td><td>${daily ? C.days(Date.now() - st.nt, ctx.lang) : C.duration(Date.now() - st.nt)}</td></tr></tbody></table>`;
  }
  function paintHist() {
    const box = root && root.querySelector('[data-pane-b="hist"]'); if (!box) return; const daily = data && data.daily; const h = data ? C.pairHistory(data.st.g).filter((r) => !daily || r.side === 1) : [];
    const tf = (ms) => esc(daily ? C.fmtDay(ms) : C.fmtLocal(ms)), dur = (ms) => (daily ? C.days(ms, ctx.lang) : C.duration(ms));
    q('nHist').textContent = data ? '(' + h.length + ')' : '';
    if (!h.length) { box.innerHTML = `<p class="sig-empty">${esc(T.noHist)}</p>`; return; }
    const rows = histOpen ? h : h.slice(0, C.HIST_VISIBLE); const cls = (v) => (v == null ? '' : v >= 0 ? 'is-up' : 'is-down');
    const times = candlesShown.map((bar) => bar.time);
    const label = ctx.lang !== 'vi' ? 'Show candle' : 'Xem nến';
    const dateCell = (ms) => {
      const time = markerDate(times, ms, VIEW_INTERVALS[chartInterval][0]);
      return time == null ? tf(ms) : `<button type="button" class="sig-jump" data-sig-time="${time}" title="${label}" aria-label="${label} ${tf(ms)}">${tf(ms)}</button>`;
    };
    box.innerHTML = `<table class="sig-tbl"><thead><tr><th>${esc(T.side)}</th><th>${esc(T.opened)}</th><th>${esc(T.closed)}</th><th class="r">${esc(T.entry)}</th><th class="r">${esc(T.exit)}</th><th class="r">${esc(T.pnlPct)}</th><th class="r">${esc(T.pnlR)}</th><th>${esc(T.hold)}</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="sig-side-${r.side === 1 ? 'long' : 'short'}">${r.side === 1 ? 'LONG' : 'SHORT'}</td><td>${dateCell(r.t0)}</td><td>${dateCell(r.t1)}</td><td class="r">${assetPrice(r.entry)}</td><td class="r">${assetPrice(r.exit)}</td><td class="r ${cls(r.pct)}">${C.signed(r.pct, 2, '%')}</td><td class="r ${cls(r.r)}">${r.r == null ? '—' : C.signed(r.r, 2, 'R')}</td><td>${dur(r.dur)}</td></tr>`).join('')}</tbody></table>
      ${h.length > C.HIST_VISIBLE ? `<button type="button" class="sig-more-h">${histOpen ? esc(T.collapse) : esc(T.more) + ' (' + (h.length - C.HIST_VISIBLE) + ')'}</button>` : ''}`;
  }
  let phBefore = null;
  function toggleHist() {
    histOpen = !histOpen; paintHist(); const wrap = root.querySelector('.sig-asset');
    if (ctx.isMobile()) return;
    if (histOpen) { phBefore = parseFloat(getComputedStyle(wrap).getPropertyValue('--sig-ph')) || 140; const tbl = root.querySelector('[data-pane-b="hist"] table'); const want = (tbl ? tbl.offsetHeight : 0) + 36 + 44 + 4; wrap.style.setProperty('--sig-ph', Math.min(innerHeight * 0.6, Math.max(phBefore, want)) + 'px'); }
    else if (phBefore != null) { wrap.style.setProperty('--sig-ph', phBefore + 'px'); phBefore = null; }
  }

  // ---------- resize handles (sidebar width, panel height), saved on mouse-up ----------
  function startResize(e) {
    if (ctx.isMobile()) return; e.preventDefault(); const h = e.currentTarget, kind = h.dataset.rs, wrap = root.querySelector('.sig-asset');
    const sb0 = parseFloat(getComputedStyle(wrap).getPropertyValue('--sig-sb')) || 320, ph0 = parseFloat(getComputedStyle(wrap).getPropertyValue('--sig-ph')) || 140, x0 = e.clientX, y0 = e.clientY;
    h.classList.add('is-drag'); document.body.style.cursor = kind === 'x' ? 'col-resize' : 'row-resize';
    const move = (ev) => { const r = C.layoutAfterDrag(sb0, ev.clientX - x0, ph0, ev.clientY - y0); if (kind === 'x') wrap.style.setProperty('--sig-sb', r.w + 'px'); else wrap.style.setProperty('--sig-ph', r.ph + 'px'); };
    const up = (ev) => { removeEventListener('mousemove', move); removeEventListener('mouseup', up); h.classList.remove('is-drag'); document.body.style.cursor = ''; const r = C.layoutAfterDrag(sb0, ev.clientX - x0, ph0, ev.clientY - y0); if (kind === 'x') ctx.store.set('layout-sidebar-w', r.w); else ctx.store.set('panel-h-px', r.ph); };
    addEventListener('mousemove', move); addEventListener('mouseup', up);
  }

  // ---------- sidebar cards ----------
  function startCards() {
    const a = A;
    every(() => { positionCountdown(); paintOpen(); }, 1000);
    scheduleBoundary();
    every(refreshLiveSignal, 10000);
    if (a.server) return paintOutlook(a); // VN30F1M: no live cards yet, the macro outlook line still applies
    if (a.daily) return startDailyCards(a);
    // large taker trades: live public trade streams (since page open)
    const venues = a.venues || (a.tradfi ? ['hl'] : ['binance_perp', 'binance_spot', 'bybit', 'okx', 'hl', 'coinbase_spot']);
    const sock = M.trades({ base: a.base || a.label, hl: a.hl, venues }, (t) => { if (t.usd >= C.WHALE_STEPS[0]) { whale.list.push(t); if (whale.list.length > 600) whale.list.splice(0, whale.list.length - 600); whale.dirty = true; } });
    offs.push(() => sock.close());
    const tapeKey = a.crypto ? a.base : { sp500: 'SPY', us100: 'QQQ', gold: 'GLD', silver: 'SLV', wti: 'USO' }[a.slug]; // collector keys (HIP-3 proxies under the ETF name)
    if (tapeKey) M.tapeHistory(tapeKey).then((rows) => {
      if (A !== a || !rows || !rows.length) return; const from = Date.now() - 86400000, first = whale.list.length ? whale.list[0].ts : Infinity;
      const old = rows.filter((t) => t.ts >= from && t.ts < first && t.usd >= C.WHALE_STEPS[0]);
      whale.list = old.concat(whale.list).slice(-3000); whale.dirty = true; const m = q('wsince'); if (m) m.textContent = T.since24;
    });
    every(() => { if (whale.dirty) { whale.dirty = false; renderWhale(); } }, 1000);
    loadMacro().then(paintMacro).catch(() => paintMacro(null)); paintOutlook(a);
    const liq = () => { if (!a.crypto || !a.base) { liqData = null; q('liqS').textContent = T.liqNone; q('liqR').textContent = ''; redrawLiq(); return; } M.oiRows(a.base).then((rows) => { if (A !== a) return; const m = C.liqModel(rows); liqData = m; paintLiq(); }).catch(() => { if (A === a) { q('liqS').textContent = T.liqErr; } }); };
    liq(); every(liq, 300000);
    const pos = () => M.positioning(a.base || a.label, a.hl).then((p) => { if (A === a) paintPos(p); }).catch(() => {});
    pos(); every(pos, 60000);
    const opt = () => { if (!a.opt) return paintOpt(null); M.serverGex(a.opt).then((s) => s || M.options(a.opt).then((o) => C.gexSnapshot(o.rows, o.spot, Date.now()))).then((s) => { if (A === a) paintOpt(s); }).catch(() => paintOpt(null)); };
    opt(); every(opt, 180000);
    const news = () => paintNews(); news(); every(news, 600000);
    let rz = 0; const onR = () => { clearTimeout(rz); rz = setTimeout(redrawLiq, 250); }; addEventListener('resize', onR); offs.push(() => removeEventListener('resize', onR));
  }
  function startDailyCards(a) {
    loadMacro().then(paintMacro).catch(() => paintMacro(null)); paintOutlook(a);
    const news = () => paintNews(); news(); every(news, 600000);
    if (a.spot) { const drv = () => M.spotDeriv(a.base).then((d) => { if (A === a) paintDeriv(d); }).catch(() => { if (A === a) paintDeriv(null); }); drv(); every(drv, 60000); }
    if (a.stock) paintLiqd(a);
  }
  // spot coin → its Binance USDT perp: funding (8 h), open interest, crowd and top-trader L/S; badge = crowd lean
  function paintDeriv(d) {
    const kv = q('drvKv'), b = q('drvB'); if (!kv) return;
    if (!d) { kv.innerHTML = `<p class="sig-empty">${esc(T.noDeriv)}</p>`; b.textContent = '—'; b.className = 'sig-tbadge is-flat'; return; }
    const pct = (v) => (v == null ? '—' : (v * 100).toFixed(4) + '%' + (v > 0 ? ' · ' + T.longPays : v < 0 ? ' · ' + T.shortPays : ''));
    kv.innerHTML = [[T.funding, pct(d.funding), d.funding > 0 ? 'is-up' : d.funding < 0 ? 'is-down' : ''], [T.oi, d.oiUsd != null ? C.fmtUsdShort(d.oiUsd) : '—', ''],
      [T.crowd, d.retail != null ? d.retail.toFixed(2) + ' · ' + T[C.ratioSide(d.retail)] : '—', ''], [T.whale, d.whale != null ? d.whale.toFixed(2) + ' · ' + T[C.ratioSide(d.whale)] : '—', '']]
      .map(([k, v, c]) => `<div class="sig-kvr"><span>${esc(k)}</span><b class="${c}">${esc(v)}</b></div>`).join('');
    const r = C.posLeans({ retail: d.retail, whale: d.whale }); b.textContent = r.verdict === 'long' ? T.cLong : r.verdict === 'short' ? T.cShort : T.neutral; b.className = 'sig-tbadge is-' + (r.verdict === 'long' ? 'up' : r.verdict === 'short' ? 'down' : 'flat');
  }
  // stocks: 20-session average traded value from the server row (VND for VN, USD for US)
  function paintLiqd(a) {
    const kv = q('lqKv'); if (!kv) return;
    const window = data?.bars1d.slice(-20) || [];
    const local = window.length === 20 && window.every((b) => b.close > 0 && b.volume > 0)
      ? window.reduce((sum, b) => sum + b.close * b.volume, 0) / window.length : null;
    const lq = local ?? data?.st.lq;
    // VN candles quote thousands of VND per share, so their turnover is in thousands of VND too.
    const v = !(lq > 0) ? '—' : a.stock === 'vn' ? C.fmtNum(lq / 1e6, 1) + ' ' + T.bnVnd : C.fmtUsdShort(lq);
    kv.innerHTML = `<div class="sig-kvr"><span>${esc(T.avgValue)}</span><b>${esc(v)}</b></div>`;
  }
  function renderWhale() {
    const thr = C.WHALE_STEPS[whale.thr]; const rows = whale.list.filter((t) => t.usd >= thr);
    q('wcnt').textContent = rows.length ? rows.length + ' ' + T.orders : '—';
    const last = rows.slice(-5).reverse(); const box = q('wrows');
    box.innerHTML = last.length ? last.map((t) => `<div class="sig-wrow"><span class="sig-wt">${C.fmtHMS(t.ts)}</span><span class="sig-venue">${esc(C.venueLabel(t.venue))}</span><span class="${t.side === 'buy' ? 'is-up' : 'is-down'}">${t.side === 'buy' ? '▲' : '▼'}</span><b class="r ${t.side === 'buy' ? 'is-up' : 'is-down'}">${C.fmtUsdShort(t.usd)}</b></div>`).join('') : `<p class="sig-empty">${esc(T.noTrades)}</p>`;
  }
  // macro outlook line for this asset (/data/analysis/outlook/<key>.json, server/lib/hubdata/outlook.mjs; full card in Phân tích → Vĩ mô)
  const OL_PAGE = { vn: 'vn30', us: 'us500', gold: 'gold', oil: 'wti', crypto: 'crypto', usd: 'usd' };
  const olKey = (a) => (a.crypto || a.spot ? 'crypto' : a.stock === 'vn' || a.stock === 'us' ? a.stock : { gold: 'gold', silver: 'gold', wti: 'oil', vn30f1m: 'vn', sp500: 'us', us100: 'us' }[a.slug] || null);
  function paintOutlook(a) {
    const el = q('ol'), k = olKey(a); if (!el || !k) return;
    fetch('/data/analysis/outlook/' + k + '.json', { headers: { accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((o) => {
      if (A !== a || !o || !o.verdict || !el.isConnected) return;
      const en = ctx.lang !== 'vi', lg = en ? 'en' : 'vi', tone = o.verdict.key === 'pos' ? 'up' : o.verdict.key === 'neg' ? 'down' : 'flat';
      const d = new Date(Date.parse(o.updated) + 7 * 3600000), p2 = (n) => String(n).padStart(2, '0');
      el.innerHTML = `${en ? 'Macro outlook' : 'Nhận định vĩ mô'}: <b class="is-${tone}">${esc(o.verdict[lg])}</b> ${esc(o.horizon[lg])} · ${en ? 'state' : 'trạng thái'} ${esc(o.state[lg])} · ${en ? 'confidence' : 'độ tự tin'} ${o.confidence}% · ${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}<br><span>${esc(o.headline[lg])}</span>`;
      el.hidden = false;
    });
  }
  function paintMacro(r) { const b = q('macro'); if (!b) return; const m = r ? C.macroBadge(r.state, r.confidence, ctx.lang) : { text: '—', cls: 'flat' }; b.textContent = m.text; b.className = 'sig-badge is-' + m.cls; }
  function paintLiq() {
    if (!liqData) return; const bins = C.rescaleBins(liqData.bins, liqData.price, live.px); const s = C.liqSummary(bins);
    q('liqR').textContent = s.head; q('liqR').className = 'sig-ratio is-' + s.cls;
    q('liqS').textContent = `${s.shortHeavy ? 'Short' : 'Long'} ${T.heavier} — Σshort ${C.fmtUsdShort(s.sumShort)} · Σlong ${C.fmtUsdShort(s.sumLong)}`;
    redrawLiq();
  }
  function redrawLiq() {
    const cv = root && q('liqC'); if (!cv) return; const dpr = window.devicePixelRatio || 1, W = cv.clientWidth || 280, H = 95;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    if (!liqData || !liqData.bins.length) return;
    const c = themeColors(), bins = C.rescaleBins(liqData.bins, liqData.price, live.px), price = live.px || liqData.price;
    const lo = bins[0].p, hi = bins[bins.length - 1].p, X = (p) => ((p - lo) / ((hi - lo) || 1)) * (W - 8) + 4;
    const maxBar = Math.max(...bins.map((b) => Math.max(b.long, b.short))) || 1, bw = Math.max(1, (W - 8) / bins.length * 0.8);
    bins.forEach((b) => { const x = X(b.p); g.fillStyle = rgba(c.down, 0.55); g.fillRect(x - bw / 2, H - 14 - b.long / maxBar * H * 0.65, bw, b.long / maxBar * H * 0.65); g.fillStyle = rgba(c.up, 0.55); g.fillRect(x - bw / 2, H - 14 - b.short / maxBar * H * 0.65, bw, b.short / maxBar * H * 0.65); });
    // cumulative lines: longs walking left from price, shorts walking right
    const below = bins.filter((b) => b.p <= price).reverse(), above = bins.filter((b) => b.p > price);
    const tl = below.reduce((s, b) => s + b.long, 0), ts = above.reduce((s, b) => s + b.short, 0), mx = Math.max(tl, ts) || 1;
    const line = (arr, key, col) => { let acc = 0; g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(price), H - 14); arr.forEach((b) => { acc += b[key]; g.lineTo(X(b.p), H - 14 - acc / mx * (H - 14) * 0.95); }); g.stroke(); };
    line(below, 'long', c.down); line(above, 'short', c.up);
    g.setLineDash([3, 3]); g.strokeStyle = c.accent; g.beginPath(); g.moveTo(X(price), 0); g.lineTo(X(price), H - 12); g.stroke(); g.setLineDash([]);
    g.fillStyle = c.text; g.font = '10px Inter, system-ui, sans-serif'; g.textBaseline = 'bottom';
    g.textAlign = 'left'; g.fillText(C.liqPriceLabel(lo), 2, H); g.textAlign = 'right'; g.fillText(C.liqPriceLabel(hi), W - 2, H);
    g.textAlign = 'center'; g.textBaseline = 'top'; g.fillText(C.liqPriceLabel(price), C.clamp(X(price), 22, W - 22), 1);
  }
  function paintPos(p) {
    const kv = q('posKv'); if (!kv) return;
    const side = (v) => { const s = C.ratioSide(v); return s ? T[s] : ''; };
    const cls = (v, hiGood) => (v == null ? '' : v > 1.05 ? (hiGood ? 'is-up' : 'is-down') : v < 0.95 ? (hiGood ? 'is-down' : 'is-up') : '');
    const fv = p.fng ? p.fng.value : null;
    kv.innerHTML = [
      [T.crowd, p.retail != null ? `${p.retail.toFixed(2)} · ${side(p.retail)}` : '—', cls(p.retail, false)],
      [T.whale, p.whale != null ? `${p.whale.toFixed(2)} · ${side(p.whale)}` : '—', cls(p.whale, true)],
      [T.cot, p.cot ? `${C.fmtNum(p.cot.index, 0)} · ${(T.cotSt && T.cotSt[p.cot.state]) || p.cot.state}` : `— (${T.serverNeeded})`, p.cot ? (p.cot.lean > 0 ? 'is-up' : p.cot.lean < 0 ? 'is-down' : '') : ''],
      [T.fng, fv != null ? `${fv} · ${(T.fngK && T.fngK[p.fng.k]) || p.fng.cls}` : '—', fv == null ? '' : fv >= 55 ? 'is-up' : fv <= 45 ? 'is-down' : ''],
    ].map(([k, v, c]) => `<div class="sig-kvr"><span>${esc(k)}</span><b class="${c}">${esc(v)}</b></div>`).join('');
    if (p.cot) { const row = kv.children[2]; if (row) row.title = `CFTC ${p.cot.date} · ${T.cotIdx} ${p.cot.index} · z ${p.cot.z} · net ${C.fmtNum(p.cot.net, 0)}`; }
    const r = C.posLeans({ retail: p.retail, whale: p.whale, cot_lean: p.cot ? p.cot.lean : null, fng: fv }); const b = q('posB');
    b.textContent = r.verdict === 'long' ? T.cLong : r.verdict === 'short' ? T.cShort : T.neutral; b.className = 'sig-tbadge is-' + (r.verdict === 'long' ? 'up' : r.verdict === 'short' ? 'down' : 'flat');
  }
  function paintOpt(s) {
    const kv = q('optKv'), b = q('optB'); if (!kv) return;
    if (!s) { kv.innerHTML = `<p class="sig-empty">${esc(A.opt ? T.loading : T.optNone)}</p>`; b.textContent = '—'; b.className = 'sig-tbadge is-flat'; return; }
    const lv = C.optLevels(s.spot, s.levels), px = live.px || s.spot;
    b.textContent = s.signal || (s.net_gex < 0 ? 'NEG_GEX' : 'POS_GEX'); b.className = 'sig-tbadge is-' + ((s.net_gex < 0 || s.regime === 'negative') ? 'down' : 'up');
    kv.innerHTML = [
      [T.netGex, C.fmtUsdShort(s.net_gex), s.net_gex < 0 ? 'is-down' : 'is-up'],
      [T.flip, s.gamma_flip ? `${C.fmtNum(s.gamma_flip, 0)} · ${px >= s.gamma_flip ? T.above : T.below}` : '—', 'is-flip'],
      [T.maxPain, s.max_pain ? C.fmtNum(s.max_pain, 2) : '—', 'is-pain'],
      [T.res, lv.resistance ? C.fmtNum(lv.resistance, 2) : '—', 'is-up'],
      [T.sup, lv.support ? C.fmtNum(lv.support, 2) : '—', 'is-down'],
    ].map(([k, v, c]) => `<div class="sig-kvr"><span>${esc(k)}</span><b class="${c}">${esc(v)}</b></div>`).join('');
  }
  function paintNews() {
    const box = q('news'); if (!box) return; const N = ctx.data && ctx.data.news;
    const src = N && typeof N.forSymbol === 'function' ? N.forSymbol(A.label, { limit: 5, lang: ctx.lang }) : feedFor(A);
    Promise.resolve(src).then((items) => {
      if (items === null) { box.innerHTML = `<p class="sig-empty">${esc(T.newsNone)}</p>`; return; }
      if (!items || !items.length) { box.innerHTML = `<p class="sig-empty">${esc(T.noNews)}</p>`; return; }
      box.innerHTML = items.slice(0, 5).map((n) => { const d = new Date(n.ts || n.time || Date.now()); return `<div class="sig-nrow"><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a><span>${esc(n.source || '')} · ${esc(d.toLocaleString(ctx.lang !== 'vi' ? 'en-GB' : 'vi-VN', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }))}</span></div>`; }).join('');
    }).catch(() => { box.innerHTML = `<p class="sig-empty">${esc(T.newsErr)}</p>`; });
  }

  // per-asset headlines from our RSS aggregator (server/integrations/hub-news.mjs): title match on the asset's aliases,
  // newest first, 7 days. null = the feed file is missing (server not enabled).
  // \b only around ASCII words (JS \b ignores Vietnamese letters, so Vietnamese aliases use plain substrings)
  const NEWS_ALIAS = { btc: /\b(bitcoin|btc)\b/i, eth: /\b(ethereum|ether|eth)\b/i, sol: /\b(solana|sol)\b/i, hype: /\bhyperliquid\b|\bhype\b/i,
    gold: /\bgold\b|giá vàng|\bvàng\b/i, silver: /\bsilver\b|giá bạc/i, wti: /\b(oil|crude|opec|wti|brent)\b|giá dầu|dầu thô/i, sp500: /s&p|wall street|\bstocks?\b|\bdow jones\b|chứng khoán mỹ/i,
    us100: /nasdaq|\btech stocks?\b|\bnvidia\b|\bmicrosoft\b/i, jp225: /nikkei|\bjapan\b|\bboj\b|\byen\b|nhật bản/i, vn30f1m: /vn-?index|vn30|chứng khoán|cổ phiếu/i };
  let NEWS = null;
  function feedFor(a) {
    if (!NEWS || Date.now() - NEWS.at > 600000) NEWS = { at: Date.now(), p: fetch('/data/news/feed.json', { headers: { accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null)).catch(() => null) };
    const re = NEWS_ALIAS[a.slug] || (a.base ? new RegExp('\\b' + a.base.replace(/[^A-Za-z0-9]/g, '') + '\\b', 'i') : null);
    return NEWS.p.then((j) => { if (!j) return null; const from = Date.now() / 1000 - 7 * 86400; return (j.items || []).filter((n) => re && re.test(n.title) && (n.ts > 1e12 ? n.ts / 1000 : n.ts) >= from).sort((x, y) => y.ts - x.ts).slice(0, 5).map((n) => Object.assign({}, n, { ts: n.ts > 1e12 ? n.ts : n.ts * 1000 })); });
  }

  // ---------- risk note modal ----------
  function riskModal() { let offKey = null;
    closeOverlays(); const m = document.createElement('div'); m.className = 'sig-modal'; if (ctx.theme && ctx.theme() === 'light') m.classList.add('is-light');
    m.innerHTML = `<div class="sig-modal-bg" data-x="1"></div><div class="sig-modal-card" role="dialog" aria-modal="true" aria-labelledby="sig-risk-t"><header>${ICON.warn}<h3 id="sig-risk-t">${esc(T.riskT)}</h3><button type="button" data-x="1" aria-label="${esc(T.close)}">×</button></header><div class="sig-modal-body">${T.riskBody}</div></div>`;
    document.body.appendChild(m); const close = () => { m.remove(); (offKey && offKey()); };
    const key = (e) => { if (e.key === 'Escape') close(); };
    m.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) close(); }); offKey = keyOn(key); offs.push(close);
    m.querySelector('header button').focus();
  }

  // ================================================================== board
  // Perp table: the server bundle (11 rows) as before. Spot / VN / US tables (≈ 450 / 1 550 / 2 700 rows): one page of
  // 50 at a time from the list API (/api/hub/list/signal-<kind>, server/lib/hub-lists.mjs: search, sort and paging on the
  // server, a few KB per page instead of MBs per file); the next page is prefetched when the browser is idle and loaded
  // when the table is scrolled to its end ("load more" button too); BCHub.vrows keeps only the visible rows in the DOM.
  // When the API is unreachable a table falls back to its static file (/data/hub/signals/*.json) and the client-side
  // sort / search below, as before.
  const SPARK_KEY = 'spark-range-v2';
  const PAGE = 50, LISTS = ['spot', 'vn', 'us'];
  const SORT_KEYS = ['sym', 'side', 'price', 'entry', 'stop', 'pnl', 'lastr', 'rd', 'rw', 'label']; // daily tables, by column
  const PAGES = new Map(); // url -> {at, p}: list pages shared by every render and tab switch (5 min)
  const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 300));
  let board = null;
  const VR = {}; // table -> {tbody, rows, wl, v}
  function getPage(url, signal) {
    const hit = PAGES.get(url);
    if (hit && Date.now() - hit.at < 300000) return hit.p;
    const p = fetch(url, { headers: { accept: 'application/json' }, signal }).then((r) => { if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return r.json(); }).then((j) => j.data);
    PAGES.set(url, { at: Date.now(), p }); p.catch(() => { const h = PAGES.get(url); if (h && h.p === p) PAGES.delete(url); });
    if (PAGES.size > 200) PAGES.delete(PAGES.keys().next().value);
    return p;
  }
  function listUrl(tb, page) {
    const sp = new URLSearchParams({ page: String(page), size: String(PAGE), range: board.range });
    const s = board.sort[tb]; if (s && SORT_KEYS[s.col]) { sp.set('sort', SORT_KEYS[s.col]); sp.set('dir', s.dir === 1 ? 'asc' : 'desc'); }
    if (board.q) sp.set('q', board.q.slice(0, 64));
    return '/api/hub/list/signal-' + tb + '?' + sp;
  }
  // API row [sym, name, n, price, entry, stop, x, lastR, rd, rw, spark] -> the board's {a, px, st} (st.gx / st.lr stand in
  // for the signal history the full file carries)
  function apiRow(tb, c) {
    const s = c[0], nm = c[1];
    if (tb !== 'spot') STOCK_NAMES[tb][s] = nm;
    const a = tb === 'spot' ? spotAsset('s:' + s.toLowerCase()) : { slug: tb[0] + ':' + s.toLowerCase(), label: s, name: nm, cat: tb, chart: (tb === 'vn' ? 'VN:' : 'US:') + s, stock: true };
    return { a, px: c[3], st: { n: c[2], p: c[3], ne: c[4], ns: c[5], gx: c[6], lr: c[7], rd: c[8], rw: c[9], sp: { [board.range]: c[10] || [] } } };
  }
  function resetList(tb) {
    const L = board.lists[tb]; if (L && L.ac) L.ac.abort();
    board.lists[tb] = { mode: L ? L.mode : 'api', rows: [], total: null, next: 1, busy: false, ac: null };
  }
  async function loadPage(tb) {
    const L = board && board.lists[tb];
    if (!L || L.mode !== 'api' || L.busy || (L.total != null && L.rows.length >= L.total)) return;
    const page = L.next; L.busy = true; L.ac = typeof AbortController === 'function' ? new AbortController() : null;
    try {
      const d = await getPage(listUrl(tb, page), L.ac && L.ac.signal);
      if (!board || board.lists[tb] !== L) return;
      L.rows = L.rows.concat(d.rows.map((c) => apiRow(tb, c))); L.total = d.total; L.all = d.all; L.next = page + 1; L.busy = false; L.ac = null;
      paintTable(tb, page > 1 ? d.rows.length : 0);
      if (L.rows.length < L.total) idle(() => { if (board && board.lists[tb] === L && !L.busy && L.rows.length < L.total) getPage(listUrl(tb, L.next)).catch(() => {}); });
    } catch (e) {
      if (!board || board.lists[tb] !== L) return;
      L.busy = false; L.ac = null;
      if (e && e.name === 'AbortError') return;
      if (page === 1 && !L.rows.length) { L.mode = 'file'; if (tb === 'spot') loadSpotBoard(); else loadStockBoard(tb); } else { L.err = true; paintTable(tb); }
    }
  }
  // search / sort / range changed: every API table restarts at page 1 (the old rows stay on screen until it arrives)
  function requery(only) { LISTS.forEach((tb) => { if (only && only !== tb) return; if (board.lists[tb].mode === 'api') { resetList(tb); loadPage(tb); } else paintTable(tb); }); }
  function renderBoard() {
    A = null; const range = ctx.store.get(SPARK_KEY, '7');
    board = { range, expand: SS.get('bc_hub_signal_expand', {}), sort: SS.get('bc_hub_signal_sort', {}), q: '', rows: { coin: [], spot: [], vn: [], us: [] }, lists: {} };
    LISTS.forEach(resetList);
    const head = (cols, tb) => `<thead><tr>${cols.map((c, i) => c === 'spark' ? `<th class="sig-th-spark"><select data-range aria-label="range">${[['7', '7D'], ['30', '30D'], ['365', '1Y']].map(([v, l]) => `<option value="${v}"${v === range ? ' selected' : ''}>${l}</option>`).join('')}</select></th>` : `<th data-col="${i}" data-tb="${tb}" class="${i >= 2 && i <= 6 ? 'r' : ''}">${esc(c)}</th>`).join('')}</tr></thead>`;
    const coinCols = [T.sym, T.state, T.price, T.entry, T.stop, T.unreal, T.prevR, '1H', '4H', '1D', T.label, 'spark'];
    const spotCols = [T.sym, T.state, T.price, T.entry, T.stop, T.unreal, T.prevLongR, 'D1', 'W1', T.label, 'spark'];
    const sec = (tb, title) => `<section class="sig-bsec" data-sec="${tb}"><h3>${esc(title)}</h3><div class="sig-tw"><table class="sig-btbl" data-tbl="${tb}">${head(spotCols, tb)}<tbody><tr><td colspan="11" class="sig-empty">${esc(T.loading)}</td></tr></tbody></table></div><button type="button" class="sig-showmore sig-loadmore" data-load="${tb}" hidden></button><button type="button" class="sig-showmore" data-more="${tb}" hidden></button></section>`;
    root.innerHTML = `<div class="sig-root sig-board">
  <header class="sig-bhead"><div><h2>${esc(T.bTitle)}</h2><p>${esc(T.bSub)}</p></div>
    <nav class="sig-blinks"><button type="button" data-bl="alerts">${ICON.bell}<span>${esc(T.bAlerts)}</span></button><button type="button" data-bl="tape">${ICON.tape}<span>${esc(T.bTape)}</span></button><button type="button" data-bl="radar">${ICON.radar}<span>${esc(T.bRadar)}</span></button><button type="button" data-bl="struct">${ICON.layers}<span>${esc(T.bStruct)}</span></button></nav></header>
  <div class="sig-bbody" data-k="bbody">
    <button type="button" class="sig-risklink" data-act="risk">${esc(T.bRisk)}</button>
    <div class="sig-board-search"><label class="sig-search">${ICON.search}<input type="search" data-k="bq" placeholder="${esc(T.search)}" aria-label="${esc(T.search)}"></label><button type="button" class="sig-out" data-act="switch" aria-haspopup="dialog">${ICON.search}${esc(T.selectSymbol)}</button></div>
    <section class="sig-bsec" data-sec="coin"><h3>${esc(T.secCoin)}</h3><div class="sig-tw"><table class="sig-btbl" data-tbl="coin">${head(coinCols, 'coin')}<tbody></tbody></table></div><button type="button" class="sig-showmore" data-more="coin" hidden></button></section>
    ${sec('vn', T.secVn)}
    ${sec('spot', T.secSpot)}
    ${sec('us', T.secUs)}
    <section class="sig-bsec" data-sec="soon"><h3>${esc(T.secSoon)}</h3><p class="sig-pending">${esc(T.soon)}</p></section>
  </div>
  <footer class="sig-foot">${T.foot}</footer>
</div>`;
    const bb = q('bbody');
    root.addEventListener('click', onBoardClick, true);
    root.querySelectorAll('[data-range]').forEach((s) => s.addEventListener('change', () => { board.range = s.value; ctx.store.set(SPARK_KEY, s.value); root.querySelectorAll('[data-range]').forEach((x) => { x.value = s.value; }); paintTable('coin'); requery(); }));
    // search: the perp table filters at once, the server tables 150 ms after the last keystroke (stale requests aborted)
    let qT = 0;
    q('bq').addEventListener('input', (e) => { board.q = e.target.value.trim().toLowerCase(); paintTable('coin'); clearTimeout(qT); qT = setTimeout(() => { if (board) requery(); }, 150); });
    let sT = 0; bb.addEventListener('scroll', () => { clearTimeout(sT); sT = setTimeout(() => SS.set('bc_hub_signal_scroll', bb.scrollTop), 200); }, { passive: true });
    board.rows.coin = PERPS.map((a) => ({ a, st: null, err: a.server }));
    paintTable('coin'); loadBoard(); LISTS.forEach((tb) => loadPage(tb));
    // refresh after each 15-min boundary; the server bundle is rebuilt at boundary + ~20 s
    const now = Date.now(); later(function tickB() { loadBoard(true); later(tickB, 900000); }, Math.ceil((now + 1) / 900000) * 900000 + 60000 - now);
    later(() => { bb.scrollTop = SS.get('bc_hub_signal_scroll', 0); }, 50);
  }
  async function loadBoard(force) {
    const current = board; const rows = current.rows.coin; let i = 0;
    // server bundle first (same engine on the same public candles, built every 15 min): instant board; any row it lacks
    // (missing file, stale row) is computed in the browser as before
    const bundle = await M.srv('signals/bundle.json', 16 * 60000, force ? 1 : 30000); if (board !== current) return;
    const v2 = bundle && bundle.engine === ENGINE_V2;
    rows.forEach((r) => { const st = bundle && bundle.coins && bundle.coins[r.a.slug]; r.srv = !!(st && !st.stale && (v2 || r.a.server)); if (r.srv) { r.st = st; r.err = false; } });
    if (bundle) paintTable('coin');
    const work = async () => { while (board === current && i < rows.length) { const r = rows[i++]; if (r.a.server || r.srv) continue; try { const d = await loadAsset(r.a, force, true); r.st = d.st; r.err = false; } catch (e) { r.err = true; if (board === current && !current.loaded) later(() => { if (board === current) loadBoard(); }, 6000); } if (board === current) paintTable('coin'); } };
    await Promise.all([work(), work(), work()]); if (board !== current) return; current.loaded = true;
    if (!board.live) {
      board.live = true; const byCoin = new Map(rows.filter((r) => r.a.hl).map((r) => [r.a.hl, r])); let pend = new Set(), raf = 0;
      // Hyperliquid trades for every perp row (same feed as the numbers); repaint at most once per frame
      const s = M.hlLive([...byCoin.keys()], { onTrade: (coin, px) => { const r = byCoin.get(coin); if (!r || !r.st || !(px > 0)) return; const prev = r.live; r.live = px; r.flash = prev == null || px === prev ? r.flash : px > prev ? 'is-up' : 'is-down'; pend.add(r); if (!raf) raf = requestAnimationFrame(() => { raf = 0; const p = pend; pend = new Set(); p.forEach(paintRowLive); }); } });
      offs.push(() => { s.close(); if (raf) cancelAnimationFrame(raf); });
    }
  }
  function tbodyMsg(tb, html) { if (VR[tb]) { VR[tb].v.destroy(); delete VR[tb]; } const t = root.querySelector(`[data-tbl="${tb}"] tbody`); if (t) t.innerHTML = html; }
  // fallback (list API unreachable): the whole spot file + Binance tickers, rows the file lacks computed in the browser
  async function loadSpotBoard() {
    try {
      const [tk, sp] = await Promise.all([M.spotTickers().catch((e) => e), M.srv('signals/spot.json', 3 * 3600000, 600000)]); if (!board || A) return;
      const srvSt = (base) => (sp && sp.engine === ENGINE_V2 && sp.rows && sp.rows[base]) || null;
      let list;
      if (sp && sp.engine === ENGINE_V2 && Array.isArray(sp.order) && sp.order.length) list = sp.order.map((b) => [b, srvSt(b).p]);
      else if (Array.isArray(tk)) list = C.spotUniverse(tk).map((b) => [b, +(tk.find((t) => t.symbol === b + 'USDT') || {}).lastPrice]);
      else throw tk;
      board.rows.spot = list.map(([base, px]) => ({ a: spotAsset('s:' + base.toLowerCase()), px, st: srvSt(base) }));
      paintTable('spot');
    } catch (e) { tbodyMsg('spot', `<tr><td colspan="11" class="sig-empty">—</td></tr>`); }
  }
  // fallback for VN / US stocks (D1/W1, computed daily by the server: signals/vn.json, us.json); a row opens the symbol
  // in the Chart tab (VN:HPG / US:AAPL through the /api/market relay)
  async function loadStockBoard(kind) {
    const j = await M.srv('signals/' + kind + '.json', 4 * 86400000, 600000); if (!board || A) return;
    if (!j || !Array.isArray(j.order) || !j.order.length) { tbodyMsg(kind, `<tr><td colspan="11" class="sig-empty">${esc(T.pending)}</td></tr>`); return; }
    board.rows[kind] = j.order.map((sym) => { const st = j.rows[sym]; STOCK_NAMES[kind][sym] = st.nm || sym; return { a: { slug: kind[0] + ':' + sym.toLowerCase(), label: sym, name: st.nm || sym, cat: kind, chart: (kind === 'vn' ? 'VN:' : 'US:') + sym, stock: true }, px: st.p, st }; });
    paintTable(kind);
  }
  let spotBusy = false;
  async function fillSpotRows() {
    if (spotBusy || !board) return; spotBusy = true;
    try {
      for (;;) {
        const vis = visibleRows('spot').filter((r) => !r.st && !r.err && !r.pending); if (!vis.length) break;
        await Promise.all(vis.slice(0, 3).map(async (r) => { r.pending = true; try { r.st = await loadSpotRow(r.a.base); } catch (e) { r.err = true; } r.pending = false; }));
        if (!board || A) break; paintTable('spot');
      }
    } finally { spotBusy = false; }
  }
  const apiMode = (tb) => !!(board.lists[tb] && board.lists[tb].mode === 'api');
  function haystack(r) { return (r.a.label + ' ' + nameOf(r.a) + ' ' + r.a.slug).toLowerCase(); }
  function visibleRows(tb) {
    if (apiMode(tb)) { const L = board.lists[tb]; return board.q || board.expand[tb] ? L.rows : L.rows.slice(0, 5); }
    let rows = board.rows[tb].slice();
    const s = board.sort[tb]; if (s) rows = C.sortRows(rows.map((r) => ({ r, v: C.sortValue(cellText(tb, r, s.col)) })), s.dir).map((x) => x.r);
    if (board.q) return rows.filter((r) => haystack(r).includes(board.q));
    return board.expand[tb] ? rows : rows.slice(0, 5);
  }
  function rowCalc(tb, r) {
    const st = r.st; if (!st) return null; const px = r.live != null ? r.live : (st.p != null ? st.p : r.px);
    const g = st.g || [], x = 'gx' in st ? st.gx : g.length ? g[g.length - 1].x : null;
    if (tb === 'coin') { const pn = C.openPnl(st.n, st.ne, px, x); return { px, side: st.n === 1 ? 'LONG' : st.n === 0 ? 'SHORT' : 'FLAT', entry: st.ne, stop: st.ns, unreal: st.n === 1 || st.n === 0 ? `${pn.pctText} (${pn.rText})` : '—', pct: pn.pct, lastR: C.lastR(g) }; }
    const long = st.n === 1, pn = long ? C.openPnl(1, st.ne, px, x) : null;
    let lr = 'lr' in st ? st.lr : null; if (!('lr' in st)) for (let i = g.length - 2; i >= 0; i--) if (g[i].s === 1) { lr = C.lastR([g[i], g[i + 1]]); break; }
    return { px, side: long ? 'LONG' : 'FLAT', entry: long ? st.ne : null, stop: long ? st.ns : null, unreal: long ? `${pn.pctText} (${pn.rText})` : '—', pct: pn ? pn.pct : null, lastR: lr };
  }
  const cfOf = (tb, st) => (tb === 'coin' ? C.confluence2([st.rh, st.rf, st.rd]) : C.confluence2([st.rd, st.rw]));
  const d1w1Label = (st) => cfLabel(C.confluence2([st.rd, st.rw]), 2);
  function cellText(tb, r, col) {
    const k = rowCalc(tb, r), st = r.st; const fmtP = tb === 'coin' ? C.boardPrice : C.rowPrice;
    switch (col) {
      case 0: return r.a.label; case 1: return k ? k.side : ''; case 2: return k ? fmtP(k.px) : (r.px ? fmtP(r.px) : '');
      case 3: return k && k.entry != null ? fmtP(k.entry) : ''; case 4: return k && k.stop != null ? fmtP(k.stop) : ''; case 5: return k && k.unreal !== '—' ? k.unreal : '';
      case 6: return k && k.lastR != null ? C.signed(k.lastR, 2, 'R') : '';
      default: if (!st) return '';
        if (tb === 'coin') { if (col === 7) return String(st.rh); if (col === 8) return String(st.rf); if (col === 9) return String(st.rd); if (col === 10) return cfLabel(cfOf(tb, st), 3); }
        else { if (col === 7) return String(st.rd); if (col === 8) return String(st.rw); if (col === 9) return d1w1Label(st); }
        return '';
    }
  }
  function rowHtml(tb, r, wl) {
    const k = rowCalc(tb, r), st = r.st, a = r.a, star = wl.has(a.slug) ? '★' : '☆';
    const fmtP = tb === 'coin' ? C.boardPrice : C.rowPrice, empty = a.server ? `<span class="sig-dim" title="${esc(T.pending)}">—</span>` : r.err ? '—' : `<span class="sig-dim">${esc(T.calc)}</span>`;
    const g = (c) => `<span class="sig-g is-${C.REGIME_KEY[c] || 'neutral'}">${c == null ? '·' : C.boardGlyph(c)}</span>`;
    const sp = st && st.sp ? C.spark(st.sp[board.range] || []) : null;
    const cf = st ? cfOf(tb, st) : null, lbl = cf ? cfLabel(cf, tb === 'coin' ? 3 : 2) : '';
    const lk = cf ? cf.k : 'neutral';
    const cells = tb === 'coin' && st ? [g(st.rh), g(st.rf), g(st.rd)] : tb !== 'coin' && st ? [g(st.rd), g(st.rw)] : (tb === 'coin' ? ['', '', ''] : ['', '']);
    return `<tr data-row="${esc(a.slug)}" tabindex="0"><td class="sig-tsym">${star ? `<button type="button" class="sig-star" data-star="${esc(a.slug)}" aria-label="${esc(T.star)}" aria-pressed="${star === '★'}">${star}</button>` : ''}<span><b>${esc(a.label)}</b><small>${esc(nameOf(a))}</small></span></td>
      <td>${k ? `<span class="sig-sbadge is-${k.side.toLowerCase()}">${k.side}</span>` : empty}</td>
      <td class="r" data-cell="px"><span class="sig-pxc">${k ? fmtP(k.px) : r.px ? fmtP(r.px) : '—'}</span></td><td class="r">${k && k.entry != null ? fmtP(k.entry) : '—'}</td><td class="r">${k && k.stop != null ? fmtP(k.stop) : '—'}</td>
      <td class="r ${k && k.pct != null ? (k.pct >= 0 ? 'is-up' : 'is-down') : ''}" data-cell="un">${k ? k.unreal : '—'}</td><td class="r ${k && k.lastR != null ? (k.lastR >= 0 ? 'is-up' : 'is-down') : ''}">${k && k.lastR != null ? C.signed(k.lastR, 2, 'R') : '—'}</td>
      ${cells.map((c) => `<td class="c">${c || '—'}</td>`).join('')}<td class="sig-lbl is-${lk}">${lbl ? '● ' + esc(lbl.toUpperCase()) : '—'}</td>
      <td class="sig-spk">${sp && sp.points ? `<svg width="72" height="24" viewBox="0 0 72 24" aria-hidden="true"><polyline points="${sp.points}" class="${sp.up ? 'is-up' : 'is-down'}"/></svg>` : ''}</td></tr>`;
  }
  // one table: rows through BCHub.vrows (only the visible part of long bodies is in the DOM)
  function paintTable(tb, appended) {
    if (!board || A) return;
    const t = root.querySelector(`[data-tbl="${tb}"]`); if (!t) return;
    const api = apiMode(tb), L = board.lists[tb];
    const total = api ? L.total : board.rows[tb].length;
    if (api ? total == null : !total) return; // still loading: keep the "Loading…" row
    const tbody = t.querySelector('tbody'); let V = VR[tb];
    if (!V || V.tbody !== tbody) {
      if (V) V.v.destroy();
      V = VR[tb] = { tbody, rows: [], wl: null };
      const html = (i) => rowHtml(tb, V.rows[i], V.wl);
      V.v = window.BCHub && window.BCHub.vrows ? window.BCHub.vrows(tbody, { cols: tb === 'coin' ? 12 : 11, rowH: 46, threshold: 50, html, onEnd: () => { if (board && apiMode(tb) && (board.expand[tb] || board.q)) loadPage(tb); } })
        : { update: (n) => { let h = ''; for (let i = 0; i < n; i++) h += html(i); tbody.innerHTML = h; }, destroy() {} };
    }
    V.rows = visibleRows(tb); V.wl = new Set(wlLoad());
    if (appended && V.v.append && V.shown === V.rows.length - appended) V.v.append(V.rows.length); else V.v.update(V.rows.length); // a next page only adds rows
    V.shown = V.rows.length;
    const s = board.sort[tb]; t.querySelectorAll('th[data-col]').forEach((th) => { th.classList.toggle('is-asc', !!s && +th.dataset.col === s.col && s.dir === 1); th.classList.toggle('is-desc', !!s && +th.dataset.col === s.col && s.dir === -1); });
    const btn = root.querySelector(`[data-more="${tb}"]`); const n = (api ? (board.q ? 0 : L.all || total) : total) - 5;
    btn.hidden = !!board.q || n <= 0; btn.textContent = board.expand[tb] ? T.showLess : T.showMore.replace('{n}', n);
    const lm = root.querySelector(`[data-load="${tb}"]`);
    if (lm) { const left = api ? total - L.rows.length : 0; lm.hidden = !(api && (board.expand[tb] || board.q) && left > 0); lm.textContent = (L && L.busy ? T.loading : T.loadMore.replace('{n}', Math.min(PAGE, left))) + ` · ${C.fmtNum(L ? L.rows.length : 0, 0)}/${C.fmtNum(total || 0, 0)}`; }
    if (tb === 'spot' && !api && board.rows.spot.length) fillSpotRows();
  }
  function paintRowLive(r) {
    const tr = root.querySelector(`[data-tbl="coin"] tr[data-row="${r.a.slug}"]`); if (!tr) return; const k = rowCalc('coin', r);
    const px = tr.querySelector('[data-cell="px"] .sig-pxc'); px.textContent = C.boardPrice(k.px); if (r.flash && !px.classList.contains(r.flash)) { px.classList.remove('is-up', 'is-down'); px.classList.add(r.flash); } // no forced reflow per tick
    const un = tr.querySelector('[data-cell="un"]'); un.textContent = k.unreal; un.className = 'r ' + (k.pct != null ? (k.pct >= 0 ? 'is-up' : 'is-down') : '');
  }
  function onBoardClick(e) {
    if (!board) return;
    const st = e.target.closest('[data-star]');
    if (st) { e.stopPropagation(); e.preventDefault(); const s = st.dataset.star, o = wlLoad(); const i = o.indexOf(s); if (i >= 0) o.splice(i, 1); else o.push(s); wlSave(o); st.textContent = i >= 0 ? '☆' : '★'; st.setAttribute('aria-pressed', i < 0); Object.keys(VR).forEach((k) => { if (VR[k].wl) VR[k].wl = new Set(o); }); return; }
    const th = e.target.closest('th[data-col]');
    if (th) { const tb = th.dataset.tb, col = +th.dataset.col, cur = board.sort[tb]; board.sort[tb] = cur && cur.col === col ? { col, dir: -cur.dir } : { col, dir: 1 }; SS.set('bc_hub_signal_sort', board.sort); if (tb === 'coin') paintTable(tb); else requery(tb); return; }
    const mb = e.target.closest('[data-more]');
    if (mb) { const tb = mb.dataset.more; board.expand[tb] = !board.expand[tb]; SS.set('bc_hub_signal_expand', board.expand); paintTable(tb); if (!board.expand[tb]) { const s = root.querySelector(`[data-sec="${tb}"]`); if (s && s.getBoundingClientRect().top < 0) s.scrollIntoView({ block: 'start' }); } return; }
    const lb = e.target.closest('[data-load]');
    if (lb) { loadPage(lb.dataset.load); paintTable(lb.dataset.load); return; }
    const pick = e.target.closest('[data-act="switch"]'); if (pick) { openPicker(pick, 'switch'); return; }
    const bl = e.target.closest('[data-bl]');
    if (bl) { const k = bl.dataset.bl; if (k === 'alerts') { if (window.BCHub && window.BCHub.open) window.BCHub.open('notify'); } else if (k === 'tape') ctx.go('structure', { mlayers: '["tape"]' }); else ctx.go('structure'); return; }
    if (e.target.closest('[data-act="risk"]')) { riskModal(); return; }
    const tr = e.target.closest('tr[data-row]'); if (!tr || e.target.closest('select')) return;
    route(tr.dataset.row);
  }

  // test hooks for devtools/parity-hub-signal-structure.cjs (read-only state + a synthetic live tick)
  window.BCHubSigTest = { state: () => ({ view, asset: A && A.slug, data: data && { st: data.st, n1h: data.bars1h.length }, live, whale: { n: whale.list.length, thr: whale.thr }, liq: liqData && liqData.bins.length, board: board && { q: board.q, range: board.range, expand: board.expand, sort: board.sort, coin: board.rows.coin.length, spot: (apiMode('spot') ? board.lists.spot.rows : board.rows.spot).length, lists: Object.fromEntries(LISTS.map((tb) => [tb, { mode: board.lists[tb].mode, loaded: board.lists[tb].rows.length, total: board.lists[tb].total }])) } }), tick: (px) => tick(px, 1), route: (v) => route(v), PERPS };

  // keep-alive + pausable (HUB-signal-structure-28): hidden → sockets/timers stop; shown → re-render, refetch, reconnect
  const MOD = {
    id: 'signal', css: true, keepAlive: true, mount, unmount,
    onHide() { chartAtHide = currentChart(); clearAll(); closeOverlays(); board = null; },
    onShow() {
      const current = currentChart();
      const match = current !== chartAtHide && signalSlug(current);
      chartAtHide = current;
      if (match || view) route(match || view);
    },
  };
  if (window.BCHub && typeof window.BCHub.register === 'function') window.BCHub.register(MOD);
  else (window.BCHubQueue = window.BCHubQueue || []).push(MOD);
})();
