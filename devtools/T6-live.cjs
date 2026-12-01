// Live-feed + mobile checks for the T6 chart.
const { chromium } = require('playwright');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T6-chart-app/';
const hide = process.env.HIDE_T0 ? 'body.page-chart > :not(.ch-app):not(script):not(.ch-sprite){display:none!important}' : '';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  for (const sym of ['BTCUSDT', 'XAUUSD']) {
    await p.goto(`http://localhost:4306/en/tools/chart?sym=${sym}&tf=1m`);
    if (hide) await p.addStyleTag({ content: hide });
    await p.waitForFunction(() => window.BCChart && BCChart.bars.length > 5);
    const a = await p.evaluate(() => { const l = BCChart.bars[BCChart.bars.length - 1]; return JSON.stringify(l); });
    await p.waitForTimeout(9000);
    const c = await p.evaluate(() => { const l = BCChart.bars[BCChart.bars.length - 1]; return JSON.stringify(l); });
    const wl = await p.evaluate(() => [...document.querySelectorAll('#ch-wl li')].slice(0, 14).map((li) => li.dataset.sym + ' ' + li.querySelector('[data-q=last]').textContent + ' ' + li.querySelector('[data-q=chg]').textContent).join(' | '));
    console.log(sym, 'live changed:', a !== c, '\n  before', a, '\n  after ', c, '\n  title', await p.title(), '\n  wl', wl);
  }
  await p.screenshot({ path: OUT + 'local-en-desktop.png' });
  // tablet
  await p.setViewportSize({ width: 768, height: 1024 }); await p.waitForTimeout(800);
  await p.screenshot({ path: OUT + 'local-768.png' });
  console.log('768 sw', await p.evaluate(() => document.documentElement.scrollWidth));
  await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(800);
  await p.screenshot({ path: OUT + 'local-1920.png' });

  // mobile
  const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage();
  m.on('pageerror', (e) => console.log('m pageerror', e.message));
  await m.goto('http://localhost:4306/vi/tools/chart?sym=XAUUSD&tf=5m');
  if (hide) await m.addStyleTag({ content: hide });
  await m.waitForFunction(() => window.BCChart && BCChart.bars.length > 5);
  await m.waitForTimeout(1500);
  console.log('375 sw', await m.evaluate(() => document.documentElement.scrollWidth));
  await m.tap('.ch-mnav [data-m=wl]'); await m.waitForTimeout(500);
  await m.screenshot({ path: OUT + 'local-m-sheet.png' });
  await m.tap('#ch-wl li[data-sym="BTCUSDT"]'); await m.waitForTimeout(2500);
  console.log('m sym', await m.evaluate(() => BCChart.layout.sym));
  await m.tap('.ch-mnav [data-m=draw]'); await m.waitForTimeout(300);
  await m.tap('.ch-tool[data-tool="trend"]');
  const bx = await m.locator('#ch-chart').boundingBox();
  // touch drag via CDP touch events
  const cdp = await m.context().newCDPSession(m);
  const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await tp('touchStart', bx.x + 80, bx.y + 250); for (let i = 1; i <= 6; i++) await tp('touchMove', bx.x + 80 + i * 30, bx.y + 250 - i * 20); await tp('touchEnd');
  await m.waitForTimeout(300);
  console.log('m drawings', await m.evaluate(() => BCChart.drawings.list.map((d) => d.type).join(',')));
  await m.screenshot({ path: OUT + 'local-m-draw.png' });
  await m.tap('.ch-mnav [data-m=ind]'); await m.waitForTimeout(400);
  await m.screenshot({ path: OUT + 'local-m-ind.png' });
  await b.close();
})();
