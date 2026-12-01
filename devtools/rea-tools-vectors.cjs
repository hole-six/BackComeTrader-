// Generate machine-readable test vectors for the /tools area by executing ORIGINAL code segments
// sliced verbatim from backcom.io turbopack modules (exported with REA export-web-scripts).
// Usage: node devtools/rea-tools-vectors.cjs  -> writes docs/research/rea/tools/test-vectors.json
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', 'docs', 'research', 'rea', 'tools');
const M = (p) => fs.readFileSync(path.join(ROOT, 'modules', p), 'utf8');
const { load } = require('./rea-tools-harness.cjs');
const between = (src, a, b) => { const i = src.indexOf(a); const j = src.indexOf(b, i + a.length); if (i < 0 || j < 0) throw new Error('slice ' + a); return src.slice(i, j); };

// ---------- Position size calculator (module 77036) ----------
const lot = M('1etg_-xy7zskn/77036.js');
const prodSrc = between(lot, 'let s=[{sym:"EURUSD"', ';function o(e)');
const fmtSrc = between(lot, 'function o(e){return"$"', 'function i(e,t)');
const parseSrc = between(lot, 'function i(e,t){', 'let c={USDJPY');
const computeSrc = between(lot, 'Y=(0,n.useMemo)(()=>V?', '(V):null,[V])').replace('Y=(0,n.useMemo)(()=>V?', '');
const psc = new Function(`${prodSrc};${fmtSrc}${parseSrc.replace(/,?\s*$/, '')}; const compute=${computeSrc}; return {products:s, money:o, parse:i, compute};`)();
function pscRun(inp) {
  const product = psc.products.find((p) => p.sym === inp.symbol);
  const defaultRate = { USDJPY: '150.00' };
  const rateStr = inp.rate !== undefined ? inp.rate : (defaultRate[inp.symbol] ?? '');
  const V = { product, balance: psc.parse(inp.balance, 'balance'), riskPct: psc.parse(inp.risk, 'percent'), mode: inp.mode, pips: psc.parse(inp.pips ?? '', 'pips'), entry: psc.parse(inp.entry ?? '', 'price'), stop: psc.parse(inp.stop ?? '', 'price'), rate: psc.parse(rateStr, 'rate') };
  const Y = psc.compute(V);
  const stopTxt = !Y.valid ? '0' : V.mode === 'pip' ? (V.pips ?? 0) + ' pip' : Y.stopDistance.toLocaleString('en-US', { minimumFractionDigits: Math.min(product.dec, 2), maximumFractionDigits: product.dec });
  return {
    lotsText: Y.valid ? Y.lots.toFixed(2) : '0.00',
    unitText: Y.valid ? (product.sym === 'XAUUSD' ? 'lot  ·  ' + Y.units.toFixed(2) + ' oz' : 'lot  ·  ' + Math.round(Y.units).toLocaleString('en-US') + ' ' + Y.unitLabel) : 'lot',
    warning: Y.warning, riskAmount: psc.money(Y.riskAmount), pipValue: Y.valid ? psc.money(Y.pipValueAtSize) : psc.money(0), stopDistance: stopTxt, lossIfStopped: Y.valid ? psc.money(Y.lossAtStop) : psc.money(0),
    raw: { lots: Y.lots, rawLots: Y.rawLots, pipValueUsd: Y.pipValueUsd, lossPerLot: Y.lossPerLot, valid: Y.valid },
  };
}
const pscCases = [
  ['default page state', { balance: '10,000', risk: '1', symbol: 'XAUUSD', mode: 'pip', pips: '50' }, 'drive-psc.results.json#T1-default'],
  ['xau 25000 2% 30pip', { balance: '25000', risk: '2', symbol: 'XAUUSD', mode: 'pip', pips: '30' }, 'drive-psc2.results.json#P2'],
  ['eurusd 25000 2% 30pip', { balance: '25000', risk: '2', symbol: 'EURUSD', mode: 'pip', pips: '30' }, 'drive-psc2.results.json#P3'],
  ['usdjpy default rate 150.00', { balance: '25000', risk: '2', symbol: 'USDJPY', mode: 'pip', pips: '30' }, 'drive-psc2.results.json#P4'],
  ['usdjpy rate cleared -> rate warning', { balance: '25000', risk: '1', symbol: 'USDJPY', mode: 'pip', pips: '30', rate: '' }, 'drive-psc.results.json#T5'],
  ['usdjpy price mode empty entry/stop', { balance: '25000', risk: '2', symbol: 'USDJPY', mode: 'price', entry: '', stop: '', rate: '150' }, 'drive-psc2.results.json#P5'],
  ['usdjpy price 150.000/149.800', { balance: '25000', risk: '2', symbol: 'USDJPY', mode: 'price', entry: '150.000', stop: '149.800', rate: '150' }, 'drive-psc2.results.json#P6'],
  ['usdjpy price risk 3 -> riskHigh', { balance: '25000', risk: '3', symbol: 'USDJPY', mode: 'price', entry: '150.000', stop: '149.800', rate: '150' }, 'drive-psc2.results.json#P7'],
  ['xau price keeps entry/stop 150/149.8', { balance: '25000', risk: '3', symbol: 'XAUUSD', mode: 'price', entry: '150.000', stop: '149.800' }, 'drive-psc2.results.json#P8'],
  ['xau price 2650/2645', { balance: '25000', risk: '3', symbol: 'XAUUSD', mode: 'price', entry: '2650.00', stop: '2645.00' }, 'drive-psc2.results.json#P9'],
  ['below min lot', { balance: '100', risk: '0.5', symbol: 'XAUUSD', mode: 'pip', pips: '50' }, 'drive-psc2.results.json#P10'],
  ['gbpusd decimal pips', { balance: '5000', risk: '1', symbol: 'GBPUSD', mode: 'pip', pips: '25.5' }, 'drive-psc2.results.json#P11'],
  ['non-numeric balance', { balance: 'abc', risk: '1', symbol: 'GBPUSD', mode: 'pip', pips: '25.5' }, 'drive-psc2.results.json#P12'],
  ['usdchf without rate', { balance: '25000', risk: '5', symbol: 'USDCHF', mode: 'pip', pips: '30' }, 'drive-psc.results.json#T8'],
  ['EU formatted balance 10.000,50 risk 5', { balance: '10.000,50', risk: '5', symbol: 'XAUUSD', mode: 'pip', pips: '50' }, 'drive-psc.results.json#T11'],
  ['zero balance', { balance: '0', risk: '5', symbol: 'XAUUSD', mode: 'pip', pips: '50' }, 'drive-psc.results.json#T12'],
  ['comma risk 1,5 and zero stop', { balance: '10000', risk: '1,5', symbol: 'XAUUSD', mode: 'pip', pips: '0' }, 'drive-psc.results.json#T13'],
  ['zero risk', { balance: '10000', risk: '0', symbol: 'XAUUSD', mode: 'pip', pips: '50' }, 'drive-psc.results.json#T14'],
  ['usdcad rate 1.38 40pip 2%', { balance: '10000', risk: '2', symbol: 'USDCAD', mode: 'pip', pips: '40', rate: '1.38' }, 'derived'],
  ['nzdusd 1000 1% 20pip', { balance: '1000', risk: '1', symbol: 'NZDUSD', mode: 'pip', pips: '20' }, 'derived (index card example 0.05 lot uses EURUSD)'],
  ['eurusd index example 1000 1% 20pip', { balance: '1000', risk: '1', symbol: 'EURUSD', mode: 'pip', pips: '20' }, 'drive-index.results.json (0.05 lot)'],
];
const pscVectors = pscCases.map(([name, input, evidence]) => ({ feature: 'position-size-calculator', name, input, expected: pscRun(input), evidence }));
const parseVectors = [['10,000', 'balance'], ['10.000,50', 'balance'], ['1.234.567', 'balance'], ['1,5', 'percent'], ['1,500', 'percent'], ['1,500', 'pips'], ['1,25', 'pips'], ['abc', 'balance'], ['$ 2,500.75', 'balance'], ['-50', 'pips'], ['150,25', 'rate']]
  .map(([v, k]) => ({ feature: 'position-size-calculator/parse', input: { value: v, kind: k }, expected: psc.parse(v, k) }));

