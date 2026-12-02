// Server-side sessions: an opaque random id in an HttpOnly cookie (HMAC-signed), stored in SQLite as a SHA-256 hash.
// 30-day sliding expiry: every authenticated request older than SLIDE_EVERY pushes expires_at forward again.
import { randomId, sha256, sign, unsign } from './crypto.mjs';
import { serializeCookie, addCookie } from './http.mjs';

export const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;
export const SHORT_TTL_MS = 24 * 3600 * 1000; // "remember me" off: browser-session cookie, 1 day server-side (sliding)
const SLIDE_EVERY_MS = 60 * 60 * 1000;

export class Sessions {
  constructor({ db, key, secure, now = Date.now }) {
    this.db = db;
    this.key = key;
    this.secure = secure;
    this.now = now;
    this.cookieName = secure ? '__Host-bct_sid' : 'bct_sid';
    this.q = {
      insert: db.prepare('INSERT INTO sessions (id_hash, user_id, created_at, expires_at, touched_at, persistent, ip, user_agent) VALUES (?,?,?,?,?,?,?,?)'),
      get: db.prepare('SELECT * FROM sessions WHERE id_hash = ?'),
      touch: db.prepare('UPDATE sessions SET expires_at = ?, touched_at = ? WHERE id_hash = ?'),
      del: db.prepare('DELETE FROM sessions WHERE id_hash = ?'),
      delUser: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
      sweep: db.prepare('DELETE FROM sessions WHERE expires_at <= ?'),
    };
  }

  ttl(persistent) {
    return persistent ? SESSION_TTL_MS : SHORT_TTL_MS;
  }

  setCookie(res, id, persistent) {
    addCookie(res, serializeCookie(this.cookieName, sign(this.key, id), {
      maxAge: persistent ? SESSION_TTL_MS / 1000 : undefined, secure: this.secure, sameSite: 'Lax', path: '/',
    }));
  }

  clearCookie(res) {
    addCookie(res, serializeCookie(this.cookieName, '', { maxAge: 0, secure: this.secure, path: '/' }));
  }

  create(res, userId, { persistent = true, ip = null, userAgent = null } = {}) {
    const id = randomId(32);
    const t = this.now();
    this.q.insert.run(sha256(id), userId, t, t + this.ttl(persistent), t, persistent ? 1 : 0, ip, String(userAgent || '').slice(0, 300));
    this.setCookie(res, id, persistent);
    return id;
  }

  /** Resolve the session from the request cookies; slides the expiry and refreshes the cookie when due. */
  resolve(req, res, cookies) {
    const raw = cookies[this.cookieName];
    if (!raw) return null;
    const id = unsign(this.key, raw);
    if (!id) return null;
    const row = this.q.get.get(sha256(id));
    const t = this.now();
    if (!row) return null;
    if (row.expires_at <= t) {
      this.q.del.run(row.id_hash);
      return null;
    }
    if (t - row.touched_at >= SLIDE_EVERY_MS) {
      const persistent = Boolean(row.persistent);
      row.expires_at = t + this.ttl(persistent);
      row.touched_at = t;
      this.q.touch.run(row.expires_at, t, row.id_hash);
      if (res) this.setCookie(res, id, persistent);
    }
    row.rawId = id;
    return row;
  }

  destroy(rawId) {
    if (rawId) this.q.del.run(sha256(rawId));
  }

  destroyAllForUser(userId) {
    this.q.delUser.run(userId);
  }

  sweep() {
    this.q.sweep.run(this.now());
  }
}
