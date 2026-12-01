// crop a tall screenshot into segments: node T4-crop.cjs <png> <outPrefix> [segH=1200] [from=0] [to=end]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const [, , png, prefix, segH = '1200', from = '0', to = '0'] = process.argv;
  const buf = fs.readFileSync(png);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: w, height: Math.min(h, 2000) } });
  await p.setContent(`<style>body{margin:0}</style><img id=i src="data:image/png;base64,${buf.toString('base64')}">`);
  await p.waitForSelector('#i');
  const S = +segH, end = +to || h;
  let n = 0;
  for (let y = +from; y < end; y += S) {
    const ch = Math.min(S, end - y);
    await p.evaluate((y) => window.scrollTo(0, 0), y);
    await p.setViewportSize({ width: w, height: ch });
    await p.evaluate((y) => { document.getElementById('i').style.marginTop = -y + 'px'; }, y);
    const out = `${prefix}-${String(n++).padStart(2, '0')}.png`;
    await p.screenshot({ path: out, clip: { x: 0, y: 0, width: w, height: ch } });
    console.log(out, y);
  }
  await b.close();
})();
