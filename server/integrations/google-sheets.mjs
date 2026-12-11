// Google Sheets API v4 with a service account (no SDK): a signed JWT is exchanged for an access token
// (https://developers.google.com/identity/protocols/oauth2/service-account#httprest), then the values of whole tabs are
// replaced. The owner shares the spreadsheet with the service account's e-mail as an editor.
import { createSign, createPrivateKey } from 'node:crypto';

export const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const API = 'https://sheets.googleapis.com/v4/spreadsheets';
const b64u = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');

export class SheetsError extends Error {
  constructor(message, { status = null, code = null } = {}) { super(message); this.status = status; this.code = code; }
}

/** The key file Google downloads ("type": "service_account"). Throws a message that never contains the key. */
export function parseServiceAccount(text) {
  let j;
  try { j = typeof text === 'string' ? JSON.parse(text) : text; } catch { throw new SheetsError('not a JSON file', { code: 'bad_key' }); }
  if (!j || j.type !== 'service_account' || !/^[^@\s]+@[^@\s]+\.iam\.gserviceaccount\.com$/.test(j.client_email || '') || !/-----BEGIN PRIVATE KEY-----/.test(j.private_key || '')) {
    throw new SheetsError('not a Google service account key file (type service_account, client_email, private_key)', { code: 'bad_key' });
  }
  try { createPrivateKey(j.private_key); } catch { throw new SheetsError('the private key in the file cannot be read', { code: 'bad_key' }); }
  return { client_email: j.client_email, private_key: j.private_key, token_uri: j.token_uri || 'https://oauth2.googleapis.com/token', project_id: j.project_id || null };
}

/** Spreadsheet id from a full URL or the id itself. */
export function sheetIdFrom(input) {
  const s = String(input || '').trim();
  const m = /\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/.exec(s) || /^([A-Za-z0-9_-]{20,})$/.exec(s);
  return m ? m[1] : null;
}

/** Column letters for a 1-based index (1 -> A, 27 -> AA). */
export const col = (n) => { let s = ''; for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s; return s; };
const quote = (title) => `'${String(title).replace(/'/g, "''")}'`;

export function createSheetsClient({ sa, fetchImpl = globalThis.fetch, now = Date.now }) {
  let token = null, tokenExp = 0;

  async function accessToken() {
    if (token && now() < tokenExp - 60_000) return token;
    const iat = Math.floor(now() / 1000);
    const unsigned = `${b64u({ alg: 'RS256', typ: 'JWT' })}.${b64u({ iss: sa.client_email, scope: SCOPE, aud: sa.token_uri, iat, exp: iat + 3600 })}`;
    const signature = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key).toString('base64url');
    const r = await fetchImpl(sa.token_uri, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }).toString(),
      signal: AbortSignal.timeout(30_000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new SheetsError(`Google sign-in failed (HTTP ${r.status}${j.error ? ': ' + j.error : ''})`, { status: r.status, code: 'auth' });
    token = j.access_token;
    tokenExp = now() + (Number(j.expires_in) || 3600) * 1000;
    return token;
  }

  async function call(method, url, body) {
    const r = await fetchImpl(url, {
      method, headers: { Authorization: `Bearer ${await accessToken()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60_000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = j?.error?.message || `HTTP ${r.status}`;
      const hint = r.status === 403 ? ' (share the spreadsheet with the service account e-mail as an editor, and enable the Google Sheets API)' : r.status === 404 ? ' (spreadsheet not found: check the link)' : '';
      throw new SheetsError(`Google Sheets: ${msg}${hint}`, { status: r.status, code: r.status === 403 ? 'forbidden' : r.status === 404 ? 'not_found' : 'api' });
    }
    return j;
  }

  return {
    email: sa.client_email,
    call,

    /** Title of the spreadsheet (connection test). */
    async info(id) {
      const j = await call('GET', `${API}/${id}?fields=properties.title,sheets.properties(title,sheetId)`);
      return { title: j.properties?.title || '', tabs: (j.sheets || []).map((s) => s.properties.title) };
    },

    /**
     * Replace the content of each tab (created when missing), freeze and bold the header row, size the grid to fit.
     * Other tabs of the spreadsheet are left alone.
     */
    async writeTabs(id, tabs) {
      const meta = await call('GET', `${API}/${id}?fields=sheets.properties(title,sheetId)`);
      const have = new Map((meta.sheets || []).map((s) => [s.properties.title, s.properties.sheetId]));
      const missing = tabs.filter((t) => !have.has(t.title));
      if (missing.length) {
        const r = await call('POST', `${API}/${id}:batchUpdate`, { requests: missing.map((t) => ({ addSheet: { properties: { title: t.title } } })) });
        for (const rep of r.replies || []) if (rep.addSheet) have.set(rep.addSheet.properties.title, rep.addSheet.properties.sheetId);
      }
      const width = (t) => Math.max(1, ...t.rows.map((r) => r.length));
      await call('POST', `${API}/${id}:batchUpdate`, { requests: tabs.flatMap((t) => [
        { updateSheetProperties: { properties: { sheetId: have.get(t.title), gridProperties: { rowCount: Math.max(t.rows.length + 20, 100), columnCount: Math.max(width(t), 10), frozenRowCount: t.frozen ?? 1 } }, fields: 'gridProperties(rowCount,columnCount,frozenRowCount)' } },
        { repeatCell: { range: { sheetId: have.get(t.title), startRowIndex: (t.headerRow ?? 1) - 1, endRowIndex: t.headerRow ?? 1 }, cell: { userEnteredFormat: { textFormat: { bold: true }, backgroundColor: { red: 0.93, green: 0.95, blue: 0.98 } } }, fields: 'userEnteredFormat(textFormat,backgroundColor)' } },
      ]) });
      await call('POST', `${API}/${id}/values:batchClear`, { ranges: tabs.map((t) => quote(t.title)) });
      await call('POST', `${API}/${id}/values:batchUpdate`, {
        valueInputOption: 'RAW',
        data: tabs.map((t) => ({ range: `${quote(t.title)}!A1:${col(width(t))}${Math.max(1, t.rows.length)}`, values: t.rows.map((r) => r.map((v) => (v === null || v === undefined ? '' : v))) })),
      });
      return { tabs: tabs.length, rows: tabs.reduce((n, t) => n + Math.max(0, t.rows.length - (t.headerRow ?? 1)), 0) };
    },
  };
}
