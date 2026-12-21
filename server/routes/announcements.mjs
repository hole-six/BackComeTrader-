// Announcement banner ("Thông báo tổng", owner request 2026-12-03): one admin-written programme / promotion notice shown
// as a centred card (phone: bottom sheet) when people open the public site or the app, between two dates.
// Client: assets/js/announce.js + assets/css/announce.css (dismissal per id:version in localStorage; visitors close it
// once, and it reminds signed-in users once more). Admin screen: assets/js/admin/screens/announce.js.
//
//   GET    /api/public/announcement?for=visitor|user   the single current one (active, now in [starts_at, ends_at),
//                                                       audience matches, highest priority) or data:null; cached 60 s
//   GET    /api/admin/announcements                    { announcements:[…], counts:{running, scheduled, ended, off} }
//   GET    /api/admin/announcements/:id
//   POST   /api/admin/announcements                    create (JSON)
//   PUT    /api/admin/announcements/:id                edit: every save bumps `version` so people see it again
//   PATCH  /api/admin/announcements/:id/active         { active } on / off (no version bump)
//   POST   /api/admin/announcements/:id/duplicate      copy, switched off
//   DELETE /api/admin/announcements/:id
//   POST   /api/admin/announcements/image              multipart field "file": jpg / png / webp, <= 2 MB -> { url }
// Permission: campaigns.write (staff + admin, like the other promotion content). Every write is audit-logged.
import { ok, fail, HttpError } from '../lib/http.mjs';
import { readMultipart } from '../lib/multipart.mjs';
import { sniff } from '../lib/storage.mjs';
import { requireAdmin, requireUser, body, str, bool, int, idParam, iso, toMs } from '../lib/api.mjs';

export const AUDIENCES = Object.freeze(['all', 'visitors', 'users']);
const PERM = 'campaigns.write';
const IMG_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const IMG_MAX = 2 * 1024 * 1024;
const LIMITS = { title: 120, body: 2000, cta_label: 40, url: 500 };

/** CTA / body links: https://… or a site-relative path (/vi/…, not //host). No http:, javascript:, data:. */
export function safeUrl(v) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s || s.length > LIMITS.url || /[\s<>"'`\\]/.test(s)) return false;
  if (s.startsWith('/')) return !s.startsWith('//');
  return /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{2,5})?(\/[^\s]*)?$/i.test(s);
}
/** Image: only our own uploads or site assets. */
const safeImage = (v) => typeof v === 'string' && /^\/(api\/storage-file|assets)\/[\w\-./]+\.(jpe?g|png|webp)$/i.test(v) && !v.includes('..');
/** Links written in the body as [text](url). */
const bodyLinks = (b) => [...String(b).matchAll(/\[[^\]\n]*\]\(([^)\n]*)\)/g)].map((m) => m[1]);

export function statusOf(a, now) {
  if (!a.active) return 'off';
  if (now < a.starts_at) return 'scheduled';
  if (now >= a.ends_at) return 'ended';
  return 'running';
}

