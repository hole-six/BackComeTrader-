// Extract one turbopack module (", <id>,e=>{...}") from a chunk and lightly format it.
// Usage: node devtools/rea-promos-mod.cjs <chunk.js> <moduleId> [outFile]
const fs = require('fs');
const [file, id, out] = process.argv.slice(2);
const s = fs.readFileSync(file, 'utf8');
const re = new RegExp('[,\\[]' + id + ',([a-z])=>\\{');
const m = re.exec(s);
if (!m) { console.error('module not found'); process.exit(1); }
let i = m.index + m[0].length, depth = 1, q = null, esc = false;
for (; i < s.length && depth > 0; i++) {
  const c = s[i];
  if (q) {
    if (esc) esc = false; else if (c === '\\') esc = true;
    else if (q === '`' && c === '$' && s[i + 1] === '{') { /* template expr: approximate */ }
    else if (c === q) q = null;
    continue;
  }
  if (c === '"' || c === "'" || c === '`') q = c;
  else if (c === '{') depth++;
  else if (c === '}') depth--;
}
let src = s.slice(m.index + 1, i);
// light formatting: break after ; and on top-level-ish commas between let declarations
let o = '', ind = 0; q = null; esc = false;
for (let k = 0; k < src.length; k++) {
  const c = src[k];
  o += c;
  if (q) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === q) q = null; continue; }
  if (c === '"' || c === "'" || c === '`') { q = c; continue; }
  if (c === '{') { ind++; o += '\n' + '  '.repeat(Math.min(ind, 20)); }
  else if (c === '}') { ind = Math.max(0, ind - 1); }
  else if (c === ';') o += '\n' + '  '.repeat(Math.min(ind, 20));
}
if (out) fs.writeFileSync(out, o); else console.log(o);
