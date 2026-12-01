// Side-by-side screenshots for the non-automatable home-static obligations (visual parity): consult modal (desktop +
// mobile bottom sheet), risk-warning page, cookie bar in preview mode. Local = dist served on --base; source = backcom.io.
// Only GET navigation and clicks that OPEN dialogs are done on backcom.io: nothing is ever typed or submitted there.
// Usage (from devtools/): node parity-home-static-shots.cjs [--base=http://localhost:4321] [--out=../docs/research/rea/home-static/shots]
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', 'http://localhost:4321');
const OUT = path.resolve(__dirname, arg('out', '../docs/research/rea/home-static/shots'));
fs.mkdirSync(OUT, { recursive: true });

const seed = () => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_turbo_bar_until', String(Date.now() + 864e5)); if (!/cookie-preview/.test(location.search)) localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); } catch (e) {} };

(async () => {
  const browser = await chromium.launch();
  const shots = [
    { name: 'consult-desktop', vp: { width: 1440, height: 900 }, path: '/vi', act: async (p) => { await p.click('#bc-hero a[href$="/vi/dang-ky-hoan-phi"]'); await p.waitForTimeout(1500); } },
    { name: 'consult-mobile', vp: { width: 390, height: 844 }, path: '/vi', act: async (p) => { await p.click('#bc-hero a[href$="/vi/dang-ky-hoan-phi"]'); await p.waitForTimeout(1500); } },
    { name: 'riskwarn-desktop', vp: { width: 1440, height: 900 }, path: '/vi/canh-bao-rui-ro', act: async (p) => { await p.waitForTimeout(600); } },
    { name: 'riskwarn-mobile', vp: { width: 390, height: 844 }, path: '/en/risk-warning', act: async (p) => { await p.waitForTimeout(600); } },
    { name: 'cookie-preview', vp: { width: 1440, height: 900 }, path: '/vi?cookie-preview', act: async (p) => { await p.waitForTimeout(1200); } },
  ];
  for (const s of shots) {
    for (const [tag, origin] of [['local', BASE], ['source', 'https://backcom.io']]) {
      const ctx = await browser.newContext({ viewport: s.vp });
      await ctx.addInitScript(seed);
      // the source page must never POST anything from this script
      await ctx.route('**/api/**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
      const p = await ctx.newPage();
      try {
        await p.goto(origin + s.path, { waitUntil: 'networkidle', timeout: 45000 });
        await s.act(p);
        await p.screenshot({ path: path.join(OUT, `${s.name}-${tag}.png`) });
        console.log('ok', s.name, tag);
      } catch (e) { console.log('fail', s.name, tag, e.message.split('\n')[0]); }
      await ctx.close();
    }
  }
  await browser.close();
})();
