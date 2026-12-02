// Sign-in state: a short-lived signed ACCESS cookie + a long-lived rotating opaque REFRESH cookie (docs/BACKEND.md "Sessions").
//
//  access  (__Host-bct_at): "a1.<userId>.<familyId>.<issuedMs>.<expiresMs>.<persistent>" + HMAC. About 15 min, verified
//          with no DB hit (HMAC + expiry + an in-memory list of families revoked in the last ACCESS_TTL).
//  refresh (__Host-bct_rt): "<familyId>.<secret>" + HMAC. Stored only as a SHA-256 hash in auth_families (one row per
//          signed-in device = token family). Every use rotates it (new secret, row keeps current + previous hash).
//          Presenting an older token of a live family = theft: the whole family is revoked. 365 days sliding when
//          "remember me" is on, otherwise a browser-session cookie with a 1-day sliding server-side expiry.
//  legacy  (__Host-bct_sid): the v1 opaque session (table sessions). Still accepted once and migrated to a family.
//
// resolve() (used by ctx.session()) refreshes transparently: an expired access token + a valid refresh token issues a
// new pair on the same response. peek() (GET /api/auth/check, nginx auth_request) never writes cookies or rotates.
import { randomId, sha256, sign, unsign } from './crypto.mjs';
import { serializeCookie, addCookie } from './http.mjs';

const DAY = 24 * 3600 * 1000;
export const ACCESS_TTL_MS = 15 * 60 * 1000;
export const REFRESH_TTL_MS = 365 * DAY;
export const SHORT_TTL_MS = DAY; // "remember me" off: browser-session cookies, 1 day sliding server-side
export const SESSION_TTL_MS = REFRESH_TTL_MS; // kept for older imports
/** A rotated-out refresh token still works for this long (parallel tabs / requests racing the same refresh). */
export const ROTATE_GRACE_MS = 30 * 1000;
const LEGACY_SESSION_TTL_MS = 30 * DAY;

