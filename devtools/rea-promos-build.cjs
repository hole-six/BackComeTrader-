// Build promos research outputs: test-vectors.json, endpoints.json, obligations.json, REA ledger input + run.
// Usage: node devtools/rea-promos-build.cjs
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const root = path.resolve(__dirname, '..');
const P = path.join(root, 'docs/research/rea/promos');
const SCR = process.env.REA_PROMOS_SCRATCH || P;

// ---- Evidence ids (records inside the bundles in docs/research/rea/promos) ----
const EV = {
  turboBundle: 'ev_f0e7bfa21b0c776b3e1ca3235faa77eda7be61c3e5e084eacc511ff66803c5f4', // analyze_web_bundle exness-turbo-bundle.json
  turboPage: 'ev_c2c7ac05288c3d64ae93845faec9bbea2af53870446af0c6ded93e5d3d54ab57', // inspect_web_page exness-turbo-page.json (script sources)
  turboCalcVi: 'ev_0c4929b7f2237237c554f22a180fcdee4190459f0dc6832e43e7aa147ee09e13',
  turboEn: 'ev_92465a46d4766c7d28f1ec46fbae2fd9a1050e610f93ebeb6258d625fe062862',
  turboHashM: 'ev_b8b497ce1557b1767516b76892ff5ca3fa13daa86538f46fcac913668547e80d',
  turboJsApp: 'ev_615dfbe00a3a2400dd6b698799c7af4dd3d3cb9154bd777d3ef078e886bc88a9',
  turboHar: 'ev_9eb21732ccdee646d06d87110b450acb295eefeaa69a10a914d425544eebf0b1',
  turboCompare: 'ev_cf918a73fced8c440bcccb58f0b7574d0cc6445a9b1be0f3ee3ed0d493702017',
  ldVi: 'ev_19a18c14fa2c5656c940288a9931f6db4b717282bb0f299db6667e1ac22e21c7',
  ldViCopyFail: 'ev_69287b3839e3b0cc2c97d730771661dd5001e941401b49001c4bedf329ecbbe4',
  ldViM: 'ev_c5cc6749f48061a8f9199dbc6dd8ed6e21695949352da18c2aefbfe9c9f7e4c8',
  ldEn: 'ev_d2bf6cae6c6b017aaa4c1802604594e03c4fefa2e4831311ba39b50ea9fb87a9',
  ldHar: 'ev_3433244d5f146e1c47789b49bc5336d63ed85c0f037717755dad72ee26e79cab',
  lamboLoad: 'ev_34a0b58c6dc9d50327ccbfbcb14332957b2241d277dd75f568b7395c35b195a6',
  lamboVi: 'ev_a417847ed044e6619792cef16b664b6145a64865176a01075f8c9920611d5c42',
  lamboEn: 'ev_d5d293c7bdddc400f481e36e7bae2935dcd975c3008dfdb50ef69f8523ab6a2d',
  lamboHar: 'ev_99f1605c255a58cdf84abbaa7ab801ebaf776e4c4989ee4dbcebc2074d203b44',
  v10: 'ev_6932dff4ab85d48a08756f1c7ab98149a10af7a15791dec1203cf1dd9fa4daaf',
  keltner: 'ev_296edbd9b6765eda7598e64ce74557eb60ce875c76753f4f7c6633e793e65c09',
  haScalp: 'ev_2b408450571e9b69059eee89f1c260e38f342269411fec616ef795384201a72c',
  lamboCopy: 'ev_5ea10a6365aa0396d780fcb2a2861f7d7a30783154b33c3884c3e2284ceec8b0',
  bonusVi: 'ev_df59aa594475e7742ce86ba133687a68badc84d9ed39d65d6e203b3ffeeb90c2',
  bonusEn: 'ev_0047749f877965d62b1c1a9bc3cda67d8f080cfa9aa71c895780980fe302c3cc',
  bonusHar: 'ev_bcaf09292b8378309b582e12b8263b6baef235278582b6df4b52ae97b8ca87fb',
  vantage: 'ev_989b10db69fea5dd62949d741b11758e2067cf17eae04b77c35e21224abbc186',
  vantageM: 'ev_17e9e27c2887718019abba3b964ac754d6c4677e4f6e77f2c7a532c47aa2c034',
  ticket: 'ev_9e6e555336d2eb3d771fc8c357b5946042047c698f62f67f182022b6c4b988b1',
  nap100: 'ev_83297dac5bb8030623cb849e6f1503c191dc8931b829024b9a31db0a55815f1e',
  ldEvent: 'ev_b1f0f59096247dbbd50a2b796cf0ae96eb66c8270e8af7c5a3e95b1503fda2b9',
  vrace: 'ev_5957e38e16bca98f232dd81b2443fe5fe353085a05bc21d37938e2343faad5ac',
  okx: 'ev_ac36ecf68edf4100b0cce3bf5e5be112a40c69cff0bfaef74525f5f37b493ea2',
  suKien: 'ev_d596f03dff751c1eb920e576028d0ec000b0ebad3a91aed53553fec63c33e781',
  ldtb: 'ev_13715ad0785e7fd67d1cc96156f619ea6227689ac041b9ca74835b0ebb106b4a',
};
// listener evidence (single envelopes in listeners/*.json, not merged into the ledger bundle)
const LISTENERS = {
  'tb-lots': 'ev_b4b30f1a4cd03f81234e4677acf9378a293815b553767309abef771b21f066bb',
  'acct-pro': 'ev_ba65b6048f625fd9776506edc97c80339554975b345118d0cd3e79b295b886ea',
  'gear-3': 'ev_cb3d286ee1c9a585c156b9ceafc7f003852fcd27f64a29d7f78fc6fc481536ac',
  'tab-have': 'ev_ef43b9cd65e80b7282009b6cd07c69479a28aebb417c061ac9936216a50cdadb',
  'data-copy': 'ev_dd526fc3a4afc9065e9dd365ea391eb516aec5e9dd9233f5d2c4540e4198e159',
  'ldtbClose': 'ev_8d6322517a974138cf9d74a96970af5d16dd10205eabfef10e771595c0ff020f',
  'bcdc-ok': 'ev_f245e093e900d4d0bf478a255a6156f20a1b23bcd9a90c7901cf44221f7ebf18',
  'bc-rb-x': 'ev_2fbe2eb2562836499abfbde05bf518b474132d21a5639314a7496f81ae44bb22',
  'ld-copy': 'ev_bbec34bfac918ff761d1b76e1e8b9dc3ca5f430bb789fcc1123e85e5495f77d2',
  'ld-vid': 'ev_88675756921b0d0c529b28b75f7697600856c28fd2caebb865461636f18ebc53',
  'ld-label-ldjoin2': 'ev_51abb18b3fc8147c01abb1a5028f16f346caf125807562c6f5275be5d8cbee89',
  'ld-vclose': 'ev_0e3cfe3820a6d082301cb5b5d89c26ac7ed7e75855800f010cf1584c46a84bf9',
  'lambo-tab-tracker': 'ev_b05b49e79a186765adc8b2495e7b6a567d21f253975ed64c7f9174c608c91ced',
  'lambo-step-1': 'ev_9da28a51aaa315c795c675cbdd989a13547f588af2f555d63dfad0a25d1c7a3c',
  'lambo-faq-summary': 'ev_67bcb4f16bebb2971d903bf60589ffdb5e082f4c4e77ea37b6ddc33fa3be0fed',
};

