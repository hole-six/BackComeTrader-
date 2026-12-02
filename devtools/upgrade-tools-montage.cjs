// upgrade-tools-montage: before | after side by side for every shot in docs/research/upgrade/tools/before/.
// usage (from devtools/): node upgrade-tools-montage.cjs [filter] [--top=<px>] [--out=<dir>]
//   --top crops both shots to their first <px> pixels (handy for reviewing a hero); default = full page, scaled to 50%.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const D = path.join(__dirname, '..', 'docs/research/upgrade/tools');
const arg = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1];
const filter = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '';
const top = +arg('top') || 0, y0 = +arg('from') || 0;
const OUT = arg('out') || path.join(D, 'montage');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1600, height: 900 } });
  for (const f of fs.readdirSync(path.join(D, 'before')).filter((n) => n.endsWith('.png') && n.includes(filter))) {
    const a = path.join(D, 'before', f), c = path.join(D, 'after', f);
    if (!fs.existsSync(c)) { console.log('no after', f); continue; }
    const uri = (p) => 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
    const w = +f.match(/-(\d+)-(dark|light)\.png$/)[1];
    const scale = top ? 1 : (w > 1000 ? .5 : 1);
    const box = (src, label) => `<figure style="margin:0"><figcaption style="font:600 16px system-ui;color:#fff;padding:6px 0">${label}</figcaption><div style="width:${w * scale}px;${top ? `height:${top}px;` : ''}overflow:hidden"><img src="${src}" style="display:block;width:${w * scale}px;${top ? `margin-top:-${y0}px` : ''}"></div></figure>`;
    await pg.setContent(`<body style="margin:0;background:#333;display:flex;gap:16px;padding:12px;width:max-content">${box(uri(a), 'BEFORE ' + f)}${box(uri(c), 'AFTER')}</body>`);
    await pg.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
    const out = path.join(OUT, f.replace('.png', top ? `-crop${y0}.png` : '.png'));
    await pg.screenshot({ path: out, fullPage: true });
    console.log(path.relative(process.cwd(), out));
  }
  await b.close();
})();
