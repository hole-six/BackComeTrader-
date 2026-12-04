// Outbox pacing for non-transactional mail (lifecycle automations + broadcasts), so the consumer Gmail account that sends
// everything never looks like a bulk sender (owner priority 2026-12-04: "don't get the Gmail account blocked").
//
//   priority 0  transactional (verification, security codes, money movements, status changes): always sent, never
//               budgeted; only slowed down (one mail every tx_gap_paused_s) while bulk sending is auto-paused.
//   priority 1  lifecycle automations           } "bulk": sent one at a time, only 08:00-21:00 ICT, with a random
//   priority 2  broadcasts / campaigns          } 60-180 s gap, an hourly cap, a warm-up daily cap and per-user caps.
//
// Daily cap (ICT calendar day): bulk today <= min(warm-up cap, daily_limit - max(transactional sent today, reserve)).
// Warm-up: starts at warmup_start, +warmup_step after every day that sent bulk mail without an SMTP error, up to
// daily_limit - transactional_reserve; back to warmup_start after 30 idle days.
// Per user: at most 1 bulk mail per user_gap_hours and user_week_max per 7 days (rows slide to the next allowed slot).
// Auto-pause: a throttling answer (421/450/451/452/454, 5.4.5, "rate", "quota", "temporarily", "too many") or a bounce
// spike pauses bulk sending for 6 h, then 12 h, then 24 h (exponential, level decays after 7 quiet days), alerts the
// owner (Telegram admin chats + owner mail) and shows in Admin -> Email.
//
// Config: env MAIL_DAILY_LIMIT (default 300, incl. transactional), MAIL_TRANSACTIONAL_RESERVE (100), MAIL_HOURLY_CAP
// (30), MAIL_WARMUP_START (100), MAIL_WARMUP_STEP (25); the admin can override every field (setting "email.pacing").
// State (warm-up cap, pause, next slot) lives in the mail_state table so a restart keeps it.

export const VN_OFFSET = 7 * 3_600_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

export const PACING_FIELDS = {
  daily_limit: [20, 2000], transactional_reserve: [0, 1000], warmup_start: [5, 2000], warmup_step: [0, 500],
  hourly_cap: [1, 500], gap_min_s: [5, 3600], gap_max_s: [5, 7200], user_gap_hours: [0, 24 * 14], user_week_max: [1, 50],
  send_start_hour: [0, 23], send_end_hour: [1, 24], tx_gap_paused_s: [0, 600],
};

const n = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v !== null && v !== undefined ? Number(v) : d);

/** Defaults from the environment (config.mail), before the admin override. */
export function pacingDefaults(mail = {}) {
  return {
    daily_limit: n(mail.dailyLimit, 300),
    transactional_reserve: n(mail.transactionalReserve, 100),
    warmup_start: n(mail.warmupStart, 100),
    warmup_step: n(mail.warmupStep, 25),
    hourly_cap: n(mail.hourlyCap, 30),
    gap_min_s: 60,
    gap_max_s: 180,
    user_gap_hours: 48,
    user_week_max: 3,
    send_start_hour: 8,
    send_end_hour: 21,
    tx_gap_paused_s: 20,
  };
}

/** Clean an admin edit: integers inside PACING_FIELDS bounds; returns {value, errors}. */
export function cleanPacing(input, base) {
  const out = { ...base };
  const errors = {};
  for (const [k, [lo, hi]] of Object.entries(PACING_FIELDS)) {
    if (!(k in (input || {}))) continue;
    const v = Number(input[k]);
    if (!Number.isInteger(v) || v < lo || v > hi) errors[k] = ['invalid'];
    else out[k] = v;
  }
  if (out.gap_max_s < out.gap_min_s) errors.gap_max_s = ['less_than_min'];
  if (out.send_end_hour <= out.send_start_hour) errors.send_end_hour = ['before_start'];
  if (out.transactional_reserve >= out.daily_limit) errors.transactional_reserve = ['too_large'];
  return { value: out, errors };
}

