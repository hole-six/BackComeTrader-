// node T5b-el.cjs url outprefix width "sel1|sel2" -> scrolls each selector into view & screenshots viewport
const { chromium } = require('playwright');
(async () => {
  const [url, out, w = '1440', sels = ''] = process.argv.slice(2);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: +w, height: +w < 800 ? 844 : 900 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { try { localStorage.setItem('bc-disclaimer-ack', '1'); } catch (e) {} });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(e => console.log('goto', e.message));
  for (const name of [/đồng ý/i, /i agree|agree/i]) { const b = page.getByRole('button', { name }).first(); if (await b.count()) { await b.click().catch(()=>{}); await page.waitForTimeout(300); } }
  let i = 0;
  for (const s of sels.split('|').filter(Boolean)) {
    const el = page.locator(s).first();
    if (!(await el.count())) { console.log('missing', s); i++; continue; }
    await el.scrollIntoViewIfNeeded().catch(()=>{}); await page.evaluate(() => window.scrollBy(0, -120)); await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}-${w}-s${i}.png` }); i++;
  }
  await browser.close();
})();
