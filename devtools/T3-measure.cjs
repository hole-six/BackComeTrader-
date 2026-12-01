// T3: print computed styles for selectors on a URL. node T3-measure.cjs <url> <width> "<sel1>" "<sel2>" ...
const { chromium } = require('playwright');
(async () => {
  const [url, w, ...sels] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: Number(w), height: 900 } });
  await p.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(500);
  for (const s of sels) {
    const r = await p.evaluate((s) => {
      const el = document.querySelector(s); if (!el) return 'missing';
      const c = getComputedStyle(el), bb = el.getBoundingClientRect();
      return { font: c.fontFamily.slice(0, 40), size: c.fontSize, lh: c.lineHeight, ls: c.letterSpacing, w: c.fontWeight, color: c.color, bg: c.backgroundColor, pad: c.padding, rect: [Math.round(bb.x), Math.round(bb.y), Math.round(bb.width), Math.round(bb.height)], text: (el.textContent || '').trim().slice(0, 40) };
    }, s);
    console.log(s, JSON.stringify(r));
  }
  const fonts = await p.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family + ' ' + f.weight).slice(0, 12));
  console.log('fonts', fonts.join(', '));
  await b.close();
})();
