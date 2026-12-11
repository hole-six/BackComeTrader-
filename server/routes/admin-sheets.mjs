// Admin: Google Sheets report (server/services/sheets-export.mjs), card "Google Sheets" in Admin > Integrations.
//   GET    /api/admin/integrations/sheets          status: service-account e-mail, spreadsheet, last sync / error
//   POST   /api/admin/integrations/sheets/key      (root) {key: <service-account JSON text>} -> e-mail to share with
//   DELETE /api/admin/integrations/sheets/key      (root) remove the key
//   PUT    /api/admin/integrations/sheets          (root) {spreadsheet: link or id, enabled}
//   POST   /api/admin/integrations/sheets/sync     (root) write every tab now
// The key is never returned.
import { ok, fail, HttpError } from '../lib/http.mjs';
import { requireAdmin, body, limit, MIN } from '../lib/api.mjs';

export function registerAdminSheetsRoutes(route, app) {
  const s = () => app.sheets;
  const ROOT = 'affiliate.import'; // root admins only (customer data leaves the site)
  const log = (ctx, me, action, payload = null) => app.audit.log(me, action, { targetType: 'integration', targetId: 'google_sheets', payload, ip: ctx.ip });
  const bad = (e) => { if (e.code === 'bad_key' || e.code === 'bad_sheet') throw new HttpError(422, e.code, { errors: { [e.code === 'bad_key' ? 'key' : 'spreadsheet']: [e.message] } }); throw e; };

  route('GET', '/api/admin/integrations/sheets', (ctx) => { requireAdmin(app, ctx, 'links.read'); ok(ctx.res, s().status()); });
  route('POST', '/api/admin/integrations/sheets/key', async (ctx) => {
    const me = requireAdmin(app, ctx, ROOT);
    const b = await body(ctx, 32 * 1024);
    let email;
    try { email = s().setKey(String(b.key || ''), me.id); } catch (e) { bad(e); }
    log(ctx, me, 'sheets.key_set', { service_email: email });
    ok(ctx.res, s().status());
  });
  route('DELETE', '/api/admin/integrations/sheets/key', (ctx) => {
    const me = requireAdmin(app, ctx, ROOT);
    s().clearKey(me.id);
    log(ctx, me, 'sheets.key_removed');
    ok(ctx.res, s().status());
  });
  route('PUT', '/api/admin/integrations/sheets', async (ctx) => {
    const me = requireAdmin(app, ctx, ROOT);
    const b = await body(ctx);
    let st;
    try { st = s().setConf({ spreadsheet: b.spreadsheet, enabled: b.enabled }, me.id); } catch (e) { bad(e); }
    log(ctx, me, 'sheets.settings', { spreadsheet_id: st.spreadsheet_id, enabled: st.enabled });
    ok(ctx.res, st);
  });
  route('POST', '/api/admin/integrations/sheets/sync', async (ctx) => {
    const me = requireAdmin(app, ctx, ROOT);
    if (!s().configured) return fail(ctx.res, 409, 'sheets_not_configured');
    limit(app, 'sheets:sync', 6, MIN);
    try {
      const r = await s().sync(me.id);
      log(ctx, me, 'sheets.sync', r);
      ok(ctx.res, { ...s().status(), ok: true, ...r });
    } catch (e) {
      ok(ctx.res, { ...s().status(), ok: false, error: s().status().last_error });
    }
  });
}
