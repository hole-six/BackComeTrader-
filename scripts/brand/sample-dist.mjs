#!/usr/bin/env node
// sample-dist: list "BackComTrader" (or, with --generic, the bare word "Backcom") in the visible text, attributes and
// titles of the built pages, with context, and print a seeded random sample for review.
//   node scripts/brand/sample-dist.mjs [--generic] [--n=200] [--seed=7] [--out=file.tsv]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const N = +arg('n', 200), SEED = +arg('seed', 7), OUT = arg('out', '');
const GENERIC = process.argv.includes('--generic');
const RE = GENERIC ? /(?<![\w@./:#-])Back[cC]om(?![\w@/.-])/g : /BackComTrader/g;
const walk = (d) => { const out = []; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (!(d === path.join(ROOT, 'dist') && /^(ai|assets|brand|fonts)$/.test(e.name))) out.push(...walk(p)); } else if (e.name.endsWith('.html')) out.push(p); } return out; };
const dec = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const rows = [];
for (const f of walk(path.join(ROOT, 'dist'))) {
  const url = '/' + path.relative(path.join(ROOT, 'dist'), f).replace(/\\/g, '/').replace(/\/?index\.html$/, '');
  const html = fs.readFileSync(f, 'utf8');
  // visible-ish text: drop scripts/styles/svg, keep human-readable attributes and meta content as text
  const t = dec(html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*?\s(?:alt|title|aria-label|placeholder|content)="([^"]*)"[^>]*>/gi, (m, a) => ` [${a}] `)
    .replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
  for (let m; (m = RE.exec(t));) rows.push({ url, ctx: t.slice(Math.max(0, m.index - 70), m.index) + '«' + m[0] + '»' + t.slice(m.index + m[0].length, m.index + m[0].length + 50) });
}
// seeded shuffle (mulberry32)
let a = SEED >>> 0; const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const idx = rows.map((_, i) => i); for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
const sample = idx.slice(0, N).map((i) => rows[i]);
const pages = new Set(rows.map((r) => r.url)).size;
console.log(`${rows.length} occurrences of ${GENERIC ? 'bare "Backcom"' : '"BackComTrader"'} on ${pages} pages; sample of ${sample.length} (seed ${SEED}):`);
const lines = sample.map((r, i) => `${String(i + 1).padStart(3)}\t${r.url}\t${r.ctx}`);
if (OUT) fs.writeFileSync(OUT, lines.join('\n') + '\n'); else console.log(lines.join('\n'));
