// T1 static-page compiler: re-expresses the source's Tailwind utility class lists as named classes.
// For every element in a page's SSR <main>, the non-semantic utility tokens are replaced by ONE class
// (named from the element's role, shared by identical utility sets across pages) whose CSS is resolved
// from backcom.io's own compiled stylesheet (exact values, responsive/hover/group variants preserved).
// Semantic source classes (bc-*, bcf-*, is-*, group/peer markers, sr-only) are kept as-is.
//
// usage: node T1-twc.cjs            -> writes src/data/{lang}/static/<key>.json ({html}) and the generated
//                                      CSS region of assets/css/pages/home.css
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const RAW = path.join(ROOT, 'docs/research/T1-home-static/raw');
const CSS_OUT = path.join(ROOT, 'assets/css/pages/home.css');

const PAGES = {
  about: { vi: 'vi_about-us', en: 'en_about-us', sel: 'main' },
  brand: { vi: 'vi_brand-assets', en: 'en_brand-assets', sel: 'main' },
  contact: { vi: 'vi_contact-us', en: 'en_contact-us', sel: 'main' },
  partner: { vi: 'vi_partner', en: 'en_partner', sel: 'main' },
  community: { vi: 'vi_cong-dong', en: 'en_community', sel: 'main' },
  signup: { vi: 'vi_dang-ky-hoan-phi', en: 'en_rebate-signup', sel: 'main' },
  signupOk: { vi: 'vi_dang-ky-hoan-phi-giao-dich-thanh-cong', en: 'en_rebate-signup-success', sel: 'main' },
  referral: { vi: 'vi_chuong-trinh-gioi-thieu', en: 'en_refer-a-friend', sel: 'main' },
  vip: { vi: 'vi_vip', en: 'en_vip', sel: 'main' },
  copy: { vi: 'vi_copy-trading', en: 'en_copy-trading', sel: 'main' },
  mediakit: { vi: 'vi_media-kit', en: 'en_media-kit', sel: 'main' },
  cryptocodes: { en: 'en_ma-gioi-thieu-backcom-crypto', sel: 'main' }, // added by QA-1 (EN-only landing page)
};
const KEEP = /^(bc-|bcf|is-|has-|tl-|group$|peer$|group\/|peer\/|sr-only$|not-sr-only$)/;

