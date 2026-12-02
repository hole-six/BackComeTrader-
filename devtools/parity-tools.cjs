// parity-tools: drives the LOCAL dist pages of the /tools area with Playwright and checks every automatable obligation of
// docs/research/rea/tools/LEDGER.md plus all 142 vectors of test-vectors.json through the real UI (fill, click, read back).
// Builds nothing. Serve dist first:  node scripts/serve.mjs 4324   then (from devtools/):  node parity-tools.cjs [--only=psc,econ,...]
// Network policy: every request to backcom.io / cloudflare is aborted; /api/* calls are answered by route mocks (never real).
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const BASE = process.env.BASE || 'http://localhost:4324';
const ROOT = path.join(__dirname, '..');
const R = (p) => path.join(ROOT, p);
const TV = JSON.parse(fs.readFileSync(R('docs/research/rea/tools/test-vectors.json'), 'utf8'));
const MSG = { en: require(R('src/data/tools/messages.en.json')), vi: require(R('src/data/tools/messages.vi.json')) };
const ACC = { en: require(R('src/data/tools/account.en.json')), vi: require(R('src/data/tools/account.vi.json')) };
const ECON_INITIAL = JSON.parse(fs.readFileSync(R('docs/research/rea/tools/econ-initial-en.json'), 'utf8'));
const FNG31 = JSON.parse(fs.readFileSync(R('docs/research/rea/tools/api/fng-limit31.json'), 'utf8'));
const ECON_API_SAMPLE = JSON.parse(fs.readFileSync(R('docs/research/rea/tools/api/econcal-en-2026-12-01_07.json'), 'utf8'));
const ONLY = ((process.argv.find((a) => a.startsWith('--only=')) || '').slice(7) || '').split(',').filter(Boolean);
const want = (s) => !ONLY.length || ONLY.includes(s);
const vec = (f) => TV.vectors.filter((v) => v.feature === f);

const results = [];
let vectorsRun = 0, vectorsPassed = 0;
function check(id, pass, detail = '', isVector = false) {
  results.push({ id, pass: !!pass, detail });
  if (isVector) { vectorsRun++; if (pass) vectorsPassed++; }
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${id}${!pass && detail ? '  -- ' + String(detail).slice(0, 400) : ''}`);
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const T0_KEYS = new Set(['bc-theme', 'bc_consent_v1', 'bc_turbo_bar_until', 'bc_disc_v1']);

async function guard(ctx) {
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (/(^|\.)backcom\.io$/.test(u.hostname) || /cloudflare\.com$/.test(u.hostname) || /google(tagmanager|-analytics)\.com$/.test(u.hostname)) return route.abort();
    return route.continue();
  });
}
async function newCtx(browser, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: o.tz || 'Asia/Ho_Chi_Minh', locale: o.locale || 'en-US', reducedMotion: o.reducedMotion || 'no-preference' });
  await guard(ctx);
  // T0 overlays (disclaimer dialog, cookie bar, turbo bar) are dismissed the way a returning visitor has them
  await ctx.addInitScript(() => {
    try {
      const n = Date.now();
      localStorage.setItem('bc_disc_v1', String(n));
      localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: n, analytics: false, marketing: false }));
      localStorage.setItem('bc_turbo_bar_until', String(n + 30 * 864e5));
    } catch (e) { /* ignore */ }
  });
  return ctx;
}
async function storageClean(page, id) {
  const keys = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
  const bad = keys.filter((k) => !T0_KEYS.has(k));
  check(id, bad.length === 0, `tool storage keys: ${bad.join(',')}`);
}

// ------------------------------------------------------------------------------------------------ position size calculator
async function psc(browser) {
  const ctx = await newCtx(browser);
  const page = await ctx.newPage();
  const url = `${BASE}/en/tools/position-size-calculator`;
  const M = MSG.en.lotsize;
  const WARN = { balance: 'warnBalance', risk: 'warnRisk', stopLoss: 'warnStopLoss', rate: 'warnRate', belowMin: 'warnBelowMin', riskHigh: 'warnRiskHigh' };
  const root = '[data-lot-root]';
  const q = (s) => page.locator(`${root} ${s}`);
  const read = () => page.evaluate(() => {
    const t = (s) => (document.querySelector(s) || {}).textContent || '';
    return { lotsText: t('[data-out=lots]'), unitText: t('[data-out=units]'), warn: t('[data-out=warn]').trim(), riskAmount: t('[data-out=riskAmount]'), pipValue: t('[data-out=pipValue]'), stopDistance: t('[data-out=stopDistance]'), lossIfStopped: t('[data-out=lossIfStopped]') };
  });
  await page.goto(url);
  // L9 instrument order, L10 defaults
  const opts = await q('[data-k=sym] option').evaluateAll((o) => o.map((x) => x.value));
  check('L9 instrument select order', eq(opts, ['EURUSD', 'GBPUSD', 'AUDUSD', 'NZDUSD', 'USDJPY', 'USDCHF', 'USDCAD', 'XAUUSD']), opts.join(','));
  const def = await page.evaluate(() => { const v = (s) => document.querySelector(s).value; return { sym: v('[data-k=sym]'), bal: v('[data-k=balance]'), risk: v('[data-k=risk]'), pips: v('[data-k=pips]'), entry: v('[data-k=entry]'), stop: v('[data-k=stop]'), mode: document.querySelector('[data-mode=pip]').getAttribute('aria-pressed') }; });
  check('L10 defaults XAUUSD / 10,000 / 1 / pip / 50 / empty entry+stop', eq(def, { sym: 'XAUUSD', bal: '10,000', risk: '1', pips: '50', entry: '', stop: '', mode: 'true' }), JSON.stringify(def));
  // vectors (fresh page each: the rate map starts as {USDJPY:"150.00"})
  for (const [i, v] of vec('position-size-calculator').entries()) {
    await page.goto(url);
    const inp = v.input;
    await q('[data-k=sym]').selectOption(inp.symbol);
    await q(`[data-mode=${inp.mode}]`).click();
    await q('[data-k=balance]').fill(inp.balance);
    await q('[data-k=risk]').fill(inp.risk);
    if (inp.mode === 'pip') await q('[data-k=pips]').fill(inp.pips);
    else { await q('[data-k=entry]').fill(inp.entry); await q('[data-k=stop]').fill(inp.stop); }
    if ('rate' in inp) await q('[data-k=rate]').fill(inp.rate);
    await q('[data-k=risk]').focus();
    const got = await read(), e = v.expected;
    const expWarn = e.warning ? M[WARN[e.warning]].replace('{symbol}', inp.symbol) : '';
    const exp = { lotsText: e.lotsText, unitText: e.unitText, warn: expWarn, riskAmount: e.riskAmount, pipValue: e.pipValue, stopDistance: e.stopDistance, lossIfStopped: e.lossIfStopped };
    check(`TV psc#${i + 1} ${v.name}`, eq(got, exp), `got ${JSON.stringify(got)} exp ${JSON.stringify(exp)}`, true);
  }
  // parser vectors through the inputs: balance via risk 100% -> risk amount; percent via balance 100; pips via stop distance; rate via USDJPY lots
  const money = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  for (const [i, v] of vec('position-size-calculator/parse').entries()) {
    await page.goto(url);
    const { value, kind } = v.input, x = v.expected;
    let got, exp;
    if (kind === 'balance') {
      await q('[data-k=risk]').fill('100'); await q('[data-k=balance]').fill(value);
      got = (await read()).riskAmount; exp = money(x);
    } else if (kind === 'percent') {
      await q('[data-k=balance]').fill('100'); await q('[data-k=risk]').fill(value);
      got = (await read()).riskAmount; exp = money(x);
    } else if (kind === 'pips') {
      await q('[data-k=pips]').fill(value);
      const r = await read();
      got = x > 0 ? r.stopDistance : r.warn; exp = x > 0 ? `${x} pip` : M.warnStopLoss;
    } else {
      await q('[data-k=sym]').selectOption('USDJPY'); await q('[data-k=balance]').fill('10000'); await q('[data-k=pips]').fill('10'); await q('[data-k=rate]').fill(value);
      const pv = 0.01 * 1e5 / x, lots = Math.floor(100 * (100 / (10 * pv))) / 100;
      const r = await read(); got = [r.lotsText, r.pipValue]; exp = [lots.toFixed(2), money(pv * lots)];
    }
    check(`TV psc-parse#${i + 1} ${JSON.stringify(v.input)}`, eq(got, exp), `got ${JSON.stringify(got)} exp ${JSON.stringify(exp)}`, true);
  }
  // L14 a11y of result region
  await page.goto(url);
  const a11y = await page.evaluate(() => { const live = document.querySelector('[data-out=lots]').parentElement; const w = document.querySelector('[data-out=warn]'); return [live.getAttribute('aria-live'), live.getAttribute('aria-atomic'), w.getAttribute('role')]; });
  check('L14 result aria-live=polite aria-atomic=true, warning role=status', eq(a11y, ['polite', 'true', 'status']), a11y.join(','));
  // L15 UI state rules
  await q('[data-risk="2"]').click();
  let s = await page.evaluate(() => [document.querySelector('[data-k=risk]').value, [...document.querySelectorAll('[data-risk]')].map((b) => b.getAttribute('aria-pressed')).join(',')]);
  check('L15 risk preset sets text String(value) and pressed state', eq(s, ['2', 'false,false,true,false']), s.join(' | '));
  await q('[data-k=risk]').fill('0,5');
  s = await page.evaluate(() => [...document.querySelectorAll('[data-risk]')].map((b) => b.getAttribute('aria-pressed')).join(','));
  check('L15 preset pressed when parse(risk,"percent")===value ("0,5" -> 0.5)', s === 'true,false,false,false', s);
  const modes = await page.evaluate(() => [...document.querySelectorAll('[data-mode]')].map((b) => b.textContent.trim()));
  check('L15 mode toggle labels', eq(modes, [M.byPips, M.byPrice]), modes.join(','));
  const pipunit = async () => (await q('[data-k=pipunit]').textContent()).trim();
  const xauUnit = await pipunit(); await q('[data-k=sym]').selectOption('EURUSD'); const eurUnit = await pipunit();
  check('L15 pip suffix "pip (0.1)" for XAUUSD else "pip"', xauUnit === 'pip (0.1)' && eurUnit === 'pip', `${xauUnit} / ${eurUnit}`);
  await q('[data-mode=price]').click();
  const ph = {};
  for (const sym of ['XAUUSD', 'USDJPY', 'EURUSD']) { await q('[data-k=sym]').selectOption(sym); ph[sym] = await page.evaluate(() => [document.querySelector('[data-k=entry]').placeholder, document.querySelector('[data-k=stop]').placeholder]); }
  check('L15 price-mode placeholders', eq(ph, { XAUUSD: ['2650.00', '2645.00'], USDJPY: ['150.000', '149.800'], EURUSD: ['1.08500', '1.08300'] }), JSON.stringify(ph));
  await q('[data-k=entry]').fill('1.1'); await q('[data-k=stop]').fill('1.09'); await q('[data-k=sym]').selectOption('GBPUSD');
  s = await page.evaluate(() => [document.querySelector('[data-k=entry]').value, document.querySelector('[data-k=stop]').value]);
  check('L15 entry/stop shared across symbols', eq(s, ['1.1', '1.09']), s.join(','));
  const rateVis = {};
  for (const sym of ['EURUSD', 'USDJPY', 'USDCHF', 'USDCAD', 'XAUUSD']) { await q('[data-k=sym]').selectOption(sym); rateVis[sym] = await page.evaluate(() => { const p = document.querySelector('[data-pane=rate]'); return p.hidden ? null : document.querySelector('[data-k=rate]').placeholder; }); }
  check('L15 current-price field only for USD-base with placeholders', eq(rateVis, { EURUSD: null, USDJPY: '150.000', USDCHF: '0.88000', USDCAD: '1.38000', XAUUSD: null }), JSON.stringify(rateVis));
  await q('[data-k=sym]').selectOption('USDJPY'); await q('[data-k=rate]').fill('150'); await q('[data-k=sym]').selectOption('USDCHF');
  const chf = await q('[data-k=rate]').inputValue(); await q('[data-k=sym]').selectOption('USDJPY'); const jpy = await q('[data-k=rate]').inputValue();
  check('L15 current price kept per symbol (USDJPY keeps "150" after USDCHF)', chf === '' && jpy === '150', `chf=${chf} jpy=${jpy}`);
  await q('[data-k=balance]').fill('10.000,50'); await q('[data-k=risk]').focus();
  const bal = await q('[data-k=balance]').inputValue();
  check('L15 balance onBlur rewrites toLocaleString("en-US") ("10.000,50" -> "10,000.5")', bal === '10,000.5', bal);
  // L71 negative pips
  await page.goto(url); await q('[data-k=pips]').fill('-50');
  const neg = await read();
  check('L71 negative pips -> warnStopLoss', neg.warn === M.warnStopLoss && neg.lotsText === '0.00', JSON.stringify(neg));
  // L16 responsive + inputs
  const geo = async () => page.evaluate(() => {
    const g = getComputedStyle(document.querySelector('.lot-grid')).gridTemplateColumns.split(' ').filter(Boolean).length;
    const b = [...document.querySelectorAll('[data-risk]')].map((x) => Math.round(x.getBoundingClientRect().top));
    const inp = document.querySelector('[data-k=balance]');
    return { cols: g, rows: new Set(b).size, h: Math.round(inp.getBoundingClientRect().height), im: inp.inputMode, sw: document.documentElement.scrollWidth, vw: innerWidth };
  });
  const desk = await geo();
  await page.setViewportSize({ width: 375, height: 800 });
  const mob = await geo();
  check('L16 two columns at md, stacked below', desk.cols === 2 && mob.cols === 1, `desk ${desk.cols} mob ${mob.cols}`);
  check('L16 risk presets: one row at sm+, 2 per row under sm', desk.rows === 1 && mob.rows === 2, `desk ${desk.rows} rows, mob ${mob.rows} rows`);
  check('L16 inputs 46px tall, inputMode=decimal', desk.h === 46 && desk.im === 'decimal', `h=${desk.h} im=${desk.im}`);
  check('R375 position-size: no horizontal scroll at 375px', mob.sw <= mob.vw, `${mob.sw} > ${mob.vw}`);
  await storageClean(page, 'A2 position-size: no tool storage');
  check('A2 position-size: no query-string state', new URL(page.url()).search === '', page.url());
  await ctx.close();
}

