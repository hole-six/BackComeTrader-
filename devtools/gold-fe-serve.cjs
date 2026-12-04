// Gold hub front-end: tiny static server for a private build dir (default .out-goldfe, port 4321) that mimics nginx's
// /{lang}/page -> /{lang}/page/index.html, proxies /api/market/stream to the live site (real SSE ticks) and answers
// /api/public/gold-config with a mock. Local checks only. Usage: node devtools/gold-fe-serve.cjs [dir] [port] [--no-data]
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const dir = path.resolve(process.argv[2] || '.out-goldfe');
const port = +(process.argv[3] || 4321);
const noData = process.argv.includes('--no-data');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api/public/gold-config') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ success: true, data: { telegram_url: 'https://t.me/backcomtrader16666' } })); }
  if (u.pathname === '/api/market/stream') {
    const up = https.get('https://backcomtrader.vn' + req.url, { headers: { accept: 'text/event-stream' } }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    up.on('error', () => { res.writeHead(502); res.end(); });
    req.on('close', () => up.destroy());
    return;
  }
  if (noData && u.pathname.startsWith('/data/gold/')) { res.writeHead(404); return res.end('not found'); }
  let p = path.join(dir, decodeURIComponent(u.pathname));
  if (!p.startsWith(dir)) { res.writeHead(403); return res.end(); }
  try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); } catch { /* 404 below */ }
  fs.readFile(p, (err, buf) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(buf);
  });
}).listen(port, () => console.log(`gold-fe-serve: ${dir} on http://localhost:${port}${noData ? ' (no /data/gold)' : ''}`));
