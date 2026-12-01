// Extract CopyButton props (brand assets page) from the RSC payload -> src/data/{lang}/static/brandcopy.json
const fs = require('fs'); const path = require('path');
const RAW = path.join(__dirname, '../docs/research/T1-home-static/raw');
for (const [lang, file] of [['vi', 'vi_brand-assets'], ['en', 'en_brand-assets']]) {
  const s = fs.readFileSync(path.join(RAW, file + '.rsc.txt'), 'utf8');
  const ref = (s.match(/(?:^|\n)([0-9a-f]+):I\[76343,/) || [])[1];
  const out = []; const needle = `["$","$L${ref}",null,`;
  let i = s.indexOf(needle);
  while (i >= 0) {
    const st = i + needle.length; let d = 0, j = st, inStr = false;
    for (; j < s.length; j++) { const c = s[j]; if (inStr) { if (c === '\\') j++; else if (c === '"') inStr = false; continue; } if (c === '"') inStr = true; else if (c === '{') d++; else if (c === '}') { d--; if (!d) break; } }
    out.push(JSON.parse(s.slice(st, j + 1)));
    i = s.indexOf(needle, j);
  }
  fs.writeFileSync(path.join(__dirname, '../src/data', lang, 'static/brandcopy.json'), JSON.stringify(out, null, 1));
  console.log(lang, ref, out.length);
}
