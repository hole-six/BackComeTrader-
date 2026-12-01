// T6 dev server (same behaviour as scripts/serve.mjs, but survives missing files / missing 404.html).
const http = require('http'), fs = require('fs'), path = require('path');
const DIST = path.join(__dirname, '..', 'dist'); const port = +process.argv[2] || 4306;
const T = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain' };
http.createServer((req, res) => {
  let f = path.join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(DIST)) return res.writeHead(403).end();
  try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (e) { if (!path.extname(f)) f = path.join(f, 'index.html'); }
  fs.readFile(f, (err, body) => {
    if (err) return res.writeHead(404, { 'content-type': 'text/plain' }).end('404');
    res.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }).end(body);
  });
}).listen(port, () => console.log('http://localhost:' + port));
