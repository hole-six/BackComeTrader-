// Mail sender: a durable SQLite outbox + background worker with exponential retry, over Gmail SMTP (nodemailer).
import nodemailer from 'nodemailer';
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
    maxConnections: 2,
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
    this.q = {
      insert: db.prepare(`INSERT INTO mail_outbox (to_addr, subject, html, text, template, reply_to, status, attempts, next_attempt_at, created_at)
                          VALUES (?,?,?,?,?,?, 'queued', 0, ?, ?)`),
      due: db.prepare(`SELECT * FROM mail_outbox WHERE status = 'queued' AND next_attempt_at <= ? ORDER BY id LIMIT 20`),
      sent: db.prepare(`UPDATE mail_outbox SET status = 'sent', attempts = attempts + 1, sent_at = ?, last_error = NULL WHERE id = ?`),
      retry: db.prepare(`UPDATE mail_outbox SET attempts = attempts + 1, next_attempt_at = ?, last_error = ? WHERE id = ?`),
      failed: db.prepare(`UPDATE mail_outbox SET status = 'failed', attempts = attempts + 1, last_error = ? WHERE id = ?`),
      prune: db.prepare(`DELETE FROM mail_outbox WHERE status = 'sent' AND sent_at < ?`),
    };
  }

  get configured() {
    return Boolean(this._transport) || Boolean(this.config.smtp.configured);
  }

  get from() {
    const name = String(this.config.smtp.fromName || 'BackComTrader').replace(/["\r\n]/g, '');
    return `"${name}" <${this.config.smtp.user || 'no-reply@localhost'}>`;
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
   * the recipient is undeliverable by design (the reserved .invalid TLD, e.g. the local admin account): never mailed.
   */
  enqueue({ to, subject, html, text, template = null, replyTo = null }) {
    if (isUndeliverable(to)) return null;
    if (!this.configured) throw new MailNotConfiguredError();
    const t = this.now();
    const r = this.q.insert.run(String(to), String(subject), html, text, template, replyTo, t, t);
    this.kick();
    return Number(r.lastInsertRowid);
  }

  /** Render a template and queue it. */
  send(template, { to, locale = 'vi', data = {}, replyTo = null }) {
    const msg = render(template, { locale, origin: this.config.appOrigin, data });
    return this.enqueue({ to, ...msg, template, replyTo });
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
    for (;;) {
      const rows = this.q.due.all(this.now());
      if (!rows.length) break;
      for (const row of rows) {
        try {
          await this.transport().sendMail({
            from: this.from, to: row.to_addr, subject: row.subject, html: row.html, text: row.text,
            ...(row.reply_to ? { replyTo: row.reply_to } : {}),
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
        }
      }
    }
    this.q.prune.run(this.now() - 30 * 24 * 3600 * 1000);
    return stats;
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