// ---- Verbatim logic (copied from recovered modules, see modules/*.js) ----
const TURBO_TIERS = [{ maxSeconds: 60, pct: 5 }, { maxSeconds: 120, pct: 4 }, { maxSeconds: 180, pct: 3 }, { maxSeconds: 240, pct: 2 }, { maxSeconds: 300, pct: 1 }];
const turboTierFor = e => (!Number.isFinite(e) || e < 0 ? null : TURBO_TIERS.find(t => e <= t.maxSeconds) ?? null);
const turboBonus = (e, t) => { const n = turboTierFor(t); return n === null || !Number.isFinite(e) || e <= 0 ? 0 : e * n.pct / 100; };
const turboCountdownParts = e => { const t = Math.max(0, Math.floor(e / 1e3)); return [Math.floor(t / 86400), Math.floor(t % 86400 / 3600), Math.floor(t % 3600 / 60), t % 60]; };
const turboEstimate = (e, t, s) => { const n = Math.max(0, e) * Math.max(0, t), a = n * Math.max(0, s) / 100; return { rebate: n, bonus: a, total: n + a }; };
function turboPeriod(e) {
  const t = e.getTime(), s = Date.parse('2026-10-31T17:00:00Z'), n = Date.parse('2027-04-28T23:59:59Z');
  if (t < s) return { state: 'soon', month: null, year: null, target: new Date(s) };
  if (t > n) return { state: 'ended', month: null, year: null, target: null };
  const a = new Date(t + 252e5); let r = a.getUTCFullYear(), i = a.getUTCMonth() + 1;
  if (12 * r + i < 24323) { r = 2026; i = 11; }
  const l = Date.UTC(r, i, 1) - 252e5 - 1e3;
  return { state: 'live', month: i, year: r, target: new Date(Math.min(l, n)) };
}
const usd = e => `$${e.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const RATES = { std: 7.96, pro: 3.47, raw: 3 }; // observed at liveAt "10:10 01/12/2026" (server-rendered, refreshed every 15 min)
const GAUGE_SECS = [45, 90, 150, 210, 270];
function ldPhase(nowMs, st = Date.parse('2026-10-01T00:00:00+07:00'), en = Date.parse('2026-10-31T23:59:59+07:00')) {
  const pad = n => (n < 10 ? '0' : '') + n;
  const paint = ms => { const t = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(t / 86400), Math.floor(t % 86400 / 3600), Math.floor(t % 3600 / 60), t % 60].map(pad); };
  if (nowMs < st) return { phase: 'before', cells: paint(st - nowMs) };
  if (nowMs <= en) return { phase: 'running', cells: paint(en - nowMs) };
  return { phase: 'ended', cells: paint(0) };
}
// XM "Đổi Ticket" cashback (content table, ended program) — ticket = 400k USD volume, fractional tickets pro-rata
// [from, to, creditedVolumeCap, usdPerTicket] — tier 1 credits at most 400K ("Volume tính thưởng trong mốc" = 400K, max 1 ticket)
const TICKET_TIERS = [[0, 1.2e6, 4e5, 3], [1.2e6, 2e6, 8e5, 3], [2e6, 6e6, 4e6, 4], [6e6, 20e6, 14e6, 5], [20e6, 30e6, 10e6, 6], [30e6, 40e6, 10e6, 7], [40e6, Infinity, Infinity, 8]];
function ticketCashback(vol) { let c = 0; for (const [a, b, cap, usdPer] of TICKET_TIERS) { if (vol <= a) break; c += Math.min(Math.min(vol, b) - a, cap) / 4e5 * usdPer; } return Math.round(c * 100) / 100; }

// ---- Test vectors ----
const tv = [];
const add = (feature, page, inputs, expected, evidence, how) => tv.push({ id: `TV-${String(tv.length + 1).padStart(3, '0')}`, feature, page, inputs, expected, evidence, how });
// Observed calculator vectors (UI, exact text)
const calcObs = [
  ['vi', 20, 'std', 0, '$159.20', '+$7.96', '$167.16', EV.turboCalcVi],
  ['vi', 100, 'std', 0, '$796.00', '+$39.80', '$835.80', EV.turboCalcVi],
  ['vi', 100, 'pro', 0, '$347.00', '+$17.35', '$364.35', EV.turboCalcVi],
  ['vi', 100, 'pro', 1, '$347.00', '+$13.88', '$360.88', EV.turboCalcVi],
  ['en', 1, 'std', 0, '$7.96', '+$0.40', '$8.36', EV.turboEn],
  ['en', 1, 'raw', 0, '$3.00', '+$0.15', '$3.15', EV.turboEn],
  ['en', 1, 'raw', 4, '$3.00', '+$0.03', '$3.03', EV.turboEn],
  ['en', 300, 'raw', 4, '$900.00', '+$9.00', '$909.00', EV.turboEn],
  ['en', 37, 'raw', 4, '$111.00', '+$1.11', '$112.11', EV.turboEn],
  ['en', 37, 'std', 4, '$294.52', '+$2.95', '$297.47', EV.turboEn],
  ['en', 37, 'std', 3, '$294.52', '+$5.89', '$300.41', EV.turboEn],
];
for (const [lang, lots, acct, tier, reb, bon, tot, ev] of calcObs) {
  const est = turboEstimate(lots, RATES[acct], TURBO_TIERS[tier].pct);
  if (usd(est.rebate) !== reb || '+' + usd(est.bonus) !== bon || usd(est.total) !== tot) throw new Error('calc mismatch ' + lots + acct + tier);
  add('turbo.calculator', `/${lang}/exness-turbo`, { lots, account: acct, tierIndex: tier, ratePerLot: RATES[acct] }, { rebateText: reb, bonusText: bon + (lang === 'vi' ? ' / tháng' : ' / month'), totalText: tot, sliderValue: String(lots), outputText: lang === 'vi' ? `${lots} lot` : `${lots} lots`, pctText: `+${TURBO_TIERS[tier].pct}%` }, [ev], 'observed (capture-browser-scenario) and recomputed with turboEstimate');
}
// Pure-function vectors
for (const s of [-1, 0, 45, 60, 61, 120, 150, 180, 181, 240, 270, 300, 301, null]) {
  const secs = s === null ? 'NaN' : s; const t = turboTierFor(s === null ? NaN : s);
  add('turbo.tierFor+bonus', 'module 46519', { holdSeconds: secs, rate: 7.96 }, { tier: t, bonusUsdText: usd(turboBonus(7.96, s === null ? NaN : s)) }, [EV.turboPage], 'derived from verbatim turboTierFor/turboBonus');
}
for (const d of ['2026-10-31T16:59:59Z', '2026-10-31T17:00:00Z', '2026-11-15T00:00:00Z', '2026-11-30T16:59:58Z', '2026-11-30T17:00:00Z', '2026-12-01T03:35:59Z', '2027-04-15T00:00:00Z', '2027-04-28T23:59:59Z', '2027-04-29T00:00:00Z']) {
  const p = turboPeriod(new Date(d));
  add('turbo.countdown', '/{lang}/exness-turbo', { nowUtc: d }, { state: p.state, month: p.month, year: p.year, targetUtc: p.target && p.target.toISOString(), parts_d_h_m_s: p.target ? turboCountdownParts(p.target - new Date(d)) : null, labelVi: p.state === 'live' ? `Kỳ Tháng ${String(p.month).padStart(2, '0')}/${p.year} chốt sổ sau` : p.state === 'soon' ? 'Exness Turbo bắt đầu sau' : 'Exness Turbo đã kết thúc. Cảm ơn bạn đã tham gia.', labelEn: p.state === 'live' ? `Period ${String(p.month).padStart(2, '0')}/${p.year} closes in` : p.state === 'soon' ? 'Exness Turbo starts in' : 'Exness Turbo has ended. Thank you for taking part.' }, [EV.turboPage, EV.turboCalcVi, EV.turboEn], 'derived from verbatim turboPeriod + turboCountdownParts; live state observed 2026-12-01');
}
for (const [v, out] of [[1234567.891, '$1,234,567.89'], [0, '$0.00'], [0.005, '$0.01'], [2.9452, '$2.95'], [3, '$3.00']]) add('turbo.usd', 'module 46519', { value: v }, { text: usd(v) }, [EV.turboPage], 'verbatim usd(): toLocaleString("en-US",{min/max 2 fraction digits})');
const gaugeLines = { vi: '1 lot vàng Standard giữ {secs} giây: hoa hồng {rate}, thưởng thêm {bonus}.', en: '1 lot of gold on Standard held {secs} seconds: rebate {rate}, extra reward {bonus}.' };
for (let g = 0; g < 5; g++) for (const lang of ['vi', 'en']) {
  const secs = GAUGE_SECS[g];
  add('turbo.gauge.gear', `/${lang}/exness-turbo`, { gearIndex: g, rate: 7.96 }, { needleTargetSeconds: secs, pressedButtonIndex: g, centerPct: `+${TURBO_TIERS[g].pct}%`, exampleText: gaugeLines[lang].replace('{secs}', secs).replace('{rate}', usd(7.96)).replace('{bonus}', usd(turboBonus(7.96, secs))) }, g === 2 ? [EV.turboCalcVi] : g === 4 ? [EV.turboEn] : [EV.turboPage], g === 2 || g === 4 ? 'observed' : 'derived from verbatim TurboBoostGauge');
}
add('turbo.joinTabs.hash', '/vi/exness-turbo#chuyen-doi-tac', { initialHash: '#chuyen-doi-tac' }, { selectedTab: 'have' }, [EV.turboHashM], 'observed at 390px');
add('turbo.joinTabs.click', '/vi/exness-turbo', { click: 'tab have' }, { selectedTab: 'have', urlHash: '#chuyen-doi-tac' }, [EV.turboCalcVi], 'observed (history.replaceState)');
add('turbo.joinTabs.keyEnd', '/en/exness-turbo', { key: 'End', focus: 'tab fresh' }, { selectedTab: 'have', urlHash: '#switch-partner' }, [EV.turboEn], 'observed');
add('turbo.copy', '/vi/exness-turbo', { click: 'button[data-copy="backcomio"]' }, { classAdded: 'is-done', durationMs: 1600, clipboard: 'backcomio', fallback: 'textarea+execCommand("copy") when clipboard API missing or rejects' }, [EV.turboCalcVi], 'observed is-done (headless, fallback path) + verbatim copyText');
add('turbo.leaderboard.expand', '/vi/exness-turbo', { click: 'summary "Xem Hạng 11–N"' }, { rowsShown: 'ranks 11..N (N = accounts with reward, 29 at 01/12/2026 10:09)' }, [EV.turboCalcVi], 'observed');
add('turbo.videoDialog', '/en/exness-turbo', { click: 'Video Guide (have tab)', thenKey: 'Escape' }, { dialogOpen: true, iframeSrc: 'https://www.youtube-nocookie.com/embed/g_Tc_Kw1SdM?autoplay=1&rel=0', afterEscape: 'dialog closed, iframe unmounted' }, [EV.turboEn], 'observed');
// ldtb top bar
add('global.turboBar.close', 'all promo pages', { click: '#ldtbClose' }, { htmlClass: 'ldtb-off', localStorage: { bc_turbo_bar_until: 'Date.now()+604800000 (string)' }, afterReload: 'bar hidden' }, [EV.ldtb], 'observed (storage keys) + inline script');
add('global.turboBar.expiry', 'all promo pages', { nowUtc: '2027-04-29T00:00:00Z' }, { htmlClass: 'ldtb-off' }, [EV.turboPage], 'inline head script: Date.now()>Date.parse("2027-04-28T23:59:59Z")');
// Lucky draw
for (const d of ['2026-09-30T16:59:59Z', '2026-10-15T05:00:00Z', '2026-10-31T16:59:59Z', '2026-10-31T17:00:00Z', '2026-12-01T03:43:00Z']) {
  const r = ldPhase(Date.parse(d));
  add('xmLuckyDraw.countdown', '/{lang}/xm-lucky-draw', { nowUtc: d }, { dataPhase: r.phase, cells_d_h_m_s: r.cells, labelVi: { before: 'Sự kiện bắt đầu sau', running: 'Thời gian còn lại', ended: 'Chương trình đã kết thúc' }[r.phase], labelEn: { before: 'Starts in', running: 'Time remaining', ended: 'Promotion has ended' }[r.phase] }, d.startsWith('2026-12') ? [EV.ldVi, EV.ldEn] : [EV.ldVi], d.startsWith('2026-12') ? 'observed' : 'derived from verbatim bc-ld-js');
}
add('xmLuckyDraw.joinTabs', '/vi/xm-lucky-draw', { click: 'label[for=ldjoin2]' }, { checkedRadio: 'ldjoin2', visiblePanel: '.ld-jpanel2', jsListeners: 'none (CSS :checked)' }, [EV.ldVi], 'observed + listener inspection');
add('xmLuckyDraw.copy.rejected', '/vi/xm-lucky-draw', { click: '.ld-copy', clipboard: 'writeText rejects (no permission)' }, { isOkClass: false }, [EV.ldViCopyFail], 'observed: wait for .is-ok timed out after 3000 ms');
add('xmLuckyDraw.copy.ok', '/vi/xm-lucky-draw', { click: '.ld-copy', clipboard: 'writeText resolves' }, { isOkClassMs: 1800, copiedText: 'BCGLOBAL', label: 'Đã chép' }, [EV.ldVi], 'verbatim bc-ld-js');
add('xmLuckyDraw.video', '/vi/xm-lucky-draw', { click: '.ld-vid[data-v=2lIVW3ZmeAA]', thenKey: 'Escape' }, { dialog: 'Video hướng dẫn visible', bodyOverflow: 'hidden', afterEscape: '#ld-vbox hidden, frame emptied, overflow restored', youtubeRequest: 'none observed (iframe src about:blank + data-src)' }, [EV.ldVi], 'observed');
add('xmLuckyDraw.eligibility', 'content', { depositUsd: 100, lotsStandard: 0.5, lotsUltraLow: 0, product: 'GOLD', code: 'BCGLOBAL', within: '01/10–31/10/2026 23:59 VN' }, { eligible: true }, [EV.ldVi], 'content rule (4 conditions all required; 0.5 lot Standard OR 1.5 lot Ultra Low)');
add('xmLuckyDraw.eligibility', 'content', { depositUsd: 99, lotsStandard: 5, product: 'GOLD', code: 'BCGLOBAL' }, { eligible: false }, [EV.ldVi], 'content rule');
add('xmLuckyDraw.eligibility', 'content', { depositUsd: 500, lotsStandard: 0.4, lotsUltraLow: 1.4, product: 'FX', code: 'BCGLOBAL' }, { eligible: false }, [EV.ldVi], 'content rule');
// Lambo
const lt = [['tabTracker', 'click Tracker', 'tracker'], ['ArrowRight', 'ArrowRight on Tracker', 'accounts'], ['ArrowRight', 'ArrowRight on Tài Khoản', 'terminal (wraps)']];
for (const [k, i, o] of lt) add('lamboea.featureTabs', '/vi/lamboea', { action: i }, { selectedTab: o }, [EV.lamboVi], 'observed');
for (const [i, o] of [['click step 3', 'step 3 selected, image 3 visible'], ['ArrowDown on step 3', 'step 4'], ['End on step 4', 'step 5'], ['ArrowRight on step 5', 'step 1 (wraps)']]) add('lamboea.agentSteps', '/vi/lamboea', { action: i }, { result: o }, [EV.lamboVi], 'observed');
// Bonus content formulas
for (const [vol, exp] of [[2e6, 9], [23e6, 269], [3e6, 13], [40e6, 549], [44e6, 629], [400000, 3], [800000, 3]]) {
  const got = ticketCashback(vol);
  if ((vol === 2e6 && got !== 9) || (vol === 23e6 && got !== 269) || (vol === 40e6 && got !== 549)) throw new Error('ticket mismatch ' + vol + ' ' + got);
  add('bonus.xmTicket.cashback', '/vi/bonus/xm-doi-ticket-nhan-backcash', { volumeUsd: vol }, { cashbackUsd: got }, [EV.ticket], vol === 2e6 || vol === 23e6 ? 'content example verbatim' : vol === 800000 ? 'derived; AMBIGUOUS in source (0–1.2M tier credits max 400K = 1 ticket)' : 'derived from content tier table');
}
add('bonus.vantageX3', '/vi/bonus/vantage-levelup-x3-diem-thuong', { vcEarned: 500 }, { vcAfterX3: 1500 }, [EV.vantage], 'content example');
add('bonus.vantageX3.vcRate', '/vi/bonus/vantage-levelup-x3-diem-thuong', { notionalUsd: 1e6 }, { vc: 100 }, [EV.vantage], 'content: 1 VC per 10,000 USD notional');
add('bonus.mobileBar', '/vi/bonus/vantage-levelup-x3-diem-thuong @390px', { viewport: 390 }, { fixedBar: '#bnp-mbar visible with CTA "Đăng Ký Nhận X3" → https://forms.gle/5ixd8B16eyNa1p3ZA', htmlPaddingBottom: '104px', riskBar: 'hidden' }, [EV.vantageM], 'observed + CSS (max-width:1023.98px)');
add('bonus.hub.counts', '/vi/bonus', {}, { liveOffers: 2, brokersWithOffers: 2, endedVi: 3, endedEn: 1 }, [EV.bonusVi, EV.bonusEn], 'observed');

fs.writeFileSync(path.join(P, 'test-vectors.json'), JSON.stringify({ generated: '2026-12-01', area: 'promos', notes: 'Rates std/pro/raw are server data observed at liveAt "10:10 01/12/2026"; rerun vectors with the rebuilt page’s data if rates change. Time-dependent vectors give nowUtc; tests must mock Date.now().', listenerEvidence: LISTENERS, vectors: tv }, null, 1));
console.log('test vectors', tv.length);
module.exports = { EV, LISTENERS };
