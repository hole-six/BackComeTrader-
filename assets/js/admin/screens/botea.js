/* BackComTrader admin: /admin/bot-ea — Bot EA (Nam Anh EA) for partners (docs/DECISIONS.md "Bot EA partner rule").
 * IB requests, EA activations and the eligible-customer list.
 * API: server/routes/bot-ea.mjs (/api/admin/bot-ea/*). OWNER: bot-ea. */
import { $, esc, L, rel, date, dateTime, userName, fmt } from '../core.js';
import { api, listOf, errText } from '../api.js';
import { icon, pageHeader, kpi, badge, toast, confirm, DataTable, tabsHtml, empty, copyBtn } from '../ui.js';
import { holdBadge, holdText, remindCustomer, pauseCustomer, resumeCustomer } from '../hold.js';

const ST = { pending: [L('Chờ duyệt', 'Pending'), 'warn'], approved: [L('Đã duyệt', 'Approved'), 'success'], rejected: [L('Từ chối', 'Rejected'), 'danger'] };
const BROKER = { exness: 'Exness', xm: 'XM', vantage: 'Vantage' };
const PRESETS = [L('Không tìm thấy ID trong danh sách đối tác giới thiệu', 'ID not found among referred partners'), L('Sai tài khoản / mã đối tác', 'Wrong account / partner ID'), L('Chưa hoàn tất đăng ký IB', 'IB registration not completed')];

