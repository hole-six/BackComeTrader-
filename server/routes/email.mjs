// Customer e-mail system routes (owner request 2026-12-04). Admin screens: assets/js/admin/screens/email.js.
//
// Public (the signed token is the authorisation; CSRF-exempt because Gmail's one-click POST carries no Origin):
//   GET  /api/mail/unsubscribe?t=…      small branded page: confirm, or turn every category off, link to Settings
//   POST /api/mail/unsubscribe?t=…      RFC 8058 one-click (body List-Unsubscribe=One-Click) or the page's form
//                                       (action=unsubscribe | all | resubscribe)
// Admin (permission broadcast.send; 401 without a session, 403 without the permission):
//   GET  /api/admin/email/overview                  smtp + pacing snapshot (caps, sent today, queue, pause, ETA)
//   PUT  /api/admin/email/pacing                    edit pacing (setting email.pacing)
//   POST /api/admin/email/pacing/resume             lift an auto-pause
//   GET  /api/admin/email/automations               every automation: on/off, text, defaults, counts
//   PUT  /api/admin/email/automations/:key          {enabled?, subject_vi?, subject_en?, intro_vi?, intro_en?}
//   GET  /api/admin/email/automations/:key/preview  ?locale= -> {subject, html}
//   POST /api/admin/email/automations/:key/test     {locale} -> sample to the admin's own address (owner's for the local admin)
//   POST /api/admin/email/automations/run           run one pass now (enabled automations only; still paced)
//   GET  /api/admin/email/campaigns                 list with counts + ETA
//   GET  /api/admin/email/campaigns/:id
//   POST /api/admin/email/campaigns                 create {…content, segment, locale, send: draft|now|schedule, scheduled_at}
//   PUT  /api/admin/email/campaigns/:id             edit a draft / scheduled campaign
//   POST /api/admin/email/campaigns/:id/send        {when: 'now' | ISO}
//   POST /api/admin/email/campaigns/:id/cancel      cancel the part not sent yet
//   DELETE /api/admin/email/campaigns/:id           draft / cancelled only
//   POST /api/admin/email/segment-count             {segment, locale} -> {recipients, opted_out, unmatched, eta_at}
//   POST /api/admin/email/preview                   {subject, body, image_url, cta_label, cta_url, locale} -> {subject, html, size_bytes}
//   POST /api/admin/email/test                      same body -> test mail to the admin's own address
//   POST /api/admin/announcements/:id/email         {segment, locale, when: now|starts_at} -> campaign from an announcement
import { ok, fail, HttpError, readBody } from '../lib/http.mjs';
import { requireAdmin, body, iso, toMs, idParam, limit, MIN } from '../lib/api.mjs';
import { render, esc, CATEGORY_LABEL } from '../mail/templates.mjs';
import { readUnsubToken, unsubscribe, prefsOf, CATEGORIES } from '../mail/prefs.mjs';
import { cleanPacing, pacingDefaults } from '../mail/pacing.mjs';
import { AUTOMATIONS, AUTOMATION_KEYS } from '../mail/lifecycle.mjs';
import { cleanSegment, cleanContent, resolveSegment, CATEGORY } from '../mail/campaigns.mjs';
import { OWNER_EMAIL, isReservedEmail } from '../lib/roles.mjs';

const PERM = 'broadcast.send';

