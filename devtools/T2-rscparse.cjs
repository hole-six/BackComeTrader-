// Parse RSC flight text into rows; export helper to find client component props.
const fs = require('fs');
function parseRows(s) {
  const rows = {};
  // rows are "<hexid>:<payload>\n"; T-rows (text) have length prefix: id:Tlen,<text>
  let i = 0;
  while (i < s.length) {
    const c = s.indexOf(':', i);
    if (c < 0) break;
    const id = s.slice(i, c);
    if (!/^[0-9a-f]+$/.test(id)) { const nl = s.indexOf('\n', i); if (nl < 0) break; i = nl + 1; continue; }
    if (s[c + 1] === 'T') {
      const comma = s.indexOf(',', c);
      const len = parseInt(s.slice(c + 2, comma), 16);
      // len is byte length (utf8)
      const buf = Buffer.from(s.slice(comma + 1), 'utf8');
      const text = buf.slice(0, len).toString('utf8');
      rows[id] = { t: 'text', v: text };
      i = comma + 1 + text.length;
      continue;
    }
    const nl = s.indexOf('\n', c);
    const body = s.slice(c + 1, nl < 0 ? s.length : nl);
    i = nl < 0 ? s.length : nl + 1;
    let v = body;
    if (body[0] === 'I') { try { v = { t: 'import', v: JSON.parse(body.slice(1)) }; } catch (e) {} }
    else { try { v = { t: 'json', v: JSON.parse(body) }; } catch (e) { v = { t: 'raw', v: body }; } }
    rows[id] = v;
  }
  return rows;
}
function walk(o, fn, path = []) {
  if (Array.isArray(o)) {
    fn(o, path);
    o.forEach((x, k) => walk(x, fn, path.concat(k)));
  } else if (o && typeof o === 'object') {
    fn(o, path);
    for (const k in o) walk(o[k], fn, path.concat(k));
  }
}
module.exports = { parseRows, walk };
if (require.main === module) {
  const rows = parseRows(fs.readFileSync(process.argv[2], 'utf8'));
  const imports = {};
  for (const [id, r] of Object.entries(rows)) if (r.t === 'import') imports[id] = r.v;
  // list client elements with props
  for (const [id, r] of Object.entries(rows)) {
    if (r.t !== 'json') continue;
    walk(r.v, (o) => {
      if (Array.isArray(o) && o[0] === '$' && typeof o[1] === 'string' && o[1].startsWith('$L') && o[3]) {
        const ref = o[1].slice(2); const imp = imports[ref];
        const name = imp ? (imp[2] || imp[imp.length - 1]) : ref;
        const keys = Object.keys(o[3]).filter(k => k !== 'children');
        const size = JSON.stringify(o[3]).length;
        if (size > 300) console.log(`${id} ${ref} ${JSON.stringify(name)} size=${size} keys=${keys.join(',')}`);
      }
    });
  }
}
