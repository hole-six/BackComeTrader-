/* Shared screen builders for the config-driven screens (lists, forms, detail, stats). OWNER: admin-ui. */
import { $, $$, esc, L, adminHref, dateTime } from '../core.js';
import { api, listOf, errText } from '../api.js';
import { icon, pageHeader, card, kpi, badge, errorBox, toast, toastErr, confirm, fieldsHtml, readFields, wireFields, showErrors, DataTable, loading, hbars, empty } from '../ui.js';

/** listPage(ctx, {title, desc, actions, top: async(el)=>html, table: DataTable opts, api, key, mapQuery(s)}) -> table */
export function listPage(ctx, o) {
  const { el } = ctx;
  el.innerHTML = `${pageHeader({ title: o.title, desc: o.desc, actions: o.actions || '' })}<div class="ad-stack">${o.top ? '<div data-top></div>' : ''}<div data-table></div></div>`;
  if (o.top) Promise.resolve(o.top()).then((h) => { const t = $('[data-top]', el); if (t && ctx.alive()) t.innerHTML = h; });
  const fetch = o.table.fetch || (async (s) => {
    const r = await api.get(o.api, { page: s.page, per_page: s.perPage, search: s.q || undefined, sort_by: s.sort || undefined, sort_direction: s.sort ? s.dir : undefined, ...(o.tabKey && s.tab !== undefined ? { [o.tabKey]: s.tab } : {}), ...Object.fromEntries(Object.entries(s.filters).filter(([, v]) => v !== '')), ...(o.mapQuery ? o.mapQuery(s) : {}) });
    if (!r.ok) return { error: errText(r, L) };
    const l = listOf(r, o.key);
    // o.rowFilter: drop rows client-side (Supported brokers: venues BackComTrader does not offer)
    if (o.rowFilter) { const rows = l.rows.filter(o.rowFilter); return { rows, total: l.total - (l.rows.length - rows.length), lastPage: l.lastPage, page: l.page }; }
    return { rows: l.rows, total: l.total, lastPage: l.lastPage, page: l.page };
  });
  return new DataTable($('[data-table]', el), { ...o.table, fetch });
}

/** formPage(ctx, {title, desc, crumb, sections:[{title, fields}], load, save, submitLabel, successLabel, onSaved}) */
export async function formPage(ctx, o) {
  const { el } = ctx;
  el.innerHTML = `${pageHeader({ title: o.title, desc: o.desc, crumb: o.crumb })}<div class="ad-card pad">${loading(6)}</div>`;
  let values = {};
  if (o.load) { const r = await o.load(); if (r && r.ok === false) { el.innerHTML = pageHeader({ title: o.title, crumb: o.crumb }) + `<div class="ad-card">${errorBox(errText(r, L), false)}</div>`; return; } values = (r && (r.data || r)) || {}; }
  if (!ctx.alive()) return;
  const all = o.sections.flatMap((s) => s.fields);
  el.innerHTML = `${pageHeader({ title: o.title, desc: o.desc, crumb: o.crumb, actions: o.actions || '' })}<form class="ad-form" novalidate data-fp>${o.sections.map((s) => `<section class="ad-fsec">${s.title ? `<h3>${esc(s.title)}</h3>` : ''}${s.html ? `<div class="ad-fbody">${s.html(values)}</div>` : `<div class="ad-fgrid">${fieldsHtml(s.fields, values)}</div>`}</section>`).join('')}<div class="ad-factions"><a class="ad-btn-2" href="${esc(o.crumb ? o.crumb.href : adminHref('/admin'))}" data-nav>${L('Huỷ', 'Cancel')}</a><button type="submit" class="ad-btn" data-save>${icon('check')}${esc(o.submitLabel || L('Lưu', 'Save'))}</button></div></form>`;
  const form = $('[data-fp]', el); wireFields(form);
  if (o.wire) o.wire(form, values);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { values: v, ok } = readFields(form, all); if (!ok) return;
    const b = $('[data-save]', el); b.disabled = true; const old = b.innerHTML; b.innerHTML = `<span class="ad-spin sm"></span> ${L('Đang lưu…', 'Saving...')}`;
    const r = await o.save(o.transform ? o.transform(v, values) : v);
    b.disabled = false; b.innerHTML = old;
    if (!r.ok) { if (r.errors) showErrors(form, r.errors); return toastErr(r); }
    toast(o.successLabel || (r.message && !/^ok$/i.test(r.message) ? r.message : L('Đã lưu', 'Saved')));
    if (o.onSaved) o.onSaved(r.data);
  });
}

