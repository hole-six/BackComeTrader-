// Chart settings sync to the signed-in ACCOUNT ("Khác → Cài đặt → Đồng bộ"). Replaces the anonymous group-code design
// (reference AUTH-27…AUTH-38): every chart user is signed in, so the account is the group and the session is the secret.
// Contract: src/api/hub.md "Settings / Sync / Feedback". Routes: server/routes/hub.mjs. Client: assets/js/pages/chart-cloud.js.
//
//   GET  /api/hub/sync?since=<rev>           -> {rev, keys: {k: {v, at, rev, dev, del?}}}  (keys changed after `since`)
//   PUT  /api/hub/sync {dev, keys: {k: {v, at} | {del: true, at}}}  -> {rev, applied: [k], conflicts: [k]}
//        per-key last-writer-wins by the client's `at` (ms, clamped to [now - 30 days, now]); an older write is a conflict
//        and the client pulls the newer value instead
//   GET  /api/hub/sync/versions?k=           -> {versions: [{id, rev, at, dev, size, del}]}  (the last 20 per key)
//   POST /api/hub/sync/restore {k, id}       -> {rev}  (the current value is kept as a version first, so it can be undone)
// Values are the localStorage strings themselves. Never synced: per-device keys (zoom/scroll `cells[].view`, the active
// pane — the client strips them), drafts, caches, the device id, contact fields, the alerts list (it has its own
// server-side home: /api/chart/alerts) and anything not in the allow-list below.
import { tx } from '../lib/db.mjs';

export const meta = { provider: 'hub-sync', name: 'Chart settings sync (account)', kind: 'sync', docs: 'src/api/hub.md', env: [] };

/** Allow-list of synced keys (exact names, plus one pattern for per-symbol drawings). */
export const SYNC_KEYS = ['bc-theme', 'bc_chart_v1', 'bc_chart_code_v1', 'bc_chart_indcats', 'bc_hub_notif_v1', 'bc_hub_settings_fab_hidden',
  'bc_hub_wiki_reader', 'bc_hub_wiki_tree', 'bc_hub_signal_watchlist', 'bc_hub_analysis_watchlists.v1', 'bc_hub_structure_layers'];
export const KEY_PATTERNS = [/^bc-chart:draw:[A-Za-z0-9:._,^=&-]{1,48}$/];
const JSON_KEYS = new Set(['bc_chart_v1', 'bc_chart_code_v1', 'bc_chart_indcats', 'bc_hub_notif_v1', 'bc_hub_wiki_reader', 'bc_hub_wiki_tree', 'bc_hub_signal_watchlist', 'bc_hub_analysis_watchlists.v1', 'bc_hub_structure_layers']);
export const LIMITS = { value: 400_000, total: 4_000_000, keys: 600, versions: 20, perPut: 200 };
const DEV_RE = /^[A-Za-z0-9_-]{4,64}$/;

export const allowedKey = (k) => typeof k === 'string' && (SYNC_KEYS.includes(k) || KEY_PATTERNS.some((re) => re.test(k)));

/** One incoming value: {ok, v | del} or {error}. Mirrors the client's validation (JSON keys must parse). */
export function normalizeValue(k, e) {
  if (!allowedKey(k)) return { error: 'key' };
  if (!e || typeof e !== 'object') return { error: 'shape' };
  if (e.del === true) return { ok: true, del: true };
  const v = e.v;
  if (typeof v !== 'string') return { error: 'value' };
  if (v.length > LIMITS.value) return { error: 'too_large' };
  if (JSON_KEYS.has(k) || k.startsWith('bc-chart:draw:')) { try { JSON.parse(v); } catch { return { error: 'json' }; } }
  if (k === 'bc-theme' && v !== 'light' && v !== 'dark') return { error: 'value' };
  if (k === 'bc_hub_settings_fab_hidden' && v !== '0' && v !== '1') return { error: 'value' };
  return { ok: true, v };
}

