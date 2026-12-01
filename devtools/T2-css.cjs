// T2 CSS step: compiles every utility-class set used by the extracted broker pages into plain CSS
// (one generated class per original class string, rules copied from backcom.io's production CSS so values are exact),
// then appends backcom.io's own page-component CSS (bk2-/bk4-/bkh-/bk- rules, verbatim) and T2 hand fixes.
// Output: assets/css/pages/brokers.css     Usage (from devtools/): node T2-css.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const RES = path.join(ROOT, 'docs/research/T2-brokers-exchanges');
const JS = path.join(RES, 'js');
const OUT = path.join(ROOT, 'assets/css/pages/brokers.css');
const EXTRA = path.join(ROOT, 'src/pages/brokers/brokers-extra.css');

// Tailwind builds (utility lookup only, never shipped as-is)
const TW = ['3q11agw91vi-c.css', '33t7y5sp37wls.css'];
// backcom.io page-component stylesheets used by these pages (shipped verbatim, plain CSS on tokens)
const COMPONENT = ['1-3kksbfrs2e-.css', '0s2-5ojze550g.css', '2ek6jhta0u6-a.css', '35zm9i7s4no3c.css', '3kip7ih4t-6xv.css', '32nq3yg2t5ix5.css', '2ojd74hzl6o4r.css', '0gk8hazglq6in.css', '3xzj9d3ms8dq6.css'];

