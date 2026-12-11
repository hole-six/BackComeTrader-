// Google Sheets API v4 with a service account (no SDK): a signed JWT is exchanged for an access token
// (https://developers.google.com/identity/protocols/oauth2/service-account#httprest), then whole tabs are rewritten and
// styled like a Google Sheets table: purple header, banded rows, coloured status chips, filter buttons, tab colours.
// The owner shares the spreadsheet with the service account's e-mail as an editor.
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

// ---- look (colours of the Google Sheets table the owner showed: purple header, light bands, pastel chips)
const rgb = (hex) => ({ red: parseInt(hex.slice(1, 3), 16) / 255, green: parseInt(hex.slice(3, 5), 16) / 255, blue: parseInt(hex.slice(5, 7), 16) / 255 });
export const THEME = {
  header: '#5B3D9E', headerText: '#FFFFFF', band1: '#FFFFFF', band2: '#F6F3FC', label: '#F6F3FC',
};
/** Cell text -> chip colours (background, text). Matched as "starts with", except exact words marked exact. */
export const CHIPS = [
  ['Đã duyệt', '#D3F0D6', '#1E6B2E'], ['Chờ duyệt', '#FFF0C2', '#7A5A00'], ['Từ chối', '#FAD3CC', '#A1261A'], ['Đã gỡ', '#ECEDEF', '#5F6368'],
  ['Chưa kết nối', '#F1F3F4', '#80868B'], ['Đang giao dịch', '#D3F0D6', '#1E6B2E'], ['Ngừng giao dịch', '#FFE3C7', '#8A4B08'], ['Chưa có giao dịch', '#F1F3F4', '#80868B'],
  ['Thuộc mã', '#D7E8FF', '#174EA6'], ['Thuộc tài khoản', '#D7E8FF', '#174EA6'], ['Không thuộc', '#FAD3CC', '#A1261A'], ['Lỗi API', '#FFE3C7', '#8A4B08'],
  ['Đang chờ duyệt', '#FFF0C2', '#7A5A00'], ['Bị từ chối', '#FAD3CC', '#A1261A'], ['Chưa gửi', '#F1F3F4', '#80868B'],
  ['IB', '#E8DDFB', '#4A2C91', true], ['Khách', '#D7E8FF', '#174EA6', true], ['Có', '#D3F0D6', '#1E6B2E', true], ['Chưa', '#FFF0C2', '#7A5A00', true],
  ['Không', '#F1F3F4', '#80868B', true], ['Bật', '#D3F0D6', '#1E6B2E', true], ['Tắt', '#F1F3F4', '#80868B', true], ['Hoạt động', '#D3F0D6', '#1E6B2E', true],
];