export const vnDay = (t) => new Date(t + VN_OFFSET).toISOString().slice(0, 10);
export const vnHour = (t) => new Date(t + VN_OFFSET).getUTCHours();
/** UTC ms of 00:00 ICT of the day containing t. */
export const vnDayStart = (t) => Math.floor((t + VN_OFFSET) / DAY) * DAY - VN_OFFSET;

/** SMTP answers that mean "slow down" (Gmail: 421 4.7.0, 450/451/452 4.2.1 / 4.3.0, 454, 550 5.4.5 daily limit). */
export function isThrottle(err) {
  const code = Number(err && err.responseCode);
  const msg = String((err && (err.response || err.message)) || err || '');
  return [421, 450, 451, 452, 454].includes(code) || /\b5\.4\.5\b|rate|quota|temporar|too many|limit exceeded/i.test(msg);
}

export class Pacer {
  /**
   * @param {object} o
   * @param {import('node:sqlite').DatabaseSync} o.db
   * @param {() => object} o.config   current pacing config (defaults + admin override)
   * @param {Function} [o.now]
   * @param {Function} [o.random]     () => [0,1) (tests pin it)
   * @param {Function} [o.onPause]    ({until, reason, level}) => void  (alerts)
   */
  constructor({ db, config, now = Date.now, random = Math.random, onPause = null }) {
    this.db = db;
    this.getConfig = config;
    this.now = now;
    this.random = random;
    this.onPause = onPause;
    this.lastTxAt = 0;
    db.exec('CREATE TABLE IF NOT EXISTS mail_state (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)');
    this.q = {
      get: db.prepare('SELECT value FROM mail_state WHERE key = ?'),
      put: db.prepare(`INSERT INTO mail_state (key, value, updated_at) VALUES (?,?,?)
                       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`),
      sentSince: db.prepare(`SELECT SUM(CASE WHEN priority > 0 THEN 1 ELSE 0 END) AS bulk, SUM(CASE WHEN priority = 0 THEN 1 ELSE 0 END) AS tx
                             FROM mail_outbox WHERE status = 'sent' AND sent_at >= ?`),
      userSent: db.prepare(`SELECT sent_at FROM mail_outbox WHERE user_id = ? AND priority > 0 AND status = 'sent' AND sent_at > ? ORDER BY sent_at DESC LIMIT 60`),
      queued: db.prepare(`SELECT priority, COUNT(*) AS n FROM mail_outbox WHERE status = 'queued' GROUP BY priority`),
    };
    this._state = null;
  }

  get cfg() { return this.getConfig(); }

  state() {
    if (!this._state) {
      let s = null;
      try { s = JSON.parse(this.q.get.get('pacing')?.value || 'null'); } catch { s = null; }
      this._state = s && typeof s === 'object' ? s : {};
    }
    return this._state;
  }

  save() { this.q.put.run('pacing', JSON.stringify(this._state || {}), this.now()); }

  maxBulk() { const c = this.cfg; return Math.max(0, c.daily_limit - c.transactional_reserve); }

  /** New ICT day: ramp the warm-up cap when the last active day sent bulk mail without SMTP errors. */
  rollDay(t = this.now()) {
    const s = this.state();
    const c = this.cfg;
    const today = vnDay(t);
    if (s.cap == null) { s.cap = Math.min(c.warmup_start, this.maxBulk()); s.day = today; this.save(); return s; }
    if (s.day === today) return s;
    if (s.bulk_day === s.day && !s.err_day) s.cap = Math.min(s.cap + c.warmup_step, this.maxBulk());
    if (s.last_bulk_at && t - s.last_bulk_at > 30 * DAY) s.cap = Math.min(c.warmup_start, this.maxBulk());
    if (s.pause_level && (!s.last_pause_at || t - s.last_pause_at > 7 * DAY)) s.pause_level = 0;
    s.day = today;
    s.err_day = false;
    this.save();
    return s;
  }

  inHours(t = this.now()) {
    const h = vnHour(t);
    return h >= this.cfg.send_start_hour && h < this.cfg.send_end_hour;
  }

