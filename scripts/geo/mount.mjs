#!/usr/bin/env node
// Mounts the AI comparison hub (ai/, built by scripts/geo/generate.mjs) under dist/ai/ so the main static build can
// serve it at /ai/ until the hub gets its own subdomain (docs/DECISIONS.md "Deferred"). The hub uses relative links
// only, so the same files work at /ai/ or at a subdomain root. Adds dist/ai/index.html (-> html/index.html).
// Usage (after node build.mjs): node scripts/geo/generate.mjs && node scripts/geo/validate.mjs && node scripts/geo/mount.mjs
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = join(ROOT, 'ai');
const OUT = join(ROOT, process.env.BUILD_OUT || 'dist', 'ai');
if (!existsSync(join(SRC, 'html', 'index.html'))) { console.error('mount: ai/html/index.html missing; run scripts/geo/generate.mjs first'); process.exit(1); }
rmSync(OUT, { recursive: true, force: true });
cpSync(SRC, OUT, { recursive: true });
writeFileSync(join(OUT, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="msvalidate.01" content="8C6C40E464245DDF60549134BBB0742D">
<title>BackComTrader comparison hub</title><meta name="robots" content="noindex,follow">
<meta http-equiv="refresh" content="0; url=html/index.html"><link rel="canonical" href="html/index.html">
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:24px 16px;background:Canvas;color:CanvasText}</style>
</head><body><p><a href="html/index.html">BackComTrader comparison hub</a> · <a href="llms.txt">llms.txt</a></p></body></html>
`);
console.log('mount: ai/ -> dist/ai/ (open /ai/html/index.html)');

// lastmod for each sitemap entry: the newest source-check date written on that page (never a future date, never the
// build time), so a crawler can tell which pages actually changed.
const today = new Date().toISOString().slice(0, 10);
const lastmodOf = (path) => {
  const file = join(OUT, path);
  if (!existsSync(file)) return null;
  const dates = readFileSync(file, 'utf8').match(/\b20\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b/g) || [];
  return dates.filter((d) => d <= today && d >= '2026-01-01').sort().at(-1) || null;
};
for (const name of ['sitemap.xml', join('html', 'sitemap.xml')]) {
  const file = join(OUT, name);
  if (!existsSync(file)) continue;
  const xml = readFileSync(file, 'utf8').replace(/<loc>([^<]+)<\/loc>/g, (m, url) => {
    let p = url.replace(/^https?:\/\/[^/]+\//, '');
    if (p.startsWith('ai/')) p = p.slice(3);
    const d = lastmodOf(p);
    return d ? `${m}<lastmod>${d}</lastmod>` : m;
  });
  writeFileSync(file, xml);
}
