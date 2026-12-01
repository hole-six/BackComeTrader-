// Connect to the blog research browser on CDP 9345 and run an eval file on a URL.
// node devtools/rea-blog-probe.cjs <url|-> <evalFile> [width] [scrollSteps]
const { chromium } = require('playwright');
(async () => {
  const [url, evalFile, w = '1440', steps = '0'] = process.argv.slice(2);
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9345');
  const ctx = browser.contexts()[0];
  const page = ctx.pages()[0];
  await page.setViewportSize({ width: +w, height: 900 });
  if (url !== '-') await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(e => console.error('goto', e.message));
  for (let i = 0; i < +steps; i++) { await page.mouse.wheel(0, 1200); await page.waitForTimeout(250); }
  const fn = require('fs').readFileSync(evalFile, 'utf8');
  const r = await page.evaluate(fn);
  console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1));
  await browser.close().catch(()=>{}); // disconnect only
})();
