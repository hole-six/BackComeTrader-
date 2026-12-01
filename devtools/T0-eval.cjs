// Run an evaluation file against a live URL. usage: node T0-eval.cjs <url> <evalFile.js> [w] [h] [--fresh]
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const [url, file, w = 1440, h = 900] = process.argv.slice(2);
  const fresh = process.argv.includes('--fresh');
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: +w, height: +h } });
  if (!fresh) await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) {} });
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') console.error('[console]', m.text().slice(0, 200)); });
  await p.goto(url, { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(2500);
  const src = fs.readFileSync(file, 'utf8');
  const fn = new Function('p', 'return (async () => {' + src + '})()');
  const r = await fn(p);
  if (r !== undefined) console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1));
  await b.close();
})();
