// QA-2: chart app extra checks (EN, site-header theme sync, mobile layout, chrome structure, console errors).
const { chromium } = require('playwright');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/QA2/';
const BASE = 'http://localhost:' + (process.env.PORT || 4311);
const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const mk = async (vp, mobile) => {
    const ctx = await b.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: mobile ? 2 : 1 });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('qa')) { localStorage.clear(); localStorage.setItem('bc_disc_v1', String(Date.now())); sessionStorage.setItem('qa', '1'); } } catch (e) {} });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(vp.width + ' pageerror: ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error') errs.push(vp.width + ' console: ' + m.text()); });
    p.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(BASE)) errs.push(vp.width + ' HTTP ' + r.status() + ' ' + r.url()); });
    return p;
  };
  const waitBars = (p) => p.waitForFunction(() => window.BCChart && BCChart.bars.length > 5 && document.getElementById('ch-state').hidden, null, { timeout: 30000 });

  // --- EN desktop, BTCUSDT
  const p = await mk({ width: 1440, height: 900 });
  await p.goto(BASE + '/en/tools/chart?sym=BTCUSDT&tf=1h'); await waitBars(p);
  log('EN BTC', await p.evaluate(() => JSON.stringify({ sym: BCChart.layout.sym, tf: BCChart.layout.tf, bars: BCChart.bars.length, last: BCChart.bars[BCChart.bars.length - 1].close, title: document.title, h1: (document.querySelector('h1') || {}).textContent })));
  log('chrome', await p.evaluate(() => JSON.stringify({ main: !!document.querySelector('main#main'), headerChild: !!document.querySelector('body > header'), headerH: document.querySelector('body > header').getBoundingClientRect().height, hdrVar: getComputedStyle(document.documentElement).getPropertyValue('--bc-header-h'), footer: !!document.querySelector('footer.bc-footer'), scrollW: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight, vh: innerHeight })));
  await p.waitForTimeout(1500);
  await p.screenshot({ path: OUT + 'chart-en-1440.png' });
  // site header theme toggle -> chart follows
  const bg = () => p.evaluate(() => JSON.stringify({ theme: document.documentElement.dataset.theme, chartBg: BCChart.chart.options().layout.background.color || BCChart.chart.options().layout.background.topColor, appBg: getComputedStyle(document.querySelector('.ch-app')).backgroundColor }));
  log('before toggle', await bg());
  await p.click('header [data-bc-theme-toggle]');
  await p.waitForTimeout(400);
  log('after site toggle', await bg(), 'stored', await p.evaluate(() => localStorage.getItem('bc-theme')));
  await p.screenshot({ path: OUT + 'chart-en-1440-light.png' });
  await p.click('#ch-theme'); await p.waitForTimeout(300);
  log('after app toggle', await bg());
  // tools menu in slim header has both apps
  log('header tools links', await p.evaluate(() => [...document.querySelectorAll('header a[href$="/tools/chart"], header a[href$="/library"]')].map((a) => a.getAttribute('href')).join(',')));
  // live update: wait for last bar change
  const t0 = await p.evaluate(() => { const l = BCChart.bars[BCChart.bars.length - 1]; return l.close + ':' + l.volume; });
  await p.waitForTimeout(6000);
  const t1 = await p.evaluate(() => { const l = BCChart.bars[BCChart.bars.length - 1]; return l.close + ':' + l.volume; });
  log('BTC live tick changed', t0 !== t1, t0, t1);
  await p.evaluate(() => BCChart.setSymbol('XAUUSD')); await waitBars(p);
  const x0 = await p.evaluate(() => { const l = BCChart.bars[BCChart.bars.length - 1]; return l.close + ':' + l.volume; });
  await p.waitForTimeout(8000);
  const x1 = await p.evaluate(() => { const l = BCChart.bars[BCChart.bars.length - 1]; return l.close + ':' + l.volume; });
  log('XAU live tick changed', x0 !== x1, x0, x1);
  log('watchlist rows', await p.evaluate(() => [...document.querySelectorAll('.ch-wl-row, [data-wl-row], #ch-wl li')].slice(0, 4).map((r) => r.textContent.replace(/\s+/g, ' ').trim()).join(' | ')));

  // --- VI mobile 390
  const m = await mk({ width: 390, height: 844 }, true);
  await m.goto(BASE + '/vi/tools/chart?sym=XAUUSD&tf=15m'); await waitBars(m);
  await m.waitForTimeout(1200);
  log('mobile', await m.evaluate(() => JSON.stringify({ scrollW: document.documentElement.scrollWidth, bodyW: document.body.scrollWidth, sh: document.documentElement.scrollHeight, vh: innerHeight, chart: (() => { const r = document.getElementById('ch-chart').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })(), nav: (() => { const n = document.querySelector('.ch-mnav, .ch-bottom, [class*=mnav]'); return n ? [n.className, getComputedStyle(n).display] : null; })() })));
  await m.screenshot({ path: OUT + 'chart-vi-390.png' });
  // open indicators on mobile + add RSI
  const indBtn = await m.$('[data-m="ind"], .ch-mnav [data-act="ind"], #ch-ind-btn');
  if (indBtn && await indBtn.isVisible()) { await indBtn.click(); await m.waitForTimeout(300); await m.screenshot({ path: OUT + 'chart-vi-390-ind.png' }); const add = await m.$('[data-add="RSI"]'); if (add) { await add.click(); await m.waitForTimeout(300); } await m.keyboard.press('Escape'); }
  log('mobile indicators', await m.evaluate(() => BCChart.layout.indicators.map((i) => i.id).join(',')), 'panes', await m.evaluate(() => BCChart.chart.panes().length));
  // hamburger drawer works over app
  const burger = await m.$('header .bc-burger-btn');
  if (burger) { await burger.click(); await m.waitForTimeout(300); log('drawer open', await m.evaluate(() => document.querySelector('[data-bc-drawer]').open)); await m.screenshot({ path: OUT + 'chart-vi-390-drawer.png' }); await burger.click(); }

  log('errors', errs.length ? errs.join('\n') : 'none');
  await b.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
