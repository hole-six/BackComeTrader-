import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';
import { RateLimiter } from '../lib/ratelimit.mjs';
import { safeNext, parseCookies, checkOrigin, clientIp } from '../lib/http.mjs';
import { hashPassword, verifyPassword, sign, unsign, seal, unseal, deriveKey, randomId, sha256 } from '../lib/crypto.mjs';
import { parseEnv, quoteEnv, buildConfig } from '../lib/config.mjs';

const DAY = 24 * 3600 * 1000;
const PW = 'Secret123';

async function verifiedUser(t, email) {
  await t.client().post('/api/auth/register', { name: 'S User', email, password: PW });
  const link = linkFrom((await t.mails()).at(-1), '/api/auth/verify?token=');
  await t.client().get(link.replace(ORIGIN, ''));
}

const AT = '__Host-bct_at';
const RT = '__Host-bct_rt';
const SID = '__Host-bct_sid';
const MIN = 60 * 1000;

describe('sessions: access + refresh tokens', () => {
  let t;
  before(async () => {
    t = await startApp({ google: false });
    await verifiedUser(t, 's@example.com');
  });
  after(async () => { await t.close(); });
  const login = async (body = {}) => {
    const c = t.client();
    const r = await c.post('/api/auth/login', { email: 's@example.com', password: PW, ...body });
    assert.equal(r.status, 200);
    return { c, r };
  };

  test('login issues a short signed access cookie and an opaque refresh cookie stored only as a hash', async () => {
    const { c, r } = await login();
    const at = r.setCookies.find((s) => s.startsWith(AT + '='));
    const rt = r.setCookies.find((s) => s.startsWith(RT + '='));
    assert.ok(at && rt);
    for (const s of [at, rt]) { assert.match(s, /HttpOnly/); assert.match(s, /Secure/); assert.match(s, /SameSite=Lax/); assert.match(s, /Path=\//); }
    assert.match(at, /Max-Age=900\b/);
    assert.match(rt, /Max-Age=31536000\b/);
    assert.ok(!r.setCookies.some((s) => s.startsWith(SID + '=')), 'no v1 session cookie any more');
    const [fid, secret] = c.jar.get(RT).split('.');
    assert.ok(fid.length >= 20 && secret.length >= 40);
    const row = t.app.db.prepare('SELECT * FROM auth_families WHERE id = ?').get(fid);
    assert.ok(row);
    assert.equal(row.token_hash.length, 64);
    assert.ok(!JSON.stringify(row).includes(secret), 'the secret is never stored');
    assert.equal(row.persistent, 1);
  });

  test('the access token is verified without the DB (HMAC + expiry)', async () => {
    const { c } = await login();
    const fid = c.jar.get(RT).split('.')[0];
    // the family row vanishing would break a DB-backed check; an access-only request must still pass
    const row = t.app.db.prepare('SELECT * FROM auth_families WHERE id = ?').get(fid);
    t.app.db.prepare('DELETE FROM auth_families WHERE id = ?').run(fid);
    const at = t.client();
    at.jar.set(AT, c.jar.get(AT));
    assert.equal((await at.get('/api/auth/check')).status, 204);
    assert.equal((await at.get('/api/auth/me')).status, 200);
    t.app.db.prepare(`INSERT INTO auth_families (id, user_id, token_hash, prev_hash, rotated_at, created_at, last_used_at, expires_at, persistent)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(row.id, row.user_id, row.token_hash, row.prev_hash, row.rotated_at, row.created_at, row.last_used_at, row.expires_at, row.persistent);
  });

  test('tampered or unsigned cookies are ignored', async () => {
    const { c } = await login();
    for (const name of [AT, RT]) {
      const raw = c.jar.get(name);
      const x = t.client();
      x.jar.set(name, raw.slice(0, -2) + (raw.endsWith('AA') ? 'BB' : 'AA'));
      assert.equal((await x.get('/api/auth/me')).status, 401, name);
      const y = t.client();
      y.jar.set(name, raw.slice(0, raw.lastIndexOf('.')));
      assert.equal((await y.get('/api/auth/me')).status, 401, name);
    }
  });

  test('expired access + valid refresh: refreshed transparently on any request, refresh token rotated', async () => {
    const { c } = await login();
    const rt1 = c.jar.get(RT);
    t.advance(16 * MIN);
    const at = t.client(); at.jar.set(AT, c.jar.get(AT));
    assert.equal((await at.get('/api/auth/me')).status, 401, 'access token alone has expired');
    const me = await c.get('/api/auth/me');
    assert.equal(me.status, 200);
    assert.ok(me.setCookies.some((s) => s.startsWith(AT + '=')), 'new access cookie');
    assert.ok(me.setCookies.some((s) => s.startsWith(RT + '=')), 'new refresh cookie');
    assert.notEqual(c.jar.get(RT), rt1);
    assert.equal(c.jar.get(RT).split('.')[0], rt1.split('.')[0], 'same family');
    const next = await c.get('/api/auth/me');
    assert.equal(next.status, 200);
    assert.equal(next.setCookies.length, 0, 'fresh access token: no DB, no new cookies');
  });

  test('POST /api/auth/refresh rotates; 401 without a valid refresh token', async () => {
    const { c } = await login();
    const rt1 = c.jar.get(RT);
    const r = await c.post('/api/auth/refresh', {});
    assert.equal(r.status, 200);
    assert.equal(r.body.data.user.email, 's@example.com');
    assert.notEqual(c.jar.get(RT), rt1);
    assert.equal((await t.client().post('/api/auth/refresh', {})).status, 401);
    assert.equal((await c.post('/api/auth/refresh', {}, { origin: false, headers: { Origin: 'https://evil.example' } })).status, 403, 'CSRF origin check');
  });

  test('reuse of a rotated refresh token revokes the whole family (theft detection)', async () => {
    const { c } = await login();
    const stolen = c.jar.get(RT);
    t.advance(16 * MIN);
    assert.equal((await c.get('/api/auth/me')).status, 200); // legit client rotates
    const good = c.jar.get(RT);
    t.advance(60 * 1000); // past the parallel-request grace window
    const thief = t.client(); thief.jar.set(RT, stolen);
    assert.equal((await thief.post('/api/auth/refresh', {})).status, 401);
    const fid = stolen.split('.')[0];
    const row = t.app.db.prepare('SELECT * FROM auth_families WHERE id = ?').get(fid);
    assert.ok(row.revoked_at);
    assert.equal(row.revoke_reason, 'reuse');
    // the legitimate holder is signed out too: refresh token and the still-unexpired access token are dead
    const legit = t.client(); legit.jar.set(RT, good);
    assert.equal((await legit.post('/api/auth/refresh', {})).status, 401);
    assert.equal((await c.get('/api/auth/me')).status, 401);
  });

  test('parallel requests racing one refresh: the previous token works inside the grace window only', async () => {
    const { c } = await login();
    const old = c.jar.get(RT);
    t.advance(16 * MIN);
    assert.equal((await c.get('/api/auth/me')).status, 200);
    const racer = t.client(); racer.jar.set(RT, old);
    const r = await racer.get('/api/auth/me');
    assert.equal(r.status, 200, 'second tab within 30 s');
    assert.ok(!r.setCookies.some((s) => s.startsWith(RT + '=')), 'grace answer gets an access token only');
    assert.equal((await c.get('/api/auth/me')).status, 200, 'family still alive');
  });

  test('365-day sliding refresh: coming back keeps the user signed in, a year of absence ends it', async () => {
    const { c } = await login();
    for (let i = 0; i < 3; i++) {
      t.advance(300 * DAY);
      const me = await c.get('/api/auth/me');
      assert.equal(me.status, 200, `visit ${i + 1}`);
      assert.match(me.setCookies.find((s) => s.startsWith(RT + '=')), /Max-Age=31536000/);
    }
    t.advance(366 * DAY);
    assert.equal((await c.get('/api/auth/me')).status, 401);
  });

  test('"remember me" off: browser-session cookies, 1-day sliding server-side', async () => {
    const { c, r } = await login({ remember: false });
    for (const name of [AT, RT]) assert.doesNotMatch(r.setCookies.find((s) => s.startsWith(name + '=')), /Max-Age/);
    t.advance(20 * 3600 * 1000);
    assert.equal((await c.get('/api/auth/me')).status, 200);
    t.advance(25 * 3600 * 1000);
    assert.equal((await c.get('/api/auth/me')).status, 401);
  });

  test('login rotates the family (no fixation)', async () => {
    const { c } = await login();
    const first = c.jar.get(RT);
    const firstAt = c.jar.get(AT);
    await c.post('/api/auth/login', { email: 's@example.com', password: PW });
    assert.notEqual(c.jar.get(RT).split('.')[0], first.split('.')[0]);
    const stale = t.client(); stale.jar.set(RT, first);
    assert.equal((await stale.post('/api/auth/refresh', {})).status, 401);
    const staleAt = t.client(); staleAt.jar.set(AT, firstAt);
    assert.equal((await staleAt.get('/api/auth/me')).status, 401);
  });

  test('logout revokes the family: access and refresh tokens both stop working', async () => {
    const { c } = await login();
    const at = c.jar.get(AT); const rt = c.jar.get(RT);
    const out = await c.post('/api/auth/logout', {});
    assert.equal(out.status, 200);
    assert.ok(out.setCookies.some((s) => s.startsWith(AT + '=') && /Max-Age=0/.test(s)));
    assert.ok(out.setCookies.some((s) => s.startsWith(RT + '=') && /Max-Age=0/.test(s)));
    assert.ok(!c.jar.has(AT) && !c.jar.has(RT));
    const a = t.client(); a.jar.set(AT, at);
    assert.equal((await a.get('/api/auth/me')).status, 401);
    assert.equal((await a.get('/api/auth/check')).status, 401);
    const b = t.client(); b.jar.set(RT, rt);
    assert.equal((await b.post('/api/auth/refresh', {})).status, 401);
  });

  test('changing the password revokes every family; this device gets a new one', async () => {
    const other = (await login()).c;
    const { c } = await login();
    const before = c.jar.get(RT).split('.')[0];
    const r = await c.req('PUT', '/api/user/password', { json: { password: PW, new_password: 'Newpass123', new_password_confirmation: 'Newpass123' } });
    assert.equal(r.status, 200);
    assert.equal((await other.get('/api/auth/me')).status, 401, 'other device signed out at once');
    assert.equal((await other.post('/api/auth/refresh', {})).status, 401);
    assert.equal((await c.get('/api/auth/me')).status, 200, 'this device stays signed in');
    assert.notEqual(c.jar.get(RT).split('.')[0], before);
    const live = t.app.db.prepare('SELECT COUNT(*) AS n FROM auth_families WHERE user_id = (SELECT id FROM users WHERE email = ?) AND revoked_at IS NULL').get('s@example.com').n;
    assert.equal(live, 1);
    await c.req('PUT', '/api/user/password', { json: { password: 'Newpass123', new_password: PW, new_password_confirmation: PW } });
  });

  test('GET /api/auth/check: 204 signed in (also on an expired access token with a valid refresh), 401 otherwise', async () => {
    const anon = await t.client().get('/api/auth/check');
    assert.equal(anon.status, 401);
    assert.equal(anon.text, '');
    const { c } = await login();
    const ok = await c.get('/api/auth/check');
    assert.equal(ok.status, 204);
    assert.equal(ok.text, '');
    t.advance(16 * MIN);
    const rt = c.jar.get(RT);
    const r = await c.get('/api/auth/check');
    assert.equal(r.status, 204);
    assert.equal(r.setCookies.length, 0, 'never rotates (nginx subrequests cannot pass cookies on)');
    assert.equal(c.jar.get(RT), rt);
  });

  test('GET /api/auth/gate: 302 to the login page of the language with the chart URL + query as callbackUrl', async () => {
    const c = t.client();
    const vi = await c.get('/api/auth/gate', { headers: { 'X-Original-URI': '/vi/tools/chart?sym=XAUUSD&tf=1h' } });
    assert.equal(vi.status, 302);
    assert.equal(vi.location, '/vi/app/login?callbackUrl=' + encodeURIComponent('/vi/tools/chart?sym=XAUUSD&tf=1h'));
    const en = await c.get('/api/auth/gate', { headers: { 'X-Original-URI': '/en/tools/chart/' } });
    assert.equal(en.location, '/app/login?callbackUrl=' + encodeURIComponent('/en/tools/chart'));
    const idx = await c.get('/api/auth/gate', { headers: { 'X-Original-URI': '/vi/tools/chart/index.html?tab=news' } });
    assert.equal(idx.location, '/vi/app/login?callbackUrl=' + encodeURIComponent('/vi/tools/chart?tab=news'));
    const evil = await c.get('/api/auth/gate', { headers: { 'X-Original-URI': '//evil.example/x' } });
    assert.equal(evil.location, '/vi/app/login?callbackUrl=' + encodeURIComponent('/vi/tools/chart'));
  });

  test('devices: list active families, sign out one device, sign out all others', async () => {
    const p = t.client();
    await p.req('POST', '/api/auth/login', { json: { email: 's@example.com', password: PW }, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1' });
    const { c } = await login();
    const list = await c.get('/api/auth/sessions');
    assert.equal(list.status, 200);
    const rows = list.body.data.sessions;
    assert.ok(rows.length >= 2);
    assert.equal(rows[0].current, true);
    assert.equal(rows.filter((r) => r.current).length, 1);
    for (const k of ['id', 'device', 'user_agent', 'ip', 'country', 'created_at', 'last_used_at', 'expires_at', 'persistent']) assert.ok(k in rows[0], k);
    const phoneFid = p.jar.get(RT).split('.')[0];
    assert.ok(rows.some((r) => r.id === phoneFid));
    const del = await c.req('DELETE', `/api/auth/sessions/${phoneFid}`);
    assert.equal(del.status, 200);
    assert.equal(del.body.data.current, false);
    assert.equal((await p.get('/api/auth/me')).status, 401, 'that device is signed out at once');
    assert.equal((await c.req('DELETE', `/api/auth/sessions/${phoneFid}`)).status, 404);
    // another user's family is not visible or revocable
    await verifiedUser(t, 's2@example.com');
    const o = t.client(); await o.post('/api/auth/login', { email: 's2@example.com', password: PW });
    assert.equal((await c.req('DELETE', `/api/auth/sessions/${o.jar.get(RT).split('.')[0]}`)).status, 404);
    // sign out all others
    const extra = (await login()).c;
    const all = await c.post('/api/auth/sessions/revoke-all', { include_current: false });
    assert.equal(all.status, 200);
    assert.ok(all.body.data.revoked >= 1);
    assert.equal((await extra.get('/api/auth/me')).status, 401);
    assert.equal((await c.get('/api/auth/me')).status, 200);
    assert.equal((await c.get('/api/auth/sessions')).body.data.sessions.length, 1);
    const me = await c.post('/api/auth/sessions/revoke-all', { include_current: true });
    assert.equal(me.body.data.current, true);
    assert.equal((await c.get('/api/auth/me')).status, 401);
    assert.equal((await t.client().get('/api/auth/sessions')).status, 401);
  });

  test('a v1 session cookie keeps working and is migrated to a token family on next use', async () => {
    const user = t.app.users.byEmail('s@example.com');
    const id = randomId(32);
    const now = t.clock.t;
    t.app.db.prepare('INSERT INTO sessions (id_hash, user_id, created_at, expires_at, touched_at, persistent, ip, user_agent) VALUES (?,?,?,?,?,?,?,?)')
      .run(sha256(id), user.id, now, now + 30 * DAY, now, 1, '203.0.113.5', 'old');
    const c = t.client();
    c.jar.set(SID, sign(t.app.keys.session, id));
    assert.equal((await c.get('/api/auth/check')).status, 204, 'nginx gate accepts a v1 session (read-only)');
    const me = await c.get('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.data.user.email, 's@example.com');
    assert.ok(c.jar.has(AT) && c.jar.has(RT), 'new cookies issued');
    assert.ok(!c.jar.has(SID), 'v1 cookie cleared');
    assert.equal(t.app.db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE id_hash = ?').get(sha256(id)).n, 0);
    t.advance(16 * MIN);
    assert.equal((await c.get('/api/auth/me')).status, 200, 'and it now refreshes like any family');
    const replay = t.client(); replay.jar.set(SID, sign(t.app.keys.session, id));
    assert.equal((await replay.get('/api/auth/me')).status, 401, 'the v1 id is single-use');
  });

  test('ACCESS_TOKEN_TTL_S shortens the access token (local tests only)', async () => {
    const s = await startApp({ google: false, env: { ACCESS_TOKEN_TTL_S: '30' } });
    try {
      await verifiedUser(s, 'ttl@example.com');
      const c = s.client();
      const r = await c.post('/api/auth/login', { email: 'ttl@example.com', password: PW });
      assert.match(r.setCookies.find((x) => x.startsWith(AT + '=')), /Max-Age=30\b/);
      s.advance(31 * 1000);
      const me = await c.get('/api/auth/me');
      assert.equal(me.status, 200);
      assert.ok(me.setCookies.some((x) => x.startsWith(RT + '=')), 'refreshed after 30 s');
    } finally { await s.close(); }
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
    const o = 'https://backcomtrader.vn';
    assert.equal(safeNext('/app/dashboard?x=1#h', o), '/app/dashboard?x=1#h');
    for (const bad of ['//evil.com', 'https://evil.com/', '/\\evil', '', null, 'app', '/api/auth/me', '/\u0000x']) {
      assert.equal(safeNext(bad, o), '/app/dashboard', String(bad));
    }
  });

  test('checkOrigin / clientIp / parseCookies', () => {
    const o = 'https://backcomtrader.vn';
    assert.equal(checkOrigin({ headers: { origin: o } }, o), true);
    assert.equal(checkOrigin({ headers: { origin: 'https://backcomtrader.vn.evil.com' } }, o), false);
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
    const cfg = buildConfig({ APP_ORIGIN: 'https://backcomtrader.vn/', SMTP_USER: 'x@gmail.com', SMTP_APP_PASSWORD: 'abcd efgh ijkl mnop', ADMIN_EMAILS: 'A@x.com, b@y.com' });
    assert.equal(cfg.appOrigin, 'https://backcomtrader.vn');
    assert.equal(cfg.google.redirectUri, 'https://backcomtrader.vn/api/auth/google/callback');
    assert.equal(cfg.smtp.pass, 'abcdefghijklmnop');
    assert.equal(cfg.smtp.secure, true);
    assert.equal(cfg.smtp.configured, true);
    assert.equal(cfg.google.configured, false);
    assert.deepEqual(cfg.adminEmails, ['a@x.com', 'b@y.com']);
  });
});
