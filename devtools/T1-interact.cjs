// Interaction checks for the local T1 homepage. usage: node T1-interact.cjs [base] [lang]
const { chromium } = require('playwright');
(async () => {
  const base = process.argv[2] || 'http://localhost:4301'; const lang = process.argv[3] || 'vi';
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_riskbar_v1', '1'); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); } catch (e) {} });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push('pageerror ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
  const bad = []; p.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(base)) bad.push(r.status() + ' ' + r.url()); });
  await p.goto(base + '/' + lang, { waitUntil: 'networkidle' });
  const out = {};
  const txt = (s) => p.locator(s).first().innerText();
  out.calc0 = [await txt('[data-calc-month]'), await txt('[data-calc-year]'), await txt('[data-calc-cta-t]'), await p.locator('.bcx-lines path').count()];
  await p.locator('[data-chip]').nth(1).click(); await p.waitForTimeout(900);
  out.calcChip1 = [await txt('[data-calc-month]'), await txt('[data-calc-rate]'), await txt('[data-calc-cta-t]')];
  await p.locator('[data-calc-range]').fill(lang === 'vi' ? '200' : '80'); await p.waitForTimeout(900);
  out.calcRange = [await txt('[data-calc-qty]'), await txt('[data-calc-month]'), await txt('[data-calc-year]')];
  // compare
  await p.locator('[data-lots="200"]').click();
  out.cmp200 = [await txt('[data-cmp-scale]'), await txt('[data-cmp-month]'), await txt('[data-cmp-year]'), await txt('[data-cmp-miss]')];
  // exchange picker
  const panel = p.locator('[data-market-panel]:not([hidden])');
  await panel.locator('[data-pick-card]').nth(2).click();
  out.exCard = await panel.locator('.xp-card:not([hidden]) .xp-card__name h3').innerText();
  await panel.locator('.xp-card:not([hidden]) [data-tab="have"]').click();
  out.haveVisible = await panel.locator('.xp-card:not([hidden]) [data-panel="have"]').isVisible();
  const picks = panel.locator('.xp-card:not([hidden]) [data-pick]');
  out.pickCount = await picks.count();
  if (out.pickCount > 1) { await picks.nth(0).click(); out.variantShown = await panel.locator('.xp-card:not([hidden]) [data-variant]:not([hidden])').getAttribute('data-variant'); }
  const cf = panel.locator('.xp-card:not([hidden]) [data-panel="have"] .bc-cf-copy').first();
  if (await cf.count()) { await cf.click(); await p.waitForTimeout(100); out.cfDone = await cf.evaluate((e) => e.classList.contains('is-done')); }
  // copy code on first card
  await panel.locator('[data-pick-card]').nth(0).click();
  out.tabPersist = await panel.locator('.xp-card:not([hidden]) [data-panel="have"]').isVisible();
  await panel.locator('.xp-card:not([hidden]) [data-tab="fresh"]').click();
  const chip = panel.locator('.xp-card:not([hidden]) [data-copy-code]').first();
  await chip.click(); await p.waitForTimeout(150);
  out.copy = [await chip.evaluate((e) => e.classList.contains('is-done')), await chip.locator('.xp-code__txt').innerText(), await p.evaluate(() => navigator.clipboard.readText().catch(() => 'n/a'))];
  // video dialog
  const vb = panel.locator('.xp-card:not([hidden]) [data-video]:not([hidden])').first();
  if (await vb.count()) { await vb.click(); await p.waitForTimeout(200); out.video = [await p.locator('#xp-video').evaluate((d) => d.open), await p.locator('#xp-video iframe').getAttribute('src')]; await p.keyboard.press('Escape'); out.videoClosed = !(await p.locator('#xp-video').evaluate((d) => d.open)); }
  // link picker dialog (Vantage)
  await panel.locator('[data-pick-card]').nth(2).click();
  await panel.locator('.xp-card:not([hidden]) [data-tab="fresh"]').click();
  out.tabShared = await panel.locator('.xp-card:not([hidden]) [data-panel="fresh"]').isVisible();
  const lp = panel.locator('.xp-card:not([hidden]) [aria-haspopup="dialog"]').first();
  if (await lp.count()) { await lp.click(); await p.waitForTimeout(200); out.lpOpen = await p.locator('dialog[open] .xp-lp__row').count(); await p.keyboard.press('Escape'); }
  // market tab
  const mk = p.locator('[data-market]');
  if (await mk.count() > 1) { await mk.nth(1).click(); out.market2 = await p.locator('[data-market-panel]:not([hidden])').getAttribute('data-market-panel'); await mk.nth(0).click(); }
  // faq more
  out.faqHiddenBefore = await p.locator('.fq-item[hidden]').count();
  await p.locator('[data-faq-more]').click(); out.faqHiddenAfter = await p.locator('.fq-item[hidden]').count();
  await p.locator('.fq-item').nth(1).locator('summary').click(); out.faq2open = await p.locator('.fq-item').nth(1).evaluate((d) => d.open);
  // horizontal overflow
  out.overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  // mobile sticky
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300);
  await p.evaluate(() => window.scrollTo({ top: document.getElementById('bc-hero').offsetHeight + 400, behavior: 'instant' })); await p.waitForTimeout(600);
  out.stickyOn = await p.locator('[data-sticky-cta]').evaluate((e) => e.classList.contains('is-on'));
  out.overflowMobile = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  out.errors = errs; out.bad = bad;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
