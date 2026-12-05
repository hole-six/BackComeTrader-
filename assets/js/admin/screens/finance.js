/* Finance: withdrawals queue + audit (ADM-30..36), wallet reviews (ADM-40), transactions (ADM-37/38), crypto rebate
 * batches (ADM-25), Exness Turbo (ADM-26), affiliate import / data (ADM-27/28). OWNER: admin-ui. */
import { $, $$, esc, L, fmt, cents, adminHref, ls, rel, date, dateTime, shortAddr, userName, initial, countryName, flag, download } from '../core.js';
import { isSupportedVenue, cryptoOn, supportedNames } from '../venues.js';
import { api, listOf, errText } from '../api.js';
import { icon, pageHeader, card, kpi, badge, tag, empty, errorBox, toast, toastErr, confirm, openDialog, formDialog, otpDialog, otpBlock, wireOtp, fieldsHtml, readFields, wireFields, DataTable, tabsHtml, chipsHtml, selectHtml, userCell, exCell, exLogo, copyBtn, bars, sparkBars, donut, ring, hbars, legend, loading } from '../ui.js';

const WD_ST = { pending: L('Chờ duyệt', 'Pending'), approved: L('Đã duyệt', 'Approved'), completed: L('Hoàn tất', 'Completed'), rejected: L('Từ chối', 'Rejected') };
const NET = { TRC20: 'TRC20', BEP20: 'BEP20', ERC20: 'ERC20', SOL: 'Solana', BINANCE_UID: 'Binance Pay' };
// UID-transfer networks tied to an exchange BackComTrader does not offer are not listed (the API marks them venue_hidden)
const netOffered = (n) => !n.venue_hidden && !(n.exchange && !isSupportedVenue(n.exchange)) && !(/^binance/i.test(n.code || '') && !isSupportedVenue('binance'));
const amt = (t) => Math.abs(cents(t, 'amount'));
const riskPill = (r) => (r ? `<span class="ad-risk ${r.level}" data-tip="${esc(r.flags.slice(0, 4).map((f) => f.text).join('<br>') || L('Không có cờ', 'No flags'))}">${r.score} ${r.level === 'high' ? L('cao', 'high') : r.level === 'medium' ? L('TB', 'med') : L('thấp', 'low')}</span>` : '<span class="ad-risk none">—</span>');

function approveWithdraw(t, extra = {}) {
  return formDialog({ title: L('Duyệt chi', 'Approve payout'), desc: `#${t.id} · <b>${fmt.money(amt(t))} USDT</b> → ${esc(NET[t.network] || t.network || '')} <span class="ad-mono">${esc(shortAddr(t.whitelist_address, 8, 6))}</span>`, size: 'sm', grid: false, tone: 'ok',
    fields: [{ name: 'onchain_transaction_id', label: L('Mã giao dịch on-chain (TxID)', 'On-chain transaction ID (TxID)'), required: true, minLen: 1, maxLen: 255, placeholder: '0x… / Binance Pay ID', requiredMsg: L('Cần nhập mã giao dịch on-chain', 'The on-chain transaction ID is required') }, { name: 'note', label: L('Ghi chú', 'Note'), type: 'textarea', rows: 2, maxLen: 1000 }],
    submitLabel: L('Duyệt chi', 'Approve payout'),
    onSubmit: (v) => api.patch(`/api/admin/transactions/${t.id}/status`, { status: 'approved', ...v, ...extra }) });
}
function rejectWithdraw(t) {
  return confirm({ title: L('Từ chối lệnh rút?', 'Reject this withdrawal?'), desc: L('Tiền được hoàn lại ví khách. Lý do sẽ hiện cho khách. Không hoàn tác được.', 'The amount is refunded to the customer wallet. The reason is shown to the customer. This cannot be undone.'), tone: 'danger', confirmLabel: L('Từ chối', 'Reject'), input: { label: L('Lý do (khách thấy)', 'Reason (shown to the customer)'), textarea: true, required: true, max: 1000, presets: [L('Ví nhận chưa qua duyệt video.', 'The receiving wallet has not passed video review.'), L('Sai mạng — vui lòng tạo lại lệnh.', 'Wrong network — please create a new request.'), L('Phát hiện nhiều tài khoản dùng chung ví.', 'Several accounts share this wallet.')] },
    run: (note) => api.patch(`/api/admin/transactions/${t.id}/status`, { status: 'rejected', note }) });
}

// ================================================================================================ /admin/requests
export async function requests(ctx) {
  const { el } = ctx;
  el.innerHTML = `${pageHeader({ title: 'Payout Requests', desc: L('Hàng chờ rút tiền, rủi ro từng lệnh và dòng tiền đã chi. Bấm một dòng để xem nhanh hồ sơ.', 'The withdrawal queue, per-request risk and money paid out. Click a row for a quick look at the file.'), actions: `<button type="button" class="ad-btn-2 is-sm" data-refresh>${icon('refresh')}${L('Làm mới', 'Refresh')}</button>` })}
  <div class="ad-stack"><div class="ad-grid ad-g4" data-kpis>${'<div class="ad-card pad">' + loading(3) + '</div>'}</div><div data-por></div>
  <div class="ad-split"><div data-table></div><aside class="ad-side-panel ad-card" data-qv><div class="ad-qv-empty">${icon('eye', 's6')}<p class="ad-b" style="margin-top:.5rem;color:var(--ad-text-2)">${L('Chọn một lệnh để xem nhanh', 'Pick a request for a quick look')}</p><p class="ad-xs" style="margin-top:.25rem">${L('Điểm rủi ro, đối soát ví, nguồn cashback và lịch sử rút của khách hiện ở đây.', 'Risk score, wallet reconciliation, cashback sources and the customer\'s withdrawal history show here.')}</p></div></aside></div></div>`;
  const risk = {}; let counts = {};
  const netR = await api.get('/api/admin/networks'); const nets = (netR.ok ? listOf(netR).rows : []).filter(netOffered);
  nets.forEach((n) => { if (n.code && !NET[n.code] && n.label) NET[n.code] = n.label; }); // live network keys (tron, bsc, *_internal_transfer) -> their names
  const table = new DataTable($('[data-table]', el), {
    id: 'requests', exportName: 'payout-requests', perPage: 15,
    tabs: { key: 'status', items: [['pending', WD_ST.pending], ['approved', WD_ST.approved], ['completed', WD_ST.completed], ['rejected', WD_ST.rejected], ['', L('Tất cả', 'All')]], value: 'pending' },
    filters: [{ key: 'network', label: L('Mạng', 'Network'), options: [['', L('Mọi mạng', 'All networks')], ...nets.map((n) => [n.code, NET[n.code] || n.code])] }],
    search: { placeholder: L('Tìm theo tên, email hoặc địa chỉ ví (trang hiện tại)…', 'Search name, e-mail or wallet address (this page)…') },
    empty: (t) => empty(t.state.q ? L('Không có lệnh nào khớp tìm kiếm trên trang này', 'No request on this page matches the search') : t.state.tab === 'pending' ? L('Không có lệnh rút nào đang chờ duyệt', 'No withdrawals awaiting approval') : L('Không có lệnh rút', 'No withdrawals'), 'banknotes'),
    fetch: async (s) => {
      const r = await api.get('/api/admin/transactions', { type: 'withdraw', status: s.tab, network: s.filters.network, page: s.page, per_page: s.perPage, sort_by: s.sort || 'created_at', sort_direction: s.dir });
      if (!r.ok) return { error: errText(r, L) };
      const l = listOf(r, 'transactions'); counts = l.raw.counts || counts;
      $$('[data-dt-tab]', el).forEach((b) => { const c = counts[b.dataset.dtTab]; let sp = b.querySelector('.cnt'); if (c !== undefined) { if (!sp) { sp = document.createElement('span'); sp.className = 'cnt'; b.appendChild(sp); } sp.textContent = c; } });
      const q = s.q.toLowerCase(); const rows = q ? l.rows.filter((t) => [t.username, t.email, t.whitelist_address, t.user && t.user.name].join(' ').toLowerCase().includes(q)) : l.rows;
      const need = rows.filter((t) => !risk[t.id]).map((t) => t.id);
      if (need.length) api.post('/api/admin/payout-audit/risk', { ids: need }).then((rr) => { if (rr.ok) { Object.assign(risk, rr.data.scores || {}); table.paintBody(); } });
      return { rows, total: q ? rows.length : l.total, lastPage: q ? 1 : l.lastPage };
    },
    columns: [
      { key: 'user', label: L('Khách', 'Customer'), nohide: true, csv: (t) => t.email, render: (t) => userCell(t.user) },
      { key: 'amount', label: L('Số tiền', 'Amount'), cls: 'c-num', sort: 'amount', csv: (t) => fmt.money(amt(t)), render: (t) => `<span class="font-display ad-b" style="color:var(--ad-text)">${fmt.money(amt(t))}</span> <span class="ad-xs ad-muted">USDT</span>` },
      { key: 'network', label: L('Mạng · ví nhận', 'Network · address'), csv: (t) => `${t.network} ${t.whitelist_address}`, render: (t) => `<span class="ad-tag">${esc(NET[t.network] || t.network)}</span><div class="ad-row nw" style="gap:.25rem;margin-top:.25rem"><span class="ad-mono ad-muted">${esc(shortAddr(t.whitelist_address))}</span>${copyBtn(t.whitelist_address)}</div>` },
      { key: 'risk', label: L('Rủi ro', 'Risk'), csv: (t) => (risk[t.id] ? risk[t.id].score : ''), render: (t) => riskPill(risk[t.id]) },
      { key: 'created_at', label: L('Thời gian', 'Time'), sort: true, csv: (t) => t.created_at, render: (t) => `<span class="ad-xs ad-nowrap" title="${dateTime(t.created_at)}">${rel(t.created_at)}</span>${t.status !== 'pending' ? `<div style="margin-top:.25rem">${badge(t.status, WD_ST[t.status])}</div>` : ''}` },
      { key: 'actions', label: '', cls: 'c-act', nohide: true, render: (t) => `<div class="ad-acts">${t.status === 'pending' ? `<button type="button" class="ad-act ok" data-act="approve" title="${L('Duyệt chi', 'Approve payout')}">${icon('check')}</button><button type="button" class="ad-act err" data-act="reject" title="${L('Từ chối', 'Reject')}">${icon('x')}</button>` : ''}<a class="ad-btn-2 is-xs" href="${adminHref('/admin/requests/' + t.id)}" data-nav>${L('Kiểm toán', 'Audit')}</a></div>` },
    ],
    rowClick: (t) => quickView(t),
    onAction: { approve: (t) => doApprove(t), reject: (t) => doReject(t) },
  });
  const doApprove = async (t) => { const v = await approveWithdraw(t); if (v) { toast(L('Payout approved successfully', 'Payout approved successfully')); reloadAll(); } };
  const doReject = async (t) => { const v = await rejectWithdraw(t); if (v) { toast(L('Request rejected successfully', 'Request rejected successfully')); reloadAll(); } };
  const quickView = async (t) => {
    const qv = $('[data-qv]', el); qv.innerHTML = `<div class="ad-card-b">${loading(6)}</div>`;
    const r = await api.get(`/api/admin/payout-audit/${t.id}`);
    if (!r.ok) { qv.innerHTML = errorBox(errText(r, L), false); return; }
    const a = r.data; const lg = a.ledger; const ageD = Math.floor((Date.now() - new Date(a.user.created_at)) / 86400e3);
    const totalCb = a.by_exchange.reduce((s, x) => s + x.cashback_cents, 0);
    const paid = a.withdrawals.filter((w) => ['approved', 'completed'].includes(w.status)).reduce((s, w) => s + w.amount_cents, 0);
    const pend = a.withdrawals.filter((w) => w.status === 'pending').reduce((s, w) => s + w.amount_cents, 0);
    qv.innerHTML = `<header class="ad-card-h bb"><div class="ad-row nw" style="gap:1rem">${ring(a.risk.score, { size: 72 })}<div><p class="ad-xs ad-muted">${L('Điểm rủi ro', 'Risk score')} ${a.risk.score}</p><p class="ad-b" style="color:var(--ad-text)">${esc(userName(a.user))}</p><p class="ad-xs ad-muted">${L(`${ageD} ngày tuổi`, `${ageD} days old`)} · ${esc(a.user.email)}</p></div></div></header>
    <div class="ad-card-b ad-stack g4"><div class="ad-row sb"><span class="ad-kpi-v">${fmt.money(amt(a.request))}<small>USDT</small></span>${badge(a.request.status, WD_ST[a.request.status])}</div>
      ${a.request.note ? `<p class="ad-xs ad-muted">${L('Ghi chú', 'Note')}: ${esc(a.request.note)}</p>` : ''}${a.request.onchain_transaction_id ? `<p class="ad-xs">On-chain: <span class="ad-mono">${esc(shortAddr(a.request.onchain_transaction_id, 10, 6))}</span></p>` : ''}
      <div>${a.risk.flags.length ? a.risk.flags.slice(0, 4).map((f) => `<div class="ad-flag-l"><span class="ad-sev ${f.level}"></span><span>${esc(f.text)}</span></div>`).join('') + (a.risk.flags.length > 4 ? `<p class="ad-xs ad-muted">+${a.risk.flags.length - 4} ${L('cờ khác', 'more flags')}</p>` : '') : `<p class="ad-sm t-ok">${L('Không có dấu hiệu bất thường theo bộ luật.', 'No anomalies under the rule set.')}</p>`}</div>
      <div class="ad-card" style="padding:.75rem 1rem;box-shadow:none"><div class="ad-stat-row"><span>${L('Ví', 'Wallet')}</span><b>${fmt.money(lg.wallet_cents)}</b></div><div class="ad-stat-row"><span>${L('Theo sổ', 'Per ledger')}</span><b>${fmt.money(lg.book_cents)}</b></div><div class="ad-stat-row"><span>${Math.abs(lg.diff_cents) <= lg.tolerance_cents ? L('Lệch', 'Difference') : lg.diff_cents > 0 ? L('Ví dư', 'Wallet over') : L('Ví thiếu', 'Wallet short')}</span><b class="${Math.abs(lg.diff_cents) <= lg.tolerance_cents ? 't-ok' : 't-err'}">${Math.abs(lg.diff_cents) <= lg.tolerance_cents ? L('khớp', 'matches') : fmt.money(lg.diff_cents, { sign: true })}</b></div></div>
      <div><p class="ad-label" style="margin-bottom:.375rem">${L('Cashback theo sàn', 'Cashback by exchange')} · ${fmt.money(totalCb)} USDT</p>${hbars(a.by_exchange.slice(0, 4).map((x) => ({ label: x.exchange, logo: null, value: x.cashback_cents, display: fmt.money(x.cashback_cents) })))}</div>
      <p class="ad-xs ad-muted">${L('Rút gần nhất', 'Recent withdrawals')} · ${L('đã chi', 'paid')} <b class="ad-num">${fmt.money(paid)}</b> · ${L('đang xét', 'in review')} <b class="ad-num">${fmt.money(pend)}</b></p>
      <div class="ad-row">${a.request.status === 'pending' ? `<button type="button" class="ad-btn-ok is-sm" data-qa="approve">${icon('check')}${L('Duyệt', 'Approve')}</button><button type="button" class="ad-btn-danger is-sm" data-qa="reject">${L('Từ chối', 'Reject')}</button>` : ''}<a class="ad-btn-2 is-sm" href="${adminHref('/admin/requests/' + t.id)}" data-nav>${L('Mở hồ sơ kiểm toán đầy đủ', 'Open the full audit file')}</a></div></div>`;
    $$('[data-qa]', qv).forEach((b) => { b.onclick = () => (b.dataset.qa === 'approve' ? doApprove(t) : doReject(t)); });
  };
  const paintTop = async () => {
    const [o, p] = await Promise.all([api.get('/api/admin/payout-audit/overview'), api.get('/api/admin/proof-of-reserve')]);
    if (!ctx.alive()) return;
    if (o.ok) {
      const d = o.data;
      $('[data-kpis]', el).innerHTML = `<div class="ad-card ad-kpi ad-spot ${d.queue.count ? 'tone-warn' : ''}"><div class="ad-kpi-h"><span class="ad-kpi-l">${L('Hàng chờ duyệt', 'Approval queue')}</span><span class="ad-kpi-ic warn">${icon('clock')}</span></div><div class="ad-kpi-v">${d.queue.count}<small>${fmt.money(d.queue.total_cents)} USDT</small></div><p class="ad-kpi-s">${d.queue.count ? L(`Lệnh cũ nhất chờ ${rel(d.queue.oldest_at).replace(' trước', '')}`, `Oldest waiting ${rel(d.queue.oldest_at).replace(' ago', '')}`) : L('Không có lệnh nào đang chờ', 'Nothing is waiting')}</p></div>
      <div class="ad-card ad-kpi ad-spot ${d.risk.high ? 'tone-err' : ''}"><div class="ad-kpi-h"><span class="ad-kpi-l">${L('Rủi ro trong hàng chờ', 'Risk in the queue')}</span><span class="ad-kpi-ic err">${icon('shieldCheck')}</span></div><div class="ad-row" style="gap:.5rem"><span class="ad-risk high">${d.risk.high} ${L('cao', 'high')}</span><span class="ad-risk medium">${d.risk.medium} ${L('TB', 'med')}</span><span class="ad-risk low">${d.risk.low} ${L('thấp', 'low')}</span></div><p class="ad-kpi-s">${L(`Chấm ${d.risk.scored} lệnh cũ nhất`, `Scored the ${d.risk.scored} oldest`)}</p><p class="ad-xs ad-dim">${L('Theo bộ luật kiểm toán', 'Per the audit rule set')}</p></div>
      <div class="ad-card ad-kpi ad-spot"><div class="ad-kpi-h"><span class="ad-kpi-l">${L('Đã chi 30 ngày', 'Paid in 30 days')}</span><span class="ad-kpi-ic ok">${icon('banknotes')}</span></div><div class="ad-kpi-v">${fmt.money(d.paid_30d.total_cents)}<small>USDT</small></div>${sparkBars(d.paid_30d.series.map((c) => c / 100), { h: 32 })}<p class="ad-kpi-s">${L('7 ngày', '7 days')}: ${fmt.money(d.paid_30d.d7_cents)} USDT · ${L('từ chối 30 ngày', 'rejected 30 days')}: ${fmt.money(d.paid_30d.rejected_cents)}</p></div>
      <div class="ad-card ad-kpi"><div class="ad-kpi-h"><span class="ad-kpi-l">${L('Hàng chờ theo mạng', 'Queue by network')}</span><span class="ad-kpi-ic info">${icon('globe')}</span></div>${d.by_network.length ? d.by_network.map((n) => `<div class="ad-stat-row"><span>${esc(NET[n.network] || n.network)} <span class="ad-muted">· ${n.count}</span></span><b>${fmt.money(n.total_cents)}</b></div>`).join('') : `<p class="ad-sm ad-muted">${L('Không có lệnh chờ.', 'Nothing waiting.')}</p>`}</div>`;
    } else $('[data-kpis]', el).innerHTML = `<div class="ad-card" style="grid-column:1/-1">${errorBox(errText(o, L), false)}</div>`;
    if (p.ok) {
      const d = p.data; const cov = d.coverage; const lvl = cov >= 1.2 ? ['đủ', 'sufficient', 'ok'] : cov >= 1 ? ['sát', 'tight', 'warn'] : ['thiếu', 'short', 'err'];
      const COLS = ['var(--ad-c1)', 'var(--ad-c3)', 'var(--ad-c4)', 'var(--ad-c5)', 'var(--ad-c6)'];
      $('[data-por]', el).innerHTML = card({ title: 'Proof of Reserve', sub: `${L('Số dư ví sàn so với ví khách', 'Exchange balances versus customer wallets')} · ${L('Cập nhật', 'Updated')} ${rel(d.updated_at)}`, cls: 'tone-gold', body: `<div class="ad-row" style="gap:2rem;align-items:center">${donut(d.exchanges.map((x, i) => ({ label: x.name, value: x.balance_cents, color: COLS[i % 5], display: fmt.money(x.balance_cents) })), { size: 132, center: `${fmt.compact(d.total_cents / 100)}<small>${L('Tổng dự trữ', 'Total reserve')}</small>` })}<div style="flex:1;min-width:16rem">${legend(d.exchanges.map((x, i) => [`${x.name} · ${fmt.money(x.balance_cents)}`, COLS[i % 5]]))}<div style="margin-top:.75rem"><div class="ad-stat-row"><span>${L('Dự trữ trên sàn', 'Reserve on exchanges')}</span><b>${fmt.money(d.total_cents)} USDT</b></div><div class="ad-stat-row"><span>${L('Tổng ví khách (đang nợ)', 'Customer wallets (owed)')}</span><b>${fmt.money(d.owed_cents)} USDT</b></div><div class="ad-stat-row"><span>${L('Tỷ lệ bao phủ', 'Coverage')}</span><b class="t-${lvl[2]}">${cov}x · ${L(lvl[0], lvl[1])}</b></div></div>${cov < 1 ? `<div class="ad-note err" style="margin-top:.75rem">${icon('alert')}<p>${L(`Dự trữ thấp hơn tổng ví khách ${fmt.money(d.owed_cents - d.total_cents)} USDT — cần nạp thêm trước khi chi lớn.`, `Reserve is ${fmt.money(d.owed_cents - d.total_cents)} USDT below customer wallets — top up before large payouts.`)}</p></div>` : ''}</div></div>` });
    }
  };
  const reloadAll = () => { table.reload(); paintTop(); ctx.refreshCounts(); };
  el.addEventListener('click', (e) => { if (e.target.closest('[data-refresh]')) reloadAll(); });
  paintTop();
}

