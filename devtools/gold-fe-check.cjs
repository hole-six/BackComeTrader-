// Gold hub front-end check: 1440 + 390, light + dark, console errors, horizontal scroll, and the interactive parts
// (sorting, brand / region filters, unit toggle, converter, chart tabs + ranges, live tick, Telegram link).
// Usage: node devtools/gold-fe-check.cjs <base url> <screenshot dir> [--quick] [--paths=/vi/gia-vang,/en/gold-price]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const base = (process.argv[2] || 'http://localhost:4321').replace(/\/$/, '');
const shots = path.resolve(process.argv[3] || 'gold-shots');
const quick = process.argv.includes('--quick');
const pathsArg = process.argv.find((a) => a.startsWith('--paths='));
const PATHS = pathsArg ? pathsArg.slice(8).split(',') : ['/vi/gia-vang', '/en/gold-price'];
fs.mkdirSync(shots, { recursive: true });
const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '  ok  ' : '  FAIL ') + m); };

(async () => {
  const browser = await chromium.launch();
  for (const p of PATHS) {
    for (const width of [1440, 390]) {
      for (const theme of ['dark', 'light']) {
        if (quick && theme === 'light' && width === 1440 && p !== PATHS[0]) continue;
        const ctx = await browser.newContext({ viewport: { width, height: width > 800 ? 900 : 844 }, deviceScaleFactor: 1 });
        await ctx.addInitScript((t) => { try { localStorage.setItem('bc-theme', t); localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); } catch (e) {} }, theme);
        const page = await ctx.newPage();
        const errs = [];
        page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) errs.push(m.text()); });
        // site-wide calls every page makes (auth, brokers, announcement) are not part of this page; anything else failing is
        page.on('response', (r) => { if (r.status() >= 400 && !/\/api\/(auth\/me|public\/brokers|public\/announcement)/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
        page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
        const tag = `${p.split('/')[1]}-${width}-${theme}`;
        console.log(`\n${p} @${width} ${theme}`);
        await page.goto(base + p, { waitUntil: 'load' });
        await page.waitForFunction(() => /\d/.test((document.querySelector('[data-gd="sjc-sell"]') || {}).textContent || '') || document.querySelector('[data-gd="status"][data-state]'), null, { timeout: 8000 }).catch(() => {});
        await page.waitForTimeout(600);
        const hs = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        ok(hs <= 0, `no horizontal scroll (${hs}px)`);
        const sjc = await page.textContent('[data-gd="sjc-sell"]');
        ok(/\d/.test(sjc), `hero SJC sell filled: ${sjc}`);
        // scroll through so lazy parts load
        for (const id of ['#bang-gia', '#bieu-do', '#quy-doi', '#tin-vang', '#hoi-dap']) { await page.locator(id).scrollIntoViewIfNeeded(); await page.waitForTimeout(250); }
        await page.waitForTimeout(1500);
        const rows = await page.locator('.gd-tbl tbody tr').count();
        ok(rows > 3, `table rows: ${rows}`);
        if (theme === 'dark') {
          // sort by sell desc
          await page.locator('[data-gd="tables"] .gd-brand').first().locator('[data-sort="sell"]').click();
          const sells = await page.$$eval('.gd-brand:first-child .gd-td--sell', (els) => els.map((e) => e.textContent));
          const nums = sells.map((s) => +s.replace(/\D/g, '')).filter(Boolean);
          ok(nums.every((v, i) => i === 0 || nums[i - 1] >= v), `sorted desc by sell: ${sells.join(' | ')}`);
          await page.locator('.gd-brand:first-child [data-sort="sell"]').click();
          const sells2 = (await page.$$eval('.gd-brand:first-child .gd-td--sell', (els) => els.map((e) => +e.textContent.replace(/\D/g, '')))).filter(Boolean);
          ok(sells2.every((v, i) => i === 0 || sells2[i - 1] <= v), 'sorted asc after 2nd click');
          // unit toggle
          const luongSell = +(await page.textContent('.gd-brand:first-child .gd-td--sell')).replace(/\D/g, '');
          await page.click('[data-unit="chi"]');
          const chiSell = await page.textContent('.gd-brand:first-child .gd-td--sell');
          ok(+chiSell.replace(/\D/g, '') * 10 === luongSell, `chỉ unit price: ${chiSell} (lượng ${luongSell})`);
          await page.click('[data-unit="luong"]');
          // brand filter
          await page.click('[data-brand="btmc"]');
          const brandsShown = await page.locator('.gd-brand').count();
          ok(brandsShown === 1, `brand filter → ${brandsShown} table`);
          await page.click('[data-brand=""]');
          await page.selectOption('[data-gd="region"]', 'HN');
          const regs = await page.$$eval('.gd-td--region', (els) => [...new Set(els.map((e) => e.textContent))]);
          ok(regs.length === 1, `region filter → ${regs.join(',')}`);
          await page.selectOption('[data-gd="region"]', '');
          const off = await page.locator('.gd-brand--off').count();
          ok(off >= 1, `ok:false brand note shown (${off})`);
          // converter: 2.5 chỉ at SJC sell 137.5M = 34,375,000
          await page.fill('[data-gd="amount"]', p.startsWith('/vi') ? '2,5' : '2.5');
          await page.selectOption('[data-gd="from"]', 'chi');
          const vnd = await page.textContent('[data-gd="out-vnd"]');
          ok(vnd.replace(/\D/g, '') === '34375000', `converter 2.5 chỉ → ${vnd}`);
          const g = await page.textContent('[data-gd="out-gram"]');
          ok(/9[.,]375/.test(g), `converter grams → ${g}`);
          await page.selectOption('[data-gd="basis"]', 'world');
          const wv = await page.textContent('[data-gd="basis-price"]');
          ok(/\d/.test(wv), `world basis price ${wv}`);
          await page.selectOption('[data-gd="from"]', 'luong');
          await page.fill('[data-gd="amount"]', '1');
          // chart
          await page.locator('#bieu-do').scrollIntoViewIfNeeded();
          await page.waitForFunction(() => document.querySelector('[data-gd="legend"]') && document.querySelector('[data-gd="legend"]').textContent.length > 5, null, { timeout: 15000 }).catch(() => {});
          const leg = await page.textContent('[data-gd="legend"]');
          ok(/\d/.test(leg), `chart legend: ${leg.slice(0, 80)}`);
          ok(await page.locator('[data-gd="cv"] canvas').count() > 0, 'chart canvas drawn');
          for (const r of ['7D', '1Y', 'ALL', '1M']) { await page.click(`[data-range="${r}"]`); await page.waitForTimeout(250); }
          await page.click('[data-tab="world"]'); await page.waitForTimeout(500);
          const leg2 = await page.textContent('[data-gd="legend"]');
          ok(/XAU/.test(leg2), `world tab legend: ${leg2.slice(0, 60)}`);
          await page.click('[data-tab="cmp"]'); await page.waitForTimeout(500);
          const leg3 = await page.locator('[data-gd="legend"] .gd-leg').count();
          ok(leg3 >= 4, `compare tab legend items: ${leg3}`);
          await page.click('[data-tab="dom"]'); await page.waitForTimeout(400);
          const opts = await page.locator('[data-gd="series"] option').count();
          ok(opts >= 3, `series options from index: ${opts}`);
          await page.selectOption('[data-gd="series"]', 'btmc-ring'); await page.waitForTimeout(500);
          ok(/\d/.test(await page.textContent('[data-gd="legend"]')), 'series switch draws');
          await page.selectOption('[data-gd="series"]', 'pnj-sjc-hcm');
          // news + summary + telegram
          const news = await page.locator('.gd-nw').count();
          ok(news > 0 && news <= 8, `news items: ${news}`);
          ok(await page.isVisible('[data-gd="summary"]'), 'summary visible');
          const tg = await page.getAttribute('[data-gd="tg"]', 'href');
          ok(/^https:\/\/t\.me\//.test(tg), `telegram href ${tg}`);
          // live tick (SSE via proxy)
          const live = await page.waitForFunction(() => { const l = document.querySelector('[data-gd-live]'); return l && !l.hidden; }, null, { timeout: 12000 }).then(() => true, () => false);
          ok(live, 'live XAU/USD tick arrived (SSE)');
          await page.locator('#bieu-do').scrollIntoViewIfNeeded();
          await page.waitForTimeout(300);
        }
        const hs2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        ok(hs2 <= 0, `no horizontal scroll after interaction (${hs2}px)`);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(300);
        await page.screenshot({ path: path.join(shots, `${tag}-top.png`) });
        await page.screenshot({ path: path.join(shots, `${tag}-full.png`), fullPage: true });
        ok(errs.length === 0, `console errors: ${errs.length ? errs.join(' || ') : 'none'}`);
        await ctx.close();
      }
    }
  }
  await browser.close();
  console.log(fails.length ? `\n${fails.length} FAIL(S)` : '\nALL OK');
  process.exit(fails.length ? 1 : 0);
})();
