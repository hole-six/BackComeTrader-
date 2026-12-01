// Usage: node T7-shots.cjs <path> <name> [w] [full] [scrollY]
const { chromium } = require('playwright');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T7-reader-app/shots';
(async () => {
  const [path, name, w = '1440', full = '1', sy = '0'] = process.argv.slice(2);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +w, height: +w < 600 ? 844 : 900 }, deviceScaleFactor: 1, hasTouch: +w < 600, isMobile: +w < 600 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  p.on('requestfailed', (r) => errs.push('failed: ' + r.url()));
  p.on('response', (r) => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
  await p.goto('http://localhost:4307/' + path.replace(/^\//, ''), { waitUntil: 'networkidle' });
  await p.waitForTimeout(700);
  if (+sy) { await p.evaluate((y) => window.scrollTo(0, y), +sy); await p.waitForTimeout(500); }
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: full === '1' });
  const ov = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  console.log(name, JSON.stringify(ov), errs.slice(0, 15).join('\n'));
  await b.close();
})();
