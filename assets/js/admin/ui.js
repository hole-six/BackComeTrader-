/* BackComTrader admin: shared components. OWNER: admin-ui.
 * Source parity (screens.md §0): PageHeader (35101), DataTable (11648: checkbox column, 8 skeleton rows, error + Retry,
 * empty inbox + "No data found", selected row tint, clickable rows), Pagination (68476: "Showing x to y of z results",
 * Previous / Page n of m / Next), StatusBadge (56408 tone map), SearchBox (31225: "Search...", 400 ms debounce, clear),
 * Confirm dialog (63712/59209, "Action failed" toast), root-admin email-code step (51184), spotlight hover (2020).
 * Added for BackComTrader: column chooser, CSV export, bulk bar, form engine with validation, toasts, charts. */
import { $, $$, D, W, esc, L, lang, fmt, cents, debounce, copyText, download, toCsv, ls, uid, initial, userName, parseMoney, adminHref } from './core.js';
import { icon } from './icons.js';
import { errText } from './api.js';
export { icon };

// ------------------------------------------------------------------------------------------------ small HTML helpers
export function pageHeader({ title, desc = '', actions = '', crumb = null, badge = '' }) {
  if (title) D.title = `${String(title).replace(/<[^>]+>/g, '')} - BackComTrader Admin`;
  return `<header class="ad-ph"><div class="ad-ph-l">${crumb ? `<a class="ad-ph-crumb" href="${esc(crumb.href)}" data-nav>${icon('chevronLeft', 's4')}${esc(crumb.label)}</a>` : ''}<h1 class="ad-ph-t">${esc(title)}${badge}</h1>${desc ? `<p class="ad-ph-d">${desc}</p>` : ''}</div>${actions ? `<div class="ad-ph-a">${actions}</div>` : ''}</header>`;
}
const TONES = {
  success: ['active', 'approved', 'completed', 'paid', 'verified', 'done', 'published', 'delivered', 'ongoing', 'complete', 'credited', 'ok', 'healthy', 'connected', 'sent', 'running', 'configured', 'closed_ok'],
  warn: ['pending', 'processing', 'review', 'unverified', 'draft', 'queued', 'out_of_stock', 'scheduled', 'awaiting_video', 'locked', 'ended', 'held', 'calculating', 'warning', 'warn', 'open', 'new', 'missing', 'coming_soon', 'upcoming'],
  danger: ['rejected', 'failed', 'cancelled', 'suspended', 'banned', 'expired', 'refunded', 'error', 'spam', 'deleted', 'down', 'duplicate_period'],
  info: ['delivery', 'shipping', 'contacted', 'carried', 'recorded', 'awaiting'],
  muted: ['inactive', 'closed', 'skipped', 'disabled', 'off', 'archived', 'not_configured'],
};
export function tone(status) {
  const s = String(status || '').toLowerCase();
  for (const [t, list] of Object.entries(TONES)) if (list.includes(s)) return t;
  return 'muted';
}
const cap = (s) => { const v = String(s || '').replace(/_/g, ' '); return v.charAt(0).toUpperCase() + v.slice(1); };
/** badge(status, label?, toneOverride?) — label defaults to "Capitalised status" (source rule). */
export const badge = (status, label, t) => `<span class="ad-badge t-${t || tone(status)}">${esc(label || cap(status))}</span>`;
export const tag = (s) => `<span class="ad-tag">${esc(s)}</span>`;
export function kpi({ label, value, sub = '', ic = '', tone: tn = '', delta = null, href = '', attrs = '' }) {
  const d = delta === null || delta === undefined ? '' : `<span class="ad-delta ${delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat'}">${delta > 0 ? '▲' : delta < 0 ? '▼' : '•'} ${Math.abs(delta).toFixed(Math.abs(delta) < 10 ? 1 : 0)}%</span>`;
  const inner = `<div class="ad-kpi-h"><span class="ad-kpi-l">${esc(label)}</span>${ic ? `<span class="ad-kpi-ic ${tn}">${icon(ic)}</span>` : ''}</div><div class="ad-kpi-v">${value}</div><div class="ad-row nw ad-kpi-s">${d}<span>${sub}</span></div>`;
  return href ? `<a class="ad-card ad-kpi ad-spot" href="${esc(href)}" data-nav ${attrs}>${inner}</a>` : `<div class="ad-card ad-kpi ad-spot" ${attrs}>${inner}</div>`;
}
export function card({ title = '', sub = '', body = '', actions = '', cls = '', bodyCls = '', foot = '', attrs = '' }) {
  return `<section class="ad-card ${cls}" ${attrs}>${title || actions ? `<header class="ad-card-h"><div><h2 class="ad-card-t">${title}</h2>${sub ? `<p class="ad-card-s">${sub}</p>` : ''}</div>${actions ? `<div class="ad-row">${actions}</div>` : ''}</header>` : ''}<div class="ad-card-b ${bodyCls}">${body}</div>${foot ? `<div class="ad-card-f">${foot}</div>` : ''}</section>`;
}
/** Disabled-feature notice (Supported brokers, docs/DECISIONS.md): a crypto-only screen while no crypto venue is offered. */
export function featureOff({ title, what = '', names = 'Exness, XM, Vantage', back = '' } = {}) {
  return `${pageHeader({ title })}<section class="ad-card"><div class="ad-state" data-feature-off>${icon('lock')}<p class="ad-state-t">${esc(L('Tính năng đang tắt', 'Feature disabled'))}</p><p style="max-width:34rem">${esc(L(`BackComTrader hiện chỉ hỗ trợ ${names}. ${what || 'Màn hình này chỉ dùng cho sàn crypto'} nên đang tắt; dữ liệu cũ vẫn được giữ nguyên.`, `BackComTrader currently supports only ${names}. ${what || 'This screen is for crypto exchanges only'}, so it is turned off; existing data is kept.`))}</p>${back}</div></section>`;
}
export const empty = (text = L('Không có dữ liệu', 'No data found'), ic = 'inbox', extra = '') => `<div class="ad-state">${icon(ic)}<p>${esc(text)}</p>${extra}</div>`;
export const errorBox = (msg, retry = true) => `<div class="ad-state err">${icon('xCircle')}<p>${esc(msg || L('Không tải được dữ liệu', 'Could not load data'))}</p>${retry ? `<button type="button" class="ad-btn-2 is-sm" data-retry>${icon('refresh')} ${L('Thử lại', 'Retry')}</button>` : ''}</div>`;
export const loading = (n = 3) => `<div class="ad-stack g3" aria-busy="true">${Array.from({ length: n }, (_, i) => `<span class="ad-sk-line ${i === 0 ? 'w40 h6' : i % 2 ? 'w80' : 'w60'}"></span>`).join('')}</div>`;
export const exLogo = (name, logo, cls = '') => {
  const slug = String(name || '').toLowerCase().replace(/\.io$/, '').replace(/[^a-z0-9]+/g, '-');
  const known = ['binance', 'bingx', 'bitget', 'bitunix', 'bybit', 'ecmarkets', 'exness', 'gate-io', 'hfm', 'icmarkets', 'kucoin', 'mexc', 'okx', 'tickmill', 'tmgm', 'ultima', 'vantage', 'vtmarkets', 'xm'];
  const src = logo || (known.includes(slug) ? `/assets/img/brand/brokers/${slug}.webp` : known.includes(slug.replace(/-/g, '')) ? `/assets/img/brand/brokers/${slug.replace(/-/g, '')}.webp` : '');
  return src ? `<img class="ad-exlogo ${cls}" src="${esc(src)}" alt="" loading="lazy" width="28" height="28">` : `<span class="ad-exlogo ph ${cls}">${esc(String(name || '?').slice(0, 2).toUpperCase())}</span>`;
};
export const exCell = (name, sub = '', logo) => `<div class="ad-cell-ex">${exLogo(name, logo)}<div class="ad-stack g2" style="gap:0"><span class="ad-b">${esc(name || '—')}</span>${sub ? `<span class="ad-xs ad-muted">${sub}</span>` : ''}</div></div>`;
export const userCell = (u, extra = '') => `<div class="ad-cell-user"><span class="ad-av md">${esc(initial(u))}</span><div style="min-width:0"><div class="n ad-trunc">${esc(userName(u))}</div><div class="e ad-trunc">${esc((u && u.email) || L('Chưa có email', 'No email'))}</div>${extra}</div></div>`;
export const copyBtn = (text, label = '', title = L('Sao chép', 'Copy')) => `<button type="button" class="ad-copy" data-copy="${esc(text)}" title="${esc(title)}">${label ? `<span>${esc(label)}</span>` : ''}${icon('copy')}</button>`;
export const money = (c, unit = '') => `<span class="ad-num">${fmt.money(c)}${unit ? ` <span class="ad-muted ad-xs">${unit}</span>` : ''}</span>`;
export function tabsHtml(items, active, attr = 'data-tab', cls = 'ad-tabs') {
  return `<div class="${cls}" role="tablist">${items.map(([v, l, n]) => `<button type="button" role="tab" class="${cls === 'ad-utabs' ? 'ad-utab' : 'ad-tab'}" ${attr}="${esc(v)}" aria-selected="${String(v) === String(active)}">${esc(l)}${n !== undefined && n !== null ? ` <span class="cnt">${esc(n)}</span>` : ''}</button>`).join('')}</div>`;
}
export const chipsHtml = (items, active, attr = 'data-chip') => `<div class="ad-row">${items.map(([v, l]) => `<button type="button" class="ad-chip" ${attr}="${esc(v)}" aria-pressed="${String(v) === String(active)}">${esc(l)}</button>`).join('')}</div>`;
export function selectHtml(name, options, value, { cls = 'ad-select', attrs = '', label = '' } = {}) {
  return `<select class="${cls}" name="${esc(name)}" ${label ? `aria-label="${esc(label)}"` : ''} ${attrs}>${options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value ?? '') ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
}
export const searchHtml = (placeholder = L('Tìm kiếm…', 'Search...'), value = '', name = 'q') => `<label class="ad-inwrap">${icon('search')}<span class="ad-sr">${esc(placeholder)}</span><input class="ad-input" type="search" name="${esc(name)}" placeholder="${esc(placeholder)}" value="${esc(value)}" autocomplete="off" data-search><button type="button" class="ad-in-x" data-search-clear aria-label="${L('Xóa từ khóa', 'Clear search')}" ${value ? '' : 'hidden'}>${icon('x', 's4')}</button></label>`;

// ------------------------------------------------------------------------------------------------ toasts
export function toast(msg, t = 'ok', ms = 3800) {
  let box = $('#ad-toasts');
  if (!box) { box = D.createElement('div'); box.id = 'ad-toasts'; box.className = 'ad-toasts'; box.setAttribute('aria-live', 'polite'); D.body.appendChild(box); }
  const el = D.createElement('div');
  el.className = `ad-toast ${t}`; el.setAttribute('role', t === 'err' ? 'alert' : 'status');
  el.innerHTML = `${icon(t === 'ok' ? 'checkCircle' : t === 'err' ? 'xCircle' : t === 'warn' ? 'alert' : 'info')}<div>${esc(msg)}</div>`;
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms);
}
export const toastErr = (r) => toast(errText(r, L), 'err');

// ------------------------------------------------------------------------------------------------ dialogs
/** openDialog({title, desc, body, footer, size, icon}) -> {el, body, close(v), result: Promise} */
export function openDialog({ title = '', desc = '', body = '', footer = '', size = '', ic = '', icTone = '', dismissable = true } = {}) {
  const dlg = D.createElement('dialog');
  dlg.className = `ad-dlg ${size}`;
  const tid = uid('dt');
  dlg.setAttribute('aria-labelledby', tid);
  dlg.innerHTML = `<header class="ad-dlg-h"><div class="ad-row nw" style="align-items:flex-start;gap:.875rem">${ic ? `<span class="ad-dlg-ic ${icTone}">${icon(ic)}</span>` : ''}<div><h2 class="ad-dlg-t" id="${tid}">${esc(title)}</h2>${desc ? `<p class="ad-dlg-d">${desc}</p>` : ''}</div></div>${dismissable ? `<button type="button" class="ad-act" data-close aria-label="${L('Đóng', 'Close')}">${icon('x')}</button>` : ''}</header><div class="ad-dlg-b">${body}</div>${footer ? `<footer class="ad-dlg-f">${footer}</footer>` : ''}`;
  D.body.appendChild(dlg);
  let resolve; const result = new Promise((r) => { resolve = r; });
  const close = (v) => { if (!dlg.isConnected) return; resolve(v); try { dlg.close(); } catch (e) {} dlg.remove(); };
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); if (dismissable) close(false); });
  dlg.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) close(false);
    else if (e.target === dlg && dismissable) { const r = dlg.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(false); }
  });
  if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  const first = dlg.querySelector('.ad-dlg-b input:not([type=hidden]):not([readonly]), .ad-dlg-b textarea, .ad-dlg-b select');
  if (first) setTimeout(() => first.focus(), 30);
  return { el: dlg, body: $('.ad-dlg-b', dlg), foot: $('.ad-dlg-f', dlg), close, result };
}
/** confirm({title, desc, confirmLabel, tone, input}) -> Promise<false|true|string> (string when input is set). */
export function confirm({ title, desc = '', confirmLabel = L('Xác nhận', 'Confirm'), cancelLabel = L('Huỷ', 'Cancel'), tone: tn = 'primary', input = null, ic = '', run = null } = {}) {
  const btnCls = tn === 'danger' ? 'ad-btn-danger solid' : tn === 'ok' ? 'ad-btn-ok solid' : 'ad-btn';
  const inp = input ? `<div class="ad-field" style="margin-top:${desc ? '0' : '0'}">${input.label ? `<label class="ad-label" for="cf-in">${esc(input.label)}${input.required ? '<span class="req">*</span>' : ''}</label>` : ''}${input.presets ? `<div class="ad-presets">${input.presets.map((p) => `<button type="button" class="ad-chip" data-preset="${esc(p)}">${esc(p)}</button>`).join('')}</div>` : ''}${input.textarea ? `<textarea id="cf-in" class="ad-textarea" rows="3" placeholder="${esc(input.placeholder || '')}" maxlength="${input.max || 1000}">${esc(input.value || '')}</textarea>` : `<input id="cf-in" class="ad-input" placeholder="${esc(input.placeholder || '')}" maxlength="${input.max || 255}" value="${esc(input.value || '')}">`}${input.hint ? `<p class="ad-hint">${esc(input.hint)}</p>` : ''}<p class="ad-err" data-err></p></div>` : '';
  const d = openDialog({ title, desc: input ? desc : '', size: 'sm', ic: ic || (tn === 'danger' ? 'alert' : tn === 'ok' ? 'checkCircle' : ''), icTone: tn === 'danger' ? 'err' : tn === 'ok' ? 'ok' : '', body: input ? inp : `<p class="ad-muted" style="font-size:.875rem">${desc}</p>`, footer: `<button type="button" class="ad-btn-2" data-close>${esc(cancelLabel)}</button><button type="button" class="${btnCls}" data-ok>${esc(confirmLabel)}</button>` });
  const f = $('#cf-in', d.el);
  d.el.addEventListener('click', (e) => { const p = e.target.closest('[data-preset]'); if (p && f) { f.value = p.dataset.preset; f.focus(); } });
  const ok = $('[data-ok]', d.el);
  ok.addEventListener('click', async () => {
    let v = true;
    if (input) {
      v = f.value.trim();
      const err = $('[data-err]', d.el);
      if (input.required && !v) { err.textContent = input.requiredMsg || L('Vui lòng nhập lý do', 'This field is required'); f.focus(); return; }
      if (input.min && v.length < input.min) { err.textContent = L(`Tối thiểu ${input.min} ký tự`, `At least ${input.min} characters`); f.focus(); return; }
    }
    if (run) {
      ok.disabled = true; const old = ok.innerHTML; ok.innerHTML = `<span class="ad-spin sm"></span> ${esc(confirmLabel)}`;
      const r = await run(v);
      ok.disabled = false; ok.innerHTML = old;
      if (r && r.ok === false) { toastErr(r); return; }
    }
    d.close(v);
  });
  if (f) f.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !input.textarea) ok.click(); });
  return d.result;
}

// ------------------------------------------------------------------------------------------------ form engine
/* field: {name, label, type: text|email|url|number|money|textarea|select|radio|checkbox|switch|date|datetime-local|month|
 *   password|file|json|chips|kv|hidden|html, required, min, max, minLen, maxLen, pattern:[re,msg], options:[[v,l]],
 *   placeholder, hint, span:2, readonly, rows, accept, validate:(v, all)=>msg|null, value, presets:[...] } */
export function fieldsHtml(fields, values = {}) {
  return fields.map((f) => fieldHtml(f, values[f.name] ?? f.value)).join('');
}
export function fieldHtml(f, v) {
  if (f.type === 'html') return `<div class="${f.span === 2 ? 'span2' : ''}">${f.html}</div>`;
  if (f.type === 'hidden') return `<input type="hidden" name="${esc(f.name)}" value="${esc(v ?? '')}">`;
  const id = 'f-' + f.name.replace(/[^\w-]/g, '_') + '-' + Math.random().toString(36).slice(2, 6);
  const req = f.required ? '<span class="req">*</span>' : '';
  const ph = f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : '';
  const ro = f.readonly ? ' readonly' : '';
  const dis = f.disabled ? ' disabled' : '';
  let ctl = '';
  const val = v === undefined || v === null ? '' : v;
  switch (f.type) {
    case 'textarea': case 'json':
      ctl = `<textarea id="${id}" name="${esc(f.name)}" class="ad-textarea${f.type === 'json' || f.code ? ' code' : ''}" rows="${f.rows || 4}"${ph}${ro}${dis}${f.maxLen ? ` maxlength="${f.maxLen}"` : ''}>${esc(f.type === 'json' && typeof val === 'object' ? JSON.stringify(val, null, 2) : val)}</textarea>`; break;
    case 'select':
      ctl = `<select id="${id}" name="${esc(f.name)}" class="ad-select"${dis}>${(f.options || []).map(([ov, ol]) => `<option value="${esc(ov)}"${String(ov) === String(val) ? ' selected' : ''}>${esc(ol)}</option>`).join('')}</select>`; break;
    case 'radio':
      ctl = `<div class="ad-row" role="radiogroup">${(f.options || []).map(([ov, ol]) => `<label class="ad-check"><input type="radio" name="${esc(f.name)}" value="${esc(ov)}"${String(ov) === String(val) ? ' checked' : ''}${dis}> ${esc(ol)}</label>`).join('')}</div>`; break;
    case 'checkbox':
      return `<div class="ad-field ${f.span === 2 ? 'span2' : ''}" data-field="${esc(f.name)}"><label class="ad-check"><input type="checkbox" name="${esc(f.name)}"${val ? ' checked' : ''}${dis}> ${esc(f.label)}</label>${f.hint ? `<p class="ad-hint">${esc(f.hint)}</p>` : ''}<p class="ad-err"></p></div>`;
    case 'switch':
      return `<div class="ad-field ${f.span === 2 ? 'span2' : ''}" data-field="${esc(f.name)}"><label class="ad-switch"><input type="checkbox" role="switch" name="${esc(f.name)}"${val ? ' checked' : ''}${dis}> <span>${esc(f.label)}</span></label>${f.hint ? `<p class="ad-hint">${esc(f.hint)}</p>` : ''}<p class="ad-err"></p></div>`;
    case 'file':
      ctl = `<label class="ad-drop" for="${id}">${icon('upload')}<span class="ad-b" style="color:var(--ad-text-2)">${L('Kéo thả hoặc bấm để chọn file', 'Drop a file or click to browse')}</span><span class="ad-xs" data-file-name>${esc(f.hint || '')}</span><input id="${id}" type="file" name="${esc(f.name)}" class="ad-sr" ${f.accept ? `accept="${esc(f.accept)}"` : ''}${dis}></label>`; break;
    case 'chips':
      ctl = `<div class="ad-presets">${(f.presets || []).map((p) => `<button type="button" class="ad-chip" data-fill="${esc(f.name)}" data-v="${esc(p)}">${esc(p)}</button>`).join('')}</div><textarea id="${id}" name="${esc(f.name)}" class="ad-textarea" rows="${f.rows || 3}"${ph}${f.maxLen ? ` maxlength="${f.maxLen}"` : ''}>${esc(val)}</textarea>`; break;
    case 'kv': {
      const rows = Object.entries(val && typeof val === 'object' ? val : {});
      ctl = `<div class="ad-kvrows" data-kv="${esc(f.name)}">${(rows.length ? rows : [['', '']]).map(([k, x]) => kvRow(k, x)).join('')}</div><button type="button" class="ad-btn-2 is-sm" data-kv-add="${esc(f.name)}" style="align-self:flex-start">${icon('plus')} ${L('Add Field', 'Add field')}</button>`; break;
    }
    case 'money':
      ctl = `<div class="ad-inwrap"><input id="${id}" name="${esc(f.name)}" class="ad-input ad-num" inputmode="decimal" value="${esc(val === '' ? '' : typeof val === 'number' && f.cents ? fmt.money(val).replace(/,/g, '') : val)}"${ph}${ro}${dis}><span class="ad-in-sfx">${esc(f.unit || 'USDT')}</span></div>`; break;
    default:
      ctl = `<input id="${id}" name="${esc(f.name)}" class="ad-input${f.type === 'number' ? ' ad-num' : ''}${f.otp ? ' ad-otp' : ''}" type="${f.type || 'text'}" value="${esc(val)}"${ph}${ro}${dis}${f.min !== undefined ? ` min="${f.min}"` : ''}${f.max !== undefined ? ` max="${f.max}"` : ''}${f.step ? ` step="${f.step}"` : f.type === 'number' ? ' step="any"' : ''}${f.maxLen ? ` maxlength="${f.maxLen}"` : ''}${f.otp ? ' inputmode="numeric" autocomplete="one-time-code" maxlength="6"' : ''}${f.autocomplete ? ` autocomplete="${f.autocomplete}"` : ''}>`;
  }
  return `<div class="ad-field ${f.span === 2 ? 'span2' : ''}" data-field="${esc(f.name)}">${f.label ? `<label class="ad-label" for="${id}">${esc(f.label)}${req}</label>` : ''}${ctl}${f.hint && f.type !== 'file' ? `<p class="ad-hint">${esc(f.hint)}</p>` : ''}<p class="ad-err"></p></div>`;
}
const kvRow = (k = '', v = '') => `<div class="ad-kvrow"><input class="ad-input is-sm" data-k placeholder="key (dot.notation)" value="${esc(k)}"><input class="ad-input is-sm" data-v placeholder="value" value="${esc(typeof v === 'object' ? JSON.stringify(v) : v)}"><button type="button" class="ad-act err" data-kv-del aria-label="${L('Xoá', 'Remove')}">${icon('trash')}</button></div>`;
/** Wire chips/kv/file widgets inside a root (idempotent per root). */
export function wireFields(root) {
  if (root.__wired) return; root.__wired = true;
  root.addEventListener('click', (e) => {
    const fill = e.target.closest('[data-fill]');
    if (fill) { const ta = root.querySelector(`[name="${CSS.escape(fill.dataset.fill)}"]`); if (ta) { ta.value = fill.dataset.v; ta.focus(); } }
    const add = e.target.closest('[data-kv-add]');
    if (add) { const box = root.querySelector(`[data-kv="${CSS.escape(add.dataset.kvAdd)}"]`); box.insertAdjacentHTML('beforeend', kvRow()); }
    const del = e.target.closest('[data-kv-del]');
    if (del) del.closest('.ad-kvrow').remove();
  });
  root.addEventListener('change', (e) => {
    if (e.target.type === 'file') { const n = e.target.closest('.ad-drop'); const s = n && n.querySelector('[data-file-name]'); if (s) s.textContent = e.target.files[0] ? `${e.target.files[0].name} · ${(e.target.files[0].size / 1048576).toFixed(2)} MB` : ''; }
  });
}
/** Read + validate. Returns {values, errors, ok}. */
export function readFields(root, fields) {
  const values = {}; const errors = {};
  for (const f of fields) {
    if (f.type === 'html') continue;
    const el = root.querySelector(`[name="${CSS.escape(f.name)}"]`);
    let v;
    if (f.type === 'checkbox' || f.type === 'switch') v = !!(el && el.checked);
    else if (f.type === 'radio') { const c = root.querySelector(`[name="${CSS.escape(f.name)}"]:checked`); v = c ? c.value : ''; }
    else if (f.type === 'file') v = el && el.files ? el.files[0] || null : null;
    else if (f.type === 'kv') { v = {}; $$(`[data-kv="${CSS.escape(f.name)}"] .ad-kvrow`, root).forEach((r) => { const k = $('[data-k]', r).value.trim(); if (k) v[k] = $('[data-v]', r).value; }); }
    else v = el ? el.value.trim() : '';
    let err = null;
    const emptyV = v === '' || v === null || v === undefined;
    if (f.required && (emptyV || (f.type === 'checkbox' && !v))) err = f.requiredMsg || L(`${f.label || f.name} là bắt buộc`, `${f.label || f.name} is required`);
    if (!err && !emptyV && typeof v === 'string') {
      if (f.minLen && v.length < f.minLen) err = L(`Tối thiểu ${f.minLen} ký tự`, `At least ${f.minLen} characters`);
      else if (f.maxLen && v.length > f.maxLen) err = L(`Tối đa ${f.maxLen} ký tự`, `At most ${f.maxLen} characters`);
      else if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) err = L('Email không hợp lệ', 'Enter a valid email');
      else if (f.type === 'url' && !/^https?:\/\/\S+$/i.test(v)) err = L('URL không hợp lệ', 'Enter a valid URL (https://…)');
      else if (f.pattern && !f.pattern[0].test(v)) err = f.pattern[1];
      else if (f.type === 'number' || f.int) {
        const n = Number(v);
        if (!Number.isFinite(n)) err = L('Phải là số', 'Must be a number');
        else if (f.int && !Number.isInteger(n)) err = L('Phải là số nguyên', 'Must be a whole number');
        else if (f.min !== undefined && n < f.min) err = L(`Tối thiểu ${f.min}`, `Minimum ${f.min}`);
        else if (f.max !== undefined && n > f.max) err = L(`Tối đa ${f.max}`, `Maximum ${f.max}`);
        if (!err) v = n;
      } else if (f.type === 'money') {
        const c = parseMoney(v);
        if (Number.isNaN(c)) err = L('Số tiền không hợp lệ (tối đa 2 số lẻ)', 'Invalid amount (max 2 decimals)');
        else if (f.positive && c <= 0) err = L('Số tiền phải lớn hơn 0', 'Amount must be greater than 0');
        else if (f.nonzero && c === 0) err = L('Số tiền phải khác 0', 'Amount must not be 0');
        else v = c; // integer cents
      } else if (f.type === 'json') {
        try { v = JSON.parse(v); } catch (e) { err = L('JSON không hợp lệ', 'Invalid JSON'); }
      }
    } else if (!err && emptyV && (f.type === 'number' || f.type === 'money')) v = null;
    if (!err && f.validate) err = f.validate(v, values) || null;
    if (err) errors[f.name] = err;
    values[f.name] = v;
  }
  showErrors(root, errors);
  return { values, errors, ok: !Object.keys(errors).length };
}
export function showErrors(root, errors = {}) {
  $$('[data-field]', root).forEach((w) => { const e = errors[w.dataset.field]; w.classList.toggle('has-err', !!e); const p = w.querySelector('.ad-err'); if (p) p.textContent = e ? (Array.isArray(e) ? e[0] : e) : ''; });
  const firstBad = root.querySelector('.has-err input, .has-err textarea, .has-err select'); if (firstBad) firstBad.focus();
}
/** formDialog({title, desc, fields, values, submitLabel, size, onSubmit(values) -> api result|true|false}) -> Promise<values|false> */
export function formDialog({ title, desc = '', fields, values = {}, submitLabel = L('Lưu', 'Save'), size = '', onSubmit, tone: tn = 'primary', grid = true, top = '' }) {
  const d = openDialog({ title, desc, size, body: `${top}<form class="${grid ? 'ad-fgrid' : 'ad-form'}" novalidate>${fieldsHtml(fields, values)}</form>`, footer: `<button type="button" class="ad-btn-2" data-close>${L('Huỷ', 'Cancel')}</button><button type="button" class="${tn === 'danger' ? 'ad-btn-danger solid' : tn === 'ok' ? 'ad-btn-ok solid' : 'ad-btn'}" data-submit>${esc(submitLabel)}</button>` });
  const form = $('form', d.el); wireFields(form);
  const btn = $('[data-submit]', d.el);
  const submit = async () => {
    const { values: v, ok } = readFields(form, fields);
    if (!ok) return;
    if (onSubmit) {
      btn.disabled = true; const old = btn.innerHTML; btn.innerHTML = `<span class="ad-spin sm"></span> ${L('Đang lưu…', 'Saving...')}`;
      let r;
      try { r = await onSubmit(v, d); } finally { btn.disabled = false; btn.innerHTML = old; }
      if (r === false) return;
      if (r && r.ok === false) { if (r.errors) showErrors(form, r.errors); toastErr(r); return; }
    }
    d.close(v);
  };
  btn.addEventListener('click', submit);
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  return d.result;
}

/** Root-admin email code step (module 51184). opts: {requestCode: async()=>r, summary}. Returns {html, wire(root) -> getCode()} */
export function otpBlock({ summary = '' } = {}) {
  return `<div class="ad-stack g3" data-otp>
    <div class="ad-note gold">${icon('lock')}<div><p>${L('Chỉ root admin. Cần mã 6 số gửi về email root admin; mã gắn với đúng tổng tiền và số dòng đang hiện.', 'Root admin only. A 6-digit code is mailed to the root admin; it is bound to the exact amount and row count shown.')}</p>${summary ? `<p class="ad-b" style="margin-top:.25rem">${summary}</p>` : ''}</div></div>
    <div data-otp-req><button type="button" class="ad-btn-2" data-otp-send>${icon('mail')} ${L('Gửi mã về email', 'Send code to email')}</button></div>
    <div class="ad-field" data-field="email_code" data-otp-in hidden><label class="ad-label">${L('Mã 6 số', '6-digit code')}</label><input class="ad-input ad-otp" name="email_code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••"><p class="ad-hint" data-otp-sent></p><p class="ad-err"></p><button type="button" class="ad-link ad-xs" data-otp-send style="align-self:flex-start">${L('Gửi lại mã', 'Resend code')}</button></div>
  </div>`;
}
export function wireOtp(root, requestCode) {
  const box = $('[data-otp]', root);
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-otp-send]'); if (!b || !box.contains(b)) return;
    b.disabled = true;
    const r = await requestCode();
    b.disabled = false;
    if (r && r.ok === false) { toastErr(r); return; }
    const email = (r && r.data && (r.data.email || r.data.sent_to)) || 'root admin';
    $('[data-otp-req]', box).hidden = true; $('[data-otp-in]', box).hidden = false;
    $('[data-otp-sent]', box).textContent = L(`Đã gửi tới ${email}. Mã có hiệu lực 10 phút.`, `Sent to ${email}. Valid for 10 minutes.`) + (r && r.data && r.data.demo_code ? L(` (Demo: mã là ${r.data.demo_code})`, ` (Demo: the code is ${r.data.demo_code})`) : '');
    $('[name=email_code]', box).focus();
    toast(L('Đã gửi mã', 'Code sent'));
  });
  return () => {
    const inp = $('[name=email_code]', box); const v = inp ? inp.value.trim() : '';
    const ok = /^\d{6}$/.test(v);
    const w = $('[data-otp-in]', box); w.classList.toggle('has-err', !ok); $('.ad-err', w).textContent = ok ? '' : (w.hidden ? L('Bấm "Gửi mã về email" trước', 'Send the code first') : L('Nhập đúng 6 số', 'Enter the 6 digits'));
    if (w.hidden && !ok) { w.hidden = false; $('[data-otp-req]', box).hidden = false; }
    return ok ? v : null;
  };
}
/** Dialog that needs a root email code before running `run(code)`. */
export function otpDialog({ title, desc = '', summary = '', requestCode, run, confirmLabel = L('Xác nhận', 'Confirm'), tone: tn = 'ok', extra = '' }) {
  const d = openDialog({ title, desc, size: 'sm', ic: 'lock', body: `${extra}${otpBlock({ summary })}`, footer: `<button type="button" class="ad-btn-2" data-close>${L('Huỷ', 'Cancel')}</button><button type="button" class="${tn === 'danger' ? 'ad-btn-danger solid' : 'ad-btn-ok solid'}" data-go>${esc(confirmLabel)}</button>` });
  const getCode = wireOtp(d.el, requestCode);
  const go = $('[data-go]', d.el);
  go.addEventListener('click', async () => {
    const code = getCode(); if (!code) return;
    go.disabled = true; const old = go.innerHTML; go.innerHTML = `<span class="ad-spin sm"></span> ${esc(confirmLabel)}`;
    const r = await run(code, d);
    go.disabled = false; go.innerHTML = old;
    if (r && r.ok === false) { toastErr(r); return; }
    d.close(r || true);
  });
  return d.result;
}

// ------------------------------------------------------------------------------------------------ popover menus
export function popover(anchor, html, { cls = '', align = 'right' } = {}) {
  closePopovers();
  const p = D.createElement('div');
  p.className = `ad-pop ${cls}`; p.innerHTML = html; p.dataset.popover = '1';
  D.body.appendChild(p);
  const r = anchor.getBoundingClientRect();
  const pw = p.offsetWidth;
  let left = align === 'right' ? r.right - pw : r.left;
  left = Math.max(8, Math.min(left, W.innerWidth - pw - 8));
  p.style.top = `${r.bottom + 6 + W.scrollY}px`; p.style.left = `${left + W.scrollX}px`;
  anchor.setAttribute('aria-expanded', 'true');
  p.__anchor = anchor;
  return p;
}
export function closePopovers() { $$('[data-popover]').forEach((p) => { if (p.__anchor) p.__anchor.setAttribute('aria-expanded', 'false'); p.remove(); }); }
D.addEventListener('click', (e) => { if (!e.target.closest('[data-popover]') && !e.target.closest('[aria-expanded=true]')) closePopovers(); });
D.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePopovers(); });

// ------------------------------------------------------------------------------------------------ global behaviours: copy, spotlight, tooltips
D.addEventListener('click', async (e) => {
  const c = e.target.closest('[data-copy]');
  if (c) { e.stopPropagation(); e.preventDefault(); const ok = await copyText(c.dataset.copy); toast(ok ? L('Đã sao chép', 'Copied') : L('Không sao chép được', 'Copy failed'), ok ? 'ok' : 'err', 1800); }
}, true);
D.addEventListener('pointermove', (e) => {
  const s = e.target.closest && e.target.closest('.ad-spot'); if (!s) return;
  const r = s.getBoundingClientRect(); s.style.setProperty('--fx-x', `${e.clientX - r.left}px`); s.style.setProperty('--fx-y', `${e.clientY - r.top}px`);
}, { passive: true });
let tipEl = null;
D.addEventListener('pointerover', (e) => {
  const t = e.target.closest && e.target.closest('[data-tip]');
  if (!t) { if (tipEl) tipEl.hidden = true; return; }
  if (!tipEl) { tipEl = D.createElement('div'); tipEl.className = 'ad-tip'; tipEl.setAttribute('role', 'tooltip'); D.body.appendChild(tipEl); }
  tipEl.innerHTML = t.dataset.tip; tipEl.hidden = false;
  const r = t.getBoundingClientRect(); tipEl.style.left = `${Math.max(80, Math.min(W.innerWidth - 80, r.left + r.width / 2))}px`; tipEl.style.top = `${r.top}px`;
});

// ------------------------------------------------------------------------------------------------ charts (inline SVG, no deps)
const svgEsc = esc;
/** bars(rows, {keys:[{key,label,cls|color}], label:(r)=>x, h, stacked, tip:(r)=>html}) — vertical columns. */
export function bars(rows, { keys, label = (r) => r.label, h = 180, stacked = false, tip = null, fmtV = (v) => fmt.compact(v), every = 0 } = {}) {
  if (!rows || !rows.length) return `<div class="ad-state" style="padding:2rem">${icon('chart')}<p>${L('Chưa có dữ liệu', 'No data yet')}</p></div>`;
  const W0 = 640, H = h, padL = 36, padB = 20, padT = 8;
  const max = Math.max(1, ...rows.map((r) => (stacked ? keys.reduce((a, k) => a + Math.max(0, +r[k.key] || 0), 0) : Math.max(...keys.map((k) => +r[k.key] || 0)))));
  const nice = niceMax(max);
  const cw = (W0 - padL) / rows.length;
  const bw = Math.max(2, Math.min(26, cw * (stacked ? 0.62 : 0.72 / keys.length)));
  const y = (v) => H - padB - ((H - padB - padT) * v) / nice;
  const grid = [0, 0.5, 1].map((f) => `<line class="grid" x1="${padL}" x2="${W0}" y1="${y(nice * f)}" y2="${y(nice * f)}"/><text x="${padL - 6}" y="${y(nice * f) + 3}" text-anchor="end">${svgEsc(fmtV(nice * f))}</text>`).join('');
  const step = every || Math.ceil(rows.length / 8);
  const cols = rows.map((r, i) => {
    const x0 = padL + i * cw + cw / 2;
    let acc = 0;
    const rects = keys.map((k, j) => {
      const v = Math.max(0, +r[k.key] || 0);
      if (stacked) { const y1 = y(acc + v), y0 = y(acc); acc += v; return `<rect x="${x0 - bw / 2}" y="${y1}" width="${bw}" height="${Math.max(0, y0 - y1)}" rx="${j === keys.length - 1 ? 2 : 0}" ${k.color ? `fill="${k.color}"` : `class="${k.cls || 'bar-p'}"`}/>`; }
      const x = x0 - (bw * keys.length) / 2 + j * bw;
      return `<rect x="${x + 0.5}" y="${y(v)}" width="${Math.max(1, bw - 1)}" height="${Math.max(v > 0 ? 1 : 0, H - padB - y(v))}" rx="2" ${k.color ? `fill="${k.color}"` : `class="${k.cls || 'bar-p'}"`}/>`;
    }).join('');
    const tt = tip ? tip(r) : `${svgEsc(label(r))}<br>${keys.map((k) => `${svgEsc(k.label)}: <b>${svgEsc(fmtV(r[k.key] || 0))}</b>`).join('<br>')}`;
    return `<g class="col" data-tip="${svgEsc(tt)}"><rect x="${padL + i * cw}" y="${padT}" width="${cw}" height="${H - padB - padT}" fill="transparent"/>${rects}${i % step === 0 ? `<text x="${x0}" y="${H - 5}" text-anchor="middle">${svgEsc(label(r))}</text>` : ''}</g>`;
  }).join('');
  return `<svg class="ad-chart" viewBox="0 0 ${W0} ${H}" preserveAspectRatio="none" style="height:${H}px" role="img" aria-label="${L('Biểu đồ', 'Chart')}">${grid}${cols}</svg>`;
}
function niceMax(v) { const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
/** spark(values, {h, w, color}) */
export function spark(values, { h = 36, w = 160, area = true } = {}) {
  const v = (values || []).map((x) => +x || 0); if (!v.length) return '';
  const max = Math.max(1, ...v), min = Math.min(0, ...v);
  const pts = v.map((x, i) => [(i / Math.max(1, v.length - 1)) * w, h - 2 - ((x - min) / (max - min || 1)) * (h - 4)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const gid = uid('sg');
  return `<svg class="ad-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="height:${h}px" aria-hidden="true"><defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--ad-p)" stop-opacity=".35"/><stop offset="1" stop-color="var(--ad-p)" stop-opacity="0"/></linearGradient></defs>${area ? `<path d="${d} L${w} ${h} L0 ${h} Z" fill="url(#${gid})"/>` : ''}<path d="${d}" class="line-p" vector-effect="non-scaling-stroke"/></svg>`;
}
/** sparkBars(values) — the 30-bar payout sparkline. */
export function sparkBars(values, { h = 40 } = {}) {
  const v = (values || []).map((x) => +x || 0); if (!v.length) return '';
  const max = Math.max(1, ...v); const w = 300; const bw = w / v.length;
  return `<svg class="ad-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="height:${h}px" aria-hidden="true">${v.map((x, i) => `<rect x="${i * bw + 1}" y="${h - Math.max(1, (x / max) * h)}" width="${Math.max(1, bw - 2)}" height="${Math.max(1, (x / max) * h)}" rx="1.5" class="bar-p" opacity="${x ? 1 : 0.25}"/>`).join('')}</svg>`;
}
/** donut(parts:[{label, value, color}], {size, label}) */
export function donut(parts, { size = 140, stroke = 18, center = '' } = {}) {
  const total = parts.reduce((a, p) => a + Math.max(0, +p.value || 0), 0) || 1;
  const r = (size - stroke) / 2, c = 2 * Math.PI * r; let off = 0;
  const segs = parts.map((p) => { const len = (Math.max(0, +p.value || 0) / total) * c; const s = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${p.color}" stroke-width="${stroke}" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-off}" data-tip="${esc(p.label)}: <b>${esc(p.display || fmt.compact(p.value))}</b>"/>`; off += len; return s; }).join('');
  return `<div class="ad-ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--ad-card-2)" stroke-width="${stroke}"/>${segs}</svg><div class="ad-ring-v">${center}</div></div>`;
}
/** ring(score 0..100, {size}) — risk ring. */
export function ring(score, { size = 96, label = '' } = {}) {
  const s = Math.max(0, Math.min(100, +score || 0));
  const col = s >= 60 ? 'var(--ad-err)' : s >= 25 ? 'var(--ad-warn)' : 'var(--ad-ok)';
  const st = Math.max(6, size / 12), r = (size - st) / 2, c = 2 * Math.PI * r;
  return `<div class="ad-ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--ad-card-2)" stroke-width="${st}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${col}" stroke-width="${st}" stroke-linecap="round" stroke-dasharray="${(s / 100) * c} ${c}"/></svg><div class="ad-ring-v" style="font-size:${size / 4}px">${s}${label ? `<small>${esc(label)}</small>` : ''}</div></div>`;
}
/** hbars(items:[{label, value, display, sub, logo}]) */
export function hbars(items, { max } = {}) {
  if (!items || !items.length) return empty(L('Chưa có dữ liệu', 'No data yet'), 'chart');
  const m = max || Math.max(1, ...items.map((i) => +i.value || 0));
  return items.map((i) => `<div class="ad-hbar"><span class="ad-row nw" style="min-width:0">${i.logo !== undefined ? exLogo(i.label, i.logo, 'sm') : ''}<span class="ad-trunc">${esc(i.label)}</span></span><span class="ad-hbar-t"><i style="width:${Math.max(1.5, ((+i.value || 0) / m) * 100)}%"></i></span><span class="ad-num ad-right ad-nowrap">${i.display ?? fmt.compact(i.value)}${i.sub ? ` <span class="ad-xs ad-muted">${i.sub}</span>` : ''}</span></div>`).join('');
}
export const legend = (items) => `<div class="ad-legend">${items.map(([l, c]) => `<span><i style="background:${c}"></i>${esc(l)}</span>`).join('')}</div>`;

// ------------------------------------------------------------------------------------------------ DataTable
/* new DataTable(el, {id, columns, fetch(state)->{rows,total,page,perPage,lastPage} | client rows, perPage, search,
 *   filters:[{key,label,options,value}], tabs:{key,items,value,style:'tabs'|'chips'|'utabs'}, selectable, rowId,
 *   bulk:[{label, icon, tone, run(ids, rows)}], rowClick(row,tr), onAction:{name(row, btn, table)}, empty, exportName,
 *   sort:{key,dir}, compact, toolbarLeft, toolbarRight, counter(total)->html, client:true, rowCls(row)}) */
export class DataTable {
  constructor(el, o) {
    this.el = el; this.o = Object.assign({ perPage: 15, selectable: false, rowId: (r) => r.id, empty: L('Không có dữ liệu', 'No data found'), search: false, filters: [], columnChooser: true }, o);
    const hiddenSaved = this.o.id ? ls.json('ad-cols:' + this.o.id, null) : null;
    this.hidden = new Set(hiddenSaved || this.o.columns.filter((c) => c.hidden).map((c) => c.key));
    this.state = { page: 1, perPage: this.o.perPage, q: (this.o.search && this.o.search.value) || '', sort: (this.o.sort && this.o.sort.key) || '', dir: (this.o.sort && this.o.sort.dir) || 'desc', filters: {}, tab: this.o.tabs ? this.o.tabs.value : '' };
    for (const f of this.o.filters) this.state.filters[f.key] = f.value ?? '';
    this.rows = []; this.total = 0; this.lastPage = 1; this.sel = new Set(); this.loading = false; this.error = null; this.seq = 0;
    this.render(); this.bind(); this.load();
  }
  cols() { return this.o.columns.filter((c) => !this.hidden.has(c.key)); }
  render() {
    const o = this.o;
    const tabs = o.tabs ? (o.tabs.style === 'chips' ? chipsHtml(o.tabs.items, this.state.tab, 'data-dt-tab') : tabsHtml(o.tabs.items, this.state.tab, 'data-dt-tab', o.tabs.style === 'utabs' ? 'ad-utabs' : 'ad-tabs')) : '';
    const filters = o.filters.map((f) => selectHtml('f_' + f.key, f.options, this.state.filters[f.key], { attrs: `data-dt-filter="${esc(f.key)}"`, label: f.label })).join('');
    const right = `${o.toolbarRight || ''}${o.columnChooser ? `<button type="button" class="ad-btn-2 is-sm" data-dt-cols aria-expanded="false" title="${L('Chọn cột', 'Columns')}">${icon('columns')}<span class="ad-hide-sm">${L('Cột', 'Columns')}</span></button>` : ''}${o.exportName ? `<button type="button" class="ad-btn-2 is-sm" data-dt-csv title="CSV">${icon('download')}<span>CSV</span></button>` : ''}`;
    this.el.innerHTML = `<div class="ad-dt">${tabs ? `<div>${tabs}</div>` : ''}<div class="ad-tb"><div class="ad-tb-l">${o.search ? searchHtml(o.search.placeholder, this.state.q) : ''}${filters}${o.toolbarLeft || ''}<span class="ad-tb-count" data-dt-count></span></div><div class="ad-tb-r">${right}</div></div><div class="ad-bulk" data-dt-bulk hidden></div><div class="ad-tw"><table class="ad-table${o.compact ? ' is-compact' : ''}"><thead></thead><tbody></tbody></table></div><div class="ad-pg" data-dt-pg></div></div>`;
    this.thead = $('thead', this.el); this.tbody = $('tbody', this.el);
    this.renderHead();
  }
  renderHead() {
    const cb = this.o.selectable ? `<th class="c-cb"><input type="checkbox" class="ad-cb" data-dt-all aria-label="${L('Chọn tất cả', 'Select all')}"></th>` : '';
    this.thead.innerHTML = `<tr>${cb}${this.cols().map((c) => {
      const sk = c.sort === true ? c.key : c.sort;
      const as = sk && this.state.sort === sk ? (this.state.dir === 'asc' ? 'ascending' : 'descending') : 'none';
      return `<th class="${c.cls || ''}${sk ? ' is-sort' : ''}" ${sk ? `data-dt-sort="${esc(sk)}" aria-sort="${as}" tabindex="0"` : ''} ${c.width ? `style="width:${c.width}"` : ''}>${esc(c.label)}${sk ? `<span class="ad-sorti">${icon(as === 'ascending' ? 'arrowUp' : as === 'descending' ? 'arrowDown' : 'sort')}</span>` : ''}</th>`;
    }).join('')}</tr>`;
  }
  async load() {
    const my = ++this.seq; this.loading = true; this.error = null;
    if (!this.rows.length) this.paintBody();
    else this.tbody.style.opacity = '.55';
    let res;
    try { res = await this.o.fetch(this.state); } catch (e) { res = { error: String(e && e.message || e) }; }
    if (my !== this.seq) return;
    this.loading = false; this.tbody.style.opacity = '';
    if (!res || res.error) { this.error = (res && res.error) || L('Không tải được dữ liệu', 'Could not load data'); this.rows = []; this.total = 0; }
    else if (this.o.client) {
      let rows = res.rows || [];
      const q = this.state.q.toLowerCase();
      if (q) rows = rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
      if (this.state.sort) { const k = this.state.sort, d = this.state.dir === 'asc' ? 1 : -1; rows = rows.slice().sort((a, b) => { const x = a[k], y = b[k]; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true })) * d; }); }
      this.all = rows; this.total = rows.length; this.lastPage = Math.max(1, Math.ceil(rows.length / this.state.perPage));
      if (this.state.page > this.lastPage) this.state.page = this.lastPage;
      this.rows = rows.slice((this.state.page - 1) * this.state.perPage, this.state.page * this.state.perPage);
    } else { this.rows = res.rows || []; this.total = res.total ?? this.rows.length; this.lastPage = res.lastPage || Math.max(1, Math.ceil(this.total / this.state.perPage)); if (res.page) this.state.page = res.page; }
    this.paintBody(); this.paintPager(); this.paintBulk();
    if (this.o.onLoad) this.o.onLoad(this);
  }
  paintBody() {
    const n = this.cols().length + (this.o.selectable ? 1 : 0);
    const cnt = $('[data-dt-count]', this.el);
    if (cnt) cnt.innerHTML = this.loading && !this.rows.length ? '' : this.o.counter ? this.o.counter(this.total) : '';
    if (this.loading && !this.rows.length) { this.tbody.innerHTML = Array.from({ length: 8 }, () => `<tr class="ad-sk-row">${Array.from({ length: n }, (_, i) => `<td><span class="ad-sk-line ${i % 3 === 0 ? 'w80' : i % 3 === 1 ? 'w60' : 'w40'}"></span></td>`).join('')}</tr>`).join(''); return; }
    if (this.error) { this.tbody.innerHTML = `<tr><td colspan="${n}">${errorBox(this.error)}</td></tr>`; return; }
    if (!this.rows.length) { this.tbody.innerHTML = `<tr><td colspan="${n}">${typeof this.o.empty === 'function' ? this.o.empty(this) : empty(this.o.empty)}</td></tr>`; return; }
    this.tbody.innerHTML = this.rows.map((r, i) => {
      const id = this.o.rowId(r); const sel = this.sel.has(String(id));
      return `<tr data-i="${i}" class="${sel ? 'is-sel' : ''}${this.o.rowClick ? ' is-click' : ''} ${this.o.rowCls ? this.o.rowCls(r) : ''}">${this.o.selectable ? `<td class="c-cb"><input type="checkbox" class="ad-cb" data-dt-sel="${esc(id)}" ${sel ? 'checked' : ''} ${this.o.canSelect && !this.o.canSelect(r) ? 'disabled' : ''} aria-label="${L('Chọn dòng', 'Select row')}"></td>` : ''}${this.cols().map((c) => `<td class="${c.cls || ''}">${c.render ? c.render(r, this) : esc(r[c.key] ?? '—')}</td>`).join('')}</tr>`;
    }).join('');
    const all = $('[data-dt-all]', this.el);
    if (all) { const ids = this.rows.map((r) => String(this.o.rowId(r))); const k = ids.filter((x) => this.sel.has(x)).length; all.checked = k > 0 && k === ids.length; all.indeterminate = k > 0 && k < ids.length; }
  }
  paintPager() {
    const pg = $('[data-dt-pg]', this.el);
    if (!this.total) { pg.innerHTML = ''; return; }
    const from = (this.state.page - 1) * this.state.perPage + 1, to = Math.min(this.total, this.state.page * this.state.perPage);
    pg.innerHTML = `<p>${L(`Hiển thị ${from}–${to} trên ${this.total} kết quả`, `Showing ${from} to ${to} of ${this.total} results`)}</p><div class="ad-pg-r">${selectHtml('pp', [10, 15, 20, 50, 100].map((v) => [v, `${v} / ${L('trang', 'page')}`]), this.state.perPage, { attrs: 'data-dt-pp', label: L('Số dòng mỗi trang', 'Rows per page') })}<button type="button" class="ad-pg-b" data-dt-page="${this.state.page - 1}" ${this.state.page <= 1 ? 'disabled' : ''}>${L('Trước', 'Previous')}</button><span>${L(`Trang ${this.state.page} / ${this.lastPage}`, `Page ${this.state.page} of ${this.lastPage}`)}</span><button type="button" class="ad-pg-b" data-dt-page="${this.state.page + 1}" ${this.state.page >= this.lastPage ? 'disabled' : ''}>${L('Sau', 'Next')}</button></div>`;
  }
  paintBulk() {
    const b = $('[data-dt-bulk]', this.el); if (!b) return;
    const n = this.sel.size;
    if (!this.o.bulk || !n) { b.hidden = true; return; }
    b.hidden = false;
    b.innerHTML = `<span>${this.o.bulkLabel ? this.o.bulkLabel(n) : L(`Đã chọn <b>${n}</b> dòng`, `<b>${n}</b> selected`)}</span>${this.o.bulk.map((x, i) => `<button type="button" class="${x.tone === 'danger' ? 'ad-btn-danger' : x.tone === 'ok' ? 'ad-btn-ok' : 'ad-btn-2'} is-sm" data-dt-bulk-i="${i}">${x.icon ? icon(x.icon) : ''}${esc(x.label)}</button>`).join('')}<button type="button" class="ad-btn-ghost is-sm" data-dt-bulk-clear>${L('Bỏ chọn', 'Clear')}</button>`;
  }
  selectedRows() { const pool = this.o.client ? this.all || this.rows : this.rows; return pool.filter((r) => this.sel.has(String(this.o.rowId(r)))); }
  bind() {
    const el = this.el;
    const onSearch = debounce((v) => { this.state.q = v; this.state.page = 1; this.load(); }, 400);
    el.addEventListener('input', (e) => { if (e.target.matches('[data-search]')) { const x = $('[data-search-clear]', el); if (x) x.hidden = !e.target.value; onSearch(e.target.value.trim()); } });
    el.addEventListener('change', (e) => {
      const t = e.target;
      if (t.matches('[data-dt-filter]')) { this.state.filters[t.dataset.dtFilter] = t.value; this.state.page = 1; this.sel.clear(); this.load(); }
      else if (t.matches('[data-dt-pp]')) { this.state.perPage = +t.value; this.state.page = 1; this.load(); }
      else if (t.matches('[data-dt-sel]')) { const id = t.dataset.dtSel; if (t.checked) this.sel.add(id); else this.sel.delete(id); t.closest('tr').classList.toggle('is-sel', t.checked); this.paintBody(); this.paintBulk(); }
      else if (t.matches('[data-dt-all]')) { this.rows.forEach((r) => { if (this.o.canSelect && !this.o.canSelect(r)) return; const id = String(this.o.rowId(r)); if (t.checked) this.sel.add(id); else this.sel.delete(id); }); this.paintBody(); this.paintBulk(); }
    });
    el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('th[data-dt-sort]')) { e.preventDefault(); e.target.click(); } });
    el.addEventListener('click', async (e) => {
      const t = e.target;
      const clr = t.closest('[data-search-clear]'); if (clr) { const i = $('[data-search]', el); i.value = ''; clr.hidden = true; this.state.q = ''; this.state.page = 1; this.load(); return; }
      const tab = t.closest('[data-dt-tab]'); if (tab) { this.setTab(tab.dataset.dtTab); return; }
      const th = t.closest('[data-dt-sort]'); if (th) { const k = th.dataset.dtSort; if (this.state.sort === k) this.state.dir = this.state.dir === 'asc' ? 'desc' : 'asc'; else { this.state.sort = k; this.state.dir = 'desc'; } this.state.page = 1; this.renderHead(); this.load(); return; }
      const pg = t.closest('[data-dt-page]'); if (pg && !pg.disabled) { this.state.page = +pg.dataset.dtPage; this.load(); this.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
      if (t.closest('[data-retry]')) { this.load(); return; }
      if (t.closest('[data-dt-cols]')) { this.colMenu(t.closest('[data-dt-cols]')); return; }
      if (t.closest('[data-dt-csv]')) { this.csv(t.closest('[data-dt-csv]')); return; }
      if (t.closest('[data-dt-bulk-clear]')) { this.sel.clear(); this.paintBody(); this.paintBulk(); return; }
      const bi = t.closest('[data-dt-bulk-i]');
      if (bi) { const x = this.o.bulk[+bi.dataset.dtBulkI]; const rows = this.selectedRows(); bi.disabled = true; const done = await x.run(rows.map((r) => this.o.rowId(r)), rows, this); bi.disabled = false; if (done !== false) { this.sel.clear(); this.load(); } return; }
      const act = t.closest('[data-act]');
      if (act && this.tbody.contains(act)) { e.stopPropagation(); const tr = act.closest('tr'); const row = this.rows[+tr.dataset.i]; const fn = this.o.onAction && this.o.onAction[act.dataset.act]; if (fn) fn(row, act, this); return; }
      if (t.closest('a,button,input,select,textarea,label,[data-copy]')) return;
      const tr = t.closest('tbody tr[data-i]');
      if (tr && this.o.rowClick) { $$('tr.is-focus', this.tbody).forEach((x) => x.classList.remove('is-focus')); tr.classList.add('is-focus'); this.o.rowClick(this.rows[+tr.dataset.i], tr, this); }
    });
  }
  setTab(v) { this.state.tab = v; this.state.page = 1; this.sel.clear(); $$('[data-dt-tab]', this.el).forEach((b) => { const on = b.dataset.dtTab === String(v); b.setAttribute('aria-selected', String(on)); if (b.classList.contains('ad-chip')) b.setAttribute('aria-pressed', String(on)); }); this.load(); }
  setFilter(k, v) { this.state.filters[k] = v; const s = $(`[data-dt-filter="${CSS.escape(k)}"]`, this.el); if (s) s.value = v; this.state.page = 1; this.load(); }
  reload() { return this.load(); }
  colMenu(btn) {
    if (btn.getAttribute('aria-expanded') === 'true') { closePopovers(); return; }
    const p = popover(btn, `<div class="ad-pop-h ad-xs ad-muted">${L('Hiện / ẩn cột', 'Show / hide columns')}</div>${this.o.columns.filter((c) => c.label && !c.nohide).map((c) => `<label class="ad-check"><input type="checkbox" data-col="${esc(c.key)}" ${this.hidden.has(c.key) ? '' : 'checked'}> ${esc(c.label)}</label>`).join('')}<div style="padding:.375rem .5rem 0"><button type="button" class="ad-btn-ghost is-xs" data-col-reset>${L('Mặc định', 'Reset')}</button></div>`, { cls: 'ad-colmenu' });
    const anchor = btn.getBoundingClientRect();
    const below = W.innerHeight - anchor.bottom - 8;
    const above = anchor.top - 8;
    if (p.offsetHeight > below && above > below) {
      p.style.maxHeight = `${above - 6}px`;
      p.style.top = `${anchor.top + W.scrollY - p.offsetHeight - 6}px`;
    } else {
      p.style.maxHeight = `${Math.max(0, below - 6)}px`;
    }
    $('input, button', p)?.focus({ preventScroll: true });
    p.addEventListener('keydown', (e) => { if (e.key === 'Escape') btn.focus(); });
    p.addEventListener('change', (e) => { const k = e.target.dataset.col; if (!k) return; if (e.target.checked) this.hidden.delete(k); else this.hidden.add(k); if (this.o.id) ls.setJson('ad-cols:' + this.o.id, [...this.hidden]); this.renderHead(); this.paintBody(); });
    p.addEventListener('click', (e) => { if (e.target.closest('[data-col-reset]')) { this.hidden = new Set(this.o.columns.filter((c) => c.hidden).map((c) => c.key)); if (this.o.id) ls.del('ad-cols:' + this.o.id); this.renderHead(); this.paintBody(); closePopovers(); btn.focus(); } });
  }
  async csv(btn) {
    if (this.loading) return toast(L('Đang tải bảng. Hãy thử lại sau khi tải xong.', 'The table is still loading. Try again once it is ready.'), 'warn');
    if (this.error) return toast(this.error, 'err');
    if (!this.total) return toast(L('Không có dòng để xuất.', 'There are no rows to export.'));
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    const total = this.total;
    const limit = 1000;
    const cols = this.cols().filter((c) => c.label && c.key !== 'actions').map((c) => ({ label: c.label, value: (r) => (c.csv ? c.csv(r) : r[c.key] !== undefined && typeof r[c.key] !== 'object' ? r[c.key] : String(c.render ? c.render(r, this) : '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()) }));
    try {
      let rows = this.o.client ? this.all || this.rows : this.rows;
      if (!this.o.client && total > rows.length) {
        const state = { ...this.state, filters: { ...this.state.filters }, perPage: 100 };
        const target = Math.min(total, limit);
        rows = [];
        for (let page = 1; rows.length < target; page++) {
          const result = await this.o.fetch({ ...state, page });
          if (result?.error || !result?.rows?.length || (result.page && result.page !== page)) {
            throw new Error(result?.error || L('Không tải đủ dữ liệu để xuất CSV. Vui lòng thử lại.', 'Could not load the rows for CSV export. Please try again.'));
          }
          rows.push(...result.rows);
          if (result.lastPage === page) break;
        }
        rows = rows.slice(0, target);
      }
      if (!btn.isConnected) return;
      download(`${this.o.exportName}-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows, cols));
      toast(total > limit && rows.length === limit
        ? L(`Đã xuất ${limit} / ${total} dòng. Lọc thêm để xuất các dòng còn lại.`, `Exported ${limit} of ${total} rows. Narrow the filters to export the remaining rows.`)
        : L(`Đã xuất ${rows.length} dòng`, `Exported ${rows.length} rows`));
    } catch (error) {
      if (btn.isConnected) toast(error.message || L('Không xuất được CSV.', 'Could not export CSV.'), 'err');
    } finally {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
    }
  }
}
/** Helper: a server fetch adapter for DataTable from an endpoint + param mapper. */
export function serverFetch(apiGet, path, map = (s) => ({}), key) {
  return async (s) => {
    const r = await apiGet(path, { page: s.page, per_page: s.perPage, ...(s.sort ? { sort_by: s.sort, sort_direction: s.dir } : {}), ...(s.q ? { search: s.q } : {}), ...cleanFilters(s.filters), ...map(s) });
    if (!r.ok) return { error: errText(r, L) };
    const { listOf } = await import('./api.js');
    const l = listOf(r, key);
    return { rows: l.rows, total: l.total, page: l.page, lastPage: l.lastPage, raw: l.raw };
  };
}
const cleanFilters = (f) => Object.fromEntries(Object.entries(f || {}).filter(([, v]) => v !== '' && v !== undefined && v !== null));
export { cents, fmt, esc, L, lang, adminHref };
