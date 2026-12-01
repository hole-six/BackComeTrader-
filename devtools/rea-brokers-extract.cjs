// REA brokers area: extract the server-supplied data (RSC flight props) that feeds every client
// component of the broker/exchange pages, from saved page HTML. Read-only on inputs.
// Usage: node devtools/rea-brokers-extract.cjs <rawHtmlDir> <outDir>
const fs = require('fs');
const path = require('path');
const { parseRows } = require('./T2-rscparse.cjs');

const WANT = new Set(['RebateCalc', 'FxTable', 'FxCalc', 'CxTable', 'CxCalc', 'PickCompare', 'BlogRating', 'CountUp', 'BrokerPageClient', 'default']);

function flight(html) {
  let s = '';
  const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  let m;
  while ((m = re.exec(html))) s += JSON.parse('"' + m[1] + '"');
  return s;
}

function textOf(node) {
  if (node == null || node === false || node === true) return '';
  if (typeof node === 'string') return node.startsWith('$') && !node.startsWith('$$') ? '' : node.replace(/^\$\$/, '$');
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) {
    if (node[0] === '$' && typeof node[1] === 'string') return textOf(node[3] && node[3].children);
    return node.map(textOf).join('');
  }
  return '';
}

function hrefsOf(node, out = []) {
  if (Array.isArray(node)) {
    if (node[0] === '$' && node[3] && typeof node[3] === 'object') {
      if (node[1] === 'a' && node[3].href) out.push(node[3].href);
      hrefsOf(node[3].children, out);
    } else node.forEach((x) => hrefsOf(x, out));
  }
  return out;
}

function main() {
  const [inDir, outDir] = process.argv.slice(2);
  fs.mkdirSync(outDir, { recursive: true });
  const index = {};
  for (const f of fs.readdirSync(inDir).filter((x) => x.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(inDir, f), 'utf8');
    const rows = parseRows(flight(html));
    const imports = {};
    for (const [id, r] of Object.entries(rows)) if (r.t === 'import') imports[id] = r.v;
    const resolve = (v, depth = 0) => {
      if (depth > 40) return v;
      if (typeof v === 'string') {
        if (/^\$[0-9a-f]+$/.test(v) && rows[v.slice(1)]) {
          const r = rows[v.slice(1)];
          return r.t === 'json' ? resolve(r.v, depth + 1) : r.t === 'text' ? r.v : v;
        }
        const pm = /^\$([0-9a-f]+):(.+)$/.exec(v);
        if (pm && rows[pm[1]] && rows[pm[1]].t === 'json') {
          // path reference into another row: "$79:props:children:0:..."
          let cur = rows[pm[1]].v;
          for (const k of pm[2].split(':')) {
            if (cur == null) break;
            if (Array.isArray(cur) && cur[0] === '$' && k === 'props') { cur = cur[3]; continue; }
            cur = cur[k];
            if (typeof cur === 'string' && /^\$[0-9a-f]+$/.test(cur)) cur = resolve(cur, depth + 1);
          }
          if (cur !== undefined) return resolve(cur, depth + 1);
        }
        if (v.startsWith('$$')) return v.slice(1);
        return v;
      }
      if (Array.isArray(v)) return v.map((x) => resolve(x, depth + 1));
      if (v && typeof v === 'object') {
        const o = {};
        for (const k of Object.keys(v)) o[k] = resolve(v[k], depth + 1);
        return o;
      }
      return v;
    };
    const comps = [];
    const seen = new Set();
    const visit = (o) => {
      if (Array.isArray(o)) {
        if (o[0] === '$' && typeof o[1] === 'string' && o[1].startsWith('$L') && o[3]) {
          const ref = o[1].slice(2);
          const imp = imports[ref];
          const name = imp ? imp[2] || imp[imp.length - 1] : ref;
          if (WANT.has(name)) {
            const props = resolve(o[3]);
            const key = name + JSON.stringify(props).length;
            if (!seen.has(key)) {
              seen.add(key);
              // strip svg icon trees and art images (presentation only) but keep a flag
              const strip = (x) => {
                if (Array.isArray(x)) return x.map(strip);
                if (x && typeof x === 'object') {
                  const c = {};
                  for (const k of Object.keys(x)) {
                    if (k === 'icon') c.icon = '[svg]';
                    else if (k === 'node') c.node = { text: textOf(x.node).slice(0, 400), hrefs: hrefsOf(x.node) };
                    else if (k === 'children' && name !== 'default') continue;
                    else c[k] = strip(x[k]);
                  }
                  return c;
                }
                return x;
              };
              const clean = strip(props);
              if (name === 'default' && !(clean.columns && clean.rows)) return;
              comps.push({ component: name === 'default' ? 'CompareTable(default)' : name, chunk: imp ? imp[1] : null, props: clean });
            }
          }
        }
        o.forEach(visit);
      } else if (o && typeof o === 'object') for (const k in o) visit(o[k]);
    };
    for (const r of Object.values(rows)) if (r.t === 'json') visit(r.v);
    const page = f.replace(/\.html$/, '');
    fs.writeFileSync(path.join(outDir, page + '.json'), JSON.stringify(comps, null, 1));
    index[page] = comps.map((c) => c.component);
  }
  fs.writeFileSync(path.join(outDir, '_index.json'), JSON.stringify(index, null, 1));
  console.log(JSON.stringify(index));
}
main();
