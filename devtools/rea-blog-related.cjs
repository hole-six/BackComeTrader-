// Static: extract related-post hrefs, category and dates from cached article HTML. node devtools/rea-blog-related.cjs <cacheDir> <out>
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const [dir, out] = process.argv.slice(2);
const res = {};
for (const f of fs.readdirSync(dir).filter(f => /^(vi|en)__[^_].*\.html\.gz$/.test(f) && !/__(author|blog)/.test(f))) {
  const h = zlib.gunzipSync(fs.readFileSync(path.join(dir, f))).toString();
  const i = h.indexOf('id="bc-related-title"'); if (i < 0) { res[f] = null; continue; }
  const sec = h.slice(i, h.indexOf('</section>', i));
  const rel = [...sec.matchAll(/<a [^>]*href="(\/(?:vi|en)\/[^"]+)"/g)].map(m => m[1]).filter(x => !/\/blog/.test(x));
  const moreHref = (sec.match(/href="(\/(?:vi|en)\/blog[^"]*)"/) || [])[1];
  const crumb = (h.match(/<header id="bc-post-top"[\s\S]*?<\/nav>/) || [''])[0];
  const cat = [...crumb.matchAll(/href="(\/(?:vi|en)\/blog\/[^"]+)"/g)].map(m => m[1]);
  const pub = (h.match(/"datePublished":"([^"]+)"/) || [])[1];
  res[f] = { related: [...new Set(rel)], moreHref, category: cat[0] || null, published: pub };
}
fs.writeFileSync(out, JSON.stringify(res, null, 1));
const vals = Object.entries(res).filter(([, v]) => v);
console.log('articles', Object.keys(res).length, 'with related', vals.length);
const freq = {}; vals.forEach(([, v]) => v.related.forEach(r => freq[r] = (freq[r] || 0) + 1));
console.log('top related', Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 12));
vals.slice(0, 8).forEach(([k, v]) => console.log(k, v.category, v.published, v.moreHref, v.related.join(' ')));
