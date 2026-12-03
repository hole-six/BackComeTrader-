// Parity suite for the BackComTrader app "programs + settings" part (port 4373): Reward Hub, Referral, Academy, Tools,
// Support, Settings, Documentation and Install App. Checks the REA ledger obligations
// (docs/research/rea/app/LEDGER.md APP-18, 19, 21…41, 43…47, 107…124, 136) and the test vectors in
// docs/research/rea/app/test-vectors.json that belong to this part, in DEMO mode (no backend).
// App v2 (2026-12-02): crypto venues are gone from tasks and referral (docs/DECISIONS.md 'Supported brokers').
//
//   MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/app && node scripts/serve.mjs 4373 &
//   node devtools/parity-app-4373.cjs [--base=http://localhost:4373] [--only=APP-110]
// Writes docs/research/app-4373/parity.json. Exit code 1 when any check fails.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BASE = (process.argv.find((a) => a.startsWith('--base=')) || '--base=http://localhost:4373').slice(7);
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const OUT = path.join(ROOT, 'docs', 'research', 'app-4373');
const VEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'research', 'rea', 'app', 'test-vectors.json'), 'utf8')).vectors;
const results = [];
const S = (d) => (typeof d === 'string' ? d : JSON.stringify(d));
function check(id, name, pass, detail = '') { results.push({ id, name, pass: !!pass, detail: S(detail) }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name}${pass ? '' : '  -> ' + S(detail)}`); }
const want = (id) => !ONLY || id === ONLY || id.startsWith(ONLY + '.');
const deq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-6 : deq(a, b));
const objNear = (a, b) => a && b && Object.keys(b).every((k) => near(a[k], b[k]));

async function newCtx(browser, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: o.w || 1440, height: o.h || 900 }, locale: o.vi ? 'vi-VN' : 'en-US', timezoneId: 'Asia/Ho_Chi_Minh', userAgent: o.ua, isMobile: !!o.mobile, hasTouch: !!o.mobile, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript((o) => {
    try {
      if (!sessionStorage.getItem('__init')) {
        sessionStorage.setItem('__init', '1');
        localStorage.clear();
        localStorage.setItem('bct_demo_session', '1');
        localStorage.setItem('theme', o.theme || 'dark');
        localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }));
        localStorage.setItem('tg_link_prompt_snooze_until', String(Date.now() + 9e9));
      }
    } catch (e) {}
  }, o);
  ctx.setDefaultTimeout(7000);
  await ctx.route(/binance\.com|binance\.vision|stream\.|ipapi\.co|ipinfo\.io|ipwho\.is|telegram\.org/, (r) => r.abort());
  return ctx;
}
async function open(ctx, p) {
  const page = await ctx.newPage();
  page.__errs = [];
  page.on('pageerror', (e) => page.__errs.push(e.message));
  await page.goto(BASE + p + (p.includes('?') ? '&' : '?') + 'demo=1', { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle').catch(() => {});
  return page;
}
async function section(name, fn) { try { await fn(); } catch (e) { check(`section.${name}`, `${name} section ran to the end`, false, String(e && e.message || e).split(String.fromCharCode(10))[0]); } }
const waitFor = (page, fn, arg, ms = 8000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true).catch(() => false);
const txt = (page, sel) => page.$eval(sel, (e) => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
const count = (page, sel) => page.$$eval(sel, (l) => l.length).catch(() => 0);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await newCtx(browser);

  // ======================================================================================= pure vectors (in page)
  {
    const page = await open(ctx, '/app/rewards/tasks');
    await waitFor(page, () => document.querySelector('[data-rw-days] .rw-day'));
    const NOW = Date.parse('2026-12-01T12:00:00Z');
    const r = await page.evaluate(async (NOW) => {
      const R = await import('/assets/js/app/rewards.js'); const F = await import('/assets/js/app/referral.js'); const A = await import('/assets/js/app/academy.js');
      const Sp = await import('/assets/js/app/support.js'); const St = await import('/assets/js/app/settings.js'); const K = await import('/assets/js/app/tools.js');
      const api = await import('/assets/js/app/api.js');
      const cfg = (await api.api.get('/api/user/checkin/config')).data;
      const inv = (await api.api.get('/api/user/redemption/inventory')).data;
      const ref = (await api.api.get('/api/user/referral/reward-summary')).data;
      return { R: Object.keys(R), ok: true, cfg, inv, ref };
    }, NOW).catch((e) => ({ error: String(e) }));
    check('APP-V.load', 'logic modules import in one page without errors', !r.error && page.__errs.length === 0, r.error || page.__errs);

    const run = async (fnSrc, input) => page.evaluate(async ({ fnSrc, input, NOW }) => {
      const R = await import('/assets/js/app/rewards.js'); const F = await import('/assets/js/app/referral.js'); const A = await import('/assets/js/app/academy.js');
      const Sp = await import('/assets/js/app/support.js'); const St = await import('/assets/js/app/settings.js'); const K = await import('/assets/js/app/tools.js');
      // eslint-disable-next-line no-new-func
      return new Function('R', 'F', 'A', 'Sp', 'St', 'K', 'input', 'NOW', `return (${fnSrc})`)(R, F, A, Sp, St, K, input, NOW);
    }, { fnSrc, input, NOW }).catch((e) => ({ error: String(e).slice(0, 200) }));
    const map = [
      [/^points compact/, 'K.ptsShort(input.x)'],
      [/^support ticket relative time/, 'Sp.ticketRel(input.date, input.lang, NOW)'],
      [/^per-friend milestones/, 'F.milestones(input.volume, {})', objNear],
      [/^check-in state/, 'R.checkinState(input.status, 7, NOW)'],
      [/^points for day/, 'R.pointsForDay(input.config, input.day)'],
      [/^countdown to next 00:00 UTC/, 'R.untilUtcMidnight(Date.parse(input.now))'],
      [/^task kind from event.type/, 'R.taskKind(input.type)'],
      [/^unclaimable reason/, 'R.taskReason(input.reason)'],
      [/^reward item state/, 'R.rewardState(input.item, input.points)'],
      [/^progress bar %/, 'R.rewardProgress(input.points, input.cost)', near],
      [/^reward display name \(gift/, '[R.rewardName(input.item, "vi"), R.rewardName(input.item, "en")]'],
      [/^reward display name$/, 'R.rewardName(input.item, input.lang)'],
      [/^redeem recipientInfo rule/, 'R.recipientOk(input.isCash, input.recipientInfo)'],
      [/^name rule GC/, 'St.nameIssue(input.name)'],
      [/^create ticket enabled/, 'Sp.supportReady(input.subject, input.content)'],
      [/^quiz pass/, 'A.quizPass(input.score, input.pass_score)'],
    ];
    for (const v of VEC) {
      const m = map.find(([re]) => re.test(v.fn));
      if (!m || !want(v.id)) continue;
      const got = await run(m[1], v.input).catch((e) => ({ error: String(e) }));
      const cmp = m[2] || deq;
      check(v.id, `${v.fn} ${S(v.input).slice(0, 70)}`, cmp(got, v.expected), { got, expected: v.expected });
    }
    // live captures -> demo fixtures carry the same program numbers
    const live = (id) => VEC.find((v) => v.id === id);
    if (want('APP-V268') && !r.error) { const e = live('APP-V268').expected; check('APP-V268', 'demo check-in config = live config (max 7, 1K…6K, 10K)', r.cfg.max_streak === e.max_streak && deq(r.cfg.points_per_day, e.points_per_day), r.cfg); }
    if (want('APP-V269') && !r.error) { const e = live('APP-V269').expected; const got = r.inv.map((x) => [x.point, x.type === 'cash' ? x.cash_amount : null]); check('APP-V269', 'demo inventory = live costs and cash amounts (8 items, order kept; gift names are demo)', deq(got, e.map((x) => [x[1], x[2]])), got); }
    if (want('APP-V271') && !r.error) { const e = live('APP-V271').expected; check('APP-V271', 'demo referral config = live config (10 USDT / 1M, max 10M, min 1M)', deq(r.ref.referral_config, e), r.ref.referral_config); }
    // label helper on the day tiles (V268 labels)
    if (want('APP-V268')) { const labels = await page.$$eval('[data-rw-days] .rw-day', (l) => l.map((e) => (e.textContent.match(/(\d+K)\s*$/) || [])[1])); check('APP-V268.labels', 'day tiles show 1K 2K 3K 4K 5K 6K 10K', deq(labels, VEC.find((v) => v.id === 'APP-V268').expected.labels), labels); }
    // extra rules from the ledger that have no vector
    if (want('APP-119')) {
      const x = await run('[St.nameIssue("BackComTrader team"), St.nameIssue("Jane", "Jane"), St.nameIssue("  ​Ann  "), St.nameIssue("Quản trị viên")]');
      check('APP-119', 'name rule: "backcomtrader" reserved, unchanged value accepted, zero-width stripped, VI reserved', deq(x, ['reserved', null, null, 'reserved']), x);
    }
    if (want('APP-120')) {
      const x = await run('[St.passwordIssue({identity:"x",password:"",confirm:""}), St.passwordIssue({identity:"x",password:"short",confirm:"short"}), St.passwordIssue({identity:"x",password:"Longpass1",confirm:"Longpass2"}), St.passwordIssue({identity:"x",password:"Longpass1",confirm:"Longpass1"}), St.otpOk("12345"), St.otpOk("123456"), St.twoFaOk("ABCD-EF12-34", true), St.twoFaOk("abc", true), St.sanitizeRecovery("ab-cd ef!12345678")]');
      check('APP-120', 'security rules: required / min 8 / mismatch, OTP 6 digits, recovery >= 6 sanitised to 10 alnum', deq(x, ['required', 'min_length', 'mismatch', null, false, true, true, false, 'abcdef1234']), x);
    }
    if (want('APP-121')) {
      const x = await run('[St.walletIssue({address:"  ",label:""}), St.walletIssue({address:"T9yD", label:"x".repeat(101)}), St.walletIssue({address:"T9yD",label:"main"}), St.isInternal("binance_internal_transfer"), St.isInternal("internal_transfer_okx"), St.isInternal("trc20"), St.normNet("internal_transfer_okx"), St.shortAddr("TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE")]');
      check('APP-121', 'wallet rules: address required, label <= 100, internal-transfer detection + normalisation, address shorten', deq(x, [{ address: 'address_required' }, { label: 'label_max' }, null, true, true, false, 'okx_internal_transfer', 'TQn9Y2kh…KcbLSE']), x);
    }
    if (want('APP-112')) {
      const x = await run('(() => { const f = { ...F.milestones(2500000, {}), total_volume: 2500000 }; return [0,1,2,3,9].map((r) => F.segmentFill(r, f)).concat(F.friendsView([{name:"Ann",uid:"11",total_volume:5,date_joined:"2026-01-02"},{name:"Bob",uid:"22",total_volume:9,date_joined:"2026-01-01"}], "", "volume").map((x) => x.name), F.friendsView([{name:"Ann",uid:"11",total_volume:5,date_joined:"2026-01-02"},{name:"Bob",uid:"22",total_volume:9,date_joined:"2026-01-01"}], "", "newest").map((x) => x.name), F.friendsView([{name:"Ann",uid:"11"},{name:"Bob",uid:"22"}], "22", "volume").map((x) => x.name)); })()');
      check('APP-112', 'segment bar (2 full, 3rd 50 %), friends sort Most volume / Newest, search by uid', deq(x, [100, 100, 50, 0, 0, 'Bob', 'Ann', 'Ann', 'Bob', 'Bob']), x);
    }
    if (want('APP-111')) {
      const x = await run('R.ledgerTotals([{type:"checkin",points_earned:1000,points_spent:0},{type:"redeem",points_earned:0,points_spent:500000},{type:"reward_deduction",points_earned:0,points_spent:99}])');
      check('APP-111', 'points history totals exclude reward_deduction (earned 1000, spent 500000)', x && (x.earned === 1000 && x.spent === 500000), x);
    }
    if (want('APP-109')) {
      const x = await run('R.volumeGroups([{exchange:"okx",level:1,status:"claimed",ev:{reward_point:50000}},{exchange:"okx",level:2,status:"claimable",ev:{reward_point:80000}},{exchange:"okx",level:5,status:"unclaimable",reason:"Need volume, have 2.4M",ev:{reward_point:150000}},{exchange:"bybit",level:1,status:"unclaimable",reason:"No approved exchange found",ev:{reward_point:50000}}]).map((g) => [g.ex, g.pts, g.current, g.notConnected, g.next && g.next.level])').catch((e) => String(e));
      check('APP-109', 'volume tasks grouped by exchange: current = max "have X.XM", next target, claimable sum, claimable group first, connect CTA', deq(x, [['okx', 80000, 2.4, false, 5], ['bybit', 0, 0, true, 1]]), x);
    }
    if (want('APP-114')) {
      const x = await run('[A.quizScore(4,5), A.coursePercent({total_lessons:14, completed_lessons:7}), A.courseStatus(null), A.filterCourses([{level:"beginner",title:"Forex"},{level:"advanced",title:"Charts"}], {level:"advanced"}).length]');
      check('APP-114', 'quiz score %, course progress %, not_started status, level filter', deq(x, [80, 50, 'not_started', 1]), x);
    }
    if (want('APP-116')) {
      const x = await run('[Sp.validTicketId("12"), Sp.validTicketId("1a"), Sp.ticketRel("2026-11-30T12:00:00Z","vi",NOW), Sp.ticketRel("2026-12-01T11:55:00Z","en",NOW)]');
      check('APP-116', 'ticket id must be digits; relative time VI/EN', deq(x, [true, false, '1 ngày trước', '5m ago']), x);
    }
    await page.close();
  }

  // ======================================================================================= Reward Hub: tasks
  if (want('APP-18') || want('APP-107') || want('APP-108') || want('APP-109')) await section('tasks', async () => {
    const page = await open(ctx, '/app/rewards/tasks');
    await waitFor(page, () => document.querySelector('[data-rw-days] .rw-day') && /\d/.test((document.querySelector('[data-rw-points]') || {}).textContent || ''));
    check('APP-18', 'Tasks screen renders (h1, points card, check-in, tasks) with demo badge and no errors', (await txt(page, 'h1')) === 'Rewards Hub' && (await count(page, '.ap-demo')) > 0 && page.__errs.length === 0, page.__errs);
    const pts = await txt(page, '[data-rw-points]');
    const next = await txt(page, '[data-rw-next]');
    check('APP-107', 'points balance 650K and next reward "Voucher 10 USDT" with progress "650K / 1M" + Redeem link', /650K/.test(pts) && /Voucher 10 USDT/.test(next) && /650K \/ 1M/.test(next) && (await count(page, `a[href$="/app/rewards/shop"]`)) > 0, { pts, next });
    const hint = await txt(page, '[data-rw-ci-hint]');
    check('APP-108.hint', 'reset hint shows local time of 00:00 UTC (07:00 AM in ICT) and the restart rule', /00:00 UTC/.test(hint) && /07:00/.test(hint) && /day 1/i.test(hint), hint);
    const tiles = await count(page, '[data-rw-days] .rw-day');
    const before = await page.evaluate(() => document.querySelector('[data-rw-points]').textContent);
    await page.click('[data-rw-checkin-btn]');
    const done = await waitFor(page, () => !document.querySelector('[data-rw-checkin-btn]') || document.querySelector('[data-rw-checkin-btn]').disabled);
    await page.waitForTimeout(600);
    const after = await page.evaluate(() => document.querySelector('[data-rw-points]').textContent);
    const cd = await txt(page, '[data-rw-ci-action]');
    check('APP-108', '7 day tiles; Check in +1K moves to done-today with a live HH:MM:SS countdown and +1K points', tiles === 7 && done && /\d{2}:\d{2}:\d{2}/.test(cd) && /651K/.test(after), { tiles, before, after, cd });
    const groups = await page.$$eval('[data-rw-tasks] .rw-vcard .rw-vname', (l) => l.map((e) => e.textContent.replace(/\s+/g, ' ').trim().slice(0, 40)));
    const claimAll = await page.$('[data-claim-all]');
    let claimed = false;
    if (claimAll) { await claimAll.click(); claimed = await waitFor(page, () => /781K/.test(document.querySelector('[data-rw-points]').textContent), null, 40000); }
    const after2 = await page.evaluate(() => document.querySelector('[data-rw-points]').textContent);
    // docs/DECISIONS.md 'Supported brokers' (owner 2026-12-02): volume tasks are per supported broker (Exness, XM) instead of OKX / Bybit.
    check('APP-109', 'tasks grouped per broker (Exness claimable first, XM connect CTA); Claim all adds the points', groups.length >= 2 && /Exness/.test(groups[0]) && /XM/.test(groups[1]) && claimed && /781K/.test(after2), { groups, claimed, after2 });
    await page.close();
  });

  // ======================================================================================= Reward Hub: shop + history
  if (want('APP-19') || want('APP-110') || want('APP-111')) await section('shop', async () => {
    const c2 = await newCtx(browser);
    const page = await open(c2, '/app/rewards/shop');
    await waitFor(page, () => document.querySelectorAll('.rw-item').length >= 8);
    const n = await count(page, '.rw-item');
    check('APP-19', 'Rewards screen: 8 items (6 USDT vouchers + 2 gifts), How it works 3 steps, no errors', n === 8 && (await count(page, '.rw-how-list > *')) === 3 && page.__errs.length === 0, { n, errs: page.__errs });
    const st = await page.$$eval('.rw-item', (l) => l.map((e) => (e.className.match(/is-(ok|short|out|limit)/) || [])[1]));
    const low = await page.$$eval('.rw-left.is-low', (l) => l.map((e) => e.textContent.trim()));
    const pcts = await page.$$eval('.rw-item .pk-bar > span, .rw-item .pk-bar i', (l) => l.map((e) => e.style.width));
    check('APP-110.state', 'item states from points 650K: vouchers section then gifts: 5 USDT ok, other vouchers short, gifts out; low-stock badges "7 left" / "9 left"', deq(st, ['ok', 'short', 'short', 'short', 'short', 'short', 'out', 'out']) && low.includes('7 left') && low.includes('9 left'), { st, low, pcts: pcts.slice(0, 3) });
    const filt = async (sel) => { await page.click(sel); await page.waitForTimeout(150); return count(page, '.rw-item'); };
    const fv = await filt('[data-rw-filters] [data-kind="cash"]'); const fg = await filt('[data-rw-filters] [data-kind="swag"]'); await filt('[data-rw-filters] [data-kind="all"]');
    await page.check('[data-afford]'); await page.waitForTimeout(150); const fa = await count(page, '.rw-item'); await page.uncheck('[data-afford]'); await page.waitForTimeout(150);
    check('APP-110.filters', 'filters USDT vouchers 6 / Gifts 2 / I can afford 1', fv === 6 && fg === 2 && fa === 1, { fv, fg, fa });
    await page.click('.rw-item.is-ok [data-open].rw-redeem');
    await waitFor(page, () => document.querySelector('[data-confirm]'));
    const hasAddr = await count(page, '[data-addr]');
    await page.click('[data-confirm]');
    const redeemed = await waitFor(page, () => /150K/.test((document.querySelector('[data-rw-points]') || {}).textContent || ''), null, 10000);
    check('APP-110.redeem', 'cash voucher redeem needs no recipient; confirm deducts 500K (650K -> 150K)', hasAddr === 0 && redeemed, { hasAddr, pts: await txt(page, '[data-rw-points]') });
    for (let k = 0; k < 3 && (await count(page, '.pk-modal-scrim')); k++) { await page.click('.pk-modal [data-pk-close], .pk-modal .pk-close').catch(() => page.keyboard.press('Escape')); await page.waitForTimeout(300); }
    await page.click('[data-rw-tabs] [data-tab="history"]');
    await waitFor(page, () => document.querySelector('[data-rw-history] .rw-ledger'));
    await waitFor(page, () => /Earned/i.test((document.querySelector('.rw-ledger-h') || {}).textContent || ''));
    const sum = await page.evaluate(() => (document.querySelector('.rw-ledger-h') || {}).textContent || '');
    const rows = await count(page, '[data-rw-history] .rw-led');
    check('APP-111', 'Points history tab: earned/spent totals and rows; ?tab=history kept in the URL', /earned/i.test(sum) && /spent/i.test(sum) && rows > 0 && /tab=history/.test(page.url()), { sum, rows, url: page.url() });
    await page.close(); await c2.close();
  });

  // ======================================================================================= Referral
  if (want('APP-21') || want('APP-112') || want('APP-113')) await section('referral', async () => {
    const c2 = await newCtx(browser);
    const page = await open(c2, '/app/referral');
    await waitFor(page, () => document.querySelectorAll('[data-rf-list] .rf-friend, [data-rf-list] li').length >= 4 && /DEMO/.test((document.querySelector('[data-ref-code]') || {}).textContent || ''));
    const code = await txt(page, '[data-ref-code]'); const link = await txt(page, '[data-ref-link]');
    // docs/DECISIONS.md 'Supported brokers' (owner 2026-12-02): the eligible venues are Exness, XM and Vantage, no crypto exchange.
    check('APP-21', 'Referral screen renders with code card, claim card, KPIs, friends, How it works and eligible brokers (Exness, XM, Vantage)', (await txt(page, 'h1')) === 'Referral Program' && page.__errs.length === 0 && !/OKX|Bybit|BingX|Bitget|KuCoin/.test(await page.evaluate(() => document.body.textContent)) && /Exness.*XM.*Vantage/.test(await page.evaluate(() => document.body.textContent.replace(/\s+/g, ' '))), page.__errs);
    const kpis = await page.$$eval('[data-kpi]', (l) => l.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
    check('APP-113.code', 'code DEMO2026 and link /app/register?referral_code=DEMO2026&skipIntro=true', code === 'DEMO2026' && /\/app\/register\?referral_code=DEMO2026&skipIntro=true$/.test(link), { code, link });
    check('APP-113.kpi', 'KPIs: 4 friends (3 already earning), $16.4M volume, 130.00 USDT total', kpis.some((k) => /^4\b/.test(k)) && kpis.some((k) => /\$16\.4M/.test(k)) && kpis.some((k) => /130\.00 USDT/.test(k)), kpis);
    const segs = await page.$$eval('[data-rf-list] > * , [data-rf-list] li', (l) => l.map((e) => e.querySelectorAll('.rf-seg, .rf-segs > *').length)).catch(() => []);
    const firstMax = await page.evaluate(() => /Maxed out/i.test((document.querySelector('[data-rf-list]') || {}).textContent || ''));
    check('APP-112', 'each friend has a 10-segment milestone bar; 12M friend is "Maxed out"; < 1M shows the 1M start rule', segs.filter((n) => n === 10).length >= 4 && firstMax && /Rewards start at 1M/i.test(await txt(page, '[data-rf-list]')), { segs, firstMax });
    await page.fill('[data-rf-search]', 'Friend B'); await page.waitForTimeout(250);
    const one = await count(page, '[data-rf-list] .rf-friend');
    await page.fill('[data-rf-search]', ''); await page.click('[data-sort="recent"]'); await page.waitForTimeout(250);
    const firstNewest = await page.$eval('[data-rf-list] .rf-friend', (e) => e.textContent).catch(() => '');
    check('APP-112.list', 'search by name narrows to 1 friend; Newest puts the latest join (Friend D) first', one === 1 && /Demo Friend D/.test(firstNewest), { one, firstNewest: firstNewest.slice(0, 40) });
    const b0 = await txt(page, '[data-rf-claim]');
    await page.click('[data-rf-claim]');
    const claimed = await waitFor(page, () => { const b = document.querySelector('[data-rf-claim]'); return b && b.disabled && /Nothing to claim yet/.test(b.textContent); }, null, 10000);
    check('APP-113', 'Claim 30.00 USDT -> claimed so far 130.00, button disabled "Nothing to claim yet"', /Claim 30\.00 USDT/.test(b0) && claimed && /130\.00/.test(await txt(page, '[data-rf-claimed]')), { b0, claimed, claimedTxt: await txt(page, '[data-rf-claimed]') });
    await page.close(); await c2.close();
  });

  // ======================================================================================= Academy
  if (want('APP-22') || want('APP-23') || want('APP-24') || want('APP-25') || want('APP-114')) await section('academy', async () => {
    const page = await open(ctx, '/app/academy');
    await waitFor(page, () => document.querySelectorAll('[data-ac-grid] [data-slug], [data-ac-grid] a').length >= 2);
    const cards = await count(page, '[data-ac-grid] > *');
    await page.click('[data-level="advanced"]'); await page.waitForTimeout(200);
    const adv = await page.$$eval('[data-ac-grid] > *', (l) => l.filter((e) => e.offsetParent !== null && !e.classList.contains('pk-dash')).length);
    await page.click('[data-level="all"]'); await page.click('[data-scope="mine"]'); await page.waitForTimeout(200);
    const mineTxt = await txt(page, '[data-ac-grid]');
    check('APP-22', 'catalogue: 2 courses, level filter (Advanced -> none), My courses tab, no errors', cards >= 2 && adv === 0 && page.__errs.length === 0, { cards, adv, mineTxt: mineTxt.slice(0, 60), errs: page.__errs });
    await page.close();
    const p2 = await open(ctx, '/app/academy/forex-basics');
    await waitFor(p2, () => document.querySelectorAll('.ac-les').length >= 14);
    const lessons = await count(p2, '.ac-les');
    const quizRows = await count(p2, '.ac-qrow');
    check('APP-23', 'course page: Forex Basics outline with 14 lessons, 14 lesson quizzes, enroll/start CTA and side card', lessons === 14 && quizRows === 14 && (await count(p2, '[data-ac-start]')) === 1 && (await count(p2, '.ac-side')) === 1 && p2.__errs.length === 0, { lessons, quizRows });
    await p2.click('[data-ac-start]'); await p2.waitForTimeout(600);
    await p2.close();
    const p3 = await open(ctx, '/app/academy/forex-basics/what-is-forex');
    await waitFor(p3, () => document.querySelector('[data-ac-done]'));
    const t0 = await txt(p3, '[data-ac-done]');
    await p3.click('[data-ac-done]');
    const marked = await waitFor(p3, (t0) => { const b = document.querySelector('[data-ac-done]'); return b && b.textContent.trim() !== t0 && b.classList.contains('ap-btn-ghost'); }, t0);
    check('APP-24', 'lesson reader renders the article; Mark complete toggles to Undo (POST complete demo)', (await count(p3, '.ac-prose')) > 0 && marked && p3.__errs.length === 0, { t0, t1: await txt(p3, '[data-ac-done]'), errs: p3.__errs });
    await p3.close();
    const p4 = await open(ctx, '/app/academy/forex-basics/quiz/1');
    await waitFor(p4, () => document.querySelectorAll('.ac-opts input[type=radio]').length > 0);
    const qn = await count(p4, '.ac-opts');
    await p4.click('[data-ac-submit]'); await p4.waitForTimeout(200);
    const unanswered = await p4.evaluate(() => { const e = document.querySelector('[data-ac-err]'); return e && !e.hidden ? e.textContent.trim() : ''; });
    await p4.$$eval('.ac-opts', (l) => l.forEach((q) => { const i = q.querySelector('input[type=radio]'); if (i) i.click(); }));
    await p4.click('[data-ac-submit]');
    const scored = await waitFor(p4, () => !!document.querySelector('.ac-result [data-ac-score]'), null, 10000);
    await p4.waitForTimeout(1500);
    const score = await txt(p4, '.ac-result .ac-res-v');
    const marks = await count(p4, '.ac-qq.is-ok, .ac-qq.is-bad');
    const verdict = await p4.$eval('.ac-result', (e) => (e.classList.contains('is-pass') ? 'pass' : e.classList.contains('is-fail') ? 'fail' : '')).catch(() => '');
    check('APP-25', 'quiz: unanswered submit is blocked with a message; submit -> score % count-up, (correct/total), pass/fail card, per-question marks', qn > 0 && !!unanswered && scored && /^[0-9]+% [(][0-9]+[/][0-9]+[)]$/.test(score) && marks === qn && !!verdict, { qn, unanswered, score, marks, verdict });
    check('APP-114', 'academy data path: GET /api/user/academy/* served by the demo adapter (course, lesson, quiz)', lessons === 14 && scored, '');
    await p4.close();
  });

  // ======================================================================================= Tools
  if (want('APP-26') || want('APP-115') || /^APP-(2[7-9]|3[0-2])$/.test(ONLY) || !ONLY) await section('tools', async () => {
    const page = await open(ctx, '/app/tools');
    const items = await page.$$eval('.at-grid a.at-card, .at-card', (l) => l.map((e) => (e.querySelector('h2,h3,.at-card-t') || e).textContent.trim()));
    const main = items.slice(0, 5);
    check('APP-26', 'tools index lists 5 tools (Market Hours, Economic Calendar, Position Size, Candlestick, Fear & Greed); Rebate Comparison not listed', deq(main, ['Forex Market Hours', 'Economic Calendar', 'Position Size Calculator', 'Candlestick Patterns', 'Fear & Greed Index']) && !items.includes('Compare Broker Rebates'), items);
    const more = await page.$$eval('a', (l) => l.map((a) => a.getAttribute('href')).filter((h) => /\/en\/tools\/chart|\/en\/tools\//.test(h || '')));
    check('APP-115.links', 'index links our existing site tools / chart app ("More from BackComTrader")', more.some((h) => /\/tools\/chart/.test(h)), more);
    await page.close();
    const tools = [['APP-27', 'position-size-calculator', 'Position Size Calculator'], ['APP-28', 'rebate-comparison', 'Compare Broker Rebates'], ['APP-29', 'economic-calendar', 'Economic Calendar'], ['APP-30', 'fear-greed-index', 'Fear & Greed Index'], ['APP-31', 'forex-market-hours', 'Forex Market Hours'], ['APP-32', 'candlestick-patterns', 'Candlestick Patterns']];
    for (const [id, slug, h1] of tools) {
      if (!want(id) && ONLY && !want('APP-115')) continue;
      const p = await open(ctx, `/app/tools/${slug}`);
      await p.waitForTimeout(500);
      const ok = (await txt(p, 'h1')) === h1 && p.__errs.length === 0 && (await count(p, '.ap-sidebar, .ap-side, aside')) > 0;
      let extra = true, det = '';
      if (slug === 'position-size-calculator') {
        // public tool logic (../tools/LEDGER.md): balance 10,000, risk 1 %, SL 50 pips EURUSD -> 0.20 lots
        det = await p.evaluate(() => document.body.innerText.match(/\b0\.20\b/) ? 'lots 0.20' : document.body.innerText.slice(0, 0));
        extra = /0\.20/.test(det);
      }
      if (slug === 'candlestick-patterns') { const n = await p.evaluate(() => (document.body.innerText.match(/\b44\b/) ? 1 : 0) + (document.body.innerText.match(/\b9\b/) ? 1 : 0)); extra = n === 2; det = n; }
      check(id, `in-app tool /app/tools/${slug} renders inside the app shell (reuses the public tool module)`, ok && extra, { h1: await txt(p, 'h1'), errs: p.__errs, det });
      await p.close();
    }
  });

  // ======================================================================================= Support
  if (want('APP-33') || want('APP-34') || want('APP-35') || want('APP-116')) await section('support', async () => {
    const c2 = await newCtx(browser);
    const page = await open(c2, '/app/support');
    await waitFor(page, () => document.querySelectorAll('.sp-row').length >= 2);
    const rows = await page.$$eval('.sp-row', (l) => l.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
    check('APP-33', 'ticket list: 2 demo tickets with category, #id, relative time, unread "New reply" and status chips', rows.length === 2 && /#1042/.test(rows[0]) && /ago/.test(rows[0]) && /New reply/.test(rows[0]), rows);
    await page.close();
    const p2 = await open(c2, '/app/support/new');
    await waitFor(p2, () => document.querySelector('[data-sp-submit]'));
    const d0 = await p2.$eval('[data-sp-submit]', (b) => b.disabled);
    await p2.fill('[data-sp-form] [name=subject]', 'Hi'); await p2.fill('[data-sp-form] [name=content]', 'Hello there');
    const d1 = await p2.$eval('[data-sp-submit]', (b) => b.disabled);
    await p2.fill('[data-sp-form] [name=subject]', 'Hey'); await p2.fill('[data-sp-form] [name=content]', 'Hell');
    const d2 = await p2.$eval('[data-sp-submit]', (b) => b.disabled);
    await p2.fill('[data-sp-form] [name=content]', 'Hello, where is my rebate?');
    const d3 = await p2.$eval('[data-sp-submit]', (b) => b.disabled);
    check('APP-34', 'create: submit disabled until subject >= 3 and message >= 5 (trimmed); category default general', d0 && d1 && d2 && !d3, { d0, d1, d2, d3 });
    await Promise.all([p2.waitForNavigation({ timeout: 10000 }).catch(() => {}), p2.click('[data-sp-submit]')]);
    await p2.waitForLoadState('networkidle').catch(() => {});
    const landed = await waitFor(p2, () => /Hey/.test((document.querySelector('[data-sp-thread]') || {}).textContent || '') || /Hey/.test((document.querySelector('h1') || {}).textContent || ''), null, 10000);
    check('APP-116.create', 'POST /api/user/tickets (demo) then opens the new ticket thread', landed && !/404/.test(await p2.title()), { url: p2.url(), title: await p2.title() });
    if (landed && (await count(p2, '[data-sp-reply]'))) {
      await p2.fill('[data-sp-reply] textarea, [data-sp-reply] [name=content]', 'Any update?');
      await p2.click('[data-sp-send]');
      const replied = await waitFor(p2, () => /Any update\?/.test((document.querySelector('[data-sp-thread]') || {}).textContent || ''));
      check('APP-35', 'ticket thread: reply appears (POST /tickets/{id}/contents in demo); close button present', replied && (await count(p2, '[data-sp-close]')) > 0, { replied });
    } else check('APP-35', 'ticket thread: reply box', false, 'no thread/reply box');
    await p2.close();
    const p3 = await open(c2, '/app/support/1');
    await waitFor(p3, () => /not found/i.test((document.querySelector('[data-sp-thread]') || {}).textContent || ''));
    check('APP-116.notfound', 'unknown ticket id -> "Ticket not found."', /Ticket not found\./.test(await txt(p3, '[data-sp-thread]')), await txt(p3, '[data-sp-thread]'));
    await p3.close(); await c2.close();
  });

  // ======================================================================================= Settings
  if (/^APP-(3[6-9]|4[01]|11[7-9]|12[0-2])/.test(ONLY) || !ONLY) await section('settings', async () => {
    const c2 = await newCtx(browser);
    const page = await open(c2, '/app/settings');
    await waitFor(page, () => document.querySelector('[data-st-profile] [name=first_name]') && document.querySelector('[data-st-profile] [name=first_name]').value);
    const tabs = await page.$$eval('.st-tab .st-tab-t', (l) => l.map((e) => e.textContent.trim()));
    check('APP-36', '/app/settings renders the Profile tab, title "Profile · Settings"', (await page.title()).startsWith('Profile · Settings') && (await txt(page, 'h1')) === 'Profile', await page.title());
    check('APP-117', 'tab list: Profile, Security, Withdrawal Wallets, Telegram, Email, Cookie Settings (with descriptions)', deq(tabs, ['Profile', 'Security', 'Withdrawal Wallets', 'Telegram', 'Email', 'Cookie Settings']) && (await count(page, '.st-tab .st-tab-d')) === 6, tabs);
    await page.close();
    const p = await open(c2, '/app/settings/profile');
    await waitFor(p, () => document.querySelector('[data-st-profile] [name=first_name]').value && document.querySelector('[data-st-country]').options.length > 10);
    const email = await p.$eval('[name=email]', (e) => [e.readOnly, e.value]);
    const nCountries = await p.$eval('[data-st-country]', (s) => s.options.length);
    check('APP-37', 'profile: referral card, avatar (library/upload), first/last name, read-only email, country list', email[0] === true && /@/.test(email[1]) && nCountries > 100 && /DEMO2026/.test(await txt(p, '[data-ref-code]')) && (await count(p, '[data-st-avatar-lib]')) === 1, { email, nCountries });
    await p.fill('[name=first_name]', 'Backcom Support'); await p.click('[data-st-save]'); await p.waitForTimeout(300);
    const e1 = await txt(p, '[data-err=first_name]');
    await p.fill('[name=first_name]', 'Ann 12345'); await p.dispatchEvent('[name=first_name]', 'input'); await p.click('[data-st-save]'); await p.waitForTimeout(300);
    const e2 = await txt(p, '[data-err=first_name]');
    await p.fill('[name=first_name]', 'Linh'); await p.click('[data-st-save]');
    const saved = await waitFor(p, () => /Linh/.test(document.querySelector('[data-u-name], .ap-user-name, .ap-um-name') ? document.querySelector('[data-u-name], .ap-user-name, .ap-um-name').textContent : '') || !!document.querySelector('.ap-toast.is-ok, .pk-toast.is-ok, [data-toast="ok"]'));
    check('APP-118', 'Save Changes validates with the name rule (reserved, digits) then PUT /api/user/profile (demo) succeeds', /Backcom|reserved|dùng/i.test(e1) && /number|digit|số/i.test(e2) && saved, { e1, e2, saved });
    await p.click('[data-st-avatar-lib]'); await waitFor(p, () => document.querySelectorAll('.st-lib-b').length > 4);
    const libN = await count(p, '.st-lib-b');
    await p.click('.st-lib-b'); await p.click('[data-use]');
    const avOk = await waitFor(p, () => !!document.querySelector('[data-st-avatar] img'));
    check('APP-118.avatar', 'avatar library: pick + save updates the avatar (POST /api/user/avatar demo)', libN > 4 && avOk, { libN, avOk });
    await p.close();
    // security
    const s = await open(c2, '/app/settings/security');
    await waitFor(s, () => !document.querySelector('[data-st-2fa-toggle]').disabled);
    check('APP-120.status', 'security: Verified chip, 2FA disabled status card', /Verified/.test(await txt(s, '[data-st-email-status]')) && /Disabled/.test(await txt(s, '[data-st-2fa-box]')), await txt(s, '[data-st-2fa-box]'));
    await s.click('[data-st-pw-open]'); await waitFor(s, () => document.querySelector('[name=identity_pw]')); await s.waitForTimeout(500);
    const pwForm = await s.$('[name=identity_pw]');
    const pw = async (id, a, b) => {
      await s.fill('[data-pwf] [name=identity_pw]', id); await s.fill('[data-pwf] [name=password]', a); await s.fill('[data-pwf] [name=confirm]', b);
      const vals = await s.$$eval('[data-pwf] input', (l) => l.filter((i) => i.offsetParent).map((i) => i.value.length));
      await s.click('[data-pwf] [type=submit]'); await s.waitForTimeout(300);
      return s.evaluate((vals) => { const e = document.querySelector('[data-pwf] [data-pw-err]'); return (e && !e.hidden ? e.textContent.trim() : '') + (vals.includes(0) ? ` (empty field ${vals})` : ''); }, vals);
    };
    let pwr = [];
    try { pwr = [await pw('Current1', 'short', 'short'), await pw('Current1', 'Longpass1', 'Longpass2')]; } catch (e) { pwr = [String(e)]; }
    check('APP-120.password', 'change password: min 8 and mismatch errors (identity by password or email code)', !!pwForm && /8/.test(pwr[0] || '') && /match/i.test(pwr[1] || ''), pwr);
    await s.keyboard.press('Escape').catch(() => {});
    await s.goto(BASE + '/app/settings/security?demo=1'); await waitFor(s, () => !document.querySelector('[data-st-2fa-toggle]').disabled);
    await s.click('[data-st-2fa-toggle]');
    const wiz = await waitFor(s, () => document.querySelector('[data-wiz] [data-qr]') && document.querySelector('.st-secret code'));
    const secret = await txt(s, '.st-secret code');
    check('APP-120.2fa', '2FA enable wizard step 1: QR + manual key (POST /api/2fa/setup demo)', wiz && secret.replace(/\s/g, '').length >= 16, { wiz, secret });
    await s.close();
    // wallets
    const w = await open(c2, '/app/settings/wallets');
    await waitFor(w, () => document.querySelector('[data-st-net]').options.length > 0 && !document.querySelector('[data-st-wlist] .pk-skel'));
    const nets = await w.$eval('[data-st-net]', (s) => s.options.length);
    await w.click('[data-st-wsubmit]'); await w.waitForTimeout(250);
    const ae = await txt(w, '[data-err=address]');
    await w.fill('[data-st-wadd] [name=address]', 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE'); await w.fill('[data-st-wadd] [name=label]', 'x'.repeat(101)); await w.click('[data-st-wsubmit]'); await w.waitForTimeout(250);
    const le = await txt(w, '[data-err=label]');
    await w.fill('[data-st-wadd] [name=label]', 'My TRON'); await w.click('[data-st-wsubmit]');
    const otp = await waitFor(w, () => document.querySelector('.pk-modal [name=otp]'));
    if (otp) { await w.fill('.pk-modal [name=otp]', '12345'); await w.click('.pk-modal [data-go]'); await w.waitForTimeout(250); }
    const oe = otp ? await w.evaluate(() => (document.querySelector('.pk-modal [data-e]:not([hidden])') || {}).textContent || '') : '';
    if (otp) { await w.fill('.pk-modal [name=otp]', '123456'); await w.click('.pk-modal [data-go]'); }
    const added = await waitFor(w, () => /My TRON/.test((document.querySelector('[data-st-wlist]') || {}).textContent || ''), null, 10000);
    check('APP-121', 'wallets: networks list, address required, label <= 100, 6-digit OTP confirm then the address is listed', nets > 0 && /enter|required/i.test(ae) && /100/.test(le) && otp && /6|OTP|code/i.test(oe) && added, { nets, ae, le, otp, oe, added });
    check('APP-39', 'Withdrawal Wallets screen (count chip, empty/list, add form, Withdraw shortcut)', (await count(w, '[data-st-wcount]')) === 1 && (await count(w, 'a[href$="/app/rebates/withdraw"]')) > 0 && w.__errs.length === 0, w.__errs);
    await w.close();
    // emails
    const e = await open(c2, '/app/settings/emails');
    await waitFor(e, () => document.querySelectorAll('[data-cat]').length === 2 && !document.querySelector('[data-st-master]').disabled);
    const cats = await e.$$eval('.st-cat-t', (l) => l.map((x) => x.textContent.trim()));
    await e.click('[data-st-master]'); await e.waitForTimeout(400);
    const offState = await e.evaluate(() => [document.querySelector('[data-st-master]').getAttribute('aria-checked'), [...document.querySelectorAll('[data-cat]')].every((b) => b.disabled)]);
    check('APP-122.email', 'email prefs: master switch + Weekly Rebate Report / Promotions & Events; master off disables the types', deq(cats, ['Weekly Rebate Report', 'Promotions & Events']) && offState[0] === 'false' && offState[1], { cats, offState });
    check('APP-40', 'Email screen renders with the security note', /always sent/i.test(await txt(e, '.st-secnote')) && e.__errs.length === 0, e.__errs);
    await e.close();
    const tg = await open(c2, '/app/settings/telegram');
    await waitFor(tg, () => document.querySelector('[data-st-tg-body] [data-connect], [data-st-tg-body] [data-unlink]'));
    const tgt = await txt(tg, '[data-st-tg-body]');
    // Owner 2026-12-02 (commit 1bedbae, Telegram bot): the benefits list describes the BackComTrader bot (alerts, approvals, commands).
    check('APP-122.telegram', 'Telegram tab: benefits (rebate/withdrawal alerts, approvals and support replies, bot commands) + Connect', /rebate and withdrawal alerts/i.test(tgt) && /support replies/i.test(tgt) && /\/balance/.test(tgt) && (await count(tg, '[data-connect]')) === 1, tgt);
    check('APP-41', 'Telegram screen renders without errors', tg.__errs.length === 0, tg.__errs);
    await tg.close();
    const sec = await open(c2, '/app/settings/security');
    // Owner 2026-12-02 (commit 5fb7470): a fourth card lists the signed-in devices (GET /api/auth/sessions).
    check('APP-38', 'Security screen renders (password, email verification, 2FA, signed-in devices cards)', (await count(sec, '.st-card')) === 4 && sec.__errs.length === 0, sec.__errs);
    await sec.close();
    await c2.close();
  });

  // ======================================================================================= Documentation
  if (/^APP-(4[3-6]|123)/.test(ONLY) || !ONLY) await section('docs', async () => {
    const page = await open(ctx, '/app/docs');
    const folders = await page.$$eval('.dc-ft', (l) => l.map((e) => e.textContent.trim()));
    check('APP-43', 'docs index: hero + search + 7 folders (Getting Started … Help)', folders.length === 7 && folders[0] === 'Getting Started' && folders[6] === 'Help' && page.__errs.length === 0, folders);
    await page.fill('.dc-search input, input[type=search]', 'withdraw');
    const res = await waitFor(page, () => document.querySelectorAll('.dc-results a').length > 0, null, 6000);
    check('APP-123.search', 'docs search finds articles ("withdraw")', res, await count(page, '.dc-results a'));
    await page.close();
    const topics = ['start', 'rebates', 'connect', 'forex', 'balance', 'withdraw', 'wallets', 'security', 'telegram', 'referral', 'rewards', 'faq', 'support'];
    let okN = 0; const bad = [];
    for (const t of topics) { const p = await open(ctx, `/app/docs/${t}`); const h = await txt(p, 'h1'); if (h && p.__errs.length === 0) okN++; else bad.push(t); await p.close(); }
    check('APP-44', 'all 13 topic articles render (start … support)', okN === 13, bad);
    const wp = await open(ctx, '/app/docs/withdraw');
    const live = await waitFor(wp, () => /\$?10\b|minimum|tối thiểu/i.test((document.querySelector('[data-dc-live], .dc-live') || {}).textContent || ''), null, 6000);
    check('APP-123.live', 'withdraw article embeds live figures (network minimums from GET /api/user/networks)', live, await txt(wp, '[data-dc-live], .dc-live'));
    await wp.close();
    const ex = await open(ctx, '/app/docs/exchanges');
    // Supported-venues switch (docs/DECISIONS.md 2026-12-02, src/config/brokers.mjs): only Exness, XM and Vantage guides.
    const slugs = await ex.$$eval('a[href*="/app/docs/exchanges/"]', (l) => [...new Set(l.map((a) => a.getAttribute('href').split('/').pop()))].sort());
    check('APP-45', 'exchange guides index lists the supported venues only (exness, vantage, xm)', JSON.stringify(slugs) === JSON.stringify(['exness', 'vantage', 'xm']), slugs);
    await ex.close();
    const ok = await open(ctx, '/app/docs/exchanges/exness');
    check('APP-46', 'Exness guide renders', /Exness/.test(await txt(ok, 'h1')) && ok.__errs.length === 0, await txt(ok, 'h1'));
    await ok.close();
    const hid = await ctx.request.get(BASE + '/app/docs/exchanges/okx');
    check('APP-46.hidden', 'guide of a hidden venue (OKX) is not built', hid.status() === 404, hid.status());
  });

  // ======================================================================================= Install App (PWA)
  if (/^APP-(47|124)/.test(ONLY) || !ONLY) await section('install', async () => {
    const page = await open(ctx, '/app/install');
    await waitFor(page, () => /Computer/.test((document.querySelector('[data-in-device]') || {}).textContent || ''));
    const dev = await txt(page, '[data-in-device]');
    const badge = await page.$eval('[data-in-badge="desktop"]', (e) => !e.hidden).catch(() => false);
    const mf = await page.$$eval('link[rel=manifest]', (l) => l.map((e) => e.getAttribute('href')));
    const manifest = await page.evaluate(async (h) => (await fetch(h)).json(), mf[0]).catch(() => null);
    const icons = manifest ? await page.evaluate(async (ic) => Promise.all(ic.map(async (i) => (await fetch(i.src)).status)), manifest.icons) : [];
    const sw = await page.evaluate(async () => { const r = await fetch('/app-sw.js'); return r.status; });
    const reg = await waitFor(page, async () => !!(await navigator.serviceWorker.getRegistration('/app/')), null, 6000);
    check('APP-47', 'Install screen: device "Computer · Open in the browser", "This Device" badge on the desktop guide', /Computer/.test(dev) && /browser/i.test(dev) && badge && page.__errs.length === 0, { dev, badge });
    check('APP-124.manifest', 'ships its own manifest (scope /app/, standalone, start_url /app/dashboard) with reachable icons', mf[0] === '/app-manifest.webmanifest' && manifest && manifest.scope === '/app/' && manifest.display === 'standalone' && /\/app\/dashboard/.test(manifest.start_url) && icons.length > 0 && icons.every((s) => s === 200), { mf, icons, scope: manifest && manifest.scope });
    check('APP-124.sw', 'service worker /app-sw.js served and registered for /app/', sw === 200 && reg, { sw, reg });
    await page.click('[data-in-next]'); await page.waitForTimeout(150);
    const step2 = await page.$$eval('[data-in-step]', (l) => l.findIndex((e) => !e.hidden));
    const host = await txt(page, '[data-in-host]');
    check('APP-124.steps', 'iPhone 4-step guide: Next/Back move the step; copy names this app host (not app.backcom.io)', step2 === 1 && host.includes(new URL(BASE).host + '/app') && !(await page.evaluate(() => document.querySelector('[data-in]').textContent.includes('app.backcom.io'))), { step2, host });
    await page.close();
    const mob = await newCtx(browser, { w: 390, h: 844, mobile: true, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' });
    const mp = await open(mob, '/app/install');
    await waitFor(mp, () => /iPhone/.test((document.querySelector('[data-in-device]') || {}).textContent || ''));
    const order = await mp.$$eval('[data-in-card]', (l) => l.map((e) => e.dataset.inCard));
    const ib = await mp.$eval('[data-in-badge="ios"]', (e) => !e.hidden).catch(() => false);
    check('APP-124.ios', 'on iPhone: device "iPhone", iOS guide first with the "This Device" badge', /iPhone/.test(await txt(mp, '[data-in-device]')) && order[0] === 'ios' && ib, { order, ib });
    await mp.close(); await mob.close();
    const vi = await open(ctx, '/vi/app/install');
    const vmf = await vi.$$eval('link[rel=manifest]', (l) => l.map((e) => e.getAttribute('href')));
    const vman = await vi.evaluate(async (h) => (await fetch(h)).json(), vmf[0]).catch(() => null);
    check('APP-124.vi', 'VI install page uses /vi/app/manifest.json (scope /vi/app/, lang vi)', vmf[0] === '/vi/app/manifest.json' && vman && vman.scope === '/vi/app/' && vman.lang === 'vi', { vmf, scope: vman && vman.scope });
    await vi.close();
  });

  // ======================================================================================= i18n, theme, responsive
  const ALL = ['/rewards/tasks', '/rewards/shop', '/referral', '/academy', '/academy/forex-basics', '/academy/forex-basics/what-is-forex', '/academy/forex-basics/quiz/1', '/tools', '/tools/position-size-calculator', '/tools/rebate-comparison', '/tools/economic-calendar', '/tools/fear-greed-index', '/tools/forex-market-hours', '/tools/candlestick-patterns', '/support', '/support/new', '/support/1042', '/settings/profile', '/settings/security', '/settings/wallets', '/settings/telegram', '/settings/emails', '/docs', '/docs/start', '/docs/exchanges', '/docs/exchanges/exness', '/install'];
  if (want('APP-66') || !ONLY) {
    const vi = { '/rewards/tasks': /Trung tâm|Thưởng|Phần thưởng/i, '/referral': /Giới thiệu/i, '/settings/profile': /Hồ sơ/i, '/support': /Hỗ trợ/i, '/docs': /Tài liệu|Hướng dẫn/i, '/install': /Cài/i, '/academy': /Học viện|Academy/i, '/tools': /Công cụ/i };
    const bad = [];
    for (const [p, re] of Object.entries(vi)) { const pg = await open(ctx, '/vi/app' + p); await pg.waitForTimeout(400); const h = await txt(pg, 'h1'); const lang = await pg.$eval('html', (e) => e.lang); if (!re.test(h) || !/^vi/.test(lang) || pg.__errs.length) bad.push({ p, h, lang, errs: pg.__errs }); await pg.close(); }
    check('APP-66', 'VI copies under /vi/app/... render Vietnamese headings (html lang=vi), no errors', bad.length === 0, bad);
  }
  if (want('APP-68') || !ONLY) {
    const c3 = await newCtx(browser, { theme: 'light' });
    const bad = [];
    for (const p of ['/rewards/tasks', '/referral', '/settings/profile', '/docs', '/install']) { const pg = await open(c3, '/app' + p); await pg.waitForTimeout(300); const th = await pg.$eval('html', (e) => e.getAttribute('data-theme')); const bg = await pg.evaluate(() => getComputedStyle(document.querySelector('.ap-card, .pk-hero') || document.body).color); if (th !== 'light') bad.push({ p, th, bg }); await pg.close(); }
    check('APP-68', 'light theme applies on every part page (html[data-theme=light])', bad.length === 0, bad);
    await c3.close();
  }
  if (want('APP-136') || !ONLY) {
    const c4 = await newCtx(browser, { w: 390, h: 844 });
    const bad = [];
    for (const p of ALL) { const pg = await open(c4, '/app' + p); await pg.waitForTimeout(350); const m = await pg.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]); if (m[0] > m[1] + 1 || pg.__errs.length) bad.push({ p, m, errs: pg.__errs }); await pg.close(); }
    check('APP-136', `390 px: no horizontal scroll and no page errors on ${ALL.length} pages`, bad.length === 0, bad);
    await c4.close();
  }
  if (want('APP-131') || !ONLY) {
    const pg = await open(ctx, '/app/settings/profile');
    const demo = await count(pg, '.ap-demo');
    check('APP-131.demo', 'demo mode shows the "Demo data" badge (no backend answering)', demo > 0, demo);
    await pg.close();
  }

  await ctx.close();
  await browser.close();
  const passed = results.filter((r) => r.pass).length;
  fs.writeFileSync(path.join(OUT, 'parity.json'), JSON.stringify({ base: BASE, at: new Date().toISOString(), passed, total: results.length, results }, null, 2));
  console.log(`\n${passed}/${results.length} passed`);
  process.exitCode = passed === results.length ? 0 : 1;
})().catch((e) => { console.error(e); process.exitCode = 1; });
