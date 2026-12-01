// usage: node T1-probe.cjs <url> <width> "<js expression returning JSON-able>"
const { chromium } = require('playwright');
(async () => {
  const [url, w, expr] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +w || 1440, height: 900 }, reducedMotion: 'reduce' });
  try { await p.goto(url, { waitUntil: 'networkidle', timeout: 45000 }); } catch (e) {}
  await p.waitForTimeout(500);
  const r = await p.evaluate(expr);
  console.log(JSON.stringify(r, null, 1));
  await b.close();
})();
