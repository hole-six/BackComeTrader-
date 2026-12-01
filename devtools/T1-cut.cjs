// usage: node T1-cut.cjs <png> <sliceH> [scale]  -> writes <png>-NN.png slices (optionally downscaled)
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [file, sh = '1400', scale = '1'] = process.argv.slice(2);
  const b64 = fs.readFileSync(file).toString('base64');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const parts = await page.evaluate(async ({ b64, sh, scale }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const out = [];
    for (let y = 0; y < img.height; y += sh) {
      const h = Math.min(sh, img.height - y);
      const c = document.createElement('canvas'); c.width = img.width * scale; c.height = h * scale;
      c.getContext('2d').drawImage(img, 0, y, img.width, h, 0, 0, c.width, c.height);
      out.push(c.toDataURL('image/png').split(',')[1]);
    }
    return out;
  }, { b64, sh: +sh, scale: +scale });
  parts.forEach((p, i) => fs.writeFileSync(file.replace(/\.png$/, `-${String(i).padStart(2, '0')}.png`), Buffer.from(p, 'base64')));
  console.log(parts.length);
  await browser.close();
})();
