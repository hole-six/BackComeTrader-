// decode Next.js RSC flight payload from saved HTML -> text file
const fs = require('fs');
const [, , inFile, outFile] = process.argv;
const s = fs.readFileSync(inFile, 'utf8');
let out = '';
const re = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;
for (const m of s.matchAll(re)) out += JSON.parse(m[1]);
fs.writeFileSync(outFile, out);
console.log(outFile, out.length);
