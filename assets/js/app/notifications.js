// BackComTrader app — Notifications page (/app/notifications, source /dashboard/notifications, ledger APP-42).
// Reads the shell's notification store (shell.js polls GET /api/user/notifications every 60 s and dispatches
// 'app:notifications' on every repaint), so the page, the bell dropdown and the badge always agree.
// Full list with the message line; "Mark all as read" is disabled when nothing is unread (source behaviour).
import { ready, notifications, notifItemHtml } from './shell.js';
import { lang } from './api.js';

const D = document;
async function loadNotice(root) {
  const id = new URLSearchParams(location.search).get('notice');
  if (!/^\d{1,15}$/.test(id || '')) return;
  const panel = root.querySelector('[data-nf-notice]');
  const title = panel.querySelector('h2');
  const text = panel.querySelector('p');
  try {
    const res = await fetch('/api/user/push/notice/' + id, { credentials: 'same-origin', cache: 'no-store' });
    if (!res.ok) throw new Error(String(res.status));
    const { data } = await res.json();
    title.textContent = data.title;
    text.textContent = String(data.body || '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*/g, '');
    if (data.cta_url && data.cta_label) {
      const target = new URL(data.cta_url, location.origin);
      if (target.origin === location.origin || target.protocol === 'https:') {
        const link = panel.querySelector('a');
        link.href = /^\/(vi|en)\/partner$/.test(target.pathname) && target.origin === location.origin ? '/' + lang + '/partner' : target.href;
        link.textContent = data.cta_label;
        link.hidden = false;
      }
    }
  } catch {
    title.textContent = lang === 'en' ? 'This announcement is unavailable.' : 'Thông báo này hiện không còn hiển thị.';
  }
  panel.hidden = false;
}
const root = D.querySelector('[data-nf]');
if (root) {
  const list = root.querySelector('[data-nf-list]');
  const all = root.querySelector('[data-nf-readall]');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const paint = () => {
    if (!notifications.loaded) return;
    const items = notifications.items || [];
    const unread = items.filter((n) => n.read !== true).length;
    all.disabled = !unread;
    list.classList.toggle('is-empty', !items.length);
    list.innerHTML = items.length
      ? `<div class="nf-list">${items.map((n) => notifItemHtml(n, false)).join('')}</div>`
      : `<div class="nf-empty"><span class="nf-empty-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/></svg></span><p class="nf-empty-t">${esc(list.dataset.empty)}</p></div>`;
  };
  window.addEventListener('app:notifications', paint);
  all.addEventListener('click', () => { if (notifications.markAllRead) notifications.markAllRead(); });
  ready.then(user => { paint(); if (!notifications.loaded && notifications.refresh) notifications.refresh(); if (user) loadNotice(root); });
}
