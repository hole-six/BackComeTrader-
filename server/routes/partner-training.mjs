import { pipeline } from 'node:stream/promises';
import { HttpError, fail, ok } from '../lib/http.mjs';
import { assertValid, body, idParam, int, iso, requireAdmin, requireUser, str } from '../lib/api.mjs';
import { readMultipart } from '../lib/multipart.mjs';
import { sniff } from '../lib/storage.mjs';
import { tx } from '../lib/db.mjs';
import { BOT_EA_BROKERS } from './bot-ea.mjs';
import { youtubeId } from '../lib/indicator-links.mjs';
import { isLang } from '../lib/langs.mjs';

const MAX_BYTES = 100 * 1024 * 1024;
const VISIBILITY = 'partner_training';
const USER = '/api/user/partner-training';
const ADMIN = '/api/admin/partner-training';

function videoFields(input, previous = {}) {
  const title = str(input.title ?? previous.title);
  const description = str(input.description ?? previous.description);
  const broker = str(input.broker ?? previous.broker);
  const language = str(input.language ?? previous.language ?? 'vi');
  const sortOrder = int(input.sort_order ?? previous.sort_order ?? 0);
  const errors = {};
  if (!title || title.length > 160) errors.title = [title ? 'too_long' : 'required'];
  if (description.length > 2500) errors.description = ['too_long'];
  if (broker && !BOT_EA_BROKERS.includes(broker)) errors.broker = ['invalid'];
  if (!isLang(language)) errors.language = ['invalid'];
  if (sortOrder === null || sortOrder < 0 || sortOrder > 9999) errors.sort_order = ['invalid'];
  if ('published' in input && typeof input.published !== 'boolean') errors.published = ['invalid'];
  assertValid(errors);
  return [title, description, broker, language, sortOrder];
}

function byteRange(header, size) {
  if (!header) return [0, size - 1];
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const endValue = match[2] ? Number(match[2]) : size - 1;
  if (!match[1] && !endValue) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - endValue);
  const end = match[1] ? Math.min(size - 1, endValue) : size - 1;
  return Number.isSafeInteger(start) && Number.isSafeInteger(endValue) && start <= end ? [start, end] : null;
}

