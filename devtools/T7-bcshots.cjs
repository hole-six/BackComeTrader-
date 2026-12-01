const { chromium } = require('playwright');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T7-reader-app/shots';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  for (const [u, n] of [['https://backcom.io/vi/blog', 'bc-blog'], ['https://backcom.io/vi/risk-of-ruin-la-gi-xac-suat-chay-tai-khoan', 'bc-post']]) {
    await p.goto(u, { waitUntil: 'load', timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(4000);
    await p.screenshot({ path: `${OUT}/${n}-1440.png`, timeout: 90000 });
    const info = await p.evaluate(() => {
      const q = (s) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return { s, cls: e.className.toString().slice(0, 200), w: r.width, h: r.height, font: c.fontSize + '/' + c.lineHeight + ' ' + c.fontWeight, bg: c.backgroundColor, border: c.border, radius: c.borderRadius }; };
      return [q('header'), q('main h1'), q('article'), q('article p'), q('a[href*="/vi/"][class*="card"], article a, main a')].filter(Boolean);
    });
    console.log(n, JSON.stringify(info, null, 1));
  }
  await b.close();
})();
