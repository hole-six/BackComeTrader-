// parity-hub-training-quant — verifies the chart hub Training + Quant tabs (assets/js/pages/hub-training.js, hub-quant.js)
// against docs/research/rea/turtle-hub/training-quant-more/{LEDGER.md,test-vectors.json} (HUB-training-quant-more-1…61, 74–87).
// Phase 1 (Node): every TR-* and Q-* test vector + pure-core obligations.
// Phase 2 (browser, Playwright): the shipped tabs in /vi|en/tools/chart?tab=training|quant, desktop 1440 + phone 390,
//   dark + light. Binance REST/WS and Binance futures funding are ROUTED to a deterministic synthetic feed, so the run is
//   offline-safe and never touches any third-party backend.
// Run from the project root or devtools/:  node devtools/parity-hub-training-quant.cjs [--only=node,training,quant,mobile] [--headed]
//   (builds nothing; run `MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/chart` first). Starts its own server on PORT (default 4363).
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const req = (p) => require(path.join(ROOT, p));
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require(path.join(__dirname, 'node_modules/playwright'))); }
const TC = req('assets/js/pages/hub-training.js');
const QC = req('assets/js/pages/hub-quant.js');
const IND = req('assets/js/pages/chart-indicators.js');
const PINE = req('assets/js/pages/chart-pine.js');
const V = req('docs/research/rea/turtle-hub/training-quant-more/test-vectors.json');
const PORT = +(process.env.PORT || 4363); const BASE = `http://localhost:${PORT}`;
const OUT = path.join(ROOT, 'docs/research/parity-hub-training-quant'); fs.mkdirSync(OUT, { recursive: true });
const ONLY = ((process.argv.find((a) => a.startsWith('--only=')) || '').slice(7)).split(',').filter(Boolean);
const want = (s) => !ONLY.length || ONLY.includes(s);
const results = []; const covered = new Set();
function check(name, pass, info, ids) {
  results.push({ name, pass: !!pass, info }); (ids || []).forEach((i) => covered.add(i));
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${!pass && info !== undefined ? '  → ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 400) : ''}`);
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const vec = (id) => V.vectors.find((v) => v.id === id);

// ======================================================================================
// Phase 1 — Node
// ======================================================================================
function phaseNode() {
  const costs = { feePct: 0.04, slipBps: 2 };
  // TR-1 market open + SL close
  { const v = vec('TR-1'); const a = TC.newAccount(); TC.openPosition(a, { side: 1, price: v.input.barClose, sizeUsd: v.input.sizeUsd, sl: v.input.sl, time: 1, bar: 1, sym: 'btc' }, costs);
    const p = a.pos; const ev = TC.processBar(a, { time: 2, open: 65500, high: 65600, low: 65000, close: 65100 }, 2, costs, 'btc'); const t = ev[0] && ev[0].trade;
    check('TR-1 market fill, fee, initial risk, SL exit, equity', near(p.entry, v.expected.entry) && near(p.qty, v.expected.qty) && near(p.entryFee, v.expected.entryFee) && near(p.initialRisk, v.expected.initialRisk) && t && near(t.exit, v.expected.exit) && near(t.pnl, v.expected.pnl) && near(a.equity, v.expected.equityAfter) && t.reason === 'SL' && `${'BTC'} L ${Math.round(t.entry)}→${Math.round(t.exit)} (${t.reason})` === 'BTC L 65866→65181 (SL)' && TC.fmtMoney(t.pnl) === '-$111.92', { p, t }, ['HUB-training-quant-more-11', 'HUB-training-quant-more-12', 'HUB-training-quant-more-20']); }
  // TR-1b entry bar is never used for SL/TP
  { const a = TC.newAccount(); TC.openPosition(a, { side: 1, price: 100, sizeUsd: 1000, sl: 99, time: 1, bar: 7, sym: 'btc' }, costs); const ev = TC.processBar(a, { time: 1, open: 100, high: 100, low: 98, close: 100 }, 7, costs, 'btc');
    check('TRN-12 SL/TP not checked on the entry bar', !ev.length && a.pos, ev, ['HUB-training-quant-more-12']); }
  // TR-2 risk sizing
  { const v = vec('TR-2'); const r = TC.riskSize({ base: v.input.base, pct: v.input.riskPct, entry: v.input.entry, sl: v.input.sl });
    const info = `Risk ${TC.fmtMoney(r.riskAmt)} · KL ${TC.fmtMoney(r.size, 0)} · ${TC.sig4(r.size / v.input.entry)} đv @ ${v.input.entry.toFixed(TC.pricePrecision(v.input.entry))}`;
    check('TR-2 risk-% auto size + info line numbers', r.size === v.expected.sizeUsd && r.riskAmt === v.expected.riskUsd && info === v.expected.info, info, ['HUB-training-quant-more-14']); }
  // TR-3 preview
  { const v = vec('TR-3'); const p = TC.preview(v.input); const txt = `Lỗ ≈ −${TC.fmtMoney(p.loss)} | Lời ≈ +${TC.fmtMoney(p.profit)} | R:R 1:${p.rr.toFixed(2)}`;
    check('TR-3 order preview (loss / profit / R:R)', txt === v.expected.text, txt, ['HUB-training-quant-more-15']); }
  // TR-4 manual short no SL
  { const v = vec('TR-4'); const a = TC.newAccount(); TC.openPosition(a, { side: -1, price: v.input.open, sizeUsd: v.input.sizeUsd, time: 1, bar: 1, sym: 'btc' }, costs); const t = TC.closePosition(a, v.input.close, 'manual', 2, costs);
    check('TR-4 manual short, no SL → R is null', near(t.entry, v.expected.entry) && near(t.exit, v.expected.exit) && near(t.pnl, v.expected.pnl) && t.r === null, t, ['HUB-training-quant-more-11']); }
  // TR-5 stats
  { const v = vec('TR-5'); const s = TC.stats(v.input.trades, v.input.initialEquity); const e = v.expected;
    const ok = ['totalPnl', 'winRate', 'profitFactor', 'avgWin', 'avgLoss', 'expectancy', 'maxDD', 'sharpe', 'totalFees'].every((k) => near(s[k], e[k])) && s.avgHoldSec === e.avgHoldSec
      && TC.fmtMoney(s.totalPnl) === '-$6.29' && (s.winRate * 100).toFixed(1) + '%' === '25.0%' && s.profitFactor.toFixed(2) === '0.60' && TC.fmtMoney(-s.maxDD) === '-$15.79' && s.sharpe.toFixed(2) === '-3.59' && TC.fmtDur(s.avgHoldSec) === '30m';
    check('TR-5 Stop statistics (14 cards math)', ok, s, ['HUB-training-quant-more-21', 'HUB-training-quant-more-22']); }
  // TR-6 buckets
  { const vs = V.vectors.filter((x) => /^TR-6/.test(x.id)); const bad = vs.filter((x) => new Date(TC.bucketStart(Date.parse(x.input.t) / 1000, x.input.tfMinutes, x.input.fxSession) * 1000).toISOString().replace('.000', '') !== x.expected);
    check(`TR-6a…g bar buckets (UTC, Monday weeks, months, 17:00 NY sessions, DST): ${vs.length - bad.length}/${vs.length}`, !bad.length, bad.map((x) => x.id), ['HUB-training-quant-more-6']); }
  // TR-7 custom TF labels
  { const v = vec('TR-7'); const labels = v.input.map(TC.tfLabel); const n1 = v.input.map(TC.needs1m);
    const c = TC.customTf(2, 'h'); const parsed = TC.parseTf('7m');
    check('TR-7 custom TF canonical label + 1m-source rule', JSON.stringify(labels) === JSON.stringify(v.expected.labels) && JSON.stringify(n1) === JSON.stringify(v.expected.needs1m) && c.minutes === 120 && parsed.minutes === 7 && TC.customTf(1000, 'm') === null, { labels, n1 }, ['HUB-training-quant-more-5']); }
  // TR-8 precision
  { const v = vec('TR-8'); const got = v.input.map(([p, fx]) => TC.pricePrecision(p, fx)); check('TR-8 price precision', JSON.stringify(got) === JSON.stringify(v.expected), got, ['HUB-training-quant-more-7']); }
  // TR-9 durations / countdowns
  { const v = vec('TR-9'); const d = v.input.durations.map(TC.fmtDur), c = v.input.countdowns.map(TC.fmtCountdown);
    check('TR-9 hold duration + live countdown formats', JSON.stringify(d) === JSON.stringify(v.expected.durations) && JSON.stringify(c) === JSON.stringify(v.expected.countdowns), { d, c }, ['HUB-training-quant-more-22', 'HUB-training-quant-more-32', 'HUB-training-quant-more-86']); }
  // TR-10 ctx order type
  { const v = vec('TR-10'); const got = v.input.map((x) => TC.ctxOrderType(x.side, x.click === 'below')); check('TR-10 right-click order type by side of price', JSON.stringify(got) === JSON.stringify(v.expected), got, ['HUB-training-quant-more-17']); }
  // TR-11 pending fills
  { const v = vec('TR-11'); const got = v.input.map((x) => TC.pendingHit({ type: x.type, side: x.side === 'long' ? 1 : -1, price: x.price }, x.bar));
    const a = TC.newAccount(); a.pendings.push({ id: 1, side: 1, type: 'limit', price: 100, sizeUsd: 1000, sl: 90, tp: null }); const ev = TC.processBar(a, { time: 5, open: 103, high: 105, low: 80, close: 101 }, 5, costs, 'btc');
    check('TR-11 pending limit/stop triggers, fill at order price, no SL on the fill bar', JSON.stringify(got) === JSON.stringify(v.expected.map((x) => x.fills)) && a.pos && near(a.pos.entry, 100 * 1.0002) && ev.length === 1 && !a.pendings.length, { got, pos: a.pos }, ['HUB-training-quant-more-13']); }
  // TR-12 SL priority
  { const v = vec('TR-12'); const h = TC.slTpHit({ side: 1, sl: v.input.sl, tp: v.input.tp }, v.input.bar); check('TR-12 SL wins when SL and TP are both inside one bar', h.reason === v.expected.reason && h.price === v.expected.fillBase, h, ['HUB-training-quant-more-12']); }
  // TR-13 random window
  { const v = vec('TR-13'); const w = TC.randomWindow(v.input.firstBar, v.input.lastBar); const r = TC.randomTime(v.input.firstBar, v.input.lastBar);
    check('TR-13 Random picks 10–90 % of the symbol range', w.minStart === v.expected.minStart && w.maxStart === v.expected.maxStart && r >= w.minStart && r <= w.maxStart && v.observed.randomCursorTime >= w.minStart, w, ['HUB-training-quant-more-9']); }
  // TR-14 speeds
  { const v = vec('TR-14'); check('TR-14 speed = source bars/s, ≤50 steps/frame, speeds 1…500, default 20×', 1000 / v.input.speed === v.expected.msPerSourceBar && TC.MAX_STEPS_PER_FRAME === v.expected.maxStepsPerFrame && JSON.stringify(TC.SPEEDS) === '[1,2,3,5,20,100,500]' && TC.DEFAULT_SPEED === 20, null, ['HUB-training-quant-more-8']); }
  // other pure obligations
  check('TRN-1 initial equity $10,000.00 and money format', TC.INITIAL_EQUITY === 10000 && TC.fmtMoney(10000) === '$10,000.00' && TC.fmtMoney(-5) === '-$5.00', null, ['HUB-training-quant-more-1', 'HUB-training-quant-more-86']);
  check('TRN-5 TF lists (13 main, HTF Off…1M)', TC.TF_LIST.join() === '1,3,5,15,30,60,240,360,720,1440,4320,10080,43200' && TC.HTF_LIST[0] === 0 && TC.HTF_LIST.length === 11, null, ['HUB-training-quant-more-5']);
  check('TRN-7 windows 5000 / 3000, visible 500, right offset 30', TC.MAIN_HIST_BARS === 5000 && TC.HTF_HIST_BARS === 3000 && TC.VISIBLE_BARS === 500 && TC.RIGHT_OFFSET === 30, null, ['HUB-training-quant-more-7', 'HUB-training-quant-more-84']);
  { const agg = TC.aggregate([{ time: 0, open: 1, high: 3, low: 0.5, close: 2, volume: 1 }, { time: 300, open: 2, high: 4, low: 1, close: 3, volume: 2 }, { time: 900, open: 3, high: 3.5, low: 2.5, close: 3.2, volume: 1 }], 15);
    check('TRN-6 aggregation (O first, H max, L min, C last, V sum)', agg.length === 2 && agg[0].open === 1 && agg[0].high === 4 && agg[0].low === 0.5 && agg[0].close === 3 && agg[0].volume === 3, agg, ['HUB-training-quant-more-6']); }
  { const ha = TC.heikinAshi([{ time: 0, open: 10, high: 12, low: 9, close: 11 }, { time: 1, open: 11, high: 13, low: 10, close: 12 }]);
    check('TRN-28 Heikin-Ashi formula', ha[0].close === 10.5 && ha[0].open === 10.5 && ha[1].open === 10.5 && ha[1].close === 11.5 && ha[1].high === 13 && ha[1].low === 10, ha, ['HUB-training-quant-more-28']); }
  { const d = Date.UTC(2026, 6, 15) / 1000, w = Date.UTC(2026, 0, 15) / 1000; const s1 = TC.sessionOpens(d), s2 = TC.sessionOpens(w);
    check('TRN-29 session opens: Asia 00:00, London 07/08:00, New York 12/13:00 UTC (DST)', s1[0].t === d && s1[1].t === d + 7 * 3600 && s1[2].t === d + 12 * 3600 && s2[1].t === w + 8 * 3600 && s2[2].t === w + 13 * 3600, null, ['HUB-training-quant-more-29']); }
  check('TRN-30 luma > 0.55 counts as light background', TC.isLightBg('#ffffff') && !TC.isLightBg('#0B0B0C') && near(TC.luma('#808080'), 128 / 255), null, ['HUB-training-quant-more-30', 'HUB-training-quant-more-81']);
  check('TRN-32 live constants (seed 1500/5000, stale 45 s, watchdog 5 s, poll 10 s, off-hours 900 s)', TC.LIVE_SEED === 1500 && TC.LIVE_MAX === 5000 && TC.STALE_MS === 45000 && TC.WATCHDOG_MS === 5000 && TC.POLL_MS === 10000 && TC.OFF_HOURS_SEC === 900, null, ['HUB-training-quant-more-32', 'HUB-training-quant-more-76']);
  check('TRN-37/24 toast 1800 ms, autosave debounce 1200 ms, risk chips', TC.TOAST_MS === 1800 && TC.AUTOSAVE_MS === 1200 && TC.RISK_CHIPS.join() === '0.3,0.5,0.7,1,2,3', null, ['HUB-training-quant-more-37', 'HUB-training-quant-more-24', 'HUB-training-quant-more-14']);
  { const a = TC.newAccount(); TC.openPosition(a, { side: 1, price: 100, sizeUsd: 1000, time: 1, bar: 1 }, costs); const r = TC.openPosition(a, { side: 1, price: 100, sizeUsd: 1000, time: 2, bar: 2 }, costs); const rv = TC.openPosition(a, { side: -1, price: 101, sizeUsd: 1000, time: 3, bar: 3 }, costs);
    check('TRN-11 one position: same side refused, opposite side reverses (reason reverse)', r.err === 'same' && rv.reversed && rv.reversed.reason === 'reverse' && a.pos.side === -1 && a.trades.length === 1, null, ['HUB-training-quant-more-11']); }

  // ---------------- Quant ----------------
  const bar = (t, o, h, l, c) => ({ time: t * 3600, open: o, high: h, low: l, close: c, volume: 1 });
  const runQ = (bars, code, cfg) => QC.run({ bars, code, cfg: Object.assign({ initialCash: 10000 }, cfg), IND, makeTa: PINE.makeTa, makePine: PINE.makePine });
  { const v = vec('Q-1'); const bars = [bar(0, 100, 100.5, 99.5, 100), bar(1, 100, 101, 99, 99.5), bar(2, 99, 99.5, 97.5, 98), bar(3, 98, 99, 97, 98.5), bar(4, 98.5, 99, 98, 98.6)];
    const r = runQ(bars, 'function onBar(b, ctx){ if (ctx.bar_idx() === 0) ctx.buy_market(10, 98); }', { slippageBps: 5, feeBps: 2 }); const t = r.trades[0]; const e = v.expected;
    check('Q-1 market order fills at NEXT open + slip; SL exit at SL − slip; fees both sides; R', t && near(t.entry, e.entry) && near(t.exit, e.exit) && near(t.pnl, e.pnl) && near(t.fee, e.fee) && near(t.netPnl, e.netPnl) && t.reason === e.reason && near(t.r, e.r), t, ['HUB-training-quant-more-45', 'HUB-training-quant-more-46']); }
  { const bars = [bar(0, 100, 100, 100, 100), bar(1, 100, 100.5, 99, 100), bar(2, 95, 96, 94, 95.5), bar(3, 95, 96, 94, 95)];
    const r = runQ(bars, 'function onBar(b, ctx){ if (ctx.bar_idx() === 0) ctx.buy_market(10, 98); }', {}); const t = r.trades[0];
    check('Q-2 stop gapped through → exit at that open, reason sl_gap', t && t.exit === 95 && t.reason === 'sl_gap', t, ['HUB-training-quant-more-45']); }
  { const bars = [bar(0, 100, 100, 99, 99.5), bar(1, 97, 98.5, 96, 98), bar(2, 98, 99, 97, 98.5)];
    const r = runQ(bars, 'function onBar(b, ctx){ if (ctx.bar_idx() === 0) ctx.buy_limit(98, 10); }', { slippageBps: 5 }); const p = r.marks.find((m) => m.kind === 'entry');
    check('Q-3 limit buy fills at min(open, limit), no slippage', p && p.price === 97, p, ['HUB-training-quant-more-45']); }
  { const bars = Array.from({ length: 12 }, (_, i) => (i === 9 ? bar(i, 99, 99.5, 97, 98) : bar(i, 100, 101, 99, 100)));
    const r = runQ(bars, 'function onBar(b, ctx){ if (ctx.bar_idx() === 1) ctx.buy_limit(98, 10); }', {});
    check('Q-4 limit expires after pendingTTL = 5 bars', !r.marks.length && QC.PENDING_TTL === 5, r.marks, ['HUB-training-quant-more-45']); }
  { const bars = [bar(0, 100, 100, 100, 100), bar(1, 100, 100.5, 99.5, 100.2), bar(2, 100.6, 103, 97, 101), bar(3, 101, 101, 101, 101)];
    const r = runQ(bars, 'function onBar(b, ctx){ if (ctx.bar_idx() === 0) ctx.buy_market(10, 98, 102); }', {}); const t = r.trades[0];
    const r2 = QC.run({ bars, code: 'function onBar(b, ctx){ if (ctx.bar_idx() === 0) ctx.buy_market(10, 98, 102); }', cfg: { initialCash: 10000 }, baseBars: { [bars[2].time]: [{ open: 100.6, high: 100.7, low: 97.5, close: 98 }, { open: 98, high: 103, low: 98, close: 102 }] } });
    check('Q-5 SL+TP in one bar: open-distance picks the nearer level (tp), counted ambiguous; finer bars decide first', t.reason === 'tp' && r.ambiguous === 1 && r2.trades[0].reason === 'sl' && r2.ambiguous === 0, { t, a: r.ambiguous, r2: r2.trades[0] }, ['HUB-training-quant-more-45']); }
  { const v = vec('Q-6'); const got = v.input.map((x) => QC.riskSize(x.equity, x.risk, x.entry, x.sl)); check('Q-6 risk_size = equity·risk/|entry−SL| capped at 50× leverage', near(got[0], 100) && near(got[1], 5000), got, ['HUB-training-quant-more-46']); }
  { const bars = Array.from({ length: 10 }, (_, i) => bar(i, 100, 100, 100, 100)); const r = runQ(bars, 'function onBar(b, ctx){ if (ctx.bar_idx() === 0) ctx.buy_market(10); }', { fundingRate: 0.0001, fundingInterval: 8 });
    check('Q-7 flat funding: every interval bars, cash += −side·size·close·rate', near(r.fundingTotal, -0.1), r.fundingTotal, ['HUB-training-quant-more-46']); }
  { const bars = Array.from({ length: 10 }, (_, i) => bar(i, 100, 100, 100, 100)); const r = runQ(bars, 'function onBar(b, ctx){ if (ctx.bar_idx() === 0) ctx.buy_market(10); }', { fundingSeries: [[3 * 3600, 0.0002], [7 * 3600, -0.0001]] });
    check('QNT-8 real funding series overrides the flat rate', near(r.fundingTotal, -0.2 + 0.1), r.fundingTotal, ['HUB-training-quant-more-46', 'HUB-training-quant-more-41']); }
  { const v = vec('Q-8'); const m = QC.metrics(v.input.equity, [], { barsPerYear: 365, initialCash: 10000 }); const e = v.expected;
    check('Q-8 Sharpe (sample sd), Sortino (downside RMS), max DD %, Calmar', near(m.sharpe, e.sharpe) && near(m.sortino, e.sortino) && near(m.maxDD, e.maxDD) && m.totalReturn === e.totalReturn && m.calmar === e.calmar, m, ['HUB-training-quant-more-47']); }
  { const v = vec('Q-9'); const e = QC.uiToEngine({ slippagePct: 0.05, feePct: 0.02, fundingPct: 0.01, fundingMode: 'flat', tf: '1h', riskPct: 1 });
    check('Q-9 UI % → engine units, funding interval, barsPerYear', e.slippageBps === 5 && e.feeBps === 2 && e.fundingRate === 0.0001 && JSON.stringify(v.input.tf.map(QC.fundingInterval)) === JSON.stringify(v.expected.fundingIntervalBars) && JSON.stringify(v.input.tf.map((t) => QC.BARS_PER_YEAR[t])) === JSON.stringify(v.expected.barsPerYear) && QC.uiToEngine({ slippagePct: 0, feePct: 0, fundingPct: 0.01, fundingMode: 'none', tf: '1h', riskPct: 1 }).fundingRate === 0, e, ['HUB-training-quant-more-46', 'HUB-training-quant-more-40']); }
  { const v = vec('Q-10'); const f = QC.encodeStrat(v.input.code); const back = PINE.codeFromHash(f);
    check('Q-10 Apply to Chart: UTF-8 base64 in #strat=, decodable by the chart', f === v.expected.fragment && back === v.input.code && QC.decodeStrat(f) === v.input.code, f, ['HUB-training-quant-more-57', 'HUB-training-quant-more-83']); }
  { const v = vec('Q-11'); const got = Object.fromEntries(Object.keys(v.expected).map((k) => [k, QC.rangePreset(k, v.input.to, 2017)])); check('Q-11 range presets relative to To', JSON.stringify(got) === JSON.stringify(v.expected), got, ['HUB-training-quant-more-39']); }
  { const v = vec('Q-12'); check('Q-12 "0,01% / round trip" preset', JSON.stringify(QC.ROUNDTRIP_PRESET) === JSON.stringify(v.expected), QC.ROUNDTRIP_PRESET, ['HUB-training-quant-more-39']); }
  check('QNT-1/2 defaults + TF list + barsPerYear table', QC.DEFAULTS.tf === '1h' && QC.DEFAULTS.from === '2024-01-01' && QC.DEFAULTS.to === '2024-12-31' && QC.DEFAULTS.initialCash === 10000 && QC.DEFAULTS.slippagePct === 0.05 && QC.DEFAULTS.feePct === 0.02 && QC.DEFAULTS.fundingPct === 0.01 && QC.DEFAULTS.riskPct === 1 && QC.TFS.join() === '5m,15m,30m,1h,2h,4h,6h,8h,12h,1d,1w,1M' && QC.BARS_PER_YEAR['5m'] === 105120, null, ['HUB-training-quant-more-39', 'HUB-training-quant-more-40']);
  { // flip + PF/expectancy + per side + MC + IS/OOS + monthly + extended metrics on a real-ish synthetic series
    const bars = synth('BTCUSDT', 3600, Date.UTC(2024, 0, 1) / 1000, 2000); const code = Object.values(QC.TEMPLATES || {})[0];
    const tpl = fs.readFileSync(path.join(ROOT, 'assets/js/pages/hub-quant.js'), 'utf8').match(/'SMA Crossover': `([\s\S]*?)`,/)[1];
    const r = runQ(bars, tpl, { slippageBps: 5, feeBps: 2, barsPerYear: 8760 }); const m = QC.metrics(r.equity, r.trades, { barsPerYear: 8760, initialCash: 10000, closes: bars.map((b) => b.close) });
    const flips = r.trades.filter((t) => t.reason === 'flip').length; const ps = QC.perSide(r.trades, bars.length, 10000, 8760);
    const mc = QC.monteCarlo(r.trades.map((t) => t.netPnl), 10000, { paths: 100 }); const io = QC.isOos(r.equity, r.trades, 0.75, { barsPerYear: 8760 }); const mo = QC.monthly(bars, r.equity);
    check('QNT-7 template run: market flips, trades, equity marks every bar', r.trades.length > 5 && flips > 0 && r.equity.length === bars.length && r.equity.every(isFinite), { n: r.trades.length, flips }, ['HUB-training-quant-more-43', 'HUB-training-quant-more-45']);
    check('QNT-9 PF/WR/expectancy consistent with trades; CAGR/Calmar defined', near(m.expectancy, m.winRate * m.avgWin + (1 - m.winRate) * m.avgLoss) && m.trades === r.trades.length && isFinite(m.cagr) && isFinite(m.sharpe), m, ['HUB-training-quant-more-47']);
    check('QNT-10 extended metrics present (PSR, Ω, Ulcer, underwater, VaR/CVaR, tail, β/α/R², barriers)', ['psr', 'omega', 'ulcer', 'underwaterLongest', 'var95', 'cvar95', 'tailRatio', 'beta', 'r2', 'bhReturn', 'alpha'].every((k) => m[k] != null) && m.barriers.tp && m.barriers.timeout.n >= 0, Object.keys(m), ['HUB-training-quant-more-48']);
    check('QNT-12 per-side table: long + short = both (trades), shares sum to 1', ps.long.trades + ps.short.trades === ps.both.trades && near(ps.long.share + ps.short.share, 1), { l: ps.long.trades, s: ps.short.trades }, ['HUB-training-quant-more-50']);
    check('QNT-13 Monte Carlo (100 shuffles) percentiles ordered + verdict; IS/OOS split 75 %', mc.paths.length === 100 && mc.p05 <= mc.p50 && mc.p50 <= mc.p95 && ['typical', 'better', 'worse'].includes(mc.verdict) && io.split === Math.floor(bars.length * 0.75), { p05: mc.p05, p95: mc.p95 }, ['HUB-training-quant-more-51']);
    check('QNT-14 monthly returns grid with Σ year, DOW × hour grid', Object.keys(mo).length >= 1 && Object.values(mo).every((y) => typeof y.year === 'number') && QC.timeGrid(r.trades, 'count').length === 7 && QC.timeGrid(r.trades, 'count')[0].length === 24, Object.keys(mo), ['HUB-training-quant-more-52']);
    const ml = QC.marketLab(bars, 8760); check('QNT-17 Market Lab descriptive stats (Hurst, autocorr, fat tails, vol clustering)', ml.n === bars.length - 1 && ml.hurst != null && isFinite(ml.volAnn), ml, ['HUB-training-quant-more-55']);
    const hist = Array.from({ length: 30 }, (_, i) => ({ id: 'h' + i, pinned: i === 0, savedAt: i, equity: new Array(4000).fill(10000 + i) })); QC.pruneHistory(hist, 200000);
    check('QNT-18 history budget prunes oldest unpinned entries, keeps pinned', JSON.stringify(hist).length <= 200000 && hist.some((h) => h.pinned) && QC.downsample(r.equity, 300).length === 300, hist.length, ['HUB-training-quant-more-56']);
    const pre = QC.precheck('function onBar(b, ctx) {\n  let x = ;\n}', 'vi'); const pre2 = QC.precheck('const a = 1;', 'en');
    check('QNT-4/19 compile precheck: syntax error fails, missing onBar refused', !pre.ok && !pre2.ok && /onBar/.test(pre2.msg) && QC.precheck(tpl).ok, { pre, pre2 }, ['HUB-training-quant-more-42', 'HUB-training-quant-more-57']);
    const ch = PINE.runProgram(tpl, bars.slice(0, 400), { IND }); check('X-5 template runs unchanged in the chart code runner (Apply to Chart contract)', ch.trades.length > 0, ch.trades.length, ['HUB-training-quant-more-83', 'HUB-training-quant-more-57']);
    check('QNT-5 params parsed from ctx.params literals (fast default 10)', JSON.stringify(PINE.stratParseParams(tpl)) === JSON.stringify([{ name: 'fast', def: 10 }, { name: 'slow', def: 30 }]), PINE.stratParseParams(tpl), ['HUB-training-quant-more-43']);
  }
  // X-1: no reference URLs anywhere in the shipped module files
  { const files = ['assets/js/pages/hub-training.js', 'assets/js/pages/hub-quant.js', 'assets/css/pages/hub-training.css', 'assets/css/pages/hub-quant.css']; const hits = files.filter((f) => /turtletrading|turtle/i.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
    check('X-1 shipped Training/Quant files never reference the third-party product', !hits.length, hits, ['HUB-training-quant-more-79', 'HUB-training-quant-more-80']); }
}

// ======================================================================================
// synthetic deterministic market (shared by the Node checks and the routed browser feed)
// ======================================================================================
const LIST = { BTCUSDT: Date.UTC(2017, 7, 17) / 1000, ETHUSDT: Date.UTC(2017, 7, 17) / 1000, PAXGUSDT: Date.UTC(2020, 8, 1) / 1000 };
const BASEP = { BTCUSDT: 60000, ETHUSDT: 3000, PAXGUSDT: 2400 };
function px(sym, t) { const b = BASEP[sym] || 100; const d = t / 86400; return b * (1 + 0.18 * Math.sin(d / 23) + 0.06 * Math.sin(d / 3.1) + 0.012 * Math.sin(t / 5400) + 0.004 * Math.sin(t / 777)); }
const IV = { '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '6h': 21600, '8h': 28800, '12h': 43200, '1d': 86400, '3d': 259200, '1w': 604800 };
function openTimes(iv, from, to) {
  const out = [];
  if (iv === '1M') { const d = new Date(from * 1000); let y = d.getUTCFullYear(), m = d.getUTCMonth(); for (;;) { const t = Date.UTC(y, m, 1) / 1000; if (t > to) break; if (t >= from - 31 * 86400) out.push(t); m++; if (m > 11) { m = 0; y++; } } return out.filter((t) => t >= Math.floor(from / 86400) * 86400 - 31 * 86400); }
  const s = IV[iv]; let t0 = iv === '1w' ? Math.ceil((from - 345600) / s) * s + 345600 : Math.ceil(from / s) * s; for (let t = t0; t <= to; t += s) out.push(t); return out;
}
function kline(sym, iv, t) { const s = iv === '1M' ? 30 * 86400 : IV[iv]; const o = px(sym, t), c = px(sym, t + s); const n = Math.min(8, Math.max(2, Math.round(s / 300))); let h = Math.max(o, c), l = Math.min(o, c); for (let k = 1; k < n; k++) { const v = px(sym, t + s * k / n); h = Math.max(h, v); l = Math.min(l, v); } return [t * 1000, o.toFixed(2), (h * 1.0004).toFixed(2), (l * 0.9996).toFixed(2), c.toFixed(2), (10 + (t % 97)).toFixed(3), (t + s) * 1000 - 1, '0', 10, '0', '0', '0']; }
function synth(sym, s, from, n) { const iv = Object.keys(IV).find((k) => IV[k] === s); return Array.from({ length: n }, (_, i) => { const k = kline(sym, iv, from + i * s); return { time: k[0] / 1000, open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] }; }); }
function klines(url) {
  const q = new URL(url).searchParams; const sym = q.get('symbol'); const iv = q.get('interval'); const limit = Math.min(1000, +(q.get('limit') || 500));
  const now = Math.floor(Date.now() / 1000); const first = LIST[sym] || Date.UTC(2019, 0, 1) / 1000; const s = iv === '1M' ? 2592000 : IV[iv];
  const start = q.get('startTime') ? +q.get('startTime') / 1000 : null; const end = q.get('endTime') ? Math.min(+q.get('endTime') / 1000, now) : now;
  let from = start != null ? Math.max(start, first) : Math.max(first, end - (limit + 2) * s - (iv === '1M' ? 62 * 86400 : 0));
  let times = openTimes(iv, from, end).filter((t) => t >= (iv === '1M' ? Date.UTC(new Date(first * 1000).getUTCFullYear(), new Date(first * 1000).getUTCMonth(), 1) / 1000 : first) && t <= end);
  times = start != null ? times.slice(0, limit) : times.slice(-limit);
  return times.map((t) => kline(sym, iv, t));
}

// ======================================================================================
// Phase 2 — browser
// ======================================================================================
async function routeFeeds(ctxB) {
  const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  await ctxB.route(/https:\/\/(api\.binance\.com|data-api\.binance\.vision)\/api\/v3\/klines.*/, (r) => json(r, klines(r.request().url())));
  await ctxB.route(/https:\/\/(api\.binance\.com|data-api\.binance\.vision)\/api\/v3\/ticker.*/, (r) => json(r, []));
  await ctxB.route(/https:\/\/(api\.binance\.com|data-api\.binance\.vision)\/api\/v3\/(aggTrades|depth).*/, (r) => json(r, []));
  await ctxB.route(/https:\/\/fapi\.binance\.com\/fapi\/v1\/fundingRate.*/, (r) => { const q = new URL(r.request().url()).searchParams; const a = Math.ceil(+q.get('startTime') / 28800000) * 28800000, b = +q.get('endTime'); const rows = []; for (let t = a; t <= b && rows.length < 1000; t += 28800000) rows.push({ symbol: q.get('symbol'), fundingTime: t, fundingRate: '0.00010000' }); return json(r, rows); });
  await ctxB.route(/https:\/\/api\.hyperliquid\.xyz\/.*/, (r) => json(r, []));
  // our own API (same origin): the chart sign-in gate, the relay catalog and the replay-feed manifest. The feed is left empty
  // here so the crypto + PAXG paths stay deterministic (FX / VN / US replay is verified against the live API separately).
  await ctxB.route(/\/api\/auth\/(me|refresh)$/, (r) => json(r, { success: true, data: { user: { id: 'qa', name: 'QA', email: 'qa@example.invalid', role: 'member' } } }));
  await ctxB.route(/\/api\/market\/symbols$/, (r) => json(r, { success: true, data: { v: 1, rows: [] } }));
  await ctxB.route(/\/api\/hub\/replay\/manifest$/, (r) => json(r, { success: true, data: { v: 1, tf: '5m', symbols: {} } }));
  await ctxB.route(/https:\/\/api\.frankfurter\.dev\/.*/, (r) => json(r, {}));
  await ctxB.route(/^https?:\/\/(?!localhost)[^/]+\/.*\.(png|jpg|woff2?)$/, (r) => r.abort());
  if (ctxB.routeWebSocket) {
    await ctxB.routeWebSocket(/stream\.binance\.com/, (ws) => {
      const subs = new Set(); let timer = null;
      ws.onMessage((m) => { let msg; try { msg = JSON.parse(m); } catch (e) { return; } if (msg.method === 'SUBSCRIBE') { msg.params.forEach((p) => subs.add(p)); ws.send(JSON.stringify({ result: null, id: msg.id })); }
        if (!timer) timer = setInterval(() => { for (const p of subs) { const mm = p.match(/^(\w+)@kline_(\w+)$/); if (!mm) continue; const sym = mm[1].toUpperCase(), iv = mm[2]; const now = Math.floor(Date.now() / 1000); const t = Math.floor(now / IV[iv]) * IV[iv]; const k = kline(sym, iv, t); ws.send(JSON.stringify({ e: 'kline', s: sym, k: { t: k[0], i: iv, o: k[1], h: k[2], l: k[3], c: (+k[4] + (now % 7)).toFixed(2), v: k[5] } })); } }, 400); });
      ws.onClose(() => clearInterval(timer));
    });
    await ctxB.routeWebSocket(/hyperliquid|fstream/, (ws) => { ws.onMessage(() => {}); });
  }
}
async function newPage(browser, vp, theme) {
  const c = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, colorScheme: theme === 'light' ? 'light' : 'dark' });
  await routeFeeds(c);
  await c.addInitScript((t) => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); if (t) { localStorage.setItem('bc_theme', t); localStorage.setItem('theme', t); } } catch (e) { /* noop */ } }, theme || '');
  const page = await c.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_FAILED|net::/.test(m.text())) errs.push(m.text()); });
  page._errs = errs; page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? (page._prompt || '') : undefined));
  return { c, page };
}
const T = (page, s) => page.locator(s).first().textContent().then((x) => (x || '').trim()).catch(() => '');
async function trnReady(page) { await page.waitForFunction(() => { const el = document.querySelector('[data-mod="training"]'); return el && el._trn && !el._trn.st().loading && el._trn.src().length > 0 && el._trn.panes.main.bars.length > 0; }, null, { timeout: 45000 }); }
const trn = (page, fn, arg) => page.evaluate(([f, a]) => { const el = document.querySelector('[data-mod="training"]'); return (0, eval)(`(${f})`)(el._trn, el, a); }, [fn.toString(), arg]);

