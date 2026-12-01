// Split a turbopack chunk into modules: node devtools/rea-tools-mod.cjs <chunk.js> <outDir>
// Writes <outDir>/<moduleId>.js for each "<id>,e=>{" boundary (heuristic) + index of keywords.
const fs = require('fs'); const path = require('path');
const [file, out] = process.argv.slice(2); const s = fs.readFileSync(file, 'utf8');
fs.mkdirSync(out, { recursive: true });
const re = /[,\[](\d{3,6}),(?:\(?e\)?|\(e,t\))=>\{/g; let m, starts = [];
while ((m = re.exec(s))) starts.push({ id: m[1], at: m.index + 1 });
starts.forEach((st, i) => { const end = i + 1 < starts.length ? starts[i + 1].at : s.length; fs.writeFileSync(path.join(out, st.id + '.js'), s.slice(st.at, end)); });
console.log(path.basename(file), starts.map(x => x.id).join(' '));
