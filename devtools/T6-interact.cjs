const { chromium } = require('playwright');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T6-chart-app/';
const BASE = 'http://localhost:4306';
const hide = process.env.HIDE_T0 ? 'body.page-chart > :not(.ch-app):not(script):not(.ch-sprite){display:none!important}' : '';
const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
  await p.addInitScript(() => { try { if (!sessionStorage.getItem('t6init')) { localStorage.clear(); localStorage.setItem('bc_disc_v1', String(Date.now())); sessionStorage.setItem('t6init', '1'); } } catch (e) {} });
  await p.goto(BASE + '/vi/tools/chart?sym=XAUUSD&tf=1m');
  if (hide) await p.addStyleTag({ content: hide });
  const waitBars = async () => { await p.waitForFunction(() => window.BCChart && BCChart.bars.length > 5 && document.getElementById('ch-state').hidden, null, { timeout: 25000 }); };
  await waitBars();
  const st = () => p.evaluate(() => ({ sym: BCChart.layout.sym, tf: BCChart.layout.tf, type: BCChart.layout.type, bars: BCChart.bars.length, panes: BCChart.chart.panes().length, draws: BCChart.drawings.list.length, url: location.search, theme: document.documentElement.dataset.theme }));
  log('init', JSON.stringify(await st()));

  // symbol search via typing a letter
  await p.mouse.click(600, 400);
  await p.keyboard.press('b');
  await p.waitForSelector('#ch-sq');
  await p.keyboard.type('tc');
  await p.screenshot({ path: OUT + 'local-search.png' });
  await p.keyboard.press('Enter');
  await p.waitForTimeout(500); await waitBars();
  log('after search', JSON.stringify(await st()));

  // tf pill & quick tf typing
  await p.click('#ch-tfs [data-tf="15m"]'); await p.waitForTimeout(300); await waitBars();
  log('tf 15m', JSON.stringify(await st()));
  await p.mouse.click(600, 400);
  await p.keyboard.type('4h'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); await waitBars();
  log('typed 4h', JSON.stringify(await st()));

  // XAUUSD 6h (aggregated) via menu
  await p.evaluate(() => BCChart.setSymbol('XAUUSD')); await p.waitForTimeout(300); await waitBars();
  await p.click('[data-dd=tf]'); await p.screenshot({ path: OUT + 'local-tfmenu.png' });
  await p.click('#ch-menu-tf [data-tf="6h"]'); await p.waitForTimeout(300); await waitBars();
  log('xau 6h', JSON.stringify(await st()), await p.evaluate(() => { const b = BCChart.bars; return [b[b.length - 2].time % 21600, b[b.length - 1].time - b[b.length - 2].time]; }));
  await p.click('[data-dd=tf]'); await p.click('#ch-menu-tf [data-tf="1M"]'); await p.waitForTimeout(300); await waitBars();
  log('xau 1M', JSON.stringify(await st()));
  await p.click('#ch-tfs [data-tf="1h"]'); await p.waitForTimeout(300); await waitBars();

  // chart types
  for (const t of ['hollow', 'ha', 'bars', 'line', 'area', 'baseline', 'candles']) {
    await p.click('[data-dd=type]'); await p.click(`#ch-menu-type [data-type="${t}"]`); await p.waitForTimeout(150);
    if (t === 'ha') await p.screenshot({ path: OUT + 'local-ha.png' });
  }
  log('types ok', JSON.stringify(await st()));

  // indicators
  await p.click('#ch-ind-btn');
  await p.screenshot({ path: OUT + 'local-ind.png' });
  for (const id of ['SMA', 'EMA', 'BB', 'VWAP', 'RSI', 'MACD', 'STOCH', 'ATR']) await p.click(`[data-add="${id}"]`);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  log('indicators', JSON.stringify(await st()), await p.evaluate(() => BCChart.layout.indicators.map((i) => i.id).join(',')));
  await p.screenshot({ path: OUT + 'local-indicators.png' });
  log('legend values', await p.evaluate(() => [...document.querySelectorAll('[data-v]')].map((e) => e.dataset.v.split(':')[1] + '=' + e.textContent).join(' | ')));
  const emaUid = await p.evaluate(() => BCChart.layout.indicators.find((i) => i.id === 'EMA').uid);
  await p.hover(`.ch-lrow[data-uid="${emaUid}"]`);
  await p.click(`.ch-lrow[data-uid="${emaUid}"] [data-la=set]`);
  await p.fill('#ip-length', '21');
  await p.click('[data-tab=st]'); await p.screenshot({ path: OUT + 'local-indset.png' });
  await p.click('#ch-isf button[type=submit]');
  log('ema len', await p.evaluate(() => BCChart.layout.indicators.find((i) => i.id === 'EMA').params.length));
  for (const id of ['MACD', 'ATR', 'VWAP', 'BB', 'SMA']) {
    const uid = await p.evaluate((x) => BCChart.layout.indicators.find((i) => i.id === x).uid, id);
    await p.hover(`[data-uid="${uid}"].ch-lrow`); await p.click(`.ch-lrow[data-uid="${uid}"] [data-la=rm]`);
  }
  log('after remove', JSON.stringify(await st()));

  // drawings
  const box = await p.locator('#ch-chart').boundingBox();
  const paneH = await p.evaluate(() => BCChart.chart.panes()[0].getHeight());
  const P = (fx, fy) => [box.x + box.width * fx, box.y + 70 + (paneH - 110) * fy];
  async function dragTool(tool, a, c) {
    await p.click(`.ch-tool[data-tool="${tool}"]`);
    await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, { steps: 4 }); await p.mouse.move(...c, { steps: 4 }); await p.mouse.up();
    await p.waitForTimeout(120);
  }
  await dragTool('trend', P(.2, .2), P(.45, .7));
  await dragTool('ray', P(.25, .8), P(.4, .5));
  await dragTool('rect', P(.5, .2), P(.62, .5));
  await dragTool('fib', P(.65, .9), P(.8, .1));
  await p.click('.ch-tool[data-tool="hline"]'); await p.mouse.click(...P(.3, .95));
  await p.click('.ch-tool[data-tool="vline"]'); await p.mouse.click(...P(.85, .5));
  await dragTool('long', P(.55, .6), P(.7, .75));
  await p.click('.ch-tool[data-tool="text"]'); await p.mouse.click(...P(.1, .4));
  await p.waitForSelector('#ch-pt'); await p.keyboard.type('Vùng hỗ trợ'); await p.keyboard.press('Enter');
  await p.waitForTimeout(200);
  await p.keyboard.down('Shift'); await p.mouse.move(...P(.3, .3)); await p.mouse.down(); await p.mouse.move(...P(.4, .6), { steps: 5 }); await p.mouse.up(); await p.keyboard.up('Shift');
  await p.waitForTimeout(200);
  await p.screenshot({ path: OUT + 'local-drawings.png' });
  log('drawings', JSON.stringify(await st()), await p.evaluate(() => BCChart.drawings.list.map((d) => d.type).join(',')));
  const mid = [(P(.2, .2)[0] + P(.45, .7)[0]) / 2, (P(.2, .2)[1] + P(.45, .7)[1]) / 2];
  await p.mouse.click(box.x + 40, box.y + paneH * 0.5);
  const before = await p.evaluate(() => JSON.stringify(BCChart.drawings.list[0].pts));
  await p.mouse.move(...mid); await p.waitForTimeout(50); await p.mouse.down(); await p.mouse.move(mid[0] + 60, mid[1] - 40, { steps: 6 }); await p.mouse.up();
  const after = await p.evaluate(() => JSON.stringify(BCChart.drawings.list[0].pts));
  log('moved trend', before !== after, 'selected', await p.evaluate(() => BCChart.drawings.selected && BCChart.drawings.selected.type));
  await p.screenshot({ path: OUT + 'local-selected.png' });
  await p.keyboard.press('Delete');
  log('after delete', await p.evaluate(() => BCChart.drawings.list.length));
  await p.keyboard.press('Control+z');
  log('after undo', await p.evaluate(() => BCChart.drawings.list.length));
  const savedDraw = await p.evaluate(() => localStorage.getItem('bc-chart:draw:XAUUSD'));
  log('saved drawings bytes', savedDraw && savedDraw.length);

  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }), p.click('[data-dd=shot]').then(() => p.click('[data-shot=download]'))]);
  await dl.saveAs(OUT + 'local-snapshot.png'); log('download', dl.suggestedFilename());

  await p.click('#ch-theme'); await p.waitForTimeout(400);
  log('theme', JSON.stringify(await st()));
  await p.screenshot({ path: OUT + 'local-light.png' });
  await p.click('#ch-theme'); await p.waitForTimeout(200);

  await p.click('#ch-settings-btn'); await p.screenshot({ path: OUT + 'local-settings.png' });
  await p.selectOption('[data-s=tz]', 'UTC'); await p.selectOption('[data-s=scale]', 'log'); await p.click('#ch-sf button[type=submit]');
  log('settings', await p.evaluate(() => [BCChart.layout.tz, BCChart.layout.scale].join(',')));
  await p.click('#ch-settings-btn'); await p.selectOption('[data-s=tz]', 'local'); await p.selectOption('[data-s=scale]', 'normal'); await p.click('#ch-sf button[type=submit]');

  await p.evaluate(() => BCChart.setSymbol('AUDUSD')); await p.waitForTimeout(400); await waitBars();
  log('audusd', JSON.stringify(await st()));

  await p.evaluate(() => { BCChart.layout.tf = '15m'; BCChart.setSymbol('XAUUSD'); }); await p.waitForTimeout(300); await waitBars();
  const p2 = await ctx.newPage();
  await p2.goto(BASE + '/vi/tools/chart'); if (hide) await p2.addStyleTag({ content: hide });
  await p2.waitForFunction(() => window.BCChart && BCChart.bars.length > 5, null, { timeout: 25000 });
  await p2.waitForTimeout(800);
  log('reload', await p2.evaluate(() => JSON.stringify({ sym: BCChart.layout.sym, tf: BCChart.layout.tf, ind: BCChart.layout.indicators.map((i) => i.id), draws: BCChart.drawings.list.length, panes: BCChart.chart.panes().length })));
  await p2.screenshot({ path: OUT + 'local-reload.png' });
  await p2.keyboard.press('?'); await p2.waitForTimeout(200); await p2.screenshot({ path: OUT + 'local-help.png' }); await p2.keyboard.press('Escape');
  log('errors', errs.length ? errs.join('\n') : 'none');
  await b.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