// ---------- Forex market hours (module 99967 exports) ----------
const fx = load(path.join(ROOT, 'modules', '1etg_-xy7zskn', '99967.js'));
const times = ['2026-12-01T03:47:00Z', '2026-12-05T12:00:00Z', '2026-12-06T22:30:00Z', '2026-07-15T13:30:00Z', '2026-03-09T12:00:00Z', '2026-12-04T21:59:00Z', '2026-12-04T22:01:00Z'];
const fxVectors = [];
for (const iso of times) {
  const t = Date.parse(iso);
  for (const loc of ['vi', 'en']) {
    const rows = fx.marketsForLocale(loc).map((m) => { const s = fx.sessionState(m, t); return { key: m.key, name: fx.marketName(m, loc), isOpen: s.open, until: s.until ? new Date(s.until).toISOString() : null, countdown: s.until ? fx.formatDuration(s.until - t) : '—', clock24: fx.formatClock(t, m.tz, true), clock12: fx.formatClock(t, m.tz, false), offset: fx.formatOffset(fx.zoneOffsetMinutes(t, m.tz)), progressPct: Math.round(100 * fx.sessionProgress(s, t)), hoursLabel: `${String(m.open).padStart(2, '0')}:00 – ${String(m.close).padStart(2, '0')}:00` }; });
    for (const tz of loc === 'vi' ? ['Asia/Ho_Chi_Minh'] : ['UTC', 'America/New_York']) {
      const ds = fx.dayStartTs(t, tz);
      const segments = {}; for (const mm of fx.majorMarkets()) { segments[mm.key] = fx.sessionWindows(mm, t).map((w) => ({ o: Math.max(w.open, ds), c: Math.min(w.close, ds + 864e5) })).filter((w) => w.c > w.o).map((w) => ({ leftPct: (w.o - ds) / 864e5 * 100, widthPct: (w.c - w.o) / 864e5 * 100 })); }
      const overlaps = fx.sessionOverlaps(t, tz).map((o) => ({ keys: o.keys, start: fx.formatClock(o.start, tz, true), end: fx.formatClock(o.end, tz, true) }));
      const bars = fx.activityProfile(t, tz);
      fxVectors.push({ feature: 'forex-market-hours', input: { now: iso, locale: loc, timeZone: tz }, expected: { weekendClosed: fx.isWeekendClosed(t), forexWeekOpen: new Date(fx.forexWeek(t).open).toISOString(), forexWeekClose: new Date(fx.forexWeek(t).close).toISOString(), rows, segments, overlaps, nowBar: bars.findIndex((b) => b.isNow), barsLevelHeight: bars.map((b) => `${b.level}:${b.heightPct}`) }, evidence: 'modules/1etg_-xy7zskn/99967.js executed; cross-checked live in drive-fxh.results.json' });
    }
  }
}

