const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('bc_riskbar_v1', '1'); } catch (e) {} });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  await p.goto('http://localhost:4307/' + process.argv[2], { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  console.log(await p.evaluate(() => {
    const q = (s) => { const e = document.querySelector(s); if (!e) return s + ': none'; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return `${s}: top=${r.top|0} h=${r.height|0} pos=${c.position} ov=${c.overflow} transform=${c.transform} display=${c.display}`; };
    return [ 'scrollY=' + scrollY + ' docH=' + document.documentElement.scrollHeight + ' innerH=' + innerHeight + ' hash=' + location.hash,
      q('html'), q('body'), q('body > header'), q('.rd'), q('.rd-bar--top'), q('.rd-bar--bottom'), q('.rd-main'), q('.rd-head'), q('.rd-toast'),
      'rd classes: ' + document.getElementById('rd').className, 'body classes: ' + document.body.className,
      'toast: ' + document.querySelector('.rd-toast').textContent ].join('\n');
  }));
  await b.close();
})();
