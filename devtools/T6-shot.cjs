const { chromium } = require('playwright');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T6-chart-app/';
const url = process.argv[2] || 'http://localhost:4306/vi/tools/chart?sym=XAUUSD&tf=1m';
const tag = process.argv[3] || 'local';
(async () => {
  const b = await chromium.launch();
  for (const [vw, vh, name] of [[1440, 900, 'desktop'], [390, 844, 'mobile']]) {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, hasTouch: name === 'mobile', isMobile: name === 'mobile' });
    const p = await ctx.newPage();
    const errs = [];
    p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
    p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    p.on('requestfailed', (r) => errs.push('reqfail: ' + r.url() + ' ' + (r.failure() || {}).errorText));
    await p.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) {} });
    await p.goto(url, { waitUntil: 'domcontentloaded' });
    if (process.env.HIDE_T0) await p.addStyleTag({ content: 'body.page-chart > :not(.ch-app):not(script):not(.ch-sprite){display:none!important}' });
    await p.waitForTimeout(6000);
    await p.screenshot({ path: OUT + `${tag}-${name}.png` });
    const info = await p.evaluate(() => ({ bars: window.BCChart && BCChart.bars.length, sw: document.documentElement.scrollWidth, legend: document.getElementById('ch-legend').innerText.slice(0, 200) }));
    console.log(name, JSON.stringify(info));
    console.log(errs.slice(0, 15).join('\n'));
    await ctx.close();
  }
  await b.close();
})();
