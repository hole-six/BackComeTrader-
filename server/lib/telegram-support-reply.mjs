import { DAY, MIN } from './api.mjs';

export const SUPPORT_REPLY_COMMANDS = new Set(['vangmat', 'online', 'giohotro', 'chaokhach', 'trangthaihotro']);

const KEY = 'support_reply';
const vietnamTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
});
const hhmm = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const minutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
const username = user => String(user?.username || '').toLowerCase();
const customerContent = ['text', 'photo', 'voice', 'video', 'video_note', 'animation', 'document', 'sticker', 'audio', 'contact', 'location'];

const TEMPLATE = `👋 Chào bạn, cảm ơn bạn đã nhắn cho Backcom Trader!

💰 Backcom 100% tự động hằng ngày: Exness, XM, Vantage
🎁 Biểu đồ, khóa học CFD cơ bản miễn phí. Bot và chỉ báo dành cho thành viên đăng ký qua mã
🤝 Hợp tác đối tác IB

👉 Bạn cần hỗ trợ gì, cứ nhắn kèm tên sàn nhé.

🤖 Nếu mình chưa kịp trả lời, bạn có thể hỏi trợ lý AI trên website về backcom và Backcom Trader:
🌐 https://backcomtrader.vn

📞 Zalo: 082-601-6666
👥 Cộng đồng: https://t.me/backcomtrader_vn

⚠️ Giao dịch đòn bẩy có rủi ro cao. Backcom không đảm bảo lợi nhuận.`;

export class TelegramSupportReply {
  constructor(bot) {
    this.bot = bot;
    this.owner = bot.app.config.telegram.supportUsername;
    this.claim = bot.db.prepare(`INSERT INTO telegram_support_replies (chat_id, replied_at) VALUES (?, ?)
      ON CONFLICT(chat_id) DO UPDATE SET replied_at=excluded.replied_at
      WHERE telegram_support_replies.replied_at <= ?`);
    this.sweep = bot.db.prepare('DELETE FROM telegram_support_replies WHERE replied_at < ?');
  }

  state() {
    const raw = this.bot.meta(KEY);
    if (raw) {
      try { return JSON.parse(raw) || {}; } catch { /* invalid saved state is inactive */ }
    }
    return {};
  }

  save(state) { this.bot.setMeta(KEY, JSON.stringify(state)); }

  connect(connection, updateId) {
    if (!this.owner || typeof connection.id !== 'string' || !Number.isSafeInteger(connection.user?.id)) return;
    const current = this.state();
    const owned = username(connection.user) === this.owner;
    const same = connection.id === current.id && connection.user.id === current.userId && current.owner === this.owner;
    if ((!owned && !same) || (Number.isFinite(updateId) && updateId <= (current.updateId ?? -1))) return;
    if (!connection.is_enabled && !same) return;
    const allowed = owned && connection.is_enabled === true && connection.rights?.can_reply === true;
    this.save({
      owner: this.owner, id: connection.id, userId: connection.user.id, allowed, updateId,
      mode: same && allowed ? current.mode : 'off',
      hours: same && allowed ? current.hours : undefined,
      enabledAt: same && allowed ? current.enabledAt : undefined,
    });
  }

  async command(message, command, arg) {
    if (!this.owner || username(message.from) !== this.owner || message.chat.id !== message.from.id) return;
    const current = this.state();
    if (current.owner !== this.owner || !current.allowed || current.userId !== message.from.id) {
      return this.bot.safeSend(message.chat.id, 'Hãy kết nối bot trong Cài đặt → Tự động hóa chat và cấp quyền trả lời.');
    }
    if (this.bot.limited(message.chat.id, 'vi')) return;
    if (command === 'trangthaihotro') {
      const label = { off: 'Đang tắt', manual: 'Đang vắng mặt', always: 'Luôn chào', schedule: 'Trả lời ngoài giờ hỗ trợ' };
      const hours = current.mode === 'schedule' && current.hours ? ` (${current.hours.join('–')}, giờ Việt Nam)` : '';
      return this.bot.safeSend(message.chat.id, `${label[current.mode] || label.off}${hours}.\n/vangmat · /online · /giohotro 08:00 18:00 · /chaokhach`);
    }
    const hours = arg.split(/\s+/);
    if (command === 'giohotro' && (hours.length !== 2 || !hours.every(value => hhmm.test(value)) || hours[0] === hours[1])) {
      return this.bot.safeSend(message.chat.id, 'Nhập giờ hỗ trợ hằng ngày theo giờ Việt Nam. Ví dụ /giohotro 08:00 18:00.');
    }
    const next = { online: 'off', vangmat: 'manual', chaokhach: 'always', giohotro: 'schedule' }[command];
    this.save({ ...current, mode: next, hours: next === 'schedule' ? hours : undefined, enabledAt: this.bot.now });
    const messages = {
      off: 'Đã tắt trả lời tự động.',
      manual: 'Đã bật chế độ vắng mặt. Gửi /online khi bạn trở lại.',
      always: 'Đã bật lời chào tự động kể cả khi bạn online.',
      schedule: `Đã bật trả lời ngoài giờ hỗ trợ ${hours.join('–')} hằng ngày (giờ Việt Nam).`,
    };
    return this.bot.safeSend(message.chat.id, messages[next]);
  }

  async reply(message) {
    if (!this.owner || message.chat?.type !== 'private' || !Number.isSafeInteger(message.from?.id)
        || message.from.is_bot || message.sender_business_bot || message.chat.id !== message.from.id
        || !customerContent.some(key => message[key] != null)) return;
    const current = this.state();
    const now = this.bot.now;
    if (current.owner !== this.owner || !current.allowed || !['manual', 'schedule', 'always'].includes(current.mode) || !Number.isFinite(current.enabledAt)
        || !message.business_connection_id || message.business_connection_id !== current.id || message.from.id === current.userId) return;
    const sentAt = message.date * 1000;
    if (!Number.isFinite(sentAt) || sentAt < Math.floor(current.enabledAt / 1000) * 1000 || sentAt < now - 5 * MIN || sentAt > now + MIN) return;
    if (current.mode === 'schedule') {
      const time = minutes(vietnamTime.format(new Date(sentAt)));
      const [start, end] = current.hours.map(minutes);
      const open = start < end ? time >= start && time < end : time >= start || time < end;
      if (open) return;
    }
    const chat = String(message.chat.id);
    this.sweep.run(now - 2 * DAY);
    if (!this.claim.run(chat, now, now - DAY).changes) return;
    try {
      await this.bot.tg.sendMessage(chat, TEMPLATE, { business_connection_id: current.id, parse_mode: undefined });
    } catch (error) {
      // Preserve the reservation when delivery is uncertain, as Telegram may already have accepted the message.
      this.bot.log.warn?.('[telegram] support auto-reply failed', Number(error.code) || 0);
    }
  }
}
