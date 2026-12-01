const { chromium } = require('playwright');
(async () => { const [url, out, w = '1440', y = '0'] = process.argv.slice(2); const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: +w, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('bc-theme', 'light'); localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) {} });
  const p = await c.newPage(); await p.goto(url, { waitUntil: 'load' }); await p.waitForTimeout(800); await p.evaluate(y => scrollTo(0, y), +y); await p.waitForTimeout(600); await p.screenshot({ path: out }); await b.close(); })();
