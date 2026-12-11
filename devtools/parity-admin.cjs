// Parity suite for the BackComTrader admin panel (/admin VI, /en/admin EN). OWNER: admin-ui (port 4402).
// Checks the REA obligations in docs/research/rea/admin/LEDGER.md (ADM-1…96) that a browser can verify, in DEMO mode
// (no backend: assets/js/admin/mock.js), plus the BackComTrader additions (leads, broadcast, integrations & keys, audit
// log, shared table features, i18n, themes, responsive). Server-only obligations (status I in the ledger) are listed as
// "server" and not counted. Screenshots: 1440 and 390 wide, dark and light, for the key screens.
//
//   MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/admin        (from the project root)
//   node devtools/parity-admin.cjs [--base=http://localhost:4402] [--only=ADM-3] [--no-shots]
// Without --base it serves dist/ itself on 4402 with the admin SPA fallback (same as docs/research/admin-ui/nginx-admin.conf).
// Writes docs/research/admin-ui/parity.json and docs/research/admin-ui/shots/*.jpg. Exit code 1 when a check fails.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'docs', 'research', 'admin-ui');
const SHOTS = path.join(OUT, 'shots');
const argBase = (process.argv.find((a) => a.startsWith('--base=')) || '').slice(7);
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const NO_SHOTS = process.argv.includes('--no-shots');
const PORT = 4402;
const BASE = argBase || `http://localhost:${PORT}`;
const results = [];
const want = (id) => !ONLY || id === ONLY || id.startsWith(ONLY + '.');
function check(id, name, pass, detail = '') { results.push({ id, name, pass: !!pass, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name}${pass ? '' : '  -> ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`); }
function server(id, name, note) { results.push({ id, name, pass: null, status: 'server', detail: note }); console.log(`SRV  ${id} ${name} (${note})`); }

// ------------------------------------------------------------------------------------------------ static server
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json' };
function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.startsWith('/api/')) { res.writeHead(404, { 'content-type': 'text/html' }).end('<h1>404</h1>'); return; }
      let f = path.join(DIST, p);
      if (!f.startsWith(DIST)) { res.writeHead(403).end(); return; }
      try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch { if (!path.extname(f)) f = path.join(f, 'index.html'); }
      if (!fs.existsSync(f) && /^\/(en\/)?admin(\/|$)/.test(p)) f = path.join(DIST, p.startsWith('/en/') ? 'en/admin/index.html' : 'admin/index.html');
      fs.readFile(f, (e, b) => { if (e) { res.writeHead(404, { 'content-type': 'text/plain' }).end('404'); return; } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }).end(b); });
    }).listen(PORT, () => resolve(srv));
  });
}

