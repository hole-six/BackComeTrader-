// The two Bot EAs in the library (owner 2026-12-21): partners-only items, guide visible to partners only, file through the
// same signed download as the indicators. The binaries are not in git; the test uses stand-ins with the right size.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { linkFrom, ORIGIN, startApp } from './helpers.mjs';
import { BOT_EA_SEEDS } from '../lib/bot-ea-seed.mjs';
import { INDICATOR_SEEDS, SEED_DIR } from '../lib/indicator-seed.mjs';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const USER = '/api/user/indicators';

async function member(t, email) {
  const client = t.client();
  const credentials = { email, password: 'Secret123' };
  assert.equal((await client.post('/api/auth/register', { ...credentials, name: 'QA bot ea' })).status, 201);
  const link = linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=');
  await client.get(link.replace(ORIGIN, ''));
  assert.equal((await client.post('/api/auth/login', credentials)).status, 200);
  return client;
}

test('seed data: partners-only Bot EA items with a real file description and a guide', () => {
  assert.deepEqual(BOT_EA_SEEDS.map((s) => s.slug), ['bot-ea-super-profit', 'bot-ea-one-click']);
  const all = [...INDICATOR_SEEDS, ...BOT_EA_SEEDS];
  assert.equal(new Set(all.map((s) => s.slug)).size, all.length, 'unique slugs');
  assert.equal(new Set(all.map((s) => s.file.name)).size, all.length, 'unique file names');
  for (const s of BOT_EA_SEEDS) {
    assert.equal(s.visibility, 'partners');
    assert.equal(s.platform, 'MT5');
    assert.match(s.file.sha256, /^[0-9a-f]{64}$/);
    assert.ok(s.file.size > 1000 && s.file.name.endsWith('.ex5'));
    assert.ok(s.tags.includes('Bot EA'));
    assert.ok(s.content_vi.summary && s.content_en.summary && s.content_vi.disclaimer);
  }
  const guide = BOT_EA_SEEDS[0].content_vi.guide;
  assert.match(guide, /EASP0826016666\.ex5/);
  assert.match(guide, /Allow WebRequest/);
  assert.match(guide, /0\.66/);
  assert.doesNotMatch(guide, /\[ Chèn ảnh/, 'picture placeholders of the document are dropped');
  // the owner's bilingual guides of 2026-12-22: both bots have a Vietnamese and an English guide, install steps inside it
  for (const s of BOT_EA_SEEDS) for (const lang of ['content_vi', 'content_en']) {
    assert.ok(s[lang].guide.length > 3000 && s[lang].guide.length < 30000, `${s.slug} ${lang} guide fits the 30000 limit`);
    assert.deepEqual(s[lang].steps, [], 'install steps are part of the guide');
    assert.ok(s[lang].guide.includes('wa.me/84826016666'), 'WhatsApp contact');
    assert.ok(!s[lang].guide.includes('{N}') && !/\[ (Chèn ảnh|Insert image)/.test(s[lang].guide), 'no placeholders left');
  }
  assert.match(BOT_EA_SEEDS[0].content_en.guide, /Allow WebRequest/);
  assert.match(BOT_EA_SEEDS[1].content_vi.guide, /Set SL/);
  assert.match(BOT_EA_SEEDS[1].content_en.guide, /Quick rules to remember/);
});

test('Bot EA items: registered once, guide hidden from the public and non-partners, download for partners', async (context) => {
  const t = await startApp({ google: false });
  context.after(() => t.close());
  const s = BOT_EA_SEEDS[0];
  const rel = `${SEED_DIR}/${s.file.name}`;
  const bytes = Buffer.concat([Buffer.from('EX5\x04', 'latin1'), Buffer.alloc(s.file.size - 4, 5)]);
  const realSha = s.file.sha256;
  s.file.sha256 = sha(bytes);
  try {
    t.app.storage.mem.set(rel, bytes);
    assert.deepEqual(t.app.indicators.seed(), [s.slug]);
    assert.deepEqual(t.app.indicators.seed(), [], 'idempotent');
  } finally { s.file.sha256 = realSha; }

  // public teaser: the item is listed, its guide / steps / FAQ are not there
  const pub = (await t.client().get('/api/public/indicators')).body.data.items.find((i) => i.slug === s.slug);
  assert.ok(pub, 'listed in the public teaser');
  assert.equal(pub.partners_only, true);
  assert.equal(pub.version, '3.62');
  assert.ok(pub.content.vi.about && pub.content.vi.summary);
  for (const lang of ['vi', 'en']) assert.deepEqual([pub.content[lang].guide, pub.content[lang].steps, pub.content[lang].faq], ['', [], []]);
  assert.ok(!JSON.stringify(pub).includes('0.66'), 'no guide text in the public payload');

  // a verified member who is not a partner: locked, no guide, no download
  const plain = await member(t, 'plain@example.com');
  const locked = (await plain.get(USER)).body.data.items.find((i) => i.slug === s.slug);
  assert.equal(locked.locked, true);
  assert.equal(locked.can_download, false);
  assert.equal(locked.content.vi.guide, '');
  assert.equal((await plain.post(`${USER}/${locked.id}/download`, {})).status, 403);

  // the same member once an admin grants the partner perks
  const uid = t.app.db.prepare("SELECT id FROM users WHERE email = 'plain@example.com'").get().id;
  const now = Date.now();
  t.app.db.prepare('INSERT INTO access_grants (user_id, customer, partner, expires_at, note, granted_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)').run(uid, 1, 0, null, 'test', null, now, now);
  const open = (await plain.get(USER)).body.data.items.find((i) => i.slug === s.slug);
  assert.equal(open.locked, false);
  assert.equal(open.can_download, true);
  assert.match(open.content.vi.guide, /Cần chuẩn bị gì/);
  const link = await plain.post(`${USER}/${open.id}/download`, {});
  assert.equal(link.status, 200, link.text);
  assert.equal(link.body.data.name, 'EASP0826016666.ex5');
  const file = await plain.get(link.body.data.url);
  assert.equal(file.status, 200);
  assert.match(file.headers.get('content-disposition'), /EASP0826016666\.ex5/);
  assert.equal(file.headers.get('content-length'), String(bytes.length));
});
