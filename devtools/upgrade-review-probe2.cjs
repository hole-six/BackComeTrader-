// Upgrade consistency review, probe 2: big figures (KPIs/stat numbers >= 22px) and which face renders them, plus
// section gaps (vertical distance between consecutive top-level sections in <main>). Usage (from devtools/):
// node upgrade-review-probe2.cjs [--base=http://localhost:4399] [--w=1440] [--t=dark] [--only=a,b]
const { chromium } = require('playwright');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', 'http://localhost:4399'); const W = Number(arg('w', '1440')); const T = arg('t', 'dark');
const ONLY = arg('only', '').split(',').filter(Boolean);
const PAGES = [['home', '/vi/'], ['broker-hub', '/vi/broker'], ['broker-exness', '/vi/broker/exness'], ['compare', '/vi/so-sanh-hoan-phi-cac-san'],
  ['bonus', '/vi/bonus'], ['turbo', '/vi/exness-turbo'], ['lamboea', '/vi/lamboea'], ['tools-hub', '/vi/tools'], ['lotsize', '/vi/tools/position-size-calculator'],
  ['blog', '/vi/blog'], ['post', '/vi/phi-giao-dich-xm-chi-tiet'], ['about', '/vi/about-us'], ['vip', '/vi/vip'], ['partner', '/vi/partner'], ['library', '/vi/library']];
(async () => {
  const b = await chromium.launch();
  for (const [name, url] of PAGES) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    const ctx = await b.newContext({ viewport: { width: W, height: 900 }, reducedMotion: 'reduce' });
    await ctx.addInitScript((t) => { try { localStorage.setItem('bc-theme', t); } catch {} }, T);
    const p = await ctx.newPage();
    await p.goto(BASE + url, { waitUntil: 'networkidle', timeout: 60000 });
    await p.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 800) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } });
    await p.waitForTimeout(1200);
    const r = await p.evaluate(() => {
      const out = {};
      for (const el of document.querySelectorAll('main *')) {
        if (el.children.length) continue;
        const t = el.textContent.trim();
        if (!/^[~≈+\-$]?\d[\d.,]*\s?(%|K\+?|M\+?|\+|\/lot|lot)?$/.test(t)) continue;
        const cs = getComputedStyle(el); const fs = parseFloat(cs.fontSize);
        if (fs < 22 || !el.offsetWidth) continue;
        const k = `${cs.fontFamily.split(',')[0].replace(/"/g, '')} ${cs.fontWeight} ${Math.round(fs)}px ${cs.color}`;
        (out[k] = out[k] || []).push(t);
      }
      const main = document.querySelector('main');
      const secs = main ? [...main.querySelectorAll('section')].filter((s) => s.offsetHeight > 120 && !s.parentElement.closest('section')) : [];
      const gaps = [];
      for (let i = 1; i < secs.length; i++) { const a = secs[i - 1].getBoundingClientRect(), c = secs[i].getBoundingClientRect(); gaps.push(Math.round(c.top - a.bottom)); }
      return { figs: out, gaps };
    });
    console.log(`\n=== ${name} (${W} ${T}) section gaps: ${r.gaps.join(' ')}`);
    for (const [k, v] of Object.entries(r.figs)) console.log(`  ${k}: ${v.slice(0, 5).join(' | ')}${v.length > 5 ? ` (+${v.length - 5})` : ''}`);
    await ctx.close();
  }
  await b.close();
})();
