// End-to-end integration walk: the /admin UI (live mode) against the REAL backend in server/. OWNER: admin-integrate.
// It starts its own API server on Node 24 (this process's node) with a throwaway SQLite DB, STATIC_DIR=dist and
// ADMIN_EMAILS=admin@example.test, plus a tiny in-process SMTP sink so sign-up mails and the root admin's 6-digit codes
// can be read back from the mail outbox. Then it walks every money/admin flow with test data:
//   auth (shared /app + /admin session) -> create exchange (UI) -> user signs up -> UID link approved (UI) ->
//   affiliate CSV import credits the wallet (UI + root code) -> withdrawal approved (UI) -> reward redeemed and
//   delivered (UI) -> consult + Facebook leads handled (UI) -> email broadcast (UI) -> audit log + ledger check.
//
//   MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/admin     (refresh dist/ first)
//   node devtools/integ-admin.cjs [--port=4409] [--keep] [--headed]
// Writes docs/research/admin-ui/integration.json and screenshots to docs/research/admin-ui/shots/integ-*.jpg.
// Exit code 1 when a step fails. --keep leaves the server running (Ctrl+C to stop) for manual poking.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'research', 'admin-ui');
const SHOTS = path.join(OUT, 'shots');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const PORT = Number(arg('port', 4409));
const BASE = `http://localhost:${PORT}`;
const KEEP = process.argv.includes('--keep');
const HEADED = process.argv.includes('--headed');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bct-integ-'));
const DB_PATH = path.join(TMP, 'app.db');
const ADMIN = { email: 'admin@example.test', password: 'Adm1n-Pass-2026!', name: 'Root Admin' };
const USER = { email: 'trader@example.test', password: 'Trad3r-Pass-2026!', name: 'Integ Trader' };
const UID = '88001234';
const FB_TOKEN = 'fbtoken-integ-123456';

const results = [];
const pageErrors = [];
function step(id, name, pass, detail = '') {
  const d = typeof detail === 'string' ? detail : JSON.stringify(detail);
  results.push({ id, name, pass: !!pass, detail: d });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name}${pass ? (d ? '  · ' + d.slice(0, 160) : '') : '  -> ' + d.slice(0, 400)}`);
  return !!pass;
}
/** A check owned by another team: KNOWN (not counted as a failure here) while it does not pass. */
function known(id, name, pass, detail, owner) {
  const d = typeof detail === 'string' ? detail : JSON.stringify(detail);
  results.push({ id, name, pass: pass ? true : null, status: pass ? 'pass' : 'known', owner, detail: d });
  console.log(`${pass ? 'PASS' : 'KNOWN'} ${id} ${name}${pass ? '' : '  -> ' + d.slice(0, 300) + ' [owner: ' + owner + ']'}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------------------------------------ SMTP sink
function smtpSink() {
  return new Promise((resolve) => {
    let count = 0;
    const srv = net.createServer((s) => {
      let buf = '', data = false, auth = 0;
      const w = (l) => s.write(l + '\r\n');
      w('220 sink ESMTP');
      s.on('data', (c) => {
        buf += c.toString('utf8');
        for (;;) {
          if (data) { const end = buf.indexOf('\r\n.\r\n'); if (end < 0) return; buf = buf.slice(end + 5); data = false; count++; w('250 OK'); continue; }
          const i = buf.indexOf('\r\n'); if (i < 0) return;
          const line = buf.slice(0, i); buf = buf.slice(i + 2);
          if (auth === 1) { auth = 2; w('334 UGFzc3dvcmQ6'); continue; }
          if (auth === 2) { auth = 0; w('235 OK'); continue; }
          const cmd = line.slice(0, 4).toUpperCase();
          if (cmd === 'EHLO') { w('250-sink'); w('250-AUTH PLAIN LOGIN'); w('250 8BITMIME'); }
          else if (cmd === 'AUTH') { const parts = line.trim().split(/\s+/); if (/LOGIN/i.test(parts[1] || '')) { auth = parts.length === 2 ? 1 : 2; w(auth === 1 ? '334 VXNlcm5hbWU6' : '334 UGFzc3dvcmQ6'); } else w('235 OK'); }
          else if (cmd === 'DATA') { data = true; w('354 go'); }
          else if (cmd === 'QUIT') { w('221 bye'); s.end(); }
          else w('250 OK');
        }
      });
      s.on('error', () => {});
    }).listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port, sent: () => count }));
  });
}

