// parity-hub-analysis-news-bds — verifies the hub tabs Phân tích (analysis), News (news) and Khác → BĐS (bds) on
// /vi|en/tools/chart against docs/research/rea/turtle-hub/analysis-news-bds/{LEDGER.md,test-vectors.json}.
// Phase 1 (Node): every computed test vector against the pure cores exported by hub-analysis.js / hub-news.js / hub-bds.js.
// Phase 2 (browser, Playwright): the shipped modules mounted by the real hub shell, with SYNTHETIC fixtures served for our
//   own /data/* files and the public keyless sources (deterministic, offline). Any request to *.turtletrading.vn fails.
// Run from devtools/:  node parity-hub-analysis-news-bds.cjs [--only=node,analysis,news,bds,extra,mobile,en] [--headed]
// Server: starts `node scripts/serve.mjs <PORT>` itself when nothing answers (PORT env, default 4362).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const A = require(path.join(ROOT, 'assets/js/pages/hub-analysis.js'));
const N = require(path.join(ROOT, 'assets/js/pages/hub-news.js'));
const B = require(path.join(ROOT, 'assets/js/pages/hub-bds.js'));
const TV = require(path.join(ROOT, 'docs/research/rea/turtle-hub/analysis-news-bds/test-vectors.json'));
const PORT = +(process.env.PORT || 4362);
const BASE = `http://localhost:${PORT}`;
const SHOTS = path.join(ROOT, 'docs/research/upgrade/hub-analysis-news-bds');
fs.mkdirSync(SHOTS, { recursive: true });
const ONLY = ((process.argv.find((a) => a.startsWith('--only=')) || '').slice(7)).split(',').filter(Boolean);
const want = (s) => !ONLY.length || ONLY.includes(s);
const results = [];
const check = (name, pass, info) => { results.push({ name, pass: !!pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${!pass && info !== undefined ? '  → ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 400) : ''}`); };
const close = (a, b, eps = 1e-3) => a != null && b != null && Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ============================== phase 1: vectors ==============================
function runVector(v) {
  const i = v.input, e = v.expected, id = v.id;
  if (/^IPE-zone/.test(id)) { const z = A.zone(i.pct); return z[0] === e[0] && z[1] && z[2] && (i.pct == null ? z[2] === '—' : true); }
  if (/^IPE-quantile/.test(id)) return close(A.quantile(i.sorted, i.q), e);
  if (id === 'IPE-monthEnd') return JSON.stringify(A.monthEnd(i.rows)) === JSON.stringify(e);
  if (id === 'IPE-window-cut') return JSON.stringify(A.windowRows(i.rows, i.w).map((r) => r.time)) === JSON.stringify(e);
  if (id === 'IPE-windowStats-1') {
    const rows = [];
    for (let k = 0; k < 36; k++) { const y = 2022 + Math.floor(k / 12), m = String(k % 12 + 1).padStart(2, '0'); rows.push({ time: `${y}-${m}-15`, pe: 10 + (k % 6) }, { time: `${y}-${m}-28`, pe: 10.5 + (k % 6) }); }
    rows.push({ time: '2024-12-30', pe: -3 });
    const s = A.windowStats(rows, 'all'); return close(s.last, e.last) && close(s.mean, e.mean) && close(s.std, e.std) && close(s.pct, e.pct);
  }
  if (id === 'IPE-windowStats-short') { const rows = []; for (let k = 0; k < 23; k++) rows.push({ time: `20${20 + Math.floor(k / 12)}-${String(k % 12 + 1).padStart(2, '0')}-28`, pe: 10 }); return A.windowStats(rows, 'all') === null; }
  if (/^IPE-daykey/.test(id)) return A.dayKey(Date.parse(i.now)) === e;
  if (id === 'IPE-axis-clip') { const vals = []; for (let k = 0; k < 100; k++) vals.push(10 + (k % 10)); vals[60] = 180; const r = A.yAxis(vals, i.ms); return close(r.lo, e.lo) && close(r.hi, e.hi) && r.clipped === e.clipped; }
  if (id === 'IPE-axis-small') { const r = A.yAxis(i.values, i.ms); return close(r.lo, e.lo) && close(r.hi, e.hi) && r.clipped === e.clipped; }
  if (/^IPE-xstep/.test(id)) return A.xStep(i.y0, i.y1, i.W) === e;
  if (/^IPE-chartH/.test(id)) return A.chartH(i.W) === e;
  if (/^SCR-disc/.test(id)) return A.disc(i.iv, i.price) === e;
  if (/^SCR-inRange/.test(id)) return A.inRange(i.value, i.range) === e;
  if (id === 'SCR-overlay') { const o = A.overlay(Object.assign({}, i.base), i.live); return o.p === e.p && close(o.mc, e.mc) && close(o.pe, e.pe) && close(o.pb, e.pb) && o.disc === e.disc && close(o.mc_iv, e.mc_iv); }
  if (/^SCR-vnhours/.test(id)) return A.vnHours(Date.parse(i.now)) === e;
  if (/^SCR-sort/.test(id)) return JSON.stringify(A.sortRows(i.rows, i.key, i.dir).map((r) => r.s)) === JSON.stringify(e);
  if (id === 'US-sort-asc-nullfirst') return JSON.stringify(A.sortUs(i.rows, i.key, i.asc).map((r) => r.s)) === JSON.stringify(e);
  if (/^SCR-preset/.test(id)) return JSON.stringify(A.PRESETS[i.preset].v) === JSON.stringify(e);
  if (id === 'US-dcf3') return close(A.dcf3(i.base, i.g1, i.r, i.gT), e, 1e-9);
  if (id === 'US-impliedShares') return close(A.impliedShares(i.dcf, i.netcash), e, 1e-9);
  if (/^US-scenario/.test(id)) return close(A.scenarioIv(i.dcf, i.netcash, i.g), e, 1e-5);
  if (/^VAL-verdict/.test(id)) { const r = A.verdict(i.price, i.iv); const num = +(/([-+]?\d+)%$/.exec(r.badge) || [])[1]; return close(r.ivSafe, e.ivSafe) && close(r.margin, e.margin) && num === +(/([-+]?\d+)%$/.exec(e.badge) || [])[1] && (r.margin > 0) === /\+/.test(e.badge) && r.band === e.band && r.warn === e.warn; }
  if (/^LP-fmtUSD/.test(id)) return A.fmtUSD(i.n) === e;
  if (/^US-fmtUsd/.test(id)) return A.fmtUsdC(i.v) === e;
  if (id === 'SRCH-rank') return JSON.stringify(A.searchRank(i.q, i.candidates).map((x) => ({ s: x.c.s, score: x.score }))) === JSON.stringify(e);
  if (id === 'SRCH-slug') return A.searchScore(i.q, i.candidate) === e;
  if (/^CMP-best/.test(id)) return A.cmpBest(i.vals, i.better) === e;
  if (/^CMP-yrange/.test(id)) { const r = A.cmpYRange(i.y); return close(r[0], e[0]) && close(r[1], e[1]); }
  if (/^BDS-bucket/.test(id)) return B.bucket(i.v, i.cat) === e;
  if (/^BDS-legend/.test(id)) return JSON.stringify(B.legend(i.cat)) === JSON.stringify(e);
  if (/^BDS-prov-breaks/.test(id)) return JSON.stringify(B.provBreaks(i.values)) === JSON.stringify(e);
  if (/^BDS-nice/.test(id)) return B.nice(i.v) === e;
  if (/^BDS-trend-span/.test(id)) return B.spanYears(i.series) === +/%(\d+)/.exec(e)[1];
  if (id === 'BDS-trend-ch') return B.trendCh(i.first, i.last) === e;
  if (id === 'BDS-yield') return B.grossYield(i.rentPerMonthTrVND, i.pricePerM2Tr, i.cat, i.areaM2) === e;
  if (/^CAL-countdown/.test(id)) return N.countdown(i.seconds) === e;
  if (/^CAL-big/.test(id)) return N.isBig(i.title) === e;
  if (/^CAL-hot/.test(id)) return N.isHot(i.event, i.now) === e;
  if (/^CAL-ccy-fallback/.test(id)) return N.ccyFallback(i.saved, i.currencies) === e;
  if (/^CAL-filter/.test(id)) return JSON.stringify(N.calFilter(i.events, i.kind, i.ccy).map((x) => x.id)) === JSON.stringify(e);
  if (/^NEWS-fresh/.test(id)) return N.freshQuery(i.live) === e;
  if (id === 'LS-norm') return A.lsNorm(i.a, i.b) === e;
  if (/^LS-params/.test(id)) return A.lsParams(i.url, i.saved, i.nowMs) === e;
  if (id === 'WL-csv-export') return A.wlCsv(i.store) === e;
  if (id === 'WL-slug') return A.wlSlug(i.name) === e;
  return undefined;
}
// Reference values read off app.turtletrading.vn (Phân tích) on 2026-12-04; our formulas on the reference's own inputs
// (or on the same public upstream, recorded under server/test/fixtures/hubdata/) must land on the same numbers.
function phaseNumbers() {
  const near = (a, b, tol) => a != null && Math.abs(a - b) <= tol;
  // RIM (banks): VCB BVPS 30 370, ROE 19.0 %, 15 %, ke 10.3 %, g 3.5 %, payout 6 % → 93 925; ACB 17 920, 20.8 %, payout 14 % → 57 012
  const vcb = A.rimValue({ b0: 30370, roe1: 0.19, roeL: 0.15, ke: 0.103, g: 0.035, payout: 0.06 });
  const acb = A.rimValue({ b0: 17920, roe1: 0.208, roeL: 0.15, ke: 0.103, g: 0.035, payout: 0.14 });
  check('NUM VN banks: residual income model on the reference parameters lands within 1 % (VCB 93 925, ACB 57 012)', near(vcb / 93925, 1, 0.01) && near(acb / 57012, 1, 0.01), { vcb: Math.round(vcb), acb: Math.round(acb) });
  // US 3-stage DCF: AAPL FCF avg 114.5 B, g1 9.3 %, r 10 %, 14.5 B shares (net cash < 0 not added) → 156.37;
  // JPM NPAT avg 55.0 B, g1 10 %, r 9.5 %, 2.6556 B shares → 460.05; AMZN NPAT avg 55.8 B, 11.7 %, 9.5 %, net cash 57.4 B, 10.8 B → 131.25
  const iv = (b, g, r, nc, sh) => (A.dcf3(b, g, r, 0.025) + Math.max(0, nc)) / sh;
  const aapl = iv(114543333333, 0.0928, 0.10, -23.4e9, 14532182000), jpm = iv(55023666667, 0.10, 0.095, -478.6e9, 2655609509), amzn = iv(55781e6, 0.1173, 0.095, 57.4e9, 10813138306);
  check('NUM US DCF: AAPL 156.37, JPM 460.05, AMZN 131.25 within 0.5 % (sector discount rate, mean of revenue + net income CAGR, NPAT base)', near(aapl / 156.37, 1, 0.005) && near(jpm / 460.05, 1, 0.005) && near(amzn / 131.25, 1, 0.005), { aapl: aapl.toFixed(2), jpm: jpm.toFixed(2), amzn: amzn.toFixed(2) });
  // Index P/E, 10-year window, on the recorded upstream payloads
  const FX = path.join(ROOT, 'server/test/fixtures/hubdata/');
  const vci = JSON.parse(fs.readFileSync(FX + 'vci-pe-vnindex.json', 'utf8')).data.values.map((v) => ({ time: v.date, pe: v.value }));
  const sv = A.windowStats(vci, 10);
  check('NUM VN-Index P/E (Vietcap): 10.55 · mean 15.1 · ±1σ 12.7–17.5 · percentile ≈ 3 % (reference card)', near(sv.last, 10.55, 0.005) && near(sv.mean, 15.1, 0.05) && near(sv.mean - sv.std, 12.7, 0.06) && near(sv.mean + sv.std, 17.5, 0.06) && near(sv.pct, 3, 1.5), sv);
  const wpr = fs.readFileSync(FX + 'wpr-nasdaq-100.html', 'utf8'), rows = [];
  for (const m of wpr.matchAll(/Date\.UTC\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})\)\s*,\s*(-?[\d.]+)\s*\]/g)) rows.push({ time: m[1] + '-' + String(+m[2] + 1).padStart(2, '0') + '-' + m[3].padStart(2, '0'), pe: +m[4] });
  rows.push({ time: '2026-12-02', pe: 25.68 });
  const sn = A.windowStats(rows, 10);
  check('NUM Nasdaq 100 P/E (QQQ: worldperatio history + current): mean 27.6 · ±1σ 22.8–32.3 · percentile ≈ 42 %', near(sn.mean, 27.6, 0.05) && near(sn.mean - sn.std, 22.8, 0.1) && near(sn.mean + sn.std, 32.3, 0.1) && near(sn.pct, 42, 2), sn);
  // crypto project page helpers
  const day = 864e5, pts = Array.from({ length: 400 }, (_, i) => [Date.UTC(2025, 10, 1) + i * day, 10]);
  check('Crypto page: 1-year fee total, calendar-month sums, 30-day change', A.sum365(pts) === 3650 && A.monthSums(pts.slice(0, 31)).map((x) => x.m + ':' + x.v).join() === '2025-11:300,2025-12:10' && Math.round(A.chgOver([[0, 100], [30 * day, 125]], 30)) === 25);
}
function phaseNode() {
  const comp = TV.vectors.filter((v) => !v.observed), fails = [], unknown = [];
  comp.forEach((v) => { let r; try { r = runVector(v); } catch (err) { r = false; } if (r === undefined) unknown.push(v.id); else if (!r) fails.push(v.id); });
  check(`vectors (node): ${comp.length - fails.length - unknown.length}/${comp.length} computed vectors pass`, !fails.length && !unknown.length, { fails, unknown });
  // extra: CSV round trip, watchlist import merge, news clustering → hot, relative times, topic rules
  const lists = { A: ['FPT'] }; const r = A.wlImport(lists, A.wlCsv({ A: ['FPT', 'VNM'], 'B, c': ['hpg'] }));
  check('HUB-27 CSV import merges without duplicates, upper-cases symbols, header optional', r.added === 2 && lists.A.join() === 'FPT,VNM' && lists['B, c'][0] === 'HPG' && r.lists === 2, { r, lists });
  const t = 1e9, items = [{ title: 'Fed holds interest rates steady in December meeting', source: 'S1', ts: t }, { title: 'Fed holds rates steady at December meeting', source: 'S2', ts: t - 1800 }, { title: 'Oil climbs on supply worries', source: 'S1', ts: t - 60 }];
  N.clusterItems(items);
  check('HUB-64 hot = same story from ≥2 distinct sources within 6 h (token-overlap clustering)', items[0].hot && items[1].hot && !items[2].hot && N.HOT_MIN_SOURCES === 2);
  check('HUB-63 relative time labels (phút / giờ / ngày / ISO date)', N.relTime(t - 300, t) === '5 phút' && N.relTime(t - 7200, t) === '2 giờ' && N.relTime(t - 3 * 86400, t) === '3 ngày' && /^\d{4}-\d\d-\d\d$/.test(N.relTime(t - 90 * 86400, t)));
  check('HUB-55 topic rules (crypto / geopolitics / tech / markets)', N.topicOf('Bitcoin tops $100k') === 'crypto' && N.topicOf('New tariffs on China imports') === 'geopolitics' && N.topicOf('Nvidia unveils new chip') === 'tech' && N.topicOf('Stocks close higher') === 'markets');
  check('HUB-91 province scale bucketBy uses its own breaks', B.bucketBy(10, [12, 30, 61, 199, 365]) === 0 && B.bucketBy(400, [12, 30, 61, 199, 365]) === 5 && B.bucketBy(null, [1]) === -1);
  phaseNumbers();
  check('HUB-34 US scenarios: conservative floors growth at 0', A.scenarioIv({ base: 1e9, g1: 0.02, r: 0.09, gT: 0.025, iv: 10 }, 0, Math.max(0, 0.02 - 0.03)) > 0);
  // HUB-97 refresh-interval summary (behaviour of each is exercised in the browser phases: HUB-20, 45, 58, 70)
  const srcA = fs.readFileSync(path.join(ROOT, 'assets/js/pages/hub-analysis.js'), 'utf8'), srcN = fs.readFileSync(path.join(ROOT, 'assets/js/pages/hub-news.js'), 'utf8');
  check('HUB-97 intervals: prices 90 s, VN fast tick 15 s (VN hours), P/E daily key, news poll 60 s, calendar 30 min / 90 s hot + 60 s re-render',
    (srcA.match(/ctx\.every\(snapPoll, 90000\)/g) || []).length === 2 && (srcA.match(/ctx\.every\(fastPoll, 15000\)/g) || []).length === 2 && /dayKey\(Date\.now\(\)\)/.test(srcA) &&
    /60000|60e3/.test(srcN) && /hot \? 90000 : 30 \* 60000/.test(srcN) && /if \(calEvents\) draw\(\); \}, 60000\)/.test(srcN));
  // ticker / stock page cores (HUB-39, 45…49, 53, 92)
  check('HUB-46 CAGR over full years (partial year excluded; first/last positive values)', close(A.cagr([100, 120, 150, 180]), 21.6440, 1e-4) && close(A.cagr([100, 110, 121, 999], true), 10, 1e-6) && A.cagr([null, -5, 10]) === null && A.cagr([10]) === null);
  check('HUB-48 SMA 200 is null until 200 values, then the plain mean', (() => { const a = Array.from({ length: 250 }, (_, i) => i); const m = A.sma(a, 200); return m[198] === null && close(m[199], 99.5) && close(m[249], 149.5); })());
  const nowT = Date.parse('2026-12-02T05:00:00Z'), sec = (iso) => Date.parse(iso) / 1000;
  check('HUB-49 news age: today / yesterday / N days (< 7) / dd/mm / dd/mm/yyyy after 90 days (ICT days)',
    A.newsAge(sec('2026-12-01T18:00:00Z'), nowT) === 'hôm nay' && A.newsAge(sec('2026-12-01T10:00:00Z'), nowT) === 'hôm qua' && A.newsAge(sec('2026-11-28T05:00:00Z'), nowT) === '4 ngày trước' &&
    A.newsAge(sec('2026-11-20T05:00:00Z'), nowT) === '20/11' && A.newsAge(sec('2026-08-01T05:00:00Z'), nowT) === '01/08/2026' && A.newsAge(sec('2026-12-02T01:00:00Z'), nowT, 'en') === 'today');
  check('HUB-49 preview cut to 200 characters + "…" at a word boundary', A.cut('ab '.repeat(100), 200).endsWith('…') && A.cut('ab '.repeat(100), 200).length <= 201 && A.cut('short', 200) === 'short');
  check('HUB-45 price older than 7 days is stale; change label "±x (±y.yy%)"', A.priceStale(nowT / 1000 - 8 * 86400, nowT) && !A.priceStale(nowT / 1000 - 6 * 86400, nowT) && A.chgLabel(45600, 45000) === '+600 (+1.33%)' && A.chgLabel(44000, 45000) === '−1000 (−2.22%)' && A.chgLabel(1, 0) === null);
  const d0 = { base: 8000, g1: 0.105, r: 0.107, gT: 0.035, iv: 44202 }, sc = A.vnScenarios(d0);
  check('HUB-34/47 VN scenarios: good = g1 (= fair value), medium = g1 × 0.7, bad = g1 × 0.5 with discount × 1.1, decreasing', close(A.scenarioIvR(d0, 12231, sc[0][1], sc[0][2]), 44202, 1e-9) && close(sc[1][1], 0.0735, 1e-9) && close(sc[2][2], 0.1177, 1e-9) &&
    A.scenarioIvR(d0, 12231, sc[1][1], sc[1][2]) < 44202 && A.scenarioIvR(d0, 12231, sc[2][1], sc[2][2]) < A.scenarioIvR(d0, 12231, sc[1][1], sc[1][2]));
  check('HUB-53 regime labels: equity risk-on/off (+ strong), metals safe-haven, oil bull/bear; unknown key → raw key, neutral', A.regimeLabel('risk-on')[1] === 'up' && A.regimeLabel('strong-risk-off', 'en')[0] === 'Strong risk-off' && A.regimeLabel('safe-haven-up')[1] === 'up' && A.regimeLabel('bearish')[1] === 'dn' && A.regimeLabel('weird').join() === 'weird,flat');
  check('OUTLOOK header line: verdict, horizon, state, confidence, update time in ICT; reasons; every macro page has an outlook key',
    A.outlookLine({ verdict: { vi: 'Tiêu cực', en: 'Negative' }, horizon: { vi: '1–3 tháng', en: '1–3 months' }, state: { vi: 'Risk-off', en: 'Risk-off' }, confidence: 68, updated: '2026-12-04T08:30:00Z' }, 'vi') === 'Nhận định vĩ mô: Tiêu cực 1–3 tháng · trạng thái Risk-off · độ tự tin 68% · cập nhật 04/12 15:30' &&
    A.outlookLine(null, 'en') === 'Macro outlook: —' && A.olReason('slot 15:30 ICT') === 'Định kỳ 15:30' && A.olReason('release: CPI m/m', 'en') === 'After: CPI m/m' && A.olTone('pos') === 'up' &&
    Object.keys(A.OUTLOOK_KEY).join() === 'vn30,us500,crypto,gold,wti,usd');
  check('HUB-39 retry plan: 2 retries on errors, never on 404', A.shouldRetry(500, 0) && A.shouldRetry(0, 1) && !A.shouldRetry(500, 2) && !A.shouldRetry(404, 0));
  check('HUB-92 quarterly resample: mean of medians, min of mins, max of maxes, sum of counts', JSON.stringify(B.quarterly([['2024-01-01', 10, 8, 12, 5], ['2024-02-01', 12, 9, 14, 3], ['2024-04-01', 20, null, null, 1]])) === JSON.stringify([['2024-01-01', 11, 8, 14, 8], ['2024-04-01', 20, null, null, 1]]));
}

