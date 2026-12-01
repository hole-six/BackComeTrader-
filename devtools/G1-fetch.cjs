// G1-entity-facts: open URLs in Chromium, save rendered innerText (+ final URL/status) for fact extraction.
// Usage: node G1-fetch.cjs <outDir> <url> [url...]   (or: node G1-fetch.cjs <outDir> @listfile)
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
(async () => {
  const [outDir, ...rest] = process.argv.slice(2);
  let urls = rest.flatMap(a => a.startsWith('@') ? fs.readFileSync(a.slice(1), 'utf8').split(/\r?\n/).filter(Boolean) : [a]);
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ headless: true, args: ['--disable-blink-features=AutomationControlled'] });
  const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1366, height: 900 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' });
  const wait = Number(process.env.WAIT || 2500);
  const conc = Number(process.env.CONC || 4);
  let i = 0;
  async function worker() {
    while (i < urls.length) {
      const url = urls[i++];
      const name = url.replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '_').slice(0, 150) + '.txt';
      const page = await ctx.newPage();
      let status = 0, text = '';
      try {
        const r = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
        status = r ? r.status() : 0;
        await page.waitForTimeout(wait);
        if (process.env.EXPAND) { // open <details>, accordions
          await page.evaluate(() => { document.querySelectorAll('details').forEach(d => d.open = true); });
        }
        text = await page.evaluate(() => document.body ? document.body.innerText : '');
      } catch (e) { text = 'ERROR ' + e.message; }
      const out = `URL: ${url}\nFINAL: ${page.url()}\nSTATUS: ${status}\nTITLE: ${await page.title().catch(()=> '')}\n\n${text}`;
      fs.writeFileSync(path.join(outDir, name), out);
      console.log(status, text.length, url, '->', name);
      await page.close();
    }
  }
  await Promise.all(Array.from({ length: conc }, worker));
  await browser.close();
})();
