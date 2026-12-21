/* BackComTrader /app — Support tickets runtime (/support, /support/new, /support/<id>). OWNER: app builder 2.
 * Port of pages_dashboard_support / _create / _[id] (ledger APP-116; vectors APP-V33…V35, V226…V228).
 * Live conversations use the authenticated ticket API. Demo fixtures stay in this browser.
 */
import { api, t, lang, appHref, registerMock, loadMock, demoDb, isDemo } from './api.js';
import { ready, notifications } from './shell.js';
import { $, h, ok, err, seg, ICON } from './tools.js';
import { composeAttachments, messageFiles, supportSendError, watchSupport } from './support-composer.js';

// Only fixture IDs have prebuilt numeric routes. Use the generic detail page for live conversations.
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
const L = (vi, en) => lang === 'vi' ? vi : en;
const chip = (status) => `<span class="sp-st is-${h(['open', 'pending', 'closed'].includes(status) ? status : 'closed')}">${h(S(`status.${status}`))}</span>`;
const cat = (c) => `<span class="sp-cat">${h(S(`category.${c}`) === `dashboard/support:category.${c}` ? c : S(`category.${c}`))}</span>`;

async function initList(root) {
  const box = $('[data-sp-list]', root);
  const input = $('[data-sp-search]', root);
  const unread = $('[data-sp-unread]', root);
  let list = [], previous;
  const draw = () => {
    const query = input.value.trim().toLocaleLowerCase();
    const rows = list.filter(x => (!unread.checked || x.unread) &&
      (!query || `${x.subject} #${x.id} ${x.last_message || ''}`.toLocaleLowerCase().includes(query)));
    if (!rows.length) {
      box.innerHTML = `<div class="sp-empty"><span class="sp-empty-ic">${ICON.chat}</span><p class="sp-empty-t">${h(query || unread.checked ? L('Không có cuộc trò chuyện phù hợp', 'No matching conversations') : S('empty_title'))}</p>${!query && !unread.checked ? `<p class="sp-empty-d">${h(S('empty_hint'))}</p>` : ''}</div>`;
      return;
    }
    box.innerHTML = `<ul class="ap-card sp-list">${rows.map(x => `<li><a class="sp-row" href="${ticketHref(x.id)}"><span class="sc-avatar">${ICON.chat}</span><div class="pk-minw0 sp-row-m"><div class="sp-row-t">${x.unread ? `<span class="sp-dot" title="${h(S('unread'))}"></span>` : ''}<p class="sp-subj">${h(x.subject)}</p></div>${x.last_message !== null && x.last_message !== undefined ? `<p class="sp-preview">${h(x.last_message || L('Tệp đính kèm', 'Attachment'))}</p>` : ''}<div class="sp-row-s">${cat(x.category)}<span>#${h(x.id)}</span><span>·</span><span>${h(ticketRel(x.updated_at || x.last_reply_at || x.created_at))}</span></div></div>${chip(x.status)}</a></li>`).join('')}</ul>`;
  };
  const load = async () => {
    if (!root.isConnected) return;
    const r = await api.get('/api/user/tickets');
    if (!r.ok) {
      if (!previous) box.textContent = L('Chưa tải được hỗ trợ. Đang thử lại…', 'Could not load support. Retrying…');
      return;
    }
    const next = r.data?.tickets || [];
    const fingerprint = JSON.stringify(next);
    if (fingerprint === previous) return;
    previous = fingerprint;
    list = next;
    draw();
  };
  input.addEventListener('input', draw);
  unread.addEventListener('change', draw);
  watchSupport(load, { ms: 12000 });
  await load();
}

function initCreate(root) {
  const form = $('[data-sp-form]', root);
  const btn = $('[data-sp-submit]', form);
  const submitLabel = btn.textContent;
  let category = 'general';
  seg($('.sp-cats', form), 'data-cat', (v) => { category = v; });
  let sending = false;
  const check = () => { btn.disabled = sending || form.elements.subject.value.trim().length < 3
    || !(files.count || form.elements.content.value.trim().length >= 5); };
  const files = composeAttachments(form, { label: L, change: check });
  form.addEventListener('input', check);
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); check(); if (btn.disabled) return;
    sending = true; files.lock(true); btn.disabled = true; btn.innerHTML = `${ICON.spin}${h(submitLabel)}`;
    const r = await api.request('POST', '/api/user/tickets', files.request({ subject: form.elements.subject.value.trim(), category, content: form.elements.content.value.trim() }));
    if (r.ok) { ok(S('create.created')); const id = r.data && r.data.id; location.href = id ? ticketHref(id) : appHref('/support'); return; }
    err(supportSendError(r, L));
    sending = false; files.lock(false); btn.textContent = submitLabel; check();
  });
}

