// App factory: wires config, SQLite, sessions, mailer, rate limiter and routes into one node:http request handler.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, extname, sep } from 'node:path';
import { randomBytes } from 'node:crypto';
import { openDb } from './lib/db.mjs';
import { deriveKey, sha256, unsign } from './lib/crypto.mjs';
import { HttpError, parseCookies, securityHeaders, sendJson, fail, checkOrigin, clientIp } from './lib/http.mjs';
import { Sessions } from './lib/sessions.mjs';
import { RateLimiter } from './lib/ratelimit.mjs';
import { Users } from './lib/users.mjs';
import { Jwks } from './lib/google.mjs';
import { Mailer } from './mail/sender.mjs';
import { registerAuthRoutes } from './routes/auth.mjs';
import { registerConsultRoutes } from './routes/consult.mjs';
import { registerFeedbackRoutes } from './routes/feedback.mjs';
import { registerAdminRoutes } from './routes/admin.mjs';
import { isLang } from './lib/langs.mjs';
import { registerUserRoutes } from './routes/user.mjs';
import { registerGuestSupportRoutes } from './routes/guest-support.mjs';
import { registerPublicRoutes } from './routes/public.mjs';
import { registerTwoFactorRoutes } from './routes/twofa.mjs';
import { registerAdminCoreRoutes } from './routes/admin-core.mjs';
import { registerAdminFinanceRoutes } from './routes/admin-finance.mjs';
import { registerAdminContentRoutes } from './routes/admin-content.mjs';
import { registerAdminOpsRoutes } from './routes/admin-ops.mjs';
import { Roles } from './lib/roles.mjs';
import { Settings } from './lib/settings.mjs';
import { Ledger } from './lib/ledger.mjs';
import { Audit } from './lib/audit.mjs';
import { Codes } from './lib/codes.mjs';
import { Storage } from './lib/storage.mjs';
import { Notifier } from './lib/notify.mjs';
import { Telegram, Turnstile } from './lib/telegram.mjs';
import { TelegramBot } from './lib/telegram-bot.mjs';
import { registerTelegramRoutes } from './routes/telegram.mjs';
import { registerBotEaRoutes } from './routes/bot-ea.mjs';
import { registerPartnerTrainingRoutes } from './routes/partner-training.mjs';
import { registerEditorialRoutes } from './routes/editorial.mjs';
import { registerIndicatorRoutes } from './routes/indicators.mjs';
import { registerAnnouncementRoutes } from './routes/announcements.mjs';
import { registerAiRoutes } from './routes/ai.mjs';
import { registerPwaPushRoutes } from './routes/pwa-push.mjs';
import { registerMarketRoutes } from './routes/market.mjs';
import { registerHubRoutes } from './routes/hub.mjs';
import { registerHubReplayRoutes } from './routes/hub-replay.mjs';
import { registerHubListRoutes } from './routes/hub-lists.mjs';
import { createHubData } from './lib/hubdata/index.mjs';
import { seedExchanges, hideUnsupported, seedDisplay, applyOwnerPartnerCodes, applyVantageLink } from './lib/seed.mjs';
import { createVenues } from './lib/supported.mjs';
import { Money } from './services/money.mjs';
import { Affiliate } from './services/affiliate.mjs';
import { Rewards } from './services/rewards.mjs';
import { createIntegrations } from './integrations/index.mjs';
import { Jobs } from './jobs.mjs';
import { ExnessSync } from './integrations/exness-sync.mjs';
import { XmCheck } from './integrations/xm-partner.mjs';
import { registerAdminExnessRoutes } from './routes/admin-exness.mjs';
import { registerAdminXmRoutes } from './routes/admin-xm.mjs';
import { registerAdminSheetsRoutes } from './routes/admin-sheets.mjs';
import { SheetsExport } from './services/sheets-export.mjs';
import { PartnerPostbacks } from './integrations/partner-postback.mjs';
import { ReportInbox } from './integrations/report-inbox.mjs';
import { registerPartnerReportRoutes } from './routes/partner-reports.mjs';
import { Pacer, pacingDefaults } from './mail/pacing.mjs';
import { ensurePrefsSchema, allowed as mailAllowed } from './mail/prefs.mjs';
import { Lifecycle } from './mail/lifecycle.mjs';
import { Campaigns } from './mail/campaigns.mjs';
import { registerEmailRoutes } from './routes/email.mjs';

export const VERSION = '2.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json',
};

