// parity-chart — verifies the BackCom chart (/vi|en/tools/chart) against the Turtle-apps obligation ledgers
// (logged-out #1–#77 and signed-in AUTH-1…AUTH-142).
// Phase 1 (Node): ledger test vectors (docs/research/rea/turtle-apps/test-vectors.json) against chart-core.js +
//   chart-indicators.js, plus transforms (Renko/P&F/Kagi/LB), the 44 layout templates and the drawing-tool catalogue.
// Phase 2 (browser, Playwright): the same vectors inside the page (shipped code), then every tool/feature through the UI.
// Run from devtools/:  node parity-chart.cjs [--only=boot,types,...] [--headed]   (server: node scripts/serve.mjs 4326)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { runVectors } = require('./parity-chart-vectors.cjs');
const { runAuthVectors } = require('./parity-chart-auth.cjs');
const ROOT = path.resolve(__dirname, '..');
const V = require(path.join(ROOT, 'docs/research/rea/turtle-apps/test-vectors.json'));
const CORE = require(path.join(ROOT, 'assets/js/pages/chart-core.js'));
const IND = require(path.join(ROOT, 'assets/js/pages/chart-indicators.js'));
const PINE = require(path.join(ROOT, 'assets/js/pages/chart-pine.js'));
const VA = require(path.join(ROOT, 'docs/research/rea/turtle-apps-auth/test-vectors.json'));
const BASE = `http://localhost:${process.env.PORT || 4326}`;
const OUT = path.join(ROOT, 'docs/research/parity-chart');
fs.mkdirSync(OUT, { recursive: true });
const ONLY = ((process.argv.find((a) => a.startsWith('--only=')) || '').slice(7)).split(',').filter(Boolean);
const results = [];
const check = (name, pass, info) => { results.push({ name, pass: !!pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${!pass && info !== undefined ? '  → ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 400) : ''}`); };
const want = (s) => !ONLY.length || ONLY.includes(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------- phase 1: Node ----------------
function phaseNode() {
  const r = runVectors(CORE, IND, V.vectors, V.fixtures);
  const fails = r.filter((x) => !x.pass && !x.skipped);
  check(`vectors (node): ${r.filter((x) => x.pass).length} chart vectors pass, ${r.filter((x) => x.skipped).length} reader-hub vectors skipped`, !fails.length, fails.slice(0, 5));
  const ra = runAuthVectors(PINE, IND, CORE, VA.vectors);
  const af = ra.filter((x) => !x.pass && !x.skipped); const as = ra.filter((x) => x.skipped);
  const why = {}; as.forEach((x) => { why[x.why] = (why[x.why] || 0) + 1; });
  check(`AUTH vectors (node): ${ra.filter((x) => x.pass).length} pass, ${af.length} fail, ${as.length} out of client scope`, !af.length && ra.filter((x) => x.pass).length >= 52, af.slice(0, 5));
  console.log('      out of client scope:', Object.entries(why).map(([k, n]) => `${n} × ${k}`).join(' | '));
  const bars = V.fixtures.hourly80.bars;
  const box = CORE.boxSize(bars, 'atr');
  const rk = CORE.renko(bars, box); check('transform: renko bricks are box-sized, strictly increasing times', rk.length > 3 && rk.every((b, i) => Math.abs(Math.abs(b.close - b.open) - box) < 1e-9 && (!i || b.time > rk[i - 1].time)), rk.length);
  const pf = CORE.pnf(bars, box, 3); check('transform: point & figure columns alternate X/O with ≥3-box reversals', pf.length > 1 && pf.every((c, i) => !i || c.dir !== pf[i - 1].dir) && pf.slice(1).every((c) => c.boxes >= 3), pf.map((c) => c.dir + ':' + c.boxes).join(' '));
  const kg = CORE.kagi(bars, box); check('transform: kagi turning points with yang/yin state', kg.length > 2 && kg.every((k) => typeof k.yang === 'boolean'), kg.length);
  const lb = CORE.lineBreak(bars, 3); check('transform: 3-line break lines only on new highs/lows of the last 3 lines', lb.length > 3 && lb.every((b, i) => !i || b.time > lb[i - 1].time), lb.length);
  check('layout: 44 templates in ledger order', CORE.TEMPLATES.length === 44 && CORE.TEMPLATES[0] === '1' && CORE.TEMPLATES[43] === '16-8x2');
  const bad = CORE.TEMPLATES.filter((t) => CORE.treeLeaves(CORE.tplTree(t)).length !== CORE.tplCount(t));
  check('layout: every template tree has exactly N leaves', !bad.length, bad);
  const tools = ['cursor', 'hline', 'tline', 'hray', 'arrow', 'path', 'channel', 'linreg', 'infoline', 'crossline', 'arrowup', 'arrowdown', 'callout', 'pricelabel', 'avwap', 'vline', 'rect', 'ellipse', 'range', 'fib', 'fibext', 'fibfan', 'fibtime', 'fibchannel', 'pitchfork', 'schiff', 'modschiff', 'elliott', 'elliottabc', 'xabcd', 'abcd', 'hns', 'triangle', 'gannfan', 'gannbox', 'vprofile', 'text', 'brush', 'long'];
  const src = fs.readFileSync(path.join(ROOT, 'assets/js/pages/chart-drawings.js'), 'utf8');
  const missing = tools.filter((t) => !new RegExp(`\\b${t}: \\{ n:`).test(src));
  check(`drawing catalogue: all ${tools.length} ledger tools (C-DRAW-1) defined`, !missing.length, missing);
  const vc = { channel: 3, pitchfork: 3, schiff: 3, modschiff: 3, fibext: 3, fibchannel: 3, triangle: 3, abcd: 4, elliottabc: 4, xabcd: 5, hns: 5, elliott: 6 };
  const wrong = Object.entries(vc).filter(([t, n]) => !new RegExp(`\\b${t}: \\{ n: ${n}\\b`).test(src));
  check('drawing vertex counts (C-DRAW-2)', !wrong.length, wrong);
  const ids = IND.DEFS.map((d) => d.id);
  const core = ['SMA', 'EMA', 'WMA', 'HMA', 'VWMA', 'MACROSS', 'VWAP', 'BB', 'DONCHIAN', 'KELTNER', 'ENVELOPE', 'ICHIMOKU', 'SUPERTREND', 'PSAR', 'RSI', 'MACD', 'STOCH', 'ATR', 'ADX', 'CCI', 'WILLR', 'MFI', 'OBV', 'ROC', 'MOM', 'AO', 'VOL'];
  const ext = ['LINREG', 'LRCANDLE', 'UTBOT', 'PIVOTHL', 'PIVOTS', 'ZIGZAG', 'FRACTAL', 'SMC', 'VPROFILE', 'TRIX', 'TSI', 'ULT', 'AD', 'HV', 'VORTEX', 'AROON', 'ELDER', 'CHANDELIER', 'ALLIGATOR', 'CMF', 'DELTA', 'VOLPCT', 'COMPRESS', 'HTF'];
  check(`indicator catalogue: ${core.length} core (C-IND-2)`, core.every((x) => ids.includes(x)), core.filter((x) => !ids.includes(x)));
  check(`indicator catalogue: ${ext.length} extended + 12 regime overlays`, ext.every((x) => ids.includes(x)) && IND.DEFS.filter((d) => d.cat === 'regime').length === 12, ext.filter((x) => !ids.includes(x)));
  // every indicator computes on the fixture without throwing and returns aligned arrays
  const badInd = [];
  for (const d of IND.DEFS) { try { const o = d.calc(bars, IND.defaults(d.id), { tfSec: 3600 }); for (const p of d.plots) if (p.t !== 'bg' && o[p.k] && o[p.k].length && o[p.k].length !== bars.length) badInd.push(d.id + ':' + p.k); } catch (e) { badInd.push(d.id + ' ' + e.message); } }
  check('indicators: all compute on the fixture with arrays aligned to bars', !badInd.length, badInd);
  const zz = IND.zigzagCalc(bars, 2, 3).pivots; check('ZigZag: pivots alternate high/low', zz.length > 2 && zz.every((q, i) => !i || q.hi !== zz[i - 1].hi), zz.map((q) => (q.hi ? 'H' : 'L')).join(''));
  const smc = IND.BY_ID.SMC.calc(bars, IND.defaults('SMC')); check('SMC: produces BOS/CHoCH segments + labels', (smc.segs || []).some((s) => s.kind === 'bos' || s.kind === 'choch') && (smc.markers || []).some((m) => /BOS|CHoCH/.test(m.text)), (smc.segs || []).length);
  { const st = { tpl: '2v', cells: [{ sym: 'BTCUSDT', tf: '4h' }], note: 'Phân tích ✓' }; const enc = PINE.chart2Encode(st); check('?chart2 share blob: lz-string URI round-trip, raw JSON accepted, junk rejected (#59)', /^[A-Za-z0-9+$-]+$/.test(enc) && JSON.stringify(PINE.chart2Decode(enc)) === JSON.stringify(st) && PINE.chart2Decode(JSON.stringify(st)).tpl === '2v' && PINE.chart2Decode('xyz') === null && PINE.lzToUri('hello') === 'BYUwNmD2Q', enc); }
  const vp = IND.volumeProfile(bars, 0, bars.length - 1, 24, 70); check('volume profile: POC inside value area, rows sum to total volume', vp && vp.val <= vp.poc && vp.poc <= vp.vah && Math.abs(vp.rows.reduce((s, r) => s + r.vol, 0) - bars.reduce((s, b) => s + b.volume, 0)) < 1e-6, vp && [vp.val, vp.poc, vp.vah]);
}

// ---------------- phase 2: browser ----------------
async function phaseBrowser() {
  const browser = await chromium.launch({ headless: !process.argv.includes('--headed') });
  const errs = [], turtle = [], rl = [];
  const newCtx = async (opts = {}) => {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] }, opts));
    // FAKE_USER=1: the chart is sign-in gated (site-auth.js); local builds answer /api/auth/me with a dummy user
    if (process.env.FAKE_USER) await ctx.route('**/api/auth/me', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data: { user: { id: 1, name: 'Test', email: 'test@example.com' } } }) }));
    await ctx.addInitScript(() => {
      try { if (!sessionStorage.getItem('pc-init')) { localStorage.clear(); sessionStorage.setItem('pc-init', '1'); } localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) { /* noop */ }
      window.__notes = []; window.__beeps = 0;
      function N(title, o) { window.__notes.push({ title, body: o && o.body }); } N.permission = 'granted'; N.requestPermission = () => Promise.resolve('granted'); window.Notification = N;
      const AC = window.AudioContext; if (AC) { const co = AC.prototype.createOscillator; AC.prototype.createOscillator = function () { window.__beeps++; return co.call(this); }; }
    });
    ctx.on('request', (r) => { if (/turtletrading/i.test(r.url())) turtle.push(r.url()); });
    ctx.on('response', (r) => { if (r.status() === 429) rl.push(r.url().slice(0, 90)); });
    return ctx;
  };
  const watch = (p, tag) => {
    p.on('pageerror', (e) => errs.push(`[${tag}] pageerror: ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push(`[${tag}] console: ${m.text()}`); });
  };
  const ctx = await newCtx(); const p = await ctx.newPage(); watch(p, 'desktop');
  const waitPane = (i = null, ms = 30000) => p.waitForFunction((k) => { const ps = k == null ? [BCChart.pane] : [BCChart.panes[k]]; return ps.every((q) => q && q.bars.length > 5 && q.loadedSym && q.el.querySelector('.ch-state').hidden); }, i, { timeout: ms });
  const waitAll = (ms = 60000) => p.waitForFunction(() => BCChart.panes.filter(Boolean).every((q) => q.bars.length > 5 && q.loadedSym && q.el.querySelector('.ch-state').hidden), null, { timeout: ms });
  const S = () => p.evaluate(() => ({ sym: BCChart.layout.sym, tf: BCChart.layout.tf, type: BCChart.layout.type, bars: BCChart.bars.length, draws: BCChart.drawings.list.length }));
  const chartBox = async () => p.evaluate(() => { const r = BCChart.pane.chartEl.getBoundingClientRect(); const ts = BCChart.chart.timeScale(); return { x: r.left, y: r.top, w: ts.width(), h: BCChart.chart.panes()[0].getHeight() }; });
  const step = async (name, fn) => { if (!want(name)) return; try { await fn(); } catch (e) { check(`${name}: exception`, false, e.message.split('\n').slice(0, 14).join(' | ')); await p.screenshot({ path: path.join(OUT, `fail-${name}.png`) }).catch(() => {}); } };

  await p.goto(BASE + '/vi/tools/chart?sym=XAUUSD&tf=1m');
  await waitPane();

  await step('boot', async () => {
    const st = await S();
    check('boot: deep link ?sym=XAUUSD&tf=1m applied (C-URL-1)', st.sym === 'XAUUSD' && st.tf === '1m', st);
    check('boot: one-shot sym/tf removed from the URL via replaceState', !/sym=|tf=/.test(await p.evaluate(() => location.search)), await p.evaluate(() => location.search));
    check('boot: lightweight-charts 5.2.0 engine + attribution logo', await p.evaluate(() => LightweightCharts.version() === '5.2.0' && !!document.querySelector('#tv-attr-logo, a[href*="tradingview"]')));
    check('boot: favourite TF pills 5m 15m 1h 4h 1D 1W and "1m ▾" shown for a non-favourite TF (C-TF-1)', await p.evaluate(() => [...document.querySelectorAll('#ch-tfs .ch-pill')].map((b) => b.dataset.tf).join() === '5m,15m,1h,4h,1d,1w' && document.getElementById('ch-tf-cur').textContent === '1m'));
    const vec = await p.evaluate(([src, vectors, fixtures]) => { const runVectors = new Function('return ' + src)(); return runVectors(BCChartCore, BCIndicators, vectors, fixtures); }, [runVectors.toString(), V.vectors, V.fixtures]);
    const bad = vec.filter((x) => !x.pass && !x.skipped);
    check(`vectors (in page, shipped code): ${vec.filter((x) => x.pass).length} pass`, !bad.length, bad.slice(0, 3));
    const av = await p.evaluate(([src, vectors]) => { const run = new Function('return ' + src)(); return run(BCPine, BCIndicators, BCChartCore, vectors); }, [runAuthVectors.toString(), VA.vectors]);
    const abad = av.filter((x) => !x.pass && !x.skipped);
    check(`AUTH vectors (in page, shipped code): ${av.filter((x) => x.pass).length} pass, ${av.filter((x) => x.skipped).length} out of client scope`, !abad.length && av.filter((x) => x.pass).length >= 52, abad.slice(0, 3));
    check('persistence: state saved under one namespaced key bc_chart_v1 (C-PERS-1)', await p.evaluate(() => new Promise((r) => setTimeout(() => { const s = JSON.parse(localStorage.getItem('bc_chart_v1') || '{}'); r(Array.isArray(s.cells) && s.cells.length === 16 && !!s.favTfs && Array.isArray(s.watchlists)); }, 400))));
  });

  await step('types', async () => {
    const types = ['candles', 'ha', 'hollow', 'bars', 'line', 'area', 'baseline', 'renko', 'pnf', 'kagi', 'linebreak'];
    for (const t of types) {
      await p.click('[data-dd="type"]'); await p.click(`#ch-menu-type [data-type="${t}"]`); await sleep(150);
      const r = await p.evaluate(() => { const q = BCChart.pane; return { type: q.cell.type, n: q.disp.length, series: q.series && q.series.seriesType(), d0: q.disp[0], strictly: q.disp.every((b, i) => !i || b.time > q.disp[i - 1].time) }; });
      const extra = t === 'pnf' ? r.d0 && (r.d0.dir === 1 || r.d0.dir === -1) : t === 'renko' ? r.d0 && Math.abs(r.d0.close - r.d0.open) > 0 : t === 'kagi' ? r.series === 'Line' : true;
      check(`chart type ${t} renders (${r.n} ${['renko', 'pnf', 'kagi', 'linebreak'].includes(t) ? 'bricks/columns' : 'bars'}, ${r.series})`, r.type === t && r.n > 0 && r.strictly && extra, r);
      if (['renko', 'pnf', 'kagi', 'linebreak'].includes(t)) await p.screenshot({ path: path.join(OUT, `type-${t}.png`) });
    }
    await p.evaluate(() => BCChart.setType('ha'));
    const ha = await p.evaluate(() => { const q = BCChart.pane; const h = BCIndicators.heikinAshi(q.bars); return Math.abs(h[h.length - 1].close - q.disp[q.disp.length - 1].close) < 1e-9; });
    check('Heikin Ashi uses the ledger formula (C-CHART-3)', ha);
    await p.evaluate(() => { const c = BCChart.pane.cell; c.s.boxMode = 'pct'; c.s.boxValue = 0.1; }); await p.evaluate(() => BCChart.setType('renko'));
    check('Renko box size modes (ATR / % / fixed)', await p.evaluate(() => { const q = BCChart.pane; const last = q.bars[q.bars.length - 1].close; const b = q.disp[q.disp.length - 1]; return q.disp.length > 3 && Math.abs(Math.abs(b.close - b.open) - last * 0.001) < last * 1e-9; }));
    await p.evaluate(() => { BCChart.pane.cell.s.boxMode = 'atr'; BCChart.setType('renko'); });
    await sleep(1300); const cdR = await p.evaluate(() => BCChart.pane.el.querySelector('.ch-countdown').hidden);
    await p.evaluate(() => BCChart.setType('candles')); await sleep(1300);
    const cdC = await p.evaluate(() => ({ hidden: BCChart.pane.el.querySelector('.ch-countdown').hidden, text: BCChart.pane.el.querySelector('.ch-countdown').textContent }));
    const fxOpenNow = await p.evaluate(() => BCPine.fxOpen(Date.now() / 1000));
    check('bar-close countdown (m:ss) on time charts while the session is open, hidden on non-time charts (C-CHART-6)', cdR && (fxOpenNow ? !cdC.hidden && /^\d+:\d\d$/.test(cdC.text) : cdC.hidden), { cdR, cdC, fxOpenNow });
  });

  await step('timeframes', async () => {
    await p.click('#ch-tfs [data-tf="15m"]'); await waitPane();
    check('TF pill click → 15m', (await S()).tf === '15m');
    await p.keyboard.press('ArrowRight'); await waitPane(); check('→ key: next favourite TF (15m → 1h) (C-KEY-1)', (await S()).tf === '1h', await S());
    await p.keyboard.press('ArrowLeft'); await waitPane(); check('← key: previous favourite TF', (await S()).tf === '15m');
    await p.click('[data-dd="tf"]');
    check('▾ menu grouped Minutes/Hours/Days/Weeks/Months with ★ pins', await p.evaluate(() => document.querySelectorAll('#ch-menu-tf .ch-mh').length === 5 && document.querySelectorAll('#ch-menu-tf [data-fav]').length >= 15));
    await p.fill('#ch-tf-n', '7'); await p.selectOption('#ch-tf-u', 'h'); await p.click('#ch-tf-add button[type=submit]'); await waitPane();
    // session symbols (XAUUSD) restart the 7h grid at 17:00 NY like TradingView; crypto stays on the UTC grid
    const r = await p.evaluate(() => ({ tf: BCChart.layout.tf, aligned: BCChart.bars.slice(-50).every((b) => b.time === BCChartCore.sessionBucket(b.time, '7h', BCChartData.sessionOf(BCChart.pane.sym))), fav: BCChart.state.favTfs.includes('7h'), custom: BCChart.state.customTfs.includes('7h') }));
    check('custom TF "7h" added, pinned and aggregated from 1h bars on 7h buckets (C-TF-3/C-TF-7)', r.tf === '7h' && r.aligned && r.fav && r.custom, r);
    await p.keyboard.press('Escape');
    await p.keyboard.type('4h'); await p.keyboard.press('Enter'); await waitPane();
    check('typed timeframe "4h" + Enter', (await S()).tf === '4h');
    await p.evaluate(() => BCChartData.loadUniverse().then(() => BCChart.setSymbol('FUT:CC'))); await waitPane(); // relay symbol with daily bars only
    check('TF gate: daily-only symbol (FUT:CC) falls back to 1D, intraday pills disabled (C-TF-5)', await p.evaluate(() => BCChart.layout.tf === '1d' && document.querySelector('#ch-tfs [data-tf="1h"]').disabled));
    await p.evaluate(() => BCChart.setSymbol('BTCUSDT')); await waitPane();
    check('wanted TF restored when switching back to a 24/7 symbol', (await S()).tf === '4h', await S());
  });

  await step('indicators', async () => {
    await p.evaluate(() => { BCChart.setSymbol('BTCUSDT'); BCChart.setTf('1h'); }); await waitPane();
    await p.keyboard.press('/'); await p.fill('#ch-iq', 'rsi'); await sleep(100);
    check('indicator search "rsi" finds RSI and the Hurst regime entry (C-IND-1)', await p.evaluate(() => !!document.querySelector('[data-add="RSI"]') && !!document.querySelector('[data-add="RG_HURST"]')));
    await p.click('[data-add="RSI"]'); await sleep(300);
    check('RSI added in its own pane with legend RSI(14,9,45) and 70/50/30 levels', await p.evaluate(() => { const q = BCChart.pane; const rt = [...q.ind.values()].find((x) => x.inst.id === 'RSI'); return rt && rt.pane > 0 && rt.lines.length === 3 && [...document.querySelectorAll('.ch-lname')].some((e) => e.textContent === 'RSI(14,9,45)'); }));
    const all = await p.evaluate(() => {
      const q = BCChart.pane; const errs = [];
      for (const d of BCIndicators.DEFS) { try { q.addIndicator(d.id); } catch (e) { errs.push(d.id + ': ' + e.message); } }
      const bad = [...q.ind.values()].filter((rt) => rt.vis && (!rt.out || (rt.def.plots.some((pl) => pl.t !== 'bg' && (!pl.when || pl.when(rt.inst.params))) && !Object.keys(rt.series).length && rt.own))).map((rt) => rt.def.id);
      return { n: q.cell.inds.length, panes: q.chart.panes().length, errs, bad };
    });
    check(`all ${await p.evaluate(() => BCIndicators.DEFS.length)} indicators render together (${all.panes} panes)`, !all.errs.length && !all.bad.length && all.n > 60, all);
    await p.screenshot({ path: path.join(OUT, 'indicators-all.png') });
    const sm = await p.evaluate(() => { const rt = [...BCChart.pane.ind.values()].find((x) => x.inst.id === 'SMC'); return rt && rt.out && (rt.out.segs || []).filter((s) => s.kind === 'bos' || s.kind === 'choch').length; });
    check('SMC draws BOS/CHoCH on live data', sm > 0, sm);
    await p.evaluate(() => { const q = BCChart.pane; q.cell.inds = q.cell.inds.filter((x) => ['VOL', 'RSI'].includes(x.id)); q.rebuildIndicators(); });
    // settings modal via the legend gear
    await p.evaluate(() => { const row = [...document.querySelectorAll('.ch-lrow')].find((r) => r.querySelector('.ch-lname').textContent.startsWith('RSI')); row.querySelector('[data-la=set]').click(); });
    await p.fill('#ip-length', '21'); await p.click('[data-tab=st]'); await p.click('[data-tab=vi]');
    await p.uncheck('[data-von="HOURS"]'); await p.click('#ch-isf button[type=submit]'); await sleep(300);
    const v = await p.evaluate(() => { const inst = BCChart.pane.cell.inds.find((x) => x.id === 'RSI'); const rt = BCChart.pane.ind.get(inst.uid); return { len: inst.params.length, tfVis: inst.tfVis, vis: rt.vis, def: BCChart.state.indDefaults.RSI && BCChart.state.indDefaults.RSI.length }; });
    check('indicator settings: Inputs applied, Visibility hides it on hour TFs, last-used params become defaults (C-IND-5/6)', v.len === 21 && v.tfVis && v.tfVis.HOURS && v.vis === false && v.def === 21, v);
    await p.evaluate(() => { const inst = BCChart.pane.cell.inds.find((x) => x.id === 'RSI'); delete inst.tfVis; BCChart.pane.rebuildIndicators(); });
    await p.keyboard.press('Shift+I'); check('Shift+I hides indicators', await p.evaluate(() => BCChart.pane.cell.indsHidden === true));
    await p.keyboard.press('Shift+I');
  });

  await step('drawings', async () => {
    await p.evaluate(() => { BCChart.setSymbol('XAUUSD'); BCChart.setTf('1h'); BCChart.drawings.load([]); }); await waitPane();
    await p.evaluate(() => { const q = BCChart.pane; q.cell.inds = q.cell.inds.filter((x) => x.id === 'VOL'); q.rebuildIndicators(); });
    await p.evaluate(() => BCChart.drawings.load([]));
    const b = await chartBox();
    const P = [[0.25, 0.42], [0.38, 0.30], [0.50, 0.52], [0.62, 0.36], [0.72, 0.56], [0.82, 0.33]].map(([fx, fy]) => [b.x + b.w * fx, b.y + b.h * fy]);
    const NP = { tline: 2, ray: 2, extline: 2, hray: 1, hline: 1, vline: 1, crossline: 1, arrow: 2, infoline: 2, channel: 3, linreg: 2, avwap: 1, path: 4, rect: 2, ellipse: 2, triangle: 3, range: 2, arrowup: 1, arrowdown: 1, fib: 2, fibext: 3, fibfan: 2, fibtime: 2, fibchannel: 3, pitchfork: 3, schiff: 3, modschiff: 3, insidefork: 3, gannfan: 2, gannbox: 2, xabcd: 5, abcd: 4, hns: 5, elliott: 6, elliottabc: 4, text: 1, callout: 2, pricelabel: 1, vprofile: 2, long: 2, short: 2 };
    const AS = { schiff: 'pitchfork', modschiff: 'pitchfork', insidefork: 'pitchfork' };
    const failed = [];
    for (const [tool, n] of Object.entries(NP)) {
      const before = (await S()).draws;
      await p.evaluate((t) => BCChart.pickTool(t), tool);
      for (let k = 0; k < n; k++) { await p.mouse.click(P[k][0], P[k][1]); await sleep(40); }
      if (tool === 'path') await p.keyboard.press('Enter');
      if (tool === 'text' || tool === 'callout') { await p.waitForSelector('#ch-pt'); await p.fill('#ch-pt', 'Vùng cản ' + tool); await p.keyboard.press('Enter'); }
      await sleep(60);
      const r = await p.evaluate(() => { const l = BCChart.drawings.list; const d = l[l.length - 1]; return { n: l.length, type: d && d.type, pts: d && d.pts.length, variant: d && d.style.variant, tool: BCChart.drawings.tool }; });
      const ok = r.n === before + 1 && r.type === (AS[tool] || tool) && r.tool === 'cursor' && (!AS[tool] || r.variant === { schiff: 'schiff', modschiff: 'modschiff', insidefork: 'inside' }[tool]);
      if (!ok) failed.push({ tool, r });
    }
    check(`drawing tools: ${Object.keys(NP).length} tools created through the UI with the right vertex counts (C-DRAW-1/2)`, !failed.length, failed);
    await p.screenshot({ path: path.join(OUT, 'drawings-all.png') });
    // brush (freehand drag)
    let before = (await S()).draws;
    await p.evaluate(() => BCChart.pickTool('brush')); await p.mouse.move(P[0][0], P[0][1]); await p.mouse.down();
    for (let k = 1; k <= 12; k++) await p.mouse.move(P[0][0] + k * 14, P[0][1] + Math.sin(k) * 30, { steps: 2 });
    await p.mouse.up(); await sleep(60);
    check('brush: freehand stroke while dragging', await p.evaluate((n) => BCChart.drawings.list.length === n + 1 && BCChart.drawings.list[n].type === 'brush' && BCChart.drawings.list[n].pts.length > 5, before));
    // measure (Shift+drag) is transient
    before = (await S()).draws;
    await p.keyboard.down('Shift'); await p.mouse.move(P[1][0], P[1][1]); await p.mouse.down(); await p.mouse.move(P[3][0], P[3][1], { steps: 6 }); await p.mouse.up(); await p.keyboard.up('Shift');
    check('measure: Shift+drag shows Δprice/%/bars/duration and is not persisted (C-DRAW-7)', await p.evaluate((n) => !!BCChart.drawings.measuring && BCChart.drawings.list.length === n, before));
    await p.keyboard.press('Escape');
    // isolate a fresh horizontal line for select / drag / delete / undo / redo / copy-paste / lock / edit
    await p.evaluate(() => BCChart.drawings.load([]));
    await p.evaluate(() => BCChart.pickTool('hline')); await p.mouse.click(P[2][0], P[2][1]);
    const p0 = await p.evaluate(() => BCChart.drawings.list[0].pts[0].p);
    await p.mouse.click(P[0][0], P[2][1]); await sleep(50);
    check('select: click on a drawing selects it and shows the style toolbar (C-DRAW-3)', await p.evaluate(() => !!BCChart.drawings.selected && !document.querySelector('.ch-dtb').hidden));
    await p.mouse.move(P[0][0], P[2][1]); await p.mouse.down(); await p.mouse.move(P[0][0], P[2][1] - 60, { steps: 6 }); await p.mouse.up();
    const p1 = await p.evaluate(() => BCChart.drawings.list[0].pts[0].p);
    check('drag: moving a drawing changes its price', p1 > p0, [p0, p1]);
    await p.keyboard.press('Control+c'); await p.keyboard.press('Control+v');
    check('Ctrl+C / Ctrl+V copies and pastes the drawing', (await S()).draws === 2);
    await p.keyboard.press('Delete'); check('Delete removes the selected drawing', (await S()).draws === 1);
    await p.keyboard.press('Control+z'); check('Ctrl+Z undoes the delete (C-UNDO-1)', (await S()).draws === 2);
    await p.keyboard.press('Control+y'); check('Ctrl+Y redoes it', (await S()).draws === 1);
    await p.evaluate(() => { const d = BCChart.drawings.list[0]; BCChart.drawings.select(d); });
    await p.mouse.dblclick(P[0][0], (await p.evaluate(() => { const d = BCChart.drawings.list[0]; const c = BCChart.drawings.coordOf(d.pts[0].t, d.pts[0].p); return c.y + BCChart.pane.chartEl.getBoundingClientRect().top; })));
    await p.waitForSelector('#ch-def'); await p.selectOption('#de-w', '4'); await p.fill('#de-t', 'Kháng cự'); await p.check('#de-lock'); await p.click('#ch-def button[type=submit]');
    const ed = await p.evaluate(() => { const d = BCChart.drawings.list[0]; return { w: d.style.width, text: d.text, locked: d.locked }; });
    check('double-click opens the edit modal: width, text, lock applied', ed.w === 4 && ed.text === 'Kháng cự' && ed.locked, ed);
    await p.evaluate(() => BCChart.drawings.select(BCChart.drawings.list[0])); await p.keyboard.press('Delete');
    check('locked drawing cannot be deleted (toast)', (await S()).draws === 1 && await p.evaluate(() => /khóa|locked/i.test(document.getElementById('ch-toast').textContent)));
    // pitchfork variants via the edit modal
    await p.evaluate(() => BCChart.drawings.load([]));
    await p.evaluate(() => BCChart.pickTool('pitchfork')); for (let k = 0; k < 3; k++) await p.mouse.click(P[k][0], P[k][1]);
    await p.mouse.dblclick(P[0][0], P[0][1]); await p.waitForSelector('#de-v');
    for (const v of ['schiff', 'modschiff', 'inside', 'andrews']) { await p.selectOption('#de-v', v); }
    await p.selectOption('#de-v', 'modschiff'); await p.click('#ch-def button[type=submit]');
    check('pitchfork variants Andrews / Schiff / Modified Schiff / Inside switchable in edit', await p.evaluate(() => BCChart.drawings.list[0].style.variant === 'modschiff'));
    // context menu
    await p.mouse.click(P[1][0], P[1][1], { button: 'right' });
    check('right-click opens the drawing context menu', await p.evaluate(() => !document.getElementById('ch-ctx').hidden && document.querySelectorAll('#ch-ctx [data-c]').length >= 5));
    await p.keyboard.press('Escape');
    // persistence per symbol + magnet
    await p.evaluate(() => { BCChart.setSymbol('EURUSD'); }); await waitPane(); const e = (await S()).draws;
    await p.evaluate(() => { BCChart.setSymbol('XAUUSD'); }); await waitPane();
    check('drawings persist per symbol and reload on switch (C-DRAW-6)', e === 0 && (await S()).draws === 1);
    await p.click('#ch-tools [data-act="magnet"]');
    const snapped = await p.evaluate(() => { const q = BCChart.pane; const k = q.bars.length - 5; const bar = q.bars[k]; const c = q.drawings.coordOf(bar.time, bar.high); const r = q.chartEl.getBoundingClientRect(); return { x: c.x + r.left, y: c.y + r.top - 6, high: bar.high }; }); // 6 px ABOVE the high: no O/L/C can be nearer (below it, a live close within 6 px wins, which is correct nearest-value snapping)
    await p.evaluate(() => BCChart.pickTool('hline')); await p.mouse.click(snapped.x, snapped.y);
    check('magnet snaps to the bar O/H/L/C (C-DRAW-2)', await p.evaluate((h) => { const l = BCChart.drawings.list; return Math.abs(l[l.length - 1].pts[0].p - h) < 1e-9; }, snapped.high));
    await p.click('#ch-tools [data-act="magnet"]');
    await p.keyboard.press('Shift+D'); check('Shift+D hides drawings', await p.evaluate(() => BCChart.drawings.hidden === true)); await p.keyboard.press('Shift+D');
    // floating favourites bar
    check('floating favourite tools bar with the 8 default tools (C-DRAW-9)', await p.evaluate(() => [...document.querySelectorAll('#ch-favbar .ch-fav-tools [data-tool]')].map((x) => x.dataset.tool).join() === 'cursor,tline,rect,channel,fib,path,text,long'));
    await p.click('#ch-favbar [data-tool="rect"]'); check('favourites bar arms its tool', await p.evaluate(() => BCChart.drawings.tool === 'rect')); await p.keyboard.press('Escape');
    // rail flyout picks a grouped tool and the group shows the last-used glyph
    await p.click('#ch-tools [data-fly="fib"]'); await p.click('#ch-fly [data-pick="fibfan"]');
    check('rail flyout arms a grouped tool and remembers it as the group glyph', await p.evaluate(() => BCChart.drawings.tool === 'fibfan' && document.querySelector('#ch-tools [data-g="fib"]').dataset.tool === 'fibfan'));
    await p.keyboard.press('Escape');
  });

  await step('alerts', async () => {
    await p.evaluate(() => BCChart.setSymbol('XAUUSD')); await waitPane();
    await p.keyboard.press('Alt+a'); await p.waitForSelector('#ch-al-price');
    const last = await p.evaluate(() => BCChart.pane.lastPrice());
    await p.fill('#ch-al-price', String((last * 1.001).toFixed(2))); await p.fill('#ch-al-note', 'test'); await p.click('#ch-alf button[type=submit]'); await sleep(200);
    const a = await p.evaluate(() => BCChart.alerts.list().map((x) => ({ sym: x.sym, price: x.price, active: x.active })));
    check('alert created from the dialog and persisted (bc_chart_alerts_v1)', a.length === 1 && a[0].sym === 'XAUUSD' && await p.evaluate(() => JSON.parse(localStorage.getItem('bc_chart_alerts_v1')).length === 1), a);
    await p.keyboard.press('Escape');
    await p.evaluate(([pr]) => { BCChart.alerts.check('XAUUSD', pr * 0.999); BCChart.alerts.check('XAUUSD', pr * 1.0005); }, [a[0].price]);
    await sleep(300);
    const f = await p.evaluate(() => ({ notes: window.__notes.length, beeps: window.__beeps, toast: document.getElementById('ch-toast').textContent, active: BCChart.alerts.list()[0].active }));
    check('alert fires on a price cross: browser Notification + sound + toast, one-shot alert disarms', f.notes === 1 && f.beeps > 0 && /🔔/.test(f.toast) && f.active === false, f);
    await p.evaluate(() => { const l = BCChart.alerts.list(); l.length = 0; }); await p.evaluate(() => localStorage.setItem('bc_chart_alerts_v1', '[]'));
    // alert tool on the rail + drag the alert line
    const b = await chartBox();
    await p.evaluate(() => BCChart.pickTool('alert')); await p.mouse.click(b.x + b.w * 0.5, b.y + b.h * 0.4); await sleep(150);
    const al = await p.evaluate(() => BCChart.alerts.list()[0]);
    check('alert tool: one click creates an alert at that price, drawn as a line', !!al && al.active);
    const y0 = await p.evaluate((pr) => BCChart.pane.series.priceToCoordinate(pr) + BCChart.pane.chartEl.getBoundingClientRect().top, al.price);
    await p.mouse.move(b.x + b.w * 0.3, y0); await p.mouse.down(); await p.mouse.move(b.x + b.w * 0.3, y0 + 50, { steps: 5 }); await p.mouse.up(); await sleep(100);
    const moved = await p.evaluate(() => BCChart.alerts.list()[0].price);
    check('dragging the alert line moves the alert price', moved < al.price, [al.price, moved]);
    await p.evaluate(() => BCChart.alerts.add({ sym: 'XAUUSD', price: BCChart.pane.lastPrice() * 0.99, cond: 'down', repeat: true }));
    await p.reload(); await waitPane();
    check('alerts survive a reload; repeat alerts stay armed after firing', await p.evaluate(() => { const l = BCChart.alerts.list(); const r = l.find((x) => x.repeat); BCChart.alerts.check('XAUUSD', r.price * 1.01); BCChart.alerts.check('XAUUSD', r.price * 0.99); return l.length === 2 && r.active && r.fired === 1; }));
    await p.keyboard.press('Shift+A'); check('Shift+A hides alert lines', await p.evaluate(() => BCChart.state.alertsHidden)); await p.keyboard.press('Shift+A');
    await p.evaluate(() => { BCChart.alerts.list().length = 0; localStorage.setItem('bc_chart_alerts_v1', '[]'); });
  });

  await step('layout', async () => {
    await p.click('[data-dd="layout"]');
    check('layout menu lists all 44 templates grouped by pane count + 5 sync toggles (C-LAY-2/3)', await p.evaluate(() => document.querySelectorAll('#ch-menu-layout [data-tpl]').length === 44 && document.querySelectorAll('#ch-menu-layout [data-sync]').length === 5));
    await p.click('#ch-menu-layout [data-tpl="4-2x2"]'); await waitAll();
    check('4-2x2 → 4 independent charts', await p.evaluate(() => document.querySelectorAll('#ch-grid .ch-cell').length === 4 && BCChart.panes.filter(Boolean).length === 4));
    await p.screenshot({ path: path.join(OUT, 'layout-4.png') });
    // active pane retargeting
    const c2 = await p.evaluate(() => { const r = BCChart.panes[2].el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await p.mouse.click(c2[0], c2[1]);
    check('clicking a pane makes it active; symbol box follows it', await p.evaluate(() => BCChart.state.active === 2 && document.getElementById('ch-sym-name').textContent === BCChart.panes[2].sym.id.replace(/^R:.*/, (x) => x)));
    await p.click('[data-dd="layout"]'); await p.check('[data-sync="syncSym"]'); await p.check('[data-sync="syncInt"]'); await p.check('[data-sync="syncCross"]'); await p.check('[data-sync="syncTime"]'); await p.keyboard.press('Escape');
    await p.evaluate(() => BCChart.setSymbol('ETHUSDT')); await waitAll();
    check('sync symbol: every pane switches', await p.evaluate(() => BCChart.panes.filter(Boolean).every((q) => q.cell.sym === 'ETHUSDT')));
    await p.click('#ch-tfs [data-tf="15m"]'); await waitAll();
    check('sync interval: every pane switches TF', await p.evaluate(() => BCChart.panes.filter(Boolean).every((q) => q.cell.tf === '15m')));
    await p.evaluate(() => { window.__crossN = 0; const q = BCChart.panes[1]; const orig = q.setCrosshair; q.setCrosshair = function (...a) { window.__crossN++; return orig.apply(this, a); }; });
    const c0 = await p.evaluate(() => { const r = BCChart.panes[0].chartEl.getBoundingClientRect(); return [r.left + r.width * 0.5, r.top + r.height * 0.5]; });
    await p.mouse.move(c0[0], c0[1]); await p.mouse.move(c0[0] + 40, c0[1] + 10, { steps: 4 }); await sleep(200);
    await p.screenshot({ path: path.join(OUT, 'layout-crosshair-sync.png') });
    check('sync crosshair: hovering pane 1 moves the crosshair in the others', await p.evaluate(() => window.__crossN > 0));
    await p.evaluate(() => { const ts = BCChart.panes[0].chart.timeScale(); const r = ts.getVisibleRange(); BCChart.state.active = 0; ts.setVisibleRange({ from: r.from - 3600 * 6, to: r.to - 3600 * 6 }); });
    await sleep(300);
    check('sync time: visible range follows the active pane', await p.evaluate(() => { const a = BCChart.panes[0].chart.timeScale().getVisibleRange(), b = BCChart.panes[3].chart.timeScale().getVisibleRange(); return Math.abs(a.from - b.from) < 3600 && Math.abs(a.to - b.to) < 3600; }));
    await p.evaluate(() => BCChart.panes[1].el.querySelector('[data-la="max"]').click()); await sleep(200);
    check('per-pane maximize shows a single chart, again restores the grid', await p.evaluate(() => document.querySelectorAll('#ch-grid .ch-cell').length === 1));
    await p.evaluate(() => BCChart.panes[1].el.querySelector('[data-la="max"]').click()); await waitAll();
    const dv = await p.evaluate(() => { const d = document.querySelector('.ch-div-row'); const r = d.getBoundingClientRect(); return [r.left + 1, r.top + r.height / 2]; });
    await p.mouse.move(dv[0], dv[1]); await p.mouse.down(); await p.mouse.move(dv[0] + 120, dv[1], { steps: 6 }); await p.mouse.up(); await sleep(250);
    check('dragging a divider resizes panes and persists sizes', await p.evaluate(() => { const t = BCChart.state.trees['4-2x2']; return t.kids.some((k) => k.sizes && Math.abs(k.sizes[0] - 0.5) > 0.03) && JSON.parse(localStorage.getItem('bc_chart_v1')).trees['4-2x2']; }));
    await p.evaluate(() => { BCChart.state.syncSym = false; BCChart.state.syncInt = false; BCChart.setTemplate('16-4x4'); }); await waitAll(90000);
    check('16-4x4 → 16 charts load', await p.evaluate(() => document.querySelectorAll('#ch-grid .ch-cell').length === 16 && BCChart.panes.filter(Boolean).every((q) => q.bars.length > 5)));
    await p.screenshot({ path: path.join(OUT, 'layout-16.png') });
    for (const t of ['3-1L2R', '5-2T3B', '7-3T4B']) { await p.evaluate((x) => BCChart.setTemplate(x), t); check(`template ${t} → ${CORE.tplCount(t)} cells`, await p.evaluate((n) => document.querySelectorAll('#ch-grid .ch-cell').length === n, CORE.tplCount(t))); }
    await p.evaluate(() => { BCChart.state.syncCross = false; BCChart.state.syncTime = false; BCChart.setTemplate('1'); }); await waitPane();
    check('back to 1 pane frees the other charts', await p.evaluate(() => BCChart.panes.filter(Boolean).length === 1));
  });

  await step('watchlists', async () => {
    await p.evaluate(() => BCChart.setSymbol('XAUUSD')); await waitPane();
    await p.click('#ch-wl-manage'); await p.click('[data-lnew]'); await p.fill('[data-ren]', 'Vàng & FX'); await p.press('[data-ren]', 'Enter');
    await p.click('.ch-wlm-bulk summary'); await p.fill('#ch-wlm-ta', 'XAUUSD, eurusd; "BTC" [ETH]'); await p.click('[data-bulk]'); await sleep(100);
    const w = await p.evaluate(() => ({ lists: BCChart.state.watchlists.map((l) => l.name), act: BCChart.state.activeWl, syms: BCChart.state.watchlists[BCChart.state.activeWl].syms }));
    check('multiple named watchlists: create, rename (Enter), bulk paste import with quote/bracket stripping (C-WL-1)', w.lists.length === 2 && w.lists[1] === 'Vàng & FX' && w.act === 1 && w.syms.join() === 'XAUUSD,EURUSD,BTCUSDT,ETHUSDT', w);
    await p.keyboard.press('Escape');
    await p.selectOption('#ch-wl-pick', '0'); check('list picker switches lists', await p.evaluate(() => BCChart.state.activeWl === 0 && document.querySelectorAll('#ch-wl li[data-sym]').length === 13));
    await p.selectOption('#ch-wl-pick', '1');
    await p.click('#ch-wl li[data-sym="EURUSD"]', { button: 'right' }); await p.click('#ch-ctx [data-c="flag:#ef5350"]');
    check('colour flag via right-click menu; flag filter bar appears (C-WL-3)', await p.evaluate(() => BCChart.state.wlFlags.EURUSD === '#ef5350' && !document.getElementById('ch-wl-flags').hidden));
    await p.click('#ch-wl-flags [data-ff="#ef5350"]');
    check('flag filter shows only flagged symbols', await p.evaluate(() => [...document.querySelectorAll('#ch-wl li[data-sym]')].map((l) => l.dataset.sym).join() === 'EURUSD'));
    await p.click('#ch-wl-flags [data-ff=""]');
    await p.click('#ch-wl li[data-sym="BTCUSDT"]', { button: 'right' }); await p.click('#ch-ctx [data-c="addsec"]'); await p.fill('#ch-pt', 'Crypto'); await p.keyboard.press('Enter'); await sleep(100);
    await p.click('#ch-wl .ch-wlsec [data-sec]'); await sleep(50);
    check('sections: add a § group, collapsing it hides its rows (C-WL-2)', await p.evaluate(() => BCChart.state.watchlists[1].syms.includes('§Crypto') && !document.querySelector('#ch-wl li[data-sym="BTCUSDT"]')));
    await p.click('#ch-wl .ch-wlsec [data-sec]');
    await p.click('#ch-wl li[data-sym="XAUUSD"]'); await p.keyboard.press('ArrowDown'); await waitPane();
    check('↓ key moves to the next watchlist symbol (C-WL-5)', (await S()).sym === 'EURUSD');
    await p.keyboard.press('ArrowUp'); await waitPane(); check('↑ key moves back', (await S()).sym === 'XAUUSD');
    await p.keyboard.press('Space'); await waitPane(); check('Space → next symbol', (await S()).sym === 'EURUSD');
    await p.waitForFunction(() => [...document.querySelectorAll('#ch-wl li[data-sym] [data-q=last]')].some((e) => /\d/.test(e.textContent)), null, { timeout: 20000 });
    check('watchlist rows show live price and coloured % change (C-WL-4)', await p.evaluate(() => [...document.querySelectorAll('#ch-wl li[data-sym] [data-q=chg]')].some((e) => /[+-]\d+\.\d\d%/.test(e.textContent))));
    const hb = await p.evaluate(() => { const r = document.getElementById('ch-rhandle').getBoundingClientRect(); return [r.left + 2, r.top + 200]; });
    await p.mouse.move(hb[0], hb[1]); await p.mouse.down(); await p.mouse.move(hb[0] + 150, hb[1], { steps: 6 }); await p.mouse.up(); await sleep(150);
    const rw = await p.evaluate(() => ({ w: BCChart.state.rightw, css: getComputedStyle(document.querySelector('.ch-app')).getPropertyValue('--right-w').trim(), compact: document.querySelector('.ch-app').classList.contains('wl-compact') }));
    check('watchlist panel width dragged via --right-w handle, clamped, compact mode < 180 px (C-LAY-1)', rw.w >= 96 && rw.w < 180 && rw.css === rw.w + 'px' && rw.compact, rw);
    await p.evaluate(() => { BCChart.state.rightw = 290; document.querySelector('.ch-app').style.setProperty('--right-w', '290px'); document.querySelector('.ch-app').classList.remove('wl-compact'); });
    // share link
    const p2 = await ctx.newPage(); watch(p2, 'share');
    await p2.goto(BASE + '/vi/tools/chart?wl=XAGUSD,%22wti%22&wlname=Chia%20se'); await p2.waitForFunction(() => window.BCChart && BCChart.bars.length > 5, null, { timeout: 30000 });
    check('?wl=…&wlname=… creates/activates a named list and is removed from the URL (C-URL-3)', await p2.evaluate(() => { const s = BCChart.state; return s.watchlists[s.activeWl].name === 'Chia se' && s.watchlists[s.activeWl].syms.join() === 'XAGUSD,WTI' && !/wl=/.test(location.search); }));
    await p2.close();
    await p.reload(); await waitPane();
  });

  await step('search', async () => {
    await p.mouse.click(700, 500); await p.keyboard.press('e'); await p.waitForSelector('#ch-sq'); await p.keyboard.type('th'); await sleep(250);
    check('typing a letter opens search; "eth" ranks the exact ticker first (HL ETH), ETHUSDT listed (C-SYM-1/2)', await p.evaluate(() => { const r = [...document.querySelectorAll('#ch-slist .ch-sitem')].map((li) => li.querySelector('b').textContent); return r[0] === 'ETH' && r.includes('ETHUSDT'); }));
    await p.fill('#ch-sq', 'zzqqxx'); await sleep(250);
    check('no match → "Không tìm thấy" (C-ERR-1)', await p.evaluate(() => document.querySelector('#ch-slist .ch-sempty').textContent === 'Không tìm thấy'));
    await p.fill('#ch-sq', ''); await p.click('#ch-ssrc [data-src="BN"]'); await sleep(250);
    check('source chip filters by feed (all rows tagged BN)', await p.evaluate(() => [...document.querySelectorAll('#ch-slist .ch-src-tag')].every((e) => e.textContent === 'BN')));
    check('results render in batches of 60 (lazy on scroll)', await p.evaluate(() => document.querySelectorAll('#ch-slist .ch-sitem').length <= 60));
    await p.click('#ch-ssrc [data-src="all"]'); await p.click('#ch-ratio'); await p.fill('#ch-sq', 'XAUUSD'); await sleep(250);
    await p.click('#ch-slist .ch-sitem'); await p.fill('#ch-sq', 'XAGUSD'); await sleep(250); await p.click('#ch-slist .ch-sitem'); await waitPane();
    check('÷ ratio: XAUUSD ÷ XAGUSD → R:XAUUSD,XAGUSD with ratio bars (C-SYM-3)', await p.evaluate(() => BCChart.layout.sym === 'R:XAUUSD,XAGUSD' && BCChart.bars.length > 10 && Math.abs(BCChart.bars[BCChart.bars.length - 1].close - 0) > 1 && document.querySelector('.ch-lsym').textContent === 'XAUUSD/XAGUSD'));
    await p.evaluate(() => BCChart.setSymbol('xyz:GOLD')); await waitPane();
    check('prefixed symbol xyz:GOLD resolves to XAUUSD (C-SYM-4)', (await S()).sym === 'XAUUSD');
  });

  await step('settings', async () => {
    await p.click('#ch-settings-btn'); await p.click('[data-tab=sc]'); await p.selectOption('[data-s=scale]', 'log'); await sleep(100);
    check('settings preview live (log scale applied before Apply)', await p.evaluate(() => BCChart.chart.priceScale('right').options().mode === 1));
    await p.click('#ch-sf [data-close]'); await sleep(100);
    check('Cancel reverts the live preview', await p.evaluate(() => BCChart.chart.priceScale('right').options().mode === 0 && BCChart.layout.scale === 'normal'));
    await p.click('#ch-settings-btn'); await p.click('[data-tab=th]'); await p.click('[data-preset="light"]'); await p.click('[data-tab=sc]'); await p.selectOption('[data-s=scale]', 'pct');
    await p.click('[data-tab=ot]'); await p.check('#cs-watermark'); await p.selectOption('[data-s=tz]', 'Asia/Ho_Chi_Minh'); await p.click('#ch-sf button[type=submit]'); await sleep(200);
    const s = await p.evaluate(() => ({ scale: BCChart.layout.scale, bg: BCChart.pane.cell.s.bg, wm: BCChart.pane.cell.s.watermark, tz: BCChart.state.tz, clock: document.getElementById('ch-clock').textContent }));
    check('settings Apply: preset theme, percent scale, watermark, time zone (C-SET-1 / C-CHART-7)', s.scale === 'pct' && s.bg === '#ffffff' && s.wm && s.tz === 'Asia/Ho_Chi_Minh' && /Ho Chi Minh/.test(s.clock), s);
    await p.keyboard.press('Control+z'); await sleep(200);
    check('Ctrl+Z undoes the settings change (config undo, C-UNDO-1)', await p.evaluate(() => BCChart.layout.scale === 'normal' && BCChart.state.tz === 'local'));
    await p.keyboard.press('Control+y'); await sleep(200); check('Ctrl+Y redoes it', await p.evaluate(() => BCChart.layout.scale === 'pct'));
    await p.evaluate(() => { const c = BCChart.pane.cell; c.s.bg = ''; c.s.scale = 'normal'; c.s.watermark = false; c.s.up = ''; c.s.down = ''; BCChart.state.tz = 'local'; BCChart.pane.applySettings(); });
    await p.keyboard.press('Alt+i'); check('Alt+I inverts the price scale', await p.evaluate(() => BCChart.chart.priceScale('right').options().invertScale === true)); await p.keyboard.press('Alt+i');
    await p.click('#ch-clock'); check('clock opens the 15-zone time-zone picker', await p.evaluate(() => document.querySelectorAll('#ch-ctx [data-c]').length === 15)); await p.keyboard.press('Escape');
  });

  await step('mtf', async () => {
    await p.waitForFunction(() => [...document.querySelectorAll('.ch-mtf-st')].length === 3 && [...document.querySelectorAll('.ch-mtf-st')].every((e) => /is-(up|down|side|neutral)/.test(e.className) && e.textContent !== '…'), null, { timeout: 30000 });
    check('MTF panel classifies 1H / 4H / 1D from our own bars (C-MTF-1)', await p.evaluate(() => [...document.querySelectorAll('.ch-mtf-row b')].map((b) => b.textContent).join() === '1H,4H,1D'));
  });

  await step('history', async () => {
    await p.evaluate(() => { BCChart.setSymbol('BTCUSDT'); BCChart.setTf('1h'); }); await waitPane();
    const n0 = (await S()).bars;
    await p.evaluate(() => BCChart.chart.timeScale().setVisibleLogicalRange({ from: 0, to: 120 }));
    await p.waitForFunction((n) => BCChart.bars.length > n, n0, { timeout: 20000 });
    check('lazy history: panning to the left edge prepends older bars (C-DATA-2)', (await S()).bars > n0, [n0, (await S()).bars]);
  });

  await step('snapshot', async () => {
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), (async () => { await p.click('[data-dd="shot"]'); await p.click('#ch-menu-shot [data-shot="download:pane"]'); })()]);
    const st = await S();
    check('image export downloads a PNG of the active pane named <SYMBOL>-<tf>.png (C-EXP-1, OBS-V4)', dl.suggestedFilename() === `${st.sym}-${st.tf}.png`, dl.suggestedFilename());
    check('snapshot menu: whole layout / selected chart × download / copy + open + share link (AUTH-3)', await p.evaluate(() => ['download:grid', 'copy:grid', 'download:pane', 'copy:pane', 'open:pane', 'share'].every((k) => document.querySelector(`#ch-menu-shot [data-shot="${k}"]`))));
    const hdr = await p.evaluate(() => { const s = BCChart.shotCanvas('pane'); const bare = BCChart.pane.snapshotBare(); return { h: s.c.height, bare: bare.height, want: BCPine.shotHeaderH(bare.height) }; });
    check('snapshot header strip height = max(44, 5% of the image) (OBS-V3)', hdr.h - hdr.bare === hdr.want, hdr);
    await p.evaluate(() => BCChart.setTemplate('2v')); await waitAll();
    const [dg] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), (async () => { await p.click('[data-dd="shot"]'); await p.click('#ch-menu-shot [data-shot="download:grid"]'); })()]);
    const g = await p.evaluate(() => { const s = BCChart.shotCanvas('grid'); const gr = document.getElementById('ch-grid').getBoundingClientRect(); return { w: s.c.width, gw: Math.round(gr.width * devicePixelRatio) }; });
    check('whole-grid snapshot composites every pane at its on-screen position: multichart-2panes.png', dg.suggestedFilename() === 'multichart-2panes.png' && g.w === g.gw, [dg.suggestedFilename(), g]);
    await p.evaluate(() => navigator.clipboard.writeText('x'));
    await p.click('[data-dd="shot"]'); await p.click('#ch-menu-shot [data-shot="copy:grid"]');
    await p.waitForFunction(() => /ch-toast/.test(document.getElementById('ch-toast').className) && !document.getElementById('ch-toast').hidden, null, { timeout: 8000 });
    await sleep(600);
    const clip = await p.evaluate(async () => { try { const items = await navigator.clipboard.read(); return items.flatMap((i) => i.types); } catch (e) { return 'err ' + e.message; } });
    check('Copy image puts a PNG on the clipboard (ClipboardItem built synchronously with a Promise — Safari-safe)', Array.isArray(clip) && clip.includes('image/png'), clip);
    check('copy path builds the ClipboardItem with a Promise inside the click (no await before it)', /new ClipboardItem\(\{ 'image\/png': blobP \}\)/.test(fs.readFileSync(path.join(ROOT, 'assets/js/pages/chart.js'), 'utf8')));
    await p.evaluate(() => BCChart.setTemplate('1')); await waitPane();
  });

  await step('mtfcard', async () => {
    await p.evaluate(() => BCChart.refreshMtf());
    await p.waitForFunction(() => BCChart.mtf.codes && BCChart.mtf.status && BCChart.mtf.status !== JSON.parse(document.getElementById('ch-i18n').textContent).mtfLoading, null, { timeout: 30000 });
    const m = await p.evaluate(() => {
      const T = JSON.parse(document.getElementById('ch-i18n').textContent); const box = document.getElementById('ch-mtf'); const st = BCChart.mtf;
      const codes = st.codes.map((c) => (c == null ? 0 : c)); const r = BCPine.mtfConfluence(codes); const z = BCPine.mtfZone(codes);
      return { label: box.querySelector('.ch-mtf-label').textContent, want: T['mtfL' + r.rule], cls: box.querySelector('.ch-mtf-card').className, k: r.k, rot: box.querySelector('.ch-mtf-needle').getAttribute('transform'), wantRot: `rotate(${36 * (z - 2)} 100 100)`, arc: [...box.querySelectorAll('.ch-mtf-arc')].findIndex((a) => a.classList.contains('is-on')), z, status: st.status, live: st.live, dot: box.classList.contains('is-live'), T: { live: T.mtfLive, closed: T.mtfClosed }, sessionLive: BCChart.pane.sessionLive(Date.now() / 1000), arcs: box.querySelectorAll('.ch-mtf-arc').length, chips: [...box.querySelectorAll('.ch-mtf-row b')].map((b) => b.textContent).join() };
    });
    check('MTF card: one of the 7 confluence states (own wording), coloured card, 5-zone gauge, needle 36·(zone−2)°, active arc (AUTH-127/128)', m.label === m.want && m.cls.includes('is-' + m.k) && m.rot === m.wantRot && m.arc === m.z && m.arcs === 5 && m.chips === '1H,4H,1D', m);
    check('MTF header: live/closed status and pulsing dot follow the market session (AUTH-129)', m.live === m.sessionLive && m.dot === m.live && m.status === (m.live ? m.T.live : m.T.closed), m);
  });

  await step('customcode', async () => {
    await p.evaluate(() => { BCChart.setSymbol('BTCUSDT'); BCChart.setTf('1h'); }); await waitPane();
    await p.keyboard.press('/'); await p.click('[data-cc-new]'); await p.waitForSelector('#cc-code');
    const ed = await p.evaluate(() => ({ tabs: document.querySelectorAll('.ch-dlg-box.is-cc [data-tab]').length, code: document.getElementById('cc-code').value, tpls: document.querySelectorAll('#cc-tpl option').length - 1, note: document.querySelector('.ch-cc-note').textContent }));
    check('Indicator tab → "Custom indicator / Pine" opens the editor: Code / From Pine / Guide, 5 templates, slot note (AUTH-66/67/68)', ed.tabs === 3 && /function onBar/.test(ed.code) && ed.tpls === 5 && /0\/8/.test(ed.note), ed);
    await p.selectOption('#cc-tpl', '1'); await sleep(100);
    const un = await p.evaluate(() => ({ code: document.getElementById('cc-code').value, undo: !!document.querySelector('#cc-status button') }));
    await p.click('#cc-status button');
    check('inserting a template over edited code offers ↶ Undo, which restores it (AUTH-68)', /RSI/.test(un.code) && un.undo && /EMA \+ ATR/.test(await p.inputValue('#cc-code')), un);
    await p.fill('#cc-code', 'function onBar(bar, ctx) {\n  const a = 1;\n  ctx.plot("X", nope + a);\n}'); await p.click('#cc-run');
    await p.waitForFunction(() => /is-err/.test(document.getElementById('cc-status').className), null, { timeout: 30000 });
    check('runtime error shown inline with the user line number (AUTH-73)', /nope is not defined \(dòng 3\)/.test(await p.textContent('#cc-status')), await p.textContent('#cc-status'));
    await p.fill('#cc-code', 'function onBar(bar, ctx) { }'); await p.click('#cc-run');
    await p.waitForFunction(() => /is-err/.test(document.getElementById('cc-status').className) && !/dòng/.test(document.getElementById('cc-status').textContent), null, { timeout: 15000 });
    check('a run that draws nothing is reported, nothing is added (AUTH-70)', await p.evaluate(() => BCChart.layers.codeCount() === 0 && /không vẽ gì/.test(document.getElementById('cc-status').textContent)));
    const rsiTpl = await p.evaluate(() => BCChart.codeTemplates[1].code);
    await p.fill('#cc-code', 'Here is the code:\n```js\n' + rsiTpl + '```\nNot converted: alertcondition'); await p.fill('#cc-name', 'RSI test'); await p.focus('#cc-code');
    await p.keyboard.press('Control+Enter');
    await p.waitForFunction(() => /is-ok/.test(document.getElementById('cc-status').className), null, { timeout: 30000 });
    // the layer's own pane comes with the worker's answer for the added layer, a moment after the editor's status
    await p.waitForFunction(() => BCChart.chart.panes().length >= 2, null, { timeout: 5000 }).catch(() => {});
    const ok1 = await p.evaluate(() => ({ st: document.getElementById('cc-status').textContent, code: document.getElementById('cc-code').value, n: BCChart.layers.codeCount(), panes: BCChart.chart.panes().length, rm: !document.getElementById('cc-remove').hidden }));
    check('Ctrl+Enter runs; a pasted AI answer is fence-stripped; the layer is added with its own pane and a summary (AUTH-70/80/83)', /^✓ Vẽ 3 đường: RSI \[khung 1\]/.test(ok1.st) && !/```/.test(ok1.code) && ok1.n === 1 && ok1.panes >= 2 && ok1.rm, ok1);
    await p.keyboard.press('Escape');
    const lg = await p.evaluate(() => { const row = document.querySelector('.ch-lyr[data-lid="c1"]'); return row && { name: row.querySelector('.ch-lname').textContent, v: row.querySelector('.ch-lyr-v').textContent }; });
    check('legend row for the code layer: name + live values (AUTH-55/83)', lg && lg.name === 'RSI test' && /^RSI \d/.test(lg.v), lg);
    const sb = await p.evaluate(() => BCChart.runner.run('function onBar(bar, ctx) { ctx.plot("sandbox", typeof fetch === "undefined" && typeof XMLHttpRequest === "undefined" && typeof WebSocket === "undefined" && typeof localStorage === "undefined" && typeof document === "undefined" && typeof indexedDB === "undefined" ? 1 : 0); }', BCChart.bars.slice(-5)).then((r) => r.manual.sandbox.map((x) => x.value)));
    check('sandbox: user code runs in a worker with no fetch / XHR / WebSocket / storage / DOM (AUTH-72)', sb.every((x) => x === 1), sb);
    const to = await p.evaluate(async () => { const t0 = performance.now(); let msg = ''; try { await BCChart.runner.run('function onBar() { while (true) {} }', BCChart.bars.slice(-5)); } catch (e) { msg = e.message; } const after = await BCChart.runner.run('function onBar(b, ctx) { ctx.plot("ok", 1); }', BCChart.bars.slice(-3)); return { msg, ms: performance.now() - t0, after: after.manual.ok.length }; });
    check('runaway loop: the run is stopped after 8 s and the next job runs on a fresh worker (AUTH-72)', /8 giây/.test(to.msg) && to.ms >= 7900 && to.ms < 20000 && to.after === 3, to);
    const st = await p.evaluate(() => ({ codes: BCChart.pane.cell.codes, recent: JSON.parse(localStorage.getItem('bc_chart_code_recent_v1') || '[]').length, store: Object.keys(JSON.parse(localStorage.getItem('bc_chart_code_v1') || '{"src":{}}').src).length }));
    await p.reload(); await waitPane();
    await p.waitForFunction(() => BCChart.layers.list.some((l) => l.isCode && l.status === 'ok'), null, { timeout: 30000 });
    check('custom code persists: cell.codes keeps the hash, the source lives in bc_chart_code_v1 + recent list (AUTH-69/87)', st.codes && st.codes.length === 1 && st.codes[0].ch && st.recent >= 1 && st.store >= 1, st);
    await p.evaluate(() => document.querySelector('.ch-lyr[data-lid] [data-ly="set"]').click()); await p.waitForSelector('#ch-lyf');
    await p.fill('#ly-len', '21'); await p.click('#ch-lyf button[type=submit]');
    await p.waitForFunction(() => { const l = BCChart.layers.list.find((x) => x.isCode); return l && l.status === 'ok' && l.def.pov && l.def.pov.len === 21; }, null, { timeout: 30000 });
    check('⚙ settings: parsed ctx.params become inputs; a change re-runs the code with the override (AUTH-56/63)', await p.evaluate(() => BCChart.layers.list.find((x) => x.isCode).resp.params.len === 21));
    const link = await p.evaluate(() => location.origin + location.pathname + '?sym=ETHUSDT&tf=1h' + BCPine.codeToHash('function onBar(bar, ctx) { ctx.plot("Link", bar.close, "pink"); }'));
    await p.evaluate(() => { [...BCChart.layers.list].forEach((l) => BCChart.layers.removeLayer(l.lid)); });
    await p.goto(link); await waitPane();
    await p.waitForFunction(() => BCChart.layers.list.some((l) => l.isCode && l.status === 'ok'), null, { timeout: 30000 });
    check('#code= link: the indicator is added to the opened chart and the hash is cleared (AUTH-60 counterpart)', await p.evaluate(() => !location.hash && BCChart.layout.sym === 'ETHUSDT' && Object.keys(BCChart.layers.list.find((l) => l.isCode).resp.manual)[0] === 'Link'));
    await p.evaluate(() => { [...BCChart.layers.list].forEach((l) => BCChart.layers.removeLayer(l.lid)); });
    check('removing every code layer drops cell.codes and its panes', await p.evaluate(() => !BCChart.pane.cell.codes && BCChart.chart.panes().length === 1));
  });

  await step('strategy', async () => {
    await p.evaluate(() => { BCChart.setSymbol('BTCUSDT'); BCChart.setTf('1h'); }); await waitPane();
    await p.keyboard.press('/'); await p.click('[data-itab="strat"]');
    const tab = await p.evaluate(() => ({ items: [...document.querySelectorAll('[data-strat]')].map((x) => x.dataset.strat).join(), note: !!document.querySelector('.ch-inote') }));
    check('Strategy tab: 3 BackComTrader built-ins (EMA cross, RSI reversal, Donchian breakout), labelled as ours (AUTH-47)', tab.items === 'macross,rsirev,breakout' && tab.note, tab);
    await p.click('[data-strat="macross"]'); await sleep(300);
    const s1 = await p.evaluate(() => { const L = BCChart.layers.layer('s'); const row = document.querySelector('.ch-lyr[data-lid="s"]'); const last = BCChart.bars[BCChart.bars.length - 1].close; return { def: L.def, n: L.resp.trades.length, pos: L.resp.pos, v: row.querySelector('.ch-lyr-v').textContent, own: !!row.querySelector('.ch-lyr-own'), want: BCPine.stratText(L.resp.pos, last), sl: (L.resp.manual.SL || []).length, decl: Object.keys(L.resp.declared) }; });
    check('slot strategy runs in the browser: trades, SL/TP step lines, declared EMAs, status badge "🟢 LONG +x.xx%" / "⚪ no pos" (AUTH-48/51/53/55)', s1.def.builtin === 'macross' && s1.def.signalMode === 'last' && s1.def.signalLimit === 5 && (s1.n > 0 || s1.pos) && s1.sl > 0 && s1.decl.length === 2 && s1.v === s1.want && s1.own, s1);
    const view = await p.evaluate(() => { const L = BCChart.layers.layer('s'); const all = BCPine.stratSignalView(L.resp, { signalMode: 'all' }); const last = BCPine.stratSignalView(L.resp, L.def); return { all: all.trades.length, last: last.trades.filter((t) => !t.partial).length }; });
    check('signal view "last N" trims trades and stop lines to the last 5 entries (AUTH-54)', view.last <= 5 && view.last <= view.all, view);
    await p.evaluate(() => document.querySelector('.ch-lyr[data-lid="s"] [data-ly="set"]').click()); await p.waitForSelector('#ch-lyf');
    await p.click('[data-tab=in]'); await p.fill('#ly-fast', '10'); await p.selectOption('#ly-sm', 'all'); await p.click('[data-tab=vi]'); await p.uncheck('[data-von="HOURS"]'); await p.click('#ch-lyf button[type=submit]'); await sleep(300);
    const s2 = await p.evaluate(() => { const L = BCChart.layers.layer('s'); return { mode: L.def.signalMode, fast: L.def.params && L.def.params.fast, tf: L.status, v: document.querySelector('.ch-lyr[data-lid="s"] .ch-lyr-v').textContent, T: JSON.parse(document.getElementById('ch-i18n').textContent).lyHiddenTf }; });
    check('strategy settings: own inputs, signal view, per-TF visibility (outside the range: not computed, legend "— (hidden)") (AUTH-56/58)', s2.mode === 'all' && s2.fast === 10 && s2.tf === 'tf' && s2.v === s2.T, s2);
    await p.evaluate(() => BCChart.layers.applySettings('s', { tfVis: null }, 'run')); await sleep(200);
    await p.evaluate(() => BCChart.layers.setStrategy('rsirev')); await sleep(200);
    check('one strategy slot per chart: adding another replaces it, RSI pane added (AUTH-47)', await p.evaluate(() => BCChart.layers.list.filter((l) => !l.isCode).length === 1 && BCChart.layers.layer('s').def.builtin === 'rsirev' && BCChart.chart.panes().length >= 2));
    await p.evaluate(() => BCChart.setType('renko'));
    check('non-time chart: the strategy is kept but draws nothing; adding one is refused (AUTH-47)', await p.evaluate(() => BCChart.layers.layer('s') && !BCChart.layers.layer('s').prim && BCChart.layers.setStrategy('macross') === false));
    await p.evaluate(() => BCChart.setType('candles')); await sleep(200);
    await p.reload(); await waitPane(); await sleep(400);
    check('the strategy slot persists in the cell state (AUTH-59)', await p.evaluate(() => BCChart.pane.cell.strat && BCChart.pane.cell.strat.builtin === 'rsirev' && BCChart.layers.layer('s').status === 'ok'));
    await p.evaluate(() => BCChart.layers.clearStrategy()); await sleep(100);
  });

  await step('ctxmenu', async () => {
    await p.evaluate(() => { BCChart.setSymbol('BTCUSDT'); BCChart.setTf('1h'); }); await waitPane();
    const b = await chartBox();
    await p.mouse.click(b.x + b.w * 0.45, b.y + b.h * 0.55, { button: 'right' }); await sleep(150);
    const items = await p.evaluate(() => [...document.querySelectorAll('#ch-ctx [data-c]')].map((x) => x.dataset.c));
    check('right-click on the empty chart opens the pane menu: alert @ price, scale, crosshair, toggles, clear, image, share, theme sync, settings (AUTH-4)', ['al-add', 'al-manage', 'al-lock', 'autoscale', 'scale', 'cross', 'vol', 'legend', 'hideInd', 'hideDraw', 'hideAlerts', 'clearDraw', 'clearAll', 'copyImg', 'dlImg', 'share', 'themeSync', 'settings'].every((k) => items.includes(k)), items);
    const label = await p.evaluate(() => document.querySelector('#ch-ctx [data-c="al-add"]').textContent);
    await p.click('#ch-ctx [data-c="al-add"]'); await sleep(150);
    const al = await p.evaluate(() => BCChart.alerts.list()[BCChart.alerts.list().length - 1]);
    const want = await p.evaluate((pr) => BCPine.fmtAlertPrice(pr, { last: BCChart.pane.lastPrice(), src: 'crypto', sym: 'BTCUSDT' }), al && al.price);
    check('"Add alert @ price ▲/▼" creates an alert at the clicked price (AUTH-12/13)', al && al.sym === 'BTCUSDT' && label.includes(want), { label, al, want });
    const y = await p.evaluate((pr) => BCChart.pane.series.priceToCoordinate(pr) + BCChart.pane.chartEl.getBoundingClientRect().top, al.price);
    await p.mouse.click(b.x + b.w * 0.3, y, { button: 'right' }); await sleep(150);
    check('right-click on an alert line offers "Delete alert @ price"', await p.evaluate(() => !!document.querySelector('#ch-ctx [data-c^="al-del:"]')));
    await p.click('#ch-ctx [data-c^="al-del:"]'); await sleep(100);
    check('…which deletes it', await p.evaluate((id) => !BCChart.alerts.list().some((a) => a.id === id), al.id));
    const cyc = [];
    for (const c of ['scale', 'scale', 'cross']) { await p.mouse.click(b.x + b.w * 0.45, b.y + b.h * 0.55, { button: 'right' }); await sleep(80); await p.click(`#ch-ctx [data-c="${c}"]`); await sleep(80); cyc.push(await p.evaluate(() => [BCChart.pane.cell.s.scale, BCChart.pane.cell.s.crosshair, BCChart.chart.priceScale('right').options().mode].join(':'))); }
    check('Scale: Normal → Log → Percent cycles; Crosshair: Normal → Magnet cycles (AUTH-4)', cyc[0] === 'log:normal:1' && cyc[1] === 'pct:normal:2' && cyc[2] === 'pct:magnet:2', cyc);
    await p.evaluate(() => { const s = BCChart.pane.cell.s; s.scale = 'normal'; s.crosshair = 'normal'; BCChart.pane.applySettings(); });
    await p.evaluate(() => { BCChart.addIndicator('EMA'); BCChart.layers.setStrategy('breakout'); });
    await p.mouse.click(b.x + b.w * 0.45, b.y + b.h * 0.55, { button: 'right' }); await sleep(80);
    const n = await p.evaluate(() => document.querySelector('#ch-ctx [data-c="clearAll"]').textContent);
    await p.click('#ch-ctx [data-c="clearAll"]'); await p.click('#ch-yes'); await sleep(200);
    check('"Remove all indicators / overlays / strategy (n)" counts them and clears everything but volume', /\(2\)/.test(n) && await p.evaluate(() => BCChart.pane.cell.inds.every((x) => x.id === 'VOL') && !BCChart.pane.cell.strat), n);
    await p.keyboard.press('Escape');
  });

  await step('divergence', async () => {
    await p.evaluate(() => { BCChart.setSymbol('BTCUSDT'); BCChart.setTf('15m'); }); await waitPane();
    const d = await p.evaluate(() => {
      const inst = BCChart.addIndicator('RSI', { div: true, divLook: 3, divType: 'both' }); const rt = BCChart.pane.ind.get(inst.uid);
      const div = rt.out.div; const rsi = rt.out.rsi; const ref = BCIndicators.computeDivergence(rsi, BCChart.bars.map((x) => x.high), BCChart.bars.map((x) => x.low), 3, 'both');
      return { has: !!div, same: JSON.stringify(ref.marks) === JSON.stringify(div.marks), attached: !!rt.divX, pane: rt.pane, n: div.count, kinds: [...new Set(div.marks.map((m) => m.text))] };
    });
    check('RSI "Show divergences": pivots on the oscillator vs price, drawn on the RSI pane with Bull / Bear / H.Bull / H.Bear marks (AUTH-120)', d.has && d.same && d.attached && d.pane > 0 && d.kinds.every((k) => ['Bull', 'Bear', 'H.Bull', 'H.Bear'].includes(k)), d);
    const others = await p.evaluate(() => ['MACD', 'STOCH', 'OBV', 'MFI'].map((id) => { const inst = BCChart.addIndicator(id, { div: true, divType: 'regular' }); const rt = BCChart.pane.ind.get(inst.uid); return id + ':' + (rt.out.div ? rt.out.div.marks.every((m) => m.text === 'Bull' || m.text === 'Bear') : 'none'); }));
    check('divergence on MACD / Stoch / OBV / MFI; "Regular" type suppresses hidden ones', others.every((x) => x.endsWith(':true')), others);
    await p.evaluate(() => { const q = BCChart.pane; q.cell.inds = q.cell.inds.filter((x) => x.id === 'VOL'); q.rebuildIndicators(); });
  });

  await step('macro', async () => {
    await p.evaluate(() => { BCChart.setSymbol('EURUSD'); BCChart.setTf('1h'); }); await waitPane();
    await p.click('#ch-settings-btn'); await p.click('[data-tab=ot]'); await p.check('#cs-macro'); await p.click('#ch-sf button[type=submit]');
    await p.waitForFunction(() => BCChart.pane.layers.macro.events && BCChart.pane.layers.macro.prim, null, { timeout: 15000 });
    const m = await p.evaluate(() => { const L = BCChart.pane.layers; const d = BCChart.pane.disp; const g = BCPine.econGroups(L.macro.events, d.map((x) => x.time), BCChart.pane.tfSec(), 'EURUSD'); return { ev: L.macro.events.length, high: L.macro.events.length, groups: g.length, ccys: [...new Set(g.map((x) => x.ccy))] }; });
    check('macro band: high-impact events from our economic-calendar snapshot, filtered to the pair\'s currencies, placed by time (AUTH-124)', m.ev > 0 && m.ccys.every((c) => ['All', 'USD', 'EUR'].includes(c)), m);
    await p.evaluate(() => { BCChart.pane.cell.s.macro = false; BCChart.pane.applySettings(); });
    check('setting off (default) removes the band', await p.evaluate(() => !BCChart.pane.layers.macro.prim));
  });

  await step('cvd', async () => {
    await p.evaluate(() => { BCChart.setSymbol('BTCUSDT'); BCChart.setTf('1h'); }); await waitPane();
    await p.keyboard.press('/'); await p.click('[data-itab="struct"]'); await p.click('[data-ovt="cvd"]'); await p.keyboard.press('Escape');
    await p.waitForFunction(() => BCChart.layers.cvd.series && BCChart.layers.cvd.candles.length > 100, null, { timeout: 30000 });
    const c = await p.evaluate(() => { const cv = BCChart.layers.cvd; const times = new Set(BCChart.bars.map((b) => b.time)); return { n: cv.candles.length, aligned: cv.candles.every((x) => times.has(x.time)), chained: cv.candles.slice(1, -1).every((x, i) => Math.abs(x.open - cv.candles[i].close) < 1e-9), live: typeof cv.un === 'function', pane: BCChart.chart.panes().length, legend: !!document.querySelector('[data-ov="cvd"]') }; });
    check('CVD from real trades (Binance taker-buy split + live aggTrades) in its own pane, candles aligned to bars and chained (AUTH-93)', c.n > 100 && c.aligned && c.chained && c.live && c.pane >= 2 && c.legend, c);
    await p.evaluate(() => BCChart.setSymbol('XAUUSD')); await waitPane();
    check('CVD is only offered where real trades exist (not on gold / FX)', await p.evaluate(() => !BCChart.layers.cvdAvail() && !BCChart.layers.cvd.series));
    await p.evaluate(() => BCChart.layers.setOv('cvd', false));
  });

  await step('share', async () => {
    await p.evaluate(() => { BCChart.setSymbol('BTCUSDT'); BCChart.setTf('4h'); }); await waitPane();
    await p.evaluate(() => { BCChart.setType('ha'); BCChart.addIndicator('RSI', { length: 21 }); BCChart.addIndicator('EMA'); const q = BCChart.pane; const b = q.bars; q.drawings.add({ type: 'tline', pts: [{ t: b[b.length - 40].time, p: b[b.length - 40].close }, { t: b[b.length - 5].time, p: b[b.length - 5].close }] }); });
    const url = await p.evaluate(() => BCChart.shareUrl());
    check('share link carries sym, tf, chart type, indicators (changed params only) and drawings', /sym=BTCUSDT/.test(url) && /tf=4h/.test(url) && /cs=ha/.test(url) && /inds=/.test(url) && /draws=/.test(url), url);
    const ctx2 = await newCtx(); const p2 = await ctx2.newPage(); watch(p2, 'share');
    await p2.goto(url); await p2.waitForFunction(() => window.BCChart && BCChart.bars.length > 5, null, { timeout: 30000 });
    const r = await p2.evaluate(() => ({ sym: BCChart.layout.sym, tf: BCChart.layout.tf, type: BCChart.layout.type, inds: BCChart.pane.cell.inds.map((x) => x.id + (x.id === 'RSI' ? x.params.length : '')).join(), draws: BCChart.drawings.list.map((d) => d.type).join(), q: location.search }));
    check('opening the link restores the chart once and cleans the URL (#57 / DELTA #13)', r.sym === 'BTCUSDT' && r.tf === '4h' && r.type === 'ha' && /RSI21/.test(r.inds) && /EMA/.test(r.inds) && r.draws === 'tline' && !/inds|draws|cs=/.test(r.q), r);
    await ctx2.close();
    await p.evaluate(() => { BCChart.setType('candles'); const q = BCChart.pane; q.cell.inds = q.cell.inds.filter((x) => x.id === 'VOL'); q.rebuildIndicators(); q.drawings.clear(); });
  });

  await step('view', async () => {
    await p.evaluate(() => { BCChart.setSymbol('ETHUSDT'); BCChart.setTf('1h'); }); await waitPane(); await sleep(700);
    await p.evaluate(() => { const n = BCChart.pane.disp.length; BCChart.chart.timeScale().setVisibleLogicalRange({ from: n - 1 - 60 - 45, to: n - 1 - 60 }); });
    await sleep(900);
    const v = await p.evaluate(() => BCChart.pane.cell.view);
    await p.evaluate(() => BCChart.setSymbol('BTCUSDT')); await waitPane();
    await p.evaluate(() => BCChart.setSymbol('ETHUSDT')); await waitPane(); await sleep(200);
    const r = await p.evaluate(() => { const lr = BCChart.chart.timeScale().getVisibleLogicalRange(); const n = BCChart.pane.disp.length; return { span: lr.to - lr.from, off: n - 1 - lr.to }; });
    check('per-pane zoom / scroll memory per symbol · TF · type (bars from the right edge + span) (DELTA #13)', v && v.k === 'ETHUSDT|1h|candles' && Math.abs(v.span - 45) < 1 && Math.abs(r.span - 45) < 1.5 && Math.abs(r.off - 60) < 1.5, { v, r });
  });

  await step('settings2', async () => {
    await p.evaluate(() => { BCChart.setSymbol('BTCUSDT'); BCChart.setTf('1h'); }); await waitPane();
    await p.click('#ch-settings-btn'); await p.click('[data-tab=cd]');
    await p.evaluate(() => { const el = document.querySelector('[data-col="volUp"]'); el.value = '#123abc'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.click('[data-tab=ot]'); await p.uncheck('#cs-clock'); await p.click('#ch-sf button[type=submit]'); await sleep(200);
    const s = await p.evaluate(() => { const rt = [...BCChart.pane.ind.values()].find((x) => x.inst.id === 'VOL'); const k = BCChart.bars.findIndex((b, i) => i > 10 && b.close >= b.open); const d = rt.series.vol.data(); const pt = d.find((x) => x.time === BCChart.bars[k].time); return { volUp: BCChart.pane.cell.s.volUp, col: pt && pt.color, clock: document.getElementById('ch-clock').hidden, saved: BCChart.state.clockOn }; });
    check('settings: volume up/down colours drive the volume bars; clock toggle hides the clock (#32)', s.volUp === '#123abc' && s.col === '#123abc' && s.clock && s.saved === false, s);
    await p.evaluate(() => { BCChart.pane.cell.s.volUp = ''; BCChart.state.clockOn = true; BCChart.pane.applySettings(); document.getElementById('ch-clock').hidden = false; });
    await p.click('#ch-settings-btn'); await p.click('[data-preset="light"]'); await p.click('[data-defaulttheme]'); await p.click('#ch-sf [data-close]');
    await p.evaluate(() => { delete BCChart.state.cells[1].seen; BCChart.state.cells[1].s.bg = ''; BCChart.setTemplate('2v'); }); await waitAll();
    const d = await p.evaluate(() => ({ def: BCChart.state.defaultTheme && BCChart.state.defaultTheme.bg, c1: BCChart.state.cells[1].s.bg, seen: BCChart.state.cells[1].seen, c0: BCChart.state.cells[0].s.bg }));
    check('"Set as default" applies to new panes (the default theme is read when a never-shown pane opens) (#32)', d.def === '#ffffff' && d.c1 === '#ffffff' && d.seen === 1 && d.c0 === '', d);
    await p.evaluate(() => { BCChart.state.cells[0].s.bg = '#0b0b0c'; BCChart.panes[0].applySettings(); BCChart.state.active = 0; BCChart.syncThemeAll(); });
    check('context menu "Sync theme to every chart" copies the theme to all panes (AUTH-4)', await p.evaluate(() => BCChart.state.cells.every((c) => c.s.bg === '#0b0b0c')));
    await p.evaluate(() => { BCChart.state.defaultTheme = null; BCChart.state.cells.forEach((c) => { c.s.bg = ''; }); BCChart.setTemplate('1'); BCChart.pane.applySettings(); }); await waitPane();
  });

  await step('fxhours', async () => {
    const f = await p.evaluate(() => {
      const X = BCPine; const U = (y, m, d, h, mi = 0) => Date.UTC(y, m, d, h, mi) / 1000;
      return {
        winterFriClose: X.fxOpen(U(2026, 11, 4, 21, 59)) === true && X.fxOpen(U(2026, 11, 4, 22, 0)) === false,
        sat: X.fxOpen(U(2026, 11, 5, 12)) === false, sunOpen: X.fxOpen(U(2026, 11, 6, 21, 59)) === false && X.fxOpen(U(2026, 11, 6, 22, 0)) === true,
        summerFriClose: X.fxOpen(U(2026, 6, 10, 20, 59)) === true && X.fxOpen(U(2026, 6, 10, 21, 0)) === false,
        dailyCd: X.fxCountdown(86400, U(2026, 11, 7, 12)) === 10 * 3600 && X.fxCountdown(86400, U(2026, 6, 7, 12)) === 9 * 3600,
        nextChange: new Date(X.fxNextChange(U(2026, 11, 2, 12)) * 1000).toISOString(),
      };
    });
    check('forex sessions: closed Fri 17:00 → Sun 17:00 New York (DST-aware), daily bar countdown to 17:00 NY', f.winterFriClose && f.sat && f.sunOpen && f.summerFriClose && f.dailyCd && f.nextChange === '2026-12-04T22:00:00.000Z', f);
    await p.evaluate(() => { BCChart.setSymbol('XAUUSD'); BCChart.setTf('1h'); }); await waitPane(); await sleep(1300);
    const g = await p.evaluate(() => { const q = BCChart.pane; const now = Date.now() / 1000; const open = BCPine.fxOpen(now); const closedBars = q.bars.filter((b) => !BCPine.fxOpen(b.time + 1800)).length; return { kind: q.sessionKind(), open, cd: !q.el.querySelector('.ch-countdown').hidden, live: q.sessionLive(now), closedBars, shade: q.cell.s.sessions !== false }; });
    check('XAUUSD is gated to forex hours: live dot / countdown only while the session is open; weekend bars shaded (DELTA #2)', g.kind === 'fx' && g.live === g.open && g.cd === g.open && g.shade, g);
  });

  await step('perf', async () => {
    await p.evaluate(() => { if (BCChart.layers) BCChart.layers.clearAll(); BCChart.setSymbol('BTCUSDT'); }); await p.evaluate(() => BCChart.setTf('1m')); await waitPane();
    await p.evaluate(() => BCChart.pane.load({ limit: 5000 })); await waitPane(null, 60000);
    const n = (await S()).bars;
    await p.evaluate(() => { ['EMA', 'BB', 'RSI', 'MACD', 'VWAP', 'SUPERTREND', 'ZIGZAG', 'RG_TREND'].forEach((id) => BCChart.addIndicator(id)); });
    const t = await p.evaluate(() => { const t0 = performance.now(); BCChart.pane.rebuildIndicators(); return performance.now() - t0; });
    const b = await chartBox();
    await p.mouse.move(b.x + b.w / 2, b.y + b.h / 2);
    await p.evaluate(() => { window.__fr = []; let last = performance.now(); const loop = (ts) => { window.__fr.push(ts - last); last = ts; if (window.__fr.length < 150) requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
    for (let k = 0; k < 20; k++) { await p.mouse.wheel(0, k % 2 ? -240 : 240); await p.mouse.move(b.x + b.w / 2 + (k % 5) * 30, b.y + b.h / 2 + (k % 3) * 20); }
    await p.evaluate(() => BCChart.chart.timeScale().setVisibleLogicalRange({ from: 0, to: BCChart.bars.length }));
    await sleep(1200);
    const fr = await p.evaluate(() => window.__fr.slice(5).sort((a, b) => a - b));
    const p95 = fr[Math.floor(fr.length * 0.95)] || 0, med = fr[Math.floor(fr.length / 2)] || 0;
    check(`performance: ${n} bars + 9 indicators — rebuild ${t.toFixed(0)} ms, frame median ${med.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms`, n >= 4500 && t < 600 && med < 20 && p95 < 50, { n, t, med, p95 });
    await p.screenshot({ path: path.join(OUT, 'perf-5000.png') });
    await p.evaluate(() => { const q = BCChart.pane; q.cell.inds = q.cell.inds.filter((x) => x.id === 'VOL'); q.rebuildIndicators(); });
  });

  await step('visibility', async () => {
    const r = await p.evaluate(async () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); await new Promise((x) => setTimeout(x, 300)); const closed = BCChartData.hubs.every((h) => !h.open); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); return closed; });
    check('page hidden → every WebSocket closed and polls stopped; visible → resumed (C-DATA-5)', r);
    await p.waitForFunction(() => BCChartData.hubs.some((h) => h.open), null, { timeout: 20000 });
  });

  await step('en', async () => {
    const pe = await ctx.newPage(); watch(pe, 'en');
    await pe.goto(BASE + '/en/tools/chart'); await pe.waitForFunction(() => window.BCChart && BCChart.bars.length > 5, null, { timeout: 30000 });
    check('EN page: English UI strings', await pe.evaluate(() => document.getElementById('ch-ind-btn').textContent.includes('Indicators') && document.querySelector('#ch-tools [data-tool="cursor"]').title.startsWith('Cursor')));
    await pe.close();
  });

  await step('mobile', async () => {
    const mctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const m = await mctx.newPage(); watch(m, 'mobile');
    await m.goto(BASE + '/vi/tools/chart'); await m.waitForFunction(() => window.BCChart && BCChart.bars.length > 5, null, { timeout: 30000 });
    const r = await m.evaluate(() => ({ sw: document.documentElement.scrollWidth, chips: getComputedStyle(document.getElementById('ch-wl-chips')).display, rail: getComputedStyle(document.getElementById('ch-tools')).display, fab: getComputedStyle(document.getElementById('ch-mtf-fab')).display, nav: getComputedStyle(document.querySelector('.ch-mnav')).display }));
    check('mobile 390: no horizontal scroll, chip watchlist, rail hidden, MTF pill, bottom nav (C-LAY-4)', r.sw <= 390 && r.chips === 'flex' && r.rail === 'none' && r.fab !== 'none' && r.nav !== 'none', r);
    await m.screenshot({ path: path.join(OUT, 'mobile-390.png') });
    await m.tap('.ch-mnav [data-m="draw"]'); await m.tap('#ch-tools [data-tool="tline"]');
    const b = await m.evaluate(() => { const r = BCChart.pane.chartEl.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    await m.touchscreen.tap(b.x + b.w * 0.3, b.y + b.h * 0.45); await sleep(80); await m.touchscreen.tap(b.x + b.w * 0.6, b.y + b.h * 0.3); await sleep(150);
    check('mobile: tool strip + tap-tap draws a trend line', await m.evaluate(() => BCChart.drawings.list.some((d) => d.type === 'tline')));
    await m.tap('#ch-mtf-fab'); await sleep(200);
    check('mobile: MTF pill opens the multi-timeframe sheet', await m.evaluate(() => document.querySelector('.ch-app').classList.contains('mtf-sheet')));
    await m.tap('#ch-mtf-fab');
    await m.tap('.ch-wchip[data-sym="EURUSD"]'); await m.waitForFunction(() => BCChart.layout.sym === 'EURUSD' && BCChart.bars.length > 5, null, { timeout: 30000 });
    check('mobile: chip strip switches symbol', true);
    await m.evaluate(() => BCChart.setTemplate('2h')); await m.evaluate(() => { BCChart.state.mobileN = 2; BCChart.renderGrid(); }); await sleep(500);
    check('mobile: stacked panes (mobileN) for multi-chart layouts', await m.evaluate(() => document.querySelectorAll('#ch-grid .ch-cell').length === 2 && document.documentElement.scrollWidth <= 390));
    await mctx.close();
  });

  check('never calls the Turtle backend', !turtle.length, turtle.slice(0, 3));
  if (rl.length) console.log('note: public API rate-limited (429) responses:', rl.length, [...new Set(rl)].slice(0, 4));
  check('no page errors / console errors across the run', !errs.length, errs.slice(0, 8));
  await browser.close();
}

(async () => {
  if (want('node')) phaseNode();
  if (!ONLY.length || ONLY.some((x) => x !== 'node')) await phaseBrowser();
  const fail = results.filter((r) => !r.pass);
  fs.writeFileSync(path.join(OUT, 'parity-results.json'), JSON.stringify({ date: new Date().toISOString(), pass: results.length - fail.length, fail: fail.length, results }, null, 1));
  console.log(`\n${results.length - fail.length}/${results.length} checks passed${fail.length ? ' — FAILED: ' + fail.map((f) => f.name).join(' | ') : ''}`);
  process.exit(fail.length ? 1 : 0);
})();
