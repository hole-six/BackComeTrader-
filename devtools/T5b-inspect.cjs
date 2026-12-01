// node T5b-inspect.cjs url outprefix width ys [evalFile]
const { chromium } = require('playwright');
(async () => {
  const [url, out, w = '1440', ys = '0,3000', evalFile] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: +w, height: 900 } });
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(e => console.log('goto', e.message));
  const ok = page.getByRole('button', { name: /đồng ý|i agree|agree|accept/i }).first();
  if (await ok.count()) { await ok.click().catch(()=>{}); await page.waitForTimeout(400); }
  for (const y of ys.split(',').map(Number)) {
    await page.evaluate(y => window.scrollTo(0, y), y); await page.waitForTimeout(900);
    await page.screenshot({ path: `${out}-${w}-y${y}.png` });
  }
  if (evalFile) { const fn = require('fs').readFileSync(evalFile, 'utf8'); console.log(JSON.stringify(await page.evaluate(fn), null, 1)); }
  await browser.close();
})();
