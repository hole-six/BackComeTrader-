// grab a balanced JSON object/array that follows `key` inside a decoded RSC text file
// usage: node T4-grab.cjs <file> '<key ending with { or [>' <out.json> [occurrence]
const fs = require('fs');
function grab(s, key, occ = 0) {
  let i = -1;
  for (let n = 0; n <= occ; n++) { i = s.indexOf(key, i + 1); if (i < 0) return null; }
  const j = i + key.length - 1;
  const open = s[j], close = open === '{' ? '}' : ']';
  let d = 0, k = j;
  for (; k < s.length; k++) {
    const c = s[k];
    if (c === '"') { k++; while (s[k] !== '"') { if (s[k] === '\\') k++; k++; } continue; }
    if (c === open) d++; else if (c === close) { d--; if (d === 0) break; }
  }
  return JSON.parse(s.slice(j, k + 1));
}
module.exports = { grab };
if (require.main === module) {
  const [, , file, key, out, occ] = process.argv;
  const v = grab(fs.readFileSync(file, 'utf8'), key, Number(occ || 0));
  fs.writeFileSync(out, JSON.stringify(v, null, 1));
  console.log(out, v ? (Array.isArray(v) ? v.length + ' items' : Object.keys(v).join(',')) : 'NOT FOUND');
}
