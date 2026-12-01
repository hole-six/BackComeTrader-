// G1: open a page, click a tab by visible text, save innerText. Usage: node G1-tab.cjs <out> <url> <tabText> [tabText2]
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const [out, url, ...tabs] = process.argv.slice(2);
  const b = await chromium.launch(); const p = await (await b.newContext({ locale: 'en-US', viewport: { width: 1366, height: 900 } })).newPage();
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 }); await p.waitForTimeout(6000);
  for (const t of tabs) { const el = p.getByText(t, { exact: true }).first(); if (await el.count()) { await el.click({ timeout: 5000 }).catch(() => {}); await p.waitForTimeout(3000); } else console.log('tab not found', t); }
  fs.writeFileSync(out, `URL: ${url}\nTABS: ${tabs.join(' > ')}\nFINAL: ${p.url()}\n\n` + await p.evaluate(() => document.body.innerText));
  await b.close();
})();
