// Record a HAR of the blog flows (one browser, closed at the end). node devtools/rea-blog-har.cjs <out.har>
const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordHar: { path: out, content: 'omit', mode: 'full' } });
  const page = await ctx.newPage();
  const go = async u => { await page.goto(u, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {}); for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, 1500); await page.waitForTimeout(200); } await page.waitForTimeout(800); };
  await go('https://backcom.io/vi/blog');
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(500); await page.fill('form.bcb-hero-search input[name=q]', 'MT5', { timeout: 10000 }).then(() => Promise.all([page.waitForLoadState('load'), page.press('form.bcb-hero-search input[name=q]', 'Enter')])).catch(() => go('https://backcom.io/vi/blog?q=MT5')); await page.waitForTimeout(1500);
  await go('https://backcom.io/vi/blog/kien-thuc?thi-truong=crypto');
  await go('https://backcom.io/vi/author/mrdat/page/2');
  await go('https://backcom.io/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong');
  await go('https://backcom.io/en/exness-trading-fees');
  await go('https://backcom.io/en/exness-review');
  await go('https://backcom.io/vi/expectancy-la-gi-trong-trading-cong-thuc');
  await ctx.close(); await browser.close();
  console.log('har written', out);
})();