/** Formatting requests for one tab (sheetId, shape, existing bandings / rules to remove). Pure: tests read it. */
export function styleRequests(tab, { sheetId, rows, cols, bandings = [], ruleCount = 0 }) {
  const range = (r0, r1, c0 = 0, c1 = cols) => ({ sheetId, startRowIndex: r0, endRowIndex: r1, startColumnIndex: c0, endColumnIndex: c1 });
  const headers = tab.headerRows || [0];
  const req = [
    ...bandings.map((id) => ({ deleteBanding: { bandedRangeId: id } })),
    ...Array.from({ length: ruleCount }, () => ({ deleteConditionalFormatRule: { sheetId, index: 0 } })),
    { updateSheetProperties: { properties: { sheetId, tabColorStyle: { rgbColor: rgb(tab.color || THEME.header) }, gridProperties: { frozenRowCount: tab.list === false ? 0 : 1, frozenColumnCount: tab.frozenCols || 0, hideGridlines: true } },
      fields: 'tabColorStyle,gridProperties(frozenRowCount,frozenColumnCount,hideGridlines)' } },
    // the whole sheet: plain text, vertically centred, no cell colour of its own (backgroundColor in the mask without a
    // value clears it, so the banding shows through)
    { repeatCell: { range: { sheetId }, cell: { userEnteredFormat: { verticalAlignment: 'MIDDLE', textFormat: { fontFamily: 'Roboto', fontSize: 10, bold: false, foregroundColor: rgb('#202124') } } },
      fields: 'userEnteredFormat(verticalAlignment,textFormat,backgroundColor,numberFormat,horizontalAlignment)' } },
    { updateDimensionProperties: { range: { sheetId, dimension: 'ROWS', startIndex: 0, endIndex: Math.max(rows, 1) }, properties: { pixelSize: 30 }, fields: 'pixelSize' } },
  ];
  if (tab.list !== false && rows > 1) {
    req.push({ addBanding: { bandedRange: { range: range(0, rows), rowProperties: { headerColor: rgb(THEME.header), firstBandColor: rgb(THEME.band1), secondBandColor: rgb(THEME.band2) } } } });
    req.push({ setBasicFilter: { filter: { range: range(0, rows) } } });
  }
  for (const h of headers) {
    req.push({ repeatCell: { range: range(h, h + 1, 0, (tab.rows[h] || []).length || cols), cell: { userEnteredFormat: { backgroundColor: rgb(THEME.header), textFormat: { bold: true, fontSize: 10, foregroundColor: rgb(THEME.headerText) }, verticalAlignment: 'MIDDLE', wrapStrategy: 'OVERFLOW_CELL' } },
      fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment,wrapStrategy)' } });
    req.push({ updateDimensionProperties: { range: { sheetId, dimension: 'ROWS', startIndex: h, endIndex: h + 1 }, properties: { pixelSize: 40 }, fields: 'pixelSize' } });
  }
  // a key/value table (overview): bold labels on a light column
  if (tab.labelRows) req.push({ repeatCell: { range: range(1, tab.labelRows, 0, 1), cell: { userEnteredFormat: { backgroundColor: rgb(THEME.label), textFormat: { bold: true, fontSize: 10, foregroundColor: rgb('#3F2A75') } } }, fields: 'userEnteredFormat(backgroundColor,textFormat)' } });
  // number columns: money with two decimals, lots up to two
  (tab.rows[headers[0]] || []).forEach((name, c) => {
    const pattern = /USD/.test(String(name)) ? '#,##0.00' : /lot|Lot|Khối lượng/.test(String(name)) ? '#,##0.##' : null;
    if (pattern && rows > headers[0] + 1) req.push({ repeatCell: { range: range(headers[0] + 1, rows, c, c + 1), cell: { userEnteredFormat: { numberFormat: { type: 'NUMBER', pattern }, horizontalAlignment: 'RIGHT' } }, fields: 'userEnteredFormat(numberFormat,horizontalAlignment)' } });
  });
  // status chips on the data rows
  const body = [range(1, Math.max(rows, 2))];
  CHIPS.forEach(([text, bg, fg, exact], index) => req.push({ addConditionalFormatRule: { index, rule: { ranges: body, booleanRule: {
    condition: { type: exact ? 'TEXT_EQ' : 'TEXT_STARTS_WITH', values: [{ userEnteredValue: text }] },
    format: { backgroundColor: rgb(bg), textFormat: { foregroundColor: rgb(fg), bold: true } },
  } } } }));
  // roomy columns (owner: "đừng nhúm lại"): wide enough for the longest header or value on one line, plus padding
  columnWidths(tab, cols).forEach((px, c) => req.push({ updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: c, endIndex: c + 1 }, properties: { pixelSize: px }, fields: 'pixelSize' } }));
  return req;
}

