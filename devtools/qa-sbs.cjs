// QA-1: side-by-side crop of local vs source full-page shots. usage: node qa-sbs.cjs <key> <vw> <y> <h> <out.png> [scale]
// key = path with / replaced by _ (e.g. _vi_tools). Renders both crops next to each other (local left, source right).
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const [key, vw, y, h, out, scale = '0.5'] = process.argv.slice(2);
const dir = path.join(__dirname, '..', 'docs/research/QA/shots');
const img = (k) => 'data:image/png;base64,' + fs.readFileSync(path.join(dir, `${key}.${k}.${vw}.png`)).toString('base64');
(async () => {
  const b = await chromium.launch(); const s = +scale; const W = +vw, H = +h;
  const p = await b.newPage({ viewport: { width: Math.round(W * 2 * s + 30), height: Math.round(H * s + 30) } });
  const cell = (k) => `<div style="width:${W * s}px;height:${H * s}px;overflow:hidden;position:relative;outline:1px solid red"><img src="${img(k)}" style="position:absolute;left:0;top:${-y * s}px;width:${W * s}px"><b style="position:absolute;top:2px;left:4px;background:#f00;color:#fff;font:12px sans-serif;padding:1px 4px">${k}</b></div>`;
  await p.setContent(`<body style="margin:10px;display:flex;gap:10px;background:#888">${cell('local')}${cell('src')}</body>`);
  await p.waitForTimeout(300);
  await p.screenshot({ path: out });
  await b.close();
})();
