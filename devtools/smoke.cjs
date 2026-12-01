// Quick smoke test: load pages, report JS errors and failed same-origin requests.
// Usage: node devtools/smoke.cjs [port=4321] [path ...]
const { chromium } = require('playwright');
(async () => {
  const [port = '4321', ...paths] = process.argv.slice(2);
  const list = paths.length ? paths : ['/vi', '/en', '/vi/broker', '/vi/broker/exness', '/en/exchange/okx', '/vi/so-sanh-hoan-phi-cac-san',
    '/vi/tools', '/vi/tools/chart', '/en/tools/chart', '/vi/library', '/vi/blog', '/vi/xm-co-uy-tin-khong', '/vi/bonus', '/ai/'];
  const b = await chromium.launch();
  let bad = 0;
  for (const p of list) {
    const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
    const errs = [];
    page.on('pageerror', (e) => errs.push('JS ' + e.message.slice(0, 160)));
    page.on('response', (r) => { if (r.url().includes(`localhost:${port}`) && r.status() >= 400 && !/\/api\//.test(r.url())) errs.push(`${r.status()} ${r.url().slice(0, 120)}`); });
    const res = await page.goto(`http://localhost:${port}${p}`, { waitUntil: 'load', timeout: 60000 }).catch((e) => null);
    await page.waitForTimeout(2500);
    const ok = res && res.status() === 200 && !errs.length;
    if (!ok) bad++;
    console.log(`${ok ? 'OK ' : 'BAD'} ${p} ${res ? res.status() : 'nav-fail'} ${errs.slice(0, 4).join(' | ')}`);
    await page.close();
  }
  await b.close();
  console.log(bad ? `${bad} page(s) with problems` : 'all clean');
})();
