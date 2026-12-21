import { assertValid, body, str } from './api.mjs';
import { HttpError } from './http.mjs';
import { readMultipart } from './multipart.mjs';
import { sniff } from './storage.mjs';

const MiB = 1024 * 1024;
const MAX_FILES = 3;
const FILE_LIMIT = 3 * MiB;
const TICKET_LIMIT = 45 * MiB;
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']);

export async function readSupportMessage(ctx) {
  const multipart = /^multipart\/form-data\b/i.test(ctx.req.headers['content-type'] || '');
  const { fields, files } = multipart ? await readMultipart(ctx.req, MAX_FILES * FILE_LIMIT + 64 * 1024)
    : { fields: await body(ctx), files: [] };
  const content = str(fields.content);
  assertValid({ ...((!content && !files.length || content.length > 5000) ? { content: ['invalid'] } : {}),
    ...(files.length > MAX_FILES || files.some(f => f.field !== 'files') ? { files: ['invalid'] } : {}) });
  const attachments = files.map(({ filename, data }) => {
    if (data.length > FILE_LIMIT) throw new HttpError(413, 'support_file_too_large');
    const mime = sniff(data)?.mime;
    if (!TYPES.has(mime)) throw new HttpError(415, 'support_file_type');
    const name = filename.replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, 150) || 'attachment';
    return { name, mime, data };
  });
  return { fields, content, attachments };
}

export function appendSupportMessage(db, ticketId, author, userId, now, { content, attachments }) {
  if (attachments.length) {
    const row = db.prepare(`SELECT COALESCE(SUM(a.size),0) AS total FROM ticket_attachments a
      JOIN ticket_contents c ON c.id=a.content_id WHERE c.ticket_id=?`).get(ticketId);
    if (row.total + attachments.reduce((sum, file) => sum + file.data.length, 0) > TICKET_LIMIT) {
      throw new HttpError(413, 'support_ticket_storage_limit');
    }
  }
  const result = db.prepare('INSERT INTO ticket_contents (ticket_id, author, author_id, content, created_at) VALUES (?,?,?,?,?)')
    .run(ticketId, author, userId, content, now);
  if (attachments.length) {
    const insert = db.prepare('INSERT INTO ticket_attachments (content_id,name,mime,size,bytes) VALUES (?,?,?,?,?)');
    for (const file of attachments) insert.run(result.lastInsertRowid, file.name, file.mime, file.data.length, file.data);
  }
  return result.lastInsertRowid;
}

export function supportContents(db, ticketId, prefix) {
  const messages = db.prepare('SELECT * FROM ticket_contents WHERE ticket_id=? ORDER BY id').all(ticketId);
  const files = db.prepare(`SELECT a.id, a.content_id, a.name, a.mime, a.size FROM ticket_attachments a
    JOIN ticket_contents c ON c.id=a.content_id WHERE c.ticket_id=? ORDER BY a.id`).all(ticketId);
  const byMessage = new Map(messages.map(message => [message.id, []]));
  for (const { content_id, ...file } of files) {
    byMessage.get(content_id).push({ ...file, url: `${prefix}/${ticketId}/attachments/${file.id}` });
  }
  return messages.map(message => ({ ...message, attachments: byMessage.get(message.id) }));
}

export function serveSupportAttachment(ctx, db, ticketId) {
  const attachmentId = Number(ctx.params.fileId);
  if (!Number.isSafeInteger(attachmentId) || attachmentId < 1) throw new HttpError(404, 'not_found');
  const file = db.prepare(`SELECT a.name, a.mime, a.size, a.bytes FROM ticket_attachments a
    JOIN ticket_contents c ON c.id=a.content_id WHERE a.id=? AND c.ticket_id=?`).get(attachmentId, ticketId);
  if (!file) throw new HttpError(404, 'not_found');
  const inline = file.mime.startsWith('image/');
  const name = encodeURIComponent(file.name.toWellFormed()).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16));
  ctx.res.writeHead(200, {
    'Content-Type': file.mime,
    'Content-Length': file.size,
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${name}`,
    'Cache-Control': 'private, no-store',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  ctx.res.end(file.bytes);
}

const latestCustomerMessage = `COALESCE((SELECT c.id FROM ticket_contents c
  WHERE c.ticket_id=t.id AND c.author='customer' ORDER BY c.id DESC LIMIT 1),0)`;
export const unreadForStaff = `${latestCustomerMessage} > COALESCE(r.through_id,0)`;
export const staffReadJoin = 'LEFT JOIN ticket_staff_reads r ON r.ticket_id=t.id AND r.staff_id=?';
