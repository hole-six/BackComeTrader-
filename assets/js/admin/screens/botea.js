/* BackComTrader admin: /admin/bot-ea — Bot EA (Nam Anh EA) for partners (docs/DECISIONS.md "Bot EA partner rule").
 * IB (doitacsan) requests to approve / reject, the eligible-customer list and the Telegram group link setting.
 * API: server/routes/bot-ea.mjs (/api/admin/bot-ea/*). OWNER: bot-ea. */
import { $, esc, L, rel, dateTime, userName } from '../core.js';
import { api, listOf, errText } from '../api.js';
import { icon, pageHeader, card, kpi, badge, toast, toastErr, confirm, DataTable, tabsHtml, empty, copyBtn } from '../ui.js';

const ST = { pending: [L('Chờ duyệt', 'Pending'), 'warn'], approved: [L('Đã duyệt', 'Approved'), 'success'], rejected: [L('Từ chối', 'Rejected'), 'danger'] };
const BROKER = { exness: 'Exness', xm: 'XM', vantage: 'Vantage' };
const PRESETS = [L('Không thấy IB dưới link doitacsan', 'IB not found under the doitacsan link'), L('Sai tài khoản / mã đối tác', 'Wrong account / partner ID'), L('Chưa hoàn tất đăng ký IB', 'IB registration not completed')];

