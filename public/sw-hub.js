/* BackComTrader chart alerts service worker (served at /sw-hub.js, registered with scope "/" by the chart page:
 * assets/js/pages/chart-cloud.js, chart-hub.js and hub-notify.js). Push only: it has no fetch handler, so it never
 * touches page loads or the /app PWA (which has its own /app-sw.js with a narrower scope).
 *  - push: payload {t:"alert", id, type, title, body, url, tag, rep, ts} (encrypted aes128gcm by the server,
 *    server/integrations/hub-push.mjs). Shows the notification; the first send (rep 0) is written to the per-device
 *    history (IndexedDB "bc-hub-push" / store "hist", newest 120 kept; read by the "Lịch sử" tab); open chart tabs get a
 *    {bcAlertFired} message so a fired one-shot line disappears at once. If a chart window is visible the alert counts
 *    as seen (ack), so it is not repeated.
 *  - notificationclick: ack, then focus a chart tab and navigate it to the alert's url, or open a new one.
 *  - notificationclose: ack (stops "repeat until I look").
 */
const DB = 'bc-hub-push', STORE = 'hist', KEEP = 120;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

function openDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 2); // v2: a page may have created an empty v1 first
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'k', autoIncrement: true }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function logHist(row) {
  try {
    const db = await openDb();
    await new Promise((res) => {
      const tx = db.transaction(STORE, 'readwrite'); const st = tx.objectStore(STORE);
      st.add(row);
      const c = st.count();
      c.onsuccess = () => {
        let extra = c.result - KEEP;
        if (extra <= 0) return;
        st.openCursor().onsuccess = (ev) => { const cur = ev.target.result; if (cur && extra-- > 0) { cur.delete(); cur.continue(); } };
      };
      tx.oncomplete = res; tx.onerror = res; tx.onabort = res;
    });
    db.close();
  } catch (e) { /* history is best effort */ }
}
function ack(id) {
  if (!id) return Promise.resolve();
  return fetch('/api/hub/push/ack', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) }).catch(() => {});
}
const isChart = (c) => /\/(vi|en)\/tools\/chart/.test(new URL(c.url).pathname);

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  const title = d.title || 'BackComTrader';
  const body = d.body || '';
  const url = d.url || '/vi/tools/chart';
  const tag = d.tag || 'bc-alert';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    wins.forEach((w) => { try { w.postMessage({ bcAlertFired: true, id: d.id, type: d.type, tag }); } catch (x) { /* closed */ } });
    if (wins.some((w) => w.visibilityState === 'visible' && isChart(w))) ack(d.id);
    if (!d.rep) await logHist({ t: d.ts || Date.now(), title, body, url, type: d.type || '', id: d.id || '' });
    // no `renotify`: it hides the notification on macOS Chromium and iOS; a repeat simply replaces it (same base tag)
    await self.registration.showNotification(title, {
      body, tag: String(tag).split('#')[0], icon: '/assets/img/brand/icon-192.png', badge: '/assets/img/brand/icon-192.png',
      vibrate: [400, 150, 400], requireInteraction: d.type === 'price' || d.type === 'signal', data: { url, id: d.id || '' }, timestamp: d.ts || Date.now(),
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const data = e.notification.data || {};
  const url = new URL(data.url || '/vi/tools/chart', self.location.origin).href;
  e.waitUntil((async () => {
    ack(data.id);
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = wins.find(isChart) || wins.find((c) => new URL(c.url).origin === self.location.origin);
    if (w) {
      try { await w.focus(); } catch (x) { /* not allowed */ }
      try { if (w.url !== url && 'navigate' in w) await w.navigate(url); } catch (x) { /* uncontrolled client */ }
      return;
    }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});

self.addEventListener('notificationclose', (e) => { e.waitUntil(ack((e.notification.data || {}).id)); });
