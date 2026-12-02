// The two hard-coded admin accounts (owner decision 2026-12-02): the owner Gmail (admin + root) and the local
// "administrator" account (admin, never root, never mailed). See server/lib/roles.mjs.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers.mjs';
import { hashPassword } from '../lib/crypto.mjs';
import { OWNER_EMAIL, LOCAL_ADMIN_EMAIL, LOCAL_ADMIN_USERNAME, Roles } from '../lib/roles.mjs';

const PW = 'Secret123';
// A throwaway test fixture, generated per run: no real password lives in code.
const LOCAL_PW = 'T' + Math.random().toString(36).slice(2) + '9x';

describe('hard-coded admin accounts', () => {
  let t, ownerId;
  before(async () => {
    // Neither special account is in ADMIN_EMAILS / ROOT_ADMIN_EMAIL here.
    t = await startApp({ google: false, env: { ADMIN_EMAILS: 'admin@example.com', ROOT_ADMIN_EMAIL: 'admin@example.com' } });
    const hash = await hashPassword(PW);
    ownerId = t.app.users.create({ email: OWNER_EMAIL, name: 'Owner', passwordHash: hash, verified: true }).id;
    t.app.users.create({ email: 'plain@example.com', name: 'Plain', passwordHash: hash, verified: true });
  });
  after(async () => { await t.close(); });

  const login = async (email, password, ua) => {
    const c = t.client();
    const r = await c.post('/api/auth/login', { email, password }, ua ? { ua } : {});
    return { c, r };
  };

  test('owner e-mail is admin + root even when not in ADMIN_EMAILS', async () => {
    const { c, r } = await login(OWNER_EMAIL, PW);
    assert.equal(r.status, 200);
    assert.equal(r.body.data.user.role, 'admin');
    const me = await c.get('/api/admin/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.data.role, 'admin');
    assert.equal(me.body.data.root, true);
    assert.ok(me.body.data.permissions.includes('wallets.adjust'));
    // Unverified or suspended, the owner address is nothing special.
    const roles = new Roles({ adminEmails: [] });
    assert.equal(roles.roleOf({ email: OWNER_EMAIL, status: 'active', email_verified_at: null }), 'user');
    assert.equal(roles.isRoot({ email: OWNER_EMAIL, status: 'active', email_verified_at: null }), false);
    assert.equal(roles.isRoot({ email: OWNER_EMAIL, status: 'suspended', email_verified_at: 1 }), false);
  });

  test('local admin: username login, admin, not root, no e-mail', async () => {
    const { user, created } = t.app.users.upsertLocalAdmin(await hashPassword(LOCAL_PW));
    assert.equal(created, true);
    assert.equal(user.email, LOCAL_ADMIN_EMAIL);
    assert.equal(user.email_notifications, 0);
    const before = (await t.mails()).length;

    assert.equal((await login(LOCAL_ADMIN_USERNAME, 'wrong-password')).r.status, 401);
    const { c, r } = await login('Administrator', LOCAL_PW);
    assert.equal(r.status, 200);
    assert.equal(r.body.data.user.role, 'admin');
    const me = await c.get('/api/admin/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.data.role, 'admin');
    assert.equal(me.body.data.root, false);
    assert.ok(me.body.data.permissions.includes('users.write'));
    assert.ok(!me.body.data.permissions.includes('wallets.adjust'));
    // Root-only actions stay with the owner.
    const plain = t.app.users.byEmail('plain@example.com');
    const ch = await c.post(`/api/admin/users/${plain.id}/email`, { email: 'new@example.com', reason: 'test' });
    assert.equal(ch.status, 403);
    assert.equal(ch.body.message, 'root_admin_only');

    // A second sign-in from a new device would send a login alert to anyone else: not to the local admin.
    assert.equal((await login(LOCAL_ADMIN_USERNAME, LOCAL_PW, 'Mozilla/5.0 (Macintosh) Safari/605.1')).r.status, 200);
    // Forgot-password, verification resend and direct sends never reach the outbox.
    await t.client().post('/api/auth/forgot', { email: LOCAL_ADMIN_EMAIL });
    await t.client().post('/api/auth/verify/resend', { email: LOCAL_ADMIN_EMAIL });
    assert.equal(t.app.mailer.send('generic', { to: LOCAL_ADMIN_EMAIL, data: { subject: 's', body: 'b' } }), null);
    const mails = await t.mails();
    assert.equal(mails.length, before);
    assert.equal(mails.filter((m) => /\.invalid/i.test(m.to)).length, 0);
    const outbox = t.app.db.prepare("SELECT COUNT(*) AS n FROM mail_outbox WHERE to_addr LIKE '%.invalid'").get().n;
    assert.equal(outbox, 0);
  });

  test('local admin is excluded from broadcasts and notify', async () => {
    const owner = (await login(OWNER_EMAIL, PW)).c;
    const local = t.app.users.byEmail(LOCAL_ADMIN_EMAIL);
    t.app.db.prepare('UPDATE users SET email_notifications = 1 WHERE id = ?').run(local.id); // even if switched back on
    assert.ok(!t.app.users.allNotifiable().some((u) => u.id === local.id));
    const dry = await owner.post('/api/admin/broadcast', { subject: 'S', body: 'B', audience: 'all', dry_run: true });
    assert.equal(dry.status, 200);
    assert.equal(dry.body.data.recipients, t.app.users.allNotifiable().length);
    const ids = await owner.post('/api/admin/broadcast', { subject: 'S', body: 'B', audience: 'user_ids', user_ids: [local.id], dry_run: true });
    assert.equal(ids.body.data.recipients, 0);
    const notify = await owner.post('/api/admin/notify', { to: LOCAL_ADMIN_EMAIL, template: 'generic', subject: 'S', body: 'B' });
    assert.equal(notify.status, 404);
    // Nobody can move an account onto the reserved address, or the local admin off it.
    const plain = t.app.users.byEmail('plain@example.com');
    const onto = await owner.post(`/api/admin/users/${plain.id}/email`, { email: 'x@local.invalid', reason: 'test' });
    assert.equal(onto.status, 422);
    const off = await owner.post(`/api/admin/users/${local.id}/email`, { email: 'admin2@example.com', reason: 'test' });
    assert.equal(off.status, 422);
    assert.equal(t.app.users.byId(ownerId).email, OWNER_EMAIL);
  });

  test('registration cannot claim the username or the reserved address', async () => {
    for (const email of [LOCAL_ADMIN_USERNAME, LOCAL_ADMIN_EMAIL, 'ADMINISTRATOR@LOCAL.INVALID', 'someone@else.invalid']) {
      const r = await t.client().post('/api/auth/register', { name: 'Mallory', email, password: PW });
      assert.equal(r.status, 422, email);
      assert.deepEqual(r.body.errors.email, ['invalid'], email);
    }
    assert.equal(t.app.db.prepare("SELECT COUNT(*) AS n FROM users WHERE email LIKE '%.invalid'").get().n, 1);
  });

  test('reset: same account, new password, old sessions signed out; suspended means no admin', async () => {
    const { c } = await login(LOCAL_ADMIN_USERNAME, LOCAL_PW);
    assert.equal((await c.get('/api/auth/me')).status, 200);
    const NEW_PW = LOCAL_PW + 'B';
    const { user, created } = t.app.users.upsertLocalAdmin(await hashPassword(NEW_PW));
    assert.equal(created, false);
    assert.equal(user.role, 'admin');
    assert.equal((await c.get('/api/auth/me')).status, 401);
    assert.equal((await login(LOCAL_ADMIN_USERNAME, LOCAL_PW)).r.status, 401);
    assert.equal((await login(LOCAL_ADMIN_USERNAME, NEW_PW)).r.status, 200);
    assert.equal(t.app.roles.roleOf({ ...user, status: 'suspended' }), 'user');
    assert.equal(t.app.roles.isRoot(user), false);
  });
});
