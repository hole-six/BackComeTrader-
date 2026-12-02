// RFC 6238 TOTP (HMAC-SHA1, 30 s, 6 digits) and RFC 4648 base32, for optional two-factor sign-in.
import { createHmac, randomBytes } from 'node:crypto';
import { safeEqual, sha256 } from './crypto.mjs';

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf) {
  let bits = 0, value = 0, out = '';
  for (const b of buf) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) { out += ALPHA[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHA[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s) {
  const clean = String(s).toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0, value = 0;
  const out = [];
  for (const c of clean) {
    const i = ALPHA.indexOf(c);
    if (i < 0) throw new Error('bad base32');
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export const newSecret = () => base32Encode(randomBytes(20));

export function hotp(secret, counter, digits = 6) {
  const key = base32Decode(secret);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac('sha1', key).update(msg).digest();
  const off = h[h.length - 1] & 15;
  const code = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(code % 10 ** digits).padStart(digits, '0');
}

export function totp(secret, timeMs = Date.now(), step = 30) {
  return hotp(secret, Math.floor(timeMs / 1000 / step));
}

/** Accept the current step and one step either side (clock drift). Returns the matched counter or -1. */
export function verifyTotp(secret, code, timeMs = Date.now(), window = 1) {
  const c = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return -1;
  const now = Math.floor(timeMs / 1000 / 30);
  for (let w = -window; w <= window; w++) if (safeEqual(hotp(secret, now + w), c)) return now + w;
  return -1;
}

export function otpauthUrl({ secret, account, issuer = 'BackComTrader' }) {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

/** Ten 10-char recovery codes (the source format ^[A-Za-z0-9]{10}$); store only their hashes. */
export function recoveryCodes(n = 10) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: n }, () => Array.from(randomBytes(10), (b) => chars[b % chars.length]).join(''));
}
export const hashRecovery = (c) => sha256('rc:' + String(c).toUpperCase());
