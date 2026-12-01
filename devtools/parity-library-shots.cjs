// parity-library: screenshots of the library at 1440 / 390 (dev aid). node parity-library-shots.cjs [port]
const { chromium } = require('playwright');
const path = require('path');
const PORT = process.argv[2] || 4327, B = `http://127.0.0.1:${PORT}`;
const OUT = path.resolve(__dirname, '../docs/research/T7-reader-app/shots');
(async () => {
  const br = await chromium.launch();
  const shots = [
    ['/vi/library?hubtheme=dark', 'parity-hub-vi-1440', 1440, 900, true],
    ['/vi/library?hubtheme=light', 'parity-hub-vi-light-1440', 1440, 900, false],
    ['/en/library/page/2', 'parity-hub-en-p2-1440', 1440, 900, false],
    ['/vi/library', 'parity-hub-vi-390', 390, 844, true],
    ['/vi/library/money-mania-madness-of-crowds', 'parity-book-vi-1440', 1440, 900, true],
    ['/vi/library/money-mania-madness-of-crowds/2', 'parity-ch-vi-1440', 1440, 900, false],
    ['/vi/library/tag/hoi-ky-trader', 'parity-tag-vi-390', 390, 844, true],
  ];
  for (const [u, name, w, h, full] of shots) {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => { try { localStorage.bc_disc_v1 = Date.now(); localStorage.bc_consent_v1 = JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }); localStorage.bc_riskbar_v1 = '1'; } catch (e) {} });
    const p = await ctx.newPage();
    await p.goto(B + u, { waitUntil: 'networkidle' });
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: full });
    console.log(name, await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth, document.title]));
    await ctx.close();
  }
  await br.close();
})();
