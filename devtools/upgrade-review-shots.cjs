// Upgrade consistency review (docs/research/upgrade/REVIEW.md): screenshots of ~18 key pages across every area,
// 1440 + 390, dark + light. Full page (capped) so section rhythm can be compared; the chart app is viewport-only.
// The AI hub follows prefers-color-scheme, so each context also emulates the theme as its colour scheme.
// Usage (from devtools/): node upgrade-review-shots.cjs [phase=after] [--aiold] [--base=http://localhost:4399] [--only=a,b] [--w=1440,390] [--t=dark,light]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const phase = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'after';
const BASE = arg('base', 'http://localhost:4399');
const ONLY = arg('only', '').split(',').filter(Boolean);
const WS = arg('w', '1440,390').split(',').map(Number);
const TS = arg('t', 'dark,light').split(',');
const OUT = path.join(__dirname, '..', 'docs/research/upgrade/review', phase);
fs.mkdirSync(OUT, { recursive: true });
// [name, url, maxFullPageHeight (0 = viewport only)]
const PAGES = [
  ['home', '/vi/', 7000],
  ['broker-hub', '/vi/broker', 6000],
  ['broker-exness', '/vi/broker/exness', 7000],
  ['compare', '/vi/so-sanh-hoan-phi-cac-san', 6000],
  ['okx-en', '/en/exchange/okx', 6000],
  ['bonus', '/vi/bonus', 6000],
  ['turbo', '/vi/exness-turbo', 7000],
  ['lamboea', '/vi/lamboea', 7000],
  ['tools-hub', '/vi/tools', 6000],
  ['lotsize', '/vi/tools/position-size-calculator', 6000],
  ['blog', '/vi/blog', 6000],
  ['post', '/vi/phi-giao-dich-xm-chi-tiet', 7000],
  ['about', '/vi/about-us', 6000],
  ['vip', '/vi/vip', 6000],
  ['privacy', '/vi/privacy-policy', 4000],
  ['chart', '/vi/tools/chart', 0],
  ['library', '/vi/library', 4000],
  ['ai', '/ai/', 5000],
  ['ai-rank', '/ai/html/vi/rankings/broker-highest-gold-rebate.html', 5000],
];
(async () => {
  const b = await chromium.launch();
  try {
    for (const [name, url, maxH] of PAGES) {
      if (ONLY.length && !ONLY.includes(name)) continue;
      for (const w of WS) for (const theme of TS) {
        const h = w < 500 ? 844 : 900;
        const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: 'reduce', timezoneId: 'Asia/Ho_Chi_Minh', hasTouch: w < 500, isMobile: w < 500, colorScheme: theme });
        // --aiold: serve the AI hub stylesheet without the review's table lines (for the before shot of ai-rank)
        if (process.argv.includes('--aiold')) await ctx.route('**/ai/html/assets/hub.css', async (r) => { const res = await r.fetch(); const t = (await res.text()).split('ul.cols{columns:2 240px;padding-left:18px}')[0] + 'ul.cols{columns:2 240px;padding-left:18px}'; await r.fulfill({ response: res, body: t }); });
        await ctx.addInitScript((t) => { try { localStorage.setItem('bc-theme', t); localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('bc_turbo_bar_until', String(Date.now() + 864e5)); } catch {} }, theme);
        const p = await ctx.newPage();
        try {
          await p.goto(BASE + url, { waitUntil: 'networkidle', timeout: 60000 });
          await p.evaluate(async () => { const H = Math.min(document.documentElement.scrollHeight, 9000); for (let y = 0; y < H; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 50)); } window.scrollTo(0, 0); });
          await p.waitForTimeout(name === 'chart' ? 2500 : 500);
          const file = path.join(OUT, `${name}-${w}-${theme}.png`);
          const sh = await p.evaluate(() => document.documentElement.scrollHeight);
          if (maxH) await p.screenshot({ path: file, fullPage: true, animations: 'disabled', clip: { x: 0, y: 0, width: w, height: Math.min(sh, maxH) } });
          else await p.screenshot({ path: file, animations: 'disabled' });
          const sx = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          console.log('ok', name, w, theme, sx > 0 ? `HSCROLL ${sx}px` : '');
        } catch (e) { console.log('ERR', name, w, theme, e.message.split('\n')[0]); }
        await ctx.close();
      }
    }
  } finally { await b.close(); }
})();
