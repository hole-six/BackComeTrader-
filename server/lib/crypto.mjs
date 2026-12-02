// Crypto helpers: random ids, HMAC signing, AES-GCM sealing, scrypt password hashing, PKCE.
import {
  randomBytes, createHmac, createHash, timingSafeEqual, scrypt as scryptCb,
  createCipheriv, createDecipheriv, hkdfSync,
} from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);

export const b64url = (buf) => Buffer.from(buf).toString('base64url');
export const fromB64url = (s) => Buffer.from(String(s), 'base64url');
export const randomId = (bytes = 32) => b64url(randomBytes(bytes));
export const sha256 = (s) => createHash('sha256').update(s).digest('hex');

export function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Derive independent sub-keys from SESSION_SECRET so one secret never does two jobs. */
export function deriveKey(secret, label, length = 32) {
  return Buffer.from(hkdfSync('sha256', Buffer.from(secret), Buffer.alloc(0), Buffer.from('bct:' + label), length));
}

export function hmac(key, data) {
  return createHmac('sha256', key).update(data).digest('base64url');
}

export function sign(key, value) {
  return value + '.' + hmac(key, value);
}

export function unsign(key, signed) {
  const s = String(signed || '');
  const i = s.lastIndexOf('.');
  if (i < 1) return null;
  const value = s.slice(0, i);
  return safeEqual(hmac(key, value), s.slice(i + 1)) ? value : null;
}

/** AES-256-GCM seal of a JSON value (used for the short-lived OAuth cookie that carries the PKCE verifier). */
export function seal(key, obj) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return b64url(Buffer.concat([iv, c.getAuthTag(), body]));
}

export function unseal(key, token) {
  try {
    const raw = fromB64url(token);
    if (raw.length < 29) return null;
    const d = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8'));
  } catch {
    return null;
  }
}

// scrypt N=2^15, r=8, p=1 (about 32 MiB, roughly 50-100 ms). Stored as scrypt$N$r$p$salt$hash.
const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(password, opts = SCRYPT) {
  const salt = randomBytes(16);
  const key = await scrypt(String(password).normalize('NFKC'), salt, 64, opts);
  return ['scrypt', opts.N, opts.r, opts.p, b64url(salt), b64url(key)].join('$');
}

export async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, N, r, p, salt, hash] = parts;
  const expected = fromB64url(hash);
  try {
    const key = await scrypt(String(password).normalize('NFKC'), fromB64url(salt), expected.length, {
      N: Number(N), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024,
    });
    return timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}

/** PKCE (RFC 7636) S256 pair. */
export function pkcePair() {
  const verifier = randomId(48);
  const challenge = b64url(createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}
