/* Rewards: campaigns (ADM-54), events (ADM-50), inventory (ADM-51), reward histories (ADM-52). OWNER: admin-ui. */
import { $, $$, esc, L, fmt, cents, adminHref, date, dateTime, userName } from '../core.js';
import { isSupportedVenue } from '../venues.js';
import { api, listOf, errText } from '../api.js';
import { icon, pageHeader, card, kpi, badge, tag, empty, errorBox, toast, toastErr, confirm, openDialog, formDialog, fieldsHtml, readFields, wireFields, DataTable, tabsHtml, selectHtml, exLogo, loading } from '../ui.js';
import { listPage, formPage, detailPage, statsPage, del, autoSlug, yesNo } from './_kit.js';

// campaigns can only target an offered broker (Supported brokers; the API answers venue_hidden otherwise)
const exOptions = async () => { const r = await api.get('/api/admin/exchanges/filter'); return r.ok ? listOf(r).rows.filter((x) => isSupportedVenue(x)) : []; };
const TAGS = [['ongoing', 'On going'], ['ended', 'Ended'], ['coming_soon', 'Coming soon'], ['exclusive', 'Exclusive']];
const phase = (e) => { const n = Date.now(); const s = e.start_date ? new Date(e.start_date) : null; const x = e.end_date ? new Date(e.end_date) : null; if ((s && isNaN(s)) || (x && isNaN(x))) return ['error', L('Ngày lỗi', 'Invalid date'), 'danger']; if (s && n < s) return ['upcoming', L('Sắp diễn ra', 'Upcoming'), 'warn']; if (x && n > x) return ['ended', L('Đã kết thúc', 'Ended'), 'muted']; return ['ongoing', L('Đang diễn ra', 'Ongoing'), 'success']; };

