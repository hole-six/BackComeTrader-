// Navigate / evaluate in the existing CDP browser (port arg) without launching a new one.
// Usage: node devtools/rea-tools-nav.cjs <port> <url|-> [jsExpressionFile]
const { chromium } = require('playwright');
(async () => {
  const [port, url, jsFile] = process.argv.slice(2);
  const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const ctx = b.contexts()[0]; const page = ctx.pages()[0];
  if (url && url !== '-') { await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(e => console.error('goto', e.message)); }
  if (jsFile) { const src = require('fs').readFileSync(jsFile, 'utf8'); const r = await page.evaluate(src); console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1)); }
  else console.log('at', page.url());
  process.exit(0);
})();
