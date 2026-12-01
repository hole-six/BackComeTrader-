// Screenshot local (or source) pages. node T4-shot.cjs <path> <outName> [width=1440] [full=1] [base=http://localhost:4304]
// Hides the source's disclaimer modal / sticky promo bar so comparisons line up. Prints console errors.
const { chromium } = require('playwright');
const path = require('path');
const OUT = 'C:/Users/AnhDuong/AppData/Local/Temp/claude/a01f03656898f0cb/2b18a284-3f4a-4423-bffe-262e4ce32baa/scratchpad';
(async () => {
  const [, , p, name, w = '1440', full = '1', base = 'http://localhost:4304', clipH = '0'] = process.argv;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +w, height: +w < 800 ? 844 : 900 }, timezoneId: 'Asia/Ho_Chi_Minh', locale: 'vi-VN' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
  await page.goto(base + p, { waitUntil: 'load', timeout: 90000 });
  await page.addStyleTag({ content: '[role=alertdialog],[aria-modal=true]:not([data-cs-close]),.bc-disc,header.fixed,header[class*=fixed]{display:none!important} *{animation-duration:0s!important;transition-duration:0s!important}' }).catch(() => {});
  await page.waitForTimeout(2500);
  for (let y = 0; y < 30000; y += 800) { await page.mouse.wheel(0, 800); await page.waitForTimeout(60); }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(600);
  const opts = { path: path.join(OUT, name + '.png'), fullPage: full === '1', timeout: 90000 };
  if (+clipH) { opts.fullPage = true; opts.clip = { x: 0, y: 0, width: +w, height: +clipH }; }
  await page.screenshot(opts);
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log(name, 'overflowX=', ov, errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no console errors');
  await b.close();
})();
