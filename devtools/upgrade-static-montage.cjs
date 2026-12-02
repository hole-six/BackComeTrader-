// Side-by-side before|after montages for the static-page upgrade. Reads docs/research/upgrade/static/{before,after}/*.jpg,
// writes docs/research/upgrade/static/montage/<page>.jpg (4 variants, before|after per row, each capped at --cap px tall)
// and montage/index.jpg (first 900px of every page, desktop dark, before|after). Usage: node upgrade-static-montage.cjs
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const D = path.join(__dirname, '../docs/research/upgrade/static');
const OUT = path.join(D, 'montage'); fs.mkdirSync(OUT, { recursive: true });
const uri = (f) => 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64');
const names = [...new Set(fs.readdirSync(path.join(D, 'after')).map((f) => f.replace(/-(d|m)-(dark|light)\.jpg$/, '')))];
const VARS = ['d-dark', 'd-light', 'm-dark', 'm-light'];
const css = 'body{margin:0;background:#2a2a2e;font:600 14px system-ui;color:#eee;width:max-content}.r{display:flex;gap:8px;padding:8px;align-items:flex-start}.c{display:flex;flex-direction:column;gap:4px}.c div{height:var(--cap);overflow:hidden;background:#000}.c img{display:block}';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  for (const n of names) {
    const rows = VARS.map((v) => {
      const bf = path.join(D, 'before', `${n}-${v}.jpg`), af = path.join(D, 'after', `${n}-${v}.jpg`);
      if (!fs.existsSync(bf) || !fs.existsSync(af)) return '';
      const w = v.startsWith('d') ? 720 : 390; const cap = v.startsWith('d') ? 1800 : 2400;
      const col = (f, t) => `<div class="c" style="--cap:${cap}px"><span>${t} · ${v}</span><div><img src="${uri(f)}" width="${w}"></div></div>`;
      return `<div class="r">${col(bf, 'BEFORE')}${col(af, 'AFTER')}</div>`;
    }).join('');
    await p.setContent(`<style>${css}</style><body><div style="display:flex;flex-wrap:wrap;width:${2 * 720 + 2 * 390 + 120}px">${rows}</div></body>`);
    await p.locator('body').screenshot({ path: path.join(OUT, `${n}.jpg`), type: 'jpeg', quality: 70 });
    console.log('ok', n);
  }
  const idx = names.map((n) => {
    const bf = path.join(D, 'before', `${n}-d-dark.jpg`), af = path.join(D, 'after', `${n}-d-dark.jpg`);
    return fs.existsSync(bf) && fs.existsSync(af) ? `<div class="r"><div class="c" style="--cap:450px"><span>${n} BEFORE</span><div><img src="${uri(bf)}" width="720"></div></div><div class="c" style="--cap:450px"><span>${n} AFTER</span><div><img src="${uri(af)}" width="720"></div></div></div>` : '';
  }).join('');
  await p.setContent(`<style>${css}</style><body>${idx}</body>`);
  await p.locator('body').screenshot({ path: path.join(OUT, 'index.jpg'), type: 'jpeg', quality: 65 });
  await b.close();
})();
