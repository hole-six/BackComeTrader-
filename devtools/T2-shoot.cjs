// Usage: node T2-shoot.cjs <baseUrl> <prefix> path1 path2 ...   -> full-page screenshots desktop+mobile
const { chromium } = require('playwright');
const path = require('path');
const [base, prefix, ...paths] = process.argv.slice(2);
const out = path.join(__dirname, '..', 'docs', 'research', 'T2-brokers-exchanges', 'shots');
(async () => {
  const b = await chromium.launch();
  for (const [name, vp] of [['d', { width: 1440, height: 900 }], ['m', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({v:1,analytics:false,ads:false,ts:Date.now()})); localStorage.setItem('bc_riskbar_v1', String(Date.now())); localStorage.setItem('bc_turbo_bar_until', String(Date.now()+864e5)); } catch (e) {} });
    if (ctx.setDefaultTimeout) ctx.setDefaultTimeout(8000);
    const page = await ctx.newPage();
    const reqs = [];
    page.on('request', r => { const u = r.url(); if (!/\.(png|jpe?g|webp|svg|woff2?|css|avif|gif)(\?|$)/.test(u) && !u.includes('/_next/static')) reqs.push(r.method() + ' ' + u); });
    for (const p of paths) {
      try {
        await page.goto(base + '/' + p.replace(/^[/]+/, ''), { waitUntil: 'networkidle', timeout: 60000 });
      } catch (e) { console.log('goto', p, e.message); }
      try { const btn = page.getByRole('button', { name: /^(ĐỒNG Ý|I AGREE|AGREE|Đồng ý|I agree)$/i }); if (await btn.count()) await btn.first().click({ timeout: 2000 }); } catch (e) {}
      await page.addStyleTag({ content: '[data-rv]{opacity:1!important;translate:none!important;scale:none!important;transition:none!important}' }).catch(()=>{});
      // scroll to load lazies
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); } window.scrollTo(0, 0); });
      await page.waitForTimeout(800);
      const f = `${prefix}-${p.replace(/\//g, '_')}-${name}.png`;
      await page.screenshot({ path: path.join(out, f), fullPage: true });
      const h = await page.evaluate(() => [document.documentElement.scrollWidth, document.body.scrollHeight]);
      console.log(f, h.join('x'));
    }
    if (name === 'd') console.log('REQS', [...new Set(reqs)].join('\n'));
    await ctx.close();
  }
  await b.close();
})();
