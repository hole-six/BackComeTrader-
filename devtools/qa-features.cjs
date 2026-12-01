// QA-1: spot-check integration features: crypto code copy button, account checker ?san= preselect, redirected links.
const { chromium } = require('playwright');
const B = 'http://localhost:4310';
const INIT = () => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('bc_riskbar_v1', '1'); } catch (e) {} };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ permissions: ['clipboard-read', 'clipboard-write'] }); await ctx.addInitScript(INIT);
  const p = await ctx.newPage();
  await p.goto(B + '/en/ma-gioi-thieu-backcom-crypto'); await p.waitForTimeout(400);
  const btn = p.locator('[data-cc-copy="BCVIP"]'); await btn.click(); await p.waitForTimeout(150);
  console.log('copy:', await btn.getAttribute('data-state'), JSON.stringify(await btn.locator('[aria-live]').textContent()), 'clipboard=', await p.evaluate(() => navigator.clipboard.readText()));
  await p.goto(B + '/vi/tools/kiem-tra-tai-khoan?san=xm'); await p.waitForTimeout(600);
  console.log('?san=xm selected:', await p.locator('.ac-broker.is-on').getAttribute('data-broker'));
  await p.goto(B + '/en/tools/account-checker?broker=vantage'); await p.waitForTimeout(600);
  console.log('?broker=vantage selected:', await p.locator('.ac-broker.is-on').getAttribute('data-broker'));
  await p.goto(B + '/vi/broker'); console.log('xm-checker link ->', await p.locator('a[href*="kiem-tra-tai-khoan?san="]').first().getAttribute('href'));
  await b.close();
})();
