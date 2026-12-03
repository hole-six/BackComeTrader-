// Downloads every /api/editor-assets image used by the captured academy lessons + the 3 course covers (signed-in CDP 9350).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const RAW = path.join(__dirname, '..', 'docs/research/rea/academy/raw');
const OUT = path.join(__dirname, '..', 'docs/research/rea/academy/assets');
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'https://lab.tradingmientrung.com';
(async () => {
  const ids = new Set();
  for (const f of fs.readdirSync(RAW).filter(f => f.endsWith('.json'))) {
    const s = fs.readFileSync(path.join(RAW, f), 'utf8');
    for (const m of s.matchAll(/\/api\/editor-assets\/([0-9a-f-]{36})/g)) ids.add(m[1]);
  }
  const b = await chromium.connectOverCDP('http://127.0.0.1:9350');
  const ctx = b.contexts()[0];
  const p = await ctx.newPage();
  await p.goto(`${BASE}/app/hoc-tap`, { waitUntil: 'networkidle' }).catch(() => {});
  const covers = await p.evaluate(() => [...document.querySelectorAll('main a[href*="/khoa/"]')].map(a => ({ href: a.href, img: a.querySelector('img')?.currentSrc || a.querySelector('img')?.src || '', bg: getComputedStyle(a.querySelector('div') || a).backgroundImage, html: a.innerHTML.slice(0, 3000) })));
  fs.writeFileSync(path.join(RAW, 'covers.json'), JSON.stringify(covers, null, 1));
  const urls = [...[...ids].map(id => ({ url: `${BASE}/api/editor-assets/${id}`, name: id })), ...covers.filter(c => c.img).map(c => ({ url: c.img, name: 'cover-' + c.href.split('/').pop() }))];
  const map = {};
  for (const u of urls) {
    try {
      const r = await ctx.request.get(u.url);
      if (!r.ok()) { console.log('FAIL', r.status(), u.url); continue; }
      const ct = (r.headers()['content-type'] || '').split(';')[0];
      const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/gif': 'gif', 'image/avif': 'avif' }[ct] || 'bin';
      const file = `${u.name}.${ext}`;
      fs.writeFileSync(path.join(OUT, file), await r.body());
      map[u.url] = file;
    } catch (e) { console.log('ERR', u.url, e.message); }
  }
  fs.writeFileSync(path.join(OUT, 'map.json'), JSON.stringify(map, null, 1));
  console.log('ids', ids.size, 'covers', covers.length, 'saved', Object.keys(map).length);
  await p.close(); await b.close().catch(() => {});
})();
