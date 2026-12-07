// Final pass over the built site: the word "forex" becomes "CFD" wherever people read it (server/lib/no-forex.mjs).
// node scripts/brand/no-forex.mjs [dir=dist]   → prints files changed and readable occurrences left (expected 0).
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { cleanText, cleanJson, cleanHtml, cleanJs, HAS_WORD } from '../../server/lib/no-forex.mjs';

const dir = process.argv[2] || 'dist';
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const asJson = (s) => {
  let v;
  try { v = JSON.parse(s); } catch { return cleanText(s); }
  return JSON.stringify(cleanJson(v), null, /^[[{]\s*\n/.test(s) ? 2 : 0);
};
const asJsonLines = (s) => s.split('\n').map((line) =>
  line.trim() ? JSON.stringify(cleanJson(JSON.parse(line))) : line).join('\n');
const BY_EXT = { '.html': cleanHtml, '.svg': cleanHtml, '.xml': cleanHtml, '.json': asJson,
  '.jsonl': asJsonLines, '.webmanifest': asJson, '.js': cleanJs, '.mjs': cleanJs, '.md': cleanText, '.txt': cleanText };

let changed = 0, left = 0;
const where = [];
for (const file of walk(dir)) {
  const fn = BY_EXT[extname(file).toLowerCase()];
  if (!fn) continue;
  const before = readFileSync(file, 'utf8');
  if (!/forex/i.test(before)) continue;
  const after = fn(before);
  if (after !== before) { writeFileSync(file, after); changed++; }
  if (extname(file) === '.html') {
    const readable = after.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<[^>]*>/gi, ' ');
    if (HAS_WORD.test(readable)) { left++; where.push(file); }
  }
}
console.log(`no-forex: ${changed} files rewritten; pages with the word still readable: ${left}`);
for (const f of where.slice(0, 15)) console.log('  ' + f);
