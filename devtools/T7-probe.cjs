const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const r = await p.goto(process.argv[2], { waitUntil: 'domcontentloaded', timeout: 60000 });
  console.log(r.status(), p.url());
  await p.waitForTimeout(4000);
  console.log((await p.content()).slice(0, 1500));
  await b.close();
})();
