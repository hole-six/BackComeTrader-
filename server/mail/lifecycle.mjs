// Lifecycle e-mail automations (owner request 2026-12-04): reminders, onboarding, account care, monthly report,
// re-engagement, referral and Bot EA mails. Run by the jobs scheduler ("email_lifecycle", every 15 min) and only
// inside the sending hours (08:00-21:00 ICT). Every automation is OFF until the owner turns it on in
// Admin -> Email Tự Động (setting "email.automations": {key: {enabled, subject_vi, subject_en, intro_vi, intro_en}}).
//
// Idempotent per user: user_emails (user_id, key UNIQUE) records what was sent; a key carries the period when the mail
// may repeat (withdraw_reminder:<day>, monthly:<YYYY-MM>, inactive_30:<last login>, pending_check:<link>). Mail goes to
// the outbox as priority 1 (server/mail/pacing.mjs paces it); the outbox re-checks the stop condition and the
// customer's preferences right before sending (stillValid), so e.g. the onboarding series stops the moment a broker
// account is linked even if a step is already queued.
//
// Triggers (t = now):
//   verify_reminder_1   unverified password sign-up, created 24 h - 72 h ago (new verify link + code)
//   verify_reminder_2   unverified, created 72 h - 10 d ago
//   onboarding_1/3/7/14 verified, no broker account linked (any status), verified 1-3 d / 3-7 d / 7-14 d / 14-30 d ago
//   pending_check       a broker link still pending 48 h - 30 d after it was submitted (one mail per link)
//   no_rebate_tips      approved link 14-60 d ago and still no rebate credited
//   first_rebate        first rebate credited within the last 7 days
//   withdraw_reminder   balance >= the lowest withdrawal minimum, no withdrawal and no reminder in 30 d
//   monthly_summary     1st-3rd of the month from 09:00 ICT, users with rebates or referral rewards last month
//   inactive_30 / _60   no sign-in for 30-60 d / 60-120 d (once per inactivity spell)
//   referral_signup     a verified sign-up with your referral code in the last 14 d
//   referral_first_rebate  someone you referred got their first rebate in the last 14 d
//   bot_ea_unlocked     first approved Exness/XM/Vantage account in the last 14 d (Bot EA partner rule), no IB approval mail
// Existing event mails stay as they are: link approved/rejected (uid-link-status), rebate credited, withdrawal status,
// Bot EA IB approved/rejected, login alerts, password mails.
import { allowed, bulkMeta, prefsOf } from './prefs.mjs';
import { COPY } from './templates.mjs';
import { vnDay, vnHour, VN_OFFSET } from './pacing.mjs';
import { effectiveNetworks } from '../lib/settings.mjs';
import { tplLang, appBase } from '../lib/langs.mjs';

const HOUR = 3_600_000;
const DAY = 86_400_000;
const SETTING = 'email.automations';
const PARTNER_BROKERS = ['exness', 'xm', 'vantage'];

