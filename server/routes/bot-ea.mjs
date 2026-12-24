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
//   GET|PUT /api/admin/bot-ea/settings             { telegram_url, sheet_url? } (sheet_url = the Google Sheet the admin adds accounts to)
//   Activation (owner 2026-12-17): the bot itself checks a Google Sheet of MT5 account numbers, so an eligible user sends the
//   MT5 account to bind (bot_ea_activations); an admin adds that number to the sheet by hand and marks the request active.
//   POST /api/user/bot-ea/activation               { account, ack: true } -> pending (eligible users only; GET shows `activation`)
//   GET  /api/admin/bot-ea/activations             ?status=&search=&page=&per_page= -> { activations, pagination, counts, sheet_url }
//   PATCH /api/admin/bot-ea/activations/:id/status { status: active|rejected, reject_reason? } (audit + user notified)
//   (c) an admin granted the perks by hand (owner 2026-12-11, access_grants): customer perks (Bot EA, indicators,
//       resources) and / or partner perks (plus Partner Training), until an optional end date.
//   GET  /api/admin/access-grants                  ?search=&page= -> { grants, pagination }
//   PUT  /api/admin/users/:id/access-grant         { customer, partner, expires_at?: 'YYYY-MM-DD'|null, note? }
//   DELETE /api/admin/users/:id/access-grant
import { ok, fail, HttpError } from '../lib/http.mjs';
import { tplLang } from '../lib/langs.mjs';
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

