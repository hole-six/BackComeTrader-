// Home v2 screenshots: vi + en, 1440 + 390, dark + light -> docs/research/home-v2/<prefix>-<lang>-<w>-<theme>[-hero].png
// Usage (from devtools/): node home-v2-shoot.cjs <prefix> [port=4381] [--hero-only] [--menu]
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const prefix = process.argv[2] || 'new';
const port = process.argv[3] && /^\d+$/.test(process.argv[3]) ? process.argv[3] : '4381';
const heroOnly = process.argv.includes('--hero-only');
const menu = process.argv.includes('--menu');
const OUT = path.join(__dirname, '..', 'docs/research/home-v2');
(async () => {
  const browser = await chromium.launch();
  for (const lang of ['vi', 'en']) for (const w of [1440, 390]) for (const theme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w > 500 ? 900 : 844 }, deviceScaleFactor: 1 });
    const now = Date.now();
    await ctx.addInitScript(({ theme, now }) => { try { localStorage.setItem('bc-theme', theme); localStorage.setItem('bc_disc_v1', String(now)); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: now, analytics: false, marketing: false })); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_turbo_bar_until', String(now + 864e5)); } catch (e) {} }, { theme, now });
    await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
    const page = await ctx.newPage();
    await page.goto(`http://localhost:${port}/${lang}`, { waitUntil: 'load' });
    await page.waitForTimeout(900);
    const base = `${prefix}-${lang}-${w}-${theme}`;
    await page.screenshot({ path: path.join(OUT, `${base}-hero.png`) });
    if (menu && w > 500) {
      await page.evaluate(() => { const d = document.querySelectorAll('details[data-bcnav-bar]'); if (d[0]) d[0].open = true; });
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(OUT, `${base}-menu.png`), clip: { x: 0, y: 0, width: w, height: 560 } });
      await page.evaluate(() => { const d = document.querySelectorAll('details[data-bcnav-bar]'); if (d[2]) d[2].open = true; });
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(OUT, `${base}-menu-tools.png`), clip: { x: 0, y: 0, width: w, height: 640 } });
      await page.evaluate(() => document.querySelectorAll('details[open]').forEach((d) => { d.open = false; }));
    }
    if (menu && w < 500) {
      await page.click('details[data-bc-drawer] > summary'); await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(OUT, `${base}-drawer.png`) });
      await page.click('details[data-bc-drawer] > summary');
    }
    if (!heroOnly) {
      // scroll through once so reveal-on-scroll content is in
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } window.scrollTo(0, 0); });
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(OUT, `${base}-full.png`), fullPage: true });
    }
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    console.log(base, ov > 0 ? `OVERFLOW ${ov}px` : 'ok');
    await ctx.close();
  }
  await browser.close();
})();