export function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS hub_sync_keys (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, k TEXT NOT NULL, v TEXT, del INTEGER NOT NULL DEFAULT 0,
      at INTEGER NOT NULL, rev INTEGER NOT NULL, dev TEXT, size INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, k));
    CREATE INDEX IF NOT EXISTS hub_sync_keys_rev ON hub_sync_keys(user_id, rev);
    CREATE TABLE IF NOT EXISTS hub_sync_versions (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, k TEXT NOT NULL, v TEXT,
      del INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, rev INTEGER NOT NULL, dev TEXT, size INTEGER NOT NULL DEFAULT 0, saved_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS hub_sync_versions_key ON hub_sync_versions(user_id, k, id);
  `);
}

export class HubSync {
  constructor({ db, now = Date.now }) {
    this.db = db; this.now = now;
    ensureSchema(db);
  }

  rev(userId) { return this.db.prepare('SELECT COALESCE(MAX(rev), 0) AS r FROM hub_sync_keys WHERE user_id = ?').get(userId).r; }

  get(user, since = 0) {
    const rows = this.db.prepare('SELECT * FROM hub_sync_keys WHERE user_id = ? AND rev > ? ORDER BY rev').all(user.id, Math.max(0, Number(since) || 0));
    const keys = {};
    for (const r of rows) keys[r.k] = r.del ? { del: true, at: r.at, rev: r.rev, dev: r.dev } : { v: r.v, at: r.at, rev: r.rev, dev: r.dev };
    return { rev: this.rev(user.id), keys, t: this.now() };
  }

  /** Keep the previous value as a version, cap the history at LIMITS.versions per key. */
  saveVersion(userId, cur) {
    if (!cur) return;
    this.db.prepare('INSERT INTO hub_sync_versions (user_id, k, v, del, at, rev, dev, size, saved_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(userId, cur.k, cur.v, cur.del, cur.at, cur.rev, cur.dev, cur.size, this.now());
    this.db.prepare(`DELETE FROM hub_sync_versions WHERE user_id = ? AND k = ? AND id NOT IN
      (SELECT id FROM hub_sync_versions WHERE user_id = ? AND k = ? ORDER BY id DESC LIMIT ${LIMITS.versions})`).run(userId, cur.k, userId, cur.k);
  }

  put(user, body) {
    const input = body && typeof body.keys === 'object' && body.keys ? body.keys : null;
    if (!input) return { error: 'shape' };
    const entries = Object.entries(input);
    if (entries.length > LIMITS.perPut) return { error: 'too_many' };
    const dev = DEV_RE.test(String(body.dev || '')) ? String(body.dev) : null;
    const t = this.now();
    const norm = [];
    for (const [k, e] of entries) {
      const n = normalizeValue(k, e);
      if (n.error) return { error: n.error, key: k };
      let at = Math.floor(Number(e.at));
      if (!Number.isFinite(at)) at = t;
      norm.push({ k, ...n, at: Math.min(t, Math.max(t - 30 * 86_400_000, at)) });
    }
    const applied = [], conflicts = [];
    tx(this.db, () => {
      let rev = this.rev(user.id);
      const sel = this.db.prepare('SELECT * FROM hub_sync_keys WHERE user_id = ? AND k = ?');
      for (const n of norm) {
        const cur = sel.get(user.id, n.k);
        if (cur && cur.at > n.at) { conflicts.push(n.k); continue; }
        if (cur && (n.del ? cur.del : !cur.del && cur.v === n.v)) { applied.push(n.k); continue; } // same value: no new revision
        if (!cur && n.del) { applied.push(n.k); continue; }
        this.saveVersion(user.id, cur);
        rev++;
        this.db.prepare(`INSERT INTO hub_sync_keys (user_id, k, v, del, at, rev, dev, size) VALUES (?,?,?,?,?,?,?,?)
          ON CONFLICT(user_id, k) DO UPDATE SET v = excluded.v, del = excluded.del, at = excluded.at, rev = excluded.rev, dev = excluded.dev, size = excluded.size`)
          .run(user.id, n.k, n.del ? null : n.v, n.del ? 1 : 0, n.at, rev, dev, n.del ? 0 : n.v.length);
        applied.push(n.k);
      }
      const tot = this.db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS s FROM hub_sync_keys WHERE user_id = ? AND del = 0').get(user.id);
      if (tot.s > LIMITS.total || tot.n > LIMITS.keys) throw Object.assign(new Error('quota'), { quota: true });
    });
    return { rev: this.rev(user.id), applied, conflicts };
  }

  versions(user, k) {
    const where = k ? 'AND k = ?' : '';
    const args = k ? [user.id, String(k)] : [user.id];
    const rows = this.db.prepare(`SELECT id, k, rev, at, dev, size, del, saved_at FROM hub_sync_versions WHERE user_id = ? ${where} ORDER BY id DESC LIMIT 200`).all(...args);
    const current = this.db.prepare(`SELECT k, rev, at, dev, size, del FROM hub_sync_keys WHERE user_id = ? ${where} ORDER BY k`).all(...args);
    return { current: current.map((r) => ({ ...r, del: !!r.del })), versions: rows.map((r) => ({ ...r, del: !!r.del })) };
  }

  restore(user, { k, id }) {
    const v = this.db.prepare('SELECT * FROM hub_sync_versions WHERE id = ? AND user_id = ?').get(Number(id), user.id);
    if (!v || (k && v.k !== k)) return { error: 'not_found' };
    tx(this.db, () => {
      const cur = this.db.prepare('SELECT * FROM hub_sync_keys WHERE user_id = ? AND k = ?').get(user.id, v.k);
      this.saveVersion(user.id, cur);
      const rev = this.rev(user.id) + 1;
      this.db.prepare(`INSERT INTO hub_sync_keys (user_id, k, v, del, at, rev, dev, size) VALUES (?,?,?,?,?,?,?,?)
        ON CONFLICT(user_id, k) DO UPDATE SET v = excluded.v, del = excluded.del, at = excluded.at, rev = excluded.rev, dev = excluded.dev, size = excluded.size`)
        .run(user.id, v.k, v.v, v.del, this.now(), rev, 'restore', v.size);
    });
    return { rev: this.rev(user.id), k: v.k };
  }
}

export function create() {
  return { meta, configured: true, status() { return { provider: meta.provider, configured: true }; } };
}
