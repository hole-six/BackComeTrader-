const { chromium } = require('playwright');
const fs = require('fs');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T7-reader-app';
const pages = process.argv.slice(2).map(s => s.split('@'));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/turtletrading\.vn/, async (route) => {
    const req = route.request();
    if (req.resourceType() !== 'document') return route.continue();
    const res = await route.fetch();
    let body = await res.text();
    body = body.replace(/location\.replace\(\s*"https:\/\/app\.turtletrading\.vn/g, 'void("https://app.turtletrading.vn');
    route.fulfill({ response: res, body, headers: { ...res.headers(), 'content-security-policy': '' } });
  });
  for (const [url, name] of pages) {
    const p = await ctx.newPage();
    const reqs = [];
    p.on('request', r => { if (!/\.(png|jpg|jpeg|gif|webp|woff2?|svg|ico)(\?|$)|googleusercontent|cdn-cgi|analytics|telemetry|signals/.test(r.url())) reqs.push(r.method() + ' ' + r.resourceType() + ' ' + r.url()); });
    try { await p.goto(url, { waitUntil: 'networkidle', timeout: 45000 }); } catch (e) { console.log('nav', name, e.message); }
    await p.waitForTimeout(1500);
    await p.evaluate(async () => { const h = document.body ? document.body.scrollHeight : 0; for (let y = 0; y < h; y += 700) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 80)); } window.scrollTo(0, 0); });
    await p.waitForTimeout(600);
    await p.screenshot({ path: `${OUT}/shots/src-${name}-1440.png`, fullPage: true });
    const info = await p.evaluate(() => ({
      url: location.href, title: document.title,
      text: document.body.innerText.slice(0, 3000),
      links: [...new Set([...document.querySelectorAll('a')].map(a => a.href + ' | ' + a.innerText.trim().replace(/\s+/g,' ').slice(0, 60)))].slice(0, 120),
      buttons: [...document.querySelectorAll('button,[role=button]')].map(a => (a.getAttribute('aria-label') || a.title || '') + ' | ' + a.innerText.trim().slice(0, 40) + ' #' + a.id + ' .' + a.className.toString().slice(0,50)),
      scripts: [...document.scripts].map(s => s.src || ('inline:' + s.textContent.length)),
      css: [...document.querySelectorAll('link[rel=stylesheet]')].map(l => l.href),
      body: { font: getComputedStyle(document.body).fontFamily, size: getComputedStyle(document.body).fontSize, bg: getComputedStyle(document.body).backgroundColor, color: getComputedStyle(document.body).color },
    }));
    fs.writeFileSync(`${OUT}/${name}-info.json`, JSON.stringify({ info, reqs }, null, 1));
    fs.writeFileSync(`${OUT}/${name}.html`, await p.content());
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForTimeout(1000);
    await p.screenshot({ path: `${OUT}/shots/src-${name}-390.png`, fullPage: true });
    console.log('ok', name, info.url, info.title);
    await p.close();
  }
  await b.close();
})();
