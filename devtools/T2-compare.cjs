// Compare every T2 route: source vs local at 1440 and 390 (height, horizontal overflow, broken images, JS errors).
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const routes = require('../docs/routes.json').filter((r) => r.ticket.startsWith('T2')).map((r) => r.path);
const LOCAL = 'http://localhost:4302', SRC = 'https://backcom.io';
const only = process.argv[2] ? routes.filter((r) => r.includes(process.argv[2])) : routes;
const skipSrc = process.argv.includes('--local-only');
(async () => {
  const b = await chromium.launch();
  const res = [];
  for (const [vpn, vp] of [['d', { width: 1440, height: 900 }], ['m', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp });
    await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', String(Date.now())); } catch (e) {} });
    const p = await ctx.newPage();
    let errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('response', (r) => { if (r.status() >= 400 && !/\/api\/|cdn-cgi|google|facebook/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
    const measure = async (url) => {
      errs = [];
      try { await p.goto(url, { waitUntil: 'networkidle', timeout: 60000 }); } catch (e) { return { err: e.message.slice(0, 80) }; }
      await p.addStyleTag({ content: '[data-rv]{opacity:1!important;translate:none!important}' }).catch(() => {});
      await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); });
      await p.waitForTimeout(400);
      const m = await p.evaluate(() => ({ h: document.documentElement.scrollHeight, w: document.documentElement.scrollWidth, broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map((i) => i.getAttribute('src')).slice(0, 3), mainH: Math.round((document.querySelector('main') || document.body).getBoundingClientRect().height) }));
      m.errs = [...new Set(errs)].slice(0, 4);
      return m;
    };
    for (const r of only) {
      const loc = await measure(LOCAL + r);
      const src = skipSrc ? {} : await measure(SRC + r);
      const row = { vp: vpn, r, srcMain: src.mainH, locMain: loc.mainH, diff: src.mainH ? loc.mainH - src.mainH : null, locW: loc.w, broken: loc.broken, errs: loc.errs };
      res.push(row);
      console.log(vpn, r.padEnd(34), 'main src', String(src.mainH).padStart(6), 'loc', String(loc.mainH).padStart(6), 'Δ', String(row.diff).padStart(5), 'w', loc.w, (loc.broken || []).length ? 'BROKEN ' + loc.broken.join(',') : '', (loc.errs || []).join(' | '));
    }
    await ctx.close();
  }
  fs.writeFileSync(path.join(__dirname, '../docs/research/T2-brokers-exchanges/compare-results.json'), JSON.stringify(res, null, 1));
  await b.close();
})();