const A = (key, group, category, template, vi, en, tvi, ten) => ({ key, group, category, template, name: { vi, en }, trigger: { vi: tvi, en: ten } });
export const AUTOMATIONS = [
  A('verify_reminder_1', 'verify', 'transactional', 'verify-reminder', 'Nhắc xác minh email (lần 1)', 'Verify reminder #1', 'Đăng ký bằng mật khẩu, chưa xác minh sau 24 giờ', 'Password sign-up, still unverified after 24 h'),
  A('verify_reminder_2', 'verify', 'transactional', 'verify-reminder', 'Nhắc xác minh email (lần 2)', 'Verify reminder #2', 'Vẫn chưa xác minh sau 72 giờ (gửi lần cuối)', 'Still unverified after 72 h (last reminder)'),
  A('onboarding_1', 'onboarding', 'onboarding', 'onboarding-1', 'Hướng dẫn #1: Hoàn phí là gì', 'Onboarding #1: what rebates are', 'Đã xác minh 1 ngày, chưa liên kết tài khoản sàn', 'Verified 1 day ago, no broker account linked'),
  A('onboarding_3', 'onboarding', 'onboarding', 'onboarding-2', 'Hướng dẫn #2: Mở tài khoản qua link đối tác', 'Onboarding #2: open an account via the partner link', 'Ngày thứ 3, vẫn chưa liên kết', 'Day 3, still not linked'),
  A('onboarding_7', 'onboarding', 'onboarding', 'onboarding-3', 'Hướng dẫn #3: Liên kết tài khoản đang có', 'Onboarding #3: link an existing account', 'Ngày thứ 7, vẫn chưa liên kết', 'Day 7, still not linked'),
  A('onboarding_14', 'onboarding', 'onboarding', 'onboarding-4', 'Hướng dẫn #4: Câu hỏi thường gặp + liên hệ', 'Onboarding #4: FAQ + contact', 'Ngày thứ 14, vẫn chưa liên kết', 'Day 14, still not linked'),
  A('pending_check', 'care', 'activity', 'pending-check', 'Tài khoản sàn đang chờ duyệt', 'Broker account awaiting approval', 'Liên kết chờ duyệt quá 48 giờ (mỗi liên kết 1 lần)', 'A link pending for more than 48 h (once per link)'),
  A('no_rebate_tips', 'care', 'activity', 'no-rebate-tips', 'Chưa có hoàn phí sau 14 ngày', 'No rebate 14 days after approval', 'Đã duyệt 14 ngày mà chưa có hoàn phí nào', 'Approved 14 days ago, no rebate credited yet'),
  A('first_rebate', 'care', 'activity', 'first-rebate', 'Chúc mừng hoàn phí đầu tiên', 'First rebate congratulations', 'Khoản hoàn phí đầu tiên được cộng (trong 7 ngày)', 'First rebate credited (within 7 days)'),
  A('withdraw_reminder', 'care', 'activity', 'withdraw-reminder', 'Nhắc rút tiền', 'Withdrawal reminder', 'Số dư ≥ mức rút tối thiểu, 30 ngày chưa rút', 'Balance ≥ withdrawal minimum, no withdrawal in 30 days'),
  A('referral_signup', 'care', 'activity', 'referral-signup', 'Có người đăng ký bằng mã giới thiệu', 'New referral sign-up', 'Một người xác minh tài khoản với mã giới thiệu của khách', 'Someone verified an account with the customer\'s code'),
  A('referral_first_rebate', 'care', 'activity', 'referral-first-rebate', 'Người được giới thiệu có hoàn phí đầu tiên', 'Referral\'s first rebate', 'Người được giới thiệu nhận hoàn phí đầu tiên', 'A referred customer got their first rebate'),
  A('bot_ea_unlocked', 'care', 'activity', 'bot-ea-unlocked', 'Mở khoá Bot EA (đối tác)', 'Bot EA unlocked (partner)', 'Tài khoản Exness/XM/Vantage đầu tiên được duyệt', 'First Exness/XM/Vantage account approved'),
  A('monthly_summary', 'monthly', 'monthly_report', 'monthly-summary', 'Báo cáo hoàn phí hằng tháng', 'Monthly rebate report', 'Ngày 1 hằng tháng, 09:00, khách có hoàn phí tháng trước', '1st of the month 09:00, customers with rebates last month'),
  A('inactive_30', 'promo', 'promotions', 'inactive', 'Lâu không đăng nhập (30 ngày)', 'Inactive 30 days', '30 ngày không đăng nhập: kèm ưu đãi đang chạy', 'No sign-in for 30 days: current promotions'),
  A('inactive_60', 'promo', 'promotions', 'inactive', 'Lâu không đăng nhập (60 ngày)', 'Inactive 60 days', '60 ngày không đăng nhập: kèm ưu đãi đang chạy', 'No sign-in for 60 days: current promotions'),
];
export const AUTOMATION_KEYS = AUTOMATIONS.map((a) => a.key);
const BY_KEY = Object.fromEntries(AUTOMATIONS.map((a) => [a.key, a]));

