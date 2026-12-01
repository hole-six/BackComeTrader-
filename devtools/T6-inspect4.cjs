const { chromium } = require('playwright');
const fs = require('fs');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T6-chart-app/';
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p.goto('https://app.turtletrading.vn/chart?sym=XAUUSD&tf=1m', { waitUntil: 'commit', timeout: 60000 });
  await p.waitForTimeout(14000);
  const f = p.frames().find(f => f.url().includes('chart.turtletrading.vn'));
  const shots = [
    ['sym', '#p2-symbtn'], ['tfmore', '.tf-more-summary'], ['layout', 'button[title^="Bố cục"]'],
    ['ind', 'button[title^="Chỉ báo"]'], ['type', 'button[title^="Kiểu nến"]'], ['img', 'button[title^="Tải hoặc"]'],
    ['gear', '.p2-gear'], ['grp-line', 'button.tool-group >> nth=0'], ['grp-fib', 'button.tool-group >> nth=2'], ['wlmanage', '#wl-add-btn'],
  ];
  for (const [n, sel] of shots) {
    try {
      await f.click(sel, { timeout: 4000 });
      await p.waitForTimeout(1200);
      await p.screenshot({ path: OUT + 'ref-' + n + '.png' });
      const pop = await f.evaluate(() => { const els = [...document.querySelectorAll('.dd-menu,.popover,.modal,.dialog,[class*=menu],[class*=panel],[class*=modal],[class*=pop]')].filter(e => e.offsetParent && e.getBoundingClientRect().height > 40); return els.slice(0, 3).map(e => e.className + ' :: ' + e.innerText.slice(0, 1500)).join('\n----\n'); });
      fs.writeFileSync(OUT + 'ref-' + n + '.txt', pop);
      await p.keyboard.press('Escape'); await p.waitForTimeout(400);
      await f.mouse ? 0 : 0;
      await p.mouse.click(700, 400); await p.waitForTimeout(400);
      await p.keyboard.press('Escape');
    } catch (e) { console.log(n, e.message.split('\n')[0]); }
  }
  await b.close();
})();
