// Inspect helper: crop a region of an image and upscale it to a PNG.  node art-crop.cjs <img> x y w h <out.png> [scale]
const { chromium } = require('playwright');
const path = require('path');
const L = require('./art-lib.cjs');
const [img, x, y, w, h, out, sc = 3] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: Math.round(w * sc), height: Math.round(h * sc) } });
  const abs = path.resolve(L.ROOT, img.replace(/^\//, '')).split(path.sep).join('/');
  await p.setContent(`<body style="margin:0;overflow:hidden"><div style="width:${w * sc}px;height:${h * sc}px;overflow:hidden;position:relative"><img src="file:///${abs}" style="position:absolute;left:${-x * sc}px;top:${-y * sc}px;transform-origin:0 0;image-rendering:pixelated;zoom:${sc}"></div>`);
  await p.goto('about:blank').catch(() => {});
  await p.setContent(`<body style="margin:0;overflow:hidden;background:#f0f"><canvas id=c width=${w * sc} height=${h * sc}></canvas>`);
  const d = 'data:image/webp;base64,' + require('fs').readFileSync(abs).toString('base64');
  await p.evaluate(async ({ d, x, y, w, h, sc }) => { const i = new Image(); i.src = d; await i.decode(); const c = document.getElementById('c').getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(i, x, y, w, h, 0, 0, w * sc, h * sc); }, { d, x: +x, y: +y, w: +w, h: +h, sc: +sc });
  await p.screenshot({ path: out });
  await b.close();
})();
