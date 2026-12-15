// BackComTrader app: money flows (rebates, connect, withdraw, history, Exness Turbo). OWNER: builder 3 (app money flows).
// This module is (1) the shared helper library for the money pages (formatters ported 1:1 from the Backcom App client code,
// see docs/research/rea/app/tools/ports.cjs, i18n, UI primitives, data access through /assets/js/app/api.js) and (2) the
// page controller for Crypto Rebates, Forex Rebates and their detail pages (data-m-page="crypto" | "forex" | "crypto-detail" | "forex-detail").
// Ledger: APP-10/11/13/14, APP-82..90. Never reads real user data in demo mode: everything comes from api.js.

import * as API from '/assets/js/app/api.js';

/* ------------------------------------------------------------------ basics */
// ROOT / PAGE / the dictionary are re-bound after each in-app navigation (assets/js/app/router.js runs window.__bctPageHooks
// before the next page's modules), because page modules import this file as a shared singleton.
export let ROOT = null;
export let PAGE = '';
export const LANG = (document.documentElement.lang || 'en').toLowerCase().startsWith('vi') ? 'vi' : 'en';
export const LOCALE = LANG === 'vi' ? 'vi-VN' : 'en-US';
export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** App path for the current language: EN at /app/..., VI at /vi/app/... (ROUTEMAP.md). */
export const appHref = (p) => `${(location.pathname.match(/^\/([a-z]{2})\/app(?:\/|$)/) || [])[1] ? '/' + location.pathname.split('/')[1] : ''}/app${p}`;
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
export const reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
/** Demo/parity clock override: ?now=ISO (used by devtools/parity-app-4372.cjs only in demo mode). */
export const now = () => Date.now();

/* ------------------------------------------------------------------ i18n (shell dictionary #ap-i18n: flat "ns:key.path") */
const DICT = {};
let NS_DEFAULT = 'dashboard/exchanges';
function bindPage() {
  ROOT = document.querySelector('[data-m-page]'); PAGE = ROOT ? ROOT.dataset.mPage : '';
  try { Object.assign(DICT, JSON.parse(document.getElementById('ap-i18n')?.textContent || '{}')); } catch { /* no dictionary */ }
  NS_DEFAULT = ROOT?.dataset.mNs || 'dashboard/exchanges';
}
bindPage();
if (!/[?&]_r=/.test(import.meta.url)) (window.__bctPageHooks = window.__bctPageHooks || []).push(bindPage);
function lookup(ns, key) {
  const v = DICT[`${ns}:${key}`];
  if (v !== undefined) return v;
  const pre = `${ns}:${key}.`; const arr = [];
  for (let i = 0; DICT[pre + i] !== undefined; i++) arr.push(DICT[pre + i]);
  return arr.length ? arr : undefined;
}
/** i18next-style t(): "ns:key.path" or "key.path" (page default namespace), {{var}} interpolation, arrays (returnObjects). */
export function t(key, vars, fallbackNs) {
  let ns = fallbackNs || NS_DEFAULT, k = key;
  const i = key.indexOf(':');
  if (i > 0 && !key.slice(0, i).includes('.')) { ns = key.slice(0, i); k = key.slice(i + 1); }
  let v = lookup(ns, k);
  if (v == null && ns !== 'common') v = lookup('common', k);
  if (v == null) return typeof vars === 'string' ? vars : (vars && vars.defaultValue) || k;
  const sub = (s) => String(s).replace(/\{\{\s*(\w+)\s*\}\}/g, (_, n) => (vars && typeof vars === 'object' && vars[n] != null ? vars[n] : ''));
  if (Array.isArray(v)) return v.map(sub);
  return sub(v);
}
export const tn = (ns) => (key, vars) => t(key, vars, ns);

/* ------------------------------------------------------------------ formatters (exact ports, ledger + test vectors) */
/** CZ(x, d=2): money/number with en-US grouping, d decimals (APP-V1..V7). */
export const CZ = (e, d = 2) => { const r = typeof e === 'string' ? parseFloat(e) : Number(e ?? 0); return (isFinite(r) ? r : 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); };
/** Status group fb() (APP-V36..V42). */
export const statusGroup = (s) => { const t2 = String(s ?? '').toLowerCase(); return ['verified', 'approved', 'connected', 'active'].includes(t2) ? 'verified' : t2 === 'pending' ? 'pending' : t2 === 'rejected' ? 'rejected' : 'inactive'; };
/** Relative time Sy(date, lang) (APP-V26..V32). */
export const relTime = (d, lang = LANG, nowMs = now()) => { if (!d) return lang === 'vi' ? 'chưa đồng bộ' : 'never'; const r = Math.floor(Math.max(0, nowMs - new Date(d).getTime()) / 6e4), s = Math.floor(r / 60), a = Math.floor(s / 24); return lang === 'vi' ? (a > 0 ? `${a} ngày trước` : s > 0 ? `${s} giờ trước` : r > 0 ? `${r} phút trước` : 'vừa xong') : (a > 0 ? `${a}d ago` : s > 0 ? `${s}h ago` : r > 0 ? `${r}m ago` : 'just now'); };
/** Dashboard/KPI volume S(x): $K from 10,000, $M from 1M, $B from 1B (APP-V8..V13). */
export const volumeCompact = (e) => { const a = Math.abs(e); return a >= 1e9 ? `$${(e / 1e9).toFixed(1)}B` : a >= 1e6 ? `$${(e / 1e6).toFixed(1)}M` : a >= 1e4 ? `$${(e / 1e3).toFixed(1)}K` : `$${CZ(e)}`; };
/** Crypto card volume h(x) (APP-V14..V17). */
export const volumeShort = (e) => e >= 1e9 ? `${(e / 1e9).toFixed(1)}B` : e >= 1e6 ? `${(e / 1e6).toFixed(1)}M` : e >= 1e3 ? `${(e / 1e3).toFixed(1)}K` : Number(e || 0).toFixed(0);
/** Storage URL normaliser v() (APP-V43..V48). */
export const storageUrl = (e) => { if (!e) return null; const m = e.match(/^https?:\/\/(?:app(?:-v2)?\.[\w-]+\.[a-z]{2,}|(?:www\.)?backcomtrader\.vn|localhost(?::\d+)?|127\.0\.0\.1(?::\d+)?)(\/storage\/.+)$/i); return m ? m[1] : e.startsWith('/') ? e : e.startsWith('http') ? e : `/${e}`; };
/** Spot/futures split label xI(). */
export const splitLabel = (s) => { const a = +(s.spot.ex + s.spot.bc).toFixed(2), b = +(s.futures.ex + s.futures.bc).toFixed(2); return a === b ? `${a}%` : `${Math.min(a, b)}–${Math.max(a, b)}%`; };
export const pct = (e) => `${Number((e || 0).toFixed(2))}%`;
/** Crypto list row mapping M() (APP-83, APP-V176). */
export function cryptoRow(e) {
  const p = !!e.pending?.auto_paid; const x = (p && Number(e.pending?.rebate ?? 0)) || 0;
  const h = (parseFloat(e.total_exchange_cashback_amount || '0') || 0) + x, g = parseFloat(e.total_backcom_cashback_amount || '0') || 0;
  return {
    id: String(e.id), name: e.exchange?.name ?? '-', logo: e.exchange?.logo ?? null, slug: e.exchange?.slug ?? null, uid: String(e.uid ?? ''), status: e.status,
    exchangeCashback: h, backcomCashback: g, earned: h + g, volume: Number(e.trading_volume || 0),
    autoRate: Number(e.exchange?.auto_rate || 0), manualRate: Number(e.exchange?.manual_rate || 0), rate: (Number(e.exchange?.auto_rate) || 0) + (Number(e.exchange?.manual_rate) || 0),
    split: e.rate_split ?? null, rejectReason: e.reject_reason ?? null, synced: e.affiliate_data?.synced_at || e.updated_at || null,
    pending: e.pending ? { volume: Number(e.pending.volume) || 0, rebate: e.pending.rebate == null ? null : Number(e.pending.rebate), since: e.pending.since, autoPaid: p } : null,
  };
}
/** Crypto pending sort key F() (APP-V177..V180). */
export const cryptoPendingSort = (e) => (!e.pending || e.pending.autoPaid ? -1 : e.pending.rebate ?? e.pending.volume / 1e6);
/** Forex displayed earned q() (APP-88, APP-V181..V183). */
export const forexEarned = (e) => Math.max(0, Number(e.rebate_earned || 0) - (e.pending?.included ? Number(e.pending.amount ?? 0) : 0));
/** Forex connection_data entries I() and account reference D() (APP-V184..V187). */
export const forexFields = (e) => Object.entries(e.connection_data ?? {}).filter(([, v]) => v != null && String(v) !== '' && !Array.isArray(v) && typeof v !== 'object');
export const forexRef = (e) => { const c = e.connection_data ?? {}; return String(c.client_uid ?? c.mt5_account ?? c.mt4_account ?? c.account ?? c.email ?? forexFields(e)[0]?.[1] ?? ''); };
/** Generic sorter MR(). */
export function sortBy(list, sort, get) { const n = sort.dir === 'desc' ? -1 : 1; return [...list].sort((a, b) => { const x = get(a, sort.key), y = get(b, sort.key); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * n; }); }
/** UTC date (YYYY-MM-DD) in the user locale; short = dd/mm. R() */
export const utcDate = (ymd, short = false) => ymd ? new Date(`${ymd}T00:00:00Z`).toLocaleDateString(LOCALE, short ? { timeZone: 'UTC', day: '2-digit', month: '2-digit' } : { timeZone: 'UTC' }) : '—';

/* ------------------------------------------------------------------ data access (api.js is the only data layer) */
/** Source-shaped call through api.js: path WITHOUT the /api base (as in the source axios calls). Resolves to
 *  { success, message, data, errors, status, demo }. Never throws. */
export async function api(method, path, opts = {}) {
  try {
    const r = await API.request(method, `/api${path}`, { query: opts.params, body: opts.body });
    if (r.demo) markDemo(r);
    return { success: !!r.ok, message: r.message, data: r.data, errors: r.errors, status: r.status, demo: !!r.demo };
  } catch (e) { return { success: false, message: String(e?.message || e), data: null }; }
}
export const get = (path, params) => api('GET', path, { params });
export const post = (path, body) => api('POST', path, { body });
/** Wait for the shell auth guard (shell.js `ready`) when it exists. */
export async function whenReady() { try { const S = await import('/assets/js/app/shell.js'); if (S && S.ready) return await S.ready; } catch { /* shell not loaded */ } return null; }

/* ------------------------------------------------------------------ icons (iconoir set, same glyphs as the source) */
const P = {
  plus: '<path d="M6 12h6m6 0h-6m0 0V6m0 6v6"/>',
  money: '<rect x="2" y="6" width="20" height="12" rx="1"/><path d="M5 9h1m12 6h1M8 12a4 4 0 1 0 8 0a4 4 0 0 0-8 0"/>',
  bank: '<path d="M3 9.5L12 4l9 5.5M5 20h14M10 9h4m-8 8v-5m4 5v-5m4 5v-5m4 5v-5"/>',
  sparks: '<path d="M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5m7 7L18 18M6 18l2.5-2.5m7-7L18 6"/>',
  trend: '<path d="M20 20H4V4"/><path d="M4 16.5L12 9l3 3l4.5-4.5"/>',
  clock: '<path d="M12 6v6h6"/><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2S2 6.477 2 12s4.477 10 10 10"/>',
  copy: '<path d="M19.4 20H9.6a.6.6 0 0 1-.6-.6V9.6a.6.6 0 0 1 .6-.6h9.8a.6.6 0 0 1 .6.6v9.8a.6.6 0 0 1-.6.6"/><path d="M15 9V4.6a.6.6 0 0 0-.6-.6H4.6a.6.6 0 0 0-.6.6v9.8a.6.6 0 0 0 .6.6H9"/>',
  check: '<path d="m5 13l4 4L19 7"/>',
  info: '<path d="M12 11.5v5m0-8.99l.01-.011M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2S2 6.477 2 12s4.477 10 10 10"/>',
  alert: '<path d="M12 7v6m0 4.01l.01-.011M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2S2 6.477 2 12s4.477 10 10 10"/>',
  warn: '<path d="M20.043 21H3.957c-1.538 0-2.5-1.664-1.734-2.997l8.043-13.988c.77-1.337 2.699-1.337 3.468 0l8.043 13.988C22.543 19.336 21.58 21 20.043 21M12 9v4m0 4.01l.01-.011"/>',
  refresh: '<path d="M21.168 8A10 10 0 0 0 12 2c-5.185 0-9.45 3.947-9.95 9"/><path d="M17 8h4.4a.6.6 0 0 0 .6-.6V3M2.881 16c1.544 3.532 5.068 6 9.168 6c5.186 0 9.45-3.947 9.951-9"/><path d="M7.05 16h-4.4a.6.6 0 0 0-.6.6V21"/>',
  search: '<path d="m17 17l4 4M3 11a8 8 0 1 0 16 0a8 8 0 0 0-16 0"/>',
  x: '<path d="M6.758 17.243L12.001 12m5.243-5.243L12 12m0 0L6.758 6.757M12.001 12l5.243 5.243"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  grid: '<path d="M14 20.4v-5.8a.6.6 0 0 1 .6-.6h5.8a.6.6 0 0 1 .6.6v5.8a.6.6 0 0 1-.6.6h-5.8a.6.6 0 0 1-.6-.6m-11 0v-5.8a.6.6 0 0 1 .6-.6h5.8a.6.6 0 0 1 .6.6v5.8a.6.6 0 0 1-.6.6H3.6a.6.6 0 0 1-.6-.6m11-11V3.6a.6.6 0 0 1 .6-.6h5.8a.6.6 0 0 1 .6.6v5.8a.6.6 0 0 1-.6.6h-5.8a.6.6 0 0 1-.6-.6m-11 0V3.6a.6.6 0 0 1 .6-.6h5.8a.6.6 0 0 1 .6.6v5.8a.6.6 0 0 1-.6.6H3.6a.6.6 0 0 1-.6-.6"/>',
  sort: '<path d="M10 14H2m6-4H2m4-4H2m10 12H2m17 2V4m0 16l3-3m-3 3l-3-3m3-13l3 3m-3-3l-3 3"/>',
  down: '<path d="m6 9l6 6l6-6"/>', up: '<path d="m6 15l6-6l6 6"/>',
  left: '<path d="M21 12H3m0 0l8.5-8.5M3 12l8.5 8.5"/>', right: '<path d="M3 12h18m0 0l-8.5-8.5M21 12l-8.5 8.5"/>',
  chevL: '<path d="m15 6l-6 6l6 6"/>', chevR: '<path d="m9 6l6 6l-6 6"/>',
  ext: '<path d="M21 3h-6m6 0l-9 9m9-9v6"/><path d="M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6"/>',
  book: '<path d="M12 21V7a2 2 0 0 1 2-2h7.4a.6.6 0 0 1 .6.6v13.114M12 21V7a2 2 0 0 0-2-2H2.6a.6.6 0 0 0-.6.6v13.114M14 19h8m-12 0H2"/><path d="M12 21a2 2 0 0 1 2-2m-2 2a2 2 0 0 0-2-2"/>',
  flame: '<path d="M8 18c0 2.415 2.952 4 4 4c1.048 0 4-1.585 4-4c0-2.415-2-4-4-6c-2 2-4 3.585-4 6"/><path d="M12 22c-4.418 0-8-3.582-8-8c0-5.5 4-7.5 4-7.5s1 2.5 3 3.5c0 0 0-5 4-8c0 0 1.5 6 3.5 8s1.5 4 1.5 4"/>',
  bitcoin: '<path d="M9 6h4.5a3 3 0 1 1 0 6H9V6Zm0 6h5.5a3 3 0 1 1 0 6H9v-6Zm1-6V4m3 2V4m-3 16v-2m3 2v-2"/>',
  candles: '<path d="M6 7v11m12-12v8M6 18v3m12-7v3M3 7h6v11H3zM15 6h6v8h-6zM6 3v4m12-4v3"/>',
  wallet: '<path d="M16.5 14a.5.5 0 1 1 0-1a.5.5 0 0 1 0 1"/><path d="M18 7V4.603a.6.6 0 0 0-.833-.553l-13.6 5.666A.92.92 0 0 0 3 10.566V19.4a.6.6 0 0 0 .6.6h16.8a.6.6 0 0 0 .6-.6V7.6a.6.6 0 0 0-.6-.6z"/>',
  coinsSwap: '<path d="M7 20a5 5 0 1 0 0-10a5 5 0 0 0 0 10m10-6a5 5 0 1 0 0-10a5 5 0 0 0 0 10"/>',
  arrowUpR: '<path d="M6 18L18 6m0 0H9m9 0v9"/>',
  download: '<path d="M6 20h12m-6-16v12m0 0l3.5-3.5M12 16l-3.5-3.5"/>',
  bolt: '<path d="M13 3L5 14h7l-1 7l8-11h-7z"/>',
  pie: '<path d="M21.5 12H12V2.5c5.247 0 9.5 4.253 9.5 9.5"/><path d="M12 12V2.5a9.5 9.5 0 1 0 9.5 9.5z"/>',
  calendar: '<path d="M15 4V2m0 2v2m0-2h-4.5M3 10v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-9zm0 0V6a2 2 0 0 1 2-2h2m0-2v4m14 4V6a2 2 0 0 0-2-2h-.5"/>',
  hash: '<path d="M10 3L6 21M20.5 16h-17M21.5 8h-17M18 3l-4 18"/>',
  mail: '<path d="m7 9l5 3.5L17 9"/><path d="M2 17V7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z"/>',
  shield: '<path d="M12 21s8-3.5 8-10V5l-8-3l-8 3v6c0 6.5 8 10 8 10m-3-10l2 2l4-4"/>',
  stats: '<path d="M16 20V8m-4 12V4M8 20v-8"/>',
};
export const icon = (name, cls = 'm-ic') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
/** YouTube logo used on the video-guide button (source component g). */
export const ytLogo = '<svg class="m-yt" viewBox="0 0 28 20" aria-hidden="true"><path fill="#FF0000" d="M27.4 3.1A3.5 3.5 0 0 0 24.9.6C22.7 0 14 0 14 0S5.3 0 3.1.6A3.5 3.5 0 0 0 .6 3.1C0 5.3 0 10 0 10s0 4.7.6 6.9a3.5 3.5 0 0 0 2.5 2.5C5.3 20 14 20 14 20s8.7 0 10.9-.6a3.5 3.5 0 0 0 2.5-2.5C28 14.7 28 10 28 10s0-4.7-.6-6.9Z"/><path fill="#fff" d="M11.2 14.3 18.5 10l-7.3-4.3v8.6Z"/></svg>';

