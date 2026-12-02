// Live-backend flow for the supported-brokers app: the /app and /admin UIs against the REAL API in server/ (Node 24).
// It starts its own API on a throwaway SQLite DB (STATIC_DIR=dist, ADMIN_EMAILS=admin@example.test) plus an in-process
// SMTP sink, so verify links and 6-digit codes are read back from the mail outbox (the "mail catcher"). Then:
//   customer registers in /vi/app/register -> verify link from the mail -> signs in -> requests an Exness account link
//   in /vi/app/rebates/connect -> admin approves it in /admin/user-forex-exchanges -> admin imports an Exness CSV in
//   /admin/affiliate-import (root code by mail) -> customer adds a TRC20 wallet + requests a withdrawal in
//   /vi/app/rebates/withdraw (OTP by mail) -> admin approves it in /admin/requests.
//
//   MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/app ; MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/admin
//   <node 24> devtools/live-flow-exness.cjs [--port=4473] [--keep] [--headed]
// Writes docs/research/app-v2/live-flow.json. Exit code 1 when a step fails.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'research', 'app-v2');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const PORT = Number(arg('port', 4473));
const BASE = `http://localhost:${PORT}`;
const KEEP = process.argv.includes('--keep');
const HEADED = process.argv.includes('--headed');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bct-live-'));
const DB_PATH = path.join(TMP, 'app.db');
const ADMIN = { email: 'admin@example.test', password: 'Adm1n-Pass-2026!', name: 'Root Admin' };
const USER = { email: 'trader@example.test', password: 'Trad3r-Pass-2026!', name: 'Live Trader' };
const MT5 = '81234567';
const EXNESS_EMAIL = 'lan.exness@example.test';
const ADDR = 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE';