// ------------------------------------------------------------------------------------------------ API server
async function startServer(smtpPort) {
  const env = {
    ...process.env, CONFIG_FILE: path.join(TMP, 'none.env'), PORT: String(PORT), HOST: '127.0.0.1', APP_ORIGIN: BASE, STATIC_DIR: path.join(ROOT, 'dist'),
    DB_PATH, ADMIN_EMAILS: ADMIN.email, JOBS: 'false', SESSION_SECRET: 'integration-only-secret-0123456789abcdefghijklmnop',
    SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtpPort), SMTP_SECURE: 'false', SMTP_USER: 'sink@example.test', SMTP_APP_PASSWORD: 'x',
    FB_LEADS_INGEST_TOKEN: FB_TOKEN, API_RATE_LIMIT_PER_MIN: '5000',
  };
  const child = spawn(process.execPath, [path.join(ROOT, 'server', 'index.mjs')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(BASE + '/api/health'); if (r.ok) return { child, log: () => log }; } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('server did not start:\n' + log);
}

// ------------------------------------------------------------------------------------------------ helpers
function client() {
  const jar = {};
  async function call(method, p, body, { form, headers = {} } = {}) {
    const h = { Accept: 'application/json', Origin: BASE, ...headers };
    const ck = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
    if (ck) h.Cookie = ck;
    let b;
    if (form) b = form; else if (body !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(BASE + p, { method, headers: h, body: b, redirect: 'manual' });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); const v = kv.slice(i + 1); if (v) jar[kv.slice(0, i)] = v; else delete jar[kv.slice(0, i)]; }
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { j = { raw: t.slice(0, 300) }; }
    return { status: r.status, j, data: j && j.data, location: r.headers.get('location') };
  }
  return { jar, call, get: (p) => call('GET', p), post: (p, b, o) => call('POST', p, b, o), put: (p, b) => call('PUT', p, b), patch: (p, b) => call('PATCH', p, b) };
}
const db = () => new DatabaseSync(DB_PATH, { readOnly: true });
function q(sql, ...args) { const d = db(); try { return d.prepare(sql).all(...args); } finally { d.close(); } }
/** Latest code or link in a mail to `to` that matches `re` (group 1), read from the durable outbox. */
async function mailMatch(to, re, sinceId = 0) {
  for (let i = 0; i < 40; i++) {
    const rows = q('SELECT id, text, html FROM mail_outbox WHERE to_addr = ? AND id > ? ORDER BY id DESC LIMIT 10', to, sinceId);
    for (const r of rows) { const m = re.exec(r.text) || re.exec(r.html); if (m) return m[1]; }
    await sleep(150);
  }
  return null;
}
const lastMailId = () => (q('SELECT MAX(id) AS m FROM mail_outbox')[0].m || 0);
const CODE_RE = /\b(\d{6})\b/;

async function signUp(c, u) {
  const mark = lastMailId();
  const r = await c.post('/api/auth/register', { name: u.name, email: u.email, password: u.password, password_confirmation: u.password });
  const token = await mailMatch(u.email, /verify\?token=([A-Za-z0-9_\-.]+)/, mark);
  const v = token ? await c.call('GET', '/api/auth/verify?token=' + token, undefined, { headers: { Accept: 'application/json' } }) : null;
  return { register: r.status, token: !!token, verify: v && v.status };
}

async function newCtx(browser, { w = 1440, h = 900 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, timezoneId: 'Asia/Ho_Chi_Minh', acceptDownloads: true });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ad_demo', '0'); } catch (e) {} });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(`${page.url()}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) pageErrors.push(`${page.url()}: ${m.text()}`); });
  page.on('dialog', (d) => d.accept().catch(() => {}));
  return { ctx, page };
}
async function go(page, p) {
  await page.goto(BASE + p, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__adRendered || /\/(vi\/)?app\//.test(location.pathname), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(500);
}
async function waitApi(page, method, re, fn) {
  const [resp] = await Promise.all([page.waitForResponse((r) => r.request().method() === method && re.test(r.url()), { timeout: 15000 }), fn()]);
  let j = null; try { j = await resp.json(); } catch { /* not json */ }
  return { status: resp.status(), j };
}
const dlg = (page) => page.locator('dialog.ad-dlg[open]').last();
const toastText = (page) => page.locator('.ad-toast').last().innerText().catch(() => '');
async function shot(page, name) { try { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `integ-${name}.jpg`), type: 'jpeg', quality: 70, fullPage: false }); } catch { /* ignore */ } }
const demoUsed = (page) => page.evaluate(() => (window.__adApiLog || []).filter((x) => x.demo).map((x) => `${x.method} ${x.url}`));

