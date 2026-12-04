// Gold hub front-end: screenshot the tools hub bento + open the Tools menu (header) to see the gold entry.
// Usage: node devtools/gold-fe-hub.cjs <base> <dir>
const { chromium } = require('playwright');
const path = require('path');
const base = process.argv[2]; const dir = process.argv[3];
(async () => {
  const b = await chromium.launch();
  for (const [w, lang] of [[1440, 'vi'], [390, 'en']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 } });
    await ctx.addInitScript(() => { localStorage.setItem('bc_disc_v1', String(Date.now())); });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`${base}/${lang}/tools`, { waitUntil: 'load' }); await p.waitForTimeout(1200);
    await p.addStyleTag({ content: 'html{scroll-behavior:auto!important}#bc-rb{display:none!important}' });
    const el = p.locator('.hub3-bento'); await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
    await el.screenshot({ path: path.join(dir, `hub-${w}.png`) });
    console.log(w, 'hscroll', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'gold links', await p.locator(`a[href="/${lang}/${lang === 'vi' ? 'gia-vang' : 'gold-price'}"]`).count(), 'errors', errs);
    if (w === 1440) {
      await p.evaluate(() => scrollTo(0, 0));
      const btn = p.locator('header summary, header button').filter({ hasText: 'Công Cụ' }).first();
      await btn.hover(); await btn.click().catch(() => {}); await p.waitForTimeout(600);
      await p.screenshot({ path: path.join(dir, 'menu-1440.png') });
    }
    await ctx.close();
  }
  await b.close();
})();