const results = [];
const pageErrors = [];
function step(id, name, pass, detail = '') {
  const d = typeof detail === 'string' ? detail : JSON.stringify(detail);
  results.push({ id, name, pass: !!pass, detail: d });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name}${pass ? (d ? '  · ' + d.slice(0, 200) : '') : '  -> ' + d.slice(0, 600)}`);
  return !!pass;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------------------------------------ SMTP sink
function smtpSink() {
  return new Promise((resolve) => {
    const srv = net.createServer((s) => {
      let buf = '', data = false, auth = 0;
      const w = (l) => s.write(l + '\r\n');
      w('220 sink ESMTP');
      s.on('data', (c) => {
        buf += c.toString('utf8');
        for (;;) {
          if (data) { const end = buf.indexOf('\r\n.\r\n'); if (end < 0) return; buf = buf.slice(end + 5); data = false; w('250 OK'); continue; }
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
    }).listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

// ------------------------------------------------------------------------------------------------ API server
async function startServer(smtpPort) {
  const env = {
    ...process.env, CONFIG_FILE: path.join(TMP, 'none.env'), PORT: String(PORT), HOST: '127.0.0.1', APP_ORIGIN: BASE, STATIC_DIR: path.join(ROOT, 'dist'),
    DB_PATH, ADMIN_EMAILS: ADMIN.email, JOBS: 'false', SESSION_SECRET: 'live-flow-only-secret-0123456789abcdefghijklmnop',
    SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtpPort), SMTP_SECURE: 'false', SMTP_USER: 'sink@example.test', SMTP_APP_PASSWORD: 'x',
    API_RATE_LIMIT_PER_MIN: '5000',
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
  async function call(method, p, body, { headers = {} } = {}) {
    const h = { Accept: 'application/json', Origin: BASE, ...headers };
    const ck = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
    if (ck) h.Cookie = ck;
    let b;
    if (body !== undefined) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(BASE + p, { method, headers: h, body: b, redirect: 'manual' });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); const v = kv.slice(i + 1); if (v) jar[kv.slice(0, i)] = v; else delete jar[kv.slice(0, i)]; }
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { j = { raw: t.slice(0, 300) }; }
    return { status: r.status, j, data: j && j.data };
  }
  return { call, get: (p) => call('GET', p), post: (p, b) => call('POST', p, b) };
}
function q(sql, ...args) { const d = new DatabaseSync(DB_PATH, { readOnly: true }); try { return d.prepare(sql).all(...args); } finally { d.close(); } }
async function mailMatch(to, re, sinceId = 0) {
  for (let i = 0; i < 60; i++) {
    const rows = q('SELECT id, text, html FROM mail_outbox WHERE to_addr = ? AND id > ? ORDER BY id DESC LIMIT 10', to, sinceId);
    for (const r of rows) { const m = re.exec(r.text) || re.exec(r.html); if (m) return m[1]; }
    await sleep(150);
  }
  return null;
}
const lastMailId = () => (q('SELECT MAX(id) AS m FROM mail_outbox')[0].m || 0);
const CODE_RE = /\b(\d{6})\b/;

async function newCtx(browser, { w = 1440, h = 900 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, timezoneId: 'Asia/Ho_Chi_Minh', locale: 'vi-VN' });
  // live only: never fall back to the demo data
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ad_demo', '0'); sessionStorage.setItem('bct_mode', 'live'); } catch (e) {} });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(`${page.url()}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) pageErrors.push(`${page.url()}: ${m.text()}`); });
  page.on('dialog', (d) => d.accept().catch(() => {}));
  return { ctx, page };
}
async function go(page, p) {
  await page.goto(BASE + p, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(400);
}
async function waitApi(page, method, re, fn, timeout = 15000) {
  const [resp] = await Promise.all([page.waitForResponse((r) => r.request().method() === method && re.test(r.url()), { timeout }), fn()]);
  let j = null; try { j = await resp.json(); } catch { /* not json */ }
  return { status: resp.status(), j };
}
const dlg = (page) => page.locator('dialog.ad-dlg[open]').last();
const demoCalls = (page) => page.evaluate(() => [...(window.__bctApiLog || []), ...(window.__adApiLog || [])].filter((x) => x.demo).map((x) => `${x.method} ${x.url}`));
async function typeOtp(page, scope, code) {
  const boxes = page.locator(`${scope} input`);
  const n = await boxes.count();
  if (n >= 6) { await boxes.first().click(); await page.keyboard.type(code, { delay: 40 }); } else { await boxes.first().fill(code); }
}

// ------------------------------------------------------------------------------------------------ main
(async () => {
  const sink = await smtpSink();
  const server = await startServer(sink.port);
  const browser = await chromium.launch({ headless: !HEADED });
  const admin = client();
  const user = client();
  try {
    // ============================================================== 1. register in the app UI + verify by mail
    const U = await newCtx(browser);
    await go(U.page, '/vi/app/register?skipIntro=true');
    // step 1: names, e-mail, phone -> Continue; step 2: password, confirm, terms -> Create
    await U.page.fill('#firstName', 'Lan'); await U.page.fill('#lastName', 'Tran');
    await U.page.fill('#email', USER.email); await U.page.fill('#phone', '0912 345 678');
    await U.page.click('[data-next]'); await U.page.waitForTimeout(200);
    await U.page.fill('#password', USER.password); await U.page.fill('#confirmPassword', USER.password);
    await U.page.check('[data-terms]', { force: true }); await U.page.waitForTimeout(100);
    let mark = lastMailId();
    const r1 = await waitApi(U.page, 'POST', /\/api\/auth\/register$/, () => U.page.click('[data-create]'));
    const token = await mailMatch(USER.email, /verify\?token=([A-Za-z0-9_\-.%]+)/, mark);
    step('REG-1', 'Customer registers in /vi/app/register against the real API; the verify mail reaches the mail catcher', r1.status === 201 && !!token, { status: r1.status, msg: r1.j && r1.j.message, token: !!token });
    await U.page.goto(`${BASE}/api/auth/verify?token=${token}`, { waitUntil: 'domcontentloaded' });
    await U.page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    const vu = q('SELECT email_verified_at FROM users WHERE email = ?', USER.email)[0];
    step('REG-2', 'Opening the mailed link verifies the e-mail (users.email_verified_at set) and lands in the app', !!(vu && vu.email_verified_at) && /\/app\//.test(U.page.url()), { landed: new URL(U.page.url()).pathname, verified: vu && vu.email_verified_at });

    // sign in through the app login form (the verify redirect may already have signed in)
    if (!(await U.ctx.cookies()).some((c) => /bct_sid/.test(c.name)) || /login/.test(U.page.url())) {
      await go(U.page, '/vi/app/login');
      await U.page.fill('[data-login] [name=email]', USER.email);
      await U.page.fill('[data-login] [name=password]', USER.password);
      const lg = await waitApi(U.page, 'POST', /\/api\/auth\/login$/, () => U.page.click('[data-login] button[type=submit]'));
      await U.page.waitForURL((u) => !/\/login/.test(u.pathname), { timeout: 15000 }).catch(() => {});
      step('REG-3', 'Customer signs in through /vi/app/login (session cookie)', lg.status === 200, { status: lg.status, landed: new URL(U.page.url()).pathname });
    } else step('REG-3', 'Customer is signed in after verifying (session cookie)', true, new URL(U.page.url()).pathname);
    await user.post('/api/auth/login', { email: USER.email, password: USER.password });
    await go(U.page, '/vi/app/dashboard');
    step('REG-4', '/vi/app/dashboard renders for the signed-in customer (no redirect to login)', /\/vi\/app\/dashboard/.test(U.page.url()) && (await U.page.locator('h1').count()) > 0, new URL(U.page.url()).pathname);

    // ============================================================== 2. connect an Exness account (request)
    // the app's Exness flow (like the source): the Exness account e-mail -> 6-digit code to that e-mail -> verify
    await go(U.page, '/vi/app/rebates/connect?type=forex&exchange=exness');
    const names = await U.page.$$eval('.m-exitem .m-exitem__name', (a) => a.map((x) => x.textContent.trim()));
    step('FX-0', 'The connect picker lists only Exness, XM, Vantage from the live /api/exchanges', JSON.stringify(names) === JSON.stringify(['Exness', 'XM', 'Vantage']), names);
    await U.page.click('[data-fxadd]').catch(() => {}); await U.page.waitForTimeout(400);
    await U.page.click('[data-have="existing"]').catch(() => {}); await U.page.waitForTimeout(300);
    const guide = await U.page.locator('.ap-xguide').innerText().catch(() => '');
    const code = (/\b(bc1000)\b/.exec(guide) || [])[1] || null;
    await U.page.locator('[data-fxform] [name=fxemail]').click();
    await U.page.keyboard.type(EXNESS_EMAIL, { delay: 5 });
    await U.page.waitForTimeout(150);
    mark = lastMailId();
    const cx = await waitApi(U.page, 'POST', /\/api\/user\/user-forex-exchanges$/, () => U.page.click('[data-fxform] button[type=submit]'));
    const link = q(`SELECT f.id, f.uid, f.status, e.slug FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id ORDER BY f.id DESC LIMIT 1`)[0];
    step('FX-1', `Customer requests an Exness link with the Exness account e-mail in /vi/app/rebates/connect (partner code ${code}, change-partner guide with one.toexness.com/a/bc1000)`, cx.status === 201 && link && link.slug === 'exness' && link.uid === EXNESS_EMAIL && link.status === 'pending' && code === 'bc1000' && /one\.toexness\.com\/a\/bc1000/.test(guide), { status: cx.status, msg: cx.j && cx.j.message, errors: cx.j && cx.j.errors, link });
    const fxCode = await mailMatch(EXNESS_EMAIL, CODE_RE, mark);
    await U.page.waitForSelector('[data-codewrap] input', { timeout: 8000 }).catch(() => {});
    const codeUi = await U.page.locator('[data-codewrap]').count();
    await U.page.locator('[data-codewrap] input').first().click().catch(() => {});
    await U.page.keyboard.type(fxCode || '000000', { delay: 40 });
    await U.page.waitForTimeout(300);
    // the code field auto-submits at 6 digits (POST .../verify-email); click Verify only if it did not
    const sub = U.page.locator('[data-codewrap] button[type=submit]');
    if (await sub.isEnabled().catch(() => false)) await sub.click().catch(() => {});
    await U.page.waitForTimeout(900);
    const fv = { status: await U.page.evaluate(() => (window.__bctApiLog || []).filter((x) => /verify-email$/.test(x.url)).map((x) => x.status).pop() || 0) };
    const lv = q('SELECT email_verified_at FROM user_forex_exchanges WHERE id = ?', link && link.id)[0];
    const fxTxt = await U.page.locator('[data-m-body]').innerText().catch(() => '');
    step('FX-2', 'The code goes to the Exness account e-mail; typing it in the app verifies the link (still pending for the admin)', !!fxCode && codeUi === 1 && fv.status === 200 && !!(lv && lv.email_verified_at), { code: !!fxCode, codeUi, verify: fv.status, verified: lv && lv.email_verified_at, ui: fxTxt.replace(/\s+/g, ' ').slice(0, 160) });

    // ============================================================== 3. admin approves it
    mark = lastMailId();
    await admin.post('/api/auth/register', { name: ADMIN.name, email: ADMIN.email, password: ADMIN.password, password_confirmation: ADMIN.password });
    const at = await mailMatch(ADMIN.email, /verify\?token=([A-Za-z0-9_\-.%]+)/, mark);
    await admin.call('GET', '/api/auth/verify?token=' + at);
    const al = await admin.post('/api/auth/login', { email: ADMIN.email, password: ADMIN.password });
    const A = await newCtx(browser);
    await go(A.page, '/vi/app/login?callbackUrl=%2Fadmin');
    await A.page.fill('[data-login] [name=email]', ADMIN.email);
    await A.page.fill('[data-login] [name=password]', ADMIN.password);
    const alg = await waitApi(A.page, 'POST', /\/api\/auth\/login$/, () => A.page.click('[data-login] button[type=submit]'));
    step('ADM-0', 'Admin (ADMIN_EMAILS) verifies by mail and signs in through the app login', !!at && al.status === 200 && alg.status === 200, { token: !!at, api: al.status, ui: alg.status });
    await go(A.page, '/admin/user-forex-exchanges');
    const row = A.page.locator('#ad-page tr', { hasText: EXNESS_EMAIL }).first();
    await row.waitFor({ timeout: 10000 }).catch(() => {});
    step('ADM-1', 'The pending Exness link is listed in /admin/user-forex-exchanges', (await row.count()) > 0, (await row.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160));
    await row.locator('[data-act="approve"]').click();
    const adlg = await dlg(A.page).innerText().catch(() => '');
    await dlg(A.page).locator('#cf-in').fill(MT5).catch(() => {});
    const ap = await waitApi(A.page, 'PATCH', /\/api\/admin\/user-forex-exchanges\/\d+\/status$/, () => dlg(A.page).locator('[data-ok]').first().click());
    const linkNow = q('SELECT status, account_number FROM user_forex_exchanges WHERE id = ?', link && link.id)[0];
    step('ADM-2', `Admin approves it from the UI (dialog shows "email verified") and records MT5 ${MT5} from the partner area`, ap.status === 200 && linkNow && linkNow.status === 'approved' && linkNow.account_number === MT5 && /email đã xác minh/.test(adlg), { status: ap.status, msg: ap.j && ap.j.message, row: linkNow, dialog: adlg.replace(/\s+/g, ' ').slice(0, 160) });

    // ============================================================== 4. import credits (Exness CSV + root code)
    const ex = q(`SELECT id, rebate_rules FROM exchanges WHERE slug = 'exness'`)[0];
    const csv = path.join(TMP, 'exness-week.csv');
    fs.writeFileSync(csv, 'Client account,Volume (lots),Reward\n' + `${MT5},12.5,62.50\n` + '89999999,1,5.00\n');
    await go(A.page, '/admin/affiliate-import');
    await A.page.setInputFiles('[data-form] input[type=file]', csv);
    await A.page.selectOption('[data-form] [name=exchange_id]', String(ex.id));
    await A.page.fill('[data-form] [name=import_time_from]', '2026-11-23');
    await A.page.fill('[data-form] [name=import_time_to]', '2026-11-29');
    const pv = await waitApi(A.page, 'POST', /\/api\/admin\/affiliate\/preview-excel$/, () => A.page.click('[data-preview]'));
    const pvd = (pv.j && pv.j.data) || {};
    const prow = (pvd.rows || []).find((r) => r.uid === MT5);
    step('IMP-1', 'Preview of the Exness report: the linked MT5 account matches, the unknown one does not', pv.status === 200 && prow && prow.status === 'valid' && prow.link_id === (link && link.id), { status: pv.status, totals: pvd.totals, row: prow && { status: prow.status, cashback: prow.cashback } });
    await A.page.waitForSelector('[data-import]:not([disabled])', { timeout: 8000 }).catch(() => {});
    await A.page.click('[data-import]');
    mark = lastMailId();
    const ic = await waitApi(A.page, 'POST', /\/api\/admin\/affiliate\/import-code$/, () => dlg(A.page).locator('[data-otp-send]').first().click());
    const icode = await mailMatch(ADMIN.email, CODE_RE, mark);
    await dlg(A.page).locator('[name=email_code]').fill(icode || '000000');
    const im = await waitApi(A.page, 'POST', /\/api\/admin\/affiliate\/import-excel$/, () => dlg(A.page).locator('[data-go]').click());
    const imd = (im.j && im.j.data) || {};
    const w1 = await user.get('/api/user/wallet');
    const credited = Number(imd.wallet_credited);
    step('IMP-2', 'Import with the mailed root code credits the customer wallet', ic.status === 200 && !!icode && im.status === 200 && imd.imported === 1 && credited > 0 && Number(w1.data && w1.data.balance) === credited, { code: ic.status, import: im.status, imported: imd.imported, credited, balance: w1.data && w1.data.balance, rules: ex.rebate_rules });
    await go(U.page, '/vi/app/dashboard');
    const dashTxt = await U.page.locator('main').innerText().catch(() => '');
    step('IMP-3', 'The customer dashboard shows the credited balance from the live API', dashTxt.includes(credited.toFixed(2)), dashTxt.replace(/\s+/g, ' ').slice(0, 200));

    // ============================================================== 5. withdraw request in the app UI
    // add a TRC20 wallet (Settings -> Withdrawal wallets: chain + address + label -> OTP by mail)
    await go(U.page, '/vi/app/settings/wallets');
    const wform = U.page.locator('[data-st-wadd]');
    const chains = await wform.locator('[name=chain] option').evaluateAll((o) => o.map((x) => x.value));
    await wform.locator('[name=chain]').selectOption(chains.includes('tron') ? 'tron' : chains[0]);
    await wform.locator('[name=address]').fill(ADDR);
    await wform.locator('[name=label]').fill('Live TRC20');
    mark = lastMailId();
    const wa = await waitApi(U.page, 'POST', /\/api\/user\/whitelist-addresses\/batch$/, () => wform.locator('[data-st-wsubmit]').click());
    const wcode = await mailMatch(USER.email, CODE_RE, mark);
    await U.page.waitForSelector('[name=otp]', { timeout: 8000 }).catch(() => {});
    await U.page.locator('[name=otp]').last().fill(wcode || '000000');
    const wv = await waitApi(U.page, 'POST', /\/api\/user\/whitelist-addresses\/verify-otp$/, () => U.page.locator('[data-go]').last().click());
    const wl = q('SELECT * FROM whitelist_addresses ORDER BY id DESC LIMIT 1')[0];
    step('WD-1', 'Customer adds a TRC20 withdrawal wallet in /vi/app/settings/wallets and confirms the mailed OTP', [200, 201].includes(wa.status) && wv.status === 200 && wl && wl.address === ADDR, { chains, add: wa.status, msg: wa.j && wa.j.message, verify: wv.status, vmsg: wv.j && wv.j.message, row: wl && { network: wl.network, address: wl.address } });

    await go(U.page, '/vi/app/rebates/withdraw');
    await U.page.waitForTimeout(800);
    const amount = String(Math.min(30, Math.floor(credited)));
    await U.page.click('[data-chain="tron"]').catch(() => {}); await U.page.waitForTimeout(300);
    await U.page.fill('#withdraw-amount', amount);
    await U.page.locator('#withdraw-amount').blur();
    await U.page.waitForTimeout(300);
    const wsum = await U.page.locator('.m-wsum').innerText().catch(() => '');
    mark = lastMailId();
    const dr = await waitApi(U.page, 'POST', /\/api\/user\/transactions$/, () => U.page.click('#withdraw-form button[type=submit], [data-m-body] button[type=submit]'));
    const dcode = await mailMatch(USER.email, CODE_RE, mark);
    await U.page.waitForSelector('.m-modal', { timeout: 8000 }).catch(() => {});
    await U.page.locator('.m-modal #withdraw-otp, .m-modal [data-otp] input').first().click().catch(() => {});
    const dv = await waitApi(U.page, 'POST', /\/api\/user\/withdraw\/verify-otp$/, () => U.page.keyboard.type(dcode || '000000', { delay: 40 }));
    const tx = q(`SELECT * FROM transactions WHERE type = 'withdraw' ORDER BY id DESC LIMIT 1`)[0];
    await U.page.waitForTimeout(800);
    const wdTxt = await U.page.locator('[data-m-body]').innerText().catch(() => '');
    step('WD-2', `Customer requests a ${amount} USDT withdrawal (TRC20) in /vi/app/rebates/withdraw and confirms the mailed OTP (pending)`, dr.status === 200 && [200, 201].includes(dv.status) && tx && tx.status === 'pending', { summary: wsum.replace(/\s+/g, ' ').slice(0, 120), draft: dr.status, msg: dr.j && dr.j.message, errors: dr.j && dr.j.errors, verify: dv.status, vmsg: dv.j && dv.j.message, tx: tx && { id: tx.id, status: tx.status }, ui: wdTxt.replace(/\s+/g, ' ').slice(0, 120) });

    // ============================================================== 6. admin approves the withdrawal
    await go(A.page, '/admin/requests');
    const wrow = A.page.locator('#ad-page tr', { hasText: USER.email }).first();
    await wrow.waitFor({ timeout: 10000 }).catch(() => {});
    step('WD-3', 'The withdrawal is listed in /admin/requests', (await wrow.count()) > 0, '');
    await wrow.locator('[data-act="approve"]').click();
    await dlg(A.page).locator('[name=onchain_transaction_id]').fill('0xlive' + Date.now().toString(16));
    const wap = await waitApi(A.page, 'PATCH', /\/api\/admin\/transactions\/\d+\/status$/, () => dlg(A.page).locator('[data-submit]').click());
    const txNow = q('SELECT status, onchain_transaction_id FROM transactions WHERE id = ?', tx && tx.id)[0];
    const w2 = await user.get('/api/user/wallet');
    step('WD-4', 'Admin approves the payout with a TxID; transaction approved and the wallet debited', wap.status === 200 && txNow && txNow.status === 'approved' && Math.abs(Number(w2.data.balance) - (credited - Number(amount))) < 0.005, { status: wap.status, msg: wap.j && wap.j.message, row: txNow, balance: w2.data && w2.data.balance });
    const mails = q('SELECT template FROM mail_outbox WHERE to_addr = ? ORDER BY id', USER.email).map((r) => r.template);
    step('WD-5', 'The customer got the verify, rebate-credited and withdrawal-status e-mails', ['verify', 'rebate-credited', 'withdrawal-status'].every((t) => mails.includes(t)), mails);

    const verify = await admin.get('/api/admin/audit-log/verify');
    step('OPS-1', 'Audit hash chain intact and the double-entry ledger balances', verify.status === 200 && verify.data.audit.ok && verify.data.ledger.ok, verify.data);
    const demo = [...(await demoCalls(U.page)), ...(await demoCalls(A.page))];
    step('OPS-2', 'No demo data was used (live API only)', demo.length === 0, demo);
  } catch (e) {
    step('FATAL', 'flow aborted', false, e.stack || String(e));
  }
  step('JS', 'No JavaScript errors in the app or admin pages during the flow', pageErrors.length === 0, pageErrors.slice(0, 8));
  const failed = results.filter((r) => !r.pass).length;
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'live-flow.json'), JSON.stringify({ at: new Date().toISOString(), base: BASE, passed: results.length - failed, failed, results }, null, 2));
  console.log(`\n${results.length - failed}/${results.length} passed`);
  if (failed) console.log('--- api log tail ---\n' + server.log().split('\n').slice(-25).join('\n'));
  if (KEEP) { console.log(`server left running on ${BASE} (DB ${DB_PATH}); Ctrl+C to stop`); return; }
  await browser.close();
  server.child.kill();
  sink.srv.close();
  process.exit(failed ? 1 : 0);
})();
