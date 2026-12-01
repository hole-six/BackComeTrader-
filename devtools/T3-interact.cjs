// T3: interaction + overflow checks on local build. node T3-interact.cjs [base=http://localhost:4303]
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:4303';
const routes = require('../docs/routes.json');
const list = (Array.isArray(routes) ? routes : routes.routes).filter((r) => r.ticket && r.ticket.startsWith('T3')).map((r) => r.path);
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  // drop the shell's disclaimer/cookie overlays (T0) so they do not intercept clicks
  p.on('load', () => p.evaluate(() => { const kill = () => document.querySelectorAll('#bcdc, .bc-dc-scrim, [class*=bc-ck], #bc-rb').forEach((n) => n.remove()); kill(); setTimeout(kill, 300); setTimeout(kill, 1000); }).catch(() => {}));

  // ---- Exness Turbo ----
  await p.goto(base + '/vi/exness-turbo', { waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);
  const cdLbl = await p.textContent('[data-cd-lbl]');
  const cdV = await p.$$eval('[data-cd-v]', (e) => e.map((x) => x.textContent));
  ok(/Kỳ Tháng 12\/2026/.test(cdLbl) && !cdV.includes('--'), `turbo countdown "${cdLbl.trim()}" ${cdV.join(':')}`);
  await p.locator('[data-turbo-gauge]').scrollIntoViewIfNeeded();
  await p.click('[data-gear="2"]'); await p.waitForTimeout(900);
  ok((await p.textContent('[data-pct]')) === '+3%' && /150/.test(await p.textContent('[data-example-out]')), `gauge gear 3 -> ${await p.textContent('[data-pct]')} / ${await p.textContent('[data-time]')}`);
  await p.click('[data-rev]'); await p.waitForTimeout(400);
  const mid = await p.textContent('[data-time]'); await p.waitForTimeout(2400);
  ok((await p.textContent('[data-time]')).startsWith('2:30'), `gauge rev sweep (mid ${mid}) settles at ${await p.textContent('[data-time]')}`);
  await p.$eval('[data-lots]', (el) => { el.value = 100; el.dispatchEvent(new Event('input', { bubbles: true })); });
  ok((await p.textContent('[data-rebate]')) === '$796.00' && (await p.textContent('[data-bonus]')) === '+$39.80' && (await p.textContent('[data-total]')) === '$835.80', `calc 100 lot std +5%: ${await p.textContent('[data-rebate]')} ${await p.textContent('[data-bonus]')} ${await p.textContent('[data-total]')}`);
  await p.click('[data-acct="pro"]'); await p.click('[data-tier="2"]');
  ok((await p.textContent('[data-rebate]')) === '$347.00' && (await p.textContent('[data-bonus]')) === '+$10.41', `calc pro +3%: ${await p.textContent('[data-rebate]')} ${await p.textContent('[data-bonus]')}`);
  await p.click('#tb-tab-have');
  ok(await p.isVisible('#tb-panel-have') && !(await p.isVisible('#tb-panel-fresh')) && (await p.evaluate(() => location.hash)) === '#chuyen-doi-tac', 'join tabs -> have + hash');
  await p.focus('#tb-tab-have'); await p.keyboard.press('ArrowLeft');
  ok(await p.isVisible('#tb-panel-fresh'), 'join tabs keyboard ArrowLeft');
  await p.click('#tb-panel-fresh [data-copy]'); await p.waitForTimeout(100);
  ok(await p.$eval('#tb-panel-fresh [data-copy]', (e) => e.classList.contains('is-done')), 'copy referral code');
  await p.click('.tb-board__more summary');
  ok(await p.isVisible('.tb-board__rest tbody tr'), 'leaderboard expand ranks 11+');
  await p.click('#tb-panel-fresh [data-yt]'); await p.waitForTimeout(300);
  ok(await p.$eval('[data-yt-dialog]', (d) => d.open && /youtube-nocookie\.com\/embed\/YRZq7vX2gkc/.test(d.innerHTML)), 'video dialog opens');
  await p.click('[data-yt-close]');
  ok(!(await p.$eval('[data-yt-dialog]', (d) => d.open)) && (await p.$eval('[data-yt-frame]', (f) => f.innerHTML)) === '', 'video dialog closes');
  const faq = p.locator('.tb-faq').nth(1); await faq.locator('summary').click();
  ok(await faq.evaluate((d) => d.open), 'turbo faq toggle');

  // ---- XM Lucky Draw ----
  await p.goto(base + '/vi/xm-lucky-draw', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  ok((await p.textContent('#ld-count-lbl')) === 'Chương trình đã kết thúc' && (await p.getAttribute('[data-ld]', 'data-phase')) === 'ended', 'lucky draw countdown phase ended');
  await p.click('label[for=ldjoin2]');
  ok(await p.isVisible('.ld-jpanel2') && !(await p.isVisible('.ld-jpanel1')), 'lucky draw join tabs');
  await p.click('.ld-copy'); await p.waitForTimeout(100);
  ok(await p.$eval('.ld-copy', (e) => e.classList.contains('is-ok')), 'lucky draw copy BCGLOBAL');
  await p.click('.ld-jpanel2 .ld-vid');
  ok(await p.isVisible('#ld-vbox') && /m54aacypP4Q/.test(await p.innerHTML('#ld-vbox-frame')), 'lucky draw video opens');
  await p.keyboard.press('Escape');
  ok(!(await p.isVisible('#ld-vbox')), 'lucky draw video Esc closes');

  // ---- LamboEA ----
  await p.goto(base + '/vi/lamboea', { waitUntil: 'networkidle' });
  await p.click('#lb-tab-tracker');
  ok(await p.isVisible('#lb-panel-tracker') && !(await p.isVisible('#lb-panel-terminal')), 'lamboea feature tab click');
  await p.keyboard.press('ArrowRight');
  ok(await p.isVisible('#lb-panel-accounts'), 'lamboea feature tab ArrowRight');
  await p.click('#lb-step-2'); await p.waitForTimeout(300);
  ok(await p.$eval('[data-shot="2"]', (i) => i.classList.contains('is-on') && getComputedStyle(i).opacity === '1'), 'lamboea agent step 3');
  await p.keyboard.press('ArrowDown');
  ok(await p.$eval('[data-shot="3"]', (i) => i.classList.contains('is-on')), 'lamboea agent ArrowDown');
  await p.goto(base + '/vi/lamboea/keltner-break', { waitUntil: 'networkidle' });
  const det = p.locator('.lbb-items details').first(); await det.locator('summary').click();
  ok(await det.evaluate((d) => d.open), 'bot risk item expands');

  // ---- Bonus ----
  await p.goto(base + '/vi/bonus/vantage-levelup-x3-diem-thuong', { waitUntil: 'networkidle' });
  const bf = p.locator('.pr-faq details').nth(1); await bf.locator('summary').click();
  ok(await bf.evaluate((d) => d.open), 'bonus faq toggle');
  ok(!(await p.isVisible('#bnp-mbar')), 'bonus mobile bar hidden on desktop');
  await p.setViewportSize({ width: 390, height: 844 });
  ok(await p.isVisible('#bnp-mbar') && !(await p.isVisible('.bn-aside')), 'bonus mobile bar visible at 390');

  // ---- overflow + console errors on every route ----
  for (const w of [375, 768, 1280, 1920]) {
    await p.setViewportSize({ width: w, height: 900 });
    for (const r of list) {
      const resp = await p.goto(base + r, { waitUntil: 'domcontentloaded' });
      const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (resp.status() !== 200 || o > 0) ok(false, `${r} @${w}: status ${resp.status()} overflow ${o}`);
    }
  }
  ok(errs.length === 0, 'no page errors ' + errs.slice(0, 3).join(' | '));
  console.log(list.length, 'routes checked; fails:', fails);
  await b.close();
  process.exitCode = fails ? 1 : 0;
})();