export function registerPartnerTrainingRoutes(route, app) {
  const { db, storage } = app;
  const list = (published) => db.prepare(`SELECT * FROM partner_training_videos
    ${published ? 'WHERE published = 1' : ''} ORDER BY sort_order, id DESC`).all();
  const find = db.prepare('SELECT * FROM partner_training_videos WHERE id = ?');
  const log = (ctx, admin, action, id) => app.audit.log(admin, `partner_training.${action}`, {
    targetType: 'partner_training_video', targetId: id, ip: ctx.ip,
  });
  const eligible = (ctx) => app.botEa.trainingAccess(requireUser(ctx));
  const shape = (video, admin = false) => ({
    id: video.id, title: video.title, description: video.description, broker: video.broker,
    language: video.language, sort_order: video.sort_order, published: Boolean(video.published),
    updated_at: iso(video.updated_at), youtube_id: video.youtube_id || '',
    video_url: video.youtube_id ? '' : `${admin ? ADMIN : USER}/${video.id}/video`,
  });
  const youtube = (value) => {
    const id = youtubeId(value);
    if (id === null) throw new HttpError(422, 'validation_failed', { errors: { youtube: ['invalid'] } });
    return id;
  };

  async function sendVideo(ctx, video) {
    const meta = video?.video_path && storage.meta(video.video_path, VISIBILITY);
    if (!meta) return fail(ctx.res, 404, 'not_found');
    const range = byteRange(ctx.req.headers.range, meta.size);
    if (!range) return fail(ctx.res, 416, 'range_not_satisfiable', null, null, { 'Content-Range': `bytes */${meta.size}` });
    const [start, end] = range;
    const stream = storage.open(video.video_path, start, end);
    if (!stream) return fail(ctx.res, 404, 'not_found');
    const partial = Boolean(ctx.req.headers.range);
    ctx.res.writeHead(partial ? 206 : 200, {
      'Content-Type': meta.mime, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-store',
      ...(partial ? { 'Content-Range': `bytes ${start}-${end}/${meta.size}` } : {}),
    });
    if (ctx.req.method === 'HEAD') {
      stream.destroy();
      return ctx.res.end();
    }
    await pipeline(stream, ctx.res);
  }

  route('GET', USER, (ctx) => {
    const allowed = eligible(ctx);
    ctx.res.setHeader('Cache-Control', 'no-store');
    ok(ctx.res, { eligible: allowed, videos: allowed ? list(true).map((v) => shape(v)) : [] });
  });
  route('GET', USER + '/:id/video', (ctx) => {
    if (!eligible(ctx)) return fail(ctx.res, 403, 'partner_training_locked');
    const video = find.get(idParam(ctx));
    return sendVideo(ctx, video?.published ? video : null);
  });
  route('GET', ADMIN, (ctx) => {
    requireAdmin(app, ctx, 'settings.read');
    ok(ctx.res, { videos: list(false).map((v) => shape(v, true)), max_bytes: MAX_BYTES });
  });
  route('GET', ADMIN + '/:id/video', (ctx) => {
    requireAdmin(app, ctx, 'settings.read');
    return sendVideo(ctx, find.get(idParam(ctx)));
  });
  route('POST', ADMIN, async (ctx) => {
    const admin = requireAdmin(app, ctx, 'settings.write');
    const { fields, files } = await readMultipart(ctx.req, MAX_BYTES + 64 * 1024);
    const values = videoFields(fields);
    const ytId = youtube(fields.youtube);
    const file = files.length === 1 && files[0].field === 'video' && files[0].data.length ? files[0] : null;
    if (ytId && file) throw new HttpError(422, 'validation_failed', { errors: { youtube: ['choose_one'] } });
    if (ytId) {
      const now = app.now();
      const newId = Number(db.prepare(`INSERT INTO partner_training_videos
        (title, description, broker, language, sort_order, youtube_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)`)
        .run(...values, ytId, now, now).lastInsertRowid);
      log(ctx, admin, 'create', newId);
      return ok(ctx.res, shape(find.get(newId), true), 'created', 201);
    }
    if (!file) throw new HttpError(422, 'validation_failed', { errors: { video: ['required'] } });
    if (sniff(file.data)?.mime !== 'video/mp4') throw new HttpError(415, 'unsupported_media_type');
    let saved;
    let id;
    try {
      id = tx(db, () => {
        saved = storage.save(file.data, { kinds: ['video'], maxBytes: MAX_BYTES, folder: 'partner-training', visibility: VISIBILITY });
        const now = app.now();
        return Number(db.prepare(`INSERT INTO partner_training_videos
          (title, description, broker, language, sort_order, video_path, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)`)
          .run(...values, saved.path, now, now).lastInsertRowid);
      });
    } catch (error) {
      if (saved) storage.removeBytes(saved.path);
      throw error;
    }
    log(ctx, admin, 'create', id);
    ok(ctx.res, shape(find.get(id), true), 'created', 201);
  });
  route('PUT', ADMIN + '/:id', async (ctx) => {
    const admin = requireAdmin(app, ctx, 'settings.write');
    const input = await body(ctx);
    const previous = find.get(idParam(ctx));
    if (!previous) return fail(ctx.res, 404, 'not_found');
    const values = videoFields(input, previous);
    // only a YouTube lesson can change its link; an uploaded file stays as uploaded
    const ytId = previous.youtube_id ? (youtube(input.youtube) || previous.youtube_id) : null;
    db.prepare(`UPDATE partner_training_videos SET title = ?, description = ?, broker = ?, language = ?,
      sort_order = ?, published = ?, youtube_id = ?, updated_at = ? WHERE id = ?`)
      .run(...values, Number(input.published ?? previous.published), ytId, app.now(), previous.id);
    log(ctx, admin, 'update', previous.id);
    ok(ctx.res, shape(find.get(previous.id), true));
  });
  route('DELETE', ADMIN + '/:id', (ctx) => {
    const admin = requireAdmin(app, ctx, 'settings.write');
    const video = find.get(idParam(ctx));
    if (!video) return fail(ctx.res, 404, 'not_found');
    tx(db, () => {
      db.prepare('DELETE FROM partner_training_videos WHERE id = ?').run(video.id);
      if (video.video_path) {
        db.prepare('DELETE FROM uploads WHERE path = ? AND visibility = ?').run(video.video_path, VISIBILITY);
        storage.removeBytes(video.video_path);
      }
    });
    log(ctx, admin, 'delete', video.id);
    ok(ctx.res, null, 'deleted');
  });
}
