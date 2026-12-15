// User store + one-time e-mail tokens (verify / reset) + known-device tracking for sign-in alerts.
import { randomBytes } from 'node:crypto';
import { randomId, sha256, hmac, safeEqual } from './crypto.mjs';
import { OWNER_EMAIL, LOCAL_ADMIN_EMAIL, isLocalAdmin } from './roles.mjs';
import { ensureAuthSchema } from './sessions.mjs';
import { normLocale } from './langs.mjs';

export const URL_RE = /(https?:\/\/|www\.|<|>)/i;
export const EMAIL_RE = /^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[A-Za-z]{2,}$/;

const iso = (ms) => (ms ? new Date(ms).toISOString() : null);

export class Users {
  constructor({ db, tokenKey, adminEmails = [], roles = null, now = Date.now }) {
    this.db = db;
    this.roles = roles;
    this.tokenKey = tokenKey;
    this.adminEmails = new Set(adminEmails.map((e) => e.toLowerCase()));
    this.now = now;
    const p = (sql) => db.prepare(sql);
    this.q = {
      byId: p('SELECT * FROM users WHERE id = ?'),
      byEmail: p('SELECT * FROM users WHERE email = ? COLLATE NOCASE'),
      bySub: p('SELECT * FROM users WHERE google_sub = ?'),
      insert: p(`INSERT INTO users (uid, email, name, first_name, last_name, avatar, password_hash, google_sub, locale, email_verified_at, created_at, updated_at)
                 VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`),
      setPassword: p('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?'),
      verify: p('UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?'),
      linkGoogle: p(`UPDATE users SET google_sub = ?, avatar = COALESCE(avatar, ?), name = CASE WHEN name = '' THEN ? ELSE name END,
                     email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?`),
      loginAt: p('UPDATE users SET last_login_at = ?, last_login_ip = ? WHERE id = ?'),
      setRef: p('UPDATE users SET referral_code = ? WHERE id = ? AND referral_code IS NULL'),
      byRef: p('SELECT * FROM users WHERE referral_code = ? COLLATE NOCASE'),
      allNotifiable: p(`SELECT * FROM users WHERE status = 'active' AND email_verified_at IS NOT NULL AND email_notifications = 1 AND email NOT LIKE '%.invalid' ORDER BY id`),
      tokIns: p('INSERT INTO auth_tokens (token_hash, user_id, purpose, created_at, expires_at) VALUES (?,?,?,?,?)'),
      tokGet: p('SELECT * FROM auth_tokens WHERE token_hash = ? AND purpose = ?'),
      tokUse: p('UPDATE auth_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL'),
      tokUseAll: p('UPDATE auth_tokens SET used_at = ? WHERE user_id = ? AND purpose = ? AND used_at IS NULL'),
      tokLast: p('SELECT MAX(created_at) AS t FROM auth_tokens WHERE user_id = ? AND purpose = ?'),
      tokSweep: p('DELETE FROM auth_tokens WHERE expires_at < ?'),
      devCount: p('SELECT COUNT(*) AS n FROM known_devices WHERE user_id = ?'),
      devHas: p('SELECT 1 FROM known_devices WHERE user_id = ? AND kind = ? AND value_hash = ?'),
      devUpsert: p(`INSERT INTO known_devices (user_id, kind, value_hash, first_seen, last_seen) VALUES (?,?,?,?,?)
                    ON CONFLICT(user_id, kind, value_hash) DO UPDATE SET last_seen = excluded.last_seen`),
    };
  }

  byId(id) { return this.q.byId.get(id) || null; }
  byEmail(email) { return this.q.byEmail.get(String(email || '').trim()) || null; }
  byGoogleSub(sub) { return this.q.bySub.get(String(sub)) || null; }
  allNotifiable() { return this.q.allNotifiable.all(); }

  isAdmin(u) {
    if (this.roles) return this.roles.roleOf(u) === 'admin';
    if (!u || u.status !== 'active') return false;
    if (isLocalAdmin(u)) return true;
    const email = String(u.email).toLowerCase();
    return Boolean(u.email_verified_at && (this.adminEmails.has(email) || email === OWNER_EMAIL));
  }

  byReferralCode(code) {
    const c = String(code || '').trim();
    return /^[A-Za-z0-9_-]{3,32}$/.test(c) ? this.q.byRef.get(c) || null : null;
  }

