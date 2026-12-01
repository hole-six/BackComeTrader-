// Shared helpers for the art-* scripts: image dimensions from file headers (webp/png/jpeg/gif), post data, walk.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
function dims(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const t = b.toString('ascii', 12, 16);
    if (t === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (t === 'VP8L') { const v = b.readUInt32LE(21); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 }; }
    if (t === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  }
  if (b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG') return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.toString('ascii', 0, 3) === 'GIF') return { w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}
function posts() {
  const out = [];
  for (const l of ['vi', 'en']) {
    const d = path.join(ROOT, 'src/data', l, 'posts');
    for (const f of fs.readdirSync(d)) if (f.endsWith('.json')) out.push(JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')));
  }
  return out;
}
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const abs = (u) => path.join(ROOT, u.replace(/^\//, ''));
const rel = (p) => '/' + path.relative(ROOT, p).split(path.sep).join('/');
module.exports = { ROOT, dims, posts, walk, abs, rel };

// --- rendering helpers -------------------------------------------------------------------------------------
// A tiny static server over the project root (templates in docs/brand/art/templates use /assets/... URLs).
const http = require('http');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };
function serveRoot(port = 4353) {
  return new Promise((res) => {
    const srv = http.createServer((req, rs) => {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rs.writeHead(404).end(); return; }
      rs.writeHead(200, { 'content-type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'max-age=3600' }).end(fs.readFileSync(f));
    });
    srv.once('error', () => srv.listen(0, '127.0.0.1')); // port busy (another art-* run): use a free one
    srv.on('listening', () => { srv.port = srv.address().port; res(srv); });
    srv.listen(port, '127.0.0.1');
  });
}
// Encoder page: PNG/any buffer -> WebP (or JPEG/PNG) at quality q, optional resize to w x h.
async function encoder(browser) {
  const pg = await browser.newPage();
  await pg.setContent('<canvas id=c></canvas>');
  return async (buf, { type = 'image/webp', q = 0.82, w = 0, h = 0, srcType = 'image/png' } = {}) => {
    const b64 = await pg.evaluate(async ({ d, type, q, w, h }) => {
      const img = new Image(); img.src = d; await img.decode();
      const W = w || img.naturalWidth, H = h || img.naturalHeight;
      const c = document.getElementById('c'); c.width = W; c.height = H;
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.clearRect(0, 0, W, H); x.drawImage(img, 0, 0, W, H);
      return c.toDataURL(type, q).split(',')[1];
    }, { d: `data:${srcType};base64,` + buf.toString('base64'), type, q, w, h });
    return Buffer.from(b64, 'base64');
  };
}
const mimeOf = (p) => (/\.png$/i.test(p) ? 'image/png' : /\.jpe?g$/i.test(p) ? 'image/jpeg' : 'image/webp');
// Ledger of every file this task rewrote: docs/brand/art/changed.json  { path: { kind, before, after } }
const LEDGER_DIR = path.join(ROOT, 'docs/brand/art');
function ledger(name = 'changed') {
  const LEDGER = path.join(LEDGER_DIR, name + '.json');
  let d = {}; try { d = JSON.parse(fs.readFileSync(LEDGER, 'utf8')); } catch {}
  return {
    data: d,
    note(rel, kind, before, after) { const prev = d[rel]; d[rel] = { kind, before: prev ? prev.before : before, after }; },
    save() { fs.writeFileSync(LEDGER, JSON.stringify(d, null, 0).replace(/\},"/g, '},\n"')); },
  };
}
// Back up an original once (non-post sets that scripts/scrape-posts.mjs cannot reproduce).
function backup(file) {
  const r = path.relative(path.join(ROOT, 'assets/img'), file);
  const dst = path.join(ROOT, 'docs/brand/art/originals', r);
  if (!fs.existsSync(dst)) { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(file, dst); }
}
Object.assign(module.exports, { serveRoot, encoder, mimeOf, ledger, backup });
