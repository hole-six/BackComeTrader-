// Layout v3 side-by-side screenshots: backcom.io vs our local build, 1440 and 390, dark and light.
// Usage (from devtools/): node layout-v3-shots.cjs --out=../docs/research/layout-v3/home --ours=http://localhost:4431/vi
//        [--src=https://backcom.io/vi] [--only=ours|src] [--full] [--name=home]
// Writes <name>-<src|ours>-<width>-<theme>.png and, when both exist, <name>-sbs-<width>-<theme>.png (side by side).
// Theme is forced through localStorage 'bc-theme' (both sites share the key) plus data-theme on <html>.
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const OUT = path.resolve(arg('out', '../docs/research/layout-v3/home'));
const OURS = arg('ours', 'http://localhost:4431/vi');
const SRC = arg('src', 'https://backcom.io/vi');
const ONLY = arg('only', '');
const NAME = arg('name', 'home');
const FULL = process.argv.includes('--full');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const targets = [['src', SRC], ['ours', OURS]].filter(([k]) => !ONLY || ONLY === k);
  for (const [who, url] of targets) {
    for (const width of [1440, 390]) {
      for (const theme of ['dark', 'light']) {
        const ctx = await browser.newContext({ viewport: { width, height: width > 600 ? 900 : 844 }, deviceScaleFactor: 1, colorScheme: theme });
        await ctx.addInitScript((th) => {
          try {
            localStorage.setItem('bc-theme', th);
            const now = String(Date.now());
            localStorage.setItem('bc_disc_v1', now);
            localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }));
            localStorage.setItem('bc_riskbar_v1', '1');
          } catch (e) {}
        }, theme);
        if (who === 'ours') await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
        const page = await ctx.newPage();
        try {
          await page.goto(url, { waitUntil: who === 'src' ? 'domcontentloaded' : 'load', timeout: 60000 });
          await page.evaluate((th) => { document.documentElement.setAttribute('data-theme', th); document.documentElement.classList.toggle('dark', th === 'dark'); }, theme);
          await page.waitForTimeout(who === 'src' ? 4500 : 1800);
          if (FULL) {
            // trigger reveal-on-scroll content before a full-page capture
            // instant scroll from Node (html has scroll-behavior: smooth; fast smooth scrolls skip the observers)
            const H = await page.evaluate(() => document.documentElement.scrollHeight);
            for (let y = 0; y < H; y += 400) { await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y); await page.waitForTimeout(110); }
            await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' })); await page.waitForTimeout(1200);
          }
          const file = path.join(OUT, `${NAME}-${who}-${width}-${theme}${FULL ? '-full' : ''}.png`);
          await page.screenshot({ path: file, fullPage: FULL });
          console.log('shot', file);
        } catch (e) { console.log('fail', who, width, theme, e.message.split('\n')[0]); }
        await ctx.close();
      }
    }
  }
  // side-by-side sheets: backcom.io (left) vs ours (right) for every width/theme that has both shots
  const sbs = await browser.newPage();
  for (const width of [1440, 390]) for (const theme of ['dark', 'light']) {
    const f = (w) => path.join(OUT, `${NAME}-${w}-${width}-${theme}${FULL ? '-full' : ''}.png`);
    if (!fs.existsSync(f('src')) || !fs.existsSync(f('ours'))) continue;
    const img = (w) => 'data:image/png;base64,' + fs.readFileSync(f(w)).toString('base64');
    const cw = width > 600 ? 720 : 390;
    await sbs.setViewportSize({ width: cw * 2 + 48, height: 600 });
    await sbs.setContent(`<body style="margin:0;background:#3a3a40;font:600 14px system-ui;color:#fff;display:flex;gap:16px;padding:16px"><figure style="margin:0;width:${cw}px"><figcaption style="padding:0 0 8px">backcom.io</figcaption><img src="${img('src')}" style="width:100%;display:block"></figure><figure style="margin:0;width:${cw}px"><figcaption style="padding:0 0 8px">BackComTrader v3</figcaption><img src="${img('ours')}" style="width:100%;display:block"></figure></body>`);
    await sbs.waitForTimeout(300);
    const out = path.join(OUT, `${NAME}-sbs-${width}-${theme}${FULL ? '-full' : ''}.png`);
    await sbs.screenshot({ path: out, fullPage: true }); console.log('sbs', out);
  }
  await browser.close();
})();
