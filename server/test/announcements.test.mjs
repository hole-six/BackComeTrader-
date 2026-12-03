// Announcement banner (server/routes/announcements.mjs): time window, audience, priority, version bump on edit, URL
// validation, image upload type / size, auth 401 / 403, audit log.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';

const PW = 'Secret123';
const HOUR = 3_600_000;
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
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const GIF = Buffer.concat([Buffer.from('GIF89a', 'latin1'), Buffer.alloc(64, 1)]);
function multipart(field, filename, data) {
  const b = '----bct' + Math.random().toString(36).slice(2);
  const body = Buffer.concat([
    Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${field}"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`),
    data, Buffer.from(`\r\n--${b}--\r\n`),
  ]);
  return { body, headers: { 'Content-Type': `multipart/form-data; boundary=${b}` } };
}

describe('Announcement banner', () => {
  let t, admin, alice, now;
  const pub = (who) => t.client().get('/api/public/announcement' + (who ? `?for=${who}` : ''));
  const base = (o = {}) => ({ title: 'Khuyến mãi tháng 12', body: 'Nhận **thưởng 20%** khi mở tài khoản. [Xem](/vi/promos)', audience: 'all', starts_at: now - HOUR, ends_at: now + 24 * HOUR, active: true, priority: 0, ...o });
  before(async () => {
    t = await startApp({ google: false });
    for (const e of ['admin@example.com', 'alice@example.com']) await verified(t, e);
    admin = await login(t, 'admin@example.com');
    alice = await login(t, 'alice@example.com');
    now = t.app.now();
  });
  after(async () => { await t.close(); });

  test('public GET answers 200 with data null when nothing runs, cached 60 s', async () => {
    const r = await pub();
    assert.equal(r.status, 200);
    assert.equal(r.body.data, null);
    assert.equal(r.headers.get('cache-control'), 'public, max-age=60');
  });

  test('admin endpoints: 401 without a session, 403 for a customer', async () => {
    const paths = [['GET', '/api/admin/announcements'], ['GET', '/api/admin/announcements/1'], ['POST', '/api/admin/announcements'], ['PUT', '/api/admin/announcements/1'],
      ['PATCH', '/api/admin/announcements/1/active'], ['POST', '/api/admin/announcements/1/duplicate'], ['DELETE', '/api/admin/announcements/1'], ['POST', '/api/admin/announcements/image']];
    for (const [m, p] of paths) {
      assert.equal((await t.client().req(m, p, { json: m === 'GET' || m === 'DELETE' ? undefined : {} })).status, 401, `${m} ${p}`);
      assert.equal((await alice.req(m, p, { json: m === 'GET' || m === 'DELETE' ? undefined : {} })).status, 403, `${m} ${p}`);
    }
  });

  test('validation: required fields, dates, audience, CTA / body / image URLs', async () => {
    const bad = async (o, field) => {
      const r = await admin.post('/api/admin/announcements', base(o));
      assert.equal(r.status, 422, JSON.stringify(o));
      assert.ok(r.body.errors[field], `${field} in ${JSON.stringify(r.body.errors)}`);
    };
    await bad({ title: '' }, 'title');
    await bad({ title: 'x'.repeat(121) }, 'title');
    await bad({ starts_at: null }, 'starts_at');
    await bad({ ends_at: now - 2 * HOUR }, 'ends_at');
    await bad({ audience: 'everyone' }, 'audience');
    await bad({ cta_label: 'Mở', cta_url: 'javascript:alert(1)' }, 'cta_url');
    await bad({ cta_label: 'Mở', cta_url: 'http://example.com' }, 'cta_url');
    await bad({ cta_label: 'Mở', cta_url: '//evil.example' }, 'cta_url');
    await bad({ cta_url: 'https://backcomtrader.vn/vi/promos' }, 'cta_label');
    await bad({ cta_label: 'Mở' }, 'cta_url');
    await bad({ body: 'xem [đây](javascript:alert(1))' }, 'body');
    await bad({ image_url: 'https://evil.example/x.png' }, 'image_url');
    await bad({ image_url: '/api/storage-file/../secret.png' }, 'image_url');
    await bad({ priority: 'high' }, 'priority');
    const okHttps = await admin.post('/api/admin/announcements', base({ cta_label: 'Xem ngay', cta_url: 'https://backcomtrader.vn/vi/promos', active: false }));
    assert.equal(okHttps.status, 201, JSON.stringify(okHttps.body));
    const okRel = await admin.post('/api/admin/announcements', base({ cta_label: 'Xem ngay', cta_url: '/vi/app/rewards', active: false }));
    assert.equal(okRel.status, 201);
    assert.equal((await pub()).body.data, null, 'inactive ones are never public');
  });

  test('time window, audience and priority pick the single current one', async () => {
    const mk = async (o) => (await admin.post('/api/admin/announcements', base(o))).body.data;
    const later = await mk({ title: 'Sắp chạy', starts_at: now + HOUR, ends_at: now + 2 * HOUR, priority: 50 });
    const ended = await mk({ title: 'Đã hết', starts_at: now - 3 * HOUR, ends_at: now - HOUR, priority: 50 });
    const all = await mk({ title: 'Cho mọi người', priority: 1 });
    const visitors = await mk({ title: 'Chỉ khách vãng lai', audience: 'visitors', priority: 5 });
    const users = await mk({ title: 'Chỉ thành viên', audience: 'users', priority: 3 });
    assert.equal(later.status, 'scheduled');
    assert.equal(ended.status, 'ended');
    assert.equal(all.status, 'running');

    let r = await pub('visitor');
    assert.equal(r.body.data.id, visitors.id);
    assert.equal(r.body.data.key, `${visitors.id}:1`);
    assert.equal((await pub('user')).body.data.id, users.id, 'a visitors-only banner never goes to signed-in users');
    assert.equal((await pub()).body.data.id, visitors.id, 'no audience: highest priority');

    // the window is [starts_at, ends_at): the scheduled one (priority 50) takes over when it starts, and stops at its end
    t.advance(HOUR);
    assert.equal((await pub('visitor')).body.data.id, later.id);
    assert.equal((await pub('user')).body.data.id, later.id);
    t.advance(HOUR);
    assert.equal((await pub('user')).body.data.id, users.id);

    // users-only off -> the "all" one for signed-in users
    assert.equal((await admin.req('PATCH', `/api/admin/announcements/${users.id}/active`, { json: { active: false } })).status, 200);
    assert.equal((await pub('user')).body.data.id, all.id);
    const list = (await admin.get('/api/admin/announcements')).body.data;
    assert.equal(list.showing.users, all.id);
    assert.equal(list.showing.visitors, visitors.id);
    assert.ok(list.counts.running >= 2 && list.counts.ended >= 2 && list.counts.off >= 3, JSON.stringify(list.counts));
    t.advance(-2 * HOUR);
  });

  test('every edit bumps the version; on/off does not; duplicate is off; delete', async () => {
    const a = (await admin.post('/api/admin/announcements', base({ title: 'Phiên bản', priority: 900 }))).body.data;
    assert.equal(a.version, 1);
    assert.equal((await pub('visitor')).body.data.key, `${a.id}:1`);
    const e = await admin.req('PUT', `/api/admin/announcements/${a.id}`, { json: { title: 'Phiên bản (sửa)' } });
    assert.equal(e.status, 200, JSON.stringify(e.body));
    assert.equal(e.body.data.version, 2);
    assert.equal(e.body.data.body, a.body, 'a partial edit keeps the other fields');
    const p = (await pub('visitor')).body.data;
    assert.equal(p.key, `${a.id}:2`);
    assert.equal(p.title, 'Phiên bản (sửa)');
    assert.equal((await admin.req('PATCH', `/api/admin/announcements/${a.id}/active`, { json: { active: false } })).body.data.version, 2);
    assert.equal((await admin.req('PATCH', `/api/admin/announcements/${a.id}/active`, { json: { active: true } })).body.data.version, 2);
    const d = await admin.post(`/api/admin/announcements/${a.id}/duplicate`, {});
    assert.equal(d.status, 201);
    assert.equal(d.body.data.active, false);
    assert.equal(d.body.data.status, 'off');
    assert.match(d.body.data.title, /bản sao/);
    assert.equal((await admin.req('DELETE', `/api/admin/announcements/${a.id}`)).status, 200);
    assert.equal((await admin.get(`/api/admin/announcements/${a.id}`)).status, 404);
    assert.notEqual((await pub('visitor')).body.data?.id, a.id);
    const actions = t.app.db.prepare(`SELECT action FROM audit_log WHERE target_type = 'announcement' AND (target_id = ? OR target_id = ?)`).all(String(a.id), String(d.body.data.id)).map((x) => x.action);
    for (const x of ['announcement.create', 'announcement.update', 'announcement.off', 'announcement.on', 'announcement.duplicate', 'announcement.delete']) assert.ok(actions.includes(x), x);
  });

  test('image upload: png ok and served publicly; gif / junk 415; > 2 MB 413', async () => {
    const up = (data, name = 'a.png') => { const m = multipart('file', name, data); return admin.req('POST', '/api/admin/announcements/image', { body: m.body, headers: m.headers }); };
    const r = await up(PNG);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.match(r.body.data.url, /^\/api\/storage-file\/announcements\/\d{6}\/[0-9a-f]+\.png$/);
    const img = await t.client().get(r.body.data.url);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/png');
    assert.equal((await up(GIF, 'a.gif')).status, 415);
    assert.equal((await up(Buffer.from('not an image at all'), 'a.png')).status, 415);
    assert.equal((await up(Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]))).status, 413);
    const a = await admin.post('/api/admin/announcements', base({ image_url: r.body.data.url, active: false }));
    assert.equal(a.status, 201);
    assert.equal(a.body.data.image, r.body.data.url);
  });
});
