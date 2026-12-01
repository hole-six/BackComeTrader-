// Zero-dependency static server for dist/. Usage: node scripts/serve.mjs [port]   (default 4321)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const port = Number(process.argv[2] || 4321);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.woff': 'font/woff', '.ttf': 'font/ttf', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4',
  '.md': 'text/markdown; charset=utf-8', '.jsonl': 'application/jsonl; charset=utf-8', '.webmanifest': 'application/manifest+json', '.pdf': 'application/pdf' };

createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = join(DIST, p);
  if (!file.startsWith(DIST)) { res.writeHead(403).end(); return; }
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
  } catch { if (!extname(file)) file = join(file, 'index.html'); }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
  } catch {
    let page = null;
    try { page = await readFile(join(DIST, '404.html')); } catch {}
    if (res.headersSent) { res.end(); return; }
    if (page) res.writeHead(404, { 'content-type': TYPES['.html'] }).end(page);
    else res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('404');
  }
}).on('clientError', (e, sock) => { try { sock.destroy(); } catch {} }).listen(port, () => console.log(`http://localhost:${port}`));
