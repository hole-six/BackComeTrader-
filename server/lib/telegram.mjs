// Telegram Bot API (https://core.telegram.org/bots/api#sendmessage): admin alerts for new withdrawals, UID links and
// leads. Optional: TELEGRAM_BOT_TOKEN (from @BotFather) + TELEGRAM_ADMIN_CHAT_ID (the group/channel id, e.g. -100123…).
export class Telegram {
  constructor({ token = '', chatId = '', fetchImpl = globalThis.fetch, apiBase = 'https://api.telegram.org' } = {}) {
    this.token = token;
    this.chatId = chatId;
    this.fetch = fetchImpl;
    this.apiBase = apiBase;
  }

  get configured() { return Boolean(this.token && this.chatId); }

  async send(text, chatId = this.chatId) {
    if (!this.token || !chatId) return false;
    const r = await this.fetch(`${this.apiBase}/bot${this.token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: String(text).slice(0, 4000), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`telegram ${r.status}`);
    return true;
  }
}

/**
 * Cloudflare Turnstile server-side check (https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).
 * Enforced only when TURNSTILE_SECRET_KEY is set; the browser sends the widget token as `cf_turnstile_response`
 * (or `turnstile_token`, or the `cf-turnstile-response` header).
 */
export class Turnstile {
  constructor({ secret = '', siteKey = '', fetchImpl = globalThis.fetch, url = 'https://challenges.cloudflare.com/turnstile/v0/siteverify' } = {}) {
    this.secret = secret;
    this.siteKey = siteKey;
    this.fetch = fetchImpl;
    this.url = url;
  }

  get configured() { return Boolean(this.secret); }

  tokenFrom(body, req) {
    return String(body?.cf_turnstile_response || body?.turnstile_token || req?.headers?.['cf-turnstile-response'] || '');
  }

  /** true when not configured; otherwise asks Cloudflare. Network errors fail closed. */
  async verify(token, ip) {
    if (!this.secret) return true;
    if (!token || token.length > 2048) return false;
    try {
      const body = new URLSearchParams({ secret: this.secret, response: token });
      if (ip) body.set('remoteip', ip);
      const r = await this.fetch(this.url, { method: 'POST', body, signal: AbortSignal.timeout(8000) });
      const j = await r.json();
      return Boolean(j.success);
    } catch {
      return false;
    }
  }
}
