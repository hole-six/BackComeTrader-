const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('https://backcomtrader.vn/vi/tools/chart', { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(4000);
  await p.screenshot({ path: '../docs/research/chart-menu-issue.png' });
  const open = await p.evaluate(() => [...document.querySelectorAll('details[open], [aria-expanded="true"], .is-open, .open')].map(e => (e.className || e.tagName) + '|' + (e.id || '')).slice(0, 20));
  console.log(JSON.stringify(open));
  await b.close();
})();
