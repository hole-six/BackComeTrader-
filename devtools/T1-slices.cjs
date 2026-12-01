// usage: node T1-slices.cjs <url> <name> <width> [sliceH]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const [url, name, w = '1440', sh = '1600'] = process.argv.slice(2);
  const out = path.join(__dirname, '..', 'docs', 'research', 'T1-home-static', 'shots');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: +w, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('bc-risk-ack', '1'); } catch (e) {} });
  const page = await ctx.newPage();
  try { await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }); } catch (e) { console.log('timeout'); }
  await page.waitForTimeout(500);
  for (let i = 0; i < 40; i++) { const done = await page.evaluate((i) => { window.scrollTo(0, i * 500); return window.scrollY + innerHeight >= document.documentElement.scrollHeight; }, i); await page.waitForTimeout(150); if (done) break; }
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(800);
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  let n = 0;
  for (let y = 0; y < H; y += +sh) {
    const f = path.join(out, `${name}-${String(n++).padStart(2, '0')}.png`);
    await page.screenshot({ path: f, fullPage: true, clip: { x: 0, y, width: +w, height: Math.min(+sh, H - y) } });
  }
  console.log(name, H, n);
  await browser.close();
})();
