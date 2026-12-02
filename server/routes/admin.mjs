// Admin-only endpoints. POST /api/admin/notify: e-mail one user or every user (admin session required).
import { ok, fail, readJson } from '../lib/http.mjs';
import { isReservedEmail } from '../lib/roles.mjs';

const ALLOWED = ['generic', 'rebate-credited', 'withdrawal-status'];
const MAX_BROADCAST = 2000; // Gmail SMTP sends about 500-2000 mails/day; larger lists need a bulk provider.

export function registerAdminRoutes(route, app) {
  const { users, mailer } = app;

  route('POST', '/api/admin/notify', async (ctx) => {
    const me = ctx.user();
    if (!me) return fail(ctx.res, 401, 'unauthenticated');
    if (!users.isAdmin(me)) return fail(ctx.res, 403, 'forbidden');
    const b = await readJson(ctx.req);
    if (!b || typeof b !== 'object' || Array.isArray(b)) return fail(ctx.res, 400, 'badBody');
    if (!mailer.configured) return fail(ctx.res, 503, 'mail_not_configured');

    const template = b.template || 'generic';
    const errors = {};
    if (!ALLOWED.includes(template)) errors.template = ['invalid'];
    const data = b.data && typeof b.data === 'object' && !Array.isArray(b.data) ? { ...b.data } : {};
    if (template === 'generic') {
      data.subject = typeof b.subject === 'string' ? b.subject.trim() : '';
      data.body = typeof b.body === 'string' ? b.body.trim() : '';
      if (b.title) data.title = String(b.title).slice(0, 200);
      if (b.ctaUrl) data.ctaUrl = String(b.ctaUrl);
      if (b.ctaLabel) data.ctaLabel = String(b.ctaLabel).slice(0, 60);
      if (!data.subject || data.subject.length > 200) errors.subject = ['invalid'];
      if (!data.body || data.body.length > 10_000) errors.body = ['invalid'];
      if (data.ctaUrl && !/^https?:\/\//i.test(data.ctaUrl)) errors.ctaUrl = ['invalid'];
    } else if (data.amount == null) {
      errors.amount = ['required'];
    }
    const locale = b.locale === 'vi' || b.locale === 'en' ? b.locale : null;

    let targets;
    if (b.to === 'all') {
      targets = users.allNotifiable();
      if (targets.length > MAX_BROADCAST) errors.to = ['too_many_recipients'];
    } else if (typeof b.to === 'number' || (typeof b.to === 'string' && b.to.trim())) {
      const u = typeof b.to === 'number' ? users.byId(b.to) : users.byEmail(b.to);
      if (!u || isReservedEmail(u.email)) return fail(ctx.res, 404, 'user_not_found', { to: ['not_found'] }); // the local admin has no mailbox
      targets = [u];
    } else {
      errors.to = ['required'];
    }
    if (Object.keys(errors).length) return fail(ctx.res, 422, 'validation_failed', errors);

    let queued = 0;
    for (const u of targets) {
      mailer.send(template, { to: u.email, locale: locale || u.locale, data: { ...data, name: u.name } });
      queued++;
    }
    ok(ctx.res, { queued }, 'queued', 202);
  });
}
