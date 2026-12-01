// reskin-core: WCAG text-contrast scan of rendered pages (dark + light). Usage: node reskin-core-contrast.cjs <port> <path,...>
// Walks every visible text node's element, resolves the first opaque-ish background up the tree (gradients/images skipped:
// those elements are reported as "unknown bg"), and lists pairs under 4.5:1 (3:1 for >=24px or >=18.66px bold).
const { chromium } = require('playwright');
const port = process.argv[2] || '4331';
const paths = (process.argv[3] || '/styleguide').split(',');
(async () => {
  const b = await chromium.launch(); let fails = 0;
  for (const theme of ['dark', 'light']) {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await c.route('**/*', (r) => (/localhost/.test(r.request().url()) ? r.continue() : r.abort()));
    await c.addInitScript((t) => { localStorage.setItem('bc-theme', t); localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); }, theme);
    const p = await c.newPage();
    for (const path of paths) {
      await p.goto(`http://localhost:${port}${path}`, { waitUntil: 'load' });
      await p.evaluate(() => document.querySelectorAll('[data-rv]').forEach((e) => e.classList.add('rv-in', 'rv-done')));
      await p.waitForTimeout(900);
      const res = await p.evaluate(() => {
        const parse = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v[3] == null ? 1 : v[3] }; };
        const lum = ({ r, g, b }) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const mix = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
        const bgOf = (el) => {
          const layers = [];
          for (let e = el; e; e = e.parentElement) {
            const cs = getComputedStyle(e);
            if (cs.backgroundImage && cs.backgroundImage !== 'none' && !/^url/.test(cs.backgroundImage)) return { unknown: true };
            const c = parse(cs.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 0.95) break; }
          }
          let base = { r: 255, g: 255, b: 255, a: 1 };
          if (!layers.length || layers[layers.length - 1].a < 0.95) base = parse(getComputedStyle(document.body).backgroundColor);
          for (let i = layers.length - 1; i >= 0; i--) base = mix(layers[i], base);
          return base;
        };
        const out = []; const seen = new Set();
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (w.nextNode()) {
          const t = w.currentNode; if (!t.textContent.trim()) continue;
          const el = t.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
          if (el.closest('.sr-only,.bc-skip,svg,script,style,[hidden],template,.sg-code,.bc-sub-crypto,details:not([open]) > :not(summary)')) continue;
          const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
          const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
          let col = parse(cs.color); if (!col || cs.webkitTextFillColor === 'rgba(0, 0, 0, 0)' || col.a === 0) continue;
          const bg = bgOf(el); if (bg.unknown) continue;
          if (col.a < 1) col = mix(col, bg);
          const L1 = lum(col), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
          const size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700; const large = size >= 24 || (bold && size >= 18.66);
          const need = large ? 3 : 4.5;
          if (ratio < need && !el.closest('[aria-disabled=true],:disabled,.is-disabled')) out.push({ txt: t.textContent.trim().slice(0, 40), cls: el.className && String(el.className).slice(0, 50), tag: el.tagName, ratio: +ratio.toFixed(2), need, color: cs.color, size });
        }
        return out;
      });
      fails += res.length;
      console.log(`\n== ${theme} ${path}: ${res.length} below threshold`);
      for (const r of res.slice(0, 40)) console.log(' ', r.ratio, '<', r.need, r.tag, JSON.stringify(r.cls), JSON.stringify(r.txt), r.color, r.size + 'px');
    }
    await c.close();
  }
  await b.close(); console.log('\nTOTAL', fails);
})();
