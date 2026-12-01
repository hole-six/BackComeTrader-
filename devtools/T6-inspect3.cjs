const { chromium } = require('playwright');
const fs = require('fs');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T6-chart-app/';
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p.goto('https://app.turtletrading.vn/chart?sym=XAUUSD&tf=1m', { waitUntil: 'commit', timeout: 60000 });
  await p.waitForTimeout(14000);
  console.log(p.frames().map(f => f.url()));
  const f = p.frames().find(f => f.url().includes('chart.turtletrading.vn'));
  fs.writeFileSync(OUT + 'ref-chart-dom.html', await f.content());
  const btns = await f.evaluate(() => [...document.querySelectorAll('button,[role=button],[title],[data-tip],[aria-label],input,select')].filter(e => e.offsetParent || e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y)} ${r.width|0}x${r.height|0} <${e.tagName.toLowerCase()} id=${e.id} class="${String(e.getAttribute('class')||'').slice(0,50)}" title="${e.title || e.getAttribute('aria-label') || e.dataset.tip || e.placeholder || ''}"> ${(e.innerText||'').trim().slice(0,40).replace(/\n/g,' ')}`; }));
  fs.writeFileSync(OUT + 'ref-buttons.txt', btns.join('\n'));
  const scripts = await f.evaluate(() => [...document.scripts].map(s => s.src).filter(Boolean));
  console.log(scripts);
  await b.close();
})();
