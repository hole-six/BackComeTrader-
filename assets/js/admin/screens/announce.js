/* BackComTrader admin: /admin/announcements — "Thông Báo Tổng" (owner request 2026-12-03). One programme / promotion
 * notice shown as a premium card when people open the website or the app, between two dates (Vietnam time).
 * List (Đang chạy / Sắp chạy / Đã hết / Tắt, on/off, duplicate, delete) and the editor with a live preview in a desktop
 * and a phone frame, rendered by the real banner code (/assets/js/announce.js, BCAnnounce.render).
 * API: server/routes/announcements.mjs (/api/admin/announcements*). OWNER: announcements. */
import { $, $$, esc, L, lang, adminHref, dateTime } from '../core.js';
import { api, errText } from '../api.js';
import { icon, pageHeader, kpi, badge, toast, toastErr, confirm, DataTable, empty, fieldHtml, wireFields, showErrors } from '../ui.js';

const TZ_MS = 7 * 3600e3; // Asia/Ho_Chi_Minh: UTC+7, no DST
const toLocal = (ms) => (ms ? new Date(Number(ms) + TZ_MS).toISOString().slice(0, 16) : '');
const fromLocal = (s) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s || '') ? Date.parse(s + ':00Z') - TZ_MS : null);
const ST = {
  running: [L('Đang chạy', 'Running'), 'success'], scheduled: [L('Sắp chạy', 'Scheduled'), 'info'],
  ended: [L('Đã hết', 'Ended'), 'muted'], off: [L('Tắt', 'Off'), 'warn'],
};
const AUD = { all: L('Tất cả mọi người', 'Everyone'), visitors: L('Khách chưa đăng nhập', 'Signed-out visitors'), users: L('Thành viên đã đăng nhập', 'Signed-in members') };
const PUSH = { off: L('Tắt push', 'Push off'), once: L('Một lần', 'Once'), daily: L('Hằng ngày', 'Daily'), weekly: L('Hằng tuần', 'Weekly') };
const PUSH_TOPIC = { announcement: L('Thông báo tổng', 'Announcements'), partner: L('Cơ hội đối tác', 'Partner opportunities') };
const ERR = {
  required: L('Bắt buộc', 'Required'), too_long: L('Quá dài', 'Too long'), invalid: L('Không hợp lệ', 'Invalid'),
  invalid_link: L('Có link không hợp lệ: chỉ dùng https://… hoặc đường dẫn bắt đầu bằng /', 'A link is invalid: use https://… or a path starting with /'),
  before_start: L('Phải sau thời gian bắt đầu', 'Must be after the start'),
};
const errMap = (errors) => Object.fromEntries(Object.entries(errors || {}).map(([k, v]) => [k === 'image' ? 'image_url' : k, [ERR[Array.isArray(v) ? v[0] : v] || (Array.isArray(v) ? v[0] : v)]]));

