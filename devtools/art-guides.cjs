// Tool guide screenshots: re-shoot every image in assets/img/tools/guide/ from OUR rebuilt gold tool pages
// (dist/, served by scripts/serve.mjs) at the original file's size, so the article HTML stays unchanged.
// Each shot = route + state (inputs, filters, fixed clock/time zone) + a box to crop + an optional focus element that
// gets the gold highlight frame and step badge (the source style), minus the old BACKCOM watermark/domain.
//
//   node art-guides.cjs [--base=http://localhost:4353] [--only=frag,frag] [--out=DIR]
//
// Crop: the box's width maps to the 1280 px output (shot at DPR 2, then scaled); the height follows the original's
// aspect ratio, centred on the focus element and clamped inside the box (or grown around it when the box is shorter).
// "fit: true" first picks the viewport width (760-1440) whose box aspect is closest to the original's.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const L = require('./art-lib.cjs');
const args = process.argv.slice(2);
const val = (n) => (args.find((a) => a.startsWith('--' + n + '=')) || '').split('=').slice(1).join('=');
const BASE = val('base') || 'http://localhost:4353';
const ONLY = val('only') ? val('only').split(',') : null;
const OUT = val('out');
const DIR = path.join(L.ROOT, 'assets/img/tools/guide');

const R = {
  lotsize: { vi: '/vi/tools/position-size-calculator', en: '/en/tools/position-size-calculator' },
  feargreed: { vi: '/vi/tools/chi-so-so-hai-tham-lam', en: '/en/tools/fear-greed-index' },
  sessions: { vi: '/vi/tools/gio-giao-dich-forex', en: '/en/tools/forex-market-hours' },
  econcal: { vi: '/vi/tools/economic-calendar', en: '/en/tools/economic-calendar' },
  candlestick: { vi: '/vi/tools/candlestick-patterns', en: '/en/tools/candlestick-patterns' },
};

// ---- state helpers ---------------------------------------------------------------------------------------------
const fill = async (p, sel, v) => { const el = p.locator(sel).first(); await el.fill(String(v)); await el.dispatchEvent('input'); await el.dispatchEvent('change'); await el.blur().catch(() => {}); };
const lot = (o) => async (p) => {
  if (o.sym) { await p.selectOption('#lot-sym', o.sym); await p.dispatchEvent('#lot-sym', 'change'); }
  if (o.bal != null) await fill(p, '#lot-bal', o.bal);
  if (o.risk != null) {
    const btn = p.locator('.lot-risk-btns button', { hasText: new RegExp('^\\s*' + String(o.risk).replace('.', '[.,]') + '\\s*%\\s*$') });
    if (await btn.count()) await btn.first().click(); else await fill(p, 'input[data-k=risk]', o.risk);
  }
  if (o.byPrice) { await p.locator('.lot-seg button').nth(1).click(); if (o.entry) await fill(p, 'input[data-k=entry]', o.entry); if (o.stop) await fill(p, 'input[data-k=stop]', o.stop); }
  if (o.pips != null) await fill(p, 'input[data-k=pips]', o.pips);
  if (o.rate != null) await fill(p, '#lot-rate', o.rate);
  await p.waitForTimeout(250);
};
const lotField = (n) => `.lot-form > .lot-f:nth-child(${n})`;
const ec = (o) => async (p) => {
  if (o.week === 'next') await p.locator('.ec-ctrl .ec-seg').first().locator('button').nth(2).click();
  if (o.week === 'today') await p.locator('.ec-ctrl .ec-seg').first().locator('button').nth(0).click();
  if (o.range) await p.locator('.ec-ctrl .ec-seg').first().locator('button').nth(3).click();
  if (o.impact) await p.locator('.ec-ctrl .ec-seg').nth(1).locator('button').nth(o.impact === 'high' ? 2 : 1).click();
  if (o.cur) await p.locator('.ec-curs button', { hasText: new RegExp('^\\s*' + o.cur + '\\s*$') }).first().click();
  await p.waitForTimeout(350);
};
const cs = (o) => async (p) => {
  if (o.group) await p.click(`.cs-g[data-group=${o.group}]`);
  if (o.q) { await p.fill('#cs-q', o.q); await p.dispatchEvent('#cs-q', 'input'); }
  await p.waitForTimeout(400);
};

// ---- shot list (file names vi / en, as the guides reference them) ---------------------------------------------
const S = [];
const add = (tool, names, o) => { for (const [lang, file] of Object.entries(names)) if (file) S.push({ tool, lang, file: file + '-1280.webp', ...o }); };

