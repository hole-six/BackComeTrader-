import { body, iso, likeClause, limit, MIN, pageInfo, pageParams, requireAdmin } from '../lib/api.mjs';
import { HttpError, ok } from '../lib/http.mjs';
import { buildXlsx } from '../lib/tabular.mjs';
import { normalizeReport } from '../integrations/hub-report.mjs';

const clean = (value) => value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').trim();
const MAX_EXPORT = 10000;

export function registerFeedbackRoutes(route, app) {
  const { db } = app;
  const insert = db.prepare('INSERT INTO site_feedback (kind, message, contact, page, tab, locale, created_at) VALUES (?,?,?,?,?,?,?)');
  route('POST', '/api/hub/report', async (ctx) => {
    limit(app, 'site-feedback:' + ctx.ip, 5, 10 * MIN);
    const input = await body(ctx, 24 * 1024);
    if (typeof input?.message !== 'string' || !['bug', 'idea'].includes(input.kind)) throw new HttpError(422, 'invalid_feedback');
    const normalized = normalizeReport({ ...input, message: clean(input.message) });
    if (!normalized.ok) throw new HttpError(422, 'invalid_feedback');
    const { kind, message, contact, context } = normalized.value;
    let page = '';
    try {
      const url = new URL(context.url, app.config.appOrigin);
      if (url.origin === app.config.appOrigin) page = url.pathname;
    } catch { /* optional page */ }
    insert.run(kind, message, clean(contact), page, clean(context.tab), context.lang, app.now());
    ok(ctx.res, null, 'feedback_received', 201);
  });

  route('GET', '/api/admin/feedback', (ctx) => {
    requireAdmin(app, ctx, 'consult.read');
    const q = ctx.url.searchParams;
    const { page, perPage, offset } = pageParams(q);
    const search = (q.get('search') || '').trim().slice(0, 100);
    const filter = search ? likeClause(['message', 'contact', 'page'], search) : null;
    const where = filter ? ' WHERE ' + filter.sql : '';
    const args = filter?.args || [];
    const count = db.prepare('SELECT COUNT(*) AS n FROM site_feedback' + where).get(...args).n;
    const rows = db.prepare('SELECT * FROM site_feedback' + where + ' ORDER BY id DESC LIMIT ? OFFSET ?').all(...args, perPage, offset);
    ok(ctx.res, { feedback: rows.map((row) => ({ ...row, created_at: iso(row.created_at) })), pagination: pageInfo(count, page, perPage, rows.length) });
  });

  route('GET', '/api/admin/feedback/export', (ctx) => {
    const admin = requireAdmin(app, ctx, 'consult.read');
    const rows = db.prepare('SELECT * FROM site_feedback ORDER BY id DESC LIMIT ?').all(MAX_EXPORT);
    const sheet = [['ID', 'Date (UTC)', 'Type', 'Message', 'Contact', 'Page', 'Chart tab', 'Language']];
    for (const row of rows) sheet.push([row.id, iso(row.created_at), row.kind, row.message, row.contact, row.page, row.tab, row.locale]);
    const workbook = buildXlsx(sheet, 'BackComTrader feedback');
    app.audit.log(admin, 'feedback.export', { targetType: 'site_feedback', payload: { rows: rows.length }, ip: ctx.ip });
    ctx.res.writeHead(200, {
      'Cache-Control': 'no-store', 'Content-Length': workbook.length,
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="backcomtrader-feedback.xlsx"',
    });
    ctx.res.end(workbook);
  });
}
