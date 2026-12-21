/* Customers: users (ADM-10..16), consult + FB leads (ADM-17/18), crypto + forex links (ADM-20..23), referrals (ADM-53),
 * tickets (ADM-19). OWNER: admin-ui. */
import { $, $$, esc, L, lang, uiLang, tr, fmt, cents, adminHref, countryName, flag, rel, date, dateTime, shortAddr, userName, initial, toCents } from '../core.js';
import { api, listOf, errText, request, requestId } from '../api.js';
import { navLabel } from '../routes.js';
import { isSupportedVenue, cryptoOn } from '../venues.js';
import { composeAttachments, messageFiles, supportSendError, watchSupport } from '../../app/support-composer.js';
import { icon, pageHeader, card, kpi, badge, tag, empty, errorBox, toast, toastErr, confirm, openDialog, formDialog, fieldsHtml, readFields, wireFields, showErrors, otpBlock, wireOtp, DataTable, tabsHtml, chipsHtml, selectHtml, searchHtml, userCell, exCell, exLogo, copyBtn, spark, hbars, money, loading } from '../ui.js';

// venue pickers list only the offered brokers (Supported brokers: src/config/brokers.mjs via assets/js/admin/venues.js)
const exOptions = async (type) => { const r = await api.get('/api/admin/exchanges/filter'); return r.ok ? listOf(r).rows.filter((e) => (!type || e.broker_type === type) && isSupportedVenue(e)) : []; };

