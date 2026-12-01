// Contact sheets for the qa-visual pass: one PNG per page group, rows = pages, columns =
// backcom.io 1440 | dark 1440 | light 1440 | backcom.io 390 | dark 390 | light 390 (top of each page).
//   node qa-visual-montage.cjs [outDir] [--prefix=final]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const SHOTS = path.resolve(__dirname, '../docs/research/qa-visual/shots');
const OUT = process.argv[2] && !process.argv[2].startsWith('--') ? path.resolve(process.argv[2]) : path.resolve(__dirname, '../docs/screens/final');
const PREFIX = (process.argv.find((a) => a.startsWith('--prefix=')) || '--prefix=').slice(9);
fs.mkdirSync(OUT, { recursive: true });
const report = JSON.parse(fs.readFileSync(path.join(SHOTS, 'report.json'), 'utf8'));
const src = fs.readFileSync(path.join(__dirname, 'qa-visual-shots.cjs'), 'utf8');
const PAGES = [...src.matchAll(/\['([a-z0-9-]+)', '([a-z]+)', (null|'[^']*'), (null|'[^']*')\]/g)].map((m) => ({ key: m[1], group: m[2], local: m[3].replace(/'/g, ''), source: m[4].replace(/'/g, '') }));
const GROUPS = { home: 'Home + static', static: 'Home + static', brokers: 'Brokers + exchanges', promos: 'Promos', tools: 'Tools', blog: 'Blog', apps: 'Chart, library, 404, AI hub', system: 'Chart, library, 404, AI hub' };
const COLS = [['src', 1440, 'backcom.io (source) 1440'], ['loc-dark', 1440, 'BackComTrader dark 1440'], ['loc-light', 1440, 'BackComTrader light 1440'], ['src', 390, 'backcom.io 390'], ['loc-dark', 390, 'dark 390'], ['loc-light', 390, 'light 390']];
const S1440 = 0.25, H1440 = 2000, S390 = 0.5, H390 = 1000; // both give 500 px tall cells

(async () => {
  const browser = await chromium.launch({ args: ['--disable-gpu', '--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: 1800, height: 1000 } });
  const byGroup = {};
  for (const p of PAGES) (byGroup[GROUPS[p.group]] = byGroup[GROUPS[p.group]] || []).push(p);
  let n = 0;
  for (const [title, pages] of Object.entries(byGroup)) {
    n++;
    const rows = pages.map((p) => {
      const r = report[`${p.key}|loc-dark|1440`] || {};
      const cells = COLS.map(([kind, w]) => {
        const f = path.join(SHOTS, `${p.key}.${kind}.${w}.png`);
        const cw = w === 1440 ? 1440 * S1440 : 390 * S390, ch = w === 1440 ? H1440 * S1440 : H390 * S390;
        const inner = fs.existsSync(f) ? `<img src="${pathToFileURL(f).href}" style="width:${cw}px;display:block">` : `<div class="na">${kind === 'src' ? 'no source page' : 'missing'}</div>`;
        return `<div class="cell" style="width:${cw}px;height:${ch}px">${inner}</div>`;
      }).join('');
      return `<div class="row"><div class="lab"><b>${p.key}</b><span>${(r.url || p.local).replace('AI:', 'ai/html')}</span></div><div class="cells">${cells}</div></div>`;
    }).join('');
    const head = COLS.map(([, w, l]) => `<div style="width:${w === 1440 ? 1440 * S1440 : 390 * S390}px">${l}</div>`).join('');
    const html = `<!doctype html><meta charset=utf-8><style>
      body{margin:0;background:#141416;color:#eee;font:13px/1.35 system-ui,sans-serif;padding:20px;width:max-content}
      h1{font-size:22px;margin:0 0 4px;color:#F0B90B} p{margin:0 0 14px;color:#aaa}
      .hd,.cells{display:flex;gap:10px}.hd{margin:0 0 6px 150px;color:#F0B90B;font-weight:600}
      .row{display:flex;gap:10px;margin-bottom:14px}.lab{width:140px;display:flex;flex-direction:column;gap:4px;word-break:break-all}.lab span{color:#999;font-size:11px}
      .cell{overflow:hidden;background:#000;outline:1px solid #333;position:relative}.na{color:#666;padding:20px;text-align:center}
    </style><h1>BackComTrader final QA: ${title}</h1><p>Top of each page. Source = backcom.io as captured ${new Date().toISOString().slice(0, 10)} (dark). Local = dist build, gold re-skin.</p><div class="hd">${head}</div>${rows}`;
    const tmp = path.join(SHOTS, `_sheet${n}.html`);
    fs.writeFileSync(tmp, html);
    await page.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
    await page.waitForTimeout(400);
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const file = path.join(OUT, `${PREFIX ? PREFIX + '-' : ''}${String(n).padStart(2, '0')}-${slug}.png`);
    await page.screenshot({ path: file, fullPage: true });
    fs.unlinkSync(tmp);
    console.log(file);
  }
  await browser.close();
})();
