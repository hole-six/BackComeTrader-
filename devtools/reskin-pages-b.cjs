#!/usr/bin/env node
/* reskin-pages-b: lime/mint -> BackComTrader gold token sweep for the page CSS of
   brokers, tools, blog, chart and library (task reskin-pages-B).
   Idempotent: run again after devtools/T2-css.cjs regenerates assets/css/pages/brokers.css.

     node devtools/reskin-pages-b.cjs [--dry]

   Rules (docs/brand/BRAND.md §3, docs/DECISIONS.md "token swap plus fix-up"):
   - lime #8dff08 (and its alpha variants, rgba(141,255,8,a)) -> var(--color-brand-lime) for fills/borders/glows,
     var(--color-accent) when used as text colour (deep gold #805B00 on light = AA).
   - mint #08ffb5 family -> var(--color-brand-mint) (pale gold) for fills, var(--color-nav) as text colour.
   - other lime/green-glow hues that are decoration -> gold tokens; dark ink on lime -> var(--color-cta-ink).
   - green-tinted neutrals (backcom's olive greys / surfaces) -> the matching warm-graphite neutral (hex, so a
     theme-invariant grey stays theme-invariant).
   - trading green (up) colours are not touched: they are price semantics.
   Only declaration values are rewritten (an id selector such as #bcc-range is never touched). */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DRY = process.argv.includes('--dry');

const FILES = [
  'assets/css/pages/brokers.css',
  'assets/css/pages/tools.css',
  'assets/css/pages/blog.css',
  'assets/css/pages/chart.css',
  'assets/css/pages/library.css',
  'assets/css/pages/library-reader.css',
  'src/pages/brokers/brokers-extra.css',
];

const TEXT_PROPS = /^(color|-webkit-text-fill-color|caret-color|fill|stroke|text-decoration|text-decoration-color|text-emphasis-color|outline|outline-color)$/;

function pct(a) { return Math.round((a / 255) * 1000) / 10; }
function tok(name, alpha) {
  if (alpha == null || alpha === 255) return `var(${name})`;
  if (alpha === 0) return `color-mix(in srgb,var(${name}) 0%,transparent)`;
  return `color-mix(in srgb,var(${name}) ${pct(alpha)}%,transparent)`;
}
function hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  let H = 0, S = 0; const L = (mx + mn) / 2;
  if (mx !== mn) {
    const d = mx - mn; S = L > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    H = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; H *= 60;
  }
  return [H, S * 100, L * 100];
}
function fromHsl(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return [f(0), f(8), f(4)];
}
const hex2 = (n) => n.toString(16).padStart(2, '0');
// v2 graphite neutrals: cool-neutral darks (#141416 ~ 240/5/8), warm-neutral lights (#CFCEC8 ~ 51/8/80)
function neutral(r, g, b) {
  const [, , L] = hsl(r, g, b);
  const [h, s] = L < 40 ? [240, 5] : L < 62 ? [240, 3] : [50, 8];
  const [R, G, B] = fromHsl(h, s, L);
  return '#' + hex2(R) + hex2(G) + hex2(B);
}

// explicit role map: base hex -> { fill, text } (token names or literal colours)
const LIME = { fill: '--color-brand-lime', text: '--color-accent' };
const LIME_LIGHT = { fill: '--color-brand-mint', text: '--color-accent' };
const MINT = { fill: '--color-brand-mint', text: '--color-nav' };
const INK_ON_LIME = { fill: '--color-cta-ink', text: '--color-cta-ink' };
const ROLE = {
  '8dff08': LIME,
  'a6ff45': LIME_LIGHT, 'b6ff5e': LIME_LIGHT, '6bff3a': LIME,
  '5ff550': LIME, '55e14e': LIME, '46c846': LIME, '3cb441': LIME, // decorative green glow behind #list-exchanges
  '08ffb5': MINT, '00ffb5': MINT, '08e6a0': MINT, '00e5a0': MINT, '08c88c': MINT,
  '071400': INK_ON_LIME, '0b1400': INK_ON_LIME, '0a1400': INK_ON_LIME, '0a0c06': INK_ON_LIME,
  '0a8f68': { lit: '#C99400' },  // dark mint (light-theme gradient end) -> gold-700
  '3a7d00': { lit: '#805B00' },  // dark lime (light-theme edge) -> gold-800
  '336d00': { fill: '--color-accent', text: '--color-accent' }, // v1 light accent literal
  '4f8f00': { fill: '--color-accent-edge', text: '--color-accent' },
  '6b8f1a': { lit: '#805B00' }, '4c6b00': { lit: '#805B00' },
  'e8ffd0': { lit: '#FFEFC2' },  // pale lime heading tint -> gold-100
  'cfe0b6': { lit: '#E6D9B0' },  // pale lime em tint -> pale gold
  'e6e7c4': { lit: '#EFE6C8' },
  '052b0e': INK_ON_LIME,         // deep green text on the lime/mint CTA gradient
  '090900': { lit: '#0B0B0C' }, '090b00': { lit: '#0B0B0C' },
  'fbfdf8': { lit: '#FBFBF9' },  // greenish white (light glass card) -> warm white
};

