// User notifications: an in-app row (the bell, GET /api/user/notifications), an optional e-mail through the outbox,
// a Telegram message to a linked user (server/lib/telegram-bot.mjs, per-category opt-out) and Telegram alerts to the
// admin chats. All channels are best-effort; the in-app row is the record.
import { OWNER_EMAIL } from './roles.mjs';
import { tplLang } from './langs.mjs';

const DEVICE_EVENTS = new Set([
  'transaction_approved', 'transaction_rejected', 'transaction_completed', 'withdraw_pending',
  'forex_approved', 'forex_rejected', 'forex_detected', 'exchange_approved', 'exchange_rejected', 'wallet_verified',
  'ticket_reply', 'bot_ea_approved', 'bot_ea_rejected', 'ecosystem_reminder', 'ecosystem_paused', 'ecosystem_resumed',
]);

const TITLES = {
  transaction_approved: { vi: 'Giao dịch đã được duyệt', en: 'Transaction approved' },
  transaction_rejected: { vi: 'Giao dịch bị từ chối', en: 'Transaction rejected' },
  withdraw_pending: { vi: 'Đã nhận yêu cầu rút tiền', en: 'Withdrawal request received' },
  transaction_completed: { vi: 'Rút tiền hoàn tất', en: 'Withdrawal completed' },
  cashback: { vi: 'Đã cộng hoàn phí', en: 'Rebate credited' },
  deposit: { vi: 'Ví được cộng tiền', en: 'Wallet credited' },
  deduct: { vi: 'Ví bị trừ tiền', en: 'Wallet debited' },
  exchange_approved: { vi: 'Kết nối sàn đã được duyệt', en: 'Exchange link approved' },
  exchange_rejected: { vi: 'Kết nối sàn bị từ chối', en: 'Exchange link rejected' },
  forex_approved: { vi: 'Tài khoản CFD đã được duyệt', en: 'CFD account approved' },
  forex_detected: { vi: 'Đã nhận diện tài khoản sàn', en: 'Broker account detected' }, // Exness API, XM / Vantage postback (the message names the broker)
  forex_rejected: { vi: 'Tài khoản CFD bị từ chối', en: 'CFD account rejected' },
  ticket_reply: { vi: 'Hỗ trợ đã trả lời', en: 'Support replied' },
  wallet_verified: { vi: 'Ví đã được xác minh', en: 'Wallet verified' },
  wallet_rejected: { vi: 'Ví chưa được xác minh', en: 'Wallet not verified' },
  reward: { vi: 'Cập nhật đổi thưởng', en: 'Reward update' },
  referral_reward: { vi: 'Thưởng giới thiệu', en: 'Referral reward' },
  announcement: { vi: 'Thông báo', en: 'Announcement' },
  bot_ea_approved: { vi: 'Bot EA đã mở khoá', en: 'Bot EA unlocked' },
  bot_ea_rejected: { vi: 'Yêu cầu Bot EA chưa được duyệt', en: 'Bot EA request not approved' },
  ecosystem_reminder: { vi: 'Nhắc nhở: chưa có giao dịch mới', en: 'Reminder: no recent trades' },
  ecosystem_paused: { vi: 'Quyền lợi đang tạm khoá', en: 'Perks paused' },
  ecosystem_resumed: { vi: 'Đã mở lại quyền lợi', en: 'Perks reopened' },
};

export class Notifier {
  constructor({ db, mailer, telegram = null, now = Date.now, log = console }) {
    this.db = db;
    this.mailer = mailer;
    this.telegram = telegram;
    this.now = now;
    this.log = log;
    this.q = {
      ins: db.prepare('INSERT INTO notifications (user_id, type, title, message, link, exchange_id, created_at) VALUES (?,?,?,?,?,?,?)'),
    };
  }

  title(type, locale) {
    const t = TITLES[type];
    return t ? t[tplLang(locale)] : type;
  }

  /** In-app notification. */
  inApp(user, type, message, { link = null, exchangeId = null, title = null } = {}) {
    const { lastInsertRowid } = this.q.ins.run(user.id, type, title || this.title(type, user.locale), String(message).slice(0, 1000), link, exchangeId, this.now());
    if (DEVICE_EVENTS.has(type)) {
      try {
        this.pwaPush?.personal(user.id, 'account', 'account:' + lastInsertRowid, lang => ({
          title: lang === 'en' ? 'BackComTrader account update' : 'Cập nhật tài khoản BackComTrader',
          body: lang === 'en' ? 'Open the app to read your new notification.' : 'Mở ứng dụng để đọc thông báo mới.',
          url: lang === 'en' ? '/app/notifications' : '/vi/app/notifications',
        }));
      } catch (e) { this.log.warn?.('[pwa-push] account queue:', e.message); }
    }
  }

  /** In-app + e-mail (only when the user keeps e-mail notifications on, or `force` for security/money mails). */
  user(user, type, message, { link, exchangeId, mail, force = false } = {}) {
    this.inApp(user, type, message, { link, exchangeId });
    try { this.bot?.notifyUser(user, type, message, { link }); } catch (e) { this.log.warn?.('[telegram]', e.message); }
    if (mail && (force || user.email_notifications)) {
      const template = type === 'forex_approved' && mail.template === 'uid-link-status' && mail.data?.status === 'approved'
        ? 'broker-account-approved'
        : mail.template;
      this.mailer.trySend(template, { to: user.email, locale: user.locale, data: { name: user.name, ...mail.data } });
    }
  }

  /**
   * E-mail to the owner (OWNER_EMAIL) + ADMIN_EMAILS, deduplicated: business events the owner asked to receive by mail
   * (new sign-ups, …). Generic template; fire and forget, never throws.
   */
  ownerMail(subject, body, { ctaUrl = null, ctaLabel = null, replyTo = null } = {}) {
    try {
      if (!this.mailer?.configured) return;
      const to = [...new Set([OWNER_EMAIL, ...(this.adminEmails || [])].map((e) => String(e || '').trim().toLowerCase()).filter(Boolean))];
      for (const addr of to) {
        this.mailer.trySend('generic', { to: addr, locale: 'vi', replyTo, data: { subject, title: subject, body, ctaUrl, ctaLabel } });
      }
    } catch (e) { this.log.warn?.('[owner-mail]', e.message); }
  }

  /** Telegram alert to the admin chats (TELEGRAM_BOT_TOKEN + TELEGRAM_ADMIN_CHAT_ID, comma-separated). Fire and forget. */
  admin(text) {
    if (this.bot) return this.bot.adminAlert(text);
    if (!this.telegram?.adminConfigured) return;
    this.telegram.send(text).catch((e) => this.log.warn?.('[telegram]', e.message));
  }
}
