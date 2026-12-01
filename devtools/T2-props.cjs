// node T2-props.cjs <rsc.txt> <out.json> : dump client component props (resolved $refs)
const fs = require('fs');
const { parseRows, walk } = require('./T2-rscparse.cjs');
const [inp, out] = process.argv.slice(2);
const rows = parseRows(fs.readFileSync(inp, 'utf8'));
const imports = {};
for (const [id, r] of Object.entries(rows)) if (r.t === 'import') imports[id] = r.v;
const SKIP = new Set(['default', 'LocaleSwitcher', 'CookieConsent', 'ConsultModal', 'HubProvider']);
function resolve(v, depth = 0) {
  if (depth > 20) return v;
  if (typeof v === 'string' && /^\$[0-9a-f]+$/.test(v)) { const r = rows[v.slice(1)]; return r ? resolve(r.v, depth + 1) : v; }
  if (Array.isArray(v)) return v.map(x => resolve(x, depth + 1));
  if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = resolve(v[k], depth + 1); return o; }
  return v;
}
const res = [];
for (const [id, r] of Object.entries(rows)) {
  if (r.t !== 'json') continue;
  walk(r.v, (o) => {
    if (Array.isArray(o) && o[0] === '$' && typeof o[1] === 'string' && o[1].startsWith('$L') && o[3]) {
      const imp = imports[o[1].slice(2)];
      const name = imp ? imp[2] : o[1];
      if (SKIP.has(name)) return;
      const p = { ...o[3] }; delete p.children;
      res.push({ component: name, props: resolve(p) });
    }
  });
}
fs.writeFileSync(out, JSON.stringify(res, null, 1));
console.log(out, res.map(r => r.component + ':' + JSON.stringify(r.props).length).join(' '));
