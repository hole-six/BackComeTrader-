/* BackComTrader admin: the ONLY data access layer. OWNER: admin-ui.
 * Calls the backend admin API (same-origin /api/admin/*, contract src/api/admin.md + REA docs/research/rea/admin/
 * api-admin.json). Envelope {success, message, data, errors?}; lists = {data:{<resource>:[...], pagination}}.
 *
 * Explicit ?demo=1 uses in-memory fixtures. Live requests always surface network and API errors.
 *
 *   const r = await api.get('/api/admin/users', { page: 1 });   // {ok, status, data, message, errors, demo}
 *   const { rows, total, page, perPage, lastPage } = listOf(r);
 *   await api.patch('/api/admin/transactions/12/status', { status: 'approved', onchain_transaction_id });
 * Test hook: window.__adApiLog = [{method, url, status, demo}].
 */
import { W, ss } from './core.js';
import { adapt, adaptBody, VIRTUAL } from './adapt.js';

const q = new URLSearchParams(location.search);
if (q.get('demo') === '1') ss.set('ad_demo', '1');
if (q.get('live') === '1' || q.get('demo') === '0') ss.set('ad_demo', '0');
const BASE = (document.querySelector('meta[name="bct-api-base"]') || {}).content || W.BCT_API_BASE || '';
let demo = ss.get('ad_demo') === '1';
let mockMod = null;
W.__adApiLog = W.__adApiLog || [];

export const isDemo = () => demo;
function setDemo() {
  if (!demo) { demo = true; }
  W.__adDemo = true;
  W.dispatchEvent(new CustomEvent('ad:demo'));
}
async function mock() { if (!mockMod) mockMod = await import('./mock.js'); return mockMod; }

function qs(query) {
  if (!query) return '';
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v)) v.forEach((x) => p.append(k + '[]', x)); else p.set(k, v);
  }
  const s = p.toString();
  return s ? '?' + s : '';
}

async function viaMock(method, path, query, body) {
  const m = await mock();
  const r = await m.handle(method, path, query || {}, body);
  const status = r.status || 200;
  const out = { ok: status < 400, status, data: r.data === undefined ? null : r.data, message: r.message || null, errors: r.errors || null, demo: true, blob: r.blob || null };
  W.__adApiLog.push({ method, url: path + qs(query), status, demo: true });
  setDemo();
  return out;
}

// One shared POST /api/auth/refresh for parallel 401s (15-min access cookie + rotating refresh cookie).
let refreshing = null;
export function refreshSession() {
  if (!refreshing) {
    refreshing = fetch(BASE + '/api/auth/refresh', { method: 'POST', credentials: 'include', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: '{}' })
      .then((r) => r.ok, () => false).finally(() => { setTimeout(() => { refreshing = null; }, 0); });
  }
  return refreshing;
}

/** request(method, path, {query, body, form, blob}) */
export async function request(method, path, { query, body, form, blob } = {}) {
  if (demo) return viaMock(method, path, query, body || (form ? Object.fromEntries(form) : undefined));
  body = adaptBody(method, path, body);
  const url = BASE + path + qs(query);
  let res;
  const send = () => fetch(url, {
    method, credentials: 'include',
    headers: form ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: form || (body !== undefined && method !== 'GET' ? JSON.stringify(body) : undefined),
  });
  try {
    res = await send();
    // expired access token: refresh once (rotates the refresh cookie, src/api/auth.md) and retry the request
    if (res.status === 401 && !/^\/api\/auth\/(login|logout|refresh)/.test(path) && await refreshSession()) res = await send();
  } catch {
    return { ok: false, status: 0, data: null, message: 'network_error', errors: null, demo: false };
  }
  const ct = res.headers.get('content-type') || '';
  if (blob && res.ok && !ct.includes('json')) {
    W.__adApiLog.push({ method, url, status: res.status, demo: false });
    return { ok: true, status: res.status, data: null, blob: await res.blob(), demo: false };
  }
  let json = null;
  if (ct.includes('json')) { try { json = await res.json(); } catch (e) { json = null; } }
  const virt = VIRTUAL[method + ' ' + path];
  if (virt && res.status === 404) return virt(request, query || {});
  W.__adApiLog.push({ method, url, status: res.status, demo: false });
  let message = json && json.message; let errors = (json && json.errors) || null;
  if (message && typeof message === 'object') { errors = message; message = 'validation_failed'; }
  const okk = res.ok && (!json || json.success !== false);
  let data = json ? (json.data === undefined ? json : json.data) : null;
  if (okk) data = adapt(method, path, data);
  return { ok: okk, status: res.status, data, message: message || null, errors, demo: false };
}
export const api = {
  get: (p, query, o = {}) => request('GET', p, { ...o, query }),
  post: (p, body, o = {}) => request('POST', p, { ...o, body }),
  put: (p, body, o = {}) => request('PUT', p, { ...o, body }),
  patch: (p, body, o = {}) => request('PATCH', p, { ...o, body }),
  del: (p, body, o = {}) => request('DELETE', p, { ...o, body }),
  blob: (p, query) => request('GET', p, { query, blob: true }),
};

