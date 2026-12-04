/* BackComTrader app service worker (served at /app-sw.js, registered with scope /app/ and /vi/app/). OWNER: app builder 2.
 * Makes the /app PWA installable and keeps the shell usable on a flaky connection:
 *  - navigations under the scope: network first, cached copy as fallback (then a small offline page);
 *  - static assets (/assets/*): stale-while-revalidate;
 *  - /api/* and cross-origin requests are never cached (account data stays live).
 */
const VERSION = 'bct-app-v5';
const SHELL = ['/assets/css/tokens.css', '/assets/css/app/app.css', '/assets/js/app/api.js', '/assets/js/app/shell.js', '/assets/img/brand/logo-mark.svg', '/assets/img/brand/icon-192.png'];
const OFFLINE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline | BackComTrader</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0B0B0C;color:#F7F6F2;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px}b{color:#FFC72C}</style>
<div><p><b>BackComTrader</b></p><p>You are offline. Reconnect and pull to refresh.</p><p>Bạn đang ngoại tuyến. Hãy kết nối lại rồi tải lại trang.</p></div></html>`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});

function notificationUrl(raw) {
  const fallback = new URL('notifications', self.registration.scope);
  try {
    const url = new URL(raw, location.origin);
    return url.origin === location.origin && !/^\/(?:api|admin|en\/admin)(?:\/|$)/.test(url.pathname) ? url : fallback;
  } catch { return fallback; }
}

self.addEventListener('push', (e) => {
  let data;
  try { data = e.data?.json(); } catch { return; }
  if (data?.kind !== 'bct-app' || !data.title) return;
  const url = notificationUrl(data.url);
  e.waitUntil(self.registration.showNotification(data.title, {
    body: data.body || '', icon: '/assets/img/brand/icon-192.png', badge: '/assets/img/brand/icon-192.png',
    tag: data.tag, data: { url: url.href },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = notificationUrl(e.notification.data?.url);
  e.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const same = windows.find(client => client.url === target.href);
    if (same) { await same.focus(); return; }
    const scope = self.registration.scope;
    const app = target.href.startsWith(scope) && windows.find(client => client.url.startsWith(scope));
    if (app) {
      try {
        const moved = await app.navigate(target.href);
        if (moved) { await moved.focus(); return; }
      } catch { /* Open the destination when the existing window cannot navigate. */ }
    }
    await self.clients.openWindow(target.href);
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('bct-app-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (/^\/(?:vi\/)?app\/auth\/google\/start$/.test(url.pathname)) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((r) => r || new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))));
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.open(VERSION).then((c) => c.match(req).then((hit) => {
      const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    })));
  }
});