const BASE = `u.status = 'active' AND u.email NOT LIKE '%.invalid'`;
const VERIFIED = `${BASE} AND u.email_verified_at IS NOT NULL`;
const NO_LINKS = `NOT EXISTS (SELECT 1 FROM user_forex_exchanges f WHERE f.user_id = u.id) AND NOT EXISTS (SELECT 1 FROM user_exchanges x WHERE x.user_id = u.id)`;
const CASHBACK = `t.type = 'cashback' AND t.status IN ('approved','completed')`;

export class Lifecycle {
  constructor(app) {
    this.app = app;
    this.db = app.db;
    this.db.exec(`CREATE TABLE IF NOT EXISTS user_emails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      key TEXT NOT NULL,
      automation TEXT NOT NULL,
      outbox_id INTEGER,
      sent_at INTEGER NOT NULL,
      UNIQUE (user_id, key)
    );
    CREATE INDEX IF NOT EXISTS user_emails_auto ON user_emails(automation, sent_at);`);
    const P = (s) => this.db.prepare(s);
    this.q = {
      has: P('SELECT 1 FROM user_emails WHERE user_id = ? AND key = ?'),
      log: P('INSERT OR IGNORE INTO user_emails (user_id, key, automation, outbox_id, sent_at) VALUES (?,?,?,?,?)'),
      setOutbox: P('UPDATE user_emails SET outbox_id = ? WHERE user_id = ? AND key = ?'),
      queuedBulk: P(`SELECT 1 FROM mail_outbox WHERE user_id = ? AND status = 'queued' AND priority > 0 LIMIT 1`),
      lastLike: P('SELECT MAX(sent_at) AS t FROM user_emails WHERE user_id = ? AND automation = ?'),
      links: P(`SELECT (SELECT COUNT(*) FROM user_forex_exchanges WHERE user_id = ?) + (SELECT COUNT(*) FROM user_exchanges WHERE user_id = ?) AS n`),
      balance: P(`SELECT a.balance_cents FROM wallets w JOIN ledger_accounts a ON a.id = w.account_id WHERE w.user_id = ?`),
    };
  }

  // ------------------------------------------------------------------------------------------------ config
  /** Effective config of one automation: {enabled, subject:{vi,en}, intro:{vi,en}} (defaults from COPY, OFF by default). */
  config(key) {
    const all = this.app.settings.get(SETTING) || {};
    const c = all[key] || {};
    const copy = COPY[key] || { vi: {}, en: {} };
    const pick = (field, L) => (typeof c[`${field}_${L}`] === 'string' && c[`${field}_${L}`].trim() ? c[`${field}_${L}`].trim() : null);
    return {
      enabled: c.enabled === true,
      custom: { subject: { vi: pick('subject', 'vi'), en: pick('subject', 'en') }, intro: { vi: pick('intro', 'vi'), en: pick('intro', 'en') } },
      subject: { vi: pick('subject', 'vi') || copy.vi.subject, en: pick('subject', 'en') || copy.en.subject },
      intro: { vi: pick('intro', 'vi') || copy.vi.intro, en: pick('intro', 'en') || copy.en.intro },
      defaults: { subject: { vi: copy.vi.subject, en: copy.en.subject }, intro: { vi: copy.vi.intro, en: copy.en.intro } },
    };
  }

  setConfig(key, patch, byId = null) {
    if (!BY_KEY[key]) throw new Error('unknown automation');
    const all = { ...(this.app.settings.get(SETTING) || {}) };
    const c = { ...(all[key] || {}) };
    if (typeof patch.enabled === 'boolean') c.enabled = patch.enabled;
    for (const f of ['subject_vi', 'subject_en', 'intro_vi', 'intro_en']) {
      if (!(f in patch)) continue;
      const v = String(patch[f] ?? '').trim();
      if (v) c[f] = v.slice(0, f.startsWith('subject') ? 200 : 2000); else delete c[f];
    }
    all[key] = c;
    this.app.settings.set(SETTING, all, byId);
    return this.config(key);
  }