  /** Next start of the sending window at or after t. */
  nextWindow(t = this.now()) {
    if (this.inHours(t)) return t;
    const start = vnDayStart(t) + this.cfg.send_start_hour * HOUR;
    return vnHour(t) < this.cfg.send_start_hour ? start : start + DAY;
  }

  paused(t = this.now()) {
    const s = this.state();
    return Boolean(s.paused_until && s.paused_until > t);
  }

  counts(t = this.now()) {
    const day = this.q.sentSince.get(vnDayStart(t));
    const hour = this.q.sentSince.get(t - HOUR);
    return { bulkToday: day.bulk || 0, txToday: day.tx || 0, bulkLastHour: hour.bulk || 0 };
  }

  /** How many bulk mails may still go out today. */
  bulkLeftToday(t = this.now()) {
    const s = this.rollDay(t);
    const c = this.cfg;
    const k = this.counts(t);
    const cap = Math.min(s.cap, this.maxBulk(), c.daily_limit - Math.max(k.txToday, c.transactional_reserve));
    return Math.max(0, cap - k.bulkToday);
  }

  /** {ok} or {ok:false, reason, retryAt}. */
  canSendBulk(t = this.now()) {
    const s = this.rollDay(t);
    if (this.paused(t)) return { ok: false, reason: 'paused', retryAt: s.paused_until };
    if (!this.inHours(t)) return { ok: false, reason: 'quiet_hours', retryAt: this.nextWindow(t) };
    if (this.bulkLeftToday(t) <= 0) return { ok: false, reason: 'daily_cap', retryAt: this.nextWindow(vnDayStart(t) + DAY) };
    if (this.counts(t).bulkLastHour >= this.cfg.hourly_cap) return { ok: false, reason: 'hourly_cap', retryAt: t + 5 * 60_000 };
    if (s.next_bulk_at && t < s.next_bulk_at) return { ok: false, reason: 'gap', retryAt: s.next_bulk_at };
    return { ok: true };
  }

  /** Random gap (ms) between two bulk sends, in [gap_min_s, gap_max_s]. */
  gapMs() {
    const c = this.cfg;
    return Math.round((c.gap_min_s + this.random() * (c.gap_max_s - c.gap_min_s)) * 1000);
  }

  afterBulkSend(t = this.now()) {
    const s = this.state();
    s.next_bulk_at = t + this.gapMs();
    s.bulk_day = vnDay(t);
    s.last_bulk_at = t;
    this.save();
  }

  /** Transactional mail: unthrottled, except one every tx_gap_paused_s while bulk sending is paused. */
  txReady(t = this.now()) {
    return !this.paused(t) || t - this.lastTxAt >= this.cfg.tx_gap_paused_s * 1000;
  }

  afterTxSend(t = this.now()) { this.lastTxAt = t; }

  /** Earliest time (ms) this user may get another bulk mail; 0 = now. */
  userNextAllowed(userId, t = this.now()) {
    if (!userId) return 0;
    const c = this.cfg;
    const rows = this.q.userSent.all(userId, t - 7 * DAY).map((r) => r.sent_at);
    let next = 0;
    if (rows.length && c.user_gap_hours > 0 && rows[0] > t - c.user_gap_hours * HOUR) next = rows[0] + c.user_gap_hours * HOUR;
    if (rows.length >= c.user_week_max) next = Math.max(next, rows[c.user_week_max - 1] + 7 * DAY);
    return next > t ? next : 0;
  }

  /** SMTP error hook. Throttling answers pause bulk sending; any error stops today's warm-up ramp. */
  onError(err, row, { permanent = false } = {}) {
    const t = this.now();
    const s = this.rollDay(t);
    s.err_day = true;
    if (isThrottle(err)) { this.pause('smtp_throttle', String((err && (err.response || err.message)) || '').slice(0, 200)); return; }
    if (permanent && row && row.priority > 0) {
      s.bounces = (s.bounces || []).filter((x) => x > t - HOUR).concat(t);
      const sentHour = this.counts(t).bulkLastHour;
      if (s.bounces.length >= 5 || (s.bounces.length >= 3 && s.bounces.length >= 0.1 * Math.max(1, sentHour))) {
        const nb = s.bounces.length;
        s.bounces = [];
        this.pause('bounce_spike', `${nb} rejected recipients within an hour`);
        return;
      }
    }
    this.save();
  }

