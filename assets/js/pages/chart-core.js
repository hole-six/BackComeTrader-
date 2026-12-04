/* BackComTrader chart — pure logic shared by the chart app (no DOM, no network).
 * Timeframe arithmetic, bar aggregation, formatting, countdown, symbol model, search filter, watchlist helpers,
 * layout templates, non-time chart transforms (Renko, Point & Figure, Kagi, Line Break) and the MTF trend rule.
 * UMD: window.BCChartCore in the browser, module.exports in Node (devtools/parity-chart.cjs verifies it).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BCChartCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- timeframes ----------
  const UNIT_MIN = { m: 1, h: 60, d: 1440, w: 10080, M: 43200 };
  const TF_ALL = ['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '8h', '12h', '1d', '3d', '1w', '1M'];
  const TF_GROUPS = [['MINUTES', 'm'], ['HOURS', 'h'], ['DAYS', 'd'], ['WEEKS', 'w'], ['MONTHS', 'M']];
  const DEFAULT_FAV_TFS = ['5m', '15m', '1h', '4h', '1d', '1w'];
  const tfUnit = (k) => { const m = String(k).match(/^(\d*)([mhdwM])$/); return m ? m[2] : 'm'; };
  const tfNum = (k) => parseInt(k, 10) || 1;
  const tfMins = (k) => tfNum(k) * (UNIT_MIN[tfUnit(k)] || 1);
  const tfSecs = (k) => tfMins(k) * 60;
  const isTf = (k) => /^\d+[mhdwM]$/.test(String(k));
  function normTf(s) {
    if (!s) return null;
    s = String(s).trim();
    const m = s.match(/^(\d+)\s*([a-zA-Z]+)$/);
    if (!m) return /^\d+$/.test(s) ? s + 'm' : null;
    let [, n, u] = m;
    if (u === 'M' || /^mo/i.test(u)) u = 'M';
    else if (/^m/i.test(u)) u = 'm';
    else if (/^h/i.test(u)) u = 'h';
    else if (/^d/i.test(u)) u = 'd';
    else if (/^w/i.test(u)) u = 'w';
    else return null;
    if (+n < 1) return null;
    return (+n) + u;
  }
  const tfGroup = (k) => (TF_GROUPS.find((g) => g[1] === tfUnit(k)) || TF_GROUPS[0])[0];
  const sortTfs = (arr) => arr.slice().sort((a, b) => tfMins(a) - tfMins(b));
  const tfLabel = (k) => (/[dw]$/.test(k) ? k.toUpperCase() : k);

  // native base interval + aggregation multiplier
  const BASE_MAP = { '1m': ['1m', 1], '3m': ['1m', 3], '5m': ['5m', 1], '15m': ['15m', 1], '30m': ['15m', 2], '1h': ['1h', 1], '2h': ['1h', 2], '3h': ['1h', 3], '4h': ['4h', 1], '6h': ['1h', 6], '8h': ['1h', 8], '12h': ['1h', 12], '1d': ['1d', 1], '3d': ['1d', 3], '1w': ['1d', 7], '1M': ['1d', 30] };
  const LADDER = [['1d', 86400], ['4h', 14400], ['1h', 3600], ['15m', 900], ['5m', 300], ['1m', 60]];
  function calcBase(tf) {
    if (BASE_MAP[tf]) return { base: BASE_MAP[tf][0], mult: BASE_MAP[tf][1] };
    const secs = tfSecs(tf);
    for (const [b, s] of LADDER) if (secs >= s && secs % s === 0) return { base: b, mult: secs / s };
    return { base: '1m', mult: Math.max(1, tfMins(tf)) };
  }

  // bucket start (UTC); weeks anchored to Monday 00:00 UTC, months to the 1st
  const WEEK_ANCHOR = 345600;
  function bucketStart(t, tf) {
    const u = tfUnit(tf), n = tfNum(tf);
    if (u === 'M') {
      const d = new Date(t * 1000); const mi = d.getUTCFullYear() * 12 + d.getUTCMonth(); const b = Math.floor(mi / n) * n;
      return Date.UTC(Math.floor(b / 12), b % 12, 1) / 1000;
    }
    if (u === 'w') { const r = 604800 * n; return Math.floor((t - WEEK_ANCHOR) / r) * r + WEEK_ANCHOR; }
    const r = tfSecs(tf);
    return Math.floor(t / r) * r;
  }
  function nextBucket(t, tf) {
    const u = tfUnit(tf), n = tfNum(tf); const s = bucketStart(t, tf);
    if (u === 'M') { const d = new Date(s * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1) / 1000; }
    if (u === 'w') return s + 604800 * n;
    return s + tfSecs(tf);
  }
  function aggregate(bars, tf) {
    const out = [];
    for (const b of bars) {
      const t = bucketStart(b.time, tf); const last = out[out.length - 1];
      if (last && last.time === t) {
        if (b.high > last.high) last.high = b.high;
        if (b.low < last.low) last.low = b.low;
        last.close = b.close; last.volume += b.volume || 0;
      } else out.push({ time: t, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume || 0 });
    }
    out.sort((a, b) => a.time - b.time);
    return out;
  }

  // per-source TF gates (minimum TF seconds)
  const GATE = { macro: 86400, stockDaily: 86400, daily: 86400, stock: 3600, index: 3600, usstock: 3600, derivative: 900 };
  const gateMinSec = (kind) => GATE[kind] || 0;
  const tfAllowed = (tf, kind) => tfSecs(tf) >= gateMinSec(kind);
  function resolveTf(wanted, kind) {
    if (tfAllowed(wanted, kind)) return wanted;
    if (tfAllowed('1h', kind)) return '1h';
    return '1d';
  }
  function favToggle(favs, tf) {
    if (favs.includes(tf)) return favs.length <= 1 ? favs.slice() : favs.filter((x) => x !== tf);
    return sortTfs(favs.concat(tf));
  }
  function customTfAdd(input, customTfs, favs) {
    const s = String(input || '').trim();
    if (!/^\d+[mhdw]$/.test(s) || parseInt(s, 10) < 1 || parseInt(s, 10) > 999) return { accepted: false, customTfs, favs };
    const tf = (+parseInt(s, 10)) + s.slice(-1);
    const builtIn = TF_ALL.includes(tf);
    const c = builtIn || customTfs.includes(tf) ? customTfs.slice() : customTfs.concat(tf);
    const f = favs.includes(tf) ? favs.slice() : sortTfs(favs.concat(tf));
    return { accepted: true, tf, builtIn, customTfs: c, favs: f, addedToFavorites: true };
  }

  // indicator visibility per TF range
  const TFVIS_LIMITS = { MINUTES: [1, 59], HOURS: [1, 24], DAYS: [1, 366], WEEKS: [1, 52], MONTHS: [1, 12] };
  function tfVisible(tfVis, tf) {
    if (!tfVis) return true;
    const c = tfVis[tfGroup(tf)];
    if (!c) return true;
    if (!c.on) return false;
    let lo = +c.min, hi = +c.max; if (lo > hi) { const x = lo; lo = hi; hi = x; }
    const n = tfNum(tf);
    return n >= lo && n <= hi;
  }
  function tfVisClean(tfVis) {
    if (!tfVis) return null;
    const out = {};
    for (const [k, [mn, mx]] of Object.entries(TFVIS_LIMITS)) {
      const c = tfVis[k]; if (!c) continue;
      if (c.on && +c.min === mn && +c.max === mx) continue;
      out[k] = { on: !!c.on, min: +c.min, max: +c.max };
    }
    return Object.keys(out).length ? out : null;
  }

  // ---------- formatting ----------
  function pricePrecision(v, src, cross) {
    const a = Math.abs(+v || 0);
    if (src === 'forex') return a >= 1000 ? 2 : a >= 50 ? 3 : 5;
    if (src === 'binance-spot' && cross) return a >= 0.01 ? 5 : 8;
    return a >= 1000 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 5 : 8;
  }
  function hudDecimals(v, src) {
    const a = Math.abs(+v || 0);
    if (src === 'forex') return a >= 1000 ? 2 : a >= 50 ? 3 : 5;
    return a >= 1000 ? 1 : a >= 1 ? 3 : a >= 0.01 ? 5 : a >= 0.0001 ? 6 : 8;
  }
  function fmtHud(v, src, maxDp) {
    if (v == null || isNaN(v)) return '—';
    const max = maxDp != null ? maxDp : hudDecimals(v, src);
    return Number(v).toLocaleString('en-US', { maximumFractionDigits: max });
  }
  function fmtVol(v) {
    if (v == null || isNaN(v)) return '—';
    const a = Math.abs(v);
    if (a >= 1e9) return (v / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return (v / 1e6).toFixed(2) + 'M';
    if (a >= 1e3) return (v / 1e3).toFixed(2) + 'K';
    return String(+Number(v).toFixed(2));
  }
  function fmtDur(s) {
    s = Math.max(0, Math.round(s));
    const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    if (d) return `${d}d ${h}h`;
    if (h) return `${h}h ${m}m`;
    if (m) return `${m}m`;
    return `${s}s`;
  }
  function fmtCountdown(s) {
    s = Math.max(0, Math.floor(s));
    const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
    if (s < 60) return `0:${String(ss).padStart(2, '0')}`;
    if (s < 3600) return `${m}:${String(ss).padStart(2, '0')}`;
    if (s < 86400) return `${h}h ${m}m`;
    return `${d}d ${h}h`;
  }
  function countdownRemaining(tf, nowSec) { return Math.max(0, Math.round(nextBucket(nowSec, tf) - nowSec)); }
  function pctChange(price, baseline) {
    if (price == null || !baseline) return { pct: null, text: '', cls: '' };
    const pct = (price - baseline) / baseline * 100;
    return { pct: Math.round(pct * 100) / 100, text: (pct >= 0 ? '+' : '') + pct.toFixed(2) + '%', cls: pct >= 0 ? 'up' : 'down' };
  }
  function measure(a, b) {
    const dPrice = b.price - a.price;
    const decimals = Math.abs(a.price) < 10 ? 4 : 2;
    const pct = a.price ? +(dPrice / a.price * 100).toFixed(decimals) : 0;
    return { dPrice: +dPrice.toFixed(10), pct, decimals, duration: fmtDur(Math.abs(b.time - a.time)) };
  }
  // auto text/grid/border from background luminance
  function bgLum(hex) {
    const m = String(hex || '').replace('#', ''); if (m.length < 6) return 0;
    const n = parseInt(m.slice(0, 6), 16);
    return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
  }

  // ---------- drawings constants ----------
  const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.618];
  const FIB_EXT_LEVELS = [0, 0.382, 0.618, 1, 1.272, 1.618, 2, 2.618];
  const FIB_FAN_LEVELS = [0.236, 0.382, 0.5, 0.618, 0.786];
  const FIB_TIME = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
  const HARMONIC = [0.382, 0.5, 0.618, 0.707, 0.786, 0.886, 1, 1.13, 1.272, 1.414, 1.618, 2, 2.24, 2.618, 3.14, 3.618];
  const harmonicLegValid = (ratio, tol = 0.03) => HARMONIC.some((r) => Math.abs(ratio - r) <= tol);
  const GANN_FAN = [[1, 8], [1, 4], [1, 3], [1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [8, 1]];
  const GANN_BOX = [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1];
  const FLAG_COLORS = ['#ef5350', '#ff9800', '#ffd54f', '#66bb6a', '#42a5f5', '#ab47bc'];

  // ---------- symbol model ----------
  const PREFIX_SRC = { 'r': 'ratio', 'xyz': 'hip3', 'bs': 'binance-spot', 'bn': 'binance', 'fx': 'forex', 'us': 'usstock', 'ig': 'metal', 'm': 'macro', 'fut': 'fut' };
  const VN_INDEX = ['VNINDEX', 'VN30', 'VN100', 'HNXINDEX', 'HNX30', 'UPCOMINDEX'];
  function normalizeSymbol(input) {
    let s = String(input || '').trim().replace(/^["'[\]]+|["'[\]]+$/g, '');
    const low = s.toLowerCase();
    const alias = { 'btc.d': ['bn:btcdomusdt', 'BTC.D'], 'btcd': ['bn:btcdomusdt', 'BTC.D'], 'btcdom': ['bn:btcdomusdt', 'BTC.D'], 'btcdomusdt': ['bn:btcdomusdt', 'BTC.D'],
      'wtioil': ['xyz:CL'], 'us100': ['xyz:XYZ100'], 'es1!': ['fut:ES'], 'es=f': ['fut:ES'], 'nq1!': ['fut:NQ'], 'nq=f': ['fut:NQ'], 'aluminium': ['ig:ALUMINIUM'], 'zinc': ['ig:ZINC'], 'copper': ['ig:COPPER'] };
    if (alias[low]) return { sym: alias[low][0], display: alias[low][1] || alias[low][0].split(':').pop() };
    let m = s.match(/^([A-Za-z]{1,6})(1!|=F)$/);
    if (m) return { sym: 'fut:' + m[1].toUpperCase(), display: m[1].toUpperCase() };
    while (/^xyz:xyz:/i.test(s)) s = s.slice(4);
    m = s.match(/^([a-zA-Z]+):(.*)$/);
    if (m && PREFIX_SRC[m[1].toLowerCase()]) {
      const p = m[1].toLowerCase(); const rest = p === 'r' ? m[2].toUpperCase() : (p === 'xyz' ? m[2].toUpperCase() : m[2].toUpperCase());
      return { sym: (p === 'r' ? 'R' : p) + ':' + rest, display: p === 'r' ? rest.replace(',', '/') : rest };
    }
    const u = s.toUpperCase();
    const disp = { LTCUSDT: 'LTC', APTUSDT: 'APT' }[u] || u;
    return { sym: u, display: disp };
  }
  function classifySymbol(sym) {
    const s = String(sym || '');
    const m = s.match(/^([a-zA-Z]+):/);
    if (m && PREFIX_SRC[m[1].toLowerCase()]) return PREFIX_SRC[m[1].toLowerCase()];
    const u = s.toUpperCase();
    if (/^VN30F/.test(u) || /^VN100F/.test(u) || /^GB\d{2}F/.test(u)) return 'derivative';
    if (VN_INDEX.includes(u)) return 'index';
    return 'crypto';
  }
  function parseDeepLink(query) {
    const q = new URLSearchParams(String(query || '').replace(/^\?/, ''));
    const out = {};
    let s = q.get('sym');
    if (s) {
      s = s.trim().toUpperCase();
      if (s.includes('/')) { const [a, b] = s.split('/'); out.sym = `R:${a},${b}`; out.display = `${a}/${b}`; } else { out.sym = s; out.display = s; }
    }
    if (q.get('tf')) out.tf = q.get('tf').trim();
    return out;
  }
  function splitTokens(raw) {
    let s = String(raw || '').trim();
    let arr;
    if (/^\[/.test(s)) { try { arr = JSON.parse(s); } catch (e) { arr = null; } }
    if (!arr) arr = s.split(/[\s,;\n]+/);
    return arr.map((x) => String(x).trim().replace(/^["'[\]]+|["'[\]]+$/g, '').toUpperCase()).filter(Boolean);
  }
  function dedupeSyms(arr) { const seen = new Set(); const out = []; for (const x of arr) { const k = String(x).toUpperCase(); if (!seen.has(k)) { seen.add(k); out.push(x); } } return out; }
  function applyWatchlistShare(query, lists, activeIndex) {
    const q = new URLSearchParams(String(query || '').replace(/^\?/, ''));
    lists = JSON.parse(JSON.stringify(lists || [{ name: 'Watchlist 1', syms: [] }]));
    let active = Math.max(0, Math.min(lists.length - 1, activeIndex | 0));
    const wl = q.get('wl'); if (!wl) return { lists, activeIndex: active };
    const toks = splitTokens(wl);
    if (q.has('wlname')) {
      const name = (q.get('wlname') || '').trim().slice(0, 40) || 'Phân tích';
      let i = lists.findIndex((l) => l.name === name);
      if (i < 0) { lists.push({ name, syms: [] }); i = lists.length - 1; }
      lists[i].syms = dedupeSyms(toks); active = i;
    } else lists[active].syms = dedupeSyms(lists[active].syms.concat(toks));
    return { lists, activeIndex: active };
  }
  function searchFilter(universe, q, cat = 'all', src = 'all') {
    const f = String(q || '').trim().toLowerCase();
    return (universe || []).filter((o) => (cat === 'all' || o.cat === cat) && (src === 'all' || o.src === src) &&
      (f === '' || String(o.sym).toLowerCase().includes(f) || String(o.name || '').toLowerCase().includes(f) || String(o.exchange || '').toLowerCase().includes(f) || String(o.alt || '').toLowerCase().includes(f)));
  }

  // Ranked symbol search: category/source filter, then exact ticker > ticker prefix > ticker contains > id/alias contains >
  // name contains > exchange equals. Accents are folded (hoa phat = Hòa Phát). Ties: source priority, shorter ticker, input order.
  // Rows: {sym, disp?, name, alt?, exchange?, cat, src}.
  const SRC_PRIO = { HL: 0, VN: 1, US: 2, BN: 3, CME: 4, FX: 5, MACRO: 6 };
  const foldTxt = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
  function fold(o) {
    const k = { src: o.disp + '|' + o.sym + '|' + o.alt + '|' + o.name + '|' + o.exchange, d: foldTxt(o.disp || o.sym), s: foldTxt(o.sym), a: foldTxt(o.alt), n: foldTxt(o.name), e: foldTxt(o.exchange) };
    try { Object.defineProperty(o, '__fold', { value: k, writable: true, configurable: true, enumerable: false }); } catch (e) { /* frozen row */ }
    return k;
  }
  function searchRank(universe, q, cat = 'all', src = 'all') {
    const f = foldTxt(q).trim();
    const hits = [];
    (universe || []).forEach((o, i) => {
      if ((cat !== 'all' && o.cat !== cat) || (src !== 'all' && o.src !== src)) return;
      // folded keys are memoised on the row (5 000+ rows are ranked on every keystroke; NFD folding is the costly part)
      const k = o.__fold && o.__fold.src === o.disp + '|' + o.sym + '|' + o.alt + '|' + o.name + '|' + o.exchange ? o.__fold : fold(o);
      const d = k.d;
      let r = 0;
      if (f) {
        if (d === f) r = 0; else if (d.startsWith(f)) r = 1; else if (d.includes(f)) r = 2;
        else if (k.s.includes(f) || k.a.includes(f)) r = 3;
        else if (k.n.includes(f)) r = 4;
        else if (k.e === f) r = 5;
        else return;
      }
      hits.push({ o, r, i, p: SRC_PRIO[o.src] == null ? 9 : SRC_PRIO[o.src], l: d.length });
    });
    if (f) hits.sort((a, b) => a.r - b.r || a.p - b.p || a.l - b.l || a.i - b.i);
    return hits.map((h) => h.o);
  }

  // ---------- market hours ----------
  // New York UTC offset in seconds (US DST: 2nd Sunday of March 02:00 EST → 1st Sunday of November 02:00 EDT)
  function nyOffsetSec(sec) {
    const y = new Date(sec * 1000).getUTCFullYear();
    const dow1 = (m) => new Date(Date.UTC(y, m, 1)).getUTCDay();
    const start = Date.UTC(y, 2, 1 + ((7 - dow1(2)) % 7) + 7, 7) / 1000;
    const end = Date.UTC(y, 10, 1 + ((7 - dow1(10)) % 7), 6) / 1000;
    return sec >= start && sec < end ? -14400 : -18000;
  }
  // local wall-clock parts of `sec` at a fixed or New York offset: {dow, mins, loc}
  function localParts(sec, off) { const loc = sec + off; const d = new Date(loc * 1000); return { dow: d.getUTCDay(), mins: d.getUTCHours() * 60 + d.getUTCMinutes(), loc }; }
  function marketLive(kind, nowSec) {
    if (kind === 'crypto') return true;
    if (kind === 'macro' || kind === 'ratio' || kind === 'daily') return false;
    if (kind === 'vn') { const { dow, mins } = localParts(nowSec, 25200); return dow >= 1 && dow <= 5 && ((mins >= 525 && mins < 690) || (mins >= 780 && mins < 900)); }
    const { dow, mins } = localParts(nowSec, nyOffsetSec(nowSec));
    if (kind === 'usstock') return dow >= 1 && dow <= 5 && mins >= 570 && mins < 960; // 09:30–16:00 New York
    // forex / metals / energy / indices / CME (fx, idx): the week runs Sun 17:00 → Fri 17:00 New York (DST-aware)
    if (dow === 6) return false;
    if (dow === 5 && mins >= 1020) return false;
    if (dow === 0 && mins < 1020) return false;
    return true;
  }

  // ---------- trading sessions: TradingView-style bar boundaries per market ----------
  // session: 'crypto' (UTC days, Binance/TV crypto) · 'fx'/'idx' (day rolls at 17:00 New York, TV FX/metals/CFD indices)
  //          'usstock' (09:30 New York open, exchange date) · 'vn' (09:00 ICT open, exchange date)
  // A daily bar is labelled with its trading date at 00:00 UTC (the FX day Tue 17:00 → Wed 17:00 NY is "Wed").
  const SESSION_OPEN = { usstock: 570, vn: 540 }; // local open in minutes
  function sessionOffset(session, t) { return session === 'vn' ? 25200 : session === 'crypto' || !session ? 0 : nyOffsetSec(t); }
  /** Trading-date label (00:00 UTC of the trading date) of an intraday timestamp. */
  function tradingDay(t, session) {
    if (session === 'fx' || session === 'idx') return Math.floor((t + nyOffsetSec(t) + 25200) / 86400) * 86400; // +7 h: 17:00 NY → next day
    return Math.floor((t + sessionOffset(session, t)) / 86400) * 86400;
  }
  /** Start (UTC seconds) of the trading session that `t` belongs to. */
  function sessionStart(t, session) {
    const day = tradingDay(t, session);
    if (session === 'fx' || session === 'idx') { const s = day - 25200; return s - nyOffsetSec(s - 18000); } // previous day 17:00 NY
    if (SESSION_OPEN[session] != null) { const s = day + SESSION_OPEN[session] * 60; return s - sessionOffset(session, s); }
    return day;
  }
  /**
   * Bucket start for `tf` under a market session. Intraday buckets are anchored to the session open (TV: US 4h bars start
   * 09:30 and 13:30, FX 4h bars at 17:00 NY), daily+ buckets use the trading-date label. `labelled` = the input times are
   * already daily labels (bars from a daily feed), so they are bucketed as dates.
   */
  function sessionBucket(t, tf, session, labelled) {
    const u = tfUnit(tf);
    if (!session || session === 'crypto' || (labelled && (u === 'd' || u === 'w' || u === 'M'))) return bucketStart(t, tf);
    if (u === 'd' || u === 'w' || u === 'M') return bucketStart(tradingDay(t, session), tf);
    const r = tfSecs(tf); const s0 = sessionStart(t, session);
    if (r > 86400 || 86400 % r === 0 && (s0 % r) === 0) return bucketStart(t, tf); // grid already lines up with the open
    return s0 + Math.floor((t - s0) / r) * r;
  }
  /** aggregate() with session-aware buckets (see sessionBucket). */
  function aggregateSession(bars, tf, session, labelled) {
    if (!session || session === 'crypto') return aggregate(bars, tf);
    const out = [];
    for (const b of bars) {
      const t = sessionBucket(b.time, tf, session, labelled); const last = out[out.length - 1];
      if (last && last.time === t) {
        if (b.high > last.high) last.high = b.high;
        if (b.low < last.low) last.low = b.low;
        last.close = b.close; last.volume += b.volume || 0;
      } else out.push({ time: t, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume || 0 });
    }
    out.sort((a, b) => a.time - b.time);
    return out;
  }

  // ---------- multi-pane layout templates ----------
  const TEMPLATES = ['1', '2v', '2h', '3v', '3h', '3-1L2R', '3-2L1R', '3-1T2B', '3-2T1B', '4-2x2', '4v', '4h', '4-1L3R', '4-3T1B', '4-1T3B', '5-1L4R', '5-1T4B', '5-2T3B', '6-3x2', '6-2x3', '6v', '6h', '6-1L5R', '6-1T5B', '7-3T4B', '7v', '7-1L6R', '8-4x2', '8-2x4', '8v', '8h', '9-3x3', '9-1L8R', '9v', '9h', '10-5x2', '10v', '10h', '12-4x3', '12-6x2', '12v', '14-7x2', '16-4x4', '16-8x2'];
  const DEFAULT_CELL_SYMS = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'ADA', 'AVAX', 'LINK', 'TRX', 'SUI', 'LTCUSDT', 'DOT', 'NEAR', 'APTUSDT', 'ARB'];
  function tplTree(id) {
    let next = 0;
    const leaf = () => ({ t: 'leaf', i: next++ });
    const split = (dir, kids) => ({ t: 'split', dir, kids, sizes: kids.map(() => 1 / kids.length) });
    const row = (n) => split('row', Array.from({ length: n }, leaf));
    const col = (n) => split('col', Array.from({ length: n }, leaf));
    if (!TEMPLATES.includes(id) || id === '1') return leaf();
    let m = id.match(/^(\d+)(v|h)$/);
    if (m) return m[2] === 'v' ? row(+m[1]) : col(+m[1]);
    m = id.match(/^\d+-(\d+)x(\d+)$/);
    if (m) { const c = +m[1], r = +m[2]; return split('col', Array.from({ length: r }, () => row(c))); }
    m = id.match(/^\d+-(\d+)L(\d+)R$/);
    if (m) { const l = +m[1], r = +m[2]; return split('row', [l === 1 ? leaf() : col(l), r === 1 ? leaf() : col(r)]); }
    m = id.match(/^\d+-(\d+)T(\d+)B$/);
    if (m) { const t = +m[1], b = +m[2]; return split('col', [t === 1 ? leaf() : row(t), b === 1 ? leaf() : row(b)]); }
    return leaf();
  }
  const tplCount = (id) => (TEMPLATES.includes(id) ? parseInt(id, 10) || 1 : 1);
  function treeLeaves(node, out = []) { if (node.t === 'leaf') out.push(node.i); else node.kids.forEach((k) => treeLeaves(k, out)); return out; }

  // ---------- non-time chart transforms ----------
  function atrLast(bars, n = 14) {
    if (bars.length < 2) return bars.length ? bars[0].high - bars[0].low : 0;
    let prev = null, seed = 0, cnt = 0;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i]; const tr = i ? Math.max(b.high - b.low, Math.abs(b.high - bars[i - 1].close), Math.abs(b.low - bars[i - 1].close)) : b.high - b.low;
      if (prev == null) { seed += tr; cnt++; if (cnt === n) prev = seed / n; } else prev = (prev * (n - 1) + tr) / n;
    }
    return prev == null ? seed / Math.max(cnt, 1) : prev;
  }
  function boxSize(bars, mode = 'atr', value) {
    if (!bars.length) return 1;
    const last = bars[bars.length - 1].close;
    let b;
    if (mode === 'abs') b = +value;
    else if (mode === 'pct') b = last * (+value || 1) / 100;
    else b = atrLast(bars, 14);
    if (!(b > 0)) b = Math.abs(last) * 0.005 || 1;
    return b;
  }
  // strictly increasing times for synthetic bars (several bricks may complete within one source bar)
  function stamp(out, t) { const prev = out.length ? out[out.length - 1].time : -Infinity; return t > prev ? t : prev + 1; }
  function renko(bars, box) {
    const out = []; if (!bars.length || !(box > 0)) return out;
    let base = Math.floor(bars[0].close / box) * box; let dir = 0; let vol = 0;
    for (const b of bars) {
      const c = b.close; vol += b.volume || 0;
      let moved = true;
      while (moved) {
        moved = false;
        const top = dir >= 0 ? base : base + box, bot = dir <= 0 ? base : base - box;
        if (dir >= 0 && c >= base + box) { const o = base; base += box; out.push({ time: stamp(out, b.time), open: o, high: base, low: o, close: base, volume: vol, src: b.time }); vol = 0; dir = 1; moved = true; }
        else if (dir <= 0 && c <= base - box) { const o = base; base -= box; out.push({ time: stamp(out, b.time), open: o, high: o, low: base, close: base, volume: vol, src: b.time }); vol = 0; dir = -1; moved = true; }
        else if (dir > 0 && c <= base - 2 * box) { const o = base - box; base = o - box; out.push({ time: stamp(out, b.time), open: o, high: o, low: base, close: base, volume: vol, src: b.time }); vol = 0; dir = -1; moved = true; }
        else if (dir < 0 && c >= base + 2 * box) { const o = base + box; base = o + box; out.push({ time: stamp(out, b.time), open: o, high: base, low: o, close: base, volume: vol, src: b.time }); vol = 0; dir = 1; moved = true; }
        void top; void bot;
      }
    }
    return out;
  }
  function lineBreak(bars, n = 3) {
    const out = []; if (!bars.length) return out;
    let vol = 0;
    for (const b of bars) {
      const c = b.close; vol += b.volume || 0;
      if (!out.length) { if (c !== b.open) { out.push({ time: b.time, open: b.open, high: Math.max(b.open, c), low: Math.min(b.open, c), close: c, volume: vol, src: b.time }); vol = 0; } continue; }
      const last = out.slice(-n);
      const hi = Math.max(...last.map((x) => Math.max(x.open, x.close))), lo = Math.min(...last.map((x) => Math.min(x.open, x.close)));
      const L = out[out.length - 1]; const up = L.close > L.open;
      if (c > hi) { const o = up ? L.close : Math.max(L.open, L.close); out.push({ time: stamp(out, b.time), open: o, high: c, low: o, close: c, volume: vol, src: b.time }); vol = 0; }
      else if (c < lo) { const o = up ? Math.min(L.open, L.close) : L.close; out.push({ time: stamp(out, b.time), open: o, high: o, low: c, close: c, volume: vol, src: b.time }); vol = 0; }
    }
    return out;
  }
  // Kagi: points where the line turns; `yang` = thick (above the last shoulder) segments
  function kagi(bars, rev) {
    const out = []; if (!bars.length || !(rev > 0)) return out;
    let dir = 0, ext = bars[0].close, lastShoulder = null, lastWaist = null, yang = true;
    out.push({ time: bars[0].time, value: ext, yang, src: bars[0].time });
    for (const b of bars) {
      const c = b.close;
      if (dir >= 0 && c > ext) { ext = c; if (!dir) dir = 1; }
      else if (dir <= 0 && c < ext) { ext = c; if (!dir) dir = -1; }
      else if (dir > 0 && ext - c >= rev) { lastShoulder = ext; pushPt(b.time, ext); dir = -1; ext = c; }
      else if (dir < 0 && c - ext >= rev) { lastWaist = ext; pushPt(b.time, ext); dir = 1; ext = c; }
      if (dir > 0 && lastShoulder != null && ext > lastShoulder) yang = true;
      if (dir < 0 && lastWaist != null && ext < lastWaist) yang = false;
    }
    pushPt(bars[bars.length - 1].time, ext);
    function pushPt(t, v) { out.push({ time: stamp(out, t), value: v, yang, src: t }); }
    return out;
  }
  // Point & Figure (close-based): columns of X (up) / O (down)
  function pnf(bars, box, reversal = 3) {
    const out = []; if (!bars.length || !(box > 0)) return out;
    const idx = (p) => Math.floor(p / box + 1e-9);
    const cols = []; let cur = null;
    for (const b of bars) {
      const i = idx(b.close);
      if (!cur) { cur = { dir: 0, lo: i, hi: i, start: b.time }; cols.push(cur); continue; }
      if (cur.dir >= 0 && i > cur.hi) { cur.hi = i; if (!cur.dir) cur.dir = 1; }
      else if (cur.dir <= 0 && i < cur.lo) { cur.lo = i; if (!cur.dir) cur.dir = -1; }
      else if (cur.dir > 0 && i <= cur.hi - reversal) { cur = { dir: -1, hi: cur.hi - 1, lo: i, start: b.time }; cols.push(cur); }
      else if (cur.dir < 0 && i >= cur.lo + reversal) { cur = { dir: 1, lo: cur.lo + 1, hi: i, start: b.time }; cols.push(cur); }
    }
    for (const k of cols) {
      const d = k.dir || 1; const hi = (k.hi + 1) * box, lo = k.lo * box;
      out.push({ time: stamp(out, k.start), open: d > 0 ? lo : hi, close: d > 0 ? hi : lo, high: hi, low: lo, dir: d, box, boxes: k.hi - k.lo + 1, volume: 0, src: k.start });
    }
    return out;
  }

  // ---------- MTF trend (own data): EMA20/EMA50 structure + slope ----------
  function emaArr(v, n) { const out = []; const k = 2 / (n + 1); let prev = null, s = 0; for (let i = 0; i < v.length; i++) { if (prev == null) { s += v[i]; if (i === n - 1) prev = s / n; out.push(prev); continue; } prev = v[i] * k + prev * (1 - k); out.push(prev); } return out; }
  function mtfTrend(bars) {
    if (!bars || bars.length < 60) return { state: 'neutral' };
    const c = bars.map((b) => b.close); const e20 = emaArr(c, 20), e50 = emaArr(c, 50);
    const n = c.length - 1; const last = c[n];
    const slope = (e20[n] - e20[n - 5]) / Math.abs(e20[n - 5] || 1) * 100;
    const atr = atrLast(bars.slice(-100), 14); const spread = Math.abs(e20[n] - e50[n]);
    let state = 'side';
    if (last > e20[n] && e20[n] > e50[n] && slope > 0) state = 'up';
    else if (last < e20[n] && e20[n] < e50[n] && slope < 0) state = 'down';
    if (spread < atr * 0.25) state = 'side';
    const chg = (last - c[Math.max(0, n - 1)]) / c[Math.max(0, n - 1)] * 100;
    return { state, ema20: e20[n], ema50: e50[n], slope, chg, last };
  }

  // HUD day % change: baseline = close of the day before the hovered bar's day
  function dayPct(dailyBars, t, close) {
    if (!dailyBars || !dailyBars.length) return null;
    let lo = 0, hi = dailyBars.length - 1, f = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (dailyBars[m].time <= t) { f = m; lo = m + 1; } else hi = m - 1; }
    if (f < 0) return null;
    const day = dailyBars[f];
    const base = t >= day.time + 86400 ? day.close : (dailyBars[f - 1] || day).close;
    return base ? (close - base) / base * 100 : null;
  }

  return {
    TF_ALL, TF_GROUPS, DEFAULT_FAV_TFS, tfUnit, tfNum, tfMins, tfSecs, isTf, normTf, tfGroup, sortTfs, tfLabel, calcBase, BASE_MAP,
    WEEK_ANCHOR, bucketStart, nextBucket, aggregate, gateMinSec, tfAllowed, resolveTf, favToggle, customTfAdd,
    TFVIS_LIMITS, tfVisible, tfVisClean, pricePrecision, hudDecimals, fmtHud, fmtVol, fmtDur, fmtCountdown, countdownRemaining,
    pctChange, measure, bgLum, FIB_LEVELS, FIB_EXT_LEVELS, FIB_FAN_LEVELS, FIB_TIME, HARMONIC, harmonicLegValid, GANN_FAN, GANN_BOX, FLAG_COLORS,
    normalizeSymbol, classifySymbol, parseDeepLink, splitTokens, dedupeSyms, applyWatchlistShare, searchFilter, searchRank, marketLive,
    nyOffsetSec, tradingDay, sessionStart, sessionBucket, aggregateSession,
    TEMPLATES, DEFAULT_CELL_SYMS, tplTree, tplCount, treeLeaves, atrLast, boxSize, renko, lineBreak, kagi, pnf, mtfTrend, dayPct,
  };
});
