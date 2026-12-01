// Build a minimal JS "application" directory from selected original turbopack modules
// (one file per module, wrapped as a plain function expression) so REA can analyze just the tool logic.
// Usage: node devtools/rea-tools-minapp.cjs <outDir> <moduleFile>...
const fs = require('fs'); const path = require('path');
function extract(file) {
  let src = fs.readFileSync(file, 'utf8').trim().replace(/^\d+,/, '');
  let depth = 0, inS = null, esc = false; const start = src.indexOf('{');
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (inS) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === inS) inS = null; continue; }
    if (c === '"' || c === "'" || c === '`') { inS = c; continue; }
    if (c === '{') depth++; else if (c === '}') { depth--; if (depth === 0) return src.slice(0, i + 1); }
  }
  throw new Error('unbalanced ' + file);
}
const [out, ...files] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
for (const f of files) {
  const id = path.basename(f, '.js');
  fs.writeFileSync(path.join(out, `m${id}.js`), `// original turbopack module ${id} from ${path.relative(process.cwd(), f)}\nexport const module${id} = (${extract(f)});\n`);
}
console.log('wrote', files.length);
module.exports = { extract };
