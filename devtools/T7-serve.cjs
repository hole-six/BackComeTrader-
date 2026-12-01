// Robust copy of scripts/serve.mjs for T7 (the shared one crashes with ERR_HTTP_HEADERS_SENT on aborted requests).
const http = require('http'), fs = require('fs'), path = require('path');
const DIST = path.resolve(__dirname, '..', 'dist'), port = +(process.argv[2] || 4307);
const T = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain' };
http.createServer((req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname), f = path.join(DIST, p);
    if (!f.startsWith(DIST)) return res.writeHead(403).end();
    try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch { if (!path.extname(f)) f = path.join(f, 'index.html'); }
    fs.readFile(f, (err, body) => {
      if (res.headersSent) return;
      if (err) { const nf = path.join(DIST, '404.html'); return res.writeHead(404, { 'content-type': T['.html'] }).end(fs.existsSync(nf) ? fs.readFileSync(nf) : '404'); }
      res.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }).end(body);
    });
  } catch (e) { if (!res.headersSent) res.writeHead(500).end(); }
}).on('clientError', () => {}).listen(port, () => console.log('http://localhost:' + port));
