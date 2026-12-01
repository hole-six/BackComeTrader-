// node T5b-metrics.cjs url width -> positions of key article elements
const { chromium } = require('playwright');
(async () => {
  const [url, w = '1440'] = process.argv.slice(2);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: +w, height: 900 } });
  await p.goto(url, { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(1500);
  for (let y = 0; y < 30000; y += 1500) { await p.evaluate(y => scrollTo(0, y), y); await p.waitForTimeout(40); }
  const r = await p.evaluate(() => {
    const q = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.top + scrollY), Math.round(r.height), Math.round(r.left), Math.round(r.width)]; };
    const art = document.querySelector('#bc-article');
    const hs = [...document.querySelectorAll('.bct-article h2')].slice(0, 6).map(h => Math.round(h.getBoundingClientRect().top + scrollY));
    const ps = getComputedStyle(document.querySelector('.bct-article p'));
    return { H: document.documentElement.scrollHeight, SW: document.documentElement.scrollWidth, h1: q('h1'), summary: q('#bc-article > div'), cover: q('figure[data-bc-zoom]'), body: q('[data-bc-blog-body]'), h2: hs, faq: q('.bcbf'), tcx: q('[data-bc-tcx]'), fb: q('#bc-feedback'), rel: q('#bc-related-title'), footer: q('footer'), p: [ps.fontSize, ps.lineHeight, ps.color, ps.marginBottom, ps.fontFamily.slice(0, 30)], h2s: (() => { const c = getComputedStyle(document.querySelector('.bct-article h2')); return [c.fontSize, c.lineHeight, c.letterSpacing, c.marginTop]; })() };
  });
  console.log(JSON.stringify(r)); await b.close();
})();
