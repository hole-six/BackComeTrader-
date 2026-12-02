// upgrade-chartlib-montage — side-by-side before|after montage for the chart + library refine pass.
// Run from devtools/:  node upgrade-chartlib-montage.cjs   -> docs/research/upgrade/chart+library/montage-{chart,library}.png
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const D = path.resolve(__dirname, '../docs/research/upgrade/chart+library');
const b64 = (p) => 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
const SETS = {
  chart: ['chart-single', 'chart-grid', 'chart-menu-tf', 'chart-dlg-search', 'chart-dlg-ind', 'chart-dlg-settings', 'chart-m', 'chart-m-sheet'],
  library: ['lib-hub', 'lib-book', 'lib-chapter', 'lib-article', 'lib-hub-m', 'lib-book-m', 'lib-chapter-m', 'lib-article-m'],
};
(async () => {
  const br = await chromium.launch();
  for (const [set, names] of Object.entries(SETS)) {
    const rows = [];
    for (const n of names) for (const t of ['dark', 'light']) {
      const f = `${n}-${t}.png`;
      if (!fs.existsSync(path.join(D, 'before', f)) || !fs.existsSync(path.join(D, 'after', f))) continue;
      const mobile = /-m(-|$)/.test(n);
      const w = mobile ? 300 : 700, h = mobile ? 650 : 440;
      rows.push(`<div class="r"><h3>${n} · ${t}</h3><div class="p"><figure><figcaption>before</figcaption><div class="c" style="width:${w}px;height:${h}px"><img src="${b64(path.join(D, 'before', f))}"></div></figure><figure><figcaption>after</figcaption><div class="c" style="width:${w}px;height:${h}px"><img src="${b64(path.join(D, 'after', f))}"></div></figure></div></div>`);
    }
    const p = await br.newPage({ viewport: { width: 1480, height: 800 } });
    await p.setContent(`<style>body{margin:0;padding:16px;background:#1b1b1f;color:#e6e5e0;font:13px system-ui;display:flex;flex-wrap:wrap;gap:18px 24px}.r h3{margin:0 0 6px;font-size:13px;color:#ffc72c}.p{display:flex;gap:10px}figure{margin:0}figcaption{font-size:11px;color:#a9a8a3;margin-bottom:3px}.c{overflow:hidden;border:1px solid #34343b}.c img{width:100%;display:block}</style>${rows.join('')}`);
    await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(D, `montage-${set}.png`), fullPage: true });
    console.log(set, rows.length, 'pairs');
    await p.close();
  }
  await br.close();
})();