/** detailPage(ctx, {title, crumb, load, render(data)->html, actions(data)->html, wire(el,data)}) */
export async function detailPage(ctx, o) {
  const { el } = ctx;
  el.innerHTML = `${pageHeader({ title: o.title, crumb: o.crumb })}<div class="ad-card pad">${loading(6)}</div>`;
  const r = await o.load();
  if (!ctx.alive()) return;
  if (!r.ok) { el.innerHTML = pageHeader({ title: o.title, crumb: o.crumb }) + `<div class="ad-card">${errorBox(errText(r, L), false)}</div>`; return; }
  const d = r.data;
  el.innerHTML = `${pageHeader({ title: o.titleOf ? o.titleOf(d) : o.title, desc: o.descOf ? o.descOf(d) : '', crumb: o.crumb, actions: o.actions ? o.actions(d) : '' })}${o.render(d)}`;
  if (o.wire) o.wire(el, d);
}

/** statsPage(ctx, {title, crumb, load, cards(d)->[[label, value, ic, tone]], groups(d)->[{title, items:[{label,value}]}]}) */
export async function statsPage(ctx, o) {
  const { el } = ctx;
  const draw = async () => {
    el.innerHTML = `${pageHeader({ title: o.title, crumb: o.crumb, actions: `<button type="button" class="ad-btn-2 is-sm" data-refresh>${icon('refresh')}${o.refreshLabel || L('Làm mới', 'Refresh')}</button>` })}<div class="ad-card pad">${loading(4)}</div>`;
    const r = await o.load(); if (!ctx.alive()) return;
    const body = r.ok ? `<div class="ad-stack"><div class="ad-grid ad-g4 keep2">${o.cards(r.data).map(([l, v, ic, tn]) => kpi({ label: l, value: v, ic, tn })).join('')}</div>${(o.groups ? o.groups(r.data) : []).map((g) => card({ title: g.title, body: hbars(g.items) })).join('')}</div>` : `<div class="ad-card">${errorBox(errText(r, L))}</div>`;
    el.innerHTML = `${pageHeader({ title: o.title, crumb: o.crumb, actions: `<button type="button" class="ad-btn-2 is-sm" data-refresh>${icon('refresh')}${o.refreshLabel || L('Làm mới', 'Refresh')}</button>` })}${body}`;
    $('[data-refresh]', el).onclick = draw; const rt = $('[data-retry]', el); if (rt) rt.onclick = draw;
  };
  await draw();
}

/** Delete with confirm, then callback. */
export async function del(url, label, after) {
  if (await confirm({ title: L('Xoá?', 'Delete?'), desc: L(`Xoá <b>${esc(label)}</b>? Không hoàn tác được.`, `Delete <b>${esc(label)}</b>? This cannot be undone.`), tone: 'danger', confirmLabel: L('Xoá', 'Delete'), run: () => api.del(url) })) { toast(L('Đã xoá', 'Deleted')); after && after(); }
}
export const slugify = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Wire "auto slug" from a title input to a slug input until the slug is edited by hand. */
export function autoSlug(form, from = 'title', to = 'slug', sep = '-') {
  const a = form.querySelector(`[name="${from}"]`), b = form.querySelector(`[name="${to}"]`); if (!a || !b) return;
  let manual = !!b.value;
  b.addEventListener('input', () => { manual = !!b.value; });
  a.addEventListener('input', () => { if (!manual) b.value = slugify(a.value).replace(/-/g, sep); });
}
export const yesNo = (v) => (v ? L('Có', 'Yes') : L('Không', 'No'));
export { dateTime };
