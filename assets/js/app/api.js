/* BackComTrader app — the ONLY data access layer (ES module). OWNER: app builder 1.
 *
 * It calls the same endpoints as the source app (docs/research/rea/app/endpoints.json, contract src/api/app.md), prefixed
 * by a configurable API_BASE (<meta name="bct-api-base">, or window.BCT_API_BASE; default '' = same origin). When no
 * backend answers (network error, 404/405/501/502/503/504 without the JSON envelope, or 404 "not_found"), the call is
 * served by DEMO mode: handlers registered with registerMock(), backed by /assets/js/app/mock/*.json — realistic but
 * clearly fake data, never real account data. Any demo answer shows the small "Demo data" badge (event 'bct:demo').
 *
 *   import { api, t, fmt, rules, lang, appHref, registerMock, loadMock, demoDb } from '/assets/js/app/api.js';
 *   const r = await api.get('/api/user/user-exchanges');          // {ok, status, message, data, errors, demo}
 *   const r2 = await api.post('/api/user/tickets', {subject, content});
 *   registerMock('GET', '/api/user/tickets/{id}', async ({params, query, body, db}) => ({ data: {...} }));
 *     // handler returns {data, message?, status?, success?, errors?}; status >= 400 => ok:false. Later registrations win.
 *   const json = await loadMock('support');                      // fetch /assets/js/app/mock/support.json (cached)
 *   demoDb.get('tickets', defaultValue) / demoDb.set('tickets', value)   // localStorage-backed demo store (writes)
 *
 * Query flags: ?demo=1 forces demo for this tab, ?demo=0 / ?live=1 forces the live API only.
 * Test hook: window.__bctApiLog = [{method, url, demo, status}] (every call, also demo ones).
 * Envelope: {success, message, data, errors?}; `message` objects are normalised into `errors` (source rt()).
 */

const W = window;
const D = document;

// ------------------------------------------------------------------------------------------------ boot / i18n
const readJson = (id) => { try { return JSON.parse(D.getElementById(id).textContent); } catch (e) { return null; } };
export const boot = readJson('ap-boot') || { lang: ({ 'zh-tw': 'tw', fil: 'tl' })[(D.documentElement.lang || 'en').toLowerCase()] || (D.documentElement.lang || 'en').slice(0, 2), path: location.pathname, prefix: '/app', alt: {} };
// `lang` is the language of the inline vi/en strings in the page scripts: 'vi' or 'en' (every other language reads English there).
// `uiLang` is the real language code of the page (any language of src/config/langs.mjs, e.g. 'ko'); its dictionary is in #ap-i18n.
export const lang = boot.lang === 'vi' ? 'vi' : 'en';
export const uiLang = typeof boot.lang === 'string' && /^[a-z]{2}$/.test(boot.lang) ? boot.lang : lang;
const I18N = readJson('ap-i18n') || {};
const interp = (s, v) => (v ? String(s).replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (k in v ? v[k] : m)) : s);
/** t('dashboard:home.kpi.earned', {vars}) — client dictionary embedded by the shell (src/pages/app/_shell.mjs). */
export function t(key, vars) { const s = I18N[key]; return s === undefined ? key : interp(s, vars); }
export function addStrings(obj) { Object.assign(I18N, obj || {}); }
/** App URL for the current language: appHref('/rebates/crypto') -> /app/rebates/crypto | /vi/app/rebates/crypto */
export const appHref = (p = '') => (boot.prefix || (lang === 'vi' ? '/vi/app' : '/app')) + (p === '/' ? '' : p);
export const appPath = () => {
  const p = location.pathname.replace(/\/+$/, '');
  const m = p.match(/^(?:\/[a-z]{2})?\/app(\/.*)?$/);
  return (m && m[1]) || '/';
};

// ------------------------------------------------------------------------------------------------ storage
export const ls = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};
export const ss = {
  get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} },
  del(k) { try { sessionStorage.removeItem(k); } catch (e) {} },
};

