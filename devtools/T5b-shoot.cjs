// Usage: node T5b-shoot.cjs <url> <outprefix> [widths=1440,390] [segH=1600]
const { chromium } = require('playwright');
(async () => {
  const [url, out, ws = '1440,390', seg = '1600'] = process.argv.slice(2);
  const browser = await chromium.launch();
  for (const w of ws.split(',').map(Number)) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(e => console.log('goto', e.message));
    for (let y = 0; y < 40000; y += 700) { await page.evaluate(y => window.scrollTo(0, y), y); await page.waitForTimeout(50); }
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(600);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    const S = Number(seg) * (w < 800 ? 1 : 1);
    let i = 0;
    for (let y = 0; y < h && i < 14; y += S, i++) {
      await page.screenshot({ path: `${out}-${w}-${i}.png`, fullPage: true, clip: { x: 0, y, width: w, height: Math.min(S, h - y) } });
    }
    console.log(w, 'height', h, 'scrollWidth', sw, 'segments', i);
    await page.close();
  }
  await browser.close();
})();
