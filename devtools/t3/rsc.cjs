// Decode Next.js RSC flight payload (self.__next_f) from an HTML file into text. node rsc.cjs in.html out.txt
const fs = require('fs');
const h = fs.readFileSync(process.argv[2], 'utf8');
const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
let m, out = '';
while ((m = re.exec(h))) out += JSON.parse('"' + m[1] + '"');
fs.writeFileSync(process.argv[3], out);
console.log(out.length);
