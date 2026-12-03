// /api/2fa/*: optional TOTP two-factor sign-in (RFC 6238), same paths as the source app.
//   status -> setup [{password|email_code}] -> enable {code [, password|email_code when not given to setup]} (returns 10
//   recovery codes, shown once) -> disable {code|recovery_code}
//   verify {temp_token, code|recovery_code}: the second login step after POST /api/auth/login answered two_factor_required.
// The secret is AES-GCM sealed in users.two_factor_secret; recovery codes are stored as hashes only.
import { ok, fail, addCookie, serializeCookie } from '../lib/http.mjs';
import { HttpError } from '../lib/http.mjs';
import { seal, unseal, verifyPassword, safeEqual } from '../lib/crypto.mjs';
import { newSecret, verifyTotp, otpauthUrl, recoveryCodes, hashRecovery } from '../lib/totp.mjs';
import { requireUser, body, limit, MIN, json } from '../lib/api.mjs';

export const TEMP_TTL_MS = 5 * MIN;

export function registerTwoFactorRoutes(route, app) {
  const { db, users, codes, mailer } = app;
  const key = app.keys.totp;
  const P = (s) => db.prepare(s);
  const secretOf = (u) => (u.two_factor_secret ? unseal(key, u.two_factor_secret) : null);
  const pendingCookie = app.config.secureCookies ? '__Host-bct_2fa' : 'bct_2fa';

  /** Check a TOTP code or a recovery code (consumed). Returns 'totp' | 'recovery' | null. */
  function check(u, { code, recovery_code: rc }) {
    const s = secretOf(u);
    if (code && s) {
      const counter = verifyTotp(s.s, code, app.now());
      if (counter >= 0 && counter !== s.last) {
        P('UPDATE users SET two_factor_secret = ? WHERE id = ?').run(seal(key, { ...s, last: counter }), u.id); // no replay
        return 'totp';
      }
    }
    if (rc) {
      const list = json(u.two_factor_recovery, []) || [];
      const h = hashRecovery(String(rc).trim());
      const i = list.findIndex((x) => safeEqual(x, h));
      if (i >= 0) {
        list.splice(i, 1);
        P('UPDATE users SET two_factor_recovery = ? WHERE id = ?').run(JSON.stringify(list), u.id);
        return 'recovery';
      }
    }
    return null;
  }
  app.twoFactor = { check, secretOf };

  /** Password (password accounts) or the e-mail code from POST /api/2fa/email-code. Throws 422 otherwise. */
  async function proveIdentity(u, b) {
    if (u.password_hash && b.password) {
      if (!(await verifyPassword(String(b.password), u.password_hash))) throw new HttpError(422, 'invalid_password', { errors: { password: ['invalid'] } });
      return true;
    }
    if (b.email_code) { codes.consume(u.id, 'email_code', b.email_code); return true; }
    throw new HttpError(422, 'validation_failed', { errors: { password: ['required'] } });
  }

  route('GET', '/api/2fa/status', (ctx) => {
    const u = requireUser(ctx);
    ok(ctx.res, { two_factor_enabled: Boolean(u.two_factor_enabled), two_factor_secret: Boolean(u.two_factor_secret), recovery_codes_left: (json(u.two_factor_recovery, []) || []).length });
  });

  route('POST', '/api/2fa/email-code', (ctx) => {
    const u = requireUser(ctx);
    if (!mailer.configured) throw new HttpError(503, 'mail_not_configured');
    limit(app, `2fa-mail:${u.id}`, 1, 60_000);
    const code = codes.issue(u.id, 'email_code', { ttlMs: 10 * MIN, sentTo: u.email });
    mailer.send('security-code', { to: u.email, locale: u.locale, data: { name: u.name, code, minutes: 10, action: u.locale === 'en' ? 'confirm a security change' : 'xác nhận thay đổi bảo mật' } });
    ok(ctx.res, { cooldown: 60 }, 'code_sent');
  });

  route('POST', '/api/2fa/setup', async (ctx) => {
    const u = requireUser(ctx);
    const b = await body(ctx);
    limit(app, `2fa-setup:${u.id}`, 10, 15 * MIN);
    if (u.two_factor_enabled) throw new HttpError(409, 'already_enabled');
    // Identity (password or e-mail code) may come here, or with POST /enable: the app shows the QR first and asks for
    // the password on the next step (source order). Nothing is active until /enable succeeds with both.
    const idv = b.password || b.email_code ? await proveIdentity(u, b) : false;
    const secret = newSecret();
    P('UPDATE users SET two_factor_secret = ?, updated_at = ? WHERE id = ?').run(seal(key, { s: secret, last: -1, idv: idv ? 1 : 0 }), app.now(), u.id);
    const otpauth = otpauthUrl({ secret, account: u.email });
    ok(ctx.res, { secret, otpauth_url: otpauth, qr_code_url: otpauth }, 'scan_qr');
  });

  route('POST', '/api/2fa/enable', async (ctx) => {
    const u = requireUser(ctx);
    const b = await body(ctx);
    limit(app, `2fa-enable:${u.id}`, 10, 15 * MIN);
    if (u.two_factor_enabled) throw new HttpError(409, 'already_enabled');
    const s = secretOf(u);
    if (s && !s.idv) await proveIdentity(u, b); // not proven at /setup: password or e-mail code now
    if (!s || verifyTotp(s.s, b.code, app.now()) < 0) throw new HttpError(422, 'invalid_code', { errors: { code: ['invalid'] } });
    const rc = recoveryCodes();
    P('UPDATE users SET two_factor_enabled = 1, two_factor_recovery = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(rc.map(hashRecovery)), app.now(), u.id);
    app.audit.log(u, 'user.2fa_enabled', { targetType: 'user', targetId: u.id, ip: ctx.ip });
    ok(ctx.res, { two_factor_enabled: true, recovery_codes: rc }, 'enabled');
  });

  route('POST', '/api/2fa/disable', async (ctx) => {
    const u = requireUser(ctx);
    const b = await body(ctx);
    limit(app, `2fa-disable:${u.id}`, 10, 15 * MIN);
    if (!u.two_factor_enabled) throw new HttpError(409, 'not_enabled');
    if (!check(u, b)) throw new HttpError(422, 'invalid_code', { errors: { code: ['invalid'] } });
    P('UPDATE users SET two_factor_enabled = 0, two_factor_secret = NULL, two_factor_recovery = NULL, updated_at = ? WHERE id = ?').run(app.now(), u.id);
    app.audit.log(u, 'user.2fa_disabled', { targetType: 'user', targetId: u.id, ip: ctx.ip });
    ok(ctx.res, { two_factor_enabled: false }, 'disabled');
  });

  route('POST', '/api/2fa/recovery-codes', async (ctx) => {
    const u = requireUser(ctx);
    const b = await body(ctx);
    if (!u.two_factor_enabled) throw new HttpError(409, 'not_enabled');
    if (!check(u, b)) throw new HttpError(422, 'invalid_code', { errors: { code: ['invalid'] } });
    const rc = recoveryCodes();
    P('UPDATE users SET two_factor_recovery = ? WHERE id = ?').run(JSON.stringify(rc.map(hashRecovery)), u.id);
    ok(ctx.res, { recovery_codes: rc }, 'regenerated');
  });
  // The source can re-display codes; we store hashes only, so this tells how many are left (regenerate to see new ones).
  route('POST', '/api/2fa/recovery-codes/get', (ctx) => {
    const u = requireUser(ctx);
    ok(ctx.res, { recovery_codes: [], remaining: (json(u.two_factor_recovery, []) || []).length, note: 'codes_are_shown_once' });
  });

  /** Second login step. temp_token from POST /api/auth/login, or the short cookie set by the Google callback. */
  route('POST', '/api/2fa/verify', async (ctx) => {
    const b = await body(ctx);
    limit(app, `2fa-verify:${ctx.ip}`, 20, 15 * MIN);
    const raw = String(b.temp_token || ctx.cookies[pendingCookie] || '');
    const st = raw ? unseal(key, raw) : null;
    if (!st || st.k !== '2fa' || st.exp < app.now()) return fail(ctx.res, 422, 'invalid_token', { temp_token: ['expired'] });
    const u = users.byId(st.u);
    if (!u || u.status !== 'active' || !u.two_factor_enabled) return fail(ctx.res, 422, 'invalid_token', { temp_token: ['invalid'] });
    limit(app, `2fa-verify-user:${u.id}`, 10, 15 * MIN);
    if (!check(u, b)) return fail(ctx.res, 422, 'invalid_code', { code: ['invalid'] });
    addCookie(ctx.res, serializeCookie(pendingCookie, '', { maxAge: 0, secure: app.config.secureCookies, path: '/' }));
    app.signIn(ctx, u, { persistent: st.p !== 0, method: st.m || 'password' });
    ok(ctx.res, { user: users.toPublic(users.byId(u.id)), next: st.n || null }, 'login_ok');
  });

  /** Used by routes/auth.mjs: build the temp token for a user who passed the first factor. */
  app.twoFactorTempToken = (u, { persistent, method, next = null }) => seal(key, { k: '2fa', u: u.id, p: persistent ? 1 : 0, m: method, n: next, exp: app.now() + TEMP_TTL_MS });
  app.twoFactorCookie = pendingCookie;
}
