// Footer element screenshots. usage: node T0-footer.cjs <base> <prefix> <lang> <path>
const { chromium } = require('playwright'); const path = require('path');
const OUT = path.join(__dirname, '../docs/research/T0-foundation/shots');
(async () => {
  const [base, pre, lang, P0] = process.argv.slice(2); const P = '/' + P0.replace(/^[/]+/, '');
  const b = await chromium.launch();
  for (const [w, h, n] of [[1440, 900, 'd'], [390, 844, 'm']]) for (const theme of ['dark', 'light']) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript((t) => { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('bc-theme', t); }, theme);
    const p = await ctx.newPage(); await p.goto(base + P, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(1500);
    await p.addStyleTag({ content: '.bc-support,.bc-support-links{display:none!important}' });
    const f = await p.$('footer');
    try { await f.screenshot({ path: `${OUT}/${pre}-${lang}-${n}-${theme}-footer.png`, timeout: 20000 }); } catch (e) { console.error(e.message); }
    await ctx.close();
  }
  await b.close();
})();
