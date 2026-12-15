// Generates the right-to-left override stylesheets from the LTR sources: assets/css/rtl/**. They are language independent: src/layout/layout.mjs
// loads them for EVERY registry language whose dir is "rtl" (ar, ur, fa, he today; src/config/langs.mjs), so a new RTL language needs no
// change here, only dir: 'rtl' in the registry (and font / bidi touches in assets/css/base.css and the hand-written assets/css/rtl.css).
//   RTL_TOOLS=<dir with node_modules/{rtlcss,postcss}>  node scripts/gen-rtl.mjs
//   (e.g. mkdir /tmp/rtl && cd /tmp/rtl && npm i rtlcss postcss)
// For every source rule, rtlcss mirrors a clone; only the declarations that changed are emitted, as an override scoped with
// :where([dir=rtl]) (zero extra specificity, so the cascade between rules is preserved) plus a reset of the physical property
// that moved (left:0 -> right:0;left:auto). Layout (src/layout/layout.mjs) loads, for dir=rtl pages only:
//   /assets/css/rtl/core.css   (base + components + consult + announce, in that order)
//   /assets/css/rtl/<same relative path as every page stylesheet>   (only when it exists)
//   /assets/css/rtl.css        (hand-written: fonts, icon flips, bidi, switcher; never generated)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const req = createRequire(join(process.env.RTL_TOOLS || ROOT, 'x.js'));
const postcss = req('postcss');
const rtlcss = req('rtlcss');

const CSS = join(ROOT, 'assets/css');
const OUT = join(CSS, 'rtl');
const CORE = ['base.css', 'components.css', 'consult.css', 'announce.css', 'editorial.css'];
const SKIP_DIR = new Set(['rtl']); // admin is mirrored too (assets/css/rtl/admin/admin.css, loaded by src/pages/admin/index.mjs for every rtl language)
const IGNORE_PROPS = new Set(['direction', 'unicode-bidi']); // never touch: numbers / code stay LTR
// cosmetic light-direction flips (gradients, shadows) are not worth the bytes; rotations are handled by hand in rtl.css
const HAS_URL = /url\(/;
const NOISE = (p, v) => /^(box-shadow|text-shadow|filter|backdrop-filter|-webkit-backdrop-filter)$/.test(p)
  || (/^background(-image)?$/.test(p) && !HAS_URL.test(v))
  || (/^(-webkit-)?mask(-image)?$/.test(p) && !HAS_URL.test(v))
  || (p === 'transform' && /rotate/.test(v) && !/translate|scale/.test(v));

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return SKIP_DIR.has(n) ? [] : walk(p);
    return n.endsWith('.css') ? [p] : [];
  });
}

// what to write for the physical property that disappears when a declaration is mirrored
const RESET = (p) => {
  if (/^(left|right)$/.test(p)) return 'auto';
  if (/^inset-/.test(p)) return null;
  if (/^(margin|padding)-(left|right)$/.test(p)) return '0';
  if (/^border-(left|right)$/.test(p)) return '0';
  if (/^border-(left|right)-(width)$/.test(p)) return '0';
  if (/^border-(left|right)-(style)$/.test(p)) return 'none';
  if (/^border-(left|right)-color$/.test(p)) return null;
  if (/^border-(top|bottom)-(left|right)-radius$/.test(p)) return '0';
  if (/^(scroll-margin|scroll-padding)-(left|right)$/.test(p)) return '0';
  return null;
};

const scope = (sel) => {
  sel = sel.trim();
  if (/^html(?![\w-])/.test(sel)) return sel.replace(/^html/, 'html:where([dir=rtl])');
  if (/^:root(?![\w-])/.test(sel)) return sel.replace(/^:root/, ':root:where([dir=rtl])');
  return ':where(html[dir=rtl]) ' + sel;
};

function diffRules(origRoot, flipRoot) {
  const out = [];
  const oNodes = origRoot.nodes || [], fNodes = flipRoot.nodes || [];
  for (let i = 0; i < oNodes.length; i++) {
    const o = oNodes[i], f = fNodes[i];
    if (!f || o.type !== f.type) continue;
    if (o.type === 'rule') {
      const od = o.nodes.filter((n) => n.type === 'decl'), fd = f.nodes.filter((n) => n.type === 'decl');
      const key = (d) => `${d.prop}\u0000${d.value}\u0000${d.important ? 1 : 0}`;
      const oSet = new Map(od.map((d) => [d.prop, d])), fSet = new Map(fd.map((d) => [d.prop, d]));
      const decls = [];
      for (const d of fd) {
        if (IGNORE_PROPS.has(d.prop.toLowerCase()) || NOISE(d.prop.toLowerCase(), d.value)) continue;
        const prev = oSet.get(d.prop);
        if (!prev || key(prev) !== key(d)) decls.push(`${d.prop}:${d.value}${d.important ? '!important' : ''}`);
      }
      for (const d of od) {
        if (IGNORE_PROPS.has(d.prop.toLowerCase())) continue;
        if (!fSet.has(d.prop)) {
          const v = RESET(d.prop.toLowerCase());
          if (v != null) decls.unshift(`${d.prop}:${v}${d.important ? '!important' : ''}`);
        }
      }
      if (decls.length) out.push(`${o.selectors.map(scope).join(',')}{${decls.join(';')}}`);
    } else if (o.type === 'atrule' && o.nodes) {
      if (/keyframes$/i.test(o.name)) {
        if (o.toString() !== f.toString() && /translate|left|right|margin|inset/.test(o.toString())) {
          const body = f.nodes.filter((n) => n.type === 'rule').map((r) => `${r.selector}{${r.nodes.filter((n) => n.type === 'decl').map((d) => `${d.prop}:${d.value}`).join(';')}}`).join('');
          out.push(`@${o.name} ${o.params}{${body}}`);
        }
      } else if (/^(media|supports|container|layer)$/i.test(o.name)) {
        const inner = diffRules(o, f);
        if (inner.length) out.push(`@${o.name} ${o.params}{${inner.join('\n')}}`);
      }
    }
  }
  return out;
}

function mirror(css) {
  const orig = postcss.parse(css);
  const flipped = postcss.parse(rtlcss.process(css, { autoRename: false, clean: false, processUrls: false, stringMap: [] }));
  return diffRules(orig, flipped).join('\n');
}

if (existsSync(OUT)) rmSync(OUT, { recursive: true });
let total = 0;
const write = (rel, text) => { if (!text.trim()) return; const f = join(OUT, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text + '\n'); total += text.length; console.log(rel, text.length); };

write('core.css', CORE.map((n) => mirror(readFileSync(join(CSS, n), 'utf8'))).filter(Boolean).join('\n'));
for (const f of walk(CSS)) {
  const rel = relative(CSS, f).replace(/\\/g, '/');
  if (CORE.includes(rel) || rel === 'fonts.css' || rel === 'tokens.css' || rel === 'rtl.css') continue;
  write(rel, mirror(readFileSync(f, 'utf8')));
}
console.log('total', total);
