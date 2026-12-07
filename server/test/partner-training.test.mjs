import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkFrom, ORIGIN, startApp } from './helpers.mjs';

const ADMIN = '/api/admin/partner-training';
const USER = '/api/user/partner-training';
const VIDEO = Buffer.from('000000186674797069736f6d0000000069736f6d6d703432', 'hex');

async function login(t, email) {
  const client = t.client();
  const credentials = { email, password: 'Secret123' };
  assert.equal((await client.post('/api/auth/register', { ...credentials, name: 'QA partner training' })).status, 201);
  const link = linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=');
  await client.get(link.replace(ORIGIN, ''));
  assert.equal((await client.post('/api/auth/login', credentials)).status, 200);
  return client;
}

function upload(client, bytes = VIDEO, fields = { title: 'Exness onboarding', broker: 'exness', language: 'en', sort_order: '4' }) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  form.set('video', new Blob([bytes], { type: 'video/mp4' }), 'lesson.mp4');
  return client.req('POST', ADMIN, { body: form });
}

test('partner video upload, publish, protected streaming and withdrawal', async (context) => {
  const t = await startApp({ google: false });
  context.after(() => t.close());
  const admin = await login(t, 'admin@example.com');
  const member = await login(t, 'partner@example.com');
  const guest = t.client();
  assert.equal((await guest.get(USER)).status, 401);
  assert.equal((await guest.get(ADMIN)).status, 401);
  assert.equal((await upload(member)).status, 403);
  assert.equal((await upload(admin, Buffer.from('not a video'))).status, 415);
  assert.equal((await upload(admin, VIDEO, { title: ' ' })).status, 422);
  assert.equal((await upload(admin, VIDEO, { title: 'Guide', broker: 'unknown' })).status, 422);
  assert.deepEqual((await admin.get(ADMIN)).body.data.videos, []);

  const draft = await upload(admin);
  assert.equal(draft.status, 201, draft.text);
  const video = draft.body.data;
  assert.equal(video.published, false);
  assert.equal(video.sort_order, 4);
  assert.equal(video.language, 'en');
  const publicPath = t.app.db.prepare('SELECT video_path FROM partner_training_videos WHERE id = ?').get(video.id).video_path;
  assert.equal((await admin.get('/api/storage-file/' + publicPath)).status, 404);
  const userVideo = `${USER}/${video.id}/video`;
  assert.equal((await guest.get(userVideo)).status, 401);
  assert.equal((await member.get(userVideo)).status, 403);
  assert.equal((await admin.get(video.video_url)).status, 200);

  const exness = t.app.db.prepare("SELECT id FROM exchanges WHERE slug = 'exness'").get();
  const broker = await member.post('/api/user/user-forex-exchanges', { exchange_id: exness.id, connection_data: { mt5_account: '76543210' } });
  assert.equal(broker.status, 201);
  assert.equal((await member.get('/api/auth/resource')).status, 403);
  assert.equal((await admin.req('PATCH', `/api/admin/user-forex-exchanges/${broker.body.data.id}/status`, { json: { status: 'approved' } })).status, 200);
  assert.equal((await member.get('/api/auth/resource')).status, 204);
  assert.equal((await member.get('/api/user/bot-ea')).body.data.linked_accounts[0].status, 'approved');
  assert.deepEqual((await member.get(USER)).body.data, { eligible: false, videos: [] });
  assert.equal((await member.get(userVideo)).status, 403);

  const request = await member.post('/api/user/bot-ea/ib-request', { ib_account: 'PARTNER-123' });
  assert.equal(request.status, 201, request.text);
  const approval = await admin.req('PATCH', `/api/admin/bot-ea/ib-requests/${request.body.data.id}/status`, { json: { status: 'approved' } });
  assert.equal(approval.status, 200);
  assert.deepEqual((await member.get(USER)).body.data, { eligible: true, videos: [] });
  assert.equal((await member.get(userVideo)).status, 404);

  const edit = (json) => admin.req('PUT', `${ADMIN}/${video.id}`, { json });
  assert.equal((await edit({ published: true, description: 'First steps' })).status, 200);
  const list = await member.get(USER);
  assert.equal(list.headers.get('cache-control'), 'no-store');
  assert.equal(list.body.data.videos[0].description, 'First steps');
  assert.equal(list.body.data.videos[0].video_url, userVideo);
  assert.ok(!list.text.includes(publicPath));
  const chunk = await member.get(userVideo, { headers: { Range: 'bytes=4-7' } });
  assert.equal(chunk.status, 206);
  assert.equal(chunk.text, 'ftyp');
  assert.equal(chunk.headers.get('content-range'), `bytes 4-7/${VIDEO.length}`);
  assert.equal(chunk.headers.get('cache-control'), 'private, no-store');
  const head = await member.req('HEAD', userVideo);
  assert.equal(head.status, 200);
  assert.equal(head.text, '');
  assert.equal(head.headers.get('content-length'), String(VIDEO.length));
  assert.equal((await member.get(userVideo, { headers: { Range: 'bytes=10000-' } })).status, 416);
  assert.equal((await edit({ published: false })).status, 200);
  assert.equal((await member.get(userVideo)).status, 404);
  assert.equal((await member.req('DELETE', `${ADMIN}/${video.id}`)).status, 403);
  assert.equal((await admin.req('DELETE', `${ADMIN}/${video.id}`)).status, 200);
  assert.equal((await admin.get(video.video_url)).status, 404);
  assert.equal(t.app.storage.meta(publicPath, 'partner_training'), null);
  assert.equal(t.app.storage.read(publicPath), null);
});

test('a YouTube lesson: add by link, no file served, edit and delete', async (context) => {
  const t = await startApp({ google: false });
  context.after(() => t.close());
  const admin = await login(t, 'admin@example.com');
  const add = (fields) => { const form = new FormData(); for (const [k, v] of Object.entries(fields)) form.set(k, v); return admin.req('POST', ADMIN, { body: form }); };
  assert.equal((await add({ title: 'Bad', youtube: 'https://example.com/x' })).status, 422);
  assert.equal((await add({ title: 'None' })).status, 422);
  const made = await add({ title: 'Lesson 1', youtube: 'https://youtu.be/4pUtZ6F3fGo?si=abc', sort_order: '1' });
  assert.equal(made.status, 201, made.text);
  assert.deepEqual([made.body.data.youtube_id, made.body.data.video_url, made.body.data.published], ['4pUtZ6F3fGo', '', false]);
  const id = made.body.data.id;
  assert.equal((await admin.get(`${ADMIN}/${id}/video`)).status, 404);
  const edited = await admin.req('PUT', `${ADMIN}/${id}`, { json: { published: true, youtube: 'https://www.youtube.com/watch?v=VMrIkcSZeU8' } });
  assert.deepEqual([edited.body.data.youtube_id, edited.body.data.published], ['VMrIkcSZeU8', true]);
  assert.equal((await admin.req('DELETE', `${ADMIN}/${id}`)).status, 200);
  assert.deepEqual((await admin.get(ADMIN)).body.data.videos, []);
});
