// Ratings task: screenshots of every surface that used to show a self-scored rating, desktop (1440) + phone (390).
// Usage (from devtools/): node ratings-shots.cjs <port> <outDir> [tag]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const PORT = process.argv[2] || '4352';
const OUT = process.argv[3] || path.join(__dirname, 'out-ratings');
const TAG = process.argv[4] || 'shot';
const BASE = `http://localhost:${PORT}`;
fs.mkdirSync(OUT, { recursive: true });
const SHOTS = [
  // [name, url, selector to clip (null = viewport top), scroll target]
  ['detail-hero', '/vi/broker/exness', 'header.xcyvcpy'],
  ['detail-overview', '/vi/broker/exness', '#tong-quan'],
  ['detail-reviews', '/vi/broker/exness', '#reviews'],
  ['detail-hero-en-cx', '/en/exchange/okx', 'header.xcyvcpy'],
  ['detail-overview-en-cx', '/en/exchange/okx', '#overview'],
  ['detail-reviews-en-cx', '/en/exchange/okx', '#reviews'],
  ['detail-hero-tickmill', '/vi/broker/tickmill', 'header.xcyvcpy'],
  ['detail-hero-vtm', '/en/broker/vtmarkets', 'header.xcyvcpy'],
  ['hub-fx', '/vi/broker', '.bkh-table'],
  ['hub-fx-picks', '/vi/broker', '.bkh-pick'],
  ['hub-cx', '/en/exchange', '.bkh-table'],
  ['compare', '/vi/so-sanh-hoan-phi-cac-san', 'section.bct-tool'],
  ['compare-en', '/en/so-sanh-hoan-phi-cac-san', 'section.bct-tool'],
];
(async () => {
  const browser = await chromium.launch();
  for (const [w, h, sfx] of [[1440, 900, 'd'], [390, 844, 'm']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await ctx.route('**/*', (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
    await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('bc_turbo_bar_until', String(Date.now() + 864e5)); } catch {} });
    const page = await ctx.newPage();
    for (const [name, url, sel] of SHOTS) {
      await page.goto(BASE + url, { waitUntil: 'load' });
      await page.waitForTimeout(400);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      await page.addStyleTag({ content: 'header.bc-header,.bc-header,[data-site-header],#bk2-mbar{position:static!important} [class*=cookie],[class*=consent]{display:none!important}' }).catch(() => {});
      const el = page.locator(sel).first();
      if (!(await el.count())) { console.log('missing', name, sel); continue; }
      await el.scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
      const file = path.join(OUT, `${TAG}-${name}-${sfx}.png`);
      await el.screenshot({ path: file });
      console.log(name, sfx, 'overflowX=' + ov);
    }
    await ctx.close();
  }
  await browser.close();
})();