// position size calculator
add('lotsize', { vi: 'cong-cu-tinh-lot-nhap-so-du-tai-khoan', en: 'position-size-calculator-enter-account-balance' }, { box: '.lot-form', focus: lotField(1), badge: 1, setup: lot({ bal: 10000 }) });
add('lotsize', { vi: 'cong-cu-tinh-lot-chon-muc-rui-ro-1-phan-tram', en: 'position-size-calculator-choose-1-percent-risk' }, { box: '.lot-form', focus: lotField(2), badge: 2, setup: lot({ risk: 1 }) });
add('lotsize', { vi: 'cong-cu-tinh-lot-chon-usdjpy-nhap-gia-hien-tai', en: 'position-size-calculator-usdjpy-current-price' }, { box: '.lot-form', focus: '.lot-f:has(#lot-rate)', badge: 3, setup: lot({ sym: 'USDJPY', rate: '149.50' }) });
add('lotsize', { vi: 'cong-cu-tinh-lot-cat-lo-vang-theo-gia', en: 'position-size-calculator-gold-stop-by-price' }, { box: '.lot-form', focus: lotField(4), badge: 4, setup: lot({ sym: 'XAUUSD', byPrice: true, entry: '2650.00', stop: '2644.00' }) });
add('lotsize', { vi: 'cong-cu-tinh-lot-ket-qua-mac-dinh-0-20-lot', en: 'position-size-calculator-default-result-0-20-lots' }, { box: '.lot-out', focus: '.lot-out > div:nth-of-type(1)', badge: 5 });
add('lotsize', { vi: 'cong-cu-tinh-lot-canh-bao-duoi-0-01-lot', en: 'position-size-calculator-below-minimum-lot-warning' }, { box: '.lot-out', focus: '.lot-warnbox', badge: 6, setup: lot({ bal: 100, risk: 0.5, pips: 500 }) });
add('lotsize', { vi: 'cong-cu-tinh-lot-vi-du-eurusd-5000-usd-25-pip', en: 'position-size-calculator-example-eurusd-5000-25-pips' }, { box: '.lot-grid', fit: true, setup: lot({ sym: 'EURUSD', bal: 5000, risk: 1, pips: 25 }) });
add('lotsize', { vi: 'cong-cu-tinh-lot-vi-du-usdjpy-149-50-30-pip', en: 'position-size-calculator-example-usdjpy-149-50-30-pips' }, { box: '.lot-grid', fit: true, setup: lot({ sym: 'USDJPY', bal: 3000, risk: 1, pips: 30, rate: '149.50' }) });
add('lotsize', { vi: 'cong-cu-tinh-lot-vi-du-vang-60-pip-0-16-lot', en: 'position-size-calculator-example-gold-60-pips-0-16-lots' }, { box: '.lot-grid', fit: true, setup: lot({ sym: 'XAUUSD', bal: 10000, risk: 1, pips: 60 }) });

// fear & greed
add('feargreed', { vi: 'chi-so-so-hai-tham-lam-toan-canh-cong-cu', en: 'fear-greed-index-full-tool-overview' }, { box: '.fg', fit: true });
add('feargreed', { vi: 'chi-so-so-hai-tham-lam-dong-ho-thang-0-den-100', en: 'fear-greed-index-gauge-0-to-100-scale' }, { box: '.fg-card--gauge' });
add('feargreed', { vi: 'chi-so-so-hai-tham-lam-doc-con-so-tren-dong-ho', en: 'fear-greed-index-reading-on-the-gauge' }, { box: '.fg-card--gauge', focus: '.fg-read', badge: 1 });
add('feargreed', { vi: 'chi-so-so-hai-tham-lam-ngay-cua-so-lieu', en: 'fear-greed-index-data-date-line' }, { box: '.fg-card--gauge', focus: '.fg-read > :last-child', badge: 2 });
add('feargreed', { vi: 'chi-so-so-hai-tham-lam-so-sanh-bon-moc-thoi-gian', en: 'fear-greed-index-four-comparison-points' }, { box: '.fg-card--cmp', focus: '.fg-cmp', badge: 3 });
add('feargreed', { vi: 'chi-so-so-hai-tham-lam-chu-giai-nam-vung', en: 'fear-greed-index-five-zone-legend' }, { box: '.fg-card--cmp', focus: '.fg-legend', badge: 4 });
add('feargreed', { vi: 'chi-so-so-hai-tham-lam-xu-huong-bieu-do-30-ngay', en: 'fear-greed-index-30-day-trend-chart' }, { box: '.fg', focus: '.fg-hist', badge: 5, vw: 1000 });
add('feargreed', { vi: 'chi-so-so-hai-tham-lam-bieu-do-lich-su-30-ngay', en: 'fear-greed-index-30-day-history-chart' }, { box: '.fg-hist', pad: 0 });

