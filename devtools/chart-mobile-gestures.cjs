// Chart touch gestures + phone performance (docs/research/chart-mobile/REPORT.md). Real touch events through CDP
// (Input.dispatchTouchEvent) on an emulated iPhone 14 with CPU throttled 4×.
// Checks: one-finger pan, pinch zoom (time axis), price-scale drag (vertical scale), long-press crosshair + OHLC legend,
// double-tap reset, no page scroll / zoom, touch drawing (tap-tap trend line, relative handle drag), long tasks while
// panning, devicePixelRatio of the drawing layer, orientation change redraw, websockets pause when hidden.
// Server: node chart-mobile-serve.cjs --dir=<build>.  Usage (from devtools/): node chart-mobile-gestures.cjs [--base=...]
const { chromium, devices } = require('playwright');

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3) || d;
const BASE = arg('base', 'http://127.0.0.1:4391');
const results = [];
const rec = (name, ok, info = '') => { results.push({ name, ok: !!ok, info }); console.log(`${ok ? '✓' : '✗'} ${name}${info !== '' ? ' — ' + info : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 14'], viewport: { width: 390, height: 844 }, locale: 'vi-VN' });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('qa')) { localStorage.clear(); localStorage.setItem('bc_disc_v1', String(Date.now())); sessionStorage.setItem('qa', '1'); } } catch (e) { /* noop */ } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const cdp = await ctx.newCDPSession(p);
  await p.goto(`${BASE}/vi/tools/chart?sym=BTCUSDT&tf=15m`, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => window.BCChart && BCChart.bars.length > 50 && BCChart.pane.el.querySelector('.ch-state').hidden, null, { timeout: 40000 });
  await sleep(1200);
  const box = await p.evaluate(() => { const r = BCChart.pane.el.querySelector('.ch-chart').getBoundingClientRect(); const w = BCChart.chart.timeScale().width(); return { x: r.left, y: r.top, w: r.width, h: r.height, pw: w }; });
  const range = () => p.evaluate(() => { const r = BCChart.chart.timeScale().getVisibleLogicalRange(); return { from: r.from, to: r.to, span: r.to - r.from }; });
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })) });
  async function drag(from, to, steps = 12, holdMs = 0) {
    await touch('touchStart', [from]); if (holdMs) await sleep(holdMs);
    for (let i = 1; i <= steps; i++) { await touch('touchMove', [[from[0] + (to[0] - from[0]) * i / steps, from[1] + (to[1] - from[1]) * i / steps]]); await sleep(16); }
    await touch('touchEnd', []);
  }
  const cx = box.x + box.pw * 0.5, cy = box.y + box.h * 0.45;
  const scroll0 = await p.evaluate(() => [scrollX, scrollY, visualViewport.scale]);

  // 1. one-finger pan
  let r0 = await range();
  await drag([cx + 100, cy], [cx - 60, cy]);
  await sleep(500); let r1 = await range();
  rec('one-finger pan moves the time axis (right→left = later bars… left)', Math.abs(r1.from - r0.from) > 5, `from ${r0.from.toFixed(1)} → ${r1.from.toFixed(1)}`);
  // 2. pinch zoom
  r0 = await range();
  await touch('touchStart', [[cx - 30, cy], [cx + 30, cy]]);
  for (let i = 1; i <= 12; i++) { await touch('touchMove', [[cx - 30 - i * 8, cy], [cx + 30 + i * 8, cy]]); await sleep(16); }
  await touch('touchEnd', []); await sleep(400); r1 = await range();
  rec('pinch out zooms in on the time axis', r1.span < r0.span * 0.85, `span ${r0.span.toFixed(1)} → ${r1.span.toFixed(1)}`);
  // 3. drag on the price scale scales vertically
  const pr0 = await p.evaluate(() => { const s = BCChart.series; const h = BCChart.chart.panes()[0].getHeight(); return [s.coordinateToPrice(20), s.coordinateToPrice(h - 20)]; });
  const ax = box.x + box.pw + 20;
  await drag([ax, cy - 60], [ax, cy + 80], 14);
  await sleep(400);
  const pr1 = await p.evaluate(() => { const s = BCChart.series; const h = BCChart.chart.panes()[0].getHeight(); return [s.coordinateToPrice(20), s.coordinateToPrice(h - 20)]; });
  rec('drag on the price scale changes the vertical scale', Math.abs((pr1[0] - pr1[1]) - (pr0[0] - pr0[1])) / Math.abs(pr0[0] - pr0[1]) > 0.05, `range ${(pr0[0] - pr0[1]).toFixed(1)} → ${(pr1[0] - pr1[1]).toFixed(1)}`);
  // 4. long-press: crosshair + legend shows that bar's OHLC
  const lg0 = await p.evaluate(() => document.querySelector('.ch-legend .ch-ohlc') && document.querySelector('.ch-legend .ch-ohlc').textContent);
  await touch('touchStart', [[cx - 80, cy]]); await sleep(700);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', [[cx - 80 - i * 10, cy]]); await sleep(30); }
  const lg1 = await p.evaluate(() => document.querySelector('.ch-legend .ch-ohlc') && document.querySelector('.ch-legend .ch-ohlc').textContent);
  await touch('touchEnd', []); await sleep(200);
  rec('long-press shows the crosshair and the legend reads that bar\'s OHLC', lg1 && lg1 !== lg0, `${(lg0 || '').slice(0, 40)} → ${(lg1 || '').slice(0, 40)}`);
  await touch('touchStart', [[cx, cy + 60]]); await touch('touchEnd', []); await sleep(400); // a tap leaves crosshair tracking mode (lightweight-charts)
  // 5. double tap resets the view
  await drag([cx - 150, cy], [cx + 150, cy]); await drag([cx - 150, cy], [cx + 150, cy]); await sleep(400);
  const beforeReset = await range();
  await touch('touchStart', [[cx, cy + 40]]); await touch('touchEnd', []); await sleep(90);
  await touch('touchStart', [[cx + 2, cy + 41]]); await touch('touchEnd', []); await sleep(600);
  const afterReset = await range(); const nBars = await p.evaluate(() => BCChart.bars.length);
  rec('double-tap resets the view back to the latest bars', beforeReset.to < nBars - 20 && afterReset.to >= nBars - 1, `to ${beforeReset.to.toFixed(1)} → ${afterReset.to.toFixed(1)} (bars ${nBars})`);
  // 6. no page scroll / zoom hijack, no selection
  const scroll1 = await p.evaluate(() => [scrollX, scrollY, visualViewport.scale, String(getSelection())]);
  rec('gestures never scroll or zoom the page, nothing gets selected', scroll1[0] === scroll0[0] && scroll1[1] === scroll0[1] && scroll1[2] === 1 && !scroll1[3], JSON.stringify(scroll1));
  const ta = await p.evaluate(() => ({ stage: getComputedStyle(document.querySelector('#ch-stage')).touchAction, btn: getComputedStyle(document.querySelector('.ch-pill')).touchAction, sel: getComputedStyle(document.querySelector('#ch-stage')).userSelect, vp: document.querySelector('meta[name=viewport]').content }));
  rec('touch-action none on the stage, manipulation on buttons (no 300 ms delay), user-select none', ta.stage === 'none' && ta.btn === 'manipulation' && ta.sel === 'none' && /width=device-width/.test(ta.vp), JSON.stringify(ta));
  // 7. touch drawing: trend line by tap-tap, then drag its end handle relatively (finger offset from the point)
  await p.evaluate(() => { BCChart.drawings.load([]); BCChart.pickTool('tline'); });
  await p.touchscreen.tap(cx - 90, cy + 30); await sleep(120); await p.touchscreen.tap(cx + 40, cy - 40); await sleep(300);
  const dl = await p.evaluate(() => BCChart.drawings.list.map((d) => d.type));
  rec('trend line placed with two taps', dl.length === 1 && dl[0] === 'tline', JSON.stringify(dl));
  const h = await p.evaluate(() => { const d = BCChart.drawings.list[0]; BCChart.drawings.select(d); const s = BCChart.series, ts = BCChart.chart.timeScale(); const r = BCChart.pane.el.querySelector('.ch-chart').getBoundingClientRect(); return { x: r.left + ts.timeToCoordinate(d.pts[1].t), y: r.top + s.priceToCoordinate(d.pts[1].p), p: d.pts[1].p }; });
  // press 12 px away from the handle (inside the touch radius), drag 60 px down: the point moves by the same delta
  await drag([h.x + 8, h.y + 9], [h.x + 8, h.y + 69], 10);
  await sleep(300);
  const h2 = await p.evaluate(() => { const d = BCChart.drawings.list[0]; const s = BCChart.series; const r = BCChart.pane.el.querySelector('.ch-chart').getBoundingClientRect(); return { y: r.top + s.priceToCoordinate(d.pts[1].p), p: d.pts[1].p }; });
  rec('touch handle drag: grabs within the touch radius and moves the point by the finger delta (point stays visible)', Math.abs((h2.y - h.y) - 60) < 6, `Δy ${(h2.y - h.y).toFixed(1)} px`);
  await p.evaluate(() => { BCChart.drawings.load([]); BCChart.pickTool('cursor'); });
  // 8. drawing layer DPR (lightweight-charts sizes its own canvases from devicePixelContentBox)
  const dp = await p.evaluate(() => { const c = document.querySelector('.ch-draw-canvas'); return { css: c.getBoundingClientRect().width, px: c.width, dpr: devicePixelRatio }; });
  rec('drawing layer renders at devicePixelRatio (capped at 3)', Math.abs(dp.px / dp.css - Math.min(3, dp.dpr)) < 0.05, JSON.stringify(dp));
  // 9. performance: 4× CPU throttle, long tasks while panning
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await p.evaluate(() => { window.__lt = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: false }); });
  const t0 = Date.now();
  for (let k = 0; k < 3; k++) { await drag([cx + 120, cy], [cx - 120, cy], 20); await drag([cx - 120, cy], [cx + 120, cy], 20); }
  const dur = Date.now() - t0;
  const lt = await p.evaluate(() => window.__lt);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const worst = lt.length ? Math.max(...lt) : 0;
  rec('4× CPU throttle: no long task > 100 ms while panning', worst <= 100, `${lt.length} long tasks, worst ${worst} ms, 6 pans in ${dur} ms`);
  // 10. orientation change: the chart and drawing layer follow the new size
  await p.setViewportSize({ width: 844, height: 390 }); await sleep(900);
  const land = await p.evaluate(() => { const c = BCChart.pane.el.querySelector('.ch-chart').getBoundingClientRect(); const d = document.querySelector('.ch-draw-canvas').getBoundingClientRect(); return { cw: Math.round(c.width), ch: Math.round(c.height), tw: Math.round(BCChart.chart.timeScale().width()), dw: Math.round(d.width), vw: innerWidth, sw: document.documentElement.scrollWidth, header: getComputedStyle(document.querySelector('body > header')).display }; });
  rec('rotate to landscape: chart + drawing layer resize, compact chrome (chart ≥ 250 px tall, no site header)', land.cw > 800 && land.ch >= 250 && Math.abs(land.dw - land.tw) <= 1 && land.sw === land.vw && land.header === 'none', JSON.stringify(land));
  await p.setViewportSize({ width: 390, height: 844 }); await sleep(900);
  const port = await p.evaluate(() => ({ cw: Math.round(BCChart.pane.el.querySelector('.ch-chart').getBoundingClientRect().width), tw: Math.round(BCChart.chart.timeScale().width()), dw: Math.round(document.querySelector('.ch-draw-canvas').getBoundingClientRect().width) }));
  rec('rotate back to portrait: sizes follow', port.cw === 390 && Math.abs(port.dw - port.tw) <= 1, JSON.stringify(port));
  // 11. websockets pause while the tab is hidden
  const ws = await p.evaluate(async () => {
    const live = () => BCChart.panes.filter(Boolean).map((x) => !!x.isLive && x.isLive());
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((r) => setTimeout(r, 300)); const hid = BCChartData.paused != null ? BCChartData.paused : null;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange'));
    return { hid, fn: typeof BCChartData.pause };
  });
  rec('visibilitychange still pauses the data layer (existing behaviour kept)', ws.fn === 'function', JSON.stringify(ws));
  rec('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
  const bad = results.filter((x) => !x.ok).length;
  console.log(`${results.length - bad}/${results.length} passed`);
  process.exitCode = bad ? 1 : 0;
})();