/* ------------------------------------------------------------------ UI primitives (one per source component) */
/** Exchange logo C$ (fallback initial). */
export function exLogo(src, name, size = 40) {
  const u = src && String(src).trim() ? storageUrl(src) : null;
  const init = esc((name || '?').trim().charAt(0).toUpperCase());
  return `<span class="m-logo" style="width:${size}px;height:${size}px">${u ? `<img src="${esc(u)}" alt="${esc(name)}" width="${size}" height="${size}" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'m-logo__i',textContent:'${init}'}))">` : `<span class="m-logo__i" aria-label="${esc(name)}">${init}</span>`}</span>`;
}
/** Status pill t(). */
export const statusPill = (status, label, cls = '') => `<span class="m-pill m-pill--${status} ${cls}"><span class="m-pill__dot"></span>${esc(label)}</span>`;
/** KPI card qH(). value is pre-formatted; count/format enable the count-up. */
export function kpi({ icon: ic, label, value, hint, accent = false, loading = false, count, format }) {
  const v = loading ? '<span class="m-sk m-sk--kpi"></span>' : `<p class="m-kpi__val${accent ? ' is-accent' : ''}"${count != null && format ? ` data-count="${count}" data-fmt="${format}"` : ''}>${esc(value)}</p>`;
  return `<div class="m-kpi"><div class="m-kpi__top"><span class="m-kpi__ico${accent ? ' is-accent' : ''}">${icon(ic, 'm-ic m-ic--4')}</span><p class="m-kpi__label">${esc(label)}</p></div>${v}${hint ? `<p class="m-kpi__hint">${loading ? '&nbsp;' : esc(hint)}</p>` : ''}</div>`;
}
const FMT = { money: (n) => `$${CZ(n)}`, vol: volumeCompact, num2: (n) => CZ(n), int: (n) => String(Math.round(n)) };
/** Count-up I0 for every [data-count] inside el (cubic ease-out, 1 s; instant with reduced motion). */
export function countUp(el, dur = 1000) {
  $$('[data-count]', el).forEach((n) => {
    const to = Number(n.dataset.count), f = FMT[n.dataset.fmt] || FMT.money;
    if (!isFinite(to) || reducedMotion() || to === 0) { n.textContent = f(to); return; }
    const t0 = performance.now();
    const step = (ts) => { const r = Math.min(1, (ts - t0) / dur); n.textContent = f(to * (1 - Math.pow(1 - r, 3))); if (r < 1) requestAnimationFrame(step); else n.textContent = f(to); };
    requestAnimationFrame(step);
  });
}
/** Page header sv(). */
export const pageHead = ({ title, desc, count, action = '' }) => `<div class="m-head"><div class="m-head__main"><div class="m-head__row"><h1 class="m-h1">${esc(title)}</h1>${typeof count === 'number' ? `<span class="m-count">${count}</span>` : ''}</div><p class="m-sub">${esc(desc)}</p></div>${action}</div>`;
/** Empty state ao(). */
// v2 empty states carry a Muse 3D illustration (docs/brand/muse/MAPPING.md) instead of a small glyph.
const EMPTY_ART = { bitcoin: 'bc-ic-brokers-256', candles: 'bc-ic-brokers-256', clock: 'bc-empty-state', bolt: 'bc-ic-instant-256', wallet: 'bc-ic-payout-256' };
export const emptyState = ({ ic = 'candles', title, desc = '', action = '' }) => `<div class="m-empty"><div class="m-empty__ico${EMPTY_ART[ic] ? ' is-art' : ''}">${EMPTY_ART[ic] ? `<img src="/assets/img/icons3d/${EMPTY_ART[ic]}.webp" alt="" width="92" height="92" loading="lazy" decoding="async">` : icon(ic, 'm-ic m-ic--6')}</div><p class="m-empty__t">${esc(title)}</p>${desc ? `<p class="m-empty__d">${esc(desc)}</p>` : ''}${action ? `<div class="m-empty__a">${action}</div>` : ''}</div>`;
export const btnPrimary = (label, attrs = '', ic = 'plus') => `<button type="button" class="m-btn" ${attrs}>${ic ? icon(ic, 'm-ic m-ic--5') : ''}${esc(label)}</button>`;
/** List skeleton x5(). */
export function listSkeleton(view = 'table', n = 3) {
  const sk = (c, st = '') => `<div class="m-sk ${c}" style="${st}" aria-hidden="true"></div>`;
  const card = () => `<div class="m-skcard"><div class="m-row-flex">${sk('m-sk--circle', 'width:40px;height:40px')}<div class="m-grow">${sk('', 'height:14px;width:112px')}${sk('', 'height:10px;width:80px;margin-top:8px')}</div>${sk('', 'height:20px;width:80px;border-radius:999px')}</div>${sk('', 'height:10px;width:64px;margin-top:20px')}${sk('', 'height:28px;width:128px;margin-top:8px')}<div class="m-skcard__grid">${sk('', 'height:32px')}${sk('', 'height:32px')}</div></div>`;
  return `<div class="m-stack" role="status" aria-live="polite" aria-busy="true"><div class="m-sktabs"><div class="m-row-flex m-gap6">${[64, 88, 60, 56].map((w) => sk('', `height:16px;width:${w}px`)).join('')}</div><div class="m-row-flex m-gap2">${sk('', 'height:36px;width:224px;border-radius:8px')}${sk('', 'height:36px;width:70px;border-radius:8px')}</div></div><div class="m-row-flex m-gap2">${[92, 104, 96].map((w) => sk('', `height:44px;width:${w}px;border-radius:12px`)).join('')}</div>${view === 'table' ? `<div class="m-sktable">${Array.from({ length: n }, () => `<div class="m-sktable__row">${sk('m-sk--circle', 'width:36px;height:36px')}${sk('', 'height:12px;width:120px')}${sk('', 'height:20px;width:144px')}${sk('', 'height:20px;width:112px;border-radius:999px')}<span class="m-grow"></span>${sk('', 'height:14px;width:56px')}${sk('', 'height:14px;width:64px')}${sk('', 'height:28px;width:96px')}</div>`).join('')}</div>` : ''}<div class="m-cards${view === 'table' ? ' m-lg-hide' : ''}">${Array.from({ length: n }, card).join('')}</div></div>`;
}
/** Underlined tabs mQ/dr/SP with counts. */
export const tabs = (items, active, name) => `<div class="m-tabs" role="tablist" data-tabs="${name}">${items.map(([k, label, n]) => `<button type="button" role="tab" class="m-tab${k === active ? ' is-active' : ''}" aria-selected="${k === active}" data-tab="${k}">${esc(label)}${n != null ? `<span class="m-tab__n">${n}</span>` : ''}</button>`).join('')}</div>`;
/** Search box Rj. */
export const searchBox = (value, placeholder, name = 'q') => `<div class="m-search">${icon('search', 'm-ic m-ic--4 m-search__ic')}<input type="search" name="${name}" value="${esc(value)}" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}" class="m-input m-search__in">${value ? `<button type="button" class="m-search__x" data-clear="${name}" aria-label="Clear">${icon('x', 'm-ic m-ic--4')}</button>` : ''}</div>`;
/** List/grid toggle fj (desktop only). */
export const viewToggle = (mode) => `<div class="m-viewtog">${[['list', 'list', t('view.list')], ['grid', 'grid', t('view.grid')]].map(([k, ic, l]) => `<button type="button" data-view="${k}" aria-pressed="${mode === k}" title="${esc(l)}" aria-label="${esc(l)}" class="${mode === k ? 'is-on' : ''}">${icon(ic, 'm-ic m-ic--4')}</button>`).join('')}</div>`;
/** Sortable header P$. */
export const sortHead = (label, k, sort, align = 'left') => { const on = sort.key === k; const ic = on ? (sort.dir === 'desc' ? 'down' : 'up') : 'sort'; return `<button type="button" class="m-sort${align === 'right' ? ' m-sort--r' : ''}${on ? ' is-on' : ''}" data-sort="${k}" aria-sort="${on ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}">${esc(label)}${icon(ic, 'm-ic m-ic--35')}</button>`; };
/** Exchange chips Ne (radiogroup, shown when 2+ exchanges). */
export function exChips(items, value, allLabel, total) {
  if (items.length < 2) return '';
  return `<div class="m-chips" role="radiogroup"><button type="button" role="radio" aria-checked="${value === 'all'}" data-chip="all" class="m-chip${value === 'all' ? ' is-on' : ''}"><span class="m-chip__all">${esc(allLabel)}</span><span class="m-chip__n">${total}</span></button>${items.map((e) => { const on = value === e.name; return `<button type="button" role="radio" aria-checked="${on}" data-chip="${esc(e.name)}" class="m-chip${on ? ' is-on' : ''}">${exLogo(e.logo, e.name, 22)}<span class="m-chip__txt"><span class="m-chip__name">${esc(e.name)} <span class="m-chip__cnt">· ${e.count}</span></span><span class="m-chip__sub">$${CZ(e.earned)}</span></span></button>`; }).join('')}</div>`;
}
export const remember = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

/* toasts (sonner-like, bottom right on desktop / top on mobile) */
export function toast(msg, kind = 'success') {
  let host = document.getElementById('m-toasts');
  if (!host) { host = Object.assign(document.createElement('div'), { id: 'm-toasts', className: 'm-toasts' }); host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
  const n = document.createElement('div'); n.className = `m-toast m-toast--${kind}`; n.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  n.innerHTML = `${icon(kind === 'error' ? 'alert' : 'check', 'm-ic m-ic--4')}<span>${esc(msg)}</span>`;
  host.appendChild(n); setTimeout(() => { n.classList.add('is-out'); setTimeout(() => n.remove(), 250); }, 3200);
}
/** Modal dialog (Radix Dialog equivalent). Returns { el, close }. side='right' renders a sheet. */
export function modal(inner, { label = '', side = '', onClose, cls = '' } = {}) {
  const wrap = document.createElement('div');
  wrap.className = `m-modal${side ? ` m-modal--${side}` : ''}`;
  wrap.innerHTML = `<div class="m-modal__scrim" data-close></div><div class="m-modal__box ${cls}" role="dialog" aria-modal="true" aria-label="${esc(label)}">${inner}</div>`;
  const prev = document.activeElement;
  const close = () => { if (!wrap.isConnected) return; wrap.classList.add('is-out'); document.removeEventListener('keydown', onKey); setTimeout(() => wrap.remove(), 160); document.documentElement.classList.remove('m-noscroll'); prev && prev.focus && prev.focus(); onClose && onClose(); };
  const onKey = (e) => { if (e.key === 'Escape' && !wrap.dataset.busy) close(); };
  wrap.addEventListener('click', (e) => { if (e.target.closest('[data-close]') && !wrap.dataset.busy) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(wrap); document.documentElement.classList.add('m-noscroll');
  setTimeout(() => { const f = wrap.querySelector('[autofocus],input,button:not([data-close])'); f && f.focus(); }, 30);
  return { el: wrap, close };
}
export async function copyText(text) { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }

/** 6-slot OTP input (source component 96834). onChange(value), onComplete(value). */
export function otpInput({ id = 'm-otp', label = '', slots = 6, autofocus = true }) {
  return `<div class="m-otp" data-otp="${id}"><input id="${id}" class="m-otp__in" inputmode="numeric" autocomplete="one-time-code" maxlength="${slots}" aria-label="${esc(label)}" ${autofocus ? 'autofocus' : ''} pattern="\\d*"><div class="m-otp__slots" aria-hidden="true">${Array.from({ length: slots }, (_, i) => `<span class="m-otp__s" data-i="${i}"></span>`).join('')}</div></div>`;
}
export function bindOtp(root, { onChange, onComplete, slots = 6 } = {}) {
  const inp = root.querySelector('.m-otp__in'); const ss = $$('.m-otp__s', root);
  const paint = () => { const v = inp.value; ss.forEach((s, i) => { s.textContent = v[i] || ''; s.classList.toggle('is-active', document.activeElement === inp && i === Math.min(v.length, slots - 1)); }); };
  inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, slots); paint(); onChange && onChange(inp.value); if (inp.value.length === slots) onComplete && onComplete(inp.value); });
  inp.addEventListener('focus', paint); inp.addEventListener('blur', paint); paint();
  return { get value() { return inp.value; }, set value(v) { inp.value = v; paint(); }, input: inp, setStatus(s) { root.dataset.status = s; } };
}