// ------------------------------------------------------------------------------------------------ assets (banner + css)
let bannerReady = null;
function loadBanner() {
  if (bannerReady) return bannerReady;
  bannerReady = new Promise((res) => {
    if (!document.querySelector('link[data-bca-css]')) {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/css/announce.css?v=2'; l.setAttribute('data-bca-css', ''); document.head.appendChild(l);
    }
    if (window.BCAnnounce) return res(window.BCAnnounce);
    const s = document.createElement('script'); s.src = '/assets/js/announce.js'; s.setAttribute('data-no-auto', '');
    s.onload = () => res(window.BCAnnounce || null); s.onerror = () => res(null);
    document.head.appendChild(s);
  });
  return bannerReady;
}
const STYLE = `
.ad-ann-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:1.25rem;align-items:start}
@media (max-width:1100px){.ad-ann-grid{grid-template-columns:minmax(0,1fr)}}
.ad-ann-side{position:sticky;top:5rem;display:flex;flex-direction:column;gap:.75rem}
.ad-ann-frames{display:grid;grid-template-columns:minmax(0,1fr) 9.5rem;gap:.875rem;align-items:end}
@media (max-width:520px){.ad-ann-frames{grid-template-columns:minmax(0,1fr)}}
.ad-ann-fr{position:relative;overflow:hidden;border-radius:.75rem;border:1px solid var(--ad-line-2);background:#0b0b0c}
.ad-ann-fr.is-desk{aspect-ratio:16/10}
.ad-ann-fr.is-phone{aspect-ratio:9/18.5;border-radius:1.5rem;border-width:4px;border-color:var(--ad-line-3)}
.ad-ann-in{position:absolute;left:0;top:0;transform-origin:0 0;overflow:hidden}
.ad-ann-page{position:absolute;inset:0;padding:22px 28px;display:flex;flex-direction:column;gap:18px;background:#0e0e10}
.ad-ann-page.is-light{background:#f5f4ef}
.ad-ann-page i{display:block;border-radius:10px;background:rgba(255,255,255,.07)}
.ad-ann-page.is-light i{background:rgba(0,0,0,.07)}
.ad-ann-cap{display:flex;justify-content:space-between;gap:.5rem;font-size:.75rem;color:var(--ad-dim)}
.ad-ann-img{display:flex;gap:.75rem;align-items:center;flex-wrap:wrap}
.ad-ann-img img{width:9rem;max-height:5.5rem;object-fit:cover;border-radius:.5rem;border:1px solid var(--ad-line-2)}
.ad-ann-tools{display:flex;gap:.25rem;margin-bottom:.25rem}
.ad-ann-now{display:flex;flex-wrap:wrap;gap:.5rem 1.25rem;font-size:.8125rem;color:var(--ad-text-2)}
.ad-ann-t{display:flex;align-items:center;gap:.75rem;min-width:0}
.ad-ann-t img{width:3.5rem;height:2.25rem;object-fit:cover;border-radius:.375rem;flex:none;border:1px solid var(--ad-line-2)}
`;
function style() { if (!document.getElementById('ad-ann-css')) { const s = document.createElement('style'); s.id = 'ad-ann-css'; s.textContent = STYLE; document.head.appendChild(s); } }

/** 'Gửi email': e-mail one saved announcement to a group (dialog lives in screens/email.js, loaded on demand). */
async function emailDialog(ctx, ann) {
  let m; try { m = await import('./email.js'); } catch (e) { return toast(L('Không tải được màn hình gửi email.', 'Could not load the e-mail screen.'), 'err'); }
  return m.announcementEmailDialog(ctx, ann);
}

