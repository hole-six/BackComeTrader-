const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1440, height: 1100 } });
  await c.addInitScript(() => { try { localStorage.setItem('bc-theme', 'light'); } catch (e) {} });
  const p = await c.newPage(); await p.goto('http://localhost:4304/en/tools/position-size-calculator'); await p.waitForTimeout(1500);
  await p.addStyleTag({ content: '#bcdc,.bc-ck-bar{display:none!important}' });
  await p.screenshot({ path: 'C:/Users/AnhDuong/AppData/Local/Temp/claude/a01f03656898f0cb/2b18a284-3f4a-4423-bffe-262e4ce32baa/scratchpad/light.png' }); await b.close(); })();
