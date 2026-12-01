// QA-1: compare heights of top-level body children (chrome regions) local vs source. usage: node qa-regions.cjs <path-without-leading-slash> [vw]
const { chromium } = require('playwright');
const p = '/' + process.argv[2]; const vw = +(process.argv[3] || 390);
const INIT = () => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('bc_riskbar_v1', '1'); } catch (e) {} };
(async () => {
  const b = await chromium.launch();
  for (const base of ['http://localhost:4310', 'https://backcom.io']) {
    const ctx = await b.newContext({ viewport: { width: vw, height: 900 } }); await ctx.addInitScript(INIT);
    const pg = await ctx.newPage(); await pg.goto(base + p, { waitUntil: 'domcontentloaded', timeout: 90000 }); await pg.waitForTimeout(2500);
    const r = await pg.evaluate(() => {
      const rows = [];
      const walk = (el, depth) => { for (const c of el.children) { const h = Math.round(c.getBoundingClientRect().height); if (!h || /^(SCRIPT|STYLE|LINK)$/.test(c.tagName)) continue; rows.push('  '.repeat(depth) + c.tagName.toLowerCase() + (c.id ? '#' + c.id : '') + '.' + [...c.classList].slice(0, 2).join('.') + ' ' + h); if (depth < 1 && /FOOTER|MAIN/.test(c.tagName)) walk(c, depth + 1); } };
      walk(document.body, 0); return rows;
    });
    console.log('==', base); console.log(r.join('\n'));
    await ctx.close();
  }
  await b.close();
})();
