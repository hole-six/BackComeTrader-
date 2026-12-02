// Parity suite for the BackComTrader app money flows (builder 3, port 4372): Rebates (crypto/forex lists + details),
// Connect Exchanges / Brokers, Transactions (history + CSV), Withdraw (3 steps + OTP/2FA, demo-simulated) and Exness Turbo.
// Checks the REA ledger obligations (docs/research/rea/app/LEDGER.md APP-10…17, 83…106, 136 for these pages) and every
// test vector in docs/research/rea/app/test-vectors.json that belongs to this part, in DEMO mode (no backend), plus one
// "live" scenario where Playwright plays the backend to prove the pages use real API answers when an API exists.
//
//   MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/app && node scripts/serve.mjs 4372 &
//   node devtools/parity-app-4372.cjs [--base=http://localhost:4372] [--only=APP-10]
// Writes docs/research/app-money/parity.json. Exit code 1 when any check fails.
// App v2 (2026-12-02): obligations of the deleted crypto features (Crypto Rebates list/detail, Connect Exchanges, Binance
// UID, exchange-UID withdrawals) are removed, each with a comment citing docs/DECISIONS.md "Supported brokers". The pure
// crypto helpers stay covered by their vectors (they remain in the code behind the src/config/brokers.mjs switch).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BASE = (process.argv.find((a) => a.startsWith('--base=')) || '--base=http://localhost:4372').slice(7);
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const OUT = path.join(ROOT, 'docs', 'research', 'app-money');
const VEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'research', 'rea', 'app', 'test-vectors.json'), 'utf8')).vectors;
const V = (n) => { const v = VEC.find((x) => x.id === `APP-V${n}`); if (!v) throw new Error(`vector APP-V${n} missing`); return v; };
const results = [];
function check(id, name, pass, detail = '') {
  const d = typeof detail === 'string' ? detail : JSON.stringify(detail);
  results.push({ id, name, pass: !!pass, detail: d });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name}${pass ? '' : '  -> ' + d.slice(0, 600)}`);
}
const want = (...ids) => !ONLY || ids.some((id) => id.startsWith(ONLY) || ONLY.startsWith(id));
const deq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const NOW = '2026-12-01T12:00:00Z';

async function ctxOf(browser, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: o.w || 1440, height: o.h || 900 }, locale: 'en-US', timezoneId: 'Asia/Ho_Chi_Minh', acceptDownloads: true, reducedMotion: 'reduce', colorScheme: o.theme === 'light' ? 'light' : 'dark' });
  await ctx.addInitScript((o) => {
    try {
      if (!sessionStorage.getItem('__init')) {
        sessionStorage.setItem('__init', '1');
        if (!o.keep) localStorage.clear();
        localStorage.setItem('bct_demo_session', '1');
        localStorage.setItem('theme', o.theme || 'dark');
        localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }));
        localStorage.setItem('tg_link_prompt_snooze_until', String(Date.now() + 9e9));
        for (const [k, v] of Object.entries(o.db || {})) localStorage.setItem('bct_demo_' + k, JSON.stringify(v));
      }
      if (o.live) sessionStorage.setItem('bct_mode', 'live');
      window.WebSocket = function () { return { readyState: 3, close() {}, send() {} }; }; window.WebSocket.OPEN = 1;
    } catch (e) { /* storage blocked */ }
  }, o);
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  if (o.mockPatch) for (const [name, fn] of Object.entries(o.mockPatch)) {
    await ctx.route(new RegExp(`/assets/js/app/mock/${name}\\.json`), async (r) => { const res = await r.fetch(); const j = fn(await res.json()); await r.fulfill({ response: res, body: JSON.stringify(j), headers: { ...res.headers(), 'content-type': 'application/json' } }); });
  }
  return ctx;
}
const url = (p, demo = true) => BASE + p + (demo ? (p.includes('?') ? '&' : '?') + 'demo=1' : '');
async function open(ctx, p, o = {}) {
  const page = await ctx.newPage();
  page.__errs = [];
  page.on('pageerror', (e) => page.__errs.push(e.message));
  if (o.clock !== false) await page.clock.install({ time: new Date(o.now || NOW) });
  await page.goto(url(p, o.demo !== false), { waitUntil: 'domcontentloaded' });
  if (o.ready !== false) await page.waitForFunction(() => { const b = document.querySelector('[data-m-body]'); return b && !b.querySelector('.m-sk') && b.textContent.trim().length > 40; }, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(o.wait ?? 500);
  return page;
}
const txt = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, sel);
const apiLog = (page) => page.evaluate(() => (window.__bctApiLog || []).map((e) => `${e.method} ${e.url}`));
const hasCall = (log, m, re) => log.some((l) => l.startsWith(m + ' ') && re.test(l.slice(m.length + 1)));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();

  // ------------------------------------------------------------------------------------------ pure vectors (in page)
  if (want('APP-V')) {
    const ctx = await ctxOf(browser);
    const page = await open(ctx, '/app/rebates/withdraw');
    const r = await page.evaluate(async (NOW) => {
      const R = await import('/assets/js/app/rebates.js'); const W = await import('/assets/js/app/withdraw.js'); const H = await import('/assets/js/app/history.js');
      const A = await import('/assets/js/app/accounts.js'); const T = await import('/assets/js/app/turbo.js'); const now = Date.parse(NOW);
      const tx = H.txNormalize;
      const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
      return {
        CZ: [[0], [1234.5], ['512.4'], [-3.456], ['abc'], [1000000], [1234.567, 0]].map((a) => R.CZ(...a)),
        vol: [999, 1500, 2570000, 3200000000].map(R.volumeShort),
        st: ['approved', 'Connected', 'active', 'pending', 'rejected', 'disabled', null].map(R.statusGroup),
        wd: [['', 100, 10, 2.5], ['0', 100, 10, 2.5], ['150', 100, 10, 2.5], ['5', 100, 10, 2.5], ['10', 100, 10, 2.5], ['10', 100, 10, 0], ['3', 100, 1, 5], ['5', 100, 1, 5], ['6', 100, 1, 5], ['5', 0, 10, 2.5]].map(([amount, available, minAmount, fee]) => W.withdrawCheck({ amount, available, chain: { minAmount, fee } })),
        rcv: [[10, 2.5], [2, 2.5], [100, 0]].map(([a, f]) => W.withdrawReceive(a, f)),
        chip: [[512.4, 25], [512.4, 50], [512.4, 75], [33.333, 100], [0, 50]].map(([a, p]) => W.withdrawChip(a, p)),
        short: ['TQ5abcdefghijklmnopqrstuvwx1234', 'short-addr'].map(W.shortAddr),
        otp: ['123456', '12345', '12a456'].map(W.otpOk),
        tfa: [['123456', false], ['ABCDE12345', true], ['ABCDE1234', true], ['123456', true]].map(([c, r2]) => W.twoFaOk(c, r2)),
        san: W.sanitizeRecovery('ab-cd ef12-3456-xyz'),
        mmss: [300, 61, 9].map(W.mmss),
        norm: [
          { id: 1, type: 'Cashback', amount: '-12.3', status: 'completed', note: 'Rebate 2026-11-01 ~ 2026-11-07' },
          { id: 2, transaction_id: 'W-2', type: 'withdraw', amount: '100', status: 'processing', detail: '{"network":"tron","address":"TADDR"}' },
          { id: 3, type: 'referral', amount: '10', status: 'approved' },
          { id: 4, type: 'mystery', amount: 'x', status: 'rejected', detail: '{"reason":"Duplicate"}' },
        ].map((raw) => pick(tx(raw), ['code', 'kind', 'amount', 'outgoing', 'status', 'period', 'network', 'address', 'reason'])),
        grp: ['cashback', 'withdraw', 'referral_reward', 'bonus', 'other'].map(H.txGroup),
        net: ['tron', 'BSC', 'eth', 'internal_transfer_okx', 'gateio_internal_transfer', 'polygon', null].map(H.networkLabel),
        per: [['2026-11-01', '2026-11-07', 'en'], ['2026-11-01', '2026-11-07', 'vi'], ['2025-12-29', '2026-01-04', 'en']].map(([f, t2, l]) => H.periodParts(f, t2, l)),
        csvH: H.CSV_HEADER,
        csvR: H.csvRow({ createdAt: '2026-11-29T12:00:00.000Z', code: 'W-2', kind: 'withdraw', status: 'pending', amount: 100, outgoing: true, source: null, uid: null, period: null, network: 'tron', address: 'T"X', txid: null }),
        csvF: H.csvFilename(new Date(now)),
        day: H.dayNet([{ amount: 42.1, outgoing: false, status: 'completed' }, { amount: 100, outgoing: true, status: 'pending' }, { amount: 18.75, outgoing: false, status: 'rejected' }]),
        range: ['all', 'last7', 'last30', 'last90', 'year'].map((k) => new Date(H.rangeStart(k, now)).toISOString()),
        crow: pick(R.cryptoRow({ id: 1, total_exchange_cashback_amount: '300.00', total_backcom_cashback_amount: '120.00', exchange: { auto_rate: 40, manual_rate: 10 }, pending: { auto_paid: true, rebate: 5 } }), ['exchangeCashback', 'backcomCashback', 'earned', 'rate']),
        psort: [null, { autoPaid: true, rebate: 3 }, { autoPaid: false, rebate: 4.2, volume: 1 }, { autoPaid: false, rebate: null, volume: 2500000 }].map((p) => R.cryptoPendingSort({ pending: p })),
        fx: [{ rebate_earned: 92.4 }, { rebate_earned: 92.4, pending: { included: true, amount: 12.4 } }, { rebate_earned: 5, pending: { included: true, amount: 9 } }].map(R.forexEarned),
        ib: ['1234', '123', '123456789012', '1234567890123', '12ab'].map(A.ibDigits),
        bn: ['123456789', 'abc', '12 34'].map(A.binanceUid),
        em: ['a@b.co', 'a b@c.de', 'x@y.c', 'x<@y.com'].map((e) => A.EMAIL_CONNECT.test(e)),
        days: T.turboDaysLeft('2026-12-31T16:59:59.000Z', now),
        ts: [T.turboTs('2026-12-01T17:30:05Z', 'en'), T.turboTs('2026-12-01T17:30:05Z', 'vi')],
        tier: [30, 60, 61, 300, 301].map((s) => T.turboTier(s, [{ maxSeconds: 60, pct: 5 }, { maxSeconds: 120, pct: 4 }, { maxSeconds: 180, pct: 3 }, { maxSeconds: 240, pct: 2 }, { maxSeconds: 300, pct: 1 }])),
        mocks: { wd: await (await fetch('/assets/js/app/mock/withdraw.json')).json(), turbo: await (await fetch('/assets/js/app/mock/turbo.json')).json() },
      };
    }, NOW);
    const E = (ns) => ns.map((n) => V(n).expected);
    check('APP-V1..7', 'money CZ(x,d)', deq(r.CZ, E([1, 2, 3, 4, 5, 6, 7])), r.CZ);
    check('APP-V14..17', 'crypto card volume h(x)', deq(r.vol, E([14, 15, 16, 17])), r.vol);
    check('APP-V36..42', 'status group fb(status)', deq(r.st, E([36, 37, 38, 39, 40, 41, 42])), r.st);
    check('APP-V80..89', 'withdraw amount validation order', deq(r.wd, E([80, 81, 82, 83, 84, 85, 86, 87, 88, 89])), r.wd);
    check('APP-V90..92', 'you receive = max(0, amount - fee)', deq(r.rcv, E([90, 91, 92])), r.rcv);
    check('APP-V93..97', 'quick chip floor(100*x)/100', deq(r.chip, E([93, 94, 95, 96, 97])), r.chip);
    check('APP-V98..99', 'address shorten >18 chars', deq(r.short, E([98, 99])), r.short);
    check('APP-V100..102', 'email OTP 6 digits', deq(r.otp, E([100, 101, 102])), r.otp);
    check('APP-V103..106', '2FA code or recovery code', deq(r.tfa, E([103, 104, 105, 106])), r.tfa);
    check('APP-V107', 'recovery input sanitiser', r.san === V(107).expected, r.san);
    check('APP-V108..110', 'OTP countdown m:ss', deq(r.mmss, E([108, 109, 110])), r.mmss);
    check('APP-V149..152', 'transaction normaliser Um(raw)', deq(r.norm, E([149, 150, 151, 152])), r.norm);
    check('APP-V153..157', 'kind group JC(kind)', deq(r.grp, E([153, 154, 155, 156, 157])), r.grp);
    check('APP-V158..164', 'network label w(network)', deq(r.net, E([158, 159, 160, 161, 162, 163, 164])), r.net);
    check('APP-V165..167', 'period label from/to EN/VI', deq(r.per, E([165, 166, 167])), r.per);
    check('APP-V168', 'CSV header', r.csvH === V(168).expected, r.csvH);
    check('APP-V169', 'CSV row (signed amount, quoted, "" escaping)', r.csvR === V(169).expected, r.csvR);
    check('APP-99.name', 'CSV filename <brand>-transactions-YYYY-MM-DD.csv (BackComTrader brand)', r.csvF === 'backcomtrader-transactions-2026-12-01.csv', r.csvF);
    check('APP-V170', 'day group net (rejected excluded, withdraw negative)', Math.abs(r.day - V(170).expected) < 1e-9, r.day);
    check('APP-V171..175', 'range filter start', deq(r.range, E([171, 172, 173, 174, 175])), r.range);
    check('APP-V176', 'crypto row money (auto-paid pending to exchange side)', deq(r.crow, V(176).expected), r.crow);
    check('APP-V177..180', 'crypto pending sort key', deq(r.psort, E([177, 178, 179, 180])), r.psort);
    check('APP-V181..183', 'forex displayed earned', r.fx.every((x, i) => Math.abs(x - E([181, 182, 183])[i]) < 1e-9), r.fx);
    check('APP-V214..218', 'IB uid/account /^\\d{4,12}$/', deq(r.ib, E([214, 215, 216, 217, 218])), r.ib);
    check('APP-V219..221', 'Binance UID /^\\d+$/', deq(r.bn, E([219, 220, 221])), r.bn);
    check('APP-V222..225', 'forex email rule', deq(r.em, E([222, 223, 224, 225])), r.em);
    check('APP-V231', 'turbo days left', r.days === V(231).expected, r.days);
    check('APP-V232..233', 'turbo trade timestamp ICT EN/VI', deq(r.ts, E([232, 233])), r.ts);
    check('APP-V234..238', 'turbo holding-time tier %', deq(r.tier, E([234, 235, 236, 237, 238])), r.tier);
    // live observations reproduced by the demo data
    // docs/DECISIONS.md "Supported brokers" (owner 2026-12-02): only Exness, XM and Vantage; every crypto exchange is hidden.
    // Payout networks = USDT on-chain networks the backend supports (server/lib/settings.mjs: TRON TRC20, BSC BEP20); the
    // exchange-UID transfers and the source-only Aptos/Solana chains of vector APP-V266 are gone.
    const nets = r.mocks.wd.networks; const exp266 = V(266).expected; const line = (n) => `${n.name} fee ${n.fee} min ${n.min_amount}`;
    check('APP-V266', 'networks (mock = backend GET /api/user/networks: TRC20 + BEP20 names, fees, minimums; no exchange UID)', deq(Object.keys(nets), ['tron', 'bsc']) && line(nets.tron) === exp266.tron && line(nets.bsc) === exp266.bsc, nets);
    const P = r.mocks.turbo.program; const exp270 = V(270).expected;
    check('APP-V270', 'Exness Turbo program config (mock = live)', deq({ start: P.start, end: P.end, tiers: P.tiers, min_payout: P.min_payout, pay_by_day: P.pay_by_day }, exp270), P);
    check('APP-V.errors', 'no page errors on vector page', page.__errs.length === 0, page.__errs);
    await ctx.close();
  }

  // ------------------------------------------------------------------------------------------ Crypto Rebates (APP-10, 11, 83..87, V264)
  // docs/DECISIONS.md "Supported brokers" (owner 2026-12-02): only Exness, XM and Vantage; every crypto exchange is hidden.
  // The Crypto Rebates list, its detail page and their KPIs/filters/reconnect obligations are removed: /app/rebates/crypto
  // and /app/rebates/crypto/detail are kept only as redirects to the broker rebates list, so old links keep working.
  if (want('APP-10', 'APP-11')) {
    const ctx = await ctxOf(browser);
    const got = {};
    for (const p of ['/app/rebates/crypto', '/app/rebates/crypto/detail?id=11', '/vi/app/rebates/crypto']) { const pg = await open(ctx, p, { ready: false, wait: 1200 }); got[p] = new URL(pg.url()).pathname; await pg.close(); }
    check('APP-10', 'crypto rebates entry points redirect to the broker (forex) rebates list', got['/app/rebates/crypto'] === '/app/rebates/forex' && got['/app/rebates/crypto/detail?id=11'] === '/app/rebates/forex' && got['/vi/app/rebates/crypto'] === '/vi/app/rebates/forex', got);
    await ctx.close();
  }

  // ------------------------------------------------------------------------------------------ Forex Rebates (APP-13, 14, 88..90)
  if (want('APP-13', 'APP-14', 'APP-88', 'APP-89', 'APP-90')) {
    const ctx = await ctxOf(browser);
    let page = await open(ctx, '/app/rebates/forex');
    const log = await apiLog(page);
    const f = await page.evaluate(() => { const T = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : null); return { title: document.title, h1: T(document.querySelector('h1')), sub: T(document.querySelector('.m-sub')), cta: T(document.querySelector('.m-head .m-btn')), tabs: [...document.querySelectorAll('[data-tabs] .m-tab')].map(T), text: document.querySelector('[data-m-body]').innerText }; });
    check('APP-13', 'Forex Rebates: title, H1, subtitle, Connect Brokers, GET /api/user/user-forex-exchanges', /^Forex Rebates/.test(f.title) && f.h1 === 'Forex Rebates' && f.sub === 'Connect your MT4/MT5 accounts and track your forex rebates' && /Connect Brokers/.test(f.cta || '') && hasCall(log, 'GET', /^\/api\/user\/user-forex-exchanges$/), f);
    check('APP-88', 'status tabs + lots + account label', f.tabs.length === 4 && /lots|Lots/.test(f.text) && /Mt[45] Account|MT[45]/i.test(f.text), f.tabs);
    await page.close();
    {
      // a broker connection that still needs its email verified (demo store row, like a fresh Vantage link)
      const cv = await ctxOf(browser, { db: { money_fx: [{ id: 901, status: 'pending', email_verification_required: true, rebate_earned: 0, trading_lots: 0, connection_data: { email: 'demo.trader@example.com' }, exchange: { id: 23, name: 'Vantage', logo: '/assets/img/home/brokers/sq/vantage.webp' } }] } });
      const pv = await open(cv, '/app/rebates/forex');
      const vb = await pv.$('[data-verify]');
      if (vb) { await vb.click(); await pv.waitForTimeout(300); }
      const otp = await pv.evaluate(() => { const m = document.querySelector('.m-modal'); if (!m) return null; const ins = [...m.querySelectorAll('input')]; return { n: ins.length, ml: ins.map((i) => i.maxLength), text: m.innerText.slice(0, 240) }; });
      let verified = null;
      if (otp) { await pv.locator('.m-modal input').first().click(); await pv.keyboard.type('123456'); await pv.waitForTimeout(1200); verified = await pv.evaluate(() => ({ modal: !!document.querySelector('.m-modal'), posts: (window.__bctApiLog || []).filter((e) => e.method === 'POST').map((e) => e.url) })); }
      check('APP-89', 'forex email verification: 6-digit code, auto-submit at 6 -> POST verify-email, resend', !!otp && (otp.n === 6 || otp.ml.includes(6)) && /resend/i.test(otp.text) && !!verified && verified.posts.some((u) => /\/user-forex-exchanges\/901\/verify-email$/.test(u)) && !verified.modal, { otp, verified });
      await cv.close();
    }
    page = await open(ctx, '/app/rebates/forex?connect=1', { ready: false, wait: 1500 });
    check('APP-88.connect', '?connect -> /app/rebates/connect?type=forex', /\/app\/rebates\/connect\?type=forex/.test(page.url()), page.url());
    await page.close();
    page = await open(ctx, '/app/rebates/forex/detail?id=1', { wait: 900 });
    const nf = await page.evaluate(() => ({ h1: document.querySelector('h1')?.textContent.replace(/\s+/g, ' ').trim(), text: document.querySelector('[data-m-body]').innerText }));
    check('APP-14/90', 'missing forex account -> "… · Rebates" + "Connection not found."', /Rebates/.test(nf.h1 || '') && /Connection not found\./.test(nf.text), nf.h1);
    await page.close();
    page = await open(ctx, '/app/rebates/forex/detail?id=7', { wait: 900 });
    const ok = await page.evaluate(() => ({ h1: document.querySelector('h1')?.textContent.replace(/\s+/g, ' ').trim(), log: (window.__bctApiLog || []).map((e) => e.url) }));
    check('APP-90', 'forex detail loads GET /api/user/user-forex-exchanges/7 (+ rebates)', /Rebates/.test(ok.h1 || '') && ok.log.some((u) => /\/api\/user\/user-forex-exchanges\/7/.test(u)), ok);
    await ctx.close();
  }

  // ------------------------------------------------------------------------------------------ Connect (APP-12, 91..94)
  // docs/DECISIONS.md "Supported brokers" (owner 2026-12-02): only Exness, XM and Vantage; every crypto exchange is hidden.
  // Connect = the 3 brokers only: no Crypto tab, no Binance UID / crypto UID submit (APP-91.order, APP-93.uid, APP-93.submit
  // removed). Exness shows the owner's partner link + code bc1000 and the change-partner steps ("Exness partner codes").
  if (want('APP-12', 'APP-91', 'APP-92', 'APP-93', 'APP-94')) {
    const ctx = await ctxOf(browser);
    let page = await open(ctx, '/app/rebates/connect?type=crypto', { wait: 800 });
    const log = await apiLog(page);
    const c = await page.evaluate(() => { const T = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : null); return { url: location.search, title: document.title, h1: T(document.querySelector('h1')), kinds: [...document.querySelectorAll('[data-kind]')].filter((b) => b.offsetParent !== null).map(T), list: [...document.querySelectorAll('.m-exitem .m-exitem__name')].map(T) }; });
    check('APP-12', 'Connect: forex title/H1 (?type=crypto falls back to forex), GETs exchanges + guides + broker accounts, no crypto list', /^Connect a Forex Broker/.test(c.title) && c.h1 === 'Connect a Forex Broker' && /type=forex/.test(c.url) && ['/api/exchanges', '/api/public/exchange-guides', '/api/user/user-forex-exchanges'].every((p) => log.some((l) => l.includes(p))) && !log.some((l) => /user-exchanges(\?|$)/.test(l)), { c, log });
    check('APP-91', 'picker lists only Exness, XM, Vantage (no Crypto tab)', deq(c.list, ['Exness', 'XM', 'Vantage']) && c.kinds.length === 0, c);
    await page.close();
    // Exness guide panel: owner link + code, change-partner steps for an existing account
    page = await open(ctx, '/app/rebates/connect?type=forex&exchange=exness', { wait: 900 });
    await page.click('[data-fxadd]').catch(() => {}); await page.waitForTimeout(300);
    const g1 = await page.evaluate(() => ({ text: document.querySelector('[data-m-body]').innerText, reg: [...document.querySelectorAll('.m-regrow a')].map((a) => a.getAttribute('href')), code: (document.querySelector('[data-copycode]') || {}).dataset?.copycode }));
    await page.click('[data-have="existing"]').catch(() => {}); await page.waitForTimeout(300);
    const g2 = await page.evaluate(() => (document.querySelector('.ap-xguide') || {}).innerText || '');
    check('APP-92', 'Exness panel: register link one.toexness.com/a/bc1000, partner code bc1000, change-partner steps with the link', deq(g1.reg, ['https://one.toexness.com/a/bc1000']) && g1.code === 'bc1000' && /one\.toexness\.com\/a\/bc1000/.test(g2) && /bc1000/.test(g2) && /(Change partner|change partner)/i.test(g2), { g1: { reg: g1.reg, code: g1.code }, g2 });
    await page.close();
    // XM / Vantage: pending-owner partner links (official sites) with the note
    page = await open(ctx, '/app/rebates/connect?type=forex&exchange=vantage', { wait: 900 });
    await page.click('[data-fxadd]').catch(() => {}); await page.waitForTimeout(300);
    const v = await page.evaluate(() => ({ reg: [...document.querySelectorAll('.m-regrow a')].map((a) => a.getAttribute('href')), note: !!document.querySelector('.ap-pending-note') }));
    check('APP-92.pending', 'Vantage: official site link (partner link pending owner, docs/PARTNER-CODES.md) + pending note', deq(v.reg, ['https://www.vantagemarkets.com/']) && v.note, v);
    await page.close();
    // Forex IB flow (XM: account number + email), like a user typing
    page = await open(ctx, '/app/rebates/connect?type=forex&exchange=xm', { wait: 900 });
    await page.click('[data-fxadd]').catch(() => {}); await page.waitForTimeout(300);
    const hasIb = await page.$('[data-ibform]');
    let ib = null;
    if (hasIb) {
      const typeIn = async (n, v) => { await page.click(`[data-ibform] [name="${n}"]`); await page.keyboard.press('Control+A'); await page.keyboard.press('Backspace'); if (v) await page.keyboard.type(v, { delay: 5 }); await page.waitForTimeout(80); };
      const val = (n) => page.$eval(`[data-ibform] [name="${n}"]`, (i) => i.value);
      const dis = () => page.$eval('[data-ibform] button[type=submit]', (b) => b.disabled);
      const errOf = () => page.evaluate(() => { const f = document.querySelector('[data-ibform]'); return f ? ([...f.querySelectorAll('[role=alert]')].find((x) => !x.hidden && x.textContent.trim())?.textContent.trim() || '') : ''; });
      ib = {};
      await typeIn('account', 'ab12'); ib.strip = await val('account'); ib.ml = await page.$eval('[data-ibform] [name="account"]', (i) => i.maxLength);
      await typeIn('email', 'x@y.c'); ib.dis2 = await dis();
      await typeIn('account', '123456'); ib.dis6 = await dis();
      await page.$eval('[data-ibform] button[type=submit]', (b) => b.click()); await page.waitForTimeout(300); ib.emailErr = await errOf();
      await typeIn('email', ''); ib.disBlank = await dis();
      await typeIn('email', 'demo.trader@example.com');
      await page.$eval('[data-ibform] button[type=submit]', (b) => b.click()); await page.waitForTimeout(1200);
      ib.post = await page.evaluate(() => (window.__bctApiLog || []).filter((e) => e.method === 'POST').map((e) => e.url));
      ib.msgs = await page.evaluate(async () => { const A = await import('/assets/js/app/accounts.js'); const cfg = { field: 'wallet_id' }; return [A.validateIb(cfg, 'Wallet ID', '123', '123456', 'a@b.co', 'HFM'), A.validateIb(cfg, 'Wallet ID', '12345', '12', 'a@b.co', 'HFM'), A.validateIb(cfg, 'Wallet ID', '12345', '123456', ' ', 'HFM'), A.validateIb(cfg, 'Wallet ID', '12345', '123456', 'x@y.c', 'HFM'), A.validateIb({ byAccount: true }, '', '', '123456', 'a@b.co', 'XM')]; });
    }
    const m = ib && ib.msgs;
    check('APP-93.ib', 'IB flow (XM): digits only, max 12, submit disabled until 4+ digits and an email, bad email message, POST on valid; validateIb field/message order', !!ib && ib.strip === '12' && ib.ml === 12 && ib.dis2 && !ib.dis6 && !!ib.emailErr && ib.disBlank && ib.post.some((u) => /\/api\/user\/user-forex-exchanges$/.test(u)) && deq(m.map((x) => x && x.field), ['uid', 'account', 'email', 'email', null]) && new Set(m.slice(0, 4).map((x) => x.message)).size === 4 && m[3].message === ib.emailErr, ib);
    const src = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'app', 'accounts.js'), 'utf8');
    check('APP-94', 'Vantage email check polling: every 10 s up to 360 s, found/not_found/left_ib/unavailable', /vantage-check/.test(src) && /1e4|10000|10_000/.test(src) && /36e4|360000|360/.test(src) && ['not_found', 'left_ib', 'fx_broker_unavailable'].every((k) => src.includes(k)), 'static');
    check('APP-12.errors', 'no page errors', page.__errs.length === 0, page.__errs);
    await ctx.close();
  }

  // ------------------------------------------------------------------------------------------ Transactions (APP-15, 95..100)
  if (want('APP-15', 'APP-95', 'APP-96', 'APP-97', 'APP-98', 'APP-99', 'APP-100')) {
    const ctx = await ctxOf(browser);
    const page = await open(ctx, '/app/rebates/transactions', { wait: 1500 });
    const log = await apiLog(page);
    const h = await page.evaluate(() => { const T = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : null); return { title: document.title, h1: T(document.querySelector('h1')), count: T(document.querySelector('.m-count')), sub: T(document.querySelector('.m-sub')), tabs: [...document.querySelectorAll('[data-tabs] .m-tab')].map(T), days: [...document.querySelectorAll('.m-txday__h h2')].map(T), nets: [...document.querySelectorAll('.m-txday__h > span')].map(T), rows: document.querySelectorAll('.m-txrow').length, exp: !!document.querySelector('[data-export]'), wd: [...document.querySelectorAll('.m-head a, .m-head button')].map(T).join('|'), selects: document.querySelectorAll('[data-m-body] select').length }; });
    check('APP-15', 'Transactions: title, H1, GET /api/user/transactions/summary', /^Transaction History/.test(h.title) && h.h1 === 'Transaction History' && hasCall(log, 'GET', /^\/api\/user\/transactions\/summary/), { title: h.title, log });
    check('APP-95', 'loads all pages with per_page=200', hasCall(log, 'GET', /transactions\/summary\?.*page=1.*per_page=200|per_page=200.*page=1/), log.filter((l) => /summary/.test(l)));
    check('APP-100', 'header count + subtitle + Export CSV + Withdraw', h.count === String(h.rows) && h.rows === 21 && /Every rebate, reward and withdrawal/.test(h.sub || '') && h.exp && /Withdraw/.test(h.wd), h);
    check('APP-97.tabs', 'kind tabs with counts (All, Rebates, Withdrawals, Rewards), status/source/range selects', h.tabs.length === 4 && /^All/.test(h.tabs[0]) && h.selects >= 3, h.tabs);
    check('APP-97.days', 'day groups Today/Yesterday/weekday + day net', h.days.length > 3 && (h.days[0] === 'Today' || h.days[0] === 'Yesterday') && /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), [A-Z][a-z]{2} \d\d$/.test(h.days[1]) && h.nets.length === h.days.length && h.nets.every((x) => /^Net[+−]\$\d/.test(x.replace(/\s/g, ''))), { days: h.days.slice(0, 5), nets: h.nets.slice(0, 5) });
    await page.click('[data-tabs] [data-tab="withdraw"]'); await page.waitForTimeout(200);
    const wdRows = await page.$$eval('.m-txrow', (l) => l.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
    await page.click('[data-tabs] [data-tab="all"]'); await page.waitForTimeout(150);
    await page.fill('input[name="q"]', '300.00'); await page.waitForTimeout(300);
    const s1 = await page.$$eval('.m-txrow', (l) => l.length);
    await page.fill('input[name="q"]', 'no-such-transaction'); await page.waitForTimeout(300);
    const reset = !!(await page.$('[data-clearall]'));
    await page.click('[data-clearall]').catch(() => {}); await page.waitForTimeout(200);
    const s2 = await page.$$eval('.m-txrow', (l) => l.length);
    check('APP-97.filter', 'Withdrawals tab shows only "−$" rows; search over amount; no results -> Clear filters resets', wdRows.length === 2 && wdRows.every((x) => /−\$/.test(x)) && s1 === 1 && reset && s2 === 21, { wd: wdRows.length, s1, reset, s2 });
    await page.click('.m-txrow'); await page.waitForTimeout(300);
    const modal = await page.evaluate(() => document.querySelector('.m-modal')?.innerText || null);
    check('APP-98', 'row opens detail modal (amount, status, fields)', !!modal && /\$/.test(modal), (modal || '').slice(0, 160));
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.click('[data-export]')]);
    let csv = null; let fname = null;
    if (dl) { fname = dl.suggestedFilename(); const p = await dl.path(); csv = fs.readFileSync(p, 'utf8'); }
    check('APP-99', 'Export CSV: BOM + header + 21 quoted rows, filename backcomtrader-transactions-2026-12-01.csv', !!csv && csv.charCodeAt(0) === 0xfeff && csv.slice(1).split(/\r?\n/)[0] === V(168).expected && csv.trim().split(/\r?\n/).length === 22 && fname === 'backcomtrader-transactions-2026-12-01.csv', { fname, head: csv && csv.slice(0, 120) });
    check('APP-15.errors', 'no page errors', page.__errs.length === 0, page.__errs);
    await ctx.close();
    // error state (APP-100): summary 500 in live mode -> loading_error toast/empty list
    const c2 = await ctxOf(browser, { live: true });
    await c2.route(/\/api\/user\/transactions\/summary/, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Server Error' }) }));
    await c2.route(/\/api\/(?!user\/transactions)/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: 'ok', data: r.request().url().includes('/profile') ? { id: 1, name: 'Live', email: 'live@example.com', email_verified_at: '2026-01-01' } : [] }) }));
    const p2 = await open(c2, '/app/rebates/transactions', { demo: false, wait: 1800, ready: false });
    const err = await p2.evaluate(() => document.body.innerText);
    check('APP-100.error', 'live 500 -> error toast / message, no demo fallback', /error|could not|failed|Unable/i.test(err) && !/TX-DEMO|DEMO-OKX/.test(err), err.slice(0, 200));
    await c2.close();
  }

  // ------------------------------------------------------------------------------------------ Withdraw (APP-16, 101..104, V267)
  if (want('APP-16', 'APP-101', 'APP-102', 'APP-103', 'APP-104', 'APP-V267')) {
    const ctx = await ctxOf(browser);
    const page = await open(ctx, '/app/rebates/withdraw', { wait: 1200 });
    const log = await apiLog(page);
    const w = await page.evaluate(() => { const T = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : null); return { title: document.title, h1: T(document.querySelector('h1')), groups: [...document.querySelectorAll('.m-wgroup')].map(T), chains: [...document.querySelectorAll('[data-chain]')].map((b) => T(b)), text: document.querySelector('[data-m-body]').innerText }; });
    check('APP-16', 'Withdraw: title, H1, GET summary(type=withdraw, per_page=5) + networks + whitelist', /^Withdraw/.test(w.title) && w.h1 === 'Withdraw' && hasCall(log, 'GET', /transactions\/summary\?.*type=withdraw/) && hasCall(log, 'GET', /^\/api\/user\/networks/) && hasCall(log, 'GET', /^\/api\/user\/whitelist-addresses/), { title: w.title, log });
    // docs/DECISIONS.md "Supported brokers" (owner 2026-12-02): only Exness, XM and Vantage; every crypto exchange is hidden. Exchange-UID transfers are hidden; USDT
    // to the user's own wallet stays (TRC20 + BEP20, the networks the backend supports).
    check('APP-102.groups', 'one BLOCKCHAIN group (TRC20, BEP20), "Fee $x · Min $y"; no exchange-UID group', w.groups.length === 1 && /blockchain/i.test(w.groups[0]) && w.chains.length === 2 && /Fee \$2\.5 · Min \$10/.test(w.chains[0]) && /Fee \$1 · Min \$10/.test(w.chains[1]) && !/UID/.test(w.text), w.chains);
    // chips
    await page.click('[data-pct="25"]'); await page.waitForTimeout(150);
    const c25 = await page.inputValue('#withdraw-amount');
    await page.click('[data-max]').catch(() => page.click('[data-pct="100"]')); await page.waitForTimeout(150);
    const cmax = await page.inputValue('#withdraw-amount');
    check('APP-102.chips', 'chips 25% / MAX -> floor(100·x)/100 of $512.40', c25 === '128.1' && cmax === '512.4', { c25, cmax });
    // validation (onTouched)
    const amtErr = async (v) => { await page.fill('#withdraw-amount', v); await page.locator('#withdraw-amount').blur(); await page.waitForTimeout(150); return txt(page, '#amount-err'); };
    await page.click('[data-chain="tron"]'); await page.waitForTimeout(250);
    const e5 = await amtErr('5'); const eMax = await amtErr('9999'); const eOk = await amtErr('20');
    check('APP-103', 'amount < network min -> "Minimum … $10"; > available -> max error; 20 ok', /10/.test(e5 || '') && !!eMax && eMax !== e5 && !eOk, { e5, eMax, eOk });
    const sum = await page.evaluate(() => document.querySelector('.m-wsum')?.innerText || '');
    check('APP-102.summary', 'TRON auto-selects its only wallet; you receive = 20 − 2.5 = $17.50', /17\.50/.test(sum) && /TRON|TRC20/.test(sum), sum.slice(0, 200));
    // submit -> OTP modal -> verify (demo-simulated)
    await page.click('#withdraw-form button[type=submit], [data-m-body] button[type=submit]'); await page.waitForTimeout(800);
    const m = await page.evaluate(() => { const x = document.querySelector('.m-modal'); return x ? { text: x.innerText, cd: x.querySelector('[data-countdown]')?.textContent.trim() } : null; });
    check('APP-104.modal', 'submit -> POST /api/user/transactions -> OTP modal with confirm line and 5:00 countdown', !!m && /5:00|4:59/.test(m.cd || '') && /20/.test(m.text), m && { cd: m.cd, t: m.text.slice(0, 160) });
    await page.locator('.m-modal #withdraw-otp, .m-modal [data-otp] input').first().click().catch(() => {});
    await page.keyboard.type('12345'); await page.waitForTimeout(200);
    const pre = await page.evaluate(() => (window.__bctApiLog || []).filter((e) => /verify-otp/.test(e.url)).length);
    await page.keyboard.type('6'); await page.waitForTimeout(1200);
    const after = await page.evaluate(() => ({ n: (window.__bctApiLog || []).filter((e) => /verify-otp/.test(e.url)).length, modal: !!document.querySelector('.m-modal'), text: document.querySelector('[data-m-body]').innerText }));
    check('APP-104.verify', 'OTP auto-submits at 6 digits -> POST verify-otp (demo) -> pending withdrawal blocks the form', pre === 0 && after.n === 1 && /pending/i.test(after.text), { pre, n: after.n, modal: after.modal });
    check('APP-16.errors', 'no page errors', page.__errs.length === 0, page.__errs);
    await ctx.close();
    // below minimum banner: available 0
    const c2 = await ctxOf(browser, { mockPatch: { history: (j) => { j.summary.balance.current = '0.00'; return j; } } });
    const p2 = await open(c2, '/app/rebates/withdraw', { wait: 1200 });
    const t2 = await p2.evaluate(() => document.querySelector('[data-m-body]').innerText);
    const chipsDis = await p2.$$eval('[data-pct]', (l) => l.length === 4 && l.every((b) => b.disabled));
    check('APP-V267', 'available $0 -> "Your balance is below the $10 minimum withdrawal." + chips disabled', t2.includes(V(267).expected) && chipsDis, { chipsDis });
    await c2.close();
  }

  // ------------------------------------------------------------------------------------------ Exness Turbo (APP-17, 105, 106)
  if (want('APP-17', 'APP-105', 'APP-106')) {
    const ctx = await ctxOf(browser);
    let page = await open(ctx, '/app/exness-turbo', { wait: 900 });
    const log = await apiLog(page);
    const t = await page.evaluate(() => { const T = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : null); return { title: document.title, h1: T(document.querySelector('h1')), hero: T(document.querySelector('.m-thero')), tiers: [...document.querySelectorAll('.m-ttiers li')].map(T), bars: [...document.querySelectorAll('.m-ttiers__bar > span')].map((s) => s.style.width), days: document.querySelectorAll('.m-tdays > span').length, ts: [...document.querySelectorAll('.m-dtable tbody td:first-child')].map(T).slice(0, 3), periods: [...document.querySelectorAll('.m-tperiods button')].map(T) }; });
    check('APP-17', 'Exness Turbo: title, H1, GET /api/user/exness-turbo', /^Exness Turbo/.test(t.title) && t.h1 === 'Exness Turbo' && hasCall(log, 'GET', /^\/api\/user\/exness-turbo/), { title: t.title, h1: t.h1, log });
    check('APP-106.hero', 'running period hero: estimated reward, days left 31 (period ends 31 Dec ICT), pay-by 10 Jan', /Estimated reward, December 2026/.test(t.hero || '') && /31 days/.test(t.hero || '') && /Jan 10, 2027/.test(t.hero || ''), t.hero);
    check('APP-106.tiers', 'by-tier rows ≤1:00 +5% … ≤5:00 +1%, widths max(share, trades?2:0)%', t.tiers.length === 5 && /1:00.*\+5%/.test(t.tiers[0]) && /5:00.*\+1%/.test(t.tiers[4]) && t.bars.every((w) => /%$/.test(w)), t.tiers);
    check('APP-106.ts', 'trade times "MM/dd HH:mm:ss" in ICT', t.ts.length > 0 && t.ts.every((x) => /^\d\d\/\d\d \d\d:\d\d:\d\d$/.test(x)), t.ts);
    await page.click('.m-tperiods button:not(.is-on)'); await page.waitForTimeout(700);
    const t2 = await page.evaluate(() => ({ u: location.search, hero: document.querySelector('.m-thero')?.textContent.replace(/\s+/g, ' ').trim(), log: (window.__bctApiLog || []).map((e) => e.url).filter((u) => /exness-turbo/.test(u)) }));
    check('APP-106.period', 'period switch -> ?period=2026-11 (shallow), GET period=2026-11&page=1, reconciling hero', /period=2026-11/.test(t2.u) && t2.log.some((u) => /period=2026-11/.test(u) && /page=1/.test(u)) && /November 2026/.test(t2.hero || ''), t2);
    await ctx.close();
    const c2 = await ctxOf(browser, { db: { turbo_disconnected: true } });
    page = await open(c2, '/app/exness-turbo', { wait: 900 });
    const nc = await page.evaluate(() => document.querySelector('[data-m-body]').innerText);
    check('APP-105', 'not connected: "Connect Your Exness Account To Earn Exness Turbo" + Connect Exness + How It Works (6 rules, $1.00 / 10th)', /Connect Your Exness Account To Earn Exness Turbo/.test(nc) && /Connect Exness/.test(nc) && /How It Works/.test(nc) && /Below \$1\.00/.test(nc) && /10th/.test(nc), nc.slice(0, 200));
    await c2.close();
  }

  // ------------------------------------------------------------------------------------------ VI pages + titles
  if (want('APP-i18n')) {
    const ctx = await ctxOf(browser);
    // docs/DECISIONS.md "Supported brokers" (owner 2026-12-02): only Exness, XM and Vantage; every crypto exchange is hidden. (the crypto list and Connect Exchanges titles are gone)
    const exp = { '/vi/app/rebates/transactions': /Lịch Sử Giao Dịch/, '/vi/app/rebates/withdraw': /Rút Tiền/, '/vi/app/rebates/connect?type=forex': /Forex/, '/vi/app/exness-turbo': /Exness Turbo/, '/vi/app/rebates/forex': /Forex/ };
    const got = {};
    for (const [p, re] of Object.entries(exp)) { const pg = await open(ctx, p, { wait: 600 }); got[p] = { title: await pg.title(), h1: await txt(pg, 'h1'), lang: await pg.evaluate(() => document.documentElement.lang), errs: pg.__errs }; got[p].ok = re.test(got[p].title) && got[p].lang.startsWith('vi') && !got[p].errs.length; await pg.close(); }
    check('APP-i18n', 'VI pages: VI titles (Lịch Sử Giao Dịch, Rút Tiền, Kết Nối Sàn Forex…), lang=vi, no errors', Object.values(got).every((x) => x.ok), got);
    const pg = await open(ctx, '/vi/app/exness-turbo', { wait: 800 });
    const ts = await pg.$$eval('.m-dtable tbody td:first-child', (l) => l.slice(0, 2).map((x) => x.textContent.trim()));
    check('APP-106.vi', 'VI trade time "dd/MM HH:mm:ss" (02/12 order)', ts.length && ts.every((x) => /^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[0-2]) \d\d:\d\d:\d\d$/.test(x)) && ts[0].endsWith('/12 ' + ts[0].slice(6)), ts);
    await ctx.close();
  }

  // ------------------------------------------------------------------------------------------ responsive 390 + themes (APP-136)
  if (want('APP-136', 'APP-theme')) {
    // docs/DECISIONS.md "Supported brokers" (owner 2026-12-02): only Exness, XM and Vantage; every crypto exchange is hidden. (crypto pages are redirects now)
    const pages = ['/app/rebates/forex', '/app/rebates/forex/detail?id=7', '/app/rebates/forex/detail?id=8', '/app/rebates/connect?type=forex', '/app/rebates/connect?type=forex&exchange=exness', '/app/rebates/transactions', '/app/rebates/withdraw', '/app/exness-turbo'];
    for (const theme of ['dark', 'light']) {
      const ctx = await ctxOf(browser, { w: 390, h: 844, theme });
      const bad = [];
      const bgs = [];
      for (const p of pages) {
        const pg = await open(ctx, p, { wait: 700 });
        const o = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, theme: document.documentElement.getAttribute('data-theme') || document.documentElement.className, ink: getComputedStyle(document.querySelector('.m-root')).color, wide: [...document.querySelectorAll('.m-root *')].filter((e) => { const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.right > document.documentElement.clientWidth + 1)) return false; for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.overflowX !== 'visible') return false; } return true; }).slice(0, 3).map((e) => e.className + ' @' + Math.round(e.getBoundingClientRect().right)) }));
        bgs.push(o.ink);
        if (o.sw > o.cw || o.wide.length || pg.__errs.length) bad.push({ p, ...o, errs: pg.__errs });
        await pg.close();
      }
      check(`APP-136.${theme}`, `390 px (${theme}): no horizontal scroll / overflowing elements on 8 money pages`, bad.length === 0, bad);
      check(`APP-theme.${theme}`, `${theme} theme applied (ink colour ${theme === 'dark' ? 'light' : 'dark'})`, bgs.every((c) => { const m = c.match(/\d+/g).map(Number); const l = (m[0] + m[1] + m[2]) / 3; return theme === 'dark' ? l > 150 : l < 110; }), bgs.slice(0, 2));
      await ctx.close();
    }
  }

  // ------------------------------------------------------------------------------------------ live backend (no demo fallback)
  // docs/DECISIONS.md "Supported brokers" (owner 2026-12-02): only Exness, XM and Vantage; every crypto exchange is hidden. The live check uses the broker (forex) list instead of the crypto list.
  if (want('APP-live')) {
    const ctx = await ctxOf(browser, { live: true });
    const ok = (data) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: 'Success.', data }) });
    await ctx.route(/\/api\//, (r) => {
      const u = new URL(r.request().url());
      if (u.pathname === '/api/user/profile') return r.fulfill(ok({ id: 1, uid: 'LIVE01', name: 'Live User', email: 'live@example.com', email_verified_at: '2026-01-01', tier: 'Basic' }));
      if (u.pathname === '/api/user/user-forex-exchanges') return r.fulfill(ok([{ id: 77, status: 'approved', rebate_earned: 15, trading_lots: 3.5, connection_data: { mt5_account: '55667788' }, exchange: { id: 21, name: 'LiveExness' }, created_at: '2026-11-01T00:00:00Z' }]));
      return r.fulfill(ok([]));
    });
    const page = await open(ctx, '/app/rebates/forex', { demo: false, wait: 1200 });
    const s2 = await page.evaluate(() => ({ text: document.querySelector('[data-m-body]').innerText, demo: (window.__bctApiLog || []).filter((e) => e.demo).length }));
    check('APP-live', 'live API answer rendered (LiveExness $15.00, 3.50 lots) with no demo calls', /LiveExness/.test(s2.text) && /\$15\.00/.test(s2.text) && /3\.50/.test(s2.text) && s2.demo === 0, { demo: s2.demo, t: s2.text.slice(0, 200) });
    await ctx.close();
  }

  await browser.close();
  const pass = results.filter((r) => r.pass).length;
  fs.writeFileSync(path.join(OUT, 'parity.json'), JSON.stringify({ base: BASE, at: new Date().toISOString(), pass, total: results.length, results }, null, 1));
  console.log(`\n${pass}/${results.length} passed -> docs/research/app-money/parity.json`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