/** Rebate bar chart (source component 20864): bars + cumulative area/line, peak marker, tooltip, y/x axes. */
export function barChart({ bars, caption, delta, controls = '', format, formatAxis, summary = '', tooltipRows, labels }) {
  const v = Math.max(1, bars.length), k = bars.reduce((a, b) => a + b.value, 0);
  const nice = (e) => { if (e <= 0) return 1; const n = 10 ** Math.floor(Math.log10(e)); return ([1, 2, 2.5, 5, 10].find((x) => x * n >= e) ?? 10) * n; };
  const y = nice(1.08 * Math.max(...bars.map((b) => b.value), 0));
  const g = bars.reduce((best, b, i) => (b.value > (bars[best]?.value ?? 0) ? i : best), 0);
  const w = 1000 / v, F = v > 120 ? 0.1 : v > 45 ? 0.2 : 0.28;
  const M = bars.reduce((acc, b) => { acc.push((acc[acc.length - 1] ?? 0) + b.value); return acc; }, []);
  const N = (e) => 240 - (k > 0 ? (e / k) * 226 : 0);
  const C = M.map((e, i) => `${(i + 0.5) * w},${N(e)}`);
  const B = C.length ? `M0,240 L${C.join(' L')}` : '';
  const D = C.length ? `${B} L1000,${N(k)} L1000,240 Z` : '';
  const L = (i) => ((i + 0.5) / v) * 100;
  const ticks = v <= 1 ? [0] : Array.from(new Set([0, Math.round((v - 1) / 4), Math.round((v - 1) / 2), Math.round((3 * (v - 1)) / 4), v - 1]));
  const rects = bars.map((b, i) => { const h = b.value > 0 ? Math.max(3, (b.value / y) * 240) : 0; const x = i * w + (w * F) / 2, ww = Math.max(1, w * (1 - F)); return h ? `<rect class="m-chart__bar" data-i="${i}" x="${x}" y="${240 - h}" width="${ww}" height="${h}" rx="${Math.min(4, ww / 3)}" fill="url(#mBar)" style="animation-delay:${Math.round((i / v) * 450)}ms"/>` : `<rect x="${x}" y="238.5" width="${ww}" height="1.5" class="m-chart__zero"/>`; }).join('');
  const peak = k > 0 && bars[g]?.value > 0 ? `<div class="m-chart__peak" style="left:${L(g)}%;bottom:${(bars[g].value / y) * 100}%"><div class="m-chart__peaklbl">${esc(labels.peak)} ${esc(format(bars[g].value))}</div><div class="m-chart__peakdot"></div></div>` : '';
  const html = `<div class="m-chart" data-chart>
  <div class="m-chart__head"><div><p class="m-chart__cap">${esc(caption)}</p><p class="m-chart__total" data-ctotal="${k}">${esc(format(k))}</p><p class="m-chart__sum">${summary}${delta != null && Number.isFinite(delta) ? `<span class="m-chart__delta ${delta >= 0 ? 'is-up' : 'is-down'}">${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta).toFixed(1)}% <span>${esc(labels.vsPrev)}</span></span>` : ''}</p></div>${controls}</div>
  <div class="m-chart__body"><div class="m-chart__plot" data-plot>${[0.25, 0.5, 0.75, 1].map((e) => `<div class="m-chart__grid" style="bottom:${e * 100}%"></div>`).join('')}
    <svg viewBox="0 0 1000 240" preserveAspectRatio="none" class="m-chart__svg" role="img" aria-label="${esc(labels.chart)}"><defs><linearGradient id="mBar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="m-stop-a"/><stop offset="1" class="m-stop-b" stop-opacity=".25"/></linearGradient><linearGradient id="mArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="m-stop-b" stop-opacity=".16"/><stop offset="1" class="m-stop-b" stop-opacity="0"/></linearGradient></defs><path d="${D}" fill="url(#mArea)" class="m-chart__area"/>${rects}<path d="${B}" pathLength="1" fill="none" class="m-chart__line" vector-effect="non-scaling-stroke"/></svg>${peak}<div class="m-chart__hover" hidden></div></div>
    <div class="m-chart__yaxis">${[0, 0.5, 1].map((e) => `<span style="bottom:${e * 100}%">${esc(formatAxis(y * e))}</span>`).join('')}</div></div>
  <div class="m-chart__xaxis">${ticks.map((i) => `<span class="${i === 0 ? '' : i === v - 1 ? 'is-end' : 'is-mid'}" style="left:${i === 0 ? 0 : `${i === v - 1 ? 100 : L(i)}%`}">${esc(bars[i]?.label ?? '')}</span>`).join('')}</div>
  <div class="m-chart__legend"><span><i class="m-chart__lg-bar"></i>${esc(labels.legendBar)}</span><span><i class="m-chart__lg-line"></i>${esc(labels.cumulative)}</span></div></div>`;
  const bind = (root) => {
    const plot = $('[data-plot]', root), hov = $('.m-chart__hover', root), pk = $('.m-chart__peak', root);
    const tot = $('.m-chart__total', root); if (tot) { tot.dataset.count = tot.dataset.ctotal; tot.dataset.fmt = '__chart'; FMT.__chart = format; countUp(tot.parentElement, 800); }
    const show = (cx) => {
      const r = plot.getBoundingClientRect(); const i = Math.min(v - 1, Math.max(0, Math.floor(((cx - r.left) / r.width) * v))); const b = bars[i]; if (!b) return;
      $$('.m-chart__bar', root).forEach((n) => n.classList.toggle('is-dim', Number(n.dataset.i) !== i));
      if (pk) pk.hidden = true; hov.hidden = false;
      hov.innerHTML = `<div class="m-chart__vline" style="left:${L(i)}%"></div><div class="m-chart__dot" style="left:${L(i)}%;bottom:${((240 - N(M[i])) / 240) * 100}%"></div><div class="m-chart__tip" style="left:clamp(96px, ${L(i)}%, calc(100% - 96px))"><p class="m-chart__tipd">${esc(b.full)}</p><p class="m-chart__tipv">${esc(format(b.value))}</p><div class="m-chart__tiprows">${tooltipRows ? tooltipRows(b) : ''}<p class="m-chart__tipcum"><span>${esc(labels.cumulative)}</span>${esc(format(M[i]))}</p></div></div>`;
    };
    const hide = () => { hov.hidden = true; if (pk) pk.hidden = false; $$('.m-chart__bar', root).forEach((n) => n.classList.remove('is-dim')); };
    plot.addEventListener('mousemove', (e) => show(e.clientX)); plot.addEventListener('mouseleave', hide);
    plot.addEventListener('touchstart', (e) => show(e.touches[0].clientX), { passive: true }); plot.addEventListener('touchmove', (e) => show(e.touches[0].clientX), { passive: true }); plot.addEventListener('touchend', hide);
  };
  return { html, bind };
}

/** Rebate-rate tooltip U$ (click/hover popover). */
export function rateTip(row, side = 'top') {
  const x = (row.autoRate || 0) + (row.manualRate || 0); const f = row.split ? splitLabel(row.split) : pct(x);
  const dl = (ex, bc) => `<dl class="m-tip__dl"><div><dt><i class="m-tip__sq m-tip__sq--ex"></i>${esc(t('rate_tip.exchange', { exchange: row.name }))}</dt><dd>${pct(ex)}</dd></div><div><dt><i class="m-tip__sq m-tip__sq--bc"></i>${esc(t('rate_tip.backcom'))}</dt><dd class="is-accent">+${pct(bc)}</dd></div><div class="m-tip__tot"><dt>${esc(t('rate_tip.total'))}</dt><dd class="is-accent">${pct(ex + bc)}</dd></div></dl>`;
  const bar = (ex, bc) => `<div class="m-tip__bar" aria-hidden="true"><span style="width:${Math.min(100, ex || 0)}%"></span><span style="width:${Math.min(100 - Math.min(100, ex || 0), bc || 0)}%"></span></div>`;
  const body = row.split ? ['spot', 'futures'].map((k) => `<div class="m-tip__sec"><p class="m-tip__h">${esc(t(`rate_tip.${k}`))}</p>${dl(row.split[k].ex, row.split[k].bc)}${bar(row.split[k].ex, row.split[k].bc)}</div>`).join('')
    : `<div class="m-tip__sec">${dl(row.autoRate || 0, row.manualRate || 0)}</div><div class="m-tip__sec">${bar(row.autoRate || 0, row.manualRate || 0)}</div><p class="m-tip__ex">${esc(t('rate_tip.example', { exchange: row.name, total: Number(x.toFixed(2)), ex: Number((row.autoRate || 0).toFixed(2)), bc: Number((row.manualRate || 0).toFixed(2)) }))}</p>`;
  return `<span class="m-tipwrap"><button type="button" class="m-tipbtn" data-tip aria-label="${esc(t('rate_tip.title', { rate: f }))}" aria-expanded="false">@@CHILD@@</button><span class="m-tip m-tip--${side}" role="tooltip" hidden><p class="m-tip__t">${esc(t('rate_tip.title', { rate: f }))}</p><p class="m-tip__i">${esc(t('rate_tip.intro'))}</p>${body}<p class="m-tip__n">${esc(t('rate_tip.note'))}</p></span></span>`;
}
/** Wire popovers inside root (click toggles; hover opens on fine pointers; outside click / Esc closes). */
export function bindTips(root) {
  const closeAll = (except) => $$('.m-tipbtn[aria-expanded="true"]', root).forEach((b) => { if (b !== except) { b.setAttribute('aria-expanded', 'false'); b.nextElementSibling.hidden = true; } });
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-tip]'); if (!b) { if (!e.target.closest('.m-tip')) closeAll(); return; } e.preventDefault(); const open = b.getAttribute('aria-expanded') !== 'true'; closeAll(b); b.setAttribute('aria-expanded', String(open)); b.nextElementSibling.hidden = !open; });
  if (window.matchMedia && window.matchMedia('(hover:hover)').matches) {
    root.addEventListener('mouseover', (e) => { const w = e.target.closest('.m-tipwrap'); if (!w) return; const b = w.firstElementChild; closeAll(b); b.setAttribute('aria-expanded', 'true'); b.nextElementSibling.hidden = false; });
    root.addEventListener('mouseout', (e) => { const w = e.target.closest('.m-tipwrap'); if (!w || w.contains(e.relatedTarget)) return; const b = w.firstElementChild; b.setAttribute('aria-expanded', 'false'); b.nextElementSibling.hidden = true; });
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });
}

/** UID copy chip $8. */
export const uidCopy = (uid) => `<button type="button" class="m-uid" data-copy="${esc(uid)}" title="${esc(t('card.copy'))}"><span class="m-uid__k">UID</span><span class="m-uid__v">${esc(uid)}</span>${icon('copy', 'm-ic m-ic--35')}</button>`;
export function bindCopy(root) {
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy]'); if (!b) return;
    if (await copyText(b.dataset.copy)) { toast(t('copied', 'Copied')); const svg = b.querySelector('svg'); if (svg) { const old = svg.outerHTML; svg.outerHTML = icon('check', 'm-ic m-ic--35 is-accent'); setTimeout(() => { const s = b.querySelector('svg'); if (s) s.outerHTML = old; }, 1500); } }
  });
}

/** Rejection reason + Reconnect actions p8 (reconnect writes POST /user/user-exchanges/{id}/reconnect via api.js). */
export function rejectActions({ id, name, uid, reason, compact = false, reconnect = true }) {
  return `<span class="m-rej"><button type="button" class="m-xbtn m-xbtn--ghost" data-reason="${esc(id)}" data-name="${esc(name)}" data-uid="${esc(uid)}" data-text="${esc(reason || '')}" title="${esc(t('card.view_reason'))}">${icon('info', 'm-ic m-ic--35')}${compact ? '' : esc(t('card.view_reason'))}</button>${reconnect ? `<button type="button" class="m-xbtn m-xbtn--primary" data-reconnect="${esc(id)}" data-name="${esc(name)}">${icon('refresh', 'm-ic m-ic--35')}${esc(t('card.reconnect'))}</button>` : ''}</span>`;
}
export function bindReject(root, onReconnect) {
  const openReconnect = (id, name) => {
    const m = modal(`<h2 class="m-dlg__t">${icon('refresh', 'm-ic m-ic--5 is-accent')}${esc(t('card.reconnect_modal.title'))}</h2><p class="m-dlg__d">${esc(t('card.reconnect_modal.description', { exchange: name }))}</p><form class="m-form" novalidate><label class="m-label" for="m-rc-uid">${esc(t('card.reconnect_modal.uid_label'))}</label><input id="m-rc-uid" class="m-input m-input--mono" autofocus placeholder="${esc(t('card.reconnect_modal.uid_placeholder'))}" maxlength="64"><p class="m-ferr" hidden></p><div class="m-dlg__f"><button type="button" class="m-btn m-btn--ghost" data-close>${esc(t('common:cancel'))}</button><button type="submit" class="m-btn">${icon('refresh', 'm-ic m-ic--4')}${esc(t('card.reconnect'))}</button></div></form>`, { label: t('card.reconnect_modal.title') });
    const f = $('form', m.el), inp = $('input', m.el), err = $('.m-ferr', m.el);
    f.addEventListener('submit', (e) => { e.preventDefault(); const v = inp.value.trim(); if (!v) { err.textContent = t('card.reconnect_modal.uid_placeholder'); err.hidden = false; inp.setAttribute('aria-invalid', 'true'); return; } m.close(); onReconnect && onReconnect(id, v); });
  };
  root.addEventListener('click', (e) => {
    const r = e.target.closest('[data-reason]');
    if (r) {
      const canRe = !!onReconnect && r.nextElementSibling?.matches('[data-reconnect]');
      const m = modal(`<h2 class="m-dlg__t">${icon('alert', 'm-ic m-ic--5 is-red')}${esc(t('card.rejection_reason'))}</h2><p class="m-dlg__d">${esc(r.dataset.name)} · ${esc(r.dataset.uid)}</p><div class="m-reason">${esc(r.dataset.text || t('card.rejection_reason_default'))}</div>${canRe ? `<p class="m-dlg__d">${esc(t('card.rejection_note'))}</p>` : ''}<div class="m-dlg__f"><button type="button" class="m-btn m-btn--ghost" data-close>${esc(t('common:close'))}</button>${canRe ? `<button type="button" class="m-btn" data-go>${icon('refresh', 'm-ic m-ic--4')}${esc(t('card.reconnect'))}</button>` : ''}</div>`, { label: t('card.rejection_reason') });
      const go = $('[data-go]', m.el); go && go.addEventListener('click', () => { m.close(); setTimeout(() => openReconnect(r.dataset.reason, r.dataset.name), 120); });
      return;
    }
    const c = e.target.closest('[data-reconnect]'); if (c) openReconnect(c.dataset.reconnect, c.dataset.name);
  });
}

/** Demo badge hook: api.js shows the global badge; pages only mark themselves. */
export function markDemo(res) { if (res && res.demo) document.documentElement.dataset.demo = '1'; }

/** Read a record id from ?id= or the last numeric path segment (/app/rebates/crypto/7 later). */
export function routeId() { const q = new URLSearchParams(location.search).get('id'); if (q) return q; const m = location.pathname.match(/\/(\d+)\/?$/); return m ? m[1] : ''; }

