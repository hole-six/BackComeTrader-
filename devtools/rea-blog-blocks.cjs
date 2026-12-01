// Static scan of every cached article HTML (T5a cache) for embedded block types inside the blog body.
// node devtools/rea-blog-blocks.cjs <cacheDir> <outJson>
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const [dir, out] = process.argv.slice(2);
const files = fs.readdirSync(dir).filter(f => /\.html\.gz$/.test(f) && !/__(author|blog|page)__|__blog\.html|__author__/.test(f));
const sig = {}; const flags = {}; const perArticle = {};
const add = (k, f) => { (sig[k] ||= { n: 0, articles: [] }).n++; if (sig[k].articles.length < 6 && !sig[k].articles.includes(f)) sig[k].articles.push(f); };
for (const f of files) {
  const html = zlib.gunzipSync(fs.readFileSync(path.join(dir, f))).toString('utf8');
  const i = html.indexOf('data-bc-blog-body');
  if (i < 0) continue;
  const open = html.lastIndexOf('<', i);
  const tag = html.slice(open, html.indexOf('>', i) + 1);
  for (const m of tag.matchAll(/data-bc-blog-([a-z]+)="([^"]*)"/g)) { const k = m[1] + '=' + m[2]; (flags[k] ||= []).push(f); }
  // body region: until the feedback section
  let end = html.indexOf('id="bc-feedback"', i); if (end < 0) end = i + 400000;
  const body = html.slice(i, end);
  const seen = new Set();
  const note = k => { if (!seen.has(k)) { seen.add(k); add(k, f); } };
  for (const m of body.matchAll(/data-bc-([a-z-]+)(?:="([^"]*)")?/g)) note('attr:data-bc-' + m[1] + (m[1] === 'blog' ? '=' + m[2] : ''));
  for (const m of body.matchAll(/class="([^"]*)"/g)) for (const c of m[1].split(/\s+/)) {
    if (/^(elementor-widget-[a-z-]+|wp-block-[a-z-]+|bc[a-z]*(-[a-z0-9-]+)?|bk-[a-z-]+|peek-[a-z-]+|has-[a-z-]+-background-color|faq[a-z-]*|schema-faq[a-z-]*|rank-math[a-z-]*|lwptoc[a-z-]*|kk-[a-z-]+|ub-[a-z-]+|aligncenter|alignwide)$/.test(c)) note('class:' + c);
  }
  for (const m of body.matchAll(/<(table|details|iframe|blockquote|form|input|select|video|audio|canvas|svg|button|dl|ol|ul|figure|picture|script|noscript|style)\b/g)) note('tag:' + m[1]);
  for (const m of body.matchAll(/href="(https?:\/\/[^"/]+)/g)) note('ext:' + m[1]);
  perArticle[f] = [...seen].filter(k => !k.startsWith('ext:'));
}
const sorted = Object.fromEntries(Object.entries(sig).sort((a, b) => b[1].n - a[1].n));
fs.writeFileSync(out, JSON.stringify({ scanned: files.length, bodyFlags: Object.fromEntries(Object.entries(flags).map(([k, v]) => [k, { n: v.length, sample: v.slice(0, 6) }])), signatures: sorted, perArticle }, null, 1));
console.log('scanned', files.length);
for (const [k, v] of Object.entries(flags)) console.log('FLAG', k, v.length);
for (const [k, v] of Object.entries(sorted)) if (!k.startsWith('ext:')) console.log(v.n, k, v.articles.slice(0, 2).join(' '));
