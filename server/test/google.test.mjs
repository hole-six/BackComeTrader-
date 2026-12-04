import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { startApp, signJwt, makeKeys, idTokenClaims, CLIENT_ID, ORIGIN } from './helpers.mjs';

/** Run /api/auth/google, return the Google URL params. */
async function start(c, query = 'next=/app/dashboard') {
  const r = await c.get('/api/auth/google?' + query);
  assert.equal(r.status, 302);
  return { res: r, url: new URL(r.location) };
}

/** Full happy-path helper: start -> mock Google issues a code for these claims -> callback. */
async function signInWithGoogle(t, c, { claims = {}, query, keys, header } = {}) {
  const { url } = await start(c, query);
  const p = url.searchParams;
  const idToken = signJwt(idTokenClaims({ nonce: p.get('nonce'), ...claims }, t.clock.t), keys || t.google.keys, header);
  const code = t.google.issueCode({ challenge: p.get('code_challenge'), idToken });
  return c.get(`/api/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(p.get('state'))}`);
}

describe('Google OAuth (code + PKCE S256 + nonce)', () => {
  let t;
  before(async () => { t = await startApp(); });
  after(async () => { await t.close(); });

  test('start redirects to Google with the right parameters and a sealed short-lived cookie', async () => {
    const c = t.client();
    const { res, url } = await start(c, 'next=/app/wallet&locale=en');
    assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
    const p = url.searchParams;
    assert.equal(p.get('client_id'), CLIENT_ID);
    assert.equal(p.get('redirect_uri'), ORIGIN + '/api/auth/google/callback');
    assert.equal(p.get('response_type'), 'code');
    assert.equal(p.get('scope'), 'openid email profile');
    assert.equal(p.get('prompt'), 'select_account');
    assert.equal(p.get('code_challenge_method'), 'S256');
    assert.match(p.get('code_challenge'), /^[A-Za-z0-9_-]{43}$/);
    assert.ok(p.get('state').length >= 32);
    assert.ok(p.get('nonce').length >= 32);
    assert.equal(p.get('hl'), 'en');
    const ck = res.setCookies.find((s) => s.startsWith('__Host-bct_oauth='));
    assert.ok(ck);
    assert.match(ck, /Max-Age=600/);
    assert.match(ck, /HttpOnly/);
    assert.match(ck, /Secure/);
    assert.match(ck, /SameSite=Lax/);
    // The PKCE verifier is sealed, not readable in the cookie.
    assert.doesNotMatch(Buffer.from(c.jar.get('__Host-bct_oauth'), 'base64url').toString('latin1'), /"v":/);
  });

  test('the source app path /api/auth/google/start also works', async () => {
    const r = await t.client().get('/api/auth/google/start?locale=vi&remember=1');
    assert.equal(r.status, 302);
    assert.match(r.location, /^https:\/\/accounts\.google\.com\//);
  });

  test('callback creates the user + session, sends welcome, redirects to next', async () => {
    const c = t.client();
    const n = (await t.mails()).length;
    const r = await signInWithGoogle(t, c, { query: 'next=' + encodeURIComponent('/app/wallet?tab=history') });
    assert.equal(r.status, 302);
    assert.equal(r.location, '/app/wallet?tab=history');
    assert.ok(c.jar.has('__Host-bct_rt'));
    assert.ok(!c.jar.has('__Host-bct_oauth'), 'oauth cookie cleared');
    const me = await c.get('/api/auth/me');
    assert.equal(me.status, 200);
    const u = me.body.data.user;
    assert.equal(u.email, 'gina@gmail.com');
    assert.equal(u.name, 'Gina Google');
    assert.equal(u.google_linked, true);
    assert.equal(u.has_password, false);
    assert.ok(u.email_verified_at);
    const sent = await t.mails();
    assert.ok(sent.length >= n + 2, 'welcome to the customer + new sign-up mail to the owner (and ADMIN_EMAILS)');
    assert.match(sent.at(-1).subject, /Welcome|Chào mừng/);
    assert.ok(sent.slice(n).some((m) => m.to === 'backcomtrader.vn@gmail.com' && /Khách đăng ký mới/.test(m.subject)));
  });

  test('second sign-in finds the user by sub (no duplicate, no welcome)', async () => {
    const c = t.client();
    const n = (await t.mails()).length;
    const r = await signInWithGoogle(t, c, { claims: { email: 'gina@gmail.com' } });
    assert.equal(r.location, '/app/dashboard');
    const count = t.app.db.prepare("SELECT COUNT(*) AS n FROM users WHERE email = 'gina@gmail.com'").get().n;
    assert.equal(count, 1);
    // New device for an existing user: only a login alert, no welcome.
    const sent = await t.mails();
    assert.equal(sent.length, n + 1);
    assert.match(sent.at(-1).subject, /sign-in|Đăng nhập mới/);
  });

  test('links to an existing account by email; drops an unverified foreign password', async () => {
    const reg = await t.client().post('/api/auth/register', { name: 'Squatter', email: 'owner@gmail.com', password: 'Squat1234' });
    assert.equal(reg.status, 201);
    const c = t.client();
    const r = await signInWithGoogle(t, c, { claims: { sub: '2002', email: 'owner@gmail.com', name: 'Real Owner' } });
    assert.equal(r.status, 302);
    const u = (await c.get('/api/auth/me')).body.data.user;
    assert.equal(u.google_linked, true);
    assert.equal(u.has_password, false);
    assert.equal((await t.client().post('/api/auth/login', { email: 'owner@gmail.com', password: 'Squat1234' })).status, 401);
  });

  test('open redirects are refused: next falls back to /app/dashboard', async () => {
    for (const next of ['//evil.com/x', 'https://evil.com', '/\\evil.com', 'javascript:alert(1)', '/api/auth/logout']) {
      const r = await signInWithGoogle(t, t.client(), { query: 'next=' + encodeURIComponent(next) });
      assert.equal(r.location, '/app/dashboard', next);
    }
  });

  test('state mismatch / missing cookie is rejected', async () => {
    const c = t.client();
    const { url } = await start(c);
    const p = url.searchParams;
    const idToken = signJwt(idTokenClaims({ nonce: p.get('nonce') }, t.clock.t), t.google.keys);
    const code = t.google.issueCode({ challenge: p.get('code_challenge'), idToken });
    const r = await c.get(`/api/auth/google/callback?code=${code}&state=forged`);
    assert.equal(r.location, '/app/login?error=google_state');
    assert.ok(!c.jar.has('__Host-bct_rt'));
    const r2 = await t.client().get(`/api/auth/google/callback?code=${code}&state=${p.get('state')}`);
    assert.equal(r2.location, '/app/login?error=google_state');
  });

  test('expired OAuth cookie (older than 10 min) is rejected', async () => {
    const c = t.client();
    const { url } = await start(c);
    t.advance(11 * 60 * 1000);
    const r = await c.get(`/api/auth/google/callback?code=x&state=${url.searchParams.get('state')}`);
    assert.equal(r.location, '/app/login?error=google_state');
  });

  test('Google error=access_denied maps to a login error', async () => {
    const r = await t.client().get('/api/auth/google/callback?error=access_denied&state=x');
    assert.equal(r.location, '/app/login?error=google_access_denied');
  });

  test('Vietnamese sign-in returns to the installed Vietnamese app on success and cancellation', async () => {
    const c = t.client();
    const result = await signInWithGoogle(t, c, { query: 'locale=vi&remember=0' });
    assert.equal(result.location, '/vi/app/dashboard');
    const { url } = await start(c, 'locale=vi');
    const cancellation = await c.get('/api/auth/google/callback?error=access_denied&state=' + url.searchParams.get('state'));
    assert.equal(cancellation.location, '/vi/app/login?error=google_access_denied');
  });

  test('wrong PKCE verifier fails at the token endpoint', async () => {
    const c = t.client();
    const { url } = await start(c);
    const p = url.searchParams;
    const idToken = signJwt(idTokenClaims({ nonce: p.get('nonce') }, t.clock.t), t.google.keys);
    const code = t.google.issueCode({ challenge: createHash('sha256').update('other').digest('base64url'), idToken });
    const r = await c.get(`/api/auth/google/callback?code=${code}&state=${p.get('state')}`);
    assert.equal(r.location, '/app/login?error=google_failed');
  });

  const rejects = [
    ['bad nonce', { claims: { nonce: 'evil' } }, 'google_failed'],
    ['wrong audience', { claims: { aud: 'someone-else', azp: 'someone-else' } }, 'google_failed'],
    ['wrong issuer', { claims: { iss: 'https://evil.example' } }, 'google_failed'],
    ['expired token', { claims: { exp: Math.floor(Date.UTC(2026, 10, 1) / 1000) } }, 'google_failed'],
    ['unverified email', { claims: { email_verified: false } }, 'google_email_unverified'],
    ['signed by an unknown key', { keys: makeKeys('k1') }, 'google_failed'],
    ['unknown kid', { keys: makeKeys('zz') }, 'google_failed'],
    ['alg none/HS256', { header: { alg: 'HS256' } }, 'google_failed'],
  ];
  for (const [name, opts, code] of rejects) {
    test(`ID token rejected: ${name}`, async () => {
      const c = t.client();
      const r = await signInWithGoogle(t, c, { ...opts, claims: { sub: 'x-' + name, email: `x${Math.random()}@gmail.com`, ...(opts.claims || {}) } });
      assert.equal(r.location, `/app/login?error=${code}`);
      assert.ok(!c.jar.has('__Host-bct_rt'));
    });
  }

  test('admins land on /admin after Google sign-in, except an /admin deep link or a chart callback (owner rule)', async () => {
    const adm = { sub: 'adm-1', email: 'admin@example.com', name: 'Ad Min' };
    const chart = '/vi/tools/chart?sym=XAUUSD&tf=1h';
    let r = await signInWithGoogle(t, t.client(), { claims: adm, query: 'next=' + encodeURIComponent(chart) });
    assert.equal(r.location, chart, 'chart callback kept for admins');
    r = await signInWithGoogle(t, t.client(), { claims: adm, query: 'next=' + encodeURIComponent('/en/tools/chart') + '&locale=en' });
    assert.equal(r.location, '/en/tools/chart');
    r = await signInWithGoogle(t, t.client(), { claims: adm, query: 'next=' + encodeURIComponent('/admin/users?q=1') });
    assert.equal(r.location, '/admin/users?q=1');
    r = await signInWithGoogle(t, t.client(), { claims: adm, query: 'next=/app/dashboard' });
    assert.equal(r.location, '/admin', 'any other callback: admin panel');
    r = await signInWithGoogle(t, t.client(), { claims: adm, query: 'next=' + encodeURIComponent('/vi/tools/charts-fake') });
    assert.equal(r.location, '/admin', 'only the chart path itself is an exception');
    r = await signInWithGoogle(t, t.client(), { claims: { sub: 'u-chart', email: 'chartuser@gmail.com' }, query: 'next=' + encodeURIComponent(chart) });
    assert.equal(r.location, chart, 'users go to the chart too');
  });

  test('JWKS is cached between sign-ins', async () => {
    const before = t.google.stats.jwks;
    await signInWithGoogle(t, t.client());
    await signInWithGoogle(t, t.client());
    assert.ok(t.google.stats.jwks - before <= 1);
  });
});
