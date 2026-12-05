// Minimal RFC 5322 / MIME reader for the partner-report inbox (server/integrations/report-inbox.mjs). No dependencies.
//   parseMessage(buf) -> { headers, from, fromAddress, subject, date, messageId, authResults, parts: [leaf parts], attachments }
// Handles multipart/* (any depth), message/rfc822 (mail forwarded "as attachment" is opened and its parts are listed),
// base64 / quoted-printable / 7bit / 8bit bodies, RFC 2047 encoded words in headers and RFC 2231 / name= filenames.
// Only what the importer needs: no HTML rendering, no charset conversion other than UTF-8 / Latin-1.

const MAX_DEPTH = 8;

function splitHead(buf) {
  let i = buf.indexOf('\r\n\r\n');
  let sep = 4;
  const j = buf.indexOf('\n\n');
  if (i < 0 || (j >= 0 && j < i)) { i = j; sep = 2; }
  if (i < 0) return { head: buf.toString('latin1'), body: Buffer.alloc(0) };
  return { head: buf.subarray(0, i).toString('latin1'), body: buf.subarray(i + sep) };
}

/** Decode RFC 2047 encoded words (=?utf-8?B?...?= / =?utf-8?Q?...?=). */
export function decodeWords(s) {
  return String(s ?? '').replace(/(=\?[^?]+\?[bqBQ]\?[^?]*\?=)\s+(?==\?)/g, '$1').replace(/=\?([^?]+)\?([bqBQ])\?([^?]*)\?=/g, (m, cs, enc, txt) => {
    try {
      const bytes = enc.toUpperCase() === 'B' ? Buffer.from(txt, 'base64')
        : Buffer.from(txt.replace(/_/g, ' ').replace(/=([0-9A-Fa-f]{2})/g, (x, h) => String.fromCharCode(parseInt(h, 16))), 'latin1');
      return /^(utf-?8)$/i.test(cs) ? bytes.toString('utf8') : bytes.toString('latin1');
    } catch { return m; }
  });
}

/** Header block -> Map(lowercase name -> [values]) (unfolded, raw: not word-decoded). */
export function parseHeaders(head) {
  const map = new Map();
  const lines = head.split(/\r?\n/);
  let cur = null;
  for (const line of lines) {
    if (/^[ \t]/.test(line) && cur) { cur[1] += ' ' + line.trim(); continue; }
    const k = line.indexOf(':');
    if (k <= 0) { cur = null; continue; }
    cur = [line.slice(0, k).trim().toLowerCase(), line.slice(k + 1).trim()];
    if (!map.has(cur[0])) map.set(cur[0], []);
    map.get(cur[0]).push(cur);
  }
  const out = new Map();
  for (const [k, list] of map) out.set(k, list.map((x) => x[1]));
  return out;
}

const first = (h, k) => (h.get(k) || [])[0] ?? '';

