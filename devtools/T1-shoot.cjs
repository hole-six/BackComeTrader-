// usage: node T1-shoot.cjs <base> <outprefix> [--m|--d] path1 path2 ...
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  let [base, prefix, ...paths] = process.argv.slice(2);
  let vps = [{ w: 1440, h: 900, n: 'd' }, { w: 390, h: 844, n: 'm' }];
  if (paths[0] === '--d') { vps = [vps[0]]; paths.shift(); } else if (paths[0] === '--m') { vps = [vps[1]]; paths.shift(); }
  const out = path.join(__dirname, '..', 'docs', 'research', 'T1-home-static', 'shots');
  const browser = await chromium.launch();
  for (const vp of vps) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); } catch (e) {} });
    const page = await ctx.newPage();
    for (const p of paths) {
      try { await page.goto(base + p, { waitUntil: 'networkidle', timeout: 45000 }); } catch (e) { console.log('timeout', p); }
      await page.waitForTimeout(600);
      try { const b = page.getByRole('button', { name: /^(ĐỒNG Ý|I AGREE|AGREE|Đồng ý|I Agree)$/i }); if (await b.count()) await b.first().click({ timeout: 2000 }); } catch (e) {}
      await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 100)); } window.scrollTo(0, 0); });
      await page.waitForTimeout(700);
      const f = path.join(out, `${prefix}${p.replace(/\//g, '_')}-${vp.n}.png`);
      try { await page.screenshot({ path: f, fullPage: true, timeout: 60000 }); } catch (e) { console.log('shotfail', p, e.message.split('\n')[0]); }
      const h = await page.evaluate(() => [document.documentElement.scrollHeight, document.documentElement.scrollWidth]);
      console.log(f, h);
    }
    await ctx.close();
  }
  await browser.close();
})();