  enabled(key) { return this.config(key).enabled; }

  /** Template data overrides (owner text) for a user's locale. */
  textFor(key, locale) {
    const c = this.config(key).custom;
    const L = tplLang(locale);
    return { ...(c.subject[L] ? { subject: c.subject[L] } : {}), ...(c.intro[L] ? { intro: c.intro[L] } : {}) };
  }

  // ------------------------------------------------------------------------------------------------ run
  /**
   * One pass over the enabled automations. Skips outside the sending hours. `max` caps how many mails one pass queues
   * (default: what the pacer can still send today, at most 100), so turning an automation on never floods the outbox.
   */
  run({ only = null, max = null, ignoreHours = false } = {}) {
    const t = this.app.now();
    const pacer = this.app.mailer.pacer;
    const out = { queued: 0, by: {} };
    if (!this.app.mailer.configured) return { ...out, skipped: 'mail_not_configured' };
    if (!ignoreHours && pacer && !pacer.inHours(t)) return { ...out, skipped: 'quiet_hours' };
    let budget = max ?? Math.min(100, pacer ? pacer.bulkLeftToday(t) + 10 : 100);
    for (const a of AUTOMATIONS) {
      if (budget <= 0) break;
      if (only ? !only.includes(a.key) : !this.enabled(a.key)) continue;
      let n = 0;
      for (const c of this.candidates(a.key, t)) {
        if (budget <= 0) break;
        if (this.deliver(a, c, t)) { n++; budget--; }
      }
      if (n) out.by[a.key] = n;
      out.queued += n;
    }
    return out;
  }

  /** Queue one mail; false when skipped (already sent, opted out, per-user cap, or another bulk mail waiting). */
  deliver(a, { user, key, data = {} }, t = this.app.now()) {
    if (this.q.has.get(user.id, key)) return false;
    if (a.category === 'transactional' ? user.email_verified_at || !allowed(user, 'transactional') : !allowed(user, a.category)) return false;
    // never stack: one waiting bulk mail per user, and respect the per-user frequency cap at queue time too
    if (this.q.queuedBulk.get(user.id)) return false;
    if (this.app.mailer.pacer?.userNextAllowed(user.id, t)) return false;
    const extra = typeof data === 'function' ? data() : data;
    if (extra === null) return false;
    const meta = a.category === 'transactional' ? {} : bulkMeta(this.app, user, a.category, { automation: a.key });
    const r = this.q.log.run(user.id, key, a.key, null, t);
    if (!r.changes) return false;
    let id = null;
    try {
      id = this.app.mailer.send(a.template, {
        to: user.email, locale: user.locale,
        data: { name: user.name, ...extra, ...this.textFor(a.key, user.locale), _category: a.category },
        priority: 1, userId: user.id, category: a.category, automation: a.key, ...meta,
      });
    } catch (e) {
      this.db.prepare('DELETE FROM user_emails WHERE user_id = ? AND key = ?').run(user.id, key); // retry next pass
      this.app.log.warn?.('[lifecycle]', a.key, e.message);
      return false;
    }
    if (id) this.q.setOutbox.run(id, user.id, key);
    return Boolean(id);
  }

  /** Re-check right before the outbox sends a lifecycle row (server/mail/sender.mjs beforeSend). */
  stillValid(automation, user) {
    const a = BY_KEY[automation];
    if (!a || !user) return true;
    if (a.group === 'verify') return !user.email_verified_at;
    if (!allowed(user, a.category)) return false;
    if (a.group === 'onboarding') return this.q.links.get(user.id, user.id).n === 0;
    if (automation === 'withdraw_reminder') return (this.q.balance.get(user.id)?.balance_cents || 0) >= this.minWithdrawCents();
    return true;
  }

  minWithdrawCents() {
    const nets = Object.values(effectiveNetworks(this.app.settings, this.app.venues) || {}).filter((n) => n && n.status === 'active' && Number(n.min_amount) > 0);
    const min = nets.length ? Math.min(...nets.map((n) => Number(n.min_amount))) : 10;
    return Math.round(min * 100);
  }

