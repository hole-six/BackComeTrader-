/* BackComTrader auth client: a tiny ES module over the same-origin /api/auth/* endpoints (contract: src/api/auth.md).
 *
 *   import * as auth from '/assets/js/auth-client.js';
 *   const user = await auth.me();                       // user object or null (never throws on 401)
 *   const r = await auth.login(email, password);        // {ok, status, message, data, errors, retryAfter}
 *   if (r.ok) location.assign('/app/dashboard');
 *   else if (r.message === 'email_not_verified') ...    // see src/api/auth.md for every message code
 *   auth.signInWithGoogle('/app/dashboard');            // full-page redirect to Google
 *   await auth.logout();
 *
 * Every call returns the server envelope {success, message, data, errors} flattened into a result object, so callers
 * can branch on `ok` and `message`. Network failures resolve to {ok:false, status:0, message:'network_error'}.
 * When the backend is not deployed (static hosting answers 404/501/502-504), message is 'backend_unavailable'.
 */

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };
let meCache = null; // Promise<user|null>
// Sessions = 15-min access cookie + rotating refresh cookie (src/api/auth.md). The server refreshes transparently; after a
// 401 the client still tries POST /api/auth/refresh once (shared by parallel calls) and retries the request.
const NO_RETRY = /^\/api\/auth\/(login|logout|refresh|register|forgot|reset|verify|check|google)/;
let refreshing = null;
export function refresh() {
  if (!refreshing) {
    refreshing = fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin', headers: JSON_HEADERS, body: '{}' })
      .then((r) => r.ok, () => false)
      .finally(() => { setTimeout(() => { refreshing = null; }, 0); });
  }
  return refreshing;
}

async function call(method, path, body, retried) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? { Accept: 'application/json' } : JSON_HEADERS,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    return { ok: false, status: 0, message: 'network_error', data: null, errors: null, retryAfter: 0 };
  }
  if (res.status === 401 && !retried && !NO_RETRY.test(path) && await refresh()) return call(method, path, body, true);
  let j = null;
  try { j = await res.json(); } catch (e) { j = null; }
  const offline = !j && (res.status === 404 || res.status === 501 || (res.status >= 502 && res.status <= 504));
  return {
    ok: res.ok && !!j && j.success !== false,
    status: res.status,
    message: offline ? 'backend_unavailable' : (j && j.message) || (res.ok ? null : 'http_' + res.status),
    data: j ? j.data : null,
    errors: (j && j.errors) || null,
    retryAfter: Number(res.headers.get('Retry-After')) || 0,
  };
}

/** Current user or null. Cached for the page; pass {force:true} to refetch. */
export function me(opts) {
  if (!meCache || (opts && opts.force)) {
    meCache = call('GET', '/api/auth/me').then((r) => (r.ok && r.data ? r.data.user : null));
  }
  return meCache;
}

/** Which sign-in methods the server has configured: {google, password, register}. */
export async function providers() {
  const r = await call('GET', '/api/auth/providers');
  return r.ok ? r.data : { google: false, password: false, register: false };
}

export async function login(email, password, opts) {
  const r = await call('POST', '/api/auth/login', { email, password, remember: !(opts && opts.remember === false) });
  if (r.ok) meCache = Promise.resolve(r.data.user);
  return r;
}

/** fields: {name | first_name+last_name, email, password, password_confirmation?, locale?} */
export function register(fields) {
  return call('POST', '/api/auth/register', fields);
}

export async function logout() {
  const r = await call('POST', '/api/auth/logout', {});
  meCache = Promise.resolve(null);
  return r;
}

export function forgotPassword(email) {
  return call('POST', '/api/auth/forgot', { email });
}

export function resetPassword(token, password, passwordConfirmation) {
  const body = { token, password };
  if (passwordConfirmation !== undefined) body.password_confirmation = passwordConfirmation;
  return call('POST', '/api/auth/reset', body);
}

export function resendVerification(email) {
  return call('POST', '/api/auth/verify/resend', { email });
}

/** URL that starts Google sign-in. `next` must be a same-origin path (the server enforces this too). */
export function googleSignInUrl(next, opts) {
  const p = new URLSearchParams();
  const n = typeof next === 'string' && next.charAt(0) === '/' && next.charAt(1) !== '/' ? next : '/app/dashboard';
  p.set('next', n);
  const lang = (opts && opts.locale) || (document.documentElement.lang || '').slice(0, 2);
  if (lang === 'vi' || lang === 'en') p.set('locale', lang);
  if (opts && opts.remember === false) p.set('remember', '0');
  return '/api/auth/google?' + p.toString();
}

/** Full-page redirect to Google (the server answers 503 JSON when Google is not configured: check providers() first). */
export function signInWithGoogle(next, opts) {
  location.assign(googleSignInUrl(next, opts));
}

/** Read ?error= / ?verified= that the server appends when it redirects to /app/login or /app/auth/verify-email. */
export function readAuthRedirect(search) {
  const q = new URLSearchParams(search === undefined ? location.search : search);
  return { error: q.get('error'), verified: q.get('verified') === '1' };
}

export default { me, refresh, providers, login, register, logout, forgotPassword, resetPassword, resendVerification, googleSignInUrl, signInWithGoogle, readAuthRedirect };
