// Layout v3: screenshot each top-level section of a page (one PNG per section) for review.
// Usage (from devtools/): node layout-v3-sections.cjs --url=http://localhost:4431/vi --out=../docs/research/layout-v3/home/sections
//        [--width=1440] [--theme=dark] [--sel=".h3 > section"] [--prefix=home]
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const URL_ = arg('url', 'http://localhost:4431/vi');
const OUT = path.resolve(arg('out', '../docs/research/layout-v3/home/sections'));
const W = +arg('width', '1440');
const THEME = arg('theme', 'dark');
const SEL = arg('sel', '.h3 > section, .bc-footer');
const PREFIX = arg('prefix', 'home');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: W, height: W > 600 ? 900 : 844 }, colorScheme: THEME });
  await ctx.addInitScript((th) => {
    try {
      localStorage.setItem('bc-theme', th);
      localStorage.setItem('bc_disc_v1', String(Date.now()));
      localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }));
      localStorage.setItem('bc_riskbar_v1', '1');
    } catch (e) {}
  }, THEME);
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(URL_, { waitUntil: 'load' });
  await page.evaluate((th) => document.documentElement.setAttribute('data-theme', th), THEME);
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += 500) { await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y); await page.waitForTimeout(90); }
  await page.waitForTimeout(900);
  // keep the sticky header and the floating support buttons out of section crops
  await page.addStyleTag({ content: '.bc-header{position:absolute!important}.bc-support,[data-bc-top],[data-sticky-cta]{display:none!important}' });
  const n = await page.$$eval(SEL, (els) => els.length);
  for (let i = 0; i < n; i++) {
    const el = (await page.$$(SEL))[i];
    const name = await el.evaluate((e) => (e.className || e.tagName).toString().split(/\s+/).filter((c) => /^(h3-|bc-ft|bc-footer)/.test(c))[0] || e.tagName.toLowerCase());
    const file = path.join(OUT, `${PREFIX}-${String(i).padStart(2, '0')}-${name}-${W}-${THEME}.png`);
    await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
    await el.screenshot({ path: file }).catch((e) => console.log('fail', name, e.message.split('\n')[0]));
    console.log('shot', path.basename(file));
  }
  if (errs.length) console.log('PAGE ERRORS', errs.join(' | '));
  await browser.close();
})();
