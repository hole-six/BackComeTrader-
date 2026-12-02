import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { RateLimiter } from '../lib/ratelimit.mjs';
import { safeNext, parseCookies, checkOrigin, clientIp } from '../lib/http.mjs';
import { hashPassword, verifyPassword, sign, unsign, seal, unseal, deriveKey } from '../lib/crypto.mjs';
import { parseEnv, quoteEnv, buildConfig } from '../lib/config.mjs';

const DAY = 24 * 3600 * 1000;
const PW = 'Secret123';

async function verifiedUser(t, email) {
  await t.client().post('/api/auth/register', { name: 'S User', email, password: PW });
  const link = linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=');
  await t.client().get(link.replace(ORIGIN, ''));
}

describe('sessions', () => {
  let t;
  before(async () => {
    t = await startApp({ google: false });
    await verifiedUser(t, 's@example.com');
  });
  after(async () => { await t.close(); });

  test('session id is opaque, signed and stored only as a hash', async () => {
    const c = t.client();
    await c.post('/api/auth/login', { email: 's@example.com', password: PW });
    const raw = c.jar.get('__Host-bct_sid');
    const [id, sig] = raw.split('.');
    assert.ok(id.length >= 40 && sig.length >= 40);
    const row = t.app.db.prepare('SELECT * FROM sessions ORDER BY created_at DESC LIMIT 1').get();
    assert.notEqual(row.id_hash, id);
    assert.equal(row.id_hash.length, 64);
  });

  test('tampered or unsigned cookies are ignored', async () => {
    const c = t.client();
    await c.post('/api/auth/login', { email: 's@example.com', password: PW });
    const raw = c.jar.get('__Host-bct_sid');
    c.jar.set('__Host-bct_sid', raw.slice(0, -2) + (raw.endsWith('AA') ? 'BB' : 'AA'));
    assert.equal((await c.get('/api/auth/me')).status, 401);
    c.jar.set('__Host-bct_sid', raw.split('.')[0]);
    assert.equal((await c.get('/api/auth/me')).status, 401);
  });

  test('30-day sliding expiry: activity keeps it alive, idleness ends it', async () => {
    const c = t.client();
    await c.post('/api/auth/login', { email: 's@example.com', password: PW });
    for (let i = 0; i < 3; i++) {
      t.advance(20 * DAY);
      const me = await c.get('/api/auth/me');
      assert.equal(me.status, 200, `day ${(i + 1) * 20}`);
      const refreshed = me.setCookies.find((s) => s.startsWith('__Host-bct_sid='));
      assert.ok(refreshed, 'cookie re-issued with a fresh Max-Age');
      assert.match(refreshed, /Max-Age=2592000/);
    }
    t.advance(31 * DAY);
    assert.equal((await c.get('/api/auth/me')).status, 401);
  });

  test('login rotates the session id (no fixation)', async () => {
    const c = t.client();
    await c.post('/api/auth/login', { email: 's@example.com', password: PW });
    const first = c.jar.get('__Host-bct_sid');
    await c.post('/api/auth/login', { email: 's@example.com', password: PW });
    const second = c.jar.get('__Host-bct_sid');
    assert.notEqual(first, second);
    const stale = t.client();
    stale.jar.set('__Host-bct_sid', first);
    assert.equal((await stale.get('/api/auth/me')).status, 401);
  });

  test('logout deletes the server-side session', async () => {
    const c = t.client();
    await c.post('/api/auth/login', { email: 's@example.com', password: PW });
    const raw = c.jar.get('__Host-bct_sid');
    await c.post('/api/auth/logout', {});
    const replay = t.client();
    replay.jar.set('__Host-bct_sid', raw);
    assert.equal((await replay.get('/api/auth/me')).status, 401);
  });
});