  // ------------------------------------------------------------------------------------------------ triggers
  /** [{user, key, data}] for an automation at time t. data may be a function (computed only when the mail is queued). */
  candidates(key, t) {
    const P = (s) => this.db.prepare(s);
    const users = (sql, ...args) => P(sql).all(...args);
    const exName = (slug) => (P('SELECT name FROM exchanges WHERE slug = ?').get(slug)?.name || slug);
    switch (key) {
      case 'verify_reminder_1':
      case 'verify_reminder_2': {
        const [from, to] = key === 'verify_reminder_1' ? [24 * HOUR, 72 * HOUR] : [72 * HOUR, 10 * DAY];
        return users(`SELECT u.* FROM users u WHERE ${BASE} AND u.email_verified_at IS NULL AND u.password_hash IS NOT NULL
          AND u.created_at <= ? AND u.created_at > ? ORDER BY u.id LIMIT 500`, t - from, t - to)
          .map((user) => ({ user, key, data: () => this.verifyData(user, key === 'verify_reminder_2' ? 2 : 1) }));
      }
      case 'onboarding_1': case 'onboarding_3': case 'onboarding_7': case 'onboarding_14': {
        const W = { onboarding_1: [1, 3], onboarding_3: [3, 7], onboarding_7: [7, 14], onboarding_14: [14, 30] }[key];
        return users(`SELECT u.* FROM users u WHERE ${VERIFIED} AND ${NO_LINKS} AND u.email_verified_at <= ? AND u.email_verified_at > ? ORDER BY u.id LIMIT 500`,
          t - W[0] * DAY, t - W[1] * DAY).map((user) => ({ user, key }));
      }
      case 'pending_check': {
        const rows = P(`SELECT 'fx' AS kind, f.id, f.user_id, f.uid, e.name AS broker FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id
            WHERE f.status = 'pending' AND f.created_at <= ? AND f.created_at > ?
          UNION ALL SELECT 'ue', x.id, x.user_id, x.uid, e.name FROM user_exchanges x JOIN exchanges e ON e.id = x.exchange_id
            WHERE x.status = 'pending' AND x.created_at <= ? AND x.created_at > ? LIMIT 500`).all(t - 48 * HOUR, t - 30 * DAY, t - 48 * HOUR, t - 30 * DAY);
        return rows.map((r) => ({ user: this.app.users.byId(r.user_id), key: `pending_check:${r.kind}${r.id}`, data: { broker: r.broker, uid: r.uid } }))
          .filter((c) => c.user && c.user.email_verified_at);
      }
      case 'no_rebate_tips': {
        const rows = P(`SELECT f.user_id, f.uid, e.name AS broker FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id
          WHERE f.status = 'approved' AND f.decided_at <= ? AND f.decided_at > ?
            AND NOT EXISTS (SELECT 1 FROM transactions t WHERE t.user_id = f.user_id AND ${CASHBACK}) ORDER BY f.id LIMIT 500`).all(t - 14 * DAY, t - 60 * DAY);
        return rows.map((r) => ({ user: this.app.users.byId(r.user_id), key, data: { broker: r.broker, uid: r.uid } })).filter((c) => c.user);
      }
      case 'first_rebate': {
        const rows = P(`SELECT t.user_id, t.amount_cents, t.exchange_id, t.created_at FROM transactions t WHERE ${CASHBACK}
          AND t.id = (SELECT MIN(t2.id) FROM transactions t2 WHERE t2.user_id = t.user_id AND t2.type = 'cashback' AND t2.status IN ('approved','completed'))
          AND t.created_at > ? ORDER BY t.id LIMIT 500`).all(t - 7 * DAY);
        return rows.map((r) => ({
          user: this.app.users.byId(r.user_id), key,
          data: () => ({ amount: r.amount_cents / 100, currency: 'USDT', broker: r.exchange_id ? P('SELECT name FROM exchanges WHERE id = ?').get(r.exchange_id)?.name : null,
            balance: (this.q.balance.get(r.user_id)?.balance_cents || 0) / 100, min: this.minWithdrawCents() / 100 }),
        })).filter((c) => c.user);
      }
      case 'withdraw_reminder': {
        const min = this.minWithdrawCents();
        const rows = users(`SELECT u.*, a.balance_cents AS _bal FROM users u JOIN wallets w ON w.user_id = u.id JOIN ledger_accounts a ON a.id = w.account_id
          WHERE ${VERIFIED} AND a.balance_cents >= ?
            AND NOT EXISTS (SELECT 1 FROM transactions t WHERE t.user_id = u.id AND t.type = 'withdraw' AND t.created_at > ?)
            AND NOT EXISTS (SELECT 1 FROM user_emails e WHERE e.user_id = u.id AND e.automation = 'withdraw_reminder' AND e.sent_at > ?)
          ORDER BY u.id LIMIT 500`, min, t - 30 * DAY, t - 30 * DAY);
        return rows.map((user) => ({
          user, key: `withdraw_reminder:${vnDay(t)}`,
          data: () => {
            const last = P(`SELECT MAX(created_at) AS m FROM transactions WHERE user_id = ? AND type = 'withdraw'`).get(user.id)?.m;
            return { balance: user._bal / 100, currency: 'USDT', min: min / 100, last: last ? new Date(last + VN_OFFSET).toISOString().slice(0, 10).split('-').reverse().join('/') : null };
          },
        }));
      }
      case 'monthly_summary': {
        const d = new Date(t + VN_OFFSET);
        if (d.getUTCDate() > 3 || (d.getUTCDate() === 1 && vnHour(t) < 9)) return [];
        const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1) - VN_OFFSET;
        const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - VN_OFFSET;
        const ym = new Date(start + VN_OFFSET).toISOString().slice(0, 7);
        const month = `${ym.slice(5)}/${ym.slice(0, 4)}`;
        const rows = users(`SELECT u.* FROM users u WHERE ${VERIFIED} AND (
            EXISTS (SELECT 1 FROM transactions t WHERE t.user_id = u.id AND ${CASHBACK} AND t.created_at >= ? AND t.created_at < ?)
            OR EXISTS (SELECT 1 FROM transactions t WHERE t.user_id = u.id AND t.type = 'referral_reward' AND t.status IN ('approved','completed') AND t.created_at >= ? AND t.created_at < ?))
          ORDER BY u.id LIMIT 2000`, start, end, start, end);
        return rows.map((user) => ({
          user, key: `monthly:${ym}`,
          data: () => {
            const by = P(`SELECT COALESCE(e.name, 'BackComTrader') AS name, SUM(t.amount_cents) AS c FROM transactions t LEFT JOIN exchanges e ON e.id = t.exchange_id
              WHERE t.user_id = ? AND ${CASHBACK} AND t.created_at >= ? AND t.created_at < ? GROUP BY 1 ORDER BY 2 DESC`).all(user.id, start, end);
            const refAmt = P(`SELECT COALESCE(SUM(amount_cents), 0) AS c FROM transactions t WHERE user_id = ? AND type = 'referral_reward' AND status IN ('approved','completed') AND created_at >= ? AND created_at < ?`).get(user.id, start, end).c;
            const refCount = P('SELECT COUNT(*) AS n FROM users WHERE referred_by = ?').get(user.id).n;
            return {
              month, currency: 'USDT', brokers: by.map((b) => ({ name: b.name, amount: b.c / 100 })),
              total: by.reduce((s, b) => s + b.c, 0) / 100, balance: (this.q.balance.get(user.id)?.balance_cents || 0) / 100,
              referrals: refCount || refAmt ? { count: refCount, amount: refAmt / 100 } : null,
            };
          },
        }));
      }
      case 'inactive_30': case 'inactive_60': {
        const [from, to] = key === 'inactive_30' ? [30, 60] : [60, 120];
        const rows = users(`SELECT u.*, COALESCE(u.last_login_at, u.created_at) AS _seen FROM users u WHERE ${VERIFIED}
          AND COALESCE(u.last_login_at, u.created_at) <= ? AND COALESCE(u.last_login_at, u.created_at) > ? ORDER BY u.id LIMIT 500`, t - from * DAY, t - to * DAY);
        return rows.map((user) => ({ user, key: `${key}:${user._seen}`, data: () => ({ days: Math.floor((t - user._seen) / DAY), promos: this.promos(user.locale, t) }) }));
      }
      case 'referral_signup': {
        const rows = P(`SELECT r.id, r.name, r.email, r.referred_by FROM users r WHERE r.referred_by IS NOT NULL AND r.email_verified_at IS NOT NULL
          AND r.created_at > ? ORDER BY r.id LIMIT 500`).all(t - 14 * DAY);
        return rows.map((r) => ({
          user: this.app.users.byId(r.referred_by), key: `ref_signup:${r.id}`,
          data: () => ({ friend: friendName(r), count: P('SELECT COUNT(*) AS n FROM users WHERE referred_by = ?').get(r.referred_by).n }),
        })).filter((c) => c.user);
      }
      case 'referral_first_rebate': {
        const rows = P(`SELECT r.id, r.name, r.email, r.referred_by FROM users r WHERE r.referred_by IS NOT NULL AND EXISTS (
            SELECT 1 FROM transactions t WHERE t.user_id = r.id AND t.type = 'cashback' AND t.status IN ('approved','completed') AND t.created_at > ?
              AND t.id = (SELECT MIN(t2.id) FROM transactions t2 WHERE t2.user_id = r.id AND t2.type = 'cashback' AND t2.status IN ('approved','completed')))
          ORDER BY r.id LIMIT 500`).all(t - 14 * DAY);
        return rows.map((r) => ({ user: this.app.users.byId(r.referred_by), key: `ref_first:${r.id}`, data: { friend: friendName(r) } })).filter((c) => c.user);
      }
      case 'bot_ea_unlocked': {
        const ib = this.db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'bot_ea_ib_requests'`).get();
        const rows = P(`SELECT f.user_id, MIN(f.decided_at) AS first, e.slug, f.uid FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id
          WHERE f.status = 'approved' AND e.slug IN (${PARTNER_BROKERS.map(() => '?').join(',')})
          ${ib ? `AND NOT EXISTS (SELECT 1 FROM bot_ea_ib_requests b WHERE b.user_id = f.user_id AND b.status = 'approved')` : ''}
          GROUP BY f.user_id HAVING MIN(f.decided_at) > ? LIMIT 500`).all(...PARTNER_BROKERS, t - 14 * DAY);
        return rows.map((r) => ({ user: this.app.users.byId(r.user_id), key, data: { broker: exName(r.slug), uid: r.uid } })).filter((c) => c.user);
      }
      default: return [];
    }
  }

  verifyData(user, step) {
    const ttl = 48 * HOUR;
    const token = this.app.users.issueToken(user.id, 'verify', ttl);
    const code = this.app.codes ? this.app.codes.issue(user.id, 'email_verify', { bound: { email: user.email }, ttlMs: ttl, sentTo: user.email }) : null;
    return { step, url: `${this.app.config.appOrigin}/api/auth/verify?token=${encodeURIComponent(token)}`, code, hours: 48 };
  }

  /** Current promotions for the re-engagement mail: running announcements for signed-in users (max 3). */
  promos(locale, t) {
    const has = this.db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'announcements'`).get();
    if (!has) return [];
    const origin = this.app.config.appOrigin;
    return this.db.prepare(`SELECT title, cta_url FROM announcements WHERE active = 1 AND starts_at <= ? AND ends_at > ? AND audience IN ('all','users')
      ORDER BY priority DESC, starts_at DESC LIMIT 3`).all(t, t)
      .map((a) => ({ title: a.title, url: a.cta_url ? (a.cta_url.startsWith('/') ? origin + a.cta_url : a.cta_url) : `${origin}${appBase(locale)}/dashboard` }));
  }

