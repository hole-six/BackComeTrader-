// HTTP integration tests for the rebate platform: roles, UID-link queue, affiliate import + rebate crediting,
// withdrawals (OTP, approve/reject/complete), root wallet adjustments, rewards, referral, 2FA, inbox, broadcast.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { totp } from '../lib/totp.mjs';

const PW = 'Secret123';

async function verified(t, email, extra = {}) {
  await t.client().post('/api/auth/register', { name: email.split('@')[0], email, password: PW, ...extra });
  const link = linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=');
  await t.client().get(link.replace(ORIGIN, ''));
}
async function login(t, email) {
  const c = t.client();
  const r = await c.post('/api/auth/login', { email, password: PW });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return c;
}
/** The 6-digit code in the latest mail to `to`. */
async function lastCode(t, to) {
  const m = (await t.mails()).filter((x) => x.to === to).at(-1);
  return /\b(\d{6})\b/.exec(m.subject)[1];
}
function multipart(fields, file) {
  const b = '----bct' + Math.random().toString(16).slice(2);
  const parts = [];
  for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  if (file) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\nContent-Type: text/csv\r\n\r\n`), Buffer.from(file.data), Buffer.from('\r\n'));
  parts.push(Buffer.from(`--${b}--\r\n`));
  return { body: Buffer.concat(parts), headers: { 'Content-Type': `multipart/form-data; boundary=${b}` } };
}
const send = (c, method, path, mp) => c.req(method, path, { body: mp.body, headers: mp.headers });

describe('rebate platform', () => {
  let t, root, boss, alice, bob, okxId, xmId;
  const ids = {};

  before(async () => {
    // The rebate engine is tested with every known venue offered (SUPPORTED_VENUES=all: the switch is reversible);
    // the default 3-broker catalogue is covered by supported.test.mjs.
    t = await startApp({ google: false, env: { SUPPORTED_VENUES: 'all' } });
    for (const e of ['admin@example.com', 'boss@example.com', 'alice@example.com', 'staff@example.com', 'editor@example.com']) await verified(t, e);
    root = await login(t, 'admin@example.com');
    boss = await login(t, 'boss@example.com');
    alice = await login(t, 'alice@example.com');
    const ex = (await alice.get('/api/exchanges?paginate=false')).body.data;
    okxId = ex.find((e) => e.slug === 'okx').id;
    xmId = ex.find((e) => e.slug === 'xm').id;
    const ref = (await alice.get('/api/user/profile')).body.data.referral_code;
    await verified(t, 'bob@example.com', { referral_code: ref });
    bob = await login(t, 'bob@example.com');
  });
  after(async () => { await t.close(); });

  test('catalogue is seeded from brokers.json with partner codes and rebate rules', async () => {
    const r = await root.get(`/api/admin/exchanges/${okxId}`);
    assert.equal(r.status, 200);
    assert.equal(r.body.data.rules.backcom_pct, 30);
    // hidden-by-default venues carry no partner code of the old site
    assert.equal(r.body.data.partner_codes.length, 0);
    const exness = (await alice.get('/api/exchanges?paginate=false')).body.data.find((e) => e.slug === 'exness');
    assert.equal((await root.get(`/api/admin/exchanges/${exness.id}`)).body.data.partner_codes[0].code, 'bc1000');
    assert.equal((await alice.get('/api/exchanges?paginate=false')).body.data.length, 19);
  });

  test('roles: 401 signed out, 403 for users, root-only money ops, staff and editor scopes', async () => {
    assert.equal((await t.client().get('/api/admin/users')).status, 401);
    assert.equal((await alice.get('/api/admin/users')).status, 403);
    const me = (await root.get('/api/admin/me')).body.data;
    assert.equal(me.root, true);
    assert.ok(me.permissions.includes('wallets.adjust'));
    assert.equal((await boss.get('/api/admin/me')).body.data.root, false);
    const users = (await root.get('/api/admin/users?per_page=50')).body.data.users;
    ids.alice = users.find((u) => u.email === 'alice@example.com').id;
    ids.bob = users.find((u) => u.email === 'bob@example.com').id;
    ids.staff = users.find((u) => u.email === 'staff@example.com').id;
    ids.editor = users.find((u) => u.email === 'editor@example.com').id;
    // only the root may grant roles
    assert.equal((await boss.req('PUT', `/api/admin/users/${ids.staff}`, { json: { role: 'staff' } })).status, 403);
    assert.equal((await root.req('PUT', `/api/admin/users/${ids.staff}`, { json: { role: 'staff' } })).status, 200);
    assert.equal((await root.req('PUT', `/api/admin/users/${ids.editor}`, { json: { role: 'editor' } })).status, 200);
    const staff = await login(t, 'staff@example.com');
    const editor = await login(t, 'editor@example.com');
    assert.equal((await staff.get('/api/admin/user-exchanges')).status, 200);
    assert.equal((await staff.get('/api/admin/settings')).status, 403);
    assert.equal((await staff.req('PATCH', '/api/admin/transactions/1/status', { json: { status: 'rejected' } })).status, 403);
    assert.equal((await editor.get('/api/admin/users')).status, 403);
    assert.equal((await editor.get('/api/admin/categories')).status, 200);
    // non-root admin cannot move money
    const w = (await boss.get(`/api/admin/wallets/user/${ids.alice}`)).body.data;
    const r = await boss.post(`/api/admin/wallets/${w.id}/adjust-code`, { direction: 'credit', amount: '5', note: 'x' });
    assert.equal(r.status, 403);
    assert.equal(r.body.message, 'root_admin_only');
    // CSRF: no Origin -> 403
    assert.equal((await root.req('PUT', `/api/admin/users/${ids.staff}`, { json: { tier: 'vip1' }, origin: false })).status, 403);
    ids.staffClient = staff;
    ids.editorClient = editor;
  });

  test('editor writes drafts but cannot publish', async () => {
    const cat = await root.post('/api/admin/categories', { name: 'Tin tức' });
    assert.equal(cat.status, 201);
    const draft = await ids.editorClient.post('/api/admin/posts', { title: 'Draft one', content: '<p>Hello</p>', category_id: cat.body.data.id });
    assert.equal(draft.status, 201);
    const pub = await ids.editorClient.post('/api/admin/posts', { title: 'Pub', content: '<p>x</p>', category_id: cat.body.data.id, is_published: true });
    assert.equal(pub.status, 422);
    assert.deepEqual(pub.body.errors.is_published, ['editor_cannot_publish']);
    const ok2 = await root.req('PUT', `/api/admin/posts/${draft.body.data.id}`, { json: { is_published: true } });
    assert.equal(ok2.body.data.is_published, true);
    assert.equal((await t.client().get('/api/posts/draft-one')).body.data.title, 'Draft one');
  });

  test('UID link queue: submit, duplicate, reject with e-mail, reconnect, approve', async () => {
    const r = await alice.post('/api/user/user-exchanges', { exchange_id: okxId, uid: '1001' });
    assert.equal(r.status, 201);
    assert.equal(r.body.data.status, 'pending');
    ids.link = r.body.data.id;
    assert.equal((await bob.post('/api/user/user-exchanges', { exchange_id: okxId, uid: '1001' })).status, 409);
    assert.equal((await alice.post('/api/user/user-exchanges', { exchange_id: xmId, uid: '1001' })).body.errors.exchange_id[0], 'use_forex_endpoint');
    const q = await root.get('/api/admin/user-exchanges?status=pending');
    assert.equal(q.body.data.user_exchanges.length, 1);
    assert.equal((await root.req('PATCH', `/api/admin/user-exchanges/${ids.link}/status`, { json: { status: 'rejected' } })).status, 422);
    const n0 = (await t.mails()).length;
    const rej = await ids.staffClient.req('PATCH', `/api/admin/user-exchanges/${ids.link}/status`, { json: { status: 'rejected', reject_reason: 'UID not under our code' } });
    assert.equal(rej.status, 200);
    const mail = (await t.mails()).slice(n0).find((m) => m.to === 'alice@example.com');
    assert.match(mail.subject, /Từ chối/);
    assert.match(mail.text, /UID not under our code/);
    const notes = (await alice.get('/api/user/notifications')).body.data;
    assert.equal(notes[0].type, 'exchange_rejected');
    assert.equal((await root.req('PATCH', `/api/admin/user-exchanges/${ids.link}/status`, { json: { status: 'inactive' } })).status, 409, 'rejected -> inactive is not a transition');
    assert.equal((await alice.post(`/api/user/user-exchanges/${ids.link}/reconnect`, { uid: '1001' })).body.data.status, 'pending');
    const ok1 = await root.req('PATCH', `/api/admin/user-exchanges/${ids.link}/status`, { json: { status: 'approved' } });
    assert.equal(ok1.body.data.status, 'approved');
    // bob links an approved OKX UID and an XM account
    const b1 = await bob.post('/api/user/user-exchanges', { exchange_id: okxId, uid: '2002' });
    await root.req('PATCH', `/api/admin/user-exchanges/${b1.body.data.id}/status`, { json: { status: 'approved' } });
    const fx = await bob.post('/api/user/user-forex-exchanges', { exchange_id: xmId, connection_data: { mt5_account: '880011' } });
    assert.equal(fx.status, 201);
    await root.req('PATCH', `/api/admin/user-forex-exchanges/${fx.body.data.id}/status`, { json: { status: 'approved' } });
  });

  const CSV = 'Client UID,Commission (USDT),Trading volume\n1001,30,250000\n2002,15.50,2000000\n9999,4,100\n';
  test('affiliate import: preview -> root code -> import credits wallets with the site rules', async () => {
    const pv = await send(boss, 'POST', '/api/admin/affiliate/preview-excel', multipart({ exchange_id: okxId, import_time_from: '2026-11-23', import_time_to: '2026-11-29' }, { name: 'okx.csv', data: CSV }));
    assert.equal(pv.status, 200, JSON.stringify(pv.body));
    const p = pv.body.data;
    assert.equal(p.totals.rows, 3);
    assert.equal(p.totals.valid, 2);
    assert.equal(p.rows.find((r) => r.uid === '9999').status, 'no_user');
    // OKX: fee = commission x 100 / 30, credit = fee x 30 % = the commission
    assert.equal(p.rows.find((r) => r.uid === '1001').cashback, 30);
    assert.equal(p.totals.cashback, 45.5);
    // only root may request the code / import
    assert.equal((await send(boss, 'POST', '/api/admin/affiliate/import-code', multipart({ exchange_id: okxId, import_time_from: '2026-11-23', import_time_to: '2026-11-29' }, { name: 'okx.csv', data: CSV }))).status, 403);
    const code = await root.post('/api/admin/affiliate/import-code', { bound: p.bound });
    assert.equal(code.status, 200);
    const emailCode = await lastCode(t, 'admin@example.com');
    const bad = await send(root, 'POST', '/api/admin/affiliate/import-excel', multipart({ exchange_id: okxId, import_time_from: '2026-11-23', import_time_to: '2026-11-29', email_code: emailCode === '000000' ? '111111' : '000000' }, { name: 'okx.csv', data: CSV }));
    assert.equal(bad.status, 422);
    const imp = await send(root, 'POST', '/api/admin/affiliate/import-excel', multipart({ exchange_id: okxId, import_time_from: '2026-11-23', import_time_to: '2026-11-29', email_code: emailCode }, { name: 'okx.csv', data: CSV }));
    assert.equal(imp.status, 200, JSON.stringify(imp.body));
    assert.equal(imp.body.data.imported, 2);
    assert.equal(imp.body.data.wallet_credited, 45.5);
    assert.equal((await alice.get('/api/user/wallet')).body.data.balance, '30.00');
    assert.equal((await bob.get('/api/user/wallet')).body.data.balance, '15.50');
    const sum = (await alice.get('/api/user/transactions/summary')).body.data;
    assert.equal(sum.transactions.data[0].type, 'cashback');
    assert.equal(sum.transactions.data[0].exchange.name, 'OKX');
    assert.equal(sum.summary.balance.current, '30.00');
    const mail = (await t.mails()).filter((m) => m.to === 'alice@example.com').at(-1);
    assert.match(mail.subject, /hoàn phí/);
    // same file + period again: duplicate period, no second credit, even with a fresh code
    const pv2 = (await send(root, 'POST', '/api/admin/affiliate/preview-excel', multipart({ exchange_id: okxId, import_time_from: '2026-11-23', import_time_to: '2026-11-29' }, { name: 'okx.csv', data: CSV }))).body.data;
    assert.equal(pv2.totals.valid, 0);
    assert.equal(pv2.rows.find((r) => r.uid === '1001').status, 'duplicate_period');
    assert.equal((await root.post('/api/admin/affiliate/import-code', { bound: pv2.bound })).status, 422, 'nothing to import');
    assert.equal((await alice.get('/api/user/wallet')).body.data.balance, '30.00');
    // forex (XM 90 % of IB commission) via XLSX-free CSV with semicolons and MT account column
    const fxCsv = 'Account;Lots;Commission\n880011;10;100,00\n';
    const pf = (await send(root, 'POST', '/api/admin/affiliate/preview-excel', multipart({ exchange_id: xmId, import_time_from: '2026-11-01', import_time_to: '2026-11-30' }, { name: 'xm.csv', data: fxCsv }))).body.data;
    assert.equal(pf.rows[0].cashback, 90);
    await root.post('/api/admin/affiliate/import-code', { bound: pf.bound });
    const c2 = await lastCode(t, 'admin@example.com');
    const fi = await send(root, 'POST', '/api/admin/affiliate/import-excel', multipart({ exchange_id: xmId, import_time_from: '2026-11-01', import_time_to: '2026-11-30', email_code: c2 }, { name: 'xm.csv', data: fxCsv }));
    assert.equal(fi.body.data.wallet_credited, 90);
    assert.equal((await bob.get('/api/user/wallet')).body.data.balance, '105.50');
    assert.equal((await bob.get('/api/user/user-forex-exchanges')).body.data[0].rebate_earned, 90);
  });

  test('withdrawals: whitelist OTP, request OTP, hold, reject refund, approve, complete', async () => {
    // whitelist an on-chain address (OTP)
    const wl = await alice.post('/api/user/whitelist-addresses', { network: 'tron', address: 'TXYZabc1234567890', label: 'main' });
    assert.equal(wl.status, 201);
    assert.equal(wl.body.data.verified, false);
    assert.equal((await alice.post('/api/user/transactions', { type: 'withdraw', amount: '20', detail: JSON.stringify({ network: 'tron', address: 'TOTHER999' }) })).body.errors.address[0], 'not_whitelisted');
    await alice.post('/api/user/whitelist-addresses/verify-otp', { otp: await lastCode(t, 'alice@example.com') });
    const wlId = wl.body.data.id;
    assert.equal((await alice.post('/api/user/transactions', { type: 'withdraw', amount: '5', whitelist_address_id: wlId })).body.message, 'below_minimum');
    assert.equal((await alice.post('/api/user/transactions', { type: 'withdraw', amount: '500', whitelist_address_id: wlId })).body.message, 'insufficient_funds');
    const req = await alice.post('/api/user/transactions', { type: 'withdraw', amount: '20', whitelist_address_id: wlId });
    assert.equal(req.body.data.otp_required, true);
    assert.equal((await alice.post('/api/user/withdraw/verify-otp', { otp: '000001' })).status, 422);
    const otp = await lastCode(t, 'alice@example.com');
    const v = await alice.post('/api/user/withdraw/verify-otp', { otp, email: 'alice@example.com' });
    assert.equal(v.status, 201, JSON.stringify(v.body));
    assert.equal(v.body.data.status, 'pending');
    assert.equal(v.body.data.fee, '2.50');
    ids.wd1 = v.body.data.id;
    let w = (await alice.get('/api/user/wallet')).body.data;
    assert.deepEqual([w.balance, w.pending_withdraw], ['10.00', '20.00']);
    // a second pending request is blocked by withdraw.limits.max_pending_per_user = 1
    assert.equal((await alice.post('/api/user/transactions', { type: 'withdraw', amount: '10', whitelist_address_id: wlId })).body.message, 'pending_limit');
    // admin rejects -> refund + e-mail
    const n0 = (await t.mails()).length;
    const rej = await boss.req('PATCH', `/api/admin/transactions/${ids.wd1}/status`, { json: { status: 'rejected', note: 'Wrong network' } });
    assert.equal(rej.status, 200);
    assert.equal(rej.body.data.status, 'rejected');
    const m = (await t.mails()).slice(n0).find((x) => x.to === 'alice@example.com');
    assert.match(m.subject, /Bị từ chối/);
    assert.match(m.text, /Wrong network/);
    w = (await alice.get('/api/user/wallet')).body.data;
    assert.deepEqual([w.balance, w.pending_withdraw], ['30.00', '0.00']);
    assert.equal((await boss.req('PATCH', `/api/admin/transactions/${ids.wd1}/status`, { json: { status: 'approved', onchain_transaction_id: 'abc' } })).status, 409, 'rejected is final');
    // new request, approve needs the on-chain id
    await alice.post('/api/user/transactions', { type: 'withdraw', amount: '25', whitelist_address_id: wlId });
    const v2 = await alice.post('/api/user/withdraw/verify-otp', { otp: await lastCode(t, 'alice@example.com') });
    ids.wd2 = v2.body.data.id;
    assert.equal((await boss.req('PATCH', `/api/admin/transactions/${ids.wd2}/status`, { json: { status: 'approved' } })).status, 422);
    assert.equal((await boss.req('PATCH', `/api/admin/transactions/${ids.wd2}/status`, { json: { status: 'completed' } })).status, 409, 'pending -> completed skips approval');
    const ap = await boss.req('PATCH', `/api/admin/transactions/${ids.wd2}/status`, { json: { status: 'approved', onchain_transaction_id: '0xfeed' } });
    assert.equal(ap.body.data.status, 'approved');
    assert.equal(ap.body.data.onchain_transaction_id, '0xfeed');
    const done = await boss.req('PATCH', `/api/admin/transactions/${ids.wd2}/status`, { json: { status: 'completed' } });
    assert.equal(done.body.data.status, 'completed');
    w = (await alice.get('/api/user/wallet')).body.data;
    assert.deepEqual([w.balance, w.pending_withdraw], ['5.00', '0.00']);
    const audit = (await root.get('/api/admin/audit-log/verify')).body.data;
    assert.equal(audit.ledger.ok, true);
    assert.equal(audit.audit.ok, true);
    const pa = (await root.get(`/api/admin/payout-audit/${ids.wd2}`)).body.data;
    assert.equal(pa.ledger.ok, true);
    assert.ok(pa.risk.score >= 0 && pa.risk.score <= 100);
  });

  test('mandatory audit setting blocks approval until the audit file was opened', async () => {
    await root.req('PUT', '/api/admin/settings', { json: { key: 'withdraw.audit', value: { enabled: true, from_amount: 10, from_risk_score: 101 } } });
    t.advance(31_000);
    // bob withdraws to his connected OKX UID (internal transfer, no whitelist needed)
    const r = await bob.post('/api/user/transactions', { type: 'withdraw', amount: '20', detail: JSON.stringify({ network: 'okx_internal_transfer', address: '2002' }) });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const v = await bob.post('/api/user/withdraw/verify-otp', { otp: await lastCode(t, 'bob@example.com') });
    const id = v.body.data.id;
    const blocked = await boss.req('PATCH', `/api/admin/transactions/${id}/status`, { json: { status: 'approved', onchain_transaction_id: 'internal-1' } });
    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.message, 'audit_required');
    await boss.get(`/api/admin/payout-audit/${id}?mark=1`);
    assert.equal((await boss.req('PATCH', `/api/admin/transactions/${id}/status`, { json: { status: 'approved', onchain_transaction_id: 'internal-1' } })).status, 200);
    assert.equal((await bob.post('/api/user/transactions', { type: 'withdraw', amount: '10', detail: JSON.stringify({ network: 'okx_internal_transfer', address: '7777' }) })).body.message, 'uid_not_connected');
  });

  test('root wallet adjustment: code bound to amount, request_id idempotency (409), no overdraft', async () => {
    const w = (await root.get(`/api/admin/wallets/user/${ids.alice}`)).body.data;
    assert.equal((await root.post(`/api/admin/wallets/${w.id}/adjust-code`, { direction: 'credit', amount: '12.34', note: 'goodwill' })).status, 200);
    const code = await lastCode(t, 'admin@example.com');
    const wrongAmount = await root.req('PUT', `/api/admin/wallets/${w.id}`, { json: { amount: '99', note: 'goodwill', request_id: 'req-00000001', email_code: code, type: 'deposit' } });
    assert.equal(wrongAmount.status, 422, 'code is bound to 12.34');
    await root.post(`/api/admin/wallets/${w.id}/adjust-code`, { direction: 'credit', amount: '12.34', note: 'goodwill' });
    const code2 = await lastCode(t, 'admin@example.com');
    const ok1 = await root.req('PUT', `/api/admin/wallets/${w.id}`, { json: { amount: '12.34', note: 'goodwill', request_id: 'req-00000002', email_code: code2, type: 'deposit' } });
    assert.equal(ok1.status, 200, JSON.stringify(ok1.body));
    assert.equal(ok1.body.data.balance, '17.34');
    const again = await root.req('PUT', `/api/admin/wallets/${w.id}`, { json: { amount: '12.34', note: 'goodwill', request_id: 'req-00000002', email_code: code2, type: 'deposit' } });
    assert.equal(again.status, 409);
    assert.equal(again.body.message, 'already_applied');
    await root.post(`/api/admin/wallets/${w.id}/adjust-code`, { direction: 'deduct', amount: '1000', note: 'x' });
    const c3 = await lastCode(t, 'admin@example.com');
    const over = await root.req('PUT', `/api/admin/wallets/${w.id}`, { json: { amount: '1000', note: 'x', request_id: 'req-00000003', email_code: c3, type: 'withdraw' } });
    assert.equal(over.status, 422);
    assert.equal(over.body.message, 'insufficient_funds');
    const log = (await root.get(`/api/admin/audit-log?target_type=wallet&target_id=${w.id}`)).body.data.items;
    assert.ok(log.some((x) => x.action === 'wallet.credit'));
  });

  test('rewards: event claim, check-in, redeem cash voucher (points -> wallet)', async () => {
    const ev = await root.post('/api/admin/events', { title: 'Join Telegram', type: 'social', reward_point: 20000, status: 'active', social_link: 'https://t.me/backcomtrader16666' });
    assert.equal(ev.status, 201);
    const it = await root.post('/api/admin/reward-inventory', { name: 'Voucher 5 USDT', type: 'cash', point: 15000, stock: 10, cash_amount: 5, limit_per_user: 1, unit: 'cash', status: 'active' });
    assert.equal(it.status, 201, JSON.stringify(it.body));
    assert.equal((await root.post('/api/admin/reward-inventory', { name: 'Bad cash', type: 'cash', point: 10 })).body.errors.cash_amount[0], 'required');
    const grouped = (await alice.get('/api/user/events?group_by=claim_status')).body.data;
    assert.equal(grouped.claimable.length, 1);
    assert.equal((await alice.post(`/api/user/events/${ev.body.data.id}/claim`, {})).status, 200);
    assert.equal((await alice.post(`/api/user/events/${ev.body.data.id}/claim`, {})).status, 409);
    const ci = await alice.post('/api/user/checkin', {});
    assert.equal(ci.body.data.streak, 1);
    assert.equal((await alice.post('/api/user/checkin', {})).status, 409);
    assert.equal((await alice.get('/api/user/wallet')).body.data.reward_points, 21000);
    const before = (await alice.get('/api/user/wallet')).body.data.balance;
    const rd = await alice.post('/api/user/redemption/redeem', { item_id: it.body.data.id });
    assert.equal(rd.status, 201, JSON.stringify(rd.body));
    assert.equal(rd.body.data.status, 'Complete');
    const after = (await alice.get('/api/user/wallet')).body.data;
    assert.equal(Number(after.balance) - Number(before), 5);
    assert.equal(after.reward_points, 6000);
    assert.equal((await alice.post('/api/user/redemption/redeem', { item_id: it.body.data.id })).body.message, 'limit_reached');
    const stats = (await root.get('/api/admin/events/statistics')).body.data;
    assert.equal(stats.total_rewards_distributed, 20000);
    // swag delivery flow
    const sw = await root.post('/api/admin/reward-inventory', { name: 'Thermos', type: 'swag', point: 1000, stock: 1 });
    const h = await bob.post('/api/user/redemption/redeem', { item_id: sw.body.data.id });
    assert.equal(h.body.message, 'insufficient_points');
    await bob.post('/api/user/checkin', {});
    const h2 = await bob.post('/api/user/redemption/redeem', { item_id: sw.body.data.id, recipient_info: { address: 'HCMC' } });
    assert.equal(h2.body.data.status, 'Pending');
    const p = await root.req('PATCH', `/api/admin/reward-histories/${h2.body.data.id}`, { json: { status: 'Delivery', note: 'GHN 123' } });
    assert.equal(p.body.data.status, 'Delivery');
  });

  test('referral: bob signed up with alice\'s code; claim credits once', async () => {
    await root.req('PUT', '/api/admin/settings', { json: { key: 'rewards.referral', value: { reward_per_million: 10, max_volume_millions: 10, min_volume_usd: 1000000 } } });
    t.advance(31_000);
    const s = (await alice.get('/api/user/referral/reward-summary')).body.data;
    assert.equal(s.total_referred_users, 1);
    assert.equal(s.trading_customer, true);
    assert.equal(s.total_volume, 2000000);
    assert.equal(s.pending_reward, 20);
    const c = await alice.post('/api/user/referral/claim-reward', {});
    assert.equal(c.body.data.total_claimed, 20);
    assert.equal((await alice.post('/api/user/referral/claim-reward', {})).body.message, 'nothing_to_claim');
    const s2 = (await alice.get('/api/user/referral/reward-summary')).body.data;
    assert.deepEqual([s2.claimed_reward, s2.pending_reward], [20, 0]);
    const d = (await root.get(`/api/admin/referrals/user/${ids.alice}/details`)).body.data;
    assert.equal(d.referred_users[0].email, 'bob@example.com');
    assert.equal((await root.req('PUT', `/api/admin/referrals/user/${ids.alice}/config`, { json: { reward_per_million: 15, max_volume_millions: 5 } })).status, 200);
  });

  test('contact feedback is stored, searchable by staff, and downloadable as a spreadsheet', async () => {
    const guest = t.client();
    assert.equal((await guest.post('/api/hub/report', { kind: 'idea', message: 'short' })).status, 422);
    const report = await guest.post('/api/hub/report', { kind: 'idea', message: 'Please improve the chart search.', contact: 'reader@example.com',
      context: { url: '/vi/contact-us?private=omit', lang: 'vi' } });
    assert.equal(report.status, 201);
    assert.equal((await guest.get('/api/admin/feedback/export')).status, 401);
    assert.equal((await bob.get('/api/admin/feedback')).status, 403);
    const list = (await root.get('/api/admin/feedback?search=chart')).body.data;
    assert.equal(list.pagination.total, 1);
    assert.equal(list.feedback[0].page, '/vi/contact-us');
    assert.equal(list.feedback[0].contact, 'reader@example.com');
    const book = await fetch(t.base + '/api/admin/feedback/export', { headers: { Cookie: root.cookieHeader() } });
    assert.equal(book.status, 200);
    assert.equal(book.headers.get('content-disposition'), 'attachment; filename="backcomtrader-feedback.xlsx"');
    const data = Buffer.from(await book.arrayBuffer());
    assert.equal(data.readUInt32LE(0), 0x04034b50);
    assert.ok(data.includes('Please improve the chart search.'));
  });

  test('two-factor sign-in (TOTP) and recovery code', async () => {
    const setup = await bob.post('/api/2fa/setup', { password: PW });
    assert.equal(setup.status, 200);
    const secret = setup.body.data.secret;
    assert.match(setup.body.data.otpauth_url, /^otpauth:\/\/totp\//);
    const en = await bob.post('/api/2fa/enable', { code: totp(secret, t.clock.t) });
    assert.equal(en.status, 200);
    assert.equal(en.body.data.recovery_codes.length, 10);
    const c = t.client();
    const l1 = await c.post('/api/auth/login', { email: 'bob@example.com', password: PW });
    assert.equal(l1.body.data.two_factor_required, true);
    assert.equal((await c.get('/api/auth/me')).status, 401);
    assert.equal((await c.post('/api/2fa/verify', { temp_token: l1.body.data.temp_token, code: '000000' })).status, 422);
    t.advance(30_000);
    const v = await c.post('/api/2fa/verify', { temp_token: l1.body.data.temp_token, code: totp(secret, t.clock.t) });
    assert.equal(v.status, 200);
    assert.equal((await c.get('/api/auth/me')).body.data.user.email, 'bob@example.com');
    const c2 = t.client();
    const l2 = await c2.post('/api/auth/login', { email: 'bob@example.com', password: PW });
    assert.equal((await c2.post('/api/2fa/verify', { temp_token: l2.body.data.temp_token, recovery_code: en.body.data.recovery_codes[0] })).status, 200);
    const c3 = t.client();
    const l3 = await c3.post('/api/auth/login', { email: 'bob@example.com', password: PW });
    assert.equal((await c3.post('/api/2fa/verify', { temp_token: l3.body.data.temp_token, recovery_code: en.body.data.recovery_codes[0] })).status, 422, 'recovery codes work once');
  });

  test('admin 2FA can be required (ADMIN_REQUIRE_2FA)', async () => {
    const t2 = await startApp({ google: false, env: { ADMIN_REQUIRE_2FA: 'true' } });
    try {
      await verified(t2, 'admin@example.com');
      const a = await login(t2, 'admin@example.com');
      const r = await a.get('/api/admin/users');
      assert.equal(r.status, 403);
      assert.equal(r.body.message, 'two_factor_setup_required');
    } finally { await t2.close(); }
  });

  test('ban blocks sign-in and keeps history; e-mail change (root) signs the user out', async () => {
    const st = await root.post(`/api/admin/users/${ids.staff}/ban`, { action: 'ban', reason: 'Spam / Quảng Cáo' });
    assert.equal(st.body.data.ban.reason, 'Spam / Quảng Cáo');
    assert.equal((await t.client().post('/api/auth/login', { email: 'staff@example.com', password: PW })).status, 403);
    assert.equal((await ids.staffClient.get('/api/admin/user-exchanges')).status, 401);
    await root.post(`/api/admin/users/${ids.staff}/ban`, { action: 'unban' });
    assert.equal((await root.get(`/api/admin/users/${ids.staff}/ban`)).body.data.history.length, 2);
    assert.equal((await boss.post(`/api/admin/users/${ids.editor}/email`, { email: 'ed2@example.com', reason: 'Khách Gõ Nhầm Email' })).status, 403);
    const ch = await root.post(`/api/admin/users/${ids.editor}/email`, { email: 'ed2@example.com', reason: 'Khách Gõ Nhầm Email' });
    assert.equal(ch.body.data.email, 'ed2@example.com');
    assert.equal((await ids.editorClient.get('/api/auth/me')).status, 401);
  });

  test('view-as is root-only, read-only and scoped to /api/user/*', async () => {
    assert.equal((await boss.post(`/api/admin/users/${ids.alice}/view-as`, {})).status, 403);
    const va = await root.post(`/api/admin/users/${ids.alice}/view-as`, {});
    assert.equal(va.status, 200);
    const start = await root.get(va.body.data.url);
    assert.equal(start.status, 302);
    assert.equal((await root.get('/api/user/profile')).body.data.email, 'alice@example.com');
    assert.equal((await root.post('/api/user/checkin', {})).status, 403);
    assert.equal((await root.get('/api/admin/me')).body.data.user.email, 'admin@example.com', 'admin API still answers as the admin');
    await root.post('/api/view-as/end', {});
    assert.equal((await root.get('/api/user/profile')).body.data.email, 'admin@example.com');
  });

  test('consult inbox, tickets, broadcast, integrations status', async () => {
    await t.client().post('/api/consult', { name: 'Lead One', email: 'lead@example.com', phone: '0901234567', fillMs: 5000 });
    const list = (await ids.staffClient.get('/api/admin/consult?status=new')).body;
    if (list.success === false) { // staff session ended by the ban above: sign in again
      ids.staffClient = await login(t, 'staff@example.com');
    }
    const inbox = (await ids.staffClient.get('/api/admin/consult?status=new')).body.data;
    assert.equal(inbox.counts.new, 1);
    const lead = inbox.items[0];
    assert.equal(lead.ip_hash10.length, 10);
    const p = await ids.staffClient.req('PATCH', `/api/admin/consult/${lead.id}`, { json: { status: 'contacted', note: 'Called' } });
    assert.equal(p.body.data.status, 'contacted');
    assert.equal(p.body.data.handled_by, 'staff@example.com');
    const tk = await alice.post('/api/user/tickets', { subject: 'Where is my rebate?', category: 'rebate', content: 'Hello' });
    assert.equal(tk.status, 201);
    const rep = await ids.staffClient.post(`/api/admin/tickets/${tk.body.data.id}/contents`, { content: 'Credited on Monday.' });
    assert.equal(rep.body.data.status, 'pending');
    assert.equal((await alice.get('/api/user/tickets')).body.data.unread, 1);
    const dry = await root.post('/api/admin/broadcast', { subject: 'Maintenance', body: 'Back soon', audience: 'all', dry_run: true });
    assert.ok(dry.body.data.recipients >= 3);
    assert.equal((await ids.staffClient.post('/api/admin/broadcast', { subject: 'x', body: 'y' })).status, 403);
    const sent = await root.post('/api/admin/broadcast', { subject: 'Maintenance', body: 'Back soon', audience: 'has_balance', in_app: true });
    assert.equal(sent.status, 202);
    const integ = (await root.get('/api/admin/integrations')).body.data;
    assert.equal(integ.core.find((x) => x.id === 'gmail_smtp').configured, true);
    assert.equal(integ.core.find((x) => x.id === 'google_oauth').configured, false);
    assert.ok(integ.exchanges.find((x) => x.id === 'okx').capabilities.includes('check_uid'));
  });

  test('dashboards and reports answer with the source shapes', async () => {
    const home = (await root.get('/api/admin/dashboard/home')).body.data;
    assert.ok('withdrawals' in home.pending && 'paid_out' in home.today && Array.isArray(home.flow_30d));
    const ov = (await root.get('/api/admin/users/overview')).body.data;
    assert.ok(ov.funnel.length === 5);
    const stats = (await alice.get('/api/user/dashboard/stats')).body.data;
    assert.ok(stats.connected_exchanges.value >= 1);
    const chart = (await alice.get('/api/user/dashboard/cashback-chart?period=3m')).body.data;
    assert.equal(chart.length, 3);
    const xr = await root.get('/api/admin/transactions/export-monthly-report?start_date=2026-11-01&end_date=2026-12-31');
    assert.equal(xr.status, 200);
    assert.match(xr.headers.get('content-type'), /spreadsheetml/);
    const ad = (await root.get(`/api/admin/affiliate-data?exchange_id=${okxId}`)).body.data;
    assert.equal(ad.data.length, 2);
    const final = (await root.get('/api/admin/audit-log/verify')).body.data;
    assert.equal(final.ledger.ok, true);
    assert.equal(final.ledger.total, 0);
    assert.equal(final.audit.ok, true);
  });
});
