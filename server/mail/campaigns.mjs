// Broadcast campaigns ("Email marketing", owner request 2026-12-04): compose once, pick a segment, send now or at a
// scheduled time. Recipients are queued as priority-2 rows in the outbox, which the pacer (server/mail/pacing.mjs)
// drains slowly over the sending hours (and over several days for big segments). Only verified, active customers who
// keep "promotions" e-mail on are ever mailed; every mail has a one-click unsubscribe link + List-Unsubscribe headers.
//
// Segments: {type, broker?, days?, emails?} + locale filter ('' = every language, or a registry code from src/config/langs.mjs)
//   all          every verified customer
//   not_backcom  verified, no broker account linked (any status): not earning rebates yet
//   active       a rebate credited in the last 30 days
//   broker       an approved account on exness | xm | vantage
//   inactive     no sign-in for N days (N >= 7)
//   emails       a pasted list of addresses (only those that are verified customers)
import { HttpError } from '../lib/http.mjs';
import { allowed, bulkMeta } from './prefs.mjs';
import { EMAIL_RE } from '../lib/users.mjs';
import { isLang } from '../lib/langs.mjs';

const DAY = 86_400_000;
export const SEGMENT_TYPES = Object.freeze(['all', 'not_backcom', 'active', 'broker', 'inactive', 'emails']);
export const BROKERS = Object.freeze(['exness', 'xm', 'vantage']);
export const CATEGORY = 'promotions';
const LIMITS = { name: 120, subject: 200, body: 20_000, cta_label: 60, url: 500, emails: 5000 };

