// Contact sheet: render a grid of images (paths relative to the project root, one per line in a list file,
// or given after --) into a PNG.  node art-sheet.cjs <list.txt|-- a b c> --out=<png> [--cols=5] [--w=300]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const val = (n, d) => { const a = args.find((x) => x.startsWith('--' + n + '=')); return a ? a.split('=').slice(1).join('=') : d; };
let list;
const dd = args.indexOf('--');
if (dd >= 0) list = args.slice(dd + 1).filter((a) => !a.startsWith('--'));
else list = fs.readFileSync(args[0], 'utf8').split(/\r?\n/).filter(Boolean);
const out = path.resolve(val('out', 'sheet.png'));
const cols = +val('cols', 5), w = +val('w', 300);
const bg = val('bg', '#222');
(async () => {
  const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:${bg};font:11px/1.2 monospace;color:#ccc}
  .g{display:grid;grid-template-columns:repeat(${cols},${w}px);gap:6px;padding:6px}
  figure{margin:0}img{width:${w}px;height:auto;display:block;background:#444}figcaption{word-break:break-all;padding:2px 0 4px}</style>
  <div class=g>${list.map((p) => { const abs = path.resolve(ROOT, p.replace(/^\//, '')); let kb = 0; try { kb = Math.round(fs.statSync(abs).size / 1024); } catch {} return `<figure><img src="${'file:///' + abs.split(path.sep).join('/')}"><figcaption>${p.split('/').slice(-2).join('/')} ${kb}k</figcaption></figure>`; }).join('')}</div>`;
  const tmp = path.join(path.dirname(out), '.sheet-' + process.pid + '.html');
  fs.writeFileSync(tmp, html);
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: cols * (w + 6) + 6, height: 600 } });
  await pg.goto('file:///' + tmp.split(path.sep).join('/'));
  await pg.waitForFunction(() => [...document.images].every((i) => i.complete));
  await pg.screenshot({ path: out, fullPage: true });
  await b.close();
  fs.unlinkSync(tmp);
  console.log('wrote', out, list.length, 'images');
})();