  // ------------------------------------------------------------------------------------------------ admin
  counts(key, t = this.app.now()) {
    const P = (s) => this.db.prepare(s);
    const c = (since) => P('SELECT COUNT(*) AS n FROM user_emails WHERE automation = ? AND outbox_id IS NOT NULL AND sent_at > ?').get(key, since).n;
    const ob = Object.fromEntries(P('SELECT status, COUNT(*) AS n FROM mail_outbox WHERE automation = ? GROUP BY status').all(key).map((r) => [r.status, r.n]));
    return {
      sent_total: ob.sent || 0, queued: ob.queued || 0, failed: ob.failed || 0, skipped: ob.skipped || 0,
      triggered_7d: c(t - 7 * DAY), triggered_30d: c(t - 30 * DAY), triggered_total: c(0),
      sent_7d: P(`SELECT COUNT(*) AS n FROM mail_outbox WHERE automation = ? AND status = 'sent' AND sent_at > ?`).get(key, t - 7 * DAY).n,
      sent_30d: P(`SELECT COUNT(*) AS n FROM mail_outbox WHERE automation = ? AND status = 'sent' AND sent_at > ?`).get(key, t - 30 * DAY).n,
      unsubscribed: P('SELECT COUNT(*) AS n FROM email_unsubscribes WHERE automation = ?').get(key).n,
    };
  }