// ============================== fixtures (synthetic) ==============================
const NOW = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const IND = ['Ngân hàng', 'Bất động sản', 'Phần mềm & Dịch vụ', 'Thép', 'Bán lẻ'];
const SYMS = 'ALP BRV CTX DMN EKO FAL GRN HXT ITV JLA KRM LTS MVX NPO OQA PRT QSN RUV SWX TYZ UAB VBC WCD XDE YEF ZFG AGH BHI CIJ DJK EKL FLM GMN HNO IOP JPQ KQR LRS MST NTU'.split(' ');
const vnRows = SYMS.map((s, k) => ({ s, n: 'Công ty mẫu ' + s, ex: ['HOSE', 'HNX', 'UPCOM'][k % 3], ind: IND[k % 5], moat: ['wide', 'narrow', 'none', 'eroding', null][k % 5],
  p: 10000 + k * 1500, iv: k % 7 === 3 ? null : 9000 + ((k * 3700) % 40000), mc: 50000 - k * 1000, pe: k % 9 === 4 ? null : 4 + (k % 15), pb: 0.5 + (k % 6) * 0.4, ps: 1 + (k % 5), ev: 3 + (k % 10),
  roe: 5 + (k % 20), roic: 4 + (k % 18), roa: 1 + (k % 9), nm: 3 + (k % 22), dy: k % 8, yd: k % 10, vol: 100000 + k * 5000, de: 0.2 + (k % 8) * 0.3, rg: -5 + (k % 30), pg: -10 + (k % 40), fcf: k % 2 === 0 }));
const cryptoRows = ['AAVE', 'UNI', 'LDO', 'MKR', 'CRV', 'GMX', 'PENDLE', 'JUP'].map((s, k) => ({ s, n: s + ' Protocol', slug: s.toLowerCase(), gecko: s.toLowerCase(), cat: ['Lending', 'Dexs', 'Liquid Staking', 'CDP'][k % 4], p: 1 + k * 7.5, mc: 500 + k * 400, rev: k === 6 ? null : 20 + k * 15, tvl: 1000 + k * 300, pe: k === 6 ? null : (500 + k * 400) / (20 + k * 15), ry: k % 3 ? 2 + k : null, moat: null }));
function peSeries(base, amp, spike) {
  const data = []; let d = Date.UTC(2009, 0, 2), k = 0;
  while (d < NOW - 3 * 86400e3) { data.push({ time: iso(d).slice(0, 10), pe: +(base + amp * Math.sin(k / 40) + (k % 13) * 0.05).toFixed(2) }); d += 7 * 86400e3; k++; }
  if (spike) data[20].pe = spike;
  return data;
}
const IPE_DEF = [['vnindex', 'VN-Index', 'pe', 14, 3], ['vn30', 'VN30', 'pe', 13, 3], ['sp500', 'S&P 500', 'pe', 22, 4], ['sp500_cape', 'S&P 500 — CAPE', 'cape', 30, 5], ['ndx', 'Nasdaq 100', 'pe', 27, 5], ['jp225', 'Nikkei 225', 'pe', 20, 4, 160], ['dax', 'DAX', 'pe', 14, 2]];
const IPE = {}; IPE_DEF.forEach(([key, name, metric, b, a, sp]) => { IPE[key] = { key, name, metric, source: 'Fixture', source_url: 'https://example.org/fixture', proxy: key === 'dax', basis: key === 'dax' ? 'proxy basis' : '', data: peSeries(b, a, sp) }; });
const IPE_SUM = { items: IPE_DEF.map(([key]) => { const s = IPE[key], st = A.windowStats(s.data, '10'); return { key, name: s.name, metric: s.metric, source: s.source, source_url: s.source_url, proxy: s.proxy, basis: s.basis, stats: { last: s.data[s.data.length - 1].pe, mean10: st.mean, std10: st.std, pct10: st.pct } }; }) };
const usRows = [{ s: 'ACME', n: 'Acme Corp', sector: 'Tech', ps: 8, p: 100, iv: 150, mc: 5.21e12, pe: 25, pb: 6, roe: 30, nm: 20, dy: 0.5, de: 1.1, rg: 8, pg: 12, fcf3: true, dcfIn: { base: 1e11, g1: 0.08, r: 0.09, gT: 0.025, netcash: 5e10, method: 'FCF' } },
  { s: 'BOLT', n: 'Bolt Inc', sector: 'Energy', ps: 1.2, p: 40, iv: 30, mc: 9.26e10, pe: 12, pb: 1.5, roe: 14, nm: 8, dy: 3, de: 0.6, rg: -2, pg: 4, fcf3: false, dcfIn: { base: 2e9, g1: 0.03, r: 0.1, gT: 0.025, netcash: -1e9 } },
  { s: 'CRUX', n: 'Crux Ltd', sector: 'Health', p: 70, iv: null, mc: 2e10, pe: null, pb: 3, roe: 9, nm: 5, dy: 0, de: 0.3, rg: 15, pg: null, fcf3: true }];