// ------------------------------------------------------------------------------------------------ main
(async () => {
  const sink = await smtpSink();
  const server = await startServer(sink.port);
  const browser = await chromium.launch({ headless: !HEADED });
  const admin = client();
  const user = client();
  let failed = false;
  try {
    // ============================================================== 1. accounts + shared session
    const sa = await signUp(admin, ADMIN);
    step('AUTH-1', 'Admin signs up with e-mail + password; the verify link arrives by mail and verifies', sa.register === 201 && sa.token && sa.verify === 200, sa);
    const A = await newCtx(browser);
    await A.page.goto(BASE + '/admin/requests', { waitUntil: 'domcontentloaded' });
    await A.page.waitForURL(/\/app\/login/, { timeout: 15000 }).catch(() => {});
    step('AUTH-2', 'Signed out: /admin/requests redirects to the app login with callbackUrl', /\/vi\/app\/login\?callbackUrl=%2Fadmin%2Frequests/.test(A.page.url()), A.page.url());
    await A.page.waitForSelector('[data-login] [name=email]', { timeout: 15000 });
    await A.page.fill('[data-login] [name=email]', ADMIN.email);
    await A.page.fill('[data-login] [name=password]', ADMIN.password);
    const lg = await waitApi(A.page, 'POST', /\/api\/auth\/login$/, () => A.page.click('[data-login] button[type=submit]'));
    await A.page.waitForURL((u) => !/\/login/.test(u.pathname), { timeout: 15000 }).catch(() => {});
    const landed = new URL(A.page.url()).pathname;
    step('AUTH-3', 'The app login form signs the admin in against the real API (session cookie set)', lg.status === 200 && (await A.ctx.cookies()).some((c) => /bct_sid/.test(c.name)), { status: lg.status, landed });
    known('AUTH-3b', 'After login the admin returns to callbackUrl (/admin/requests)', /^\/admin\/requests/.test(landed),
      landed + ' (assets/js/app/auth.js safeCallback() only accepts /app paths; patch in INTEGRATION.md)', 'app (assets/js/app/auth.js)');
    await go(A.page, '/admin');
    const shell = await A.page.evaluate(() => ({ rendered: !!window.__adRendered, demo: !!window.__adDemo, user: window.__adState && window.__adState.user && window.__adState.user.email, root: window.__adState && window.__adState.user && window.__adState.user.is_root }));
    step('AUTH-4', 'Same cookie opens /admin (no second login): live mode, root admin', shell.rendered && !shell.demo && shell.user === ADMIN.email && shell.root, shell);
    const lr = await admin.post('/api/auth/login', { email: ADMIN.email, password: ADMIN.password });
    step('AUTH-5', 'Admin API session for the checks below', lr.status === 200, lr.status);

    // ============================================================== 2. dashboard + system render live
    await go(A.page, '/admin');
    const dashTxt = await A.page.locator('#ad-page').innerText();
    step('DASH-1', 'Dashboard renders from /api/admin/dashboard/home (no screen error)', /Trung Tâm Điều Hành/.test(dashTxt) && !/Màn hình gặp lỗi/.test(dashTxt), dashTxt.slice(0, 120));
    await shot(A.page, 'dashboard');
    await go(A.page, '/admin/system');
    await A.page.waitForTimeout(1500);
    const sysTxt = await A.page.locator('#ad-page').innerText();
    step('DASH-2', 'System status renders live tiles, server card and job table', /CPU/.test(sysTxt) && /Node/.test(sysTxt) && /crypto_weekly/.test(sysTxt) && !/Màn hình gặp lỗi/.test(sysTxt), sysTxt.slice(0, 120));

    // ============================================================== 3. create an exchange in the UI
    await go(A.page, '/admin/exchanges/add');
    await A.page.fill('[data-fp] [name=name]', 'Integ Exchange');
    await A.page.selectOption('[data-fp] [name=broker_type]', 'crypto');
    await A.page.fill('[data-fp] [name=rr_backcom_pct]', '80');
    await A.page.fill('[data-fp] [name=rr_commission_pct]', '100');
    await A.page.fill('[data-fp] [name=auto_cashback_rate]', '80');
    const cx = await waitApi(A.page, 'POST', /\/api\/admin\/exchanges$/, () => A.page.click('[data-fp] [data-save]'));
    const exId = cx.j && cx.j.data && cx.j.data.id;
    const exRow = exId ? q('SELECT * FROM exchanges WHERE id = ?', exId)[0] : null;
    const rules = exRow ? JSON.parse(exRow.rebate_rules || '{}') : {};
    step('EX-1', 'Admin creates "Integ Exchange" (crypto) from /admin/exchanges/add', cx.status === 201 && exRow && exRow.slug === 'integ-exchange' && exRow.allow_connect === 1, { status: cx.status, id: exId, slug: exRow && exRow.slug, msg: cx.j && cx.j.message, errors: cx.j && cx.j.errors });
    step('EX-2', 'The form saves rebate rules (backcom 80 %, commission 100 %) so imports can credit wallets', rules.kind === 'crypto' && rules.backcom_pct === 80 && rules.commission_pct === 100 && rules.mode === 'approve', rules);
    await A.page.waitForTimeout(600);
    const exList = await A.page.locator('#ad-page').innerText();
    step('EX-3', 'The new exchange shows in the exchange list', /Integ Exchange/.test(exList), new URL(A.page.url()).pathname);

    // ============================================================== 4. user signs up + links a UID
    const su = await signUp(user, USER);
    const ul = await user.post('/api/auth/login', { email: USER.email, password: USER.password });
    step('USER-1', 'A customer signs up, verifies by mail and signs in (API used by /app)', su.register === 201 && su.token && su.verify === 200 && ul.status === 200, { ...su, login: ul.status });
    await go(A.page, '/admin/users');
    const usersTxt = await A.page.locator('#ad-page').innerText();
    step('USER-2', 'The customer appears in /admin/users', usersTxt.includes(USER.email), '');
    const link = await user.post('/api/user/user-exchanges', { exchange_id: exId, uid: UID });
    const linkId = link.data && link.data.id;
    step('UID-1', 'The customer links UID 88001234 on Integ Exchange (pending)', link.status === 201 && link.data.status === 'pending', { status: link.status, id: linkId });
    await go(A.page, '/admin/user-exchanges');
    const row = A.page.locator('#ad-page tr', { hasText: UID }).first();
    await row.waitFor({ timeout: 10000 }).catch(() => {});
    step('UID-2', 'The pending link is listed in /admin/user-exchanges (Chờ duyệt tab)', await row.count() > 0, '');
    await row.locator('[data-act="approve"]').click();
    const ap = await waitApi(A.page, 'PATCH', /\/api\/admin\/user-exchanges\/\d+\/status$/, () => dlg(A.page).locator('[data-ok]').click());
    const linkNow = q('SELECT status, decided_by FROM user_exchanges WHERE id = ?', linkId)[0];
    step('UID-3', 'Admin approves the link from the UI; the DB row is approved and attributed', ap.status === 200 && linkNow.status === 'approved' && linkNow.decided_by === 1, { status: ap.status, row: linkNow });
    const un = await user.get('/api/user/notifications');
    step('UID-4', 'The customer gets an in-app notification about the approval', (un.data && (un.data.notifications || un.data.data || un.data || [])).length > 0, un.status);

    // ============================================================== 5. affiliate CSV import credits the wallet
    const csv = path.join(TMP, 'integ-week.csv');
    fs.writeFileSync(csv, 'UID,Commission,Trading Volume,Trading Fees\n' + `${UID},50.00,125000,62.50\n` + '99999999,10.00,1000,12.50\nTotal,60.00,126000,75.00\n');
    await go(A.page, '/admin/affiliate-import');
    await A.page.setInputFiles('[data-form] input[type=file]', csv);
    await A.page.selectOption('[data-form] [name=exchange_id]', String(exId));
    await A.page.fill('[data-form] [name=import_time_from]', '2026-11-23');
    await A.page.fill('[data-form] [name=import_time_to]', '2026-11-29');
    const pv = await waitApi(A.page, 'POST', /\/api\/admin\/affiliate\/preview-excel$/, () => A.page.click('[data-preview]'));
    const pvd = pv.j && pv.j.data;
    step('AFF-1', 'Preview reads the CSV: 1 valid row for the linked UID, 1 unknown UID, total row ignored', pv.status === 200 && pvd.totals.valid === 1 && pvd.totals.rows === 2, pvd && pvd.totals);
    const expect = pvd && pvd.rows.find((r) => r.uid === UID);
    step('AFF-2', 'Rebate math: trading fees 62.50 x backcom 80 % = 50.00 (within the 50.00 commission, not capped)', expect && Number(expect.cashback) === 50 && expect.capped === false, expect && { cashback: expect.cashback, capped: expect.capped, fee: expect.fee_change });
    await A.page.waitForSelector('[data-import]:not([disabled])', { timeout: 8000 }).catch(() => {});
    await A.page.click('[data-import]');
    const mark = lastMailId();
    const ic = await waitApi(A.page, 'POST', /\/api\/admin\/affiliate\/import-code$/, () => dlg(A.page).locator('[data-otp-send]').first().click());
    const code = await mailMatch(ADMIN.email, CODE_RE, mark);
    step('AFF-3', 'Root code for the import is mailed to the root admin (bound to the preview)', ic.status === 200 && !!code, { status: ic.status, msg: ic.j && ic.j.message, sent_to: ic.j && ic.j.data && ic.j.data.sent_to });
    await dlg(A.page).locator('[name=email_code]').fill(code || '000000');
    const im = await waitApi(A.page, 'POST', /\/api\/admin\/affiliate\/import-excel$/, () => dlg(A.page).locator('[data-go]').click());
    const imd = im.j && im.j.data;
    step('AFF-4', 'Import credits the wallet: 1 imported, 50.00 USDT to 1 user', im.status === 200 && imd.imported === 1 && Number(imd.wallet_credited) === 50 && imd.users_credited === 1, imd && { imported: imd.imported, credited: imd.wallet_credited, failed: imd.failed });
    const w1 = await user.get('/api/user/wallet');
    step('AFF-5', 'The customer wallet shows 50.00 USDT', w1.status === 200 && Number(w1.data.balance) === 50, w1.data && { balance: w1.data.balance });
    await A.page.waitForTimeout(500);
    await shot(A.page, 'affiliate-import');
    const fd = new FormData();
    fd.append('file', new Blob([fs.readFileSync(csv)], { type: 'text/csv' }), 'integ-week.csv');
    fd.append('exchange_id', String(exId)); fd.append('import_time_from', '2026-11-23'); fd.append('import_time_to', '2026-11-29');
    const pv2 = await admin.post('/api/admin/affiliate/preview-excel', undefined, { form: fd });
    const dup = pv2.data && pv2.data.rows.find((x) => x.uid === UID);
    const again = await admin.post('/api/admin/affiliate/import-code', { bound: pv2.data && pv2.data.bound });
    step('AFF-6', 'Re-importing the same file/period: preview marks duplicate_period and no new code is issued (no double credit)', dup && dup.status === 'duplicate_period' && again.status === 422 && again.j.message === 'nothing_to_import', { row: dup && dup.status, code: again.status, msg: again.j && again.j.message });

    // ============================================================== 5b. manual wallet credit (root code) from the link queue
    await go(A.page, '/admin/user-exchanges');
    await A.page.click('[data-dt-tab="approved"]').catch(() => {});
    const arow = A.page.locator('#ad-page tr', { hasText: UID }).first();
    await arow.waitFor({ timeout: 10000 }).catch(() => {});
    const adjBtn = arow.locator('[data-act="adjust"]');
    step('WAL-1', 'The approved link row shows the customer wallet and an enabled "Credit / debit" action', (await adjBtn.count()) > 0 && (await adjBtn.isEnabled()) && /50\.00/.test(await arow.innerText()), (await arow.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 140));
    await adjBtn.click();
    await dlg(A.page).locator('[name=amount]').fill('5');
    await dlg(A.page).locator('[name=note]').fill('Integ goodwill credit');
    const mark2 = lastMailId();
    const acode = await waitApi(A.page, 'POST', /\/api\/admin\/wallets\/\d+\/adjust-code$/, () => dlg(A.page).locator('[data-otp-send]').first().click());
    const wcode = await mailMatch(ADMIN.email, CODE_RE, mark2);
    await dlg(A.page).locator('[name=email_code]').fill(wcode || '000000');
    const adj = await waitApi(A.page, 'PUT', /\/api\/admin\/wallets\/\d+$/, () => dlg(A.page).locator('[data-go]').click());
    const w15 = await user.get('/api/user/wallet');
    step('WAL-2', 'Root admin credits +5.00 with the mailed code (bound to wallet + amount); wallet = 55.00', acode.status === 200 && adj.status === 200 && Number(w15.data.balance) === 55, { code: acode.status, put: adj.status, msg: adj.j && adj.j.message, balance: w15.data && w15.data.balance });

    // ============================================================== 6. withdrawal requested + approved in the UI
    const ADDR = 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE';
    let mk = lastMailId();
    const wl = await user.post('/api/user/whitelist-addresses', { network: 'tron', address: ADDR, label: 'integ' });
    const wlCode = await mailMatch(USER.email, CODE_RE, mk);
    const wlv = await user.post('/api/user/whitelist-addresses/verify-otp', { otp: wlCode });
    step('WD-1', 'The customer whitelists a TRC20 address with the e-mailed OTP', wl.status === 201 && wlv.status === 200, { add: wl.status, verify: wlv.status });
    mk = lastMailId();
    const dr = await user.post('/api/user/transactions', { type: 'withdraw', amount: '30.00', network: 'tron', address: ADDR });
    const wdCode = await mailMatch(USER.email, CODE_RE, mk);
    const wv = await user.post('/api/user/withdraw/verify-otp', { otp: wdCode });
    const txId = wv.data && wv.data.id;
    step('WD-2', 'The customer requests a 30.00 USDT withdrawal and confirms it with the OTP (pending, held)', dr.status === 200 && wv.status === 201 && wv.data.status === 'pending', { draft: dr.status, verify: wv.status, id: txId });
    await go(A.page, '/admin/requests');
    const wrow = A.page.locator('#ad-page tr', { hasText: USER.email }).first();
    await wrow.waitFor({ timeout: 10000 }).catch(() => {});
    if (!(await wrow.count())) { await A.page.click('[data-refresh]').catch(() => {}); await wrow.waitFor({ timeout: 10000 }).catch(() => {}); }
    step('WD-3', 'The request is in /admin/requests (pending)', await wrow.count() > 0, '');
    await wrow.locator('[data-act="approve"]').click();
    await dlg(A.page).locator('[name=onchain_transaction_id]').fill('0xintegtx' + Date.now().toString(16));
    const wa = await waitApi(A.page, 'PATCH', /\/api\/admin\/transactions\/\d+\/status$/, () => dlg(A.page).locator('[data-submit]').click());
    const txNow = q('SELECT status, onchain_transaction_id, decided_by FROM transactions WHERE id = ?', txId)[0];
    step('WD-4', 'Admin approves the payout with a TxID; the transaction is approved', wa.status === 200 && txNow.status === 'approved' && !!txNow.onchain_transaction_id, { status: wa.status, msg: wa.j && wa.j.message, row: txNow });
    const w2 = await user.get('/api/user/wallet');
    step('WD-5', 'Wallet after payout: 25.00 available (55 - 30), nothing on hold', Number(w2.data.balance) === 25 && Number(w2.data.hold || w2.data.on_hold || 0) === 0, w2.data && { balance: w2.data.balance, hold: w2.data.hold });
    await shot(A.page, 'requests');

    // ============================================================== 7. reward item, check-in, redeem, deliver
    await go(A.page, '/admin/inventory/create');
    await A.page.fill('[data-fp] [name=name]', 'Integ Cap');
    await A.page.fill('[data-fp] [name=point]', '1000');
    await A.page.fill('[data-fp] [name=stock]', '5');
    const ri = await waitApi(A.page, 'POST', /\/api\/admin\/reward-inventory$/, () => A.page.click('[data-fp] [data-save]'));
    const itemId = ri.j && ri.j.data && ri.j.data.id;
    step('RW-1', 'Admin creates a swag reward (1,000 points, stock 5) from /admin/inventory/create', ri.status === 201 && !!itemId, { status: ri.status, msg: ri.j && ri.j.message, errors: ri.j && ri.j.errors });
    const ci = await user.post('/api/user/checkin', {});
    const rd = await user.post('/api/user/redemption/redeem', { item_id: itemId, quantity: 1 });
    step('RW-2', 'The customer checks in (+1,000 points) and redeems the item', ci.status === 200 && rd.status === 201, { checkin: ci.status, redeem: rd.status, msg: rd.j && rd.j.message });
    await go(A.page, '/admin/reward-histories');
    const hrow = A.page.locator('#ad-page tr', { hasText: USER.email }).first();
    await hrow.waitFor({ timeout: 10000 }).catch(() => {});
    step('RW-3', 'The redemption shows in /admin/reward-histories (Pending)', await hrow.count() > 0 && /Pending/.test(await hrow.innerText()), '');
    await hrow.locator('[data-act="edit"]').click();
    const erow = A.page.locator('#ad-page tr', { has: A.page.locator('[data-e-status]') }).first();
    await erow.locator('[data-e-status]').selectOption('Complete');
    await erow.locator('[data-e-note]').fill('Shipped by integ test');
    const rp = await waitApi(A.page, 'PATCH', /\/api\/admin\/reward-histories\/\d+$/, () => erow.locator('[data-act="save"]').click());
    const rh = q('SELECT status, note FROM reward_histories ORDER BY id DESC LIMIT 1')[0];
    step('RW-4', 'Admin marks it Complete with a note', rp.status === 200 && rh.status === 'Complete', { status: rp.status, row: rh });

    // ============================================================== 8. leads
    const anon = client();
    const cl = await anon.post('/api/consult', { name: 'Integ Lead', phone: '0901234567', email: 'lead@example.test', exchange: 'exness', source: 'popup', page: '/vi', locale: 'vi', fillMs: 4200 });
    const fb = await fetch(BASE + '/api/integrations/fb-leads', { method: 'POST', headers: { Authorization: 'Bearer ' + FB_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify({ leads: [{ name: 'FB Integ', phone: '0912345678', group: 'BackComTrader VN', answers: ['Exness', '1 năm'], fb_profile: 'https://facebook.com/integ' }] }) });
    step('LEAD-1', 'A consult form lead and a Facebook-group lead arrive', [200, 201].includes(cl.status) && fb.status === 201, { consult: cl.status, msg: cl.j && cl.j.message, fb: fb.status });
    await go(A.page, '/admin/leads');
    await A.page.waitForTimeout(500);
    const leadsTxt = await A.page.locator('#ad-page').innerText();
    step('LEAD-2', 'Both show in the Leads inbox (server /api/admin/leads)', /Integ Lead/.test(leadsTxt) && /FB Integ/.test(leadsTxt), (await A.page.evaluate(() => (window.__adApiLog || []).filter((x) => /leads/.test(x.url)).map((x) => x.url + ' ' + x.status))).slice(-2));
    const lrow = A.page.locator('#ad-page tr', { hasText: 'Integ Lead' }).first();
    const lp = await waitApi(A.page, 'PATCH', /\/api\/admin\/consult\/\d+$/, () => lrow.locator('[data-act="contacted"]').click());
    const lead = q(`SELECT status, handled_by FROM consult_leads WHERE name = 'Integ Lead'`)[0];
    step('LEAD-3', 'Admin marks the consult lead Contacted from the inbox', lp.status === 200 && lead.status === 'contacted' && lead.handled_by === 1, lead);

    // ============================================================== 9. broadcast
    await go(A.page, '/admin/broadcast');
    await A.page.fill('[data-f] [name=subject]', 'Integ broadcast');
    await A.page.fill('[data-f] [name=body]', 'Xin chào,\n\nĐây là thư thử nghiệm tích hợp.');
    const dry = A.page.waitForResponse((r) => /\/api\/admin\/broadcast$/.test(r.url()) && r.request().method() === 'POST', { timeout: 15000 });
    await A.page.click('[data-send]');
    const dryR = await dry; const dryJ = await dryR.json().catch(() => null);
    await dlg(A.page).waitFor({ timeout: 8000 }).catch(() => {});
    const confirmTitle = await dlg(A.page).innerText().catch(() => '');
    step('BC-1', 'Dry run counts the recipients (verified, subscribed customers)', dryR.status() === 200 && dryJ && dryJ.data && dryJ.data.recipients >= 2, { status: dryR.status(), data: dryJ && dryJ.data, dialog: confirmTitle.split('\n')[0] });
    mk = lastMailId();
    const bs = await waitApi(A.page, 'POST', /\/api\/admin\/broadcast$/, () => dlg(A.page).locator('[data-ok]').click());
    await sleep(600);
    const bmails = q(`SELECT to_addr, status FROM mail_outbox WHERE id > ? AND subject LIKE '%Integ broadcast%'`, mk);
    step('BC-2', 'Send queues one e-mail per recipient through the outbox (SMTP sink receives them)', [200, 202].includes(bs.status) && bmails.length >= 2, { status: bs.status, queued: bs.j && bs.j.data, mails: bmails.map((m) => m.to_addr + ':' + m.status) });
    await A.page.waitForTimeout(500);
    const histTxt = await A.page.locator('[data-hist]').innerText().catch(() => '');
    step('BC-3', 'Send history lists the broadcast', /Integ broadcast/.test(histTxt), histTxt.slice(0, 120));

    // ============================================================== 10. counts, audit log, ledger
    const notif = await admin.get('/api/admin/notifications');
    step('OPS-1', 'Header bell endpoint answers from the server (/api/admin/notifications)', notif.status === 200 && Array.isArray(notif.data.items), notif.data && notif.data.counts);
    await go(A.page, '/admin/audit-log');
    await A.page.waitForTimeout(500);
    const auditTxt = await A.page.locator('#ad-page').innerText();
    const actions = q('SELECT action FROM audit_log ORDER BY id').map((r) => r.action);
    step('OPS-2', 'Every admin write is in the audit log (exchange, link, import, withdrawal, reward, lead, broadcast)',
      ['exchange.create', 'link.approved', 'affiliate.import', 'withdraw.approved', 'reward_item.create', 'reward_history.update', 'consult.update', 'broadcast.send'].every((a) => actions.includes(a)) && /exchange/i.test(auditTxt), [...new Set(actions)].join(', '));
    const verify = await admin.get('/api/admin/audit-log/verify');
    step('OPS-3', 'Audit hash chain intact and the double-entry ledger balances', verify.status === 200 && verify.data.audit.ok && verify.data.ledger.ok, verify.data);

    // ============================================================== 10b. every screen renders against the live data
    const { ROUTES } = await import(require('url').pathToFileURL(path.join(ROOT, 'assets/js/admin/routes.js')).href);
    const V1_MISSING = /^\/admin\/(marketing|short-links|bio|site|academy|exness-turbo)/;
    const ids = { id: String(txId), userId: String(q(`SELECT id FROM users WHERE email = ?`, USER.email)[0].id), slug: 'integ' };
    const detail = { '/admin/requests/:id': `/admin/requests/${txId}`, '/admin/referrals/:userId': `/admin/referrals/${ids.userId}`, '/admin/inventory/:id': `/admin/inventory/${itemId}`,
      '/admin/inventory/edit/:id': `/admin/inventory/edit/${itemId}`, '/admin/exchanges/edit/:id': `/admin/exchanges/edit/${exId}` };
    const broken = [], demoPages = [], v1 = [], garbage = [];
    let visited = 0;
    for (const r of ROUTES) {
      const p = r.path.includes(':') ? detail[r.path] : r.path;
      if (!p) continue;
      await go(A.page, p);
      await A.page.waitForTimeout(400);
      visited++;
      const t = await A.page.locator('#ad-page').innerText().catch(() => '');
      if (/Màn hình gặp lỗi|Screen error|Cannot read propert|undefined is not/i.test(t)) broken.push(`${p}: ${t.split('\n').find((l) => /lỗi|error|Cannot/i.test(l)) || ''}`.slice(0, 160));
      const junk = t.split('\n').filter((l) => /\bNaN\b|\bundefined\b|\[object Object\]|Invalid Date/.test(l));
      if (junk.length) garbage.push(`${p}: ${junk.slice(0, 3).join(' | ')}`.slice(0, 240));
      const dm = await demoUsed(A.page);
      if (dm.length) (V1_MISSING.test(p) ? v1 : demoPages).push(`${p} (${dm.length} demo call${dm.length > 1 ? 's' : ''})`);
    }
    step('SWEEP-1', `All ${visited} admin screens render against the live backend without a screen error`, broken.length === 0, broken);
    step('SWEEP-3', 'No screen prints NaN / undefined / [object Object] / Invalid Date from a live answer', garbage.length === 0, garbage);
    step('SWEEP-2', 'Outside the v1-missing modules no screen falls back to demo data', demoPages.length === 0, demoPages);
    console.log(`     v1-missing modules (ADM-95) answered by their notice/demo: ${v1.length} screens`);
    await go(A.page, '/admin');
    const demo = await demoUsed(A.page);
    step('OPS-4', 'No call fell back to demo data during the walk', demo.length === 0, demo.slice(0, 5));
    await go(A.page, '/en/admin/transactions');
    await A.page.waitForTimeout(500);
    const enTxt = await A.page.locator('#ad-page').innerText().catch(() => '');
    step('OPS-5', 'The English admin (/en/admin) runs on the same session and live data', /Transactions/.test(enTxt) && /Integ Trader/.test(enTxt) && !(await demoUsed(A.page)).length, enTxt.split('\n')[0]);

    // ============================================================== 11. logout ends both sessions
    await A.page.click('[data-user-menu], .ad-pill').catch(() => {});
    const lo = A.page.locator('[data-m-logout]').first();
    if (await lo.count()) { await lo.click(); await A.page.waitForURL(/\/app\/login/, { timeout: 10000 }).catch(() => {}); }
    const meAfter = await A.page.evaluate(async () => (await fetch('/api/auth/me', { credentials: 'include' })).status);
    step('AUTH-6', 'Logging out from /admin ends the shared session (/api/auth/me = 401, back on the app login)', meAfter === 401 && /\/app\/login/.test(A.page.url()), { me: meAfter, url: A.page.url() });
    await A.ctx.close();
  } catch (e) {
    step('FATAL', 'walk aborted', false, e.stack || String(e));
  } finally {
    const errs = [...new Set(pageErrors)];
    step('JS', 'No JavaScript errors in the admin or app pages during the walk', errs.length === 0, errs.slice(0, 8));
    failed = results.some((r) => r.pass === false);
    const nPass = results.filter((r) => r.pass).length, nFail = results.filter((r) => r.pass === false).length, nKnown = results.filter((r) => r.pass === null).length;
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, 'integration.json'), JSON.stringify({ at: new Date().toISOString(), base: BASE, node: process.version, passed: nPass, failed: nFail, known: nKnown, mails_sent_to_sink: sink.sent(), results }, null, 2));
    console.log(`\n${nPass}/${nPass + nFail} steps passed, ${nKnown} known gap(s) owned elsewhere · mails delivered to the SMTP sink: ${sink.sent()}`);
    await browser.close();
    if (KEEP) { console.log(`server still running on ${BASE} (db ${DB_PATH}); Ctrl+C to stop`); return; }
    server.child.kill();
    sink.srv.close();
    if (failed) { console.log('--- server log (tail) ---\n' + server.log().split('\n').slice(-25).join('\n')); }
    setTimeout(() => process.exit(failed ? 1 : 0), 300);
  }
})();
