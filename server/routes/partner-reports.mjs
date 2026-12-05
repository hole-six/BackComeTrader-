// XM / Vantage automation routes (server/integrations/partner-postback.mjs, report-inbox.mjs). All dormant until keys.
//   GET|POST /api/partner/postback/:broker/:token        broker webhook / S2S postback (404 unless the token matches)
//   GET  /api/user/partner/links                         the user's personal XM / Vantage links (sub-ID = referral code),
//                                                        empty until XM_SUBID_PARAM / VANTAGE_SUBID_PARAM are set
//   GET  /api/admin/partner/status                       postback + inbox status (never the keys)
//   PUT  /api/admin/partner/settings                     {xm: {auto_approve}, vantage: {auto_approve}} (default OFF)
//   GET  /api/admin/partner/postbacks?broker=&status=    received postbacks (status=unmatched: clients to invite)
//   POST /api/admin/partner/postbacks/rematch            re-match unmatched postbacks (after new sign-ups)
//   GET  /api/admin/partner/inbox?status=                report files that arrived by e-mail
//   GET  /api/admin/partner/inbox/:id/preview?exchange_id=&from=&to=   dry-run preview + `bound` for the root code
//   POST /api/admin/partner/inbox/:id/import {email_code, exchange_id?, import_time_from?, import_time_to?}   root admin
//   POST /api/admin/partner/inbox/:id/dismiss
//   POST /api/admin/partner/inbox/poll                   read the mailbox now
// The import code is requested with the existing POST /api/admin/affiliate/import-code {bound} (same purpose, same bound).
import { HttpError, ok, readBody } from '../lib/http.mjs';
import { requireAdmin, requireUser, body, str, int, idParam, limit, MIN, dateStr } from '../lib/api.mjs';
import { BROKERS } from '../integrations/partner-brokers.mjs';