/**
 * @param {object} o
 * @param {object} o.config            from lib/config.mjs (buildConfig/loadConfig)
 * @param {object} [o.mailTransport]   inject a fake nodemailer-like transport (tests)
 * @param {Function} [o.now]           clock (tests)
 * @param {Function} [o.fetchImpl]     fetch used for Google token/JWKS calls (tests)
 */
export function createApp({ config, mailTransport = null, now = Date.now, fetchImpl = globalThis.fetch, log = console, mailRetryDelays } = {}) {
  let secret = config.sessionSecret;
  if (!secret || secret.length < 32) {
    log.warn?.('[config] SESSION_SECRET is missing or shorter than 32 chars: using a random one for this run (sessions end on restart). Run `node server/setup.mjs`.');
    secret = randomBytes(48).toString('base64url');
  }
  const db = openDb(config.dbPath);
  const keys = {
    session: deriveKey(secret, 'session'),
    oauth: deriveKey(secret, 'oauth'),
    token: deriveKey(secret, 'token'),
    codes: deriveKey(secret, 'codes'),
    totp: deriveKey(secret, 'totp'),
    viewAs: deriveKey(secret, 'view-as'),
    access: deriveKey(secret, 'access'),
    unsub: deriveKey(secret, 'unsub'),
    sheets: deriveKey(secret, 'sheets'),
  };
  const limiter = new RateLimiter({ now });
  const sessions = new Sessions({ db, key: keys.session, accessKey: keys.access, secure: config.secureCookies, now, accessTtlMs: config.accessTtlMs, log });
  const roles = new Roles({ adminEmails: config.adminEmails, rootEmail: config.rootAdminEmail });
  const users = new Users({ db, tokenKey: keys.token, adminEmails: config.adminEmails, roles, now });
  users.sessions = sessions;
  const mailer = new Mailer({ db, config, transport: mailTransport, now, log, ...(mailRetryDelays ? { retryDelays: mailRetryDelays } : {}) });
  const jwks = new Jwks({ url: config.google.jwksUrl, fetchImpl, now });
  const startedAt = now();

  const tgc = config.telegram || {};
  const telegram = new Telegram({
    token: tgc.botToken, username: tgc.botUsername, adminChatId: tgc.adminChatId, webhookSecret: tgc.webhookSecret, apiBase: tgc.apiBase, fetchImpl, log,
  });
  const app = {
    version: VERSION, config, db, keys, limiter, sessions, users, mailer, jwks, now, fetchImpl, log, roles, telegram,
    settings: new Settings({ db, now }),
    ledger: new Ledger({ db, now }),
    audit: new Audit({ db, now }),
    codes: new Codes({ db, key: keys.codes, now }),
    storage: new Storage({ db, dir: config.uploadDir, now }),
    turnstile: new Turnstile({ secret: config.turnstile?.secret, siteKey: config.turnstile?.siteKey, fetchImpl }),
    venues: createVenues(config.supportedVenues),
    integrations: null,
  };
  app.integrations = createIntegrations({ env: config.env || {}, fetchImpl, now, venues: app.venues });
  app.csrfExempt = new Set();
  // Machine webhooks that authenticate themselves (Telegram: secret path + X-Telegram-Bot-Api-Secret-Token header).
  app.csrfExemptPrefixes = ['/api/telegram/webhook'];
  app.notifier = new Notifier({ db, mailer, telegram, now, log });
  app.notifier.adminEmails = config.adminEmails || []; // owner mail (sign-ups…) also goes to ADMIN_EMAILS
  app.bot = new TelegramBot(app);
  app.notifier.bot = app.bot;
  // permanently failed mail -> admin Telegram alert (at most 10 an hour)
  mailer.onFailed = (row, msg) => {
    if (limiter.hit('tg-alert:mail', 10, 3600_000).allowed) app.notifier.admin(`Mail #${row.id} gửi thất bại (${row.template || 'mail'} → ${String(row.to_addr).replace(/^(.{2})[^@]*/, '$1***')}): ${String(msg).slice(0, 200)}`);
  };
  // Customer e-mail system (server/mail/*): pacing of non-transactional mail, lifecycle automations, campaigns.
  ensurePrefsSchema(db);
  mailer.pacer = new Pacer({
    db, now,
    config: () => ({ ...pacingDefaults(config.mail), ...(app.settings.get('email.pacing') || {}) }),
    onPause: ({ until, reason, detail, hours }) => {
      const msg = `Email marketing/tự động TẠM DỪNG ${hours} giờ (${reason}${detail ? ': ' + detail : ''}) đến ${new Date(until).toISOString()}. Email giao dịch vẫn gửi chậm. Xem Admin → Chiến Dịch Email.`;
      app.notifier.admin(msg);
      app.notifier.ownerMail('[BackComTrader] Tạm dừng gửi email hàng loạt', msg, { ctaUrl: `${config.appOrigin}/admin/marketing/campaigns`, ctaLabel: 'Mở trang Email' });
    },
  });
  app.lifecycle = new Lifecycle(app);
  app.campaigns = new Campaigns(app);
  // last check before a bulk row leaves the outbox: still active, still opted in, trigger condition still true
  mailer.beforeSend = (row) => {
    if (!row.user_id) return true;
    const u = users.byId(row.user_id);
    if (!u) return false;
    if (row.category && row.category !== 'transactional' && !mailAllowed(u, row.category)) return false;
    if (row.automation) return app.lifecycle.stillValid(row.automation, u);
    if (row.campaign_id) return app.db.prepare(`SELECT status FROM email_campaigns WHERE id = ?`).get(row.campaign_id)?.status === 'sending';
    return true;
  };
  app.money = new Money(app);
  app.affiliate = new Affiliate(app);
  app.exness = new ExnessSync(app); // Exness Partnership API (dormant until exness-setup.mjs wrote the keys)
  app.sheets = new SheetsExport(app); // Google Sheets report (dormant until the owner uploads a service-account key)
  app.xm = new XmCheck(app); // XM Trader Verification API (dormant until xm-api-setup.mjs wrote the tokens)
  app.rewards = new Rewards(app);
  app.postbacks = new PartnerPostbacks(app); // XM / Vantage registration postbacks (dormant until <BROKER>_POSTBACK_TOKEN)
  app.reportInbox = new ReportInbox(app); // XM / Vantage report files by e-mail (dormant until REPORT_INBOX_*)
  seedExchanges(db, { now, venues: app.venues });
  hideUnsupported(db, { now, venues: app.venues });
  seedDisplay(db, { now }); // broker display fields (migration 0004) for rows that have none yet
  applyOwnerPartnerCodes(db, { now }); // owner XM / Vantage codes 2026-12-04: replaces only the old known values, once
  applyVantageLink(db, { now }); // owner 2026-12-10: Vantage signup page moved; old link only

  const routes = new Map(); // exact path -> {METHOD: handler}
  const patterns = []; // [{path, re, keys, methods}] for paths with :params (and a trailing *rest)
  const route = (method, path, handler) => {
    if (!path.includes(':') && !path.includes('*')) {
      if (!routes.has(path)) routes.set(path, {});
      routes.get(path)[method] = handler;
      return;
    }
    let p = patterns.find((x) => x.path === path);
    if (!p) {
      const keys = [];
      const re = new RegExp('^' + path.split('/').map((seg) => {
        if (seg.startsWith(':')) { keys.push(seg.slice(1)); return '([^/]+)'; }
        if (seg.startsWith('*')) { keys.push(seg.slice(1)); return '(.+)'; }
        return seg.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
      }).join('/') + '$');
      p = { path, re, keys, methods: {} };
      patterns.push(p);
    }
    p.methods[method] = handler;
  };
  const match = (path) => {
    const exact = routes.get(path);
    if (exact) return { methods: exact, params: {} };
    for (const p of patterns) {
      const m = p.re.exec(path);
      if (m) {
        const params = {};
        p.keys.forEach((k, i) => { try { params[k] = decodeURIComponent(m[i + 1]); } catch { params[k] = m[i + 1]; } });
        return { methods: p.methods, params };
      }
    }
    return null;
  };

  route('GET', '/api/health', (ctx) => sendJson(ctx.res, 200, {
    success: true,
    message: null,
    data: {
      status: 'ok',
      version: VERSION,
      uptime_s: Math.round((now() - startedAt) / 1000),
      google: config.google.configured ? 'configured' : 'not_configured',
      mail: mailer.configured ? 'configured' : 'not_configured',
      telegram: telegram.configured ? 'configured' : 'not_configured',
      oanda: config.oanda?.configured ? 'configured' : 'not_configured',
      exness: app.exness?.configured ? 'configured' : 'not_configured',
      xm: app.xm?.configured ? 'configured' : 'not_configured',
    },
  }));
  registerAuthRoutes(route, app);
  registerConsultRoutes(route, app);
  registerFeedbackRoutes(route, app);
  registerAdminRoutes(route, app);
  registerPublicRoutes(route, app);
  registerUserRoutes(route, app);
  registerGuestSupportRoutes(route, app);
  registerTwoFactorRoutes(route, app);
  registerAdminCoreRoutes(route, app);
  registerAdminFinanceRoutes(route, app);
  registerAdminContentRoutes(route, app);
  registerAdminOpsRoutes(route, app);
  registerAdminExnessRoutes(route, app); // /api/admin/integrations/exness/*
  registerAdminXmRoutes(route, app); // /api/admin/integrations/xm/*
  registerAdminSheetsRoutes(route, app); // /api/admin/integrations/sheets/*
  registerPartnerReportRoutes(route, app); // /api/partner/postback/*, /api/admin/partner/* (XM, Vantage)
  registerTelegramRoutes(route, app);
  registerBotEaRoutes(route, app); // Bot EA for partners (app.botEa)
  registerPartnerTrainingRoutes(route, app);
  registerEditorialRoutes(route, app);
  registerIndicatorRoutes(route, app); // indicator library (Chỉ báo): /api/public|user|admin/indicators, signed downloads
  registerAnnouncementRoutes(route, app); // admin announcement banner (GET /api/public/announcement)
  registerAiRoutes(route, app); // AI assistant Lisa: /api/ai/*, /api/admin/ai/* (docs/ai-assistant.md)
  registerEmailRoutes(route, app); // e-mail automations, campaigns, pacing, one-click unsubscribe (/api/admin/email/*, /api/mail/*)
  registerMarketRoutes(route, app);
  registerHubRoutes(route, app); // chart hub: push alerts + settings sync (app.hubPush, app.hubSync, app.hubAlerts)
  registerPwaPushRoutes(route, app);
  app.hubdata = createHubData(app); // chart hub data jobs + replay feed (started by index.mjs)
  registerHubReplayRoutes(route, app);
  registerHubListRoutes(route, app); // paged board queries over the hub's big static files (/api/hub/list/*)
  app.jobs = new Jobs(app);

  async function serveStatic(req, res, pathname) {
    const root = normalize(config.staticDir);
    let rel;
    try { rel = decodeURIComponent(pathname); } catch { rel = '/'; }
    const base = normalize(join(root, rel));
    if (base !== root && !base.startsWith(root.endsWith(sep) ? root : root + sep)) return sendJson(res, 400, { success: false, message: 'bad_path', data: null });
    for (const f of [base, join(base, 'index.html'), base + '.html']) {
      try {
        if ((await stat(f)).isFile()) {
          const body = await readFile(f);
          res.writeHead(200, { 'Content-Type': MIME[extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': body.length });
          return res.end(req.method === 'HEAD' ? undefined : body);
        }
      } catch { /* try next */ }
    }
    // SPA deep links (/admin/requests/123, /en/admin/...): fall back to the admin shell, as the nginx snippet does
    // (docs/research/admin-ui/nginx-admin.conf). Dev-only: in production nginx serves dist/.
    // VI is /admin, every other language /<code>/admin (en, ko, fr, ... = the language registry)
    const spa = /^\/(?:([a-z]{2})\/)?admin(\/|$)/.exec(rel);
    if (spa && (!spa[1] || isLang(spa[1]))) {
      try {
        const body = await readFile(join(root, spa[1] || '', 'admin', 'index.html'));
        res.writeHead(200, { 'Content-Type': MIME['.html'], 'Content-Length': body.length });
        return res.end(req.method === 'HEAD' ? undefined : body);
      } catch { /* fall through to 404 */ }
    }
    try {
      const body = await readFile(join(root, '404.html'));
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(body);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not found');
    }
  }

  async function handler(req, res) {
    let url;
    try { url = new URL(req.url, config.appOrigin); } catch { return sendJson(res, 400, { success: false, message: 'bad_url', data: null }); }
    const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;

    if (!path.startsWith('/api/') && path !== '/api') {
      if (config.staticDir && (req.method === 'GET' || req.method === 'HEAD')) return serveStatic(req, res, url.pathname);
      return sendJson(res, 404, { success: false, message: 'not_found', data: null });
    }

    securityHeaders(res, config.secureCookies);
    const ip = clientIp(req, config.trustProxy);
    const g = limiter.hit('api:' + ip, config.rateLimitPerMin || 600, 60_000);
    if (!g.allowed) return fail(res, 429, 'too_many_requests', null, { retry_after: g.retryAfter }, { 'Retry-After': String(g.retryAfter) });
    const found = match(path);
    if (!found) return fail(res, 404, 'not_found');
    const { methods, params } = found;
    let method = req.method === 'HEAD' ? 'GET' : req.method;
    // Laravel-style method spoofing used by the source admin for multipart updates: POST /x/{id}?_method=PUT
    const spoof = String(url.searchParams.get('_method') || '').toUpperCase();
    if (method === 'POST' && ['PUT', 'PATCH', 'DELETE'].includes(spoof)) method = spoof;
    const h = methods[method];
    if (!h) {
      res.setHeader('Allow', Object.keys(methods).join(', '));
      return fail(res, 405, 'method_not_allowed');
    }
    // CSRF: every state-changing request must come from our own origin. No CORS headers are ever sent.
    // Machine endpoints that carry their own bearer token (app.csrfExempt) skip the Origin check.
    if (method !== 'GET' && !app.csrfExempt.has(path) && !app.csrfExemptPrefixes.some((p) => path === p || path.startsWith(p + '/'))
      && !checkOrigin(req, config.appOrigin)) return fail(res, 403, 'bad_origin');

    const cookies = parseCookies(req.headers.cookie);
    let session; // resolved lazily, once
    // View-as (admin impersonation): a signed, 30-minute, read-only cookie; /api/user/* then answers as the target user,
    // and only for the admin's own session.
    let viewAs = null;
    const vaRaw = cookies[config.secureCookies ? '__Host-bct_viewas' : 'bct_viewas'];
    if (vaRaw) {
      const tok = unsign(keys.viewAs, vaRaw);
      const row = tok ? db.prepare('SELECT * FROM view_as_tokens WHERE token_hash = ?').get(sha256(tok)) : null;
      if (row && !row.ended_at && row.expires_at > now()) viewAs = { ...row, raw: tok };
    }
    const ctx = {
      req, res, url, cookies, params, viewAs, path,
      ip,
      ua: String(req.headers['user-agent'] || ''),
      session() {
        // access token (no DB), else transparent refresh / legacy-session migration with new cookies on this response
        if (session === undefined) session = sessions.resolve(req, res, cookies, { ip });
        return session;
      },
      user() {
        const s = ctx.session();
        if (!s) return null;
        if (viewAs && path.startsWith('/api/user/') && s.user_id === viewAs.admin_id) {
          const t = users.byId(viewAs.user_id);
          return t && t.status === 'active' ? t : null;
        }
        const u = users.byId(s.user_id);
        return u && u.status === 'active' ? u : null;
      },
    };
    if (viewAs && method !== 'GET' && path.startsWith('/api/user/')) return fail(res, 403, 'view_as_read_only');
    try {
      await h(ctx);
    } catch (e) {
      if (res.headersSent) { res.destroy(); return; }
      if (e instanceof HttpError) {
        return fail(res, e.status, e.message, e.extra.errors || null, e.extra.data ?? null, e.extra.headers || {});
      }
      if (e && e.code === 'ERR_SQLITE_ERROR' && /UNIQUE constraint failed/.test(e.message)) return fail(res, 409, 'conflict');
      log.error?.('[api] unhandled error on', req.method, path, e);
      fail(res, 500, 'server_error');
    }
  }

  const server = createServer({ requestTimeout: 30_000, headersTimeout: 15_000 }, (req, res) => {
    handler(req, res).catch((e) => {
      log.error?.('[api] fatal handler error', e);
      if (!res.headersSent) fail(res, 500, 'server_error');
    });
  });
  server.keepAliveTimeout = 5_000;

  const sweeper = setInterval(() => {
    try { sessions.sweep(); users.sweep(); } catch (e) { log.error?.('[sweep]', e.message); }
  }, 3600_000);
  sweeper.unref();

  async function close() {
    clearInterval(sweeper);
    app.bot?.stopPolling();
    app.jobs?.stop();
    app.hubdata?.stop();
    app.marketStream?.close(); // ends open /api/market/stream responses (and the OANDA pricing stream) so server.close() can finish
    app.oanda?.stop();
    limiter.close();
    await mailer.stop();
    await new Promise((r) => server.close(() => r()));
    server.closeAllConnections?.();
    db.close();
  }

  return { ...app, server, handler, route, close };
}
