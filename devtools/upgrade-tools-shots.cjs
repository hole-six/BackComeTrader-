// upgrade-tools-shots: before/after screenshots of the /tools area for the "refine, don't redesign" upgrade
// (docs/brand/UPGRADE-GUIDE.md). usage (from devtools/): node upgrade-tools-shots.cjs <before|after> [filter]
// Serve dist first: node scripts/serve.mjs 4393. Output: docs/research/upgrade/tools/<phase>/<page>-<w>-<theme>.png
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:4393';
const phase = process.argv[2] || 'before';
const filter = process.argv[3] || '';
const OUT = path.join(__dirname, '..', 'docs/research/upgrade/tools', phase);
fs.mkdirSync(OUT, { recursive: true });
const PAGES = [
  ['hub', 'vi/tools'], ['hub-en', 'en/tools'],
  ['lotsize', 'vi/tools/position-size-calculator'], ['lotsize-en', 'en/tools/position-size-calculator'],
  ['econcal', 'vi/tools/economic-calendar'], ['econcal-en', 'en/tools/economic-calendar'],
  ['sessions', 'vi/tools/gio-giao-dich-forex'], ['sessions-en', 'en/tools/forex-market-hours'],
  ['candlestick', 'vi/tools/candlestick-patterns'], ['candlestick-en', 'en/tools/candlestick-patterns'],
  ['feargreed', 'vi/tools/chi-so-so-hai-tham-lam'], ['feargreed-en', 'en/tools/fear-greed-index'],
  ['account', 'vi/tools/kiem-tra-tai-khoan'], ['account-en', 'en/tools/account-checker'],
];
const FNG = path.join(__dirname, '..', 'docs/research/rea/tools/api/fng-limit31.json');
(async () => {
  const b = await chromium.launch();
  for (const [name, p] of PAGES) {
    if (filter && !name.includes(filter)) continue;
    // EN pages: only the 1440 dark + 390 light pair (VI gets the full 4)
    const combos = name.endsWith('-en') ? [[1440, 'dark'], [390, 'light']] : [[1440, 'dark'], [1440, 'light'], [390, 'dark'], [390, 'light']];
    for (const [w, theme] of combos) {
      const ctx = await b.newContext({ viewport: { width: w, height: 900 }, timezoneId: 'Asia/Ho_Chi_Minh', reducedMotion: 'reduce', deviceScaleFactor: 1 });
      await ctx.route('**/*', (r) => {
        const u = new URL(r.request().url());
        if (/alternative\.me$/.test(u.hostname) && fs.existsSync(FNG)) return r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(FNG) });
        if (/(^|\.)backcom\.io$|cloudflare\.com$|google(tagmanager|-analytics)\.com$/.test(u.hostname)) return r.abort();
        return r.continue();
      });
      await ctx.addInitScript((t) => { try { const n = Date.now(); localStorage.setItem('bc-theme', t); localStorage.setItem('bc_disc_v1', String(n)); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: n, analytics: false, marketing: false })); localStorage.setItem('bc_turbo_bar_until', String(n + 864e6)); } catch (e) {} }, theme);
      const pg = await ctx.newPage();
      try { await pg.goto(`${BASE}/${p}`, { waitUntil: 'networkidle', timeout: 30000 }); } catch (e) { console.log('slow', p); }
      // reveal everything (reveal-on-scroll + lazy images) before the full-page capture
      await pg.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } window.scrollTo(0, 0); });
      await pg.waitForTimeout(700);
      const f = path.join(OUT, `${name}-${w}-${theme}.png`);
      await pg.screenshot({ path: f, fullPage: true });
      console.log(path.relative(process.cwd(), f));
      await ctx.close();
    }
  }
  await b.close();
})();
