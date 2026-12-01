// reskin-pages-b-segs: viewport-sized screenshots down a page (for reviewing below-the-fold sections).
//   node reskin-pages-b-segs.cjs <outDir> <port> <page> <theme> <width> [maxSegments] [startY]
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const [OUT, PORT, PAGE, TH = 'dark', W = '1440', MAX = '8', START = '0'] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  try {
    const H = +W < 600 ? 844 : 900;
    const ctx = await b.newContext({ viewport: { width: +W, height: H }, timezoneId: 'Asia/Ho_Chi_Minh' });
    // public keyless chart feeds only (read-only market data); everything else, backcom.io included, is aborted
    await ctx.route(/^https?:\/\/(?!localhost)/, (r) => (/^https:\/\/(api\.hyperliquid\.xyz|api\.binance\.com|data-api\.binance\.vision|api\.frankfurter\.dev)\//.test(r.request().url()) ? r.continue() : r.abort()));
    await ctx.addInitScript((t) => { try { const n = Date.now(); localStorage.setItem('bc-theme', t); localStorage.setItem('bc_disc_v1', String(n)); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: n, analytics: false, marketing: false })); localStorage.setItem('bc_turbo_bar_until', String(n + 864e6)); localStorage.setItem('bc_risk_bar_v1', String(n)); } catch (e) {} }, TH);
    const pg = await ctx.newPage();
    await pg.goto(`http://localhost:${PORT}/${PAGE}`, { waitUntil: 'load', timeout: 60000 }).catch(() => {});
    await pg.waitForTimeout(1200);
    await pg.addStyleTag({ content: '.bc-risk,.bc-riskbar,[class*=risk-bar],#bcdc{display:none!important}' }).catch(() => {});
    const total = await pg.evaluate(() => document.documentElement.scrollHeight);
    let i = 0;
    for (let y = +START; y < total && i < +MAX; y += H - 60, i++) {
      await pg.evaluate((yy) => window.scrollTo(0, yy), y);
      await pg.waitForTimeout(700);
      const f = `${OUT}/${PAGE.replace(/\//g, '_')}-${W}-${TH}-seg${i}.png`;
      await pg.screenshot({ path: f });
      console.log(f, y, '/', total);
    }
  } finally { await b.close(); }
})();
