// Key/value settings with defaults (admin /admin/settings). Reads are cached for 30 s, like the source ("effective in 30 s").
export const DEFAULTS = {
  'withdraw.networks': {
    tron: { name: 'TRON (TRC20)', chain: 'TRX', min_amount: 10, fee: 2.5, image: 'images/networks/trx.png', status: 'active' },
    bsc: { name: 'BSC (BEP20)', chain: 'BSC', min_amount: 10, fee: 1, image: 'images/networks/bsc.png', status: 'active' },
    binance_internal_transfer: { name: 'Binance UID', chain: 'Internal Transfer', min_amount: 10, fee: 0, image: 'images/networks/binance.png', status: 'active', exchange: 'binance' },
    okx_internal_transfer: { name: 'OKX UID', chain: 'Internal Transfer', min_amount: 10, fee: 0, image: 'images/networks/okx.png', status: 'active', exchange: 'okx' },
    bybit_internal_transfer: { name: 'Bybit UID', chain: 'Internal Transfer', min_amount: 10, fee: 0, image: 'images/networks/bybit.png', status: 'active', exchange: 'bybit' },
    bitget_internal_transfer: { name: 'Bitget UID', chain: 'Internal Transfer', min_amount: 10, fee: 0, image: 'images/networks/bitget.png', status: 'active', exchange: 'bitget' },
    mexc_internal_transfer: { name: 'MEXC UID', chain: 'Internal Transfer', min_amount: 10, fee: 0, image: 'images/networks/mexc.png', status: 'active', exchange: 'mexc' },
    bingx_internal_transfer: { name: 'BingX UID', chain: 'Internal Transfer', min_amount: 10, fee: 0, image: 'images/networks/bingx.png', status: 'active', exchange: 'bingx' },
  },
  'withdraw.limits': { max_pending_per_user: 1, max_per_request: 5000, max_per_24h: 10000, only_connected_uid: true },
  'withdraw.review': { required_for_onchain: false, max_video_mb: 60, max_seconds: 120, retention_days: 30 },
  'withdraw.audit': { enabled: false, from_amount: 1000, from_risk_score: 60 },
  'crypto.payout': { monday_time: '09:00', modes: {}, commission_divisor: {} },
  'rewards.checkin': { max_streak: 7, points: [1000, 2000, 3000, 4000, 5000, 6000, 10000] },
  'rewards.referral': { reward_per_million: 10, max_volume_millions: 10, min_volume_usd: 1000000 },
  // Bot EA (server/routes/bot-ea.mjs): the Telegram group eligible partners join to download the bot (served to them only)
  'bot_ea': { telegram_url: 'https://t.me/backcomtradervn' },
  // Gold price hub (/vi/gia-vang): the "Nhóm tư vấn giá vàng" Telegram button, public via GET /api/public/gold-config
  'gold': { telegram_url: 'https://t.me/backcomtrader16666' },
  'general': { app_name: 'BackComTrader', default_locale: 'vi', mail_from_name: 'BackComTrader' },
};

/** Accepted gold Telegram group links (https://t.me/<group> or an invite https://t.me/+<code>). */
export const GOLD_TG_RE = /^https:\/\/t\.me\/[A-Za-z0-9_+][A-Za-z0-9_+/-]{1,120}$/;

const TTL = 30_000;

export class Settings {
  constructor({ db, now = Date.now }) {
    this.db = db;
    this.now = now;
    this.cache = new Map();
    this.q = {
      get: db.prepare('SELECT * FROM settings WHERE key = ?'),
      all: db.prepare('SELECT * FROM settings'),
      put: db.prepare(`INSERT INTO settings (key, value, updated_at, updated_by) VALUES (?,?,?,?)
                       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`),
      del: db.prepare('DELETE FROM settings WHERE key = ?'),
    };
  }

  get(key) {
    const c = this.cache.get(key);
    if (c && c.exp > this.now()) return c.v;
    const row = this.q.get.get(key);
    const def = DEFAULTS[key];
    let v = def;
    if (row) {
      try {
        const parsed = JSON.parse(row.value);
        v = def && typeof def === 'object' && !Array.isArray(def) && parsed && typeof parsed === 'object' && !Array.isArray(parsed) && !key.endsWith('.networks')
          ? { ...def, ...parsed } : parsed;
      } catch { v = def; }
    }
    this.cache.set(key, { v, exp: this.now() + TTL });
    return v;
  }

  set(key, value, byId = null) {
    this.q.put.run(key, JSON.stringify(value), this.now(), byId);
    this.cache.delete(key);
  }

  reset(key) {
    this.q.del.run(key);
    this.cache.delete(key);
  }

  list() {
    const rows = new Map(this.q.all.all().map((r) => [r.key, r]));
    const keys = new Set([...Object.keys(DEFAULTS), ...rows.keys()]);
    return [...keys].sort().map((key) => ({
      key, value: this.get(key), default: DEFAULTS[key] ?? null,
      updated_at: rows.get(key) ? new Date(rows.get(key).updated_at).toISOString() : null,
      updated_by: rows.get(key)?.updated_by ?? null,
    }));
  }
}

/**
 * withdraw.networks as users see them: an internal-transfer method tied to an exchange (Binance/OKX/Bybit/... UID) is
 * 'inactive' while that exchange is not offered (server/lib/supported.mjs), whatever the stored setting says, and is
 * flagged `venue_hidden` so the admin can tell why. On-chain networks (TRC20, BEP20) are unaffected.
 */
export function effectiveNetworks(settings, venues) {
  const n = settings.get('withdraw.networks') || {};
  const out = {};
  for (const [code, v] of Object.entries(n)) {
    const hidden = Boolean(v && v.exchange) && venues && !venues.has(v.exchange);
    out[code] = hidden ? { ...v, status: 'inactive', venue_hidden: true } : v;
  }
  return out;
}
