// G1: open FSA Seychelles Securities Dealer entries and dump their detail panels
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const names = process.argv.slice(3);
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('https://fsaseychelles.sc/regulated-entities/capital-markets', { waitUntil: 'networkidle', timeout: 90000 });
  await p.getByText('Securities Dealer', { exact: true }).first().click(); await p.waitForTimeout(3000);
  let out = 'URL: https://fsaseychelles.sc/regulated-entities/capital-markets (tab Securities Dealer)\n';
  for (const n of names) {
    const before = await p.evaluate(() => document.body.innerText);
    const el = p.getByText(n, { exact: true }).first();
    if (!(await el.count())) { out += `\n## ${n}: NOT FOUND\n`; continue; }
    await el.click().catch(e => out += 'clickerr ' + e.message); await p.waitForTimeout(2500);
    const after = await p.evaluate(() => document.body.innerText);
    const url = p.url();
    // diff: lines in after not in before
    const bs = new Set(before.split('\n')); const add = after.split('\n').filter(l => l.trim() && !bs.has(l));
    out += `\n## ${n} (url ${url})\n` + add.slice(0, 40).join('\n') + '\n';
    if (url !== 'https://fsaseychelles.sc/regulated-entities/capital-markets') { await p.goBack(); await p.waitForTimeout(2500); await p.getByText('Securities Dealer', { exact: true }).first().click().catch(()=>{}); await p.waitForTimeout(2000); }
  }
  fs.writeFileSync(process.argv[2], out); console.log(out.slice(0, 6000));
  await b.close();
})();
