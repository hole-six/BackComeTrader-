// BackComTrader app — Notifications page (/app/notifications, source /dashboard/notifications, ledger APP-42).
// Reads the shell's notification store (shell.js polls GET /api/user/notifications every 60 s and dispatches
// 'app:notifications' on every repaint), so the page, the bell dropdown and the badge always agree.
// Full list with the message line; "Mark all as read" is disabled when nothing is unread (source behaviour).
import { ready, notifications, notifItemHtml } from './shell.js';
import { api, lang } from './api.js';
import { h } from './tools.js';

const L = (vi, en) => lang === 'vi' ? vi : en;
const textOf = value => String(value || '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*/g, '');
function safeLink(value) {
  if (!value) return '';
  try {
    const target = new URL(value, location.origin);
    return target.origin === location.origin || target.protocol === 'https:' ? target.href : '';
  } catch { return ''; }
}

async function loadAnnouncements(root) {
  const box = root.querySelector('[data-nf-announcements]');
  const r = await api.get('/api/user/announcements');
  if (!r.ok && !r.demo) {
    box.innerHTML = `<p class="nf-loading">${h(L('Chưa tải được thông báo tổng.', 'Could not load announcements.'))}</p><button type="button" class="ap-btn-ghost is-sm" data-nf-retry>${h(L('Thử lại', 'Retry'))}</button>`;
    box.querySelector('[data-nf-retry]').onclick = () => loadAnnouncements(root);
    return;
  }
  const items = r.data?.announcements || [];
  box.innerHTML = items.length ? items.map(item => {
    const href = safeLink(item.cta_url);
    const image = typeof item.image === 'string' && /^\/(assets|api\/storage-file)\//.test(item.image) && !item.image.startsWith('//') ? item.image : '';
    const body = window.BCAnnounce?.fmtBody(item.body) ?? `<p>${h(textOf(item.body))}</p>`;
    return `<article class="ap-card nf-ann">${image ? `<img src="${h(image)}" alt="" loading="lazy" decoding="async">` : ''}<div><time datetime="${new Date(item.starts_at).toISOString()}">${h(new Date(item.starts_at).toLocaleDateString(lang))}</time><h3>${h(item.title)}</h3><div class="nf-ann-body">${body}</div>${href && item.cta_label ? `<a class="ap-btn is-sm" href="${h(href)}">${h(item.cta_label)}</a>` : ''}</div></article>`;
  }).join('') : `<p class="nf-loading">${h(L('Hiện chưa có thông báo tổng.', 'There are no current announcements.'))}</p>`;
}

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
    text.textContent = textOf(data.body);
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
  ready.then(user => { paint(); if (!notifications.loaded && notifications.refresh) notifications.refresh(); if (user) loadNotice(root); loadAnnouncements(root); });
}
