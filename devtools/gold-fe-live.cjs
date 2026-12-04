// Gold hub front-end: smoke check of the deployed pages (no mock assumptions). Usage: node devtools/gold-fe-live.cjs <base> <dir>
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const base = (process.argv[2] || 'https://backcomtrader.vn').replace(/\/$/, '');
const dir = path.resolve(process.argv[3] || 'gold-live');
fs.mkdirSync(dir, { recursive: true });
(async () => {
  const b = await chromium.launch();
  for (const p of ['/vi/gia-vang', '/en/gold-price']) for (const w of [1440, 390]) for (const t of ['dark', 'light']) {
    const ctx = await b.newContext({ viewport: { width: w, height: w > 800 ? 900 : 844 } });
    await ctx.addInitScript((th) => { try { localStorage.setItem('bc-theme', th); localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); } catch (e) {} }, t);
    const page = await ctx.newPage(); const errs = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (e) => errs.push('pageerror ' + e.message));
    page.on('response', (r) => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
    await page.goto(base + p, { waitUntil: 'load' });
    await page.waitForTimeout(3000);
    await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
    for (const id of ['#bang-gia', '#bieu-do', '#quy-doi', '#tin-vang', '#hoi-dap']) { await page.locator(id).scrollIntoViewIfNeeded(); await page.waitForTimeout(500); }
    await page.waitForTimeout(2500);
    const info = await page.evaluate(() => ({
      hs: document.documentElement.scrollWidth - innerWidth,
      status: (document.querySelector('[data-gd="status-t"]') || {}).textContent,
      sjc: (document.querySelector('[data-gd="sjc-sell"]') || {}).textContent, ring: (document.querySelector('[data-gd="ring-sell"]') || {}).textContent,
      world: (document.querySelector('[data-gd="world-usd"]') || {}).textContent, wvnd: (document.querySelector('[data-gd="world-vnd"]') || {}).textContent,
      spread: (document.querySelector('[data-gd="spread-sjc"]') || {}).textContent, rows: document.querySelectorAll('.gd-tbl tbody tr').length,
      brands: [...document.querySelectorAll('.gd-brand__n')].map((e) => e.textContent).join(','), legend: (document.querySelector('[data-gd="legend"]') || {}).textContent,
      chartMsg: (document.querySelector('[data-gd="chart-msg"]') || {}).textContent, news: document.querySelectorAll('.gd-nw').length,
      summary: !(document.querySelector('[data-gd="summary"]') || {}).hidden, tg: (document.querySelector('[data-gd="tg"]') || {}).href,
      live: !(document.querySelector('[data-gd-live]') || {}).hidden, banner: !(document.querySelector('[data-gd="banner"]') || {}).hidden,
    }));
    console.log(p, w, t, JSON.stringify(info), 'errors:', errs.length ? errs : 'none');
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
    const tag = `${p.split('/')[1]}-${w}-${t}`;
    await page.screenshot({ path: path.join(dir, `${tag}-top.png`) });
    if (t === 'dark') await page.screenshot({ path: path.join(dir, `${tag}-full.png`), fullPage: true });
    await ctx.close();
  }
  await b.close();
})();
