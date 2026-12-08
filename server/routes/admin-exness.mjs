// Admin: Exness Partnership API panel (/admin/integrations, card "Exness Partnership API") and the per-link check.
//   GET  /api/admin/integrations/exness            status: configured, key expiry, last sync/test/error, settings, preview
//   POST /api/admin/integrations/exness/test       "Kiểm tra kết nối": read-only calls, answers N clients + last reward day
//   POST /api/admin/integrations/exness/dry-run    "Chạy thử (dry-run)" {from?, to?}: evaluates, credits nothing
//   POST /api/admin/integrations/exness/sync       "Đồng bộ ngay" {from?, to?} (root): credits unless dry_run is on
//   PUT  /api/admin/integrations/exness/settings   (root) {dry_run, auto_approve, start_date, sync_time, catch_up_days}
//   GET  /api/admin/integrations/exness/clients    "Khách Exness chưa có tài khoản web" (clients no user matched)
//   GET  /api/admin/integrations/exness/overview   clients / accounts / reward (30 days) per link code
//   POST /api/admin/integrations/exness/detect     run the auto-detection now (also every 20 min, job exness_detect)
//   POST /api/admin/user-forex-exchanges/:id/exness-check   re-ask the API about one link (approval screen)
// The key id / private key are never returned (key id: last 4 characters only).
import { ok, fail, HttpError } from '../lib/http.mjs';
import { requireAdmin, body, str, idParam, limit, MIN } from '../lib/api.mjs';
import { addDays } from '../integrations/exness-sync.mjs';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function registerAdminExnessRoutes(route, app) {
  const log = (ctx, actor, action, payload) => app.audit.log(actor, action, { targetType: 'integration', targetId: 'exness', payload, ip: ctx.ip });
  const ex = () => app.exness;

  function period(b) {
    const s = ex();
    let from = str(b.from), to = str(b.to);
    if (!from && !to) {
      const p = s.pendingDays() || { from: addDays(new Date(app.now()).toISOString().slice(0, 10), -1), to: addDays(new Date(app.now()).toISOString().slice(0, 10), -1) };
      ({ from, to } = p);
    }
    if (!to) to = from;
    if (!from) from = to;
    const today = new Date(app.now()).toISOString().slice(0, 10);
    const errors = {};
    if (!DATE_RE.test(from)) errors.from = ['invalid'];
    if (!DATE_RE.test(to)) errors.to = ['invalid'];
    if (!errors.from && !errors.to) {
      if (from > to) errors.from = ['before_to'];
      else if (to >= today) errors.to = ['must_be_before_today'];
      else if (addDays(from, 30) < to) errors.to = ['max_31_days'];
    }
    if (Object.keys(errors).length) throw new HttpError(422, 'validation_failed', { errors });
    return { from, to };
  }
  const notConfigured = (ctx) => fail(ctx.res, 503, 'integration_not_configured', null, { hint: 'sudo /opt/node24/bin/node /var/www/backcomtrader/api/exness-setup.mjs' });
  const runErr = (ctx, e) => {
    if (e.code === 'running') return fail(ctx.res, 409, 'exness_sync_running');
    return fail(ctx.res, 502, 'integration_error', null, { message: e.message });
  };

  route('GET', '/api/admin/integrations/exness', (ctx) => {
    requireAdmin(app, ctx, 'integrations.read');
    const s = ex().status();
    s.job = app.jobs?.defs?.exness_sync ? app.jobs.list().find((j) => j.key === 'exness_sync') || null : null;
    ok(ctx.res, s);
  });

  route('POST', '/api/admin/integrations/exness/test', async (ctx) => {
    requireAdmin(app, ctx, 'integrations.read');
    if (!ex().configured) return notConfigured(ctx);
    limit(app, 'exness:test', 6, MIN);
    const r = await ex().test();
    ok(ctx.res, r, r.ok ? 'ok' : 'failed');
  });

  route('POST', '/api/admin/integrations/exness/dry-run', async (ctx) => {
    const me = requireAdmin(app, ctx, 'links.decide');
    if (!ex().configured) return notConfigured(ctx);
    const b = await body(ctx);
    const p = period(b);
    limit(app, 'exness:run', 10, 10 * MIN);
    try {
      const r = await ex().sync({ ...p, dryRun: true, actor: me, reason: 'admin_dry_run' });
      log(ctx, me, 'exness.dry_run', { ...p, would_credit: r.would_credit, cashback: r.cashback });
      ok(ctx.res, r);
    } catch (e) { runErr(ctx, e); }
  });

  route('POST', '/api/admin/integrations/exness/sync', async (ctx) => {
    const me = requireAdmin(app, ctx, 'affiliate.import'); // moves money unless dry run is on: root only
    if (!ex().configured) return notConfigured(ctx);
    const b = await body(ctx);
    const p = period(b);
    limit(app, 'exness:run', 10, 10 * MIN);
    const dryRun = ex().settings().dry_run;
    try {
      const r = await ex().sync({ ...p, dryRun, actor: me, reason: 'admin_sync' });
      // a live range that reaches the cursor (or starts the history) moves it forward
      const cur = ex().state().cursor;
      if (!dryRun && (!cur || (p.from <= addDays(cur, 1) && p.to > cur))) ex().saveState({ cursor: p.to });
      log(ctx, me, dryRun ? 'exness.dry_run' : 'exness.sync', { ...p, credited: r.credited, cashback: r.cashback });
      ok(ctx.res, r);
    } catch (e) { runErr(ctx, e); }
  });

  route('PUT', '/api/admin/integrations/exness/settings', async (ctx) => {
    const me = requireAdmin(app, ctx, 'affiliate.import'); // dry_run off / auto-approve / auto-detect change who gets money: root only
    const b = await body(ctx);
    const patch = {};
    for (const k of ['dry_run', 'auto_approve', 'auto_detect', 'start_date', 'sync_time', 'catch_up_days']) if (k in b) patch[k] = b[k];
    const r = ex().saveSettings(patch, me.id);
    if (r.errors) throw new HttpError(422, 'validation_failed', { errors: r.errors });
    log(ctx, me, 'exness.settings', { before: r.before, after: r.after });
    if (r.before.dry_run !== r.after.dry_run) app.notifier.admin(`Exness API: ${r.after.dry_run ? 'BẬT chế độ thử (không cộng tiền)' : 'TẮT chế độ thử: đồng bộ sẽ cộng tiền vào ví khách'} (${me.email}).`);
    ok(ctx.res, ex().status(), 'saved');
  });

  // "Khách Exness chưa có tài khoản web": clients under our partner account no BackComTrader user matched. The API
  // exposes no client e-mail, so an invitation can only go through the Exness partner area (contact sharing).
  route('GET', '/api/admin/integrations/exness/clients', (ctx) => {
    requireAdmin(app, ctx, 'links.read');
    ok(ctx.res, { items: ex().unmatchedClients(), total: ex().unmatchedCount(), last_detect: ex().state().last_detect || null });
  });
  route('GET', '/api/admin/integrations/exness/overview', async (ctx) => {
    requireAdmin(app, ctx, 'integrations.read');
    if (!ex().configured) return notConfigured(ctx);
    limit(app, 'exness:overview', 20, 10 * MIN);
    try { ok(ctx.res, await ex().overview()); } catch (e) { runErr(ctx, e); }
  });
  route('POST', '/api/admin/integrations/exness/detect', async (ctx) => {
    const me = requireAdmin(app, ctx, 'links.decide');
    if (!ex().configured) return notConfigured(ctx);
    limit(app, 'exness:detect', 4, 10 * MIN);
    try {
      const r = await ex().autoDetect();
      log(ctx, me, 'exness.detect', r);
      ok(ctx.res, r);
    } catch (e) { runErr(ctx, e); }
  });

  route('POST', '/api/admin/user-forex-exchanges/:id/exness-check', async (ctx) => {
    requireAdmin(app, ctx, 'links.decide');
    if (!ex().configured) return notConfigured(ctx);
    limit(app, 'exness:check', 30, MIN);
    const link = ex().linkRow(idParam(ctx));
    if (!link) return fail(ctx.res, 404, 'not_found');
    if (link.ex_slug !== 'exness') return fail(ctx.res, 422, 'not_exness');
    ok(ctx.res, await ex().verifyLink(link.id));
  });
}
