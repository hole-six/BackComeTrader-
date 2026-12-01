const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'docs', 'research', 'T4-tools');
const routes = process.argv.slice(2).length ? process.argv.slice(2) : ['/vi/tools','/en/tools','/vi/tools/candlestick-patterns','/en/tools/candlestick-patterns','/vi/tools/chi-so-so-hai-tham-lam','/en/tools/fear-greed-index','/vi/tools/economic-calendar','/en/tools/economic-calendar','/vi/tools/gio-giao-dich-forex','/en/tools/forex-market-hours','/vi/tools/kiem-tra-tai-khoan','/en/tools/account-checker','/vi/tools/position-size-calculator','/en/tools/position-size-calculator'];
(async () => {
  const browser = await chromium.launch();
  const net = {};
  for (const r of routes) {
    const name = r.replace(/\//g, '_').slice(1);
    for (const [vw, vh, tag] of [[1440, 900, 'd'], [390, 844, 'm']]) {
      const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const reqs = [];
      page.on('request', q => { const t = q.resourceType(); if (['xhr','fetch','script','image','websocket','eventsource','document'].includes(t)) reqs.push(t + ' ' + q.method() + ' ' + q.url()); });
      await page.goto('https://backcom.io' + r, { waitUntil: 'networkidle', timeout: 60000 }).catch(e => console.log('goto', r, e.message));
      for (let y = 0; y < 30000; y += 600) { await page.mouse.wheel(0, 600); await page.waitForTimeout(120); const h = await page.evaluate(() => document.body.scrollHeight); if (y > h) break; }
      await page.waitForTimeout(1500);
      await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(500);
      try { await page.screenshot({ path: path.join(OUT, 'shots', 'src_'+name+'_'+tag+'.png'), fullPage: true, timeout: 60000 }); } catch (e) { console.log('shot fail', r, tag); }
      if (tag === 'd') { fs.writeFileSync(path.join(OUT, 'src', name + '.html'), await page.content()); net[r] = reqs; }
      await ctx.close();
    }
    console.log('done', r);
  }
  fs.writeFileSync(path.join(OUT, 'src', 'network-' + (process.argv[2] ? 'x' : 'all') + '.json'), JSON.stringify(net, null, 1));
  await browser.close();
})();
