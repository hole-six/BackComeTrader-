// Bot EA (Nam Anh EA, MT5) for partners only (docs/DECISIONS.md "Bot EA partner rule", owner 2026-12-03).
// The bot is free, but only for BackComTrader partners. A customer is eligible when EITHER
//   (a) at least one Exness / XM / Vantage account linked in the app is APPROVED by an admin (user_forex_exchanges /
//       user_exchanges status 'approved': the account was opened under our partner link / code), OR
//   (b) their IB registration under our Exness or XM recruitment link was approved by an admin
//       (bot_ea_ib_requests, created from the app's Bot EA page).
// Eligible users get the Telegram group link (where the bot is downloaded). The link is an admin setting ("bot_ea".
// telegram_url, default https://t.me/backcomtrader_vn) and is only ever sent by GET /api/user/bot-ea to an eligible user.
//
//   GET  /api/user/bot-ea                          { eligible, reasons:{broker_approved:[…], ib_approved}, ib_request, telegram_url? }
//   POST /api/user/bot-ea/ib-request               { broker?, ib_account, note? } -> pending request
//   GET  /api/admin/bot-ea/ib-requests             ?status=&search=&page=&per_page= -> { ib_requests, pagination, counts }
//   PATCH /api/admin/bot-ea/ib-requests/:id/status { status: approved|rejected, reject_reason? } (audit + user notified)
//   GET  /api/admin/bot-ea/eligible                ?search=&page= -> { users:[{…, reasons}], pagination }
//   GET|PUT /api/admin/bot-ea/settings             { telegram_url }
import { ok, fail, HttpError } from '../lib/http.mjs';
import { requireUser, requireVerified, requireAdmin, body, str, int, idParam, pageParams, pageInfo, limit, iso, likeClause, HOUR } from '../lib/api.mjs';

