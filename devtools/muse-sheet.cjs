const { chromium } = require('playwright');
const path = require('path');
const { pathToFileURL } = require('url');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  await p.goto(pathToFileURL(path.resolve(__dirname, '../docs/brand/muse/zip/sheet.html')).href);
  await p.waitForTimeout(3000);
  await p.screenshot({ path: path.resolve(__dirname, '../docs/brand/muse/contact-sheet.png'), fullPage: true });
  await b.close();
})();
