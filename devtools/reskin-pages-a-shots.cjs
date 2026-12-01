// Screenshots for the BackComTrader re-skin of home + promos (reskin-pages-A).
//   node reskin-pages-a-shots.cjs [port] [outDir] [--only=fragment]
// Local dist only: every non-localhost request is aborted. Captures dark + light at 1440 and 390, full page,
// and runs a few automated checks (no lime/mint left in computed colours, no horizontal scroll, images load).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4332';
const OUT = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : path.resolve(__dirname, '../docs/research/reskin-pages-a/shots');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const PAGES = ['/vi', '/en', '/vi/exness-turbo', '/vi/xm-lucky-draw', '/vi/lamboea', '/en/bonus', '/vi/brand-assets', '/vi/about-us', '/vi/partner'];
const VIEWS = [{ w: 1440, h: 900 }, { w: 390, h: 844 }];
const THEMES = ['dark', 'light'];
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await chromium.launch({ args: ['--disable-gpu'] });
  const report = [];
  for (const theme of THEMES) for (const v of VIEWS) {
    const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await ctx.addInitScript((t) => {
      try {
        localStorage.setItem('bc-theme', t);
        localStorage.setItem('bc_disc_v1', String(Date.now()));
        localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }));
      } catch {}
      document.documentElement.setAttribute('data-theme', t);
    }, theme);
    await ctx.route('**/*', (r) => (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(r.request().url()) || r.request().url().startsWith('data:') ? r.continue() : r.abort()));
    const page = await ctx.newPage();
    for (const u of PAGES) {
      if (ONLY && !ONLY.split(",").includes(u)) continue; // exact paths, comma separated
      await page.goto(`http://localhost:${PORT}${u}`, { waitUntil: 'load' });
      // reveal everything that animates in on scroll, then settle lazy images
      await page.evaluate(async () => {
        document.querySelectorAll('[data-rv]').forEach((e) => e.classList.add('is-in', 'rv-in'));
        for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
        window.scrollTo(0, 0);
        document.querySelectorAll('img[loading=lazy]').forEach((i) => { i.loading = 'eager'; });
        await Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 3000); })));
      });
      await page.waitForTimeout(300);
      const checks = await page.evaluate(() => {
        const lime = [];
        const isLime = (c) => { const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/); if (!m) return false; const [r, g, b, a] = [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]]; if (a < 0.05) return false; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx - mn < 60 || g !== mx) return false; const h = ((b - r) / (mx - mn) + 2) * 60; return h >= 75 && h <= 170 && mx > 120; };
        for (const el of document.querySelectorAll('body *')) {
          if (el.closest('svg') && !(el instanceof SVGSVGElement)) continue;
          const cs = getComputedStyle(el);
          for (const p of ['color', 'background-color', 'border-top-color', 'fill', 'stroke']) {
            if (isLime(cs[p])) { lime.push(`${el.tagName.toLowerCase()}.${String(el.className.baseVal ?? el.className).split(' ')[0]} ${p} ${cs[p]}`); }
          }
          const bi = cs.backgroundImage; if (bi && bi !== 'none' && /rgb/.test(bi)) { for (const c of bi.match(/rgba?\([^)]+\)/g) || []) if (isLime(c)) { lime.push(`${el.tagName.toLowerCase()}.${String(el.className.baseVal ?? el.className).split(' ')[0]} bg-image ${c}`); break; } }
        }
        // AA: text whose colour is in the gold family must reach 4.5:1 (3:1 for >= 24px / 18.66px bold) on its background
        const parse = (c) => { const m = c.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/); return m ? [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]] : null; };
        const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none') return null; const c = parse(cs.backgroundColor); if (c && c[3] > 0.9) return c; } return parse(getComputedStyle(document.body).backgroundColor); };
        const lowAA = [];
        for (const el of document.querySelectorAll('body *')) {
          if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
          const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity < 0.5) continue;
          const c = parse(cs.color); if (!c) continue;
          const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]); if (mx - mn < 40) continue;
          const h = c[0] === mx ? ((c[1] - c[2]) / (mx - mn)) * 60 : -1; if (!(h >= 30 && h <= 60)) continue; // gold family only
          const bg = bgOf(el); if (!bg) continue;
          const L1 = lum(c), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
          const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700);
          if (ratio < (big ? 3 : 4.5)) lowAA.push(`${el.tagName.toLowerCase()}.${String(el.className.baseVal ?? el.className).split(' ')[0]} ${cs.color} on rgb(${bg.slice(0, 3)}) ${ratio.toFixed(2)} "${el.textContent.trim().slice(0, 30)}"`);
        }
        const broken = [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map((i) => i.getAttribute('src'));
        const sw = document.documentElement.scrollWidth, cw = document.documentElement.clientWidth;
        const brand = (document.body.innerText.match(/\b(?:Backcom(?:\.io)?|BackCom(?!Trader)(?:\.io)?|BACKCOM)\b/g) || []).length;
        return { lime: [...new Set(lime)].slice(0, 40), limeCount: lime.length, lowAA: [...new Set(lowAA)].slice(0, 30), lowAACount: lowAA.length, broken, hscroll: sw > cw + 1, brand };
      });
      const name = `${u.replace(/\//g, '_').replace(/^_/, '') || 'root'}-${theme}-${v.w}.png`;
      await page.screenshot({ path: path.join(OUT, name), fullPage: true });
      report.push({ page: u, theme, width: v.w, ...checks });
      console.log(`${u} ${theme} ${v.w}: lime=${checks.limeCount} lowAA=${checks.lowAACount} broken=${checks.broken.length} hscroll=${checks.hscroll} oldBrandInText=${checks.brand}`);
    }
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  await browser.close();
})();
