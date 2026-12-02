import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';

const PW = 'Secret123';

async function verified(t, email, locale = 'vi') {
  await t.client().post('/api/auth/register', { name: email.split('@')[0], email, password: PW, locale });
  const link = linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=');
  await t.client().get(link.replace(ORIGIN, ''));
}

async function loggedIn(t, email) {
  const c = t.client();
  assert.equal((await c.post('/api/auth/login', { email, password: PW })).status, 200);
  return c;
}

describe('POST /api/admin/notify', () => {
  let t, admin, user;
  before(async () => {
    t = await startApp({ google: false });
    await verified(t, 'admin@example.com');
    await verified(t, 'u1@example.com', 'vi');
    await verified(t, 'u2@example.com', 'en');
    await t.client().post('/api/auth/register', { name: 'Unverified', email: 'u3@example.com', password: PW });
    await t.mails();
    admin = await loggedIn(t, 'admin@example.com');
    user = await loggedIn(t, 'u1@example.com');
  });
  after(async () => { await t.close(); });

  test('admin role is exposed on /me', async () => {
    assert.equal((await admin.get('/api/auth/me')).body.data.user.role, 'admin');
    assert.equal((await user.get('/api/auth/me')).body.data.user.role, 'user');
  });

  test('requires a session (401) and an admin (403)', async () => {
    const body = { to: 'all', subject: 'S', body: 'B' };
    assert.equal((await t.client().post('/api/admin/notify', body)).status, 401);
    assert.equal((await user.post('/api/admin/notify', body)).status, 403);
  });

  test('validates input', async () => {
    const r = await admin.post('/api/admin/notify', { to: '', subject: '', body: '', ctaUrl: 'javascript:x' });
    assert.equal(r.status, 422);
    assert.deepEqual(Object.keys(r.body.errors).sort(), ['body', 'ctaUrl', 'subject', 'to']);
    assert.equal((await admin.post('/api/admin/notify', { to: 'ghost@example.com', subject: 'S', body: 'B' })).status, 404);
    assert.equal((await admin.post('/api/admin/notify', { to: 'u1@example.com', template: 'verify' })).status, 422);
  });

  test('email one user (generic)', async () => {
    const n = (await t.mails()).length;
    const r = await admin.post('/api/admin/notify', { to: 'u2@example.com', subject: 'Maintenance', body: 'We will be down.\n\nBack soon.', ctaUrl: ORIGIN + '/en', ctaLabel: 'Status' });
    assert.equal(r.status, 202);
    assert.deepEqual(r.body.data, { queued: 1 });
    const sent = (await t.mails()).slice(n);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, 'u2@example.com');
    assert.equal(sent[0].subject, 'Maintenance');
    assert.match(sent[0].text, /Back soon\./);
    assert.match(sent[0].text, /^Hi u2,/m);
  });

  test('email all verified users, each in their own locale (rebate-credited)', async () => {
    const n = (await t.mails()).length;
    const r = await admin.post('/api/admin/notify', { to: 'all', template: 'rebate-credited', data: { amount: 12.5, currency: 'USD', broker: 'Exness', url: ORIGIN + '/app/wallet' } });
    assert.equal(r.status, 202);
    assert.equal(r.body.data.queued, 3);
    const sent = (await t.mails()).slice(n);
    assert.deepEqual(sent.map((m) => m.to).sort(), ['admin@example.com', 'u1@example.com', 'u2@example.com']);
    assert.match(sent.find((m) => m.to === 'u1@example.com').subject, /hoàn phí/);
    assert.match(sent.find((m) => m.to === 'u2@example.com').subject, /rebate/);
  });

  test('withdrawal-status to a user id', async () => {
    const id = (await user.get('/api/auth/me')).body.data.user.id;
    const n = (await t.mails()).length;
    const r = await admin.post('/api/admin/notify', { to: id, template: 'withdrawal-status', data: { amount: 50, currency: 'USDT', status: 'rejected', reason: 'Wrong network' } });
    assert.equal(r.status, 202);
    const m = (await t.mails()).slice(n)[0];
    assert.match(m.subject, /Bị từ chối/);
    assert.match(m.text, /Wrong network/);
  });
});
