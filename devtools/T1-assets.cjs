// Collect image/media URLs from T1 research raw files and download into assets/img/home/ (verifying content-type).
// usage: node T1-assets.cjs [--dry]
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const RAW = path.join(ROOT, 'docs/research/T1-home-static/raw');
const OUT = path.join(ROOT, 'assets/img/home');
const dry = process.argv.includes('--dry');

function localFor(u) {
  let p = u.replace(/^https?:\/\/(www\.)?backcom\.io/, '');
  if (/^https?:/.test(p)) return null; // foreign host
  p = p.split('?')[0].split('#')[0];
  p = p.replace(/^\/wp-content\/uploads\//, '/wp/').replace(/^\/_next\/static\/media\//, '/next/');
  return '/assets/img/home' + p;
}
module.exports = { localFor };
if (require.main !== module) return;

const files = fs.readdirSync(RAW).filter((f) => f.endsWith('.main.html') || f.endsWith('.rsc.txt'));
const urls = new Set();
const re = /(?:https?:\/\/(?:www\.)?backcom\.io)?\/(?:brand|brokers|wp-content\/uploads|media|images|img|exchanges|_next\/static\/media|icons|logos|partners)\/[^"'\s)\\,]+?\.(?:png|jpe?g|webp|svg|gif|avif|mp4|webm|ico)/gi;
for (const f of files) {
  const s = fs.readFileSync(path.join(RAW, f), 'utf8');
  for (const m of s.matchAll(re)) urls.add(m[0].startsWith('/') ? 'https://backcom.io' + m[0] : m[0]);
}
// skip post thumbnails (owned by T5a) except we keep them out
const list = [...urls].sort();
console.log('found', list.length);
const map = {};
(async () => {
  let ok = 0, bad = 0;
  for (const u of list) {
    const lp = localFor(u); if (!lp) continue;
    map[u] = lp;
    const dest = path.join(ROOT, lp);
    if (dry || fs.existsSync(dest)) continue;
    try {
      const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130' } });
      const ct = r.headers.get('content-type') || '';
      if (!r.ok || !/^(image|video)\//.test(ct)) { console.log('BAD', r.status, ct, u); bad++; continue; }
      const buf = Buffer.from(await r.arrayBuffer());
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
      const ext = path.extname(dest).slice(1).replace('jpg', 'jpeg');
      if (!ct.includes(ext) && !(ext === 'svg' && ct.includes('svg'))) console.log('TYPE', ct, lp);
      ok++;
    } catch (e) { console.log('ERR', u, e.message); bad++; }
  }
  fs.writeFileSync(path.join(ROOT, 'docs/research/T1-home-static/assets-map.json'), JSON.stringify(map, null, 1));
  console.log('downloaded', ok, 'bad', bad);
})();
