// Launch a Chromium with a CDP port so REA can attach. Keeps running until killed.
// Usage: node devtools/rea-browser.cjs <cdpPort> <url> [width] [height]
const { chromium } = require('playwright');
(async () => {
  const [port = '9333', url = 'about:blank', w = '1440', h = '900'] = process.argv.slice(2);
  const browser = await chromium.launch({ args: [`--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1'] });
  const page = await browser.newPage({ viewport: { width: +w, height: +h } });
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
  console.log(`CDP ready on http://127.0.0.1:${port} -> ${url}`);
  setInterval(() => {}, 1 << 30);
})();
