// reskin-pages-b-shots: screenshots of the re-skinned brokers / tools / blog / chart / library pages
// (local dist only, dark + light, 1440 + 390) plus a scan for leftover lime/mint computed colours.
//   node reskin-pages-b-shots.cjs <outDir> [port] [filter]
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2] || '.';
const PORT = process.argv[3] || '4333';
const FILTER = process.argv[4] || '';
fs.mkdirSync(OUT, { recursive: true });
const PAGES = [
  'vi/broker', 'vi/broker/exness',
  'vi/tools', 'vi/tools/position-size-calculator', 'en/tools/fear-greed-index', 'vi/tools/candlestick-patterns',
  'vi/blog', 'vi/1011-whale-la-ai', 'en/exness-review',
  'vi/tools/chart',
  'vi/library',
].filter((p) => !FILTER || p.includes(FILTER));
const VIEWS = [1440, 390];
const THEMES = ['dark', 'light'];

// lime/mint family: hue 70-175, saturation > 55%, lightness 35-80%
function isLimeMint(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), L = (mx + mn) / 2;
  if (mx === mn) return false;
  const d = mx - mn, S = L > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let H = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; H *= 60;
  return H >= 70 && H <= 175 && S > 0.55 && L > 0.35 && L < 0.8;
}

(async () => {
  const b = await chromium.launch();
  const report = [];
  try {
    for (const p of PAGES) {
      for (const w of VIEWS) {
        for (const th of THEMES) {
          const ctx = await b.newContext({ viewport: { width: w, height: 900 }, timezoneId: 'Asia/Ho_Chi_Minh', deviceScaleFactor: 1 });
          // public keyless chart feeds only (read-only market data); everything else, backcom.io included, is aborted
          await ctx.route(/^https?:\/\/(?!localhost)/, (r) => (/^https:\/\/(api\.hyperliquid\.xyz|api\.binance\.com|data-api\.binance\.vision|api\.frankfurter\.dev)\//.test(r.request().url()) ? r.continue() : r.abort()));
          await ctx.addInitScript((t) => { try { const n = Date.now(); localStorage.setItem('bc-theme', t); localStorage.setItem('bc_disc_v1', String(n)); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: n, analytics: false, marketing: false })); localStorage.setItem('bc_turbo_bar_until', String(n + 864e6)); } catch (e) {} }, th);
          const pg = await ctx.newPage();
          try { await pg.goto(`http://localhost:${PORT}/${p}`, { waitUntil: 'load', timeout: 45000 }); } catch (e) { console.log('slow', p); }
          await pg.waitForTimeout(p.includes('chart') ? 2500 : 900);
          const f = `${OUT}/${p.replace(/\//g, '_')}-${w}-${th}.png`;
          await pg.screenshot({ path: f, fullPage: w === 390 ? false : false });
          // full-page capture at 1440 for review of below-the-fold sections
          if (w === 1440) await pg.screenshot({ path: f.replace('.png', '-full.png'), fullPage: true }).catch(() => {});
          const lime = await pg.evaluate(() => {
            const out = [];
            const props = ['color', 'backgroundColor', 'borderTopColor', 'borderBottomColor', 'outlineColor', 'fill', 'stroke', 'backgroundImage', 'boxShadow'];
            const re = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/g;
            for (const el of document.querySelectorAll('body *')) {
              const cs = getComputedStyle(el);
              if (cs.display === 'none' || cs.visibility === 'hidden') continue;
              for (const pr of props) {
                const v = cs[pr]; if (!v || v === 'none') continue;
                let m; re.lastIndex = 0;
                while ((m = re.exec(v))) { if (m[4] !== undefined && +m[4] < 0.05) continue; out.push([el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''), pr, +m[1], +m[2], +m[3]]); }
              }
            }
            return out;
          });
          const hits = lime.filter((x) => isLimeMint(x[2], x[3], x[4]) && !/^img|exness|partner|logo/i.test(x[0]));
          const uniq = [...new Set(hits.map((x) => `${x[0]} ${x[1]} rgb(${x[2]},${x[3]},${x[4]})`))];
          report.push({ page: p, w, th, limeHits: uniq.length, sample: uniq.slice(0, 12) });
          console.log(f, 'lime:', uniq.length);
          await ctx.close();
        }
      }
    }
  } finally {
    await b.close();
    fs.writeFileSync(`${OUT}/lime-report.json`, JSON.stringify(report, null, 1));
  }
})();
