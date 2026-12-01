// Stack src-<name>.png over loc-<name>.png -> cmp-<name>.png. usage: node T0-montage.cjs name1 name2 ...
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const S = path.join(__dirname, '../docs/research/T0-foundation/shots');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 800 } });
  for (const n of process.argv.slice(2)) {
    const a = `${S}/src-${n}.png`, c = `${S}/loc-${n}.png`;
    if (!fs.existsSync(a) || !fs.existsSync(c)) { console.log('missing', n); continue; }
    const uri = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
    const side = /-m-/.test(n);
    await p.setContent(`<body style="margin:0;background:#f0f;display:flex;flex-direction:${side ? 'row' : 'column'};gap:6px;width:max-content"><img src="${uri(a)}"><img src="${uri(c)}"></body>`);
    const el = await p.$('body'); await el.screenshot({ path: `${S}/cmp-${n}.png` });
  }
  await b.close();
})();
