import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { linkFrom, ORIGIN, startApp } from './helpers.mjs';
import { youtubeId, bumpVersion, checkIndicatorFile, cleanFileName } from '../routes/indicators.mjs';
import { INDICATOR_SEEDS, SEED_DIR } from '../lib/indicator-seed.mjs';

const ADMIN = '/api/admin/indicators';
const USER = '/api/user/indicators';
const EX5 = Buffer.concat([Buffer.from('EX5\x04', 'latin1'), Buffer.alloc(60, 7)]);
const sha = (b) => createHash('sha256').update(b).digest('hex');

async function login(t, email, { verify = true } = {}) {
  const client = t.client();
  const credentials = { email, password: 'Secret123' };
  assert.equal((await client.post('/api/auth/register', { ...credentials, name: 'QA indicators' })).status, 201);
  const link = linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=');
  await client.get(link.replace(ORIGIN, ''));
  assert.equal((await client.post('/api/auth/login', credentials)).status, 200);
  // a signed-in account whose e-mail is not verified (e.g. after an e-mail change)
  if (!verify) t.app.db.prepare('UPDATE users SET email_verified_at = NULL WHERE email = ?').run(email);
  return client;
}

function upload(client, id, bytes = EX5, name = 'Zones.ex5', fields = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  form.set('file', new Blob([bytes]), name);
  return client.req('POST', `${ADMIN}/${id}/file`, { body: form });
}

const create = (client, json) => client.post(ADMIN, json);

test('helpers: YouTube ids, version bump, file checks, file names', () => {
  assert.equal(youtubeId('https://www.youtube.com/watch?v=elxqRZanh4I'), 'elxqRZanh4I');
  assert.equal(youtubeId('https://youtu.be/elxqRZanh4I?t=3'), 'elxqRZanh4I');
  assert.equal(youtubeId('https://www.youtube.com/shorts/elxqRZanh4I'), 'elxqRZanh4I');
  assert.equal(youtubeId('elxqRZanh4I'), 'elxqRZanh4I');
  assert.equal(youtubeId(''), '');
  assert.equal(youtubeId('https://evil.example/watch?v=elxqRZanh4I'), null);
  assert.equal(youtubeId('javascript:alert(1)'), null);
  assert.equal(bumpVersion('3.42'), '3.43');
  assert.equal(bumpVersion('1.9'), '1.10');
  assert.equal(bumpVersion('v2'), 'v3');
  assert.equal(bumpVersion(''), '1.0');
  assert.equal(checkIndicatorFile('a.ex5', EX5), 'ex5');
  assert.equal(checkIndicatorFile('a.zip', Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), Buffer.alloc(40)])), 'zip');
  assert.equal(checkIndicatorFile('a.mq5', Buffer.from('//+---------\n#property indicator_chart_window\n')), 'mq5');
  assert.throws(() => checkIndicatorFile('a.exe', EX5), /unsupported_media_type/);
  assert.throws(() => checkIndicatorFile('a.ex5', Buffer.concat([Buffer.from('MZ'), Buffer.alloc(40)])), /unsupported_media_type/);
  assert.throws(() => checkIndicatorFile('a.zip', EX5), /unsupported_media_type/);
  assert.throws(() => checkIndicatorFile('a.mq5', Buffer.concat([Buffer.from('abc'), Buffer.alloc(40)])), /unsupported_media_type/);
  assert.equal(cleanFileName('C:\\x\\My "file".ex5', 'ex5'), 'My file.ex5');
  assert.equal(cleanFileName('', 'ex5'), 'indicator.ex5');
});