// ------------------------------------------------------------------------------------------------ formatters (source ports)
const num = (x) => { const n = typeof x === 'number' ? x : parseFloat(x); return Number.isFinite(n) ? n : 0; };
/** CZ(x, d=2): toLocaleString en-US with d decimals; non-numbers -> 0 (pretty/2733 L225). */
export function money(x, d = 2) { return num(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
/** Dashboard volume S(x): >=1e9 $x.xB, >=1e6 $x.xM, >=1e4 $x.xK, else $CZ(x). */
export function volume(x) {
  const n = num(x);
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(1) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e4) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + money(n);
}
/** Ticker price by instrument digits. */
export const price = (p, d) => Number(p).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
/** Balance hidden mask: every digit becomes 8. */
export const maskDigits = (s) => String(s).replace(/\d/g, '8');
/** Relative "synced" time w(date, lang): never / just now / Nm ago / Nh ago / Nd ago (VI: phút/giờ/ngày trước). */
export function syncAgo(date, l = lang, now = Date.now()) {
  if (!date) return l === 'vi' ? 'chưa đồng bộ' : 'never';
  const s = Math.max(0, Math.floor((now - new Date(date).getTime()) / 1000));
  if (s < 60) return l === 'vi' ? 'vừa xong' : 'just now';
  const m = Math.floor(s / 60); if (m < 60) return l === 'vi' ? `${m} phút trước` : `${m}m ago`;
  const h = Math.floor(m / 60); if (h < 24) return l === 'vi' ? `${h} giờ trước` : `${h}h ago`;
  const d = Math.floor(h / 24); return l === 'vi' ? `${d} ngày trước` : `${d}d ago`;
}
/** Notification time: "about 1 hour ago" style (date-fns formatDistanceToNow-like, EN/VI). */
export function timeAgo(date, l = lang, now = Date.now()) {
  const s = Math.max(0, (now - new Date(date).getTime()) / 1000);
  const vi = l === 'vi';
  const m = Math.round(s / 60), h = Math.round(s / 3600), d = Math.round(s / 86400), mo = Math.round(s / 2592000);
  if (s < 30) return vi ? 'vừa xong' : 'less than a minute ago';
  if (m < 45) return vi ? `${Math.max(1, m)} phút trước` : `${Math.max(1, m)} minute${m > 1 ? 's' : ''} ago`;
  if (h < 24) return vi ? `khoảng ${h} giờ trước` : `about ${h} hour${h > 1 ? 's' : ''} ago`;
  if (d < 30) return vi ? `${d} ngày trước` : `${d} day${d > 1 ? 's' : ''} ago`;
  return vi ? `${mo} tháng trước` : `${mo} month${mo > 1 ? 's' : ''} ago`;
}
/** Storage URL normaliser v(url) (pretty/5940): the source app host|localhost /storage/... -> relative. */
// any app(-v2).<domain> host (the legacy storage host included) or our own domain / localhost
const STORAGE_RE = /^https?:\/\/(?:app(?:-v2)?\.[\w-]+\.[a-z]{2,}|(?:www\.)?backcomtrader\.vn|localhost(?::\d+)?|127\.0\.0\.1(?::\d+)?)(\/storage\/.*)$/;
export function assetUrl(u) {
  if (!u) return null;
  const m = String(u).match(STORAGE_RE);
  return m ? m[1] : u.startsWith('/') ? u : u.startsWith('http') ? u : '/' + u;
}
/** Status group fb(status) (source port): verified | pending | rejected | inactive (anything else, null included). */
export function statusGroup(s) {
  const v = String(s == null ? '' : s).toLowerCase();
  return ['verified', 'approved', 'connected', 'active'].includes(v) ? 'verified' : v === 'pending' ? 'pending' : v === 'rejected' ? 'rejected' : 'inactive';
}
/** Tier modal highlight ed(userTier, tierName): API Basic -> Silver, Pro -> Gold, Elite -> Diamond + Platinum. */
export const tierMatches = (userTier, name) => { const a = { Basic: ['Silver'], Pro: ['Gold'], Elite: ['Diamond', 'Platinum'] }; return userTier === name || (!!a[userTier] && a[userTier].includes(name)); };
/** Tier badge from user.tier (APP-70/82): missing/"Basic" -> Silver (silver style), else upper-cased (gold style). */
export function tierBadge(tier) {
  const v = typeof tier === 'string' && tier ? tier : 'Basic';
  return v === 'Basic' ? { text: 'Silver', style: 'silver' } : { text: v.toUpperCase(), style: 'gold' };
}
export const TIERS = [
  { name: 'Platinum', bonus: 10, volumeRequired: 1e7 },
  { name: 'Diamond', bonus: 5, volumeRequired: 3e6 },
  { name: 'Gold', bonus: 3, volumeRequired: 1e6 },
  { name: 'Silver', bonus: 0, volumeRequired: 0 },
];
/** Greeting key by local hour: <12 morning, <18 afternoon, else evening. */
export const greetingKey = (h = new Date().getHours()) => (h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening');
export const initial = (u) => ((u && ((u.name && u.name[0]) || (u.email && u.email[0]))) || 'U').toUpperCase();
export const fmt = { money, volume, price, maskDigits, syncAgo, timeAgo, assetUrl, statusGroup, tierBadge, tierMatches, greetingKey, initial };

// ------------------------------------------------------------------------------------------------ validation rules (source ports)
/** Login email FH (pretty/pages_login): trimmed. */
export const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export const ASCII_RE = /^[\x00-\x7F]*$/;
export const EMAIL_DOMAINS = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'protonmail.com', 'icloud.com', 'zoho.com', 'yandex.com', 'aol.com', 'mail.com'];
/** Email domain suggestions: filtered by the typed domain prefix; empty when the domain is already complete. */
export function emailSuggest(typed) {
  const v = String(typed || '').trim();
  if (!v) return [];
  const at = v.indexOf('@');
  const local = at < 0 ? v : v.slice(0, at);
  const dom = at < 0 ? '' : v.slice(at + 1).toLowerCase();
  if (!local) return [];
  if (EMAIL_DOMAINS.includes(dom)) return [];
  return EMAIL_DOMAINS.filter((d) => d.startsWith(dom)).map((d) => `${local}@${d}`);
}
/** Register password checklist (≥8, upper, lower, number). */
export const PW_RULES = { min: /^.{8,}$/, upper: /[A-Z]/, lower: /[a-z]/, number: /[0-9]/ };
export function pwChecklist(p) { const s = String(p || ''); return { min: s.length >= 8, upper: /[A-Z]/.test(s), lower: /[a-z]/.test(s), number: /[0-9]/.test(s) }; }
/** Name rule GC (APP-119): returns null (ok) or a reason code. */
const RESERVED = ['backcomtrader', 'backcom', 'gemback', 'ibhub', 'administrator', 'admin', 'support', 'official', 'moderator', 'cskh', 'hỗ trợ', 'quản trị', 'chính thức'];
export function normName(s) {
  return String(s || '').normalize('NFC').replace(new RegExp('[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202F\u2060-\u206F\uFEFF]', 'g'), '').replace(/\s+/g, ' ').trim();
}
export function nameRule(name, current) {
  const v = normName(name);
  if (current != null && v === normName(current)) return null;
  if (v.includes('@')) return 'email';
  if (/(https?:\/\/|www\.)|\b[a-z0-9-]+\.(com|net|org|io|vn|info|xyz|me|co|app|link|top|site|online)\b/i.test(v)) return 'link';
  if (/[<>"`{}[\]\\|=^~*#$%;]/.test(v)) return 'symbols';
  if (/\d{5,}/.test(v.replace(/\s/g, ''))) return 'digits';
  if (!/\p{L}/u.test(v)) return 'no_letter';
  const low = v.toLowerCase();
  if (RESERVED.some((w) => low.includes(w))) return 'reserved';
  if (v.length > 50) return 'too_long';
  return null;
}
/** Complete-profile birth: YYYY-MM-DD and in the past. */
export const birthRule = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(new Date(s).getTime()) && new Date(s).getTime() < Date.now();
export const OTP_RE = /^\d{6}$/;
export const RECOVERY_RE = /^[A-Za-z0-9]{10}$/;
export const rules = { EMAIL_RE, ASCII_RE, emailSuggest, pwChecklist, PW_RULES, nameRule, normName, birthRule, OTP_RE, RECOVERY_RE };

// ------------------------------------------------------------------------------------------------ API core
const metaBase = (D.querySelector('meta[name="bct-api-base"]') || {}).content || '';
export const API_BASE = (W.BCT_API_BASE != null ? String(W.BCT_API_BASE) : metaBase).replace(/\/+$/, '');
const qs0 = new URLSearchParams(location.search);
if (qs0.get('demo') === '1') ss.set('bct_mode', 'demo');
if (qs0.get('demo') === '0' || qs0.get('live') === '1') { ss.set('bct_mode', 'live'); ss.del('bct_unavail'); }
const MODE = () => ss.get('bct_mode'); // 'demo' | 'live' | null (auto)
// The real site always has its API: there a missing endpoint or a network error is an error, never demo numbers (app
// audit 2026-12-03). Demo answers stay for previews and local builds (auto mode) and for ?demo=1.
export const PROD = /(^|.)backcomtrader.vn$/i.test(location.hostname);
const LOG = (W.__bctApiLog = W.__bctApiLog || []);

let demoUsed = false;
function markDemo() {
  if (demoUsed) return; demoUsed = true;
  D.documentElement.setAttribute('data-demo', '1');
  W.dispatchEvent(new CustomEvent('bct:demo'));
}
export const isDemo = () => demoUsed || MODE() === 'demo';

// unavailable prefixes cache (so a static host is not hit again for the same API group during this tab session)
const groupOf = (path) => { const p = path.split('?')[0].split('/').filter(Boolean); return '/' + p.slice(0, p[1] === 'user' || p[1] === 'auth' ? 3 : 2).join('/'); };
function unavail() { try { return JSON.parse(ss.get('bct_unavail') || '{}'); } catch (e) { return {}; } }
function setUnavail(g) { const u = unavail(); u[g] = Date.now(); ss.set('bct_unavail', JSON.stringify(u)); }
const isUnavail = (g) => { const ts = unavail()[g]; return ts && Date.now() - ts < 5 * 60 * 1000; };

// mock registry
const MOCKS = [];
const toRe = (pattern) => new RegExp('^' + pattern.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\\{(\w+)\\\}|\{(\w+)\}/g, (m, a, b) => `(?<${a || b}>[^/]+)`) + '$');
export function registerMock(method, pattern, handler) { MOCKS.unshift({ method: method.toUpperCase(), pattern, re: toRe(pattern), handler }); }
function findMock(method, path) {
  for (const m of MOCKS) { if (m.method !== method) continue; const r = path.match(m.re); if (r) return { m, params: r.groups || {} }; }
  return null;
}
const mockCache = {};
/** fetch /assets/js/app/mock/<name>.json once; relative date tokens resolved ("@-1d", "@-3h", "@+2d", "@m-2" = month key). */
export function loadMock(name) {
  if (!mockCache[name]) {
    mockCache[name] = fetch(`/assets/js/app/mock/${name}.json`, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : {})).then(resolveTokens).catch(() => ({}));
  }
  return mockCache[name].then((x) => JSON.parse(JSON.stringify(x)));
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function resolveTokens(v) {
  if (typeof v === 'string' && v[0] === '@') {
    let m = v.match(/^@m-(\d+)$/);
    if (m) { const d = new Date(); const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - Number(m[1]), 1)); return `${MON[x.getUTCMonth()]} ${x.getUTCFullYear()}`; }
    m = v.match(/^@([+-]\d+(?:\.\d+)?)([smhd])(?::date)?$/);
    if (m) { const mult = { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[m[2]]; const iso = new Date(Date.now() + Number(m[1]) * mult).toISOString(); return v.endsWith(':date') ? iso.slice(0, 10) : iso; }
    return v;
  }
  if (Array.isArray(v)) return v.map(resolveTokens);
  if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = resolveTokens(v[k]); return o; }
  return v;
}
/** localStorage-backed store for demo writes (key prefix bct_demo_). */
export const demoDb = {
  get(k, init) { try { const s = localStorage.getItem('bct_demo_' + k); return s == null ? (typeof init === 'function' ? init() : init) : JSON.parse(s); } catch (e) { return typeof init === 'function' ? init() : init; } },
  set(k, v) { try { localStorage.setItem('bct_demo_' + k, JSON.stringify(v)); } catch (e) {} return v; },
  del(k) { try { localStorage.removeItem('bct_demo_' + k); } catch (e) {} },
};
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