function rss(items) { return `<?xml version="1.0"?><rss version="2.0"><channel><title>f</title>${items.map((it) => `<item><title>${it.title}</title><link>${it.url}</link><pubDate>${new Date(it.ts * 1000).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`; }
const nowS = Math.floor(NOW / 1000);
const mwItems = []; for (let k = 0; k < 130; k++) mwItems.push({ title: ['Stocks close higher as rate hopes build', 'Bitcoin price swings after ETF flows', 'Nvidia shares rise on chip demand', 'Tariff talks weigh on global trade', 'Treasury yields slip ahead of data'][k % 5] + ' #' + k, url: 'https://example.org/mw/' + k, ts: nowS - k * 1200 });
let newsExtra = [];
const feedJson = () => ({ items: [{ title: 'Central bank holds interest rates steady in December meeting', url: 'https://example.org/a1', source: 'Source A', ts: nowS - 600, tier: 'news', topic: 'markets' },
  { title: 'Central bank holds rates steady at December meeting', url: 'https://example.org/b1', source: 'Source B', ts: nowS - 900, tier: 'news', topic: 'markets' },
  { title: 'Weekly crypto market analysis: liquidity returns', url: 'https://example.org/c1', source: 'Source C', ts: nowS - 4000, tier: 'analysis', topic: 'crypto' }].concat(newsExtra) });
const gh = { items: [{ full_name: 'example/backtester', description: 'An open backtesting engine', html_url: 'https://github.com/example/backtester', pushed_at: iso(NOW - 3600e3), stargazers_count: 10 }] };
function econcal() {
  const mk = (offMin, cur, name, imp, f, a) => { const ms = NOW + offMin * 60e3; return { iso: new Date(ms + 7 * 3600e3).toISOString().slice(0, 19) + '+07:00', time: '', cur, flag: '', imp, name, titleEn: name, actual: a || '—', forecast: f || '—', previous: '1.0' }; };
  const rows = [mk(-300, 'USD', 'Retail Sales m/m', 'high', '0.2', '0.3'), mk(90, 'USD', 'ISM Services PMI', 'medium', '52'), mk(333, 'USD', 'CPI m/m', 'high', '0.3'), mk(600, 'EUR', 'ECB Rate Statement', 'high'), mk(900, 'JPY', 'Tankan index', 'medium'), mk(1200, 'USD', 'Unemployment Claims', 'high', '220K'), mk(200, 'GBP', 'Low thing', 'low')];
  return { data: { from: '', to: '', days: [{ key: 'x', rows }] } };
}
const earnings = { events: [{ ts: nowS + 7200, title: 'ACME — Acme Corp', eps_forecast: 2.1, eps_last: 1.9, session: 'BMO', mcap: 1e11 }] };
const vnEvents = { events: [{ ts: nowS + 86400, title: 'ĐHCĐ mẫu', note: 'Họp cổ đông thường niên (mẫu)' }] };
const gamma = [{ title: 'Will the central bank cut rates in December?', slug: 'cut-dec', volume24hr: 5e6, endDate: '2026-12-20T00:00:00Z', tags: [{ slug: 'economy', label: 'Economy' }], markets: [{ outcomes: '["Yes","No"]', outcomePrices: '["0.62","0.38"]', oneDayPriceChange: 0.03, clobTokenIds: '["111","222"]' }] },
  { title: 'Big final winner?', slug: 'sports-x', volume24hr: 9e6, endDate: '2026-12-30', tags: [{ slug: 'sports', label: 'Sports' }], markets: [{ outcomes: '["Yes","No"]', outcomePrices: '["0.5","0.5"]', clobTokenIds: '["3","4"]' }] },
  { title: 'Who wins the election?', slug: 'elec', volume24hr: 2e6, endDate: '2027-01-10', tags: [{ slug: 'politics', label: 'Politics' }], markets: [{ groupItemTitle: 'Candidate A', outcomePrices: '["0.55","0.45"]', clobTokenIds: '["5"]' }, { groupItemTitle: 'Candidate B', outcomePrices: '["0.40","0.60"]', clobTokenIds: '["6"]' }] }];
const kalshi = { markets: [{ question: 'Will the central bank cut rates in December?', category: 'Economy', outcomes: [{ label: 'Yes', p: 60, d: 2 }, { label: 'No', p: 40, d: -2 }], vol24: 12000, end: '2026-12-20', url: 'https://example.org/k1' }] };
const history = { history: [{ t: nowS - 86400 * 90, p: 0.4 }, { t: nowS - 86400 * 30, p: 0.55 }, { t: nowS, p: 0.62 }] };
const bdsSummary = { provinces: [{ slug: 'ha-noi', name: 'Hà Nội', n: 12, has: true, price: { dat: 140, 'nha-rieng': 180, 'chung-cu': 70 }, cnt: { dat: 12, 'nha-rieng': 12, 'chung-cu': 10 } },
  { slug: 'tp-hcm', name: 'TP.HCM', n: 15, has: true, price: { dat: 120, 'nha-rieng': 160, 'chung-cu': 65 }, cnt: { dat: 15, 'nha-rieng': 14, 'chung-cu': 1 } },
  { slug: 'ninh-binh', name: 'Ninh Bình', n: 2, has: true, price: { dat: 20 }, cnt: { dat: 2 } }] };
const bdsDistricts = { rows: [['cau-giay', 'Cầu Giấy', 'Hà Nội', 'ha-noi'], ['dong-da', 'Đống Đa', 'Hà Nội', 'ha-noi'], ['quan-1', 'Quận 1', 'TP.HCM', 'tp-hcm'], ['thu-duc', 'Thủ Đức', 'TP.HCM', 'tp-hcm']].flatMap(([slug, district, province, ps], k) => B.CATS.map((cat, j) => ({ slug, district, province, province_slug: ps, cat, cat_label: cat, price: 40 + k * 30 + j * 25, cagr: k === 3 && j === 0 ? null : 5 + k + j, span: 6, listings: 100 + k * 10, yield: cat === 'dat' ? null : 3 + k * 0.4, yield_z: 0, verdict: cat === 'dat' ? null : ['cheap', 'fair', 'rich'][(k + j) % 3] }))) };
const trendPts = (b, n) => { const out = []; for (let k = 0; k < n; k++) { const d = new Date(Date.UTC(2017, 1 + k * 3, 1)); out.push([d.toISOString().slice(0, 10), +(b * (1 + k * 0.03)).toFixed(1), b * 0.8, b * 1.2, 50]); } return out; };
const bdsTrend = { vn: { note: 'fixture', as_of: '2026-11', series: [{ name: 'Hà Nội', cat: 'chung-cu', points: trendPts(30, 40) }, { name: 'TP.HCM', cat: 'chung-cu', points: trendPts(35, 30) }, { name: 'Hà Nội', cat: 'dat', points: trendPts(80, 40) }] },
  'ha-noi': { series: [{ name: 'Cầu Giấy', cat: 'chung-cu', points: trendPts(40, 28) }, { name: 'Đống Đa', cat: 'chung-cu', points: trendPts(45, 20) }] } };
const bdsRegions = { regions: [{ slug: 'ha-noi', name: 'Hà Nội', n: 2 }, { slug: 'tp-hcm', name: 'TP.HCM', n: 0 }] };
const bdsProv = { type: 'Thành phố trực thuộc trung ương', tags: ['Thủ đô'], intro: 'Nội dung mẫu do BackComTrader viết.', districts: [{ slug: 'cau-giay', name: 'Cầu Giấy', price: { dat: 300, 'nha-rieng': 340, 'chung-cu': 100 } }, { slug: 'dong-da', name: 'Đống Đa', price: { dat: 280, 'nha-rieng': 320, 'chung-cu': 90 } }, { slug: 'soc-son', name: 'Sóc Sơn', price: { dat: 30 } }, { slug: 'ba-vi', name: 'Ba Vì', price: {} }], sections: [{ title: 'Vị trí', body: 'Mẫu.' }] };

// ---- fixtures for the extra phase (US stock page, VN ticker page, district page) ----
const usAcme = { s: 'ACME', n: 'Acme Corp', desc: 'Mô tả mẫu do BackComTrader viết.', years: [2021, 2022, 2023, 2024],
  series: { rev: [100e9, 120e9, 150e9, 180e9], ni: [10e9, 12e9, null, 20e9], fcf: [null, null, null, null], capex: [-5e9, -6e9, -7e9, -8e9], buyback: [-1e9, -2e9, 0, -3e9], gm: [40, 42, 43, 45], om: [20, 21, 22, 23] } };
const usBolt = { s: 'BOLT', years: [2023, 2024], series: { rev: [1e9, 1.1e9] } };
const usIndex = { updated: '2026-12-01', rows: [{ s: 'ACME', n: 'Acme Corp', sector: 'Tech', p: 100, iv: 150, mc: 5.21e12, pe: 25 }] };
const VN_KEYS = ['rev', 'np', 'eps', 'fcf', 'mc', 'gm', 'icr', 'roe', 'roic', 'eq', 'sh', 'de', 'payout', 'dy', 'dso', 'dio', 'cr', 'at'];
const YRS15 = Array.from({ length: 15 }, (_, k) => 2011 + k);
const vnFpt = { s: 'FPT', n: 'Công ty mẫu FPT', ex: 'HOSE', ind: 'Phần mềm & Dịch vụ', p: 45600, ref: 45000, vol: 1234567, hi: 52000, lo: 38000, price_ts: nowS - 10 * 86400,
  profile: 'Hồ sơ mẫu do BackComTrader viết. '.repeat(20), years: YRS15, partial: true,
  series: Object.fromEntries(VN_KEYS.map((k, j) => [k, YRS15.map((y, i) => (k === 'fcf' && i === 3) ? -50 : +(10 + j + i * (1 + j / 10)).toFixed(2))])),
  iv: 44202.4, dcfIn: { base: 8000, g1: 0.105, r: 0.107, gT: 0.035, netcash: 12231, method: 'FCF' },
  ratios: { years: [2021, 2022, 2023, 2024, 2025], rows: [['pe', 20, 18, 16, 15.2, 14.1], ['roe', 25, 26, 27, 28, 29]] } };
const vnGrn = { s: 'GRN', years: [2023, 2024], series: { rev: [100, 120] }, iv: null };
const vnBnk = { s: 'BNK', n: 'Ngân hàng mẫu', ex: 'HOSE', ind: 'Ngân hàng', p: 49300, ref: 49200, vol: 1000, years: [2023, 2024, 2025], partial: false, series: { rev: [50, 60, 70], np: [20, 25, 30] }, form: 'BANK',
  iv: 94386.2, dcfIn: { method: 'RIM', b0: 30370, roe1: 0.19, roeL: 0.15, ke: 0.103, g: 0.035, payout: 0.06, shares: 8.355675 }, ratios: { years: [2024, 2025], rows: [['pe', 15.07, 12.66], ['eps', 6053, 4542], ['bvps', 35106, 26875]] } };
usAcme.fin = { rev: [100e9, 120e9, 150e9, 180e9], gp: [40e9, 50e9, 64e9, 81e9], opInc: [20e9, 25e9, 33e9, 41e9], ni: [10e9, 12e9, null, 20e9], assets: [300e9, 320e9, 340e9, 360e9], equity: [100e9, 110e9, 120e9, 130e9],
  debt: [50e9, 50e9, 60e9, 65e9], cash: [20e9, 25e9, 30e9, 40e9], ocf: [15e9, 18e9, 22e9, 30e9], capex: [5e9, 6e9, 7e9, 8e9], fcf: [10e9, 12e9, 15e9, 22e9], buyback: [-1e9, -2e9, 0, -3e9], div: [1e9, 1e9, 1.2e9, 1.5e9], dilShares: [1e9, 1e9, 1e9, 1e9] };
const usBars = { success: true, data: { sym: 'US:ACME', tf: '1d', bars: Array.from({ length: 260 }, (_, i) => ({ t: Math.floor(Date.UTC(2025, 11, 1) / 1000) + i * 86400, o: 90, h: 100 + (i === 77 ? 50 : 0), l: 80 - (i === 12 ? 30 : 0), c: 90 + (i % 10), v: 1 })) } };
const llDay = (v) => Array.from({ length: 420 }, (_, i) => [Math.floor(Date.UTC(2025, 9, 10) / 1000) + i * 86400, v]);
const coinUp = { fees: { totalDataChart: llDay(10) }, rev: { totalDataChart: llDay(4) },
  tvl: { tvl: Array.from({ length: 420 }, (_, i) => ({ date: Math.floor(Date.UTC(2025, 9, 10) / 1000) + i * 86400, totalLiquidityUSD: i < 390 ? 1000 : 1250 })) },
  klines: Array.from({ length: 365 }, (_, i) => [Date.UTC(2025, 11, 4) + i * 864e5, '1', '1', '1', String(80 + (i % 30)), '1']),
  markets: [{ id: 'aave', current_price: 95.5, price_change_percentage_24h: -2.5, market_cap: 1.46e9, circulating_supply: 15.3e6, fully_diluted_valuation: 1.53e9 }] };
const ohlc = { bars: Array.from({ length: 300 }, (_, i) => { const c = 40000 + Math.sin(i / 20) * 3000 + i * 10; return [Math.floor(Date.UTC(2021, 0, 4) / 1000) + i * 5 * 86400, c - 100, c + 200, c - 300, c, 100000 + (i % 7) * 20000]; }) };
const vnNews = { items: [{ title: 'Tin mẫu hôm nay', url: 'https://example.org/n0', source: 'Nguồn A', ts: nowS - 600, preview: 'x '.repeat(200) },
  { title: 'Tin mẫu hôm qua', url: 'https://example.org/n1', source: 'Nguồn B', ts: nowS - 86400, preview: 'ngắn' },
  { title: 'Tin mẫu 3 ngày', url: 'https://example.org/n2', source: 'Nguồn C', ts: nowS - 3 * 86400 },
  { title: 'Tin mẫu cũ', url: 'https://example.org/n3', source: 'Nguồn D', ts: nowS - 120 * 86400 }] };
const mpts = (b) => Array.from({ length: 24 }, (_, k) => { const d = new Date(Date.UTC(2024, k, 1)); return [d.toISOString().slice(0, 10), +(b + k).toFixed(1), b - 10 + k, b + 10 + k, 20]; });
const distCg = { tags: ['Nội thành', 'Mẫu'], as_of: '2026-11', as_of_alt: '2026-10',
  sections: ['Vị trí', 'Dân số', 'Hạ tầng', 'Quy hoạch và dự án', 'Đặc điểm thị trường', 'Góc nhìn đầu tư'].map((t) => ({ title: t, body: 'Nội dung mẫu do BackComTrader viết.' })),
  series: [{ cat: 'chung-cu', points: mpts(60) }, { cat: 'nha-rieng', points: mpts(200) }], series_alt: [{ cat: 'chung-cu', points: mpts(55).map((p) => [p[0], p[1]]) }] };

// macro outlook card (server/lib/hubdata/outlook.mjs shape; synthetic text and numbers)
const olHist = Array.from({ length: 5 }, (_, k) => ({ at: iso(NOW - k * 12 * 3600e3), verdict: k < 3 ? 'neg' : 'neu', prob: 70 - k, confidence: 66 - k, score: -0.4 + k * 0.05, reason: k === 1 ? 'release: Non-Farm Employment Change' : 'slot 08:00 ICT', by: 'rules' }));
const outlookCrypto = { v: 1, engine: 'bct-outlook-1', asset: 'crypto', name: { vi: 'Bitcoin', en: 'Bitcoin' }, long: { vi: 'Crypto (mẫu)', en: 'Crypto (sample)' }, updated: iso(NOW - 3600e3),
  horizon: { vi: '1–3 tháng', en: '1–3 months' }, verdict: { key: 'neg', vi: 'Tiêu cực', en: 'Negative', sign: -1 }, state: { key: 'risk_off', vi: 'Risk-off', en: 'Risk-off' },
  score: -0.42, prob: 69, confidence: 66, coverage: 1,
  headline: { vi: 'Bitcoin tiêu cực 1–3 tháng: tiêu đề mẫu', en: 'Bitcoin negative over 1–3 months: sample headline', by: 'rules' },
  summary: { vi: 'Đoạn tóm tắt mẫu do BackComTrader viết.', en: 'Sample summary written by BackComTrader.', by: 'rules' },
  scenario: { vi: 'Kịch bản mẫu', en: 'Sample scenario' },
  why: [1, 2, 3].map((k) => ({ id: 'f' + k, pts: -0.1 * k, against: false, vi: 'Bằng chứng mẫu ' + k, en: 'Sample evidence ' + k, src: 'Nguồn mẫu', at: '2026-12-0' + k })).concat([{ id: 'f4', pts: 0.05, against: true, vi: 'Yếu tố ngược mẫu', en: 'Sample opposing factor', src: 'Nguồn mẫu', at: '2026-12-01' }]),
  wrong_if: [1, 2, 3].map((k) => ({ vi: 'Điều kiện mẫu ' + k, en: 'Sample condition ' + k })),
  sectors: [{ sector: { vi: 'Ngành A', en: 'Sector A' }, effect: 'benefit', why: { vi: 'lý do mẫu', en: 'sample reason' } }, { sector: { vi: 'Ngành B', en: 'Sector B' }, effect: 'hurt', why: { vi: 'lý do mẫu', en: 'sample reason' } }],
  changes: { vi: 'Giữ nhận định Tiêu cực (mẫu).', en: 'Negative call kept (sample).' }, factors: [], sources: ['Nguồn mẫu'], disclaimer: { vi: 'Không phải lời khuyên đầu tư.', en: 'Not investment advice.' }, history: olHist };
const outlookIndex = { v: 1, updated: iso(NOW - 3600e3), state: { key: 'risk_off' }, assets: ['vn', 'us', 'gold', 'usd', 'oil', 'crypto'].map((a, k) => ({ asset: a, verdict: ['pos', 'neu', 'neg'][k % 3], prob: 60 + k, confidence: 50, headline: { vi: 'x', en: 'x' }, updated: iso(NOW) })) };

const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
function makeRouter(state) {
  return async (route) => {
    const u = new URL(route.request().url()), p = u.pathname;
    if (/turtletrading\.vn$/i.test(u.hostname)) { state.turtle.push(u.href); return route.abort(); }
    if (u.hostname === 'localhost') {
      // the chart is sign-in gated (site-auth.js; nginx auth_request live): a fake signed-in member, as devtools/chart-mobile-serve.cjs
      if (p === '/api/auth/me' || p === '/api/auth/refresh') return json(route, { success: true, message: null, data: { user: { id: 'qa-parity', name: 'QA Parity', email: 'qa@example.invalid', role: 'member' } } });
      if (p.startsWith('/data/') || /econcal\.json$/.test(p)) { state.hits[p] = (state.hits[p] || 0) + 1; state.urls.push(u.href); }
      if (state.no && p.startsWith('/data/')) return route.fulfill({ status: 404, body: 'nf' });
      if (state.usReduced && p === '/data/analysis/us-stocks.json') return route.fulfill({ status: 404, body: 'nf' });
      if (state.usReduced && p === '/data/analysis/us-index.json') return json(route, usIndex);
      if (p === '/data/analysis/us/BOLT.json') return state.hits[p] < 3 ? route.fulfill({ status: 500, body: 'err' }) : json(route, usBolt);
      const D = {
        '/data/analysis/vn-stocks.json': vnRows, '/data/analysis/vn-prices.json': { updated_at: 't1', prices: { ALP: 11111 } }, '/data/analysis/crypto.json': { rows: cryptoRows },
        '/data/analysis/us-stocks.json': { updated: '2026-12-01', rows: usRows }, '/data/analysis/index-pe/summary.json': IPE_SUM,
        '/data/news/feed.json': feedJson(), '/data/news/earnings.json': earnings, '/data/news/vn-events.json': vnEvents, '/data/news/kalshi.json': kalshi,
        '/data/bds/summary.json': bdsSummary, '/data/bds/districts.json': bdsDistricts, '/data/bds/trend/regions.json': bdsRegions, '/data/bds/trend/vn.json': bdsTrend.vn, '/data/bds/trend/ha-noi.json': bdsTrend['ha-noi'], '/data/bds/province/ha-noi.json': bdsProv,
        '/data/analysis/us/ACME.json': usAcme, '/data/analysis/vn/FPT.json': vnFpt, '/data/analysis/vn/GRN.json': vnGrn, '/data/analysis/vn/BNK.json': vnBnk, '/api/market/bars': usBars, '/data/analysis/vn-ohlc/FPT.json': ohlc, '/data/analysis/vn-news/FPT.json': vnNews, '/data/bds/district/cau-giay.json': distCg, '/data/analysis/outlook/crypto.json': outlookCrypto, '/data/analysis/outlook/index.json': outlookIndex,
        '/vi/tools/economic-calendar/econcal.json': econcal(), '/en/tools/economic-calendar/econcal.json': econcal()
      };
      const m = /^\/data\/analysis\/index-pe\/([a-z0-9_]+)\.json$/.exec(p);
      if (m && m[1] !== 'summary') return IPE[m[1]] ? json(route, IPE[m[1]]) : route.fulfill({ status: 404, body: 'nf' });
      if (D[p] !== undefined) return json(route, D[p]);
      if (p.startsWith('/data/')) return route.fulfill({ status: 404, body: 'nf' });
      return route.continue();
    }
    if (u.hostname === 'feeds.content.dowjones.io') { state.mw = (state.mw || 0) + 1; return route.fulfill({ status: 200, contentType: 'application/xml', headers: { 'access-control-allow-origin': '*' }, body: rss(u.pathname.endsWith('mw_topstories') ? mwItems : []) }); }
    if (u.hostname === 'api.github.com') return json(route, gh);
    if (u.hostname === 'gamma-api.polymarket.com') return json(route, gamma);
    if (u.hostname === 'clob.polymarket.com') return json(route, history);
    if (u.hostname === 'api.llama.fi') {
      if (/^\/summary\/fees\//.test(u.pathname)) return json(route, u.searchParams.get('dataType') === 'dailyRevenue' ? coinUp.rev : coinUp.fees);
      if (/^\/protocol\//.test(u.pathname)) return json(route, coinUp.tvl);
    }
    if (u.hostname === 'api.binance.com' && u.pathname === '/api/v3/klines') return json(route, coinUp.klines);
    if (u.hostname === 'api.coingecko.com' && u.pathname === '/api/v3/coins/markets') return json(route, coinUp.markets);
    if (u.hostname === 'api.alternative.me') return json(route, { data: [{ value: '62', value_classification: 'Greed' }] });
    if (u.hostname === 'api.worldbank.org') return json(route, [{}, [{ date: '2025', value: 6.8 }]]);
    if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return route.continue();
    state.external.push(u.hostname); return route.abort();
  };
}

// ============================== phase 2: browser ==============================
function up() { return new Promise((r) => { const q = http.get(BASE + '/vi/tools/chart/', (res) => { res.resume(); r(res.statusCode === 200); }); q.on('error', () => r(false)); q.setTimeout(2000, () => { q.destroy(); r(false); }); }); }
async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1440, height: 900 }, acceptDownloads: true });
  const state = { turtle: [], external: [], errors: [], no: !!opts.noData, usReduced: !!opts.usReduced, hits: {}, urls: [] };
  await ctx.route('**/*', makeRouter(state));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => state.errors.push(e.message));
  page.on('dialog', (d) => d.accept(state.dialog != null ? state.dialog : undefined));
  await page.addInitScript(() => { try { localStorage.setItem('bc_disc_v1', String(Date.now())); localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false })); localStorage.setItem('bc_riskbar_v1', '1'); } catch (e) {} });  // site disclaimer dialog already acknowledged
  if (opts.theme) await page.addInitScript((t) => { try { localStorage.setItem('bc-theme', t); } catch (e) {} document.documentElement.setAttribute('data-theme', t); }, opts.theme);
  return { ctx, page, state };
}
const qs = (page) => page.evaluate(() => location.search);

async function phaseAnalysis(browser) {
  const { ctx, page, state } = await newPage(browser);
  await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=vn', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.an [data-count]', { timeout: 20000 });
  await page.waitForFunction(() => /\d+ mã/.test(document.querySelector('.an [data-count]').textContent), null, { timeout: 15000 });
  const cnt = await page.textContent('.an [data-count]');
  check('HUB-11/21 VN screener renders the list, count "N mã", 21 columns', cnt.trim() === SYMS.length + ' mã' && (await page.$$eval('.an-t-vn thead th', (t) => t.length)) === 21, cnt);
  check('HUB-13 default sort market cap desc (URL s_sort=mc_desc)', /s_sort=mc_desc/.test(await qs(page)));
  // live overlay
  await page.waitForFunction(() => { const tr = document.querySelector('tr[data-s="ALP"] [data-c="p"]'); return tr && /11[.,]111/.test(tr.textContent); }, null, { timeout: 8000 }).catch(() => {});
  const ov = await page.evaluate(() => ({ p: document.querySelector('tr[data-s="ALP"] [data-c="p"]').textContent, first: document.querySelector('.an-t-vn tbody tr').getAttribute('data-s') }));
  check('HUB-20 live price overlay updates cells in place, no re-sort', /11[.,]111/.test(ov.p) && ov.first === 'ALP', ov);
  await page.fill('.an [data-f=q]', 'brv');
  await sleep(150);
  check('HUB-12/16 search filters symbol+name and writes s_q to the URL', (await page.textContent('.an [data-count]')).trim() === '1 mã' && /s_q=brv/.test(await qs(page)));
  await page.selectOption('.an [data-preset]', 'deep_value');
  await sleep(150);
  const u1 = await qs(page), vals = await page.evaluate(() => ['pe-max', 'pb-max', 'de-max', 'roe-min'].map((k) => document.querySelector(`[data-n="${k}"]`).value));
  check('HUB-15 strategy clears every input then applies its values (deep value: P/E≤10, P/B≤1, D/E≤1.5) + URL', vals.join() === '10,1,1.5,' && /s_pe_max=10/.test(u1) && /s_pb_max=1/.test(u1) && /s_de_max=1.5/.test(u1) && !/s_q=/.test(u1) && (await page.textContent('[data-preset-desc]')).length > 10, { vals, u1 });
  const peNull = await page.evaluate(() => [...document.querySelectorAll('.an-t-vn tbody tr[data-s]')].some((tr) => tr.querySelector('[data-c="pe"]').textContent === '—'));
  check('HUB-12 a bound set → rows without that value are excluded', !peNull);
  await page.click('th[data-sort="pe"]'); await sleep(80);
  const s1 = await qs(page); await page.click('th[data-sort="pe"]'); await sleep(80); const s2 = await qs(page);
  check('HUB-13 new header sorts desc, same header flips to asc', /s_sort=pe_desc/.test(s1) && /s_sort=pe_asc/.test(s2), { s1, s2 });
  const peOrder = await page.$$eval('.an-t-vn tbody tr [data-c="pe"]', (t) => t.map((x) => parseFloat(x.textContent.replace(',', '.'))));
  check('HUB-13 ascending order numeric', peOrder.every((v, k) => !k || v >= peOrder[k - 1]), peOrder.slice(0, 8));
  await page.click('.an-t-vn tbody tr [data-ind-link]'); await sleep(120);
  const indOn = await page.evaluate(() => [...document.querySelector('[data-ind]').selectedOptions].map((o) => o.value));
  check('HUB-18 industry link selects only that industry (s_ind in URL)', indOn.length === 1 && /s_ind=/.test(await qs(page)), indOn);
  await page.click('.an [data-reset]'); await sleep(120);
  const ur = await qs(page);
  check('HUB-19 reset clears every filter → only s_sort=mc_desc', (await page.textContent('.an [data-count]')).trim() === SYMS.length + ' mã' && !/s_(q|pe_max|ind)=/.test(ur) && /s_sort=mc_desc/.test(ur), ur);
  // margin of safety bound
  await page.fill('[data-n="disc-min"]', '20'); await sleep(120);
  const discs = await page.$$eval('.an-t-vn tbody tr [data-c="disc"]', (t) => t.map((x) => x.textContent));
  check('HUB-12/14 margin-of-safety min: null fails, values ≥ bound, signed 1 dp', discs.length > 0 && discs.every((d) => d !== '—' && parseFloat(d.replace(',', '.')) >= 20 && /^\+/.test(d)), discs.slice(0, 5));
  await page.click('.an [data-reset]');
  // watchlist: star with 0 lists → prompt → created
  state.dialog = 'Danh sách test';
  await page.click('tr[data-s="CTX"] [data-star]'); await sleep(100);
  const st1 = await page.evaluate(() => JSON.parse(localStorage.getItem('bc_hub_analysis_watchlists.v1')));
  check('HUB-24/25 star with no list prompts a name, creates it with the symbol, makes it active', st1 && st1.active === 'Danh sách test' && st1.lists['Danh sách test'][0] === 'CTX', st1);
  await page.click('tr[data-s="DMN"] [data-star]'); await sleep(80);
  await page.check('.an [data-f=wl]'); await sleep(120);
  check('HUB-26 one list → star toggles; "only watchlist" filters to it; hint counts symbols', (await page.textContent('.an [data-count]')).trim() === '2 mã' && /2 mã trong/.test(await page.textContent('[data-wl-hint]')));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-wl="exp"]')]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  check('HUB-27 CSV export: BOM, header, CRLF, file name with slug + date', csv.startsWith('﻿watchlist,symbol\r\n') && /Danh sách test,CTX\r\n/.test(csv) && /^backcomtrader-watchlist-danh-sach-test-\d{4}-\d\d-\d\d\.csv$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  await page.uncheck('.an [data-f=wl]');
  await page.click('[data-bulk]'); await sleep(100);
  const pop = await page.textContent('.an-pop');
  check('HUB-26 bulk star popover: per-list +N / −M and "new list from all filtered"', /\+38/.test(pop) && /−2/.test(pop) && /40/.test(pop), pop.slice(0, 200));
  await page.keyboard.press('Escape'); await sleep(50);
  check('HUB-26 popover closes on Esc', !(await page.$('.an-pop')));
  // proxy scrollbar
  const pb = await page.evaluate(() => { const w = document.querySelector('.an-twrap'), b = document.querySelector('.an-pbar'); b.scrollLeft = 200; b.dispatchEvent(new Event('scroll')); return new Promise((r) => setTimeout(() => r({ disp: getComputedStyle(b).display, w: w.scrollLeft, sticky: getComputedStyle(b).position }), 50)); });
  check('HUB-22 sticky proxy scrollbar mirrors the table scroll', pb.disp !== 'none' && pb.w > 0 && pb.sticky === 'sticky', pb);
  // header search
  await page.fill('[data-hs]', 'gr'); await sleep(250);
  const sg = await page.$$eval('.an-head .an-sugg [data-hsym]', (b) => b.map((x) => x.getAttribute('data-hsym')));
  check('HUB-54 header search: score ladder (symbol prefix first), ≤ 8 rows', sg[0] === 'GRN' && sg.length <= 8, sg);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await sleep(200);
  check('HUB-54 ↓ + Enter opens the highlighted row', (await page.inputValue('.an [data-f=q]')) === 'GRN');
  // crypto
  await page.click('.an-head [data-go="crypto"]');
  await page.waitForFunction(() => /dự án/.test((document.querySelector('.an [data-count]') || {}).textContent || ''));
  check('HUB-29 crypto screener: count "N dự án", 10 columns, default cap desc', (await page.textContent('.an [data-count]')).trim() === '8 dự án' && (await page.$$eval('.an-t thead th', (t) => t.length)) === 10 && /c_sort=mc_desc/.test(await qs(page)));
  await page.fill('[data-n="pe-max"]', '25.9'); await sleep(120);
  const cpe = await page.$$eval('.an-t tbody tr td:nth-child(8)', (t) => t.map((x) => x.textContent));
  check('HUB-29/30 crypto range filter excludes nulls + URL c_pe_max', cpe.length === 2 && cpe.every((x) => x !== '—' && parseFloat(x.replace(',', '.')) <= 25.9) && /c_pe_max=25.9/.test(await qs(page)), cpe);
  await page.click('.an-t tbody [data-cat-link]'); await sleep(100);
  const q31 = await qs(page); check('HUB-31 category link toggles that category filter', /c_cat=/.test(q31), { q31, sel: await page.evaluate(() => [...document.querySelector('[data-cat]').selectedOptions].map((o) => o.value)), n: await page.textContent('.an [data-count]') });
  // compare
  await page.click('.an-nav2 [data-go="compare"]'); await sleep(300);
  await page.fill('[data-cin]', 'a'); await sleep(250);
  await page.click('.an-cmp-in [data-pick="AAVE"]'); await page.fill('[data-cin]', 'u'); await sleep(250); await page.click('.an-cmp-in [data-pick="UNI"]'); await sleep(150);
  const cmp = await page.evaluate(() => ({ rows: document.querySelectorAll('.an-cmp tbody tr').length, best: document.querySelectorAll('.an-best').length, bars: document.querySelectorAll('.an-bar').length, avg: !!document.querySelector('.an-avgt') }));
  check('HUB-41/42/43 compare: metric table, best cell per directional row, one bar chart per directional metric with average line', cmp.rows === 6 && cmp.best >= 3 && cmp.bars === 4 && cmp.avg, cmp);
  check('HUB-44 compare URL state cmp_domain + cmp_symbols', /cmp_domain=crypto/.test(await qs(page)) && /cmp_symbols=AAVE%2CUNI/.test(await qs(page)));
  await page.click('[data-dom="stocks"]'); await sleep(250);
  check('HUB-41 switching domain clears the selection', !/cmp_symbols/.test(await qs(page)) && /Chưa chọn/.test(await page.textContent('[data-chips]')));
  // index valuation
  await page.click('.an-head [data-dd]'); await page.click('.an-ddm [data-go="pe"]');
  await page.waitForSelector('tr[data-k]', { timeout: 10000 });
  const keys = await page.$$eval('tr[data-k]', (t) => t.map((x) => x.getAttribute('data-k')));
  check('HUB-1 index rows in order with the CAPE row right after S&P 500; proxy tag on DAX', keys.join() === 'vnindex,vn30,sp500,sp500_cape,ndx,jp225,dax' && !!(await page.$('tr[data-k="dax"] .an-proxy')), keys);
  const r10 = await page.textContent('tr[data-k="sp500"] td:nth-child(3)');
  const st10 = A.windowStats(IPE.sp500.data, '10');
  check('HUB-3/4 10-year columns paint from the summary (mean 1 dp)', r10.trim() === st10.mean.toFixed(1).replace('.', ','), { r10, mean: st10.mean });
  await page.click('[data-w="5"]'); await page.waitForFunction(() => !/…/.test(document.querySelector('tr[data-k="sp500"] td:nth-child(3)').textContent));
  const r5 = await page.textContent('tr[data-k="sp500"] td:nth-child(3)'), st5 = A.windowStats(IPE.sp500.data, '5');
  check('HUB-3/4 window 5 years recomputes month-end mean from the full series', r5.trim() === st5.mean.toFixed(1).replace('.', ','), { r5, mean: st5.mean });
  const z = await page.evaluate(() => [...document.querySelectorAll('tr[data-k] .an-zone')].map((x) => x.className));
  check('HUB-2 zone pills per row', z.length === 7 && z.every((c) => /an-z-(cheap|mid|rich)/.test(c)), z);
  await page.waitForSelector('.an-pesv path');
  const box = await (await page.$('.an-pesv')).boundingBox();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5); await sleep(80);
  const tipT = await page.textContent('.an-tip');
  check('HUB-6 hover tooltip "dd/mm/yyyy · P/E x.xx"', /^\d\d\/\d\d\/\d{4} · P\/E \d+\.\d\d$/.test(tipT), tipT);
  check('HUB-5 chart height = clamp(220, .42 W, 320)', Math.round(box.height) === A.chartH(Math.round(box.width)) || Math.abs(box.height - A.chartH(box.width)) <= 2, box);
  await page.click('tr[data-k="sp500_cape"]'); await sleep(200);
  check('HUB-6 CAPE row: title without " — P/E", legend label CAPE', (await page.textContent('[data-ctitle]')) === 'S&P 500 — CAPE' && (await page.textContent('[data-lg]')) === 'CAPE');
  await page.click('[data-w="all"]'); await page.click('tr[data-k="jp225"]'); await sleep(300);
  check('HUB-5 spike above the axis → note "trục cắt đỉnh <max> (<date>)"', /trục cắt đỉnh 160\.0 \(\d\d\/\d\d\/\d{4}\)/.test(await page.textContent('[data-note]')), await page.textContent('[data-note]'));
  await page.focus('tr[data-k="vn30"]'); await page.keyboard.press('Enter'); await sleep(150);
  check('HUB-4 rows are focusable; Enter selects the row', (await page.textContent('[data-ctitle]')) === 'VN30 — P/E');
  await page.screenshot({ path: path.join(SHOTS, 'analysis-pe-1440-dark.png') });
  // US + valuation drawer
  await page.click('.an-head [data-go="us"]'); await page.waitForSelector('[data-us-sym]');
  await page.click('[data-us-sym="ACME"]'); await page.waitForSelector('.an-drawer .an-val');
  const dr = await page.evaluate(() => ({ t: document.querySelector('.an-drawer').textContent, scen: document.querySelectorAll('.an-scen .an-card').length, bars: document.querySelectorAll('.an-proj rect').length }));
  check('HUB-32…35 valuation card: safe price −30 %, verdict band, 3 scenarios, 10-year projection bars', /105,00/.test(dr.t) && /Dưới giá an toàn \+5%/.test(dr.t) && dr.scen === 3 && dr.bars === 20 && /127,27/.test(dr.t) && /176,60/.test(dr.t), dr);
  await page.click('.an-drawer [data-x]');
  const mc = await page.$$eval('.an-t tbody tr td:nth-child(8)', (t) => t.map((x) => x.textContent));
  check('HUB-38 compact USD market caps', mc.includes('$5.21T') && mc.includes('$92.6B'), mc);
  // macro
  await page.click('.an-head [data-dd]'); await page.click('.an-ddm [data-go="macro-crypto"]'); await page.waitForSelector('.an-mt');
  check('HUB-52 macro data panel (factual tiles, no AI text) — Fear & Greed from alternative.me', /Fear & Greed/.test(await page.textContent('[data-mgrid]')));
  await page.waitForSelector('[data-ol] .an-ol-why li');
  const ol = await page.evaluate(() => { const c = document.querySelector('[data-ol]'); return { line: c.querySelector('.an-ol-line').textContent.replace(/\s+/g, ' ').trim(), tiles: c.querySelectorAll('.an-ol-tiles > div').length, why: c.querySelectorAll('.an-ol-why li').length, against: c.querySelectorAll('.an-ol-why .an-ol-against').length, wrong: c.querySelectorAll('.an-ol-wrong li').length, sect: c.querySelectorAll('.an-ol-sect li').length, chg: c.querySelector('.an-ol-chg p').textContent, disc: c.querySelector('.an-ol-disc').textContent, ai: !!c.querySelector('.an-ol-ai'), strip: document.querySelectorAll('.an-ol-strip button').length, on: (document.querySelector('.an-ol-strip button.on') || {}).textContent }; });
  check('OUTLOOK card: header line, 4 verdict tiles, why (3 + 1 against), wrong-if 3, sectors, change log, disclaimer, no AI label for rule text, market strip',
    ol.line.startsWith('Nhận định vĩ mô: Tiêu cực 1–3 tháng · trạng thái Risk-off · độ tự tin 66% · cập nhật ') && ol.tiles === 4 && ol.why === 4 && ol.against === 1 && ol.wrong === 3 && ol.sect === 2 && /Giữ nhận định/.test(ol.chg) && /Không phải lời khuyên đầu tư/.test(ol.disc) && !ol.ai && ol.strip === 6 && /Crypto/.test(ol.on), ol);
  await page.click('[data-ol-hist]');
  const hi = await page.evaluate(() => ({ n: document.querySelectorAll('.an-ol-hist li:not([hidden])').length, vis: !document.querySelector('.an-ol-hist').hidden, first: document.querySelector('.an-ol-hist li').textContent, btn: document.querySelector('[data-ol-hist]').getAttribute('aria-expanded') }));
  check('OUTLOOK "Xem lịch sử nhận định" opens the timeline of past verdicts (time, verdict, probability, reason)', hi.vis && hi.n === 5 && /Tiêu cực/.test(hi.first) && /70%/.test(hi.first) && /Định kỳ 08:00/.test(hi.first) && hi.btn === 'true', hi);
  await page.screenshot({ path: path.join(SHOTS, 'analysis-macro-outlook-1440.png'), fullPage: false });
  await page.click('.an-ol-strip [data-go="macro-usd"]'); await page.waitForSelector('.an-ol-empty');
  check('OUTLOOK missing file → honest empty state; USD page listed in the macro menu', /đang được máy chủ chuẩn bị/.test(await page.textContent('.an-ol-empty')) && /a_v=macro-usd/.test(await qs(page)));
  await page.click('.an-head [data-dd]'); await page.click('.an-ddm [data-go="macro-vn30"]'); await page.waitForSelector('tr[data-k]');
  const mk = await page.$$eval('tr[data-k]', (t) => t.map((x) => x.getAttribute('data-k')));
  check('HUB-10/51 macro VN30 embeds the P/E card with VN-Index + VN30 only', mk.join() === 'vnindex,vn30' && /World Bank/.test(await page.textContent('[data-mgrid]')), mk);
  // remembered tab state
  check('HUB-95 sub-view kept in the URL (a_v)', /a_v=macro-vn30/.test(await qs(page)));
  check('analysis: no page errors', !state.errors.length, state.errors);
  await ctx.close();
  return state;
}

async function phaseNews(browser) {
  const { ctx, page, state } = await newPage(browser);
  await page.clock.install({ time: NOW });
  await page.goto(BASE + '/vi/tools/chart/?tab=news', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.nw-topics', { timeout: 20000 });
  const home = await page.evaluate(() => ({ cards: document.querySelectorAll('.nw-topics .nw-card').length, hot: (document.querySelector('.nw-hot h2') || {}).textContent || '', rel: [...document.querySelectorAll('.nw a.nw-ttl')].every((a) => a.target === '_blank' && a.rel === 'noopener noreferrer nofollow') }));
  check('HUB-61 home: one card per topic with 5 items', home.cards >= 3 && (await page.$$eval('.nw-topics .nw-card:first-child .nw-it', (x) => x.length)) <= 5, home);
  check('HUB-57/64 hot card "N tin 24 giờ qua" from ≥2 sources on one story', /1 tin 24 giờ qua/.test(home.hot), home.hot);
  check('HUB-55 links open the original in a new tab with rel noopener noreferrer nofollow', home.rel);
  check('HUB-60 active section pill has aria-current', (await page.getAttribute('.nw-nav .on', 'data-sec')) === 'home' && (await page.getAttribute('.nw-nav .on', 'aria-current')) === 'page');
  // suggest
  await page.fill('.nw-search input', 'b'); await page.clock.runFor(300);
  check('HUB-59 no suggestions under 2 characters', await page.$eval('.nw-sugg', (s) => s.hidden));
  await page.fill('.nw-search input', 'bitcoin'); await page.clock.runFor(300); await page.waitForSelector('.nw-sugg:not([hidden]) a');
  const n = await page.$$eval('.nw-sugg a', (a) => a.length);
  await page.keyboard.press('ArrowDown');
  const act = await page.$eval('.nw-sugg a.on', (a) => a.getAttribute('aria-selected'));
  await page.keyboard.press('Escape');
  check('HUB-59 suggest ≤ 8 rows after 180 ms, ↓ highlights, Esc closes', n === 8 && act === 'true' && (await page.$eval('.nw-sugg', (s) => s.hidden)), { n, act });
  await page.press('.nw-search input', 'Enter'); await page.waitForSelector('.nw-count');
  const cnt = await page.textContent('.nw-count');
  check('HUB-62 search feed "N kết quả • trang p/P" with ?n_q=', /^26 kết quả • trang 1\/1$/.test(cnt) && /n_q=bitcoin/.test(await qs(page)), cnt);
  await page.click('.nw-nav [data-sec="home"]'); await page.waitForSelector('.nw-topics');
  await page.click('.nw-card h2 [data-topic="markets"]'); await page.waitForSelector('.nw-count');
  const c2 = await page.textContent('.nw-count');
  check('HUB-62 topic feed paginates 50 per page', /trang 1\/2/.test(c2) && (await page.$$eval('.nw-flat li', (l) => l.length)) === 50 && !!(await page.$('[data-page="2"]')), c2);
  await page.click('[data-page="2"]'); await page.waitForSelector('.nw-count');
  check('HUB-62 page 2 via n_page', /trang 2\/2/.test(await page.textContent('.nw-count')) && /n_page=2/.test(await qs(page)));
  // fresh pill on home
  await page.click('.nw-nav [data-sec="home"]'); await page.waitForSelector('.nw-topics');
  newsExtra = [{ title: 'Brand new story just in', url: 'https://example.org/new1', source: 'Source D', ts: nowS + 30, tier: 'news', topic: 'markets' }];
  await page.clock.runFor(61000); await sleep(400); await page.clock.runFor(100);
  await page.waitForSelector('[data-fresh]:not([hidden])', { timeout: 5000 }).catch(() => {});
  const pill = await page.$eval('[data-fresh]', (b) => ({ h: b.hidden, t: b.textContent }));
  check('HUB-58 "N new items" pill after the 60 s poll (page 1, no search)', !pill.h && /1 tin mới/.test(pill.t), pill);
  newsExtra = [];
  // calendar
  await page.click('.nw-nav [data-sec="cal"]'); await page.waitForSelector('.nw-cl li:not(.nw-load)');
  const cal1 = await page.evaluate(() => ({ n: document.querySelectorAll('.nw-cl > li').length, cd: document.querySelector('[data-cd]').hidden ? '' : document.querySelector('[data-cd]').textContent, next: !!document.querySelector('.nw-next .nw-chip'), past: document.querySelectorAll('.nw-past').length }));
  check('HUB-67 calendar defaults to macro + USD (only USD macro rows, high/medium impact)', cal1.n === 4, cal1);
  check('HUB-68 countdown banner for the next big release (CPI) "còn 5h33p"', /CPI m\/m/.test(cal1.cd) && /còn 5h(2[5-9]|3[0-3])p/.test(cal1.cd), cal1.cd);
  check('HUB-69 next row gets a countdown chip; past rows dimmed', cal1.next && cal1.past === 1, cal1);
  const calSrc = await page.evaluate(() => ({ kinds: [...document.querySelectorAll('[data-kinds] button')].map((b) => b.getAttribute('data-kind')).join(), src: document.querySelector('.nw-calsrc').textContent }));
  check('HUB-66/71 calendar reads OUR econ-calendar snapshot; kinds all/macro/US earnings/VN events; source line says Vietnam time', (state.hits['/vi/tools/economic-calendar/econcal.json'] || 0) >= 1 && calSrc.kinds === 'ALL,macro,earnings-us,vn-event' && /ICT/.test(calSrc.src), calSrc);
  const chip0 = await page.textContent('.nw-next .nw-chip'), h0 = state.hits['/vi/tools/economic-calendar/econcal.json'];
  await page.clock.runFor(61000); await sleep(150);
  const chip1 = await page.textContent('.nw-next .nw-chip');
  check('HUB-70 re-render every 60 s moves the countdown', chip0 !== chip1, { chip0, chip1 });
  await page.clock.fastForward(30 * 60e3 + 1000); await sleep(600);
  check('HUB-70 reload every 30 min outside a hot window (90 s inside: vectors CAL-hot-*)', state.hits['/vi/tools/economic-calendar/econcal.json'] > h0, { h0, h1: state.hits['/vi/tools/economic-calendar/econcal.json'] });

  await page.click('[data-kind="ALL"]'); await page.click('[data-ccy="ALL"]'); await sleep(80);
  const cal2 = await page.evaluate(() => ({ n: document.querySelectorAll('.nw-cl > li').length, k: localStorage.getItem('bc_hub_news_cal_kind'), c: localStorage.getItem('bc_hub_news_cal_ccy') }));
  check('HUB-67 ALL kinds + all currencies; persisted in localStorage', cal2.n === 8 && cal2.k === '"ALL"' && cal2.c === '"ALL"', cal2);
  await page.click('[data-kind="earnings-us"]'); await sleep(80);
  const cal3 = await page.evaluate(() => ({ n: document.querySelectorAll('.nw-cl > li').length, pills: document.querySelector('[data-ccys]').hidden, l2: (document.querySelector('.nw-cl2') || {}).textContent }));
  check('HUB-67/69 earnings: currency pills hidden, EPS detail line', cal3.n === 1 && cal3.pills && /EPS dự báo \$2.1 \(năm ngoái \$1.9\)/.test(cal3.l2), cal3);
  // predictions
  await page.click('.nw-nav [data-sec="pred"]'); await page.waitForSelector('.nw-pc');
  const pr = await page.evaluate(() => ({ cards: [...document.querySelectorAll('.nw-pc h3')].map((h) => h.textContent), tabs: [...document.querySelectorAll('.nw-pc [data-pane]')].map((b) => b.textContent + ':' + b.getAttribute('aria-selected')) }));
  check('HUB-74 sports excluded; venues interleaved', !pr.cards.some((c) => /Big final/.test(c)) && pr.cards.length === 2, pr.cards);
  check('HUB-73 same question on two venues → one card with a tab per venue', pr.tabs.join() === 'Kalshi:false,Polymarket:true', pr.tabs);
  await page.click('.nw-pc [data-pane="0"]'); await sleep(50);
  const pr2 = await page.evaluate(() => [...document.querySelectorAll('.nw-pc:first-child [data-pane]')].map((b) => b.textContent + ':' + b.getAttribute('aria-selected')).concat([...document.querySelectorAll('.nw-pc:first-child .nw-pane')].map((p) => p.hidden)));
  check('HUB-73 tab click swaps panes inside that card only', pr2.join() === 'Kalshi:true,Polymarket:false,false,true', pr2);
  check('HUB-72 outcome bars with p % and signed 24 h change', /62%/.test(await page.textContent('.nw-pc:first-child')) || /60%/.test(await page.textContent('.nw-pc:first-child')));
  await page.click('.nw-nav [data-sec="picks"]'); await page.waitForSelector('.nw-empty');
  check('HUB-75 reading picks: editor-curated slot with an honest empty state (no AI)', /biên tập viên/.test(await page.textContent('.nw-empty')));
  await page.click('.nw-nav [data-sec="repo"]'); await page.waitForSelector('.nw-card');
  check('HUB-55 repo tier from the GitHub API', /example\/backtester/.test(await page.textContent('.nw-main')));
  check('HUB-56/76 no AI text: no article-summary button; market-focus slot is deterministic or hidden', !(await page.$$eval('.nw button, .nw a', (b) => b.some((x) => /tóm tắt|summar/i.test(x.textContent)))));
  check('news: no page errors', !state.errors.length, state.errors);
  await page.click('.nw-nav [data-sec="home"]'); await page.waitForSelector('.nw-topics');
  await page.screenshot({ path: path.join(SHOTS, 'news-home-1440-dark.png') });
  await ctx.close();
  return state;
}

async function phaseBds(browser) {
  const { ctx, page, state } = await newPage(browser);
  await page.goto(BASE + '/vi/tools/chart/?tab=bds', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.bd-pv', { timeout: 20000 });
  await page.waitForFunction(() => document.querySelector('.bd-pv[data-slug="ha-noi"] rect').style.fill.indexOf('inert') < 0);
  const m = await page.evaluate(() => ({ tiles: document.querySelectorAll('.bd-pv').length, arch: [...document.querySelectorAll('.bd-arch')].map((g) => g.textContent), leg: [...document.querySelectorAll('.bd-sw span')].map((s) => s.textContent) }));
  check('HUB-77 tile map of 34 provinces + Hoàng Sa and Trường Sa labelled as Vietnam', m.tiles === 34 && m.arch.length === 2 && m.arch.every((a) => /Việt Nam/.test(a)) && /Hoàng Sa/.test(m.arch[0]) && /Trường Sa/.test(m.arch[1]), m);
  check('HUB-78 national legend for land (<15 … >130, —)', m.leg.join('|') === '<15|15–30|30–50|50–80|80–130|>130|—', m.leg);
  const fills = await page.evaluate(() => ['ha-noi', 'ninh-binh', 'lang-son'].map((s) => document.querySelector(`.bd-pv[data-slug="${s}"] rect`).style.fill));
  check('HUB-77/78 fill = bucket colour (Hà Nội 140 → bucket 5, Ninh Bình 20 → 1, no data → grey)', /229, 56, 59|#e5383b/i.test(fills[0]) && /143, 209, 79|#8fd14f/i.test(fills[1]) && /inert/.test(fills[2]), fills);
  await page.click('.bd-mapc [data-cat="chung-cu"]'); await sleep(80);
  check('HUB-78 apartment legend', (await page.$$eval('.bd-sw span', (s) => s.map((x) => x.textContent).join('|'))) === '<18|18–28|28–42|42–60|60–85|>85|—');
  await page.hover('.bd-pv[data-slug="ninh-binh"]'); await sleep(60);
  const t1 = await page.textContent('.bd-tip');
  await page.hover('.bd-pv[data-slug="lang-son"]'); await sleep(60);
  const t2 = await page.textContent('.bd-tip');
  await page.hover('.bd-pv[data-slug="tp-hcm"]'); await sleep(60);
  const t3 = await page.textContent('.bd-tip');
  check('HUB-79 tooltips: no price for this type / no price data / thin sample', /chưa có giá loại này/.test(t1) && /chưa có dữ liệu giá/.test(t2) && /mẫu mỏng/.test(t3), [t1, t2, t3]);
  // screener
  await page.waitForFunction(() => /chuỗi/.test(document.querySelector('.bd [data-count]').textContent));
  check('HUB-82/86 district screener: count "N chuỗi", default price desc', (await page.textContent('.bd [data-count]')).trim() === '12 chuỗi' && /b_s_sort=p_desc/.test(await qs(page)));
  await page.fill('.bd [data-f=q]', 'cầu'); await sleep(80);
  check('HUB-83 search over district + province + URL', (await page.textContent('.bd [data-count]')).trim() === '3 chuỗi' && /b_s_q=/.test(await qs(page)));
  await page.fill('.bd [data-f=q]', ''); await page.check('.bd [data-c="chung-cu"]'); await page.fill('[data-n="y_min"]', '3.5'); await sleep(80);
  const ys = await page.$$eval('.bd-t tbody tr td:nth-child(6)', (t) => t.map((x) => parseFloat(x.textContent.replace(',', '.'))));
  check('HUB-83 category + yield min (null fails with a bound)', ys.length === 2 && ys.every((v) => v >= 3.5) && /b_s_cat=chung-cu/.test(await qs(page)) && /b_s_y_min=3.5/.test(await qs(page)), ys);
  await page.click('.bd-t th[data-sort="y"]'); await sleep(50);
  check('HUB-84 new header sorts descending', /b_s_sort=y_desc/.test(await qs(page)));
  await page.click('.bd [data-reset]'); await sleep(50);
  check('HUB-84 reset → price desc, all rows', (await page.textContent('.bd [data-count]')).trim() === '12 chuỗi' && /b_s_sort=p_desc/.test(await qs(page)) && !/b_s_cat/.test(await qs(page)));
  await page.click('.bd-t [data-catlink="dat"]'); await sleep(50);
  check('HUB-84 category chip link → that single category', (await page.textContent('.bd [data-count]')).trim() === '4 chuỗi' && /b_s_cat=dat/.test(await qs(page)));
  check('HUB-85/86 verdict pills and signed coloured growth', !!(await page.$('.bd-t td.up')) && (await page.$$('.bd-v')).length === 0);
  await page.click('.bd [data-reset]');
  // province
  await page.click('.bd-pv[data-slug="ha-noi"]'); await page.waitForSelector('.bd-dt');
  await page.waitForFunction(() => document.querySelectorAll('.bd-sw span').length === 7);
  const pl = await page.evaluate(() => ({ leg: [...document.querySelectorAll('.bd-sw span')].map((s) => s.textContent), cap: document.querySelector('.bd-leg small').textContent, dis: document.querySelectorAll('.bd-dt:disabled').length }));
  check('HUB-80/91 province page: own quantile scale, rounded legend, caption, districts without price disabled', /thang riêng theo tỉnh/.test(pl.cap) && pl.leg.length === 7 && pl.dis === 1, pl);
  await page.hover('.bd-dt[data-dname="Cầu Giấy"]'); await sleep(50);
  check('HUB-91 district tooltip "<district> <v> tr/m²"', /Cầu Giấy\s*300,0 tr\/m²/.test(await page.textContent('.bd-tip')), await page.textContent('.bd-tip'));
  // district
  await page.click('.bd-dlist [data-v="dist-cau-giay"]'); await page.waitForSelector('[data-dtab] tbody tr');
  check('HUB-93 district summary table: one row per type with growth "%/N năm", yield, verdict', (await page.$$('[data-dtab] tbody tr')).length === 3 && /\/6,0 năm/.test(await page.textContent('[data-dtab]')));
  // trend
  await page.click('.bd-links [data-v="trend"]'); await page.waitForSelector('[data-ttitle]');
  await page.waitForFunction(() => /%\d+ năm/.test(document.querySelector('[data-ttitle]').textContent));
  const tt = await page.textContent('[data-ttitle]');
  check('HUB-89 table title "<region> · <type> — mới nhất + %N năm"', /Toàn quốc · Chung cư — mới nhất \+ %10 năm/.test(tt), tt);
  await page.click('[data-ddb]');
  const opts = await page.$$eval('.bd-ddp > *', (o) => o.map((x) => x.textContent));
  check('HUB-87 custom region dropdown: country, separator, "Name (n)"', /Toàn quốc/.test(opts[0]) && /theo tỉnh/.test(opts[1]) && opts[2] === 'Hà Nội (2)', opts);
  await page.click('.bd-ddp [data-r="ha-noi"]'); await page.waitForFunction(() => /Hà Nội/.test(document.querySelector('[data-ttitle]').textContent));
  const cats = await page.$$eval('[data-tcats] button', (b) => b.map((x) => x.textContent + (x.disabled ? ':dis' : '')));
  check('HUB-87 empty categories disabled and suffixed " —"; category kept when possible', cats.join() === 'Đất —:dis,Nhà riêng —:dis,Chung cư' && /Hà Nội · Chung cư — mới nhất \+ %7 năm/.test(await page.textContent('[data-ttitle]')), { cats, t: await page.textContent('[data-ttitle]') });
  check('HUB-88 one line per district + legend; no zoom', (await page.$$('.bd-lc path')).length === 2 && (await page.$$('.bd-tleg button')).length === 2);
  await page.click('.bd-tleg button'); await sleep(50);
  check('HUB-88 legend click hides a line', (await page.$$('.bd-lc path')).length === 1);
  await page.screenshot({ path: path.join(SHOTS, 'bds-trend-1440-dark.png') });
  check('bds: no page errors', !state.errors.length, state.errors);
  await ctx.close();
  // no data → honest empty state
  const e = await newPage(browser, { noData: true });
  await e.page.goto(BASE + '/vi/tools/chart/?tab=bds', { waitUntil: 'domcontentloaded' });
  await e.page.waitForSelector('.bd-empty', { timeout: 15000 });
  const grey = await e.page.$$eval('.bd-pv rect', (r) => r.every((x) => /inert/.test(x.style.fill)));
  check('HUB-99 without data files: grey map, legend and an honest notice (no invented prices)', grey && /Chưa đủ tin rao/.test(await e.page.textContent('.bd-empty')));
  await e.page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=vn', { waitUntil: 'domcontentloaded' });
  await e.page.waitForSelector('.an-empty', { timeout: 15000 });
  check('HUB-99 VN screener without data: honest "licensed feed" notice with links to live views', /được cấp phép/.test(await e.page.textContent('.an-empty')) && !!(await e.page.$('.an-empty [data-go="crypto"]')));
  await e.ctx.close();
  return state;
}

async function phaseExtra(browser) {
  const { ctx, page, state } = await newPage(browser);
  const txt = (sel) => page.textContent(sel);
  const count = async () => (await page.textContent('.an [data-count]')).trim();
  // ---- HUB-36/37 US screener filters + sort ----
  await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=us', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-us-sym]', { timeout: 20000 });
  await page.selectOption('[data-sector]', ['Tech']); await sleep(80);
  const c1 = await count();
  await page.selectOption('[data-sector]', []); await page.check('[data-umoat="wide"]'); await sleep(80);
  const c2 = await count();
  await page.uncheck('[data-umoat="wide"]'); await page.check('[data-umoat="null"]'); await sleep(80);
  const c3 = await count();
  await page.uncheck('[data-umoat="null"]'); await page.fill('[data-n="ps-max"]', '2'); await sleep(80);
  const c4 = await count();
  check('HUB-36 US filters: sector multi-select, moat incl. "not analysed", P/S range (a bound rejects null)', c1 === '1 mã' && c2 === '0 mã' && c3 === '3 mã' && c4 === '1 mã', { c1, c2, c3, c4 });
  await page.click('.an-side [data-reset]'); await sleep(80);
  check('HUB-36 reset clears every US filter (incl. sector select)', (await count()) === '3 mã');
  const order = () => page.$$eval('[data-us-sym]', (a) => a.map((x) => x.textContent).join());
  const o0 = await order();
  await page.click('th[data-sort="sector"]'); const o1 = await order();
  await page.click('th[data-sort="pe"]'); const o2 = await order();
  await page.click('th[data-sort="pe"]'); const o3 = await order();
  check('HUB-37 US sort: default mc desc; text key starts asc; numeric starts desc; null = −∞ (first when asc)', o0 === 'ACME,BOLT,CRUX' && o1 === 'BOLT,CRUX,ACME' && o2 === 'ACME,BOLT,CRUX' && o3 === 'CRUX,BOLT,ACME', { o0, o1, o2, o3 });
  // ---- HUB-40 US stock page charts ----
  await page.click('[data-us-sym="ACME"]'); await page.waitForSelector('[data-us-charts] .an-sc');
  const usc = await page.evaluate(() => ({ n: document.querySelectorAll('[data-us-charts] .an-sc').length, cap: [...document.querySelectorAll('[data-us-charts] figcaption')].map((f) => f.textContent), h: document.querySelector('[data-us-charts] h3').textContent, foot: document.querySelector('[data-us-charts] .an-sc .an-scf').textContent, lines: document.querySelectorAll('[data-us-charts] .an-sl').length, val: !!document.querySelector('.an-drawer .an-val'), desc: (document.querySelector('.an-drawer .an-desc') || {}).textContent }));
  check('HUB-40 US stock page: one card per series with values (all-null FCF skipped), "4 năm" header, money bars + % lines, valuation below', usc.n === 6 && /^1\. Doanh thu/.test(usc.cap[0]) && /4 năm/.test(usc.h) && usc.lines === 2 && usc.val && /Mô tả mẫu/.test(usc.desc || ''), usc);
  check('HUB-40 latest value + CAGR label (+21,6% over 3 years); capex absolute, buybacks sign-flipped', /Tăng trưởng bình quân 4 năm: \+21,6%/.test(usc.foot) && !/-/.test(usc.cap.find((c) => /capex/.test(c)) || '-') , usc.foot);
  const capexLatest = await page.$$eval('[data-us-charts] .an-sc', (f) => f.map((x) => x.querySelector('.an-scf b').textContent));
  check('HUB-40 capex shown as absolute value, net buybacks sign flipped (positive)', capexLatest[2] === '8.0B' && capexLatest[3] === '3.0B', capexLatest);
  // US stock page extras: KPI tiles (52-week range from our market relay), 1-year price chart, 4-year statement tables
  await page.waitForSelector('[data-us-tiles]'); await page.waitForFunction(() => { const e = document.querySelector('[data-us-hi]'); return e && e.textContent !== '—'; }, null, { timeout: 8000 }).catch(() => {});
  const ust = await page.evaluate(() => ({ hi: document.querySelector('[data-us-hi]').textContent, lo: document.querySelector('[data-us-lo]').textContent, price: !document.querySelector('[data-us-price-chart]').hidden,
    fin: [...document.querySelectorAll('[data-us-fin] h4')].map((h) => h.textContent), cells: [...document.querySelectorAll('[data-us-fin] tbody tr')].length, tiles: document.querySelectorAll('[data-us-tiles] .an-tile').length,
    buy: ([...document.querySelectorAll('[data-us-fin] tbody tr')].find((r) => /Mua lại/.test(r.textContent)) || {}).textContent || '' }));
  check('US stock page: 11 KPI tiles, 52-week high/low from the 1-year bars, price chart, 3 statement tables (buybacks shown as cash returned)', ust.tiles === 11 && ust.hi === '$150,00' && ust.lo === '$50,00' && ust.price && ust.fin.length === 3 && ust.cells === 14 && /\$3\.0B/.test(ust.buy), ust);
  await page.screenshot({ path: path.join(SHOTS, 'analysis-us-stock-1440-dark.png') });
  await page.click('.an-drawer [data-x]');
  // shareable US stock page: a_v=us-<SYM> opens the stock directly; closing it returns to a_v=us
  await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=us-ACME', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.an-drawer [data-us-tiles]', { timeout: 15000 }).catch(() => {});
  const deep = { open: !!(await page.$('.an-drawer [data-us-tiles]')), nav: await page.getAttribute('.an-head [data-go="us"]', 'aria-current') };
  if (deep.open) await page.click('.an-drawer [data-x]');
  deep.after = await page.evaluate(() => location.search);
  check('US stock page link: a_v=us-ACME opens the stock (US nav active); closing returns to a_v=us', deep.open && deep.nav === 'page' && /a_v=us(&|$)/.test(deep.after), deep);
  // ---- HUB-39 retries and 404 ----
  const t0 = Date.now();
  await page.fill('[data-usbox]', 'BOLT'); await page.press('[data-usbox]', 'Enter');
  await page.waitForSelector('[data-us-charts] .an-sc', { timeout: 12000 }).catch(() => {});
  const dt = Date.now() - t0;
  check('HUB-39 per-symbol fetch retries twice (2.5 s apart) on a server error, then renders', state.hits['/data/analysis/us/BOLT.json'] === 3 && dt >= 4500 && !!(await page.$('[data-us-charts] .an-sc')), { hits: state.hits['/data/analysis/us/BOLT.json'], dt });
  await page.click('.an-drawer [data-x]');
  await page.fill('[data-usbox]', 'ZZZ'); await page.press('[data-usbox]', 'Enter');
  await page.waitForSelector('[data-us-none]', { timeout: 8000 });
  check('HUB-39 404 → "no fundamental data for <SYM>" + link back, never retried', /Chưa có dữ liệu cơ bản cho ZZZ/.test(await txt('[data-us-none]')) && state.hits['/data/analysis/us/ZZZ.json'] === 1 && !!(await page.$('[data-us-none] [data-back]')), state.hits['/data/analysis/us/ZZZ.json']);
  await page.click('[data-us-none] [data-back]');
  check('HUB-39 back link closes the stock page', !(await page.$('.an-drawer')));
  // ---- HUB-11 / 45…50 VN ticker page ----
  await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=vn', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-ticker="CTX"]', { timeout: 20000 });
  await page.click('[data-ticker="CTX"]'); await page.waitForSelector('.an-tick [data-tnodata]');
  check('HUB-11 VN screener symbol opens our ticker page (a_v=ticker-<SYM>, VN nav stays active)', /a_v=ticker-CTX/.test(await qs(page)) && (await page.getAttribute('.an-head [data-go="vn"]', 'aria-current')) === 'page');
  check('HUB-45/99 ticker in the screener but without a statements file: header + tiles from the screener, honest notice, no invented figures', /CTX/.test(await txt('.an-tsym')) && (await page.$$('.an-ttiles .an-tile')).length === 4 && !(await page.$('[data-tgrid]')) && /được cấp phép/.test(await txt('[data-tnodata]')));
  await page.click('[data-tback]'); await page.waitForSelector('.an [data-count]');
  check('HUB-45 back link returns to the screener', /a_v=vn/.test(await qs(page)));
  await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=ticker-FPT', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-tgrid] .an-sc', { timeout: 20000 });
  await page.waitForSelector('[data-ttech]:not([hidden]) svg', { timeout: 8000 }).catch(() => {});
  await page.waitForSelector('[data-tnews]:not([hidden]) li', { timeout: 8000 }).catch(() => {});
  const tk = await page.evaluate(() => ({ sym: document.querySelector('.an-tsym').textContent, meta: document.querySelector('.an-tmeta').textContent, tiles: [...document.querySelectorAll('.an-tile')].map((t) => t.textContent), chg: (document.querySelector('[data-tchg]') || {}).className, badge: document.querySelector('[data-badge]').textContent, stale: document.querySelector('[data-badge]').classList.contains('an-stale'), clamp: getComputedStyle(document.querySelector('[data-prof]')).webkitLineClamp }));
  check('HUB-45 header (symbol, exchange · industry · chart link), clamped profile, 4 tiles with "±x (±y.yy%)"', tk.sym === 'FPT' && /HOSE · Phần mềm & Dịch vụ · Xem trên chart/.test(tk.meta) && tk.tiles.length === 4 && /\+600 \(\+1\.33%\)/.test(tk.tiles[0]) && /up/.test(tk.chg) && tk.clamp === '3', tk);
  check('HUB-45 price badge "dd/mm/yyyy HH:mm" with a warning when older than 7 days', /Giá cập nhật lúc \d\d\/\d\d\/\d{4} \d\d:\d\d — dữ liệu cũ hơn 7 ngày/.test(tk.badge) && tk.stale, tk.badge);
  await page.screenshot({ path: path.join(SHOTS, 'analysis-ticker-1440-dark.png') });
  await page.click('[data-more]');
  check('HUB-45 "more" expands the profile', (await page.$eval('[data-prof]', (p) => p.classList.contains('an-open'))) && /Thu gọn/.test(await txt('[data-more]')));
  const grid = await page.evaluate(() => ({ n: document.querySelectorAll('[data-tgrid] .an-sc').length, cols: getComputedStyle(document.querySelector('[data-tgrid] .an-scg')).gridTemplateColumns.split(' ').length, part: document.querySelectorAll('[data-tgrid] .an-sb.part').length, foot: document.querySelector('[data-tgrid] .an-sc .an-scf').textContent, help: document.querySelector('[data-tgrid] .an-sc .an-sch').textContent, last: document.querySelector('[data-tgrid] .an-sc:nth-child(8) .an-scf').textContent }));
  check('HUB-46 18 annual charts in a 2-column grid; partial year faded; "latest · average growth" under money charts; help line', grid.n === 18 && grid.cols === 2 && grid.part >= 1 && /Mới nhất: .*Tăng trưởng bình quân 14 năm: \+/.test(grid.foot) && grid.help.length > 10 && !/Tăng trưởng/.test(grid.last), grid);
  const val = await page.evaluate(() => ({ v: document.querySelector('[data-tverdict]').textContent, tiles: [...document.querySelectorAll('[data-tval] .an-tiles > div')].map((d) => d.textContent), scen: [...document.querySelectorAll('[data-tscen] .an-card')].map((d) => d.textContent) }));
  check('HUB-47 VN valuation: safe price 30.942, "−32%" badge, verdict sentence (OBS-TICK-verdict numbers)', /Giá thị trường 45\.600 > giá trị nội tại 44\.202 → Trên giá trị nội tại/.test(val.v) && /30\.942/.test(val.tiles[1]) && /-32%/.test(val.tiles[2]), val);
  check('HUB-34/47 VN scenarios: good = growth held (= fair value, −3,1% vs price), medium −30 %, bad −50 % + higher discount, decreasing', val.scen.length === 3 && /44\.202/.test(val.scen[0]) && /-3,1%/.test(val.scen[0]) && /g 7,4%/.test(val.scen[1]) && /g 5,3%/.test(val.scen[2]), val.scen);
  const tech = await page.evaluate(() => ({ shown: !document.querySelector('[data-ttech]').hidden, sma: !!document.querySelector('[data-sma]'), vol: document.querySelectorAll('.an-tvol').length, link: !!document.querySelector('[data-tfull]') }));
  check('HUB-48 5-year chart: close area + SMA 200 (≥ 250 bars) + volume row + "full chart" link', tech.shown && tech.sma && tech.vol === 300 && tech.link, tech);
  const rt = await page.evaluate(() => ({ rows: document.querySelectorAll('[data-rt] tbody tr').length, cols: document.querySelectorAll('[data-rt] thead th').length, ox: getComputedStyle(document.querySelector('[data-tratios] .an-twrap')).overflowX }));
  check('HUB-50 ratios table: last 4 fiscal years, horizontal scroll container', rt.rows === 2 && rt.cols === 5 && /auto|scroll/.test(rt.ox), rt);
  const nw = await page.evaluate(() => ({ ages: [...document.querySelectorAll('[data-tnews] [data-age]')].map((a) => a.textContent), prev: (document.querySelector('[data-tnews] li p') || {}).textContent || '', rel: [...document.querySelectorAll('[data-tnews] a')].every((a) => a.target === '_blank' && /noopener/.test(a.rel)) }));
  check('HUB-49 ticker news: hôm nay / hôm qua / N ngày trước / dd/mm/yyyy after 90 days; preview cut to 200 + "…"', nw.ages[0] === 'hôm nay' && nw.ages[1] === 'hôm qua' && nw.ages[2] === '3 ngày trước' && /^\d\d\/\d\d\/\d{4}$/.test(nw.ages[3]) && nw.prev.endsWith('…') && nw.prev.length <= 201 && nw.rel, nw);
  await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=ticker-GRN', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-tgrid] .an-sc', { timeout: 20000 }); await sleep(600);
  check('HUB-48/49 technical chart and news stay hidden on 404', await page.$eval('[data-ttech]', (s) => s.hidden) && await page.$eval('[data-tnews]', (s) => s.hidden));
  await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=ticker-ZZZ', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.an-tick .an-empty', { timeout: 20000 });
  check('HUB-99 unknown ticker without any data: honest licensed-feed notice with links to live views', /cấp phép/.test(await txt('.an-tick .an-empty')) && !!(await page.$('.an-tick .an-empty [data-go="crypto"]')));
  // ---- HUB-17 session snapshot, HUB-28 open watchlist on our chart, HUB-96 keys ----
  await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=vn', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.an [data-count]', { timeout: 20000 });
  await page.fill('.an [data-f=q]', 'công ty'); await sleep(60);
  await page.$eval('.an-main', (m) => { m.scrollTop = 240; m.dispatchEvent(new Event('scroll')); }); await sleep(450);
  const snap = await page.evaluate(() => JSON.parse(sessionStorage.getItem('bct.ls:vn') || 'null'));
  check('HUB-17 session snapshot {t, q, y, x} saved 300 ms after scroll/input', snap && snap.y === 240 && /c%C3%B4ng|công/.test(decodeURIComponent(snap.q || '')) && Date.now() - snap.t < 5000, snap);
  await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=vn', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.an [data-count]', { timeout: 20000 }); await sleep(900);
  const rest = await page.evaluate(() => ({ q: document.querySelector('.an [data-f=q]').value, y: document.querySelector('.an-main').scrollTop }));
  check('HUB-17 bare URL restores the snapshot (query + scroll) when younger than 6 h', rest.q === 'công ty' && rest.y >= 200, rest);
  state.dialog = 'Danh sách A';
  await page.click('[data-star="ALP"]'); await sleep(80);
  const pop = ctx.waitForEvent('page', { timeout: 8000 });
  await page.click('[data-wl="chart"]');
  const np = await pop; const nu = np.url(); await np.close();
  check('HUB-28 open watchlist on OUR chart in a new tab with wl=<symbols>&wlname=<name>', /\/vi\/tools\/chart\?wl=ALP&wlname=Danh%20s%C3%A1ch%20A$/.test(nu), nu);
  const keys = await page.evaluate(() => ({ ls: Object.keys(localStorage).filter((k) => /^bc_hub_(analysis|news|bds)_/.test(k)), ss: Object.keys(sessionStorage) }));
  check('HUB-96 persistence keys are ours (bc_hub_analysis_*, bct.ls:<list>); no analytics session id', keys.ls.includes('bc_hub_analysis_watchlists.v1') && keys.ss.includes('bct.ls:vn') && !keys.ss.some((k) => /analytic|session.?id|sid/i.test(k)), keys);
  // ---- HUB-7/8/65 index valuation: daily key in the query, redraw on theme change with token colours ----
  await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=pe', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.an-pesv path', { timeout: 20000 });
  const dk = A.dayKey(Date.now());
  check('HUB-8 summary and series fetched with ?d=<dayKey> (rolls at 12:45 UTC); series memoised per row', state.urls.some((u) => u.endsWith('/data/analysis/index-pe/summary.json?d=' + dk)) && state.urls.filter((u) => /index-pe\/vnindex\.json\?d=/.test(u)).length === 1, { dk });
  const strokeOf = () => page.evaluate(() => ({ s: document.querySelector('.an-pesv path').getAttribute('stroke'), a: getComputedStyle(document.querySelector('.an')).getPropertyValue('--color-accent').trim(), bg: getComputedStyle(document.querySelector('.an')).backgroundColor }));
  const sd = await strokeOf();
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light')); await sleep(150);
  const sl = await strokeOf();
  check('HUB-7/65 theme change redraws at once with the new token colours (site theme, no bridge)', sd.s === sd.a && sl.s === sl.a && sd.s !== sl.s && sd.bg !== sl.bg, { sd, sl });
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await page.setViewportSize({ width: 1100, height: 900 }); await sleep(80);
  const w1 = await page.$eval('.an-pesv', (s) => s.getAttribute('width')); await sleep(300);
  const w2 = await page.$eval('.an-pesv', (s) => s.getAttribute('width'));
  check('HUB-7 resize redraws after a quiet period (debounced)', +w2 < 1100 && w1 !== null, { w1, w2 });
  await page.setViewportSize({ width: 1440, height: 900 });
  // ---- HUB-90/92/94 BĐS province + district pages, HUB-81 province summary ----
  await page.goto(BASE + '/vi/tools/chart/?tab=bds&b_v=dist-cau-giay', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-dchart] path', { timeout: 20000 });
  const dist = await page.evaluate(() => ({ paths: [...document.querySelectorAll('[data-dchart] path')].map((p) => ({ c: p.getAttribute('data-dcat'), dash: p.getAttribute('stroke-dasharray'), segs: (p.getAttribute('d').match(/[ML]/g) || []).length })), note: document.querySelector('[data-dnote]').textContent, secs: [...document.querySelectorAll('[data-dsections] h2')].map((h) => h.textContent), tags: document.querySelectorAll('[data-dtags] .bd-tag').length }));
  check('HUB-92 district chart: a line per category, dashed second source, quarterly resample (24 months → 8 points), note with both sync dates', dist.paths.length === 3 && dist.paths.filter((p) => p.dash).length === 1 && dist.paths.every((p) => p.segs === 8) && /2026-11/.test(dist.note) && /2026-10/.test(dist.note), dist);
  check('HUB-94 district tags + 6 description sections (our own text)', dist.tags === 2 && dist.secs.length === 6 && dist.secs[0] === 'Vị trí', dist);
  const box = await page.$eval('[data-dchart] svg', (s) => { const r = s.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await page.mouse.move(box.x + box.w - 20, box.y + box.h * 0.2); await sleep(80);
  check('HUB-92 hover shows the quarter, the median and the min–max range', /Q\d\/\d{4}: [\d,.]+ tr\/m²[\s\S]*–/.test(await txt('.bd-tip')), await txt('.bd-tip'));
  await page.goto(BASE + '/vi/tools/chart/?tab=bds&b_v=prov-ha-noi', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-sections] .bd-sec', { timeout: 20000 });
  const pv = await page.evaluate(() => ({ back: !!document.querySelector('.bd-prov .bd-back'), h1: document.querySelector('.bd-prov h1').textContent, type: document.querySelector('[data-ptype]').textContent, tags: document.querySelectorAll('[data-tags] .bd-tag').length, intro: document.querySelector('[data-intro]').textContent, links: document.querySelectorAll('[data-dlist] a').length, secs: document.querySelectorAll('[data-sections] .bd-sec').length }));
  check('HUB-90 province profile: back link, title, type, tags, intro, district map + links, profile sections', pv.back && pv.h1 === 'Hà Nội' && pv.type.length > 3 && pv.tags === 1 && /BackComTrader/.test(pv.intro) && pv.links === 4 && pv.secs === 1, pv);
  await page.goto(BASE + '/vi/tools/chart/?tab=bds', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.bd-pv[data-slug="ha-noi"]', { timeout: 20000 });
  await page.hover('.bd-pv[data-slug="ha-noi"]'); await sleep(60);
  check('HUB-81 province summary drives the map tooltip (median price + districts with data for the type)', /Hà Nội\s*140,0 tr\/m² · 12 quận\/huyện/.test(await txt('.bd-tip')), await txt('.bd-tip'));
  // VN bank ticker: residual income valuation card (no growth scenarios), EPS / BVPS rows in VND
  await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=ticker-BNK', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-trim]', { timeout: 15000 }).catch(() => {});
  const rim = await page.evaluate(() => ({ h: (document.querySelector('[data-tval] h3') || {}).textContent, p: [...document.querySelectorAll('[data-trim] li')].map((l) => l.textContent), sc: !!document.querySelector('[data-tscen]'), eps: ([...document.querySelectorAll('[data-rt] tbody tr')].find((r) => /EPS/.test(r.textContent)) || {}).textContent || '' }));
  check('VN bank: RIM card (BVPS, ROE 19,0 %, long-run 15,0 %, ke 10,3 %, g 3,5 %, payout 6,0 %), no growth scenarios, EPS in VND', /RIM/.test(rim.h || '') && rim.p.length === 7 && /30\.370/.test(rim.p[0]) && /19,0%/.test(rim.p[1]) && /10,3%/.test(rim.p[3]) && !rim.sc && /4\.542/.test(rim.eps), rim);
  // Crypto project page: symbol link → coin-<slug>; tiles, price chart (SMA 200), monthly fees/revenue bars, TVL change
  await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=crypto', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-coin="aave"]', { timeout: 15000 }); await page.click('[data-coin="aave"]');
  await page.waitForSelector('[data-coin-page="aave"]'); await page.waitForFunction(() => { const s = document.querySelector('[data-ctvl]'); return s && !s.hidden; }, null, { timeout: 8000 }).catch(() => {});
  const coin = await page.evaluate(() => ({ url: location.search, nav: document.querySelector('.an-head [data-go="crypto"]').getAttribute('aria-current'), p: document.querySelector('[data-cp]').textContent, sup: document.querySelector('[data-csup]').textContent,
    fees: document.querySelector('[data-cfees]').textContent, sma: !!document.querySelector('[data-cprice] [data-sma]'), bars: document.querySelectorAll('[data-cbars] rect').length, tvl: (document.querySelector('[data-ctvl] .an-scf') || {}).textContent || '', noval: !!document.querySelector('[data-cnoval]') }));
  check('Crypto project page: URL a_v=coin-aave, Crypto nav active, CoinGecko tiles, 1-year fees $3.6K, SMA 200 on 365 daily closes, 15 monthly bar pairs, TVL +25 % over 30 days, no invented fair value',
    /a_v=coin-aave/.test(coin.url) && coin.nav === 'page' && coin.p === '$95.50' && coin.sup === '15.3M' && coin.fees === '$3.6K' && coin.sma && coin.bars === 30 && /30 ngày: \+25,0%/.test(coin.tvl) && coin.noval, coin);
  await page.screenshot({ path: path.join(SHOTS, 'analysis-coin-1440-dark.png') });
  check('extra: no page errors', !state.errors.length, state.errors);
  await ctx.close();
  // ---- HUB-39 reduced index fallback ----
  const r = await newPage(browser, { usReduced: true });
  await r.page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=us', { waitUntil: 'domcontentloaded' });
  await r.page.waitForSelector('[data-us-sym]', { timeout: 20000 });
  check('HUB-39 full screener missing → reduced index (fewer filters: no moat)', (await r.page.textContent('.an [data-count]')).trim() === '1 mã' && !(await r.page.$('[data-umoat]')) && r.state.hits['/data/analysis/us-index.json'] >= 1);
  await r.ctx.close();
  return state;
}

async function phaseMobile(browser) {
  const out = [];
  for (const theme of ['dark', 'light']) {
    const { ctx, page, state } = await newPage(browser, { viewport: { width: 390, height: 844 }, theme });
    await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=pe', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('tr[data-k]', { timeout: 20000 });
    const mob = await page.evaluate(() => ({ sd: getComputedStyle(document.querySelector('.an-pet th.an-sd')).display, zs: getComputedStyle(document.querySelector('.an-zone .zs')).display, zl: getComputedStyle(document.querySelector('.an-zone .zl')).display, sw: document.documentElement.scrollWidth }));
    if (theme === 'dark') check('HUB-9 ≤560 px: ±1σ hidden, short zone label shown, no page-level horizontal scroll', mob.sd === 'none' && mob.zs === 'inline' && mob.zl === 'none' && mob.sw <= 390, mob);
    await page.screenshot({ path: path.join(SHOTS, `analysis-pe-390-${theme}.png`) });
    await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=macro-crypto', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-ol] .an-ol-why li', { timeout: 20000 });
    const om = await page.evaluate(() => ({ tiles: getComputedStyle(document.querySelector('.an-ol-tiles')).gridTemplateColumns.split(' ').length, cols: getComputedStyle(document.querySelector('.an-ol-cols')).gridTemplateColumns.split(' ').length, sw: document.documentElement.scrollWidth, cw: document.querySelector('[data-ol]').getBoundingClientRect().width }));
    if (theme === 'dark') check('OUTLOOK 390 px: tiles 2×2, why / wrong-if stacked, card fits, no page-level horizontal scroll', om.tiles === 2 && om.cols === 1 && om.sw <= 390 && om.cw <= 390, om);
    await page.screenshot({ path: path.join(SHOTS, `analysis-macro-outlook-390-${theme}.png`), fullPage: true });
    await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=vn', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.an [data-side]');
    if (theme === 'dark') check('HUB-23 ≤720 px: filters collapse into a closed "Bộ lọc" details', !(await page.$eval('.an [data-side]', (d) => d.open)) && (await page.$eval('.an-side > summary', (s) => getComputedStyle(s).display)) !== 'none');
    await page.screenshot({ path: path.join(SHOTS, `analysis-vn-390-${theme}.png`) });
    await page.goto(BASE + '/vi/tools/chart/?tab=analysis&a_v=ticker-FPT', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-tgrid] .an-sc', { timeout: 20000 }); await sleep(300);
    const tm = await page.evaluate(() => ({ tiles: getComputedStyle(document.querySelector('.an-ttiles')).gridTemplateColumns.split(' ').length, grid: getComputedStyle(document.querySelector('[data-tgrid] .an-scg')).gridTemplateColumns.split(' ').length, sw: document.documentElement.scrollWidth, scen: getComputedStyle(document.querySelector('[data-tscen]')).gridTemplateColumns.split(' ').length }));
    if (theme === 'dark') check('HUB-45/46 ticker 390 px: tiles 2×2, chart grid 1 column, scenarios 1 column, no page-level horizontal scroll', tm.tiles === 2 && tm.grid === 1 && tm.scen === 1 && tm.sw <= 390, tm);
    await page.screenshot({ path: path.join(SHOTS, `analysis-ticker-390-${theme}.png`) });
    await page.goto(BASE + '/vi/tools/chart/?tab=news&n_s=cal', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.nw-cl li:not(.nw-load)');
    const nav = await page.evaluate(() => { const n = document.querySelector('.nw-nav'); return { ox: getComputedStyle(n).overflowX, sw: n.scrollWidth, cw: n.clientWidth, sl: n.scrollLeft }; });
    if (theme === 'dark') check('HUB-60 390 px: section nav scrolls horizontally; active pill centred when beyond the first screen', nav.ox === 'auto' && nav.sw > nav.cw && nav.sl > 0, nav);
    await page.screenshot({ path: path.join(SHOTS, `news-cal-390-${theme}.png`) });
    await page.goto(BASE + '/vi/tools/chart/?tab=news', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.nw-topics');
    const nav2 = await page.evaluate(() => document.querySelector('.nw-nav').scrollLeft);
    if (theme === 'dark') check('HUB-60 first pill visible: strip pinned to scrollLeft 0 when the active pill fits', nav2 === 0, nav2);
    await page.screenshot({ path: path.join(SHOTS, `news-home-390-${theme}.png`) });
    await page.goto(BASE + '/vi/tools/chart/?tab=bds', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.bd-pv');
    if (theme === 'dark') check('HUB-100 BĐS 390 px: no page-level horizontal scroll', (await page.evaluate(() => document.documentElement.scrollWidth)) <= 390);
    await page.screenshot({ path: path.join(SHOTS, `bds-map-390-${theme}.png`) });
    out.push(state); await ctx.close();
  }
  const { ctx, page, state } = await newPage(browser, { theme: 'light' });
  for (const [u, sel, name] of [['?tab=analysis&a_v=crypto', '.an-t tbody tr', 'analysis-crypto'], ['?tab=news', '.nw-topics', 'news-home'], ['?tab=bds', '.bd-pv', 'bds-map'], ['?tab=analysis&a_v=pe', '.an-pesv', 'analysis-pe'], ['?tab=analysis&a_v=ticker-FPT', '[data-ttech]:not([hidden]) svg', 'analysis-ticker'], ['?tab=bds&b_v=dist-cau-giay', '[data-dchart] path', 'bds-district']]) {
    await page.goto(BASE + '/vi/tools/chart/' + u, { waitUntil: 'domcontentloaded' }); await page.waitForSelector(sel, { timeout: 20000 }); await sleep(200);
    await page.screenshot({ path: path.join(SHOTS, `${name}-1440-light.png`) });
  }
  const lt = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  check('light theme renders (1440 shots saved)', lt === 'light', lt);
  out.push(state); await ctx.close();
  return out;
}

async function phaseEn(browser) {
  const { ctx, page, state } = await newPage(browser);
  await page.goto(BASE + '/en/tools/chart/?tab=analysis&a_v=crypto', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => /projects/.test((document.querySelector('.an [data-count]') || {}).textContent || ''), null, { timeout: 20000 });
  check('EN: analysis labels in English', /Crypto fundamentals/.test(await page.textContent('.an-hero h1')) && /Compare/.test(await page.textContent('.an-head')));
  await page.goto(BASE + '/en/tools/chart/?tab=news&n_s=cal', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.nw-cl li:not(.nw-load)');
  check('EN: news calendar in English with "in …" countdown', /Upcoming events/.test(await page.textContent('.nw-cal h2')) && /in 5h(2[5-9]|3[0-3])m/.test(await page.textContent('[data-cd]')), await page.textContent('[data-cd]'));
  await page.goto(BASE + '/en/tools/chart/?tab=bds', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.bd-arch');
  check('EN: real-estate map labels (Paracel / Spratly, Vietnam)', /Paracel Is\.\(Vietnam\)/.test(await page.textContent('.bd-map')));
  check('EN: no page errors', !state.errors.length, state.errors);
  await ctx.close();
  return state;
}

(async () => {
  if (want('node')) phaseNode();
  const needBrowser = ['analysis', 'news', 'bds', 'extra', 'mobile', 'en'].some(want);
  let srv = null;
  if (needBrowser) {
    if (!(await up())) { srv = spawn(process.execPath, [path.join(ROOT, 'scripts/serve.mjs'), String(PORT)], { stdio: 'ignore' }); for (let k = 0; k < 40 && !(await up()); k++) await sleep(250); }
    const browser = await chromium.launch({ headless: !process.argv.includes('--headed') });
    const states = [];
    try {
      if (want('analysis')) states.push(await phaseAnalysis(browser));
      if (want('news')) states.push(await phaseNews(browser));
      if (want('bds')) states.push(await phaseBds(browser));
      if (want('extra')) states.push(await phaseExtra(browser));
      if (want('mobile')) states.push(...(await phaseMobile(browser)));
      if (want('en')) states.push(await phaseEn(browser));
    } catch (err) { check('browser phase ran to completion', false, err.stack || err.message); }
    const turtle = states.flatMap((s) => s.turtle);
    check('HUB-98 never calls the reference backend (*.turtletrading.vn)', !turtle.length, turtle);
    await browser.close();
    if (srv) srv.kill();
  }
  const fail = results.filter((r) => !r.pass);
  fs.writeFileSync(path.join(SHOTS, 'parity-results.json'), JSON.stringify({ at: new Date().toISOString(), pass: results.length - fail.length, fail: fail.length, results }, null, 1));
  console.log(`\n${results.length - fail.length}/${results.length} checks pass`);
  process.exit(fail.length ? 1 : 0);
})();
