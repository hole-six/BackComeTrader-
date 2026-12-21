import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers.mjs';

const base = '/api/support/guest';
const pdf = new Blob(['%PDF-1.7\n%%EOF'], { type: 'application/pdf' });

test('guest support uses private browser sessions and labels visitors in the admin inbox', async () => {
  const t = await startApp({ google: false });
  try {
    const guest = t.client();
    const stranger = t.client();
    assert.equal((await guest.get(base + '/tickets')).status, 401);
    assert.equal((await guest.req('POST', base + '/session', { json: {}, origin: false })).status, 403);
    const opened = await guest.post(base + '/session', {});
    assert.equal(opened.status, 200, opened.text);
    assert.match(opened.setCookies.join(';'), /HttpOnly/i);
    assert.match(opened.setCookies.join(';'), /SameSite=Lax/i);
    const form = new FormData();
    form.set('name', 'Khách kiểm thử');
    form.set('subject', 'Kiểm tra hỗ trợ trước khi đăng nhập');
    form.append('files', pdf, 'note.pdf');
    const sent = await guest.req('POST', base + '/tickets', { body: form });
    assert.equal(sent.status, 201, sent.text);
    const { id, contents } = sent.body.data;
    const file = contents[0].attachments[0].url;
    assert.equal((await guest.get(file)).status, 200);
    assert.equal((await stranger.post(base + '/session', {})).status, 200);
    assert.equal((await stranger.get(base + '/tickets/' + id)).status, 404);
    assert.equal((await stranger.get(file)).status, 404);
    assert.equal((await stranger.post(base + '/tickets/' + id + '/contents', { content: 'other browser' })).status, 404);
    assert.deepEqual((await stranger.get(base + '/tickets')).body.data.tickets, []);
    assert.equal((await guest.get('/api/user/tickets')).status, 401);

    const admin = t.client();
    const email = 'admin@example.com';
    const password = 'Secret123';
    assert.equal((await admin.post('/api/auth/register', { email, password, name: 'Admin' })).status, 201);
    t.app.db.prepare('UPDATE users SET email_verified_at=? WHERE email=?').run(t.clock.t, email);
    assert.equal((await admin.post('/api/auth/login', { email, password })).status, 200);
    const inbox = await admin.get('/api/admin/tickets?visitor=1&q=' + encodeURIComponent('Khách kiểm thử'));
    assert.equal(inbox.status, 200, inbox.text);
    const row = inbox.body.data.tickets[0];
    assert.equal(row.id, id);
    assert.equal(row.guest, true);
    assert.equal(row.user.name, 'Khách kiểm thử');
    assert.equal(row.user.email, null);
    assert.equal(row.unread, true);
    const reply = await admin.post('/api/admin/tickets/' + id + '/contents', { content: 'Hỗ trợ đã tiếp nhận.' });
    assert.equal(reply.status, 201, reply.text);
    const list = (await guest.get(base + '/tickets')).body.data;
    assert.equal(list.unread, 1);
    assert.equal((await guest.get(base + '/tickets/' + id)).body.data.contents.at(-1).content, 'Hỗ trợ đã tiếp nhận.');
    assert.equal((await guest.get(base + '/tickets')).body.data.unread, 0);
    assert.equal((await guest.post(base + '/tickets/' + id + '/contents', { content: 'Cảm ơn' })).body.data.status, 'open');
    t.advance(31 * 86400000);
    assert.equal((await guest.get(base + '/tickets/' + id)).status, 401);
    assert.equal((await guest.get(file)).status, 401);
  } finally { await t.close(); }
});
