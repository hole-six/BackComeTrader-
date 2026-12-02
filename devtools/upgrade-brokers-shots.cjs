// Upgrade pass (docs/brand/UPGRADE-GUIDE.md): full-page screenshots of the brokers area at 1440 + 390, dark + light.
// Usage (from devtools/): node upgrade-brokers-shots.cjs <before|after> [--base=http://localhost:4391] [--only=name,name]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const phase = process.argv[2] || 'before';
const BASE = arg('base', 'http://localhost:4391');
const ONLY = (arg('only', '') || '').split(',').filter(Boolean);
const OUT = path.join(__dirname, '..', 'docs/research/upgrade/brokers', phase);
fs.mkdirSync(OUT, { recursive: true });
const PAGES = [
  ['vi-broker', '/vi/broker'], ['en-broker', '/en/broker'], ['en-exchange', '/en/exchange'],
  ['vi-compare', '/vi/so-sanh-hoan-phi-cac-san'],
  ['vi-exness', '/vi/broker/exness'], ['vi-xm', '/vi/broker/xm'], ['en-vantage', '/en/broker/vantage'],
  ['en-okx', '/en/exchange/okx'], ['en-bybit', '/en/exchange/bybit'],
];
const W = [1440, 390];
const THEMES = ['dark', 'light'];
(async () => {
  const b = await chromium.launch();
  try {
    for (const [name, url] of PAGES) {
      if (ONLY.length && !ONLY.includes(name)) continue;
      for (const w of W) for (const theme of THEMES) {
        const ctx = await b.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
        await ctx.addInitScript((t) => { try { localStorage.setItem('bc-theme', t); localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('bc_turbo_bar_until', String(Date.now() + 864e5)); } catch {} }, theme);
        const p = await ctx.newPage();
        try {
          await p.goto(BASE + url, { waitUntil: 'networkidle', timeout: 60000 });
          // reveal-on-scroll and lazy images: walk the page once
          await p.evaluate(async () => { const h = document.documentElement.scrollHeight; for (let y = 0; y < h; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } window.scrollTo(0, 0); });
          await p.waitForTimeout(500);
          const file = path.join(OUT, `${name}-${w}-${theme}.png`);
          await p.screenshot({ path: file, fullPage: true, animations: 'disabled' });
          const sx = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          console.log('ok', name, w, theme, sx > 0 ? `HSCROLL ${sx}px` : '');
        } catch (e) { console.log('ERR', name, w, theme, e.message.split('\n')[0]); }
        await ctx.close();
      }
    }
  } finally { await b.close(); }
})();