/** Pixel width per column: longest text (bold headers count wider) at ~8px a character, +40 padding, 120..480. */
export function columnWidths(tab, cols) {
  const headers = new Set(tab.headerRows || [0]);
  return Array.from({ length: cols }, (_, c) => {
    let w = 0;
    tab.rows.forEach((r, i) => {
      const v = r[c];
      if (v === null || v === undefined || v === '') return;
      const text = typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(v);
      w = Math.max(w, [...text].length * (headers.has(i) ? 9 : 8));
    });
    return Math.min(480, Math.max(120, w + 40));
  });
}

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

    /** One cell's value (the overview's "checked at" time when nothing else changed). */
    async setCell(id, title, a1, value) {
      return call('PUT', `${API}/${id}/values/${encodeURIComponent(`${quote(title)}!${a1}`)}?valueInputOption=RAW`, { values: [[value]] });
    },

    /** Title of the spreadsheet (connection test). */
    async info(id) {
      const j = await call('GET', `${API}/${id}?fields=properties.title,sheets.properties(title,sheetId)`);
      return { title: j.properties?.title || '', tabs: (j.sheets || []).map((s) => s.properties.title) };
    },

    /**
     * Rewrite each tab (created when missing): values first, then the rows left over from a longer earlier version are
     * cleared, so the sheet never shows an empty moment. `restyle` = titles of the tabs to style again (shape changed,
     * new tab, or a forced sync); other tabs of the spreadsheet are left alone. Tabs appear in the given order after
     * the owner's own tabs.
     */
    async writeTabs(id, tabs, { restyle = null, retire = [] } = {}) {
      const fields = 'sheets(properties(title,sheetId,index,gridProperties(rowCount,columnCount)),bandedRanges(bandedRangeId),conditionalFormats(booleanRule(condition(type))))';
      const meta = await call('GET', `${API}/${id}?fields=${encodeURIComponent(fields)}`);
      const have = new Map((meta.sheets || []).map((s) => [s.properties.title, s]));
      const ours = new Set(tabs.map((t) => t.title));
      const own = (meta.sheets || []).filter((s) => !ours.has(s.properties.title) && !retire.includes(s.properties.title)).length;
      const width = (t) => Math.max(1, ...t.rows.map((r) => r.length));
      const created = new Set();
      // tabs of an earlier layout (e.g. one 'Vantage' tab, now Khách / IB) are removed
      const gone = retire.filter((title) => have.has(title) && !ours.has(title));
      if (gone.length) {
        await call('POST', `${API}/${id}:batchUpdate`, { requests: gone.map((title) => ({ deleteSheet: { sheetId: have.get(title).properties.sheetId } })) });
        for (const title of gone) have.delete(title);
      }
      const missing = tabs.filter((t) => !have.has(t.title));
      if (missing.length) {
        const r = await call('POST', `${API}/${id}:batchUpdate`, { requests: missing.map((t) => ({ addSheet: { properties: { title: t.title } } })) });
        for (const rep of r.replies || []) if (rep.addSheet) {
          have.set(rep.addSheet.properties.title, { properties: { ...rep.addSheet.properties, gridProperties: rep.addSheet.properties.gridProperties || { rowCount: 1000, columnCount: 26 } }, bandedRanges: [], conditionalFormats: [] });
          created.add(rep.addSheet.properties.title);
        }
      }
      // grid large enough for the new values, tabs in order
      const grid = [];
      tabs.forEach((t, i) => {
        const s = have.get(t.title);
        const g = s.properties.gridProperties || {};
        const needRows = Math.max(t.rows.length + 20, 100), needCols = Math.max(width(t), 10);
        if ((g.rowCount || 0) < needRows || (g.columnCount || 0) < needCols || s.properties.index !== own + i) {
          grid.push({ updateSheetProperties: { properties: { sheetId: s.properties.sheetId, index: own + i, gridProperties: { rowCount: Math.max(g.rowCount || 0, needRows), columnCount: Math.max(g.columnCount || 0, needCols) } }, fields: 'index,gridProperties(rowCount,columnCount)' } });
          s.properties.gridProperties = { rowCount: Math.max(g.rowCount || 0, needRows), columnCount: Math.max(g.columnCount || 0, needCols) };
        }
      });
      if (grid.length) await call('POST', `${API}/${id}:batchUpdate`, { requests: grid });
      await call('POST', `${API}/${id}/values:batchUpdate`, {
        valueInputOption: 'RAW',
        data: tabs.map((t) => ({ range: `${quote(t.title)}!A1:${col(width(t))}${Math.max(1, t.rows.length)}`, values: t.rows.map((r) => Array.from({ length: width(t) }, (_, c) => (r[c] === null || r[c] === undefined ? '' : r[c]))) })),
      });
      const leftovers = tabs.map((t) => { const g = have.get(t.title).properties.gridProperties; return `${quote(t.title)}!A${t.rows.length + 1}:${col(g.columnCount || 26)}${g.rowCount || 1000}`; });
      await call('POST', `${API}/${id}/values:batchClear`, { ranges: leftovers });
      const styled = tabs.filter((t) => created.has(t.title) || !restyle || restyle.has(t.title));
      if (styled.length) {
        await call('POST', `${API}/${id}:batchUpdate`, { requests: styled.flatMap((t) => {
          const s = have.get(t.title);
          return styleRequests(t, { sheetId: s.properties.sheetId, rows: t.rows.length, cols: width(t), bandings: (s.bandedRanges || []).map((b) => b.bandedRangeId), ruleCount: (s.conditionalFormats || []).length });
        }) });
      }
      return { tabs: tabs.length, rows: tabs.reduce((n, t) => n + Math.max(0, t.rows.length - 1), 0), styled: styled.length };
    },
  };
}
