// Print an indented tag tree of an HTML fragment (svg collapsed). usage: node T0-tree.cjs file [maxClassLen]
const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const max = +(process.argv[3] || 60);
const voids = new Set(['img','br','hr','input','meta','link','source','path','circle','rect','line','polyline','polygon','ellipse','stop','use']);
let depth = 0, inSvg = 0; const out = [];
const re = /<(\/?)([a-zA-Z0-9-]+)([^>]*?)(\/?)>|([^<]+)/g; let m;
while ((m = re.exec(html))) {
  if (m[5]) { const t = m[5].trim(); if (t && !inSvg) out.push('  '.repeat(depth) + '"' + t.slice(0, 80) + '"'); continue; }
  const [, close, tag, attrs, selfc] = m; const tl = tag.toLowerCase();
  if (close) { if (inSvg) { if (tl === 'svg') { inSvg--; if (!inSvg) depth--; } continue; } if (!voids.has(tl)) depth--; continue; }
  if (inSvg) { if (tl === 'svg' && !selfc) inSvg++; continue; }
  const cls = (attrs.match(/class="([^"]*)"/) || [])[1] || '';
  const href = (attrs.match(/href="([^"]*)"/) || [])[1];
  const other = (attrs.match(/(data-[a-z-]+|aria-[a-z]+|id|src|alt|target|rel)="[^"]*"/g) || []).join(' ');
  out.push('  '.repeat(depth) + '<' + tl + (cls ? ' .' + cls.slice(0, max) : '') + (href ? ' href=' + href : '') + (other ? ' ' + other.slice(0, 120) : '') + '>');
  if (tl === 'svg') { inSvg = 1; depth++; continue; }
  if (!voids.has(tl) && !selfc) depth++;
}
console.log(out.join('\n'));
