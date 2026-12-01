// Condensed tag tree of an HTML fragment: indentation, tag, id, href/src/alt, text. Drops class soup and svg internals.
// usage: node T1-tree.cjs file.main.html [--cls] > out.txt
const fs = require('fs');
const f = process.argv[2]; const withCls = process.argv.includes('--cls');
let s = fs.readFileSync(f, 'utf8').replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').replace(/<style[\s\S]*?<\/style>/g, '');
const re = /<\/?([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g; let m; let d = 0; const out = [];
const VOID = new Set(['img', 'br', 'hr', 'input', 'meta', 'link', 'source', 'svg', 'path', 'circle', 'rect', 'line']);
while ((m = re.exec(s))) {
  if (m[3]) { const t = m[3].replace(/\s+/g, ' ').trim(); if (t) out.push('  '.repeat(d) + '"' + t.replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"') + '"'); continue; }
  const tag = m[1].toLowerCase(); const attrs = m[2] || '';
  if (m[0].startsWith('</')) { d = Math.max(0, d - 1); continue; }
  const pick = [];
  for (const a of ['id', 'href', 'src', 'alt', 'type', 'name', 'placeholder', 'role', 'aria-label', 'data-rv', 'style', 'for', 'value', 'action', 'method', 'required', 'target', 'rel', 'open', 'hidden']) {
    const mm = new RegExp('\\s' + a + '(?:="([^"]*)")?(?=[\\s/>]|$)').exec(attrs); if (mm) pick.push(a + (mm[1] != null ? '=' + mm[1].slice(0, 140) : ''));
  }
  if (withCls) { const c = /class="([^"]*)"/.exec(attrs); if (c) pick.push('.' + c[1].slice(0, 200)); }
  out.push('  '.repeat(d) + '<' + tag + (pick.length ? ' ' + pick.join(' ') : '') + '>');
  if (!VOID.has(tag) && !m[0].endsWith('/>')) d++;
}
console.log(out.join('\n'));