export function ensureCampaignSchema(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS email_campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    image_url TEXT,
    cta_label TEXT,
    cta_url TEXT,
    segment TEXT NOT NULL DEFAULT '{"type":"all"}',
    locale TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft',
    scheduled_at INTEGER,
    started_at INTEGER,
    finished_at INTEGER,
    recipients INTEGER NOT NULL DEFAULT 0,
    opted_out INTEGER NOT NULL DEFAULT 0,
    announcement_id INTEGER,
    created_by INTEGER,
    updated_by INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS email_campaigns_due ON email_campaigns(status, scheduled_at);
  CREATE TABLE IF NOT EXISTS email_campaign_recipients (
    campaign_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    outbox_id INTEGER,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (campaign_id, user_id)
  );`);
}

/** Validate a segment object; throws 422. */
export function cleanSegment(s) {
  const seg = s && typeof s === 'object' ? s : { type: 'all' };
  const type = SEGMENT_TYPES.includes(seg.type) ? seg.type : null;
  if (!type) throw new HttpError(422, 'validation_failed', { errors: { segment: ['invalid'] } });
  const out = { type };
  if (type === 'broker') {
    if (!BROKERS.includes(seg.broker)) throw new HttpError(422, 'validation_failed', { errors: { 'segment.broker': ['invalid'] } });
    out.broker = seg.broker;
  }
  if (type === 'inactive') {
    const d = Number(seg.days);
    if (!Number.isInteger(d) || d < 7 || d > 3650) throw new HttpError(422, 'validation_failed', { errors: { 'segment.days': ['invalid'] } });
    out.days = d;
  }
  if (type === 'emails') {
    const list = (Array.isArray(seg.emails) ? seg.emails : String(seg.emails || '').split(/[\s,;]+/))
      .map((e) => String(e).trim().toLowerCase()).filter(Boolean);
    const uniq = [...new Set(list)].filter((e) => EMAIL_RE.test(e));
    if (!uniq.length) throw new HttpError(422, 'validation_failed', { errors: { 'segment.emails': ['required'] } });
    if (uniq.length > LIMITS.emails) throw new HttpError(422, 'validation_failed', { errors: { 'segment.emails': ['too_many'] } });
    out.emails = uniq;
  }
  return out;
}

/** SQL + args selecting the users of a segment (before the opt-out filter). */
export function segmentQuery(seg, locale, t) {
  const where = [`u.status = 'active'`, `u.email_verified_at IS NOT NULL`, `u.email NOT LIKE '%.invalid'`];
  const args = [];
  switch (seg.type) {
    case 'not_backcom':
      where.push('NOT EXISTS (SELECT 1 FROM user_forex_exchanges f WHERE f.user_id = u.id)', 'NOT EXISTS (SELECT 1 FROM user_exchanges x WHERE x.user_id = u.id)');
      break;
    case 'active':
      where.push(`EXISTS (SELECT 1 FROM transactions t WHERE t.user_id = u.id AND t.type = 'cashback' AND t.status IN ('approved','completed') AND t.created_at > ?)`);
      args.push(t - 30 * DAY);
      break;
    case 'broker':
      where.push(`(EXISTS (SELECT 1 FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id WHERE f.user_id = u.id AND f.status = 'approved' AND e.slug = ?)
        OR EXISTS (SELECT 1 FROM user_exchanges x JOIN exchanges e ON e.id = x.exchange_id WHERE x.user_id = u.id AND x.status = 'approved' AND e.slug = ?))`);
      args.push(seg.broker, seg.broker);
      break;
    case 'inactive':
      where.push('COALESCE(u.last_login_at, u.created_at) <= ?');
      args.push(t - seg.days * DAY);
      break;
    case 'emails':
      where.push(`LOWER(u.email) IN (${seg.emails.map(() => '?').join(',')})`);
      args.push(...seg.emails);
      break;
    default: break;
  }
  if (isLang(locale)) { where.push('u.locale = ?'); args.push(locale); }
  return { sql: `SELECT u.* FROM users u WHERE ${where.join(' AND ')} ORDER BY u.id`, args };
}

/** {users (eligible), opted_out, unmatched} */
export function resolveSegment(db, seg, locale, t) {
  const { sql, args } = segmentQuery(seg, locale, t);
  const rows = db.prepare(sql).all(...args);
  const users = rows.filter((u) => allowed(u, CATEGORY));
  const unmatched = seg.type === 'emails' ? seg.emails.length - rows.length : 0;
  return { users, opted_out: rows.length - users.length, unmatched: Math.max(0, unmatched) };
}

/** CTA / link checks shared with the announcements (https:// or a site path). */
export function safeLink(v) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s || s.length > LIMITS.url || /[\s<>"'`\\]/.test(s)) return false;
  if (s.startsWith('/')) return !s.startsWith('//');
  return /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{2,5})?(\/[^\s]*)?$/i.test(s);
}
const safeImage = (v) => typeof v === 'string' && (/^\/(api\/storage-file|assets)\/[\w\-./]+\.(jpe?g|png|webp|gif)$/i.test(v) && !v.includes('..') || /^https:\/\/[^\s<>"']+\.(jpe?g|png|webp|gif)(\?[^\s<>"']*)?$/i.test(v));

/** Validate the content fields of a campaign; throws 422. */
export function cleanContent(b, prev = null) {
  const has = (k) => Object.prototype.hasOwnProperty.call(b, k);
  const pick = (k, d) => (has(k) ? b[k] : prev ? prev[k] : d);
  const e = {};
  const subject = String(pick('subject', '') ?? '').trim();
  if (!subject) e.subject = ['required']; else if (subject.length > LIMITS.subject) e.subject = ['too_long'];
  const name = String(pick('name', '') ?? '').trim().slice(0, LIMITS.name);
  const body = String(pick('body', '') ?? '').replace(/\r\n?/g, '\n').trim();
  if (!body) e.body = ['required']; else if (body.length > LIMITS.body) e.body = ['too_long'];
  const links = [...body.matchAll(/!?\[[^\]\n]*\]\(([^)\s]*)\)/g)].map((m) => m[1]);
  if (links.some((u) => !safeLink(u) && !safeImage(u))) e.body = ['invalid_link'];
  const image = String(pick('image_url', '') ?? '').trim() || null;
  if (image && !safeImage(image)) e.image_url = ['invalid'];
  const ctaUrl = String(pick('cta_url', '') ?? '').trim() || null;
  const ctaLabel = String(pick('cta_label', '') ?? '').trim() || null;
  if (ctaUrl && !safeLink(ctaUrl)) e.cta_url = ['invalid'];
  if (ctaUrl && !ctaLabel) e.cta_label = ['required'];
  if (ctaLabel && ctaLabel.length > LIMITS.cta_label) e.cta_label = ['too_long'];
  const locale = String(pick('locale', '') ?? '');
  if (locale !== '' && !isLang(locale)) e.locale = ['invalid'];
  if (Object.keys(e).length) throw new HttpError(422, 'validation_failed', { errors: e });
  return { name, subject, body, image_url: image, cta_label: ctaUrl ? ctaLabel : null, cta_url: ctaUrl, locale };
}

export class Campaigns {
  constructor(app) {
    this.app = app;
    this.db = app.db;
    ensureCampaignSchema(this.db);
  }

  get(id) { return this.db.prepare('SELECT * FROM email_campaigns WHERE id = ?').get(id) || null; }

  /** Template data for a campaign row. */
  mailData(c, user = null) {
    return { name: user ? user.name : 'Bạn', subject: c.subject, body: c.body, image: c.image_url, ctaUrl: c.cta_url, ctaLabel: c.cta_label, _category: CATEGORY };
  }

