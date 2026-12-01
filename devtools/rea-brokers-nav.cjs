// REA brokers area: navigate OUR CDP browser (9342) to a URL, wait for full body + hydration, print target id.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.connectOverCDP('http://127.0.0.1:9342');
  const p = b.contexts()[0].pages()[0];
  await p.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_turbo_bar_until', String(Date.now() + 864e5)); } catch {} }).catch(() => {});
  await p.goto(process.argv[2], { waitUntil: 'domcontentloaded', timeout: 120000 }).catch((e) => console.error(e.message));
  for (let i = 0; i < 20; i++) { const n = await p.evaluate(() => document.body.innerHTML.length); if (n > 100000) break; await p.waitForTimeout(1000); }
  await p.waitForTimeout(6000);
  const s = await b.newBrowserCDPSession();
  const { targetInfos } = await s.send('Target.getTargets');
  console.log(targetInfos.filter((t) => t.type === 'page').map((t) => t.targetId + ' ' + t.url).join('\n'));
  process.exit(0);
})();
