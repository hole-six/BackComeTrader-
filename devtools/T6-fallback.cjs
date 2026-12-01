// Checks the XAUUSD -> PAXGUSDT fallback when Hyperliquid is unreachable, plus EN + light theme render.
const { chromium } = require('playwright');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T6-chart-app/';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) {} });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  await p.route(/hyperliquid\.xyz/, (r) => r.abort());
  await p.goto('http://localhost:4306/en/tools/chart?sym=XAUUSD&tf=15m');
  await p.waitForFunction(() => window.BCChart && BCChart.bars.length > 5, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  console.log('fallback feed', await p.evaluate(() => JSON.stringify(BCChartData.feedOf(BCChartData.resolve('XAUUSD')))));
  console.log('legend', await p.evaluate(() => document.querySelector('.ch-lhead').innerText.replace(/\n/g, ' ')), '| status', await p.evaluate(() => document.getElementById('ch-src').innerText));
  await p.screenshot({ path: OUT + 'local-fallback.png' });
  const q = await (await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' })).newPage();
  await q.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc-theme', 'light'); } catch (e) {} });
  await q.goto('http://localhost:4306/en/tools/chart?sym=ETHUSDT&tf=4h');
  await q.waitForFunction(() => window.BCChart && BCChart.bars.length > 5, null, { timeout: 30000 });
  await q.evaluate(() => { BCChart.addIndicator('BB'); BCChart.addIndicator('MACD'); });
  await q.waitForTimeout(1500);
  await q.screenshot({ path: OUT + 'local-en-light.png' });
  await b.close();
})();
