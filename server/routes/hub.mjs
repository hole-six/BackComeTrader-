// Chart hub account features: background notifications (Web Push + Telegram) and settings sync. Signed-in users only,
// except the public VAPID key and the service worker's acknowledgement.
//   GET  /api/hub/push/vapid, /api/chart/push/vapid   {publicKey}                                   public
//   POST /api/hub/push/subscribe   {device, subscription?, lang, prefs?, price_alerts?, indicator_alerts?}  201 {device}
//        `subscription` registers this device; `prefs` (with the two lists) full-replaces the hub modal's choices.
//   POST /api/hub/push/unsubscribe {device?}         204 (this device off + the hub choices cleared: "nothing selected")
//   GET  /api/hub/push/prefs                         {prefs, price_alerts, indicator_alerts, devices, telegram}
//   GET  /api/hub/push/history?limit=&lang=          {items:[{t, title, body, url, type}]}
//   POST /api/hub/push/test {device, lang}           {sent}  one "alerts are on" push
//   POST /api/hub/push/ack {id}                      204     from /sw-hub.js: stops the repeats of that alert
//   GET  /api/chart/alerts                           {rules, hub, u}   chart rules (bc_chart_alerts_v1) + hub price lines
//   PUT  /api/chart/alerts {rules}                   {rules, u}        full replace (the client's list is the truth)
//   POST /api/chart/alerts/rule {id, level?, dir?, del?}  {ok}   drag / delete a line from the chart (either source)
//   POST /api/chart/alerts/ack {id}                  204     stops a repeating chart alert
//   GET  /api/chart/alerts/history                   {items}
//   GET|PUT /api/hub/sync, GET /api/hub/sync/versions?k=, POST /api/hub/sync/restore {k, id}   (server/integrations/hub-sync.mjs)
import { ok, fail, sendJson, HttpError } from '../lib/http.mjs';
import { requireUser, body, limit, MIN } from '../lib/api.mjs';
import { isLang, tplLang } from '../lib/langs.mjs';
import { HubPush, normalizePrefs } from '../integrations/hub-push.mjs';
import { HubSync } from '../integrations/hub-sync.mjs';
import { AlertEngine } from '../lib/hub-alerts.mjs';
import { Market } from '../lib/market/index.mjs';

