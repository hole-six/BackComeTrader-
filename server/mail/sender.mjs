// Mail sender: a durable SQLite outbox + background worker with exponential retry, over Gmail SMTP (nodemailer).
// Rows carry a priority: 0 transactional (default: every existing caller), 1 lifecycle automation, 2 broadcast.
// With a pacer attached (server/mail/pacing.mjs, wired in app.mjs) priority 1-2 mail is sent one at a time inside the
// sending hours, within the daily / hourly / per-user caps; priority 0 is never budgeted. Bulk rows can carry
// List-Unsubscribe headers and are de-duplicated (same address + subject + template within 7 days is dropped).
import nodemailer from 'nodemailer';
import { createHash } from 'node:crypto';
import { render } from './templates.mjs';

export const RETRY_DELAYS_MS = [30_000, 120_000, 600_000, 1_800_000, 7_200_000]; // then give up (6 attempts in total)

export class MailNotConfiguredError extends Error {
  constructor() {
    super('mail_not_configured');
    this.code = 'mail_not_configured';
  }
}

export function createSmtpTransport(smtp) {
  return nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: { user: smtp.user, pass: smtp.pass },
    pool: true,
    maxConnections: 1, // one SMTP connection, one message at a time: never parallel sends from the Gmail account
    maxMessages: 50,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
}

/** RFC 2606 reserved TLD: such addresses (the local admin account) must never reach the outbox. */
export const isUndeliverable = (to) => /\.invalid>?$/i.test(String(to ?? '').trim());

const isPermanent = (err) => {
  const code = Number(err && err.responseCode);
  return code >= 500 && code !== 535 && code !== 534; // 534/535 = auth problems: fixable config, keep retrying
};

/** Columns added to mail_outbox for pacing / campaigns (created at startup, no migration number). */
export function ensureMailSchema(db) {
  const cols = new Set(db.prepare('PRAGMA table_info(mail_outbox)').all().map((c) => c.name));
  const add = [
    ['priority', 'INTEGER NOT NULL DEFAULT 0'], ['user_id', 'INTEGER'], ['category', 'TEXT'], ['campaign_id', 'INTEGER'],
    ['automation', 'TEXT'], ['headers', 'TEXT'], ['dedupe_key', 'TEXT'],
  ];
  for (const [c, type] of add) if (!cols.has(c)) db.exec(`ALTER TABLE mail_outbox ADD COLUMN ${c} ${type}`);
  db.exec(`CREATE INDEX IF NOT EXISTS mail_outbox_prio ON mail_outbox(status, priority, next_attempt_at);
    CREATE INDEX IF NOT EXISTS mail_outbox_user ON mail_outbox(user_id, sent_at);
    CREATE INDEX IF NOT EXISTS mail_outbox_dedupe ON mail_outbox(dedupe_key);
    CREATE INDEX IF NOT EXISTS mail_outbox_campaign ON mail_outbox(campaign_id, status);
    CREATE INDEX IF NOT EXISTS mail_outbox_automation ON mail_outbox(automation, status);`);
}