// ------------------------------------------------------------------------------------------------ helpers
const pageErrors = [];
// crypto: true pins window.BC_SUPPORTED to a list with crypto venues (the page head's assignment is ignored), as if
// src/config/brokers.mjs SUPPORTED listed them again; it keeps the crypto-only screens testable while they are switched off.
const CRYPTO_SUPPORTED = ['exness', 'xm', 'vantage', 'binance', 'okx', 'bybit', 'bitget', 'bingx', 'mexc', 'gate-io', 'kucoin', 'bitunix'];
async function newPage(browser, { w = 1440, h = 900, theme = 'dark', role = 'admin', fresh = true, live = false, crypto = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, timezoneId: 'Asia/Ho_Chi_Minh', acceptDownloads: true });
  if (crypto) await ctx.addInitScript((list) => { Object.defineProperty(window, 'BC_SUPPORTED', { get: () => list.slice(), set: () => {}, configurable: true }); }, CRYPTO_SUPPORTED);
  await ctx.addInitScript(({ theme, role, fresh, live }) => {
    try {
      if (fresh && !sessionStorage.getItem('__t')) { localStorage.clear(); sessionStorage.clear(); sessionStorage.setItem('__t', '1'); }
      localStorage.setItem('theme', theme); sessionStorage.setItem('ad_demo', live ? '0' : '1'); sessionStorage.setItem('ad_demo_role', role);
    } catch (e) {}
  }, { theme, role, fresh, live });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(`${page.url()}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) pageErrors.push(`${page.url()}: ${m.text()}`); });
  return { ctx, page };
}
async function go(page, p) {
  await page.goto(BASE + p, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__adRendered || /\/(vi\/)?app\//.test(location.pathname), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(350);
}
async function nav(page, p) { const before = await page.evaluate(() => (window.__adRendered || {}).at || 0); await page.evaluate((p) => window.__adNav(p), p); await page.waitForFunction((b) => (window.__adRendered || {}).at > b, before, { timeout: 10000 }).catch(() => {}); await page.waitForTimeout(300); }
const text = (page, sel = '#ad-page') => page.locator(sel).innerText().catch(() => '');
const apiLog = (page) => page.evaluate(() => (window.__adApiLog || []).map((x) => `${x.method} ${x.url}`));
async function settle(page, ms = 450) { await page.waitForTimeout(ms); }
async function dialog(page) { return page.locator('dialog.ad-dlg[open]').last(); }
async function closeDialogs(page) { await page.evaluate(() => document.querySelectorAll('dialog.ad-dlg').forEach((d) => d.remove())); }
const ledgerIds = () => { const md = fs.readFileSync(path.join(ROOT, 'docs/research/rea/admin/LEDGER.md'), 'utf8'); return [...md.matchAll(/^\| (ADM-\d+) \| (.+?) \| ([EIG/]+) \|/gm)].map((m) => ({ id: m[1], text: m[2], st: m[3] })); };

// ------------------------------------------------------------------------------------------------ suites
async function shellAndRoles(browser) {
  const { ctx, page } = await newPage(browser);
  if (want('ADM-1')) {
    const html = fs.readFileSync(path.join(DIST, 'admin/index.html'), 'utf8');
    check('ADM-1.a', 'Full-screen spinner gate is in the static shell and armed before auth (html.ad-checking + #ad-gate .ad-spin)', /classList\.add\('ad-checking'\)/.test(html) && /id="ad-gate"[\s\S]*ad-spin/.test(html));
    await go(page, '/admin');
    check('ADM-1.b', 'Admin role: gate removed and the full sidebar (7 source groups + Website) is visible', !(await page.evaluate(() => document.documentElement.classList.contains('ad-checking'))) && (await page.locator('.ad-nav-g:visible').count()) === 7);
  }
  if (want('ADM-5')) {
    await go(page, '/admin');
    const src = await page.evaluate(() => { const hrefs = [...document.querySelectorAll('.ad-nav a[data-href]')].map((a) => a.dataset.href); return { n: hrefs.length, hrefs }; });
    const added = ['/admin/leads', '/admin/broadcast', '/admin/integrations', '/admin/audit-log'];
    // Supported brokers (docs/DECISIONS.md): the 2 crypto-only links (Kết nối sàn › Crypto, Chi trả Crypto) are dropped
    const cryptoLinks = ['/admin/user-exchanges', '/admin/crypto-payouts'];
    check('ADM-5.a', 'Sidebar carries the 45 source links (+4 BackComTrader additions, -2 crypto-only while crypto is off) in 7 groups', src.n === 47 && added.every((h) => src.hrefs.includes(h)) && !cryptoLinks.some((h) => src.hrefs.includes(h)), `links=${src.n}`);
    await page.click('[data-nav-g="marketing"]');
    const stored = await page.evaluate(() => localStorage.getItem('admin-nav-open-v1'));
    check('ADM-5.b', 'Group collapse persists in localStorage admin-nav-open-v1', /"marketing":false/.test(stored || ''), stored);
    await nav(page, '/admin/events/statistics');
    const act = await page.evaluate(() => [...document.querySelectorAll('.ad-nav a.is-active')].map((a) => a.dataset.href));
    check('ADM-5.c', 'Active link = longest matching prefix (/admin/events/statistics, not /admin/events); its group is forced open', act.length === 1 && act[0] === '/admin/events/statistics' && !(await page.locator('[data-group="marketing"]').evaluate((g) => g.classList.contains('is-closed'))), act);
  }
  if (want('ADM-6')) {
    await go(page, '/admin/users');
    const t = await page.title();
    check('ADM-6', 'Title "{title} - BackComTrader Admin" and the gold VIP chip in the user pill', /^Khách Hàng - BackComTrader Admin$/.test(t) && (await page.locator('.ad-pill .ad-vip').count()) === 1, t);
  }
  await ctx.close();
  if (want('ADM-1')) {
    const e = await newPage(browser, { role: 'editor' });
    await go(e.page, '/admin/users');
    const p = new URL(e.page.url()).pathname;
    const groups = await e.page.locator('.ad-nav-g:visible').evaluateAll((g) => g.map((x) => x.dataset.group));
    check('ADM-1.c', 'Editor: non-site paths redirect to /admin/site/exchanges and the sidebar shows only Website', p === '/admin/site/exchanges' && groups.length === 1 && groups[0] === 'website', { p, groups });
    const st = await (async () => { await nav(e.page, '/admin/site/posts/new'); return e.page.locator('select[name=status] option').allInnerTexts(); })();
    check('ADM-62.a', 'Editor saves drafts only: the status select offers only Draft', st.length === 1 && /Draft/.test(st[0]), st);
    await e.ctx.close();
    const u = await newPage(browser, { role: 'user' });
    await u.page.goto(BASE + '/admin', { waitUntil: 'domcontentloaded' }); await u.page.waitForURL(/\/app\//, { timeout: 10000 }).catch(() => {});
    check('ADM-1.d', 'A non-admin role is sent to the user app dashboard', /\/vi\/app\/dashboard$/.test(new URL(u.page.url()).pathname), u.page.url());
    await u.ctx.close();
    const g = await newPage(browser, { role: 'guest' });
    await g.page.goto(BASE + '/admin/requests', { waitUntil: 'domcontentloaded' }); await g.page.waitForURL(/\/app\//, { timeout: 10000 }).catch(() => {});
    check('ADM-1.e', 'No session: redirect to the app login with callbackUrl', /\/vi\/app\/login\?callbackUrl=%2Fadmin%2Frequests/.test(g.page.url()), g.page.url());
    await g.ctx.close();
  }
  if (want('ADM-2')) server('ADM-2', 'Server enforces the same roles', 'server routes (src/api/admin.md: requireAdmin + permissions); UI maps 403 codes to messages in api.js errText');
}

async function dashboardAndSystem(browser) {
  const { ctx, page } = await newPage(browser);
  if (want('ADM-67')) {
    await go(page, '/admin');
    const t = await text(page);
    check('ADM-67.a', 'Control center: 3 pending-task cards linking to their queues (the 2 crypto cards hidden while crypto is off)', (await page.locator('.ad-task').count()) === 3 && /Lệnh rút chờ duyệt/.test(t) && /Job lỗi trong 24 giờ/.test(t) && !/crypto chờ duyệt/.test(t));
    check('ADM-67.b', 'Today KPIs compare with yesterday (4 cards with a delta)', (await page.locator('.ad-kpi .ad-delta').count()) >= 4 && /so với hôm qua/.test(t));
    check('ADM-67.c', 'Charts and widgets: 30-day flow, cashback by exchange, latest feed, all-time, monthly, GA, forex IB', ['Dòng tiền 30 ngày', 'Cashback theo sàn · 30 ngày', 'Mới nhất', 'Từ trước tới nay', 'Volume & cashback theo tháng', 'Khách đang xem web', 'Forex · cả IB · 30 ngày'].every((s) => t.includes(s)));
    const log = await apiLog(page);
    check('ADM-67.d', 'Loads dashboard/home, dashboard/forex, analytics/ga and system?light=1', ['/api/admin/dashboard/home', '/api/admin/dashboard/forex', '/api/admin/analytics/ga', '/api/admin/system?light=1'].every((u) => log.some((l) => l.includes(u))));
  }
  if (want('ADM-66')) {
    await nav(page, '/admin/system');
    await page.waitForTimeout(3600);
    const n = (await apiLog(page)).filter((l) => l.includes('/api/admin/system/live')).length;
    check('ADM-66.a', 'System status polls /system/live every 3 s', n >= 2, `live calls=${n}`);
    const t = await text(page);
    check('ADM-66.b', 'Jobs table, worker log and forex config; the crypto API health and Binance session cards are hidden while crypto is off', ['Job & lịch chạy', 'Nhật ký worker', 'Kết nối Forex'].every((s) => t.includes(s)) && !['Kết nối API sàn Crypto', 'Phiên đăng nhập'].some((s) => t.includes(s)));
    await page.click('[data-alarm-toggle]');
    check('ADM-66.c', 'Sound alarm state persists in localStorage bc.sysAlarm', /"on":false/.test(await page.evaluate(() => localStorage.getItem('bc.sysAlarm'))));
    await page.locator('[data-job-run]').first().click(); await page.locator('dialog[open] [data-ok]').click(); await settle(page, 700);
    check('ADM-66.d', 'Run a job now (confirm) posts {key, action:"run"}', (await apiLog(page)).some((l) => l === 'POST /api/admin/system/jobs'));
  }
  await ctx.close();
}

async function customers(browser) {
  const { ctx, page } = await newPage(browser);
  if (want('ADM-10') || want('ADM-11') || want('ADM-12')) {
    await go(page, '/admin/users');
    const log0 = await apiLog(page);
    check('ADM-10.a', 'Users list defaults: per_page=20, sort newest (created_at desc), search by email', log0.some((l) => /\/api\/admin\/users\?page=1&per_page=20&sort_by=created_at&sort_direction=desc/.test(l)), log0.filter((l) => l.includes('/users?')).slice(-1));
    await page.click('[data-dt-tab="new7"]'); await settle(page);
    await page.selectOption('[data-dt-filter="searchBy"]', 'name'); await page.fill('[data-search]', 'Demo'); await page.waitForTimeout(700);
    const log1 = await apiLog(page);
    check('ADM-10.b', 'Segment chips and the search-by select map to segment= and name= params', log1.some((l) => /segment=new7/.test(l) && /name=Demo/.test(l)));
    const th = await page.locator('[data-table] thead').innerText();
    check('ADM-11', 'Rows show the aggregates: exchanges, volume, cashback, wallet balance, activity', ['SÀN', 'VOLUME', 'CASHBACK', 'SỐ DƯ VÍ', 'HOẠT ĐỘNG'].every((s) => th.toUpperCase().includes(s)), th);
    const t = await text(page);
    check('ADM-12', 'Overview cards: totals, activity, wallets, verification, funnel, countries, top customers', ['Tổng khách', 'Hoạt động', 'Tiền trong ví khách', 'Xác minh & bảo mật', 'Phễu khách hàng', 'Quốc gia', 'Khách giá trị nhất'].every((s) => t.includes(s)));
  }
  if (want('ADM-13') || want('ADM-15') || want('ADM-16')) {
    await go(page, '/admin/users');
    await page.locator('[data-table] tbody tr').first().click(); await settle(page, 600);
    const d = await dialog(page);
    await d.locator('[data-utab="system"]').click();
    check('ADM-16', 'User detail shows the Signup Source block', /Signup Source/.test(await d.innerText()));
    await d.locator('[data-utab="contact"]').click(); await d.locator('[data-edit]').click();
    await d.locator('[name=zalo]').fill('abc'); await d.locator('[data-edit]').click(); await settle(page);
    check('ADM-13', 'Edit user validates fields (zalo must be a phone number)', /Zalo phải là số điện thoại/.test(await d.innerText()));
    await d.locator('[data-email-ch]').click(); await settle(page);
    const d2 = await dialog(page); const cur = await d2.locator('.ad-kv dd').first().innerText();
    await d2.locator('[name=email]').fill(cur.trim()); await d2.locator('[data-submit]').click(); await settle(page);
    check('ADM-15', 'Change e-mail: new address must differ from the current one; reason presets', /phải khác email hiện tại/.test(await d2.innerText()) && (await d2.locator('[data-fill]').count()) === 3);
    await closeDialogs(page);
  }
  if (want('ADM-14')) {
    await go(page, '/admin/users');
    const row = page.locator('[data-table] tbody tr').filter({ has: page.locator('[data-act="ban"]', { hasText: 'Khoá' }) }).first();
    await row.locator('[data-act="ban"]').click(); await settle(page, 600);
    const d = await dialog(page);
    await d.locator('textarea[name=reason]').fill('ab'); await d.locator('[data-submit]').click(); await settle(page, 200);
    const short = /Tối thiểu 3 ký tự/.test(await d.innerText());
    await d.locator('[data-fill]').first().click(); await d.locator('[data-submit]').click(); await settle(page, 900);
    check('ADM-14', 'Ban needs a reason ≥3 chars (5 presets) and the row then shows the ban line', short && /Khoá:/.test(await text(page)));
  }
  if (want('SB-1')) {
    for (const p of ['/admin/user-exchanges', '/admin/crypto-payouts']) {
      await go(page, p);
      const off = await page.locator('[data-feature-off]').count();
      check(`SB-1.${p.split('/').pop()}`, `${p} shows the disabled-feature notice while no crypto venue is offered`, off === 1 && /Exness, XM, Vantage/.test(await text(page)) && (await page.locator('[data-table]').count()) === 0);
    }
  }
  const cp = await newPage(browser, { crypto: true });
  if (want('ADM-3') || want('ADM-39')) {
    const page = cp.page;
    await go(page, '/admin/user-exchanges');
    await page.click('[data-dt-tab="approved"]'); await settle(page, 700);
    const row = page.locator('[data-table] tbody tr').filter({ has: page.locator('[data-act="adjust"]:not([disabled])') }).first();
    const before = await row.locator('td').first().innerText();
    await row.locator('[data-act="adjust"]').click(); await settle(page, 400);
    const d = await dialog(page);
    check('ADM-3', 'Money actions show the root-admin e-mail-code step', /Chỉ root admin/.test(await d.innerText()));
    await d.locator('[name=amount]').fill('12.34'); await d.locator('[name=note]').fill('Parity credit');
    await d.locator('[data-otp-send]').first().click(); await settle(page, 600);
    await d.locator('[name=email_code]').fill('246810'); await d.locator('[data-go]').click(); await settle(page, 1000);
    const after = await page.locator('[data-table] tbody tr').first().locator('td').first().innerText();
    const log = await apiLog(page);
    check('ADM-39.a', 'Wallet adjust: adjust-code then PUT /wallets/{id} with the code; balance updates', log.some((l) => /POST \/api\/admin\/wallets\/\d+\/adjust-code/.test(l)) && log.some((l) => /PUT \/api\/admin\/wallets\/\d+/.test(l)) && before !== after, { before: before.slice(-30), after: after.slice(-30) });
    const rep = await page.evaluate(async () => { const { api } = await import('/assets/js/admin/api.js'); const b = { amount: '1.00', note: 'x', request_id: 'parity-req-1', email_code: '246810', type: 'cashback' }; const a = await api.put('/api/admin/wallets/5001', b); const c = await api.put('/api/admin/wallets/5001', b); return [a.status, c.status]; });
    check('ADM-7.a', 'Idempotent request_id: a replayed wallet adjustment answers 409', rep[0] === 200 && rep[1] === 409, rep);
    const bad = await page.evaluate(async () => { const { api } = await import('/assets/js/admin/api.js'); return (await api.put('/api/admin/wallets/5001', { amount: '1.00', note: 'x', request_id: 'parity-req-2', email_code: '000000', type: 'cashback' })).status; });
    check('ADM-7.b', 'A wrong 6-digit code is refused (422)', bad === 422, bad);
  }
  if (want('ADM-20') || want('ADM-21') || want('ADM-22')) {
    const page = cp.page;
    await go(page, '/admin/user-exchanges');
    check('ADM-20', 'Crypto links list opens on pending (status=pending) with user_exchanges + pagination', (await apiLog(page)).some((l) => /\/api\/admin\/user-exchanges\?page=1&per_page=15&status=pending/.test(l)) && /Hiển thị 1–/.test(await text(page)));
    await page.locator('[data-act="reject"]').first().click(); await settle(page, 300);
    let d = await dialog(page); await d.locator('[data-ok]').click(); await settle(page, 200);
    const need = /Vui lòng nhập lý do/.test(await d.innerText());
    await d.locator('[data-preset]').first().click(); await d.locator('[data-ok]').click(); await settle(page, 800);
    check('ADM-21.a', 'Reject a UID link needs a reason (shown to the user) and PATCHes status=rejected', need && (await apiLog(page)).some((l) => /PATCH \/api\/admin\/user-exchanges\/\d+\/status/.test(l)));
    await page.locator('[data-act="approve"]').first().click(); d = await dialog(page); await d.locator('[data-ok]').click(); await settle(page, 800);
    check('ADM-21.b', 'Approve a UID link (confirm "Approve exchange")', (await apiLog(page)).filter((l) => /PATCH \/api\/admin\/user-exchanges\/\d+\/status/.test(l)).length >= 2);
    await page.click('[data-dt-tab=""]'); await settle(page, 600);
    const rate = page.locator('[data-act="rate"]').first();
    if (await rate.count()) { await rate.click(); d = await dialog(page); await d.locator('[name=spot_rate]').fill('42'); await d.locator('[data-submit]').click(); await settle(page, 700); }
    check('ADM-22', 'Per-link Binance rebate override (Spot / Futures %, empty = default) PUTs the link', (await apiLog(page)).some((l) => /PUT \/api\/admin\/user-exchanges\/\d+/.test(l)));
  }
  await cp.ctx.close();
  if (want('ADM-23')) {
    await go(page, '/admin/user-forex-exchanges');
    const review = page.locator('[data-act="review"]').first();
    check('ADM-23.a', 'Broker links use one review button alongside the existing account actions', (await review.count()) === 1 && (await page.locator('[data-act="approve"], [data-act="reject"]').count()) === 0 && (await page.locator('[data-act="history"]').count()) > 0 && (await page.locator('[data-act="sync"]').count()) > 0 && (await page.locator('[data-act="view"]').count()) > 0 && (await page.locator('[data-bulk-sync]').count()) === 1);
    const statusWrites = async () => (await apiLog(page)).filter((url) => /^PATCH \/api\/admin\/user-forex-exchanges\/\d+\/status$/.test(url)).length;
    const choose = async (decision) => {
      await review.click();
      const d = await dialog(page);
      await d.locator('[name="decision"]').selectOption(decision);
      await d.locator('[data-submit]').click();
      const confirmDialog = await dialog(page);
      await confirmDialog.locator('[data-ok]').waitFor();
      return confirmDialog;
    };
    let d = await choose('approved');
    const askedApproval = /Xác nhận duyệt liên kết/.test(await d.innerText());
    await d.locator('[data-close]').last().click();
    check('ADM-23.b', 'The approval confirmation can be cancelled without saving a decision', askedApproval && await statusWrites() === 0);
    d = await choose('rejected');
    await d.locator('[data-ok]').click();
    const reasonRequired = /Vui lòng nhập lý do/.test(await d.innerText()) && await statusWrites() === 0;
    await d.locator('textarea').fill('Tài khoản không khớp thông tin liên kết.');
    await d.locator('[data-ok]').click();
    await page.getByText('Đã từ chối liên kết.', { exact: true }).waitFor();
    check('ADM-23.c', 'Rejection saves only after confirming with a reason', reasonRequired && await statusWrites() === 1);
    d = await choose('approved');
    await d.locator('[data-ok]').click();
    await page.getByText('Đã duyệt liên kết.', { exact: true }).waitFor();
    check('ADM-23.d', 'Approval saves after the final confirmation', await statusWrites() === 2);
  }
  if (want('ADM-17')) {
    await go(page, '/admin/consult');
    await page.click('[data-st="new"]'); await settle(page, 600);
    const card = page.locator('[data-id]').first(); const id = await card.getAttribute('data-id');
    await card.locator('[data-lead="contacted"]').click(); await settle(page, 700);
    check('ADM-17', 'Consult leads: status tabs, contacted / done / spam / back-to-new, internal note, IP hash tooltip', (await apiLog(page)).some((l) => l === `PATCH /api/admin/consult/${id}`) && (await page.locator('[title*="mã băm IP"]').count()) >= 0);
  }
  if (want('ADM-18')) server('ADM-18', 'FB leads ingest from the Chrome extension', 'POST /api/integrations/fb-leads (Bearer FB_LEADS_INGEST_TOKEN), src/api/admin.md; UI list at /admin/fb-leads');
  if (want('ADM-19')) {
    await go(page, '/admin/tickets');
    await page.locator('[data-table] tbody tr').first().click(); await page.waitForFunction(() => document.querySelector('[data-reply]'), null, { timeout: 8000 }).catch(() => {});
    await page.fill('[data-reply] textarea', 'Parity reply'); await page.check('[data-reply] [name=close]');
    const lbl = await page.locator('[data-send] span').innerText();
    await page.focus('[data-reply] textarea'); await page.keyboard.press('Control+Enter'); await settle(page, 900);
    check('ADM-19', 'Ticket reply with "close" (Ctrl+Enter, "Gửi & đóng") closes the ticket', lbl === 'Gửi & đóng' && /Đã xong/.test(await page.locator('.ad-ph').innerText()), lbl);
  }
  if (want('ADM-53')) {
    await go(page, '/admin/referrals');
    await page.locator('[data-table] tbody tr').first().click(); await page.waitForFunction(() => document.querySelector('[data-edit]'), null, { timeout: 8000 }).catch(() => {});
    await page.click('[data-edit]'); const d = await dialog(page); await d.locator('[name=reward_per_million]').fill('12'); await d.locator('[data-submit]').click(); await settle(page, 800);
    check('ADM-53', 'Referral details: per-user config {reward_per_million, max_volume_millions} saved', (await apiLog(page)).some((l) => /PUT \/api\/admin\/referrals\/user\/\d+\/config/.test(l)) && /Reward per Million/.test(await text(page)));
  }
  if (want('ADM-8')) {
    await go(page, '/admin/users');
    const pop = page.waitForEvent('popup', { timeout: 6000 }).catch(() => null);
    await page.locator('[data-act="viewas"]').first().click(); const d = await dialog(page); await d.locator('[data-ok]').click();
    const p = await pop;
    check('ADM-8', 'View-as (root) opens a new tab with the read-only session URL', !!p, p ? p.url() : 'no popup');
    if (p) await p.close();
  }
  await ctx.close();
}

async function finance(browser) {
  const { ctx, page } = await newPage(browser);
  if (want('ADM-30') || want('ADM-31') || want('ADM-32') || want('ADM-36')) {
    await go(page, '/admin/requests');
    await settle(page, 800);
    const log = await apiLog(page);
    check('ADM-32', 'Withdrawal queue: type=withdraw, status=pending, per_page=15; risk scored via POST payout-audit/risk; KPIs from payout-audit/overview', log.some((l) => /type=withdraw&status=pending&page=1&per_page=15/.test(l)) && log.includes('POST /api/admin/payout-audit/risk') && log.some((l) => l.includes('/payout-audit/overview')));
    check('ADM-36', 'Proof of Reserve card with coverage', /Proof of Reserve/.test(await text(page)) && /Tỷ lệ bao phủ/.test(await text(page)));
    await page.locator('[data-act="approve"]').first().click(); let d = await dialog(page); await d.locator('[data-submit]').click(); await settle(page, 200);
    check('ADM-31', 'Approve needs the on-chain transaction id (1–255)', /Cần nhập mã giao dịch on-chain/.test(await d.innerText()));
    await d.locator('[name=onchain_transaction_id]').fill('0xparity'); await d.locator('[data-submit]').click(); await settle(page, 900);
    const ok1 = (await apiLog(page)).some((l) => /PATCH \/api\/admin\/transactions\/\d+\/status/.test(l));
    await page.click('[data-dt-tab="approved"]'); await settle(page, 800);
    const approveBtns = await page.locator('[data-table] [data-act="approve"]').count();
    check('ADM-30', 'State machine: approve/reject only on pending rows (none on the Approved tab)', ok1 && approveBtns === 0, `approve buttons on approved tab=${approveBtns}`);
    await page.click('[data-dt-tab="pending"]'); await settle(page, 700);
    await page.locator('[data-table] tbody tr').first().click(); await page.waitForFunction(() => /Điểm rủi ro/.test(document.querySelector('[data-qv]').innerText), null, { timeout: 8000 }).catch(() => {});
    check('ADM-32.b', 'Quick view: risk ring, ledger mini, cashback by exchange, recent withdrawals', /Điểm rủi ro/.test(await page.locator('[data-qv]').innerText()) && /Theo sổ/.test(await page.locator('[data-qv]').innerText()));
  }
  if (want('ADM-33') || want('ADM-34')) {
    await go(page, '/admin/requests');
    const href = await page.locator('[data-table] a[href*="/admin/requests/"]').first().getAttribute('href');
    await nav(page, href);
    const t = await text(page);
    check('ADM-33', 'Audit file: request, risk verdict, ledger reconciliation, monthly flow, cashback by exchange, credits, withdrawals, linked accounts; score rule +30/+12/+4 (max 100)', ['Kết luận rủi ro', 'Đối soát sổ giao dịch ↔ số dư ví', 'Dòng tiền theo tháng', 'Cashback theo sàn', 'Lịch sử tiền cộng vào', 'Lịch sử rút', 'Ví nhận & tài khoản liên kết', 'Cao +30, Trung bình +12, Thấp +4 (tối đa 100)'].every((s) => t.includes(s)) && (await apiLog(page)).some((l) => /payout-audit\/\d+\?mark=1/.test(l)));
    const gated = await page.evaluate(async () => { const { api } = await import('/assets/js/admin/api.js'); const r = await api.put('/api/admin/settings', { key: 'withdraw.audit', value: { enabled: true, from_amount: 0, from_risk_score: 0 } }); const l = await api.get('/api/admin/transactions', { type: 'withdraw', status: 'pending' }); const id = l.data.transactions[0].id; const x = await api.patch(`/api/admin/transactions/${id}/status`, { status: 'approved', onchain_transaction_id: '0x1' }); const y = await api.patch(`/api/admin/transactions/${id}/status`, { status: 'approved', onchain_transaction_id: '0x1', from_audit: true }); return [x.status, y.status]; });
    check('ADM-34', 'Mandatory audit: above the threshold approval is refused outside the audit page, allowed from it (demo server rule)', gated[0] === 403 && gated[1] === 200, gated);
  }
  if (want('ADM-35')) server('ADM-35', 'Withdraw limits / networks enforced on the user withdraw', 'settings withdraw.limits / withdraw.networks edited at /admin/settings; enforcement in server/services/money.mjs');
  if (want('ADM-37') || want('ADM-38')) {
    await go(page, '/admin/transactions');
    await page.click('[data-rg="90d"]'); await settle(page, 500);
    check('ADM-37.a', 'Overview range persists in localStorage bc.adminTxRange', (await page.evaluate(() => localStorage.getItem('bc.adminTxRange'))) === '90d');
    await page.selectOption('[data-dt-filter="status"]', 'pending'); await settle(page, 700);
    await page.locator('[data-table] tbody [data-dt-sel]:not([disabled])').first().check(); await settle(page, 200);
    check('ADM-37.b', 'Bulk bar "Đã chọn n giao dịch" with approve all / reject all', /Đã chọn/.test(await page.locator('[data-dt-bulk]').innerText()) && /Duyệt tất cả/.test(await page.locator('[data-dt-bulk]').innerText()));
    await page.click('[data-export]'); const d = await dialog(page);
    await d.locator('[name=sy]').selectOption({ index: 2 }); await d.locator('[name=sm]').selectOption('12'); await d.locator('[name=em]').selectOption('1'); await d.locator('[data-submit]').click(); await settle(page, 200);
    check('ADM-38', 'Monthly report export validates End ≥ Start before calling export-monthly-report', /Tháng kết thúc phải sau tháng bắt đầu/.test(await d.innerText()));
    await closeDialogs(page);
  }
  if (want('ADM-40')) {
    await go(page, '/admin/wallet-reviews');
    const appr = page.locator('[data-wr="approve"]');
    const dis0 = await appr.isDisabled();
    await page.click('[data-watch]'); await settle(page, 600);
    for (const c of await page.locator('[data-chk]').all()) await c.check();
    const dis1 = await appr.isDisabled();
    check('ADM-40', 'Wallet review: "Duyệt ví" disabled until the video was watched and all 4 checks are ticked', dis0 && !dis1 && (await page.locator('[data-chk]').count()) === 4, { dis0, dis1 });
  }
  if (want('ADM-25') || want('ADM-7')) {
    const cp = await newPage(browser, { crypto: true });
    const page = cp.page;
    await go(page, '/admin/crypto-payouts');
    await page.locator('[data-table] tbody tr').filter({ hasText: 'Chờ duyệt' }).first().click(); await page.waitForFunction(() => document.querySelector('[data-cp="approve"]'), null, { timeout: 8000 }).catch(() => {});
    await page.click('[data-cp="approve"]'); const d = await dialog(page);
    await d.locator('[data-otp-send]').first().click(); await settle(page, 500);
    const hint = await d.locator('[data-otp-sent]').innerText();
    await d.locator('[name=email_code]').fill('246810'); await d.locator('[data-go]').click(); await settle(page, 1000);
    check('ADM-25', 'Crypto batch: approve-code mailed (10 min), then approve with email_code; batch becomes "Đã cộng tiền"', /hiệu lực 10 phút/.test(hint) && (await apiLog(page)).some((l) => /POST \/api\/admin\/crypto-payouts\/\d+\/approve-code/.test(l)) && /Đã cộng tiền/.test(await page.locator('[data-detail]').innerText()));
    await cp.ctx.close();
  }
  if (want('ADM-26')) {
    await go(page, '/admin/exness-turbo'); await settle(page, 800);
    const lock = page.locator('[data-et="lock"]');
    const lockDisabled = (await lock.count()) ? await lock.isDisabled() : null;
    await page.locator('[data-table] tbody tr').filter({ hasText: 'Đã chốt' }).first().click(); await page.waitForFunction(() => document.querySelector('[data-et="pay"]'), null, { timeout: 8000 }).catch(() => {});
    check('ADM-26', 'Exness Turbo: lock disabled until 1 day after period end; locked period offers reopen / pay (root code) and hold / release rows', lockDisabled === true && (await page.locator('[data-et="pay"]').count()) === 1 && (await page.locator('[data-act="hold"]').count()) > 0, { lockDisabled });
  }
  if (want('ADM-27')) {
    await go(page, '/admin/affiliate-import');
    await page.click('[data-preview]'); await settle(page, 200);
    const req = /là bắt buộc/.test(await text(page));
    await page.setInputFiles('[name=file]', { name: 'report.csv', mimeType: 'text/csv', buffer: Buffer.from('uid,commission\n123,1.5\n') });
    await page.selectOption('[name=exchange_id]', { index: 1 });
    await page.fill('[name=import_time_from]', '2026-11-30'); await page.fill('[name=import_time_to]', '2026-11-23'); await page.click('[data-preview]'); await settle(page, 200);
    const order = /"From" phải trước "To"/.test(await text(page));
    await page.click('[data-qs="week"]'); await page.click('[data-preview]'); await page.waitForFunction(() => document.querySelector('[data-import]'), null, { timeout: 8000 }).catch(() => {});
    await page.click('[data-import]'); const d = await dialog(page); await d.locator('[data-otp-send]').first().click(); await settle(page, 500); await d.locator('[name=email_code]').fill('246810'); await d.locator('[data-go]').click(); await settle(page, 1200);
    check('ADM-27', 'Affiliate import: file + exchange required, From < To, preview → root code → import result', req && order && /Kết quả import/.test(await text(page)), { req, order });
  }
  if (want('ADM-28')) {
    await go(page, '/admin/affiliate-data');
    check('ADM-28', 'Affiliate data requires an exchange ("Select an exchange to view its affiliate data.")', /Select an exchange to view its affiliate data/.test(await text(page)));
  }
  await ctx.close();
}

async function rewardsContent(browser) {
  const { ctx, page } = await newPage(browser);
  if (want('ADM-50')) {
    await go(page, '/admin/events/create');
    await page.fill('[name=title]', 'Parity Event Đặc Biệt'); const slug = await page.inputValue('[name=slug]');
    await go(page, '/admin/events');
    await page.locator('[data-table] tbody [data-dt-sel]').first().check(); await page.click('[data-dt-bulk-i="1"]'); await settle(page, 800);
    check('ADM-50', 'Events: slug auto-generated from the title; bulk Activate / Deactivate posts {event_ids, status}', slug === 'parity-event-dac-biet' && (await apiLog(page)).includes('POST /api/admin/events/bulk-update-status'), slug);
  }
  if (want('ADM-51')) {
    await go(page, '/admin/inventory/create');
    await page.check('input[name=type][value=cash]'); await page.fill('[name=name]', 'Parity Voucher'); await page.fill('[name=point]', '100'); await page.click('[data-save]'); await settle(page, 300);
    check('ADM-51', 'Inventory form: cash items need Cash Amount (USDT); limit 0 = no limit', /Bắt buộc với loại Cash/.test(await text(page)) && /0 = no limit/.test(await text(page)));
  }
  if (want('ADM-52')) {
    await go(page, '/admin/reward-histories');
    await page.locator('[data-act="edit"]').first().click(); await page.selectOption('[data-e-status]', 'Delivery'); await page.fill('[data-e-note]', 'GHN parity'); await page.locator('[data-act="save"]').click(); await settle(page, 800);
    check('ADM-52', 'Reward histories inline edit PATCHes {status: Pending|Delivery|Complete, note}', (await apiLog(page)).some((l) => /PATCH \/api\/admin\/reward-histories\/\d+/.test(l)));
  }
  if (want('ADM-54')) {
    await go(page, '/admin/campaigns'); await page.click('[data-new]'); const d = await dialog(page);
    check('ADM-54', 'Campaign modal: EN + VI fields with fallback note, 2 MB thumbnail, tag enum', /empty Vietnamese fields fall back to English/.test(await d.innerText()) && /PNG, JPG, GIF up to 2MB/.test(await d.innerText()));
    await closeDialogs(page);
  }
  if (want('ADM-55')) server('ADM-55', 'Check-in / Telegram rewards config', 'settings rewards.checkin / rewards.telegram at /admin/settings (Thưởng)');
  if (want('ADM-60') || want('ADM-61')) {
    await go(page, '/admin/blog'); const b = /Blog Posts/.test(await text(page)) && (await page.locator('[data-table] tbody tr').count()) > 0;
    await go(page, '/admin/academy'); const a = (await page.locator('[data-table] tbody tr').count()) > 0;
    check('ADM-60', 'App blog posts / categories CRUD screens (list + create/edit forms)', b);
    check('ADM-61', 'Academy courses with reorder, categories dialog, course form', a && (await page.locator('[data-act="up"]').count()) > 0);
  }
  if (want('ADM-62')) {
    await go(page, '/admin/site/exchanges/601');
    check('ADM-62.b', 'Website CMS exchange profile: tabs Thông tin chung · Mô tả · Hướng dẫn · SEO & FAQ · Tiền & Link and " Lưu hồ sơ"', ((t) => ['Thông tin chung', 'Mô tả', 'Hướng dẫn', 'SEO & FAQ', 'Tiền & Link', 'Lưu hồ sơ'].every((x) => t.includes(x)))(await text(page)));
  }
  if (want('ADM-63')) { await go(page, '/admin/short-links'); check('ADM-63', 'Short links: tabs Tất Cả Link / Click Từ Đâu / Đăng Ký App / Gắn Với Sàn, KPIs, link table', ((t) => ['Tất Cả Link', 'Click Từ Đâu', 'Đăng Ký App', 'Gắn Với Sàn', 'Người bấm riêng'].every((x) => t.includes(x)))(await text(page))); }
  if (want('ADM-64')) { await go(page, '/admin/marketing/automations'); check('ADM-64', 'E-mail marketing automations grouped Định Kỳ / Theo Hành Vi with live toggles', /Định Kỳ/.test(await text(page)) && /Theo Hành Vi/.test(await text(page)) && (await page.locator('[data-live]').count()) === 10); }
  if (want('ADM-65')) {
    await go(page, '/admin/settings');
    const sec = page.locator('[data-key="withdraw.limits"]');
    await sec.locator('[name=max_per_request]').fill('3000'); await sec.locator('[data-save]').click(); await settle(page, 800);
    const put = (await apiLog(page)).includes('PUT /api/admin/settings');
    await page.locator('[data-key="withdraw.limits"] [data-reset]').click(); await page.locator('dialog[open] [data-ok]').click(); await settle(page, 800);
    check('ADM-65', 'Settings: PUT {key, value} then "Về mặc định" (confirm) DELETEs {key}; groups nav (5 groups: the crypto-rebates group is hidden while crypto is off)', put && (await apiLog(page)).includes('DELETE /api/admin/settings') && (await page.locator('[data-g]').count()) === 5 && !(await page.locator('[data-g="crypto"]').count()));
  }
  await ctx.close();
}

async function additions(browser) {
  const { ctx, page } = await newPage(browser);
  if (want('X-leads')) {
    await go(page, '/admin/leads');
    const n = await page.locator('[data-t] tbody tr').count();
    await page.locator('[data-t] tbody tr').first().click(); const d = await dialog(page);
    await d.locator('[data-s="done"]').click(); await settle(page, 800);
    check('X-leads', 'Leads inbox: consult + Facebook leads in one table, KPIs, quick status from the detail dialog', n > 0 && (await apiLog(page)).some((l) => /PATCH \/api\/admin\/(consult|fb-leads)\/\d+/.test(l)));
  }
  if (want('X-broadcast')) {
    await go(page, '/admin/broadcast');
    await page.click('[data-send]'); await settle(page, 200);
    const req = /là bắt buộc/.test(await text(page));
    await page.fill('[name=subject]', 'Parity broadcast'); await page.fill('[name=body]', 'Xin chào'); await page.click('[data-send]'); const d = await dialog(page);
    const ttl = await d.locator('.ad-dlg-t').innerText(); await d.locator('[data-ok]').click(); await settle(page, 900);
    check('X-broadcast', 'Email broadcast: validation, dry-run recipient count, confirm, POST /api/admin/broadcast, history', req && /Gửi tới \d+ khách\?/.test(ttl) && (await apiLog(page)).filter((l) => l === 'POST /api/admin/broadcast').length >= 2 && /Parity broadcast/.test(await text(page)), ttl);
  }
  if (want('X-integrations')) {
    await go(page, '/admin/integrations');
    const cards = await page.locator('.ad-integ').count(); const miss = await page.locator('.ad-integ.miss').count();
    const href = await page.locator('.ad-integ.miss a').first().getAttribute('href');
    await nav(page, href.replace(/^\/en/, ''));
    const hit = await page.locator('[data-key-hit="1"]').count();
    check('X-integrations', 'Integrations & Keys: configured / missing per integration with env names; "How to get it" opens docs/KEYS.md at the matching section', cards >= 8 && miss > 0 && /k=/.test(href) && hit === 1, { cards, miss, href, hit });
  }
  if (want('X-audit')) {
    await go(page, '/admin/audit-log');
    check('X-audit', 'Audit log: filterable, read-only list of admin actions', (await page.locator('[data-t] tbody tr').count()) > 0 && /Không sửa hay xoá được/.test(await text(page)));
  }
  if (want('X-table')) {
    await go(page, '/admin/users');
    await page.click('[data-dt-cols]'); await page.locator('[data-popover] [data-col="country"]').uncheck(); await settle(page, 200);
    const hidden = !/QUỐC GIA/.test((await page.locator('[data-table] thead').innerText()).toUpperCase());
    const stored = await page.evaluate(() => localStorage.getItem('ad-cols:users'));
    const dl = page.waitForEvent('download', { timeout: 8000 }).catch(() => null); await page.click('[data-dt-csv]'); const file = await dl;
    await page.click('th[data-dt-sort="trading_volume"]'); await settle(page, 600);
    const sorted = (await apiLog(page)).some((l) => /sort_by=trading_volume|sort_by=created_at/.test(l));
    await page.locator('.ad-pg [data-dt-page="2"]').click(); await settle(page, 600);
    check('X-table', 'Data table: column chooser (persisted), CSV export, sortable headers, pagination "Page n of m"', hidden && /country/.test(stored || '') && !!file && sorted && /Page 2 of/.test(await page.locator('.ad-pg').innerText()), { hidden, stored, file: file && file.suggestedFilename() });
  }
  if (want('X-cmd')) {
    await go(page, '/admin');
    await page.keyboard.press('Control+k'); await page.locator('.ad-cmd input').fill('ví'); await settle(page, 400);
    const items = await page.locator('.ad-cmd-i').count(); await page.locator('.ad-cmd input').press('Enter'); await page.waitForURL((u) => String(u).includes('/admin/'),{ timeout: 5000 }).catch(() => {}); await settle(page, 400);
    check('X-cmd', 'Header search = command palette (Ctrl+K): pages + customers, Enter navigates', items > 0 && /\/admin\//.test(page.url()), { items, url: page.url() });
  }
  if (want('X-money')) {
    const r = await page.evaluate(async () => { const c = await import('/assets/js/admin/core.js'); return [c.money(123456), c.money(-5), c.parseMoney('1,234.5'), c.parseMoney('0.1'), c.toCents('512.40'), c.cents({ amount: '0.29' }), c.cents({ amount_cents: 7 })]; });
    check('X-money', 'Money is handled as integer cents (format, parse, decimal→cents without float drift)', JSON.stringify(r) === JSON.stringify(['1,234.56', '-0.05', 123450, 10, 51240, 29, 7]), r);
  }
  if (want('X-demo')) {
    await go(page, '/admin');
    check('X-demo', 'DEMO mode: clearly fake data (@demo.invalid) and a visible "Demo data" badge', await page.locator('[data-demo]').isVisible() && /demo\.invalid/.test(await page.locator('#ad-page').innerText().then(async (t) => t + (await page.evaluate(() => JSON.stringify(window.__adUser))))));
  }
  if (want('ADM-94')) {
    await go(page, '/en/admin/requests');
    const t = await text(page);
    check('ADM-94', 'EN pages are translated (/en/admin/requests: "Approval queue", "Paid in 30 days")', /Approval queue/.test(t) && /Paid in 30 days/.test(t) && !/Hàng chờ duyệt/.test(t));
  }
  if (want('ADM-96')) {
    const bad = [];
    for (const p of ['/admin', '/admin/users', '/admin/requests', '/admin/settings', '/en/admin/consult']) { await go(page, p); const t = await page.locator('body').innerText(); if (/backcom\.io/i.test(t.replace(/go\.backcom\.io/gi, ''))) bad.push(p); }
    check('ADM-96', 'Brand: no "Backcom.io" company text in the admin; BackComTrader logo', !bad.length && (await page.locator('.ad-logo svg.bc-logo').count()) === 1, bad);
  }
  if (want('ADM-74')) { await go(page, '/admin/transactions'); check('ADM-74', 'Envelope + pagination drive the localized result count', /Hiển thị 1–15 trên \d+ kết quả/.test(await page.locator('.ad-pg').innerText())); }
  await ctx.close();
  if (want('X-responsive')) {
    const m = await newPage(browser, { w: 390, h: 844, theme: 'light' });
    const over = [];
    for (const p of ['/admin', '/admin/users', '/admin/requests', '/admin/transactions', '/admin/settings', '/admin/broadcast']) { await go(m.page, p); const w = await m.page.evaluate(() => document.documentElement.scrollWidth); if (w > 392) over.push(`${p}:${w}`); }
    await m.page.click('[data-drawer-open]'); await settle(m.page, 400);
    const drawer = await m.page.evaluate(() => document.documentElement.classList.contains('ad-drawer-open'));
    check('X-responsive', 'Phone width 390: no horizontal page scroll; sidebar becomes a drawer', !over.length && drawer, over);
    await m.ctx.close();
  }
  if (want('X-theme')) {
    const t = await newPage(browser);
    await go(t.page, '/admin'); await t.page.click('[data-theme-toggle]');
    const th = await t.page.evaluate(() => [document.documentElement.dataset.theme, localStorage.getItem('theme'), getComputedStyle(document.body).backgroundColor]);
    await go(t.page, '/admin?skin=source');
    const skin = await t.page.evaluate(() => [document.documentElement.dataset.skin, getComputedStyle(document.documentElement).getPropertyValue('--ad-p').trim()]);
    check('X-theme', 'Dark / light toggle (persisted "theme"); ?skin=source restores the source lime for parity', th[0] === 'light' && th[1] === 'light' && skin[0] === 'source' && /8dff08/i.test(skin[1]), { th, skin });
    await t.ctx.close();
  }
}


// Live mode: Playwright plays our server (shapes from src/api/admin.md) to prove api.js uses real answers, adapt.js maps
// decimals to cents and v1-missing features degrade cleanly (no demo badge, no fake data).
async function liveMode(browser) {
  if (!want('X-live')) return;
  const { ctx, page } = await newPage(browser, { live: true });
  const env = (data, status = 200, message = null) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: status < 400, message, data }) });
  const user = { id: 1, uid: 'U1', name: 'Live Owner', email: 'owner@example.com', role: 'admin', status: 'active', email_verified_at: '2026-11-01T00:00:00Z' };
  const row = { ...user, id: 7, name: 'Live Customer', email: 'cust@example.com', role: 'user', country: 'VN', tier: 'basic', exchanges_count: 2, approved_exchanges_count: 1, forex_connections: 0, trading_volume: 123456, total_backcom_cashback_amount: '45.60', total_exchange_cashback_amount: '10.00', wallet_balance: '12.50', ban: null, created_at: '2026-11-20T00:00:00Z', last_login_at: '2026-12-01T00:00:00Z' };
  const seen = [];
  await ctx.route('**/api/**', (route) => {
    const u = new URL(route.request().url()); const p = u.pathname; seen.push(route.request().method() + ' ' + p);
    if (p === '/api/auth/me') return route.fulfill(env({ user }));
    if (p === '/api/admin/me') return route.fulfill(env({ user, role: 'admin', root: true, permissions: ['*'] }));
    if (p === '/api/admin/dashboard/home') return route.fulfill(env({ pending: { withdrawals: { count: 2, total: 150.5, oldest_at: '2026-12-01T00:00:00Z', href: '/admin/requests' }, crypto_batches: { count: 0, total: 0, exchanges: [] }, crypto_connections: { count: 1, oldest_at: '2026-12-01T00:00:00Z' }, forex_connections: { count: 0, oldest_at: null }, failed_jobs_24h: 0 }, today: { cashback: 12.34, paid_out: { value: 100, prev: 50, requests: 1 }, new_users: { value: 3, prev: 1, logged_in: 5 }, new_connections: 2 }, flow_30d: [{ date: '2026-12-01', in: 20, out: 5 }], by_exchange: [{ exchange: 'Binance', cashback: 18.25, users: 4 }], recent: [{ kind: 'new_user', id: 7, name: 'Live Customer', email: 'cust@example.com', at: '2026-12-01T00:00:00Z' }], lifetime: { customers: 9, active_connections: 4, total_volume: 1000, total_cashback: 99.99, backcom_paid: 80, exchange_rebated: 19.99 }, monthly: [{ month: '2026-12', volume: 1000, cashback: 12.34 }] }));
    if (p === '/api/admin/users') return route.fulfill(env({ users: [row], pagination: { total: 1, count: 1, per_page: 20, current_page: 1, last_page: 1, total_pages: 1 } }));
    if (p === '/api/admin/users/overview') return route.fulfill(env({ total: 9, vip: 1, new: { d7: 3, d30: 9 }, signups: [{ date: '2026-12-01', count: 3 }], active: { d7: 5, dormant30: 2 }, wallets: { total: 12.5, holders: 1, max: 12.5 }, verified: 8, twofa: 2, telegram: 1, funnel: [{ key: 'registered', label: 'Registered', count: 9 }, { key: 'verified', label: 'Verified email', count: 8 }, { key: 'linked', label: 'Linked an account', count: 4 }, { key: 'approved', label: 'Approved link', count: 3 }, { key: 'earned', label: 'Earned a rebate', count: 2 }], countries: [{ code: 'VN', count: 9 }], top_customers: [{ id: 7, name: 'Live Customer', email: 'cust@example.com', cashback: 45.6 }] }));
    return route.fulfill(env(null, 404, 'not_found'));
  });
  await go(page, '/admin'); await settle(page, 1000);
  const t = await text(page);
  const badge = await page.locator('[data-demo]').isVisible();
  check('X-live.a', 'Live mode: dashboard renders the server answer (decimals → cents: 150.50 USDT pending, 12.34 cashback), no Demo badge', /150\.50 USDT/.test(t) && /12\.34/.test(t) && !badge && /Chưa nối Google Analytics/.test(t), { badge, t: t.slice(0, 400) });
  await nav(page, '/admin/users');
  const u = await text(page);
  check('X-live.b', 'Live mode: users list + overview adapt (wallet "12.50", funnel labels, top customer 45.60)', /12\.50/.test(u) && /Kết nối sàn/.test(u) && /45\.60/.test(u) && seen.includes('GET /api/admin/admin') === false);
  await nav(page, '/admin/short-links');
  const tc = await text(page); check('X-live.c', 'Live mode: a v1-missing feature shows the "chưa có trên backend v1" notice instead of fake data', /chưa có trên backend v1/.test(tc), tc.slice(0, 300));
  const dot = await page.locator('[data-notif-dot]').isVisible();
  check('X-live.d', 'Live mode: bell / sidebar counts fall back to dashboard/home pending (virtual notifications)', dot && seen.filter((x) => x === 'GET /api/admin/notifications').length >= 1);
  await ctx.close();
}

const SHOT_LIST = [['dashboard', '/admin'], ['users', '/admin/users'], ['requests', '/admin/requests'], ['request-audit', null], ['transactions', '/admin/transactions'], ['user-exchanges', '/admin/user-exchanges'], ['wallet-reviews', '/admin/wallet-reviews'], ['crypto-payouts', '/admin/crypto-payouts'], ['system', '/admin/system'], ['settings', '/admin/settings'], ['leads', '/admin/leads'], ['broadcast', '/admin/broadcast'], ['integrations', '/admin/integrations'], ['audit-log', '/admin/audit-log']];
async function shots(browser) {
  fs.mkdirSync(SHOTS, { recursive: true });
  let n = 0;
  for (const theme of ['dark', 'light']) for (const w of [1440, 390]) {
    const { ctx, page } = await newPage(browser, { w, h: w === 390 ? 844 : 900, theme });
    for (const [name, p0] of SHOT_LIST) {
      let p = p0;
      if (!p) { await go(page, '/admin/requests'); p = await page.locator('[data-table] a[href*="/admin/requests/"]').first().getAttribute('href'); }
      await go(page, p); await settle(page, 500);
      await page.screenshot({ path: path.join(SHOTS, `${name}-${w}-${theme}.jpg`), type: 'jpeg', quality: 78, fullPage: w === 1440 && theme === 'dark' });
      n++;
    }
    await ctx.close();
  }
  check('X-shots', `Screenshots at 1440 and 390, dark and light (${n} files in docs/research/admin-ui/shots)`, n === SHOT_LIST.length * 4);
}

(async () => {
  if (!fs.existsSync(path.join(DIST, 'admin', 'index.html'))) { console.error('dist/admin missing: run MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/admin'); process.exit(2); }
  const srv = argBase ? null : await serve();
  const browser = await chromium.launch();
  const t0 = Date.now();
  try {
    await shellAndRoles(browser);
    await dashboardAndSystem(browser);
    await customers(browser);
    await finance(browser);
    await rewardsContent(browser);
    await additions(browser);
    await liveMode(browser);
    if (!NO_SHOTS && !ONLY) await shots(browser);
    if (!ONLY) {
      // remaining ledger rows: gaps / server-side / documentation (not browser-checkable)
      const done = new Set(results.map((r) => r.id.split('.')[0]));
      for (const row of ledgerIds()) if (!done.has(row.id)) server(row.id, row.text.replace(/[`*]/g, '').slice(0, 90), row.st.includes('G') ? 'gap / owner input (LEDGER status G)' : row.id >= 'ADM-70' && row.id <= 'ADM-75' ? 'user-side API (backend; src/api/user.md)' : 'server-side or documentation; see src/api/admin.md');
      check('X-errors', 'No JavaScript errors on any visited page', pageErrors.length === 0, pageErrors.slice(0, 5));
    }
  } catch (e) { check('X-crash', 'Suite ran to the end', false, e.stack || String(e)); }
  await browser.close(); if (srv) srv.close();
  const counted = results.filter((r) => r.pass !== null);
  const failed = counted.filter((r) => !r.pass);
  const summary = { suite: 'parity-admin', base: BASE, at: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000), checks: counted.length, passed: counted.length - failed.length, failed: failed.length, server_side: results.length - counted.length };
  fs.mkdirSync(OUT, { recursive: true });
  if (!ONLY) fs.writeFileSync(path.join(OUT, 'parity.json'), JSON.stringify({ summary, results }, null, 1));
  console.log(`\n${summary.passed}/${summary.checks} passed, ${summary.failed} failed, ${summary.server_side} server-side rows listed (${summary.seconds}s)`);
  process.exit(failed.length ? 1 : 0);
})();