// ------------------------------------------------------------------------------------------------ list
export async function announcements(ctx) {
  const { el } = ctx; style();
  el.innerHTML = `${pageHeader({ title: L('Thông Báo Tổng', 'Announcements'), desc: L('Tiêu đề thông báo đang chạy sẽ hiện trên thanh đầu website. Khách có thể bấm để xem nội dung và nút hành động. Lịch và đối tượng hiển thị dùng theo thiết lập bên dưới.', 'The active announcement title appears at the top of the website. Visitors can open it to read the full notice and use its action button. The schedule and audience follow your settings.'), actions: `<a class="ad-btn" href="${esc(adminHref('/admin/announcements/new'))}" data-nav>${icon('plus')}${L('Tạo thông báo', 'New announcement')}</a>` })}
  <div class="ad-stack"><div class="ad-grid ad-g4 keep2" data-k></div><div class="ad-card pad ad-ann-now" data-now hidden></div><div data-t></div></div>`;
  let all = [];
  let meta = {};
  const load = async () => {
    const r = await api.get('/api/admin/announcements');
    if (!r.ok) return { error: errText(r, L) };
    all = (r.data && r.data.announcements) || []; meta = r.data || {};
    const c = meta.counts || {};
    if (!ctx.alive()) return { rows: [] };
    $('[data-k]', el).innerHTML = kpi({ label: ST.running[0], value: c.running ?? 0, ic: 'megaphone', tn: c.running ? 'ok' : '' })
      + kpi({ label: ST.scheduled[0], value: c.scheduled ?? 0, ic: 'calendar', tn: 'info' }) + kpi({ label: ST.ended[0], value: c.ended ?? 0, ic: 'clock' }) + kpi({ label: ST.off[0], value: c.off ?? 0, ic: 'eye' });
    const byId = (id) => all.find((x) => x.id === id);
    const s = meta.showing || {};
    const line = (lab, id) => `<span>${esc(lab)}: ${id ? `<b style="color:var(--ad-text)">#${id} ${esc((byId(id) || {}).title || '')}</b>` : `<span class="ad-muted">${L('không có', 'none')}</span>`}</span>`;
    const now = $('[data-now]', el); now.hidden = false;
    now.innerHTML = `${icon('eye')}<b>${L('Đang hiển thị lúc này', 'Showing right now')}</b>${line(L('Khách chưa đăng nhập', 'Signed-out visitors'), s.visitors)}${line(L('Thành viên', 'Members'), s.users)}`;
    return null;
  };
  const table = new DataTable($('[data-t]', el), {
    id: 'announcements', perPage: 50, columnChooser: false,
    tabs: { key: 'status', items: [['', L('Tất cả', 'All')], ['running', ST.running[0]], ['scheduled', ST.scheduled[0]], ['ended', ST.ended[0]], ['off', ST.off[0]]], value: '' },
    empty: () => empty(L('Chưa có thông báo nào. Bấm “Tạo thông báo” để bắt đầu.', 'No announcements yet. Click “New announcement” to start.'), 'megaphone'),
    fetch: async (s) => { const e = await load(); if (e && e.error) return e; const rows = s.tab ? all.filter((x) => x.status === s.tab) : all; return { rows, total: rows.length, lastPage: 1 }; },
    columns: [
      { key: 'title', label: L('Thông báo', 'Announcement'), nohide: true, render: (x) => `<div class="ad-ann-t">${x.image ? `<img src="${esc(x.image)}" alt="" loading="lazy">` : ''}<div style="min-width:0"><b class="ad-trunc" style="color:var(--ad-text);display:block;max-width:26rem">${esc(x.title)}</b><span class="ad-xs ad-muted">#${x.id} · ${L('phiên bản', 'version')} ${x.version}${x.cta_url ? ` · CTA: ${esc(x.cta_label || '')}` : ''}</span></div></div>` },
      { key: 'status', label: L('Trạng thái', 'Status'), render: (x) => badge(x.status, ST[x.status][0], ST[x.status][1]) },
      { key: 'audience', label: L('Ai thấy', 'Audience'), render: (x) => `<span class="ad-sm">${esc(AUD[x.audience] || x.audience)}</span>` },
      { key: 'window', label: L('Thời gian (giờ VN)', 'Window (VN time)'), render: (x) => `<span class="ad-xs ad-nowrap">${dateTime(x.starts_at)}<br>→ ${dateTime(x.ends_at)}</span>` },
      { key: 'priority', label: L('Ưu tiên', 'Priority'), render: (x) => `<span class="ad-num">${x.priority}</span>` },
      { key: 'push_mode', label: L('Push PWA', 'PWA push'), render: (x) => {
        const s = x.push_stats;
        return `<span class="ad-sm">${esc(PUSH[x.push_mode] || PUSH.off)}</span>${s ? `<br><small class="ad-muted">${s.sent} ${L('đã nhận', 'accepted')} · ${s.queued} ${L('chờ', 'queued')} · ${s.failed} ${L('lỗi', 'failed')}</small>` : ''}`;
      } },
      { key: 'actions', label: '', cls: 'c-act', nohide: true, render: (x) => `<div class="ad-acts"><button type="button" class="ad-act" data-act="toggle" title="${x.active ? L('Tắt', 'Turn off') : L('Bật', 'Turn on')}">${icon(x.active ? 'eye' : 'lock')}</button><button type="button" class="ad-act" data-act="edit" title="${L('Sửa', 'Edit')}">${icon('pencil')}</button><button type="button" class="ad-act" data-act="email" title="${L('Gửi email', 'Send e-mail')}">${icon('mail')}</button><button type="button" class="ad-act" data-act="dup" title="${L('Nhân bản', 'Duplicate')}">${icon('copy')}</button><button type="button" class="ad-act err" data-act="del" title="${L('Xoá', 'Delete')}">${icon('trash')}</button></div>` },
    ],
    rowClick: (x) => ctx.nav(`/admin/announcements/${x.id}`),
    onAction: {
      edit: (x) => ctx.nav(`/admin/announcements/${x.id}`),
      toggle: async (x) => { const r = await api.patch(`/api/admin/announcements/${x.id}/active`, { active: !x.active }); if (!r.ok) return toastErr(r); toast(x.active ? L('Đã tắt thông báo', 'Announcement off') : L('Đã bật thông báo', 'Announcement on')); table.reload(); },
      email: (x) => emailDialog(ctx, x),
      dup: async (x) => { const r = await api.post(`/api/admin/announcements/${x.id}/duplicate`, {}); if (!r.ok) return toastErr(r); toast(L('Đã nhân bản (đang tắt)', 'Duplicated (off)')); ctx.nav(`/admin/announcements/${r.data.id}`); },
      del: async (x) => { if (await confirm({ title: L('Xoá thông báo?', 'Delete announcement?'), desc: L(`Xoá <b>${esc(x.title)}</b>? Không hoàn tác được.`, `Delete <b>${esc(x.title)}</b>? This cannot be undone.`), tone: 'danger', confirmLabel: L('Xoá', 'Delete'), run: () => api.del(`/api/admin/announcements/${x.id}`) })) { toast(L('Đã xoá', 'Deleted')); table.reload(); } },
    },
  });
}

