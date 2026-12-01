// G1: FCA register: search a reference number, open the firm page, print status lines
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage(); let out = '';
  for (const n of process.argv.slice(3)) {
    await p.goto(`https://register.fca.org.uk/s/search?q=${n}&type=Companies`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await p.waitForTimeout(10000);
    const link = p.locator('a', { hasText: /Ltd|Limited|LLP|LTD/ }).first();
    await link.click().catch(() => {}); await p.waitForTimeout(9000);
    const t = await p.evaluate(() => document.body.innerText);
    const i = t.indexOf('Reference number');
    out += `## ${n} ${p.url()}\n${t.slice(Math.max(0, i - 200), i + 900).replace(/\n\s*\n/g, '\n')}\n\n`;
  }
  fs.writeFileSync(process.argv[2], out); console.log(out);
  await b.close();
})();
