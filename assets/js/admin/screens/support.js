import { $, $$, esc, L, uiLang, adminHref, dateTime, download, toCsv } from '../core.js';
import { api, errText, listOf, request } from '../api.js';
import { icon } from '../ui.js';
import { composeAttachments, messageFiles, supportSendError, watchSupport } from '../../app/support-composer.js';

const endpoint = '/api/admin/tickets';
const compact = () => matchMedia('(max-width: 760px)').matches;
const label = () => L('Hỗ trợ trực tuyến', 'Online support');
const categories = { general: L('Chung', 'General'), account: L('Tài khoản', 'Account'), withdraw: L('Rút tiền', 'Withdrawal'), rebate: L('Hoàn phí', 'Rebates'), wallet_verify: L('Xác minh ví', 'Wallet verification'), wallet_verification: L('Xác minh ví', 'Wallet verification') };
const states = { open: L('Chờ trả lời', 'Awaiting reply'), pending: L('Chờ khách', 'Awaiting customer'), closed: L('Đã đóng', 'Closed') };
const walletStates = {
  awaiting_video: L('Chờ khách quay video', 'Awaiting video'), pending: L('Chờ duyệt video', 'Video awaiting review'),
  approved: L('Đã duyệt', 'Approved'), rejected: L('Đã từ chối', 'Rejected'), expired: L('Hết hạn', 'Expired'),
};
const nameOf = t => t.user?.name || t.user?.email || L('Khách', 'Visitor');
const initials = name => String(name).trim().split(/\s+/).slice(-2).map(word => [...word][0] ?? '').join('').toLocaleUpperCase();
const avatar = (name, id, staff = false) => `<span aria-hidden="true" class="mi-avatar mi-tone-${Number(id || 0) % 4}${staff ? ' mi-team' : ''}">${esc(staff ? 'B' : initials(name) || '·')}</span>`;
const guest = () => L('Khách vãng lai', 'Guest visitor');
const moreIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
const dateLabel = timestamp => Number.isFinite(Date.parse(timestamp)) ? new Intl.DateTimeFormat(uiLang, { dateStyle: 'medium' }).format(new Date(timestamp)) : '';
const clockTime = timestamp => Number.isFinite(Date.parse(timestamp)) ? new Intl.DateTimeFormat(uiLang, { hour: '2-digit', minute: '2-digit' }).format(new Date(timestamp)) : '';
const shortTime = timestamp => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const today = new Date();
  return new Intl.DateTimeFormat(uiLang, date.toDateString() === today.toDateString()
    ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' }).format(date);
};
const csvCell = value => /^[\s\u0000-\u001f]*[=+@-]/.test(String(value ?? '')) ? "'" + value : value;

