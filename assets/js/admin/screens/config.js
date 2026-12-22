/* Configuration: exchange catalogue (ADM-24) and settings (ADM-65). OWNER: admin-ui. */
import { $, $$, esc, L, lang, adminHref, dateTime, date, fmt } from '../core.js';
import { api, listOf, errText } from '../api.js';
import { cryptoOn, supportedNames } from '../venues.js';

// Supported brokers (docs/DECISIONS.md): the catalogue lists only the offered venues (the API filters, ?include_hidden=1
// shows the rest); crypto types, crypto rebate rules and the crypto settings group appear only while crypto is offered.
const exchangeType = (value) => ({ forex: 'CFD', crypto: L('Tiền mã hóa', 'Crypto') })[value] || '—';
const TYPE_OPTS = () => (cryptoOn() ? ['crypto', 'forex'] : ['forex']).map((value) => [value, exchangeType(value)]);
const EXCHANGE_STATUS = [['active', L('Đang hoạt động', 'Active')], ['inactive', L('Ngừng hoạt động', 'Inactive')]];
const exchangeStatus = (value) => EXCHANGE_STATUS.find(([key]) => key === value)?.[1] || '—';
const RATE_FIELDS = {
  auto_cashback_rate: L('Hoàn phí tự động', 'Auto Cashback'),
  auto_profit_rate: L('Lợi nhuận tự động', 'Auto Profit'),
  manual_cashback_rate: L('Hoàn phí thủ công', 'Manual Cashback'),
  manual_profit_rate: L('Lợi nhuận thủ công', 'Manual Profit'),
};
import { icon, pageHeader, badge, tag, toast, toastErr, confirm, formDialog, fieldsHtml, readFields, wireFields, showErrors, exLogo, errorBox, loading, empty } from '../ui.js';
import { listPage, formPage, del } from './_kit.js';

