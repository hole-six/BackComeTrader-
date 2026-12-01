// usage: node T1-clip.cjs <url> <selector> <out.png> [width]
const { chromium } = require('playwright');
(async () => {
  const [url, sel, out, w = '1440'] = process.argv.slice(2);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: +w, height: 900 }, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); } catch (e) {} });
  const p = await ctx.newPage();
  try { await p.goto(url, { waitUntil: 'networkidle', timeout: 45000 }); } catch (e) {}
  try { const bt = p.getByRole('button', { name: /^(ĐỒNG Ý|I AGREE|I UNDERSTAND)$/i }); if (await bt.count()) await bt.first().click({ timeout: 2000 }); } catch (e) {}
  const el = p.locator(sel).first(); await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
  await el.screenshot({ path: out });
  const info = await el.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
  console.log(out, info); await b.close();
})();
