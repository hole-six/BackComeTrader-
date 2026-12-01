// reskin-pages-b-contrast: AA check for accent-coloured (gold/amber family) text after the re-skin.
// For every visible text node whose colour is in the gold family (hue 30-60, saturation > 40%), computes the contrast
// against the first opaque background up the tree (gradients/images are reported as "complex" and skipped).
//   node reskin-pages-b-contrast.cjs <port> <theme> <page> [<page> ...]
'use strict';
const { chromium } = require('playwright');
const [PORT, TH, ...PAGES] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  let fails = 0;
  try {
    for (const p of PAGES) {
      for (const w of [1440, 390]) {
        const ctx = await b.newContext({ viewport: { width: w, height: 900 } });
        await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
        await ctx.addInitScript((t) => { try { localStorage.setItem('bc-theme', t); localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) {} }, TH);
        const pg = await ctx.newPage();
        await pg.goto(`http://localhost:${PORT}/${p}`, { waitUntil: 'load', timeout: 60000 }).catch(() => {});
        await pg.waitForTimeout(1500);
        if (process.env.SELFTEST) await pg.evaluate(() => { const p = document.createElement('p'); p.textContent = 'selftest gold on paper'; p.style.cssText = 'color:#FFC72C;background:#fff;font-size:14px'; document.body.prepend(p); });
        const res = await pg.evaluate(() => {
          const parse = (c) => { const k = /color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)(?:\s*\/\s*([\d.e-]+))?/.exec(c); if (k) return [k[1] * 255, k[2] * 255, k[3] * 255, k[4] === undefined ? 1 : +k[4]]; const m =/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(c); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null; };
          const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
          const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
          const hsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), L = (mx + mn) / 2; if (mx === mn) return [0, 0, L]; const d = mx - mn, S = L > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); let H = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [H * 60, S, L]; };
          const blend = (top, bot) => { const a = top[3]; return [top[0] * a + bot[0] * (1 - a), top[1] * a + bot[1] * (1 - a), top[2] * a + bot[2] * (1 - a), 1]; };
          const out = []; const seen = new Set();
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          let n;
          while ((n = walker.nextNode())) {
            if (!n.nodeValue.trim()) continue;
            const el = n.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
            const cs = getComputedStyle(el);
            if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
            const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
            if (cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color && /rgba\(0, 0, 0, 0\)/.test(cs.webkitTextFillColor)) continue; // gradient text
            const fg = parse(cs.color); if (!fg) continue;
            const [H, S] = hsl(fg); if (!(H >= 28 && H <= 62 && S > 0.4)) continue;
            // background
            let bg = null, complex = false, e = el; const layers = [];
            while (e) { const c = getComputedStyle(e); if (c.backgroundImage && c.backgroundImage !== 'none' && !/url\(/.test(c.backgroundImage)) { complex = true; break; } const bc = parse(c.backgroundColor); if (bc && bc[3] > 0) { layers.push(bc); if (bc[3] >= 0.99) break; } e = e.parentElement; }
            if (complex) continue;
            bg = layers.length ? layers.reduceRight((acc, l) => blend(l, acc), [255, 255, 255, 1]) : parse(getComputedStyle(document.body).backgroundColor);
            if (!e && layers.every((l) => l[3] < 0.99)) bg = layers.reduceRight((acc, l) => blend(l, acc), parse(getComputedStyle(document.documentElement).backgroundColor) || parse(getComputedStyle(document.body).backgroundColor) || [0, 0, 0, 1]);
            const fs = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700;
            const need = fs >= 24 || (fs >= 18.66 && bold) ? 3 : 4.5;
            const cr = ratio(fg, bg);
            if (cr < need) out.push({ sel: el.tagName.toLowerCase() + '.' + String(el.className || '').trim().split(/\s+/).slice(0, 3).join('.'), text: n.nodeValue.trim().slice(0, 40), fg: cs.color, bg: `rgb(${bg.slice(0, 3).map(Math.round).join(',')})`, ratio: +cr.toFixed(2), need });
          }
          return out;
        });
        const uniq = new Map(); for (const x of res) { const k = x.sel + x.fg + x.bg; if (!uniq.has(k)) uniq.set(k, x); }
        fails += uniq.size;
        console.log(`== ${p} @${w} ${TH}: ${uniq.size} low-contrast gold text`);
        for (const x of [...uniq.values()].slice(0, 25)) console.log('  ', x.ratio, '<', x.need, x.sel, JSON.stringify(x.text), x.fg, 'on', x.bg);
        await ctx.close();
      }
    }
  } finally { await b.close(); }
  console.log('TOTAL', fails);
})();
