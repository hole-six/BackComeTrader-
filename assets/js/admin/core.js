/* BackComTrader admin: DOM helpers, language, formatters (money in integer cents), storage. OWNER: admin-ui.
 *   import { $, $$, esc, L, lang, fmt, cents, adminHref, ls, debounce } from '/assets/js/admin/core.js';
 * L(vi, en): the VI string is the source admin's exact text (often already English); EN pages use the second string.
 * Money: every amount is handled as INTEGER CENTS. cents(row, 'amount') reads row.amount_cents when present (our
 * backend, docs/DECISIONS.md "double-entry money with integer cents"), else converts a decimal row.amount (source API
 * shape) with Math.round(x * 100). fmt.money(cents) prints "1,234.56"; fmt.usdt(cents) adds " USDT". */
export const D = document;
export const W = window;
export const $ = (s, r = D) => r.querySelector(s);
export const $$ = (s, r = D) => Array.from(r.querySelectorAll(s));
export const esc = (s) => (s === null || s === undefined ? '' : String(s)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const readJson = (id) => { try { return JSON.parse(D.getElementById(id).textContent); } catch (e) { return null; } };
export const boot = readJson('ad-boot') || { lang: ({ 'zh-tw': 'tw', fil: 'tl' })[(D.documentElement.lang || 'vi').toLowerCase()] || (D.documentElement.lang || 'vi').slice(0, 2) };
// uiLang = the real admin language (any code of src/config/langs.mjs: vi, en, ko, fr, ...). `lang` stays 'vi' | 'en' for the
// many inline checks of the screens (every other language reads English there, then L() translates).
export const uiLang = /^[a-z]{2}$/.test(String(boot.lang)) ? boot.lang : 'vi';
export const lang = uiLang === 'vi' ? 'vi' : 'en';
export const RTL = boot.dir ? boot.dir === 'rtl' : ['ar', 'ur', 'fa', 'he'].includes(uiLang); // boot.dir comes from the registry (src/config/langs.mjs)
/** Every site language as [code, native name] (the page shell sends the registry as boot.langs); vi + en when absent. */
export const LANG_OPTIONS = Array.isArray(boot.langs) && boot.langs.length ? boot.langs.map((l) => [l.c, l.n]) : [['vi', 'Tiếng Việt'], ['en', 'English']];
export const langName = (code) => (LANG_OPTIONS.find(([c]) => c === code) || [code, String(code || '').toUpperCase()])[1];

// Catalogue of a new language: /assets/i18n/<code>/admin-ui.json (build copy of src/data/<code>/admin-ui.json), a flat map
// { "English source text": "translation" }. A source text with {0} {1} placeholders stands for a template string the screens
// build with ${...}; it is matched against the finished text. Anything not found keeps its English text.
let CAT = {};
const PATS = [];
if (uiLang !== 'vi' && uiLang !== 'en') {
  try {
    const r = await fetch(`/assets/i18n/${uiLang}/admin-ui.json?v=${encodeURIComponent(boot.v || '')}`, { credentials: 'same-origin' });
    const j = r.ok ? await r.json() : {};
    if (j && typeof j === 'object') CAT = j;
  } catch (e) { CAT = {}; }
  for (const [k, v] of Object.entries(CAT)) {
    if (typeof v !== 'string' || !v || !/\{\d+\}/.test(k)) continue;
    if (k.replace(/\{\d+\}/g, '').replace(/[\s.,:;·()\-–—|/]/g, '').length < 2) continue; // would match every string
    const re = new RegExp('^' + k.split(/\{\d+\}/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([\\s\\S]+?)') + '$');
    PATS.push({ re, tr: v });
  }
}
const MEMO = new Map();
/** English source text -> text of the admin language (identity for vi / en and for anything not translated). */
export const tr = (en) => {
  if (typeof en !== 'string' || (uiLang === 'vi' || uiLang === 'en')) return en;
  const hit = CAT[en];
  if (typeof hit === 'string' && hit) return hit;
  if (!PATS.length || en.length > 600) return en;
  if (MEMO.has(en)) return MEMO.get(en);
  let out = en;
  for (const p of PATS) { const m = p.re.exec(en); if (m) { out = p.tr.replace(/\{(\d+)\}/g, (x, i) => (m[+i + 1] === undefined ? x : m[+i + 1])); break; } }
  MEMO.set(en, out);
  return out;
};
/** L(vi, en): the VI string is the source admin's exact text (often already English); every other language is looked up by its EN text. */
export const L = (vi, en) => (uiLang === 'vi' ? vi : uiLang === 'en' ? (en !== undefined ? en : vi) : tr(en !== undefined ? en : vi));
/** Admin URL for the current language: VI /admin/... , EN /en/admin/... */
export const adminHref = (p = '/admin') => (uiLang === 'vi' ? '' : '/' + uiLang) + (p.startsWith('/admin') ? p : '/admin' + (p.startsWith('/') ? p : '/' + p));
/** Current admin path in VI form (no /en prefix). */
export const adminPath = (pathname = location.pathname) => (pathname.replace(/^\/[a-z]{2}(?=\/admin)/, '').replace(/\/index\.html$/, '').replace(/\/+$/, '') || '/admin');
export const appHref = (p) => (uiLang === 'en' ? '/app' : '/' + uiLang + '/app') + p;

export const ls = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  json(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  setJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
export const ss = {
  get(k, d = null) { try { const v = sessionStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} },
  del(k) { try { sessionStorage.removeItem(k); } catch (e) {} },
};
export function debounce(fn, ms = 400) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const uid = (p = 'ad') => p + Math.random().toString(36).slice(2, 9);

// --------------------------------------------------------------------------------------------- money (integer cents)
const toNum = (x) => { const n = typeof x === 'number' ? x : parseFloat(String(x ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
/** Decimal (number|string) -> integer cents. */
export const toCents = (x) => Math.round(toNum(x) * 100);
/** Read an amount from a row as integer cents: row[key + '_cents'] wins, else the decimal row[key]. */
export function cents(row, key = 'amount') {
  if (!row) return 0;
  const c = row[key + '_cents'];
  if (Number.isInteger(c)) return c;
  if (typeof c === 'string' && /^-?\d+$/.test(c)) return parseInt(c, 10);
  return toCents(row[key]);
}
/** Parse a user-typed amount ("1,234.5", "-20") to integer cents, or NaN when invalid. */
export function parseMoney(s) {
  const v = String(s ?? '').trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(v)) return NaN;
  const neg = v.startsWith('-');
  const [i, f = ''] = v.replace('-', '').split('.');
  const c = parseInt(i, 10) * 100 + parseInt((f + '00').slice(0, 2), 10);
  return neg ? -c : c;
}
/** Integer cents -> "1,234.56" (exact, no float drift). */
export function money(c, { sign = false, dp = 2 } = {}) {
  const n = Math.round(toNum(c));
  const neg = n < 0;
  const abs = Math.abs(n);
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const frac = String(abs % 100).padStart(2, '0');
  const s = dp === 0 ? whole : whole + '.' + frac;
  return (neg ? '-' : sign && n > 0 ? '+' : '') + s;
}
export const usdt = (c, o) => money(c, o) + ' USDT';
export const usd = (c, o) => '$' + money(c, o);
/** Compact money for tiles: cents -> "$12.4K" */
export function moneyShort(c) {
  const n = toNum(c) / 100; const a = Math.abs(n);
  const f = (v, s) => (Math.round(v * 10) / 10).toLocaleString('en-US') + s;
  if (a >= 1e9) return '$' + f(n / 1e9, 'B'); if (a >= 1e6) return '$' + f(n / 1e6, 'M'); if (a >= 1e4) return '$' + f(n / 1e3, 'K');
  return '$' + money(c);
}

// --------------------------------------------------------------------------------------------- numbers / dates (VN time)
const NF = new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US');
export const num = (x, dp) => (dp === undefined ? NF.format(toNum(x)) : toNum(x).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }));
export const pct = (x, dp = 1) => (toNum(x) * 100).toFixed(dp) + '%';
export function compact(x) {
  const n = toNum(x); const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(1) + 'B'; if (a >= 1e6) return (n / 1e6).toFixed(1) + 'M'; if (a >= 1e4) return (n / 1e3).toFixed(1) + 'K';
  return NF.format(Math.round(n * 100) / 100);
}
const TZ = 'Asia/Ho_Chi_Minh';
const loc = lang === 'vi' ? 'vi-VN' : 'en-GB';
const dOk = (d) => { if (!d) return null; const x = d instanceof Date ? d : new Date(d); return Number.isNaN(x.getTime()) ? null : x; };
export const date = (d) => { const x = dOk(d); return x ? x.toLocaleDateString(loc, { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'; };
export const dateTime = (d) => { const x = dOk(d); return x ? x.toLocaleString(loc, { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '—'; };
export const time = (d) => { const x = dOk(d); return x ? x.toLocaleTimeString(loc, { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }) : '—'; };
export function rel(d, now = Date.now()) {
  const x = dOk(d); if (!x) return L('chưa từng', 'never');
  const s = Math.round((now - x.getTime()) / 1000); const fut = s < 0; const a = Math.abs(s);
  const m = Math.round(a / 60), h = Math.round(a / 3600), dd = Math.round(a / 86400), mo = Math.round(a / 2592000);
  let v;
  if (a < 45) return L('vừa xong', 'just now');
  if (m < 60) v = L(`${m} phút`, `${m} min`); else if (h < 24) v = L(`${h} giờ`, `${h} h`); else if (dd < 31) v = L(`${dd} ngày`, `${dd} d`); else v = L(`${mo} tháng`, `${mo} mo`);
  return fut ? L(`còn ${v}`, `in ${v}`) : L(`${v} trước`, `${v} ago`);
}
export const isoDay = (d) => { const x = dOk(d) || new Date(); return new Date(x.getTime() + 7 * 3600e3).toISOString().slice(0, 10); };
export const shortAddr = (a, h = 6, t = 4) => { const s = String(a || ''); return s.length > h + t + 3 ? s.slice(0, h) + '…' + s.slice(-t) : s; };
export const initial = (u) => String((u && (u.name || u.first_name || u.email)) || '?').trim().charAt(0).toUpperCase() || '?';
export const userName = (u) => (u && (u.name || [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username)) || L('Unnamed User', 'Unnamed user');
export const fmt = { money, usdt, usd, moneyShort, num, pct, compact, date, dateTime, time, rel, shortAddr, initial, userName, cents, toCents, parseMoney };

const CTRY = (() => { try { return new Intl.DisplayNames([lang === 'vi' ? 'vi' : 'en'], { type: 'region' }); } catch (e) { return null; } })();
export const countryName = (code) => { if (!code) return '—'; try { return (CTRY && CTRY.of(String(code).toUpperCase())) || code; } catch (e) { return code; } };
export const flag = (code) => { const c = String(code || '').toUpperCase(); return /^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map((ch) => 127397 + ch.charCodeAt(0))) : '🏳'; };

/** Copy to clipboard (with a fallback for http://). */
export async function copyText(s) {
  try { await navigator.clipboard.writeText(String(s)); return true; } catch (e) {
    const ta = D.createElement('textarea'); ta.value = String(s); ta.style.position = 'fixed'; ta.style.opacity = '0'; D.body.appendChild(ta); ta.select();
    let ok = false; try { ok = D.execCommand('copy'); } catch (e2) {} ta.remove(); return ok;
  }
}
/** Download a Blob or string as a file. */
export function download(name, data, type = 'text/csv;charset=utf-8') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = D.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; D.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
/** Rows -> CSV string (RFC 4180, BOM for Excel). */
export function toCsv(rows, cols) {
  const q = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return '﻿' + [cols.map((c) => q(c.label)).join(','), ...rows.map((r) => cols.map((c) => q(c.value(r))).join(','))].join('\r\n');
}
