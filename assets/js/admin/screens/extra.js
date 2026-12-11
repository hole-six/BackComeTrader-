/* BackComTrader additions: Leads inbox, Email broadcast, Integrations & Keys (+ key guide from docs/KEYS.md), Audit log,
 * 404. API contracts in docs/research/admin-ui/API-CONTRACT.md. OWNER: admin-ui. */
import { $, $$, esc, L, fmt, adminHref, rel, dateTime, date, flag, userName, lang } from '../core.js';
import { cryptoOn } from '../venues.js';
import { api, listOf, errText, isDemo } from '../api.js';
import { icon, pageHeader, card, kpi, badge, tag, toast, toastErr, confirm, formDialog, openDialog, DataTable, tabsHtml, fieldsHtml, readFields, wireFields, showErrors, empty, errorBox, loading, copyBtn } from '../ui.js';

// ================================================================================================ /admin/leads
const LS = { new: [L('Mới', 'New'), 'warn'], contacted: [L('Đã Liên Hệ', 'Contacted'), 'info'], done: [L('Xong', 'Done'), 'success'], spam: ['Spam', 'danger'], no_answer: [L('Không trả lời', 'No answer'), 'muted'] };
const SRCK = { consult: [L('Đăng ký tư vấn', 'Consult form'), 'chat'], fb: [L('Nhóm Facebook', 'Facebook group'), 'userGroup'] };

export function feedback({ el }) {
  el.innerHTML = `${pageHeader({
    title: L('Góp ý website', 'Website feedback'),
    desc: L('Phản hồi từ trang liên hệ và biểu đồ. Tệp Excel chứa tối đa 10.000 phản hồi gần nhất.', 'Feedback from the contact and chart pages. The Excel file includes up to the latest 10,000 entries.'),
    actions: `<a class="ad-btn" href="/api/admin/feedback/export">${icon('download')}${L('Tải Excel', 'Download Excel')}</a>`,
  })}<div data-feedback-table></div>`;
  const kind = (x) => x.kind === 'bug' ? L('Báo lỗi', 'Bug report') : L('Đề xuất', 'Suggestion');
  new DataTable($('[data-feedback-table]', el), {
    id: 'feedback', perPage: 30,
    search: { placeholder: L('Tìm nội dung, liên hệ hoặc trang…', 'Search message, contact or page…') },
    fetch: async (s) => {
      const r = await api.get('/api/admin/feedback', { page: s.page, per_page: s.perPage, search: s.q });
      if (!r.ok) return { error: errText(r, L) };
      const results = listOf(r, 'feedback');
      return { rows: results.rows, total: results.total, lastPage: results.lastPage };
    },
    columns: [
      { key: 'created_at', label: L('Thời gian', 'Time'), render: (x) => dateTime(x.created_at) },
      { key: 'kind', label: L('Loại', 'Type'), render: kind },
      { key: 'message', label: L('Nội dung', 'Message'), nohide: true, render: (x) => `<span class="ad-trunc" style="max-width:24rem">${esc(x.message)}</span>` },
      { key: 'contact', label: L('Liên hệ', 'Contact'), render: (x) => esc(x.contact || '—') },
      { key: 'page', label: L('Trang', 'Page'), render: (x) => esc([x.page, x.tab].filter(Boolean).join(' · ')) },
    ],
    rowClick: (x) => openDialog({
      title: kind(x), desc: dateTime(x.created_at),
      body: `<div style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(x.message)}</div>${x.contact ? `<p class="ad-muted">${esc(x.contact)}</p>` : ''}`,
    }),
  });
}

export async function leads(ctx) {
  const { el } = ctx;
  el.innerHTML = `${pageHeader({ title: L('Hộp Thư Lead', 'Leads Inbox'), desc: L('Mọi khách tiềm năng ở một chỗ: form Đăng Ký Tư Vấn trên website và khách xin vào nhóm Facebook. Bấm một dòng để xử lý nhanh.', 'Every prospect in one place: the website consult form and people asking to join our Facebook groups. Click a row to handle it quickly.'), actions: `<a class="ad-btn-2 is-sm" href="${adminHref('/admin/consult')}" data-nav>${icon('chat')}${L('Đăng Ký Tư Vấn', 'Consult')}</a><a class="ad-btn-2 is-sm" href="${adminHref('/admin/fb-leads')}" data-nav>${icon('userGroup')}Facebook</a>` })}<div class="ad-stack"><div class="ad-grid ad-g4 keep2" data-k></div><div data-t></div></div>`;
  const table = new DataTable($('[data-t]', el), {
    id: 'leads', exportName: 'leads', perPage: 20, search: { placeholder: L('Tìm tên, email, số điện thoại, nội dung…', 'Search name, e-mail, phone, message…') },
    tabs: { key: 'status', items: [['new', L('Mới', 'New')], ['contacted', L('Đã Liên Hệ', 'Contacted')], ['done', L('Xong', 'Done')], ['spam', 'Spam'], ['', L('Tất cả', 'All')]], value: 'new' },
    filters: [{ key: 'source', label: L('Nguồn', 'Source'), options: [['', L('Mọi nguồn', 'All sources')], ['consult', SRCK.consult[0]], ['fb', SRCK.fb[0]]] }],
    empty: (t) => empty(t.state.tab === 'new' ? L('Hộp thư sạch — không còn lead mới.', 'Inbox zero — no new leads.') : L('Không có lead nào.', 'No leads.'), 'inbox'),
    fetch: async (s) => { const r = await api.get('/api/admin/leads', { page: s.page, per_page: s.perPage, status: s.tab, source: s.filters.source, search: s.q }); if (!r.ok) return { error: errText(r, L) }; const l = listOf(r, 'leads'); return { rows: l.rows, total: l.total, lastPage: l.lastPage }; },
    columns: [
      { key: 'name', label: L('Khách', 'Lead'), nohide: true, render: (x) => `<div class="ad-row nw"><span class="ad-notif-ic">${icon(SRCK[x.source_kind][1], 's4')}</span><div><b style="color:var(--ad-text)">${esc(x.name)}</b><br><span class="ad-xs ad-muted">${esc(SRCK[x.source_kind][0])}</span></div></div>` },
      { key: 'contact', label: L('Liên hệ', 'Contact'), csv: (x) => [x.phone, x.email].filter(Boolean).join(' '), render: (x) => `<span class="ad-row nw ad-sm"><a class="ad-link" href="tel:${esc(x.phone)}">${esc(x.phone)}</a>${copyBtn(x.phone)}</span>${x.email ? `<span class="ad-xs ad-muted">${esc(x.email)}</span>` : ''}` },
      { key: 'message', label: L('Nội dung', 'Message'), render: (x) => `<span class="ad-sm ad-trunc" style="max-width:22rem">${esc(x.message || '')}</span>${x.page ? `<span class="ad-xs ad-dim ad-trunc" style="max-width:22rem">${esc(x.page)}</span>` : ''}` },
      { key: 'status', label: L('Trạng thái', 'Status'), render: (x) => badge(x.status, LS[x.status][0], LS[x.status][1]) },
      { key: 'created_at', label: L('Thời gian', 'Time'), render: (x) => `<span class="ad-xs ad-nowrap" title="${dateTime(x.created_at)}">${rel(x.created_at)}</span>` },
      { key: 'actions', label: '', cls: 'c-act', nohide: true, render: (x) => `<div class="ad-acts">${x.status !== 'contacted' ? `<button type="button" class="ad-act" data-act="contacted" title="${L('Đã Liên Hệ', 'Contacted')}">${icon('phone')}</button>` : ''}${x.status !== 'done' ? `<button type="button" class="ad-act ok" data-act="done" title="${L('Xong', 'Done')}">${icon('check')}</button>` : ''}${x.status !== 'spam' ? `<button type="button" class="ad-act err" data-act="spam" title="Spam">${icon('xCircle')}</button>` : ''}</div>` },
    ],
    rowClick: (x) => open(x),
    onAction: { contacted: (x) => setSt(x, 'contacted'), done: (x) => setSt(x, 'done'), spam: (x) => setSt(x, 'spam') },
  });
  const base = (x) => (x.source_kind === 'fb' ? '/api/admin/fb-leads/' : '/api/admin/consult/') + x.id;
  const setSt = async (x, s) => { const r = await api.patch(base(x), { status: s }); if (!r.ok) return toastErr(r); toast(L('Đã cập nhật', 'Updated')); table.reload(); kpis(); ctx.refreshCounts(); };
  const open = (x) => {
    const d = openDialog({ title: x.name, desc: `${esc(SRCK[x.source_kind][0])} · ${dateTime(x.created_at)}`, ic: SRCK[x.source_kind][1], body: `<div class="ad-stack g4"><dl class="ad-kv"><dt>${L('Điện thoại', 'Phone')}</dt><dd><a class="ad-link" href="tel:${esc(x.phone)}">${esc(x.phone)}</a> · <a class="ad-link" href="https://zalo.me/${esc(String(x.phone).replace(/^0/, '84'))}" target="_blank" rel="noopener">Zalo</a></dd>${x.email ? `<dt>Email</dt><dd><a class="ad-link" href="mailto:${esc(x.email)}">${esc(x.email)}</a></dd>` : ''}${x.telegram ? `<dt>Telegram</dt><dd>${esc(x.telegram)}</dd>` : ''}<dt>${L('Nội dung', 'Message')}</dt><dd>${esc(x.message || '—')}</dd><dt>${L('Trang / nhóm', 'Page / group')}</dt><dd>${esc(x.page || '—')}</dd><dt>${L('Tài khoản App', 'App account')}</dt><dd>${x.user_id ? `#${x.user_id}` : L('Chưa có', 'None')}</dd><dt>${L('Trạng thái', 'Status')}</dt><dd>${badge(x.status, LS[x.status][0], LS[x.status][1])}</dd></dl><div class="ad-field"><label class="ad-label">${L('Ghi chú nội bộ', 'Internal note')}</label><textarea class="ad-textarea" rows="3" data-note>${esc(x.note || '')}</textarea></div></div>`,
      footer: `${x.email ? `<button type="button" class="ad-btn-2" data-mail>${icon('mail')}${L('Gửi email', 'Send e-mail')}</button>` : ''}<span style="flex:1"></span><button type="button" class="ad-btn-2" data-s="contacted">${L('Đã Liên Hệ', 'Contacted')}</button><button type="button" class="ad-btn-ok" data-s="done">${L('Xong', 'Done')}</button><button type="button" class="ad-btn" data-save-note>${L('Lưu ghi chú', 'Save note')}</button>` });
    d.el.addEventListener('click', async (e) => {
      const s = e.target.closest('[data-s]'); if (s) { await setSt(x, s.dataset.s); d.close(); }
      if (e.target.closest('[data-save-note]')) { const r = await api.patch(base(x), { note: $('[data-note]', d.el).value }); if (!r.ok) return toastErr(r); toast(L('Đã lưu ghi chú', 'Note saved')); d.close(); table.reload(); }
      if (e.target.closest('[data-mail]')) { d.close(); ctx.nav('/admin/broadcast?to=' + encodeURIComponent(x.email)); }
    });
  };
  const kpis = async () => {
    const [n, c, dn] = await Promise.all([api.get('/api/admin/leads', { status: 'new', per_page: 1 }), api.get('/api/admin/leads', { status: 'contacted', per_page: 1 }), api.get('/api/admin/leads', { status: 'done', per_page: 1 })]);
    if (!ctx.alive()) return; const t = (r) => (r.ok ? listOf(r).total : 0);
    const tot = t(n) + t(c) + t(dn);
    $('[data-k]', el).innerHTML = kpi({ label: L('Lead mới', 'New leads'), value: t(n), ic: 'inbox', tn: t(n) ? 'warn' : '' }) + kpi({ label: L('Đang chăm sóc', 'In progress'), value: t(c), ic: 'phone', tn: 'info' }) + kpi({ label: L('Đã chốt', 'Closed'), value: t(dn), ic: 'checkCircle', tn: 'ok' }) + kpi({ label: L('Tỷ lệ chốt', 'Close rate'), value: tot ? Math.round((t(dn) / tot) * 100) + '%' : '—', ic: 'chart' });
  };
  kpis();
}