export async function botEa(ctx) {
  const { el, query } = ctx;
  let view = query.get('view') === 'eligible' ? 'eligible' : 'requests';
  el.innerHTML = `${pageHeader({ title: L('Bot EA (Đối Tác)', 'Bot EA (Partners)'), desc: L('Bot EA (Nam Anh EA) miễn phí chỉ cho đối tác: khách có tài khoản Exness / XM / Vantage đã duyệt, hoặc đăng ký IB qua link doitacsan đã duyệt. Khách đủ điều kiện thấy nút vào nhóm Telegram tải bot trong App.', 'The Bot EA (Nam Anh EA) is free for partners only: customers with an approved Exness / XM / Vantage account, or an approved IB registration under the doitacsan link. Eligible customers see the Telegram group button in the app.') })}
  <div class="ad-stack"><div class="ad-grid ad-g4 keep2" data-k></div><div data-set></div><div data-tabs></div><div data-t></div></div>`;

  // ---------------------------------------------------------------- KPIs
  const kpis = async () => {
    const r = await api.get('/api/admin/bot-ea/ib-requests', { per_page: 1 }); if (!ctx.alive()) return;
    const c = (r.ok && r.data && r.data.counts) || {};
    $('[data-k]', el).innerHTML = kpi({ label: L('IB chờ duyệt', 'IB pending'), value: c.pending ?? '—', ic: 'clock', tn: c.pending ? 'warn' : '' })
      + kpi({ label: L('IB đã duyệt', 'IB approved'), value: c.approved ?? '—', ic: 'checkCircle', tn: 'ok' })
      + kpi({ label: L('IB từ chối', 'IB rejected'), value: c.rejected ?? '—', ic: 'xCircle' })
      + kpi({ label: L('Khách đủ điều kiện', 'Eligible customers'), value: c.eligible ?? '—', ic: 'users', tn: 'info' });
  };

  // ---------------------------------------------------------------- Telegram link setting
  const settingsBox = async () => {
    const box = $('[data-set]', el);
    const r = await api.get('/api/admin/bot-ea/settings'); if (!ctx.alive() || !box) return;
    if (!r.ok) { box.innerHTML = ''; return; }
    const d = r.data || {};
    box.innerHTML = card({ title: L('Link nhóm Telegram tải Bot EA', 'Bot EA Telegram group link'), sub: L('Chỉ gửi cho khách đủ điều kiện qua API đã đăng nhập (không nằm trong HTML/JS công khai).', 'Sent only to eligible customers through the signed-in API (never in public HTML/JS).'),
      body: `<form class="ad-row" style="gap:.5rem;flex-wrap:wrap" data-tg novalidate><input class="ad-input" style="flex:1 1 18rem" name="telegram_url" type="url" maxlength="300" value="${esc(d.telegram_url || '')}" placeholder="https://t.me/…" aria-label="Telegram URL"><button type="submit" class="ad-btn">${icon('check')}${L('Lưu', 'Save')}</button>${d.telegram_url !== d.default_telegram_url ? `<button type="button" class="ad-btn-2" data-tg-reset>${L('Về mặc định', 'Reset to default')}</button>` : ''}</form><p class="ad-xs ad-muted" style="margin-top:.5rem">${L('Mặc định', 'Default')}: ${esc(d.default_telegram_url || '')} · ${L('Link tuyển IB', 'IB recruitment link')}: <a class="ad-link" href="${esc(d.ib_link || '')}" target="_blank" rel="noopener">${esc(d.ib_link || '')}</a>${copyBtn(d.ib_link || '')}</p>` });
    const form = $('[data-tg]', box);
    const save = async (url) => { const s = await api.put('/api/admin/bot-ea/settings', { telegram_url: url }); if (!s.ok) return toastErr(s); toast(L('Đã lưu link Telegram', 'Telegram link saved')); settingsBox(); };
    form.addEventListener('submit', (e) => { e.preventDefault(); const v = form.telegram_url.value.trim(); if (!/^https:\/\//i.test(v)) return toast(L('Link phải bắt đầu bằng https://', 'The link must start with https://'), 'err'); save(v); });
    const rs = $('[data-tg-reset]', box); if (rs) rs.onclick = () => save(d.default_telegram_url);
  };

  // ---------------------------------------------------------------- tables
  let table = null;
  const draw = () => {
    $('[data-tabs]', el).innerHTML = tabsHtml([['requests', L('Yêu cầu IB (doitacsan)', 'IB requests (doitacsan)')], ['eligible', L('Khách đủ điều kiện', 'Eligible customers')]], view, 'data-view');
    $('[data-t]', el).innerHTML = '';
    table = view === 'requests' ? requestsTable() : eligibleTable();
  };
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (!b || b.dataset.view === view) return; view = b.dataset.view; draw(); });

  const decide = async (x, status) => {
    if (status === 'approved') {
      if (await confirm({ title: L('Duyệt đăng ký IB?', 'Approve IB registration?'), desc: L(`Xác nhận <b>${esc(userName(x.user))}</b> đã đăng ký IB (${esc(x.ib_account)}) dưới link doitacsan. Khách sẽ mở khoá Bot EA và nhận thông báo.`, `Confirm <b>${esc(userName(x.user))}</b> registered as an IB (${esc(x.ib_account)}) under the doitacsan link. The customer unlocks the Bot EA and is notified.`), tone: 'ok', confirmLabel: L('Duyệt', 'Approve'), run: () => api.patch(`/api/admin/bot-ea/ib-requests/${x.id}/status`, { status: 'approved' }) })) { toast(L('Đã duyệt', 'Approved')); table.reload(); kpis(); ctx.refreshCounts && ctx.refreshCounts(); }
    } else if (await confirm({ title: x.status === 'approved' ? L('Thu hồi quyền Bot EA (IB)?', 'Revoke Bot EA (IB)?') : L('Từ chối yêu cầu IB?', 'Reject IB request?'), desc: L('Lý do sẽ hiển thị cho khách.', 'The reason is shown to the customer.'), tone: 'danger', confirmLabel: L('Từ chối', 'Reject'), input: { label: L('Lý do', 'Reason'), textarea: true, required: true, presets: PRESETS }, run: (reason) => api.patch(`/api/admin/bot-ea/ib-requests/${x.id}/status`, { status: 'rejected', reject_reason: reason }) })) { toast(L('Đã từ chối', 'Rejected')); table.reload(); kpis(); ctx.refreshCounts && ctx.refreshCounts(); }
  };

  const requestsTable = () => new DataTable($('[data-t]', el), {
    id: 'botea-ib', exportName: 'bot-ea-ib-requests', perPage: 20, search: { placeholder: L('Tìm tên, email, tài khoản IB…', 'Search name, e-mail, IB account…') },
    tabs: { key: 'status', items: [['pending', ST.pending[0]], ['approved', ST.approved[0]], ['rejected', ST.rejected[0]], ['', L('Tất cả', 'All')]], value: 'pending' },
    empty: (t) => empty(t.state.tab === 'pending' ? L('Không có yêu cầu IB nào chờ duyệt.', 'No IB requests awaiting review.') : L('Không có yêu cầu.', 'No requests.'), 'inbox'),
    fetch: async (s) => { const r = await api.get('/api/admin/bot-ea/ib-requests', { page: s.page, per_page: s.perPage, status: s.tab || undefined, search: s.q || undefined }); if (!r.ok) return { error: errText(r, L) }; const l = listOf(r, 'ib_requests'); return { rows: l.rows, total: l.total, lastPage: l.lastPage }; },
    columns: [
      { key: 'user', label: L('Khách', 'Customer'), nohide: true, csv: (x) => `${userName(x.user)} <${x.user && x.user.email}>`, render: (x) => `<div><b style="color:var(--ad-text)">${esc(userName(x.user))}</b><br><span class="ad-xs ad-muted">${esc((x.user && x.user.email) || '')} · #${esc(x.user && x.user.id)}</span></div>` },
      { key: 'ib_account', label: L('Tài khoản IB', 'IB account'), render: (x) => `<span class="ad-row nw"><b class="ad-num">${esc(x.ib_account)}</b>${copyBtn(x.ib_account)}</span>` },
      { key: 'note', label: L('Ghi chú', 'Note'), render: (x) => `<span class="ad-sm ad-trunc" style="max-width:20rem">${esc(x.note || '—')}</span>${x.status === 'rejected' && x.reject_reason ? `<br><span class="ad-xs t-err">${L('Lý do', 'Reason')}: ${esc(x.reject_reason)}</span>` : ''}` },
      { key: 'status', label: L('Trạng thái', 'Status'), render: (x) => badge(x.status, ST[x.status][0], ST[x.status][1]) },
      { key: 'created_at', label: L('Gửi lúc', 'Sent'), render: (x) => `<span class="ad-xs ad-nowrap" title="${dateTime(x.created_at)}">${rel(x.created_at)}</span>` },
      { key: 'actions', label: '', cls: 'c-act', nohide: true, render: (x) => `<div class="ad-acts">${x.status !== 'approved' ? `<button type="button" class="ad-act ok" data-act="approve" title="${L('Duyệt', 'Approve')}">${icon('check')}</button>` : ''}<button type="button" class="ad-act err" data-act="reject" title="${x.status === 'approved' ? L('Thu hồi', 'Revoke') : L('Từ chối', 'Reject')}">${icon('x')}</button></div>` },
    ],
    onAction: { approve: (x) => decide(x, 'approved'), reject: (x) => decide(x, 'rejected') },
  });

  const eligibleTable = () => new DataTable($('[data-t]', el), {
    id: 'botea-eligible', exportName: 'bot-ea-eligible', perPage: 20, search: { placeholder: L('Tìm tên, email…', 'Search name, e-mail…') },
    empty: () => empty(L('Chưa có khách nào đủ điều kiện.', 'No eligible customers yet.'), 'users'),
    fetch: async (s) => { const r = await api.get('/api/admin/bot-ea/eligible', { page: s.page, per_page: s.perPage, search: s.q || undefined }); if (!r.ok) return { error: errText(r, L) }; const l = listOf(r, 'users'); return { rows: l.rows, total: l.total, lastPage: l.lastPage }; },
    columns: [
      { key: 'user', label: L('Khách', 'Customer'), nohide: true, csv: (x) => `${x.name || ''} <${x.email}>`, render: (x) => `<div><b style="color:var(--ad-text)">${esc(x.name || x.email)}</b><br><span class="ad-xs ad-muted">${esc(x.email)} · #${esc(x.id)}</span></div>` },
      { key: 'brokers', label: L('Tài khoản sàn đã duyệt', 'Approved broker accounts'), csv: (x) => x.reasons.broker_approved.map((b) => `${b.broker}:${b.account}`).join(' '), render: (x) => (x.reasons.broker_approved.length ? x.reasons.broker_approved.map((b) => `<span class="ad-tag">${esc(BROKER[b.broker] || b.name || b.broker)} · ${esc(b.account || '')}</span>`).join(' ') : '<span class="ad-muted">—</span>') },
      { key: 'ib', label: 'IB (doitacsan)', csv: (x) => (x.reasons.ib_approved ? x.ib_request && x.ib_request.ib_account : ''), render: (x) => (x.reasons.ib_approved ? badge('approved', `IB ${x.ib_request ? x.ib_request.ib_account : ''}`, 'success') : '<span class="ad-muted">—</span>') },
      { key: 'created_at', label: L('Đăng ký App', 'Joined'), render: (x) => `<span class="ad-xs ad-nowrap" title="${dateTime(x.created_at)}">${rel(x.created_at)}</span>` },
    ],
    rowClick: (x) => ctx.nav(`/admin/users?search=${encodeURIComponent(x.email)}`),
  });

  kpis(); settingsBox(); draw();
}
