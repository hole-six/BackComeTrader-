// BackCom static site generator. Zero dependencies. Output: plain HTML/CSS/JS in dist/.
// Usage: node build.mjs            -> builds everything into dist/
//        node build.mjs --only=T4  -> builds only page modules whose filename/dir contains "T4"-mapped section (see ARCHITECTURE.md)
// Serve:  npx serve dist   (or any static server)
import { readdirSync, statSync, mkdirSync, writeFileSync, cpSync, rmSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const DIST = process.env.BUILD_OUT ? join(ROOT, process.env.BUILD_OUT) : join(ROOT, 'dist'); // BUILD_OUT=dist-release for an isolated release build
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.mjs') ? [p] : [];
  });
}

const { renderPage } = await import(pathToFileURL(join(ROOT, 'src/layout/layout.mjs')).href);
const ctx = { root: ROOT, renderPage, langs: ['vi', 'en'] };

if (!only) rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

const seen = new Map();
let pages = 0, failed = 0;
for (const file of walk(join(ROOT, 'src/pages'))) {
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  if (only && !rel.includes(only)) continue;
  try {
    const mod = await import(pathToFileURL(file).href);
    const list = (await mod.default(ctx)) || [];
    for (const { url, html } of list) {
      if (seen.has(url)) console.warn(`! duplicate route ${url} (${seen.get(url)} vs ${rel})`);
      seen.set(url, rel);
      const out = url.endsWith('.html') || url.endsWith('.xml') || url.endsWith('.txt') || url.endsWith('.json')
        ? join(DIST, url) : join(DIST, url, 'index.html');
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, html);
      pages++;
    }
  } catch (e) {
    failed++;
    console.error(`x ${rel}: ${e.stack || e}`);
  }
}

cpSync(join(ROOT, 'assets'), join(DIST, 'assets'), { recursive: true });
if (existsSync(join(ROOT, 'public'))) cpSync(join(ROOT, 'public'), DIST, { recursive: true });
console.log(`built ${pages} pages${failed ? `, ${failed} module(s) FAILED` : ''} -> dist/`);
if (failed) process.exitCode = 1;