function normalise(status, j) {
  let errors = (j && j.errors) || null;
  let message = j ? j.message : null;
  if (message && typeof message === 'object') { errors = Object.assign({}, errors || {}, message); message = 'validation_failed'; }
  const ok = status >= 200 && status < 300 && !!j && j.success !== false;
  return { ok, status, message: message == null ? null : message, data: j ? (j.data === undefined ? null : j.data) : null, errors, raw: j };
}

async function runMock(method, path, query, body) {
  const hit = findMock(method, path);
  if (!hit) return null;
  markDemo();
  await delay(90 + Math.random() * 140);
  let out;
  try { out = (await hit.m.handler({ method, path, params: hit.params, query, body: body || {}, db: demoDb })) || {}; } catch (e) { out = { status: 500, success: false, message: 'demo_error' }; }
  const status = out.status || (out.success === false ? 422 : 200);
  const env = { success: out.success !== undefined ? out.success : status < 400, message: out.message == null ? null : out.message, data: out.data === undefined ? null : out.data };
  if (out.errors) env.errors = out.errors;
  return { ...normalise(status, env), demo: true };
}

// Sessions: 15-min access cookie + rotating refresh cookie (src/api/auth.md). One shared refresh for parallel 401s.
const NO_REFRESH = /^\/api\/(auth\/(login|logout|refresh|register|forgot|reset|verify|check|google)|2fa\/verify)/;
let refreshing = null;
export function refreshSession() {
  if (!refreshing) {
    refreshing = fetch(API_BASE + '/api/auth/refresh', {
      method: 'POST', credentials: API_BASE ? 'include' : 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: '{}',
    }).then((r) => r.ok, () => false).finally(() => { setTimeout(() => { refreshing = null; }, 0); });
  }
  return refreshing;
}