// ================================================================================================ /admin/broadcast
const TPL = [['generic', L('Thông báo chung', 'General notice')], ['rebate-credited', L('Hoàn phí đã về ví', 'Rebate credited')], ['withdrawal-status', L('Trạng thái lệnh rút', 'Withdrawal status')]];
export async function broadcast(ctx) {
  const { el, query } = ctx;
  const st = { to: query.get('to') ? 'one' : 'all', template: 'generic' };
  const F = () => [
    { name: 'to_mode', label: L('Gửi tới', 'Send to'), type: 'select', options: [['all', L('Tất cả khách (đã xác minh, đang nhận email)', 'All customers (verified, subscribed)')], ['has_balance', L('Khách còn số dư ví', 'Customers with a wallet balance')], ['has_exchange', L('Khách đã kết nối sàn', 'Customers with a linked exchange')], ['no_exchange', L('Khách chưa kết nối sàn', 'Customers without a linked exchange')], ['one', L('Một khách', 'One customer')]], span: 2, value: st.to },
    ...(st.to !== 'one' ? [{ name: 'in_app', label: L('Kèm thông báo trong App', 'Also post an in-app notification'), type: 'switch', span: 2 }] : []),
    ...(st.to === 'one' ? [{ name: 'to', label: L('Email hoặc ID khách', 'Customer e-mail or ID'), required: true, span: 2, value: query.get('to') || '' }] : []),
    { name: 'template', label: L('Mẫu', 'Template'), type: 'select', options: st.to === 'one' ? TPL : TPL.slice(0, 1), value: st.to === 'one' ? st.template : 'generic', hint: st.to === 'one' ? '' : L('Gửi nhóm chỉ dùng mẫu thông báo chung.', 'Group sends use the general notice template.') },
    { name: 'locale', label: L('Ngôn ngữ', 'Language'), type: 'select', options: [['', L('Theo từng khách', 'Each customer\'s own')], ['vi', 'Tiếng Việt'], ['en', 'English']] },
    ...(st.template === 'generic' ? [
      { name: 'subject', label: L('Tiêu đề', 'Subject'), required: true, maxLen: 200, span: 2 },
      { name: 'title', label: L('Dòng tiêu đề trong mail (tuỳ chọn)', 'Heading inside the e-mail (optional)'), maxLen: 200, span: 2 },
      { name: 'body', label: L('Nội dung', 'Body'), type: 'textarea', required: true, maxLen: 10000, rows: 8, span: 2, hint: L('Cách đoạn bằng một dòng trống.', 'Separate paragraphs with a blank line.') },
      { name: 'ctaLabel', label: L('Nút bấm', 'Button label'), maxLen: 60 }, { name: 'ctaUrl', label: L('Link nút', 'Button link'), type: 'url' },
    ] : st.template === 'rebate-credited' ? [
      { name: 'amount', label: L('Số tiền', 'Amount'), type: 'number', required: true, min: 0 }, { name: 'currency', label: L('Đơn vị', 'Currency'), value: 'USDT' }, { name: 'broker', label: L('Sàn', 'Exchange') }, { name: 'period', label: L('Kỳ', 'Period') },
    ] : [
      { name: 'amount', label: L('Số tiền', 'Amount'), type: 'number', required: true, min: 0 }, { name: 'status', label: L('Trạng thái', 'Status'), type: 'select', options: ['pending', 'approved', 'processing', 'completed', 'rejected', 'cancelled'].map((x) => [x, x]) }, { name: 'network', label: L('Mạng', 'Network'), value: 'TRC20' }, { name: 'txid', label: 'TxID' }, { name: 'reason', label: L('Lý do (khi từ chối)', 'Reason (when rejected)'), span: 2 },
    ]),
  ];
  el.innerHTML = `${pageHeader({ title: L('Gửi Email Hàng Loạt', 'Email Broadcast'), desc: L('Gửi thông báo qua Gmail SMTP tới một khách hoặc mọi khách đang nhận email (tối đa 2.000 mỗi lượt; Gmail giới hạn khoảng 500–2.000 mail/ngày). Mỗi lượt gửi được ghi nhật ký.', 'Send a notice through Gmail SMTP to one customer or every subscribed customer (max 2,000 per send; Gmail allows roughly 500–2,000 mails a day). Every send is audit-logged.') })}
  <div class="ad-grid ad-g-2-1" style="align-items:start"><div class="ad-stack g4"><section class="ad-fsec"><h3>${L('Soạn thông báo', 'Compose')}</h3><form class="ad-fgrid" novalidate data-f></form><div class="ad-factions" style="padding:0 1.25rem 1.25rem"><button type="button" class="ad-btn-2" data-test>${icon('user')}${L('Gửi thử cho tôi', 'Send me a test')}</button><button type="button" class="ad-btn" data-send>${icon('send')}${L('Gửi', 'Send')}</button></div></section><div data-hist></div></div>
  <aside class="ad-stack g4" style="position:sticky;top:5rem">${card({ title: L('Xem trước', 'Preview'), body: '<div data-prev></div>' })}<div class="ad-note">${icon('info')}<p class="ad-xs">${L('Email dùng khung vàng BackComTrader (VI/EN), có link huỷ nhận. Khách tắt nhận email sẽ không nhận thông báo chung.', 'E-mails use the gold BackComTrader frame (VI/EN) with an unsubscribe link. Customers who turned e-mail off do not receive general notices.')}</p></div></aside></div>`;
  const form = $('[data-f]', el);
  const render = (keep = {}) => { form.innerHTML = fieldsHtml(F(), keep); form.__wired = false; wireFields(form); preview(); };
  const vals = () => { const o = {}; $$('[name]', form).forEach((i) => { if (i.type === 'radio') { if (i.checked) o[i.name] = i.value; } else o[i.name] = i.value; }); return o; };
  const preview = () => { const v = vals(); const body = st.template === 'generic' ? esc(v.body || L('Nội dung thông báo…', 'Your message…')) : st.template === 'rebate-credited' ? L(`Hoàn phí ${esc(v.amount || '0')} ${esc(v.currency || 'USDT')} từ ${esc(v.broker || 'sàn')} đã được cộng vào ví.`, `A ${esc(v.amount || '0')} ${esc(v.currency || 'USDT')} rebate from ${esc(v.broker || 'the exchange')} was credited to your wallet.`) : L(`Lệnh rút ${esc(v.amount || '0')} USDT: ${esc(v.status || '')}.`, `Withdrawal of ${esc(v.amount || '0')} USDT: ${esc(v.status || '')}.`); $('[data-prev]', el).innerHTML = `<div class="ad-mail-prev" style="padding:1rem"><div class="mh">BackComTrader</div><div class="mb"><p style="font-size:.75rem;color:#777;margin:0 0 .5rem">${esc(v.subject || (TPL.find((t) => t[0] === st.template) || [])[1])}</p>${v.title ? `<h3 style="margin:0 0 .5rem">${esc(v.title)}</h3>` : ''}${L('Xin chào {{tên}},', 'Hi {{name}},')}\n\n${body}${v.ctaLabel ? `<br><span class="mc">${esc(v.ctaLabel)}</span>` : ''}</div></div>`; };
  form.addEventListener('input', preview);
  form.addEventListener('change', (e) => { if (e.target.name === 'to_mode') { st.to = e.target.value; if (st.to !== 'one') st.template = 'generic'; render(vals()); } if (e.target.name === 'template') { st.template = e.target.value; render(vals()); } });
  const body = (v, to) => { const b = { to, template: st.template, locale: v.locale || undefined };
    v = { ...v }; delete v.in_app; if (st.template === 'generic') Object.assign(b, { subject: v.subject, body: v.body, title: v.title || undefined, ctaLabel: v.ctaLabel || undefined, ctaUrl: v.ctaUrl || undefined }); else b.data = Object.fromEntries(Object.entries(v).filter(([k]) => !['to', 'to_mode', 'template', 'locale'].includes(k) && v[k] !== '' && v[k] !== null)); return b; };
  const send = async (test) => {
    const { values, ok } = readFields(form, F()); if (!ok) return;
    const group = !test && st.to !== 'one';
    const to = test ? (ctx.user && ctx.user.email) : group ? st.to : /^\d+$/.test(values.to) ? +values.to : values.to;
    let count = null;
    if (group) { const dr = await api.post('/api/admin/broadcast', { subject: values.subject, body: values.body, audience: to, locale: values.locale || undefined, ctaUrl: values.ctaUrl || undefined, ctaLabel: values.ctaLabel || undefined, in_app: !!values.in_app, dry_run: true }); if (dr.ok && dr.data) count = dr.data.recipients ?? dr.data.queued ?? null; }
    if (!test) { const okk = await confirm({ title: group ? L(`Gửi tới ${count ?? '?'} khách?`, `Send to ${count ?? '?'} customers?`) : L(`Gửi tới ${esc(to)}?`, `Send to ${esc(to)}?`), desc: group ? L('Mail đi ngay, không thu hồi được. Kiểm tra lại bản xem trước.', 'Mails go out immediately and cannot be recalled. Check the preview.') : '', confirmLabel: L('Gửi', 'Send'), ic: 'send' }); if (!okk) return; }
    const b = $(test ? '[data-test]' : '[data-send]', el); b.disabled = true;
    const r = group ? await api.post('/api/admin/broadcast', { subject: values.subject, body: values.body, audience: to, locale: values.locale || undefined, ctaUrl: values.ctaUrl || undefined, ctaLabel: values.ctaLabel || undefined, in_app: !!values.in_app }) : await api.post('/api/admin/notify', body(values, to)); b.disabled = false;
    if (!r.ok) { if (r.status === 503) return toast(L('Chưa cấu hình gửi mail (SMTP). Xem Tích Hợp & Khoá.', 'Mail (SMTP) is not configured. See Integrations & Keys.'), 'err', 6000); if (r.errors) showErrors(form, Object.fromEntries(Object.entries(r.errors).map(([k, v]) => [k === 'to' && st.to === 'one' ? 'to' : k, (Array.isArray(v) ? v[0] : v) === 'too_many_recipients' ? L('Quá 2.000 người nhận — cần dịch vụ gửi hàng loạt', 'Over 2,000 recipients — a bulk provider is needed') : v]))); return toastErr(r); }
    toast(test ? L('Đã gửi mail thử', 'Test e-mail sent') : L(`Đã xếp hàng ${r.data && r.data.queued} email`, `${r.data && r.data.queued} e-mails queued`)); hist();
  };
  el.addEventListener('click', (e) => { if (e.target.closest('[data-send]')) send(false); if (e.target.closest('[data-test]')) send(true); });
  const hist = async () => { const r = await api.get('/api/admin/broadcasts'); const box = $('[data-hist]', el); if (!box) return; const rows = r.ok ? listOf(r, 'broadcasts').rows : []; box.innerHTML = card({ title: L('Lượt gửi gần đây', 'Recent sends'), sub: r.ok ? '' : L('Backend chưa có lịch sử gửi (GET /api/admin/broadcasts) — xem Nhật Ký Admin.', 'The backend has no send history yet (GET /api/admin/broadcasts) — see the Audit Log.'), body: rows.length ? `<ul class="ad-list">${rows.map((x) => `<li><span class="ad-notif-ic">${icon('send', 's4')}</span><div style="flex:1;min-width:0"><p class="ad-sm ad-trunc" style="color:var(--ad-text)">${esc(x.subject)}</p><p class="ad-xs ad-muted">${x.to === 'all' ? L('Tất cả khách', 'All customers') : esc(x.to)} · ${esc(x.by || '')}</p></div><span class="ad-num ad-sm">${fmt.num(x.queued)}</span><span class="ad-xs ad-dim ad-nowrap">${rel(x.created_at)}</span></li>`).join('')}</ul>` : empty(L('Chưa gửi lượt nào.', 'Nothing sent yet.'), 'send') }); };
  render(); hist();
}

