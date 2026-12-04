// Chart hub notifications ("Khác → Bật thông báo", chart alerts with the tab closed): subscriptions, prefs, alert rules,
// delivery (Web Push + the user's linked Telegram chat), per-user history, repeat + acknowledgement.
// Contract: src/api/hub.md §1 and src/api/chart.md §1. Engine (what decides to send): server/lib/hub-alerts.mjs.
// Routes: server/routes/hub.mjs. Crypto: server/lib/webpush.mjs (node:crypto only).
//
// Everything belongs to the signed-in USER (the chart requires sign-in): every device that subscribed receives every
// alert of its user, in that device's language; the anonymous device id the client sends only names the subscription.
// The VAPID key pair is generated on first start and kept in SQLite (hub_kv 'vapid'); VAPID_PUBLIC_KEY +
// VAPID_PRIVATE_KEY (+ VAPID_SUBJECT) in the env override it, nobody has to paste anything.
import { randomBytes } from 'node:crypto';
import { generateVapidKeys, sendPush, normalizeSubscription } from '../lib/webpush.mjs';
import { resolveKey, indParams } from '../lib/hub-feeds.mjs';
import { tx } from '../lib/db.mjs';

export const meta = {
  provider: 'hub-push', name: 'Chart hub Web Push', kind: 'notifications',
  docs: 'src/api/hub.md',
  env: [], // VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT are optional overrides
  capabilities: ['push', 'telegram', 'price', 'indicator', 'signal', 'liq', 'whale', 'calendar', 'gex'],
};

const PRESETS = [100000, 250000, 500000, 1000000, 2000000, 5000000];
const NOTIF_TYPES = ['signal', 'liq', 'whale', 'calendar', 'radar', 'gex'];
const CCY = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD', 'CNY'];
export const LIMITS = { hubPrice: 100, ind: 40, chart: 100, chartPerKey: 20, subsPerUser: 20, logKeep: 200 };
export const REPEAT_DELAYS = [60_000, 180_000]; // "re-send after about 1 min, then about 3 min" (hub.md §1)
const DEVICE_RE = /^[A-Za-z0-9_-]{6,64}$/;

/**
 * Validate and normalise a subscribe body exactly the way the client builds it (chart-hub.js notifPayload / hub-notify.js):
 * a type key is present only when that tab has a selection; calendar = [currencies] or null (= all); radar/gex = null when on.
 * `tg: false` turns the Telegram copy off. Returns { ok: true, value } or { ok: false, error }.
 */
export function normalizePrefs(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'body' };
  const p = body.prefs || {};
  const out = { mtf: !!p.mtf, repeat: Math.max(0, Math.min(2, Math.round(Number(p.repeat) || 0))) };
  for (const k of Object.keys(p)) if (!['mtf', 'repeat', 'tg', ...NOTIF_TYPES].includes(k)) return { ok: false, error: `prefs.${k}` };
  if (p.tg === false) out.tg = false;
  if (Array.isArray(p.signal) && p.signal.length) out.signal = [...new Set(p.signal.filter((s) => typeof s === 'string' && /^[A-Za-z0-9:._-]{2,24}$/.test(s)))].slice(0, 200);
  for (const k of ['liq', 'whale']) {
    if (p[k] && typeof p[k] === 'object') {
      const m = {}; for (const [c, v] of Object.entries(p[k])) if (/^[A-Z0-9]{2,12}$/.test(c) && PRESETS.includes(Number(v))) m[c] = Number(v);
      if (Object.keys(m).length) out[k] = m;
    }
  }
  if ('calendar' in p) out.calendar = Array.isArray(p.calendar) && p.calendar.length ? p.calendar.filter((c) => CCY.includes(c)) : null;
  if ('radar' in p) out.radar = null;
  if ('gex' in p) out.gex = null;
  const price = (Array.isArray(body.price_alerts) ? body.price_alerts : []).filter((r) => r && typeof r.coin === 'string' && Number(r.level) > 0 && (r.dir === 'above' || r.dir === 'below')).slice(0, LIMITS.hubPrice)
    .map((r) => ({ coin: r.coin, level: Number(r.level), dir: r.dir, note: String(r.note || '').slice(0, 160), rule_key: String(r.rule_key || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24) }));
  const ind = (Array.isArray(body.indicator_alerts) ? body.indicator_alerts : []).filter((r) => r && typeof r.coin === 'string' && /^(5m|15m|30m|1h|2h|4h|12h|1d|1w)$/.test(r.tf) && /^(rsi_level|rsi_wma|price_ema|ema_ema|macd_signal|price_band)$/.test(r.kind) && /^(up|down|both)$/.test(r.dir)).slice(0, LIMITS.ind)
    .map((r) => ({ coin: r.coin, tf: r.tf, kind: r.kind, dir: r.dir, params: indParams(r.kind, r.params && typeof r.params === 'object' ? r.params : {}) }));
  return { ok: true, value: { prefs: out, price_alerts: price, indicator_alerts: ind } };
}