// ---------- Economic calendar helpers (module 77942) ----------
const ec = M('01s_ftm1zq2ka/77942.js');
const ecHelpers = new Function(between(ec, 'function s(e){return e<10', 'let g=["AUD"') + '; return {d,u,x,m,p,h,f,b};')();
const bounds = { today: '2026-11-30', min: '2026-10-31', max: '2026-12-30' };
const pmm = { min: Math.ceil(ecHelpers.x(ecHelpers.p(bounds.today), ecHelpers.p(bounds.min)) / 7), max: Math.floor(ecHelpers.x(ecHelpers.p(bounds.today), ecHelpers.p(bounds.max)) / 7) };
const ecVectors = [
  ...[-5, -4, -1, 0, 1, 4, 5].map((k) => ({ feature: 'economic-calendar/week-range', input: { today: bounds.today, offset: k }, expected: { ...ecHelpers.f(bounds.today, k), allowed: k >= pmm.min && k <= pmm.max } })),
  { feature: 'economic-calendar/week-offset-bounds', input: bounds, expected: pmm },
  ...[['2026-11-01', '2026-12-29'], ['2026-12-20', '2026-12-01'], ['2026-09-01', '2026-10-05'], ['2026-12-25', '2027-02-01'], ['2026-11-30', '2026-12-13']].map(([a, z]) => ({ feature: 'economic-calendar/range-clamp', input: { from: a, to: z, bounds }, expected: { ...ecHelpers.b(a, z, bounds), days: ecHelpers.x(ecHelpers.b(a, z, bounds).from, ecHelpers.b(a, z, bounds).to) + 1, label: `${ecHelpers.h(ecHelpers.b(a, z, bounds).from)} → ${ecHelpers.h(ecHelpers.b(a, z, bounds).to)}` } })),
  ...['2026-11-30', '2026-12-06', '2027-01-01'].map((dt) => ({ feature: 'economic-calendar/monday-of-week', input: dt, expected: ecHelpers.p(dt) })),
];
// filter + ordering rule executed on the captured initial payload
const initial = JSON.parse(fs.readFileSync(path.join(ROOT, 'econ-initial-en.json'), 'utf8')).initial;
function ecFilter(days, today, view, sel, range, imp, cur) {
  const ordered = [...days.filter((e) => e.key >= today).sort((a, b) => (a.key < b.key ? -1 : 1)), ...days.filter((e) => e.key < today).sort((a, b) => (a.key > b.key ? -1 : 1))];
  return ordered.map((n) => { const inView = view === 'day' ? n.key === sel : n.key >= range.from && n.key <= range.to; let c = 0; n.rows.forEach((e) => { const off = (imp !== 'all' && (imp === 'high' ? e.imp !== 'high' : e.imp !== 'high' && e.imp !== 'medium')) || (cur !== 'all' && e.cur !== cur); if (!off) c++; }); return { key: n.key, visibleRows: c, hidden: !inView || c === 0 }; }).filter((d) => !d.hidden);
}
const wk = ecHelpers.f(bounds.today, 0);
for (const [imp, cur] of [['all', 'USD'], ['all', 'all'], ['high', 'all'], ['med', 'all'], ['med', 'CNY'], ['high', 'JPY']]) {
  ecVectors.push({ feature: 'economic-calendar/filter', input: { payload: 'econ-initial-en.json (EN, from 2026-10-31 to 2026-12-30, updated 06:01 30/11/2026 UTC)', today: bounds.today, view: 'week', offset: 0, impact: imp, currency: cur }, expected: { range: wk, days: ecFilter(initial.days, bounds.today, 'week', null, wk, imp, cur) } });
}
ecVectors.push({ feature: 'economic-calendar/filter', input: { payload: 'econ-initial-en.json', today: bounds.today, view: 'range', range: ecHelpers.b('2026-11-01', '2026-12-29', bounds), impact: 'med', currency: 'all' }, expected: { days: ecFilter(initial.days, bounds.today, 'range', null, ecHelpers.b('2026-11-01', '2026-12-29', bounds), 'med', 'all') } });