export async function exchanges(ctx) {
  const br = await api.get('/api/admin/brokers'); const brokers = br.ok ? listOf(br).rows : [];
  const adv = {};
  const table = listPage(ctx, { title: L('Sàn Giao Dịch', 'Exchanges'), desc: L(`Quản lý các sàn khách có thể kết nối. Danh sách hỗ trợ hiện tại gồm ${supportedNames().join(', ')}.`, `Manage the brokers customers can connect. The currently supported brokers are ${supportedNames().join(', ')}.`), actions: `<a class="ad-btn is-sm" href="${adminHref('/admin/exchanges/add')}" data-nav>${icon('plus')}${L('Thêm sàn giao dịch', 'Add Exchange')}</a>`, api: '/api/admin/exchanges', key: 'exchanges', mapQuery: () => adv,
    table: { id: 'exchanges', exportName: 'exchanges', search: { placeholder: L('Tìm sàn giao dịch…', 'Search exchanges…') }, toolbarRight: `<button type="button" class="ad-btn-2 is-sm" data-adv>${icon('filter')}${L('Bộ lọc', 'Filter')}</button>`,
      columns: [
        { key: 'name', label: L('Sàn giao dịch', 'Exchange'), nohide: true, sort: true, render: (e) => `<div class="ad-cell-ex">${exLogo(e.name, e.logo)}<div><b style="color:var(--ad-text)">${esc(e.name)}</b><br><span class="ad-xs ad-muted">#${e.id}</span></div></div>` },
        { key: 'broker', label: L('Nhà môi giới', 'Broker'), render: (e) => esc(e.broker || '—') }, { key: 'broker_type', label: L('Loại sàn', 'Type'), render: (e) => tag(exchangeType(e.broker_type)) },
        { key: 'status', label: L('Trạng thái', 'Status'), sort: true, render: (e) => `<button type="button" data-act="toggle" title="${L('Bấm để đổi trạng thái', 'Click to toggle')}">${badge(e.status, exchangeStatus(e.status))}</button>` },
        ...Object.entries(RATE_FIELDS).map(([key, label]) => ({ key, label, cls: 'c-num', render: (e) => e[key] == null ? '—' : `${fmt.num(e[key])}%` })),
        { key: 'actions', label: L('Thao tác', 'Actions'), cls: 'c-act', nohide: true, render: (e) => `<div class="ad-acts"><a class="ad-act gold" href="${adminHref('/admin/exchanges/display/' + e.id)}" data-nav data-display-link title="${L('Hiển thị trên website ($/lot, mã đối tác, link)', 'Shown on the website ($/lot, partner code, links)')}" aria-label="${L('Hiển thị trên website', 'Shown on the website')}">${icon('eye')}</a><a class="ad-act" href="${adminHref('/admin/exchanges/edit/' + e.id)}" data-nav title="${L('Chỉnh sửa', 'Edit')}" aria-label="${L('Chỉnh sửa', 'Edit')}">${icon('pencil')}</a><button type="button" class="ad-act err" data-act="del" title="${L('Xóa', 'Delete')}" aria-label="${L('Xóa', 'Delete')}">${icon('trash')}</button></div>` },
      ],
      onAction: {
        toggle: async (e, b, t) => { const to = e.status === 'active' ? 'inactive' : 'active'; if (!(await confirm({ title: to === 'inactive' ? L(`Ngừng hoạt động sàn ${e.name}?`, `Deactivate ${e.name}?`) : L(`Bật lại sàn ${e.name}?`, `Reactivate ${e.name}?`), desc: to === 'inactive' ? L('Khách sẽ không kết nối mới được với sàn này.', 'Customers will not be able to link this exchange.') : '', tone: to === 'inactive' ? 'danger' : 'ok', confirmLabel: L('Đổi trạng thái', 'Change status'), run: () => api.patch(`/api/admin/exchanges/${e.id}/status`, { status: to }) }))) return; toast(L('Đã đổi trạng thái', 'Status changed')); t.reload(); },
        del: (e) => del(`/api/admin/exchanges/${e.id}`, e.name, () => table.reload()),
      } } });
  ctx.el.addEventListener('click', async (ev) => {
    if (!ev.target.closest('[data-adv]')) return;
    const all = ['', L('Tất cả', 'All')];
    const v = await formDialog({ title: L('Bộ lọc sàn giao dịch', 'Exchange Filters'), fields: [
      { name: 'broker_id', label: L('Nhà môi giới', 'Broker'), type: 'select', options: [all, ...brokers.map((b) => [b.id, b.name])] },
      { name: 'status', label: L('Trạng thái', 'Status'), type: 'select', options: [all, ...EXCHANGE_STATUS] },
      { name: 'broker_type', label: L('Loại sàn', 'Broker Type'), type: 'select', options: [all, ...TYPE_OPTS()] },
      { name: 'sort_by', label: L('Sắp xếp theo', 'Sort By'), type: 'select', options: [['id', 'ID'], ['name', L('Tên sàn', 'Name')], ['created_at', L('Ngày tạo', 'Creation date')]] },
      { name: 'sort_direction', label: L('Thứ tự', 'Sort Order'), type: 'select', options: [['asc', L('Tăng dần', 'Ascending')], ['desc', L('Giảm dần', 'Descending')]] },
      { name: 'created_from', label: L('Ngày tạo từ', 'Created From'), type: 'date' },
      { name: 'created_to', label: L('Ngày tạo đến', 'Created To'), type: 'date' },
      { name: 'per_page', label: L('Số dòng mỗi trang', 'Rows Per Page'), type: 'select', options: [['15', '15'], ['30', '30'], ['50', '50']] },
    ], values: { ...adv, per_page: String(table.state.perPage) }, submitLabel: L('Áp dụng bộ lọc', 'Apply Filters') });
    if (v) { const { per_page, ...rest } = v; Object.keys(adv).forEach((k) => delete adv[k]); Object.entries(rest).forEach(([k, x]) => { if (x) adv[k] = x; }); table.state.perPage = +per_page; table.state.page = 1; table.reload(); }
  });
}
export async function exchangeForm(ctx) {
  const id = ctx.params.id; const br = await api.get('/api/admin/brokers'); const brokers = br.ok ? listOf(br).rows : [];
  const pct = (name, label) => ({ name, label, type: 'number', min: 0, max: 100, hint: '%' });
  const dispHref = id ? adminHref('/admin/exchanges/display/' + id) : '';
  await formPage(ctx, { title: id ? L('Chỉnh sửa sàn giao dịch', 'Edit Exchange') : L('Thêm sàn giao dịch', 'Add Exchange'),
    crumb: { href: adminHref('/admin/exchanges'), label: L('Sàn Giao Dịch', 'Exchanges') },
    submitLabel: id ? L('Lưu thay đổi', 'Save Changes') : L('Thêm sàn giao dịch', 'Add Exchange'),
    successLabel: id ? L('Đã lưu thay đổi', 'Changes saved') : L('Đã thêm sàn giao dịch', 'Exchange added'),
    // the website display (homepage Rebate Terminal: $/lot, account types, partner code, signup link) has its own editor
    desc: id ? `${L('Số $/lot, loại tài khoản, mã đối tác và link đăng ký mà khách thấy trên website được sửa ở', 'The $/lot, account types, partner code and signup link customers see on the website are edited in')} <a class="ad-link" href="${dispHref}" data-nav>${L('Hiển thị trên website', 'Shown on the website')}</a>.` : '',
    actions: id ? `<a class="ad-btn is-sm" href="${dispHref}" data-nav data-display-link>${icon('eye')}${L('Hiển thị trên website', 'Shown on the website')}</a>` : '',
    // Rebate rules (server/lib/rebates.mjs) are edited as rr_* fields and sent back as one rebate_rules object, so an
    // exchange created here credits wallets on affiliate import (without them backcom_pct would be 0 = nothing credited).
    load: id ? async () => { const r = await api.get(`/api/admin/exchanges/${id}`); if (r.ok && r.data) { const R = r.data.rules || {}; r.data = { ...r.data, payout_mode: R.mode || r.data.payout_mode || (r.data.broker_type === 'forex' ? 'import' : 'approve'), rr_backcom_pct: R.backcom_pct, rr_exchange_pct: R.exchange_pct, rr_commission_pct: R.commission_pct, rr_ib_share_pct: R.ib_share_pct, rr_per_lot_usd: R.per_lot_usd }; } return r; }
      : async () => ({ status: 'active', broker_type: cryptoOn() ? 'crypto' : 'forex', allow_connect: true, payout_mode: cryptoOn() ? 'approve' : 'import', rr_backcom_pct: 100, rr_exchange_pct: 0, rr_commission_pct: 100, rr_ib_share_pct: 100 }),
    sections: [
      { title: L('Thông tin sàn', 'Exchange details'), fields: [{ name: 'name', label: L('Tên sàn', 'Name'), required: true, maxLen: 255 }, { name: 'broker_id', label: L('Nhà môi giới', 'Broker'), type: 'select', options: [['', '—'], ...brokers.map((b) => [b.id, b.name])] }, { name: 'broker_type', label: L('Loại sàn', 'Broker Type'), type: 'select', options: TYPE_OPTS() }, { name: 'status', label: L('Trạng thái', 'Status'), type: 'select', options: EXCHANGE_STATUS }, { name: 'allow_connect', label: L('Cho phép khách kết nối', 'Allow customers to connect'), type: 'switch' }, { name: 'logo', label: L('Đường dẫn logo', 'Logo URL'), type: 'url' }, { name: 'description', label: L('Mô tả', 'Description'), type: 'textarea', maxLen: 5000, rows: 3, span: 2 }] },
      { title: L('Tỷ lệ hoàn', 'Rates'), fields: [...Object.entries(RATE_FIELDS).map(([key, label]) => pct(key, label)), { name: 'payout_mode', label: L('Chế độ chi trả', 'Payout mode'), type: 'select', options: [['approve', L('API · duyệt rồi cộng ví', 'API · approve then credit')], ['auto', L('API · tự ghi (sàn tự hoàn)', 'API · record only (exchange pays)')], ['import', L('Nhập dữ liệu thủ công', 'Manual import')], ['api', L('API sàn CFD', 'CFD Broker API')]] }] },
      { title: L('Quy tắc hoàn phí', 'Rebate rules'), fields: [...(cryptoOn() ? [pct('rr_backcom_pct', L('Tiền mã hóa · % BackComTrader trả khách', 'Crypto · % BackComTrader pays')), pct('rr_exchange_pct', L('Tiền mã hóa · % sàn tự hoàn', 'Crypto · % the exchange pays')), pct('rr_commission_pct', L('Tiền mã hóa · hoa hồng sàn trả (% phí)', 'Crypto · our commission (% of fees)'))] : []), pct('rr_ib_share_pct', L('CFD · % hoa hồng IB hoàn cho khách', 'CFD · Share of IB commission paid to customers (%)')), { name: 'rr_per_lot_usd', label: L('CFD · USD mỗi lot (tùy chọn)', 'CFD · USD per lot (optional)'), type: 'number', min: 0, max: 1000 }] },
      { title: L('Kết nối', 'Connection'), fields: [{ name: 'referral_link', label: L('Link giới thiệu', 'Referral link'), type: 'url', span: 2 }, { name: 'connection_fields', label: L('Trường thông tin kết nối (JSON)', 'Connection fields (JSON)'), type: 'json', rows: 4, span: 2, hint: L('Các ô khách phải điền khi kết nối, ví dụ [{"key":"uid","label":"UID"}]', 'Fields customers fill when linking, e.g. [{"key":"uid","label":"UID"}]') }] },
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

// ================================================================================================ /admin/exchanges/display/:id
// Owner: "Admin must be able to edit these numbers and what is displayed." Edits what the homepage Rebate Terminal, the
// broker pages and the app read from GET /api/public/brokers, through GET/PUT /api/admin/exchanges/:id/display
// (server/lib/broker-display.mjs). The live preview copies the homepage terminal card (src/pages/home/home-v3.mjs
// terminal(): 50 lots, month = round(50 × $/lot), year = 12 × month).
const CADENCES = () => [['daily', L('Hàng ngày', 'Daily')], ['weekly', L('Hàng tuần', 'Weekly')], ['monthly', L('Hàng tháng', 'Monthly')]];
const MAX_TYPES = 12;
const PV_LOTS = 50;
const CODE_RE = /^[A-Za-z0-9_.-]{2,64}$/;
const linkOk = (v) => !v || /^https?:\/\/[^\s"'<>]+$/i.test(v) || /^\/(?!\/)[^\s"'<>]*$/.test(v);
const LINK_MSG = () => L('Link phải bắt đầu bằng https:// hoặc là đường dẫn trong site bắt đầu bằng /', 'Use an https:// link or a site path starting with /');
const CODE_MSG = () => L('2–64 ký tự: chữ, số, _ . -', '2–64 characters: letters, digits, _ . -');
const numOf = (v) => { const n = typeof v === 'number' ? v : Number(String(v ?? '').trim().replace(',', '.')); return String(v ?? '').trim() === '' || !Number.isFinite(n) ? null : n; };
const intFmt = (n) => Math.round(n).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 0 });
const perFmt = (n) => '$' + (n === null ? '0' : String(Math.round(n * 10000) / 10000));
const BROKER_LOGOS = ['exness', 'xm', 'vantage', 'hfm', 'icmarkets', 'tickmill', 'tmgm', 'vtmarkets', 'ecmarkets', 'ultima'];
const logoOf = (logo, slug) => logo || (BROKER_LOGOS.includes(slug) ? `/assets/img/brand/brokers/${slug}.webp` : '');
/** server 422 codes -> readable messages, keyed like the form ('account_types.N.field' stays as is: rows use it as data-field) */
function displayErrors(errors) {
  const out = {};
  for (const [k, v] of Object.entries(errors || {})) {
    const code = Array.isArray(v) ? v[0] : v;
    const f = k.split('.').pop();
    out[k] = code === 'too_many' ? L(`Tối đa ${MAX_TYPES} loại tài khoản`, `At most ${MAX_TYPES} account types`)
      : code === 'venue_hidden' ? L('Sàn này nằm ngoài danh sách được hỗ trợ nên không bật hiển thị được', 'This venue is outside the supported list and cannot be shown')
      : ['signup_url', 'ib_url', 'logo'].includes(k) ? LINK_MSG()
      : ['partner_code', 'ib_code'].includes(k) ? CODE_MSG()
      : f === 'per_lot_usd' ? L('Số từ 0 đến 1000', 'A number from 0 to 1000')
      : f === 'name' && k.startsWith('account_types') ? L('Bắt buộc, tối đa 80 ký tự', 'Required, at most 80 characters')
      : code === 'required' ? L('Bắt buộc', 'Required') : L('Không hợp lệ', 'Invalid') + (typeof code === 'string' && !['invalid'].includes(code) ? ` (${code})` : '');
  }
  return out;
}

export async function exchangeDisplay(ctx) {
  const { el, params } = ctx; const id = params.id;
  const crumb = { href: adminHref('/admin/exchanges'), label: L('Sàn Giao Dịch', 'Exchanges') };
  const TITLE = L('Hiển Thị Trên Website', 'Shown on the Website');
  el.innerHTML = `${pageHeader({ title: TITLE, crumb })}<div class="ad-card pad">${loading(8)}</div>`;
  const r = await api.get(`/api/admin/exchanges/${encodeURIComponent(id)}/display`);
  if (!ctx.alive()) return;
  if (!r.ok || !r.data) { el.innerHTML = pageHeader({ title: TITLE, crumb }) + `<div class="ad-card">${errorBox(errText(r, L), false)}</div>`; return; }
  let data = r.data; let dirty = false; let pvIdx = -1; let saving = false;

  const F = [
    { name: 'name', label: L('Tên sàn hiển thị', 'Display name'), required: true, maxLen: 100 },
    { name: 'sort', label: L('Thứ tự hiển thị', 'Sort order'), type: 'number', int: true, min: 0, max: 100000, hint: L('Số nhỏ đứng trước', 'Lower numbers come first') },
    { name: 'logo', label: 'Logo URL', span: 2, maxLen: 500, placeholder: '/assets/img/brand/brokers/exness.webp', hint: L('Link https:// hoặc đường dẫn trong site. Để trống = logo mặc định của sàn.', 'An https:// link or a site path. Empty = the broker’s default logo.'), validate: (v) => (linkOk(v) ? null : LINK_MSG()) },
    { name: 'active', label: L('Hiện sàn này trên website', 'Show this broker on the website'), type: 'switch', hint: L('Tắt = ẩn khỏi trang chủ, trang sàn và App', 'Off = hidden from the homepage, broker pages and the app') },
    { name: 'highlight', label: L('Nổi bật', 'Highlight'), type: 'switch', hint: L('Gắn nhãn “Nổi bật” trên thẻ sàn', 'Adds a “Featured” label on the broker card') },
    { name: 'ib_share_pct', label: L('% hoa hồng IB trả khách', '% of IB commission paid to customers'), type: 'number', min: 0, max: 100, placeholder: '100', hint: L('0–100. Hiện là “100% hoa hồng IB”.', '0–100. Shown as “100% of IB commission”.') },
    { name: 'payout_cadence', label: L('Chu kỳ trả hoàn', 'Payout cadence'), type: 'select', options: [['', '—'], ...CADENCES()] },
    { name: 'payout_time', label: L('Giờ trả (Tiếng Việt)', 'Payout time (Vietnamese)'), maxLen: 80, placeholder: 'Buổi trưa (UTC+7)' },
    { name: 'payout_time_en', label: L('Giờ trả (Tiếng Anh)', 'Payout time (English)'), maxLen: 80, placeholder: 'Around noon (UTC+7)' },
    { name: 'partner_code', label: L('Mã đối tác (khách nhập khi mở tài khoản)', 'Partner code (customers enter it when signing up)'), maxLen: 64, placeholder: 'bc1000', pattern: [CODE_RE, CODE_MSG()] },
    { name: 'signup_url', label: L('Link đăng ký (nút vàng)', 'Signup link (gold button)'), maxLen: 500, placeholder: 'https://…', validate: (v) => (linkOk(v) ? null : LINK_MSG()) },
    { name: 'ib_code', label: L('Mã tuyển IB', 'IB recruitment code'), maxLen: 64, pattern: [CODE_RE, CODE_MSG()] },
    { name: 'ib_url', label: L('Link tuyển IB', 'IB recruitment link'), maxLen: 500, placeholder: 'https://…', validate: (v) => (linkOk(v) ? null : LINK_MSG()) },
  ];
  const pick = (...ks) => F.filter((f) => ks.includes(f.name));
  const valuesOf = (d) => ({ ...d, sort: d.sort ?? '', ib_share_pct: d.ib_share_pct ?? '', payout_cadence: d.payout_cadence || '' });

  const cell = (i, k, label, v, o = {}) => { const fid = `at-${i}-${k}`; return `<div class="ad-field ad-atype-${k}" data-field="account_types.${i}.${k}"><label class="ad-label" for="${fid}">${esc(label)}${o.req ? '<span class="req">*</span>' : ''}</label>${o.num ? `<div class="ad-inwrap"><span class="ad-atype-pre">$</span><input id="${fid}" class="ad-input ad-num" data-k="${k}" type="number" min="0" max="1000" step="any" inputmode="decimal" value="${esc(v ?? '')}" placeholder="0"></div>` : `<input id="${fid}" class="ad-input" data-k="${k}" value="${esc(v ?? '')}"${o.max ? ` maxlength="${o.max}"` : ''}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}>`}<p class="ad-err"></p></div>`; };
  const rowHtml = (t, i, n) => `<div class="ad-atype${t.default ? ' is-def' : ''}" data-row="${i}"><input type="hidden" data-k="key" value="${esc(t.key || '')}">
    <div class="ad-atype-h"><span class="ad-atype-no">${i + 1}</span><label class="ad-atype-def"><input type="radio" name="at_default" value="${i}"${t.default ? ' checked' : ''}><span>${L('Mức chính', 'Headline')}</span><em>${L('hiện trên badge $/lot', 'shown on the $/lot badge')}</em></label>
      <div class="ad-acts"><button type="button" class="ad-act" data-mv="-1"${i === 0 ? ' disabled' : ''} title="${L('Lên', 'Move up')}" aria-label="${L('Lên', 'Move up')}">${icon('arrowUp')}</button><button type="button" class="ad-act" data-mv="1"${i === n - 1 ? ' disabled' : ''} title="${L('Xuống', 'Move down')}" aria-label="${L('Xuống', 'Move down')}">${icon('arrowDown')}</button><button type="button" class="ad-act err" data-rm${n <= 1 ? ' disabled' : ''} title="${L('Xoá loại này', 'Remove this type')}" aria-label="${L('Xoá loại này', 'Remove this type')}">${icon('trash')}</button></div></div>
    <div class="ad-atype-g">${cell(i, 'name', L('Tên loại (VI)', 'Name (VI)'), t.name, { req: true, max: 80, ph: 'Standard' })}${cell(i, 'name_en', L('Tên loại (EN)', 'Name (EN)'), t.name_en, { max: 80, ph: L('Trống = giống VI', 'Empty = same as VI') })}${cell(i, 'per_lot_usd', '$/lot', t.per_lot_usd, { num: true, req: true })}${cell(i, 'note', L('Ghi chú (VI)', 'Note (VI)'), t.note, { max: 160 })}${cell(i, 'note_en', L('Ghi chú (EN)', 'Note (EN)'), t.note_en, { max: 160 })}</div></div>`;
  const typesHtml = (types) => `${types.length ? types.map((t, i) => rowHtml(t, i, types.length)).join('') : `<p class="ad-xs ad-muted">${L('Chưa có loại tài khoản nào.', 'No account types yet.')}</p>`}`;
  const sec = (title, sub, body, attrs = '') => `<section class="ad-fsec" ${attrs}><h3>${esc(title)}${sub ? `<span class="ad-bdisp-sub">${esc(sub)}</span>` : ''}</h3>${body}</section>`;

  const paint = () => {
    const v = valuesOf(data); const types = (data.account_types || []).map((t) => ({ ...t }));
    if (!types.length) types.push({ name: '', name_en: '', per_lot_usd: '', note: '', note_en: '', default: true });
    pvIdx = -1;
    el.innerHTML = `${pageHeader({ title: `${data.name} · ${TITLE}`, crumb,
      badge: ` <span class="ad-badge ${data.active ? 't-success' : 't-muted'}">${data.active ? L('Đang hiện', 'Live') : L('Đang ẩn', 'Hidden')}</span> <span class="ad-badge t-warn nodot" data-dirty ${dirty ? '' : 'hidden'}>${L('Chưa lưu', 'Unsaved')}</span>`,
      desc: L('Những gì khách thấy ở khung “Bạn Được Hoàn Bao Nhiêu?” trên trang chủ, trang sàn và App. Lưu là website đổi ngay; mỗi lần lưu được ghi vào nhật ký admin.', 'What customers see in the homepage “How much do you get back?” terminal, the broker pages and the app. Saving updates the website right away; every save is written to the admin audit log.'),
      actions: `<button type="button" class="ad-btn-2 is-sm ad-bdisp-jump" data-jump>${icon('eye')}${L('Xem trước', 'Preview')}</button><a class="ad-btn-2 is-sm" href="${adminHref('/admin/exchanges/edit/' + data.id)}" data-nav>${icon('cog')}${L('Cấu hình sàn', 'Exchange settings')}</a><button type="button" class="ad-btn is-sm" data-save>${icon('check')}${L('Lưu hiển thị', 'Save display')}</button>` })}
    <div class="ad-bdisp" id="display">
      <form class="ad-form ad-bdisp-form" novalidate data-df>
        ${sec(L('Thông tin chung', 'General'), '', `<div class="ad-fgrid">${fieldsHtml(pick('name', 'sort', 'logo', 'active', 'highlight'), v)}</div>`)}
        ${sec(L('Hoàn phí & chi trả', 'Rebate & payout'), L('Dòng “100% hoa hồng IB · Hàng ngày”', 'The “100% of IB commission · Daily” line'), `<div class="ad-fgrid">${fieldsHtml(pick('ib_share_pct', 'payout_cadence', 'payout_time', 'payout_time_en'), v)}</div>`)}
        ${sec(L('Mã đối tác & link', 'Partner code & links'), L('Chip mã đối tác và nút vàng', 'Partner-code chip and gold button'), `<div class="ad-fgrid">${fieldsHtml(pick('partner_code', 'signup_url', 'ib_code', 'ib_url'), v)}</div>`)}
        ${sec(L('Loại tài khoản & $/lot', 'Account types & $/lot'), L(`Tối đa ${MAX_TYPES} loại · “Mức chính” là số trên badge`, `Up to ${MAX_TYPES} types · “Headline” is the badge number`), `<div class="ad-fbody"><div class="ad-field" data-field="account_types"><div class="ad-atypes" data-types>${typesHtml(types)}</div><p class="ad-err"></p></div><button type="button" class="ad-btn-2 is-sm ad-atype-add" data-add${types.length >= MAX_TYPES ? ' disabled' : ''}>${icon('plus')}${L('Thêm loại tài khoản', 'Add account type')}</button></div>`)}
        <div class="ad-factions"><span class="ad-xs ad-muted ad-bdisp-upd">${data.updated_at ? L(`Cập nhật ${dateTime(data.updated_at)}`, `Updated ${dateTime(data.updated_at)}`) : ''}</span><button type="button" class="ad-btn-2" data-undo>${L('Huỷ thay đổi', 'Discard changes')}</button><button type="button" class="ad-btn" data-save>${icon('check')}${L('Lưu hiển thị', 'Save display')}</button></div>
      </form>
      <aside class="ad-bprev-col" aria-label="${L('Xem trước', 'Preview')}"><div class="ad-bprev-stick" data-pv></div></aside>
    </div>`;
    const form = $('[data-df]', el); wireFields(form);
    // logo: thumbnail next to the URL input
    const li = $('[name="logo"]', form); const box = document.createElement('div'); box.className = 'ad-bdisp-logo'; li.parentNode.insertBefore(box, li); box.insertAdjacentHTML('afterbegin', '<span class="ad-bdisp-thumb" data-thumb></span>'); box.appendChild(li);
    form.addEventListener('input', changed); form.addEventListener('change', changed);
    $('[data-pv]', el).addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.closest('[data-logo]')?.classList.add('is-ph'); }, true);
    $('[data-thumb]', el).addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.parentNode.classList.add('is-ph'); }, true);
    preview();
  };
  const form = () => $('[data-df]', el);
  const readTypes = () => $$('[data-row]', form()).map((row) => { const g = (k) => { const x = $(`[data-k="${k}"]`, row); return x ? x.value.trim() : ''; }; return { key: g('key'), name: g('name'), name_en: g('name_en'), per_lot_usd: g('per_lot_usd'), note: g('note'), note_en: g('note_en'), default: !!$('[name="at_default"]', row).checked }; });
  const snap = () => { const f = form(); const g = (n) => { const x = $(`[name="${n}"]`, f); return !x ? '' : x.type === 'checkbox' ? x.checked : x.value.trim(); }; return { name: g('name'), logo: g('logo'), active: g('active'), highlight: g('highlight'), ib_share_pct: numOf(g('ib_share_pct')), payout_cadence: g('payout_cadence'), payout_time: g('payout_time'), payout_time_en: g('payout_time_en'), partner_code: g('partner_code'), signup_url: g('signup_url'), ib_code: g('ib_code'), ib_url: g('ib_url'), types: readTypes() }; };
  const markDirty = () => { if (!dirty) { dirty = true; const d = $('[data-dirty]', el); if (d) d.hidden = false; } };
  function changed(e) {
    if (e && e.target && e.target.closest('[data-pv]')) return;
    if (e && e.target && e.target.name === 'at_default') { $$('[data-row]', form()).forEach((r) => r.classList.toggle('is-def', $('[name="at_default"]', r).checked)); pvIdx = -1; }
    markDirty(); preview();
  }
  // structural changes to the repeater: re-render the rows from the current inputs
  const repaintTypes = (types) => {
    if (!types.some((t) => t.default) && types.length) types[0].default = true;
    $('[data-types]', el).innerHTML = typesHtml(types);
    const add = $('[data-add]', el); if (add) add.disabled = types.length >= MAX_TYPES;
    pvIdx = -1; markDirty(); preview();
  };

  const preview = () => {
    const s = snap(); const slug = data.slug || '';
    const types = s.types.map((t) => ({ ...t, per: numOf(t.per_lot_usd), label: (lang === 'en' && t.name_en) || t.name || L('(chưa đặt tên)', '(unnamed)') }));
    const defI = Math.max(0, types.findIndex((t) => t.default));
    const cur = types[pvIdx >= 0 && pvIdx < types.length ? pvIdx : defI] || null; const curI = cur ? types.indexOf(cur) : -1;
    const per = cur ? cur.per : null; const month = Math.round(PV_LOTS * (per || 0)); const name = s.name || data.name || '—';
    const cad = (CADENCES().find(([k]) => k === s.payout_cadence) || [])[1];
    const meta = [s.ib_share_pct !== null ? `${String(s.ib_share_pct)}% ${L('hoa hồng IB', 'of IB commission')}` : '', cad || ''].filter(Boolean).join(' · ');
    const note = cur ? (lang === 'en' && cur.note_en) || cur.note : '';
    const logo = logoOf(s.logo, slug); const thumb = $('[data-thumb]', el);
    if (thumb) { thumb.classList.remove('is-ph'); thumb.innerHTML = logo ? `<img src="${esc(logo)}" alt="" width="32" height="32">` : ''; thumb.dataset.ini = name.slice(0, 2).toUpperCase(); if (!logo) thumb.classList.add('is-ph'); }
    const href = s.signup_url || '#';
    const time = (lang === 'en' && s.payout_time_en) || s.payout_time;
    const kv = [[L('Giờ trả', 'Payout time'), time], [L('Mã tuyển IB', 'IB code'), s.ib_code], [L('Link tuyển IB', 'IB link'), s.ib_url], [L('Link đăng ký', 'Signup link'), s.signup_url]].filter(([, x]) => x);
    $('[data-pv]', el).innerHTML = `<div class="ad-bprev-bar"><span class="ad-bprev-live" aria-hidden="true"></span><span class="ad-bprev-bar-t">${L('Xem trước trực tiếp', 'Live preview')}</span><span class="ad-bprev-bar-s">${L('Trang chủ · Bạn Được Hoàn Bao Nhiêu?', 'Homepage · How much do you get back?')}</span></div>
      ${s.active ? '' : `<div class="ad-note warn ad-bprev-offnote">${icon('eye')}<p><b>${L('Đang ẩn', 'Hidden')}</b> — ${L('khách không thấy sàn này trên website cho đến khi bật lại “Hiện sàn này trên website”.', 'customers do not see this broker until “Show this broker on the website” is on again.')}</p></div>`}
      <article class="ad-bprev${s.active ? '' : ' is-off'}${s.highlight ? ' is-hl' : ''}" data-preview>
        ${s.highlight ? `<span class="ad-bprev-flag">${icon('star')}${L('Nổi bật', 'Featured')}</span>` : ''}${s.active ? '' : `<span class="ad-bprev-off">${L('Đang ẩn', 'Hidden')}</span>`}
        <header class="ad-bprev-head"><span class="ad-bprev-logo${logo ? '' : ' is-ph'}" data-logo data-ini="${esc(name.slice(0, 2).toUpperCase())}">${logo ? `<img src="${esc(logo)}" alt="" width="44" height="44">` : ''}</span><span class="ad-bprev-name">${esc(name)}</span><span class="ad-bprev-rate" data-pv-rate>${esc(perFmt(per))}/lot</span></header>
        ${meta ? `<p class="ad-bprev-meta" data-pv-meta>${esc(meta)}</p>` : ''}
        <label class="ad-bprev-acct"><span class="ad-bprev-k">${L('Loại tài khoản', 'Account type')}</span><span class="ad-bprev-sel"><select data-pv-acct aria-label="${L('Loại tài khoản', 'Account type')} ${esc(name)}">${types.map((t, i) => `<option value="${i}"${i === curI ? ' selected' : ''}>${esc(t.label)} · ${esc(perFmt(t.per))}</option>`).join('')}</select>${icon('chevronDown')}</span></label>
        <div class="ad-bprev-res"><div><p class="ad-bprev-k">${L('Hoàn mỗi tháng', 'Rebate / month')}</p><p class="ad-bprev-month" data-pv-month>$${intFmt(month)}</p></div><div class="r"><p class="ad-bprev-k">${L('Mỗi năm', 'Per year')}</p><p class="ad-bprev-year" data-pv-year>$${intFmt(12 * month)}</p></div></div>
        <p class="ad-bprev-est">${esc(L(`Ước tính ${PV_LOTS} lot/tháng theo mức hoàn ${perFmt(per)}/lot.`, `Estimate for ${PV_LOTS} lots/month at ${perFmt(per)}/lot.`))}${note ? ` <span class="ad-bprev-note">${esc(note)}</span>` : ''}</p>
        ${s.partner_code ? `<button type="button" class="ad-bprev-code" data-copy="${esc(s.partner_code)}" title="${L('Sao chép', 'Copy')}"><span class="lbl">${L('Mã đối tác', 'Partner code')}</span><span class="val">${esc(s.partner_code)}</span>${icon('copy')}</button>` : ''}
        <a class="ad-bprev-cta${s.signup_url ? '' : ' is-empty'}" href="${esc(href)}" target="_blank" rel="nofollow noopener" data-pv-cta><span>${esc(L(`Nhận ~$${intFmt(month)}/tháng với ${name}`, `Get ~$${intFmt(month)}/month with ${name}`))}</span>${icon('chevronRight')}</a>
        ${s.signup_url ? '' : `<p class="ad-bprev-warn">${L('Chưa có link đăng ký — nút vàng sẽ không dẫn đi đâu.', 'No signup link yet — the gold button goes nowhere.')}</p>`}
      </article>
      ${kv.length ? `<dl class="ad-bprev-kv">${kv.map(([k, x]) => `<div><dt>${esc(k)}</dt><dd class="ad-trunc" title="${esc(x)}">${esc(x)}</dd></div>`).join('')}</dl>` : ''}
      <p class="ad-bprev-foot">${L(`Số trong thẻ là ước tính cho ${PV_LOTS} lot/tháng, cùng công thức với trang chủ (lot × $/lot của loại đang chọn). Đổi loại tài khoản ở đây chỉ để xem thử, không đổi “Mức chính”.`, `The card shows an estimate for ${PV_LOTS} lots/month, the same formula as the homepage (lots × $/lot of the chosen type). Changing the account type here is preview-only and does not change the headline.`)}</p>`;
  };

  const validateTypes = (types) => {
    const e = {};
    if (types.length > MAX_TYPES) e.account_types = L(`Tối đa ${MAX_TYPES} loại tài khoản`, `At most ${MAX_TYPES} account types`);
    types.forEach((t, i) => {
      if (!t.name || t.name.length > 80) e[`account_types.${i}.name`] = L('Bắt buộc, tối đa 80 ký tự', 'Required, at most 80 characters');
      if (t.name_en.length > 80) e[`account_types.${i}.name_en`] = L('Tối đa 80 ký tự', 'At most 80 characters');
      const n = numOf(t.per_lot_usd); if (n === null || n < 0 || n > 1000) e[`account_types.${i}.per_lot_usd`] = L('Số từ 0 đến 1000', 'A number from 0 to 1000');
      if (t.note.length > 160) e[`account_types.${i}.note`] = L('Tối đa 160 ký tự', 'At most 160 characters');
      if (t.note_en.length > 160) e[`account_types.${i}.note_en`] = L('Tối đa 160 ký tự', 'At most 160 characters');
    });
    return e;
  };
  const setSaving = (on) => { saving = on; $$('[data-save]', el).forEach((b) => { b.disabled = on; if (on) { b.dataset.html = b.innerHTML; b.innerHTML = `<span class="ad-spin sm"></span> ${L('Đang lưu…', 'Saving...')}`; } else if (b.dataset.html) b.innerHTML = b.dataset.html; }); };
  const save = async () => {
    if (saving) return;
    const f = form(); const { values, errors } = readFields(f, F); const types = readTypes();
    const all = { ...errors, ...validateTypes(types) };
    showErrors(f, all);
    if (Object.keys(all).length) { toast(L('Kiểm tra lại các ô báo đỏ', 'Check the fields marked in red'), 'err'); return; }
    const opt = (x) => (x === '' || x === undefined ? null : x);
    const body = { name: values.name, logo: opt(values.logo), active: values.active, highlight: values.highlight, sort: values.sort, ib_share_pct: values.ib_share_pct, payout_cadence: opt(values.payout_cadence), payout_time: opt(values.payout_time), payout_time_en: opt(values.payout_time_en), partner_code: opt(values.partner_code), signup_url: opt(values.signup_url), ib_code: opt(values.ib_code), ib_url: opt(values.ib_url),
      account_types: types.map((t) => ({ ...(t.key ? { key: t.key } : {}), name: t.name, name_en: t.name_en || null, per_lot_usd: numOf(t.per_lot_usd), note: t.note, note_en: t.note_en, default: t.default })) };
    if (body.sort === null) delete body.sort;
    setSaving(true);
    const res = await api.put(`/api/admin/exchanges/${encodeURIComponent(data.id ?? id)}/display`, body);
    if (!ctx.alive()) return;
    setSaving(false);
    if (!res.ok) {
      if (res.errors) showErrors(f, displayErrors(res.errors));
      return toast(res.message === 'venue_hidden' ? displayErrors({ x: 'venue_hidden' }).x : res.status === 422 ? L('Có ô chưa hợp lệ — xem các ô báo đỏ', 'Some fields are invalid — see the fields marked in red') : errText(res, L), 'err');
    }
    data = res.data || data; dirty = false; paint();
    toast(res.message === 'unchanged' ? L('Không có gì thay đổi', 'Nothing changed') : L('Đã lưu — website hiển thị số mới ngay', 'Saved — the website shows the new values right away'));
  };

  // #ad-page is shared by every screen: the handlers are removed when the router leaves this screen
  const onClick = async (e) => {
    if (!ctx.alive()) return;
    if (e.target.closest('[data-save]')) { save(); return; }
    if (e.target.closest('[data-jump]')) { $('[data-pv]', el)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (e.target.closest('[data-undo]')) { if (dirty && !(await confirm({ title: L('Huỷ thay đổi?', 'Discard changes?'), desc: L('Các ô đã sửa sẽ trở về giá trị đang lưu.', 'Edited fields go back to the saved values.'), tone: 'danger', confirmLabel: L('Huỷ thay đổi', 'Discard') }))) return; dirty = false; paint(); return; }
    if (e.target.closest('[data-add]')) { const t = readTypes(); if (t.length >= MAX_TYPES) return; t.push({ key: '', name: '', name_en: '', per_lot_usd: '', note: '', note_en: '', default: !t.length }); repaintTypes(t); const rows = $$('[data-row]', el); const last = rows[rows.length - 1]; if (last) $('[data-k="name"]', last).focus(); return; }
    const row = e.target.closest('[data-row]'); if (!row) return; const i = +row.dataset.row;
    const mv = e.target.closest('[data-mv]'); if (mv && !mv.disabled) { const t = readTypes(); const j = i + +mv.dataset.mv; if (j < 0 || j >= t.length) return; [t[i], t[j]] = [t[j], t[i]]; repaintTypes(t); const b = $(`[data-row="${j}"] [data-mv="${mv.dataset.mv}"]`, el); (b && !b.disabled ? b : $(`[data-row="${j}"] [data-k="name"]`, el)).focus(); return; }
    if (e.target.closest('[data-rm]')) { const t = readTypes(); if (t.length <= 1) return; const gone = t.splice(i, 1)[0]; if (gone.default && t.length) t[0].default = true; repaintTypes(t); }
  };
  // preview-only account-type select: updates the badge and the numbers, never the saved headline
  const onChange = (e) => { const s = e.target.closest('[data-pv-acct]'); if (!s || !ctx.alive()) return; pvIdx = +s.value; preview(); const n = $('[data-pv-acct]', el); if (n) n.focus(); };
  el.addEventListener('click', onClick); el.addEventListener('change', onChange);
  ctx.onCleanup(() => { el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); });
  const bu = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } }; window.addEventListener('beforeunload', bu); ctx.onCleanup(() => window.removeEventListener('beforeunload', bu));
  paint();
  if (location.hash === '#display') $('#display', el)?.scrollIntoView({ block: 'start' });
}

