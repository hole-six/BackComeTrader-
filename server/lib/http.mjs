// Minimal HTTP toolkit over node:http: cookies, JSON bodies, responses, security headers, CSRF origin check.

export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    const k = part.slice(0, i).trim();
    if (!(k in out)) {
      try { out[k] = decodeURIComponent(part.slice(i + 1).trim()); } catch { out[k] = part.slice(i + 1).trim(); }
    }
  }
  return out;
}

export function serializeCookie(name, value, o = {}) {
  let s = `${name}=${encodeURIComponent(value)}`;
  if (o.maxAge != null) s += `; Max-Age=${Math.floor(o.maxAge)}`;
  s += `; Path=${o.path || '/'}`;
  if (o.httpOnly !== false) s += '; HttpOnly';
  if (o.secure) s += '; Secure';
  s += `; SameSite=${o.sameSite || 'Lax'}`;
  return s;
}

export function addCookie(res, cookie) {
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', prev ? [].concat(prev, cookie) : [cookie]);
}

const API_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'Cache-Control': 'no-store',
};

export function securityHeaders(res, secure) {
  for (const [k, v] of Object.entries(API_SECURITY_HEADERS)) res.setHeader(k, v);
  if (secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
}

export function sendJson(res, status, body, headers = {}) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(data), ...headers });
  res.end(data);
}

/** The response envelope used by app.backcom.io and backcom.io: {success, message, data[, errors]}. */
export const ok = (res, data = null, message = null, status = 200) => sendJson(res, status, { success: true, message, data });
export const fail = (res, status, message, errors, data = null, headers = {}) =>
  sendJson(res, status, errors ? { success: false, message, errors, data } : { success: false, message, data }, headers);

export function redirect(res, location, status = 302) {
  res.writeHead(status, { Location: location, 'Content-Length': 0 });
  res.end();
}

export function readBody(req, limit = 16 * 1024) {
  return readBodyBuffer(req, limit).then((b) => b.toString('utf8'));
}

export function readBodyBuffer(req, limit = 16 * 1024) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > limit) { reject(new HttpError(413, 'payload_too_large')); req.resume(); return; }
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, 'payload_too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/** Read a JSON body. Same-origin JSON only: anything but application/json is 415. Bad JSON is 400 badJson. */
export async function readJson(req, limit = 16 * 1024) {
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'unsupported_media_type');
  const text = await readBody(req, limit);
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'badJson');
  }
}

/** CSRF defence for state-changing requests: Origin (or, failing that, Referer) must be the app origin. */
export function checkOrigin(req, appOrigin) {
  const origin = req.headers.origin;
  if (origin && origin !== 'null') return origin === appOrigin;
  const ref = req.headers.referer;
  if (!ref) return false;
  try { return new URL(ref).origin === appOrigin; } catch { return false; }
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** Client IP. Proxy headers are trusted only when the TCP peer is loopback (nginx on the same host). */
export function clientIp(req, trustProxy = true) {
  const peer = req.socket?.remoteAddress || '';
  if (trustProxy && LOOPBACK.has(peer)) {
    const real = req.headers['x-real-ip'];
    if (real) return String(real).trim();
    const xff = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (xff.length) return xff[xff.length - 1];
  }
  return peer.replace(/^::ffff:/, '');
}

/** Same-origin path check for post-login redirects. Returns a safe path or the fallback. */
export function safeNext(next, appOrigin, fallback = '/app/dashboard') {
  const s = String(next || '');
  if (!s.startsWith('/') || s.startsWith('//') || s.includes('\\') || /[\u0000-\u001f\u007f]/.test(s)) return fallback;
  try {
    const u = new URL(s, appOrigin);
    if (u.origin !== appOrigin) return fallback;
    if (u.pathname.startsWith('/api/')) return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}
