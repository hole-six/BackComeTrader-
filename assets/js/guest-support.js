import { mountSupportWidget } from './app/support-widget.js';

const vi = document.documentElement.lang.toLowerCase().startsWith('vi');
const app = vi ? '/vi/app' : '/app';
const login = app + '/login?callbackUrl=' + encodeURIComponent(app + '/support');
const key = 'bc-support-guest-active';
const legacy = document.querySelector('[data-bc-support]');
const channels = [...(legacy?.querySelectorAll('.bc-support-links a') || [])].flatMap(link => {
  const href = link.getAttribute('href');
  const name = link.getAttribute('aria-label');
  return name && /^\/[a-z]{2}\/go\/(telegram|zalo|whatsapp)$/.test(href || '') ? [{ name, href }] : [];
});
const hasGuest = () => { try { return localStorage.getItem(key) === '1'; } catch { return false; } };
function rememberGuest(value) {
  try { if (value) localStorage.setItem(key, '1'); else localStorage.removeItem(key); } catch {}
}

async function call(path, { body, form } = {}, method = 'GET') {
  try {
    const res = await fetch(path, {
      method, credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
      body: form || (body ? JSON.stringify(body) : undefined),
    });
    const json = await res.json();
    return { ok: res.ok && json.success !== false, status: res.status, data: json.data, message: json.message };
  } catch { return { ok: false, status: 0, data: null }; }
}

let pending = false;
const updateUnread = async () => {
  if (!hasGuest() || pending || document.hidden) return;
  pending = true;
  try {
    const r = await call('/api/support/guest/tickets');
    if (r.ok) widget.updateBadge(r.data.unread);
    if (r.status === 401) { rememberGuest(false); widget.updateBadge(0); }
  } finally { pending = false; }
};
const widget = mountSupportWidget({
  api: { get: path => call(path) },
  write: (path, payload) => call(path, payload, 'POST'),
  label: (a, b) => vi ? a : b,
  href: () => login,
  guestAccess: { href: login, channels, begin: async () => {
    const response = await call('/api/support/guest/session', { body: {} }, 'POST');
    if (response.ok) rememberGuest(true);
    return response;
  } },
  refreshUnread: updateUnread,
});
if (channels.length) document.documentElement.classList.add('sw-public-ready');
updateUnread();
setInterval(updateUnread, 14000);
window.addEventListener('focus', updateUnread);
document.addEventListener('visibilitychange', updateUnread);