// ------------------------------------------------------------------------------------------------ editor
export async function announcementForm(ctx) {
  const { el, params } = ctx; style();
  const id = params.id && params.id !== '_' && params.id !== 'new' ? params.id : null;
  const crumb = { href: adminHref('/admin/announcements'), label: L('Thông Báo Tổng', 'Announcements') };
  const title = id ? L('Sửa thông báo', 'Edit announcement') : L('Thông báo mới', 'New announcement');
  el.innerHTML = `${pageHeader({ title, crumb })}<div class="ad-card pad"><span class="ad-spin"></span></div>`;
  let v = { title: '', body: '', image: null, cta_label: '', cta_url: '', audience: 'all', active: true, priority: 0, push_mode: 'off', push_topic: 'announcement' };
  const t0 = new Date(Date.now() + TZ_MS);
  v.starts_at = Date.now();
  v.ends_at = Date.UTC(t0.getUTCFullYear(), t0.getUTCMonth(), t0.getUTCDate() + 7, 23, 59) - TZ_MS;
  if (id) {
    const r = await api.get(`/api/admin/announcements/${id}`);
    if (!ctx.alive()) return;
    if (!r.ok) { el.innerHTML = `${pageHeader({ title, crumb })}<div class="ad-card pad">${esc(errText(r, L))}</div>`; return; }
    v = r.data;
  }
  const B = await loadBanner();
  if (!ctx.alive()) return;
  const f = (o) => fieldHtml(o, o.value);
  el.innerHTML = `${pageHeader({ title: id ? `${title} #${id}` : title, crumb, actions: id ? `<button type="button" class="ad-btn-2 is-sm" data-ann-email>${icon('mail')}${L('Gửi email', 'Send e-mail')}</button>` : '', desc: id ? L(`Phiên bản ${v.version}. Lưu thay đổi sẽ hiện lại thông báo một lần cho cả người đã đóng.`, `Version ${v.version}. Saving shows it again once, also to people who closed it.`) : L('Bật “Đang bật” và chọn thời gian: thông báo tự hiện trong khoảng đó.', 'Keep it on and choose the dates: it shows by itself in that window.') })}
  <div class="ad-ann-grid"><form class="ad-form" novalidate data-f>
    <section class="ad-fsec"><h3>${L('Nội dung', 'Content')}</h3><div class="ad-fgrid">
      ${f({ name: 'title', label: L('Tiêu đề', 'Title'), required: true, maxLen: 120, value: v.title, span: 2, placeholder: L('VD: Hoàn phí x2 cho tài khoản Exness mới', 'e.g. Double rebates for new Exness accounts') })}
      <div class="ad-field span2" data-field="body"><label class="ad-label" for="ann-body">${L('Nội dung', 'Text')}</label>
        <div class="ad-ann-tools"><button type="button" class="ad-btn-2 is-sm" data-md="bold" title="${L('In đậm', 'Bold')}"><b>B</b></button><button type="button" class="ad-btn-2 is-sm" data-md="link" title="${L('Chèn link', 'Insert link')}">${icon('link')}${L('Link', 'Link')}</button></div>
        <textarea id="ann-body" name="body" class="ad-textarea" rows="5" maxlength="2000" placeholder="${esc(L('Mô tả ngắn chương trình. **chữ đậm**, [chữ](https://link) — Enter để xuống dòng.', 'Short description. **bold**, [text](https://link) — Enter for a new line.'))}">${esc(v.body || '')}</textarea>
        <p class="ad-hint">${L('Chỉ hỗ trợ **đậm**, [chữ](link) và xuống dòng. Link: https://… hoặc /vi/…', 'Only **bold**, [text](link) and line breaks. Links: https://… or /en/…')}</p><p class="ad-err"></p></div>
      <div class="ad-field span2" data-field="image_url"><span class="ad-label">${L('Ảnh (không bắt buộc)', 'Image (optional)')}</span>
        <div class="ad-ann-img"><span data-img-prev>${v.image ? `<img src="${esc(v.image)}" alt="">` : ''}</span>
          <label class="ad-btn-2 is-sm" style="cursor:pointer">${icon('upload')}<span data-img-lbl>${v.image ? L('Đổi ảnh', 'Change image') : L('Tải ảnh lên', 'Upload image')}</span><input type="file" class="ad-sr" accept="image/jpeg,image/png,image/webp" data-img-file></label>
          <button type="button" class="ad-btn-2 is-sm" data-img-del ${v.image ? '' : 'hidden'}>${icon('trash')}${L('Bỏ ảnh', 'Remove')}</button></div>
        <input type="hidden" name="image_url" value="${esc(v.image || '')}">
        <p class="ad-hint">${L('JPG, PNG hoặc WebP, tối đa 2 MB. Nên dùng ảnh ngang 16:9 (VD 1200×675).', 'JPG, PNG or WebP, up to 2 MB. A 16:9 landscape image works best (e.g. 1200×675).')}</p><p class="ad-err"></p></div>
      ${f({ name: 'cta_label', label: L('Chữ trên nút (không bắt buộc)', 'Button label (optional)'), maxLen: 40, value: v.cta_label || '', placeholder: L('VD: Xem chi tiết', 'e.g. Learn more') })}
      ${f({ name: 'cta_url', label: L('Link của nút', 'Button link'), value: v.cta_url || '', placeholder: 'https://… ' + L('hoặc', 'or') + ' /vi/…', hint: L('https://… hoặc đường dẫn trong site (bắt đầu bằng /)', 'https://… or a site path (starting with /)') })}
    </div></section>
    <section class="ad-fsec"><h3>${L('Hiển thị', 'Display')}</h3><div class="ad-fgrid">
      ${f({ name: 'starts_at', type: 'datetime-local', label: L('Bắt đầu (giờ Việt Nam)', 'Starts (Vietnam time)'), required: true, value: toLocal(v.starts_at) })}
      ${f({ name: 'ends_at', type: 'datetime-local', label: L('Kết thúc (giờ Việt Nam)', 'Ends (Vietnam time)'), required: true, value: toLocal(v.ends_at) })}
      ${f({ name: 'audience', type: 'select', label: L('Ai thấy', 'Who sees it'), value: v.audience, options: Object.entries(AUD) })}
      ${f({ name: 'priority', type: 'number', label: L('Ưu tiên', 'Priority'), value: v.priority ?? 0, min: -1000, max: 1000, step: 1, hint: L('Nhiều thông báo cùng chạy: số lớn hơn được hiện.', 'Several running at once: the higher number shows.') })}
      ${f({ name: 'active', type: 'switch', label: L('Đang bật', 'On'), value: v.active !== false, span: 2, hint: L('Tắt để tạm ẩn mà không xoá.', 'Turn off to hide it without deleting.') })}
    </div></section>
    <section class="ad-fsec"><h3>${L('Gửi tới ứng dụng PWA', 'Send to the PWA')}</h3><div class="ad-fgrid">
      ${f({ name: 'push_mode', type: 'select', label: L('Lịch push', 'Push schedule'), value: v.push_mode || 'off', options: Object.entries(PUSH),
        hint: L('Giờ gửi theo thời gian bắt đầu (giờ Việt Nam). Lịch lặp dừng ở thời gian kết thúc.', 'The start date sets the send time in Vietnam time. Recurrence stops at the end date.') })}
      ${f({ name: 'push_topic', type: 'select', label: L('Loại thông báo', 'Notification category'), value: v.push_topic || 'announcement', options: Object.entries(PUSH_TOPIC),
        hint: L('Chỉ gửi đến thiết bị của thành viên đã bật nhận loại này.', 'Only members who enabled this category on their device receive it.') })}
      <div class="ad-field span2"><button type="button" class="ad-btn-2 is-sm" data-partner-template>${icon('share')}${L('Dùng mẫu mời đối tác', 'Use partner invitation template')}</button></div>
    </div></section>
    <div class="ad-factions"><a class="ad-btn-2" href="${esc(crumb.href)}" data-nav>${L('Huỷ', 'Cancel')}</a><button type="submit" class="ad-btn" data-save>${icon('check')}${id ? L('Lưu thay đổi', 'Save changes') : L('Tạo thông báo', 'Create')}</button></div>
  </form>
  <aside class="ad-ann-side"><div class="ad-card pad"><div class="ad-row" style="justify-content:space-between;gap:.5rem;flex-wrap:wrap;margin-bottom:.75rem"><b>${L('Xem trước', 'Preview')}</b>
    <div class="ad-row" role="group" aria-label="${L('Giao diện', 'Theme')}"><button type="button" class="ad-chip" data-th="dark" aria-pressed="true">${icon('moon')}${L('Tối', 'Dark')}</button><button type="button" class="ad-chip" data-th="light" aria-pressed="false">${icon('sun')}${L('Sáng', 'Light')}</button>
    <button type="button" class="ad-chip" data-pl="vi" aria-pressed="${lang !== 'en'}">VI</button><button type="button" class="ad-chip" data-pl="en" aria-pressed="${lang === 'en'}">EN</button></div></div>
    <div class="ad-ann-frames"><div><div class="ad-ann-fr is-desk" data-fr="desk"></div><p class="ad-ann-cap"><span>${L('Máy tính', 'Desktop')} 1280px</span></p></div><div><div class="ad-ann-fr is-phone" data-fr="phone"></div><p class="ad-ann-cap"><span>${L('Điện thoại', 'Phone')} 390px</span></p></div></div>
    ${B ? '' : `<p class="ad-xs t-err">${L('Không tải được mã banner để xem trước.', 'Could not load the banner code for the preview.')}</p>`}
  </div></aside></div>`;

  const form = $('[data-f]', el); wireFields(form);
  const em = $('[data-ann-email]', el); if (em) em.onclick = () => emailDialog(ctx, { ...v, id });
  let theme = 'dark'; let plang = lang === 'en' ? 'en' : 'vi';
  const data = () => ({
    title: form.title.value.trim(), body: form.body.value, image: form.image_url.value || null,
    cta_label: form.cta_label.value.trim(), cta_url: form.cta_url.value.trim(), ends_at: fromLocal(form.ends_at.value),
  });
  const FR = { desk: [1280, 800], phone: [390, 802] };
  const paint = () => {
    if (!B) return;
    for (const k of Object.keys(FR)) {
      const box = $(`[data-fr="${k}"]`, el); if (!box) continue;
      const [w, h] = FR[k]; const s = box.clientWidth / w;
      const page = `<div class="ad-ann-page${theme === 'light' ? ' is-light' : ''}"><i style="height:${k === 'desk' ? 44 : 40}px"></i><i style="height:${k === 'desk' ? 220 : 180}px"></i><i style="height:80px;width:70%"></i><i style="height:120px"></i></div>`;
      box.innerHTML = `<div class="ad-ann-in" style="width:${w}px;height:${h}px;transform:scale(${s})">${page}</div>`;
      const d0 = data();
      const node = B.render({ ...d0, title: d0.title || L('Tiêu đề thông báo', 'Announcement title') }, { preview: true, lang: plang, theme });
      $('.ad-ann-in', box).appendChild(node);
    }
  };
  let raf = 0; const repaint = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); };
  form.addEventListener('input', repaint); form.addEventListener('change', repaint);
  $('[data-partner-template]', el).onclick = () => {
    if (!form.title.value.trim()) form.title.value = L('Bạn muốn trở thành đối tác BackComTrader?', 'Want to become a BackComTrader partner?');
    if (!form.body.value.trim()) form.body.value = L('Tìm hiểu cách tham gia chương trình đối tác và các tài liệu hỗ trợ dành cho bạn.', 'Learn how to join the partner programme and discover the resources available to you.');
    if (!form.cta_label.value.trim()) form.cta_label.value = L('Tìm hiểu chương trình', 'Explore the programme');
    if (!form.cta_url.value.trim()) form.cta_url.value = lang === 'en' ? '/en/partner' : '/vi/partner';
    form.push_topic.value = 'partner';
    repaint();
  };
  $$('[data-th]', el).forEach((b) => b.addEventListener('click', () => { theme = b.dataset.th; $$('[data-th]', el).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); repaint(); }));
  $$('[data-pl]', el).forEach((b) => b.addEventListener('click', () => { plang = b.dataset.pl; $$('[data-pl]', el).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); repaint(); }));
  if (window.ResizeObserver) { const ro = new ResizeObserver(repaint); $$('[data-fr]', el).forEach((x) => ro.observe(x)); ctx.onCleanup(() => ro.disconnect()); }
  paint();

  // **bold** / [link](url) helpers
  const ta = form.body;
  const wrap = (before, after, ph) => {
    const a = ta.selectionStart, b = ta.selectionEnd, sel = ta.value.slice(a, b) || ph;
    ta.setRangeText(before + sel + after, a, b, 'end'); ta.focus(); repaint();
  };
  $('[data-md="bold"]', el).onclick = () => wrap('**', '**', L('chữ đậm', 'bold text'));
  $('[data-md="link"]', el).onclick = () => { const u = (prompt(L('Link (https://… hoặc /vi/…)', 'Link (https://… or /en/…)'), 'https://') || '').trim(); if (u && u !== 'https://') wrap('[', `](${u})`, L('xem thêm', 'learn more')); };

  // image upload
  const setImg = (url) => {
    form.image_url.value = url || '';
    $('[data-img-prev]', el).innerHTML = url ? `<img src="${esc(url)}" alt="">` : '';
    $('[data-img-del]', el).hidden = !url; $('[data-img-lbl]', el).textContent = url ? L('Đổi ảnh', 'Change image') : L('Tải ảnh lên', 'Upload image');
    repaint();
  };
  $('[data-img-del]', el).onclick = () => setImg(null);
  $('[data-img-file]', el).addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0]; e.target.value = ''; if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return toast(L('Chỉ nhận JPG, PNG hoặc WebP.', 'JPG, PNG or WebP only.'), 'err');
    if (file.size > 2 * 1024 * 1024) return toast(L('Ảnh quá 2 MB.', 'The image is over 2 MB.'), 'err');
    const fd = new FormData(); fd.append('file', file);
    const lbl = $('[data-img-lbl]', el); lbl.textContent = L('Đang tải…', 'Uploading…');
    const r = await api.post('/api/admin/announcements/image', undefined, { form: fd });
    if (!ctx.alive()) return;
    if (!r.ok) { setImg(form.image_url.value || null); return toast(r.status === 413 ? L('Ảnh quá 2 MB.', 'The image is over 2 MB.') : r.status === 415 ? L('Chỉ nhận JPG, PNG hoặc WebP.', 'JPG, PNG or WebP only.') : errText(r, L), 'err'); }
    setImg(r.data.url);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d0 = data();
    const b = {
      title: d0.title, body: form.body.value, image_url: d0.image, cta_label: d0.cta_label || null, cta_url: d0.cta_url || null,
      audience: form.audience.value, starts_at: fromLocal(form.starts_at.value), ends_at: d0.ends_at,
      priority: form.priority.value === '' ? 0 : Number(form.priority.value), active: form.active.checked,
      push_mode: form.push_mode.value, push_topic: form.push_topic.value,
    };
    const local = {};
    if (!b.title) local.title = [ERR.required];
    if (!b.starts_at) local.starts_at = [ERR.required];
    if (!b.ends_at) local.ends_at = [ERR.required]; else if (b.starts_at && b.ends_at <= b.starts_at) local.ends_at = [ERR.before_start];
    if (b.audience === 'visitors' && b.push_mode !== 'off') local.push_mode = [L('Chọn đối tượng có thành viên để gửi push.', 'Choose an audience that includes members to send push.')];
    if (Object.keys(local).length) { showErrors(form, local); return; }
    showErrors(form, {});
    const btn = $('[data-save]', el); btn.disabled = true;
    const r = id ? await api.put(`/api/admin/announcements/${id}`, b) : await api.post('/api/admin/announcements', b);
    btn.disabled = false;
    if (!r.ok) { if (r.errors) showErrors(form, errMap(r.errors)); return r.status === 422 ? toast(L('Kiểm tra lại các ô báo lỗi.', 'Check the highlighted fields.'), 'err') : toastErr(r); }
    toast(id ? L('Đã lưu. Thông báo sẽ hiện lại một lần cho mọi người.', 'Saved. It will show again once for everyone.') : L('Đã tạo thông báo', 'Announcement created'));
    ctx.nav('/admin/announcements');
  });
}
