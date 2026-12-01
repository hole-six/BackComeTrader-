// Interaction checks for T1 static pages. usage: node T1-interact2.cjs [base]
const { chromium } = require('playwright');
(async () => {
  const base = process.argv[2] || 'http://localhost:4301';
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); } catch (e) {} });
  const out = {}; const errs = [];
  const page = async (u) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(u + ' ' + e.message)); await p.goto(base + u, { waitUntil: 'load' }); await p.waitForTimeout(300); return p; };

  // rebate signup: validation + POST /api/consult
  let p = await page('/vi/dang-ky-hoan-phi');
  await p.click('.bcf-submit');
  out.signupErrors = await p.$$eval('.bcf-msg', (els) => els.map((e) => e.textContent));
  let posted = null; p.on('request', (r) => { if (r.url().includes('/api/consult')) posted = { method: r.method(), body: r.postDataJSON() }; });
  await p.fill('[name=name]', 'Nguyen Van A'); await p.fill('[name=email]', 'a@example.com'); await p.fill('[name=phone]', '0901234567'); await p.selectOption('[name=exchange]', 'Exness');
  out.errorsCleared = await p.$$eval('.bcf-msg', (els) => els.length);
  await p.click('.bcf-submit'); await p.waitForTimeout(1200);
  out.signupPosted = posted && { method: posted.method, keys: Object.keys(posted.body), exchange: posted.body.exchange, source: posted.body.source };
  out.signupAlert = await p.$eval('.bcf-alert', (e) => !e.hidden && e.textContent).catch(() => null);
  await p.close();

  // partner form
  p = await page('/vi/partner');
  let posted2 = null; p.on('request', (r) => { if (r.url().includes('/api/consult')) posted2 = r.postDataJSON(); });
  await p.check('input[name=partnerType][value=kol]', { force: true });
  await p.fill('form[data-partner-form] [name=name]', 'Tran B'); await p.fill('form[data-partner-form] [name=email]', 'b@example.com'); await p.fill('form[data-partner-form] [name=phone]', '0907654321');
  await p.click('form[data-partner-form] [type=submit]'); await p.waitForTimeout(3200);
  out.partnerPosted = posted2 && { exchange: posted2.exchange, page: posted2.page };
  out.partnerAlert = await p.$eval('form[data-partner-form] [data-alert]', (e) => !e.hidden && e.textContent).catch(() => null);
  await p.close();

  // brand copy button
  p = await page('/vi/brand-assets');
  const cb = p.locator('[data-cb]').first(); await cb.click(); await p.waitForTimeout(100);
  out.brandCopy = [await cb.evaluate((e) => e.classList.contains('is-cb-done')), await cb.locator('span[aria-hidden]').innerText(), await p.evaluate(() => navigator.clipboard.readText())];
  await p.close();

  // community tiktok load
  p = await page('/vi/cong-dong');
  const tb = p.locator('#tiktok .bc-cm-tt button').first();
  if (await tb.count()) { await tb.click(); await p.waitForTimeout(300); out.tiktok = [await p.locator('#tiktok blockquote.tiktok-embed').count(), await p.locator('script[src*="tiktok.com/embed.js"]').count()]; }
  await p.close();

  // forex carousel + popup + copy
  p = await page('/vi/forex');
  await p.locator('[data-go="3"]').scrollIntoViewIfNeeded(); await p.locator('[data-go="3"]').click(); await p.waitForTimeout(900);
  out.fxDot = await p.locator('.fx-dot.is-on').getAttribute('data-go');
  const pop = p.locator('[data-dialog^="fx-pop-"]').first(); await pop.scrollIntoViewIfNeeded(); await pop.click(); await p.waitForTimeout(200);
  out.fxPopup = await p.locator('dialog.fx-pop[open] .fx-pop__tr').count();
  await p.keyboard.press('Escape');
  await p.close();

  // legal print button + contact faq
  p = await page('/vi/risk-disclaimer');
  out.print = await p.locator('[data-print]').count();
  await p.close();
  p = await page('/vi/contact-us');
  const det = p.locator('main details').nth(1); await det.locator('summary').click(); out.contactFaq = await det.evaluate((e) => e.open);
  await p.close();

  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