export async function botEa(ctx) {
  const { el, query } = ctx;
  let view = ['eligible', 'requests', 'inactive'].includes(query.get('view')) ? query.get('view') : 'activations';
  let sheetUrl = null;
  let broker = '';
  el.innerHTML = `${pageHeader({ title: L('Bot EA (Đối Tác)', 'Bot EA (Partners)'), desc: L('Duyệt yêu cầu kích hoạt Bot EA (số MT5), hồ sơ IB và xem khách đủ điều kiện. Khách có tài khoản giao dịch đã duyệt được dùng Bot EA.', 'Review Bot EA activation requests (MT5 numbers), IB applications and eligible customers. Customers with an approved trading account can use Bot EA.'), actions: `<a class="ad-btn-2" href="/admin/indicators" data-nav>${icon('plus')}${L('Thêm / sửa bot và hướng dẫn', 'Add / edit bots and guides')}</a>` })}
  <div class="ad-stack"><div class="ad-grid ad-g4 keep2" data-k></div><div data-tabs></div><div data-bar></div><div data-t></div></div>`;

  // ---------------------------------------------------------------- KPIs
  let actPending = 0;
  let resumeAsks = 0;
  const kpis = async () => {
    const a = await api.get('/api/admin/bot-ea/activations', { per_page: 1 });
    const ia = await api.get('/api/admin/bot-ea/inactive', { view: 'paused', per_page: 1 });
    if (ia.ok && ia.data && ia.data.counts) resumeAsks = ia.data.counts.resume_requested || 0;
    if (a.ok && a.data) { actPending = (a.data.counts && a.data.counts.pending) || 0; sheetUrl = a.data.sheet_url || null; if (ctx.alive() && table) { paintTabs(); paintBar(); } }
    const r = await api.get('/api/admin/bot-ea/ib-requests', { per_page: 1 }); if (!ctx.alive()) return;
    const c = (r.ok && r.data && r.data.counts) || {};
    $('[data-k]', el).innerHTML = kpi({ label: L('IB chờ duyệt', 'IB pending'), value: c.pending ?? '—', ic: 'clock', tn: c.pending ? 'warn' : '' })
      + kpi({ label: L('IB đã duyệt', 'IB approved'), value: c.approved ?? '—', ic: 'checkCircle', tn: 'ok' })
      + kpi({ label: L('IB từ chối', 'IB rejected'), value: c.rejected ?? '—', ic: 'xCircle' })
      + kpi({ label: L('Khách đủ điều kiện', 'Eligible customers'), value: c.eligible ?? '—', ic: 'users', tn: 'info' });
  };

  // ---------------------------------------------------------------- tables
  let table = null;
  const paintTabs = () => {
    $('[data-tabs]', el).innerHTML = tabsHtml([['activations', L('Kích hoạt EA', 'EA activation') + (actPending ? ' (' + actPending + ')' : '')], ['requests', L('Yêu cầu IB', 'IB applications')], ['eligible', L('Khách đủ điều kiện', 'Eligible customers')], ['inactive', L('Không giao dịch', 'Not trading') + (resumeAsks ? ' (' + resumeAsks + ')' : '')]], view, 'data-view')
      + (view === 'requests' ? `<label class="ad-row ad-sm">${L('Sàn', 'Broker')} <select class="ad-input" data-ib-broker><option value="">${L('Tất cả', 'All')}</option><option value="exness">Exness</option><option value="xm">XM</option><option value="vantage">Vantage</option></select></label>` : '');
    const filter = $('[data-ib-broker]', el);
    if (filter) { filter.value = broker; filter.onchange = () => { broker = filter.value; table.state.page = 1; table.reload(); }; }
  };
  const paintBar = () => {
    if (view === 'inactive') return; // the inactive table paints its own bar (data dates)
    $('[data-bar]', el).innerHTML = view === 'activations'
      ? `<p class="ad-sm ad-muted" style="margin:.5rem 0">${L('Thêm số MT5 vào trang tính kích hoạt của bot rồi bấm ✓. Khách nhận thông báo ngay khi bạn bấm.', 'Add the MT5 number to the bot activation sheet, then press ✓. The customer is notified as soon as you do.')} ${sheetUrl ? `<a class="ad-btn-2" href="${esc(sheetUrl)}" target="_blank" rel="noopener">${icon('external')}${L('Mở trang tính', 'Open sheet')}</a>` : L('(Chưa có link trang tính kích hoạt.)', '(No activation sheet link configured.)')}</p>`
      : '';
  };
  const draw = () => {
    paintTabs(); $('[data-bar]', el).innerHTML = ''; paintBar();
    $('[data-t]', el).innerHTML = '';
    table = view === 'activations' ? activationsTable() : view === 'requests' ? requestsTable() : view === 'inactive' ? inactiveTable() : eligibleTable();
  };
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (!b || b.dataset.view === view) return; view = b.dataset.view; draw(); });

  const decide = async (x, status) => {
    if (status === 'approved') {
      const xm = x.broker === 'xm';
      const applicant = `<b>${esc(userName(x.user))}</b> (${esc(x.ib_account)})`;
      const desc = xm
        ? L(`Xác nhận đã đối chiếu ${applicant} trong XM Partners. ID này thuộc một đối tác cấp dưới của mình và thông tin đăng ký khớp với người gửi.`, `Confirm that you checked ${applicant} in XM Partners and that the sub-affiliate belongs to your network and matches the applicant.`)
        : L(`Xác nhận ${applicant} đã đăng ký IB Exness dưới link doitacsan.`, `Confirm that ${applicant} registered as an Exness IB under the doitacsan link.`);
      if (await confirm({ title: L('Duyệt đăng ký IB?', 'Approve IB registration?'), desc, tone: 'ok', confirmLabel: xm ? L('Đã đối chiếu và duyệt', 'Verified, approve') : L('Duyệt', 'Approve'), run: () => api.patch(`/api/admin/bot-ea/ib-requests/${x.id}/status`, { status: 'approved', ...(xm ? { partner_confirmed: true } : {}) }) })) { toast(L('Đã duyệt', 'Approved')); table.reload(); kpis(); ctx.refreshCounts && ctx.refreshCounts(); }
    } else if (await confirm({ title: x.status === 'approved' ? L('Thu hồi quyền Bot EA (IB)?', 'Revoke Bot EA (IB)?') : L('Từ chối yêu cầu IB?', 'Reject IB request?'), desc: L('Lý do sẽ hiển thị cho khách.', 'The reason is shown to the customer.'), tone: 'danger', confirmLabel: L('Từ chối', 'Reject'), input: { label: L('Lý do', 'Reason'), textarea: true, required: true, presets: PRESETS }, run: (reason) => api.patch(`/api/admin/bot-ea/ib-requests/${x.id}/status`, { status: 'rejected', reject_reason: reason }) })) { toast(L('Đã từ chối', 'Rejected')); table.reload(); kpis(); ctx.refreshCounts && ctx.refreshCounts(); }
  };

  const ACT_ST = { pending: [L('Chờ duyệt', 'Pending'), 'warn'], active: [L('Đã kích hoạt', 'Active'), 'success'], rejected: [L('Từ chối', 'Rejected'), 'danger'] };
  const ACT_PRESETS = [L('Số tài khoản không đúng', 'Wrong account number'), L('Khách yêu cầu đổi tài khoản', 'Customer asked to change account'), L('Tài khoản không phải MT5', 'Not an MT5 account')];
  const actDone = () => { table.reload(); kpis(); ctx.refreshCounts && ctx.refreshCounts(); };
  const decideAct = async (x, status) => {
    const who = `<b>${esc(userName(x.user))}</b> (MT5 <b class="ad-num">${esc(x.account)}</b>)`;
    const url = `/api/admin/bot-ea/activations/${x.id}/status`;
    if (status === 'active') {
      const desc = L(`Xác nhận bạn đã thêm ${who} vào trang tính kích hoạt. Khách sẽ được báo là đã kích hoạt.`, `Confirm you added ${who} to the activation sheet. The customer is told it is active.`);
      if (await confirm({ title: L('Đã thêm vào trang tính?', 'Added to the sheet?'), desc, tone: 'ok', confirmLabel: L('Đã kích hoạt', 'Activated'), run: () => api.patch(url, { status: 'active' }) })) { toast(L('Đã kích hoạt', 'Activated')); actDone(); }
      return;
    }
    const revoke = x.status === 'active';
    const desc = revoke ? L('Nhớ xoá số này khỏi trang tính. Lý do sẽ hiển thị cho khách.', 'Remember to remove this number from the sheet. The reason is shown to the customer.') : L('Lý do sẽ hiển thị cho khách.', 'The reason is shown to the customer.');
    if (await confirm({ title: revoke ? L('Thu hồi kích hoạt?', 'Revoke activation?') : L('Từ chối yêu cầu kích hoạt?', 'Reject activation request?'), desc, tone: 'danger', confirmLabel: revoke ? L('Thu hồi', 'Revoke') : L('Từ chối', 'Reject'), input: { label: L('Lý do', 'Reason'), textarea: true, required: true, presets: ACT_PRESETS }, run: (reason) => api.patch(url, { status: 'rejected', reject_reason: reason }) })) { toast(L('Đã cập nhật', 'Updated')); actDone(); }
  };
  const activationsTable = () => new DataTable($('[data-t]', el), {
    id: 'botea-act', exportName: 'bot-ea-activations', perPage: 20, search: { placeholder: L('Tìm tên, email, số MT5…', 'Search name, e-mail, MT5 number…') },
    tabs: { key: 'status', items: [['pending', ACT_ST.pending[0]], ['active', ACT_ST.active[0]], ['rejected', ACT_ST.rejected[0]], ['', L('Tất cả', 'All')]], value: 'pending' },
    empty: (t) => empty(t.state.tab === 'pending' ? L('Không có yêu cầu kích hoạt nào chờ duyệt.', 'No activation requests awaiting review.') : L('Không có yêu cầu.', 'No requests.'), 'inbox'),
    fetch: async (s) => { const r = await api.get('/api/admin/bot-ea/activations', { page: s.page, per_page: s.perPage, status: s.tab || undefined, search: s.q || undefined }); if (!r.ok) return { error: errText(r, L) }; const l = listOf(r, 'activations'); return { rows: l.rows, total: l.total, lastPage: l.lastPage }; },
    columns: [
      { key: 'user', label: L('Khách', 'Customer'), nohide: true, csv: (x) => `${userName(x.user)} <${x.user && x.user.email}>`, render: (x) => `<div><b style="color:var(--ad-text)">${esc(userName(x.user))}</b><br><span class="ad-xs ad-muted">${esc((x.user && x.user.email) || '')} · #${esc(x.user && x.user.id)}</span></div>` },
      { key: 'account', label: L('Số MT5', 'MT5 number'), nohide: true, render: (x) => `<span class="ad-row nw"><b class="ad-num">${esc(x.account)}</b>${copyBtn(x.account)}</span>` },
      { key: 'status', label: L('Trạng thái', 'Status'), render: (x) => badge(x.status, ACT_ST[x.status][0], ACT_ST[x.status][1]) + (x.status === 'rejected' && x.reject_reason ? `<br><span class="ad-xs t-err">${esc(x.reject_reason)}</span>` : '') },
      { key: 'created_at', label: L('Gửi lúc', 'Sent'), render: (x) => `<span class="ad-xs ad-nowrap" title="${dateTime(x.created_at)}">${rel(x.created_at)}</span>` },
      { key: 'actions', label: '', cls: 'c-act', nohide: true, render: (x) => `<div class="ad-acts">${x.status !== 'active' ? `<button type="button" class="ad-act ok" data-act="approve" title="${L('Đã kích hoạt', 'Activated')}">${icon('check')}</button>` : ''}<button type="button" class="ad-act err" data-act="reject" title="${x.status === 'active' ? L('Thu hồi', 'Revoke') : L('Từ chối', 'Reject')}">${icon('x')}</button></div>` },
    ],
    onAction: { approve: (x) => decideAct(x, 'active'), reject: (x) => decideAct(x, 'rejected') },
  });

  const requestsTable = () => new DataTable($('[data-t]', el), {
    id: 'botea-ib', exportName: 'bot-ea-ib-requests', perPage: 20, search: { placeholder: L('Tìm tên, email, tài khoản IB…', 'Search name, e-mail, IB account…') },
    tabs: { key: 'status', items: [['pending', ST.pending[0]], ['approved', ST.approved[0]], ['rejected', ST.rejected[0]], ['', L('Tất cả', 'All')]], value: 'pending' },
    empty: (t) => empty(t.state.tab === 'pending' ? L('Không có yêu cầu IB nào chờ duyệt.', 'No IB requests awaiting review.') : L('Không có yêu cầu.', 'No requests.'), 'inbox'),
    fetch: async (s) => { const r = await api.get('/api/admin/bot-ea/ib-requests', { page: s.page, per_page: s.perPage, status: s.tab || undefined, broker: broker || undefined, search: s.q || undefined }); if (!r.ok) return { error: errText(r, L) }; const l = listOf(r, 'ib_requests'); return { rows: l.rows, total: l.total, lastPage: l.lastPage }; },
    columns: [
      { key: 'user', label: L('Khách', 'Customer'), nohide: true, csv: (x) => `${userName(x.user)} <${x.user && x.user.email}>`, render: (x) => `<div><b style="color:var(--ad-text)">${esc(userName(x.user))}</b><br><span class="ad-xs ad-muted">${esc((x.user && x.user.email) || '')} · #${esc(x.user && x.user.id)}</span></div>` },
      { key: 'broker', label: L('Sàn', 'Broker'), render: (x) => `<span class="ad-tag">${esc(BROKER[x.broker] || 'Exness')}</span>` },
      { key: 'ib_account', label: L('Tài khoản IB', 'IB account'), render: (x) => `<span class="ad-row nw"><b class="ad-num">${esc(x.ib_account)}</b>${copyBtn(x.ib_account)}</span>${x.broker === 'xm' && x.status === 'pending' ? '<a class="ad-link ad-xs" href="https://mypartners.xm.com/" target="_blank" rel="noopener">XM Partners</a>' : ''}` },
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
      { key: 'grant', label: L('Cấp tay', 'Granted'), csv: (x) => (x.reasons.granted ? (x.reasons.granted.partner ? 'partner' : 'customer') : ''), render: (x) => (x.reasons.granted ? badge('approved', x.reasons.granted.partner ? L('Đối tác', 'Partner') : L('Khách hàng', 'Customer'), 'success') : '<span class="ad-muted">—</span>') },
      { key: 'ib', label: 'IB', csv: (x) => (x.reasons.ib_approved ? x.ib_request && x.ib_request.ib_account : ''), render: (x) => (x.reasons.ib_approved ? badge('approved', `IB ${BROKER[x.ib_request?.broker] || 'Exness'} · ${x.ib_request?.ib_account || ''}`, 'success') : '<span class="ad-muted">—</span>') },
      { key: 'created_at', label: L('Đăng ký App', 'Joined'), render: (x) => `<span class="ad-xs ad-nowrap" title="${dateTime(x.created_at)}">${rel(x.created_at)}</span>` },
    ],
    rowClick: (x) => ctx.nav(`/admin/users?search=${encodeURIComponent(x.email)}`),
  });

  // Inactive customers (owner + team 2026-12-24): remind by e-mail 2–3 times, then pause by hand; reopen when they trade.
  const inactiveTable = () => new DataTable($('[data-t]', el), {
    id: 'botea-inactive', exportName: 'khach-khong-giao-dich', perPage: 20, search: { placeholder: L('Tìm tên, email, số tài khoản…', 'Search name, e-mail, account…') },
    tabs: { key: 'view', items: [['idle', L('Không giao dịch', 'Not trading')], ['paused', L('Đang tạm khoá', 'Paused')], ['all', L('Tất cả', 'All')]], value: query.get('tab') === 'paused' ? 'paused' : 'idle' },
    filters: [{ key: 'days', label: L('Không giao dịch từ', 'No trades for'), options: [['30', L('≥ 30 ngày', '≥ 30 days')], ['60', L('≥ 60 ngày', '≥ 60 days')], ['90', L('≥ 90 ngày', '≥ 90 days')]], value: '30' }],
    empty: (t) => empty(t.state.tab === 'paused' ? L('Không có khách nào đang bị tạm khoá.', 'No paused customers.') : L('Không có khách nào ngừng giao dịch quá số ngày đã chọn.', 'No customer has stopped trading for that long.'), 'users'),
    fetch: async (s) => {
      const r = await api.get('/api/admin/bot-ea/inactive', { page: s.page, per_page: s.perPage, view: s.tab || 'idle', days: s.filters.days || 30, search: s.q || undefined });
      if (!r.ok) return { error: errText(r, L) };
      const d = r.data || {};
      const until = Object.entries(d.data_until || {}).map(([b, v]) => `${esc(BROKER[b] || b)} ${v ? date(v) : '—'}`).join(' · ');
      if (ctx.alive() && view === 'inactive') $('[data-bar]', el).innerHTML = `<p class="ad-sm ad-muted" style="margin:.5rem 0">${L('Khách có tài khoản sàn đã duyệt nhưng không có giao dịch trong số ngày đã chọn. Nhóm thống nhất: gửi email nhắc 2–3 lần, khách vẫn không giao dịch mới bấm tạm khoá. Không có gì tự động.', 'Customers with an approved broker account and no trades in the chosen period. Agreed rule: send 2–3 reminder e-mails, pause only if they still do not trade. Nothing happens automatically.')}<br>${L('Dữ liệu giao dịch mới nhất', 'Latest trading data')}: ${until || L('chưa có', 'none yet')}. ${L('Exness tự cập nhật mỗi ngày; XM, Vantage theo file báo cáo đã nhập.', 'Exness updates daily; XM and Vantage come from the imported reports.')}</p>`;
      if (d.counts) { resumeAsks = d.counts.resume_requested || 0; paintTabs(); }
      const l = listOf(r, 'users');
      return { rows: l.rows, total: l.total, lastPage: l.lastPage };
    },
    rowId: (x) => x.user.id,
    columns: [
      { key: 'user', label: L('Khách', 'Customer'), nohide: true, csv: (x) => `${userName(x.user)} <${x.user.email}>`, render: (x) => `<div><b style="color:var(--ad-text)">${esc(userName(x.user))}</b><br><span class="ad-xs ad-muted">${esc(x.user.email)} · #${esc(x.user.id)}</span></div>` },
      { key: 'accounts', label: L('Tài khoản sàn', 'Broker accounts'), csv: (x) => x.accounts.map((a) => `${a.broker}:${a.account}`).join(' '), render: (x) => (x.accounts.length ? x.accounts.map((a) => `<span class="ad-tag">${esc(BROKER[a.broker] || a.name || a.broker)} · ${esc(a.account || '')}</span>`).join(' ') : `<span class="ad-muted">${L('IB / cấp tay', 'IB / hand grant')}</span>`) + (x.bot_ea_account ? `<br><span class="ad-xs ad-muted">Bot EA: MT5 ${esc(x.bot_ea_account)}</span>` : '') },
      { key: 'last', label: L('Giao dịch gần nhất', 'Last trade'), csv: (x) => x.last_trade || '', render: (x) => `${x.last_trade ? `<b>${date(x.last_trade)}</b>` : `<span class="ad-muted">${L('Chưa có giao dịch nào', 'No trades recorded')}</span>`}${x.idle_days != null ? `<br><span class="ad-xs ${x.idle_days >= 60 ? 't-err' : x.idle_days >= 30 ? 't-warn' : 'ad-muted'}">${x.last_trade ? L(`${x.idle_days} ngày không giao dịch`, `${x.idle_days} days without trades`) : L(`${x.idle_days} ngày từ khi duyệt`, `${x.idle_days} days since approval`)}</span>` : ''}${x.traded_since_reminder || x.traded_since_pause ? `<br>${badge('approved', L('Đã giao dịch lại', 'Trading again'), 'success')}` : ''}` },
      { key: 'lots', label: L('Lot 30 / 60 ngày', 'Lots 30 / 60 d'), csv: (x) => `${x.lots_30}/${x.lots_60}`, render: (x) => `<span class="ad-num ad-nowrap">${fmt.num(x.lots_30)} / ${fmt.num(x.lots_60)}</span>` },
      { key: 'hold', label: L('Nhắc / khoá', 'Reminded / paused'), csv: (x) => (x.hold ? (x.hold.paused ? 'paused' : `reminded ${x.hold.reminders}`) : ''), render: (x) => `${holdBadge(x.hold) || `<span class="ad-muted">${L('Chưa nhắc', 'Not reminded')}</span>`}<br><span class="ad-xs ad-muted">${holdText(x.hold)}</span>${x.hold && x.hold.pause_reason ? `<br><span class="ad-xs ad-muted">${L('Ghi chú', 'Note')}: ${esc(x.hold.pause_reason)}</span>` : ''}` },
      { key: 'actions', label: '', cls: 'c-act', nohide: true, render: (x) => `<div class="ad-acts">${x.hold && x.hold.paused
        ? `<button type="button" class="ad-btn-2 is-sm" data-act="resume">${icon('unlock')}${L('Mở lại', 'Reopen')}</button>`
        : `<button type="button" class="ad-btn-2 is-sm" data-act="remind">${icon('mail')}${L('Nhắc', 'Remind')}</button><button type="button" class="ad-btn-danger is-sm" data-act="pause">${icon('lock')}${L('Tạm khoá', 'Pause')}</button>`}</div>` },
    ],
    onAction: {
      remind: async (x) => { if (await remindCustomer(x.user, x.hold, { idleDays: x.idle_days })) table.reload(); },
      pause: async (x) => { if (await pauseCustomer(x.user, x.hold, { botEaAccount: x.bot_ea_account })) { table.reload(); kpis(); } },
      resume: async (x) => { if (await resumeCustomer(x.user, x.hold, { botEaAccount: x.bot_ea_account })) { table.reload(); kpis(); ctx.refreshCounts && ctx.refreshCounts(); } },
    },
    rowClick: (x) => ctx.nav(`/admin/users?search=${encodeURIComponent(x.user.email)}`),
  });

  kpis(); draw();
}
