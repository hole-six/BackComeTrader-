// Screenshots for the supported-brokers switch (docs/DECISIONS.md "Supported brokers" 2026-12-02): home + broker hub,
// vi + en, 1440 + 390. Usage: node devtools/shot-supported-brokers.cjs [base]
const { chromium } = require('playwright');
const path = require('path');
const base = process.argv[2] || 'http://localhost:4390';
const out = path.join(__dirname, '..', 'docs/research/supported-brokers');
(async () => {
  const browser = await chromium.launch();
  for (const w of [1440, 390]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w === 390 ? 844 : 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' }); // reduced motion: scroll-driven fades would leave sections blank in a full-page capture
    await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); } catch (e) {} });
    await ctx.route(/^(?!http:\/\/localhost)/, (r) => r.abort());
    const page = await ctx.newPage();
    for (const [name, url] of [['home-vi', '/vi'], ['home-en', '/en'], ['broker-vi', '/vi/broker'], ['broker-en', '/en/broker']]) {
      await page.goto(base + url, { waitUntil: 'load' });
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } window.scrollTo(0, 0); });
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(out, `${name}-${w}.png`), fullPage: true });
      console.log('shot', name, w);
    }
    await ctx.close();
  }
  // mega menu + footer at desktop
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) {} });
  const page = await ctx.newPage();
  for (const lang of ['vi', 'en']) {
    await page.goto(`${base}/${lang}`, { waitUntil: 'load' });
    await page.evaluate(() => { const d = document.querySelectorAll('details[data-bcnav-bar]')[0]; d.open = true; const b = document.getElementById('bcdc'); if (b) b.hidden = true; });
    await page.locator('details[data-bcnav-bar] li[data-sub="forex"]').first().hover().catch(() => {});
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(out, `mega-${lang}-1440.png`), clip: { x: 0, y: 0, width: 1440, height: 560 } });
    await page.locator('footer').screenshot({ path: path.join(out, `footer-${lang}-1440.png`) });
    console.log('shot mega/footer', lang);
  }
  await browser.close();
})();
