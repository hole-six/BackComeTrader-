// QA-1: light/dark toggle + language switch across representative pages (local, port 4310).
// For each page: toggle theme via the header button -> html[data-theme] flips, body/main backgrounds follow,
// choice persists on the next page; language link -> lands on the alternate URL with the right <html lang>.
const { chromium } = require('playwright');
const BASE = 'http://localhost:4310';
const PAGES = ['/vi', '/en', '/vi/broker/exness', '/en/exchange/binance', '/vi/exness-turbo', '/vi/bonus', '/vi/tools',
  '/en/tools/economic-calendar', '/vi/blog', '/vi/cach-tinh-margin-margin-la-gi', '/vi/about-us', '/en/contact-us',
  '/en/ma-gioi-thieu-backcom-crypto', '/vi/tools/chart', '/en/library'];
const INIT = () => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('bc_riskbar_v1', '1'); } catch (e) {} };

(async () => {
  const browser = await chromium.launch();
  let fails = 0;
  for (const p of PAGES) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(INIT);
    const page = await ctx.newPage();
    await page.goto(BASE + p, { waitUntil: 'load' });
    await page.waitForTimeout(300);
    const read = () => page.evaluate(() => {
      const cs = (el) => (el ? getComputedStyle(el).backgroundColor : null);
      return { theme: document.documentElement.dataset.theme, html: cs(document.documentElement), body: cs(document.body), lang: document.documentElement.lang, stored: localStorage.getItem('bc-theme') };
    });
    const before = await read();
    const btn = page.locator('[data-bc-theme-toggle]:visible').first();
    let after = null, err = [];
    if (await btn.count()) { await btn.click(); await page.waitForTimeout(250); after = await read(); } else err.push('no visible theme toggle');
    if (after) {
      if (after.theme === before.theme) err.push('theme did not flip');
      if (after.body === before.body) err.push(`body bg unchanged (${after.body})`);
      if (after.stored !== after.theme) err.push('not persisted');
    }
    // persists across navigation
    await page.reload({ waitUntil: 'load' });
    const re = await read(); if (after && re.theme !== after.theme) err.push('theme lost on reload');
    // language switch
    const want = before.lang.startsWith('vi') ? 'en' : 'vi';
    const link = page.locator(`a[data-bc-lang-link="${want}"]`).first();
    let langInfo = '';
    if (await link.count()) {
      const href = await link.getAttribute('href');
      await page.evaluate((h) => { const a = document.querySelector(`a[data-bc-lang-link][href="${h}"]`); a.click(); }, href);
      await page.waitForLoadState('load'); await page.waitForTimeout(200);
      const now = await read(); const url = new URL(page.url()).pathname.replace(/\/$/, '');
      langInfo = `${want} -> ${url} (${now.lang}, theme ${now.theme})`;
      if (!now.lang.startsWith(want)) err.push('lang switch landed on wrong language');
      if (url !== href.replace(/\/$/, '')) err.push(`lang switch went to ${url} not ${href}`);
      if (after && now.theme !== after.theme) err.push('theme not kept after lang switch');
    } else err.push(`no ${want} language link`);
    if (err.length) fails++;
    console.log(`${err.length ? 'FAIL' : 'ok  '} ${p}  ${before.theme}->${after && after.theme} body ${before.body} -> ${after && after.body}  | ${langInfo}${err.length ? '\n      ' + err.join('; ') : ''}`);
    await ctx.close();
  }
  console.log(fails ? `${fails} page(s) failed` : 'all pages ok');
  await browser.close();
})();
