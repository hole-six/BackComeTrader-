// Local chart server for mobile QA: serves a partial build (HTML) + the working-tree assets/ (so CSS/JS edits show without
// a rebuild), answers /api/auth/me with a fake signed-in member (the live chart is behind nginx auth_request) and proxies
// every other /api/* call to the live site (market data, hub feeds).
// Build first:  BUILD_OUT=<rel-dir> node build.mjs --only=pages/chart
// Usage (from devtools/): node chart-mobile-serve.cjs --dir=<abs build dir> [--port=4391] [--api=https://backcomtrader.vn]
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3) || d;
const ROOT = path.resolve(__dirname, '..');
const DIR = path.resolve(arg('dir', path.join(ROOT, 'dist')));
const PORT = Number(arg('port', 4391));
const API = new URL(arg('api', 'https://backcomtrader.vn'));
const DATA_LIVE = process.argv.includes('--data-live');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const USER = { id: 'qa-mobile', name: 'QA Mobile', email: 'qa@example.invalid', role: 'member' };

function sendFile(res, file) {
  fs.readFile(file, (err, body) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/plain' }).end('404'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
  });
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const p = decodeURIComponent(u.pathname);
  if (p === '/api/auth/me' || p === '/api/auth/refresh') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ success: true, data: { user: USER } })); return; }
  // --data-live: the static data under /data/ (hub, news …; nginx on the live site) comes from the live site too
  if (p.startsWith('/api/') || (DATA_LIVE && p.startsWith('/data/'))) {
    const up = https.request({ host: API.host, path: req.url, method: req.method, headers: { accept: req.headers.accept || '*/*', 'user-agent': 'chart-qa', 'content-type': req.headers['content-type'] || 'application/json' } }, (r) => {
      res.writeHead(r.statusCode, { 'content-type': r.headers['content-type'] || 'application/json' }); r.pipe(res);
    });
    up.on('error', () => { if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' }); res.end('{"success":false}'); });
    req.pipe(up); return;
  }
  const base = p.startsWith('/assets/') ? ROOT : DIR;
  let file = path.join(base, p);
  if (!file.startsWith(base)) { res.writeHead(403).end(); return; }
  try { if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); } catch { if (!path.extname(file)) file = path.join(file, 'index.html'); }
  sendFile(res, file);
}).listen(PORT, () => console.log(`chart QA server http://127.0.0.1:${PORT} (html ${DIR}, assets ${ROOT}/assets, api ${API.origin})`));
