// node T2-rsc.cjs <rawHtml> <out.txt> : concatenates self.__next_f.push([1,"..."]) payload strings
const fs = require('fs');
const [file, out] = process.argv.slice(2);
const html = fs.readFileSync(file, 'utf8');
let s = '';
for (const m of html.matchAll(/self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g)) {
  try { const a = JSON.parse(m[1]); if (a[0] === 1) s += a[1]; } catch (e) {}
}
fs.writeFileSync(out, s);
console.log(out, s.length);
