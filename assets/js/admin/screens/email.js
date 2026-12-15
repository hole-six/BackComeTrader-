/* BackComTrader admin: customer e-mail system (owner request 2026-12-04).
 *   /admin/marketing/campaigns          emailCampaigns  — sending queue + daily limits (Gmail pacing) and the campaign list
 *   /admin/marketing/campaigns/new|:id  emailCompose    — write, preview (desktop / phone), test, save, schedule or send
 *   /admin/marketing/automations        emailAutomations — the automatic e-mails (all OFF until the owner turns them on)
 * Also exports announcementEmailDialog() used by screens/announce.js ("Gửi email" for an announcement).
 * API: /api/admin/email/* (permission broadcast.send). Mail goes out through one Gmail account, so everything is paced:
 * small batches, only between the sending hours, under a daily cap that grows slowly (warm-up). OWNER: email. */
import { $, $$, esc, L, lang, fmt, adminHref, dateTime, rel, debounce, LANG_OPTIONS } from '../core.js';
import { api, errText } from '../api.js';
import { icon, pageHeader, card, kpi, badge, toast, toastErr, confirm, formDialog, openDialog, DataTable, empty, errorBox, loading, fieldHtml, wireFields, showErrors } from '../ui.js';

// ------------------------------------------------------------------------------------------------ shared helpers
const TZ_MS = 7 * 3600e3; // Asia/Ho_Chi_Minh: UTC+7, no DST
const isoToLocal = (iso) => { const ms = Date.parse(iso || ''); return Number.isFinite(ms) ? new Date(ms + TZ_MS).toISOString().slice(0, 16) : ''; };
const localToIso = (s) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s || '') ? new Date(Date.parse(s + ':00Z') - TZ_MS).toISOString() : null);
const pick = (o) => (o && typeof o === 'object' ? o[lang] || o.vi || o.en || '' : o || '');
const n0 = (x) => fmt.num(+x || 0);
const kb = (b) => `${((+b || 0) / 1024).toFixed(1)} KB`;
const hh = (h) => `${String(+h || 0).padStart(2, '0')}:00`;
/** #ad-page is reused by every screen: listeners on it are removed when the screen is left. */
const listen = (ctx, node, type, fn) => { node.addEventListener(type, fn); ctx.onCleanup(() => node.removeEventListener(type, fn)); };
const isUrl = (u) => /^https?:\/\/\S+$/i.test(u) || /^\/[^\s]*$/.test(u);

export const SEG_TYPES = [
  ['all', L('Tất cả khách đã xác minh email', 'All customers with a verified e-mail')],
  ['not_backcom', L('Chưa làm backcom (chưa liên kết tài khoản sàn)', 'Not on rebates yet (no broker account linked)')],
  ['active', L('Đang giao dịch (có hoàn phí 30 ngày qua)', 'Trading (rebates in the last 30 days)')],
  ['broker', L('Theo sàn', 'By broker')],
  ['inactive', L('Lâu không đăng nhập (N ngày)', 'Not signed in for N days')],
  ['emails', L('Danh sách email tự nhập', 'A list of e-mails I type in')],
];
const BROKERS = [['exness', 'Exness'], ['xm', 'XM'], ['vantage', 'Vantage']];
// e-mails exist in Vietnamese and English; every other language reads the English text (server/mail/templates.mjs), so a customer language filter lists all site languages
const LOCALES = [['', L('Mọi ngôn ngữ', 'All languages')], ...LANG_OPTIONS.map(([c, n]) => [c, `${n} (${c.toUpperCase()})`])];
const ST = {
  draft: [L('Nháp', 'Draft'), 'muted'], scheduled: [L('Đã hẹn giờ', 'Scheduled'), 'info'], sending: [L('Đang gửi', 'Sending'), 'warn'],
  done: [L('Đã gửi xong', 'Done'), 'success'], cancelled: [L('Đã huỷ', 'Cancelled'), 'danger'],
};
const stBadge = (s) => badge(s, (ST[s] || [s])[0], (ST[s] || [])[1]);
const parseSeg = (s) => { if (s && typeof s === 'string') { try { return JSON.parse(s); } catch (e) { return { type: s }; } } return s && typeof s === 'object' ? s : { type: 'all' }; };
/** Plain-words label for a segment object. */
export function segLabel(seg) {
  const s = parseSeg(seg);
  if (s.type === 'broker') return L(`Theo sàn: ${(BROKERS.find((b) => b[0] === s.broker) || [, s.broker || '?'])[1]}`, `Broker: ${(BROKERS.find((b) => b[0] === s.broker) || [, s.broker || '?'])[1]}`);
  if (s.type === 'inactive') return L(`Lâu không đăng nhập (${s.days || 30} ngày)`, `Not signed in for ${s.days || 30} days`);
  if (s.type === 'emails') return L(`Danh sách email tự nhập (${(s.emails || []).length})`, `Typed e-mail list (${(s.emails || []).length})`);
  return (SEG_TYPES.find((t) => t[0] === s.type) || [, s.type || '—'])[1];
}
const locLabel = (l) => (l === 'vi' ? 'VI' : l === 'en' ? 'EN' : L('Mọi ngôn ngữ', 'All languages'));
const ERR = {
  required: L('Bắt buộc', 'Required'), too_long: L('Quá dài', 'Too long'), invalid: L('Không hợp lệ', 'Invalid'),
  invalid_link: L('Link không hợp lệ: chỉ dùng https://… hoặc đường dẫn bắt đầu bằng /', 'Invalid link: use https://… or a path starting with /'),
  in_past: L('Thời gian phải ở tương lai', 'The time must be in the future'), empty_segment: L('Không có khách nào trong nhóm này', 'Nobody is in this group'),
  too_many: L('Quá nhiều email', 'Too many e-mails'), not_editable: L('Chiến dịch này không sửa được nữa', 'This campaign can no longer be edited'),
};
const FIELD = { segment: 'seg_type', 'segment.type': 'seg_type', 'segment.broker': 'seg_broker', 'segment.days': 'seg_days', 'segment.emails': 'seg_emails', emails: 'seg_emails', when: 'scheduled_at' };
const errMap = (errors) => Object.fromEntries(Object.entries(errors || {}).map(([k, v]) => { const c = Array.isArray(v) ? v[0] : v; return [FIELD[k] || k, [ERR[c] || c]]; }));

const STYLE = `
.ad-em-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:1.25rem;align-items:start}
@media (max-width:1180px){.ad-em-grid{grid-template-columns:minmax(0,1fr)}}
.ad-em-side{position:sticky;top:5rem;display:flex;flex-direction:column;gap:.75rem;min-width:0}
@media (max-width:1180px){.ad-em-side{position:static}}
.ad-em-frame{overflow:auto;background:#e9e7e1;border-radius:.75rem;border:1px solid var(--ad-line);padding:.75rem;max-height:75vh}
.ad-em-frame iframe{display:block;margin:0 auto;border:0;background:#fff;width:600px;max-width:none;height:560px;border-radius:.375rem;box-shadow:0 1px 4px rgb(0 0 0 / .12)}
.ad-em-frame.is-phone iframe{width:375px}
.ad-em-tools{display:flex;gap:.25rem;flex-wrap:wrap;margin-bottom:.25rem}
.ad-em-img{display:flex;gap:.75rem;align-items:center;flex-wrap:wrap}
.ad-em-img img{width:9rem;max-height:5.5rem;object-fit:cover;border-radius:.5rem;border:1px solid var(--ad-line-2)}
.ad-em-cnt{min-height:3.25rem}
.ad-em-meta{display:flex;flex-wrap:wrap;gap:.25rem .75rem;font-size:.75rem;color:var(--ad-muted);margin:.5rem 0}
.ad-em-meta b{color:var(--ad-text);font-weight:600}
.ad-em-facts{display:flex;flex-wrap:wrap;gap:.375rem 1.25rem;font-size:.8125rem;color:var(--ad-text-2)}
.ad-em-facts b{color:var(--ad-text)}
.ad-em-prog{min-width:8rem}
.ad-em-prog .ad-meter{margin-bottom:.25rem}
.ad-em-auto{padding:1rem 1.125rem;display:flex;flex-direction:column;gap:.625rem}
.ad-em-auto h3{font-size:.9375rem;font-weight:600;color:var(--ad-text)}
.ad-em-cnts{display:flex;flex-wrap:wrap;gap:.25rem 1rem;font-size:.75rem;color:var(--ad-muted)}
.ad-em-cnts b{color:var(--ad-text)}
.ad-em-acts{display:flex;flex-wrap:wrap;gap:.375rem}
.ad-em-acts .ad-btn-2{flex:0 1 auto}
`;
function style() { if (!document.getElementById('ad-em-css')) { const s = document.createElement('style'); s.id = 'ad-em-css'; s.textContent = STYLE; document.head.appendChild(s); } }

