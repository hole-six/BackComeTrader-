// reskin-core: screenshots of /styleguide + header/footer, dark/light, 1440/390 on the local dist.
// Usage (from devtools/): node reskin-core-shots.cjs [port=4331] [outDir] [path,path...]
// Every non-localhost request is aborted (no backcom.io traffic). Disclaimer/cookie bar are pre-dismissed.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const port = process.argv[2] || '4331';
const out = process.argv[3] || path.join(__dirname, '..', 'docs/research/reskin-core/shots');
const paths = (process.argv[4] || '/styleguide,/vi').split(',');
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const report = [];
  for (const theme of ['dark', 'light']) {
    for (const w of [1440, 390]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: w > 800 ? 900 : 844 }, deviceScaleFactor: 1 });
      await ctx.route('**/*', (r) => (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(r.request().url()) ? r.continue() : r.abort()));
      await ctx.addInitScript((t) => {
        try {
          localStorage.setItem('bc-theme', t); localStorage.setItem('bc_disc_v1', String(Date.now()));
          localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }));
          localStorage.setItem('bc_rb_v1', String(Date.now()));
        } catch (e) {}
      }, theme);
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      for (const p of paths) {
        await page.goto(`http://localhost:${port}${p}`, { waitUntil: 'load' });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
        const slug = (p.replace(/\//g, '_') || '_root').replace(/^_/, '') || 'root';
        const base = path.join(out, `${slug}-${theme}-${w}`);
        await page.screenshot({ path: `${base}-top.png` });
        const info = await page.evaluate(() => {
          const logo = document.querySelector('.bc-logo-link .bc-logo');
          const r = logo && logo.getBoundingClientRect();
          return { scrollW: document.documentElement.scrollWidth, innerW: innerWidth, logo: r ? [Math.round(r.width), Math.round(r.height)] : null, theme: document.documentElement.dataset.theme, title: document.title, meta: document.querySelector('meta[name=theme-color]')?.content };
        });
        const ft = await page.$('footer.bc-footer');
        if (ft) await ft.screenshot({ path: `${base}-footer.png` });
        if (p === '/styleguide' || p === '/en/styleguide') await page.screenshot({ path: `${base}-full.png`, fullPage: true });
        report.push({ p, theme, w, ...info, errors: errors.splice(0) });
      }
      await ctx.close();
    }
  }
  await browser.close();
  console.log(JSON.stringify(report, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