// ------------------------------------------------------------------------------------------------ economic calendar
async function econ(browser) {
  const ctx = await newCtx(browser, { tz: 'Asia/Ho_Chi_Minh' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
  const snapBody = JSON.stringify({ updatedAtLabel: ECON_INITIAL.updatedAtLabel, bounds: { today: '2026-11-30', min: '2026-10-31', max: '2026-12-30' }, data: ECON_INITIAL.initial });
  const apiLog = [];
  let apiMode = 'fail';
  await page.route('**/economic-calendar/econcal.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: snapBody }));
  await page.route('**/api/econcal**', async (r) => {
    const u = new URL(r.request().url()); apiLog.push(u.pathname + u.search);
    if (apiMode === 'fail') return r.fulfill({ status: 404, body: 'nope' });
    if (apiMode === 'firstFail' && u.pathname === '/api/econcal') return r.fulfill({ status: 500, body: 'x' });
    if (apiMode === 'slow') await new Promise((res) => setTimeout(res, 1500));
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...ECON_API_SAMPLE, from: u.searchParams.get('from'), to: u.searchParams.get('to') }) });
  });
  const I = MSG.en.econcal;
  const url = `${BASE}/en/tools/economic-calendar`;
  const ready = () => page.waitForFunction(() => { const l = document.querySelector('[data-ec=list]'); return l && l.getAttribute('aria-busy') === 'false'; });
  const label = () => page.locator('[data-ec=weeklabel]').textContent();
  const days = () => page.evaluate(() => [...document.querySelectorAll('.ec-d:not([hidden])')].map((d) => { const k = d.querySelector('.ec-h span').textContent.split('/'); return { key: `${k[2]}-${k[1]}-${k[0]}`, visibleRows: d.querySelectorAll('.ec-r:not([hidden])').length, hidden: false }; }));
  await page.goto(url); await ready();
  // L22 defaults + L5 titleCase
  const st = await page.evaluate(() => ({ view: [...document.querySelectorAll('[data-view].is-on')].map((b) => b.dataset.view), cur: [...document.querySelectorAll('[data-cur][aria-pressed=true]')].map((b) => b.dataset.cur), imp: [...document.querySelectorAll('[data-imp].is-on')].map((b) => b.dataset.imp), labels: [...document.querySelectorAll('[data-view]')].map((b) => b.textContent.trim()) }));
  check('L22 defaults: view week, impact all, currency USD', eq([st.view, st.imp, st.cur], [['week'], ['all'], ['USD']]), JSON.stringify(st));
  check('L5 calendar labels title-cased (This Week, Next Week, Date Range)', eq(st.labels, ['Today', 'This Week', 'Next Week', 'Date Range']), st.labels.join(','));
  const curs = await page.evaluate(() => [...document.querySelectorAll('[data-cur]')].map((b) => b.dataset.cur));
  check('L23 currency chips All + AUD..USD', eq(curs, ['all', 'AUD', 'CAD', 'CHF', 'CNY', 'EUR', 'GBP', 'JPY', 'NZD', 'USD']), curs.join(','));
  const arrows = await page.evaluate(() => [document.querySelector('[data-ec=prev]').getAttribute('aria-label'), document.querySelector('[data-ec=next]').getAttribute('aria-label')]);
  check('L23 arrow aria-labels', eq(arrows, [I.prevWeek, I.nextWeek]), arrows.join(','));
  // filter vectors
  for (const [i, v] of vec('economic-calendar/filter').entries()) {
    await page.goto(url); await ready();
    const inp = v.input;
    if (inp.view === 'range') {
      await page.locator('[data-view=range]').click(); await ready();
      await page.evaluate((r) => { document.querySelector('[data-ec=from]').value = r.from; document.querySelector('[data-ec=to]').value = r.to; }, inp.range);
      await page.locator('[data-ec=show]').click(); await ready();
    }
    await page.locator(`[data-imp=${inp.impact}]`).click();
    await page.locator(`[data-cur=${inp.currency}]`).click();
    const got = await days();
    const lab = inp.view === 'week' ? await label() : null;
    const exp = v.expected.days;
    const okRange = !v.expected.range || lab === `${v.expected.range.from.split('-').reverse().join('/')} → ${v.expected.range.to.split('-').reverse().join('/')}`;
    check(`TV econ-filter#${i + 1} ${inp.view} ${inp.impact}/${inp.currency}`, eq(got, exp) && okRange, `got ${JSON.stringify(got)} label ${lab}`, true);
  }
  // week-range vectors via arrows (and L70 bounds)
  for (const [i, v] of vec('economic-calendar/week-range').entries()) {
    await page.goto(url); await ready();
    const k = v.input.offset, btn = k < 0 ? 'prev' : 'next';
    let allowed = true;
    for (let j = 0; j < Math.abs(k); j++) {
      const b = page.locator(`[data-ec=${btn}]`);
      if (await b.isDisabled()) { allowed = false; break; }
      await b.click(); await ready();
    }
    const lab = await label();
    const exp = `${v.expected.from.split('-').reverse().join('/')} → ${v.expected.to.split('-').reverse().join('/')}`;
    check(`TV econ-week-range#${i + 1} offset ${k}`, v.expected.allowed ? (allowed && lab === exp) : !allowed, `allowed=${allowed} label=${lab}`, true);
  }
  for (const v of vec('economic-calendar/week-offset-bounds')) {
    await page.goto(url); await ready();
    let back = 0; while (!(await page.locator('[data-ec=prev]').isDisabled()) && back < 20) { await page.locator('[data-ec=prev]').click(); back++; }
    await page.goto(url); await ready();
    let fwd = 0; while (!(await page.locator('[data-ec=next]').isDisabled()) && fwd < 20) { await page.locator('[data-ec=next]').click(); fwd++; }
    check('TV econ-week-offset-bounds (arrows stop at -5 / +4)', -back === v.expected.min && fwd === v.expected.max, `min ${-back} max ${fwd}`, true);
  }
  // range clamp vectors via the date inputs + Show
  for (const [i, v] of vec('economic-calendar/range-clamp').entries()) {
    await page.goto(url); await ready();
    await page.locator('[data-view=range]').click(); await ready();
    await page.evaluate((r) => { document.querySelector('[data-ec=from]').value = r.from; document.querySelector('[data-ec=to]').value = r.to; }, v.input);
    await page.locator('[data-ec=show]').click(); await ready();
    const txt = (await page.locator('[data-ec=viewing]').textContent()).trim();
    const [f, t] = v.expected.label.split(' → ');
    const exp = I.viewingRange.replace(/<\/?b>/g, '').replace('{from}', f).replace('{to}', t).replace('{days}', v.expected.days);
    const inputs = await page.evaluate(() => [document.querySelector('[data-ec=from]').value, document.querySelector('[data-ec=to]').value]);
    check(`TV econ-range-clamp#${i + 1} ${v.input.from}..${v.input.to}`, txt === exp && eq(inputs, [v.expected.from, v.expected.to]), `got "${txt}" inputs ${inputs}`, true);
  }
  const bold = await page.locator('[data-ec=viewing] b').count();
  check('L23 range label uses rich <b>', bold === 2, `b count ${bold}`);
  const mm = await page.evaluate(() => [document.querySelector('[data-ec=from]').min, document.querySelector('[data-ec=from]').max, document.querySelector('[data-ec=from]').type]);
  check('L23 range inputs type=date min/max = bounds', eq(mm, ['2026-10-31', '2026-12-30', 'date']), mm.join(','));
  // monday-of-week vectors: pure helper in page + UI (click a day, then next week)
  for (const [i, v] of vec('economic-calendar/monday-of-week').entries()) {
    const got = await page.evaluate((d) => window.BCEC && window.BCEC.monday(d), v.input);
    check(`TV econ-monday#${i + 1} ${v.input}`, got === v.expected, `got ${got}`, true);
  }
  await page.goto(url); await ready();
  await page.locator('[data-day="2026-12-06"]').click(); await ready();
  const dayState = await page.evaluate(() => [document.querySelector('[data-day="2026-12-06"]').getAttribute('aria-pressed'), [...document.querySelectorAll('.ec-d:not([hidden])')].length]);
  await page.locator('[data-ec=next]').click(); await ready();
  const afterDay = await label();
  check('L23 day click selects day (aria-pressed, view day) and sets offset to its week', dayState[0] === 'true' && dayState[1] <= 1 && afterDay === '07/12/2026 → 13/12/2026', `${dayState} next=${afterDay}`);
  // dot title on days with high events
  const dot = await page.evaluate(() => { const i = document.querySelector('.ec-day i[title]'); return i && i.title; });
  check('L23 high-impact dot title "{count} high-impact events"', !!dot && /^\d+ high-impact events$/.test(dot), dot);
  // Today button
  await page.locator('[data-view=day]').click(); await ready();
  const today = await page.evaluate(() => [document.querySelector('[data-day="2026-11-30"]').getAttribute('aria-pressed'), [...document.querySelectorAll('.ec-d:not([hidden])')].map((d) => d.querySelector('.ec-h em') && d.querySelector('.ec-h em').textContent)]);
  check('L23/L25 Today view: today selected, badge "Today"', today[0] === 'true' && eq(today[1], ['Today']), JSON.stringify(today));
  // L25 past badge + L26 past row opacity
  await page.locator('[data-view=range]').click(); await ready();
  await page.evaluate(() => { document.querySelector('[data-ec=from]').value = '2026-11-23'; document.querySelector('[data-ec=to]').value = '2026-11-30'; });
  await page.locator('[data-ec=show]').click(); await ready();
  await page.locator('[data-cur=all]').click();
  const past = await page.evaluate(() => { const d = [...document.querySelectorAll('.ec-d:not([hidden])')].find((x) => !x.classList.contains('t')); const r = d && d.querySelector('.ec-r.p:not([hidden])'); return { badge: d && d.querySelector('.ec-h em').textContent, op: r && getComputedStyle(r).opacity }; });
  check('L25 past days badge "Released"', past.badge === I.badgeReleased, past.badge);
  check('L26 past rows opacity .42', past.op === '0.42', past.op);
  const imp = await page.evaluate(() => { const r = (k) => document.querySelector(`.ec-r:not([hidden]) .ec-i.${k}`); return ['l', 'm', 'h'].map((k) => r(k) && r(k).getAttribute('title')); });
  check('L26 impact bars titled low/medium/high', eq(imp, ['low', 'medium', 'high']), imp.join(','));
  const trend = await page.evaluate(() => !!document.querySelector('.ec-v.a.up, .ec-v.a.dn'));
  check('L26 actual coloured by trend (a up / a dn)', trend);
  // L24 noMatch / L23 order of days
  await page.locator('[data-view=day]').click(); await ready();
  await page.locator('[data-cur=CHF]').click(); await page.locator('[data-imp=high]').click();
  const nm = await page.evaluate(() => { const p = document.querySelector('.ec-nomatch'); return p && !p.hidden ? p.textContent : null; });
  check('L24 noMatch when no day visible', nm === I.noMatch, nm);
  // L27 time zone notice + conversion
  const tz = await page.locator('[data-ec=tz]').textContent();
  const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' '));
  check('L27 EN tz notice "{Intl zone, _->space} (UTC+7)"', tz === I.tzNotice.replace('{zone}', zone).replace('{offset}', 'UTC+7'), tz);
  await page.goto(url); await ready(); await page.locator('[data-cur=all]').click();
  const conv = await page.evaluate(() => { const t = document.querySelector('.ec-d:not([hidden]) .ec-r:not([hidden]) time'); return [t.getAttribute('datetime'), t.firstChild.textContent]; });
  const expT = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(conv[0]));
  check('L27 EN row time converted to viewer zone', conv[1] === expT, `${conv} exp ${expT}`);
  const small = await page.evaluate(() => !!document.querySelector('.ec-r:not([hidden]) time small'));
  check('L27 next-day <small> suffix when local date differs from the UTC key', small);
  // L29 footer
  const foot = await page.locator('.ec-foot').textContent();
  check('L29 footer note + "Updated at {label}"', foot.includes(I.note) && foot.includes(`${I.updatedAt} 06:01 30/11/2026 UTC`), foot.slice(-80));
  // L28 grids
  const grid = async () => page.evaluate(() => { const r = document.querySelector('.ec-r:not([hidden])'); const h = document.querySelector('.ec-hd'); return [getComputedStyle(r).gridTemplateColumns, getComputedStyle(h).display]; });
  const dg = await grid();
  await page.setViewportSize({ width: 375, height: 800 });
  const mg = await grid();
  const sw = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  await page.setViewportSize({ width: 1280, height: 900 });
  check('L28 desktop row grid 56/74/34/1fr/78/78/78', dg[0].startsWith('56px 74px 34px') && dg[0].endsWith('78px 78px 78px'), dg[0]);
  check('L28 mobile (<=820) row grid 50/60/30/1fr, header hidden', mg[0].startsWith('50px 60px 30px') && mg[1] === 'none', mg.join(' | '));
  check('R375 economic-calendar: no horizontal scroll', sw[0] <= sw[1], sw.join('>'));
  // L19 client fetch only outside the initial window; /api/econcal then week.json; memoised; aria-busy while loading
  apiLog.length = 0; apiMode = 'firstFail';
  await page.goto(url); await ready();
  check('L19 no API call while the range is inside the initial payload', apiLog.length === 0, apiLog.join(' '));
  for (let j = 0; j < 4; j++) { await page.locator('[data-ec=next]').click(); await ready(); }
  check('L19 outside the window: GET /api/econcal?from&to&locale=en, then week.json on non-2xx', eq(apiLog, ['/api/econcal?from=2026-12-28&to=2027-01-03&locale=en', '/api/econcal/week.json?from=2026-12-28&to=2027-01-03&locale=en']), apiLog.join(' '));
  const rendered = await page.evaluate(() => document.querySelectorAll('.ec-d').length);
  check('L20 API payload rendered', rendered > 0, `${rendered} day cards`);
  await page.locator('[data-ec=prev]').click(); await ready(); await page.locator('[data-ec=next]').click(); await ready();
  check('L19 results memoised per "from|to"', apiLog.length === 2, apiLog.join(' '));
  // today 2026-12-05: bounds reach 2027-01-04, so a second range outside the initial window exists
  await page.clock.setFixedTime(new Date('2026-12-05T12:00:00Z'));
  apiMode = 'firstFail'; apiLog.length = 0;
  await page.goto(url); await ready();
  for (let j = 0; j < 4; j++) { await page.locator('[data-ec=next]').click(); await ready(); }
  apiLog.length = 0; apiMode = 'slow';
  await page.locator('[data-ec=next]').click();
  const busy = await page.locator('[data-ec=list]').getAttribute('aria-busy');
  await ready();
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
  check('L19 aria-busy=true on the list while loading', busy === 'true', busy);
  check('L19 next fetch starts from the endpoint that last succeeded (week.json)', apiLog[0] && apiLog[0].startsWith('/api/econcal/week.json'), apiLog.join(' '));
  apiMode = 'fail'; apiLog.length = 0;
  await page.goto(url); await ready();
  for (let j = 0; j < 4; j++) { await page.locator('[data-ec=next]').click(); await ready(); }
  const empty = await page.evaluate(() => { const p = document.querySelector('.ec-empty'); return p && p.textContent; });
  check('L19/L24 every endpoint fails outside the window -> only "empty" copy', empty === I.empty, `${empty} log ${apiLog.join(' ')}`);
  await storageClean(page, 'A2 economic-calendar: no tool storage');
  check('A2 economic-calendar: no query-string state', new URL(page.url()).search === '', page.url());
  // VI page: VN time as published, no tz notice
  await page.goto(`${BASE}/vi/tools/economic-calendar`);
  await page.waitForFunction(() => document.querySelector('[data-ec=list]').getAttribute('aria-busy') === 'false');
  const vi = await page.evaluate(() => ({ tz: !!document.querySelector('[data-ec=tz]'), lab: [...document.querySelectorAll('[data-view]')].map((b) => b.textContent.trim()), head: document.querySelector('.ec-hd') && [...document.querySelectorAll('.ec-hd span')].slice(0, 4).map((s) => s.textContent) }));
  check('L27 VI: no tz notice', vi.tz === false);
  check('L5/L25 VI title-cased labels + header Giờ/Đồng Tiền/Sự Kiện', vi.lab[1] === 'Tuần Này' && eq(vi.head, ['Giờ', 'Đồng Tiền', '', 'Sự Kiện']), JSON.stringify(vi));
  await ctx.close();
}

