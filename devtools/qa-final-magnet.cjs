// QA diagnostic for parity-chart C-DRAW-2 (magnet snap): shows the bar's O/H/L/C pixel rows next to the click point,
// to tell a product bug from a data-dependent test. Usage (from devtools/): node qa-final-magnet.cjs [port]
const { chromium } = require('playwright');
const PORT = process.argv[2] || 4341;
(async () => {
  const b = await chromium.launch({ headless: true });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) {} });
  const p = await ctx.newPage();
  await p.goto(`http://localhost:${PORT}/vi/tools/chart`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.BCChart && BCChart.pane && BCChart.pane.bars.length > 5 && BCChart.pane.el.querySelector('.ch-state').hidden, null, { timeout: 30000 });
  await p.click('#ch-tools [data-act="magnet"]');
  for (let run = 0; run < 3; run++) {
    const info = await p.evaluate((off) => {
      const q = BCChart.pane; const k = q.bars.length - 5; const bar = q.bars[k]; const r = q.chartEl.getBoundingClientRect();
      const ys = ['open', 'high', 'low', 'close'].map((f) => [f, bar[f], Math.round(q.drawings.coordOf(bar.time, bar[f]).y * 10) / 10]);
      const c = q.drawings.coordOf(bar.time, bar.high);
      return { n: q.bars.length, k, time: bar.time, ys, x: c.x + r.left, y: c.y + r.top + off, high: bar.high };
    }, Number(process.env.OFF || 6));
    await p.evaluate(() => BCChart.pickTool('hline'));
    await p.mouse.click(info.x, info.y);
    const got = await p.evaluate(() => { const l = BCChart.drawings.list; return { p: l[l.length - 1].pts[0].p, n: BCChart.pane.bars.length }; });
    console.log(JSON.stringify({ ...info, snapped: got.p, barsAfter: got.n, ok: Math.abs(got.p - info.high) < 1e-9 }));
  }
  await b.close();
})();
