/* Configuration: exchange catalogue (ADM-24) and settings (ADM-65). OWNER: admin-ui. */
import { $, $$, esc, L, adminHref, dateTime, date } from '../core.js';
import { api, listOf, errText } from '../api.js';
import { cryptoOn, supportedNames } from '../venues.js';

// Supported brokers (docs/DECISIONS.md): the catalogue lists only the offered venues (the API filters, ?include_hidden=1
// shows the rest); crypto types, crypto rebate rules and the crypto settings group appear only while crypto is offered.
const TYPE_OPTS = () => (cryptoOn() ? [['crypto', 'Crypto'], ['forex', 'Forex']] : [['forex', 'Forex']]);
import { icon, pageHeader, badge, tag, toast, toastErr, confirm, formDialog, fieldsHtml, readFields, wireFields, showErrors, exLogo, errorBox, loading, empty } from '../ui.js';
import { listPage, formPage, del } from './_kit.js';

export async function exchanges(ctx) {
  const br = await api.get('/api/admin/brokers'); const brokers = br.ok ? listOf(br).rows : [];
  const adv = {};
  const table = listPage(ctx, { title: 'Exchanges', desc: L(`Sàn khách được kết nối. BackComTrader hiện chỉ hỗ trợ ${supportedNames().join(', ')}; các sàn khác đang ẩn.`, `Brokers customers can connect. BackComTrader currently supports only ${supportedNames().join(', ')}; other venues are hidden.`), actions: `<a class="ad-btn is-sm" href="${adminHref('/admin/exchanges/add')}" data-nav>${icon('plus')}Add Exchange</a>`, api: '/api/admin/exchanges', key: 'exchanges', mapQuery: () => adv,
    table: { id: 'exchanges', exportName: 'exchanges', search: { placeholder: 'Search exchanges...' }, toolbarRight: `<button type="button" class="ad-btn-2 is-sm" data-adv>${icon('filter')} Filter</button>`,
      columns: [
        { key: 'name', label: 'Exchange', nohide: true, sort: true, render: (e) => `<div class="ad-cell-ex">${exLogo(e.name, e.logo)}<div><b style="color:var(--ad-text)">${esc(e.name)}</b><br><span class="ad-xs ad-muted">#${e.id}</span></div></div>` },
        { key: 'broker', label: 'Broker', render: (e) => esc(e.broker || '—') }, { key: 'broker_type', label: 'Type', render: (e) => tag(e.broker_type) },
        { key: 'status', label: 'Status', sort: true, render: (e) => `<button type="button" data-act="toggle" title="${L('Bấm để đổi trạng thái', 'Click to toggle')}">${badge(e.status)}</button>` },
        { key: 'auto_cashback_rate', label: 'Auto Cashback', cls: 'c-num', render: (e) => (e.auto_cashback_rate == null ? '—' : e.auto_cashback_rate + '%') }, { key: 'auto_profit_rate', label: 'Auto Profit', cls: 'c-num', render: (e) => (e.auto_profit_rate == null ? '—' : e.auto_profit_rate + '%') },
        { key: 'manual_cashback_rate', label: 'Manual Cashback', cls: 'c-num', render: (e) => (e.manual_cashback_rate == null ? '—' : e.manual_cashback_rate + '%') }, { key: 'manual_profit_rate', label: 'Manual Profit', cls: 'c-num', render: (e) => (e.manual_profit_rate == null ? '—' : e.manual_profit_rate + '%') },
        { key: 'actions', label: 'Actions', cls: 'c-act', nohide: true, render: (e) => `<div class="ad-acts"><a class="ad-act" href="${adminHref('/admin/exchanges/edit/' + e.id)}" data-nav title="Edit">${icon('pencil')}</a><button type="button" class="ad-act err" data-act="del" title="Delete">${icon('trash')}</button></div>` },
      ],
      onAction: {
        toggle: async (e, b, t) => { const to = e.status === 'active' ? 'inactive' : 'active'; if (!(await confirm({ title: L(`Đổi ${e.name} sang ${to}?`, `Set ${e.name} to ${to}?`), desc: to === 'inactive' ? L('Khách sẽ không kết nối mới được với sàn này.', 'Customers will not be able to link this exchange.') : '', tone: to === 'inactive' ? 'danger' : 'ok', confirmLabel: L('Đổi trạng thái', 'Change status'), run: () => api.patch(`/api/admin/exchanges/${e.id}/status`, { status: to }) }))) return; toast(L('Đã đổi trạng thái', 'Status changed')); t.reload(); },
        del: (e) => del(`/api/admin/exchanges/${e.id}`, e.name, () => table.reload()),
      } } });
  ctx.el.addEventListener('click', async (ev) => {
    if (!ev.target.closest('[data-adv]')) return;
    const v = await formDialog({ title: 'Filter', fields: [{ name: 'broker_id', label: 'Broker', type: 'select', options: [['', 'All'], ...brokers.map((b) => [b.id, b.name])] }, { name: 'status', label: 'Status', type: 'select', options: [['', 'All'], ['active', 'Active'], ['inactive', 'Inactive']] }, { name: 'broker_type', label: 'Broker Type', type: 'select', options: [['', 'All'], ...TYPE_OPTS()] }, { name: 'sort_by', label: 'Sort By', type: 'select', options: [['id', 'ID'], ['name', 'Name'], ['created_at', 'Created At']] }, { name: 'sort_direction', label: 'Sort Direction', type: 'select', options: [['asc', 'Ascending'], ['desc', 'Descending']] }, { name: 'created_from', label: 'Created From', type: 'date' }, { name: 'created_to', label: 'Created To', type: 'date' }, { name: 'per_page', label: 'Items Per Page', type: 'select', options: [['15', '15'], ['30', '30'], ['50', '50']] }], values: { ...adv, per_page: String(table.state.perPage) }, submitLabel: 'Apply Filters' });
    if (v) { const { per_page, ...rest } = v; Object.keys(adv).forEach((k) => delete adv[k]); Object.entries(rest).forEach(([k, x]) => { if (x) adv[k] = x; }); table.state.perPage = +per_page; table.state.page = 1; table.reload(); }
  });
}
export async function exchangeForm(ctx) {
  const id = ctx.params.id; const br = await api.get('/api/admin/brokers'); const brokers = br.ok ? listOf(br).rows : [];
  const pct = (name, label) => ({ name, label, type: 'number', min: 0, max: 100, hint: '%' });
  await formPage(ctx, { title: id ? 'Edit Exchange' : 'Add Exchange', crumb: { href: adminHref('/admin/exchanges'), label: 'Exchanges' }, submitLabel: id ? 'Save Changes' : 'Add Exchange',
    // Rebate rules (server/lib/rebates.mjs) are edited as rr_* fields and sent back as one rebate_rules object, so an
    // exchange created here credits wallets on affiliate import (without them backcom_pct would be 0 = nothing credited).
    load: id ? async () => { const r = await api.get(`/api/admin/exchanges/${id}`); if (r.ok && r.data) { const R = r.data.rules || {}; r.data = { ...r.data, payout_mode: R.mode || r.data.payout_mode || (r.data.broker_type === 'forex' ? 'import' : 'approve'), rr_backcom_pct: R.backcom_pct, rr_exchange_pct: R.exchange_pct, rr_commission_pct: R.commission_pct, rr_ib_share_pct: R.ib_share_pct, rr_per_lot_usd: R.per_lot_usd }; } return r; }
      : async () => ({ status: 'active', broker_type: cryptoOn() ? 'crypto' : 'forex', allow_connect: true, payout_mode: cryptoOn() ? 'approve' : 'import', rr_backcom_pct: 100, rr_exchange_pct: 0, rr_commission_pct: 100, rr_ib_share_pct: 100 }),
    sections: [
      { title: L('Thông tin sàn', 'Exchange'), fields: [{ name: 'name', label: 'Name', required: true, maxLen: 255 }, { name: 'broker_id', label: 'Broker', type: 'select', options: [['', '—'], ...brokers.map((b) => [b.id, b.name])] }, { name: 'broker_type', label: 'Broker Type', type: 'select', options: TYPE_OPTS() }, { name: 'status', label: 'Status', type: 'select', options: [['active', 'Active'], ['inactive', 'Inactive']] }, { name: 'allow_connect', label: L('Cho phép khách kết nối', 'Allow customers to connect'), type: 'switch' }, { name: 'logo', label: 'Logo URL', type: 'url' }, { name: 'description', label: 'Description', type: 'textarea', maxLen: 5000, rows: 3, span: 2 }] },
      { title: L('Tỷ lệ hoàn', 'Rates'), fields: [pct('auto_cashback_rate', 'Auto Cashback'), pct('auto_profit_rate', 'Auto Profit'), pct('manual_cashback_rate', 'Manual Cashback'), pct('manual_profit_rate', 'Manual Profit'), { name: 'payout_mode', label: L('Chế độ chi trả', 'Payout mode'), type: 'select', options: [['approve', L('API · duyệt rồi cộng ví', 'API · approve then credit')], ['auto', L('API · tự ghi (sàn tự hoàn)', 'API · record only (exchange pays)')], ['import', L('Import tay', 'Manual import')], ['api', 'Forex API']] }] },
      { title: L('Quy tắc hoàn phí', 'Rebate rules'), fields: [...(cryptoOn() ? [pct('rr_backcom_pct', L('Crypto · % BackComTrader trả khách', 'Crypto · % BackComTrader pays')), pct('rr_exchange_pct', L('Crypto · % sàn tự hoàn', 'Crypto · % the exchange pays')), pct('rr_commission_pct', L('Crypto · hoa hồng sàn trả ta (% phí)', 'Crypto · our commission (% of fees)'))] : []), pct('rr_ib_share_pct', L('Forex · % hoa hồng IB trả khách', 'Forex · % of IB commission paid')), { name: 'rr_per_lot_usd', label: L('Forex · USD / lot (tuỳ chọn)', 'Forex · USD per lot (optional)'), type: 'number', min: 0, max: 1000 }] },
      { title: L('Kết nối', 'Connection'), fields: [{ name: 'referral_link', label: L('Link giới thiệu', 'Referral link'), type: 'url', span: 2 }, { name: 'connection_fields', label: 'connection_fields (JSON)', type: 'json', rows: 4, span: 2, hint: L('Các ô khách phải điền khi kết nối, ví dụ [{"key":"uid","label":"UID"}]', 'Fields customers fill when linking, e.g. [{"key":"uid","label":"UID"}]') }] },
    ],
    transform: (v) => {
      const o = { ...v, connection_fields: v.connection_fields || [] };
      const n = (k) => (o[k] === '' || o[k] === null || o[k] === undefined || !Number.isFinite(Number(o[k])) ? null : Number(o[k]));
      const forex = o.broker_type === 'forex';
      const rules = forex ? { kind: 'forex', ib_share_pct: n('rr_ib_share_pct') ?? 100, per_lot_usd: n('rr_per_lot_usd') } : { kind: 'crypto', backcom_pct: n('rr_backcom_pct') ?? 0, exchange_pct: n('rr_exchange_pct') ?? 0, commission_pct: n('rr_commission_pct') || 100 };
      if (['approve', 'auto', 'import'].includes(o.payout_mode)) rules.mode = o.payout_mode;
      if (!forex) rules.total_pct = rules.backcom_pct + rules.exchange_pct;
      for (const k of Object.keys(o)) if (k.startsWith('rr_')) delete o[k];
      return { ...o, rebate_rules: rules };
    },
    save: (v) => (id ? api.put(`/api/admin/exchanges/${id}`, v) : api.post('/api/admin/exchanges', v)), onSaved: () => ctx.nav('/admin/exchanges') });
}

