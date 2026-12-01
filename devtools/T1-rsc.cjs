// extract decoded RSC flight payload from Next HTML -> .rsc.txt
const fs = require('fs');
for (const f of process.argv.slice(2)) {
  const s = fs.readFileSync(f, 'utf8');
  let out = '';
  const re = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g; let m;
  while ((m = re.exec(s))) { try { out += JSON.parse(m[1]); } catch (e) {} }
  fs.writeFileSync(f.replace(/\.html$/, '.rsc.txt'), out);
  console.log(f, out.length);
}
