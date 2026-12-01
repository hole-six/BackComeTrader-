const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 1100 } });
  await p.addInitScript(() => { try { localStorage.setItem('bc-theme', 'light'); } catch (e) {} });
  for (const u of process.argv.slice(2)) { await p.goto(u, { waitUntil: 'networkidle' }); await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; document.querySelectorAll('body > *:not(main):not(script)').forEach(n => n.style.display = 'none'); document.body.style.background = 'var(--color-page)'; });
    await p.waitForTimeout(1500); await p.screenshot({ path: 't3/tiles/light-' + u.split('/').pop() + '.png' }); }
  await b.close(); })();