async function phaseTraining(browser) {
  const { c, page } = await newPage(browser, { width: 1440, height: 900 }, 'dark');
  await page.goto(BASE + '/vi/tools/chart?tab=training', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.trn-app', { timeout: 30000 }); await trnReady(page);
  const head = await page.$$eval('.trn-head button, .trn-head select, .trn-head input', (n) => n.filter((x) => x.offsetParent).map((x) => x.textContent.trim() || x.id || x.type));
  check('TRN header: title, Trade, ?, symbol/TF/HTF/HTF2, layout, Y, bar style, Sessions, Play, Step, speed 20×, Demo Live, date, Jump, Random, Stop', (await T(page, '.trn-title')) === 'Training' && ['▯ Lệnh', '?', '⛶ Y', '▶ Play', 'Step', '📡 Demo Live', 'Jump', 'Random', 'Stop'].every((x) => head.includes(x)) && (await page.$eval('#trn-speed', (s) => s.value)) === '20', head, ['HUB-training-quant-more-8', 'HUB-training-quant-more-9']);
  check('TRN-1/16 status "Chưa có vị thế" + equity $10,000.00', (await T(page, '#trn-status')) === 'Chưa có vị thế' && (await T(page, '#trn-eq')) === '$10,000.00', null, ['HUB-training-quant-more-1', 'HUB-training-quant-more-16']);
  const g = await page.$eval('.trn-app', (a) => getComputedStyle(a).gridTemplateColumns); const sw = await page.$eval('.trn-side', (s) => s.getBoundingClientRect().width);
  check('screens §1 desktop grid: chart 1fr + 320 px aside, header ≥56 px', Math.round(sw) === 320 && / 320px$/.test(g) && (await page.$eval('.trn-head', (h) => h.getBoundingClientRect().height)) >= 56, { g, sw }, ['HUB-training-quant-more-80']);
  const secs = await page.$$eval('.trn-sec > summary', (n) => n.map((x) => x.textContent.trim()));
  check('aside sections: order, pending, indicators ×3, closed trades, fees, saved sessions', secs.length === 8 && /Đặt lệnh/.test(secs[0]) && /Lệnh chờ/.test(secs[1]) && /HTF2/.test(secs[4]) && /Phí/.test(secs[6]), secs, ['HUB-training-quant-more-10']);
  check('TRN-24 fresh start: EMA 50 + EMA 200 on the main pane', JSON.stringify(await page.$$eval('[data-ind-list="main"] li span', (n) => n.map((x) => x.textContent))) === JSON.stringify(['EMA 50', 'EMA 200']), null, ['HUB-training-quant-more-24', 'HUB-training-quant-more-25']);
  check('TRN-25 indicator types offered (≥ 35 incl. RSI, MACD, Stoch, Bollinger, Ichimoku, VWAP)', await page.$$eval('[data-ind-type="main"] option', (n) => n.length >= 35 && ['RSI', 'MACD', 'STOCH', 'BB', 'ICHIMOKU', 'VWAP', 'SUPERTREND'].every((v) => n.some((o) => o.value === v))), null, ['HUB-training-quant-more-25']);
  check('TRN-4 fresh cursor sits mid-year of the latest year', await trn(page, (t) => { const s = t.src()[t.cur()]; const now = Date.now() / 1000; const y0 = Date.UTC(new Date().getUTCFullYear(), 0, 1) / 1000; return Math.abs(s.time - (y0 + now) / 2) < 2 * 86400; }), null, ['HUB-training-quant-more-4', 'HUB-training-quant-more-3', 'HUB-training-quant-more-74']);
  // step / keys / play
  const c0 = await trn(page, (t) => t.cur()); await page.click('[data-act="step"]'); const c1 = await trn(page, (t) => t.cur());
  await page.click('.trn-chart'); await page.keyboard.press('ArrowRight'); await sleep(80); const c2 = await trn(page, (t) => t.cur());
  check('TRN-8/34 Step and → advance exactly one source bar', c1 === c0 + 1 && c2 === c1 + 1, { c0, c1, c2 }, ['HUB-training-quant-more-8', 'HUB-training-quant-more-34']);
  await page.selectOption('#trn-speed', '100'); const p0 = await trn(page, (t) => t.cur()); await page.click('.trn-head [data-act="play"]'); await sleep(1500);
  const lbl = await T(page, '.trn-head [data-act="play"]'); await page.keyboard.press('Space'); await sleep(60); const p1 = await trn(page, (t) => t.cur());
  check('TRN-8 Play at 100× advances ≈100 bars/s, label ⏸ Pause, Space pauses', lbl === '⏸ Pause' && p1 - p0 >= 60 && p1 - p0 <= 260 && !(await trn(page, (t) => t.st().playing)), { d: p1 - p0, lbl }, ['HUB-training-quant-more-8']);
  // market order + SL
  const close = await trn(page, (t) => t.src()[t.cur()].close);
  await page.fill('#trn-size', '10000'); await page.fill('#trn-sl', String(+(close * 0.99).toFixed(2))); await page.click('.trn-side [data-act="buy"]'); await sleep(80);
  const pos = await trn(page, (t) => t.st().acct.pos);
  check('TRN-11 BUY market fills at close × (1 + 2 bps), qty = USD / fill, SL inputs cleared', pos && near(pos.entry, close * 1.0002) && near(pos.qty, 10000 / pos.entry) && (await page.$eval('#trn-sl', (i) => i.value)) === '' && /^LONG 0\.\d{4} @ /.test(await T(page, '#trn-status')), pos, ['HUB-training-quant-more-10', 'HUB-training-quant-more-11', 'HUB-training-quant-more-16']);
  await page.click('.trn-side [data-act="buy"]'); await sleep(60); check('TRN-11 same-side order refused with a FLAT hint', /FLAT \(F\)/.test(await T(page, '#trn-toast')), await T(page, '#trn-toast'), ['HUB-training-quant-more-11']);
  check('TRN-16/18 position box shows SL with ✕ and + Add TP; SL line drawn', /SL \$/.test(await T(page, '#trn-pos')) && /Thêm TP/.test(await T(page, '#trn-pos')) && (await trn(page, (t) => t.panes.main.lines.some((l) => l.d.k === 'sl'))), await T(page, '#trn-pos'), ['HUB-training-quant-more-16', 'HUB-training-quant-more-18']);
  await page.click('.trn-chart'); await page.keyboard.press('f'); await sleep(80);
  const tr = await trn(page, (t) => t.st().acct.trades);
  check('TRN-20/34 F closes at the close (reason manual); closed-trades row format', tr.length === 1 && tr[0].reason === 'manual' && /^BTC L \d+→\d+ \(manual\)/.test(await T(page, '#trn-trades li span')) && /\(1\)$/.test(await T(page, '#trn-tr-h')), tr, ['HUB-training-quant-more-20', 'HUB-training-quant-more-34']);
  // risk sizing + preview
  const c3 = await trn(page, (t) => t.src()[t.cur()].close); const sl = +(c3 * 0.99).toFixed(2), tp = +(c3 + 2 * (c3 - sl)).toFixed(2);
  await page.click('[data-rp="1"]'); await page.fill('#trn-sl', String(sl)); await page.fill('#trn-tp', String(tp)); await sleep(60);
  const eq = await trn(page, (t) => t.st().acct.equity); const want = Math.round(eq * 0.01 * c3 / Math.abs(c3 - sl));
  check('TRN-14 risk chip 1 % with SL auto-sizes Size USD = risk·entry/|entry−SL| and shows the info line', +(await page.$eval('#trn-size', (i) => i.value)) === want && /^Rủi ro \$\d[\d,]*\.\d\d · KL \$[\d,]+ · [\d.]+ đv @ /.test(await T(page, '#trn-rinfo')), { want, info: await T(page, '#trn-rinfo') }, ['HUB-training-quant-more-14']);
  check('TRN-15 preview shows Lỗ / Lời / R:R 1:2.00', /Lỗ ≈ −\$/.test(await T(page, '#trn-prev')) && /R:R 1:2\.0\d/.test(await T(page, '#trn-prev')), await T(page, '#trn-prev'), ['HUB-training-quant-more-15']);
  await page.click('[data-rp="1"]'); check('TRN-14 clicking the active chip returns to manual size; costs persisted', (await page.$eval('[data-rp="1"]', (b) => b.getAttribute('aria-pressed'))) === 'false' && (await page.evaluate(() => JSON.parse(localStorage.getItem('bc_hub_training_costs')).riskPct)) === 0, null, ['HUB-training-quant-more-14', 'HUB-training-quant-more-38']);
  await page.fill('#trn-sl', ''); await page.fill('#trn-tp', '');
  // pending
  await page.click('[data-ot="limit"]'); check('TRN-10 Limit shows the Trigger field', !(await page.$eval('#trn-trig-row', (r) => r.hidden)), null, ['HUB-training-quant-more-10']);
  await page.click('.trn-side [data-act="buy"]'); await sleep(40); const noPrice = await T(page, '#trn-toast');
  await page.fill('#trn-size', '2000'); await page.fill('#trn-trig', String(+(c3 * 0.97).toFixed(2))); await page.click('.trn-side [data-act="buy"]'); await sleep(60);
  check('TRN-13 limit needs a price; placed order listed as LIMIT L @… $2000 with a dotted line', /giá/.test(noPrice) && /LIMIT L/.test(await T(page, '#trn-pend li')) && /\$2000/.test(await T(page, '#trn-pend li')) && (await trn(page, (t) => t.panes.main.lines.some((l) => l.d.k.startsWith('p:') && l.d.style === 3))), { noPrice }, ['HUB-training-quant-more-13']);
  await page.click('[data-act="pend-del"]'); check('TRN-13 ✕ cancels the pending order', (await trn(page, (t) => t.st().acct.pendings.length)) === 0 && /\(0\)$/.test(await T(page, '#trn-pend-h')), null, ['HUB-training-quant-more-13']);
  await page.click('[data-ot="market"]');
  // context menu above / below price
  const box = await page.locator('#trn-chart-main').boundingBox(); const yOf = (p) => trn(page, (t, el, pp) => t.panes.main.series.priceToCoordinate(pp), p);
  const cNow = await trn(page, (t) => t.src()[t.cur()].close); const yAbove = await yOf(cNow * 1.004), yBelow = await yOf(cNow * 0.996);
  await page.mouse.click(box.x + box.width * 0.4, box.y + yAbove, { button: 'right' }); await sleep(60); const mAbove = await page.$$eval('#trn-ctx button', (n) => n.map((x) => x.textContent));
  await page.keyboard.press('Escape'); await page.mouse.click(box.x + box.width * 0.4, box.y + yBelow, { button: 'right' }); await sleep(60); const mBelow = await page.$$eval('#trn-ctx button', (n) => n.map((x) => x.textContent));
  check('TRN-17 right-click above price → BUY STOP / SELL LIMIT; below → BUY LIMIT / SELL STOP; Cancel row', /^BUY STOP @ \$/.test(mAbove[0]) && /^SELL LIMIT/.test(mAbove[1]) && /^BUY LIMIT/.test(mBelow[0]) && /^SELL STOP/.test(mBelow[1]) && mBelow.length === 3, { mAbove, mBelow }, ['HUB-training-quant-more-17']);
  await page.click('#trn-ctx button:nth-child(1)'); await sleep(50); check('TRN-17 menu row places the pending order at the clicked price', (await trn(page, (t) => t.st().acct.pendings[0] && t.st().acct.pendings[0].type)) === 'limit', null, ['HUB-training-quant-more-17']);
  await page.mouse.click(box.x + box.width * 0.4, box.y + yAbove, { button: 'right' }); await sleep(50); const mPend = await page.$$eval('#trn-ctx > *', (n) => n.map((x) => x.textContent));
  check('TRN-17 with pendings: nearest-order header, Set SL / Set TP / Cancel order, separator, order rows', /gần nhất trong 1/.test(mPend[0]) && mPend.some((x) => /^Đặt SL →/.test(x)) && mPend.some((x) => x === 'Huỷ lệnh'), mPend, ['HUB-training-quant-more-17']);
  await page.keyboard.press('Escape'); await trn(page, (t) => { t.st().acct.pendings.length = 0; });
  // stop + stats
  await trn(page, (t) => { t.placeOrder(1, { type: 'market', sizeUsd: 1000, sl: t.src()[t.cur()].close * 0.98, tp: null }); }); for (let i = 0; i < 3; i++) await page.click('[data-act="step"]');
  await page.click('[data-act="stop"]'); await sleep(250);
  const cards = await page.$$eval('.trn-card small', (n) => n.map((x) => x.textContent));
  check('TRN-21 Stop closes with session-end and shows 14 cards + 4 charts + trades table', cards.length === 14 && cards[0] === 'Total P&L' && (await page.$$('.trn-charts canvas')).length === 4 && (await page.$$('.trn-table tbody tr')).length === 2 && (await trn(page, (t) => t.st().acct.trades.slice(-1)[0].reason)) === 'session-end', cards, ['HUB-training-quant-more-21', 'HUB-training-quant-more-9']);
  check('TRN-21 distribution needs ≥3 trades (message shown)', /Cần ≥3 lệnh/.test(await T(page, '[data-msg="pnl"]')), await T(page, '[data-msg="pnl"]'), ['HUB-training-quant-more-21']);
  await page.screenshot({ path: path.join(OUT, 'training-stats-1440-dark.png') }); await page.click('#trn-dlg [data-close]');
  // fees
  await page.click('.trn-sec:nth-of-type(7) > summary').catch(() => {}); await page.$eval('#trn-fee', (i) => { i.closest('details').open = true; }); await page.fill('#trn-fee', '0.05'); await page.dispatchEvent('#trn-fee', 'change'); await page.fill('#trn-slip', '3'); await page.dispatchEvent('#trn-slip', 'change'); await page.fill('#trn-slip', '-1'); await page.dispatchEvent('#trn-slip', 'change');
  const cs = await page.evaluate(() => JSON.parse(localStorage.getItem('bc_hub_training_costs')));
  check('TRN-19 fee/slippage accept numbers ≥ 0 only and persist {feePct, slipBps, riskPct, riskBase}', cs.feePct === 0.05 && cs.slipBps === 3 && 'riskBase' in cs && (await page.$eval('#trn-slip', (i) => i.value)) === '3', cs, ['HUB-training-quant-more-19']);
  // sessions + autosave
  await page.$eval('[data-act="save-sess"]', (b) => { b.closest('details').open = true; }); await page.click('[data-act="save-sess"]'); await sleep(300);
  check('TRN-23 Save current → IndexedDB session row (↺ / ✕)', (await page.$$('#trn-sess-list [data-act="sess-load"]')).length === 1 && /lệnh/.test(await T(page, '#trn-sess-list li')), await T(page, '#trn-sess-list li'), ['HUB-training-quant-more-23']);
  await page.click('[data-act="step"]'); await sleep(1400);
  const auto = await page.evaluate(() => JSON.parse(localStorage.getItem('bc_hub_training_autosave') || 'null'));
  check('TRN-24/35 autosave (debounced, same-origin localStorage, no relay) carries symbol, cursorTime, trades, equity, indicators, TFs, customTfs', auto && auto.symbol === 'btc' && auto.cursorTime > 0 && Array.isArray(auto.closedTrades) && Array.isArray(auto.activeIndicators) && auto.mainTf === 5 && 'customTfs' in auto && 'htf2Tf' in auto, auto && Object.keys(auto), ['HUB-training-quant-more-24', 'HUB-training-quant-more-35', 'HUB-training-quant-more-38', 'HUB-training-quant-more-82']);
  // drawing tools (TRN-31)
  { const bx = await page.locator('#trn-chart-main').boundingBox(); await page.click('#trn-rail [data-tool="tline"]');
    await page.mouse.click(bx.x + bx.width * 0.3, bx.y + bx.height * 0.3); await sleep(60); await page.mouse.click(bx.x + bx.width * 0.6, bx.y + bx.height * 0.5); await sleep(150);
    const n1 = await trn(page, (t) => t.draws() && t.draws().list.length); const stored = await page.evaluate(() => (JSON.parse(localStorage.getItem('bc_hub_training_draws') || '{}').btc || []).length);
    await page.selectOption('#trn-tf', '15'); await trnReady(page); await sleep(200); const n2 = await trn(page, (t) => t.draws().list.length);
    await page.selectOption('#trn-tf', '5'); await trnReady(page);
    check('TRN-31 drawing rail (chart engine): trend line drawn on the main pane, stored per symbol, survives a TF change', n1 === 1 && stored === 1 && n2 === 1 && (await page.$$('#trn-rail [data-tool]')).length >= 12, { n1, stored, n2 }, ['HUB-training-quant-more-31']);
    await trn(page, (t) => { t.draws().clear(); }); }
  // custom / Pine code layer
  await page.$eval('[data-act="code-open"][data-pane="main"]', (b) => { b.closest('details').open = true; }); await page.click('[data-act="code-open"][data-pane="main"]'); await sleep(80);
  await page.click('#trn-dlg [data-ok]'); await sleep(300);
  const layer = await trn(page, (t) => { const p = t.panes.main; const ser = Object.values(p.codeSer || {})[0] || []; return { n: t.st().code.main.length, ser: ser.length, pts: ser[0] ? ser[0].data().filter((d) => d.value != null).length : 0 }; });
  await page.click('[data-act="step"]'); await sleep(1400); const auto2 = await page.evaluate(() => JSON.parse(localStorage.getItem('bc_hub_training_autosave')));
  check('TRN-26 custom / Pine code layer runs through the chart code runner, plots on the pane, saves only {name, code}', layer.n === 1 && layer.ser === 1 && layer.pts > 100 && auto2.codeLayers.main.length === 1 && Object.keys(auto2.codeLayers.main[0]).sort().join() === 'code,name,uid' && /<\/> Custom 1/.test(await T(page, '[data-ind-list="main"] li')), layer, ['HUB-training-quant-more-26']);
  await page.click('[data-act="code-open"][data-pane="main"]'); await page.fill('#trn-dlg [data-cc]', 'function onBar(bar, ctx) { ctx.plot("x", ; }'); await page.click('#trn-dlg [data-ok]'); await sleep(80);
  check('TRN-26 a broken code layer is refused with the error, modal stays open', (await T(page, '#trn-dlg [data-ce]')).length > 3 && !(await page.$eval('#trn-modal', (m) => m.hidden)), await T(page, '#trn-dlg [data-ce]'), ['HUB-training-quant-more-26']);
  await page.click('#trn-dlg [data-close]'); await page.click('[data-act="code-del"]'); await sleep(80);
  // jump + random
  await page.fill('#trn-date', '2022-03-12T10:00'); await page.dispatchEvent('#trn-date', 'change'); await trnReady(page); await sleep(200);
  const jt = await trn(page, (t) => ({ t: t.src()[t.cur()].time, tr: t.st().acct.trades.length, eq: t.st().acct.equity }));
  const want2 = new Date('2022-03-12T10:00').getTime() / 1000;
  check('TRN-9 Jump (local time) seeks to the first bar ≤ the date and resets the account', jt.t <= want2 && want2 - jt.t < 600 && jt.tr === 0 && jt.eq === 10000, { jt, want2 }, ['HUB-training-quant-more-9']);
  await page.fill('#trn-date', '2009-01-01T00:00'); await page.click('[data-act="jump"]'); await sleep(150); check('TRN-9 Jump before the first year is refused with the available span', /2009/.test(await T(page, '#trn-toast')) && /2017/.test(await T(page, '#trn-toast')), await T(page, '#trn-toast'), ['HUB-training-quant-more-9']);
  await page.click('[data-act="random"]'); await sleep(300); await trnReady(page);
  const rt = await trn(page, (t) => t.src()[t.cur()].time); const w = TC.randomWindow(LIST.BTCUSDT, Date.now() / 1000);
  check('TRN-9 Random lands inside 10–90 % of the symbol range', rt >= w.minStart - 86400 && rt <= w.maxStart + 86400, { rt, w }, ['HUB-training-quant-more-9']);
  // HTF + layouts
  await page.selectOption('#trn-htf', '60'); await trnReady(page); await sleep(250);
  check('TRN-27 HTF 1h pane shown with caption and its own bars', (await page.$eval('[data-pane="htf"]', (p) => !p.hidden && p.getBoundingClientRect().height > 80)) && (await T(page, '[data-pane="htf"] .trn-cap')) === 'HTF 1h' && (await trn(page, (t) => t.panes.htf.bars.length > 10 && t.panes.htf.bars.every((b) => b.time % 3600 === 0))), null, ['HUB-training-quant-more-27']);
  await page.selectOption('#trn-layout', 'cols'); await sleep(200); const gc = await page.$eval('.trn-app', (a) => getComputedStyle(a).gridTemplateColumns.split(' ').length);
  await page.selectOption('#trn-layout', 'cols3'); await trnReady(page); await sleep(300);
  check('TRN-27 layouts: cols = main | 6 px | HTF | aside; cols3 turns HTF2 on (4h) stacked in column 3', gc === 4 && (await trn(page, (t) => t.st().htf2Tf)) === 240 && (await page.evaluate(() => JSON.parse(localStorage.getItem('bc_hub_training_layout')))) === 'cols3', { gc }, ['HUB-training-quant-more-27', 'HUB-training-quant-more-38']);
  await page.screenshot({ path: path.join(OUT, 'training-cols3-1440-dark.png') });
  await page.selectOption('#trn-layout', 'stacked'); await page.selectOption('#trn-htf2', '0'); await trnReady(page);
  // custom TF via prompt
  page._prompt = '7m'; await page.selectOption('#trn-tf', 'add'); await trnReady(page); await sleep(300); page._prompt = '';
  check('TRN-5 custom TF 7m: listed under Custom, switches the source to 1m bars, persisted', (await trn(page, (t) => t.st().mainTf)) === 7 && (await trn(page, (t) => t.src()[1].time - t.src()[0].time)) === 60 && JSON.stringify(await page.evaluate(() => JSON.parse(localStorage.getItem('bc_hub_training_custom-tfs-v1')))) === JSON.stringify([{ minutes: 7, label: '7m' }]), null, ['HUB-training-quant-more-5']);
  await page.selectOption('#trn-tf', '5'); await trnReady(page);
  // bar style, sessions, settings, help
  await page.selectOption('#trn-bars', 'heikin'); await page.click('[data-act="sess"]'); await sleep(100);
  check('TRN-28/29 bar style + session-line toggle persist', (await page.evaluate(() => [JSON.parse(localStorage.getItem('bc_hub_training_barstyle')), JSON.parse(localStorage.getItem('bc_hub_training_sessionlines'))].join())) === 'heikin,1', null, ['HUB-training-quant-more-28', 'HUB-training-quant-more-29']);
  await page.selectOption('#trn-bars', 'candles');
  await page.click('[data-act="settings"]'); await sleep(80); const tabs = await page.$$eval('.trn-set nav button', (n) => n.map((x) => x.textContent));
  await page.click('[data-tab="scale"]'); await page.selectOption('[data-pk="scale"]', 'log'); await page.click('[data-tab="other"]'); await page.uncheck('[data-pk="volume"]'); await page.click('[data-act="set-apply"]'); await sleep(80);
  const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('bc_hub_training_chart-prefs')));
  check('TRN-30 settings: 4 tabs, Apply stores only changed fields', tabs.length === 4 && prefs.scale === 'log' && prefs.volume === false && !('gridV' in prefs) && !('lastLine' in prefs), { tabs, prefs }, ['HUB-training-quant-more-30']);
  await page.evaluate(() => localStorage.removeItem('bc_hub_training_chart-prefs'));
  await page.click('[data-act="help"]'); await sleep(60); check('TRN-36 help modal (own copy) opens and closes', (await page.$$('.trn-help h4')).length >= 5 && !(await page.$eval('#trn-modal', (m) => m.hidden)), null, ['HUB-training-quant-more-36']); await page.click('#trn-dlg [data-close]');
  // demo live
  await page.click('[data-act="live"]'); await page.waitForFunction(() => { const b = document.querySelector('#trn-badge'); return b && !b.hidden && /LIVE BTC \$/.test(b.textContent); }, null, { timeout: 20000 }).catch(() => {});
  await sleep(1500);
  const live = await page.evaluate(() => ({ badge: document.querySelector('#trn-badge').textContent, reset: !document.querySelector('[data-act="live-reset"]').hidden, btn: document.querySelector('[data-act="live"]').textContent, acct: JSON.parse(localStorage.getItem('bc_hub_training_live-account-v1') || 'null'), cd: document.querySelector('#trn-cd').textContent }));
  check('TRN-32 Demo Live: LIVE badge, Exit/Reset buttons, shared account persisted, candle countdown', /^LIVE BTC \$/.test(live.badge) && live.reset && /Thoát Demo/.test(live.btn) && live.acct && live.acct.liveActive && live.acct.equity >= 0 && /^\d+:\d\d$/.test(live.cd), live, ['HUB-training-quant-more-32', 'HUB-training-quant-more-76']);
  await page.click('.trn-side [data-act="buy"]'); await sleep(500);
  check('TRN-32 live paper order uses the same engine and is stored per coin', await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('bc_hub_training_live-account-v1')); return !!(a.positions && a.positions.btc && a.positions.btc.side === 1); }), null, ['HUB-training-quant-more-32']);
  await page.click('[data-act="live"]'); await trnReady(page); await sleep(300);
  check('TRN-32 exit Demo returns to Replay (badge hidden, liveActive false)', (await page.$eval('#trn-badge', (b) => b.hidden)) && !(await page.evaluate(() => JSON.parse(localStorage.getItem('bc_hub_training_live-account-v1')).liveActive)), null, ['HUB-training-quant-more-32']);
  await page.screenshot({ path: path.join(OUT, 'training-1440-dark.png') });
  // light theme
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await sleep(300);
  const lightBg = await page.$eval('.trn-side', (s) => getComputedStyle(s).backgroundColor);
  check('X-3 light theme: aside uses the light surface token', /255, 255, 255|rgb\(2[45]\d/.test(lightBg), lightBg, ['HUB-training-quant-more-81']);
  await page.screenshot({ path: path.join(OUT, 'training-1440-light.png') });
  check('no page errors on Training (desktop)', !page._errs.length, page._errs.slice(0, 5));
  await c.close();
  // deep link + URL rewrite, libraries
  const dl = await newPage(browser, { width: 1440, height: 900 }, 'dark'); const reqs = []; dl.page.on('request', (r) => reqs.push(r.url()));
  await dl.page.goto(BASE + '/vi/tools/chart?tab=training&tsym=eth', { waitUntil: 'domcontentloaded' }); await dl.page.waitForSelector('.trn-app'); await trnReady(dl.page);
  const s1 = await trn(dl.page, (t) => t.st().sym); await dl.page.selectOption('#trn-sym', 'xauusd'); await trnReady(dl.page); await sleep(200);
  check('TRN-2 ?tsym= deep link selects the symbol; a symbol change rewrites the URL; XAUUSD replays the PAXG proxy', s1 === 'eth' && /tsym=xauusd/.test(dl.page.url()) && reqs.some((u) => /symbol=PAXGUSDT/.test(u)) && (await dl.page.$$eval('#trn-sym option[disabled]', (n) => n.length)) >= 10, { s1, url: dl.page.url() }, ['HUB-training-quant-more-2', 'HUB-training-quant-more-75']);
  check('X-9 libraries: vendored Lightweight Charts only (no Monaco / Plotly / CDN), no third-party host', reqs.some((u) => /\/assets\/vendor\/lightweight-charts\//.test(u)) && !reqs.some((u) => /monaco|plotly|jsdelivr|unpkg|cdnjs|turtletrading/i.test(u)), reqs.filter((u) => !u.startsWith(BASE)).slice(0, 8), ['HUB-training-quant-more-87', 'HUB-training-quant-more-79']);
  await dl.c.close();
  // EN
  const en = await newPage(browser, { width: 1440, height: 900 }, 'dark'); await en.page.goto(BASE + '/en/tools/chart?tab=training', { waitUntil: 'domcontentloaded' }); await en.page.waitForSelector('.trn-app'); await trnReady(en.page);
  check('EN Training: "No position", "Trade", English help', (await T(en.page, '#trn-status')) === 'No position' && (await T(en.page, '[data-act="drawer"]')) === '▯ Trade', null, ['HUB-training-quant-more-80']);
  await en.c.close();
}

async function phaseMobile(browser) {
  for (const theme of ['dark', 'light']) {
    const { c, page } = await newPage(browser, { width: 390, height: 844 }, theme);
    await page.goto(BASE + '/vi/tools/chart?tab=training', { waitUntil: 'domcontentloaded' }); await page.waitForSelector('.trn-app'); await trnReady(page); await sleep(300);
    if (theme === 'light') await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
    const m = await page.evaluate(() => ({ mbar: document.querySelector('.trn-mbar').getBoundingClientRect().height, side: getComputedStyle(document.querySelector('.trn-side')).transform, over: document.documentElement.scrollWidth - innerWidth, title: getComputedStyle(document.querySelector('.trn-title')).display }));
    await page.click('.trn-head [data-act="drawer"]'); await sleep(320); const open = await page.$eval('.trn-side', (s) => getComputedStyle(s).transform);
    check(`TRN-33 phone ${theme}: 92 px quick bar, drawer closed then opened by Trade, no page overflow, title hidden`, Math.round(m.mbar) === 92 && m.side !== 'none' && (open === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(open)) && m.over <= 0 && m.title === 'none', { m, open }, ['HUB-training-quant-more-33', 'HUB-training-quant-more-85']);
    await page.click('.trn-backdrop', { position: { x: 10, y: 200 } }); await sleep(250);
    if (theme === 'dark') {
      await page.click('[data-ms="5000"]'); check('TRN-33 chip 5k mirrors into Size USD', (await page.$eval('#trn-size', (i) => i.value)) === '5000' && (await page.$eval('[data-ms="5000"]', (b) => b.getAttribute('aria-pressed'))) === 'true', null, ['HUB-training-quant-more-33']);
      await page.locator('.trn-mstep[data-step="1"]').dispatchEvent('pointerdown'); await sleep(700); await page.locator('.trn-mstep[data-step="1"]').dispatchEvent('pointerup');
      const v = +(await page.$eval('#trn-msize', (i) => i.value)); check('TRN-33 holding + repeats after 400 ms then every 90 ms (step 100)', v >= 5300 && v % 100 === 0, v, ['HUB-training-quant-more-33']);
      await page.click('[data-ot="limit"]').catch(() => {}); await page.click('[data-act="mbuy"]'); await sleep(80);
      check('TRN-33 bottom-bar BUY is market only, whatever the ticket type', (await trn(page, (t) => t.st().acct.pos && t.st().acct.pos.sizeUsd)) >= 5300 && (await trn(page, (t) => t.st().acct.pendings.length)) === 0, null, ['HUB-training-quant-more-33']);
      const p0 = await trn(page, (t) => t.cur()); await page.click('.trn-mbar [data-act="step"]'); check('TRN-33 ⏭ steps from the bottom bar', (await trn(page, (t) => t.cur())) === p0 + 1, null, ['HUB-training-quant-more-33']);
    }
    await page.screenshot({ path: path.join(OUT, `training-390-${theme}.png`) });
    await page.goto(BASE + '/vi/tools/chart?tab=quant', { waitUntil: 'domcontentloaded' }); await page.waitForSelector('.qnt-app', { timeout: 30000 }); await sleep(500);
    if (theme === 'light') await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
    const qo = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`QNT-23 phone ${theme}: Quant renders without page-level horizontal scroll`, qo <= 0 && (await page.$('.qnt-ed textarea')) !== null, qo, ['HUB-training-quant-more-61']);
    await page.screenshot({ path: path.join(OUT, `quant-390-${theme}.png`) });
    check(`no page errors on phone (${theme})`, !page._errs.length, page._errs.slice(0, 5));
    await c.close();
  }
}

async function phaseQuant(browser) {
  const { c, page } = await newPage(browser, { width: 1440, height: 900 }, 'dark');
  await page.addInitScript(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
  await page.goto(BASE + '/vi/tools/chart?tab=quant', { waitUntil: 'domcontentloaded' }); await page.waitForSelector('.qnt-app', { timeout: 30000 });
  await page.waitForFunction(() => { const el = document.querySelector('[data-mod="quant"]'); return el && el._qnt; });
  const v = (s) => page.$eval(s, (i) => i.value);
  check('QNT-1 toolbar defaults: TF 1h, 2024-01-01 → 2024-12-31, $10000, slip 0.05, fee 0.02, funding 0.01 (disabled unless flat), risk 1', (await v('#qnt-tf')) === '1h' && (await v('#qnt-from')) === '2024-01-01' && (await v('#qnt-to')) === '2024-12-31' && (await v('#qnt-cash')) === '10000' && (await v('#qnt-slip')) === '0.05' && (await v('#qnt-fee')) === '0.02' && (await v('#qnt-fund')) === '0.01' && (await page.$eval('#qnt-fund', (i) => i.disabled)) && (await v('#qnt-risk')) === '1' && (await v('#qnt-fmode')) === 'hist', null, ['HUB-training-quant-more-39']);
  const tbar = await page.$$eval('.qnt-bar .qnt-btn, .qnt-bar .qnt-link', (n) => n.map((x) => x.textContent.trim()));
  check('screens §3 toolbar + strategy bar controls (Latest, Sweep, Matrix, Stats, Market Lab, History, Import .js, Reset, Format, Compile, Run, Apply, Debug)', ['⇥ Latest', 'Sweep', 'Matrix', 'Stats', 'Market Lab', 'History', 'Import .js', '↺ Reset', '≡ Format', '</> Compile', '▶ Run', '📈 Apply to Chart', '⚙ Debug'].every((x) => tbar.includes(x)) && (await page.$$('#qnt-strat option')).length >= 11, tbar, ['HUB-training-quant-more-42', 'HUB-training-quant-more-60']);
  await page.selectOption('#qnt-range', '1y'); await sleep(150); const r1 = [await v('#qnt-from'), await v('#qnt-to')];
  await page.selectOption('#qnt-range', 'max'); await sleep(400); const rmax = await v('#qnt-from');
  check('QNT-1 Range… presets (1 year → 2023-12-31; Max → first data year 2017)', r1[0] === '2023-12-31' && r1[1] === '2024-12-31' && rmax === '2017-01-01', { r1, rmax }, ['HUB-training-quant-more-39']);
  await page.fill('#qnt-from', '2024-01-01'); await page.dispatchEvent('#qnt-from', 'change');
  await page.click('[data-act="roundtrip"]'); const rt = await page.evaluate(() => JSON.parse(localStorage.getItem('bc_hub_quant_execution-costs')));
  check('QNT-1 "0,01% / round trip" preset + quant:execution-costs persistence', rt.fee === '0.005' && rt.slippage === '0' && rt.funding === '0' && rt.fundingMode === 'none', rt, ['HUB-training-quant-more-39', 'HUB-training-quant-more-59']);
  await page.click('[data-act="reset"]');
  check('QNT-4 params table lists ctx.params with defaults (fast default 10)', /fast/.test(await T(page, '#qnt-ptab tr')) && /mặc định 10/.test(await T(page, '#qnt-ptab tr')), await T(page, '#qnt-ptab tr'), ['HUB-training-quant-more-43']);
  // run
  await page.click('[data-act="run"]'); await page.waitForFunction(() => /Xong trong|❌/.test(document.querySelector('#qnt-status').textContent), null, { timeout: 60000 });
  const stt = await T(page, '#qnt-status');
  check('QNT-6 Run: status "Xong trong …s (path slow). N lệnh." and Session Stats opens', /^Xong trong [\d.]+s \(path slow\)\. \d+ lệnh\./.test(stt) && !(await page.$eval('#qnt-modal', (m) => m.hidden)), stt, ['HUB-training-quant-more-44', 'HUB-training-quant-more-49', 'HUB-training-quant-more-78']);
  const last = await page.evaluate(() => { const s = document.querySelector('[data-mod="quant"]')._qnt.st().last; return { n: s.bars.length, fund: s.cfg.fundingSeries && s.cfg.fundingSeries.length, slip: s.cfg.slippageBps, fee: s.cfg.feeBps, trades: s.out.trades.length, first: s.bars[0].time, lastT: s.bars[s.bars.length - 1].time }; });
  check('QNT-3 bars cover From→To at 1h, real funding series loaded (hist mode, BTC)', last.n > 8000 && last.first === Date.UTC(2024, 0, 1) / 1000 && last.fund > 1000 && last.slip === 5 && last.fee === 2, last, ['HUB-training-quant-more-41', 'HUB-training-quant-more-46']);
  const secs = await page.$$eval('.qnt-sec h3', (n) => n.map((x) => x.textContent));
  const sideRows = await page.$$eval('.qnt-sec:nth-of-type(5) tbody tr', (n) => n.length).catch(() => 0);
  const cols = await page.$$eval('.qnt-trades thead th', (n) => n.map((x) => x.textContent));
  check('QNT-11 Session Stats sections (charts, performance, risk-adjusted, drawdown, per side, tail, behaviour, benchmark, barrier, time, robustness, trades)', secs.length >= 12 && (await page.$$('.qnt-cgrid canvas')).length === 8 && cols.join('|') === '#|Open Time|Close Time|Side|Size|Entry|Exit|PnL|Fee|Net|R|Hold (bars)|Barrier|Reason', { secs, cols }, ['HUB-training-quant-more-49']);
  const psr = await page.$$eval('.qnt-table', (ts) => { const t = ts.find((x) => /Long \+ Short/.test(x.querySelector('thead').textContent) && /Tỷ trọng/.test(x.textContent)); return t ? t.querySelectorAll('tbody tr').length : 0; });
  check('QNT-12 per-side table: Long / Short / Long + Short with 17 rows', psr === 17, psr, ['HUB-training-quant-more-50']);
  check('QNT-13/14 Monte Carlo tiles + IS/OOS table + monthly grid + DOW×hour heatmap', /ĐIỂN HÌNH|TỐT HƠN|XẤU HƠN/.test(await T(page, '.qnt-dlg-b')) && (await page.$$('.qnt-heat td')).length === 168 && (await page.$$('.qnt-month tbody tr')).length >= 1, null, ['HUB-training-quant-more-51', 'HUB-training-quant-more-52']);
  await page.selectOption('#qnt-side', 'long'); await sleep(300);
  check('QNT-11 Chiều = Long filters every section (trades table only Long)', await page.$$eval('.qnt-trades tbody tr td:nth-child(4)', (n) => n.length > 0 && n.every((x) => x.textContent === 'Long')), null, ['HUB-training-quant-more-49']);
  await page.screenshot({ path: path.join(OUT, 'quant-stats-1440-dark.png') }); await page.click('.qnt-x');
  const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('bc_hub_quant_history') || '[]'));
  check('QNT-18 auto-save to history with config {symbol, tf, dates, initialCash, slippageBps 5, feeBps 2, fundingRate 0.0001, stratCode}', hist.length === 1 && /^auto: \d\d:\d\d:\d\d \d+\/\d+\/\d{4}$/.test(hist[0].name) && hist[0].config.slippageBps === 5 && hist[0].config.feeBps === 2 && hist[0].config.fundingRate === 0.0001 && hist[0].config.stratCode.length > 50 && hist[0].equity.length <= 300, hist[0] && hist[0].config, ['HUB-training-quant-more-56', 'HUB-training-quant-more-59']);
  await page.click('[data-act="history"]'); await sleep(100); await page.click('[data-pin]'); await sleep(50);
  check('QNT-18 History modal: filter / search / sort, pin ☆→★, Load', (await page.$$('#qh-f option')).length === 4 && (await T(page, '[data-pin]')) === '★' && (await page.$$('[data-load]')).length === 1, null, ['HUB-training-quant-more-56']); await page.click('.qnt-x');
  // apply to chart
  await page.click('[data-act="apply"]'); await sleep(80); const opened = await page.evaluate(() => window.__opened.slice()); const code = await page.evaluate(() => document.querySelector('[data-mod="quant"]')._qnt.code());
  check('QNT-19 Apply to Chart opens /vi/tools/chart#strat=<base64 UTF-8> of the exact code', opened.length === 1 && opened[0] === '/vi/tools/chart' + QC.encodeStrat(code) && QC.decodeStrat(opened[0].slice(opened[0].indexOf('#'))) === code, opened, ['HUB-training-quant-more-57', 'HUB-training-quant-more-83']);
  // compile fail
  await page.evaluate(() => document.querySelector('[data-mod="quant"]')._qnt.setCode('function onBar(bar, ctx) {\n  const x = ;\n}')); await page.click('[data-act="compile"]');
  check('QNT-4 Compile shows ❌ Compile FAIL with the message', /^❌ Compile FAIL/.test(await T(page, '#qnt-status')), await T(page, '#qnt-status'), ['HUB-training-quant-more-42']);
  await page.click('[data-act="apply"]'); check('QNT-19 Apply to Chart refused when the precheck fails', /Compile FAIL/.test(await T(page, '#qnt-status')) && (await page.evaluate(() => window.__opened.length)) === 1, null, ['HUB-training-quant-more-57']);
  await page.selectOption('#qnt-strat', 'tpl:SMA Crossover');
  // save strategy + versions
  page._prompt = 'Mine A'; await page.click('[data-act="save"]'); await sleep(60); page._prompt = '';
  const strats = await page.evaluate(() => JSON.parse(localStorage.getItem('bc_hub_quant_strats')));
  check('QNT-4 save → strats {name: {current, versions[]}} + last-named slot', strats['Mine A'] && strats['Mine A'].versions.length === 1 && (await page.evaluate(() => JSON.parse(localStorage.getItem('bc_hub_quant_last-named-slot')))) === 'Mine A', null, ['HUB-training-quant-more-42', 'HUB-training-quant-more-59']);
  await page.click('[data-act="versions"]'); await sleep(60); check('QNT-4 Strategy Versions modal lists the saved version with Diff', (await page.$$('[data-diff]')).length === 1, null, ['HUB-training-quant-more-42']); await page.click('.qnt-x');
  // sweep (small grid)
  await page.fill('#qnt-from', '2024-11-01'); await page.dispatchEvent('#qnt-from', 'change');
  await page.click('[data-act="sweep"]'); await sleep(80);
  await page.fill('[data-sw="fast:min"]', '8'); await page.fill('[data-sw="fast:max"]', '12'); await page.fill('[data-sw="fast:step"]', '2'); await page.fill('[data-sw="slow:min"]', '30'); await page.fill('[data-sw="slow:max"]', '30');
  await page.click('#sw-go'); await page.waitForFunction(() => document.querySelectorAll('#sw-out tbody tr').length > 0 || /❌/.test((document.querySelector('#sw-out') || {}).textContent || ''), null, { timeout: 60000 });
  check('QNT-15 Parameter Sweep grid (3 combos) ranked by objective, saved to History as sweep', (await page.$$('#sw-out tbody tr')).length === 3 && (await page.evaluate(() => JSON.parse(localStorage.getItem('bc_hub_quant_history')).some((h) => h.type === 'sweep'))), null, ['HUB-training-quant-more-53']);
  await page.click('#sw-out [data-apply]'); check('QNT-15 Apply writes the parameter literals into the code', /ctx\.params\.fast = \d+/.test(await page.evaluate(() => document.querySelector('[data-mod="quant"]')._qnt.code())), null, ['HUB-training-quant-more-53']);
  await page.click('[data-act="matrix"]'); await sleep(60); await page.click('#mx-go'); await page.waitForFunction(() => document.querySelectorAll('#mx-out tbody tr').length > 0, null, { timeout: 60000 });
  check('QNT-16 Robustness Matrix: strategy × symbol × TF grid', (await page.$$('#mx-out tbody tr')).length === 2, null, ['HUB-training-quant-more-54']); await page.click('.qnt-x');
  await page.click('[data-act="lab"]'); await sleep(60); await page.click('#lab-go'); await page.waitForFunction(() => document.querySelectorAll('#lab-out .qnt-tile').length > 0, null, { timeout: 30000 });
  check('QNT-17 Market Lab tiles (descriptive, Hurst, vol clustering, fat tails)', (await page.$$('#lab-out .qnt-tile')).length === 10 && /MÔ TẢ/.test(await T(page, '.qnt-lab .qnt-muted')), null, ['HUB-training-quant-more-55']); await page.click('.qnt-x');
  await page.click('[data-act="docs"]'); check('QNT-22 Docs (own API reference) opens', (await page.$$('.qnt-docs h4')).length >= 6, null, ['HUB-training-quant-more-60']); await page.click('.qnt-x');
  await page.click('[data-act="debug"]'); await page.waitForFunction(() => !document.querySelector('#qnt-dbg').hidden, null, { timeout: 60000 });
  check('QNT-20 Debug run shows the watch table + logs panel', /Watch/.test(await T(page, '#qnt-dbg')) && /Logs/.test(await T(page, '#qnt-dbg')), null, ['HUB-training-quant-more-58']);
  await page.click('[data-act="replay"]'); await page.waitForSelector('.trn-app', { timeout: 30000 });
  check('X-5 "Manual replay" opens the Training tab', await page.$eval('[data-mod="training"]', (m) => !m.hidden), null, ['HUB-training-quant-more-83', 'HUB-training-quant-more-60']);
  await page.goto(BASE + '/vi/tools/chart?tab=quant', { waitUntil: 'domcontentloaded' }); await page.waitForSelector('.qnt-app'); await sleep(400);
  await page.screenshot({ path: path.join(OUT, 'quant-1440-dark.png') });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await sleep(300); await page.screenshot({ path: path.join(OUT, 'quant-1440-light.png') });
  check('no page errors on Quant (desktop)', !page._errs.length, page._errs.slice(0, 5));
  await c.close();
  const en = await newPage(browser, { width: 1440, height: 900 }, 'dark'); await en.page.goto(BASE + '/en/tools/chart?tab=quant', { waitUntil: 'domcontentloaded' }); await en.page.waitForSelector('.qnt-app');
  check('EN Quant: English status + note', /^Ready\./.test(await T(en.page, '#qnt-status')) && /never leaves/.test(await T(en.page, '.qnt-note')), null, ['HUB-training-quant-more-80']);
  await en.c.close();
}