export function registerAnnouncementRoutes(route, app) {
  const { db, audit } = app;
  db.exec(`CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    image_url TEXT,
    cta_label TEXT,
    cta_url TEXT,
    audience TEXT NOT NULL DEFAULT 'all',
    starts_at INTEGER NOT NULL,
    ends_at INTEGER NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    priority INTEGER NOT NULL DEFAULT 0,
    version INTEGER NOT NULL DEFAULT 1,
    created_by INTEGER,
    updated_by INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS announcements_window ON announcements(active, starts_at, ends_at);`);
  const columns = new Set(db.prepare('PRAGMA table_info(announcements)').all().map(column => column.name));
  if (!columns.has('push_mode')) db.exec("ALTER TABLE announcements ADD COLUMN push_mode TEXT NOT NULL DEFAULT 'off'");
  if (!columns.has('push_topic')) db.exec("ALTER TABLE announcements ADD COLUMN push_topic TEXT NOT NULL DEFAULT 'announcement'");
  const P = (s) => db.prepare(s);
  const log = (ctx, me, action, id, payload) => audit.log(me, action, { targetType: 'announcement', targetId: id, payload, ip: ctx.ip });
  const get = (id) => P('SELECT * FROM announcements WHERE id = ?').get(id);

  const publicShape = (a) => ({
    id: a.id, version: a.version, key: `${a.id}:${a.version}`, title: a.title, body: a.body, image: a.image_url || null,
    cta_label: a.cta_url ? a.cta_label : null, cta_url: a.cta_url || null, audience: a.audience,
    starts_at: a.starts_at, ends_at: a.ends_at,
  });
  const adminShape = (a) => ({
    ...publicShape(a), active: Boolean(a.active), priority: a.priority, status: statusOf(a, app.now()),
    push_mode: a.push_mode, push_topic: a.push_topic, push_stats: app.pwaPush?.stats(a.id) || null,
    created_by: a.created_by, updated_by: a.updated_by, created_at: iso(a.created_at), updated_at: iso(a.updated_at),
  });

  /** Validate a create / edit body. `prev` = the row being edited (partial bodies keep its values). */
  function clean(b, prev = null) {
    const has = (k) => Object.prototype.hasOwnProperty.call(b, k);
    const pick = (k, d) => (has(k) ? b[k] : prev ? prev[k] : d);
    const e = {};
    const title = str(pick('title', ''));
    if (!title) e.title = ['required']; else if (title.length > LIMITS.title) e.title = ['too_long'];
    const text = String(pick('body', '') ?? '').replace(/\r\n?/g, '\n').trim();
    if (text.length > LIMITS.body) e.body = ['too_long'];
    else if (bodyLinks(text).some((u) => !safeUrl(u))) e.body = ['invalid_link'];
    let image = pick('image_url', prev ? prev.image_url : null);
    if (has('image') && !has('image_url')) image = b.image;
    image = image ? str(image) : null;
    if (image && !safeImage(image)) e.image_url = ['invalid'];
    const ctaUrl = str(pick('cta_url', '')) || null;
    const ctaLabel = str(pick('cta_label', '')) || null;
    if (ctaUrl && !safeUrl(ctaUrl)) e.cta_url = ['invalid'];
    if (ctaUrl && !ctaLabel) e.cta_label = ['required'];
    if (ctaLabel && !ctaUrl) e.cta_url = ['required'];
    if (ctaLabel && ctaLabel.length > LIMITS.cta_label) e.cta_label = ['too_long'];
    const audience = str(pick('audience', 'all')) || 'all';
    if (!AUDIENCES.includes(audience)) e.audience = ['invalid'];
    const pushMode = pick('push_mode', 'off');
    const pushTopic = pick('push_topic', 'announcement');
    if (!['off', 'once', 'daily', 'weekly'].includes(pushMode) || (audience === 'visitors' && pushMode !== 'off')) e.push_mode = ['invalid'];
    if (!['announcement', 'partner'].includes(pushTopic)) e.push_topic = ['invalid'];
    const startsAt = toMs(pick('starts_at', null));
    const endsAt = toMs(pick('ends_at', null));
    if (startsAt == null) e.starts_at = ['required'];
    if (endsAt == null) e.ends_at = ['required'];
    else if (startsAt != null && endsAt <= startsAt) e.ends_at = ['before_start'];
    const pr = pick('priority', 0);
    const priority = pr === '' || pr == null ? 0 : int(pr, NaN);
    if (!Number.isInteger(priority) || priority < -1000 || priority > 1000) e.priority = ['invalid'];
    if (Object.keys(e).length) throw new HttpError(422, 'validation_failed', { errors: e });
    return {
      title, body: text, image_url: image, cta_label: ctaUrl ? ctaLabel : null, cta_url: ctaUrl, audience,
      starts_at: startsAt, ends_at: endsAt, active: bool(pick('active', true)) ? 1 : 0, priority, pushMode, pushTopic,
    };
  }

  // ---------------------------------------------------------------------------------------------- public
  route('GET', '/api/public/announcement', (ctx) => {
    const who = ctx.url.searchParams.get('for');
    const aud = who === 'user' ? ['all', 'users'] : who === 'visitor' ? ['all', 'visitors'] : AUDIENCES;
    const t = app.now();
    const row = P(`SELECT * FROM announcements WHERE active = 1 AND starts_at <= ? AND ends_at > ?
      AND audience IN (${aud.map(() => '?').join(',')}) ORDER BY priority DESC, starts_at DESC, id DESC LIMIT 1`).get(t, t, ...aud);
    ctx.res.setHeader('Cache-Control', 'public, max-age=60');
    ok(ctx.res, row ? publicShape(row) : null);
  });

  route('GET', '/api/user/announcements', (ctx) => {
    requireUser(ctx);
    const now = app.now();
    const rows = P(`SELECT * FROM announcements WHERE active=1 AND starts_at<=? AND ends_at>?
      AND audience IN ('all','users') ORDER BY priority DESC, starts_at DESC, id DESC LIMIT 100`).all(now, now);
    ok(ctx.res, { announcements: rows.map(publicShape) });
  });

  // ---------------------------------------------------------------------------------------------- admin
  route('GET', '/api/admin/announcements', (ctx) => {
    requireAdmin(app, ctx, PERM);
    const rows = P('SELECT * FROM announcements ORDER BY id DESC').all().map(adminShape);
    const counts = { running: 0, scheduled: 0, ended: 0, off: 0 };
    for (const r of rows) counts[r.status]++;
    // the one visitors / users get right now (several may run at once; the highest priority wins)
    const t = app.now();
    const live = (aud) => P(`SELECT id FROM announcements WHERE active = 1 AND starts_at <= ? AND ends_at > ? AND audience IN (${aud.map(() => '?').join(',')})
      ORDER BY priority DESC, starts_at DESC, id DESC LIMIT 1`).get(t, t, ...aud)?.id ?? null;
    ok(ctx.res, { announcements: rows, counts, showing: { visitors: live(['all', 'visitors']), users: live(['all', 'users']) }, now: t });
  });

  route('GET', '/api/admin/announcements/:id', (ctx) => {
    requireAdmin(app, ctx, PERM);
    const a = get(idParam(ctx));
    if (!a) return fail(ctx.res, 404, 'not_found');
    ok(ctx.res, adminShape(a));
  });

  route('POST', '/api/admin/announcements/image', async (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const { files } = await readMultipart(ctx.req, IMG_MAX + 64 * 1024);
    const f = files.find((x) => x.field === 'file' || x.field === 'image');
    if (!f || !f.data.length) throw new HttpError(422, 'validation_failed', { errors: { file: ['required'] } });
    if (f.data.length > IMG_MAX) throw new HttpError(413, 'payload_too_large', { errors: { file: ['too_large'] } });
    const t = sniff(f.data);
    if (!t || !IMG_TYPES.includes(t.mime)) throw new HttpError(415, 'unsupported_media_type', { errors: { file: ['type'] } });
    const saved = app.storage.save(f.data, { kinds: ['image'], maxBytes: IMG_MAX, folder: 'announcements', ownerId: me.id });
    log(ctx, me, 'announcement.image', null, { path: saved.path, size: saved.size, mime: saved.mime });
    ok(ctx.res, saved, 'created', 201);
  });

  route('POST', '/api/admin/announcements', async (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const v = clean(await body(ctx));
    const t = app.now();
    const id = Number(P(`INSERT INTO announcements (title, body, image_url, cta_label, cta_url, audience, starts_at, ends_at, active, priority, push_mode, push_topic, version, created_by, updated_by, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?,?)`).run(v.title, v.body, v.image_url, v.cta_label, v.cta_url, v.audience, v.starts_at, v.ends_at, v.active, v.priority, v.pushMode, v.pushTopic, me.id, me.id, t, t).lastInsertRowid);
    log(ctx, me, 'announcement.create', id, { title: v.title, audience: v.audience, starts_at: v.starts_at, ends_at: v.ends_at, active: Boolean(v.active), push_mode: v.pushMode, push_topic: v.pushTopic });
    ok(ctx.res, adminShape(get(id)), 'created', 201);
  });

  route('PUT', '/api/admin/announcements/:id', async (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const id = idParam(ctx);
    const prev = get(id);
    if (!prev) return fail(ctx.res, 404, 'not_found');
    const v = clean(await body(ctx), prev);
    P(`UPDATE announcements SET title = ?, body = ?, image_url = ?, cta_label = ?, cta_url = ?, audience = ?, starts_at = ?, ends_at = ?, active = ?, priority = ?,
      push_mode = ?, push_topic = ?, version = version + 1, updated_by = ?, updated_at = ? WHERE id = ?`).run(v.title, v.body, v.image_url, v.cta_label, v.cta_url, v.audience, v.starts_at, v.ends_at, v.active, v.priority, v.pushMode, v.pushTopic, me.id, app.now(), id);
    log(ctx, me, 'announcement.update', id, { title: v.title, version: prev.version + 1, audience: v.audience, starts_at: v.starts_at, ends_at: v.ends_at, active: Boolean(v.active), push_mode: v.pushMode, push_topic: v.pushTopic });
    ok(ctx.res, adminShape(get(id)), 'updated');
  });

  route('PATCH', '/api/admin/announcements/:id/active', async (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const id = idParam(ctx);
    const b = await body(ctx);
    if (!get(id)) return fail(ctx.res, 404, 'not_found');
    if (typeof b.active !== 'boolean') throw new HttpError(422, 'validation_failed', { errors: { active: ['required'] } });
    P('UPDATE announcements SET active = ?, updated_by = ?, updated_at = ? WHERE id = ?').run(b.active ? 1 : 0, me.id, app.now(), id);
    log(ctx, me, b.active ? 'announcement.on' : 'announcement.off', id, null);
    ok(ctx.res, adminShape(get(id)), 'updated');
  });

  route('POST', '/api/admin/announcements/:id/duplicate', (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const a = get(idParam(ctx));
    if (!a) return fail(ctx.res, 404, 'not_found');
    const t = app.now();
    const title = `${a.title} (bản sao)`.slice(0, LIMITS.title);
    const id = Number(P(`INSERT INTO announcements (title, body, image_url, cta_label, cta_url, audience, starts_at, ends_at, active, priority, version, created_by, updated_by, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,0,?,1,?,?,?,?)`).run(title, a.body, a.image_url, a.cta_label, a.cta_url, a.audience, a.starts_at, a.ends_at, a.priority, me.id, me.id, t, t).lastInsertRowid);
    log(ctx, me, 'announcement.duplicate', id, { from: a.id });
    ok(ctx.res, adminShape(get(id)), 'created', 201);
  });

  route('DELETE', '/api/admin/announcements/:id', (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const a = get(idParam(ctx));
    if (!a) return fail(ctx.res, 404, 'not_found');
    P('DELETE FROM announcements WHERE id = ?').run(a.id);
    log(ctx, me, 'announcement.delete', a.id, { title: a.title });
    ok(ctx.res, null, 'deleted');
  });
}
