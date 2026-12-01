const { chromium } = require('playwright');
const OUT = 'C:/Users/AnhDuong/Downloads/BackCom/docs/research/T7-reader-app/shots';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('https://backcom.io/vi/blog', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForTimeout(6000);
  await p.getByText('ĐỒNG Ý').click().catch(() => {});
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${OUT}/bc-blog-1440.png`, timeout: 90000 });
  await p.evaluate(() => window.scrollTo(0, 900)); await p.waitForTimeout(1200);
  await p.screenshot({ path: `${OUT}/bc-blog-1440-s2.png`, timeout: 90000 });
  await p.goto('https://backcom.io/vi/risk-of-ruin-la-gi-xac-suat-chay-tai-khoan', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForTimeout(6000);
  await p.screenshot({ path: `${OUT}/bc-post-1440.png`, timeout: 90000 });
  await p.evaluate(() => window.scrollTo(0, 1600)); await p.waitForTimeout(1200);
  await p.screenshot({ path: `${OUT}/bc-post-1440-s2.png`, timeout: 90000 });
  await b.close();
})();
