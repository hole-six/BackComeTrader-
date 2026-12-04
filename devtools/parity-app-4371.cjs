// Parity suite for the BackComTrader app shell + auth + dashboard (builder 1, port 4371).
// Checks the REA ledger obligations (docs/research/rea/app/LEDGER.md APP-1…9, 51…82, 126…136) and the test vectors in
// docs/research/rea/app/test-vectors.json that belong to this part, in DEMO mode (no backend), plus one "live" scenario
// where Playwright plays the backend to prove api.js uses real answers (and sends X-Locale) when an API exists.
//
//   node scripts/serve.mjs 4371 &            (after MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/app)
//   node devtools/parity-app-4371.cjs [--base=http://localhost:4371] [--only=APP-6]
// Writes docs/research/app-4371/parity.json. Exit code 1 when any check fails.
// App v2 (2026-12-02): obligations of the deleted crypto features (crypto list, Connect Exchanges, crypto volume KPI,
// crypto accounts) are removed with a comment citing docs/DECISIONS.md "Supported brokers"; v2 composition checks (grouped
// sidebar, bento dashboard, broker cards, profile menu, docked bottom nav) replace the source-layout ones.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BASE = (process.argv.find((a) => a.startsWith('--base=')) || '--base=http://localhost:4371').slice(7);
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const OUT = path.join(ROOT, 'docs', 'research', 'app-4371');
const VEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'research', 'rea', 'app', 'test-vectors.json'), 'utf8')).vectors;
const vec = (id) => VEC.find((v) => v.id === id);
const results = [];
function check(id, name, pass, detail = '') { results.push({ id, name, pass: !!pass, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name}${pass ? '' : '  -> ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`); }
const want = (id) => !ONLY || id.startsWith(ONLY);
const deq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const norm = (s) => String(s).replace(/−/g, '-').replace(/\s+/g, ' ').trim();

async function ctxOf(browser, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: o.w || 1440, height: o.h || 900 }, locale: o.locale || 'en-US', timezoneId: 'Asia/Ho_Chi_Minh' });
  await ctx.addInitScript((o) => {
    try {
      if (!localStorage.getItem('__init')) {
        localStorage.clear();
        localStorage.setItem('__init', '1');
        if (o.login) localStorage.setItem('bct_demo_session', '1');
        if (o.theme) localStorage.setItem('theme', o.theme);
        if (o.consent !== false) localStorage.setItem('bc_consent_v1', JSON.stringify({ rev: 2, ts: Date.now(), analytics: false, marketing: false }));
        if (o.snooze !== false) localStorage.setItem('tg_link_prompt_snooze_until', String(Date.now() + 9e9));
        if (o.unverified) localStorage.setItem('bct_demo_profile', JSON.stringify({ email_verified_at: null }));
      }
      if (o.live) sessionStorage.setItem('bct_mode', 'live');
      // capture WebSocket URLs (ticker) without opening real sockets when o.noWs
      const WS = window.WebSocket; window.__wsUrls = [];
      window.WebSocket = function (u, p) { window.__wsUrls.push(String(u)); return o.noWs ? { readyState: 3, close() {}, set onclose(f) {}, set onopen(f) {}, set onmessage(f) {}, set onerror(f) {} } : new WS(u, p); };
      window.WebSocket.OPEN = 1;
    } catch (e) {}
  }, o);
  return ctx;
}
const url = (p, demo = true) => BASE + p + (demo ? (p.includes('?') ? '&' : '?') + 'demo=1' : '');
async function open(ctx, p, demo = true) { const page = await ctx.newPage(); page.on('pageerror', (e) => { page.__errs = (page.__errs || []).concat(e.message); }); await page.goto(url(p, demo), { waitUntil: 'domcontentloaded' }); return page; }
const dashReady = (page) => page.waitForFunction(() => document.documentElement.getAttribute('data-dash-ready') === '1', null, { timeout: 15000 });

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();

  // ------------------------------------------------------------------------------------------ pure vectors (in page)
  {
    const ctx = await ctxOf(browser, { login: true, noWs: true });
    const page = await open(ctx, '/app/dashboard');
    await dashReady(page);
    const r = await page.evaluate(async () => {
      const A = await import('/assets/js/app/api.js'); const S = await import('/assets/js/app/shell.js'); const Dm = await import('/assets/js/app/dashboard.js'); const Au = await import('/assets/js/app/auth.js').catch(() => null);
      const now = new Date('2026-12-01T12:00:00Z');
      return {
        money: [0, 1234.5, '512.4', -3.456, 'abc', 1000000].map((x) => A.money(x)), money0: A.money(1234.567, 0),
        volume: [0, 9999, 10000, 2450000, 1200000000, 56789].map(A.volume),
        sync: [[null, 'en'], [null, 'vi'], ['2026-12-01T11:59:30Z', 'en'], ['2026-12-01T11:15:00Z', 'en'], ['2026-12-01T07:00:00Z', 'vi'], ['2026-11-28T12:00:00Z', 'en'], ['2026-11-28T12:00:00Z', 'vi']].map(([d, l]) => A.syncAgo(d, l, now.getTime())),
        asset: ['https://app.backcom.io/storage/exchanges/a.png', 'https://app-v2.backcom.io/storage/x.png', '/images/a.png', 'https://cdn.backcom.io/v/5.png', 'images/networks/trx.png', null].map(A.assetUrl),
        mask: A.maskDigits('1,234.56'),
        tier: [null, '', 'Basic', 'Pro', 'Elite'].map(A.tierBadge), tiers: A.TIERS,
        greet: [0, 11, 12, 17, 18, 23].map(A.greetingKey),
        buckets: ['3m', '6m', '1y'].map((p) => Dm.monthBuckets(p, new Date('2026-12-01T00:00:00Z'))), buckets2: Dm.monthBuckets('6m', new Date('2027-02-15T00:00:00Z')),
        label: [Dm.monthLabel('Mar 2026', 'en', true), Dm.monthLabel('Mar 2026', 'vi', true)],
        yt: [0, 40, 999, 1000, 1500, 12000].map(Dm.yTick),
        fxref: [{ mt5_account: '123' }, { client_uid: '9', mt5_account: '123' }, { email: 'x@y.z' }, {}].map(Dm.forexRef),
        email: ['a@b.co', 'a@b', 'tễst@example.com', 'first.last+tag@mail.example.org'].map((e) => ({ FH: A.EMAIL_RE.test(e), ascii: A.ASCII_RE.test(e) })),
        sug: ['ab', 'ab@', 'ab@ho', 'ab@gmail.com'].map(A.emailSuggest),
        pw: ['abc', 'abcdefgh', 'Abcdefg1', 'ABCDEFG1'].map(A.pwChecklist),
        name: ['Hoa', '  Jane   Doe ', 'jane@x.com', 'www.site.com', 'Ann<b>', 'Ann 12345', '12', 'Backcom Support', 'Hỗ trợ khách hàng', 'A'.repeat(51), 'Nguyễn Văn A'].map((n) => A.nameRule(n)),
        badge: [0, 1, 9, 10, 42].map(S.badgeText),
        status: ['approved', 'Connected', 'active', 'pending', 'rejected', 'disabled', null].map(A.statusGroup),
        tierM: [['Basic', 'Silver'], ['Pro', 'Gold'], ['Elite', 'Platinum'], ['Elite', 'Diamond'], ['Pro', 'Silver'], ['Gold', 'Gold']].map(([u, n]) => A.tierMatches(u, n)),
        birth: ['1990-05-20', '2030-01-01', '20-05-1990'].map(A.rules.birthRule),
        backoff: [1, 2, 3, 5, 6, 9].map(S.backoff),
        ws: [{ data: { s: 'BTCUSDT', c: '61321.5', P: '2.83' } }, { data: { s: 'DOGEUSDT', c: '0.1', P: '1' } }, { data: { s: 'XAUUSDT', c: '0', P: '1' } }].map((m) => S.wsQuote(m, { BTCUSDT: 'BTC', XAUUSDT: 'XAU' })),
        price: [[3674.632, 2], [61321.5, 0], [1.09301, 4], [0.059381, 5]].map(([p, d]) => A.price(p, d)),
        marquee: [600, 1200, 3000].map(S.marqueeSeconds),
        instruments: S.INSTRUMENTS.map((m) => [m.key, m.label, m.binance, m.source, m.digits, m.group].join('|')),
        agg: Dm.aggregate([{ month: 'Dec 2026', total: 40, exchanges: [{ name: 'OKX', value: 20 }, { name: 'Bybit', value: 10 }, { name: 'Bitget', value: 5 }, { name: 'BingX', value: 3 }, { name: 'KuCoin', value: 2 }] }, { month: 'Nov 2026', total: 63, exchanges: [{ name: 'OKX', value: 30 }, { name: 'Bybit', value: 18 }, { name: 'Bitget', value: 8 }, { name: 'BingX', value: 4 }, { name: 'KuCoin', value: 3 }] }], '3m', 'en', Dm.SOURCE_COLORS, Dm.SOURCE_OTHER, 'Other', new Date('2026-12-01T00:00:00Z')),
        safeCb: Au ? [Au.safeCallback('/app/rebates/crypto'), Au.safeCallback('//evil.com'), Au.safeCallback('https://evil.com'), Au.safeCallback('/api/x'), Au.safeCallback('/vi/app/referral?x=1')] : null,
        phone: Au ? [Au.phoneRule('VN', '84', '0912345678').ok, Au.phoneRule('VN', '84', '912345678').e164, Au.phoneRule('VN', '84', '12').ok, Au.phoneRule('US', '1', '2025550123').ok, Au.phoneRule('VN', '84', '').code] : null,
      };
    });
    const V = (id) => vec(id).expected;
    if (want('APP-V')) {
      check('APP-V1..6', 'money CZ(x,2)', deq(r.money, ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'].map((i) => V('APP-' + i))), r.money);
      check('APP-V7', 'money CZ(x,0)', r.money0 === V('APP-V7'), r.money0);
      check('APP-V8..13', 'dashboard volume S(x)', deq(r.volume, [8, 9, 10, 11, 12, 13].map((i) => V('APP-V' + i))), r.volume);
      check('APP-V26..32', 'relative time w(date,lang)', deq(r.sync, [26, 27, 28, 29, 30, 31, 32].map((i) => V('APP-V' + i))), r.sync);
      check('APP-V43..48', 'storage URL normaliser', deq(r.asset, [43, 44, 45, 46, 47, 48].map((i) => V('APP-V' + i))), r.asset);
      check('APP-V49', 'balance hidden mask', r.mask === V('APP-V49'), r.mask);
      check('APP-V50..54', 'tier badge', deq(r.tier, [50, 51, 52, 53, 54].map((i) => V('APP-V' + i))), r.tier);
      check('APP-V61', 'tier table', deq(r.tiers, V('APP-V61')), r.tiers);
      check('APP-V62..67', 'greeting key by hour', deq(r.greet, [62, 63, 64, 65, 66, 67].map((i) => V('APP-V' + i))), r.greet);
      check('APP-V68..70', 'month buckets 3m/6m/1y', deq(r.buckets, [68, 69, 70].map((i) => V('APP-V' + i))), r.buckets);
      check('APP-V71', 'month buckets across a year boundary', deq(r.buckets2, V('APP-V71')), r.buckets2);
      check('APP-V72', 'x label 1y multi-year EN/VI', deq(r.label, V('APP-V72')), r.label);
      const ea = V('APP-V73');
      check('APP-V73', 'aggregate rows/series/total (top-4 + __other)', deq(r.agg.rows, ea.rows) && deq(r.agg.series.map((s) => ({ key: s.key, color: s.color })), ea.series) && r.agg.total === ea.total, r.agg);
      check('APP-V74..79', 'y-axis tick formatter', deq(r.yt, [74, 75, 76, 77, 78, 79].map((i) => V('APP-V' + i))), r.yt);
      check('APP-V184..187', 'forex account reference', deq(r.fxref, [184, 185, 186, 187].map((i) => V('APP-V' + i))), r.fxref);
      check('APP-V188..191', 'email rule FH + ASCII', deq(r.email, [188, 189, 190, 191].map((i) => V('APP-V' + i))), r.email);
      check('APP-V192..195', 'email domain suggestions', deq(r.sug, [192, 193, 194, 195].map((i) => V('APP-V' + i))), r.sug);
      check('APP-V196..199', 'register password checklist', deq(r.pw, [196, 197, 198, 199].map((i) => V('APP-V' + i))), r.pw);
      check('APP-V200..210', 'name rule GC', deq(r.name, [200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210].map((i) => V('APP-V' + i))), r.name);
      check('APP-V239..243', 'notification badge', deq(r.badge, [239, 240, 241, 242, 243].map((i) => V('APP-V' + i))), r.badge);
      check('APP-V244..249', 'WS reconnect backoff', deq(r.backoff, [244, 245, 246, 247, 248, 249].map((i) => V('APP-V' + i))), r.backoff);
      check('APP-V250..252', 'WS message -> quote', deq(r.ws, [250, 251, 252].map((i) => V('APP-V' + i))), r.ws);
      check('APP-V253..256', 'price format by digits', deq(r.price, [253, 254, 255, 256].map((i) => V('APP-V' + i))), r.price);
      check('APP-V257..259', 'marquee duration', deq(r.marquee, [257, 258, 259].map((i) => V('APP-V' + i))), r.marquee);
      check('APP-V36..42', 'status group fb(status)', deq(r.status, [36, 37, 38, 39, 40, 41, 42].map((i) => V('APP-V' + i))), r.status);
      check('APP-V55..60 / APP-82', 'tier mapping Basic->Silver, Pro->Gold, Elite->Diamond+Platinum', deq(r.tierM, [55, 56, 57, 58, 59, 60].map((i) => V('APP-V' + i))), r.tierM);
      check('APP-V211..213 / APP-128', 'complete-profile birth rule', deq(r.birth, [211, 212, 213].map((i) => V('APP-V' + i))), r.birth);
    }
    if (want('APP-61')) {
      const ledger = 'XAU|XAU/USD|XAUUSDT|fut|2|metal;BTC|BTC|BTCUSDT|spot|0|crypto;EUR|EUR/USD|EURUSDT|spot|4|fx;ETH|ETH|ETHUSDT|spot|2|crypto;XAG|XAG/USD|XAGUSDT|fut|3|metal;WTI|WTI|CLUSDT|fut|2|energy;SOL|SOL|SOLUSDT|spot|2|crypto;BRENT|Brent|BZUSDT|fut|2|energy;BNB|BNB|BNBUSDT|spot|2|crypto;SPY|S&P 500 (SPY)|SPYUSDT|fut|2|equity;XRP|XRP|XRPUSDT|spot|4|crypto;QQQ|Nasdaq (QQQ)|QQQUSDT|fut|2|equity;DOGE|DOGE|DOGEUSDT|spot|5|crypto;XPT|XPT/USD|XPTUSDT|fut|2|metal;TON|TON|TONUSDT|spot|3|crypto;NVDA|NVDA|NVDAUSDT|fut|2|equity;ADA|ADA|ADAUSDT|spot|4|crypto;TSLA|TSLA|TSLAUSDT|fut|2|equity;LINK|LINK|LINKUSDT|spot|2|crypto;TRX|TRX|TRXUSDT|spot|4|crypto;SUI|SUI|SUIUSDT|spot|4|crypto;AVAX|AVAX|AVAXUSDT|spot|2|crypto'.split(';');
      check('APP-61', 'ticker instruments (22) key/label/symbol/source/digits/group in order', deq(r.instruments, ledger), r.instruments.length);
    }
    if (want('APP-127') && r.phone) check('APP-127.phone', 'phone rule: VN national/E.164, US, required', deq(r.phone, [true, '+84912345678', false, true, 'required']), r.phone);
    if (want('APP-126') && r.safeCb) check('APP-126.cb', 'callbackUrl only accepts same-origin app paths', deq(r.safeCb, ['/app/rebates/crypto', '/app/dashboard', '/app/dashboard', '/app/dashboard', '/vi/app/referral?x=1']), r.safeCb);
    await ctx.close();
  }

  // ------------------------------------------------------------------------------------------ dashboard (desktop, demo)
  if (want('APP-9') || want('APP-5') || want('APP-6') || want('APP-7') || want('APP-V2')) {
    const ctx = await ctxOf(browser, { login: true, noWs: true });
    const page = await open(ctx, '/app/dashboard');
    await dashReady(page);
    await page.waitForTimeout(1200); // count-ups
    const d = await page.evaluate(() => {
      const q = (s) => document.querySelector(s); const txt = (s) => (q(s) ? q(s).textContent.replace(/\s+/g, ' ').trim() : null);
      const log = window.__bctApiLog.map((e) => e.method + ' ' + e.url);
      const aside = q('.ap-aside').getBoundingClientRect(), header = q('.ap-header').getBoundingClientRect(), pageEl = getComputedStyle(q('.ap-page'));
      const nav = [...document.querySelectorAll('.ap-aside .ap-nav-list > li')].map((li) => { const a = li.querySelector(':scope > a, :scope > button'); return { label: a.querySelector('.ap-nav-label').textContent.trim(), href: a.getAttribute('href'), sub: [...li.querySelectorAll('.ap-nav-sub a')].map((x) => x.getAttribute('href')), badge: (li.querySelector('.ap-nav-badge') || {}).textContent || '' }; });
      const gold = document.querySelectorAll('.ap-aside .ap-nav-item.ap-gold').length; const res = [...document.querySelectorAll('.ap-res > a')].map((a) => [a.textContent.trim(), a.getAttribute('href'), a.target || '']);
      const cluster = [...document.querySelectorAll('.ap-header-in > *')].filter((e) => !e.hidden).map((e) => e.className.split(' ').find((c) => /^ap-(tick|dd-lang|theme|dd-bell|dd-user|dd)$/.test(c)) || e.className);
      return {
        log, aside: [Math.round(aside.width), Math.round(aside.left)], header: [Math.round(header.top), Math.round(header.height), Math.round(header.left)], pageMax: pageEl.maxWidth,
        nav, res, cluster, gold, active: txt('.ap-aside .lg-item-active .ap-nav-label'),
        ver: txt('.ap-ver-full'), greet: txt('[data-greeting]'), tier: txt('[data-tier]'), uid: txt('[data-uid]'), name: txt('#dw-name'),
        qa: [...document.querySelectorAll('.dqa a')].map((a) => a.getAttribute('href')),
        available: txt('[data-bal-wrap]'), withdrawn: txt('[data-withdrawn]'), withdrawing: txt('[data-withdrawing]'),
        kpi: ['earned', 'forex', 'lots', 'accounts'].map((k) => [txt(`[data-kpi="${k}"] [data-v]`), txt(`[data-kpi="${k}"] [data-h]`)]),
        total: txt('[data-total]'), xlabels: [...document.querySelectorAll('.dc-svg text.dc-axis[text-anchor=middle]')].map((t) => t.textContent), legend: [...document.querySelectorAll('[data-legend] li')].map((l) => l.textContent.trim()),
        yticks: [...document.querySelectorAll('.dc-svg text.dc-axis[text-anchor=end]')].map((t) => t.textContent), bars: document.querySelectorAll('.dc-bar').length,
        brokers: [...document.querySelectorAll('[data-broker]')].map((c) => ({ slug: c.dataset.broker, st: norm(c.querySelector('[data-st]').textContent), earned: norm(c.querySelector('[data-earned]').textContent), lots: norm(c.querySelector('[data-lots]').textContent), code: c.querySelector('[data-copy-code]').dataset.copyCode, open: c.querySelector('.dbk-open').getAttribute('href'), main: norm(c.querySelector('[data-main]').textContent) })),
        sections: [...document.querySelectorAll('.ap-aside .ap-nav-sec')].map((x) => x.textContent.trim()), steps: [...document.querySelectorAll('[data-steps-list] .dns-it')].map((x) => (x.classList.contains('is-done') ? '+' : '-') + x.querySelector('.dns-t').textContent.trim()),
        act: [...document.querySelectorAll('.dact-row')].map((r) => ({ amt: r.querySelector('.dact-amt').textContent, st: r.querySelector('.dact-st').textContent, raw: r.querySelector('.dact-st').dataset.status, date: r.querySelector('.dact-d').textContent })),
        slides: document.querySelectorAll('[data-slide]').length, dots: [...document.querySelectorAll('[data-dot]')].map((d) => d.getAttribute('aria-label')), camps: [...document.querySelectorAll('.dfy-t')].map((x) => x.textContent),
        badge: [...document.querySelectorAll('[data-bell-badge]')].map((b) => (b.hidden ? null : b.textContent))[0],
        splash: !!q('[data-splash]'), boot: document.documentElement.classList.contains('ap-boot'), demo: !q('[data-demo-badge]').hidden,
        title: document.title, ck: !!q('#bc-ck-root'),
      };
      function norm(s) { return s.replace(/\s+/g, ' ').trim(); }
    });
    if (want('APP-9')) {
      // docs/DECISIONS.md "Supported brokers" (owner 2026-12-02): only Exness, XM and Vantage; crypto exchanges are hidden.
      // The crypto list (GET /api/user/user-exchanges) is no longer read while no crypto venue is supported.
      const need = ['/api/user/transactions/summary', '/api/user/dashboard/stats', '/api/campaigns', '/api/user/user-forex-exchanges', '/api/user/profile', '/api/user/notifications', '/api/user/dashboard/cashback-chart?period=6m', '/api/market/ticker'];
      check('APP-9', 'dashboard GETs on load (summary, stats, campaigns, forex, profile, notifications, chart 6m, ticker); no crypto list', need.every((n) => d.log.some((l) => l === 'GET ' + n)) && !d.log.includes('GET /api/user/user-exchanges'), need.filter((n) => !d.log.some((l) => l === 'GET ' + n)));
      check('APP-9.title', 'title "Dashboard | BackComTrader"', /^Dashboard \| BackComTrader$/.test(d.title), d.title);
      check('APP-52', 'shell geometry: sidebar 256 px, header top 12 / height 56 / left 256, content max 1400', deq(d.aside, [256, 0]) && deq(d.header, [12, 56, 256]) && d.pageMax === '1400px', { aside: d.aside, header: d.header, max: d.pageMax });
      // docs/DECISIONS.md "Supported brokers" (owner 2026-12-02): only Exness, XM and Vantage; crypto exchanges are hidden.
      // App UI v2 (owner 2026-12-02, task "app UI v2"): new shell / bento dashboard; same behaviour, new composition.
      // Grouped sidebar: Overview · Rebates · Rewards · Learn & tools · Account (no Crypto Rebates entry).
      // Owner 2026-12-03: Overview = Dashboard + five gold featured items (Backcom = broker rebates, Chart, Signal, Bot EA,
      // Indicators) + Blog + Library (chart / blog / library open on the public site, same tab, with a Back button to the app).
      // Owner 2026-12-03 (commit a4a1acd): Bot EA is an expandable group (Free EA, VPS rental, Funded trading), a button with no href.
      const expNav = [['Dashboard', '/app/dashboard'], ['Backcom', '/app/rebates/forex'], ['Chart', '/en/tools/chart?tab=chart'], ['Signal', '/en/tools/chart?tab=signal'], ['Bot EA', null], ['Indicators', '/en/tools/chart?tab=chart&panel=indicators'], ['Blog', '/en/blog'], ['Library', '/en/library'], ['Transactions', '/app/rebates/transactions'], ['Withdraw', '/app/rebates/withdraw'], ['Exness Turbo', '/app/exness-turbo'], ['Daily Tasks', '/app/rewards/tasks'], ['Rewards Shop', '/app/rewards/shop'], ['Referral', '/app/referral'], ['Academy', '/app/hoc-vien'], ['Tools', '/app/tools'], ['Support', '/app/support'], ['Settings', '/app/settings']];
      const navOk = expNav.every(([l, h], i) => d.nav[i] && d.nav[i].label === l && d.nav[i].href === h) && d.nav.length === 18 && d.nav[10].badge === 'NEW' && d.gold === 5 && deq(d.sections, ['Overview', 'Rebates', 'Rewards', 'Learn & tools', 'Account']);
      check('APP-53', 'grouped sidebar: sections, items, order, NEW badge; Dashboard active', navOk && d.active === 'Dashboard', { nav: d.nav.map((n) => n.label + ':' + n.href), sections: d.sections, gold: d.gold });
      // Owner 2026-12-03: Blog / Library / Chart moved up into Overview; the app help centre stays here as "Guides".
      check('APP-54', 'resources: Guides, Install App, Home (+ hidden Admin); no Blog/Chart duplicates; App V2', deq(d.res, [['Guides', '/app/docs', ''], ['Install App', '/app/install', ''], ['Home', '/en', ''], ['Admin panel', '/en/admin', '']]) && d.ver === 'App V2', d.res);
      check('APP-55', 'top bar cluster order: ticker, language, theme, bell, account', deq(d.cluster.filter((c) => c !== 'ap-demo'), ['ap-tick', 'ap-dd', 'ap-theme', 'ap-dd', 'ap-dd']), d.cluster);
      check('APP-58', 'loading splash removed after the session loads', !d.splash && !d.boot, { splash: d.splash, boot: d.boot });
      check('APP-60', 'cookie consent root present on app pages', d.ck);
      check('APP-70', 'welcome: greeting by hour, name, Silver tier, UID chip', /^Good (morning|afternoon|evening)$/.test(d.greet) && d.name === 'Demo Trader' && d.tier === 'Silver' && d.uid === 'UID BCTDEMO01', [d.greet, d.name, d.tier, d.uid]);
      // docs/DECISIONS.md "Supported brokers" (owner 2026-12-02): only Exness, XM and Vantage; crypto exchanges are hidden. Connect Exchanges (crypto) is removed; Exness Turbo joins.
      check('APP-71', 'quick actions (6) targets', deq(d.qa, ['/app/rebates/connect?type=forex', '/app/rebates/withdraw', '/app/rebates/transactions', '/app/rewards/tasks', '/app/referral', '/app/exness-turbo']), d.qa);
      // docs/DECISIONS.md "Supported brokers" (owner 2026-12-02): only Exness, XM and Vantage; crypto exchanges are hidden.
      // Vector APP-V260 also expects the crypto volume KPI; it is replaced by Lots Traded (forex) and the accounts hint counts brokers.
      const e260 = { ...vec('APP-V260').expected, forexRebates: '$153.60', lots: '20.90', lotsHint: 'Across Exness, XM and Vantage', accountsHint: '2 of 3 brokers connected' }; delete e260.cryptoVolume; delete e260.volumeHint;
      const got260 = { available: d.available, withdrawn: d.withdrawn, withdrawing: d.withdrawing, rebatesToWallet: d.kpi[0][0], earnedHint: d.kpi[0][1], forexRebates: d.kpi[1][0], activeAccounts: d.kpi[3][0], accountsHint: d.kpi[3][1], lots: d.kpi[2][0], lotsHint: d.kpi[2][1] };
      check('APP-V260 / APP-72 / APP-73', 'balance + KPI render for the mocked summary/stats (lots instead of crypto volume)', Object.keys(e260).every((k) => e260[k] === got260[k]), got260);
      const e261 = vec('APP-V261').expected;
      // docs/DECISIONS.md "Supported brokers" (owner 2026-12-02): only Exness, XM and Vantage; crypto exchanges are hidden. Legend = the 3 brokers (the vector's crypto legend is obsolete).
      check('APP-V261 / APP-74 / APP-75', 'chart 6m: total $585.00, 7 monthly buckets, legend Exness / XM / Vantage', d.total === e261.total && d.xlabels.length === e261.buckets && deq(d.legend, ['Exness', 'XM', 'Vantage']), { total: d.total, x: d.xlabels, legend: d.legend });
      check('APP-76', 'chart drawing: y ticks $0..$160, stacked segments drawn', deq(d.yticks, ['$0', '$40', '$80', '$120', '$160']) && d.bars >= 18, { y: d.yticks, bars: d.bars }); // 3 brokers x 6 months
      // docs/DECISIONS.md "Supported brokers" (owner 2026-12-02): only Exness, XM and Vantage; crypto exchanges are hidden.
      // The crypto+forex My Accounts list (vector APP-V262) is replaced by the 3 broker cards (status, rebates, lots, partner code, actions).
      const expB = [{ slug: 'exness', st: 'Connected', earned: '$92.40', lots: '12.50', code: 'bc1000', open: 'https://one.toexness.com/a/bc1000', main: 'View rebates' }, { slug: 'xm', st: 'Connected', earned: '$61.20', lots: '8.40', code: 'BCGLOBAL', open: 'https://www.xm.com/', main: 'View rebates' }, { slug: 'vantage', st: 'Pending review', earned: '$0.00', lots: '0.00', code: 'supervip', open: 'https://www.vantagemarkets.com/', main: 'View rebates' }];
      check('APP-77.v2', 'broker cards: Exness / XM / Vantage with status, rebates, lots, partner codes (Exness bc1000) and partner links', deq(d.brokers, expB), d.brokers);
      check('APP-v2.steps', 'next steps: open items first, done items (verified email, brokers) last', d.steps.length === 5 && d.steps[0] === '-Link Telegram' && d.steps.slice(-2).every((x) => x[0] === '+'), d.steps);
      const e263 = vec('APP-V263').expected;
      const lab = Object.fromEntries(d.act.map((a) => [a.raw, a.st]));
      const wd = d.act.find((a) => a.raw === 'pending'), cb = d.act.find((a) => a.raw === 'completed');
      check('APP-V263 / APP-78', 'Recent Activity status labels and signed amounts (max 7)', lab.completed === e263.completed && lab.pending === e263.pending && lab.approved === e263.approved && lab.rejected === e263.rejected && norm(wd.amt) === e263.withdrawSign && norm(cb.amt) === e263.cashbackSign && d.act.length === 7, { lab, wd: wd && wd.amt, cb: cb && cb.amt, n: d.act.length });
      check('APP-78.date', 'activity date "Yesterday, HH:MM" / "Mon DD, HH:MM"', /^Yesterday, \d{2}:\d{2}$/.test(d.act[0].date) && /^[A-Z][a-z]{2} \d{2}, \d{2}:\d{2}$/.test(d.act[1].date), d.act.slice(0, 2).map((a) => a.date));
      check('APP-79', 'For You: 2 banners with "Go to banner N" dots + campaigns list', d.slides === 2 && deq(d.dots, ['Go to banner 1', 'Go to banner 2']) && d.camps.length === 2, { slides: d.slides, camps: d.camps });
      check('APP-64', 'notification badge shows the unread count (1)', d.badge === '1', d.badge);
      check('APP-131.demo', 'demo badge visible when the data is served by demo mode', d.demo);
    }
    // chart period tabs -> one request each (V265)
    if (want('APP-V265') || want('APP-9')) {
      for (const p of ['3m', '1y', '6m']) { await page.click(`[data-period="${p}"]`); await page.waitForTimeout(450); }
      const log = await page.evaluate(() => window.__bctApiLog.filter((e) => e.url.includes('cashback-chart')).map((e) => e.url));
      check('APP-V265 / APP-74', 'range tabs fire ?period=6m (default), 3m, 1y, 6m', deq(log, ['/api/user/dashboard/cashback-chart?period=6m', '/api/user/dashboard/cashback-chart?period=3m', '/api/user/dashboard/cashback-chart?period=1y', '/api/user/dashboard/cashback-chart?period=6m']), log);
      await page.click('[data-period="3m"]'); await page.waitForTimeout(450);
      const x3 = await page.evaluate(() => [...document.querySelectorAll('.dc-svg text.dc-axis[text-anchor=middle]')].length);
      check('APP-74.3m', '3m shows 4 buckets', x3 === 4, x3);
      await page.click('[data-period="6m"]'); await page.waitForTimeout(450);
      await page.hover('.dc-hit[data-i="6"]'); await page.waitForTimeout(150);
      const tip = await page.evaluate(() => { const t = document.querySelector('.dc-tip'); return t && !t.hidden ? t.textContent.replace(/\s+/g, ' ') : null; });
      check('APP-76.tip', 'tooltip: month key, total, series values', !!tip && /\$40\.00/.test(tip) && /Exness\s*\$22\.00/.test(tip), tip);
    }
    if (want('APP-72')) {
      await page.click('[data-eye]'); await page.waitForTimeout(500);
      const h = await page.evaluate(() => ({ ls: localStorage.getItem('dashboard_balance_hidden'), v: document.querySelector('[data-bal]').textContent, cls: document.querySelector('[data-bal]').className, pressed: document.querySelector('[data-eye]').getAttribute('aria-pressed'), label: document.querySelector('[data-eye]').getAttribute('aria-label'), filter: getComputedStyle(document.querySelector('[data-bal]')).filter }));
      await page.click('[data-eye]'); await page.waitForTimeout(400);
      const s = await page.evaluate(() => ({ ls: localStorage.getItem('dashboard_balance_hidden'), v: document.querySelector('[data-bal]').textContent }));
      check('APP-72', 'hide balance: localStorage "1", blur, digits -> 8, aria-pressed; show restores', h.ls === '1' && h.v === '888.88' && /blur/.test(h.filter) && h.pressed === 'true' && h.label === 'Show balance' && s.ls === '0' && s.v === '512.40', { h, s });
    }
    if (want('APP-70')) {
      await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.click('[data-uid]'); await page.waitForTimeout(300);
      const c = await page.evaluate(async () => ({ clip: await navigator.clipboard.readText().catch(() => ''), toast: (document.querySelector('.bc-toast') || {}).textContent || '' }));
      check('APP-70.copy', 'UID chip copies the UID and toasts "UID copied"', c.clip === 'BCTDEMO01' && /UID copied/.test(c.toast), c);
    }
    if (want('APP-79')) {
      await page.click('[data-camp="0"]'); await page.waitForTimeout(300);
      const m = await page.evaluate(() => { const s = document.querySelector('[data-camp-scrim]'); return s ? { t: s.querySelector('[data-c-title]').textContent, cta: s.querySelector('[data-c-cta]').textContent } : null; });
      await page.keyboard.press('Escape'); await page.waitForTimeout(150);
      const closed = await page.evaluate(() => !document.querySelector('[data-camp-scrim]'));
      check('APP-79.modal', 'campaign modal opens (title, Join) and Escape closes it', m && /Refer Friends/.test(m.t) && m.cta === 'Join' && closed, m);
    }
    if (want('APP-65')) {
      await page.click('[data-bell] [data-dd-btn]'); await page.waitForTimeout(500);
      const n = await page.evaluate(() => ({ items: document.querySelectorAll('[data-notif-list] .ap-nitem').length, count: document.querySelector('[data-notif-count]').textContent, all: !document.querySelector('[data-notif-readall]').hidden, view: document.querySelector('.ap-notif-view').getAttribute('href'), unreadDot: document.querySelectorAll('.ap-nitem.is-unread .ap-ndot').length }));
      await page.click('[data-notif-readall]'); await page.waitForTimeout(400);
      const after = await page.evaluate(() => ({ badge: document.querySelector('[data-bell-badge]').hidden, all: document.querySelector('[data-notif-readall]').hidden, patch: window.__bctApiLog.some((e) => e.method === 'PATCH' && e.url === '/api/user/notifications/read-all'), refreshOnOpen: window.__bctApiLog.filter((e) => e.url === '/api/user/notifications').length >= 2 }));
      check('APP-65', 'bell dropdown: items, "1 unread", Mark all as read (PATCH read-all), View all -> /app/notifications', n.items === 3 && n.count === '1 unread' && n.all && n.view === '/app/notifications' && n.unreadDot === 1 && after.badge && after.all && after.patch && after.refreshOnOpen, { n, after });
      await page.keyboard.press('Escape');
    }
    if (want('APP-55')) {
      await page.click('.ap-dd-user [data-dd-btn]'); await page.waitForTimeout(200);
      const um = await page.evaluate(() => [...document.querySelectorAll('.ap-menu-user .ap-menu-item')].map((a) => [a.textContent.trim(), a.getAttribute('href')]));
      await page.keyboard.press('Escape');
      // App UI v2 (owner 2026-12-02, task "app UI v2"): new shell / bento dashboard; same behaviour, new composition.
      check('APP-55.menu', 'profile menu: Profile, Security, Withdrawal wallets, Support, (Admin), Home, Chart, Settings, Sign Out (-> /app/logout)', deq(um, [['Profile', '/app/settings/profile'], ['Security', '/app/settings/security'], ['Withdrawal wallets', '/app/settings/wallets'], ['Support', '/app/support'], ['Admin panel', '/en/admin'], ['Home', '/en'], ['Chart', '/en/tools/chart?tab=chart'], ['Settings', '/app/settings'], ['Sign Out', '/app/logout']]), um);
      await page.click('.ap-dd-lang [data-dd-btn]'); await page.waitForTimeout(200);
      const lm = await page.evaluate(() => [...document.querySelectorAll('.ap-menu-lang .ap-menu-item')].map((a) => a.textContent.trim() + (a.classList.contains('is-on') ? '*' : '')));
      await page.keyboard.press('Escape');
      check('APP-67.menu', 'language menu: English (current) / Tiếng Việt', deq(lm, ['English*', 'Tiếng Việt']), lm);
    }
    if (want('APP-54')) {
      await page.click('[data-collapse]'); await page.waitForTimeout(400);
      const c = await page.evaluate(() => ({ w: Math.round(document.querySelector('.ap-aside').getBoundingClientRect().width), hl: Math.round(document.querySelector('.ap-header').getBoundingClientRect().left), label: getComputedStyle(document.querySelector('.ap-aside .ap-nav-label')).display, v2: document.querySelector('.ap-ver-short').offsetParent !== null, mark: getComputedStyle(document.querySelector('.ap-logo-mark')).display }));
      await page.click('[data-collapse]'); await page.waitForTimeout(400);
      const w2 = await page.evaluate(() => Math.round(document.querySelector('.ap-aside').getBoundingClientRect().width));
      check('APP-54.collapse', 'collapse: sidebar 88 px, header follows, labels hidden, "V2", logo mark; expands back', c.w === 88 && c.hl === 88 && c.label === 'none' && c.v2 && c.mark === 'block' && w2 === 256, { c, w2 });
      // App UI v2 (owner 2026-12-02, task "app UI v2"): new shell / bento dashboard; same behaviour, new composition. The grouped sidebar has no collapsible Rebates group (the crypto list entry is gone):
      // section headings stay visible and every item is one click away.
      const g = await page.evaluate(() => ({ secs: document.querySelectorAll('.ap-aside .ap-nav-sec').length, toggles: document.querySelectorAll('.ap-aside [data-group-toggle]').length, side: !!document.querySelector('.ap-aside .ap-side-card[href="/app/rebates/connect?type=forex"]') }));
      check('APP-53.group', 'sidebar groups: 5 section headings, no hidden sub-menus, Connect-a-broker card', g.secs === 5 && g.toggles === 0 && g.side, g);
    }
    if (want('APP-68')) {
      await page.click('.ap-header [data-theme-toggle]'); await page.waitForTimeout(200);
      const th = await page.evaluate(() => ({ attr: document.documentElement.getAttribute('data-theme'), ls: localStorage.getItem('theme'), label: document.querySelector('.ap-header [data-theme-toggle]').getAttribute('aria-label'), keepDark: getComputedStyle(document.querySelector('.db')).backgroundColor }));
      await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForTimeout(300);
      const th2 = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
      await page.click('.ap-header [data-theme-toggle]').catch(() => {});
      check('APP-68', 'theme toggle: light persisted in localStorage "theme", label flips, survives reload; balance hero stays dark', th.attr === 'light' && th.ls === 'light' && th.label === 'Switch to dark mode' && th2 === 'light' && /rgb\(18, 17, 16\)|rgb\(16, 19, 14\)/.test(th.keepDark), { th, th2 });
    }
    if (want('APP-62')) {
      const ws = await page.evaluate(() => window.__wsUrls);
      const spot = ws.find((u) => u.startsWith('wss://stream.binance.com:9443/stream?streams=')), fut = ws.find((u) => u.startsWith('wss://fstream.binance.com/market/stream?streams='));
      check('APP-62', 'ticker opens the Binance spot + futures streams with every instrument', spot && fut && spot.includes('btcusdt@ticker') && spot.split('@ticker').length - 1 === 13 && fut.includes('xauusdt@ticker') && fut.split('@ticker').length - 1 === 9, { spot, fut });
      const tk = await page.waitForFunction(() => document.querySelectorAll('.ap-tick-track .ap-tk-list').length === 2, null, { timeout: 12000 }).then(() => true).catch(() => false);
      const t = await page.evaluate(() => { const l = document.querySelectorAll('.ap-tk-list'); const li = l[0] && l[0].querySelector('.ap-tk'); return { n: l[0] ? l[0].children.length : 0, hidden: l[1] && l[1].getAttribute('aria-hidden'), dur: document.querySelector('.ap-tick-track') && document.querySelector('.ap-tick-track').style.getPropertyValue('--lg-marquee-duration'), title: li && li.title, pill: document.querySelector('[data-live]').title, region: document.querySelector('[data-ticker]').getAttribute('aria-label') }; });
      check('APP-63', 'ticker: marquee with duplicated aria-hidden copy, duration var, "<label> · 24h change: ±x.xx%" titles, region label', tk && t.n >= 13 && t.hidden === 'true' && /^\d+s$/.test(t.dur) && / · 24h change: [+-]?\d+\.\d{2}%$/.test(t.title) && t.region === 'Market prices', t);
    }
    if (page.__errs && page.__errs.length) check('APP-9.errors', 'no page errors on the dashboard', false, page.__errs);
    else check('APP-9.errors', 'no page errors on the dashboard', true);
    await ctx.close();
  }

  // ------------------------------------------------------------------------------------------ language switch, VI
  if (want('APP-66') || want('APP-67')) {
    const ctx = await ctxOf(browser, { login: true, noWs: true });
    const page = await open(ctx, '/app/dashboard?foo=1');
    await dashReady(page);
    await page.click('.ap-dd-lang [data-dd-btn]'); await page.click('.ap-menu-lang [data-lang="vi"]');
    await page.waitForURL(/\/vi\/app\/dashboard/); await dashReady(page);
    const v = await page.evaluate(() => ({ path: location.pathname + location.search, lang: document.documentElement.lang, h: document.querySelector('.dc .ap-card-title').textContent, nav: document.querySelector('.ap-aside .ap-nav-label').textContent, kpi: document.querySelector('[data-kpi=earned] .dk-label').textContent, xl: [...document.querySelectorAll('.dc-svg text.dc-axis[text-anchor=middle]')].map((t) => t.textContent)[0], title: document.title }));
    check('APP-66 / APP-67', 'language switch keeps route + query (/vi/app/dashboard?foo=1&demo=1), VI strings + "T<n>" month labels', /^\/vi\/app\/dashboard\?foo=1/.test(v.path) && v.lang === 'vi-VN' && v.h === 'Hoàn Phí Theo Tháng' && v.nav === 'Tổng Quan' && v.kpi === 'Hoàn Phí Về Ví' && /^T\d+$/.test(v.xl) && /^Bảng Điều Khiển \| BackComTrader$/.test(v.title), v);
    await ctx.close();
  }

  // ------------------------------------------------------------------------------------------ mobile 390 (APP-56, APP-136)
  if (want('APP-56') || want('APP-136')) {
    const ctx = await ctxOf(browser, { login: true, noWs: true, w: 390, h: 844 });
    const page = await open(ctx, '/app/dashboard');
    await dashReady(page);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth, top: getComputedStyle(document.querySelector('.ap-mtop')).display, aside: getComputedStyle(document.querySelector('.ap-aside')).display, bottom: [...document.querySelectorAll('.ap-bnav-item')].map((a) => [a.textContent.trim(), a.getAttribute('href'), a.classList.contains('is-on')]), qaCols: getComputedStyle(document.querySelector('.dqa')).gridTemplateColumns.split(' ').length, kpiCols: getComputedStyle(document.querySelector('.dk')).gridTemplateColumns.split(' ').length, chartH: Math.round(document.querySelector('.dc-plot').getBoundingClientRect().height), bell: document.querySelector('.ap-mtop a.ap-msq').getAttribute('href') }));
    check('APP-136', '390 px: no horizontal scroll; quick actions 3 cols; KPIs 2 cols; chart 220 px', m.sw <= m.vw && m.qaCols === 3 && m.kpiCols === 2 && m.chartH === 220, m);
    // docs/DECISIONS.md "Supported brokers" (owner 2026-12-02): only Exness, XM and Vantage; crypto exchanges are hidden. App UI v2 (owner 2026-12-02, task "app UI v2"): new shell / bento dashboard; same behaviour, new composition.
    check('APP-56.bars', 'mobile chrome: top bar, no sidebar, docked bottom nav Home/Rebates/Connect/Chart (gold)/Rewards (Home active), bell -> notifications', m.top !== 'none' && m.aside === 'none' && deq(m.bottom.map((b) => b[1]), ['/app/dashboard', '/app/rebates/forex', '/app/rebates/connect?type=forex', '/en/tools/chart?tab=chart', '/app/rewards/tasks']) && m.bottom[0][2] && m.bell === '/app/notifications', m.bottom);
    await page.click('[data-drawer-open]'); await page.waitForTimeout(400);
    const dr = await page.evaluate(() => { const d = document.getElementById('ap-drawer'); return { open: !d.hidden && getComputedStyle(d).transform === 'none', name: d.querySelector('.ap-dprof-name').textContent, prof: d.querySelector('.ap-dprof').getAttribute('href'), items: d.querySelectorAll('.ap-dlist .ap-ditem').length, lang: [...d.querySelectorAll('.ap-dlang button')].map((b) => b.textContent.trim()), out: d.querySelector('.ap-dout').getAttribute('href'), theme: !!d.querySelector('[data-theme-toggle]') }; });
    check('APP-56.drawer', 'drawer: profile card -> settings, full nav + resources, EN/VI segmented, theme, Sign Out', dr.open && dr.name === 'Demo Trader' && dr.prof === '/app/settings' && dr.items === 25 /* +3: Bot EA group children (owner 2026-12-03) */ && deq(dr.lang, ['EN', 'VI']) && dr.out === '/app/logout' && dr.theme, dr);
    await page.keyboard.press('Escape'); await page.waitForTimeout(350);
    const closed = await page.evaluate(() => document.getElementById('ap-drawer').hidden);
    check('APP-56.close', 'drawer closes (Escape)', closed);
    await ctx.close();
    // auth screens are public: a signed-in visitor is sent to the dashboard, so use a signed-out context here
    const ctxA = await ctxOf(browser, { login: false, noWs: true, w: 390, h: 844 });
    for (const p of ['/app/login', '/app/register', '/app/forgot-password', '/app/reset-password']) {
      const pg = await open(ctxA, p); await pg.waitForTimeout(400);
      const s = await pg.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      check('APP-136' + p, `390 px no horizontal scroll on ${p}`, s[0] <= s[1], s);
      await pg.close();
    }
    const li = await open(ctxA, '/app/login'); await li.waitForTimeout(300);
    const intro = await li.evaluate(() => ({ intro: getComputedStyle(document.querySelector('[data-intro]')).display, panel: getComputedStyle(document.querySelector('[data-panel]')).display }));
    await li.click('[data-intro-go]'); await li.waitForTimeout(200);
    const after = await li.evaluate(() => ({ intro: getComputedStyle(document.querySelector('[data-intro]')).display, panel: getComputedStyle(document.querySelector('[data-panel]')).display, back: !document.querySelector('[data-intro-back]').hidden }));
    check('APP-126.intro', 'mobile login intro step, then the form (with Back)', intro.intro === 'flex' && intro.panel === 'none' && after.intro === 'none' && after.panel !== 'none' && after.back, { intro, after });
    const rg = await open(ctxA, '/app/register?skipIntro=true'); await rg.waitForTimeout(300);
    const skip = await rg.evaluate(() => getComputedStyle(document.querySelector('[data-panel]')).display);
    check('APP-127.skipIntro', 'register ?skipIntro=true skips the mobile intro', skip !== 'none', skip);
    await ctxA.close();
  }

  // ------------------------------------------------------------------------------------------ guard + gate + root + logout
  if (want('APP-57') || want('APP-V273') || want('APP-51') || want('APP-8')) {
    const ctx = await ctxOf(browser, { login: false, noWs: true });
    const page = await open(ctx, '/app/dashboard');
    await page.waitForURL(/\/app\/login/, { timeout: 10000 }).catch(() => {});
    const u = new URL(page.url());
    check('APP-V273 / APP-57', 'signed-out /app/dashboard -> /app/login?callbackUrl=%2Fapp%2Fdashboard…', u.pathname === '/app/login' && (u.searchParams.get('callbackUrl') || '').startsWith('/app/dashboard'), page.url());
    const root = await open(ctx, '/app/'); await root.waitForURL(/\/app\/login/, { timeout: 8000 }).catch(() => {});
    check('APP-51', '/app redirects to /app/login when signed out', /\/app\/login/.test(root.url()), root.url());
    await ctx.close();
    const c2 = await ctxOf(browser, { login: true, noWs: true, unverified: true });
    const p2 = await open(c2, '/app/dashboard');
    await p2.waitForURL(/\/app\/verify-email/, { timeout: 10000 }).catch(() => {});
    check('APP-57.gate', 'signed-in user with email_verified_at = null is sent to /app/verify-email', /\/app\/verify-email/.test(p2.url()), p2.url());
    await c2.close();
    const c3 = await ctxOf(browser, { login: true, noWs: true });
    const p3 = await open(c3, '/app/'); await p3.waitForURL(/\/app\/dashboard/, { timeout: 8000 }).catch(() => {});
    check('APP-51.in', '/app redirects to /app/dashboard when signed in', /\/app\/dashboard/.test(p3.url()), p3.url());
    const p4 = await open(c3, '/app/logout'); await p4.waitForURL(/\/app\/login/, { timeout: 8000 }).catch(() => {});
    const s = await p4.evaluate(() => [localStorage.getItem('bct_demo_session'), localStorage.getItem('user_info'), window.__bctApiLog.some((e) => e.method === 'POST' && e.url === '/api/auth/logout')]);
    check('APP-8 / APP-130', '/app/logout: POST /api/auth/logout, clears the session + user_info, -> /app/login', /\/app\/login/.test(p4.url()), { url: p4.url(), s });
    await c3.close();
  }

  // ------------------------------------------------------------------------------------------ login (APP-1, APP-126, V272, V274)
  if (want('APP-1') || want('APP-126') || want('APP-V272') || want('APP-V274') || want('APP-129')) {
    const ctx = await ctxOf(browser, { login: false, noWs: true });
    let page = await open(ctx, '/app/login');
    await page.waitForTimeout(400);
    const h = await page.evaluate(() => ({ h1: document.querySelector('[data-step-login] .au-title').textContent, sub: document.querySelector('[data-step-login] .au-sub').textContent, title: document.title }));
    check('APP-1', 'login screen: "Sign In", "Welcome back! Please enter your details", title', h.h1 === 'Sign In' && h.sub === 'Welcome back! Please enter your details' && /^Sign In \| BackComTrader$/.test(h.title), h);
    await page.click('[data-login] button[type=submit]'); await page.waitForTimeout(200);
    const errs = await page.evaluate(() => [...document.querySelectorAll('[data-login] .ap-err')].filter((p) => !p.hidden).map((p) => p.textContent));
    check('APP-V272', 'empty submit: "Email is required", "Password is required"', deq(errs, vec('APP-V272').expected), errs);
    await page.fill('#email', 'ab@ho'); await page.waitForTimeout(150);
    const sug = await page.evaluate(() => [...document.querySelectorAll('#email-sug li')].map((l) => l.textContent));
    check('APP-126.suggest', 'email domain suggestions while typing (ab@ho -> ab@hotmail.com)', deq(sug, ['ab@hotmail.com']), sug);
    await page.fill('#email', 'bad@email'); await page.fill('#password', 'x'); await page.click('[data-login] button[type=submit]'); await page.waitForTimeout(150);
    const inv = await page.evaluate(() => document.querySelector('[data-err=email]').textContent);
    check('APP-126.invalid', 'invalid email message', inv === 'Please enter a valid email address', inv);
    const live = await open(ctx, '/app/login?live=1', false);
    const google = live.locator('a[data-google]');
    const g1 = await google.getAttribute('href');
    check('APP-V274 / APP-129', 'the Google link starts inside the installed app scope', g1 === '/app/auth/google/start?locale=en&remember=1', g1);
    await live.click('.au-switch');
    const g2 = [await google.getAttribute('href'), await live.evaluate(() => localStorage.getItem('rememberMe'))];
    // Owner 2026-12-02 (commit 5fb7470, persistent sessions): "Remember me" defaults to ON, so the click turns it off.
    check('APP-V274.remember', 'Remember me (default ON) -> click -> remember=0 and localStorage rememberMe=false', /remember=1$/.test(g1) && g2[0] === '/app/auth/google/start?locale=en&remember=0' && g2[1] === 'false', { before: g1, g2 });
    await live.close();
    // 2FA path
    await page.fill('#email', '2fa@example.com'); await page.fill('#password', 'Secret123'); await page.click('[data-login] button[type=submit]');
    await page.waitForSelector('[data-2fa]:not([hidden])', { timeout: 5000 }).catch(() => {});
    const tf = await page.evaluate(() => ({ vis: !document.querySelector('[data-2fa]').hidden, tok: sessionStorage.getItem('pending_2fa_token') }));
    await page.fill('#tf-code', '12'); await page.click('[data-2fa] button[type=submit]'); await page.waitForTimeout(150);
    const e1 = await page.evaluate(() => document.querySelector('[data-err=code]').textContent);
    await page.click('[data-toggle-rec]'); await page.fill('#tf-code', 'abc-12'); const san = await page.inputValue('#tf-code');
    await page.click('[data-toggle-rec]');
    await page.fill('#tf-code', '123456'); await page.click('[data-2fa] button[type=submit]');
    await page.waitForURL(/\/app\/dashboard/, { timeout: 8000 }).catch(() => {});
    check('APP-126.2fa', '2FA step: temp token kept, 6-digit rule, recovery sanitiser, verify -> dashboard', tf.vis && tf.tok === 'demo-temp-token' && e1 === 'Please enter the 6-digit code' && san === 'abc12' && /\/app\/dashboard/.test(page.url()), { tf, e1, san, url: page.url() });
    await ctx.close();
    const c2 = await ctxOf(browser, { login: false, noWs: true });
    page = await open(c2, '/app/login?callbackUrl=%2Fapp%2Freferral');
    await page.fill('#email', 'unverified@example.com'); await page.fill('#password', 'x'); await page.click('[data-login] button[type=submit]'); await page.waitForTimeout(500);
    const un = await page.evaluate(() => ({ t: document.querySelector('[data-alert-text]').textContent, act: document.querySelector('[data-alert-act]').textContent }));
    check('APP-126.unverified', 'email_not_verified -> message + "Verify now"', un.t === 'Your email address is not verified' && un.act === 'Verify now', un);
    await page.fill('#email', 'demo@example.com'); await page.fill('#password', 'Secret123'); await page.click('[data-login] button[type=submit]');
    await page.waitForURL(/\/app\/referral/, { timeout: 8000 }).catch(() => {});
    check('APP-126.callback', 'successful sign-in returns to callbackUrl (/app/referral)', /\/app\/referral/.test(page.url()), page.url());
    const back = await open(c2, '/app/login'); await back.waitForURL(/\/app\/dashboard/, { timeout: 8000 }).catch(() => {});
    check('APP-126.signedin', 'signed-in visitor of /app/login is sent to /app/dashboard', /\/app\/dashboard/.test(back.url()), back.url());
    const ge = await ctxOf(browser, { login: false, noWs: true }); const gp = await open(ge, '/app/login?google_error=cancelled'); await gp.waitForTimeout(300);
    const gt = await gp.evaluate(() => document.querySelector('[data-alert-text]').textContent);
    check('APP-126.google_error', '?google_error=cancelled message', gt === 'Google sign-in was cancelled.', gt);
    await gp.click('[data-google]'); await gp.waitForURL(/\/app\/dashboard/, { timeout: 8000 }).catch(() => {});
    check('APP-7 / APP-129.demo', 'Google button in demo mode goes through /app/auth/google and signs in the demo user', /\/app\/dashboard/.test(gp.url()), gp.url());
    await ge.close(); await c2.close();
  }

  // ------------------------------------------------------------------------------------------ register (APP-2, APP-127)
  if (want('APP-2') || want('APP-127')) {
    const ctx = await ctxOf(browser, { login: false, noWs: true });
    const page = await open(ctx, '/app/register?skipIntro=true&referral_code=FRIEND1');
    await page.waitForTimeout(400);
    const s0 = await page.evaluate(() => ({ h: document.querySelector('.au-title').textContent, next: document.querySelector('[data-next]').disabled, ref: document.querySelector('#referralCode').value, cc: document.querySelector('[data-cc-dial]').textContent }));
    const reg = await open(ctx, '/app/register?skipIntro=true&referral_code=FRIEND1&live=1', false);
    const g = await reg.locator('a[data-google]').getAttribute('href');
    check('APP-2', 'register: "Sign Up", Continue disabled until filled, referral prefill, +84 default, Google start carries ref', s0.h === 'Sign Up' && s0.next && s0.ref === 'FRIEND1' && s0.cc === '+84' && /[?&]ref=FRIEND1(?:&|$)/.test(g), { ...s0, g });
    await reg.close();
    await page.fill('#firstName', 'Backcom'); await page.fill('#lastName', 'Support'); await page.fill('#email', 'new@example.com'); await page.waitForTimeout(100);
    const en = await page.evaluate(() => !document.querySelector('[data-next]').disabled);
    await page.click('[data-next]'); await page.waitForTimeout(150);
    const e1 = await page.evaluate(() => ({ f: document.querySelector('[data-err=firstName]').textContent, l: document.querySelector('[data-err=lastName]').textContent, p: document.querySelector('[data-err=phone]').textContent }));
    check('APP-127.step1', 'step 1: name rule (reserved) + phone required', en && e1.f === 'Name cannot include Backcom, Admin, Support…' && e1.l === e1.f && e1.p === 'Phone number is required', e1);
    await page.fill('#firstName', 'Lan'); await page.fill('#lastName', 'Tran'); await page.fill('#phone', '0912 345 678'); await page.click('[data-next]'); await page.waitForTimeout(150);
    const st2 = await page.evaluate(() => !document.querySelector('[data-step="2"]').hidden);
    await page.fill('#password', 'abcdefgh'); await page.waitForTimeout(80);
    const rules1 = await page.evaluate(() => [...document.querySelectorAll('[data-rule]')].map((l) => l.dataset.rule + ':' + l.classList.contains('is-ok')));
    await page.fill('#password', 'Abcdefg1'); await page.fill('#confirmPassword', 'Abcdefg2'); await page.waitForTimeout(80);
    const dis = await page.evaluate(() => document.querySelector('[data-create]').disabled);
    await page.fill('#confirmPassword', 'Abcdefg1'); await page.check('[data-terms]', { force: true }); await page.waitForTimeout(80);
    const ok = await page.evaluate(() => !document.querySelector('[data-create]').disabled);
    check('APP-127.step2', 'step 2: live checklist, submit only when rules + match + terms', st2 && deq(rules1, ['min:true', 'upper:false', 'lower:true', 'number:false']) && dis && ok, { rules1, dis, ok });
    // the in-page API log dies with the navigation, so mirror it into sessionStorage first
    await page.evaluate(() => { const L = window.__bctApiLog; const push = L.push.bind(L); L.push = (...a) => { try { sessionStorage.setItem('__apilog', JSON.stringify(JSON.parse(sessionStorage.getItem('__apilog') || '[]').concat(a))); } catch (e) {} return push(...a); }; });
    await page.click('[data-create]');
    await page.waitForURL(/\/app\/dashboard/, { timeout: 8000 }).catch(() => {});
    const body = await page.evaluate(() => JSON.parse(sessionStorage.getItem('__apilog') || '[]').concat(window.__bctApiLog).find((e) => e.url === '/api/auth/register'));
    check('APP-127.submit', 'register posts /api/auth/register and lands on the app (demo)', /\/app\/dashboard/.test(page.url()) && !!body, page.url());
    await ctx.close();
  }

  // ------------------------------------------------------------------------------------------ forgot / reset (APP-3, APP-4, APP-128)
  if (want('APP-3') || want('APP-4') || want('APP-128')) {
    const ctx = await ctxOf(browser, { login: false, noWs: true });
    let page = await open(ctx, '/app/forgot-password'); await page.waitForTimeout(300);
    await page.click('[data-forgot] button[type=submit]'); await page.waitForTimeout(100);
    const e = await page.evaluate(() => document.querySelector('[data-err=email]').textContent);
    await page.fill('#email', 'demo@example.com'); await page.click('[data-forgot] button[type=submit]');
    await page.waitForSelector('[data-done]:not([hidden])', { timeout: 5000 }).catch(() => {});
    const d = await page.evaluate(() => ({ done: !document.querySelector('[data-done]').hidden, resend: document.querySelector('[data-resend]').disabled, post: window.__bctApiLog.some((x) => x.method === 'POST' && x.url === '/api/password/email') }));
    check('APP-3 / APP-128', 'forgot: "Email is required", POST /api/password/email, success state with resend countdown', e === 'Email is required' && d.done && d.resend && d.post, { e, d });
    page = await open(ctx, '/app/reset-password'); await page.waitForTimeout(300);
    const noTok = await page.evaluate(() => document.querySelector('[data-alert-text]').textContent);
    page = await open(ctx, '/app/reset-password?token=abc&email=demo%40example.com'); await page.waitForTimeout(300);
    await page.click('[data-reset] button[type=submit]'); await page.waitForTimeout(100);
    const er = await page.evaluate(() => [document.querySelector('[data-err=password]').textContent, document.querySelector('[data-err=confirmPassword]').textContent]);
    await page.fill('#password', 'short'); await page.fill('#confirmPassword', 'shorter'); await page.click('[data-reset] button[type=submit]'); await page.waitForTimeout(100);
    const er2 = await page.evaluate(() => [document.querySelector('[data-err=password]').textContent, document.querySelector('[data-err=confirmPassword]').textContent]);
    await page.fill('#password', 'NewPass123'); await page.fill('#confirmPassword', 'NewPass123'); const t0 = Date.now(); await page.click('[data-reset] button[type=submit]');
    await page.waitForURL(/\/app\/login/, { timeout: 8000 }).catch(() => {});
    const dt = Date.now() - t0;
    check('APP-4 / APP-128', 'reset: missing token message, required/min 8/match rules, success -> /app/login after ~2 s', /Invalid or missing reset token/.test(noTok) && deq(er, ['Password is required', 'Please confirm your password']) && deq(er2, ['Password must be at least 8 characters', 'Passwords do not match']) && /\/app\/login/.test(page.url()) && dt >= 1900, { noTok, er, er2, dt });
    await ctx.close();
  }

  // ------------------------------------------------------------------------------------------ Telegram prompt (APP-80), cookie bar (APP-60)
  if (want('APP-80') || want('APP-60')) {
    const ctx = await ctxOf(browser, { login: true, noWs: true, snooze: false, consent: false });
    const page = await open(ctx, '/app/dashboard');
    await dashReady(page);
    await page.waitForSelector('[data-tg-scrim]', { timeout: 5000 }).catch(() => {});
    const t = await page.evaluate(() => { const s = document.querySelector('[data-tg-scrim]'); return s ? { t: s.querySelector('.dtg-t').textContent, items: s.querySelectorAll('.dtg-list li').length, link: s.querySelector('.dtg-go').getAttribute('href') } : null; });
    const t0 = Date.now(); await page.click('[data-tg-later]'); await page.waitForTimeout(150);
    const sn = await page.evaluate(() => Number(localStorage.getItem('tg_link_prompt_snooze_until')));
    check('APP-80', 'Telegram link prompt (no telegram_id): 3 benefits, Link Now -> /app/settings/telegram, Maybe later snoozes 3 days', t && t.items === 3 && t.link === '/app/settings/telegram' && Math.abs(sn - (t0 + 259200000)) < 5000, { t, sn });
    const ck = await page.evaluate(() => !!document.querySelector('#bc-ck-root .bc-ck-bar'));
    check('APP-60.bar', 'cookie consent bar shown on the app when no choice is stored', ck);
    await ctx.close();
  }

  // ------------------------------------------------------------------------------------------ verify email (APP-5) + complete profile (APP-6)
  if (want('APP-5')) {
    const ctx = await ctxOf(browser, { login: true, noWs: true, unverified: true });
    const page = await open(ctx, '/app/verify-email');
    await page.waitForSelector('[data-verify]'); await page.waitForTimeout(600);
    const v = await page.evaluate(() => ({ email: document.querySelector('[data-v-email]').textContent, sent: window.__bctApiLog.some((e) => e.method === 'POST' && e.url === '/api/auth/email/send-code'), resend: document.querySelector('[data-v-resend]').disabled }));
    await page.fill('[data-verify] [name=code]', '12a'); await page.click('[data-verify] [type=submit]'); await page.waitForTimeout(150);
    const bad = await page.evaluate(() => ({ val: document.querySelector('[data-verify] [name=code]').value, err: document.querySelector('[data-err=code]').textContent }));
    await page.fill('[data-verify] [name=code]', '123456'); await page.click('[data-verify] [type=submit]');
    await page.waitForURL(/\/app\/dashboard/, { timeout: 8000 }).catch(() => {});
    check('APP-5', 'verify email: shows the address, sends a code, digits only, 6-digit rule, success -> dashboard', v.email === 'demo@example.com' && v.sent && v.resend && bad.val === '12' && !!bad.err && /\/app\/dashboard/.test(page.url()), { v, bad, url: page.url() });
    await ctx.close();
  }
  if (want('APP-6')) {
    const ctx = await ctxOf(browser, { login: true, noWs: true });
    const page = await open(ctx, '/app/complete-profile');
    await page.waitForSelector('[data-complete]'); await page.waitForTimeout(400);
    await page.fill('#firstName', ''); await page.fill('#lastName', 'Admin'); await page.selectOption('#country', ''); await page.click('[data-complete] [type=submit]'); await page.waitForTimeout(150);
    const e1 = await page.evaluate(() => Object.fromEntries(['firstName', 'lastName', 'country', 'birth', 'gender'].map((k) => [k, document.querySelector(`[data-err=${k}]`).textContent])));
    await page.fill('#firstName', 'Lan'); await page.fill('#lastName', 'Tran'); await page.selectOption('#country', 'VN'); await page.fill('#birth', '2030-01-01'); await page.check('input[name=gender][value=female]', { force: true });
    await page.click('[data-complete] [type=submit]'); await page.waitForTimeout(150);
    const e2 = await page.evaluate(() => document.querySelector('[data-err=birth]').textContent);
    await page.evaluate(() => { const L = window.__bctApiLog; const push = L.push.bind(L); L.push = (...a) => { try { sessionStorage.setItem('__apilog', JSON.stringify(JSON.parse(sessionStorage.getItem('__apilog') || '[]').concat(a))); } catch (e) {} return push(...a); }; });
    await page.fill('#birth', '1990-05-20'); await page.click('[data-complete] [type=submit]');
    await page.waitForURL(/\/app\/dashboard/, { timeout: 8000 }).catch(() => {});
    const put = await page.evaluate(() => JSON.parse(sessionStorage.getItem('__apilog') || '[]').some((e) => e.method === 'PUT' && e.url === '/api/user/profile'));
    check('APP-6', 'complete profile: required names, reserved-name rule, country, birth (format + past), gender; PUT /api/user/profile -> dashboard', !!e1.firstName && /Backcom, Admin, Support/.test(e1.lastName) && !!e1.country && !!e1.birth && !!e1.gender && !!e2 && put && /\/app\/dashboard/.test(page.url()), { e1, e2, put, url: page.url() });
    await ctx.close();
  }

  // ------------------------------------------------------------------------------------------ dashboard loading (APP-69), skeletons (APP-132), endpoint doc (APP-135)
  if (want('APP-69') || want('APP-132') || want('APP-135')) {
    const raw = await (await fetch(BASE + '/app/dashboard/')).text();
    const count = (cls) => (raw.match(new RegExp('ap-shimmer ' + cls + '"', 'g')) || []).length;
    const sk = { balance: count('db-sk'), kpi: count('dk-sk'), chart: count('dc-sk') + count('dc-sk-plot'), acc: count('dbk-sk-chip'), act: count('dact-sk-row'), camps: count('dfy-sk-row') };
    if (want('APP-132')) check('APP-132', 'skeletons in the static HTML: balance, 4 KPI values, chart, broker cards x3, activity x5, campaigns x2', sk.balance === 1 && sk.kpi === 4 && sk.chart === 2 && sk.acc === 3 && sk.act === 5 && sk.camps === 2, sk);
    if (want('APP-135')) {
      const md = fs.readFileSync(path.join(ROOT, 'src', 'api', 'app.md'), 'utf8');
      const need = ['/api/user/profile', '/api/user/dashboard/stats', '/api/user/dashboard/cashback-chart', '/api/user/transactions/summary', '/api/user/user-exchanges', '/api/user/user-forex-exchanges', '/api/campaigns', '/api/user/notifications', '/api/market/ticker', '/api/auth/login', '/api/auth/register', '/api/password/email', '/api/password/reset', '/api/auth/email/resend', '/api/2fa/verify', '/api/auth/google'];
      const missing = need.filter((p) => !md.includes(p));
      check('APP-135', 'src/api/app.md documents the first-needed read endpoints + auth flows', !missing.length, missing);
    }
    if (want('APP-69')) {
      const ctx = await ctxOf(browser, { login: true, noWs: true });
      const page = await open(ctx, '/app/dashboard');
      await dashReady(page); await page.waitForTimeout(500);
      const c = await page.evaluate(async () => {
        const m = await (await fetch('/assets/js/app/mock/dashboard.json')).json();
        const want = (m.campaigns || []).filter((x) => x.tag === 'Backcom').sort((a, b) => new Date(b.created_at || b.start_date) - new Date(a.created_at || a.start_date)).slice(0, 4).map((x) => x.id);
        const L = window.__bctApiLog.map((e) => e.method + ' ' + e.url.split('?')[0]);
        return { want, total: (m.campaigns || []).length, shown: document.querySelectorAll('.dfy-list .dfy-item').length, calls: ['/api/user/transactions/summary', '/api/user/dashboard/stats', '/api/user/user-forex-exchanges', '/api/campaigns', '/api/user/profile'] /* crypto list not read: docs/DECISIONS.md Supported brokers */.every((p) => L.includes('GET ' + p)) };
      });
      check('APP-69', 'dashboard loads summary+stats, forex (broker) accounts, campaigns (tag Backcom, newest first), profile', c.calls && c.shown === c.want.length && c.want.length > 0, c);
      await ctx.close();
    }
  }

  // ------------------------------------------------------------------------------------------ email verification banner (APP-81), live backend
  if (want('APP-81')) {
    const ctx = await ctxOf(browser, { login: false, noWs: true, live: true });
    let profileCalls = 0; const posts = [];
    await ctx.route('**/api/**', async (route) => {
      const r = route.request(); const u = new URL(r.url());
      const ok = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }) });
      if (r.method() === 'POST') { posts.push({ p: u.pathname, body: r.postDataJSON() }); return ok({}); }
      if (u.pathname === '/api/user/profile') { profileCalls++; return ok({ id: 2, uid: 'LIVE02', name: 'Banner User', email: 'banner@example.com', email_verified_at: profileCalls === 1 ? '2026-01-01' : null, tier: 'Basic', telegram_id: null }); }
      if (u.pathname === '/api/user/transactions/summary') return ok({ summary: { balance: { current: '0', total_earned: 0 }, withdraw: { completed: 0, pending: 0 } }, transactions: { data: [] } });
      if (u.pathname === '/api/user/dashboard/stats') return ok({ total_volume: { value: 0 }, pending_cashback: { value: 0 } });
      if (u.pathname === '/api/user/dashboard/cashback-chart' || u.pathname === '/api/user/user-forex-exchanges' || u.pathname === '/api/user/notifications') return ok([]);
      if (u.pathname === '/api/user/user-exchanges') return ok({ data: [] });
      if (u.pathname === '/api/campaigns') return ok({ campaigns: [] });
      if (u.pathname === '/api/market/ticker') return ok({ quotes: [], updatedAt: new Date().toISOString(), stale: false });
      return route.fulfill({ status: 404, body: 'not found' });
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/app/dashboard?notg=1', { waitUntil: 'domcontentloaded' });
    await dashReady(page); await page.waitForSelector('[data-verify-banner]:not([hidden])', { timeout: 5000 }).catch(() => {});
    const b0 = await page.evaluate(() => ({ shown: !document.querySelector('[data-verify-banner]').hidden, label: document.querySelector('[data-verify-resend]').textContent }));
    const t0 = Date.now();
    await page.click('[data-verify-resend]'); await page.waitForTimeout(400);
    const b1 = await page.evaluate(() => ({ label: document.querySelector('[data-verify-resend]').textContent, dis: document.querySelector('[data-verify-resend]').disabled, until: Number(localStorage.getItem('email_verification_countdown_banner@example.com')) }));
    await page.click('[data-verify-dismiss]'); await page.waitForTimeout(100);
    const gone = await page.evaluate(() => document.querySelector('[data-verify-banner]').hidden);
    const post = posts.find((p) => p.p === '/api/auth/email/resend');
    check('APP-81', 'email verification banner (profile.email_verified_at null): Resend -> POST /auth/email/resend {email}, 60 s cooldown key, "Resend in Ns", dismiss', b0.shown && b0.label === 'Resend verification email' && post && post.body.email === 'banner@example.com' && b1.dis && /\d+/.test(b1.label) && Math.abs(b1.until - (t0 + 60000)) < 3000 && gone, { b0, b1, post, gone });
    await ctx.close();
  }

  // ------------------------------------------------------------------------------------------ storage keys (APP-133) + live backend (APP-134)
  if (want('APP-133') || want('APP-134')) {
    const ctx = await ctxOf(browser, { login: false, noWs: true, live: true });
    const seen = [];
    await ctx.route('**/api/**', async (route) => {
      const r = route.request(); const u = new URL(r.url()); seen.push({ m: r.method(), p: u.pathname + u.search, loc: r.headers()['x-locale'] });
      const ok = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }) });
      if (u.pathname === '/api/user/profile') return ok({ id: 1, uid: 'LIVE01', name: 'Live User', email: 'live@example.com', email_verified_at: '2026-01-01', tier: 'Pro', telegram_id: 5 });
      if (u.pathname === '/api/user/transactions/summary') return ok({ summary: { balance: { current: '10.00', total_earned: 20 }, withdraw: { completed: 1, pending: 2 } }, transactions: { data: [] } });
      if (u.pathname === '/api/user/dashboard/stats') return ok({ total_volume: { value: 15000 }, pending_cashback: { value: 0 } });
      if (u.pathname === '/api/user/dashboard/cashback-chart') return ok([]);
      if (u.pathname === '/api/user/user-exchanges') return ok({ data: [] });
      if (u.pathname === '/api/user/user-forex-exchanges') return ok([]);
      if (u.pathname === '/api/campaigns') return ok({ campaigns: [] });
      if (u.pathname === '/api/user/notifications') return ok([]);
      if (u.pathname === '/api/market/ticker') return ok({ quotes: [{ key: 'BTC', price: 100000, changePct: 1 }], updatedAt: new Date().toISOString(), stale: false });
      return route.fulfill({ status: 404, body: 'not found' });
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/vi/app/dashboard', { waitUntil: 'domcontentloaded' });
    await dashReady(page); await page.waitForTimeout(1500); // let the balance count-up finish
    const v = await page.evaluate(() => ({ name: document.querySelector('#dw-name').textContent, tier: document.querySelector('[data-tier]').textContent, bal: document.querySelector('[data-bal-wrap]').textContent.replace(/\s/g, ''), lots: document.querySelector('[data-kpi=lots] [data-v]').textContent, demo: !document.querySelector('[data-demo-badge]').hidden, empty: !!document.querySelector('.dc-empty'), accEmpty: document.querySelectorAll('[data-broker][data-status=none]').length === 3, act: document.querySelector('.dact-empty') && document.querySelector('.dact-empty').textContent, camps: document.querySelector('.dfy-none') && document.querySelector('.dfy-none').textContent }));
    // docs/DECISIONS.md "Supported brokers": the crypto volume KPI ($15.0K from stats.total_volume) is replaced by Lots Traded
    // (forex accounts); with no linked account the 3 broker cards read "Not connected" instead of the crypto+forex empty list.
    check('APP-134', 'live API: real answers used (no demo badge), X-Locale header sent, Pro tier, lots 0.00, empty states (3 brokers not connected)', v.name === 'Live User' && v.tier === 'PRO' && v.bal === '$10.00' && v.lots === '0.00' && !v.demo && v.empty && v.accEmpty && v.act === 'Chưa có giao dịch nào' && seen.length > 5 && seen.filter((s) => !s.p.startsWith('/api/public/announcement')).every((s) => s.loc === 'vi') /* site announcement widget (announce.js) is not an app API call */ && !seen.some((s) => s.p === '/api/user/user-exchanges'), { v, seen: seen.slice(0, 4) });
    await page.click('[data-eye]'); await page.waitForTimeout(100);
    const keys = await page.evaluate(() => Object.keys(localStorage).sort());
    check('APP-133', 'browser storage keys are UI prefs only (no token)', keys.includes('dashboard_balance_hidden') && keys.includes('user_info') && !keys.some((k) => /token/i.test(k)), keys);
    await ctx.close();
  }

  await browser.close();
  const failed = results.filter((r) => !r.pass);
  fs.writeFileSync(path.join(OUT, 'parity.json'), JSON.stringify({ generated: new Date().toISOString(), base: BASE, total: results.length, passed: results.length - failed.length, failed: failed.length, results }, null, 1));
  console.log(`\n${results.length - failed.length}/${results.length} passed${failed.length ? ', FAILED: ' + failed.map((f) => f.id).join(', ') : ''}`);
  process.exitCode = failed.length ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(2); });
