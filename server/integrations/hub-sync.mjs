// Chart hub "Khác → Cài đặt → Sync thiết bị" — server sync groups, documented STUB (not wired into any route yet).
// OWNER: hub module more-wiki-settings. Contract: src/api/hub.md "Khác: settings, sync, feedback".
//
// What works TODAY without a server (assets/js/pages/hub-settings.js): a device-to-device settings code
//   "BCT1." + base64(JSON {v:1, t:ms, k:{key: value}}) carrying only these localStorage keys:
//     bc-theme, bc_hub_settings_fab_hidden, bc_hub_notif_v1, bc_hub_tab, bc_chart_v1, bc_chart_alerts_v1,
//     bc_hub_wiki_reader, bc_hub_wiki_tree
//   The user copies it on one device and pastes it on another; unknown keys and malformed values are ignored.
//
// What a server version adds (behaviour of the reference's sync groups, LEDGER KHC-7 / AUTH-27…38, in our own design):
//   POST /api/hub/sync/group           → { group, code }        create a group; `code` is a short join code (expires 10 min)
//   POST /api/hub/sync/join  { code }  → { group }               join from another device
//   GET  /api/hub/sync?group=          → { t, k: {key: value} }  latest snapshot (same allow-list as the code)
//   PUT  /api/hub/sync       { group, t, k } → 204               last-writer-wins by `t`
//   POST /api/hub/sync/leave { group } → 204
// Price alerts of a group would then fire on every device of the group (the notify server reads the same snapshot).
// No account is required; the group id is a random 128-bit secret held in localStorage.bc_hub_sync_group.

export const meta = { provider: 'hub-sync', name: 'Chart hub device sync', kind: 'sync', docs: 'src/api/hub.md', env: [] };

export const SYNC_KEYS = ['bc-theme', 'bc_hub_settings_fab_hidden', 'bc_hub_notif_v1', 'bc_hub_tab', 'bc_chart_v1', 'bc_chart_alerts_v1', 'bc_hub_wiki_reader', 'bc_hub_wiki_tree'];
const JSON_KEYS = new Set(['bc_hub_notif_v1', 'bc_chart_v1', 'bc_chart_alerts_v1', 'bc_hub_wiki_reader', 'bc_hub_wiki_tree']);

export class NotConfigured extends Error {
  constructor(what) { super(`${what}: device sync is not built yet (needs a sync table in server/db)`); this.code = 'not_configured'; this.status = 501; }
}

/** Validate a snapshot exactly like the client's decodeSettings(): allow-listed string values, JSON keys must parse. */
export function normalizeSnapshot(body) {
  if (!body || typeof body !== 'object' || !body.k || typeof body.k !== 'object') return { ok: false, error: 'shape' };
  const k = {};
  for (const key of SYNC_KEYS) {
    const v = body.k[key];
    if (typeof v !== 'string' || v.length > 400000) continue;
    if (JSON_KEYS.has(key)) { try { JSON.parse(v); } catch { continue; } }
    if (key === 'bc-theme' && v !== 'light' && v !== 'dark') continue;
    if (key === 'bc_hub_settings_fab_hidden' && v !== '0' && v !== '1') continue;
    k[key] = v;
  }
  return { ok: true, value: { t: Number(body.t) || Date.now(), k } };
}

export function create() {
  return {
    meta, configured: false,
    status() { return { provider: meta.provider, configured: false, missing: ['route', 'db table'] }; },
    async createGroup() { throw new NotConfigured('sync/group'); },
    async join() { throw new NotConfigured('sync/join'); },
    async get() { throw new NotConfigured('sync'); },
    async put() { throw new NotConfigured('sync'); },
    async leave() { throw new NotConfigured('sync/leave'); },
  };
}