(async () => {
  const utils = JSON.parse(fs.readFileSync(path.join(RES, 'utilities.json'), 'utf8'));
  const extraUtils = fs.existsSync(path.join(RES, 'utilities-js.json')) ? JSON.parse(fs.readFileSync(path.join(RES, 'utilities-js.json'), 'utf8')) : {};
  Object.assign(utils, extraUtils);
  // utility sets the vanilla JS renders at runtime: every X('...') literal + the T2_EXTRA_CLASSES list in brokers.js
  const jsSrc = fs.readFileSync(path.join(ROOT, 'assets/js/pages/brokers.js'), 'utf8');
  const KEEPRE = /^(bk2-|bk4-|bkh-|bk-|bkc-|bct-|bc-|bcx-|bcx$|bk2$|bkh$|is-|group|peer|peek-rating|rv-|xp-|not-prose|prose)/;
  const hashFn = (str) => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };
  const jsSets = [...jsSrc.matchAll(/(?<![\w.])X\('([^']+)'\)/g)].map((m) => m[1]);
  const extraM = jsSrc.match(/T2_EXTRA_CLASSES = \[([\s\S]*?)\]/);
  if (extraM) for (const m of extraM[1].matchAll(/'([^']+)'/g)) jsSets.push(m[1]);
  for (const str of jsSets) { const u = str.split(/\s+/).filter((t) => t && !KEEPRE.test(t)); if (u.length) utils['x' + hashFn(u.join(' '))] = u.join(' '); }
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.setContent('<!doctype html><html><head></head><body></body></html>');
  const css = TW.map((f) => fs.readFileSync(path.join(JS, f), 'utf8'));
  // non-utility classes kept in the markup (bc-/bct-/bk-...) that T0's shared CSS does not define
  const t0 = ['base.css', 'components.css'].map((f) => { try { return fs.readFileSync(path.join(ROOT, 'assets/css', f), 'utf8'); } catch { return ''; } }).join(' ');
  const compCss = COMPONENT.map((f) => fs.readFileSync(path.join(JS, f), 'utf8')).join(' ');
  const bodyText = fs.readFileSync(path.join(ROOT, 'src/data/brokers.json'), 'utf8');
  const kept = new Set();
  for (const m of bodyText.matchAll(/class=\\"([^"\\]*)\\"/g)) for (const t of m[1].split(/\s+/)) if (/^(bct|bc|bk|bkh|bk2|bk4|bcx)(-|$)/.test(t)) kept.add(t);
  const defined = (t, txt) => new RegExp('\\.' + t + '(?![\\w-])').test(txt);
  const needKept = [...kept].filter((t) => !defined(t, t0) && !defined(t, compCss));
  const result = await p.evaluate(({ css, utils, needKept }) => {
    const keptRules = []; const needSet = new Set(needKept);
    // index rules: token -> [{order, wrap:[...], sel, decl}]
    const idx = new Map();
    let order = 0;
    const props = [];
    let propertiesLayer = '';
    let baseRules = [];
    const unesc = (s) => s.replace(/\\([0-9a-fA-F]{1,6})\s?/g, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/\\(.)/g, '$1');
    const tokRe = /\.((?:\\[0-9a-fA-F]{1,6}\s?|\\.|[\w-])+)/g;
    const walk = (rules, wrap, parentSel, layer, fileNo) => {
      for (const r of rules) {
        if (r instanceof CSSLayerBlockRule) {
          if (r.name === 'properties') { propertiesLayer = r.cssText; continue; }
          walk(r.cssRules, wrap, parentSel, r.name, fileNo); continue;
        }
        if (r instanceof CSSPropertyRule) { props.push(r.cssText); continue; }
        if (r instanceof CSSMediaRule) { walk(r.cssRules, wrap.concat('@media ' + r.conditionText), parentSel, layer, fileNo); continue; }
        if (r instanceof CSSSupportsRule) { walk(r.cssRules, wrap.concat('@supports ' + r.conditionText), parentSel, layer, fileNo); continue; }
        if (r instanceof CSSContainerRule) { walk(r.cssRules, wrap.concat('@container ' + r.containerQuery), parentSel, layer, fileNo); continue; }
        if (r instanceof CSSStyleRule) {
          let sel = r.selectorText;
          if (parentSel) sel = sel.includes('&') ? sel.replace(/&/g, parentSel) : parentSel + ' ' + sel;
          const decl = r.style.cssText;
          const o = order++;
          if (layer === 'base' && fileNo === 0 && decl) baseRules.push({ sel, decl, wrap });
          if (decl && fileNo === 0 && !['utilities', 'base', 'theme', 'properties'].includes(layer)) { for (const m of sel.matchAll(tokRe)) { if (needSet.has(unesc(m[1]))) { keptRules.push({ sel, decl, wrap }); break; } } }
          if (decl && layer === 'utilities') {
            const toks = new Set();
            for (const m of sel.matchAll(tokRe)) toks.add(unesc(m[1]));
            for (const t of toks) { if (!idx.has(t)) idx.set(t, []); idx.get(t).push({ order: o, wrap, sel, decl, fileNo }); }
          }
          if (r.cssRules && r.cssRules.length) walk(r.cssRules, wrap, sel, layer, fileNo);
        }
      }
    };
    css.forEach((text, i) => {
      const s = new CSSStyleSheet();
      s.replaceSync(text);
      walk(s.cssRules, [], '', '', i);
    });
    const missing = new Set();
    const out = [];
    for (const [cls, str] of Object.entries(utils)) {
      for (const u of str.split(' ')) {
        const recs = idx.get(u);
        if (!recs) { missing.add(u); continue; }
        // pick records from the first file that defines the utility
        const f0 = Math.min(...recs.map((r) => r.fileNo));
        const esc = '.' + CSS.escape(u);
        for (const r of recs.filter((r) => r.fileNo === f0)) {
          // replace the utility token (escaped form as it appears in selectorText) with the generated class
          const reTok = new RegExp('\\.' + CSS.escape(u).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w-]|\\\\)', 'g');
          let sel = r.sel.replace(reTok, '.' + cls);
          if (sel === r.sel) { // selectorText may use a different escape form; fall back to token scan
            sel = r.sel.replace(/\.((?:\\[0-9a-fA-F]{1,6}\s?|\\.|[\w-])+)/g, (m, t) => (unesc(t) === u ? '.' + cls : m));
          }
          out.push({ order: r.order + (f0 * 1e7), wrap: r.wrap, sel, decl: r.decl });
        }
      }
    }
    out.sort((a, b) => a.order - b.order);
    // serialize, merging consecutive rules with identical wrappers
    let s = '';
    for (const r of out) {
      let rule = `${r.sel}{${r.decl}}`;
      for (const w of [...r.wrap].reverse()) rule = `${w}{${rule}}`;
      s += rule + '\n';
    }
    const base = baseRules.filter((r) => !/^(html|:host|html,:host)/.test(r.sel)).map((r) => {
      const sel = r.sel.split(',').map((x) => `:where(.t2-page) ${x.trim()}`).join(',');
      let rule = `${sel}{${r.decl}}`;
      for (const w of [...r.wrap].reverse()) rule = `${w}{${rule}}`;
      return rule;
    }).join('\n');
    const kept = keptRules.map((r) => { let rule = `${r.sel}{${r.decl}}`; for (const w of [...r.wrap].reverse()) rule = `${w}{${rule}}`; return rule; }).join('\n');
    return { kept, s, missing: [...missing], props: [...new Set(props)].join('\n'), propertiesLayer, base };
  }, { css, utils, needKept });
  await b.close();
  const comp = COMPONENT.map((f) => `/* ---- backcom.io component CSS: ${f} (verbatim) ---- */\n` + fs.readFileSync(path.join(JS, f), 'utf8')).join('\n');
  const extra = fs.existsSync(EXTRA) ? fs.readFileSync(EXTRA, 'utf8') : '';
  const header = `/* T2-brokers-exchanges page CSS. GENERATED by devtools/T2-css.cjs — edit src/pages/brokers/brokers-extra.css for hand fixes.
   1) Tailwind runtime variables (@property + properties layer) and a preflight scoped to .t2-page
   2) one generated class per original backcom.io utility-class set (values copied from production CSS)
   3) backcom.io component CSS (bk2-/bk4-/bkh-/bk-), verbatim
   4) T2 hand fixes */\n`;
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, header + result.props + '\n' + result.propertiesLayer + '\n' + result.base + '\n/* ---- backcom.io shared component rules not in T0 CSS ---- */\n' + result.kept + '\n/* ---- utility sets ---- */\n' + result.s + comp + '\n/* ---- T2 hand fixes ---- */\n' + extra);
  console.log('kept classes needing rules:', needKept.length, needKept.join(' ').slice(0,800));
  console.log('wrote', OUT, fs.statSync(OUT).size, 'bytes; missing utilities:', result.missing.length, result.missing.slice(0, 60).join(' '));
})();
