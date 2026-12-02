/* BackComTrader admin: the ONLY data access layer. OWNER: admin-ui.
 * Calls the backend admin API (same-origin /api/admin/*, contract src/api/admin.md + REA docs/research/rea/admin/
 * api-admin.json). Envelope {success, message, data, errors?}; lists = {data:{<resource>:[...], pagination}}.
 *
 * DEMO mode: when no backend answers (network error, or 404/405/501/502/503/504 without the JSON envelope), the call is
 * served by /assets/js/admin/mock.js: clearly fake data (names "Demo …", e-mails @demo.invalid), kept in memory for
 * the tab. A "Demo data" badge shows in the top bar (event 'ad:demo'). ?demo=1 forces demo; ?live=1 forces the API.
 *
 *   const r = await api.get('/api/admin/users', { page: 1 });   // {ok, status, data, message, errors, demo}
 *   const { rows, total, page, perPage, lastPage } = listOf(r);
 *   await api.patch('/api/admin/transactions/12/status', { status: 'approved', onchain_transaction_id });
 * Test hook: window.__adApiLog = [{method, url, status, demo}].
 */
import { W, ss } from './core.js';

const q = new URLSearchParams(location.search);
if (q.get('demo') === '1') ss.set('ad_demo', '1');
if (q.get('live') === '1' || q.get('demo') === '0') ss.set('ad_demo', '0');
const BASE = (document.querySelector('meta[name="bct-api-base"]') || {}).content || W.BCT_API_BASE || '';
let demo = ss.get('ad_demo') === '1';
const forcedLive = ss.get('ad_demo') === '0';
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
const NO_BACKEND = [404, 405, 501, 502, 503, 504];

async function viaMock(method, path, query, body) {
  const m = await mock();
  const r = await m.handle(method, path, query || {}, body);
  const status = r.status || 200;
  const out = { ok: status < 400, status, data: r.data === undefined ? null : r.data, message: r.message || null, errors: r.errors || null, demo: true, blob: r.blob || null };
  W.__adApiLog.push({ method, url: path + qs(query), status, demo: true });
  setDemo();
  return out;
}

/** request(method, path, {query, body, form, blob}) */
export async function request(method, path, { query, body, form, blob } = {}) {
  if (demo && !forcedLive) return viaMock(method, path, query, body || (form ? Object.fromEntries(form) : undefined));
  const url = BASE + path + qs(query);
  let res;
  try {
    res = await fetch(url, {
      method, credentials: 'include',
      headers: form ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: form || (body !== undefined && method !== 'GET' ? JSON.stringify(body) : undefined),
    });
  } catch (e) {
    if (forcedLive) return { ok: false, status: 0, data: null, message: 'network_error', errors: null, demo: false };
    return viaMock(method, path, query, body);
  }
  const ct = res.headers.get('content-type') || '';
  if (blob && res.ok && !ct.includes('json')) {
    W.__adApiLog.push({ method, url, status: res.status, demo: false });
    return { ok: true, status: res.status, data: null, blob: await res.blob(), demo: false };
  }
  let json = null;
  if (ct.includes('json')) { try { json = await res.json(); } catch (e) { json = null; } }
  const enveloped = json && typeof json === 'object' && ('success' in json || 'data' in json || 'message' in json);
  if (!enveloped && NO_BACKEND.includes(res.status) && !forcedLive) return viaMock(method, path, query, body);
  W.__adApiLog.push({ method, url, status: res.status, demo: false });
  let message = json && json.message; let errors = (json && json.errors) || null;
  if (message && typeof message === 'object') { errors = message; message = 'validation_failed'; }
  return { ok: res.ok && (!json || json.success !== false), status: res.status, data: json ? (json.data === undefined ? json : json.data) : null, message: message || null, errors, demo: false };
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
export function errText(r, L) {
  if (!r) return L('Action failed', 'Action failed');
  if (r.status === 403) return r.message && r.message !== 'forbidden' ? r.message : L('Chỉ root admin được thực hiện thao tác này.', 'Only the root admin can do this.');
  if (r.status === 409) return L('Thao tác này đã được áp dụng (trùng request_id).', 'Already applied (duplicate request_id).');
  if (r.status === 401) return L('Phiên đăng nhập đã hết hạn.', 'Your session has expired.');
  if (r.status === 0) return L('Không gọi được máy chủ.', 'Cannot reach the server.');
  if (r.errors) { const v = Object.values(r.errors)[0]; if (v) return Array.isArray(v) ? String(v[0]) : String(v); }
  return r.message || L('Action failed', 'Action failed');
}
/** Request id for idempotent money moves (ADM-7/39). */
export const requestId = () => (W.crypto && W.crypto.randomUUID ? W.crypto.randomUUID() : 'rq-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
