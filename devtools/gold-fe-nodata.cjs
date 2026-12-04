// Gold hub front-end: degraded state when /data/gold/* is missing (serve with gold-fe-serve.cjs ... 4322 --no-data).
// Usage: node devtools/gold-fe-nodata.cjs <screenshot.png>
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { localStorage.setItem('bc_disc_v1', String(Date.now())); });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.goto('http://localhost:4322/vi/gia-vang'); await p.waitForTimeout(4000);
  console.log('status:', await p.textContent('[data-gd="status-t"]'));
  console.log('banner:', await p.isVisible('[data-gd="banner"]'), await p.textContent('[data-gd="banner"]'));
  console.log('tables:', await p.textContent('[data-gd="tables"]'));
  console.log('world:', await p.textContent('[data-gd="world-usd"]'));
  await p.locator('#bieu-do').scrollIntoViewIfNeeded(); await p.waitForTimeout(2500);
  console.log('chart msg:', await p.textContent('[data-gd="chart-msg"]'));
  await p.addStyleTag({ content: 'html{scroll-behavior:auto!important}#bc-rb{display:none!important}' });
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300);
  await p.screenshot({ path: process.argv[2], fullPage: false });
  console.log('errors:', errs); await b.close();
})();
