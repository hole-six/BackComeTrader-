// QA-1 structural audit over dist HTML: <main id="main"> present, h1 count, duplicate ids, missing <title>/description, noindex.
const fs = require('fs'); const path = require('path');
const DIST = path.join(__dirname, '..', 'dist');
const out = { nomain: [], noh1: [], multih1: [], dupid: [], notitle: [], nodesc: [] };
function walk(d) {
  for (const n of fs.readdirSync(d)) {
    const p = path.join(d, n);
    if (fs.statSync(p).isDirectory()) { if (n !== 'assets') walk(p); continue; }
    if (!n.endsWith('.html')) continue;
    const s = fs.readFileSync(p, 'utf8'); const u = '/' + path.relative(DIST, p).split(path.sep).join('/');
    if (!/<main[\s>]/.test(s) || !/\sid="main"/.test(s)) out.nomain.push(u); // a <main> landmark + the skip-link target
    const body = s.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<template[\s\S]*?<\/template>/g, '');
    const h = (body.match(/<h1[\s>]/g) || []).length;
    if (!h) out.noh1.push(u); if (h > 1) out.multih1.push(`${u} (${h})`);
    const seen = new Set(); const dup = new Set();
    for (const m of body.matchAll(/\sid="([^"]+)"/g)) (seen.has(m[1]) ? dup : seen).add(m[1]);
    if (dup.size) out.dupid.push(`${u} ${[...dup].slice(0, 4).join(',')}`);
    if (!/<title>[^<]+<\/title>/.test(s)) out.notitle.push(u);
    if (!/<meta name="description" content="[^"]+"/.test(s)) out.nodesc.push(u);
  }
}
walk(DIST);
for (const k of Object.keys(out)) console.log(k, out[k].length, out[k].slice(0, +(process.argv[2] || 8)).join(' | '));