/** "type/sub; a=b; c*=utf-8''x" -> {value, params} (params keys lowercased, RFC 2231 continuations joined). */
export function parseParams(v) {
  const parts = [];
  let cur = '', q = false;
  for (const ch of String(v ?? '')) {
    if (ch === '"') q = !q;
    if (ch === ';' && !q) { parts.push(cur); cur = ''; continue; }
    cur += ch;
  }
  parts.push(cur);
  const value = parts.shift().trim().toLowerCase();
  const raw = {};
  for (const p of parts) {
    const i = p.indexOf('=');
    if (i < 0) continue;
    const k = p.slice(0, i).trim().toLowerCase();
    let val = p.slice(i + 1).trim();
    if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1).replace(/\\(.)/g, '$1');
    raw[k] = val;
  }
  const params = {};
  const cont = {};
  for (const [k, val] of Object.entries(raw)) {
    const m = /^([^*]+)\*(\d+)?(\*)?$/.exec(k);
    if (!m) { params[k] = val; continue; }
    (cont[m[1]] ||= []).push({ n: Number(m[2] || 0), val, enc: Boolean(m[3]) || (!m[2] && k.endsWith('*')) });
  }
  for (const [k, list] of Object.entries(cont)) {
    list.sort((a, b) => a.n - b.n);
    let s = list.map((x) => x.val).join('');
    if (list[0].enc) {
      const m = /^([^']*)'[^']*'(.*)$/.exec(s);
      const cs = m ? m[1] : 'utf-8';
      const bytes = Buffer.from((m ? m[2] : s).replace(/%([0-9A-Fa-f]{2})/g, (x, h) => String.fromCharCode(parseInt(h, 16))), 'latin1');
      s = /utf-?8/i.test(cs) || !cs ? bytes.toString('utf8') : bytes.toString('latin1');
    }
    params[k] = s;
  }
  return { value, params };
}

export function decodeQp(s) {
  const str = String(s).replace(/=\r?\n/g, '');
  const out = [];
  for (let i = 0; i < str.length; i++) {
    if (str[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(str.slice(i + 1, i + 3))) { out.push(parseInt(str.slice(i + 1, i + 3), 16)); i += 2; }
    else out.push(str.charCodeAt(i) & 0xff);
  }
  return Buffer.from(out);
}

function decodeBody(body, cte) {
  const e = String(cte || '').trim().toLowerCase();
  if (e === 'base64') return Buffer.from(body.toString('latin1').replace(/[^A-Za-z0-9+/=]/g, ''), 'base64');
  if (e === 'quoted-printable') return decodeQp(body.toString('latin1'));
  return body;
}

function splitMultipart(body, boundary) {
  const text = body.toString('latin1');
  const delim = '--' + boundary;
  const out = [];
  let pos = text.indexOf(delim);
  while (pos >= 0) {
    let start = pos + delim.length;
    if (text.startsWith('--', start)) break; // closing delimiter
    start = text.indexOf('\n', start);
    if (start < 0) break;
    start++;
    const next = text.indexOf('\n' + delim, start);
    if (next < 0) { out.push(body.subarray(start)); break; }
    let end = next;
    if (text[end - 1] === '\r') end--;
    out.push(body.subarray(start, end));
    pos = next + 1;
  }
  return out;
}

const addressOf = (v) => {
  const s = decodeWords(v);
  const m = /<([^<>@\s]+@[^<>\s]+)>/.exec(s) || /([^\s<>"',;:]+@[^\s<>"',;:]+)/.exec(s);
  return m ? m[1].toLowerCase() : '';
};

function walk(buf, depth, out, inherited = null) {
  const { head, body } = splitHead(buf);
  const h = parseHeaders(head);
  const ct = parseParams(first(h, 'content-type') || (inherited || 'text/plain'));
  const cd = parseParams(first(h, 'content-disposition'));
  if (depth < MAX_DEPTH && ct.value.startsWith('multipart/') && ct.params.boundary) {
    const child = ct.value === 'multipart/digest' ? 'message/rfc822' : null;
    for (const p of splitMultipart(body, ct.params.boundary)) walk(p, depth + 1, out, child);
    return;
  }
  const data = decodeBody(body, first(h, 'content-transfer-encoding'));
  if (depth < MAX_DEPTH && ct.value === 'message/rfc822') {
    const inner = parseHeaders(splitHead(data).head);
    out.forwarded.push({ from: addressOf(first(inner, 'from')), subject: decodeWords(first(inner, 'subject')), date: first(inner, 'date') });
    walk(data, depth + 1, out);
    return;
  }
  const filename = decodeWords(cd.params.filename || ct.params.name || '') || null;
  out.parts.push({ contentType: ct.value, charset: ct.params.charset || null, disposition: cd.value || null, filename, data });
}

/** Parse a whole RFC 5322 message. */
export function parseMessage(raw) {
  const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw), 'utf8');
  const h = parseHeaders(splitHead(buf).head);
  const out = { parts: [], forwarded: [] };
  walk(buf, 0, out);
  const text = out.parts.filter((p) => !p.filename && p.contentType === 'text/plain')
    .map((p) => (/utf-?8/i.test(p.charset || 'utf-8') ? p.data.toString('utf8') : p.data.toString('latin1'))).join('\n');
  return {
    headers: h,
    from: decodeWords(first(h, 'from')),
    fromAddress: addressOf(first(h, 'from')),
    subject: decodeWords(first(h, 'subject')),
    date: first(h, 'date') || null,
    messageId: first(h, 'message-id') || null,
    authResults: (h.get('authentication-results') || []).join(' ; '),
    parts: out.parts,
    forwarded: out.forwarded,
    text,
    attachments: out.parts.filter((p) => p.filename),
  };
}

/**
 * SPF/DKIM/DMARC verdict for the From domain from the receiving server's Authentication-Results header (Gmail adds
 * one). 'pass' (dmarc=pass, or dkim=pass + spf=pass), 'fail' (dmarc=fail), else 'unknown' (header missing).
 */
export function authVerdict(authResults) {
  const a = String(authResults || '').toLowerCase();
  if (!a) return 'unknown';
  if (/\bdmarc=pass\b/.test(a)) return 'pass';
  if (/\bdmarc=fail\b/.test(a)) return 'fail';
  if (/\bdkim=pass\b/.test(a) && /\bspf=pass\b/.test(a)) return 'pass';
  if (/\b(spf|dkim)=fail\b/.test(a) && !/\b(spf|dkim)=pass\b/.test(a)) return 'fail';
  return 'unknown';
}
