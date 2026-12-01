// T3: screenshot pages (desktop 1440 + mobile 390), dump text + network. Usage:
// node T3-shoot.cjs <outPrefixDir> <url1> [url2...]   (urls may be http://localhost:4303/... or https://backcom.io/...)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const [outDir, ...urls] = process.argv.slice(2);
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const widths = (process.env.WIDTHS || '1440,390').split(',').map(Number);
  for (const url of urls) {
    for (const w of widths) {
      const ctx = await browser.newContext({ viewport: { width: w, height: w > 800 ? 900 : 844 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const net = [];
      page.on('request', (r) => { const u = r.url(); if (!/\.(png|jpe?g|webp|avif|svg|woff2?|css|gif|ico)(\?|$)/.test(u)) net.push(r.method() + ' ' + u); });
      const errs = [];
      page.on('pageerror', (e) => errs.push(String(e)));
      page.on('response', (r) => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
      try { await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }); } catch (e) { errs.push('goto ' + e.message); }
      for (const t of ['Đồng ý','ĐỒNG Ý','I agree','I Agree','Agree']) { const b = page.getByRole('button', { name: t, exact: true }); if (await b.count().catch(()=>0)) { await b.first().click({ timeout: 3000 }).catch(()=>{}); break; } }
      await page.addStyleTag({ content: '*{scroll-behavior:auto!important}' + (url.includes('localhost') ? 'body{margin:0;background:var(--color-page);color:var(--color-ink);font-family:var(--font-sans)}' + (process.env.CHROME ? '' : 'body > *:not(main):not(script){display:none!important}') : '') }).catch(()=>{});
      // scroll to bottom slowly to trigger lazy content
      await page.waitForLoadState("load").catch(()=>{}); await page.evaluate(async () => {
        for (let y = 0; y < (document.documentElement.scrollHeight||0); y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); }
        window.scrollTo(0, 0);
      }).catch(()=>{});
      await page.waitForTimeout(800);
      if (!process.env.KEEPFIXED) await page.evaluate(() => { for (const el of document.querySelectorAll('body *')) { const cs = getComputedStyle(el); if (cs.position === 'fixed') el.style.setProperty('display', 'none', 'important'); } document.documentElement.style.overflow='auto'; document.body.style.overflow='auto'; }).catch(()=>{});
      const slug = url.replace(/^https?:\/\/[^/]+\//, '').replace(/\//g, '__') || 'root';
      const host = url.includes('localhost') ? 'local' : 'src';
      const base = path.join(outDir, `${host}-${slug}-${w}`);
      if (!process.env.NOSHOT) { try { await page.screenshot({ path: base + '.png', fullPage: true, timeout: 120000, animations: 'disabled' }); } catch (e) { errs.push('shot ' + e.message.slice(0,60)); } }
      if (w === widths[0]) {
        fs.writeFileSync(base + '.txt', await page.evaluate(() => document.body.innerText));
        fs.writeFileSync(base + '.net.txt', net.join('\n'));
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      console.log(url, w, 'overflow', overflow, 'errors', errs.length ? errs.slice(0, 8).join(' | ') : 'none');
      await ctx.close();
    }
  }
  await browser.close();
})();
