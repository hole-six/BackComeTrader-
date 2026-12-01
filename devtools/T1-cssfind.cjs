// usage: node T1-cssfind.cjs <css-file> <class> ...  -> prints context of the escaped class selector
const fs = require('fs');
const [file, ...classes] = process.argv.slice(2);
const s = fs.readFileSync(file, 'utf8');
const escCls = (c) => c.replace(/([^a-zA-Z0-9_-])/g, '\\$1');
for (const c of classes) {
  const k = '.' + escCls(c);
  let i = s.indexOf(k); const hits = [];
  while (i >= 0 && hits.length < 3) { hits.push(s.slice(Math.max(0, i - 140), i + 200).replace(/\n/g, ' ')); i = s.indexOf(k, i + 1); }
  console.log('##', c, hits.length ? '' : 'NOT FOUND'); hits.forEach((h) => console.log('   ', h));
}
