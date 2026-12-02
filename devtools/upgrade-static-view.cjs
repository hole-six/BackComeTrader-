// Clip one region of a static page for close inspection. Usage: node upgrade-static-view.cjs <path> <dark|light> <width> <selector|y> <out.png> [hover-selector]
'use strict';
const { chromium } = require('playwright');
const [, , p, theme = 'dark', w = '1440', target = '0', out = 'view.png', hover] = process.argv;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +w, height: 900 }, reducedMotion: 'reduce' });
  await ctx.addInitScript((theme) => { const n = Date.now(); localStorage.setItem('bc-theme', theme); localStorage.setItem('bc_disc_v1', String(n)); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_turbo_bar_until', String(n + 864e5)); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: n, analytics: false, marketing: false })); }, theme);
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.goto('http://localhost:4395' + p, { waitUntil: 'load' });
  await page.evaluate(() => document.querySelectorAll('[data-rv]').forEach((e) => e.classList.add('rv-in', 'rv-done')));
  if (/^\d+$/.test(target)) { await page.evaluate((y) => window.scrollTo(0, y), +target); await page.waitForTimeout(300); await page.screenshot({ path: out }); }
  else { const el = page.locator(target).first(); await el.scrollIntoViewIfNeeded(); if (hover) { await page.hover(hover); await page.waitForTimeout(250); } await page.waitForTimeout(250); await el.screenshot({ path: out }); }
  await b.close();
})();