const ACT_ACCOUNT_RE = /^\d{5,12}$/; // an MT5 login
const ACT_STATUS = ['pending', 'active', 'rejected'];
const ACT_TRANSITIONS = { pending: ['active', 'rejected'], active: ['rejected'], rejected: ['active'] };
const SHEET_RE = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]+(\/[\w\-./?=&%+#~]*)?$/;

export const validTelegramUrl = (v) => typeof v === 'string' && v.length <= 300 && URL_RE.test(v.trim());
export const validSheetUrl = (v) => typeof v === 'string' && v.length <= 400 && SHEET_RE.test(v.trim());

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
  // MT5 accounts bound to a user for the bot (the .ex5 only runs on MT5). One live (pending / active) binding per account.
  db.exec(`CREATE TABLE IF NOT EXISTS bot_ea_activations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    platform TEXT NOT NULL DEFAULT 'mt5' CHECK (platform IN ('mt5')),
    account TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'rejected')),
    reject_reason TEXT,
    decided_by INTEGER,
    decided_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS bot_ea_act_user ON bot_ea_activations(user_id, id);
  CREATE INDEX IF NOT EXISTS bot_ea_act_status ON bot_ea_activations(status, created_at);
  CREATE UNIQUE INDEX IF NOT EXISTS bot_ea_act_live ON bot_ea_activations(account) WHERE status IN ('pending', 'active');`);
  db.exec(`CREATE TABLE IF NOT EXISTS access_grants (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    customer INTEGER NOT NULL DEFAULT 0,
    partner INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER,
    note TEXT,
    granted_by INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`);
  // Inactive customers (owner + team 2026-12-24): an admin who sees that a customer no longer trades reminds them by
  // e-mail (2–3 times), and only then pauses all their perks by hand. Nothing is automatic. One row per user.
  db.exec(`CREATE TABLE IF NOT EXISTS ecosystem_holds (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    reminders INTEGER NOT NULL DEFAULT 0,
    last_reminded_at INTEGER,
    paused_at INTEGER,
    paused_by INTEGER,
    pause_reason TEXT,
    resume_requested_at INTEGER,
    resume_note TEXT,
    resumed_at INTEGER,
    updated_at INTEGER NOT NULL
  )`);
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

  const latestAct = (userId) => P('SELECT * FROM bot_ea_activations WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(userId);
  const actShape = (r, { admin = false } = {}) => (r ? {
    id: r.id, platform: r.platform, account: r.account, status: r.status, reject_reason: r.reject_reason,
    created_at: iso(r.created_at), updated_at: iso(r.updated_at), decided_at: iso(r.decided_at),
    ...(admin ? { user: { id: r.user_id, name: r.u_name ?? null, email: r.u_email ?? null }, decided_by: r.decided_by } : {}),
  } : null);

  /** The admin's hand grant of a user while it lasts (end date inclusive, Vietnam time), else null. */
  const ACTIVE_GRANT = '(g.expires_at IS NULL OR g.expires_at > ?) AND (g.customer = 1 OR g.partner = 1)';
  const grantOf = (userId) => {
    const g = P(`SELECT g.* FROM access_grants g WHERE g.user_id = ? AND ${ACTIVE_GRANT}`).get(userId, app.now());
    return g ? { customer: Boolean(g.customer || g.partner), partner: Boolean(g.partner), expires_at: iso(g.expires_at), note: g.note } : null;
  };
  const grantShape = (g) => (g ? { customer: Boolean(g.customer), partner: Boolean(g.partner), expires_at: iso(g.expires_at), note: g.note,
    active: (g.customer || g.partner) && (!g.expires_at || g.expires_at > app.now()), granted_by: g.granted_by, updated_at: iso(g.updated_at) } : null);

  const holdRow = (userId) => P('SELECT * FROM ecosystem_holds WHERE user_id = ?').get(userId) || null;
  const holdShape = (h) => (h ? {
    paused: Boolean(h.paused_at), paused_at: iso(h.paused_at), pause_reason: h.pause_reason || null,
    reminders: h.reminders, last_reminded_at: iso(h.last_reminded_at),
    resume_requested_at: iso(h.resume_requested_at), resume_note: h.resume_note || null, resumed_at: iso(h.resumed_at),
  } : null);
  const isPaused = (userId) => Boolean(P('SELECT 1 FROM ecosystem_holds WHERE user_id = ? AND paused_at IS NOT NULL').get(userId));

  /** Eligibility of one user. A paused user keeps the reasons (so the admin sees why they qualify) but is not eligible. */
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
    const granted = grantOf(userId);
    const qualifies = brokerApproved.length > 0 || ibApproved || Boolean(granted);
    const paused = isPaused(userId);
    return { eligible: qualifies && !paused, qualifies, paused, reasons: { broker_approved: brokerApproved, ib_approved: ibApproved, granted }, ib, requests };
  }
  const telegramUrl = () => {
    const v = settings.get(BOT_EA_SETTING) || {};
    return validTelegramUrl(v.telegram_url) ? v.telegram_url.trim() : DEFAULT_TELEGRAM_URL;
  };
  app.botEa = {
    eligibility, telegramUrl,
    resourceAccess: (u) => Boolean(u?.email_verified_at && (app.roles.can(u, 'settings.write') || eligibility(u.id).eligible)),
    trainingAccess: (u) => Boolean(u?.email_verified_at && (app.roles.can(u, 'settings.write')
      || (!isPaused(u.id) && (latestIbRows(u.id).some((request) => request.status === 'approved') || Boolean(grantOf(u.id)?.partner))))),
    grant: (userId) => grantShape(P('SELECT * FROM access_grants g WHERE g.user_id = ?').get(userId)),
    hold: (userId) => holdShape(holdRow(userId)),
    pendingCount: () => P(`SELECT COUNT(*) AS n FROM bot_ea_ib_requests WHERE status = 'pending'`).get().n
      + P(`SELECT COUNT(*) AS n FROM bot_ea_activations WHERE status = 'pending'`).get().n
      + P('SELECT COUNT(*) AS n FROM ecosystem_holds WHERE paused_at IS NOT NULL AND resume_requested_at IS NOT NULL').get().n,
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
    if (e.eligible) out.activation = actShape(latestAct(u.id));
    // The group link is the reward: only eligible users ever receive it.
    if (e.eligible) out.telegram_url = telegramUrl();
    if (e.paused) { const h = holdRow(u.id); out.paused = { paused_at: iso(h.paused_at), resume_requested_at: iso(h.resume_requested_at) }; }
    ctx.res.setHeader('Cache-Control', 'no-store');
    ok(ctx.res, out);
  });

  // A paused customer who trades again asks for the perks back (an admin checks the trading and presses "Mở lại").
  route('POST', '/api/user/bot-ea/resume-request', async (ctx) => {
    const u = requireVerified(ctx);
    limit(app, 'botea-resume:' + u.id, 5, HOUR);
    const b = await body(ctx);
    const h = holdRow(u.id);
    if (!h || !h.paused_at) throw new HttpError(409, 'not_paused');
    const account = str(b.account).replace(/\s+/g, '').slice(0, 64);
    if (account && !IB_ACCOUNT_RE.test(account)) throw new HttpError(422, 'validation_failed', { errors: { account: ['invalid'] } });
    const note = str(b.note).slice(0, 500);
    const t = app.now();
    if (h.resume_requested_at && t - h.resume_requested_at < 24 * HOUR) throw new HttpError(409, 'resume_requested', { data: { resume_requested_at: iso(h.resume_requested_at) } });
    const text = [account && `MT4/MT5 ${account}`, note].filter(Boolean).join(' · ') || null;
    P('UPDATE ecosystem_holds SET resume_requested_at = ?, resume_note = ?, updated_at = ? WHERE user_id = ?').run(t, text, t, u.id);
    audit.log(u, 'ecosystem.resume_request', { targetType: 'user', targetId: u.id, payload: { note: text }, ip: ctx.ip });
    const who = `${u.name || '—'} · ${u.email}`;
    notifier.admin(`Khách xin mở lại quyền lợi (đã giao dịch lại): ${who}${text ? ` · ${text}` : ''}`);
    notifier.ownerMail(`[BackComTrader] Khách xin mở lại quyền lợi: ${String(u.name || u.email).slice(0, 60)}`, [
      'Một khách đang bị tạm khoá quyền lợi vì không giao dịch báo đã giao dịch lại và xin mở lại.',
      `Khách: ${who} (ID ${u.id})`,
      text ? `Khách ghi: ${text}` : '',
      'Kiểm tra giao dịch mới của khách, rồi bấm "Mở lại" ở Bot EA → Không giao dịch.',
    ].filter(Boolean).join('\n\n'), { ctaUrl: `${origin}/admin/bot-ea?view=inactive`, ctaLabel: 'Mở danh sách khách không giao dịch', replyTo: u.email });
    ok(ctx.res, { resume_requested_at: iso(t) }, 'created', 201);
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

  // Activation request: an eligible user binds one MT5 account; an admin adds it to the bot's Google Sheet and marks it active.
  route('POST', '/api/user/bot-ea/activation', async (ctx) => {
    const u = requireVerified(ctx);
    limit(app, 'botea-act:' + u.id, 10, HOUR); // typos count too
    const b = await body(ctx);
    if (!eligibility(u.id).eligible) throw new HttpError(403, 'not_eligible');
    const account = str(b.account).replace(/\s+/g, '');
    if (!ACT_ACCOUNT_RE.test(account)) throw new HttpError(422, 'validation_failed', { errors: { account: [account ? 'invalid' : 'required'] } });
    if (b.ack !== true) throw new HttpError(422, 'validation_failed', { errors: { ack: ['required'] } });
    const last = latestAct(u.id);
    if (last && last.status === 'pending') throw new HttpError(409, 'activation_pending', { data: actShape(last) });
    if (last && last.status === 'active') throw new HttpError(409, 'activation_active', { data: actShape(last) });
    if (P(`SELECT 1 FROM bot_ea_activations WHERE account = ? AND status IN ('pending', 'active')`).get(account)) throw new HttpError(409, 'account_taken');
    const t = app.now();
    let id;
    try {
      id = Number(P('INSERT INTO bot_ea_activations (user_id, platform, account, status, created_at, updated_at) VALUES (?,?,?,?,?,?)')
        .run(u.id, 'mt5', account, 'pending', t, t).lastInsertRowid);
    } catch (e) { throw new HttpError(409, 'account_taken'); } // lost a race on the unique index
    const who = `${u.name || '—'} · ${u.email}`;
    notifier.admin(`Yêu cầu kích hoạt Bot EA #${id}: ${who} · MT5 ${account}`);
    notifier.ownerMail(`[BackComTrader] Yêu cầu kích hoạt Bot EA: MT5 ${account}`, [
      'Một đối tác đủ điều kiện gửi số tài khoản MT5 để kích hoạt Bot EA.',
      `Khách: ${who} (ID ${u.id})`,
      `Số tài khoản MT5: ${account}`,
      'Thêm số này vào trang tính kích hoạt của bot, rồi bấm "Đã kích hoạt" trong trang duyệt.',
    ].join('\n\n'), { ctaUrl: `${origin}/admin/bot-ea?view=activations`, ctaLabel: 'Mở trang duyệt kích hoạt', replyTo: u.email });
    ok(ctx.res, actShape(P('SELECT * FROM bot_ea_activations WHERE id = ?').get(id)), 'created', 201);
  });

  // ============================================================================================== admin
  const ACT_JOIN = `SELECT r.*, u.name AS u_name, u.email AS u_email FROM bot_ea_activations r JOIN users u ON u.id = r.user_id`;
  const sheetUrl = () => { const v = (settings.get(BOT_EA_SETTING) || {}).sheet_url; return validSheetUrl(v) ? v.trim() : null; };
  route('GET', '/api/admin/bot-ea/activations', (ctx) => {
    requireAdmin(app, ctx, 'links.read');
    const q = ctx.url.searchParams;
    const where = [];
    const args = [];
    if (ACT_STATUS.includes(q.get('status'))) { where.push('r.status = ?'); args.push(q.get('status')); }
    if (int(q.get('user_id'))) { where.push('r.user_id = ?'); args.push(int(q.get('user_id'))); }
    const s = str(q.get('search'));
    if (s) { const l = likeClause(['u.email', 'u.name', 'r.account'], s); where.push(l.sql); args.push(...l.args); }
    const { page, perPage, offset } = pageParams(q, { perPage: 20 });
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = P(`SELECT COUNT(*) AS n FROM bot_ea_activations r JOIN users u ON u.id = r.user_id ${w}`).get(...args).n;
    const rows = P(`${ACT_JOIN} ${w} ORDER BY r.id DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    const counts = Object.fromEntries(ACT_STATUS.map((x) => [x, 0]));
    for (const c of P('SELECT status, COUNT(*) AS n FROM bot_ea_activations GROUP BY status').all()) counts[c.status] = c.n;
    ok(ctx.res, { activations: rows.map((r) => actShape(r, { admin: true })), pagination: pageInfo(total, page, perPage, rows.length), counts, sheet_url: sheetUrl() });
  });

  route('PATCH', '/api/admin/bot-ea/activations/:id/status', async (ctx) => {
    const me = requireAdmin(app, ctx, 'links.decide');
    const id = idParam(ctx);
    const b = await body(ctx);
    const r = P(`${ACT_JOIN} WHERE r.id = ?`).get(id);
    if (!r) return fail(ctx.res, 404, 'not_found');
    const reason = str(b.reject_reason).slice(0, 1000);
    if (!['active', 'rejected'].includes(b.status)) throw new HttpError(422, 'validation_failed', { errors: { status: ['invalid'] } });
    if (b.status === 'rejected' && !reason) throw new HttpError(422, 'validation_failed', { errors: { reject_reason: ['required'] } });
    if (!(ACT_TRANSITIONS[r.status] || []).includes(b.status)) throw new HttpError(409, 'invalid_transition', { data: { from: r.status, to: b.status } });
    if (latestAct(r.user_id).id !== r.id) throw new HttpError(409, 'superseded');
    const t = app.now();
    let upd;
    try {
      upd = P(`UPDATE bot_ea_activations SET status = ?, reject_reason = ?, decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ? AND status = ?`)
        .run(b.status, b.status === 'rejected' ? reason : null, me.id, t, t, id, r.status);
    } catch (e) { throw new HttpError(409, 'account_taken'); } // re-activating an account that another request now holds
    if (!upd.changes) throw new HttpError(409, 'invalid_transition');
    audit.log(me, `bot_ea.activation.${b.status}`, { targetType: 'bot_ea_activation', targetId: id, payload: { user_id: r.user_id, account: r.account, from: r.status, reason: reason || null }, ip: ctx.ip });
    const u = users.byId(r.user_id);
    if (u) {
      const en = tplLang(u.locale) === 'en';
      const activated = b.status === 'active';
      const msg = activated
        ? (en ? `MT5 account ${r.account} is activated for the Bot EA. Open MT5, attach the bot to a chart and turn on Algo Trading.` : `Số tài khoản MT5 ${r.account} đã được kích hoạt Bot EA. Mở MT5, gắn bot vào biểu đồ và bật Algo Trading.`)
        : (en ? `MT5 account ${r.account} was not activated: ${reason}` : `Số tài khoản MT5 ${r.account} chưa được kích hoạt: ${reason}`);
      const subject = activated ? (en ? 'Bot EA activated' : 'Bot EA đã kích hoạt') : (en ? 'Bot EA activation not approved' : 'Yêu cầu kích hoạt Bot EA chưa được duyệt');
      notifier.user(u, activated ? 'bot_ea_approved' : 'bot_ea_rejected', msg, {
        link: '/app/bot-ea', force: true,
        mail: { template: 'generic', data: { subject, title: subject, body: msg, ctaUrl: `${origin}${en ? '' : '/vi'}/app/bot-ea`, ctaLabel: en ? 'Open Bot EA' : 'Mở trang Bot EA' } },
      });
    }
    ok(ctx.res, actShape(P(`${ACT_JOIN} WHERE r.id = ?`).get(id), { admin: true }), 'updated');
  });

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
      const en = tplLang(u.locale) === 'en';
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
  // A paused user (inactive customer) is not eligible.
  const ELIGIBLE_IDS = () => `SELECT user_id FROM (SELECT user_id FROM (${BROKER_LINKS()})
    UNION SELECT r.user_id FROM bot_ea_ib_requests r WHERE r.status = 'approved' AND r.id = (SELECT MAX(id) FROM bot_ea_ib_requests WHERE user_id = r.user_id AND broker = r.broker)
    UNION SELECT g.user_id FROM access_grants g WHERE ${ACTIVE_GRANT.replace('?', String(Math.floor(app.now())))})
    WHERE user_id NOT IN (SELECT user_id FROM ecosystem_holds WHERE paused_at IS NOT NULL)`;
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

  // ============================================================================================== inactive customers
  // Customers whose perks come from an approved broker account, with their last trading day (affiliate_data: the
  // Exness API writes one row per account and day; XM / Vantage rows come from report imports) and the hold state.
  // Lots are shown to admins only (docs/DECISIONS.md: no lots or amounts to customers).
  const DAY_MS = 24 * HOUR;
  const VN_MS = 7 * HOUR;
  const vnDay = (ms) => new Date(ms + VN_MS).toISOString().slice(0, 10);
  const dayEnd = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3] + 1) - VN_MS : null; };
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  function inactiveRows() {
    const now = app.now();
    const links = P(`SELECT * FROM (${BROKER_LINKS()})`).all();
    const holds = new Map(P('SELECT * FROM ecosystem_holds').all().map((h) => [h.user_id, h]));
    const ids = new Set(links.map((l) => l.user_id));
    for (const [id, h] of holds) if (h.paused_at) ids.add(id);
    if (!ids.size) return { rows: [], data_until: {} };
    const stats = new Map(P(`SELECT user_id, MAX(period_to) AS last_trade,
        SUM(CASE WHEN period_to >= ? THEN lots ELSE 0 END) AS lots_30, SUM(CASE WHEN period_to >= ? THEN lots ELSE 0 END) AS lots_60
      FROM affiliate_data WHERE user_id IS NOT NULL AND (lots > 0 OR trading_volume > 0 OR fee_profit_cents > 0) GROUP BY user_id`)
      .all(vnDay(now - 30 * DAY_MS), vnDay(now - 60 * DAY_MS)).map((s) => [s.user_id, s]));
    const acts = new Map(P(`SELECT user_id, account FROM bot_ea_activations WHERE status = 'active'`).all().map((a) => [a.user_id, a.account]));
    const people = new Map(P(`SELECT id, name, email, status FROM users WHERE id IN (${[...ids].map(Number).join(',')})`).all().map((u) => [u.id, u]));
    const byUser = new Map();
    for (const l of links) {
      const x = byUser.get(l.user_id) || { accounts: [], approved_at: null, seen: new Set() };
      const key = `${l.slug}:${l.uid}`;
      if (!x.seen.has(key)) { x.seen.add(key); x.accounts.push({ broker: l.slug, name: l.name, account: l.account_number || l.uid }); }
      if (l.decided_at && (!x.approved_at || l.decided_at < x.approved_at)) x.approved_at = l.decided_at;
      byUser.set(l.user_id, x);
    }
    const rows = [];
    for (const id of ids) {
      const u = people.get(id);
      if (!u || u.status === 'deleted') continue;
      const x = byUser.get(id) || { accounts: [], approved_at: null };
      const s = stats.get(id);
      const h = holds.get(id) || null;
      const lastEnd = s ? dayEnd(s.last_trade) : null;
      const base = Math.max(lastEnd || 0, x.approved_at || 0) || null;
      rows.push({
        user: { id, name: u.name, email: u.email }, accounts: x.accounts, approved_at: iso(x.approved_at),
        last_trade: s ? s.last_trade : null, idle_days: base ? Math.max(0, Math.floor((now - base) / DAY_MS)) : null,
        lots_30: r2(s?.lots_30), lots_60: r2(s?.lots_60),
        traded_since_reminder: Boolean(h?.last_reminded_at && lastEnd && lastEnd > h.last_reminded_at),
        traded_since_pause: Boolean(h?.paused_at && lastEnd && lastEnd > h.paused_at),
        bot_ea_account: acts.get(id) || null,
        hold: holdShape(h),
      });
    }
    const data_until = Object.fromEntries(P(`SELECT e.slug, MAX(a.period_to) AS until FROM affiliate_data a JOIN exchanges e ON e.id = a.exchange_id
      WHERE e.slug IN ${inList()} GROUP BY e.slug`).all().map((r) => [r.slug, r.until]));
    return { rows, data_until };
  }

  route('GET', '/api/admin/bot-ea/inactive', (ctx) => {
    requireAdmin(app, ctx, 'links.read');
    const q = ctx.url.searchParams;
    const days = Math.min(365, Math.max(7, int(q.get('days')) || 30));
    const view = ['idle', 'paused', 'all'].includes(q.get('view')) ? q.get('view') : 'idle';
    const s = str(q.get('search')).toLowerCase();
    const { rows, data_until } = inactiveRows();
    const idle = (r) => !r.hold?.paused && r.idle_days != null && r.idle_days >= days;
    const counts = { idle: rows.filter(idle).length, paused: rows.filter((r) => r.hold?.paused).length,
      resume_requested: rows.filter((r) => r.hold?.paused && r.hold.resume_requested_at).length, all: rows.length };
    let list = rows.filter(view === 'idle' ? idle : view === 'paused' ? (r) => r.hold?.paused : () => true);
    if (s) list = list.filter((r) => `${r.user.name || ''} ${r.user.email} ${r.accounts.map((a) => a.account).join(' ')}`.toLowerCase().includes(s));
    list.sort(view === 'paused'
      ? (a, b) => Number(Boolean(b.hold.resume_requested_at)) - Number(Boolean(a.hold.resume_requested_at)) || String(b.hold.paused_at).localeCompare(String(a.hold.paused_at))
      : (a, b) => (b.idle_days ?? -1) - (a.idle_days ?? -1) || b.user.id - a.user.id);
    const { page, perPage, offset } = pageParams(q, { perPage: 20 });
    const pageRows = list.slice(offset, offset + perPage);
    ok(ctx.res, { users: pageRows, pagination: pageInfo(list.length, page, perPage, pageRows.length), counts, days, data_until, sheet_url: sheetUrl() });
  });

  const PERKS = { vi: 'Bot EA, indicator và tài nguyên', en: 'the Bot EA, indicators and resources' };
  const holdMail = (u, type, subject, msg) => {
    const en = tplLang(u.locale) === 'en';
    notifier.user(u, type, msg, {
      link: '/app/bot-ea', force: true,
      mail: { template: 'generic', data: { subject, title: subject, body: msg, ctaUrl: `${origin}${en ? '' : '/vi'}/app/bot-ea`, ctaLabel: en ? 'Open the Bot EA page' : 'Mở trang Bot EA' } },
    });
  };
  const upsertHold = (userId, t) => P('INSERT INTO ecosystem_holds (user_id, updated_at) VALUES (?, ?) ON CONFLICT(user_id) DO NOTHING').run(userId, t);
  const holdUser = (ctx) => { const u = users.byId(idParam(ctx)); if (!u) throw new HttpError(404, 'not_found'); return u; };

  route('POST', '/api/admin/users/:id/ecosystem/remind', async (ctx) => {
    const me = requireAdmin(app, ctx, 'links.decide');
    const u = holdUser(ctx);
    const h = holdRow(u.id);
    const t = app.now();
    if (h?.paused_at) throw new HttpError(409, 'paused');
    if (h?.last_reminded_at && t - h.last_reminded_at < DAY_MS) throw new HttpError(409, 'reminded_recently', { data: { last_reminded_at: iso(h.last_reminded_at) } });
    const row = inactiveRows().rows.find((r) => r.user.id === u.id);
    const n = row?.idle_days;
    const en = tplLang(u.locale) === 'en';
    const when = n ? (en ? `in the last ${n} days` : `trong ${n} ngày gần đây`) : (en ? 'recently' : 'trong thời gian gần đây');
    const msg = en
      ? `The trading account you linked to BackComTrader has had no trades ${when}. ${PERKS.en[0].toUpperCase() + PERKS.en.slice(1)} are for customers who trade through BackComTrader. If you are still trading, check in the app that the right account is linked. If the account stays inactive, these perks will be paused; you can ask to reopen them in the app as soon as you trade again.`
      : `Tài khoản giao dịch bạn liên kết với BackComTrader chưa phát sinh giao dịch ${when}. ${PERKS.vi} dành cho khách đang giao dịch qua BackComTrader. Nếu bạn vẫn đang giao dịch, hãy kiểm tra trong App xem đã liên kết đúng tài khoản chưa. Nếu tài khoản tiếp tục không có giao dịch, các quyền lợi này sẽ được tạm khoá; khi giao dịch trở lại, bạn xin mở lại ngay trong App.`;
    holdMail(u, 'ecosystem_reminder', en ? 'Reminder: no recent trades on your linked account' : 'Nhắc nhở: tài khoản giao dịch chưa có giao dịch mới', msg);
    upsertHold(u.id, t);
    P('UPDATE ecosystem_holds SET reminders = reminders + 1, last_reminded_at = ?, updated_at = ? WHERE user_id = ?').run(t, t, u.id);
    audit.log(me, 'ecosystem.remind', { targetType: 'user', targetId: u.id, payload: { idle_days: n ?? null, reminder: (h?.reminders || 0) + 1 }, ip: ctx.ip });
    ok(ctx.res, holdShape(holdRow(u.id)), 'sent');
  });

  route('POST', '/api/admin/users/:id/ecosystem/pause', async (ctx) => {
    const me = requireAdmin(app, ctx, 'links.decide');
    const u = holdUser(ctx);
    const b = await body(ctx);
    const reason = str(b.reason).slice(0, 500) || null; // internal note, never shown to the customer
    const h = holdRow(u.id);
    if (h?.paused_at) throw new HttpError(409, 'already_paused');
    const t = app.now();
    upsertHold(u.id, t);
    P(`UPDATE ecosystem_holds SET paused_at = ?, paused_by = ?, pause_reason = ?, resume_requested_at = NULL, resume_note = NULL, updated_at = ? WHERE user_id = ?`)
      .run(t, me.id, reason, t, u.id);
    audit.log(me, 'ecosystem.pause', { targetType: 'user', targetId: u.id, payload: { reason, reminders: h?.reminders || 0 }, ip: ctx.ip });
    const en = tplLang(u.locale) === 'en';
    const msg = en
      ? `Because the trading account you linked has had no trades for a long time, BackComTrader has paused ${PERKS.en} for your account. Your app account and rebates keep working as usual. When you trade again, open the Bot EA page in the app and press "I am trading again" to have them reopened.`
      : `Vì tài khoản giao dịch bạn liên kết đã lâu không phát sinh giao dịch, BackComTrader tạm khoá ${PERKS.vi} cho tài khoản của bạn. Tài khoản App và hoàn phí vẫn hoạt động bình thường. Khi giao dịch trở lại, bạn mở trang Bot EA trong App và bấm "Tôi đã giao dịch lại" để được mở lại.`;
    holdMail(u, 'ecosystem_paused', en ? 'The Bot EA, indicators and resources are paused' : 'Bot EA, indicator và tài nguyên đang tạm khoá', msg);
    ok(ctx.res, holdShape(holdRow(u.id)), 'updated');
  });

  route('POST', '/api/admin/users/:id/ecosystem/resume', async (ctx) => {
    const me = requireAdmin(app, ctx, 'links.decide');
    const u = holdUser(ctx);
    const h = holdRow(u.id);
    if (!h?.paused_at) throw new HttpError(409, 'not_paused');
    const t = app.now();
    P(`UPDATE ecosystem_holds SET paused_at = NULL, paused_by = NULL, pause_reason = NULL, reminders = 0, last_reminded_at = NULL,
      resume_requested_at = NULL, resume_note = NULL, resumed_at = ?, updated_at = ? WHERE user_id = ?`).run(t, t, u.id);
    audit.log(me, 'ecosystem.resume', { targetType: 'user', targetId: u.id, payload: { paused_at: iso(h.paused_at), requested: Boolean(h.resume_requested_at) }, ip: ctx.ip });
    const en = tplLang(u.locale) === 'en';
    const msg = en
      ? `BackComTrader has reopened ${PERKS.en} for your account. Thank you for trading with BackComTrader again.`
      : `BackComTrader đã mở lại ${PERKS.vi} cho tài khoản của bạn. Cảm ơn bạn đã tiếp tục giao dịch cùng BackComTrader.`;
    holdMail(u, 'ecosystem_resumed', en ? 'The Bot EA, indicators and resources are open again' : 'Đã mở lại Bot EA, indicator và tài nguyên', msg);
    ok(ctx.res, holdShape(holdRow(u.id)), 'updated');
  });

  // ============================================================================================== hand grants
  const VN = 7 * 3_600_000;
  /** 'YYYY-MM-DD' -> the end of that day in Vietnam time (ms); null / '' -> no end. */
  const endOfDay = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v));
    if (!m) throw new HttpError(422, 'validation_failed', { errors: { expires_at: ['invalid'] } });
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3] + 1) - VN;
    if (!Number.isFinite(t) || t <= app.now()) throw new HttpError(422, 'validation_failed', { errors: { expires_at: ['past'] } });
    return t;
  };
  route('GET', '/api/admin/access-grants', (ctx) => {
    requireAdmin(app, ctx, 'links.read');
    const q = ctx.url.searchParams;
    const args = [];
    let w = '';
    const s = str(q.get('search'));
    if (s) { const l = likeClause(['u.email', 'u.name', 'g.note'], s); w = 'WHERE ' + l.sql; args.push(...l.args); }
    const { page, perPage, offset } = pageParams(q, { perPage: 20 });
    const total = P(`SELECT COUNT(*) AS n FROM access_grants g JOIN users u ON u.id = g.user_id ${w}`).get(...args).n;
    const rows = P(`SELECT g.*, u.name AS u_name, u.email AS u_email, u.email_verified_at FROM access_grants g JOIN users u ON u.id = g.user_id ${w} ORDER BY g.updated_at DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    ok(ctx.res, { grants: rows.map((g) => ({ ...grantShape(g), user: { id: g.user_id, name: g.u_name, email: g.u_email, email_verified: Boolean(g.email_verified_at) } })), pagination: pageInfo(total, page, perPage, rows.length) });
  });
  route('PUT', '/api/admin/users/:id/access-grant', async (ctx) => {
    const me = requireAdmin(app, ctx, 'links.decide');
    const id = idParam(ctx);
    const u = users.byId(id);
    if (!u) return fail(ctx.res, 404, 'not_found');
    const b = await body(ctx);
    const partner = b.partner === true;
    const customer = partner || b.customer === true;
    if (!customer) throw new HttpError(422, 'validation_failed', { errors: { customer: ['required'] } });
    const expires = endOfDay(b.expires_at);
    const note = str(b.note).slice(0, 500) || null;
    const before = P('SELECT * FROM access_grants WHERE user_id = ?').get(id);
    const t = app.now();
    P(`INSERT INTO access_grants (user_id, customer, partner, expires_at, note, granted_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET customer = excluded.customer, partner = excluded.partner, expires_at = excluded.expires_at,
      note = excluded.note, granted_by = excluded.granted_by, updated_at = excluded.updated_at`).run(id, customer ? 1 : 0, partner ? 1 : 0, expires, note, me.id, t, t);
    audit.log(me, 'access_grant.set', { targetType: 'user', targetId: id, payload: { customer, partner, expires_at: iso(expires), note, before: grantShape(before) }, ip: ctx.ip });
    const en = tplLang(u.locale) === 'en';
    const what = partner ? (en ? 'partner perks (Bot EA, indicators, resources and Partner Training)' : 'đặc quyền đối tác (Bot EA, indicator, tài nguyên và Đào tạo đối tác)')
      : (en ? 'customer perks (Bot EA, indicators and resources)' : 'đặc quyền khách hàng (Bot EA, indicator và tài nguyên)');
    const until = expires ? (en ? ` until ${new Date(expires - 1 + VN).toISOString().slice(0, 10)}` : ` đến hết ngày ${new Date(expires - 1 + VN).toISOString().slice(0, 10).split('-').reverse().join('/')}`) : '';
    const msg = en ? `BackComTrader opened ${what} for your account${until}.` : `BackComTrader đã mở ${what} cho tài khoản của bạn${until}.`;
    if (!before || !grantShape(before).active) notifier.user(u, 'bot_ea_approved', msg, { link: '/app/bot-ea', force: true });
    ok(ctx.res, grantShape(P('SELECT * FROM access_grants WHERE user_id = ?').get(id)), 'updated');
  });
  route('DELETE', '/api/admin/users/:id/access-grant', (ctx) => {
    const me = requireAdmin(app, ctx, 'links.decide');
    const id = idParam(ctx);
    const before = P('SELECT * FROM access_grants WHERE user_id = ?').get(id);
    if (!before) return fail(ctx.res, 404, 'not_found');
    P('DELETE FROM access_grants WHERE user_id = ?').run(id);
    audit.log(me, 'access_grant.revoke', { targetType: 'user', targetId: id, payload: { before: grantShape(before) }, ip: ctx.ip });
    ok(ctx.res, null, 'deleted');
  });

  route('GET', '/api/admin/bot-ea/settings', (ctx) => {
    requireAdmin(app, ctx, 'settings.read');
    ok(ctx.res, { telegram_url: telegramUrl(), default_telegram_url: DEFAULT_TELEGRAM_URL, sheet_url: sheetUrl(), ib_link: IB_LINK, ib_links: recruitmentLinks(), brokers: brokerSlugs() });
  });
  route('PUT', '/api/admin/bot-ea/settings', async (ctx) => {
    const me = requireAdmin(app, ctx, 'settings.write');
    const b = await body(ctx);
    const before = settings.get(BOT_EA_SETTING);
    const value = { ...(before || {}) };
    const hasSheet = Object.prototype.hasOwnProperty.call(b, 'sheet_url');
    if (!hasSheet || Object.prototype.hasOwnProperty.call(b, 'telegram_url')) {
      const url = str(b.telegram_url);
      if (!validTelegramUrl(url)) throw new HttpError(422, 'validation_failed', { errors: { telegram_url: ['invalid'] } });
      value.telegram_url = url;
    }
    if (hasSheet) {
      const sheet = str(b.sheet_url);
      if (sheet && !validSheetUrl(sheet)) throw new HttpError(422, 'validation_failed', { errors: { sheet_url: ['invalid'] } });
      if (sheet) value.sheet_url = sheet; else delete value.sheet_url;
    }
    settings.set(BOT_EA_SETTING, value, me.id);
    audit.log(me, 'settings.update', { targetType: 'setting', targetId: BOT_EA_SETTING, payload: { before, after: value }, ip: ctx.ip });
    ok(ctx.res, { telegram_url: telegramUrl(), default_telegram_url: DEFAULT_TELEGRAM_URL, sheet_url: sheetUrl() }, 'saved');
  });
}