// ================================================================================================ /admin/campaigns
export async function campaigns(ctx) {
  const { el } = ctx; const exs = await exOptions(); const f = { search: '', exchange_id: '', tag: '' };
  el.innerHTML = `${pageHeader({ title: 'Campaigns', desc: 'Manage exchange campaigns and promotions', actions: `<button type="button" class="ad-btn is-sm" data-new>${icon('plus')}New Campaign</button>` })}<div class="ad-stack"><div class="ad-grid ad-g3" data-k></div><div class="ad-tb"><div class="ad-tb-l"><label class="ad-inwrap" style="flex:1 1 16rem;max-width:22rem">${icon('search')}<input class="ad-input" placeholder="Search campaigns..." data-f="search"></label>${selectHtml('ex', [['', 'All Exchanges'], ...exs.map((x) => [x.id, x.name])], '', { attrs: 'data-f="exchange_id"' })}${selectHtml('tag', [['', 'All Tags'], ...TAGS], '', { attrs: 'data-f="tag"' })}</div></div><div class="ad-grid ad-g3" data-cards></div></div>`;
  const load = async () => {
    const r = await api.get('/api/admin/campaigns', { ...f, per_page: 100 }); if (!ctx.alive()) return;
    if (!r.ok) { $('[data-cards]', el).innerHTML = `<div class="ad-card" style="grid-column:1/-1">${errorBox(errText(r, L))}</div>`; return; }
    const rows = listOf(r, 'campaigns').rows; const now = Date.now();
    $('[data-k]', el).innerHTML = kpi({ label: 'Total Campaigns', value: rows.length, ic: 'megaphone' }) + kpi({ label: 'Active', value: rows.filter((c) => new Date(c.start_date) <= now && new Date(c.end_date) >= now).length, ic: 'bolt', tn: 'ok' }) + kpi({ label: 'Scheduled', value: rows.filter((c) => new Date(c.start_date) > now).length, ic: 'calendar', tn: 'info' });
    $('[data-cards]', el).innerHTML = rows.length ? rows.map((c) => `<article class="ad-card ad-ccard ad-spot" data-id="${c.id}">${c.thumbnail ? `<img src="${esc(c.thumbnail)}" alt="" style="aspect-ratio:16/7;object-fit:cover;width:100%">` : `<div class="ph">${exLogo(c.exchange && c.exchange.name)}<span style="margin-left:.5rem">No thumbnail</span></div>`}<div class="b"><div class="ad-row sb"><span class="ad-row nw ad-sm">${exLogo(c.exchange && c.exchange.name, null, 'sm')}${esc(c.exchange && c.exchange.name)}</span>${badge(c.tag, (TAGS.find((t) => t[0] === c.tag) || [])[1], c.tag === 'ongoing' ? 'success' : c.tag === 'ended' ? 'muted' : c.tag === 'exclusive' ? 'gold' : 'warn')}</div><h3 class="ad-b" style="color:var(--ad-text)">${esc(c.title)}</h3><p class="ad-xs ad-muted">${date(c.start_date)} → ${date(c.end_date)}</p><div class="ad-row" style="margin-top:auto;padding-top:.5rem"><button type="button" class="ad-btn-2 is-xs" data-edit>${icon('pencil')}Edit</button><button type="button" class="ad-btn-danger is-xs" data-del>${icon('trash')}Delete</button></div></div></article>`).join('') : `<div class="ad-card" style="grid-column:1/-1">${empty('No campaigns found', 'megaphone')}</div>`;
    el.__rows = rows;
  };
  const edit = async (c) => {
    const fields = [{ name: 'exchange_id', label: 'Exchange', type: 'select', required: true, options: [['', '—'], ...exs.map((x) => [x.id, x.name])] }, { name: 'tag', label: 'Tag', type: 'select', options: TAGS }, { name: 'title', label: 'Title (EN)', required: true, maxLen: 255, span: 2 }, { name: 'title_vi', label: 'Title (VI)', maxLen: 255, span: 2 }, { name: 'description', label: 'Description (EN)', type: 'textarea', maxLen: 5000, span: 2, rows: 2 }, { name: 'description_vi', label: 'Description (VI)', type: 'textarea', maxLen: 5000, span: 2, rows: 2 }, { name: 'content', label: 'Content', type: 'textarea', maxLen: 50000, span: 2, rows: 4 }, { name: 'thumbnail_file', label: 'Thumbnail', type: 'file', accept: 'image/png,image/jpeg,image/gif', hint: 'PNG, JPG, GIF up to 2MB', span: 2, validate: (x) => (x && x.size > 2 * 1048576 ? 'Max 2MB' : null) }, { name: 'link_to_post', label: 'Link to Post', type: 'url', required: true, maxLen: 500, span: 2 }, { name: 'start_date', label: 'Start Date', type: 'date' }, { name: 'end_date', label: 'End Date', type: 'date', validate: (v, a) => (v && a.start_date && v < a.start_date ? 'End Date must be after Start Date' : null) }];
    const vals = c ? { ...c, start_date: (c.start_date || '').slice(0, 10), end_date: (c.end_date || '').slice(0, 10) } : { tag: 'ongoing' };
    const v = await formDialog({ title: c ? 'Edit Campaign' : 'Create Campaign', size: 'lg', top: `<p class="ad-note" style="margin-bottom:1rem">${icon('translate')}<span>Fill in both English and Vietnamese content; empty Vietnamese fields fall back to English.</span></p>`, fields, values: vals, submitLabel: c ? 'Save Changes' : 'Create Campaign', onSubmit: (x) => { const { thumbnail_file, ...body } = x; return c ? api.put(`/api/admin/campaigns/${c.id}`, body) : api.post('/api/admin/campaigns', body); } });
    if (v) { toast(c ? 'Campaign updated' : 'Campaign created'); load(); }
  };
  let t;
  el.addEventListener('input', (e) => { const x = e.target.closest('[data-f]'); if (x && x.dataset.f === 'search') { clearTimeout(t); t = setTimeout(() => { f.search = x.value.trim(); load(); }, 400); } });
  el.addEventListener('change', (e) => { const x = e.target.closest('[data-f]'); if (x && x.dataset.f !== 'search') { f[x.dataset.f] = x.value; load(); } });
  el.addEventListener('click', (e) => { if (e.target.closest('[data-new]')) edit(null); const art = e.target.closest('[data-id]'); if (!art) return; const c = el.__rows.find((x) => x.id === +art.dataset.id); if (e.target.closest('[data-edit]')) edit(c); if (e.target.closest('[data-del]')) del(`/api/admin/campaigns/${c.id}`, c.title, load); });
  load();
}

