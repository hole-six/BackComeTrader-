import { composeAttachments, messageFiles, supportSendError, watchSupport } from './support-composer.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const chatIcon = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 5.5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-9l-5 3v-3a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z" stroke-linejoin="round"/><path d="M7 10h10M7 13.5h7" stroke-linecap="round"/></svg>';
const backIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m14 6-6 6 6 6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function mountSupportWidget({ api, write, label: L, href, staff = false, guestAccess, refreshUnread }) {
  const title = L('Hỗ trợ trực tuyến', 'Online support');
  const launchLabel = guestAccess ? L('Chat với BackComTrader', 'Chat with BackComTrader') : title;
  const inboxLabel = L('Hội thoại', 'Conversations');
  const newLabel = L('Tin nhắn mới', 'New conversation');
  const minimize = L('Thu nhỏ cửa sổ chat', 'Minimize support chat');
  const base = staff ? '/api/admin/tickets' : guestAccess ? '/api/support/guest/tickets' : '/api/user/tickets';
  const host = document.createElement('div');
  host.className = `sw-host${guestAccess ? ' sw-public' : ''}`;
  host.innerHTML = `<button class="sw-launch" type="button" aria-haspopup="dialog" aria-controls="bct-support-chat" aria-expanded="false">
    ${chatIcon}<span>${esc(guestAccess ? 'Chat' : L('Hỗ trợ', 'Support'))}</span><b class="sw-badge" hidden></b></button>
    <dialog id="bct-support-chat" class="sw-dialog" aria-labelledby="sw-heading">
      <header class="sw-head"><span class="sw-head-icon">${chatIcon}</span><div><h2 id="sw-heading">${esc(title)}</h2><span>BackComTrader</span></div>
      <button class="sw-close" type="button" aria-label="${esc(minimize)}" title="${esc(minimize)}" autofocus>−</button></header>
      <nav class="sw-bar" aria-label="${esc(title)}"><button type="button" data-sw-back hidden>${backIcon}${esc(inboxLabel)}</button><strong data-sw-view></strong><a data-sw-full href="${esc(href())}">${esc(staff ? L('Mở hỗ trợ', 'Open inbox') : L('Mở trang hỗ trợ', 'Open support page'))} ↗</a></nav>
      <div class="sw-content"></div>
    </dialog>`;
  document.body.append(host);
  const $ = selector => host.querySelector(selector);
  const launch = $('.sw-launch'), badge = $('.sw-badge'), dialog = $('.sw-dialog');
  const content = $('.sw-content'), back = $('[data-sw-back]'), viewLabel = $('[data-sw-view]'), full = $('[data-sw-full]');
  let view = null, generation = 0, requestSequence = 0, busy = false;
  let listFingerprint, thread, status, jump, newest = new Set();
  const loadText = L('Đang tải…', 'Loading…');
  const statusText = L('Kết nối gián đoạn. Đang thử lại…', 'Connection interrupted. Reconnecting…');
  const note = text => `<p class="sw-note" role="status">${esc(text)}</p>`;
  const composer = (create) => `<form class="sw-composer"${create ? '' : ' hidden'}>
    ${create && guestAccess ? `<label for="sw-name">${esc(L('Tên của bạn (không bắt buộc)', 'Your name (optional)'))}</label><input id="sw-name" name="name" maxlength="80" autocomplete="name">` : ''}
    ${create ? `<label for="sw-subject">${esc(L('Chủ đề', 'Subject'))}</label><input id="sw-subject" name="subject" maxlength="200" placeholder="${esc(L('Ví dụ: Kiểm tra hoàn phí', 'Example: Check my rebate'))}">` : ''}
    <textarea name="content" rows="${create ? 3 : 2}" maxlength="5000" placeholder="${esc(L('Nhập tin nhắn…', 'Type your message…'))}" aria-label="${esc(L('Tin nhắn', 'Message'))}"></textarea>
    <div class="sw-send-row"><p role="status" data-sw-error></p><button type="submit" disabled>${esc(L('Gửi', 'Send'))}</button></div></form>`;

  function updateBadge(num) {
    const unread = Number(num) || 0;
    badge.hidden = !unread;
    badge.textContent = unread > 99 ? '99+' : unread || '';
    launch.setAttribute('aria-label', unread
      ? L(`${launchLabel}, ${unread} chưa đọc`, `${launchLabel}, ${unread} unread`) : launchLabel);
  }

  function sizeDialog() {
    const viewport = window.visualViewport;
    if (!viewport || !dialog.open) return;
    dialog.style.setProperty('--sw-viewport', `${Math.floor(viewport.height)}px`);
    dialog.style.setProperty('--sw-keyboard', `${Math.max(0, Math.floor(window.innerHeight - viewport.height - viewport.offsetTop))}px`);
  }

  function show(next) {
    generation++;
    view = next;
    dialog.dataset.view = next;
    busy = false;
    listFingerprint = undefined;
    back.hidden = next === 'list' || next === 'welcome';
    viewLabel.hidden = next !== 'list' && next !== 'welcome';
    viewLabel.textContent = next === 'welcome' ? L('Liên hệ hỗ trợ', 'Contact support') : inboxLabel;
    full.href = href(typeof next === 'number' ? next : null);
    if (guestAccess) { full.textContent = L('Đăng nhập', 'Sign in'); full.hidden = next === 'welcome'; }
    if (next === 'welcome') {
      content.innerHTML = `<div class="sw-public-welcome"><span class="sw-head-icon">${chatIcon}</span>
        <h3>${esc(L('Bạn cần hỗ trợ gì?', 'How can we help?'))}</h3><p>${esc(L('Đăng nhập để xem lịch sử trong tài khoản, hoặc gửi tin nhắn với tư cách khách.', 'Sign in to see your account history, or message us as a guest.'))}</p>
        <button type="button" data-sw-guest>${esc(L('Nhắn với tư cách khách', 'Message as a guest'))}</button>
        <a href="${esc(guestAccess.href)}">${esc(L('Đăng nhập', 'Sign in'))}</a><p data-sw-session-error role="status"></p>
        ${guestAccess.channels?.length ? `<div class="sw-channels">${guestAccess.channels.map(channel => `<a href="${esc(channel.href)}" target="_blank" rel="noopener">${esc(channel.name)}</a>`).join('')}</div>` : ''}</div>`;
      const begin = $('[data-sw-guest]');
      begin.onclick = async () => {
        const current = generation;
        begin.disabled = true;
        const response = await guestAccess.begin();
        if (current !== generation) return;
        begin.disabled = false;
        if (!response.ok) { $('[data-sw-session-error]').textContent = supportSendError(response, L); return; }
        show('new');
        $('#sw-name')?.focus();
      };
    } else if (next === 'list') {
      content.innerHTML = `<div class="sw-list">${note(loadText)}</div>${staff ? '' : `<div class="sw-new"><button type="button" data-sw-new>+ ${esc(newLabel)}</button></div>`}`;
      $('[data-sw-new]')?.addEventListener('click', () => {
        show('new');
        $('#sw-subject').focus();
      });
    } else if (next === 'new') {
      content.innerHTML = `<div class="sw-welcome"><h3>${esc(newLabel)}</h3>${guestAccess ? `<p>${esc(L('Lịch sử chat với tư cách khách được lưu cho trình duyệt này.', 'Your guest chat history stays available in this browser.'))}</p>` : ''}</div>${composer(true)}`;
      bindComposer(true);
    } else {
      content.innerHTML = `<h3 class="sw-subject"></h3><p class="sw-status" role="status">${esc(loadText)}</p>
        <div class="sw-thread" role="log" aria-label="${esc(L('Tin nhắn', 'Messages'))}" tabindex="0"></div><button class="sw-jump" type="button" hidden>${esc(L('Xem tin nhắn mới ↓', 'View newest messages ↓'))}</button>${composer(false)}`;
      thread = $('.sw-thread'); status = $('.sw-status'); jump = $('.sw-jump');
      newest = new Set();
      jump.onclick = () => { thread.scrollTop = thread.scrollHeight; jump.hidden = true; };
      bindComposer(false);
    }
  }

  function bindComposer(create) {
    const form = $('.sw-composer');
    const text = form.elements.content, subject = form.elements.subject;
    const name = form.elements.name;
    const send = form.querySelector('[type="submit"]');
    const error = $('[data-sw-error]');
    const validate = () => { send.disabled = busy || !(text.value.trim() || files.count) || Boolean(create && !subject.value.trim()); };
    const files = composeAttachments(form, { label: L, change: validate });
    form.addEventListener('input', validate);
    text.addEventListener('keydown', e => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); }
    });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (send.disabled) return;
      const current = generation;
      busy = true;
      validate();
      back.disabled = true;
      files.lock(true);
      if (subject) subject.readOnly = true;
      if (name) name.readOnly = true;
      error.textContent = '';
      const fields = { content: text.value.trim(), ...(create ? { subject: subject.value.trim(), category: 'general' } : {}),
        ...(name ? { name: name.value.trim() } : {}) };
      const response = await write(create ? base : `${base}/${view}/contents`, files.request(fields));
      if (current !== generation) return;
      busy = false;
      back.disabled = false;
      files.lock(false);
      if (subject) subject.readOnly = false;
      if (name) name.readOnly = false;
      if (response.ok) {
        text.value = '';
        files.clear();
        if (create && response.data?.id) { show(Number(response.data.id)); await refresh(); }
        else if (response.data?.id) paintThread(response.data, true);
        else await refresh();
        refreshUnread?.();
      } else error.textContent = supportSendError(response, L);
      if (current === generation) validate();
    });
  }

  function paintList(tickets) {
    const list = $('.sw-list');
    const fingerprint = JSON.stringify(tickets);
    if (fingerprint === listFingerprint) return;
    listFingerprint = fingerprint;
    if (!tickets.length) { list.innerHTML = note(L('Chưa có cuộc trò chuyện.', 'No conversations yet.')); return; }
    list.innerHTML = tickets.map(t => {
      const last = staff ? t.last_message?.content || t.last_content : t.last_message;
      const person = t.user?.name || t.user?.email;
      const sub = staff ? (t.guest ? [person, L('Khách vãng lai', 'Guest visitor')].filter(Boolean).join(' · ') : person) : last;
      return `<button class="sw-row" type="button" data-sw-ticket="${esc(t.id)}"><span class="sw-row-icon">${chatIcon}</span>
        <span><strong>${esc(t.subject)}</strong>${sub ? `<small>${esc(sub)}</small>` : ''}</span>
        ${t.unread ? `<span class="sw-dot" aria-label="${esc(L('Chưa đọc', 'Unread'))}"></span>` : ''}</button>`;
    }).join('');
  }

  function paintThread(ticket, force = false) {
    $('.sw-subject').textContent = staff && ticket.guest ? `${ticket.subject} · ${L('Khách vãng lai', 'Guest visitor')}` : ticket.subject;
    status.textContent = '';
    $('.sw-composer').hidden = false;
    const near = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 70;
    const incoming = (ticket.messages || ticket.contents || []).filter(m => !newest.has(m.id));
    const html = incoming.map((message, i) => {
      newest.add(message.id);
      const author = message.author || message.sender;
      const system = author === 'system';
      const mine = staff ? author === 'staff' : ['you', 'customer'].includes(author);
      const who = system ? L('Hệ thống', 'System') : mine ? L('Bạn', 'You') : staff ? ticket.user?.name || L('Khách', 'Customer') : 'BackComTrader';
      const date = new Date(message.created_at).toLocaleString(document.documentElement.lang);
      return `<article class="sw-message${mine ? ' sw-own' : ''}${system ? ' sw-system' : ''}">
        <div><strong>${esc(who)}</strong><time datetime="${esc(message.created_at)}">${esc(date)}</time></div>
        ${message.content ? `<p>${esc(message.content)}</p>` : ''}${messageFiles(message, esc, i >= incoming.length - 4)}</article>`;
    }).join('');
    if (!html) return;
    thread.insertAdjacentHTML('beforeend', html);
    if (force || near) jump.click(); else jump.hidden = false;
  }

  async function refresh(chooseRecent = false) {
    if (!dialog.open || busy || view === 'new' || view === 'welcome') return;
    const current = generation;
    const request = ++requestSequence;
    const isList = view === 'list';
    const response = await api.get(isList ? base : `${base}/${view}`, isList && staff ? { per_page: 30 } : undefined);
    if (!dialog.open || generation !== current || request !== requestSequence || busy) return;
    if (!response.ok) {
      if (isList && guestAccess && response.status === 401) { show('welcome'); return; }
      if (isList && listFingerprint === undefined) $('.sw-list').textContent = statusText;
      if (!isList) status.textContent = response.status === 404 ? L('Không tìm thấy cuộc trò chuyện.', 'Conversation unavailable.') : statusText;
      return;
    }
    if (!isList) {
      const wasUnread = response.data.unread;
      const previous = newest.size;
      paintThread(response.data);
      if (wasUnread || (staff && newest.size > previous)) refreshUnread?.();
      return;
    }
    const tickets = response.data.tickets || [];
    if (!staff && chooseRecent) {
      const ticket = tickets.find(t => t.unread) || tickets.find(t => t.status !== 'closed');
      if (ticket) { show(Number(ticket.id)); await refresh(); return; }
      if (!tickets.length) { show('new'); return; }
    }
    paintList(tickets);
  }

  launch.onclick = () => {
    if (dialog.open) { dialog.close(); return; }
    if (window.matchMedia('(max-width: 639px)').matches) dialog.showModal(); else dialog.show();
    sizeDialog();
    launch.setAttribute('aria-expanded', 'true');
    $('.sw-close').focus({ preventScroll: true });
    const initial = view === null;
    if (initial) show('list');
    refresh(initial);
  };
  $('.sw-close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    launch.setAttribute('aria-expanded', 'false');
    launch.focus({ preventScroll: true });
  });
  dialog.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); dialog.close(); } });
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
  });
  full.addEventListener('click', () => dialog.close());
  window.visualViewport?.addEventListener('resize', sizeDialog);
  window.visualViewport?.addEventListener('scroll', sizeDialog);
  back.onclick = () => { show('list'); refresh(); };
  content.addEventListener('click', e => {
    const row = e.target.closest('[data-sw-ticket]');
    if (!row) return;
    const id = Number(row.dataset.swTicket);
    if (Number.isSafeInteger(id) && id > 0) { show(id); refresh(); }
  });
  watchSupport(() => refresh());
  updateBadge(0);
  return { updateBadge };
}
