import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { hashPassword } from '../lib/crypto.mjs';
import { startApp } from './helpers.mjs';

test('editorial entries publish to existing catalogues and keep Academy behind standard approval', async (context) => {
  const dir = await mkdtemp(join(tmpdir(), 'bct-editorial-test-'));
  context.after(() => rm(dir, { recursive: true, force: true }));
  for (const path of ['vi/blog', 'en/library/books', 'vi/app/hoc-vien', '_editorial/vi/public', '_editorial/en/public', '_editorial/vi/academy']) {
    const file = join(dir, path, 'index.html');
    await mkdir(dirname(file), { recursive: true });
    const body = path.startsWith('_editorial') ? '<!--BCT-EDITORIAL-ENTRY-->' : '<!--BCT-EDITORIAL-CATALOG--><p>Existing static entry</p>';
    await writeFile(file, `<html><head><title>BCT_EDITORIAL_TITLE</title><meta name="robots" content="noindex" data-editorial-template></head><body>${body}</body></html>`);
  }
  const t = await startApp({ google: false, env: { EDITORIAL_STATIC_DIR: dir } });
  context.after(() => t.close());
  const password = 'TestingOnly125';
  const passwordHash = await hashPassword(password);
  t.app.users.create({ email: 'admin@example.com', name: 'Admin', passwordHash, verified: true });
  const customer = t.app.users.create({ email: 'customer@example.com', name: 'Customer', passwordHash, verified: true });
  const login = async (email) => {
    const client = t.client();
    assert.equal((await client.post('/api/auth/login', { email, password })).status, 200);
    return client;
  };
  const guest = t.client();
  const user = await login(customer.email);
  const admin = await login('admin@example.com');
  const api = '/api/admin/editorial';
  const data = { kind: 'blog', locale: 'vi', slug: 'bai-moi', title: 'Bài mới <phiên bản>', summary: 'Tóm tắt',
    author: 'BackComTrader', content: '# Nội dung\n\nTừ khóa đặc biệt.' };
  assert.equal((await user.post(api, data)).status, 403);
  const created = await admin.post(api, data);
  assert.equal(created.status, 201, created.text);
  const id = created.body.data.id;
  const articlePath = '/api/editorial/vi/blog/entry/bai-moi';
  assert.equal((await guest.get(articlePath)).status, 404);
  assert.equal((await guest.get(`${api}/${id}/preview`)).status, 401);
  assert.match((await admin.get(`${api}/${id}/preview`)).text, /Bài mới &lt;phiên bản&gt;/);
  const published = await admin.req('PUT', `${api}/${id}`, { json: { ...data, status: 'published' } });
  assert.equal(published.status, 200, published.text);
  assert.match((await guest.get(articlePath)).text, /<h2>Nội dung<\/h2>/);
  const catalog = await guest.get('/api/editorial/vi/blog/catalog');
  assert.match(catalog.text, /\/vi\/blog\/published\/bai-moi/);
  assert.match(catalog.text, /Existing static entry/);
  assert.match((await guest.get('/api/editorial/vi/blog/catalog?q=tu+khoa+dac+biet')).text, /bct-editorial-search[^]*bai-moi/);
  assert.equal((await admin.req('DELETE', `${api}/${id}`)).status, 409);
  assert.equal((await admin.req('PUT', `${api}/${id}`, { json: { ...data, status: 'draft' } })).status, 200);
  assert.equal((await guest.get(articlePath)).status, 404);
  assert.equal((await admin.req('DELETE', `${api}/${id}`)).status, 200);

  const book = await admin.post(api, { ...data, kind: 'library', locale: 'en', slug: 'book-one', title: 'Book One',
    content: '', source_url: 'https://example.com/book.pdf', status: 'published' });
  assert.equal(book.status, 201, book.text);
  assert.match((await guest.get('/api/editorial/en/library/catalog')).text, /\/en\/library\/books\/published\/book-one/);
  assert.match((await guest.get('/api/editorial/en/library/entry/book-one')).text, /https:\/\/example.com\/book.pdf/);
  const lesson = await admin.post(api, { ...data, kind: 'academy', status: 'published' });
  assert.equal(lesson.status, 201, lesson.text);
  const lessonPath = '/api/editorial/vi/academy/entry/bai-moi';
  assert.match((await guest.get(lessonPath)).location, /^\/vi\/app\/login\?callbackUrl=/);
  assert.equal((await user.get(lessonPath)).location, '/vi/app/bot-ea#check-account');
  const xm = t.app.db.prepare("SELECT id FROM exchanges WHERE slug = 'xm'").get().id;
  t.app.db.prepare(`INSERT INTO user_forex_exchanges (user_id, exchange_id, uid, status, created_at, updated_at)
    VALUES (?, ?, '12345678', 'approved', ?, ?)`).run(customer.id, xm, t.clock.t, t.clock.t);
  const protectedPage = await user.get(lessonPath);
  assert.equal(protectedPage.status, 200);
  assert.equal(protectedPage.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.match((await user.get('/api/editorial/vi/academy/catalog')).text, /\/vi\/app\/hoc-vien\/published\/bai-moi/);
});
