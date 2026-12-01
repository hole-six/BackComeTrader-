// Flatten CSS into top-level rules (keeping @media wrappers), filter by regex on selector. usage: node T0-cssrules.cjs <regex> files...
const fs = require('fs');
const [re, ...files] = process.argv.slice(2); const R = new RegExp(re);
function parse(css) { // returns list of {sel, body, wrap}
  const out = []; let i = 0;
  function block(wrap) {
    while (i < css.length) {
      if (css[i] === '}') { i++; return; }
      const s = i; while (i < css.length && css[i] !== '{' && css[i] !== '}' && css[i] !== ';') i++;
      if (css[i] === ';') { i++; continue; }
      if (css[i] === '}') { i++; return; }
      const sel = css.slice(s, i).trim(); i++;
      if (sel.startsWith('@media') || sel.startsWith('@supports') || sel.startsWith('@layer') || sel.startsWith('@container')) { block([...wrap, sel]); continue; }
      // read body with nesting
      let d = 1, b = i; while (i < css.length && d) { if (css[i] === '{') d++; else if (css[i] === '}') d--; i++; }
      out.push({ sel, body: css.slice(b, i - 1), wrap });
    }
  }
  block([]); return out;
}
for (const f of files) {
  const css = fs.readFileSync(f, 'utf8');
  for (const r of parse(css)) if (R.test(r.sel)) console.log((r.wrap.length ? r.wrap.join(' » ') + ' » ' : '') + r.sel + ' {' + r.body + '}');
}