// ------------------------------------------------------------------------------------------------ segment chooser
/** HTML for the recipients chooser. simple = no typed e-mail list (announcement dialog). */
export function segmentHtml({ segment, locale = '', simple = false } = {}) {
  const s = parseSeg(segment);
  const types = simple ? SEG_TYPES.filter((t) => t[0] !== 'emails') : SEG_TYPES;
  return `<div class="ad-fgrid" data-seg>
    ${fieldHtml({ name: 'seg_type', type: 'select', label: L('Gửi cho ai', 'Who gets it'), options: types, span: 2 }, s.type || 'all')}
    ${fieldHtml({ name: 'seg_broker', type: 'select', label: L('Sàn', 'Broker'), options: BROKERS }, s.broker || 'exness')}
    ${fieldHtml({ name: 'seg_days', type: 'number', label: L('Số ngày không đăng nhập', 'Days without signing in'), min: 1, max: 3650, step: 1 }, s.days || 30)}
    ${simple ? '' : fieldHtml({ name: 'seg_emails', type: 'textarea', label: L('Danh sách email', 'E-mail list'), rows: 4, span: 2, placeholder: 'a@gmail.com\nb@gmail.com', hint: L('Mỗi dòng một email (hoặc cách nhau bằng dấu phẩy). Chỉ email của khách đã có tài khoản mới được gửi.', 'One e-mail per line (or comma-separated). Only e-mails of existing customers are sent to.') }, (s.emails || []).join('\n'))}
    ${fieldHtml({ name: 'locale', type: 'select', label: L('Ngôn ngữ của khách', 'Customer language'), options: LOCALES, hint: L('“Mọi ngôn ngữ”: mỗi khách nhận theo ngôn ngữ họ dùng.', '“All languages”: each customer gets their own language.') }, locale || '')}
    <div class="span2 ad-em-cnt" data-seg-count></div>
    <p class="ad-hint span2">${icon('shieldCheck', 's4')} ${L('Chỉ gửi cho khách đã xác minh email và không tắt nhận email. Mỗi email đều có link huỷ nhận.', 'Only customers with a verified e-mail who did not opt out are mailed. Every e-mail has an unsubscribe link.')}</p>
  </div>`;
}
function readSegment(root) {
  const v = (n) => { const x = root.querySelector(`[name="${n}"]`); return x ? x.value.trim() : ''; };
  const type = v('seg_type') || 'all';
  const segment = { type };
  if (type === 'broker') segment.broker = v('seg_broker') || 'exness';
  if (type === 'inactive') segment.days = Math.max(1, Math.min(3650, parseInt(v('seg_days'), 10) || 30));
  if (type === 'emails') segment.emails = [...new Set(v('seg_emails').split(/[\s,;]+/).map((x) => x.toLowerCase()).filter(Boolean))];
  return { segment, locale: v('locale') };
}
/** Wire the chooser inside root: show/hide fields, live recipient count (debounced). Returns {read, last, refresh}. */
export function wireSegment(root, { onChange } = {}) {
  const box = $('[data-seg]', root);
  const show = (n, on) => { const f = $(`[data-field="${n}"]`, box); if (f) f.hidden = !on; };
  const sync = () => { const t = ($('[name=seg_type]', box) || {}).value; show('seg_broker', t === 'broker'); show('seg_days', t === 'inactive'); show('seg_emails', t === 'emails'); };
  const out = $('[data-seg-count]', box);
  let seq = 0; let last = null;
  const count = async () => {
    const my = ++seq; const q = readSegment(box);
    if (q.segment.type === 'emails' && !q.segment.emails.length) { last = null; out.innerHTML = `<p class="ad-xs ad-muted">${L('Nhập ít nhất một email để đếm người nhận.', 'Type at least one e-mail to count the recipients.')}</p>`; return; }
    out.innerHTML = `<p class="ad-xs ad-muted"><span class="ad-spin sm"></span> ${L('Đang đếm người nhận…', 'Counting recipients…')}</p>`;
    const r = await api.post('/api/admin/email/segment-count', q);
    if (my !== seq || !box.isConnected) return;
    if (!r.ok) { last = null; out.innerHTML = `<p class="ad-xs t-err">${esc(errText(r, L))}</p>`; return; }
    last = r.data || {};
    const um = Array.isArray(last.unmatched) ? last.unmatched.length : +last.unmatched || 0;
    const umList = Array.isArray(last.unmatched) && last.unmatched.length ? `: ${esc(last.unmatched.slice(0, 5).join(', '))}${last.unmatched.length > 5 ? '…' : ''}` : '';
    out.innerHTML = `<div class="ad-note ${last.recipients ? 'gold' : 'warn'}">${icon('users')}<div><p><b class="ad-num" style="font-size:1rem">${n0(last.recipients)}</b> ${L('khách sẽ nhận email này', 'customers will get this e-mail')}</p>
      <p class="ad-xs" style="margin-top:.25rem">${last.opted_out ? L(`${n0(last.opted_out)} khách đã tắt nhận email nên được bỏ qua.`, `${n0(last.opted_out)} customers opted out and are skipped.`) : ''}${um ? ' ' + L(`${n0(um)} email không khớp khách nào (bỏ qua)${umList}.`, `${n0(um)} e-mails match no customer (skipped)${umList}.`) : ''}${last.eta_at ? ' ' + L(`Nếu gửi bây giờ, dự kiến gửi xong lúc <b>${esc(dateTime(last.eta_at))}</b>.`, `If sent now, expected to finish at <b>${esc(dateTime(last.eta_at))}</b>.`) : ''}</p></div></div>`;
  };
  const dCount = debounce(count, 500);
  const onEv = (e) => { if (!e.target.name || !/^(seg_|locale$)/.test(e.target.name)) return; sync(); if (e.type === 'change' || e.target.tagName === 'TEXTAREA' || e.target.type === 'number') dCount(); if (onChange) onChange(); };
  box.addEventListener('change', onEv); box.addEventListener('input', onEv);
  sync(); count();
  return { read: () => readSegment(box), last: () => last, refresh: count };
}

// ------------------------------------------------------------------------------------------------ preview pane
/** Preview block: VI/EN + desktop/phone toggles, subject + size line, iframe (srcdoc, sandboxed, no scripts). */
function previewHtml({ title = L('Xem trước', 'Preview'), locale = 'vi' } = {}) {
  return `<div data-pv><div class="ad-row sb" style="gap:.5rem"><b>${esc(title)}</b><div class="ad-row" role="group">
    <button type="button" class="ad-chip" data-pv-l="vi" aria-pressed="${locale !== 'en'}">VI</button><button type="button" class="ad-chip" data-pv-l="en" aria-pressed="${locale === 'en'}">EN</button>
    <button type="button" class="ad-chip" data-pv-w="desk" aria-pressed="true">${icon('server', 's4')}${L('Máy tính', 'Desktop')}</button><button type="button" class="ad-chip" data-pv-w="phone" aria-pressed="false">${icon('phone', 's4')}${L('Điện thoại', 'Phone')}</button></div></div>
    <div class="ad-em-meta" data-pv-meta></div>
    <div class="ad-em-frame" data-pv-box><iframe data-pv-f sandbox="allow-same-origin" referrerpolicy="no-referrer" title="${esc(L('Xem trước email', 'E-mail preview'))}"></iframe></div></div>`;
}
/** fetcher(locale) -> api result with data {subject, html, size_bytes}. Returns {refresh, locale()}. */
function wirePreview(root, fetcher, { locale = 'vi' } = {}) {
  const pv = $('[data-pv]', root); const f = $('[data-pv-f]', pv); const meta = $('[data-pv-meta]', pv); const frame = $('[data-pv-box]', pv);
  let loc = locale === 'en' ? 'en' : 'vi'; let seq = 0;
  const fit = () => { try { const d = f.contentDocument; if (d && d.documentElement) f.style.height = Math.max(320, d.documentElement.scrollHeight + 4) + 'px'; } catch (e) { /* cross-origin: keep fixed height */ } };
  f.addEventListener('load', () => { fit(); setTimeout(fit, 250); });
  const refresh = async () => {
    const my = ++seq; meta.innerHTML = `<span class="ad-spin sm"></span>`;
    const r = await fetcher(loc);
    if (my !== seq || !pv.isConnected) return;
    if (!r || !r.ok) { meta.innerHTML = `<span class="t-err">${esc(errText(r, L))}</span>`; return; }
    const d = r.data || {};
    const big = (+d.size_bytes || 0) > 100 * 1024;
    meta.innerHTML = `<span>${L('Tiêu đề', 'Subject')}: <b>${esc(d.subject || '—')}</b></span>${d.size_bytes ? `<span class="${big ? 't-warn' : ''}">${L('Dung lượng', 'Size')}: <b>${esc(kb(d.size_bytes))}</b>${big ? ' — ' + L('Gmail sẽ cắt bớt email trên 102 KB', 'Gmail clips e-mails over 102 KB') : ''}</span>` : ''}`;
    f.srcdoc = d.html || '';
  };
  pv.addEventListener('click', (e) => {
    const l = e.target.closest('[data-pv-l]'); if (l) { loc = l.dataset.pvL; $$('[data-pv-l]', pv).forEach((x) => x.setAttribute('aria-pressed', String(x === l))); refresh(); return; }
    const w = e.target.closest('[data-pv-w]'); if (w) { $$('[data-pv-w]', pv).forEach((x) => x.setAttribute('aria-pressed', String(x === w))); frame.classList.toggle('is-phone', w.dataset.pvW === 'phone'); setTimeout(fit, 30); }
  });
  return { refresh, locale: () => loc };
}

// ------------------------------------------------------------------------------------------------ image upload (shared uploader)
async function uploadImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return { ok: false, msg: L('Chỉ nhận JPG, PNG hoặc WebP.', 'JPG, PNG or WebP only.') };
  if (file.size > 2 * 1024 * 1024) return { ok: false, msg: L('Ảnh quá 2 MB.', 'The image is over 2 MB.') };
  const fd = new FormData(); fd.append('file', file);
  const r = await api.post('/api/admin/announcements/image', undefined, { form: fd });
  if (!r.ok) return { ok: false, msg: r.status === 413 ? L('Ảnh quá 2 MB.', 'The image is over 2 MB.') : r.status === 415 ? L('Chỉ nhận JPG, PNG hoặc WebP.', 'JPG, PNG or WebP only.') : errText(r, L) };
  return { ok: true, url: r.data && r.data.url };
}