  counts(id) {
    const r = Object.fromEntries(this.db.prepare(`SELECT CASE WHEN r.outbox_id IS NULL THEN 'skipped' ELSE COALESCE(o.status, 'sent') END AS s, COUNT(*) AS n FROM email_campaign_recipients r
      LEFT JOIN mail_outbox o ON o.id = r.outbox_id WHERE r.campaign_id = ? GROUP BY 1`).all(id).map((x) => [x.s, x.n]));
    const recipients = Object.values(r).reduce((a, b) => a + b, 0);
    return {
      recipients, queued: r.queued || 0, sent: r.sent || 0, failed: r.failed || 0, skipped: (r.skipped || 0) + (r.cancelled || 0),
      unsubscribed: this.db.prepare('SELECT COUNT(*) AS n FROM email_unsubscribes WHERE campaign_id = ?').get(id).n,
    };
  }

  /** Queue every recipient of a campaign (status -> sending). Returns the number queued. */
  start(id) {
    const c = this.get(id);
    if (!c || !['scheduled', 'draft'].includes(c.status)) return 0;
    const t = this.app.now();
    const seg = JSON.parse(c.segment || '{"type":"all"}');
    const { users, opted_out } = resolveSegment(this.db, seg, c.locale, t);
    this.db.prepare(`UPDATE email_campaigns SET status = 'sending', started_at = ?, opted_out = ?, updated_at = ? WHERE id = ?`).run(t, opted_out, t, id);
    const ins = this.db.prepare('INSERT OR IGNORE INTO email_campaign_recipients (campaign_id, user_id, outbox_id, created_at) VALUES (?,?,?,?)');
    let n = 0;
    for (const u of users) {
      let oid = null;
      try {
        oid = this.app.mailer.send('campaign', {
          to: u.email, locale: u.locale, data: this.mailData(c, u),
          priority: 2, userId: u.id, category: CATEGORY, campaignId: id, ...bulkMeta(this.app, u, CATEGORY, { campaignId: id }),
        });
      } catch (e) {
        if (e.code === 'mail_not_configured') throw e;
        this.app.log.warn?.('[campaign]', id, e.message);
      }
      ins.run(id, u.id, oid, t);
      if (oid) n++;
    }
    this.db.prepare('UPDATE email_campaigns SET recipients = ?, updated_at = ? WHERE id = ?').run(users.length, t, id);
    if (!n) this.db.prepare(`UPDATE email_campaigns SET status = 'done', finished_at = ? WHERE id = ?`).run(t, id);
    return n;
  }

  cancel(id) {
    const t = this.app.now();
    this.db.prepare(`UPDATE mail_outbox SET status = 'cancelled', last_error = 'campaign cancelled' WHERE campaign_id = ? AND status = 'queued'`).run(id);
    this.db.prepare(`UPDATE email_campaigns SET status = 'cancelled', finished_at = ?, updated_at = ? WHERE id = ? AND status IN ('draft','scheduled','sending')`).run(t, t, id);
  }

  /** Job tick: start due scheduled campaigns, close finished ones. */
  tick() {
    const t = this.app.now();
    const out = { started: [], finished: [] };
    if (!this.app.mailer.configured) return out;
    for (const c of this.db.prepare(`SELECT id FROM email_campaigns WHERE status = 'scheduled' AND scheduled_at <= ? ORDER BY scheduled_at`).all(t)) {
      out.started.push({ id: c.id, queued: this.start(c.id) });
    }
    for (const c of this.db.prepare(`SELECT id FROM email_campaigns WHERE status = 'sending'`).all()) {
      const left = this.db.prepare(`SELECT COUNT(*) AS n FROM mail_outbox WHERE campaign_id = ? AND status = 'queued'`).get(c.id).n;
      if (!left) { this.db.prepare(`UPDATE email_campaigns SET status = 'done', finished_at = ?, updated_at = ? WHERE id = ?`).run(t, t, c.id); out.finished.push(c.id); }
    }
    return out;
  }

  /** ETA of a campaign's queued rows: the position of its last queued row in the bulk queue. */
  eta(id) {
    const pacer = this.app.mailer.pacer;
    if (!pacer) return null;
    const last = this.db.prepare(`SELECT MAX(id) AS m FROM mail_outbox WHERE campaign_id = ? AND status = 'queued'`).get(id).m;
    if (!last) return null;
    const ahead = this.db.prepare(`SELECT COUNT(*) AS n FROM mail_outbox WHERE status = 'queued' AND priority > 0 AND (priority < 2 OR id <= ?)`).get(last).n;
    return pacer.eta(ahead);
  }
}
