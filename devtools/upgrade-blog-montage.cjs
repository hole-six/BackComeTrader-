// upgrade-blog-montage: side-by-side before | after montages for the blog upgrade (docs/brand/UPGRADE-GUIDE.md).
// usage (from devtools/): node upgrade-blog-montage.cjs   (after upgrade-blog-shots.cjs before + after)
// Output: docs/research/upgrade/blog/montage/<shot>.png. Full pages are shown at 50% (first 3600 px of the page),
// detail crops (table, FAQ, author box, ...) at 100%.
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const DIR = path.join(__dirname, '..', 'docs/research/upgrade/blog');
const OUT = path.join(DIR, 'montage');
fs.mkdirSync(OUT, { recursive: true });
const FULL = /^(index|index-en|category|author|post-tables|post-checker|post-code|post-callouts)-(1440|390)-(dark|light)\.png$/;
const uri = (f) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 800, height: 600 } });
  const names = fs.readdirSync(path.join(DIR, 'after')).filter((n) => n.endsWith('.png') && fs.existsSync(path.join(DIR, 'before', n)));
  for (const n of names) {
    const full = FULL.test(n);
    const w = full ? (n.includes('-1440-') ? 720 : 390) : null;
    const maxH = full ? (n.includes('-1440-') ? 1800 : 2400) : 1400;
    const dark = n.includes('-dark');
    const html = `<!doctype html><body style="margin:0;padding:16px;background:${dark ? '#26262b' : '#d9d7d0'};font:600 14px system-ui,sans-serif;color:${dark ? '#f7f6f2' : '#121110'};display:inline-flex;gap:16px">
${['before', 'after'].map((ph) => `<div><div style="height:26px">${ph.toUpperCase()} · ${n.replace('.png', '')}</div><div style="max-height:${maxH}px;overflow:hidden"><img src="${uri(path.join(DIR, ph, n))}" style="display:block;${w ? `width:${w}px` : ''}"></div></div>`).join('')}</body>`;
    await pg.setContent(html);
    await pg.waitForTimeout(120);
    const box = await pg.evaluate(() => { const r = document.body.getBoundingClientRect(); return { w: Math.ceil(r.width), h: Math.ceil(r.height) }; });
    await pg.setViewportSize({ width: Math.max(400, box.w), height: Math.max(200, box.h) });
    await pg.screenshot({ path: path.join(OUT, n), fullPage: true });
  }
  await b.close();
  console.log(`montages: ${names.length} -> ${path.relative(process.cwd(), OUT)}`);
})();
