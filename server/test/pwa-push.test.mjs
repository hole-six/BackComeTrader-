import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes, randomUUID } from 'node:crypto';
import { decrypt } from '../lib/webpush.mjs';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';

const HOUR = 3600000;
async function member(t, email) {
  const c = t.client();
  await c.post('/api/auth/register', { name: 'Push Tester', email, password: 'Secret123' });
  const link = linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=');
  await c.get(link.replace(ORIGIN, ''));
  assert.equal((await c.post('/api/auth/login', { email, password: 'Secret123', remember: true })).status, 200);
  return c;
}

test('installed-device push separates subscriptions, schedules pushes and retries without duplicate acceptance', async () => {
  const t = await startApp({ google: false });
  try {
    const user = await member(t, 'push-test@example.com');
    const admin = await member(t, 'admin@example.com');
    const push = t.app.pwaPush;
    const ua = createECDH('prime256v1');
    ua.generateKeys();
    const auth = randomBytes(16).toString('base64url');
    const endpoint = 'https://web.push.apple.com/pwa-test';
    const device = randomUUID();
    const subscription = { endpoint, keys: { auth, p256dh: ua.getPublicKey().toString('base64url') } };
    const prefs = { signals: ['btc'], chart: true, gold: true, account: true, announcement: true, partner: false };
    const input = { device, subscription, prefs, lang: 'en' };
    const sent = [];
    let status = 201;
    let transportError;
    push.app.fetchImpl = async (url, opts) => {
      try {
        assert.equal(url, endpoint);
        assert.equal(opts.redirect, 'error');
        assert.match(opts.headers.Authorization, /^vapid t=/);
        if (status === 201) sent.push(JSON.parse(decrypt(opts.body, { uaPrivate: ua.getPrivateKey().toString('base64url'), auth })));
        return new Response(null, { status });
      } catch (error) { transportError = error; throw error; }
    };
    assert.equal((await t.client().get('/api/user/push')).status, 401);
    assert.equal((await user.req('PUT', '/api/user/push', { json: { ...input, subscription: { ...subscription, endpoint: 'https://example.com/api' } } })).status, 422);
    assert.equal((await user.req('PUT', '/api/user/push', { json: input })).status, 200);
    assert.equal((await user.get('/api/hub/push/prefs')).body.data.devices.length, 0);
    assert.equal((await user.get('/api/user/push?device=' + device)).body.data.enabled, true);
    const testResult = await user.post('/api/user/push/test', { device });
    assert.ifError(transportError);
    assert.equal(testResult.body.data.sent, 1);
    assert.equal(sent.pop().kind, 'bct-app');

    t.advance(10 * 60_000);
    const now = t.app.now();
    const signal = { t: now - 6 * 60_000, s: 1, p: 91230 };
    const bundle = { u: now, engine: 'bct-pivot-v2', coins: { btc: { g: [signal] }, eth: { g: [signal] } } };
    const digest = { at: Math.floor(now / 1000), day: '2026-12-01', slot: 'am', vi: '• Giá vàng SJC', en: '• SJC gold prices' };
    const notice = { title: 'Service information', body: 'Read the **update**', audience: 'all', starts_at: now, ends_at: now + 3 * 24 * HOUR, push_mode: 'daily' };
    const r = await admin.post('/api/admin/announcements', notice);
    assert.equal(r.status, 201);
    const noticeId = r.body.data.id;
    assert.equal((await admin.post('/api/admin/announcements', { ...notice, audience: 'visitors' })).status, 422);
    assert.equal((await admin.post('/api/admin/announcements', { ...notice, push_mode: 'once', push_topic: 'partner' })).status, 201);
    assert.equal((await user.get('/api/user/push/notice/' + noticeId)).body.data.title, notice.title);

    assert.equal(push.importSignal(bundle, now), 1);
    assert.equal(push.importSignal(bundle, now), 0);
    assert.equal(push.importGold(digest, now), 1);
    assert.equal(push.importGold(digest, now), 0);
    assert.equal(push.importAnnouncements(now), 1);
    assert.equal(push.importAnnouncements(now), 0);
    status = 503;
    assert.equal(await push.flush(), 0);
    assert.equal(push.stats(noticeId).queued, 1);
    status = 201;
    t.advance(2 * 60_000);
    assert.equal(await push.flush(), 3);
    assert.deepEqual(sent.map(x => x.url).sort(), ['/app/notifications?notice=' + noticeId, '/en/gold-price', '/en/tools/chart?tab=signal&sig=btc']);
    assert.equal(push.stats(noticeId).sent, 1);
    assert.equal(await push.flush(), 0);

    t.advance(24 * HOUR);
    const next = t.app.now();
    assert.equal(push.importAnnouncements(next), 1);
    assert.equal(push.importGold(digest, next), 0);
    assert.equal(push.importSignal(bundle, next), 0);
    const dbUser = t.app.users.byEmail('push-test@example.com');
    t.app.notifier.inApp(dbUser, 'withdraw_pending', 'Private amount: 150 USDT');
    assert.equal(await push.flush(), 2);
    assert.ok(sent.at(-1).body.includes('Open the app'));
    assert.ok(!JSON.stringify(sent).includes('150 USDT'));

    t.advance(24 * HOUR);
    assert.equal(push.importAnnouncements(t.app.now()), 1);
    assert.equal((await admin.req('PATCH', '/api/admin/announcements/' + noticeId + '/active', { json: { active: false } })).status, 200);
    assert.equal(await push.flush(), 0);
    assert.equal((await user.get('/api/user/push/notice/' + noticeId)).status, 404);
    assert.equal((await user.post('/api/auth/logout', {})).status, 200);
    t.app.notifier.inApp(dbUser, 'ticket_reply', 'private text');
    assert.equal(await push.flush(), 0);
  } finally { await t.close(); }
});