/** The brokers whose approved accounts make a partner (src/config/brokers.mjs SUPPORTED). */
export const BOT_EA_BROKERS = Object.freeze(['exness', 'xm', 'vantage']);
export const BOT_EA_SETTING = 'bot_ea';
export const DEFAULT_TELEGRAM_URL = 'https://t.me/backcomtrader_vn';
export const IB_LINK = 'https://one.toexness.com/a/doitacsan';
const IB_BROKER_NAMES = Object.freeze({ exness: 'Exness', xm: 'XM', vantage: 'Vantage' }); // Vantage IB: owner 2026-12-11
const IB_BROKERS = Object.keys(IB_BROKER_NAMES);
const IB_STATUS = ['pending', 'approved', 'rejected'];
const TRANSITIONS = { pending: ['approved', 'rejected'], approved: ['rejected'], rejected: ['approved'] };
const IB_ACCOUNT_RE = /^[A-Za-z0-9@._+-]{3,64}$/;
const URL_RE = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[\w\-./?=&%+#~]*)?$/i;

export const validTelegramUrl = (v) => typeof v === 'string' && v.length <= 300 && URL_RE.test(v.trim());

export function registerBotEaRoutes(route, app) {
  const { db, users, settings, audit, notifier } = app;
  const origin = app.config.appOrigin;
  db.exec(`CREATE TABLE IF NOT EXISTS bot_ea_ib_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    broker TEXT NOT NULL DEFAULT 'exness' CHECK (broker IN ('exness', 'xm', 'vantage')),
    ib_account TEXT NOT NULL,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    reject_reason TEXT,
    decided_by INTEGER,
    decided_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS bot_ea_ib_user ON bot_ea_ib_requests(user_id, id);
  CREATE INDEX IF NOT EXISTS bot_ea_ib_status ON bot_ea_ib_requests(status, created_at);`);
  const P = (s) => db.prepare(s);
  if (!P('PRAGMA table_info(bot_ea_ib_requests)').all().some((column) => column.name === 'broker')) {
    db.exec("ALTER TABLE bot_ea_ib_requests ADD COLUMN broker TEXT NOT NULL DEFAULT 'exness' CHECK (broker IN ('exness', 'xm'))");
  }
  // tables made before Vantage IB (CHECK allowed exness / xm only): rebuild once with the same rows
  const tableSql = P("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'bot_ea_ib_requests'").get()?.sql || '';
  if (!tableSql.includes("'vantage'")) {
    const cols = 'id, user_id, broker, ib_account, note, status, reject_reason, decided_by, decided_at, created_at, updated_at';
    db.exec('BEGIN');
    try {
      db.exec(`CREATE TABLE bot_ea_ib_requests_v2 (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        broker TEXT NOT NULL DEFAULT 'exness' CHECK (broker IN ('exness', 'xm', 'vantage')),
        ib_account TEXT NOT NULL, note TEXT, status TEXT NOT NULL DEFAULT 'pending', reject_reason TEXT,
        decided_by INTEGER, decided_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
        INSERT INTO bot_ea_ib_requests_v2 (${cols}) SELECT ${cols} FROM bot_ea_ib_requests;
        DROP TABLE bot_ea_ib_requests;
        ALTER TABLE bot_ea_ib_requests_v2 RENAME TO bot_ea_ib_requests;
        CREATE INDEX IF NOT EXISTS bot_ea_ib_user ON bot_ea_ib_requests(user_id, id);
        CREATE INDEX IF NOT EXISTS bot_ea_ib_status ON bot_ea_ib_requests(status, created_at);`);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  db.exec('CREATE INDEX IF NOT EXISTS bot_ea_ib_user_broker ON bot_ea_ib_requests(user_id, broker, id)');
  const log = (ctx, actor, action, targetId, payload) => audit.log(actor, action, { targetType: 'bot_ea_ib_request', targetId, payload, ip: ctx.ip });

  /** Brokers that count (the fixed partner list, while BackComTrader offers them). Slugs are constants: safe to inline. */
  const brokerSlugs = () => BOT_EA_BROKERS.filter((s) => app.venues.has(s));
  const inList = () => { const s = brokerSlugs(); return s.length ? `(${s.map((x) => `'${x}'`).join(',')})` : `('')`; };
  const BROKER_LINKS = () => `SELECT f.user_id, e.slug, e.name, f.uid, f.account_number, f.decided_at FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id
      WHERE f.status = 'approved' AND e.slug IN ${inList()}
    UNION ALL SELECT ue.user_id, e.slug, e.name, ue.uid, NULL, ue.decided_at FROM user_exchanges ue JOIN exchanges e ON e.id = ue.exchange_id
      WHERE ue.status = 'approved' AND e.slug IN ${inList()}`;
  const linkedAccounts = (userId) => P(`SELECT e.slug AS broker, e.name, COALESCE(NULLIF(f.account_number,''), f.uid) AS account, f.status,
    f.reject_reason FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id
    WHERE f.user_id = ? AND f.status IN ('pending','approved','rejected') AND e.slug IN ${inList()}
    ORDER BY f.updated_at DESC, f.id DESC`).all(userId);
  const latestIb = (userId, broker) => P('SELECT * FROM bot_ea_ib_requests WHERE user_id = ? AND broker = ? ORDER BY id DESC LIMIT 1').get(userId, broker);
  const latestIbRows = (userId) => IB_BROKERS.map((broker) => latestIb(userId, broker)).filter(Boolean);
  const recruitmentLinks = () => Object.fromEntries(
    P("SELECT slug, ib_url FROM exchanges WHERE slug IN ('exness', 'xm', 'vantage') AND status = 'active'").all()
      .filter(({ slug, ib_url }) => app.venues.has(slug) && (slug === 'exness' || URL_RE.test(ib_url || '')))
      .map(({ slug, ib_url }) => [slug, URL_RE.test(ib_url || '') ? ib_url : IB_LINK]),
  );
  const ibShape = (r, { admin = false } = {}) => (r ? {
    id: r.id, broker: r.broker, ib_account: r.ib_account, note: r.note, status: r.status, reject_reason: r.reject_reason,
    created_at: iso(r.created_at), updated_at: iso(r.updated_at), decided_at: iso(r.decided_at),
    ...(admin ? { user: { id: r.user_id, name: r.u_name ?? null, email: r.u_email ?? null }, decided_by: r.decided_by } : {}),
  } : null);

  /** Eligibility of one user. */
  function eligibility(userId) {
    const brokers = P(`SELECT * FROM (${BROKER_LINKS()}) WHERE user_id = ?`).all(userId);
    const requests = latestIbRows(userId).sort((a, b) => b.id - a.id);
    const approved = requests.find((request) => request.status === 'approved');
    const ib = approved || requests.find((request) => request.status === 'pending') || requests[0] || null;
    const ibApproved = Boolean(approved);
    const seen = new Set();
    const brokerApproved = [];
    for (const b of brokers) {
      const key = `${b.slug}:${b.uid}`;
      if (seen.has(key)) continue;
      seen.add(key);
      brokerApproved.push({ broker: b.slug, name: b.name, account: b.account_number || b.uid });
    }
    return { eligible: brokerApproved.length > 0 || ibApproved, reasons: { broker_approved: brokerApproved, ib_approved: ibApproved }, ib, requests };
  }
  const telegramUrl = () => {
    const v = settings.get(BOT_EA_SETTING) || {};
    return validTelegramUrl(v.telegram_url) ? v.telegram_url.trim() : DEFAULT_TELEGRAM_URL;
  };
  app.botEa = {
    eligibility, telegramUrl,
    resourceAccess: (u) => Boolean(u?.email_verified_at && (app.roles.can(u, 'settings.write') || eligibility(u.id).eligible)),
    trainingAccess: (u) => Boolean(u?.email_verified_at && (app.roles.can(u, 'settings.write') || latestIbRows(u.id).some((request) => request.status === 'approved'))),
    pendingCount: () => P(`SELECT COUNT(*) AS n FROM bot_ea_ib_requests WHERE status = 'pending'`).get().n,
  };

  // ============================================================================================== user
  route('GET', '/api/user/bot-ea', (ctx) => {
    const u = requireUser(ctx);
    const e = eligibility(u.id);
    const out = {
      eligible: e.eligible, reasons: e.reasons, ib_request: ibShape(e.ib), ib_requests: e.requests.map((request) => ibShape(request)),
      ib_links: recruitmentLinks(),
      brokers: brokerSlugs(), linked_accounts: linkedAccounts(u.id), ib_link: IB_LINK, ib_code: 'doitacsan',
    };
    // The group link is the reward: only eligible users ever receive it.
    if (e.eligible) out.telegram_url = telegramUrl();
    ctx.res.setHeader('Cache-Control', 'no-store');
    ok(ctx.res, out);
  });

  route('POST', '/api/user/bot-ea/ib-request', async (ctx) => {
    const u = requireVerified(ctx);
    limit(app, 'botea-ib:' + u.id, 5, HOUR);
    const b = await body(ctx);
    const broker = b.broker == null ? 'exness' : str(b.broker);
    if (!IB_BROKERS.includes(broker) || !recruitmentLinks()[broker]) {
      throw new HttpError(422, 'validation_failed', { errors: { broker: ['invalid'] } });
    }
    const brokerName = IB_BROKER_NAMES[broker];
    const account = str(b.ib_account);
    const note = str(b.note).slice(0, 1000);
    if (!IB_ACCOUNT_RE.test(account)) throw new HttpError(422, 'validation_failed', { errors: { ib_account: [account ? 'invalid' : 'required'] } });
    const last = latestIb(u.id, broker);
    if (last && last.status === 'pending') throw new HttpError(409, 'ib_request_pending', { data: ibShape(last) });
    if (last && last.status === 'approved') throw new HttpError(409, 'ib_request_approved', { data: ibShape(last) });
    const t = app.now();
    const id = Number(P('INSERT INTO bot_ea_ib_requests (user_id, broker, ib_account, note, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?)')
      .run(u.id, broker, account, note || null, 'pending', t, t).lastInsertRowid);
    const who = `${u.name || '—'} · ${u.email}`;
    notifier.admin(`Yêu cầu Bot EA (IB ${brokerName}) #${id}: ${who} · IB ${account}${note ? ` · ${note.slice(0, 200)}` : ''}`);
    notifier.ownerMail(`[BackComTrader] Yêu cầu Bot EA qua IB ${brokerName}: ${String(u.name || u.email).slice(0, 60)}`, [
      `Một thành viên gửi yêu cầu xác minh IB ${brokerName} để mở Bot EA và Đào tạo đối tác.`,
      `Khách: ${who} (ID ${u.id})`,
      `Tài khoản / mã đối tác IB: ${account}`,
      note ? `Ghi chú: ${note}` : '',
      `Đối chiếu mã IB và thông tin đăng ký trong cổng đối tác ${brokerName} trước khi duyệt.`,
    ].filter(Boolean).join('\n\n'), { ctaUrl: `${origin}/admin/bot-ea`, ctaLabel: 'Mở trang duyệt Bot EA', replyTo: u.email });
    // acknowledgement to the customer (transactional: the answer to their own request)
    app.mailer.trySend('bot-ea-request', { to: u.email, locale: u.locale, data: { name: u.name, account, broker: brokerName } });
    ok(ctx.res, ibShape(P('SELECT * FROM bot_ea_ib_requests WHERE id = ?').get(id)), 'created', 201);
  });

  // ============================================================================================== admin
  const IB_JOIN = `SELECT r.*, u.name AS u_name, u.email AS u_email FROM bot_ea_ib_requests r JOIN users u ON u.id = r.user_id`;
  route('GET', '/api/admin/bot-ea/ib-requests', (ctx) => {
    requireAdmin(app, ctx, 'links.read');
    const q = ctx.url.searchParams;
    const where = [];
    const args = [];
    if (IB_BROKERS.includes(q.get('broker'))) { where.push('r.broker = ?'); args.push(q.get('broker')); }
    if (IB_STATUS.includes(q.get('status'))) { where.push('r.status = ?'); args.push(q.get('status')); }
    if (int(q.get('user_id'))) { where.push('r.user_id = ?'); args.push(int(q.get('user_id'))); }
    const s = str(q.get('search'));
    if (s) { const l = likeClause(['u.email', 'u.name', 'r.ib_account', 'r.note'], s); where.push(l.sql); args.push(...l.args); }
    const { page, perPage, offset } = pageParams(q, { perPage: 20 });
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = P(`SELECT COUNT(*) AS n FROM bot_ea_ib_requests r JOIN users u ON u.id = r.user_id ${w}`).get(...args).n;
    const rows = P(`${IB_JOIN} ${w} ORDER BY r.id DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    const counts = Object.fromEntries(IB_STATUS.map((x) => [x, 0]));
    for (const c of P('SELECT status, COUNT(*) AS n FROM bot_ea_ib_requests GROUP BY status').all()) counts[c.status] = c.n;
    counts.eligible = eligibleCount();
    ok(ctx.res, { ib_requests: rows.map((r) => ibShape(r, { admin: true })), pagination: pageInfo(total, page, perPage, rows.length), counts });
  });

  route('PATCH', '/api/admin/bot-ea/ib-requests/:id/status', async (ctx) => {
    const me = requireAdmin(app, ctx, 'links.decide');
    const id = idParam(ctx);
    const b = await body(ctx);
    const r = P(`${IB_JOIN} WHERE r.id = ?`).get(id);
    if (!r) return fail(ctx.res, 404, 'not_found');
    const reason = str(b.reject_reason).slice(0, 1000);
    if (!['approved', 'rejected'].includes(b.status)) throw new HttpError(422, 'validation_failed', { errors: { status: ['invalid'] } });
    if (b.status === 'rejected' && !reason) throw new HttpError(422, 'validation_failed', { errors: { reject_reason: ['required'] } });
    if (!(TRANSITIONS[r.status] || []).includes(b.status)) throw new HttpError(409, 'invalid_transition', { data: { from: r.status, to: b.status } });
    // A newer request supersedes an earlier request for the same broker.
    if (latestIb(r.user_id, r.broker).id !== r.id) throw new HttpError(409, 'superseded');
    const brokerName = IB_BROKER_NAMES[r.broker];
    const approvingXm = r.broker === 'xm' && b.status === 'approved';
    if (approvingXm && b.partner_confirmed !== true) throw new HttpError(422, 'ib_partner_confirmation_required');
    const t = app.now();
    const duplicateGuard = approvingXm ? `AND NOT EXISTS (SELECT 1 FROM bot_ea_ib_requests AS other
      WHERE other.broker = 'xm' AND other.status = 'approved' AND other.id <> ? AND other.ib_account = ? COLLATE NOCASE)` : '';
    const args = [b.status, b.status === 'rejected' ? reason : null, me.id, t, t, id, r.status];
    if (approvingXm) args.push(id, r.ib_account);
    const upd = P(`UPDATE bot_ea_ib_requests SET status = ?, reject_reason = ?, decided_by = ?, decided_at = ?, updated_at = ?
      WHERE id = ? AND status = ? ${duplicateGuard}`).run(...args);
    if (!upd.changes) throw new HttpError(409, approvingXm ? 'ib_account_taken' : 'invalid_transition');
    log(ctx, me, `bot_ea.ib.${b.status}`, id, { user_id: r.user_id, broker: r.broker, ib_account: r.ib_account, from: r.status, reason: reason || null });
    const u = users.byId(r.user_id);
    if (u) {
      const en = u.locale === 'en';
      const approved = b.status === 'approved';
      const msg = approved
        ? (en ? `Your ${brokerName} IB registration (${r.ib_account}) is approved. Bot EA and Partner Training are now available.` : `Đăng ký IB ${brokerName} (${r.ib_account}) đã được duyệt. Bạn có thể dùng Bot EA và xem Đào tạo đối tác.`)
        : (en ? `Your ${brokerName} IB registration (${r.ib_account}) was not approved: ${reason}` : `Đăng ký IB ${brokerName} (${r.ib_account}) chưa được duyệt: ${reason}`);
      const subject = approved ? (en ? 'Bot EA unlocked' : 'Bot EA đã mở khoá') : (en ? 'Bot EA request not approved' : 'Yêu cầu Bot EA chưa được duyệt');
      notifier.user(u, approved ? 'bot_ea_approved' : 'bot_ea_rejected', msg, {
        link: '/app/bot-ea', force: true,
        mail: { template: 'generic', data: { subject, title: subject, body: msg, ctaUrl: `${origin}${en ? '' : '/vi'}/app/bot-ea`, ctaLabel: en ? 'Open Bot EA' : 'Mở trang Bot EA' } },
      });
    }
    ok(ctx.res, ibShape(P(`${IB_JOIN} WHERE r.id = ?`).get(id), { admin: true }), 'updated');
  });

  // A linked trading account or an approved latest IB request for any broker unlocks Bot EA.
  const ELIGIBLE_IDS = () => `SELECT user_id FROM (${BROKER_LINKS()})
    UNION SELECT r.user_id FROM bot_ea_ib_requests r WHERE r.status = 'approved' AND r.id = (SELECT MAX(id) FROM bot_ea_ib_requests WHERE user_id = r.user_id AND broker = r.broker)`;
  const eligibleCount = () => P(`SELECT COUNT(*) AS n FROM (${ELIGIBLE_IDS()})`).get().n;
  route('GET', '/api/admin/bot-ea/eligible', (ctx) => {
    requireAdmin(app, ctx, 'links.read');
    const q = ctx.url.searchParams;
    const args = [];
    let w = '';
    const s = str(q.get('search'));
    if (s) { const l = likeClause(['u.email', 'u.name'], s); w = 'AND ' + l.sql; args.push(...l.args); }
    const { page, perPage, offset } = pageParams(q, { perPage: 20 });
    const total = P(`SELECT COUNT(*) AS n FROM users u WHERE u.id IN (${ELIGIBLE_IDS()}) ${w}`).get(...args).n;
    const rows = P(`SELECT u.id, u.name, u.email, u.created_at FROM users u WHERE u.id IN (${ELIGIBLE_IDS()}) ${w} ORDER BY u.id DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    ok(ctx.res, {
      users: rows.map((x) => { const e = eligibility(x.id); return { id: x.id, name: x.name, email: x.email, created_at: iso(x.created_at), reasons: e.reasons, ib_request: ibShape(e.ib) }; }),
      pagination: pageInfo(total, page, perPage, rows.length),
    });
  });

  route('GET', '/api/admin/bot-ea/settings', (ctx) => {
    requireAdmin(app, ctx, 'settings.read');
    ok(ctx.res, { telegram_url: telegramUrl(), default_telegram_url: DEFAULT_TELEGRAM_URL, ib_link: IB_LINK, ib_links: recruitmentLinks(), brokers: brokerSlugs() });
  });
  route('PUT', '/api/admin/bot-ea/settings', async (ctx) => {
    const me = requireAdmin(app, ctx, 'settings.write');
    const b = await body(ctx);
    const url = str(b.telegram_url);
    if (!validTelegramUrl(url)) throw new HttpError(422, 'validation_failed', { errors: { telegram_url: ['invalid'] } });
    const before = settings.get(BOT_EA_SETTING);
    const value = { ...(before || {}), telegram_url: url };
    settings.set(BOT_EA_SETTING, value, me.id);
    audit.log(me, 'settings.update', { targetType: 'setting', targetId: BOT_EA_SETTING, payload: { before, after: value }, ip: ctx.ip });
    ok(ctx.res, { telegram_url: telegramUrl(), default_telegram_url: DEFAULT_TELEGRAM_URL }, 'saved');
  });
}