// forex market hours (fixed clock; VI in Vietnam time, EN in UTC as the source shots)
const VN = 'Asia/Ho_Chi_Minh', UTC = 'UTC';
add('sessions', { vi: 'gio-giao-dich-forex-dai-24-gio-4-phien', en: 'forex-market-hours-24-hour-session-timeline' }, { box: '.bcs-timeline', focus: '.bcs-track', badge: 1, clock: '2026-11-10T14:30:00Z' });
add('sessions', { vi: 'gio-giao-dich-forex-muc-soi-dong-trung-phien', en: 'forex-market-hours-activity-strip-overlap' }, { box: '.bcs-timeline', focus: '.bcs-ov', badge: 2, clock: '2026-11-10T14:30:00Z' });
add('sessions', { vi: 'gio-giao-dich-forex-the-phien-dang-mo', en: 'forex-market-hours-session-cards-open-closed' }, { box: '.bcs-board', focus: '.bcs-cards', badge: 3, clock: '2026-11-10T14:30:00Z' });
add('sessions', { vi: 'gio-giao-dich-forex-chon-mui-gio', en: 'forex-market-hours-pick-time-zone' }, { box: '.bcs', focus: '.bcs-ctrl', badge: 4, clock: '2026-11-10T14:30:00Z', vw: 1100 });
add('sessions', { vi: 'gio-giao-dich-forex-bang-chi-tiet-trung-tam', en: 'forex-market-hours-market-details-table' }, { box: '.bcs-tblwrap', focus: '.bcs-scroll', badge: 5, clock: '2026-11-10T14:30:00Z', vw: 1000 });
add('sessions', { en: 'forex-market-hours-london-new-york-overlap-utc' }, { box: '.bcs-board', fit: true, clock: '2026-07-14T13:30:00Z', tz: UTC });
add('sessions', { vi: 'gio-giao-dich-forex-trung-phien-london-new-york' }, { box: '.bcs-board', fit: true, clock: '2026-07-14T13:30:00Z', tz: VN });
add('sessions', { en: 'forex-market-hours-sunday-weekly-open-countdown' }, { box: '.bcs-board', focus: '.bcs-card:nth-child(1)', badge: 1, clock: '2026-11-08T21:30:00Z', tz: UTC });
add('sessions', { vi: 'gio-giao-dich-forex-sang-thu-hai-truoc-gio-mo-tuan' }, { box: '.bcs-board', focus: '.bcs-card:nth-child(1)', badge: 1, clock: '2026-11-08T21:30:00Z', tz: VN });
add('sessions', { en: 'forex-market-hours-thin-hours-sydney-only' }, { box: '.bcs-board', clock: '2026-11-10T22:30:00Z', tz: UTC });
add('sessions', { vi: 'gio-giao-dich-forex-phien-a-sydney-tokyo' }, { box: '.bcs-board', clock: '2026-11-11T03:00:00Z', tz: VN });
add('sessions', { vi: 'gio-giao-dich-forex-thi-truong-nghi-cuoi-tuan', en: 'forex-market-hours-weekend-closed-notice' }, { box: '.bcs-tblwrap', focus: '.bcs-foot', badge: 1, clock: '2026-11-14T12:00:00Z', vw: 1000 });

