#!/usr/bin/env node
// Mounts the AI comparison hub (ai/, built by scripts/geo/generate.mjs) under dist/ai/ so the main static build can
// serve it at /ai/ until the hub gets its own subdomain (docs/DECISIONS.md "Deferred"). The hub uses relative links
// only, so the same files work at /ai/ or at a subdomain root. Adds dist/ai/index.html (-> html/index.html).
// Usage (after node build.mjs): node scripts/geo/generate.mjs && node scripts/geo/validate.mjs && node scripts/geo/mount.mjs
import { cpSync, existsSync, rmSync, writeFileSync } from 'node:fs';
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
<title>BackComTrader comparison hub</title><meta name="robots" content="noindex,follow">
<meta http-equiv="refresh" content="0; url=html/index.html"><link rel="canonical" href="html/index.html">
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:24px 16px;background:Canvas;color:CanvasText}</style>
</head><body><p><a href="html/index.html">BackComTrader comparison hub</a> · <a href="llms.txt">llms.txt</a></p></body></html>
`);
console.log('mount: ai/ -> dist/ai/ (open /ai/html/index.html)');
