const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 150)); });
  await p.goto(process.argv[2] || 'https://backcomtrader.vn/vi', { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(2500);
  await p.evaluate(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); } catch (e) {} const d = document.getElementById('bcdc'); if (d) d.remove(); });
  const r = await p.$('[data-calc-range]'); const box = await r.boundingBox();
  const read = () => p.evaluate(() => ({ qty: document.querySelector('[data-calc-qty]')?.textContent, months: [...document.querySelectorAll('[data-terminal] [data-month], [data-terminal] .bct-month, [data-terminal] [data-calc-month]')].map(e => e.textContent.trim()).slice(0, 3), p: document.querySelector('[data-calc-range]').style.getPropertyValue('--p'), val: document.querySelector('[data-calc-range]').value }));
  console.log('before', JSON.stringify(await read()), 'box', JSON.stringify(box));
  await p.mouse.move(box.x + box.width * 0.1, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(800);
  console.log('after drag', JSON.stringify(await read()));
  const thumb = await p.evaluate(() => { const s = getComputedStyle(document.querySelector('[data-calc-range]'), '::-webkit-slider-thumb'); return { w: s.width, appearance: getComputedStyle(document.querySelector('[data-calc-range]')).appearance }; });
  console.log('thumb', JSON.stringify(thumb), 'errors', JSON.stringify(errs.slice(0, 5)));
  await p.screenshot({ path: '../docs/research/term-test.png', clip: { x: box.x - 40, y: box.y - 60, width: box.width + 400, height: 140 } });
  await b.close();
})();