// economic calendar (clock inside the snapshot; EN London time, VI Vietnam time)
const EC = '2026-11-11T09:00:00Z';
add('econcal', { vi: 'lich-kinh-te-chon-ngay-va-tuan-can-xem', en: 'economic-calendar-pick-days-and-weeks' }, { box: '.ec', vw: 960, focus: '.ec-strip', badge: 1, clock: EC });
add('econcal', { vi: 'lich-kinh-te-loc-chi-tin-tac-dong-cao', en: 'economic-calendar-high-impact-only-filter' }, { box: '.ec', vw: 960, focus: '.ec-ctrl .ec-seg:nth-child(2)', badge: 2, clock: EC, setup: ec({ impact: 'high', cur: 'USD' }) });
add('econcal', { vi: 'lich-kinh-te-chon-khoang-ngay-tuy-y', en: 'economic-calendar-custom-date-range' }, { box: '.ec', vw: 960, focus: '.ec-range', badge: 3, clock: EC, setup: ec({ range: true }) });
add('econcal', { vi: 'lich-kinh-te-doi-dong-tien-sang-eur', en: 'economic-calendar-switch-currency-to-eur' }, { box: '.ec', vw: 960, focus: '.ec-curs', badge: 4, clock: EC, setup: ec({ cur: 'EUR' }) });
add('econcal', { vi: 'lich-kinh-te-cot-thuc-te-du-bao-ky-truoc', en: 'economic-calendar-actual-forecast-previous-columns' }, { box: '.ec', vw: 960, focus: '.ec-hd', badge: 5, clock: EC, setup: ec({ impact: 'high' }) });
add('econcal', { en: 'economic-calendar-time-zone-line-local-date' }, { box: '.ec', vw: 960, focus: '.ec-tz', badge: 6, clock: EC });
add('econcal', { vi: 'lich-kinh-te-ten-su-kien-co-link-bai-pce-gdp' }, { box: '.ec', vw: 960, focus: '.ec-r a', badge: 6, clock: '2026-11-25T03:00:00Z', setup: ec({ impact: 'high', cur: 'USD' }) });
add('econcal', { vi: 'lich-kinh-te-gio-fed-va-tin-my-theo-gio-viet-nam', en: 'economic-calendar-fed-decision-and-us-data-times' }, { box: '.ec', fit: true, clock: '2026-12-08T03:00:00Z', setup: ec({ impact: 'high', cur: 'USD' }) });
add('econcal', { vi: 'lich-kinh-te-tin-tac-dong-cao-moi-dong-tien-tuan-sau', en: 'economic-calendar-high-impact-all-currencies-next-week' }, { box: '.ec', fit: true, clock: EC, setup: ec({ week: 'next', impact: 'high' }) });
add('econcal', { vi: 'lich-kinh-te-nfp-thuc-te-xanh-that-nghiep-do', en: 'economic-calendar-nfp-beat-unemployment-miss' }, { box: '.ec-d.t', fit: true, clock: '2026-12-04T16:00:00Z', setup: ec({ week: 'today', impact: 'high', cur: 'USD' }) });

// candlestick flashcards (the #nen-<slug> deep link opens the detail dialog)
add('candlestick', { vi: 'mo-hinh-nen-nhat-buoc-1-loc-nhom-dao-chieu-tang', en: 'candlestick-patterns-step-1-filter-bullish-reversal' }, { box: '.cs', focus: '.cs-groups', badge: 1, setup: cs({ group: 'bull' }) });
add('candlestick', { vi: 'mo-hinh-nen-nhat-buoc-2-tim-ten-goi-khac-pinbar', en: 'candlestick-patterns-step-2-search-pinocchio-bar' }, { box: '.cs', focus: '.cs-search', badge: 2, fit: true, setup: cs({ q: 'pinocchio' }) });
add('candlestick', { vi: 'mo-hinh-nen-nhat-buoc-3-mat-truoc-the-bua-nguoc', en: 'candlestick-patterns-step-3-inverted-hammer-card-front' }, { box: '.cs', focus: '#nen-bua-nguoc', badge: 3, setup: cs({ group: 'bull' }) });
add('candlestick', { en: 'candlestick-patterns-step-4-bullish-pin-bar-example-chart' }, { box: '[data-cs=dialog]', focus: '[data-cs=dialog] .cs-chartbox', badge: 4, hash: '#nen-pin-bar-tang' });
add('candlestick', { en: 'candlestick-patterns-step-5-bullish-pin-bar-trade-plan' }, { box: '[data-cs=dialog]', focus: '[data-cs=dialog] .cs-steps', badge: 5, hash: '#nen-pin-bar-tang' });
add('candlestick', { vi: 'mo-hinh-nen-nhat-buoc-4-bieu-do-vi-du-harami-tang' }, { box: '[data-cs=dialog]', focus: '[data-cs=dialog] .cs-chartbox', badge: 4, hash: '#nen-harami-tang' });
add('candlestick', { vi: 'mo-hinh-nen-nhat-buoc-5-huong-dan-vao-lenh-harami-tang' }, { box: '[data-cs=dialog]', focus: '[data-cs=dialog] .cs-steps', badge: 5, hash: '#nen-harami-tang' });
add('candlestick', { vi: 'mo-hinh-nen-nhat-nen-bua-bieu-do-va-nhan-dang', en: 'candlestick-patterns-hammer-chart-and-identification' }, { box: '[data-cs=dialog]', hash: '#nen-bua' });
add('candlestick', { en: 'candlestick-patterns-double-top-also-known-as-m-pattern' }, { box: '[data-cs=dialog]', hash: '#nen-hai-dinh' });
add('candlestick', { vi: 'mo-hinh-nen-nhat-vai-dau-vai-vien-co-va-muc-tieu' }, { box: '[data-cs=dialog]', hash: '#nen-vai-dau-vai' });
add('candlestick', { en: 'candlestick-patterns-bullish-harami-example-chart' }, { box: '[data-cs=dialog]', hash: '#nen-harami-tang' });
add('candlestick', { vi: 'mo-hinh-nen-nhat-tim-me-bong-con-ra-harami' }, { box: '.cs', focus: '.cs-search', badge: 1, fit: true, setup: cs({ q: 'mẹ bồng con' }) });