// ================================================================================================ events
const EV_FIELDS = (types) => ({
  basic: [{ name: 'title', label: 'Title', required: true, maxLen: 255 }, { name: 'slug', label: 'Slug', hint: 'Auto-generates from title. Edit manually to customize.', pattern: [/^[a-z0-9_-]+$/, 'Slug may only contain a-z, 0-9, - and _'] }, { name: 'en_title', label: 'English Title', maxLen: 255 }, { name: 'type', label: 'Type', type: 'select', required: true, options: [['', '—'], ...types.map((t) => [t, t])] }, { name: 'reward_point', label: 'Reward Points', type: 'number', int: true, min: 0, required: true }, { name: 'status', label: 'Status', type: 'select', required: true, options: [['active', 'Active'], ['inactive', 'Inactive']] }, { name: 'thumbnail', label: 'Thumbnail URL', type: 'url', span: 2 }, { name: 'description', label: 'Description', type: 'textarea', rows: 3 }, { name: 'en_description', label: 'English Description', type: 'textarea', rows: 3 }],
  more: [{ name: 'start_date', label: 'Start Date', type: 'datetime-local' }, { name: 'end_date', label: 'End Date', type: 'datetime-local', validate: (v, a) => (v && a.start_date && v < a.start_date ? 'End Date must be after Start Date' : null) }, { name: 'social_link', label: 'Social Link', type: 'url' }, { name: 'is_check', label: 'Requires Check', type: 'switch', hint: L('Server kiểm tra điều kiện trước khi cộng điểm (ví dụ đã vào nhóm Telegram).', 'The server verifies the condition before awarding points (e.g. joined the Telegram group).') }, { name: 'details', label: 'Details', type: 'textarea', rows: 3 }, { name: 'en_details', label: 'English Details', type: 'textarea', rows: 3 }],
});
export async function events(ctx) {
  const types = await eventTypes();
  const table = listPage(ctx, { title: 'Events Management', desc: 'Manage and organize your events', actions: `<a class="ad-btn is-sm" href="${adminHref('/admin/events/create')}" data-nav>${icon('plus')}Create Event</a>`, api: '/api/admin/events', key: 'events',
    table: { id: 'events', exportName: 'events', selectable: true, search: { placeholder: 'Search events...' }, filters: [{ key: 'status', label: 'Status', options: [['', 'All Status'], ['active', 'Active'], ['inactive', 'Inactive']] }, { key: 'type', label: 'Type', options: [['', 'Event type...'], ...types.map((t) => [t, t])] }],
      bulkLabel: (n) => `<b>${n}</b> event(s) selected`, bulk: [{ label: 'Activate', icon: 'check', tone: 'ok', run: (ids) => bulk(ids, 'active') }, { label: 'Deactivate', icon: 'x', run: (ids) => bulk(ids, 'inactive') }],
      columns: [
        { key: 'title', label: 'Event', nohide: true, render: (e) => `<div class="ad-row nw"><span class="ad-thumb">${e.thumbnail ? `<img src="${esc(e.thumbnail)}" alt="">` : icon('gift', 's4')}</span><div><p style="color:var(--ad-text);font-weight:500">${esc(e.title)}</p><p class="ad-xs ad-muted ad-mono">${esc(e.slug)}</p></div></div>` },
        { key: 'type', label: 'Type', sort: true, render: (e) => tag(e.type) }, { key: 'reward_point', label: 'Reward Points', cls: 'c-num', sort: true },
        { key: 'status', label: 'Status', sort: true, render: (e) => { const p = phase(e); return `${badge(e.status)} <span class="ad-badge t-${p[2]} nodot">${esc(p[1])}</span>`; } },
        { key: 'start_date', label: 'Start Date', sort: true, render: (e) => date(e.start_date) },
        { key: 'actions', label: 'Actions', cls: 'c-act', nohide: true, render: (e) => `<div class="ad-acts"><a class="ad-act" href="${adminHref('/admin/events/' + e.id)}" data-nav title="View">${icon('eye')}</a><a class="ad-act" href="${adminHref('/admin/events/edit/' + e.id)}" data-nav title="Edit">${icon('pencil')}</a><button type="button" class="ad-act err" data-act="del" title="Delete">${icon('trash')}</button></div>` },
      ],
      rowClick: (e) => ctx.nav('/admin/events/' + e.id), onAction: { del: (e) => del(`/api/admin/events/${e.id}`, e.title, () => table.reload()) } } });
  const bulk = async (ids, status) => { const r = await api.post('/api/admin/events/bulk-update-status', { event_ids: ids, status }); if (!r.ok) { toastErr(r); return false; } toast(`${ids.length} event(s) updated`); };
}
async function eventTypes() { const r = await api.get('/api/config/event-types'); return r.ok && Array.isArray(r.data) ? r.data : ['checkin', 'social', 'referral', 'custom']; }
export async function eventStats(ctx) {
  await statsPage(ctx, { title: 'Event Statistics', crumb: { href: adminHref('/admin/events'), label: 'Events Management' }, load: () => api.get('/api/admin/events/statistics'), cards: (d) => [['Total Events', d.total, 'gift'], ['Active Events', d.active, 'bolt', 'ok'], ['Inactive Events', d.inactive, 'x', 'warn'], ['Total Rewards Distributed', fmt.num(d.total_rewards), 'star', 'info']], groups: (d) => [{ title: 'Events by Type', items: d.by_type.map((x) => ({ label: x.type, value: x.count, display: x.count })) }] });
}
export async function eventForm(ctx) {
  const id = ctx.params.id; const types = await eventTypes(); const F = EV_FIELDS(types);
  const crumb = { href: adminHref('/admin/events'), label: 'Events Management' };
  const toLocal = (s) => (s ? new Date(new Date(s).getTime() + 7 * 3600e3).toISOString().slice(0, 16) : '');
  await formPage(ctx, { title: id ? 'Edit Event' : 'Create Event', crumb, submitLabel: id ? 'Save Changes' : 'Create Event',
    load: id ? async () => { const r = await api.get(`/api/admin/events/${id}`); if (r.ok) r.data = { ...r.data, start_date: toLocal(r.data.start_date), end_date: toLocal(r.data.end_date) }; return r; } : async () => ({ status: 'active', reward_point: 10, type: types[0] }),
    sections: [{ title: 'Basic Information', fields: F.basic }, { title: 'Additional Information', fields: F.more }, { title: 'Configuration', fields: [{ name: 'config', label: L('Form Builder (dot notation, ví dụ telegram.chat_id)', 'Form Builder (dot notation, e.g. telegram.chat_id)'), type: 'kv', span: 2 }] }],
    wire: (form) => autoSlug(form, 'title', 'slug', '-'),
    save: (v) => (id ? api.put(`/api/admin/events/${id}`, v) : api.post('/api/admin/events', v)),
    onSaved: (d) => ctx.nav('/admin/events/' + ((d && d.id) || id)) });
}
export async function eventDetail(ctx) {
  const id = ctx.params.id;
  await detailPage(ctx, { title: 'Event Details', crumb: { href: adminHref('/admin/events'), label: 'Events Management' }, load: () => api.get(`/api/admin/events/${id}`),
    titleOf: (e) => e.title, descOf: (e) => `Slug: <span class="ad-mono">${esc(e.slug)}</span>`,
    actions: (e) => `<a class="ad-btn-2 is-sm" href="${adminHref('/admin/events/edit/' + e.id)}" data-nav>${icon('pencil')}Edit</a><button type="button" class="ad-btn-danger is-sm" data-del>${icon('trash')}Delete</button>`,
    render: (e) => `<div class="ad-grid ad-g2">${card({ title: 'Basic Information', body: `<dl class="ad-kv"><dt>Type</dt><dd>${tag(e.type)}</dd><dt>Reward Points</dt><dd class="ad-num">${e.reward_point}</dd><dt>Status</dt><dd>${badge(e.status)} <span class="ad-badge t-${phase(e)[2]} nodot">${esc(phase(e)[1])}</span></dd><dt>Requires Check</dt><dd>${e.is_check ? 'Yes' : 'No'}</dd></dl>` })}${card({ title: 'Event Dates', body: `<dl class="ad-kv"><dt>Start Date</dt><dd>${dateTime(e.start_date)}</dd><dt>End Date</dt><dd>${e.end_date ? dateTime(e.end_date) : '—'}</dd><dt>Social Link</dt><dd>${e.social_link ? `<a class="ad-link" href="${esc(e.social_link)}" target="_blank" rel="noopener">${esc(e.social_link)}</a>` : '—'}</dd></dl>` })}${card({ title: 'Description', body: `<p class="ad-sm">${esc(e.description || '—')}</p><p class="ad-label" style="margin-top:.75rem">English Description</p><p class="ad-sm ad-muted">${esc(e.en_description || '—')}</p>` })}${card({ title: 'Details', body: `<p class="ad-sm">${esc(e.details || '—')}</p><p class="ad-label" style="margin-top:.75rem">English Details</p><p class="ad-sm ad-muted">${esc(e.en_details || '—')}</p>` })}${card({ title: 'Configuration', body: `<pre class="ad-pre">${esc(JSON.stringify(e.config || {}, null, 2))}</pre>` })}${card({ title: 'Metadata', body: `<dl class="ad-kv"><dt>Created At</dt><dd>${dateTime(e.created_at)}</dd><dt>Updated At</dt><dd>${dateTime(e.updated_at)}</dd><dt>Claims</dt><dd>${e.claims ?? '—'}</dd></dl>` })}</div>`,
    wire: (el, e) => { $('[data-del]', el).onclick = () => del(`/api/admin/events/${e.id}`, e.title, () => ctx.nav('/admin/events')); } });
}

