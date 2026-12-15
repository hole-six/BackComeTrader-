// Telegram bot routes (server/lib/telegram-bot.mjs):
//   POST /api/telegram/webhook/:secret            Telegram -> us. 401 unless the path segment AND the
//                                                 X-Telegram-Bot-Api-Secret-Token header match TELEGRAM_WEBHOOK_SECRET.
//   POST /api/auth/create-telegram-link-token     /app Settings > Telegram "Liên kết Telegram" (source path and shape)
//   POST /api/auth/unlink-telegram {password}     "Hủy liên kết" (source path; password when the account has one)
//   GET|PUT /api/user/telegram                    link status + notification categories
//   GET /api/admin/telegram, POST .../webhook, .../test, .../broadcast   admin Integrations & Keys
import { ok, fail, sendJson, readJson, HttpError } from '../lib/http.mjs';
import { verifyPassword } from '../lib/crypto.mjs';
import { requireUser, requireAdmin, body, str, limit, iso, MIN } from '../lib/api.mjs';
import { text } from '../lib/telegram-bot.mjs';
import { isLang } from '../lib/langs.mjs';

export function registerTelegramRoutes(route, app) {
  const { bot, telegram, db } = app;
  const log = (ctx, actor, action, payload) => app.audit.log(actor, action, { targetType: 'telegram', targetId: null, payload, ip: ctx.ip });
  const noViewAs = (ctx) => { if (ctx.viewAs) throw new HttpError(403, 'view_as_read_only'); };

  // ============================================================================================== webhook
  const unauthorized = (ctx) => fail(ctx.res, 401, 'unauthorized');
  route('POST', '/api/telegram/webhook', unauthorized);
  route('POST', '/api/telegram/webhook/:secret', async (ctx) => {
    if (!telegram.checkWebhook(ctx.params.secret, ctx.req.headers['x-telegram-bot-api-secret-token'])) return unauthorized(ctx);
    const update = await readJson(ctx.req, 512 * 1024);
    await bot.handleUpdate(update); // never throws; Telegram only needs a 2xx
    sendJson(ctx.res, 200, { ok: true });
  });

  // ============================================================================================== user
  route('POST', '/api/auth/create-telegram-link-token', (ctx) => {
    const u = requireUser(ctx);
    noViewAs(ctx);
    limit(app, `tg-link:${u.id}`, 10, 10 * MIN);
    ok(ctx.res, bot.createLinkToken(u));
  });

  route('POST', '/api/auth/unlink-telegram', async (ctx) => {
    const u = requireUser(ctx);
    noViewAs(ctx);
    const b = await body(ctx);
    limit(app, `tg-unlink:${u.id}`, 10, 15 * MIN);
    if (u.password_hash) {
      if (typeof b.password !== 'string' || !b.password) throw new HttpError(422, 'validation_failed', { errors: { password: ['required'] } });
      if (!(await verifyPassword(b.password, u.password_hash))) throw new HttpError(422, 'invalid_password', { errors: { password: ['invalid'] } });
    }
    bot.unlink(u.id, { notify: true });
    ok(ctx.res, {}, 'Telegram disconnected');
  });

  route('GET', '/api/user/telegram', (ctx) => ok(ctx.res, bot.status(requireUser(ctx))));
  route('PUT', '/api/user/telegram', async (ctx) => {
    const u = requireUser(ctx);
    const b = await body(ctx);
    bot.setPrefs(u, b.categories ?? b);
    ok(ctx.res, bot.status(app.users.byId(u.id)), 'preferences_updated');
  });

  // ============================================================================================== admin
  const adminStatus = async () => {
    const meta = (k) => bot.meta(k);
    const ms = (k) => { const v = Number(meta(k)); return v ? iso(v) : null; };
    const chats = db.prepare(`SELECT chat_id, type, title, username, first_name, user_id, blocked_at, last_seen_at FROM telegram_chats ORDER BY last_seen_at DESC LIMIT 20`).all();
    return {
      configured: telegram.configured,
      token_set: Boolean(telegram.token),
      bot_username: telegram.username || null,
      webhook_secret_set: Boolean(telegram.webhookSecret),
      admin_chat_set: telegram.adminChatIds.length > 0,
      admin_chats: telegram.adminChatIds.length,
      mode: app.config.telegram?.mode || 'webhook',
      webhook: telegram.configured ? await bot.webhookInfo() : null,
      webhook_url: bot.webhookUrl() ? bot.webhookUrl().replace(/[^/]+$/, '…') : null,
      webhook_set_at: ms('webhook_set_at'),
      last_update_at: ms('last_update_at'),
      welcome: (() => { const c = bot.welcomeConf(); return c ? { enabled: Boolean(c.enabled), title: c.title || null, topic: Boolean(c.thread_id), count: Number(c.count) || 0, last_at: c.last_at ? iso(c.last_at) : null } : null; })(),
      linked_users: db.prepare('SELECT COUNT(*) AS n FROM users WHERE telegram_id IS NOT NULL').get().n,
      recent_chats: chats.map((c) => ({
        chat_id: c.chat_id, type: c.type, title: c.title || [c.first_name, c.username ? '@' + c.username : null].filter(Boolean).join(' ') || null,
        linked: Boolean(c.user_id), blocked: Boolean(c.blocked_at), is_admin_chat: telegram.adminChatIds.includes(c.chat_id), last_seen_at: iso(c.last_seen_at),
      })),
    };
  };
  const needBot = () => { if (!telegram.configured) throw new HttpError(503, 'telegram_not_configured'); };

  route('GET', '/api/admin/telegram', async (ctx) => {
    requireAdmin(app, ctx, 'integrations.read');
    ok(ctx.res, await adminStatus());
  });

  route('POST', '/api/admin/telegram/webhook', async (ctx) => {
    const me = requireAdmin(app, ctx, 'settings.write');
    needBot();
    limit(app, `tg-admin-webhook:${me.id}`, 10, 10 * MIN);
    try {
      const r = await bot.setWebhook();
      log(ctx, me, 'telegram.webhook', { url: r.url });
      ok(ctx.res, await adminStatus(), 'webhook_set');
    } catch (e) {
      if (e instanceof HttpError) throw e;
      fail(ctx.res, 502, 'telegram_error', null, { message: e.description || e.message });
    }
  });

  route('POST', '/api/admin/telegram/test', async (ctx) => {
    const me = requireAdmin(app, ctx, 'settings.write');
    needBot();
    if (!telegram.adminChatIds.length) throw new HttpError(422, 'telegram_admin_chat_missing');
    limit(app, `tg-admin-test:${me.id}`, 5, MIN);
    const results = [];
    for (const id of telegram.adminChatIds) {
      try { await telegram.sendMessage(id, text('vi', 'test_alert')); results.push({ chat_id: id, ok: true }); } catch (e) { results.push({ chat_id: id, ok: false, error: e.description || e.message }); }
    }
    log(ctx, me, 'telegram.test', { chats: results.length, ok: results.filter((r) => r.ok).length });
    if (!results.some((r) => r.ok)) return fail(ctx.res, 502, 'telegram_error', null, { results });
    ok(ctx.res, { results }, 'sent');
  });

  route('POST', '/api/admin/telegram/broadcast', async (ctx) => {
    const me = requireAdmin(app, ctx, 'broadcast.send');
    needBot();
    const b = await body(ctx);
    const msg = str(b.text ?? b.body);
    if (!msg || msg.length > 3500) throw new HttpError(422, 'validation_failed', { errors: { text: ['invalid'] } });
    const locale = isLang(b.locale) ? b.locale : null;
    const targets = bot.broadcastTargets(locale);
    if (b.dry_run) return ok(ctx.res, { recipients: targets.length, dry_run: true });
    limit(app, `tg-broadcast:${me.id}`, 5, 60 * MIN);
    for (const u of targets) {
      app.notifier.inApp(u, 'announcement', msg.slice(0, 500));
      bot.notifyUser(u, 'announcement', msg);
    }
    const id = Number(db.prepare('INSERT INTO broadcasts (subject, body, audience, recipients, actor_id, created_at) VALUES (?,?,?,?,?,?)')
      .run('Telegram', msg, locale ? `telegram:${locale}` : 'telegram', targets.length, me.id, app.now()).lastInsertRowid);
    log(ctx, me, 'telegram.broadcast', { id, recipients: targets.length, locale });
    ok(ctx.res, { id, queued: targets.length }, 'queued', 202);
  });
}
