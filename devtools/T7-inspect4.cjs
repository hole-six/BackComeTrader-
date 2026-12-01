const { chromium } = require('playwright');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T7-reader-app/shots';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/turtletrading\.vn/, async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const res = await route.fetch(); let body = await res.text();
    body = body.replace(/location\.replace\(\s*"https:\/\/app\.turtletrading\.vn/g, 'void("x');
    route.fulfill({ response: res, body, headers: { ...res.headers(), 'content-security-policy': '' } });
  });
  const p = await ctx.newPage();
  await p.goto('https://blog.turtletrading.vn/2026/10/toan-hoc-cua-trader?hubtheme=dark', { waitUntil: 'networkidle' });
  await p.screenshot({ path: OUT + '/src-post-top-1440.png' });
  const m = await p.evaluate(() => {
    const pick = (sel) => { const e = document.querySelector(sel); if (!e) return null; const c = getComputedStyle(e), r = e.getBoundingClientRect();
      return { sel, w: r.width, x: r.x, font: c.fontFamily, size: c.fontSize, lh: c.lineHeight, color: c.color, weight: c.fontWeight, bg: c.backgroundColor, cls: e.className }; };
    return ['main', 'article', 'article h1, h1', 'article p, .post-body p', 'aside', '.post-body', 'header'].map(pick);
  });
  console.log(JSON.stringify(m, null, 1));
  await p.goto('https://blog.turtletrading.vn/?hubtheme=light', { waitUntil: 'networkidle' });
  await p.screenshot({ path: OUT + '/src-blog-light-1440.png' });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto('https://blog.turtletrading.vn/2026/10/toan-hoc-cua-trader?hubtheme=dark', { waitUntil: 'networkidle' });
  await p.screenshot({ path: OUT + '/src-post-top-390.png' });
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto('https://wiki.turtletrading.vn/concepts/atr?hubtheme=dark', { waitUntil: 'networkidle' });
  await p.screenshot({ path: OUT + '/src-wiki-concept-1440.png' });
  await p.click('.readermode').catch(e => console.log('rm', e.message));
  await p.waitForTimeout(600);
  await p.screenshot({ path: OUT + '/src-wiki-reader-1440.png' });
  await p.click('.search-button').catch(e => console.log('sb', e.message));
  await p.keyboard.type('drawdown'); await p.waitForTimeout(1200);
  await p.screenshot({ path: OUT + '/src-wiki-search-1440.png' });
  await b.close();
})();