// ================================================================================================ inventory
export async function inventory(ctx) {
  const table = listPage(ctx, { title: 'Inventory Management', desc: L('Vật phẩm đổi điểm (swag) và voucher USDT (cash).', 'Point-redeemable items (swag) and USDT vouchers (cash).'), actions: `<a class="ad-btn is-sm" href="${adminHref('/admin/inventory/create')}" data-nav>${icon('plus')}Add Inventory</a>`, api: '/api/admin/reward-inventory', key: 'reward_inventories',
    table: { id: 'inventory', exportName: 'inventory', selectable: true, search: { placeholder: 'Search by name...' }, filters: [{ key: 'type', label: 'Type', options: [['', 'All Types'], ['swag', 'Swag'], ['cash', 'Cash']] }, { key: 'status', label: 'Status', options: [['', 'All Status'], ['active', 'Active'], ['inactive', 'Inactive']] }, { key: 'stock', label: 'Stock', options: [['', 'All Stock'], ['in', 'In Stock'], ['out', 'Out of Stock']] }],
      bulkLabel: (n) => `<b>${n}</b> item(s) selected`, bulk: [{ label: 'Activate', icon: 'check', tone: 'ok', run: (ids) => bulk(ids, 'active') }, { label: 'Deactivate', icon: 'x', run: (ids) => bulk(ids, 'inactive') }],
      columns: [
        { key: 'name', label: 'Item', nohide: true, render: (i) => `<div class="ad-row nw"><span class="ad-thumb">${icon(i.type === 'cash' ? 'banknotes' : 'gift', 's4')}</span><div><p style="color:var(--ad-text);font-weight:500">${esc(i.name)}</p><p class="ad-xs ad-muted ad-mono">${esc(i.slug)}</p></div></div>` },
        { key: 'type', label: 'Type', sort: true, render: (i) => tag(i.type === 'cash' ? 'Cash' : 'Swag') }, { key: 'point', label: 'Points', cls: 'c-num', sort: true, render: (i) => fmt.num(i.point) },
        { key: 'stock', label: 'Stock', cls: 'c-num', sort: true, render: (i) => (i.stock > 0 ? fmt.num(i.stock) : badge('out_of_stock', 'Out of stock')) }, { key: 'status', label: 'Status', sort: true, render: (i) => badge(i.status) },
        { key: 'actions', label: 'Actions', cls: 'c-act', nohide: true, render: (i) => `<div class="ad-acts"><a class="ad-act" href="${adminHref('/admin/inventory/' + i.id)}" data-nav title="View">${icon('eye')}</a><a class="ad-act" href="${adminHref('/admin/inventory/edit/' + i.id)}" data-nav title="Edit">${icon('pencil')}</a><button type="button" class="ad-act err" data-act="del" title="Delete">${icon('trash')}</button></div>` },
      ],
      rowClick: (i) => ctx.nav('/admin/inventory/' + i.id), onAction: { del: (i) => del(`/api/admin/reward-inventory/${i.id}`, i.name, () => table.reload()) } } });
  const bulk = async (ids, status) => { const r = await api.post('/api/admin/reward-inventory/bulk-update-status', { item_ids: ids, status }); if (!r.ok) { toastErr(r); return false; } toast(`${ids.length} item(s) updated`); };
}
export async function inventoryStats(ctx) {
  await statsPage(ctx, { title: 'Inventory Statistics', refreshLabel: 'Refresh Statistics', crumb: { href: adminHref('/admin/inventory'), label: 'Inventory Management' }, load: () => api.get('/api/admin/reward-inventory/statistics'), cards: (d) => [['Total Items', d.total, 'gift'], ['Active', d.active, 'bolt', 'ok'], ['Inactive', d.inactive, 'x', 'warn'], ['Out of Stock Items', d.out_of_stock, 'alert', 'err'], ['Total Stock Value', fmt.num(d.stock_value) + ' pts', 'coins', 'info']], groups: (d) => [{ title: 'Items by Type', items: d.by_type.map((x) => ({ label: x.type, value: x.count, display: x.count })) }] });
}
export async function inventoryForm(ctx) {
  const id = ctx.params.id; const crumb = { href: adminHref('/admin/inventory'), label: 'Inventory Management' };
  await formPage(ctx, { title: id ? 'Edit Inventory' : 'Add Inventory', crumb, submitLabel: id ? 'Save Changes' : 'Add Inventory',
    load: id ? async () => { const r = await api.get(`/api/admin/reward-inventory/${id}`); if (r.ok) r.data = { ...r.data, cash_amount: r.data.cash_amount_cents != null ? (r.data.cash_amount_cents / 100).toFixed(2) : r.data.cash_amount }; return r; } : async () => ({ type: 'swag', status: 'active', unit: 'pcs', limit_per_user: 0, stock: 0 }),
    sections: [
      { title: 'Basic Information', fields: [{ name: 'type', label: 'Type', type: 'radio', required: true, options: [['swag', 'Swag'], ['cash', 'Cash']] }, { name: 'status', label: 'Status', type: 'select', required: true, options: [['active', 'Active'], ['inactive', 'Inactive']] }, { name: 'name', label: 'Name', required: true, maxLen: 255 }, { name: 'en_name', label: 'English Name', maxLen: 255 }, { name: 'slug', label: 'Slug', hint: 'Auto', pattern: [/^[a-z0-9-]+$/, 'Slug may only contain a-z, 0-9 and -'] }] },
      { title: 'Pricing & Stock', fields: [{ name: 'point', label: 'Points', type: 'number', int: true, min: 1, required: true }, { name: 'unit', label: 'Unit', type: 'select', required: true, options: [['pcs', 'Pieces'], ['set', 'Set'], ['cash', 'Cash']] }, { name: 'stock', label: 'Stock', type: 'number', int: true, min: 0 }, { name: 'cash_amount', label: 'Cash Amount (USDT)', type: 'money', positive: true, validate: (v, a) => (a.type === 'cash' && (v === null || v === '') ? L('Bắt buộc với loại Cash', 'Required for the Cash type') : null) }, { name: 'limit_per_user', label: 'Limit per User', type: 'number', int: true, min: 0, hint: '0 = no limit' }] },
      { title: 'Media & Description', fields: [{ name: 'image', label: 'Image URL', type: 'url', span: 2 }, { name: 'description', label: 'Description', type: 'textarea', span: 2, rows: 3 }] },
    ],
    wire: (form) => autoSlug(form, 'name', 'slug'),
    transform: (v) => { const { cash_amount, ...rest } = v; return { ...rest, cash_amount_cents: cash_amount ?? null, cash_amount: cash_amount != null ? (cash_amount / 100).toFixed(2) : null }; },
    save: (v) => (id ? api.put(`/api/admin/reward-inventory/${id}`, v) : api.post('/api/admin/reward-inventory', v)),
    onSaved: (d) => ctx.nav('/admin/inventory/' + ((d && d.id) || id)) });
}
export async function inventoryDetail(ctx) {
  const id = ctx.params.id;
  await detailPage(ctx, { title: 'Inventory Details', crumb: { href: adminHref('/admin/inventory'), label: 'Inventory Management' }, load: () => api.get(`/api/admin/reward-inventory/${id}`), titleOf: (i) => i.name, descOf: (i) => `${badge(i.status)} ${tag(i.type)}`,
    actions: (i) => `<a class="ad-btn-2 is-sm" href="${adminHref('/admin/inventory/edit/' + i.id)}" data-nav>${icon('pencil')}Edit</a><button type="button" class="ad-btn-danger is-sm" data-del>${icon('trash')}Delete</button>`,
    render: (i) => `<div class="ad-grid ad-g2">${card({ title: 'Pricing & Stock', body: `<dl class="ad-kv"><dt>Points Required</dt><dd class="ad-num">${fmt.num(i.point)}</dd><dt>Cash Amount (USDT)</dt><dd class="ad-num">${i.type === 'cash' ? fmt.money(cents(i, 'cash_amount')) : '—'}</dd><dt>Stock</dt><dd class="ad-num">${i.stock}</dd><dt>Limit per User</dt><dd>${i.limit_per_user || 'No limit'}</dd><dt>Available Countries</dt><dd>${esc((i.countries || []).join(', ') || 'All')}</dd></dl>` })}${card({ title: 'Description', body: `<p class="ad-sm">${esc(i.description || '—')}</p>` })}</div>`,
    wire: (el, i) => { $('[data-del]', el).onclick = () => del(`/api/admin/reward-inventory/${i.id}`, i.name, () => ctx.nav('/admin/inventory')); } });
}

