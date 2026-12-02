// Side-by-side before/after montages for the promos upgrade.
// node upgrade-promos-montage.cjs  -> docs/research/upgrade/promos/montage/<slug>-<w>.png
// Columns: before dark | after dark | before light | after light (full page, scaled).
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const DIR = path.join(__dirname, '..', 'docs/research/upgrade/promos');
const OUT = path.join(DIR, 'montage');
fs.mkdirSync(OUT, { recursive: true });
const SLUGS = ['bonus', 'bonus-vantage', 'bonus-xm-nap', 'exness-turbo', 'xm-lucky-draw', 'lamboea', 'lamboea-v10', 'okx-bot', 'su-kien-san'];
const COLW = { 1440: 560, 390: 300 };

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const slug of SLUGS) {
    for (const w of [1440, 390]) {
      const cols = [];
      for (const theme of ['dark', 'light']) for (const phase of ['before', 'after']) {
        const f = path.join(DIR, phase, `${slug}-${w}-${theme}.png`);
        if (fs.existsSync(f)) cols.push({ label: `${phase} · ${theme}`, src: 'data:image/png;base64,' + fs.readFileSync(f).toString('base64') });
      }
      const cw = COLW[w];
      const html = `<body style="margin:0;background:#2a2a2e;font:600 15px system-ui,sans-serif;color:#eee;display:flex;gap:16px;padding:16px;align-items:flex-start">${cols.map((c) => `<figure style="margin:0;width:${cw}px"><figcaption style="height:28px;color:${c.label.startsWith('after') ? '#FFC72C' : '#bbb'}">${slug} ${w} — ${c.label}</figcaption><img src="${c.src}" style="display:block;width:${cw}px;height:auto"></figure>`).join('')}</body>`;
      await p.setViewportSize({ width: cols.length * (cw + 16) + 16, height: 600 });
      await p.setContent(html);
      await p.waitForFunction(() => [...document.images].every((i) => i.complete));
      const file = path.join(OUT, `${slug}-${w}.png`);
      await p.screenshot({ path: file, fullPage: true });
      console.log('montage', path.relative(process.cwd(), file));
    }
  }
  await b.close();
})();