test('indicator library: auth, upload validation, signed links, rate limit, partners-only, versions, audit', async (context) => {
  const t = await startApp({ google: false });
  context.after(() => t.close());
  const admin = await login(t, 'admin@example.com');
  const member = await login(t, 'member@example.com');
  const unverified = await login(t, 'late@example.com', { verify: false });
  const guest = t.client();

  // auth: 401 logged out, 403 for non-admins
  assert.equal((await guest.get(USER)).status, 401);
  assert.equal((await guest.get(ADMIN)).status, 401);
  assert.equal((await guest.post(`${USER}/1/download`, {})).status, 401);
  assert.equal((await member.get(ADMIN)).status, 403);
  assert.equal((await create(member, { name: 'x' })).status, 403);
  assert.deepEqual((await guest.get('/api/public/indicators')).body.data.items, []);

  // create + validation
  assert.equal((await create(admin, { name: '' })).status, 422);
  assert.equal((await create(admin, { name: 'X', youtube_url: 'https://evil.example/x' })).status, 422);
  assert.equal((await create(admin, { name: 'X', visibility: 'secret' })).status, 422);
  assert.equal((await create(admin, { name: 'X', content_vi: { steps: [{ title: 'a', image: 'javascript:alert(1)' }] } })).status, 422);
  const made = await create(admin, {
    name: 'Zones Pro', youtube_url: 'https://youtu.be/elxqRZanh4I', tags: 'XAUUSD, Zones', visibility: 'all', platform: 'mt5',
    content_vi: { summary: 'Tóm tắt', features: ['A', 'B'], steps: [{ title: 'Bước 1', body: 'Làm', image: '' }], faq: [{ q: 'Hỏi', a: 'Đáp' }] },
  });
  assert.equal(made.status, 201, made.text);
  const id = made.body.data.id;
  assert.equal(made.body.data.youtube_id, 'elxqRZanh4I');
  assert.equal(made.body.data.slug, 'zones-pro');
  assert.deepEqual(made.body.data.tags, ['XAUUSD', 'Zones']);
  assert.equal(made.body.data.platform, 'MT5');

  // Eligible members only. A broker account approval unlocks downloads; the file must still exist.
  assert.equal((await member.post(`${USER}/${id}/download`, {})).status, 403);
  const exness = t.app.db.prepare("SELECT id FROM exchanges WHERE slug = 'exness'").get();
  const pending = await member.post('/api/user/user-forex-exchanges', { exchange_id: exness.id, connection_data: { mt5_account: '12345678' } });
  assert.equal(pending.status, 201);
  const status = await admin.req('PATCH', `/api/admin/user-forex-exchanges/${pending.body.data.id}/status`, { json: { status: 'approved' } });
  assert.equal(status.status, 200);
  assert.equal((await member.post(`${USER}/${id}/download`, {})).status, 404);

  // upload validation (type / size / permission)
  assert.equal((await upload(member, id)).status, 403);
  assert.equal((await upload(admin, id, EX5, 'zones.exe')).status, 415);
  assert.equal((await upload(admin, id, Buffer.concat([Buffer.from('MZ'), Buffer.alloc(80)]), 'zones.ex5')).status, 415);
  assert.equal((await upload(admin, id, Buffer.from('%PDF-1.4 hello world......'), 'zones.zip')).status, 415);
  const big = Buffer.concat([Buffer.from('EX5'), Buffer.alloc(20 * 1024 * 1024 + 1)]);
  assert.equal((await upload(admin, id, big, 'zones.ex5')).status, 413);
  const first = await upload(admin, id, EX5, 'Zones_Pro.ex5', { version: '1.0', notes: 'Bản đầu' });
  assert.equal(first.status, 201, first.text);
  assert.equal(first.body.data.file.version, '1.0');
  assert.equal(first.body.data.file.sha256, sha(EX5));
  const path1 = t.app.db.prepare('SELECT path FROM indicator_files WHERE indicator_id = ?').get(id).path;
  assert.equal((await admin.get('/api/storage-file/' + path1)).status, 404, 'never served by the public storage route');

  // listing: public teaser has no file URL; members get lock state
  const pub = await guest.get('/api/public/indicators');
  assert.equal(pub.body.data.items.length, 1);
  assert.ok(!pub.text.includes(path1));
  assert.equal(pub.body.data.items[0].can_download, undefined);
  const list = await member.get(USER);
  assert.equal(list.headers.get('cache-control'), 'no-store');
  assert.equal(list.body.data.items[0].can_download, true);
  assert.equal(list.body.data.items[0].locked, false);
  assert.ok(!list.text.includes(path1));

  // verified e-mail required
  assert.equal((await unverified.post(`${USER}/${id}/download`, {})).status, 403);

  // signed link -> file with the right headers, logged + counted
  const link = await member.post(`${USER}/${id}/download`, {});
  assert.equal(link.status, 200, link.text);
  assert.match(link.body.data.url, /^\/api\/indicators\/download\/[\w-]+\.[\w-]+$/);
  assert.equal((await guest.get(link.body.data.url)).status, 403);
  const file = await member.get(link.body.data.url);
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-type'), 'application/octet-stream');
  assert.equal(file.headers.get('cache-control'), 'private, no-store');
  assert.match(file.headers.get('content-disposition'), /^attachment; filename="Zones_Pro\.ex5"/);
  assert.equal(Number(file.headers.get('content-length')), EX5.length);
  const raw = await fetch(t.base + link.body.data.url, { headers: { Cookie: member.cookieHeader() } });
  assert.equal(sha(Buffer.from(await raw.arrayBuffer())), sha(EX5));
  const logged = t.app.db.prepare('SELECT * FROM indicator_downloads WHERE indicator_id = ?').all(id);
  assert.equal(logged.length, 2);
  assert.equal(logged[0].ip, '127.0.0.1');
  assert.equal((await member.get(USER)).body.data.items[0].downloads, 2);
  // a link signed for one user does not work in another user's session; tampered links fail
  assert.equal((await admin.get(link.body.data.url)).status, 403);
  assert.equal((await guest.get(link.body.data.url.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')))).status, 403);
  // expiry: links last two minutes
  t.advance(2 * 60_000 + 1000);
  assert.equal((await member.get(link.body.data.url)).status, 410);

  // per-user rate limit on links (10 per 10 minutes)
  for (let i = 0; i < 9; i++) assert.equal((await member.post(`${USER}/${id}/download`, {})).status, 200); // + the first link = 10
  const limited = await member.post(`${USER}/${id}/download`, {});
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  t.advance(11 * 60_000);
  assert.equal((await member.post(`${USER}/${id}/download`, {})).status, 200);

  // replace: version bump + changelog, previous version kept for admins only
  const dup = await upload(admin, id, EX5, 'Zones_Pro.ex5', { version: '1.0' });
  assert.equal(dup.status, 409);
  const EX5b = Buffer.concat([EX5, Buffer.from('v2')]);
  const second = await upload(admin, id, EX5b, 'Zones_Pro_v2.ex5');
  assert.equal(second.status, 201, second.text);
  assert.equal(second.body.data.file.version, '1.1');
  assert.equal(second.body.data.files.length, 2);
  assert.deepEqual(second.body.data.changelog.map((c) => c.version), ['1.1', '1.0']);
  const old = second.body.data.files.find((f) => f.version === '1.0');
  assert.equal(old.is_current, false);
  const oldDl = await admin.get(`${ADMIN}/${id}/files/${old.id}/download`);
  assert.equal(oldDl.status, 200);
  assert.equal(oldDl.headers.get('content-length'), String(EX5.length));
  assert.equal((await member.get(`${ADMIN}/${id}/files/${old.id}/download`)).status, 403);
  const link2 = await member.post(`${USER}/${id}/download`, {});
  assert.equal(link2.body.data.sha256, sha(EX5b));
  assert.match((await member.get(link2.body.data.url)).headers.get('content-disposition'), /Zones_Pro_v2\.ex5/);
  const notes = await admin.req('PUT', `${ADMIN}/${id}/files/${old.id}`, { json: { notes: 'Bản nâng cấp' } });
  assert.equal(notes.status, 200);
  assert.equal(notes.body.data.changelog.find((c) => c.version === '1.0').notes, 'Bản nâng cấp');

  // A revoked broker link locks the file. An approved IB request restores access.
  assert.equal((await admin.req('PUT', `${ADMIN}/${id}`, { json: { visibility: 'partners' } })).status, 200);
  t.app.db.prepare("UPDATE user_forex_exchanges SET status = 'rejected' WHERE id = ?").run(pending.body.data.id);
  const lockedList = await member.get(USER);
  assert.equal(lockedList.body.data.items[0].locked, true);
  assert.equal(lockedList.body.data.items[0].can_download, false);
  assert.equal((await member.post(`${USER}/${id}/download`, {})).status, 403);
  const req = await member.post('/api/user/bot-ea/ib-request', { ib_account: 'PARTNER-77' });
  assert.equal(req.status, 201, req.text);
  assert.equal((await admin.req('PATCH', `/api/admin/bot-ea/ib-requests/${req.body.data.id}/status`, { json: { status: 'approved' } })).status, 200);
  assert.equal((await member.get(USER)).body.data.items[0].locked, false);
  assert.equal((await member.post(`${USER}/${id}/download`, {})).status, 200);

  // hidden: gone for members and the public, still there for admins
  assert.equal((await admin.req('PUT', `${ADMIN}/${id}`, { json: { visibility: 'hidden' } })).status, 200);
  assert.deepEqual((await member.get(USER)).body.data.items, []);
  assert.deepEqual((await guest.get('/api/public/indicators')).body.data.items, []);
  assert.equal((await member.post(`${USER}/${id}/download`, {})).status, 404);
  assert.equal((await admin.get(ADMIN)).body.data.items.length, 1);

  // stats
  const detail = await admin.get(`${ADMIN}/${id}`);
  assert.ok(detail.body.data.stats.last_downloads.length >= 3);
  assert.equal(detail.body.data.stats.last_downloads[0].user.email, 'member@example.com');
  assert.equal(detail.body.data.stats.unique_users, 1);

  // audit trail of every admin change
  const actions = t.app.db.prepare(`SELECT action FROM audit_log WHERE action LIKE 'indicator.%' ORDER BY id`).all().map((r) => r.action);
  assert.deepEqual(actions, ['indicator.create', 'indicator.file_upload', 'indicator.file_replace', 'indicator.file_notes', 'indicator.update', 'indicator.update']);
  assert.equal(t.app.audit.verify().ok, true);

  // delete removes the bytes too
  assert.equal((await member.req('DELETE', `${ADMIN}/${id}`)).status, 403);
  assert.equal((await admin.req('DELETE', `${ADMIN}/${id}`)).status, 200);
  assert.equal(t.app.storage.read(path1), null);
  assert.equal(t.app.storage.meta(path1, 'indicator'), null);
  assert.equal(t.app.db.prepare(`SELECT action FROM audit_log ORDER BY id DESC LIMIT 1`).get().action, 'indicator.delete');
});

test('seed: registers the owner file once, only when the bytes match', async (context) => {
  const t = await startApp({ google: false });
  context.after(() => t.close());
  const s = INDICATOR_SEEDS[0];
  const rel = `${SEED_DIR}/${s.file.name}`;
  assert.deepEqual(t.app.indicators.seed(), [], 'no file: nothing registered');
  t.app.storage.mem.set(rel, Buffer.alloc(s.file.size, 1));
  assert.throws(() => t.app.indicators.seed(), /SHA-256 mismatch/, 'wrong bytes are refused');
  assert.equal(t.app.db.prepare('SELECT COUNT(*) AS n FROM indicators').get().n, 0, 'rolled back');
  t.app.db.prepare('DELETE FROM uploads WHERE path = ?').run(rel);
  // a stand-in with the right size; the test points the seed at its hash
  const bytes = Buffer.concat([Buffer.from('EX5'), Buffer.alloc(s.file.size - 3, 9)]);
  const realSha = s.file.sha256;
  s.file.sha256 = sha(bytes);
  try {
    t.app.storage.mem.set(rel, bytes);
    assert.deepEqual(t.app.indicators.seed(), [s.slug]);
    assert.deepEqual(t.app.indicators.seed(), [], 'idempotent');
  } finally { s.file.sha256 = realSha; }
  const pub = await t.client().get('/api/public/indicators');
  const item = pub.body.data.items[0];
  assert.equal(item.name, 'Supply Demand XAUUSD: Chỉ Báo Tự Vẽ Vùng Cung Cầu Đa Khung');
  assert.equal(item.videos.MT5, 'elxqRZanh4I', 'the owner video sits in the MT5 block');
  assert.equal(item.variants.MT5.youtube_id, 'elxqRZanh4I');
  assert.equal(item.version, '3.42');
  assert.equal(item.file.name, 'Supper_Supplydemand_Nam_Anh_Investor.ex5');
  assert.equal(item.changelog[0].notes, 'Bản nâng cấp');
  assert.equal(item.is_new, true);
  assert.ok(item.content.vi.steps.length >= 5);
  assert.ok(item.content.en.faq.length >= 5);
});

test('admin quick form: create with name + YouTube link + file in one request, then edit the link and name', async (context) => {
  const t = await startApp({ google: false });
  context.after(() => t.close());
  const admin = await login(t, 'admin@example.com');
  const member = await login(t, 'member@example.com');
  const quick = (fields, bytes = EX5, name = 'Quick.ex5') => {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    if (bytes) form.set('file', new Blob([bytes]), name);
    return admin.req('POST', ADMIN, { body: form });
  };
  assert.equal((await quick({ name: 'Q', youtube_url: 'https://youtu.be/elxqRZanh4I' }, EX5, 'bad.exe')).status, 415);
  assert.equal((await quick({ name: '', youtube_url: 'https://youtu.be/elxqRZanh4I' })).status, 422);
  assert.equal(t.app.db.prepare('SELECT COUNT(*) AS n FROM indicators').get().n, 0, 'nothing half-created');
  const r = await quick({ name: 'Quick Zones', youtube_url: 'https://www.youtube.com/watch?v=elxqRZanh4I&t=10s', data: JSON.stringify({ tags: ['XAUUSD'] }) });
  assert.equal(r.status, 201, r.text);
  const item = r.body.data;
  assert.equal(item.visibility, 'all', 'visible to members at once');
  assert.equal(item.youtube_id, 'elxqRZanh4I');
  assert.equal(item.file.version, '1.0');
  assert.equal(item.file.name, 'Quick.ex5');
  assert.deepEqual(item.tags, ['XAUUSD']);
  const list = await member.get(USER);
  assert.equal(list.body.data.items[0].name, 'Quick Zones');
  assert.equal(list.body.data.items[0].can_download, false);
  // edit the link (shorts / embed formats) and the name later
  const edit = await admin.req('PUT', `${ADMIN}/${item.id}`, { json: { name: 'Quick Zones 2', youtube_url: 'https://www.youtube.com/shorts/abcdefghijk' } });
  assert.equal(edit.status, 200, edit.text);
  assert.equal(edit.body.data.youtube_id, 'abcdefghijk');
  assert.equal(edit.body.data.name, 'Quick Zones 2');
  assert.equal(edit.body.data.file.version, '1.0', 'file untouched');
  assert.equal((await admin.req('PUT', `${ADMIN}/${item.id}`, { json: { youtube_url: 'https://www.youtube.com/embed/elxqRZanh4I' } })).body.data.youtube_id, 'elxqRZanh4I');
  assert.equal((await admin.req('PUT', `${ADMIN}/${item.id}`, { json: { youtube_url: 'not a link' } })).status, 422);
  assert.equal((await member.get(USER)).body.data.items[0].name, 'Quick Zones 2');

  // MT4 + MT5: an .ex4 next to the .ex5, each with its own current version and download
  const EX4 = Buffer.concat([Buffer.from([0x01, 0x02, 0x03, 0x04]), Buffer.alloc(80, 3)]);
  const form = new FormData();
  form.set('file', new Blob([EX4]), 'Quick.ex4');
  const up4 = await admin.req('POST', `${ADMIN}/${item.id}/file`, { body: form });
  assert.equal(up4.status, 201, up4.text);
  assert.deepEqual(up4.body.data.platforms, ['MT5', 'MT4']);
  assert.equal(up4.body.data.platform, 'BOTH');
  assert.equal(up4.body.data.files_by_platform.MT4.version, '1.0');
  assert.equal(up4.body.data.files_by_platform.MT5.version, '1.0');
  const l4 = await admin.post(`${USER}/${item.id}/download`, { platform: 'MT4' });
  assert.equal(l4.body.data.platform, 'MT4');
  assert.match((await admin.get(l4.body.data.url)).headers.get('content-disposition'), /Quick.ex4/);
  const l5 = await admin.post(`${USER}/${item.id}/download`, { platform: 'MT5' });
  assert.equal(l5.body.data.sha256, sha(EX5));
  assert.equal(sha(Buffer.from(await (await fetch(t.base + l4.body.data.url, { headers: { Cookie: admin.cookieHeader() } })).arrayBuffer())), sha(EX4), 'the MT4 link serves the .ex4');

  // per-platform videos: MT4 gets its own guide, MT5 keeps the shared one; editing MT4 leaves MT5 alone
  const v4 = await admin.req('PUT', `${ADMIN}/${item.id}`, { json: { variants: { MT4: { youtube_url: 'https://youtu.be/KNOyneeaOdc', notes: 'Bản MT4' } } } });
  assert.equal(v4.status, 200, v4.text);
  assert.equal(v4.body.data.videos.MT4, 'KNOyneeaOdc');
  assert.equal(v4.body.data.videos.MT5, 'elxqRZanh4I', 'falls back to the shared video');
  const v5 = await admin.req('PUT', `${ADMIN}/${item.id}`, { json: { youtube_url_mt5: 'https://www.youtube.com/watch?v=abcdefghijk' } });
  assert.equal(v5.body.data.videos.MT5, 'abcdefghijk');
  assert.equal(v5.body.data.videos.MT4, 'KNOyneeaOdc', 'MT4 untouched');
  assert.equal(v5.body.data.variants.MT4.notes, 'Bản MT4');
  assert.equal((await admin.req('PUT', `${ADMIN}/${item.id}`, { json: { variants: { MT4: { youtube_url: 'nope' } } } })).status, 422);
  const seen = (await member.get(USER)).body.data.items[0];
  assert.deepEqual(seen.videos, { MT5: 'abcdefghijk', MT4: 'KNOyneeaOdc' });
  // replacing the MT4 file does not touch the MT5 one; a .ex5 sent for the MT4 block is refused
  const wrong = new FormData();
  wrong.set('platform', 'MT4');
  wrong.set('file', new Blob([EX5]), 'x.ex5');
  assert.equal((await admin.req('POST', `${ADMIN}/${item.id}/file`, { body: wrong })).status, 422);
  const rep4 = new FormData();
  rep4.set('platform', 'MT4');
  rep4.set('file', new Blob([Buffer.concat([EX4, Buffer.from('2')])]), 'Quick2.ex4');
  const r4 = await admin.req('POST', `${ADMIN}/${item.id}/file`, { body: rep4 });
  assert.equal(r4.status, 201, r4.text);
  assert.equal(r4.body.data.files_by_platform.MT4.version, '1.1');
  assert.equal(r4.body.data.files_by_platform.MT5.version, '1.0');
  assert.equal(r4.body.data.files_by_platform.MT5.sha256, sha(EX5));
});

test('admin quick form with two blocks: MT5 file + video and MT4 file + video in one request', async (context) => {
  const t = await startApp({ google: false });
  context.after(() => t.close());
  const admin = await login(t, 'admin@example.com');
  const EX4 = Buffer.concat([Buffer.from([0x01, 0x02, 0x03, 0x04]), Buffer.alloc(80, 3)]);
  const form = new FormData();
  form.set('name', 'Two blocks');
  form.set('youtube_url_mt5', 'https://youtu.be/elxqRZanh4I');
  form.set('youtube_url_mt4', 'https://youtu.be/KNOyneeaOdc');
  form.set('version_mt5', '3.42');
  form.set('version_mt4', '2.0');
  form.set('file_mt5', new Blob([EX5]), 'Z.ex5');
  form.set('file_mt4', new Blob([EX4]), 'Z.ex4');
  const r = await admin.req('POST', ADMIN, { body: form });
  assert.equal(r.status, 201, r.text);
  assert.equal(r.body.data.platform, 'BOTH');
  assert.deepEqual(r.body.data.videos, { MT5: 'elxqRZanh4I', MT4: 'KNOyneeaOdc' });
  assert.equal(r.body.data.files_by_platform.MT5.version, '3.42');
  assert.equal(r.body.data.files_by_platform.MT4.version, '2.0');
  const swapped = new FormData();
  swapped.set('name', 'Swapped');
  swapped.set('file_mt4', new Blob([EX5]), 'Z.ex5');
  assert.equal((await admin.req('POST', ADMIN, { body: swapped })).status, 422, '.ex5 in the MT4 block');
});

test('MetaTrader / broker links: defaults, admin edit + validation + reset, served to members and the public', async (context) => {
  const t = await startApp({ google: false });
  context.after(() => t.close());
  const admin = await login(t, 'admin@example.com');
  const member = await login(t, 'member@example.com');
  const pub = await t.client().get('/api/public/indicators');
  assert.equal(pub.body.data.links.mt5.official, 'https://www.metatrader5.com/en/download');
  assert.equal(pub.body.data.links.mt4.windows, 'https://download.mql5.com/cdn/web/metaquotes.software.corp/mt4/mt4setup.exe');
  assert.deepEqual(Object.keys(pub.body.data.links.brokers), ['exness', 'xm', 'vantage']);
  assert.equal(pub.body.data.links.mt4.video, 'https://www.youtube.com/watch?v=uQlZrspgfRM', 'owner install video MT4');
  assert.equal(pub.body.data.links.mt5.video, 'https://www.youtube.com/watch?v=R6Z-0lZDpao', 'owner install video MT5');
  assert.equal(pub.body.data.links.mt5.custom, '', 'no extra installer by default');
  assert.equal((await member.req('PUT', `${ADMIN}/links`, { json: { mt5: { web: 'https://x.example/' } } })).status, 403);
  assert.equal((await admin.req('PUT', `${ADMIN}/links`, { json: { mt5: { web: 'javascript:alert(1)' } } })).status, 422);
  assert.equal((await admin.req('PUT', `${ADMIN}/links`, { json: { support: { zalo: 'call me' } } })).status, 422);
  assert.equal((await admin.req('PUT', `${ADMIN}/links`, { json: { mt4: { video: 'https://evil.example/watch?v=uQlZrspgfRM' } } })).status, 422);
  const vid = await admin.req('PUT', `${ADMIN}/links`, { json: { mt4: { video: 'https://youtu.be/abcdefghijk?list=PL1&index=2', custom: 'https://files.example/mt4setup.zip', custom_label: 'Bản cài từ sàn' } } });
  assert.equal(vid.status, 200, vid.text);
  assert.equal(vid.body.data.links.mt4.custom_label, 'Bản cài từ sàn');
  assert.equal(vid.body.data.links.mt4.custom, 'https://files.example/mt4setup.zip');
  const put = await admin.req('PUT', `${ADMIN}/links`, { json: { mt5: { web: 'https://web.metatrader.app/terminal?x=1' }, brokers: { xm: { mt4: 'https://www.xm.com/vn/mt4' } } } });
  assert.equal(put.status, 200, put.text);
  const seen = (await member.get(USER)).body.data.links;
  assert.equal(seen.mt5.web, 'https://web.metatrader.app/terminal?x=1');
  assert.equal(seen.brokers.xm.mt4, 'https://www.xm.com/vn/mt4');
  assert.equal(seen.mt5.windows, 'https://download.mql5.com/cdn/web/metaquotes.software.corp/mt5/mt5setup.exe', 'other fields keep their defaults');
  assert.equal((await admin.req('PUT', `${ADMIN}/links`, { json: { reset: true } })).body.data.links.mt5.web, 'https://web.metatrader.app/terminal');
  assert.ok(t.app.db.prepare(`SELECT COUNT(*) AS n FROM audit_log WHERE action = 'indicator.links'`).get().n >= 2);
});
