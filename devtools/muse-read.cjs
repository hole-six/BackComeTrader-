// Read the latest messages + image URLs from the Muse tab. Usage: node muse-read.cjs [shot.png]
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.connectOverCDP('http://127.0.0.1:9350');
  const m = b.contexts().flatMap(c => c.pages()).find(p => /muse\.ai/.test(p.url()));
  const out = await m.evaluate(() => {
    const imgs = [...document.querySelectorAll('main img, [role=main] img, img')].filter(i => i.naturalWidth >= 256).map(i => i.currentSrc || i.src);
    const text = document.body.innerText; return { imgs: [...new Set(imgs)].slice(-12), tail: text.slice(-1200) };
  });
  console.log(out.tail); console.log('IMAGES:\n' + out.imgs.join('\n'));
  if (process.argv[2]) await m.screenshot({ path: process.argv[2] });
  process.exit(0);
})();
