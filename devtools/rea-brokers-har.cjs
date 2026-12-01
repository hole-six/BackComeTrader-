// REA brokers area: record a HAR while using the broker/exchange tools (one headless chromium, closed at end).
// Usage: node devtools/rea-brokers-har.cjs <out.har> <url> [url...]
const { chromium } = require('playwright');
(async () => {
  const [har, ...urls] = process.argv.slice(2);
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ recordHar: { path: har, content: 'omit' }, viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_turbo_bar_until', String(Date.now() + 864e5)); } catch {} });
    const page = await ctx.newPage();
    for (const u of urls) {
      await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {});
      await page.waitForTimeout(4000);
      // exercise every chip / toggle button on the tools (no form submission, no external link click)
      const btns = page.locator('.bk4-calc .bk4-chip-btn, .bk4-calc .bk4-cmpbar, .bkh-bar .bkh-chips button, .bkh-bar .bkh-toggle, section.bct-tool thead th button');
      const n = Math.min(await btns.count(), 25);
      for (let i = 0; i < n; i++) await btns.nth(i).dispatchEvent('click').catch(() => {});
      await page.waitForTimeout(1500);
    }
    await ctx.close();
  } finally {
    await browser.close();
  }
})();