// ================================================================================================ /admin/integrations (+ /keys)
const IC = { google_oauth: 'globe', smtp: 'mail', session: 'lock', admins: 'shieldCheck', telegram: 'send', gdrive: 'video', ga4: 'chart', binance: 'coins', okx: 'coins', exness: 'bolt', wallet_reviewers: 'eye' };
async function loadIntegrations() {
  const r = await api.get('/api/admin/integrations');
  if (r.ok) return listOf(r, 'integrations').rows;
  const h = await api.get('/api/health');
  if (!h.ok) return null;
  const d = h.data || {};
  return [
    { key: 'google_oauth', name: 'Google Sign-In (OAuth 2.0)', desc: L('Đăng nhập bằng Gmail cho App và admin.', 'Gmail sign-in for the app and admin.'), configured: d.google === 'configured', env: [{ name: 'GOOGLE_CLIENT_ID', set: d.google === 'configured' }, { name: 'GOOGLE_CLIENT_SECRET', set: d.google === 'configured' }], doc: ['google'] },
    { key: 'smtp', name: 'Gmail SMTP (App Password)', desc: L('Email xác minh, đặt lại mật khẩu, thông báo.', 'Verification, password reset and notification e-mails.'), configured: d.mail === 'configured', env: [{ name: 'SMTP_USER', set: d.mail === 'configured' }, { name: 'SMTP_APP_PASSWORD', set: d.mail === 'configured' }], doc: ['smtp', 'gmail'] },
  ];
}
// ------------------------------------------------------------------------------------------------ Telegram bot panel
// GET /api/admin/telegram (status), POST .../webhook ("Đặt webhook"), .../test ("Gửi thử"), .../broadcast (composer).
// Recent chats = the "lấy chat id" helper: whoever messaged the bot (or ran /id in a group) is listed with its id.
async function tgPanel(ctx, box) {
  const r = await api.get('/api/admin/telegram'); if (!ctx.alive() || !box) return;
  if (!r.ok || !r.data) { box.innerHTML = ''; return; }
  const d = r.data;
  const yes = (b, okL = L('Đã có', 'Set'), noL = L('Chưa có', 'Missing')) => badge(b ? 'configured' : 'missing', b ? okL : noL, b ? 'success' : 'warn');
  const wh = d.webhook || {};
  const whState = !d.token_set ? badge('missing', L('Chưa có token', 'No token'), 'muted') : wh.error ? badge('err', L('Không đọc được', 'Unreadable'), 'danger') : wh.matches ? badge('ok', L('Đã đặt', 'Set'), 'success') : wh.set ? badge('warn', L('Sai địa chỉ', 'Wrong URL'), 'warn') : badge('warn', L('Chưa đặt', 'Not set'), 'warn');
  const row = (k, v) => `<div class="ad-row nw" style="justify-content:space-between;gap:1rem;padding:.375rem 0;border-bottom:1px solid var(--ad-line)"><span class="ad-sm ad-muted">${k}</span><span class="ad-sm" style="text-align:right">${v}</span></div>`;
  const chats = (d.recent_chats || []).map((c) => `<li><span class="ad-notif-ic">${icon(c.type === 'private' ? 'user' : 'userGroup', 's4')}</span><div style="flex:1;min-width:0"><p class="ad-sm ad-trunc" style="color:var(--ad-text)">${esc(c.title || c.type)}</p><p class="ad-xs ad-muted"><code>${esc(c.chat_id)}</code> · ${esc(c.type)}${c.linked ? ' · ' + L('đã liên kết khách', 'linked customer') : ''}${c.is_admin_chat ? ' · ' + L('nhận cảnh báo admin', 'admin alerts') : ''}${c.blocked ? ' · ' + L('đã chặn bot', 'blocked the bot') : ''}</p></div>${copyBtn(c.chat_id)}<span class="ad-xs ad-dim ad-nowrap">${rel(c.last_seen_at)}</span></li>`).join('');
  box.innerHTML = `<div class="ad-grid ad-g-2-1" style="align-items:start">${card({
    title: `${icon('send')} Telegram Bot`, sub: L('Liên kết tài khoản khách, thông báo hoàn phí/rút tiền, cảnh báo admin. Token chỉ nằm trong /etc/backcomtrader/api.env.', 'Customer linking, rebate/withdrawal notifications, admin alerts. The token lives only in /etc/backcomtrader/api.env.'),
    actions: `<button type="button" class="ad-btn-2 is-sm" data-tg-webhook${d.token_set ? '' : ' disabled'}>${icon('refresh')}${L('Đặt webhook', 'Set webhook')}</button><button type="button" class="ad-btn is-sm" data-tg-test${d.token_set && d.admin_chat_set ? '' : ' disabled'}>${icon('send')}${L('Gửi thử', 'Send test')}</button>`,
    body: row(L('Token bot (TELEGRAM_BOT_TOKEN)', 'Bot token (TELEGRAM_BOT_TOKEN)'), yes(d.token_set))
      + row(L('Tên bot', 'Bot username'), d.bot_username ? `<a class="ad-link" href="https://t.me/${esc(d.bot_username)}" target="_blank" rel="noopener">@${esc(d.bot_username)}</a>` : yes(false))
      + row('Webhook', `${whState}${wh.pending_update_count ? ` <span class="ad-xs ad-muted">${fmt.num(wh.pending_update_count)} ${L('chờ', 'pending')}</span>` : ''}${wh.last_error_message ? `<br><span class="ad-xs ad-err">${esc(wh.last_error_message)}</span>` : ''}${wh.error ? `<br><span class="ad-xs ad-err">${esc(wh.error)}</span>` : ''}`)
      + row(L('Cập nhật cuối từ Telegram', 'Last update from Telegram'), d.last_update_at ? `<span title="${dateTime(d.last_update_at)}">${rel(d.last_update_at)}</span>` : '<span class="ad-muted">—</span>')
      + row(L('Chat nhận cảnh báo admin', 'Admin alert chats'), d.admin_chat_set ? fmt.num(d.admin_chats) : yes(false))
      + row(L('Khách đã liên kết', 'Linked customers'), fmt.num(d.linked_users))
      + row(L('Chào thành viên mới', 'Welcome new members'), d.welcome?.enabled ? `${badge('ok', L('Đang bật', 'On'), 'success')} <span class="ad-xs ad-muted">${esc(d.welcome.title || '')}${d.welcome.topic ? L(' · theo chủ đề', ' · in a topic') : ''} · ${fmt.num(d.welcome.count)} ${L('người đã chào', 'greeted')}</span>` : `<span class="ad-xs ad-muted">${L('Tắt · thêm bot làm quản trị nhóm rồi gõ /chaomung trong chủ đề muốn chào', 'Off · make the bot a group admin, then type /chaomung in the topic')}</span>`)
      + (d.token_set ? '' : `<div class="ad-note" style="margin-top:.75rem">${icon('info')}<p class="ad-xs">${L('Tạo bot với @BotFather rồi chạy trên VPS: sudo /opt/node24/bin/node /var/www/backcomtrader/api/telegram-setup.mjs (xem Hướng Dẫn Lấy Khoá, mục Telegram).', 'Create the bot with @BotFather, then run on the VPS: sudo /opt/node24/bin/node /var/www/backcomtrader/api/telegram-setup.mjs (see the Key setup guide, Telegram).')}</p></div>`),
  })}${card({
    title: L('Lấy chat id', 'Find a chat id'), sub: L('Nhắn một tin cho bot (hoặc gõ /id trong nhóm có bot), bấm Kiểm tra lại, rồi chép id vào TELEGRAM_ADMIN_CHAT_ID.', 'Send the bot a message (or /id in a group with the bot), click Re-check, then copy the id into TELEGRAM_ADMIN_CHAT_ID.'),
    body: chats ? `<ul class="ad-list">${chats}</ul>` : empty(L('Chưa có chat nào nhắn bot.', 'No chat has messaged the bot yet.'), 'send'),
  })}</div>${d.token_set ? card({
    title: L('Gửi thông báo qua Telegram', 'Telegram broadcast'), sub: L('Gửi tới khách đã liên kết Telegram và đang bật "Tin tức và thông báo chung". Không gửi tới khách đã tắt.', 'Goes to customers who linked Telegram and keep "News and announcements" on. Customers who opted out are skipped.'), attrs: 'style="margin-top:1rem"',
    body: `<div class="ad-fgrid"><div class="ad-field" style="grid-column:1/-1"><label class="ad-label" for="tg-bc">${L('Nội dung', 'Message')}<span class="req">*</span></label><textarea id="tg-bc" class="ad-textarea" rows="4" maxlength="3500" data-tg-text></textarea></div><div class="ad-field"><label class="ad-label" for="tg-bl">${L('Ngôn ngữ', 'Language')}</label><select id="tg-bl" class="ad-select" data-tg-loc><option value="">${L('Mọi khách', 'Everyone')}</option><option value="vi">Tiếng Việt</option><option value="en">English</option></select></div></div><div class="ad-factions"><button type="button" class="ad-btn" data-tg-send>${icon('send')}${L('Gửi', 'Send')}</button></div>`,
  }) : ''}`;
}
async function tgAction(ctx, el, e) {
  const box = $('[data-tg]', el);
  if (e.target.closest('[data-tg-webhook]')) {
    const b = e.target.closest('[data-tg-webhook]'); b.disabled = true;
    const r = await api.post('/api/admin/telegram/webhook', {}); b.disabled = false;
    if (!r.ok) return toastErr(r);
    toast(L('Đã đặt webhook và menu lệnh (VI/EN)', 'Webhook and command menu (VI/EN) set')); tgPanel(ctx, box);
    return true;
  }
  if (e.target.closest('[data-tg-test]')) {
    const b = e.target.closest('[data-tg-test]'); b.disabled = true;
    const r = await api.post('/api/admin/telegram/test', {}); b.disabled = false;
    if (!r.ok) return toastErr(r);
    const res = (r.data && r.data.results) || [];
    toast(L(`Đã gửi tới ${res.filter((x) => x.ok).length}/${res.length} chat`, `Sent to ${res.filter((x) => x.ok).length}/${res.length} chats`));
    return true;
  }
  if (e.target.closest('[data-tg-send]')) {
    const text = ($('[data-tg-text]', box).value || '').trim(); const locale = $('[data-tg-loc]', box).value || undefined;
    if (!text) return toast(L('Nhập nội dung', 'Enter a message'), 'err');
    const dr = await api.post('/api/admin/telegram/broadcast', { text, locale, dry_run: true });
    if (!dr.ok) return toastErr(dr);
    const n = dr.data ? dr.data.recipients : 0;
    if (!n) return toast(L('Chưa có khách nào nhận được (chưa liên kết hoặc đã tắt).', 'Nobody to send to (not linked or opted out).'), 'err');
    const okk = await confirm({ title: L(`Gửi tới ${n} khách qua Telegram?`, `Send to ${n} customers on Telegram?`), desc: L('Tin đi ngay, không thu hồi được. Khách cũng thấy trong chuông thông báo của App.', 'Messages go out at once and cannot be recalled. Customers also see it in the App bell.'), confirmLabel: L('Gửi', 'Send'), ic: 'send' });
    if (!okk) return true;
    const r = await api.post('/api/admin/telegram/broadcast', { text, locale });
    if (!r.ok) return toastErr(r);
    toast(L(`Đã xếp hàng ${r.data && r.data.queued} tin`, `${r.data && r.data.queued} messages queued`)); $('[data-tg-text]', box).value = '';
    return true;
  }
  return false;
}
// ------------------------------------------------------------------------------------------------ Exness Partnership API panel
// GET /api/admin/integrations/exness (+ /test, /dry-run, /sync, /detect, /settings, /clients): server/routes/admin-exness.mjs.
// The key id is shown as its last 4 characters only; the private key never leaves the server.
const EXR = { credited: [L('Đã cộng', 'Credited'), 'success'], would_credit: [L('Sẽ cộng', 'Would credit'), 'info'], duplicate: [L('Đã có (nhập tay/API)', 'Already credited'), 'muted'], no_link: [L('Chưa liên kết', 'No link'), 'warn'], zero: ['0', 'muted'], error: [L('Lỗi', 'Error'), 'danger'] };
function exRows(rows) {
  if (!rows || !rows.length) return empty(L('Không có dòng nào.', 'No rows.'));
  return `<div class="ad-tw"><table class="ad-table is-compact"><thead><tr><th>${L('Ngày', 'Day')}</th><th>${L('Tài khoản', 'Account')}</th><th>${L('Khách', 'Customer')}</th><th class="c-num">Lots</th><th class="c-num">${L('Hoa hồng', 'Commission')}</th><th class="c-num">${L('Hoàn', 'Rebate')}</th><th>${L('Trạng thái', 'Status')}</th></tr></thead><tbody>${rows.slice(0, 300).map((r) => `<tr><td class="ad-nowrap">${esc(r.date)}</td><td class="ad-mono">${esc(r.account)}${r.partner_code ? ` <span class="ad-xs ad-dim">${esc(r.partner_code)}</span>` : ''}</td><td>${r.user ? esc(r.user.email) : '<span class="ad-dim">—</span>'}</td><td class="c-num">${esc(r.lots)}</td><td class="c-num">${esc(r.commission)}</td><td class="c-num">${esc(r.cashback)}</td><td>${badge(r.status, (EXR[r.status] || [r.status])[0], (EXR[r.status] || [0, 'muted'])[1])}${r.duplicate_of ? `<br><span class="ad-xs ad-dim">${esc(r.duplicate_of)}</span>` : ''}${r.error ? `<br><span class="ad-xs ad-err">${esc(r.error)}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
function exSummary(s) {
  if (!s) return '<span class="ad-muted">—</span>';
  if (s.error) return `<span class="ad-err">${esc(s.error)}</span> <span class="ad-xs ad-dim">${esc(s.from || '')}~${esc(s.to || '')} · ${rel(s.at)}</span>`;
  return `${s.dry_run ? badge('dry', L('Chạy thử', 'Dry run'), 'info') + ' ' : ''}${esc(s.from)}${s.to !== s.from ? ' ~ ' + esc(s.to) : ''}: ${s.accounts} ${L('tài khoản', 'accounts')}, ${s.dry_run ? L('sẽ cộng', 'would credit') : L('đã cộng', 'credited')} <b>${esc(s.cashback)}</b> USDT${s.users != null ? ` / ${s.users} ${L('khách', 'customers')}` : ''}${s.no_link ? ` · ${s.no_link} ${L('chưa liên kết', 'unlinked')} (${esc(s.no_link_commission)} USD)` : ''}${s.duplicate ? ` · ${s.duplicate} ${L('đã có', 'already credited')}` : ''}${s.errors ? ` · <span class="ad-err">${s.errors} ${L('lỗi', 'errors')}</span>` : ''} <span class="ad-xs ad-dim">${rel(s.at)}</span>`;
}
async function exnessPanel(ctx, box) {
  if (!box) return;
  const r = await api.get('/api/admin/integrations/exness'); if (!ctx.alive()) return;
  if (!r.ok || !r.data) { box.innerHTML = ''; return; }
  const d = r.data; const st = d.settings || {};
  const row = (k, v) => `<div class="ad-row nw" style="justify-content:space-between;gap:1rem;padding:.375rem 0;border-bottom:1px solid var(--ad-line)"><span class="ad-sm ad-muted">${k}</span><span class="ad-sm" style="text-align:right">${v}</span></div>`;
  if (!d.configured) {
    box.innerHTML = card({ title: `${icon('bolt')} Exness Partnership API`, sub: L('Tự động: kiểm tra tài khoản khách thuộc mã bc1000/doitacsan, nhận diện khách đăng ký qua link, cộng hoàn phí hằng ngày. Chưa có khoá nên chưa chạy gì; nhập file báo cáo vẫn dùng như cũ.', 'Automatic: checks customer accounts against bc1000/doitacsan, detects customers who signed up through our link, credits rebates daily. No key yet, so nothing runs; report imports work as before.'),
      body: row(L('Trạng thái', 'Status'), badge('missing', L('Chưa cấu hình', 'Not configured'), 'warn')) + `<div class="ad-note" style="margin-top:.75rem">${icon('info')}<p class="ad-xs">${L('Tạo khoá trong Exness (Quan hệ đối tác chỉ đọc, IP 14.225.255.110) rồi chạy trên VPS: sudo /opt/node24/bin/node /var/www/backcomtrader/api/exness-setup.mjs (Hướng Dẫn Lấy Khoá, mục 5.2).', 'Create the key at Exness (Partnership read-only, IP 14.225.255.110), then run on the VPS: sudo /opt/node24/bin/node /var/www/backcomtrader/api/exness-setup.mjs (Key setup guide, 5.2).')}</p></div>` });
    return;
  }
  const t = d.last_test; const det = d.last_detect;
  const exp = d.key_expires ? `${esc(d.key_expires)}${d.key_days_left != null ? ` (${d.key_days_left} ${L('ngày', 'days')})` : ''}${d.key_expiry_warning ? ' ' + badge('warn', L('Sắp hết hạn: tạo khoá mới', 'Expiring: create a new key'), 'danger') : ''}` : `<span class="ad-muted">${L('chưa nhập', 'not set')}</span>`;
  box.innerHTML = `<div class="ad-grid ad-g-2-1" style="align-items:start">${card({
    title: `${icon('bolt')} Exness Partnership API`, sub: L('Đọc báo cáo đối tác bằng khoá chỉ đọc (Ed25519). Hoàn phí dùng cùng khoá chống trùng với nhập file: một kỳ không bao giờ cộng hai lần.', 'Reads partner reports with a read-only key (Ed25519). Rebates use the same anti-duplicate key as file imports: one period is never credited twice.'),
    actions: `<button type="button" class="ad-btn-2 is-sm" data-ex-test>${icon('refresh')}${L('Kiểm tra kết nối', 'Test connection')}</button><button type="button" class="ad-btn-2 is-sm" data-ex-dry>${icon('eye')}${L('Chạy thử (dry-run)', 'Dry run')}</button><button type="button" class="ad-btn is-sm" data-ex-sync>${icon('send')}${L('Đồng bộ ngay', 'Sync now')}</button>`,
    body: row(L('Trạng thái', 'Status'), `${badge('configured', L('Đã cấu hình', 'Configured'), 'success')}${st.dry_run ? ' ' + badge('dry', L('Chế độ thử: chỉ xem, không cộng tiền', 'Dry run: view only, no credit'), 'info') : ' ' + badge('live', L('Đang cộng tiền thật', 'Live crediting'), 'warn')}`)
      + row(L('Khoá', 'Key'), `<span class="ad-mono">${esc(d.key_id || '')}</span> · ${esc(d.base_url || '')}`)
      + row(L('Hết hạn khoá', 'Key expiry'), exp)
      + row(L('Kiểm tra kết nối', 'Connection test'), t ? (t.ok ? `${badge('ok', 'OK', 'success')} ${t.clients} ${L('khách', 'clients')}, ${L('hoa hồng gần nhất', 'last reward')} ${esc(t.last_reward_date || '—')} <span class="ad-xs ad-dim">${rel(t.at)}</span>` : `<span class="ad-err">${esc(t.error)}</span> <span class="ad-xs ad-dim">${rel(t.at)}</span>`) : '<span class="ad-muted">—</span>')
      + row(L('Lần chạy cuối', 'Last run'), exSummary(d.last_run))
      + row(L('Đồng bộ thật gần nhất', 'Last live sync'), exSummary(d.last_summary))
      + row(L('Đã đồng bộ tới ngày', 'Synced through'), d.cursor ? esc(d.cursor) : '<span class="ad-muted">—</span>')
      + row(L('Lần chạy tới', 'Next run'), d.next_run_at ? `${dateTime(d.next_run_at)} <span class="ad-xs ad-dim">(${esc(st.sync_time)} ICT)</span>` : '—')
      + (d.last_error ? row(L('Lỗi gần nhất', 'Last error'), `<span class="ad-err">${esc(d.last_error)}</span> <span class="ad-xs ad-dim">${rel(d.last_error_at)}${d.fails ? ` · ${d.fails} ${L('lần liên tiếp, thử lại có giãn cách', 'in a row, retrying with backoff')}` : ''}</span>`) : '')
      + row(L('Nhận diện khách tự động', 'Auto-detection'), `${st.auto_detect ? badge('on', L('Bật', 'On'), 'success') : badge('off', L('Tắt', 'Off'), 'muted')}${det ? ` · ${det.checked} ${L('khách đã hỏi', 'users asked')}, ${det.linked} ${L('liên kết mới', 'new links')}${det.conflicts ? `, ${det.conflicts} ${L('trùng', 'conflicts')}` : ''} <span class="ad-xs ad-dim">${rel(det.at)}</span>` : ''}`),
  })}${card({
    title: L('Cài đặt', 'Settings'), sub: L('Chỉ root admin đổi được. Mặc định an toàn: chạy thử, không tự duyệt.', 'Root admin only. Safe defaults: dry run, no auto-approve.'),
    actions: `<button type="button" class="ad-btn-2 is-sm" data-ex-set>${icon('pencil')}${L('Sửa', 'Edit')}</button>`,
    body: row(L('Chế độ thử: chỉ xem, không cộng tiền', 'Dry run: view only, no credit'), st.dry_run ? L('Bật', 'On') : `<b class="ad-err">${L('Tắt', 'Off')}</b>`)
      + row(L('Tự duyệt khi khớp mã', 'Auto-approve on match'), st.auto_approve ? L('Bật', 'On') : L('Tắt', 'Off'))
      + row(L('Tự nhận diện khách đăng ký qua link', 'Auto-detect sign-ups'), st.auto_detect ? L('Bật', 'On') : L('Tắt', 'Off'))
      + row(L('Giờ đồng bộ (ICT)', 'Sync time (ICT)'), esc(st.sync_time))
      + row(L('Bắt đầu cộng từ ngày', 'Credit from day'), st.start_date ? esc(st.start_date) : L('hôm qua (lần đầu)', 'yesterday (first run)'))
      + row(L('Bù tối đa', 'Catch-up'), `${esc(st.catch_up_days)} ${L('ngày', 'days')}`)
      + `<div style="margin-top:.75rem" class="ad-row"><button type="button" class="ad-btn-2 is-sm" data-ex-codes>${icon('filter')}${L('Theo mã link', 'By link code')}</button><button type="button" class="ad-btn-2 is-sm" data-ex-detect>${icon('users')}${L('Nhận diện ngay', 'Detect now')}</button><button type="button" class="ad-btn-2 is-sm" data-ex-clients>${icon('userGroup')}${L('Khách Exness chưa có tài khoản web', 'Exness clients without a web account')} (${d.unmatched_clients || 0})</button></div>`,
  })}</div>${d.last_preview ? card({ title: L('Bản chạy thử gần nhất', 'Latest dry run'), sub: exSummary(d.last_preview), attrs: 'style="margin-top:1rem"', body: exRows(d.last_preview.rows) }) : ''}`;
}
async function exnessCodes() {
  const dlg = openDialog({ title: L('Khách và hoa hồng theo mã link (30 ngày)', 'Clients and reward by link code (30 days)'), body: `<p class="ad-sm ad-muted">${L('Đang hỏi Exness…', 'Asking Exness…')}</p>` });
  const r = await api.get('/api/admin/integrations/exness/overview');
  if (!r.ok || !r.data) { dlg.body.innerHTML = `<p class="ad-err">${esc(r.data?.message || L('Không lấy được dữ liệu', 'Could not load'))}</p>`; return; }
  const d = r.data;
  const line = (cells, tag = 'td') => `<tr>${cells.map((c, i) => `<${tag} style="padding:.4rem .5rem;text-align:${i ? 'right' : 'left'}">${c}</${tag}>`).join('')}</tr>`;
  dlg.body.innerHTML = `<p class="ad-xs ad-muted" style="margin-bottom:.5rem">${esc(d.from)} → ${esc(d.to)}</p><div style="overflow-x:auto"><table class="ad-sm" style="width:100%;border-collapse:collapse">
    ${line([L('Mã link', 'Link code'), L('Khách', 'Clients'), L('Tài khoản', 'Accounts'), L('Hoa hồng USD', 'Reward USD')], 'th')}
    ${d.rows.map((x) => line([`<span class="ad-mono">${esc(x.code || L('(không mã)', '(no code)'))}</span>${x.ours ? ' ✓' : ''}`, x.clients, x.accounts, x.reward.toFixed(2)])).join('')}</table></div>
    <p class="ad-xs ad-muted" style="margin-top:.5rem">${L('✓ = mã web đang coi là của bạn.', '✓ = a code the site treats as yours.')}</p>`;
}
async function exnessAction(ctx, el, e) {
  if (e.target.closest('[data-ex-codes]')) { await exnessCodes(); return true; }
  const box = $('[data-exness]', el);
  const busy = async (sel, fn) => { const b = e.target.closest(sel); b.disabled = true; try { return await fn(); } finally { b.disabled = false; } };
  const range = (title, label) => formDialog({ title, size: 'sm', desc: L('Để trống = các ngày chưa đồng bộ (tới hôm qua, theo ngày UTC của Exness). Tối đa 31 ngày.', 'Empty = the days not synced yet (through yesterday, Exness UTC days). Max 31 days.'), fields: [{ name: 'from', label: L('Từ ngày', 'From'), type: 'date' }, { name: 'to', label: L('Đến ngày', 'To'), type: 'date' }], submitLabel: label });
  if (e.target.closest('[data-ex-test]')) {
    const r = await busy('[data-ex-test]', () => api.post('/api/admin/integrations/exness/test', {}));
    if (!r.ok) return toastErr(r);
    r.data.ok ? toast(L(`Kết nối OK: ${r.data.clients} khách`, `Connected: ${r.data.clients} clients`)) : toast(r.data.error, 'err');
    exnessPanel(ctx, box); return true;
  }
  if (e.target.closest('[data-ex-dry]')) {
    const v = await range(L('Chạy thử (dry-run)', 'Dry run'), L('Chạy thử', 'Run')); if (!v) return true;
    const dlg = openDialog({ title: L('Chạy thử: không cộng tiền', 'Dry run: nothing credited'), size: 'lg', body: loading(5) });
    const r = await api.post('/api/admin/integrations/exness/dry-run', { from: v.from || undefined, to: v.to || undefined });
    dlg.body.innerHTML = r.ok ? `<p class="ad-sm" style="margin-bottom:.75rem">${exSummary(r.data)}</p>${exRows(r.data.rows)}` : errorBox(errText(r, L), false);
    exnessPanel(ctx, box); return true;
  }
  if (e.target.closest('[data-ex-sync]')) {
    const s = await api.get('/api/admin/integrations/exness'); const dry = !s.ok || s.data.settings.dry_run;
    const v = await range(L('Đồng bộ ngay', 'Sync now'), dry ? L('Chạy (chế độ thử)', 'Run (dry run)') : L('Đồng bộ và cộng tiền', 'Sync and credit')); if (!v) return true;
    if (!dry && !(await confirm({ title: L('Cộng hoàn phí vào ví khách?', 'Credit rebates to wallets?'), desc: L('Chế độ thử đang TẮT: các dòng khớp sẽ được cộng tiền thật. Dòng đã nhập tay/đã cộng sẽ tự bỏ qua.', 'Dry run is OFF: matching rows are credited for real. Rows already imported/credited are skipped.'), confirmLabel: L('Cộng tiền', 'Credit') }))) return true;
    const dlg = openDialog({ title: dry ? L('Chạy thử', 'Dry run') : L('Đồng bộ', 'Sync'), size: 'lg', body: loading(5) });
    const r = await api.post('/api/admin/integrations/exness/sync', { from: v.from || undefined, to: v.to || undefined });
    dlg.body.innerHTML = r.ok ? `<p class="ad-sm" style="margin-bottom:.75rem">${exSummary(r.data)}</p>${exRows(r.data.rows)}` : errorBox(errText(r, L), false);
    exnessPanel(ctx, box); return true;
  }
  if (e.target.closest('[data-ex-detect]')) {
    const r = await busy('[data-ex-detect]', () => api.post('/api/admin/integrations/exness/detect', {}));
    if (!r.ok) return toastErr(r);
    toast(r.data.skipped ? r.data.skipped : L(`Đã hỏi ${r.data.checked} khách, ${r.data.linked} liên kết mới`, `Asked ${r.data.checked} users, ${r.data.linked} new links`));
    exnessPanel(ctx, box); return true;
  }
  if (e.target.closest('[data-ex-clients]')) {
    const dlg = openDialog({ title: L('Khách Exness chưa có tài khoản web', 'Exness clients without a web account'), desc: L('Khách đăng ký Exness qua mã của bạn nhưng chưa khớp tài khoản BackComTrader nào. API Exness không trả e-mail khách nên không gửi thư mời tự động được: liên hệ trong khu vực đối tác Exness (Clients, chia sẻ liên hệ) hoặc nhắc khách đăng ký web bằng đúng e-mail Exness.', 'Clients who signed up at Exness with your code but match no BackComTrader account. The Exness API returns no client e-mail, so no automatic invitation: contact them in the Exness partner area (Clients, contact sharing) or ask them to register on the web with their Exness e-mail.'), size: 'lg', body: loading(4) });
    const r = await api.get('/api/admin/integrations/exness/clients');
    const items = r.ok ? r.data.items : [];
    dlg.body.innerHTML = !r.ok ? errorBox(errText(r, L), false) : items.length ? `<div class="ad-tw"><table class="ad-table is-compact"><thead><tr><th>Client UID</th><th>${L('Ngày đăng ký', 'Registered')}</th><th>${L('Quốc gia', 'Country')}</th><th class="c-num">Lots</th><th class="c-num">${L('Hoa hồng', 'Reward')} USD</th><th>KYC / FTD</th></tr></thead><tbody>${items.map((x) => `<tr><td class="ad-mono">${esc(x.client_uid)}</td><td>${esc(x.reg_date || '')}</td><td>${esc(x.country || '')}</td><td class="c-num">${esc(x.volume_lots ?? '')}</td><td class="c-num">${esc(x.reward_usd ?? '')}</td><td>${x.kyc_passed ? '✓' : '—'} / ${x.ftd_received ? '✓' : '—'}</td></tr>`).join('')}</tbody></table></div>` : empty(L('Không có khách nào chưa khớp.', 'No unmatched clients.'));
    return true;
  }
  if (e.target.closest('[data-ex-set]')) {
    const s = await api.get('/api/admin/integrations/exness'); if (!s.ok) return toastErr(s);
    const st = s.data.settings;
    const v = await formDialog({ title: L('Cài đặt Exness API', 'Exness API settings'), size: 'sm', grid: false, values: st, fields: [
      { name: 'dry_run', label: L('Chế độ thử: chỉ xem, không cộng tiền', 'Dry run: view only, no credit'), type: 'switch', value: st.dry_run },
      { name: 'auto_approve', label: L('Tự duyệt liên kết khi API xác nhận thuộc mã bc1000/doitacsan (và khách đã chứng minh e-mail)', 'Auto-approve links the API confirms under bc1000/doitacsan (with a proven e-mail)'), type: 'switch', value: st.auto_approve },
      { name: 'auto_detect', label: L('Tự nhận diện khách đăng ký Exness qua link (tạo liên kết chờ duyệt)', 'Auto-detect Exness sign-ups through our link (creates pending links)'), type: 'switch', value: st.auto_detect },
      { name: 'sync_time', label: L('Giờ đồng bộ hằng ngày (ICT, HH:MM)', 'Daily sync time (ICT, HH:MM)'), value: st.sync_time, required: true },
      { name: 'start_date', label: L('Chỉ cộng từ ngày (tuỳ chọn)', 'Credit from day (optional)'), type: 'date', value: st.start_date || '' },
      { name: 'catch_up_days', label: L('Bù tối đa (ngày, 1-31)', 'Catch-up (days, 1-31)'), type: 'number', min: 1, max: 31, value: st.catch_up_days },
    ], onSubmit: (x) => api.put('/api/admin/integrations/exness/settings', { ...x, catch_up_days: Number(x.catch_up_days), start_date: x.start_date || null }) });
    if (v) { toast(L('Đã lưu', 'Saved')); exnessPanel(ctx, box); }
    return true;
  }
  return false;
}
// ------------------------------------------------------------------------------------------------ Google Sheets report
// GET/PUT /api/admin/integrations/sheets, POST .../key (file text), POST .../sync: server/routes/admin-sheets.mjs.
// The key file is read in the browser and sent once; the server keeps it sealed and only shows the service e-mail.
async function sheetsPanel(ctx, box) {
  if (!box) return;
  const r = await api.get('/api/admin/integrations/sheets'); if (!ctx.alive()) return;
  if (!r.ok || !r.data) { box.innerHTML = ''; return; }
  const d = r.data;
  const row = (k, v) => `<div class="ad-row nw" style="justify-content:space-between;gap:1rem;padding:.375rem 0;border-bottom:1px solid var(--ad-line)"><span class="ad-sm ad-muted">${k}</span><span class="ad-sm" style="text-align:right;overflow-wrap:anywhere">${v}</span></div>`;
  const steps = `<ol class="ad-sm" style="margin:.75rem 0 0;padding-left:1.25rem;line-height:1.7">
    <li>${L('Google Cloud Console → chọn dự án → APIs & Services → Library → bật <b>Google Sheets API</b>.', 'Google Cloud Console → your project → APIs & Services → Library → enable <b>Google Sheets API</b>.')}</li>
    <li>${L('IAM & Admin → Service Accounts → Create service account (tên tuỳ ý) → Done → mở tài khoản vừa tạo → Keys → Add key → JSON. Máy tải về một file .json.', 'IAM & Admin → Service Accounts → Create service account → Done → open it → Keys → Add key → JSON. A .json file downloads.')}</li>
    <li>${L('Bấm <b>Tải file khoá</b> bên dưới và chọn file .json đó (điện thoại cũng được).', 'Click <b>Upload key file</b> below and pick that .json file (works on a phone too).')}</li>
    <li>${L('Mở Google Sheet → Chia sẻ → dán email tài khoản dịch vụ hiện ở đây → quyền <b>Người chỉnh sửa</b>.', 'Open the Google Sheet → Share → paste the service e-mail shown here → <b>Editor</b>.')}</li>
    <li>${L('Bấm <b>Đồng bộ ngay</b>. Sau đó web tự cập nhật mỗi phút, không cần bấm.', 'Click <b>Sync now</b> once. After that it updates by itself every minute.')}</li></ol>`;
  const sheet = d.spreadsheet_url ? `<a class="ad-link" href="${esc(d.spreadsheet_url)}" target="_blank" rel="noopener">${L('Mở Google Sheet', 'Open the Google Sheet')}</a>` : '—';
  const last = d.last_error ? `<span class="ad-err">${esc(d.last_error)}</span>` : d.last_at ? `${L('kiểm tra', 'checked')} ${rel(d.checked_at || d.last_at)} · ${L('ghi', 'written')} ${rel(d.last_at)} · ${d.rows ?? 0} ${L('dòng', 'rows')}, ${d.tabs ?? 0} tab` : L('Chưa đồng bộ lần nào', 'Not synced yet');
  box.innerHTML = card({
    title: `${icon('table')} Google Sheets`,
    sub: L('Tự ghi vào Google Sheet: người dùng (email, SĐT, Zalo…), từng sàn tách Khách / IB, ai chưa kết nối, ai giới thiệu ai. Tự cập nhật mỗi phút.', 'Writes to a Google Sheet: users, each broker split customer / IB, users not connected, referrals. Updates by itself every minute.'),
    actions: `${d.has_key ? `<button type="button" class="ad-btn is-sm" data-sh-sync>${icon('refresh')}${L('Đồng bộ ngay', 'Sync now')}</button>` : ''}<button type="button" class="ad-btn-2 is-sm" data-sh-key>${icon('upload')}${d.has_key ? L('Đổi file khoá', 'Replace key file') : L('Tải file khoá', 'Upload key file')}</button><button type="button" class="ad-btn-2 is-sm" data-sh-sheet>${L('Đổi link sheet', 'Change sheet link')}</button>`,
    body: row(L('Trạng thái', 'Status'), d.configured ? badge('ok', L('Đã kết nối', 'Connected'), 'success') : badge('missing', L('Chưa có file khoá', 'No key file yet'), 'warn'))
      + row(L('Email tài khoản dịch vụ (chia sẻ sheet cho email này)', 'Service e-mail (share the sheet with it)'), d.service_email ? `<span class="ad-mono">${esc(d.service_email)}</span> ${copyBtn(d.service_email)}` : '—')
      + row(L('Sheet', 'Sheet'), sheet) + row(L('Lần đồng bộ gần nhất', 'Last sync'), last)
      + `<input type="file" accept=".json,application/json" data-sh-file hidden>` + (d.configured && !d.last_error ? '' : steps),
  });
}
async function sheetsAction(ctx, el, e) {
  const box = $('[data-sheets]', el);
  if (e.target.closest('[data-sh-key]')) { $('[data-sh-file]', box).click(); return true; }
  if (e.target.closest('[data-sh-sheet]')) {
    const v = await formDialog({ title: L('Link Google Sheet', 'Google Sheet link'), size: 'sm', fields: [{ name: 'spreadsheet', label: L('Dán link sheet', 'Paste the sheet link'), required: true }] }); if (!v) return true;
    const r = await api.put('/api/admin/integrations/sheets', { spreadsheet: v.spreadsheet }); if (!r.ok) return toastErr(r);
    toast(L('Đã lưu link sheet', 'Sheet link saved')); sheetsPanel(ctx, box); return true;
  }
  if (e.target.closest('[data-sh-sync]')) {
    const b = e.target.closest('[data-sh-sync]'); b.disabled = true;
    const r = await api.post('/api/admin/integrations/sheets/sync', {}); b.disabled = false;
    if (!r.ok) return toastErr(r);
    r.data.ok ? toast(L(`Đã ghi ${r.data.rows} dòng vào ${r.data.tabs} tab`, `Wrote ${r.data.rows} rows to ${r.data.tabs} tabs`)) : toast(r.data.error || L('Đồng bộ lỗi', 'Sync failed'), 'err');
    sheetsPanel(ctx, box); return true;
  }
  return false;
}
function sheetsFile(ctx, el) {
  el.addEventListener('change', async (e) => {
    const input = e.target.closest('[data-sh-file]'); if (!input || !input.files || !input.files[0]) return;
    const f = input.files[0]; input.value = '';
    if (f.size > 30 * 1024) return toast(L('File quá lớn: chọn đúng file .json của tài khoản dịch vụ', 'File too large: pick the service-account .json'), 'err');
    const r = await api.post('/api/admin/integrations/sheets/key', { key: await f.text() });
    if (!r.ok) return toastErr(r);
    toast(L('Đã lưu khoá. Giờ chia sẻ sheet cho email hiện trong khung rồi bấm Đồng bộ ngay.', 'Key saved. Share the sheet with the e-mail shown, then Sync now.'));
    sheetsPanel(ctx, $('[data-sheets]', el));
  });
}
export async function integrations(ctx) {
  const { el } = ctx;
  el.innerHTML = `${pageHeader({ title: L('Tích Hợp & Khoá', 'Integrations & Keys'), desc: L('Trạng thái từng tích hợp và khoá trong /etc/backcomtrader/api.env. Khoá bí mật không bao giờ hiện ở đây — chỉ biết đã có hay còn thiếu. Bấm "Cách lấy" để xem hướng dẫn từng bước.', 'The status of each integration and key in /etc/backcomtrader/api.env. Secrets are never shown here — only whether they are set. Click "How to get it" for step-by-step instructions.'), actions: `<a class="ad-btn-2 is-sm" href="${adminHref('/admin/integrations/keys')}" data-nav>${icon('doc')}${L('Hướng Dẫn Lấy Khoá', 'Key setup guide')}</a><button type="button" class="ad-btn-2 is-sm" data-refresh>${icon('refresh')}${L('Kiểm tra lại', 'Re-check')}</button>` })}<div data-sheets style="margin-bottom:1rem"></div><div data-exness style="margin-bottom:1rem"></div><div data-tg style="margin-bottom:1rem"></div><div data-b>${loading(6)}</div>`;
  const draw = async () => {
    tgPanel(ctx, $('[data-tg]', el));
    sheetsPanel(ctx, $('[data-sheets]', el));
    exnessPanel(ctx, $('[data-exness]', el));
    const rows = await loadIntegrations(); if (!ctx.alive()) return;
    const b = $('[data-b]', el);
    if (!rows) { b.innerHTML = `<div class="ad-card">${errorBox(L('Không đọc được trạng thái tích hợp.', 'Could not read the integration status.'))}</div>`; return; }
    const ok = rows.filter((x) => x.configured).length;
    b.innerHTML = `<div class="ad-stack"><div class="ad-grid ad-g3">${kpi({ label: L('Đã cấu hình', 'Configured'), value: `${ok}<small>/ ${rows.length}</small>`, ic: 'checkCircle', tn: 'ok' })}${kpi({ label: L('Còn thiếu', 'Missing'), value: rows.length - ok, ic: 'alert', tn: rows.length - ok ? 'warn' : '' })}${kpi({ label: L('Biến môi trường thiếu', 'Missing env vars'), value: rows.reduce((a, x) => a + (x.env || []).filter((e) => !e.set).length, 0), ic: 'key', tn: 'err' })}</div>
    <div class="ad-grid ad-g3">${rows.map((x) => `<article class="ad-card ad-integ ad-spot ${x.configured ? 'ok' : 'miss'}"><div class="ad-integ-h"><span class="ad-integ-ic">${icon(IC[x.key] || 'key')}</span><div style="min-width:0;flex:1"><h3 class="ad-b ad-trunc" style="color:var(--ad-text)">${esc(x.name)}</h3>${x.configured ? badge('configured', L('Đã cấu hình', 'Configured')) : badge('missing', L('Còn thiếu', 'Missing'))}</div></div><p class="ad-sm ad-muted">${esc(x.desc || '')}</p><div>${(x.env || []).map((e) => `<div class="ad-env ${e.set ? 'ok' : 'miss'}">${icon(e.set ? 'checkCircle' : 'xCircle')}<span>${esc(e.name)}</span></div>`).join('')}</div>${x.used_by && x.used_by.length ? `<p class="ad-xs ad-dim">${L('Dùng cho', 'Used by')}: ${x.used_by.map(esc).join(', ')}</p>` : ''}<a class="ad-btn-2 is-sm" style="align-self:flex-start;margin-top:auto" href="${adminHref('/admin/integrations/keys?k=' + encodeURIComponent(x.key))}" data-nav>${icon('doc')}${x.configured ? L('Xem hướng dẫn', 'View guide') : L('Cách lấy', 'How to get it')}</a></article>`).join('')}</div>
    <div class="ad-note gold">${icon('lock')}<p class="ad-sm">${L('Đổi khoá: SSH vào VPS, sửa /etc/backcomtrader/api.env (hoặc chạy node server/setup.mjs) rồi systemctl restart backcomtrader-api. API chạy bằng Node 24 riêng tại /opt/node24/bin/node.', 'To change a key: SSH to the VPS, edit /etc/backcomtrader/api.env (or run node server/setup.mjs), then systemctl restart backcomtrader-api. The API runs on its own Node 24 at /opt/node24/bin/node.')}</p></div></div>`;
  };
  el.addEventListener('click', async (e) => { if (e.target.closest('[data-refresh]')) draw(); else if (!(await sheetsAction(ctx, el, e)) && !(await exnessAction(ctx, el, e))) tgAction(ctx, el, e); });
  sheetsFile(ctx, el);
  draw();
}
export async function keysDoc(ctx) {
  const { el, query } = ctx; const k = query.get('k');
  const tpl = document.getElementById('ad-keys-doc');
  const rows = (await loadIntegrations()) || [];
  let html = tpl ? tpl.innerHTML : '';
  if (!html) html = `<h1>${L('Hướng dẫn lấy khoá', 'Key setup guide')}</h1><p>${L('docs/KEYS.md chưa có trong bản build này. Dưới đây là danh sách khoá backend cần; mỗi khoá đặt trong /etc/backcomtrader/api.env.', 'docs/KEYS.md is not in this build yet. Below is the list of keys the backend needs; each goes in /etc/backcomtrader/api.env.')}</p>` + rows.map((x) => `<h2 id="${esc(x.key)}">${esc(x.name)}</h2><p>${esc(x.desc || '')}</p><ul>${(x.env || []).map((e) => `<li><code>${esc(e.name)}</code> — ${e.set ? L('đã có', 'set') : L('còn thiếu', 'missing')}</li>`).join('')}</ul>`).join('');
  el.innerHTML = `${pageHeader({ title: L('Hướng Dẫn Lấy Khoá', 'Key Setup Guide'), desc: L('Nguồn: docs/KEYS.md. Từng bước lấy mọi khoá chỉ chủ sở hữu mới lấy được.', 'Source: docs/KEYS.md. Step by step for every credential only the owner can obtain.'), crumb: { href: adminHref('/admin/integrations'), label: L('Tích Hợp & Khoá', 'Integrations & Keys') } })}<div class="ad-grid" style="grid-template-columns:minmax(0,1fr) 16rem;align-items:start" data-g><article class="ad-card pad ad-doc" data-doc>${html}</article><nav class="ad-card pad" style="position:sticky;top:5rem" aria-label="${L('Mục lục', 'Contents')}"><p class="ad-nav-gh">${L('Mục lục', 'Contents')}</p><div data-toc class="ad-stack g2"></div></nav></div>`;
  if (matchMedia('(max-width: 1023px)').matches) { $('[data-g]', el).style.gridTemplateColumns = 'minmax(0,1fr)'; $('nav', $('[data-g]', el)).style.position = 'static'; }
  const doc = $('[data-doc]', el);
  // docs/KEYS.md is bilingual: the VI half, then '# English'. Show the half for this page's language (toggle to switch).
  const enH = $$('h1', doc).find((h) => /^english$/i.test(h.textContent.trim()));
  let showHalf = null;
  if (enH) {
    const kids = [...doc.children]; const at = kids.indexOf(enH);
    const viBox = document.createElement('div'); const enBox = document.createElement('div');
    kids.forEach((n, i) => { if (i < at) viBox.appendChild(n); else if (i > at) enBox.appendChild(n); });
    enH.remove();
    doc.innerHTML = '<div class="ad-row" style="margin-bottom:1rem"><button type="button" class="ad-chip" data-lang-doc="vi">Tiếng Việt</button><button type="button" class="ad-chip" data-lang-doc="en">English</button></div>';
    viBox.dataset.half = 'vi'; enBox.dataset.half = 'en'; doc.append(viBox, enBox);
    showHalf = (l) => { viBox.hidden = l !== 'vi'; enBox.hidden = l !== 'en'; $$('[data-lang-doc]', doc).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.langDoc === l))); toc(); };
    doc.addEventListener('click', (e) => { const x = e.target.closest('[data-lang-doc]'); if (x) showHalf(x.dataset.langDoc); });
  }
  const visibleHs = () => $$('[data-doc] h2, [data-doc] h3', el).filter((h) => !h.closest('[hidden]'));
  $$('[data-doc] h2, [data-doc] h3', el).forEach((h, i) => { const half = h.closest('[data-half]'); h.id = (half ? half.dataset.half + '-' : '') + (h.id || 'k-' + i); });
  function toc() { $('[data-toc]', el).innerHTML = visibleHs().filter((h) => h.tagName === 'H2').map((h) => '<a class="ad-link ad-sm" href="#' + esc(h.id) + '">' + esc(h.textContent) + '</a>').join('') || '<span class="ad-xs ad-muted">—</span>'; }
  el.addEventListener('click', (e) => { const a2 = e.target.closest('[data-toc] a, [data-doc] a[href^="#"]'); if (!a2) return; const id = a2.getAttribute('href').slice(1); const t = document.getElementById(id) || visibleHs().find((h) => h.id.endsWith('-' + id)); if (t) { e.preventDefault(); t.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
  if (showHalf) showHalf(lang); else toc();
  if (k) {
    const it = rows.find((x) => x.key === k);
    const kw = [...((it && it.doc) || []), ...((it && it.env) || []).map((e2) => e2.name), k.replace(/^ex_/, '')].filter(Boolean).map((x) => String(x).toLowerCase());
    let hit = null;
    for (const w of kw) { hit = visibleHs().find((h) => h.textContent.toLowerCase().includes(w) || h.textContent.toLowerCase().includes(w.replace(/_/g, ' '))); if (hit) break; }
    if (!hit) hit = visibleHs().find((h) => /tóm tắt|summary/i.test(h.textContent));
    if (hit) { hit.dataset.keyHit = '1'; setTimeout(() => hit.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120); hit.style.boxShadow = 'inset 3px 0 0 var(--ad-p)'; hit.style.paddingLeft = '.75rem'; }
  }
}

// ================================================================================================ /admin/audit-log
export async function auditLog(ctx) {
  const { el } = ctx; const adv = { date_from: '', date_to: '' };
  el.innerHTML = `${pageHeader({ title: L('Nhật Ký Admin', 'Audit Log'), desc: L('Mọi thao tác của admin: duyệt / từ chối tiền, sửa cài đặt, khoá nick, xem như khách, gửi email… Không sửa hay xoá được.', 'Every admin action: approving / rejecting money, settings changes, bans, view-as, e-mail sends… Entries cannot be edited or deleted.') })}<div data-t></div>`;
  const ACT = [['', L('Mọi thao tác', 'All actions')], ['transaction', L('Giao dịch / rút tiền', 'Transactions / withdrawals')], ['wallet', L('Ví', 'Wallets')], ['user_exchange', L('Kết nối sàn', 'Exchange links')], ...(cryptoOn() ? [['crypto_payout', L('Hoàn phí crypto', 'Crypto rebates')]] : []), ['user', L('Khách hàng', 'Customers')], ['settings', L('Cài đặt', 'Settings')], ['broadcast', 'Email'], ['system', L('Hệ thống', 'System')], ['auth', L('Đăng nhập', 'Sign-in')]];
  let actors = [];
  const table = new DataTable($('[data-t]', el), {
    id: 'audit', exportName: 'audit-log', perPage: 25, search: { placeholder: L('Tìm nội dung, đối tượng, người làm…', 'Search summary, target, actor…') },
    filters: [{ key: 'action', label: L('Thao tác', 'Action'), options: ACT }],
    toolbarLeft: `<input type="date" class="ad-input is-sm" style="width:auto" data-df aria-label="${L('Từ ngày', 'From')}"><input type="date" class="ad-input is-sm" style="width:auto" data-dt aria-label="${L('Đến ngày', 'To')}">`,
    fetch: async (s) => { const r = await api.get('/api/admin/audit-log', { page: s.page, per_page: s.perPage, action: s.filters.action, search: s.q, ...adv }); if (!r.ok) return { error: errText(r, L) }; const l = listOf(r, 'logs'); actors = l.raw.actors || actors; return { rows: l.rows, total: l.total, lastPage: l.lastPage }; },
    columns: [
      { key: 'created_at', label: L('Thời gian', 'Time'), render: (x) => `<span class="ad-xs ad-nowrap">${dateTime(x.created_at)}</span>` },
      { key: 'actor', label: L('Người làm', 'Actor'), render: (x) => `<span class="ad-sm">${esc(x.actor)}</span><br><span class="ad-xs ad-dim ad-mono">${esc(x.ip || '')}</span>` },
      { key: 'action', label: L('Thao tác', 'Action'), render: (x) => `<span class="ad-tag ad-mono">${esc(x.action)}</span>` },
      { key: 'summary', label: L('Nội dung', 'Summary'), render: (x) => `<span class="ad-sm" style="color:var(--ad-text)">${esc(x.summary)}</span>` },
      { key: 'target', label: L('Đối tượng', 'Target'), render: (x) => `<span class="ad-mono ad-xs">${esc(x.target || '—')}</span>` },
    ],
    rowClick: (x) => openDialog({ title: x.summary, desc: `${esc(x.action)} · ${dateTime(x.created_at)}`, size: 'sm', body: `<dl class="ad-kv"><dt>${L('Người làm', 'Actor')}</dt><dd>${esc(x.actor)}</dd><dt>IP</dt><dd class="ad-mono">${esc(x.ip || '—')}</dd><dt>${L('Đối tượng', 'Target')}</dt><dd class="ad-mono">${esc(x.target || '—')}</dd></dl><pre class="ad-pre" style="margin-top:1rem">${esc(JSON.stringify(x.meta || {}, null, 2))}</pre>`, footer: `<button type="button" class="ad-btn-2" data-close>${L('Đóng', 'Close')}</button>` }),
  });
  el.addEventListener('change', (e) => { if (e.target.matches('[data-df]')) { adv.date_from = e.target.value; table.reload(); } if (e.target.matches('[data-dt]')) { adv.date_to = e.target.value; table.reload(); } });
}

export async function notFound(ctx) {
  ctx.el.innerHTML = `${pageHeader({ title: 'Not Found' })}<div class="ad-card">${empty(L('Trang admin này không tồn tại.', 'This admin page does not exist.'), 'search', `<a class="ad-btn is-sm" href="${adminHref('/admin')}" data-nav>${icon('home')}${L('Về Trung Tâm Điều Hành', 'Back to the Control Center')}</a>`)}</div>`;
}