// ================================================================================================ /admin/settings
// 'withdraw' group (Withdrawals settings) hidden: Owner 2026-12-17: wallet / withdrawal figures hidden
// 'rewards' group (customer referral reward settings) hidden: Owner 2026-12-22: customer referral is closed. The setting stays in the DB.
const GROUPS = [...(cryptoOn() ? [['crypto', L('Hoàn phí crypto', 'Crypto rebates'), 'coins']] : []), ['telegram', 'Telegram', 'send'], ['gold', L('Giá vàng', 'Gold prices'), 'coins'], ['system', L('Cảnh báo hệ thống', 'System alerts'), 'alert'], ['general', L('Thông tin chung', 'General'), 'cog']];
const LABELS = { max_pending_per_user: L('Số lệnh chờ tối đa mỗi khách', 'Max pending requests per customer'), max_per_request: L('Tối đa mỗi lệnh (USDT)', 'Max per request (USDT)'), max_per_24h: L('Tối đa trong 24 giờ (USDT)', 'Max per 24 h (USDT)'), only_connected_uid: L('Chỉ rút về UID đã kết nối', 'Only to a connected exchange UID'), enabled: L('Bật', 'Enabled'), from_amount: L('Từ số tiền (USDT)', 'From amount (USDT)'), from_risk_score: L('Từ điểm rủi ro', 'From risk score'), max_video_mb: L('Video tối đa (MB, 5–100)', 'Max video (MB, 5–100)'), max_seconds: L('Thời lượng tối đa (giây)', 'Max length (seconds)'), retention_days: L('Số ngày lưu video', 'Video retention (days)'), max_streak: L('Chuỗi tối đa', 'Max streak'), reward_per_million: L('USDT mỗi 1 triệu volume', 'USDT per 1M volume'), max_volume_millions: L('Volume tối đa (triệu)', 'Max volume (millions)'), min_volume_usd: L('Volume tối thiểu (USD)', 'Min volume (USD)'), normal: L('Thường', 'Normal'), top: 'Top', cpu_warn: 'CPU warn %', cpu_error: 'CPU error %', ram_warn: 'RAM warn %', ram_error: 'RAM error %', disk_warn: L('Đĩa warn %', 'Disk warn %'), disk_error: L('Đĩa error %', 'Disk error %'), db_slow_ms: L('DB chậm (ms)', 'DB slow (ms)'), app_name: L('Tên ứng dụng', 'App name'), default_locale: L('Ngôn ngữ mặc định', 'Default locale'), mail_from_name: L('Tên người gửi', 'Sender name'), mail_from: L('Email gửi', 'Sender e-mail'), main_chat: L('Nhóm chính', 'Main chat'), community_group: L('Nhóm cộng đồng', 'Community group'), monday_time: L('Giờ tổng kết Thứ Hai', 'Monday run time'), telegram_url: L('Link nhóm Telegram tư vấn giá vàng (https://t.me/…)', 'Gold advisory Telegram group link (https://t.me/…)') };
const flat = (v) => v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((x) => x === null || ['string', 'number', 'boolean'].includes(typeof x));
function fieldsFor(s) {
  if (!flat(s.value)) return [{ name: '__json', label: 'JSON', type: 'json', rows: Math.min(16, JSON.stringify(s.value, null, 2).split('\n').length + 1), span: 2 }];
  return Object.entries(s.value).map(([k, v]) => (typeof v === 'boolean' ? { name: k, label: LABELS[k] || k, type: 'switch' } : typeof v === 'number' ? { name: k, label: LABELS[k] || k, type: 'number', min: 0 } : { name: k, label: LABELS[k] || k, type: k.includes('mail') && k !== 'mail_from_name' ? 'email' : 'text' }));
}
export async function settings(ctx) {
  const { el, query } = ctx; let group = GROUPS.some(([k]) => k === query.get('g')) ? query.get('g') : GROUPS[0][0]; let list = [];
  el.innerHTML = `${pageHeader({ title: L('Cài Đặt', 'Settings'), desc: L('Chỉnh có hiệu lực trong vòng 30 giây, không cần deploy. Mỗi lần lưu được ghi vào nhật ký admin. Khoá API, token và mật khẩu không nằm ở đây.', 'Changes take effect within 30 seconds, no deploy needed. Every save is written to the admin audit log. API keys, tokens and passwords are not here.'), actions: `<a class="ad-btn-2 is-sm" href="${adminHref('/admin/integrations')}" data-nav>${icon('key')}${L('Tích Hợp & Khoá', 'Integrations & Keys')}</a>` })}
  <div class="ad-grid" style="grid-template-columns:minmax(12rem,15rem) minmax(0,1fr);align-items:start" data-wrap><nav class="ad-card" style="padding:.5rem;position:sticky;top:5rem" aria-label="${L('Nhóm cài đặt', 'Settings groups')}"><p class="ad-nav-gh" style="padding:.5rem .5rem .375rem">${L('Nhóm cài đặt', 'Settings groups')}</p><div data-groups></div></nav><div class="ad-stack g4" data-cards>${loading(6)}</div></div>`;
  if (matchMedia('(max-width: 767px)').matches) $('[data-wrap]', el).style.gridTemplateColumns = 'minmax(0,1fr)';
  const paintGroups = () => { $('[data-groups]', el).innerHTML = GROUPS.map(([k, l, ic]) => `<button type="button" class="ad-nav-a ${k === group ? 'is-active' : ''}" data-g="${k}">${icon(ic)}<span>${esc(l)}</span><span class="ad-nav-cnt" style="background:var(--ad-card-2);color:var(--ad-muted)">${list.filter((s) => s.group === k).length}</span></button>`).join(''); };
  const paintCards = () => {
    const rows = list.filter((s) => s.group === group);
    $('[data-cards]', el).innerHTML = rows.length ? rows.map((s) => `<section class="ad-card" data-key="${esc(s.key)}"><header class="ad-card-h bb"><div><h2 class="ad-card-t">${esc(L(s.label, s.key))} <span class="ad-tag ad-mono">${esc(s.key)}</span></h2><p class="ad-card-s">${s.description ? esc(s.description) + ' · ' : ''}${s.is_default ? L('Đang dùng mặc định', 'Using the default') : L(`Đã chỉnh · ${esc(s.updated_by || '')} · ${dateTime(s.updated_at)}`, `Changed · ${esc(s.updated_by || '')} · ${dateTime(s.updated_at)}`)}</p></div>${s.is_default ? '' : `<span class="ad-badge t-gold nodot">${L('Đã chỉnh', 'Changed')}</span>`}</header><form class="ad-fgrid" style="padding:1.25rem" novalidate>${fieldsHtml(fieldsFor(s), flat(s.value) ? s.value : { __json: s.value })}</form><footer class="ad-card-f ad-row" style="justify-content:flex-end"><span class="ad-xs ad-warn" data-chg hidden style="margin-right:auto;color:var(--ad-warn)">${L('Có thay đổi chưa lưu', 'Unsaved changes')}</span>${s.is_default ? '' : `<button type="button" class="ad-btn-ghost is-sm" data-reset>${L('Về mặc định', 'Reset to default')}</button>`}<button type="button" class="ad-btn-2 is-sm" data-undo>${L('Huỷ thay đổi', 'Discard changes')}</button><button type="button" class="ad-btn is-sm" data-save>${icon('check')}${L('Lưu', 'Save')}</button></footer></section>`).join('') : `<div class="ad-card">${empty(L('Nhóm này chưa có cài đặt.', 'No settings in this group.'), 'cog')}</div>`;
    $$('[data-key] form', el).forEach((f) => { wireFields(f); f.addEventListener('input', () => { $('[data-chg]', f.closest('[data-key]')).hidden = false; }); f.addEventListener('change', () => { $('[data-chg]', f.closest('[data-key]')).hidden = false; }); });
  };
  const load = async () => { const r = await api.get('/api/admin/settings'); if (!ctx.alive()) return; if (!r.ok) { $('[data-cards]', el).innerHTML = `<div class="ad-card">${errorBox(errText(r, L))}</div>`; return; } list = (r.data.settings || listOf(r).rows).filter(s => s.key !== 'rewards.checkin'); paintGroups(); paintCards(); };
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
