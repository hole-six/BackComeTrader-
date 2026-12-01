// node T2-crop.cjs <png> <chunkHeight> -> writes <png>.<i>.png chunks using playwright to crop
const { chromium } = require('playwright');
const fs = require('fs');
const [file, ch = 1800] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const data = fs.readFileSync(file).toString('base64');
  await p.setContent(`<img id=i src="data:image/png;base64,${data}">`);
  const { w, h } = await p.evaluate(() => { const i = document.getElementById('i'); return { w: i.naturalWidth, h: i.naturalHeight }; });
  await p.setViewportSize({ width: w, height: Math.min(+ch, h) });
  await p.addStyleTag({ content: 'body{margin:0}' });
  let n = 0;
  for (let y = 0; y < h; y += +ch) {
    await p.evaluate(y => { document.body.style.transform = `translateY(${-y}px)`; }, y);
    await p.screenshot({ path: file.replace(/\.png$/, `.${n++}.png`), clip: { x: 0, y: 0, width: w, height: Math.min(+ch, h - y) } });
  }
  console.log(n, 'chunks', w, h);
  await b.close();
})();