async function initDetail(root) {
  const box = $('[data-sp-thread]', root);
  let id = root.dataset.id || new URLSearchParams(location.search).get('id') || location.pathname.replace(/\/+$/, '').split('/').pop();
  if (!validTicketId(id)) { box.innerHTML = `<p class="pk-dash">${h(S('not_found'))}</p>`; return; }
  const endpoint = `/api/user/tickets/${id}`;
  let sending = false, closing = false, newest = 0, gotData = false;
  box.classList.add('sc-panel');
  box.innerHTML = `<header class="sp-dhead"><div class="pk-minw0"><h1 class="pk-h1 sp-dtitle"></h1><div class="sp-row-s" data-sc-info></div></div>
    <button type="button" class="ap-btn-ghost is-sm" data-sp-close hidden>${ICON.check}${h(S('close'))}</button></header>
    <p data-sc-status class="sc-status" role="status"></p>
    <ul class="sp-thread sc-thread" role="log" tabindex="0" aria-label="${h(L('Lịch sử tin nhắn', 'Message history'))}"></ul>
    <button type="button" class="ap-btn-ghost is-sm sc-latest" data-sc-latest hidden>${h(L('Xem tin nhắn mới ↓', 'View newest messages ↓'))}</button>
    <p class="sp-closed" data-sc-closed hidden>${h(S('closed_note'))}</p>
    <form class="sp-reply" data-sp-reply hidden><textarea rows="2" maxlength="5000" name="content" placeholder="${h(S('reply_placeholder'))}" aria-label="${h(S('reply_placeholder'))}"></textarea>
    <div class="sp-reply-f"><span class="pk-hint">Ctrl + Enter</span><button type="submit" class="ap-btn is-sm" data-sp-send disabled>${h(S('send'))}</button></div></form>`;
  const thread = $('.sp-thread', box);
  const form = $('[data-sp-reply]', box);
  const ta = form.elements.content;
  const send = $('[data-sp-send]', form);
  const close = $('[data-sp-close]', box);
  const latest = $('[data-sc-latest]', box);
  const status = $('[data-sc-status]', box);
  const jump = () => { thread.scrollTop = thread.scrollHeight; latest.hidden = true; };
  latest.onclick = jump;
  const updateSend = () => { send.disabled = sending || !(ta.value.trim() || files.count); };
  const files = composeAttachments(form, { label: L, change: updateSend });
  const apply = (tk, forceScroll = false) => {
    const nearBottom = !gotData || thread.scrollHeight - thread.scrollTop - thread.clientHeight < 80;
    const contents = tk.contents || [];
    const next = contents.filter(m => Number(m.id) > newest);
    if (next.length) {
      thread.insertAdjacentHTML('beforeend', next.map((c, i) => {
        const role = c.author || c.sender || c.role || 'customer';
        if (role === 'system') return `<li class="sp-sys"><p>${h(c.content)}</p></li>`;
        const me = role === 'you' || role === 'customer';
        return `<li class="sp-msg${me ? ' is-me' : ''}"><div class="sp-bubble"><p class="sp-who">${h(me ? S('you') : S('staff'))} · <span title="${h(new Date(c.created_at).toLocaleString(lang))}">${h(ticketRel(c.created_at))}</span></p>${c.content ? `<p class="sp-txt">${h(c.content)}</p>` : ''}${messageFiles(c, h, i >= next.length - 4)}</div></li>`;
      }).join(''));
      newest = Math.max(newest, ...next.map(m => Number(m.id)));
      if (nearBottom || forceScroll) jump(); else latest.hidden = false;
    }
    gotData = true;
    $('.sp-dtitle', box).textContent = tk.subject;
    $('[data-sc-info]', box).innerHTML = `${cat(tk.category)}<span>#${h(tk.id)}</span>${chip(tk.status)}`;
    $('[data-sc-closed]', box).hidden = tk.status !== 'closed';
    close.hidden = tk.status === 'closed';
    form.hidden = false;
    status.textContent = '';
  };
  const load = async () => {
    if (!root.isConnected || sending || closing) return;
    const r = await api.get(endpoint);
    if (!r.ok || !r.data) {
      status.textContent = r.status === 404 ? S('not_found') : L('Kết nối gián đoạn. Đang thử lại…', 'Connection interrupted. Reconnecting…');
      if (r.status === 404) stop();
      return;
    }
    if (!root.isConnected || sending || closing) return;
    apply(r.data);
    if (r.data.unread) notifications.refresh?.();
  };
  const stop = watchSupport(load);
  ta.addEventListener('input', updateSend);
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (send.disabled) return;
    sending = true;
    files.lock(true);
    updateSend();
    const r = await api.request('POST', endpoint + '/contents', files.request({ content: ta.value.trim() }));
    sending = false;
    files.lock(false);
    if (r.ok) {
      ta.value = ''; files.clear();
      if (r.data?.id) apply(r.data, true); else { await load(); jump(); }
    } else err(supportSendError(r, L));
    updateSend();
  });
  close.onclick = async () => {
    closing = true;
    close.disabled = true;
    const r = await api.put(endpoint, { status: 'closed' });
    closing = false;
    close.disabled = false;
    if (r.ok) { ok(S('closed_ok')); if (r.data?.id) apply(r.data); else await load(); } else err(S('failed'));
  };
  await load();
}

const root = $('[data-sp]');
if (root) ready.then(() => { const k = root.dataset.sp; if (k === 'list') initList(root); else if (k === 'create') initCreate(root); else initDetail(root); });
