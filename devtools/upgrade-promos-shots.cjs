// Before/after screenshots for the promos upgrade (docs/brand/UPGRADE-GUIDE.md).
// node upgrade-promos-shots.cjs <before|after> [base=http://localhost:4392] [--only=slug,slug]
// -> docs/research/upgrade/promos/<phase>/<slug>-<w>-<theme>.png (full page)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const phase = process.argv[2] || 'before';
const base = (process.argv.find((a) => /^https?:/.test(a)) || 'http://localhost:4392').replace(/\/$/, '');
const only = ((process.argv.find((a) => a.startsWith('--only=')) || '').slice(7) || '').split(',').filter(Boolean);
const OUT = path.join(__dirname, '..', 'docs/research/upgrade/promos', phase);
fs.mkdirSync(OUT, { recursive: true });

const PAGES = [
  ['bonus', '/vi/bonus'],
  ['bonus-vantage', '/vi/bonus/vantage-levelup-x3-diem-thuong'],
  ['bonus-xm-nap', '/vi/bonus/bonus-xm-nap-100-thuong-khoi-luong-toi-1700'],
  ['exness-turbo', '/vi/exness-turbo'],
  ['xm-lucky-draw', '/vi/xm-lucky-draw'],
  ['lamboea', '/vi/lamboea'],
  ['lamboea-v10', '/vi/lamboea/lambo-v10'],
  ['okx-bot', '/vi/okx-bot'],
  ['su-kien-san', '/vi/su-kien-san'],
];

(async () => {
  const b = await chromium.launch();
  for (const [slug, url] of PAGES) {
    if (only.length && !only.includes(slug)) continue;
    for (const w of [1440, 390]) {
      for (const theme of ['dark', 'light']) {
        const ctx = await b.newContext({ viewport: { width: w, height: w > 500 ? 900 : 844 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
        await ctx.clock.setFixedTime(new Date('2026-12-01T10:00:00+07:00'));
        await ctx.addInitScript((t) => {
          try {
            localStorage.setItem('bc-theme', t);
            localStorage.setItem('bc_disc_v1', String(Date.now()));
            localStorage.setItem('bc_riskbar_v1', '1');
            localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }));
          } catch (e) {}
        }, theme);
        await ctx.route(/youtube(-nocookie)?\.com|google-analytics\.com|googletagmanager\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
        const p = await ctx.newPage();
        try {
          await p.goto(base + url, { waitUntil: 'load', timeout: 60000 });
          // walk the page so lazy images and reveal-on-scroll settle
          await p.evaluate(async () => {
            const h = document.documentElement.scrollHeight;
            for (let y = 0; y < h; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
            window.scrollTo(0, 0);
            document.querySelectorAll('img[loading=lazy]').forEach((i) => { i.loading = 'eager'; });
          });
          await p.waitForTimeout(700);
          const file = path.join(OUT, `${slug}-${w}-${theme}.png`);
          await p.screenshot({ path: file, fullPage: true });
          console.log('shot', path.relative(process.cwd(), file));
        } catch (e) { console.log('skip', slug, w, theme, String(e).slice(0, 160)); }
        await ctx.close();
      }
    }
  }
  await b.close();
})();