// ================================================================================================ /admin/reward-histories
const RH = ['Pending', 'Delivery', 'Complete']; const RH_T = { Pending: 'warn', Delivery: 'info', Complete: 'success' };
export async function rewardHistories(ctx) {
  let editing = null;
  const table = listPage(ctx, { title: 'Reward Histories', desc: 'Manage user redemptions (swag and cash)', api: '/api/admin/reward-histories', key: 'reward_histories',
    table: { id: 'reward-histories', exportName: 'reward-histories', search: { placeholder: 'Note contains...' }, filters: [{ key: 'type', label: 'Type', options: [['', 'All types'], ['swag', 'Swag'], ['cash', 'Cash']] }, { key: 'status', label: 'Status', options: [['', 'All statuses'], ...RH.map((s) => [s, s])] }],
      toolbarRight: `<input class="ad-input is-sm" style="width:7rem" placeholder="User ID" data-uid inputmode="numeric"><button type="button" class="ad-btn-2 is-sm" data-reload>${icon('refresh')}Reload</button>`,
      mapQuery: undefined,
      columns: [
        { key: 'id', label: 'ID', cls: 'c-num c-tight' },
        { key: 'user', label: 'User', render: (h) => `${esc(userName(h.user))}<br><span class="ad-xs ad-muted">#${h.user_id} · ${esc(h.user && h.user.email)}</span>`, csv: (h) => h.user && h.user.email },
        { key: 'type', label: 'Type', render: (h) => `${tag(h.type)} <span class="ad-xs ad-muted">${esc(h.item_name || '')}</span>` }, { key: 'point', label: 'Points', cls: 'c-num', render: (h) => fmt.num(h.point) }, { key: 'quantity', label: 'Qty', cls: 'c-num' },
        { key: 'status', label: 'Status', render: (h) => (editing === h.id ? `<select class="ad-select is-sm" data-e-status>${RH.map((s) => `<option${s === h.status ? ' selected' : ''}>${s}</option>`).join('')}</select>` : badge(h.status, h.status, RH_T[h.status])) },
        { key: 'note', label: 'Note', render: (h) => (editing === h.id ? `<input class="ad-input is-sm" data-e-note value="${esc(h.note || '')}" style="min-width:12rem">` : `<span class="ad-sm ad-muted">${esc(h.note || '—')}</span>`) },
        { key: 'actions', label: '', cls: 'c-act', nohide: true, render: (h) => (editing === h.id ? `<div class="ad-acts"><button type="button" class="ad-btn is-xs" data-act="save">Save</button><button type="button" class="ad-btn-ghost is-xs" data-act="cancel">Cancel</button></div>` : `<button type="button" class="ad-btn-2 is-xs" data-act="edit">${icon('pencil')}Edit</button>`) },
      ],
      onAction: {
        edit: (h, b, t) => { editing = h.id; t.paintBody(); },
        cancel: (h, b, t) => { editing = null; t.paintBody(); },
        save: async (h, b, t) => { const tr = b.closest('tr'); const r = await api.patch(`/api/admin/reward-histories/${h.id}`, { status: $('[data-e-status]', tr).value, note: $('[data-e-note]', tr).value || null }); if (!r.ok) return toastErr(r); toast('Updated'); editing = null; t.reload(); },
      } } });
  const el = ctx.el; let tm;
  el.addEventListener('input', (e) => { if (e.target.matches('[data-uid]')) { clearTimeout(tm); tm = setTimeout(() => { table.state.filters.user_id = e.target.value.trim(); table.state.page = 1; table.reload(); }, 400); } });
  el.addEventListener('click', (e) => { if (e.target.closest('[data-reload]')) table.reload(); });
}