/** Normalise a list answer: rows under a resource key or data[], pagination {current_page,last_page|total_pages,total,per_page}. */
export function listOf(r, key) {
  const d = (r && r.data) || {};
  let rows = Array.isArray(d) ? d : key && Array.isArray(d[key]) ? d[key] : null;
  if (!rows) for (const v of Object.values(d)) if (Array.isArray(v)) { rows = v; break; }
  rows = rows || [];
  const p = d.pagination || d.meta || d;
  const total = Number(p.total ?? rows.length) || 0;
  const perPage = Number(p.per_page ?? (rows.length || 15)) || 15;
  const page = Number(p.current_page ?? 1) || 1;
  const lastPage = Number(p.last_page ?? p.total_pages ?? Math.max(1, Math.ceil(total / perPage))) || 1;
  return { rows, total, page, perPage, lastPage, raw: d };
}
/** Human message for a failed call (403 root admin, 409 duplicate, 422 validation, demo/offline). */
const CODES = {
  reminded_recently: ['Khách vừa được nhắc trong 24 giờ qua. Đợi sang ngày sau rồi nhắc tiếp.', 'This customer was reminded in the last 24 hours. Wait a day before the next reminder.'],
  paused: ['Khách đang bị tạm khoá, không cần nhắc nữa.', 'This customer is already paused.'],
  already_paused: ['Khách đã bị tạm khoá rồi.', 'This customer is already paused.'],
  not_paused: ['Khách không bị tạm khoá.', 'This customer is not paused.'],
  xm_check_failed: ['Chưa xác minh được với XM. Kiểm tra lại API hoặc đối chiếu trong XM Partners.', 'XM verification is unavailable. Recheck the API or look up the account in XM Partners.'],
  xm_not_our_client: ['XM không thấy số tài khoản này dưới tài khoản đối tác của bạn.', 'XM does not list this account under your partner accounts.'],
  xm_client_id_required: ['Cần Client ID giao dịch XM hợp lệ để kiểm tra trước khi duyệt.', 'A valid XM trading Client ID is required before approval.'],
  ib_partner_confirmation_required: ['Cần đối chiếu ID và thông tin đối tác trong XM Partners trước khi duyệt.', 'Confirm the partner ID and registration details in XM Partners before approval.'],
  ib_account_taken: ['ID đối tác XM này đã được duyệt cho một tài khoản khác.', 'This XM partner ID has been approved for another account.'],
  xm_not_configured: ['Chưa cài token API XM.', 'XM API tokens are not set up.'],
  exness_check_failed: ['Chưa hỏi được Exness, thử lại sau ít phút.', 'Exness could not be asked, try again shortly.'],
  exness_not_our_client: ['Exness không xác nhận khách này thuộc IB của bạn.', 'Exness does not list this customer under your IB.'],
  exness_other_code: ['Khách thuộc mã link khác, không phải bc1000 / doitacsan.', 'The client is on another link code.'],
  exness_account_mismatch: ['Số tài khoản bạn nhập không thuộc email này.', 'That account number does not belong to this e-mail.'],
  fx_account_taken: ['Số tài khoản này đã gắn với khách khác.', 'This account is linked to another customer.'],
  root_admin_only: ['Chỉ root admin được thực hiện thao tác này.', 'Only the root admin can do this.'],
  audit_required: ['Lệnh này vượt ngưỡng kiểm toán bắt buộc — mở hồ sơ kiểm toán rồi duyệt ở đó.', 'This request is above the mandatory-audit threshold — open the audit file and approve there.'],
  invalid_code: ['Mã không đúng hoặc đã hết hạn.', 'The code is wrong or has expired.'],
  already_applied: ['Thao tác này đã được áp dụng (trùng request_id).', 'Already applied (duplicate request_id).'],
  insufficient_funds: ['Số dư không đủ.', 'Insufficient balance.'],
  watch_video_first: ['Cần xem video trước khi duyệt.', 'Watch the video before approving.'],
  invalid_transition: ['Trạng thái hiện tại không cho phép thao tác này.', 'The current status does not allow this.'],
  csv_import_only: ['Sàn này chưa có API — dùng Affiliate Import.', 'This broker has no API — use Affiliate Import.'],
  store_in_env: ['Khoá API chỉ lưu trong api.env, không lưu qua admin.', 'API keys live only in api.env, not in the admin.'],
  editor_cannot_publish: ['Biên tập viên chỉ lưu nháp.', 'Editors can only save drafts.'],
  editor_cannot_edit_published: ['Biên tập viên không sửa được bài đã xuất bản.', 'Editors cannot edit published items.'],
  two_factor_setup_required: ['Cần bật 2FA cho tài khoản admin trước.', 'Turn on 2FA for this admin account first.'],
  mail_not_configured: ['Chưa cấu hình gửi mail (SMTP).', 'Mail (SMTP) is not configured.'],
  integration_not_configured: ['Tích hợp này chưa có khoá — xem Tích Hợp & Khoá.', 'This integration has no keys yet — see Integrations & Keys.'],
  batch_locked: ['Đợt đã khoá (đã duyệt hoặc từ chối).', 'The batch is locked (approved or rejected).'],
  wallet_not_empty: ['Ví khách còn tiền.', 'The customer wallet is not empty.'],
  nothing_to_import: ['Không có dòng nào để import.', 'Nothing to import.'],
  xls_not_supported: ['File .xls cũ không hỗ trợ — lưu lại dạng .xlsx hoặc .csv.', 'Legacy .xls is not supported — save as .xlsx or .csv.'],
  forbidden: ['Tài khoản không có quyền thao tác này.', 'Your account lacks the permission for this.'],
};
export function errText(r, L) {
  if (!r) return L('Action failed', 'Action failed');
  if (r.message && CODES[r.message]) return L(...CODES[r.message]);
  if (r.status === 404 && r.message === 'not_found' && !r.demo) return L('Tính năng này chưa có trên backend v1 (ADM-95).', 'This feature is not in backend v1 yet (ADM-95).');
  if (r.status === 403) return r.message && r.message !== 'forbidden' ? r.message : L('Chỉ root admin được thực hiện thao tác này.', 'Only the root admin can do this.');
  if (r.status === 409) return L('Thao tác này đã được áp dụng (trùng request_id).', 'Already applied (duplicate request_id).');
  if (r.status === 401) return L('Phiên đăng nhập đã hết hạn.', 'Your session has expired.');
  if (r.status === 0) return L('Không gọi được máy chủ.', 'Cannot reach the server.');
  if (r.errors) { const v = Object.values(r.errors)[0]; if (v) return Array.isArray(v) ? String(v[0]) : String(v); }
  return r.message || L('Action failed', 'Action failed');
}
/** Request id for idempotent money moves (ADM-7/39). */
export const requestId = () => (W.crypto && W.crypto.randomUUID ? W.crypto.randomUUID() : 'rq-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
