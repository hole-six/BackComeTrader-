// Extract CSS rules (keeping @media/@supports wrappers, and @keyframes) whose selector matches a regex.
// usage: node T1-cssgrep.cjs <regex> <out.css> css1 css2 ...
const fs = require('fs');
const [reS, out, ...files] = process.argv.slice(2);
const re = new RegExp(reS);
let css = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
css = css.replace(/\/\*[\s\S]*?\*\//g, '');
function parse(s) {
  const nodes = []; let i = 0;
  while (i < s.length) {
    const ob = s.indexOf('{', i); if (ob < 0) break;
    const sel = s.slice(i, ob).trim();
    let d = 1, j = ob + 1;
    while (j < s.length && d) { if (s[j] === '{') d++; else if (s[j] === '}') d--; j++; }
    const body = s.slice(ob + 1, j - 1);
    if (/^@(media|supports|layer|container)/.test(sel) || (sel.startsWith('@layer') && body.includes('{'))) nodes.push({ sel, kids: parse(body) });
    else nodes.push({ sel, body });
    i = j;
  }
  return nodes;
}
const kf = new Set();
function emit(nodes, wrap) {
  let o = '';
  for (const n of nodes) {
    if (n.kids) { const inner = emit(n.kids, n.sel); if (inner) o += n.sel.startsWith('@layer') ? inner : `${n.sel}{\n${inner}}\n`; }
    else if (n.sel.startsWith('@keyframes')) { if (re.test(n.sel)) o += `${n.sel}{${n.body}}\n`; }
    else if (re.test(n.sel)) { o += `${n.sel}{${n.body}}\n`; for (const m of n.body.matchAll(/animation[^;:]*:[^;]*?([a-z][a-z0-9-]+)/g)) kf.add(m[1]); }
  }
  return o;
}
const tree = parse(css);
let o = emit(tree);
// append referenced keyframes
for (const n of (function flat(ns) { return ns.flatMap((x) => x.kids ? flat(x.kids) : [x]); })(tree)) {
  if (n.sel.startsWith('@keyframes')) { const name = n.sel.split(/\s+/)[1]; if ([...kf].some((k) => k === name) || re.test(name)) o += `${n.sel}{${n.body}}\n`; }
}
fs.writeFileSync(out, o);
console.log(out, o.length);
