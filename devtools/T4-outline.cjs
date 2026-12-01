// print a compact outline of <main>: tag names + short text, no classes
const fs = require('fs');
const f = process.argv[2]; const keepCls = process.argv[3] === 'cls';
let s = fs.readFileSync(f, 'utf8');
const m = s.match(/<main[\s\S]*<\/main>/); s = m ? m[0] : s;
s = s.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '<style/>').replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').replace(/<!-- -->/g, '');
if (!keepCls) s = s.replace(/ class="[^"]*"/g, '');
s = s.replace(/<source[^>]*>/g, '');
s = s.replace(/ (srcset|sizes|loading|decoding|width|height|aria-hidden|tabindex|data-track[a-z-]*)="[^"]*"/g, '');
console.log(s);