  list() {
    const all = this.app.settings.get(SETTING) || {};
    return AUTOMATIONS.map((a) => {
      const cfg = this.config(a.key);
      const counts = this.counts(a.key);
      // the outbox prunes sent rows after 30 days: the all-time count comes from the idempotency log
      counts.sent_total = Math.max(counts.sent_total, counts.triggered_total - counts.queued - counts.failed - counts.skipped);
      return { key: a.key, group: a.group, category: a.category, template: a.template, name: a.name, trigger: a.trigger, enabled: cfg.enabled,
        subject: cfg.subject, intro: cfg.intro, custom: cfg.custom, defaults: cfg.defaults, counts, configured: Boolean(all[a.key]) };
    });
  }

  /** Sample data for the admin preview / test send. */
  sample(key, locale) {
    const o = this.app.config.appOrigin;
    const S = {
      verify_reminder_1: { step: 1, url: `${o}/api/auth/verify?token=preview`, code: '123456', hours: 48 },
      verify_reminder_2: { step: 2, url: `${o}/api/auth/verify?token=preview`, code: '123456', hours: 48 },
      pending_check: { broker: 'Exness', uid: '12345678' },
      no_rebate_tips: { broker: 'Exness', uid: '12345678' },
      first_rebate: { amount: 12.4, currency: 'USDT', broker: 'Exness', balance: 12.4, min: this.minWithdrawCents() / 100 },
      withdraw_reminder: { balance: 48.2, currency: 'USDT', min: this.minWithdrawCents() / 100, last: null },
      monthly_summary: { month: '11/2026', currency: 'USDT', brokers: [{ name: 'Exness', amount: 31.5 }, { name: 'XM', amount: 8.25 }], total: 39.75, balance: 52.1, referrals: { count: 3, amount: 4.2 } },
      inactive_30: { days: 32, promos: this.promos(locale, this.app.now()) },
      inactive_60: { days: 64, promos: this.promos(locale, this.app.now()) },
      referral_signup: { friend: 'Minh T.', count: 3 },
      referral_first_rebate: { friend: 'Minh T.' },
      bot_ea_unlocked: { broker: 'Exness', uid: '12345678' },
    };
    return { ...(S[key] || {}), ...this.textFor(key, locale) };
  }
}

/** "Minh T." / "mi***@gmail.com": enough for the referrer to recognise a friend, without the full address. */
export function friendName(r) {
  const n = String(r.name || '').trim();
  if (n) { const p = n.split(/\s+/); return p.length > 1 ? `${p[p.length - 1]} ${p[0][0]}.` : p[0]; }
  return String(r.email || '').replace(/^(.{2})[^@]*(@.*)$/, '$1***$2');
}

export { prefsOf };