// ---------- Candlestick search (module 42858) ----------
const cs = M('1etg_-xy7zskn/42858.js');
const csSearch = new Function(between(cs, 'let s=["bull"', 'let p=(()=>{') + '; return {norm:o, filter:m};')();
const cardsEn = JSON.parse(fs.readFileSync(path.join(ROOT, 'i18n-candlestick-en.json'), 'utf8')).cards;
const csVectors = [];
for (const [group, query] of [['all', ''], ['bull', ''], ['bear', ''], ['cont', ''], ['neutral', ''], ['price', ''], ['bull', 'hammer'], ['all', 'doji'], ['all', 'w pattern'], ['all', 'zzzz'], ['all', 'mẹ bồng con'], ['all', '2 dinh'], ['all', 'Bua'], ['all', 'engulfing'], ['all', 'pin'], ['all', 'mo hinh nen'], ['all', 'ba'], ['price', 'head and shoulders']]) {
  csVectors.push({ feature: 'candlestick-patterns/filter', input: { group, query }, expected: { slugs: csSearch.filter(cardsEn, { group, query }).map((c) => c.slug) }, evidence: 'modules/1etg_-xy7zskn/42858.js m(); cross-checked drive-candle.results.json' });
}
// CRC32-seeded PRNG used by the detail chart
const prngSrc = between(cs, 'let p=(()=>{', 'function h(e){if(e.dir)');
const prng = new Function(prngSrc + '; return x;')();
for (const slug of ['bua', 'sao-mai', 'hai-day']) { const r = prng(slug); csVectors.push({ feature: 'candlestick-patterns/prng', input: { slug }, expected: { first8: Array.from({ length: 8 }, () => r()) } }); }
const golden = JSON.parse(fs.readFileSync(path.join(ROOT, 'candle-golden-svg.json'), 'utf8'));
for (const [slug, g] of Object.entries(golden)) csVectors.push({ feature: 'candlestick-patterns/detail-svg-golden', input: { slug, locale: 'en' }, expected: { svgLength: g.svg.length, svg: g.svg }, evidence: 'candle-golden-svg.json (live DOM)' });