/* ------------------------------------------------------------------ DEMO mode handlers (money flows) */
// Registered on api.js; they answer only when no backend does. Data: /assets/js/app/mock/{accounts,withdraw,history,turbo}.json
// plus the shared dashboard demo ledger (builder 1). Generated series use a fixed seed, so every visit shows the same numbers.
// Writes are simulated in demoDb (localStorage, prefix bct_demo_): nothing leaves the browser, no funds move.
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
const DAY = 864e5;
const notFound = { status: 404, success: false, message: 'Resource not found.' };
const isoD = (ms) => new Date(ms).toISOString().slice(0, 10);
const r2 = (x) => Math.round(x * 100) / 100;
function spread(total, n, seed, floor = 0.15) { const R = rng(seed), w = Array.from({ length: n }, () => floor + R()); const s = w.reduce((a, b) => a + b, 0); return w.map((x) => (total * x) / s); }
async function cryptoConns() {
  const d = await API.loadMock('dashboard');
  const added = API.demoDb.get('money_conns', []);
  return [...(d.exchanges || []), ...added];
}
async function forexConns() {
  const d = await API.loadMock('dashboard');
  const base = (d.forex || []).map((x) => ({ created_at: new Date(now() - 41 * DAY).toISOString(), last_sync_at: new Date(now() - 2 * 36e5).toISOString(), trading_volume: 0, account_email: null, needs_account_email: false, ...x }));
  const added = API.demoDb.get('money_fx', []);
  const gone = API.demoDb.get('money_fx_removed', []);
  return [...base, ...added].filter((x) => !gone.includes(x.id));
}
API.registerMock('GET', '/api/user/user-exchanges', async () => { const d = await API.loadMock('dashboard'); return { data: { data: await cryptoConns(), total_volume: d.exchanges_total_volume || 0 } }; });
API.registerMock('GET', '/api/user/user-forex-exchanges', async () => ({ data: await forexConns() }));
API.registerMock('GET', '/api/user/user-exchanges/{id}/history', async ({ params }) => {
  const c = (await cryptoConns()).find((x) => String(x.id) === String(params.id)); if (!c) return notFound;
  const t0 = now(), conn = t0 - 75 * DAY, settledVol = Number(c.trading_volume || 0), ex = parseFloat(c.total_exchange_cashback_amount || 0), bc = parseFloat(c.total_backcom_cashback_amount || 0);
  const pend = c.pending && c.pending.since ? c.pending : null; const pendFrom = pend ? Date.parse(`${pend.since}T00:00:00Z`) : t0;
  // weekly settled periods (Mon-Sun, UTC) between the connection date and the pending window
  const periods = []; let e = new Date(pendFrom - DAY); e.setUTCHours(0, 0, 0, 0);
  while (e.getTime() - 6 * DAY >= conn) { periods.unshift({ from: isoD(e.getTime() - 6 * DAY), to: isoD(e.getTime()) }); e = new Date(e.getTime() - 7 * DAY); }
  const n = periods.length || 1, vols = spread(settledVol, n, Number(params.id) * 7), exs = spread(ex, n, Number(params.id) * 11), bcs = spread(bc, n, Number(params.id) * 13);
  periods.forEach((p, i) => { p.volume = Math.round(vols[i]); p.exchange = r2(exs[i]); p.backcom = r2(bcs[i]); p.total = r2(p.exchange + p.backcom); p.fee = r2(p.volume * 0.0004); });
  const daily = [];
  for (const p of periods) { const dv = spread(p.volume, 7, Date.parse(p.from) / DAY, 0.05); dv.forEach((v, i) => daily.push({ date: isoD(Date.parse(`${p.from}T00:00:00Z`) + i * DAY), volume: Math.round(v), fee: r2(v * 0.0004) })); }
  if (pend && pend.volume > 0) { const days = Math.max(1, Math.round((t0 - pendFrom) / DAY)); spread(pend.volume, days, 99).forEach((v, i) => daily.push({ date: isoD(pendFrom + i * DAY), volume: Math.round(v), fee: r2(v * 0.0004) })); }
  const within = (from) => periods.filter((p) => Date.parse(p.to) >= from).reduce((a, b) => a + b.total, 0);
  const mStart = Date.UTC(new Date(t0).getUTCFullYear(), new Date(t0).getUTCMonth(), 1), lmStart = Date.UTC(new Date(t0).getUTCFullYear(), new Date(t0).getUTCMonth() - 1, 1);
  const lastMonth = periods.filter((p) => Date.parse(p.to) >= lmStart && Date.parse(p.to) < mStart).reduce((a, b) => a + b.total, 0);
  return { data: { connection: { id: c.id, uid: c.uid, status: c.status, exchange: c.exchange }, connected_at: new Date(conn).toISOString(), synced_at: new Date(t0 - 3 * 6e4 * 17).toISOString(), history_from: isoD(conn), rebate_daily: false, daily, periods: [...periods].reverse(),
    totals: { earned: ex + bc, exchange: ex, backcom: bc, this_month: r2(within(mStart)), last_month: r2(lastMonth), this_week: r2(within(t0 - 7 * DAY)), volume: settledVol + (pend?.volume || 0), settled_volume: settledVol },
    pending: pend ? { volume: pend.volume, rebate: pend.rebate, since: pend.since, auto_paid: !!pend.auto_paid } : null } };
});
API.registerMock('POST', '/api/user/user-exchanges/{id}/reconnect', async ({ body }) => (String(body.uid || '').trim() ? { message: 'Exchange reconnection initiated (demo)' } : { status: 422, message: 'uid_required' }));
API.registerMock('GET', '/api/user/user-forex-exchanges/{id}', async ({ params }) => { const c = (await forexConns()).find((x) => String(x.id) === String(params.id)); return c ? { data: c } : notFound; });
API.registerMock('GET', '/api/user/user-forex-exchanges/{id}/rebates', async ({ params }) => {
  const c = (await forexConns()).find((x) => String(x.id) === String(params.id)); if (!c) return notFound;
  const t0 = now(), from = Date.parse(c.created_at) || t0 - 41 * DAY, days = Math.max(1, Math.floor((t0 - from) / DAY));
  const total = Number(c.rebate_earned || 0), lots = Number(c.trading_lots || 0), seed = Number(c.id) * 31;
  const rw = spread(total, days, seed, 0.02), lw = spread(lots, days, seed + 1, 0.02), R = rng(seed + 2);
  const daily = rw.map((v, i) => ({ date: isoD(from + (i + 1) * DAY), reward: r2(v), lots: r2(lw[i]), orders: Math.max(1, Math.round(lw[i] * (6 + R() * 6))) }));
  const months = new Map(); for (const d of daily) { const k = d.date.slice(0, 7); const m = months.get(k) || { month: k, reward: 0, lots: 0, orders: 0 }; m.reward = r2(m.reward + d.reward); m.lots = r2(m.lots + d.lots); m.orders += d.orders; months.set(k, m); }
  const curM = isoD(t0).slice(0, 7), lastM = isoD(Date.UTC(new Date(t0).getUTCFullYear(), new Date(t0).getUTCMonth() - 1, 1)).slice(0, 7);
  const sumWhere = (f) => r2(daily.filter(f).reduce((a, b) => a + b.reward, 0));
  const orders = daily.reduce((a, b) => a + b.orders, 0);
  const acct = String(Object.values(c.connection_data || {})[0] || 'DEMO');
  return { data: { supported: true, syncing: false, estimate: false, synced_at: c.last_sync_at, history_from: isoD(from), daily, monthly: [...months.values()],
    totals: { total, this_month: sumWhere((d) => d.date.startsWith(curM)), last_month: sumWhere((d) => d.date.startsWith(lastM)), this_week: sumWhere((d) => Date.parse(d.date) >= t0 - 7 * DAY), lots, orders },
    accounts: [{ account: acct, type: 'Standard', lots, orders, this_month: sumWhere((d) => d.date.startsWith(curM)), last_month: sumWhere((d) => d.date.startsWith(lastM)), total, last_trade: daily[daily.length - 1]?.date }] } };
});
API.registerMock('POST', '/api/user/user-forex-exchanges/{id}/rebates', async () => ({ data: { queued: true } }));
API.registerMock('PUT', '/api/user/user-forex-exchanges/{id}/email', async ({ params, body }) => {
  const v = String(body.email || '').trim().toLowerCase(); if (!v) return { status: 422, message: 'validation_failed', errors: { email: ['fx_email_required'] } };
  if (!/^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(v)) return { status: 422, message: 'validation_failed', errors: { email: ['fx_email_invalid'] } };
  const c = (await forexConns()).find((x) => String(x.id) === String(params.id)); return c ? { data: { ...c, account_email: v, needs_account_email: false } } : notFound;
});
API.registerMock('DELETE', '/api/user/user-forex-exchanges/{id}', async ({ params }) => { const g = API.demoDb.get('money_fx_removed', []); g.push(Number(params.id)); API.demoDb.set('money_fx_removed', g); return { message: 'Connection removed (demo)' }; });
API.registerMock('POST', '/api/user/user-forex-exchanges/{id}/verify-email', async ({ params, body }) => {
  if (!/^\d{6}$/.test(String(body.code || ''))) return { status: 422, message: 'Invalid verification code.' };
  const list = API.demoDb.get('money_fx', []); const it = list.find((x) => String(x.id) === String(params.id)); if (it) { it.email_verification_required = false; it.status = 'pending'; API.demoDb.set('money_fx', list); }
  return { message: 'Email verified (demo).' };
});
API.registerMock('POST', '/api/user/user-forex-exchanges/{id}/resend-email', async () => ({ message: 'A new code has been sent (demo).' }));
API.registerMock('GET', '/api/user/user-forex-exchanges/vantage-check', async () => ({ data: { state: 'found' } }));
API.registerMock('GET', '/api/exchanges', async () => ({ data: (await API.loadMock('accounts')).exchanges || [] }));
API.registerMock('GET', '/api/public/exchange-guides', async ({ query }) => { const g = (await API.loadMock('accounts')).guides || {}; return { data: g[query.lang === 'vi' ? 'vi' : 'en'] || [] }; });
API.registerMock('POST', '/api/user/user-exchanges', async ({ body }) => {
  const uid = String(body.uid || '').trim(); if (!uid) return { status: 422, message: 'validation_failed', errors: { uid: ['Please enter UID'] } };
  const ex = ((await API.loadMock('accounts')).exchanges || []).find((x) => String(x.id) === String(body.exchange_id)); if (!ex) return { status: 422, message: 'Exchange not found' };
  const all = await cryptoConns(); if (all.some((x) => String(x.exchange?.id) === String(ex.id) && x.uid === uid)) return { status: 422, message: 'You already have a pending connection for this exchange' };
  const row = { id: 1000 + all.length, uid, status: 'pending', total_exchange_cashback_amount: '0', total_backcom_cashback_amount: '0', trading_volume: 0, exchange: { id: ex.id, name: ex.name, logo: ex.logo, slug: ex.slug, auto_rate: ex.auto_rate, manual_rate: ex.manual_rate }, pending: null, reject_reason: null, updated_at: new Date(now()).toISOString() };
  API.demoDb.set('money_conns', [...API.demoDb.get('money_conns', []), row]); return { status: 201, message: 'Connected (demo)', data: row };
});
API.registerMock('POST', '/api/user/user-forex-exchanges', async ({ body }) => {
  const ex = ((await API.loadMock('accounts')).exchanges || []).find((x) => String(x.id) === String(body.exchange_id)); if (!ex) return { status: 422, message: 'Exchange not found' };
  const cd = body.connection_data || {}; const all = await forexConns(); const ib = ['xm', 'hfm'].includes(String(ex.slug));
  if (cd.email && all.some((x) => String(x.exchange?.id) === String(ex.id) && x.connection_data?.email === cd.email)) return { status: 422, message: 'validation_failed', errors: { email: ['fx_email_mine'] } };
  const row = { id: 2000 + all.length, status: ib ? 'approved' : 'pending', email_verification_required: !ib, rebate_earned: 0, trading_lots: 0, trading_volume: 0, connection_data: cd, exchange: { id: ex.id, name: ex.name, logo: ex.logo }, pending: null, created_at: new Date(now()).toISOString(), last_sync_at: null, account_email: cd.email || null, needs_account_email: false };
  API.demoDb.set('money_fx', [...API.demoDb.get('money_fx', []), row]); return { status: 201, message: 'Connected (demo)', data: row };
});
// wallet ledger: history.json + simulated demo withdrawals (pending for 10 minutes, then approved)
async function ledger() {
  const h = await API.loadMock('history'); const extra = API.demoDb.get('money_wd', []);
  const t0 = now(); const sim = extra.map((w) => ({ ...w, status: t0 - Date.parse(w.created_at) > 6e5 ? 'approved' : 'pending' }));
  const inl = (v) => (typeof v === 'string' ? v.replace(/@([+-][0-9]+)d:date/g, (m, n) => isoD(t0 + Number(n) * DAY)) : v);
  const rows = [...sim, ...(h.transactions || []).map((x) => ({ ...x, note: inl(x.note) }))];
  const s = JSON.parse(JSON.stringify(h.summary || {})); const pend = sim.filter((w) => w.status === 'pending').reduce((a, b) => a + Number(b.amount), 0); const done = sim.filter((w) => w.status !== 'pending').reduce((a, b) => a + Number(b.amount), 0);
  if (s.withdraw) { s.withdraw.pending = (s.withdraw.pending || 0) + pend; s.withdraw.completed = (s.withdraw.completed || 0) + done; }
  if (s.balance) s.balance.current = (parseFloat(s.balance.current) - pend - done).toFixed(2);
  return { rows, summary: s };
}
API.registerMock('GET', '/api/user/transactions/summary', async ({ query }) => {
  const { rows, summary } = await ledger(); let list = rows; if (query.type) list = list.filter((x) => x.type === query.type);
  list = [...list].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const per = Number(query.per_page) || 15, page = Number(query.page) || 1, slice = list.slice((page - 1) * per, page * per);
  return { message: 'Success.', data: { transactions: { data: slice, pagination: { total: list.length, count: slice.length, per_page: per, current_page: page, total_pages: Math.max(1, Math.ceil(list.length / per)), links: { next: null, prev: null } } }, summary } };
});
API.registerMock('GET', '/api/user/networks', async () => ({ message: 'Success.', data: (await API.loadMock('withdraw')).networks || {} }));
API.registerMock('GET', '/api/user/whitelist-addresses', async () => ({ data: (await API.loadMock('withdraw')).whitelist || [] }));
API.registerMock('POST', '/api/user/transactions', async ({ body }) => {
  const { rows, summary } = await ledger(); const amt = Number(body.amount); const nets = (await API.loadMock('withdraw')).networks || {};
  let d = {}; try { d = JSON.parse(body.detail || '{}'); } catch { /* invalid */ }
  const n = nets[d.network] || nets[String(d.network || '').replace(/^internal_transfer_(\w+)$/, '$1_internal_transfer')];
  if (body.type !== 'withdraw' || !(amt > 0) || !n) return { status: 422, message: 'Invalid transaction data' };
  if (amt > parseFloat(summary.balance.current)) return { status: 422, message: 'Amount exceeds your available balance' };
  if (amt < n.min_amount || amt <= n.fee) return { status: 422, message: `Minimum withdrawal for this network is $${Math.max(n.min_amount, n.fee)}` };
  if (rows.some((x) => x.type === 'withdraw' && x.status === 'pending')) return { status: 422, message: 'You have a pending withdrawal request. Please wait for it to complete before creating a new request.' };
  sessionStorage.setItem('bct_demo_wd_draft', JSON.stringify({ amount: amt.toFixed(2), detail: body.detail, whitelist_address_id: body.whitelist_address_id, expires: now() + 3e5 }));
  return { message: 'OTP has been sent to your email (demo: any 6-digit code works).', data: { otp_expires_in: 300 } };
});
API.registerMock('POST', '/api/user/withdraw/verify-otp', async ({ body }) => {
  if (!/^\d{6}$/.test(String(body.otp || ''))) return { status: 422, message: 'validation_failed', errors: { otp: ['Invalid OTP code'] } };
  let dr = null; try { dr = JSON.parse(sessionStorage.getItem('bct_demo_wd_draft') || 'null'); } catch { /* none */ }
  if (!dr || dr.expires < now()) return { status: 422, message: 'validation_failed', errors: { otp: ['Invalid or expired OTP code'] } };
  sessionStorage.removeItem('bct_demo_wd_draft');
  const list = API.demoDb.get('money_wd', []); const id = 900 + list.length;
  list.unshift({ id, transaction_id: `TX-DEMO-W${id}`, type: 'withdraw', amount: dr.amount, status: 'pending', created_at: new Date(now()).toISOString(), updated_at: null, exchange: null, user_exchange: null, note: 'Demo withdrawal: no funds move', detail: dr.detail });
  API.demoDb.set('money_wd', list); return { message: 'Payout request submitted successfully (demo)' };
});
API.registerMock('POST', '/api/user/withdraw/resend-otp', async () => { try { const dr = JSON.parse(sessionStorage.getItem('bct_demo_wd_draft') || 'null'); if (dr) { dr.expires = now() + 3e5; sessionStorage.setItem('bct_demo_wd_draft', JSON.stringify(dr)); } } catch { /* none */ } return { message: 'New OTP has been sent to your email (demo)' }; });
// Exness Turbo: monthly periods (Vietnam time) from the program start up to now; trades generated from a fixed seed.
API.registerMock('GET', '/api/user/exness-turbo', async ({ query }) => {
  const m = await API.loadMock('turbo'); const P = m.program; const t0 = now(); const ICT = 252e5;
  const connected = API.demoDb.get('turbo_disconnected', false) !== true;
  const startMs = Date.parse(P.start), endMs = Date.parse(P.end);
  const list = []; let y = new Date(startMs + ICT).getUTCFullYear(), mo = new Date(startMs + ICT).getUTCMonth();
  for (;;) { const ps = Date.UTC(y, mo, 1) - ICT; if (ps > Math.min(t0, endMs)) break; const pe = Date.UTC(y, mo + 1, 1) - ICT - 1000; const key = `${y}-${String(mo + 1).padStart(2, '0')}`; const pb = new Date(Date.UTC(y, mo + 1, P.pay_by_day)); list.push({ key, ps, pe, pay_by: isoD(pb.getTime()) }); mo += 1; if (mo > 11) { mo = 0; y += 1; } }
  const tierOf = (s) => (P.tiers.find((x) => s <= x.maxSeconds) || { pct: 0 }).pct;
  const gen = (p) => {
    const R = rng(Number(p.key.replace('-', ''))); const until = Math.min(t0, p.pe); const trades = [];
    for (let ts = p.ps + 3600e3; ts < until; ts += (2 + R() * 9) * 3600e3) { const hold = Math.floor(8 + R() * 290); const lots = r2(0.01 + R() * 0.6); const rebate = r2(lots * (3 + R() * 9)); const acct = m.accounts[R() < 0.6 ? 0 : 1]; const pctv = tierOf(hold); trades.push({ order: Math.floor(ts / 1000) % 1e8, account: acct.account, type: acct.type, symbol: m.symbols[Math.floor(R() * m.symbols.length)], lots, hold, pct: pctv, rebate, bonus: r2((rebate * pctv) / 100), closed_at: new Date(ts + hold * 1000).toISOString() }); }
    return trades.reverse();
  };
  const periods = list.map((p) => { const tr = gen(p); const bonus = r2(tr.reduce((a, b) => a + b.bonus, 0)); const done = t0 > p.pe; const paid = done && t0 > Date.parse(`${p.pay_by}T00:00:00Z`); const state = !done ? 'running' : paid ? 'locked' : 'reconciling';
    return { ...p, tr, row: { period: p.key, state, trades: tr.length, lots: r2(tr.reduce((a, b) => a + b.lots, 0)), rebate: r2(tr.reduce((a, b) => a + b.rebate, 0)), bonus, payout: paid ? (bonus >= P.min_payout ? { status: 'paid', amount: bonus, carry_in: 0, paid_at: `${p.pay_by}T03:00:00Z` } : { status: 'carried', amount: bonus, carry_in: 0 }) : null, pay_by: p.pay_by } }; }).reverse();
  if (!connected || !periods.length) return { data: { program: P, connected: false, pending_connection: false, accounts: [], synced_at: null, carry: 0, paid_total: 0, periods: periods.map((p) => p.row), detail: null } };
  const sel = periods.find((p) => p.key === query.period) || periods[0]; const page = Math.max(1, Number(query.page) || 1), size = 50;
  const byDay = new Map(); for (const x of sel.tr) { const d = isoD(Date.parse(x.closed_at) + ICT); const o = byDay.get(d) || { day: d, trades: 0, bonus: 0 }; o.trades += 1; o.bonus = r2(o.bonus + x.bonus); byDay.set(d, o); }
  const S = sel.row;
  return { data: { program: P, connected: true, pending_connection: false, accounts: m.accounts, synced_at: new Date(t0 - 17 * 6e4).toISOString(), carry: 0, paid_total: r2(periods.reduce((a, p) => a + (p.row.payout?.status === 'paid' ? p.row.payout.amount : 0), 0)), periods: periods.map((p) => p.row),
    detail: { period: sel.key, state: S.state, start: new Date(sel.ps).toISOString(), end: new Date(sel.pe).toISOString(), pay_by: sel.pay_by, summary: { trades: S.trades, lots: S.lots, rebate: S.rebate, bonus: S.bonus }, payout: S.payout,
      by_tier: P.tiers.map((x) => { const tt = sel.tr.filter((r) => r.pct === x.pct); return { pct: x.pct, max_seconds: x.maxSeconds, trades: tt.length, lots: r2(tt.reduce((a, b) => a + b.lots, 0)), rebate: r2(tt.reduce((a, b) => a + b.rebate, 0)), bonus: r2(tt.reduce((a, b) => a + b.bonus, 0)) }; }),
      by_day: [...byDay.values()], trades: sel.tr.slice((page - 1) * size, page * size), page, page_size: size } } };
});

