const { chromium } = require('playwright');
(async () => {
  const [, , url, sel] = process.argv;
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(url, { waitUntil: 'load', timeout: 90000 }); await p.waitForTimeout(1500);
  const r = await p.$$eval(sel, (els) => els.slice(0, 3).map((e) => { const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return { t: e.textContent.slice(0, 40), fs: c.fontSize, fw: c.fontWeight, ls: c.letterSpacing, lh: c.lineHeight, ff: c.fontFamily.slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) }; }));
  console.log(JSON.stringify(r)); await b.close();
})();
