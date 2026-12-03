/* BackComTrader /app — Support tickets runtime (/support, /support/new, /support/<id>). OWNER: app builder 2.
 * Port of pages_dashboard_support / _create / _[id] (ledger APP-116; vectors APP-V33…V35, V226…V228).
 * Demo only until the backend exists: tickets you create live in demoDb (this browser) and nobody receives them.
 */
import { api, t, lang, appHref, registerMock, loadMock, demoDb, isDemo } from './api.js';
import { ready } from './shell.js';
import { $, $$, h, ok, err, seg, ICON } from './tools.js';

// Ticket URL. The backend rewrites /app/support/<id> to the /support/_ticket template; the static build only has pages for
// the demo fixtures, so tickets created in demo mode (ids >= 2000, kept in this browser) open the template with ?id=.
// Only the demo tickets have their own static page; a real ticket opens the generic page by query (no server rewrite
// exists for /app/support/<id>, so a path link would 404 on a direct load).
const ticketHref = (id) => appHref(isDemo() && Number(id) < 2000 ? `/support/${id}` : `/support/ticket?id=${encodeURIComponent(id)}`);

// ============================================================================ pure logic
/** Ticket relative time (pages_dashboard_support L65): just now / Nm / Nh / Nd ago (< 30 days), VI variants. */
export function ticketRel(d, l = lang, nowMs = Date.now()) {
  if (!d) return '';
  const r = Math.max(0, (nowMs - new Date(d).getTime()) / 1e3), vi = l === 'vi';
  if (r < 60) return vi ? 'vừa xong' : 'just now';
  const s = Math.floor(r / 60); if (s < 60) return vi ? `${s} phút trước` : `${s}m ago`;
  const a = Math.floor(s / 60); if (a < 24) return vi ? `${a} giờ trước` : `${a}h ago`;
  const i = Math.floor(a / 24);
  return i < 30 ? (vi ? `${i} ngày trước` : `${i}d ago`) : new Date(d).toLocaleDateString(vi ? 'vi-VN' : 'en-US', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
/** Create form gate (create L15): subject trimmed >= 3 and content trimmed >= 5. */
export const supportReady = (subject, content) => String(subject || '').trim().length >= 3 && String(content || '').trim().length >= 5;
/** Ticket id must be digits ([id] L155). */
export const validTicketId = (id) => /^\d+$/.test(String(id || ''));
export const logic = { ticketRel, supportReady, validTicketId };

// ============================================================================ demo handlers
const M = () => loadMock('support');
const mine = () => demoDb.get('sp_tickets', []);
const statusOf = (id, base) => demoDb.get('sp_status', {})[id] || base;
async function allTickets() {
  const base = (await M())['GET /user/tickets'].data.tickets;
  return [...mine(), ...base].map((x) => ({ ...x, status: statusOf(x.id, x.status), unread: demoDb.get('sp_read', []).includes(x.id) ? false : x.unread }));
}
registerMock('GET', '/api/user/tickets', async () => { const list = await allTickets(); return { message: null, data: { tickets: list, unread: list.filter((x) => x.unread).length } }; });
registerMock('GET', '/api/user/tickets/{id}', async ({ params }) => {
  const id = Number(params.id);
  const m = await M();
  const base = m[`GET /user/tickets/${id}`];
  const own = mine().find((x) => x.id === id);
  if (!base && !own) return { status: 404, success: false, message: 'Ticket not found.' };
  const d = own ? { ...own, contents: own.contents || [] } : { ...base.data };
  const read = demoDb.get('sp_read', []); if (!read.includes(id)) demoDb.set('sp_read', [...read, id]);
  return { data: { ...d, status: statusOf(id, d.status), contents: [...(d.contents || []), ...demoDb.get(`sp_replies_${id}`, [])] } };
});
registerMock('POST', '/api/user/tickets', async ({ body }) => {
  if (!supportReady(body.subject, body.content)) return { status: 422, message: 'validation_failed', errors: { subject: ['min'] } };
  const id = 2000 + mine().length + 1;
  const now = new Date().toISOString();
  demoDb.set('sp_tickets', [{ id, subject: String(body.subject).trim(), category: body.category || 'general', status: 'open', unread: false, created_at: now, last_reply_at: now, contents: [{ id: 1, sender: 'customer', content: String(body.content).trim(), created_at: now }] }, ...mine()]);
  return { status: 201, message: 'Ticket created', data: { id } };
});
registerMock('POST', '/api/user/tickets/{id}/contents', async ({ params, body }) => {
  const id = Number(params.id);
  const k = `sp_replies_${id}`;
  demoDb.set(k, [...demoDb.get(k, []), { id: Date.now(), sender: 'customer', content: String(body.content || '').trim(), created_at: new Date().toISOString() }]);
  const st = demoDb.get('sp_status', {}); if (st[id] === 'closed' || st[id] === 'pending') { st[id] = 'open'; demoDb.set('sp_status', st); }
  return { message: 'Message sent', data: {} };
});
registerMock('PUT', '/api/user/tickets/{id}', async ({ params, body }) => { const st = demoDb.get('sp_status', {}); st[Number(params.id)] = body.status || 'closed'; demoDb.set('sp_status', st); return { message: 'Ticket updated', data: {} }; });

// ============================================================================ UI
const S = (k, v) => t(`dashboard/support:${k}`, v);
const chip = (status) => `<span class="sp-st is-${h(['open', 'pending', 'closed'].includes(status) ? status : 'closed')}">${h(S(`status.${status}`))}</span>`;
const cat = (c) => `<span class="sp-cat">${h(S(`category.${c}`) === `dashboard/support:category.${c}` ? c : S(`category.${c}`))}</span>`;

async function initList(root) {
  const box = $('[data-sp-list]', root);
  const r = await api.get('/api/user/tickets');
  const list = (r.ok && r.data && r.data.tickets) || [];
  if (!list.length) {
    box.innerHTML = `<div class="sp-empty"><span class="sp-empty-ic">${ICON.chat}</span><p class="sp-empty-t">${h(S('empty_title'))}</p><p class="sp-empty-d">${h(S('empty_hint'))}</p></div>`;
    return;
  }
  box.innerHTML = `<ul class="ap-card sp-list">${list.map((x) => `<li><a class="sp-row" href="${ticketHref(x.id)}"><div class="pk-minw0 sp-row-m"><div class="sp-row-t">${x.unread ? `<span class="sp-dot" title="${h(S('unread'))}"></span>` : ''}<p class="sp-subj">${h(x.subject)}</p></div><div class="sp-row-s">${cat(x.category)}<span>#${h(x.id)}</span><span>·</span><span>${h(ticketRel(x.last_reply_at || x.created_at))}</span></div></div>${x.unread ? `<span class="sp-new">${h(S('unread'))}</span>` : ''}${chip(x.status)}</a></li>`).join('')}</ul>`;
}

function initCreate(root) {
  const form = $('[data-sp-form]', root);
  const btn = $('[data-sp-submit]', form);
  let category = 'general';
  seg($('.sp-cats', form), 'data-cat', (v) => { category = v; });
  const check = () => { btn.disabled = !supportReady(form.subject.value, form.content.value); };
  form.addEventListener('input', check);
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); check(); if (btn.disabled) return;
    btn.disabled = true; btn.innerHTML = `${ICON.spin}${h(S('create.submit'))}`;
    const r = await api.post('/api/user/tickets', { subject: form.subject.value.trim(), category, content: form.content.value.trim() });
    if (r.ok) { ok(S('create.created')); const id = r.data && r.data.id; location.href = id ? ticketHref(id) : appHref('/support'); return; }
    err(r.message && typeof r.message === 'string' && r.message !== 'validation_failed' ? r.message : S('failed'));
    btn.textContent = S('create.submit'); check();
  });
}