/* ================================================================== page: Crypto Rebates (APP-10, APP-83..86) */
const CRYPTO_COLS = 'minmax(0,2.4fr) 110px minmax(0,1fr) minmax(0,1.3fr) minmax(0,1.2fr) 110px 130px';
async function cryptoPage() {
  const st = { loading: true, rows: [], totalVolume: null, tab: 'all', ex: 'all', q: '', sort: { key: 'earned', dir: 'desc' }, view: remember.get('backcom_crypto_view', 'list') === 'grid' ? 'grid' : 'list' };
  const body = $('[data-m-body]', ROOT);
  const load = async (silent) => {
    if (!silent) { st.loading = true; render(); }
    const r = await get('/user/user-exchanges'); markDemo(r);
    if (r.success && r.data) { st.rows = (r.data.data ?? []).map(cryptoRow); st.totalVolume = typeof r.data.total_volume === 'number' ? r.data.total_volume : null; } else toast(t('errors.fetch_failed'), 'error');
    st.loading = false; render();
  };
  const totals = () => {
    const V = st.rows; const ex = V.reduce((a, b) => a + b.exchangeCashback, 0), bc = V.reduce((a, b) => a + b.backcomCashback, 0);
    const vol = st.totalVolume != null ? st.totalVolume : V.reduce((a, b) => a + b.volume, 0); const pv = V.reduce((a, b) => a + (b.pending?.volume ?? 0), 0);
    return { active: V.filter((e) => statusGroup(e.status) === 'verified').length, ex, bc, total: ex + bc, vol: vol + pv, pendVol: pv, pendRebate: V.reduce((a, b) => a + (b.pending && !b.pending.autoPaid && b.pending.rebate != null ? b.pending.rebate : 0), 0) };
  };
  const filtered = () => {
    const q = st.q.trim().toLowerCase();
    const f = st.rows.filter((e) => (st.tab === 'all' || statusGroup(e.status) === st.tab) && (st.ex === 'all' || e.name === st.ex) && (!q || e.uid.toLowerCase().includes(q) || e.name.toLowerCase().includes(q)));
    return sortBy(f, st.sort, (e, k) => (k === 'earned' ? e.earned : k === 'volume' ? e.volume + (e.pending?.volume ?? 0) : k === 'pending' ? cryptoPendingSort(e) : k === 'synced' ? (e.synced ? new Date(e.synced).getTime() : 0) : e.name));
  };
  const chips = () => { const m = new Map(); for (const n of st.rows) { const a = m.get(n.name) ?? { name: n.name, logo: n.logo, count: 0, earned: 0 }; a.count += 1; a.earned += n.earned; m.set(n.name, a); } return [...m.values()].sort((a, b) => b.earned - a.earned || b.count - a.count); };
  const pendingTitle = (p) => `${t('crypto.pending_title', { date: utcDate(p.since) })}${p.rebate != null ? `. ${t('crypto.pending_rebate_hint')}` : ''}`;
  const card = (r) => {
    const s = statusGroup(r.status), c = r.exchangeCashback + r.backcomCashback, v = r.split, f = (e) => `${+e.toFixed(2)}%`;
    const tv = r.volume + (r.pending?.volume ?? 0);
    const p = r.pending && !r.pending.autoPaid ? r.pending : null;
    const rate = rateTip(r, 'bottom').replace('@@CHILD@@', `<span class="m-ratebox"><span class="m-ratebox__k">${esc(t('card.rate_label'))}</span><span class="m-ratebox__v">${v ? splitLabel(v) : `${+((r.autoRate || 0) + (r.manualRate || 0)).toFixed(2)}%`}</span></span>`);
    const cells = [{ k: t('card.volume_short'), v: `$${volumeShort(tv)}` }, { k: r.name, v: `$${CZ(r.exchangeCashback)}`, sub: v ? `${f(v.spot.ex)} spot` : f(r.autoRate) }, { k: 'BackComTrader', v: `$${CZ(r.backcomCashback)}`, sub: v ? `${+v.spot.bc.toFixed(2)}/${f(v.futures.bc)}` : f(r.manualRate) }];
    return `<article class="m-card${s === 'rejected' ? ' is-rejected' : ''}"><div class="m-card__top"><div class="m-card__id">${exLogo(r.logo, r.name)}<div class="m-min0"><h3 class="m-card__name">${esc(r.name)}</h3>${uidCopy(r.uid)}</div></div>${statusPill(s, t(`status.${s}`), 'm-shrink0')}</div>
      <div class="m-card__mid"><div class="m-min0"><p class="m-card__lbl">${esc(t('card.total_cashback.label'))}</p><p class="m-card__big${c > 0 && s !== 'rejected' ? ' is-accent' : ''}">$${CZ(c)}</p></div>${rate}</div>
      <dl class="m-card__dl">${cells.map((e) => `<div><dt>${esc(e.k)}${e.sub ? `<span> · ${esc(e.sub)}</span>` : ''}</dt><dd>${esc(e.v)}</dd></div>`).join('')}</dl>
      ${s === 'verified' && p ? `<div class="m-card__pend" title="${esc(pendingTitle(p))}"><span class="m-card__pendk">${esc(t('crypto.pending_card'))} <span>· ${esc(t('crypto.pending_since', { date: utcDate(p.since, true) }))}</span></span><span class="m-card__pendv">${p.volume <= 0 && !p.rebate ? `<span class="is-dim">${esc(t('crypto.pending_empty'))}</span>` : p.rebate != null ? `<b>${esc(t('crypto.pending_amount', { amount: CZ(p.rebate) }))}</b><small>${esc(t('crypto.pending_volume', { amount: volumeShort(p.volume) }))}</small>` : `<b>${esc(t('crypto.pending_volume', { amount: volumeShort(p.volume) }))}</b>`}</span></div>` : ''}
      <div class="m-card__foot">${s === 'rejected' ? `<div class="m-card__rej">${rejectActions({ id: r.id, name: r.name, uid: `UID ${r.uid}`, reason: r.rejectReason })}</div>` : `<span class="m-card__sync" title="${r.synced ? esc(new Date(r.synced).toLocaleString()) : ''}">${icon('clock', 'm-ic m-ic--35')}${esc(t('card.sync.last_sync'))}: ${esc(relTime(r.synced))}</span>`}${s === 'verified' ? `<a class="m-xbtn m-xbtn--ghost" href="${appHref('/rebates/crypto/detail')}?id=${encodeURIComponent(r.id)}">${esc(t('crypto.detail.open'))} →</a>` : ''}</div></article>`;
  };
  const row = (r) => {
    const d = statusGroup(r.status);
    const name = d === 'verified' ? `<a class="m-row__name" href="${appHref('/rebates/crypto/detail')}?id=${encodeURIComponent(r.id)}">${esc(r.name)}</a>` : `<p class="m-row__name">${esc(r.name)}</p>`;
    const rate = rateTip(r).replace('@@CHILD@@', r.split ? `<span class="m-rate__v">${splitLabel(r.split)}</span><span class="m-rate__s">${['spot', 'futures'].map((k) => `${k === 'spot' ? 'Spot' : 'Futures'} ${r.split[k].ex ? `${+r.split[k].ex.toFixed(2)}+` : ''}${+r.split[k].bc.toFixed(2)}`).join(' · ')}</span>` : `<span class="m-rate__v">${pct(r.autoRate + r.manualRate)}</span><span class="m-rate__s">${pct(r.autoRate)} + <em>${pct(r.manualRate)}</em></span>`);
    let pend;
    if (d !== 'verified') pend = '<p class="m-r m-dim6 m-xs">-</p>';
    else if (r.pending?.autoPaid) pend = `<p class="m-r m-xs m-dim4" title="${esc(t('crypto.auto_paid_hint', { date: utcDate(r.pending.since) }))}">${esc(t('crypto.auto_paid'))}</p>`;
    else if (r.pending) { const p = r.pending; pend = `<div class="m-r" title="${esc(pendingTitle(p))}">${p.volume <= 0 && !p.rebate ? `<p class="m-xs m-dim5">${esc(t('crypto.pending_empty'))}</p>` : p.rebate != null ? `<p class="m-amt is-warn">${esc(t('crypto.pending_amount', { amount: CZ(p.rebate) }))}</p><p class="m-tiny">${esc(t('crypto.pending_volume', { amount: volumeShort(p.volume) }))}</p>` : `<p class="m-amt is-warn">${esc(t('crypto.pending_volume', { amount: volumeShort(p.volume) }))}</p>`}<p class="m-tiny">${esc(t('crypto.pending_since', { date: utcDate(p.since, true) }))}</p></div>`; } else pend = `<p class="m-r m-xs m-dim6" title="${esc(t('crypto.pending_none'))}">—</p>`;
    const act = d === 'rejected' ? rejectActions({ id: r.id, name: r.name, uid: `UID ${r.uid}`, reason: r.rejectReason, compact: true }) : d === 'verified' ? `<a class="m-xbtn m-xbtn--ghost" href="${appHref('/rebates/crypto/detail')}?id=${encodeURIComponent(r.id)}">${esc(t('crypto.detail.open'))} →</a>` : '<span class="m-xs m-dim6">-</span>';
    return `<li class="m-trow${d === 'rejected' ? ' is-rejected' : ''}" style="grid-template-columns:${CRYPTO_COLS}"><div class="m-row__id">${exLogo(r.logo, r.name, 36)}<div class="m-min0"><div class="m-row__nl">${name}<span class="m-pill-sm">${statusPill(d, t(`status.${d}`))}</span></div>${uidCopy(r.uid)}</div></div><div>${rate}</div><div class="m-r"><p class="m-sm m-tab">$${volumeShort(r.volume + (r.pending?.volume ?? 0))}</p>${(r.pending?.volume ?? 0) > 0 ? `<p class="m-tiny">${esc(t('crypto.volume_settled_short', { amount: volumeShort(r.volume) }))}</p>` : ''}</div><div class="m-r"><p class="m-amt">$${CZ(r.earned)}</p><p class="m-tiny">$${CZ(r.exchangeCashback)} <span class="is-accent">+$${CZ(r.backcomCashback)}</span></p></div>${pend}<p class="m-sync">${icon('clock', 'm-ic m-ic--35')}${esc(relTime(r.synced))}</p><div class="m-row__act">${act}</div></li>`;
  };
  function render() {
    const T = totals(), counts = { all: st.rows.length, verified: st.rows.filter((e) => statusGroup(e.status) === 'verified').length, pending: st.rows.filter((e) => statusGroup(e.status) === 'pending').length, rejected: st.rows.filter((e) => statusGroup(e.status) === 'rejected').length };
    const connect = btnPrimary(t('actions.connect_new'), 'data-connect');
    let html = pageHead({ title: t('crypto.title'), desc: t('crypto.description'), count: st.loading ? undefined : st.rows.length, action: connect });
    html += `<div class="m-kpis">${kpi({ icon: 'money', accent: true, label: t('crypto.kpi.total'), loading: st.loading, value: `$${CZ(T.total)}`, count: T.total, format: 'money', hint: T.pendRebate > 0 ? t('crypto.kpi_total_pending', { amount: CZ(T.pendRebate) }) : t('crypto.kpi.total_hint') })}${kpi({ icon: 'bank', label: t('crypto.kpi.exchange'), loading: st.loading, value: `$${CZ(T.ex)}`, count: T.ex, format: 'money', hint: t('crypto.kpi.exchange_hint') })}${kpi({ icon: 'sparks', label: t('crypto.kpi.backcom'), loading: st.loading, value: `$${CZ(T.bc)}`, count: T.bc, format: 'money', hint: t('crypto.kpi.backcom_hint') })}${kpi({ icon: 'trend', label: t('crypto.kpi.volume'), loading: st.loading, value: volumeCompact(T.vol), count: T.vol, format: 'vol', hint: T.pendVol > 0 ? t('crypto.kpi_volume_pending', { n: T.active, amount: volumeCompact(T.pendVol) }) : t('crypto.kpi.volume_hint', { n: T.active }) })}</div>`;
    if (st.loading) html += listSkeleton(st.view === 'grid' ? 'grid' : 'table');
    else if (!st.rows.length) html += emptyState({ ic: 'bitcoin', title: t('no_exchanges.title'), desc: t('no_exchanges.description'), action: connect });
    else {
      const list = filtered();
      html += `<div class="m-fade m-stack"><div class="m-tabsbar">${tabs(['all', 'verified', 'pending', 'rejected'].map((k) => [k, t(`tabs.${k}`), counts[k]]), st.tab, 'status')}<div class="m-tools">${searchBox(st.q, t('search.uid'))}${viewToggle(st.view)}</div></div>${exChips(chips(), st.ex, t('filters.all_exchanges'), st.rows.length)}`;
      if (!list.length) html += emptyState({ ic: 'bitcoin', title: t('no_results.title'), desc: t('no_results.description'), action: `<button type="button" class="m-btn m-btn--ghost" data-clearall>${esc(t('no_results.clear'))}</button>` });
      else if (st.view === 'grid') html += `<div class="m-cards">${list.map(card).join('')}</div>`;
      else html += `<div class="m-table"><div class="m-thead" style="grid-template-columns:${CRYPTO_COLS}">${sortHead(t('table.exchange'), 'name', st.sort)}<span>${esc(t('table.rate'))}</span><span class="m-r" title="${esc(t('crypto.volume_settled'))}">${sortHead(t('table.volume'), 'volume', st.sort, 'right')}</span><span class="m-r">${sortHead(t('table.earned'), 'earned', st.sort, 'right')}</span><span class="m-r">${sortHead(t('table.pending'), 'pending', st.sort, 'right')}</span>${sortHead(t('table.synced'), 'synced', st.sort)}<span class="m-r">${esc(t('table.actions'))}</span></div><ul class="m-tbody">${list.map(row).join('')}</ul></div><div class="m-lg-hide"><div class="m-cards">${list.map(card).join('')}</div></div>`;
      html += '</div>';
    }
    const focus = document.activeElement?.name === 'q' ? document.activeElement.selectionStart : null;
    body.innerHTML = html; countUp(body);
    if (focus != null) { const i = $('input[name=q]', body); if (i) { i.focus(); i.setSelectionRange(focus, focus); } }
  }
  bindListEvents(body, st, render, '/rebates/connect?type=crypto', 'backcom_crypto_view');
  bindTips(body); bindCopy(body);
  bindReject(body, async (id, uid) => { const r = await post(`/user/user-exchanges/${id}/reconnect`, { uid }); if (r.success) { toast(r.message || t('card.reconnect')); load(true); } else toast(r.message || t('errors.reconnect_failed'), 'error'); });
  render(); load();
}
/** Shared list events for crypto + forex (tabs, search, chips, view toggle, sort, connect, clear). */
export function bindListEvents(body, st, render, connectPath, viewKey) {
  body.addEventListener('click', (e) => {
    const tb = e.target.closest('[data-tab]'); if (tb && tb.closest('[data-tabs="status"]')) { st.tab = tb.dataset.tab; render(); return; }
    const ch = e.target.closest('[data-chip]'); if (ch) { const v = ch.dataset.chip; st.ex = v === 'all' ? 'all' : (st.ex === v ? 'all' : v); render(); return; }
    const vw = e.target.closest('[data-view]'); if (vw) { st.view = vw.dataset.view; remember.set(viewKey, st.view); render(); return; }
    const so = e.target.closest('[data-sort]'); if (so) { const k = so.dataset.sort; st.sort = { key: k, dir: st.sort.key === k && st.sort.dir === 'desc' ? 'asc' : 'desc' }; render(); return; }
    if (e.target.closest('[data-connect]')) { location.href = appHref(connectPath); return; }
    if (e.target.closest('[data-clear]')) { st.q = ''; render(); return; }
    if (e.target.closest('[data-clearall]')) { st.tab = 'all'; st.ex = 'all'; st.q = ''; render(); }
  });
  body.addEventListener('input', (e) => { if (e.target.name === 'q') { st.q = e.target.value; render(); } });
}