// ------------------------------------------------------------------------------------------------ forex market hours
async function fxh(browser) {
  const ctx = await newCtx(browser, { tz: 'Asia/Ho_Chi_Minh' });
  const S = { en: MSG.en.fxsessions, vi: MSG.vi.fxsessions };
  const names = { en: { sydney: 'Sydney', tokyo: 'Tokyo', london: 'London', newyork: 'New York' }, vi: { sydney: 'Sydney', tokyo: 'Tokyo', london: 'London', newyork: 'New York' } };
  const URLS = { vi: `${BASE}/vi/tools/gio-giao-dich-forex`, en: `${BASE}/en/tools/forex-market-hours` };
  for (const [i, v] of vec('forex-market-hours').entries()) {
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(v.input.now));
    await page.goto(URLS[v.input.locale]);
    await page.waitForFunction(() => !document.querySelector('[data-bcs=tz]').disabled);
    await page.selectOption('[data-bcs=tz]', v.input.timeZone);
    const snap = () => page.evaluate(() => {
      const rows = [...document.querySelectorAll('.bcs-tbl tbody tr')].map((tr) => { const td = tr.querySelectorAll('td'); return { key: tr.dataset.key, name: td[0].textContent, isOpen: !!td[3].querySelector('.bcs-pill--on'), until: tr.dataset.until || null, countdown: td[4].textContent, clock: td[1].textContent, offset: tr.dataset.offset, progressPct: parseFloat(td[4].querySelector('i').style.width), hoursLabel: td[2].textContent }; });
      const segs = {}; ['sydney', 'tokyo', 'london', 'newyork'].forEach((k, j) => { segs[k] = [...document.querySelectorAll('.bcs-bars .bcs-row')[j].querySelectorAll('.bcs-seg')].map((s) => ({ leftPct: parseFloat(s.style.left), widthPct: parseFloat(s.style.width) })); });
      const bars = [...document.querySelectorAll('.bcs-ov-bars span')];
      const foot = document.querySelector('.bcs-foot');
      return { rows, segs, aria: document.querySelector('.bcs-ov-bars').getAttribute('aria-label'), nowBar: bars.findIndex((b) => b.classList.contains('is-now')), bars: bars.map((b) => b.dataset.n + ':' + parseFloat(b.style.height)), foot: foot.textContent, wo: foot.dataset.weekOpen, wc: foot.dataset.weekClose };
    });
    const a = await snap();
    await page.locator('.bcs-toggle').click();
    const b = await snap();
    const e = v.expected, L = v.input.locale;
    const fails = [];
    if (a.rows.length !== e.rows.length) fails.push(`rows ${a.rows.length} vs ${e.rows.length}`);
    e.rows.forEach((er, j) => {
      const g = a.rows[j] || {}, g12 = b.rows[j] || {};
      const exp = { key: er.key, name: er.name, isOpen: er.isOpen, until: er.until, countdown: er.countdown, clock: er.clock24, offset: er.offset, progressPct: er.progressPct, hoursLabel: er.hoursLabel };
      const got = { key: g.key, name: g.name, isOpen: g.isOpen, until: g.until, countdown: g.countdown, clock: g.clock, offset: g.offset, progressPct: g.progressPct, hoursLabel: g.hoursLabel };
      if (!eq(got, exp)) fails.push(`row ${er.key}: ${JSON.stringify(got)} vs ${JSON.stringify(exp)}`);
      if (g12.clock !== er.clock12) fails.push(`clock12 ${er.key}: ${g12.clock} vs ${er.clock12}`);
    });
    for (const k of Object.keys(e.segments)) {
      const gs = a.segs[k], es = e.segments[k];
      if (gs.length !== es.length || es.some((s, j) => Math.abs(s.leftPct - gs[j].leftPct) > 1e-3 || Math.abs(s.widthPct - gs[j].widthPct) > 1e-3)) fails.push(`segs ${k}: ${JSON.stringify(gs)} vs ${JSON.stringify(es)}`);
    }
    const list = e.overlaps.map((o) => `${o.keys.map((k) => names[L][k]).join('–')} ${o.start} – ${o.end}`).join('; ');
    const expAria = list ? S[L].overlapAria.replace('{list}', list) : S[L].overlapAriaNone;
    if (a.aria !== expAria) fails.push(`aria "${a.aria}" vs "${expAria}"`);
    if (a.nowBar !== e.nowBar) fails.push(`nowBar ${a.nowBar} vs ${e.nowBar}`);
    if (!eq(a.bars, e.barsLevelHeight)) fails.push(`bars ${a.bars.join(',')}`);
    if ((a.foot !== '') !== e.weekendClosed) fails.push(`weekend foot "${a.foot}" vs closed=${e.weekendClosed}`);
    if (a.wo !== e.forexWeekOpen || a.wc !== e.forexWeekClose) fails.push(`week ${a.wo}..${a.wc}`);
    check(`TV fxh#${i + 1} ${v.input.now} ${L} ${v.input.timeZone}`, fails.length === 0, fails.join(' || '), true);
    if (i === 0) {
      // L38 select: options + label format, default viewer zone, 24h default
      await page.goto(URLS.vi);
      await page.waitForFunction(() => !document.querySelector('[data-bcs=tz]').disabled);
      const o = await page.evaluate(() => ({ vals: [...document.querySelectorAll('[data-bcs=tz] option')].map((x) => x.value), lab: document.querySelector('[data-bcs=tz] option').textContent, sel: document.querySelector('[data-bcs=tz]').value, h24: document.querySelector('[data-bcs=h24]').checked }));
      check('L38 VI zone list order', eq(o.vals, ['Asia/Ho_Chi_Minh', 'Asia/Bangkok', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney', 'Asia/Dubai', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'UTC']), o.vals.join(','));
      check('L38 option label "{tz _->space}  (GMT±)" with two spaces', o.lab === 'Asia/Ho Chi Minh  (GMT+7)', JSON.stringify(o.lab));
      check('L38 default = viewer Intl zone; 24-hour on', o.sel === 'Asia/Ho_Chi_Minh' && o.h24 === true, JSON.stringify(o));
      await page.goto(URLS.en);
      await page.waitForFunction(() => !document.querySelector('[data-bcs=tz]').disabled);
      const en = await page.evaluate(() => [...document.querySelectorAll('[data-bcs=tz] option')].map((x) => x.value));
      check('L38 EN list (viewer zone prepended when missing)', eq(en, ['Asia/Ho_Chi_Minh', 'UTC', 'Europe/London', 'Europe/Berlin', 'Africa/Lagos', 'Africa/Johannesburg', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'America/Sao_Paulo', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Kuala_Lumpur', 'Asia/Singapore', 'Asia/Hong_Kong', 'Asia/Tokyo', 'Australia/Sydney']), en.join(','));
      const now = await page.evaluate(() => [document.querySelector('.bcs-now').style.left, document.querySelector('.bcs-now-chip').textContent]);
      // 03:47Z in Ho Chi Minh = 10:47 -> 647/1440
      check('L39 now marker left=(now-dayStart)/24h and viewer clock', Math.abs(parseFloat(now[0]) - 647 / 1440 * 100) < 1e-3 && now[1] === '10:47', now.join(' '));
      const titles = await page.evaluate(() => [document.querySelector('.bcs-seg').title, [...document.querySelectorAll('.bcs-ov-bars span')].map((s) => s.title).find((t) => /open$/.test(t))]);
      check('L39/L37 segment title "{name} {open} – {close}", bar title "{HH:MM} · {vol}% of peak · {n} open"', /^\S.* \d\d:\d\d – \d\d:\d\d$/.test(titles[0]) && /^\d\d:\d\d · \d+% of peak · \d open$/.test(titles[1]), titles.join(' | '));
      const ticker = await page.evaluate(() => new Promise((res) => { const a = document.querySelector('.bcs-tbl tbody tr td:nth-child(5)').textContent; setTimeout(() => res(a === document.querySelector('.bcs-tbl tbody tr td:nth-child(5)').textContent), 1200); }));
      check('L39 ticker re-renders every second (stable under a frozen clock)', ticker);
      const vw = await page.setViewportSize({ width: 375, height: 800 }).then(() => page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]));
      check('R375 forex-market-hours: no horizontal scroll', vw[0] <= vw[1], vw.join('>'));
      await storageClean(page, 'A2 forex-market-hours: no tool storage');
    }
    if (v.input.now === '2026-12-05T12:00:00Z' && L === 'vi') {
      const foot = a.foot;
      check('L40 weekend message (VI) with reopen clock and weekday', foot.includes('05:00') && foot.includes('thứ Hai'), foot);
    }
    await page.close();
  }
  // before mount: select disabled showing "—" (server HTML)
  const page = await ctx.newPage();
  await page.route('**/tools-sessions.js', (r) => r.abort());
  await page.goto(URLS.en);
  const pre = await page.evaluate(() => [document.querySelector('[data-bcs=tz]').disabled, document.querySelector('[data-bcs=tz]').textContent.trim(), document.querySelector('.bcs-card-time b').textContent]);
  check('L38 before mount: select disabled "—", clocks "—"', eq(pre, [true, '—', '—']), pre.join(','));
  await page.close();
  await ctx.close();
}

// ------------------------------------------------------------------------------------------------ candlestick patterns
async function candle(browser) {
  const ctx = await newCtx(browser);
  const page = await ctx.newPage();
  const M = MSG.en.candlestick;
  const url = `${BASE}/en/tools/candlestick-patterns`;
  await page.goto(url);
  const vis = () => page.evaluate(() => [...document.querySelectorAll('[data-slug]')].filter((n) => !n.hidden).map((n) => n.dataset.slug));
  for (const [i, v] of vec('candlestick-patterns/filter').entries()) {
    await page.locator(`[data-group=${v.input.group}]`).click();
    await page.locator('[data-cs=q]').fill(v.input.query);
    const got = await vis();
    check(`TV candle-filter#${i + 1} ${v.input.group} "${v.input.query}"`, eq(got, v.expected.slugs), `got ${got.join(',')}`, true);
  }
  for (const [i, v] of vec('candlestick-patterns/prng').entries()) {
    const got = await page.evaluate((s) => { const r = window.BCCS && window.BCCS.rng(s); return r ? Array.from({ length: 8 }, () => r()) : null; }, v.input.slug);
    check(`TV candle-prng#${i + 1} ${v.input.slug}`, eq(got, v.expected.first8), `got ${JSON.stringify(got)}`, true);
  }
  for (const [i, v] of vec('candlestick-patterns/detail-svg-golden').entries()) {
    await page.goto(url);
    await page.locator(`[data-slug="${v.input.slug}"] > button`).click();
    // BackComTrader re-skin: candle colours are now theme tokens (var(--color-up) ...) instead of the source's lime hex,
    // (inline style="fill:…"/"stroke:…"), so fill/stroke/style attributes are dropped on both sides; geometry, structure and
    // every other attribute must still match.
    const noColor = (x) => x && x.replace(/\s(fill|stroke|style)="[^"]*"/g, '');
    const svg = noColor(await page.evaluate(() => { const s = document.querySelector('[data-cs=dialog] svg.bc-cs-big'); return s && s.outerHTML; }));
    const exp = noColor(v.expected.svg);
    let at = -1; if (svg !== exp && svg) { for (let k = 0; k < svg.length; k++) if (svg[k] !== exp[k]) { at = k; break; } }
    check(`TV candle-golden#${i + 1} ${v.input.slug}`, svg === exp, `len ${svg && svg.length} vs ${exp.length} (colours blanked); first diff @${at}: ${svg && svg.slice(Math.max(0, at - 60), at + 60)} || exp ${exp.slice(Math.max(0, at - 60), at + 60)}`, true);
  }
  await page.goto(url);
  // L43/L44 counts
  const groups = await page.evaluate(() => [...document.querySelectorAll('[data-group]')].map((b) => b.textContent.replace(/\s+/g, ' ').trim()));
  check('L43/L44 group buttons label + count', eq(groups, [`${M.groupAll} 53`, `${M.groupBull} 16`, `${M.groupBear} 16`, `${M.groupCont} 6`, `${M.groupNeutral} 6`, `${M.groupPrice} 9`]), groups.join(' | '));
  // L47 card face
  const face = await page.evaluate(() => { const c = document.querySelector('[data-slug=bua]'); return { rel: c.querySelector('.cs-rel').getAttribute('aria-label'), view: c.querySelector('.cs-view').textContent, h: Math.round(c.querySelector('button').getBoundingClientRect().height), grid: getComputedStyle(document.querySelector('.cs-grid')).gridTemplateColumns.split(' ').length }; });
  check('L47 card face: reliability aria, "View chart & guide", 286px card', /^Reliability [123]\/3$/.test(face.rel) && face.view === M.viewChart && face.h === 286, JSON.stringify(face));
  // L46 empty
  await page.locator('[data-cs=q]').fill('zzzzqqq');
  const empty = await page.evaluate(() => { const e = document.querySelector('[data-cs=empty]'); return [e.hidden, e.textContent, e.getAttribute('aria-live')]; });
  check('L46 no-match text in aria-live', eq(empty, [false, M.empty, 'polite']), empty.join(','));
  await page.locator('[data-cs=q]').fill('');
  // L48 dialog
  await page.locator('[data-slug=doji] > button').click();
  const dlg = await page.evaluate(() => { const d = document.querySelector('[data-cs=dialog]'); return { hidden: d.hidden, role: d.getAttribute('role'), modal: d.getAttribute('aria-modal'), focus: document.activeElement && document.activeElement.hasAttribute('data-cs-close'), ov: document.body.style.overflow, hash: location.hash }; });
  check('L48 dialog role=dialog aria-modal, × focused, body overflow hidden, hash not written', !dlg.hidden && dlg.role === 'dialog' && dlg.modal === 'true' && dlg.focus && dlg.ov === 'hidden' && dlg.hash === '', JSON.stringify(dlg));
  await page.keyboard.press('Escape');
  const closed = await page.evaluate(() => [document.querySelector('[data-cs=dialog]').hidden, document.body.style.overflow, document.activeElement && document.activeElement.parentElement.dataset.slug]);
  check('L48 Escape closes, restores overflow, returns focus to the card', eq(closed, [true, '', 'doji']), closed.join(','));
  await page.locator('[data-slug=doji] > button').click(); await page.locator('[data-cs-close]').click();
  const c2 = await page.evaluate(() => document.querySelector('[data-cs=dialog]').hidden);
  await page.locator('[data-slug=doji] > button').click(); await page.locator('[data-cs=scrim]').click({ force: true, position: { x: 5, y: 5 } });
  const c3 = await page.evaluate(() => document.querySelector('[data-cs=dialog]').hidden);
  check('L48 close by × and by scrim', c2 && c3, `${c2} ${c3}`);
  const ex = await page.evaluate(() => { const p = document.querySelector('[data-cs=body]'); return p.textContent; });
  // filter closes a hidden open dialog
  await page.locator('[data-slug=bua] > button').click();
  await page.evaluate(() => document.querySelector('[data-group=bear]').click()); // scrim covers the bar: keyboard-style activation
  const fc = await page.evaluate(() => document.querySelector('[data-cs=dialog]').hidden);
  check('L46 changing the filter closes a dialog whose card is hidden', fc);
  await page.locator('[data-group=all]').click();
  // L48 content
  await page.locator('[data-slug=harami-tang] > button').click();
  const content = await page.evaluate(() => ({ steps: document.querySelectorAll('[data-cs=body] .cs-steps li').length, ex: !!document.querySelector('[data-cs=body] .cs-ex'), warn: !!document.querySelector('[data-cs=body] .cs-warn') }));
  check('L48 dialog content: example, identify/meaning, 4-step guide, caution', content.steps === 4 && content.ex && content.warn, JSON.stringify(content));
  await page.keyboard.press('Escape');
  // L48: after the user closed one dialog the hash is ignored for the session
  await page.evaluate(() => { location.hash = '#nen-sao-mai'; });
  await page.waitForTimeout(150);
  const ign = await page.evaluate(() => document.querySelector('[data-cs=dialog]').hidden);
  check('L48 hash ignored after the user closed a dialog', ign);
  // L69 deep link
  const p2 = await ctx.newPage();
  await p2.goto(`${url}#nen-sao-mai`);
  const dl = await p2.evaluate(() => ({ hidden: document.querySelector('[data-cs=dialog]').hidden, t: document.querySelector('[data-cs=body] .cs-dh b') && document.querySelector('[data-cs=body] .cs-dh b').textContent, ov: document.body.style.overflow }));
  check('L69 fresh load #nen-sao-mai opens Morning Star with scroll locked', !dl.hidden && dl.t === 'Morning Star' && dl.ov === 'hidden', JSON.stringify(dl));
  await p2.goto(`${BASE}/en/tools`); await p2.goto(`${url}#nen-nope`);
  const un = await p2.evaluate(() => document.querySelector('[data-cs=dialog]').hidden);
  check('L69 unknown slug opens nothing', un);
  await p2.close();
  // responsive
  await page.setViewportSize({ width: 375, height: 800 });
  const mob = await page.evaluate(() => ({ h: Math.round(document.querySelector('.cs-card').getBoundingClientRect().height), sw: document.documentElement.scrollWidth, vw: innerWidth }));
  check('L47 mobile card height 262px', mob.h === 262, mob.h);
  check('R375 candlestick: no horizontal scroll', mob.sw <= mob.vw, `${mob.sw}>${mob.vw}`);
  await page.locator('[data-slug=bua] > button').click();
  const dm = await page.evaluate(() => { const r = document.querySelector('[data-cs=dialog]').getBoundingClientRect(); return [Math.round(r.width), innerWidth]; });
  check('L48 mobile dialog width calc(100% - 24px)', dm[0] === dm[1] - 24, dm.join(','));
  await storageClean(page, 'A2 candlestick: no tool storage');
  await ctx.close();
}

// ------------------------------------------------------------------------------------------------ account checker
async function account(browser) {
  const ctx = await newCtx(browser);
  const page = await ctx.newPage();
  const t = ACC.en;
  const url = `${BASE}/en/tools/account-checker`;
  let posts = [], mode = { status: 422, body: { success: false, error: 'invalid_input', errors: { captcha: ['failed'] }, data: null } };
  await page.route('**/api/account-check', async (r) => {
    posts.push(JSON.parse(r.request().postData() || '{}'));
    const m = typeof mode === 'function' ? mode(posts.length) : mode;
    if (m.hold) return; // never answers (abort test)
    if (m.delay) await new Promise((res) => setTimeout(res, m.delay));
    return r.fulfill({ status: m.status, contentType: 'application/json', headers: m.headers || {}, body: JSON.stringify(m.body) });
  });
  const kindOf = (slug) => (['okx', 'bybit', 'binance', 'bingx', 'mexc', 'kucoin', 'bitget', 'gate-io', 'bitunix'].includes(slug) ? 'crypto' : 'forex');
  // Supported brokers (docs/DECISIONS.md "Supported brokers" 2026-12-02; switch src/config/brokers.mjs): the checker lists only the
  // supported brokers, so the expected broker lists are limited to them and flows that need a hidden broker are skipped (SKIP);
  // the VI support-channel check uses the offline result of a supported broker when no manual broker is left.
  const SUPB = require('../src/config/brokers.mjs');
  const on = (slug) => SUPB.isSupported(slug);
  const skipT = (id) => console.log(`SKIP  ${id}  (hidden broker: docs/DECISIONS.md "Supported brokers")`);
  const FX_ALL = ['exness', 'xm', 'vantage', 'hfm', 'icmarkets', 'ecmarkets', 'vtmarkets', 'ultima', 'tickmill', 'tmgm'];
  const CX_ALL = ['okx', 'bybit', 'binance', 'bingx', 'mexc', 'kucoin', 'bitget', 'gate-io', 'bitunix'];
  const FX = FX_ALL.filter(on), CX = CX_ALL.filter(on);
  async function pick(slug) { if (kindOf(slug) === 'crypto') await page.locator('[data-kind=crypto]').click(); await page.locator(`[data-broker="${slug}"]`).click(); }
  await page.goto(url);
  // L51/L52 defaults
  const d = await page.evaluate(() => ({ kinds: [...document.querySelectorAll('[data-kind]')].map((b) => [b.dataset.kind, b.getAttribute('aria-pressed'), b.querySelector('span').textContent]), brokers: [...document.querySelectorAll('[data-broker]')].map((b) => b.dataset.broker), sel: document.querySelector('[data-broker][aria-pressed=true]').dataset.broker }));
  // the Forex / Crypto tabs only show while both kinds have a supported broker
  const expKinds = FX.length && CX.length ? [['forex', 'true', String(FX.length)], ['crypto', 'false', String(CX.length)]] : [];
  check(`L52 default tab Forex (${FX.length})${CX.length ? ` / Crypto (${CX.length})` : ', no crypto tab'}, broker Exness`, eq(d.kinds, expKinds) && d.sel === 'exness', JSON.stringify(d.kinds) + d.sel);
  check('L51 forex brokers order', eq(d.brokers, FX), d.brokers.join(','));
  if (!CX.length) skipT('L51/L52 crypto brokers order; switching tab selects its first broker');
  else { await page.locator('[data-kind=crypto]').click();
  const cb = await page.evaluate(() => [[...document.querySelectorAll('[data-broker]')].map((b) => b.dataset.broker), document.querySelector('[data-broker][aria-pressed=true]').dataset.broker]);
  check('L51/L52 crypto brokers order; switching tab selects its first broker', eq(cb[0], CX) && cb[1] === CX[0], cb.join(' | ')); }
  // L53 input config
  await page.goto(url);
  const cfg = {};
  for (const s of ['exness', 'xm', 'hfm', 'okx', 'icmarkets', 'bitunix'].filter(on)) {
    await pick(s);
    cfg[s] = await page.evaluate(() => { const i = document.querySelector('[data-ac=value]'); return [i.type, i.inputMode, i.maxLength, i.placeholder, document.querySelector('[data-ac=label]').textContent]; });
    if (kindOf(s) === 'crypto') await page.locator('[data-kind=forex]').click();
  }
  const expCfg = { exness: ['email', 'email', 254, t.form.phEmail, t.form.labelEmail.replace('{broker}', 'Exness')], xm: ['text', 'numeric', 16, t.form.phAccount, t.form.labelXm], hfm: ['text', 'numeric', 16, t.form.phAccount, t.form.labelHfm], okx: ['text', 'numeric', 24, t.form.phUid, t.form.labelUid.replace('{broker}', 'OKX')], icmarkets: ['text', 'text', 254, t.form.phEmail, t.form.labelManual.replace('{broker}', 'IC Markets')], bitunix: ['text', 'text', 254, t.form.phUid, t.form.labelManual.replace('{broker}', 'Bitunix')] };
  for (const k of Object.keys(expCfg)) if (!on(k)) delete expCfg[k];
  check('L53 input type/inputmode/maxLength/placeholder/label per broker type', eq(cfg, expCfg), JSON.stringify(cfg));
  const where = await page.evaluate(() => { const a = document.querySelector('[data-ac=hint] a'); return [a.getAttribute('href'), a.textContent]; });
  check('L53 hint ends with "Where do I find it?" -> #where-to-find', eq(where, ['#where-to-find', t.form.where]), where.join(','));
  // L52 input cleared unless same input type
  // start from Exness: the L53 loop above used to end on the crypto tab (-> Exness); with the hidden brokers gone it ends on XM
  // (docs/DECISIONS.md "Supported brokers" 2026-12-02)
  await pick('exness');
  await page.locator('[data-ac=value]').fill('a@b.co'); await pick('vantage');
  const kept = await page.locator('[data-ac=value]').inputValue(); await pick('xm'); const cleared = await page.locator('[data-ac=value]').inputValue();
  check('L52 input kept when type unchanged (exness->vantage), cleared otherwise', kept === 'a@b.co' && cleared === '', `${kept}|${cleared}`);
  // validation vectors
  for (const [i, v] of vec('account-checker/validate').entries()) {
    if (!on(v.input.broker)) { skipT(`TV acc-validate#${i + 1} ${v.input.broker}`); continue; }
    await page.goto(url); posts = [];
    mode = { status: 422, body: { success: false, error: 'invalid_input', errors: { captcha: ['failed'] }, data: null } };
    await pick(v.input.broker);
    await page.locator('[data-ac=value]').fill(v.input.value);
    await page.locator('[data-ac=submit]').click();
    await page.waitForTimeout(250);
    const g = await page.evaluate(() => { const e = document.querySelector('[data-ac=error]'); const r = document.querySelector('[data-ac=result] section'); return { err: e.hidden ? null : e.textContent, state: r && r.dataset.state, masked: r && r.querySelector('.is-mono') && r.querySelector('.is-mono').textContent }; });
    const e = v.expected, fails = [];
    if (e.error) { if (g.err !== t.errors[e.error]) fails.push(`error ${g.err}`); } else if (g.err) fails.push(`unexpected error ${g.err}`);
    if (e.sendsRequest !== (posts.length > 0)) fails.push(`requests ${posts.length}`);
    if (e.sendsRequest && posts[0] && (posts[0].value !== e.normalized || posts[0].broker !== v.input.broker || posts[0].locale !== 'en')) fails.push(`body ${JSON.stringify(posts[0])}`);
    if (e.manualResult) { if (g.state !== e.manualResult.state || g.masked !== e.manualResult.masked) fails.push(`manual ${g.state} ${g.masked}`); } else if (g.state === 'chua-kiem' && !e.sendsRequest) fails.push('unexpected manual result');
    check(`TV acc-validate#${i + 1} ${v.input.broker} "${v.input.value}"`, fails.length === 0, fails.join('; '), true);
  }
  // mask vectors through a manual broker (Bitunix: email or 4–20 digits)
  for (const [i, v] of vec('account-checker/mask').entries()) {
    if (!on('bitunix')) { skipT(`TV acc-mask#${i + 1} (needs the manual broker Bitunix)`); continue; }
    await page.goto(url); await pick('bitunix');
    await page.locator('[data-ac=value]').fill(v.input); await page.locator('[data-ac=submit]').click();
    const m = await page.evaluate(() => { const r = document.querySelector('[data-ac=result] .is-mono'); return r && r.textContent; });
    check(`TV acc-mask#${i + 1} "${v.input}"`, m === v.expected, `got ${m}`, true);
  }
  // api vectors: the recorded 422 bodies are answered by the mock; UI must map them
  for (const [i, v] of vec('account-checker/api').entries()) {
    await page.goto(url); posts = [];
    mode = { status: v.expected.status, body: v.expected.body };
    await pick('xm');
    await page.locator('[data-ac=value]').fill('12345'); await page.locator('[data-ac=submit]').click();
    await page.waitForTimeout(300);
    const g = await page.evaluate(() => { const e = document.querySelector('[data-ac=error]'); const s = document.querySelector('[data-ac=status]'); return { field: e.hidden ? null : e.textContent, status: s.textContent || null }; });
    const exp = t.errors[v.expected.uiError];
    const ok = v.expected.uiError === 'captcha' ? g.status === exp : g.field === exp;
    check(`TV acc-api#${i + 1} 422 ${JSON.stringify(v.expected.body.errors)} -> ${v.expected.uiError}`, ok && posts.length === 1 && posts[0].broker === 'xm' && !('captchaToken' in posts[0]), JSON.stringify(g), true);
  }
  // L54 error a11y + hint replaced + typing clears
  await page.goto(url);
  await page.locator('[data-ac=value]').fill('abc'); await page.locator('[data-ac=submit]').click();
  const ea = await page.evaluate(() => { const i = document.querySelector('[data-ac=value]'); return { role: document.querySelector('[data-ac=error]').getAttribute('role'), inv: i.getAttribute('aria-invalid'), focus: document.activeElement === i, hint: document.querySelector('[data-ac=hint]').hidden }; });
  check('L54 error role=alert, aria-invalid, focus to input, hint replaced by the error', ea.role === 'alert' && ea.inv === 'true' && ea.focus && ea.hint === true, JSON.stringify(ea));
  await page.locator('[data-ac=value]').type('d');
  const cl = await page.evaluate(() => [document.querySelector('[data-ac=error]').hidden, document.querySelector('[data-ac=value]').getAttribute('aria-invalid'), document.querySelector('[data-ac=hint]').hidden]);
  check('L54 typing clears the error', eq(cl, [true, null, false]), cl.join(','));
  // L55 manual submit label
  if (!on('icmarkets')) skipT('L55 manual submit label "Ask Support To Check"');
  else { await pick('icmarkets');
  const ml = (await page.locator('[data-ac=submit]').textContent()).trim();
  check('L55 manual submit label "Ask Support To Check"', ml === t.form.submitManual, ml); }
  // L56 checking state
  await page.goto(url); await pick('xm');
  mode = { status: 422, delay: 800, body: { success: false, errors: { captcha: ['failed'] }, data: null } };
  await page.locator('[data-ac=value]').fill('12345'); await page.locator('[data-ac=submit]').click();
  const busy = await page.evaluate(() => [document.querySelector('[data-ac=submit]').disabled, document.querySelector('[data-ac=submit]').textContent.trim()]);
  check('L56 submit disabled + "Checking…" while checking', busy[0] === true && busy[1] === t.form.checking, busy.join(','));
  await page.waitForTimeout(900);
  // L57/L59 response mapping + result card
  const run = async (slug, value, m) => { await page.goto(url); posts = []; mode = m; await pick(slug); await page.locator('[data-ac=value]').fill(value); await page.locator('[data-ac=submit]').click(); await page.waitForTimeout(300); };
  const card = () => page.evaluate(() => { const r = document.querySelector('[data-ac=result] section'); if (!r) return null; return { state: r.dataset.state, title: r.querySelector('h2').textContent, text: r.querySelector('.ac-res-p').textContent, dl: !!r.querySelector('dl'), links: [...r.querySelectorAll('a')].map((a) => [a.getAttribute('href'), a.getAttribute('target'), a.dataset.track, a.dataset.trackState, a.dataset.trackChannel || null]), remaining: (() => { const x = document.querySelector('[data-ac=remaining]'); return x.hidden ? null : x.textContent; })(), status: document.querySelector('[data-ac=status]').textContent }; });
  await run('xm', '12345', { status: 200, body: { success: true, data: { state: 'da-ve', masked: '1234•••45', checkedAt: '2026-12-01T03:00:00Z', remaining: 4, limit: 5 } } });
  let c = await card();
  // identity sweep (docs/DECISIONS.md "NO backcom.io anywhere" + "Socials"): the app lives on our domain (/app) and the support
  // e-mail is backcomtrader.vn@gmail.com; the expectations follow the data, the behaviour checked is unchanged.
  check('L59 da-ve: title + app register/login CTAs (new tab) + remaining counter', c && c.state === 'da-ve' && c.title === t.result.title['da-ve'].replace('{broker}', 'XM') && eq(c.links.slice(0, 2).map((l) => l.slice(0, 2)), [['/app/register', '_blank'], ['/app/login', '_blank']]) && c.remaining === t.form.remaining.replace('{n}', 4).replace('{max}', 5), JSON.stringify(c));
  check('L59 CTA links carry data-track="cta_click" + state', c && c.links.every((l) => l[2] === 'cta_click' && l[3] === 'da-ve'), JSON.stringify(c && c.links));
  await run('xm', '12345', { status: 200, body: { success: true, data: { state: 'chua-ve', masked: '1234•••45', checkedAt: '2026-12-01T03:00:00Z' } } });
  c = await card();
  check('L59 chua-ve forex: register #how-to + existing #existing-account + support (WhatsApp)', c && eq(c.links.map((l) => l[0]), ['/en/broker/xm#how-to', '/en/broker/xm#existing-account', '/en/go/whatsapp']), JSON.stringify(c && c.links));
  const steps = await page.evaluate(() => [document.querySelectorAll('.ac-guide li').length, !!document.querySelector('.ac-tip')]);
  check('L59 chua-ve shows "how to move" steps + delay tip', steps[0] > 0 && steps[1], steps.join(','));
  if (!on('okx')) skipT('L59 chua-ve left_ib: textLeftIb, no delay tip; crypto adds support');
  else { await run('okx', '48291037', { status: 200, body: { success: true, data: { state: 'chua-ve', reason: 'left_ib', masked: '4829•••37' } } });
  c = await card();
  const tip = await page.evaluate(() => !!document.querySelector('.ac-tip'));
  check('L59 chua-ve left_ib: textLeftIb, no delay tip; crypto adds support', c && c.text === t.result.textLeftIb && !tip && c.links.some((l) => l[0] === '/en/exchange/okx#how-to') && c.links.some((l) => l[0] === '/en/go/whatsapp'), JSON.stringify(c)); }
  await run('xm', '12345', { status: 200, body: { success: true, data: { state: 'chua-kiem', reason: 'busy', masked: '1234•••45' } } });
  c = await card();
  check('L59 chua-kiem busy: textBusy + support channel 1 & 2', c && c.text === t.result.textBusy.replace('{broker}', 'XM') && eq(c.links.map((l) => l[0]), ['/en/go/whatsapp', 'mailto:backcomtrader.vn%40gmail.com']), JSON.stringify(c));
  await run('xm', '12345', { status: 429, headers: { 'retry-after': '3600' }, body: { success: false, data: { limit: 5 } } });
  c = await card();
  check('L57 429 -> het-luot with {max} and {wait} (Retry-After seconds), dl hidden', c && c.state === 'het-luot' && c.text.includes('5') && c.text.includes('1 hour') && !c.dl, JSON.stringify(c));
  await run('xm', '12345', { status: 503, body: {} });
  c = await card();
  check('L57 >=500 -> network error', !c && (await page.locator('[data-ac=status]').textContent()) === t.errors.network);
  await run('xm', '12345', { status: 200, body: { success: true, data: { state: 'weird' } } });
  check('L57 unknown state -> generic', (await page.locator('[data-ac=status]').textContent()) === t.errors.generic);
  await run('xm', '12345', { status: 200, body: { success: true, data: { state: 'dong-bo', masked: 'x' } } });
  c = await card();
  check('L57 dong-bo without pollToken -> chua-kiem/upstream_error', c && c.state === 'chua-kiem', JSON.stringify(c));
  // L58 polling
  await run('xm', '12345', (n) => (n === 1 ? { status: 200, body: { success: true, data: { state: 'dong-bo', masked: '1234•••45', pollToken: 'tok-1', retryAfterSec: 1 } } } : { status: 200, body: { success: true, data: { state: 'da-ve', masked: '1234•••45' } } }));
  const prog = await page.evaluate(() => { const p = document.querySelector('[role=progressbar]'); return p && [p.getAttribute('aria-valuemax'), !!document.querySelector('[data-act=stop]')]; });
  await page.waitForTimeout(3600);
  c = await card();
  check('L58 dong-bo: progressbar valuemax 360 + Stop; re-POST {pollToken} after retryAfterSec (clamped >=3 s)', eq(prog, ['360', true]) && posts.length === 2 && posts[1].pollToken === 'tok-1' && c && c.state === 'da-ve', `${JSON.stringify(prog)} posts=${JSON.stringify(posts)} state=${c && c.state}`);
  await run('xm', '12345', { status: 200, body: { success: true, data: { state: 'dong-bo', pollToken: 'tok-2', retryAfterSec: 3 } } });
  await page.locator('[data-act=stop]').click();
  await page.waitForTimeout(3300);
  check('L58 Stop cancels polling', posts.length === 1 && !(await card()), `posts ${posts.length}`);
  // L72 switching broker aborts in-flight
  await run('xm', '12345', { hold: true });
  await pick(on('hfm') ? 'hfm' : 'exness'); // any other broker (HFM is hidden)
  const ab = await page.evaluate(() => [document.querySelector('[data-ac=submit]').disabled, !!document.querySelector('[data-ac=result] section')]);
  check('L72 switching broker aborts in-flight request (form usable again)', eq(ab, [false, false]), ab.join(','));
  // offline fallback (no backend: 404) -> chat-channel CTA, never a fake verdict
  await run('xm', '12345', { status: 404, body: {} });
  c = await card();
  check('OFFLINE account-check 404 -> chua-kiem with support channels (no fake verdict)', c && c.state === 'chua-kiem' && c.links.some((l) => l[0] === '/en/go/whatsapp'), JSON.stringify(c));
  await storageClean(page, 'A2 account-checker: no tool storage');
  // VI specifics
  await page.goto(`${BASE}/vi/tools/kiem-tra-tai-khoan`);
  if (!CX.length) skipT('L60 VI crypto note (no crypto tab)');
  else { await page.locator('[data-kind=crypto]').click();
  const note = await page.evaluate(() => { const n = document.querySelector('[data-ac=vinote]'); return n && !n.hidden ? n.textContent : null; });
  check('L60 VI crypto note', note === ACC.vi.form.viCryptoNote, note); }
  if (on('bitunix')) { await page.locator('[data-broker=bitunix]').click();
  await page.locator('[data-ac=value]').fill('12345678'); await page.locator('[data-ac=submit]').click(); }
  else { mode = { status: 404, body: {} }; await pick('xm'); await page.locator('[data-ac=value]').fill('12345'); await page.locator('[data-ac=submit]').click(); await page.waitForTimeout(300); }
  const vl = await page.evaluate(() => [...document.querySelectorAll('[data-ac=result] a')].map((a) => a.getAttribute('href')));
  check('L59 VI support channels /vi/go/telegram + /vi/go/zalo', eq(vl, ['/vi/go/telegram', '/vi/go/zalo']), vl.join(','));
  const vw = await page.setViewportSize({ width: 375, height: 800 }).then(() => page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]));
  check('R375 account-checker: no horizontal scroll', vw[0] <= vw[1], vw.join('>'));
  await ctx.close();
}

// ------------------------------------------------------------------------------------------------ fear & greed
async function fgi(browser) {
  const DAY = 86400;
  const series = (vals, newestTs) => ({ name: 'Fear and Greed Index', data: vals.map((v, i) => ({ value: String(v), value_classification: v <= 25 ? 'Extreme Fear' : v <= 46 ? 'Fear' : v <= 54 ? 'Neutral' : v <= 75 ? 'Greed' : 'Extreme Greed', timestamp: String(newestTs - i * DAY) })) });
  const NEWEST = Date.UTC(2026, 11, 1) / 1000;
  const M = MSG.en.feargreed;
  const BANDKEY = { xfear: 'bandXfear', fear: 'bandFear', neutral: 'bandNeutral', greed: 'bandGreed', xgreed: 'bandXgreed' };
  const ctx = await newCtx(browser);
  const url = `${BASE}/en/tools/fear-greed-index`;
  let body = null, status = 200, reqs = [];
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-01T12:00:00Z'));
  await page.route('https://api.alternative.me/**', (r) => { reqs.push(r.request().url()); return r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) }); });
  const read = () => page.evaluate(() => {
    const n = document.querySelector('.bcfg-needle'), dots = [...document.querySelectorAll('.fg-dot')], line = document.querySelector('.fg-line');
    const d = line && line.getAttribute('d'), m = d && d.match(/(-?[\d.]+) (-?[\d.]+)$/);
    return { num: document.querySelector('.fg-num') && document.querySelector('.fg-num').textContent, lbl: document.querySelector('.fg-lbl') && document.querySelector('.fg-lbl').textContent, angle: n && parseFloat(n.style.getPropertyValue('--bcfg-angle')), lastY: m && parseFloat(m[2]), top: dots.length && parseFloat(dots[dots.length - 1].style.top), lefts: dots.map((x) => parseFloat(x.style.left)), cmp: [...document.querySelectorAll('.fg-cmp li b')].map((b) => +b.textContent), stats: document.querySelector('.fg-hist-s') && document.querySelector('.fg-hist-s').textContent, aria: document.querySelector('.fg-gauge') && document.querySelector('.fg-gauge').getAttribute('aria-label'), stale: document.querySelector('.fg-stale') && document.querySelector('.fg-stale').textContent, empty: document.querySelector('.fg-empty') && document.querySelector('.fg-empty').textContent };
  });
  for (const [i, v] of vec('fear-greed/value').entries()) {
    body = series(Array(31).fill(v.input.value), NEWEST); status = 200;
    await page.goto(url);
    await page.waitForFunction((x) => document.querySelector('.fg-num') && document.querySelector('.fg-num').textContent === String(x) && document.querySelectorAll('.fg-dot').length === 30, v.input.value);
    const g = await read(), e = v.expected;
    const ok = Math.abs(g.angle - e.needleAngleDeg) < 1e-9 && Math.abs(g.lastY - e.chartY) < 1e-9 && Math.abs(g.top - e.dotTopPct) < 1e-9 && g.lbl === M[BANDKEY[e.band]];
    check(`TV fgi-value#${i + 1} ${v.input.value} -> ${e.band}`, ok, JSON.stringify({ angle: g.angle, lastY: g.lastY, top: g.top, lbl: g.lbl }), true);
  }
  check('L61 live fetch to api.alternative.me (CORS *) from the browser', reqs.length > 0 && /api\.alternative\.me\/fng\//.test(reqs[0]), reqs[0]);
  for (const v of vec('fear-greed/summary')) {
    body = FNG31; status = 200;
    await page.goto(url);
    await page.waitForFunction(() => document.querySelector('.fg-num') && document.querySelector('.fg-num').textContent === '12' && document.querySelectorAll('.fg-dot').length === 30);
    const g = await read(), e = v.expected;
    const stats = M.historyStats.replace('{high}', e.high).replace('{low}', e.low).replace('{avg}', e.avg);
    check('TV fgi-summary now/yesterday/7d/30d, high/low/avg, dot lefts', eq(g.cmp, [e.now, e.yesterday, e.d7, e.d30]) && g.stats === stats && eq(g.lefts, e.dotLeftPct), JSON.stringify({ cmp: g.cmp, stats: g.stats, lefts: g.lefts }), true);
    check('L64 gauge aria-label "Fear & Greed Index: {value} — {label}"', g.aria === M.gaugeAria.replace('{value}', 12).replace('{label}', M.bandXfear), g.aria);
    const misc = await page.evaluate(() => ({ y: [...document.querySelectorAll('.fg-yaxis span')].map((s) => s.textContent), x: [...document.querySelectorAll('.fg-xaxis span')].map((s) => s.textContent), legend: [...document.querySelectorAll('.fg-legend em')].map((s) => s.textContent), h: Math.round(document.querySelector('.fg-plot').getBoundingClientRect().height), anim: getComputedStyle(document.querySelector('.bcfg-needle')).animationName, dur: getComputedStyle(document.querySelector('.bcfg-needle')).animationDuration, last: document.querySelector('.fg-dot.is-last') === [...document.querySelectorAll('.fg-dot')].pop() }));
    check('L66 y labels 100/75/50/25/0, x labels first/last date (EN dd Mon yyyy)', eq(misc.y, ['100', '75', '50', '25', '0']) && eq(misc.x, ['02 Nov 2026', '01 Dec 2026']), JSON.stringify(misc));
    check('L63 legend five ranges', eq(misc.legend, ['0–25', '26–46', '47–54', '55–75', '76–100']), misc.legend.join(','));
    check('L66 chart 170px at sm+, last dot emphasised', misc.h === 170 && misc.last, JSON.stringify(misc));
    check('L65 needle sweep animation 1.2s', misc.anim === 'bcfg-sweep' && misc.dur === '1.2s', `${misc.anim} ${misc.dur}`);
    await page.setViewportSize({ width: 375, height: 800 });
    const mh = await page.evaluate(() => [Math.round(document.querySelector('.fg-plot').getBoundingClientRect().height), document.documentElement.scrollWidth, innerWidth]);
    await page.setViewportSize({ width: 1280, height: 900 });
    check('L66 chart 130px on mobile', mh[0] === 130, mh[0]);
    check('R375 fear-greed: no horizontal scroll', mh[1] <= mh[2], `${mh[1]}>${mh[2]}`);
  }
  // L67 stale (newest source date before today UTC)
  body = series(Array(31).fill(40), NEWEST - 2 * DAY); status = 200;
  await page.goto(url);
  await page.waitForFunction(() => document.querySelector('.fg-num') && document.querySelector('.fg-num').textContent === '40');
  let g = await read();
  check('L67 staleNotice when newest reading is before today UTC', g.stale === M.staleNotice.replace('{date}', '29 Nov 2026'), g.stale);
  body = series(Array(31).fill(40), NEWEST); await page.goto(url);
  await page.waitForFunction(() => document.querySelector('.fg-num') && document.querySelector('.fg-num').textContent === '40');
  g = await read();
  check('L67 no stale notice when newest reading is today', !g.stale, g.stale);
  body = { name: 'x', data: [] }; await page.goto(url); await page.waitForTimeout(400);
  g = await read();
  check('L67 empty state when the source returns no data', g.empty === M.empty, g.empty);
  status = 500; body = {}; await page.clock.setFixedTime(new Date('2026-12-03T12:00:00Z')); await page.goto(url); await page.waitForTimeout(400);
  g = await read();
  check('OFFLINE fear-greed: source down -> keeps the build-time snapshot (stale notice shown)', g.num !== null && !!g.stale, JSON.stringify({ num: g.num, stale: g.stale }));
  await storageClean(page, 'A2 fear-greed: no tool storage');
  await page.close();
  await ctx.close();
  // L65 reduced motion
  const rctx = await newCtx(browser, { reducedMotion: 'reduce' });
  const rp = await rctx.newPage();
  await rp.route('https://api.alternative.me/**', (r) => r.abort());
  await rp.goto(url);
  const an = await rp.evaluate(() => getComputedStyle(document.querySelector('.bcfg-needle')).animationName);
  check('A6/L65 reduced motion disables the needle sweep', an === 'none', an);
  await rctx.close();
}