  /** Pause bulk sending: 6 h, 12 h, 24 h (cap) by level. */
  pause(reason, detail = '') {
    const t = this.now();
    const s = this.state();
    if (this.paused(t)) { s.pause_detail = detail || s.pause_detail; this.save(); return; } // already paused: no new alert
    s.pause_level = Math.min((s.pause_level || 0) + 1, 3);
    const dur = Math.min(6 * HOUR * 2 ** (s.pause_level - 1), 24 * HOUR);
    s.paused_until = t + dur;
    s.pause_reason = reason;
    s.pause_detail = detail;
    s.last_pause_at = t;
    s.err_day = true;
    this.save();
    try { this.onPause?.({ until: s.paused_until, reason, detail, level: s.pause_level, hours: dur / HOUR }); } catch { /* alerts never break sending */ }
  }

  resume() {
    const s = this.state();
    s.paused_until = null;
    s.pause_reason = null;
    s.pause_detail = null;
    this.save();
  }

  queue() {
    const out = { transactional: 0, lifecycle: 0, broadcast: 0 };
    for (const r of this.q.queued.all()) {
      if (r.priority === 0) out.transactional += r.n; else if (r.priority === 1) out.lifecycle += r.n; else out.broadcast += r.n;
    }
    out.total_bulk = out.lifecycle + out.broadcast;
    return out;
  }

  /**
   * Estimated time (ms) when `count` more bulk mails have gone out: hour-by-hour simulation over sending hours,
   * hourly cap / average gap, today's remaining cap, then the warm-up ramp (assumes no errors). null when count = 0.
   */
  eta(count, t = this.now()) {
    if (!count) return null;
    const c = this.cfg;
    const s = this.rollDay(t);
    const perHour = Math.max(1, Math.min(c.hourly_cap, Math.floor(3600 / Math.max(1, (c.gap_min_s + c.gap_max_s) / 2))));
    let left = count;
    let cursor = Math.max(t, this.paused(t) ? s.paused_until : t);
    let dayKey = vnDay(cursor);
    let dayLeft = dayKey === vnDay(t) ? this.bulkLeftToday(t) : Math.min(s.cap, this.maxBulk());
    let cap = s.cap;
    for (let i = 0; i < 24 * 400 && left > 0; i++) {
      const k = vnDay(cursor);
      if (k !== dayKey) { dayKey = k; cap = Math.min(cap + c.warmup_step, this.maxBulk()); dayLeft = cap; }
      if (this.inHours(cursor) && dayLeft > 0) {
        const take = Math.min(left, perHour, dayLeft);
        left -= take;
        dayLeft -= take;
        if (left <= 0) return cursor + Math.round((take / perHour) * HOUR);
      }
      cursor = Math.floor(cursor / HOUR) * HOUR + HOUR;
    }
    return left > 0 ? null : cursor;
  }

  /** Admin view. */
  snapshot(t = this.now()) {
    const s = this.rollDay(t);
    const k = this.counts(t);
    const q = this.queue();
    const iso = (x) => (x ? new Date(x).toISOString() : null);
    return {
      config: { ...this.cfg },
      state: {
        bulk_cap_today: Math.min(s.cap, this.maxBulk()),
        bulk_left_today: this.bulkLeftToday(t),
        sent_today: { transactional: k.txToday, bulk: k.bulkToday },
        sent_last_hour_bulk: k.bulkLastHour,
        paused_until: this.paused(t) ? iso(s.paused_until) : null,
        pause_reason: this.paused(t) ? s.pause_reason : null,
        pause_detail: this.paused(t) ? s.pause_detail : null,
        pause_level: s.pause_level || 0,
        quiet_now: !this.inHours(t),
        next_bulk_at: iso(s.next_bulk_at && s.next_bulk_at > t ? s.next_bulk_at : null),
      },
      queue: q,
      eta_at: iso(this.eta(q.total_bulk, t)),
    };
  }
}