// ---------- Account checker (module 59594) ----------
const ac = M('1bangrg_5utqw/59594.js');
const acRe = new Function(between(ac, 'let k=/^[^\\s@]', 'let f={existing') + '; return {k,p,g,b,x};')();
const brokers = { exness: { input: 'email', kind: 'forex', mode: 'auto' }, xm: { input: 'xm', kind: 'forex', mode: 'auto' }, hfm: { input: 'hfm', kind: 'forex', mode: 'auto' }, vantage: { input: 'email', kind: 'forex', mode: 'auto' }, icmarkets: { input: 'manual', kind: 'forex', mode: 'manual' }, okx: { input: 'uid', kind: 'crypto', mode: 'auto' }, bitunix: { input: 'manual', kind: 'crypto', mode: 'manual' } };
function acValidate(slug, raw) {
  const e = brokers[slug]; const n = raw.trim(); const t = n.includes('@') || e.input === 'email' ? n : n.replace(/[\s-]+/g, '');
  if (t.length > 254) return { normalized: t, error: e.input === 'email' || t.includes('@') ? 'invalidEmail' : acRe.x(e) };
  let err;
  switch (e.input) { case 'email': err = acRe.k.test(t) ? null : 'invalidEmail'; break; case 'xm': err = acRe.p.test(t) ? null : 'invalidAccount'; break; case 'hfm': err = acRe.g.test(t) ? null : 'invalidWallet'; break; case 'uid': err = acRe.b.test(t) ? null : 'invalidUid'; break; case 'manual': err = t.includes('@') ? (acRe.k.test(t) ? null : 'invalidEmail') : ((e.kind === 'crypto' ? acRe.b : acRe.p).test(t) ? null : acRe.x(e)); break; }
  return { normalized: t, error: err };
}
const mask = (t) => { const a = t.trim(); const r = a.lastIndexOf('@'); return r > 0 ? `${a.slice(0, Math.min(3, r))}•••${a.slice(r)}` : a.length <= 4 ? '•••' : a.length <= 6 ? `${a.slice(0, 2)}•••${a.slice(-1)}` : `${a.slice(0, 4)}•••${a.slice(-2)}`; };
const acVectors = [];
for (const [slug, v] of [['exness', 'abc'], ['exness', 'test@example.com'], ['exness', ' a@b.co '], ['exness', 'a@b.c'], ['xm', '12ab'], ['xm', '1234'], ['xm', '12345'], ['xm', '123 456-789'], ['xm', '1234567890123'], ['hfm', '123'], ['hfm', '1234'], ['okx', '12'], ['okx', '48291037'], ['okx', '123456789012345678901'], ['icmarkets', 'test@example.com'], ['icmarkets', '12345'], ['icmarkets', '1234'], ['bitunix', '12345678'], ['bitunix', '123']]) {
  const r = acValidate(slug, v); acVectors.push({ feature: 'account-checker/validate', input: { broker: slug, value: v }, expected: { ...r, sendsRequest: r.error === null && brokers[slug].mode === 'auto', manualResult: r.error === null && brokers[slug].mode === 'manual' ? { state: 'chua-kiem', reason: 'no_api', masked: mask(r.normalized) } : null } });
}
for (const v of ['test@example.com', 'ab@x.io', '1234', '123456', '1234567', '12345678']) acVectors.push({ feature: 'account-checker/mask', input: v, expected: mask(v) });
acVectors.push({ feature: 'account-checker/api', input: { method: 'POST', path: '/api/account-check', body: { broker: 'xm', value: '12345', locale: 'en' } }, expected: { status: 422, body: { success: false, error: 'invalid_input', errors: { captcha: ['failed'] }, data: null }, uiError: 'captcha' }, evidence: 'api/account-check-nocaptcha.txt' });
acVectors.push({ feature: 'account-checker/api', input: { method: 'POST', path: '/api/account-check', body: { broker: 'xm', value: 'ab', locale: 'en' } }, expected: { status: 422, body: { success: false, error: 'invalid_input', errors: { value: ['invalid_account'] }, data: null }, uiError: 'invalidAccount' }, evidence: 'api/account-check-invalid-value.json' });

