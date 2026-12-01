// QA-1: dump footer subtree heights (depth 4) local vs source. usage: node qa-foot.cjs <path> [vw]
const { chromium } = require('playwright');
const p = '/' + process.argv[2]; const vw = +(process.argv[3] || 390);
(async () => {
  const b = await chromium.launch();
  const out = [];
  for (const base of ['http://localhost:4310', 'https://backcom.io']) {
    const pg = await b.newPage({ viewport: { width: vw, height: 900 } }); await pg.goto(base + p, { waitUntil: 'domcontentloaded', timeout: 90000 }); await pg.waitForTimeout(2500);
    out.push(await pg.evaluate(() => {
      const f = document.querySelector('footer'); const rows = [];
      const walk = (el, d) => { for (const c of el.children) { const r = c.getBoundingClientRect(); if (!r.height) continue; rows.push('  '.repeat(d) + c.tagName.toLowerCase() + ' ' + Math.round(r.height) + ' ' + (c.innerText || '').replace(/\s+/g, ' ').slice(0, 50)); if (d < 4) walk(c, d + 1); } };
      walk(f, 0); return rows;
    }));
    await pg.close();
  }
  const [a, s] = out; const n = Math.max(a.length, s.length);
  for (let i = 0; i < n; i++) { const x = a[i] || '', y = s[i] || ''; const hx = (x.match(/ (\d+) /) || [])[1], hy = (y.match(/ (\d+) /) || [])[1]; if (hx !== hy) console.log('L:', x, '\nS:', y); }
  await b.close();
})();
