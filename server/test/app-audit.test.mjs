// App audit 2026-12-03 (docs/research/rea/app/AUDIT-2026-12-03.md): API answers the app pages read.
//   - verification mail carries a 6-digit code; /api/auth/email/verify-code, /email/send-code, /email/resend
//   - the source app's /api/password/email and /api/password/reset paths
//   - forex link detail /api/user/user-forex-exchanges/:id/rebates in the page's shape (per-period, no invented orders)
//   - points history /api/user/redemption/history as a points ledger {data, pagination}
//   - /api/user/exness-turbo: program rules + connected state, no invented period numbers
//   - 2FA in the app's order: setup (QR) first, password / e-mail code with enable
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { totp } from '../lib/totp.mjs';

const PW = 'Secret123';

async function verified(t, email) {
  await t.client().post('/api/auth/register', { name: email.split('@')[0], email, password: PW });
  const link = linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=');
  await t.client().get(link.replace(ORIGIN, ''));
}
async function login(t, email) {
  const c = t.client();
  const r = await c.post('/api/auth/login', { email, password: PW });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return c;
}
const lastCode = async (t, to) => /\b(\d{6})\b/.exec((await t.mails()).filter((x) => x.to === to).at(-1).subject)[1];
function multipart(fields, file) {
  const b = '----bct' + Math.random().toString(16).slice(2);
  const parts = [];
  for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\nContent-Type: text/csv\r\n\r\n`), Buffer.from(file.data), Buffer.from('\r\n'));
  parts.push(Buffer.from(`--${b}--\r\n`));
  return { body: Buffer.concat(parts), headers: { 'Content-Type': `multipart/form-data; boundary=${b}` } };
}

describe('app audit: API answers the app pages read', () => {
  let t, root, alice;
  before(async () => {
    t = await startApp({ google: false });
    await verified(t, 'admin@example.com');
    await verified(t, 'alice@example.com');
    root = await login(t, 'admin@example.com');
    alice = await login(t, 'alice@example.com');
  });
  after(async () => { await t.close(); });

  test('verification mail has a code; verify-code verifies; aliases answer', async () => {
    await t.client().post('/api/auth/register', { name: 'carol', email: 'carol@example.com', password: PW });
    const mail = (await t.mails()).filter((m) => m.to === 'carol@example.com').at(-1);
    assert.ok(linkFrom(mail, '/api/auth/verify?token='), 'link still there');
    const code = /\b(\d{6})\b/.exec(mail.text)[1];
    const anon = t.client();
    const bad = await anon.post('/api/auth/email/verify-code', { email: 'carol@example.com', code: code === '000000' ? '111111' : '000000' });
    assert.equal(bad.status, 422);
    assert.deepEqual(bad.body.errors.code, ['invalid']);
    const unknown = await anon.post('/api/auth/email/verify-code', { email: 'nobody@example.com', code });
    assert.equal(unknown.status, 422, 'unknown address: same answer');
    const ok = await anon.post('/api/auth/email/verify-code', { email: 'carol@example.com', code });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal(ok.body.message, 'email_verified');
    assert.equal((await t.client().post('/api/auth/login', { email: 'carol@example.com', password: PW })).status, 200, 'verified -> can sign in');
    // source paths
    assert.equal((await anon.post('/api/auth/email/resend', { email: 'carol@example.com' })).body.message, 'verification_sent');
    assert.equal((await anon.post('/api/auth/email/send-code', { email: 'carol@example.com' })).body.message, 'verification_sent');
    assert.equal((await anon.post('/api/password/email', { email: 'carol@example.com' })).body.message, 'reset_sent');
    const rs = await anon.post('/api/password/reset', { token: 'nope', password: 'Another123' });
    assert.equal(rs.status, 400);
    assert.equal(rs.body.message, 'invalid_token');
  });

  test('forex link detail: per-period points, totals from the link, orders null', async () => {
    const ex = (await alice.get('/api/exchanges?paginate=false')).body.data;
    const xm = ex.find((e) => e.slug === 'xm');
    const fx = await alice.post('/api/user/user-forex-exchanges', { exchange_id: xm.id, connection_data: { mt5_account: '880011' } });
    assert.equal(fx.status, 201);
    await root.req('PATCH', `/api/admin/user-forex-exchanges/${fx.body.data.id}/status`, { json: { status: 'approved' } });
    const f = { exchange_id: xm.id, import_time_from: '2026-11-01', import_time_to: '2026-11-30' };
    const csv = { name: 'xm.csv', data: 'Account;Lots;Commission\n880011;10;100,00\n' };
    const send = (c, p, mp) => c.req('POST', p, { body: mp.body, headers: mp.headers });
    const pv = (await send(root, '/api/admin/affiliate/preview-excel', multipart(f, csv))).body.data;
    await root.post('/api/admin/affiliate/import-code', { bound: pv.bound });
    const imp = await send(root, '/api/admin/affiliate/import-excel', multipart({ ...f, email_code: await lastCode(t, 'admin@example.com') }, csv));
    assert.equal(imp.status, 200, JSON.stringify(imp.body));
    const r = await alice.get(`/api/user/user-forex-exchanges/${fx.body.data.id}/rebates`);
    assert.equal(r.status, 200);
    const d = r.body.data;
    assert.equal(d.supported, true);
    assert.equal(d.manual, true);
    assert.equal(d.totals.total, 90);
    assert.equal(d.totals.lots, 10);
    assert.equal(d.totals.orders, null);
    assert.deepEqual(d.daily, [{ date: '2026-11-30', reward: 90, lots: 10, orders: null }]);
    assert.deepEqual(d.monthly, [{ month: '2026-11', reward: 90, lots: 10, orders: null }]);
    assert.equal(d.totals.last_month, 90, 'clock is 2026-12-01: November is last month');
    assert.equal(d.accounts[0].account, '880011');
    assert.equal(d.periods[0].period, '2026-11-01~2026-11-30');
    const rs = await alice.post(`/api/user/user-forex-exchanges/${fx.body.data.id}/rebates`, {});
    assert.equal(rs.body.data.queued, false);
    assert.equal((await alice.get('/api/user/user-forex-exchanges/999/rebates')).status, 404);
  });

  test('points history is the points ledger: check-in, event, redemption', async () => {
    const ev = await root.post('/api/admin/events', { title: 'Tham gia Telegram', en_title: 'Join Telegram', type: 'social', reward_point: 20000, status: 'active', social_link: 'https://t.me/example' });
    const it = await root.post('/api/admin/reward-inventory', { name: 'Voucher 5 USDT', type: 'cash', point: 15000, stock: 10, cash_amount: 5, limit_per_user: 1, unit: 'cash', status: 'active' });
    assert.equal((await alice.post('/api/user/checkin', {})).status, 200);
    assert.equal((await alice.post(`/api/user/events/${ev.body.data.id}/claim`, {})).status, 200);
    assert.equal((await alice.post('/api/user/redemption/redeem', { item_id: it.body.data.id })).status, 201);
    const h = (await alice.get('/api/user/redemption/history?per_page=100&page=1')).body.data;
    assert.equal(h.pagination.total, 3);
    const [redeem, event, checkin] = h.data;
    assert.equal(redeem.type, 'cash');
    assert.equal(redeem.points_spent, 15000);
    assert.equal(redeem.status, 'Complete');
    assert.equal(redeem.inventory.cash_amount, 5);
    assert.equal(event.type, 'event');
    assert.equal(event.points_earned, 20000);
    assert.equal(event.event.en_title, 'Join Telegram');
    assert.equal(checkin.type, 'checkin');
    assert.ok(checkin.points_earned > 0);
    const p2 = (await alice.get('/api/user/redemption/history?per_page=1&page=2')).body.data;
    assert.equal(p2.data.length, 1);
    assert.equal(p2.pagination.total_pages, 3);
  });

  test('exness turbo: rules + connected state, no invented numbers', async () => {
    const before = (await alice.get('/api/user/exness-turbo')).body.data;
    assert.equal(before.connected, false);
    assert.equal(before.program.state, 'live');
    assert.equal(before.program.tiers.length, 5);
    assert.equal(before.detail, null);
    const ex = (await alice.get('/api/exchanges?paginate=false')).body.data.find((e) => e.slug === 'exness');
    const fx = await alice.post('/api/user/user-forex-exchanges', { exchange_id: ex.id, connection_data: { mt5_account: '55667788' } });
    assert.equal((await alice.get('/api/user/exness-turbo')).body.data.pending_connection, true);
    await root.req('PATCH', `/api/admin/user-forex-exchanges/${fx.body.data.id}/status`, { json: { status: 'approved' } });
    const d = (await alice.get('/api/user/exness-turbo')).body.data;
    assert.equal(d.connected, true);
    assert.deepEqual(d.accounts, [{ account: '55667788', type: null }]);
    assert.deepEqual(d.periods, []);
    assert.equal(d.detail, null);
  });

  test('2FA: setup without identity shows the QR; enable then needs the password', async () => {
    await verified(t, 'dave@example.com');
    const dave = await login(t, 'dave@example.com');
    const st = await dave.post('/api/2fa/setup', {});
    assert.equal(st.status, 200, JSON.stringify(st.body));
    assert.match(st.body.data.qr_code_url, /^otpauth:/);
    const secret = st.body.data.secret;
    const noId = await dave.post('/api/2fa/enable', { code: totp(secret, t.clock.t) });
    assert.equal(noId.status, 422);
    assert.deepEqual(noId.body.errors.password, ['required']);
    const badPw = await dave.post('/api/2fa/enable', { code: totp(secret, t.clock.t), password: 'Wrong1234' });
    assert.equal(badPw.status, 422);
    assert.equal(badPw.body.message, 'invalid_password');
    const en = await dave.post('/api/2fa/enable', { code: totp(secret, t.clock.t), password: PW });
    assert.equal(en.status, 200, JSON.stringify(en.body));
    assert.equal(en.body.data.recovery_codes.length, 10);
  });
});
