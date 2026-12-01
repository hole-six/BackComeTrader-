// side-by-side montage of two pngs: node T2-sbs.cjs a.png b.png out.png [maxH]
const { chromium } = require('playwright'); const fs = require('fs');
const [a, b2, out, maxH = 2400] = process.argv.slice(2);
(async () => { const b = await chromium.launch(); const p = await b.newPage();
  const A = fs.readFileSync(a).toString('base64'), B = fs.readFileSync(b2).toString('base64');
  await p.setContent(`<body style="margin:0;background:#222;display:flex;gap:8px;align-items:flex-start"><img src="data:image/png;base64,${A}"><img src="data:image/png;base64,${B}"></body>`);
  await p.waitForTimeout(300);
  const s = await p.evaluate(() => ({ w: document.body.scrollWidth, h: document.body.scrollHeight }));
  await p.setViewportSize({ width: s.w, height: Math.min(+maxH, s.h) });
  await p.screenshot({ path: out, clip: { x: 0, y: 0, width: s.w, height: Math.min(+maxH, s.h) } }); await b.close(); })();
