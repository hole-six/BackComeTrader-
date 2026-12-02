// Element screenshots of home v2 sections. Usage: node home-v2-sec.cjs <selector> <name> [width] [theme] [lang]
'use strict';
const { chromium } = require('playwright');
const [sel, name, w = '1440', theme = 'dark', lang = 'vi'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(); const n = Date.now();
  const c = await b.newContext({ viewport: { width: +w, height: 900 } });
  await c.addInitScript(([t, n]) => { localStorage.setItem('bc-theme', t); localStorage.setItem('bc_disc_v1', String(n)); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: n, analytics: false, marketing: false })); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_turbo_bar_until', String(n + 864e5)); }, [theme, n]);
  await c.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  const p = await c.newPage(); await p.goto(`http://localhost:4381/${lang}`); await p.waitForTimeout(500);
  const el = p.locator(sel).first(); await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(1200);
  await el.screenshot({ path: `../docs/research/home-v2/${name}.png` }); await b.close();
})();
