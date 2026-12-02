// upgrade-chartlib-shots — before/after screenshots for the chart + library refine pass (docs/brand/UPGRADE-GUIDE.md).
// Run from devtools/:  node upgrade-chartlib-shots.cjs <before|after> [port=4396] [--only=substr]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const PHASE = process.argv[2] || 'before';
const PORT = process.argv[3] && /^\d+$/.test(process.argv[3]) ? process.argv[3] : 4396;
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const B = `http://127.0.0.1:${PORT}`;
const OUT = path.resolve(__dirname, '../docs/research/upgrade/chart+library', PHASE);
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CH = '/vi/tools/chart';
const BOOK = '/vi/library/money-mania-madness-of-crowds';
const ART = '/vi/library/articles/3-loai-phi-giao-dich-futures-trader-can-biet';
// [name, url, width, height, action, fullPageMaxHeight]
const SHOTS = [
  ['chart-single', CH, 1440, 900, null],
  ['chart-grid', CH, 1440, 900, async (p) => { await p.click('[data-dd=layout]'); await sleep(200); await p.click('[data-tpl="4-2x2"]'); await sleep(2500); }],
  ['chart-menu-layout', CH, 1440, 900, async (p) => { await p.click('[data-dd=layout]'); await sleep(300); }],
  ['chart-menu-tf', CH, 1440, 900, async (p) => { await p.click('[data-dd=tf]'); await sleep(300); }],
  ['chart-dlg-ind', CH, 1440, 900, async (p) => { await p.click('#ch-ind-btn'); await sleep(400); }],
  ['chart-dlg-search', CH, 1440, 900, async (p) => { await p.click('#ch-sym'); await sleep(500); }],
  ['chart-dlg-settings', CH, 1440, 900, async (p) => { await p.click('#ch-settings-btn'); await sleep(400); }],
  ['chart-m', CH, 390, 844, null],
  ['chart-m-sheet', CH, 390, 844, async (p) => { await p.click('.ch-mnav [data-m=wl]'); await sleep(500); }],
  ['chart-m-ind', CH, 390, 844, async (p) => { await p.click('.ch-mnav [data-m=ind]'); await sleep(500); }],
  ['lib-hub', '/vi/library', 1440, 900, null, 3000],
  ['lib-hub-m', '/vi/library', 390, 844, null, 4000],
  ['lib-book', BOOK, 1440, 900, null, 3000],
  ['lib-book-m', BOOK, 390, 844, null, 4000],
  ['lib-chapter', BOOK + '/2', 1440, 900, null, 2200],
  ['lib-chapter-m', BOOK + '/2', 390, 844, null, 2400],
  ['lib-article', ART, 1440, 900, null, 2200],
  ['lib-article-m', ART, 390, 844, null, 2400],
];

(async () => {
  const br = await chromium.launch();
  for (const theme of ['dark', 'light']) {
    for (const [name, url, w, h, act, maxH] of SHOTS) {
      const file = `${name}-${theme}`;
      if (ONLY && !file.includes(ONLY)) continue;
      const ctx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w < 500, isMobile: w < 500 });
      await ctx.addInitScript((t) => { try { localStorage.setItem('bc-theme', t); localStorage.bc_disc_v1 = Date.now(); localStorage.bc_consent_v1 = JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }); localStorage.bc_riskbar_v1 = '1'; } catch (e) { /* noop */ } }, theme);
      const p = await ctx.newPage();
      try {
        await p.goto(B + url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
        await sleep(url.includes('/chart') ? 2500 : 400);
        if (act) await act(p);
        await p.mouse.move(2, h - 2);
        if (maxH) {
          const sh = await p.evaluate(() => document.documentElement.scrollHeight);
          await p.screenshot({ path: path.join(OUT, file + '.png'), fullPage: true, clip: { x: 0, y: 0, width: w, height: Math.min(sh, maxH) } });
        } else await p.screenshot({ path: path.join(OUT, file + '.png') });
        const sw = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
        console.log(file, sw[0] > sw[1] ? `OVERFLOW ${sw}` : 'ok');
      } catch (e) { console.log(file, 'ERR', e.message.split('\n')[0]); }
      await ctx.close();
    }
  }
  await br.close();
})();