/** Chart local alert (bc_chart_alerts_v1 row) -> server rule fields, or an error string. */
export function normalizeChartRule(r) {
  if (!r || typeof r !== 'object') return { error: 'rule' };
  const key = String(r.key || r.sym || '');
  const price = Number(r.price);
  if (!(price > 0) || !Number.isFinite(price)) return { error: 'price' };
  const cond = ['cross', 'up', 'down'].includes(r.cond) ? r.cond : 'cross';
  const id = typeof r.id === 'string' && /^[A-Za-z0-9_-]{4,32}$/.test(r.id) ? r.id : null;
  const last = Number(r.last);
  return { id, key, price, cond, note: String(r.note || '').slice(0, 80), repeat: !!r.repeat, active: r.active !== false, fired: Math.max(0, Math.floor(Number(r.fired) || 0)), last: last > 0 && Number.isFinite(last) ? last : null };
}

export function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS hub_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, updated_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS hub_push_subs (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, device TEXT NOT NULL,
      endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, lang TEXT NOT NULL DEFAULT 'vi', ua TEXT,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, last_ok_at INTEGER, last_error TEXT, fails INTEGER NOT NULL DEFAULT 0,
      UNIQUE (user_id, device));
    CREATE TABLE IF NOT EXISTS hub_push_prefs (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, prefs TEXT NOT NULL, updated_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS hub_alert_rules (
      id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      src TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, level REAL, cond TEXT, tf TEXT, ind TEXT, params TEXT,
      note TEXT NOT NULL DEFAULT '', rule_key TEXT, repeat INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
      ref REAL, fired INTEGER NOT NULL DEFAULT 0, fired_at INTEGER, last_bar INTEGER, ord INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS hub_alert_rules_user ON hub_alert_rules(user_id, src);
    CREATE INDEX IF NOT EXISTS hub_alert_rules_active ON hub_alert_rules(kind, active);
    CREATE TABLE IF NOT EXISTS hub_push_log (
      id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, type TEXT NOT NULL,
      payload TEXT NOT NULL, title TEXT NOT NULL, body TEXT, url TEXT, created_at INTEGER NOT NULL, acked_at INTEGER,
      repeats_left INTEGER NOT NULL DEFAULT 0, next_at INTEGER, sent INTEGER NOT NULL DEFAULT 0, tg INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS hub_push_log_user ON hub_push_log(user_id, created_at);
    CREATE INDEX IF NOT EXISTS hub_push_log_next ON hub_push_log(next_at) WHERE next_at IS NOT NULL;
  `);
}

const rid = (p) => p + randomBytes(9).toString('base64url');
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export class HubPush {
  /** @param {object} o {db, now, fetchImpl, log, env, origin, bot, limiter} */
  constructor({ db, now = Date.now, fetchImpl = globalThis.fetch, log = console, env = {}, origin = 'https://backcomtrader.vn', bot = null, market = null, limiter = null }) {
    Object.assign(this, { db, now, fetchImpl, log, env, origin, bot, market, limiter });
    ensureSchema(db);
    const P = (s) => db.prepare(s);
    this.q = {
      kv: P('SELECT v FROM hub_kv WHERE k = ?'),
      kvSet: P('INSERT INTO hub_kv (k, v, updated_at) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated_at = excluded.updated_at'),
      kvDel: P('DELETE FROM hub_kv WHERE k = ?'),
      subsOf: P('SELECT * FROM hub_push_subs WHERE user_id = ? ORDER BY id'),
      subByEndpoint: P('SELECT * FROM hub_push_subs WHERE endpoint = ?'),
      subDel: P('DELETE FROM hub_push_subs WHERE id = ?'),
      prefs: P('SELECT prefs FROM hub_push_prefs WHERE user_id = ?'),
      prefsSet: P('INSERT INTO hub_push_prefs (user_id, prefs, updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET prefs = excluded.prefs, updated_at = excluded.updated_at'),
      rules: P('SELECT * FROM hub_alert_rules WHERE user_id = ? AND src = ? ORDER BY ord, created_at'),
      user: P('SELECT * FROM users WHERE id = ?'),
    };
    this._vapid = null;
  }

  // ------------------------------------------------------------------------------------------ small key/value state
  kv(k, d = null) { const r = this.q.kv.get(k); if (!r) return d; try { return JSON.parse(r.v); } catch { return d; } }
  setKv(k, v) { this.q.kvSet.run(k, JSON.stringify(v), this.now()); }
  delKv(k) { this.q.kvDel.run(k); }

  /** {publicKey, privateKey, subject}: env override, else the stored pair, else a new pair stored now. */
  vapid() {
    if (this._vapid) return this._vapid;
    const subject = String(this.env.VAPID_SUBJECT || '').trim() || (/^https:/.test(this.origin) ? this.origin : 'mailto:backcomtrader.vn@gmail.com');
    if (this.env.VAPID_PUBLIC_KEY && this.env.VAPID_PRIVATE_KEY) {
      this._vapid = { publicKey: String(this.env.VAPID_PUBLIC_KEY).trim(), privateKey: String(this.env.VAPID_PRIVATE_KEY).trim(), subject };
      return this._vapid;
    }
    let k = this.kv('vapid');
    if (!k || !k.publicKey || !k.privateKey) { k = { ...generateVapidKeys(), created_at: this.now() }; this.setKv('vapid', k); this.log.info?.('[hub-push] generated a VAPID key pair'); }
    this._vapid = { publicKey: k.publicKey, privateKey: k.privateKey, subject };
    return this._vapid;
  }

  status() {
    const n = (sql) => this.db.prepare(sql).get().n;
    return { provider: meta.provider, configured: true, ready: true, subscriptions: n('SELECT COUNT(*) AS n FROM hub_push_subs'), rules: n('SELECT COUNT(*) AS n FROM hub_alert_rules WHERE active = 1') };
  }

  // ------------------------------------------------------------------------------------------ subscriptions
  /** Upsert this device's subscription for `user`. An endpoint that belonged to another account moves to this one. */
  subscribe(user, { device, subscription, lang, ua }) {
    const sub = normalizeSubscription(subscription, { allowLoopback: !/^https:/.test(this.origin) || this.env.HUB_PUSH_ALLOW_LOOPBACK === '1' });
    if (!sub) return { error: 'subscription' };
    if (!DEVICE_RE.test(String(device || ''))) return { error: 'device' };
    const t = this.now();
    const l = lang === 'en' ? 'en' : 'vi';
    const other = this.q.subByEndpoint.get(sub.endpoint);
    if (other && (other.user_id !== user.id || other.device !== device)) this.q.subDel.run(other.id);
    this.db.prepare(`INSERT INTO hub_push_subs (user_id, device, endpoint, p256dh, auth, lang, ua, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)
      ON CONFLICT(user_id, device) DO UPDATE SET endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang,
      ua = excluded.ua, updated_at = excluded.updated_at, fails = 0, last_error = NULL`)
      .run(user.id, device, sub.endpoint, sub.keys.p256dh, sub.keys.auth, l, String(ua || '').slice(0, 200), t, t);
    const subs = this.q.subsOf.all(user.id);
    if (subs.length > LIMITS.subsPerUser) for (const s of subs.slice(0, subs.length - LIMITS.subsPerUser)) this.q.subDel.run(s.id); // oldest first
    return { device };
  }

  unsubscribe(user, { device, endpoint } = {}) {
    let n = 0;
    if (device) n += this.db.prepare('DELETE FROM hub_push_subs WHERE user_id = ? AND device = ?').run(user.id, String(device)).changes;
    if (endpoint) n += this.db.prepare('DELETE FROM hub_push_subs WHERE user_id = ? AND endpoint = ?').run(user.id, String(endpoint)).changes;
    return n;
  }

  devices(user) { return this.q.subsOf.all(user.id).map((s) => ({ device: s.device, lang: s.lang, created_at: s.created_at, last_ok_at: s.last_ok_at, fails: s.fails })); }

  // ------------------------------------------------------------------------------------------ prefs + hub rules
  prefsOf(userId) { const r = this.q.prefs.get(userId); if (!r) return null; try { return JSON.parse(r.prefs); } catch { return null; } }

  /** The hub modal's lists (active rules only: a fired one-shot price alert is consumed). */
  hubState(user) {
    const price = this.q.rules.all(user.id, 'hub').filter((r) => r.kind === 'price' && r.active)
      .map((r) => ({ id: r.id, coin: r.key, level: r.level, dir: r.cond, note: r.note, rule_key: r.rule_key || '' }));
    const ind = this.q.rules.all(user.id, 'hub').filter((r) => r.kind === 'ind')
      .map((r) => ({ id: r.id, coin: r.key, tf: r.tf, kind: r.ind, dir: r.cond, params: JSON.parse(r.params || '{}') }));
    return { prefs: this.prefsOf(user.id), price_alerts: price, indicator_alerts: ind };
  }

  /**
   * Full replace of the user's hub prefs + hub price/indicator rules (the modal's Save). Rules that did not change keep
   * their row (so an indicator rule keeps its last evaluated bar, a price rule its id).
   * Returns {error: 'key', bad: [...]} for symbols the server cannot price.
   */
  setHubState(user, value) {
    const bad = [...value.price_alerts.map((r) => r.coin), ...value.indicator_alerts.map((r) => r.coin)].filter((k) => !resolveKey(k, this.market));
    if (bad.length) return { error: 'key', bad: [...new Set(bad)] };
    const t = this.now();
    const old = this.q.rules.all(user.id, 'hub');
    const sigP = (r) => `${r.key}|${r.level}|${r.cond}`;
    const sigI = (r) => `${r.key}|${r.tf}|${r.ind}|${r.cond}|${r.params}`;
    const keep = new Set();
    const ins = this.db.prepare(`INSERT INTO hub_alert_rules (id, user_id, src, kind, key, level, cond, tf, ind, params, note, rule_key, repeat, active, ord, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,1,?,?,?)`);
    tx(this.db, () => {
      this.q.prefsSet.run(user.id, JSON.stringify(value.prefs), t);
      value.price_alerts.forEach((r, i) => {
        const hit = old.find((o) => o.kind === 'price' && !keep.has(o.id) && o.active && ((r.rule_key && o.rule_key === r.rule_key) || sigP(o) === `${r.coin}|${r.level}|${r.dir}`));
        if (hit) { keep.add(hit.id); this.db.prepare('UPDATE hub_alert_rules SET key = ?, level = ?, cond = ?, note = ?, rule_key = ?, ord = ?, updated_at = ? WHERE id = ?').run(r.coin, r.level, r.dir, r.note, r.rule_key || hit.rule_key, i, t, hit.id); return; }
        ins.run(rid('hp'), user.id, 'hub', 'price', r.coin, r.level, r.dir, null, null, null, r.note, r.rule_key || null, i, t, t);
      });
      value.indicator_alerts.forEach((r, i) => {
        const params = JSON.stringify(r.params);
        const hit = old.find((o) => o.kind === 'ind' && !keep.has(o.id) && sigI(o) === `${r.coin}|${r.tf}|${r.kind}|${r.dir}|${params}`);
        if (hit) { keep.add(hit.id); this.db.prepare('UPDATE hub_alert_rules SET ord = ? WHERE id = ?').run(i, hit.id); return; }
        ins.run(rid('hi'), user.id, 'hub', 'ind', r.coin, null, r.dir, r.tf, r.kind, params, '', null, i, t, t);
      });
      for (const o of old) if (!keep.has(o.id)) this.db.prepare('DELETE FROM hub_alert_rules WHERE id = ?').run(o.id);
    });
    return { ok: true };
  }

  clearHubState(user) {
    this.db.prepare("DELETE FROM hub_alert_rules WHERE user_id = ? AND src = 'hub'").run(user.id);
    this.db.prepare('DELETE FROM hub_push_prefs WHERE user_id = ?').run(user.id);
  }

  // ------------------------------------------------------------------------------------------ chart rules (bc_chart_alerts_v1)
  chartRules(user) {
    return this.q.rules.all(user.id, 'chart').map((r) => ({ id: r.id, key: r.key, price: r.level, cond: r.cond, note: r.note, repeat: !!r.repeat, active: !!r.active, fired: r.fired, firedAt: r.fired_at }));
  }

  /**
   * PUT /api/chart/alerts: the client's list is the truth (full replace). A rule the server fired after the client last
   * saw it (server fired count > client's) stays inactive, so a stale tab cannot re-arm a consumed one-shot.
   */
  putChartRules(user, list) {
    if (!Array.isArray(list)) return { error: 'rules' };
    if (list.length > LIMITS.chart) return { error: 'too_many' };
    const rows = [];
    const perKey = {};
    for (const raw of list) {
      const r = normalizeChartRule(raw);
      if (r.error) return { error: r.error };
      if (!resolveKey(r.key, this.market)) return { error: 'key', key: r.key };
      perKey[r.key] = (perKey[r.key] || 0) + 1;
      if (perKey[r.key] > LIMITS.chartPerKey) return { error: 'too_many_for_key', key: r.key };
      rows.push(r);
    }
    const t = this.now();
    const old = new Map(this.q.rules.all(user.id, 'chart').map((o) => [o.id, o]));
    const seen = new Set();
    tx(this.db, () => {
      rows.forEach((r, i) => {
        let id = r.id && !seen.has(r.id) ? r.id : rid('c');
        const o = old.get(id);
        if (o && o.user_id !== user.id) id = rid('c');
        seen.add(id);
        if (o) {
          const moved = o.level !== r.price || o.cond !== r.cond;
          const active = o.fired > r.fired && !o.active && !moved ? 0 : r.active ? 1 : 0;
          this.db.prepare('UPDATE hub_alert_rules SET key = ?, level = ?, cond = ?, note = ?, repeat = ?, active = ?, ref = CASE WHEN ? THEN ? ELSE ref END, ord = ?, updated_at = ? WHERE id = ?')
            .run(r.key, r.price, r.cond, r.note, r.repeat ? 1 : 0, active, moved || (active && !o.active) ? 1 : 0, r.last, i, t, id);
        } else {
          // a rule whose id belongs to another user's row is re-keyed above; INSERT OR IGNORE guards the race
          this.db.prepare(`INSERT OR IGNORE INTO hub_alert_rules (id, user_id, src, kind, key, level, cond, note, repeat, active, ref, fired, ord, created_at, updated_at)
            VALUES (?,?,'chart','price',?,?,?,?,?,?,?,?,?,?,?)`).run(id, user.id, r.key, r.price, r.cond, r.note, r.repeat ? 1 : 0, r.active ? 1 : 0, r.last, r.fired, i, t, t);
        }
      });
      for (const id of old.keys()) if (!seen.has(id)) this.db.prepare('DELETE FROM hub_alert_rules WHERE id = ?').run(id);
    });
    this.setKv(`chartu:${user.id}`, t);
    return { rules: this.chartRules(user), u: t };
  }

  /** Move or delete one rule from the chart (server lines of hub rules can be dragged / deleted there too). */
  editRule(user, id, { level, dir, del }) {
    const r = this.db.prepare('SELECT * FROM hub_alert_rules WHERE id = ? AND user_id = ?').get(String(id), user.id);
    if (!r || r.kind !== 'price') return { error: 'not_found' };
    if (del) { this.db.prepare('DELETE FROM hub_alert_rules WHERE id = ?').run(r.id); return { ok: true }; }
    if (!(Number(level) > 0)) return { error: 'price' };
    const cond = r.src === 'hub' ? (dir === 'below' ? 'below' : dir === 'above' ? 'above' : r.cond) : r.cond;
    this.db.prepare('UPDATE hub_alert_rules SET level = ?, cond = ?, active = 1, updated_at = ? WHERE id = ?').run(Number(level), cond, this.now(), r.id);
    return { ok: true };
  }

  // ------------------------------------------------------------------------------------------ delivery
  /**
   * Send one alert to every device of `userId` (+ the linked Telegram chat unless prefs.tg === false) and log it.
   * `build(lang)` -> {title, body, url, tag?}. `opts.repeat` = how many re-sends (0..2) until acknowledged.
   */
  async deliver(userId, type, build, { repeat = 0, ttl = 3600, telegram = true } = {}) {
    const user = this.q.user.get(userId);
    if (!user || user.status !== 'active') return null;
    if (this.limiter && !this.limiter.hit(`hubpush:${userId}`, 60, 600_000).allowed) return null; // flood guard: 60 / 10 min
    const id = rid('n');
    const t = this.now();
    const vi = build('vi');
    const subs = this.q.subsOf.all(userId);
    const prefs = this.prefsOf(userId) || {};
    this.db.prepare(`INSERT INTO hub_push_log (id, user_id, type, payload, title, body, url, created_at, repeats_left, next_at) VALUES (?,?,?,?,?,?,?,?,?,?)`)
      .run(id, userId, type, JSON.stringify({ type, repeat: subs.length ? repeat : 0, langs: { vi, en: build('en') } }), vi.title, vi.body || '', vi.url || '', t, subs.length ? repeat : 0, subs.length && repeat > 0 ? t + REPEAT_DELAYS[0] : null);
    const sent = await this.pushTo(subs, (lang) => this.payload(id, type, build(lang), 0), ttl);
    let tg = 0;
    if (telegram && prefs.tg !== false) tg = this.telegram(user, build) ? 1 : 0;
    if (type === 'price' || type === 'indicator') {
      try { this.pwaPush?.personal(userId, 'chart', 'chart:' + id, build); }
      catch (e) { this.log.warn?.('[pwa-push] chart queue:', e.message); }
    }
    this.db.prepare('UPDATE hub_push_log SET sent = ?, tg = ? WHERE id = ?').run(sent, tg, id);
    this.trimLog(userId);
    return { id, sent, tg };
  }

  payload(id, type, m, rep) {
    return { t: 'alert', id, type, title: m.title, body: m.body || '', url: m.url || '/', tag: (m.tag || 'bc-' + type) + (rep ? '#r' + rep : ''), rep, ts: this.now() };
  }

  /** Push to the given subscription rows; 404/410 deletes the row. Returns how many push services accepted. */
  async pushTo(subs, payloadOf, ttl = 3600) {
    if (!subs.length) return 0;
    const vapid = this.vapid();
    let ok = 0;
    await Promise.all(subs.map(async (s) => {
      const r = await sendPush({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payloadOf(s.lang), { vapid, fetchImpl: this.fetchImpl, ttl, now: this.now });
      if (r.ok) { ok++; this.db.prepare('UPDATE hub_push_subs SET last_ok_at = ?, fails = 0, last_error = NULL WHERE id = ?').run(this.now(), s.id); return; }
      if (r.gone) { this.q.subDel.run(s.id); this.log.info?.(`[hub-push] subscription ${s.id} gone (${r.status}), deleted`); return; }
      const fails = s.fails + 1;
      if (fails >= 20 && r.status >= 400 && r.status < 500) this.q.subDel.run(s.id); // a permanently broken subscription
      else this.db.prepare('UPDATE hub_push_subs SET fails = ?, last_error = ? WHERE id = ?').run(fails, `${r.status} ${r.error || ''}`.slice(0, 200), s.id);
    }));
    return ok;
  }

  telegram(user, build) {
    const bot = this.bot;
    if (!bot || !bot.configured || !user.telegram_id) return false;
    const chat = bot.q?.chatOfUser?.get(user.id);
    if (!chat || chat.blocked_at) return false;
    const lang = bot.chatLang ? bot.chatLang(chat, user) : 'vi';
    const m = build(lang);
    const url = m.url ? new URL(m.url, this.origin).toString() : null;
    const kb = url && /^https:/.test(url) ? { reply_markup: { inline_keyboard: [[{ text: lang === 'en' ? 'Open chart' : 'Mở biểu đồ', url }]] } } : {};
    bot.safeSend(chat.chat_id, `🔔 <b>${esc(m.title)}</b>${m.body ? '\n' + esc(m.body) : ''}`, kb);
    return true;
  }

  /** Re-send unacknowledged alerts whose repeat time has come (tag "<tag>#r1", "#r2"). */
  async sendRepeats() {
    const t = this.now();
    const due = this.db.prepare('SELECT * FROM hub_push_log WHERE next_at IS NOT NULL AND next_at <= ? AND acked_at IS NULL AND repeats_left > 0 LIMIT 200').all(t);
    let n = 0;
    for (const row of due) {
      let p; try { p = JSON.parse(row.payload); } catch { p = null; }
      const left = row.repeats_left - 1;
      const rep = Math.max(1, (Number(p?.repeat) || row.repeats_left) - left); // 1 = first re-send ("#r1")
      this.db.prepare('UPDATE hub_push_log SET repeats_left = ?, next_at = ? WHERE id = ?').run(left, left > 0 ? t + REPEAT_DELAYS[Math.min(rep, REPEAT_DELAYS.length - 1)] : null, row.id);
      if (!p) continue;
      n += await this.pushTo(this.q.subsOf.all(row.user_id), (lang) => this.payload(row.id, row.type, p.langs[lang] || p.langs.vi, rep));
    }
    return n;
  }

  /** The service worker acknowledges a click / close / visible window: stops the repeats of that alert. */
  ack(id) {
    if (typeof id !== 'string' || !/^n[A-Za-z0-9_-]{8,20}$/.test(id)) return false;
    return this.db.prepare('UPDATE hub_push_log SET acked_at = COALESCE(acked_at, ?), next_at = NULL, repeats_left = 0 WHERE id = ?').run(this.now(), id).changes > 0;
  }

  history(user, limit = 50) {
    return this.db.prepare('SELECT * FROM hub_push_log WHERE user_id = ? ORDER BY created_at DESC LIMIT ?').all(user.id, Math.max(1, Math.min(120, limit)))
      .map((r) => {
        let langs = null; try { langs = JSON.parse(r.payload).langs; } catch { /* old row */ }
        return { id: r.id, t: r.created_at, type: r.type, title: r.title, body: r.body, url: r.url, langs, acked: !!r.acked_at, sent: r.sent, tg: !!r.tg };
      });
  }

  trimLog(userId) {
    this.db.prepare(`DELETE FROM hub_push_log WHERE user_id = ? AND id NOT IN (SELECT id FROM hub_push_log WHERE user_id = ? ORDER BY created_at DESC LIMIT ${LIMITS.logKeep})`).run(userId, userId);
  }

  /** "Alerts are on" push to one device (first enable). */
  async test(user, { device, lang }) {
    const subs = this.q.subsOf.all(user.id).filter((s) => !device || s.device === device);
    if (!subs.length) return { sent: 0 };
    const id = rid('n');
    const m = (l) => (l === 'en'
      ? { title: 'BackComTrader alerts are on', body: 'You will get your chart alerts here, even with the tab closed.', url: '/en/tools/chart', tag: 'bc-test' }
      : { title: 'Đã bật thông báo BackComTrader', body: 'Cảnh báo biểu đồ sẽ hiện ở đây, kể cả khi bạn đã đóng tab.', url: '/vi/tools/chart', tag: 'bc-test' });
    const sent = await this.pushTo(subs, (l) => this.payload(id, 'test', m(lang || l), 0), 600);
    return { sent };
  }
}

/** Integration-registry shape (status for the admin page). */
export function create({ env = {} } = {}) {
  return { meta, configured: true, status() { return { provider: meta.provider, configured: true, vapid: env.VAPID_PUBLIC_KEY ? 'env' : 'generated (hub_kv)' }; } };
}
