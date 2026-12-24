// Admin core: me/permissions, dashboard, users (list, overview, edit, ban, e-mail change, view-as), settings,
// integrations status, audit log, system/jobs, consult inbox, Facebook leads, tickets, broadcast, uploads.
import { randomId, sha256, sign } from '../lib/crypto.mjs';
import { ok, fail, redirect, addCookie, serializeCookie, HttpError } from '../lib/http.mjs';
import { readMultipart } from '../lib/multipart.mjs';
import { tx } from '../lib/db.mjs';
import { fmt, num } from '../lib/money.mjs';
import { DEFAULTS, GOLD_TG_RE } from '../lib/settings.mjs';
import { EMAIL_RE } from '../lib/users.mjs';
import { isLocalAdmin, isReservedEmail } from '../lib/roles.mjs';
import {
  requireAdmin, requireUser, body, assertValid, str, optStr, bool, int, idParam, pageParams, pageInfo, limit, iso, likeClause, json, MIN, DAY,
} from '../lib/api.mjs';
import { txShape, TX_JOIN } from '../lib/shapes.mjs';
import { allowed as mailAllowed, bulkMeta } from '../mail/prefs.mjs';
import { appendSupportMessage, readSupportMessage, serveSupportAttachment, staffReadJoin, supportContents, unreadForStaff } from '../lib/support.mjs';
import { appBase } from '../lib/langs.mjs';

const BAN_PRESETS = ['Giả Mạo BackComTrader', 'Lừa Đảo Khách', 'Spam / Quảng Cáo', 'Gian Lận Hoàn Phí', 'Nick Ảo / Nick Trùng'];
const LEAD_STATUS = ['new', 'contacted', 'done', 'spam'];

export const USER_ROW = `SELECT u.*,
  (SELECT COUNT(*) FROM user_exchanges WHERE user_id = u.id) AS exchanges_count,
  (SELECT COUNT(*) FROM user_exchanges WHERE user_id = u.id AND status = 'approved') AS approved_exchanges_count,
  (SELECT COUNT(*) FROM user_forex_exchanges WHERE user_id = u.id) AS forex_connections,
  (SELECT COALESCE(SUM(trading_volume),0) FROM user_exchanges WHERE user_id = u.id) AS trading_volume,
  (SELECT COALESCE(SUM(backcom_cashback_cents),0) FROM user_exchanges WHERE user_id = u.id) AS backcom_cb,
  (SELECT COALESCE(SUM(exchange_cashback_cents),0) FROM user_exchanges WHERE user_id = u.id) AS exchange_cb,
  (SELECT a.balance_cents FROM wallets w JOIN ledger_accounts a ON a.id = w.account_id WHERE w.user_id = u.id) AS wallet_cents
  FROM users u`;

