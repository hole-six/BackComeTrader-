// Short numeric one-time codes sent by e-mail: withdraw OTP, whitelist OTP, 2FA e-mail code and the root-admin
// money-operation codes. A code is bound to the exact operation it was issued for (amount, rows, target), so a code
// requested for 10 USDT cannot approve 10,000 USDT. Stored as HMAC, 5 attempts, single use.
import { randomInt } from 'node:crypto';
import { hmac, safeEqual } from './crypto.mjs';
import { HttpError } from './http.mjs';

export const MAX_ATTEMPTS = 5;

export function canonicalBound(bound) {
  if (bound == null) return '';
  const keys = Object.keys(bound).sort();
  return JSON.stringify(keys.map((k) => [k, bound[k] == null ? null : String(bound[k])]));
}

export class Codes {
  constructor({ db, key, now = Date.now }) {
    this.db = db;
    this.key = key;
    this.now = now;
    const p = (s) => db.prepare(s);
    this.q = {
      ins: p('INSERT INTO otp_codes (user_id, purpose, code_hash, bound, sent_to, created_at, expires_at) VALUES (?,?,?,?,?,?,?)'),
      kill: p('UPDATE otp_codes SET used_at = ? WHERE user_id = ? AND purpose = ? AND used_at IS NULL'),
      latest: p('SELECT * FROM otp_codes WHERE user_id = ? AND purpose = ? AND used_at IS NULL ORDER BY id DESC LIMIT 1'),
      attempt: p('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?'),
      use: p('UPDATE otp_codes SET used_at = ? WHERE id = ? AND used_at IS NULL'),
      lastAt: p('SELECT MAX(created_at) AS t FROM otp_codes WHERE user_id = ? AND purpose = ?'),
    };
  }

  hash(purpose, code, bound) {
    return hmac(this.key, `${purpose}|${code}|${canonicalBound(bound)}`);
  }

  /** Issue a new code (older unused ones for the same purpose die). Returns the plain code for the mailer. */
  issue(userId, purpose, { bound = null, ttlMs = 10 * 60_000, sentTo = null } = {}) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const t = this.now();
    this.q.kill.run(t, userId, purpose);
    this.q.ins.run(userId, purpose, this.hash(purpose, code, bound), bound == null ? null : canonicalBound(bound), sentTo, t, t + ttlMs);
    return code;
  }

  lastIssuedAt(userId, purpose) {
    return this.q.lastAt.get(userId, purpose)?.t || 0;
  }

  /** Check and consume. Throws HttpError 422 {field: [invalid|expired|too_many_attempts]} on failure. */
  consume(userId, purpose, code, { bound = null, field = 'email_code' } = {}) {
    const c = String(code || '').trim();
    const row = this.q.latest.get(userId, purpose);
    const bad = (why) => new HttpError(422, why === 'expired' ? 'code_expired' : 'invalid_code', { data: null, errors: { [field]: [why] } });
    if (!/^\d{6}$/.test(c) || !row) throw bad('invalid');
    if (row.expires_at <= this.now()) throw bad('expired');
    if (row.attempts >= MAX_ATTEMPTS) throw bad('too_many_attempts');
    if (!safeEqual(row.code_hash, this.hash(purpose, c, bound))) {
      this.q.attempt.run(row.id);
      throw bad('invalid');
    }
    if (!this.q.use.run(this.now(), row.id).changes) throw bad('invalid');
    return true;
  }
}
