// Research helper (turtle-apps): drive the CDP browser on a given port.
// Usage: node devtools/rea-turtle-apps-nav.cjs <port> goto <url> [waitMs]
//        node devtools/rea-turtle-apps-nav.cjs <port> eval <jsFile> [outJson]
//        node devtools/rea-turtle-apps-nav.cjs <port> shot <outPng> [w] [h]
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [port, cmd, a1, a2, a3] = process.argv.slice(2);
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const ctx = browser.contexts()[0];
  const page = ctx.pages()[0];
  if (cmd === 'goto') {
    await page.goto(a1, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(e => console.log('goto err', e.message));
    await page.waitForTimeout(+(a2 || 6000));
    console.log('at', page.url(), await page.title());
  } else if (cmd === 'eval') {
    const src = fs.readFileSync(a1, 'utf8');
    const r = await page.evaluate(`(async()=>{${src}})()`);
    const s = JSON.stringify(r, null, 1);
    if (a2) fs.writeFileSync(a2, s); else console.log(s);
  } else if (cmd === 'shot') {
    if (a2) await page.setViewportSize({ width: +a2, height: +(a3 || 900) });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: a1 });
    console.log('shot', a1);
  }
  process.exit(0);
})();
