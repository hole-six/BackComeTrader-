// In-article content images (infographics, charts, screenshots): keep them, but
//   - swap the old "BACKCOM" logotype for the BackComTrader logo and the "www.backcom.io" credit for "BackComTrader"
//     where docs/brand/art/templates/wordmark.html finds them (template matching, Coons-patch erase, redraw), and
//   - re-encode every post content image at WebP q0.80 (JPEG q0.80), keeping the original when that is not smaller.
// Same paths and sizes, so no HTML changes. Covers (docs/brand/art/changed.json) are skipped: art-covers.cjs owns them.
//
//   node art-wordmark.cjs                 fix + re-encode every content image not yet in changed-content.json
//   node art-wordmark.cjs --scan          detections only -> docs/brand/art/wordmark-scan.json (no writes)
//   node art-wordmark.cjs --only=a,b      only paths containing a fragment
//   node art-wordmark.cjs --list=file     only the paths listed in a file (one per line)
//   node art-wordmark.cjs --out=DIR       preview: write to DIR/<basename> instead of in place
//   node art-wordmark.cjs --limit=N --force
//
// Post images are reproducible with scripts/scrape-posts.mjs (lime originals of recoloured ones are also in
// docs/brand/lime-originals/); images outside assets/img/posts are backed up to docs/brand/art/originals/ first.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const L = require('./art-lib.cjs');
const args = process.argv.slice(2);
const val = (n) => (args.find((a) => a.startsWith('--' + n + '=')) || '').split('=').slice(1).join('=');
const ONLY = val('only') ? val('only').split(',') : null;
const LIST = val('list');
const OUT = val('out');
const LIMIT = +val('limit') || Infinity;
const SCAN = args.includes('--scan');
const FORCE = args.includes('--force');
const Q = +val('q') || 0.8;

// non-post folders that hold article/broker-review infographics: wordmark swap only (no blanket re-encode)
const EXTRA = ['/assets/img/brokers/anh', '/assets/img/brokers/media', '/assets/img/brokers/wp-content', '/assets/img/home/media', '/assets/img/home/wp', '/assets/img/library'];

function animated(f) {
  const b = Buffer.alloc(32); const fd = fs.openSync(f, 'r'); fs.readSync(fd, b, 0, 32, 0); fs.closeSync(fd);
  if (b.toString('ascii', 0, 3) === 'GIF') return true;
  return b.toString('ascii', 12, 16) === 'VP8X' && (b[20] & 0x02) !== 0;
}
function jobs() {
  const covers = JSON.parse(fs.readFileSync(path.join(L.ROOT, 'docs/brand/art/changed.json'), 'utf8'));
  const refs = new Set();
  for (const p of L.posts()) for (const m of JSON.stringify(p).matchAll(/\/assets\/img\/[^"' )\\]+/g)) refs.add(m[0]);
  const out = [];
  for (const f of L.walk(L.abs('/assets/img/posts'))) {
    const u = L.rel(f);
    if (covers[u] || !/\.(webp|png|jpe?g)$/i.test(u)) continue;
    out.push({ url: u, file: f, post: true, ref: refs.has(u) });
  }
  for (const d of EXTRA) { if (!fs.existsSync(L.abs(d))) continue; for (const f of L.walk(L.abs(d))) { const u = L.rel(f); if (/\.(webp|png|jpe?g)$/i.test(u)) out.push({ url: u, file: f, post: false }); } }
  return out;
}

(async () => {
  const led = L.ledger('changed-content');
  let list = jobs();
  if (LIST) { const s = new Set(fs.readFileSync(LIST, 'utf8').split(/\r?\n/).filter(Boolean)); list = list.filter((j) => s.has(j.url)); }
  if (ONLY) list = list.filter((j) => ONLY.some((o) => j.url.includes(o)));
  if (!FORCE && !OUT && !SCAN) list = list.filter((j) => !led.data[j.url]);
  list = list.slice(0, LIMIT);
  console.log('content images:', list.length);
  const srv = await L.serveRoot(4353);
  const browser = await chromium.launch();
  const pg = await browser.newPage();
  await pg.goto(`http://127.0.0.1:${srv.port}/docs/brand/art/templates/wordmark.html`);
  await pg.waitForFunction(() => window.ready);
  const scan = {};
  let n = 0, fixed = 0, re = 0, kept = 0, before = 0, after = 0;
  const t0 = Date.now();
  for (const j of list) {
    n++;
    const b0 = fs.statSync(j.file).size;
    if (animated(j.file)) { if (!SCAN && !OUT) led.note(j.url, 'kept-animated', b0, b0); continue; }
    const mime = L.mimeOf(j.file);
    let r;
    try {
      r = await pg.evaluate((o) => window.run(o), { src: `http://127.0.0.1:${srv.port}${encodeURI(j.url)}`, mode: SCAN ? 'scan' : 'fix', type: mime === 'image/png' ? 'image/png' : mime, q: Q });
    } catch (e) { console.log('ERR', j.url, e.message.split('\n')[0]); continue; }
    if (SCAN) { scan[j.url] = { w: r.w, h: r.h, hits: r.hits.map((h) => h.mark + ':' + h.zone + ':' + h.score), best: Object.fromEntries(['logo', 'www'].map((k) => { const z = r.all.filter((d) => d.mark === k).sort((a, b) => b.score - a.score)[0]; return [k, z ? z.zone + ':' + z.score : '']; })) }; }
    else {
      let buf = null, kind = 'kept';
      if (r.data) { buf = Buffer.from(r.data, 'base64'); kind = 'wordmark'; fixed++; }
      else if (j.post && mime !== 'image/png') {
        const e = await pg.evaluate(async ({ src, type, q }) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL(type, q).split(',')[1]; }, { src: `http://127.0.0.1:${srv.port}${encodeURI(j.url)}`, type: mime, q: Q });
        const b = Buffer.from(e, 'base64');
        if (b.length < b0 * 0.97) { buf = b; kind = 'reencode'; re++; } else kept++;
      } else kept++;
      if (buf) {
        if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, path.basename(j.file)), buf); }
        else { if (!j.post) L.backup(j.file); fs.writeFileSync(j.file, buf); }
      }
      const b1 = buf ? buf.length : b0;
      before += b0; after += b1;
      if (!OUT) led.note(j.url, kind, b0, b1);
      if (kind === 'wordmark') console.log('W', j.url, r.hits.map((h) => h.mark + ':' + h.zone + ':' + h.score + (h.box ? '@' + [h.box.x, h.box.y, h.box.w, h.box.h].map(Math.round).join(',') : '')).join(' '));
    }
    if (n % 100 === 0) { console.log(n, '/', list.length, `fixed ${fixed} re ${re} kept ${kept}`, ((Date.now() - t0) / n).toFixed(0) + 'ms/img'); if (!OUT && !SCAN) led.save(); }
  }
  if (SCAN) fs.writeFileSync(path.join(L.ROOT, 'docs/brand/art/wordmark-scan.json'), JSON.stringify(scan).replace(/\},"/g, '},\n"'));
  else if (!OUT) led.save();
  console.log(`done ${n}: wordmark ${fixed}, re-encoded ${re}, kept ${kept}; ${(before / 1048576).toFixed(1)} MB -> ${(after / 1048576).toFixed(1)} MB`);
  await browser.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
