// BackComTrader Telegram bot: account linking, read-only commands, user notifications and admin alerts.
// Same UX shape as the old site's bot (docs/research/rea/telegram-bot/LEDGER.md):
//   /app Settings > Telegram -> POST /api/auth/create-telegram-link-token -> t.me/<bot>?start=<token> (10 minutes, once)
//   -> the bot's /start <token> links this chat to the user -> Settings shows "Đã kết nối" + "Hủy liên kết".
// Commands (VI, or EN by the user's locale / /lang): /start /help /balance /rebates /accounts /withdraw /ref /support
// /lang /unlink, plus /id (shows the chat id; used to find TELEGRAM_ADMIN_CHAT_ID). No money moves from Telegram.
// Updates arrive by webhook (POST /api/telegram/webhook/<secret path>, server/routes/telegram.mjs) or, in development,
// by long polling (TELEGRAM_MODE=polling).
// Community group welcome (owner 2026-12-11): it switches itself on when the bot is made an admin of a community group
// (or on the first join there) and greets only in the topic "Hỏi Đáp - Buôn Chuyện" (thread id learnt from any message
// posted there); new members are greeted in a few seconds' batch, one card for several joins, and the admin chats are
// alerted. A group admin can move it with /chaomung in a topic, /tatchaomung turns it off.
// The bot must be an admin of the group to see joins (chat_member updates).
import { randomBytes } from 'node:crypto';
import { sha256 } from './crypto.mjs';
import { HttpError } from './http.mjs';
import { fmt, num } from './money.mjs';
import { json } from './api.mjs';
import { tx } from './db.mjs';
import { TelegramError } from './telegram.mjs';
import { TelegramSupportReply, SUPPORT_REPLY_COMMANDS } from './telegram-support-reply.mjs';
import { isLang, tplLang } from './langs.mjs';