  /** Give the user a referral code if they have none (8 chars, unambiguous alphabet). */
  ensureReferralCode(u) {
    if (!u || u.referral_code) return u;
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let i = 0; i < 8; i++) {
      const code = Array.from(randomBytes(8), (b) => chars[b % chars.length]).join('');
      try { if (this.q.setRef.run(code, u.id).changes) break; } catch { /* collision: retry */ }
    }
    return this.byId(u.id);
  }

  create({ email, name = '', firstName = null, lastName = null, avatar = null, passwordHash = null, googleSub = null, locale = 'vi', verified = false }) {
    const t = this.now();
    const r = this.q.insert.run(randomId(12), String(email).trim().toLowerCase(), String(name).trim(), firstName, lastName, avatar,
      passwordHash, googleSub, normLocale(locale), verified ? t : null, t, t);
    return this.ensureReferralCode(this.byId(Number(r.lastInsertRowid)));
  }

  /**
   * Create or reset the local admin account (A): username "administrator", reserved address, active, admin, verified
   * (nothing to verify), no e-mail notifications, no Google link. A reset signs every existing session out.
   * Only server/create-admin.mjs calls this. Returns { user, created }.
   */
  upsertLocalAdmin(passwordHash) {
    if (!passwordHash) throw new Error('password hash required');
    const t = this.now();
    let u = this.byEmail(LOCAL_ADMIN_EMAIL);
    const created = !u;
    if (!u) u = this.create({ email: LOCAL_ADMIN_EMAIL, name: 'Administrator', passwordHash, locale: 'vi', verified: true });
    this.db.prepare(`UPDATE users SET password_hash = ?, status = 'active', role = 'admin', email_verified_at = COALESCE(email_verified_at, ?),
      email_notifications = 0, google_sub = NULL, updated_at = ? WHERE id = ?`).run(passwordHash, t, t, u.id);
    if (!created) {
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
      // the app wires users.sessions (in-process revocation also kills live access tokens); the CLI only has the DB
      if (this.sessions) this.sessions.revokeAllForUser(u.id, { reason: 'password_change' });
      else {
        ensureAuthSchema(this.db);
        this.db.prepare("UPDATE auth_families SET revoked_at = ?, revoke_reason = 'password_change' WHERE user_id = ? AND revoked_at IS NULL").run(t, u.id);
      }
    }
    return { user: this.byId(u.id), created };
  }

  setPassword(id, hash) { this.q.setPassword.run(hash, this.now(), id); }
  markVerified(id) { const t = this.now(); this.q.verify.run(t, t, id); }
  linkGoogle(id, { sub, picture, name }) { const t = this.now(); this.q.linkGoogle.run(sub, picture || null, name || '', t, t, id); }

  /** Public shape returned to the browser (a subset of the source app's /api/user/profile). */
  toPublic(u) {
    if (!u) return null;
    return {
      id: u.id,
      uid: u.uid,
      name: u.name,
      email: u.email,
      first_name: u.first_name,
      last_name: u.last_name,
      avatar: u.avatar,
      role: this.roles ? this.roles.roleOf(u) : (this.isAdmin(u) ? 'admin' : 'user'),
      status: u.status,
      locale: u.locale,
      email_verified_at: iso(u.email_verified_at),
      email_notifications: Boolean(u.email_notifications),
      has_password: Boolean(u.password_hash),
      google_linked: Boolean(u.google_sub),
      created_at: iso(u.created_at),
      updated_at: iso(u.updated_at),
      last_login_at: iso(u.last_login_at),
      country: u.country ?? null,
      phone: u.phone ?? null,
      zalo: u.zalo ?? null,
      facebook: u.facebook ?? null,
      address: u.address ?? null,
      gender: u.gender ?? null,
      birth: u.birth ?? null,
      tier: u.tier ?? null,
      referral_code: u.referral_code ?? null,
      referred_by: u.referred_by ?? null,
      telegram_id: u.telegram_id ?? null,
      telegram_username: u.telegram_username ?? null,
      two_factor_enabled: Boolean(u.two_factor_enabled),
    };
  }

  // ----- one-time tokens: "<random>.<hmac(purpose:random)>", stored as sha256 -----

  issueToken(userId, purpose, ttlMs) {
    const rand = randomId(24);
    const token = rand + '.' + hmac(this.tokenKey, purpose + ':' + rand);
    const t = this.now();
    this.q.tokIns.run(sha256(token), userId, purpose, t, t + ttlMs);
    return token;
  }

  lastTokenAt(userId, purpose) {
    return this.q.tokLast.get(userId, purpose)?.t || 0;
  }

  /** Consume a token. Returns {userId} or {error: 'invalid'|'expired'|'used', userId?}. */
  consumeToken(token, purpose) {
    const s = String(token || '');
    const i = s.indexOf('.');
    if (i < 1 || s.length > 200) return { error: 'invalid' };
    if (!safeEqual(hmac(this.tokenKey, purpose + ':' + s.slice(0, i)), s.slice(i + 1))) return { error: 'invalid' };
    const row = this.q.tokGet.get(sha256(s), purpose);
    if (!row) return { error: 'invalid' };
    if (row.used_at) return { error: 'used', userId: row.user_id };
    if (row.expires_at <= this.now()) return { error: 'expired', userId: row.user_id };
    const r = this.q.tokUse.run(this.now(), row.token_hash);
    if (!r.changes) return { error: 'used', userId: row.user_id };
    return { userId: row.user_id };
  }

  revokeTokens(userId, purpose) { this.q.tokUseAll.run(this.now(), userId, purpose); }

  // ----- sign-in tracking -----

  /** Record a sign-in; returns {newDevice, newIp, firstEver}. */
  recordSignIn(userId, { deviceId, ip }) {
    const t = this.now();
    const firstEver = this.q.devCount.get(userId).n === 0;
    const devHash = sha256('d:' + deviceId);
    const ipHash = sha256('i:' + ip);
    const newDevice = !this.q.devHas.get(userId, 'device', devHash);
    const newIp = !this.q.devHas.get(userId, 'ip', ipHash);
    this.q.devUpsert.run(userId, 'device', devHash, t, t);
    this.q.devUpsert.run(userId, 'ip', ipHash, t, t);
    this.q.loginAt.run(t, ip || null, userId);
    return { newDevice, newIp, firstEver };
  }

  sweep() { this.q.tokSweep.run(this.now() - 7 * 24 * 3600 * 1000); }
}
