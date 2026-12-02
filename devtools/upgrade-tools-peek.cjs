// upgrade-tools-peek: viewport/element crops of one tools page for visual review.
// usage (from devtools/): node upgrade-tools-peek.cjs <path> <outPrefix> [width=1440] [theme=dark] [selector,...]
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const [p, out, w = '1440', theme = 'dark', sels = ''] = process.argv.slice(2);
const FNG = path.join(__dirname, '..', 'docs/research/rea/tools/api/fng-limit31.json');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +w, height: 1000 }, timezoneId: 'Asia/Ho_Chi_Minh', reducedMotion: 'reduce' });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (/alternative\.me$/.test(u.hostname)) return r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(FNG) });
    if (/(^|\.)backcom\.io$|cloudflare\.com$|google(tagmanager|-analytics)\.com$/.test(u.hostname)) return r.abort();
    return r.continue();
  });
  await ctx.addInitScript((t) => { try { const n = Date.now(); localStorage.setItem('bc-theme', t); localStorage.setItem('bc_disc_v1', String(n)); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: n, analytics: false, marketing: false })); localStorage.setItem('bc_turbo_bar_until', String(n + 864e6)); } catch (e) {} }, theme);
  const pg = await ctx.newPage();
  await pg.goto(`http://localhost:4393/${p}`, { waitUntil: 'networkidle' }).catch(() => {});
  await pg.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); } window.scrollTo(0, 0); });
  await pg.waitForTimeout(500);
  await pg.screenshot({ path: `${out}-top.png` });
  let i = 0;
  for (const s of sels.split(',').filter(Boolean)) {
    const el = await pg.$(s);
    if (!el) { console.log('missing', s); continue; }
    await el.scrollIntoViewIfNeeded();
    await pg.waitForTimeout(150);
    await el.screenshot({ path: `${out}-${i++}.png` });
  }
  const sx = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log('hscroll', sx);
  await b.close();
})();
