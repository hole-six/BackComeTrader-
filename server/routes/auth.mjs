// /api/auth/*: Google OAuth (code + PKCE + nonce), email/password register / verify / login / forgot / reset, me, logout.
import { HttpError, ok, fail, redirect, readJson, addCookie, serializeCookie, safeNext } from '../lib/http.mjs';
import { hashPassword, verifyPassword, randomId, pkcePair, seal, unseal, safeEqual } from '../lib/crypto.mjs';
import { buildAuthUrl, exchangeCode, verifyIdToken, GoogleError } from '../lib/google.mjs';
import { URL_RE, EMAIL_RE } from '../lib/users.mjs';
import { isLocalAdmin, isReservedEmail, loginEmail } from '../lib/roles.mjs';
import { fmtTime, describeUa } from '../mail/templates.mjs';
import { countryOf } from '../lib/sessions.mjs';
import { isLang, appBase, LANGS, matchLang } from '../lib/langs.mjs';

const VERIFY_TTL_MS = 48 * 3600 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
const OAUTH_TTL_MS = 10 * 60 * 1000;
const DEVICE_COOKIE_MAX_AGE = 400 * 24 * 3600;
const MIN = 60 * 1000;
/** The trading chart (every hub tab lives on this page): sign-in required, and its callback is kept even for admins. */
export const CHART_PATH_RE = /^\/(vi|en)\/tools\/chart(\/|$|\?|#)/;
const ADMIN_PATH_RE = /^\/(en\/)?admin(\/|$|\?|#)/;
/** After sign-in admins land on the admin panel; an /admin deep link or a chart callback is the only exception. */
export const adminKeepsCallback = (next) => ADMIN_PATH_RE.test(String(next || '')) || CHART_PATH_RE.test(String(next || ''));

// A real scrypt hash of a random password: verifying against it costs the same as a real user (no timing oracle).
let DUMMY_HASH = null;
const dummyHash = async () => (DUMMY_HASH ||= await hashPassword(randomId(16)));

const str = (v) => (typeof v === 'string' ? v : '');
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

/** First registry language named by an Accept-Language header (or a bare locale such as Google's "pt-BR"), else ''. */
function firstKnownLang(header) {
  for (const part of String(header || '').split(',')) {
    const c = matchLang(part.split(';')[0]); // zh-TW -> tw, fil -> tl, nb -> en ... (lib/langs.mjs)
    if (c) return c;
  }
  return '';
}
const googleLocale = (l) => firstKnownLang(l) || 'vi';

export function pickLocale(body, req) {
  const l = str(body && body.locale).toLowerCase();
  if (isLang(l)) return l;
  const h = String(req.headers['accept-language'] || '');
  // historic behaviour: only an English browser gets English; every other browser gets Vietnamese, unless it names another
  // site language (ko, fr, ...). A header that lists vi anywhere before en keeps vi.
  return firstKnownLang(h) || 'vi';
}

export function passwordErrors(pw) {
  const e = [];
  if (!pw) return ['required'];
  if (pw.length < 8) e.push('min');
  if (pw.length > 128) e.push('max');
  if (!/[A-Z]/.test(pw)) e.push('uppercase');
  if (!/[a-z]/.test(pw)) e.push('lowercase');
  if (!/[0-9]/.test(pw)) e.push('number');
  return e;
}

export function registerAuthRoutes(route, app) {
  const { config, users, sessions, mailer, limiter, log } = app;
  const origin = config.appOrigin;
  const links = {
    verify: (t) => `${origin}/api/auth/verify?token=${encodeURIComponent(t)}`,
    reset: (t) => `${origin}/app/auth/reset-password?token=${encodeURIComponent(t)}`,
    dashboard: `${origin}/app/dashboard`,
    forgot: `${origin}/app/forgot-password`,
  };
  const deviceCookie = config.secureCookies ? '__Host-bct_dev' : 'bct_dev';
  const oauthCookie = config.secureCookies ? '__Host-bct_oauth' : 'bct_oauth';

  const limited = (ctx, key, limit, windowMs) => {
    const r = limiter.hit(key, limit, windowMs);
    if (!r.allowed) throw new HttpError(429, 'too_many_requests', { headers: { 'Retry-After': String(r.retryAfter) }, data: { retry_after: r.retryAfter } });
  };

  const requireMail = () => {
    if (!mailer.configured) throw new HttpError(503, 'mail_not_configured');
  };

  function sendVerification(user) {
    const token = users.issueToken(user.id, 'verify', VERIFY_TTL_MS);
    // the same mail carries a 6-digit code for the app's verify-email page (POST /api/auth/email/verify-code)
    const code = app.codes ? app.codes.issue(user.id, 'email_verify', { bound: { email: user.email }, ttlMs: VERIFY_TTL_MS, sentTo: user.email }) : null;
    mailer.send('verify', { to: user.email, locale: user.locale, data: { name: user.name, url: links.verify(token), hours: 48, code } });
  }

  function sendReset(user, reason) {
    users.revokeTokens(user.id, 'reset');
    const token = users.issueToken(user.id, 'reset', RESET_TTL_MS);
    mailer.send('password-reset', { to: user.email, locale: user.locale, data: { name: user.name, url: links.reset(token), minutes: 60, reason } });
  }

  /** Start a session (rotating any previous one) and send the new-sign-in alert when the device or IP is new. */
  function signIn(ctx, user, { persistent, method }) {
    sessions.logout(ctx.cookies, 'signin'); // rotate: the previous family of this browser ends (no fixation)
    sessions.create(ctx.res, user.id, { persistent, ip: ctx.ip, userAgent: ctx.ua, country: countryOf(ctx.req) });
    let deviceId = /^[A-Za-z0-9_-]{20,64}$/.test(ctx.cookies[deviceCookie] || '') ? ctx.cookies[deviceCookie] : null;
    if (!deviceId) {
      deviceId = randomId(24);
      addCookie(ctx.res, serializeCookie(deviceCookie, deviceId, { maxAge: DEVICE_COOKIE_MAX_AGE, secure: config.secureCookies, path: '/' }));
    }
    const seen = users.recordSignIn(user.id, { deviceId, ip: ctx.ip });
    if (!seen.firstEver && (seen.newDevice || seen.newIp) && !isLocalAdmin(user)) {
      mailer.trySend('login-alert', {
        to: user.email, locale: user.locale,
        data: { name: user.name, time: fmtTime(app.now(), user.locale), ip: ctx.ip, device: describeUa(ctx.ua), method, resetUrl: links.forgot },
      });
    }
  }

  app.signIn = signIn;

  /** Owner request 2026-12-03: every new customer sign-up is e-mailed to the owner (+ Telegram admin chats). */
  function announceSignup(user, { method, ctx, referrer = null }) {
    try {
      const when = fmtTime(app.now(), 'vi');
      const lines = [
        `Họ tên: ${user.name || '—'}`,
        `Email: ${user.email}`,
        `Cách đăng ký: ${method === 'google' ? 'Google' : 'Email + mật khẩu (chờ xác minh email)'}`,
        `Ngôn ngữ: ${LANGS[user.locale]?.name || 'Tiếng Việt'}`,
        referrer ? `Người giới thiệu: ${referrer.email}` : null,
        `Thời gian: ${when}`,
        `IP: ${ctx?.ip || '—'} · Thiết bị: ${describeUa(ctx?.ua)}`,
      ].filter(Boolean);
      app.notifier?.ownerMail(`[BackComTrader] Khách đăng ký mới: ${String(user.name || user.email).slice(0, 60)}`, lines.join('\n\n'), {
        ctaUrl: `${origin}/admin/users`, ctaLabel: 'Mở trang quản trị', replyTo: user.email,
      });
      app.notifier?.admin(`Khách đăng ký mới #${user.id}: ${user.name || '—'} · ${user.email} (${method === 'google' ? 'Google' : 'email'})`);
    } catch (e) { log.warn?.('[signup-alert]', e.message); }
  }

  // ------------------------------------------------------------------------------------------------ providers
  route('GET', '/api/auth/providers', (ctx) => ok(ctx.res, {
    google: config.google.configured,
    password: true,
    register: mailer.configured,
  }));

  // ------------------------------------------------------------------------------------------------ Google
  function googleStart(ctx) {
    if (!config.google.configured) return fail(ctx.res, 503, 'google_not_configured');
    const q = ctx.url.searchParams;
    const locale = isLang(q.get('locale')) ? q.get('locale') : null;
    const next = safeNext(q.get('next') || q.get('callbackUrl'), origin, locale && locale !== 'en' ? `${appBase(locale)}/dashboard` : '/app/dashboard');
    const state = randomId(24);
    const nonce = randomId(24);
    const { verifier, challenge } = pkcePair();
    const payload = { s: state, n: nonce, v: verifier, next, r: q.get('remember') === '0' ? 0 : 1, l: locale, exp: app.now() + OAUTH_TTL_MS };
    addCookie(ctx.res, serializeCookie(oauthCookie, seal(app.keys.oauth, payload), {
      maxAge: OAUTH_TTL_MS / 1000, secure: config.secureCookies, sameSite: 'Lax', path: '/',
    }));
    redirect(ctx.res, buildAuthUrl(config.google, { state, nonce, challenge, locale }));
  }
  route('GET', '/api/auth/google', googleStart);
  route('GET', '/api/auth/google/start', googleStart); // the source app's path (?locale=&remember=&ref=)

  route('GET', '/api/auth/google/callback', async (ctx) => {
    if (!config.google.configured) return fail(ctx.res, 503, 'google_not_configured');
    const q = ctx.url.searchParams;
    const raw = ctx.cookies[oauthCookie];
    const st = raw ? unseal(app.keys.oauth, raw) : null;
    const login = `${st?.l ? appBase(st.l) : '/app'}/login`;
    const back = (code) => redirect(ctx.res, `${login}?error=${encodeURIComponent(code)}`);
    addCookie(ctx.res, serializeCookie(oauthCookie, '', { maxAge: 0, secure: config.secureCookies, path: '/' }));
    if (q.get('error')) return back(q.get('error') === 'access_denied' ? 'google_access_denied' : 'google_failed');
    if (!st || st.exp < app.now() || !q.get('state') || !safeEqual(st.s, q.get('state')) || !q.get('code')) return back('google_state');

    let claims;
    try {
      const tok = await exchangeCode(config.google, { code: q.get('code'), verifier: st.v, fetchImpl: app.fetchImpl });
      claims = await verifyIdToken(tok.id_token, { jwks: app.jwks, clientId: config.google.clientId, nonce: st.n, now: app.now });
    } catch (e) {
      if (!(e instanceof GoogleError)) throw e;
      log.warn?.(`[auth] google callback rejected: ${e.code} ${e.message}`);
      return back(e.code === 'email_unverified' ? 'google_email_unverified' : 'google_failed');
    }

    const email = String(claims.email).toLowerCase();
    let user = users.byGoogleSub(claims.sub);
    let created = false;
    if (!user) {
      const existing = users.byEmail(email);
      if (existing) {
        // An unverified password account may have been registered by someone else with this address:
        // Google has now proven ownership, so drop that unproven password and its sessions before linking.
        if (!existing.email_verified_at && existing.password_hash) {
          users.setPassword(existing.id, null);
          sessions.destroyAllForUser(existing.id);
        }
        users.linkGoogle(existing.id, { sub: claims.sub, picture: claims.picture, name: claims.name });
        user = users.byId(existing.id);
      } else {
        user = users.create({
          email, name: claims.name || email.split('@')[0], firstName: claims.given_name || null, lastName: claims.family_name || null,
          avatar: claims.picture || null, googleSub: claims.sub, locale: st.l || googleLocale(claims.locale), verified: true,
        });
        created = true;
      }
    }
    if (user.status !== 'active') return back('account_disabled');
    if (user.two_factor_enabled && app.twoFactorTempToken) {
      // Second factor: a short sealed cookie carries the pending sign-in; the login page posts the code to /api/2fa/verify.
      addCookie(ctx.res, serializeCookie(app.twoFactorCookie, app.twoFactorTempToken(user, { persistent: st.r !== 0, method: 'google', next: safeNext(st.next, origin) }), {
        maxAge: 300, secure: config.secureCookies, sameSite: 'Lax', path: '/',
      }));
      return redirect(ctx.res, `${login}?two_factor=1`);
    }
    signIn(ctx, user, { persistent: st.r !== 0, method: 'google' });
    if (created) {
      announceSignup(user, { method: 'google', ctx });
      mailer.trySend('welcome', { to: user.email, locale: user.locale, data: { name: user.name, url: links.dashboard } });
    }
    // owner rule: admin accounts always land on the admin panel after Google sign-in; an /admin deep link and a chart
    // callback (/vi|en/tools/chart, sign-in required) are kept.
    const nextUrl = safeNext(st.next, origin);
    const isAdm = app.roles ? ['admin', 'staff', 'editor'].includes(app.roles.roleOf(user)) : users.isAdmin(user);
    redirect(ctx.res, isAdm && !adminKeepsCallback(nextUrl) ? (st.l === 'en' ? '/en/admin' : '/admin') : nextUrl);
  });

  // ------------------------------------------------------------------------------------------------ register
  route('POST', '/api/auth/register', async (ctx) => {
    const b = await readJson(ctx.req);
    if (!b || typeof b !== 'object' || Array.isArray(b)) return fail(ctx.res, 400, 'badBody');
    const firstName = str(b.first_name).trim();
    const lastName = str(b.last_name).trim();
    const name = (str(b.name).trim() || [firstName, lastName].filter(Boolean).join(' ')).replace(/\s+/g, ' ');
    const email = str(b.email).trim().toLowerCase();
    const password = str(b.password);
    const errors = {};
    if (!name) errors.name = ['required'];
    else if (name.length > 80 || URL_RE.test(name)) errors.name = ['invalid'];
    if (!email) errors.email = ['required'];
    else if (email.length > 191 || !EMAIL_RE.test(email) || isReservedEmail(email)) errors.email = ['invalid']; // .invalid = local admin only
    const pwErr = passwordErrors(password);
    if (pwErr.length) errors.password = pwErr;
    if (b.password_confirmation !== undefined && str(b.password_confirmation) !== password) errors.password_confirmation = ['mismatch'];
    if (Object.keys(errors).length) return fail(ctx.res, 422, 'validation_failed', errors);

    requireMail();
    limited(ctx, `register:${ctx.ip}`, 10, 60 * MIN);
    const locale = pickLocale(b, ctx.req);
    const existing = users.byEmail(email);
    if (!existing) {
      const user = users.create({ email, name, firstName: firstName || null, lastName: lastName || null, passwordHash: await hashPassword(password), locale });
      const referrer = users.byReferralCode(b.referral_code || b.ref);
      if (referrer && referrer.id !== user.id) app.db.prepare('UPDATE users SET referred_by = ? WHERE id = ? AND referred_by IS NULL').run(referrer.id, user.id);
      announceSignup(user, { method: 'password', ctx, referrer: referrer && referrer.id !== user.id ? referrer : null }); // before the verify mail (tests read the last mail)
      sendVerification(user);
    } else if (limiter.hit(`register-mail:${existing.id}`, 3, 60 * MIN).allowed) {
      // Same answer as a new sign-up (no account enumeration); the real owner gets a useful e-mail instead.
      if (!existing.email_verified_at && existing.password_hash) sendVerification(existing);
      else sendReset(existing, 'exists');
    }
    ok(ctx.res, { email }, 'verification_sent', 201);
  });

  // ------------------------------------------------------------------------------------------------ verify
  route('GET', '/api/auth/verify', (ctx) => {
    const wantsJson = /application\/json/.test(String(ctx.req.headers.accept || '')) && !/text\/html/.test(String(ctx.req.headers.accept || ''));
    const r = users.consumeToken(ctx.url.searchParams.get('token'), 'verify');
    let user = r.userId ? users.byId(r.userId) : null;
    // Mail scanners often pre-open links: a used token for an already verified user still counts as success.
    const success = user && (!r.error || (r.error === 'used' && user.email_verified_at));
    if (!success) {
      const code = r.error === 'expired' ? 'expired' : 'invalid';
      return wantsJson ? fail(ctx.res, 400, 'invalid_token', { token: [code] }) : redirect(ctx.res, `/app/auth/verify-email?error=${code}`);
    }
    if (!user.email_verified_at) {
      users.markVerified(user.id);
      user = users.byId(user.id);
      mailer.trySend('welcome', { to: user.email, locale: user.locale, data: { name: user.name, url: links.dashboard } });
    }
    if (wantsJson) return ok(ctx.res, { user: users.toPublic(user) }, 'email_verified');
    const signedIn = sessions.resolve(ctx.req, ctx.res, ctx.cookies);
    // the app's own scheme: EN at /app, VI at /vi/app (the verify mail is sent in the user's locale)
    const base = appBase(user.locale);
    redirect(ctx.res, signedIn && signedIn.user_id === user.id ? `${base}/dashboard?verified=1` : `${base}/login?verified=1`);
  });

  // Resend the verification mail (link + 6-digit code). The source app's paths are /api/auth/email/resend (dashboard,
  // settings, withdraw banners) and /api/auth/email/send-code (verify-email page, signed in): same answer, no
  // account enumeration. A signed-in unverified user needs no e-mail in the body.
  const resendVerification = async (ctx) => {
    const b = obj(await readJson(ctx.req));
    const me = ctx.user();
    const email = (str(b.email).trim() || (me && me.email) || '').toLowerCase();
    requireMail();
    if (email && !isReservedEmail(email) && limiter.hit(`resend:${ctx.ip}:${email}`, 3, 60 * MIN).allowed) {
      const u = users.byEmail(email);
      if (u && !u.email_verified_at && (u.password_hash || (me && me.id === u.id)) && u.status === 'active') sendVerification(u);
    }
    ok(ctx.res, null, 'verification_sent');
  };
  route('POST', '/api/auth/verify/resend', resendVerification);
  route('POST', '/api/auth/email/resend', resendVerification);
  route('POST', '/api/auth/email/send-code', resendVerification);

  // Verify with the 6-digit code from the verification mail (verify-email page). Wrong / expired codes answer 422
  // {code: [invalid|expired|too_many_attempts]}; an unknown address gets the same "invalid" answer.
  route('POST', '/api/auth/email/verify-code', async (ctx) => {
    const b = obj(await readJson(ctx.req));
    limited(ctx, `email-code:${ctx.ip}`, 20, 15 * MIN);
    const me = ctx.user();
    const email = (str(b.email).trim() || (me && me.email) || '').toLowerCase();
    let user = email ? users.byEmail(email) : null;
    if (!user || user.status !== 'active') return fail(ctx.res, 422, 'invalid_code', { code: ['invalid'] });
    if (!user.email_verified_at) {
      app.codes.consume(user.id, 'email_verify', b.code, { bound: { email: user.email }, field: 'code' });
      users.markVerified(user.id);
      user = users.byId(user.id);
      mailer.trySend('welcome', { to: user.email, locale: user.locale, data: { name: user.name, url: links.dashboard } });
    }
    ok(ctx.res, { user: me && me.id === user.id ? users.toPublic(user) : null }, 'email_verified');
  });

  // ------------------------------------------------------------------------------------------------ login
  route('POST', '/api/auth/login', async (ctx) => {
    const b = obj(await readJson(ctx.req));
    // `email` is an address, or the username "administrator" for the local admin (A) (see lib/roles.mjs).
    const email = loginEmail(str(b.email));
    const password = str(b.password);
    const errors = {};
    if (!email) errors.email = ['required'];
    if (!password) errors.password = ['required'];
    if (Object.keys(errors).length) return fail(ctx.res, 422, 'validation_failed', errors);

    const pairKey = `login:${ctx.ip}:${email}`;
    limited(ctx, `login-ip:${ctx.ip}`, 50, 15 * MIN);
    limited(ctx, pairKey, 10, 15 * MIN);

    const user = users.byEmail(email);
    const valid = await verifyPassword(password, user && user.password_hash ? user.password_hash : await dummyHash());
    if (!user || !user.password_hash || !valid) return fail(ctx.res, 401, 'invalid_credentials', { email: ['invalid_credentials'] });
    if (user.status !== 'active') return fail(ctx.res, 403, 'account_disabled');
    if (!user.email_verified_at && !isLocalAdmin(user)) return fail(ctx.res, 403, 'email_not_verified', null, { email: user.email });

    limiter.reset(pairKey);
    const persistent = b.remember !== false && b.remember !== 0 && b.remember !== '0';
    if (user.two_factor_enabled && app.twoFactorTempToken) {
      return ok(ctx.res, { two_factor_required: true, temp_token: app.twoFactorTempToken(user, { persistent, method: 'password' }) }, 'two_factor_required');
    }
    signIn(ctx, user, { persistent, method: 'password' });
    ok(ctx.res, { user: users.toPublic(users.byId(user.id)) }, 'login_ok');
  });

  // ------------------------------------------------------------------------------------------------ forgot / reset
  const forgot = async (ctx) => {
    const b = obj(await readJson(ctx.req));
    const email = str(b.email).trim().toLowerCase();
    requireMail();
    // Always 200: never reveal whether an account exists. Silent per-IP+email throttle.
    if (email && EMAIL_RE.test(email) && !isReservedEmail(email) && limiter.hit(`forgot:${ctx.ip}:${email}`, 3, 60 * MIN).allowed
      && limiter.hit(`forgot-ip:${ctx.ip}`, 20, 60 * MIN).allowed) {
      const u = users.byEmail(email);
      if (u && u.status === 'active') sendReset(u);
    }
    ok(ctx.res, null, 'reset_sent');
  };
  route('POST', '/api/auth/forgot', forgot);
  route('POST', '/api/password/email', forgot); // the source app's path (forgot-password page)

  const reset = async (ctx) => {
    const b = obj(await readJson(ctx.req));
    const password = str(b.password);
    limited(ctx, `reset:${ctx.ip}`, 20, 15 * MIN);
    const errors = {};
    const pwErr = passwordErrors(password);
    if (pwErr.length) errors.password = pwErr;
    if (b.password_confirmation !== undefined && str(b.password_confirmation) !== password) errors.password_confirmation = ['mismatch'];
    if (!str(b.token)) errors.token = ['required'];
    if (Object.keys(errors).length) return fail(ctx.res, 422, 'validation_failed', errors);

    const r = users.consumeToken(b.token, 'reset');
    if (r.error) return fail(ctx.res, 400, 'invalid_token', { token: [r.error === 'expired' ? 'expired' : 'invalid'] });
    const user = users.byId(r.userId);
    if (!user || user.status !== 'active') return fail(ctx.res, 400, 'invalid_token', { token: ['invalid'] });
    users.setPassword(user.id, await hashPassword(password));
    users.markVerified(user.id); // the reset link proved ownership of the address
    users.revokeTokens(user.id, 'reset');
    sessions.destroyAllForUser(user.id);
    sessions.clearCookie(ctx.res);
    ok(ctx.res, null, 'password_reset');
  };
  route('POST', '/api/auth/reset', reset);
  route('POST', '/api/password/reset', reset); // the source app's path (reset-password page)

  // ------------------------------------------------------------------------------------------------ me / logout
  route('GET', '/api/auth/me', (ctx) => {
    const user = ctx.user();
    if (!user) return fail(ctx.res, 401, 'unauthenticated');
    ok(ctx.res, { user: users.toPublic(user) });
  });

  route('POST', '/api/auth/logout', (ctx) => {
    sessions.logout(ctx.cookies, 'logout'); // revokes this device's token family (access + refresh die together)
    sessions.clearCookie(ctx.res);
    ok(ctx.res, null, 'logged_out');
  });

  // ------------------------------------------------------------------------------------------------ tokens
  // Read-only session check for the Signal tab and its nginx-protected data files.
  // No body, no cookies, no rotation
  // (a subrequest cannot hand new cookies to the browser); an expired access token with a valid refresh token
  // still passes, and the page's own /api/auth/me call then refreshes the pair.
  route('GET', '/api/auth/check', (ctx) => {
    const s = sessions.peek(ctx.cookies);
    const user = s && users.byId(s.user_id);
    ctx.res.writeHead(user?.status === 'active' ? 204 : 401, { 'Content-Length': 0 });
    ctx.res.end();
  });

  // Resource entitlement check. Peek instead of refreshing since nginx auth subrequests cannot set session cookies.
  route('GET', '/api/auth/resource', (ctx) => {
    const session = sessions.peek(ctx.cookies);
    const u = session && users.byId(session.user_id);
    const status = !u || u.status !== 'active' ? 401 : app.botEa.resourceAccess(u) ? 204 : 403;
    ctx.res.writeHead(status, { 'Content-Length': 0, 'Cache-Control': 'no-store' });
    ctx.res.end();
  });

  // nginx error_page 401 target: 302 to the login page of the page's language, the original URL (with its query
  // string) as callbackUrl. X-Original-URI is set by nginx; ?next= works for direct links.
  route('GET', '/api/auth/gate', (ctx) => {
    const raw = String(ctx.req.headers['x-original-uri'] || ctx.url.searchParams.get('next') || '');
    const next = safeNext(raw, origin, '/vi/tools/chart').replace(/^([^?#]*?)\/index\.html(?=$|[?#])/, '$1').replace(/^([^?#]+?)\/+(?=$|[?#])/, '$1');
    // language of the page: /app and /en/... = English, /<code>/... = that site language (its app once built), else Vietnamese
    const seg = /^\/([a-z]{2}|app)(?=\/|$|\?|#)/.exec(next)?.[1];
    const base = seg === 'app' || seg === 'en' ? '/app' : seg && isLang(seg) ? appBase(seg) : '/vi/app';
    redirect(ctx.res, `${base}/login?callbackUrl=${encodeURIComponent(next)}`);
  });

  // Rotate the refresh token and issue a new access token. Clients call it once after a 401, then retry.
  route('POST', '/api/auth/refresh', (ctx) => {
    limited(ctx, `refresh:${ctx.ip}`, 120, MIN);
    let s = null;
    if (sessions.readRefresh(ctx.cookies)) s = sessions.refresh(ctx.req, ctx.res, ctx.cookies, { ip: ctx.ip });
    else s = sessions.readAccess(ctx.cookies) || sessions.migrateLegacy(ctx.req, ctx.res, ctx.cookies, { ip: ctx.ip });
    const user = s ? users.byId(s.user_id) : null;
    if (!user || user.status !== 'active') {
      if (s && s.family_id) sessions.revokeFamily(s.family_id, 'inactive');
      sessions.clearCookie(ctx.res);
      return fail(ctx.res, 401, 'unauthenticated');
    }
    ok(ctx.res, { user: users.toPublic(user) }, 'refreshed');
  });

  // ------------------------------------------------------------------------------------------------ devices
  const sessionShape = (row, currentId) => ({
    id: row.id,
    device: describeUa(row.user_agent || ''),
    user_agent: row.user_agent || '',
    ip: row.ip || null,
    country: row.country || null,
    created_at: new Date(row.created_at).toISOString(),
    last_used_at: new Date(row.last_used_at).toISOString(),
    expires_at: new Date(row.expires_at).toISOString(),
    persistent: Boolean(row.persistent),
    current: row.id === currentId,
  });
  const requireSession = (ctx) => {
    const s = ctx.session();
    const user = s ? ctx.user() : null;
    if (!user) throw new HttpError(401, 'unauthenticated');
    return { s, user };
  };

  route('GET', '/api/auth/sessions', (ctx) => {
    const { s, user } = requireSession(ctx);
    const rows = sessions.list(user.id).map((r) => sessionShape(r, s.family_id));
    rows.sort((a, b) => Number(b.current) - Number(a.current));
    ok(ctx.res, { sessions: rows });
  });

  route('DELETE', '/api/auth/sessions/:id', (ctx) => {
    const { s, user } = requireSession(ctx);
    const row = sessions.get(ctx.params.id);
    if (!row || row.user_id !== user.id || row.revoked_at) return fail(ctx.res, 404, 'not_found');
    const revoked = sessions.revokeFamily(row.id, 'device_signout');
    const current = row.id === s.family_id;
    if (current) sessions.clearCookie(ctx.res);
    ok(ctx.res, { revoked, current }, 'session_revoked');
  });

  route('POST', '/api/auth/sessions/revoke-all', async (ctx) => {
    const { s, user } = requireSession(ctx);
    const b = obj(await readJson(ctx.req).catch(() => ({})));
    const all = b.include_current === true || b.include_current === 1 || b.include_current === '1';
    const revoked = sessions.revokeAllForUser(user.id, { reason: 'signout_all', except: all ? null : s.family_id });
    if (all) sessions.clearCookie(ctx.res);
    ok(ctx.res, { revoked, current: all }, 'sessions_revoked');
  });
}