export async function supportInbox(ctx) {
  const { el } = ctx;
  let alive = true, active = Number(ctx.params.id) || null, list = [], rowsKey, leftSeq = 0, threadSeq = 0, page = 1, pages = 1;
  let filter = '', leftTimer, details, loadedKey = '', initial = !active;
  const drafts = new Map();
  el.innerHTML = `<section class="mi-shell">
    <header class="mi-title"><div class="mi-title-icon">${icon('lifebuoy')}</div><div><h1>${esc(label())}</h1><p>${esc(L('Hộp thư khách hàng', 'Customer inbox'))}</p></div>
      <a class="mi-action mi-ann" href="${adminHref('/admin/announcements')}" data-nav>${icon('bell')}${esc(L('Thông báo tổng', 'Announcements'))}</a>
    </header>
    <div class="mi-workspace${active ? ' mi-active' : ''}">
      <aside class="mi-inbox" aria-label="${esc(L('Danh sách hội thoại', 'Conversation list'))}">
        <div class="mi-list-head">
          <div class="mi-list-title"><h2>${esc(L('Hội thoại', 'Conversations'))}</h2><span data-mi-total></span>
            <details class="mi-menu"><summary class="mi-icon" aria-label="${esc(L('Tùy chọn hộp thư', 'Inbox options'))}">${moreIcon}</summary>
              <div><label>${esc(L('Chủ đề', 'Topic'))}<select data-mi-category><option value="">${esc(L('Mọi chủ đề', 'All topics'))}</option>${Object.entries(categories).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
              <label>${esc(L('Trạng thái', 'Status'))}<select data-mi-state><option value="">${esc(L('Mọi trạng thái', 'All statuses'))}</option>${Object.entries(states).map(([k,v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
              <label class="mi-visitor-filter"><input type="checkbox" data-mi-visitor> ${esc(L('Chỉ khách vãng lai', 'Guest visitors only'))}</label>
              <button type="button" data-mi-export>${icon('download')} CSV</button></div></details>
          </div>
          <label class="mi-search">${icon('search')}<input type="search" data-mi-search placeholder="${esc(L('Tìm hội thoại…', 'Search conversations…'))}" aria-label="${esc(L('Tìm theo tiêu đề, email, hoặc mã hội thoại', 'Search by subject, email, or conversation ID'))}"></label>
          <div class="mi-filters" role="group" aria-label="${esc(L('Lọc trạng thái', 'Filter by status'))}">
            ${[['', L('Tất cả', 'All')], ['unread', L('Chưa đọc', 'Unread')], ['open', states.open]].map(([key, text]) => `<button type="button" data-mi-filter="${key}" aria-pressed="${!key}">${esc(text)}</button>`).join('')}
          </div>
        </div>
        <div class="mi-list" data-mi-list aria-busy="true"></div>
        <footer class="mi-page" data-mi-page hidden><button class="mi-icon" type="button" data-mi-prev aria-label="${esc(L('Trang trước', 'Previous page'))}">${icon('chevronLeft')}</button><span></span><button class="mi-icon" type="button" data-mi-next aria-label="${esc(L('Trang sau', 'Next page'))}">${icon('chevronRight')}</button></footer>
      </aside>
      <section class="mi-thread" data-mi-thread aria-label="${esc(L('Nội dung hội thoại', 'Conversation'))}"></section>
    </div></section>`;
  const workspace = $('.mi-workspace', el), listBox = $('[data-mi-list]', el), threadBox = $('[data-mi-thread]', el);
  const search = $('[data-mi-search]', el), category = $('[data-mi-category]', el), visitor = $('[data-mi-visitor]', el), pageBox = $('[data-mi-page]', el);
  const stateFilter = $('[data-mi-state]', el), filterButtons = $$('.mi-filters button', el);
  search.value = ctx.query?.get('q') || '';
  const emptyThread = () => { threadBox.innerHTML = `<div class="mi-empty"><span>${icon('lifebuoy')}</span><h2>${esc(L('Chọn một hội thoại', 'Select a conversation'))}</h2></div>`; };
  const updateSelected = () => $$('.mi-row', listBox).forEach(row => {
    if (Number(row.dataset.miTicket) === active) row.setAttribute('aria-current', 'true');
    else row.removeAttribute('aria-current');
  });
  const query = () => ({ page, per_page: 30, sort: 'activity', q: search.value.trim(), status: filter === 'unread' ? '' : filter, unread: filter === 'unread' ? '1' : '', category: category.value, visitor: visitor.checked ? '1' : '' });
  function drawList() {
    const oldTop = listBox.scrollTop;
    const focused = document.activeElement?.closest('.mi-row')?.dataset.miTicket;
    listBox.innerHTML = list.length ? list.map(t => {
      const name = nameOf(t);
      const preview = t.last_message?.content || (t.last_content === '' ? L('Tệp đính kèm', 'Attachment') : t.subject);
      return `<a class="mi-row" data-mi-ticket="${t.id}" href="${adminHref('/admin/tickets/' + t.id)}" ${t.unread ? 'data-unread' : ''}>
        ${avatar(name, t.user?.id || t.id)}<span class="mi-row-copy"><span><strong>${esc(name)}</strong>${t.guest ? `<small class="mi-guest-mark" title="${esc(guest())}">${esc(L('Khách', 'Guest'))}</small>` : ''}</span><b>${esc(t.subject)}</b><small>${esc(preview)}</small></span>
        <span class="mi-row-meta"><time datetime="${esc(t.updated_at)}">${esc(shortTime(t.updated_at))}</time>${t.unread ? `<span class="mi-dot" aria-label="${esc(L('Chưa đọc', 'Unread'))}"></span>` : ''}</span></a>`;
    }).join('') : `<p class="mi-list-state">${esc(L('Không có hội thoại phù hợp.', 'No matching conversations.'))}</p>`;
    listBox.scrollTop = oldTop;
    updateSelected();
    if (focused) $('[data-mi-ticket="' + Number(focused) + '"]', listBox)?.focus({ preventScroll: true });
  }
  async function loadList() {
    const seq = ++leftSeq;
    const r = await api.get(endpoint, query());
    if (!alive || seq !== leftSeq) return;
    listBox.setAttribute('aria-busy', 'false');
    if (!r.ok) { if (!list.length) listBox.textContent = errText(r, L); return; }
    const data = listOf(r, 'tickets');
    if (!data.rows.length && page > data.lastPage) { page = data.lastPage; await loadList(); return; }
    list = data.rows;
    pages = data.lastPage;
    const key = JSON.stringify(list);
    if (rowsKey !== key) { rowsKey = key; drawList(); }
    $('[data-mi-total]', el).textContent = data.total;
    pageBox.hidden = pages < 2;
    $('span', pageBox).textContent = `${page} / ${pages}`;
    $('[data-mi-prev]', pageBox).disabled = page <= 1;
    $('[data-mi-next]', pageBox).disabled = page >= pages;
    if (initial) {
      initial = false;
      if (!compact() && list.length) await select(Number(list[0].id), false);
    }
  }
  function threadMarkup() {
    return `<header class="mi-thread-head"><button type="button" class="mi-icon mi-back" data-mi-back aria-label="${esc(L('Về danh sách', 'Back to inbox'))}">${icon('chevronLeft')}</button>
      <div class="mi-contact"></div><div class="mi-thread-actions"><label class="mi-status"><span class="ad-sr">${esc(L('Trạng thái', 'Status'))}</span><select data-mi-status disabled>${Object.entries(states).map(([k,v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
      <details class="mi-menu mi-profile"><summary class="mi-icon" aria-label="${esc(L('Chi tiết hội thoại', 'Conversation details'))}">${moreIcon}</summary><div data-mi-profile></div></details></div></header>
      <div class="mi-messages" role="log" tabindex="0" aria-label="${esc(L('Lịch sử tin nhắn', 'Message history'))}"></div>
      <div class="mi-thread-state" role="status"></div>
      <button class="mi-jump" type="button" hidden>${esc(L('Tin nhắn mới ↓', 'New messages ↓'))}</button>
      <form class="mi-composer" hidden><textarea rows="2" maxlength="5000" name="content" aria-label="${esc(L('Soạn tin nhắn', 'Write a message'))}" placeholder="${esc(L('Soạn tin nhắn…', 'Write a message…'))}"></textarea><div class="mi-compose-actions"><label><input name="close" type="checkbox"> ${esc(L('Đóng sau khi gửi', 'Close after sending'))}</label><button type="submit" class="mi-send" disabled>${icon('send')}${esc(L('Gửi', 'Send'))}</button></div></form>`;
  }
  function paintProfile(ticket) {
    const name = nameOf(ticket), wr = ticket.wallet_review;
    $('.mi-contact', threadBox).innerHTML = `${avatar(name, ticket.user?.id || ticket.id)}<div><h2>${esc(name)}</h2><p>${ticket.guest ? `<span class="mi-source">${esc(guest())}</span> · ` : ''}${esc(ticket.subject)}</p></div>`;
    $('[data-mi-profile]', threadBox).innerHTML = `<strong>#${ticket.id} · ${esc(categories[ticket.category] || ticket.category)}</strong>
      <p>${esc(ticket.guest ? guest() : ticket.user?.email || '')}</p>
      ${!ticket.guest && ticket.user?.email ? `<a href="${adminHref('/admin/users?q=' + encodeURIComponent(ticket.user.email))}" data-nav>${esc(L('Mở hồ sơ khách', 'Open customer profile'))} ↗</a>` : ''}
      ${wr ? `<p>${esc(wr.network)} · ${esc(walletStates[wr.status] || wr.status)}</p>
        <p>${esc(wr.address)}</p><a href="${adminHref('/admin/wallet-reviews')}" data-nav>${esc(L('Mở duyệt ví', 'Open wallet review'))} ↗</a>` : ''}`;
  }
  async function select(id, updatePath) {
    if (details?.busy || !alive) return;
    if (details?.form) drafts.set(active, details.form.elements.content.value);
    if (updatePath) history.pushState({}, '', adminHref(id ? '/admin/tickets/' + id : '/admin/tickets'));
    active = id;
    loadedKey = '';
    details = null;
    threadSeq++;
    workspace.classList.toggle('mi-active', Boolean(id));
    updateSelected();
    if (!id) { emptyThread(); return; }
    threadBox.innerHTML = threadMarkup();
    const form = $('.mi-composer', threadBox), messages = $('.mi-messages', threadBox);
    const input = form.elements.content, close = form.elements.close;
    const send = $('.mi-send', form), status = $('[data-mi-status]', threadBox);
    const note = $('.mi-thread-state', threadBox), jump = $('.mi-jump', threadBox);
    const entry = { form, messages, status, note, jump, busy: false, ticket: null, seen: new Set(), day: '' };
    details = entry;
    jump.onclick = () => { messages.scrollTop = messages.scrollHeight; jump.hidden = true; };
    note.textContent = L('Đang tải hội thoại…', 'Loading conversation…');
    input.value = drafts.get(id) || '';
    const validate = () => { send.disabled = entry.busy || !(input.value.trim() || files.count); };
    const files = composeAttachments(form, { label: L, change: validate });
    validate();
    input.oninput = validate;
    input.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } };
    const lock = value => {
      entry.busy = value;
      files.lock(value);
      close.disabled = status.disabled = value;
      validate();
    };
    async function change(path, mode, payload) {
      if (!alive || entry !== details || entry.busy) return;
      lock(true);
      note.textContent = '';
      const r = await request(mode, endpoint + '/' + id + path, payload);
      if (!alive || entry !== details) return;
      lock(false);
      if (!r.ok) {
        note.textContent = mode === 'POST' ? supportSendError(r, L) : errText(r, L);
        status.value = entry.ticket?.status || 'open';
        return;
      }
      if (mode === 'POST') { input.value = ''; close.checked = false; files.clear(); drafts.delete(id); }
      if (r.data?.id) append(entry, r.data, mode === 'POST'); else await loadThread();
      ctx.refreshCounts();
      loadList();
    }
    form.onsubmit = e => { e.preventDefault(); if (!send.disabled) change('/contents', 'POST', files.request({ content: input.value.trim(), close: close.checked })); };
    status.onchange = () => change('', 'PUT', { body: { status: status.value } });
    $('[data-mi-back]', threadBox).onclick = () => {
      const row = $('[data-mi-ticket="' + id + '"]', listBox);
      select(null, true);
      row?.focus({ preventScroll: true });
    };
    await loadThread();
  }
  function append(entry, next, force = false) {
    const key = JSON.stringify([next.subject, next.guest, next.user, next.wallet_review]);
    if (key !== loadedKey) { loadedKey = key; paintProfile(next); }
    const { messages, status, jump } = entry;
    const atBottom = !entry.ticket || messages.scrollHeight - messages.scrollTop - messages.clientHeight < 80;
    const added = (next.messages || []).filter(m => !entry.seen.has(m.id));
    const html = added.map((m, i) => {
      entry.seen.add(m.id);
      const day = dateLabel(m.created_at);
      const divider = day !== entry.day ? `<div class="mi-day"><span>${esc(day)}</span></div>` : '';
      entry.day = day;
      if (m.author === 'system') return divider + `<p class="mi-system">${esc(m.content)}</p>`;
      const own = m.author === 'staff', name = own ? m.name || 'BackComTrader' : nameOf(next);
      return divider + `<article class="mi-message${own ? ' mi-own' : ''}">${avatar(name, next.user?.id || next.id, own)}
        <div class="mi-bubble"><div class="mi-by"><strong>${esc(name)}</strong><time datetime="${esc(m.created_at)}" title="${esc(dateTime(m.created_at))}">${esc(clockTime(m.created_at))}</time></div>
        ${m.content ? `<p>${esc(m.content)}</p>` : ''}${messageFiles(m, esc, i >= added.length - 4)}</div></article>`;
    }).join('');
    if (html) {
      messages.insertAdjacentHTML('beforeend', html);
      if (atBottom || force) jump.click(); else jump.hidden = false;
    }
    status.disabled = false;
    if (document.activeElement !== status || !entry.ticket) status.value = next.status;
    entry.form.hidden = false;
    entry.ticket = next;
  }
  async function loadThread() {
    const current = details;
    if (!current || current.busy) return;
    const seq = ++threadSeq;
    const r = await api.get(endpoint + '/' + active);
    if (!alive || seq !== threadSeq || current !== details || current.busy) return;
    if (!r.ok) { current.note.textContent = errText(r, L); current.note.dataset.retry = '1'; return; }
    const previous = current.seen.size;
    if (!current.ticket || current.note.dataset.retry) { current.note.textContent = ''; delete current.note.dataset.retry; }
    append(current, r.data);
    if (previous !== current.seen.size) ctx.refreshCounts();
  }
  search.addEventListener('input', () => {
    clearTimeout(leftTimer);
    leftSeq++;
    page = 1;
    leftTimer = setTimeout(loadList, 220);
  });
  category.onchange = visitor.onchange = () => { page = 1; loadList(); };
  $('[data-mi-prev]', pageBox).onclick = () => { if (page > 1) { page--; loadList(); } };
  $('[data-mi-next]', pageBox).onclick = () => { if (page < pages) { page++; loadList(); } };
  listBox.addEventListener('click', e => {
    const row = e.target.closest('[data-mi-ticket]');
    if (!row || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const id = Number(row.dataset.miTicket);
    if (id !== active) select(id, true);
  });
  const setFilter = next => {
    filter = next;
    filterButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.miFilter === next)));
    stateFilter.value = Object.hasOwn(states, next) ? next : '';
    page = 1;
    loadList();
  };
  stateFilter.onchange = () => setFilter(stateFilter.value);
  filterButtons.forEach(btn => { btn.onclick = () => setFilter(btn.dataset.miFilter); });
  $('[data-mi-export]', el).onclick = () => download('support-tickets.csv', toCsv(list, [
    { label: 'ID', value: t => t.id },
    { label: L('Chủ đề', 'Subject'), value: t => csvCell(t.subject) },
    { label: L('Khách', 'Customer'), value: t => csvCell(nameOf(t)) },
    { label: 'Email', value: t => csvCell(t.user?.email) },
    { label: L('Trạng thái', 'Status'), value: t => states[t.status] || t.status },
    { label: L('Cập nhật', 'Updated'), value: t => t.updated_at },
  ]));
  const stop = watchSupport(() => Promise.all([loadList(), loadThread()]));
  ctx.onCleanup(() => { alive = false; stop(); clearTimeout(leftTimer); });
  if (!active) emptyThread();
  await Promise.all([loadList(), active ? select(active, false) : null]);
}