/** The token-family table. Created here (idempotent) so the migration chain stays untouched by this feature. */
export function ensureAuthSchema(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS auth_families (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL,
    prev_hash TEXT,
    rotated_at INTEGER,
    created_at INTEGER NOT NULL,
    last_used_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    persistent INTEGER NOT NULL DEFAULT 1,
    ip TEXT,
    country TEXT,
    user_agent TEXT,
    revoked_at INTEGER,
    revoke_reason TEXT
  );
  CREATE INDEX IF NOT EXISTS auth_families_user ON auth_families(user_id);
  CREATE INDEX IF NOT EXISTS auth_families_expires ON auth_families(expires_at);`);
}

const countryOf = (req) => {
  const h = req && req.headers ? req.headers : {};
  const c = String(h['cf-ipcountry'] || h['x-country-code'] || h['x-geoip-country'] || '').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(c) && c !== 'XX' ? c : null;
};

export class Sessions {
  constructor({ db, key, accessKey = null, secure, now = Date.now, accessTtlMs = ACCESS_TTL_MS, log = null }) {
    this.db = db;
    this.key = key; // refresh + legacy cookie signatures
    this.accessKey = accessKey || key;
    this.secure = secure;
    this.now = now;
    this.log = log;
    this.accessTtlMs = Math.max(5_000, Number(accessTtlMs) || ACCESS_TTL_MS);
    const p = secure ? '__Host-' : '';
    this.accessCookie = p + 'bct_at';
    this.refreshCookie = p + 'bct_rt';
    this.legacyCookie = p + 'bct_sid';
    this.cookieName = this.refreshCookie;
    this.revoked = new Map(); // familyId -> time after which its access tokens have expired anyway
    ensureAuthSchema(db);
    this.q = {
      insert: db.prepare(`INSERT INTO auth_families (id, user_id, token_hash, created_at, last_used_at, expires_at, persistent, ip, country, user_agent)
        VALUES (?,?,?,?,?,?,?,?,?,?)`),
      get: db.prepare('SELECT * FROM auth_families WHERE id = ?'),
      rotate: db.prepare('UPDATE auth_families SET token_hash = ?, prev_hash = ?, rotated_at = ?, last_used_at = ?, expires_at = ?, ip = COALESCE(?, ip), country = COALESCE(?, country) WHERE id = ? AND token_hash = ?'),
      touch: db.prepare('UPDATE auth_families SET last_used_at = ? WHERE id = ?'),
      revoke: db.prepare('UPDATE auth_families SET revoked_at = ?, revoke_reason = ? WHERE id = ? AND revoked_at IS NULL'),
      liveOfUser: db.prepare('SELECT id FROM auth_families WHERE user_id = ? AND revoked_at IS NULL'),
      revokeUser: db.prepare('UPDATE auth_families SET revoked_at = ?, revoke_reason = ? WHERE user_id = ? AND revoked_at IS NULL'),
      list: db.prepare('SELECT * FROM auth_families WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY last_used_at DESC'),
      sweep: db.prepare('DELETE FROM auth_families WHERE expires_at <= ? OR (revoked_at IS NOT NULL AND revoked_at <= ?)'),
      legacyGet: db.prepare('SELECT * FROM sessions WHERE id_hash = ?'),
      legacyDel: db.prepare('DELETE FROM sessions WHERE id_hash = ?'),
      legacyDelUser: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
      legacySweep: db.prepare('DELETE FROM sessions WHERE expires_at <= ?'),
    };
  }

  ttl(persistent) {
    return persistent ? REFRESH_TTL_MS : SHORT_TTL_MS;
  }

  // ------------------------------------------------------------------------------------------------ cookies
  cookieOpts(maxAgeMs, persistent) {
    return { maxAge: persistent ? maxAgeMs / 1000 : undefined, secure: this.secure, sameSite: 'Lax', path: '/' };
  }

  issueAccess(res, userId, familyId, persistent) {
    const t = this.now();
    const value = ['a1', userId, familyId, t, t + this.accessTtlMs, persistent ? 1 : 0].join('.');
    addCookie(res, serializeCookie(this.accessCookie, sign(this.accessKey, value), this.cookieOpts(this.accessTtlMs, persistent)));
  }

  setRefresh(res, familyId, secret, persistent) {
    addCookie(res, serializeCookie(this.refreshCookie, sign(this.key, `${familyId}.${secret}`), this.cookieOpts(this.ttl(persistent), persistent)));
  }

  clearCookie(res) {
    for (const name of [this.accessCookie, this.refreshCookie, this.legacyCookie]) {
      addCookie(res, serializeCookie(name, '', { maxAge: 0, secure: this.secure, path: '/' }));
    }
  }

  // ------------------------------------------------------------------------------------------------ parse
  /** Verify the access cookie: HMAC + expiry + not revoked in this process. No DB access. */
  readAccess(cookies) {
    const raw = cookies && cookies[this.accessCookie];
    if (!raw) return null;
    const v = unsign(this.accessKey, raw);
    if (!v) return null;
    const [ver, uid, fid, iat, exp, p] = v.split('.');
    if (ver !== 'a1') return null;
    const t = this.now();
    if (!(Number(exp) > t) || this.isRevoked(fid)) return null;
    return { user_id: Number(uid), family_id: fid, persistent: p === '1', issued_at: Number(iat), access_expires_at: Number(exp), via: 'access' };
  }

  readRefresh(cookies) {
    const raw = cookies && cookies[this.refreshCookie];
    if (!raw) return null;
    const v = unsign(this.key, raw);
    if (!v) return null;
    const i = v.indexOf('.');
    if (i < 1) return null;
    return { familyId: v.slice(0, i), hash: sha256(v) };
  }

  isRevoked(fid) {
    const until = this.revoked.get(fid);
    if (until === undefined) return false;
    if (until <= this.now()) { this.revoked.delete(fid); return false; }
    return true;
  }

  markRevoked(fid) {
    this.revoked.set(fid, this.now() + this.accessTtlMs + 60_000);
  }

  shape(row, via) {
    return { user_id: row.user_id, family_id: row.id, persistent: Boolean(row.persistent), via };
  }

  // ------------------------------------------------------------------------------------------------ lifecycle
  /** Start a new token family (one per sign-in / device) and set both cookies. Returns the family id. */
  create(res, userId, { persistent = true, ip = null, userAgent = null, country = null } = {}) {
    const fid = randomId(18);
    const secret = randomId(32);
    const t = this.now();
    this.q.insert.run(fid, userId, sha256(`${fid}.${secret}`), t, t, t + this.ttl(persistent), persistent ? 1 : 0, ip, country, String(userAgent || '').slice(0, 300));
    if (res) {
      this.setRefresh(res, fid, secret, persistent);
      this.issueAccess(res, userId, fid, persistent);
    }
    return fid;
  }

  /**
   * Rotate the refresh token: the current token gets a new pair; the token rotated out less than ROTATE_GRACE_MS ago
   * gets a new access token only (parallel requests); anything else on a live family is reuse and revokes it.
   */
  refresh(req, res, cookies, meta = {}) {
    const r = this.readRefresh(cookies);
    if (!r) return null;
    const row = this.q.get.get(r.familyId);
    const t = this.now();
    if (!row || row.revoked_at || row.expires_at <= t) { this.clearCookie(res); return null; }
    const persistent = Boolean(row.persistent);
    if (r.hash === row.token_hash) {
      const secret = randomId(32);
      const next = sha256(`${row.id}.${secret}`);
      const changed = this.q.rotate.run(next, row.token_hash, t, t, t + this.ttl(persistent), meta.ip || null, countryOf(req), row.id, row.token_hash).changes;
      if (!changed) return null;
      this.setRefresh(res, row.id, secret, persistent);
      this.issueAccess(res, row.user_id, row.id, persistent);
      return this.shape(row, 'refresh');
    }
    if (row.prev_hash && r.hash === row.prev_hash && t - (row.rotated_at || 0) <= ROTATE_GRACE_MS) {
      this.issueAccess(res, row.user_id, row.id, persistent);
      return this.shape(row, 'refresh-grace');
    }
    this.revokeFamily(row.id, 'reuse');
    this.log?.warn?.(`[auth] refresh token reuse: family ${row.id} of user ${row.user_id} revoked`);
    this.clearCookie(res);
    return null;
  }

  /** Read-only check of a refresh token (no rotation, no cookies): used where a response cannot carry cookies. */
  peekRefresh(cookies) {
    const r = this.readRefresh(cookies);
    if (!r) return null;
    const row = this.q.get.get(r.familyId);
    const t = this.now();
    if (!row || row.revoked_at || row.expires_at <= t) return null;
    if (r.hash === row.token_hash || (row.prev_hash && r.hash === row.prev_hash && t - (row.rotated_at || 0) <= ROTATE_GRACE_MS)) return this.shape(row, 'refresh-peek');
    return null;
  }

  legacyRow(cookies) {
    const raw = cookies && cookies[this.legacyCookie];
    if (!raw) return null;
    const id = unsign(this.key, raw);
    if (!id) return null;
    const row = this.q.legacyGet.get(sha256(id));
    if (!row) return null;
    if (row.expires_at <= this.now()) { this.q.legacyDel.run(row.id_hash); return null; }
    return row;
  }

  /** Migrate a v1 session cookie: a new family with the same persistence, the old row and cookie are dropped. */
  migrateLegacy(req, res, cookies, meta = {}) {
    const row = this.legacyRow(cookies);
    if (!row) return null;
    this.q.legacyDel.run(row.id_hash);
    const persistent = Boolean(row.persistent);
    const fid = this.create(res, row.user_id, { persistent, ip: meta.ip || row.ip, userAgent: (req && req.headers && req.headers['user-agent']) || row.user_agent, country: countryOf(req) });
    addCookie(res, serializeCookie(this.legacyCookie, '', { maxAge: 0, secure: this.secure, path: '/' }));
    return { user_id: row.user_id, family_id: fid, persistent, via: 'legacy' };
  }

  /**
   * The signed-in session for a request, or null. With `res`, an expired access token is refreshed transparently
   * (new cookies on this response) and a legacy session is migrated; without `res` nothing is written (peek).
   * The returned object keeps the v1 fields (rawId, id_hash) so existing callers keep working.
   */
  resolve(req, res, cookies, meta = {}) {
    let s = this.readAccess(cookies);
    if (!s && res) s = this.refresh(req, res, cookies, meta) || this.migrateLegacy(req, res, cookies, meta);
    if (!s && !res) s = this.peek(cookies);
    if (s) { s.rawId = s.family_id; s.id_hash = s.family_id; }
    return s;
  }

  /** No writes at all: access token, else a valid refresh token, else a valid legacy session. */
  peek(cookies) {
    const s = this.readAccess(cookies) || this.peekRefresh(cookies);
    if (s) return s;
    const row = this.legacyRow(cookies);
    return row ? { user_id: row.user_id, family_id: null, persistent: Boolean(row.persistent), via: 'legacy-peek' } : null;
  }

  /** Sign this browser out: revoke the family its cookies belong to and drop a legacy session. No cookies written. */
  logout(cookies, reason = 'logout') {
    const s = this.readAccess(cookies) || this.peekRefresh(cookies);
    let n = s ? this.revokeFamily(s.family_id, reason) : 0;
    const r = this.readRefresh(cookies);
    if (r && (!s || r.familyId !== s.family_id)) {
      const row = this.q.get.get(r.familyId);
      if (row && (row.token_hash === r.hash || row.prev_hash === r.hash)) n += this.revokeFamily(row.id, reason);
    }
    const leg = this.legacyRow(cookies);
    if (leg) this.q.legacyDel.run(leg.id_hash);
    return n;
  }

  revokeFamily(fid, reason = 'logout') {
    if (!fid) return 0;
    this.markRevoked(fid);
    return this.q.revoke.run(this.now(), reason, fid).changes;
  }

  /** v1 name: revoke by the id the session object carries (family id). */
  destroy(rawId, reason = 'logout') {
    return this.revokeFamily(rawId, reason);
  }

  /** Revoke every family of a user (password change / reset, ban, admin action), optionally keeping one. */
  revokeAllForUser(userId, { reason = 'revoke_all', except = null } = {}) {
    let n = 0;
    for (const { id } of this.q.liveOfUser.all(userId)) {
      if (id === except) continue;
      n += this.revokeFamily(id, reason);
    }
    this.q.legacyDelUser.run(userId);
    return n;
  }

  destroyAllForUser(userId, reason = 'revoke_all') {
    return this.revokeAllForUser(userId, { reason });
  }

  /** Active families (devices) of a user, newest use first. */
  list(userId) {
    return this.q.list.all(userId, this.now());
  }

  get(fid) {
    return fid ? this.q.get.get(fid) : null;
  }

  sweep() {
    const t = this.now();
    this.q.sweep.run(t, t - 30 * DAY); // revoked rows are kept 30 days (reuse of a revoked family stays a no-op)
    this.q.legacySweep.run(t);
    for (const [fid, until] of this.revoked) if (until <= t) this.revoked.delete(fid);
  }
}

export { LEGACY_SESSION_TTL_MS, countryOf };
