// Chart hub notifications ("Khác → Bật thông báo") — documented STUB, not wired into any route yet.
//
// What the browser already does (assets/js/pages/chart-hub.js):
//   - state machine unsupported / denied / off / on (on = a PushSubscription exists on this device);
//   - the 7-tab modal (signals, price, indicator, liquidations, whales, events, history) stores its choices locally in
//     localStorage.bc_hub_notif_v1 and, on Save, asks for Notification permission and POSTs to
//       POST /api/hub/push/subscribe    { prefs, price_alerts, indicator_alerts }           (adds `subscription`, `device`
//                                                                                          once the service worker exists)
//       POST /api/hub/push/unsubscribe  {}                                                  (nothing selected = turn off)
//     Any non-2xx answer is shown as "Không lưu được: <message>" and the choices stay on the device.
//   Contract: src/api/hub.md §1. Price alerts reuse the chart contract (src/api/chart.md §1, Rule / engine semantics).
//
// What is missing (owner + backend work, see docs/KEYS.md "Chart hub notifications"):
//   1. VAPID key pair: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (already reserved in .env.example).
//   2. A service worker (/sw-hub.js) that shows the push and writes the per-device history the "Lịch sử" tab reads.
//   3. Alert engines fed by our own server jobs: price + indicator (closed candles), signal (our own signal engine),
//      liquidation and whale feeds, the economic calendar (tools-econcal data), radar and GEX flip. None of these may
//      call the reference product's backend.
//   4. Web Push delivery (RFC 8291 encryption) — e.g. the `web-push` package, or node:crypto by hand.
//
// Until then every function below answers NOT_CONFIGURED so a future route can return 501 with a clear message.

export const meta = {
  provider: 'hub-push', name: 'Chart hub Web Push', kind: 'notifications',
  docs: 'src/api/hub.md',
  env: ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'],
  capabilities: [],
};

const PRESETS = [100000, 250000, 500000, 1000000, 2000000, 5000000];
const NOTIF_TYPES = ['signal', 'liq', 'whale', 'calendar', 'radar', 'gex'];
const CCY = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD', 'CNY'];

export class NotConfigured extends Error {
  constructor(what) { super(`${what}: push server not configured (VAPID keys and alert engines missing)`); this.code = 'not_configured'; this.status = 501; }
}

/**
 * Validate and normalise a subscribe body exactly the way the client builds it (chart-hub.js notifPayload):
 * a type key is present only when that tab has a selection; calendar = [currencies] or null (= all); radar/gex = null when on.
 * Returns { ok: true, value } or { ok: false, error }.
 */
export function normalizePrefs(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'body' };
  const p = body.prefs || {};
  const out = { mtf: !!p.mtf, repeat: Math.max(0, Math.min(2, Number(p.repeat) || 0)) };
  for (const k of Object.keys(p)) if (!['mtf', 'repeat', ...NOTIF_TYPES].includes(k)) return { ok: false, error: `prefs.${k}` };
  if (Array.isArray(p.signal) && p.signal.length) out.signal = p.signal.filter((s) => typeof s === 'string' && /^[A-Z0-9:._-]{2,20}$/.test(s)).slice(0, 200);
  for (const k of ['liq', 'whale']) {
    if (p[k] && typeof p[k] === 'object') {
      const m = {}; for (const [c, v] of Object.entries(p[k])) if (/^[A-Z0-9]{2,12}$/.test(c) && PRESETS.includes(Number(v))) m[c] = Number(v);
      if (Object.keys(m).length) out[k] = m;
    }
  }
  if ('calendar' in p) out.calendar = Array.isArray(p.calendar) ? p.calendar.filter((c) => CCY.includes(c)) : null;
  if ('radar' in p) out.radar = null;
  if ('gex' in p) out.gex = null;
  const price = (Array.isArray(body.price_alerts) ? body.price_alerts : []).filter((r) => r && typeof r.coin === 'string' && Number(r.level) > 0 && (r.dir === 'above' || r.dir === 'below')).slice(0, 100)
    .map((r) => ({ coin: r.coin, level: Number(r.level), dir: r.dir, note: String(r.note || '').slice(0, 80), rule_key: String(r.rule_key || '').slice(0, 16) }));
  const ind = (Array.isArray(body.indicator_alerts) ? body.indicator_alerts : []).filter((r) => r && typeof r.coin === 'string' && /^(5m|15m|30m|1h|2h|4h|12h|1d|1w)$/.test(r.tf) && /^(rsi_level|rsi_wma|price_ema|ema_ema|macd_signal|price_band)$/.test(r.kind) && /^(up|down|both)$/.test(r.dir)).slice(0, 40)
    .map((r) => ({ coin: r.coin, tf: r.tf, kind: r.kind, dir: r.dir, params: r.params && typeof r.params === 'object' ? r.params : {} }));
  return { ok: true, value: { prefs: out, price_alerts: price, indicator_alerts: ind } };
}

export function create({ env = {} } = {}) {
  const configured = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT);
  return {
    meta, configured,
    status() { return { provider: meta.provider, configured, ready: false, missing: configured ? ['service worker', 'alert engines'] : meta.env.filter((k) => !env[k]) }; },
    vapidPublicKey() { if (!configured) throw new NotConfigured('vapid'); return env.VAPID_PUBLIC_KEY; },
    async subscribe(/* { device, subscription, prefs, price_alerts, indicator_alerts } */) { throw new NotConfigured('subscribe'); },
    async unsubscribe(/* { device } */) { throw new NotConfigured('unsubscribe'); },
    async history(/* { device, limit } */) { throw new NotConfigured('history'); },
  };
}
