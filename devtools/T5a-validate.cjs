// Validates T5a output: Post JSON contract, local image files, internal links, authors/blog-index references.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const routes = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/routes.json'), 'utf8'));
const routeSet = new Set(routes.map((r) => r.path));
const REQ = ['slug', 'lang', 'url', 'title', 'description', 'category', 'tags', 'author', 'published', 'updated', 'readingMinutes', 'cover', 'toc', 'html', 'faq', 'related', 'alternates'];
const problems = {}; const add = (k, v) => ((problems[k] = problems[k] || []).push(v));
const brokenLinks = {}; let posts = 0, imgs = 0;
const authorsBy = {};
for (const lang of ['vi', 'en']) {
  authorsBy[lang] = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/${lang}/authors.json`))).map((a) => a.slug));
  const dir = path.join(ROOT, `src/data/${lang}/posts`);
  for (const f of fs.readdirSync(dir)) {
    const p = JSON.parse(fs.readFileSync(path.join(dir, f)));
    posts++;
    for (const k of REQ) if (!(k in p) || p[k] === '' || p[k] === null) add(`missing ${k}`, `${lang}/${f}`);
    if (!routeSet.has(p.url)) add('url not a route', p.url);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.published)) add('bad published', p.url);
    if (!authorsBy[lang].has(p.author)) add('unknown author', `${p.url} ${p.author}`);
    if (p.reviewer && !authorsBy[lang].has(p.reviewer)) add('unknown reviewer', `${p.url} ${p.reviewer}`);
    if (!p.cover.startsWith('/assets/img/posts/')) add('remote cover', p.url);
    if (!p.toc.length) add('empty toc', p.url);
    if (!p.excerpt) add('no excerpt', p.url);
    if (/class=|style=|<script|<svg|<button|<input/.test(p.html)) add('dirty html', p.url);
    for (const m of [p.cover, p.coverCard, ...p.html.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g)].map((x) => (Array.isArray(x) ? x[1] : x)).filter(Boolean)) {
      imgs++;
      if (!m.startsWith('/assets/img/posts/')) { add('remote img', `${p.url} ${m}`); continue; }
      if (!fs.existsSync(path.join(ROOT, m))) add('img file missing', `${p.url} ${m}`);
    }
    for (const m of p.html.matchAll(/<a\b[^>]*?\shref="([^"]+)"/g)) {
      const h = m[1].replace(/&amp;/g, '&');
      if (/^https?:\/\/(www\.)?backcom\.io(\/|$)/.test(h)) add('absolute internal link', `${p.url} ${h}`);
      if (h.startsWith('/') && !h.startsWith('//')) {
        const pth = h.split(/[?#]/)[0].replace(/\/$/, '') || '/';
        if (!routeSet.has(pth) && !pth.startsWith('/assets/')) (brokenLinks[pth] = brokenLinks[pth] || []).push(p.url);
      }
    }
    for (const t of p.toc) if (!p.html.includes(`id="${t.id}"`)) add('toc id missing', `${p.url} #${t.id}`);
    for (const s of p.related) if (!fs.existsSync(path.join(dir, `${s}.json`))) add('related missing', `${p.url} ${s}`);
    for (const [l, a] of Object.entries(p.alternates)) if (!routeSet.has(a)) add('alternate not a route', `${p.url} ${a}`);
  }
  const idx = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/${lang}/blog-index.json`)));
  const all = new Set(fs.readdirSync(dir).map((f) => f.replace(/\.json$/, '')));
  for (const s of idx.posts) if (!all.has(s)) add('index post missing', `${lang} ${s}`);
  for (const c of idx.categories) { if (!routeSet.has(c.url)) add('category not a route', c.url); if (c.count !== c.posts.length) add('category count mismatch', `${c.url} ${c.count} vs ${c.posts.length}`); for (const s of c.posts) if (!all.has(s)) add('category post missing', `${c.url} ${s}`); }
  const notListed = [...all].filter((s) => !idx.posts.includes(s));
  if (notListed.length) add('posts not in main listing', `${lang}: ${notListed.join(', ')}`);
}
console.log({ posts, imgs });
for (const [k, v] of Object.entries(problems)) console.log(`${k}: ${v.length}`, v.slice(0, 6));
const bl = Object.entries(brokenLinks).sort((a, b) => b[1].length - a[1].length);
console.log(`internal link targets not in routes.json: ${bl.length}`);
for (const [k, v] of bl.slice(0, 40)) console.log(`  ${k}  (${v.length}x, e.g. ${v[0]})`);
fs.writeFileSync(path.join(ROOT, 'docs/research/T5a-content-scraper/validate.json'), JSON.stringify({ posts, imgs, problems, brokenLinks }, null, 1));
