// Probe static pages for card-like surfaces, eyebrows, sections and tables (upgrade-static helper).
// Usage (from devtools/): node upgrade-static-probe.cjs [--base=http://localhost:4395] [--theme=dark] [--w=1440]
'use strict';
const { chromium } = require('playwright');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', 'http://localhost:4395');
const W = +arg('w', '1440');
const PAGES = (arg('pages', '') || '/vi/about-us,/vi/contact-us,/vi/partner,/vi/chuong-trinh-gioi-thieu,/vi/vip,/vi/dang-ky-hoan-phi,/vi/dang-ky-hoan-phi-giao-dich-thanh-cong,/vi/cong-dong,/vi/copy-trading,/vi/brand-assets,/vi/media-kit,/vi/forex,/vi/privacy-policy,/vi/canh-bao-rui-ro').split(',');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: 900 }, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { const n = Date.now(); localStorage.setItem('bc_disc_v1', String(n)); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: n, analytics: false, marketing: false })); });
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  const p = await ctx.newPage();
  for (const u of PAGES) {
    await p.goto(BASE + u, { waitUntil: 'load' });
    const r = await p.evaluate(() => {
      const main = document.querySelector('main'); const cards = {}; const secs = []; const eyebrows = []; const tables = []; const imgs = {};
      for (const e of main.querySelectorAll('*')) {
        const s = getComputedStyle(e); const rc = e.getBoundingClientRect();
        const cls = (e.getAttribute('class') || '').split(' ').filter(Boolean).slice(0, 3).join('.') || e.tagName.toLowerCase();
        if (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderTopLeftRadius) >= 10 && s.backgroundColor !== 'rgba(0, 0, 0, 0)' && rc.width > 140 && rc.height > 60) {
          const k = e.tagName.toLowerCase() + '.' + cls; cards[k] = cards[k] || { n: 0, w: Math.round(rc.width), h: Math.round(rc.height), r: s.borderTopLeftRadius, sh: s.boxShadow.slice(0, 60), bg: s.backgroundColor }; cards[k].n++;
        }
        if (e.tagName === 'SECTION' || (e.parentElement === main)) secs.push(`${e.tagName.toLowerCase()}.${cls} pt=${s.paddingTop} pb=${s.paddingBottom} mt=${s.marginTop}`);
        if (e.tagName === 'TABLE' || e.getAttribute('role') === 'table') tables.push(cls);
        if (e.tagName === 'IMG' && rc.width >= 40) { const src = e.getAttribute('src').split('/').pop(); imgs[src] = Math.round(rc.width); }
        if (e.tagName === 'SVG' && rc.width >= 36 && !e.closest('a.bc-cta')) { const k = 'svg@' + (e.parentElement.getAttribute('class') || '').split(' ')[0]; imgs[k] = Math.round(rc.width); }
      }
      for (const e of main.querySelectorAll('p,span,div')) { const t = e.textContent.trim(); const s = getComputedStyle(e); if (t.length > 2 && t.length < 40 && (s.textTransform === 'uppercase' || e.querySelector(':scope > .st-pill-1')) && parseFloat(s.fontSize) <= 14 && e.children.length <= 2) eyebrows.push(`${(e.getAttribute('class') || e.tagName)}: ${t}`); }
      return { cards, secs: secs.slice(0, 30), eyebrows: [...new Set(eyebrows)].slice(0, 12), tables, imgs };
    });
    console.log('\n=== ' + u); console.log(JSON.stringify(r, null, 0));
  }
  await b.close();
})();
