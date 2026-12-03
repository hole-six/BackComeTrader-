import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, linkFrom, ORIGIN } from './helpers.mjs';

const PW = 'Secret123';

async function registerAndVerify(t, client, email = 'ann@example.com', name = 'Ann Tran') {
  const r = await client.post('/api/auth/register', { name, email, password: PW, locale: 'en' });
  assert.equal(r.status, 201);
  const mails = await t.mails();
  const mail = mails.findLast((m) => m.to === email);
  const link = linkFrom(mail, '/api/auth/verify?token=');
  assert.ok(link, 'verification link in mail');
  const v = await client.get(link.replace(ORIGIN, ''));
  assert.equal(v.status, 302);
  return { link, verifyRes: v };
}

describe('email/password auth', () => {
  let t;
  before(async () => { t = await startApp({ google: false }); });
  after(async () => { await t.close(); });

  test('register validates input with field error codes', async () => {
    const c = t.client();
    const r = await c.post('/api/auth/register', { name: 'see www.x.com', email: 'bad@', password: 'short', password_confirmation: 'nope' });
    assert.equal(r.status, 422);
    assert.equal(r.body.success, false);
    assert.equal(r.body.message, 'validation_failed');
    assert.deepEqual(r.body.errors.name, ['invalid']);
    assert.deepEqual(r.body.errors.email, ['invalid']);
    assert.deepEqual(r.body.errors.password, ['min', 'uppercase', 'number']);
    assert.deepEqual(r.body.errors.password_confirmation, ['mismatch']);
    const empty = await c.post('/api/auth/register', {});
    assert.deepEqual(empty.body.errors.email, ['required']);
  });

  test('register -> verify -> welcome -> login -> me -> logout', async () => {
    const c = t.client();
    const before = (await t.mails()).length;
    const r = await c.post('/api/auth/register', { first_name: 'Ann', last_name: 'Tran', email: 'Ann@Example.com', password: PW, password_confirmation: PW, locale: 'vi' });
    assert.equal(r.status, 201);
    assert.deepEqual(r.body, { success: true, message: 'verification_sent', data: { email: 'ann@example.com' } });

    const mails = await t.mails();
    const verifyMail = mails.slice(before).find((m) => m.to === 'ann@example.com');
    assert.equal(verifyMail.to, 'ann@example.com');
    assert.match(verifyMail.subject, /Xác minh email/);
    assert.match(verifyMail.from, /"BackComTrader"/);

    // Not verified yet: login refused with a dedicated code.
    const early = await c.post('/api/auth/login', { email: 'ann@example.com', password: PW });
    assert.equal(early.status, 403);
    assert.equal(early.body.message, 'email_not_verified');

    const link = linkFrom(verifyMail, '/api/auth/verify?token=');
    const v = await c.get(link.replace(ORIGIN, ''));
    assert.equal(v.status, 302);
    assert.equal(v.location, '/vi/app/login?verified=1', 'a VI user lands on the VI app');
    const welcome = (await t.mails()).at(-1);
    assert.match(welcome.subject, /Chào mừng/);

    // Second click (mail scanners pre-open links) still counts as verified.
    const again = await c.get(link.replace(ORIGIN, ''));
    assert.equal(again.location, '/vi/app/login?verified=1');

    const login = await c.post('/api/auth/login', { email: 'ANN@example.com', password: PW });
    assert.equal(login.status, 200);
    assert.equal(login.body.data.user.email, 'ann@example.com');
    assert.equal(login.body.data.user.name, 'Ann Tran');
    assert.equal(login.body.data.user.role, 'user');
    assert.equal('password_hash' in login.body.data.user, false);
    const sid = login.setCookies.find((s) => s.startsWith('__Host-bct_rt=')); // refresh token (server/lib/sessions.mjs)
    assert.ok(sid, 'session cookie set');
    assert.match(sid, /HttpOnly/);
    assert.match(sid, /Secure/);
    assert.match(sid, /SameSite=Lax/);
    assert.match(sid, /Path=\//);
    assert.match(sid, /Max-Age=31536000/);
    assert.ok(login.setCookies.some((s) => s.startsWith('__Host-bct_at=') && /Max-Age=900\b/.test(s)), '15-min access cookie');

    const me = await c.get('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.data.user.email, 'ann@example.com');
    assert.ok(me.body.data.user.email_verified_at);

    const out = await c.post('/api/auth/logout', null);
    assert.equal(out.status, 200);
    assert.equal((await c.get('/api/auth/me')).status, 401);
  });

  test('verify rejects bad and expired tokens', async () => {
    const c = t.client();
    const bad = await c.get('/api/auth/verify?token=nope.nope');
    assert.equal(bad.location, '/app/auth/verify-email?error=invalid');
    const badJson = await c.get('/api/auth/verify?token=x', { headers: { Accept: 'application/json' } });
    assert.equal(badJson.status, 400);
    assert.deepEqual(badJson.body.errors, { token: ['invalid'] });

    await c.post('/api/auth/register', { name: 'Late', email: 'late@example.com', password: PW });
    const link = linkFrom((await t.mails()).filter((m) => m.to === 'late@example.com').at(-1), '/api/auth/verify?token=');
    t.advance(49 * 3600 * 1000);
    const exp = await c.get(link.replace(ORIGIN, ''));
    assert.equal(exp.location, '/app/auth/verify-email?error=expired');
  });

  test('wrong password and unknown user give the same 401', async () => {
    const c = t.client();
    const a = await c.post('/api/auth/login', { email: 'ann@example.com', password: 'Wrong1234' });
    const b = await c.post('/api/auth/login', { email: 'nobody@example.com', password: 'Wrong1234' });
    assert.equal(a.status, 401);
    assert.deepEqual(a.body, b.body);
    assert.equal(a.body.message, 'invalid_credentials');
  });

  test('register with an existing address does not reveal it and mails the owner', async () => {
    const c = t.client();
    const n = (await t.mails()).length;
    const r = await c.post('/api/auth/register', { name: 'Imposter', email: 'ann@example.com', password: 'Other1234' });
    assert.equal(r.status, 201);
    assert.equal(r.body.message, 'verification_sent');
    const mail = (await t.mails())[n];
    assert.equal(mail.to, 'ann@example.com');
    assert.match(mail.text, /already has an account|đã có tài khoản/);
    // The original password is untouched.
    assert.equal((await c.post('/api/auth/login', { email: 'ann@example.com', password: PW })).status, 200);
  });

  test('forgot always answers 200; reset sets the password, is one-time and ends old sessions', async () => {
    const c1 = t.client();
    assert.equal((await c1.post('/api/auth/login', { email: 'ann@example.com', password: PW })).status, 200);

    const ghost = await c1.post('/api/auth/forgot', { email: 'ghost@example.com' });
    assert.deepEqual(ghost.body, { success: true, message: 'reset_sent', data: null });

    const n = (await t.mails()).length;
    const f = await t.client().post('/api/auth/forgot', { email: 'ann@example.com' });
    assert.equal(f.status, 200);
    const mail = (await t.mails())[n];
    const link = linkFrom(mail, '/app/auth/reset-password?token=');
    assert.ok(link);
    const token = new URL(link).searchParams.get('token');

    const weak = await t.client().post('/api/auth/reset', { token, password: 'weak' });
    assert.equal(weak.status, 422);
    const r = await t.client().post('/api/auth/reset', { token, password: 'NewPass456', password_confirmation: 'NewPass456' });
    assert.equal(r.status, 200);
    assert.equal(r.body.message, 'password_reset');
    const reuse = await t.client().post('/api/auth/reset', { token, password: 'Another789' });
    assert.equal(reuse.status, 400);
    assert.deepEqual(reuse.body.errors, { token: ['invalid'] });

    assert.equal((await c1.get('/api/auth/me')).status, 401, 'old session revoked');
    assert.equal((await t.client().post('/api/auth/login', { email: 'ann@example.com', password: PW })).status, 401);
    assert.equal((await t.client().post('/api/auth/login', { email: 'ann@example.com', password: 'NewPass456' })).status, 200);
  });

  test('reset token expires after one hour', async () => {
    const n = (await t.mails()).length;
    await t.client().post('/api/auth/forgot', { email: 'ann@example.com' });
    const token = new URL(linkFrom((await t.mails())[n], 'reset-password?token=')).searchParams.get('token');
    t.advance(61 * 60 * 1000);
    const r = await t.client().post('/api/auth/reset', { token, password: 'Later1234' });
    assert.deepEqual(r.body.errors, { token: ['expired'] });
  });

  test('new device or IP triggers a sign-in alert; a known device does not', async () => {
    const c = t.client();
    await registerAndVerify(t, c, 'dev@example.com', 'Dev User');
    // First sign-in ever: no alert.
    let n = (await t.mails()).length;
    assert.equal((await c.post('/api/auth/login', { email: 'dev@example.com', password: PW })).status, 200);
    assert.ok(c.jar.has('__Host-bct_dev'), 'device cookie issued');
    assert.equal((await t.mails()).length, n);
    // Same device + IP: no alert.
    await c.post('/api/auth/login', { email: 'dev@example.com', password: PW });
    assert.equal((await t.mails()).length, n);
    // New device (fresh client = no device cookie): alert in the user's locale with device details.
    const other = t.client();
    await other.post('/api/auth/login', { email: 'dev@example.com', password: PW }, { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1' });
    const sent = await t.mails();
    assert.equal(sent.length, n + 1);
    const alert = sent.at(-1);
    assert.equal(alert.to, 'dev@example.com');
    assert.match(alert.subject, /New sign-in/);
    assert.match(alert.text, /Safari · iOS/);
    assert.match(alert.text, /127\.0\.0\.1/);
    // New IP behind the proxy (X-Real-IP from loopback nginx) on a known device: alert.
    n = sent.length;
    await c.post('/api/auth/login', { email: 'dev@example.com', password: PW }, { headers: { 'X-Real-IP': '203.0.113.9' } });
    const sent2 = await t.mails();
    assert.equal(sent2.length, n + 1);
    assert.match(sent2.at(-1).text, /203\.0\.113\.9/);
  });

  test('remember=false gives a browser-session cookie', async () => {
    const c = t.client();
    const r = await c.post('/api/auth/login', { email: 'dev@example.com', password: PW, remember: false });
    const sid = r.setCookies.find((s) => s.startsWith('__Host-bct_rt='));
    assert.ok(sid);
    assert.doesNotMatch(sid, /Max-Age/);
  });

  test('resend verification always answers 200', async () => {
    const r = await t.client().post('/api/auth/verify/resend', { email: 'nobody@example.com' });
    assert.deepEqual(r.body, { success: true, message: 'verification_sent', data: null });
  });
});

describe('CSRF, same-origin JSON and security headers', () => {
  let t;
  before(async () => { t = await startApp({ google: false }); });
  after(async () => { await t.close(); });

  test('POST without Origin/Referer is rejected', async () => {
    const r = await t.client().req('POST', '/api/auth/login', { json: { email: 'a@b.cd', password: 'x' }, origin: false });
    assert.equal(r.status, 403);
    assert.equal(r.body.message, 'bad_origin');
  });

  test('POST from a foreign origin is rejected, no CORS headers', async () => {
    const r = await t.client('https://evil.example').post('/api/auth/logout', null);
    assert.equal(r.status, 403);
    assert.equal(r.headers.get('access-control-allow-origin'), null);
  });

  test('Referer from our origin is accepted when Origin is absent', async () => {
    const r = await t.client().req('POST', '/api/auth/logout', { json: {}, origin: false, headers: { Referer: ORIGIN + '/app/dashboard' } });
    assert.equal(r.status, 200);
  });

  test('non-JSON bodies are refused (415), bad JSON is 400', async () => {
    const c = t.client();
    const form = await c.req('POST', '/api/auth/login', { body: 'email=a', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    assert.equal(form.status, 415);
    const bad = await c.req('POST', '/api/auth/login', { body: '{oops', headers: { 'Content-Type': 'application/json' } });
    assert.equal(bad.status, 400);
    assert.equal(bad.body.message, 'badJson');
  });

  test('security headers and no-store on API responses', async () => {
    const r = await t.client().get('/api/health');
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('x-frame-options'), 'DENY');
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.match(r.headers.get('content-security-policy'), /default-src 'none'/);
    assert.match(r.headers.get('strict-transport-security'), /max-age=31536000/);
    assert.equal(r.body.data.google, 'not_configured');
    assert.equal(r.body.data.mail, 'configured');
  });

  test('unknown route 404, wrong method 405 with Allow', async () => {
    const c = t.client();
    assert.equal((await c.get('/api/nope')).status, 404);
    const r = await c.get('/api/auth/login');
    assert.equal(r.status, 405);
    assert.equal(r.headers.get('allow'), 'POST');
  });
});

describe('features report "not configured" cleanly', () => {
  let t;
  before(async () => { t = await startApp({ google: false, smtp: false }); });
  after(async () => { await t.close(); });

  test('health, providers, register/forgot 503, login still served', async () => {
    const c = t.client();
    const h = await c.get('/api/health');
    assert.equal(h.status, 200);
    assert.deepEqual([h.body.data.google, h.body.data.mail], ['not_configured', 'not_configured']);
    const p = await c.get('/api/auth/providers');
    assert.deepEqual(p.body.data, { google: false, password: true, register: false });
    const g = await c.get('/api/auth/google?next=/app/dashboard');
    assert.equal(g.status, 503);
    assert.deepEqual(g.body, { success: false, message: 'google_not_configured', data: null });
    const cb = await c.get('/api/auth/google/callback?code=x&state=y');
    assert.equal(cb.status, 503);
    const reg = await c.post('/api/auth/register', { name: 'Ann', email: 'ann@example.com', password: PW });
    assert.equal(reg.status, 503);
    assert.equal(reg.body.message, 'mail_not_configured');
    assert.equal((await c.post('/api/auth/forgot', { email: 'ann@example.com' })).status, 503);
    const login = await c.post('/api/auth/login', { email: 'ann@example.com', password: PW });
    assert.equal(login.status, 401);
    assert.equal((await c.get('/api/auth/me')).status, 401);
  });
});

describe('owner sign-up mail', () => {
  let t;
  before(async () => { t = await startApp({ google: false }); });
  after(async () => { await t.close(); });
  test('a new sign-up e-mails the owner (backcomtrader.vn@gmail.com) with the customer details', async () => {
    const before = (await t.mails()).length;
    const r = await t.client().post('/api/auth/register', { first_name: 'Binh', last_name: 'Le', email: 'binh@example.com', password: PW, password_confirmation: PW, locale: 'vi' });
    assert.equal(r.status, 201);
    const owner = (await t.mails()).slice(before).find((m) => m.to === 'backcomtrader.vn@gmail.com');
    assert.ok(owner, 'owner mail sent');
    assert.match(owner.subject, /Khách đăng ký mới/);
    assert.match(owner.text || owner.html, /binh@example\.com/);
  });
});
