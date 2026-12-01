// parity-brokers visual spot-check: same regions on backcom.io and on the local build (port 4322), side by side.
// Read-only on backcom.io (no form is filled or submitted there). Usage (from devtools/): node parity-brokers-shots.cjs <outDir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const out = process.argv[2] || path.join(__dirname, 'shots-brokers');
fs.mkdirSync(out, { recursive: true });
const SHOTS = [
  { name: 'exness-calc-1280', url: '/vi/broker/exness', sel: '#tinh-hoan-phi', w: 1280 },
  { name: 'exness-reviews-1280', url: '/vi/broker/exness', sel: '#reviews', w: 1280 },
  { name: 'hub-table-390', url: '/vi/broker', sel: '.bkh-bar', w: 390, h: 1400, clipFromSel: true },
  { name: 'okx-calc-1280', url: '/en/exchange/okx', sel: '#calculator', w: 1280 },
  { name: 'compare-390', url: '/vi/so-sanh-hoan-phi-cac-san', sel: 'section.bct-tool', w: 390 },
];
(async () => {
  const b = await chromium.launch();
  try {
    for (const s of SHOTS) {
      for (const [tag, base] of [['live', 'https://backcom.io'], ['local', 'http://localhost:4322']]) {
        const ctx = await b.newContext({ viewport: { width: s.w, height: s.h || 900 }, reducedMotion: 'reduce', deviceScaleFactor: 1 });
        await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_turbo_bar_until', String(Date.now() + 864e5)); } catch {} });
        const p = await ctx.newPage();
        try {
          await p.goto(base + s.url, { waitUntil: 'domcontentloaded', timeout: 60000 });
          const el = p.locator(s.sel).first();
          await el.waitFor({ state: 'visible', timeout: 30000 });
          await p.waitForTimeout(tag === 'live' ? 2500 : 600);
          await el.scrollIntoViewIfNeeded();
          await p.waitForTimeout(300);
          await el.screenshot({ path: path.join(out, `${s.name}-${tag}.png`), timeout: 20000 });
          console.log('ok', s.name, tag);
        } catch (e) { console.log('ERR', s.name, tag, e.message.split('\n')[0]); }
        await ctx.close();
      }
    }
    // local only: review form after a submit with no backend (offline fallback line)
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_turbo_bar_until', String(Date.now() + 864e5)); } catch {} });
    const p = await ctx.newPage();
    await p.goto('http://localhost:4322/vi/broker/exness', { waitUntil: 'domcontentloaded' });
    await p.waitForTimeout(3200);
    const f = p.locator('.bk2-rvform').first();
    await f.locator('[name=author]').fill('Test');
    await f.locator('[name=comment]').fill('Một đánh giá thử nghiệm đủ dài để hợp lệ.');
    await f.locator('button[type=submit]').click();
    await p.waitForTimeout(600);
    await f.screenshot({ path: path.join(out, 'exness-review-offline-local.png') });
    console.log('ok review offline');
    await ctx.close();
  } finally { await b.close(); }
})();