export function registerPartnerReportRoutes(route, app) {
  const { postbacks, reportInbox: inbox, codes, audit, notifier } = app;
  const log = (ctx, actor, action, targetType, targetId, payload) => audit.log(actor, action, { targetType, targetId, payload, ip: ctx.ip });
  app.csrfExemptPrefixes.push('/api/partner/postback');

  // ============================================================================================== broker -> us
  const postback = async (ctx) => {
    const broker = String(ctx.params.broker || '').toLowerCase();
    if (!BROKERS[broker] || !postbacks.authorized(broker, ctx.params.token)) throw new HttpError(404, 'not_found');
    limit(app, `postback:${broker}:${ctx.ip}`, 300, MIN);
    const params = Object.fromEntries(ctx.url.searchParams);
    if (ctx.req.method === 'POST') {
      const type = String(ctx.req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      const text = await readBody(ctx.req, 64 * 1024);
      if (type === 'application/json') {
        let j = null;
        try { j = JSON.parse(text); } catch { throw new HttpError(400, 'badJson'); }
        const obj = Array.isArray(j) ? j[0] : j;
        // webhook envelopes: {event, data: {...}} / {type, payload: {...}}
        if (obj && typeof obj === 'object') {
          for (const [k, v] of Object.entries(obj)) {
            if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(params, v);
            else params[k] = v;
          }
        }
      } else if (text) for (const [k, v] of new URLSearchParams(text)) params[k] = v;
    }
    const r = postbacks.handle(broker, params, { ip: ctx.ip });
    ctx.res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    ctx.res.end(r.duplicate ? 'OK duplicate' : 'OK');
  };
  route('GET', '/api/partner/postback/:broker/:token', postback);
  route('POST', '/api/partner/postback/:broker/:token', postback);

  // ============================================================================================== user
  route('GET', '/api/user/partner/links', (ctx) => {
    const u = requireUser(ctx);
    ok(ctx.res, Object.keys(BROKERS).map((b) => ({ broker: b, name: BROKERS[b].name, link: postbacks.linkFor(b, u), sub_id: postbacks.subIdParam(b) ? u.referral_code : null }))
      .filter((x) => x.link));
  });

  // ============================================================================================== admin
  route('GET', '/api/admin/partner/status', (ctx) => {
    requireAdmin(app, ctx, 'integrations.read');
    ok(ctx.res, { postbacks: postbacks.status(), inbox: inbox.status(), settings: postbacks.settings(),
      reports: Object.fromEntries(Object.entries(BROKERS).map(([k, b]) => [k, b.report])) });
  });
  route('PUT', '/api/admin/partner/settings', async (ctx) => {
    const me = requireAdmin(app, ctx, 'settings.write');
    const b = await body(ctx);
    const next = postbacks.saveSettings(b, me.id);
    log(ctx, me, 'partner.settings', 'setting', null, next);
    ok(ctx.res, next, 'saved');
  });
  route('GET', '/api/admin/partner/postbacks', (ctx) => {
    requireAdmin(app, ctx, 'links.read');
    const q = ctx.url.searchParams;
    ok(ctx.res, postbacks.list({ broker: str(q.get('broker')) || null, status: str(q.get('status')) || null, limit: int(q.get('limit'), 200) }));
  });
  route('POST', '/api/admin/partner/postbacks/rematch', (ctx) => {
    const me = requireAdmin(app, ctx, 'links.decide');
    const r = postbacks.rematch({ broker: str(ctx.url.searchParams.get('broker')) || null });
    log(ctx, me, 'partner.rematch', 'partner_postbacks', null, r);
    ok(ctx.res, r);
  });

  const overrides = (src) => ({ exchangeId: int(src.exchange_id) || null, from: dateStr(src.import_time_from ?? src.from) || null, to: dateStr(src.import_time_to ?? src.to) || null });
  route('GET', '/api/admin/partner/inbox', (ctx) => {
    requireAdmin(app, ctx, 'affiliate.read');
    ok(ctx.res, inbox.list({ status: str(ctx.url.searchParams.get('status')) || null }));
  });
  route('GET', '/api/admin/partner/inbox/:id/preview', (ctx) => {
    requireAdmin(app, ctx, 'affiliate.read');
    ok(ctx.res, inbox.preview(idParam(ctx), overrides(Object.fromEntries(ctx.url.searchParams))));
  });
  route('POST', '/api/admin/partner/inbox/:id/import', async (ctx) => {
    const me = requireAdmin(app, ctx, 'affiliate.import');
    const id = idParam(ctx);
    const b = await body(ctx);
    const o = overrides(b);
    const pv = inbox.preview(id, o);
    if (!pv.bound.rows) throw new HttpError(422, 'nothing_to_import');
    codes.consume(me.id, 'affiliate_import', str(b.email_code), { bound: pv.bound });
    const result = inbox.import(id, { actor: me, overrides: o });
    log(ctx, me, 'affiliate.import', 'affiliate_import', result.import_id, { inbox_id: id, exchange_id: pv.exchange.id, period: `${pv.period.from}~${pv.period.to}`,
      imported: result.imported, credited: result.wallet_credited, duplicate_period: result.duplicate_period, failed: result.failed });
    notifier.admin(`Nhập báo cáo từ hộp thư #${id} (${pv.exchange.name}): ${result.imported} dòng, cộng ${result.wallet_credited} USDT cho ${result.users_credited} khách`);
    ok(ctx.res, result, 'imported');
  });
  route('POST', '/api/admin/partner/inbox/:id/dismiss', (ctx) => {
    const me = requireAdmin(app, ctx, 'affiliate.write');
    const id = idParam(ctx);
    inbox.dismiss(id);
    log(ctx, me, 'partner.inbox_dismiss', 'report_inbox_item', id, null);
    ok(ctx.res, { id }, 'dismissed');
  });
  route('POST', '/api/admin/partner/inbox/poll', async (ctx) => {
    requireAdmin(app, ctx, 'affiliate.read');
    if (!inbox.configured) throw new HttpError(409, 'not_configured');
    limit(app, 'inbox-poll', 6, 10 * MIN);
    ok(ctx.res, await inbox.poll());
  });
}
