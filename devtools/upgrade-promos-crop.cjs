// Crop a region of a screenshot for close inspection.
// node upgrade-promos-crop.cjs <in.png> <x> <y> <w> <h> <out.png>
const { chromium } = require('playwright');
const path = require('path');
const [inp, x, y, w, h, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +w, height: +h } });
  const url = 'data:image/png;base64,' + require('fs').readFileSync(path.resolve(inp)).toString('base64');
  await p.setContent(`<body style="margin:0;width:${w}px;height:${h}px;overflow:hidden;background:url('${url}') -${x}px -${y}px no-repeat"></body>`);
  await p.waitForTimeout(200);
  await p.screenshot({ path: out });
  await b.close();
})();
