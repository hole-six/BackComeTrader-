const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
  const bad = []; p.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  await p.goto('http://localhost:4305' + (process.argv[2] || '/vi/cach-dang-ky-tai-khoan-exness'), { waitUntil: 'load' }); await p.waitForTimeout(1500);
  console.log(await p.evaluate(() => [...document.images].filter(i => i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src') + ' ' + i.className)));
  console.log(bad.join('\n')); await b.close(); })();
