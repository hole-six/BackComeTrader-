// E-mail preferences + one-click unsubscribe (RFC 8058).
//
// Categories a customer can switch off (Settings -> Email, GET/PUT /api/user/email-preferences):
//   onboarding      getting-started series (verified, no broker account linked yet)
//   activity        account & rebate care: pending approval, no rebate yet, first rebate, withdrawal reminder, referrals, Bot EA
//   monthly_report  the 1st-of-month rebate summary
//   promotions      broadcasts / campaigns / re-engagement with current promotions
// users.email_notifications = 0 (the master switch) turns all of them off. Transactional mail (verification, security,
// money movements, status decisions) ignores both and is never sent from here.
// Every non-transactional mail carries a signed unsubscribe link (footer) + List-Unsubscribe / List-Unsubscribe-Post
// headers pointing at POST /api/mail/unsubscribe?t=<token> (server/routes/email.mjs).
import { hmac, safeEqual } from '../lib/crypto.mjs';
import { isReservedEmail } from '../lib/roles.mjs';
import { appBase } from '../lib/langs.mjs';

export const CATEGORIES = Object.freeze(['onboarding', 'activity', 'monthly_report', 'promotions']);

const parse = (s) => { try { const v = JSON.parse(s || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };

/** {master, categories:{key: bool}} for a users row. */
export function prefsOf(u) {
  const c = parse(u && u.email_categories);
  return { master: Boolean(u && u.email_notifications), categories: Object.fromEntries(CATEGORIES.map((k) => [k, c[k] !== false])) };
}

/**
 * May this user get a mail of this category? 'transactional' only needs a real, active account; every other category
 * needs a verified address, the master switch on and the category on.
 */
export function allowed(u, category) {
  if (!u || u.status !== 'active' || isReservedEmail(u.email)) return false;
  if (category === 'transactional') return true;
  if (!u.email_verified_at || !u.email_notifications) return false;
  return parse(u.email_categories)[category] !== false;
}

// token = base64url("<userId>.<category>.<ref>") + "." + hmac   (ref: "c<campaignId>" | "a<automationKey>" | "")
export function unsubToken(key, userId, category, ref = '') {
  const payload = Buffer.from(`${userId}.${category}.${ref}`).toString('base64url');
  return `${payload}.${hmac(key, 'unsub:' + payload).slice(0, 32)}`;
}

/** {userId, category, campaignId, automation} or null. category 'all' = every non-transactional category. */
export function readUnsubToken(key, token) {
  const s = String(token || '');
  const i = s.indexOf('.');
  if (i < 1 || s.length > 300) return null;
  const payload = s.slice(0, i);
  if (!safeEqual(hmac(key, 'unsub:' + payload).slice(0, 32), s.slice(i + 1))) return null;
  const [uid, category, ref = ''] = Buffer.from(payload, 'base64url').toString('utf8').split('.');
  const userId = Number(uid);
  if (!Number.isInteger(userId) || userId <= 0 || !(CATEGORIES.includes(category) || category === 'all')) return null;
  return {
    userId, category,
    campaignId: /^c\d+$/.test(ref) ? Number(ref.slice(1)) : null,
    automation: /^a[a-z0-9_]+$/.test(ref) ? ref.slice(1) : null,
  };
}

/** Footer links + headers for one non-transactional mail. */
export function bulkMeta(app, user, category, { campaignId = null, automation = null } = {}) {
  const origin = app.config.appOrigin;
  const ref = campaignId ? `c${campaignId}` : automation ? `a${automation}` : '';
  const url = `${origin}/api/mail/unsubscribe?t=${unsubToken(app.keys.unsub, user.id, category, ref)}`;
  return {
    unsubscribeUrl: url,
    prefsUrl: `${origin}${appBase(user.locale)}/settings/emails`,
    headers: { 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  };
}

/** Turn one category (or all) off for a user; logs the event. Returns the new prefs. */
export function unsubscribe(app, userId, category, { campaignId = null, automation = null, source = 'link' } = {}) {
  const u = app.users.byId(userId);
  if (!u) return null;
  const cats = parse(u.email_categories);
  for (const k of category === 'all' ? CATEGORIES : [category]) cats[k] = false;
  const t = app.now();
  app.db.prepare('UPDATE users SET email_categories = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(cats), t, u.id);
  app.db.prepare('INSERT INTO email_unsubscribes (user_id, category, campaign_id, automation, source, created_at) VALUES (?,?,?,?,?,?)')
    .run(u.id, category, campaignId, automation, source, t);
  // queued non-transactional mail of that category stops here too (the outbox beforeSend check also catches it)
  const cancel = category === 'all'
    ? app.db.prepare(`UPDATE mail_outbox SET status = 'skipped', last_error = 'unsubscribed' WHERE user_id = ? AND status = 'queued' AND priority > 0 AND IFNULL(category, '') <> 'transactional'`)
    : app.db.prepare(`UPDATE mail_outbox SET status = 'skipped', last_error = 'unsubscribed' WHERE user_id = ? AND status = 'queued' AND priority > 0 AND category = ?`);
  if (category === 'all') cancel.run(u.id); else cancel.run(u.id, category);
  return prefsOf(app.users.byId(u.id));
}

export function ensurePrefsSchema(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS email_unsubscribes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    category TEXT NOT NULL,
    campaign_id INTEGER,
    automation TEXT,
    source TEXT NOT NULL DEFAULT 'link',
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS email_unsubscribes_campaign ON email_unsubscribes(campaign_id);
  CREATE INDEX IF NOT EXISTS email_unsubscribes_automation ON email_unsubscribes(automation);`);
}