/* ================================================================== page: Forex Rebates (APP-13, APP-88, APP-89) */
const FX_COLS = 'minmax(0,1.8fr) minmax(0,1.6fr) 120px 80px minmax(0,0.9fr) minmax(0,1fr) minmax(0,1.3fr) 100px 150px';
const fxSynced = (e) => e.last_sync_at || e.latest_sync_data?.synced_at || null;
async function forexPage() {
  if (new URLSearchParams(location.search).get('connect')) { location.replace(appHref('/rebates/connect?type=forex')); return; }
  const st = { loading: true, rows: [], tab: 'all', ex: 'all', q: '', sort: { key: 'earned', dir: 'desc' }, view: remember.get('backcom_forex_view', 'list') === 'grid' ? 'grid' : 'list', removing: null };
  const body = $('[data-m-body]', ROOT);
  const load = async (silent) => { if (!silent) { st.loading = true; render(); } const r = await get('/user/user-forex-exchanges'); markDemo(r); if (r.success && r.data) st.rows = Array.isArray(r.data) ? r.data : []; else toast(r.message || t('errors.fetch_failed'), 'error'); st.loading = false; render(); };
  const dateOn = (d) => new Date(d).toLocaleDateString(LOCALE);
  const fields = (m, max) => `${m.slice(0, max).map(([k, v]) => `<span class="m-field"><span class="m-field__k">${esc(k.replace(/_/g, ' '))}</span><span class="m-field__v">${esc(String(v))}</span></span>`).join('')}`;
  const pendTitle = (e) => `${t('forex.pending_title', { date: new Date(`${e.pending.since}T00:00:00Z`).toLocaleDateString(LOCALE, { timeZone: 'UTC' }) })} · ${e.pending.orders} ${t('forex.detail.orders_short')}${e.pending.amount == null ? ` · ${t('forex.pending_no_amount')}` : ''}${/exness/i.test(e.exchange?.name ?? '') ? ` · ${t('forex.pending_pay_exness')}` : ''}`;
  const card = (x) => {
    const j = statusGroup(x.status), N = x.status === 'pending' || x.status === 'rejected', y = forexFields(x), k = fxSynced(x), earned = forexEarned(x);
    const cells = [...(x.pending?.since ? [{ k: t('table.pending'), v: x.pending.amount != null ? `$${CZ(x.pending.amount)}` : `${CZ(x.pending.lots)} lot`, sub: x.pending.amount != null ? `${CZ(x.pending.lots)} lot · ${x.pending.orders} ${t('forex.detail.orders_short')}` : `${x.pending.orders} ${t('forex.detail.orders_short')}`, warn: (x.pending.amount ?? x.pending.lots) > 0 }] : []), { k: t('forex.volume'), v: `$${CZ(x.trading_volume, 0)}` }, { k: t('forex.lots'), v: CZ(x.trading_lots, 2) }];
    return `<article class="m-card m-card--fx${j === 'rejected' ? ' is-rejected' : ''}"><div class="m-card__top"><div class="m-card__id">${exLogo(x.exchange?.logo, x.exchange?.name ?? '')}<div class="m-min0"><h3 class="m-card__name">${esc(x.exchange?.name)}</h3><p class="m-card__meta">${esc(t('forex.connected_on', { date: dateOn(x.created_at) }))}</p></div></div>${statusPill(j, t(`status.${j}`), 'm-shrink0')}</div>
      ${y.length ? `<div class="m-card__fields">${fields(y, 99)}</div>` : ''}
      <div class="m-card__mid m-card__mid--fx"><div><p class="m-card__lbl">${esc(t('forex.rebate'))}</p><p class="m-card__big${Number(x.rebate_earned) > 0 && j !== 'rejected' ? ' is-accent' : ''}" data-count="${earned}" data-fmt="money">$${CZ(earned)}</p></div></div>
      <dl class="m-card__dl m-card__dl--${cells.length}">${cells.map((e) => `<div><dt>${esc(e.k)}</dt><dd class="${e.warn ? 'is-warn' : ''}">${esc(e.v)}</dd>${e.sub ? `<dd class="m-card__ddsub">${esc(e.sub)}</dd>` : ''}</div>`).join('')}</dl>
      ${x.status === 'rejected' && x.reject_reason ? `<div class="m-card__rejbox"><b>${esc(t('card.rejection_reason'))}: </b>${esc(x.reject_reason)}</div>` : ''}
      <div class="m-card__foot"><span class="m-card__sync" title="${k ? esc(new Date(k).toLocaleString()) : ''}">${icon('clock', 'm-ic m-ic--35')}${esc(t('card.sync.last_sync'))}: ${esc(relTime(k))}</span>${x.status === 'approved' ? `<a class="m-xbtn m-xbtn--primary m-ml-auto" href="${appHref('/rebates/forex/detail')}?id=${encodeURIComponent(x.id)}">${icon('candles', 'm-ic m-ic--35')}${esc(t('forex.view_rebates'))}</a>` : ''}${x.email_verification_required ? `<button type="button" class="m-xbtn m-xbtn--primary m-ml-auto" data-verify="${esc(x.id)}">${esc(t('forex.verify.button'))}</button>` : ''}${N ? `<button type="button" class="m-xbtn m-xbtn--danger" data-remove="${esc(x.id)}" ${st.removing === x.id ? 'disabled' : ''}>${icon('x', 'm-ic m-ic--35')}${esc(t('forex.remove'))}</button>` : ''}</div></article>`;
  };
  const row = (e) => {
    const x = statusGroup(e.status), m = forexFields(e), h = e.status === 'pending' || e.status === 'rejected', p = fxSynced(e);
    const acct = `<div class="m-fields" title="${esc(m.map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join('\n'))}">${fields(m, 2)}${m.length > 2 ? `<span class="m-field m-field--more">+${m.length - 2}</span>` : ''}${!m.length ? `<span class="m-mono m-xs m-dim4">${esc(forexRef(e) || '-')}</span>` : ''}</div>`;
    const pend = e.pending?.since ? `<div class="m-r" title="${esc(pendTitle(e))}">${e.pending.amount != null ? `<p class="m-amt ${e.pending.amount > 0 ? 'is-warn' : 'm-dim5'}">$${CZ(e.pending.amount)}</p>` : `<p class="m-amt ${e.pending.lots > 0 ? 'is-warn' : 'm-dim5'}">${CZ(e.pending.lots)} lot</p>`}<p class="m-tiny m-trunc">${e.pending.amount != null ? `${CZ(e.pending.lots)} lot · ` : ''}${CZ(e.pending.orders, 0)} ${esc(t('forex.detail.orders_short'))}${e.pending.volume > 0 ? ` · ${volumeCompact(e.pending.volume)}` : ''}</p></div>` : '<p class="m-r m-xs m-dim6">-</p>';
    const act = `${e.status === 'approved' ? `<a class="m-xbtn m-xbtn--primary" href="${appHref('/rebates/forex/detail')}?id=${encodeURIComponent(e.id)}">${esc(t('forex.view_rebates'))}</a>` : ''}${e.email_verification_required ? `<button type="button" class="m-xbtn m-xbtn--primary" data-verify="${esc(e.id)}">${esc(t('forex.verify.button'))}</button>` : ''}${x === 'rejected' ? rejectActions({ id: e.id, name: e.exchange?.name ?? '', uid: forexRef(e), reason: e.reject_reason, compact: true, reconnect: false }) : ''}${h ? `<button type="button" class="m-xbtn m-xbtn--danger" data-remove="${esc(e.id)}" title="${esc(t('forex.remove'))}" ${st.removing === e.id ? 'disabled' : ''}>${icon('x', 'm-ic m-ic--35')}${x !== 'rejected' ? esc(t('forex.remove')) : ''}</button>` : x !== 'rejected' ? '<span class="m-xs m-dim6">-</span>' : ''}`;
    return `<li class="m-trow${x === 'rejected' ? ' is-rejected' : ''}" style="grid-template-columns:${FX_COLS}"><div class="m-row__id">${exLogo(e.exchange?.logo, e.exchange?.name ?? '', 36)}<div class="m-min0"><p class="m-row__name">${esc(e.exchange?.name)}</p><p class="m-tiny m-trunc">${esc(t('forex.connected_on', { date: dateOn(e.created_at) }))}</p></div></div>${acct}<div>${statusPill(x, t(`status.${x}`))}</div><p class="m-r m-sm m-tab m-g200">${CZ(e.trading_lots)}</p><p class="m-r m-sm m-tab m-g200">${Number(e.trading_volume || 0) > 0 ? volumeCompact(Number(e.trading_volume)) : '<span class="m-dim6" title="HFM/XM không cung cấp volume quy USD">—</span>'}</p><p class="m-r m-amt">$${CZ(forexEarned(e))}</p>${pend}<p class="m-sync">${icon('clock', 'm-ic m-ic--35')}${esc(relTime(p))}</p><div class="m-row__act">${act}</div></li>`;
  };
  function render() {
    const Z = st.rows;
    const ec = { rebate: Z.reduce((a, b) => a + Number(b.rebate_earned || 0), 0), rebatePending: Z.reduce((a, b) => a + (b.pending?.included ? Number(b.pending.amount ?? 0) : 0), 0), volume: Z.reduce((a, b) => a + Number(b.trading_volume || 0), 0), lots: Z.reduce((a, b) => a + Number(b.trading_lots || 0), 0), active: Z.filter((e) => statusGroup(e.status) === 'verified').length, pending: Z.filter((e) => statusGroup(e.status) === 'pending').length };
    const counts = { all: Z.length, verified: ec.active, pending: ec.pending, rejected: Z.filter((e) => statusGroup(e.status) === 'rejected').length };
    const connect = btnPrimary(t('forex.connect'), 'data-connect');
    let html = pageHead({ title: t('forex.title'), desc: t('forex.description'), count: st.loading ? undefined : Z.length, action: connect });
    html += `<div class="m-kpis">${kpi({ icon: 'money', accent: true, label: t('forex.kpi.rebate'), loading: st.loading, value: `$${CZ(ec.rebate)}`, count: ec.rebate, format: 'money', hint: ec.rebatePending > 0.004 ? t('forex.kpi.rebate_hint_pending', { amount: CZ(ec.rebatePending) }) : t('forex.kpi.rebate_hint') })}${kpi({ icon: 'trend', label: t('forex.kpi.volume'), loading: st.loading, value: volumeCompact(ec.volume), count: ec.volume, format: 'vol' })}${kpi({ icon: 'coinsSwap', label: t('forex.kpi.lots'), loading: st.loading, value: CZ(ec.lots), count: ec.lots, format: 'num2', hint: t('forex.kpi.lots_hint') })}${kpi({ icon: 'grid', label: t('forex.kpi.accounts'), loading: st.loading, value: String(ec.active), count: ec.active, format: 'int', hint: t('forex.kpi.accounts_hint', { n: ec.pending }) })}</div>`;
    // links the broker rebates by itself show 0 here: say where the money goes
    const direct = Z.filter((e) => e.broker_check === 'broker_pays');
    if (direct.length) {
      const paid = direct.reduce((sum, e) => sum + Number(e.broker_paid_usd || 0), 0).toFixed(2);
      html += `<div class="m-lockbox" role="status">${icon('info', 'm-ic m-ic--5')}<span><b>${esc(LANG !== 'en' ? 'Exness trả hoàn phí thẳng vào tài khoản giao dịch của bạn.' : 'Exness pays your rebate straight into your trading account.')}</b> ${esc(LANG !== 'en' ? `Khoản này không cộng vào ví trên web. Exness đã trả: ${paid} USD.` : `It is not added to your wallet here. Paid by Exness: ${paid} USD.`)}</span></div>`;
    }
    if (st.loading) html += listSkeleton(st.view === 'grid' ? 'grid' : 'table');
    else if (!Z.length) html += emptyState({ ic: 'candles', title: t('forex.empty_title'), desc: t('forex.empty_description'), action: connect });
    else {
      const q = st.q.trim().toLowerCase();
      const map = new Map(); for (const l of Z) { const nm = l.exchange?.name ?? '-'; const o = map.get(nm) ?? { name: nm, logo: l.exchange?.logo ?? null, count: 0, earned: 0 }; o.count += 1; o.earned += Number(l.rebate_earned || 0); map.set(nm, o); }
      const chipsList = [...map.values()].sort((a, b) => b.earned - a.earned || b.count - a.count);
      const list = sortBy(Z.filter((e) => (st.tab === 'all' || statusGroup(e.status) === st.tab) && (st.ex === 'all' || e.exchange?.name === st.ex) && (!q || (e.exchange?.name ?? '').toLowerCase().includes(q) || forexFields(e).some(([, v]) => String(v).toLowerCase().includes(q)))), st.sort,
        (e, k) => (k === 'earned' ? forexEarned(e) : k === 'pending' ? Number(e.pending?.amount ?? e.pending?.lots ?? 0) : k === 'volume' ? Number(e.trading_volume || 0) : k === 'lots' ? Number(e.trading_lots || 0) : k === 'synced' ? (fxSynced(e) ? new Date(fxSynced(e)).getTime() : 0) : e.exchange?.name ?? ''));
      html += `<div class="m-fade m-stack"><div class="m-tabsbar">${tabs(['all', 'verified', 'pending', 'rejected'].map((k) => [k, k === 'all' ? t('forex.all') : t(`tabs.${k}`), counts[k]]), st.tab, 'status')}<div class="m-tools">${searchBox(st.q, t('search.account'))}${viewToggle(st.view)}</div></div>${exChips(chipsList, st.ex, t('forex.all'), Z.length)}`;
      if (!list.length) html += emptyState({ ic: 'candles', title: t('no_results.title'), desc: t('no_results.description'), action: `<button type="button" class="m-btn m-btn--ghost" data-clearall>${esc(t('no_results.clear'))}</button>` });
      else if (st.view === 'grid') html += `<div class="m-cards">${list.map(card).join('')}</div>`;
      else html += `<div class="m-table"><div class="m-thead" style="grid-template-columns:${FX_COLS}">${sortHead(t('table.broker'), 'name', st.sort)}<span>${esc(t('table.account'))}</span><span>${esc(t('table.status'))}</span><span class="m-r">${sortHead(t('table.lots'), 'lots', st.sort, 'right')}</span><span class="m-r">${sortHead(t('table.volume'), 'volume', st.sort, 'right')}</span><span class="m-r">${sortHead(t('table.earned'), 'earned', st.sort, 'right')}</span><span class="m-r">${sortHead(t('table.pending'), 'pending', st.sort, 'right')}</span>${sortHead(t('table.synced'), 'synced', st.sort)}<span class="m-r">${esc(t('table.actions'))}</span></div><ul class="m-tbody">${list.map(row).join('')}</ul></div><div class="m-lg-hide"><div class="m-cards">${list.map(card).join('')}</div></div>`;
      html += '</div>';
    }
    const focus = document.activeElement?.name === 'q' ? document.activeElement.selectionStart : null;
    body.innerHTML = html; countUp(body);
    if (focus != null) { const i = $('input[name=q]', body); if (i) { i.focus(); i.setSelectionRange(focus, focus); } }
  }
  bindListEvents(body, st, render, '/rebates/connect?type=forex', 'backcom_forex_view');
  bindTips(body); bindReject(body, null);
  body.addEventListener('click', (e) => {
    const rm = e.target.closest('[data-remove]');
    if (rm) {
      const it = st.rows.find((x) => String(x.id) === rm.dataset.remove); if (!it) return;
      const m = modal(`<h2 class="m-dlg__t">${esc(t('forex.remove_title'))}</h2><p class="m-dlg__d">${esc(t('forex.remove_confirm', { exchange: it.exchange?.name ?? '' }))}</p><div class="m-dlg__f"><button type="button" class="m-btn m-btn--ghost" data-close>${esc(t('common:cancel'))}</button><button type="button" class="m-btn m-btn--danger" data-go>${esc(t('forex.remove'))}</button></div>`, { label: t('forex.remove_title') });
      $('[data-go]', m.el).addEventListener('click', async (ev) => {
        ev.currentTarget.disabled = true; m.el.dataset.busy = '1'; st.removing = it.id;
        const r = await api('DELETE', `/user/user-forex-exchanges/${it.id}`);
        if (r.success) { toast(t('forex.removed')); st.rows = st.rows.filter((x) => x.id !== it.id); } else toast(r.message || t('forex.remove_failed'), 'error');
        st.removing = null; delete m.el.dataset.busy; m.close(); render();
      });
      return;
    }
    const vf = e.target.closest('[data-verify]');
    if (vf) { const it = st.rows.find((x) => String(x.id) === vf.dataset.verify); if (it) openFxVerify(it, () => load(true)); }
  });
  render(); load();
}
/** Forex email verification dialog (63310): 6-digit code, auto-submit, resend countdown 60 s (APP-89). */
export function openFxVerify(item, onDone, labels) {
  const L = labels || { title: item.exchange?.name, desc: t('forex.verify.title'), hint: t('forex.verify.hint'), placeholder: t('forex.verify.placeholder'), submit: t('forex.verify.submit'), resend: t('forex.verify.resend'), resendIn: (s) => t('forex.verify.resend_in', { s }), sent: t('forex.verify.sent'), success: t('forex.verify.success') };
  const m = modal(`<h2 class="m-dlg__t">${esc(L.title)}</h2><p class="m-dlg__d">${esc(L.desc)}</p>${codeForm(item.connection_data?.email, L)}`, { label: L.desc });
  bindCodeForm(m.el, item.id, L, () => { toast(L.success); m.close(); onDone && onDone(); });
}
export const codeForm = (email, L) => `<form class="m-codeform" novalidate><p class="m-codeform__hint">${esc(L.hint)}${email ? ` <b>${esc(email)}</b>` : ''}</p><div class="m-codeform__otp">${otpInput({ id: `m-code-${Math.random().toString(36).slice(2, 7)}`, label: L.placeholder })}</div><p class="m-ferr" role="alert" hidden></p><p class="m-fok" role="status" hidden></p><div class="m-codeform__f"><button type="button" class="m-linkbtn" data-resend disabled></button><button type="submit" class="m-btn" disabled>${esc(L.submit)}</button></div></form>`;
export function bindCodeForm(root, id, L, onOk) {
  const f = $('.m-codeform', root), err = $('.m-ferr', f), ok = $('.m-fok', f), sub = $('button[type=submit]', f), rs = $('[data-resend]', f);
  let busy = false, left = 60, timer;
  const tick = () => { rs.disabled = left > 0 || busy; rs.textContent = left > 0 ? L.resendIn(left) : L.resend; if (left > 0) timer = setTimeout(() => { left -= 1; tick(); }, 1000); };
  const otp = bindOtp($('.m-otp', f), { onChange: (v) => { sub.disabled = v.length !== 6 || busy; if (v) { err.hidden = true; otp.setStatus('idle'); } }, onComplete: (v) => submit(v) });
  const submit = async (v = otp.value) => {
    if (v.length !== 6 || busy) return; busy = true; sub.disabled = true; err.hidden = true; ok.hidden = true;
    const r = await post(`/user/user-forex-exchanges/${id}/verify-email`, { code: v }); busy = false; sub.disabled = otp.value.length !== 6;
    if (r.success) { otp.setStatus('success'); onOk(r); } else {
      const vi = LANG !== 'en';
      const why = { invalid_code: vi ? 'Mã không đúng. Kiểm tra lại email mới nhất.' : 'Wrong code. Check the latest e-mail.', code_expired: vi ? 'Mã đã hết hạn, hãy gửi lại mã.' : 'The code expired. Send a new one.', too_many_attempts: vi ? 'Nhập sai quá nhiều lần, hãy gửi lại mã.' : 'Too many attempts. Send a new code.' };
      const msg = why[r.message] || why[Object.values(r.errors || {}).flat()[0]] || r.message || '';
      otp.setStatus('error'); err.textContent = msg; err.hidden = !msg;
    }
  };
  f.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  rs.addEventListener('click', async () => { if (left > 0 || busy) return; busy = true; const r = await post(`/user/user-forex-exchanges/${id}/resend-email`, {}); busy = false; if (r.success) { ok.textContent = L.sent; ok.hidden = false; left = 60; } else { err.textContent = r.message || ''; err.hidden = !r.message; } clearTimeout(timer); tick(); });
  tick();
}

