// Compact tree dump of a source <main> HTML: node tree.cjs file.main.html [maxClassLen]
const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const maxC = Number(process.argv[3] || 400);
const voids = new Set(['img', 'br', 'hr', 'input', 'meta', 'link', 'source', 'path', 'circle', 'rect', 'line', 'polyline', 'ellipse', 'stop', 'use']);
let depth = 0; let out = [];
const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z0-9-]+)([^>]*?)(\/?)>|([^<]+)/g;
let m;
while ((m = re.exec(html))) {
  if (m[0].startsWith('<!--')) continue;
  if (m[5] !== undefined) { const t = m[5].replace(/\s+/g, ' ').trim(); if (t) out.push('  '.repeat(depth) + '"' + t + '"'); continue; }
  const [, close, tag, attrs, selfc] = m;
  const tl = tag.toLowerCase();
  if (close) { depth = Math.max(0, depth - 1); continue; }
  const cls = (attrs.match(/class="([^"]*)"/) || [])[1] || '';
  const keep = [];
  for (const a of ['href', 'src', 'id', 'role', 'aria-label', 'data-[a-z-]+', 'type', 'open', 'hidden', 'alt', 'style', 'viewBox', 'd', 'width', 'height']) {
    const r = new RegExp('\\s(' + a + ')="([^"]*)"', 'g'); let x; while ((x = r.exec(attrs))) keep.push(x[1] + '=' + x[2].slice(0, 160));
  }
  out.push('  '.repeat(depth) + '<' + tl + (cls ? ' .' + cls.slice(0, maxC) : '') + (keep.length ? ' [' + keep.join(' ') + ']' : '') + '>');
  if (!voids.has(tl) && !selfc) depth++;
}
console.log(out.join('\n'));
