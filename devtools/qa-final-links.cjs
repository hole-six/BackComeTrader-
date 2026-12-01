// QA final: route coverage vs docs/routes.json + internal link checker over every dist HTML file.
// Checks href / src / srcset / poster / data-src(set) values that point inside the site (root-relative, relative, or
// absolute https://backcom.io/...), skipping canonical/alternate <link>s, inline <script> bodies and comments.
// Usage: node devtools/qa-final-links.cjs [--json out.json]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), DIST = path.join(ROOT, 'dist');
const routes = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/routes.json'), 'utf8'));
const exists = (p) => { try { return fs.statSync(p); } catch { return null; } };
function resolveUrlPath(p) {
  let dec; try { dec = decodeURIComponent(p); } catch { dec = p; }
  const f = path.join(DIST, dec);
  const st = exists(f);
  if (st && st.isFile()) return f;
  if (st && st.isDirectory() && exists(path.join(f, 'index.html'))) return path.join(f, 'index.html');
  if (!path.extname(f) && exists(path.join(f, 'index.html'))) return path.join(f, 'index.html');
  return null;
}
// 1. routes
const missing = routes.filter((r) => !resolveUrlPath(r.path)).map((r) => r.path);
// 2. links
const files = [];
(function walk(d) {
  for (const n of fs.readdirSync(d)) {
    const p = path.join(d, n); const st = fs.statSync(p);
    if (st.isDirectory()) { if (!(d === DIST && n === 'assets')) walk(p); } else if (n.endsWith('.html')) files.push(p);
  }
})(DIST);
const broken = new Map(); let checked = 0; const absInternal = new Map();
const ATTR = /\s(href|src|srcset|poster|data-src|data-srcset)\s*=\s*("([^"]*)"|'([^']*)')/gi;
for (const f of files) {
  let html = fs.readFileSync(f, 'utf8');
  html = html.replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi, '$1$2').replace(/<!--[\s\S]*?-->/g, '');
  const rel = '/' + path.relative(DIST, f).split(path.sep).join('/');
  const baseDir = path.posix.dirname(rel);
  let m;
  ATTR.lastIndex = 0;
  while ((m = ATTR.exec(html))) {
    const attr = m[1].toLowerCase(); const val = (m[3] ?? m[4] ?? '').trim();
    const tagStart = html.lastIndexOf('<', m.index);
    const tagText = html.slice(tagStart, html.indexOf('>', m.index) + 1);
    if (/^<link\b/i.test(tagText) && /rel=["']?(canonical|alternate)/i.test(tagText)) continue;
    if (/^<(a|link)\b/i.test(tagText) && attr !== 'href') continue;
    const urls = attr.includes('srcset') ? val.split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean) : [val];
    for (let u of urls) {
      u = u.replace(/&amp;/g, '&');
      if (!u || u.startsWith('#') || /^(mailto|tel|javascript|data|blob|sms|whatsapp|viber|zalo|tg):/i.test(u) || u.includes('${') || u.includes('{{')) continue;
      if (/^https?:\/\/(www\.)?backcom\.io(\/|$)/i.test(u)) {
        const up = new URL(u).pathname.replace(/\/$/, '') || '/';
        if (up !== '/' && !resolveUrlPath(up)) { const e = absInternal.get(up) || { count: 0, pages: new Set() }; e.count++; if (e.pages.size < 3) e.pages.add(rel); absInternal.set(up, e); }
        continue;
      }
      if (/^[a-z][a-z0-9+.-]*:/i.test(u) || u.startsWith('//')) continue;
      let p = u.split('#')[0].split('?')[0];
      if (!p) continue;
      if (!p.startsWith('/')) p = path.posix.normalize(path.posix.join(baseDir, p));
      checked++;
      if (!resolveUrlPath(p)) { const e = broken.get(p) || { count: 0, pages: new Set() }; e.count++; if (e.pages.size < 5) e.pages.add(rel); broken.set(p, e); }
    }
  }
}
const sorted = [...broken.entries()].sort((a, b) => b[1].count - a[1].count);
const abs = [...absInternal.entries()].sort((a, b) => b[1].count - a[1].count);
const out = {
  routes: routes.length, routesMissing: missing, htmlFiles: files.length, linksChecked: checked,
  brokenUnique: sorted.length, brokenTotal: sorted.reduce((s, [, e]) => s + e.count, 0),
  broken: sorted.map(([p, e]) => ({ path: p, count: e.count, pages: [...e.pages] })),
  absoluteBackcomLinksWithoutLocalPage: abs.map(([p, e]) => ({ path: p, count: e.count, pages: [...e.pages] })),
};
const j = process.argv.indexOf('--json'); if (j > 0) fs.writeFileSync(process.argv[j + 1], JSON.stringify(out, null, 1));
console.log(`routes: ${routes.length}, missing: ${missing.length}${missing.length ? ' -> ' + missing.slice(0, 20).join(' ') : ''}`);
console.log(`html files: ${files.length}, internal refs checked: ${checked}, broken unique: ${out.brokenUnique}, broken total: ${out.brokenTotal}`);
for (const b of out.broken.slice(0, 60)) console.log(`  ${b.count}x ${b.path}  <- ${b.pages.slice(0, 2).join(', ')}`);
console.log(`absolute https://backcom.io links with no local page: ${abs.length} unique, ${abs.reduce((s, [, e]) => s + e.count, 0)} total`);
for (const b of out.absoluteBackcomLinksWithoutLocalPage.slice(0, 30)) console.log(`  ${b.count}x ${b.path}  <- ${b.pages.slice(0, 2).join(', ')}`);
process.exitCode = missing.length || out.brokenUnique ? 1 : 0;