describe('rate limits', () => {
  let t;
  before(async () => {
    t = await startApp({ google: false });
    await verifiedUser(t, 'r@example.com');
  });
  after(async () => { await t.close(); });

  test('login: 10 attempts per IP+email per 15 min, then 429 with Retry-After', async () => {
    const c = t.client();
    for (let i = 0; i < 10; i++) {
      const r = await c.post('/api/auth/login', { email: 'r@example.com', password: 'Wrong1234' });
      assert.equal(r.status, 401, `attempt ${i + 1}`);
    }
    const blocked = await c.post('/api/auth/login', { email: 'r@example.com', password: PW });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.message, 'too_many_requests');
    assert.ok(Number(blocked.headers.get('retry-after')) > 0);
    // Other e-mail from the same IP is still allowed; another IP for the same e-mail too.
    assert.equal((await c.post('/api/auth/login', { email: 'x@example.com', password: 'Wrong1234' })).status, 401);
    assert.equal((await c.post('/api/auth/login', { email: 'r@example.com', password: PW }, { headers: { 'X-Real-IP': '198.51.100.7' } })).status, 200);
    t.advance(15 * 60 * 1000 + 1);
    assert.equal((await c.post('/api/auth/login', { email: 'r@example.com', password: PW })).status, 200);
  });

  test('RateLimiter unit: fixed window', () => {
    let now = 0;
    const rl = new RateLimiter({ now: () => now });
    assert.equal(rl.hit('k', 2, 1000).allowed, true);
    assert.equal(rl.hit('k', 2, 1000).allowed, true);
    const third = rl.hit('k', 2, 1000);
    assert.equal(third.allowed, false);
    assert.equal(third.retryAfter, 1);
    now = 1001;
    assert.equal(rl.hit('k', 2, 1000).allowed, true);
    rl.close();
  });
});

describe('helpers', () => {
  test('safeNext only allows same-origin paths', () => {
    const o = 'https://trade.wavestore.id.vn';
    assert.equal(safeNext('/app/dashboard?x=1#h', o), '/app/dashboard?x=1#h');
    for (const bad of ['//evil.com', 'https://evil.com/', '/\\evil', '', null, 'app', '/api/auth/me', '/\u0000x']) {
      assert.equal(safeNext(bad, o), '/app/dashboard', String(bad));
    }
  });

  test('checkOrigin / clientIp / parseCookies', () => {
    const o = 'https://trade.wavestore.id.vn';
    assert.equal(checkOrigin({ headers: { origin: o } }, o), true);
    assert.equal(checkOrigin({ headers: { origin: 'https://trade.wavestore.id.vn.evil.com' } }, o), false);
    assert.equal(checkOrigin({ headers: { referer: o + '/vi' } }, o), true);
    assert.equal(checkOrigin({ headers: {} }, o), false);
    assert.equal(clientIp({ socket: { remoteAddress: '127.0.0.1' }, headers: { 'x-real-ip': '1.2.3.4' } }), '1.2.3.4');
    assert.equal(clientIp({ socket: { remoteAddress: '9.9.9.9' }, headers: { 'x-real-ip': '1.2.3.4' } }), '9.9.9.9', 'spoofed header ignored');
    assert.deepEqual(parseCookies('a=1; b=x%20y; a=2'), { a: '1', b: 'x y' });
  });

  test('scrypt hash / verify; signing; sealing', async () => {
    const h = await hashPassword('Secret123');
    assert.match(h, /^scrypt\$32768\$8\$1\$/);
    assert.equal(await verifyPassword('Secret123', h), true);
    assert.equal(await verifyPassword('Secret124', h), false);
    assert.equal(await verifyPassword('x', 'garbage'), false);
    const k = deriveKey('s'.repeat(40), 'test');
    assert.equal(unsign(k, sign(k, 'abc')), 'abc');
    assert.equal(unsign(k, sign(k, 'abc') + 'x'), null);
    const sealed = seal(k, { a: 1 });
    assert.deepEqual(unseal(k, sealed), { a: 1 });
    assert.equal(unseal(deriveKey('t'.repeat(40), 'test'), sealed), null);
  });

  test('env parser round-trips values and builds config', () => {
    const vals = { A: 'plain', B: 'BackCom Trader', C: 'quo"te\\x', D: 'abcd efgh ijkl mnop' };
    const text = Object.entries(vals).map(([k, v]) => `${k}=${quoteEnv(v)}`).join('\n') + '\n# comment\nexport E=1 # trailing\n';
    const parsed = parseEnv(text);
    assert.deepEqual(parsed, { ...vals, E: '1' });
    const cfg = buildConfig({ APP_ORIGIN: 'https://trade.wavestore.id.vn/', SMTP_USER: 'x@gmail.com', SMTP_APP_PASSWORD: 'abcd efgh ijkl mnop', ADMIN_EMAILS: 'A@x.com, b@y.com' });
    assert.equal(cfg.appOrigin, 'https://trade.wavestore.id.vn');
    assert.equal(cfg.google.redirectUri, 'https://trade.wavestore.id.vn/api/auth/google/callback');
    assert.equal(cfg.smtp.pass, 'abcdefghijklmnop');
    assert.equal(cfg.smtp.secure, true);
    assert.equal(cfg.smtp.configured, true);
    assert.equal(cfg.google.configured, false);
    assert.deepEqual(cfg.adminEmails, ['a@x.com', 'b@y.com']);
  });
});