/**
 * request(method, path, {body, query, alt}) — alt: alternative paths tried in order when the first is unavailable
 * (e.g. /api/password/email then /api/auth/forgot for the BackComTrader backend v1).
 */
/** In-app navigation guard (assets/js/app/router.js): check() is called when a request starts and returns null (not
 * asked by page code) or alive() -> false once the page that asked was swapped out. A dropped page never sees the answer
 * (the promise stays pending and is garbage-collected), so a late response cannot paint into the next page. */
export const pageGuard = { check: null };
export async function request(method, path, opts = {}) {
  const alive = pageGuard.check ? pageGuard.check() : null;
  const r = await request0(method, path, opts);
  if (alive && !alive()) return new Promise(() => {});
  return r;
}
async function request0(method, path, opts = {}) {
  method = method.toUpperCase();
  const query = opts.query || {};
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') q.set(k, v);
  const qstr = q.toString();
  const url = path + (qstr ? (path.includes('?') ? '&' : '?') + qstr : '');
  const entry = { method, url, demo: false, status: 0, t: Date.now() };
  LOG.push(entry);
  const mode = MODE();
  const live = mode === 'live' || (PROD && mode !== 'demo');
  const paths = [path, ...(opts.alt || [])];
  let lastStatus = 0;
  if (mode !== 'demo') {
    for (const p of paths) {
      const g = groupOf(p);
      if (!live && isUnavail(g)) continue;
      const full = API_BASE + p + (qstr ? (p.includes('?') ? '&' : '?') + qstr : '');
      let res, j = null;
      const send = () => fetch(full, {
        method,
        credentials: API_BASE ? 'include' : 'same-origin',
        headers: Object.assign({ Accept: 'application/json', 'X-Locale': uiLang }, !opts.form && opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        body: opts.form || (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      });
      try {
        res = await send();
        // expired access token: refresh once (POST /api/auth/refresh rotates the refresh cookie) and retry
        if (res.status === 401 && !NO_REFRESH.test(p) && await refreshSession()) res = await send();
      } catch (e) { if (!live) setUnavail(g); continue; }
      try { j = await res.json(); } catch (e) { j = null; }
      const envelope = j && typeof j === 'object' && ('success' in j || 'data' in j || 'message' in j);
      const missing = (!envelope && [404, 405, 501, 502, 503, 504].includes(res.status)) || (res.status === 404 && j && (j.message === 'not_found' || j.message === 'Not Found'));
      if (missing) { lastStatus = res.status; if (!live) setUnavail(g); continue; }
      const r = normalise(res.status, envelope ? j : { success: res.ok, data: j });
      entry.status = res.status;
      return { ...r, demo: false };
    }
    if (live) { entry.status = lastStatus; return { ok: false, status: lastStatus, message: lastStatus === 404 ? 'not_found' : 'backend_unavailable', data: null, errors: null, demo: false }; }
  }
  const m = await runMock(method, path, query, opts.body);
  if (m) { entry.demo = true; entry.status = m.status; return m; }
  return { ok: false, status: 0, message: 'backend_unavailable', data: null, errors: null, demo: true };
}
export const api = {
  get: (p, query, o) => request('GET', p, { ...(o || {}), query }),
  post: (p, body, o) => request('POST', p, { ...(o || {}), body: body || {} }),
  put: (p, body, o) => request('PUT', p, { ...(o || {}), body: body || {} }),
  patch: (p, body, o) => request('PATCH', p, { ...(o || {}), body }),
  del: (p, body, o) => request('DELETE', p, { ...(o || {}), body }),
  request,
};

// ------------------------------------------------------------------------------------------------ auth (APP-126…130)
const DEMO_SESSION = 'bct_demo_session';
let meCache = null;
/** Current user (source /api/user/profile; BackComTrader backend v1 /api/auth/me), or null. Cached per page. */
export function me(force) {
  if (!meCache || force) {
    meCache = (async () => {
      const r = await request('GET', '/api/user/profile');
      if (r.ok && r.data) return r.data.user || r.data;
      if (r.status === 401 || r.status === 403) return null;
      if (!r.demo) {
        const r2 = await request('GET', '/api/auth/me');
        if (r2.ok && r2.data) return r2.data.user || r2.data;
      }
      return null;
    })();
  }
  return meCache;
}
export function googleStartUrl({ remember = true, ref = '', next = '' } = {}) {
  const q = new URLSearchParams({ locale: uiLang, remember: remember ? '1' : '0' });
  if (ref) q.set('ref', ref);
  if (next) q.set('next', next);
  const path = API_BASE ? API_BASE + '/api/auth/google/start' : appHref('/auth/google/start');
  return `${path}?${q}`;
}
export const auth = {
  me,
  async login(email, password, remember = true) {
    const r = await request('POST', '/api/auth/login', { body: { email, password, remember } });
    if (r.ok) meCache = null;
    return r;
  },
  async verify2fa(temp_token, code, recovery) {
    const r = await request('POST', '/api/2fa/verify', { body: recovery ? { temp_token, recovery_code: code } : { temp_token, code } });
    if (r.ok) meCache = null;
    return r;
  },
  register(body) { return request('POST', '/api/auth/register', { body }); },
  forgot(email) { return request('POST', '/api/password/email', { body: { email }, alt: ['/api/auth/forgot'] }); },
  reset(body) { return request('POST', '/api/password/reset', { body, alt: ['/api/auth/reset'] }); },
  resendVerification(email) { return request('POST', '/api/auth/email/resend', { body: { email }, alt: ['/api/auth/verify/resend'] }); },
  sendEmailCode(email) { return request('POST', '/api/auth/email/send-code', { body: { email } }); },
  verifyEmailCode(email, code) { return request('POST', '/api/auth/email/verify-code', { body: { email, code } }); },
  googleExchange(body) { return request('POST', '/api/auth/google/exchange', { body: body || {} }); },
  async logout() {
    const r = await request('POST', '/api/auth/logout', { body: {} });
    meCache = null;
    ls.del('user_info'); ls.del(DEMO_SESSION); ss.del('pending_2fa_token');
    try { sessionStorage.removeItem('bct_me_v1'); } catch (e) { /* site header cache (assets/js/site-auth.js) */ }
    return r;
  },
  googleStartUrl,
};

// ------------------------------------------------------------------------------------------------ demo handlers (shell, auth, dashboard)
const signedIn = () => ls.get(DEMO_SESSION) === '1';
const unauth = { status: 401, success: false, message: 'Unauthenticated.' };
async function demoUser() {
  const u = await loadMock('user');
  const stored = demoDb.get('profile', null);
  return Object.assign({}, u.profile, stored || {});
}
registerMock('GET', '/api/user/profile', async () => (signedIn() ? { data: await demoUser() } : unauth));
registerMock('GET', '/api/user/me', async () => (signedIn() ? { data: await demoUser() } : unauth));
registerMock('GET', '/api/auth/me', async () => (signedIn() ? { data: { user: await demoUser() } } : unauth));
registerMock('POST', '/api/auth/login', async ({ body }) => {
  const email = String(body.email || '').trim();
  const errors = {};
  if (!email) errors.email = ['email_required']; else if (!EMAIL_RE.test(email)) errors.email = ['email_invalid'];
  if (!body.password) errors.password = ['password_required'];
  if (Object.keys(errors).length) return { status: 422, message: 'validation_failed', errors };
  if (/^unverified@/i.test(email)) return { status: 403, message: 'email_not_verified', data: { email } };
  if (/^2fa@/i.test(email)) { ss.set('bct_demo_2fa_ok', '1'); return { data: { two_factor_required: true, temp_token: 'demo-temp-token' } }; }
  ls.set(DEMO_SESSION, '1');
  return { message: 'login_ok', data: { user: await demoUser() } };
});
registerMock('POST', '/api/2fa/verify', async ({ body }) => {
  const code = body.code || body.recovery_code || '';
  if (body.temp_token !== 'demo-temp-token') return { status: 422, message: 'invalid_token' };
  if (!(code === '123456' || code === 'DEMO123456')) return { status: 422, message: 'Invalid verification code', errors: { code: ['invalid'] } };
  ls.set(DEMO_SESSION, '1');
  return { data: { user: await demoUser() } };
});
registerMock('POST', '/api/auth/register', async ({ body }) => {
  if (!EMAIL_RE.test(String(body.email || ''))) return { status: 422, message: 'validation_failed', errors: { email: ['email_invalid'] } };
  ls.set(DEMO_SESSION, '1');
  return { status: 201, message: 'verification_sent', data: { email: body.email, user: await demoUser() } };
});
registerMock('POST', '/api/auth/logout', async () => { ls.del(DEMO_SESSION); return { message: 'logged_out' }; });
registerMock('POST', '/api/password/email', async ({ body }) => (EMAIL_RE.test(String(body.email || '').trim()) ? { message: 'reset_link_sent' } : { status: 422, message: 'validation_failed', errors: { email: ['email_invalid'] } }));
registerMock('POST', '/api/password/reset', async ({ body }) => (body.token ? { message: 'password_reset' } : { status: 422, message: 'invalid_token' }));
registerMock('POST', '/api/auth/email/resend', async () => ({ message: 'verification_sent' }));
registerMock('POST', '/api/auth/email/send-code', async () => ({ message: 'code_sent' }));
registerMock('POST', '/api/auth/email/verify-code', async ({ body }) => {
  if (!OTP_RE.test(String(body.code || ''))) return { status: 422, message: 'invalid', errors: { code: ['invalid'] } };
  demoDb.set('profile', Object.assign({}, demoDb.get('profile', {}), { email_verified_at: new Date().toISOString() }));
  return { message: 'email_verified' };
});
// Base profile update (complete-profile). settings.js registers a richer handler later, which wins (newest first).
registerMock('PUT', '/api/user/profile', async ({ body }) => {
  if (!signedIn()) return unauth;
  const p = Object.assign({}, demoDb.get('profile', {}), body || {});
  if (body && (body.first_name || body.last_name)) p.name = [p.first_name, p.last_name].filter(Boolean).join(' ');
  demoDb.set('profile', p);
  return { message: 'profile_updated', data: await demoUser() };
});
registerMock('POST', '/api/auth/google/exchange', async () => { ls.set(DEMO_SESSION, '1'); return { data: { user: await demoUser() } }; });

// notifications (APP-64/65)
async function notifs() { const u = await loadMock('user'); const read = demoDb.get('notif_read', []); return (u.notifications || []).map((n) => (read.includes(n.id) ? { ...n, read: true } : n)); }
registerMock('GET', '/api/user/notifications', async () => (signedIn() ? { message: 'ok', data: await notifs() } : unauth));
registerMock('PATCH', '/api/user/notifications/{id}/read', async ({ params }) => { const r = demoDb.get('notif_read', []); if (!r.includes(Number(params.id))) r.push(Number(params.id)); demoDb.set('notif_read', r); return { message: 'ok' }; });
registerMock('PATCH', '/api/user/notifications/read-all', async () => { demoDb.set('notif_read', (await notifs()).map((n) => n.id)); return { message: 'ok' }; });

// market ticker snapshot (APP-62)
registerMock('GET', '/api/market/ticker', async () => { const m = await loadMock('dashboard-ticker'); return { message: 'Success', data: { quotes: m.quotes || [], updatedAt: new Date().toISOString(), stale: true } }; });

// dashboard (APP-69…79)
const dash = () => loadMock('dashboard');
registerMock('GET', '/api/user/dashboard/stats', async () => (signedIn() ? { data: (await dash()).stats } : unauth));
registerMock('GET', '/api/user/dashboard/cashback-chart', async () => (signedIn() ? { data: (await dash()).chart } : unauth));
registerMock('GET', '/api/user/transactions/summary', async ({ query }) => {
  if (!signedIn()) return unauth;
  const d = await dash();
  let list = d.transactions || [];
  if (query.type) list = list.filter((x) => x.type === query.type);
  const per = Number(query.per_page) || 15, page = Number(query.page) || 1;
  const slice = list.slice((page - 1) * per, page * per);
  return { message: 'Success.', data: { transactions: { data: slice, pagination: { total: list.length, count: slice.length, per_page: per, current_page: page, total_pages: Math.max(1, Math.ceil(list.length / per)), links: { next: null, prev: null } } }, summary: d.summary } };
});
registerMock('GET', '/api/user/user-exchanges', async () => (signedIn() ? { data: { data: (await dash()).exchanges, total_volume: (await dash()).exchanges_total_volume || 0 } } : unauth));
registerMock('GET', '/api/user/user-forex-exchanges', async () => (signedIn() ? { data: (await dash()).forex } : unauth));
registerMock('GET', '/api/campaigns', async () => ({ data: { campaigns: (await dash()).campaigns } }));

export default api;
