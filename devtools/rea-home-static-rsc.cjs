// Extract balanced JSON values for a key from a Next.js RSC flight text (research helper, home-static area).
// Usage: node devtools/rea-home-static-rsc.cjs <rscFile> <key> [maxHits]
const fs = require('fs');
const [file, key, maxHits = '3'] = process.argv.slice(2);
const s = fs.readFileSync(file, 'utf8');
const needle = `"${key}":`;
let from = 0, hits = 0;
while (hits < +maxHits) {
  const i = s.indexOf(needle, from);
  if (i < 0) break;
  let j = i + needle.length;
  const open = s[j];
  if (open !== '{' && open !== '[') { from = j; continue; }
  const close = open === '{' ? '}' : ']';
  let depth = 0, str = false, esc = false, k = j;
  for (; k < s.length; k++) {
    const c = s[k];
    if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
    if (c === '"') str = true;
    else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') { depth--; if (depth === 0) break; }
  }
  const raw = s.slice(j, k + 1);
  try { console.log(JSON.stringify(JSON.parse(raw))); } catch { console.log(raw); }
  hits++; from = k;
}
