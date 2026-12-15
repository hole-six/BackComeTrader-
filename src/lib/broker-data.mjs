// Broker / exchange page data + the per-language text overlay (translated languages: the live ones of src/config/live-langs.mjs).
//
//   loadBrokerData(root)   = JSON.parse(src/data/brokers.json) for the build. vi / en are returned untouched (byte-identical output).
//                            For every translated language whose  src/data/<code>/brokers-ui.json  exists it also
//                              - adds   brokers[slug].i18n[code]  /  .hub[code]   (English copy with the translated leaves put in),
//                              - adds   pages['/<code>/...']   = a copy of every English page with lang = code (same path as English,
//                                the language prefix swapped), which the page loop of src/pages/brokers/index.mjs then builds,
//                              - exposes data.ov.page(p, url) : called by that loop AFTER the page body is fully composed, it puts the
//                                translated text into p.head / p.body / p.islands (so SEO, FAQ schema and the markup all agree).
//                            A language without that file gets no broker pages (the redirect stubs of src/lib/lang-pages.mjs take over).
//   Text that is missing from the language file stays English (never an error).
//
// Dictionary layout (flat "key": "text", built by scripts/i18n-export-brokers.mjs, checked by scripts/i18n-check-flat.mjs):
//   "<slug>:i18n.<path>"   one leaf of brokers[slug].i18n.en   e.g. "exness:i18n.faq[2].a"  (HTML allowed in answers / steps)
//   "<slug>:hub.<path>"    one leaf of brokers[slug].hub.en     e.g. "xm:hub.gold.tier"
//   "t:<hash>"             one piece of page text of the BUILT English pages (paragraph / heading / list item / cell / button text,
//                          inline tags kept, plus alt / title / aria-label / placeholder values, page <title> + description and the
//                          wording strings of the interactive widgets). <hash> = keyOf(text); the key is stable for as long as the
//                          English text is. Texts that equal a "<slug>:..." value are not repeated (they reuse its translation).
// Structural leaves (urls, ids, codes, numbers, flags, enum keys) are never exported and never touched.
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { liveNewLangCodes } from '../config/live-langs.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const EN_FILE = 'src/data/en/brokers-ui.json';
export const VI_FILE = 'src/data/vi/brokers-ui.json';
export const dictFile = (code) => `src/data/${code}/brokers-ui.json`;

