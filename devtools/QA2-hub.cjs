const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await p.addInitScript(() => localStorage.setItem('bc_disc_v1', String(Date.now())));
    for (const l of ['vi', 'en']) {
      await p.goto(`http://localhost:4311/${l}/tools`, { waitUntil: 'networkidle' });
      const g = p.locator('.hub-group').nth(1); await g.scrollIntoViewIfNeeded();
      if (l === 'vi') await g.screenshot({ path: `../docs/research/QA2/tools-hub-group-${w}.png` });
      console.log(w, l, await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cards: [...document.querySelectorAll('.hub-card')].map((a) => a.getAttribute('href')).filter((h) => /chart|library/.test(h)), imgs: [...document.querySelectorAll('.hub-card img')].filter((i) => i.complete && !i.naturalWidth).length, footer: [...document.querySelectorAll('footer a')].map((a) => a.getAttribute('href')).filter((h) => /tools\/chart$|library$/.test(h)) })), errs.join('|'));
    }
  }
  await b.close();
})();
