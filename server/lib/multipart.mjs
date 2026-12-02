// Minimal multipart/form-data parser (RFC 7578) for file uploads: affiliate reports, images, payment proofs, videos.
// Buffers the whole body (bounded by `limit`), returns {fields: {name: string}, files: [{field, filename, type, data}]}.
import { HttpError, readBodyBuffer } from './http.mjs';

export async function readMultipart(req, limit = 10 * 1024 * 1024) {
  const type = String(req.headers['content-type'] || '');
  const m = /^multipart\/form-data;.*boundary=(?:"([^"]+)"|([^;]+))/i.exec(type);
  if (!m) throw new HttpError(415, 'unsupported_media_type');
  const boundary = Buffer.from('--' + (m[1] || m[2]).trim());
  const body = await readBodyBuffer(req, limit);
  return parseMultipart(body, boundary);
}

export function parseMultipart(body, boundary) {
  const fields = {};
  const files = [];
  let pos = body.indexOf(boundary);
  if (pos < 0) throw new HttpError(400, 'bad_multipart');
  while (true) {
    pos += boundary.length;
    if (body[pos] === 0x2d && body[pos + 1] === 0x2d) break; // closing "--"
    if (body[pos] === 0x0d && body[pos + 1] === 0x0a) pos += 2;
    const headEnd = body.indexOf('\r\n\r\n', pos);
    if (headEnd < 0) throw new HttpError(400, 'bad_multipart');
    const head = body.subarray(pos, headEnd).toString('utf8');
    const next = body.indexOf(boundary, headEnd + 4);
    if (next < 0) throw new HttpError(400, 'bad_multipart');
    const data = body.subarray(headEnd + 4, next - 2); // strip the CRLF before the boundary
    const disp = /content-disposition:\s*form-data;([^\r\n]*)/i.exec(head)?.[1] || '';
    const name = /\bname="([^"]*)"/i.exec(disp)?.[1];
    const filename = /\bfilename="([^"]*)"/i.exec(disp)?.[1];
    const ctype = /content-type:\s*([^\r\n]+)/i.exec(head)?.[1]?.trim() || 'application/octet-stream';
    if (name != null) {
      if (filename != null) files.push({ field: name, filename: filename.replace(/^.*[\\/]/, ''), type: ctype, data: Buffer.from(data) });
      else fields[name] = data.toString('utf8');
    }
    pos = next;
  }
  return { fields, files };
}
