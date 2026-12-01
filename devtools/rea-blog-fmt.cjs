// Crude JS pretty-printer (string/template aware) for reading minified chunks. node rea-blog-fmt.cjs in out
const fs = require('fs');
const s = fs.readFileSync(process.argv[2], 'utf8');
let o = '', d = 0, i = 0;
const BS = String.fromCharCode(92);
const nl = () => { o += '\n' + '  '.repeat(Math.max(0, Math.min(d, 30))); };
while (i < s.length) {
  const c = s[i];
  if (c === '"' || c === "'" || c === '`') {
    let j = i + 1;
    while (j < s.length && s[j] !== c) { if (s[j] === BS) j++; j++; }
    o += s.slice(i, j + 1); i = j + 1; continue;
  }
  if (c === '{') { d++; o += c; nl(); i++; continue; }
  if (c === '}') { d--; nl(); o += c; i++; continue; }
  if (c === ';') { o += c; nl(); i++; continue; }
  o += c; i++;
}
fs.writeFileSync(process.argv[3], o.replace(/\n\s*\n/g, '\n'));
