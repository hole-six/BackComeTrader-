// Smoke test: render scraped post HTML in a bare page served from the project root and check every image loads.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.css': 'text/css', '.html': 'text/html; charset=utf-8' };
const slugs = process.argv.slice(2).length ? process.argv.slice(2) : ['vi/sideway-la-gi-thi-truong-di-ngang-forex', 'vi/backcom-exness-la-gi-cach-nhan-hoan-phi-giao-dich-exness', 'vi/backcom-vantage-la-gi-giai-dap-ve-backcomvantage', 'en/xm-account-types'];
const page = (p) => `<!doctype html><html lang="${p.lang}" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/assets/css/tokens.css"><style>body{background:var(--color-page,#090a08);color:var(--color-ink,#eee);font-family:system-ui;margin:0}main{max-width:760px;margin:0 auto;padding:16px}
img{max-width:100%;height:auto}iframe{max-width:100%}table{border-collapse:collapse;width:100%}td,th{border:1px solid #333;padding:6px}[data-block=table]{overflow-x:auto}
[data-block=top-brokers] ul{display:flex;gap:10px;overflow-x:auto;list-style:none;padding:0}[data-block=top-brokers] li a{display:flex;flex-direction:column;align-items:center;width:150px}
aside{border:1px solid #444;border-radius:16px;padding:16px;margin:24px 0}a{color:var(--color-nav,#08ffb5)}</style></head>
<body><main><h1>${p.title}</h1><img src="${p.cover}" alt=""><p><em>${p.summary || ''}</em></p>${p.html}</main></body></html>`;
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (u.startsWith('/__post/')) { const p = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data', u.slice(8).split('/')[0], 'posts', u.slice(8).split('/')[1] + '.json'))); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(page(p)); }
  const f = path.join(ROOT, u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(4395, async () => {
  const browser = await chromium.launch();
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const pg = await ctx.newPage();
    for (const s of slugs) {
      await pg.goto(`http://localhost:4395/__post/${s}`, { waitUntil: 'domcontentloaded' });
      await pg.evaluate(async () => { for (const i of document.images) { i.loading = 'eager'; if (!i.complete) await new Promise((r) => { i.onload = i.onerror = r; }); } });
      const r = await pg.evaluate(() => ({ imgs: document.images.length, broken: [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src), overflowX: document.documentElement.scrollWidth > innerWidth }));
      console.log(w, s, JSON.stringify(r));
      if (s === slugs[0] || s.includes('vantage')) await pg.screenshot({ path: path.join(ROOT, `docs/research/T5a-content-scraper/shots/${s.replace('/', '_')}-${w}.png`), fullPage: false });
    }
    await ctx.close();
  }
  await browser.close(); srv.close();
});
