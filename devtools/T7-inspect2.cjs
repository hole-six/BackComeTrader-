const { chromium } = require('playwright');
const fs = require('fs');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T7-reader-app';
const url = process.argv[2], name = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const reqs = [];
  p.on('request', r => { if (!/\.(png|jpg|jpeg|gif|webp|woff2?|svg|ico)(\?|$)|googleusercontent|cdn-cgi|analytics|telemetry|signals/.test(r.url())) reqs.push(r.method() + ' ' + r.resourceType() + ' ' + r.url()); });
  await p.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForTimeout(2000);
  await p.evaluate(async () => { for (let y = 0; y < (document.body?document.body.scrollHeight:0); y += 700) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); } window.scrollTo(0, 0); });
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${OUT}/shots/src-${name}-1440.png`, fullPage: true });
  const info = await p.evaluate(() => ({
    title: document.title,
    text: document.body.innerText.slice(0, 5000),
    links: [...new Set([...document.querySelectorAll('a')].map(a => a.href + ' | ' + a.innerText.trim().replace(/\s+/g,' ').slice(0, 60)))].slice(0, 150),
    buttons: [...document.querySelectorAll('button')].map(a => (a.getAttribute('aria-label') || a.title || '') + ' | ' + a.innerText.trim().slice(0, 40) + ' #' + a.id + ' .' + a.className.toString().slice(0,40)).slice(0, 120),
    scripts: [...document.scripts].map(s => s.src || ('inline:' + s.textContent.length)),
    body: { font: getComputedStyle(document.body).fontFamily, bg: getComputedStyle(document.body).backgroundColor },
  }));
  fs.writeFileSync(`${OUT}/${name}-info.json`, JSON.stringify({ info, reqs }, null, 1));
  fs.writeFileSync(`${OUT}/${name}.html`, await p.content());
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${OUT}/shots/src-${name}-390.png`, fullPage: true });
  await b.close();
})();
