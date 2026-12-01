// Research helper (turtle-apps): record a HAR (no bodies) of the chart app inside the existing CDP browser
// (new context, closed afterwards). Harmless clicks only. Usage: node devtools/rea-turtle-apps-har.cjs <port> <out.har>
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const [port, out] = process.argv.slice(2);
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', recordHar: { path: out, content: 'omit' } });
  await ctx.route(/^https:\/\/chart\.turtletrading\.vn\/.*/, async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const resp = await route.fetch(); let body = await resp.text();
    body = body.replace(/if\(window\.top!==window\.self\)return;/g, 'return;');
    const headers = { ...resp.headers() }; delete headers['content-security-policy']; delete headers['content-length']; delete headers['content-encoding'];
    await route.fulfill({ status: resp.status(), headers, body });
  });
  const page = await ctx.newPage();
  await page.goto('https://chart.turtletrading.vn/?sym=XAUUSD&tf=1m&hubtheme=dark', { waitUntil: 'domcontentloaded' });
  await sleep(10000);
  await page.click("#p2-tf button[data-tf='1h']").catch(() => {}); await sleep(3000);
  await page.click('#p2-symbtn').catch(() => {}); await page.fill('#sym-search-input', 'ETH').catch(() => {}); await sleep(600);
  await page.click("#sym-search-dropdown .symres-row[data-sym='ETH']").catch(() => {}); await sleep(5000);
  await page.keyboard.press('ArrowDown').catch(() => {}); await sleep(4000);
  await ctx.close();
  console.log('har', out);
  process.exit(0);
})();
