// T3: rewrite raw hex colours in assets/css/pages/promos.css into tokens / color-mix() / one page-palette block.
// Idempotent: lines inside the "T3 page palette" block are left alone.
const fs = require('fs');
const path = require('path');
const F = path.join(__dirname, '../assets/css/pages/promos.css');
let css = fs.readFileSync(F, 'utf8');

const TOKENS = { '8dff08': 'var(--color-brand-lime)', '08ffb5': 'var(--color-brand-mint)', ffffff: 'var(--color-white)', '000000': 'var(--color-black)', '151812': 'var(--color-ink)' };
// colours with no design token: page-scoped palette (ported verbatim from the source .ld block / lamboea gold chip)
const PALETTE = {
  f5c45e: '--pr-gold', fff3cb: '--pr-gold-hi', c8912b: '--pr-gold-lo', e7ebe4: '--pr-ld-txt', '8c948a': '--pr-ld-mut', '07190a': '--pr-ld-ink',
  '0a0b09': '--pr-ld-bg', d6ff9b: '--pr-ball-hi', '3c7f04': '--pr-ball-lo', cbd3c8: '--pr-ld-note', c3b183: '--pr-ld-tlbl', bdc5bb: '--pr-ld-lead',
  f7e7b4: '--pr-lux-1', d4af37: '--pr-lux-2', fff3c4: '--pr-lux-3', b8862b: '--pr-lux-4', f1d48a: '--pr-lux-5', e6c66a: '--pr-lux-ic',
  '8a7f63': '--pr-ld-serial', '6e766c': '--pr-ld-fine', '3a7d00': '--pr-spot-light',
};
const START = '/* T3 page palette (start)', END = '/* T3 page palette (end) */';
// strip a previous palette block so we can regenerate it
css = css.replace(new RegExp(START.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '[\\s\\S]*?' + END.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '\\n?'), '');

const used = new Set();
const expand = (h) => (h.length === 3 || h.length === 4 ? h.split('').map((c) => c + c).join('') : h).toLowerCase();
css = css.replace(/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b/g, (m, h, off) => {
  const full = expand(h);
  const rgb = full.slice(0, 6), a = full.length === 8 ? parseInt(full.slice(6), 16) / 255 : 1;
  if (a === 0) return 'transparent';
  let base = TOKENS[rgb];
  if (!base && PALETTE[rgb]) { used.add(rgb); base = `var(${PALETTE[rgb]})`; }
  if (!base) { console.warn('unmapped', m); return m; }
  if (a === 1) return base;
  return `color-mix(in srgb, ${base} ${Math.round(a * 1000) / 10}%, transparent)`;
});
const block = `${START}: colours that have no design token; everything else uses tokens.css) */\n.pr { ${[...used].sort().map((h) => `${PALETTE[h]}: #${h};`).join(' ')} }\n${END}\n`;
// insert after the first top comment
const i = css.indexOf('*/') + 2;
css = css.slice(0, i) + '\n' + block + css.slice(i);
fs.writeFileSync(F, css);
console.log('palette', [...used].length, 'remaining hex', (css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length);