export function registerAdminCoreRoutes(route, app) {
  const { db, users, roles, settings, audit, mailer, notifier, sessions } = app;
  const P = (s) => db.prepare(s);
  const log = (ctx, actor, action, targetType, targetId, payload) => audit.log(actor, action, { targetType, targetId, payload, ip: ctx.ip });

  const lastBan = (id) => P(`SELECT * FROM user_bans WHERE user_id = ? ORDER BY id DESC LIMIT 1`).get(id);
  const adminUser = (u) => {
    const ban = lastBan(u.id);
    return {
      id: u.id, uid: u.uid, name: u.name, first_name: u.first_name, last_name: u.last_name, email: u.email, avatar: u.avatar,
      role: roles.roleOf(u), stored_role: u.role, status: u.status, country: u.country, tier: u.tier, phone: u.phone, zalo: u.zalo, facebook: u.facebook,
      address: u.address, gender: u.gender, birth: u.birth, email_verified_at: iso(u.email_verified_at), two_factor_enabled: Boolean(u.two_factor_enabled),
      telegram_username: u.telegram_username, referral_code: u.referral_code, referred_by: u.referred_by, email_notifications: Boolean(u.email_notifications),
      google_linked: Boolean(u.google_sub), has_password: Boolean(u.password_hash),
      exchanges_count: u.exchanges_count ?? 0, approved_exchanges_count: u.approved_exchanges_count ?? 0, forex_connections: u.forex_connections ?? 0,
      trading_volume: Math.round((u.trading_volume || 0) * 100) / 100, total_backcom_cashback_amount: fmt(u.backcom_cb || 0),
      total_exchange_cashback_amount: fmt(u.exchange_cb || 0), wallet_balance: fmt(u.wallet_cents || 0),
      ban: ban && ban.action === 'ban' ? { reason: ban.reason, at: iso(ban.at) } : null,
      created_at: iso(u.created_at), updated_at: iso(u.updated_at), last_login_at: iso(u.last_login_at), last_login_ip: u.last_login_ip,
    };
  };

  // ---------------------------------------------------------------------------------------------- me / dashboard
  route('GET', '/api/admin/me', (ctx) => {
    const u = requireAdmin(app, ctx, 'admin.access');
    ok(ctx.res, { user: users.toPublic(u), role: roles.roleOf(u), root: roles.isRoot(u), permissions: roles.permissions(u), features: venueFeatures() });
  });
  // Supported brokers (server/lib/supported.mjs): the admin UI lists only these venues and hides crypto-only screens
  // (crypto payout batches, Binance rate overrides, UID-transfer networks) while `crypto` is false.
  const venueFeatures = () => ({ supported: app.venues.list, crypto: app.venues.kindSupported('crypto'), forex: app.venues.kindSupported('forex') });
  route('GET', '/api/admin/features', (ctx) => { requireAdmin(app, ctx, 'admin.access'); ok(ctx.res, venueFeatures()); });

  route('GET', '/api/admin/dashboard/home', (ctx) => {
    requireAdmin(app, ctx, 'dashboard.read');
    const t = app.now();
    const dayStart = Date.UTC(new Date(t + 7 * 3_600_000).getUTCFullYear(), new Date(t + 7 * 3_600_000).getUTCMonth(), new Date(t + 7 * 3_600_000).getUTCDate()) - 7 * 3_600_000;
    const wd = P(`SELECT COUNT(*) AS count, COALESCE(SUM(amount_cents),0) AS total, MIN(created_at) AS oldest FROM transactions WHERE type = 'withdraw' AND source = 'user' AND status = 'pending'`).get();
    const cb = P(`SELECT COUNT(*) AS count, COALESCE(SUM(backcom_cents),0) AS total FROM crypto_payouts WHERE status = 'pending'`).get();
    const cbEx = P(`SELECT DISTINCT e.name FROM crypto_payouts c JOIN exchanges e ON e.id = c.exchange_id WHERE c.status = 'pending'`).all().map((r) => r.name);
    const ue = P(`SELECT COUNT(*) AS count, MIN(created_at) AS oldest FROM user_exchanges WHERE status = 'pending'`).get();
    const fx = P(`SELECT COUNT(*) AS count, MIN(created_at) AS oldest FROM user_forex_exchanges WHERE status = 'pending'`).get();
    const sumBetween = (sql, a, b) => P(sql).get(a, b).v;
    const cashToday = sumBetween(`SELECT COALESCE(SUM(amount_cents),0) AS v FROM transactions WHERE type = 'cashback' AND created_at >= ? AND created_at < ?`, dayStart, t + 1);
    const paid = (a, b) => P(`SELECT COALESCE(SUM(amount_cents),0) AS v, COUNT(*) AS n FROM transactions WHERE type = 'withdraw' AND source = 'user' AND status IN ('approved','completed') AND decided_at >= ? AND decided_at < ?`).get(a, b);
    const pt = paid(dayStart, t + 1), py = paid(dayStart - DAY, dayStart);
    const nu = (a, b) => P('SELECT COUNT(*) AS n FROM users WHERE created_at >= ? AND created_at < ?').get(a, b).n;
    const flow = P(`SELECT strftime('%Y-%m-%d', created_at / 1000, 'unixepoch', '+7 hours') AS date,
        COALESCE(SUM(CASE WHEN direction = 1 THEN amount_cents END),0) AS i, COALESCE(SUM(CASE WHEN direction = -1 AND status <> 'rejected' THEN amount_cents END),0) AS o
      FROM transactions WHERE created_at >= ? GROUP BY date ORDER BY date`).all(t - 30 * DAY);
    const byEx = P(`SELECT e.name AS exchange, e.logo, COALESCE(SUM(t.amount_cents),0) AS c, COUNT(DISTINCT t.user_id) AS users FROM transactions t JOIN exchanges e ON e.id = t.exchange_id
      WHERE t.type = 'cashback' AND t.created_at >= ? GROUP BY e.id ORDER BY c DESC LIMIT 12`).all(t - 30 * DAY);
    const recentUsers = P('SELECT id, name, email, created_at FROM users ORDER BY id DESC LIMIT 5').all().map((u) => ({ kind: 'new_user', id: u.id, name: u.name, email: u.email, at: iso(u.created_at) }));
    const recentTx = P(`${TX_JOIN} ORDER BY t.id DESC LIMIT 5`).all().map((x) => ({ kind: 'transaction', ...txShape(x, { admin: true }), at: iso(x.created_at) }));
    const recentLinks = P(`SELECT ue.id, ue.uid, ue.status, ue.created_at, e.name AS exchange, u.email FROM user_exchanges ue JOIN exchanges e ON e.id = ue.exchange_id JOIN users u ON u.id = ue.user_id ORDER BY ue.id DESC LIMIT 5`).all()
      .map((r) => ({ kind: 'connection', ...r, at: iso(r.created_at) }));
    const monthly = P(`SELECT strftime('%Y-%m', created_at / 1000, 'unixepoch') AS month, COALESCE(SUM(trading_volume),0) AS volume, COALESCE(SUM(cashback_cents),0) AS c
      FROM affiliate_data GROUP BY month ORDER BY month DESC LIMIT 12`).all();
    const life = P(`SELECT (SELECT COUNT(*) FROM users) AS customers, (SELECT COUNT(*) FROM user_exchanges WHERE status = 'approved') + (SELECT COUNT(*) FROM user_forex_exchanges WHERE status = 'approved') AS active_connections,
      (SELECT COALESCE(SUM(trading_volume),0) FROM affiliate_data) AS total_volume, (SELECT COALESCE(SUM(amount_cents),0) FROM transactions WHERE type = 'cashback') AS cb,
      (SELECT COALESCE(SUM(exchange_rebate_cents),0) FROM affiliate_data) AS exr`).get();
    ok(ctx.res, {
      pending: {
        withdrawals: { count: wd.count, total: num(wd.total), oldest_at: iso(wd.oldest), href: '/admin/requests' },
        crypto_batches: { count: cb.count, total: num(cb.total), exchanges: cbEx, href: '/admin/crypto-payouts' },
        crypto_connections: { count: ue.count, oldest_at: iso(ue.oldest), href: '/admin/user-exchanges?status=pending' },
        forex_connections: { count: fx.count, oldest_at: iso(fx.oldest), href: '/admin/user-forex-exchanges?status=pending' },
        ib_requests: { count: app.botEa.pendingCount(), href: '/admin/bot-ea' },
        tickets: { count: P("SELECT COUNT(*) AS n FROM tickets WHERE status = 'open'").get().n, href: '/admin/inbox?tab=tickets' },
        failed_jobs_24h: P('SELECT COUNT(*) AS n FROM job_runs WHERE ok = 0 AND started_at > ?').get(t - DAY).n,
      },
      today: {
        cashback: num(cashToday),
        cashback_count: P(`SELECT COUNT(*) AS n FROM transactions WHERE type = 'cashback' AND created_at >= ?`).get(dayStart).n,
        cashback_prev: num(sumBetween(`SELECT COALESCE(SUM(amount_cents),0) AS v FROM transactions WHERE type = 'cashback' AND created_at >= ? AND created_at < ?`, dayStart - DAY, dayStart)),
        paid_out: { value: num(pt.v), prev: num(py.v), requests: pt.n },
        new_users: { value: nu(dayStart, t + 1), prev: nu(dayStart - DAY, dayStart), logged_in: P('SELECT COUNT(*) AS n FROM users WHERE last_login_at >= ?').get(dayStart).n },
        new_connections: P('SELECT COUNT(*) AS n FROM user_exchanges WHERE created_at >= ?').get(dayStart).n + P('SELECT COUNT(*) AS n FROM user_forex_exchanges WHERE created_at >= ?').get(dayStart).n,
      },
      flow_30d: flow.map((r) => ({ date: r.date, in: num(r.i), out: num(r.o) })),
      by_exchange: byEx.map((r) => ({ exchange: r.exchange, logo: r.logo, cashback: num(r.c), users: r.users })),
      recent: [...recentUsers, ...recentTx, ...recentLinks].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 12),
      lifetime: { customers: life.customers, active_connections: life.active_connections, total_volume: Math.round(life.total_volume * 100) / 100, total_cashback: num(life.cb), backcom_paid: num(life.cb), exchange_rebated: num(life.exr) },
      monthly: monthly.map((m) => ({ month: m.month, volume: Math.round(m.volume * 100) / 100, cashback: num(m.c) })),
    });
  });

  // ---------------------------------------------------------------------------------------------- users
  route('GET', '/api/admin/users', (ctx) => {
    requireAdmin(app, ctx, 'users.read');
    const q = ctx.url.searchParams;
    const where = [];
    const args = [];
    const status = q.get('status');
    if (['active', 'inactive', 'suspended', 'pending', 'deleted'].includes(status)) { where.push('u.status = ?'); args.push(status); }
    const tier = q.get('tier');
    if (tier === 'basic') where.push(`(u.tier IS NULL OR u.tier = 'basic')`);
    else if (tier === 'vip') where.push(`u.tier IN ('vip1','vip2','vip3')`);
    else if (['vip1', 'vip2', 'vip3'].includes(tier)) { where.push('u.tier = ?'); args.push(tier); }
    const role = q.get('role');
    if (['user', 'staff', 'editor', 'admin'].includes(role)) { where.push('u.role = ?'); args.push(role); }
    const t = app.now();
    const seg = q.get('segment');
    if (seg === 'new7') { where.push('u.created_at >= ?'); args.push(t - 7 * DAY); }
    if (seg === 'unverified') where.push('u.email_verified_at IS NULL');
    if (seg === 'no_exchange') where.push('NOT EXISTS (SELECT 1 FROM user_exchanges WHERE user_id = u.id) AND NOT EXISTS (SELECT 1 FROM user_forex_exchanges WHERE user_id = u.id)');
    if (seg === 'has_cashback') where.push(`EXISTS (SELECT 1 FROM transactions WHERE user_id = u.id AND type = 'cashback')`);
    if (seg === 'has_balance') where.push('EXISTS (SELECT 1 FROM wallets w JOIN ledger_accounts a ON a.id = w.account_id WHERE w.user_id = u.id AND a.balance_cents > 0)');
    if (seg === 'dormant') { where.push('(u.last_login_at IS NULL OR u.last_login_at < ?)'); args.push(t - 30 * DAY); }
    const search = str(q.get('search') || q.get('email') || q.get('name') || q.get('q'));
    if (search) { const l = likeClause(['u.email', 'u.name', 'u.uid', 'u.phone', 'u.referral_code'], search); where.push(l.sql); args.push(...l.args); }
    const sortBy = ['created_at', 'last_login_at', 'email'].includes(q.get('sort_by')) ? q.get('sort_by') : 'created_at';
    const dir = q.get('sort_direction') === 'asc' ? 'ASC' : 'DESC';
    const { page, perPage, offset } = pageParams(q, { perPage: 20 });
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = P(`SELECT COUNT(*) AS n FROM users u ${w}`).get(...args).n;
    const rows = P(`${USER_ROW} ${w} ORDER BY u.${sortBy} ${dir}, u.id ${dir} LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    ok(ctx.res, { users: rows.map(adminUser), pagination: pageInfo(total, page, perPage, rows.length) });
  });

  route('GET', '/api/admin/users/select', (ctx) => {
    requireAdmin(app, ctx, 'users.read');
    const q = str(ctx.url.searchParams.get('q'));
    const n = Math.min(50, int(ctx.url.searchParams.get('limit'), 20) || 20);
    const l = q ? likeClause(['email', 'name', 'uid'], q) : null;
    ok(ctx.res, P(`SELECT id, uid, name, email, avatar FROM users ${l ? 'WHERE ' + l.sql : ''} ORDER BY id DESC LIMIT ?`).all(...(l ? l.args : []), n));
  });

  route('GET', '/api/admin/users/overview', (ctx) => {
    requireAdmin(app, ctx, 'users.read');
    const t = app.now();
    const c = (sql, ...a) => P(sql).get(...a).n;
    const signups = P(`SELECT strftime('%Y-%m-%d', created_at / 1000, 'unixepoch', '+7 hours') AS date, COUNT(*) AS count FROM users WHERE created_at >= ? GROUP BY date ORDER BY date`).all(t - 30 * DAY);
    const wallets = P(`SELECT COALESCE(SUM(a.balance_cents),0) AS total, SUM(a.balance_cents > 0) AS holders, COALESCE(MAX(a.balance_cents),0) AS max FROM wallets w JOIN ledger_accounts a ON a.id = w.account_id`).get();
    const total = c('SELECT COUNT(*) AS n FROM users');
    const verified = c('SELECT COUNT(*) AS n FROM users WHERE email_verified_at IS NOT NULL');
    const linked = c('SELECT COUNT(DISTINCT user_id) AS n FROM (SELECT user_id FROM user_exchanges UNION SELECT user_id FROM user_forex_exchanges)');
    const approved = c(`SELECT COUNT(DISTINCT user_id) AS n FROM (SELECT user_id FROM user_exchanges WHERE status = 'approved' UNION SELECT user_id FROM user_forex_exchanges WHERE status = 'approved')`);
    const earned = c(`SELECT COUNT(DISTINCT user_id) AS n FROM transactions WHERE type = 'cashback'`);
    const top = P(`SELECT u.id, u.name, u.email, COALESCE(SUM(t.amount_cents),0) AS c FROM transactions t JOIN users u ON u.id = t.user_id WHERE t.type = 'cashback' GROUP BY u.id ORDER BY c DESC LIMIT 10`).all();
    ok(ctx.res, {
      total, vip: c(`SELECT COUNT(*) AS n FROM users WHERE tier IN ('vip1','vip2','vip3')`),
      new: { d7: c('SELECT COUNT(*) AS n FROM users WHERE created_at >= ?', t - 7 * DAY), d30: c('SELECT COUNT(*) AS n FROM users WHERE created_at >= ?', t - 30 * DAY) },
      signups,
      active: { d7: c('SELECT COUNT(*) AS n FROM users WHERE last_login_at >= ?', t - 7 * DAY), dormant30: c('SELECT COUNT(*) AS n FROM users WHERE last_login_at IS NULL OR last_login_at < ?', t - 30 * DAY) },
      wallets: { total: num(wallets.total), holders: wallets.holders || 0, max: num(wallets.max) },
      verified, twofa: c('SELECT COUNT(*) AS n FROM users WHERE two_factor_enabled = 1'), telegram: c('SELECT COUNT(*) AS n FROM users WHERE telegram_id IS NOT NULL'),
      funnel: [{ key: 'registered', label: 'Registered', count: total }, { key: 'verified', label: 'Verified email', count: verified },
        { key: 'linked', label: 'Linked an account', count: linked }, { key: 'approved', label: 'Approved link', count: approved }, { key: 'earned', label: 'Earned a rebate', count: earned }],
      countries: P(`SELECT country AS code, COUNT(*) AS count FROM users WHERE country IS NOT NULL GROUP BY country ORDER BY count DESC LIMIT 20`).all(),
      top_customers: top.map((r) => ({ id: r.id, name: r.name, email: r.email, cashback: num(r.c) })),
    });
  });

  const getUser = (ctx) => {
    const u = P(`${USER_ROW} WHERE u.id = ?`).get(idParam(ctx));
    if (!u) throw new HttpError(404, 'not_found');
    return u;
  };
  route('GET', '/api/admin/users/:id', (ctx) => {
    requireAdmin(app, ctx, 'users.read');
    const u = getUser(ctx);
    const w = app.ledger.wallet(u.id);
    const access = app.botEa.eligibility(u.id);
    const accounts = P(`SELECT f.id, e.slug AS broker, e.name, COALESCE(NULLIF(f.account_number,''),f.uid) AS account, f.status,
      f.rebate_earned_cents, f.trading_lots FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id
      WHERE f.user_id = ? ORDER BY f.updated_at DESC, f.id DESC`).all(u.id).filter((row) => app.venues.has(row.broker));
    const tickets = P('SELECT id, subject, status FROM tickets WHERE user_id = ? ORDER BY updated_at DESC, id DESC LIMIT 5').all(u.id);
    const exness = app.exness?.configured ? app.exness.userStats(u.id) : null; // live Exness API numbers (lots, reward, paid by Exness)
    ok(ctx.res, { ...adminUser(u), wallet: { id: w.id, balance: fmt(w.balance_cents), hold: fmt(w.hold_cents) }, points: app.rewards.points(u.id),
      service: { accounts, exness, tickets, ib_status: access.ib?.status ?? null,
        resources: u.status === 'active' && app.botEa.resourceAccess(u), training: u.status === 'active' && app.botEa.trainingAccess(u), grant: app.botEa.grant(u.id), hold: app.botEa.hold(u.id), qualifies: access.qualifies,
        bot_ea_account: P(`SELECT account FROM bot_ea_activations WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1`).get(u.id)?.account ?? null, email_verified: Boolean(u.email_verified_at) },
      referrals_count: P('SELECT COUNT(*) AS n FROM users WHERE referred_by = ?').get(u.id).n });
  });

  route('PUT', '/api/admin/users/:id', async (ctx) => {
    const me = requireAdmin(app, ctx, 'users.write');
    const u = getUser(ctx);
    const b = await body(ctx);
    const e = {};
    const f = {};
    const s = (k, max, re) => {
      if (!(k in b)) return;
      const v = optStr(b[k]);
      if (v && (v.length > max || (re && !re.test(v)))) e[k] = ['invalid']; else f[k] = v;
    };
    s('first_name', 100); s('last_name', 100); s('country', 10, /^[A-Za-z]{2,10}$/); s('phone', 20, /^\+?[0-9 ().-]{6,20}$/); s('zalo', 20, /^\+?[0-9 ().-]{6,20}$/);
    s('facebook', 500, /^https?:\/\/(www\.|m\.)?(facebook|fb)\.com\//i); s('address', 500); s('birth', 10, /^\d{4}-\d{2}-\d{2}$/);
    if ('gender' in b) { if (b.gender && !['male', 'female', 'other'].includes(b.gender)) e.gender = ['invalid']; else f.gender = b.gender || null; }
    if ('tier' in b) { if (b.tier && !['basic', 'vip1', 'vip2', 'vip3'].includes(b.tier)) e.tier = ['invalid']; else f.tier = b.tier || null; }
    if ('status' in b) { if (!['active', 'inactive', 'suspended'].includes(b.status)) e.status = ['invalid']; else f.status = b.status; }
    if ('email_notifications' in b) f.email_notifications = bool(b.email_notifications) ? 1 : 0;
    if ('role' in b && b.role !== u.role) {
      throw new HttpError(403, 'role_managed_by_configuration');
    }
    if (u.id === me.id && f.status && f.status !== 'active') throw new HttpError(422, 'cannot_suspend_self');
    assertValid(e);
    if (f.first_name !== undefined || f.last_name !== undefined) f.name = [f.first_name ?? u.first_name, f.last_name ?? u.last_name].filter(Boolean).join(' ') || u.name;
    const keys = Object.keys(f);
    if (keys.length) {
      P(`UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...keys.map((k) => f[k]), app.now(), u.id);
      if (f.status && f.status !== 'active') sessions.destroyAllForUser(u.id);
      const diff = {};
      for (const k of keys) if (u[k] !== f[k]) diff[k] = [u[k] ?? null, f[k]];
      log(ctx, me, 'user.update', 'user', u.id, diff);
    }
    ok(ctx.res, adminUser(P(`${USER_ROW} WHERE u.id = ?`).get(u.id)), 'updated');
  });

  route('DELETE', '/api/admin/users/:id', (ctx) => {
    const me = requireAdmin(app, ctx, 'users.write');
    const u = getUser(ctx);
    if (u.id === me.id) throw new HttpError(422, 'cannot_delete_self');
    const w = app.ledger.wallet(u.id);
    if (w.balance_cents !== 0 || w.hold_cents !== 0) throw new HttpError(409, 'wallet_not_empty', { data: { balance: fmt(w.balance_cents), hold: fmt(w.hold_cents) } });
    P(`UPDATE users SET status = 'deleted', updated_at = ? WHERE id = ?`).run(app.now(), u.id);
    sessions.destroyAllForUser(u.id);
    log(ctx, me, 'user.delete', 'user', u.id, { email: u.email });
    ok(ctx.res, null, 'deleted');
  });

  route('GET', '/api/admin/users/:id/attribution', (ctx) => {
    requireAdmin(app, ctx, 'users.read');
    const u = getUser(ctx);
    ok(ctx.res, { method: u.google_sub ? 'google' : 'email', first: null, last: null, referred_by: u.referred_by });
  });

  route('POST', '/api/admin/users/:id/email', async (ctx) => {
    const me = requireAdmin(app, ctx, 'users.root');
    const u = getUser(ctx);
    if (u.id === me.id) throw new HttpError(422, 'admin_email_managed_by_configuration');
    const b = await body(ctx);
    const email = str(b.email).toLowerCase();
    const reason = str(b.reason);
    const e = {};
    if (!EMAIL_RE.test(email) || email.length > 191) e.email = ['invalid'];
    else if (isReservedEmail(email) || isLocalAdmin(u)) e.email = ['reserved']; // the local admin keeps its reserved address
    else if (email === String(u.email).toLowerCase()) e.email = ['same'];
    else if (users.byEmail(email)) e.email = ['taken'];
    if (reason.length < 3) e.reason = ['min'];
    assertValid(e);
    tx(db, () => {
      P('UPDATE users SET email = ?, email_verified_at = NULL, google_sub = NULL, updated_at = ? WHERE id = ?').run(email, app.now(), u.id);
      P('INSERT INTO email_change_log (user_id, old_email, new_email, reason, by_id, at) VALUES (?,?,?,?,?,?)').run(u.id, u.email, email, reason, me.id, app.now());
    });
    sessions.destroyAllForUser(u.id);
    log(ctx, me, 'user.email_change', 'user', u.id, { from: u.email, to: email, reason });
    ok(ctx.res, adminUser(P(`${USER_ROW} WHERE u.id = ?`).get(u.id)), 'email_changed');
  });

  route('GET', '/api/admin/users/:id/ban', (ctx) => {
    requireAdmin(app, ctx, 'users.read');
    const u = getUser(ctx);
    const hist = P(`SELECT b.*, a.email AS by_email FROM user_bans b LEFT JOIN users a ON a.id = b.by_id WHERE b.user_id = ? ORDER BY b.id DESC`).all(u.id);
    const last = hist[0];
    ok(ctx.res, {
      banned: Boolean(last && last.action === 'ban'), reason: last?.action === 'ban' ? last.reason : null, note: last?.note ?? null, at: iso(last?.at), by: last?.by_email ?? null,
      presets: BAN_PRESETS, history: hist.map((h) => ({ action: h.action, reason: h.reason, note: h.note, at: iso(h.at), by: h.by_email })),
    });
  });
  route('POST', '/api/admin/users/:id/ban', async (ctx) => {
    const me = requireAdmin(app, ctx, 'users.ban');
    const u = getUser(ctx);
    const b = await body(ctx);
    const action = b.action;
    const reason = str(b.reason);
    if (!['ban', 'unban'].includes(action)) throw new HttpError(422, 'validation_failed', { errors: { action: ['invalid'] } });
    if (action === 'ban' && reason.length < 3) throw new HttpError(422, 'validation_failed', { errors: { reason: ['min'] } });
    if (u.id === me.id || roles.isRoot(u)) throw new HttpError(422, 'cannot_ban_admin');
    tx(db, () => {
      P('INSERT INTO user_bans (user_id, action, reason, note, by_id, at) VALUES (?,?,?,?,?,?)').run(u.id, action, reason || null, optStr(b.note), me.id, app.now());
      P('UPDATE users SET status = ?, updated_at = ? WHERE id = ?').run(action === 'ban' ? 'suspended' : 'active', app.now(), u.id);
    });
    if (action === 'ban') sessions.destroyAllForUser(u.id);
    log(ctx, me, `user.${action}`, 'user', u.id, { reason, note: optStr(b.note) });
    ok(ctx.res, adminUser(P(`${USER_ROW} WHERE u.id = ?`).get(u.id)), action === 'ban' ? 'banned' : 'unbanned');
  });

  route('POST', '/api/admin/users/:id/view-as', (ctx) => {
    const me = requireAdmin(app, ctx, 'users.root');
    const u = getUser(ctx);
    const token = randomId(24);
    const t = app.now();
    P('INSERT INTO view_as_tokens (token_hash, admin_id, user_id, created_at, expires_at) VALUES (?,?,?,?,?)').run(sha256(token), me.id, u.id, t, t + 30 * MIN);
    log(ctx, me, 'user.view_as', 'user', u.id, { expires_at: iso(t + 30 * MIN) });
    ok(ctx.res, { token, url: `/api/view-as/start?token=${encodeURIComponent(token)}`, expires_at: iso(t + 30 * MIN), read_only: true });
  });
  route('GET', '/api/view-as/start', (ctx) => {
    const me = requireUser(ctx);
    const token = String(ctx.url.searchParams.get('token') || '');
    const row = token ? P('SELECT * FROM view_as_tokens WHERE token_hash = ?').get(sha256(token)) : null;
    if (!row || row.admin_id !== me.id || row.ended_at || row.expires_at <= app.now()) return fail(ctx.res, 403, 'forbidden');
    addCookie(ctx.res, serializeCookie(app.config.secureCookies ? '__Host-bct_viewas' : 'bct_viewas', sign(app.keys.viewAs, token), {
      maxAge: Math.floor((row.expires_at - app.now()) / 1000), secure: app.config.secureCookies, path: '/',
    }));
    redirect(ctx.res, '/app/dashboard?view_as=1');
  });

  route('GET', '/api/admin/users/:id/cashback-withdrawal-history', (ctx) => {
    requireAdmin(app, ctx, 'transactions.read');
    const u = getUser(ctx);
    const { page, perPage, offset } = pageParams(ctx.url.searchParams, { perPage: 15 });
    const total = P(`SELECT COUNT(*) AS n FROM transactions WHERE user_id = ?`).get(u.id).n;
    const rows = P(`${TX_JOIN} WHERE t.user_id = ? ORDER BY t.id DESC LIMIT ? OFFSET ?`).all(u.id, perPage, offset);
    ok(ctx.res, { transactions: rows.map((x) => txShape(x, { admin: true })), pagination: pageInfo(total, page, perPage, rows.length) });
  });

  // ---------------------------------------------------------------------------------------------- settings
  route('GET', '/api/admin/settings', (ctx) => { requireAdmin(app, ctx, 'settings.read'); ok(ctx.res, settings.list()); });
  route('PUT', '/api/admin/settings', async (ctx) => {
    const me = requireAdmin(app, ctx, 'settings.write');
    const b = await body(ctx, 256 * 1024);
    const key = str(b.key);
    if (!(key in DEFAULTS) && key !== 'system.jobs' && key !== 'treasury.balances') throw new HttpError(422, 'validation_failed', { errors: { key: ['unknown'] } });
    if (!b.value || typeof b.value !== 'object') throw new HttpError(422, 'validation_failed', { errors: { value: ['invalid'] } });
    if (key === 'gold' && !GOLD_TG_RE.test(String(b.value.telegram_url || ''))) throw new HttpError(422, 'validation_failed', { errors: { telegram_url: ['must_be_t_me_https'] } });
    if (key === 'withdraw.networks') {
      for (const [code, n] of Object.entries(b.value)) {
        if (!/^[a-z0-9_]{2,40}$/.test(code) || !n || typeof n !== 'object') throw new HttpError(422, 'validation_failed', { errors: { [code]: ['invalid'] } });
        if (Number(n.fee) >= Number(n.min_amount)) throw new HttpError(422, 'validation_failed', { errors: { [`${code}.fee`]: ['fee_must_be_below_min'] } });
      }
    }
    const before = settings.get(key);
    settings.set(key, b.value, me.id);
    log(ctx, me, 'settings.update', 'setting', key, { before, after: b.value });
    ok(ctx.res, settings.list().find((s) => s.key === key), 'saved');
  });
  route('DELETE', '/api/admin/settings', async (ctx) => {
    const me = requireAdmin(app, ctx, 'settings.write');
    const b = await body(ctx);
    const key = str(b.key);
    settings.reset(key);
    log(ctx, me, 'settings.reset', 'setting', key, null);
    ok(ctx.res, null, 'reset');
  });

  // ---------------------------------------------------------------------------------------------- integrations, audit, system
  route('GET', '/api/admin/integrations', (ctx) => {
    requireAdmin(app, ctx, 'integrations.read');
    ok(ctx.res, app.integrations.status(app.config, mailer, app.venues));
  });
  route('POST', '/api/admin/integrations/:provider/check-uid', async (ctx) => {
    requireAdmin(app, ctx, 'links.decide');
    const b = await body(ctx);
    const a = [...app.integrations.adapters.values()].find((x) => x.meta.provider === ctx.params.provider);
    if (!a) return fail(ctx.res, 404, 'not_found');
    if (!a.configured) return fail(ctx.res, 503, 'integration_not_configured');
    try { const { raw, ...r } = await a.checkUid(str(b.uid)); ok(ctx.res, r); } catch (e) { fail(ctx.res, 502, 'integration_error', null, { message: e.message }); }
  });

  route('GET', '/api/admin/audit-log', (ctx) => {
    requireAdmin(app, ctx, 'audit.read');
    const q = ctx.url.searchParams;
    const where = [];
    const args = [];
    for (const k of ['target_type', 'target_id', 'action']) if (q.get(k)) { where.push(`${k} = ?`); args.push(q.get(k)); }
    if (int(q.get('actor_id'))) { where.push('actor_id = ?'); args.push(int(q.get('actor_id'))); }
    const { page, perPage, offset } = pageParams(q, { perPage: 50 });
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = P(`SELECT COUNT(*) AS n FROM audit_log ${w}`).get(...args).n;
    const rows = P(`SELECT * FROM audit_log ${w} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    ok(ctx.res, { items: rows.map((r) => ({ ...r, payload: json(r.payload), created_at: iso(r.created_at) })), pagination: pageInfo(total, page, perPage, rows.length) });
  });
  route('GET', '/api/admin/audit-log/verify', (ctx) => {
    requireAdmin(app, ctx, 'audit.read');
    ok(ctx.res, { audit: audit.verify(), ledger: app.ledger.check() });
  });

  route('GET', '/api/admin/system', (ctx) => {
    requireAdmin(app, ctx, 'system.read');
    const t0 = performance.now();
    db.prepare('SELECT 1').get();
    const dbMs = Math.round((performance.now() - t0) * 100) / 100;
    const mem = process.memoryUsage();
    const q = P(`SELECT SUM(status = 'queued') AS waiting, SUM(status = 'failed' AND created_at > ?) AS failed_24h FROM mail_outbox`).get(app.now() - DAY);
    // The base snapshot (src/api/admin.md) plus the /admin UI's fields from admin-ops.mjs (disk, status strip, exchange tables).
    const x = app.systemExtras ? app.systemExtras() : {};
    ok(ctx.res, {
      ...x,
      server: { node: process.version, uptime: Math.round(process.uptime()), rss_mb: Math.round(mem.rss / 1048576), heap_mb: Math.round(mem.heapUsed / 1048576), pid: process.pid, ...(x.server || {}) },
      db: { ok: true, ms: dbMs, ...(x.db || {}) }, redis: x.redis || null,
      queue: { waiting: q.waiting || 0, running: 0, failed_24h: q.failed_24h || 0, last_error: P(`SELECT last_error FROM mail_outbox WHERE last_error IS NOT NULL ORDER BY id DESC LIMIT 1`).get()?.last_error || null, ...(x.queue || {}) },
      jobs: app.jobs ? app.jobs.list() : [],
      ledger: app.ledger.check().ok,
    });
  });
  route('GET', '/api/admin/system/jobs', (ctx) => {
    requireAdmin(app, ctx, 'system.read');
    if (ctx.url.searchParams.get('part') === 'logs') {
      const job = ctx.url.searchParams.get('job');
      const rows = job ? P('SELECT * FROM job_runs WHERE job = ? ORDER BY id DESC LIMIT 300').all(job) : P('SELECT * FROM job_runs ORDER BY id DESC LIMIT 300').all();
      return ok(ctx.res, rows.map((r) => ({ at: iso(r.started_at), job: r.job, level: r.ok === 0 ? 'error' : 'info', msg: r.error || r.info })));
    }
    ok(ctx.res, app.jobs.list());
  });
  route('POST', '/api/admin/system/jobs', async (ctx) => {
    const me = requireAdmin(app, ctx, 'settings.write');
    const b = await body(ctx);
    if (!app.jobs.defs[b.key]) return fail(ctx.res, 404, 'not_found');
    if (b.action === 'run') {
      log(ctx, me, 'job.run', 'job', b.key, null);
      return ok(ctx.res, await app.jobs.run(b.key));
    }
    if (b.action === 'enable' || b.action === 'disable') {
      const s = { ...(settings.get('system.jobs') || {}), [b.key]: b.action === 'enable' };
      settings.set('system.jobs', s, me.id);
      log(ctx, me, `job.${b.action}`, 'job', b.key, null);
      return ok(ctx.res, app.jobs.list());
    }
    fail(ctx.res, 422, 'validation_failed', { action: ['invalid'] });
  });

  // ---------------------------------------------------------------------------------------------- consult inbox + FB leads
  const leadList = (ctx, table, cols) => {
    const q = ctx.url.searchParams;
    const where = [];
    const args = [];
    if (LEAD_STATUS.includes(q.get('status'))) { where.push('l.status = ?'); args.push(q.get('status')); }
    if (table === 'fb_leads' && q.get('group')) { where.push('l.group_name = ?'); args.push(q.get('group')); }
    const s = str(q.get('q'));
    if (s) { const l = likeClause(cols.map((c) => 'l.' + c), s); where.push(l.sql); args.push(...l.args); }
    const { page, perPage, offset } = pageParams(q, { perPage: 30 });
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = P(`SELECT COUNT(*) AS n FROM ${table} l ${w}`).get(...args).n;
    const rows = P(`SELECT l.*, h.email AS handled_by_email FROM ${table} l LEFT JOIN users h ON h.id = l.handled_by ${w} ORDER BY l.id DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    const counts = Object.fromEntries(LEAD_STATUS.map((st) => [st, 0]));
    for (const r of P(`SELECT status, COUNT(*) AS n FROM ${table} GROUP BY status`).all()) counts[r.status] = r.n;
    return { rows, counts, pagination: pageInfo(total, page, perPage, rows.length) };
  };
  const consultShape = (l) => ({
    id: l.id, name: l.name, phone: l.phone, email: l.email, telegram: l.telegram, zalo: l.zalo, exchange: l.exchange, source: l.source, page: l.page,
    locale: l.locale, country: l.country, ip_hash10: l.ip ? sha256('ip:' + l.ip).slice(0, 10) : null,
    app_user_id: l.app_user_id ?? (users.byEmail(l.email)?.id || null), status: l.status, note: l.note, handled_by: l.handled_by_email || null,
    created_at: iso(l.created_at), updated_at: iso(l.updated_at),
  });
  route('GET', '/api/admin/consult', (ctx) => {
    requireAdmin(app, ctx, 'consult.read');
    const r = leadList(ctx, 'consult_leads', ['name', 'email', 'phone', 'telegram']);
    ok(ctx.res, { items: r.rows.map(consultShape), counts: r.counts, pagination: r.pagination });
  });
  const patchLead = (table) => async (ctx) => {
    const me = requireAdmin(app, ctx, 'consult.write');
    const id = idParam(ctx);
    const b = await body(ctx);
    const row = P(`SELECT * FROM ${table} WHERE id = ?`).get(id);
    if (!row) return fail(ctx.res, 404, 'not_found');
    const e = {};
    if ('status' in b && !LEAD_STATUS.includes(b.status)) e.status = ['invalid'];
    if ('note' in b && str(b.note).length > 2000) e.note = ['max'];
    assertValid(e);
    P(`UPDATE ${table} SET status = COALESCE(?, status), note = CASE WHEN ? THEN ? ELSE note END, handled_by = ?, updated_at = ? WHERE id = ?`)
      .run(b.status ?? null, 'note' in b ? 1 : 0, optStr(b.note), me.id, app.now(), id);
    log(ctx, me, `${table === 'fb_leads' ? 'fb_lead' : 'consult'}.update`, table, id, { status: b.status, note: 'note' in b });
    const out = P(`SELECT l.*, h.email AS handled_by_email FROM ${table} l LEFT JOIN users h ON h.id = l.handled_by WHERE l.id = ?`).get(id);
    ok(ctx.res, table === 'consult_leads' ? consultShape(out) : fbShape(out), 'updated');
  };
  route('PATCH', '/api/admin/consult/:id', patchLead('consult_leads'));

  const fbShape = (l) => ({ id: l.id, name: l.name, phone: l.phone, group: l.group_name, answers: json(l.answers, []), fb_profile: l.fb_profile,
    first_seen_at: iso(l.first_seen_at), app_user_id: l.app_user_id, status: l.status, note: l.note, handled_by: l.handled_by_email || null, created_at: iso(l.created_at) });
  route('GET', '/api/admin/fb-leads', (ctx) => {
    requireAdmin(app, ctx, 'consult.read');
    const r = leadList(ctx, 'fb_leads', ['name', 'phone', 'answers', 'group_name']);
    ok(ctx.res, { items: r.rows.map(fbShape), counts: r.counts, groups: P('SELECT DISTINCT group_name FROM fb_leads WHERE group_name IS NOT NULL ORDER BY 1').all().map((x) => x.group_name), pagination: r.pagination });
  });
  route('PATCH', '/api/admin/fb-leads/:id', patchLead('fb_leads'));
  // Ingest for the Chrome extension (ADM-18): Authorization: Bearer <FB_LEADS_INGEST_TOKEN>; body {leads:[{name, phone, group, answers[], fb_profile}]}
  app.csrfExempt.add('/api/integrations/fb-leads');
  route('POST', '/api/integrations/fb-leads', async (ctx) => {
    const token = String(ctx.req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!app.config.fbLeadsToken) return fail(ctx.res, 503, 'integration_not_configured');
    if (!token || sha256(token) !== sha256(app.config.fbLeadsToken)) return fail(ctx.res, 401, 'unauthenticated');
    limit(app, `fb-ingest:${ctx.ip}`, 60, MIN);
    const b = await body(ctx, 256 * 1024);
    const leads = Array.isArray(b.leads) ? b.leads.slice(0, 200) : [];
    let inserted = 0;
    const t = app.now();
    for (const l of leads) {
      const name = str(l.name).slice(0, 120);
      if (!name) continue;
      const r = P(`INSERT OR IGNORE INTO fb_leads (name, phone, group_name, answers, fb_profile, first_seen_at, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)`)
        .run(name, optStr(l.phone)?.slice(0, 32) ?? null, optStr(l.group)?.slice(0, 200) ?? null, JSON.stringify(Array.isArray(l.answers) ? l.answers.slice(0, 20).map((x) => String(x).slice(0, 500)) : []),
          optStr(l.fb_profile)?.slice(0, 300) ?? null, t, t, t);
      inserted += r.changes;
    }
    ok(ctx.res, { received: leads.length, inserted }, 'ok', 201);
  });

  // ---------------------------------------------------------------------------------------------- tickets
  const guestJoin = 'LEFT JOIN support_guest_tickets g ON g.ticket_id=t.id';
  const ticketRow = (t) => ({ id: t.id, subject: t.subject, category: t.category, status: t.status, guest: Boolean(t.g_name),
    user: t.g_name ? { id: null, name: t.g_name === 'Guest visitor' ? `Guest #${t.id}` : t.g_name, email: null } : { id: t.user_id, name: t.u_name, email: t.u_email },
    unread: Boolean(t.staff_unread), last_content: t.last_content ?? null,
    created_at: iso(t.created_at), updated_at: iso(t.updated_at) });
  route('GET', '/api/admin/tickets', (ctx) => {
    const me = requireAdmin(app, ctx, 'tickets.read');
    const q = ctx.url.searchParams;
    const where = [];
    const args = [me.id];
    if (q.get('unread') === '1') where.push(unreadForStaff);
    if (q.get('visitor') === '1') where.push('g.ticket_id IS NOT NULL');
    if (['open', 'pending', 'closed'].includes(q.get('status'))) { where.push('t.status = ?'); args.push(q.get('status')); }
    if (q.get('category')) { where.push('t.category = ?'); args.push(q.get('category')); }
    const s = str(q.get('q'));
    if (s) {
      if (/^#?\d+$/.test(s)) { where.push('t.id = ?'); args.push(Number(s.replace('#', ''))); } else { const l = likeClause(['t.subject', 'u.email', 'u.name', 'g.display_name'], s); where.push(l.sql); args.push(...l.args); }
    }
    const { page, perPage, offset } = pageParams(q, { perPage: 30 });
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const from = `FROM tickets t JOIN users u ON u.id = t.user_id ${staffReadJoin} ${guestJoin}`;
    const order = q.get('sort') === 'activity' ? 't.updated_at DESC, t.id DESC' : "staff_unread DESC, t.status='open' DESC, t.updated_at DESC, t.id DESC";
    const total = P(`SELECT COUNT(*) AS n ${from} ${w}`).get(...args).n;
    const rows = P(`SELECT t.*, u.name AS u_name, u.email AS u_email, g.display_name AS g_name, ${unreadForStaff} AS staff_unread,
      (SELECT substr(c.content,1,180) FROM ticket_contents c WHERE c.ticket_id=t.id ORDER BY c.id DESC LIMIT 1) AS last_content
      ${from} ${w} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    ok(ctx.res, { tickets: rows.map(ticketRow), pagination: pageInfo(total, page, perPage, rows.length) });
  });
  const ticketDetail = (id) => {
    const t = P(`SELECT t.*, u.name AS u_name, u.email AS u_email, g.display_name AS g_name
      FROM tickets t JOIN users u ON u.id = t.user_id ${guestJoin} WHERE t.id = ?`).get(id);
    if (!t) throw new HttpError(404, 'not_found');
    const wr = P('SELECT * FROM wallet_reviews WHERE ticket_id = ?').get(t.id);
    return { ...ticketRow(t), contents: supportContents(db, id, '/api/admin/tickets').map((c) => ({ id: c.id, author: c.author, content: c.content, attachments: c.attachments, created_at: iso(c.created_at) })),
      wallet_review: wr ? { id: wr.id, status: wr.status, network: wr.network, address: wr.address, decided_at: iso(wr.decided_at) } : null };
  };
  const markTicketRead = (ticketId, staffId, throughId) => {
    if (!throughId) return;
    P(`INSERT INTO ticket_staff_reads(ticket_id,staff_id,through_id) VALUES (?,?,?)
      ON CONFLICT(ticket_id,staff_id) DO UPDATE SET through_id=MAX(through_id,excluded.through_id)`).run(ticketId, staffId, throughId);
  };
  route('GET', '/api/admin/tickets/:id', (ctx) => {
    const me = requireAdmin(app, ctx, 'tickets.read');
    const ticket = ticketDetail(idParam(ctx));
    if (!ctx.viewAs) markTicketRead(ticket.id, me.id, ticket.contents.at(-1)?.id);
    ok(ctx.res, ticket);
  });
  route('GET', '/api/admin/tickets/:id/attachments/:fileId', (ctx) => {
    requireAdmin(app, ctx, 'tickets.read');
    serveSupportAttachment(ctx, db, idParam(ctx));
  });
  route('POST', '/api/admin/tickets/:id/contents', async (ctx) => {
    const me = requireAdmin(app, ctx, 'tickets.write');
    const id = idParam(ctx);
    limit(app, `staff-ticket-reply:${me.id}`, 180, 60 * MIN);
    const t = P('SELECT * FROM tickets WHERE id = ?').get(id);
    if (!t) return fail(ctx.res, 404, 'not_found');
    const message = await readSupportMessage(ctx);
    const { fields: b, content } = message;
    const now = app.now();
    tx(db, () => {
      const last = appendSupportMessage(db, id, 'staff', me.id, now, message);
      markTicketRead(id, me.id, last);
      P('UPDATE tickets SET status = ?, user_unread = 1, updated_at = ? WHERE id = ?').run(bool(b.close) ? 'closed' : 'pending', now, id);
    });
    const user = P('SELECT 1 FROM support_guest_tickets WHERE ticket_id=?').get(id) ? null : users.byId(t.user_id);
    if (user) {
      notifier.user(user, 'ticket_reply', user.locale === 'en' ? `Support replied to "${t.subject}".` : `Hỗ trợ đã trả lời "${t.subject}".`, {
        link: `/app/support/ticket?id=${id}`,
        mail: { template: 'generic', data: { subject: user.locale === 'en' ? `Support reply: ${t.subject}` : `Phản hồi hỗ trợ: ${t.subject}`, body: content || (user.locale === 'en' ? 'Open the conversation to view the attachment.' : 'Mở cuộc trò chuyện để xem tệp đính kèm.'), ctaUrl: `${app.config.appOrigin}${appBase(user.locale)}/support/ticket?id=${id}` } },
        force: true,
      });
    }
    log(ctx, me, 'ticket.reply', 'ticket', id, { close: bool(b.close) });
    ok(ctx.res, ticketDetail(id), 'replied', 201);
  });
  route('PUT', '/api/admin/tickets/:id', async (ctx) => {
    const me = requireAdmin(app, ctx, 'tickets.write');
    const id = idParam(ctx);
    const b = await body(ctx);
    if (!['open', 'pending', 'closed'].includes(b.status)) throw new HttpError(422, 'validation_failed', { errors: { status: ['invalid'] } });
    if (!P('UPDATE tickets SET status = ?, updated_at = ? WHERE id = ?').run(b.status, app.now(), id).changes) return fail(ctx.res, 404, 'not_found');
    log(ctx, me, 'ticket.status', 'ticket', id, { status: b.status });
    ok(ctx.res, ticketDetail(id));
  });

  // ---------------------------------------------------------------------------------------------- broadcast
  const audienceSql = {
    all: `SELECT * FROM users WHERE status = 'active' AND email_verified_at IS NOT NULL AND email_notifications = 1 AND email NOT LIKE '%.invalid'`,
    has_balance: `SELECT u.* FROM users u JOIN wallets w ON w.user_id = u.id JOIN ledger_accounts a ON a.id = w.account_id WHERE u.status = 'active' AND u.email_verified_at IS NOT NULL AND u.email_notifications = 1 AND u.email NOT LIKE '%.invalid' AND a.balance_cents > 0`,
    has_exchange: `SELECT u.* FROM users u WHERE u.status = 'active' AND u.email_verified_at IS NOT NULL AND u.email_notifications = 1 AND u.email NOT LIKE '%.invalid' AND EXISTS (SELECT 1 FROM user_exchanges WHERE user_id = u.id AND status = 'approved')`,
    no_exchange: `SELECT u.* FROM users u WHERE u.status = 'active' AND u.email_verified_at IS NOT NULL AND u.email_notifications = 1 AND u.email NOT LIKE '%.invalid' AND NOT EXISTS (SELECT 1 FROM user_exchanges WHERE user_id = u.id) AND NOT EXISTS (SELECT 1 FROM user_forex_exchanges WHERE user_id = u.id)`,
  };
  route('POST', '/api/admin/broadcast', async (ctx) => {
    const me = requireAdmin(app, ctx, 'broadcast.send');
    const b = await body(ctx);
    const e = {};
    const subject = str(b.subject), text = str(b.body);
    const audience = b.audience || 'all';
    if (!subject || subject.length > 200) e.subject = ['invalid'];
    if (!text || text.length > 10_000) e.body = ['invalid'];
    if (b.ctaUrl && !/^https?:\/\//i.test(String(b.ctaUrl))) e.ctaUrl = ['invalid'];
    if (!audienceSql[audience] && audience !== 'user_ids') e.audience = ['invalid'];
    assertValid(e);
    let targets = audience === 'user_ids'
      ? (Array.isArray(b.user_ids) ? b.user_ids.slice(0, 5000).map((id) => users.byId(Number(id))).filter((u) => u && u.status === 'active' && u.email_verified_at && !isReservedEmail(u.email)) : [])
      : P(audienceSql[audience]).all();
    if (b.locale === 'vi' || b.locale === 'en') targets = targets.filter((u) => u.locale === b.locale);
    if (b.dry_run) return ok(ctx.res, { recipients: targets.length, dry_run: true });
    if (!mailer.configured && !bool(b.in_app_only)) throw new HttpError(503, 'mail_not_configured');
    if (targets.length > 2000 && !bool(b.in_app_only)) throw new HttpError(422, 'too_many_recipients', { data: { recipients: targets.length, max: 2000 } });
    limit(app, `broadcast:${me.id}`, 5, 60 * MIN);
    for (const u of targets) {
      if (bool(b.in_app) || bool(b.in_app_only)) notifier.inApp(u, 'announcement', text.slice(0, 500), { title: subject, link: b.ctaUrl || null });
      // a group mail is a broadcast: opt-out respected, paced by the outbox (priority 2), one-click unsubscribe
      if (!bool(b.in_app_only) && mailAllowed(u, 'promotions')) {
        mailer.send('generic', { to: u.email, locale: u.locale, data: { name: u.name, subject, body: text, ctaUrl: b.ctaUrl, ctaLabel: b.ctaLabel, _category: 'promotions' },
          priority: 2, userId: u.id, category: 'promotions', ...bulkMeta(app, u, 'promotions') });
      }
    }
    const id = Number(P('INSERT INTO broadcasts (subject, body, audience, recipients, actor_id, created_at) VALUES (?,?,?,?,?,?)').run(subject, text, audience, targets.length, me.id, app.now()).lastInsertRowid);
    log(ctx, me, 'broadcast.send', 'broadcast', id, { audience, recipients: targets.length, subject });
    ok(ctx.res, { id, queued: targets.length }, 'queued', 202);
  });
  route('GET', '/api/admin/broadcasts', (ctx) => {
    requireAdmin(app, ctx, 'broadcast.send');
    ok(ctx.res, P('SELECT b.*, u.email AS actor_email FROM broadcasts b LEFT JOIN users u ON u.id = b.actor_id ORDER BY b.id DESC LIMIT 100').all()
      .map((r) => ({ id: r.id, subject: r.subject, audience: r.audience, recipients: r.recipients, by: r.actor_email, created_at: iso(r.created_at) })));
  });

  // ---------------------------------------------------------------------------------------------- uploads
  route('POST', '/api/admin/uploads', async (ctx) => {
    const me = requireAdmin(app, ctx, 'admin.access');
    if (!['posts.write', 'campaigns.write', 'events.write', 'rewards.write', 'exchanges.write', 'site.write'].some((p) => roles.can(me, p))) throw new HttpError(403, 'forbidden');
    const { files, fields } = await readMultipart(ctx.req, 6 * 1024 * 1024);
    const f = files[0];
    if (!f) throw new HttpError(422, 'validation_failed', { errors: { file: ['required'] } });
    const folder = /^[a-z-]{2,20}$/.test(fields.folder || '') ? fields.folder : 'media';
    const saved = app.storage.save(f.data, { kinds: ['image'], maxBytes: 5 * 1024 * 1024, folder, ownerId: me.id });
    log(ctx, me, 'upload.create', 'upload', saved.path, { size: saved.size, mime: saved.mime });
    ok(ctx.res, saved, 'uploaded', 201);
  });
}
