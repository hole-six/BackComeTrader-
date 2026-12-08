// Final pass over the built site: the word "forex" becomes "CFD" where people use the product (server/lib/no-forex.mjs).
// Owner, 2026-12-08: content written to be FOUND keeps the word, because people search for it: blog and library pages
// (only their site header and footer are rewritten), the comparison hub (ai/), llms*.txt, Markdown twins, JSONL data,
// sitemaps and feeds.
// node scripts/brand/no-forex.mjs [dir=dist]   → prints files changed and readable occurrences left (expected 0).
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, extname, relative, sep } from 'node:path';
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

const rel = (file) => relative(dir, file).split(sep).join('/');
const keptFile = (r) => r.startsWith('ai/') || /\.(md|jsonl)$/i.test(r) || /(^|\/)llms[^/]*\.txt$/i.test(r) || /(^|\/)[^/]*(sitemap|rss|feed|atom)[^/]*\.xml$/i.test(r)
  || (/^(?:(?:vi|en)\/)?(?:blog|library)\//.test(r) && !r.endsWith('.html'));
const CONTENT_PAGE = /<body class="[^"]*\bpage-(?:blog|library)\b/;
// on a content page only the site chrome follows the rule, so menus read the same everywhere
const chromeOnly = (html) => html
  .replace(/<header class="bc-header[\s\S]*?<\/header>/, (m) => cleanHtml(m))
  .replace(/<footer class="bc-footer[\s\S]*?<\/footer>/, (m) => cleanHtml(m));

let changed = 0, left = 0, kept = 0;
const where = [];
for (const file of walk(dir)) {
  const fn = BY_EXT[extname(file).toLowerCase()];
  if (!fn) continue;
  const before = readFileSync(file, 'utf8');
  if (!/forex/i.test(before)) continue;
  if (keptFile(rel(file))) { kept++; continue; }
  const content = extname(file) === '.html' && CONTENT_PAGE.test(before);
  const after = content ? chromeOnly(before) : fn(before);
  if (after !== before) { writeFileSync(file, after); changed++; }
  if (content) { kept++; continue; }
  if (extname(file) === '.html') {
    const readable = after.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<[^>]*>/gi, ' ');
    if (HAS_WORD.test(readable)) { left++; where.push(file); }
  }
}
console.log(`no-forex: ${changed} files rewritten; ${kept} content / GEO files keep the word; product pages with it still readable: ${left}`);
for (const f of where.slice(0, 15)) console.log('  ' + f);
