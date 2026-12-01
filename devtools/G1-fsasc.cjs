// G1: dump the FSA Seychelles Securities Dealer list (tabbed page)
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('https://fsaseychelles.sc/regulated-entities/capital-markets', { waitUntil: 'networkidle', timeout: 90000 });
  await p.getByText('Securities Dealer', { exact: true }).first().click(); await p.waitForTimeout(4000);
  let all = '';
  for (let k = 0; k < 40; k++) {
    all += await p.evaluate(() => document.body.innerText) + '\n=====PAGE=====\n';
    const next = p.locator('a:has-text("Next"), button:has-text("Next"), a:has-text("›"), li.next a').first();
    if (!(await next.count()) || !(await next.isVisible().catch(() => false))) break;
    await next.click().catch(() => {}); await p.waitForTimeout(2500);
  }
  fs.writeFileSync(process.argv[2], 'URL: https://fsaseychelles.sc/regulated-entities/capital-markets (tab Securities Dealer)\n\n' + all);
  await b.close();
})();
