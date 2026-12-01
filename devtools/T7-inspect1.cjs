const { chromium } = require('playwright');
const fs = require('fs');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T7-reader-app';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const reqs = [];
  p.on('request', r => { if (!/\.(png|jpg|webp|woff2?|css|svg|ico)(\?|$)/.test(r.url())) reqs.push(r.method() + ' ' + r.resourceType() + ' ' + r.url()); });
  await p.goto(process.argv[2] || 'https://app.turtletrading.vn/blog?hubtheme=dark', { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForTimeout(3000);
  await p.screenshot({ path: OUT + '/shots/src-hub-1440.png', fullPage: true });
  const info = await p.evaluate(() => ({
    title: document.title,
    text: document.body.innerText.slice(0, 6000),
    links: [...document.querySelectorAll('a')].map(a => a.href + ' | ' + a.innerText.trim().slice(0, 60)).slice(0, 200),
    buttons: [...document.querySelectorAll('button')].map(a => (a.getAttribute('aria-label') || '') + ' | ' + a.innerText.trim().slice(0, 40)).slice(0, 100),
  }));
  fs.writeFileSync(OUT + '/hub-info.json', JSON.stringify({ info, reqs }, null, 1));
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: OUT + '/shots/src-hub-390.png', fullPage: true });
  await b.close();
})();