export function registerHubRoutes(route, app) {
  const env = app.config.env || {};
  const market = app.market || (app.market = new Market({ db: app.db, fetchImpl: app.fetchImpl, now: app.now, log: app.log }));
  const push = app.hubPush = new HubPush({ db: app.db, now: app.now, fetchImpl: app.fetchImpl, log: app.log, env, origin: app.config.appOrigin, bot: app.bot, market, limiter: app.limiter });
  const sync = app.hubSync = new HubSync({ db: app.db, now: app.now });
  app.hubAlerts = new AlertEngine({ db: app.db, push, market, now: app.now, log: app.log, env, fetchImpl: app.fetchImpl, origin: app.config.appOrigin });
  // The engine runs in the API process when background jobs are on (JOBS != false; HUB_ALERTS=off disables it alone).
  // Never for an in-memory database (tests drive AlertEngine.tick() themselves). It stops itself once the DB is closed.
  if (app.config.jobs && env.HUB_ALERTS !== 'off' && app.config.dbPath !== ':memory:') app.hubAlerts.start();
  const noViewAs = (ctx) => { if (ctx.viewAs) throw new HttpError(403, 'view_as_read_only'); };
  const created = (res, data) => sendJson(res, 201, { success: true, message: null, data, ...data });
  const noContent = (res) => { res.writeHead(204); res.end(); };

  const vapid = (ctx) => {
    const publicKey = push.vapid().publicKey;
    sendJson(ctx.res, 200, { success: true, message: null, data: { publicKey }, publicKey }, { 'Cache-Control': 'public, max-age=300' });
  };
  route('GET', '/api/hub/push/vapid', vapid);
  route('GET', '/api/chart/push/vapid', vapid);

  route('POST', '/api/hub/push/subscribe', async (ctx) => {
    const u = requireUser(ctx);
    noViewAs(ctx);
    limit(app, `hubsub:${u.id}`, 30, MIN);
    const b = await body(ctx, 256 * 1024);
    const device = String(b.device || '');
    if (b.subscription) {
      const r = push.subscribe(u, { device, subscription: b.subscription, lang: b.lang, ua: ctx.ua });
      if (r.error) return fail(ctx.res, 422, r.error === 'device' ? 'Thiết bị không hợp lệ' : 'Đăng ký thông báo không hợp lệ', { [r.error]: ['invalid'] });
    }
    if ('prefs' in b || 'price_alerts' in b || 'indicator_alerts' in b) {
      const n = normalizePrefs(b);
      if (!n.ok) return fail(ctx.res, 422, n.error, { [n.error]: ['invalid'] });
      const r = push.setHubState(u, n.value);
      if (r.error) return fail(ctx.res, 422, `Mã chưa hỗ trợ cảnh báo: ${r.bad.join(', ')}`, { key: r.bad });
    }
    created(ctx.res, { device: device || null, devices: push.devices(u).length });
  });

  route('POST', '/api/hub/push/unsubscribe', async (ctx) => {
    const u = requireUser(ctx);
    noViewAs(ctx);
    const b = await body(ctx);
    push.unsubscribe(u, { device: b.device, endpoint: b.endpoint });
    if (b.keep !== true) push.clearHubState(u);
    noContent(ctx.res);
  });

  route('GET', '/api/hub/push/prefs', (ctx) => {
    const u = requireUser(ctx);
    ok(ctx.res, { ...push.hubState(u), devices: push.devices(u), telegram: Boolean(u.telegram_id && app.bot?.configured) });
  });

  route('GET', '/api/hub/push/history', (ctx) => {
    const u = requireUser(ctx);
    const q = ctx.url.searchParams;
    const lang = tplLang(q.get('lang'));
    const items = push.history(u, Number(q.get('limit')) || 50).map((r) => {
      const m = (r.langs && (r.langs[lang] || r.langs.vi)) || r;
      return { id: r.id, t: r.t, type: r.type, title: m.title, body: m.body || '', url: m.url || '', acked: r.acked, tg: r.tg };
    });
    sendJson(ctx.res, 200, { success: true, message: null, data: { items }, items });
  });

  route('POST', '/api/hub/push/test', async (ctx) => {
    const u = requireUser(ctx);
    noViewAs(ctx);
    limit(app, `hubtest:${u.id}`, 5, 10 * MIN);
    const b = await body(ctx);
    ok(ctx.res, await push.test(u, { device: b.device ? String(b.device) : null, lang: isLang(b.lang) ? tplLang(b.lang) : null }));
  });

  route('POST', '/api/hub/push/ack', async (ctx) => {
    limit(app, `huback:${ctx.ip}`, 120, MIN);
    const b = await body(ctx, 4096);
    push.ack(String(b.id || String(b.tag || '').split('#')[0]));
    noContent(ctx.res);
  });

  // ------------------------------------------------------------------------------------------ chart alerts
  const hubLines = (u) => push.hubState(u).price_alerts.map((r) => ({ id: r.id, key: r.coin, price: r.level, cond: r.dir, note: r.note }));
  route('GET', '/api/chart/alerts', (ctx) => {
    const u = requireUser(ctx);
    ok(ctx.res, { rules: push.chartRules(u), hub: hubLines(u), u: push.kv(`chartu:${u.id}`, 0), subscribed: push.devices(u).length > 0 });
  });
  route('PUT', '/api/chart/alerts', async (ctx) => {
    const u = requireUser(ctx);
    noViewAs(ctx);
    limit(app, `chartal:${u.id}`, 60, MIN);
    const b = await body(ctx, 256 * 1024);
    const r = push.putChartRules(u, b.rules);
    if (r.error) return fail(ctx.res, 422, r.error, { [r.error]: [r.key || 'invalid'] }, r.key ? { key: r.key } : null);
    ok(ctx.res, { ...r, hub: hubLines(u) });
  });
  route('POST', '/api/chart/alerts/rule', async (ctx) => {
    const u = requireUser(ctx);
    noViewAs(ctx);
    const b = await body(ctx);
    const r = push.editRule(u, b.id, { level: b.level, dir: b.dir, del: b.del === true });
    if (r.error) return fail(ctx.res, r.error === 'not_found' ? 404 : 422, r.error);
    ok(ctx.res, { rules: push.chartRules(u), hub: hubLines(u) });
  });
  route('POST', '/api/chart/alerts/ack', async (ctx) => {
    const u = requireUser(ctx);
    const b = await body(ctx);
    app.db.prepare("UPDATE hub_alert_rules SET active = 0, updated_at = ? WHERE id = ? AND user_id = ? AND src = 'chart'").run(app.now(), String(b.id || ''), u.id);
    noContent(ctx.res);
  });
  route('GET', '/api/chart/alerts/history', (ctx) => {
    const u = requireUser(ctx);
    ok(ctx.res, { items: push.history(u, Number(ctx.url.searchParams.get('limit')) || 50).filter((r) => r.type === 'price').map((r) => ({ id: r.id, firedAt: r.t, title: r.title, body: r.body, url: r.url })) });
  });

  // ------------------------------------------------------------------------------------------ settings sync
  route('GET', '/api/hub/sync', (ctx) => {
    const u = requireUser(ctx);
    ok(ctx.res, sync.get(u, Number(ctx.url.searchParams.get('since')) || 0));
  });
  route('PUT', '/api/hub/sync', async (ctx) => {
    const u = requireUser(ctx);
    noViewAs(ctx);
    limit(app, `hubsync:${u.id}`, 60, MIN);
    const b = await body(ctx, 4 * 1024 * 1024);
    let r;
    try { r = sync.put(u, b); } catch (e) { if (e.quota) return fail(ctx.res, 413, 'sync_quota'); throw e; }
    if (r.error) return fail(ctx.res, 422, r.error, { [r.key || r.error]: [r.error] });
    ok(ctx.res, r);
  });
  route('GET', '/api/hub/sync/versions', (ctx) => {
    const u = requireUser(ctx);
    ok(ctx.res, sync.versions(u, ctx.url.searchParams.get('k') || null));
  });
  route('POST', '/api/hub/sync/restore', async (ctx) => {
    const u = requireUser(ctx);
    noViewAs(ctx);
    const b = await body(ctx);
    const r = sync.restore(u, { k: b.k ? String(b.k) : null, id: b.id });
    if (r.error) return fail(ctx.res, 404, r.error);
    ok(ctx.res, r);
  });
}
