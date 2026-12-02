// Upgrade consistency review: computed-style probe across key pages. Reports per page the depth stacks in use
// (box-shadows that carry the 1px inner highlight), card radii, eyebrow gold bars (::before 2px tall), table header
// and zebra styles, h2 size, and horizontal overflow. Usage (from devtools/): node upgrade-review-probe.cjs [--base=] [--t=dark] [--w=1440] [--only=]
const { chromium } = require('playwright');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', 'http://localhost:4399');
const T = arg('t', 'dark'); const W = Number(arg('w', '1440'));
const ONLY = arg('only', '').split(',').filter(Boolean);
const PAGES = [['home', '/vi/'], ['broker-hub', '/vi/broker'], ['broker-exness', '/vi/broker/exness'], ['compare', '/vi/so-sanh-hoan-phi-cac-san'],
  ['bonus', '/vi/bonus'], ['turbo', '/vi/exness-turbo'], ['lamboea', '/vi/lamboea'], ['tools-hub', '/vi/tools'], ['lotsize', '/vi/tools/position-size-calculator'],
  ['blog', '/vi/blog'], ['post', '/vi/phi-giao-dich-xm-chi-tiet'], ['about', '/vi/about-us'], ['vip', '/vi/vip'], ['privacy', '/vi/privacy-policy'],
  ['library', '/vi/library'], ['ai', '/ai/']];
(async () => {
  const b = await chromium.launch();
  for (const [name, url] of PAGES) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    const ctx = await b.newContext({ viewport: { width: W, height: 900 }, reducedMotion: 'reduce' });
    await ctx.addInitScript((t) => { try { localStorage.setItem('bc-theme', t); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now() })); } catch {} }, T);
    const p = await ctx.newPage();
    await p.goto(BASE + url, { waitUntil: 'networkidle', timeout: 60000 });
    const r = await p.evaluate(() => {
      const main = document.querySelector('main') || document.body;
      const cnt = (m, k) => { m[k] = (m[k] || 0) + 1; };
      const depth = {}, radii = {}, bars = {}, th = {}, zebra = {}, h2 = {}, hover = {};
      for (const el of main.querySelectorAll('*')) {
        const cs = getComputedStyle(el);
        if (cs.boxShadow.includes('inset') && cs.boxShadow.includes('0px 1px 0px') && el.offsetWidth > 120 && el.offsetHeight > 60) {
          const sh = cs.boxShadow.replace(/rgba?\([^)]*\)|oklab\([^)]*\)|color\([^)]*\)/g, (c) => c.replace(/\s+/g, ''));
          cnt(depth, sh.slice(0, 150)); cnt(radii, cs.borderTopLeftRadius);
        }
        const bf = getComputedStyle(el, '::before');
        if (bf.content !== 'none' && bf.height === '2px' && parseFloat(bf.width) >= 10 && parseFloat(bf.width) <= 44)
          cnt(bars, `${bf.width} ${bf.backgroundColor !== 'rgba(0, 0, 0, 0)' ? bf.backgroundColor : bf.backgroundImage.slice(0, 60)} | txt ${cs.color} ${cs.fontSize} ${cs.textTransform} ls${cs.letterSpacing}`);
        if (el.tagName === 'TH' && el.closest('thead')) cnt(th, `${cs.fontSize} ${cs.fontWeight} ${cs.textTransform} ${cs.color} bg:${cs.backgroundColor} pos:${cs.position}`);
        if (el.tagName === 'TR' && el.parentElement.tagName === 'TBODY' && el.matches(':nth-child(2)')) cnt(zebra, `${getComputedStyle(el).backgroundColor} | td:${getComputedStyle(el.cells[1] || el.cells[0] || el).backgroundColor}`);
        if (el.tagName === 'H2') cnt(h2, `${cs.fontSize} w${cs.fontWeight} ls${cs.letterSpacing}`);
      }
      return { depth, radii, bars, th, zebra, h2, hscroll: document.documentElement.scrollWidth - innerWidth };
    });
    console.log(`\n=== ${name} (${W} ${T})  hscroll=${r.hscroll}`);
    for (const k of ['radii', 'depth', 'bars', 'th', 'zebra', 'h2']) {
      const e = Object.entries(r[k]).sort((a, b) => b[1] - a[1]).slice(0, 6);
      if (e.length) console.log(` ${k}:`), e.forEach(([v, n]) => console.log(`   ${n}x ${v}`));
    }
    await ctx.close();
  }
  await b.close();
})();
