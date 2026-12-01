// T4-tools: exercise every interactive control on the local build (port 4304) and assert visible results.
const { chromium } = require('playwright');
const OUT = 'C:/Users/AnhDuong/AppData/Local/Temp/claude/a01f03656898f0cb/2b18a284-3f4a-4423-bffe-262e4ce32baa/scratchpad';
const B = 'http://localhost:4304';
const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Ho_Chi_Minh' });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const hide = () => p.addStyleTag({ content: '#bcdc,.bc-ck-bar{display:none!important}' }).catch(() => {});

  // ---- lot size ----
  await p.goto(B + '/vi/tools/position-size-calculator'); await hide();
  ok('lot default XAUUSD 10k 1% 50pip = 0.20', (await p.textContent('[data-out=lots]')) === '0.20');
  await p.selectOption('[data-k=sym]', 'EURUSD'); await p.fill('[data-k=balance]', '1000'); await p.fill('[data-k=pips]', '20');
  ok('lot EURUSD 1000 1% 20pip = 0.05', (await p.textContent('[data-out=lots]')) === '0.05', await p.textContent('[data-out=units]'));
  await p.click('[data-risk="3"]');
  ok('lot risk 3% -> riskHigh warning', /2%/.test(await p.textContent('[data-out=warn]')));
  await p.selectOption('[data-k=sym]', 'USDJPY');
  ok('lot USDJPY default rate 150: 1000 3% 20pip = 0.22', (await p.textContent('[data-out=lots]')) === '0.22', await p.textContent('[data-out=pipValue]'));
  await p.fill('[data-k=rate]', '');
  ok('lot USDJPY no rate -> warnRate', /USDJPY/.test(await p.textContent('[data-out=warn]')));
  await p.click('[data-mode=price]'); await p.selectOption('[data-k=sym]', 'XAUUSD'); await p.fill('[data-k=entry]', '2650'); await p.fill('[data-k=stop]', '2645');
  ok('lot by price XAU 1000 3% 5.00 dist = 0.06', (await p.textContent('[data-out=lots]')) === '0.06', await p.textContent('[data-out=stopDistance]'));

  // ---- economic calendar ----
  await p.goto(B + '/vi/tools/economic-calendar'); await hide(); await p.waitForTimeout(1500);
  const rowsVisible = () => p.$$eval('.ec-r:not([hidden])', (a) => a.filter((x) => x.closest('.ec-d') && !x.closest('.ec-d').hidden).length);
  const usdWeek = await rowsVisible();
  ok('econcal week rows (USD default)', usdWeek > 0, usdWeek);
  await p.click('[data-cur=all]'); const allWeek = await rowsVisible();
  ok('econcal all currencies shows more', allWeek > usdWeek, allWeek);
  await p.click('[data-imp=high]'); const high = await rowsVisible();
  ok('econcal high impact filter', high < allWeek && high > 0, high);
  ok('econcal high rows all red', await p.$$eval('.ec-d:not([hidden]) .ec-r:not([hidden]) .ec-i', (a) => a.every((x) => x.classList.contains('h'))));
  await p.click('[data-view=week2]'); await p.waitForTimeout(400);
  ok('econcal next week label', /→/.test(await p.textContent('[data-ec=weeklabel]')), await p.textContent('[data-ec=weeklabel]'));
  await p.click('[data-ec=prev]'); await p.click('[data-ec=prev]'); await p.waitForTimeout(400);
  ok('econcal prev week nav', (await p.$eval('[data-view=week]', (x) => x.classList.contains('is-on'))) === false);
  await p.click('[data-view=day]'); await p.waitForTimeout(300);
  ok('econcal today view: one day block', (await p.$$eval('.ec-d:not([hidden])', (a) => a.length)) <= 1);
  await p.click('[data-view=range]'); await p.waitForTimeout(300);
  ok('econcal range panel', await p.isVisible('[data-ec=range]'), await p.textContent('[data-ec=viewing]'));
  await p.click('.ec-day >> nth=2'); await p.waitForTimeout(300);
  ok('econcal click day', (await p.$$eval('.ec-day.is-on', (a) => a.length)) === 1);
  await p.screenshot({ path: OUT + '/int-ec.png' });

  // ---- sessions ----
  await p.goto(B + '/en/tools/forex-market-hours'); await hide(); await p.waitForTimeout(1500);
  const chip1 = await p.textContent('.bcs-now-chip');
  await p.selectOption('[data-bcs=tz]', 'Europe/London'); await p.waitForTimeout(300);
  const chip2 = await p.textContent('.bcs-now-chip');
  ok('sessions tz change moves clock', chip1 !== chip2, chip1 + ' -> ' + chip2);
  await p.click('.bcs-toggle'); await p.waitForTimeout(300);
  ok('sessions 12h toggle', /AM|PM/.test(await p.textContent('.bcs-now-chip')), await p.textContent('.bcs-now-chip'));
  ok('sessions table rows (en: 11)', (await p.$$eval('.bcs-tbl tbody tr', (a) => a.length)) === 11);
  ok('sessions 4 cards', (await p.$$eval('.bcs-card', (a) => a.length)) === 4);
  ok('sessions 96 activity bars', (await p.$$eval('.bcs-ov-bars span', (a) => a.length)) === 96);

  // ---- candlestick ----
  await p.goto(B + '/vi/tools/candlestick-patterns'); await hide();
  const vis = () => p.$$eval('[data-slug]:not([hidden])', (a) => a.length);
  ok('cs 53 cards', (await vis()) === 53);
  await p.click('[data-group=bull]'); ok('cs bull filter 16', (await vis()) === 16);
  await p.click('[data-group=all]'); await p.fill('[data-cs=q]', 'pinocchio'); ok('cs alias search pinocchio', (await vis()) >= 2, await vis());
  await p.fill('[data-cs=q]', 'búa'); ok('cs search búa', (await vis()) >= 2, await vis());
  await p.fill('[data-cs=q]', 'zzzz'); ok('cs empty message', await p.isVisible('[data-cs=empty]'));
  await p.fill('[data-cs=q]', '');
  await p.click('[data-slug=hai-day] > button');
  ok('cs dialog opens with chart', await p.isVisible('[data-cs=dialog] .bc-cs-big'));
  await p.screenshot({ path: OUT + '/int-cs.png' });
  await p.keyboard.press('Escape'); ok('cs Esc closes', !(await p.isVisible('[data-cs=dialog]')));
  await p.goto(B + '/vi/tools/candlestick-patterns#nen-bua'); await p.waitForTimeout(500);
  ok('cs deep link #nen-bua opens', await p.isVisible('[data-cs=dialog]'));

  // ---- account checker ----
  await p.goto(B + '/vi/tools/kiem-tra-tai-khoan'); await hide();
  await p.fill('[data-ac=value]', 'abc'); await p.click('[data-ac=submit]');
  ok('ac invalid email error', await p.isVisible('[data-ac=error]'), await p.textContent('[data-ac=error]'));
  await p.click('[data-broker=xm]');
  ok('ac XM label', /XM/.test(await p.textContent('[data-ac=label]')));
  await p.fill('[data-ac=value]', '310452852'); await p.click('[data-ac=submit]'); await p.waitForTimeout(1500);
  ok('ac live request off-origin (404) -> source error message', /lỗi|kết nối/.test(await p.textContent('[data-ac=status]')), await p.textContent('[data-ac=status]'));
  await p.click('[data-broker=icmarkets]'); await p.fill('[data-ac=value]', 'name@gmail.com'); await p.click('[data-ac=submit]'); await p.waitForTimeout(300);
  ok('ac manual broker -> chua-kiem result', (await p.getAttribute('.ac-res', 'data-state')) === 'chua-kiem', await p.textContent('.ac-dl'));
  await p.click('[data-kind=crypto]');
  ok('ac crypto tab 9 brokers', (await p.$$eval('[data-broker]', (a) => a.length)) === 9);
  await p.screenshot({ path: OUT + '/int-ac.png' });

  // ---- fear & greed + hub ----
  await p.goto(B + '/en/tools/fear-greed-index'); await p.waitForTimeout(2500);
  ok('fg gauge + 30 dots', (await p.$$eval('.fg-dot', (a) => a.length)) === 30);
  await p.goto(B + '/vi/tools'); await p.waitForTimeout(2000);
  ok('hub market-now sessions', (await p.$$eval('.mn-s', (a) => a.length)) === 4, await p.textContent('[data-mn=next]'));
  ok('hub next news', !/Đang tải/.test(await p.textContent('[data-mn=news]')), await p.textContent('[data-mn=news]'));
  ok('hub chart card link', (await p.$$eval('a[href="/vi/tools/chart"]', (a) => a.length)) >= 1);

  console.log(results.join('\n'));
  console.log('page errors:', errs.length ? errs.join(' | ') : 'none');
  await b.close();
})();
