// Record a HAR for one URL inside the already-running promos CDP browser (port 9343): new context, then close the context only.
// Usage: node devtools/rea-promos-har.cjs <url> <out.har>
const { chromium } = require('playwright');
(async () => {
  const [url, out] = process.argv.slice(2);
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9343');
  const ctx = await browser.newContext({ recordHar: { path: out, content: 'omit' }, viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(e => console.error(e.message));
  await p.waitForTimeout(3000);
  await ctx.close();
  console.log('har', out);
  process.exit(0);
})();