export const LINK_TTL_MS = 10 * 60 * 1000;
const DAY = 86_400_000;
const TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/;
/** Updates the webhook asks for; index.mjs re-registers the webhook when this list changes. */
export const UPDATES = ['message', 'callback_query', 'my_chat_member', 'chat_member', 'business_connection', 'business_message'];
/** The only topic greetings go to (owner 2026-12-11), found by its name in the group's messages. */
export const WELCOME_TOPIC = 'Hỏi Đáp - Buôn Chuyện';
const fold = (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const WELCOME_IMAGE_V = 1; // bump after re-rendering devtools/tg-welcome
const IN = (m) => m && (m.status === 'member' || m.status === 'administrator' || m.status === 'creator' || (m.status === 'restricted' && m.is_member));
// Telegram's reserved internal users (core.telegram.org/api/peers), including the service user 777000.
const TELEGRAM_INTERNAL_USERS = new Set([777000, 1271266957, 1087968824, 136817688, 5434988373]);

// The owner's contacts (docs/DECISIONS.md "Socials").
export const SUPPORT = { zalo: '0826.016.666', zaloUrl: 'https://zalo.me/0826016666', email: 'backcomtrader.vn@gmail.com', telegram: 'https://t.me/SP_BackComTrader' };

/** Signal alerts are opt-in. The existing categories keep their default. */
export const CATEGORIES = ['rebate', 'withdraw', 'account', 'ticket', 'reward', 'announcement', 'signal'];
/** Notifier type -> category (server/lib/notify.mjs TITLES). */
export const TYPE_CATEGORY = {
  cashback: 'rebate', deposit: 'rebate', deduct: 'rebate', referral_reward: 'rebate',
  withdraw_pending: 'withdraw', transaction_approved: 'withdraw', transaction_rejected: 'withdraw', transaction_completed: 'withdraw',
  exchange_approved: 'account', exchange_rejected: 'account', forex_approved: 'account', forex_rejected: 'account', forex_detected: 'account',
  wallet_verified: 'account', wallet_rejected: 'account', bot_ea_approved: 'account', bot_ea_rejected: 'account',
  ecosystem_reminder: 'account', ecosystem_paused: 'account', ecosystem_resumed: 'account',
  ticket_reply: 'ticket',
  reward: 'reward',
  announcement: 'announcement',
};

/** setMyCommands lists (VI for language_code "vi", EN as the default and for "en"). /id stays unlisted. */
export const COMMANDS = {
  vi: [
    ['start', 'Bắt đầu và liên kết tài khoản'], ['rebates', 'Hoàn phí 7 và 30 ngày'],
    ['accounts', 'Tài khoản sàn đã liên kết'], ['ref', 'Link giới thiệu và thống kê'],
    ['support', 'Liên hệ hỗ trợ'], ['lang', 'Đổi ngôn ngữ'], ['unlink', 'Hủy liên kết Telegram'], ['help', 'Hướng dẫn'],
  ],
  en: [
    ['start', 'Start and link your account'], ['rebates', 'Rebates, last 7 and 30 days'],
    ['accounts', 'Linked broker accounts'], ['ref', 'Referral link and stats'],
    ['support', 'Contact support'], ['lang', 'Change language'], ['unlink', 'Unlink Telegram'], ['help', 'Help'],
  ],
};

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const maskEmail = (e) => String(e || '').replace(/^(.{2})[^@]*(@.*)$/, (_, a, b) => a + '***' + b);
const dmy = (ms) => { const d = new Date(Number(ms) + 7 * 3600_000); return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`; };

const STATUS = {
  vi: { pending: 'Đang chờ duyệt', approved: 'Đã duyệt', completed: 'Hoàn tất', rejected: 'Bị từ chối', inactive: 'Ngừng hoạt động' },
  en: { pending: 'Pending review', approved: 'Approved', completed: 'Completed', rejected: 'Rejected', inactive: 'Inactive' },
};

// Texts. {x} placeholders are replaced with already-escaped values.
const TEXT = {
  vi: {
    welcome: '👋 <b>Chào mừng bạn đến với BackComTrader Bot!</b>\n\nBot gửi thông báo hoàn phí và tài khoản sàn của bạn ngay trên Telegram.\n\n<b>Cách liên kết:</b>\n1. Đăng nhập backcomtrader.vn → App → Cài đặt → Telegram.\n2. Bấm "Liên kết Telegram", rồi bấm Start trong bot.',
    welcome_linked: '👋 Xin chào <b>{name}</b>! Tài khoản BackComTrader của bạn đã được liên kết. Chọn một mục bên dưới.',
    linked: '✅ <b>Liên kết thành công</b> với tài khoản {email}.\n\nTừ giờ bạn sẽ nhận thông báo hoàn phí và tài khoản sàn tại đây. Gõ /help để xem các lệnh.',
    link_bad: '⚠️ Mã liên kết không hợp lệ hoặc đã hết hạn (mỗi mã chỉ dùng một lần trong 10 phút).\n\nVào App → Cài đặt → Telegram và bấm "Liên kết Telegram" để lấy mã mới.',
    link_private: 'Vui lòng mở chat riêng với bot để liên kết tài khoản.',
    not_linked: '🔒 Bạn chưa liên kết tài khoản BackComTrader.\n\nVào App → Cài đặt → Telegram → "Liên kết Telegram", rồi bấm Start trong bot.',
    help: '<b>BackComTrader Bot</b>\n\n/rebates: hoàn phí 7 và 30 ngày theo sàn\n/accounts: tài khoản sàn đã liên kết\n/ref: link giới thiệu và thống kê\n/support: liên hệ hỗ trợ\n/lang: đổi ngôn ngữ\n/unlink: hủy liên kết Telegram\n\nBot chỉ để xem thông tin và nhận thông báo.',
    balance: '💰 <b>Số dư ví</b>\n\nCó thể rút: <b>{available} USDT</b>\nĐang rút: {withdrawing} USDT\nĐã rút: {withdrawn} USDT',
    rebates: '📈 <b>Hoàn phí</b> (USDT)\n\n{rows}\n\n<b>Tổng</b>: 7 ngày {t7} · 30 ngày {t30}',
    rebate_row: '<b>{broker}</b>: 7 ngày {d7} · 30 ngày {d30}',
    accounts: '🏦 <b>Tài khoản sàn</b>\n\n{rows}',
    accounts_none: '🏦 Bạn chưa kết nối tài khoản sàn nào. Kết nối tài khoản Exness, XM hoặc Vantage trong App để bắt đầu nhận hoàn phí.',
    withdraw: '💸 <b>Lệnh rút gần nhất</b>\n\n{rows}\n\n<i>Rút tiền chỉ thực hiện trong App (xác nhận bằng mã OTP qua email). Bot không thực hiện giao dịch.</i>',
    withdraw_none: '💸 Bạn chưa có lệnh rút nào.\n\n<i>Rút tiền chỉ thực hiện trong App (xác nhận bằng mã OTP qua email).</i>',
    ref: '🎁 <b>Giới thiệu bạn bè</b>\n\nMã giới thiệu: <code>{code}</code>\nLink: {link}\n\nĐã giới thiệu: {count} người\nThưởng: tổng {total} · đã nhận {claimed} · chờ nhận {pending} USDT',
    support: '🆘 <b>Hỗ trợ BackComTrader</b>\n\nZalo: {zalo}\nEmail: {email}\nTelegram: {telegram}\n\nChúng tôi trả lời mỗi ngày.',
    lang_pick: '🌐 Chọn ngôn ngữ / Choose your language',
    lang_set: '✅ Đã chuyển sang Tiếng Việt.',
    unlink_ask: 'Bạn chắc chắn muốn hủy liên kết Telegram với tài khoản BackComTrader? Bạn sẽ không nhận thông báo qua Telegram nữa.',
    unlinked: '✅ Đã hủy liên kết. Bạn có thể liên kết lại bất cứ lúc nào trong App → Cài đặt → Telegram.',
    unlinked_web: 'Tài khoản BackComTrader đã hủy liên kết với Telegram này (từ trang Cài đặt).',
    unlink_kept: 'Đã giữ liên kết.',
    rate: '⏳ Bạn thao tác hơi nhanh, vui lòng thử lại sau ít giây.',
    unknown: 'Mình chưa hiểu lệnh này. Gõ /help để xem danh sách lệnh.',
    error: 'Có lỗi xảy ra, vui lòng thử lại sau.',
    chat_id: 'Chat ID: <code>{id}</code>',
    group_only: 'Lệnh này chỉ dùng trong chat riêng với bot.',
    open_link: 'Mở Cài đặt Telegram', open_app: 'Mở App', details: 'Xem chi tiết', connect: 'Kết nối tài khoản', open_withdraw: 'Mở trang rút tiền',
    b_balance: '💰 Số dư', b_rebates: '📈 Hoàn phí', b_accounts: '🏦 Tài khoản', b_withdraw: '💸 Rút tiền', b_ref: '🎁 Giới thiệu',
    b_support: '🆘 Hỗ trợ', b_lang: '🌐 Ngôn ngữ', b_unlink_yes: 'Hủy liên kết', b_unlink_no: 'Giữ lại',
    test_alert: '✅ Tin thử từ BackComTrader: cảnh báo admin qua Telegram đã hoạt động.',
  },
  en: {
    welcome: '👋 <b>Welcome to the BackComTrader Bot!</b>\n\nThe bot sends your rebate and broker-account updates right here on Telegram.\n\n<b>How to link:</b>\n1. Sign in at backcomtrader.vn → App → Settings → Telegram.\n2. Tap "Link Telegram", then tap Start in the bot.',
    welcome_linked: '👋 Hi <b>{name}</b>! Your BackComTrader account is linked. Pick an option below.',
    linked: '✅ <b>Linked</b> to the account {email}.\n\nYou will now get rebate and broker-account updates here. Type /help for the commands.',
    link_bad: '⚠️ This link code is invalid or expired (each code works once, within 10 minutes).\n\nGo to App → Settings → Telegram and tap "Link Telegram" for a new one.',
    link_private: 'Please open a private chat with the bot to link your account.',
    not_linked: '🔒 Your BackComTrader account is not linked yet.\n\nGo to App → Settings → Telegram → "Link Telegram", then tap Start in the bot.',
    help: '<b>BackComTrader Bot</b>\n\n/rebates: rebates for the last 7 and 30 days by broker\n/accounts: linked broker accounts\n/ref: referral link and stats\n/support: contact support\n/lang: change language\n/unlink: unlink Telegram\n\nThe bot is read-only and sends notifications.',
    balance: '💰 <b>Wallet balance</b>\n\nAvailable: <b>{available} USDT</b>\nWithdrawing: {withdrawing} USDT\nWithdrawn: {withdrawn} USDT',
    rebates: '📈 <b>Rebates</b> (USDT)\n\n{rows}\n\n<b>Total</b>: 7 days {t7} · 30 days {t30}',
    rebate_row: '<b>{broker}</b>: 7 days {d7} · 30 days {d30}',
    accounts: '🏦 <b>Broker accounts</b>\n\n{rows}',
    accounts_none: '🏦 You have not connected a broker account yet. Connect your Exness, XM or Vantage account in the App to start earning rebates.',
    withdraw: '💸 <b>Latest withdrawals</b>\n\n{rows}\n\n<i>Withdrawals are made only in the App (confirmed with an e-mail OTP). The bot never moves money.</i>',
    withdraw_none: '💸 You have no withdrawal requests yet.\n\n<i>Withdrawals are made only in the App (confirmed with an e-mail OTP).</i>',
    ref: '🎁 <b>Refer friends</b>\n\nReferral code: <code>{code}</code>\nLink: {link}\n\nReferred: {count}\nRewards: total {total} · claimed {claimed} · pending {pending} USDT',
    support: '🆘 <b>BackComTrader support</b>\n\nZalo: {zalo}\nE-mail: {email}\nTelegram: {telegram}\n\nWe answer every day.',
    lang_pick: '🌐 Chọn ngôn ngữ / Choose your language',
    lang_set: '✅ Switched to English.',
    unlink_ask: 'Unlink Telegram from your BackComTrader account? You will stop getting notifications here.',
    unlinked: '✅ Unlinked. You can link again any time in App → Settings → Telegram.',
    unlinked_web: 'Your BackComTrader account was unlinked from this Telegram (from the Settings page).',
    unlink_kept: 'Still linked.',
    rate: '⏳ You are going a bit fast, please try again in a few seconds.',
    unknown: 'I did not get that. Type /help for the list of commands.',
    error: 'Something went wrong, please try again later.',
    chat_id: 'Chat ID: <code>{id}</code>',
    group_only: 'This command works only in a private chat with the bot.',
    open_link: 'Open Telegram settings', open_app: 'Open the App', details: 'View details', connect: 'Connect an account', open_withdraw: 'Open withdrawals',
    b_balance: '💰 Balance', b_rebates: '📈 Rebates', b_accounts: '🏦 Accounts', b_withdraw: '💸 Withdraw', b_ref: '🎁 Referral',
    b_support: '🆘 Support', b_lang: '🌐 Language', b_unlink_yes: 'Unlink', b_unlink_no: 'Keep',
    test_alert: '✅ Test from BackComTrader: admin alerts over Telegram work.',
  },
};

export function text(lang, key, vars = {}) {
  const s = (TEXT[tplLang(lang)][key] ?? TEXT.vi[key] ?? key); // languages without bot texts use English
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

// balance and withdraw are hidden (owner 2026-12-17): the handlers below stay, but the commands are not listed or accepted
const MENU_KEYS = ['rebates', 'accounts', 'ref', 'support'];
const COMMAND_SET = new Set(['start', 'help', 'menu', 'rebates', 'accounts', 'ref', 'support', 'lang', 'unlink', 'id']);
const PRIVATE_ONLY = new Set(['rebates', 'accounts', 'ref', 'unlink']);

export class TelegramBot {
  constructor(app) {
    this.app = app;
    this.tg = app.telegram;
    this.db = app.db;
    this.origin = app.config.appOrigin;
    this.log = app.log || console;
    this.polling = null;
    this.seen = new Set(); // recent update_ids (duplicate deliveries)
    this.joined = new Map(); // chat:user -> when greeted (a join seen twice: service message and chat_member update)
    this.pendingJoins = [];
    this.joinTimer = null;
    this.joinBatchMs = 8000;
    const P = (s) => this.db.prepare(s);
    this.q = {
      chat: P('SELECT * FROM telegram_chats WHERE chat_id = ?'),
      chatOfUser: P('SELECT * FROM telegram_chats WHERE user_id = ?'),
      upsertChat: P(`INSERT INTO telegram_chats (chat_id, type, title, username, first_name, tg_user_id, last_seen_at, created_at) VALUES (?,?,?,?,?,?,?,?)
        ON CONFLICT(chat_id) DO UPDATE SET type = excluded.type, title = excluded.title, username = excluded.username, first_name = excluded.first_name,
        tg_user_id = COALESCE(excluded.tg_user_id, tg_user_id), last_seen_at = excluded.last_seen_at, blocked_at = NULL`),
      tokenIns: P('INSERT INTO telegram_link_tokens (token_hash, user_id, created_at, expires_at) VALUES (?,?,?,?)'),
      tokenDelOpen: P('DELETE FROM telegram_link_tokens WHERE user_id = ? AND used_at IS NULL'),
      token: P('SELECT * FROM telegram_link_tokens WHERE token_hash = ?'),
      tokenUse: P('UPDATE telegram_link_tokens SET used_at = ?, chat_id = ? WHERE token_hash = ? AND used_at IS NULL'),
      tokenSweep: P('DELETE FROM telegram_link_tokens WHERE expires_at < ?'),
      meta: P('SELECT value FROM telegram_meta WHERE key = ?'),
      metaSet: P('INSERT INTO telegram_meta (key, value, updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'),
      user: P('SELECT * FROM users WHERE id = ?'),
    };
    this.supportReply = new TelegramSupportReply(this);
  }

  get now() { return this.app.now(); }
  get configured() { return this.tg.configured; }
  get linkable() { return Boolean(this.tg.configured && this.tg.username); }

  meta(key) { return this.q.meta.get(key)?.value ?? null; }
  setMeta(key, value) { this.q.metaSet.run(key, value == null ? null : String(value), this.now); }

  appUrl(lang, path = '') { return `${this.origin}${lang === 'en' ? '/app' : '/vi/app'}${path}`; }
  /** '/app/x' links stored on notifications -> the user's language. */
  localLink(link, lang) {
    if (!link) return null;
    if (/^https?:\/\//i.test(link)) return link;
    const p = String(link).replace(/^\/(?:[a-z]{2}\/)?app(?=\/|$)/, '');
    return this.appUrl(lang, p.startsWith('/') ? p : '/' + p);
  }
  botUrl(token = '') { return `https://t.me/${this.tg.username}${token ? `?start=${encodeURIComponent(token)}` : ''}`; }

  // ============================================================================================ linking (web side)
  /** One-time token for t.me/<bot>?start=<token>. Older unused tokens of the user are dropped. */
  createLinkToken(user) {
    if (!this.linkable) throw new HttpError(503, 'telegram_not_configured');
    const token = randomBytes(24).toString('base64url'); // 32 chars, within Telegram's 64-char start parameter
    const t = this.now;
    this.q.tokenSweep.run(t - DAY);
    this.q.tokenDelOpen.run(user.id);
    this.q.tokenIns.run(sha256(token), user.id, t, t + LINK_TTL_MS);
    return { token, bot_url: this.botUrl(token), bot_username: this.tg.username, expires_in: LINK_TTL_MS / 1000, expires_at: new Date(t + LINK_TTL_MS).toISOString() };
  }

  /** -> {userId} | {error: invalid|used|expired}. Marks the token used. */
  consumeLinkToken(raw, chatId) {
    if (!TOKEN_RE.test(String(raw || ''))) return { error: 'invalid' };
    const h = sha256(raw);
    const row = this.q.token.get(h);
    if (!row) return { error: 'invalid' };
    if (row.used_at) return { error: 'used' };
    if (row.expires_at <= this.now) return { error: 'expired' };
    if (!this.q.tokenUse.run(this.now, String(chatId), h).changes) return { error: 'used' };
    return { userId: row.user_id };
  }

  /** Links a private chat to a user. One Telegram account <-> one BackComTrader user: an older pairing is replaced. */
  link(user, chat, from) {
    const chatId = String(chat.id);
    const tgId = String(from?.id ?? chat.id);
    const t = this.now;
    tx(this.db, () => {
      this.db.prepare('UPDATE telegram_chats SET user_id = NULL, linked_at = NULL WHERE user_id = ? OR chat_id = ?').run(user.id, chatId);
      this.db.prepare('UPDATE users SET telegram_id = NULL, telegram_username = NULL, telegram_linked_at = NULL, updated_at = ? WHERE telegram_id = ? AND id <> ?').run(t, tgId, user.id);
      this.db.prepare('UPDATE telegram_chats SET user_id = ?, linked_at = ?, blocked_at = NULL WHERE chat_id = ?').run(user.id, t, chatId);
      this.db.prepare('UPDATE users SET telegram_id = ?, telegram_username = ?, telegram_linked_at = ?, updated_at = ? WHERE id = ?')
        .run(tgId, from?.username || null, t, t, user.id);
    });
  }

  /** Unlinks the user; `notify` sends a short message to the chat that was linked. */
  unlink(userId, { notify = false } = {}) {
    const chat = this.q.chatOfUser.get(userId);
    const u = this.q.user.get(userId);
    this.db.prepare('UPDATE telegram_chats SET user_id = NULL, linked_at = NULL WHERE user_id = ?').run(userId);
    const changed = this.db.prepare('UPDATE users SET telegram_id = NULL, telegram_username = NULL, telegram_linked_at = NULL, updated_at = ? WHERE id = ?').run(this.now, userId).changes;
    if (notify && chat && !chat.blocked_at && this.configured) {
      this.safeSend(chat.chat_id, text(this.chatLang(chat, u), 'unlinked_web'));
    }
    return changed > 0;
  }

  prefs(user) {
    const p = json(user.telegram_prefs, {}) || {};
    return Object.fromEntries(CATEGORIES.map((k) => [k, k === 'signal' ? p[k] === true : p[k] !== false]));
  }

  setPrefs(user, input) {
    const p = this.prefs(user);
    if (Array.isArray(input)) { for (const c of input) if (c && CATEGORIES.includes(c.key)) p[c.key] = Boolean(c.enabled); }
    else if (input && typeof input === 'object') { for (const k of CATEGORIES) if (k in input) p[k] = Boolean(input[k]); }
    this.db.prepare('UPDATE users SET telegram_prefs = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(p), this.now, user.id);
    return p;
  }

  /** GET /api/user/telegram */
  status(user) {
    const chat = user.telegram_id ? this.q.chatOfUser.get(user.id) : null;
    const prefs = this.prefs(user);
    return {
      configured: this.linkable,
      bot_username: this.tg.username || null,
      bot_url: this.tg.username ? this.botUrl() : null,
      linked: Boolean(user.telegram_id),
      telegram_id: user.telegram_id || null,
      telegram_username: user.telegram_username || null,
      linked_at: user.telegram_linked_at ? new Date(user.telegram_linked_at).toISOString() : null,
      blocked: Boolean(chat?.blocked_at),
      categories: CATEGORIES.map((key) => ({ key, enabled: prefs[key] })),
    };
  }

  // ============================================================================================ language
  /** The chat's language as a registry code (/lang choice, else the site account's locale, else vi). */
  rawLang(chat, user) {
    if (isLang(chat?.lang)) return chat.lang;
    if (isLang(user?.locale)) return user.locale;
    return 'vi';
  }
  /** Language of the bot TEXT: 'vi' or 'en' (every other registry language reads English). */
  chatLang(chat, user, from) {
    // Vietnamese by default (most users run Telegram in English); EN only via /lang or an EN site account.
    void from;
    return tplLang(this.rawLang(chat, user));
  }

  // ============================================================================================ sending
  /** Send and swallow errors; a 403 (bot blocked) marks the chat so notifications stop. */
  async safeSend(chatId, html, extra = {}) {
    try {
      return await this.tg.sendMessage(chatId, html, extra);
    } catch (e) {
      if (e instanceof TelegramError && e.gone) {
        this.db.prepare('UPDATE telegram_chats SET blocked_at = ? WHERE chat_id = ?').run(this.now, String(chatId));
      } else {
        this.log.warn?.('[telegram] send failed:', e.message);
      }
      return null;
    }
  }

  /**
   * Mirror of an in-app notification for a linked user, when the category is on. Fire and forget; returns true when a
   * message was queued.
   */
  notifyUser(user, type, message, { title = null, link = null } = {}) {
    if (!this.configured || !user?.telegram_id) return false;
    const cat = TYPE_CATEGORY[type];
    if (!cat || !this.prefs(user)[cat]) return false;
    const chat = this.q.chatOfUser.get(user.id);
    if (!chat || chat.blocked_at) return false;
    const lang = this.chatLang(chat, user);
    const head = title || this.app.notifier?.title(type, lang) || type;
    const url = this.localLink(link, lang);
    const kb = url ? { reply_markup: { inline_keyboard: [[{ text: text(lang, 'details'), url }]] } } : {};
    this.safeSend(chat.chat_id, `🔔 <b>${esc(head)}</b>\n${esc(String(message).slice(0, 1500))}`, kb);
    return true;
  }

  /** Admin alert to every TELEGRAM_ADMIN_CHAT_ID. Fire and forget. */
  adminAlert(message) {
    if (!this.tg.adminConfigured) return false;
    for (const id of this.tg.adminChatIds) this.safeSend(id, `🔔 <b>BackComTrader</b>\n${esc(String(message).slice(0, 3500))}`);
    return true;
  }

  sendChartSignal(chat, payload) {
    const lang = this.chatLang({ lang: chat.chat_lang }, chat);
    const { title, body, url } = payload[lang];
    const keyboard = { inline_keyboard: [[{ text: text(lang, 'details'), url: new URL(url, this.origin).href }]] };
    const topic = chat.thread_id ? { message_thread_id: chat.thread_id } : {};
    return this.safeSend(chat.chat_id, `🔔 <b>${esc(title)}</b>\n${esc(body)}`, { reply_markup: keyboard, ...topic });
  }

  ptktDestination() {
    const chatId = this.app.config.telegram?.ptktChatId;
    if (!chatId) return null;
    let saved;
    try { saved = JSON.parse(this.meta('ptkt_signals') || 'null'); } catch { return null; }
    if (!saved?.enabled || saved.chat_id !== chatId || !Number.isSafeInteger(saved.thread_id)
      || saved.thread_id <= 1 || !Number.isSafeInteger(saved.enabled_at)) return null;
    return saved;
  }

  ptktThread(msg) {
    const chatId = this.app.config.telegram?.ptktChatId;
    const thread = msg.message_thread_id;
    return msg.chat?.type === 'supergroup' && String(msg.chat.id) === chatId
      && msg.is_topic_message && Number.isSafeInteger(thread) && thread > 1 ? thread : null;
  }

  savePtktDestination(msg, thread, enabled) {
    this.setMeta('ptkt_signals', JSON.stringify({
      enabled, chat_id: String(msg.chat.id), thread_id: thread, enabled_at: this.now,
    }));
  }

  async ptktCommand(msg, enable) {
    const thread = this.ptktThread(msg);
    if (!thread || !(await this.isGroupAdmin(msg))) return;
    const chatId = String(msg.chat.id);
    const where = { message_thread_id: thread };
    const current = this.ptktDestination();
    if (!enable && current?.thread_id !== thread) return;
    if (!enable) this.savePtktDestination(msg, thread, false);
    const sent = await this.safeSend(chatId, enable
      ? '✅ Bot đã nhận chủ đề này để đăng tín hiệu LONG/SHORT mới từ BackComTrader Chart.'
      : '🔕 Đã tắt tín hiệu LONG/SHORT tự động trong chủ đề này.', where);
    if (enable && sent && current?.thread_id !== thread) this.savePtktDestination(msg, thread, true);
  }

  /** Linked users who keep announcements on (admin broadcast), optionally one language. */
  broadcastTargets(locale = null) {
    const rows = this.db.prepare(`SELECT u.*, c.chat_id AS tg_chat_id, c.lang AS tg_lang FROM users u JOIN telegram_chats c ON c.user_id = u.id
      WHERE u.status = 'active' AND u.telegram_id IS NOT NULL AND c.blocked_at IS NULL`).all();
    return rows.filter((u) => this.prefs(u).announcement && (!locale || this.rawLang({ lang: u.tg_lang }, u) === locale));
  }

  // ============================================================================================ updates
  menu(lang, user) {
    const b = (k) => ({ text: text(lang, 'b_' + k), callback_data: 'm:' + k });
    const rows = [];
    for (let i = 0; i < MENU_KEYS.length; i += 2) rows.push([b(MENU_KEYS[i]), b(MENU_KEYS[i + 1])]);
    rows.push([{ text: text(lang, 'b_lang'), callback_data: 'm:lang' }, { text: text(lang, 'open_app'), url: this.appUrl(lang, user ? '/dashboard' : '/settings/telegram') }]);
    return { inline_keyboard: rows };
  }

  linkButton(lang) {
    return { inline_keyboard: [[{ text: text(lang, 'open_link'), url: this.appUrl(lang, '/settings/telegram') }]] };
  }

  touch(chat, from) {
    if (!chat || chat.id === undefined) return null;
    this.q.upsertChat.run(String(chat.id), String(chat.type || 'private'), chat.title || null, chat.username || null, chat.first_name || null,
      chat.type === 'private' && from?.id !== undefined ? String(from.id) : null, this.now, this.now);
    return this.q.chat.get(String(chat.id));
  }

  /** The active user linked to this chat (and still pointing at it), or null. */
  userOf(chatRow) {
    if (!chatRow?.user_id) return null;
    const u = this.q.user.get(chatRow.user_id);
    return u && u.status === 'active' && u.telegram_id ? u : null;
  }

  /** Entry for both webhook and polling. Never throws. */
  async handleUpdate(update) {
    try {
      if (!update || typeof update !== 'object') return;
      const id = Number(update.update_id);
      if (Number.isFinite(id)) {
        if (this.seen.has(id)) return; // Telegram re-delivered an update we already handled
        this.seen.add(id);
        if (this.seen.size > 500) this.seen.delete(this.seen.values().next().value);
        if (id > Number(this.meta('last_update_id') || 0)) this.setMeta('last_update_id', id);
      }
      this.setMeta('last_update_at', this.now);
      if (update.message) await this.onMessage(update.message);
      else if (update.callback_query) await this.onCallback(update.callback_query);
      else if (update.my_chat_member) { this.touch(update.my_chat_member.chat, update.my_chat_member.from); this.onBotMember(update.my_chat_member); }
      else if (update.chat_member) this.onChatMember(update.chat_member);
      else if (update.business_connection) this.supportReply.connect(update.business_connection, id);
      else if (update.business_message) await this.supportReply.reply(update.business_message);
    } catch (e) {
      this.log.error?.('[telegram] update failed:', e.message);
    }
  }

  /** Per-chat limit: 20 actions a minute; one polite note per window, then silence. */
  limited(chatId, lang) {
    const r = this.app.limiter.hit(`tg:${chatId}`, 20, 60_000);
    if (r.allowed) return false;
    if (this.app.limiter.hit(`tg-note:${chatId}`, 1, 60_000).allowed) this.safeSend(chatId, text(lang, 'rate'));
    return true;
  }

  // ============================================================================================ group welcome
  welcomeConf() {
    let c = null;
    try { c = JSON.parse(this.meta('welcome') || 'null'); } catch { /* broken row */ }
    if (c && c.auto && !('topic' in c)) c.topic = WELCOME_TOPIC; // switched on before the topic rule (2026-12-11)
    return c;
  }

  /** The sender is an admin of this group (or posts as the group itself: an anonymous admin). */
  async isGroupAdmin(msg) {
    if (msg.sender_chat && String(msg.sender_chat.id) === String(msg.chat.id)) return true;
    if (!msg.from?.id) return false;
    try {
      const m = await this.tg.call('getChatMember', { chat_id: msg.chat.id, user_id: msg.from.id });
      return m?.status === 'creator' || m?.status === 'administrator';
    } catch { return false; }
  }

  /** /chaomung (here) and /tatchaomung (off), group admins only. */
  async welcomeCommand(msg, on) {
    const chatId = msg.chat.id;
    const thread = msg.is_topic_message && msg.message_thread_id ? msg.message_thread_id : undefined;
    const where = thread ? { message_thread_id: thread } : {};
    if (!(await this.isGroupAdmin(msg))) return this.safeSend(chatId, 'Chỉ quản trị viên nhóm mới dùng được lệnh này.', where);
    if (!on) {
      const c = this.welcomeConf();
      if (c && c.chat_id === String(chatId)) this.setMeta('welcome', JSON.stringify({ ...c, enabled: false }));
      return this.safeSend(chatId, '🔕 Đã tắt lời chào thành viên mới.', where);
    }
    this.setMeta('welcome', JSON.stringify({ enabled: true, chat_id: String(chatId), thread_id: thread || null, topic: null, title: msg.chat.title || null, set_at: this.now, count: this.welcomeConf()?.count || 0 }));
    return this.safeSend(chatId, '✅ Đã bật: bot sẽ chào thành viên mới <b>tại chủ đề này</b> và báo cho admin.\nGõ /tatchaomung để tắt.', where);
  }

  /** A community group (not an admin-alert chat) the welcome can switch itself on for. */
  communityGroup(chat) {
    return chat && (chat.type === 'supergroup' || chat.type === 'group') && !this.tg.adminChatIds.map(String).includes(String(chat.id));
  }

  /** Switch the welcome on for a group by itself (General topic) when none is set yet. */
  autoWelcome(chat) {
    if (!this.communityGroup(chat) || this.welcomeConf()) return this.welcomeConf();
    const c = { enabled: true, chat_id: String(chat.id), thread_id: null, topic: WELCOME_TOPIC, title: chat.title || null, set_at: this.now, count: 0, auto: true };
    this.setMeta('welcome', JSON.stringify(c));
    this.log.info?.(`[telegram] welcome on for ${chat.title || chat.id}`);
    return c;
  }

  /** The bot itself was made an admin of a group: greet that group's new members from now on. */
  onBotMember(u) {
    if (u?.new_chat_member?.status === 'administrator') this.autoWelcome(u.chat);
  }

  onChatMember(u) {
    if (!u?.chat || !u.new_chat_member?.user) return;
    if (IN(u.new_chat_member) && !IN(u.old_chat_member)) this.onJoined(u.chat, [u.new_chat_member.user]);
  }

  /** Queue new members of the welcome group; one greeting per batch window. */
  onJoined(chat, members) {
    const people = members.filter((user) => user?.is_bot === false && Number.isSafeInteger(user.id)
      && user.id > 0 && !TELEGRAM_INTERNAL_USERS.has(user.id));
    if (!people.length) return;
    const c = this.autoWelcome(chat);
    if (!c?.enabled || c.chat_id !== String(chat.id)) return;
    const t = this.now;
    for (const [k, at] of this.joined) if (t - at > 10 * 60_000) this.joined.delete(k);
    for (const m of people) {
      const key = `${chat.id}:${m.id}`;
      if (this.joined.has(key)) continue;
      this.joined.set(key, t);
      this.pendingJoins.push(m);
    }
    if (this.pendingJoins.length && !this.joinTimer) {
      this.joinTimer = setTimeout(() => this.flushJoins(), this.joinBatchMs);
      this.joinTimer.unref?.();
    }
  }

  /**
   * Welcome card: banner photo (assets/img/brand/tg-welcome.png, devtools/tg-welcome) + a one-line caption + buttons.
   * Signup links come from the exchanges table, so they follow Admin > Brokers.
   */
  welcomeContent(names) {
    const rows = this.db.prepare(`SELECT slug, name, ref_code, auto_link, ib_url FROM exchanges WHERE slug IN ('exness', 'xm', 'vantage') AND status = 'active'`).all()
      .filter((r) => !this.app.venues || this.app.venues.has(r.slug));
    const order = ['exness', 'xm', 'vantage'];
    rows.sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug));
    const web = `${this.origin}/vi`;
    // short on purpose (owner 2026-12-13): one line, no domain name (a ".vn" turns into a long link preview)
    const caption = `👋 Chào mừng <b>${names}</b> đến với cộng đồng <b>BackComTrader</b>`;
    // the owner's quick buttons (2026-12-11), one per row; links from the website's data (Admin > Brokers)
    const https = (u) => (/^https:\/\//.test(u || '') ? u : null);
    const exness = rows.find((r) => r.slug === 'exness');
    const buttons = [
      ...rows.filter((r) => https(r.auto_link)).map((r) => ({ text: `📈 Mở Tài Khoản ${r.name}`, url: r.auto_link })),
      { text: '👤 Contact Admin', url: SUPPORT.telegram },
      { text: '🖥️ VPS giá rẻ, khoẻ', url: `${web}/app/vps` },
      ...(exness ? [{ text: '💎 Đăng Ký Đối Tác Cao Cấp Exness', url: https(exness.ib_url) || `${web}/partner#ib-exness` }] : []),
    ];
    const keyboard = { inline_keyboard: buttons.map((b) => [b]) };
    return { caption: caption.slice(0, 1024), keyboard };
  }

  /**
   * The banner: uploaded once from the website (Telegram cannot always fetch our URL itself), then sent by its file_id.
   */
  async sendWelcomePhoto(chatId, extra) {
    const v = String(WELCOME_IMAGE_V);
    let cached = null;
    try { cached = JSON.parse(this.meta('welcome_photo') || 'null'); } catch { /* broken row */ }
    if (cached?.v === v && cached.file_id) {
      try { return await this.tg.call('sendPhoto', { chat_id: chatId, photo: cached.file_id, ...extra }); } catch (e) { this.log.warn?.('[telegram] cached welcome photo failed:', e.message); }
    }
    const r = await (this.app.fetchImpl || globalThis.fetch)(`${this.origin}/assets/img/brand/tg-welcome.png?v=${v}`, { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error(`banner HTTP ${r.status}`);
    const data = new Uint8Array(await r.arrayBuffer());
    const sent = await this.tg.callForm('sendPhoto', { chat_id: chatId, ...extra }, { photo: { data, name: 'backcomtrader-welcome.png', type: 'image/png' } });
    const fileId = sent?.photo?.at?.(-1)?.file_id;
    if (fileId) this.setMeta('welcome_photo', JSON.stringify({ v, file_id: fileId }));
    return sent;
  }

  async flushJoins() {
    if (this.joinTimer) clearTimeout(this.joinTimer);
    this.joinTimer = null;
    const list = this.pendingJoins.splice(0, this.pendingJoins.length);
    const c = this.welcomeConf();
    if (!list.length || !c?.enabled) return null;
    // the welcome topic is not known yet: no greeting in General (the admin alert still goes out)
    const held = Boolean(c.topic && !c.thread_id);
    const name = (m) => [m.first_name, m.last_name].filter(Boolean).join(' ') || m.username || 'bạn';
    const shown = list.slice(0, 15);
    const names = shown.map((m) => `<a href="tg://user?id=${Number(m.id)}">${esc(name(m))}</a>`).join(', ') + (list.length > shown.length ? ` và ${list.length - shown.length} bạn khác` : '');
    const { caption, keyboard } = this.welcomeContent(names);
    const where = c.thread_id ? { message_thread_id: c.thread_id } : {};
    let sent = null;
    if (held) this.log.warn?.('[telegram] welcome topic not found yet: greeting skipped');
    else try {
      sent = await this.sendWelcomePhoto(c.chat_id, { caption, parse_mode: 'HTML', reply_markup: keyboard, ...where });
    } catch (e) {
      this.log.warn?.('[telegram] welcome photo failed, sending text:', e.message);
      sent = await this.safeSend(c.chat_id, caption, { reply_markup: keyboard, ...where });
    }
    if (!held) this.setMeta('welcome', JSON.stringify({ ...c, count: (Number(c.count) || 0) + list.length, last_at: this.now }));
    this.adminAlert(`Thành viên mới vào nhóm ${c.title || c.chat_id} (${list.length}):\n${list.map((m) => `• ${name(m)}${m.username ? ' @' + m.username : ''} (id ${m.id})`).join('\n')}`);
    return sent;
  }

  /**
   * Topic messages carry the topic's creation message (forum_topic_created.name): when it is the welcome topic, remember
   * its thread id so greetings go there.
   */
  learnTopic(msg) {
    const c = this.welcomeConf();
    if (!c?.topic || c.chat_id !== String(msg.chat?.id) || !msg.message_thread_id) return;
    const name = msg.forum_topic_created?.name || msg.forum_topic_edited?.name || msg.reply_to_message?.forum_topic_created?.name;
    if (!name || fold(name) !== fold(c.topic) || c.thread_id === msg.message_thread_id) return;
    this.setMeta('welcome', JSON.stringify({ ...c, thread_id: msg.message_thread_id }));
    this.log.info?.(`[telegram] welcome topic found: ${name} (#${msg.message_thread_id})`);
  }

  async onMessage(msg) {
    if (msg.chat?.type === 'supergroup') this.learnTopic(msg);
    if (Array.isArray(msg.new_chat_members) && msg.new_chat_members.length && msg.chat?.type !== 'private') {
      this.touch(msg.chat, null);
      return this.onJoined(msg.chat, msg.new_chat_members);
    }
    const chat = this.touch(msg.chat, msg.from);
    if (!chat || (msg.from?.is_bot && !msg.sender_chat)) return; // an anonymous group admin posts as GroupAnonymousBot
    const raw = typeof msg.text === 'string' ? msg.text.trim() : '';
    let user = this.userOf(chat);
    let lang = this.chatLang(chat, user, msg.from);
    const m = /^\/([A-Za-z_]+)(?:@([A-Za-z0-9_]+))?(?:\s+([\s\S]*))?$/.exec(raw);
    const isPrivate = chat.type === 'private';
    if (!m) {
      if (!isPrivate || !raw) return; // groups: ignore chatter
      if (this.limited(chat.chat_id, lang)) return;
      return this.reply(chat, lang, user, 'unknown');
    }
    const [, cmd0, at, arg = ''] = m;
    if (at && this.tg.username && at.toLowerCase() !== this.tg.username.toLowerCase()) return; // addressed to another bot
    const cmd = cmd0.toLowerCase();
    if (SUPPORT_REPLY_COMMANDS.has(cmd)) {
      if (isPrivate) return this.supportReply.command(msg, cmd, arg.trim());
      return;
    }
    if (!isPrivate && (cmd === 'batptkt' || cmd === 'tatptkt')) {
      if (!this.ptktThread(msg) || this.limited(chat.chat_id, lang)) return;
      return this.ptktCommand(msg, cmd === 'batptkt');
    }
    if (!isPrivate && (cmd === 'chaomung' || cmd === 'tatchaomung')) {
      if (this.limited(chat.chat_id, lang)) return;
      return this.welcomeCommand(msg, cmd === 'chaomung');
    }
    if (!isPrivate && !['id', 'help', 'start'].includes(cmd)) {
      if (!COMMAND_SET.has(cmd)) return;
      if (this.limited(chat.chat_id, lang)) return;
      return this.safeSend(chat.chat_id, text(lang, 'group_only'));
    }
    if (this.limited(chat.chat_id, lang)) return;
    if (cmd === 'id') return this.safeSend(chat.chat_id, text(lang, 'chat_id', { id: esc(chat.chat_id) }));
    if (cmd === 'start') {
      const token = arg.trim();
      if (token) {
        if (!isPrivate) return this.safeSend(chat.chat_id, text(lang, 'link_private'));
        const r = this.consumeLinkToken(token, chat.chat_id);
        const target = r.userId ? this.q.user.get(r.userId) : null;
        if (!target || target.status !== 'active') return this.safeSend(chat.chat_id, text(lang, 'link_bad'), { reply_markup: this.linkButton(lang) });
        this.link(target, msg.chat, msg.from);
        user = this.q.user.get(target.id);
        lang = this.chatLang(this.q.chat.get(chat.chat_id), user, msg.from);
        return this.safeSend(chat.chat_id, text(lang, 'linked', { email: esc(maskEmail(user.email)) }), { reply_markup: this.menu(lang, user) });
      }
      if (user) return this.safeSend(chat.chat_id, text(lang, 'welcome_linked', { name: esc(user.first_name || user.name || '') }), { reply_markup: this.menu(lang, user) });
      return this.safeSend(chat.chat_id, text(lang, 'welcome'), { reply_markup: isPrivate ? this.linkButton(lang) : undefined });
    }
    if (cmd === 'help' || cmd === 'menu') return this.safeSend(chat.chat_id, text(lang, 'help'), isPrivate ? { reply_markup: user ? this.menu(lang, user) : this.linkButton(lang) } : {});
    if (cmd === 'support') return this.reply(chat, lang, user, 'support');
    if (cmd === 'lang') return this.langPicker(chat);
    if (!COMMAND_SET.has(cmd)) return this.reply(chat, lang, user, 'unknown');
    return this.reply(chat, lang, user, cmd);
  }

  async onCallback(cq) {
    const msg = cq.message;
    const chat = msg ? this.touch(msg.chat, cq.from) : null;
    const answer = (t) => this.tg.call('answerCallbackQuery', { callback_query_id: cq.id, ...(t ? { text: t } : {}) }).catch(() => {});
    if (!chat) return answer();
    const user = this.userOf(chat);
    let lang = this.chatLang(chat, user, cq.from);
    if (chat.type !== 'private') return answer();
    if (this.limited(chat.chat_id, lang)) return answer(text(lang, 'rate'));
    const data = String(cq.data || '');
    await answer();
    const [kind, val] = data.split(':');
    if (kind === 'm' && val === 'lang') return this.langPicker(chat);
    if (kind === 'm' && (MENU_KEYS.includes(val) || val === 'unlink')) return this.reply(chat, lang, user, val);
    if (kind === 'lang' && (val === 'vi' || val === 'en')) { // the picker offers the two languages the bot has texts for
      this.db.prepare('UPDATE telegram_chats SET lang = ? WHERE chat_id = ?').run(val, chat.chat_id);
      lang = val;
      return this.safeSend(chat.chat_id, text(lang, 'lang_set'), { reply_markup: user ? this.menu(lang, user) : this.linkButton(lang) });
    }
    if (kind === 'unlink') {
      if (!user) return this.reply(chat, lang, null, 'unlink');
      if (val === 'yes') { this.unlink(user.id); return this.safeSend(chat.chat_id, text(lang, 'unlinked'), { reply_markup: this.linkButton(lang) }); }
      return this.safeSend(chat.chat_id, text(lang, 'unlink_kept'), { reply_markup: this.menu(lang, user) });
    }
  }

  langPicker(chat) {
    return this.safeSend(chat.chat_id, text('vi', 'lang_pick'), { reply_markup: { inline_keyboard: [[{ text: '🇻🇳 Tiếng Việt', callback_data: 'lang:vi' }, { text: '🇬🇧 English', callback_data: 'lang:en' }]] } });
  }

  /** Builds and sends the answer to one command. Data commands need a linked account. */
  async reply(chat, lang, user, cmd) {
    if (cmd === 'unknown' || cmd === 'support') {
      const body = cmd === 'support'
        ? text(lang, 'support', { zalo: esc(SUPPORT.zalo), email: esc(SUPPORT.email), telegram: esc(SUPPORT.telegram) })
        : text(lang, 'unknown');
      return this.safeSend(chat.chat_id, body, { reply_markup: user ? this.menu(lang, user) : this.linkButton(lang) });
    }
    if (PRIVATE_ONLY.has(cmd) && !user) return this.safeSend(chat.chat_id, text(lang, 'not_linked'), { reply_markup: this.linkButton(lang) });
    try {
      switch (cmd) {
        case 'balance': return this.safeSend(chat.chat_id, this.balanceText(user, lang), { reply_markup: this.menu(lang, user) });
        case 'rebates': return this.safeSend(chat.chat_id, this.rebatesText(user, lang), { reply_markup: this.menu(lang, user) });
        case 'accounts': {
          const t = this.accountsText(user, lang);
          return this.safeSend(chat.chat_id, t.text, { reply_markup: t.empty ? { inline_keyboard: [[{ text: text(lang, 'connect'), url: this.appUrl(lang, '/rebates/connect?type=forex') }]] } : this.menu(lang, user) });
        }
        case 'withdraw': return this.safeSend(chat.chat_id, this.withdrawText(user, lang), { reply_markup: { inline_keyboard: [[{ text: text(lang, 'open_withdraw'), url: this.appUrl(lang, '/withdraw') }]] } });
        case 'ref': return this.safeSend(chat.chat_id, this.refText(user, lang), { reply_markup: this.menu(lang, user) });
        case 'unlink': return this.safeSend(chat.chat_id, text(lang, 'unlink_ask'), { reply_markup: { inline_keyboard: [[{ text: text(lang, 'b_unlink_yes'), callback_data: 'unlink:yes' }, { text: text(lang, 'b_unlink_no'), callback_data: 'unlink:no' }]] } });
        default: return this.safeSend(chat.chat_id, text(lang, 'unknown'));
      }
    } catch (e) {
      this.log.error?.('[telegram] command failed:', cmd, e.message);
      return this.safeSend(chat.chat_id, text(lang, 'error'));
    }
  }

  // ============================================================================================ command data
  balanceText(user, lang) {
    const w = this.app.ledger.wallet(user.id);
    const done = this.db.prepare(`SELECT COALESCE(SUM(amount_cents),0) AS c FROM transactions WHERE user_id = ? AND type = 'withdraw' AND source = 'user' AND status = 'completed'`).get(user.id).c;
    return text(lang, 'balance', { available: fmt(w.balance_cents), withdrawing: fmt(w.hold_cents), withdrawn: fmt(done) });
  }

  /** Last 7 and 30 days of credited rebates per offered broker (Exness, XM, Vantage), zero rows included. */
  rebatesText(user, lang) {
    const t = this.now;
    const brokers = this.db.prepare(`SELECT id, name, slug FROM exchanges WHERE ${this.app.venues.sql('slug')} ORDER BY name`).all();
    const order = this.app.venues.list;
    brokers.sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug));
    const sum = (exId, since) => this.db.prepare(`SELECT COALESCE(SUM(amount_cents),0) AS c FROM transactions WHERE user_id = ? AND type = 'cashback'
      AND status IN ('approved','completed') AND exchange_id = ? AND created_at >= ?`).get(user.id, exId, since).c;
    let t7 = 0, t30 = 0;
    const rows = brokers.map((b) => {
      const d7 = sum(b.id, t - 7 * DAY), d30 = sum(b.id, t - 30 * DAY);
      t7 += d7; t30 += d30;
      return text(lang, 'rebate_row', { broker: esc(b.name), d7: fmt(d7), d30: fmt(d30) });
    });
    return text(lang, 'rebates', { rows: rows.join('\n'), t7: fmt(t7), t30: fmt(t30) });
  }

  accountsText(user, lang) {
    const where = this.app.venues.sql('e.slug');
    const rows = [
      ...this.db.prepare(`SELECT f.uid, f.account_number, f.status, f.reject_reason, e.name FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id WHERE f.user_id = ? AND ${where} ORDER BY f.created_at DESC LIMIT 20`).all(user.id),
      ...this.db.prepare(`SELECT x.uid, NULL AS account_number, x.status, x.reject_reason, e.name FROM user_exchanges x JOIN exchanges e ON e.id = x.exchange_id WHERE x.user_id = ? AND ${where} ORDER BY x.created_at DESC LIMIT 20`).all(user.id),
    ];
    if (!rows.length) return { empty: true, text: text(lang, 'accounts_none') };
    const st = STATUS[lang === 'en' ? 'en' : 'vi'];
    const line = (r) => `• <b>${esc(r.name)}</b> ${esc(r.account_number || r.uid)}: ${esc(st[r.status] || r.status)}${r.status === 'rejected' && r.reject_reason ? ` (${esc(String(r.reject_reason).slice(0, 120))})` : ''}`;
    return { empty: false, text: text(lang, 'accounts', { rows: rows.map(line).join('\n') }) };
  }

  withdrawText(user, lang) {
    const rows = this.db.prepare(`SELECT tx_uid, amount_cents, network, status, created_at FROM transactions WHERE user_id = ? AND type = 'withdraw' AND source = 'user' ORDER BY created_at DESC, id DESC LIMIT 5`).all(user.id);
    if (!rows.length) return text(lang, 'withdraw_none');
    const st = STATUS[lang === 'en' ? 'en' : 'vi'];
    return text(lang, 'withdraw', { rows: rows.map((r) => `• ${dmy(r.created_at)} · <b>${fmt(r.amount_cents)} USDT</b>${r.network ? ' · ' + esc(r.network) : ''} · ${esc(st[r.status] || r.status)}`).join('\n') });
  }

  refText(user, lang) {
    const u = this.app.users.ensureReferralCode(user);
    const s = this.app.rewards.referralSummary(u.id);
    return text(lang, 'ref', {
      code: esc(u.referral_code), link: esc(`${this.origin}/app/register?ref=${u.referral_code}`), count: s.total_referred_users,
      total: num(s._total).toFixed(2), claimed: num(s._claimed).toFixed(2), pending: num(s._total - s._claimed).toFixed(2),
    });
  }

  // ============================================================================================ Bot API management
  webhookUrl() { return this.tg.webhookPath ? `${this.origin}/api/telegram/webhook/${this.tg.webhookPath}` : null; }

  async setWebhook() {
    if (!this.tg.webhookConfigured) throw new HttpError(422, 'telegram_webhook_secret_missing');
    await this.tg.call('setWebhook', { url: this.webhookUrl(), secret_token: this.tg.webhookSecret, allowed_updates: UPDATES, max_connections: 20 });
    await this.setCommands();
    this.setMeta('webhook_set_at', this.now);
    this.setMeta('webhook_updates', UPDATES.join(','));
    return { url: this.webhookUrl().replace(/[^/]+$/, '…') };
  }

  async setCommands() {
    const list = (l) => COMMANDS[l].map(([command, description]) => ({ command, description }));
    await this.tg.call('setMyCommands', { commands: list('en') });
    await this.tg.call('setMyCommands', { commands: list('en'), language_code: 'en' });
    await this.tg.call('setMyCommands', { commands: list('vi'), language_code: 'vi' });
  }

  async webhookInfo() {
    try {
      const w = await this.tg.call('getWebhookInfo', {}, { timeoutMs: 5000 });
      const expected = this.webhookUrl();
      return {
        set: Boolean(w.url), matches: Boolean(expected && w.url === expected), pending_update_count: w.pending_update_count ?? 0,
        last_error_date: w.last_error_date ? new Date(w.last_error_date * 1000).toISOString() : null, last_error_message: w.last_error_message || null,
      };
    } catch (e) {
      return { set: null, error: e.description || e.message };
    }
  }

  // ============================================================================================ long polling (dev)
  startPolling() {
    if (!this.configured || this.polling) return;
    const state = { stop: false, ctrl: null };
    this.polling = state;
    const loop = async () => {
      try { await this.tg.call('deleteWebhook', { drop_pending_updates: false }); } catch (e) { this.log.warn?.('[telegram] deleteWebhook:', e.message); }
      let offset = 0; // getUpdates returns every unconfirmed update; each call with offset confirms the earlier ones
      while (!state.stop) {
        try {
          const ups = await this.tg.call('getUpdates', { offset, timeout: 25, allowed_updates: UPDATES }, { timeoutMs: 35_000 });
          for (const u of ups || []) { offset = Math.max(offset, u.update_id + 1); await this.handleUpdate(u); }
        } catch (e) {
          if (state.stop) break;
          this.log.warn?.('[telegram] getUpdates:', e.message);
          await new Promise((r) => setTimeout(r, 5000));
        }
      }
    };
    loop();
    this.log.info?.('[telegram] long polling started (TELEGRAM_MODE=polling)');
  }

  stopPolling() { if (this.polling) this.polling.stop = true; this.polling = null; }
}
