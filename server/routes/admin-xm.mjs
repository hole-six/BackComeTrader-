// Admin: XM Trader Verification API (server/integrations/xm-partner.mjs).
//   GET  /api/admin/integrations/xm                      {configured, programs}
//   POST /api/admin/integrations/xm/check {login}        is this XM trading account under one of our affiliate accounts?
//   POST /api/admin/user-forex-exchanges/:id/xm-check    re-ask XM about one link (approval screen)
// Tokens are never returned.
import { ok, fail, HttpError } from '../lib/http.mjs';
import { requireAdmin, body, str, idParam, limit, MIN } from '../lib/api.mjs';
import { LOGIN_RE } from '../integrations/xm-partner.mjs';

export function registerAdminXmRoutes(route, app) {
  const xm = () => app.xm;
  const notConfigured = (ctx) => fail(ctx.res, 409, 'xm_not_configured');
  route('GET', '/api/admin/integrations/xm', (ctx) => {
    requireAdmin(app, ctx, 'links.read');
    ok(ctx.res, { configured: Boolean(xm()?.configured), programs: xm()?.client.programs || [] });
  });
  route('POST', '/api/admin/integrations/xm/check', async (ctx) => {
    requireAdmin(app, ctx, 'links.read');
    if (!xm()?.configured) return notConfigured(ctx);
    limit(app, 'xm:check', 30, MIN);
    const login = str((await body(ctx)).login);
    if (!LOGIN_RE.test(login)) throw new HttpError(422, 'validation_failed', { errors: { login: ['invalid'] } });
    ok(ctx.res, await xm().client.check(login));
  });
  route('POST', '/api/admin/user-forex-exchanges/:id/xm-check', async (ctx) => {
    requireAdmin(app, ctx, 'links.decide');
    if (!xm()?.configured) return notConfigured(ctx);
    limit(app, 'xm:check', 30, MIN);
    const link = xm().link(idParam(ctx));
    if (!link) return fail(ctx.res, 404, 'not_found');
    if (link.ex_slug !== 'xm') return fail(ctx.res, 422, 'not_xm');
    ok(ctx.res, await xm().verifyLink(link.id));
  });
}
