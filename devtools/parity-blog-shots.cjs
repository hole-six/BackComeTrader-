// Screenshots of the local blog pages for the manual (visual) part of the parity check. Compare with the source captures in
// docs/research/T5b-blog/shots/. Output: docs/research/rea/blog/local-shots/*.png (run from devtools/, server on BASE).
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:4325';
const OUT = path.join(__dirname, '..', 'docs/research/rea/blog/local-shots');
fs.mkdirSync(OUT, { recursive: true });
const SHOTS = [
  ['article-1440', '/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong', 1440, 0],
  ['article-1440-faq', '/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong', 1440, '.bcbf'],
  ['checker-vi-1440', '/vi/phi-giao-dich-exness', 1440, '[data-bc-blog="checker"]'],
  ['checker-en-locked-1440', '/en/exness-trading-fees', 1440, '[data-bc-blog="checker"]'],
  ['elementor-cta-1440', '/vi/cach-chuyen-ib-doi-tac-exness-de-nhan-hoan-phi', 1440, '.bcp-cta'],
  ['sidebar-1440', '/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong', 1440, 'aside.bcp-side'],
  ['legacy-styles-1440', '/vi/1011-whale-la-ai', 1440, '.bct-article ul'],
  ['article-390', '/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong', 390, 0],
  ['blog-1440', '/vi/blog', 1440, 0],
  ['blog-390-chips', '/vi/blog', 390, '.bcb-chips'],
  ['search-1440', '/vi/blog?q=hoan%20phi', 1440, '[data-result-line]'],
];
(async () => {
  const browser = await chromium.launch();
  for (const [name, url, w, target] of SHOTS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w > 600 ? 900 : 844 } });
    await ctx.route('**/*', (r) => (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(r.request().url()) ? r.continue() : r.abort()));
    await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('bc_riskbar_v1', '1'); } catch (e) { } });
    const p = await ctx.newPage();
    await p.goto(BASE + url, { waitUntil: 'load' });
    await p.waitForTimeout(700);
    if (typeof target === 'string') { await p.$eval(target, (e) => e.scrollIntoView({ block: 'start', behavior: 'instant' })); await p.evaluate(() => window.scrollBy(0, -110)); await p.waitForTimeout(400); }
    await p.screenshot({ path: path.join(OUT, `${name}.png`) });
    await ctx.close();
  }
  await browser.close();
  console.log('shots ->', OUT);
})();