// ------------------------------------------------------------------------------------------------ hub
async function hub(browser) {
  const ctx = await newCtx(browser, { tz: 'Asia/Ho_Chi_Minh' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-01T03:47:20Z'));
  const apiLog = [];
  let apiResp = { status: 200, body: ECON_API_SAMPLE };
  await page.route('**/api/econcal/**', (r) => { const u = new URL(r.request().url()); apiLog.push(u.pathname + u.search); return r.fulfill({ status: apiResp.status, contentType: 'application/json', body: JSON.stringify(apiResp.body) }); });
  await page.goto(`${BASE}/vi/tools`);
  await page.waitForFunction(() => !/Đang tải/.test(document.querySelector('[data-mn=news]').textContent));
  const links = await page.evaluate(() => [...document.querySelectorAll('.hub-groups a')].map((a) => a.getAttribute('href')));
  // app CTA on our own domain (docs/DECISIONS.md "NO backcom.io anywhere"); layout v3 puts the chart + library tiles first in the
  // bento, the source tools keep their order (filtered below).
  const exp = ['/vi/tools/economic-calendar', '/vi/tools/gio-giao-dich-forex', '/vi/tools/chi-so-so-hai-tham-lam', '/vi/tools/position-size-calculator', '/vi/tools/candlestick-patterns', '/vi/so-sanh-hoan-phi-cac-san', '/vi/tools/kiem-tra-tai-khoan', '/vi/app/register'];
  const sourceOrder = links.filter((h) => exp.includes(h));
  check('L7 hub lists the tools in source order + app CTA (plus BackCom chart/library)', eq(sourceOrder, exp) && links.includes('/vi/tools/chart') && links.includes('/vi/library'), links.join(' '));
  const faq = await page.evaluate(() => document.querySelectorAll('.hub-faq details').length);
  check('L7 FAQ uses native <details>', faq > 0, faq);
  const mn = await page.evaluate(() => ({ clock: document.querySelector('[data-mn=clock]').textContent, sess: [...document.querySelectorAll('[data-mn=sessions] .mn-s')].map((s) => s.textContent), next: document.querySelector('[data-mn=next]').textContent, news: document.querySelector('[data-mn=news]').textContent }));
  check('L8 VI clock in Asia/Ho_Chi_Minh, 24h, 30s tick', mn.clock === '10:47', mn.clock);
  check('L8 sessions Sydney/Tokyo/London/New York with open–close + Đang mở/Đóng', mn.sess.length === 4 && /^Sydney03:00–12:00Đang mở$/.test(mn.sess[0]) && /^London15:00–00:00Đóng$/.test(mn.sess[2]), mn.sess.join(' | '));
  check('L8 footer "Phiên kế tiếp: {m} mở sau {h giờ m phút}"', /^Phiên kế tiếp: London mở sau 4 giờ 13 phút$/.test(mn.next), mn.next);
  check('L8 news: GET /api/econcal/week.json?from=D(now)&to=D(now+7d) (same-origin)', apiLog[0] === '/api/econcal/week.json?from=2026-12-01&to=2026-12-08', apiLog.join(' '));
  const first = ECON_API_SAMPLE.days.flatMap((d) => d.rows).filter((r) => r.imp === 'high' && Date.parse(r.iso) > Date.parse('2026-12-01T03:47:20Z'))[0];
  check('L8 news: first future high-impact row (VI shows name)', !!first && mn.news.includes(first.name), `${mn.news} | exp ${first && first.name}`);
  // none / error / offline fallback
  apiResp = { status: 200, body: { from: 'x', to: 'y', days: [] } };
  await page.goto(`${BASE}/vi/tools`); await page.waitForFunction(() => !/Đang tải/.test(document.querySelector('[data-mn=news]').textContent));
  check('L8 news none: "Chưa có tin tác động cao trong 7 ngày tới"', (await page.locator('[data-mn=news]').textContent()) === 'Chưa có tin tác động cao trong 7 ngày tới');
  apiResp = { status: 404, body: {} };
  const snapReq = [];
  page.on('request', (r) => { if (/econcal\.json/.test(r.url())) snapReq.push(r.url()); });
  await page.goto(`${BASE}/vi/tools`); await page.waitForFunction(() => !/Đang tải/.test(document.querySelector('[data-mn=news]').textContent));
  check('OFFLINE hub news: API 404 -> build-time calendar snapshot', snapReq.length > 0, snapReq.join(' '));
  await page.route('**/econcal.json', (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto(`${BASE}/vi/tools`); await page.waitForFunction(() => !/Đang tải/.test(document.querySelector('[data-mn=news]').textContent));
  check('L8 news error: "Mở Lịch Kinh Tế để xem tin sắp tới"', (await page.locator('[data-mn=news]').textContent()) === 'Mở Lịch Kinh Tế để xem tin sắp tới');
  // before mount clock --:--
  const p0 = await ctx.newPage();
  await p0.route('**/tools-hub.js', (r) => r.abort());
  await p0.goto(`${BASE}/en/tools`);
  check('L8 clock renders "--:--" before mount; loading copy', (await p0.locator('[data-mn=clock]').textContent()) === '--:--' && (await p0.locator('[data-mn=news]').textContent()) === 'Loading the calendar…');
  await p0.close();
  // EN: viewer zone, weekend copy
  await page.clock.setFixedTime(new Date('2026-12-05T12:00:00Z'));
  await page.goto(`${BASE}/en/tools`);
  const en = await page.evaluate(() => [document.querySelector('[data-mn=clock]').textContent, document.querySelector('[data-mn=next]').textContent]);
  check('L8 EN viewer zone ("Your time") + weekend copy "Closed for the weekend · {m} opens in {h}h {m}m"', en[0] === '19:00' && /^Closed for the weekend · Sydney opens in 34h 0m$/.test(en[1]), en.join(' | '));
  // static cards
  const cards = await page.evaluate(() => [...document.querySelectorAll('.mn-mini')].map((a) => a.textContent));
  check('L8 static lot example card 0.05 lot · $1,000 · 1% · 20-pip EURUSD', /0\.05 lot/.test(cards[0]) && /\$1,000/.test(cards[0]), cards[0]);
  // orphan card check (desktop) + responsive
  for (const w of [1280, 1440, 1920]) {
    await page.setViewportSize({ width: w, height: 900 });
    const orphans = await page.evaluate(() => [...document.querySelectorAll('.hub-cards')].map((g) => { const tops = [...g.children].map((c) => Math.round(c.getBoundingClientRect().top)); const rows = {}; tops.forEach((t) => { rows[t] = (rows[t] || 0) + 1; }); const counts = Object.values(rows); return { cols: Math.max(...counts), last: counts[counts.length - 1], n: tops.length }; }));
    const bad = orphans.filter((o) => o.cols > 1 && o.last === 1);
    check(`HUB no orphan card on desktop ${w}px`, bad.length === 0, JSON.stringify(orphans));
  }
  await page.setViewportSize({ width: 375, height: 800 });
  const sw = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  check('R375 hub: no horizontal scroll', sw[0] <= sw[1], sw.join('>'));
  await storageClean(page, 'A2 hub: no tool storage');
  await ctx.close();
}

// ------------------------------------------------------------------------------------------------ SEO wiring (static HTML)
async function seo() {
  const pages = ['vi/tools', 'en/tools', 'vi/tools/position-size-calculator', 'en/tools/position-size-calculator', 'vi/tools/economic-calendar', 'en/tools/economic-calendar', 'vi/tools/gio-giao-dich-forex', 'en/tools/forex-market-hours', 'vi/tools/candlestick-patterns', 'en/tools/candlestick-patterns', 'vi/tools/chi-so-so-hai-tham-lam', 'en/tools/fear-greed-index', 'vi/tools/kiem-tra-tai-khoan', 'en/tools/account-checker'];
  for (const p of pages) {
    const html = await (await fetch(`${BASE}/${p}`)).text();
    const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    const types = lds.flatMap((g) => (g['@graph'] || [g]).map((n) => n['@type']));
    const isHub = /tools$/.test(p);
    const need = isHub ? ['Organization', 'WebSite', 'CollectionPage', 'BreadcrumbList', 'ItemList', 'FAQPage'] : ['Organization', 'WebSite', 'WebPage', 'BreadcrumbList', 'WebApplication'];
    const missing = need.filter((t) => !types.includes(t));
    const rating = /"(Review|Rating|AggregateRating|aggregateRating|reviewRating)"/.test(JSON.stringify(lds));
    check(`SEO ${p}: one @graph with ${need.join('+')}, no ratings`, lds.length === 1 && !missing.length && !rating, `graphs ${lds.length} missing ${missing} rating ${rating}`);
    const hl = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)"/g)].map((m) => m[1]).sort();
    check(`SEO ${p}: hreflang vi/en/x-default + markdown twin link`, eq(hl, ['en', 'vi', 'x-default']) && /type="text\/markdown"/.test(html), hl.join(','));
    const skip = /class="bct-tool[^"]*"[^>]*data-md-skip|data-md-skip[^>]*class="bct-tool|data-mn-root[^>]*data-md-skip|data-md-skip[^>]*data-mn-root|<form[^>]*data-md-skip|data-ac-root[^>]*data-md-skip|data-md-skip[^>]*data-ac-root/.test(html);
    check(`SEO ${p}: interactive widget marked data-md-skip`, skip);
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    if (want('psc')) await psc(browser);
    if (want('econ')) await econ(browser);
    if (want('fxh')) await fxh(browser);
    if (want('candle')) await candle(browser);
    if (want('account')) await account(browser);
    if (want('fgi')) await fgi(browser);
    if (want('hub')) await hub(browser);
    if (want('seo')) await seo();
  } catch (e) {
    check('HARNESS crashed', false, e.stack);
  } finally {
    await browser.close();
  }
  const fail = results.filter((r) => !r.pass);
  console.log(`\n${results.length - fail.length}/${results.length} obligations passed; test vectors ${vectorsPassed}/${vectorsRun} (of ${TV.vectors.length})`);
  if (fail.length) { console.log('FAILED:'); fail.forEach((f) => console.log('  ' + f.id)); }
  process.exitCode = fail.length ? 1 : 0;
})();
