// "NO backcom.io anywhere" (docs/DECISIONS.md, owner 2026-12-02): final pass over every shipped text file in dist/.
// Runs after `node build.mjs`, the GEO post-build and the AI hub mount (see .github/workflows/deploy.yml), so pages, app
// and admin screens, Markdown twins, llms.txt, sitemaps, feeds, the AI hub and copied JS/CSS never name backcom.io.
// The rules live in src/config/brand.mjs scrubLegacy(). The generic word "Backcom" (a rebate) is untouched.
// Usage: node scripts/brand/scrub-dist.mjs [dist] [--check]   (--check: report only, write nothing)
// Prints the files changed and the residual count of "backcom.io" (case-insensitive) left in text files.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, extname, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { scrubLegacy } = await import(pathToFileURL(join(ROOT, 'src/config/brand.mjs')).href);
const DIST = join(ROOT, process.argv.slice(2).find((a) => !a.startsWith('--')) || 'dist');
const CHECK = process.argv.includes('--check');
const TEXT = new Set(['.html', '.htm', '.md', '.txt', '.xml', '.json', '.js', '.mjs', '.css', '.webmanifest', '.svg', '.rss', '.atom', '.csv']);
const RE = /backcom\.io/gi;

let files = 0, changed = 0, residual = 0;
const left = [];
function walk(d) {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!TEXT.has(extname(e.name).toLowerCase())) continue;
    files++;
    const s = readFileSync(p, 'utf8');
    if (!/backcom\.io/i.test(s)) continue;
    const rel = relative(DIST, p).split('\\').join('/');
    const lang = /^(vi)(\/|\.|$)/.test(rel) ? 'vi' : 'en';
    const out = scrubLegacy(s, lang);
    if (out !== s) { changed++; if (!CHECK) writeFileSync(p, out); }
    const n = (out.match(RE) || []).length;
    if (n) { residual += n; left.push(`${n}\t${rel}`); }
  }
}
walk(DIST);
console.log(`scrub-dist: ${files} text files, ${changed} ${CHECK ? 'would change' : 'changed'}, residual "backcom.io": ${residual}`);
if (left.length) console.log(left.slice(0, 40).join('\n') + (left.length > 40 ? `\n… ${left.length - 40} more files` : ''));
