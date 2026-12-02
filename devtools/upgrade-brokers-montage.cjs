// Upgrade pass: side-by-side before | after montages for the brokers area.
// Reads docs/research/upgrade/brokers/{before,after}/<name>-<w>-<theme>.png, writes .../montage/<name>-<w>-<theme>.png
// (full page, 1440 shots scaled to 50%) and .../montage/overview-<theme>.png (first screen of every page, 1440 + 390).
// Usage (from devtools/): node upgrade-brokers-montage.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const D = path.join(__dirname, '..', 'docs/research/upgrade/brokers');
const OUT = path.join(D, 'montage');
fs.mkdirSync(OUT, { recursive: true });
const uri = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
const size = (f) => { const b = fs.readFileSync(f); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };
const LBL = 'font:600 15px/1.2 system-ui,sans-serif;color:#F7F6F2;padding:10px 12px;background:#1B1B1F;border-bottom:2px solid #FFC72C';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  const shots = fs.readdirSync(path.join(D, 'after')).filter((f) => f.endsWith('.png'));
  for (const f of shots) {
    const bf = path.join(D, 'before', f), af = path.join(D, 'after', f);
    if (!fs.existsSync(bf)) continue;
    const s = /-1440-/.test(f) ? 0.5 : 1;
    const w = Math.round(size(af).w * s);
    await p.setContent(`<body style="margin:0;background:#2C2C32;display:flex;gap:12px;padding:12px;width:max-content;align-items:flex-start">
      <div style="width:${w}px"><div style="${LBL}">BEFORE · ${f.replace('.png', '')}</div><img src="${uri(bf)}" style="width:${w}px;display:block"></div>
      <div style="width:${w}px"><div style="${LBL}">AFTER · ${f.replace('.png', '')}</div><img src="${uri(af)}" style="width:${w}px;display:block"></div></body>`);
    await p.waitForTimeout(150);
    await (await p.$('body')).screenshot({ path: path.join(OUT, f) });
    console.log('ok', f);
  }
  // overview: the first screen (900px at 1440, 1100px at 390) of every page, before | after, per theme
  for (const theme of ['dark', 'light']) {
    const names = [...new Set(shots.map((f) => f.replace(/-(1440|390)-(dark|light)\.png$/, '')))];
    const rows = names.map((n) => {
      const cell = (ph, w, h, s) => { const f = path.join(D, ph, `${n}-${w}-${theme}.png`); return fs.existsSync(f) ? `<div style="width:${w * s}px;height:${h * s}px;overflow:hidden;flex:none"><img src="${uri(f)}" style="width:${w * s}px;display:block"></div>` : ''; };
      return `<div style="${LBL}">${n} · ${theme} · before | after (1440 at 40%, 390 at 60%)</div><div style="display:flex;gap:10px;padding:10px 0 18px">${cell('before', 1440, 900, 0.4)}${cell('after', 1440, 900, 0.4)}<div style="width:14px"></div>${cell('before', 390, 1100, 0.6)}${cell('after', 390, 1100, 0.6)}</div>`;
    }).join('');
    await p.setContent(`<body style="margin:0;background:#2C2C32;padding:12px;width:max-content">${rows}</body>`);
    await p.waitForTimeout(300);
    await (await p.$('body')).screenshot({ path: path.join(OUT, `overview-${theme}.png`) });
    console.log('ok overview', theme);
  }
  await b.close();
})();
