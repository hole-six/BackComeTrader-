// parity-hub-signal-structure — verifies the chart hub's Signal + Market Structure tabs (assets/js/pages/hub-signal.js,
// hub-structure.js) against docs/research/rea/turtle-hub/signal-structure/{LEDGER.md (HUB-signal-structure-1…85),
// test-vectors.json (65 vectors)}.
// Phase 1 (Node): every test vector against the shipped pure cores (BCHubSigCore, BCHubMsCore) + engine/model properties.
// Phase 2 (browser, Playwright): the hub tabs in /vi|en/tools/chart with deterministic fixtures for every public API
//   (Hyperliquid, Binance spot/futures, Bybit, OKX, Deribit, Coinbase, alternative.me) and mocked WebSockets, so each
//   obligation is checked against known numbers. Asserts that nothing ever calls *.turtletrading.vn.
// Run from devtools/:  node parity-hub-signal-structure.cjs [--only=node,sig,board,ms,mobile,theme,en] [--headed]
//   (server: node scripts/serve.mjs 4361, or PORT=<port>)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SIG = require(path.join(ROOT, 'assets/js/pages/hub-signal.js'));
const MS = require(path.join(ROOT, 'assets/js/pages/hub-structure.js'));
const TV = require(path.join(ROOT, 'docs/research/rea/turtle-hub/signal-structure/test-vectors.json'));
const BASE = `http://localhost:${process.env.PORT || 4361}`;
const OUT = path.join(ROOT, 'docs/research/parity-hub-signal-structure');
fs.mkdirSync(OUT, { recursive: true });
const ONLY = ((process.argv.find((a) => a.startsWith('--only=')) || '').slice(7)).split(',').filter(Boolean);
const want = (s) => !ONLY.length || ONLY.includes(s);
const results = [];
let LOGREF = null;
const check = (name, pass, info) => { if (LOGREF) LOGREF.mark = 'after ' + name.slice(0, 40); results.push({ name, pass: !!pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${!pass && info !== undefined ? '  → ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 500) : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, e = 1e-3) => Math.abs(a - b) <= e;

// ======================================================================================= phase 1: vectors (Node)
function phaseNode() {
  const V = Object.fromEntries(TV.vectors.map((v) => [v.id, v]));
  const run = {
    'SIG-V-gauge-1': (v) => { const z = SIG.gaugeZone([v.input.rh, v.input.rf, v.input.rd]); return eq({ zone: z, needle: SIG.needle(z) }, v.expected); },
    'SIG-V-chips': (v) => SIG.chipsText([v.input.rh, v.input.rf, v.input.rd]) === v.expected,
    'SIG-V-openpos-1': (v) => { const r = SIG.openPnl(v.input.side === 'long' ? 1 : 0, v.input.entry, v.input.mark, v.input.originalStop); return r.pctText === v.expected.pct && r.rText === v.expected.r; },
    'SIG-V-openpos-2': (v) => { const r = SIG.openPnl(v.input.side === 'long' ? 1 : 0, v.input.entry, v.input.price, v.input.originalStop); return `${r.pctText} (${r.rText})` === v.expected; },
    'SIG-V-hist-1': (v) => SIG.signed(SIG.pairHistory([{ t: 0, s: v.input.side, p: v.input.entryPrice, x: null }, { t: 1, s: 1 - v.input.side, p: v.input.exitPrice, x: null }])[0].pct, 2, '%') === v.expected,
    'SIG-V-hist-pairing': (v) => { const g = Array.from({ length: v.input.signals }, (_, i) => ({ t: i, s: i % 2, p: 100 + i, x: 99 })); const h = SIG.pairHistory(g); return eq({ closed: h.length, visible: Math.min(SIG.HIST_VISIBLE, h.length), moreLabelCount: h.length - SIG.HIST_VISIBLE }, v.expected) && h[0].t0 > h[1].t0; },
    'SIG-V-duration': (v) => eq(v.input.map(SIG.duration), v.expected),
    'SIG-V-whale-ladder': (v) => eq(v.input.map(SIG.whaleLabel), v.expected),
    'SIG-V-whale-venue': (v) => eq(v.input.map(SIG.venueLabel), v.expected),
    'SIG-V-countdown': (v) => eq(v.input.map((x) => SIG.countdown(x.remainMs, x.tf)), v.expected),
    'SIG-V-livepct': (v) => eq(v.input.map((x) => { const r = SIG.livePct(x.price, x.prevClose); return { text: r.text, cls: r.cls }; }), v.expected),
    'SIG-V-macro': (v) => SIG.macroBadge(v.input.state, v.input.confidence, 'vi').text === v.expected && SIG.macroBadge(v.input.state, v.input.confidence, 'en').text === 'Risk-Off · confidence 66%',
    'SIG-V-liqratio': (v) => eq(v.input.map((x) => SIG.liqSummary([{ long: x.sumLong, short: x.sumShort }]).head), v.expected),
    'SIG-V-poscard': (v) => SIG.posLeans({ retail: v.input.retail, whale: v.input.whale, cot_lean: v.input.cot_lean, fng: v.input.fng }).verdict === 'neutral',
    'SIG-V-poscard-2': (v) => SIG.posLeans({ retail: v.input.retail, whale: v.input.whale, cot_lean: v.input.cot_lean, fng: v.input.fng }).verdict === 'long',
    'SIG-V-optcard': (v) => eq(SIG.optLevels(v.input.spot, v.input.levels), v.expected),
    'SIG-V-optcard-usd': (v) => eq(v.input.map(SIG.fmtUsdShort), v.expected),
    'SIG-V-layout': (v) => eq(SIG.layoutAfterDrag(v.input.sidebar, v.input.dx, v.input.panel, v.input.dy), v.expected),
    'SIG-V-wl-tabs': (v) => { const U = { perp: n(10), fut: n(1), spot: n(347), vn: n(209), us: n(562) }; const c = SIG.wlCounts(U, v.input.watchlist); return eq([c.perp, c.fut, c.spot, c.vn, c.us], v.expected.map((s) => +/\((\d+)\)/.exec(s)[1])) && SIG.wlCounts(U, ['p0']).perp === 9; },
    'BOARD-V-price': (v) => eq(v.input.map(SIG.boardPrice), v.expected),
    'BOARD-V-rowprice': (v) => eq(v.input.map(SIG.rowPrice), v.expected),
    'BOARD-V-lastR': (v) => SIG.signed(SIG.lastR(v.input), 2, 'R') === v.expected,
    'BOARD-V-spark': (v) => eq(SIG.spark(v.input), v.expected),
    'BOARD-V-confcolor': (v) => eq(v.input.map(SIG.confColor), v.expected),
    'MS-V-ladder': (v) => MS.LADDER.length === 51 && eq(MS.tapeRange('BTC'), v.expected.BTC) && eq(MS.tapeRange('ETH'), v.expected.ETH) && eq(MS.tapeRange('SOL'), v.expected.SOL) && eq(MS.LIQ_RANGE, v.expected.liqFlow),
    'MS-V-tape-labels': (v) => eq(v.input.map((i) => 'Tape ≥' + MS.money(MS.LADDER[i])), v.expected),
    'MS-V-liqflow-labels': (v) => eq(v.input.map((i) => 'Liq Flow ≥' + MS.money(MS.LADDER[i])), v.expected),
    'MS-V-imb-default': (v) => 'Imb ≥' + MS.money(MS.imbDefault('BTC')) === v.expected,
    'MS-V-candle-window': (v) => eq(v.input.map((tf) => MS.candleWindow(MS.TF_SEC[tf])), v.expected),
    'MS-V-countdown': (v) => eq(v.input.map(MS.countdown), v.expected),
    'MS-V-liveregime': (v) => eq(v.input.map((x) => (MS.liveRegime(x.spot, x.flip) === 'positive' ? '▲ trên flip' : '▼ dưới flip')), v.expected),
    'MS-V-levelwidth': (v) => eq(v.input.gex.map((g) => MS.levelWidth(g, v.input.max)), v.expected),
    'MS-V-badgetext': (v) => eq(v.input.map((c) => (MS.badgeDark(c) ? 'dark' : 'white')), v.expected),
    'MS-V-touchcolor': (v) => eq(v.input.map(MS.touchRole), ['up', 'flip', 'muted']) && v.expected.length === 3,
    'MS-V-horizon': (v) => eq(v.input.map(MS.horizon), v.expected),
    'MS-V-dist': (v) => eq(v.input.strikes.map((k) => MS.distPct(v.input.spot, k)), v.expected),
    'MS-V-profileband': (v) => eq(MS.profileBand(v.input.spot, v.input.strikes), v.expected),
    'MS-V-cvdbucket': (v) => eq(MS.cvdBucket(v.input.points, v.input.tfSec), v.expected),
    'MS-V-levelbehavior': (v) => eq(v.input.map((x) => MS.levelClass(x.candle, x.prevClose, x.level, x.tol, x.trades, x.minUsd, x.tfSec)), v.expected),
    'MS-V-wallhist': (v) => eq(MS.wallHistory(v.input), v.expected),
    'MS-V-wallhist-observed': () => { const e = MS.wallHistory([[Date.UTC(2026, 10, 29, 2, 5), 1, 1, 1, 1, [[1, 1]]], [Date.UTC(2026, 10, 29, 3), 1, 1, 1, 1, [[2, 2]]]]); return e.length === 3; },
    'MS-V-axisratio': (v) => { const r = MS.axisRatio(v.input.lastCloses, v.input.etfSpot); return near(+r.toFixed(4), v.expected.ratio, 1e-9) && near(+(v.input.strike * r).toFixed(0), v.expected.strikeOnRealAxis, 0.5) && near(+(v.input.lastCloses[2] / r).toFixed(1), v.expected.candleOnEtfAxis, 1e-9); },
    'MS-V-regime-pos': (v) => { const i = v.input, x = v.expected; return near(MS.markerPct(MS.fundingPos(i.funding)), x.funding[0]) && MS.posColor(MS.fundingPos(i.funding)) === x.funding[1] && near(+(MS.lsPos(i.retail) * 100).toFixed(2), x.retail[0]) && MS.posColor(MS.lsPos(i.retail)) === x.retail[1] && near(+(MS.lsPos(i.whale) * 100).toFixed(2), x.whale[0]) && near(MS.markerPct(i.fng / 100), x.fng[0]) && MS.posColor(i.fng / 100) === x.fng[1]; },
    'MS-V-regime-verdict': (v) => MS.regimeVerdict(v.input).text === v.expected,
    'MS-V-liqzone-color': (v) => eq(v.input.values.map((x) => { const c = MS.liqZoneColor(x, v.input.max); return c ? `${c.c}@${c.a.toFixed(3)}` : null; }), v.expected),
    'MS-V-liqflow-radius': (v) => eq(v.input.map((x) => +MS.liqFlowRadius(x).toFixed(3)), v.expected),
    'MS-V-tape-radius': (v) => v.input.usd.every((u, i) => near(MS.tapeRadius(u, v.input.floor), v.expected[i], 0.005)),
    'MS-V-imb-radius': (v) => eq(v.input.usd.map((u) => MS.imbRadius(u, v.input.imbMin)), v.expected),
    'MS-V-valuearea': (v) => eq(MS.valueArea(v.input.volsLowToHigh, v.input.poc), v.expected),
    'MS-V-lvn': (v) => eq(MS.voids(v.input), v.expected),
    'MS-V-stack': (v) => eq(MS.stacks(v.input), v.expected),
    'MS-V-pivots': (v) => eq(MS.pivots(v.input, 2, 2), v.expected),
    'MS-V-bookfresh': (v) => eq(v.input.map((x) => ({ fresh: 'fresh', stale: 'stale (not drawn)', future: 'future_timestamp (invalid)' })[MS.bookFresh(x.ageSec, x.maxAgeSec)]), v.expected),
    'MS-V-depthbucket': (v) => eq(MS.depthBucket(v.input.bids, MS.DEPTH_STEP[v.input.sym]), v.expected),
    'MS-V-fphealth': (v) => MS.fpHealth(v.input.sources, v.input.now) === v.expected,
    'MS-V-mobile': () => 'browser',
  };
  function n(k) { return Array.from({ length: k }, (_, i) => 'p' + i); }
  ['SIG-V-gauge-2', 'SIG-V-gauge-3', 'SIG-V-gauge-4', 'SIG-V-gauge-5', 'SIG-V-gauge-6', 'SIG-V-gauge-7', 'SIG-V-gauge-8'].forEach((k) => { run[k] = run['SIG-V-gauge-1']; });
  run['SIG-V-openpos-3'] = run['SIG-V-openpos-2']; run['SIG-V-hist-2'] = run['SIG-V-hist-1'];
  let pass = 0, browser = 0; const fails = [];
  TV.vectors.forEach((v) => { const f = run[v.id]; if (!f) { fails.push(v.id + ' (no runner)'); return; } let r; try { r = f(v); } catch (e) { r = 'ERR ' + e.message; } if (r === 'browser') browser++; else if (r === true) pass++; else fails.push(v.id); });
  check(`vectors (node): ${pass}/${TV.vectors.length} pass in Node, ${browser} checked in the browser phase (MS-V-mobile)`, pass + browser === TV.vectors.length && !fails.length, fails);
  // ---- own engine (HUB-signal-structure-4/15): stop-and-reverse invariants on a synthetic series
  const bars = synthBars(1700, 3600, 60000, 7); const st = SIG.engine(bars.slice(0, -1));
  const alt = st.g.every((s, i) => !i || s.s !== st.g[i - 1].s), stops = st.g.every((s) => (s.s === 1 ? s.x < s.p : s.x > s.p));
  check(`engine: ${st.g.length} signals alternate LONG/SHORT (stop-and-reverse), original stop on the losing side, open trade = last signal`, st.g.length > 10 && alt && stops && st.n === st.g[st.g.length - 1].s && st.ne === st.g[st.g.length - 1].p, { n: st.g.length, alt, stops });
  check('engine: trailing stop never looser than the original stop (x is stored to 10 decimals)', st.n === 1 ? st.ns >= st.g[st.g.length - 1].x - 1e-8 : st.ns <= st.g[st.g.length - 1].x + 1e-8, { n: st.n, ns: st.ns, x: st.g[st.g.length - 1].x });
  check('engine: history = n−1 closed trades newest first (HUB-signal-structure-15)', SIG.pairHistory(st.g).length === st.g.length - 1 && SIG.pairHistory(st.g)[0].t1 === st.g[st.g.length - 1].t);
  check('regime per TF uses the chart tool classifier (one label table, AUTH-127)', [1, -1, 2, 0].includes(SIG.regimeCode(bars)) && SIG.confluence([1, 1, 1]).rule === 1 && SIG.confluence([0, 0, 0]).rule === 7);
  // ---- SIG-NUM: engine v2 / regimes / labels against the reference's published Signal bundle (GAP-signal-2026-12-04.md
  // §Numeric parity). Inputs = the public Hyperliquid candles at the snapshot time; outputs must equal the reference
  // except the rows listed as source/unknown-rule differences there.
  const SN = require(path.join(ROOT, 'docs/research/rea/turtle-hub/signal-structure/signal-numbers-2026-12-04.json'));
  const B5 = (a) => a.map(([time, open, high, low, close]) => ({ time, open, high, low, close })), CL = (a) => a.map((close) => ({ close }));
  const KNOWN = { 'xyz:CL:ns': 1, 'HYPE:ns': 1, 'xyz:SILVER:ne': 1, 'xyz:SILVER:lastR': 1, 'SOL:lastR': 1, 'xyz:JP225:rf': 1, 'xyz:CL:lastR': 1, 'HYPE:lastR': 1 }; // GAP §Numeric parity "left"
  const numRows = []; let numOk = 0, numAll = 0;
  for (const [coin, c] of Object.entries(SN.coins)) {
    const st = SIG.engine2(B5(c.p15), B5(c.t5), SIG.PIVOT.perp), r = c.ref;
    const ours = { n: st.n, ne: st.ne, ns: st.ns, x: st.x, lastR: +SIG.lastR(st.g).toFixed(2), rh: SIG.regimePerp(CL(c.c1h)), rf: SIG.regimePerp(CL(c.c4h)), rd: SIG.regimePerp(CL(c.c1d)) };
    ours.k = SIG.confluence2([ours.rh, ours.rf, ours.rd]).k;
    for (const k of ['n', 'ne', 'ns', 'x', 'lastR', 'rh', 'rf', 'rd', 'k']) {
      const same = k === 'ne' ? Math.abs(ours.ne - r.ne) / r.ne < 0.0015 : ours[k] === r[k]; // ne: the reference stores the first live trade past the level (≤ 0.15 % away)
      numAll++; if (same) numOk++; else if (!KNOWN[coin + ':' + k]) numRows.push([coin, k, r[k], ours[k]]);
    }
  }
  check(`SIG-NUM: engine v2 + regimes match the reference bundle on ${numOk}/${numAll} fields (side, entry, stop, original stop, last R, 1H/4H/1D, label colour); the rest are the documented differences`, !numRows.length && numOk >= numAll - Object.keys(KNOWN).length, numRows);
  check('SIG-NUM: open PnL R uses 1R = |entry − original stop| (reference BTC short 60 050 / 61 495 at 52 309 → +5.36R)', SIG.openPnl(0, 60050, 52309, 61495).rText === '+5.36R');
  check('SIG-NUM: label rules (reference categories): (−1,2,−1) mostly down · (2,2,−1) transition · (1,2,−1) mixed · D1/W1 (−1,2) mostly down, (2,−1) transition, (1,null) one TF, (null,null) no data',
    eq([[-1, 2, -1], [2, 2, -1], [1, 2, -1], [-1, -1, -1], [-1, 2], [2, -1], [2, 0], [1, null], [null, null], [2, 2]].map((x) => SIG.confluence2(x).rule), [4, 7, 6, 2, 4, 7, 7, 8, 9, 5]) &&
    eq([[2, 2, -1], [1, 2, -1]].map((x) => SIG.confluence2(x).k), ['neutral', 'sideways']));
  const dsyn = synthBars(400, 86400, 60000, 11).map((b, i) => ({ ...b, high: b.high + (i % 7) * 0.37, low: b.low - (i % 5) * 0.29 }));
  const dst = SIG.engine2(dsyn.slice(0, -1), dsyn.slice(-1), SIG.PIVOT.daily);
  check('SIG-NUM: daily engine (D1 pivots 11/6) alternates sides; strict pivots (equal neighbours are not pivots); daily regime = corr(log close, 100 bars) ±0.36, < 101 bars → n/a',
    dst.g.length > 3 && dst.g.every((x, i) => !i || x.s !== dst.g[i - 1].s) && SIG.pivotEvents([5, 6, 6, 5, 4, 5, 6].map((v, i) => ({ time: i, high: v, low: v - 1 })), 1, 1, 1).filter((e) => e.t === 'h').length === 0 &&
    SIG.regimeDaily(dsyn.slice(0, 100)) === null && [1, -1, 2].includes(SIG.regimeDaily(dsyn)));
  check('SIG-NUM: spot board universe = USDT pairs ≥ $200K/24h without perp-table coins, stables, wrapped or gold tokens',
    eq(SIG.spotUniverse([['BTCUSDT', 9e9], ['NEARUSDT', 3e8], ['USDCUSDT', 9e9], ['WBTCUSDT', 1e8], ['PAXGUSDT', 1e8], ['ZECUSDT', 5e8], ['XUPUSDT', 1e8], ['TINYUSDT', 1e5]].map(([symbol, q]) => ({ symbol, quoteVolume: String(q), lastPrice: '1' }))), ['ZEC', 'NEAR']));
  // ---- liquidation model (HUB-signal-structure-19/73)
  const rows = []; let oi = 1e9; for (let i = 0; i < 200; i++) { const c = 60000 + 800 * Math.sin(i / 9); oi += (i % 7 < 4 ? 1 : -0.6) * 4e6; rows.push({ t: i * 3600000, oi, h: c * 1.003, l: c * 0.997, c, buyShare: 0.52 }); }
  const lm = SIG.liqModel(rows, { cols: true });
  const lw = lm.bins.every((b) => Math.abs(b.p / lm.price - 1) <= 0.28 + 0.003);
  const consumed = lm.cols.every((col, i) => col.open.every(([s, p]) => (s === 0 ? p < rows[i + 1].l : p > rows[i + 1].h)));
  check(`liq model: ${lm.bins.length} bins inside ±28 %, levels consumed on touch, longs below / shorts above`, lm.bins.length > 5 && lw && consumed && lm.bins.filter((b) => b.p > lm.price).every((b) => b.long === 0 || b.p < lm.price * 1.01), { n: lm.bins.length, lw, consumed });
  // ---- GEX model (HUB-signal-structure-21/53): synthetic Deribit chain
  const now = Date.UTC(2026, 11, 2, 10); const chain = synthChain('BTC', 60000, now);
  const gs = SIG.gexSnapshot(chain, 60000, now);
  check('GEX model: 12 levels, flip, max pain, ATM IV, touch ∈ [0,1], call GEX > 0 > put GEX, profile sorted', gs && gs.levels.length === 12 && gs.gamma_flip > 0 && gs.max_pain > 0 && near(gs.atm_iv, 0.5, 0.06) && gs.levels.every((l) => l.touch_prob >= 0 && l.touch_prob <= 1) && gs.call_gex > 0 && gs.put_gex < 0 && gs.profile.every((p, i) => !i || p.strike > gs.profile[i - 1].strike), gs && { flip: gs.gamma_flip, mp: gs.max_pain, iv: gs.atm_iv });
  check('GEX model: nearest call ≥ spot / put ≤ spot feed the options card', (() => { const o = SIG.optLevels(gs.spot, gs.levels); return (o.resistance == null || o.resistance >= gs.spot) && (o.support == null || o.support <= gs.spot); })());
  check('Deribit instrument parser (BTC + USDC-settled SOL)', eq(SIG.parseInstrument('BTC-27DEC26-60000-C'), { base: 'BTC', expiry: Date.UTC(2026, 11, 27, 8), strike: 60000, call: true }) && SIG.parseInstrument('SOL_USDC-3JAN27-150-P').strike === 150);
  check('macro regime (own rules, no LLM): confidence = share of agreeing votes', eq(SIG.macroRegime([1, 1, -1, 1, 0]), { state: 'risk_on', confidence: 0.75 }) && SIG.macroRegime([-1, -1, -1, 0, 0]).state === 'risk_off');
  check('board sort: numbers parsed from cell text, empty cells always last (HUB-signal-structure-41)', eq(SIG.sortRows([{ v: SIG.sortValue('+0.5%') }, { v: SIG.sortValue('—') }, { v: SIG.sortValue('-1.2%') }], 1).map((x) => x.v), [-1.2, 0.5, null]) && eq(SIG.sortRows([{ v: 1 }, { v: null }, { v: 3 }], -1).map((x) => x.v), [3, 1, null]));
  check('SIG-FMT-1 (16): "$" + en-US grouping ≤ 2 decimals, "—" for null/0/NaN; local time "YYYY-MM-DD HH:mm (UTC±h)"; durations s/m/x.xh/Nd Hh/Nd',
    eq([SIG.fmtUsdPrice(1234.567), SIG.fmtUsdPrice(0), SIG.fmtUsdPrice(null), SIG.fmtUsdPrice(NaN)], ['$1,234.57', '—', '—', '—']) && SIG.fmtLocal(Date.UTC(2026, 11, 2, 3, 4), 420) === '2026-12-02 10:04 (UTC+7)' && SIG.fmtLocal(Date.UTC(2026, 11, 2, 3, 4), -300) === '2026-12-01 22:04 (UTC-5)' && eq([30e3, 125 * 60e3, 3 * 3600e3, 49 * 3600e3, 9 * 86400e3].map(SIG.duration), [SIG.duration(30e3), SIG.duration(125 * 60e3), SIG.duration(3 * 3600e3), SIG.duration(49 * 3600e3), SIG.duration(9 * 86400e3)]) && /^30s$/.test(SIG.duration(30e3)) && /^2\.1h$/.test(SIG.duration(125 * 60e3)) && /^2d 1h$/.test(SIG.duration(49 * 3600e3)) && /^9d$/.test(SIG.duration(9 * 86400e3)),
    [SIG.fmtLocal(Date.UTC(2026, 11, 2, 3, 4), -300), SIG.duration(30e3), SIG.duration(125 * 60e3), SIG.duration(49 * 3600e3), SIG.duration(9 * 86400e3)]);
  check('MS-CANDLE-2 (51): gap guard — older bar dropped, same bar replaced, next bar appended, > 1.5 periods → heal unless a refetch succeeded < 30 s ago',
    eq([MS.barAction(900, 0, 900, null), MS.barAction(900, 900, 900, null), MS.barAction(900, 1800, 900, null), MS.barAction(900, 2250, 900, null), MS.barAction(900, 2251, 900, null), MS.barAction(900, 9000, 900, 29000), MS.barAction(900, 9000, 900, 31000)], ['drop', 'replace', 'append', 'append', 'heal', 'append', 'heal']));
  check('watchlist ?wl= parsing keeps known slugs only, de-duplicated (HUB-signal-structure-23)', eq(SIG.wlParse('["btc","zzz","btc","eth"]', (s) => ['btc', 'eth'].includes(s)), ['btc', 'eth']) && SIG.wlParse('nope', () => true) === null);
  // ---- MS-NUM: number parity with the reference's published snapshots (GAP-structure-2026-12-04.md §Numbers). Inputs =
  // Deribit rows polled within 5 s of each reference snapshot; tolerance covers that timing (OI/IV drift), not formulas.
  const NUM = require(path.join(ROOT, 'server/test/fixtures/hub-market/ms-numbers-2026-12-04.json'));
  for (const [sym, n] of Object.entries(NUM.gex)) {
    const g = MS.gexModel(n.rows.map(([name, oi, iv, under]) => ({ name, oi, iv, under })), { now: n.now }), r = n.ref, bad = [];
    const rel = (a, b, tol) => { if (!(Math.abs(Math.abs(b) - Math.abs(a)) <= tol * Math.abs(a) + 1e-9)) bad.push([a, b]); };
    rel(r.spot, g.spot, 0.001); rel(r.net_gex, g.net_gex, 0.03); rel(r.net_gex_0dte, g.zero_dte_gex, 0.05); rel(r.call_gex, g.call_gex, 0.01); rel(r.put_gex, g.put_gex, 0.01); rel(r.gex_notional, g.gex_notional, 0.01);
    rel(r.vanna, g.vanna, 0.01); rel(r.charm, g.charm, 0.01); rel(r.gamma_flip, g.gamma_flip, 0.001); rel(r.em1, g.em1, 0.005);
    if (r.max_pain !== g.max_pain) bad.push(['maxpain', r.max_pain, g.max_pain]); if (r.atm_iv !== +g.atm_iv.toFixed(4)) bad.push(['atm', r.atm_iv, g.atm_iv]);
    if (r.pc_ratio !== g.pc_ratio || r.pin_risk !== g.pin_risk || r.gex_sig !== g.signal || r.touch_horizon_h !== g.horizon_h || r.nearest_expiry !== g.nearest_label) bad.push(['codes', r.pc_ratio, g.pc_ratio, r.pin_risk, g.pin_risk, r.gex_sig, g.signal, r.touch_horizon_h, g.horizon_h, r.nearest_expiry, g.nearest_label]);
    if (!eq(r.levels.map((l) => l[0]), g.levels.map((l) => l.strike)) || !g.levels.every((l, i) => Math.abs(l.touch_prob - r.levels[i][1]) < 0.02)) bad.push('levels');
    check(`MS-NUM ${sym}: GEX snapshot matches the reference (net/0DTE/call/put/vanna/charm/flip/1σ, max pain, ATM IV, P/C, pin, signal, horizon, levels + touch)`, !bad.length, bad);
  }
  check('MS-NUM signal codes: |net| ≥ 25 % of gross gamma → POS_GEX_PIN / ELEVATED_NEG_GEX (reference: SLV 0.276 → PIN, USO 0.239 → POS, BTC −0.255 → ELEVATED, SPY −0.20 → NEG)',
    MS.gexSignal(36.7, 84.9, -48.2) === 'POS_GEX_PIN' && MS.gexSignal(38.6, 100.1, -61.5) === 'POS_GEX' && MS.gexSignal(-48.9, 71.4, -120.4) === 'ELEVATED_NEG_GEX' && MS.gexSignal(-5.37, 10.59, -15.96) === 'NEG_GEX');
  check('MS-NUM pin risk = max(0, 1 − |spot − max pain| / 1 % of spot) (reference SPY 733.34 vs 735 → 0.77; QQQ 1.5 % away → 0)', MS.pinRisk(733.34, 735) === 0.77 && MS.pinRisk(659.89, 670) === 0);
  check('MS-NUM COT index = round(100·Φ(z)) with the reference z values (BTC 2.56→99, ETH 1.08→86, SOL 1.01→84, SPY 1.56→94, QQQ 1.16→88, SLV −1.79→4, USO 2.16→98)',
    eq([2.56, 1.08, 1.01, 1.56, 1.16, -1.79, 2.16].map((z) => Math.round(100 * MS.ncdf(z))), [99, 86, 84, 94, 88, 4, 98]));
  check('MS-NUM HVL = the net-dollar bucket with the largest buy + sell', MS.hvlOf([{ price: 1, buy: 5, sell: 5 }, { price: 2, buy: 9, sell: 2 }, { price: 3, buy: 1, sell: 1 }]) === 2);
  check('GEX history step: CVD divergence finder returns Bear/H.Bear/Bull/H.Bull classes', (() => { const cvd = [], hi = [], lo = []; for (let i = 0; i < 80; i++) { cvd.push(Math.sin(i / 6) * (i < 40 ? 10 : 6)); hi.push(100 + Math.sin(i / 6) * (i < 40 ? 5 : 7) + 1); lo.push(100 + Math.sin(i / 6) * 5 - 1); } return MS.divergences(cvd, hi, lo).every((d) => ['bear', 'hbear', 'bull', 'hbull'].includes(d.k)); })());
}

// ======================================================================================= deterministic fixtures
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rnd(seed) { let x = seed || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 100000) / 100000; }; }
const BASEPX = { BTC: 60000, ETH: 3000, SOL: 150, HYPE: 30, 'xyz:GOLD': 2400, 'xyz:SILVER': 30, 'xyz:CL': 75, 'xyz:SP500': 5500, 'xyz:XYZ100': 19000, 'xyz:JP225': 38000, 'xyz:EUR': 1.08, BTCUSDT: 60000, ETHUSDT: 3000, SOLUSDT: 150, PAXGUSDT: 2400 };
function pxAt(coin, t) { const b = BASEPX[coin] || 10 + (hash(coin) % 300); const h = hash(coin) % 1000; return b * (1 + 0.06 * Math.sin(t / 86400 / 3.1 + h) + 0.015 * Math.sin(t / 7200 + h / 3) + 0.004 * Math.sin(t / 900 + h)); }
function bar(coin, t, sec) { const o = pxAt(coin, t), c = pxAt(coin, t + sec - 1), r = rnd(hash(coin + t)); const hi = Math.max(o, c) * (1 + r() * 0.003), lo = Math.min(o, c) * (1 - r() * 0.003); return { t, o, h: hi, l: lo, c, v: 50 + r() * 500 }; }
const IVS = { '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '8h': 28800, '12h': 43200, '1d': 86400, '3d': 259200, '1w': 604800, '1M': 2592000 };
function series(coin, iv, startMs, endMs, limit) { const sec = IVS[iv] || 3600; let e = Math.floor(Math.min(endMs, Date.now()) / 1000 / sec) * sec, s = Math.ceil(startMs / 1000 / sec) * sec; if (limit) s = Math.max(s, e - (limit - 1) * sec); const out = []; for (let t = s; t <= e; t += sec) out.push(bar(coin, t, sec)); return out; }
function synthBars(n, sec, base, seed) { const out = []; const now = Math.floor(Date.now() / 1000 / sec) * sec; for (let i = n - 1; i >= 0; i--) { const b = bar('SYN' + seed, now - i * sec, sec); out.push({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v }); } return out; }
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
function synthChain(base, S, now) {
  const out = []; const exps = [1, 2, 9, 30].map((d) => { const x = new Date(now + d * 86400000); return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate(), 8); });
  const step = S > 10000 ? 1000 : S > 1000 ? 50 : 5, pre = base === 'SOL' ? 'SOL_USDC' : base;
  exps.forEach((e, ei) => { const d = new Date(e); const tag = `${d.getUTCDate()}${MON[d.getUTCMonth()]}${String(d.getUTCFullYear()).slice(2)}`;
    for (let k = Math.round(S * 0.6 / step) * step; k <= S * 1.4; k += step) ['C', 'P'].forEach((cp) => { const m = k / S; const oi = Math.round((cp === 'C' ? (m > 1 ? 1500 / m : 300) : (m < 1 ? 1800 * m : 250)) * (1 + (hash(tag + k + cp) % 50) / 100) / (ei + 1)); out.push({ instrument_name: `${pre}-${tag}-${k}-${cp}`, name: `${pre}-${tag}-${k}-${cp}`, open_interest: oi, oi, mark_iv: 50 + Math.abs(m - 1) * 30, iv: 50 + Math.abs(m - 1) * 30, underlying_price: S, size: 1 }); }); });
  return out;
}
const FIX = { funding: 0.00369, retail: 2.45, whale: 2.04, fng: 12 };
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
function binKlines(sym, iv, limit, endTime) { const sec = IVS[iv] || 3600; const end = endTime ? +endTime : Date.now(); return series(sym, iv, end - (limit + 2) * sec * 1000, end, limit).map((b) => [b.t * 1000, String(b.o), String(b.h), String(b.l), String(b.c), String(b.v), b.t * 1000 + sec * 1000 - 1, String(b.v * b.c), 100, String(b.v * 0.52), String(b.v * b.c * 0.52), '0']); }
async function installFixtures(ctx, log) {
  const counts = log.counts = {}; const first = log.first = {}; log.t0 = Date.now();
  const bump = (k) => { counts[k] = (counts[k] || 0) + 1; if (!first[k]) first[k] = Date.now(); };
  log.fail = log.fail || {};
  await ctx.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const req = route.request(), u = new URL(req.url()), host = u.hostname, p = u.pathname, q = Object.fromEntries(u.searchParams);
    if (/turtletrading/i.test(host)) { log.turtle.push(req.url()); return route.abort(); }
    try {
      if (host === 'api.hyperliquid.xyz') {
        const b = JSON.parse(req.postData() || '{}'); bump('hl:' + b.type + (b.req ? ':' + b.req.interval : ''));
        if (b.type === 'candleSnapshot') { const r = b.req; return json(route, series(r.coin, r.interval, r.startTime, r.endTime, 5000).map((x) => ({ t: x.t * 1000, T: x.t * 1000 + IVS[r.interval] * 1000 - 1, s: r.coin, i: r.interval, o: String(x.o), c: String(x.c), h: String(x.h), l: String(x.l), v: String(x.v), n: 10 }))); }
        if (b.type === 'metaAndAssetCtxs') { const names = b.dex === 'xyz' ? ['xyz:GOLD', 'xyz:SILVER', 'xyz:CL', 'xyz:SP500', 'xyz:XYZ100', 'xyz:JP225', 'xyz:EUR', 'xyz:GBP', 'xyz:JPY'] : ['BTC', 'ETH', 'SOL', 'HYPE']; return json(route, [{ universe: names.map((name) => ({ name })) }, names.map((nm) => ({ funding: String(FIX.funding / 8), markPx: String(pxAt(nm, Date.now() / 1000)), midPx: String(pxAt(nm, Date.now() / 1000)), prevDayPx: String(pxAt(nm, Date.now() / 1000 - 86400)), dayNtlVlm: '1000000' }))]); }
        if (b.type === 'l2Book') { const m = pxAt(b.coin, Date.now() / 1000); return json(route, { coin: b.coin, time: Date.now(), levels: [Array.from({ length: 20 }, (_, i) => ({ px: String(m * (1 - 0.0004 * (i + 1))), sz: String(1 + i), n: 1 })), Array.from({ length: 20 }, (_, i) => ({ px: String(m * (1 + 0.0004 * (i + 1))), sz: String(1 + i), n: 1 }))] }); }
        return json(route, []);
      }
      if (/binance\.(com|vision)$/.test(host)) {
        bump('bn:' + p);
        if (/\/klines$/.test(p)) return json(route, binKlines(q.symbol, q.interval, Math.min(+q.limit || 500, 1000), q.endTime));
        if (/ticker\/24hr$/.test(p)) return json(route, ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'ADA', 'LINK', 'AVAX', 'SUI', 'TON', 'LTC', 'USDC', 'PAXG'].map((s, i) => ({ symbol: s + 'USDT', lastPrice: String(pxAt(s + 'USDT', Date.now() / 1000)), openPrice: '1', highPrice: '1', lowPrice: '1', volume: '1', quoteVolume: String(1e9 / (i + 1)) })));
        if (/ticker\/price$/.test(p)) return json(route, ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'PAXG'].map((s) => ({ symbol: s + 'USDT', price: String(pxAt(s + 'USDT', Date.now() / 1000)) })));
        if (/depth$/.test(p)) { const m = pxAt(q.symbol, Date.now() / 1000); return json(route, { lastUpdateId: 1, E: Date.now(), bids: Array.from({ length: 50 }, (_, i) => [String(m * (1 - 0.0003 * (i + 1))), String(1 + (i % 5))]), asks: Array.from({ length: 50 }, (_, i) => [String(m * (1 + 0.0003 * (i + 1))), String(1 + (i % 4))]) }); }
        if (/globalLongShortAccountRatio$/.test(p)) return json(route, [{ symbol: q.symbol, longShortRatio: String(FIX.retail) }]);
        if (/topLongShortPositionRatio$/.test(p)) return json(route, [{ symbol: q.symbol, longShortRatio: String(FIX.whale) }]);
        if (/premiumIndex$/.test(p)) return json(route, { symbol: q.symbol, lastFundingRate: String(FIX.funding) });
        if (/openInterestHist$/.test(p)) { const now = Math.floor(Date.now() / 3600000) * 3600000; return json(route, Array.from({ length: 500 }, (_, i) => { const t = now - (499 - i) * 3600000; return { symbol: q.symbol, sumOpenInterest: '1', sumOpenInterestValue: String(8e9 + 1e9 * Math.sin(i / 20) + i * 4e6), timestamp: t }; })); }
        if (/aggTrades$/.test(p)) return json(route, []);
        return json(route, []);
      }
      if (host === 'api.bybit.com') { bump('bybit:' + p); if (/account-ratio/.test(p)) return json(route, { result: { list: [{ buyRatio: String(FIX.retail / (1 + FIX.retail)), sellRatio: String(1 / (1 + FIX.retail)) }] } }); if (/tickers/.test(p)) return json(route, { result: { list: [{ fundingRate: String(FIX.funding) }] } }); return json(route, {}); }
      if (host === 'www.okx.com') { bump('okx'); return json(route, { data: [{ fundingRate: String(FIX.funding) }] }); }
      if (host === 'api.alternative.me') { bump('fng'); return json(route, { data: [{ value: String(FIX.fng), value_classification: 'Extreme Fear' }] }); }
      if (host === 'www.deribit.com') {
        bump('deribit:' + p.split('/').pop()); const cur = q.currency || (q.index_name || '').split('_')[0].toUpperCase();
        if (log.fail.deribit) return json(route, { error: 'x' }, log.fail.deribit);
        const S = { BTC: pxAt('BTC', Date.now() / 1000), ETH: pxAt('ETH', Date.now() / 1000), USDC: pxAt('SOL', Date.now() / 1000), SOL: pxAt('SOL', Date.now() / 1000) };
        if (/get_book_summary_by_currency/.test(p)) return json(route, { result: synthChain(cur === 'USDC' ? 'SOL' : cur, S[cur], Date.now()) });
        if (/get_index_price/.test(p)) return json(route, { result: { index_price: S[cur] } });
        if (/get_instruments/.test(p)) return json(route, { result: [] });
        return json(route, { result: [] });
      }
      if (host === 'api.exchange.coinbase.com') { bump('coinbase'); const m = pxAt('BTC', Date.now() / 1000); return json(route, { time: new Date().toISOString(), bids: [[String(m * 0.9995), '2']], asks: [[String(m * 1.0005), '2']] }); }
      if (host === 'api.frankfurter.dev') return json(route, { rates: {} });
      bump('other:' + host); return route.fulfill({ status: 404, body: '' });
    } catch (e) { log.errs.push('fixture ' + req.url() + ' ' + e.message); return route.fulfill({ status: 500, body: '' }); }
  });
  // WebSockets: public venues mocked; trades/liquidations/candles pushed on a timer
  await ctx.routeWebSocket(/^wss?:\/\/(?!localhost)/, (ws) => {
    const url = ws.url(); log.ws.push(url); let timer = null; const subs = [];
    if (/turtletrading/.test(url)) { log.turtle.push(url); ws.close(); return; }
    const send = (o) => { try { ws.send(JSON.stringify(o)); } catch (e) { /* closed */ } };
    ws.onMessage((m) => { let o; try { o = JSON.parse(m); } catch (e) { return; } if (o.method === 'subscribe' && o.subscription) subs.push(o.subscription); });
    let k = 0;
    timer = setInterval(() => {
      k++; const now = Date.now();
      if (/fstream\.binance\.com\/(?:market\/)?ws\/(\w+)@aggTrade/.test(url)) { const sym = RegExp.$1.toUpperCase(); const px = pxAt(sym, now / 1000); const usd = k % 3 === 0 ? 6e6 : k % 2 ? 3e5 : 2e4; send({ e: 'aggTrade', s: sym, p: String(px), q: String(usd / px), m: k % 4 === 0, T: now }); }
      if (/fstream\.binance\.com\/(?:market\/)?ws\/(\w+)@forceOrder/.test(url)) { const sym = RegExp.$1.toUpperCase(); const px = pxAt(sym, now / 1000); send({ e: 'forceOrder', o: { s: sym, S: k % 2 ? 'SELL' : 'BUY', ap: String(px), q: String(5e5 / px), z: String(5e5 / px), T: now } }); }
      if (/api\.hyperliquid\.xyz\/ws/.test(url)) subs.forEach((s) => {
        if (s.type === 'candle') { const sec = IVS[s.interval] || 60; const t = Math.floor(now / 1000 / sec) * sec; const b = bar(s.coin, t, sec); send({ channel: 'candle', data: { t: t * 1000, T: t * 1000 + sec * 1000 - 1, s: s.coin, i: s.interval, o: String(b.o), c: String(pxAt(s.coin, now / 1000)), h: String(b.h * 1.001), l: String(b.l), v: String(b.v), n: 5 } }); }
        if (s.type === 'trades') { const px = pxAt(s.coin, now / 1000); send({ channel: 'trades', data: [{ coin: s.coin, side: k % 2 ? 'B' : 'A', px: String(px), sz: String((k % 3 === 0 ? 4e5 : 1.5e4) / px), time: now, hash: 'x', tid: k }] }); }
      });
    }, 400);
    ws.onClose(() => clearInterval(timer));
  });
}

