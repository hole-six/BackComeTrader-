import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers.mjs';
import { hashPassword } from '../lib/crypto.mjs';
import { LOCAL_ADMIN_EMAIL } from '../lib/roles.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+cZ1sAAAAASUVORK5CYII=', 'base64');
const pdf = new Blob(['%PDF-1.7\n%%EOF'], { type: 'application/pdf' });

async function account(t, email, role) {
  const client = t.client();
  assert.equal((await client.post('/api/auth/register', { name: email.split('@')[0], email, password: 'Secret123' })).status, 201);
  t.app.db.prepare("UPDATE users SET role=COALESCE(?,role), email_verified_at=? WHERE email=?").run(role ?? null, t.clock.t, email);
  assert.equal((await client.post('/api/auth/login', { email, password: 'Secret123' })).status, 200);
  return client;
}

test('online support supports private images and PDFs, per-staff unread and customer bell notifications', async () => {
  const t = await startApp({ google: false });
  try {
    const owner = await account(t, 'admin@example.com', 'admin');
    t.app.users.create({ email: LOCAL_ADMIN_EMAIL, name: 'Administrator', passwordHash: await hashPassword('Secret123'), verified: true });
    const staff = t.client();
    assert.equal((await staff.post('/api/auth/login', { email: 'administrator', password: 'Secret123' })).status, 200);
    const customer = await account(t, 'customer@example.com');
    const other = await account(t, 'other@example.com');
    const form = new FormData();
    form.set('subject', 'Missing rebate');
    form.append('files', new Blob([png], { type: 'image/png' }), 'Ảnh sao kê.png');
    form.append('files', pdf, 'report.pdf');
    const created = await customer.req('POST', '/api/user/tickets', { body: form });
    assert.equal(created.status, 201, created.text);
    const ticket = created.body.data;
    const files = ticket.contents[0].attachments;
    assert.deepEqual(files.map(f => [f.name, f.mime]), [['Ảnh sao kê.png', 'image/png'], ['report.pdf', 'application/pdf']]);
    assert.equal((await t.client().get(files[0].url)).status, 401);
    assert.equal((await other.get(files[0].url)).status, 404);
    const own = await fetch(t.base + files[0].url, { headers: { Cookie: customer.cookieHeader() } });
    assert.equal(own.status, 200);
    assert.equal(own.headers.get('cache-control'), 'private, no-store');
    assert.match(own.headers.get('content-disposition'), /^inline/);
    assert.deepEqual(Buffer.from(await own.arrayBuffer()), png);
    assert.match((await customer.get(files[1].url)).headers.get('content-disposition'), /^attachment/);
    assert.equal((await customer.get(files[0].url.replace('/user/', '/admin/'))).status, 403);

    const unread = client => client.get('/api/admin/tickets?unread=1').then(r => r.body.data.tickets.map(x => x.id));
    assert.deepEqual(await unread(owner), [ticket.id]);
    assert.deepEqual(await unread(staff), [ticket.id]);
    const detail = (await staff.get(`/api/admin/tickets/${ticket.id}`)).body.data;
    assert.equal((await staff.get(detail.contents[0].attachments[0].url)).status, 200);
    assert.deepEqual(await unread(staff), []);
    assert.deepEqual(await unread(owner), [ticket.id]);
    assert.equal((await owner.get('/api/admin/notifications')).body.data.counts['/admin/tickets'], 1);

    const reply = new FormData();
    reply.set('close', 'true');
    reply.append('files', pdf, 'verification.pdf');
    const sent = await staff.req('POST', `/api/admin/tickets/${ticket.id}/contents`, { body: reply });
    assert.equal(sent.status, 201, sent.text);
    assert.equal(sent.body.data.status, 'closed');
    const notices = async () => (await customer.get('/api/user/notifications')).body.data.filter(x => x.type === 'ticket_reply');
    assert.deepEqual((await notices()).map(n => [n.read, n.link]), [[false, `/app/support/ticket?id=${ticket.id}`]]);
    const threaded = (await customer.get(`/api/user/tickets/${ticket.id}`)).body.data;
    assert.equal(threaded.contents.at(-1).attachments[0].name, 'verification.pdf');
    assert.equal((await notices())[0].read, true);
    assert.equal((await customer.post(`/api/user/tickets/${ticket.id}/contents`, { content: 'Thanks, one more question' })).body.data.status, 'open');
    assert.deepEqual(await unread(staff), [ticket.id]);
    const second = (await other.post('/api/user/tickets', { subject: 'Separate conversation', content: 'Hello' })).body.data;
    assert.equal((await other.get(files[0].url.replace(`/tickets/${ticket.id}/`, `/tickets/${second.id}/`))).status, 404);
  } finally { await t.close(); }
});

test('support rejects unsupported content and oversized files without leaving a partial conversation', async () => {
  const t = await startApp({ google: false });
  try {
    const customer = await account(t, 'customer@example.com');
    for (const [blob, status] of [
      [new Blob(['not an image'], { type: 'image/png' }), 415],
      [new Blob([Buffer.alloc(3 * 1024 * 1024 + 1)], { type: 'image/png' }), 413],
    ]) {
      const form = new FormData();
      form.set('subject', 'Invalid upload');
      form.append('files', new Blob([png], { type: 'image/png' }), 'valid.png');
      form.append('files', blob, 'invalid.png');
      assert.equal((await customer.req('POST', '/api/user/tickets', { body: form })).status, status);
    }
    assert.deepEqual((await customer.get('/api/user/tickets')).body.data.tickets, []);
    assert.equal(t.app.db.prepare('SELECT COUNT(*) AS n FROM ticket_attachments').get().n, 0);
  } finally { await t.close(); }
});

test('the account announcements feed includes current customer notices only', async () => {
  const t = await startApp({ google: false });
  try {
    const owner = await account(t, 'admin@example.com', 'admin');
    const customer = await account(t, 'customer@example.com');
    const now = t.clock.t;
    for (const [title, audience, starts, ends] of [
      ['General', 'all', now - 100, now + 100], ['Members', 'users', now - 100, now + 100],
      ['Guests', 'visitors', now - 100, now + 100], ['Scheduled', 'all', now + 50, now + 100],
      ['Expired', 'all', now - 100, now],
    ]) {
      assert.equal((await owner.post('/api/admin/announcements', { title, audience, starts_at: starts, ends_at: ends, active: true })).status, 201);
    }
    assert.equal((await t.client().get('/api/user/announcements')).status, 401);
    const feed = (await customer.get('/api/user/announcements')).body.data.announcements;
    assert.deepEqual(feed.map(x => x.title), ['Members', 'General']);
  } finally { await t.close(); }
});
