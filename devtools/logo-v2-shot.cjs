const { chromium } = require('playwright'); const path = require('path'); const { pathToFileURL } = require('url');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1100, height: 900 } });
  await p.goto(pathToFileURL(path.resolve(__dirname, '../docs/brand/logo-v2/index.html')).href, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.resolve(__dirname, '../docs/brand/logo-v2/concepts.png'), fullPage: true });
  const cards = await p.$$('.card'); let i = 0;
  for (const c of cards) { const id = await c.getAttribute('data-id'); await c.screenshot({ path: path.resolve(__dirname, `../docs/brand/logo-v2/concept-${id}.png`) }); i++; }
  await b.close(); console.log('shots', i); })();
