// Interaction + error checks on local pages. node T2-check.cjs [base]
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:4302';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({v:1,analytics:false,ads:false,ts:Date.now()})); localStorage.setItem('bc_riskbar_v1', String(Date.now())); localStorage.setItem('bc_turbo_bar_until', String(Date.now()+864e5)); } catch (e) {} });
    if (ctx.setDefaultTimeout) ctx.setDefaultTimeout(8000);
    await ctx.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#bc-rb,#bc-ck-root,.bc-ck-bar{display:none!important}'; document.head.appendChild(s); }); });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  p.on('requestfailed', (r) => { if (!/api\//.test(r.url())) errs.push('REQFAIL ' + r.url()); });
  p.on('response', (r) => { if (r.status() >= 400 && !/api\//.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
  const log = (...a) => console.log(...a);
  // forex detail
  await p.goto(base + '/vi/broker/exness', { waitUntil: 'networkidle' });
  const calc = p.locator('.bk4-calc');
  log('calc big', await calc.locator('.bk4-big').textContent());
  await calc.locator('[data-lots="50"]').click(); await p.waitForTimeout(500);
  log('50 lots big', await calc.locator('.bk4-big').textContent());
  await calc.locator('[data-tier="pro"]').click(); await p.waitForTimeout(500);
  log('pro big', await calc.locator('.bk4-big').textContent(), await calc.locator('.bk4-formula').textContent());
  await calc.locator('button[role=combobox]').nth(1).click();
  await calc.locator('.bk4-menu[data-open] li').nth(1).click(); await p.waitForTimeout(500);
  log('XAG big', await calc.locator('.bk4-big').textContent());
  await calc.locator('[data-num]').fill('123'); await p.waitForTimeout(500);
  log('123 lots', await calc.locator('.bk4-big').textContent(), await calc.locator('.bk4-bubble').textContent());
  await p.locator('label[for=bk2g2]').click();
  log('tab2 visible', await p.locator('.bk2-gpanel2').isVisible());
  // copy
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await p.locator('#bk2-cta [data-copy]').click(); await p.waitForTimeout(150);
  log('copy label', await p.locator('#bk2-cta .bk2-copy-lbl').textContent());
  // stars
  await p.locator('.peek-rating__star').nth(3).click();
  log('rated', await p.evaluate(() => localStorage.getItem('bc_rate_/vi/broker/exness')));
  // read more
  await p.locator('label[for=bk2-more]').click().catch(() => {});
  log('more checked', await p.locator('#bk2-more').isChecked());
  // hub
  await p.goto(base + '/vi/broker', { waitUntil: 'networkidle' });
  const rows = () => p.locator('.bkh-row .' + 'bkh-row a').count();
  log('hub rows', await p.locator('li.bkh-row').count());
  await p.locator('[data-sort="gold"]').click();
  log('gold sort first', await p.locator('li.bkh-row [data-a=name] a').first().textContent());
  await p.locator('[data-filter="dep"]').click();
  log('dep filter rows', await p.locator('li.bkh-row').count());
  await p.locator('[data-filter="dep"]').click();
  await p.locator('[data-normal]').click();
  log('normal HFM gold', await p.locator('li.bkh-row:has-text("HFM") [data-a=gold]').first().textContent());
  await p.locator('[data-q]').fill('xm');
  log('search xm rows', await p.locator('li.bkh-row').count());
  await p.locator('[data-q]').fill('');
  await p.locator('[data-sel]').nth(0).click(); await p.locator('[data-sel]').nth(1).click();
  await p.locator('[data-cmp-open]').click();
  log('cmp cards', await p.locator('#hub-cmp a').count());
  await p.locator('[data-l="200"]').click();
  log('fxcalc first', await p.locator('ol[aria-live] li').first().textContent());
  // crypto hub
  await p.goto(base + '/en/exchange', { waitUntil: 'networkidle' });
  log('cx rows', await p.locator('li.bkh-row').count());
  await p.locator('[data-sort="total"]').click();
  log('cx total first', await p.locator('li.bkh-row [data-a=name] a').first().textContent());
  await p.locator('#cx-vol').evaluate((e) => { e.value = '9'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.locator('[data-rk="spot"]').click();
  log('cxcalc dl', (await p.locator('dl[aria-live]').textContent()).slice(0, 120));
  // crypto detail
  await p.goto(base + '/en/exchange/okx', { waitUntil: 'networkidle' });
  await p.locator('.bk4-calc [data-v="10000000"]').click(); await p.waitForTimeout(500);
  log('okx calc', await p.locator('.bk4-calc .bk4-big').textContent());
  // compare page sort
  await p.goto(base + '/vi/so-sanh-hoan-phi-cac-san', { waitUntil: 'networkidle' });
  const first = () => p.locator('.bct-tool tbody tr').first().textContent();
  log('cmp first', (await first()).slice(0, 30));
  await p.locator('.bct-tool thead th button').first().click();
  log('cmp after name sort', (await first()).slice(0, 30));
  await p.locator('.bct-tool thead th button').nth(2).click();
  log('cmp after score sort', (await first()).slice(0, 30));
  log('ERRORS', errs.length ? '\n' + [...new Set(errs)].join('\n') : 'none');
  await b.close();
})();
