// Indicator library ("Chỉ báo", owner request 2026-12-05): the owner's MT4/MT5 indicators, free for signed-in members.
//
//   GET  /api/public/indicators                       public teaser: names, texts, videos, versions (never a file URL)
//   GET  /api/user/indicators                         signed-in list: + lock state (partners-only) and file info
//   POST /api/user/indicators/:id/download            verified e-mail, eligibility, rate limit -> short-lived signed URL
//   GET  /api/indicators/download/:token              the file (signed token, 2 min): logged + counted, no-store
//   GET|POST        /api/admin/indicators             list (+ stats) / create
//   GET|PUT|DELETE  /api/admin/indicators/:id         detail (+ versions, stats, last downloaders) / edit / delete
//   POST /api/admin/indicators/:id/file               upload or replace the file (new version; older ones kept)
//   PUT  /api/admin/indicators/:id/files/:fileId      edit a version's changelog note
//   GET  /api/admin/indicators/:id/files/:fileId/download   any version, admins only
//   POST /api/admin/indicators/images                 cover / guide image (public image upload) -> { url }
//
// Files are stored with storage.saveRaw (visibility 'indicator'): /api/storage-file/* never serves them. Visibility of an
// item: all (every signed-in member), partners (Bot EA partner rule, app.botEa.eligibility) or hidden (admins only).
// Permissions follow the content module: reading needs posts.write, every change posts.publish (staff and admins).
import { pipeline } from 'node:stream/promises';
import { ok, fail, HttpError } from '../lib/http.mjs';
import { readMultipart } from '../lib/multipart.mjs';
import { sniff } from '../lib/storage.mjs';
import { tx } from '../lib/db.mjs';
import { deriveKey, sign, unsign } from '../lib/crypto.mjs';
import { assertValid, body, idParam, int, iso, json, limit, requireAdmin, requireUser, requireVerified, slugify, str, SLUG_RE, DAY, HOUR, MIN } from '../lib/api.mjs';
import { INDICATOR_SEEDS, SEED_DIR } from '../lib/indicator-seed.mjs';
import { LINKS_SETTING, mergeLinks, validateLinks } from '../lib/indicator-links.mjs';

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const FILE_EXTS = ['ex5', 'ex4', 'mq5', 'zip'];
export const LINK_TTL_MS = 2 * MIN;
const VIS = 'indicator';
const VISIBILITY = ['all', 'partners', 'hidden'];
const PLATFORMS = ['MT5', 'MT4', 'BOTH']; // declared platform of an item; each file has its own (MT5 | MT4)
const FILE_PLATFORMS = ['MT5', 'MT4'];
/** Platform of an uploaded file: .ex5/.mq5 -> MT5, .ex4 -> MT4, .zip -> the one asked for (else the item's). */
export const filePlatform = (ext, asked, itemPlatform) => (ext === 'ex4' ? 'MT4' : ext === 'zip'
  ? (FILE_PLATFORMS.includes(String(asked || '').toUpperCase()) ? String(asked).toUpperCase() : itemPlatform === 'MT4' ? 'MT4' : 'MT5') : 'MT5');
const NEW_MS = 30 * DAY;
const READ = 'posts.write';
const WRITE = 'posts.publish';
const VERSION_RE = /^[0-9A-Za-z][0-9A-Za-z._-]{0,19}$/;
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const MIME = { ex5: 'application/octet-stream', ex4: 'application/octet-stream', mq5: 'text/plain', zip: 'application/zip' };

