// Count unique class strings (non-bk utilities) in <main> across raw pages
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const RAW = path.join(__dirname, '../docs/research/T2-brokers-exchanges/raw');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ javaScriptEnabled: false }); const p = await ctx.newPage();
  await p.route('**/*', r => r.abort());
  const counts = {};
  const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(RAW).filter(f => f.endsWith('.html'));
  for (const f of files) {
    await p.setContent(fs.readFileSync(path.join(RAW, f), 'utf8').replace(/<script[\s\S]*?<\/script>/g, ''), { waitUntil: 'domcontentloaded' });
    const list = await p.evaluate(() => [...document.querySelectorAll('main *')].map(e => (e.getAttribute('class') || '').split(/\s+/).filter(c => c && !/^(bk2-|bk4-|bkh-|bk-|bc-|is-)/.test(c)).join(' ')).filter(Boolean));
    for (const c of new Set(list)) counts[c] = (counts[c] || 0) + 1;
  }
  const keys = Object.keys(counts);
  console.log('unique', keys.length);
  const utils = new Set(keys.flatMap(k => k.split(' ')));
  console.log('unique utilities', utils.size);
  fs.writeFileSync(path.join(__dirname, '../docs/research/T2-brokers-exchanges/utilities.txt'), [...utils].sort().join('\n'));
})();
