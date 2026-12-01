// Side-by-side screenshots for the non-automatable promo obligations (visual parity). GET-only on backcom.io; nothing is submitted.
// node parity-promos-shots.cjs [base=http://localhost:4323]  -> docs/research/T3-promos-events/parity/*.png
const { chromium } = require('playwright');
const path = require('path');
const base = process.argv[2] || 'http://localhost:4323';
const OUT = path.join(__dirname, '..', 'docs/research/T3-promos-events/parity');
const SHOTS = [
  ['/vi/exness-turbo', 1440, '.tb-hero'], ['/vi/exness-turbo', 390, '.tb-hero'],
  ['/vi/xm-lucky-draw', 1440, null], ['/vi/okx-bot', 1440, null],
  ['/vi/bonus/vantage-levelup-x3-diem-thuong', 390, null], ['/vi/lamboea', 1440, null],
];
(async () => {
  const b = await chromium.launch();
  for (const [url, w, sel] of SHOTS) {
    for (const [tag, origin] of [['local', base], ['source', 'https://backcom.io']]) {
      const ctx = await b.newContext({ viewport: { width: w, height: w > 500 ? 900 : 844 }, reducedMotion: 'reduce' });
      await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_consent_v1', '1'); } catch (e) {} });
      const p = await ctx.newPage();
      try {
        await p.goto(origin + url, { waitUntil: 'load', timeout: 90000 });
        await p.waitForTimeout(2500);
        const file = path.join(OUT, `${url.replace(/\//g, '_').slice(1)}-${w}-${tag}.png`);
        const el = sel ? p.locator(sel).first() : null;
        if (el && (await el.count())) await el.screenshot({ path: file }); else await p.screenshot({ path: file });
        console.log('shot', file);
      } catch (e) { console.log('skip', tag, url, String(e).slice(0, 120)); }
      await ctx.close();
    }
  }
  await b.close();
})();
