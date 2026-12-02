// Route helpers shared by the user and admin routers: auth guards, body parsing, pagination, validation, limits.
import { HttpError, readJson } from './http.mjs';

export const iso = (ms) => (ms ? new Date(Number(ms)).toISOString() : null);
export const MIN = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

/** The signed-in, active user or 401. */
export function requireUser(ctx) {
  const u = ctx.user();
  if (!u) throw new HttpError(401, 'unauthenticated');
  return u;
}

/** A verified user (the source sends unverified users to /verify-email before any money feature). */
export function requireVerified(ctx) {
  const u = requireUser(ctx);
  if (!u.email_verified_at) throw new HttpError(403, 'email_not_verified');
  return u;
}

/**
 * Admin guard: 401 without a session, 403 without the permission.
 * With ADMIN_REQUIRE_2FA=true every staff/editor/admin must have TOTP enabled (403 two_factor_setup_required).
 */
export function requireAdmin(app, ctx, perm) {
  const u = requireUser(ctx);
  if (!app.roles.can(u, 'admin.access') || !app.roles.can(u, perm)) {
    throw new HttpError(403, perm.startsWith('root') || ['wallets.adjust', 'affiliate.import', 'payouts.approve', 'users.root', 'users.roles'].includes(perm)
      ? 'root_admin_only' : 'forbidden');
  }
  if (app.config.adminRequire2fa && !u.two_factor_enabled) throw new HttpError(403, 'two_factor_setup_required');
  return u;
}

/** JSON object body (default 64 KB). Arrays and scalars are 400. */
export async function body(ctx, limit = 64 * 1024) {
  const b = await readJson(ctx.req, limit);
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw new HttpError(400, 'badBody');
  return b;
}

/** Throws 422 when `errors` has keys. */
export function assertValid(errors, message = 'validation_failed') {
  if (Object.keys(errors).length) throw new HttpError(422, message, { errors });
}

export const str = (v) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
export const optStr = (v) => (v === null || v === undefined || (typeof v === 'string' && v.trim() === '') ? null : str(v));
export const bool = (v) => v === true || v === 1 || v === '1' || v === 'true' || v === 'on';
export const int = (v, d = null) => {
  if (v === null || v === undefined || v === '') return d;
  const n = Number(v);
  return Number.isInteger(n) ? n : d;
};
export const numOr = (v, d = null) => {
  if (v === null || v === undefined || v === '') return d;
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

/** Parse a positive integer route param or 404. */
export function idParam(ctx, name = 'id') {
  const v = ctx.params?.[name];
  if (!/^\d{1,12}$/.test(String(v))) throw new HttpError(404, 'not_found');
  return Number(v);
}

/** Pagination from the query string: page (1..), per_page (1..max). */
export function pageParams(q, { perPage = 15, max = 200 } = {}) {
  const page = Math.max(1, int(q.get('page'), 1) || 1);
  const pp = Math.min(max, Math.max(1, int(q.get('per_page'), perPage) || perPage));
  return { page, perPage: pp, offset: (page - 1) * pp };
}

/** The source pagination object (both last_page and total_pages spellings, plus Laravel-style links). */
export function pageInfo(total, page, perPage, count) {
  const last = Math.max(1, Math.ceil(total / perPage));
  return {
    total, count: count ?? Math.max(0, Math.min(perPage, total - (page - 1) * perPage)), per_page: perPage,
    current_page: page, last_page: last, total_pages: last,
    links: { next: page < last ? page + 1 : null, prev: page > 1 ? page - 1 : null },
  };
}

/** Rate limit or 429 with Retry-After. */
export function limit(app, key, n, windowMs) {
  const r = app.limiter.hit(key, n, windowMs);
  if (!r.allowed) throw new HttpError(429, 'too_many_requests', { headers: { 'Retry-After': String(r.retryAfter) }, data: { retry_after: r.retryAfter } });
}

/** YYYY-MM-DD or null. */
export function dateStr(v) {
  const s = str(v);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s + 'T00:00:00Z');
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s;
}

/** Parse a date/datetime string to ms (UTC when no zone is given) or null. */
export function toMs(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = str(v);
  const norm = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}(:\d{2})?)?$/.test(s) ? s.replace(' ', 'T') + (s.length === 10 ? 'T00:00:00Z' : 'Z') : s;
  const t = Date.parse(norm);
  return Number.isNaN(t) ? null : t;
}

export const SLUG_RE = /^[a-z0-9-]+$/;
export function slugify(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120) || 'item';
}

/** Build "col LIKE ?" OR-clauses for a search term. */
export function likeClause(cols, q) {
  const term = `%${String(q).replace(/[%_\\]/g, (c) => '\\' + c)}%`;
  return { sql: '(' + cols.map((c) => `${c} LIKE ? ESCAPE '\\'`).join(' OR ') + ')', args: cols.map(() => term) };
}

export function json(v, d = null) {
  if (v == null) return d;
  try { return JSON.parse(v); } catch { return d; }
}
