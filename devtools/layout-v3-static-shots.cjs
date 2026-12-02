// Layout v3 static pages: quick full-page shots of our local build (dark/light, 1440/390) for review.
// Usage (from devtools/): node layout-v3-static-shots.cjs --base=http://localhost:4435 --out=<dir> [--pages=about-us,partner] [--w=1440,390] [--themes=dark,light] [--full] [--clip=y,h] [--lang=en]
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', 'http://localhost:4435');
const OUT = path.resolve(arg('out', '../docs/research/layout-v3/static'));
const PAGES = arg('pages', 'about-us,contact-us,partner,chuong-trinh-gioi-thieu,vip,dang-ky-hoan-phi,dang-ky-hoan-phi-giao-dich-thanh-cong,cong-dong,copy-trading,brand-assets,media-kit,privacy-policy,risk-disclaimer,canh-bao-rui-ro,forex').split(',');
const WS = arg('w', '1440,390').split(',').map(Number);
const THEMES = arg('themes', 'dark,light').split(',');
const FULL = process.argv.includes('--full');
const LANG = arg('lang', 'vi');
const CLIP = arg('clip', ''); // y,height (full-page coordinates) -> crop one band of a full-page capture
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  for (const p of PAGES) for (const width of WS) for (const theme of THEMES) {
    const ctx = await browser.newContext({ viewport: { width, height: width > 600 ? 900 : 844 }, colorScheme: theme });
    await ctx.addInitScript((th) => { try { localStorage.setItem('bc-theme', th); localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('bc_riskbar_v1', '1'); } catch (e) {} }, theme);
    await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    try {
      await page.goto(`${BASE}/${LANG}/${p}`, { waitUntil: 'load' });
      await page.evaluate((th) => { document.documentElement.setAttribute('data-theme', th); }, theme);
      if (FULL) { const H = await page.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < H; y += 500) { await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y); await page.waitForTimeout(60); } await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' })); }
      await page.waitForTimeout(700);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const f = path.join(OUT, `${p}-${width}-${theme}${FULL ? '-full' : ''}.png`);
      if (CLIP) { const [y, h] = CLIP.split(',').map(Number); const H = await page.evaluate(() => document.documentElement.scrollHeight); await page.screenshot({ path: f.replace('.png', `-y${y}.png`), fullPage: true, clip: { x: 0, y, width, height: Math.min(h, H - y) } }); }
      else await page.screenshot({ path: f, fullPage: FULL });
      console.log('shot', f, ov > 0 ? `OVERFLOW ${ov}px` : '', errs.length ? 'ERR ' + errs.join('|') : '');
    } catch (e) { console.log('fail', p, width, theme, e.message.split('\n')[0]); }
    await ctx.close();
  }
  await browser.close();
})();
