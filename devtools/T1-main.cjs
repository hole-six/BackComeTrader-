// Extract <main>...</main> from SSR html -> .main.html (scripts removed) and .main.txt
const fs = require('fs');
for (const f of process.argv.slice(2)) {
  const s = fs.readFileSync(f, 'utf8');
  const a = s.indexOf('<main'); const b = s.lastIndexOf('</main>');
  if (a < 0) { console.log('no main', f); continue; }
  let m = s.slice(a, b + 7).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<template[\s\S]*?<\/template>/g, '').replace(/<!--.*?-->/g, '');
  fs.writeFileSync(f.replace(/\.html$/, '.main.html'), m);
  let t = m.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '')
    .replace(/<(h[1-6])[^>]*>/g, '\n## ').replace(/<li[^>]*>/g, '\n- ').replace(/<a [^>]*href="([^"]*)"[^>]*>/g, ' [$1] ')
    .replace(/<img [^>]*src="([^"]*)"[^>]*>/g, ' {img $1} ')
    .replace(/<(p|div|section|br|tr|dt|dd|summary|figcaption|blockquote)[^>]*>/g, '\n').replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
  t = t.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  fs.writeFileSync(f.replace(/\.html$/, '.main.txt'), t);
  console.log(f, m.length, t.split('\n').length);
}