export function registerEmailRoutes(route, app) {
  const { db, mailer, audit, config } = app;
  const origin = config.appOrigin;
  const P = (s) => db.prepare(s);
  const log = (ctx, me, action, type, id, payload) => audit.log(me, action, { targetType: type, targetId: id, payload, ip: ctx.ip });
  app.csrfExemptPrefixes.push('/api/mail/unsubscribe');

  // ============================================================================================== unsubscribe
  const page = (res, status, L, title, html) => {
    const t = L === 'en';
    const doc = `<!doctype html><html lang="${t ? 'en' : 'vi'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)} · BackComTrader</title><style>
body{margin:0;background:#0B0B0C;color:#F7F6F2;font:16px/1.55 'Be Vietnam Pro','Segoe UI',Roboto,Arial,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
.c{max-width:480px;width:100%;background:#141416;border:1px solid #26262A;border-top:3px solid #FFC72C;border-radius:16px;padding:28px 24px}
.w{font-weight:800;font-size:20px;margin:0 0 18px}.w span{color:#FFC72C}h1{font-size:21px;margin:0 0 10px}p{color:#B8B6AF;margin:0 0 14px}
button,a.b{display:inline-block;font:inherit;font-weight:700;border-radius:12px;padding:12px 18px;margin:6px 8px 0 0;cursor:pointer;text-decoration:none;border:1px solid #8A6A12}
.p{background:#FFC72C;color:#121110}.s{background:transparent;color:#F7F6F2;border-color:#26262A}a{color:#FFC72C}small{color:#8A8880}
</style></head><body><main class="c"><p class="w">BackCom<span>Trader</span></p>${html}</main></body></html>`;
    res.writeHead(status, {
      'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(doc),
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    });
    res.end(doc);
  };
  const prefsLink = (u) => `${origin}${u.locale === 'en' ? '/app' : '/vi/app'}/settings/emails`;
  const tokenUser = (ctx) => {
    const tok = readUnsubToken(app.keys.unsub, ctx.url.searchParams.get('t'));
    const u = tok && app.users.byId(tok.userId);
    return u ? { tok, u, L: u.locale === 'en' ? 'en' : 'vi' } : null;
  };
  const invalid = (ctx) => page(ctx.res, 400, 'vi', 'Liên kết không hợp lệ', `<h1>Liên kết không hợp lệ</h1><p>Liên kết huỷ nhận email đã hỏng hoặc bị cắt. Bạn có thể tắt email trong ứng dụng: Cài đặt → Email.</p><p><small>Invalid unsubscribe link. Turn e-mails off in the app: Settings → Email.</small></p><a class="b p" href="${esc(origin)}/vi/app/settings/emails">Cài đặt email</a>`);

  route('GET', '/api/mail/unsubscribe', (ctx) => {
    const x = tokenUser(ctx);
    if (!x) return invalid(ctx);
    const { tok, u, L } = x;
    const cat = tok.category === 'all' ? (L === 'en' ? 'all BackComTrader notification e-mails' : 'mọi email thông báo của BackComTrader') : `"${CATEGORY_LABEL[L][tok.category]}"`;
    const done = tok.category !== 'all' && !prefsOf(u).categories[tok.category];
    const action = `?t=${encodeURIComponent(ctx.url.searchParams.get('t'))}`;
    page(ctx.res, 200, L, L === 'en' ? 'Unsubscribe' : 'Huỷ nhận email', L === 'en'
      ? `<h1>${done ? 'You are unsubscribed' : 'Unsubscribe?'}</h1><p>${done ? `You no longer receive ${esc(cat)} e-mails at ${esc(u.email)}.` : `Stop ${esc(cat)} e-mails to ${esc(u.email)}? Account e-mails (verification, security, withdrawals) are always sent.`}</p>
<form method="post" action="${esc(action)}">${done ? '' : '<button class="p" name="action" value="unsubscribe">Unsubscribe</button>'}<button class="s" name="action" value="all">Stop all notification e-mails</button></form>
<p style="margin-top:16px"><a href="${esc(prefsLink(u))}">Choose e-mail types in Settings</a></p>`
      : `<h1>${done ? 'Đã huỷ nhận' : 'Huỷ nhận email?'}</h1><p>${done ? `Bạn sẽ không nhận email ${esc(cat)} tại ${esc(u.email)} nữa.` : `Ngừng gửi email ${esc(cat)} tới ${esc(u.email)}? Email tài khoản (xác minh, bảo mật, rút tiền) vẫn luôn được gửi.`}</p>
<form method="post" action="${esc(action)}">${done ? '' : '<button class="p" name="action" value="unsubscribe">Huỷ nhận</button>'}<button class="s" name="action" value="all">Ngừng mọi email thông báo</button></form>
<p style="margin-top:16px"><a href="${esc(prefsLink(u))}">Chọn loại email trong Cài đặt</a></p>`);
  });

  route('POST', '/api/mail/unsubscribe', async (ctx) => {
    limit(app, `unsub:${ctx.ip}`, 60, 10 * MIN);
    const x = tokenUser(ctx);
    const raw = await readBody(ctx.req, 4096).catch(() => '');
    const form = new URLSearchParams(raw);
    const oneClick = form.get('List-Unsubscribe') === 'One-Click';
    if (!x) return oneClick ? fail(ctx.res, 400, 'invalid_token') : invalid(ctx);
    const { tok, u, L } = x;
    const act = oneClick ? 'unsubscribe' : String(form.get('action') || 'unsubscribe');
    const meta = { campaignId: tok.campaignId, automation: tok.automation, source: oneClick ? 'one_click' : 'link' };
    if (act === 'resubscribe') {
      const cats = (() => { try { return JSON.parse(u.email_categories || '{}') || {}; } catch { return {}; } })();
      for (const k of tok.category === 'all' ? CATEGORIES : [tok.category]) cats[k] = true;
      P('UPDATE users SET email_categories = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(cats), app.now(), u.id);
    } else {
      unsubscribe(app, u.id, act === 'all' ? 'all' : tok.category, meta);
    }
    if (oneClick) return ok(ctx.res, { unsubscribed: true });
    const back = `?t=${encodeURIComponent(ctx.url.searchParams.get('t'))}`;
    page(ctx.res, 200, L, L === 'en' ? 'Saved' : 'Đã lưu', act === 'resubscribe'
      ? (L === 'en' ? '<h1>Subscribed again</h1><p>Thanks! You will receive these e-mails again.</p>' : '<h1>Đã đăng ký lại</h1><p>Cảm ơn bạn! Bạn sẽ nhận lại loại email này.</p>')
      : (L === 'en'
        ? `<h1>You are unsubscribed</h1><p>${act === 'all' ? 'You will not receive notification e-mails from BackComTrader any more.' : 'You will not receive this type of e-mail any more.'} Account and security e-mails are still sent.</p><form method="post" action="${esc(back)}"><button class="s" name="action" value="resubscribe">Undo</button></form><p style="margin-top:16px"><a href="${esc(prefsLink(u))}">E-mail settings</a></p>`
        : `<h1>Đã huỷ nhận</h1><p>${act === 'all' ? 'Bạn sẽ không nhận email thông báo từ BackComTrader nữa.' : 'Bạn sẽ không nhận loại email này nữa.'} Email tài khoản và bảo mật vẫn được gửi.</p><form method="post" action="${esc(back)}"><button class="s" name="action" value="resubscribe">Hoàn tác</button></form><p style="margin-top:16px"><a href="${esc(prefsLink(u))}">Cài đặt email</a></p>`));
  });

  // ============================================================================================== admin: pacing
  const pacer = () => mailer.pacer;
  const overview = () => ({
    smtp: { configured: mailer.configured, host: config.smtp.host, from: config.smtp.from || config.smtp.user || null },
    pacing: pacer() ? pacer().snapshot() : null,
  });
  route('GET', '/api/admin/email/overview', (ctx) => { requireAdmin(app, ctx, PERM); ok(ctx.res, overview()); });
  route('PUT', '/api/admin/email/pacing', async (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const b = await body(ctx);
    const base = { ...pacingDefaults(config.mail), ...(app.settings.get('email.pacing') || {}) };
    const { value, errors } = cleanPacing(b, base);
    if (Object.keys(errors).length) throw new HttpError(422, 'validation_failed', { errors });
    app.settings.set('email.pacing', value, me.id);
    log(ctx, me, 'email.pacing', 'setting', 'email.pacing', value);
    ok(ctx.res, pacer().snapshot(), 'updated');
  });
  route('POST', '/api/admin/email/pacing/resume', (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    pacer().resume();
    log(ctx, me, 'email.resume', 'setting', 'email.pacing', null);
    mailer.kick();
    ok(ctx.res, pacer().snapshot(), 'resumed');
  });

  // ============================================================================================== admin: automations
  const autoKey = (ctx) => {
    const k = ctx.params.key;
    if (!AUTOMATION_KEYS.includes(k)) throw new HttpError(404, 'not_found');
    return AUTOMATIONS.find((a) => a.key === k);
  };
  const lastRun = () => P(`SELECT started_at FROM job_runs WHERE job = 'email_lifecycle' ORDER BY id DESC LIMIT 1`).get()?.started_at;
  route('GET', '/api/admin/email/automations', (ctx) => {
    requireAdmin(app, ctx, PERM);
    const last = lastRun();
    ok(ctx.res, { automations: app.lifecycle.list(), job: { last_run_at: iso(last), next_at: iso(app.jobs?.nextAt('email_lifecycle', last)) } });
  });
  route('PUT', '/api/admin/email/automations/:key', async (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const a = autoKey(ctx);
    const b = await body(ctx);
    if ('enabled' in b && typeof b.enabled !== 'boolean') throw new HttpError(422, 'validation_failed', { errors: { enabled: ['invalid'] } });
    for (const f of ['subject_vi', 'subject_en', 'intro_vi', 'intro_en']) {
      if (f in b && b[f] != null && typeof b[f] !== 'string') throw new HttpError(422, 'validation_failed', { errors: { [f]: ['invalid'] } });
      if (f.startsWith('subject') && typeof b[f] === 'string' && b[f].length > 200) throw new HttpError(422, 'validation_failed', { errors: { [f]: ['too_long'] } });
    }
    app.lifecycle.setConfig(a.key, b, me.id);
    log(ctx, me, 'email.automation', 'automation', a.key, { enabled: b.enabled, edited: Object.keys(b).filter((k) => k !== 'enabled') });
    ok(ctx.res, app.lifecycle.list().find((x) => x.key === a.key), 'updated');
  });
  const renderAuto = (a, L, name) => render(a.template, {
    locale: L, origin, data: { name, ...app.lifecycle.sample(a.key, L), _category: a.category },
    ...(a.category === 'transactional' ? {} : { unsubscribeUrl: `${origin}/api/mail/unsubscribe?t=preview`, prefsUrl: `${origin}${L === 'en' ? '/app' : '/vi/app'}/settings/emails` }),
  });
  route('GET', '/api/admin/email/automations/:key/preview', (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const a = autoKey(ctx);
    const L = ctx.url.searchParams.get('locale') === 'en' ? 'en' : 'vi';
    const m = renderAuto(a, L, me.name || 'Minh');
    ok(ctx.res, { subject: m.subject, html: m.html, size_bytes: Buffer.byteLength(m.html) });
  });
  const testTo = (me) => (isReservedEmail(me.email) ? OWNER_EMAIL : me.email);
  route('POST', '/api/admin/email/automations/:key/test', async (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const a = autoKey(ctx);
    const b = await body(ctx).catch(() => ({}));
    const L = b.locale === 'en' ? 'en' : 'vi';
    if (!mailer.configured) throw new HttpError(503, 'mail_not_configured');
    limit(app, `email-test:${me.id}`, 20, 60 * MIN);
    const m = renderAuto(a, L, me.name);
    const to = testTo(me);
    mailer.enqueue({ to, subject: `[TEST] ${m.subject}`, html: m.html, text: m.text, template: a.template });
    log(ctx, me, 'email.automation.test', 'automation', a.key, { to, locale: L });
    ok(ctx.res, { to }, 'queued');
  });
  route('POST', '/api/admin/email/automations/run', (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    limit(app, `email-run:${me.id}`, 10, 60 * MIN);
    const r = app.lifecycle.run();
    log(ctx, me, 'email.automation.run', 'automation', null, r);
    ok(ctx.res, r);
  });

  // ============================================================================================== admin: campaigns
  const segOf = (c) => { try { return JSON.parse(c.segment); } catch { return { type: 'all' }; } };
  const shape = (c, full = false) => ({
    id: c.id, name: c.name, subject: c.subject, status: c.status, segment: segOf(c), locale: c.locale,
    scheduled_at: iso(c.scheduled_at), started_at: iso(c.started_at), finished_at: iso(c.finished_at), created_at: iso(c.created_at), updated_at: iso(c.updated_at),
    announcement_id: c.announcement_id, opted_out: c.opted_out, counts: app.campaigns.counts(c.id),
    eta_at: c.status === 'sending' ? iso(app.campaigns.eta(c.id)) : null,
    ...(full ? { body: c.body, image_url: c.image_url, cta_label: c.cta_label, cta_url: c.cta_url } : {}),
  });
  const getC = (ctx) => {
    const c = app.campaigns.get(idParam(ctx));
    if (!c) throw new HttpError(404, 'not_found');
    return c;
  };
  /** 'now' -> now; ISO / ms -> that time (must not be in the past by more than a minute). */
  const whenOf = (v) => {
    if (v == null || v === 'now') return app.now();
    const ms = toMs(v);
    if (ms == null || ms < app.now() - MIN) throw new HttpError(422, 'validation_failed', { errors: { scheduled_at: ['invalid'] } });
    return ms;
  };

  route('GET', '/api/admin/email/campaigns', (ctx) => {
    requireAdmin(app, ctx, PERM);
    ok(ctx.res, { campaigns: P('SELECT * FROM email_campaigns ORDER BY id DESC LIMIT 200').all().map((c) => shape(c)) });
  });
  route('GET', '/api/admin/email/campaigns/:id', (ctx) => { requireAdmin(app, ctx, PERM); ok(ctx.res, shape(getC(ctx), true)); });

  const schedule = (id, send, at) => {
    if (send === 'draft') return;
    const t = send === 'now' ? app.now() : whenOf(at);
    if (!mailer.configured) throw new HttpError(503, 'mail_not_configured');
    P(`UPDATE email_campaigns SET status = 'scheduled', scheduled_at = ?, updated_at = ? WHERE id = ?`).run(t, app.now(), id);
    if (t <= app.now()) app.campaigns.start(id);
  };
  route('POST', '/api/admin/email/campaigns', async (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const b = await body(ctx, 128 * 1024);
    const v = cleanContent(b);
    const seg = cleanSegment(b.segment);
    const send = ['draft', 'now', 'schedule'].includes(b.send) ? b.send : 'draft';
    if (send !== 'draft') limit(app, `campaign:${me.id}`, 10, 60 * MIN);
    const t = app.now();
    const id = Number(P(`INSERT INTO email_campaigns (name, subject, body, image_url, cta_label, cta_url, segment, locale, status, created_by, updated_by, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?, 'draft', ?,?,?,?)`).run(v.name || v.subject, v.subject, v.body, v.image_url, v.cta_label, v.cta_url, JSON.stringify(seg), v.locale, me.id, me.id, t, t).lastInsertRowid);
    schedule(id, send, b.scheduled_at);
    log(ctx, me, 'email.campaign.create', 'email_campaign', id, { subject: v.subject, segment: seg.type, send });
    ok(ctx.res, shape(app.campaigns.get(id), true), 'created', 201);
  });
  route('PUT', '/api/admin/email/campaigns/:id', async (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const c = getC(ctx);
    if (!['draft', 'scheduled'].includes(c.status)) throw new HttpError(409, 'not_editable');
    const b = await body(ctx, 128 * 1024);
    const v = cleanContent(b, c);
    const seg = 'segment' in b ? cleanSegment(b.segment) : segOf(c);
    P(`UPDATE email_campaigns SET name = ?, subject = ?, body = ?, image_url = ?, cta_label = ?, cta_url = ?, segment = ?, locale = ?, updated_by = ?, updated_at = ? WHERE id = ?`)
      .run(v.name || v.subject, v.subject, v.body, v.image_url, v.cta_label, v.cta_url, JSON.stringify(seg), v.locale, me.id, app.now(), c.id);
    if (b.send === 'draft' && c.status === 'scheduled') P(`UPDATE email_campaigns SET status = 'draft', scheduled_at = NULL WHERE id = ?`).run(c.id);
    else if (b.send === 'now' || b.send === 'schedule') schedule(c.id, b.send, b.scheduled_at);
    log(ctx, me, 'email.campaign.update', 'email_campaign', c.id, { subject: v.subject, segment: seg.type, send: b.send || null });
    ok(ctx.res, shape(app.campaigns.get(c.id), true), 'updated');
  });
  route('POST', '/api/admin/email/campaigns/:id/send', async (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const c = getC(ctx);
    if (!['draft', 'scheduled'].includes(c.status)) throw new HttpError(409, 'invalid_transition');
    const b = await body(ctx).catch(() => ({}));
    limit(app, `campaign:${me.id}`, 10, 60 * MIN);
    schedule(c.id, !b.when || b.when === 'now' ? 'now' : 'schedule', b.when);
    log(ctx, me, 'email.campaign.send', 'email_campaign', c.id, { when: b.when || 'now' });
    ok(ctx.res, shape(app.campaigns.get(c.id), true), 'scheduled');
  });
  route('POST', '/api/admin/email/campaigns/:id/cancel', (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const c = getC(ctx);
    if (!['draft', 'scheduled', 'sending'].includes(c.status)) throw new HttpError(409, 'invalid_transition');
    app.campaigns.cancel(c.id);
    log(ctx, me, 'email.campaign.cancel', 'email_campaign', c.id, null);
    ok(ctx.res, shape(app.campaigns.get(c.id), true), 'cancelled');
  });
  route('DELETE', '/api/admin/email/campaigns/:id', (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const c = getC(ctx);
    if (!['draft', 'cancelled'].includes(c.status)) throw new HttpError(409, 'not_deletable');
    P('DELETE FROM email_campaigns WHERE id = ?').run(c.id);
    log(ctx, me, 'email.campaign.delete', 'email_campaign', c.id, { subject: c.subject });
    ok(ctx.res, null, 'deleted');
  });

  route('POST', '/api/admin/email/segment-count', async (ctx) => {
    requireAdmin(app, ctx, PERM);
    const b = await body(ctx, 128 * 1024);
    const seg = cleanSegment(b.segment);
    const locale = ['vi', 'en'].includes(b.locale) ? b.locale : '';
    const r = resolveSegment(db, seg, locale, app.now());
    const queued = pacer() ? pacer().queue().total_bulk : 0;
    ok(ctx.res, { recipients: r.users.length, opted_out: r.opted_out, unmatched: r.unmatched, eta_at: iso(pacer()?.eta(queued + r.users.length)) });
  });

  const renderCampaign = (b, me) => {
    const v = cleanContent(b);
    const L = b.locale === 'en' ? 'en' : 'vi';
    return render('campaign', {
      locale: L, origin, data: { name: me.name || (L === 'en' ? 'there' : 'bạn'), ...app.campaigns.mailData(v), _category: CATEGORY },
      unsubscribeUrl: `${origin}/api/mail/unsubscribe?t=preview`, prefsUrl: `${origin}${L === 'en' ? '/app' : '/vi/app'}/settings/emails`,
    });
  };
  route('POST', '/api/admin/email/preview', async (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const m = renderCampaign(await body(ctx, 128 * 1024), me);
    ok(ctx.res, { subject: m.subject, html: m.html, size_bytes: Buffer.byteLength(m.html) });
  });
  route('POST', '/api/admin/email/test', async (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const b = await body(ctx, 128 * 1024);
    if (!mailer.configured) throw new HttpError(503, 'mail_not_configured');
    limit(app, `email-test:${me.id}`, 20, 60 * MIN);
    const m = renderCampaign(b, me);
    const to = testTo(me);
    mailer.enqueue({ to, subject: `[TEST] ${m.subject}`, html: m.html, text: m.text, template: 'campaign' });
    log(ctx, me, 'email.campaign.test', 'email_campaign', null, { to, subject: m.subject });
    ok(ctx.res, { to }, 'queued');
  });

  // "Thông báo tổng" -> also e-mail it to a segment
  route('POST', '/api/admin/announcements/:id/email', async (ctx) => {
    const me = requireAdmin(app, ctx, PERM);
    const a = P('SELECT * FROM announcements WHERE id = ?').get(idParam(ctx));
    if (!a) return fail(ctx.res, 404, 'not_found');
    const b = await body(ctx, 128 * 1024);
    const seg = cleanSegment(b.segment);
    const locale = ['vi', 'en'].includes(b.locale) ? b.locale : '';
    const v = cleanContent({ subject: a.title, name: `Thông báo #${a.id}: ${a.title}`, body: a.body || a.title, image_url: a.image_url, cta_label: a.cta_label, cta_url: a.cta_url, locale });
    limit(app, `campaign:${me.id}`, 10, 60 * MIN);
    const t = app.now();
    const id = Number(P(`INSERT INTO email_campaigns (name, subject, body, image_url, cta_label, cta_url, segment, locale, status, announcement_id, created_by, updated_by, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?, 'draft', ?,?,?,?,?)`).run(v.name, v.subject, v.body, v.image_url, v.cta_label, v.cta_url, JSON.stringify(seg), locale, a.id, me.id, me.id, t, t).lastInsertRowid);
    const when = b.when === 'starts_at' && a.starts_at > t ? a.starts_at : t;
    schedule(id, when > t ? 'schedule' : 'now', when);
    log(ctx, me, 'email.campaign.announcement', 'email_campaign', id, { announcement_id: a.id, segment: seg.type });
    ok(ctx.res, { campaign: shape(app.campaigns.get(id), true) }, 'created', 201);
  });
}