export class Mailer {
  /**
   * @param {object} o
   * @param {import('node:sqlite').DatabaseSync} o.db
   * @param {object} o.config      full app config (uses config.smtp, config.appOrigin)
   * @param {object} [o.transport] anything with sendMail(msg) -> Promise (tests inject a fake)
   */
  constructor({ db, config, transport = null, now = Date.now, retryDelays = RETRY_DELAYS_MS, log = console }) {
    this.db = db;
    this.config = config;
    this.now = now;
    this.retryDelays = retryDelays;
    this.log = log;
    this._transport = transport;
    this.busy = null;
    this.timer = null;
    this.pacer = null; // server/mail/pacing.mjs (app.mjs); without it every row is sent as soon as it is due
    this.beforeSend = null; // (row) => boolean: last check for bulk rows (opt-out, stop conditions); false = skipped
    ensureMailSchema(db);
    this.q = {
      insert: db.prepare(`INSERT INTO mail_outbox (to_addr, subject, html, text, template, reply_to, status, attempts, next_attempt_at, created_at,
                          priority, user_id, category, campaign_id, automation, headers, dedupe_key)
                          VALUES (?,?,?,?,?,?, 'queued', 0, ?, ?, ?,?,?,?,?,?,?)`),
      due: db.prepare(`SELECT * FROM mail_outbox WHERE status = 'queued' AND next_attempt_at <= ? AND priority = 0 ORDER BY id LIMIT 20`),
      dueBulk: db.prepare(`SELECT * FROM mail_outbox WHERE status = 'queued' AND next_attempt_at <= ? AND priority > 0 ORDER BY priority, id LIMIT ?`),
      slide: db.prepare('UPDATE mail_outbox SET next_attempt_at = ? WHERE id = ?'),
      skip: db.prepare(`UPDATE mail_outbox SET status = 'skipped', last_error = ? WHERE id = ? AND status = 'queued'`),
      dupe: db.prepare(`SELECT 1 FROM mail_outbox WHERE dedupe_key = ? AND status IN ('queued','sent') AND created_at > ? LIMIT 1`),
      sent: db.prepare(`UPDATE mail_outbox SET status = 'sent', attempts = attempts + 1, sent_at = ?, last_error = NULL WHERE id = ?`),
      retry: db.prepare(`UPDATE mail_outbox SET attempts = attempts + 1, next_attempt_at = ?, last_error = ? WHERE id = ?`),
      failed: db.prepare(`UPDATE mail_outbox SET status = 'failed', attempts = attempts + 1, last_error = ? WHERE id = ?`),
      prune: db.prepare(`DELETE FROM mail_outbox WHERE status = 'sent' AND sent_at < ?`),
    };
  }

  get configured() {
    return Boolean(this._transport) || Boolean(this.config.smtp.configured);
  }