/* ================================================================== detail pages (APP-11, APP-87, APP-14, APP-90) */
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
function chartControls(st, metric = true) {
  const seg = (items, cur, attr, hot) => `<div class="m-seg">${items.map(([k, l]) => `<button type="button" data-${attr}="${k}" class="${cur === k ? (hot ? 'is-hot' : 'is-on') : ''}">${esc(l)}</button>`).join('')}</div>`;
  return `<div class="m-segs">${metric ? seg([['rebate', t('crypto.detail.metric_rebate')], ['volume', t('crypto.detail.metric_volume')]], st.metric, 'metric') : ''}${seg([['day', t('forex.detail.view_day')], ['month', t('forex.detail.view_month')]], st.view, 'cview')}${st.view === 'day' ? seg([30, 90, 365].map((n) => [String(n), t('forex.detail.days', { n })]), String(st.days), 'days', true) : ''}</div>`;
}
function dayBars(map, days, val, extra) {
  const r = now(), list = [];
  for (let e = days - 1; e >= 0; e--) { const k = iso(r - 864e5 * e), o = map.get(k), d = new Date(`${k}T00:00:00Z`); list.push({ key: k, label: d.toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit', timeZone: 'UTC' }), full: d.toLocaleDateString(LOCALE, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }), value: val(o), ...extra(o) }); }
  let prev = 0; for (let e = 2 * days - 1; e >= days; e--) prev += val(map.get(iso(r - 864e5 * e)));
  const cur = list.reduce((a, b) => a + b.value, 0);
  return { list, delta: prev > 0 ? ((cur - prev) / prev) * 100 : null };
}
const monthBar = (key, rest) => { const a = new Date(`${key}-01T00:00:00Z`); return { key, label: a.toLocaleDateString(LOCALE, { month: '2-digit', year: '2-digit', timeZone: 'UTC' }), full: a.toLocaleDateString(LOCALE, { month: 'long', year: 'numeric', timeZone: 'UTC' }), ...rest }; };
const deltaOf = (a) => { const l = a.length; return l >= 2 && a[l - 2].value > 0 ? ((a[l - 1].value - a[l - 2].value) / a[l - 2].value) * 100 : null; };
const qDate = (e, opt = {}) => (e ? new Date(e.length === 10 ? `${e}T00:00:00Z` : e).toLocaleDateString(LOCALE, { timeZone: 'UTC', ...opt }) : '—');
const money2 = (e) => `$${CZ(e, 2)}`;
function detailHead({ back, logo, name, title, meta, right = '' }) {
  return `<header class="m-dhead"><div class="m-dhead__l"><a href="${back}" class="m-back" aria-label="${esc(t('common:back', 'Back'))}">${icon('left', 'm-ic m-ic--4')}</a>${name ? exLogo(logo, name, 40) : '<span class="m-sk" style="width:40px;height:40px;border-radius:10px"></span>'}<div class="m-min0"><h1 class="m-dh1">${esc(name || '…')} · ${esc(title)}</h1><p class="m-dmeta">${meta}</p></div></div>${right}</header>`;
}
async function cryptoDetail() {
  const id = routeId(); const body = $('[data-m-body]', ROOT);
  const st = { T: undefined, metric: 'rebate', view: 'day', days: 90 };
  const render = () => {
    const T = st.T, A = T?.connection, B = A ? statusGroup(A.status) : 'pending';
    document.title = `${A?.exchange?.name ?? 'Crypto'} — ${t('crypto.detail.title')} | BackComTrader`;
    let h = detailHead({ back: appHref('/rebates/crypto'), logo: A?.exchange?.logo, name: A?.exchange?.name, title: t('crypto.detail.title'), meta: `${A ? `<span class="m-mono m-g300">UID ${esc(A.uid)}</span>${statusPill(B, t(`status.${B}`))}` : ''}${T?.connected_at ? `<span class="m-xs m-dim5">${esc(t('crypto.detail.connected_at', { date: qDate(T.connected_at) }))}</span>` : ''}`, right: T?.synced_at ? `<p class="m-xs m-dim5">${esc(t('forex.detail.synced_at', { at: new Date(T.synced_at).toLocaleString(LOCALE) }))}</p>` : '' });
    if (T === undefined) h += `<div class="m-kpis3 m-mt6">${Array.from({ length: 6 }, () => '<div class="m-sk" style="height:96px;border-radius:12px"></div>').join('')}</div>`;
    else if (T === null) h += `<p class="m-notfound">${esc(t('forex.detail.not_found'))}</p>`;
    else {
      const O = T.totals, Pd = T.pending;
      const E = new Map(); const add = (k, o) => { const i = E.get(k) ?? { volume: 0, rebate: 0, fee: 0 }; i.volume += o.volume ?? 0; i.rebate += o.rebate ?? 0; i.fee += o.fee ?? 0; E.set(k, i); };
      for (const a of T.daily) add(a.date, { volume: a.volume, fee: a.fee ?? 0, rebate: T.rebate_daily ? a.rebate ?? 0 : 0 });
      if (!T.rebate_daily) for (const e of T.periods) add(e.from, { rebate: e.total, ...(T.daily.length ? {} : { volume: e.volume, fee: e.fee }) });
      const val = (o) => (st.metric === 'rebate' ? o?.rebate ?? 0 : o?.volume ?? 0);
      let V;
      if (st.view === 'month') { const mm = new Map(); for (const [k, l] of E) { const n = k.slice(0, 7); const r = mm.get(n) ?? { volume: 0, rebate: 0, fee: 0 }; r.volume += l.volume; r.rebate += l.rebate; r.fee += l.fee; mm.set(n, r); } const a = [...mm.keys()].sort().slice(-12).map((k) => monthBar(k, { value: val(mm.get(k)), ...mm.get(k) })); V = { list: a, delta: deltaOf(a) }; }
      else V = dayBars(E, st.days, val, (o) => ({ volume: o?.volume ?? 0, rebate: o?.rebate ?? 0, fee: o?.fee ?? 0 }));
      const z = st.metric === 'rebate' ? money2 : (e) => `$${volumeShort(e)}`;
      h += `<div class="m-dbody"><div class="m-kpis3">${kpi({ icon: 'money', accent: true, label: t('crypto.detail.total'), value: money2(O.earned), count: O.earned, format: 'money', hint: t('crypto.detail.total_hint', { ex: money2(O.exchange), bc: money2(O.backcom) }) })}${kpi({ icon: 'calendar', label: t('forex.detail.this_month'), value: money2(O.this_month), count: O.this_month, format: 'money' })}${kpi({ icon: 'calendar', label: t('forex.detail.last_month'), value: money2(O.last_month), count: O.last_month, format: 'money' })}${kpi({ icon: 'clock', label: t('forex.detail.this_week'), value: money2(O.this_week), count: O.this_week, format: 'money' })}${kpi({ icon: 'trend', label: t('table.volume'), value: `$${volumeShort(O.volume)}`, hint: t('crypto.volume_settled_short', { amount: volumeShort(O.settled_volume) }) })}${kpi({ icon: 'clock', label: t('table.pending'), value: Pd ? (Pd.auto_paid ? t('crypto.auto_paid') : Pd.rebate != null ? `≈ ${money2(Pd.rebate)}` : `$${volumeShort(Pd.volume)}`) : '—', hint: Pd ? (Pd.auto_paid ? t('crypto.auto_paid_hint', { date: qDate(Pd.since) }) : t('crypto.pending_since', { date: qDate(Pd.since) })) : t('crypto.pending_none') })}</div>`;
      let chart = null;
      if (E.size) {
        chart = barChart({ bars: V.list, delta: V.delta, format: z, formatAxis: (e) => (st.metric === 'rebate' ? `$${CZ(e, e >= 100 ? 0 : 2)}` : `$${volumeShort(e)}`), caption: `${st.metric === 'rebate' ? t('crypto.detail.metric_rebate') : t('crypto.detail.metric_volume')} · ${st.view === 'month' ? t('forex.detail.months_sum', { n: V.list.length }) : t('forex.detail.range_sum', { n: st.days })}`, labels: { chart: t('forex.detail.chart'), peak: t('forex.detail.peak'), cumulative: t('forex.detail.cumulative'), legendBar: st.metric === 'rebate' ? t('forex.detail.legend_bar') : t('crypto.detail.legend_volume'), vsPrev: t('forex.detail.vs_prev') },
          summary: st.metric === 'rebate' ? `<span>${esc(t('table.volume'))} $${volumeShort(V.list.reduce((a, b) => a + b.volume, 0))}</span>` : T.rebate_daily ? `<span>${esc(t('crypto.detail.metric_rebate'))} ${money2(V.list.reduce((a, b) => a + b.rebate, 0))}</span>` : '',
          tooltipRows: (e) => (st.metric === 'rebate' ? `<p><span>${esc(t('table.volume'))}</span>$${volumeShort(e.volume)}</p>` : `${T.rebate_daily ? `<p><span>${esc(t('crypto.detail.metric_rebate'))}</span>${money2(e.rebate)}</p>` : ''}${e.fee > 0 ? `<p><span>${esc(t('crypto.detail.col_fee'))}</span>${money2(e.fee)}</p>` : ''}`), controls: chartControls(st) });
      }
      h += `<section class="m-chartcard"><div class="m-glow m-glow--a" aria-hidden="true"></div><div class="m-glow m-glow--b" aria-hidden="true"></div><div class="m-rel">${chart ? chart.html : `<p class="m-nodata">${esc(t('crypto.detail.no_data'))}</p>`}</div></section>`;
      h += `<section class="m-tcard"><div class="m-tcard__h"><h2>${icon('grid', 'm-ic m-ic--4 is-accent')}${esc(t('crypto.detail.periods', { n: T.periods.length }))}</h2></div><div class="m-xscroll"><table class="m-dtable"><thead><tr>${['period', 'volume', 'fee', 'exchange', 'backcom', 'total'].map((k) => `<th class="${k === 'period' ? '' : 'm-r'}">${esc(t(`crypto.detail.col_${k}`))}</th>`).join('')}</tr></thead><tbody>${T.periods.map((e) => `<tr><td class="m-g100">${esc(qDate(e.from, { day: '2-digit', month: '2-digit' }))} – ${esc(qDate(e.to))}</td><td class="m-r m-g200">$${volumeShort(e.volume)}</td><td class="m-r m-dim4">${money2(e.fee)}</td><td class="m-r m-g200">${money2(e.exchange)}</td><td class="m-r m-g200">${money2(e.backcom)}</td><td class="m-r m-b is-accent">${money2(e.total)}</td></tr>`).join('')}${!T.periods.length ? `<tr><td colspan="6" class="m-tdempty">${esc(t('crypto.detail.no_periods'))}</td></tr>` : ''}</tbody></table></div></section>`;
      h += `<p class="m-note">${icon('info', 'm-ic m-ic--4 m-shrink0')}${esc(T.rebate_daily ? t('crypto.detail.note_daily', { from: qDate(T.history_from) }) : T.daily.length ? t('crypto.detail.note_weekly', { from: qDate(T.history_from) }) : t('crypto.detail.note_import'))}</p></div>`;
      body.innerHTML = h; countUp(body); chart && chart.bind(body); return;
    }
    body.innerHTML = h;
  };
  body.addEventListener('click', (e) => { const b = e.target.closest('[data-metric],[data-cview],[data-days]'); if (!b) return; if (b.dataset.metric) st.metric = b.dataset.metric; if (b.dataset.cview) st.view = b.dataset.cview; if (b.dataset.days) st.days = Number(b.dataset.days); render(); });
  render();
  if (!/^\d+$/.test(id)) { st.T = null; render(); return; }
  const r = await get(`/user/user-exchanges/${id}/history`); markDemo(r);
  st.T = r.success ? r.data ?? null : null; if (st.T && !st.T.rebate_daily && st.T.daily.length) st.metric = 'volume'; render();
}
async function forexDetail() {
  const id = routeId(); const body = $('[data-m-body]', ROOT);
  const st = { ee: undefined, er: null, es: '', view: 'day', days: 90, editing: false, syncing: false };
  let poll;
  const loadReb = async () => { const r = await get(`/user/user-forex-exchanges/${id}/rebates`); if (r.success === false) { st.es = r.message || t('forex.detail.error'); render(); return; } st.er = r.data; st.es = ''; clearTimeout(poll); if (st.er?.manual && !st.loadedOnce) st.view = 'month'; st.loadedOnce = true; if (st.er?.syncing) poll = setTimeout(loadReb, 2e4); render(); };
  const D = money2;
  const render = () => {
    const ee = st.ee, er = st.er, ef = ee ? statusGroup(ee.status) : 'pending', nm = ee?.exchange?.name ?? '';
    document.title = `${nm || 'Forex'} — ${t('forex.detail.title')} | BackComTrader`;
    const cd = ee?.connection_data ?? {}; const wid = cd.wallet_id ?? cd.client_id;
    const meta = `${wid ? `<span class="m-mono m-trunc">${cd.wallet_id ? 'Wallet' : 'Client ID'} ${esc(String(wid))}</span>` : cd.email ? `<span class="m-trunc">${esc(cd.email)}</span>` : ''}${er?.client_uid ? `<span class="m-mono m-g300">UID ${esc(er.client_uid)}</span>` : ''}${ee?.account_email && !st.editing ? `<span class="m-accmail"><span class="m-dim5">${esc(t('forex.detail.acc_email_label', { exchange: nm }))}:</span> <span class="m-g300 m-trunc">${esc(ee.account_email)}</span> <button type="button" class="m-inl" data-edit>${esc(t('forex.detail.acc_email_edit'))}</button></span>` : ''}${ee ? statusPill(ef, t(`status.${ef}`)) : ''}`;
    let h = detailHead({ back: appHref('/rebates/forex'), logo: ee?.exchange?.logo, name: ee ? nm : '', title: t('forex.detail.title'), meta, right: er?.synced_at ? `<div class="m-dsync"><span>${esc(t('forex.detail.synced_at', { at: new Date(er.synced_at).toLocaleString(LOCALE) }))}</span>${er.manual ? '' : `<button type="button" class="m-xbtn m-xbtn--ghost" data-resync ${st.syncing ? 'disabled' : ''}>${icon('refresh', `m-ic m-ic--35${st.syncing ? ' m-spin' : ''}`)}${esc(t('forex.detail.resync'))}</button>`}</div>` : '' });
    if (ee && (ee.needs_account_email || st.editing)) h += `<form class="m-accform" novalidate data-accform><h2>${esc(t('forex.detail.acc_email_title', { exchange: nm }))}</h2><p>${esc(t('forex.detail.acc_email_text', { exchange: nm }))}</p><label for="acc-email">${esc(t('forex.detail.acc_email_label', { exchange: nm }))}</label><div class="m-accform__row"><input id="acc-email" type="email" inputmode="email" autocomplete="email" maxlength="190" class="m-input m-input--lg" value="${esc((st.editing ? ee.account_email : null) || ROOT.dataset.userEmail || '')}"><div class="m-accform__btns"><button type="submit" class="m-btn m-btn--lg">${esc(t('forex.detail.acc_email_save'))}</button>${st.editing ? `<button type="button" class="m-btn m-btn--ghost m-btn--lg" data-canceledit>${esc(t('forex.detail.acc_email_cancel'))}</button>` : ''}</div></div><p class="m-ferr" id="acc-email-err" role="alert" hidden></p></form>`;
    if (ee === undefined) h += `<div class="m-kpis3 m-mt6">${Array.from({ length: 6 }, () => '<div class="m-sk" style="height:96px;border-radius:12px"></div>').join('')}</div>`;
    else if (ee === null) h += `<p class="m-notfound">${esc(t('forex.detail.not_found'))}</p>`;
    else if (ee.status !== 'approved') h += `<div class="m-infobox"><p>${esc(ee.email_verification_required ? t('forex.detail.need_code') : t('forex.detail.pending'))}</p><a href="${appHref('/rebates/connect?type=forex')}" class="m-inl">${esc(t('forex.detail.go_connect'))}</a></div>`;
    else if (st.es) h += `<p class="m-errbox">${esc(st.es)}</p>`;
    else if (er && !er.supported) h += `<div class="m-infobox"><p>${esc(t('forex.detail.unsupported'))}</p></div>`;
    else if (er && er.syncing) h += `<div class="m-syncbox">${icon('refresh', 'm-ic m-ic--5 m-spin is-accent')}<div><p class="m-b">${esc(t('forex.detail.syncing_title'))}</p><p>${esc(t('forex.detail.syncing_text', { exchange: nm, months: /^xm/i.test(nm) ? 12 : 24 }))}</p></div></div>`;
    else if (er) {
      const eb = er.totals;
      const cards = [{ icon: 'money', label: er.estimate ? t('forex.detail.total_est') : t('forex.detail.total'), value: D(eb.total), accent: true, count: eb.total }, { icon: 'calendar', label: t('forex.detail.this_month'), value: D(eb.this_month), count: eb.this_month }, { icon: 'calendar', label: t('forex.detail.last_month'), value: D(eb.last_month), count: eb.last_month }, { icon: 'clock', label: t('forex.detail.this_week'), value: D(eb.this_week), count: eb.this_week }, { icon: 'coinsSwap', label: t('forex.detail.lots'), value: CZ(eb.lots, 2) }, { icon: 'candles', label: t('forex.detail.orders'), value: CZ(eb.orders, 0) }].filter((c) => !(c.icon === 'candles' && eb.orders == null));
      const noOrders = eb.orders == null;
      let V;
      if (st.view === 'month') { const a = (er.monthly ?? []).map((e) => monthBar(e.month, { value: e.reward, lots: e.lots, orders: e.orders })); V = { list: a, delta: deltaOf(a) }; }
      else { const n = new Map((er.daily ?? []).map((e) => [e.date, e])); V = dayBars(n, st.days, (o) => o?.reward ?? 0, (o) => ({ lots: o?.lots ?? 0, orders: o?.orders ?? 0 })); }
      const has = V.list.some((e) => e.value > 0 || e.lots > 0);
      const chart = has ? barChart({ bars: V.list, delta: V.delta, format: D, formatAxis: (e) => `$${CZ(e, e >= 100 ? 0 : 2)}`, labels: { chart: t('forex.detail.chart'), peak: t('forex.detail.peak'), cumulative: t('forex.detail.cumulative'), legendBar: t('forex.detail.legend_bar'), vsPrev: t('forex.detail.vs_prev') }, summary: `<span>${CZ(V.list.reduce((a, b) => a + b.lots, 0), 2)} lot</span>${noOrders ? '' : `<span class="m-dim6">•</span><span>${CZ(V.list.reduce((a, b) => a + b.orders, 0), 0)} ${esc(t('forex.detail.orders_short'))}</span>`}`, tooltipRows: (e) => `<p><span>Lot</span>${CZ(e.lots, 2)}</p>${noOrders ? '' : `<p><span>${esc(t('forex.detail.col_orders'))}</span>${CZ(e.orders, 0)}</p>`}`, caption: `${t('forex.detail.chart')} · ${st.view === 'month' ? t('forex.detail.months_sum', { n: V.list.length }) : t('forex.detail.range_sum', { n: st.days })}`, controls: chartControls(st, false) }) : null;
      h += `<div class="m-dbody"><div class="m-kpis3">${cards.map((c) => kpi({ ...c, format: c.count != null ? 'money' : undefined })).join('')}</div><section class="m-chartcard"><div class="m-glow m-glow--a" aria-hidden="true"></div><div class="m-glow m-glow--b" aria-hidden="true"></div><div class="m-rel">${chart ? chart.html : `${chartControls(st, false)}<p class="m-nodata">${esc(t('forex.detail.no_daily'))}</p>`}</div></section>`;
      const accts = er.accounts ?? [];
      h += `<section class="m-tcard"><div class="m-tcard__h"><h2>${icon('grid', 'm-ic m-ic--4 is-accent')}${esc(t('forex.detail.accounts', { n: accts.length }))}</h2></div>${accts.length ? `<div class="m-xscroll"><table class="m-dtable"><thead><tr>${['account', 'type', 'lots', 'orders', 'this_month', 'last_month', 'total', 'last_trade'].filter((k) => !(noOrders && k === 'orders') && !(k === 'last_trade' && accts.every((a) => !a.last_trade)) && !(k === 'type' && accts.every((a) => !a.type))).map((k) => `<th class="${['account', 'type'].includes(k) ? '' : 'm-r'}">${esc(t(`forex.detail.col_${k}`))}</th>`).join('')}</tr></thead><tbody>${accts.map((a) => `<tr><td class="m-mono m-g100">${esc(a.account)}</td>${accts.every((x) => !x.type) ? '' : `<td class="m-g300">${esc(a.type ?? '')}</td>`}<td class="m-r m-g200">${CZ(a.lots, 2)}</td>${noOrders ? '' : `<td class="m-r m-g200">${CZ(a.orders, 0)}</td>`}<td class="m-r m-g200">${D(a.this_month ?? 0)}</td><td class="m-r m-g200">${D(a.last_month ?? 0)}</td><td class="m-r m-b is-accent">${D(a.total ?? 0)}</td>${accts.every((x) => !x.last_trade) ? '' : `<td class="m-r m-dim4">${esc(qDate(a.last_trade))}</td>`}</tr>`).join('')}</tbody></table></div>` : `<p class="m-tdempty">${esc(t('forex.detail.no_accounts'))}</p>`}</section>`;
      h += `<p class="m-note">${icon('info', 'm-ic m-ic--4 m-shrink0')}${esc(er.estimate ? t('forex.detail.note_est', { from: qDate(er.history_from) }) : /vantage/i.test(nm) ? t('forex.detail.note_vantage', { from: qDate(er.history_from) }) : t('forex.detail.note', { from: qDate(er.history_from) }))}</p></div>`;
      body.innerHTML = h; countUp(body); chart && chart.bind(body); return;
    }
    body.innerHTML = h;
  };
  body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-cview],[data-days]'); if (b) { if (b.dataset.cview) st.view = b.dataset.cview; if (b.dataset.days) st.days = Number(b.dataset.days); render(); return; }
    if (e.target.closest('[data-edit]')) { st.editing = true; render(); return; }
    if (e.target.closest('[data-canceledit]')) { st.editing = false; render(); return; }
    if (e.target.closest('[data-resync]')) { st.syncing = true; render(); const r = await post(`/user/user-forex-exchanges/${id}/rebates`, {}); toast(r.success ? (r.data?.queued ? t('forex.detail.sync_started') : t('forex.detail.sync_recent')) : t('forex.detail.error'), r.success ? 'success' : 'error'); st.syncing = false; render(); }
  });
  body.addEventListener('submit', async (e) => {
    const f = e.target.closest('[data-accform]'); if (!f) return; e.preventDefault();
    const inp = $('#acc-email', f), err = $('#acc-email-err', f), v = inp.value.trim().toLowerCase();
    const show = (m) => { err.textContent = m; err.hidden = false; inp.setAttribute('aria-invalid', 'true'); };
    if (!v) return show(t('forex.detail.acc_email_required'));
    if (!/^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(v)) return show(t('forex.detail.acc_email_invalid'));
    const r = await api('PUT', `/user/user-forex-exchanges/${id}/email`, { body: { email: v } });
    if (r.success === false) { const c = String(r.errors?.email?.[0] ?? r.message ?? ''); return show(c === 'fx_email_required' ? t('forex.detail.acc_email_required') : c === 'fx_email_invalid' ? t('forex.detail.acc_email_invalid') : /^[a-z0-9_.]+$/.test(c) ? t('forex.detail.acc_email_failed') : c || t('forex.detail.acc_email_failed')); }
    st.ee = r.data && r.data.id ? r.data : { ...st.ee, account_email: v, needs_account_email: false }; st.editing = false; toast(t('forex.detail.acc_email_saved', { exchange: st.ee.exchange?.name ?? '' })); render();
  });
  render();
  if (!/^\d+$/.test(id)) { st.ee = null; render(); return; }
  const r = await get(`/user/user-forex-exchanges/${id}`); markDemo(r);
  st.ee = r.success && r.data ? r.data : null; render();
  if (st.ee?.status === 'approved') loadReb();
}

/* ------------------------------------------------------------------ boot */
const PAGES = { crypto: cryptoPage, forex: forexPage, 'crypto-detail': cryptoDetail, 'forex-detail': forexDetail };
if (PAGES[PAGE]) whenReady().then(() => PAGES[PAGE]());
