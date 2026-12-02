// Before/after screenshots for the static-page upgrade (docs/brand/UPGRADE-GUIDE.md): 1440 + 390, dark + light.
// Usage (from devtools/): node upgrade-static-shots.cjs <before|after> [--base=http://localhost:4395] [--only=about]
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const PHASE = process.argv[2] || 'before';
const BASE = arg('base', 'http://localhost:4395');
const ONLY = arg('only', '');
const OUT = path.join(__dirname, '../docs/research/upgrade/static', PHASE);
fs.mkdirSync(OUT, { recursive: true });

const PAGES = [
  ['about', '/vi/about-us'], ['contact', '/vi/contact-us'], ['partner', '/vi/partner'], ['referral', '/vi/chuong-trinh-gioi-thieu'],
  ['vip', '/vi/vip'], ['signup', '/vi/dang-ky-hoan-phi'], ['thanks', '/vi/dang-ky-hoan-phi-giao-dich-thanh-cong'],
  ['community', '/vi/cong-dong'], ['copy', '/vi/copy-trading'], ['brand', '/vi/brand-assets'], ['mediakit', '/vi/media-kit'],
  ['forex', '/vi/forex'], ['privacy', '/vi/privacy-policy'], ['terms', '/vi/term-of-service'], ['cookie', '/vi/chinh-sach-cookie'],
  ['risk', '/vi/risk-disclaimer'], ['riskwarn-vi', '/vi/canh-bao-rui-ro'], ['riskwarn-en', '/en/risk-warning'],
];
const VPS = [['d', { width: 1440, height: 900 }], ['m', { width: 390, height: 844 }]];

(async () => {
  const browser = await chromium.launch();
  for (const theme of ['dark', 'light']) for (const [vt, vp] of VPS) {
    const ctx = await browser.newContext({ viewport: vp, reducedMotion: 'reduce', deviceScaleFactor: 1 });
    await ctx.addInitScript((theme) => { try { const n = Date.now(); localStorage.setItem('bc-theme', theme); localStorage.setItem('bc_disc_v1', String(n)); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_turbo_bar_until', String(n + 864e5)); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: n, analytics: false, marketing: false })); } catch (e) {} }, theme);
    await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
    const page = await ctx.newPage();
    for (const [name, p] of PAGES) {
      if (ONLY && !ONLY.split(',').includes(name)) continue;
      await page.goto(BASE + p, { waitUntil: 'load' });
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); } window.scrollTo(0, 0); document.querySelectorAll('[data-rv]').forEach((e) => e.classList.add('rv-in', 'rv-done')); });
      await page.waitForTimeout(250);
      const f = path.join(OUT, `${name}-${vt}-${theme}.jpg`);
      await page.screenshot({ path: f, fullPage: true, type: 'jpeg', quality: 70 });
      console.log('ok', path.basename(f));
    }
    await ctx.close();
  }
  await browser.close();
})();