async function initDetail(root) {
  const box = $('[data-sp-thread]', root);
  let id = root.dataset.id || new URLSearchParams(location.search).get('id') || location.pathname.replace(/\/+$/, '').split('/').pop();
  if (!validTicketId(id)) { box.innerHTML = `<p class="pk-dash">${h(S('not_found'))}</p>`; return; }
  let ticket = null, timer = null;
  const draw = () => {
    const tk = ticket;
    const msgs = (tk.contents || []).map((c) => {
      const role = c.sender || c.role || 'customer';
      if (role === 'system') return `<li class="sp-sys"><p>${h(c.content)}</p></li>`;
      const me = role === 'customer';
      return `<li class="sp-msg${me ? ' is-me' : ''}"><div class="sp-bubble"><p class="sp-who">${h(me ? S('you') : S('staff'))} · <span>${h(ticketRel(c.created_at))}</span></p><p class="sp-txt">${h(c.content)}</p></div></li>`;
    }).join('');
    box.innerHTML = `<header class="sp-dhead"><div class="pk-minw0"><h1 class="pk-h1 sp-dtitle">${h(tk.subject)}</h1><div class="sp-row-s">${cat(tk.category)}<span>#${h(tk.id)}</span>${chip(tk.status)}</div></div>${tk.status !== 'closed' ? `<button type="button" class="ap-btn-ghost is-sm" data-sp-close>${ICON.check}${h(S('close'))}</button>` : ''}</header>
<ul class="sp-thread">${msgs}</ul>
${tk.status === 'closed' ? `<p class="sp-closed">${h(S('closed_note'))}</p>` : ''}
<form class="sp-reply" data-sp-reply><textarea rows="3" name="content" placeholder="${h(S('reply_placeholder'))}" aria-label="${h(S('reply_placeholder'))}"></textarea><div class="sp-reply-f"><span class="pk-hint">Ctrl + Enter</span><button type="submit" class="ap-btn is-sm" data-sp-send disabled>${h(S('send'))}</button></div></form>`;
    const f = $('[data-sp-reply]', box);
    const ta = f.content, send = $('[data-sp-send]', f);
    ta.addEventListener('input', () => { send.disabled = !ta.value.trim(); });
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); f.requestSubmit(); } });
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); const v = ta.value.trim(); if (!v) return;
      send.disabled = true; send.innerHTML = ICON.spin;
      const r = await api.post(`/api/user/tickets/${id}/contents`, { content: v });
      if (r.ok) { ok(S('sent')); await load(); } else { err(S('failed')); send.disabled = false; send.textContent = S('send'); }
    });
    const c = $('[data-sp-close]', box);
    if (c) c.addEventListener('click', async () => { c.disabled = true; const r = await api.put(`/api/user/tickets/${id}`, { status: 'closed' }); if (r.ok) { ok(S('closed_ok')); await load(); } else { err(S('failed')); c.disabled = false; } });
  };
  const load = async () => {
    const r = await api.get(`/api/user/tickets/${id}`);
    if (!r.ok || !r.data) { clearInterval(timer); box.innerHTML = `<p class="pk-dash">${h(S('not_found'))}</p>`; return false; }
    const typing = document.activeElement && document.activeElement.name === 'content' && document.activeElement.value;
    ticket = r.data; if (!typing) draw();
    return true;
  };
  if (await load()) timer = setInterval(() => { if (!document.hidden) load(); }, 30000);
}

const root = $('[data-sp]');
if (root) ready.then(() => { const k = root.dataset.sp; if (k === 'list') initList(root); else if (k === 'create') initCreate(root); else initDetail(root); });
