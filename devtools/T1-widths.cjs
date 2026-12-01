const { chromium } = require('playwright');
(async () => {
  const base = 'http://localhost:4301'; const b = await chromium.launch();
  const routes = ['/vi', '/en', '/vi/about-us', '/vi/brand-assets', '/vi/contact-us', '/vi/partner', '/vi/cong-dong', '/vi/forex', '/vi/vip', '/en/privacy-policy', '/vi/dang-ky-hoan-phi'];
  for (const w of [375, 768, 1280, 1920]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); const p = await ctx.newPage(); const bad = [];
    for (const r of routes) { await p.goto(base + r, { waitUntil: 'load' }); const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (ov > 0) { const who = await p.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0, 3).map((e) => e.tagName + '.' + e.className)); bad.push(r + ' +' + ov + ' ' + who.join(' ; ')); } }
    console.log(w, bad.length ? bad.join('\n   ') : 'ok'); await ctx.close();
  }
  await b.close();
})();
