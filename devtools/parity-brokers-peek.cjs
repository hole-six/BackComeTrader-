// helper: print outerHTML snippets of selectors on a local page. node parity-brokers-peek.cjs <url> <selector> [maxChars]
const { chromium } = require('playwright');
(async () => {
  const [u, sel, max] = process.argv.slice(2);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto('http://localhost:4322' + u, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(600);
  if (process.env.PRE) await p.evaluate(process.env.PRE);
  await p.waitForTimeout(300);
  const out = await p.evaluate(([s, m]) => [...document.querySelectorAll(s)].slice(0, 3).map((e) => e.outerHTML.slice(0, +m || 1500)), [sel, max]);
  console.log(out.join('\n-----\n')); await b.close();
})();