// ================================================================================================ /admin/requests/[id]
export async function requestAudit(ctx) {
  const { el, params } = ctx;
  const draw = async () => {
    const r = await api.get(`/api/admin/payout-audit/${params.id}`, { mark: 1 });
    const crumb = { href: adminHref('/admin/requests'), label: 'Payout Requests' };
    if (!r.ok) { el.innerHTML = pageHeader({ title: L(`Kiểm Toán Yêu Cầu Rút #${params.id}`, `Withdrawal Audit #${params.id}`), crumb }) + `<div class="ad-card">${errorBox(errText(r, L))}</div>`; return; }
    const a = r.data; const t = a.request; const lg = a.ledger; const ageD = Math.floor((Date.now() - new Date(a.user.created_at)) / 86400e3);
    const pending = t.status === 'pending';
    const grp = (lv) => a.risk.flags.filter((f) => f.level === lv);
    const okDiff = Math.abs(lg.diff_cents) <= lg.tolerance_cents;
    const wds = a.withdrawals.filter((w) => ['approved', 'completed'].includes(w.status)).map((w) => w.amount_cents).sort((x, y) => x - y);
    const median = wds.length ? wds[Math.floor(wds.length / 2)] : 0;
    ctx.setTitle(L(`Kiểm Toán Yêu Cầu Rút #${t.id}`, `Withdrawal Audit #${t.id}`));
    const linkList = (arr) => (arr && arr.length ? arr.map((u) => `<a class="ad-link" href="${adminHref('/admin/users?q=' + encodeURIComponent(u.email))}" data-nav>${esc(u.email)}</a>`).join(', ') : `<span class="ad-muted">${L('không có', 'none')}</span>`);
    const explorer = t.network === 'TRC20' ? `https://tronscan.org/#/address/${t.whitelist_address}` : t.network === 'BEP20' ? `https://bscscan.com/address/${t.whitelist_address}` : t.network === 'ERC20' ? `https://etherscan.io/address/${t.whitelist_address}` : t.network === 'SOL' ? `https://solscan.io/account/${t.whitelist_address}` : '';
    el.innerHTML = `${pageHeader({ title: L(`Kiểm Toán Yêu Cầu Rút #${t.id}`, `Withdrawal Audit #${t.id}`), crumb, desc: L('Đối soát số dư, nguồn tiền cashback, hành vi rút và tài khoản liên kết. Chỉ đọc — duyệt hay từ chối là quyết định của admin.', 'Balance reconciliation, cashback sources, withdrawal behaviour and linked accounts. Read-only — approving or rejecting is the admin\'s decision.'), actions: `<button type="button" class="ad-btn-2 is-sm" data-recheck>${icon('refresh')}${L('Kiểm tra lại', 'Re-check')}</button>${pending ? `<button type="button" class="ad-btn-ok solid is-sm" data-approve>${icon('check')}${L('Duyệt chi', 'Approve payout')}</button><button type="button" class="ad-btn-danger is-sm" data-reject>${L('Từ chối', 'Reject')}</button>` : ''}` })}
    <div class="ad-stack">
      <div class="ad-grid ad-g-1-2">
        ${card({ title: L('Yêu cầu', 'Request'), body: `<dl class="ad-kv"><dt>USDT</dt><dd class="ad-kpi-v" style="font-size:1.375rem">${fmt.money(amt(t))}</dd><dt>${L('Trạng thái', 'Status')}</dt><dd>${badge(t.status, WD_ST[t.status])}</dd><dt>${L('Tạo lúc', 'Created')}</dt><dd>${dateTime(t.created_at)}</dd><dt>${L('Mạng', 'Network')}</dt><dd>${esc(NET[t.network] || t.network)}</dd><dt>${L('Ví nhận', 'Address')}</dt><dd><span class="ad-mono">${esc(t.whitelist_address)}</span> ${copyBtn(t.whitelist_address)}${explorer ? `<br><a class="ad-link ad-xs" href="${esc(explorer)}" target="_blank" rel="noopener">${L('Mở trên explorer', 'Open in explorer')} ${icon('external', 's3')}</a>` : ''}</dd><dt>${L('Ví thêm lúc', 'Address added')}</dt><dd>${dateTime((a.linked.whitelist.find((w) => w.this) || {}).created_at)}</dd><dt>On-chain</dt><dd class="ad-mono">${esc(t.onchain_transaction_id || '—')}</dd><dt>${L('Ghi chú', 'Note')}</dt><dd>${esc(t.note || '—')}</dd></dl>` })}
        ${card({ title: L('Kết luận rủi ro', 'Risk verdict'), cls: a.risk.level === 'high' ? 'tone-err' : a.risk.level === 'medium' ? 'tone-warn' : 'tone-ok', body: `<div class="ad-row" style="gap:1.5rem;align-items:flex-start">${ring(a.risk.score, { size: 112, label: a.risk.level === 'high' ? L('cao', 'high') : a.risk.level === 'medium' ? L('trung bình', 'medium') : L('thấp', 'low') })}<div style="flex:1;min-width:14rem"><p class="ad-sm ad-muted" style="margin-bottom:.5rem">${a.risk.flags.length} ${L('cờ · theo luật', 'flags · by rule')}</p>${['high', 'medium', 'low'].map((lv) => grp(lv).length ? `<p class="ad-label" style="margin-top:.5rem">${{ high: L('Cao', 'High'), medium: L('Trung bình', 'Medium'), low: L('Thấp', 'Low') }[lv]}</p>${grp(lv).map((f) => `<div class="ad-flag-l"><span class="ad-sev ${lv}"></span><span>${esc(f.text)}</span></div>`).join('')}` : '').join('') || `<p class="t-ok ad-sm">${L('Không có dấu hiệu bất thường theo bộ luật.', 'No anomalies under the rule set.')}</p>`}</div></div>` })}
      </div>
      <div class="ad-grid ad-g2">
        ${card({ title: L('Đối soát sổ giao dịch ↔ số dư ví', 'Ledger ↔ wallet reconciliation'), body: `<div class="ad-stat-row"><span>Cashback</span><b>${fmt.money(lg.cashback_cents)}</b></div><div class="ad-stat-row"><span>${L('Admin cộng (deposit)', 'Admin credits (deposit)')}</span><b>${fmt.money(lg.deposit_cents)}</b></div><div class="ad-stat-row"><span>${L('Thưởng giới thiệu', 'Referral rewards')}</span><b>${fmt.money(lg.referral_cents)}</b></div><div class="ad-stat-row"><span>${L('+ Đổi thưởng Rewards Hub (voucher USDT)', '+ Rewards Hub redemptions (USDT vouchers)')}</span><b>${fmt.money(lg.rewards_cents)}</b></div><div class="ad-stat-row"><span>${L('− Rút (chờ / đã duyệt / hoàn tất)', '− Withdrawals (pending / approved / completed)')}</span><b class="t-err">−${fmt.money(lg.withdraw_cents)}</b></div><div class="ad-stat-row" style="border-top:1px solid var(--ad-line-2)"><span class="ad-b">${L('= Số dư theo sổ', '= Balance per ledger')}</span><b>${fmt.money(lg.book_cents)}</b></div><div class="ad-stat-row"><span>${L(`Số dư ví thực tế (${lg.wallets} ví)`, `Actual wallet balance (${lg.wallets} wallet)`)}</span><b>${fmt.money(lg.wallet_cents)}</b></div><div class="ad-stat-row"><span>${L(`Chênh lệch (dung sai ${fmt.money(lg.tolerance_cents)})`, `Difference (tolerance ${fmt.money(lg.tolerance_cents)})`)}</span><b class="${okDiff ? 't-ok' : 't-err'}">${okDiff ? L('Khớp', 'Matches') : (lg.diff_cents > 0 ? L('Ví dư +', 'Wallet over +') : L('Ví thiếu ', 'Wallet short ')) + fmt.money(lg.diff_cents)}</b></div><p class="ad-xs ad-muted" style="margin-top:.75rem">${L('Ví dư nghĩa là ví nhiều hơn tổng tiền vào trừ tiền ra trong sổ — kiểm tra điều chỉnh tay hoặc import trùng.', 'Wallet over means the wallet holds more than the ledger in minus out — check manual adjustments or duplicate imports.')}</p>` })}
        ${card({ title: L('Dòng tiền theo tháng', 'Monthly cash flow'), actions: legend([[L('Tiền cộng vào', 'Credited'), 'var(--ad-in)'], [L('Rút ra', 'Withdrawn'), 'var(--ad-out)']]), body: bars(a.monthly.map((m) => ({ label: m.month.slice(5) + '/' + m.month.slice(2, 4), in: m.in_cents / 100, out: m.out_cents / 100 })), { keys: [{ key: 'in', label: L('vào', 'in'), cls: 'bar-in' }, { key: 'out', label: L('ra', 'out'), cls: 'bar-out' }], h: 210 }) })}
      </div>
      ${card({ title: L('Cashback theo sàn', 'Cashback by exchange'), body: `<div class="ad-tw"><table class="ad-table is-compact"><thead><tr><th>${L('Sàn', 'Exchange')}</th><th class="c-num">${L('Số lần', 'Count')}</th><th class="c-num">${L('Phí khách trả', 'Fees paid')}</th><th class="c-num">${L('Cashback / phí', 'Cashback / fee')}</th><th class="c-num">Volume</th></tr></thead><tbody>${a.by_exchange.map((x) => `<tr><td><span class="ad-row nw">${exLogo(x.exchange, null, 'sm')}${esc(x.exchange)}</span></td><td class="c-num">${x.count}</td><td class="c-num">${fmt.money(x.fee_cents)}</td><td class="c-num">${fmt.money(x.cashback_cents)} <span class="ad-xs ad-muted">${x.fee_cents ? Math.round((x.cashback_cents / x.fee_cents) * 100) + '%' : ''}</span></td><td class="c-num">$${fmt.compact(x.volume)}</td></tr>`).join('') || `<tr><td colspan="5">${empty()}</td></tr>`}</tbody></table></div>` })}
      <section class="ad-card"><header class="ad-card-h"><h2 class="ad-card-t">${L(`Lịch sử tiền cộng vào (${a.credits.length})`, `Credit history (${a.credits.length})`)}</h2></header><div class="ad-card-b" data-credits></div></section>
      ${card({ title: L(`Lịch sử rút (${a.withdrawals.length})`, `Withdrawal history (${a.withdrawals.length})`), sub: L(`Đã chi ${fmt.money(wds.reduce((s, x) => s + x, 0))} USDT · trung vị ${fmt.money(median)}`, `Paid ${fmt.money(wds.reduce((s, x) => s + x, 0))} USDT · median ${fmt.money(median)}`), body: `<div class="ad-tw"><table class="ad-table is-compact"><thead><tr><th>#</th><th>${L('Ngày', 'Date')}</th><th class="c-num">USDT</th><th>${L('Mạng', 'Network')}</th><th>${L('Ví', 'Address')}</th><th>${L('Trạng thái', 'Status')}</th></tr></thead><tbody>${a.withdrawals.map((w) => `<tr class="${w.id === t.id ? 'is-focus' : ''}"><td>${w.id}</td><td>${date(w.date)}</td><td class="c-num">${fmt.money(w.amount_cents)}</td><td>${esc(NET[w.network] || w.network)}</td><td class="ad-mono ad-xs">${esc(shortAddr(w.address))}</td><td>${badge(w.status, WD_ST[w.status])}</td></tr>`).join('')}</tbody></table></div>` })}
      <div class="ad-grid ad-g2">
        ${card({ title: L('Khách hàng', 'Customer'), body: `<dl class="ad-kv"><dt>${L('Tài khoản', 'Account')}</dt><dd>${esc(a.user.email)} · ${L(`${ageD} ngày`, `${ageD} days`)}</dd><dt>Email</dt><dd>${a.user.email_verified_at ? `<span class="t-ok">${L('đã xác minh', 'verified')}</span>` : `<span class="t-warn">${L('chưa xác minh', 'not verified')}</span>`}</dd><dt>2FA</dt><dd>${a.user.two_factor_enabled ? `<span class="t-ok">${L('bật', 'on')}</span>` : `<span class="t-warn">${L('tắt', 'off')}</span>`}</dd><dt>${L('Đăng nhập cuối', 'Last sign-in')}</dt><dd>${a.user.last_login_at ? dateTime(a.user.last_login_at) : '—'}</dd><dt>${L('Giới thiệu bởi', 'Referred by')}</dt><dd>${a.user.referred_by ? esc(a.user.referred_by.email) : '—'}</dd><dt>${L('Quốc gia', 'Country')}</dt><dd>${flag(a.user.country)} ${esc(countryName(a.user.country))}</dd><dt>${L('Kết nối sàn', 'Exchange links')}</dt><dd>${a.user.exchanges_count}</dd></dl>` })}
        ${card({ title: L('Ví nhận & tài khoản liên kết', 'Receiving wallets & linked accounts'), body: `<p class="ad-label" style="margin-bottom:.375rem">${L(`Ví whitelist (${a.linked.whitelist.length})`, `Whitelisted wallets (${a.linked.whitelist.length})`)}</p>${a.linked.whitelist.map((w) => `<div class="ad-stat-row"><span class="ad-mono ad-xs">${esc(NET[w.network] || w.network)} · ${esc(shortAddr(w.address, 8, 6))}</span>${w.this ? `<span class="ad-badge t-gold nodot">${L('ví này', 'this wallet')}</span>` : ''}</div>`).join('')}<dl class="ad-kv" style="margin-top:.875rem"><dt>${L('Khai báo cùng ví nhận', 'Declared the same wallet')}</dt><dd>${linkList(a.linked.same_address)}</dd><dt>${L('Đã rút về cùng ví', 'Withdrew to the same wallet')}</dt><dd>${linkList(a.linked.same_withdraw_address)}</dd><dt>${L('Cùng IP đăng nhập', 'Same sign-in IP')}</dt><dd>${linkList(a.linked.same_ip)}</dd><dt>${L('Cùng UID sàn', 'Same exchange UID')}</dt><dd>${linkList(a.linked.same_uid)}</dd></dl>` })}
      </div>
      <p class="ad-xs ad-dim">${L(`Hồ sơ dựng lúc ${dateTime(a.built_at)}. Điểm rủi ro: mỗi cờ Cao +30, Trung bình +12, Thấp +4 (tối đa 100). Cờ là gợi ý để kiểm tra, không tự chặn lệnh.`, `File built at ${dateTime(a.built_at)}. Risk score: each High flag +30, Medium +12, Low +4 (max 100). Flags are prompts to check, they never block a request on their own.`)}</p>
    </div>`;
    let all = false;
    const paintCredits = () => { const rows = all ? a.credits : a.credits.slice(0, 10); $('[data-credits]', el).innerHTML = `<div class="ad-tw"><table class="ad-table is-compact"><thead><tr><th>${L('Ngày', 'Date')}</th><th>${L('Nguồn', 'Source')}</th><th>${L('Sàn · UID', 'Exchange · UID')}</th><th>${L('Kỳ', 'Period')}</th><th class="c-num">${L('Phí', 'Fee')}</th><th class="c-num">${L('Số tiền', 'Amount')}</th></tr></thead><tbody>${rows.map((c) => `<tr><td class="ad-nowrap">${date(c.date)}</td><td>${tag(c.source)}</td><td>${c.exchange ? `${esc(c.exchange)} · <span class="ad-mono">${esc(c.uid || '')}</span>` : '—'}${c.other_user ? ` <span class="ad-xs t-warn">${L('(kết nối của user khác)', '(another user\'s link)')}</span>` : ''}</td><td>${esc(c.period || '—')}</td><td class="c-num">${c.fee_cents ? fmt.money(c.fee_cents) : '—'}</td><td class="c-num t-ok">+${fmt.money(c.amount_cents)}</td></tr>`).join('')}</tbody></table></div>${a.credits.length > 10 ? `<button type="button" class="ad-btn-ghost is-sm" style="margin-top:.5rem" data-all>${all ? L('Thu gọn', 'Collapse') : L(`Xem tất cả ${a.credits.length} khoản`, `See all ${a.credits.length} credits`)}</button>` : ''}`; const b = $('[data-all]', el); if (b) b.onclick = () => { all = !all; paintCredits(); }; };
    paintCredits();
    $('[data-recheck]', el).onclick = draw;
    const ap = $('[data-approve]', el); if (ap) ap.onclick = async () => { if (await approveWithdraw(t, { from_audit: true })) { toast(L('Payout approved successfully', 'Payout approved successfully')); draw(); ctx.refreshCounts(); } };
    const rj = $('[data-reject]', el); if (rj) rj.onclick = async () => { if (await rejectWithdraw(t)) { toast(L('Request rejected successfully', 'Request rejected successfully')); draw(); ctx.refreshCounts(); } };
  };
  await draw();
}

// ================================================================================================ /admin/wallet-reviews
const WR_ST = { pending: L('Chờ duyệt', 'Pending'), awaiting_video: L('Chờ khách quay', 'Awaiting video'), approved: L('Đã duyệt', 'Approved'), rejected: L('Từ chối', 'Rejected'), expired: L('Bỏ dở', 'Abandoned') };
const CHECKS = [L('Quay một mạch, không cắt ghép', 'One continuous take, no cuts'), L('Trang hồ sơ sàn có UID khớp một UID đã kết nối của khách', 'The exchange profile page shows a UID matching one of the customer\'s linked UIDs'), L('Trang Nạp đúng mạng, địa chỉ giống từng ký tự', 'The deposit page is on the right network and the address matches character for character'), L('Thấy rõ mã xác minh trong video', 'The verification code is clearly visible in the video')];
export async function walletReviews(ctx) {
  const { el } = ctx; let status = 'pending'; let sel = null; let rows = [];
  el.innerHTML = `${pageHeader({ title: L('Duyệt Ví On-Chain', 'On-Chain Wallet Reviews'), desc: L('Khách thêm ví on-chain phải quay video: hồ sơ sàn có UID → trang Nạp có đúng địa chỉ → mã xác minh. Chỉ rút được về ví khi đã duyệt. Video tự xoá sau hạn lưu.', 'Customers who add an on-chain wallet record a video: exchange profile with the UID → deposit page with the exact address → the verification code. Withdrawals go only to approved wallets. Videos are deleted after the retention period.') })}
  <div class="ad-stack g4"><div data-drive></div><div data-tabs></div><div class="ad-split"><div class="ad-card" data-list></div><aside class="ad-side-panel ad-card" data-detail></aside></div></div>`;
  const paintDetail = () => {
    const box = $('[data-detail]', el); const r = rows.find((x) => x.id === sel);
    if (!r) { box.innerHTML = `<div class="ad-qv-empty">${icon('video', 's6')}<p style="margin-top:.5rem">${L('Chọn một yêu cầu để xem video', 'Pick a request to watch its video')}</p></div>`; return; }
    const can = r.status === 'pending';
    box.innerHTML = `<header class="ad-card-h bb"><div><h2 class="ad-card-t">#${r.id} ${badge(r.status, WR_ST[r.status])}</h2><p class="ad-card-s">${rel(r.created_at)}</p></div></header><div class="ad-card-b ad-stack g4">
      <dl class="ad-kv"><dt>${L('Khách', 'Customer')}</dt><dd>${esc(userName(r.user))}<br><span class="ad-xs ad-muted">${esc(r.user.email)}</span></dd><dt>${L('Mạng', 'Network')}</dt><dd>${esc(r.network)}</dd><dt>${L('Địa chỉ', 'Address')}</dt><dd><span class="ad-mono">${esc(r.address)}</span> ${copyBtn(r.address)}</dd><dt>${L('Mã phải thấy trong video', 'Code that must appear')}</dt><dd><span class="ad-badge t-gold nodot ad-mono" style="font-size:.875rem">${esc(r.code)}</span></dd><dt>Video</dt><dd>${r.video ? `${r.video.seconds} ${L('giây', 's')} · ${r.video.mb} MB` : L('chưa có', 'not yet')}</dd><dt>${L('UID đã kết nối (đã duyệt)', 'Linked UIDs (approved)')}</dt><dd>${r.uids.length ? r.uids.map((u) => `${esc(u.exchange)} <span class="ad-mono">${esc(u.uid)}</span>`).join('<br>') : '—'}</dd></dl>
      ${r.shared_count ? `<div class="ad-note err">${icon('alert')}<p>${L(`Ví dùng chung với ${r.shared_count} tài khoản khác.`, `This wallet is shared with ${r.shared_count} other accounts.`)}</p></div>` : ''}
      <div class="ad-note">${icon('lock')}<p class="ad-xs">${L('Chỉ xem video tại đây. Không tải xuống, không chia sẻ. Mỗi lượt xem được ghi nhật ký.', 'Watch the video here only. Do not download or share it. Every view is logged.')}</p></div>
      <div data-video>${r.video ? `<button type="button" class="ad-btn-2" data-watch>${icon('play')}${L('Xem video (được ghi nhật ký)', 'Watch video (logged)')}</button>` : ''}</div>
      ${can ? `<fieldset style="border:0;padding:0;margin:0" class="ad-stack g2"><legend class="ad-label" style="margin-bottom:.375rem">${L('Danh sách kiểm', 'Checklist')}</legend>${CHECKS.map((c, i) => `<label class="ad-check" style="align-items:flex-start"><input type="checkbox" data-chk="${i}" ${r.watched ? '' : 'disabled'}><span class="ad-sm">${esc(c)}</span></label>`).join('')}</fieldset>
      <div class="ad-field"><label class="ad-label" for="wr-reason">${L('Lý do từ chối (khách thấy)', 'Rejection reason (shown to the customer)')}</label><input id="wr-reason" class="ad-input" data-reason placeholder="${L('Video không thấy rõ địa chỉ…', 'The address is not readable in the video…')}"></div>
      <div class="ad-row"><button type="button" class="ad-btn-danger" data-wr="reject">${L('Từ chối', 'Reject')}</button><button type="button" class="ad-btn-ok solid" data-wr="approve" disabled>${icon('check')}${L('Duyệt ví', 'Approve wallet')}</button><span class="ad-xs ad-muted">${L('Duyệt khi đã xem video và tick đủ 4 mục.', 'Approve after watching the video and ticking all 4 checks.')}</span></div>` : r.reason ? `<p class="ad-sm t-err">${esc(r.reason)}</p>` : ''}</div>`;
  };
  const load = async () => {
    const r = await api.get('/api/admin/wallet-reviews', { status });
    if (!ctx.alive()) return;
    if (!r.ok) { $('[data-list]', el).innerHTML = errorBox(errText(r, L)); return; }
    rows = r.data.reviews || listOf(r).rows; const dr = r.data.drive || {}; const counts = r.data.counts || {};
    $('[data-drive]', el).innerHTML = `<div class="ad-note ${dr.connected ? 'ok' : 'warn'}">${icon(dr.connected ? 'checkCircle' : 'alert')}<div class="ad-row sb" style="flex:1">${dr.connected ? `<span>${L('Google Drive: đã kết nối', 'Google Drive: connected')} <b>${esc(dr.email)}</b></span>` : `<span>${L('Chưa kết nối Google Drive — khách chưa gửi video được', 'Google Drive is not connected — customers cannot send videos yet')}${dr.configured ? '' : ` · <span class="ad-mono ad-xs">${L('Thiếu GDRIVE_CLIENT_ID / SECRET trong .env', 'GDRIVE_CLIENT_ID / SECRET missing in .env')}</span>`}</span>`}<button type="button" class="ad-btn-2 is-xs" data-gdrive>${dr.connected ? L('Kết nối lại', 'Reconnect') : L('Kết nối', 'Connect')}</button></div></div>`;
    $('[data-tabs]', el).innerHTML = tabsHtml(Object.entries(WR_ST).map(([k, v]) => [k, v, counts[k] || 0]), status, 'data-wst');
    $('[data-list]', el).innerHTML = rows.length ? `<ul class="ad-list" style="padding:0 1rem">${rows.map((x) => `<li style="cursor:pointer" data-pick="${x.id}" class="${x.id === sel ? 'is-sel' : ''}"><span class="ad-av md">${esc(initial(x.user))}</span><div style="flex:1;min-width:0"><p class="ad-sm ad-trunc" style="color:var(--ad-text)">${esc(userName(x.user))}</p><p class="ad-xs ad-muted ad-trunc"><span class="ad-tag">${esc(x.network)}</span> <span class="ad-mono">${esc(shortAddr(x.address, 8, 6))}</span></p>${x.shared_count ? `<p class="ad-xs t-err">${L(`ví dùng chung ${x.shared_count} TK`, `wallet shared by ${x.shared_count} accounts`)}</p>` : ''}</div><span class="ad-xs ad-dim ad-nowrap">${rel(x.created_at)}</span></li>`).join('')}</ul>` : empty(L('Không có yêu cầu nào.', 'No requests.'), 'shieldCheck');
    if (!rows.find((x) => x.id === sel)) sel = rows[0] ? rows[0].id : null;
    $$('[data-pick]', el).forEach((li) => { li.style.background = +li.dataset.pick === sel ? 'var(--ad-p-soft)' : ''; });
    paintDetail();
  };
  el.addEventListener('click', async (e) => {
    const t = e.target;
    const tb = t.closest('[data-wst]'); if (tb) { status = tb.dataset.wst; sel = null; load(); return; }
    const pk = t.closest('[data-pick]'); if (pk) { sel = +pk.dataset.pick; $$('[data-pick]', el).forEach((li) => { li.style.background = +li.dataset.pick === sel ? 'var(--ad-p-soft)' : ''; }); paintDetail(); return; }
    if (t.closest('[data-gdrive]')) { const r = await api.post('/api/admin/integrations/gdrive/connect', {}); if (!r.ok) return toastErr(r); if (r.data && r.data.url && !r.data.url.startsWith('#')) location.href = r.data.url; else toast(L('Demo: OAuth Google Drive cần backend', 'Demo: Google Drive OAuth needs the backend'), 'info'); return; }
    if (t.closest('[data-watch]')) {
      const r = await api.blob(`/api/admin/wallet-reviews/${sel}/video`);
      const row = rows.find((x) => x.id === sel); row.watched = true;
      const vb = $('[data-video]', el);
      vb.innerHTML = r.blob ? `<video controls controlsList="nodownload" style="width:100%;max-height:22rem;border-radius:.75rem" src="${URL.createObjectURL(r.blob)}"></video>` : `<div class="ad-video-ph">${icon('video', 's6')}<span class="ad-xs">${L('Video demo — đã ghi nhật ký lượt xem', 'Demo video — view logged')}</span></div>`;
      $$('[data-chk]', el).forEach((c) => { c.disabled = false; });
      return;
    }
    const wr = t.closest('[data-wr]');
    if (wr) {
      const approve = wr.dataset.wr === 'approve'; const reason = ($('[data-reason]', el) || {}).value || '';
      if (!approve && !reason.trim()) { toast(L('Nhập lý do từ chối', 'Enter a rejection reason'), 'warn'); $('[data-reason]', el).focus(); return; }
      if (!(await confirm({ title: approve ? L('Duyệt ví này?', 'Approve this wallet?') : L('Từ chối ví này?', 'Reject this wallet?'), desc: approve ? L('Khách sẽ rút được về ví này.', 'The customer will be able to withdraw to this wallet.') : esc(reason), tone: approve ? 'ok' : 'danger', confirmLabel: approve ? L('Duyệt ví', 'Approve wallet') : L('Từ chối', 'Reject') }))) return;
      const r = await api.post(`/api/admin/wallet-reviews/${sel}/decide`, { approve, reason: approve ? undefined : reason.trim() });
      if (!r.ok) return toastErr(r); toast(approve ? L('Đã duyệt ví', 'Wallet approved') : L('Đã từ chối ví', 'Wallet rejected')); load(); ctx.refreshCounts();
    }
  });
  el.addEventListener('change', (e) => { if (e.target.matches('[data-chk]')) { const all = $$('[data-chk]', el).every((c) => c.checked); const r = rows.find((x) => x.id === sel); const b = $('[data-wr="approve"]', el); if (b) b.disabled = !(all && r && r.watched); } });
  load();
}

// ================================================================================================ /admin/transactions
const TX_T = { cashback: 'Cashback', withdraw: L('Rút tiền', 'Withdrawal'), referral_reward: L('Thưởng giới thiệu', 'Referral reward'), deposit: L('Admin cộng', 'Admin credit') };
export async function transactions(ctx) {
  const { el } = ctx;
  let range = ls.get('bc.adminTxRange', '30d'); const adv = { status: '', type: '', date_from: '', date_to: '', username: '', address: '', exchange_id: '', exchange_name: '', user_label: '' };
  el.innerHTML = `${pageHeader({ title: L('Giao Dịch', 'Transactions'), desc: L('Tiền vào ví khách, tiền rút và mọi giao dịch. Bấm một sàn hoặc một khách ở phần tổng quan để lọc bảng.', 'Money into customer wallets, withdrawals and every transaction. Click an exchange or a customer in the overview to filter the table.'), actions: `<span data-range></span><button type="button" class="ad-btn-2 is-sm" data-export>${icon('download')}${L('Xuất báo cáo', 'Export report')}</button><button type="button" class="ad-btn-2 is-sm" data-refresh>${icon('refresh')}${L('Làm mới', 'Refresh')}</button>` })}
  <div class="ad-stack"><div data-ov>${'<div class="ad-card pad">' + loading(4) + '</div>'}</div><div class="ad-row" data-chips></div><div data-table></div></div>`;
  const paintRange = () => { $('[data-range]', el).innerHTML = tabsHtml([['7d', L('7 ngày', '7 days')], ['30d', L('30 ngày', '30 days')], ['90d', L('90 ngày', '90 days')], ['12m', L('12 tháng', '12 months')], ['all', L('Tất cả', 'All')]], range, 'data-rg'); };
  const paintChips = () => {
    const c = []; if (adv.exchange_id) c.push(['exchange_id', L('Sàn: ', 'Exchange: ') + adv.exchange_name]); if (adv.username) c.push(['username', L('Khách: ', 'Customer: ') + adv.username]); if (adv.address) c.push(['address', L('Ví: ', 'Wallet: ') + shortAddr(adv.address)]); if (adv.date_from) c.push(['date_from', L('Từ ', 'From ') + adv.date_from]); if (adv.date_to) c.push(['date_to', L('Đến ', 'To ') + adv.date_to]);
    $('[data-chips]', el).innerHTML = c.length ? c.map(([k, l]) => `<span class="ad-chip is-on">${esc(l)}<button type="button" class="x" data-unchip="${k}" aria-label="${L('Bỏ', 'Remove')}">${icon('x', 's3')}</button></span>`).join('') + `<button type="button" class="ad-btn-ghost is-xs" data-unchip="*">${L('Bỏ hết', 'Clear all')}</button>` : '';
  };
  const paintOv = async () => {
    const r = await api.get('/api/admin/transactions/overview', { range }); if (!ctx.alive()) return;
    if (!r.ok) { $('[data-ov]', el).innerHTML = `<div class="ad-card">${errorBox(errText(r, L), false)}</div>`; return; }
    const d = r.data; const T = d.totals;
    $('[data-ov]', el).innerHTML = `<div class="ad-stack"><div class="ad-grid ad-g4 keep2">${kpi({ label: 'Cashback', value: `${fmt.money(T.cashback_cents)}<small>USDT</small>`, sub: `${T.counts.cashback} ${L('khoản', 'credits')}`, ic: 'coins' })}${kpi({ label: L('Rút tiền', 'Withdrawals'), value: `${fmt.money(T.withdraw_cents)}<small>USDT</small>`, sub: `${T.counts.withdraw} ${L('lệnh', 'requests')}`, ic: 'banknotes', tn: 'err' })}${kpi({ label: L('Thưởng giới thiệu', 'Referral rewards'), value: `${fmt.money(T.referral_reward_cents)}<small>USDT</small>`, sub: `${T.counts.referral_reward} ${L('khoản', 'credits')}`, ic: 'share', tn: 'info' })}${kpi({ label: L('Admin cộng', 'Admin credits'), value: `${fmt.money(T.deposit_cents)}<small>USDT</small>`, sub: `${T.counts.deposit} ${L('khoản', 'adjustments')}`, ic: 'wallet', tn: 'warn' })}</div>
    <div class="ad-grid ad-g3">${card({ title: L('Tiền vào / ra theo ngày', 'Money in / out by day'), attrs: 'style="grid-column:span 1"', cls: '', actions: legend([[L('vào', 'in'), 'var(--ad-in)'], [L('ra', 'out'), 'var(--ad-out)']]), body: bars(d.series.map((x) => ({ label: x.date.slice(8) + '/' + x.date.slice(5, 7), in: x.in_cents / 100, out: x.out_cents / 100 })), { keys: [{ key: 'in', label: L('vào', 'in'), cls: 'bar-in' }, { key: 'out', label: L('ra', 'out'), cls: 'bar-out' }], h: 170 }) })}
    ${card({ title: L('Sàn nhiều cashback nhất', 'Top exchanges by cashback'), body: d.top_exchanges.map((x) => `<button type="button" class="ad-step" style="width:100%" data-fex="${x.id}" data-fexn="${esc(x.name)}"><span class="ad-row nw ad-sm">${exLogo(x.name, null, 'sm')}${esc(x.name)}</span><span class="ad-num ad-sm">${fmt.money(x.cashback_cents)}</span></button>`).join('') || empty() })}
    ${card({ title: L('Khách nhận nhiều nhất', 'Top customers'), body: d.top_users.map((u) => `<button type="button" class="ad-step" style="width:100%" data-fus="${esc(u.email)}"><span class="ad-sm ad-trunc">${esc(u.name)}</span><span class="ad-num ad-sm">${fmt.money(u.amount_cents)}</span></button>`).join('') || empty() })}</div></div>`;
  };
  const table = new DataTable($('[data-table]', el), {
    id: 'transactions', exportName: 'transactions', selectable: true, canSelect: (t) => t.status === 'pending', sort: { key: 'created_at', dir: 'desc' },
    tabs: { key: 'type', items: [['', L('Tất cả', 'All')], ['cashback', 'Cashback'], ['withdraw', L('Rút tiền', 'Withdrawals')], ['referral_reward', L('Thưởng giới thiệu', 'Referral rewards')], ['deposit', L('Admin cộng', 'Admin credits')]], value: '', style: 'chips' },
    filters: [{ key: 'status', label: L('Trạng thái', 'Status'), options: [['', L('Mọi trạng thái', 'All statuses')], ['pending', L('Chờ', 'Pending')], ['approved', L('Đã duyệt', 'Approved')], ['completed', L('Hoàn tất', 'Completed')], ['rejected', L('Từ chối', 'Rejected')]] }],
    toolbarRight: `<button type="button" class="ad-btn-2 is-sm" data-adv>${icon('filter')}${L('Lọc nâng cao', 'Advanced filters')}</button>`,
    bulkLabel: (n) => L(`Đã chọn <b>${n}</b> giao dịch`, `<b>${n}</b> transactions selected`),
    bulk: [
      { label: L('Duyệt tất cả', 'Approve all'), icon: 'check', tone: 'ok', run: (ids, rows) => bulkSet(rows, 'approved') },
      { label: L('Từ chối tất cả', 'Reject all'), icon: 'x', tone: 'danger', run: (ids, rows) => bulkSet(rows, 'rejected') },
    ],
    fetch: async (s) => { const r = await api.get('/api/admin/transactions', { page: s.page, per_page: s.perPage, type: s.tab || adv.type, status: s.filters.status || adv.status, sort_by: s.sort === 'amount' ? 'amount' : s.sort, sort_order: s.dir, sort_direction: s.dir, date_from: adv.date_from, date_to: adv.date_to, username: adv.username, address: adv.address, exchange_id: adv.exchange_id }); if (!r.ok) return { error: errText(r, L) }; const l = listOf(r, 'transactions'); return { rows: l.rows, total: l.total, lastPage: l.lastPage }; },
    columns: [
      { key: 'created_at', label: L('Thời gian', 'Time'), sort: true, render: (t) => `<span class="ad-xs ad-nowrap">${dateTime(t.created_at)}</span>` },
      { key: 'user', label: L('Khách', 'Customer'), csv: (t) => t.email, render: (t) => `<span class="ad-sm" style="color:var(--ad-text)">${esc(t.username || userName(t.user))}</span><br><span class="ad-xs ad-muted">${esc(t.email || '')}</span>` },
      { key: 'type', label: L('Loại', 'Type'), sort: true, csv: (t) => t.type, render: (t) => tag(TX_T[t.type] || t.type) },
      { key: 'exchange', label: L('Sàn', 'Exchange'), csv: (t) => (t.exchange ? t.exchange.name : ''), render: (t) => (t.exchange ? `<span class="ad-row nw">${exLogo(t.exchange.name, null, 'sm')}${esc(t.exchange.name)}</span>` : t.network ? `<span class="ad-xs ad-muted">${esc(NET[t.network] || t.network)}</span>` : '—') },
      { key: 'amount', label: L('Số tiền', 'Amount'), cls: 'c-num', sort: 'amount', csv: (t) => fmt.money(cents(t, 'amount')), render: (t) => { const c = cents(t, 'amount'); return `<span class="ad-num ${c < 0 ? 't-err' : 't-ok'}">${fmt.money(c, { sign: true })}</span>`; } },
      { key: 'status', label: L('Trạng thái', 'Status'), sort: true, csv: (t) => t.status, render: (t) => badge(t.status, WD_ST[t.status]) },
      { key: 'actions', label: 'Actions', cls: 'c-act', nohide: true, render: (t) => `<div class="ad-acts">${t.status === 'pending' ? `<button type="button" class="ad-act ok" data-act="approve" title="Approve">${icon('check')}</button><button type="button" class="ad-act err" data-act="reject" title="Reject">${icon('x')}</button>` : ''}<button type="button" class="ad-act" data-act="view" title="View Details">${icon('eye')}</button></div>` },
    ],
    onAction: {
      view: (t) => openDialog({ title: 'Transaction Details', size: 'lg', body: `${t.detail && /admin/.test(t.detail) ? '<span class="ad-badge t-info nodot" style="margin-bottom:.75rem">Internal Transaction</span>' : ''}<dl class="ad-kv"><dt>Transaction ID</dt><dd class="ad-mono">${t.id}</dd><dt>Type</dt><dd>${esc(TX_T[t.type] || t.type)}</dd><dt>Amount</dt><dd class="ad-num ad-b">${fmt.usdt(cents(t, 'amount'), { sign: true })}</dd><dt>Status</dt><dd>${badge(t.status, WD_ST[t.status])}</dd><dt>Exchange</dt><dd>${esc(t.exchange ? t.exchange.name : '—')}</dd><dt>Username</dt><dd>${esc(t.username || '—')}</dd><dt>Email</dt><dd>${esc(t.email || '—')}</dd><dt>Created At</dt><dd>${dateTime(t.created_at)}</dd><dt>Updated At</dt><dd>${dateTime(t.updated_at)}</dd><dt>Onchain Transaction ID</dt><dd class="ad-mono">${esc(t.onchain_transaction_id || '—')}</dd><dt>User Exchange UUID</dt><dd class="ad-mono">${esc(t.user_exchange_id || '—')}</dd><dt>Detail</dt><dd>${esc(t.detail || '—')}</dd><dt>Note</dt><dd>${esc(t.note || '—')}</dd></dl>`, footer: `<button type="button" class="ad-btn-2" data-close>Close</button>` }),
      approve: async (t) => { const v = t.type === 'withdraw' ? await approveWithdraw(t) : await confirm({ title: L('Approve this transaction?', 'Approve this transaction?'), desc: L('The user will be notified about the status change.', 'The user will be notified about the status change.'), tone: 'ok', confirmLabel: 'Approve', run: () => api.patch(`/api/admin/transactions/${t.id}/status`, { status: 'approved' }) }); if (v) { toast(L('Đã duyệt', 'Approved')); table.reload(); } },
      reject: async (t) => { const v = await confirm({ title: L('Reject this transaction?', 'Reject this transaction?'), desc: t.type === 'withdraw' ? L("Rejected withdrawals are refunded to the user's wallet. This cannot be undone.", "Rejected withdrawals are refunded to the user's wallet. This cannot be undone.") : '', tone: 'danger', confirmLabel: 'Reject', input: { label: 'Reason (optional, shown to the user)', textarea: true }, run: (note) => api.patch(`/api/admin/transactions/${t.id}/status`, { status: 'rejected', note }) }); if (v !== false) { toast(L('Đã từ chối', 'Rejected')); table.reload(); } },
    },
  });
  const bulkSet = async (rows, status) => {
    const pend = rows.filter((t) => t.status === 'pending'); const skip = rows.length - pend.length;
    const needTx = status === 'approved' && pend.some((t) => t.type === 'withdraw');
    const ok = await confirm({ title: status === 'approved' ? L(`Approve ${pend.length} transactions?`, `Approve ${pend.length} transactions?`) : L(`Reject ${pend.length} transactions?`, `Reject ${pend.length} transactions?`), desc: `${L('The user will be notified…', 'The users will be notified.')}${skip ? ` ${L(`Bỏ qua ${skip} giao dịch không ở trạng thái chờ.`, `Skipping ${skip} transactions that are not pending.`)}` : ''}${needTx ? ` ${L('Lệnh rút cần TxID nên phải duyệt từng lệnh.', 'Withdrawals need a TxID, so approve them one by one.')}` : ''}`, tone: status === 'approved' ? 'ok' : 'danger', confirmLabel: status === 'approved' ? L('Duyệt tất cả', 'Approve all') : L('Từ chối tất cả', 'Reject all') });
    if (!ok) return false;
    let done = 0, fail = 0;
    for (const t of pend) { if (needTx && t.type === 'withdraw') { fail++; continue; } const r = await api.patch(`/api/admin/transactions/${t.id}/status`, { status }); if (r.ok) done++; else fail++; }
    toast(L(`Đã xử lý ${done} giao dịch${fail ? `, ${fail} lỗi / bỏ qua` : ''}`, `Processed ${done} transactions${fail ? `, ${fail} failed / skipped` : ''}`), fail ? 'warn' : 'ok');
  };
  el.addEventListener('click', async (e) => {
    const t = e.target;
    const rg = t.closest('[data-rg]'); if (rg) { range = rg.dataset.rg; ls.set('bc.adminTxRange', range); paintRange(); paintOv(); return; }
    if (t.closest('[data-refresh]')) { paintOv(); table.reload(); return; }
    const fx = t.closest('[data-fex]'); if (fx) { adv.exchange_id = fx.dataset.fex; adv.exchange_name = fx.dataset.fexn; paintChips(); table.state.page = 1; table.reload(); return; }
    const fu = t.closest('[data-fus]'); if (fu) { adv.username = fu.dataset.fus; paintChips(); table.state.page = 1; table.reload(); return; }
    const un = t.closest('[data-unchip]'); if (un) { if (un.dataset.unchip === '*') Object.keys(adv).forEach((k) => { adv[k] = ''; }); else { adv[un.dataset.unchip] = ''; if (un.dataset.unchip === 'exchange_id') adv.exchange_name = ''; } paintChips(); table.reload(); return; }
    if (t.closest('[data-adv]')) { const v = await formDialog({ title: L('Lọc nâng cao', 'Advanced filters'), fields: [{ name: 'status', label: 'Status', type: 'select', options: [['', 'All Status'], ['pending', 'Pending'], ['approved', 'Approved'], ['completed', 'Completed'], ['rejected', 'Rejected']], value: adv.status }, { name: 'type', label: 'Type', type: 'select', options: [['', 'All Types'], ['cashback', 'Cashback'], ['withdraw', 'Withdraw'], ['deposit', 'Deposit']], value: adv.type }, { name: 'date_from', label: 'Date From', type: 'date', value: adv.date_from }, { name: 'date_to', label: 'Date To', type: 'date', value: adv.date_to, validate: (v, all) => (v && all.date_from && v < all.date_from ? L('Ngày đến phải sau ngày từ', 'Date To must be after Date From') : null) }, { name: 'username', label: 'Username', value: adv.username }, { name: 'address', label: 'Address', value: adv.address }, { name: 'per_page', label: 'Per Page', type: 'select', options: [['15', '15'], ['20', '20'], ['50', '50'], ['100', '100']], value: String(table.state.perPage) }], submitLabel: L('Áp dụng', 'Apply') }); if (v) { Object.assign(adv, { status: v.status, type: v.type, date_from: v.date_from, date_to: v.date_to, username: v.username, address: v.address }); table.state.perPage = +v.per_page; table.state.page = 1; paintChips(); table.reload(); } return; }
    if (t.closest('[data-export]')) exportMonthly();
  });
  paintRange(); paintOv();
}
function exportMonthly() {
  const now = new Date(); const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const years = [now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear()];
  const mo = months.map((m, i) => [String(i + 1), L(`Tháng ${i + 1}`, m)]); const yo = years.map((y) => [String(y), String(y)]);
  formDialog({ title: 'Export Monthly Report', desc: L('Generate Excel report with cashback, withdrawal, and bonus data', 'Generate an Excel report with cashback, withdrawal and bonus data'), size: 'sm',
    fields: [{ name: 'sm', label: 'Start Month', type: 'select', options: mo, value: String(now.getMonth() + 1) }, { name: 'sy', label: L('Năm', 'Year'), type: 'select', options: yo, value: String(now.getFullYear()) }, { name: 'em', label: 'End Month', type: 'select', options: mo, value: String(now.getMonth() + 1) }, { name: 'ey', label: L('Năm', 'Year'), type: 'select', options: yo, value: String(now.getFullYear()), validate: (v, a) => (+v * 12 + +a.em < +a.sy * 12 + +a.sm ? L('Tháng kết thúc phải sau tháng bắt đầu', 'End month must be after the start month') : null) }],
    submitLabel: 'Export Excel Report',
    onSubmit: async (v) => { const sd = `${v.sy}-${String(v.sm).padStart(2, '0')}-01`; const last = new Date(+v.ey, +v.em, 0).getDate(); const ed = `${v.ey}-${String(v.em).padStart(2, '0')}-${last}`; const r = await api.blob('/api/admin/transactions/export-monthly-report', { start_date: sd, end_date: ed }); if (!r.ok) return r; if (r.blob) download(`monthly-report-${sd}_${ed}.${r.demo ? 'csv' : 'xlsx'}`, r.blob); toast(L('Đã xuất báo cáo', 'Report exported')); return true; } });
}

// ================================================================================================ /admin/crypto-payouts
const CP_ST = { pending: [L('Chờ duyệt', 'Pending'), 'warn'], approved: [L('Đã cộng tiền', 'Credited'), 'success'], rejected: [L('Đã từ chối', 'Rejected'), 'danger'], recorded: [L('Đã ghi — sàn tự hoàn', 'Recorded — exchange pays'), 'info'] };
const CPR_ST = { credited: [L('Đã cộng', 'Credited'), 'success'], duplicate_period: [L('Trùng kỳ', 'Duplicate period'), 'danger'], skipped: [L('Bỏ qua', 'Skipped'), 'muted'], error: [L('Lỗi', 'Error'), 'danger'], held: [L('Giữ lại — kiểm tay', 'Held — manual check'), 'warn'], recorded: [L('Đã ghi (sàn tự hoàn)', 'Recorded (exchange pays)'), 'info'] };
export async function cryptoPayouts(ctx) {
  const { el, query } = ctx; let selId = query.get('id') ? +query.get('id') : null; let exList = [];
  el.innerHTML = `${pageHeader({ title: L('Duyệt Hoàn Phí Crypto', 'Crypto Rebate Approval'), desc: L('Thứ Hai 9h sáng (giờ VN) hệ thống tự tổng kết tuần trước cho từng sàn (sàn đóng sổ trễ: 10h). Duyệt đợt sẽ cộng phần BackComTrader trả vào ví khách; dòng đã import cùng kỳ được bỏ qua.', 'Every Monday at 9:00 (Vietnam time) the system totals last week per exchange (late-closing exchanges: 10:00). Approving a batch credits BackComTrader\'s share to customer wallets; rows already imported for the same period are skipped.'), actions: '<span data-build></span>' })}<div class="ad-stack"><div data-table></div><div data-detail></div></div>`;
  const table = new DataTable($('[data-table]', el), {
    id: 'crypto-payouts', client: true, exportName: 'crypto-batches', perPage: 10,
    fetch: async () => { const r = await api.get('/api/admin/crypto-payouts'); if (!r.ok) return { error: errText(r, L) }; exList = r.data.exchanges || []; paintBuild(); return { rows: r.data.batches || listOf(r).rows }; },
    rowCls: (b) => (b.id === selId ? 'is-focus' : ''),
    columns: [
      { key: 'period_end', label: L('Kỳ', 'Period'), sort: true, render: (b) => `<span class="ad-nowrap">${date(b.period_start)} → ${date(b.period_end)}</span>` },
      { key: 'exchange', label: L('Sàn', 'Exchange'), sort: true, render: (b) => `<span class="ad-row nw">${exLogo(b.exchange, null, 'sm')}${esc(b.exchange)}</span>` },
      { key: 'status', label: L('Trạng thái', 'Status'), sort: true, render: (b) => badge(b.status, (CP_ST[b.status] || [b.status])[0], (CP_ST[b.status] || [])[1]) },
      { key: 'users', label: L('Khách', 'Users'), cls: 'c-num' },
      { key: 'volume', label: 'Volume', cls: 'c-num', sort: true, render: (b) => '$' + fmt.compact(b.volume) },
      { key: 'commission_cents', label: L('Hoa hồng sàn', 'Exchange commission'), cls: 'c-num', render: (b) => fmt.money(b.commission_cents) },
      { key: 'backcom_cents', label: L('BackComTrader trả', 'BackComTrader pays'), cls: 'c-num', render: (b) => `<b class="ad-pt">${fmt.money(b.backcom_cents)}</b>` },
      { key: 'built_at', label: L('Tổng kết lúc', 'Totalled at'), render: (b) => `<span class="ad-xs ad-nowrap">${dateTime(b.built_at)}</span>` },
    ],
    rowClick: (b) => { selId = b.id; showDetail(); },
  });
  const paintBuild = () => { const box = $('[data-build]', el); if (!box || box.dataset.done) return; box.dataset.done = '1'; box.innerHTML = `<div class="ad-row nw">${selectHtml('ex', exList.map((x) => [x, x]), exList[0], { cls: 'ad-select is-sm', attrs: 'data-build-ex style="width:auto"' })}<button type="button" class="ad-btn is-sm" data-build-go>${icon('bolt')}<span>${L('Tổng kết tuần trước', 'Total last week')} (${esc(exList[0] || '')})</span></button></div>`; };
  const showDetail = async () => {
    const box = $('[data-detail]', el); if (!selId) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="ad-card pad">${loading(5)}</div>`; table.paintBody();
    const r = await api.get(`/api/admin/crypto-payouts/${selId}`);
    if (!r.ok) { box.innerHTML = `<div class="ad-card">${errorBox(errText(r, L), false)}</div>`; return; }
    const b = r.data; const pend = b.status === 'pending';
    box.innerHTML = `<section class="ad-card"><header class="ad-card-h bb"><div><h2 class="ad-card-t">${exLogo(b.exchange, null, 'sm')} ${esc(b.exchange)} · ${date(b.period_start)} → ${date(b.period_end)} ${badge(b.status, CP_ST[b.status][0], CP_ST[b.status][1])}</h2><p class="ad-card-s">${L(`Tỷ lệ: sàn tự hoàn ${b.exchange_pct}% + BackComTrader ${b.backcom_pct}% của phí. Phí = hoa hồng × 100 / ${b.divisor}. Tổng kết ${dateTime(b.built_at)}${b.processed_at ? ' · xử lý ' + dateTime(b.processed_at) : ''}`, `Split: exchange rebates ${b.exchange_pct}% + BackComTrader ${b.backcom_pct}% of the fee. Fee = commission × 100 / ${b.divisor}. Totalled ${dateTime(b.built_at)}${b.processed_at ? ' · processed ' + dateTime(b.processed_at) : ''}`)}</p></div>
      ${pend ? `<div class="ad-row"><button type="button" class="ad-btn-2 is-sm" data-cp="rebuild">${icon('refresh')}${L('Tổng kết lại', 'Re-total')}</button><button type="button" class="ad-btn-danger is-sm" data-cp="reject">${L('Từ chối', 'Reject')}</button><button type="button" class="ad-btn-ok solid is-sm" data-cp="approve">${icon('check')}${L(`Duyệt & cộng ${fmt.money(b.backcom_cents)}`, `Approve & credit ${fmt.money(b.backcom_cents)}`)}</button></div>` : ''}</header>
      <div class="ad-card-b"><div data-rows></div></div></section>`;
    new DataTable($('[data-rows]', box), { id: 'cp-rows', client: true, exportName: `batch-${b.id}`, perPage: 20, columnChooser: false, fetch: async () => ({ rows: b.rows }), columns: [
      { key: 'user', label: L('Khách', 'Customer'), render: (x) => `${esc(userName(x.user))}<br><span class="ad-xs ad-muted">${esc(x.user && x.user.email)}</span>`, csv: (x) => x.user && x.user.email },
      { key: 'uid', label: 'UID', render: (x) => `<span class="ad-mono">${esc(x.uid)}</span>` },
      { key: 'volume', label: 'Volume', cls: 'c-num', sort: true, render: (x) => '$' + fmt.compact(x.volume) },
      { key: 'commission_cents', label: L('Hoa hồng sàn', 'Commission'), cls: 'c-num', sort: true, render: (x) => fmt.money(x.commission_cents) },
      { key: 'fee_cents', label: L('Phí', 'Fee'), cls: 'c-num', render: (x) => fmt.money(x.fee_cents) },
      { key: 'exchange_cents', label: L('Sàn tự hoàn', 'Exchange rebate'), cls: 'c-num', render: (x) => fmt.money(x.exchange_cents) },
      { key: 'backcom_cents', label: L('BackComTrader cộng ví', 'BackComTrader credits'), cls: 'c-num', sort: true, render: (x) => `<b>${fmt.money(x.backcom_cents)}</b>` },
      { key: 'status', label: L('Trạng thái', 'Status'), render: (x) => badge(x.status, (CPR_ST[x.status] || [x.status])[0], (CPR_ST[x.status] || [])[1]) },
    ] });
    $$('[data-cp]', box).forEach((btn) => { btn.onclick = async () => {
      const a = btn.dataset.cp;
      if (a === 'approve') { const okk = await otpDialog({ title: L('Duyệt và cộng tiền?', 'Approve and credit?'), summary: L(`${b.rows.filter((x) => x.status === 'credited').length} dòng · ${fmt.money(b.backcom_cents)} USDT · ${b.exchange}`, `${b.rows.filter((x) => x.status === 'credited').length} rows · ${fmt.money(b.backcom_cents)} USDT · ${b.exchange}`), requestCode: () => api.post(`/api/admin/crypto-payouts/${b.id}/approve-code`, {}), run: (code) => api.post(`/api/admin/crypto-payouts/${b.id}`, { action: 'approve', email_code: code }), confirmLabel: L(`Duyệt & cộng ${fmt.money(b.backcom_cents)}`, `Approve & credit ${fmt.money(b.backcom_cents)}`) }); if (okk) { toast(L('Đã duyệt và cộng tiền', 'Approved and credited')); table.reload(); showDetail(); ctx.refreshCounts(); } }
      else if (a === 'reject') { if (await confirm({ title: L('Từ chối đợt này?', 'Reject this batch?'), desc: L('Đợt bị khoá; kỳ này chỉ còn trả được qua import tay.', 'The batch is locked; this period can then only be paid by manual import.'), tone: 'danger', confirmLabel: L('Từ chối', 'Reject'), run: () => api.post(`/api/admin/crypto-payouts/${b.id}`, { action: 'reject' }) })) { toast(L('Đã từ chối đợt', 'Batch rejected')); table.reload(); showDetail(); } }
      else { const r2 = await api.post(`/api/admin/crypto-payouts/${b.id}`, { action: 'rebuild' }); if (!r2.ok) return toastErr(r2); toast(L('Đã tổng kết lại', 'Re-totalled')); showDetail(); }
    }; });
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  el.addEventListener('change', (e) => { if (e.target.matches('[data-build-ex]')) $('[data-build-go] span', el).textContent = `${L('Tổng kết tuần trước', 'Total last week')} (${e.target.value})`; });
  el.addEventListener('click', async (e) => { const b = e.target.closest('[data-build-go]'); if (!b) return; const ex = $('[data-build-ex]', el).value; b.disabled = true; $('span', b).textContent = L('Đang tổng kết…', 'Totalling…'); const r = await api.post('/api/admin/crypto-payouts', { exchange: ex }); b.disabled = false; $('span', b).textContent = `${L('Tổng kết tuần trước', 'Total last week')} (${ex})`; if (!r.ok) return toastErr(r); toast(L('Đã tạo đợt mới', 'New batch created')); selId = r.data.id; table.reload(); showDetail(); });
  if (selId) showDetail();
}

// ================================================================================================ /admin/exness-turbo
const ET_ST = { calculating: [L('Đang tính', 'Calculating'), 'info'], ended: [L('Hết kỳ — chờ chốt', 'Ended — awaiting lock'), 'warn'], locked: [L('Đã chốt — chờ trả', 'Locked — awaiting payment'), 'warn'], paid: [L('Đã trả', 'Paid'), 'success'] };
const ETR_ST = { provisional: [L('Tạm tính', 'Provisional'), 'muted'], awaiting: [L('Chờ trả', 'Awaiting'), 'warn'], held: [L('Giữ lại', 'Held'), 'danger'], carried: [L('Cộng dồn', 'Carried over'), 'info'], paid: [L('Đã trả', 'Paid'), 'success'] };
export async function exnessTurbo(ctx) {
  const { el } = ctx; let sel = null;
  el.innerHTML = `${pageHeader({ title: 'Exness Turbo', desc: L('Thưởng theo tháng cho lệnh Exness giữ ≤ 5 phút: ≤1:00 = 5%, ≤2:00 = 4%, ≤3:00 = 3%, ≤4:00 = 2%, ≤5:00 = 1% của hoàn phí (SR). Dưới mức trả tối thiểu thì cộng dồn sang kỳ sau. Chốt kỳ sau khi kỳ kết thúc ít nhất 1 ngày; trả vào ví cần mã root admin.', 'Monthly bonus for Exness orders held ≤ 5 minutes: ≤1:00 = 5%, ≤2:00 = 4%, ≤3:00 = 3%, ≤4:00 = 2%, ≤5:00 = 1% of the rebate (SR). Amounts below the minimum carry over. Lock a period at least 1 day after it ends; paying into wallets needs the root admin code.'), actions: `<button type="button" class="ad-btn-2 is-sm" data-rescan>${icon('refresh')}${L('Quét Lại Từ 01/11', 'Rescan from 01/11')}</button>` })}<div class="ad-stack"><div data-table></div><div data-detail></div></div>`;
  const table = new DataTable($('[data-table]', el), {
    id: 'turbo', client: true, columnChooser: false, exportName: 'exness-turbo', perPage: 12,
    fetch: async () => { const r = await api.get('/api/admin/exness-turbo'); if (!r.ok) return { error: errText(r, L) }; const rows = r.data.periods || listOf(r).rows; if (!sel && rows[0]) { sel = rows.find((p) => p.status !== 'paid') ? rows.find((p) => p.status !== 'paid').period : rows[0].period; setTimeout(show, 0); } return { rows }; },
    rowCls: (p) => (p.period === sel ? 'is-focus' : ''),
    columns: [
      { key: 'label', label: L('Kỳ', 'Period'), render: (p) => `<b>${esc(L(p.label, p.label.replace('Tháng ', 'Month ')))}</b>` },
      { key: 'status', label: L('Trạng thái', 'Status'), render: (p) => badge(p.status, ET_ST[p.status][0], ET_ST[p.status][1]) },
      { key: 'users', label: L('Khách', 'Users'), cls: 'c-num' },
      { key: 'orders_short', label: L('Lệnh ≤ 5 phút', 'Orders ≤ 5 min'), cls: 'c-num', render: (p) => fmt.num(p.orders_short) },
      { key: 'lots', label: 'Lot', cls: 'c-num', render: (p) => fmt.num(p.lots) },
      { key: 'rebate_cents', label: L('Hoàn phí', 'Rebate'), cls: 'c-num', render: (p) => fmt.money(p.rebate_cents) },
      { key: 'pay_cents', label: L('Trả khách', 'Pay customers'), cls: 'c-num', render: (p) => `<b class="ad-pt">${fmt.money(p.pay_cents)}</b>` },
      { key: 'exness_cents', label: L('Exness trả (ước)', 'Exness pays (est.)'), cls: 'c-num', render: (p) => fmt.money(p.exness_cents) },
      { key: 'due_date', label: L('Hạn trả', 'Due'), render: (p) => date(p.due_date) },
    ],
    rowClick: (p) => { sel = p.period; table.paintBody(); show(); },
  });
  const show = async () => {
    const box = $('[data-detail]', el); box.innerHTML = `<div class="ad-card pad">${loading(5)}</div>`;
    const r = await api.get(`/api/admin/exness-turbo/${sel}`); if (!r.ok) { box.innerHTML = `<div class="ad-card">${errorBox(errText(r, L), false)}</div>`; return; }
    const p = r.data; const endedLongEnough = p.status === 'ended' || (p.status === 'calculating' && Date.now() - new Date(p.ended_at) > 86400e3 && new Date(p.ended_at) < new Date());
    const pay = p.rows.filter((x) => x.status === 'awaiting').reduce((s, x) => s + x.pay_cents, 0);
    box.innerHTML = `<section class="ad-card"><header class="ad-card-h bb"><div><h2 class="ad-card-t">${esc(L(p.label, p.label.replace('Tháng ', 'Month ')))} ${badge(p.status, ET_ST[p.status][0], ET_ST[p.status][1])}</h2><p class="ad-card-s">${p.users} ${L('khách', 'users')} · ${fmt.num(p.orders_short)} ${L('lệnh ≤ 5 phút', 'orders ≤ 5 min')} · ${L('trả', 'pay')} <b class="ad-num">${fmt.money(p.pay_cents)}</b> USDT · ${L('hạn', 'due')} ${date(p.due_date)}</p></div>
      <div class="ad-row">${p.status === 'calculating' || p.status === 'ended' ? `<button type="button" class="ad-btn-2 is-sm" data-et="lock" ${endedLongEnough ? '' : `disabled title="${L('Kỳ phải kết thúc ít nhất 1 ngày', 'The period must have ended at least 1 day ago')}"`}>${icon('lock')}${L('Chốt Kỳ', 'Lock period')}</button>` : ''}${p.status === 'locked' ? `<button type="button" class="ad-btn-2 is-sm" data-et="reopen">${icon('unlock')}${L('Mở Lại', 'Reopen')}</button><button type="button" class="ad-btn-ok solid is-sm" data-et="pay">${icon('wallet')}${L(`Trả Vào Ví ${fmt.money(pay)}`, `Pay into wallets ${fmt.money(pay)}`)}</button>` : ''}</div></header>
      <div class="ad-card-b"><div data-rows></div></div></section>`;
    new DataTable($('[data-rows]', box), { id: 'turbo-rows', client: true, perPage: 20, exportName: `turbo-${p.period}`, columnChooser: false, fetch: async () => ({ rows: p.rows }), columns: [
      { key: 'user', label: L('Khách', 'Customer'), render: (x) => `${esc(userName(x.user))}<br><span class="ad-xs ad-muted">${esc(x.user && x.user.email)}</span>${x.flags.length ? `<br><span class="ad-xs t-warn">${L('Cần Xem:', 'Review:')} ${x.flags.map((f) => (f === 'big' ? L('thưởng lớn', 'large reward') : L('lệnh siêu ngắn', 'ultra-short orders'))).join(', ')}</span>` : ''}`, csv: (x) => x.user && x.user.email },
      { key: 'orders', label: L('Lệnh', 'Orders'), cls: 'c-num', sort: true, render: (x) => `<button type="button" class="ad-link" data-act="orders">${x.orders}</button>` },
      { key: 'reward_cents', label: L('Thưởng kỳ', 'Period reward'), cls: 'c-num', sort: true, render: (x) => fmt.money(x.reward_cents) },
      { key: 'carried_cents', label: L('Cộng dồn', 'Carried'), cls: 'c-num', render: (x) => fmt.money(x.carried_cents) },
      { key: 'pay_cents', label: L('Trả', 'Pay'), cls: 'c-num', sort: true, render: (x) => `<b>${fmt.money(x.pay_cents)}</b>` },
      { key: 'status', label: L('Trạng thái', 'Status'), render: (x) => `${badge(x.status, ETR_ST[x.status][0], ETR_ST[x.status][1])}${x.hold_reason ? `<br><span class="ad-xs ad-muted">${esc(x.hold_reason)}</span>` : ''}` },
      { key: 'actions', label: '', cls: 'c-act', render: (x) => (p.status === 'locked' ? (x.status === 'held' ? `<button type="button" class="ad-btn-2 is-xs" data-act="release">${L('Thả', 'Release')}</button>` : x.status === 'awaiting' ? `<button type="button" class="ad-btn-danger is-xs" data-act="hold">${L('Giữ lại', 'Hold')}</button>` : '') : '') },
    ], onAction: {
      hold: async (x, b, t2) => { const v = await confirm({ title: L('Giữ lại khoản trả?', 'Hold this payout?'), desc: esc(userName(x.user)), tone: 'danger', confirmLabel: L('Giữ lại', 'Hold'), input: { label: L('Lý do (khách không thấy)', 'Reason (hidden from the customer)'), required: true }, run: (reason) => api.post(`/api/admin/exness-turbo/${p.period}`, { action: 'hold', payout_id: x.id, reason }) }); if (v) { toast(L('Đã giữ lại', 'Held')); show(); } },
      release: async (x) => { const r2 = await api.post(`/api/admin/exness-turbo/${p.period}`, { action: 'release', payout_id: x.id }); if (!r2.ok) return toastErr(r2); toast(L('Đã thả', 'Released')); show(); },
      orders: async (x) => { const d = openDialog({ title: L('Lệnh ≤ 5 phút', 'Orders ≤ 5 min'), desc: L(`${esc(userName(x.user))} · tối đa 1.000 lệnh mới nhất`, `${esc(userName(x.user))} · up to the latest 1,000 orders`), size: 'lg', body: loading(5) }); const r2 = await api.get(`/api/admin/exness-turbo/${p.period}`, { payout_id: x.id, orders: 1 }); const rows = r2.ok ? r2.data.orders || [] : []; d.body.innerHTML = `<div class="ad-tw"><table class="ad-table is-compact"><thead><tr><th>${L('Đóng lúc (VN)', 'Closed (VN)')}</th><th>${L('TK', 'Account')}</th><th>${L('Mã', 'Ticket')}</th><th class="c-num">${L('Giữ', 'Held')}</th><th class="c-num">${L('Bậc', 'Tier')}</th><th class="c-num">${L('Thưởng', 'Reward')}</th></tr></thead><tbody>${rows.map((o) => `<tr><td>${dateTime(o.closed_at)}</td><td class="ad-mono">${esc(o.account)}</td><td class="ad-mono">${esc(o.ticket)}</td><td class="c-num">${Math.floor(o.hold_s / 60)}:${String(o.hold_s % 60).padStart(2, '0')}</td><td class="c-num">${o.tier}</td><td class="c-num">${fmt.money(o.reward_cents)}</td></tr>`).join('')}</tbody></table></div>`; },
    } });
    $$('[data-et]', box).forEach((btn) => { btn.onclick = async () => {
      const a = btn.dataset.et;
      if (a === 'pay') { const okk = await otpDialog({ title: L('Trả thưởng vào ví?', 'Pay rewards into wallets?'), summary: L(`${p.rows.filter((x) => x.status === 'awaiting').length} dòng · ${fmt.money(pay)} USDT`, `${p.rows.filter((x) => x.status === 'awaiting').length} rows · ${fmt.money(pay)} USDT`), requestCode: () => api.post(`/api/admin/exness-turbo/${p.period}/pay-code`, {}), run: (code) => api.post(`/api/admin/exness-turbo/${p.period}`, { action: 'pay', email_code: code }), confirmLabel: L('Trả vào ví', 'Pay into wallets') }); if (okk) { toast(L('Đã trả vào ví', 'Paid into wallets')); table.reload(); show(); } return; }
      const okk = await confirm({ title: a === 'lock' ? L('Chốt kỳ?', 'Lock the period?') : L('Mở lại kỳ?', 'Reopen the period?'), desc: a === 'lock' ? L('Số liệu được chốt và tạo danh sách trả.', 'Figures are frozen and the payout list is created.') : L('Chỉ mở lại được khi chưa trả.', 'Only possible before payment.'), confirmLabel: a === 'lock' ? L('Chốt Kỳ', 'Lock period') : L('Mở Lại', 'Reopen'), run: () => api.post(`/api/admin/exness-turbo/${p.period}`, { action: a }) });
      if (okk) { toast(L('Đã cập nhật kỳ', 'Period updated')); table.reload(); show(); }
    }; });
  };
  el.addEventListener('click', async (e) => { if (!e.target.closest('[data-rescan]')) return; if (!(await confirm({ title: L('Quét lại từ 01/11?', 'Rescan from 01/11?'), desc: L('Tính lại mọi lệnh từ 01/11. Kỳ đã trả không đổi.', 'Recomputes every order since 01/11. Paid periods do not change.'), confirmLabel: L('Quét Lại', 'Rescan'), run: () => api.post('/api/admin/exness-turbo', { action: 'rescan' }) }))) return; toast(L('Đã xếp lịch quét lại', 'Rescan scheduled')); });
}

// ================================================================================================ /admin/affiliate-import
export async function affiliateImport(ctx) {
  const { el } = ctx;
  const exs = await exOptions();
  const fields = [{ name: 'file', label: L('File dữ liệu', 'Data file'), type: 'file', accept: '.xlsx,.xls,.csv', hint: '.xlsx, .xls, .csv up to 10MB', span: 2, required: true, validate: (f) => (f && f.size > 10 * 1048576 ? L('File tối đa 10MB', 'Max file size is 10MB') : f && !/\.(xlsx|xls|csv)$/i.test(f.name) ? L('Chỉ nhận .xlsx, .xls, .csv', 'Only .xlsx, .xls, .csv') : null) }, { name: 'exchange_id', label: 'Exchange', type: 'select', required: true, options: [['', L('Chọn sàn', 'Select an exchange')], ...exs.map((x) => [x.id, x.name])] }, { name: '_q', type: 'html', html: `<div class="ad-field"><span class="ad-label">Quick Select</span><div class="ad-row"><button type="button" class="ad-chip" data-qs="week">Last Week</button><button type="button" class="ad-chip" data-qs="month">Last Month</button></div></div>` }, { name: 'import_time_from', label: 'Import Time From', type: 'date', required: true }, { name: 'import_time_to', label: 'Import Time To', type: 'date', required: true, validate: (v, a) => (v && a.import_time_from && a.import_time_from >= v ? L('"From" phải trước "To"', '"From" must be before "To"') : null) }];
  el.innerHTML = `${pageHeader({ title: 'Affiliate Import', desc: L(`Nhập file báo cáo hoa hồng (Excel/CSV) của ${supportedNames().join(', ')} để cộng hoàn phí vào ví khách.`, `Import commission reports (Excel/CSV) from ${supportedNames().join(', ')} to credit customer rebates.`) })}<div class="ad-stack"><div data-partner></div><section class="ad-fsec"><h3>${L('1. Chọn file & kỳ', '1. File & period')}</h3><form class="ad-fgrid" novalidate data-form>${fieldsHtml(fields)}</form><div class="ad-factions" style="padding:0 1.25rem 1.25rem"><button type="button" class="ad-btn" data-preview>${icon('eye')}Preview Data</button></div></section><div data-preview-box></div><div data-result></div></div>`;
  const form = $('[data-form]', el); wireFields(form);
  partnerPanel($('[data-partner]', el), exs); // XM / Vantage report mailbox + postbacks (server/routes/partner-reports.mjs)
  let preview = null; let formVals = null;
  el.addEventListener('click', async (e) => {
    const qs = e.target.closest('[data-qs]');
    if (qs) { const now = new Date(); let from, to; if (qs.dataset.qs === 'week') { const dow = (now.getDay() + 6) % 7; to = new Date(now - (dow + 1) * 864e5); from = new Date(to - 6 * 864e5); } else { from = new Date(now.getFullYear(), now.getMonth() - 1, 1); to = new Date(now.getFullYear(), now.getMonth(), 0); } const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); $('[name=import_time_from]', form).value = iso(from); $('[name=import_time_to]', form).value = iso(to); return; }
    if (e.target.closest('[data-preview]')) {
      const { values, ok } = readFields(form, fields); if (!ok) return; formVals = values;
      const b = e.target.closest('[data-preview]'); b.disabled = true;
      const fd = new FormData(); fd.append('file', values.file); fd.append('exchange_id', values.exchange_id); fd.append('import_time_from', values.import_time_from); fd.append('import_time_to', values.import_time_to);
      const r = await api.post('/api/admin/affiliate/preview-excel', { exchange_id: values.exchange_id, import_time_from: values.import_time_from, import_time_to: values.import_time_to, file: values.file.name }, { form: fd });
      b.disabled = false;
      if (!r.ok) return toastErr(r);
      preview = r.data; paintPreview(); $('[data-result]', el).innerHTML = '';
    }
    const tab = e.target.closest('[data-pt]'); if (tab) { $$('[data-pt]', el).forEach((x) => x.setAttribute('aria-selected', String(x === tab))); paintRows(tab.dataset.pt); }
    if (e.target.closest('[data-import]')) doImport();
  });
  const ST = { will_update: ['Will Update', 'success'], duplicate_period: ['Duplicate time period', 'danger'], not_found: ['UID not found', 'danger'], no_cashback: ['No cashback', 'muted'] };
  const paintPreview = () => {
    const s = preview.summary; const withCb = preview.rows.filter((x) => x.cashback_cents > 0);
    $('[data-preview-box]', el).innerHTML = `<section class="ad-card"><header class="ad-card-h bb"><div><h2 class="ad-card-t">${L('2. Xem trước', '2. Preview')}</h2><p class="ad-card-s">${esc((exs.find((x) => String(x.id) === String(formVals.exchange_id)) || {}).name || '')} · ${formVals.import_time_from} → ${formVals.import_time_to}</p></div><button type="button" class="ad-btn-ok solid is-sm" data-import ${s.will_update ? '' : 'disabled'}>${icon('upload')}Import Data (${s.will_update} rows)</button></header>
    <div class="ad-card-b ad-stack g4"><div class="ad-grid ad-g3">${[['Total Rows', s.total], ['Valid Rows', s.valid], ['Will Update', s.will_update], ['Issues', s.issues], ['Total Volume', '$' + fmt.compact(s.volume)], ['Total Cashback', fmt.usdt(s.cashback_cents)]].map(([l, v], i) => `<div class="ad-card ad-kpi ${i === 3 && v ? 'tone-warn' : ''}" style="box-shadow:none"><span class="ad-kpi-l">${l}</span><span class="ad-kpi-v" style="font-size:1.25rem">${v}</span></div>`).join('')}</div>
    ${tabsHtml([['cb', `With cashback (${withCb.length})`], ['all', `All rows (${preview.rows.length})`]], 'cb', 'data-pt')}<div data-prow></div></div></section>`;
    paintRows('cb');
  };
  const paintRows = (k) => {
    const rows = k === 'cb' ? preview.rows.filter((x) => x.cashback_cents > 0) : preview.rows;
    new DataTable($('[data-prow]', el), { id: 'aff-prev', client: true, perPage: 15, columnChooser: false, exportName: 'affiliate-preview', fetch: async () => ({ rows }), columns: [
      { key: 'row', label: 'Row', cls: 'c-num' }, { key: 'uid', label: 'UID', render: (x) => `<span class="ad-mono">${esc(x.uid)}</span>` }, { key: 'fee_profit', label: 'Fee Profit', cls: 'c-num' }, { key: 'volume', label: 'Trading Volume', cls: 'c-num', render: (x) => fmt.compact(x.volume) },
      { key: 'status', label: 'Status', render: (x) => badge(x.status, ST[x.status][0], ST[x.status][1]) },
      { key: 'details', label: 'Details', render: (x) => (x.user ? `<span class="ad-xs">User: ${esc(userName(x.user))} · Fee Change: ${esc(x.fee_change)} · Wallet Amount: ${fmt.money(x.wallet_amount_cents)} · Cashback: ${fmt.money(x.cashback_cents)}</span>` : '') + (x.duplicate ? `<br><span class="ad-xs t-err">Duplicate time period · Current Total ${esc(x.duplicate.current_total)} / New Total ${esc(x.duplicate.new_total)} · Found in ${esc(x.duplicate.found_in)}</span>` : '') },
    ] });
  };
  const doImport = async () => {
    const s = preview.summary; const exName = (exs.find((x) => String(x.id) === String(formVals.exchange_id)) || {}).name || '';
    const res = await otpDialog({ title: L('Xác nhận import và cộng tiền', 'Confirm import and credit'), extra: `<p class="ad-sm" style="margin-bottom:1rem">${L(`Import ${s.will_update} dòng dữ liệu affiliate của ${esc(exName)}, cộng khoảng ${fmt.money(s.cashback_cents)} USDT vào ví khách. Không hoàn tác được.`, `Import ${s.will_update} affiliate rows for ${esc(exName)}, crediting about ${fmt.money(s.cashback_cents)} USDT to customer wallets. This cannot be undone.`)}</p>`, summary: `${s.will_update} ${L('dòng', 'rows')} · ${fmt.money(s.cashback_cents)} USDT`, requestCode: () => api.post('/api/admin/affiliate/import-code', preview.bound ? { bound: preview.bound } : { exchange_id: formVals.exchange_id, rows: s.will_update, amount: (s.cashback_cents / 100).toFixed(2) }), // live server binds the code to the preview's {exchange, period, file SHA-256, rows, amount}
      run: (code) => { const fd = new FormData(); fd.append('file', formVals.file); fd.append('exchange_id', formVals.exchange_id); fd.append('import_time_from', formVals.import_time_from); fd.append('import_time_to', formVals.import_time_to); fd.append('email_code', code); return api.post('/api/admin/affiliate/import-excel', { exchange_id: formVals.exchange_id, email_code: code }, { form: fd }); }, confirmLabel: L('Import & cộng tiền', 'Import & credit') });
    if (!res || !res.data) return;
    const d = res.data;
    $('[data-result]', el).innerHTML = `<section class="ad-card tone-ok"><header class="ad-card-h bb"><h2 class="ad-card-t">${icon('checkCircle')} ${L('3. Kết quả import', '3. Import result')}</h2></header><div class="ad-card-b ad-stack g4"><div class="ad-grid ad-g3">${[['Imported', d.imported], ['Duplicate Period', d.duplicate], ['Skipped', d.skipped], ['Failed', d.failed], ['Wallet Credited', fmt.usdt(d.wallet_credited_cents)], ['Users Credited', d.users_credited]].map(([l, v]) => `<div class="ad-card ad-kpi" style="box-shadow:none"><span class="ad-kpi-l">${l}</span><span class="ad-kpi-v" style="font-size:1.25rem">${v}</span></div>`).join('')}</div>
    ${d.not_imported && d.not_imported.length ? `<h3 class="ad-sec-t">Not imported (${d.not_imported.length})</h3><div class="ad-tw"><table class="ad-table is-compact"><thead><tr><th>User</th><th>Wallet Added</th><th>Existing range</th><th>Found on exchange #</th></tr></thead><tbody>${d.not_imported.map((x) => `<tr><td>${esc(x.user)}</td><td class="c-num">${esc(x.wallet_added)}</td><td>${esc(x.existing)}</td><td>${esc(x.found_on)}</td></tr>`).join('')}</tbody></table></div>` : ''}<p class="ad-xs ad-muted">${L('Dòng lỗi đã được hoàn tác (rollback); dòng trùng kỳ được bỏ qua.', 'Failed rows were rolled back; duplicate-period rows were skipped.')}</p></div></section>`;
    toast(L('Import xong', 'Import finished'));
  };
}
// XM / Vantage automation (no broker API): reports that arrived in the report mailbox (dry-run preview -> e-mailed root
// code -> import, same rules as a manual import), new clients from broker postbacks without a website account, and the
// per-broker auto-approve switch (default OFF). Hidden while nothing is configured and nothing was received.
async function partnerPanel(box, exs) {
  if (!box) return;
  const [st, inbox, un] = await Promise.all([api.get('/api/admin/partner/status'), api.get('/api/admin/partner/inbox'), api.get('/api/admin/partner/postbacks', { status: 'unmatched', limit: 100 })]);
  if (!st.ok || !st.data || !st.data.inbox) return;
  const items = inbox.ok && Array.isArray(inbox.data) ? inbox.data : [];
  const unmatched = un.ok && Array.isArray(un.data) ? un.data : [];
  const s = st.data; const pb = s.postbacks || {};
  if (!s.inbox.configured && !items.length && !Object.values(pb).some((x) => x.configured) && !unmatched.length) return;
  const IST = { preview: [L('Chờ xác nhận', 'Awaiting confirmation'), 'warning'], needs_period: [L('Thiếu kỳ', 'Period missing'), 'warning'], needs_broker: [L('Thiếu sàn', 'Broker missing'), 'warning'], imported: [L('Đã nhập', 'Imported'), 'success'], dismissed: [L('Đã bỏ qua', 'Dismissed'), 'muted'], rejected: [L('Người gửi không hợp lệ', 'Sender refused'), 'danger'], error: [L('Lỗi', 'Error'), 'danger'] };
  const open = items.filter((i) => ['preview', 'needs_period', 'needs_broker', 'error'].includes(i.status));
  const exName = (id) => (exs.find((x) => String(x.id) === String(id)) || {}).name || '';
  box.innerHTML = `<section class="ad-card"><header class="ad-card-h bb"><div><h2 class="ad-card-t">${icon('mail')} ${L('Hộp thư báo cáo XM / Vantage', 'XM / Vantage report mailbox')}</h2><p class="ad-card-s">${s.inbox.configured ? L(`Đọc ${esc(s.inbox.mailbox || '')} mỗi 15 phút. Chế độ thử: chỉ xem, không cộng tiền cho tới khi bạn xác nhận bằng mã e-mail.`, `Reads ${esc(s.inbox.mailbox || '')} every 15 min. Dry run: nothing is credited until you confirm with the e-mailed code.`) : L('Chưa cấu hình (xm-setup.mjs / vantage-setup.mjs, docs/KEYS.md §5.6).', 'Not configured (xm-setup.mjs / vantage-setup.mjs, docs/KEYS.md §5.6).')}${s.inbox.last_error ? ` <span class="t-err">${esc(s.inbox.last_error)}</span>` : ''}</p></div>${s.inbox.configured ? `<button type="button" class="ad-btn-2 is-sm" data-inbox-poll>${icon('refresh')}${L('Đọc hộp thư ngay', 'Check now')}</button>` : ''}</header>
  <div class="ad-card-b ad-stack g4">${items.length ? `<div class="ad-tw"><table class="ad-table is-compact"><thead><tr><th>${L('Nhận lúc', 'Received')}</th><th>${L('Sàn', 'Broker')}</th><th>File</th><th>${L('Kỳ', 'Period')}</th><th class="c-num">${L('Khớp / dòng', 'Matched / rows')}</th><th class="c-num">USDT</th><th>Status</th><th></th></tr></thead><tbody>${items.slice(0, 30).map((i) => `<tr><td>${dateTime(i.received_at)}<br><span class="ad-xs ad-muted">${esc(i.sender || '')}</span></td><td>${esc(exName(i.exchange_id) || i.broker || '—')}</td><td class="ad-xs">${esc(i.filename || '')}</td><td>${esc(i.period_from || '?')} → ${esc(i.period_to || '?')}</td><td class="c-num">${i.summary ? `${i.summary.valid} / ${i.summary.rows}` : '—'}</td><td class="c-num">${i.summary ? fmt.money(i.summary.cashback_cents) : '—'}</td><td>${badge(i.status, (IST[i.status] || [i.status])[0], (IST[i.status] || [0, 'muted'])[1])}</td><td class="nw">${['preview', 'needs_period', 'needs_broker', 'error'].includes(i.status) && i.has_file ? `<button type="button" class="ad-btn-ok solid is-sm" data-inbox-open="${i.id}">${L('Xem & nhập', 'Review & import')}</button> <button type="button" class="ad-btn-2 is-sm" data-inbox-dismiss="${i.id}">${L('Bỏ qua', 'Dismiss')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : `<p class="ad-sm ad-muted">${L('Chưa có báo cáo nào tới hộp thư.', 'No report has arrived yet.')}</p>`}
  <div class="ad-row" style="gap:1rem;flex-wrap:wrap">${Object.entries(pb).map(([k, x]) => `<label class="ad-row ad-sm" style="gap:.5rem"><input type="checkbox" data-auto="${k}" ${x.auto_approve ? 'checked' : ''}> ${L(`Tự duyệt tài khoản ${k === 'xm' ? 'XM' : 'Vantage'} nhận diện qua postback`, `Auto-approve ${k === 'xm' ? 'XM' : 'Vantage'} accounts recognised by postback`)} <span class="ad-xs ad-muted">(${x.configured ? L('postback đã bật', 'postback on') : L('postback chưa cấu hình', 'postback not configured')})</span></label>`).join('')}</div>
  ${unmatched.length ? `<h3 class="ad-sec-t">${L(`Khách mới của sàn chưa có tài khoản BackComTrader (${unmatched.length}) — mời họ đăng ký`, `Broker clients without a BackComTrader account (${unmatched.length}) — invite them`)}</h3><div class="ad-tw"><table class="ad-table is-compact"><thead><tr><th>${L('Ngày', 'Date')}</th><th>${L('Sàn', 'Broker')}</th><th>${L('Sự kiện', 'Event')}</th><th>${L('Tài khoản', 'Account')}</th><th>E-mail</th><th>Sub-ID</th><th>${L('Quốc gia', 'Country')}</th></tr></thead><tbody>${unmatched.map((p) => `<tr><td>${dateTime(p.received_at)}</td><td>${p.broker === 'xm' ? 'XM' : 'Vantage'}</td><td>${esc(p.event)}</td><td class="ad-mono">${esc(p.account || '—')}</td><td>${esc(p.email || '—')}</td><td class="ad-mono">${esc(p.subid || '—')}</td><td>${esc(p.country || '')}</td></tr>`).join('')}</tbody></table></div>` : ''}</div></section>`;
  box.onclick = async (e) => {
    const poll = e.target.closest('[data-inbox-poll]');
    if (poll) { poll.disabled = true; const r = await api.post('/api/admin/partner/inbox/poll', {}); poll.disabled = false; if (!r.ok) return toastErr(r); toast(L(`Đã đọc ${r.data.mails || 0} thư, ${r.data.new_items || 0} báo cáo mới`, `Read ${r.data.mails || 0} mails, ${r.data.new_items || 0} new reports`)); return partnerPanel(box, exs); }
    const dis = e.target.closest('[data-inbox-dismiss]');
    if (dis) { if (await confirm({ title: L('Bỏ qua báo cáo này?', 'Dismiss this report?'), desc: L('File được xoá khỏi hộp thư của web, không cộng tiền.', 'The stored file is removed; nothing is credited.'), confirmLabel: L('Bỏ qua', 'Dismiss'), run: () => api.post(`/api/admin/partner/inbox/${dis.dataset.inboxDismiss}/dismiss`, {}) })) partnerPanel(box, exs); return; }
    const op = e.target.closest('[data-inbox-open]');
    if (op) return reviewInbox(Number(op.dataset.inboxOpen), items.find((i) => i.id === Number(op.dataset.inboxOpen)), exs, () => partnerPanel(box, exs));
  };
  box.onchange = async (e) => {
    const cb = e.target.closest('[data-auto]'); if (!cb) return;
    const r = await api.put('/api/admin/partner/settings', { [cb.dataset.auto]: { auto_approve: cb.checked } });
    if (!r.ok) { cb.checked = !cb.checked; return toastErr(r); }
    toast(L('Đã lưu', 'Saved'));
  };
  const want = Number(new URLSearchParams(location.search).get('inbox'));
  if (want && open.some((i) => i.id === want) && !box.dataset.autoOpened) { box.dataset.autoOpened = '1'; reviewInbox(want, open.find((i) => i.id === want), exs, () => partnerPanel(box, exs)); }
}
async function reviewInbox(id, item, exs, done) {
  let o = {};
  if (!item.period_from || !item.exchange_id) {
    const v = await formDialog({ title: L('Chọn sàn và kỳ báo cáo', 'Broker and report period'), fields: [{ name: 'exchange_id', label: 'Exchange', type: 'select', required: true, options: [['', L('Chọn sàn', 'Select')], ...exs.filter((x) => x.broker_type === 'forex').map((x) => [x.id, x.name])] }, { name: 'from', label: 'From', type: 'date', required: true }, { name: 'to', label: 'To', type: 'date', required: true }], values: { exchange_id: item.exchange_id || '', from: item.period_from || '', to: item.period_to || '' }, onSubmit: async (x) => ({ ok: true, data: x }) });
    if (!v) return; o = v.data || v;
  }
  const q = { ...(o.exchange_id ? { exchange_id: o.exchange_id } : {}), ...(o.from ? { from: o.from, to: o.to } : {}) };
  const r = await api.get(`/api/admin/partner/inbox/${id}/preview`, q);
  if (!r.ok) return toastErr(r);
  const p = r.data; const t = p.totals || {};
  const rows = (p.rows || []).filter((x) => x.status !== 'zero');
  const res = await otpDialog({ title: L('Xác nhận nhập báo cáo từ hộp thư', 'Confirm the mailed report'), extra: `<p class="ad-sm" style="margin-bottom:.75rem">${esc(p.exchange.name)} · ${esc(p.period.from)} → ${esc(p.period.to)} · ${esc(item.filename || '')}</p><p class="ad-sm" style="margin-bottom:.75rem">${L(`${t.valid} tài khoản khớp khách, cộng ${fmt.money(t.cashback_cents)} USDT. ${t.issues} dòng có vấn đề (chưa có khách / trùng kỳ) sẽ bỏ qua. Không hoàn tác được.`, `${t.valid} accounts match customers, crediting ${fmt.money(t.cashback_cents)} USDT. ${t.issues} rows with issues (no customer / duplicate period) are skipped. This cannot be undone.`)}</p><div class="ad-tw" style="max-height:14rem;overflow:auto"><table class="ad-table is-compact"><thead><tr><th>UID</th><th class="c-num">${L('Hoa hồng', 'Commission')}</th><th class="c-num">${L('Hoàn', 'Rebate')}</th><th>Status</th></tr></thead><tbody>${rows.slice(0, 200).map((x) => `<tr><td class="ad-mono">${esc(x.uid)}${x.user ? ` <span class="ad-xs ad-muted">${esc(x.user.email)}</span>` : ''}</td><td class="c-num">${esc(x.fee_profit)}</td><td class="c-num">${esc(x.cashback)}</td><td>${esc(x.status)}</td></tr>`).join('')}</tbody></table></div>`, summary: `${t.valid} ${L('dòng', 'rows')} · ${fmt.money(t.cashback_cents)} USDT`,
    requestCode: () => api.post('/api/admin/affiliate/import-code', { bound: p.bound }),
    run: (code) => api.post(`/api/admin/partner/inbox/${id}/import`, { email_code: code, ...(o.exchange_id ? { exchange_id: o.exchange_id } : {}), ...(o.from ? { import_time_from: o.from, import_time_to: o.to } : {}) }),
    confirmLabel: L('Nhập & cộng tiền', 'Import & credit') });
  if (!res || !res.data) return;
  toast(L(`Đã nhập: ${res.data.imported} dòng, cộng ${res.data.wallet_credited} USDT`, `Imported ${res.data.imported} rows, credited ${res.data.wallet_credited} USDT`));
  done();
}
// venue pickers (affiliate import / data): only the offered brokers; crypto venues only while crypto is offered
const exOptions = async (type) => { const r = await api.get('/api/admin/exchanges/filter'); return r.ok ? listOf(r).rows.filter((e) => (!type || e.broker_type === type) && isSupportedVenue(e) && (e.broker_type !== 'crypto' || cryptoOn())) : []; };

// ================================================================================================ /admin/affiliate-data
export async function affiliateData(ctx) {
  const { el } = ctx; const exs = await exOptions();
  el.innerHTML = `${pageHeader({ title: 'Affiliate Data', desc: L('Số liệu affiliate theo người giới thiệu cho từng sàn.', 'Affiliate figures per inviter for each exchange.'), actions: `<button type="button" class="ad-btn-2 is-sm" data-sync>${icon('refresh')}Sync</button>` })}<div data-table></div>`;
  const table = new DataTable($('[data-table]', el), {
    id: 'aff-data', exportName: 'affiliate-data',
    filters: [{ key: 'exchange_id', label: 'Exchange', options: [['', L('Chọn sàn…', 'Select an exchange…')], ...exs.map((x) => [x.id, x.name])] }, { key: 'sort_by', label: 'Sort By', options: [['total_refs', 'Sort By: Total Refs'], ['total_volume', 'Sort By: Total Volume']], value: 'total_refs' }, { key: 'sort_order', label: 'Sort Order', options: [['desc', 'Descending'], ['asc', 'Ascending']], value: 'desc' }],
    empty: (t) => empty(t.state.filters.exchange_id ? L('No data found', 'No data found') : L('Select an exchange to view its affiliate data.', 'Select an exchange to view its affiliate data.'), 'table'),
    fetch: async (s) => { if (!s.filters.exchange_id) return { rows: [], total: 0 }; const r = await api.get('/api/admin/affiliate-data', { ...s.filters, page: s.page, per_page: s.perPage }); if (!r.ok) return { error: errText(r, L) }; const l = listOf(r, 'inviters'); return { rows: l.rows, total: l.total, lastPage: l.lastPage }; },
    columns: [
      { key: 'inviter', label: 'Inviter', render: (x) => `${esc(x.name)}<br><span class="ad-xs ad-muted">${esc(x.email)} · Code: <span class="ad-mono">${esc(x.referral_code)}</span></span>`, csv: (x) => x.email },
      { key: 'total_refs', label: 'Total Refs', cls: 'c-num' }, { key: 'total_volume', label: 'Total Volume', cls: 'c-num', render: (x) => '$' + fmt.compact(x.total_volume) },
      { key: 'total_cashback_cents', label: 'Total Cashback', cls: 'c-num', render: (x) => fmt.money(x.total_cashback_cents) }, { key: 'total_acc_fee_cents', label: 'Total Acc Fee', cls: 'c-num', render: (x) => fmt.money(x.total_acc_fee_cents) },
      { key: 'actions', label: 'Actions', cls: 'c-act', render: () => `<button type="button" class="ad-btn-2 is-xs" data-act="view">View Details</button>` },
    ],
    onAction: { view: async (x) => { const d = openDialog({ title: 'Affiliate Data Detail', size: 'lg', body: loading(5) }); const r = await api.get(`/api/admin/affiliate-data/${x.id}`); if (!r.ok) { d.body.innerHTML = errorBox(errText(r, L), false); return; } const a = r.data; d.body.innerHTML = `<div class="ad-stack g4"><div class="ad-grid ad-g2">${card({ title: 'Inviter Information', body: `<dl class="ad-kv"><dt>Name</dt><dd>${esc(a.inviter.name)}</dd><dt>Email</dt><dd>${esc(a.inviter.email)}</dd><dt>Referral Code</dt><dd class="ad-mono">${esc(x.referral_code)}</dd></dl>` })}${card({ title: 'Summary', body: `<dl class="ad-kv"><dt>Total Refs</dt><dd>${a.summary.total_refs}</dd><dt>Volume</dt><dd>$${fmt.compact(a.summary.total_volume)}</dd><dt>Cashback</dt><dd>${fmt.money(a.summary.total_cashback_cents)}</dd><dt>Acc Fee</dt><dd>${fmt.money(a.summary.total_acc_fee_cents)}</dd></dl>` })}</div><h3 class="ad-sec-t">User Exchanges</h3><div class="ad-tw"><table class="ad-table is-compact"><thead><tr><th>Exchange</th><th>UID</th><th class="c-num">Trading Volume</th><th class="c-num">Acc Fee</th><th class="c-num">Affiliate Data Count</th></tr></thead><tbody>${a.user_exchanges.map((u) => `<tr><td>${esc(u.exchange)}</td><td class="ad-mono">${esc(u.uid)}</td><td class="c-num">$${fmt.compact(u.trading_volume)}</td><td class="c-num">${fmt.money(u.acc_fee_cents)}</td><td class="c-num">${u.count}</td></tr>`).join('') || `<tr><td colspan="5">${empty()}</td></tr>`}</tbody></table></div></div>`; } },
  });
  el.addEventListener('click', async (e) => { if (!e.target.closest('[data-sync]')) return; const id = table.state.filters.exchange_id; if (!id) return toast(L('Chọn sàn trước', 'Select an exchange first'), 'warn'); const r = await api.post(`/api/admin/affiliate-data/sync/${id}`, {}); if (!r.ok) return toastErr(r); toast(L('Đã bắt đầu đồng bộ', 'Sync started')); });
}
