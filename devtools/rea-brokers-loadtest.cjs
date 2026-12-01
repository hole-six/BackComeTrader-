// REA brokers area: check whether a fresh headless load of a page renders the full body.
// Usage: node devtools/rea-brokers-loadtest.cjs <url>
const { chromium } = require('playwright');
(async () => {
  const url = process.argv[2];
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const t0 = Date.now();
    const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch((e) => ({ err: e.message }));
    for (let i = 0; i < 10; i++) {
      const n = await page.evaluate(() => [document.body.innerHTML.length, document.querySelectorAll('button').length, document.title]);
      console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', resp && resp.status ? resp.status() : resp, n);
      if (n[0] > 50000) break;
      await page.waitForTimeout(1500);
    }
  } finally {
    await browser.close();
  }
})();