// ================================================================================================ pacing card
function paceHtml(ov) {
  const p = (ov && ov.pacing) || {}; const c = p.config || {}; const s = p.state || {}; const q = p.queue || {}; const smtp = (ov && ov.smtp) || {};
  const sent = s.sent_today || {};
  const cap = +s.bulk_cap_today || 0; const bulk = +sent.bulk || 0;
  const capPct = cap ? Math.min(100, (bulk / cap) * 100) : 0;
  const hr = +s.sent_last_hour_bulk || 0; const hcap = +c.hourly_cap || 0;
  const qTotal = (+q.transactional || 0) + (+q.lifecycle || 0) + (+q.broadcast || 0);
  const hours = `${hh(c.send_start_hour ?? 8)}–${hh(c.send_end_hour ?? 21)}`;
  const paused = s.paused_until && Date.parse(s.paused_until) > Date.now();
  const warm = c.warmup_start ? L(`Khởi động: ngày đầu ${n0(c.warmup_start)}, mỗi ngày tăng ${n0(c.warmup_step)}, tối đa ${n0((+c.daily_limit || 0) - (+c.transactional_reserve || 0))}.`, `Warm-up: ${n0(c.warmup_start)} on day one, +${n0(c.warmup_step)} a day, up to ${n0((+c.daily_limit || 0) - (+c.transactional_reserve || 0))}.`) : '';
  const notes = [
    !smtp.configured ? `<div class="ad-note err">${icon('xCircle')}<div><p class="ad-b">${L('Chưa cấu hình gửi mail (SMTP)', 'Mail (SMTP) is not configured')}</p><p class="ad-xs">${L('Chưa gửi được email nào. Thêm tài khoản Gmail ở trang Tích Hợp & Khoá.', 'No e-mail can go out yet. Add the Gmail account on the Integrations & Keys page.')} <a class="ad-link" href="${esc(adminHref('/admin/integrations'))}" data-nav>${L('Mở Tích Hợp & Khoá', 'Open Integrations & Keys')}</a></p></div></div>` : '',
    paused ? `<div class="ad-note err" data-paused>${icon('alert')}<div style="flex:1"><p class="ad-b">${L('Đang tạm dừng gửi email hàng loạt', 'Bulk sending is paused')}</p><p class="ad-xs">${s.pause_reason ? L('Lý do: ', 'Reason: ') + esc(s.pause_reason) + '. ' : ''}${L(`Tự gửi lại lúc ${esc(dateTime(s.paused_until))}.`, `Resumes by itself at ${esc(dateTime(s.paused_until))}.`)} ${L('Email xác minh và bảo mật vẫn gửi bình thường.', 'Verification and security e-mails still go out.')}</p></div><button type="button" class="ad-btn-2 is-sm" data-pace-resume>${icon('play')}${L('Tiếp tục gửi', 'Resume sending')}</button></div>` : '',
  ].join('');
  const tiles = `<div class="ad-grid ad-g4 keep2">
    ${kpi({ label: L('Đã gửi hôm nay / giới hạn', 'Sent today / limit'), value: `${n0(bulk)}<span class="ad-muted" style="font-size:.6em"> / ${n0(cap)}</span>`, ic: 'send', tone: capPct >= 100 ? 'warn' : '', sub: `<span class="ad-meter ${capPct >= 100 ? 'warn' : ''}" style="display:block;width:7rem"><i style="width:${capPct.toFixed(1)}%"></i></span>` })}
    ${kpi({ label: L('Email quan trọng hôm nay', 'Important e-mails today'), value: n0(sent.transactional), ic: 'shieldCheck', sub: L('Xác minh, đặt lại mật khẩu…', 'Verification, password reset…') })}
    ${kpi({ label: L('Trong 1 giờ qua', 'In the last hour'), value: `${n0(hr)}<span class="ad-muted" style="font-size:.6em"> / ${n0(hcap)}</span>`, ic: 'clock', tone: hcap && hr >= hcap ? 'warn' : '', sub: L('tối đa mỗi giờ', 'max per hour') })}
    ${kpi({ label: L('Đang chờ gửi', 'Waiting to send'), value: n0(qTotal), ic: 'inbox', sub: L(`Quan trọng ${n0(q.transactional)} · Tự động ${n0(q.lifecycle)} · Chiến dịch ${n0(q.broadcast)}`, `Important ${n0(q.transactional)} · Automatic ${n0(q.lifecycle)} · Campaigns ${n0(q.broadcast)}`) })}
  </div>`;
  const facts = `<div class="ad-em-facts" style="margin-top:1rem">
    <span>${icon('clock', 's4')} ${L('Giờ gửi', 'Sending hours')}: <b>${hours}</b> ${L('(giờ VN)', '(Vietnam time)')}${s.quiet_now ? ` ${badge('off', L('Đang ngoài giờ gửi', 'Outside sending hours'), 'muted')}` : ''}</span>
    ${s.next_bulk_at ? `<span>${L('Lượt gửi kế tiếp', 'Next send')}: <b>${esc(dateTime(s.next_bulk_at))}</b></span>` : ''}
    <span>${L('Gửi hết hàng đợi dự kiến', 'Queue expected to finish')}: <b>${p.eta_at ? esc(dateTime(p.eta_at)) : qTotal ? '—' : L('không còn gì chờ', 'nothing waiting')}</b></span>
    ${warm ? `<span class="ad-muted">${warm}</span>` : ''}
  </div>`;
  return card({
    title: L('Hàng đợi & giới hạn gửi', 'Queue & sending limits'),
    sub: L('Gmail cá nhân chỉ gửi được khoảng 500 người nhận mỗi ngày. Hệ thống gửi chậm, từng ít một, để tài khoản không bị khoá.', 'A personal Gmail account can reach only about 500 recipients a day. The system sends slowly, a few at a time, so the account is not blocked.'),
    actions: `<button type="button" class="ad-btn-2 is-sm" data-pace-edit>${icon('cog')}${L('Cài đặt nhịp gửi', 'Sending pace settings')}</button>`,
    body: `${notes ? `<div class="ad-stack g3" style="margin-bottom:1rem">${notes}</div>` : ''}${tiles}${facts}`,
  });
}
function paceDialog(cfg, onSaved) {
  const c = cfg || {};
  const int = (name, label, hint, o = {}) => ({ name, label, hint, type: 'number', int: true, min: 0, required: true, step: 1, ...o });
  const fields = [
    int('daily_limit', L('Tổng email tối đa mỗi ngày', 'Max e-mails per day (total)'), L('Gmail cá nhân: khoảng 500. Không nên đặt cao hơn.', 'Personal Gmail: about 500. Do not go higher.'), { min: 1, max: 2000 }),
    int('transactional_reserve', L('Giữ lại cho email quan trọng', 'Kept for important e-mails'), L('Số suất mỗi ngày dành riêng cho email xác minh, đặt lại mật khẩu…', 'Daily slots reserved for verification, password reset…'), { validate: (v, all) => (v >= all.daily_limit ? L('Phải nhỏ hơn tổng mỗi ngày', 'Must be below the daily total') : null) }),
    int('warmup_start', L('Ngày đầu gửi tối đa', 'Max on the first day'), L('Bắt đầu thấp để Gmail quen dần.', 'Start low so Gmail gets used to it.'), { min: 1 }),
    int('warmup_step', L('Mỗi ngày tăng thêm', 'Increase per day'), L('Giới hạn tăng dần mỗi ngày cho tới mức tối đa.', 'The limit grows a little every day up to the max.')),
    int('hourly_cap', L('Tối đa mỗi giờ', 'Max per hour'), '', { min: 1 }),
    int('user_gap_hours', L('Mỗi khách cách nhau ít nhất (giờ)', 'Gap per customer (hours)'), L('Không gửi 2 email tự động cho cùng một khách quá gần nhau.', 'Do not send two automatic e-mails to one customer too close together.'), { min: 1 }),
    int('gap_min_s', L('Nghỉ giữa 2 email: từ (giây)', 'Pause between e-mails: from (s)'), '', { min: 1 }),
    int('gap_max_s', L('đến (giây)', 'to (s)'), L('Mỗi lần nghỉ ngẫu nhiên trong khoảng này, giống người gửi thật.', 'Each pause is random in this range, like a real person.'), { min: 1, validate: (v, all) => (v < all.gap_min_s ? L('Phải lớn hơn hoặc bằng “từ”', 'Must be at least “from”') : null) }),
    int('user_week_max', L('Mỗi khách tối đa mỗi tuần', 'Max per customer per week'), '', { min: 1, max: 20 }),
    { name: 'send_start_hour', label: L('Bắt đầu gửi lúc (giờ VN)', 'Start sending at (VN time)'), type: 'select', options: Array.from({ length: 24 }, (_, i) => [i, hh(i)]) },
    { name: 'send_end_hour', label: L('Ngừng gửi lúc (giờ VN)', 'Stop sending at (VN time)'), type: 'select', options: Array.from({ length: 24 }, (_, i) => [i + 1, hh(i + 1)]), validate: (v, all) => (+v <= +all.send_start_hour ? L('Phải sau giờ bắt đầu', 'Must be after the start') : null) },
  ];
  let saved = null;
  return formDialog({
    title: L('Cài đặt nhịp gửi', 'Sending pace settings'), size: 'lg', fields,
    values: { daily_limit: 500, transactional_reserve: 50, warmup_start: 50, warmup_step: 25, hourly_cap: 60, gap_min_s: 20, gap_max_s: 90, user_gap_hours: 48, user_week_max: 3, send_start_hour: 8, send_end_hour: 21, ...c },
    top: `<div class="ad-note gold" style="margin-bottom:1rem">${icon('info')}<div><p>${L('Email đi qua một tài khoản Gmail cá nhân, chỉ được khoảng <b>500 người nhận mỗi ngày</b>. Gửi nhanh hoặc nhiều quá, Gmail sẽ tạm khoá tài khoản và cả email xác minh cũng không gửi được.', 'E-mail goes through one personal Gmail account, which allows about <b>500 recipients a day</b>. Sending too fast or too much makes Gmail lock the account, and even verification e-mails stop.')}</p><p class="ad-xs" style="margin-top:.25rem">${L('Nếu không chắc, giữ nguyên số mặc định. Khi Gmail báo lỗi, hệ thống tự tạm dừng rồi gửi lại sau.', 'If unsure, keep the defaults. When Gmail reports a problem, sending pauses by itself and resumes later.')}</p></div></div>`,
    onSubmit: async (v) => { const b = { ...v, send_start_hour: +v.send_start_hour, send_end_hour: +v.send_end_hour }; const r = await api.put('/api/admin/email/pacing', b); if (r.ok) saved = r.data; return r; },
  }).then((v) => { if (v && onSaved) onSaved(saved); return v; });
}

