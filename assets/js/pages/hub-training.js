/*! BackComTrader chart hub — Training tab (bar-replay paper trainer + Demo Live).
 * Behaviour rebuilt from our own obligation ledger (research ledger HUB-training-quant-more,
 * HUB-training-quant-more-1…38, 74–86). Paper trading only: nothing is ever sent to an exchange.
 * Data: public keyless Binance klines/streams through window.BCChartData (chart-data.js). No third-party backend.
 * Part 1 (BCTrainCore) is pure logic, UMD-exported for devtools/parity-hub-training-quant.cjs.
 * Part 2 is the hub module (window.BCHub.register({ id: 'training' })).
 */
(function (root) {
  'use strict';

  // =====================================================================================
  // Part 1 — pure core (no DOM, no network)
  // =====================================================================================
  const CORE = (function () {
    const INITIAL_EQUITY = 10000;
    const SPEEDS = [1, 2, 3, 5, 20, 100, 500];
    const DEFAULT_SPEED = 20;
    const MAX_STEPS_PER_FRAME = 50;
    const TF_LIST = [1, 3, 5, 15, 30, 60, 240, 360, 720, 1440, 4320, 10080, 43200];
    const HTF_LIST = [0, 15, 30, 60, 240, 360, 720, 1440, 4320, 10080, 43200];
    const MAIN_HIST_BARS = 5000, HTF_HIST_BARS = 3000, VISIBLE_BARS = 500, RIGHT_OFFSET = 30;
    const RISK_CHIPS = [0.3, 0.5, 0.7, 1, 2, 3];
    const TOAST_MS = 1800, AUTOSAVE_MS = 1200;
    const M1_WINDOW_MONTHS = 4, M1_EXTEND_LEAD = 3000;
    const LIVE_SEED = 1500, LIVE_MAX = 5000, STALE_MS = 45000, WATCHDOG_MS = 5000, POLL_MS = 10000, OFF_HOURS_SEC = 900;
    const DEFAULT_COSTS = { feePct: 0.04, slipBps: 2, riskPct: 0, riskBase: 'current' };
    const DAY = 86400;

    const fmtMoney = (v, dp = 2) => (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
    const fmtSigned = (v) => (v >= 0 ? '+' : '') + fmtMoney(v);
    function fmtDur(sec) {
      sec = Math.max(0, Math.round(sec));
      const d = Math.floor(sec / DAY), h = Math.floor((sec % DAY) / 3600), m = Math.floor((sec % 3600) / 60);
      if (d) return `${d}d ${h}h`; if (h) return `${h}h ${m}m`; if (m) return `${m}m`; return `${sec}s`;
    }
    function fmtCountdown(sec) {
      sec = Math.max(0, Math.floor(sec));
      const d = Math.floor(sec / DAY), h = Math.floor((sec % DAY) / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
      if (d) return `${d}d ${h}h`; if (h) return `${h}h ${m}m`; return `${m}:${String(s).padStart(2, '0')}`;
    }
    function pricePrecision(p, fx) {
      const a = Math.abs(p);
      if (fx) return a >= 1000 ? 2 : a >= 50 ? 3 : 5;
      return a >= 1000 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 5 : 8;
    }
    // ---- DST rules (UTC instants) ----
    const nthSunday = (y, m, n) => { const d = new Date(Date.UTC(y, m, 1)); const first = (7 - d.getUTCDay()) % 7; return Date.UTC(y, m, 1 + first + 7 * (n - 1)) / 1000; };
    const lastSunday = (y, m) => { const d = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, d.getUTCDate() - d.getUTCDay()) / 1000; };
    function isUsDst(t) { const y = new Date(t * 1000).getUTCFullYear(); return t >= nthSunday(y, 2, 2) + 7 * 3600 && t < nthSunday(y, 10, 1) + 6 * 3600; }
    function isUkDst(t) { const y = new Date(t * 1000).getUTCFullYear(); return t >= lastSunday(y, 2) + 3600 && t < lastSunday(y, 9) + 3600; }
    // 17:00 New York session open for the session that contains t
    function fxSessionOpen(t) {
      const d0 = Math.floor(t / DAY) * DAY;
      for (const D of [d0 + DAY, d0, d0 - DAY]) { const open = D + (isUsDst(D + 12 * 3600) ? 21 : 22) * 3600; if (open <= t) return open; }
      return d0 - DAY;
    }
    function bucketStart(t, tfMin, fx) {
      const s = tfMin * 60;
      if (tfMin >= 43200) { const d = new Date(t * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000; }
      if (tfMin % 10080 === 0) return Math.floor((t - 345600) / s) * s + 345600;
      if (fx && tfMin >= 60 && 1440 % tfMin === 0) { const open = fxSessionOpen(t); return tfMin === 1440 ? open : open + Math.floor((t - open) / s) * s; }
      return Math.floor(t / s) * s;
    }
    function fold(bars, b, tfMin, fx) { // fold one source bar into an aggregated list; returns true when a new bucket opened
      const tb = bucketStart(b.time, tfMin, fx); const last = bars[bars.length - 1];
      if (last && last.time === tb) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; last.volume += b.volume || 0; return false; }
      bars.push({ time: tb, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume || 0 }); return true;
    }
    function aggregate(src, tfMin, fx) { const out = []; for (const b of src) if (!isPadding(b)) fold(out, b, tfMin, fx); return out; }
    const isPadding = (b) => !b.volume && b.open === b.high && b.high === b.low && b.low === b.close && b.pad === true;
    function tfLabel(min) {
      if (!min) return 'Off';
      if (min >= 43200 && min % 43200 === 0) return (min / 43200 === 1 ? '' : min / 43200) + 'M';
      if (min % 10080 === 0) return min / 10080 + 'w';
      if (min % 1440 === 0) return min / 1440 + 'd';
      if (min % 60 === 0) return min / 60 + 'h';
      return min + 'm';
    }
    const tfId = (min) => (min === 43200 ? '1M' : tfLabel(min));
    function customTf(n, unit) {
      n = Math.floor(+n); const mult = { m: 1, h: 60, d: 1440, w: 10080 }[unit];
      if (!mult || !(n >= 1 && n <= 999)) return null;
      const minutes = n * mult; return { minutes, label: tfLabel(minutes) };
    }
    function parseTf(s) { const m = String(s || '').trim().match(/^(\d{1,3})\s*([mhdw])$/i); return m ? customTf(m[1], m[2].toLowerCase()) : null; }
    const needs1m = (min) => !!min && min % 5 !== 0;
    function heikinAshi(bars) {
      const out = []; let po = 0, pc = 0;
      bars.forEach((b, i) => {
        const c = (b.open + b.high + b.low + b.close) / 4; const o = i ? (po + pc) / 2 : (b.open + b.close) / 2;
        out.push({ time: b.time, open: o, high: Math.max(b.high, o, c), low: Math.min(b.low, o, c), close: c, volume: b.volume }); po = o; pc = c;
      });
      return out;
    }
    function sessionOpens(dayStart) {
      return [
        { key: 'asia', t: dayStart },
        { key: 'london', t: dayStart + (isUkDst(dayStart + 12 * 3600) ? 7 : 8) * 3600 },
        { key: 'ny', t: dayStart + (isUsDst(dayStart + 12 * 3600) ? 12 : 13) * 3600 },
      ];
    }
    const luma = (hex) => { const m = String(hex).replace('#', ''); const f = m.length === 3 ? m.split('').map((c) => c + c).join('') : m; const r = parseInt(f.slice(0, 2), 16), g = parseInt(f.slice(2, 4), 16), b = parseInt(f.slice(4, 6), 16); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
    const isLightBg = (hex) => luma(hex) > 0.55;
    function randomWindow(first, last) { return { minStart: Math.round(first + 0.1 * (last - first)), maxStart: Math.round(first + 0.9 * (last - first)) }; }
    function randomTime(first, last, rnd = Math.random) { const w = randomWindow(first, last); return Math.round(w.minStart + rnd() * (w.maxStart - w.minStart)); }
    const ctxOrderType = (side, clickBelow) => (side === 'buy' ? (clickBelow ? 'limit' : 'stop') : (clickBelow ? 'stop' : 'limit'));
    function riskSize({ base, pct, entry, sl }) {
      if (!(pct > 0) || !(entry > 0) || sl == null || !isFinite(sl) || entry === sl) return null;
      const riskAmt = base * pct / 100; return { riskAmt, size: Math.round(riskAmt * entry / Math.abs(entry - sl)) };
    }
    function preview({ entry, size, sl, tp }) {
      if (!(entry > 0) || !(size > 0)) return null;
      const qty = size / entry; const out = {};
      if (sl != null && isFinite(sl)) out.loss = Math.abs(entry - sl) * qty;
      if (tp != null && isFinite(tp)) out.profit = Math.abs(tp - entry) * qty;
      if (out.loss != null && out.profit != null && out.loss > 0) out.rr = out.profit / out.loss;
      return out;
    }
    const sig4 = (v) => Number(v).toPrecision(4);

    // ---- paper account ----
    const newAccount = (eq = INITIAL_EQUITY) => ({ equity: eq, initial: eq, pos: null, pendings: [], trades: [], curve: [] });
    const slipOf = (c) => (c.slipBps || 0) / 10000;
    const entryFill = (price, side, c) => (side > 0 ? price * (1 + slipOf(c)) : price * (1 - slipOf(c)));
    const exitFill = (price, side, c) => (side > 0 ? price * (1 - slipOf(c)) : price * (1 + slipOf(c)));
    function closePosition(acct, price, reason, time, costs) {
      const p = acct.pos; if (!p) return null;
      const exit = exitFill(price, p.side, costs);
      const gross = p.side * (exit - p.entry) * p.qty; const exitFee = exit * p.qty * costs.feePct / 100;
      const pnl = gross - p.entryFee - exitFee;
      const tr = { sym: p.sym, side: p.side, entry: p.entry, exit, qty: p.qty, sizeUsd: p.sizeUsd, entryTime: p.time, exitTime: time, reason, pnl, pnlPct: pnl / p.sizeUsd * 100, r: p.initialRisk ? pnl / p.initialRisk : null, fees: p.entryFee + exitFee, sl: p.sl, tp: p.tp };
      acct.equity += pnl; acct.curve.push({ time, value: acct.equity }); acct.trades.push(tr); acct.pos = null;
      return tr;
    }
    function openPosition(acct, o, costs) {
      if (acct.pos && acct.pos.side === o.side) return { err: 'same' };
      if (!(o.sizeUsd > 0) || !(o.price > 0)) return { err: 'size' };
      let reversed = null;
      if (acct.pos) reversed = closePosition(acct, o.price, 'reverse', o.time, costs);
      const entry = entryFill(o.price, o.side, costs); const qty = o.sizeUsd / entry; const entryFee = o.sizeUsd * costs.feePct / 100;
      const sl = o.sl != null && isFinite(o.sl) ? +o.sl : null, tp = o.tp != null && isFinite(o.tp) ? +o.tp : null;
      acct.pos = { sym: o.sym, side: o.side, entry, qty, sizeUsd: o.sizeUsd, entryFee, sl, tp, initialRisk: sl != null ? Math.abs(entry - sl) * qty : null, time: o.time, bar: o.bar };
      return { pos: acct.pos, reversed };
    }
    function pendingHit(o, bar) {
      const long = o.side > 0;
      if (o.type === 'limit') return long ? bar.low <= o.price : bar.high >= o.price;
      return long ? bar.high >= o.price : bar.low <= o.price;
    }
    function slTpHit(p, bar) {
      if (!p) return null;
      if (p.side > 0) { if (p.sl != null && bar.low <= p.sl) return { reason: 'SL', price: p.sl }; if (p.tp != null && bar.high >= p.tp) return { reason: 'TP', price: p.tp }; }
      else { if (p.sl != null && bar.high >= p.sl) return { reason: 'SL', price: p.sl }; if (p.tp != null && bar.low <= p.tp) return { reason: 'TP', price: p.tp }; }
      return null;
    }
    // one source bar: pending orders first (fill at their own price, never SL/TP on the entry bar), then the open position
    function processBar(acct, bar, barKey, costs, sym) {
      const ev = [];
      for (const o of acct.pendings.slice()) {
        if (!pendingHit(o, bar)) continue;
        acct.pendings.splice(acct.pendings.indexOf(o), 1);
        const r = openPosition(acct, { side: o.side, price: o.price, sizeUsd: o.sizeUsd, sl: o.sl, tp: o.tp, time: bar.time, bar: barKey, sym }, costs);
        ev.push({ kind: 'fill', order: o, res: r });
      }
      const p = acct.pos;
      if (p && p.bar !== barKey) { const h = slTpHit(p, bar); if (h) ev.push({ kind: 'exit', trade: closePosition(acct, h.price, h.reason, bar.time, costs) }); }
      return ev;
    }
    const uPnl = (p, price) => (p ? p.side * (price - p.entry) * p.qty : 0);
    function stats(trades, initial = INITIAL_EQUITY) {
      const n = trades.length; if (!n) return null;
      const wins = trades.filter((x) => x.pnl > 0), losses = trades.filter((x) => x.pnl <= 0);
      const sw = wins.reduce((a, x) => a + x.pnl, 0), sl = losses.reduce((a, x) => a + x.pnl, 0);
      const winRate = wins.length / n;
      const pf = losses.length && sl !== 0 ? sw / Math.abs(sl) : sw > 0 ? Infinity : 0;
      const avgWin = wins.length ? sw / wins.length : 0, avgLoss = losses.length ? -Math.abs(sl) / losses.length : 0;
      let eq = initial, peak = initial, maxDD = 0; const path = [initial];
      for (const x of trades) { eq += x.pnl; path.push(eq); peak = Math.max(peak, eq); maxDD = Math.max(maxDD, peak - eq); }
      const rets = trades.map((x) => x.pnl / initial); const mean = rets.reduce((a, b) => a + b, 0) / n;
      const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
      const hold = (arr) => (arr.length ? arr.reduce((a, x) => a + (x.exitTime - x.entryTime), 0) / arr.length : 0);
      return {
        totalPnl: sw + sl, finalEquity: initial + sw + sl, trades: n, winRate, profitFactor: pf, avgWin, avgLoss,
        expectancy: winRate * avgWin + (1 - winRate) * avgLoss, maxDD, sharpe: sd ? mean / sd * Math.sqrt(252) : 0,
        totalFees: trades.reduce((a, x) => a + (x.fees || 0), 0), avgHoldSec: hold(trades), avgHoldWin: hold(wins), avgHoldLoss: hold(losses), path,
      };
    }
    function histogram(values, bins, lo, hi) {
      if (lo == null) { lo = Math.min(...values); hi = Math.max(...values); }
      if (hi === lo) hi = lo + 1;
      const w = (hi - lo) / bins; const out = Array.from({ length: bins }, (_, i) => ({ lo: lo + i * w, hi: lo + (i + 1) * w, n: 0 }));
      for (const v of values) out[Math.min(bins - 1, Math.max(0, Math.floor((v - lo) / w)))].n++;
      return out;
    }
    return {
      INITIAL_EQUITY, SPEEDS, DEFAULT_SPEED, MAX_STEPS_PER_FRAME, TF_LIST, HTF_LIST, MAIN_HIST_BARS, HTF_HIST_BARS, VISIBLE_BARS, RIGHT_OFFSET,
      RISK_CHIPS, TOAST_MS, AUTOSAVE_MS, M1_WINDOW_MONTHS, M1_EXTEND_LEAD, LIVE_SEED, LIVE_MAX, STALE_MS, WATCHDOG_MS, POLL_MS, OFF_HOURS_SEC, DEFAULT_COSTS,
      fmtMoney, fmtSigned, fmtDur, fmtCountdown, pricePrecision, isUsDst, isUkDst, fxSessionOpen, bucketStart, fold, aggregate, tfLabel, tfId, customTf, parseTf, needs1m,
      heikinAshi, sessionOpens, luma, isLightBg, randomWindow, randomTime, ctxOrderType, riskSize, preview, sig4,
      newAccount, entryFill, exitFill, openPosition, closePosition, pendingHit, slTpHit, processBar, uPnl, stats, histogram,
    };
  })();

  if (typeof module === 'object' && module.exports) { module.exports = CORE; return; }
  root.BCTrainCore = CORE;

  // =====================================================================================
  // Part 2 — hub module
  // =====================================================================================
  const C = CORE;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Symbols we can replay from public keyless data (Binance spot, deep history). FX, gold/silver/oil, indices, VN and US
  // stocks come from our replay feed (/api/hub/replay, BCChartData.feedSymbols()) and are added when its manifest loads;
  // XAUUSD then switches from the PAXG/USDT proxy to COMEX gold futures and the proxy stays as "PAXG".
  const SYMS = [
    { k: 'btc', id: 'BTCUSDT', label: 'BTC', g: 'crypto' }, { k: 'eth', id: 'ETHUSDT', label: 'ETH', g: 'crypto' },
    { k: 'sol', id: 'SOLUSDT', label: 'SOL', g: 'crypto' }, { k: 'bnb', id: 'BNBUSDT', label: 'BNB', g: 'crypto' },
    { k: 'xrp', id: 'XRPUSDT', label: 'XRP', g: 'crypto' }, { k: 'doge', id: 'DOGEUSDT', label: 'DOGE', g: 'crypto' },
    { k: 'xauusd', id: 'PAXGUSDT', label: 'XAUUSD', g: 'commodity', proxy: true },
  ];
  let LOCKED = ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'AUDUSD', 'USDCAD', 'NZDUSD', 'EURJPY', 'EURGBP', 'GBPJPY', 'AUDJPY', 'OIL', 'SPX500', 'NAS100', 'DE30', 'JP225', 'VN30F1M'];
  const SYM_BY_K = Object.fromEntries(SYMS.map((s) => [s.k, s]));
  const FEED_GROUPS = ['commodity', 'forex', 'index', 'vn', 'us'];
  /** Add the replay-feed symbols (manifest rows from BCChartData.feedSymbols()); idempotent. */
  function addFeedSyms(list) {
    if (!list || !list.length || SYMS.some((s) => s.feed)) return false;
    const gold = list.find((x) => x.disp === 'XAUUSD');
    if (gold) { const px = SYM_BY_K.xauusd; delete SYM_BY_K.xauusd; px.k = 'paxg'; px.label = 'PAXG'; SYM_BY_K.paxg = px; }
    for (const x of list) {
      if (!FEED_GROUPS.includes(x.group)) continue;
      const e = { k: x.disp.toLowerCase(), id: x.id, label: x.disp, g: x.group, feed: true, first: x.first, name: x.vi && x.vi !== x.name ? [x.name, x.vi] : [x.name, x.name] };
      SYMS.push(e); SYM_BY_K[e.k] = e;
    }
    const have = new Set(list.map((x) => x.disp)); LOCKED = LOCKED.filter((k) => !have.has(k) && !(k === 'OIL' && have.has('WTI')));
    return true;
  }
  function resolveSym(v) {
    if (!v) return null; const u = String(v).trim().toLowerCase();
    if (SYM_BY_K[u]) return u;
    const hit = SYMS.find((s) => s.id.toLowerCase() === u || s.label.toLowerCase() === u || s.id.toLowerCase() === u + 'usdt' || (u === 'gold' && s.k === 'xauusd'));
    return hit ? hit.k : null;
  }
  const IND_TYPES = ['EMA', 'SMA', 'WMA', 'VWMA', 'HMA', 'CCI', 'WILLR', 'MFI', 'ROC', 'MOM', 'ADX', 'AROON', 'TRIX', 'CMF', 'HV', 'VORTEX', 'ELDER', 'DONCHIAN',
    'ATR', 'BB', 'RSI', 'MACD', 'STOCH', 'SUPERTREND', 'ICHIMOKU', 'PSAR', 'KELTNER', 'AO', 'TSI', 'ULT', 'ENVELOPE', 'CHANDELIER', 'LINREG', 'VWAP', 'OBV', 'AD', 'ALLIGATOR'];
  // Drawing toolbar: rail groups in order, the tools of each, our own labels. Engine = chart-drawings.js (BCDrawings).
  const DRAW_GROUPS = [
    ['cursor', ['cursor'], 'Con trỏ', 'Cursor'],
    ['lines', ['tline', 'ray', 'extline', 'hline', 'hray', 'vline', 'crossline', 'arrow', 'infoline', 'channel', 'linreg', 'path'], 'Đường', 'Lines'],
    ['shapes', ['rect', 'ellipse', 'triangle'], 'Hình', 'Shapes'],
    ['fib', ['fib', 'fibext', 'fibfan', 'fibtime', 'fibchannel'], 'Fibonacci', 'Fibonacci'],
    ['patterns', ['pitchfork', 'schiff', 'modschiff', 'insidefork', 'gannfan', 'gannbox', 'xabcd', 'abcd', 'hns', 'elliott', 'elliottabc'], 'Mô hình', 'Patterns'],
    ['position', ['long', 'short'], 'Vị thế', 'Position'],
    ['measure', ['measure', 'range', 'vprofile', 'avwap'], 'Đo', 'Measure'],
    ['notes', ['text', 'callout', 'pricelabel', 'arrowup', 'arrowdown', 'brush'], 'Chú thích', 'Notes'],
  ];
  const DRAW_KEYS = { cursor: 'Esc', tline: 'Alt+T', ray: 'Alt+R', hline: 'Alt+H', vline: 'Alt+V', channel: 'Alt+C', path: 'Alt+P', rect: 'Alt+B', ellipse: 'Alt+E', fib: 'Alt+F', long: 'Alt+L', short: 'Alt+S', measure: 'Alt+M', text: 'Alt+X', brush: 'Alt+W' };
  const DRAW_ALT = Object.fromEntries(Object.entries(DRAW_KEYS).filter(([, k]) => k.startsWith('Alt+')).map(([t, k]) => ['Key' + k.slice(4), t]));
  const DEF_FAVS = ['cursor', 'tline', 'hline', 'rect', 'fib', 'long', 'short', 'measure', 'text'];
  // which style controls a drawing type gets: line width/style, extend right, fill, editable text
  const DT_NOLINE = ['text', 'long', 'short', 'fib', 'fibext', 'fibtime', 'fibfan', 'fibchannel', 'range', 'arrowup', 'arrowdown', 'pricelabel', 'vprofile', 'measure'];
  const DT_EXT = ['tline', 'rect', 'fib', 'fibext', 'channel'];
  const DT_FILL = ['rect', 'ellipse', 'triangle', 'channel', 'linreg', 'fib'];
  const DT_TEXT = ['text', 'callout', 'hline', 'rect', 'arrowup', 'arrowdown'];
  const DT_SWATCH = ['--color-accent', '--color-nav', '--color-info', '--color-up', '--color-down', '--color-warn', '--color-violet', '--color-ink'];
  const IND_COLORS = ['#FFC72C', '#4C9AFF', '#B07CFF', '#FF8A3D', '#2EC4B6', '#FF5F57', '#33D17A', '#E9E3D0'];
  const PRESETS = {
    site: null,
    darkGr: { theme: 'dark', bg: '#0B0B0C', up: '#33D17A', down: '#FF5F57' }, darkMono: { theme: 'dark', bg: '#0B0B0C', up: '#E9E3D0', down: '#7D7A70' },
    lightGr: { theme: 'light', bg: '#FFFFFF', up: '#0F9F5A', down: '#E5484D' }, lightMono: { theme: 'light', bg: '#FFFFFF', up: '#6B6A63', down: '#1F1E1B' },
  };

  function mount(el, ctx) {
    const L = ctx.lang === 'en' ? 'en' : 'vi'; const T = (vi, en) => (L === 'vi' ? vi : en);
    const LWC = root.LightweightCharts, DATA = root.BCChartData, IND = root.BCIndicators;
    const S = ctx.store; const sig = ctx.signal;
    const on = (t, ev, fn, o) => t.addEventListener(ev, fn, Object.assign({ signal: sig }, o || {}));
    const auto = S.get('autosave', null);
    const st = {
      sym: resolveSym(ctx.param('tsym') || ctx.param('sym')) || (auto && auto.symbol) || 'btc',
      mainTf: 5, htfTf: 0, htf2Tf: 0, speed: C.DEFAULT_SPEED, playing: false, live: false,
      costs: Object.assign({}, C.DEFAULT_COSTS, S.get('costs', {})), acct: C.newAccount(),
      inds: { main: [], htf: [], htf2: [] }, customTfs: S.get('custom-tfs-v1', []).filter((x) => x && x.minutes),
      layout: S.get('layout', 'stacked'), barStyle: S.get('barstyle', 'candles'), sessLines: S.get('sessionlines', '0') === '1',
      prefs: S.get('chart-prefs', {}), code: { main: [], htf: [], htf2: [] }, orderType: 'market', sizeUsd: 1000, autoSize: false, loading: false,
    };
    const symOf = () => SYM_BY_K[st.sym];
    let draws = null; let src = [], cur = -1, srcTf = 5, range = null, fetching = null, srcDone = false, loadSeq = 0;

    // ---------------- DOM ----------------
    const tfOpts = (list, sel, prefix) => list.map((m) => `<option value="${m}"${m === sel ? ' selected' : ''}>${prefix && m ? prefix + ' ' : ''}${m ? C.tfLabel(m) : (prefix ? prefix + ' ' : '') + 'Off'}</option>`).join('')
      + (st.customTfs.length ? `<optgroup label="${T('Tuỳ chỉnh', 'Custom')}">${st.customTfs.map((c) => `<option value="${c.minutes}"${c.minutes === sel ? ' selected' : ''}>${prefix ? prefix + ' ' : ''}${esc(c.label)}</option>`).join('')}</optgroup>` : '')
      + `<option value="add">${T('+ Khung tuỳ chỉnh…', '+ Custom timeframe…')}</option>` + (st.customTfs.length ? `<option value="del">${T('✕ Xoá khung tuỳ chỉnh…', '✕ Delete custom timeframe…')}</option>` : '');
    const GROUP_LABEL = { commodity: T('Hàng hoá', 'Commodities'), forex: 'Forex', index: T('Chỉ số', 'Indices'), vn: T('Cổ phiếu VN', 'VN stocks'), us: T('Cổ phiếu Mỹ', 'US stocks') };
    const optLabel = (s) => (s.proxy ? (s.label === 'PAXG' ? 'PAXG · ' + T('vàng token', 'gold token') : s.label + ' · PAXG') : s.label);
    const optTitle = (s) => (s.feed ? ` title="${esc(s.name[L === 'vi' ? 1 : 0])}"` : '');
    const symOpts = () => `<optgroup label="Crypto">${SYMS.filter((s) => s.g === 'crypto').map((s) => `<option value="${s.k}">${s.label}</option>`).join('')}</optgroup>`
      + ['commodity', 'forex', 'index', 'vn', 'us'].map((g) => { const list = SYMS.filter((s) => s.g === g); return list.length ? `<optgroup label="${GROUP_LABEL[g]}">${list.map((s) => `<option value="${s.k}"${optTitle(s)}>${esc(optLabel(s))}</option>`).join('')}</optgroup>` : ''; }).join('')
      + (LOCKED.length ? `<optgroup label="${T('Cần nguồn dữ liệu bản quyền', 'Needs a licensed feed')}">${LOCKED.map((s) => `<option disabled>${s}</option>`).join('')}</optgroup>` : '');
    const indOpts = () => IND_TYPES.filter((id) => IND && IND.BY_ID[id]).map((id) => `<option value="${id}">${esc(IND.BY_ID[id].short || id)}</option>`).join('');
    const indBlock = (pane, title, hint) => `<details class="trn-sec" open><summary>${title}</summary>
        <div class="trn-ind-add"><select data-ind-type="${pane}" aria-label="${T('Loại chỉ báo', 'Indicator type')}">${indOpts()}</select><input data-ind-par="${pane}" placeholder="20" aria-label="${T('Tham số', 'Parameters')}"><button type="button" class="trn-btn" data-act="ind-add" data-pane="${pane}">+ ${T('Thêm', 'Add')}</button></div>
        <p class="trn-hint" data-ind-hint="${pane}">${hint || ''}</p><button type="button" class="trn-btn trn-wide trn-code-btn" data-act="code-open" data-pane="${pane}">&lt;/&gt; ${T('Chỉ báo custom / Pine', 'Custom / Pine indicator')}</button><ul class="trn-ind-list" data-ind-list="${pane}"></ul></details>`;
    // ---- drawing toolbar markup (behaviour in the "drawing tools" section further down) ----
    const DI18N = (() => { try { return JSON.parse(document.getElementById('ch-i18n').textContent); } catch (e) { return {}; } })();
    const DP = Object.assign({ magnet: false, hidden: false, locked: false, labels: false, favbar: true, tools: true, favs: DEF_FAVS.slice(), last: {}, style: {} }, S.get('draw-prefs', {}) || {});
    const saveDP = () => S.set('draw-prefs', DP);
    const ico = (k) => `<svg class="trn-ic" aria-hidden="true"><use href="#i-${k}"/></svg>`;
    const toolIc = (t) => ico(t === 'cursor' ? 'cursor' : 't-' + t);
    const toolName = (t) => DI18N['tool_' + t] || t;
    const groupOf = (t) => DRAW_GROUPS.find((g) => g[1].includes(t));
    const lastOf = (g) => (DP.last[g[0]] && g[1].includes(DP.last[g[0]]) ? DP.last[g[0]] : g[1][0]);
    function toolHint(t) {
      if (t === 'long' || t === 'short') return T('Bấm giá vào lệnh, rồi giá SL — TP tự đặt 2R; kéo 3 mức để chỉnh, rồi “BUY/SELL theo hình”', 'Click the entry, then the stop — TP starts at 2R; drag the 3 levels, then “BUY/SELL from tool”');
      if (t === 'measure') return T('Kéo để đo Δ giá, %, số nến, thời gian, volume (hoặc Shift + kéo)', 'Drag to measure Δ price, %, bars, time, volume (or Shift + drag)');
      if (t === 'cursor') return T('Chọn, kéo, sửa hình vẽ · bấm đúp để sửa chi tiết', 'Select, move and edit drawings · double-click for details');
      const n = ((root.BCDrawings && root.BCDrawings.TOOLS[t]) || {}).n;
      if (n === 'free') return T('Giữ và kéo để vẽ tay', 'Hold and drag to draw freehand');
      if (n === Infinity) return T('Bấm từng điểm; bấm đúp hoặc Enter để xong', 'Click each point; double-click or Enter to finish');
      if (n === 1) return T('Bấm 1 điểm trên biểu đồ', 'Click one point on the chart');
      return T(`Bấm ${n} điểm${n === 2 ? ' (hoặc kéo)' : ''}`, `Click ${n} points${n === 2 ? ' (or drag)' : ''}`);
    }
    const tipAttrs = (name, key, hint) => `aria-label="${esc(name)}" data-tip="${esc(name)}"${key ? ` data-key="${esc(key)}"` : ''}${hint ? ` data-hint="${esc(hint)}"` : ''}`;
    // [action, icon, tooltip, shortcut, short label]
    const DACTS = [
      ['undo', 'undo', T('Hoàn tác', 'Undo'), 'Ctrl+Z', T('Hoàn tác', 'Undo')], ['redo', 'redo', T('Làm lại', 'Redo'), 'Ctrl+Y', T('Làm lại', 'Redo')], null,
      ['magnet', 'magnet', T('Nam châm — điểm vẽ bám O/H/L/C của nến (giữ Ctrl để đảo tạm)', 'Magnet — points snap to candle O/H/L/C (hold Ctrl to invert)'), '', T('Nam châm', 'Magnet')],
      ['lock', 'lock', T('Khoá tất cả hình vẽ (không kéo nhầm)', 'Lock all drawings (no accidental moves)'), '', T('Khoá', 'Lock')],
      ['hide', 'eye', T('Ẩn / hiện tất cả hình vẽ (không xoá)', 'Hide / show all drawings (kept)'), 'Shift+D', T('Ẩn', 'Hide')],
      ['clear', 'trash', T('Xoá tất cả hình vẽ của mã này', 'Remove all drawings on this symbol'), '', T('Xoá hết', 'Clear')], null,
      ['favbar', 'star', T('Thanh công cụ yêu thích (ghim bằng ★ trong danh sách)', 'Favourite tools bar (pin with ★ in the lists)'), '', T('Yêu thích', 'Favs')],
      ['labels', 'list', T('Hiện / ẩn tên dưới biểu tượng', 'Show / hide names under the icons'), '', T('Tên', 'Labels')],
    ];
    function groupHtml(g) {
      const [id, list, vi, en] = g; const t = lastOf(g); const lbl = T(vi, en);
      const main = `<button type="button" class="trn-tb${list.length > 1 ? ' is-grp' : ''}" data-tool="${t}" data-g="${id}" aria-pressed="${t === 'cursor'}" ${tipAttrs(toolName(t), DRAW_KEYS[t], toolHint(t))}>${toolIc(t)}<span class="trn-tl">${esc(lbl)}</span></button>`;
      if (list.length < 2) return `<div class="trn-tg" data-group="${id}">${main}</div>`;
      return `<div class="trn-tg" data-group="${id}">${main}<button type="button" class="trn-tg-more" data-fly="${id}" aria-haspopup="menu" aria-expanded="false" ${tipAttrs(T(`${lbl} — ${list.length} công cụ`, `${lbl} — ${list.length} tools`), '', T('Bấm để xem tất cả (hoặc chuột phải vào nút)', 'Click for the full list (or right-click the button)'))}>${ico('chev-r')}</button></div>`;
    }
    function flyHtml(g) {
      const [id, list, vi, en] = g;
      return `<div class="trn-fly" data-flyg="${id}" role="menu" aria-label="${esc(T(vi, en))}" hidden><div class="trn-fly-h"><b>${esc(T(vi, en))}</b><span>${list.length} ${T('công cụ', 'tools')}</span><button type="button" class="trn-fly-x" data-flyclose aria-label="${T('Đóng', 'Close')}">✕</button></div>`
        + list.map((t) => `<div class="trn-fly-r"><button type="button" role="menuitem" class="trn-fly-pick" data-tool="${t}" aria-pressed="false">${toolIc(t)}<span class="trn-fly-n"><b>${esc(toolName(t))}</b><small>${esc(toolHint(t))}</small></span>${DRAW_KEYS[t] ? `<kbd>${DRAW_KEYS[t]}</kbd>` : ''}</button><button type="button" class="trn-fly-star" data-fav="${t}" aria-pressed="${DP.favs.includes(t)}" aria-label="${T('Ghim vào thanh yêu thích', 'Pin to the favourites bar')}: ${esc(toolName(t))}">★</button></div>`).join('') + '</div>';
    }
    const railHtml = () => `<div class="trn-tools" id="trn-rail" role="toolbar" aria-orientation="vertical" aria-label="${T('Công cụ vẽ', 'Drawing tools')}"><div class="trn-tools-in">`
      + DRAW_GROUPS.map(groupHtml).join('') + '<i class="trn-tsep"></i>'
      + DACTS.map((a) => (!a ? '<i class="trn-tsep"></i>' : `<button type="button" class="trn-tb trn-ta" data-dact="${a[0]}"${['magnet', 'lock', 'hide', 'favbar', 'labels'].includes(a[0]) ? ' aria-pressed="false"' : ''} ${tipAttrs(a[2], a[3])}>${ico(a[1])}<span class="trn-tl">${esc(a[4])}</span></button>`)).join('')
      + '</div>' + DRAW_GROUPS.filter((g) => g[1].length > 1).map(flyHtml).join('') + '</div>';
    el.innerHTML = `<div class="trn-app" data-layout="${st.layout}">
      <header class="trn-head">
        <div class="trn-row trn-row1"><b class="trn-title">Training</b>
          <button type="button" class="trn-btn" data-act="drawer" aria-label="${T('Bảng lệnh', 'Order panel')}">▯ ${T('Lệnh', 'Trade')}</button>
          <button type="button" class="trn-btn trn-sq" data-act="help" aria-label="${T('Hướng dẫn', 'Help')}">?</button>
          <select class="trn-sel" id="trn-sym" aria-label="${T('Mã', 'Symbol')}">${symOpts()}</select>
          <select class="trn-sel" id="trn-tf" aria-label="${T('Khung chính', 'Main timeframe')}"></select>
          <select class="trn-sel" id="trn-htf" aria-label="HTF"></select>
          <select class="trn-sel" id="trn-htf2" aria-label="HTF2"></select>
          <select class="trn-sel trn-hide-m" id="trn-layout" aria-label="${T('Bố cục', 'Layout')}"><option value="stacked">▤ ${T('2 dòng', '2 rows')}</option><option value="cols">▥ ${T('2 cột', '2 cols')}</option><option value="cols3">▥ ${T('3 cột', '3 cols')}</option></select>
          <select class="trn-sel trn-show-m" id="trn-mlayout" aria-label="${T('Bố cục HTF', 'HTF layout')}"><option value="split">${T('2 cột', '2 cols')}</option><option value="rows">${T('3 hàng', '3 rows')}</option></select>
        </div>
        <div class="trn-row trn-row2">
          <button type="button" class="trn-btn trn-show-m trn-draw-btn" data-act="tools" aria-pressed="false" aria-controls="trn-rail" title="${T('Hiện/ẩn thanh công cụ vẽ', 'Show/hide the drawing toolbar')}">✎ ${T('Vẽ', 'Draw')}</button>
          <button type="button" class="trn-btn" data-act="y" title="${T('Tự co giãn trục giá', 'Auto-fit price scale')}">⛶ Y</button>
          <select class="trn-sel" id="trn-bars" aria-label="${T('Kiểu nến', 'Bar style')}"><option value="candles">🕯️ ${T('Nến', 'Candles')}</option><option value="heikin">📊 Heikin</option><option value="line">📈 Line</option><option value="bars">▏ Bars</option></select>
          <button type="button" class="trn-btn" data-act="sess" aria-pressed="${st.sessLines}" title="${T('Đường mở phiên Á / Âu / Mỹ', 'Asia / Europe / US session opens')}">${T('Phiên', 'Sessions')}</button>
          <button type="button" class="trn-btn trn-play" data-act="play" title="${T('Chạy / dừng (Space)', 'Play / pause (Space)')}">▶ Play</button>
          <button type="button" class="trn-btn" data-act="step" title="${T('Một nến (→)', 'One bar (→)')}">Step</button>
          <select class="trn-sel" id="trn-speed" aria-label="${T('Tốc độ', 'Speed')}">${C.SPEEDS.map((s) => `<option value="${s}"${s === C.DEFAULT_SPEED ? ' selected' : ''}>${s}×</option>`).join('')}</select>
          <button type="button" class="trn-btn trn-live-btn" data-act="live">📡 Demo Live</button>
          <button type="button" class="trn-btn trn-reset-live" data-act="live-reset" hidden>↺ ${T('Reset tài khoản demo', 'Reset demo account')}</button>
          <button type="button" class="trn-btn trn-sq" data-act="settings" title="${T('Cài đặt biểu đồ', 'Chart settings')}" aria-label="${T('Cài đặt biểu đồ', 'Chart settings')}">⚙</button>
        </div>
        <div class="trn-row trn-row3">
          <input type="datetime-local" id="trn-date" aria-label="${T('Nhảy tới thời điểm', 'Jump to time')}">
          <button type="button" class="trn-btn" data-act="jump">Jump</button><button type="button" class="trn-btn" data-act="random">Random</button><button type="button" class="trn-btn" data-act="stop">Stop</button>
          <span class="trn-status" id="trn-status">${T('Chưa có vị thế', 'No position')}</span><b class="trn-eq" id="trn-eq">${C.fmtMoney(C.INITIAL_EQUITY)}</b>
          <span class="trn-badge" id="trn-badge" hidden></span>
        </div>
      </header>
      <section class="trn-main">${railHtml()}<div class="trn-chart" id="trn-chart-main"></div><canvas class="trn-sess" id="trn-sess"></canvas><div class="trn-load" id="trn-load" hidden></div><div class="trn-cd" id="trn-cd" hidden></div><div class="trn-props" id="trn-props" role="toolbar" aria-label="${T('Thuộc tính hình vẽ', 'Drawing properties')}" hidden></div><div class="trn-dhint" id="trn-dhint" role="status" hidden></div><div class="trn-favs" id="trn-favs" role="toolbar" aria-label="${T('Công cụ yêu thích', 'Favourite tools')}" hidden></div></section>
      <div class="trn-colrz" id="trn-colrz" role="separator" aria-orientation="vertical"></div>
      <div class="trn-rz" id="trn-rz" role="separator" aria-orientation="horizontal"><i></i></div>
      <section class="trn-htf" id="trn-htf-row"><div class="trn-hpane" data-pane="htf"><span class="trn-cap"></span><div class="trn-chart" id="trn-chart-htf"></div></div><div class="trn-hpane" data-pane="htf2"><span class="trn-cap"></span><div class="trn-chart" id="trn-chart-htf2"></div></div></section>
      <div class="trn-backdrop" data-act="drawer-close"></div>
      <aside class="trn-side" id="trn-side" aria-label="${T('Bảng lệnh', 'Order panel')}">
        <details class="trn-sec" open><summary>${T('Đặt lệnh', 'Place order')}</summary>
          <div class="trn-seg" role="tablist">${['market', 'limit', 'stop'].map((k) => `<button type="button" role="tab" data-ot="${k}" aria-selected="${k === 'market'}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>
          <label class="trn-f"><span>Size USD</span><input id="trn-size" type="number" min="0" step="100" value="1000" inputmode="decimal"></label>
          <label class="trn-f" id="trn-trig-row" hidden><span>Trigger</span><input id="trn-trig" type="number" step="any" placeholder="${T('giá kích hoạt', 'trigger price')}" inputmode="decimal"></label>
          <label class="trn-f"><span>SL</span><input id="trn-sl" type="number" step="any" placeholder="stop loss" inputmode="decimal"></label>
          <label class="trn-f"><span>TP</span><input id="trn-tp" type="number" step="any" placeholder="take profit" inputmode="decimal"></label>
          <div class="trn-riskhead"><span>${T('Tự tính khối lượng theo Risk % (cần SL)', 'Auto size from risk % (needs SL)')}</span><span class="trn-pill2" id="trn-rbase"><button type="button" data-rb="initial">${T('Vốn gốc', 'Initial')}</button><button type="button" data-rb="current">${T('Vốn hiện tại', 'Current')}</button></span></div>
          <div class="trn-chips" id="trn-chips">${C.RISK_CHIPS.map((p) => `<button type="button" data-rp="${p}">${p}%</button>`).join('')}</div>
          <p class="trn-info" id="trn-rinfo"></p><p class="trn-info" id="trn-prev"></p>
          <div class="trn-bs"><button type="button" class="trn-buy" data-act="buy">BUY (B)</button><button type="button" class="trn-sell" data-act="sell">SELL (S)</button></div>
          <button type="button" class="trn-flat" data-act="flat">FLAT (F)</button>
          <div class="trn-pos" id="trn-pos"></div>
        </details>
        <details class="trn-sec" open><summary id="trn-pend-h">${T('Lệnh chờ', 'Pending orders')} (0)</summary><ul class="trn-list" id="trn-pend"></ul></details>
        ${indBlock('main', T('Chỉ báo', 'Indicators'))}
        ${indBlock('htf', T('Chỉ báo HTF', 'HTF indicators'), T('Vẽ trên pane HTF — bật HTF ở thanh trên để thấy.', 'Drawn on the HTF pane — turn HTF on in the top bar to see it.'))}
        ${indBlock('htf2', T('Chỉ báo HTF2', 'HTF2 indicators'), T('Vẽ trên pane HTF2 — bật HTF2 ở thanh trên để thấy.', 'Drawn on the HTF2 pane — turn HTF2 on in the top bar to see it.'))}
        <details class="trn-sec" open><summary id="trn-tr-h">${T('Lệnh đã đóng', 'Closed trades')} (0)</summary><ul class="trn-list" id="trn-trades"></ul></details>
        <details class="trn-sec"><summary>${T('Phí & trượt giá', 'Fees & slippage')}</summary>
          <label class="trn-f"><span>${T('Phí % mỗi chiều', 'Fee % per side')}</span><input id="trn-fee" type="number" min="0" step="0.01" value="${st.costs.feePct}"></label>
          <label class="trn-f"><span>${T('Trượt giá bps', 'Slippage bps')}</span><input id="trn-slip" type="number" min="0" step="0.5" value="${st.costs.slipBps}"></label>
          <p class="trn-hint">${T('Áp cho cả vào và ra lệnh market; chạm SL/TP cũng tính trượt giá.', 'Applied to market entries and exits; SL/TP hits pay slippage too.')}</p></details>
        <details class="trn-sec"><summary>${T('Phiên đã lưu', 'Saved sessions')}</summary><button type="button" class="trn-btn trn-wide" data-act="save-sess">${T('Lưu phiên hiện tại', 'Save current')}</button><ul class="trn-list" id="trn-sess-list"></ul></details>
      </aside>
      <nav class="trn-mbar" aria-label="${T('Thanh lệnh nhanh', 'Quick order bar')}">
        <div class="trn-mrow"><span>KL $</span><button type="button" class="trn-mstep" data-step="-1" aria-label="−">−</button><input id="trn-msize" type="number" min="0" step="100" value="1000" inputmode="decimal" aria-label="Size USD"><button type="button" class="trn-mstep" data-step="1" aria-label="+">+</button>
          ${[500, 1000, 5000].map((v) => `<button type="button" class="trn-mchip" data-ms="${v}">${v >= 1000 ? v / 1000 + 'k' : v}</button>`).join('')}</div>
        <div class="trn-mrow"><button type="button" class="trn-buy" data-act="mbuy">BUY</button><button type="button" class="trn-sell" data-act="msell">SELL</button><button type="button" class="trn-flat" data-act="flat">FLAT</button><button type="button" class="trn-btn trn-mplay" data-act="play" aria-label="Play">▶</button><button type="button" class="trn-btn" data-act="step" aria-label="Step">⏭</button></div>
      </nav>
      <div class="trn-ctx" id="trn-ctx" role="menu" hidden></div>
      <div class="trn-modal" id="trn-modal" role="dialog" aria-modal="true" hidden><div class="trn-dlg" id="trn-dlg"></div></div>
      <div class="trn-toast" id="trn-toast" role="status" hidden></div>
      <div class="trn-tip" id="trn-tip" role="tooltip" hidden></div>
    </div>`;
    const app = el.firstElementChild; const $ = (s) => app.querySelector(s);
    $('#trn-sym').value = st.sym; $('#trn-layout').value = st.layout; $('#trn-bars').value = st.barStyle; $('#trn-mlayout').value = S.get('mobile-htf-layout-v1', 'split');
    app.dataset.mlayout = $('#trn-mlayout').value;
    function renderTfSelects() { $('#trn-tf').innerHTML = tfOpts(C.TF_LIST, st.mainTf); $('#trn-htf').innerHTML = tfOpts(C.HTF_LIST, st.htfTf, 'HTF'); $('#trn-htf2').innerHTML = tfOpts(C.HTF_LIST, st.htf2Tf, 'HTF2'); }
    renderTfSelects();

    // ---------------- toast / modal / menus ----------------
    let toastT = 0;
    function toast(msg) { const t = $('#trn-toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, C.TOAST_MS); }
    function modal(html, cls) { const m = $('#trn-modal'); $('#trn-dlg').className = 'trn-dlg ' + (cls || ''); $('#trn-dlg').innerHTML = html; m.hidden = false; return $('#trn-dlg'); }
    const closeModal = () => { $('#trn-modal').hidden = true; $('#trn-dlg').innerHTML = ''; };
    on($('#trn-modal'), 'click', (e) => { if (e.target.id === 'trn-modal' || e.target.closest('[data-close]')) closeModal(); });
    const hideCtx = () => { $('#trn-ctx').hidden = true; };

    // ---------------- theme ----------------
    const css = (n, fb) => (getComputedStyle(document.documentElement).getPropertyValue(n) || '').trim() || fb;
    function theme() {
      const p = st.prefs; const pre = p.preset && PRESETS[p.preset];
      const bg = p.bg || (pre && pre.bg) || css('--color-surface-1', '#141416');
      const light = C.isLightBg(bg);
      return {
        bg, text: p.text || (light ? '#3B3A36' : css('--color-ink-3', '#B9B4A6')), grid: p.grid || (light ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.05)'),
        border: light ? 'rgba(0,0,0,.12)' : css('--color-hairline', '#2A2A2E'), up: p.up || (pre && pre.up) || css('--color-up', '#33D17A'), down: p.down || (pre && pre.down) || css('--color-down', '#FF5F57'),
        accent: css('--color-accent', '#FFC72C'), muted: light ? '#77756C' : '#8F8B80',
      };
    }
    const alpha = (hex, a) => { if (!/^#/.test(hex)) return hex; const m = hex.slice(1); const f = m.length === 3 ? m.split('').map((c) => c + c).join('') : m; return `rgba(${parseInt(f.slice(0, 2), 16)},${parseInt(f.slice(2, 4), 16)},${parseInt(f.slice(4, 6), 16)},${a})`; };

    // ---------------- panes ----------------
    const panes = {};
    function chartOpts(TH, key) {
      const p = st.prefs;
      return {
        autoSize: true, layout: { background: { type: LWC.ColorType.Solid, color: TH.bg }, textColor: TH.text, fontSize: 11, attributionLogo: key === 'main', panes: { separatorColor: TH.border } },
        grid: { vertLines: { color: TH.grid, visible: p.gridV !== false }, horzLines: { color: TH.grid, visible: p.gridH !== false } },
        crosshair: { mode: { normal: 0, magnet: 1, ohlc: 3 }[p.crosshair || 'normal'] || 0 },
        rightPriceScale: { borderColor: TH.border, mode: { normal: 0, log: 1, pct: 2, idx: 3 }[p.scale || 'normal'] || 0 },
        timeScale: { borderColor: TH.border, timeVisible: true, secondsVisible: false, rightOffset: C.RIGHT_OFFSET, shiftVisibleRangeOnNewBar: true },
        localization: { locale: L === 'vi' ? 'vi-VN' : 'en-US', priceFormatter: (v) => v.toFixed(prec()) },
      };
    }
    const prec = () => { const b = panes.main && panes.main.bars[panes.main.bars.length - 1]; return b ? C.pricePrecision(b.close, false) : 2; };
    function makePane(key) {
      const box = $('#trn-chart-' + key); const TH = theme();
      const chart = LWC.createChart(box, chartOpts(TH, key));
      const p = { key, box, chart, bars: [], hist: [], series: null, alt: null, vol: null, inds: [], markers: null, lines: [], dirtyFrom: -1 };
      p.series = chart.addSeries(LWC.CandlestickSeries, { upColor: TH.up, downColor: TH.down, borderVisible: !!st.prefs.border, wickUpColor: TH.up, wickDownColor: TH.down, borderUpColor: TH.up, borderDownColor: TH.down, lastValueVisible: st.prefs.lastLine !== false, priceLineVisible: st.prefs.lastLine !== false });
      p.vol = chart.addSeries(LWC.HistogramSeries, { priceScaleId: 'vol', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false, visible: st.prefs.volume !== false });
      chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
      p.markers = LWC.createSeriesMarkers(p.series, []);
      panes[key] = p; return p;
    }
    function applyTheme() {
      const TH = theme();
      for (const p of Object.values(panes)) {
        p.chart.applyOptions(chartOpts(TH, p.key));
        p.series.applyOptions({ upColor: TH.up, downColor: TH.down, wickUpColor: st.prefs.wickUp || TH.up, wickDownColor: st.prefs.wickDown || TH.down, borderVisible: !!st.prefs.border, borderUpColor: TH.up, borderDownColor: TH.down, lastValueVisible: st.prefs.lastLine !== false, priceLineVisible: st.prefs.lastLine !== false });
        p.vol.applyOptions({ visible: st.prefs.volume !== false });
        setPaneData(p);
      }
      drawSessions();
    }
    const tfOfPane = (k) => (k === 'main' ? st.mainTf : k === 'htf' ? st.htfTf : st.htf2Tf);
    const activePanes = () => ['main', 'htf', 'htf2'].filter((k) => tfOfPane(k) > 0).map((k) => panes[k]);
    const volPoint = (b, TH) => ({ time: b.time, value: b.volume, color: alpha(b.close >= b.open ? TH.up : TH.down, 0.35) });
    function displayBars(p) { return st.barStyle === 'heikin' ? C.heikinAshi(p.bars) : p.bars; }
    function ensureStyleSeries(p) {
      const TH = theme(); const want = st.barStyle === 'line' ? 'line' : st.barStyle === 'bars' ? 'bars' : null;
      if (p.altKind !== want) {
        if (p.alt) { p.chart.removeSeries(p.alt); p.alt = null; }
        if (want === 'line') p.alt = p.chart.addSeries(LWC.LineSeries, { color: TH.accent, lineWidth: 2, priceLineVisible: false });
        if (want === 'bars') p.alt = p.chart.addSeries(LWC.BarSeries, { upColor: TH.up, downColor: TH.down, priceLineVisible: false });
        p.altKind = want;
        p.series.applyOptions({ visible: !want });
      }
    }
    function setPaneData(p) {
      ensureStyleSeries(p); const TH = theme(); const db = displayBars(p);
      p.series.setData(db.map((b) => ({ time: b.time, open: b.open, high: b.high, low: b.low, close: b.close })));
      p.vol.setData(p.bars.map((b) => volPoint(b, TH)));
      if (p.alt) p.alt.setData(st.barStyle === 'line' ? p.bars.map((b) => ({ time: b.time, value: b.close })) : p.bars.map((b) => ({ time: b.time, open: b.open, high: b.high, low: b.low, close: b.close })));
      renderInds(p, true); renderCode(p, true); p.dirtyFrom = -1;
    }
    function flushPane(p) {
      if (p.dirtyFrom < 0) return;
      const TH = theme(); const db = st.barStyle === 'heikin' ? C.heikinAshi(p.bars.slice(Math.max(0, p.dirtyFrom - 400))) : null;
      for (let i = p.dirtyFrom; i < p.bars.length; i++) {
        const b = p.bars[i]; const d = db ? db[db.length - (p.bars.length - i)] : b;
        p.series.update({ time: d.time, open: d.open, high: d.high, low: d.low, close: d.close }); p.vol.update(volPoint(b, TH));
        if (p.alt) p.alt.update(st.barStyle === 'line' ? { time: b.time, value: b.close } : { time: b.time, open: b.open, high: b.high, low: b.low, close: b.close });
      }
      renderInds(p, false, p.dirtyFrom); renderCode(p, false); p.dirtyFrom = -1;
    }

    // ---------------- custom / Pine code layers (chart code runner, ≤ 8 per pane, 8 s run budget) ----------------
    const PINE = root.BCPine; const CODE_MAX = 8, CODE_TIMEOUT = 8000;
    const CODE_SAMPLE = `// Custom indicator: same contract as the chart (onInit / onBar, ctx.ta, ctx.plot)
function onInit(ctx) {
  ctx.params.len = 21;
}
function onBar(bar, ctx) {
  ctx.plot('EMA ' + ctx.params.len, ctx.ta.ema(ctx.params.len), 'orange');
}`;
    function runCode(code, bars) { return PINE.runProgram(code, bars, { IND, lang: L, deadline: Date.now() + CODE_TIMEOUT }); }
    function renderCode(p, force) {
      if (!PINE) return; const list = st.code[p.key] || []; p.codeSer = p.codeSer || {};
      for (const uid of Object.keys(p.codeSer)) if (!list.find((x) => x.uid === uid)) { p.codeSer[uid].forEach((s) => p.chart.removeSeries(s)); delete p.codeSer[uid]; }
      if (!list.length || !p.bars.length) return;
      const lb = p.bars[p.bars.length - 1]; const fp = [st.sym, tfOfPane(p.key), p.bars.length, p.bars[0].time, lb.time, lb.close].join('|');
      if (!force && (fp === p.codeFp || Date.now() - (p.codeAt || 0) < 400)) return;
      p.codeFp = fp; p.codeAt = Date.now();
      for (const x of list) {
        let resp; try { resp = runCode(x.code, p.bars); x.err = ''; } catch (e) { x.err = PINE.codeErrText ? PINE.codeErrText(e, L) : String(e.message || e); continue; }
        const names = resp.order || Object.keys(resp.manual || {}); const ser = p.codeSer[x.uid] || (p.codeSer[x.uid] = []);
        while (ser.length > names.length) p.chart.removeSeries(ser.pop());
        names.forEach((nm, j) => { const cfg = resp.manualConfig[nm] || {}; if (!ser[j]) ser[j] = p.chart.addSeries(cfg.type === 'histogram' ? LWC.HistogramSeries : LWC.LineSeries, { color: cfg.color || '#FFC72C', lineWidth: cfg.lineWidth || 1, priceLineVisible: false, lastValueVisible: false, title: nm }, cfg.pane ? Math.min(cfg.pane, 3) : 0); ser[j].setData(resp.manual[nm].map((d) => (d.value == null ? { time: d.time } : d))); });
      }
    }
    function codeModal(paneKey, uid) {
      if (!PINE) return toast(T('Thiếu bộ chạy code của biểu đồ', 'Chart code runner missing'));
      const cur0 = uid ? st.code[paneKey].find((x) => x.uid === uid) : null;
      if (!cur0 && st.code[paneKey].length >= CODE_MAX) return toast(T(`Tối đa ${CODE_MAX} lớp code mỗi pane`, `At most ${CODE_MAX} code layers per pane`));
      const dlg = modal(`<div class="trn-dlg-h"><b>&lt;/&gt; ${T('Chỉ báo custom / Pine', 'Custom / Pine indicator')} — ${paneKey.toUpperCase()}</b><button type="button" class="trn-btn" data-close aria-label="${T('Đóng', 'Close')}">✕</button></div>
        <div class="trn-form"><label class="trn-f2"><span>${T('Tên', 'Name')}</span><input data-cn value="${esc(cur0 ? cur0.name : 'Custom ' + (st.code[paneKey].length + 1))}"></label>
        <textarea class="trn-code" data-cc spellcheck="false">${esc(cur0 ? cur0.code : CODE_SAMPLE)}</textarea><p class="trn-hint dn" data-ce></p>
        <p class="trn-hint">${T('Chạy trên nến của pane và tự chạy lại khi có nến mới. Tối đa 8 lớp mỗi pane, 8 giây mỗi lần chạy. Chỉ lưu mã nguồn.', 'Runs on the pane’s bars and re-runs on every new bar. At most 8 layers per pane, 8 seconds per run. Only the source is saved.')}</p></div>
        <div class="trn-dlg-f"><span class="trn-grow"></span><button type="button" class="trn-btn" data-close>${T('Huỷ', 'Cancel')}</button><button type="button" class="trn-btn trn-btn-accent" data-ok>${T('Áp dụng', 'Apply')}</button></div>`, 'trn-codedlg');
      dlg.querySelector('[data-ok]').addEventListener('click', () => {
        const code = dlg.querySelector('[data-cc]').value; const name = dlg.querySelector('[data-cn]').value.trim() || 'Custom';
        try { runCode(code, (panes[paneKey] && panes[paneKey].bars.length ? panes[paneKey].bars : panes.main.bars).slice(-500)); } catch (e) { dlg.querySelector('[data-ce]').textContent = PINE.codeErrText ? PINE.codeErrText(e, L) : String(e.message || e); return; }
        if (cur0) { cur0.code = code; cur0.name = name; } else st.code[paneKey].push({ uid: 'c' + Date.now().toString(36), name, code });
        const p = panes[paneKey]; if (p && tfOfPane(paneKey)) renderCode(p, true); renderIndList(paneKey); scheduleSave(); closeModal();
      });
    }


    // ---------------- indicators ----------------
    const PANE_IND = { main: 'main', htf: 'htf', htf2: 'htf2' };
    function indParams(id, text) {
      const def = IND.BY_ID[id]; const p = IND.defaults(id); const nums = String(text || '').split(',').map((x) => x.trim()).filter((x) => x !== '' && isFinite(+x)).map(Number);
      const numeric = def.inputs.filter((i) => i.t === 'int' || i.t === 'float'); numeric.forEach((inp, i) => { if (nums[i] != null) p[inp.k] = inp.t === 'int' ? Math.round(nums[i]) : nums[i]; });
      return p;
    }
    function indLabel(x) { const def = IND.BY_ID[x.id]; const vals = def.inputs.filter((i) => i.t === 'int' || i.t === 'float').map((i) => x.p[i.k]); return (def.short || x.id) + (vals.length ? ' ' + vals.join(',') : ''); }
    function addInd(paneKey, id, text, color) {
      if (!IND || !IND.BY_ID[id]) return;
      const list = st.inds[paneKey]; const x = { id, p: indParams(id, text), color: color || IND_COLORS[list.length % IND_COLORS.length], uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 6) };
      list.push(x); const p = panes[PANE_IND[paneKey]]; if (p && tfOfPane(p.key)) renderInds(p, true); renderIndList(paneKey); scheduleSave();
    }
    function removeInd(paneKey, uid) {
      const list = st.inds[paneKey]; const i = list.findIndex((x) => x.uid === uid); if (i < 0) return;
      const p = panes[PANE_IND[paneKey]]; dropIndSeries(p, list[i]); list.splice(i, 1); if (p) renderInds(p, true); renderIndList(paneKey); scheduleSave();
    }
    function dropIndSeries(p, x) { if (!p) return; const r = p.inds.find((k) => k.uid === x.uid); if (r) { r.series.forEach((s) => p.chart.removeSeries(s)); p.inds.splice(p.inds.indexOf(r), 1); } }
    function renderInds(p, full, from) {
      if (!IND) return; const list = st.inds[p.key] || [];
      for (const r of p.inds.slice()) if (!list.find((x) => x.uid === r.uid)) { r.series.forEach((s) => p.chart.removeSeries(s)); p.inds.splice(p.inds.indexOf(r), 1); }
      let sub = 0;
      for (const x of list) {
        const def = IND.BY_ID[x.id]; let r = p.inds.find((k) => k.uid === x.uid);
        const paneIdx = def.pane === 'own' ? ++sub : 0;
        if (!r) {
          r = { uid: x.uid, series: [], keys: [] };
          def.plots.filter((pl) => !pl.t || ['line', 'step', 'sparse', 'dots', 'hist'].includes(pl.t)).forEach((pl, j) => {
            const color = j ? IND_COLORS[(IND_COLORS.indexOf(x.color) + j) % IND_COLORS.length] : x.color;
            const s = pl.t === 'hist' ? p.chart.addSeries(LWC.HistogramSeries, { color: alpha(color, 0.6), priceLineVisible: false, lastValueVisible: false }, paneIdx)
              : p.chart.addSeries(LWC.LineSeries, { color, lineWidth: x.width || (pl.w > 1 ? 2 : 1), priceLineVisible: false, lastValueVisible: false, lineType: pl.t === 'step' ? 1 : 0, crosshairMarkerVisible: false }, paneIdx);
            r.series.push(s); r.keys.push(pl.k);
          });
          if (def.levels && paneIdx) { const lv = def.levels(x.p) || []; lv.forEach((v) => r.series[0] && r.series[0].createPriceLine({ price: v, color: alpha(theme().muted, 0.6), lineWidth: 1, lineStyle: 2, axisLabelVisible: false })); }
          p.inds.push(r); full = true;
        }
        let out; try { out = def.calc(p.bars, x.p, { tfSec: tfOfPane(p.key) * 60 }) || {}; } catch (e) { out = {}; }
        r.keys.forEach((k, j) => {
          const arr = out[k] || []; const s = r.series[j];
          if (full || from == null) s.setData(p.bars.map((b, i) => (arr[i] == null || !isFinite(arr[i]) ? { time: b.time } : { time: b.time, value: arr[i] })));
          else for (let i = Math.max(0, from); i < p.bars.length; i++) s.update(arr[i] == null || !isFinite(arr[i]) ? { time: p.bars[i].time } : { time: p.bars[i].time, value: arr[i] });
        });
      }
    }
    function renderIndList(paneKey) {
      const ul = $(`[data-ind-list="${paneKey}"]`); if (!ul) return;
      ul.innerHTML = st.code[paneKey].map((x) => `<li><i class="trn-code-dot"></i><span>&lt;/&gt; ${esc(x.name)}${x.err ? ` <small class="dn">${esc(x.err)}</small>` : ''}</span><button type="button" data-act="code-edit" data-pane="${paneKey}" data-uid="${x.uid}" aria-label="${T('Sửa', 'Edit')}">✎</button><button type="button" data-act="code-del" data-pane="${paneKey}" data-uid="${x.uid}" aria-label="${T('Gỡ', 'Remove')}">✕</button></li>`).join('') + st.inds[paneKey].map((x) => `<li><i style="background:${x.color}"></i><span>${esc(indLabel(x))}</span><button type="button" data-act="ind-set" data-pane="${paneKey}" data-uid="${x.uid}" aria-label="${T('Cài đặt', 'Settings')}">⚙</button><button type="button" data-act="ind-del" data-pane="${paneKey}" data-uid="${x.uid}" aria-label="${T('Gỡ', 'Remove')}">✕</button></li>`).join('');
    }
    function indHint(paneKey) {
      const id = $(`[data-ind-type="${paneKey}"]`).value; const def = IND && IND.BY_ID[id]; if (!def) return;
      const ins = def.inputs.filter((i) => i.t === 'int' || i.t === 'float');
      $(`[data-ind-par="${paneKey}"]`).placeholder = ins.map((i) => i.d).join(', ') || '—';
      if (paneKey === 'main') $('[data-ind-hint="main"]').textContent = ins.length ? ins.map((i) => `${i.l[L]} (${T('vd', 'e.g.')} ${i.d})`).join(', ') : T('Không có tham số', 'No parameters');
    }

    // ---------------- data ----------------
    const srcSec = () => srcTf * 60;
    function pickSrcTf() { return [st.mainTf, st.htfTf, st.htf2Tf].some(C.needs1m) ? 1 : 5; }
    async function symRange() {
      const s = symOf(); if (s.feed) return { first: s.first, last: Math.floor(Date.now() / 1000) };
      const cache = S.get('range-' + s.k, null);
      if (cache && Date.now() - cache.at < 7 * 864e5) return { first: cache.first, last: Math.floor(Date.now() / 1000) };
      const m = await DATA.getBars(s.id, '1M', { limit: 1000 });
      const first = m.length ? m[0].time : Math.floor(Date.now() / 1000) - 365 * 86400; S.set('range-' + s.k, { first, at: Date.now() });
      return { first, last: Math.floor(Date.now() / 1000) };
    }
    // feed symbols trade only part of the day (FX: weekends off; US 6.5 h; VN 3.75 h), so their page asks for a wider
    // calendar window and keeps the first n bars at or after fromSec (crypto trades 24/7: window = n bars exactly)
    const FEED_SPAN = { vn: 11, us: 7, index: 3, forex: 3, commodity: 3 };
    async function fetchSrc(fromSec, n) {
      const s = symOf(); const k = s.feed ? FEED_SPAN[s.g] || 3 : 1;
      const bars = await DATA.getBars(s.id, srcTf === 1 ? '1m' : '5m', { endSec: fromSec + n * srcSec() * k, limit: Math.min(5000, n * k) });
      return bars.filter((b) => b.time >= fromSec).slice(0, n);
    }
    // history for one pane: everything strictly before `endSec` at the pane's own timeframe
    async function paneHistory(tf, endSec, limit) {
      if (endSec <= range.first) return [];
      try { return await DATA.getBars(symOf().id, C.tfId(tf), { endSec, limit }); } catch (e) { return []; }
    }
    function setLoading(txt) { const n = $('#trn-load'); n.hidden = !txt; n.textContent = txt || ''; }
    async function loadAt(target, opt = {}) {
      const seq = ++loadSeq; pause(); st.loading = true; srcTf = pickSrcTf();
      const s = symOf(); setLoading(T('Đang tải ', 'Loading ') + s.label + ' ' + new Date(target * 1000).getUTCFullYear() + '…');
      try {
        if (!range) range = await symRange();
        const dayStart = Math.floor(target / 86400) * 86400; const srcStart = Math.max(dayStart, range.first);
        const need = Math.ceil((target - srcStart) / srcSec()) + 1000;
        let bars = []; let from = srcStart;
        while (bars.length < need) { const page = await fetchSrc(from, 1000); if (seq !== loadSeq) return; if (!page.length) break; bars = bars.concat(page); from = page[page.length - 1].time + srcSec(); if (page.length < 1000 || from > Date.now() / 1000) break; }
        if (!bars.length) throw new Error('empty');
        src = bars; srcDone = false; cur = 0; while (cur + 1 < src.length && src[cur + 1].time <= target) cur++;
        for (const k of ['main', 'htf', 'htf2']) {
          const tf = tfOfPane(k); const p = panes[k]; if (!tf) { p.bars = []; p.hist = []; continue; }
          const lim = k === 'main' ? C.MAIN_HIST_BARS : C.HTF_HIST_BARS;
          let hist, prefix = [];
          if (tf <= 1440) hist = await paneHistory(tf, srcStart, lim);
          else { const B = C.bucketStart(srcStart, tf, false); hist = await paneHistory(tf, B, lim); prefix = B < srcStart ? await paneHistory(1440, srcStart, Math.ceil((srcStart - B) / 86400) + 1) : []; prefix = prefix.filter((b) => b.time >= B); }
          if (seq !== loadSeq) return;
          p.hist = hist; p.bars = hist.map((b) => Object.assign({}, b)); for (const b of prefix) C.fold(p.bars, b, tf, false); for (let i = 0; i <= cur; i++) C.fold(p.bars, src[i], tf, false);
        }
        if (opt.resetAccount !== false) resetAccount();
        rebuildAll(true); setLoading('');
        st.loading = false; updateStatus();
      } catch (e) {
        st.loading = false; setLoading(''); if (seq === loadSeq) toast(T('Không tải được dữ liệu: ', 'Could not load data: ') + (e.message || e));
      }
    }
    async function extendSrc() {
      if (fetching || srcDone || !src.length) return fetching;
      fetching = (async () => {
        try { const page = await fetchSrc(src[src.length - 1].time + srcSec(), 1000); if (page.length) src = src.concat(page); if (page.length < 1000) srcDone = true; } catch (e) { /* retry on next step */ }
        fetching = null;
      })();
      return fetching;
    }
    function resetAccount() { st.acct = C.newAccount(); refreshLists(); }

    // ---------------- render ----------------
    function rebuildAll(fit) {
      layoutPanes();
      for (const k of ['main', 'htf', 'htf2']) { const p = panes[k]; if (!tfOfPane(k)) { p.series.setData([]); p.vol.setData([]); if (p.alt) p.alt.setData([]); renderInds(p, true); continue; } setPaneData(p); if (fit) fitPane(p); }
      renderMarkers(); renderLines(); drawSessions();
    }
    function fitPane(p) {
      const n = p.bars.length; const zoom = S.get('zoom-' + p.key, 0);
      const vis = zoom >= 5 ? zoom : C.VISIBLE_BARS; p.chart.timeScale().setVisibleLogicalRange({ from: n - vis, to: n + C.RIGHT_OFFSET });
      p.chart.priceScale('right').applyOptions({ autoScale: true });
    }
    function resetScales() { activePanes().forEach((p) => p.chart.priceScale('right').applyOptions({ autoScale: true })); }
    function layoutPanes() {
      const htfOn = st.htfTf > 0, htf2On = st.htf2Tf > 0;
      app.dataset.htf = htfOn || htf2On ? '1' : '0';
      app.querySelector('[data-pane="htf"]').hidden = !htfOn; app.querySelector('[data-pane="htf2"]').hidden = !htf2On;
      app.querySelector('[data-pane="htf"] .trn-cap').textContent = 'HTF ' + C.tfLabel(st.htfTf);
      app.querySelector('[data-pane="htf2"] .trn-cap').textContent = 'HTF2 ' + C.tfLabel(st.htf2Tf);
      applyLayoutVars();
    }
    function renderMarkers() {
      const p = panes.main; const TH = theme(); const tf = st.mainTf; const ms = [];
      const all = st.acct.trades.filter((x) => x.sym === st.sym);
      for (const x of all) {
        ms.push({ time: C.bucketStart(x.entryTime, tf), position: x.side > 0 ? 'belowBar' : 'aboveBar', shape: x.side > 0 ? 'arrowUp' : 'arrowDown', color: x.side > 0 ? TH.up : TH.down, text: x.side > 0 ? 'L' : 'S' });
        ms.push({ time: C.bucketStart(x.exitTime, tf), position: x.side > 0 ? 'aboveBar' : 'belowBar', shape: 'circle', color: x.pnl >= 0 ? TH.up : TH.down, text: `${x.reason} ${x.pnl >= 0 ? '+' : '-'}${Math.round(Math.abs(x.pnl))}` });
      }
      const pos = st.acct.pos; if (pos) ms.push({ time: C.bucketStart(pos.time, tf), position: pos.side > 0 ? 'belowBar' : 'aboveBar', shape: pos.side > 0 ? 'arrowUp' : 'arrowDown', color: pos.side > 0 ? TH.up : TH.down, text: pos.side > 0 ? 'L' : 'S' });
      const last = p.bars.length ? p.bars[p.bars.length - 1].time : 0;
      p.markers.setMarkers(ms.filter((m) => m.time <= last).sort((a, b) => a.time - b.time));
    }
    // price lines on every active pane: entry, SL, TP, pending orders (sparse dots)
    function lineDefs() {
      const TH = theme(); const out = []; const pos = st.acct.pos;
      if (pos) {
        out.push({ k: 'entry', price: pos.entry, color: TH.accent, title: (pos.side > 0 ? 'LONG ' : 'SHORT ') + C.sig4(pos.qty), style: 0 });
        if (pos.sl != null) out.push({ k: 'sl', price: pos.sl, color: TH.down, title: 'SL', style: 2, drag: true });
        if (pos.tp != null) out.push({ k: 'tp', price: pos.tp, color: TH.up, title: 'TP', style: 2, drag: true });
      }
      for (const o of st.acct.pendings) out.push({ k: 'p:' + o.id, price: o.price, color: alpha(o.side > 0 ? TH.up : TH.down, 0.65), title: `${o.type.toUpperCase()} ${o.side > 0 ? 'L' : 'S'}`, style: 3, drag: true });
      return out;
    }
    function renderLines() {
      const defs = lineDefs();
      for (const p of Object.values(panes)) {
        p.lines.forEach((l) => p.series.removePriceLine(l.pl)); p.lines = [];
        if (!tfOfPane(p.key)) continue;
        for (const d of defs) p.lines.push({ d, pl: p.series.createPriceLine({ price: d.price, color: d.color, lineWidth: d.k === 'entry' ? 1 : 1, lineStyle: d.style, axisLabelVisible: true, title: d.title }) });
      }
    }

    // ---------------- playback ----------------
    let raf = 0, lastTs = 0, acc = 0;
    function stepOnce() {
      if (cur + 1 >= src.length) { if (!srcDone) extendSrc(); return false; }
      cur++; const b = src[cur];
      for (const p of activePanes()) { const n0 = p.bars.length; C.fold(p.bars, b, tfOfPane(p.key), false); const idx = p.bars.length === n0 ? n0 - 1 : n0; if (p.dirtyFrom < 0 || idx < p.dirtyFrom) p.dirtyFrom = idx; }
      const ev = C.processBar(st.acct, b, b.time, st.costs, st.sym);
      if (ev.length) onEvents(ev);
      if (src.length - cur < 300) extendSrc();
      return true;
    }
    function onEvents(ev) {
      for (const e of ev) {
        if (e.kind === 'fill') toast(`${e.order.type.toUpperCase()} ${e.order.side > 0 ? 'LONG' : 'SHORT'} ${T('khớp', 'filled')} @ ${e.order.price.toFixed(prec())}`);
        if (e.kind === 'exit' && e.trade) toast(`${e.trade.reason} ${C.fmtSigned(e.trade.pnl)}`);
      }
      refreshLists(); renderMarkers(); renderLines();
      if (st.live) saveLive();
    }
    function frame(ts) {
      raf = 0; if (!st.playing) return;
      if (!lastTs) lastTs = ts; acc += ts - lastTs; lastTs = ts;
      const per = 1000 / st.speed; let n = 0;
      try { while (acc >= per && n < C.MAX_STEPS_PER_FRAME) { acc -= per; n++; if (!stepOnce()) { if (srcDone && cur + 1 >= src.length) { pause(); toast(T('Hết dữ liệu', 'End of data')); } acc = 0; break; } } }
      catch (e) { console.error('[training] step', e); pause(); }
      if (n >= C.MAX_STEPS_PER_FRAME) acc = Math.min(acc, per * C.MAX_STEPS_PER_FRAME);
      if (n) { activePanes().forEach(flushPane); updateStatus(); }
      if (st.playing) raf = requestAnimationFrame(frame);
    }
    function play() { if (st.live || st.loading || !src.length) return; st.playing = true; lastTs = 0; acc = 0; setPlayLabel(); if (!raf) raf = requestAnimationFrame(frame); }
    function pause() { st.playing = false; if (raf) cancelAnimationFrame(raf); raf = 0; setPlayLabel(); }
    const togglePlay = () => (st.playing ? pause() : play());
    function setPlayLabel() { app.querySelectorAll('[data-act="play"]').forEach((b) => { b.textContent = b.classList.contains('trn-mplay') ? (st.playing ? '⏸' : '▶') : (st.playing ? '⏸ Pause' : '▶ Play'); }); }
    function step() { if (st.live || st.loading) return; if (stepOnce()) { activePanes().forEach(flushPane); updateStatus(); } }

    // ---------------- orders ----------------
    const num = (id) => { const v = $(id).value.trim(); return v === '' ? null : +v; };
    const lastClose = () => (src[cur] ? src[cur].close : 0);
    const nowTime = () => (src[cur] ? src[cur].time : Math.floor(Date.now() / 1000));
    function placeOrder(side, opt = {}) {
      if (!src[cur]) return;
      const type = opt.type || st.orderType; const sizeUsd = opt.sizeUsd != null ? opt.sizeUsd : +$('#trn-size').value;
      const sl = opt.sl !== undefined ? opt.sl : num('#trn-sl'), tp = opt.tp !== undefined ? opt.tp : num('#trn-tp');
      if (!(sizeUsd > 0)) return toast(T('Khối lượng không hợp lệ', 'Size invalid'));
      if (type === 'market') {
        const r = C.openPosition(st.acct, { side, price: lastClose(), sizeUsd, sl, tp, time: nowTime(), bar: src[cur].time, sym: st.sym }, st.costs);
        if (r.err === 'same') return toast(T(`Đang ${side > 0 ? 'LONG' : 'SHORT'} — bấm FLAT (F) để đóng trước`, `Already ${side > 0 ? 'LONG' : 'SHORT'} — press FLAT (F) to close first`));
      } else {
        const price = opt.price != null ? opt.price : num('#trn-trig');
        if (price == null || !(price > 0)) return toast(T(`Nhập giá cho lệnh ${type}`, `Enter a price for the ${type} order`));
        st.acct.pendings.push({ id: Date.now() + Math.random(), side, type, price, sl, tp, sizeUsd });
        toast(`${type.toUpperCase()} ${side > 0 ? 'LONG' : 'SHORT'} @ ${price.toFixed(prec())} ${T('đã đặt', 'placed')}`);
      }
      if (!opt.keep) { $('#trn-sl').value = ''; $('#trn-tp').value = ''; $('#trn-trig').value = ''; }
      refreshLists(); renderMarkers(); renderLines(); updateStatus(); if (st.live) saveLive();
    }
    function flat(reason = 'manual') { if (!st.acct.pos || !src[cur]) return; C.closePosition(st.acct, lastClose(), reason, nowTime(), st.costs); refreshLists(); renderMarkers(); renderLines(); updateStatus(); if (st.live) saveLive(); }
    function refreshLists() {
      const P = st.acct.pendings; $('#trn-pend-h').textContent = `${T('Lệnh chờ', 'Pending orders')} (${P.length})`;
      $('#trn-pend').innerHTML = P.map((o) => `<li><span><b>${o.type.toUpperCase()} ${o.side > 0 ? 'L' : 'S'}</b> @${o.price.toFixed(prec())} $${Math.round(o.sizeUsd)}${o.sl != null || o.tp != null ? ` <small>SL ${o.sl != null ? o.sl : '—'} / TP ${o.tp != null ? o.tp : '—'}</small>` : ''}</span><button type="button" data-act="pend-del" data-id="${o.id}" aria-label="${T('Huỷ lệnh', 'Cancel order')}">✕</button></li>`).join('');
      const tr = st.acct.trades; $('#trn-tr-h').textContent = `${T('Lệnh đã đóng', 'Closed trades')} (${tr.length})`;
      $('#trn-trades').innerHTML = tr.slice(-50).reverse().map((x) => `<li class="${x.pnl >= 0 ? 'is-win' : 'is-loss'}"><span><b>${SYM_BY_K[x.sym] ? SYM_BY_K[x.sym].label : x.sym} ${x.side > 0 ? 'L' : 'S'}</b> ${Math.round(x.entry)}→${Math.round(x.exit)} (${esc(x.reason)})<small>${T('đóng', 'closed')} ${fmtLocal(x.exitTime)}</small></span><b>${C.fmtMoney(x.pnl)}</b></li>`).join('');
      posBox(true);
    }
    const fmtLocal = (t) => { const d = new Date(t * 1000); const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; };
    let posShape = '';
    function posBox(force) {
      const p = st.acct.pos; const shape = p ? `${p.side}|${p.sl != null}|${p.tp != null}` : 'flat';
      const box = $('#trn-pos');
      if (force || shape !== posShape) {
        posShape = shape;
        box.innerHTML = !p ? `<p>${T('Không có vị thế — chuột phải / nhấn giữ biểu đồ để đặt limit/stop · B/S (hoặc thanh dưới) để vào lệnh market.', 'Flat — right-click / long-press the chart for limit/stop · B/S (or the bottom bar) for market.')}</p>`
          : `<div class="trn-pos-h"><b class="${p.side > 0 ? 'up' : 'dn'}">${p.side > 0 ? 'LONG' : 'SHORT'} ${p.qty.toFixed(4)}</b><span>Entry $${p.entry.toFixed(prec())}</span><span>uPnL <b data-upnl></b></span></div>
            <div class="trn-pos-l">${p.sl != null ? `<span>SL $${p.sl.toFixed(prec())} <button type="button" data-act="clr-sl" aria-label="${T('Bỏ SL', 'Clear SL')}">✕</button></span>` : `<button type="button" data-act="add-sl">+ ${T('Thêm SL', 'Add SL')}</button>`}
            ${p.tp != null ? `<span>TP $${p.tp.toFixed(prec())} <button type="button" data-act="clr-tp" aria-label="${T('Bỏ TP', 'Clear TP')}">✕</button></span>` : `<button type="button" data-act="add-tp">+ ${T('Thêm TP', 'Add TP')}</button>`}${p.sl != null && p.tp != null ? `<button type="button" data-act="pos-draw" title="${T('Vẽ vị thế (Long/Short R:R) lên biểu đồ', 'Draw the position (Long/Short R:R) on the chart')}">📐 ${T('Vẽ', 'Draw')}</button>` : ''}</div>`;
      }
      const u = box.querySelector('[data-upnl]'); if (u && p) { const v = C.uPnl(p, lastClose()); u.textContent = C.fmtMoney(v); u.className = v >= 0 ? 'up' : 'dn'; }
    }
    function updateStatus() {
      const p = st.acct.pos; const c = lastClose(); const u = C.uPnl(p, c);
      $('#trn-status').textContent = p ? `${p.side > 0 ? 'LONG' : 'SHORT'} ${p.qty.toFixed(4)} @ ${p.entry.toFixed(prec())} | uPnL ${C.fmtMoney(u)}` : T('Chưa có vị thế', 'No position');
      $('#trn-eq').textContent = C.fmtMoney(st.acct.equity + u);
      posBox(false); updateRisk(); scheduleSave();
      if (st.live) { const b = src[cur]; $('#trn-badge').hidden = false; $('#trn-badge').textContent = `LIVE ${symOf().label} $${b ? b.close.toLocaleString('en-US', { maximumFractionDigits: prec() }) : '—'}`; }
    }
    function entryPrice() { return st.orderType === 'market' ? lastClose() : num('#trn-trig'); }
    function updateRisk() {
      const entry = entryPrice(); const sl = num('#trn-sl'), tp = num('#trn-tp'); const info = $('#trn-rinfo');
      if (st.costs.riskPct > 0) {
        const base = st.costs.riskBase === 'initial' ? st.acct.initial : st.acct.equity; const riskAmt = base * st.costs.riskPct / 100;
        const r = C.riskSize({ base, pct: st.costs.riskPct, entry, sl });
        if (r) { st.autoSize = true; $('#trn-size').value = r.size; $('#trn-msize').value = r.size; info.textContent = `${T('Rủi ro', 'Risk')} ${C.fmtMoney(riskAmt)} · ${T('KL', 'Size')} ${C.fmtMoney(r.size, 0)} · ${C.sig4(r.size / entry)} ${T('đv', 'units')} @ ${entry.toFixed(prec())}`; }
        else info.textContent = `${T('Rủi ro', 'Risk')} ${C.fmtMoney(riskAmt)} · ${T('đặt SL để tự tính khối lượng', 'set an SL to auto-size')}`;
      } else info.textContent = '';
      const pv = C.preview({ entry, size: +$('#trn-size').value, sl, tp }); const parts = [];
      if (pv) { if (pv.loss != null) parts.push(`<span class="dn">${T('Lỗ', 'Loss')} ≈ −${C.fmtMoney(pv.loss)}</span>`); if (pv.profit != null) parts.push(`<span class="up">${T('Lời', 'Profit')} ≈ +${C.fmtMoney(pv.profit)}</span>`); if (pv.rr != null) parts.push(`<span>R:R 1:${pv.rr.toFixed(2)}</span>`); }
      $('#trn-prev').innerHTML = parts.join(' · ');
    }
    function renderRiskUi() {
      app.querySelectorAll('#trn-chips button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.rp === st.costs.riskPct)));
      app.querySelectorAll('#trn-rbase button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rb === st.costs.riskBase)));
    }
    const saveCosts = () => S.set('costs', st.costs);

    // ---------------- context menu, dragging ----------------
    function paneAt(target) { const box = target.closest('.trn-chart'); return box ? Object.values(panes).find((p) => p.box === box) : null; }
    function openCtx(p, x, y, clientX, clientY) {
      if (!src[cur] || st.loading) return;
      const price = p.series.coordinateToPrice(y); if (price == null) return;
      const c = lastClose(); const below = price < c; const f = (v) => v.toFixed(2); const items = [];
      const pos = st.acct.pos; const P = st.acct.pendings;
      const slTp = (o) => { items.push({ t: `${o && o.sl != null ? T('Dời', 'Move') : T('Đặt', 'Set')} SL → $${f(price)}`, a: () => setLevel(o, 'sl', price) }, { t: `${o && o.tp != null ? T('Dời', 'Move') : T('Đặt', 'Set')} TP → $${f(price)}`, a: () => setLevel(o, 'tp', price) }); if (o.sl != null) items.push({ t: T('Bỏ SL', 'Clear SL'), a: () => setLevel(o, 'sl', null) }); if (o.tp != null) items.push({ t: T('Bỏ TP', 'Clear TP'), a: () => setLevel(o, 'tp', null) }); };
      const orderRows = () => { const bt = C.ctxOrderType('buy', below), stt = C.ctxOrderType('sell', below); items.push({ t: `BUY ${bt.toUpperCase()} @ $${f(price)}`, cls: 'up', a: () => placeOrder(1, { type: bt, price, sl: null, tp: null, keep: true }) }, { t: `SELL ${stt.toUpperCase()} @ $${f(price)}`, cls: 'dn', a: () => placeOrder(-1, { type: stt, price, sl: null, tp: null, keep: true }) }); };
      if (pos) slTp(pos);
      else if (P.length) {
        const near = P.slice().sort((a, b) => Math.abs(a.price - price) - Math.abs(b.price - price))[0];
        items.push({ t: `↳ ${near.type.toUpperCase()} ${near.side > 0 ? 'L' : 'S'} @$${f(near.price)} (${T('gần nhất trong', 'nearest of')} ${P.length})`, head: true }); slTp(near);
        items.push({ t: T('Huỷ lệnh', 'Cancel order'), a: () => { st.acct.pendings.splice(st.acct.pendings.indexOf(near), 1); refreshLists(); renderLines(); toast(T('Đã huỷ lệnh', 'Order cancelled')); } }, { sep: true }); orderRows();
      } else orderRows();
      items.push({ t: T('Đóng menu', 'Cancel'), a: () => {} });
      showMenu(items, clientX, clientY);
    }
    function showMenu(items, clientX, clientY) {
      const m = $('#trn-ctx'); m._items = items;
      m.innerHTML = items.map((it, i) => (it.sep ? '<hr>' : it.head ? `<div class="trn-ctx-h">${esc(it.t)}</div>` : `<button type="button" role="menuitem" data-ci="${i}" class="${it.cls || ''}">${esc(it.t)}</button>`)).join('');
      m.hidden = false; const r = app.getBoundingClientRect(); const mw = m.offsetWidth, mh = m.offsetHeight;
      m.style.left = Math.max(4, Math.min(clientX - r.left, r.width - mw - 4)) + 'px'; m.style.top = Math.max(4, Math.min(clientY - r.top, r.height - mh - 4)) + 'px';
    }
    function setLevel(o, k, v) {
      o[k] = v;
      if (k === 'sl' && v != null) toast(`SL → ${v.toFixed(prec())}`); else if (k === 'tp' && v != null) toast(`TP → ${v.toFixed(prec())}`); else toast(k === 'sl' ? T('Đã bỏ SL', 'SL cleared') : T('Đã bỏ TP', 'TP cleared'));
      refreshLists(); renderLines(); updateStatus(); if (st.live) saveLive();
    }
    on($('#trn-ctx'), 'click', (e) => { const b = e.target.closest('[data-ci]'); if (!b) return; const it = $('#trn-ctx')._items[+b.dataset.ci]; hideCtx(); if (it && it.a) it.a(); });
    on(app, 'contextmenu', (e) => { const p = paneAt(e.target); if (!p) return; e.preventDefault(); const r = p.box.getBoundingClientRect(); openCtx(p, e.clientX - r.left, e.clientY - r.top, e.clientX, e.clientY); });
    let lp = 0;
    on(app, 'touchstart', (e) => { const p = paneAt(e.target); if (!p || e.touches.length !== 1) return; const t0 = e.touches[0]; clearTimeout(lp); lp = setTimeout(() => { const r = p.box.getBoundingClientRect(); openCtx(p, t0.clientX - r.left, t0.clientY - r.top, t0.clientX, t0.clientY); }, 520); }, { passive: true });
    ['touchend', 'touchmove', 'touchcancel'].forEach((ev) => on(app, ev, () => clearTimeout(lp), { passive: true }));
    on(document, 'pointerdown', (e) => { if (!$('#trn-ctx').hidden && !e.target.closest('#trn-ctx')) hideCtx(); });
    let drag = null;
    function lineNear(p, y) { for (const l of p.lines) { if (!l.d.drag) continue; const ly = p.series.priceToCoordinate(l.d.price); if (ly != null && Math.abs(ly - y) <= 6) return l; } return null; }
    on(app, 'pointermove', (e) => {
      const p = paneAt(e.target); if (!p) return; const r = p.box.getBoundingClientRect(); const y = e.clientY - r.top;
      if (drag && drag.p === p) { const v = p.series.coordinateToPrice(y); if (v != null) { drag.price = v; drag.l.pl.applyOptions({ price: v }); } return; }
      p.box.style.cursor = lineNear(p, y) ? 'ns-resize' : '';
    });
    on(app, 'pointerdown', (e) => {
      if (e.button !== 0) return; const p = paneAt(e.target); if (!p) return; const r = p.box.getBoundingClientRect(); const l = lineNear(p, e.clientY - r.top); if (!l) return;
      drag = { p, l, price: l.d.price }; p.chart.applyOptions({ handleScroll: false, handleScale: false }); e.preventDefault();
    }, { capture: true });
    on(document, 'pointerup', () => {
      if (!drag) return; const { p, l, price } = drag; drag = null; p.chart.applyOptions({ handleScroll: true, handleScale: true });
      const k = l.d.k; const pos = st.acct.pos;
      if (k === 'sl' && pos) pos.sl = price; else if (k === 'tp' && pos) pos.tp = price;
      else if (k.startsWith('p:')) { const o = st.acct.pendings.find((x) => 'p:' + x.id === k); if (o) { o.price = price; const c = lastClose(); o.type = o.side > 0 ? (price < c ? 'limit' : 'stop') : (price > c ? 'limit' : 'stop'); } }
      refreshLists(); renderLines(); updateStatus(); if (st.live) saveLive();
    });

    // ---------------- session lines ----------------
    function drawSessions() {
      const cv = $('#trn-sess'); const p = panes.main; const box = p.box; const w = box.clientWidth, h = box.clientHeight; const dpr = root.devicePixelRatio || 1;
      cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px'; const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      if (!st.sessLines || !p.bars.length || st.mainTf >= 1440) return;
      const vr = p.chart.timeScale().getVisibleRange(); if (!vr || vr.to - vr.from > 45 * 86400) return;
      const TH = theme(); const lab = { asia: T('Á', 'AS'), london: T('Âu', 'EU'), ny: T('Mỹ', 'US') };
      g.font = '9px ' + css('--font-sans', 'sans-serif'); g.setLineDash([3, 3]); g.lineWidth = 1;
      for (let d = Math.floor(vr.from / 86400) * 86400; d <= vr.to; d += 86400) {
        for (const o of C.sessionOpens(d)) {
          let lo = 0, hi = p.bars.length - 1, k = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (p.bars[m].time >= o.t) { k = m; hi = m - 1; } else lo = m + 1; }
          if (k < 0 || p.bars[k].time - o.t > 86400) continue;
          const x = p.chart.timeScale().timeToCoordinate(p.bars[k].time); if (x == null) continue;
          g.strokeStyle = alpha(o.key === 'ny' ? TH.accent : TH.muted, 0.55); g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h - 26); g.stroke();
          g.fillStyle = TH.muted; g.fillText(lab[o.key], x + 3, 10);
        }
      }
    }

    // ---------------- layout + resizers ----------------
    const isPhone = () => ctx.isMobile();
    function applyLayoutVars() {
      const lay = isPhone() ? 'stacked' : st.layout; app.dataset.layout = lay;
      const frac = S.get(lay === 'cols3' ? 'three-col-frac' : 'col-frac', lay === 'cols3' ? 0.5 : 0.6);
      app.style.setProperty('--trn-main-frac', frac); app.style.setProperty('--trn-htf-h', (isPhone() ? S.get(app.dataset.mlayout === 'rows' ? 'mobile-htf-rows-height-v1' : 'mobile-htf-split-height-v1', 180) : S.get('htf-row-h', 240)) + 'px');
    }
    function startResize(e, kind) {
      e.preventDefault(); const r = app.getBoundingClientRect();
      const move = (ev) => {
        if (kind === 'row') { const hpx = Math.max(90, Math.min(r.bottom - ev.clientY - (isPhone() ? 92 : 0), r.height - 200)); app.style.setProperty('--trn-htf-h', hpx + 'px'); app._rowH = Math.round(hpx); }
        else { const avail = r.width - 320 - 6; const three = st.layout === 'cols3'; const minMain = three ? Math.min(200, avail / 3) : Math.min(200, avail / 2); const minAux = Math.min(three ? 400 : 200, avail - minMain); const mainPx = Math.max(minMain, Math.min(ev.clientX - r.left, avail - minAux)); app._frac = +(mainPx / avail).toFixed(4); app.style.setProperty('--trn-main-frac', app._frac); }
        drawSessions();
      };
      const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up);
        if (kind === 'row' && app._rowH) S.set(isPhone() ? (app.dataset.mlayout === 'rows' ? 'mobile-htf-rows-height-v1' : 'mobile-htf-split-height-v1') : 'htf-row-h', app._rowH);
        if (kind === 'col' && app._frac) S.set(st.layout === 'cols3' ? 'three-col-frac' : 'col-frac', app._frac); };
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
    }
    on($('#trn-rz'), 'pointerdown', (e) => startResize(e, 'row'));
    on($('#trn-colrz'), 'pointerdown', (e) => startResize(e, 'col'));
    on(root, 'resize', () => { applyLayoutVars(); drawSessions(); });

    // ---------------- persistence ----------------
    let saveT = 0;
    function snapshot() {
      return { symbol: st.sym, cursorTime: src[cur] ? src[cur].time : null, startCursorTime: st.startTime || null, closedTrades: st.acct.trades, equity: st.acct.equity, equityCurve: st.acct.curve,
        activeIndicators: st.inds.main, htfIndicators: st.inds.htf, htf2Indicators: st.inds.htf2, codeLayers: Object.fromEntries(Object.entries(st.code).map(([k, l]) => [k, l.map((x) => ({ uid: x.uid, name: x.name, code: x.code }))])), mainTf: st.mainTf, htfTf: st.htfTf, htf2Tf: st.htf2Tf, customTfs: st.customTfs, drawings: draws ? draws.list.map((d) => d) : [], savedAt: Date.now() };
    }
    function saveNow() { clearTimeout(saveT); saveT = 0; if (st.live || st.loading || !src[cur]) return; S.set('autosave', snapshot()); }
    function scheduleSave() { if (st.live || saveT) return; saveT = setTimeout(saveNow, C.AUTOSAVE_MS); }
    // play pauses only when the page / tab is hidden and resumes once on return (window blur is ignored)
    function hide() { saveNow(); if (st.playing) { st.resumeOnShow = true; pause(); } if (st.live) suspendLive(); }
    function show() { if (st.live && !liveUnsub) resumeLive(); if (st.resumeOnShow) { st.resumeOnShow = false; play(); } activePanes().forEach((p) => p.chart.timeScale().applyOptions({})); drawSessions(); }
    on(document, 'visibilitychange', () => { if (document.hidden) hide(); else show(); });
    on(root, 'pagehide', saveNow);
    function applySnap(s, opt = {}) {
      st.mainTf = s.mainTf || 5; st.htfTf = s.htfTf || 0; st.htf2Tf = s.htf2Tf || 0; if (Array.isArray(s.customTfs)) st.customTfs = s.customTfs;
      st.inds = { main: s.activeIndicators || [], htf: s.htfIndicators || [], htf2: s.htf2Indicators || [] };
      const cl = s.codeLayers || {}; st.code = { main: (cl.main || []).slice(0, 8), htf: (cl.htf || []).slice(0, 8), htf2: (cl.htf2 || []).slice(0, 8) };
      ['main', 'htf', 'htf2'].forEach(renderIndList); renderTfSelects();
      return loadAt(s.cursorTime || defaultTarget(), { resetAccount: false }).then(() => {
        st.acct = C.newAccount(); st.acct.trades = s.closedTrades || []; st.acct.equity = s.equity != null ? s.equity : C.INITIAL_EQUITY; st.acct.curve = s.equityCurve || [];
        if (opt.drawings && draws) { const own = Array.isArray(s.drawings); draws.load(own ? s.drawings : (S.get('draws', {}) || {})[st.sym] || []); if (own) { const all = S.get('draws', {}) || {}; all[st.sym] = s.drawings; S.set('draws', all); } syncDraw(); renderProps(); }
        refreshLists(); renderMarkers(); renderLines(); updateStatus(); if (opt.toast) toast(opt.toast);
      });
    }
    const defaultTarget = () => { const now = Math.floor(Date.now() / 1000); const s = symOf(); if (s && s.feed && s.first) return Math.floor(s.first + (now - s.first) * 0.6); const y0 = Date.UTC(new Date().getUTCFullYear(), 0, 1) / 1000; return Math.floor((y0 + now) / 2); };

    // ---------------- saved sessions (IndexedDB) ----------------
    function idb() { return new Promise((res, rej) => { try { const r = indexedDB.open('bc-hub-training', 1); r.onupgradeneeded = () => r.result.createObjectStore('sessions', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }); }
    async function idbDo(mode, fn) { try { const db = await idb(); return await new Promise((res, rej) => { const tx = db.transaction('sessions', mode); const r = fn(tx.objectStore('sessions')); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); }); } catch (e) { return null; } }
    async function renderSessions() {
      const all = (await idbDo('readonly', (s) => s.getAll())) || []; all.sort((a, b) => b.createdAt - a.createdAt);
      $('#trn-sess-list').innerHTML = all.slice(0, 15).map((x) => `<li><span><b>${esc(SYM_BY_K[x.symbol] ? SYM_BY_K[x.symbol].label : x.symbol)}</b> ${x.trades} ${T('lệnh', 'trades')} <b class="${x.pnl >= 0 ? 'up' : 'dn'}">${C.fmtMoney(x.pnl)}</b><small>${fmtLocal(x.createdAt / 1000)}</small></span><button type="button" data-act="sess-load" data-id="${x.id}" aria-label="${T('Khôi phục', 'Restore')}">↺</button><button type="button" data-act="sess-del" data-id="${x.id}" aria-label="${T('Xoá', 'Delete')}">✕</button></li>`).join('') || `<li class="trn-empty">${T('Chưa có phiên nào.', 'No saved sessions yet.')}</li>`;
    }
    async function saveSession() {
      if (st.live) return toast(T('Demo Live tự lưu liên tục', 'Demo Live saves itself continuously'));
      const s = snapshot(); const rec = Object.assign(s, { id: 'sess-' + Date.now(), trades: st.acct.trades.length, pnl: st.acct.trades.reduce((a, x) => a + x.pnl, 0), createdAt: Date.now() });
      await idbDo('readwrite', (os) => os.put(rec)); toast(T('Đã lưu phiên', 'Session saved')); renderSessions();
    }

    // ---------------- stats modal ----------------
    function stop() {
      if (st.live) return; pause(); if (st.acct.pos) flat('session-end');
      const s = C.stats(st.acct.trades, st.acct.initial);
      if (!s) { modal(`<div class="trn-dlg-h"><b>${T('Kết quả phiên', 'Session results')}</b><button type="button" class="trn-btn" data-close>${T('Đóng', 'Close')}</button></div><div class="trn-emptybox"><img src="/assets/img/icons3d/bc-empty-state.webp" alt="" width="96" height="96"><p>${T('Phiên này chưa có lệnh nào.', 'No trades in this session.')}</p></div>`, 'trn-stats'); return; }
      const card = (lab, val, cls) => `<div class="trn-card"><small>${lab}</small><b class="${cls || ''}">${val}</b></div>`;
      const sg = (v) => (v >= 0 ? 'up' : 'dn');
      const dlg = modal(`<div class="trn-dlg-h"><b>${T('Kết quả phiên', 'Session results')}</b><button type="button" class="trn-btn" data-close>${T('Đóng', 'Close')}</button></div>
        <div class="trn-cards">${[
          card('Total P&L', C.fmtMoney(s.totalPnl), sg(s.totalPnl)), card('Final equity', C.fmtMoney(s.finalEquity), sg(s.finalEquity - st.acct.initial)), card(T('Số lệnh', 'Trades'), s.trades),
          card('Win rate', (s.winRate * 100).toFixed(1) + '%', s.winRate >= 0.5 ? 'up' : 'dn'), card('Profit factor', isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : '∞', s.profitFactor >= 1 ? 'up' : 'dn'),
          card('Avg win', C.fmtMoney(s.avgWin), 'up'), card('Avg loss', C.fmtMoney(s.avgLoss), 'dn'), card('Expectancy', C.fmtMoney(s.expectancy), sg(s.expectancy)),
          card('Max drawdown', C.fmtMoney(-s.maxDD), 'dn'), card('Sharpe (≈)', s.sharpe.toFixed(2), s.sharpe >= 1 ? 'up' : 'dn'), card(T('Tổng phí', 'Total fees'), C.fmtMoney(-s.totalFees), 'dn'),
          card(T('Giữ lệnh TB', 'Avg hold'), C.fmtDur(s.avgHoldSec)), card(T('Giữ TB (thắng)', 'Avg hold (win)'), C.fmtDur(s.avgHoldWin)), card(T('Giữ TB (thua)', 'Avg hold (loss)'), C.fmtDur(s.avgHoldLoss))].join('')}</div>
        <div class="trn-charts"><figure><figcaption>Equity</figcaption><canvas data-ch="eq"></canvas></figure><figure><figcaption>Drawdown</figcaption><canvas data-ch="dd"></canvas></figure>
          <figure><figcaption>${T('Phân phối P&L', 'P&L distribution')}</figcaption><canvas data-ch="pnl"></canvas><p class="trn-hint" data-msg="pnl"></p></figure><figure><figcaption>${T('Phân phối R', 'R-multiple distribution')}</figcaption><canvas data-ch="r"></canvas><p class="trn-hint" data-msg="r"></p></figure></div>
        <div class="trn-tablewrap"><table class="trn-table"><thead><tr><th>#</th><th>SYM</th><th>SIDE</th><th>${T('Giờ vào', 'Entry time')}</th><th>Entry</th><th>Exit</th><th>${T('Lý do', 'Reason')}</th><th>Qty</th><th>Fees</th><th>PnL</th><th>PnL %</th></tr></thead><tbody>
        ${st.acct.trades.map((x, i) => `<tr><td>${i + 1}</td><td>${SYM_BY_K[x.sym] ? SYM_BY_K[x.sym].label : x.sym}</td><td class="${x.side > 0 ? 'up' : 'dn'}">${x.side > 0 ? 'LONG' : 'SHORT'}</td><td>${fmtLocal(x.entryTime)}</td><td>${x.entry.toFixed(prec())}</td><td>${x.exit.toFixed(prec())}</td><td>${esc(x.reason)}</td><td>${x.qty.toFixed(4)}</td><td>${x.fees.toFixed(2)}</td><td class="${sg(x.pnl)}">${C.fmtMoney(x.pnl)}</td><td class="${sg(x.pnl)}">${x.pnlPct.toFixed(2)}%</td></tr>`).join('')}</tbody></table></div>`, 'trn-stats');
      requestAnimationFrame(() => {
        const TH = theme(); const path = s.path; const eqPts = path.concat(Array(Math.max(0, 20 - path.length)).fill(null));
        let peak = -Infinity; const dd = path.map((v) => { peak = Math.max(peak, v); return v - peak; });
        drawChart(dlg.querySelector('[data-ch="eq"]'), 'line', eqPts, TH); drawChart(dlg.querySelector('[data-ch="dd"]'), 'area', dd, TH);
        const pn = st.acct.trades.map((x) => x.pnl);
        if (pn.length >= 3) drawChart(dlg.querySelector('[data-ch="pnl"]'), 'hist', C.histogram(pn, 20), TH); else dlg.querySelector('[data-msg="pnl"]').textContent = T(`Cần ≥3 lệnh để vẽ phân phối (đang có ${pn.length})`, `Need ≥3 trades for a distribution (have ${pn.length})`);
        const rs = st.acct.trades.filter((x) => x.r != null).map((x) => x.r);
        if (rs.length >= 3) drawChart(dlg.querySelector('[data-ch="r"]'), 'hist', C.histogram(rs, 20, Math.min(-3, ...rs), Math.max(3, ...rs)), TH);
        else dlg.querySelector('[data-msg="r"]').textContent = T('Đặt SL khi vào lệnh để có R-multiple (R = P&L ÷ rủi ro ban đầu |entry−SL|·qty).', 'Set an SL at entry to get R-multiples (R = P&L ÷ initial risk |entry−SL|·qty).');
      });
    }
    function drawChart(cv, kind, data, TH) {
      if (!cv) return; const w = cv.clientWidth || 300, h = cv.clientHeight || 150, dpr = root.devicePixelRatio || 1; cv.width = w * dpr; cv.height = h * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr);
      const pad = 8;
      if (kind === 'hist') {
        const mx = Math.max(...data.map((b) => b.n), 1); const bw = (w - 2 * pad) / data.length;
        data.forEach((b, i) => { const bh = (h - 2 * pad - 12) * b.n / mx; g.fillStyle = alpha((b.lo + b.hi) / 2 >= 0 ? TH.up : TH.down, 0.75); g.fillRect(pad + i * bw + 1, h - pad - 12 - bh, bw - 2, bh); });
        g.fillStyle = TH.muted; g.font = '10px sans-serif'; const lab = (v) => '$' + (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1));
        g.fillText(lab(data[0].lo), pad, h - 2); const tl = lab(data[data.length - 1].hi); g.fillText(tl, w - pad - g.measureText(tl).width, h - 2); return;
      }
      const vals = data.filter((v) => v != null); if (!vals.length) return; const lo = Math.min(...vals), hi = Math.max(...vals); const span = hi - lo || 1;
      const X = (i) => pad + i * (w - 2 * pad) / Math.max(1, data.length - 1); const Y = (v) => h - pad - (v - lo) / span * (h - 2 * pad);
      g.beginPath(); data.forEach((v, i) => { if (v == null) return; if (!i) g.moveTo(X(i), Y(v)); else g.lineTo(X(i), Y(v)); });
      g.strokeStyle = kind === 'area' ? TH.down : TH.accent; g.lineWidth = 2; g.stroke();
      if (kind === 'area') { g.lineTo(X(vals.length - 1), Y(0)); g.lineTo(X(0), Y(0)); g.closePath(); g.fillStyle = alpha(TH.down, 0.18); g.fill(); }
    }

    // ---------------- help + settings ----------------
    function help() {
      modal(`<div class="trn-dlg-h"><b>${T('Training — hướng dẫn nhanh', 'Training — quick guide')}</b><button type="button" class="trn-btn" data-close aria-label="${T('Đóng', 'Close')}">✕</button></div><div class="trn-help">
        <h4>${T('Mục đích', 'What it is')}</h4><p>${T('Luyện giao dịch trên giấy với tài khoản ảo $10,000. Không lệnh nào được gửi lên sàn. Có hai chế độ: <b>Replay</b> phát lại lịch sử từng nến 5 phút, và <b>Demo Live</b> giao dịch theo giá thật trên tài khoản demo được giữ lại.', 'Paper trading on a virtual $10,000 account. No order ever reaches an exchange. Two modes: <b>Replay</b> reveals history one 5-minute bar at a time, and <b>Demo Live</b> trades real-time prices on a persistent demo account.')}</p>
        <h4>Replay</h4><p>${T('Play/Pause (Space), Step (→) đi đúng một nến nguồn. Tốc độ = số nến nguồn mỗi giây (1×–500×). Random nhảy tới một thời điểm ngẫu nhiên trong 10–90% lịch sử; Jump nhảy tới giờ bạn chọn (giờ máy). Stop đóng vị thế và mở bảng thống kê.', 'Play/Pause (Space); Step (→) moves exactly one source bar. Speed = source bars per second (1×–500×). Random jumps to a random point within 10–90% of history; Jump goes to the time you pick (your local time). Stop closes the position and opens the statistics.')}</p>
        <h4>${T('Lệnh', 'Orders')}</h4><p>${T('Market khớp ở giá đóng của nến hiện tại (cộng trượt giá). qty = USD / giá. Limit/Stop khớp ở đúng giá đặt. Chỉ một vị thế: lệnh ngược chiều sẽ đảo vị thế. SL/TP không xét trên nến vào lệnh; nếu cả hai chạm trong một nến thì tính SL. Chuột phải / nhấn giữ biểu đồ để đặt limit/stop hoặc dời SL/TP; kéo đường SL/TP/lệnh chờ để dời. Phím B / S / F.', 'Market fills at the current bar close (plus slippage). qty = USD / price. Limit/Stop fill at their own price. One position only: the opposite side reverses it. SL/TP are never checked on the entry bar; if both are hit in one bar, SL wins. Right-click / long-press the chart for limit/stop or to move SL/TP; drag the SL/TP/pending lines to move them. Keys B / S / F.')}</p>
        <h4>${T('Chỉ báo & HTF', 'Indicators & HTF')}</h4><p>${T('Mỗi pane (chính, HTF, HTF2) có danh sách chỉ báo riêng. Bật HTF/HTF2 ở thanh trên; chọn bố cục 2 dòng / 2 cột / 3 cột.', 'Each pane (main, HTF, HTF2) has its own indicator list. Turn HTF/HTF2 on in the top bar; pick the 2-row / 2-column / 3-column layout.')}</p>
        <h4>${T('Công cụ vẽ', 'Drawing tools')}</h4><p>${T('Thanh bên trái (trên điện thoại: ✎ Vẽ, thanh dưới biểu đồ) chia nhóm Đường, Hình, Fibonacci, Mô hình, Vị thế, Đo, Chú thích; mũi tên ▸ hoặc chuột phải mở cả nhóm. Chọn hình để đổi màu, độ dày, kiểu nét, khoá, nhân bản, xoá; bấm đúp để sửa chi tiết. Công cụ Long/Short hiện R:R và lời/lỗ theo khối lượng, nút “BUY/SELL theo hình” đặt lệnh giả lập với đúng giá vào, SL, TP. Phím: Alt+T/R/H/V/C/P/B/E/F/L/S/M/X/W chọn công cụ, Ctrl+Z / Ctrl+Y hoàn tác / làm lại, Ctrl+C / Ctrl+V sao chép, Del xoá, Shift+D ẩn hình, Esc thoát. Hình vẽ lưu theo mã và đi kèm phiên đã lưu.', 'The left rail (on phones: ✎ Draw, a strip under the chart) groups Lines, Shapes, Fibonacci, Patterns, Position, Measure, Notes; the ▸ arrow or a right-click opens the whole group. Select a drawing to change colour, width, line style, lock, clone or delete it; double-click for details. The Long/Short tool shows R:R and profit/loss for your size, and “BUY/SELL from tool” places the simulated order with its entry, SL and TP. Keys: Alt+T/R/H/V/C/P/B/E/F/L/S/M/X/W pick a tool, Ctrl+Z / Ctrl+Y undo / redo, Ctrl+C / Ctrl+V copy, Del deletes, Shift+D hides drawings, Esc leaves. Drawings are kept per symbol and inside saved sessions.')}</p>
        <h4>${T('Lưu & thống kê', 'Saving & stats')}</h4><p>${T('Phiên tự lưu sau mỗi thay đổi và khôi phục theo thời gian. “Lưu phiên hiện tại” giữ tối đa 15 phiên trên máy này. Stop hiện 14 chỉ số, đường vốn, drawdown và phân phối P&L / R.', 'The session autosaves after every change and is restored by time. “Save current” keeps up to 15 sessions on this device. Stop shows 14 metrics, the equity curve, drawdown and the P&L / R distributions.')}</p>
        <h4>${T('Dữ liệu', 'Data')}</h4><p>${SYMS.some((s) => s.feed) ? T('Crypto lấy từ dữ liệu công khai Binance (từ 2017). Forex, vàng/bạc/dầu (hợp đồng tương lai COMEX/NYMEX kỳ hạn gần), chỉ số, cổ phiếu VN và Mỹ đến từ máy chủ BackComTrader (nguồn công khai Yahoo Finance và VNDirect): nến 5 phút có từ ngày máy chủ bắt đầu lưu (khoảng 2–3 tháng gần nhất, dài thêm mỗi ngày), nến 1 giờ khoảng 2 năm, nến ngày nhiều năm. PAXG là token vàng trên Binance, có lịch sử dài hơn. Demo Live của các mã này cập nhật khoảng 20 giây một lần trong giờ giao dịch.', 'Crypto comes from Binance public data (since 2017). Forex, gold/silver/oil (front-month COMEX/NYMEX futures), indices, VN and US stocks come from the BackComTrader server (public Yahoo Finance and VNDirect sources): 5-minute bars start when our server began storing them (about the last 2–3 months, growing every day), 1-hour bars cover about 2 years, daily bars many years. PAXG is the Binance gold token with a longer history. Demo Live for these symbols refreshes about every 20 seconds during market hours.') : T('Crypto lấy từ dữ liệu công khai Binance (từ 2017). XAUUSD dùng PAXG/USDT làm giá thay thế. Forex, chỉ số và cổ phiếu VN cần nguồn dữ liệu bản quyền nên chưa có. Demo Live chạy 24/7 cho crypto.', 'Crypto comes from Binance public data (since 2017). XAUUSD uses PAXG/USDT as a proxy. Forex, indices and VN stocks need a licensed feed, so they are not available yet. Demo Live runs 24/7 for crypto.')}</p></div>`, 'trn-helpdlg');
    }
    function settings() {
      const p = Object.assign({}, st.prefs); const TH = theme();
      const row = (lab, inner) => `<label class="trn-f2"><span>${lab}</span>${inner}</label>`;
      const chk = (k, lab, def) => `<label class="trn-chk"><input type="checkbox" data-pk="${k}"${(p[k] == null ? def : p[k]) ? ' checked' : ''}> ${lab}</label>`;
      const dlg = modal(`<div class="trn-dlg-h"><b>${T('Cài đặt biểu đồ', 'Chart settings')}</b><button type="button" class="trn-btn" data-close aria-label="${T('Đóng', 'Close')}">✕</button></div>
        <div class="trn-set"><nav>${[['theme', T('Giao diện', 'Theme')], ['candle', T('Nến & màu', 'Candles & colours')], ['scale', T('Thang & lưới', 'Scale & grid')], ['other', T('Khác', 'Other')]].map(([k, l], i) => `<button type="button" data-tab="${k}" aria-selected="${!i}">${l}</button>`).join('')}</nav>
        <div class="trn-set-body">
          <section data-pane="theme">${row(T('Mẫu', 'Preset'), `<select data-pk="preset"><option value="">— ${T('Tuỳ chỉnh', 'Custom')} —</option><option value="site">${T('Theo giao diện trang', 'Follow site theme')}</option><option value="darkGr">${T('Tối · Xanh/Đỏ', 'Dark · Green/Red')}</option><option value="darkMono">${T('Tối · Đơn sắc', 'Dark · Mono')}</option><option value="lightGr">${T('Sáng · Xanh/Đỏ', 'Light · Green/Red')}</option><option value="lightMono">${T('Sáng · Đơn sắc', 'Light · Mono')}</option></select>`)}
            ${row(T('Nền', 'Background'), `<input type="color" data-pk="bg" value="${/^#[0-9a-f]{6}$/i.test(TH.bg) ? TH.bg : '#141416'}">`)}${row(T('Chữ', 'Text'), `<input type="color" data-pk="text" value="${/^#[0-9a-f]{6}$/i.test(TH.text) ? TH.text : '#b9b4a6'}">`)}</section>
          <section data-pane="candle" hidden>${row(T('Kiểu nến', 'Bar style'), `<select data-pk="barStyle"><option value="candles">${T('Nến', 'Candles')}</option><option value="heikin">Heikin</option><option value="line">Line</option><option value="bars">Bars</option></select>`)}
            ${row(T('Nến tăng', 'Up'), `<input type="color" data-pk="up" value="${/^#[0-9a-f]{6}$/i.test(TH.up) ? TH.up : '#33d17a'}"> <button type="button" class="trn-btn" data-reset="up">↺</button>`)}${row(T('Nến giảm', 'Down'), `<input type="color" data-pk="down" value="${/^#[0-9a-f]{6}$/i.test(TH.down) ? TH.down : '#ff5f57'}"> <button type="button" class="trn-btn" data-reset="down">↺</button>`)}${chk('border', T('Hiện viền nến', 'Show candle borders'), false)}</section>
          <section data-pane="scale" hidden>${row(T('Thang giá', 'Price scale'), `<select data-pk="scale"><option value="normal">Normal</option><option value="log">Logarithmic</option><option value="pct">Percentage</option><option value="idx">Indexed to 100</option></select>`)}${chk('gridV', T('Lưới dọc', 'Vertical grid'), true)}${chk('gridH', T('Lưới ngang', 'Horizontal grid'), true)}</section>
          <section data-pane="other" hidden>${chk('volume', T('Cột khối lượng', 'Volume bars'), true)}${chk('lastLine', T('Đường giá cuối', 'Last price line'), true)}${chk('sess', T('Đường phiên Á/Âu/Mỹ', 'Asia/Europe/US session lines'), st.sessLines)}
            ${row(T('Con trỏ', 'Crosshair'), `<select data-pk="crosshair"><option value="normal">${T('Tự do', 'Normal (free)')}</option><option value="magnet">${T('Bám giá đóng', 'Magnet (close)')}</option><option value="ohlc">Magnet OHLC</option></select>`)}</section>
        </div></div><div class="trn-dlg-f"><button type="button" class="trn-btn" data-act="set-resetview">${T('Đặt lại khung nhìn', 'Reset view')}</button><span class="trn-grow"></span><button type="button" class="trn-btn" data-close>${T('Huỷ', 'Cancel')}</button><button type="button" class="trn-btn trn-btn-accent" data-act="set-apply">${T('Áp dụng', 'Apply')}</button></div>`, 'trn-setdlg');
      dlg.querySelector('[data-pk="preset"]').value = p.preset || ''; dlg.querySelector('[data-pk="scale"]').value = p.scale || 'normal'; dlg.querySelector('[data-pk="crosshair"]').value = p.crosshair || 'normal'; dlg.querySelector('[data-pk="barStyle"]').value = st.barStyle;
      const touched = new Set();
      dlg.addEventListener('input', (e) => { const k = e.target.dataset.pk; if (!k) return; touched.add(k);
        if (k === 'bg' && !touched.has('text')) dlg.querySelector('[data-pk="text"]').value = C.isLightBg(e.target.value) ? '#3b3a36' : '#b9b4a6';
        if (k === 'preset') { const pr = PRESETS[e.target.value]; if (pr) { dlg.querySelector('[data-pk="bg"]').value = pr.bg; dlg.querySelector('[data-pk="up"]').value = pr.up; dlg.querySelector('[data-pk="down"]').value = pr.down; } } });
      dlg.addEventListener('click', (e) => {
        const tb = e.target.closest('[data-tab]'); if (tb) { dlg.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b === tb))); dlg.querySelectorAll('[data-pane]').forEach((s) => { s.hidden = s.dataset.pane !== tb.dataset.tab; }); }
        const rs = e.target.closest('[data-reset]'); if (rs) { touched.add('reset:' + rs.dataset.reset); }
        if (e.target.closest('[data-act="set-resetview"]')) { activePanes().forEach(fitPane); }
        if (e.target.closest('[data-act="set-apply"]')) {
          const v = (k) => dlg.querySelector(`[data-pk="${k}"]`); const out = {};
          const preset = v('preset').value; if (preset) out.preset = preset;
          if (preset !== 'site') { if (touched.has('bg') || touched.has('preset') || p.bg) out.bg = v('bg').value; if (touched.has('text') || p.text) out.text = v('text').value; }
          for (const k of ['up', 'down']) if (!touched.has('reset:' + k) && (touched.has(k) || touched.has('preset') || p[k])) out[k] = v(k).value;
          if (preset === 'site') { delete out.bg; delete out.text; delete out.up; delete out.down; }
          if (v('border').checked) out.border = true; if (!v('gridV').checked) out.gridV = false; if (!v('gridH').checked) out.gridH = false;
          if (!v('volume').checked) out.volume = false; if (!v('lastLine').checked) out.lastLine = false;
          if (v('scale').value !== 'normal') out.scale = v('scale').value; if (v('crosshair').value !== 'normal') out.crosshair = v('crosshair').value;
          st.prefs = out; S.set('chart-prefs', out);
          st.sessLines = v('sess').checked; S.set('sessionlines', st.sessLines ? '1' : '0'); $('[data-act="sess"]').setAttribute('aria-pressed', String(st.sessLines));
          const bs = v('barStyle').value; if (bs !== st.barStyle) { st.barStyle = bs; S.set('barstyle', bs); $('#trn-bars').value = bs; }
          applyTheme(); closeModal();
        }
      });
    }
    function indSettings(paneKey, uid) {
      const x = st.inds[paneKey].find((k) => k.uid === uid); if (!x) return; const def = IND.BY_ID[x.id];
      const ins = def.inputs.filter((i) => i.t === 'int' || i.t === 'float');
      const dlg = modal(`<div class="trn-dlg-h"><b>${esc(def.name[L])}</b><button type="button" class="trn-btn" data-close aria-label="${T('Đóng', 'Close')}">✕</button></div><div class="trn-form">
        ${ins.map((i) => `<label class="trn-f2"><span>${esc(i.l[L])}</span><input type="number" data-ik="${i.k}" value="${x.p[i.k]}" step="${i.t === 'int' ? 1 : i.step || 0.1}"></label>`).join('')}
        <label class="trn-f2"><span>${T('Màu', 'Colour')}</span><input type="color" data-ik="__color" value="${x.color}"></label>
        <label class="trn-f2"><span>${T('Độ dày', 'Width')}</span><input type="number" min="1" max="4" data-ik="__width" value="${x.width || 1}"></label></div>
        <div class="trn-dlg-f"><span class="trn-grow"></span><button type="button" class="trn-btn" data-close>${T('Huỷ', 'Cancel')}</button><button type="button" class="trn-btn trn-btn-accent" data-ok>${T('Áp dụng', 'Apply')}</button></div>`);
      dlg.querySelector('[data-ok]').addEventListener('click', () => {
        dlg.querySelectorAll('[data-ik]').forEach((n) => { const k = n.dataset.ik; if (k === '__color') x.color = n.value; else if (k === '__width') x.width = Math.max(1, Math.min(4, +n.value || 1)); else if (isFinite(+n.value)) x.p[k] = +n.value; });
        const p = panes[paneKey]; dropIndSeries(p, x); if (p && tfOfPane(paneKey)) renderInds(p, true); renderIndList(paneKey); scheduleSave(); closeModal();
      });
    }

    // ---------------- Demo Live ----------------
    let liveUnsub = null, liveTimer = 0, lastTick = 0, pollT = 0, cdT = 0, liveParts = new Map(), retryN = 0;
    const liveAcctLoad = () => Object.assign({ equity: C.INITIAL_EQUITY, closedTrades: [], equityCurve: [], positions: {}, pendings: {}, lastTicks: {}, customTfs: [], liveActive: false }, S.get('live-account-v1', {}) || {});
    function saveLive() {
      const a = liveAcctLoad(); a.equity = st.acct.equity; a.closedTrades = st.acct.trades; a.equityCurve = st.acct.curve; a.positions[st.sym] = st.acct.pos; a.pendings[st.sym] = st.acct.pendings;
      const b = src[cur]; if (b) a.lastTicks[st.sym] = { t: b.time, c: b.close }; a.liveActive = st.live; a.lastSym = st.sym; a.mainTf = st.mainTf; a.htfTf = st.htfTf; a.htf2Tf = st.htf2Tf; a.customTfs = st.customTfs; a.savedAt = Date.now();
      S.set('live-account-v1', a);
    }
    async function enterLive() {
      if (st.live) return; pause(); saveNow();
      const a = liveAcctLoad(); st.live = true; app.dataset.live = '1';
      st.mainTf = a.mainTf || 5; st.htfTf = a.htfTf || 0; st.htf2Tf = a.htf2Tf || 0; renderTfSelects();
      st.acct = C.newAccount(); st.acct.equity = a.equity; st.acct.trades = a.closedTrades || []; st.acct.curve = a.equityCurve || []; st.acct.pos = a.positions[st.sym] || null; st.acct.pendings = a.pendings[st.sym] || [];
      $('[data-act="live"]').textContent = '⏹ ' + T('Thoát Demo', 'Exit demo'); $('[data-act="live-reset"]').hidden = false;
      srcTf = pickSrcTf(); setLoading(T('Đang kết nối giá thật…', 'Connecting to live prices…'));
      try {
        const oldest = Math.min(...[st.acct.pos && st.acct.pos.time].concat(st.acct.pendings.map(() => Infinity)).filter(Boolean), Infinity);
        let limit = C.LIVE_SEED; if (isFinite(oldest)) limit = Math.min(C.LIVE_MAX, Math.max(limit, Math.ceil((Date.now() / 1000 - oldest) / srcSec()) + 10));
        src = await DATA.getBars(symOf().id, srcTf === 1 ? '1m' : '5m', { limit }); cur = src.length - 1; srcDone = true;
        if (st.acct.pos) await gapCheck();
        for (const k of ['main', 'htf', 'htf2']) { const tf = tfOfPane(k); const p = panes[k]; if (!tf) { p.bars = []; continue; } p.bars = tf === srcTf ? src.map((b) => Object.assign({}, b)) : await DATA.getBars(symOf().id, C.tfId(tf), { limit: C.LIVE_SEED }).catch(() => C.aggregate(src, tf)); }
        rebuildAll(true); setLoading(''); refreshLists(); updateStatus(); saveLive();
        toast(`📡 Live ${symOf().label} — ${T('giao dịch giấy theo giá thật', 'paper trading on real prices')}. Balance ${C.fmtMoney(st.acct.equity)} · ${st.acct.trades.length} ${T('lệnh đã đóng', 'closed trades')}`);
        subscribeLive(); liveTimer = setInterval(watchdog, C.WATCHDOG_MS); cdT = setInterval(countdown, 1000);
      } catch (e) { setLoading(''); toast(T('Không kết nối được giá thật', 'Could not connect to live prices')); exitLive(); }
    }
    async function gapCheck() {
      const pos = st.acct.pos; if (!pos || (pos.sl == null && pos.tp == null)) return;
      const seedStart = src[0].time; if (pos.time >= seedStart) { for (const b of src) { if (b.time <= pos.time) continue; const h = C.slTpHit(pos, b); if (h) { C.closePosition(st.acct, h.price, h.reason, b.time, st.costs); return; } } return; }
      const days = await DATA.getBars(symOf().id, '1d', { limit: Math.ceil((Date.now() / 1000 - pos.time) / 86400) + 2 }).catch(() => []);
      for (const d of days) {
        if (d.time + 86400 <= pos.time || d.time >= seedStart) continue;
        const sl = pos.sl != null && (pos.side > 0 ? d.low <= pos.sl : d.high >= pos.sl), tp = pos.tp != null && (pos.side > 0 ? d.high >= pos.tp : d.low <= pos.tp);
        if (!sl && !tp) continue;
        if (sl && tp) { const fine = await DATA.getBars(symOf().id, '5m', { endSec: d.time + 86400, limit: 288 }).catch(() => []); const h = fine.filter((b) => b.time > pos.time).map((b) => C.slTpHit(pos, b)).find(Boolean); C.closePosition(st.acct, h ? h.price : pos.sl, h ? h.reason : 'SL', d.time, st.costs); return; }
        C.closePosition(st.acct, sl ? pos.sl : pos.tp, sl ? 'SL' : 'TP', d.time, st.costs); return;
      }
      for (const b of src) { if (b.time <= pos.time) continue; const h = C.slTpHit(pos, b); if (h) { C.closePosition(st.acct, h.price, h.reason, b.time, st.costs); return; } }
    }
    function onLiveBar(b) {
      if (!st.live) return; lastTick = Date.now(); retryN = 0;
      const last = src[src.length - 1];
      if (last && b.time < last.time) return;
      if (last && last.time === b.time) src[src.length - 1] = b; else src.push(b);
      cur = src.length - 1;
      for (const p of activePanes()) {
        const tf = tfOfPane(p.key); const bt = C.bucketStart(b.time, tf, false);
        if (!liveParts.has(p.key) || liveParts.get(p.key).t !== bt) liveParts.set(p.key, { t: bt, m: new Map() });
        const parts = liveParts.get(p.key); parts.m.set(b.time, b);
        const agg = C.aggregate([...parts.m.values()].sort((x, y) => x.time - y.time), tf)[0];
        const lb = p.bars[p.bars.length - 1];
        if (lb && lb.time === bt) { if (parts.m.size === 1 && lb.volume > b.volume && tf !== srcTf) { lb.high = Math.max(lb.high, b.high); lb.low = Math.min(lb.low, b.low); lb.close = b.close; } else Object.assign(lb, agg); p.dirtyFrom = p.bars.length - 1; }
        else { p.bars.push(agg); p.dirtyFrom = p.bars.length - 1; }
        flushPane(p);
      }
      const ev = C.processBar(st.acct, b, b.time, st.costs, st.sym); if (ev.length) onEvents(ev);
      updateStatus(); if (Date.now() - (st.liveSavedAt || 0) > 3000) { st.liveSavedAt = Date.now(); saveLive(); }
    }
    function subscribeLive() { if (liveUnsub) liveUnsub(); lastTick = Date.now(); liveUnsub = DATA.subscribeBars(symOf().id, srcTf === 1 ? '1m' : '5m', onLiveBar); }
    function watchdog() {
      if (!st.live) return;
      if (Date.now() - lastTick > C.STALE_MS) {
        $('#trn-badge').classList.add('is-stale');
        if (!pollT) pollT = setInterval(async () => { try { const r = await DATA.getBars(symOf().id, srcTf === 1 ? '1m' : '5m', { limit: 2, endSec: Math.floor(Date.now() / 1000) + 60 }); r.forEach(onLiveBar); } catch (e) { /* keep polling */ } }, C.POLL_MS);
        retryN++; setTimeout(() => { if (st.live && Date.now() - lastTick > C.STALE_MS) subscribeLive(); }, Math.min(30000, 2000 * 2 ** (retryN - 1)));
      } else { $('#trn-badge').classList.remove('is-stale'); if (pollT) { clearInterval(pollT); pollT = 0; } }
    }
    function countdown() {
      const n = $('#trn-cd'); const p = panes.main; const b = p.bars[p.bars.length - 1]; if (!st.live || !b) { n.hidden = true; return; }
      const now = Date.now() / 1000; const tf = st.mainTf; const end = tf >= 43200 ? Date.UTC(new Date(b.time * 1000).getUTCFullYear(), new Date(b.time * 1000).getUTCMonth() + 1, 1) / 1000 : C.bucketStart(now, tf) + tf * 60;
      const y = p.series.priceToCoordinate(b.close); if (y == null) { n.hidden = true; return; }
      n.hidden = false; n.textContent = C.fmtCountdown(end - now); n.style.top = (y + 18) + 'px'; n.className = 'trn-cd ' + (b.close >= b.open ? 'up' : 'dn');
    }
    function suspendLive() { if (liveUnsub) liveUnsub(); liveUnsub = null; clearInterval(liveTimer); clearInterval(pollT); clearInterval(cdT); pollT = 0; saveLive(); }
    async function resumeLive() {
      try { const last = src[src.length - 1]; const fresh = await DATA.getBars(symOf().id, srcTf === 1 ? '1m' : '5m', { limit: Math.min(1000, Math.ceil((Date.now() / 1000 - (last ? last.time : 0)) / srcSec()) + 2) }); fresh.filter((b) => !last || b.time >= last.time).forEach(onLiveBar); } catch (e) { /* stream will catch up */ }
      if (!st.live) return; subscribeLive(); liveTimer = setInterval(watchdog, C.WATCHDOG_MS); cdT = setInterval(countdown, 1000);
    }
    function exitLive() {
      if (liveUnsub) liveUnsub(); liveUnsub = null; clearInterval(liveTimer); clearInterval(pollT); clearInterval(cdT); pollT = 0; liveParts.clear();
      if (st.live) { st.live = false; saveLive(); }
      app.dataset.live = '0'; $('#trn-badge').hidden = true; $('#trn-cd').hidden = true; $('[data-act="live"]').textContent = '📡 Demo Live'; $('[data-act="live-reset"]').hidden = true;
    }
    function leaveLive() { exitLive(); const s = S.get('autosave', null); if (s && s.symbol === st.sym) applySnap(s); else loadAt(defaultTarget()); }

    // ---------------- controls ----------------
    async function changeSym(k) {
      if (!SYM_BY_K[k]) return; if (st.live) { saveLive(); exitLive(); st.sym = k; range = null; ctx.setParam('tsym', k); return enterLive(); }
      st.sym = k; range = null; ctx.setParam('tsym', k); if (draws) { draws.load((S.get('draws', {}) || {})[k] || []); renderProps(); syncDraw(); } await loadAt(defaultTarget());
    }
    function onTfSelect(sel, which) {
      const v = sel.value;
      if (v === 'add') { const r = C.parseTf(root.prompt(T('Khung tuỳ chỉnh (vd 7m, 2h, 3d, 2w)', 'Custom timeframe (e.g. 7m, 2h, 3d, 2w)'), '') || ''); if (r && !C.TF_LIST.includes(r.minutes) && !st.customTfs.some((c) => c.minutes === r.minutes)) { st.customTfs.push(r); S.set('custom-tfs-v1', st.customTfs); } renderTfSelects(); if (r) { sel = $(which === 'main' ? '#trn-tf' : which === 'htf' ? '#trn-htf' : '#trn-htf2'); sel.value = r.minutes; return onTfSelect(sel, which); } return; }
      if (v === 'del') { const lab = root.prompt(T('Xoá khung nào? ', 'Delete which? ') + st.customTfs.map((c) => c.label).join(', '), ''); const c = st.customTfs.find((x) => x.label === String(lab || '').trim()); if (c) { if ([st.mainTf, st.htfTf, st.htf2Tf].includes(c.minutes)) toast(T(`Đổi khỏi khung ${c.label} trước khi xoá`, `Switch away from ${c.label} before deleting it`)); else { st.customTfs.splice(st.customTfs.indexOf(c), 1); S.set('custom-tfs-v1', st.customTfs); } } renderTfSelects(); return; }
      const m = +v; const t0 = src[cur] ? src[cur].time : defaultTarget();
      if (which === 'main') { st.mainTf = m; S.del('zoom-main'); } else if (which === 'htf') st.htfTf = m; else st.htf2Tf = m;
      if (st.live) { exitLive(); return enterLive(); }
      loadAt(t0, { resetAccount: false }).then(() => { refreshLists(); renderLines(); renderMarkers(); });
    }
    on($('#trn-sym'), 'change', (e) => changeSym(e.target.value));
    on($('#trn-tf'), 'change', (e) => onTfSelect(e.target, 'main'));
    on($('#trn-htf'), 'change', (e) => onTfSelect(e.target, 'htf'));
    on($('#trn-htf2'), 'change', (e) => onTfSelect(e.target, 'htf2'));
    on($('#trn-speed'), 'change', (e) => { st.speed = +e.target.value; });
    on($('#trn-bars'), 'change', (e) => { st.barStyle = e.target.value; S.set('barstyle', st.barStyle); activePanes().forEach(setPaneData); });
    on($('#trn-layout'), 'change', (e) => {
      st.layout = e.target.value; S.set('layout', st.layout);
      if (st.layout === 'cols3') { let ch = false; if (!st.htfTf) { st.htfTf = st.mainTf < 60 ? 60 : 1440; ch = true; } if (!st.htf2Tf) { st.htf2Tf = st.mainTf < 240 ? 240 : 10080; ch = true; } if (ch) { renderTfSelects(); return loadAt(src[cur] ? src[cur].time : defaultTarget(), { resetAccount: false }).then(() => { refreshLists(); renderLines(); }); } }
      applyLayoutVars(); drawSessions();
    });
    on($('#trn-mlayout'), 'change', (e) => { app.dataset.mlayout = e.target.value; S.set('mobile-htf-layout-v1', e.target.value); applyLayoutVars(); });
    on($('#trn-date'), 'change', () => jump());
    on($('#trn-fee'), 'change', (e) => { const v = +e.target.value; if (e.target.value !== '' && v >= 0) { st.costs.feePct = v; saveCosts(); } else e.target.value = st.costs.feePct; });
    on($('#trn-slip'), 'change', (e) => { const v = +e.target.value; if (e.target.value !== '' && v >= 0) { st.costs.slipBps = v; saveCosts(); } else e.target.value = st.costs.slipBps; });
    on($('#trn-size'), 'input', () => { $('#trn-msize').value = $('#trn-size').value; if (st.costs.riskPct) { st.costs.riskPct = 0; saveCosts(); renderRiskUi(); } updateRisk(); });
    on($('#trn-msize'), 'input', () => { $('#trn-size').value = $('#trn-msize').value; markChip(); updateRisk(); });
    ['#trn-sl', '#trn-tp', '#trn-trig'].forEach((id) => on($(id), 'input', updateRisk));
    function markChip() { app.querySelectorAll('[data-ms]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.ms === +$('#trn-msize').value))); }
    let rep = 0, repI = 0;
    const bump = (d) => { const n = $('#trn-msize'); const v = Math.max(0, (+n.value || 0) + d * (+n.step || 100)); n.value = v; $('#trn-size').value = v; markChip(); updateRisk(); };
    app.querySelectorAll('.trn-mstep').forEach((b) => {
      on(b, 'pointerdown', (e) => { e.preventDefault(); const d = +b.dataset.step; bump(d); rep = setTimeout(() => { repI = setInterval(() => bump(d), 90); }, 400); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => on(b, ev, () => { clearTimeout(rep); clearInterval(repI); }));
    });
    async function jump() {
      const v = $('#trn-date').value; if (!v) return toast(T('Chọn ngày giờ trước', 'Pick a date/time first'));
      const t = Math.floor(new Date(v).getTime() / 1000); if (!isFinite(t)) return toast(T('Thời gian không hợp lệ', 'Invalid time'));
      if (!range) range = await symRange().catch(() => null); if (!range) return;
      const y = new Date(t * 1000).getFullYear(); const y0 = new Date(range.first * 1000).getUTCFullYear(), y1 = new Date(range.last * 1000).getUTCFullYear();
      if (t < range.first) return toast(T(`Không có dữ liệu năm ${y} (có: ${y0}–${y1})`, `No data for ${y} (available: ${y0}–${y1})`));
      if (t > range.last) return toast(T(`Ngoài phạm vi (dữ liệu tới ${fmtLocal(range.last)})`, `Out of range (data ends ${fmtLocal(range.last)})`));
      st.startTime = t; await loadAt(t); resetScales();
    }
    async function randomJump() {
      try { if (!range) range = await symRange(); const t = C.randomTime(range.first, range.last); st.startTime = t; await loadAt(t); resetScales(); }
      catch (e) { toast(T('Random thất bại', 'Random failed')); }
    }
    on(app, 'click', (e) => {
      const a = e.target.closest('[data-act]'); const ot = e.target.closest('[data-ot]'); const rp = e.target.closest('[data-rp]'); const rb = e.target.closest('[data-rb]'); const ms = e.target.closest('[data-ms]');
      if (ot) { st.orderType = ot.dataset.ot; app.querySelectorAll('[data-ot]').forEach((b) => b.setAttribute('aria-selected', String(b === ot))); $('#trn-trig-row').hidden = st.orderType === 'market'; updateRisk(); return; }
      if (rp) { const v = +rp.dataset.rp; st.costs.riskPct = st.costs.riskPct === v ? 0 : v; saveCosts(); renderRiskUi(); updateRisk(); return; }
      if (rb) { st.costs.riskBase = rb.dataset.rb; saveCosts(); renderRiskUi(); updateRisk(); return; }
      if (ms) { $('#trn-msize').value = ms.dataset.ms; $('#trn-size').value = ms.dataset.ms; markChip(); updateRisk(); return; }
      if (!a) return; const act = a.dataset.act;
      switch (act) {
        case 'play': togglePlay(); break; case 'step': step(); break; case 'stop': stop(); break; case 'jump': jump(); break; case 'random': if (!st.live) randomJump(); break;
        case 'buy': placeOrder(1); break; case 'sell': placeOrder(-1); break; case 'flat': flat('manual'); break;
        case 'mbuy': placeOrder(1, { type: 'market', sizeUsd: +$('#trn-msize').value, keep: true }); break; case 'msell': placeOrder(-1, { type: 'market', sizeUsd: +$('#trn-msize').value, keep: true }); break;
        case 'help': help(); break; case 'settings': settings(); break;
        case 'y': resetScales(); break;
        case 'sess': st.sessLines = !st.sessLines; S.set('sessionlines', st.sessLines ? '1' : '0'); a.setAttribute('aria-pressed', String(st.sessLines)); drawSessions(); break;
        case 'tools': DP.tools = !DP.tools; saveDP(); app.classList.toggle('is-tools', DP.tools); a.setAttribute('aria-pressed', String(DP.tools)); closeFly(); break;
        case 'pos-draw': drawFromPosition(); break;
        case 'drawer': app.classList.toggle('is-drawer'); break; case 'drawer-close': app.classList.remove('is-drawer'); break;
        case 'live': if (st.live) leaveLive(); else enterLive(); break;
        case 'live-reset': if (root.confirm(T('Đặt lại tài khoản demo về $10,000?\nToàn bộ lịch sử lệnh demo sẽ bị xoá.', 'Reset the demo account to $10,000?\nAll demo trade history will be deleted.'))) { S.del('live-account-v1'); st.acct = C.newAccount(); refreshLists(); renderMarkers(); renderLines(); updateStatus(); saveLive(); } break;
        case 'pend-del': { const i = st.acct.pendings.findIndex((o) => String(o.id) === a.dataset.id); if (i >= 0) st.acct.pendings.splice(i, 1); refreshLists(); renderLines(); if (st.live) saveLive(); break; }
        case 'clr-sl': setLevel(st.acct.pos, 'sl', null); break; case 'clr-tp': setLevel(st.acct.pos, 'tp', null); break;
        case 'add-sl': case 'add-tp': { const v = root.prompt(act === 'add-sl' ? 'SL' : 'TP', lastClose().toFixed(prec())); if (v != null && isFinite(+v) && +v > 0) setLevel(st.acct.pos, act === 'add-sl' ? 'sl' : 'tp', +v); break; }
        case 'ind-add': { const pk = a.dataset.pane; addInd(pk, $(`[data-ind-type="${pk}"]`).value, $(`[data-ind-par="${pk}"]`).value); $(`[data-ind-par="${pk}"]`).value = ''; break; }
        case 'ind-del': removeInd(a.dataset.pane, a.dataset.uid); break;
        case 'code-open': codeModal(a.dataset.pane); break; case 'code-edit': codeModal(a.dataset.pane, a.dataset.uid); break;
        case 'code-del': { const L2 = st.code[a.dataset.pane]; const i = L2.findIndex((x) => x.uid === a.dataset.uid); if (i >= 0) L2.splice(i, 1); const p = panes[a.dataset.pane]; if (p) renderCode(p, true); renderIndList(a.dataset.pane); scheduleSave(); break; } case 'ind-set': indSettings(a.dataset.pane, a.dataset.uid); break;
        case 'save-sess': saveSession(); break;
        case 'sess-del': idbDo('readwrite', (os) => os.delete(a.dataset.id)).then(renderSessions); break;
        case 'sess-load': idbDo('readonly', (os) => os.get(a.dataset.id)).then((s) => { if (s) { if (st.live) exitLive(); st.sym = s.symbol; $('#trn-sym').value = s.symbol; range = null; applySnap(s, { toast: T('Đã khôi phục phiên', 'Session restored'), drawings: true }); } }); break;
        default: break;
      }
    });
    app.querySelectorAll('[data-ind-type]').forEach((s) => on(s, 'change', () => indHint(s.dataset.indType)));
    // drawing keys: Ctrl+Z/Y undo/redo, Ctrl+C/V copy/paste, Alt+letter picks a tool, Shift+D hide/show, Enter ends a path
    function drawKey(e) {
      if (!draws || !$('#trn-modal').hidden) return false;
      const mod = e.ctrlKey || e.metaKey; const k = (e.key || '').toLowerCase();
      if (mod && !e.altKey) {
        if (k === 'z' && !e.shiftKey) { e.preventDefault(); drawAct('undo'); return true; }
        if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); drawAct('redo'); return true; }
        if (k === 'c' && draws.selected) { e.preventDefault(); draws.copy(); toast(DI18N.copied || T('Đã sao chép', 'Copied')); return true; }
        if (k === 'v' && draws.paste()) { e.preventDefault(); return true; }
        return false;
      }
      if (e.altKey && !mod && !e.shiftKey) { const t = DRAW_ALT[e.code]; if (t) { e.preventDefault(); pickTool(t); return true; } return false; }
      if (e.shiftKey && !mod && !e.altKey && e.code === 'KeyD') { e.preventDefault(); drawAct('hide'); return true; }
      if (e.key === 'Enter' && draws.finish()) { e.preventDefault(); return true; }
      return false;
    }
    const onKeyFn = (e) => {
      if (!el.isConnected || (ctx.active ? !ctx.active() : el.offsetParent === null)) return;
      const tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'SELECT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
      if (drawKey(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') { hideCtx(); hideTip(); if (!$('#trn-modal').hidden) closeModal(); else if (flyG) closeFly(); else if (draws) draws.cancel(); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && draws && draws.selected) { e.preventDefault(); draws.deleteSelected(); return; }
      if (!$('#trn-modal').hidden) return;
      const k = e.key.toLowerCase();
      if (k === 'b') placeOrder(1); else if (k === 's') placeOrder(-1); else if (k === 'f') flat('manual');
      else if (e.key === ' ') { e.preventDefault(); togglePlay(); } else if (e.key === 'ArrowRight') { e.preventDefault(); step(); } else return;
    };
    if (typeof ctx.onKey === 'function') ctx.onKey(onKeyFn); else on(document, 'keydown', onKeyFn);

    // ---------------- boot ----------------
    if (!LWC || !DATA) { el.innerHTML = `<p class="trn-empty">${T('Thiếu thư viện biểu đồ.', 'Chart library missing.')}</p>`; return { destroy() {} }; }
    ['main', 'htf', 'htf2'].forEach(makePane);
    // ---------------- drawing tools ----------------
    // The chart's own engine on the main pane: anchored in time, stored per symbol (survive TF changes) and inside saved
    // sessions. Our own toolbar: grouped rail with flyouts, tooltips, favourites bar, properties bar, edit dialog, menu.
    draws = null;
    const drawTheme = () => { const TH = theme(); return { accent: TH.accent, up: TH.up, down: TH.down, bg: TH.bg, ink: TH.text, surface: css('--color-surface-2', '#1c1c1f'), info: css('--color-info', '#4C9AFF'), warn: css('--color-warn', '#FF8A3D'), mark: TH.accent, onAccent: (c) => (C.luma(toHex(c)) > 0.55 ? '#121110' : '#ffffff'), font: css('--font-sans', 'sans-serif'), css: (n) => css(n, TH.accent) }; };
    const rail = $('#trn-rail'), propsEl = $('#trn-props'), hintEl = $('#trn-dhint'), favEl = $('#trn-favs'), tipEl = $('#trn-tip');
    const colorOf = (v) => (v && String(v).startsWith('--') ? css(v, '#888888') : v || css('--color-accent', '#FFC72C'));
    const toHex = (c) => { c = String(c || '').trim(); if (/^#[0-9a-f]{6}$/i.test(c)) return c; if (/^#[0-9a-f]{8}$/i.test(c)) return c.slice(0, 7); if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c.slice(1).split('').map((x) => x + x).join(''); const m = c.match(/[\d.]+/g); return m && m.length >= 3 ? '#' + m.slice(0, 3).map((x) => Math.max(0, Math.min(255, Math.round(+x))).toString(16).padStart(2, '0')).join('') : '#ffc72c'; };
    const lockedToast = () => toast(DI18N.lockedDraw || T('Hình đang khoá — mở khoá trước', 'Drawing is locked — unlock it first'));
    const VARIANT_TOOL = { schiff: 'schiff', modschiff: 'modschiff', inside: 'insidefork' };
    const typeTool = (d) => (d.type === 'pitchfork' && VARIANT_TOOL[d.style && d.style.variant]) || d.type;
    function askText(title, init) {
      return new Promise((res) => {
        let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
        const dlg = modal(`<form class="trn-askf"><div class="trn-dlg-h"><b>${esc(title)}</b><button type="button" class="trn-btn" data-close aria-label="${T('Đóng', 'Close')}">✕</button></div>
          <div class="trn-form"><textarea class="trn-ask" rows="3" maxlength="500" aria-label="${esc(title)}">${esc(init || '')}</textarea><p class="trn-hint">${T('Enter để lưu · Shift+Enter xuống dòng', 'Enter saves · Shift+Enter for a new line')}</p></div>
          <div class="trn-dlg-f"><span class="trn-grow"></span><button type="button" class="trn-btn" data-close>${T('Huỷ', 'Cancel')}</button><button type="submit" class="trn-btn trn-btn-accent">OK</button></div></form>`, 'trn-askdlg');
        const ta = dlg.querySelector('textarea'); setTimeout(() => { ta.focus(); ta.select(); }, 30);
        ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); dlg.querySelector('form').requestSubmit(); } else if (e.key === 'Escape') { e.preventDefault(); closeModal(); } });
        dlg.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const v = ta.value; fin(v); closeModal(); });
        const mo = new MutationObserver(() => { if ($('#trn-modal').hidden) { mo.disconnect(); fin(null); } }); mo.observe($('#trn-modal'), { attributes: true, attributeFilter: ['hidden'] });
      });
    }
    function confirmBox(msg, okText) {
      return new Promise((res) => {
        let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
        const dlg = modal(`<div class="trn-dlg-h"><b>${esc(msg)}</b><button type="button" class="trn-btn" data-close aria-label="${T('Đóng', 'Close')}">✕</button></div>
          <div class="trn-dlg-f"><span class="trn-grow"></span><button type="button" class="trn-btn" data-close>${T('Huỷ', 'Cancel')}</button><button type="button" class="trn-btn trn-btn-danger" data-ok>${esc(okText || 'OK')}</button></div>`, 'trn-confirm');
        dlg.querySelector('[data-ok]').addEventListener('click', () => { fin(true); closeModal(); });
        setTimeout(() => dlg.querySelector('[data-ok]').focus(), 30);
        const mo = new MutationObserver(() => { if ($('#trn-modal').hidden) { mo.disconnect(); fin(false); } }); mo.observe($('#trn-modal'), { attributes: true, attributeFilter: ['hidden'] });
      });
    }
    if (root.BCDrawings) {
      draws = root.BCDrawings.create({
        chart: panes.main.chart, container: panes.main.box, series: () => (panes.main.alt || panes.main.series), bars: () => panes.main.bars, tfSec: () => st.mainTf * 60,
        fmt: (v) => Number(v).toFixed(prec()), fmtTime: (t) => fmtLocal(t), theme: drawTheme, t: (k) => DI18N[k] || k,
        promptText: (init) => askText(DI18N.textPrompt || T('Nội dung ghi chú', 'Note text'), init), toast,
        onChange: (list) => { const all = S.get('draws', {}) || {}; all[st.sym] = list; S.set('draws', all); syncDraw(); renderProps(); },
        onTool: (tl) => syncDraw(tl), onSelect: () => renderProps(),
        onEdit: (d) => editDrawing(d), onContext: (d, x, y) => drawMenu(d, x, y), defaults: (type) => (DP.style && DP.style[type]) || null,
      });
      draws.load((S.get('draws', {}) || {})[st.sym] || []);
      draws.setMagnet(DP.magnet); draws.setHidden(DP.hidden); draws.setLocked(DP.locked);
    }
    function setGroupTool(g, t) {
      if (g[1].length < 2) return; DP.last[g[0]] = t; saveDP();
      const b = rail.querySelector(`.trn-tb[data-g="${g[0]}"]`); if (!b || b.dataset.tool === t) return;
      b.dataset.tool = t; b.setAttribute('aria-label', toolName(t)); b.dataset.tip = toolName(t); b.dataset.hint = toolHint(t);
      if (DRAW_KEYS[t]) b.dataset.key = DRAW_KEYS[t]; else delete b.dataset.key;
      b.querySelector('use').setAttribute('href', '#i-' + (t === 'cursor' ? 'cursor' : 't-' + t));
    }
    function syncDraw(tool) {
      if (!draws) return; const cur = tool || draws.tool;
      rail.querySelectorAll('.trn-tg').forEach((w) => { const g = DRAW_GROUPS.find((x) => x[0] === w.dataset.group); const on = g[1].includes(cur); if (on) setGroupTool(g, cur); w.querySelector('.trn-tb').setAttribute('aria-pressed', String(on)); });
      app.querySelectorAll('.trn-fly-pick, #trn-favs [data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === cur)));
      const set = (a, v) => { const b = rail.querySelector(`[data-dact="${a}"]`); if (b) b.setAttribute('aria-pressed', String(!!v)); };
      set('magnet', DP.magnet); set('lock', DP.locked); set('hide', DP.hidden); set('favbar', DP.favbar); set('labels', DP.labels);
      rail.querySelector('[data-dact="undo"]').disabled = !draws.undoTs(); rail.querySelector('[data-dact="redo"]').disabled = !draws.redoTs();
      if (cur !== 'cursor') { hintEl.innerHTML = `${toolIc(cur)}<span><b>${esc(toolName(cur))}</b> — ${esc(toolHint(cur))}</span><button type="button" data-dcancel aria-label="${T('Thoát công cụ (Esc)', 'Leave the tool (Esc)')}">✕</button>`; hintEl.hidden = false; }
      else hintEl.hidden = true;
    }
    function pickTool(t) {
      if (!draws) return; const g = groupOf(t); if (g) setGroupTool(g, t);
      closeFly(); draws.setTool(draws.tool === t && t !== 'cursor' ? 'cursor' : t);
    }
    // flyouts: right of the rail on desktop, a bottom sheet over the tool strip on phones
    let flyG = '';
    function openFly(id, anchor) {
      if (flyG === id) { closeFly(); return; }
      closeFly(); const f = rail.querySelector(`[data-flyg="${id}"]`); if (!f) return; flyG = id; f.hidden = false; hideTip();
      const more = rail.querySelector(`[data-fly="${id}"]`); if (more) more.setAttribute('aria-expanded', 'true');
      if (!isPhone()) { const rr = rail.getBoundingClientRect(), ar = (anchor || more).getBoundingClientRect(); f.style.top = Math.max(4, Math.min(rr.height - f.offsetHeight - 4, ar.top - rr.top - 6)) + 'px'; } else f.style.top = '';
    }
    function closeFly() { if (!flyG) return; const f = rail.querySelector(`[data-flyg="${flyG}"]`); if (f) f.hidden = true; const m = rail.querySelector(`[data-fly="${flyG}"]`); if (m) m.setAttribute('aria-expanded', 'false'); flyG = ''; }
    on(document, 'pointerdown', (e) => { if (flyG && !e.target.closest('.trn-fly, .trn-tg')) closeFly(); });
    function toggleFav(t) { DP.favs = DP.favs.includes(t) ? DP.favs.filter((x) => x !== t) : DP.favs.concat(t); saveDP(); renderFavs(); }
    function drawAct(a) {
      if (!draws) return;
      if (a === 'undo') { if (!draws.undo()) toast(DI18N.nothingUndo || T('Không có gì để hoàn tác', 'Nothing to undo')); }
      else if (a === 'redo') { if (!draws.redo()) toast(DI18N.nothingRedo || T('Không có gì để làm lại', 'Nothing to redo')); }
      else if (a === 'magnet') { DP.magnet = !DP.magnet; draws.setMagnet(DP.magnet); toast(DP.magnet ? T('Nam châm: bật — điểm vẽ bám O/H/L/C', 'Magnet on — points snap to O/H/L/C') : T('Nam châm: tắt', 'Magnet off')); }
      else if (a === 'lock') { DP.locked = !DP.locked; draws.setLocked(DP.locked); toast(DP.locked ? T('Đã khoá tất cả hình vẽ', 'All drawings locked') : T('Đã mở khoá hình vẽ', 'Drawings unlocked')); }
      else if (a === 'hide') { DP.hidden = !DP.hidden; draws.setHidden(DP.hidden); toast(DP.hidden ? T('Đã ẩn hình vẽ (không xoá)', 'Drawings hidden (not removed)') : T('Đã hiện hình vẽ', 'Drawings shown')); }
      else if (a === 'clear') {
        const n = draws.list.length; if (!n) { toast(T('Chưa có hình vẽ nào', 'No drawings yet')); return; }
        confirmBox(T(`Xoá tất cả ${n} hình vẽ của ${symOf().label}?`, `Remove all ${n} drawings on ${symOf().label}?`), T('Xoá tất cả', 'Remove all')).then((ok) => { if (ok) { draws.clear(); toast(T('Đã xoá — Ctrl+Z để hoàn tác', 'Removed — Ctrl+Z to undo')); } });
        return;
      }
      else if (a === 'favbar') { DP.favbar = !DP.favbar; renderFavs(); }
      else if (a === 'labels') { DP.labels = !DP.labels; app.classList.toggle('is-dlabels', DP.labels); }
      saveDP(); syncDraw(); renderProps();
    }
    on(rail, 'click', (e) => {
      const b = e.target.closest('button'); if (!b || !draws) return;
      if (b.hasAttribute('data-flyclose')) { closeFly(); return; }
      if (b.dataset.fly) { openFly(b.dataset.fly, b.closest('.trn-tg')); return; }
      if (b.dataset.fav) { toggleFav(b.dataset.fav); b.setAttribute('aria-pressed', String(DP.favs.includes(b.dataset.fav))); return; }
      if (b.dataset.tool) {
        // phones: a group button opens its sheet (names + how-to) instead of arming the last tool blindly
        if (b.dataset.g && isPhone() && rail.querySelector(`[data-flyg="${b.dataset.g}"]`)) { openFly(b.dataset.g, b.closest('.trn-tg')); return; }
        pickTool(b.dataset.tool); return;
      }
      if (b.dataset.dact) drawAct(b.dataset.dact);
    });
    on(rail, 'contextmenu', (e) => { const w = e.target.closest('.trn-tg'); if (w && rail.querySelector(`[data-flyg="${w.dataset.group}"]`)) { e.preventDefault(); openFly(w.dataset.group, w); } });
    on(hintEl, 'click', (e) => { if (e.target.closest('[data-dcancel]') && draws) { draws.cancel(); if (draws.tool !== 'cursor') draws.setTool('cursor'); } });
    // favourites bar (desktop)
    function renderFavs() {
      const show = DP.favbar && DP.favs.length > 0 && !isPhone(); favEl.hidden = !show; if (!show) return;
      const cur = draws ? draws.tool : 'cursor';
      favEl.innerHTML = DP.favs.filter((t) => groupOf(t)).map((t) => `<button type="button" data-tool="${t}" aria-pressed="${cur === t}" ${tipAttrs(toolName(t), DRAW_KEYS[t], toolHint(t))}>${toolIc(t)}</button>`).join('')
        + `<i class="trn-tsep"></i><button type="button" class="trn-favs-x" data-favhide ${tipAttrs(T('Ẩn thanh yêu thích (bật lại bằng ★ ở thanh bên trái)', 'Hide the favourites bar (★ on the left rail brings it back)'))}>✕</button>`;
    }
    on(favEl, 'click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-favhide')) { DP.favbar = false; saveDP(); renderFavs(); syncDraw(); return; } if (b.dataset.tool) pickTool(b.dataset.tool); });
    on(root, 'resize', () => { renderFavs(); closeFly(); });
    // tooltips: name, shortcut and how-to; mouse only (touch gets the flyout sheet and the armed-tool hint instead)
    let tipT = 0, tipFor = null;
    function showTip(b) {
      if (!b.isConnected || !b.dataset.tip) return;
      tipEl.innerHTML = `<b>${esc(b.dataset.tip)}</b>${b.dataset.key ? `<kbd>${esc(b.dataset.key)}</kbd>` : ''}${b.dataset.hint ? `<small>${esc(b.dataset.hint)}</small>` : ''}`;
      tipEl.hidden = false; const ar = app.getBoundingClientRect(), r = b.getBoundingClientRect(); const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
      const side = !!b.closest('.trn-tools-in');
      let x = side ? r.right + 8 : r.left + r.width / 2 - w / 2, y = side ? r.top + r.height / 2 - h / 2 : r.bottom + 8;
      if (!side && y + h > ar.bottom - 4) y = r.top - h - 8;
      tipEl.style.left = Math.max(4, Math.min(ar.width - w - 4, x - ar.left)) + 'px'; tipEl.style.top = Math.max(4, Math.min(ar.height - h - 4, y - ar.top)) + 'px';
    }
    function hideTip() { clearTimeout(tipT); tipFor = null; tipEl.hidden = true; }
    on(app, 'pointerover', (e) => { if (e.pointerType !== 'mouse') return; const b = e.target.closest('[data-tip]'); if (b === tipFor) return; hideTip(); if (!b || b.closest('.trn-fly')) return; tipFor = b; tipT = setTimeout(() => showTip(b), 280); });
    on(app, 'pointerleave', hideTip); on(app, 'pointerdown', hideTip, { capture: true });

    // properties bar of the selected drawing: colour, width, line style, extend, fill, text, R:R + order (position), edit, clone, front, lock, delete
    function posCalc(d) {
      const side = d.type === 'long' ? 1 : -1; const entry = d.pts[0].p, sl = d.pts[1].p, tp = d.tp;
      let size = +$('#trn-size').value || 0;
      if (st.costs.riskPct > 0) { const base = st.costs.riskBase === 'initial' ? st.acct.initial : st.acct.equity; const r = C.riskSize({ base, pct: st.costs.riskPct, entry, sl }); if (r) size = r.size; }
      const pv = C.preview({ entry, size, sl, tp }) || {};
      return { side, entry, sl, tp, size, pv, ok: side > 0 ? sl < entry && tp > entry : sl > entry && tp < entry };
    }
    const pb = (attrs, inner, tip, on2) => `<button type="button" class="trn-pb${on2 ? ' is-on' : ''}" ${attrs} ${tipAttrs(tip)}>${inner}</button>`;
    function renderProps() {
      const d = draws && draws.selected;
      if (!d || d.type === 'measure' || DP.hidden) { propsEl.hidden = true; propsEl.innerHTML = ''; return; }
      const c = d.style.color || ''; const hex = toHex(colorOf(c)); const isPos = d.type === 'long' || d.type === 'short';
      let h = `<span class="trn-pname">${toolIc(typeTool(d))}<b>${esc(toolName(typeTool(d)))}</b>${d.locked ? ' 🔒' : ''}</span><i class="trn-psep"></i>`;
      if (!isPos) {
        h += `<span class="trn-pgrp" role="group" aria-label="${T('Màu', 'Colour')}">${DT_SWATCH.map((v) => `<button type="button" class="trn-sw${c === v ? ' is-on' : ''}" data-pc="${v}" style="--sw:var(${v})" aria-label="${T('Màu', 'Colour')} ${v.slice(8)}"></button>`).join('')}`
          + `<label class="trn-pcol" ${tipAttrs(T('Màu tuỳ chọn…', 'Custom colour…'))}><input type="color" data-pcol value="${hex}"><span style="background:${hex}"></span></label></span><i class="trn-psep"></i>`;
      }
      if (!DT_NOLINE.includes(d.type)) {
        h += `<select class="trn-psel" data-pw aria-label="${T('Độ dày nét', 'Line width')}">${[1, 2, 3, 4].map((w) => `<option value="${w}"${(d.style.width || 2) === w ? ' selected' : ''}>${w}px</option>`).join('')}</select>`
          + `<select class="trn-psel" data-pd aria-label="${T('Kiểu nét', 'Line style')}">${[['solid', '━ ' + T('Liền', 'Solid')], ['dashed', '╍ ' + T('Đứt', 'Dashed')], ['dotted', '┅ ' + T('Chấm', 'Dotted')]].map(([v, l]) => `<option value="${v}"${(d.style.dash || 'solid') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
      }
      if (DT_EXT.includes(d.type)) h += pb('data-pext', '⟶', T('Kéo dài sang phải', 'Extend right'), d.style.extR);
      if (DT_FILL.includes(d.type)) h += pb('data-pfill', '▦', T('Tô nền', 'Fill'), d.style.fill !== false);
      if (DT_TEXT.includes(d.type)) h += pb('data-ptext', '<b>T</b>', T('Sửa chữ', 'Edit text'));
      if (isPos) {
        const v = posCalc(d); const pv = v.pv;
        h += `<span class="trn-prr" data-prr>${pv.rr != null ? `R:R <b>1:${pv.rr.toFixed(2)}</b>` : 'R:R —'}${pv.loss != null ? ` · <span class="dn">−${C.fmtMoney(pv.loss)}</span>` : ''}${pv.profit != null ? ` / <span class="up">+${C.fmtMoney(pv.profit)}</span>` : ''} <small>${T('KL', 'Size')} ${C.fmtMoney(v.size, 0)}</small></span>`
          + pb('data-pflip', '⇅', T('Đổi chiều Long ↔ Short', 'Flip Long ↔ Short'))
          + `<button type="button" class="trn-pb trn-porder ${d.type === 'long' ? 'is-buy' : 'is-sell'}" data-porder ${tipAttrs(T('Đặt lệnh giả lập theo hình: giá vào, SL, TP (market nếu sát giá hiện tại, không thì limit/stop)', 'Place a simulated order from the tool: entry, SL, TP (market when at the current price, else limit/stop)'))}>${d.type === 'long' ? 'BUY' : 'SELL'} ${T('theo hình', 'from tool')}</button>`;
      }
      h += '<i class="trn-psep"></i>' + pb('data-pedit', ico('pen'), T('Sửa chi tiết… (bấm đúp vào hình)', 'Edit details… (double-click the drawing)')) + pb('data-pclone', ico('copy'), T('Nhân bản', 'Clone'))
        + pb('data-pfront', '⇡', T('Đưa lên trên', 'Bring to front')) + pb('data-plock', ico('lock'), d.locked ? T('Mở khoá hình này', 'Unlock this drawing') : T('Khoá hình này', 'Lock this drawing'), d.locked)
        + pb('data-pdel', ico('trash'), T('Xoá (Del)', 'Delete (Del)'));
      propsEl.innerHTML = h; propsEl.hidden = false; propsEl.classList.toggle('is-locked', !!d.locked);
    }
    function patchStyle(d, k, v) {
      if (d.locked) { lockedToast(); return; }
      const style = Object.assign({}, d.style, { [k]: v }); draws.update(d, { style });
      if (['color', 'width', 'dash'].includes(k)) { DP.style = DP.style || {}; DP.style[d.type] = { color: style.color, width: style.width, dash: style.dash }; saveDP(); }
    }
    function editText(d) {
      if (d.locked) { lockedToast(); return; }
      askText(DI18N.textPrompt || T('Nội dung', 'Text'), d.text || '').then((v) => { if (v == null) return; if (!v.trim() && (d.type === 'text' || d.type === 'callout')) { toast(T('Nội dung trống — giữ nguyên', 'Empty text — kept as is')); return; } draws.update(d, { text: v }); });
    }
    function flipPos(d) {
      if (d.locked) { lockedToast(); return; }
      const e = d.pts[0].p; draws.update(d, { type: d.type === 'long' ? 'short' : 'long', pts: [d.pts[0], { t: d.pts[1].t, p: 2 * e - d.pts[1].p }], tp: 2 * e - d.tp });
    }
    // Long/Short tool → simulated order (same engine as the order ticket: fees, slippage, SL/TP, pending fills)
    function orderFromDrawing(d) {
      if (!src[cur] || st.loading) return; const v = posCalc(d);
      if (!v.ok) { toast(T('SL/TP của hình chưa hợp lệ (Long: SL < vào < TP · Short: ngược lại)', 'The tool’s levels are invalid (Long: SL < entry < TP · Short: the reverse)')); return; }
      if (!(v.size > 0)) { toast(T('Khối lượng không hợp lệ', 'Size invalid')); return; }
      const c = lastClose(); const near = Math.abs(v.entry - c) <= Math.abs(c) * 0.0005; const r = (x) => +x.toFixed(prec());
      const type = near ? 'market' : C.ctxOrderType(v.side > 0 ? 'buy' : 'sell', v.entry < c);
      const before = st.acct.pos;
      placeOrder(v.side, { type, price: r(v.entry), sl: r(v.sl), tp: r(v.tp), sizeUsd: v.size, keep: true });
      if (type === 'market' && st.acct.pos && st.acct.pos !== before) toast(`${v.side > 0 ? 'LONG' : 'SHORT'} market @ ${st.acct.pos.entry.toFixed(prec())} · SL ${r(v.sl)} · TP ${r(v.tp)}`);
    }
    // open position → Long/Short tool on the chart (entry, SL, TP), so R:R can be read and adjusted visually
    function drawFromPosition() {
      const p = st.acct.pos; if (!p || !draws) return;
      if (p.sl == null || p.tp == null) { toast(T('Cần đặt cả SL và TP để vẽ vị thế', 'Set both SL and TP to draw the position')); return; }
      const t0 = p.time || nowTime(); const d = draws.add({ type: p.side > 0 ? 'long' : 'short', pts: [{ t: t0, p: p.entry }, { t: t0 + 20 * st.mainTf * 60, p: p.sl }], tp: p.tp, style: { color: '', width: 2, dash: 'solid' } });
      draws.select(d); toast(T('Đã vẽ vị thế đang mở lên biểu đồ', 'Open position drawn on the chart'));
    }
    on(propsEl, 'click', (e) => {
      const b = e.target.closest('button'); const d = draws && draws.selected; if (!b || !d) return;
      if (b.dataset.pc) patchStyle(d, 'color', b.dataset.pc);
      else if (b.hasAttribute('data-pext')) patchStyle(d, 'extR', !d.style.extR);
      else if (b.hasAttribute('data-pfill')) patchStyle(d, 'fill', d.style.fill === false);
      else if (b.hasAttribute('data-ptext')) editText(d);
      else if (b.hasAttribute('data-pflip')) flipPos(d);
      else if (b.hasAttribute('data-porder')) orderFromDrawing(d);
      else if (b.hasAttribute('data-pedit')) editDrawing(d);
      else if (b.hasAttribute('data-pclone')) { draws.copy(d); draws.paste(); }
      else if (b.hasAttribute('data-pfront')) draws.toFront(d);
      else if (b.hasAttribute('data-plock')) draws.update(d, { locked: !d.locked });
      else if (b.hasAttribute('data-pdel')) draws.remove(d);
    });
    on(propsEl, 'change', (e) => {
      const d = draws && draws.selected; if (!d) return; const t = e.target;
      if (t.matches('[data-pcol]')) patchStyle(d, 'color', t.value); else if (t.matches('[data-pw]')) patchStyle(d, 'width', +t.value); else if (t.matches('[data-pd]')) patchStyle(d, 'dash', t.value);
    });
    // edit dialog (double-click, ✎ in the bar, or the drawing's menu): text, colour, width, style, extend, fill, info, exact prices, lock
    function editDrawing(d) {
      if (!d || !draws) return; const isPos = d.type === 'long' || d.type === 'short'; const f = (v) => (+v).toFixed(prec()); const hex = toHex(colorOf(d.style.color));
      const chk = (k, label, on2) => `<label class="trn-chk"><input type="checkbox" data-e="${k}"${on2 ? ' checked' : ''}> ${label}</label>`;
      const numRow = (k, label, v) => `<label class="trn-f2"><span>${label}</span><input type="number" step="any" data-e="${k}" value="${f(v)}" inputmode="decimal"></label>`;
      const priceOne = ['hline', 'hray', 'pricelabel'].includes(d.type);
      const dlg = modal(`<div class="trn-dlg-h"><b>${T('Sửa hình vẽ', 'Edit drawing')} · ${esc(toolName(typeTool(d)))}</b><button type="button" class="trn-btn" data-close aria-label="${T('Đóng', 'Close')}">✕</button></div><div class="trn-form">
        ${DT_TEXT.includes(d.type) ? `<label class="trn-f2 trn-f2t"><span>${T('Nội dung', 'Text')}</span><textarea data-e="text" rows="2" maxlength="500">${esc(d.text || '')}</textarea></label>` : ''}
        ${!isPos ? `<label class="trn-f2"><span>${T('Màu', 'Colour')}</span><input type="color" data-e="color" value="${hex}"></label>` : ''}
        ${!DT_NOLINE.includes(d.type) ? `<label class="trn-f2"><span>${T('Độ dày', 'Width')}</span><select data-e="width">${[1, 2, 3, 4].map((w) => `<option value="${w}"${(d.style.width || 2) === w ? ' selected' : ''}>${w}px</option>`).join('')}</select></label>
          <label class="trn-f2"><span>${T('Kiểu nét', 'Line style')}</span><select data-e="dash">${[['solid', T('Liền', 'Solid')], ['dashed', T('Đứt', 'Dashed')], ['dotted', T('Chấm', 'Dotted')]].map(([v, l]) => `<option value="${v}"${(d.style.dash || 'solid') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
        ${d.type === 'text' ? `<label class="trn-f2"><span>${T('Cỡ chữ', 'Font size')}</span><input type="number" min="9" max="40" data-e="size" value="${d.style.size || 14}"></label>` : ''}
        ${priceOne ? numRow('p0', T('Giá', 'Price'), d.pts[0].p) : ''}
        ${isPos ? numRow('p0', T('Giá vào', 'Entry'), d.pts[0].p) + numRow('p1', 'Stop loss', d.pts[1].p) + numRow('tp', 'Take profit', d.tp) : ''}
        ${d.type === 'tline' ? chk('extL', T('Kéo dài sang trái', 'Extend left'), d.style.extL) : ''}${DT_EXT.includes(d.type) ? chk('extR', T('Kéo dài sang phải', 'Extend right'), d.style.extR) : ''}
        ${d.type === 'tline' ? chk('info', T('Hiện Δ giá, %, số nến', 'Show Δ price, %, bars'), d.style.info) : ''}${DT_FILL.includes(d.type) ? chk('fill', T('Tô nền', 'Fill'), d.style.fill !== false) : ''}
        ${chk('locked', T('Khoá hình này (không kéo/sửa nhầm)', 'Lock this drawing (no accidental moves)'), d.locked)}</div>
        <div class="trn-dlg-f"><button type="button" class="trn-btn trn-btn-danger" data-edel>${T('Xoá', 'Delete')}</button><span class="trn-grow"></span><button type="button" class="trn-btn" data-close>${T('Huỷ', 'Cancel')}</button><button type="button" class="trn-btn trn-btn-accent" data-ok>${T('Áp dụng', 'Apply')}</button></div>`, 'trn-editdlg');
      const val = (k) => { const n = dlg.querySelector(`[data-e="${k}"]`); return n ? (n.type === 'checkbox' ? n.checked : n.value) : undefined; };
      dlg.querySelector('[data-edel]').addEventListener('click', () => { closeModal(); if (d.locked) draws.update(d, { locked: false }); draws.remove(d); });
      dlg.querySelector('[data-ok]').addEventListener('click', () => {
        const style = Object.assign({}, d.style); const patch = { style, locked: !!val('locked') };
        const col = val('color'); if (col !== undefined && col.toLowerCase() !== hex.toLowerCase()) style.color = col;
        if (val('width') !== undefined) style.width = +val('width'); if (val('dash') !== undefined) style.dash = val('dash'); if (val('size') !== undefined) style.size = Math.max(9, Math.min(40, +val('size') || 14));
        ['extL', 'extR', 'info'].forEach((k) => { if (val(k) !== undefined) style[k] = val(k); }); if (val('fill') !== undefined) style.fill = val('fill');
        if (val('text') !== undefined) patch.text = val('text');
        const num = (k) => { const v = val(k); return v === undefined || v === '' || !isFinite(+v) ? null : +v; };
        if (num('p0') != null || num('p1') != null) { const pts = d.pts.map((q) => Object.assign({}, q)); if (num('p0') != null) pts[0].p = num('p0'); if (isPos && num('p1') != null) pts[1].p = num('p1'); patch.pts = pts; }
        if (isPos && num('tp') != null) patch.tp = num('tp');
        draws.update(d, patch); closeModal();
      });
    }
    function drawMenu(d, clientX, clientY) {
      const isPos = d.type === 'long' || d.type === 'short'; const items = [{ t: toolName(typeTool(d)), head: true }, { t: '✎ ' + T('Sửa chi tiết…', 'Edit details…'), a: () => editDrawing(d) }];
      if (isPos) items.push({ t: `▶ ${d.type === 'long' ? 'BUY' : 'SELL'} ${T('theo hình', 'from tool')}`, cls: d.type === 'long' ? 'up' : 'dn', a: () => orderFromDrawing(d) }, { t: '⇅ ' + T('Đổi chiều Long ↔ Short', 'Flip Long ↔ Short'), a: () => flipPos(d) });
      if (DT_TEXT.includes(d.type)) items.push({ t: 'T ' + T('Sửa chữ…', 'Edit text…'), a: () => editText(d) });
      items.push({ t: '⧉ ' + T('Nhân bản', 'Clone'), a: () => { draws.copy(d); draws.paste(); } }, { t: '⇡ ' + T('Đưa lên trên', 'Bring to front'), a: () => draws.toFront(d) },
        { t: (d.locked ? '🔓 ' + T('Mở khoá', 'Unlock') : '🔒 ' + T('Khoá', 'Lock')), a: () => draws.update(d, { locked: !d.locked }) }, { sep: true }, { t: '✕ ' + T('Xoá', 'Delete'), cls: 'dn', a: () => draws.remove(d) });
      showMenu(items, clientX, clientY);
    }
    app.classList.toggle('is-tools', !!DP.tools); app.classList.toggle('is-dlabels', !!DP.labels);
    { const tb = $('[data-act="tools"]'); if (tb) tb.setAttribute('aria-pressed', String(!!DP.tools)); }
    renderFavs(); syncDraw();
    // crosshair sync main → HTF panes, visible-range → session lines + sticky zoom
    panes.main.chart.subscribeCrosshairMove((pr) => { for (const k of ['htf', 'htf2']) { const p = panes[k]; if (!tfOfPane(k) || !p.bars.length) continue; if (!pr || !pr.time) { p.chart.clearCrosshairPosition(); continue; } const t = C.bucketStart(pr.time, tfOfPane(k)); const b = p.bars.find((x) => x.time === t); if (b) p.chart.setCrosshairPosition(b.close, t, p.series); } });
    panes.main.chart.timeScale().subscribeVisibleLogicalRangeChange((r) => { drawSessions(); if (r && !st.loading) { const n = Math.round(r.to - r.from - C.RIGHT_OFFSET); if (n >= 5 && Math.abs(n - C.VISIBLE_BARS) > 2) S.set('zoom-main', n); } });
    ctx.onTheme(() => applyTheme());
    renderRiskUi(); ['main', 'htf', 'htf2'].forEach((k) => { indHint(k); renderIndList(k); }); renderSessions(); markChip();
    function boot() {
      if (sig && sig.aborted) return;
      $('#trn-sym').innerHTML = symOpts();
      st.sym = resolveSym(ctx.param('tsym') || ctx.param('sym')) || (auto && SYM_BY_K[auto.symbol] ? auto.symbol : null) || (SYM_BY_K[st.sym] ? st.sym : 'btc'); $('#trn-sym').value = st.sym;
      const liveA = S.get('live-account-v1', null); const deep = resolveSym(ctx.param('tsym'));
      if (liveA && liveA.liveActive && (!deep || deep === liveA.lastSym) && SYM_BY_K[liveA.lastSym]) { st.sym = liveA.lastSym; $('#trn-sym').value = st.sym; enterLive(); }
      else if (auto && auto.cursorTime && (!deep || deep === auto.symbol) && SYM_BY_K[auto.symbol]) { st.sym = auto.symbol; $('#trn-sym').value = st.sym; applySnap(auto); }
      else { st.inds.main = []; addInd('main', 'EMA', '50'); addInd('main', 'EMA', '200'); loadAt(defaultTarget()); }
    }
    // replay feed (FX, gold, indices, VN, US): wait up to 4 s for its manifest, then start either way
    if (DATA.feedSymbols && !SYMS.some((s) => s.feed)) {
      let done = false; const go = () => { if (!done) { done = true; boot(); } };
      DATA.feedSymbols().then(addFeedSyms).catch(() => {}).then(go); setTimeout(go, 4000);
    } else boot();

    // test hook (devtools/parity-hub-training-quant.cjs): read-only state + a few drivers
    el._trn = { draws: () => draws, st: () => st, src: () => src, cur: () => cur, panes, step, play, pause, loadAt, placeOrder, flat, stop, enterLive, exitLive, openCtx, settings, saveSession, snapshot };
    return {
      hide, show,
      destroy() { pause(); saveNow(); if (draws) { try { draws.destroy(); } catch (e) { /* noop */ } } if (st.live) exitLive(); clearTimeout(toastT); for (const p of Object.values(panes)) { try { p.chart.remove(); } catch (e) { /* noop */ } } el.innerHTML = ''; },
    };
  }

  let inst = null;
  const def = {
    id: 'training',
    mount(el, ctx) { inst = mount(el, ctx); },
    unmount() { if (inst) inst.destroy(); inst = null; },
    onHide() { if (inst && inst.hide) inst.hide(); },
    onShow() { if (inst && inst.show) inst.show(); },
  };
  (root.BCHub && typeof root.BCHub.register === 'function') ? root.BCHub.register(def) : (root.BCHubQueue = root.BCHubQueue || []).push(def);
})(typeof self !== 'undefined' ? self : this);
