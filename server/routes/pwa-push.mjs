import { body, limit, MIN, requireUser } from '../lib/api.mjs';
import { fail, HttpError, ok } from '../lib/http.mjs';
import { DEVICE, PwaPush, SYMBOLS } from '../lib/pwa-push.mjs';

export function registerPwaPushRoutes(route, app) {
  const push = app.pwaPush = new PwaPush(app);
  app.notifier.pwaPush = push;
  app.hubPush.pwaPush = push;
  function actor(ctx) {
    if (ctx.viewAs) throw new HttpError(403, 'view_as_read_only');
    const user = requireUser(ctx);
    return [user, ctx.session().family_id];
  }
  route('GET', '/api/user/push', ctx => {
    const [user, family] = actor(ctx);
    const device = ctx.url.searchParams.get('device') || '';
    const row = DEVICE.test(device) ? push.device(user, family, device) : null;
    ok(ctx.res, { enabled: Boolean(row && row.invalid_at == null), renew: Boolean(row?.invalid_at != null), prefs: row ? JSON.parse(row.prefs) : null, symbols: SYMBOLS,
      publicKey: app.hubPush.vapid().publicKey });
  });
  route('PUT', '/api/user/push', async ctx => {
    const [user, family] = actor(ctx);
    limit(app, `pwasub:${user.id}`, 20, MIN);
    const input = await body(ctx, 8192);
    const prefs = push.save(user, family, String(input.device || ''), input);
    if (!prefs) return fail(ctx.res, 422, 'invalid_push_subscription');
    ok(ctx.res, { enabled: true, prefs });
  });
  route('DELETE', '/api/user/push/:device', ctx => {
    const [user, family] = actor(ctx);
    if (!DEVICE.test(ctx.params.device)) return fail(ctx.res, 422, 'invalid_device');
    push.remove(user, family, ctx.params.device);
    ok(ctx.res, { enabled: false });
  });
  route('POST', '/api/user/push/test', async ctx => {
    const [user, family] = actor(ctx);
    limit(app, `pwatest:${user.id}`, 5, 10 * MIN);
    const input = await body(ctx, 4096);
    if (!DEVICE.test(String(input.device || ''))) return fail(ctx.res, 422, 'invalid_device');
    ok(ctx.res, await push.test(user, family, input.device));
  });
  route('GET', '/api/user/push/notice/:id', ctx => {
    actor(ctx);
    const id = Number(ctx.params.id);
    const notice = Number.isSafeInteger(id) && id > 0 ? push.announcement(id) : null;
    if (!notice) return fail(ctx.res, 404, 'notice_unavailable');
    ok(ctx.res, notice);
  });
}