// ---------------- CSS parsing ----------------
const CSS_FILES = ['3q11agw91vi-c.css', '0rjem1kb63n_z.css', '074grb1oqoo5f.css', '07aqjvzv9bnlh.css', '0gk8hazglq6in.css', '3xzj9d3ms8dq6.css'];
let order = 0;
function parse(s, wrappers, out) {
  let i = 0;
  while (i < s.length) {
    const ob = s.indexOf('{', i); if (ob < 0) break;
    const semi = s.indexOf(';', i);
    if (semi >= 0 && semi < ob && /^\s*@(import|charset|layer [^{]*$)/.test(s.slice(i, semi))) { i = semi + 1; continue; }
    const sel = s.slice(i, ob).trim();
    let d = 1, j = ob + 1;
    while (j < s.length && d) { if (s[j] === '{') d++; else if (s[j] === '}') d--; j++; }
    const body = s.slice(ob + 1, j - 1);
    if (/^@(media|supports|container|layer)/.test(sel)) parse(body, sel.startsWith('@layer') ? wrappers : [...wrappers, sel], out);
    else if (sel.startsWith('@')) out.push({ at: true, sel, body, wrappers, order: order++ });
    else out.push({ sel, body, wrappers, order: order++ });
    i = j;
  }
  return out;
}
const rules = [];
for (const f of CSS_FILES) {
  const p = path.join(RAW, 'chunks', f);
  if (fs.existsSync(p)) parse(fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), [], rules);
}
const splitSel = (sel) => { const parts = []; let d = 0, cur = ''; for (const ch of sel) { if (ch === '(' || ch === '[') d++; if (ch === ')' || ch === ']') d--; if (ch === ',' && !d) { parts.push(cur); cur = ''; } else cur += ch; } parts.push(cur); return parts.map((x) => x.trim()); };
const unesc = (s) => s.replace(/\\(.)/g, '$1');
const index = new Map(); // class -> [{wrappers, part, body, order}]
for (const r of rules) {
  if (r.at) continue;
  for (const part of splitSel(r.sel)) {
    // selector must START with the utility class (or :where(.utility ...) for divide-*/space-*)
    const m = /^\.((?:\\.|[A-Za-z0-9_-])+)/.exec(part) || /^:where\(\.((?:\\.|[A-Za-z0-9_-])+)/.exec(part);
    if (!m) continue;
    const cls = unesc(m[1]);
    if (!index.has(cls)) index.set(cls, []);
    index.get(cls).push({ wrappers: r.wrappers, part, esc: m[0].replace(/^:where\(/, ''), body: r.body, order: r.order });
  }
}
const props = rules.filter((r) => r.at && r.sel.startsWith('@property'));
const keyframes = rules.filter((r) => r.at && r.sel.startsWith('@keyframes'));

// ---------------- naming ----------------
const names = new Map(); const counters = {};
function roleOf(tag, utils) {
  const u = ' ' + utils + ' ';
  if (/ bg-cta /.test(u) && /^(a|button)$/.test(tag)) return 'btn-cta';
  if (/^(a|button|label|summary)$/.test(tag)) return /rounded/.test(u) && /(border|bg-)/.test(u) ? 'btn' : 'link';
  if (/^h[1-6]$/.test(tag)) return tag;
  if (tag === 'img' || tag === 'picture') return 'img';
  if (tag === 'p') return 'text';
  if (/^(ul|ol|dl)$/.test(tag)) return /grid/.test(u) ? 'grid' : 'list';
  if (/^(li|dt|dd)$/.test(tag)) return /rounded/.test(u) && /border/.test(u) ? 'card' : 'item';
  if (tag === 'section') return 'sec';
  if (/^(input|select|textarea)$/.test(tag)) return 'field';
  if (tag === 'span' || tag === 'b' || tag === 'strong' || tag === 'em' || tag === 'small') return / rounded-full /.test(u) ? 'pill' : 'txt';
  if (/ absolute /.test(u) && / pointer-events-none /.test(u)) return 'deco';
  if (/rounded/.test(u) && /border/.test(u)) return 'card';
  if (/(^| )grid( |$)/.test(utils)) return 'grid';
  if (/(^| )flex( |$)/.test(utils)) return 'row';
  if (/max-w-\[1[0-9]{3}px\]|max-w-\[1280px\]/.test(u) && /mx-auto/.test(u)) return 'wrap';
  return 'box';
}
function nameFor(tag, utils) {
  const key = utils;
  if (names.has(key)) return names.get(key);
  const role = roleOf(tag, utils);
  counters[role] = (counters[role] || 0) + 1;
  const n = `st-${role}-${counters[role]}`;
  names.set(key, n);
  return n;
}

// ---------------- CSS generation ----------------
const missing = new Set();
function cssFor(name, utils) {
  const entries = [];
  for (const u of utils.split(/\s+/)) {
    const list = index.get(u);
    if (!list) { missing.add(u); continue; }
    for (const e of list) entries.push({ ...e, sel: e.part.replace(e.esc, '.' + name) });
  }
  entries.sort((a, b) => a.order - b.order);
  return entries;
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const allEntries = []; const usedSemantic = new Set();
  for (const [key, cfg] of Object.entries(PAGES)) {
    for (const lang of ['vi', 'en']) {
      const file = path.join(RAW, `${cfg[lang]}.main.html`);
      if (!fs.existsSync(file)) continue;
      await page.setContent(`<!doctype html><html><body>${fs.readFileSync(file, 'utf8')}</body></html>`, { waitUntil: 'domcontentloaded' });
      const els = await page.evaluate((keepSrc) => {
        const keep = new RegExp(keepSrc); const out = [];
        const root = document.querySelector('main');
        let i = 0;
        root.querySelectorAll('[class]').forEach((n) => {
          if (n.closest('svg') && n.tagName.toLowerCase() !== 'svg') { // svg internals: keep only semantic tokens
            const k = n.getAttribute('class').split(/\s+/).filter((x) => x && keep.test(x));
            if (k.length) n.setAttribute('class', k.join(' ')); else n.removeAttribute('class');
            return;
          }
          const toks = (n.getAttribute('class') || '').split(/\s+/).filter(Boolean);
          const sem = toks.filter((x) => keep.test(x)); const util = toks.filter((x) => !keep.test(x));
          n.setAttribute('data-twc', String(i));
          out.push({ i, tag: n.tagName.toLowerCase(), sem, util: util.join(' ') }); i++;
        });
        return out;
      }, KEEP.source);
      const map = {};
      for (const e of els) {
        e.sem.forEach((s) => usedSemantic.add(s));
        if (!e.util) { map[e.i] = e.sem.join(' '); continue; }
        const nm = nameFor(e.tag, e.util);
        map[e.i] = [nm, ...e.sem].join(' ');
      }
      const html = await page.evaluate((m) => {
        document.querySelectorAll('[data-twc]').forEach((n) => { const v = m[n.getAttribute('data-twc')]; n.removeAttribute('data-twc'); if (v) n.setAttribute('class', v); else n.removeAttribute('class'); });
        document.querySelectorAll('[style=""]').forEach((n) => n.removeAttribute('style'));
        return document.querySelector('main').innerHTML;
      }, map);
      const out = path.join(ROOT, 'src/data', lang, 'static', `${key}.json`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, JSON.stringify({ html }, null, 0));
      console.log('page', key, lang, html.length);
    }
  }
  await browser.close();

  // emit CSS for every generated class
  for (const [utils, name] of names) allEntries.push(...cssFor(name, utils));
  allEntries.sort((a, b) => a.order - b.order);
  // group identical source rules (same order index + same rewritten pattern) into one selector list
  const grouped = []; const byKey = new Map();
  for (const e of allEntries) {
    const pat = e.part.replace(e.esc, '§');
    const k = e.order + '|' + pat;
    if (byKey.has(k)) byKey.get(k).sels.push(e.sel);
    else { const g = { ...e, sels: [e.sel] }; byKey.set(k, g); grouped.push(g); }
  }
  allEntries.length = 0; grouped.forEach((g) => allEntries.push({ ...g, sel: [...new Set(g.sels)].join(',') }));
  const lines = [];
  let prevKey = null;
  for (const e of allEntries) {
    const k = e.wrappers.join('|');
    const rule = `${e.sel}{${e.body}}`;
    if (k !== prevKey) { if (prevKey !== null && prevKey !== '') lines.push('}'.repeat(prevKey.split('|').length)); if (k) lines.push(e.wrappers.map((w) => w + '{').join('')); prevKey = k; }
    lines.push(rule);
  }
  if (prevKey) lines.push('}'.repeat(prevKey.split('|').length));
  // @property defaults for --tw-* internals used by generated utilities, plus keyframes they reference
  const used = lines.join('\n');
  const propsUsed = props.filter((p) => used.includes(p.sel.split(/\s+/)[1])).map((p) => `${p.sel}{${p.body}}`);
  const kfUsed = keyframes.filter((k) => new RegExp(`\\b${k.sel.split(/\s+/)[1]}\\b`).test(used.replace(/@keyframes[^{]*/g, ''))).map((k) => `${k.sel}{${k.body}}`);
  const gen = `/* @twc-start — GENERATED by devtools/T1-twc.cjs from backcom.io's compiled CSS. Do not edit by hand. */\n${propsUsed.join('\n')}\n.st-gen :where(h1){letter-spacing:-.015em}\n${lines.join('\n')}\n${kfUsed.join('\n')}\n/* @twc-end */`;
  let css = fs.readFileSync(CSS_OUT, 'utf8');
  if (css.includes('/* @twc-start')) css = css.replace(/\/\* @twc-start[\s\S]*?@twc-end \*\//, gen);
  else css += '\n\n' + gen + '\n';
  fs.writeFileSync(CSS_OUT, css);
  console.log('classes', names.size, 'css bytes', gen.length, 'missing utilities', [...missing].join(' '));
  fs.writeFileSync(path.join(RAW, 'twc-semantic-used.txt'), [...usedSemantic].sort().join('\n'));
})();
