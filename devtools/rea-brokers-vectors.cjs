// REA brokers area: build test-vectors.json from live observations (measure/observed.json, measure/extras.json)
// plus pure-function vectors evaluated with the VERBATIM minified helpers from 42ujrnudpb9f-.js / 1kz88hnlrw7z_.js.
// Usage: node devtools/rea-brokers-vectors.cjs <brokersResearchDir>
const fs = require('fs');
const path = require('path');
const dir = process.argv[2];
const obs = JSON.parse(fs.readFileSync(path.join(dir, 'measure/observed.json'), 'utf8'));
const extras = JSON.parse(fs.readFileSync(path.join(dir, 'measure/extras.json'), 'utf8'));

// ---- verbatim helpers (copied from the shipped chunks, unchanged) ----
function v(e, t, s) { return Number.isFinite(e) ? Math.min(s, Math.max(t, e)) : t; } // 42 module 12297
function y(e) { return e >= 1e3 ? `$${Math.round(e).toLocaleString('en-US')}` : e >= 1 ? `$${(Math.round(100 * e) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}` : `$${e.toFixed(2)}`; }
function w(e) { return e.toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function x(e) { return `$${Number(e.toFixed(2)).toString()}`; } // 42 module 17868
function p(e) { return e >= 1e3 ? `$${Math.round(e).toLocaleString('en-US')}` : `$${(Math.round(100 * e) / 100).toLocaleString('en-US')}`; }
const h = (e, t) => e.replace(/\{(\w+)\}/g, (e, s) => (s in t ? String(t[s]) : e));
function u(e, t, s, a) { return 'weekly' === e.cadence && e.day ? h(s, { day: a[e.day] ?? '' }) : t[e.cadence].toLowerCase(); }
const qp = (s) => (s >= 1e6 ? `$${s / 1e6}M` : `$${s / 1e3}K`);
function freqRank(e) { let t = e.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd'); if ('' === t.trim()) return 1 / 0; let r = e.trim(); return /tuc thi|lap tuc|instant|real[\s-]?time/.test(t) || /즉시|실시간/.test(r) ? 0 : /ngay|daily|\bday\b/.test(t) || /매일|일간/.test(r) ? 1 : /tuan|week/.test(t) || /주간|매주/.test(r) ? 2 : /thang|month/.test(t) || /매월|월간|월초/.test(r) ? 3 : 1 / 0; } // 1kz88 fn a()
const sliderP = (u) => (Math.min(Math.max(u, 1), 500) - 1) / 499;
const ease = (o) => 1 - Math.pow(1 - o, 3);

const vectors = [];
const add = (o) => vectors.push({ id: `TV-${String(vectors.length + 1).padStart(3, '0')}`, ...o });

// ---- pure functions ----
const pf = (feature, obligation, fn, name, inputs) => add({ kind: 'pure-function', feature, obligation, function: name, source: 'verbatim-code-eval', cases: inputs.map((i) => ({ input: i, expected: fn(...(Array.isArray(i) ? i : [i])) })) });
pf('money format y() — forex calc + crypto calc headline/secondary', 'BRK-45', y, 'y(value)', [0, 0.004, 0.04995, 0.5, 0.796, 1, 2.5, 7.96, 19.9, 34.7, 979.08, 999.994, 999.995, 1000, 1592, 11749.44, 9552000]);
pf('number format w() — lots display', 'BRK-45', w, 'w(lots)', [0, 0.5, 2.5, 10, 123, 1000, 100000, 1.005, 2.345]);
pf('money format x() — hub per-lot cells', 'BRK-45', x, 'x(amount)', [7.96, 18, 18.4, 22.4, 0.0796, 12.8, 38, 1.005, 4]);
pf('money format p() — hub calculators', 'BRK-45', p, 'p(amount)', [0, 1, 2.5, 5, 62.5, 79.6, 150, 999.99, 1000, 1592, 25000, 50000000]);
pf('clamp v(e,min,max) — non-finite falls back to min', 'BRK-13', (e, a, b) => v(e, a, b), 'v(e,min,max)', [[123, 0, 1e5], [-5, 0, 1e5], [100001, 0, 1e5], [NaN, 0, 1e5], [Infinity, 0, 1e5], [1.5, 0, 1], [1e13, 0, 1e12]].map((a) => a.map((z) => (Number.isFinite(z) ? z : String(z)))));
vectors[vectors.length - 1].note = 'inputs "NaN"/"Infinity" mean the JS values NaN/Infinity; expected for NaN and Infinity is the min (0).';
vectors[vectors.length - 1].cases = [[123, 0, 1e5], [-5, 0, 1e5], [100001, 0, 1e5], [NaN, 0, 1e5], [Infinity, 0, 1e5], [1.5, 0, 1], [1e13, 0, 1e12]].map((a) => ({ input: a.map((z) => (Number.isFinite(z) ? z : String(z))), expected: v(...a) }));
pf('lots slider position --p', 'BRK-13', (l) => `${100 * sliderP(l)}%`, '--p for lots', [0, 1, 2.5, 10, 50, 123, 200, 500, 750, 100000]);
pf('crypto quick-pick label', 'BRK-21', qp, 'label(volume)', [1e4, 1e5, 25e4, 1e6, 25e5, 1e7, 5e7]);
pf('payout frequency rank (compare page)', 'BRK-51', freqRank, 'a(freq)', ['Hằng ngày', 'Đầu tháng', 'Daily', 'Monthly', 'Tức thì', 'Instant', 'Real-time', 'Hằng tuần', 'Weekly', '', 'Thứ Hai hằng tuần', 'Every Monday', 'Vài phút sau khi lệnh đóng']);
vectors[vectors.length - 1].cases.forEach((c) => { if (c.expected === Infinity) c.expected = 'Infinity'; });
pf('cadence wording u() (en)', 'BRK-42', (c) => u(c, { instant: 'Instant', hourly: 'Hourly', daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' }, 'every {day}', ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']), 'u(split)', [{ pct: 30, cadence: 'weekly', day: 1 }, { pct: 20, cadence: 'hourly', day: null }, { pct: 60, cadence: 'instant', day: null }, { pct: 20, cadence: 'weekly', day: null }, { pct: 10, cadence: 'monthly', day: null }]);
pf('count-up easing (380 ms, easeOutCubic)', 'BRK-17', (from, to, t) => { const o = Math.min(1, t / 380); return from + (to - from) * ease(o); }, 'value(from,to,elapsedMs)', [[79.6, 1592, 0], [79.6, 1592, 95], [79.6, 1592, 190], [79.6, 1592, 285], [79.6, 1592, 380], [79.6, 1592, 500]]);

// ---- forex calc formulas from data (cross-checked by observed flows below) ----
const ex = JSON.parse(fs.readFileSync(path.join(dir, 'data/vi_broker_exness.json'), 'utf8')).find((c) => c.component === 'RebateCalc').props;
add({ kind: 'formula', feature: 'forex calc monthly/yearly from rate table (vi exness)', obligation: 'BRK-14', source: 'data/vi_broker_exness.json + verbatim y()', formula: 'month = y(lots * cells[tier]); year = "≈ " + y(12 * lots * cells[tier])', cases: [['standard', 'XAUUSD', 10], ['pro', 'EURUSD', 10], ['raw', 'EURUSD', 10], ['standard_cent', 'XAUUSD', 10], ['standard', 'XAGUSD', 123], ['standard_cent', 'GBPUSD', 7]].map(([t, s, l]) => { const r = ex.rows.find((q) => q.symbol === s).cells[t]; return { input: { tier: t, symbol: s, lots: l }, expected: { rate: r, month: y(l * r), year: '≈ ' + y(12 * l * r) } }; }) });

// ---- observed UI flows ----
const fxPick = (o) => ({ tier: o.tier, symbol: o.symbol, lotsInput: o.lotsInput, range: o.range, rangeP: o.rangeP, bubble: o.bubble, month: o.month, year: o.year, formula: o.formula, none: o.none, chipsPressed: o.chips.filter((c) => c[1] === 'true').map((c) => c[0]), cmp: o.cmp.map((c) => ({ text: c.text.replace(/\s+/g, ' '), pressed: c.pressed === 'true', fill: c.fill })) });
for (const [k, page, obl] of [['vi-exness', '/vi/broker/exness', 'BRK-13,BRK-14,BRK-16'], ['en-xm', '/en/broker/xm', 'BRK-11,BRK-14'], ['vi-hfm', '/vi/broker/hfm', 'BRK-15'], ['vi-tickmill', '/vi/broker/tickmill', 'BRK-11'], ['vi-vtmarkets', '/vi/broker/vtmarkets', 'BRK-11,BRK-14']]) {
  const o = obs[k];
  if (!o || o.error) continue;
  add({ kind: 'ui-flow', feature: 'forex RebateCalc', page, obligation: obl, source: `measure/observed.json#${k} (live, ${o.measuredAt}, reducedMotion=reduce)`,
    driver: 'root=.bk4-calc; chip "N lot"=.bk4-chip-btn; lots=input.bk4-num (fill); range=input[type=range] (set value + input event); tier/symbol=button[role=combobox] then .bk4-menu[data-open] .bk4-opt (or .bk4-seg-btn when segmented); cmp=.bk4-cmpbar nth',
    initial: fxPick(o.initial), tierOptions: o.tierOptions, symbolOptions: o.symbolOptions, cta: o.initial.cta,
    steps: o.steps.filter((s) => !s.error).map((s) => ({ input: s.input, expected: fxPick(s.output) })) });
}
for (const [k, page] of [['en-okx', '/en/exchange/okx'], ['en-binance', '/en/exchange/binance'], ['en-bitunix', '/en/exchange/bitunix']]) {
  const o = obs[k];
  if (!o || o.error) continue;
  add({ kind: 'ui-flow', feature: 'crypto RebateCalc', page, obligation: 'BRK-21,BRK-22', source: `measure/observed.json#${k} (live, ${o.measuredAt})`,
    driver: 'root=.bk4-calc; volChip=.bk4-chip-btn text "$100K|$1M|$10M"; rateChip text "0.02%|0.05%|0.10%"; volume=input.bk4-num[step="1000"]; rate=input.bk4-num[step="0.005"]; outputs: fees=.bk4-calc-out p:first-child span:last-child, result=.bk4-big, lines=.bk4-calc-out ul li',
    initial: o.initial, steps: o.steps.filter((s) => !s.error).map((s) => ({ input: s.input, expected: s.output })) });
}
const hubPick = (x) => ({ count: x.count, toggle: x.toggle, groupLabels: x.groupLabels, pressed: x.groups.map((g) => g.chips.filter((c) => c[1] === 'true').map((c) => c[0])), rows: x.rows.map((r) => r.name), selected: x.rows.filter((r) => r.sel === 'true').map((r) => r.name), disabled: x.rows.filter((r) => r.selDisabled).map((r) => r.name), empty: x.empty, footer: x.footer[0], cmpbar: x.cmpbar, cmpCards: x.cmpCards.length, fxCalc: x.fxCalc ? { pressed: x.fxCalc.chips.filter((c) => c[1] === 'true').map((c) => c[0]), mode: x.fxCalc.mode, rows: x.fxCalc.rows.map((r) => ({ text: r.text, bar: r.bar, top: /is-top/.test(r.cls) })) } : undefined });
for (const [k, page, obl] of [['vi-broker-hub', '/vi/broker', 'BRK-31..BRK-39'], ['vi-broker-cmp', '/vi/broker', 'BRK-38'], ['en-broker-hub', '/en/broker', 'BRK-31..BRK-33'], ['en-exchange-hub', '/en/exchange', 'BRK-40..BRK-43,BRK-38']]) {
  const o = obs[k];
  if (!o || o.error) continue;
  add({ kind: 'ui-flow', feature: k.includes('exchange') ? 'CxTable hub' : 'FxTable hub', page, obligation: obl, source: `measure/observed.json#${k} (live, ${o.measuredAt})`,
    driver: 'bar=.bkh-bar; sort chips=.bkh-chips:nth-of-type(1) button (match text); filter chips=.bkh-chips:nth-of-type(2) button; search=input.bkh-q; toggle=.bkh-toggle; select=li.bkh-row .bkh-check; compare bar=.bkh-cmpbar (.bk2-cta = Compare/Hide, last button = Clear); empty reset=.bkh-table .border-dashed button; PickCompare=button with its label; FxCalc chips inside the rounded-3xl box that has an <ol>',
    note: 'steps whose click was intercepted in the headless run (cmpbar via .click) are omitted; see vi-broker-cmp for the compare-bar flow',
    initial: hubPick(o.initial), steps: o.steps.filter((s) => !s.error).map((s) => ({ input: s.input, expected: hubPick(s.output) })) });
}
{
  const o = obs['en-exchange-calc'];
  add({ kind: 'ui-flow', feature: 'CxCalc (exchange hub calculator)', page: '/en/exchange', obligation: 'BRK-44', source: `measure/observed.json#en-exchange-calc (live, ${o.measuredAt})`, driver: 'slider=#cx-vol (index 0..11, set value + input event); rate chips inside the same rounded-3xl box', initial: o.initial, steps: o.steps.map((s) => ({ input: s.input, expected: s.output })) });
}
for (const [k, page] of [['vi-compare', '/vi/so-sanh-hoan-phi-cac-san'], ['en-compare', '/en/so-sanh-hoan-phi-cac-san']]) {
  const o = obs[k];
  add({ kind: 'ui-flow', feature: 'compare page table sort', page, obligation: 'BRK-50,BRK-51', source: `measure/observed.json#${k} (live, ${o.measuredAt})`, driver: 'table=section.bct-tool table; click thead th button whose text matches input.click; status=[role=status]',
    initial: { caption: o.initial.caption, ariaSort: o.initial.ths.filter((t) => t.sort).map((t) => `${t.text}:${t.sort}`), rows: o.initial.rows.map((r) => r.split(' | ')[0]) },
    steps: o.steps.filter((s) => !s.error).map((s) => ({ input: s.input, expected: { caption: s.output.caption, status: s.output.status, ariaSort: s.output.ths.filter((t) => t.sort).map((t) => `${t.text}:${t.sort}`), rows: s.output.rows.map((r) => r.split(' | ')[0]) } })) });
}
// extras
add({ kind: 'ui-flow', feature: 'UTM attribution partner-link rewrite', page: '/vi/broker/exness', obligation: 'BRK-71', source: 'measure/extras.json#attribution (live)', driver: 'open page with query, wait for hydration, dispatch contextmenu on #bk2-cta a.bk2-cta and on first a[href^="https://app.backcom.io"], read href; sessionStorage bc_ad_src', cases: Object.entries(extras.attribution).filter(([k]) => k !== 'copyButton').map(([k, v]) => ({ label: k, ...v })) });
add({ kind: 'ui-flow', feature: 'copy referral code button', page: '/vi/broker/xm', obligation: 'BRK-60', source: 'measure/extras.json#attribution.copyButton (live)', expected: extras.attribution.copyButton });
add({ kind: 'ui-flow', feature: 'count-up animation samples (no reduced motion)', page: '/vi/broker/exness', obligation: 'BRK-17', source: 'measure/extras.json#countup (live)', expected: extras.countup, tolerance: 'timing ±1 frame; final value must equal $1,592 by ~400 ms' });
add({ kind: 'ui-flow', feature: 'hash deep-link + mobile layout (390x844)', page: '/vi/broker/exness#da-co-tai-khoan, /vi/broker', obligation: 'BRK-62,BRK-66,BRK-95', source: 'measure/extras.json#hashAndMobile (live)', expected: extras.hashAndMobile });

const out = { generatedAt: new Date().toISOString(), area: 'brokers', site: 'https://backcom.io', note: 'ui-flow expectations are live observations of backcom.io on 2026-12-01; pure-function expectations come from evaluating the verbatim shipped helpers. Rates are data and may change; re-capture data/*.json before comparing rate-dependent flows.', count: vectors.length, vectors };
fs.writeFileSync(path.join(dir, 'test-vectors.json'), JSON.stringify(out, null, 1));
console.log('vectors', vectors.length);
