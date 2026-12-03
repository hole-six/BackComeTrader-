// Web Push with node:crypto only (no dependency): VAPID (RFC 8292, ES256 JWT) + message encryption "aes128gcm"
// (RFC 8291 on top of RFC 8188), one record, as every browser push service expects.
//
//   generateVapidKeys()                    -> { publicKey, privateKey }  (base64url: 65-byte uncompressed point, 32-byte d)
//   encrypt(payload, { p256dh, auth })     -> Buffer (the HTTP body; salt and the sender key are random unless given)
//   decrypt(body, { uaPrivate, auth })     -> Buffer (the user-agent side, for tests and the local push mock)
//   vapidAuth(endpoint, vapid, now)        -> 'vapid t=<jwt>, k=<publicKey>'
//   sendPush(sub, payload, { vapid, ... }) -> { ok, status, gone }   (gone = 404/410: the caller deletes the subscription)
import { createECDH, createPrivateKey, createCipheriv, createDecipheriv, hkdfSync, randomBytes, sign } from 'node:crypto';

const b64u = (b) => Buffer.from(b).toString('base64url');
const fromB64u = (s) => Buffer.from(String(s || ''), 'base64url');
const RS = 4096;

export function generateVapidKeys() {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return { publicKey: b64u(ecdh.getPublicKey(null, 'uncompressed')), privateKey: b64u(ecdh.getPrivateKey()) };
}

/** RFC 8291 §3.4: IKM from the ECDH secret and the auth secret, then CEK + nonce (RFC 8188 §2.2/2.3). */
function keys(ecdhSecret, authSecret, uaPublic, asPublic, salt) {
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
  const ikm = Buffer.from(hkdfSync('sha256', ecdhSecret, authSecret, keyInfo, 32));
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  return { cek, nonce };
}

/**
 * Encrypt one push message. `subKeys` = the PushSubscription keys {p256dh, auth} (base64url).
 * `opts.salt` / `opts.asPrivate` (base64url) make the output deterministic for the RFC 8291 Appendix A test vector.
 */
export function encrypt(payload, subKeys, opts = {}) {
  const uaPublic = fromB64u(subKeys.p256dh);
  const authSecret = fromB64u(subKeys.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error('bad p256dh');
  if (authSecret.length !== 16) throw new Error('bad auth');
  const ecdh = createECDH('prime256v1');
  if (opts.asPrivate) ecdh.setPrivateKey(fromB64u(opts.asPrivate)); else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey(null, 'uncompressed');
  const salt = opts.salt ? fromB64u(opts.salt) : randomBytes(16);
  const { cek, nonce } = keys(ecdh.computeSecret(uaPublic), authSecret, uaPublic, asPublic, salt);
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(typeof payload === 'string' ? payload : JSON.stringify(payload), 'utf8');
  if (data.length > RS - 17 - 86) throw new Error('payload too large'); // one record; 3993 bytes is the practical limit
  const c = createCipheriv('aes-128-gcm', cek, nonce);
  const ct = Buffer.concat([c.update(Buffer.concat([data, Buffer.from([2])])), c.final(), c.getAuthTag()]); // 0x02 = last record
  const head = Buffer.alloc(21);
  salt.copy(head, 0);
  head.writeUInt32BE(RS, 16);
  head[20] = asPublic.length;
  return Buffer.concat([head, asPublic, ct]);
}

/** The receiving side (what the browser does). `uaPrivate` = base64url d of the subscription key pair. */
export function decrypt(body, { uaPrivate, auth }) {
  const salt = body.subarray(0, 16);
  const idlen = body[20];
  const asPublic = body.subarray(21, 21 + idlen);
  const ct = body.subarray(21 + idlen);
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(fromB64u(uaPrivate));
  const uaPublic = ecdh.getPublicKey(null, 'uncompressed');
  const { cek, nonce } = keys(ecdh.computeSecret(asPublic), fromB64u(auth), uaPublic, asPublic, salt);
  const d = createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const pt = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  let end = pt.length - 1;
  while (end >= 0 && pt[end] === 0) end--; // strip padding, then the delimiter
  if (end < 0 || pt[end] !== 2) throw new Error('bad padding delimiter');
  return pt.subarray(0, end);
}

function vapidKey(vapid) {
  const pub = fromB64u(vapid.publicKey);
  return createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: vapid.privateKey, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) } });
}

/** RFC 8292 Authorization header value for `endpoint` (JWT valid 12 h). */
export function vapidAuth(endpoint, vapid, nowMs = Date.now()) {
  const aud = new URL(endpoint).origin;
  const h = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const p = b64u(JSON.stringify({ aud, exp: Math.floor(nowMs / 1000) + 12 * 3600, sub: vapid.subject }));
  const sig = sign('sha256', Buffer.from(`${h}.${p}`), { key: vapidKey(vapid), dsaEncoding: 'ieee-p1363' });
  return `vapid t=${h}.${p}.${b64u(sig)}, k=${vapid.publicKey}`;
}

/**
 * POST one encrypted message to a subscription. Never throws for HTTP errors; network errors come back as status 0.
 * @param {{endpoint:string, keys:{p256dh:string, auth:string}}} sub
 */
export async function sendPush(sub, payload, { vapid, fetchImpl = globalThis.fetch, ttl = 3600, urgency = 'high', topic = null, now = Date.now, timeoutMs = 10_000 } = {}) {
  const body = encrypt(payload, sub.keys);
  const headers = {
    'Content-Type': 'application/octet-stream', 'Content-Encoding': 'aes128gcm', TTL: String(ttl), Urgency: urgency,
    Authorization: vapidAuth(sub.endpoint, vapid, now()),
  };
  if (topic) headers.Topic = String(topic).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetchImpl(sub.endpoint, { method: 'POST', headers, body, signal: ctl.signal });
    const text = r.ok ? '' : await r.text().catch(() => '');
    return { ok: r.status >= 200 && r.status < 300, status: r.status, gone: r.status === 404 || r.status === 410, error: text.slice(0, 200) || null };
  } catch (e) {
    return { ok: false, status: 0, gone: false, error: String(e.message || e).slice(0, 200) };
  } finally { clearTimeout(tm); }
}

// The browsers' push services. The server POSTs to whatever endpoint a client registers, so anything else is refused
// (no requests to internal hosts). Loopback http is allowed only for local development / tests (allowLoopback).
export const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/;

/** A subscription object as the browser's PushSubscription.toJSON() gives it, or null. */
export function normalizeSubscription(s, { allowLoopback = false } = {}) {
  if (!s || typeof s !== 'object' || typeof s.endpoint !== 'string' || !s.keys) return null;
  let u;
  try { u = new URL(s.endpoint); } catch { return null; }
  const loop = allowLoopback && u.protocol === 'http:' && /^(127\.0\.0\.1|localhost)$/.test(u.hostname);
  if (!loop && !(u.protocol === 'https:' && !u.port && PUSH_HOSTS.test(u.hostname))) return null;
  if (s.endpoint.length > 1000) return null;
  const p256dh = String(s.keys.p256dh || ''), auth = String(s.keys.auth || '');
  if (!/^[A-Za-z0-9_-]{80,100}={0,2}$/.test(p256dh) || !/^[A-Za-z0-9_-]{20,24}={0,2}$/.test(auth)) return null;
  if (fromB64u(p256dh).length !== 65 || fromB64u(auth).length !== 16) return null;
  return { endpoint: s.endpoint, keys: { p256dh: p256dh.replace(/=+$/, ''), auth: auth.replace(/=+$/, '') } };
}
