const { chromium } = require('playwright');
const fs = require('fs');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T6-chart-app/';
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p.goto('https://chart.turtletrading.vn/?sym=XAUUSD&tf=1m&hubtheme=dark', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(8000);
  fs.writeFileSync(OUT + 'ref-chart-dom.html', await p.content());
  const btns = await p.evaluate(() => [...document.querySelectorAll('button,[role=button],[title],[data-tip],[aria-label]')].filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y)} ${r.width|0}x${r.height|0} <${e.tagName.toLowerCase()} id=${e.id} class="${(e.className && e.className.baseVal === undefined ? e.className : '').toString().slice(0,60)}" title="${e.title || e.getAttribute('aria-label') || e.dataset.tip || ''}"> ${e.innerText.trim().slice(0,40).replace(/\n/g,' ')}`; }));
  fs.writeFileSync(OUT + 'ref-buttons.txt', btns.join('\n'));
  console.log(btns.length);
  await b.close();
})();
