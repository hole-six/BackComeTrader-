// Chart hub "Khác → Cài đặt → Báo lỗi / Góp ý" — documented STUB, not wired into any route yet.
// OWNER: hub module more-wiki-settings. Contract: src/api/hub.md "Khác: settings, sync, feedback". Keys: docs/KEYS.md
// "Chart hub feedback and device sync".
//
// What the browser already does (assets/js/pages/hub-settings.js):
//   POST /api/hub/report  { kind: "bug"|"idea", message (10..4000 chars), contact (≤120, optional),
//                           context: { url, tab, lang, vw, vh, theme, ua } }
//   2xx → "Đã gửi. Cảm ơn bạn!". Any other answer (404/501 today) → the text is copied to the clipboard and our Telegram
//   https://t.me/SP_BackComTrader opens, so feedback is never lost while this route does not exist.
//   The contact field is remembered on the device (localStorage.bc_hub_settings_report_contact).
//
// What a route needs: rate limit per IP (e.g. 5 / 10 min), the validation below, then relay to the ops chat through the
// Telegram bot (TELEGRAM_BOT_TOKEN + TELEGRAM_ADMIN_CHAT_ID, docs/KEYS.md §4) and/or e-mail via server/mail. Never store
// the user agent longer than needed; never forward it to third parties other than our own ops chat.
import { isLang } from '../lib/langs.mjs';

export const meta = {
  provider: 'hub-report', name: 'Chart hub feedback relay', kind: 'feedback',
  docs: 'src/api/hub.md',
  env: ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_ADMIN_CHAT_ID'],
};

export class NotConfigured extends Error {
  constructor(what) { super(`${what}: feedback relay not configured (TELEGRAM_BOT_TOKEN / TELEGRAM_ADMIN_CHAT_ID missing)`); this.code = 'not_configured'; this.status = 501; }
}

/** Same rules as the client's reportBody(): returns { ok, value } or { ok: false, error }. */
export function normalizeReport(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'body' };
  const message = String(body.message || '').trim();
  if (message.length < 10) return { ok: false, error: 'message_short' };
  const c = body.context && typeof body.context === 'object' ? body.context : {};
  const str = (v, n) => String(v == null ? '' : v).slice(0, n);
  return {
    ok: true,
    value: {
      kind: body.kind === 'idea' ? 'idea' : 'bug',
      message: message.slice(0, 4000),
      contact: str(body.contact, 120).trim(),
      context: { url: str(c.url, 300), tab: str(c.tab, 20), lang: isLang(c.lang) ? c.lang : 'vi', vw: Number(c.vw) | 0, vh: Number(c.vh) | 0, theme: c.theme === 'light' ? 'light' : 'dark', ua: str(c.ua, 200) },
    },
  };
}

/** Text sent to the ops chat (plain text, no Markdown, so user input cannot inject formatting). */
export function relayText(v) {
  return `[hub ${v.kind}] ${v.message}\n— ${v.context.url} · tab ${v.context.tab} · ${v.context.vw}×${v.context.vh} · ${v.context.theme} · ${v.context.lang}${v.contact ? `\ncontact: ${v.contact}` : ''}`;
}

export function create({ env = {} } = {}) {
  const configured = Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_ADMIN_CHAT_ID);
  return {
    meta, configured,
    status() { return { provider: meta.provider, configured, missing: meta.env.filter((k) => !env[k]) }; },
    async send(/* normalized value */) { throw new NotConfigured('report'); },
  };
}
