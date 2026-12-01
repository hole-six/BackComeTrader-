const { chromium } = require('playwright');
(async () => {
  const b = await chromium.connectOverCDP('http://127.0.0.1:9350');
  const t = b.contexts().flatMap(c => c.pages()).find(p => /turtletrading.*chart/.test(p.url()));
  await t.screenshot({ path: '../docs/brand/muse/turtle-state.png' });
  const info = await t.evaluate(() => ({ ls: Object.keys(localStorage), txt: document.body.innerText.slice(0, 400) }));
  console.log(JSON.stringify(info).slice(0, 1200));
  process.exit(0);
})();
