// Record a HAR of the tool pages inside the EXISTING CDP browser (new context, same browser process).
// Usage: node devtools/rea-tools-har.cjs <port> <out.har>
const { chromium } = require('playwright');
(async () => {
  const [port, out] = process.argv.slice(2);
  const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const ctx = await b.newContext({ recordHar: { path: out, content: 'embed', urlFilter: /backcom\.io\/(api|vi|en)\b/ }, viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const go = async (u) => { await page.goto(u, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {}); await page.waitForTimeout(1200); };
  const clickJs = async (sel) => { try { await page.locator(sel).first().evaluate((e) => e.click()); } catch {} await page.waitForTimeout(1200); };
  await go('https://backcom.io/vi/tools');
  await go('https://backcom.io/en/tools');
  await go('https://backcom.io/en/tools/economic-calendar');
  for (let i = 0; i < 5; i++) await clickJs('button[aria-label="Next week"]');
  await go('https://backcom.io/vi/tools/economic-calendar');
  for (let i = 0; i < 5; i++) await clickJs('button[aria-label="Tuần sau"]');
  await go('https://backcom.io/vi/tools/position-size-calculator');
  await go('https://backcom.io/en/tools/forex-market-hours');
  await go('https://backcom.io/en/tools/fear-greed-index');
  await go('https://backcom.io/en/tools/candlestick-patterns');
  await go('https://backcom.io/en/tools/account-checker');
  await ctx.close();
  console.log('har written', out);
  process.exit(0);
})();
