// QA-1 link checker: every internal href/src/srcset/poster in dist/**/*.html (and url() in dist CSS) must resolve to a file in dist.
// usage: node devtools/qa-links.cjs [--json out.json] [--limit 40]
const fs = require('fs'); const path = require('path');
const DIST = path.join(__dirname, '..', 'dist');
const args = process.argv.slice(2);
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const limit = args.includes('--limit') ? +args[args.indexOf('--limit') + 1] : 40;

function walk(dir, ext, out = []) {
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n); const s = fs.statSync(p);
    if (s.isDirectory()) walk(p, ext, out); else if (ext.some((e) => n.endsWith(e))) out.push(p);
  }
  return out;
}
const existsCache = new Map();
function resolves(urlPath) {
  if (existsCache.has(urlPath)) return existsCache.get(urlPath);
  let p; try { p = decodeURIComponent(urlPath); } catch { p = urlPath; }
  const f = path.join(DIST, p);
  let ok = false;
  try {
    const st = fs.statSync(f);
    ok = st.isFile() || (st.isDirectory() && fs.existsSync(path.join(f, 'index.html')));
  } catch { ok = !path.extname(f) && fs.existsSync(path.join(f, 'index.html')); }
  existsCache.set(urlPath, ok);
  return ok;
}
const SKIP = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\{|\$)/i; // external, mailto:, tel:, data:, javascript:, protocol-relative, anchors, templates
function check(ref, fromUrlDir) {
  ref = ref.trim().replace(/&amp;/g, '&');
  if (!ref || SKIP.test(ref)) return null;
  if (/^https?:\/\/(www\.)?backcom\.io\//i.test(ref)) return null; // absolute links to production are allowed (canonical etc.)
  let p = ref.split('#')[0].split('?')[0];
  if (!p) return null;
  if (!p.startsWith('/')) p = path.posix.normalize(fromUrlDir + '/' + p);
  return resolves(p) ? null : p;
}

const broken = new Map(); // target -> Set(source pages)
const add = (target, src) => { if (!broken.has(target)) broken.set(target, new Set()); broken.get(target).add(src); };
const htmlFiles = walk(DIST, ['.html']);
let refs = 0;
for (const f of htmlFiles) {
  const rel = '/' + path.relative(DIST, f).replace(/\\/g, '/');
  const pageUrl = rel.replace(/index\.html$/, '');
  const dir = pageUrl.endsWith('/') ? pageUrl.slice(0, -1) : path.posix.dirname(pageUrl);
  let s = fs.readFileSync(f, 'utf8');
  s = s.replace(/<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  for (const m of s.matchAll(/\s(href|src|poster|data-src)=("([^"]*)"|'([^']*)')/gi)) {
    const v = m[3] ?? m[4];
    // ignore <link rel=canonical/alternate> (absolute production URLs) — already skipped by absolute check
    refs++; const b = check(v, dir); if (b) add(b, pageUrl);
  }
  for (const m of s.matchAll(/\ssrcset=("([^"]*)"|'([^']*)')/gi)) {
    for (const part of (m[2] ?? m[3]).split(',')) { const u = part.trim().split(/\s+/)[0]; refs++; const b = check(u, dir); if (b) add(b, pageUrl); }
  }
  for (const m of s.matchAll(/url\((['"]?)([^)'"]+)\1\)/g)) { refs++; const b = check(m[2], dir); if (b) add(b, pageUrl); }
}
for (const f of walk(path.join(DIST, 'assets', 'css'), ['.css'])) {
  const rel = '/' + path.relative(DIST, f).replace(/\\/g, '/');
  const s = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of s.matchAll(/url\((['"]?)([^)'"]+)\1\)/g)) { refs++; const b = check(m[2], path.posix.dirname(rel)); if (b) add(b, rel); }
}

const list = [...broken.entries()].map(([t, srcs]) => ({ target: t, count: srcs.size, sources: [...srcs].slice(0, 5) })).sort((a, b) => b.count - a.count);
console.log(`checked ${htmlFiles.length} html files, ${refs} refs; broken targets: ${list.length}, broken refs (unique page×target): ${list.reduce((a, b) => a + b.count, 0)}`);
for (const b of list.slice(0, limit)) console.log(`${String(b.count).padStart(5)}  ${b.target}   <- ${b.sources.slice(0, 2).join(' , ')}`);
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(list, null, 1));
process.exitCode = list.length ? 1 : 0;
