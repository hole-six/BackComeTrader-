// Fetch every page of a backcom.io blog listing/search via HTTP and extract the result cards.
// node devtools/rea-blog-search.cjs <lang> <query|""> <outJson> [basePath]
// basePath default /<lang>/blog ; pagination: ?pg=N for /blog, /page/N for category/author paths.
const fs = require('fs');
const [lang, query, out, basePathArg] = process.argv.slice(2);
const base = basePathArg || `/${lang}/blog`;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0 Safari/537.36';
const dec = s => s.replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<!-- -->/g, '');
function urlFor(pg) {
  const isIndex = base === `/${lang}/blog`;
  if (isIndex) { const p = new URLSearchParams(); if (query) p.set('q', query); if (pg > 1) p.set('pg', pg); const s = p.toString(); return `https://backcom.io${base}${s ? '?' + s : ''}`; }
  return `https://backcom.io${base}${pg > 1 ? '/page/' + pg : ''}`;
}
function cards(html) {
  const res = [];
  const re = /<a [^>]*href="(\/(?:vi|en)\/[a-z0-9%-]+)"[^>]*>(?:(?!<\/a>)[\s\S])*?<h3[^>]*>([\s\S]*?)<\/h3>(?:(?!<\/a>)[\s\S])*?<\/a>/g;
  let m;
  while ((m = re.exec(html))) {
    const a = m[0];
    const meta = (a.match(/--dot:[^"]*"[^>]*><\/span>([^<]*)<\/span><span aria-hidden="true">·<\/span><span>([^<]*)<\/span>/) || []);
    const ex = (a.match(/<\/h3><p[^>]*>([\s\S]*?)<\/p>/) || [])[1];
    const rm = (a.match(/<\/svg>(?:<!-- -->)?([^<]*(?:phút đọc|min read))/) || [])[1];
    res.push({ href: m[1], title: dec(m[2].replace(/<[^>]+>/g, '')), category: meta[1] ? dec(meta[1]) : null, date: meta[2] || null, excerpt: ex ? dec(ex.replace(/<[^>]+>/g, '')) : null, readTime: rm ? dec(rm).trim() : null });
  }
  return res;
}
(async () => {
  const pages = []; let total = null;
  for (let pg = 1; pg < 60; pg++) {
    const r = await fetch(urlFor(pg), { headers: { 'user-agent': UA }, redirect: 'manual' });
    if (r.status !== 200) { pages.push({ pg, status: r.status }); break; }
    const html = await r.text();
    const t = html.match(/— (?:<!-- -->)?(\d+)(?:<!-- -->)? (?:bài viết|posts?|articles?)/); if (t) total = +t[1];
    const i = Math.max(html.indexOf('<main'), 0); const j = html.indexOf('</main>');
    const c = cards(html.slice(i, j > 0 ? j : undefined));
    pages.push({ pg, status: 200, url: urlFor(pg), count: c.length, cards: c });
    if (!c.length) break;
  }
  fs.writeFileSync(out, JSON.stringify({ lang, query, base, total, pages }, null, 1));
  console.log(query, 'total', total, 'pages', pages.map(p => p.pg + ':' + p.status + ':' + (p.count ?? '')).join(' '));
})();
