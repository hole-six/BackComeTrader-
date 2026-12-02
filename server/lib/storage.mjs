// Uploaded files on local disk (UPLOAD_DIR, default <db dir>/uploads), served at /api/storage-file/{path}
// (the source's /storage/* rewrite). Types are checked by magic bytes, not by the client's Content-Type.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, normalize, sep } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { HttpError } from './http.mjs';

const SNIFF = [
  ['image/png', 'png', (b) => b.length > 8 && b.readUInt32BE(0) === 0x89504e47],
  ['image/jpeg', 'jpg', (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['image/gif', 'gif', (b) => b.subarray(0, 4).toString('latin1') === 'GIF8'],
  ['image/webp', 'webp', (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP'],
  ['application/pdf', 'pdf', (b) => b.subarray(0, 5).toString('latin1') === '%PDF-'],
  ['video/quicktime', 'mov', (b) => b.subarray(4, 12).toString('latin1') === 'ftypqt  '],
  ['video/mp4', 'mp4', (b) => b.subarray(4, 8).toString('latin1') === 'ftyp'],
];

export function sniff(buf) {
  for (const [mime, ext, test] of SNIFF) if (test(buf)) return { mime, ext };
  return null;
}

export class Storage {
  constructor({ db, dir, now = Date.now }) {
    this.db = db;
    this.dir = dir;
    this.now = now;
    this.mem = new Map(); // tests / no UPLOAD_DIR: keep files in memory
  }

  /**
   * Save a buffer. kinds: allowed families ('image', 'pdf', 'video'). Returns {path, url, mime, size}.
   */
  save(data, { kinds = ['image'], maxBytes = 2 * 1024 * 1024, folder = 'misc', ownerId = null, visibility = 'public' } = {}) {
    if (!data?.length) throw new HttpError(422, 'validation_failed', { errors: { file: ['required'] } });
    if (data.length > maxBytes) throw new HttpError(413, 'payload_too_large', { errors: { file: ['too_large'] } });
    const t = sniff(data);
    if (!t || !kinds.some((k) => t.mime.startsWith(k) || (k === 'pdf' && t.mime === 'application/pdf'))) {
      throw new HttpError(415, 'unsupported_media_type', { errors: { file: ['type'] } });
    }
    const d = new Date(this.now());
    const rel = `${folder.replace(/[^a-z0-9_-]/gi, '')}/${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}/${randomBytes(12).toString('hex')}.${t.ext}`;
    if (this.dir) {
      const abs = join(this.dir, rel);
      mkdirSync(join(abs, '..'), { recursive: true });
      writeFileSync(abs, data, { mode: 0o640 });
    } else {
      this.mem.set(rel, data);
    }
    const sha = createHash('sha256').update(data).digest('hex');
    this.db.prepare('INSERT INTO uploads (path, mime, size, sha256, owner_id, visibility, created_at) VALUES (?,?,?,?,?,?,?)')
      .run(rel, t.mime, data.length, sha, ownerId, visibility, this.now());
    return { path: rel, url: `/api/storage-file/${rel}`, mime: t.mime, size: data.length };
  }

  meta(rel) {
    return this.db.prepare('SELECT * FROM uploads WHERE path = ?').get(rel) || null;
  }

  read(rel) {
    if (!this.dir) return this.mem.get(rel) || null;
    const root = normalize(this.dir);
    const abs = normalize(join(root, rel));
    if (!abs.startsWith(root.endsWith(sep) ? root : root + sep) || !existsSync(abs)) return null;
    return readFileSync(abs);
  }
}
