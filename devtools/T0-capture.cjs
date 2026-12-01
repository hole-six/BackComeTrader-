// Capture source header/footer HTML + screenshots. usage: node T0-capture.cjs <url> <tag>
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const OUT = path.join(__dirname, '../docs/research/T0-foundation');
(async () => {
  const url = process.argv[2] || 'https://backcom.io/vi'; const tag = process.argv[3] || 'vi';
  const b = await chromium.launch();
  for (const [w, h, n] of [[1440, 900, 'd'], [390, 844, 'm']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    await p.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${OUT}/shots/src-${tag}-${n}-top.png` });
    if (n === 'd') {
      const hdr = await p.evaluate(() => document.querySelector('header')?.outerHTML || '');
      const ftr = await p.evaluate(() => document.querySelector('footer')?.outerHTML || '');
      fs.writeFileSync(`${OUT}/src/${tag}-header.html`, hdr);
      fs.writeFileSync(`${OUT}/src/${tag}-footer.html`, ftr);
      const body = await p.evaluate(() => document.body.outerHTML);
      fs.writeFileSync(`${OUT}/src/${tag}-body-rendered.html`, body);
    }
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${OUT}/shots/src-${tag}-${n}-bottom.png` });
    const fh = await p.evaluate(() => { const f = document.querySelector('footer'); return f ? f.getBoundingClientRect().height : 0; });
    const f = await p.$('footer'); if (f) await f.screenshot({ path: `${OUT}/shots/src-${tag}-${n}-footer.png` });
    console.log(n, 'footer h', fh);
    await ctx.close();
  }
  await b.close();
})();
