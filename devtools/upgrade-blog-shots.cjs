// upgrade-blog-shots: before/after screenshots of the blog area for the "refine, don't redesign" upgrade
// (docs/brand/UPGRADE-GUIDE.md). usage (from devtools/): node upgrade-blog-shots.cjs <before|after> [filter]
// Serve dist first: node scripts/serve.mjs 4394. Output: docs/research/upgrade/blog/<phase>/<page>-<w>-<theme>.png
// Full pages are capped at MAXH px (articles run 15k+ px); detail crops (table, FAQ, checker, TOC, author box, callout,
// code, figure) are captured separately as <page>-<detail>-<w>-<theme>.png so typography can be compared up close.
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:4394';
const phase = process.argv[2] || 'before';
const filter = process.argv[3] || '';
const OUT = path.join(__dirname, '..', 'docs/research/upgrade/blog', phase);
fs.mkdirSync(OUT, { recursive: true });
const MAXH = 7000;
const PAGES = [
  ['index', 'vi/blog'], ['index-en', 'en/blog'],
  ['category', 'vi/blog/kien-thuc'], ['author', 'vi/author/mrdat'],
  ['post-tables', 'vi/phi-giao-dich-xm-chi-tiet'],
  ['post-checker', 'vi/phi-giao-dich-exness'],
  ['post-code', 'vi/ic-markets-bi-chan-truy-cap-dns-chrome'],
  ['post-callouts', 'vi/cach-tinh-margin-margin-la-gi'],
];
const DETAILS = {
  'post-tables': [['table', '#bc-article .bct-tw'], ['faq', '#bc-article .bcbf'], ['quote', '#bc-article blockquote'], ['head', '.bcp-head'], ['toc', '.bcp-toc'], ['abox', '.bcp-abox']],
  'post-checker': [['checker', '#bc-article .bcp-ck'], ['note', '#bc-article p.backcom-note-block'], ['cta', '#bc-article .bcp-cta']],
  'post-code': [['code', '#bc-article p:has(code)'], ['figure', '#bc-article figure:has(figcaption)']],
  'post-callouts': [['quote', '#bc-article blockquote'], ['h2', '#bc-article h2'], ['related', '.bcp-rel']],
};
(async () => {
  const b = await chromium.launch();
  for (const [name, p] of PAGES) {
    if (filter && !name.includes(filter)) continue;
    const combos = name.endsWith('-en') ? [[1440, 'dark'], [390, 'light']] : [[1440, 'dark'], [1440, 'light'], [390, 'dark'], [390, 'light']];
    for (const [w, theme] of combos) {
      const ctx = await b.newContext({ viewport: { width: w, height: 900 }, timezoneId: 'Asia/Ho_Chi_Minh', reducedMotion: 'reduce', deviceScaleFactor: 1 });
      await ctx.route('**/*', (r) => {
        const u = new URL(r.request().url());
        if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return r.continue();
        return r.abort();
      });
      await ctx.addInitScript((t) => { try { const n = Date.now(); localStorage.setItem('bc-theme', t); localStorage.setItem('bc_disc_v1', String(n)); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: n, analytics: false, marketing: false })); localStorage.setItem('bc_turbo_bar_until', String(n + 864e6)); } catch (e) {} }, theme);
      const pg = await ctx.newPage();
      try { await pg.goto(`${BASE}/${p}`, { waitUntil: 'networkidle', timeout: 30000 }); } catch (e) { console.log('slow', p); }
      await pg.evaluate(async () => { const H = Math.min(document.body.scrollHeight, 9000); for (let y = 0; y < H; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } window.scrollTo(0, 0); });
      await pg.waitForTimeout(600);
      const h = await pg.evaluate(() => document.documentElement.scrollHeight);
      const f = path.join(OUT, `${name}-${w}-${theme}.png`);
      await pg.screenshot({ path: f, fullPage: true, clip: { x: 0, y: 0, width: w, height: Math.min(h, MAXH) } });
      console.log(path.relative(process.cwd(), f));
      for (const [d, sel] of DETAILS[name] || []) {
        const el = await pg.$(sel);
        if (!el || !(await el.isVisible())) continue;
        await el.scrollIntoViewIfNeeded(); await pg.waitForTimeout(150);
        const bb = await el.boundingBox();
        if (!bb) continue;
        const pad = 16;
        const y = await pg.evaluate(() => window.scrollY);
        await pg.screenshot({ path: path.join(OUT, `${name}-${d}-${w}-${theme}.png`), fullPage: true, clip: { x: Math.max(0, bb.x - pad), y: Math.max(0, bb.y + y - pad), width: Math.min(w, bb.width + pad * 2), height: Math.min(1400, bb.height + pad * 2) } });
      }
      await ctx.close();
    }
  }
  await b.close();
})();