// ================================================================================================ /admin/users
const SEGMENTS = [['', L('Tất cả', 'All')], ['new7', L('Mới 7 ngày', 'New in 7 days')], ['unverified', L('Chưa xác minh email', 'Email unverified')], ['no_exchange', L('Chưa kết nối sàn', 'No exchange linked')], ['has_cashback', L('Có cashback', 'Has cashback')], ['has_balance', L('Còn số dư ví', 'Has wallet balance')], ['dormant', L('Ngủ đông 30 ngày', 'Dormant 30 days')]];
const USTATUS = { suspended: L('Đã khoá', 'Suspended'), pending: L('Chờ', 'Pending'), deleted: L('Đã xoá', 'Deleted'), inactive: L('Ngưng', 'Inactive'), active: L('Đang hoạt động', 'Active') };
const SORTS = { newest: ['created_at', 'desc'], active: ['last_login_at', 'desc'], oldest: ['created_at', 'asc'], email: ['email', 'asc'] };
const BAN_PRESETS = [L('Giả Mạo BackComTrader', 'Impersonating BackComTrader'), L('Lừa Đảo Khách', 'Scamming customers'), L('Spam / Quảng Cáo', 'Spam / advertising'), L('Gian Lận Hoàn Phí', 'Rebate fraud'), L('Nick Ảo / Trùng', 'Fake / duplicate account')];
export async function users(ctx) {
  const { el, query } = ctx;
  el.innerHTML = `${pageHeader({ title: L('Khách Hàng', 'Customers'), desc: L('Tăng trưởng, mức độ hoạt động và giá trị của khách. Bấm phễu hoặc một khách để lọc bảng; bấm một dòng để xem chi tiết.', 'Growth, activity and value of customers. Click the funnel or a customer to filter the table; click a row for details.'), actions: `<button type="button" class="ad-btn-2 is-sm" data-refresh>${icon('refresh')}${L('Làm mới', 'Refresh')}</button>` })}
  <div class="ad-stack"><div data-ov class="ad-grid ad-g4">${'<div class="ad-card pad">' + loading(3) + '</div>'.repeat(1)}</div><div data-table></div></div>`;
  const table = new DataTable($('[data-table]', el), {
    id: 'users', perPage: 20, exportName: 'customers', search: { placeholder: L('Tìm theo email…', 'Search by email…'), value: query.get('q') || '' },
    tabs: { key: 'segment', items: SEGMENTS, value: query.get('segment') || '', style: 'chips' },
    filters: [
      { key: 'searchBy', label: L('Tìm theo', 'Search by'), options: [['email', L('Tìm: Email', 'Search: Email')], ['name', L('Tìm: Tên', 'Search: Name')]], value: 'email' },
      { key: 'tier', label: L('Hạng', 'Tier'), options: [['', L('Mọi hạng', 'All tiers')], ['basic', 'Basic'], ['vip', 'VIP']] },
      { key: 'status', label: L('Trạng thái', 'Status'), options: [['', L('Mọi trạng thái', 'All statuses')], ['active', L('Đang hoạt động', 'Active')], ['suspended', L('Đã khoá', 'Suspended')], ['pending', L('Chờ', 'Pending')]] },
      { key: 'sort', label: L('Sắp xếp', 'Sort'), options: [['newest', L('Mới tham gia', 'Newest')], ['active', L('Đăng nhập gần đây', 'Recently active')], ['oldest', L('Tham gia lâu nhất', 'Oldest')], ['email', L('Email A → Z', 'Email A → Z')]], value: 'newest' },
    ],
    counter: (n) => L(`<b>${fmt.num(n)}</b> khách khớp`, `<b>${fmt.num(n)}</b> customers match`),
    fetch: async (s) => {
      const [sb, sd] = SORTS[s.filters.sort] || SORTS.newest;
      const r = await api.get('/api/admin/users', { page: s.page, per_page: s.perPage, sort_by: sb, sort_direction: sd, status: s.filters.status, tier: s.filters.tier, segment: s.tab, [s.filters.searchBy === 'name' ? 'name' : 'email']: s.q });
      if (!r.ok) return { error: errText(r, L) };
      const l = listOf(r, 'users'); return { rows: l.rows, total: l.total, lastPage: l.lastPage, page: l.page };
    },
    columns: [
      { key: 'user', label: L('Khách', 'Customer'), nohide: true, csv: (u) => `${userName(u)} <${u.email}>`, render: (u) => `<div class="ad-cell-user"><span class="ad-av md">${esc(initial(u))}</span><div style="min-width:0"><div class="ad-row nw" style="gap:.375rem"><span class="n ad-trunc" style="font-weight:500;color:var(--ad-text)">${esc(userName(u))}</span>${u.tier && u.tier !== 'basic' ? `<span class="ad-vip">${esc(u.tier.toUpperCase())}</span>` : ''}${u.role === 'admin' ? '<span class="ad-tag">Admin</span>' : ''}</div><div class="ad-row nw" style="gap:.375rem"><span class="e ad-xs ad-muted ad-trunc">${esc(u.email || L('No email', 'No email'))}</span><span title="${u.email_verified_at ? L('Email đã xác minh', 'Email verified') : L('Email chưa xác minh', 'Email not verified')}" class="${u.email_verified_at ? 't-ok' : 'ad-dim'}">${icon(u.email_verified_at ? 'checkCircle' : 'mail', 's3')}</span><span title="${u.two_factor_enabled ? L('Đã bật 2FA', '2FA on') : L('Chưa bật 2FA', '2FA off')}" class="${u.two_factor_enabled ? 't-ok' : 'ad-dim'}">${icon('lock', 's3')}</span></div>${u.status !== 'active' ? `<div style="margin-top:.25rem">${badge(u.status, USTATUS[u.status])}</div>` : ''}${u.ban ? `<div class="ad-xs t-err" style="margin-top:.125rem">${L('Khoá:', 'Banned:')} ${esc(u.ban.reason || L('không ghi lý do', 'no reason given'))}</div>` : ''}</div></div>` },
      { key: 'country', label: L('Quốc gia', 'Country'), csv: (u) => u.country, render: (u) => `<span class="ad-nowrap">${flag(u.country)} ${esc(countryName(u.country))}</span>` },
      { key: 'exchanges', label: L('Sàn', 'Exchanges'), csv: (u) => `${u.approved_exchanges_count}/${u.exchanges_count}/${u.forex_connections}`, render: (u) => (cryptoOn() ? `<span class="ad-sm">${L(`<b>${u.approved_exchanges_count}</b> sàn crypto đã duyệt`, `<b>${u.approved_exchanges_count}</b> crypto approved`)}</span><br><span class="ad-xs ad-muted">${u.exchanges_count} ${L('kết nối', 'links')} · ${u.forex_connections} forex</span>` : `<span class="ad-sm"><b>${u.forex_connections}</b> ${L('tài khoản forex', 'forex accounts')}</span>`) },
      { key: 'trading_volume', label: 'Volume', cls: 'c-num', sort: true, csv: (u) => u.trading_volume, render: (u) => '$' + fmt.compact(u.trading_volume) },
      { key: 'cashback', label: 'Cashback', cls: 'c-num', csv: (u) => fmt.money(cents(u, 'total_backcom_cashback_amount')), render: (u) => `<span class="ad-num">${fmt.money(cents(u, 'total_backcom_cashback_amount'))}</span><br><span class="ad-xs ad-muted">${L('sàn tự hoàn', 'exchange')} ${fmt.money(cents(u, 'total_exchange_cashback_amount'))}</span>` },
      { key: 'activity', label: L('Hoạt động', 'Activity'), csv: (u) => u.last_login_at || '', render: (u) => `<span class="ad-sm ad-nowrap">${u.last_login_at ? L('Đăng nhập lần cuối ', 'Last sign-in ') + rel(u.last_login_at) : L('chưa từng', 'never')}</span><br><span class="ad-xs ad-muted">${L('tham gia', 'joined')} ${date(u.created_at)}</span>` },
      { key: 'contact', label: L('Liên hệ', 'Contact'), hidden: false, csv: (u) => [u.telegram_username, u.zalo, u.facebook].filter(Boolean).join(' '), render: (u) => `<div class="ad-acts">${u.telegram_username ? `<a class="ad-act" href="https://t.me/${esc(u.telegram_username)}" target="_blank" rel="noopener" title="Telegram @${esc(u.telegram_username)}">${icon('send')}</a>` : ''}${u.zalo ? `<a class="ad-act" href="https://zalo.me/${esc(u.zalo)}" target="_blank" rel="noopener" title="Zalo ${esc(u.zalo)}">${icon('chat')}</a>` : ''}${u.facebook ? `<a class="ad-act" href="${esc(u.facebook)}" target="_blank" rel="noopener" title="Facebook">${icon('globe')}</a>` : ''}${u.email ? copyBtn(u.email, '', L('Chép email', 'Copy e-mail')) : ''}</div>` },
      { key: 'actions', label: '', cls: 'c-act', nohide: true, render: (u) => `<div class="ad-acts"><button type="button" class="ad-act" data-act="viewas" title="${L('Xem như khách', 'View as customer')}">${icon('eye')}</button><button type="button" class="ad-btn-2 is-xs" data-act="detail">${L('Chi tiết', 'Details')}</button><button type="button" class="${u.ban ? 'ad-btn-ok' : 'ad-btn-danger'} is-xs" data-act="ban">${u.ban ? L('Mở khoá', 'Unban') : L('Khoá', 'Ban')}</button></div>` },
    ],
    rowClick: (u) => userDetail(u, table),
    onAction: {
      detail: (u) => userDetail(u, table),
      ban: (u) => banDialog(u, table),
      viewas: async (u) => { if (!(await confirm({ title: L('Xem như khách?', 'View as this customer?'), desc: L(`Mở tab mới ở chế độ chỉ đọc 30 phút với tài khoản ${esc(u.email)}. Mọi lượt xem được ghi nhật ký.`, `Opens a new tab with a 30-minute read-only session as ${esc(u.email)}. Every use is logged.`), confirmLabel: L('Xem như khách', 'View as customer') }))) return; const r = await api.post(`/api/admin/users/${u.id}/view-as`, {}); if (!r.ok) return toastErr(r); window.open(r.data.url || `/vi/app/dashboard?view_as=${encodeURIComponent(r.data.token)}`, '_blank', 'noopener'); },
    },
  });
  const paintOv = async () => {
    const r = await api.get('/api/admin/users/overview'); const box = $('[data-ov]', el); if (!ctx.alive()) return;
    if (!r.ok) { box.innerHTML = `<div class="ad-card" style="grid-column:1/-1">${errorBox(errText(r, L))}</div>`; return; }
    const o = r.data; const pctOf = (n) => (o.total ? Math.round((n / o.total) * 100) : 0);
    const prev = o.funnel.map((f, i) => (i ? f.count / Math.max(1, o.funnel[i - 1].count) : 1));
    box.innerHTML = `
    <div class="ad-card ad-kpi ad-spot"><div class="ad-kpi-h"><span class="ad-kpi-l">${L('Tổng khách', 'Total customers')}</span><span class="ad-kpi-ic">${icon('users')}</span></div><div class="ad-kpi-v">${fmt.num(o.total)}<small>${o.vip} VIP</small></div>${spark(o.signups_30d, { h: 34 })}<p class="ad-kpi-s">+${o.new_7d} ${L('trong 7 ngày', 'in 7 days')} · +${o.new_30d} ${L('trong 30 ngày', 'in 30 days')}</p></div>
    <div class="ad-card ad-kpi ad-spot"><div class="ad-kpi-h"><span class="ad-kpi-l">${L('Hoạt động', 'Active')}</span><span class="ad-kpi-ic ok">${icon('bolt')}</span></div><div class="ad-kpi-v">${fmt.num(o.active_7d)}<small>${pctOf(o.active_7d)}% ${L('tổng', 'of total')}</small></div><p class="ad-kpi-s">${L('đăng nhập trong 7 ngày', 'signed in within 7 days')}</p><button type="button" class="ad-link ad-xs" style="text-align:left" data-seg="dormant">${L(`${o.dormant_30d} khách không đăng nhập quá 30 ngày →`, `${o.dormant_30d} customers inactive > 30 days →`)}</button></div>
    <div class="ad-card ad-kpi"><div class="ad-kpi-h"><span class="ad-kpi-l">${L('Xác minh & bảo mật', 'Verification & security')}</span><span class="ad-kpi-ic info">${icon('shieldCheck')}</span></div>${[[L('Email đã xác minh', 'Email verified'), o.verified], [L('Bật 2FA', '2FA on'), o.twofa], [L('Liên kết Telegram', 'Telegram linked'), o.telegram]].map(([l, n]) => `<div><div class="ad-row sb ad-xs"><span class="ad-muted">${l}</span><b class="ad-num">${n} · ${pctOf(n)}%</b></div><div class="ad-meter" style="margin-top:.25rem"><i style="width:${pctOf(n)}%"></i></div></div>`).join('')}</div>
    ${card({ title: L('Phễu khách hàng', 'Customer funnel'), sub: L('% so với bước trước · bấm để lọc', '% of the previous step · click to filter'), cls: '', attrs: 'style="grid-column:span 2"', body: `<div class="ad-steps">${o.funnel.map((f, i) => `<button type="button" class="ad-step" data-funnel="${f.key}"><span class="ad-sm">${esc(L(f.label, { 'Đăng ký': 'Signed up', 'Xác minh email': 'Verified email', 'Kết nối sàn': 'Linked an exchange', 'Được duyệt': 'Approved', 'Có cashback': 'Has cashback' }[f.label] || f.label))}</span><span class="ad-num ad-sm"><b>${fmt.num(f.count)}</b> <span class="ad-muted">${i ? Math.round(prev[i] * 100) + '%' : ''}</span></span><div class="ad-meter"><i style="width:${pctOf(f.count)}%"></i></div></button>`).join('')}</div><div class="ad-row" style="margin-top:.75rem">${[['new7', L(`${o.quick.new7} khách mới`, `${o.quick.new7} new`)], ['unverified', L(`${o.quick.unverified} chưa xác minh`, `${o.quick.unverified} unverified`)], ['no_exchange', L(`${o.quick.no_exchange} chưa kết nối sàn`, `${o.quick.no_exchange} without an exchange`)], ['has_cashback', L('xem khách có cashback', 'see customers with cashback')]].map(([k, l]) => `<button type="button" class="ad-chip" data-seg="${k}">${l}</button>`).join('')}</div>` })}
    ${card({ title: L('Quốc gia', 'Countries'), body: o.countries.slice(0, 6).map((c) => `<div class="ad-stat-row"><span>${flag(c.code)} ${esc(countryName(c.code))}</span><b>${c.count}</b></div>`).join('') })}
    ${card({ title: L('Khách giá trị nhất', 'Most valuable customers'), sub: L('theo cashback BackComTrader', 'by BackComTrader cashback'), body: `<ul class="ad-list">${o.top.map((t) => `<li><span class="ad-av mute">${esc(initial(t))}</span><button type="button" class="ad-trunc" style="flex:1;text-align:left" data-who="${esc(t.email)}"><span class="ad-sm" style="color:var(--ad-text)">${esc(t.name)}</span></button><span class="ad-num ad-sm">${fmt.money(t.cashback_cents)}</span></li>`).join('')}</ul>` })}`;
  };
  el.addEventListener('click', (e) => {
    const s = e.target.closest('[data-seg]'); if (s) { table.setTab(s.dataset.seg); $('[data-table]', el).scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    const f = e.target.closest('[data-funnel]'); if (f) { const map = { all: '', verified: '', connected: '', approved: '', has_cashback: 'has_cashback' }; table.setTab(map[f.dataset.funnel] ?? ''); toast(L('Đã lọc bảng theo phễu', 'Table filtered by funnel step'), 'info', 1500); }
    const w = e.target.closest('[data-who]'); if (w) { const i = $('[data-search]', el); i.value = w.dataset.who; i.dispatchEvent(new Event('input', { bubbles: true })); }
    if (e.target.closest('[data-refresh]')) { paintOv(); table.reload(); }
  });
  paintOv();
}
const grantText = (g) => {
  if (!g) return L('Không', 'None');
  const lvl = g.partner ? L('Đối tác', 'Partner') : L('Khách hàng', 'Customer');
  const end = g.expires_at ? L(`đến ${date(new Date(Date.parse(g.expires_at) - 1).toISOString())}`, `until ${date(new Date(Date.parse(g.expires_at) - 1).toISOString())}`) : L('không thời hạn', 'no end');
  return `${badge(g.active ? 'approved' : 'expired', `${lvl} · ${end}`, g.active ? 'success' : 'neutral')}${g.note ? ` <span class="ad-xs ad-muted">${esc(g.note)}</span>` : ''}`;
};
async function userDetail(u0, table) {
  const d = openDialog({ title: L('User details', 'User details'), desc: esc(u0.email), size: 'lg', body: loading(5), footer: `<button type="button" class="ad-btn-2" data-email-ch>${icon('mail')}${L('Đổi Email', 'Change e-mail')}</button><span style="flex:1"></span><button type="button" class="ad-btn-2" data-close>${L('Cancel', 'Cancel')}</button><button type="button" class="ad-btn" data-edit>${icon('pencil')}${L('Edit User', 'Edit user')}</button>` });
  const [r, at] = await Promise.all([api.get(`/api/admin/users/${u0.id}`), api.get(`/api/admin/users/${u0.id}/attribution`)]);
  if (!r.ok) { d.body.innerHTML = errorBox(errText(r, L), false); return; }
  const u = r.data; let tab = 'services'; let editing = false;
  const F = {
    personal: [{ name: 'first_name', label: 'First Name', maxLen: 100 }, { name: 'last_name', label: 'Last Name', maxLen: 100 }, { name: 'gender', label: 'Gender', type: 'select', options: [['', '—'], ['male', 'Male'], ['female', 'Female'], ['other', 'Other']] }, { name: 'birth', label: 'Birth Date', type: 'date' }, { name: 'country', label: 'Country', maxLen: 10, hint: 'ISO code, e.g. VN' }],
    contact: [{ name: 'email', label: 'Email', readonly: true }, { name: 'phone', label: 'Phone', maxLen: 20 }, { name: 'telegram_id', label: 'Telegram ID' }, { name: 'telegram_username', label: 'Telegram Username' }, { name: 'email_notifications', label: 'Email Notifications', type: 'select', options: [['true', 'Enabled'], ['false', 'Disabled']] }, { name: 'zalo', label: 'Zalo', maxLen: 20, pattern: [/^\+?\d{8,15}$/, L('Zalo phải là số điện thoại', 'Zalo must be a phone number')] }, { name: 'facebook', label: 'Facebook', type: 'url', maxLen: 500 }, { name: 'address', label: 'Address', maxLen: 500, span: 2 }],
    account: [{ name: 'id', label: 'User ID', readonly: true }, { name: 'referral_code', label: 'Referral Code', readonly: true }, { name: 'referred_by', label: 'Referred By', readonly: true }, { name: 'tier', label: 'Tier', type: 'select', options: [['basic', 'Basic'], ['vip1', 'VIP1'], ['vip2', 'VIP2'], ['vip3', 'VIP3']] }, { name: 'status', label: 'Status', type: 'select', options: [['active', 'Active'], ['inactive', 'Inactive'], ['suspended', 'Suspended']] }, { name: 'role', label: L('Vai trò', 'Role'), readonly: true }, { name: 'email_verified_at', label: 'Email Verified', readonly: true }],
  };
  const view = {
    trading: [['Trading Volume', '$' + fmt.num(u.trading_volume)], ['Exchanges Count', u.exchanges_count], ['Approved Exchanges', u.approved_exchanges_count], ['Total BackComTrader Cashback', fmt.usdt(cents(u, 'total_backcom_cashback_amount'))], ['Total Exchange Cashback', fmt.usdt(cents(u, 'total_exchange_cashback_amount'))]],
    activity: [['Last Login', u.last_login_at ? dateTime(u.last_login_at) : 'Never'], ['Last Login IP', u.last_login_ip || '—'], ['Account Created', dateTime(u.created_at)], ['Last Updated', dateTime(u.updated_at)]],
  };
  const vals = { ...u, email_notifications: String(!!u.email_notifications), email_verified_at: u.email_verified_at ? dateTime(u.email_verified_at) : 'No' };
  const attr = at.ok ? at.data : null;
  let detail = u.service;
  const allowed = (active) => active ? L('Đã mở', 'Available') : L('Chưa đủ điều kiện', 'Requires approval');
  const servicesHtml = () => { detail = detailRef.v; return detail ? `<div class="ad-stack g3">
<dl class="ad-kv"><dt>Signal</dt><dd>${L('Xem sau khi đăng nhập', 'Available after sign-in')}</dd>
<dt>${L('EA & tài nguyên', 'EA & resources')}</dt><dd>${allowed(detail.resources)}</dd>
<dt>${L('Đào tạo đối tác', 'Partner training')}</dt><dd>${allowed(detail.training)}</dd>
<dt>${L('Quyền đặc biệt', 'Special access')}</dt><dd>${grantText(detail.grant)}</dd>
<dt>${L('Yêu cầu IB', 'IB request')}</dt><dd>${detail.ib_status ? badge(detail.ib_status) : L('Chưa gửi', 'None submitted')}</dd>
</dl>
<div class="ad-row" style="gap:.5rem;flex-wrap:wrap"><button type="button" class="ad-btn-2" data-grant>${icon('shieldCheck')}${detail.grant ? L('Sửa quyền đặc biệt', 'Edit special access') : L('Cấp quyền đặc biệt', 'Grant special access')}</button>${detail.grant ? `<button type="button" class="ad-btn-2" data-grant-off>${L('Thu hồi', 'Revoke')}</button>` : ''}</div>
${detail.email_verified ? '' : `<p class="ad-xs ad-muted">${L('Khách chưa xác minh email: quyền chỉ có hiệu lực sau khi khách xác minh.', 'E-mail not verified yet: the access works once the customer verifies it.')}</p>`}
<h3>${L('Tài khoản sàn', 'Broker accounts')}</h3>
${detail.accounts.length ? `<ul>${detail.accounts.map((account) => `<li>${esc(account.name)} · ${esc(account.account)} · ${badge(account.status)} · ${fmt.usdt(account.rebate_earned_cents)}</li>`).join('')}</ul>` : `<p class="ad-muted">${L('Khách chưa liên kết tài khoản sàn.', 'The customer has no linked broker account.')}</p>`}
${detail.exness ? `<h3>${L('Giao dịch thật tại Exness', 'Real trading at Exness')}</h3>
<dl class="ad-kv"><dt>${L('Tổng lot', 'Total lots')}</dt><dd><b>${esc(Number(detail.exness.lots).toLocaleString(L('vi-VN', 'en-US'), { maximumFractionDigits: 2 }))}</b></dd>
<dt>${L('Exness đã tự hoàn cho khách', 'Already paid back by Exness')}</dt><dd>${fmt.usdt(Math.round(detail.exness.paid_by_exness_usd * 100))}</dd>
<dt>${L('Hoa hồng Exness trả BackComTrader', 'Commission Exness pays BackComTrader')}</dt><dd>${fmt.usdt(Math.round(detail.exness.reward_usd * 100))}</dd></dl>
<p class="ad-xs ad-muted">${L('Số liệu lấy trực tiếp từ API Exness, làm mới mỗi 3 giờ', 'Read from the Exness API, refreshed every 3 hours')}${detail.exness.updated_at ? ` · ${esc(String(detail.exness.updated_at).slice(0, 16).replace('T', ' '))} UTC` : ''}</p>` : ''}
<h3>${L('Hỗ trợ gần đây', 'Recent support')}</h3>
${detail.tickets.length ? `<ul>${detail.tickets.map((ticket) => `<li><a class="ad-link" data-customer-nav href="${adminHref(`/admin/tickets/${ticket.id}`)}">${esc(ticket.subject)}</a> · ${badge(ticket.status)}</li>`).join('')}</ul>` : `<p class="ad-muted">${L('Chưa có yêu cầu hỗ trợ.', 'There are no support tickets.')}</p>`}</div>`
    : `<p class="ad-muted">${L('Chưa có dữ liệu dịch vụ.', 'Service data is unavailable.')}</p>`; };
  const sys = attr && !attr.unknown ? `<div class="ad-note">${icon('info')}<div><p><b>Signup Source</b> — ${L(`Đăng ký bằng ${esc(attr.method)} · vào trang ${esc(attr.landing || '—')}`, `Signed up with ${esc(attr.method)} · landed on ${esc(attr.landing || '—')}`)}</p><p class="ad-xs ad-muted">${L('Lần đầu', 'First touch')}: ${esc(attr.first ? attr.first.source + ' · ' + dateTime(attr.first.at) : '—')} · ${L('Lần cuối', 'Last touch')}: ${esc(attr.last ? attr.last.source + ' · ' + dateTime(attr.last.at) : '—')}</p></div></div>` : `<div class="ad-note">${icon('info')}<p><b>Signup Source</b> — ${L('Không rõ (vào thẳng App hoặc đăng ký trước 27/10/2026)', 'Unknown (came straight to the app or signed up before 27/10/2026)')}</p></div>`;
  const paint = () => {
    const tabs = [['services', L('Dịch vụ', 'Services')], ['personal', L('Cá nhân', 'Personal')], ['contact', L('Liên hệ', 'Contact')], ['account', L('Tài khoản', 'Account')], ['trading', L('Giao dịch', 'Trading')], ['activity', L('Hoạt động', 'Activity')], ['system', L('Hệ thống', 'System')]];
    let body;
    if (F[tab]) body = editing ? `<form class="ad-fgrid" novalidate>${fieldsHtml(F[tab], vals)}</form>` : `<dl class="ad-kv">${F[tab].map((f) => `<dt>${esc(f.label)}</dt><dd>${esc(f.type === 'select' ? ((f.options.find((o) => String(o[0]) === String(vals[f.name])) || [])[1] || vals[f.name] || '—') : vals[f.name] || '—')}</dd>`).join('')}</dl>`;
    else if (view[tab]) body = `<dl class="ad-kv">${view[tab].map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
    else if (tab === 'services') body = servicesHtml();
    else body = `<div class="ad-stack g3">${sys}<dl class="ad-kv"><dt>UID</dt><dd class="ad-mono">${esc(u.uid)}</dd><dt>Signup method</dt><dd>${esc(u.signup ? u.signup.method : '—')}</dd><dt>Ban</dt><dd>${u.ban ? `<span class="t-err">${esc(u.ban.reason)}</span> · ${dateTime(u.ban.at)}` : '—'}</dd></dl></div>`;
    d.body.innerHTML = `<div class="ad-row nw" style="gap:.875rem;margin-bottom:1rem"><span class="ad-av lg">${esc(initial(u))}</span><div><p class="ad-b" style="font-size:1rem">${esc(userName(u))}</p><p class="ad-xs ad-muted">${esc(u.email)} · ${badge(u.status, USTATUS[u.status])}</p></div></div>${tabsHtml(tabs, tab, 'data-utab', 'ad-utabs')}<div style="padding-top:1.25rem">${body}</div>`;
    const f = $('form', d.body); if (f) wireFields(f);
    const eb = $('[data-edit]', d.el); eb.innerHTML = editing ? L('Save Changes', 'Save changes') : `${icon('pencil')}${L('Edit User', 'Edit user')}`;
    d.el.querySelector('.ad-dlg-t').textContent = editing ? L('Edit User', 'Edit user') : L('User details', 'User details');
  };
  const reload = async () => { const r3 = await api.get(`/api/admin/users/${u.id}`); if (r3.ok) { Object.assign(u, r3.data); detailRef.v = r3.data.service; } paint(); };
  const detailRef = { v: detail };
  d.body.addEventListener('click', async (e) => {
    if (e.target.closest('[data-grant]')) {
      const g = detailRef.v?.grant;
      formDialog({ title: L('Cấp quyền đặc biệt', 'Grant special access'), desc: esc(u.email), size: 'sm', grid: false,
        top: `<p class="ad-xs ad-muted" style="margin-bottom:.75rem">${L('Mở đặc quyền mà không cần duyệt tài khoản sàn hay IB. Quyền khách: Bot EA, indicator, tài nguyên. Quyền đối tác: thêm Đào tạo đối tác.', 'Open the perks without a broker or IB approval. Customer: Bot EA, indicators, resources. Partner: adds Partner Training.')}</p>`,
        fields: [
          { name: 'level', label: L('Mức quyền', 'Level'), type: 'select', options: [['customer', L('Quyền khách hàng', 'Customer perks')], ['partner', L('Quyền đối tác (đầy đủ)', 'Partner perks (all)')]] },
          { name: 'expires_at', label: L('Hết hạn (bỏ trống = không hạn)', 'Ends (empty = no end)'), type: 'date' },
          { name: 'note', label: L('Ghi chú', 'Note'), maxLen: 500 },
        ],
        values: { level: g?.partner ? 'partner' : 'customer', expires_at: g?.expires_at ? new Date(Date.parse(g.expires_at) - 1 + 7 * 3600000).toISOString().slice(0, 10) : '', note: g?.note || '' },
        submitLabel: L('Lưu quyền', 'Save access'),
        onSubmit: async (v) => { const r4 = await api.put(`/api/admin/users/${u.id}/access-grant`, { customer: true, partner: v.level === 'partner', expires_at: v.expires_at || null, note: v.note || null }); if (r4.ok) { toast(L('Đã cấp quyền', 'Access granted')); await reload(); } return r4; },
      });
      return;
    }
    if (e.target.closest('[data-grant-off]')) {
      if (await confirm({ title: L('Thu hồi quyền đặc biệt?', 'Revoke special access?'), desc: L('Khách sẽ chỉ còn các quyền theo tài khoản sàn / IB đã duyệt.', 'The customer keeps only what their approved broker / IB accounts give.'), tone: 'danger', confirmLabel: L('Thu hồi', 'Revoke'), run: () => api.del(`/api/admin/users/${u.id}/access-grant`) })) { toast(L('Đã thu hồi', 'Revoked')); await reload(); }
      return;
    }
    if (e.target.closest('[data-customer-nav]')) d.close();
    const t = e.target.closest('[data-utab]');
    if (t) { if (editing && !collect()) return; tab = t.dataset.utab; paint(); }
  });
  const pending = {};
  const collect = () => { const f = $('form', d.body); if (!f || !F[tab]) return true; const { values, ok } = readFields(f, F[tab].filter((x) => !x.readonly)); if (!ok) return false; Object.assign(pending, values); Object.assign(vals, values); return true; };
  $('[data-edit]', d.el).addEventListener('click', async (e) => {
    const b = e.currentTarget;
    if (!editing) { editing = true; if (!F[tab]) tab = 'personal'; paint(); return; }
    if (!collect()) return;
    const body = { ...pending }; if ('email_notifications' in body) body.email_notifications = body.email_notifications === 'true';
    b.disabled = true; b.textContent = L('Saving...', 'Saving...');
    const r2 = await api.put(`/api/admin/users/${u.id}`, body);
    b.disabled = false;
    if (!r2.ok) { if (r2.errors) { const f = $('form', d.body); if (f) showErrors(f, r2.errors); } toastErr(r2); paint(); return; }
    toast(L('User updated successfully', 'User updated successfully')); Object.assign(u, r2.data); editing = false; paint(); table.reload();
  });
  $('[data-email-ch]', d.el).addEventListener('click', () => changeEmail(u, table, d));
  paint();
}
function changeEmail(u, table, parent) {
  formDialog({ title: L('Đổi Email', 'Change e-mail'), size: 'sm', grid: false,
    top: `<dl class="ad-kv" style="margin-bottom:1rem"><dt>${L('Email hiện tại', 'Current e-mail')}</dt><dd class="ad-b">${esc(u.email)}</dd></dl><div class="ad-note warn" style="margin-bottom:1rem">${icon('alert')}<p>${L('Khách bị đăng xuất khỏi mọi thiết bị. Lần đăng nhập tới cần mã gửi về email mới; đăng nhập Google sẽ theo email mới. Chỉ root admin được đổi.', 'The customer is signed out everywhere. The next sign-in needs a code sent to the new e-mail; Google sign-in follows the new e-mail. Root admin only.')}</p></div>`,
    fields: [{ name: 'email', label: L('Email Mới', 'New e-mail'), type: 'email', required: true, placeholder: 'ten@gmail.com', validate: (v) => (v === u.email ? L('Email mới phải khác email hiện tại', 'Must differ from the current e-mail') : null) }, { name: 'reason', label: L('Lý Do Đổi', 'Reason'), type: 'chips', presets: [L('Khách Mất Email Cũ', 'Customer lost the old e-mail'), L('Khách Gõ Nhầm Email', 'Customer mistyped the e-mail'), L('Khách Yêu Cầu Đổi', 'Customer asked to change')], required: true, minLen: 3 }],
    submitLabel: L('Đổi Email', 'Change e-mail'),
    onSubmit: async (v) => { const r = await api.post(`/api/admin/users/${u.id}/email`, v); if (r.ok) { toast(L('Đã đổi email', 'E-mail changed')); u.email = v.email; table.reload(); parent.close(); } return r; },
  });
}
async function banDialog(u, table) {
  const r = await api.get(`/api/admin/users/${u.id}/ban`);
  const h = r.ok ? r.data : { ban: u.ban, history: [] }; const ban = !h.ban;
  const hist = h.history && h.history.length ? `<p class="ad-label" style="margin-top:1rem">${L('Lịch Sử', 'History')}</p><ul class="ad-list">${h.history.map((x) => `<li class="ad-sm">${badge(x.action === 'ban' ? 'banned' : 'active', x.action === 'ban' ? L('Khoá', 'Ban') : L('Mở', 'Unban'))}<span style="flex:1">${esc(x.reason || '—')}${x.note ? ` <span class="ad-muted">· ${esc(x.note)}</span>` : ''}</span><span class="ad-xs ad-muted">${dateTime(x.at)}</span></li>`).join('')}</ul>` : '';
  formDialog({ title: ban ? L('Khoá Nick', 'Ban account') : L('Mở Khoá Nick', 'Unban account'), size: 'sm', grid: false, tone: ban ? 'danger' : 'ok',
    top: `<p class="ad-sm ad-muted" style="margin-bottom:1rem">${ban ? L('Khoá sẽ đăng xuất khách và chặn đăng nhập bằng mật khẩu, Google và Telegram. Ví và dữ liệu được giữ nguyên.', 'Banning signs the customer out and blocks password, Google and Telegram sign-in. Wallet and data are kept.') : L(`Đang Khoá Vì <b>${esc(h.ban.reason)}</b> từ ${dateTime(h.ban.at)}`, `Banned for <b>${esc(h.ban.reason)}</b> since ${dateTime(h.ban.at)}`)}</p>`,
    fields: [...(ban ? [{ name: 'reason', label: L('Lý Do Khoá', 'Ban reason'), type: 'chips', presets: BAN_PRESETS, required: true, minLen: 3 }] : []), { name: 'note', label: L('Ghi Chú (tuỳ chọn)', 'Note (optional)'), type: 'textarea', rows: 2 }, { name: '_h', type: 'html', html: hist }],
    submitLabel: ban ? L('Khoá Nick', 'Ban account') : L('Mở Khoá', 'Unban'),
    onSubmit: async (v) => { const r2 = await api.post(`/api/admin/users/${u.id}/ban`, { action: ban ? 'ban' : 'unban', reason: v.reason, note: v.note }); if (r2.ok) { toast(ban ? L('Đã khoá nick', 'Account banned') : L('Đã mở khoá', 'Account unbanned')); table.reload(); } return r2; },
  });
}

// ================================================================================================ /admin/consult + /admin/fb-leads
// app service request forms (server/routes/consult.mjs SOURCES): their lead card gets a gold source badge
const LEAD_SRC = { vps: L('Thuê VPS', 'VPS rental'), 'trade-quy': L('Trade quỹ', 'Funded trading') };
const LEAD_ST = { new: [L('Mới', 'New'), 'warn'], contacted: [L('Đã Liên Hệ', 'Contacted'), 'info'], done: [L('Xong', 'Done'), 'success'], spam: ['Spam', 'danger'], no_answer: [L('Không trả lời', 'No answer'), 'muted'] };
async function leadCards(ctx, cfg) {
  const { el } = ctx;
  const st = { status: cfg.defaultStatus ?? '', q: '', page: 1, group: '' };
  el.innerHTML = `${pageHeader({ title: cfg.title, desc: cfg.desc })}<div class="ad-stack g4"><div class="ad-row sb" style="gap:.75rem" data-tb></div><div data-list class="ad-stack g3"></div><div class="ad-pg" data-pg></div></div>`;
  let groups = [];
  const paintTb = (counts = {}) => { $('[data-tb]', el).innerHTML = `${tabsHtml(cfg.tabs.map(([v, l]) => [v, l, v ? counts[v] || 0 : undefined]), st.status, 'data-st')}<div class="ad-row" style="flex:1 1 20rem;justify-content:flex-end">${cfg.groups && groups.length ? selectHtml('group', [['', L('Tất Cả Nhóm', 'All groups')], ...groups.map((g) => [g, g])], st.group, { attrs: 'data-group', cls: 'ad-select is-sm' }) : ''}<div style="flex:1;max-width:26rem">${searchHtml(cfg.search, st.q)}</div></div>`; };
  const load = async () => {
    $('[data-list]', el).innerHTML = Array.from({ length: 3 }, () => `<div class="ad-card pad">${loading(3)}</div>`).join('');
    const r = await api.get(cfg.api, { status: st.status, search: st.q, group: st.group, page: st.page, per_page: 12 });
    if (!ctx.alive()) return;
    if (!r.ok) { $('[data-list]', el).innerHTML = `<div class="ad-card">${errorBox(errText(r, L))}</div>`; return; }
    const l = listOf(r, 'leads'); groups = l.raw.groups || [];
    const focus = document.activeElement && document.activeElement.matches('[data-search]');
    paintTb(l.raw.counts || {}); if (focus) { const i = $('[data-search]', el); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
    $('[data-list]', el).innerHTML = l.rows.length ? l.rows.map((x) => cfg.card(x)).join('') : `<div class="ad-card">${empty(st.status === 'new' ? L('Không còn đăng ký nào chờ liên hệ.', 'No requests waiting for contact.') : L('Chưa có đăng ký nào.', 'No requests yet.'))}</div>`;
    $('[data-pg]', el).innerHTML = l.total > l.perPage ? `<p>${L(`Showing ${(l.page - 1) * l.perPage + 1} to ${Math.min(l.total, l.page * l.perPage)} of ${l.total} results`, `Showing ${(l.page - 1) * l.perPage + 1} to ${Math.min(l.total, l.page * l.perPage)} of ${l.total} results`)}</p><div class="ad-pg-r"><button type="button" class="ad-pg-b" data-pgn="${l.page - 1}" ${l.page <= 1 ? 'disabled' : ''}>Previous</button><span>Page ${l.page} of ${l.lastPage}</span><button type="button" class="ad-pg-b" data-pgn="${l.page + 1}" ${l.page >= l.lastPage ? 'disabled' : ''}>Next</button></div>` : '';
    cfg.rows = l.rows;
  };
  let t;
  el.addEventListener('input', (e) => { if (e.target.matches('[data-search]')) { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value.trim(); st.page = 1; load(); }, 400); } });
  el.addEventListener('change', (e) => { if (e.target.matches('[data-group]')) { st.group = e.target.value; st.page = 1; load(); } });
  el.addEventListener('click', async (e) => {
    const s = e.target.closest('[data-st]'); if (s) { st.status = s.dataset.st; st.page = 1; load(); return; }
    if (e.target.closest('[data-search-clear]')) { st.q = ''; load(); return; }
    const p = e.target.closest('[data-pgn]'); if (p && !p.disabled) { st.page = +p.dataset.pgn; load(); return; }
    const a = e.target.closest('[data-lead]'); if (!a) return;
    const id = +a.closest('[data-id]').dataset.id; const row = cfg.rows.find((x) => x.id === id);
    if (a.dataset.lead === 'note') {
      const v = await formDialog({ title: row.note ? L('Sửa Ghi Chú', 'Edit note') : L('Ghi Chú', 'Note'), desc: L('Ghi chú nội bộ — khách không thấy.', 'Internal note — not visible to the customer.'), size: 'sm', grid: false, fields: [{ name: 'note', label: L('Ghi chú', 'Note'), type: 'textarea', rows: 4, value: row.note || '', maxLen: 2000 }], submitLabel: L('Lưu Ghi Chú', 'Save note'), onSubmit: (v) => api.patch(`${cfg.api}/${id}`, { note: v.note }) });
      if (v) { toast(L('Đã lưu ghi chú', 'Note saved')); load(); }
      return;
    }
    const r = await api.patch(`${cfg.api}/${id}`, { status: a.dataset.lead });
    if (!r.ok) return toastErr(r); toast(L('Đã cập nhật', 'Updated')); load();
  });
  paintTb(); load();
}
const leadActions = (x, extra = '') => `<div class="ad-leadc-a">${extra}${x.status !== 'contacted' ? `<button type="button" class="ad-btn-2 is-xs" data-lead="contacted">${icon('phone')}${L('Đã Liên Hệ', 'Contacted')}</button>` : ''}${x.status !== 'done' ? `<button type="button" class="ad-btn-ok is-xs" data-lead="done">${icon('check')}${L('Xong', 'Done')}</button>` : ''}${x.status !== 'spam' ? `<button type="button" class="ad-btn-danger is-xs" data-lead="spam">Spam</button>` : ''}${x.status !== 'new' ? `<button type="button" class="ad-btn-ghost is-xs" data-lead="new">${L('Về Mới', 'Back to new')}</button>` : ''}<button type="button" class="ad-btn-ghost is-xs" data-lead="note">${icon('pencil')}${x.note ? L('Sửa Ghi Chú', 'Edit note') : L('Ghi Chú', 'Note')}</button></div>`;
export async function consult(ctx) {
  await leadCards(ctx, {
    title: L('Đăng Ký Tư Vấn', 'Consult Requests'), api: '/api/admin/consult', defaultStatus: '',
    desc: L('Khách để lại liên hệ ở popup “Đăng Ký Tư Vấn” trên website. Mỗi lượt cũng báo về nhóm Telegram BackComTrader Workspace.', 'Visitors leave their contact in the “Consult” popup on the website. Each request is also posted to the BackComTrader Workspace Telegram group.'),
    tabs: [['', L('Tất Cả', 'All')], ['new', L('Mới', 'New')], ['contacted', L('Đã Liên Hệ', 'Contacted')], ['done', L('Xong', 'Done')], ['spam', 'Spam']],
    search: L('Tìm theo tên, email, số điện thoại hoặc Telegram', 'Search by name, e-mail, phone or Telegram'),
    card: (x) => `<article class="ad-card ad-leadc" data-id="${x.id}"><div class="ad-leadc-h"><div class="ad-row"><span class="ad-leadc-n">${esc(x.name)}</span>${badge(x.status, LEAD_ST[x.status][0], LEAD_ST[x.status][1])}${LEAD_SRC[x.source] ? `<span class="ad-badge t-gold nodot">${LEAD_SRC[x.source]}</span>` : ''}${x.exchange ? `<span class="ad-tag">${L('Sàn:', 'Exchange:')} ${esc(x.exchange)}</span>` : ''}</div><span class="ad-xs ad-muted" title="${dateTime(x.created_at)}">${rel(x.created_at)}</span></div>
      <div class="ad-leadc-c"><div>${icon('phone')}<a class="ad-link" href="tel:${esc(x.phone)}">${esc(x.phone)}</a><a class="ad-tag" href="https://zalo.me/${esc(String(x.phone).replace(/^0/, '84'))}" target="_blank" rel="noopener">Zalo</a>${copyBtn(x.phone)}</div>${x.email ? `<div>${icon('mail')}<a class="ad-link ad-trunc" href="mailto:${esc(x.email)}">${esc(x.email)}</a>${copyBtn(x.email)}</div>` : ''}${x.telegram ? `<div>${icon('send')}<a class="ad-link" href="https://t.me/${esc(x.telegram.replace('@', ''))}" target="_blank" rel="noopener">${esc(x.telegram)}</a></div>` : ''}</div>
      <div class="ad-leadc-meta"><span>${L('Gửi từ', 'Sent from')} <span class="ad-mono">${esc(x.page)}</span></span><span>${x.user_id ? `<a class="ad-link" href="${adminHref('/admin/users?q=' + x.user_id)}" data-nav>${L('Đã có tài khoản App', 'Has an app account')} #${x.user_id}</a>` : L('Chưa có tài khoản App', 'No app account')}</span><span title="${L('10 ký tự đầu của mã băm IP — không phải IP', 'First 10 characters of the IP hash — not the IP')}">IP <span class="ad-mono">${esc(x.ip_hash)}</span></span><span>${L('Nguồn', 'Source')}: ${esc(x.source)}</span><span>${L('Quốc gia', 'Country')}: ${flag(x.country)} ${esc(x.country)}</span>${x.handled_by ? `<span>${L('Xử lý bởi', 'Handled by')} ${esc(x.handled_by)}</span>` : ''}</div>
      ${x.note ? `<div class="ad-leadc-note">${esc(x.note)}</div>` : ''}${leadActions(x)}</article>`,
  });
}
export async function fbLeads(ctx) {
  await leadCards(ctx, {
    title: L('Khách Nhóm Facebook', 'Facebook Group Leads'), api: '/api/admin/fb-leads', groups: true,
    desc: L('Khách để lại số điện thoại khi xin vào nhóm Facebook — tiện ích Chrome tự gửi về đây.', 'People who leave a phone number when asking to join our Facebook groups — the Chrome extension sends them here.'),
    tabs: [['', L('Tất Cả', 'All')], ['new', L('Mới', 'New')], ['contacted', L('Đã Liên Hệ', 'Contacted')], ['no_answer', L('Không trả lời', 'No answer')], ['done', L('Xong', 'Done')], ['spam', 'Spam']],
    search: L('Tìm theo tên, số điện thoại hoặc câu trả lời', 'Search by name, phone or answer'),
    card: (x) => `<article class="ad-card ad-leadc" data-id="${x.id}"><div class="ad-leadc-h"><div class="ad-row"><span class="ad-leadc-n">${esc(x.name)}</span>${badge(x.status, LEAD_ST[x.status][0], LEAD_ST[x.status][1])}${x.user_id ? `<span class="ad-badge t-gold nodot">${L('Có Tài Khoản App #', 'App account #')}${x.user_id}</span>` : ''}</div><span class="ad-xs ad-muted">${dateTime(x.first_seen_at)} (VN)</span></div>
      <p class="ad-sm ad-muted">${L('xin vào', 'asked to join')} <b style="color:var(--ad-text-2)">${esc(x.group)}</b></p><p class="ad-sm" style="white-space:pre-wrap">“${esc(x.answers)}”</p>${x.note ? `<div class="ad-leadc-note">${esc(x.note)}</div>` : ''}
      ${leadActions(x, `<a class="ad-btn-2 is-xs" href="tel:${esc(x.phone)}">${icon('phone')} ${L('Gọi', 'Call')}</a><a class="ad-btn-2 is-xs" href="https://zalo.me/${esc(String(x.phone).replace(/^0/, '84'))}" target="_blank" rel="noopener">${icon('chat')} Zalo</a><button type="button" class="ad-btn-2 is-xs" data-copy="${esc(x.phone)}">${icon('copy')} ${L('Chép Số', 'Copy number')}</button>${x.status !== 'no_answer' ? `<button type="button" class="ad-btn-ghost is-xs" data-lead="no_answer">${L('Không trả lời', 'No answer')}</button>` : ''}`)}</article>`,
  });
}

// ================================================================================================ /admin/user-exchanges
const UX_ST = { pending: L('Chờ duyệt', 'Pending'), approved: L('Đã duyệt', 'Approved'), rejected: L('Từ chối', 'Rejected'), inactive: L('Ngừng', 'Inactive') };
export async function userExchanges(ctx) {
  const { el } = ctx;
  const adv = { exchange_id: '', user_id: '', created_from: '', created_to: '', sort: 'created_at:desc' };
  el.innerHTML = `${pageHeader({ title: L('Kết Nối Sàn Crypto', 'Crypto Exchange Links'), desc: L('Duyệt kết nối mới, tra UID và cộng / trừ ví khách.', 'Approve new links, look up UIDs and credit / debit customer wallets.') })}<div data-table></div>`;
  const exs = await exOptions('crypto');
  const table = new DataTable($('[data-table]', el), {
    id: 'user-exchanges', exportName: 'crypto-links', perPage: 15,
    tabs: { key: 'status', items: [['', L('Tất cả', 'All')], ['pending', L('Chờ duyệt', 'Pending')], ['approved', L('Đã duyệt', 'Approved')], ['rejected', L('Từ chối', 'Rejected')], ['inactive', L('Ngừng', 'Inactive')]], value: 'pending' },
    search: { placeholder: L('Tìm email, tên, UID, sàn, địa chỉ ví…', 'Search e-mail, name, UID, exchange, wallet…') },
    toolbarRight: `<button type="button" class="ad-btn-2 is-sm" data-adv>${icon('filter')}${L('Bộ lọc', 'Filters')}<span data-adv-n></span></button>`,
    fetch: async (s) => { const [sb, sd] = adv.sort.split(':'); const r = await api.get('/api/admin/user-exchanges', { page: s.page, per_page: s.perPage, status: s.tab, search: s.q, exchange_id: adv.exchange_id, user_id: adv.user_id, created_from: adv.created_from, created_to: adv.created_to, sort_by: s.sort || sb, sort_direction: s.sort ? s.dir : sd }); if (!r.ok) return { error: errText(r, L) }; const l = listOf(r, 'user_exchanges'); return { rows: l.rows, total: l.total, lastPage: l.lastPage, page: l.page }; },
    columns: [
      { key: 'user', label: L('Khách', 'Customer'), nohide: true, csv: (x) => x.user && x.user.email, render: (x) => userCell(x.user, `<div class="ad-xs" style="margin-top:.125rem">${x.wallet ? `${L('Ví', 'Wallet')} <b class="ad-num">${fmt.money(x.wallet.balance_cents ?? toCents(x.wallet.balance))}</b>` : `<button type="button" class="ad-link" data-act="wallet-create">${L('Tạo ví', 'Create wallet')}</button>`}</div>`) },
      { key: 'exchange', label: L('Sàn & UID', 'Exchange & UID'), csv: (x) => `${x.exchange.name} ${x.uid}`, render: (x) => `<div class="ad-cell-ex">${exLogo(x.exchange.name, x.exchange.logo)}<div><div class="ad-row nw" style="gap:.375rem"><b>${esc(x.exchange.name)}</b><span class="ad-tag">${x.connection_type === 'auto' ? L('Tự động', 'Auto') : L('Thủ công', 'Manual')}</span></div><div class="ad-row nw" style="gap:.25rem"><span class="ad-mono ad-muted">${esc(x.uid)}</span>${copyBtn(x.uid, '', L('Sao chép UID', 'Copy UID'))}</div></div></div>` },
      { key: 'rates', label: L('% hoàn', 'Rebate %'), csv: (x) => (x.exchange.name === 'Binance' ? `${x.spot_rate ?? ''}/${x.futures_rate ?? ''}` : ''), render: (x) => (x.exchange.name === 'Binance' ? `<div class="ad-row nw"><span class="ad-xs">Spot ${x.spot_rate ?? '—'} · Fut ${x.futures_rate ?? '—'}</span><button type="button" class="ad-act" data-act="rate" title="${L('Sửa % hoàn', 'Edit rebate %')}">${icon('pencil', 's4')}</button></div>` : '<span class="ad-dim">—</span>') },
      { key: 'status', label: L('Trạng thái', 'Status'), sort: true, csv: (x) => x.status, render: (x) => `${badge(x.status, UX_ST[x.status])}${x.status === 'rejected' && x.reject_reason ? `<p class="ad-xs t-err" style="max-width:16rem;margin-top:.25rem">${esc(x.reject_reason)}</p>` : ''}` },
      { key: 'created_at', label: L('Thời gian', 'Time'), sort: true, csv: (x) => x.created_at, render: (x) => `<span class="ad-xs ad-nowrap">${L('Kết nối', 'Linked')} ${date(x.created_at)}</span><br><span class="ad-xs ad-muted ad-nowrap">${L('Hoàn gần nhất', 'Last rebate')} ${x.last_cashback_at ? date(x.last_cashback_at) : L('Chưa có', 'None yet')}</span>` },
      { key: 'actions', label: L('Thao tác', 'Actions'), cls: 'c-act', nohide: true, render: (x) => `<div class="ad-acts">${x.status === 'pending' ? `<button type="button" class="ad-btn-ok is-xs" data-act="approve">${icon('check')}${L('Duyệt', 'Approve')}</button><button type="button" class="ad-btn-danger is-xs" data-act="reject">${L('Từ chối', 'Reject')}</button>` : ''}<button type="button" class="ad-btn-2 is-xs" data-act="adjust" ${x.wallet ? '' : 'disabled'}>${icon('wallet')}${L('Cộng / trừ ví', 'Credit / debit')}</button><button type="button" class="ad-act err" data-act="delete" title="${L('Xoá', 'Delete')}">${icon('trash')}</button></div>` },
    ],
    onAction: {
      approve: async (x) => { if (!(await confirm({ title: L('Approve exchange', 'Approve exchange'), desc: L(`Duyệt UID <b>${esc(x.uid)}</b> (${esc(x.exchange.name)}) của ${esc(x.user.email)}?`, `Approve UID <b>${esc(x.uid)}</b> (${esc(x.exchange.name)}) for ${esc(x.user.email)}?`), confirmLabel: L('Duyệt', 'Approve'), tone: 'ok', run: () => api.patch(`/api/admin/user-exchanges/${x.id}/status`, { status: 'approved' }) }))) return; toast(L('Đã duyệt kết nối', 'Link approved')); table.reload(); ctx.refreshCounts(); },
      reject: async (x) => { const v = await confirm({ title: L('Reject User Exchange', 'Reject user exchange'), desc: L('This will be visible to the user.', 'This will be visible to the user.'), confirmLabel: L('Từ chối', 'Reject'), tone: 'danger', input: { label: L('Lý do', 'Reason'), textarea: true, required: true, max: 1000, presets: [L('UID không nằm dưới link giới thiệu của BackComTrader.', 'The UID is not under the BackComTrader referral link.'), L('UID không tồn tại trên sàn.', 'The UID does not exist on the exchange.')] }, run: (reason) => api.patch(`/api/admin/user-exchanges/${x.id}/status`, { status: 'rejected', reject_reason: reason }) }); if (v) { toast(L('Đã từ chối', 'Rejected')); table.reload(); } },
      delete: async (x) => { if (await confirm({ title: L('Delete User Exchange', 'Delete user exchange'), desc: L(`Xoá kết nối ${esc(x.exchange.name)} UID ${esc(x.uid)}? This action cannot be undone.`, `Delete the ${esc(x.exchange.name)} link UID ${esc(x.uid)}? This action cannot be undone.`), tone: 'danger', confirmLabel: L('Xoá', 'Delete'), run: () => api.del(`/api/admin/user-exchanges/${x.id}`) })) { toast(L('Đã xoá', 'Deleted')); table.reload(); } },
      'wallet-create': async (x) => { if (!(await confirm({ title: L('Tạo ví', 'Create wallet'), desc: L(`Tạo ví USDT cho ${esc(x.user.email)}?`, `Create a USDT wallet for ${esc(x.user.email)}?`), confirmLabel: L('Tạo ví', 'Create wallet'), run: () => api.post('/api/admin/wallets', { user_id: x.user.id }) }))) return; toast(L('Đã tạo ví', 'Wallet created')); table.reload(); },
      rate: async (x) => { const v = await formDialog({ title: L('% hoàn Binance', 'Binance rebate %'), desc: `UID ${esc(x.uid)}`, size: 'sm', top: `<p class="ad-hint" style="margin-bottom:1rem">${L('% phí BackComTrader hoàn. Để trống = mặc định. Spot: Binance tự hoàn thêm 20%.', '% of the fee BackComTrader rebates. Empty = default. Spot: Binance adds 20% by itself.')}</p>`, fields: [{ name: 'spot_rate', label: 'Spot (%)', type: 'number', min: 0, max: 100, placeholder: L('(mặc định)', '(default)'), value: x.spot_rate ?? '' }, { name: 'futures_rate', label: 'Futures (%)', type: 'number', min: 0, max: 100, placeholder: L('(mặc định)', '(default)'), value: x.futures_rate ?? '' }], submitLabel: L('Lưu', 'Save'), onSubmit: (v) => api.put(`/api/admin/user-exchanges/${x.id}`, v) }); if (v) { toast(L('Đã lưu % hoàn', 'Rebate % saved')); table.reload(); } },
      adjust: (x) => walletAdjust(x, table),
    },
  });
  const paintAdvN = () => { const n = ['exchange_id', 'user_id', 'created_from', 'created_to'].filter((k) => adv[k]).length; $('[data-adv-n]', el).innerHTML = n ? ` <span class="ad-badge t-gold nodot">${n}</span>` : ''; };
  el.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-adv]')) return;
    const v = await formDialog({ title: L('Bộ lọc', 'Filters'), size: 'sm', fields: [{ name: 'exchange_id', label: L('Sàn', 'Exchange'), type: 'select', options: [['', L('Tất cả sàn', 'All exchanges')], ...exs.map((x) => [x.id, x.name])], value: adv.exchange_id }, { name: 'user_id', label: 'User ID', type: 'number', value: adv.user_id }, { name: 'created_from', label: L('Tạo từ', 'Created from'), type: 'date', value: adv.created_from }, { name: 'created_to', label: L('Tạo đến', 'Created to'), type: 'date', value: adv.created_to }, { name: 'sort', label: L('Sắp xếp', 'Sort'), type: 'select', span: 2, options: [['created_at:desc', L('Mới nhất', 'Newest')], ['created_at:asc', L('Cũ nhất', 'Oldest')], ['status:asc', L('Trạng thái', 'Status')]], value: adv.sort }], submitLabel: L('Áp dụng', 'Apply') });
    if (v) { Object.assign(adv, { ...v, user_id: v.user_id ?? '' }); paintAdvN(); table.state.page = 1; table.reload(); }
  });
}
function walletAdjust(x, table) {
  const bal = x.wallet ? x.wallet.balance_cents ?? toCents(x.wallet.balance) : 0;
  const rid = requestId();
  const d = openDialog({ title: L('Update Wallet Balance', 'Update wallet balance'), desc: L('A positive amount adds cashback, a negative amount deducts. Both need a code sent to the root admin email.', 'A positive amount adds cashback, a negative amount deducts. Both need a code sent to the root admin e-mail.'), size: 'sm', ic: 'wallet',
    body: `<div class="ad-stack g4"><dl class="ad-kv"><dt>${L('Khách', 'Customer')}</dt><dd>${esc(x.user.email)}</dd><dt>Current Balance</dt><dd class="ad-num ad-b">${fmt.usdt(bal)}</dd></dl><form class="ad-form" novalidate>${fieldsHtml([{ name: 'amount', label: 'Amount', type: 'money', required: true, nonzero: true, hint: 'Use a negative number to deduct.', placeholder: '0.00' }, { name: 'note', label: 'Note', type: 'textarea', rows: 2, required: true, maxLen: 500 }])}</form>${otpBlock({})}</div>`,
    footer: `<button type="button" class="ad-btn-2" data-close>${L('Huỷ', 'Cancel')}</button><button type="button" class="ad-btn-ok solid" data-go>Confirm Credit</button>` });
  const form = $('form', d.el); const go = $('[data-go]', d.el);
  const FIELDS = [{ name: 'amount', label: 'Amount', type: 'money', required: true, nonzero: true }, { name: 'note', label: 'Note', type: 'textarea', required: true, maxLen: 500 }];
  form.addEventListener('input', () => { const v = $('[name=amount]', form).value.trim(); const neg = v.startsWith('-'); go.textContent = neg ? 'Confirm Deduction' : 'Confirm Credit'; go.className = neg ? 'ad-btn-danger solid' : 'ad-btn-ok solid'; });
  const getCode = wireOtp(d.el, async () => { const { values, ok } = readFields(form, FIELDS); if (!ok) return { ok: false, message: L('Nhập số tiền và ghi chú trước', 'Enter the amount and note first') }; if (values.amount < 0 && -values.amount > bal) return { ok: false, message: L('Số dư không đủ để trừ', 'Insufficient balance to deduct') }; return api.post(`/api/admin/wallets/${x.wallet.id}/adjust-code`, { direction: values.amount < 0 ? 'deduct' : 'credit', amount: (Math.abs(values.amount) / 100).toFixed(2), user_exchange_id: x.id, note: values.note }); });
  go.addEventListener('click', async () => {
    const { values, ok } = readFields(form, FIELDS); if (!ok) return; const code = getCode(); if (!code) return;
    go.disabled = true;
    const r = await api.put(`/api/admin/wallets/${x.wallet.id}`, { amount: (Math.abs(values.amount) / 100).toFixed(2), user_exchange_id: x.id, note: values.note, request_id: rid, email_code: code, type: values.amount < 0 ? 'withdraw' : 'cashback' });
    go.disabled = false;
    if (!r.ok) { if (r.errors) showErrors(d.el, r.errors); return toastErr(r); }
    toast(values.amount < 0 ? L(`Đã trừ ${fmt.money(-values.amount)} USDT`, `Deducted ${fmt.money(-values.amount)} USDT`) : L(`Đã cộng ${fmt.money(values.amount)} USDT`, `Credited ${fmt.money(values.amount)} USDT`)); d.close(true); table.reload();
  });
}

// ================================================================================================ /admin/user-forex-exchanges
/** MT account of a forex link; an e-mail-identified link (Exness / Vantage e-mail flow) shows the broker e-mail and whether the customer verified it. */
// "Đã xác minh": the broker itself reported this account under our link (XM / Vantage postback, server/integrations/partner-postback.mjs)
const brokerVerified = (x) => (x.connection_data && x.connection_data.verified_by === 'broker_postback' ? ` <span class="ad-badge t-success nodot" title="${L('Sàn xác nhận tài khoản đăng ký qua link BackComTrader', 'The broker confirmed this account registered through BackComTrader')}">${L('Đã xác minh', 'Verified')}</span>` : '');
const fxAccount = (x) => (x.account_number ? `MT <span class="ad-mono">${esc(x.account_number)}</span>${brokerVerified(x)}` : `<span class="ad-mono">${esc(x.uid || '')}</span> · ${x.email_verified ? `<span class="t-ok">${L('email đã xác minh', 'email verified')}</span>` : `<span class="t-warn">${L('email chưa xác minh', 'email not verified')}</span>`}`);
// Exness Partnership API answer for a link (server/integrations/exness-sync.mjs verifyLink / auto-detection)
// XM Trader Verification API answer (server/integrations/xm-partner.mjs)
const xmApi = (x) => {
  if (!x || !('xm_check' in x)) return '';
  const c = x.xm_check;
  if (!c) return `<span class="ad-xs ad-dim">${L('Đang hỏi XM…', 'Asking XM…')}</span>`;
  if (c.error === 'no_account') return badge('na', L('Chưa có số tài khoản để hỏi XM', 'No account number to ask XM'), 'warn');
  if (c.error) return badge('err', c.error === 'unauthorized' ? L('XM từ chối (401): token sai hoặc tài khoản không thuộc mình, kiểm tay', 'XM refused (401): wrong token or not ours, check by hand') : L('XM API lỗi: kiểm tay', 'XM API error: check by hand'), 'warn');
  if (!c.found) return badge('no', L('Không thuộc XM của mình ✗', 'Not under our XM accounts ✗'), 'danger');
  const prog = c.program === 'ib' ? L('tài khoản IB', 'IB account') : L('tài khoản khách', 'client account');
  const i = c.info || {};
  return badge('ok', L(`Thuộc XM (${prog}) ✓`, `Under our XM (${prog}) ✓`), 'success') + ` <span class="ad-xs ad-dim">${[i.campaign, i.account_type, i.validated === false ? L('chưa xác thực', 'not validated') : '', i.archived ? L('đã lưu trữ', 'archived') : ''].filter(Boolean).map(esc).join(' · ')}</span>`;
};
const exApi = (x) => {
  if (x && 'xm_check' in x) return xmApi(x);
  if (!x || !('exness_check' in x)) return '';
  const c = x.exness_check;
  if (!c) return x.exness_api ? `<span class="ad-xs ad-dim">${L('Đang kiểm tra qua API…', 'Checking via API…')}</span>` : '';
  if (c.error) return badge('err', L('API lỗi: kiểm tra tay', 'API error: check by hand'), 'warn');
  if (!c.found) return badge('no', L('Không thuộc IB ✗', 'Not under our IB ✗'), 'danger');
  const code = c.partner_code ? esc(c.partner_code) : 'IB';
  const main = c.code_ok !== true ? badge('other', L(`Mã khác: ${c.partner_code ? code : 'không có'} ✗ không duyệt được`, `Other code: ${c.partner_code ? code : 'none'} ✗ cannot approve`), 'danger') : badge('ok', L(`Thuộc mã ${code} ✓`, `Under ${code} ✓`), 'success');
  return main + (c.broker_pays ? ' ' + badge('pays', L('Exness tự hoàn: web không cộng', 'Exness rebates it: no wallet credit'), 'info') : '') + (c.matched_by === 'auto_detect' ? ' ' + badge('api', L('Đã xác minh qua API', 'Verified via API'), 'info') : '') + (c.accounts && c.accounts.length ? ` <span class="ad-xs ad-dim">TK ${c.accounts.slice(0, 3).map(esc).join(', ')}</span>` : '');
};
const FX_STATUS = {
  pending: L('Chờ duyệt', 'Pending'),
  approved: L('Đã duyệt', 'Approved'),
  rejected: L('Đã từ chối', 'Rejected'),
  inactive: L('Ngừng liên kết', 'Inactive'),
};
const fxStatusBadge = (status) => badge(status, FX_STATUS[status] || L('Không rõ', 'Unknown'));
const fxMetrics = (x) => `<span class="ad-fx-metrics">
  <span>${L('Hoàn phí', 'Rebate')} <b class="ad-num">${fmt.money(cents(x, 'rebate'))}</b></span>
  <span>${L('Khối lượng', 'Volume')} ${fmt.compact(x.volume)}</span>
  <span>${fmt.num(x.lots)} lot</span>
</span>`;
const fxAction = (action, ic, label, cls = 'ad-btn-2') => `<button type="button" class="${cls}" data-act="${action}">${icon(ic)}<span>${esc(label)}</span></button>`;

function fxActions(x) {
  const pending = x.status === 'pending';
  const view = fxAction('view', 'eye', L('Chi tiết', 'Details'));
  const checks = (x.xm_api ? fxAction('xmapi', 'shieldCheck', L('Kiểm tra XM', 'Check XM')) : '')
    + (x.exness_api ? fxAction('exapi', 'shieldCheck', L('Kiểm tra Exness', 'Check Exness')) : '');
  const tools = fxAction('sync', 'refresh', L('Đồng bộ', 'Sync'))
    + fxAction('history', 'clock', L('Lịch sử', 'History'))
    + fxAction('delete', 'trash', L('Xóa', 'Delete'), 'ad-btn-danger');
  if (!pending && !checks) return `<div class="ad-fx-action-row">${view}${tools}</div>`;
  return `<div class="ad-fx-actions">
    <div class="ad-fx-action-row">
      ${pending ? fxAction('review', 'checkCircle', L('Phê duyệt', 'Review'), 'ad-btn') : ''}
      ${view}
      ${pending ? '' : checks}
    </div>
    <div class="ad-fx-action-row">${pending ? checks : ''}${tools}</div>
  </div>`;
}

export async function forexExchanges(ctx) {
  const { el } = ctx;
  const adv = { status: ctx.query.get('status') || '', exchange_id: '', created_from: '', created_to: '' };
  const bulkLabel = L('Đồng bộ hàng loạt', 'Bulk sync');
  el.innerHTML = `<div class="ad-fx-links">${pageHeader({
    title: navLabel(ctx.route.title, uiLang, tr),
    desc: L('Quản lý và duyệt yêu cầu liên kết tài khoản giao dịch của khách hàng.', 'Review and manage requests to link customer trading accounts.'),
    actions: `<button type="button" class="ad-btn" data-bulk-sync>${icon('refresh')}${bulkLabel}</button>`,
  })}<div data-table></div></div>`;

  const exs = await exOptions('forex');
  if (!ctx.alive()) return;
  const table = new DataTable($('[data-table]', el), {
    id: 'forex', exportName: 'forex-links',
    empty: L('Không tìm thấy tài khoản sàn.', 'No broker accounts found.'),
    search: { placeholder: L('Tìm email, tên, số tài khoản MT, UID, sàn…', 'Search e-mail, name, MT account, UID, broker…') },
    toolbarRight: `<button type="button" class="ad-btn-2" data-adv>${icon('filter')}${L('Bộ lọc', 'Filters')}</button>`,
    sort: { key: 'created_at', dir: 'desc' },
    fetch: async (s) => {
      const r = await api.get('/api/admin/user-forex-exchanges', { page: s.page, per_page: s.perPage, search: s.q, sort_by: s.sort, sort_direction: s.dir, ...adv });
      if (!r.ok) return { error: errText(r, L) };
      const l = listOf(r, 'user_forex_exchanges');
      return { rows: l.rows, total: l.total, lastPage: l.lastPage };
    },
    columns: [
      { key: 'user', label: L('Khách hàng', 'Customer'), nohide: true, csv: (x) => x.user.email, render: (x) => userCell(x.user, `<span class="ad-xs ad-dim">UID ${esc(x.user.uid || '')}</span>`) },
      { key: 'exchange', label: L('Sàn', 'Broker'), csv: (x) => x.exchange.name, render: (x) => {
        const check = exApi(x);
        return exCell(x.exchange.name, fxAccount(x) + (check ? `<br>${check}` : ''));
      } },
      { key: 'data', label: L('Dữ liệu liên kết', 'Connection data'), csv: (x) => fmt.money(cents(x, 'rebate')), render: (x) => `${fxMetrics(x)}<span class="ad-xs ad-muted">${L('Đồng bộ lần cuối', 'Last sync')}: ${x.last_sync_at ? rel(x.last_sync_at) : '—'}</span>${x.status === 'rejected' && x.reject_reason ? `<br><span class="ad-xs t-err">${L('Lý do', 'Reason')}: ${esc(x.reject_reason)}</span>` : ''}` },
      { key: 'status', label: L('Trạng thái', 'Status'), cls: 'ad-fx-status', sort: true, render: (x) => fxStatusBadge(x.status) },
      { key: 'created_at', label: L('Ngày tạo', 'Created'), cls: 'ad-fx-date', sort: true, render: (x) => `<span class="ad-xs ad-nowrap">${dateTime(x.created_at)}</span>` },
      { key: 'actions', label: L('Thao tác', 'Actions'), cls: 'c-act', nohide: true, render: fxActions },
    ],
    onAction: {
      view: (x) => openDialog({
        title: L('Chi tiết liên kết', 'Connection details'), size: 'sm',
        body: `<dl class="ad-kv">
          <dt>${L('Khách hàng', 'Customer')}</dt><dd>${esc(userName(x.user))}<br><span class="ad-xs ad-muted">${esc(x.user.email)}</span></dd>
          <dt>${L('Sàn', 'Broker')}</dt><dd>${esc(x.exchange.name)}</dd>
          <dt>${L('Dữ liệu liên kết', 'Connection data')}</dt><dd>${fxAccount(x)}<br>${fxMetrics(x)}</dd>
          <dt>${L('Trạng thái', 'Status')}</dt><dd>${fxStatusBadge(x.status)}</dd>
          <dt>${L('Ngày tạo', 'Created')}</dt><dd>${dateTime(x.created_at)}</dd>
          <dt>${L('Đồng bộ lần cuối', 'Last sync')}</dt><dd>${x.last_sync_at ? dateTime(x.last_sync_at) : '—'}</dd>
        </dl>`,
        footer: `<button type="button" class="ad-btn-2" data-close>${L('Đóng', 'Close')}</button>`,
      }),
      review: async (x) => {
        const check = exApi(x);
        const desc = `${esc(userName(x.user))}<br>${esc(x.exchange.name)} · ${fxAccount(x)}${check ? `<br>${check}` : ''}`;
        const choice = await formDialog({
          title: L('Phê duyệt tài khoản sàn', 'Review broker account'), desc, size: 'sm', grid: false,
          fields: [{ name: 'decision', label: L('Quyết định', 'Decision'), type: 'select', required: true,
            options: [['', L('Chọn quyết định', 'Select a decision')], ['approved', L('Duyệt liên kết', 'Approve connection')], ['rejected', L('Từ chối liên kết', 'Reject connection')]],
          }],
          submitLabel: L('Tiếp tục', 'Continue'),
        });
        if (!choice) return;

        const status = choice.decision;
        const rejecting = status === 'rejected';
        // E-mail links can be approved with the MT account or client UID from the partner area.
        const canRecordAccount = !rejecting && !x.account_number && String(x.uid || '').includes('@');
        const input = rejecting
          ? { label: L('Lý do từ chối', 'Rejection reason'), textarea: true, required: true }
          : canRecordAccount ? { label: L('Số tài khoản MT / UID khách (khu vực đối tác, tùy chọn)', 'MT account / client UID (partner area, optional)') } : null;
        const result = await confirm({
          title: rejecting ? L('Xác nhận từ chối liên kết?', 'Confirm rejection?') : L('Xác nhận duyệt liên kết?', 'Confirm approval?'),
          desc: rejecting ? `${desc}<br>${L('Khách hàng sẽ thấy lý do bạn nhập.', 'The customer will see the reason you enter.')}` : desc,
          tone: rejecting ? 'danger' : 'ok',
          confirmLabel: rejecting ? L('Xác nhận từ chối', 'Confirm rejection') : L('Xác nhận duyệt', 'Confirm approval'),
          input,
          run: (value) => {
            const payload = { status };
            if (rejecting) payload.reject_reason = value;
            if (canRecordAccount && value) payload.account_number = value;
            return api.patch(`/api/admin/user-forex-exchanges/${x.id}/status`, payload);
          },
        });
        // An approved link can have an empty optional account input. Only false means cancel.
        if (result !== false) {
          toast(rejecting ? L('Đã từ chối liên kết.', 'Connection rejected.') : L('Đã duyệt liên kết.', 'Connection approved.'));
          table.reload();
        }
      },
      exapi: async (x) => {
        const r = await api.post(`/api/admin/user-forex-exchanges/${x.id}/exness-check`, {});
        if (!r.ok) return toastErr(r);
        const d = r.data || {};
        if (d.error) toast(L('Exness chưa trả lời được. Vui lòng kiểm tra thủ công.', 'Exness could not verify the account. Check manually.'), 'err');
        else if (!d.found) toast(L('Exness: không tìm thấy khách thuộc IB.', 'Exness: no matching IB client found.'), 'err');
        else if (d.code_ok !== true) toast(L('Exness: tài khoản không khớp mã giới thiệu.', 'Exness: the account does not match our referral codes.'), 'err');
        else toast(L('Exness: tài khoản khớp mã giới thiệu.', 'Exness: the account matches our referral codes.'));
        table.reload();
      },
      xmapi: async (x) => {
        const r = await api.post(`/api/admin/user-forex-exchanges/${x.id}/xm-check`, {});
        if (!r.ok) return toastErr(r);
        const d = r.data || {};
        toast(d.found ? L('XM: thuộc tài khoản của mình', 'XM: under our accounts') : d.error ? L('XM chưa trả lời được. Vui lòng kiểm tra thủ công.', 'XM gave no answer. Check manually.') : L('XM: không thuộc mình', 'XM: not ours'), d.found ? undefined : 'err');
        table.reload();
      },
      sync: async (x) => {
        const r = await api.post(`/api/admin/user-forex-exchanges/${x.id}/sync`, {});
        if (!r.ok) return toastErr(r);
        toast(L('Đã gửi yêu cầu đồng bộ.', 'Sync requested.'));
        table.reload();
      },
      history: async (x) => {
        const d = openDialog({
          title: L('Lịch sử đồng bộ', 'Sync history'), desc: `${esc(x.exchange.name)} · ${fxAccount(x)}`, size: 'lg', body: loading(4),
          footer: `<button type="button" class="ad-btn-2" data-close>${L('Đóng', 'Close')}</button>`,
        });
        const r = await api.get(`/api/admin/user-forex-exchanges/${x.id}/sync-history`);
        if (!r.ok) { d.body.innerHTML = errorBox(errText(r, L), false); return; }
        const rows = listOf(r, 'history').rows;
        d.body.innerHTML = rows.length ? `<div class="ad-tw"><table class="ad-table is-compact">
          <thead><tr><th>${L('Thời điểm đồng bộ', 'Synced at')}</th><th class="c-num">${L('Khối lượng', 'Volume')}</th><th class="c-num">Lot</th><th class="c-num">${L('Hoàn phí', 'Rebate')}</th><th>${L('Kỳ đối soát', 'Period')}</th></tr></thead>
          <tbody>${rows.map((h) => `<tr><td>${dateTime(h.synced_at)}</td><td class="c-num">${fmt.compact(h.volume)}</td><td class="c-num">${fmt.num(h.lots)}</td><td class="c-num">${fmt.money(cents(h, 'rebate'))}</td><td>${esc(h.period)}</td></tr>`).join('')}</tbody>
        </table></div>` : empty(L('Chưa có lịch sử đồng bộ.', 'No sync history yet.'));
      },
      delete: async (x) => {
        const broker = esc(x.exchange.name), customer = esc(userName(x.user));
        const result = await confirm({
          title: L('Xóa liên kết?', 'Delete connection?'),
          desc: L(`Xóa liên kết sàn ${broker} của ${customer}? Thao tác này không thể hoàn tác.`, `Delete the ${broker} connection for ${customer}? This action cannot be undone.`),
          tone: 'danger', confirmLabel: L('Xóa liên kết', 'Delete connection'),
          run: () => api.del(`/api/admin/user-forex-exchanges/${x.id}`),
        });
        if (result) { toast(L('Đã xóa liên kết.', 'Connection deleted.')); table.reload(); }
      },
    },
  });

  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-bulk-sync]')) {
      const result = await confirm({
        title: bulkLabel, desc: L('Đồng bộ lại tất cả liên kết tài khoản sàn đã duyệt?', 'Re-sync all approved broker account links?'),
        confirmLabel: bulkLabel, run: () => api.post('/api/admin/user-forex-exchanges/sync-bulk', {}),
      });
      if (result) toast(L('Đã gửi yêu cầu đồng bộ hàng loạt.', 'Bulk sync requested.'));
    }
    if (e.target.closest('[data-adv]')) {
      const v = await formDialog({
        title: L('Lọc tài khoản sàn', 'Filter broker accounts'), size: 'sm',
        fields: [
          { name: 'status', label: L('Trạng thái', 'Status'), type: 'select', options: [['', L('Tất cả trạng thái', 'All statuses')], ...Object.entries(FX_STATUS)], value: adv.status },
          { name: 'exchange_id', label: L('Sàn', 'Broker'), type: 'select', options: [['', L('Tất cả các sàn', 'All brokers')], ...exs.map((x) => [x.id, x.name])], value: adv.exchange_id },
          { name: 'created_from', label: L('Tạo từ ngày', 'Created from'), type: 'date', value: adv.created_from },
          { name: 'created_to', label: L('Tạo đến ngày', 'Created through'), type: 'date', value: adv.created_to },
        ],
        submitLabel: L('Áp dụng bộ lọc', 'Apply filters'),
      });
      if (v) { Object.assign(adv, v); table.state.page = 1; table.reload(); }
    }
  });
}

// ================================================================================================ /admin/referrals (+ /[userId])
export async function referrals(ctx) {
  const { el } = ctx;
  el.innerHTML = `${pageHeader({ title: L('Thưởng Giới Thiệu Khách', 'Customer Referral Rewards'), desc: L('Theo dõi khách được giới thiệu và quản lý thưởng của từng người giới thiệu.', 'Track referred customers and manage rewards for each referrer.') })}<div data-table></div>`;
  new DataTable($('[data-table]', el), {
    id: 'referrals', exportName: 'referrals', search: { placeholder: L('Tìm theo email, tên hoặc UID…', 'Search by email, name or UID…') },
    filters: [{ key: 'sort_by', label: L('Sắp xếp theo', 'Sort by'), options: [['created_at', L('Sắp xếp: Ngày tạo', 'Sort by: Creation date')], ['email', L('Sắp xếp: Email', 'Sort by: Email')]], value: 'created_at' }, { key: 'sort_direction', label: L('Thứ tự', 'Sort order'), options: [['desc', L('Thứ tự: Giảm dần', 'Order: Descending')], ['asc', L('Thứ tự: Tăng dần', 'Order: Ascending')]], value: 'desc' }],
    fetch: async (s) => { const r = await api.get('/api/admin/referrals/users-with-referrals', { page: s.page, per_page: s.perPage, search: s.q, ...s.filters }); if (!r.ok) return { error: errText(r, L) }; const l = listOf(r, 'users'); return { rows: l.rows, total: l.total, lastPage: l.lastPage }; },
    columns: [
      { key: 'user', label: L('Khách hàng', 'Customer'), render: (u) => userCell(u, `<span class="ad-xs ad-dim">UID: ${esc(u.uid)}</span>`), csv: (u) => u.name },
      { key: 'email', label: 'Email' },
      { key: 'referrals_count', label: L('Số khách được giới thiệu', 'Referred Customers'), cls: 'c-num' },
      { key: 'actions', label: L('Thao tác', 'Actions'), cls: 'c-act', render: (u) => `<a class="ad-btn-2 is-xs" href="${adminHref('/admin/referrals/' + u.id)}" data-nav>${L('Xem chi tiết', 'View Details')}</a>` },
    ],
    rowClick: (u) => ctx.nav('/admin/referrals/' + u.id),
  });
}
export async function referralDetail(ctx) {
  const { el, params } = ctx; const id = params.userId;
  const draw = async () => {
    const r = await api.get(`/api/admin/referrals/user/${id}/details`);
    if (!r.ok) { el.innerHTML = pageHeader({ title: L('Chi tiết giới thiệu', 'Referral Details'), crumb: { href: adminHref('/admin/referrals'), label: L('Về danh sách giới thiệu', 'Back to Referrals') } }) + `<div class="ad-card">${errorBox(errText(r, L))}</div>`; return; }
    const d = r.data; const s = d.summary;
    el.innerHTML = `${pageHeader({ title: L('Chi tiết giới thiệu', 'Referral Details'), desc: `${esc(userName(d.user))} · ${esc(d.user.email)}`, crumb: { href: adminHref('/admin/referrals'), label: L('Về danh sách giới thiệu', 'Back to Referrals') } })}
    <div class="ad-stack"><div class="ad-grid ad-g5 keep2">${kpi({ label: L('Tổng khách được giới thiệu', 'Total Referred'), value: fmt.num(s.total_referred), ic: 'users' })}${kpi({ label: L('Tổng khối lượng giao dịch', 'Total Trading Volume'), value: '$' + fmt.compact(s.total_volume), ic: 'chart' })}${kpi({ label: L('Tổng tiền thưởng', 'Total Rewards'), value: `${fmt.money(s.total_reward_cents)}<small>USDT</small>`, ic: 'gift' })}${kpi({ label: L('Thưởng đã nhận', 'Claimed Rewards'), value: `${fmt.money(s.claimed_cents)}<small>USDT</small>`, ic: 'checkCircle', tn: 'ok' })}${kpi({ label: L('Thưởng chờ nhận', 'Pending Rewards'), value: `${fmt.money(s.pending_cents)}<small>USDT</small>`, ic: 'clock', tn: 'warn' })}</div>
    ${card({ title: L('Cấu hình thưởng giới thiệu', 'Referral Reward Settings'), sub: L('Thiết lập mức thưởng riêng cho khách này.', 'Set referral rewards for this customer.'), actions: `${d.config.is_default ? `<span class="ad-tag">${L('Đang dùng mặc định', 'Using defaults')}</span>` : ''}<button type="button" class="ad-btn-2 is-sm" data-edit>${icon('pencil')}${L('Chỉnh sửa', 'Edit')}</button>`, body: `<dl class="ad-kv"><dt>${L('Thưởng mỗi triệu khối lượng (USDT)', 'Reward per Million (USDT)')}</dt><dd class="ad-num">${d.config.reward_per_million}</dd><dt>${L('Khối lượng tối đa (triệu)', 'Max Volume (Millions)')}</dt><dd class="ad-num">${d.config.max_volume_millions}</dd></dl>` })}
    <section><h2 class="ad-sec-t" style="margin-bottom:.75rem">${L('Khách được giới thiệu', 'Referred Customers')}</h2><div data-t></div></section></div>`;
    new DataTable($('[data-t]', el), { id: 'ref-users', client: true, exportName: 'referred-users', columnChooser: false, fetch: async () => ({ rows: d.referred }), columns: [{ key: 'name', label: L('Khách hàng', 'Customer'), render: (u) => `${esc(u.name)}<br><span class="ad-xs ad-dim">UID ${esc(u.uid)}</span>` }, { key: 'joined_at', label: L('Ngày tham gia', 'Joined Date'), sort: true, render: (u) => date(u.joined_at) }, { key: 'volume', label: L('Khối lượng giao dịch', 'Trading Volume'), cls: 'c-num', sort: true, render: (u) => '$' + fmt.compact(u.volume) }, { key: 'reward_cents', label: L('Tiền thưởng', 'Reward'), cls: 'c-num', sort: true, render: (u) => fmt.money(u.reward_cents) }] });
    $('[data-edit]', el).onclick = async () => { const v = await formDialog({ title: L('Cấu hình thưởng giới thiệu', 'Referral Reward Settings'), size: 'sm', grid: false, fields: [{ name: 'reward_per_million', label: L('Thưởng mỗi triệu khối lượng (USDT)', 'Reward per Million (USDT)'), type: 'number', min: 0, required: true, hint: L('Số USDT thưởng cho mỗi triệu khối lượng giao dịch.', 'Reward in USDT per million of trading volume.'), value: d.config.reward_per_million }, { name: 'max_volume_millions', label: L('Khối lượng tối đa (triệu)', 'Max Volume (Millions)'), type: 'number', min: 0, required: true, hint: L('Giới hạn khối lượng dùng để tính thưởng, tính theo triệu.', 'Maximum volume used to calculate rewards, in millions.'), value: d.config.max_volume_millions }], submitLabel: L('Lưu', 'Save'), onSubmit: (v) => api.put(`/api/admin/referrals/user/${id}/config`, v) }); if (v) { toast(L('Đã lưu cấu hình thưởng', 'Reward settings saved')); draw(); } };
  };
  await draw();
}

// ================================================================================================ /admin/tickets (+ /[id])
const TK_ST = { open: [L('Chờ trả lời', 'Awaiting reply'), 'warn'], pending: [L('Chờ khách', 'Awaiting customer'), 'info'], closed: [L('Đã xong', 'Closed'), 'muted'] };
const TK_CAT = { general: L('Chung', 'General'), account: L('Tài khoản', 'Account'), withdraw: L('Rút tiền', 'Withdrawals'), rebate: L('Hoàn phí', 'Rebates'), wallet_verify: L('Xác minh ví', 'Wallet verification') };
export async function tickets(ctx) {
  const { el } = ctx;
  el.innerHTML = `${pageHeader({ title: L('Hỗ trợ trực tuyến', 'Online support'), actions: `<a class="ad-btn-2" data-nav href="${adminHref('/admin/announcements')}">${icon('bell')}${L('Thông báo tổng', 'Announcements')}</a>` })}<div data-table class="sc-admin-inbox"></div>`;
  const table = new DataTable($('[data-table]', el), {
    id: 'tickets', exportName: 'tickets', columnChooser: false, search: { placeholder: L('Tiêu đề, email, #id', 'Subject, e-mail, #id') },
    tabs: { key: 'status', items: [['', L('Tất cả', 'All')], ['unread', L('Chưa đọc', 'Unread')], ['open', L('Chờ trả lời', 'Awaiting reply')], ['pending', L('Chờ khách', 'Awaiting customer')], ['closed', L('Đã xong', 'Closed')]], value: '' },
    filters: [{ key: 'category', label: L('Chủ đề', 'Topic'), options: [['', L('Mọi chủ đề', 'All topics')], ...Object.entries(TK_CAT)] }],
    toolbarRight: `<button type="button" class="ad-btn-2 is-sm" data-reload>${icon('refresh')}</button>`,
    empty: L('Không có ticket nào.', 'No tickets.'),
    fetch: async (s) => { const r = await api.get('/api/admin/tickets', { page: s.page, per_page: s.perPage, status: s.tab === 'unread' ? '' : s.tab, unread: s.tab === 'unread' ? '1' : '', category: s.filters.category, q: s.q }); if (!r.ok) return { error: errText(r, L) }; const l = listOf(r, 'tickets'); return { rows: l.rows, total: l.total, lastPage: l.lastPage }; },
    columns: [
      { key: 'subject', cls: 'sc-inbox-subject', label: L('Cuộc trò chuyện', 'Conversation'), nohide: true, render: (t) => `<a class="ad-link ad-b" data-nav href="${adminHref('/admin/tickets/' + t.id)}">#${t.id} · ${esc(t.subject)}</a> ${t.unread ? badge('new', L('Tin mới', 'New'), 'info') : ''}<p class="ad-xs ad-muted ad-trunc" style="max-width:28rem">${esc(t.last_message?.content || (t.last_content === '' ? L('Tệp đính kèm', 'Attachment') : ''))}</p>` },
      { key: 'user', cls: 'sc-inbox-person', label: L('Khách', 'Customer'), render: (t) => `<span class="ad-sm">${esc(userName(t.user))}</span><br><span class="ad-xs ad-muted">${esc(t.user && t.user.email)}</span>`, csv: (t) => t.user && t.user.email },
      { key: 'category', cls: 'sc-inbox-category', label: L('Chủ đề', 'Topic'), render: (t) => tag(TK_CAT[t.category] || t.category), csv: (t) => t.category },
      { key: 'status', cls: 'sc-inbox-state', label: L('Trạng thái', 'Status'), render: (t) => badge(t.status, TK_ST[t.status][0], TK_ST[t.status][1]), csv: (t) => t.status },
      { key: 'updated_at', cls: 'sc-inbox-time', label: L('Thời gian', 'Time'), render: (t) => `<span class="ad-xs ad-nowrap" title="${dateTime(t.updated_at)}">${rel(t.updated_at)}</span>` },
    ],
    rowClick: (t) => ctx.nav('/admin/tickets/' + t.id),
  });
  el.addEventListener('click', (e) => { if (e.target.closest('[data-reload]')) table.reload(); });
  ctx.onCleanup(watchSupport(() => {
    if (!el.contains(document.activeElement)) return table.reload();
  }, { ms: 12000 }));
}
export async function ticketDetail(ctx) {
  const { el, params } = ctx;
  const endpoint = `/api/admin/tickets/${params.id}`;
  let alive = true, busy = false, ticket;
  ctx.onCleanup(() => { alive = false; });
  const who = m => m.author === 'staff' ? m.name || 'BackComTrader' : m.author === 'system' ? L('Hệ thống', 'System') : L('Khách', 'Customer');
  const statusChip = t => badge(t.status, TK_ST[t.status][0], TK_ST[t.status][1]);
  const bubble = (m, i, list) => `<div class="ad-msg ${m.author === 'staff' ? 'me' : m.author === 'system' ? 'sys' : 'cust'}"><div class="ad-msg-h"><span>${esc(who(m))}</span><time datetime="${esc(m.created_at)}">${dateTime(m.created_at)}</time></div>${m.content ? `<p class="sc-text">${esc(m.content)}</p>` : ''}${messageFiles(m, esc, i >= list.length - 4)}</div>`;
  const draw = (t) => {
    const wr = t.wallet_review;
    ctx.setTitle(`#${t.id} ${t.subject}`);
    el.innerHTML = `${pageHeader({ title: `#${t.id} · ${t.subject}`, badge: ` <span data-sc-chip>${statusChip(t)}</span>`, desc: `${esc(TK_CAT[t.category] || t.category)} · ${dateTime(t.created_at)}`, crumb: { href: adminHref('/admin/tickets'), label: L('Hộp thư hỗ trợ', 'Support inbox') } })}
    <div class="ad-split sc-admin"><div class="ad-stack g4"><section class="ad-card pad sc-panel"><div class="ad-thread sc-thread" role="log" tabindex="0" aria-label="${L('Lịch sử tin nhắn', 'Message history')}"></div>
    <button type="button" class="ad-btn-2 is-sm sc-latest" data-sc-latest hidden>${L('Xem tin nhắn mới ↓', 'View newest messages ↓')}</button>
    <p class="sc-status" data-sc-status role="status"></p>
    <form data-reply class="ad-stack g3 sc-admin-reply"><textarea class="ad-textarea" name="content" maxlength="5000" rows="2" aria-label="${L('Trả lời khách', 'Reply to customer')}" placeholder="${L('Trả lời khách…', 'Reply to the customer…')}"></textarea><div class="ad-row sb"><label class="ad-check"><input type="checkbox" name="close"> ${L('Đóng sau khi gửi', 'Close after sending')}</label><button type="submit" class="ad-btn" data-send disabled>${icon('send')}<span>${L('Gửi', 'Send')}</span></button></div></form></section></div>
    <aside class="ad-side-panel ad-stack g4">${card({ title: L('Khách', 'Customer'), body: `${userCell(t.user)}<a class="ad-link ad-xs" style="display:inline-block;margin-top:.75rem" href="${adminHref('/admin/users?q=' + encodeURIComponent(t.user.email))}" data-nav>${L('Mở hồ sơ khách →', 'Open customer →')}</a>` })}
    ${wr ? card({ title: L('Ví cần xác minh', 'Wallet to verify'), body: `<dl class="ad-kv"><dt>${L('Mạng', 'Network')}</dt><dd>${esc(wr.network)}</dd><dt>${L('Địa chỉ', 'Address')}</dt><dd class="ad-mono">${esc(shortAddr(wr.address, 8, 6))}</dd><dt>${L('Trạng thái', 'Status')}</dt><dd>${badge(wr.status, { awaiting_video: L('Chờ khách quay', 'Awaiting video'), pending: L('Chờ duyệt video', 'Video awaiting review'), approved: L('Đã duyệt', 'Approved'), rejected: L('Đã từ chối', 'Rejected'), expired: L('Bỏ dở', 'Abandoned') }[wr.status])}</dd></dl><a class="ad-btn-2 is-sm" style="margin-top:.875rem" href="${adminHref('/admin/wallet-reviews')}" data-nav>${icon('shieldCheck')}${L('Mở trang Duyệt Ví', 'Open Wallet Reviews')}</a>` }) : t.wallet_review_id ? card({ title: L('Ví cần xác minh', 'Wallet to verify'), body: `<p class="ad-sm ad-muted">${L('Khách đã xoá ví này.', 'The customer deleted this wallet.')}</p>` }) : ''}
    ${card({ title: L('Trạng thái', 'Status'), body: selectHtml('status', Object.entries(TK_ST).map(([k, v]) => [k, v[0]]), t.status, { attrs: 'data-status' }) })}</aside></div>`;
    const form = $('[data-reply]', el); const btn = $('[data-send]', el); const ta = $('textarea', form); const cb = $('[name=close]', form);
    const selector = $('[data-status]', el);
    const validate = () => { btn.disabled = busy || !(ta.value.trim() || files.count); };
    const files = composeAttachments(form, { label: L, change: validate });
    ta.addEventListener('input', validate);
    cb.addEventListener('change', () => { $('span', btn).textContent = cb.checked ? L('Gửi & đóng', 'Send & close') : L('Gửi', 'Send'); });
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (btn.disabled) return;
      busy = true; validate(); files.lock(true); cb.disabled = selector.disabled = true;
      const r = await request('POST', endpoint + '/contents', files.request({ content: ta.value.trim(), close: cb.checked }));
      if (!alive) return;
      busy = false; files.lock(false); cb.disabled = selector.disabled = false;
      const status = $('[data-sc-status]', el);
      if (r.ok) {
        status.textContent = '';
        ta.value = ''; files.clear(); cb.checked = false; cb.dispatchEvent(new Event('change'));
        if (r.data?.id) apply(r.data, true); else await load();
        ctx.refreshCounts();
      } else status.textContent = supportSendError(r, L);
      validate();
    });
    selector.addEventListener('change', async e => {
      if (busy) return;
      busy = true; selector.disabled = true; validate();
      const r = await api.put(endpoint, { status: e.target.value });
      if (!alive) return;
      busy = false; selector.disabled = false; validate();
      if (r.ok && r.data?.id) apply(r.data);
      else if (r.ok) await load();
      else { selector.value = ticket.status; toastErr(r); }
    });
    const latest = $('[data-sc-latest]', el);
    latest.onclick = () => {
      const thread = $('.sc-thread', el);
      thread.scrollTop = thread.scrollHeight;
      latest.hidden = true;
    };
  };
  const apply = (next, force = false) => {
    if (!ticket) draw(next);
    const thread = $('.sc-thread', el);
    const latest = $('[data-sc-latest]', el);
    const bottom = !ticket || thread.scrollHeight - thread.scrollTop - thread.clientHeight < 80;
    const seen = new Set(ticket?.messages.map(m => m.id));
    const additions = next.messages.filter(m => !seen.has(m.id));
    if (additions.length) thread.insertAdjacentHTML('beforeend', additions.map(bubble).join(''));
    if (bottom || force) latest.click();
    else if (additions.length) latest.hidden = false;
    if (!ticket || ticket.status !== next.status) {
      $('[data-sc-chip]', el).innerHTML = statusChip(next);
      $('[data-status]', el).value = next.status;
    }
    ticket = next;
  };
  const load = async () => {
    if (!alive || busy) return;
    const r = await api.get(endpoint);
    if (!alive || busy) return;
    if (!r.ok) {
      const status = $('[data-sc-status]', el);
      if (status) { status.dataset.offline = '1'; status.textContent = L('Kết nối gián đoạn. Đang thử lại…', 'Connection interrupted. Reconnecting…'); }
      else el.innerHTML = pageHeader({ title: L('Hỗ trợ trực tuyến', 'Online support'), crumb: { href: adminHref('/admin/tickets'), label: L('Hộp thư hỗ trợ', 'Support inbox') } }) + `<div class="ad-card">${errorBox(errText(r, L))}</div>`;
      return;
    }
    const before = ticket?.messages.at(-1)?.id;
    apply(r.data);
    if (!before || before !== r.data.messages.at(-1)?.id) ctx.refreshCounts();
    const status = $('[data-sc-status]', el);
    if (status.dataset.offline) { status.textContent = ''; delete status.dataset.offline; }
  };
  ctx.onCleanup(watchSupport(load));
  await load();
}