// ======================================================================================= phase 2: browser
async function phaseBrowser() {
  const browser = await chromium.launch({ headless: !process.argv.includes('--headed') });
  const log = { turtle: [], errs: [], ws: [] }; LOGREF = log;
  const newCtx = async (opts = {}, theme = 'dark') => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1440, height: 900 } }, opts));
    await ctx.addInitScript((t) => { try { if (!sessionStorage.getItem('ph-init')) { localStorage.clear(); sessionStorage.setItem('ph-init', '1'); } localStorage.setItem('bc-theme', t); localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) { /* noop */ } }, theme);
    await installFixtures(ctx, log);
    return ctx;
  };
  const watch = (p, tag) => { p.on('pageerror', (e) => log.errs.push(`[${tag}|${log.mark||''}] pageerror: ${e.message} @ ${String(e.stack || '').split('\n').slice(1, 30).map((s) => s.trim().replace(/^at /, '').replace(/https?:\/\/[^/]+/, '')).filter((s, i) => i < 2 || /hub-/.test(s)).slice(0, 6).join(' < ')}`)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource|WebSocket/.test(m.text())) log.errs.push(`[${tag}] console: ${m.text().slice(0, 300)}`); }); };
  const step = async (name, p, fn) => { try { await fn(); } catch (e) { check(`${name}: exception`, false, e.message.split('\n').slice(0, 8).join(' | ')); await p.screenshot({ path: path.join(OUT, `fail-${name}.png`) }).catch(() => {}); } };
  const sigState = (p) => p.evaluate(() => window.BCHubSigTest && window.BCHubSigTest.state());
  const msState = (p) => p.evaluate(() => window.BCHubMsTest && window.BCHubMsTest.state());

  // ------------------------------------------------------------------ Signal asset page
  if (want('sig')) {
    const ctx = await newCtx(); const p = await ctx.newPage(); watch(p, 'sig');
    await p.goto(BASE + '/vi/tools/chart'); await p.waitForSelector('#hub-bar');
    await step('sig', p, async () => {
      await p.click('#hub-bar [data-tab="signal"]');
      await p.waitForFunction(() => { const s = window.BCHubSigTest && window.BCHubSigTest.state(); return s && s.data && s.data.n1h > 100; }, null, { timeout: 30000 });
      let st = await sigState(p);
      check('SIG-HUB-1 (1): bottom tab "Signal" opens the per-asset page of the last symbol (fresh profile: btc), URL ?tab=signal&sig=btc', st.view === 'btc' && /tab=signal/.test(await p.evaluate(() => location.search)) && /sig=btc/.test(await p.evaluate(() => location.search)), await p.evaluate(() => location.search));
      const hl = log.counts;
      check('SIG-DATA-1 (3): boot fetches public Hyperliquid 1h (1 500 bars) + 1d candles; 4h derived; no Turtle host', (hl['hl:candleSnapshot:1h'] || 0) >= 1 && (hl['hl:candleSnapshot:1d'] || 0) >= 1 && st.data.n1h >= 1400 && !log.turtle.length, { hl, n: st.data.n1h });
      const lay = await p.evaluate(() => { const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; }; return { head: r('.sig-head'), wl: r('.sig-wl'), charts: r('.sig-charts'), side: r('.sig-side'), panel: r('.sig-panel'), foot: r('.sig-foot'), rx: r('.sig-rx'), ry: r('.sig-ry'), secs: [...document.querySelectorAll('.sig-side .sig-sec')].map((s) => s.dataset.sec) }; });
      check('SIG-PAGE-1 (2): header 54 px, watchlist 45 px, grid chart | 4 px | sidebar 320 px, 4 px row handle, trade panel 140 px, footer', lay.head.h === 54 && lay.wl.h === 45 && lay.rx.w === 4 && lay.side.w === 320 && lay.ry.h === 4 && Math.abs(lay.panel.h - 140) <= 1 && lay.foot.h >= 51, lay);
      check('SIG-PAGE-1 (2): sidebar has the 7 sections in order', eq(lay.secs, ['mtf', 'whale', 'macro', 'liq', 'pos', 'opt', 'news']), lay.secs);
      const ch = await p.evaluate(() => { const LWC = window.LightweightCharts; const el = document.querySelector('.sig-chart'); return { canvases: el.querySelectorAll('canvas').length, attr: !!document.querySelector('.sig-chart a[href*="tradingview"], .sig-chart #tv-attr-logo'), chip: document.querySelector('[data-k="chip"]').textContent }; });
      const marks = st.data.st.g.length;
      check('SIG-CHART-1/2 (6,7): 1H pane with candles + volume, licence attribution kept, chip "<name> 1H · Trạng thái: <state>"', ch.canvases > 0 && ch.attr && /^Bitcoin 1H · Trạng thái: (TĂNG|GIẢM|ĐI NGANG|TRUNG TÍNH)$/.test(ch.chip.trim()) && marks > 0, ch);
      const vr = await p.evaluate(() => { const c = document.querySelector('.sig-chart'); return c ? c.clientWidth : 0; });
      check('SIG-CHART-1 (6): chart has real width (size watchdog applied the initial 120-bar window)', vr > 400, vr);
      const codes = [st.data.st.rh, st.data.st.rf, st.data.st.rd], z = SIG.gaugeZone(codes), cf = SIG.confluence2(codes);
      const mtf = await p.evaluate(() => ({ cls: document.querySelector('[data-k="mtf"]').className, chips: [...document.querySelectorAll('.sig-chipx')].map((c) => c.textContent).join(' '), needle: document.querySelector('[data-k="needle"]').getAttribute('transform'), on: [...document.querySelectorAll('.sig-arc')].findIndex((a) => a.classList.contains('is-on')), label: document.querySelector('[data-k="mtfL"]').textContent }));
      check('SIG-MTF-1 (12): card class, chips, gauge zone + needle and active arc follow the 1H/4H/1D codes; label from the v2 rule table (confluence2)', mtf.cls.includes('is-' + cf.k) && mtf.chips === SIG.chipsText(codes) && mtf.needle === SIG.needle(z) && mtf.on === z && mtf.label.length > 3, { mtf, codes });
      check('SIG-REGIME-1 (11): chip state matches the 1H regime code', (await p.evaluate(() => document.querySelector('[data-k="chip"] b').className)) === 'is-' + SIG.REGIME_KEY[st.data.st.rh]);
      // live tick over the (mocked) Hyperliquid WebSocket
      await p.waitForFunction(() => window.BCHubSigTest.state().live.lastTick > 0, null, { timeout: 15000 });
      st = await sigState(p);
      const head = await p.evaluate(() => ({ px: document.querySelector('[data-k="px"]').textContent, chg: document.querySelector('[data-k="chg"]').textContent, cls: document.querySelector('[data-k="chg"]').className }));
      const lp = SIG.livePct(st.live.px, st.live.prev);
      check('SIG-CHART-3 / SIG-HEAD-1 (8,9): live price "$…" ≤ 2 decimals and % vs previous daily close from the WebSocket', head.px === SIG.fmtUsdPrice(st.live.px) && head.chg === lp.text && head.cls.includes('is-' + lp.cls), { head, lp });
      await sleep(1200);
      const cd = await p.evaluate(() => { const c = document.querySelector('[data-k="cd"]'); return { hidden: c.hidden, text: c.textContent, top: parseFloat(c.style.top) }; });
      check('SIG-CHART-4 (10): bar-close countdown mm:ss under the last-price label while trades are fresh', !cd.hidden && /^\d\d:\d\d$/.test(cd.text) && cd.top > 0, cd);
      // trade panel
      const open = await p.evaluate(() => [...document.querySelectorAll('[data-pane-b="pos"] td')].map((t) => t.textContent));
      const s0 = st.data.st, mark = +open[2].replace(/[$,]/g, ''), pn = SIG.openPnl(s0.n, s0.ne, mark, s0.g[s0.g.length - 1].x);
      check('SIG-PANEL-2 (14): open signal row: side, entry, price, stop, PnL % and R from 1R = |entry − original stop|, opened (UTC±h), hold', open[0] === (s0.n === 1 ? 'LONG' : 'SHORT') && open[1] === SIG.fmtUsdPrice(s0.ne) && open[3] === SIG.fmtUsdPrice(s0.ns) && open[4] === pn.pctText && open[5] === pn.rText && /\(UTC[+-]\d+(\.\d)?\)$/.test(open[6]) && /^\d/.test(open[7]), { open, pn });
      await p.click('.sig-tab[data-pane="hist"]');
      const h1 = await p.evaluate(() => ({ sel: document.querySelector('.sig-tab[data-pane="hist"]').getAttribute('aria-selected'), rows: document.querySelectorAll('[data-pane-b="hist"] tbody tr').length, more: (document.querySelector('.sig-more-h') || {}).textContent, ph: getComputedStyle(document.querySelector('.sig-asset')).getPropertyValue('--sig-ph') }));
      const nh = s0.g.length - 1;
      check('SIG-PANEL-1/3 (13,15): history tab selected, 5 newest rows, "show more (N−5)"', h1.sel === 'true' && h1.rows === Math.min(5, nh) && (nh <= 5 || h1.more.includes(`(${nh - 5})`)), h1);
      if (nh > 5) {
        await p.click('.sig-more-h'); await sleep(350);
        const h2 = await p.evaluate(() => ({ rows: document.querySelectorAll('[data-pane-b="hist"] tbody tr').length, ph: parseFloat(getComputedStyle(document.querySelector('.sig-asset')).getPropertyValue('--sig-ph')) }));
        await p.click('.sig-more-h'); await sleep(350);
        const h3 = await p.evaluate(() => ({ rows: document.querySelectorAll('[data-pane-b="hist"] tbody tr').length, ph: parseFloat(getComputedStyle(document.querySelector('.sig-asset')).getPropertyValue('--sig-ph')) }));
        check('SIG-PANEL-3 (15): expand shows all rows and raises the panel (≤ 60 % viewport); collapse restores 5 rows + height', h2.rows === nh && h2.ph > 140 && h2.ph <= 900 * 0.6 + 1 && h3.rows === 5 && h3.ph === 140, { h2, h3 });
      }
      const hr = await p.evaluate(() => [...document.querySelectorAll('[data-pane-b="hist"] tbody tr')][0].children[5].textContent);
      const ph0 = SIG.pairHistory(s0.g)[0];
      check('SIG-PANEL-3 (15): newest closed trade PnL % = flip pairing (exit = next signal)', hr === SIG.signed(ph0.pct, 2, '%'), { hr, ph0 });
      await p.click('.sig-tab[data-pane="pos"]');
      // sidebar cards
      await p.waitForFunction(() => window.BCHubSigTest.state().whale.n > 3, null, { timeout: 15000 });
      await sleep(1100);
      const wh = await p.evaluate(() => ({ cnt: document.querySelector('[data-k="wcnt"]').textContent, rows: [...document.querySelectorAll('.sig-wrow')].map((r) => r.textContent), lbl: document.querySelector('[data-k="wthr"]').textContent }));
      check('SIG-WHALE-1 (17): large taker trades from public streams ≥ $250K (default index 4), venue badge, ▲/▼, newest first, max 5', wh.lbl === '≥ $250K' && wh.rows.length >= 1 && wh.rows.length <= 5 && wh.rows.every((r) => /\d\d:\d\d:\d\d(BINANCE|HL|OKX|BYBIT|COINBASE)/.test(r) && /[▲▼]/.test(r)) && / lệnh$/.test(wh.cnt), wh);
      await p.$eval('[data-k="wrange"]', (e) => { e.value = '8'; e.dispatchEvent(new Event('input', { bubbles: true })); });
      const wh8 = await p.evaluate(() => ({ lbl: document.querySelector('[data-k="wthr"]').textContent, stored: localStorage.getItem('bc_hub_signal_whale-thr') }));
      check('SIG-WHALE-1 (17): slider 0..8 → "≥ $5.00M", threshold persisted', wh8.lbl === '≥ $5.00M' && wh8.stored === '8', wh8);
      await p.waitForFunction(() => document.querySelector('[data-k="macro"]').textContent !== '—' && document.querySelector('[data-k="liqR"]').textContent && document.querySelectorAll('[data-k="posKv"] .sig-kvr').length && document.querySelectorAll('[data-k="optKv"] .sig-kvr').length, null, { timeout: 20000 });
      const cards = await p.evaluate(() => ({ macro: document.querySelector('[data-k="macro"]').textContent, liqR: document.querySelector('[data-k="liqR"]').textContent, liqS: document.querySelector('[data-k="liqS"]').textContent, pos: [...document.querySelectorAll('[data-k="posKv"] .sig-kvr')].map((r) => r.textContent), posB: document.querySelector('[data-k="posB"]').textContent, opt: [...document.querySelectorAll('[data-k="optKv"] .sig-kvr')].map((r) => r.textContent), optB: document.querySelector('[data-k="optB"]').textContent, news: document.querySelector('[data-k="news"]').textContent, ink: (() => { const c = document.querySelector('[data-k="liqC"]'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; })() }));
      check('SIG-MACRO-1 (18): macro badge "<state> · tin cậy N%" from our rule-based regime (public inputs, no LLM)', /^(Risk-On|Risk-Off|Neutral)( · tin cậy \d+%)?$/.test(cards.macro), cards.macro);
      check('SIG-LIQ-1 (19): liquidation pressure "↑/↓ r×", summary Σshort/Σlong, canvas drawn', /^[↑↓] (\d+\.\d\d×|∞)$/.test(cards.liqR) && /(Short|Long) nặng hơn — Σshort \$[\d.]+[BMK]? · Σlong \$[\d.]+[BMK]?/.test(cards.liqS) && cards.ink > 200, { r: cards.liqR, s: cards.liqS, ink: cards.ink });
      const expRetail = (FIX.retail + FIX.retail) / 2, verdict = SIG.posLeans({ retail: expRetail, whale: FIX.whale, cot_lean: null, fng: FIX.fng }).verdict;
      check('SIG-POS-1 (20): crowd 2.45 · long, whale 2.04 · long, COT needs server, F&G 12 · class; contrarian verdict', cards.pos[0].includes('2.45 · long') && cards.pos[1].includes('2.04 · long') && cards.pos[2].includes('máy chủ') && cards.pos[3].includes('12 · Extreme Fear') && cards.posB === { long: 'ngược đám đông: LONG', short: 'ngược đám đông: SHORT', neutral: 'trung tính' }[verdict], cards);
      check('SIG-OPT-1 (21): options card from Deribit + own GEX model: Net GEX, flip + above/below, max pain, call resistance, put support; badge = the snapshot signal code (NEG_GEX / POS_GEX / POS_GEX_PIN / ELEVATED_NEG_GEX)', cards.opt.length === 5 && /^Net GEX-?\$/.test(cards.opt[0]) && /Gamma flip[\d,]+ · giá (trên|dưới)/.test(cards.opt[1]) && /^(NEG_GEX|POS_GEX|POS_GEX_PIN|ELEVATED_NEG_GEX)$/.test(cards.optB), cards.opt);
      check('SIG-NEWS-1 (22): related news shows the server-pending state + link to the News tab (RSS needs our server)', /máy chủ/.test(cards.news), cards.news);
      await p.screenshot({ path: path.join(OUT, 'sig-asset-1440-dark.png') });
      // watchlist
      await p.click('[data-act="wladd"]');
      const wl1 = await p.evaluate(() => ({ s: localStorage.getItem('bc_hub_signal_watchlist'), pills: [...document.querySelectorAll('.sig-pill')].map((x) => x.dataset.wl), add: !!document.querySelector('[data-act="wladd"]') }));
      check('SIG-WL-1/2 (23,24): "+ Thêm BTC" stores {order:["btc"]}, pill highlighted, add button hidden', wl1.s === '{"order":["btc"]}' && eq(wl1.pills, ['btc']) && !wl1.add, wl1);
      await p.click('[data-act="wlpick"]'); await p.waitForSelector('.sig-picker');
      const pk = await p.evaluate(() => [...document.querySelectorAll('.sig-pk-tabs button')].map((b) => b.textContent));
      check('SIG-WL-3 (25): picker tabs list only categories with candidates, counts minus already-added (Perp 9 after adding BTC)', pk[0] === 'Perp (9)' && pk.some((t) => /^Phái sinh \(1\)$/.test(t)) && pk.some((t) => /^Spot \(\d+\)$/.test(t)), pk);
      await p.fill('.sig-picker input', 'eth'); await sleep(150);
      const sr = await p.evaluate(() => [...document.querySelectorAll('.sig-pk-cands [data-add]')].map((b) => b.dataset.add));
      check('SIG-WL-3 (25): typing searches all categories by slug/label', sr.includes('eth') && sr.every((s) => /eth/.test(s)), sr);
      await p.keyboard.press('Escape'); await sleep(100);
      check('SIG-WL-3 (25): Esc closes the picker', !(await p.$('.sig-picker')));
      await p.click('[data-act="wlpick"]'); await p.fill('.sig-picker input', 'eth'); await sleep(120); await p.click('.sig-pk-cands [data-add="eth"]');
      await p.waitForFunction(() => window.BCHubSigTest.state().view === 'eth', null, { timeout: 10000 });
      const wl2 = await p.evaluate(() => ({ s: JSON.parse(localStorage.getItem('bc_hub_signal_watchlist')).order, q: location.search }));
      check('SIG-WL-3 (25): clicking a candidate adds it and navigates to it (?sig=eth)', eq(wl2.s, ['btc', 'eth']) && /sig=eth/.test(wl2.q), wl2);
      await p.click('.sig-pill[data-wl="btc"]'); await p.waitForFunction(() => window.BCHubSigTest.state().view === 'btc');
      check('SIG-WL-2 (24): pill click navigates', (await sigState(p)).view === 'btc');
      await p.hover('.sig-pill[data-wl="eth"]'); await p.click('.sig-pill[data-wl="eth"] .sig-pill-x');
      check('SIG-WL-2 (24): desktop × removes the pill', eq(JSON.parse(await p.evaluate(() => localStorage.getItem('bc_hub_signal_watchlist'))).order, ['btc']));
      // resize handles
      const rx = await p.$eval('.sig-rx', (e) => { const b = e.getBoundingClientRect(); return { x: b.x + 2, y: b.y + b.height / 2 }; });
      await p.mouse.move(rx.x, rx.y); await p.mouse.down(); await p.mouse.move(rx.x - 120, rx.y, { steps: 6 }); await p.mouse.up();
      const ry = await p.$eval('.sig-ry', (e) => { const b = e.getBoundingClientRect(); return { x: b.x + 200, y: b.y + 2 }; });
      await p.mouse.move(ry.x, ry.y); await p.mouse.down(); await p.mouse.move(ry.x, ry.y - 80, { steps: 6 }); await p.mouse.up();
      const lay2 = await p.evaluate(() => ({ w: JSON.parse(localStorage.getItem('bc_hub_signal_layout-sidebar-w')), ph: JSON.parse(localStorage.getItem('bc_hub_signal_panel-h-px')), side: Math.round(document.querySelector('.sig-side').getBoundingClientRect().width) }));
      check('SIG-LAYOUT-1 (26): drag sidebar 120 px left → "440", panel 80 px up → "220", saved on mouse-up', lay2.w === '440' && lay2.ph === '220' && lay2.side === 440, lay2);
      // risk modal
      for (const how of ['x', 'bg', 'esc']) {
        await p.click('[data-act="risk"]'); await p.waitForSelector('.sig-modal');
        if (how === 'x') await p.click('.sig-modal header button'); else if (how === 'bg') await p.mouse.click(10, 10); else await p.keyboard.press('Escape');
        await sleep(120);
        check(`SIG-RISK-1 (27): risk note modal opens and closes on ${how}`, !(await p.$('.sig-modal')));
        if (how === 'esc') { const ab = await p.evaluate(() => ({ alert: !!document.querySelector('.sig-root [data-act*="alert"], .sig-root .sig-alert'), ind: !!document.querySelector('.sig-root .sig-indmgr, .sig-root [data-act="indicators"]') }));
          check('SIG-ALERT-1 (33): no alert control on the asset page (alerts live in the hub notification centre); SIG-IND-1/SIG-OVL-1 (31,32) reference-only extras not rebuilt', !ab.alert && !ab.ind, ab); }
      }
      // back to board, then reload keeps the view
      await p.click('[data-act="board"]'); await p.waitForSelector('.sig-board');
      check('SIG-HUB-1 (1): back arrow opens the board (?sig=all)', /sig=all/.test(await p.evaluate(() => location.search)));
      await p.click('.sig-btbl tr[data-row="btc"] td:nth-child(3)'); await p.waitForSelector('.sig-asset');
      // pause/resume
      await p.click('#hub-bar [data-tab="chart"]'); await sleep(600);
      const paused = await p.evaluate(() => [...window.BCHubMarket.sockets].length);
      await p.click('#hub-bar [data-tab="signal"]'); await p.waitForSelector('.sig-asset'); await sleep(800);
      const resumed = await p.evaluate(() => [...window.BCHubMarket.sockets].length);
      check('SIG-KEEP-1 (28): hidden tab closes its public sockets; showing it again reconnects and re-renders', paused === 0 && resumed > 0, { paused, resumed });
      // the hub relays the chosen symbol in the URL: a reload reopens it
      await p.evaluate(() => window.BCHubSigTest.route('sol')); await p.waitForFunction(() => window.BCHubSigTest.state().data && window.BCHubSigTest.state().asset === 'sol', null, { timeout: 20000 });
      await p.reload(); await p.waitForFunction(() => window.BCHubSigTest && window.BCHubSigTest.state().asset === 'sol', null, { timeout: 20000 });
      check('SIG-HUB-1 (1): reload reopens the same symbol (?tab=signal&sig=sol)', true);
      // VN30F1M server stub
      await p.evaluate(() => window.BCHubSigTest.route('vn30f1m')); await sleep(400);
      check('SIG-DATA-1 (3): VN30F1M asset page shows the server-pending state (needs our market-data server)', /máy chủ/.test(await p.evaluate(() => document.querySelector('[data-k="msg"]').textContent)));
    });
    // ---------------------------------------------------------------- board
    if (want('board')) await step('board', p, async () => {
      await p.evaluate(() => window.BCHubSigTest.route('all')); await p.waitForSelector('.sig-board');
      await p.waitForFunction(() => [...document.querySelectorAll('[data-tbl="coin"] tbody tr')].filter((r) => r.querySelector('.sig-sbadge')).length >= 4, null, { timeout: 40000 });
      const b = await p.evaluate(() => ({ secs: [...document.querySelectorAll('.sig-bsec')].map((s) => s.dataset.sec), links: document.querySelectorAll('.sig-blinks button').length, search: !!document.querySelector('.sig-search input'), heads: [...document.querySelectorAll('[data-tbl="coin"] thead th')].length, h: Math.round(document.querySelector('.sig-bhead').getBoundingClientRect().height) }));
      check('BOARD-1 (34): title + 4 header links, risk link, search, 5 sections (perp, VN stocks, spot, US, coming soon)', eq(b.secs, ['coin', 'vn', 'spot', 'us', 'soon']) && b.links === 4 && b.search && b.h >= 57, b);
      check('BOARD-2 (35): perp table has 12 columns (symbol … multi-TF label, sparkline)', b.heads === 12, b.heads);
      await p.click('[data-more="coin"]'); await sleep(200);
      const order = await p.evaluate(() => [...document.querySelectorAll('[data-tbl="coin"] tbody tr')].map((r) => r.dataset.row));
      check('BOARD-2 (35): fixed order BTC, GOLD, WTI, VN30F1M, SP500, ETH, SOL, HYPE, SILVER, US100, JP225; "show more" expands (BOARD-6)', eq(order, ['btc', 'gold', 'wti', 'vn30f1m', 'sp500', 'eth', 'sol', 'hype', 'silver', 'us100', 'jp225']), order);
      check('BOARD-6 (39): expanded state per table in session storage', (await p.evaluate(() => sessionStorage.getItem('bc_hub_signal_expand'))).includes('"coin":true'));
      const btc = await p.evaluate(() => [...document.querySelector('[data-tbl="coin"] tr[data-row="btc"]').children].map((t) => t.textContent.trim()));
      const sb = (await p.evaluate(() => window.BCHubSigTest.state()));
      check('BOARD-2 (35): BTC row: side badge, price ≥1 000 integer, entry/stop, open PnL "% (R)", previous-trade R, ↑↓→— glyphs, label, sparkline', /^(LONG|SHORT|FLAT)$/.test(btc[1]) && /^\d{1,3}(,\d{3})+$/.test(btc[2]) && /^[+-]\d+\.\d\d% \([+-]\d+\.\d\dR\)$/.test(btc[5]) && /^[+-]\d+\.\d\dR$/.test(btc[6]) && ['↑', '↓', '→', '—'].includes(btc[7]) && /^● /.test(btc[10]), btc);
      check('BOARD-3 (36): VN30F1M row is a documented server stub (no fake data)', await p.evaluate(() => /máy chủ/.test(document.querySelector('[data-tbl="coin"] tr[data-row="vn30f1m"] td:nth-child(2) span').title)));
      const spk = await p.evaluate(() => document.querySelector('[data-tbl="coin"] tr[data-row="btc"] polyline').getAttribute('points'));
      check('BOARD-5 (38): sparkline 72×24 polyline, 2 px padding', /^2\.0,[\d.]+ .* 70\.0,[\d.]+$/.test(spk), spk.slice(0, 60));
      const rg0 = await p.evaluate(() => ({ all: [...document.querySelectorAll('[data-range]')].map((s) => s.value), pts: document.querySelector('[data-tbl="coin"] tr[data-row="btc"] polyline').getAttribute('points').split(' ').length }));
      check('BOARD-5 (38): default range 7D like the reference; perp 7D sparkline = 60 hourly points', rg0.all.every((v) => v === '7') && rg0.pts === 60, rg0);
      await p.selectOption('[data-tbl="coin"] [data-range]', '30');
      const rg = await p.evaluate(() => ({ all: [...document.querySelectorAll('[data-range]')].map((s) => s.value), stored: localStorage.getItem('bc_hub_signal_spark-range-v2'), pts: document.querySelector('[data-tbl="coin"] tr[data-row="btc"] polyline').getAttribute('points').split(' ').length }));
      check('BOARD-5 (38): range 7D/30D/1Y synced across tables, persisted, re-renders (30D = 48 four-hour points)', rg.all.every((v) => v === '30') && rg.stored === '"30"' && rg.pts === 48, rg);
      await p.selectOption('[data-tbl="coin"] [data-range]', '7');
      await p.waitForFunction(() => [...document.querySelectorAll('[data-tbl="coin"] tbody tr')].filter((r) => /\d/.test(r.children[2].textContent)).length >= 9, null, { timeout: 60000 }).catch(() => {});
      await p.click('[data-tbl="coin"] th[data-col="2"]'); await sleep(100);
      const asc = await p.evaluate(() => [...document.querySelectorAll('[data-tbl="coin"] tbody tr')].map((r) => r.children[2].textContent.replace(/,/g, '')));
      await p.click('[data-tbl="coin"] th[data-col="2"]'); await sleep(100);
      const desc = await p.evaluate(() => [...document.querySelectorAll('[data-tbl="coin"] tbody tr')].map((r) => r.children[2].textContent.replace(/,/g, '')));
      // prices tick live between the sort and the read, so near-equal neighbours are compared with a 0.2 % tolerance
      const nums = (a) => a.filter((x) => x !== '—').map(Number), mono = (a, dir) => a.every((x, i) => !i || (x - a[i - 1]) * dir >= -Math.abs(x) * 0.002);
      check('BOARD-8 (41): header click sorts ascending then descending, empty cells last; sort kept in session storage', mono(nums(asc), 1) && mono(nums(desc), -1) && nums(asc).length >= 9 && asc[asc.length - 1] === '—' && desc[desc.length - 1] === '—' && /"coin":\{"col":2,"dir":-1\}/.test(await p.evaluate(() => sessionStorage.getItem('bc_hub_signal_sort'))), { asc, desc });
      await p.fill('[data-k="bq"]', 'sol'); await sleep(200);
      const srch = await p.evaluate(() => ({ coin: [...document.querySelectorAll('[data-tbl="coin"] tbody tr')].map((r) => r.dataset.row), spot: [...document.querySelectorAll('[data-tbl="spot"] tbody tr')].map((r) => r.dataset.row), more: [...document.querySelectorAll('.sig-showmore')].every((x) => x.hidden) }));
      check('BOARD-7 (40): search filters every table by symbol/name, hides "show more"', eq(srch.coin, ['sol']) && srch.spot.every((s) => /sol/.test(s)) && srch.more, srch);
      await p.fill('[data-k="bq"]', ''); await sleep(150);
      check('BOARD-7 (40): clearing restores the views', (await p.evaluate(() => document.querySelectorAll('[data-tbl="coin"] tbody tr').length)) === 11);
      await p.waitForFunction(() => [...document.querySelectorAll('[data-tbl="spot"] tbody tr')].filter((r) => r.querySelector('.sig-sbadge')).length >= 3, null, { timeout: 30000 });
      const spot = await p.evaluate(() => ({ rows: [...document.querySelectorAll('[data-tbl="spot"] tbody tr')].map((r) => [...r.children].map((t) => t.textContent.trim())), more: document.querySelector('[data-more="spot"]').textContent }));
      check('BOARD-4 (37): Binance spot table from public tickers (by volume; stablecoins and the perp-table coins BTC/ETH/SOL excluded like the reference), D1/W1 regimes, LONG/FLAT only, 5 rows + show more', spot.rows.length === 5 && spot.rows.every((r) => /^(LONG|FLAT|đang tính…)$/.test(r[1]) && !/USDC/.test(r[0]) && !/^[☆★]?(BTC|ETH|SOL)[A-Z]/.test(r[0])) && /Xem thêm \d+ ↓/.test(spot.more), spot);
      const flat = spot.rows.filter((r) => r[1] === 'FLAT'); check('BOARD-4 (37): FLAT rows hide entry/stop/unrealized', flat.every((r) => r[3] === '—' && r[4] === '—' && r[5] === '—'), flat.slice(0, 2));
      // star toggles the shared watchlist without navigating
      await p.click('[data-tbl="coin"] tr[data-row="gold"] .sig-star');
      const star = await p.evaluate(() => ({ v: document.querySelector('.sig-board') !== null, wl: JSON.parse(localStorage.getItem('bc_hub_signal_watchlist') || '{"order":[]}').order, t: document.querySelector('[data-tbl="coin"] tr[data-row="gold"] .sig-star').textContent }));
      check('BOARD-10 (43): ☆/★ toggles the slug in the shared watchlist, row does not open', star.v && star.wl.includes('gold') && star.t === '★', star);
      // live price cell
      const before = await p.evaluate(() => document.querySelector('[data-tbl="coin"] tr[data-row="btc"] .sig-pxc').textContent);
      await sleep(2500);
      const live = await p.evaluate(() => ({ t: document.querySelector('[data-tbl="coin"] tr[data-row="btc"] .sig-pxc').textContent }));
      check('BOARD-9 (42): perp prices update live over the public WebSocket', /^\d{1,3}(,\d{3})+$/.test(live.t) && log.ws.some((u) => /hyperliquid/.test(u)), { before, live });
      await p.screenshot({ path: path.join(OUT, 'sig-board-1440-dark.png') });
      await p.click('[data-tbl="coin"] tr[data-row="eth"] td:nth-child(3)'); await p.waitForFunction(() => window.BCHubSigTest.state().view === 'eth');
      check('BOARD-11 (44): row click opens the asset page', true);
    });
    await ctx.close();
  }

  // ------------------------------------------------------------------ Market Structure
  if (want('ms')) {
    const ctx = await newCtx(); const p = await ctx.newPage(); watch(p, 'ms');
    await p.goto(BASE + '/vi/tools/chart'); await p.waitForSelector('#hub-bar');
    await step('ms', p, async () => {
      await p.click('#hub-bar [data-tab="structure"]');
      await p.waitForFunction(() => { const s = window.BCHubMsTest && window.BCHubMsTest.state(); return s && s.bars > 100 && s.snap; }, null, { timeout: 40000 });
      let st = await msState(p);
      check('MS-HUB-1 (46): bottom tab "Market Structure" opens BTC 15m by default; settings relayed in the URL (?tab=structure&ms=BTC&mtf=15m)', st.sym === 'BTC' && st.tf === '15m' && /ms=BTC/.test(await p.evaluate(() => location.search)) && /mtf=15m/.test(await p.evaluate(() => location.search)), await p.evaluate(() => location.search));
      const hd = await p.evaluate(() => ({ h: Math.round(document.querySelector('.ms-head').getBoundingClientRect().height), lay: [...document.querySelectorAll('.ms-lay[data-l]')].map((b) => b.dataset.l), liq: !!document.querySelector('.ms-liqbtn'), on: [...document.querySelectorAll('.ms-lay.is-on')].map((b) => b.dataset.l), grid: getComputedStyle(document.querySelector('.ms-main')).gridTemplateColumns }));
      check('MS-UI-1 (47): header = command bar (brand, sym/TF dropdowns, guide, layers fp/cvd/tape | OB spot/perp | Liq ▾), status bar, metric bar', hd.h >= 110 && hd.h <= 160 && eq(hd.lay, ['fp', 'cvd', 'tape', 'book', 'bookp']) && hd.liq, hd);
      check('MS-LAYER-1 (64): defaults: only Big Tape on', eq(hd.on, ['tape']), hd.on);
      check('MS main grid: chart | 270 px | 280 px', /\d+(\.\d+)?px 270px 280px$/.test(hd.grid), hd.grid);
      check('MS-CANDLE-1 (50): 15m loads min(1500, 30-day window 2880) bars from Hyperliquid', st.bars >= 1499 && st.fullN === 2880 && (log.counts['hl:candleSnapshot:15m'] || 0) >= 1, { bars: st.bars, fullN: st.fullN });
      { const f = log.first, keys = ['hl:candleSnapshot:15m', 'deribit:get_book_summary_by_currency', 'bn:/futures/data/globalLongShortAccountRatio'].map((k) => [k, f[k] ? f[k] - log.t0 : null]);
        const ts = keys.map((k) => k[1]).filter((x) => x != null), spread = ts.length ? Math.max(...ts) - Math.min(...ts) : -1;
        const rg = st.range, endOk = rg && rg.to >= st.bars - 1;
        check('MS-BOOT-1 (82): crypto boot = one parallel burst (candles, option snapshot, positioning requested together), then the view is reset to real time', ts.length === 3 && spread < 2500 && endOk, { keys, spread, range: rg, bars: st.bars }); }
      const met = await p.evaluate(() => ({ badges: [...document.querySelectorAll('.ms-metrics .ms-badge')].map((b) => b.textContent), stats: [...document.querySelectorAll('.ms-stat i')].map((i) => i.textContent) }));
      check('MS-GEX-2 (54): metric bar = live flip badge + signal badge "@live" + 13 stats (Spot … Charm)', met.badges.length === 2 && /^[▲▼] (trên|dưới) flip/.test(met.badges[0]) && /^(POS_GEX|NEG_GEX|POS_GEX_PIN|ELEVATED_NEG_GEX) ?@live$/.test(met.badges[1]) && eq(met.stats, ['Spot', 'Net GEX', '0DTE', 'Call GEX', 'Put GEX', 'P/C', 'Flip', 'Max Pain', 'Pin', 'ATM IV', '1σ', 'Vanna', 'Charm']), met);
      check('MS-GEX-3 (55): 12 GEX levels + flip + max pain + ±1σ/±2σ drawn as price lines (+ HVL when the server net-dollar buckets exist; none in this offline run)', st.levels === 18, st.levels);
      const ovl = await p.evaluate(() => { const c = document.querySelector('[data-k="ovl"]'); const d = c.getContext('2d').getImageData(0, 0, Math.min(140, c.width), c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
      check('MS-GEX-3/4 (55,56): left-edge badges + option-gamma VPVR painted on the overlay', ovl > 300, ovl);
      await p.click('[data-tg="showlv"]'); await sleep(200);
      const offLv = await msState(p); await p.click('[data-tg="showlv"]'); await sleep(200);
      await p.click('[data-tg="showvpvr"]'); await sleep(100);
      const vp = await p.evaluate(() => [localStorage.getItem('bc_hub_structure_showlv'), localStorage.getItem('bc_hub_structure_showvpvr')]); await p.click('[data-tg="showvpvr"]');
      check('MS-GEX-3/4 (55,56): "GEX lv" and "Vol" toggles remove/restore lines and persist', offLv.levels === 0 && vp[0] === 'true' && vp[1] === 'false', { off: offLv.levels, vp });
      const gp = await p.evaluate(() => ({ rows: [...document.querySelectorAll('[data-k="gp"] .ms-row span')].map((s) => +s.textContent.replace(/,/g, '')), spot: document.querySelectorAll('[data-k="gp"] .ms-row.is-spot').length, net: document.querySelector('[data-k="gpnet"]').textContent }));
      const spot = await p.evaluate(() => { const s = window.BCHubMsTest.state(); return null; });
      check('MS-GEX-5 (57): GEX profile highest strike on top, one spot row, header "net $x"', gp.rows.length > 5 && eq(gp.rows, gp.rows.slice().sort((a, b) => b - a)) && gp.spot === 1 && /^net -?\$/.test(gp.net), { n: gp.rows.length, spot: gp.spot, net: gp.net, spot2: spot });
      const sk = await p.evaluate(() => ({ head: [...document.querySelectorAll('[data-k="strikes"] th')].map((t) => t.textContent), touch: [...document.querySelectorAll('[data-k="strikes"] tbody tr')].map((r) => +r.lastChild.textContent.replace('%', '')), dist: [...document.querySelectorAll('[data-k="strikes"] tbody tr')].map((r) => r.children[4].textContent), hz: document.querySelector('[data-k="hz"]').textContent }));
      check('MS-GEX-6 (58): strike table sorted by touch % desc, distance "±x.xx%", horizon "~Nh"/"~Nd"', sk.head.length === 6 && eq(sk.touch, sk.touch.slice().sort((a, b) => b - a)) && sk.dist.every((d) => /^[+-]\d+\.\d\d%$/.test(d)) && /^~[\d.]+[hd]$/.test(sk.hz), sk);
      await p.waitForFunction(() => window.BCHubMsTest.state().nd > 0 && window.BCHubMsTest.state().trades > 3, null, { timeout: 15000 });
      await sleep(4300);
      const nd = await p.evaluate(() => ({ rows: document.querySelectorAll('[data-k="nd"] .ms-row').length, upd: document.querySelector('[data-k="ndu"]').textContent, tape: [...document.querySelectorAll('.ms-trow')].map((r) => r.textContent) }));
      check('MS-GEX-7 (59): net dollar buckets from live public trades with "updated HH:mm:ss"', nd.rows >= 1 && /cập nhật \d\d:\d\d:\d\d/.test(nd.upd), nd);
      check('MS-TAPE-1 (69): Big Tape list ≥ $5.0M (BTC default) newest first: dd/MM HH:mm BUY|SELL price $ venue', nd.tape.length >= 1 && nd.tape.every((r) => /^\d\d\/\d\d\d\d:\d\d(BUY|SELL)/.test(r)), nd.tape.slice(0, 2));
      const lb = await p.evaluate(() => document.querySelector('[data-k="lb"]').textContent);
      check('MS-GEX-8 (60): level behaviour: Respect / held / Fakeout / Break shares + test count', /Tôn trọng \d+% · Giữ sau lực lớn \d+% · Phá giả \d+% · Phá vỡ \d+% · \d+ lần test/.test(lb), lb);
      const rgm = await p.evaluate(() => ({ cells: [...document.querySelectorAll('.ms-rcell')].map((c) => ({ v: c.querySelector('strong').textContent, left: c.querySelector('.ms-rbar b').style.left, cls: c.querySelector('strong').className })), verdict: document.querySelector('[data-k="verdict"]').textContent }));
      const v2 = MS.regimeVerdict({ funding: FIX.funding, retail: FIX.retail, whale: FIX.whale, cotLean: null, fng: FIX.fng });
      check('MS-REGIME-1 (78): funding (avg of venues) marker 97 %, retail 82.32 %, whale 75.71 %, F&G 12 %, colours by position; verdict "(net n)"', rgm.cells.length === 5 && rgm.cells[0].left === '97%' && near(parseFloat(rgm.cells[1].left), 82.32, 0.05) && near(parseFloat(rgm.cells[2].left), 75.71, 0.05) && rgm.cells[4].left === '12%' && rgm.cells[0].cls === 'is-green' && rgm.cells[4].cls === 'is-red' && rgm.verdict.endsWith(`(${v2.text})`), rgm);
      await p.waitForTimeout(1200);
      const cd = await p.evaluate(() => { const c = document.querySelector('[data-k="cd"]'); return { h: c.hidden, t: c.textContent }; });
      check('MS-CD-1 (52): countdown badge "m:ss" / "Hh Mm" on the price scale', !cd.h && /^(\d+:\d\d|\d+h \d+m|\d+d \d+h)$/.test(cd.t), cd);
      // dropdowns + TF
      await p.click('[data-dd="tf"] .ms-ddb'); const tfs = await p.evaluate(() => [...document.querySelectorAll('.ms-ddl button')].map((b) => b.dataset.opt));
      const atPt = await p.evaluate(() => { const el = document.elementFromPoint(700, 500); return el ? `${el.tagName}.${el.className}` : null; });
      await p.mouse.click(700, 500); await sleep(150);
      const ddOpen = !!(await p.$('.ms-ddl'));
      { // gap guard in the page: a bar 3 periods ahead is not appended and triggers a refetch; once healed, the next one passes
        const g0 = await msState(p); const lastT = g0.last, h0 = await p.evaluate(() => window.BCHubMsTest.heals());
        await p.evaluate((t) => window.BCHubMsTest.injectBar({ time: t, open: 1, high: 1, low: 1, close: 1, volume: 0 }), lastT + 3 * 900);
        await p.waitForFunction((h) => window.BCHubMsTest.heals() > h, h0, { timeout: 8000 }).catch(() => {}); await sleep(1500);
        const g1 = await msState(p), h1 = await p.evaluate(() => window.BCHubMsTest.heals());
        await p.evaluate((t) => window.BCHubMsTest.injectBar({ time: t, open: 1, high: 1, low: 1, close: 1, volume: 0 }), g1.last + 3 * 900);
        const g2 = await msState(p);
        check('MS-CANDLE-2 (51): live gap bar not appended → full refetch heals; within 30 s after a heal the bar is let through (session gap)', h1 === h0 + 1 && g1.last !== lastT + 2700 && g2.last === g1.last + 2700, { h0, h1, lastT, g1: g1.last, g2: g2.last });
        await p.evaluate(() => window.BCHubMsTest.reset());
      }
      { // request pacing (token bucket 14, +2/s; urgent overdraws; 5xx retry 0.3 s + 0.9 s; 429 waits 10 s, one retry)
        const pace = await p.evaluate(async () => {
          const M = window.BCHubMarket, real = window.fetch, calls = {}; const t0 = performance.now();
          window.fetch = async (u) => { const k = String(u); calls[k] = (calls[k] || []).concat(Math.round(performance.now() - t0)); const n = calls[k].length;
            if (/pace-500/.test(k) && n <= 2) return new Response('x', { status: 500 }); if (/pace-429/.test(k) && n === 1) return new Response('x', { status: 429 });
            return new Response('{"ok":1}', { status: 200, headers: { 'content-type': 'application/json' } }); };
          try {
            await new Promise((r) => setTimeout(r, 7500)); // refill
            const b0 = performance.now();
            const burst = await Promise.all(Array.from({ length: 22 }, (_, i) => M.getJSON('https://pace.invalid/b' + i).then(() => Math.round(performance.now() - b0))));
            const ub0 = performance.now(); await Promise.all(Array.from({ length: 6 }, (_, i) => M.getJSON('https://pace.invalid/u' + i, { urgent: true }))); const urgentMs = Math.round(performance.now() - ub0);
            await new Promise((r) => setTimeout(r, 7500));
            const r5 = performance.now(); await M.getJSON('https://pace.invalid/pace-500', { urgent: true }); const t500 = Math.round(performance.now() - r5);
            const r4 = performance.now(); await M.getJSON('https://pace.invalid/pace-429', { urgent: true }); const t429 = Math.round(performance.now() - r4);
            return { burst, urgentMs, t500, n500: calls['https://pace.invalid/pace-500'].length, t429, n429: calls['https://pace.invalid/pace-429'].length };
          } finally { window.fetch = real; }
        });
        const fastN = pace.burst.filter((x) => x < 250).length, span = Math.max(...pace.burst) - Math.min(...pace.burst);
        check('MS-RL-1 (63): token bucket — ≤ 14 requests at once, the rest paced at ≈ 2/s; urgent calls never wait', fastN >= 8 && fastN <= 14 && span >= 2500 && span <= 8000 && pace.urgentMs < 300, { fastN, span, urgentMs: pace.urgentMs, burst: pace.burst });
        check('MS-RL-1 (63): 5xx retries after 0.3 s and 0.9 s (3 tries); 403/429 waits 10 s before the single retry', pace.n500 === 3 && pace.t500 >= 1150 && pace.t500 < 3000 && pace.n429 === 2 && pace.t429 >= 9900 && pace.t429 < 12500, pace);
      }
      check('MS-TF-1 (49) / MS-UI-1: custom TF list 1m…1d, closes on outside click', eq(tfs, ['1m', '5m', '15m', '30m', '1h', '4h', '1d']) && !ddOpen, { tfs, ddOpen, atPt });
      await p.click('[data-dd="tf"] .ms-ddb'); await p.click('.ms-ddl [data-opt="1h"]');
      await p.waitForFunction(() => window.BCHubMsTest.state().tf === '1h' && window.BCHubMsTest.state().bars >= 700, null, { timeout: 20000 });
      st = await msState(p);
      check('MS-TF-1 / MS-CANDLE-1 (49,50): 1h loads the 30-day window (720 bars); snapshot kept', st.bars >= 719 && st.bars <= 722 && st.fullN === 720 && st.snap && /mtf=1h/.test(await p.evaluate(() => location.search)), { bars: st.bars });
      await p.click('[data-dd="tf"] .ms-ddb'); await p.click('.ms-ddl [data-opt="15m"]');
      await p.waitForFunction(() => window.BCHubMsTest.state().tf === '15m' && window.BCHubMsTest.state().bars >= 1499, null, { timeout: 20000 });
      // lazy history: scroll to the left edge
      await p.evaluate(() => { const ch = document.querySelector('.ms-chart'); return ch; });
      await p.evaluate(() => { const LWC = window.LightweightCharts; });
      await p.keyboard.press('Home').catch(() => {});
      const before = (await msState(p)).bars;
      await p.evaluate(() => { const st = window.BCHubMsTest.state(); });
      const box = await p.$eval('.ms-chart', (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
      for (let i = 0; i < 14; i++) { await p.mouse.move(box.x + 100, box.y + box.h / 2); await p.mouse.down(); await p.mouse.move(box.x + box.w - 120, box.y + box.h / 2, { steps: 4 }); await p.mouse.up(); }
      const panned = (await msState(p)).range.from < 1300;
      await p.evaluate(() => window.BCHubMsTest.scrollTo(5, 125));
      await p.waitForFunction((b) => window.BCHubMsTest.state().bars > b, before, { timeout: 20000 }).catch(() => {});
      const after = (await msState(p)).bars;
      check('MS-CANDLE-1 (50): older chunks load lazily when the left edge nears the loaded start (up to the 30-day window)', panned && after > before && after <= 2880, { panned, before, after });
      await p.click('[data-act="fit"]');
      // layers
      await p.click('.ms-lay[data-l="cvd"]'); await p.waitForFunction(() => window.BCHubMsTest.state().cvd, null, { timeout: 10000 }); await sleep(1500);
      const cvd = await p.evaluate(() => ({ panes: document.querySelectorAll('.ms-chart table tr').length, div: !!document.querySelector('[data-tg="cvddiv"]'), stored: localStorage.getItem('bc_hub_structure_layers') }));
      check('MS-CVD-1/2 (65,66): CVD adds a sub-pane from public taker-buy volume (5-min points re-bucketed), divergence toggle appears', cvd.div && /cvd/.test(cvd.stored) && (log.counts['bn:/api/v3/klines'] || 0) >= 1, cvd);
      await p.click('[data-tg="cvddiv"]'); check('MS-CVD-2 (66): divergence toggle persists (gex_cvddiv analogue)', (await p.evaluate(() => localStorage.getItem('bc_hub_structure_cvddiv'))) === 'false'); await p.click('[data-tg="cvddiv"]');
      await p.click('.ms-lay[data-l="cvd"]');
      await p.click('.ms-lay[data-l="fp"]'); await sleep(4500);
      const fp = await p.evaluate(() => ({ label: document.querySelector('.ms-lay[data-l="fp"]').textContent, lens: [...document.querySelectorAll('.ms-lensb')].map((b) => b.textContent), on: [...document.querySelectorAll('.ms-lensb.is-on')].map((b) => b.textContent) }));
      check('MS-FP-1/2 (67,68): Footprint button "Footprint · live/total" from per-venue stream health; lenses # Imb Stack Profile Void Δ (# on)', /^Footprint · \d\/\d$/.test(fp.label) && eq(fp.lens, ['#', 'Imb', 'Stack', 'Profile', 'Void', 'Δ']) && eq(fp.on, ['#']), fp);
      await p.click('.ms-lensb[data-lens="imb"]'); await sleep(150);
      const imb = await p.evaluate(() => (document.querySelector('[data-k="imblbl"]') || {}).textContent);
      check('MS-TAPE-2 (70): Imb lens shows the imbalance slider, default 20 % of the tape default ("Imb ≥$1.0M")', imb === 'Imb ≥$1.0M', imb);
      await p.click('.ms-lensb[data-lens="delta"]'); await sleep(600);
      check('MS-FP-2 (68): Δ lens adds the delta sub-pane; lenses persisted', (await msState(p)).delta && /delta/.test(await p.evaluate(() => localStorage.getItem('bc_hub_structure_fplens'))));
      await p.click('.ms-lensb[data-lens="delta"]'); await p.click('.ms-lensb[data-lens="imb"]'); await p.click('.ms-lay[data-l="fp"]');
      // tape slider ladder
      const lbls = [];
      for (const i of [13, 22, 27, 40]) { await p.$eval('[data-in="tape"]', (e, v) => { e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); }, i); lbls.push(await p.evaluate(() => document.querySelector('[data-k="tapelbl"]').textContent)); }
      check('MS-TAPE-2 (70): tape slider = money ladder (BTC range 13…47): $200k, $1.5M, $5.0M, $100.0M; stored per symbol', eq(lbls, ['Tape ≥$200k', 'Tape ≥$1.5M', 'Tape ≥$5.0M', 'Tape ≥$100.0M']) && (await p.evaluate(() => localStorage.getItem('bc_hub_structure_tapemin_BTC'))) === '40', lbls);
      await p.$eval('[data-in="tape"]', (e) => { e.value = '27'; e.dispatchEvent(new Event('input', { bubbles: true })); });
      // books
      await p.click('.ms-lay[data-l="book"]'); await p.click('.ms-lay[data-l="bookp"]'); await sleep(3800);
      const bk = await p.evaluate(() => ({ s: window.BCHubMsTest.state().books, t1: document.querySelector('.ms-lay[data-l="book"]').title, t2: document.querySelector('.ms-lay[data-l="bookp"]').title }));
      check('MS-BOOK-1 (71): OB Spot = Binance spot + Coinbase, OB Perp = Binance perp + Hyperliquid, polled every 3 s; tooltip lists fresh venues', bk.s.includes('book') && bk.s.includes('bookp') && /binance_spot/.test(bk.t1) && /coinbase/.test(bk.t1) && /binance_perp/.test(bk.t2) && /hl_perp/.test(bk.t2), bk);
      await p.click('.ms-lay[data-l="book"]'); await p.click('.ms-lay[data-l="bookp"]');
      // liquidity menu
      await p.click('.ms-liqbtn'); await p.waitForSelector('.ms-menu');
      const mn = await p.evaluate(() => ({ w: Math.round(document.querySelector('.ms-menu').getBoundingClientRect().width), rows: [...document.querySelectorAll('.ms-menu [data-ml]')].map((i) => [i.dataset.ml, i.disabled]), lbl: document.querySelector('.ms-menu [data-k="liqlbl"]').textContent, groups: document.querySelectorAll('.ms-menu h5').length }));
      check('MS-LIQ-1 (72): 250 px menu, two groups, Liq Zones / HL Liq (v1 off) / Papertrade (not rebuilt) / Liq Flow + slider "$20k"', mn.w === 250 && mn.groups === 2 && eq(mn.rows, [['liq', false], ['liqr', true], ['liqpaper', true], ['liqb', false]]) && mn.lbl === 'Liq Flow ≥$20k', mn);
      await p.click('.ms-menu [data-ml="liq"]'); await p.click('.ms-menu [data-ml="liqb"]');
      await p.waitForFunction(() => window.BCHubMsTest.state().liqZones, null, { timeout: 15000 });
      const liqBtn = await p.evaluate(() => document.querySelector('.ms-liqbtn').textContent);
      await p.keyboard.press('Escape'); await sleep(100);
      check('MS-LIQ-1/2 (72,73): Liq Zones from public OI history (own model), Liq Flow on, button "Liq · 2 ▾", Esc closes', liqBtn.includes('Liq · 2') && !(await p.$('.ms-menu')) && (log.counts['bn:/futures/data/openInterestHist'] || 0) >= 1, liqBtn);
      await sleep(1500); await p.evaluate(() => { window.BCHubMsTest.reset(); }); await sleep(300); await p.evaluate(() => window.BCHubMsTest.draw());
      const heat = await p.evaluate(() => { const c = document.querySelector('[data-k="ovl"]'); const d = c.getContext('2d').getImageData(Math.round(c.width * 0.3), 0, Math.round(c.width * 0.4), c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
      check('MS-LIQ-2/4 (73,75): liquidation heatmap bands and realized-liquidation bubbles painted', heat > 500, { heat, st: await msState(p) });
      { const s0 = await msState(p); const t = (s0.last - 2700) * 1000 + 5000;
        await p.evaluate((ts) => { const I = window.BCHubMsTest.injectLiq; I({ ts, venue: 'binance', side: 'long', px: 60000, usd: 250000 }); I({ ts: ts + 1000, venue: 'bybit', side: 'short', px: 60010, usd: 50000 }); I({ ts: ts - 900000, venue: 'okx', side: 'short', px: 60100, usd: 400000 }); }, t);
        // closed bars only (the live bar also receives the fixture's liquidation stream)
        const lv = await p.evaluate(() => window.BCHubMsTest.liqvol()); const a = lv.find((x) => x.time === s0.last - 2700), b = lv.find((x) => x.time === s0.last - 3600);
        check('MS-LIQ-5 (76): liquidation volume histogram aggregated to the chart TF across venues, coloured by the dominant side (bottom 18 % of the pane)', a && a.value >= 300000 && b && b.value >= 400000 && a.color !== b.color, { a, b, n: lv.length }); }
      check('MS-LIQ-3 (74) / MS-LIQ-6 (77): HL empirical liquidation columns and the third-party Papertrade layers are shown disabled with a reason (v1 off / not rebuilt), never faked', mn.rows[1][1] === true && mn.rows[2][1] === true, mn.rows);
      await p.screenshot({ path: path.join(OUT, 'ms-btc-liq-1440-dark.png') });
      await p.click('.ms-liqbtn'); await p.click('.ms-menu [data-ml="liq"]'); await p.click('.ms-menu [data-ml="liqb"]'); await p.keyboard.press('Escape');
      // GEX history
      await p.click('[data-tg="showwh"]'); await sleep(300);
      const wh = await p.evaluate(() => ({ box: document.querySelector('[data-k="wh"]').textContent, sel: !!document.querySelector('[data-in="whdays"]') }));
      await p.selectOption('[data-in="whdays"]', '7');
      check('MS-GEX-9 (61): GEX History toggle shows the recorder state + range 24h/3/7/30 days (stored)', wh.sel && /lịch sử GEX|thay đổi/i.test(wh.box) && (await p.evaluate(() => localStorage.getItem('bc_hub_structure_whdays'))) === '7', wh);
      await p.click('[data-tg="showwh"]');
      // guide + focus
      await p.click('[data-act="guide"]'); await p.waitForSelector('.ms-modal');
      const gd = await p.evaluate(() => document.querySelectorAll('.ms-modal-body h3').length); await p.keyboard.press('Escape'); await sleep(100);
      check('MS-GUIDE-1 (80): guide modal with 4 sections, Esc closes', gd === 4 && !(await p.$('.ms-modal')), gd);
      await p.dblclick('.ms-chart', { position: { x: 300, y: 200 } }); await sleep(500);
      const fo = await p.evaluate(() => ({ cls: document.querySelector('.hub-mod[data-mod="structure"]').classList.contains('ms-focus-host'), fs: !!document.fullscreenElement }));
      if (fo.fs) await p.evaluate(() => document.exitFullscreen()); else await p.keyboard.press('Escape');
      await sleep(400);
      const fo2 = await p.evaluate(() => document.querySelector('.hub-mod[data-mod="structure"]').classList.contains('ms-focus-host'));
      check('MS-VIEW-1 (79): double-click toggles focus mode (fullscreen or CSS fallback); Esc / exit leaves it', (fo.cls || fo.fs) && !fo2, { fo, fo2 });
      await p.screenshot({ path: path.join(OUT, 'ms-btc-1440-dark.png') });
      // symbols
      await p.click('[data-dd="sym"] .ms-ddb'); const syms = await p.evaluate(() => [...document.querySelectorAll('.ms-ddl button')].map((b) => b.dataset.opt));
      check('MS-SYM-1 (48): 8 symbols BTC ETH SOL SPY QQQ GLD SLV USO', eq(syms, ['BTC', 'ETH', 'SOL', 'SPY', 'QQQ', 'GLD', 'SLV', 'USO']), syms);
      await p.click('.ms-ddl [data-opt="SPY"]');
      await p.waitForFunction(() => window.BCHubMsTest.state().sym === 'SPY' && window.BCHubMsTest.state().bars > 100, null, { timeout: 30000 });
      const spy = await p.evaluate(() => ({ s: window.BCHubMsTest.state(), banner: document.querySelector('[data-k="banner"]').textContent, axis: { hidden: document.querySelector('[data-k="axis"]').hidden, dis: document.querySelector('[data-k="axis"]').disabled }, tape: document.querySelector('[data-k="tapelbl"]').textContent, bp: !!document.querySelector('.ms-lay[data-l="bookp"]') }));
      check('MS-SYM-1 / MS-AXIS-1 (48,62): SPY uses the Hyperliquid S&P 500 proxy; option chain = documented server stub; axis button shown (disabled without ETF data); tape default $200k; single book', /S&P 500/.test(spy.banner) && !spy.axis.hidden && spy.axis.dis && spy.tape === 'Tape ≥$200k' && !spy.bp && !spy.s.snap, spy);
      await p.click('.ms-liqbtn'); const lm = await p.evaluate(() => ({ liq: document.querySelector('.ms-menu [data-ml="liq"]').disabled, liqr: document.querySelector('.ms-menu [data-ml="liqr"]').disabled, paper: document.querySelector('.ms-menu [data-ml="liqpaper"]').disabled, liqb: document.querySelector('.ms-menu [data-ml="liqb"]').disabled, note: document.querySelector('.ms-menu [data-ml="liq"]').parentNode.textContent })); await p.keyboard.press('Escape');
      check('MS-SYM-1 (48): stocks keep Liq Zones + Liq Flow (Binance/Bybit TradFi perp SPYUSDT), HL Liq / Papertrade off', !lm.liq && !lm.liqb && lm.liqr && lm.paper && /SPYUSDT/.test(lm.note), lm);
      { await p.evaluate(() => window.BCHubMsTest.injectLiq({ ts: Date.now() - 60000, venue: 'binance', side: 'long', px: 5500, usd: 9e6 })); const lv = await p.evaluate(() => window.BCHubMsTest.liqvol());
        check('MS-LIQ-5 (76): no liquidation volume histogram for stocks', lv.length === 0, lv.length); }
      log.fail.deribit = 404;
      await p.click('[data-dd="sym"] .ms-ddb'); await p.click('.ms-ddl [data-opt="ETH"]'); await sleep(4000);
      const eth = await p.evaluate(() => document.querySelector('[data-k="banner"]').textContent);
      log.fail.deribit = 0;
      check('MS-GEX-1 (53): snapshot errors → banner "Không có dữ liệu cho ETH" (404)', /Không có dữ liệu cho ETH/.test(eth), eth);
      // pause / resume
      await p.click('#hub-bar [data-tab="chart"]'); await sleep(600); const ps = await p.evaluate(() => [...window.BCHubMarket.sockets].length);
      await p.click('#hub-bar [data-tab="structure"]'); await p.waitForFunction(() => window.BCHubMsTest.state() && window.BCHubMsTest.state().bars > 100, null, { timeout: 20000 }); await sleep(500);
      const rs = await p.evaluate(() => [...window.BCHubMarket.sockets].length);
      check('MS-TIMERS-1 (81): hidden tab stops sockets/timers; showing it restarts them', ps === 0 && rs > 0, { ps, rs });
    });
    await ctx.close();
  }

  // ------------------------------------------------------------------ phones (390 × 844)
  if (want('mobile')) {
    const ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); const p = await ctx.newPage(); watch(p, 'mobile');
    await step('mobile', p, async () => {
      await p.goto(BASE + '/vi/tools/chart?tab=signal&sig=btc');
      await p.waitForFunction(() => window.BCHubSigTest && window.BCHubSigTest.state().data, null, { timeout: 30000 });
      const m = await p.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { y: Math.round(b.y), h: Math.round(b.height), w: Math.round(b.width) }; }; return { head: r('.sig-head'), wl: r('.sig-wl'), charts: r('.sig-charts'), panel: r('.sig-panel'), side: r('.sig-side'), chg: getComputedStyle(document.querySelector('.sig-chg')).display, rx: getComputedStyle(document.querySelector('.sig-rx')).display, sw: document.documentElement.scrollWidth, host: document.querySelector('.hub-mod[data-mod="signal"]').scrollWidth }; });
      check('SIG-RESP-1 (30): 390 px: header 40, change hidden, chart 44 vh (min 260), then trade panel, then sidebar; handles hidden; no horizontal page scroll', m.head.h === 40 && m.chg === 'none' && Math.abs(m.charts.h - Math.max(260, 844 * 0.44)) <= 2 && m.panel.y > m.charts.y && m.side.y > m.panel.y && m.rx === 'none' && m.sw <= 390, m);
      await p.screenshot({ path: path.join(OUT, 'sig-asset-390-dark.png') });
      await p.evaluate(() => window.BCHubSigTest.route('all')); await p.waitForSelector('.sig-board'); await sleep(1500);
      const bm = await p.evaluate(() => ({ tw: document.querySelector('[data-tbl="coin"]').getBoundingClientRect().width, wrap: document.querySelector('.sig-tw').clientWidth, range: getComputedStyle(document.querySelector('[data-range]')).display, sw: document.documentElement.scrollWidth }));
      check('BOARD-12 (45): 390 px: tables keep their columns and scroll inside their card (≈ 820 px), range selector hidden', bm.tw >= 800 && bm.wrap < 390 && bm.range === 'none' && bm.sw <= 390, bm);
      await p.screenshot({ path: path.join(OUT, 'sig-board-390-dark.png') });
      await p.goto(BASE + '/vi/tools/chart?tab=structure&ms=BTC');
      await p.waitForFunction(() => window.BCHubMsTest && window.BCHubMsTest.state() && window.BCHubMsTest.state().bars > 100 && window.BCHubMsTest.state().snap, null, { timeout: 40000 });
      const mm = await p.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { y: Math.round(b.y), h: Math.round(b.height), w: Math.round(b.width) }; }; const cols = [...document.querySelectorAll('.ms-col')].map((c) => { const b = c.getBoundingClientRect(); return { y: Math.round(b.y), w: Math.round(b.width) }; }); return { head: r('.ms-head'), chart: r('.ms-chartpane'), cols, metricsW: document.querySelector('.ms-metrics').scrollWidth, sep: getComputedStyle(document.querySelector('.ms-sep')).display, sw: document.documentElement.scrollWidth, vh: innerHeight }; });
      check('MS-RESP-1 (83) / MS-V-mobile: 390 px stacks header → chart (82 dvh, min 360) → GEX/regime/tape column → strike/level/net-dollar column; stats row scrolls; separators hidden', mm.chart.y >= mm.head.y + mm.head.h - 1 && Math.abs(mm.chart.h - Math.max(360, mm.vh * 0.82)) <= 3 && mm.cols[0].y > mm.chart.y && mm.cols[1].y > mm.cols[0].y && mm.cols.every((c) => c.w === 390) && mm.metricsW > 390 && mm.sep === 'none' && mm.sw <= 390, mm);
      await p.screenshot({ path: path.join(OUT, 'ms-390-dark.png') });
    });
    await ctx.close();
  }

  // ------------------------------------------------------------------ light theme + English
  if (want('theme')) {
    const ctx = await newCtx({}, 'light'); const p = await ctx.newPage(); watch(p, 'light');
    await step('theme', p, async () => {
      await p.goto(BASE + '/en/tools/chart?tab=signal&sig=btc');
      await p.waitForFunction(() => window.BCHubSigTest && window.BCHubSigTest.state().data, null, { timeout: 30000 }); await sleep(2500);
      const t = await p.evaluate(() => ({ theme: document.documentElement.getAttribute('data-theme'), bg: getComputedStyle(document.querySelector('.sig-root')).backgroundColor, chip: document.querySelector('[data-k="chip"]').textContent, tab: document.querySelector('.sig-tab').textContent, foot: document.querySelector('.sig-foot').textContent }));
      check('SIG-THEME-1 (29) + EN: light tokens applied, English copy (chip "Bitcoin 1H · State:", tabs, footer)', t.theme === 'light' && /rgb\((2[3-5]\d), (2[3-5]\d), (2[2-5]\d)\)/.test(t.bg) && /Bitcoin 1H · State:/.test(t.chip) && /Open signal/.test(t.tab) && /not investment advice/.test(t.foot), t);
      await p.screenshot({ path: path.join(OUT, 'sig-asset-1440-light-en.png') });
      await p.click('[data-act="board"]'); await p.waitForSelector('.sig-board'); await sleep(2500);
      await p.screenshot({ path: path.join(OUT, 'sig-board-1440-light-en.png') });
      await p.click('#hub-bar [data-tab="structure"]');
      await p.waitForFunction(() => window.BCHubMsTest && window.BCHubMsTest.state() && window.BCHubMsTest.state().snap, null, { timeout: 40000 }); await sleep(1500);
      const ms = await p.evaluate(() => ({ badge: document.querySelector('.ms-metrics .ms-badge').textContent, h: document.querySelector('.ms-box h4').textContent }));
      check('MS-THEME-1 (84) + EN: structure tab in light theme with English labels ("above/below flip", "GEX profile")', /^[▲▼] (above|below) flip/.test(ms.badge) && /GEX profile/i.test(ms.h), ms);
      await p.screenshot({ path: path.join(OUT, 'ms-1440-light-en.png') });
      // live theme switch re-reads tokens
      await p.evaluate(() => { document.documentElement.setAttribute('data-theme', 'dark'); }); await sleep(500);
      const dark = await p.evaluate(() => getComputedStyle(document.querySelector('.ms-root')).backgroundColor);
      check('MS-THEME-1 (84): live theme change applies the dark tokens', /rgb\(1[0-2], 1[0-2], 1[0-3]\)/.test(dark), dark);
    });
    await ctx.close();
  }
  check('no request or socket to *.turtletrading.vn (rebuild uses public sources only)', !log.turtle.length, log.turtle.slice(0, 3));
  const errs = log.errs.filter((e) => !/net::ERR|ResizeObserver/.test(e));
  check('no page errors in the hub tabs', !errs.length, errs.slice(0, 6));
  await browser.close();
}

(async () => {
  if (want('node')) phaseNode();
  if (['sig', 'board', 'ms', 'mobile', 'theme'].some(want)) await phaseBrowser();
  const fail = results.filter((r) => !r.pass);
  console.log(`\n${results.length - fail.length}/${results.length} checks pass`);
  fs.writeFileSync(path.join(OUT, 'last.json'), JSON.stringify({ at: new Date().toISOString(), pass: results.length - fail.length, total: results.length, results }, null, 1));
  process.exit(fail.length ? 1 : 0);
})();
