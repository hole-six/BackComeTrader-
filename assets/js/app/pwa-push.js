import { appHref, lang } from './api.js';
import { ready } from './shell.js';

const root = document.querySelector('[data-push]');
const WORDS = {
  vi: {
    installed: 'Hãy cài BackComTrader rồi mở từ biểu tượng ứng dụng để bật thông báo.',
    unsupported: 'Trình duyệt này chưa hỗ trợ thông báo của ứng dụng web.',
    off: 'Thông báo đang tắt trên thiết bị này.', on: 'Thông báo đang bật trên thiết bị này.',
    blocked: 'Quyền thông báo đang bị chặn. Hãy bật lại trong cài đặt thông báo của thiết bị.',
    declined: 'Bạn chưa cấp quyền. Có thể bật lại tại đây.',
    empty: 'Chọn ít nhất một loại thông báo trước khi bật.',
    saved: 'Đã lưu lựa chọn trên thiết bị này.', fail: 'Thao tác chưa thành công. Hãy thử lại.',
    test: 'Dịch vụ push đã nhận thông báo thử.', testFail: 'Dịch vụ push chưa nhận thông báo thử. Hãy bật lại thông báo rồi thử.',
  },
  en: {
    installed: 'Install BackComTrader and open it from its app icon to enable notifications.',
    unsupported: 'This browser does not support web app notifications.',
    off: 'Notifications are off on this device.', on: 'Notifications are on on this device.',
    blocked: 'Notification permission is blocked. Enable it in your device’s notification settings.',
    declined: 'Permission was not granted. You can enable it here.',
    empty: 'Choose at least one type of notification before enabling.',
    saved: 'Choices saved on this device.', fail: 'Could not complete that action. Try again.',
    test: 'The push service accepted the test notification.', testFail: 'The push service did not accept the test. Enable notifications again and retest.',
  },
};
const topics = ['chart', 'gold', 'announcement', 'partner', 'account'];
const defaults = ['btc', 'eth', 'sol', 'gold'];
const deviceKey = 'bct-pwa-push-device';
const msg = WORDS[lang];

async function request(path = '', method = 'GET', body) {
  const res = await fetch('/api/user/push' + path, {
    method, credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()).data;
}

function keyBytes(str) {
  return Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(str.length / 4) * 4, '=')), c => c.charCodeAt(0));
}

async function activeWorker(scope) {
  const reg = await navigator.serviceWorker.register('/app-sw.js', { scope });
  // The chart uses a different registration at scope /. Push on the app uses the localized scope only.
  if (new URL(reg.scope).pathname !== scope) throw new Error('wrong_scope');
  for (let i = 0; !reg.active && i < 60; i++) await new Promise(resolve => setTimeout(resolve, 200));
  if (!reg.active) throw new Error('worker_timeout');
  return reg;
}

async function init() {
  const $ = s => root.querySelector(s);
  const say = text => { $('[data-push-status]').textContent = text; };
  const form = $('[data-push-form]');
  const options = $('[data-push-options]');
  const save = $('[data-push-save]');
  const test = $('[data-push-test]');
  const stop = $('[data-push-stop]');
  const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: window-controls-overlay)').matches || navigator.standalone === true;
  if (!standalone) { say(msg.installed); return; }
  if (!('serviceWorker' in navigator) || !('Notification' in window) || !window.crypto?.randomUUID) { say(msg.unsupported); return; }

  let device, reg, enabled, active, config;
  function paint() {
    const blocked = Notification.permission === 'denied';
    options.disabled = blocked;
    save.disabled = blocked;
    test.hidden = !enabled;
    stop.hidden = !active;
    $('[data-push-enable]').hidden = enabled;
    $('[data-push-update]').hidden = !enabled;
  }
  try {
    device = localStorage.getItem(deviceKey) || crypto.randomUUID();
    localStorage.setItem(deviceKey, device);
    [reg, config] = await Promise.all([activeWorker(appHref('/') + '/'), request('?device=' + encodeURIComponent(device))]);
    if (!reg.pushManager) { say(msg.unsupported); return; }
    active = Boolean(config.enabled);
    enabled = active && Boolean(await reg.pushManager.getSubscription()) && Notification.permission === 'granted';
    const selected = new Set(config.prefs?.signals ?? defaults);
    for (const [symbol, label] of Object.entries(config.symbols)) {
      const item = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.name = 'symbols';
      checkbox.value = symbol;
      checkbox.checked = selected.has(symbol);
      item.append(checkbox, document.createTextNode(label));
      $('[data-push-symbols]').append(item);
    }
    for (const topic of topics) if (config.prefs) form.elements[topic].checked = config.prefs[topic];
    say(Notification.permission === 'denied' ? msg.blocked : enabled ? msg.on : msg.off);
    paint();
  } catch { say(msg.fail); return; }

  let busy = false;
  function setBusy(value) {
    busy = value;
    paint();
    if (value) for (const control of [options, save, test, stop]) control.disabled = true;
    else for (const control of [test, stop]) control.disabled = false;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const prefs = { signals: Array.from(form.querySelectorAll('[name=symbols]:checked'), item => item.value) };
    for (const topic of topics) prefs[topic] = form.elements[topic].checked;
    if (!prefs.signals.length && !topics.some(topic => prefs[topic])) { say(msg.empty); return; }
    setBusy(true);
    try {
      // On iPhone the permission request must run directly in this submit gesture, before network work.
      const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
      if (permission !== 'granted') { say(permission === 'denied' ? msg.blocked : msg.declined); return; }
      let sub = await reg.pushManager.getSubscription();
      if (sub && config.renew) {
        await sub.unsubscribe();
        sub = null;
      }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(config.publicKey) });
      await request('', 'PUT', { device, lang, subscription: sub.toJSON(), prefs });
      config.renew = false;
      active = enabled = true;
      say(msg.saved);
    } catch { say(msg.fail); }
    finally { setBusy(false); }
  });

  stop.addEventListener('click', async () => {
    if (busy) return;
    setBusy(true);
    try {
      await request('/' + encodeURIComponent(device), 'DELETE');
      // Delivery is off at the server even if the platform has already removed this subscription.
      const sub = await reg.pushManager.getSubscription().catch(() => null);
      await sub?.unsubscribe().catch(() => {});
      active = enabled = false;
      say(msg.off);
    } catch { say(msg.fail); }
    finally { setBusy(false); }
  });

  test.addEventListener('click', async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await request('/test', 'POST', { device });
      if (result.renew) { config.renew = true; enabled = false; }
      say(result.sent ? msg.test : msg.testFail);
    }
    catch { say(msg.fail); }
    finally { setBusy(false); }
  });
}
if (root) ready.then(user => { if (user) return init(); });