(async () => {
  if (want('node')) phaseNode();
  let srv = null;
  if (want('training') || want('quant') || want('mobile')) {
    srv = spawn(process.execPath, [path.join(ROOT, 'scripts/serve.mjs'), String(PORT)], { stdio: 'ignore' });
    for (let i = 0; i < 40; i++) { try { const r = await fetch(BASE + '/vi/tools/chart/'); if (r.ok) break; } catch (e) { /* wait */ } await sleep(250); }
    const browser = await chromium.launch({ headless: !process.argv.includes('--headed') });
    try {
      if (want('training')) await phaseTraining(browser).catch((e) => check('training phase crashed', false, e.stack));
      if (want('quant')) await phaseQuant(browser).catch((e) => check('quant phase crashed', false, e.stack));
      if (want('mobile')) await phaseMobile(browser).catch((e) => check('mobile phase crashed', false, e.stack));
    } finally { await browser.close(); srv.kill(); }
  }
  const ledgerIds = Array.from({ length: 88 }, (_, i) => 'HUB-training-quant-more-' + (i + 1));
  const scope = ledgerIds.filter((id) => { const n = +id.split('-').pop(); return (n <= 61) || (n >= 74 && n <= 87 && ![77].includes(n)); });
  const missing = scope.filter((id) => !covered.has(id));
  const fails = results.filter((r) => !r.pass);
  const summary = { pass: results.length - fails.length, fail: fails.length, vectors: V.vectors.filter((x) => /^(TR|Q)-/.test(x.id)).length, obligationsInScope: scope.length, obligationsCovered: scope.length - missing.length, notCovered: missing };
  fs.writeFileSync(path.join(OUT, 'last.json'), JSON.stringify({ at: new Date().toISOString(), summary, results }, null, 1));
  console.log('\n' + JSON.stringify(summary));
  process.exit(fails.length ? 1 : 0);
})();