// ---------- text classification ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const plain = (s) => String(s).replace(/<[^>]*>/g, ' ').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? ' ' : ENT[e.toLowerCase()] || ' ')).replace(/\s+/g, ' ').trim();
/** true when a string is data, not wording: numbers, money, units, codes, urls, emails, ids. */
export function isData(s) {
  const t = plain(s);
  if (!/\p{L}/u.test(t)) return true;
  if (/^(https?:\/\/|\/|mailto:|#)\S*$/.test(t) || /^[\w.+-]+@[\w.-]+$/.test(t)) return true;
  const w = t.replace(/[\d.,]+/g, ' ').replace(/(^|[^\p{L}])(?:lots?|pips?|USD|EUR|UTC|GMT|usd|x|k|m)(?![\p{L}])/gu, '$1 ');
  if (!/\p{L}{2,}/u.test(w)) return true;
  if (/^[A-Z0-9][A-Z0-9 _\/\-.+:&]*$/.test(t)) return true; // MT4, CySEC-like codes, XAUUSD
  if (/^[a-z]{1,4}\d+$/i.test(t)) return true; // bc1000
  return false;
}
/** stable key of one piece of page text */
export const keyOf = (text) => 't:' + createHash('sha1').update(String(text)).digest('hex').slice(0, 10);

// ---------- HTML scan: translatable pieces with source offsets ----------
const INLINE = new Set('a abbr b bdi bdo br cite code data del dfn em font i img ins kbd label mark q s samp small span strong sub sup svg time u var wbr'.split(' '));
const VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const ATTRS = ['alt', 'title', 'aria-label', 'placeholder'];
const TOK = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|<![^>]*>/g;

function parse(html) {
  const root = { tag: '#root', children: [], s: 0, e: html.length };
  const stack = [root];
  let last = 0, m;
  const text = (s, e) => { if (e > s) stack[stack.length - 1].children.push({ tag: '#text', s, e }); };
  TOK.lastIndex = 0;
  while ((m = TOK.exec(html))) {
    text(last, m.index);
    last = TOK.lastIndex;
    if (!m[2]) continue; // comment / doctype
    const tag = m[2].toLowerCase();
    if (m[1]) { // closing tag: pop to the matching open element (tolerates sloppy markup)
      for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === tag) { stack[i].e = last; stack.length = i; break; }
      continue;
    }
    const node = { tag, attrs: m[3], attrsAt: m.index + 1 + m[2].length, children: [], s: m.index, e: last };
    stack[stack.length - 1].children.push(node);
    if (tag === 'script' || tag === 'style' || tag === 'textarea') { // raw text element: skip to its end tag
      const end = html.toLowerCase().indexOf(`</${tag}`, last);
      const close = end < 0 ? html.length : html.indexOf('>', end) + 1;
      node.e = close; node.raw = true; TOK.lastIndex = last = close;
      continue;
    }
    if (tag === 'svg' && !/\/\s*$/.test(m[3])) { // opaque: balance nested <svg>
      const re = /<svg\b|<\/svg>/gi; re.lastIndex = last; let depth = 1, x;
      while (depth && (x = re.exec(html))) depth += x[0][1] === '/' ? -1 : 1;
      node.e = x ? re.lastIndex : html.length; node.raw = true; TOK.lastIndex = last = node.e;
      continue;
    }
    if (!VOID.has(tag) && !/\/\s*$/.test(m[3])) stack.push(node);
  }
  text(last, html.length);
  return root;
}
function markBlocks(n) { // n.block = element (not opaque) that is not inline or holds a non-inline element
  let b = false;
  for (const c of n.children || []) { if (c.tag !== '#text') { markBlocks(c); if (c.block || !INLINE.has(c.tag)) b = true; } }
  n.block = b;
}
const hasText = (html, n) => (n.tag === '#text' ? /\S/.test(html.slice(n.s, n.e).replace(/&nbsp;|&#160;/g, ' ')) : n.raw ? false : /\p{L}|\d/u.test(plain(html.slice(n.s, n.e))));

/** [{ kind: 'seg'|'attr', start, end, text }] for one HTML string. */
export function scanHtml(html) {
  const root = parse(html); markBlocks(root);
  const items = [];
  const attrItems = (n) => {
    if (!n.attrs) return;
    for (const m of n.attrs.matchAll(/([a-zA-Z_:][-\w:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      if (!ATTRS.includes(m[1].toLowerCase())) continue;
      const v = m[2] ?? m[3]; if (!v || isData(v)) continue;
      const start = n.attrsAt + m.index + m[0].indexOf(v, m[1].length + 1);
      items.push({ kind: 'attr', start, end: start + v.length, text: v });
    }
  };
  const run = (list) => { // list: consecutive inline siblings
    // sibling "cells" (every letter lives inside an element, none loose between them): one piece each, not one glued piece
    if (list.filter((n) => n.tag !== '#text').length > 1 && !list.some((n) => n.tag === '#text' && /\p{L}/u.test(plain(html.slice(n.s, n.e))))) { for (const n of list) { if (n.tag === '#text' || !hasText(html, n)) { elOutside(n); continue; } run([n]); } return; }
    let a = 0, b = list.length;
    for (;;) {
      while (a < b && !hasText(html, list[a])) { elOutside(list[a]); a++; }
      while (b > a && !hasText(html, list[b - 1])) { elOutside(list[b - 1]); b--; }
      if (b - a === 1 && list[a].tag !== '#text' && !list[a].raw && list[a].children) { // one wrapper: look inside it
        elOutside(list[a], true); run(list[a].children); return;
      }
      break;
    }
    if (a >= b) return;
    let start = list[a].s, end = list[b - 1].e;
    const sl = html.slice(start, end); start += sl.length - sl.trimStart().length; end -= sl.length - sl.trimEnd().length;
    const text = html.slice(start, end);
    if (!isData(text)) items.push({ kind: 'seg', start, end, text });
  };
  const elOutside = (n, wrapperOnly) => { if (n.tag !== '#text' && !n.raw) { attrItems(n); if (!wrapperOnly) for (const c of n.children || []) elOutside(c); } };
  const walk = (n) => {
    let cur = [];
    const flush = () => { if (cur.length) run(cur); cur = []; };
    for (const c of n.children) {
      if (c.raw || c.tag === 'script') { flush(); continue; }
      if (c.tag === '#text' || (INLINE.has(c.tag) && !c.block)) cur.push(c);
      else { flush(); attrItems(c); walk(c); }
    }
    flush();
  };
  walk(root);
  return items.sort((x, y) => x.start - y.start);
}
/** replace pieces of html: `tx(text)` returns the translation or undefined */
export function translateHtml(html, tx) {
  const items = scanHtml(html);
  let out = '', pos = 0;
  for (const it of items) {
    const r = tx(it.text);
    if (typeof r !== 'string' || r === it.text) continue;
    out += html.slice(pos, it.start) + r; pos = it.end;
  }
  return out + html.slice(pos);
}

// ---------- structured data (brokers[slug].i18n / .hub, page islands) ----------
const I18N_SKIP = /^(logo|signup|code|url|links\[\]|lic\[\]\.(code|flag)|licenses\[\]\.(code|number|flag)|accounts\[\]\.(art|rebate)|rates\.rows\[\]\[\]|rebates\.(kind|unit|defaultTier|defaultSymbol|tiers\[\]\.key|rows\[\]\.symbol))$/;
const HUB_SKIP = /^(slug|logo|go(N)?\..*|tierKey|goldN?\.tierKey|cadence|(ex|bc)\.cadence|updatedAt|lic\[\]|guide|ib|cats\[\]\.key)$/;
const ISL_SKIP = /^$/; // widget wording is selected by ISL_ONLY; urls / ids / enum keys never match it
const norm = (path) => path.replace(/\[\d+\]/g, '[]').replace(/^\./, '');

/** visit every translatable string leaf: fn(path, value) -> replacement string or undefined. Returns a deep copy. */
function mapLeaves(node, skip, only, fn, path = '', raw = '') {
  if (typeof node === 'string') {
    const np = norm(path);
    if (skip.test(np) || (only && !only.test(np)) || isData(node) || /^\$\d+:/.test(node)) return node;
    const r = fn(raw, node);
    return typeof r === 'string' ? r : node;
  }
  if (Array.isArray(node)) return node.map((v, i) => mapLeaves(v, skip, only, fn, `${path}[${i}]`, `${raw}[${i}]`));
  if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, mapLeaves(v, skip, only, fn, `${path}.${k}`, `${raw}.${k}`)]));
  return node;
}
const dot = (p) => p.replace(/^\./, '');
export const mapI18n = (obj, fn) => mapLeaves(obj, I18N_SKIP, null, (p, v) => fn(dot(p), v));
export const mapHub = (obj, fn) => mapLeaves(obj, HUB_SKIP, null, (p, v) => fn(dot(p), v));
/** widget wording inside page islands: the `t` / `s` string tables and label-like leaves */
const ISL_ONLY = /(^|\.)(t|s)\.|(\.|^)(label|ariaLabel|tier|pay|payT|type|hq)$/;
export const mapIslands = (obj, fn) => mapLeaves(obj, ISL_SKIP, ISL_ONLY, (p, v) => fn(dot(p), v));

// ---------- the language dictionaries ----------
/** English texts that a path key ("<slug>:i18n...") already covers: the value itself and, for HTML values, every piece inside it.
 * The exporter does not repeat these as "t:" keys; the overlay finds their translation through buildRev(). */
export function coverTexts(en) {
  const set = new Set();
  for (const [k, v] of Object.entries(en)) { if (k.startsWith('t:') || typeof v !== 'string') continue; set.add(v); if (/</.test(v)) for (const it of scanHtml(v)) set.add(it.text); }
  return set;
}
/** English text -> translated text, for every path key (and the pieces of its HTML when both sides split the same way). */
export function buildRev(en, tr) {
  const rev = new Map();
  for (const [k, v] of Object.entries(en)) {
    const t = tr[k]; if (k.startsWith('t:') || typeof v !== 'string' || typeof t !== 'string') continue;
    rev.set(v, t);
    if (/</.test(v)) { const a = scanHtml(v), b = scanHtml(t); if (a.length === b.length) a.forEach((x, i) => { if (!rev.has(x.text)) rev.set(x.text, b[i].text); }); }
  }
  return rev;
}
function readDict(root, code) {
  const f = join(root, dictFile(code));
  if (!existsSync(f)) return null;
  const d = JSON.parse(readFileSync(f, 'utf8'));
  return d && typeof d === 'object' ? d : null;
}
const relink = (html, code) => html.replace(/(\b(?:href|action|data-href|data-url|data-base)=["'])\/en(?=[\/"'#?])/g, `$1/${code}`);
const relinkStr = (v, code) => (typeof v === 'string' && /^\/en(?=[\/#?]|$)/.test(v) ? `/${code}${v.slice(3)}` : v);
function relinkTree(v, code) {
  if (typeof v === 'string') return relinkStr(v, code);
  if (Array.isArray(v)) return v.map((x) => relinkTree(x, code));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, relinkTree(x, code)]));
  return v;
}

let CAPTURE = null; // build-time export mode: scripts/i18n-export-brokers.mjs sets BC_BROKERS_EXPORT=<file>
if (process.env.BC_BROKERS_EXPORT) {
  CAPTURE = {};
  process.on('exit', () => { try { writeFileSync(process.env.BC_BROKERS_EXPORT, JSON.stringify(CAPTURE)); } catch { /* export only */ } });
}

export function loadBrokerData(root = ROOT) {
  const data = JSON.parse(readFileSync(join(root, 'src/data/brokers.json'), 'utf8'));
  const codes = liveNewLangCodes(root).filter((c) => existsSync(join(root, dictFile(c)))); // a language that is not live is ignored
  const langs = {}, revs = {};
  const en = existsSync(join(root, EN_FILE)) ? JSON.parse(readFileSync(join(root, EN_FILE), 'utf8')) : null;
  for (const code of codes) {
    const d = readDict(root, code); if (!d) continue;
    langs[code] = d;
    revs[code] = en ? buildRev(en, d) : new Map();
    for (const [slug, b] of Object.entries(data.brokers)) {
      b.i18n[code] = mapI18n(b.i18n.en, (path, v) => d[`${slug}:i18n.${path}`]);
      if (b.hub && b.hub.en) b.hub[code] = mapHub(b.hub.en, (path, v) => d[`${slug}:hub.${path}`]);
    }
  }
  const added = {};
  for (const [url, p] of Object.entries(data.pages)) {
    if (p.lang !== 'en') continue;
    for (const code of Object.keys(langs)) added[`/${code}${url.slice(3)}`] = { ...p, lang: code, head: { ...p.head }, islands: p.islands ? structuredClone(p.islands) : p.islands };
  }
  Object.assign(data.pages, added);
  Object.defineProperty(data, 'ov', {
    enumerable: false,
    value: {
      /** translate one built page in place (call after the page body is composed); a no-op for vi / en. */
      page(p, url) {
        if (CAPTURE && (p.lang === 'en' || p.lang === 'vi')) CAPTURE[url] = { head: { title: p.head.title, description: p.head.description }, body: p.body, islands: p.islands || null };
        const d = langs[p.lang]; if (!d) return;
        const code = p.lang;
        const rev = revs[code], tx = (text) => d[keyOf(text)] ?? rev.get(text);
        p.head = { ...p.head, title: tx(p.head.title) ?? p.head.title, description: tx(p.head.description) ?? p.head.description };
        p.body = relink(translateHtml(p.body, tx), code);
        if (p.islands) {
          p.islands = relinkTree(mapIslands(p.islands, (path, v) => tx(v)), code);
          (function loc(o) { if (Array.isArray(o)) o.forEach(loc); else if (o && typeof o === 'object') { if (o.locale === 'en') o.locale = code; for (const v of Object.values(o)) loc(v); } })(p.islands);
        }
      },
    },
  });
  return data;
}