// ---------- Fear & greed (server-rendered; derived from DOM evidence) ----------
const band = (v) => (v <= 25 ? 'xfear' : v <= 46 ? 'fear' : v <= 54 ? 'neutral' : v <= 75 ? 'greed' : 'xgreed');
const fgVectors = [0, 12, 25, 26, 46, 47, 50, 54, 55, 75, 76, 100].map((v) => ({ feature: 'fear-greed/value', input: { value: v }, expected: { band: band(v), needleAngleDeg: Math.round((-90 + 1.8 * v) * 10) / 10, chartY: 200 - 2 * v, dotTopPct: 100 - v } }));
const fng = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', 'fng-limit31.json'), 'utf8')).data;
const last30 = fng.slice(0, 30).map((d) => +d.value).reverse();
fgVectors.push({ feature: 'fear-greed/summary', input: { source: 'api/fng-limit31.json (alternative.me, 2026-12-01)' }, expected: { now: +fng[0].value, yesterday: +fng[1].value, d7: +fng[7].value, d30: +fng[30].value, high: Math.max(...last30), low: Math.min(...last30), avg: Math.round(last30.reduce((a, b) => a + b, 0) / last30.length), dotLeftPct: last30.map((_, i) => Math.round(i / 29 * 10000) / 100) }, evidence: 'fgi-dom.json / fgi-dom2.json (page shows 12/19/11/34, High 50 Low 10 Avg 19)' });

const out = { generated_at: new Date().toISOString(), source: 'backcom.io original code executed via devtools/rea-tools-vectors.cjs', counts: {}, vectors: [...pscVectors, ...parseVectors, ...fxVectors, ...ecVectors, ...csVectors, ...acVectors, ...fgVectors] };
for (const v of out.vectors) out.counts[v.feature] = (out.counts[v.feature] || 0) + 1;
fs.writeFileSync(path.join(ROOT, 'test-vectors.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out.counts, null, 1));
console.log(JSON.stringify(pscVectors.slice(0, 4).map((v) => [v.name, v.expected.lotsText, v.expected.unitText, v.expected.warning, v.expected.pipValue, v.expected.lossIfStopped]), null, 0));