// ================================================================================================ /admin/settings
const GROUPS = [['withdraw', L('Rút tiền', 'Withdrawals'), 'banknotes'], ...(cryptoOn() ? [['crypto', L('Hoàn phí crypto', 'Crypto rebates'), 'coins']] : []), ['rewards', L('Thưởng', 'Rewards'), 'gift'], ['telegram', 'Telegram', 'send'], ['system', L('Cảnh báo hệ thống', 'System alerts'), 'alert'], ['general', L('Thông tin chung', 'General'), 'cog']];
const LABELS = { max_pending_per_user: L('Số lệnh chờ tối đa mỗi khách', 'Max pending requests per customer'), max_per_request: L('Tối đa mỗi lệnh (USDT)', 'Max per request (USDT)'), max_per_24h: L('Tối đa trong 24 giờ (USDT)', 'Max per 24 h (USDT)'), only_connected_uid: L('Chỉ rút về UID đã kết nối', 'Only to a connected exchange UID'), enabled: L('Bật', 'Enabled'), from_amount: L('Từ số tiền (USDT)', 'From amount (USDT)'), from_risk_score: L('Từ điểm rủi ro', 'From risk score'), max_video_mb: L('Video tối đa (MB, 5–100)', 'Max video (MB, 5–100)'), max_seconds: L('Thời lượng tối đa (giây)', 'Max length (seconds)'), retention_days: L('Số ngày lưu video', 'Video retention (days)'), max_streak: L('Chuỗi tối đa', 'Max streak'), reward_per_million: L('USDT mỗi 1 triệu volume', 'USDT per 1M volume'), max_volume_millions: L('Volume tối đa (triệu)', 'Max volume (millions)'), min_volume_usd: L('Volume tối thiểu (USD)', 'Min volume (USD)'), normal: L('Thường', 'Normal'), top: 'Top', cpu_warn: 'CPU warn %', cpu_error: 'CPU error %', ram_warn: 'RAM warn %', ram_error: 'RAM error %', disk_warn: L('Đĩa warn %', 'Disk warn %'), disk_error: L('Đĩa error %', 'Disk error %'), db_slow_ms: L('DB chậm (ms)', 'DB slow (ms)'), app_name: L('Tên ứng dụng', 'App name'), default_locale: L('Ngôn ngữ mặc định', 'Default locale'), mail_from_name: L('Tên người gửi', 'Sender name'), mail_from: L('Email gửi', 'Sender e-mail'), main_chat: L('Nhóm chính', 'Main chat'), community_group: L('Nhóm cộng đồng', 'Community group'), monday_time: L('Giờ tổng kết Thứ Hai', 'Monday run time') };
const flat = (v) => v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((x) => x === null || ['string', 'number', 'boolean'].includes(typeof x));
function fieldsFor(s) {
  if (!flat(s.value)) return [{ name: '__json', label: 'JSON', type: 'json', rows: Math.min(16, JSON.stringify(s.value, null, 2).split('\n').length + 1), span: 2 }];
  return Object.entries(s.value).map(([k, v]) => (typeof v === 'boolean' ? { name: k, label: LABELS[k] || k, type: 'switch' } : typeof v === 'number' ? { name: k, label: LABELS[k] || k, type: 'number', min: 0 } : { name: k, label: LABELS[k] || k, type: k.includes('mail') && k !== 'mail_from_name' ? 'email' : 'text' }));
}
export async function settings(ctx) {
  const { el, query } = ctx; let group = query.get('g') || 'withdraw'; let list = [];
  el.innerHTML = `${pageHeader({ title: L('Cài Đặt', 'Settings'), desc: L('Chỉnh có hiệu lực trong vòng 30 giây, không cần deploy. Mỗi lần lưu được ghi vào nhật ký admin. Khoá API, token và mật khẩu không nằm ở đây.', 'Changes take effect within 30 seconds, no deploy needed. Every save is written to the admin audit log. API keys, tokens and passwords are not here.'), actions: `<a class="ad-btn-2 is-sm" href="${adminHref('/admin/integrations')}" data-nav>${icon('key')}${L('Tích Hợp & Khoá', 'Integrations & Keys')}</a>` })}
  <div class="ad-grid" style="grid-template-columns:minmax(12rem,15rem) minmax(0,1fr);align-items:start" data-wrap><nav class="ad-card" style="padding:.5rem;position:sticky;top:5rem" aria-label="${L('Nhóm cài đặt', 'Settings groups')}"><p class="ad-nav-gh" style="padding:.5rem .5rem .375rem">${L('Nhóm cài đặt', 'Settings groups')}</p><div data-groups></div></nav><div class="ad-stack g4" data-cards>${loading(6)}</div></div>`;
  if (matchMedia('(max-width: 767px)').matches) $('[data-wrap]', el).style.gridTemplateColumns = 'minmax(0,1fr)';
  const paintGroups = () => { $('[data-groups]', el).innerHTML = GROUPS.map(([k, l, ic]) => `<button type="button" class="ad-nav-a ${k === group ? 'is-active' : ''}" data-g="${k}">${icon(ic)}<span>${esc(l)}</span><span class="ad-nav-cnt" style="background:var(--ad-card-2);color:var(--ad-muted)">${list.filter((s) => s.group === k).length}</span></button>`).join(''); };
  const paintCards = () => {
    const rows = list.filter((s) => s.group === group);
    $('[data-cards]', el).innerHTML = rows.length ? rows.map((s) => `<section class="ad-card" data-key="${esc(s.key)}"><header class="ad-card-h bb"><div><h2 class="ad-card-t">${esc(L(s.label, s.key))} <span class="ad-tag ad-mono">${esc(s.key)}</span></h2><p class="ad-card-s">${s.description ? esc(s.description) + ' · ' : ''}${s.is_default ? L('Đang dùng mặc định', 'Using the default') : L(`Đã chỉnh · ${esc(s.updated_by || '')} · ${dateTime(s.updated_at)}`, `Changed · ${esc(s.updated_by || '')} · ${dateTime(s.updated_at)}`)}</p></div>${s.is_default ? '' : `<span class="ad-badge t-gold nodot">${L('Đã chỉnh', 'Changed')}</span>`}</header><form class="ad-fgrid" style="padding:1.25rem" novalidate>${fieldsHtml(fieldsFor(s), flat(s.value) ? s.value : { __json: s.value })}</form><footer class="ad-card-f ad-row" style="justify-content:flex-end"><span class="ad-xs ad-warn" data-chg hidden style="margin-right:auto;color:var(--ad-warn)">${L('Có thay đổi chưa lưu', 'Unsaved changes')}</span>${s.is_default ? '' : `<button type="button" class="ad-btn-ghost is-sm" data-reset>${L('Về mặc định', 'Reset to default')}</button>`}<button type="button" class="ad-btn-2 is-sm" data-undo>${L('Huỷ thay đổi', 'Discard changes')}</button><button type="button" class="ad-btn is-sm" data-save>${icon('check')}${L('Lưu', 'Save')}</button></footer></section>`).join('') : `<div class="ad-card">${empty(L('Nhóm này chưa có cài đặt.', 'No settings in this group.'), 'cog')}</div>`;
    $$('[data-key] form', el).forEach((f) => { wireFields(f); f.addEventListener('input', () => { $('[data-chg]', f.closest('[data-key]')).hidden = false; }); f.addEventListener('change', () => { $('[data-chg]', f.closest('[data-key]')).hidden = false; }); });
  };
  const load = async () => { const r = await api.get('/api/admin/settings'); if (!ctx.alive()) return; if (!r.ok) { $('[data-cards]', el).innerHTML = `<div class="ad-card">${errorBox(errText(r, L))}</div>`; return; } list = r.data.settings || listOf(r).rows; paintGroups(); paintCards(); };
  el.addEventListener('click', async (e) => {
    const g = e.target.closest('[data-g]'); if (g) { group = g.dataset.g; history.replaceState({}, '', location.pathname + '?g=' + group); paintGroups(); paintCards(); return; }
    const sec = e.target.closest('[data-key]'); if (!sec) return; const s = list.find((x) => x.key === sec.dataset.key);
    if (e.target.closest('[data-undo]')) { paintCards(); return; }
    if (e.target.closest('[data-reset]')) { if (await confirm({ title: L('Về mặc định?', 'Reset to default?'), desc: L(`Đặt <b>${esc(s.key)}</b> về giá trị mặc định. Có hiệu lực trong 30 giây.`, `Reset <b>${esc(s.key)}</b> to its default. Takes effect within 30 seconds.`), tone: 'danger', confirmLabel: L('Về mặc định', 'Reset'), run: () => api.del('/api/admin/settings', { key: s.key }) })) { toast(L('Đã về mặc định', 'Reset to default')); load(); } return; }
    if (e.target.closest('[data-save]')) {
      const f = $('form', sec); const { values, ok } = readFields(f, fieldsFor(s)); if (!ok) return;
      const value = flat(s.value) ? values : values.__json;
      if (s.key === 'withdraw.networks' && Array.isArray(value) && value.some((n) => +n.fee >= +n.min)) { showErrors(f, { __json: L('Phí phải nhỏ hơn mức rút tối thiểu ở mọi mạng', 'The fee must be lower than the minimum on every network') }); return; }
      if (s.key === 'withdraw.review' && (value.max_video_mb < 5 || value.max_video_mb > 100)) { showErrors(f, { max_video_mb: '5–100 MB' }); return; }
      const r = await api.put('/api/admin/settings', { key: s.key, value }); if (!r.ok) return toastErr(r);
      toast(L('Đã lưu — có hiệu lực trong 30 giây', 'Saved — takes effect within 30 seconds')); load();
    }
  });
  load();
}