function isGreenNeutral(r, g, b) {
  const [H, S] = hsl(r, g, b);
  return H >= 60 && H <= 170 && S >= 2 && S < 40;
}

function convert(hexRaw, prop) {
  let h = hexRaw.slice(1).toLowerCase();
  if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
  if (h.length !== 6 && h.length !== 8) return null;
  const base = h.slice(0, 6), alpha = h.length === 8 ? parseInt(h.slice(6), 16) : null;
  const isText = TEXT_PROPS.test(prop || '');
  const role = ROLE[base];
  if (role) {
    if (role.lit) return role.lit + (alpha == null ? '' : hex2(alpha));
    return tok(isText ? role.text : role.fill, alpha);
  }
  const r = parseInt(base.slice(0, 2), 16), g = parseInt(base.slice(2, 4), 16), b = parseInt(base.slice(4, 6), 16);
  if (isGreenNeutral(r, g, b)) return neutral(r, g, b) + (alpha == null ? '' : hex2(alpha));
  return null;
}

function rgbConvert(m, r, g, b, a, prop) {
  r = +r; g = +g; b = +b;
  const base = hex2(r) + hex2(g) + hex2(b);
  const role = ROLE[base];
  const al = a == null ? null : Math.round(parseFloat(a) * 255);
  if (role && !role.lit) return tok(TEXT_PROPS.test(prop || '') ? role.text : role.fill, al);
  if (role && role.lit) return role.lit + (al == null ? '' : hex2(al));
  if (isGreenNeutral(r, g, b)) {
    const n = neutral(r, g, b);
    const R = parseInt(n.slice(1, 3), 16), G = parseInt(n.slice(3, 5), 16), B = parseInt(n.slice(5, 7), 16);
    return a == null ? `rgb(${R}, ${G}, ${B})` : `rgba(${R}, ${G}, ${B}, ${a})`;
  }
  return m;
}

// property name of the declaration containing index i, or null when i is in a selector / at-rule prelude
function propAt(s, i) {
  let j = i - 1, depth = 0;
  while (j >= 0) {
    const c = s[j];
    if (c === ')') depth++;
    else if (c === '(') { if (depth) depth--; }
    else if (!depth && (c === ';' || c === '{' || c === '}')) break;
    j--;
  }
  // structural char after the match: a selector is followed by '{'
  let k = i;
  depth = 0;
  while (k < s.length) {
    const c = s[k];
    if (c === '(') depth++;
    else if (c === ')') { if (depth) depth--; }
    else if (!depth && (c === ';' || c === '{' || c === '}')) break;
    k++;
  }
  if (s[k] === '{') return null;
  const decl = s.slice(j + 1, i);
  const colon = decl.indexOf(':');
  if (colon < 0) return null;
  return decl.slice(0, colon).trim().toLowerCase();
}

function stripComments(s) { return s.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length)); }

function sweep(src) {
  const masked = stripComments(src);
  let out = '', last = 0, n = 0;
  const re = /#[0-9a-fA-F]{3,8}(?![\w-])|rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([\d.]+)\s*)?\)/g;
  let m;
  while ((m = re.exec(masked))) {
    const i = m.index;
    // skip inside url(...) (data URIs are handled separately below)
    const before = masked.lastIndexOf('url(', i);
    if (before >= 0 && masked.indexOf(')', before) > i) continue;
    const prop = propAt(masked, i);
    if (prop == null) continue;
    let rep = null;
    if (m[0][0] === '#') rep = convert(m[0], prop);
    else { const r = rgbConvert(m[0], m[1], m[2], m[3], m[5], prop); if (r !== m[0]) rep = r; }
    if (!rep || rep === m[0]) continue;
    out += src.slice(last, i) + rep; last = i + m[0].length; n++;
  }
  out += src.slice(last);
  // data-URI SVG fills: lime disc / dark ink play icon
  out = out.replace(/%238dff08/gi, () => { n++; return '%23FFC72C'; }).replace(/%230a0c06/gi, () => { n++; return '%23121110'; });
  return { out, n };
}

let total = 0;
for (const rel of FILES) {
  const f = path.join(ROOT, rel);
  if (!fs.existsSync(f)) continue;
  const src = fs.readFileSync(f, 'utf8');
  const { out, n } = sweep(src);
  total += n;
  console.log(`${String(n).padStart(4)}  ${rel}`);
  if (!DRY && out !== src) fs.writeFileSync(f, out);
}
console.log(`${total} colour literals rewritten${DRY ? ' (dry run)' : ''}`);
module.exports = { sweep, convert };
