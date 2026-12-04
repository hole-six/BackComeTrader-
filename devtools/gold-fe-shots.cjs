// Gold hub front-end: per-section screenshots for visual review. Usage: node devtools/gold-fe-shots.cjs <base> <dir> [path] [widths] [themes]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const base = (process.argv[2] || 'http://localhost:4321').replace(/\/$/, '');
const dir = path.resolve(process.argv[3] || 'gold-shots');
const p = process.argv[4] || '/vi/gia-vang';
const widths = (process.argv[5] || '1440,390').split(',').map(Number);
const themes = (process.argv[6] || 'dark,light').split(',');
fs.mkdirSync(dir, { recursive: true });
(async () => {
  const b = await chromium.launch();
  for (const w of widths) for (const t of themes) {
    const ctx = await b.newContext({ viewport: { width: w, height: w > 800 ? 900 : 844 } });
    await ctx.addInitScript((th) => { try { localStorage.setItem('bc-theme', th); localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); } catch (e) {} }, t);
    const page = await ctx.newPage();
    await page.goto(base + p, { waitUntil: 'load' });
    await page.addStyleTag({ content: 'html{scroll-behavior:auto!important} .bc-risk, [class*=risk-bar], #bc-rb{display:none!important}' });
    await page.waitForTimeout(1500);
    for (const id of ['#bang-gia', '#bieu-do', '#quy-doi', '#tin-vang', '#hoi-dap']) { await page.locator(id).scrollIntoViewIfNeeded(); await page.waitForTimeout(400); }
    await page.waitForTimeout(1500);
    const tag = `${p.split('/')[1]}-${w}-${t}`;
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(dir, `${tag}-0top.png`) });
    for (const [n, sel] of [['1hero', '.gd-stage'], ['2table', '#bang-gia'], ['3chart', '#bieu-do'], ['4conv', '#quy-doi'], ['5news', '#tin-vang'], ['6tg', '.gd-tg-sec'], ['7faq', '#hoi-dap']]) {
      const el = page.locator(sel);
      await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      await el.screenshot({ path: path.join(dir, `${tag}-${n}.png`) });
    }
    await ctx.close();
  }
  await b.close();
})();
