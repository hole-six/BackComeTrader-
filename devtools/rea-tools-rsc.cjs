// Decode Next.js RSC flight data from an HTML file and extract JSON objects by key.
// Usage: node devtools/rea-tools-rsc.cjs <html> <key1,key2,...> [dumpFlight.txt]
const fs = require('fs');
const [file, keys, dump] = process.argv.slice(2);
const html = fs.readFileSync(file, 'utf8');
let flight = '';
const re = new RegExp('self\\.__next_f\\.push\\(\\[1,("(?:[^"\\\\]|\\\\.)*")\\]\\)', 'g');
for (const m of html.matchAll(re)) { try { flight += JSON.parse(m[1]); } catch {} }
if (dump) fs.writeFileSync(dump, flight);
function grab(s, at) {
  let d = 0, inS = false, esc = false;
  for (let i = at; i < s.length; i++) {
    const c = s[i];
    if (inS) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inS = false; continue; }
    if (c === '"') inS = true; else if (c === '{' || c === '[') d++; else if (c === '}' || c === ']') { d--; if (d === 0) return s.slice(at, i + 1); }
  }
  return null;
}
const out = {};
for (const k of (keys || '').split(',').filter(Boolean)) {
  const needle = `"${k}":`; let i = flight.indexOf(needle); const found = [];
  while (i >= 0 && found.length < 3) {
    const st = i + needle.length;
    if (flight[st] === '{' || flight[st] === '[') { const g = grab(flight, st); try { found.push(JSON.parse(g)); } catch { found.push(g && g.slice(0, 200)); } }
    i = flight.indexOf(needle, i + 1);
  }
  out[k] = found.length === 1 ? found[0] : found;
}
console.log(JSON.stringify(out, null, 1));
