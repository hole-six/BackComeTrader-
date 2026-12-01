// parity-tools-shots: side-by-side screenshots (local dist vs backcom.io, read-only page loads, no form submits) for manual review.
'use strict';
const { chromium } = require('playwright');
const OUT = process.argv[2] || '.';
const pages = [['vi/tools', 1440], ['vi/tools', 390], ['en/tools/position-size-calculator', 1440], ['en/tools/account-checker', 390], ['vi/tools/gio-giao-dich-forex', 1440], ['en/tools/fear-greed-index', 1440]];
(async () => {
  const b = await chromium.launch();
  for (const [p, w] of pages) {
    for (const [tag, base] of [['local', 'http://localhost:4324'], ['source', 'https://backcom.io']]) {
      const ctx = await b.newContext({ viewport: { width: w, height: 900 }, timezoneId: 'Asia/Ho_Chi_Minh' });
      await ctx.addInitScript(() => { try { const n = Date.now(); localStorage.setItem('bc_disc_v1', String(n)); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: n, analytics: false, marketing: false })); localStorage.setItem('bc_turbo_bar_until', String(n + 864e6)); } catch (e) {} });
      const pg = await ctx.newPage();
      try { await pg.goto(`${base}/${p}`, { waitUntil: 'networkidle', timeout: 45000 }); } catch (e) { console.log('slow', tag, p); }
      await pg.waitForTimeout(1200);
      const f = `${OUT}/${p.replace(/\//g, '_')}-${w}-${tag}.png`;
      await pg.screenshot({ path: f, fullPage: false });
      if (p === 'vi/tools' && w === 1440) { const el = await pg.$('.hub-groups, section:has(h2#cong-cu)'); if (el) await el.screenshot({ path: f.replace('.png', '-groups.png') }); }
      console.log(f);
      await ctx.close();
    }
  }
  await b.close();
})();