  /** From: MAIL_FROM (a transactional provider's verified sender) or the SMTP login (Gmail). */
  get from() {
    const name = String(this.config.smtp.fromName || 'BackComTrader').replace(/["\r\n]/g, '');
    return `"${name}" <${this.config.smtp.from || this.config.smtp.user || 'no-reply@localhost'}>`;
  }

  transport() {
    if (!this._transport) {
      if (!this.config.smtp.configured) throw new MailNotConfiguredError();
      this._transport = createSmtpTransport(this.config.smtp);
    }
    return this._transport;
  }

  /**
   * Queue a ready message. Throws MailNotConfiguredError when SMTP is not set up. Returns the outbox id, or null when
   * the recipient is undeliverable by design (the reserved .invalid TLD, e.g. the local admin account) or the same
   * bulk message already went to that address within 7 days.
   */
  enqueue({ to, subject, html, text, template = null, replyTo = null, priority = 0, userId = null, category = null, campaignId = null,
    automation = null, headers = null, notBefore = null }) {
    if (isUndeliverable(to)) return null;
    if (!this.configured) throw new MailNotConfiguredError();
    const t = this.now();
    const p = [0, 1, 2].includes(priority) ? priority : 0;
    let dedupe = null;
    if (p > 0) {
      dedupe = createHash('sha256').update(`${String(to).toLowerCase()}\n${subject}\n${template || ''}`).digest('hex').slice(0, 32);
      if (this.q.dupe.get(dedupe, t - 7 * 86_400_000)) return null;
    }
    const r = this.q.insert.run(String(to), String(subject), html, text, template, replyTo, Math.max(t, Number(notBefore) || 0), t,
      p, userId, category, campaignId, automation, headers ? JSON.stringify(headers) : null, dedupe);
    this.kick();
    return Number(r.lastInsertRowid);
  }

  /**
   * Render a template and queue it. Bulk options (lifecycle / broadcast): priority 1|2, userId, category, campaignId,
   * automation, unsubscribeUrl + prefsUrl (footer links), headers (List-Unsubscribe), notBefore.
   */
  send(template, { to, locale = 'vi', data = {}, replyTo = null, unsubscribeUrl = null, prefsUrl = null, ...meta }) {
    const msg = render(template, { locale, origin: this.config.appOrigin, data, unsubscribeUrl, prefsUrl });
    return this.enqueue({ to, ...msg, template, replyTo, ...meta });
  }

  /** Best-effort variant: never throws (used for alerts that must not break the request). */
  trySend(template, opts) {
    try { return this.send(template, opts); } catch (e) {
      if (e.code !== 'mail_not_configured') this.log.error?.('[mail] enqueue failed:', e.message);
      return null;
    }
  }

  kick() {
    if (this.timer) setImmediate(() => this.flush().catch(() => {}));
  }

  /** Deliver everything that is due. Safe to call concurrently (calls share one run). */
  flush() {
    if (!this.busy) {
      this.busy = this._flush().finally(() => { this.busy = null; });
    }
    return this.busy;
  }

  async _flush() {
    const stats = { sent: 0, retried: 0, failed: 0 };
    if (!this.configured) return stats;
    const pacer = this.pacer;
    for (;;) {
      let progressed = false;
      for (const row of this.q.due.all(this.now())) {
        if (pacer && !pacer.txReady(this.now())) break;
        await this._deliver(row, stats);
        pacer?.afterTxSend(this.now());
        progressed = true;
      }
      if (!pacer) {
        for (const row of this.q.dueBulk.all(this.now(), 20)) {
          if (this._check(row, stats)) await this._deliver(row, stats);
          progressed = true;
        }
      } else if (pacer.canSendBulk(this.now()).ok) {
        // one bulk mail per pass: the pacer then waits a random gap (60-180 s by default) before the next one
        for (const row of this.q.dueBulk.all(this.now(), 50)) {
          const next = pacer.userNextAllowed(row.user_id, this.now());
          if (next) { this.q.slide.run(next, row.id); stats.deferred = (stats.deferred || 0) + 1; continue; } // per-user cap: next allowed slot
          if (!this._check(row, stats)) continue;
          await this._deliver(row, stats);
          pacer.afterBulkSend(this.now());
          progressed = true;
          break;
        }
      }
      if (!progressed) break;
    }
    this.q.prune.run(this.now() - 30 * 24 * 3600 * 1000);
    return stats;
  }

  _check(row, stats) {
    if (!this.beforeSend) return true;
    let okd = true;
    try { okd = this.beforeSend(row) !== false; } catch (e) { this.log.warn?.('[mail] beforeSend:', e.message); }
    if (!okd) { this.q.skip.run('no longer eligible (opted out or the trigger condition ended)', row.id); stats.skipped = (stats.skipped || 0) + 1; }
    return okd;
  }

  async _deliver(row, stats) {
    try {
      let headers = null;
      try { headers = row.headers ? JSON.parse(row.headers) : null; } catch { headers = null; }
      await this.transport().sendMail({
        from: this.from, to: row.to_addr, subject: row.subject, html: row.html, text: row.text,
        ...(row.reply_to ? { replyTo: row.reply_to } : {}),
        ...(headers ? { headers } : {}),
      });
      this.q.sent.run(this.now(), row.id);
      stats.sent++;
    } catch (err) {
      const msg = String(err && (err.response || err.message) || err).slice(0, 500);
      const delay = this.retryDelays[row.attempts];
      if (isPermanent(err) || delay == null) {
        this.q.failed.run(msg, row.id);
        stats.failed++;
        this.log.error?.(`[mail] #${row.id} to ${row.to_addr} failed permanently: ${msg}`);
        try { this.onFailed?.(row, msg); } catch { /* alert hook must not break delivery */ }
      } else {
        this.q.retry.run(this.now() + delay, msg, row.id);
        stats.retried++;
        this.log.warn?.(`[mail] #${row.id} to ${row.to_addr} will retry in ${delay / 1000}s: ${msg}`);
      }
      try { this.pacer?.onError(err, row, { permanent: isPermanent(err) }); } catch (e) { this.log.warn?.('[mail] pacer:', e.message); }
    }
  }

  start(intervalMs = 5000) {
    if (this.timer) return;
    this.timer = setInterval(() => this.flush().catch((e) => this.log.error?.('[mail] worker:', e.message)), intervalMs);
    this.timer.unref?.();
    this.kick();
  }

  async stop() {
    clearInterval(this.timer);
    this.timer = null;
    if (this.busy) await this.busy.catch(() => {});
    if (this._transport && typeof this._transport.close === 'function') this._transport.close();
  }
}