// ---- shooter ---------------------------------------------------------------------------------------------------
async function shoot(browser, enc, s) {
  const file = path.join(DIR, s.file);
  if (!fs.existsSync(file)) return { skip: 'missing original' };
  const { w: OW, h: OH } = L.dims(file);
  const A = OW / OH;
  const tz = s.tz || (s.lang === 'vi' ? VN : 'Europe/London');
  const ctx = await browser.newContext({ viewport: { width: s.vw || 1280, height: 900 }, deviceScaleFactor: 2, timezoneId: tz, locale: s.lang === 'vi' ? 'vi-VN' : 'en-GB', reducedMotion: 'reduce' });
  await ctx.route((u) => !/^https?:\/\/(localhost|127\.0\.0\.1)/.test(u.toString()), (r) => r.abort());
  await ctx.addInitScript(() => { try { const n = Date.now(); localStorage.setItem('bc_disc_v1', String(n)); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: n, analytics: false, marketing: false })); localStorage.setItem('bc_turbo_bar_until', String(n + 30 * 864e5)); } catch (e) {} });
  const p = await ctx.newPage();
  try {
    if (s.clock) await p.clock.setFixedTime(new Date(s.clock));
    await p.goto(BASE + R[s.tool][s.lang] + (s.hash || ''), { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(500);
    if (s.setup) await s.setup(p);
    await p.mouse.move(2, 2); await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
    await p.waitForSelector(s.box, { state: 'visible', timeout: 5000 });
    if (s.fit) {
      let best = null;
      for (let vw = 1440; vw >= 760; vw -= 20) {
        await p.setViewportSize({ width: vw, height: 900 });
        const r = await p.evaluate((b) => { const e = document.querySelector(b).getBoundingClientRect(); return e.width / e.height; }, s.box);
        const d = Math.abs(Math.log(r / A));
        if (!best || d < best.d) best = { vw, d };
      }
      await p.setViewportSize({ width: best.vw, height: 900 });
      await p.waitForTimeout(200);
    }
    // hide fixed / sticky chrome that is not part of the shot (header, chat buttons, risk bar, cookie bar)
    await p.evaluate((b) => {
      const box = document.querySelector(b);
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        if ((cs.position === 'fixed' || cs.position === 'sticky') && !el.contains(box) && !box.contains(el)) el.style.setProperty('visibility', 'hidden', 'important');
      }
      document.documentElement.style.scrollBehavior = 'auto';
    }, s.box);
    const geo = await p.evaluate(({ b, f }) => {
      const rr = (e) => { const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; };
      const box = document.querySelector(b);
      const fe = f ? document.querySelector(f) : null;
      return { box: rr(box), focus: fe ? rr(fe) : null, docH: document.documentElement.scrollHeight, fixed: getComputedStyle(box).position === 'fixed' || !!box.closest('[data-cs=dialog]') };
    }, { b: s.box, f: s.focus });
    if (s.focus && !geo.focus) throw new Error('focus not found: ' + s.focus);
    const pad = s.pad != null ? s.pad : 20;
    const bx = { x: geo.box.x - pad, y: geo.box.y - pad, w: geo.box.w + 2 * pad, h: geo.box.h + 2 * pad };
    const cw = bx.w, ch = cw / A;
    // with a focus: centre on it; without: keep the top of the box (titles, controls) in frame
    let y;
    if (ch <= bx.h) y = geo.focus ? Math.min(Math.max(geo.focus.y + geo.focus.h / 2 - ch / 2, bx.y), bx.y + bx.h - ch) : bx.y;
    else y = Math.max(0, bx.y + bx.h / 2 - ch / 2);
    const clip = { x: bx.x, y, width: cw, height: ch };
    if (s.focus) {
      await p.evaluate(({ r, n }) => {
        const o = document.createElement('div');
        o.setAttribute('data-art-hl', '');
        o.style.cssText = `position:absolute;left:${r.x - 6}px;top:${r.y - 6}px;width:${r.w + 12}px;height:${r.h + 12}px;border:3px solid #FFC72C;border-radius:14px;box-shadow:0 0 0 4px rgba(255,199,44,.16),0 0 26px rgba(255,199,44,.45);pointer-events:none;z-index:2147483646;box-sizing:border-box`;
        if (n) {
          const b = document.createElement('span');
          b.textContent = n;
          b.style.cssText = 'position:absolute;right:-15px;top:-15px;width:28px;height:28px;border-radius:50%;background:#FFC72C;color:#140F00;font:700 15px/28px "Be Vietnam Pro",system-ui,sans-serif;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.5)';
          o.appendChild(b);
        }
        document.body.appendChild(o);
      }, { r: geo.focus, n: s.badge });
    }
    let png;
    if (geo.fixed) {
      // a fixed dialog: shoot in viewport coordinates, with the viewport tall enough to show it whole
      await p.setViewportSize({ width: p.viewportSize().width, height: Math.ceil(Math.max(900, geo.box.h + 80)) });
      await p.waitForTimeout(250);
      const g2 = await p.evaluate((b) => { const r = document.querySelector(b).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, s.box);
      const h2 = g2.w / A;
      const fy = geo.focus ? await p.evaluate((f) => { const r = document.querySelector(f).getBoundingClientRect(); return r.top + r.height / 2; }, s.focus) : g2.y + g2.h / 2;
      let y2 = h2 <= g2.h ? (geo.focus ? Math.min(Math.max(fy - h2 / 2, g2.y), g2.y + g2.h - h2) : g2.y) : Math.max(0, g2.y + g2.h / 2 - h2 / 2);
      if (geo.focus) await p.evaluate(() => { const o = document.querySelector('[data-art-hl]'); if (o) { o.style.position = 'fixed'; } });
      if (geo.focus) await p.evaluate((f) => { const o = document.querySelector('[data-art-hl]'); const r = document.querySelector(f).getBoundingClientRect(); o.style.left = r.left - 6 + 'px'; o.style.top = r.top - 6 + 'px'; }, s.focus);
      png = await p.screenshot({ type: 'png', clip: { x: g2.x, y: y2, width: g2.w, height: h2 } });
    } else {
      png = await p.screenshot({ type: 'png', fullPage: true, clip });
    }
    const buf = await enc(png, { type: 'image/webp', q: 0.82, w: OW, h: OH });
    return { buf, w: OW, h: OH };
  } finally { await ctx.close(); }
}

(async () => {
  let list = S;
  if (ONLY) list = list.filter((s) => ONLY.some((o) => s.file.includes(o)));
  const covered = new Set(S.map((s) => s.file));
  const orphans = fs.readdirSync(DIR).filter((f) => !covered.has(f));
  if (orphans.length) console.log('no recipe for:', orphans.join(', '));
  const browser = await chromium.launch();
  const enc = await L.encoder(browser);
  const led = L.ledger('changed-guides');
  let ok = 0;
  for (const s of list) {
    try {
      const r = await shoot(browser, enc, s);
      if (r.skip) { console.log('skip', s.file, r.skip); continue; }
      const f = path.join(DIR, s.file);
      if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, s.file), r.buf); }
      else { const b0 = fs.statSync(f).size; L.backup(f); fs.writeFileSync(f, r.buf); led.note('/assets/img/tools/guide/' + s.file, 'guide', b0, r.buf.length); }
      ok++;
      console.log('ok', s.file, r.w + 'x' + r.h, Math.round(r.buf.length / 1024) + 'k');
    } catch (e) { console.log('FAIL', s.file, e.message.split('\n')[0]); }
  }
  if (!OUT) led.save();
  console.log(`done ${ok}/${list.length}`);
  await browser.close();
})();
