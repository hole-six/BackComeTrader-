// Real Exness numbers on the admin user page (owner 2026-12-21): the Clients report is re-read in full every 3 hours so
// volume_lots / reward_usd are no longer frozen at the first sight of a client; GET /api/admin/users/:id carries
// service.exness (lots, reward, already paid by Exness); withdrawals stay locked server-side unless WITHDRAWALS_ENABLED=1.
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
  const r = await c.post('/api/auth/login', { email, password: PW });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return c;
}

describe('Exness live stats', () => {
  let t, root, aliceId;
  const UID = 'aaaa1111-2222-3333-4444-555566667777';
  before(async () => {
    t = await startApp();
    await verified(t, 'admin@example.com');
    await verified(t, 'alice@example.com');
    root = await login(t, 'admin@example.com');
    aliceId = t.app.db.prepare("SELECT id FROM users WHERE email = 'alice@example.com'").get().id;
  });
  after(async () => { await t.close(); });

  test('the Clients report is read in full at first and every 3 hours, new registrations only in between', async () => {
    const calls = [];
    let lots = 10;
    t.app.exness.client = { configured: true, async clients(o) { calls.push(o.regFrom ?? null); return [{ client_uid: UID, reg_date: '2026-11-01', country: 'VN', volume_lots: lots, reward_usd: 25.5 }]; } };
    await t.app.exness.pullClients();
    await t.app.exness.pullClients();
    assert.equal(calls[0], null);
    assert.ok(calls[1], 'second pull within 3 h is incremental');
    lots = 14.25;
    t.advance(3 * 3_600_000 + 1000);
    await t.app.exness.pullClients();
    assert.equal(calls[2], null, 'after 3 h the full report is re-read');
    const info = JSON.parse(t.app.db.prepare('SELECT info FROM exness_clients WHERE client_uid = ?').get(UID).info);
    assert.equal(info.volume_lots, 14.25, 'the stored lots follow the API');
  });

  test('userStats is null until a client is matched, then lots + reward + what Exness paid back', async () => {
    assert.equal(t.app.exness.userStats(aliceId), null);
    t.app.db.prepare('UPDATE exness_clients SET matched_user_id = ? WHERE client_uid = ?').run(aliceId, UID);
    t.app.db.prepare('INSERT INTO exness_broker_rebates (account, client_uid, size, paid_cents, updated_at) VALUES (?,?,?,?,?)').run('111', UID, 100, 1234, 1);
    t.app.db.prepare('INSERT INTO exness_broker_rebates (account, client_uid, size, paid_cents, updated_at) VALUES (?,?,?,?,?)').run('112', UID.slice(0, 8), 100, 766, 1); // 8-character UID form
    t.app.db.prepare('INSERT INTO exness_broker_rebates (account, client_uid, size, paid_cents, updated_at) VALUES (?,?,?,?,?)').run('999', 'zzzz9999-0000-0000-0000-000000000000', 100, 5000, 1);
    const s = t.app.exness.userStats(aliceId);
    assert.deepEqual([s.clients, s.lots, s.reward_usd, s.paid_by_exness_usd], [1, 14.25, 25.5, 20]);
    assert.ok(s.updated_at);
  });

  test('GET /api/admin/users/:id exposes service.exness only when the API is configured', async () => {
    const asConfigured = t.app.exness.client; // the mock set above has configured: true
    assert.equal(asConfigured.configured, true);
    const r = await root.get(`/api/admin/users/${aliceId}`);
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(r.body.data.service.exness.lots, 14.25);
    t.app.exness.client = { configured: false };
    const r2 = await root.get(`/api/admin/users/${aliceId}`);
    assert.equal(r2.body.data.service.exness, null);
  });
});

describe('withdrawals stay locked on the server', () => {
  test('payout request and OTP step answer 403 withdrawals_disabled unless WITHDRAWALS_ENABLED=1', async () => {
    const t = await startApp({ env: { WITHDRAWALS_ENABLED: '' } });
    try {
      await verified(t, 'wendy@example.com');
      const c = await login(t, 'wendy@example.com');
      const a = await c.post('/api/user/payout-requests', { type: 'withdraw', amount: 10 });
      assert.equal(a.status, 403, a.text);
      assert.equal(a.body.message || a.body.code || a.body.error, 'withdrawals_disabled');
      const b = await c.post('/api/user/withdraw/verify-otp', { draft_id: 1, code: '123456' });
      assert.equal(b.status, 403, b.text);
    } finally { await t.close(); }
  });
});
