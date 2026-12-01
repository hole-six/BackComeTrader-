const { chromium } = require('playwright');
(async () => {
  const [url, out, w = '1440'] = process.argv.slice(2);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: +w, height: 900 }, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { localStorage.setItem('bc-theme', 'light'); localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); });
  const p = await ctx.newPage(); await p.goto(url, { waitUntil: 'networkidle' }).catch(() => {});
  await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } window.scrollTo(0, 0); });
  await p.waitForTimeout(500); await p.screenshot({ path: out, fullPage: true }); await b.close(); console.log(out);
})();
