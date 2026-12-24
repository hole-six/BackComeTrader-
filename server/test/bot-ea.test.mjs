// Bot EA partner gate (server/routes/bot-ea.mjs, docs/DECISIONS.md "Bot EA partner rule"): eligible = an approved
// Exness / XM / Vantage account OR an approved IB (doitacsan) request; the Telegram link goes to eligible users only.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';

const PW = 'Secret123';
async function verified(t, email) {
  await t.client().post('/api/auth/register', { name: email.split('@')[0], email, password: PW });
  const link = linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=');
  await t.client().get(link.replace(ORIGIN, ''));
}
async function login(t, email) {
  const c = t.client();
  assert.equal((await c.post('/api/auth/login', { email, password: PW })).status, 200);
  return c;
}

describe('Bot EA partner gate', () => {
  let t, admin, alice, bob, carol, exnessId, hfmId;
  before(async () => {
    t = await startApp({ google: false, env: { SUPPORTED_VENUES: 'exness,xm,vantage,hfm' } });
    for (const e of ['admin@example.com', 'alice@example.com', 'bob@example.com', 'carol@example.com']) await verified(t, e);
    admin = await login(t, 'admin@example.com');
    alice = await login(t, 'alice@example.com');
    bob = await login(t, 'bob@example.com');
    carol = await login(t, 'carol@example.com');
    const id = (slug) => t.app.db.prepare('SELECT id FROM exchanges WHERE slug = ?').get(slug).id;
    exnessId = id('exness');
    hfmId = id('hfm');
    t.app.db.prepare(`UPDATE exchanges SET status = 'active', allow_connect = 1 WHERE slug = 'hfm'`).run();
  });
  after(async () => { await t.close(); });

  test('401 without a session; admin endpoints 403 for a customer', async () => {
    assert.equal((await t.client().get('/api/user/bot-ea')).status, 401);
    assert.equal((await t.client().post('/api/user/bot-ea/ib-request', { ib_account: '12345' })).status, 401);
    for (const p of ['/api/admin/bot-ea/ib-requests', '/api/admin/bot-ea/eligible', '/api/admin/bot-ea/settings']) {
      assert.equal((await t.client().get(p)).status, 401, p);
      assert.equal((await alice.get(p)).status, 403, p);
    }
  });

  test('no partner account: not eligible and no telegram_url', async () => {
    const r = await alice.get('/api/user/bot-ea');
    assert.equal(r.status, 200);
    assert.equal(r.body.data.eligible, false);
    assert.deepEqual(r.body.data.reasons, { broker_approved: [], ib_approved: false, granted: null });
    assert.equal(r.body.data.ib_request, null);
    assert.ok(!('telegram_url' in r.body.data));
    assert.ok(!r.text.includes('t.me'), 'the group link never reaches an ineligible user');
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });

  test('a pending or non-partner broker link does not count; an approved Exness account does', async () => {
    const fx = await alice.post('/api/user/user-forex-exchanges', { exchange_id: exnessId, connection_data: { mt5_account: '7701234' } });
    assert.equal(fx.status, 201, JSON.stringify(fx.body));
    assert.equal((await alice.get('/api/user/bot-ea')).body.data.eligible, false, 'pending link');
    // HFM is offered in this test instance but is not a Bot EA partner broker
    const h = await alice.post('/api/user/user-forex-exchanges', { exchange_id: hfmId, connection_data: { mt5_account: '9901234' } });
    assert.equal(h.status, 201, JSON.stringify(h.body));
    await admin.req('PATCH', `/api/admin/user-forex-exchanges/${h.body.data.id}/status`, { json: { status: 'approved' } });
    assert.equal((await alice.get('/api/user/bot-ea')).body.data.eligible, false, 'approved HFM');
    const ap = await admin.req('PATCH', `/api/admin/user-forex-exchanges/${fx.body.data.id}/status`, { json: { status: 'approved' } });
    assert.equal(ap.status, 200);
    const r = (await alice.get('/api/user/bot-ea')).body.data;
    assert.equal(r.eligible, true);
    assert.equal(r.reasons.broker_approved.length, 1);
    assert.equal(r.reasons.broker_approved[0].broker, 'exness');
    assert.equal(r.reasons.broker_approved[0].account, '7701234');
    assert.equal(r.telegram_url, 'https://t.me/backcomtrader_vn');
  });

  test('IB request: validation, pending, admin + owner alerted, approve -> eligible + notified', async () => {
    assert.equal((await bob.post('/api/user/bot-ea/ib-request', { ib_account: '' })).status, 422);
    assert.equal((await bob.post('/api/user/bot-ea/ib-request', { ib_account: 'x y <z>' })).status, 422);
    const n0 = (await t.mails()).length;
    const c = await bob.post('/api/user/bot-ea/ib-request', { ib_account: 'IB-556677', note: 'Đăng ký qua doitacsan hôm nay' });
    assert.equal(c.status, 201, JSON.stringify(c.body));
    assert.equal(c.body.data.status, 'pending');
    assert.equal((await bob.post('/api/user/bot-ea/ib-request', { ib_account: 'IB-556677' })).status, 409, 'one pending at a time');
    const owner = (await t.mails()).slice(n0).find((m) => /Bot EA/.test(m.subject));
    assert.ok(owner, 'owner mail sent');
    assert.match(owner.text, /IB-556677/);
    let r = (await bob.get('/api/user/bot-ea')).body.data;
    assert.equal(r.eligible, false);
    assert.equal(r.ib_request.status, 'pending');
    assert.ok(!('telegram_url' in r));

    const list = await admin.get('/api/admin/bot-ea/ib-requests?status=pending');
    assert.equal(list.status, 200);
    assert.equal(list.body.data.ib_requests.length, 1);
    assert.equal(list.body.data.ib_requests[0].user.email, 'bob@example.com');
    assert.equal(list.body.data.counts.pending, 1);
    const counts = (await admin.get('/api/admin/notifications')).body.data.counts;
    assert.equal(counts['/admin/bot-ea'], 1);

    const id = c.body.data.id;
    assert.equal((await bob.req('PATCH', `/api/admin/bot-ea/ib-requests/${id}/status`, { json: { status: 'approved' } })).status, 403);
    assert.equal((await admin.req('PATCH', `/api/admin/bot-ea/ib-requests/${id}/status`, { json: { status: 'rejected' } })).status, 422, 'reason required');
    const n1 = (await t.mails()).length;
    const ap = await admin.req('PATCH', `/api/admin/bot-ea/ib-requests/${id}/status`, { json: { status: 'approved' } });
    assert.equal(ap.status, 200, JSON.stringify(ap.body));
    assert.equal(ap.body.data.status, 'approved');
    r = (await bob.get('/api/user/bot-ea')).body.data;
    assert.equal(r.eligible, true);
    assert.equal(r.reasons.ib_approved, true);
    assert.deepEqual(r.reasons.broker_approved, []);
    assert.equal(r.telegram_url, 'https://t.me/backcomtrader_vn');
    const notes = (await bob.get('/api/user/notifications')).body.data;
    assert.equal(notes[0].type, 'bot_ea_approved');
    const mail = (await t.mails()).slice(n1).find((m) => m.to === 'bob@example.com');
    assert.ok(mail, 'user mailed on approval');
    const logged = t.app.db.prepare(`SELECT * FROM audit_log WHERE action = 'bot_ea.ib.approved'`).get();
    assert.ok(logged, 'audit log row');
    assert.equal((await bob.post('/api/user/bot-ea/ib-request', { ib_account: 'IB-1' })).status, 409, 'already approved');
  });

  test('IB request rejected -> not eligible, reason shown, can resubmit', async () => {
    const c = await carol.post('/api/user/bot-ea/ib-request', { ib_account: '889900' });
    assert.equal(c.status, 201);
    const rj = await admin.req('PATCH', `/api/admin/bot-ea/ib-requests/${c.body.data.id}/status`, { json: { status: 'rejected', reject_reason: 'Không thấy IB dưới mã doitacsan' } });
    assert.equal(rj.status, 200);
    const r = (await carol.get('/api/user/bot-ea')).body.data;
    assert.equal(r.eligible, false);
    assert.equal(r.ib_request.status, 'rejected');
    assert.match(r.ib_request.reject_reason, /doitacsan/);
    assert.ok(!('telegram_url' in r));
    assert.equal((await carol.post('/api/user/bot-ea/ib-request', { ib_account: '889901' })).status, 201, 'resubmit after rejection');
    // the older request is superseded
    assert.equal((await admin.req('PATCH', `/api/admin/bot-ea/ib-requests/${c.body.data.id}/status`, { json: { status: 'approved' } })).status, 409);
  });

  test('eligible list (admin) has both kinds of partner', async () => {
    const r = await admin.get('/api/admin/bot-ea/eligible');
    assert.equal(r.status, 200);
    const emails = r.body.data.users.map((u) => u.email).sort();
    assert.deepEqual(emails, ['alice@example.com', 'bob@example.com']);
    const bob1 = r.body.data.users.find((u) => u.email === 'bob@example.com');
    assert.equal(bob1.reasons.ib_approved, true);
  });

  test('telegram URL setting: admin-editable, validated, served to eligible users only', async () => {
    const s = await admin.get('/api/admin/bot-ea/settings');
    assert.equal(s.body.data.telegram_url, 'https://t.me/backcomtrader_vn');
    assert.equal((await admin.req('PUT', '/api/admin/bot-ea/settings', { json: { telegram_url: 'javascript:alert(1)' } })).status, 422);
    assert.equal((await admin.req('PUT', '/api/admin/bot-ea/settings', { json: { telegram_url: 'http://t.me/x' } })).status, 422);
    assert.equal((await alice.req('PUT', '/api/admin/bot-ea/settings', { json: { telegram_url: 'https://t.me/+evil' } })).status, 403);
    const p = await admin.req('PUT', '/api/admin/bot-ea/settings', { json: { telegram_url: 'https://t.me/+NamAnhEA_group' } });
    assert.equal(p.status, 200, JSON.stringify(p.body));
    assert.equal((await alice.get('/api/user/bot-ea')).body.data.telegram_url, 'https://t.me/+NamAnhEA_group');
    assert.ok(!('telegram_url' in (await carol.get('/api/user/bot-ea')).body.data));
    assert.ok(t.app.db.prepare(`SELECT 1 FROM audit_log WHERE action = 'settings.update' AND target_id = 'bot_ea'`).get());
  });

  test('XM IB approval is separate from Exness and opens training only after a verified admin decision', async () => {
    const submit = (client, account) => client.post('/api/user/bot-ea/ib-request', { broker: 'xm', ib_account: account });
    const approve = (id, options = {}) => admin.req('PATCH', `/api/admin/bot-ea/ib-requests/${id}/status`, { json: { status: 'approved', ...options } });
    const training = async (client) => (await client.get('/api/user/partner-training')).body.data.eligible;
    assert.equal(await training(carol), false);
    const req = await submit(carol, 'A-XM-41');
    assert.equal(req.status, 201);
    const id = req.body.data.id;
    const before = (await carol.get('/api/user/bot-ea')).body.data;
    assert.deepEqual(before.ib_requests.map(({ broker, status }) => [broker, status]), [['xm', 'pending'], ['exness', 'pending']]);
    assert.equal(before.reasons.ib_approved, false);
    assert.ok(before.ib_links.xm.includes('pipaffiliates.com'));
    const queue = (await admin.get('/api/admin/bot-ea/ib-requests?broker=xm')).body.data.ib_requests;
    assert.deepEqual(queue.map(({ broker, ib_account }) => [broker, ib_account]), [['xm', 'A-XM-41']]);
    assert.equal((await approve(id)).body.message, 'ib_partner_confirmation_required');
    assert.equal(await training(carol), false);
    assert.equal((await approve(id, { partner_confirmed: true })).status, 200);
    assert.equal(await training(carol), true);
    assert.equal((await carol.get('/api/user/bot-ea')).body.data.ib_request.broker, 'xm');
    const duplicate = await submit(alice, 'a-xm-41');
    assert.equal(duplicate.status, 201);
    assert.equal((await approve(duplicate.body.data.id, { partner_confirmed: true })).body.message, 'ib_account_taken');
    assert.equal(await training(bob), true, 'existing Exness approval still unlocks training');
    assert.equal((await bob.get('/api/user/bot-ea')).body.data.ib_request.broker, 'exness');
  });

  test('hand grant: customer perks, then partner perks with an end date, then revoke', async () => {
    await verified(t, 'dave@example.com');
    const dave = await login(t, 'dave@example.com');
    const daveId = t.app.db.prepare("SELECT id FROM users WHERE email = 'dave@example.com'").get().id;
    const training = async () => (await dave.get('/api/user/partner-training')).body.data.eligible;
    assert.equal((await dave.get('/api/user/bot-ea')).body.data.eligible, false);
    assert.equal((await dave.req('PUT', `/api/admin/users/${daveId}/access-grant`, { json: { customer: true } })).status, 403, 'customers cannot grant');
    assert.equal((await admin.req('PUT', `/api/admin/users/${daveId}/access-grant`, { json: {} })).status, 422);
    assert.equal((await admin.req('PUT', `/api/admin/users/${daveId}/access-grant`, { json: { customer: true, expires_at: '2020-01-01' } })).status, 422, 'past end date');
    const g = await admin.req('PUT', `/api/admin/users/${daveId}/access-grant`, { json: { customer: true, note: 'khách quen' } });
    assert.equal(g.status, 200, JSON.stringify(g.body));
    const r = (await dave.get('/api/user/bot-ea')).body.data;
    assert.equal(r.eligible, true);
    assert.ok(r.telegram_url);
    assert.equal(r.reasons.granted.partner, false);
    assert.equal(await training(), false, 'customer grant does not open partner training');
    // partner grant until a date (end of that day, Vietnam time)
    const day = new Date(t.app.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const p = await admin.req('PUT', `/api/admin/users/${daveId}/access-grant`, { json: { customer: true, partner: true, expires_at: day } });
    assert.equal(p.body.data.partner, true);
    assert.equal(await training(), true);
    const detail = (await admin.get(`/api/admin/users/${daveId}`)).body.data.service;
    assert.deepEqual([detail.resources, detail.training, detail.grant.partner, detail.grant.active], [true, true, true, true]);
    const list = (await admin.get('/api/admin/access-grants')).body.data.grants;
    assert.ok(list.some((x) => x.user.email === 'dave@example.com' && x.partner));
    assert.ok((await admin.get('/api/admin/bot-ea/eligible?search=dave')).body.data.users.some((x) => x.reasons.granted));
    // the end date passes: access closes by itself
    t.app.db.prepare('UPDATE access_grants SET expires_at = ? WHERE user_id = ?').run(t.app.now() - 1000, daveId);
    assert.equal((await dave.get('/api/user/bot-ea')).body.data.eligible, false);
    assert.equal(await training(), false);
    assert.equal((await admin.get(`/api/admin/users/${daveId}`)).body.data.service.grant.active, false);
    assert.equal((await admin.req('DELETE', `/api/admin/users/${daveId}/access-grant`)).status, 200);
    assert.equal((await admin.get(`/api/admin/users/${daveId}`)).body.data.service.grant, null);
    assert.ok(t.app.db.prepare("SELECT 1 FROM audit_log WHERE action = 'access_grant.revoke'").get());
  });

  test('Vantage IB (code backcomtrader): request, admin filter and approval', async () => {
    const before = (await alice.get('/api/user/bot-ea')).body.data;
    assert.ok(before.ib_links.vantage.includes('vantagemarkets.com'), JSON.stringify(before.ib_links));
    const req = await alice.post('/api/user/bot-ea/ib-request', { broker: 'vantage', ib_account: 'VT-77001' });
    assert.equal(req.status, 201, JSON.stringify(req.body));
    const queue = (await admin.get('/api/admin/bot-ea/ib-requests?broker=vantage')).body.data.ib_requests;
    assert.deepEqual(queue.map(({ broker, ib_account }) => [broker, ib_account]), [['vantage', 'VT-77001']]);
    assert.equal((await admin.req('PATCH', `/api/admin/bot-ea/ib-requests/${req.body.data.id}/status`, { json: { status: 'approved' } })).status, 200);
    const after = (await alice.get('/api/user/bot-ea')).body.data;
    assert.ok(after.ib_requests.some((r) => r.broker === 'vantage' && r.status === 'approved'));
    assert.match(t.app.db.prepare("SELECT sql FROM sqlite_master WHERE name = 'bot_ea_ib_requests'").get().sql, /'vantage'/);
  });

  test('activation: an eligible user binds one MT5 account; the admin adds it to the sheet and marks it active', async () => {
    const send = (client, body) => client.post('/api/user/bot-ea/activation', body);
    await verified(t, 'erin@example.com');
    const erin = await login(t, 'erin@example.com');
    assert.equal((await send(t.client(), { account: '12345678', ack: true })).status, 401);
    assert.equal((await send(erin, { account: '12345678', ack: true })).status, 403, 'not a partner yet');
    assert.ok(!('activation' in (await erin.get('/api/user/bot-ea')).body.data));
    assert.equal((await send(alice, { account: 'abc12', ack: true })).status, 422, 'digits only');
    assert.equal((await send(alice, { account: '1234', ack: true })).status, 422, 'too short');
    assert.equal((await send(alice, { account: '55667788' })).status, 422, 'the "cannot change" notice must be accepted');
    const n0 = (await t.mails()).length;
    const c = await send(alice, { account: ' 55667788 ', ack: true });
    assert.equal(c.status, 201, JSON.stringify(c.body));
    assert.deepEqual([c.body.data.status, c.body.data.platform, c.body.data.account], ['pending', 'mt5', '55667788']);
    assert.match((await t.mails()).slice(n0).find((m) => /kích hoạt Bot EA/.test(m.subject)).text, /55667788/, 'owner mailed');
    assert.equal((await send(alice, { account: '55667790', ack: true })).status, 409, 'one request at a time');
    assert.equal((await send(bob, { account: '55667788', ack: true })).status, 409, 'an account binds to one user');
    assert.equal((await alice.get('/api/user/bot-ea')).body.data.activation.status, 'pending');

    const list = (await admin.get('/api/admin/bot-ea/activations?status=pending')).body.data;
    assert.deepEqual(list.activations.map((x) => [x.account, x.user.email]), [['55667788', 'alice@example.com']]);
    assert.equal(list.counts.pending, 1);
    assert.equal(list.sheet_url, null);
    assert.equal((await alice.get('/api/admin/bot-ea/activations')).status, 403);

    const id = c.body.data.id;
    const patch = (client, json) => client.req('PATCH', `/api/admin/bot-ea/activations/${id}/status`, { json });
    assert.equal((await patch(alice, { status: 'active' })).status, 403, 'a customer cannot approve');
    assert.equal((await patch(admin, { status: 'rejected' })).status, 422, 'reason required');
    // the sheet link is an admin-only setting, https Google Sheets only
    const put = (sheet_url) => admin.req('PUT', '/api/admin/bot-ea/settings', { json: { sheet_url } });
    assert.equal((await put('https://evil.example/spreadsheets/d/abc')).status, 422);
    const sheet = 'https://docs.google.com/spreadsheets/d/abc_DEF-123/edit?gid=0#gid=0';
    assert.equal((await put(sheet)).status, 200);
    assert.equal((await admin.get('/api/admin/bot-ea/activations')).body.data.sheet_url, sheet);
    assert.equal((await admin.get('/api/admin/bot-ea/settings')).body.data.telegram_url, 'https://t.me/+NamAnhEA_group', 'telegram link untouched');
    assert.ok(!(await alice.get('/api/user/bot-ea')).text.includes('docs.google.com'), 'the sheet link never reaches a customer');

    const n1 = (await t.mails()).length;
    const ap = await patch(admin, { status: 'active' });
    assert.equal(ap.status, 200, JSON.stringify(ap.body));
    assert.equal((await alice.get('/api/user/bot-ea')).body.data.activation.status, 'active');
    assert.equal((await alice.get('/api/user/notifications')).body.data[0].type, 'bot_ea_approved');
    assert.ok((await t.mails()).slice(n1).find((m) => m.to === 'alice@example.com'), 'user mailed on activation');
    assert.ok(t.app.db.prepare("SELECT 1 FROM audit_log WHERE action = 'bot_ea.activation.active'").get());
    assert.equal((await send(alice, { account: '55667790', ack: true })).status, 409, 'already active');

    // revoke: the number is free again, and a newer request supersedes the old row
    assert.equal((await patch(admin, { status: 'rejected', reject_reason: 'Khách yêu cầu đổi tài khoản' })).status, 200);
    assert.equal((await send(bob, { account: '55667788', ack: true })).status, 201, 'a revoked number can be bound by someone else');
    assert.equal((await send(alice, { account: '55667790', ack: true })).status, 201, 'the user can send a new account after a revoke');
    assert.equal((await patch(admin, { status: 'active' })).status, 409, 'the older row is superseded or taken');
  });

  test('inactive customer: listed with the last trading day, reminded by mail, paused by hand, asks back, reopened', async () => {
    const DAY = 86_400_000;
    const day = (ms) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
    const aliceId = t.app.db.prepare("SELECT id FROM users WHERE email = 'alice@example.com'").get().id;
    const bobId = t.app.db.prepare("SELECT id FROM users WHERE email = 'bob@example.com'").get().id;
    const trade = (ms, lots) => t.app.db.prepare(`INSERT INTO affiliate_data (exchange_id, user_id, uid, lots, period_from, period_to, source, created_at)
      VALUES (?,?,?,?,?,?, 'api', ?)`).run(exnessId, aliceId, '7701234', lots, day(ms), day(ms), ms);
    trade(t.app.now(), 1.5);
    const list = async (q = {}) => (await admin.get('/api/admin/bot-ea/inactive?' + new URLSearchParams(q))).body.data;
    assert.equal((await alice.get('/api/admin/bot-ea/inactive')).status, 403);
    assert.ok(!(await list()).users.some((r) => r.user.id === aliceId), 'traded today: not idle');

    t.advance(40 * DAY);
    let d = await list({ days: 30 });
    const row = d.users.find((r) => r.user.id === aliceId);
    assert.ok(row, 'idle for 40 days');
    assert.ok(row.idle_days >= 39 && row.idle_days <= 40, String(row.idle_days));
    assert.equal(row.lots_30, 0);
    assert.equal(row.lots_60, 1.5);
    assert.equal(row.accounts[0].account, '7701234');
    assert.ok(!(await list({ days: 60 })).users.some((r) => r.user.id === aliceId), '60-day filter');
    assert.equal(d.data_until.exness, day(t.app.now() - 40 * DAY));

    // reminders: by hand, at most one a day, mailed even with e-mail notifications off; no lots or amounts in it
    const remind = (id = aliceId) => admin.post(`/api/admin/users/${id}/ecosystem/remind`, {});
    assert.equal((await alice.post(`/api/admin/users/${aliceId}/ecosystem/remind`, {})).status, 403);
    const n0 = (await t.mails()).length;
    const r1 = await remind();
    assert.equal(r1.status, 200, JSON.stringify(r1.body));
    assert.equal(r1.body.data.reminders, 1);
    const mail = (await t.mails()).slice(n0).find((m) => m.to === 'alice@example.com');
    assert.ok(mail && /Nhắc nhở/.test(mail.subject), 'reminder mailed');
    assert.match(mail.text, /40 ngày|39 ngày/);
    assert.ok(!/lot|forex|\$/i.test(mail.text), 'no lots, amounts or "forex" in the customer mail');
    assert.equal((await alice.get('/api/user/notifications')).body.data[0].type, 'ecosystem_reminder');
    assert.equal((await remind()).status, 409, 'once a day');
    t.advance(DAY + 1000);
    assert.equal((await remind()).body.data.reminders, 2);
    assert.equal((await alice.get('/api/user/bot-ea')).body.data.eligible, true, 'reminders alone change nothing');

    // pause: every perk closes (Bot EA, resources, training), the customer is told, the eligible list drops them
    assert.equal((await bob.post('/api/user/bot-ea/resume-request', {})).status, 409, 'not paused');
    const n1 = (await t.mails()).length;
    const p = await admin.post(`/api/admin/users/${aliceId}/ecosystem/pause`, { reason: 'Nhắc 2 lần không phản hồi' });
    assert.equal(p.status, 200, JSON.stringify(p.body));
    assert.equal((await admin.post(`/api/admin/users/${aliceId}/ecosystem/pause`, {})).status, 409);
    assert.equal((await remind()).status, 409, 'no reminders while paused');
    const pausedMail = (await t.mails()).slice(n1).find((m) => m.to === 'alice@example.com');
    assert.ok(pausedMail && !pausedMail.text.includes('Nhắc 2 lần'), 'the internal note never reaches the customer');
    const me = (await alice.get('/api/user/bot-ea')).body.data;
    assert.equal(me.eligible, false);
    assert.ok(me.paused && me.paused.paused_at);
    assert.ok(!('telegram_url' in me) && !('activation' in me));
    assert.equal((await alice.get('/api/auth/resource')).status, 403, 'resources closed');
    assert.ok(!(await admin.get('/api/admin/bot-ea/eligible?per_page=100')).body.data.users.some((u) => u.id === aliceId));
    const detail = (await admin.get(`/api/admin/users/${aliceId}`)).body.data.service;
    assert.equal(detail.resources, false);
    assert.equal(detail.hold.paused, true);
    assert.equal(detail.qualifies, true);
    d = await list({ view: 'paused' });
    assert.equal(d.counts.paused, 1);
    assert.equal(d.users[0].hold.pause_reason, 'Nhắc 2 lần không phản hồi');

    // the customer trades again and asks back (once a day); the admin sees it and reopens
    trade(t.app.now(), 0.4);
    assert.equal((await alice.post('/api/user/bot-ea/resume-request', { account: 'x y' })).status, 422);
    const rq = await alice.post('/api/user/bot-ea/resume-request', { account: '7701234' });
    assert.equal(rq.status, 201, JSON.stringify(rq.body));
    assert.equal((await alice.post('/api/user/bot-ea/resume-request', {})).status, 409, 'already asked today');
    d = await list({ view: 'paused' });
    assert.equal(d.counts.resume_requested, 1);
    assert.equal(d.users[0].hold.resume_note, 'MT4/MT5 7701234');
    assert.equal(d.users[0].traded_since_pause, true);
    assert.ok(t.app.botEa.pendingCount() >= 1, 'counted in the admin to-do badge');
    assert.equal((await admin.post(`/api/admin/users/${bobId}/ecosystem/resume`, {})).status, 409, 'bob was never paused');
    const rs = await admin.post(`/api/admin/users/${aliceId}/ecosystem/resume`, {});
    assert.equal(rs.status, 200, JSON.stringify(rs.body));
    assert.equal(rs.body.data.paused, false);
    assert.equal(rs.body.data.reminders, 0);
    assert.equal((await alice.get('/api/user/bot-ea')).body.data.eligible, true);
    assert.equal((await alice.get('/api/user/notifications')).body.data[0].type, 'ecosystem_resumed');
    for (const a of ['ecosystem.remind', 'ecosystem.pause', 'ecosystem.resume_request', 'ecosystem.resume']) {
      assert.ok(t.app.db.prepare('SELECT 1 FROM audit_log WHERE action = ?').get(a), a);
    }
  });
});
