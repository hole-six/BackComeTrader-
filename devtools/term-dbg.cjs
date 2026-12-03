const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto(process.argv[2], { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(1500);
  console.log(await p.evaluate(() => {
    const root = document.querySelector('[data-terminal]'); const a = root.getAttribute('data-terminal');
    let ok = 'ok'; try { const c = JSON.parse(a); ok = 'brokers=' + c.brokers.length; } catch (e) { ok = 'PARSE FAIL: ' + e.message + ' :: ' + a.slice(0, 160); }
    const cards = root.querySelectorAll('[data-calc-card]').length;
    const miss = [...root.querySelectorAll('[data-calc-card]')].map(el => ['[data-calc-month]','[data-calc-year]','[data-calc-month-sr]','[data-calc-year-sr]','[data-calc-rate]','[data-calc-est]','[data-calc-cta]','[data-calc-cta-t]','[data-calc-pay]','[data-chip]'].filter(s => !el.querySelector(s)).join(','));
    return JSON.stringify({ ok, cards, miss, qty: !!root.querySelector('[data-calc-qty]'), range: !!root.querySelector('[data-calc-range]') });
  }));
  await b.close();
})();