/** YouTube URL (watch, youtu.be, embed, shorts, live, nocookie) or a bare 11-character id -> id, '' for empty, null if invalid. */
export function youtubeId(v) {
  const s = str(v);
  if (!s) return '';
  if (YT_ID.test(s)) return s;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.split('/')[1];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = u.searchParams.get('v');
    const m = /^\/(?:embed|shorts|live|v)\/([^/?#]+)/.exec(u.pathname);
    if (!id && m) id = m[1];
  }
  return id && YT_ID.test(id) ? id : null;
}

/** Next version after `v`: the last number goes up by one, keeping its width ("3.42" -> "3.43", "1.9" -> "1.10"). */
export function bumpVersion(v) {
  const s = str(v);
  const m = /^(.*?)(\d+)([^\d]*)$/.exec(s);
  if (!m) return s ? `${s}.1` : '1.0';
  const n = String(Number(m[2]) + 1).padStart(m[2].length, '0');
  return m[1] + n + m[3];
}

/** Accept only the four indicator formats, by extension and content. Returns the extension. */
export function checkIndicatorFile(name, data) {
  const ext = (/\.([a-z0-9]{2,4})$/i.exec(String(name || ''))?.[1] || '').toLowerCase();
  const bad = () => { throw new HttpError(415, 'unsupported_media_type', { errors: { file: ['type'] } }); };
  if (!FILE_EXTS.includes(ext)) bad();
  if (data.length > MAX_FILE_BYTES) throw new HttpError(413, 'payload_too_large', { errors: { file: ['too_large'] } });
  if (data.length < 16) bad();
  const head = data.subarray(0, 4).toString('latin1');
  if (head.startsWith('MZ') || head.startsWith('\x7fELF') || head.startsWith('#!') || sniff(data)) bad(); // programs, images, PDF, video
  if (ext === 'ex5' && !head.startsWith('EX5')) bad();
  if (ext === 'zip' && head !== 'PK\x03\x04') bad();
  if (ext === 'mq5' && data.subarray(0, 65536).some((b) => b === 0) && !(data[0] === 0xff && data[1] === 0xfe)) bad(); // text (UTF-8 or UTF-16LE)
  return ext;
}

/** Original file name for Content-Disposition and the admin list (no path, no quotes or control characters). */
export function cleanFileName(name, ext) {
  let s = String(name || '').replace(/^.*[\\/]/, '').replace(/[\u0000-\u001f\u007f"\\;]/g, '').trim();
  if (!s || s.startsWith('.')) s = `indicator.${ext}`;
  if (s.length > 120) s = s.slice(0, 120 - ext.length - 1) + '.' + ext;
  return s;
}

const contentDisposition = (name) => {
  const ascii = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
};

// ------------------------------------------------------------------------------------------------ content (per language)
const safeLink = (v) => { const s = str(v); return !s || /^https:\/\/[^\s"'<>]+$/i.test(s) || /^\/(?!\/)[^\s"'<>]*$/.test(s) ? s : null; };

/** Normalise and validate one language's content object. errors gets `${prefix}.field` keys. */
function cleanContent(input, errors, prefix) {
  const c = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const text = (k, max) => { const v = str(c[k]); if (v.length > max) errors[`${prefix}.${k}`] = ['too_long']; return v; };
  const list = (k, max) => { const v = Array.isArray(c[k]) ? c[k] : []; if (v.length > max) errors[`${prefix}.${k}`] = ['too_many']; return v.slice(0, max); };
  const out = {
    summary: text('summary', 600),
    features: list('features', 12).map((f) => str(f).slice(0, 200)).filter(Boolean),
    about: text('about', 20000),
    steps: list('steps', 20).map((s, i) => {
      const image = safeLink(s?.image);
      if (image === null) errors[`${prefix}.steps.${i}.image`] = ['invalid'];
      return { title: str(s?.title).slice(0, 200), body: str(s?.body).slice(0, 4000), image: image || '' };
    }).filter((s) => s.title || s.body),
    guide: text('guide', 30000),
    faq: list('faq', 30).map((f) => ({ q: str(f?.q).slice(0, 300), a: str(f?.a).slice(0, 4000) })).filter((f) => f.q && f.a),
    disclaimer: text('disclaimer', 4000),
  };
  return out;
}

export function registerIndicatorRoutes(route, app) {
  const { db, storage, audit } = app;
  db.exec(`CREATE TABLE IF NOT EXISTS indicators (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    name_en TEXT NOT NULL DEFAULT '',
    short_name TEXT NOT NULL DEFAULT '',
    author TEXT NOT NULL DEFAULT '',
    platform TEXT NOT NULL DEFAULT 'MT5',
    symbol TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '[]',
    youtube_id TEXT NOT NULL DEFAULT '',
    variants TEXT NOT NULL DEFAULT '{}',
    cover_url TEXT NOT NULL DEFAULT '',
    content_vi TEXT NOT NULL DEFAULT '{}',
    content_en TEXT NOT NULL DEFAULT '{}',
    sort_order INTEGER NOT NULL DEFAULT 0,
    featured INTEGER NOT NULL DEFAULT 0,
    visibility TEXT NOT NULL DEFAULT 'hidden' CHECK (visibility IN ('all', 'partners', 'hidden')),
    downloads INTEGER NOT NULL DEFAULT 0,
    published_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS indicator_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    indicator_id INTEGER NOT NULL REFERENCES indicators(id) ON DELETE CASCADE,
    platform TEXT NOT NULL DEFAULT 'MT5' CHECK (platform IN ('MT5', 'MT4')),
    version TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    notes_en TEXT NOT NULL DEFAULT '',
    path TEXT NOT NULL UNIQUE,
    original_name TEXT NOT NULL,
    size INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    is_current INTEGER NOT NULL DEFAULT 0,
    downloads INTEGER NOT NULL DEFAULT 0,
    uploaded_by INTEGER,
    created_at INTEGER NOT NULL,
    UNIQUE (indicator_id, platform, version)
  );
  CREATE TABLE IF NOT EXISTS indicator_downloads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    indicator_id INTEGER NOT NULL REFERENCES indicators(id) ON DELETE CASCADE,
    file_id INTEGER REFERENCES indicator_files(id) ON DELETE SET NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ip TEXT,
    user_agent TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS indicators_listing ON indicators(visibility, featured DESC, sort_order, id);
  CREATE INDEX IF NOT EXISTS indicator_files_item ON indicator_files(indicator_id, is_current);
  CREATE INDEX IF NOT EXISTS indicator_downloads_item ON indicator_downloads(indicator_id, created_at);
  CREATE INDEX IF NOT EXISTS indicator_downloads_user ON indicator_downloads(user_id, created_at);`);
  const P = (s) => db.prepare(s);
  const linkKey = deriveKey(app.keys.token.toString('base64'), 'indicator-download');
  const log = (ctx, actor, action, targetId, payload) => audit.log(actor, `indicator.${action}`, { targetType: 'indicator', targetId, payload, ip: ctx.ip });
  const find = (id) => P('SELECT * FROM indicators WHERE id = ?').get(id);
  const current = (id, platform = 'MT5') => P('SELECT * FROM indicator_files WHERE indicator_id = ? AND platform = ? AND is_current = 1').get(id, platform);
  /** Current file per platform: { MT5?, MT4? } */
  const currents = (id) => Object.fromEntries(P('SELECT * FROM indicator_files WHERE indicator_id = ? AND is_current = 1').all(id).map((f) => [f.platform, f]));
  const primary = (cur) => cur.MT5 || cur.MT4 || null;
  /** Per-platform block of an item: { MT5: { youtube_id, notes, notes_en }, MT4: {…} } (always both keys). */
  const variantsShape = (r) => { const v = json(r.variants, {}); return Object.fromEntries(FILE_PLATFORMS.map((p) => [p, { youtube_id: v[p]?.youtube_id || '', notes: v[p]?.notes || '', notes_en: v[p]?.notes_en || '' }])); };
  const files = (id) => P('SELECT * FROM indicator_files WHERE indicator_id = ? ORDER BY id DESC').all(id);
  const partner = (u) => Boolean(u && app.botEa?.eligibility(u.id).eligible);

  const fileShape = (f, admin = false) => (f ? {
    platform: f.platform, version: f.version, notes: f.notes, notes_en: f.notes_en, name: f.original_name, size: f.size, sha256: f.sha256,
    updated_at: iso(f.created_at), ext: (/\.([a-z0-9]+)$/i.exec(f.original_name)?.[1] || '').toLowerCase(),
    ...(admin ? { id: f.id, is_current: Boolean(f.is_current), downloads: f.downloads, uploaded_by: f.uploaded_by } : {}),
  } : null);
  /** Public / member shape. Never carries a storage path or a file URL. */
  function shape(r, { user = null, isPartner = false, admin = false } = {}) {
    const cur = currents(r.id);
    const f = primary(cur);
    const platforms = FILE_PLATFORMS.filter((p) => cur[p]);
    if (!platforms.length) platforms.push(...(r.platform === 'BOTH' ? ['MT5', 'MT4'] : [r.platform]));
    const changelog = files(r.id).map((x) => ({ platform: x.platform, version: x.version, notes: x.notes, notes_en: x.notes_en, date: iso(x.created_at) }));
    const fresh = Math.max(r.published_at || 0, f?.created_at || 0);
    const locked = r.visibility === 'partners' && !isPartner;
    return {
      id: r.id, slug: r.slug, name: r.name, name_en: r.name_en, author: r.author, platform: r.platform, platforms, symbol: r.symbol,
      tags: json(r.tags, []), youtube_id: r.youtube_id, cover_url: r.cover_url, featured: Boolean(r.featured),
      variants: variantsShape(r), videos: Object.fromEntries(FILE_PLATFORMS.map((p) => [p, json(r.variants, {})[p]?.youtube_id || r.youtube_id || ''])),
      visibility: r.visibility, partners_only: r.visibility === 'partners', downloads: r.downloads,
      is_new: Boolean(fresh && app.now() - fresh < NEW_MS),
      version: f?.version || '', file: fileShape(f, admin), files_by_platform: Object.fromEntries(platforms.filter((p) => cur[p]).map((p) => [p, fileShape(cur[p], admin)])), changelog,
      content: { vi: json(r.content_vi, {}), en: json(r.content_en, {}) },
      ...(user ? { locked, can_download: Boolean(f) && !locked && Boolean(user.email_verified_at) } : {}),
      ...(admin ? { short_name: r.short_name, sort_order: r.sort_order, published_at: iso(r.published_at), created_at: iso(r.created_at), updated_at: iso(r.updated_at) } : {}),
    };
  }
  /** MetaTrader / broker download links + support contacts (admin-editable, defaults in lib/indicator-links.mjs). */
  const links = () => mergeLinks(app.settings.get(LINKS_SETTING));
  const listed = () => P(`SELECT * FROM indicators WHERE visibility != 'hidden' ORDER BY featured DESC, sort_order, id DESC`).all();

  // -------------------------------------------------------------------------------------------- seed (idempotent)
  function seed() {
    const done = [];
    for (const s of INDICATOR_SEEDS) {
      const rel = `${SEED_DIR}/${s.file.name}`;
      const data = storage.read(rel);
      if (!data) continue; // the binary is placed on the server by hand; nothing to register yet
      const sha = (storage.meta(rel, VIS) || {}).sha256;
      if (data.length !== s.file.size) { app.log.warn?.(`[indicators] seed ${rel}: size ${data.length} != ${s.file.size}, skipped`); continue; }
      let item = P('SELECT * FROM indicators WHERE slug = ?').get(s.slug);
      if (item && P('SELECT 1 FROM indicator_files WHERE indicator_id = ?').get(item.id)) continue;
      if (P('SELECT 1 FROM indicator_files WHERE path = ?').get(rel)) continue;
      tx(db, () => {
        const t = app.now();
        if (!item) {
          const id = Number(P(`INSERT INTO indicators (slug, name, name_en, short_name, author, platform, symbol, tags, youtube_id, variants, content_vi, content_en,
            sort_order, featured, visibility, published_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
            .run(s.slug, s.name, s.name_en, s.short_name, s.author, s.platform, s.symbol, JSON.stringify(s.tags), '',
              JSON.stringify({ [s.platform]: { youtube_id: s.youtube_id, notes: '', notes_en: '' } }),
              JSON.stringify(s.content_vi), JSON.stringify(s.content_en), s.sort_order, s.featured ? 1 : 0, s.visibility, t, t, t).lastInsertRowid);
          item = find(id);
        }
        const reg = sha ? { sha256: sha } : storage.register(rel, data, { mime: MIME.ex5, visibility: VIS });
        if (reg.sha256 !== s.file.sha256) throw new Error(`seed ${rel}: SHA-256 mismatch`);
        P(`INSERT INTO indicator_files (indicator_id, platform, version, notes, notes_en, path, original_name, size, sha256, is_current, created_at)
          VALUES (?,?,?,?,?,?,?,?,?,1,?)`).run(item.id, s.platform === 'MT4' ? 'MT4' : 'MT5', s.file.version, s.file.notes, s.file.notes_en, rel, s.file.name, data.length, reg.sha256, t);
        audit.log(null, 'indicator.seed', { targetType: 'indicator', targetId: item.id, payload: { slug: s.slug, version: s.file.version, sha256: reg.sha256 } });
      });
      done.push(s.slug);
    }
    return done;
  }
  try { seed(); } catch (e) { app.log.error?.('[indicators] seed failed:', e.message); }

  // -------------------------------------------------------------------------------------------- signed links
  const makeToken = (fileId, userId) => sign(linkKey, `${fileId}-${userId}-${app.now() + LINK_TTL_MS}`);
  function readToken(token) {
    const v = unsign(linkKey, token);
    const m = v && /^(\d+)-(\d+)-(\d+)$/.exec(v);
    if (!m) throw new HttpError(403, 'invalid_link');
    if (Number(m[3]) < app.now()) throw new HttpError(410, 'link_expired');
    return { fileId: Number(m[1]), userId: Number(m[2]) };
  }

  async function sendFile(ctx, f) {
    const meta = storage.meta(f.path, VIS);
    const stream = meta && storage.open(f.path, 0, meta.size - 1);
    if (!stream) return fail(ctx.res, 404, 'not_found');
    ctx.res.writeHead(200, {
      'Content-Type': 'application/octet-stream', 'Content-Length': meta.size,
      'Content-Disposition': contentDisposition(f.original_name),
      'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    });
    if (ctx.req.method === 'HEAD') { stream.destroy(); return ctx.res.end(); }
    await pipeline(stream, ctx.res);
  }

  // -------------------------------------------------------------------------------------------- public + member
  route('GET', '/api/public/indicators', (ctx) => {
    ctx.res.setHeader('Cache-Control', 'public, max-age=60');
    ok(ctx.res, { items: listed().map((r) => shape(r)), links: links() });
  });

  route('GET', '/api/user/indicators', (ctx) => {
    const u = requireUser(ctx);
    const isPartner = partner(u);
    ctx.res.setHeader('Cache-Control', 'no-store');
    ok(ctx.res, { partner: isPartner, email_verified: Boolean(u.email_verified_at), items: listed().map((r) => shape(r, { user: u, isPartner })), links: links() });
  });

  route('POST', '/api/user/indicators/:id/download', async (ctx) => {
    const u = requireVerified(ctx);
    const item = find(idParam(ctx));
    if (!item || item.visibility === 'hidden') return fail(ctx.res, 404, 'not_found');
    if (item.visibility === 'partners' && !partner(u)) return fail(ctx.res, 403, 'indicator_partners_only');
    let asked = '';
    if (Number(ctx.req.headers['content-length'] || 0) > 0) asked = str((await body(ctx, 1024)).platform).toUpperCase();
    const cur = currents(item.id);
    const f = FILE_PLATFORMS.includes(asked) ? cur[asked] : primary(cur);
    if (!f) return fail(ctx.res, 404, 'file_not_available');
    limit(app, 'ind-link:' + u.id, 10, 10 * MIN);
    limit(app, 'ind-link-ip:' + ctx.ip, 30, HOUR);
    ctx.res.setHeader('Cache-Control', 'no-store');
    ok(ctx.res, { url: `/api/indicators/download/${makeToken(f.id, u.id)}`, expires_at: iso(app.now() + LINK_TTL_MS), platform: f.platform, version: f.version, name: f.original_name, size: f.size, sha256: f.sha256 });
  });

  route('GET', '/api/indicators/download/:token', async (ctx) => {
    const { fileId, userId } = readToken(ctx.params.token);
    const u = app.users.byId(userId);
    if (!u || u.status !== 'active' || !u.email_verified_at) return fail(ctx.res, 403, 'invalid_link');
    const signedIn = ctx.user();
    if (signedIn && signedIn.id !== u.id) return fail(ctx.res, 403, 'invalid_link');
    const f = P('SELECT * FROM indicator_files WHERE id = ?').get(fileId);
    const item = f && find(f.indicator_id);
    if (!item || item.visibility === 'hidden') return fail(ctx.res, 404, 'not_found');
    if (item.visibility === 'partners' && !partner(u)) return fail(ctx.res, 403, 'indicator_partners_only');
    if (ctx.req.method !== 'HEAD') {
      limit(app, 'ind-get:' + u.id, 30, HOUR);
      tx(db, () => {
        P('INSERT INTO indicator_downloads (indicator_id, file_id, user_id, ip, user_agent, created_at) VALUES (?,?,?,?,?,?)')
          .run(item.id, f.id, u.id, ctx.ip, ctx.ua.slice(0, 300), app.now());
        P('UPDATE indicators SET downloads = downloads + 1 WHERE id = ?').run(item.id);
        P('UPDATE indicator_files SET downloads = downloads + 1 WHERE id = ?').run(f.id);
      });
    }
    return sendFile(ctx, f);
  });

  // -------------------------------------------------------------------------------------------- admin
  const getItem = (ctx) => { const r = find(idParam(ctx)); if (!r) throw new HttpError(404, 'not_found'); return r; };

  /** Validated column values from a JSON body (create: all fields; update: merged onto `prev`). */
  function fields(input, prev = null) {
    const errors = {};
    const pick = (k, d = '') => (k in input ? input[k] : prev ? prev[k] : d);
    const name = str(pick('name'));
    if (!name || name.length > 200) errors.name = [name ? 'too_long' : 'required'];
    const nameEn = str(pick('name_en')).slice(0, 200);
    let slug = str(pick('slug')) || (prev ? prev.slug : slugify(name));
    if (!SLUG_RE.test(slug) || slug.length > 120) errors.slug = ['invalid'];
    const yt = youtubeId('youtube_url' in input ? input.youtube_url : pick('youtube_id'));
    if (yt === null) errors.youtube_url = ['invalid'];
    const cover = safeLink(pick('cover_url'));
    if (cover === null) errors.cover_url = ['invalid'];
    const platform = str(pick('platform', 'MT5')).toUpperCase();
    if (!PLATFORMS.includes(platform)) errors.platform = ['invalid'];
    const visibility = str(pick('visibility', 'hidden'));
    if (!VISIBILITY.includes(visibility)) errors.visibility = ['invalid'];
    const sortOrder = int(pick('sort_order', 0));
    if (sortOrder === null || sortOrder < 0 || sortOrder > 9999) errors.sort_order = ['invalid'];
    const rawTags = 'tags' in input ? input.tags : json(prev?.tags, []);
    const tags = (Array.isArray(rawTags) ? rawTags : String(rawTags || '').split(',')).map((t) => str(t).slice(0, 40)).filter(Boolean).slice(0, 8);
    const featured = 'featured' in input ? input.featured === true || input.featured === 1 || input.featured === 'true' : Boolean(prev?.featured);
    // per-platform blocks: { variants: { MT4: { youtube_url, notes, notes_en } } } or youtube_url_mt4 / youtube_url_mt5;
    // a platform that is not sent keeps its stored values (editing MT4 never touches MT5)
    const variants = json(prev?.variants, {});
    const vin = input.variants && typeof input.variants === 'object' && !Array.isArray(input.variants) ? input.variants : {};
    for (const pf of FILE_PLATFORMS) {
      const k = pf.toLowerCase();
      const given = { ...(vin[pf] && typeof vin[pf] === 'object' ? vin[pf] : {}) };
      if (`youtube_url_${k}` in input) given.youtube_url = input[`youtube_url_${k}`];
      if (`notes_${k}` in input) given.notes = input[`notes_${k}`];
      if (!Object.keys(given).length) continue;
      const cur = { youtube_id: '', notes: '', notes_en: '', ...(variants[pf] || {}) };
      if ('youtube_url' in given || 'youtube_id' in given) {
        const id = youtubeId('youtube_url' in given ? given.youtube_url : given.youtube_id);
        if (id === null) errors[`youtube_url_${k}`] = ['invalid']; else cur.youtube_id = id;
      }
      if ('notes' in given) cur.notes = str(given.notes).slice(0, 4000);
      if ('notes_en' in given) cur.notes_en = str(given.notes_en).slice(0, 4000);
      variants[pf] = cur;
    }
    const contentVi = 'content_vi' in input ? cleanContent(input.content_vi, errors, 'content_vi') : json(prev?.content_vi, {});
    const contentEn = 'content_en' in input ? cleanContent(input.content_en, errors, 'content_en') : json(prev?.content_en, {});
    assertValid(errors);
    return {
      slug, name, name_en: nameEn, short_name: str(pick('short_name')).slice(0, 200), author: str(pick('author')).slice(0, 120),
      platform, symbol: str(pick('symbol')).toUpperCase().replace(/[^A-Z0-9._-]/g, '').slice(0, 20), tags: JSON.stringify(tags),
      youtube_id: yt || '', variants: JSON.stringify(variants), cover_url: cover || '', content_vi: JSON.stringify(contentVi), content_en: JSON.stringify(contentEn),
      sort_order: sortOrder, featured: featured ? 1 : 0, visibility,
    };
  }
  const COLS = ['slug', 'name', 'name_en', 'short_name', 'author', 'platform', 'symbol', 'tags', 'youtube_id', 'variants', 'cover_url', 'content_vi', 'content_en', 'sort_order', 'featured', 'visibility'];

  function stats(id) {
    const since = app.now() - 30 * DAY;
    const perDay = P(`SELECT strftime('%Y-%m-%d', created_at / 1000, 'unixepoch', '+7 hours') AS day, COUNT(*) AS n
      FROM indicator_downloads WHERE indicator_id = ? AND created_at >= ? GROUP BY day ORDER BY day`).all(id, since);
    const last = P(`SELECT d.created_at, d.ip, f.version, u.id AS user_id, u.name, u.email FROM indicator_downloads d
      JOIN users u ON u.id = d.user_id LEFT JOIN indicator_files f ON f.id = d.file_id WHERE d.indicator_id = ? ORDER BY d.id DESC LIMIT 25`).all(id);
    const users = P('SELECT COUNT(DISTINCT user_id) AS n FROM indicator_downloads WHERE indicator_id = ?').get(id).n;
    return {
      per_day: perDay, unique_users: users,
      last_downloads: last.map((r) => ({ at: iso(r.created_at), ip: r.ip, version: r.version, user: { id: r.user_id, name: r.name, email: r.email } })),
    };
  }
  const adminShape = (r, detail = false) => {
    const out = shape(r, { admin: true });
    out.downloads_7d = P('SELECT COUNT(*) AS n FROM indicator_downloads WHERE indicator_id = ? AND created_at >= ?').get(r.id, app.now() - 7 * DAY).n;
    if (detail) { out.files = files(r.id).map((f) => fileShape(f, true)); out.stats = stats(r.id); }
    return out;
  };

  route('GET', '/api/admin/indicators', (ctx) => {
    requireAdmin(app, ctx, READ);
    const rows = P('SELECT * FROM indicators ORDER BY featured DESC, sort_order, id DESC').all();
    ok(ctx.res, { items: rows.map((r) => adminShape(r)), max_bytes: MAX_FILE_BYTES, exts: FILE_EXTS });
  });
  route('GET', '/api/admin/indicators/links', (ctx) => {
    requireAdmin(app, ctx, READ);
    ok(ctx.res, { links: links(), stored: app.settings.get(LINKS_SETTING) || null });
  });
  route('PUT', '/api/admin/indicators/links', async (ctx) => {
    const admin = requireAdmin(app, ctx, WRITE);
    const b = await body(ctx, 32 * 1024);
    if (b.reset === true) app.settings.reset(LINKS_SETTING);
    else {
      const { value, errors } = validateLinks(b.links || b);
      assertValid(errors);
      app.settings.set(LINKS_SETTING, value, admin.id);
    }
    audit.log(admin, 'indicator.links', { targetType: 'setting', targetId: LINKS_SETTING, payload: { reset: b.reset === true }, ip: ctx.ip });
    ok(ctx.res, { links: links() });
  });
  route('GET', '/api/admin/indicators/:id', (ctx) => {
    requireAdmin(app, ctx, READ);
    ok(ctx.res, adminShape(getItem(ctx), true));
  });
  /** Validate an uploaded part and work out its platform, version and notes (nothing is written yet). */
  function planFile(itemId, itemPlatform, part, form = {}, taken = new Set()) {
    const ext = checkIndicatorFile(part.filename, part.data);
    const asked = String(form.platform || '').toUpperCase();
    const platform = filePlatform(ext, asked, itemPlatform);
    if (FILE_PLATFORMS.includes(asked) && asked !== platform) throw new HttpError(422, 'validation_failed', { errors: { file: ['platform_mismatch'] } });
    const prev = itemId ? current(itemId, platform) : null;
    const version = str(form.version) || (prev ? bumpVersion(prev.version) : '1.0');
    if (!VERSION_RE.test(version)) throw new HttpError(422, 'validation_failed', { errors: { version: ['invalid'] } });
    if (taken.has(platform) || (itemId && P('SELECT 1 FROM indicator_files WHERE indicator_id = ? AND platform = ? AND version = ?').get(itemId, platform, version))) {
      throw new HttpError(409, 'version_exists', { errors: { version: ['taken'] } });
    }
    taken.add(platform);
    return {
      part, ext, platform, version, prev, name: cleanFileName(part.filename, ext),
      notes: str(form.notes).slice(0, 2000) || (prev ? `Bản cập nhật ${version}` : ''),
      notesEn: str(form.notes_en).slice(0, 2000) || (prev ? `Update ${version}` : ''),
    };
  }
  /** Store a planned file as the current one for its platform (inside a tx). saved[] collects paths for rollback. */
  function storeFile(itemId, plan, admin, saved) {
    const f = storage.saveRaw(plan.part.data, { ext: plan.ext, mime: MIME[plan.ext], maxBytes: MAX_FILE_BYTES, folder: 'indicators', ownerId: admin.id, visibility: VIS });
    saved.push(f.path);
    const t = app.now();
    P('UPDATE indicator_files SET is_current = 0 WHERE indicator_id = ? AND platform = ?').run(itemId, plan.platform);
    const id = Number(P(`INSERT INTO indicator_files (indicator_id, platform, version, notes, notes_en, path, original_name, size, sha256, is_current, uploaded_by, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,1,?,?)`).run(itemId, plan.platform, plan.version, plan.notes, plan.notesEn, f.path, plan.name, f.size, f.sha256, admin.id, t).lastInsertRowid);
    P('UPDATE indicators SET updated_at = ? WHERE id = ?').run(t, itemId);
    return { file_id: id, platform: plan.platform, version: plan.version, previous: plan.prev?.version || null, name: plan.name, size: f.size, sha256: f.sha256 };
  }
  const fileParts = (parts) => parts.filter((p) => /^file(_mt[45])?$/.test(p.field) && p.data.length);

  // Create. JSON, or multipart (the admin's quick "Thêm chỉ báo" form: name + YouTube link + file(s) in one request; an
  // .ex5 and an .ex4 may come together; the other fields may come as a JSON string in `data`). New items are visible to
  // every signed-in member by default.
  route('POST', '/api/admin/indicators', async (ctx) => {
    const admin = requireAdmin(app, ctx, WRITE);
    let input;
    let parts = [];
    if (String(ctx.req.headers['content-type'] || '').startsWith('multipart/')) {
      const { fields: form, files } = await readMultipart(ctx.req, 2 * MAX_FILE_BYTES + 512 * 1024);
      let extra = {};
      try { extra = form.data ? JSON.parse(form.data) : {}; } catch { throw new HttpError(422, 'validation_failed', { errors: { data: ['invalid'] } }); }
      const { data: _d, ...plain } = form;
      input = { ...(extra && typeof extra === 'object' && !Array.isArray(extra) ? extra : {}), ...plain };
      parts = fileParts(files).slice(0, 2);
    } else {
      input = await body(ctx, 256 * 1024);
    }
    const taken = new Set();
    const plans = parts.map((part) => {
      const pf = /_mt([45])$/.exec(part.field)?.[1];
      const k = pf ? `mt${pf}` : '';
      return planFile(null, str(input.platform).toUpperCase() || 'MT5', part, { platform: pf ? `MT${pf}` : '', version: (k && input[`version_${k}`]) || input.version }, taken);
    });
    const declared = str(input.platform).toUpperCase();
    const auto = plans.length === 2 ? 'BOTH' : plans[0]?.platform || 'MT5';
    const v = fields({ visibility: 'all', ...input, platform: PLATFORMS.includes(declared) && !plans.length ? declared : auto });
    const saved = [];
    let id;
    let stored = [];
    try {
      id = tx(db, () => {
        const t = app.now();
        const newId = Number(P(`INSERT INTO indicators (${COLS.join(', ')}, published_at, created_at, updated_at) VALUES (${COLS.map(() => '?').join(',')},?,?,?)`)
          .run(...COLS.map((k) => v[k]), v.visibility === 'hidden' ? null : t, t, t).lastInsertRowid);
        stored = plans.map((plan) => storeFile(newId, plan, admin, saved));
        return newId;
      });
    } catch (error) {
      saved.forEach((x) => storage.removeBytes(x));
      throw error;
    }
    log(ctx, admin, 'create', id, { name: v.name, visibility: v.visibility, files: stored });
    ok(ctx.res, adminShape(find(id), true), 'created', 201);
  });
  route('PUT', '/api/admin/indicators/:id', async (ctx) => {
    const admin = requireAdmin(app, ctx, WRITE);
    const prev = getItem(ctx);
    const input = await body(ctx, 256 * 1024);
    const v = fields(input, prev);
    const t = app.now();
    const publishedAt = prev.published_at || (v.visibility !== 'hidden' ? t : null);
    P(`UPDATE indicators SET ${COLS.map((k) => `${k} = ?`).join(', ')}, published_at = ?, updated_at = ? WHERE id = ?`)
      .run(...COLS.map((k) => v[k]), publishedAt, t, prev.id);
    const changed = COLS.filter((k) => String(v[k]) !== String(prev[k]));
    log(ctx, admin, 'update', prev.id, { changed, ...(changed.includes('visibility') ? { visibility: [prev.visibility, v.visibility] } : {}) });
    ok(ctx.res, adminShape(find(prev.id), true));
  });
  route('DELETE', '/api/admin/indicators/:id', (ctx) => {
    const admin = requireAdmin(app, ctx, WRITE);
    const item = getItem(ctx);
    const paths = files(item.id).map((f) => f.path);
    tx(db, () => {
      P('DELETE FROM indicators WHERE id = ?').run(item.id);
      for (const p of paths) P('DELETE FROM uploads WHERE path = ? AND visibility = ?').run(p, VIS);
    });
    for (const p of paths) storage.removeBytes(p);
    log(ctx, admin, 'delete', item.id, { name: item.name, files: paths.length, downloads: item.downloads });
    ok(ctx.res, null, 'deleted');
  });

  // Upload or replace the file of one platform (.ex5/.mq5 -> MT5, .ex4 -> MT4, .zip -> form platform). The previous
  // current file of that platform stays stored (admins can still download it) and the item lists it in its changelog.
  route('POST', '/api/admin/indicators/:id/file', async (ctx) => {
    const admin = requireAdmin(app, ctx, WRITE);
    const item = getItem(ctx);
    const { fields: form, files: parts } = await readMultipart(ctx.req, MAX_FILE_BYTES + 256 * 1024);
    const part = fileParts(parts)[0];
    if (!part) throw new HttpError(422, 'validation_failed', { errors: { file: ['required'] } });
    const plan = planFile(item.id, item.platform, part, form);
    const saved = [];
    let done;
    try {
      done = tx(db, () => {
        const r = storeFile(item.id, plan, admin, saved);
        const has = new Set(P('SELECT DISTINCT platform FROM indicator_files WHERE indicator_id = ? AND is_current = 1').all(item.id).map((x) => x.platform));
        const platform = has.size === 2 ? 'BOTH' : [...has][0];
        if (platform && platform !== item.platform) P('UPDATE indicators SET platform = ? WHERE id = ?').run(platform, item.id);
        return r;
      });
    } catch (error) {
      saved.forEach((x) => storage.removeBytes(x));
      throw error;
    }
    log(ctx, admin, plan.prev ? 'file_replace' : 'file_upload', item.id, done);
    ok(ctx.res, adminShape(find(item.id), true), 'created', 201);
  });
  route('PUT', '/api/admin/indicators/:id/files/:fileId', async (ctx) => {
    const admin = requireAdmin(app, ctx, WRITE);
    const item = getItem(ctx);
    const f = P('SELECT * FROM indicator_files WHERE id = ? AND indicator_id = ?').get(idParam(ctx, 'fileId'), item.id);
    if (!f) return fail(ctx.res, 404, 'not_found');
    const b = await body(ctx);
    const notes = 'notes' in b ? str(b.notes).slice(0, 2000) : f.notes;
    const notesEn = 'notes_en' in b ? str(b.notes_en).slice(0, 2000) : f.notes_en;
    const makeCurrent = b.is_current === true;
    tx(db, () => {
      if (makeCurrent) P('UPDATE indicator_files SET is_current = 0 WHERE indicator_id = ? AND platform = ?').run(item.id, f.platform);
      P('UPDATE indicator_files SET notes = ?, notes_en = ?, is_current = ? WHERE id = ?').run(notes, notesEn, makeCurrent ? 1 : f.is_current, f.id);
    });
    log(ctx, admin, makeCurrent ? 'file_restore' : 'file_notes', item.id, { file_id: f.id, version: f.version });
    ok(ctx.res, adminShape(find(item.id), true));
  });
  route('GET', '/api/admin/indicators/:id/files/:fileId/download', (ctx) => {
    requireAdmin(app, ctx, READ);
    const item = getItem(ctx);
    const f = P('SELECT * FROM indicator_files WHERE id = ? AND indicator_id = ?').get(idParam(ctx, 'fileId'), item.id);
    if (!f) return fail(ctx.res, 404, 'not_found');
    return sendFile(ctx, f);
  });
  route('POST', '/api/admin/indicators/images', async (ctx) => {
    const admin = requireAdmin(app, ctx, WRITE);
    const { files: parts } = await readMultipart(ctx.req, 3 * 1024 * 1024 + 64 * 1024);
    const part = parts.find((p) => p.field === 'image');
    if (!part) throw new HttpError(422, 'validation_failed', { errors: { image: ['required'] } });
    const saved = storage.save(part.data, { kinds: ['image'], maxBytes: 3 * 1024 * 1024, folder: 'indicators-img', ownerId: admin.id });
    audit.log(admin, 'indicator.image_upload', { targetType: 'upload', targetId: saved.path, payload: { size: saved.size }, ip: ctx.ip });
    ok(ctx.res, { url: saved.url, size: saved.size }, 'created', 201);
  });

  app.indicators = { seed, youtubeId, bumpVersion };
}
