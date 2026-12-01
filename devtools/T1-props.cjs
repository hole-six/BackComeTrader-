// Extract client-component props from a decoded RSC payload (.rsc.txt) and resolve $ref rows.
// usage: node T1-props.cjs <file.rsc.txt> <$Lxx> <out.json>
const fs = require('fs');
const [file, ref, out] = process.argv.slice(2);
const s = fs.readFileSync(file, 'utf8');

// Parse rows: "id:payload". T rows: "id:T<hexlen>,<text>"
const rows = {};
let i = 0;
while (i < s.length) {
  const m = /^([0-9a-f]+):/.exec(s.slice(i, i + 12));
  if (!m) { i++; continue; }
  const id = m[1]; let j = i + m[0].length;
  if (s[j] === 'T') {
    const c = s.indexOf(',', j); const len = parseInt(s.slice(j + 1, c), 16);
    // len is in bytes (utf8)
    const buf = Buffer.from(s.slice(c + 1, c + 1 + len * 2), 'utf8').subarray(0, len).toString('utf8');
    rows[id] = { t: buf }; i = c + 1 + buf.length; while (s[i] === '\n') i++; continue;
  }
  const nl = s.indexOf('\n', j); const end = nl < 0 ? s.length : nl;
  const raw = s.slice(j, end);
  try { rows[id] = { j: JSON.parse(raw) }; } catch (e) { rows[id] = { raw }; }
  i = end + 1;
}

function resolve(v, depth = 0) {
  if (depth > 40) return v;
  if (typeof v === 'string' && /^\$[0-9a-f]+(:[^:]+)*$/.test(v)) {
    const [id, ...pathParts] = v.slice(1).split(':');
    const r = rows[id]; if (!r) return v;
    if ('t' in r) return r.t;
    if (!('j' in r)) return v;
    let cur = r.j;
    for (const p of pathParts) {
      if (cur == null) break;
      if (Array.isArray(cur) && cur[0] === '$' && p === 'props') { cur = cur[3]; continue; }
      cur = cur[p];
      if (typeof cur === 'string' && /^\$[0-9a-f]+/.test(cur)) cur = resolve(cur, depth + 1);
    }
    return resolve(cur, depth + 1);
  }
  if (v === "$undefined") return undefined;
  if (typeof v === "string" && v.startsWith("$$")) return v.slice(1);
  if (Array.isArray(v)) return v.map((x) => resolve(x, depth + 1));
  if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = resolve(v[k], depth + 1); return o; }
  return v;
}

function findProps(node) {
  if (Array.isArray(node)) {
    if (node[0] === '$' && node[1] === ref) return node[3];
    for (const x of node) { const r = findProps(x); if (r) return r; }
  } else if (node && typeof node === 'object') {
    for (const k in node) { const r = findProps(node[k]); if (r) return r; }
  }
  return null;
}
let found = null;
for (const id in rows) { if (rows[id].j) { found = findProps(rows[id].j); if (found) break; } }
if (!found) { console.error('not found', ref); process.exit(1); }
const res = resolve(found);
fs.writeFileSync(out, JSON.stringify(res, null, 1));
console.log('wrote', out, JSON.stringify(res).length);
