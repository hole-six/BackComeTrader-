// node T7-view.cjs <path> <name> <w> <h> <scrollY...>   -> viewport screenshots at each scrollY; dismisses T0 disclaimer
const { chromium } = require('playwright');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T7-reader-app/shots';
(async () => {
  const [path, name, w, h, ...ys] = process.argv.slice(2);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +w, height: +h }, hasTouch: +w < 600, isMobile: +w < 600 });
  await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_turbo_bar_until', String(Date.now() + 864e5)); } catch (e) {} });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  await p.goto('http://localhost:4307/' + path.replace(/^\//, ''), { waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  for (const y of (ys.length ? ys : ['0'])) {
    await p.evaluate((y) => window.scrollTo(0, y), +y); await p.waitForTimeout(450);
    await p.screenshot({ path: `${OUT}/${name}-${y}.png` });
  }
  console.log(name, errs.join('\n'));
  await b.close();
})();