// ================================================================================================ /admin/marketing/campaigns
export async function emailCampaigns(ctx) {
  const { el } = ctx; style();
  el.innerHTML = `${pageHeader({ title: L('Chiến Dịch Email', 'Email Campaigns'), desc: L('Soạn một email và gửi cho một nhóm khách. Email được xếp hàng và gửi chậm theo giới hạn mỗi ngày của Gmail.', 'Write one e-mail and send it to a group of customers. E-mails are queued and sent slowly within Gmail’s daily limit.'), actions: `<a class="ad-btn-2 is-sm" href="${esc(adminHref('/admin/marketing/automations'))}" data-nav>${icon('bolt')}${L('Email Tự Động', 'Automated Emails')}</a><a class="ad-btn" href="${esc(adminHref('/admin/marketing/campaigns/new'))}" data-nav>${icon('plus')}${L('Chiến dịch mới', 'New campaign')}</a>` })}
  <div class="ad-stack"><div data-pace>${card({ title: L('Hàng đợi & giới hạn gửi', 'Queue & sending limits'), body: loading(3) })}</div><div data-t></div></div>`;
  let ov = null; let busy = false;
  const loadPace = async () => {
    const r = await api.get('/api/admin/email/overview');
    if (!ctx.alive()) return;
    const box = $('[data-pace]', el);
    if (!r.ok) { box.innerHTML = card({ title: L('Hàng đợi & giới hạn gửi', 'Queue & sending limits'), body: errorBox(errText(r, L)) }); return; }
    ov = r.data || {}; box.innerHTML = paceHtml(ov);
  };
  const table = new DataTable($('[data-t]', el), {
    id: 'email-campaigns', client: true, perPage: 20, columnChooser: false,
    search: { placeholder: L('Tìm theo tên, tiêu đề…', 'Search name, subject…') },
    tabs: { key: 'status', items: [['', L('Tất cả', 'All')], ...Object.entries(ST).map(([k, v]) => [k, v[0]])], value: '' },
    empty: () => empty(L('Chưa có chiến dịch nào. Bấm “Chiến dịch mới” để bắt đầu.', 'No campaigns yet. Click “New campaign” to start.'), 'mail'),
    fetch: async (s) => {
      const r = await api.get('/api/admin/email/campaigns');
      if (!r.ok) return { error: errText(r, L) };
      const all = (r.data && r.data.campaigns) || [];
      busy = all.some((x) => x.status === 'sending');
      const rows = s.tab ? all.filter((x) => x.status === s.tab) : all;
      return { rows };
    },
    columns: [
      { key: 'subject', label: L('Chiến dịch', 'Campaign'), nohide: true, render: (x) => `<div style="min-width:12rem;max-width:26rem"><b class="ad-trunc" style="display:block;color:var(--ad-text)">${esc(x.name || x.subject)}</b>${x.name && x.name !== x.subject ? `<span class="ad-xs ad-muted ad-trunc" style="display:block">${esc(x.subject)}</span>` : ''}${x.announcement_id ? `<span class="ad-xs ad-muted">${icon('bell', 's4')} ${L('Từ thông báo', 'From announcement')} #${esc(x.announcement_id)}</span>` : ''}</div>` },
      { key: 'segment', label: L('Gửi cho', 'Recipients'), render: (x) => `<div style="min-width:11rem;max-width:16rem"><span class="ad-sm">${esc(segLabel(x.segment))}</span><br><span class="ad-xs ad-muted">${esc(locLabel(x.locale))}</span></div>` },
      { key: 'status', label: L('Trạng thái', 'Status'), render: (x) => stBadge(x.status) },
      { key: 'progress', label: L('Tiến độ', 'Progress'), render: (x) => { const c = x.counts || {}; const tot = +c.recipients || 0; const p = tot ? Math.min(100, ((+c.sent || 0) / tot) * 100) : 0; return x.status === 'draft' ? '<span class="ad-muted">—</span>' : `<div class="ad-em-prog"><span class="ad-meter ${x.status === 'done' ? 'ok' : ''}" style="display:block"><i style="width:${p.toFixed(1)}%"></i></span><span class="ad-xs ad-num">${n0(c.sent)} / ${n0(tot)}</span></div>`; } },
      { key: 'failed', label: L('Lỗi', 'Failed'), cls: 'c-num', render: (x) => { const v = +(x.counts || {}).failed || 0; return `<span class="ad-num ${v ? 't-err' : ''}">${n0(v)}</span>`; } },
      { key: 'unsubscribed', label: L('Huỷ nhận', 'Unsubscribed'), cls: 'c-num', render: (x) => `<span class="ad-num">${n0((x.counts || {}).unsubscribed)}</span>` },
      { key: 'when', label: L('Thời gian', 'Time'), render: (x) => `<span class="ad-xs ad-nowrap">${x.status === 'scheduled' ? L('Hẹn gửi', 'Scheduled') + ': ' + esc(dateTime(x.scheduled_at)) : x.status === 'sending' ? L('Dự kiến xong', 'Expected done') + ': ' + (x.eta_at ? esc(dateTime(x.eta_at)) : '—') : x.status === 'done' ? L('Xong', 'Done') + ': ' + esc(dateTime(x.finished_at)) : x.status === 'cancelled' ? L('Đã huỷ', 'Cancelled') : L('Tạo', 'Created') + ' ' + esc(rel(x.created_at))}</span>` },
      { key: 'actions', label: '', cls: 'c-act', nohide: true, render: (x) => `<div class="ad-acts">${['sending', 'scheduled'].includes(x.status) ? `<button type="button" class="ad-act err" data-act="cancel" title="${esc(L('Huỷ phần chưa gửi', 'Cancel what is not sent'))}">${icon('xCircle')}</button>` : ''}${['draft', 'cancelled'].includes(x.status) ? `<button type="button" class="ad-act err" data-act="del" title="${esc(L('Xoá', 'Delete'))}">${icon('trash')}</button>` : ''}</div>` },
    ],
    rowClick: (x) => ctx.nav(`/admin/marketing/campaigns/${x.id}`),
    onAction: {
      cancel: (x) => cancelCampaign(x, () => { table.reload(); loadPace(); }),
      del: (x) => delCampaign(x, () => table.reload()),
    },
  });
  listen(ctx, el, 'click', async (e) => {
    if (e.target.closest('[data-pace-edit]')) { paceDialog(ov && ov.pacing && ov.pacing.config, (p) => { toast(L('Đã lưu nhịp gửi', 'Sending pace saved')); if (p && ov) { ov.pacing = { ...ov.pacing, ...p }; $('[data-pace]', el).innerHTML = paceHtml(ov); } else loadPace(); }); return; }
    const rs = e.target.closest('[data-pace-resume]');
    if (rs) {
      if (!(await confirm({ title: L('Tiếp tục gửi ngay?', 'Resume sending now?'), desc: L('Hệ thống tự tạm dừng khi Gmail báo lỗi. Chỉ tiếp tục nếu bạn đã kiểm tra tài khoản Gmail vẫn bình thường.', 'Sending paused by itself because Gmail reported a problem. Only resume if you checked the Gmail account is fine.'), confirmLabel: L('Tiếp tục gửi', 'Resume'), ic: 'play', run: () => api.post('/api/admin/email/pacing/resume', {}) }))) return;
      toast(L('Đã tiếp tục gửi', 'Sending resumed')); loadPace();
    }
  });
  loadPace();
  const timer = setInterval(() => { if (!ctx.alive()) return clearInterval(timer); if (document.hidden) return; const q = ov && ov.pacing && ov.pacing.queue; if (busy || (q && +q.total_bulk > 0)) { loadPace(); table.reload(); } }, 30000);
  ctx.onCleanup(() => clearInterval(timer));
}
async function cancelCampaign(x, after) {
  const c = x.counts || {};
  if (await confirm({ title: L('Huỷ phần chưa gửi?', 'Cancel what is not sent?'), desc: L(`Chiến dịch <b>${esc(x.name || x.subject)}</b>: ${n0(c.sent)} email đã gửi sẽ giữ nguyên, ${n0((+c.queued || 0) || Math.max(0, (+c.recipients || 0) - (+c.sent || 0)))} email chưa gửi sẽ bị huỷ. Không hoàn tác được.`, `Campaign <b>${esc(x.name || x.subject)}</b>: the ${n0(c.sent)} e-mails already sent stay sent, the ${n0((+c.queued || 0) || Math.max(0, (+c.recipients || 0) - (+c.sent || 0)))} not yet sent are dropped. This cannot be undone.`), tone: 'danger', confirmLabel: L('Huỷ phần chưa gửi', 'Cancel the rest'), cancelLabel: L('Không', 'No'), run: () => api.post(`/api/admin/email/campaigns/${x.id}/cancel`, {}) })) { toast(L('Đã huỷ phần chưa gửi', 'The rest was cancelled')); after && after(); }
}
async function delCampaign(x, after) {
  if (await confirm({ title: L('Xoá chiến dịch?', 'Delete campaign?'), desc: L(`Xoá <b>${esc(x.name || x.subject)}</b>? Không hoàn tác được.`, `Delete <b>${esc(x.name || x.subject)}</b>? This cannot be undone.`), tone: 'danger', confirmLabel: L('Xoá', 'Delete'), run: () => api.del(`/api/admin/email/campaigns/${x.id}`) })) { toast(L('Đã xoá', 'Deleted')); after && after(); }
}

// ================================================================================================ /admin/marketing/campaigns/new | :id
export async function emailCompose(ctx) {
  const { el, params } = ctx; style();
  const id = params.id && params.id !== '_' && params.id !== 'new' ? params.id : null;
  const crumb = { href: adminHref('/admin/marketing/campaigns'), label: L('Chiến Dịch Email', 'Email Campaigns') };
  const title0 = id ? L('Sửa chiến dịch', 'Edit campaign') : L('Chiến dịch mới', 'New campaign');
  el.innerHTML = `${pageHeader({ title: title0, crumb })}<div class="ad-card pad">${loading(6)}</div>`;
  let c = { name: '', subject: '', body: '', image_url: '', cta_label: '', cta_url: '', segment: { type: 'all' }, locale: '', status: 'draft' };
  if (id) {
    const r = await api.get(`/api/admin/email/campaigns/${id}`);
    if (!ctx.alive()) return;
    if (!r.ok) { el.innerHTML = `${pageHeader({ title: title0, crumb })}<div class="ad-card">${errorBox(errText(r, L), false)}</div>`; return; }
    c = { ...c, ...(r.data && r.data.campaign ? r.data.campaign : r.data) };
    if (!['draft', 'scheduled'].includes(c.status)) return campaignDetail(ctx, c, crumb);
  }
  const f = (o) => fieldHtml(o, o.value);
  const sched = c.status === 'scheduled';
  el.innerHTML = `${pageHeader({ title: id ? `${title0} #${id}` : title0, crumb, badge: id ? ' ' + stBadge(c.status) : '', desc: L('Viết nội dung, chọn người nhận, xem trước trên máy tính và điện thoại, gửi thử cho mình rồi mới gửi thật.', 'Write the content, pick the recipients, preview on desktop and phone, send yourself a test, then send for real.') })}
  ${sched ? `<div class="ad-note gold" style="margin-bottom:1rem">${icon('calendar')}<div style="flex:1"><p>${L(`Đã hẹn gửi lúc <b>${esc(dateTime(c.scheduled_at))}</b> (giờ VN). Vẫn sửa được nội dung trước giờ đó.`, `Scheduled for <b>${esc(dateTime(c.scheduled_at))}</b> (Vietnam time). You can still edit it before then.`)}</p></div><button type="button" class="ad-btn-2 is-sm" data-em-cancel>${icon('xCircle')}${L('Huỷ lịch gửi', 'Cancel schedule')}</button></div>` : ''}
  <div class="ad-em-grid"><form class="ad-form" novalidate data-f>
    <section class="ad-fsec"><h3>${L('Nội dung', 'Content')}</h3><div class="ad-fgrid">
      ${f({ name: 'subject', label: L('Tiêu đề email', 'E-mail subject'), required: true, maxLen: 200, span: 2, value: c.subject || '', placeholder: L('VD: Hoàn phí x2 cho tài khoản Exness mới', 'e.g. Double rebates for new Exness accounts'), hint: L('Khách thấy dòng này đầu tiên trong hộp thư. Ngắn gọn, rõ ràng, không viết HOA toàn bộ.', 'The first thing customers see in their inbox. Short and clear, no ALL CAPS.') })}
      ${f({ name: 'name', label: L('Tên chiến dịch (không bắt buộc)', 'Campaign name (optional)'), maxLen: 120, span: 2, value: c.name || '', hint: L('Chỉ để bạn dễ tìm lại, khách không thấy. Bỏ trống thì dùng tiêu đề.', 'Only for you to find it again; customers do not see it. Empty = the subject.') })}
      <div class="ad-field span2" data-field="body"><label class="ad-label" for="em-body">${L('Nội dung', 'Text')}<span class="req">*</span></label>
        <div class="ad-em-tools"><button type="button" class="ad-btn-2 is-sm" data-md="bold" title="${esc(L('In đậm chữ đang chọn', 'Bold the selected text'))}"><b>B</b></button><button type="button" class="ad-btn-2 is-sm" data-md="link">${icon('link')}${L('Link', 'Link')}</button><label class="ad-btn-2 is-sm" style="cursor:pointer">${icon('photo')}<span data-md-img-lbl>${L('Ảnh', 'Image')}</span><input type="file" class="ad-sr" accept="image/jpeg,image/png,image/webp" data-md-img></label><button type="button" class="ad-btn-2 is-sm" data-md="list">• ${L('Danh sách', 'List')}</button></div>
        <textarea id="em-body" name="body" class="ad-textarea" rows="12" maxlength="20000" placeholder="${esc(L('Xin chào,\n\nNội dung chính của email…\n\n- Ý thứ nhất\n- Ý thứ hai', 'Hello,\n\nThe main message…\n\n- First point\n- Second point'))}">${esc(c.body || '')}</textarea>
        <p class="ad-hint">${L('**chữ đậm** · [chữ](https://link hoặc /vi/…) · dòng trống = đoạn mới · dòng bắt đầu bằng “- ” = gạch đầu dòng · nút Ảnh để chèn ảnh vào giữa bài. Lời chào và chữ ký được thêm tự động.', '**bold** · [text](https://link or /en/…) · blank line = new paragraph · lines starting with “- ” = bullets · the Image button puts a picture in the text. Greeting and signature are added for you.')}</p><p class="ad-err"></p></div>
      <div class="ad-field span2" data-field="image_url"><span class="ad-label">${L('Ảnh đầu email (không bắt buộc)', 'Header image (optional)')}</span>
        <div class="ad-em-img"><span data-img-prev>${c.image_url ? `<img src="${esc(c.image_url)}" alt="">` : ''}</span>
          <label class="ad-btn-2 is-sm" style="cursor:pointer">${icon('upload')}<span data-img-lbl>${c.image_url ? L('Đổi ảnh', 'Change image') : L('Tải ảnh lên', 'Upload image')}</span><input type="file" class="ad-sr" accept="image/jpeg,image/png,image/webp" data-img-file></label>
          <button type="button" class="ad-btn-2 is-sm" data-img-del ${c.image_url ? '' : 'hidden'}>${icon('trash')}${L('Bỏ ảnh', 'Remove')}</button></div>
        <input type="hidden" name="image_url" value="${esc(c.image_url || '')}">
        <p class="ad-hint">${L('JPG, PNG hoặc WebP, tối đa 2 MB. Ảnh ngang rộng 1200px là đẹp nhất.', 'JPG, PNG or WebP, up to 2 MB. A 1200px-wide landscape image looks best.')}</p><p class="ad-err"></p></div>
      ${f({ name: 'cta_label', label: L('Chữ trên nút (không bắt buộc)', 'Button label (optional)'), maxLen: 40, value: c.cta_label || '', placeholder: L('VD: Xem chi tiết', 'e.g. Learn more') })}
      ${f({ name: 'cta_url', label: L('Link của nút', 'Button link'), maxLen: 500, value: c.cta_url || '', placeholder: 'https://… ' + L('hoặc', 'or') + ' /vi/…' })}
    </div></section>
    <section class="ad-fsec"><h3>${L('Người nhận', 'Recipients')}</h3><div class="ad-fbody">${segmentHtml({ segment: c.segment, locale: c.locale })}</div></section>
    <div class="ad-factions" style="flex-wrap:wrap">
      <button type="button" class="ad-btn-2" data-em-test>${icon('user')}${L('Gửi thử cho tôi', 'Send me a test')}</button>
      <button type="button" class="ad-btn-2" data-em-save="draft">${icon('doc')}${L('Lưu nháp', 'Save draft')}</button>
      <button type="button" class="ad-btn-2" data-em-save="schedule">${icon('calendar')}${sched ? L('Đổi giờ gửi', 'Change time') : L('Hẹn giờ', 'Schedule')}</button>
      <button type="button" class="ad-btn" data-em-save="now">${icon('send')}${L('Gửi ngay', 'Send now')}</button>
    </div>
  </form>
  <aside class="ad-em-side"><div class="ad-card pad">${previewHtml({ locale: c.locale === 'en' ? 'en' : lang })}</div>
    <div class="ad-note">${icon('info')}<p class="ad-xs">${L('Bản xem trước dùng đúng khung email khách nhận được. “Gửi thử cho tôi” gửi một bản tới email admin của bạn để xem trong Gmail thật.', 'The preview uses the exact frame customers get. “Send me a test” mails one copy to your admin address so you can check it in real Gmail.')}</p></div></aside></div>`;

  const form = $('[data-f]', el); wireFields(form);
  const seg = wireSegment(form);
  const content = () => ({ subject: form.subject.value.trim(), body: form.body.value, image_url: form.image_url.value || '', cta_label: form.cta_label.value.trim(), cta_url: form.cta_url.value.trim() });
  const data = () => ({ name: form.elements.namedItem('name').value.trim(), ...content(), ...seg.read() });
  const pv = wirePreview(el, (loc) => api.post('/api/admin/email/preview', { ...content(), subject: content().subject || L('(Chưa có tiêu đề)', '(No subject yet)'), locale: loc }), { locale: c.locale === 'en' ? 'en' : lang });
  const repaint = debounce(() => pv.refresh(), 700);
  form.addEventListener('input', (e) => { if (!/^(seg_|locale$)/.test(e.target.name || '')) repaint(); });
  form.addEventListener('change', (e) => { if (e.target.name === 'locale' && (e.target.value === 'vi' || e.target.value === 'en')) { const b = $(`[data-pv-l="${e.target.value}"]`, el); if (b) b.click(); } });
  pv.refresh();

  // toolbar: **bold**, [link](url), ![](image), - list
  const ta = form.body;
  const wrap = (before, after, ph) => { const a = ta.selectionStart, b = ta.selectionEnd, sel = ta.value.slice(a, b) || ph; ta.setRangeText(before + sel + after, a, b, 'end'); ta.focus(); repaint(); };
  const ownLine = (text) => { const a = ta.selectionStart; const pre = ta.value.slice(0, a); const post = ta.value.slice(ta.selectionEnd); const lead = !pre || /\n\n$/.test(pre) ? '' : /\n$/.test(pre) ? '\n' : '\n\n'; const tail = !post ? '\n' : /^\n\n/.test(post) ? '' : /^\n/.test(post) ? '\n' : '\n\n'; ta.setRangeText(lead + text + tail, a, ta.selectionEnd, 'end'); ta.focus(); repaint(); };
  $('[data-md="bold"]', el).onclick = () => wrap('**', '**', L('chữ đậm', 'bold text'));
  $('[data-md="link"]', el).onclick = () => { const u = (prompt(L('Dán link (https://… hoặc /vi/…)', 'Paste the link (https://… or /en/…)'), 'https://') || '').trim(); if (!u || u === 'https://') return; if (!isUrl(u)) { toast(ERR.invalid_link, 'err'); return; } wrap('[', `](${u})`, L('xem thêm', 'learn more')); };
  $('[data-md="list"]', el).onclick = () => { const a = ta.selectionStart, b = ta.selectionEnd; const sel = ta.value.slice(a, b); if (sel) { ta.setRangeText(sel.split('\n').map((l) => (l && !l.startsWith('- ') ? '- ' + l : l)).join('\n'), a, b, 'end'); ta.focus(); repaint(); } else ownLine('- ' + L('ý thứ nhất', 'first point') + '\n- ' + L('ý thứ hai', 'second point')); };
  $('[data-md-img]', el).addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0]; e.target.value = ''; if (!file) return;
    const lbl = $('[data-md-img-lbl]', el); lbl.textContent = L('Đang tải…', 'Uploading…');
    const r = await uploadImage(file); lbl.textContent = L('Ảnh', 'Image');
    if (!ctx.alive()) return;
    if (!r.ok) return toast(r.msg, 'err');
    ownLine(`![](${r.url})`);
  });
  // header image
  const setImg = (url) => { form.image_url.value = url || ''; $('[data-img-prev]', el).innerHTML = url ? `<img src="${esc(url)}" alt="">` : ''; $('[data-img-del]', el).hidden = !url; $('[data-img-lbl]', el).textContent = url ? L('Đổi ảnh', 'Change image') : L('Tải ảnh lên', 'Upload image'); repaint(); };
  $('[data-img-del]', el).onclick = () => setImg(null);
  $('[data-img-file]', el).addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0]; e.target.value = ''; if (!file) return;
    const lbl = $('[data-img-lbl]', el); lbl.textContent = L('Đang tải…', 'Uploading…');
    const r = await uploadImage(file);
    if (!ctx.alive()) return;
    if (!r.ok) { setImg(form.image_url.value || null); return toast(r.msg, 'err'); }
    setImg(r.url);
  });

  const check = (forSend) => {
    const d = data(); const e = {};
    if (!d.subject) e.subject = [ERR.required];
    if (forSend && !d.body.trim()) e.body = [ERR.required];
    if (d.cta_url && !isUrl(d.cta_url)) e.cta_url = [ERR.invalid_link];
    if (d.cta_label && !d.cta_url) e.cta_url = [L('Có chữ trên nút thì cần link', 'A button label needs a link')];
    if (d.cta_url && !d.cta_label) e.cta_label = [L('Có link thì cần chữ trên nút', 'A link needs a button label')];
    if (forSend && d.segment.type === 'emails' && !d.segment.emails.length) e.seg_emails = [L('Nhập ít nhất một email', 'Type at least one e-mail')];
    showErrors(form, e);
    return Object.keys(e).length ? null : d;
  };
  const busy = (on) => $$('[data-em-save],[data-em-test]', el).forEach((b) => { b.disabled = on; });
  const fail = (r) => { if (r.errors) showErrors(form, errMap(r.errors)); if (r.status === 422) toast(L('Kiểm tra lại các ô báo lỗi.', 'Check the highlighted fields.'), 'err'); else toastErr(r); };
  const save = async (send, when) => {
    const d = check(send !== 'draft'); if (!d) return;
    busy(true);
    let r;
    try {
      if (!id) r = await api.post('/api/admin/email/campaigns', { ...d, send, ...(send === 'schedule' ? { scheduled_at: when } : {}) });
      else {
        r = await api.put(`/api/admin/email/campaigns/${id}`, d);
        if (r.ok && send !== 'draft') r = await api.post(`/api/admin/email/campaigns/${id}/send`, { when: send === 'now' ? 'now' : when });
      }
    } finally { busy(false); }
    if (!ctx.alive()) return;
    if (!r.ok) return fail(r);
    const cid = (r.data && (r.data.id || (r.data.campaign && r.data.campaign.id))) || id;
    if (send === 'draft') { toast(L('Đã lưu nháp', 'Draft saved')); if (!id && cid) ctx.nav(`/admin/marketing/campaigns/${cid}`); return; }
    toast(send === 'now' ? L('Đã xếp hàng gửi. Email sẽ đi dần trong giờ gửi.', 'Queued. E-mails go out gradually within sending hours.') : L('Đã hẹn giờ gửi', 'Scheduled'));
    ctx.nav('/admin/marketing/campaigns');
  };
  const countLine = () => { const l = seg.last(); return l ? L(`<b>${n0(l.recipients)}</b> khách sẽ nhận`, `<b>${n0(l.recipients)}</b> customers will get it`) + (l.eta_at ? L(` · dự kiến gửi xong <b>${esc(dateTime(l.eta_at))}</b>`, ` · expected to finish <b>${esc(dateTime(l.eta_at))}</b>`) : '') : L('Chưa đếm được số người nhận.', 'Could not count the recipients yet.'); };
  const slowNote = L('Để Gmail không khoá tài khoản, email được gửi chậm từng ít một, chỉ trong giờ gửi (08:00–21:00 giờ VN) và theo giới hạn mỗi ngày, nên có thể mất vài ngày mới gửi hết. Email xác minh và bảo mật luôn được ưu tiên.', 'So Gmail does not lock the account, e-mails go out slowly in small batches, only within sending hours (08:00–21:00 Vietnam time) and under the daily limit, so it can take several days. Verification and security e-mails always go first.');
  listen(ctx, el, 'click', async (e) => {
    const sv = e.target.closest('[data-em-save]');
    if (sv && !sv.disabled) {
      const mode = sv.dataset.emSave;
      if (mode === 'draft') return save('draft');
      if (!check(true)) return;
      await seg.refresh();
      const l = seg.last();
      if (l && !l.recipients) return toast(L('Nhóm này chưa có khách nào nhận được email.', 'Nobody in this group can receive e-mail.'), 'warn');
      if (mode === 'now') {
        if (await confirm({ title: L('Gửi chiến dịch này?', 'Send this campaign?'), desc: `${countLine()}.<br><br>${slowNote}<br><br>${L('Đã gửi thì không thu hồi được. Bạn đã xem bản xem trước và gửi thử chưa?', 'Sent e-mails cannot be recalled. Did you check the preview and send yourself a test?')}`, confirmLabel: L('Gửi ngay', 'Send now'), ic: 'send' })) save('now');
        return;
      }
      const t1 = new Date(Date.now() + 3600e3); t1.setUTCMinutes(0, 0, 0);
      const v = await formDialog({
        title: L('Hẹn giờ gửi', 'Schedule the send'), size: 'sm', grid: false,
        top: `<p class="ad-sm ad-muted" style="margin-bottom:1rem">${countLine()}.<br>${slowNote}</p>`,
        fields: [{ name: 'when', type: 'datetime-local', label: L('Bắt đầu gửi lúc (giờ Việt Nam)', 'Start sending at (Vietnam time)'), required: true, validate: (x) => { const iso = localToIso(x); return !iso ? ERR.invalid : Date.parse(iso) < Date.now() + 60e3 ? ERR.in_past : null; } }],
        values: { when: isoToLocal(sched && c.scheduled_at ? c.scheduled_at : t1.toISOString()) }, submitLabel: L('Hẹn giờ', 'Schedule'),
      });
      if (v) save('schedule', localToIso(v.when));
      return;
    }
    if (e.target.closest('[data-em-test]')) {
      const d = check(true); if (!d) return;
      busy(true);
      const r = await api.post('/api/admin/email/test', { ...content(), locale: pv.locale() });
      busy(false);
      if (!r.ok) return fail(r);
      toast(L(`Đã gửi mail thử tới ${(r.data && r.data.to) || 'email của bạn'}`, `Test sent to ${(r.data && r.data.to) || 'your e-mail'}`));
      return;
    }
    if (e.target.closest('[data-em-cancel]')) cancelCampaign(c, () => ctx.nav('/admin/marketing/campaigns'));
  });
}

// ------------------------------------------------------------------------------------------------ read-only detail (sending / done / cancelled)
function campaignDetail(ctx, c0, crumb) {
  const { el } = ctx;
  let c = c0;
  const live = () => {
    const k = c.counts || {}; const tot = +k.recipients || 0; const p = tot ? Math.min(100, ((+k.sent || 0) / tot) * 100) : 0;
    return `<div class="ad-grid ad-g4 keep2">
      ${kpi({ label: L('Người nhận', 'Recipients'), value: n0(tot), ic: 'users' })}
      ${kpi({ label: L('Đã gửi', 'Sent'), value: n0(k.sent), ic: 'send', tone: 'ok', sub: `<span class="ad-meter ${c.status === 'done' ? 'ok' : ''}" style="display:block;width:7rem"><i style="width:${p.toFixed(1)}%"></i></span> ${p.toFixed(0)}%` })}
      ${kpi({ label: L('Đang chờ gửi', 'Waiting'), value: n0(k.queued), ic: 'clock' })}
      ${kpi({ label: L('Lỗi', 'Failed'), value: n0(k.failed), ic: 'xCircle', tone: +k.failed ? 'err' : '' })}
    </div>
    <div class="ad-em-facts" style="margin-top:1rem">
      <span>${L('Bỏ qua', 'Skipped')}: <b>${n0(k.skipped)}</b> <span class="ad-muted">${L('(đã tắt nhận, đã nhận đủ trong tuần…)', '(opted out, weekly limit reached…)')}</span></span>
      <span>${L('Huỷ nhận sau email này', 'Unsubscribed after this e-mail')}: <b>${n0(k.unsubscribed)}</b></span>
      ${c.status === 'sending' ? `<span>${L('Dự kiến gửi xong', 'Expected to finish')}: <b>${c.eta_at ? esc(dateTime(c.eta_at)) : '—'}</b></span>` : ''}
    </div>`;
  };
  const kv = (rows) => `<dl class="ad-kv">${rows.filter(Boolean).map(([a, b]) => `<dt>${esc(a)}</dt><dd>${b}</dd>`).join('')}</dl>`;
  const paint = () => {
    el.innerHTML = `${pageHeader({ title: c.name || c.subject, crumb, badge: ' ' + stBadge(c.status), desc: c.status === 'sending' ? L('Đang gửi dần theo giới hạn mỗi ngày. Trang tự cập nhật mỗi 30 giây.', 'Sending gradually under the daily limit. This page refreshes every 30 seconds.') : '',
      actions: `${c.status === 'sending' ? `<button type="button" class="ad-btn-danger is-sm" data-em-cancel>${icon('xCircle')}${L('Huỷ phần chưa gửi', 'Cancel the rest')}</button>` : ''}<button type="button" class="ad-btn-2 is-sm" data-em-dup>${icon('copy')}${L('Nhân bản thành bản nháp', 'Duplicate as draft')}</button>${c.status === 'cancelled' ? `<button type="button" class="ad-btn-2 is-sm" data-em-del>${icon('trash')}${L('Xoá', 'Delete')}</button>` : ''}` })}
    <div class="ad-em-grid"><div class="ad-stack g4"><div class="ad-card pad" data-live>${live()}</div>
      ${card({ title: L('Thông tin', 'Details'), body: kv([
        [L('Tiêu đề email', 'Subject'), `<b>${esc(c.subject)}</b>`],
        [L('Gửi cho', 'Recipients'), esc(segLabel(c.segment))],
        [L('Ngôn ngữ', 'Language'), esc(locLabel(c.locale))],
        [L('Tạo lúc', 'Created'), esc(dateTime(c.created_at))],
        c.scheduled_at ? [L('Hẹn gửi lúc', 'Scheduled for'), esc(dateTime(c.scheduled_at))] : null,
        c.started_at ? [L('Bắt đầu gửi', 'Started'), esc(dateTime(c.started_at))] : null,
        c.finished_at ? [c.status === 'cancelled' ? L('Huỷ lúc', 'Cancelled at') : L('Gửi xong lúc', 'Finished'), esc(dateTime(c.finished_at))] : null,
        c.announcement_id ? [L('Từ thông báo', 'From announcement'), `<a class="ad-link" href="${esc(adminHref('/admin/announcements/' + c.announcement_id))}" data-nav>#${esc(c.announcement_id)}</a>`] : null,
      ]) })}</div>
      <aside class="ad-em-side"><div class="ad-card pad">${previewHtml({ title: L('Nội dung đã gửi', 'Content sent'), locale: c.locale === 'en' ? 'en' : lang })}</div></aside></div>`;
    wirePreview(el, (loc) => api.post('/api/admin/email/preview', { subject: c.subject, body: c.body || '', image_url: c.image_url || '', cta_label: c.cta_label || '', cta_url: c.cta_url || '', locale: loc }), { locale: c.locale === 'en' ? 'en' : lang }).refresh();
  };
  paint();
  listen(ctx, el, 'click', async (e) => {
    if (e.target.closest('[data-em-cancel]')) return cancelCampaign(c, () => ctx.nav(`/admin/marketing/campaigns/${c.id}`));
    if (e.target.closest('[data-em-del]')) return delCampaign(c, () => ctx.nav('/admin/marketing/campaigns'));
    const dup = e.target.closest('[data-em-dup]');
    if (dup) {
      dup.disabled = true;
      const r = await api.post('/api/admin/email/campaigns', { name: (c.name || c.subject) + L(' (bản sao)', ' (copy)'), subject: c.subject, body: c.body || '', image_url: c.image_url || '', cta_label: c.cta_label || '', cta_url: c.cta_url || '', segment: parseSeg(c.segment), locale: c.locale || '', send: 'draft' });
      dup.disabled = false;
      if (!r.ok) return toastErr(r);
      toast(L('Đã tạo bản nháp mới', 'New draft created'));
      const nid = r.data && (r.data.id || (r.data.campaign && r.data.campaign.id)); if (nid) ctx.nav(`/admin/marketing/campaigns/${nid}`);
    }
  });
  if (c.status === 'sending') {
    const timer = setInterval(async () => {
      if (!ctx.alive()) return clearInterval(timer); if (document.hidden) return;
      const r = await api.get(`/api/admin/email/campaigns/${c.id}`);
      if (!ctx.alive() || !r.ok) return;
      const was = c.status; c = { ...c, ...(r.data && r.data.campaign ? r.data.campaign : r.data) };
      if (c.status !== was) { clearInterval(timer); paint(); return; }
      const box = $('[data-live]', el); if (box) box.innerHTML = live();
    }, 30000);
    ctx.onCleanup(() => clearInterval(timer));
  }
}

// ================================================================================================ /admin/marketing/automations
const CATS = [
  ['transactional', L('Xác minh', 'Verification'), 'shieldCheck'], ['onboarding', L('Hướng dẫn bắt đầu', 'Getting started'), 'bolt'],
  ['activity', L('Chăm sóc tài khoản', 'Account care'), 'bell'], ['monthly_report', L('Báo cáo tháng', 'Monthly report'), 'chart'], ['promotions', L('Ưu đãi', 'Promotions'), 'gift'],
];
export async function emailAutomations(ctx) {
  const { el } = ctx; style();
  el.innerHTML = `${pageHeader({ title: L('Email Tự Động', 'Automated Emails'), desc: L('Email hệ thống tự gửi khi khách làm một việc (đăng ký, nhận hoàn phí đầu tiên…) hoặc theo lịch (báo cáo đầu tháng).', 'E-mails the system sends by itself when a customer does something (signs up, gets a first rebate…) or on a schedule (the monthly report).'), actions: `<a class="ad-btn-2 is-sm" href="${esc(adminHref('/admin/marketing/campaigns'))}" data-nav>${icon('mail')}${L('Chiến Dịch Email', 'Email Campaigns')}</a>` })}
  <div class="ad-stack"><div data-top></div><div data-b>${loading(5)}</div></div>`;
  let rows = [];
  const draw = (job) => {
    $('[data-top]', el).innerHTML = `<div class="ad-note gold">${icon('info')}<div><p>${L('<b>Mọi email tự động đều TẮT</b> cho tới khi bạn bật. Bật xong, khách sẽ nhận email thật.', '<b>Every automated e-mail is OFF</b> until you turn it on. Once on, customers get real e-mails.')}</p><p class="ad-xs" style="margin-top:.25rem">${L('Không gửi trong giờ nghỉ 21:00–08:00 (giờ VN). Mỗi khách nhận tối đa 1 email loại này trong 48 giờ và 3 email mỗi tuần. Khách tắt mục nào trong Cài đặt thì không nhận mục đó.', 'Nothing is sent during quiet hours 21:00–08:00 (Vietnam time). Each customer gets at most 1 such e-mail per 48 hours and 3 per week. Customers who turn a topic off in Settings never get it.')}</p>${job && (job.last_run_at || job.next_at) ? `<p class="ad-xs ad-muted" style="margin-top:.25rem">${L('Lần kiểm tra gần nhất', 'Last check')}: ${esc(job.last_run_at ? dateTime(job.last_run_at) : '—')} · ${L('lần tới', 'next')}: ${esc(job.next_at ? dateTime(job.next_at) : '—')}</p>` : ''}</div></div>`;
    const cardOf = (a) => { const k = a.counts || {}; const cat = CATS.find((x) => x[0] === a.category) || [a.category, a.category, 'mail']; return `<div class="ad-card ad-em-auto" data-key="${esc(a.key)}">
      <div class="ad-row sb nw" style="align-items:flex-start;gap:.75rem"><div style="min-width:0"><h3>${esc(pick(a.name))}</h3><p class="ad-xs ad-muted" style="margin-top:.125rem">${icon('clock', 's4')} ${esc(pick(a.trigger))}</p></div>
        <label class="ad-switch" style="flex:none"><input type="checkbox" role="switch" data-em-on="${esc(a.key)}" ${a.enabled ? 'checked' : ''} aria-label="${esc(pick(a.name))}"><span class="ad-xs ${a.enabled ? 't-ok' : 'ad-muted'}">${a.enabled ? L('Đang bật', 'On') : L('Đang tắt', 'Off')}</span></label></div>
      <div class="ad-row">${badge(a.category, cat[1], a.category === 'transactional' ? 'info' : 'muted')}${pick(a.subject) ? `<span class="ad-xs ad-muted ad-trunc" style="max-width:100%">${L('Tiêu đề', 'Subject')}: ${esc(pick(a.subject) || pick((a.defaults || {}).subject))}</span>` : ''}</div>
      <div class="ad-em-cnts"><span>7 ${L('ngày', 'days')}: <b>${n0(k.sent_7d)}</b></span><span>30 ${L('ngày', 'days')}: <b>${n0(k.sent_30d)}</b></span><span>${L('Tổng', 'Total')}: <b>${n0(k.sent_total)}</b></span><span>${L('Đang chờ', 'Waiting')}: <b>${n0(k.queued)}</b></span><span>${L('Lỗi', 'Failed')}: <b class="${+k.failed ? 't-err' : ''}">${n0(k.failed)}</b></span><span>${L('Huỷ nhận', 'Unsubscribed')}: <b>${n0(k.unsubscribed)}</b></span></div>
      <div class="ad-em-acts"><button type="button" class="ad-btn-2 is-sm" data-em-edit="${esc(a.key)}">${icon('pencil')}${L('Sửa tiêu đề & lời mở đầu', 'Edit subject & intro')}</button><button type="button" class="ad-btn-2 is-sm" data-em-prev="${esc(a.key)}">${icon('eye')}${L('Xem trước', 'Preview')}</button><button type="button" class="ad-btn-2 is-sm" data-em-test="${esc(a.key)}">${icon('user')}${L('Gửi thử cho tôi', 'Send me a test')}</button></div>
    </div>`; };
    const known = CATS.map((x) => x[0]);
    const groups = [...CATS, ...[...new Set(rows.map((a) => a.category).filter((x) => !known.includes(x)))].map((x) => [x, x, 'mail'])];
    $('[data-b]', el).innerHTML = rows.length ? `<div class="ad-stack">${groups.map(([g, t, ic]) => { const list = rows.filter((a) => a.category === g); return list.length ? `<section><h2 class="ad-sec-t ad-row" style="margin-bottom:.75rem">${icon(ic)}${esc(t)} <span class="ad-xs ad-muted">${list.filter((a) => a.enabled).length}/${list.length} ${L('đang bật', 'on')}</span></h2><div class="ad-grid ad-g2">${list.map(cardOf).join('')}</div></section>` : ''; }).join('')}</div>` : `<div class="ad-card">${empty(L('Chưa có email tự động nào.', 'No automated e-mails yet.'), 'mail')}</div>`;
  };
  const load = async () => {
    const r = await api.get('/api/admin/email/automations');
    if (!ctx.alive()) return;
    if (!r.ok) { $('[data-b]', el).innerHTML = `<div class="ad-card">${errorBox(errText(r, L))}</div>`; return; }
    rows = (r.data && r.data.automations) || []; draw(r.data && r.data.job);
  };
  const byKey = (k) => rows.find((a) => a.key === k);
  listen(ctx, el, 'change', async (e) => {
    const s = e.target.closest('[data-em-on]'); if (!s) return;
    const a = byKey(s.dataset.emOn); const on = s.checked; s.checked = !on;
    const ok = await confirm({
      title: on ? L(`Bật “${pick(a.name)}”?`, `Turn on “${pick(a.name)}”?`) : L(`Tắt “${pick(a.name)}”?`, `Turn off “${pick(a.name)}”?`),
      desc: on ? L('Khách sẽ nhận email này thật. Nên bấm “Xem trước” và “Gửi thử cho tôi” trước khi bật.', 'Customers will get this e-mail for real. Use “Preview” and “Send me a test” before turning it on.') : a.category === 'transactional' ? L('Khách mới sẽ <b>không nhận được email xác minh</b>. Chỉ tắt khi thật sự cần.', 'New customers will <b>not get the verification e-mail</b>. Only turn it off if you really must.') : L('Không gửi email này nữa. Email đang chờ gửi của loại này sẽ bị bỏ.', 'This e-mail stops. Waiting e-mails of this kind are dropped.'),
      tone: on ? 'ok' : 'danger', confirmLabel: on ? L('Bật', 'Turn on') : L('Tắt', 'Turn off'),
      run: () => api.put(`/api/admin/email/automations/${encodeURIComponent(a.key)}`, { enabled: on }),
    });
    if (!ok) return;
    toast(on ? L('Đã bật', 'Turned on') : L('Đã tắt', 'Turned off')); load();
  });
  listen(ctx, el, 'click', async (e) => {
    const ed = e.target.closest('[data-em-edit]');
    if (ed) {
      const a = byKey(ed.dataset.emEdit); const df = a.defaults || {}; const dS = df.subject || {}; const dI = df.intro || {};
      const cur = (o, d, l) => { const v = (o || {})[l] || ''; return v && v !== (d || {})[l] ? v : ''; };
      const v = await formDialog({
        title: L('Sửa tiêu đề & lời mở đầu', 'Edit subject & intro'), desc: esc(pick(a.name)), size: 'lg',
        top: `<p class="ad-xs ad-muted" style="margin-bottom:1rem">${L('Để trống ô nào thì dùng chữ mặc định (chữ mờ trong ô). Phần còn lại của email (số liệu, nút bấm, chữ ký) do hệ thống tự điền.', 'Leave a box empty to use the default (the grey text in it). The rest of the e-mail (figures, button, signature) is filled in by the system.')}</p>`,
        fields: [
          { name: 'subject_vi', label: L('Tiêu đề (Tiếng Việt)', 'Subject (Vietnamese)'), maxLen: 200, placeholder: dS.vi || '' },
          { name: 'subject_en', label: L('Tiêu đề (English)', 'Subject (English)'), maxLen: 200, placeholder: dS.en || '' },
          { name: 'intro_vi', label: L('Lời mở đầu (Tiếng Việt)', 'Intro (Vietnamese)'), type: 'textarea', rows: 5, maxLen: 2000, placeholder: dI.vi || '' },
          { name: 'intro_en', label: L('Lời mở đầu (English)', 'Intro (English)'), type: 'textarea', rows: 5, maxLen: 2000, placeholder: dI.en || '' },
        ],
        values: { subject_vi: cur(a.subject, dS, 'vi'), subject_en: cur(a.subject, dS, 'en'), intro_vi: cur(a.intro, dI, 'vi'), intro_en: cur(a.intro, dI, 'en') },
        onSubmit: (x) => api.put(`/api/admin/email/automations/${encodeURIComponent(a.key)}`, x),
      });
      if (v) { toast(L('Đã lưu', 'Saved')); load(); }
      return;
    }
    const pr = e.target.closest('[data-em-prev]');
    if (pr) {
      const a = byKey(pr.dataset.emPrev);
      const d = openDialog({ title: pick(a.name), desc: esc(pick(a.trigger)), size: 'lg', body: previewHtml({ locale: lang }), footer: `<button type="button" class="ad-btn-2" data-close>${L('Đóng', 'Close')}</button>` });
      wirePreview(d.el, (loc) => api.get(`/api/admin/email/automations/${encodeURIComponent(a.key)}/preview`, { locale: loc }), { locale: lang }).refresh();
      return;
    }
    const ts = e.target.closest('[data-em-test]');
    if (ts) {
      ts.disabled = true;
      const r = await api.post(`/api/admin/email/automations/${encodeURIComponent(ts.dataset.emTest)}/test`, { locale: lang });
      ts.disabled = false;
      if (!r.ok) return toastErr(r);
      toast(L(`Đã gửi mail thử tới ${(r.data && r.data.to) || 'email của bạn'}`, `Test sent to ${(r.data && r.data.to) || 'your e-mail'}`));
    }
  });
  load();
}

// ================================================================================================ announcement -> e-mail (screens/announce.js)
/** Dialog: e-mail one announcement to a group. ann = {id, title, starts_at (ms|ISO)}. */
export function announcementEmailDialog(ctx, ann) {
  style();
  const start = typeof ann.starts_at === 'number' ? ann.starts_at : Date.parse(ann.starts_at || '');
  const future = Number.isFinite(start) && start > Date.now() + 60e3;
  const d = openDialog({
    title: L('Gửi thông báo qua email', 'E-mail this announcement'), desc: `<b>${esc(ann.title || '')}</b>`, size: 'lg', ic: 'mail',
    body: `<div class="ad-stack g4"><p class="ad-sm ad-muted">${L('Tiêu đề, nội dung, ảnh và nút của thông báo (bản đã lưu) sẽ thành một email. Một chiến dịch email được tạo để bạn theo dõi tiến độ.', 'The announcement’s saved title, text, image and button become one e-mail. An e-mail campaign is created so you can follow the progress.')}</p>
      ${segmentHtml({ simple: true })}
      ${fieldHtml({ name: 'when', type: 'radio', label: L('Khi nào gửi', 'When to send'), options: [['now', L('Ngay bây giờ', 'Now')], ['starts_at', L(`Lúc thông báo bắt đầu (${dateTime(start)})`, `When the announcement starts (${dateTime(start)})`)]], hint: future ? '' : L('Thông báo đã bắt đầu nên “lúc bắt đầu” sẽ gửi ngay.', 'The announcement has already started, so “when it starts” sends now.') }, future ? 'starts_at' : 'now')}
      <p class="ad-xs ad-muted">${L('Email đi chậm từng ít một trong giờ gửi (08:00–21:00 giờ VN) và theo giới hạn mỗi ngày, có thể mất vài ngày.', 'E-mails go out slowly in small batches within sending hours (08:00–21:00 Vietnam time) and under the daily limit; it can take several days.')}</p></div>`,
    footer: `<button type="button" class="ad-btn-2" data-close>${L('Huỷ', 'Cancel')}</button><button type="button" class="ad-btn" data-go>${icon('send')}${L('Tạo email', 'Create e-mail')}</button>`,
  });
  const seg = wireSegment(d.el);
  const go = $('[data-go]', d.el);
  go.addEventListener('click', async () => {
    const q = seg.read(); const w = $('[name=when]:checked', d.el);
    const l = seg.last();
    if (l && !l.recipients) return toast(L('Nhóm này chưa có khách nào nhận được email.', 'Nobody in this group can receive e-mail.'), 'warn');
    go.disabled = true; const old = go.innerHTML; go.innerHTML = `<span class="ad-spin sm"></span> ${L('Đang tạo…', 'Creating…')}`;
    const r = await api.post(`/api/admin/announcements/${ann.id}/email`, { ...q, when: w ? w.value : 'now' });
    go.disabled = false; go.innerHTML = old;
    if (!r.ok) { if (r.errors) showErrors(d.el, errMap(r.errors)); return toastErr(r); }
    const camp = (r.data && (r.data.campaign || r.data)) || {};
    toast(L('Đã tạo chiến dịch email', 'E-mail campaign created'));
    $('.ad-dlg-b', d.el).innerHTML = `<div class="ad-state">${icon('checkCircle')}<p class="ad-state-t">${L('Đã xếp hàng gửi email', 'The e-mail is queued')}</p><p>${L(`Chiến dịch #${esc(camp.id || '')} · ${n0((camp.counts || {}).recipients)} người nhận. Theo dõi tiến độ trong Chiến Dịch Email.`, `Campaign #${esc(camp.id || '')} · ${n0((camp.counts || {}).recipients)} recipients. Follow the progress in Email Campaigns.`)}</p></div>`;
    $('.ad-dlg-f', d.el).innerHTML = `<button type="button" class="ad-btn-2" data-close>${L('Đóng', 'Close')}</button>${camp.id ? `<button type="button" class="ad-btn" data-open>${icon('external')}${L('Xem chiến dịch', 'Open campaign')}</button>` : ''}`;
    const op = $('[data-open]', d.el); if (op) op.addEventListener('click', () => { d.close(true); ctx.nav(`/admin/marketing/campaigns/${camp.id}`); });
  });
  return d.result;
}
