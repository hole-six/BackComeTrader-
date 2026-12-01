const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  p.on('websocket', (ws) => {
    console.log('WS', ws.url());
    let n = 0;
    ws.on('framesent', (f) => console.log('  ->', String(f.payload).slice(0, 200)));
    ws.on('framereceived', (f) => { if (n++ < 6 || /kline|candle/.test(f.payload) && n < 40) console.log('  <-', String(f.payload).slice(0, 160)); });
    ws.on('close', () => console.log('WS closed', ws.url()));
  });
  await p.goto('http://localhost:4306/en/tools/chart?sym=BTCUSDT&tf=1m');
  await p.waitForFunction(() => window.BCChart && BCChart.bars.length > 5);
  await p.waitForTimeout(8000);
  await b.close();
})();
