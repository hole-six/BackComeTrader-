// Split Turbopack chunks into per-module files with light pretty-printing (research helper, home-static area).
// Usage: node devtools/rea-home-static-split.cjs <chunksDir> <outDir>
const fs = require('fs'), path = require('path');
const [inDir, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const index = [];
function pretty(src) {
  let out = '', depth = 0, str = null, esc = false, tpl = 0;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    out += c;
    if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === '`') { str = c; continue; }
    if (c === '{') { depth++; }
    else if (c === '}') { depth = Math.max(0, depth - 1); }
    else if (c === ';' && depth < 8) out += '\n' + '  '.repeat(Math.min(depth, 6));
  }
  return out;
}
for (const f of fs.readdirSync(inDir).filter(f => f.endsWith('.js'))) {
  const s = fs.readFileSync(path.join(inDir, f), 'utf8');
  const re = /[,\[](\d{2,6}),(?:\(?[a-z](?:,[a-z])*\)?)=>\{/g;
  const marks = []; let m;
  while ((m = re.exec(s))) marks.push({ id: m[1], at: m.index + 1 });
  if (!marks.length) { fs.writeFileSync(path.join(outDir, f.replace('.js', '') + '__whole.js'), pretty(s)); continue; }
  for (let i = 0; i < marks.length; i++) {
    const body = s.slice(marks[i].at, i + 1 < marks.length ? marks[i + 1].at : s.length);
    const name = `${f.replace('.js', '')}__${marks[i].id}.js`;
    fs.writeFileSync(path.join(outDir, name), pretty(body));
    index.push({ chunk: f, module: marks[i].id, bytes: body.length, file: name });
  }
}
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index, null, 1));
console.log('modules', index.length);
