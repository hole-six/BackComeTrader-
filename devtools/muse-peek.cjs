const { chromium } = require('playwright');
(async () => {
  const b = await chromium.connectOverCDP('http://127.0.0.1:9350');
  const pages = b.contexts().flatMap(c => c.pages());
  const m = pages.find(p => /muse\.ai|meta\.ai/.test(p.url()));
  await m.screenshot({ path: '../docs/brand/muse/peek.png' });
  const txt = await m.evaluate(() => document.body.innerText.slice(0, 1500));
  console.log(txt);
  process.exit(0);
})();
