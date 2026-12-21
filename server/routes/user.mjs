// /api/user/* (and the few /api/transactions/*, /api/exchanges/* user calls): profile, wallet, rebate history,
// withdrawals (e-mail OTP), whitelist addresses, wallet reviews, UID links (crypto + forex), notifications, rewards,
// check-in, events, referral, tickets, settings. Same paths and response shapes as the source app (api-user.json).
import { createHash } from 'node:crypto';
import { ok, fail } from '../lib/http.mjs';
import { HttpError } from '../lib/http.mjs';
import { hashPassword, verifyPassword } from '../lib/crypto.mjs';
import { readMultipart } from '../lib/multipart.mjs';
import { tx } from '../lib/db.mjs';
import { toCents, fmt, num } from '../lib/money.mjs';
import { verifyTotp } from '../lib/totp.mjs';
import { unseal } from '../lib/crypto.mjs';
import {
  requireUser, requireVerified, body, assertValid, str, optStr, bool, int, idParam, pageParams, pageInfo, limit, dateStr, iso, json, MIN, DAY,
} from '../lib/api.mjs';
import { txShape, userExchangeShape, forexShape, exchangeShape, UE_JOIN, FX_JOIN } from '../lib/shapes.mjs';
import { URL_RE } from '../lib/users.mjs';
import { LOGIN_RE as XM_CLIENT_ID_RE } from '../integrations/xm-partner.mjs';
import { passwordErrors } from './auth.mjs';
import { isLang, tplLang, appBase } from '../lib/langs.mjs';
import { effectiveNetworks } from '../lib/settings.mjs';
import { CATEGORIES } from '../mail/prefs.mjs';

const UID_RE = /^[A-Za-z0-9_.@-]{3,64}$/;
const ADDRESS_RE = /^[A-Za-z0-9:_-]{3,128}$/;
const TICKET_CATEGORIES = ['general', 'account', 'withdraw', 'rebate', 'wallet_verification'];
// e-mail categories a customer can switch off (server/mail/prefs.mjs); transactional mail ignores them
const EMAIL_CATEGORIES = CATEGORIES;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Exness Turbo program (public page /vi/exness-turbo, app rules card): Vietnam-time months 01/11/2026 - 28/04/2027,
// +5 % .. +1 % of an order's commission by holding time, paid to the wallet by the 10th, under $1 carried over.
const TURBO = {
  start: '2026-10-31T17:00:00Z', end: '2027-04-28T23:59:59Z', min_payout: 1, pay_by_day: 10,
  tiers: [{ maxSeconds: 60, pct: 5 }, { maxSeconds: 120, pct: 4 }, { maxSeconds: 180, pct: 3 }, { maxSeconds: 240, pct: 2 }, { maxSeconds: 300, pct: 1 }],
};

export const maskEmail = (e) => String(e).replace(/^(.{2})[^@]*(@.*)$/, (_, a, b) => a + '***' + b);

/**
 * Forex link detail (GET /api/user/user-forex-exchanges/:id/rebates), the shape the app's rebate page reads:
 * {supported, syncing, estimate, manual, synced_at, history_from, daily[], monthly[], totals, accounts[], periods[]}.
 * Built only from what was really credited: each reconciliation run (forex_sync_runs: period "from~to", lots, rebate)
 * is one point dated at the end of its period. Brokers' reports carry no order count, so `orders` is null (not 0).
 */
export function forexRebates(link, runs, now) {
  const VN = 7 * 3_600_000;
  const day = (ms) => new Date(ms + VN).toISOString().slice(0, 10);
  const r2 = (x) => Math.round(x * 100) / 100;
  const points = runs.map((x) => {
    const to = /~(\d{4}-\d{2}-\d{2})$/.exec(String(x.period || ''));
    return { date: to ? to[1] : day(x.synced_at), reward: num(x.rebate_cents || 0), lots: Number(x.lots) || 0, volume: Number(x.volume) || 0 };
  });
  const byDay = new Map();
  for (const p of points) {
    const d = byDay.get(p.date) || { date: p.date, reward: 0, lots: 0, orders: null };
    d.reward = r2(d.reward + p.reward); d.lots = r2(d.lots + p.lots); byDay.set(p.date, d);
  }
  const daily = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
  const months = new Map();
  for (const d of daily) {
    const k = d.date.slice(0, 7);
    const m = months.get(k) || { month: k, reward: 0, lots: 0, orders: null };
    m.reward = r2(m.reward + d.reward); m.lots = r2(m.lots + d.lots); months.set(k, m);
  }
  const today = day(now);
  const cur = today.slice(0, 7);
  const t = new Date(now + VN);
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const weekFrom = day(now - 7 * 86_400_000);
  const sum = (f) => r2(daily.filter(f).reduce((a, b) => a + b.reward, 0));
  const total = num(link.rebate_earned_cents || 0);
  const lots = Number(link.trading_lots) || 0;
  const thisMonth = sum((d) => d.date.startsWith(cur)), lastMonth = sum((d) => d.date.startsWith(last));
  return {
    supported: true, syncing: false, estimate: false, manual: true,
    synced_at: iso(runs.length ? Math.max(...runs.map((x) => x.synced_at)) : link.last_sync_at),
    history_from: link.created_at ? day(link.created_at) : null,
    daily, monthly: [...months.values()],
    totals: { total, this_month: thisMonth, last_month: lastMonth, this_week: sum((d) => d.date >= weekFrom && d.date <= today), lots, orders: null, volume: Number(link.trading_volume) || 0 },
    accounts: [{ account: String(link.account_number || link.uid || ''), type: null, lots, orders: null, this_month: thisMonth, last_month: lastMonth, total, last_trade: null }],
    periods: runs.map((x) => ({ synced_at: iso(x.synced_at), period: x.period, volume: x.volume, lots: x.lots, rebate: num(x.rebate_cents), source: x.source })),
  };
}

export function registerUserRoutes(route, app) {
  const { db, users, ledger, money, rewards, notifier, mailer, codes, settings } = app;
  const origin = app.config.appOrigin;
  const P = (s) => db.prepare(s);
  const venues = app.venues;
  const OFFERED = `status = 'active' AND ${venues.sql('slug')}`;
  /** 409 venue_hidden: BackComTrader does not offer this broker / exchange now (server/lib/supported.mjs). */
  const assertOffered = (ex) => {
    if (ex && !venues.has(ex)) throw new HttpError(409, 'venue_hidden', { errors: { exchange_id: ['venue_hidden'] } });
  };

  const requireMail = () => { if (!mailer.configured) throw new HttpError(503, 'mail_not_configured'); };
  /** to: another inbox the user must prove they own (the broker account e-mail of an e-mail-identified forex link). */
  const sendCode = (user, purpose, { bound, minutes = 10, action, summary, to = user.email }) => {
    requireMail();
    const code = codes.issue(user.id, purpose, { bound, ttlMs: minutes * MIN, sentTo: to });
    mailer.send('security-code', { to, locale: user.locale, data: { name: user.name, code, minutes, action, summary } });
    return code;
  };
  const totpOk = (user, code) => {
    const secret = user.two_factor_secret ? unseal(app.keys.totp, user.two_factor_secret) : null;
    return Boolean(secret && verifyTotp(secret.s, code, app.now()) >= 0);
  };

  // ============================================================================================== profile
  const profile = (ctx) => {
    const u = users.ensureReferralCode(requireUser(ctx));
    const cfg = P('SELECT * FROM referral_configs WHERE user_id = ?').get(u.id);
    ok(ctx.res, {
      ...users.toPublic(u),
      referral_reward_per_million: cfg ? num(cfg.reward_per_million_cents) : null,
      referral_max_volume_millions: cfg ? cfg.max_volume_millions : null,
      view_as: ctx.viewAs ? { admin_id: ctx.viewAs.admin_id, expires_at: iso(ctx.viewAs.expires_at), read_only: true } : null,
    });
  };
  route('GET', '/api/user/me', profile);
  route('GET', '/api/user/profile', profile);

  route('PUT', '/api/user/profile', async (ctx) => {
    const u = requireUser(ctx);
    const b = await body(ctx);
    const e = {};
    const f = {};
    const name = (k, max = 100) => {
      if (!(k in b)) return;
      const v = str(b[k]).normalize('NFC').replace(/[\u0000-\u001f​-‍﻿]/g, '').replace(/\s+/g, ' ');
      if (!v) e[k] = ['required'];
      else if (v.length > max || URL_RE.test(v) || /@/.test(v) || /[<>"`{}[\]\\|=^~*#$%;]/.test(v)) e[k] = ['invalid'];
      else f[k] = v;
    };
    name('first_name'); name('last_name');
    if ('country' in b) { const v = str(b.country).toUpperCase(); if (v && !/^[A-Z]{2}$/.test(v)) e.country = ['invalid']; else f.country = v || null; }
    if ('phone' in b) { const v = optStr(b.phone); if (v && !/^\+?[0-9 ().-]{6,20}$/.test(v)) e.phone = ['invalid']; else f.phone = v; }
    if ('zalo' in b) { const v = optStr(b.zalo); if (v && !/^\+?[0-9 ().-]{6,20}$/.test(v)) e.zalo = ['invalid']; else f.zalo = v; }
    if ('facebook' in b) { const v = optStr(b.facebook); if (v && (v.length > 500 || !/^https?:\/\/(www\.|m\.)?(facebook|fb)\.com\//i.test(v))) e.facebook = ['invalid']; else f.facebook = v; }
    if ('address' in b) { const v = optStr(b.address); if (v && v.length > 500) e.address = ['max']; else f.address = v; }
    if ('gender' in b) { const v = optStr(b.gender); if (v && !['male', 'female', 'other'].includes(v)) e.gender = ['invalid']; else f.gender = v; }
    if ('birth' in b) { const v = optStr(b.birth); const d = v && dateStr(v); if (v && (!d || d >= new Date(app.now()).toISOString().slice(0, 10))) e.birth = ['invalid']; else f.birth = d || null; }
    if ('telegram_username' in b) { const v = optStr(b.telegram_username)?.replace(/^@/, ''); if (v && !/^[A-Za-z0-9_]{4,32}$/.test(v)) e.telegram_username = ['invalid']; else f.telegram_username = v; }
    if ('locale' in b) { if (!isLang(b.locale)) e.locale = ['invalid']; else f.locale = b.locale; }
    assertValid(e);
    if (f.first_name || f.last_name) f.name = [f.first_name ?? u.first_name, f.last_name ?? u.last_name].filter(Boolean).join(' ');
    const keys = Object.keys(f);
    if (keys.length) P(`UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...keys.map((k) => f[k]), app.now(), u.id);
    ok(ctx.res, users.toPublic(users.byId(u.id)), 'profile_updated');
  });

  route('POST', '/api/user/avatar', async (ctx) => {
    const u = requireUser(ctx);
    let url;
    if (String(ctx.req.headers['content-type'] || '').startsWith('multipart/')) {
      const { files } = await readMultipart(ctx.req, 3 * 1024 * 1024);
      const f = files.find((x) => x.field === 'avatar') || files[0];
      if (!f) throw new HttpError(422, 'validation_failed', { errors: { avatar: ['required'] } });
      url = app.storage.save(f.data, { kinds: ['image'], maxBytes: 2 * 1024 * 1024, folder: 'avatars', ownerId: u.id }).url;
    } else {
      const b = await body(ctx);
      const key = str(b.avatar_key);
      if (!/^[a-z0-9-]{1,40}$/.test(key)) throw new HttpError(422, 'validation_failed', { errors: { avatar_key: ['invalid'] } });
      url = `/assets/img/avatars/${key}.webp`;
    }
    P('UPDATE users SET avatar = ?, updated_at = ? WHERE id = ?').run(url, app.now(), u.id);
    ok(ctx.res, { avatar: url }, 'avatar_updated');
  });
  route('DELETE', '/api/user/avatar', (ctx) => {
    const u = requireUser(ctx);
    P('UPDATE users SET avatar = NULL, updated_at = ? WHERE id = ?').run(app.now(), u.id);
    ok(ctx.res, { avatar: null }, 'avatar_removed');
  });

  const changePassword = async (ctx) => {
    const u = requireUser(ctx);
    const b = await body(ctx);
    limit(app, `pw-change:${u.id}`, 10, 15 * MIN);
    const next = typeof b.new_password === 'string' ? b.new_password : typeof b.password_new === 'string' ? b.password_new : '';
    const e = {};
    const pe = passwordErrors(next);
    if (pe.length) e.new_password = pe;
    if (b.new_password_confirmation !== undefined && b.new_password_confirmation !== next) e.new_password_confirmation = ['mismatch'];
    assertValid(e);
    if (u.password_hash && typeof b.password === 'string' && b.password) {
      if (!(await verifyPassword(b.password, u.password_hash))) throw new HttpError(422, 'invalid_password', { errors: { password: ['invalid'] } });
    } else if (b.email_code) {
      codes.consume(u.id, 'email_code', b.email_code);
    } else {
      throw new HttpError(422, 'validation_failed', { errors: { password: ['required'] } });
    }
    users.setPassword(u.id, await hashPassword(next));
    // every token family of the user is revoked (stolen refresh tokens die); this device gets a fresh family
    const s = ctx.session();
    app.sessions.revokeAllForUser(u.id, { reason: 'password_change' });
    if (s && !ctx.viewAs) app.sessions.create(ctx.res, u.id, { persistent: s.persistent, ip: ctx.ip, userAgent: ctx.ua });
    ok(ctx.res, null, 'password_changed');
  };
  route('PUT', '/api/user/password', changePassword);
  route('PUT', '/api/auth/change-password', changePassword);

  route('GET', '/api/user/email-preferences', (ctx) => {
    const u = requireUser(ctx);
    const cats = json(u.email_categories, {}) || {};
    ok(ctx.res, { email_notifications: Boolean(u.email_notifications), categories: EMAIL_CATEGORIES.map((key) => ({ key, enabled: cats[key] !== false })) });
  });
  route('PUT', '/api/user/email-preferences', async (ctx) => {
    const u = requireUser(ctx);
    const b = await body(ctx);
    const cats = json(u.email_categories, {}) || {};
    if (Array.isArray(b.categories)) for (const c of b.categories) if (c && EMAIL_CATEGORIES.includes(c.key)) cats[c.key] = Boolean(c.enabled);
    const en = 'email_notifications' in b ? (bool(b.email_notifications) ? 1 : 0) : u.email_notifications;
    P('UPDATE users SET email_notifications = ?, email_categories = ?, updated_at = ? WHERE id = ?').run(en, JSON.stringify(cats), app.now(), u.id);
    ok(ctx.res, { email_notifications: Boolean(en), categories: EMAIL_CATEGORIES.map((key) => ({ key, enabled: cats[key] !== false })) });
  });

  // ============================================================================================== dashboard
  route('GET', '/api/user/dashboard/stats', (ctx) => {
    const u = requireUser(ctx);
    const vol = P('SELECT COALESCE(SUM(trading_volume),0) AS v FROM user_exchanges WHERE user_id = ?').get(u.id).v;
    const cb = P(`SELECT COALESCE(SUM(amount_cents),0) AS c FROM transactions WHERE user_id = ? AND type = 'cashback' AND status IN ('approved','completed')`).get(u.id).c;
    const t30 = app.now() - 30 * DAY;
    const cbPrev = P(`SELECT COALESCE(SUM(amount_cents),0) AS c FROM transactions WHERE user_id = ? AND type = 'cashback' AND created_at <= ?`).get(u.id, t30).c;
    const pend = P(`SELECT COALESCE(SUM(cashback_cents),0) AS c FROM affiliate_data WHERE user_id = ? AND credited = 0`).get(u.id).c;
    const linked = P(`SELECT (SELECT COUNT(*) FROM user_exchanges WHERE user_id = ? AND status = 'approved') + (SELECT COUNT(*) FROM user_forex_exchanges WHERE user_id = ? AND status = 'approved') AS n`).get(u.id, u.id).n;
    const total = P(`SELECT COUNT(*) AS n FROM exchanges WHERE ${OFFERED}`).get().n;
    ok(ctx.res, {
      total_volume: { value: Math.round(vol * 100) / 100, change: 0 },
      total_cashback: { value: num(cb), change: cbPrev > 0 ? Math.round(((cb - cbPrev) / cbPrev) * 10000) / 100 : 0 },
      pending_cashback: { value: num(pend), change: 0 },
      connected_exchanges: { value: linked, total },
    });
  });

  const monthsBack = (period) => ({ '3m': 3, '6m': 6, '1y': 12 }[period] || 6);
  const chart = (ctx, kind) => {
    const u = requireUser(ctx);
    const q = ctx.url.searchParams;
    const n = monthsBack(q.get('period'));
    const ex = int(q.get('exchange_id'));
    const d = new Date(app.now());
    const out = [];
    for (let i = 0; i < n; i++) {
      const y = d.getUTCFullYear(), m = d.getUTCMonth() - i;
      const start = Date.UTC(y, m, 1), end = Date.UTC(y, m + 1, 1);
      const label = `${MONTHS[new Date(start).getUTCMonth()]} ${new Date(start).getUTCFullYear()}`;
      const rows = kind === 'cashback'
        ? P(`SELECT e.name, COALESCE(SUM(t.amount_cents),0) AS v FROM transactions t LEFT JOIN exchanges e ON e.id = t.exchange_id
             WHERE t.user_id = ? AND t.type = 'cashback' AND t.status IN ('approved','completed') AND t.created_at >= ? AND t.created_at < ? ${ex ? 'AND t.exchange_id = ?' : ''}
             GROUP BY e.name ORDER BY v DESC`).all(...[u.id, start, end, ...(ex ? [ex] : [])])
        : P(`SELECT e.name, COALESCE(SUM(a.trading_volume),0) AS v FROM affiliate_data a JOIN exchanges e ON e.id = a.exchange_id
             WHERE a.user_id = ? AND a.created_at >= ? AND a.created_at < ? ${ex ? 'AND a.exchange_id = ?' : ''} GROUP BY e.name ORDER BY v DESC`).all(...[u.id, start, end, ...(ex ? [ex] : [])]);
      const conv = (v) => (kind === 'cashback' ? num(v) : Math.round(v * 100) / 100);
      out.push({ month: label, total: conv(rows.reduce((s, r) => s + r.v, 0)), exchanges: rows.map((r) => ({ name: r.name || 'BackComTrader', value: conv(r.v) })) });
    }
    ok(ctx.res, out);
  };
  route('GET', '/api/user/dashboard/cashback-chart', (ctx) => chart(ctx, 'cashback'));
  route('GET', '/api/user/dashboard/volume-chart', (ctx) => chart(ctx, 'volume'));

  // ============================================================================================== wallet & history
  const walletShape = (u) => {
    const w = ledger.wallet(u.id);
    const c30 = P(`SELECT COALESCE(SUM(amount_cents),0) AS c FROM transactions WHERE user_id = ? AND type = 'cashback' AND status IN ('approved','completed') AND created_at > ?`)
      .get(u.id, app.now() - 30 * DAY).c;
    return {
      id: String(w.id), user_id: String(u.id), balance: fmt(w.balance_cents), pending_withdraw: fmt(w.hold_cents), currency: w.currency,
      cashback_amount_30d: fmt(c30), reward_points: rewards.points(u.id), status: w.status, created_at: iso(w.created_at), updated_at: iso(w.updated_at),
    };
  };
  route('GET', '/api/user/wallet', (ctx) => ok(ctx.res, walletShape(requireUser(ctx)), 'Success.'));
  route('GET', '/api/user/wallets', (ctx) => ok(ctx.res, [walletShape(requireUser(ctx))], 'Success.'));

  const TXQ = `SELECT t.*, e.name AS ex_name, e.logo AS ex_logo, e.slug AS ex_slug FROM transactions t LEFT JOIN exchanges e ON e.id = t.exchange_id`;
  const txList = (u, q) => {
    const where = ['t.user_id = ?'];
    const args = [u.id];
    const type = q.get('type');
    if (['cashback', 'withdraw', 'deposit', 'referral_reward'].includes(type)) { where.push('t.type = ?'); args.push(type); }
    const status = q.get('status');
    if (['pending', 'approved', 'completed', 'rejected'].includes(status)) { where.push('t.status = ?'); args.push(status); }
    const ex = int(q.get('exchange_id'));
    if (ex) { where.push('t.exchange_id = ?'); args.push(ex); }
    const from = dateStr(q.get('date_from')), to = dateStr(q.get('date_to'));
    if (from) { where.push('t.created_at >= ?'); args.push(Date.parse(from + 'T00:00:00Z')); }
    if (to) { where.push('t.created_at < ?'); args.push(Date.parse(to + 'T00:00:00Z') + DAY); }
    const { page, perPage, offset } = pageParams(q, { perPage: 15, max: 200 });
    const total = P(`SELECT COUNT(*) AS n FROM transactions t WHERE ${where.join(' AND ')}`).get(...args).n;
    const rows = P(`${TXQ} WHERE ${where.join(' AND ')} ORDER BY t.created_at DESC, t.id DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    return { data: rows.map((t) => txShape(t)), pagination: pageInfo(total, page, perPage, rows.length) };
  };
  route('GET', '/api/user/transactions/summary', (ctx) => {
    const u = requireUser(ctx);
    const w = ledger.wallet(u.id);
    const byType = P(`SELECT type, COUNT(*) AS count, COALESCE(SUM(amount_cents),0) AS c FROM transactions WHERE user_id = ? AND status <> 'rejected' GROUP BY type`).all(u.id);
    const earned = P(`SELECT COALESCE(SUM(amount_cents),0) AS c FROM transactions WHERE user_id = ? AND direction = 1 AND status IN ('approved','completed')`).get(u.id).c;
    const wd = P(`SELECT COALESCE(SUM(CASE WHEN status IN ('approved','completed') THEN amount_cents END),0) AS done,
                  COALESCE(SUM(CASE WHEN status = 'pending' THEN amount_cents END),0) AS pend FROM transactions WHERE user_id = ? AND type = 'withdraw' AND source = 'user'`).get(u.id);
    const vol = P('SELECT COALESCE(SUM(trading_volume),0) AS v FROM user_exchanges WHERE user_id = ?').get(u.id).v;
    ok(ctx.res, {
      transactions: txList(u, ctx.url.searchParams),
      summary: {
        by_type: byType.map((r) => ({ type: r.type, count: r.count, total: num(r.c) })),
        withdraw: { completed: num(wd.done), pending: num(wd.pend) },
        balance: { current: fmt(w.balance_cents), total_earned: num(earned) },
        total_volume: Math.round(vol * 100) / 100,
      },
    }, 'Success.');
  });
  route('GET', '/api/user/transactions', (ctx) => ok(ctx.res, txList(requireUser(ctx), ctx.url.searchParams)));
  route('GET', '/api/transactions/:id', (ctx) => {
    const u = requireUser(ctx);
    const t = P(`${TXQ} WHERE t.id = ? AND t.user_id = ?`).get(idParam(ctx), u.id);
    if (!t) return fail(ctx.res, 404, 'not_found');
    ok(ctx.res, txShape(t));
  });
  route('GET', '/api/transactions/:id/payment-proofs', (ctx) => {
    const u = requireUser(ctx);
    const t = P('SELECT * FROM transactions WHERE id = ?').get(idParam(ctx));
    if (!t || (t.user_id !== u.id && !app.roles.can(u, 'transactions.read'))) return fail(ctx.res, 404, 'not_found');
    ok(ctx.res, P('SELECT id, file, created_at FROM payment_proofs WHERE transaction_id = ? ORDER BY id').all(t.id)
      .map((p) => ({ id: p.id, file: p.file, url: `/api/storage-file/${p.file}`, created_at: iso(p.created_at) })));
  });
  route('POST', '/api/transactions/:id/payment-proofs', async (ctx) => {
    const u = requireUser(ctx);
    const t = P('SELECT * FROM transactions WHERE id = ?').get(idParam(ctx));
    if (!t || (t.user_id !== u.id && !app.roles.can(u, 'withdrawals.decide'))) return fail(ctx.res, 404, 'not_found');
    const { files } = await readMultipart(ctx.req, 6 * 1024 * 1024);
    if (!files.length) throw new HttpError(422, 'validation_failed', { errors: { file: ['required'] } });
    const saved = files.slice(0, 5).map((f) => app.storage.save(f.data, { kinds: ['image', 'pdf'], maxBytes: 5 * 1024 * 1024, folder: 'proofs', ownerId: t.user_id, visibility: 'private' }));
    for (const s of saved) P('INSERT INTO payment_proofs (transaction_id, file, uploaded_by, created_at) VALUES (?,?,?,?)').run(t.id, s.path, u.id, app.now());
    ok(ctx.res, saved.map((s) => ({ file: s.path, url: s.url })), 'uploaded', 201);
  });

  // ---------------------------------------------------------------------------------------------- networks
  const networks = () => {
    const n = effectiveNetworks(settings, venues);
    const out = {};
    for (const [code, v] of Object.entries(n)) out[code] = { ...v, image_url: v.image ? `${origin}/${String(v.image).replace(/^\//, '')}` : null };
    return out;
  };
  route('GET', '/api/user/networks', (ctx) => { requireUser(ctx); ok(ctx.res, networks(), 'Success.'); });
  route('GET', '/api/user/chains', (ctx) => {
    requireUser(ctx);
    ok(ctx.res, Object.entries(networks()).filter(([, v]) => v.status === 'active').map(([code, v]) => ({ code, name: v.name, chain: v.chain, min_amount: v.min_amount, fee: v.fee, image_url: v.image_url })));
  });

  // ---------------------------------------------------------------------------------------------- withdraw (+ e-mail OTP)
  // Owner 2026-12-21: no withdrawals for now (the wallet only shows the balance; the money is paid straight to the customer's
  // trading account). The screens are hidden, and this is the server-side lock: WITHDRAWALS_ENABLED=1 in api.env opens it again.
  const withdrawalsOpen = () => /^(1|true|yes)$/i.test(String(app.config.env?.WITHDRAWALS_ENABLED || '').trim());
  const createWithdrawDraft = async (ctx) => {
    const u = requireVerified(ctx);
    if (!withdrawalsOpen()) throw new HttpError(403, 'withdrawals_disabled');
    const b = await body(ctx);
    limit(app, `wd-req:${u.id}`, 10, 60 * MIN);
    if (b.type && b.type !== 'withdraw') throw new HttpError(422, 'validation_failed', { errors: { type: ['invalid'] } });
    if (!(await app.turnstile.verify(app.turnstile.tokenFrom(b, ctx.req), ctx.ip))) throw new HttpError(422, 'captcha_failed', { errors: { captcha: ['invalid'] } });
    const detail = typeof b.detail === 'string' ? json(b.detail, {}) || {} : (b.detail && typeof b.detail === 'object' ? b.detail : {});
    let network = str(detail.network || b.network);
    let address = str(detail.address || b.address);
    const wlId = int(b.whitelist_address_id);
    const amountCents = toCents(b.amount);
    const net = effectiveNetworks(settings, venues)[network];
    if (wlId) {
      const wl = P('SELECT * FROM whitelist_addresses WHERE id = ? AND user_id = ?').get(wlId, u.id);
      if (!wl || !wl.verified_at) throw new HttpError(422, 'validation_failed', { errors: { whitelist_address_id: ['invalid'] } });
      network = wl.network; address = wl.address;
    } else if (net && net.chain !== 'Internal Transfer') {
      const wl = P('SELECT * FROM whitelist_addresses WHERE user_id = ? AND network = ? AND address = ? AND verified_at IS NOT NULL').get(u.id, network, address);
      if (!wl) throw new HttpError(422, 'validation_failed', { errors: { address: ['not_whitelisted'] } });
    }
    money.checkWithdraw(u, { amountCents, network, address });
    if (ledger.wallet(u.id).balance_cents < amountCents) throw new HttpError(422, 'insufficient_funds', { errors: { amount: ['insufficient_funds'] } });
    const t = app.now();
    const id = Number(P(`INSERT INTO withdraw_drafts (user_id, amount_cents, network, address, whitelist_address_id, detail, created_at, expires_at) VALUES (?,?,?,?,?,?,?,?)`)
      .run(u.id, amountCents, network, address, wlId, JSON.stringify({ ...detail, network, address }), t, t + 5 * MIN).lastInsertRowid);
    sendCode(u, 'withdraw', { bound: { draft: id, amount: amountCents }, minutes: 5, action: tplLang(u.locale) === 'en' ? 'confirm your withdrawal' : 'xác nhận rút tiền', summary: `${fmt(amountCents)} USDT → ${net?.name || network} ${address}` });
    ok(ctx.res, { otp_required: true, two_factor_required: Boolean(u.two_factor_enabled), email: maskEmail(u.email), expires_in: 300, draft_id: id }, 'otp_sent');
  };
  route('POST', '/api/user/transactions', createWithdrawDraft);
  route('POST', '/api/user/payout-requests', createWithdrawDraft);

  route('POST', '/api/user/withdraw/verify-otp', async (ctx) => {
    const u = requireVerified(ctx);
    if (!withdrawalsOpen()) throw new HttpError(403, 'withdrawals_disabled');
    const b = await body(ctx);
    limit(app, `wd-otp:${u.id}`, 10, 15 * MIN);
    const d = P('SELECT * FROM withdraw_drafts WHERE user_id = ? AND transaction_id IS NULL ORDER BY id DESC LIMIT 1').get(u.id);
    if (!d || d.expires_at <= app.now()) throw new HttpError(422, 'code_expired', { errors: { otp: ['expired'] } });
    if (u.two_factor_enabled && !totpOk(u, b.two_factor_code)) throw new HttpError(422, 'invalid_code', { errors: { two_factor_code: ['invalid'] } });
    codes.consume(u.id, 'withdraw', b.otp, { bound: { draft: d.id, amount: d.amount_cents }, field: 'otp' });
    const { transaction, duplicate } = money.createWithdraw(u, { amountCents: d.amount_cents, network: d.network, address: d.address, whitelistId: d.whitelist_address_id, detail: d.detail, idemKey: `wdraft:${d.id}` });
    P('UPDATE withdraw_drafts SET transaction_id = ? WHERE id = ?').run(transaction.id, d.id);
    if (!duplicate) {
      notifier.user(u, 'withdraw_pending', tplLang(u.locale) === 'en' ? `Withdrawal of ${fmt(d.amount_cents)} USDT received and pending review.` : `Đã nhận yêu cầu rút ${fmt(d.amount_cents)} USDT, đang chờ duyệt.`,
        { link: '/app/wallet', mail: { template: 'withdrawal-status', data: { amount: num(d.amount_cents), currency: 'USDT', status: 'pending', network: d.network, address: d.address, url: origin + '/app/wallet' } }, force: true });
      notifier.admin(`Yêu cầu rút tiền mới #${transaction.id}: ${fmt(d.amount_cents)} USDT · ${u.email} · ${d.network}`);
    }
    ok(ctx.res, txShape(P(`${TXQ} WHERE t.id = ?`).get(transaction.id)), 'withdraw_created', 201);
  });

  route('POST', '/api/user/withdraw/resend-otp', async (ctx) => {
    const u = requireVerified(ctx);
    await body(ctx);
    limit(app, `wd-resend:${u.id}`, 1, 60_000);
    const d = P('SELECT * FROM withdraw_drafts WHERE user_id = ? AND transaction_id IS NULL ORDER BY id DESC LIMIT 1').get(u.id);
    if (!d) throw new HttpError(422, 'no_pending_request');
    P('UPDATE withdraw_drafts SET expires_at = ? WHERE id = ?').run(app.now() + 5 * MIN, d.id);
    sendCode(u, 'withdraw', { bound: { draft: d.id, amount: d.amount_cents }, minutes: 5, action: tplLang(u.locale) === 'en' ? 'confirm your withdrawal' : 'xác nhận rút tiền', summary: `${fmt(d.amount_cents)} USDT → ${d.network} ${d.address}` });
    ok(ctx.res, { email: maskEmail(u.email), expires_in: 300 }, 'otp_sent');
  });

  // ---------------------------------------------------------------------------------------------- whitelist addresses
  const wlShape = (w) => ({ id: w.id, network: w.network, chain: w.network, address: w.address, label: w.label, verified: Boolean(w.verified_at), verified_at: iso(w.verified_at), created_at: iso(w.created_at) });
  route('GET', '/api/user/whitelist-addresses', (ctx) => {
    const u = requireUser(ctx);
    ok(ctx.res, P('SELECT * FROM whitelist_addresses WHERE user_id = ? ORDER BY id DESC').all(u.id).map(wlShape));
  });
  const addAddresses = (u, list) => {
    const nets = settings.get('withdraw.networks') || {};
    const e = {};
    list.forEach((a, i) => {
      const n = str(a.network || a.chain);
      if (!nets[n] || nets[n].chain === 'Internal Transfer') e[`addresses.${i}.network`] = ['invalid'];
      if (!ADDRESS_RE.test(str(a.address))) e[`addresses.${i}.address`] = ['invalid'];
      if (a.label && str(a.label).length > 60) e[`addresses.${i}.label`] = ['max'];
    });
    assertValid(e);
    const count = P('SELECT COUNT(*) AS n FROM whitelist_addresses WHERE user_id = ?').get(u.id).n;
    if (count + list.length > 20) throw new HttpError(422, 'too_many_addresses');
    const ids = tx(db, () => list.map((a) => {
      const n = str(a.network || a.chain);
      const prev = P('SELECT * FROM whitelist_addresses WHERE user_id = ? AND network = ? AND address = ?').get(u.id, n, str(a.address));
      if (prev) return prev.id;
      return Number(P('INSERT INTO whitelist_addresses (user_id, network, address, label, created_at) VALUES (?,?,?,?,?)').run(u.id, n, str(a.address), optStr(a.label), app.now()).lastInsertRowid);
    }));
    const pending = ids.filter((id) => !P('SELECT verified_at FROM whitelist_addresses WHERE id = ?').get(id).verified_at);
    if (pending.length) sendCode(u, 'whitelist', { bound: { ids: pending.join(',') }, minutes: 10, action: tplLang(u.locale) === 'en' ? 'add a withdrawal address' : 'thêm địa chỉ rút tiền', summary: list.map((a) => `${a.network || a.chain}: ${a.address}`).join(', ').slice(0, 200) });
    return { ids, pending };
  };
  route('POST', '/api/user/whitelist-addresses', async (ctx) => {
    const u = requireVerified(ctx);
    const b = await body(ctx);
    limit(app, `wl:${u.id}`, 10, 60 * MIN);
    const r = addAddresses(u, [b]);
    ok(ctx.res, { ...wlShape(P('SELECT * FROM whitelist_addresses WHERE id = ?').get(r.ids[0])), otp_required: r.pending.length > 0, email: maskEmail(u.email) }, 'otp_sent', 201);
  });
  route('POST', '/api/user/whitelist-addresses/batch', async (ctx) => {
    const u = requireVerified(ctx);
    const b = await body(ctx);
    limit(app, `wl:${u.id}`, 10, 60 * MIN);
    if (!Array.isArray(b.addresses) || !b.addresses.length || b.addresses.length > 10) throw new HttpError(422, 'validation_failed', { errors: { addresses: ['invalid'] } });
    const r = addAddresses(u, b.addresses);
    ok(ctx.res, { addresses: r.ids.map((id) => wlShape(P('SELECT * FROM whitelist_addresses WHERE id = ?').get(id))), otp_required: r.pending.length > 0 }, 'otp_sent', 201);
  });
  route('POST', '/api/user/whitelist-addresses/verify-otp', async (ctx) => {
    const u = requireVerified(ctx);
    const b = await body(ctx);
    limit(app, `wl-otp:${u.id}`, 10, 15 * MIN);
    const pend = P('SELECT id FROM whitelist_addresses WHERE user_id = ? AND verified_at IS NULL ORDER BY id').all(u.id).map((r) => r.id);
    const latest = db.prepare(`SELECT bound FROM otp_codes WHERE user_id = ? AND purpose = 'whitelist' AND used_at IS NULL ORDER BY id DESC LIMIT 1`).get(u.id);
    const ids = latest?.bound ? (json(latest.bound, []).find((x) => x[0] === 'ids')?.[1] || '') : pend.join(',');
    codes.consume(u.id, 'whitelist', b.otp, { bound: { ids }, field: 'otp' });
    const list = String(ids).split(',').map(Number).filter(Boolean);
    for (const id of list) P('UPDATE whitelist_addresses SET verified_at = ? WHERE id = ? AND user_id = ?').run(app.now(), id, u.id);
    ok(ctx.res, list.map((id) => wlShape(P('SELECT * FROM whitelist_addresses WHERE id = ?').get(id))), 'verified');
  });
  route('DELETE', '/api/user/whitelist-addresses/batch', async (ctx) => {
    const u = requireUser(ctx);
    const b = await body(ctx);
    const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter(Number.isInteger).slice(0, 50) : [];
    let n = 0;
    for (const id of ids) n += P('DELETE FROM whitelist_addresses WHERE id = ? AND user_id = ? AND id NOT IN (SELECT whitelist_address_id FROM transactions WHERE whitelist_address_id IS NOT NULL)').run(id, u.id).changes;
    ok(ctx.res, { deleted: n });
  });
  route('GET', '/api/user/whitelist-addresses/:id', (ctx) => {
    const u = requireUser(ctx);
    const w = P('SELECT * FROM whitelist_addresses WHERE id = ? AND user_id = ?').get(idParam(ctx), u.id);
    if (!w) return fail(ctx.res, 404, 'not_found');
    ok(ctx.res, wlShape(w));
  });
  route('PUT', '/api/user/whitelist-addresses/:id', async (ctx) => {
    const u = requireUser(ctx);
    const b = await body(ctx);
    const id = idParam(ctx);
    if (str(b.label).length > 60) throw new HttpError(422, 'validation_failed', { errors: { label: ['max'] } });
    if (!P('UPDATE whitelist_addresses SET label = ? WHERE id = ? AND user_id = ?').run(optStr(b.label), id, u.id).changes) return fail(ctx.res, 404, 'not_found');
    ok(ctx.res, wlShape(P('SELECT * FROM whitelist_addresses WHERE id = ?').get(id)));
  });
  route('DELETE', '/api/user/whitelist-addresses/:id', (ctx) => {
    const u = requireUser(ctx);
    const id = idParam(ctx);
    if (P(`SELECT 1 FROM transactions WHERE whitelist_address_id = ? AND status = 'pending'`).get(id)) throw new HttpError(409, 'address_in_use');
    P('UPDATE transactions SET whitelist_address_id = NULL WHERE whitelist_address_id = ?').run(id);
    P('UPDATE withdraw_drafts SET whitelist_address_id = NULL WHERE whitelist_address_id = ?').run(id);
    if (!P('DELETE FROM whitelist_addresses WHERE id = ? AND user_id = ?').run(id, u.id).changes) return fail(ctx.res, 404, 'not_found');
    ok(ctx.res, null, 'deleted');
  });

  // ---------------------------------------------------------------------------------------------- wallet reviews (video)
  const reviewShape = (r) => ({ id: r.id, status: r.status, network: r.network, address: r.address, code: r.code, reason: r.reason,
    video: r.video_path ? { seconds: r.video_seconds, size_mb: Math.round((r.video_size / 1048576) * 10) / 10 } : null,
    ticket_id: r.ticket_id, decided_at: iso(r.decided_at), created_at: iso(r.created_at) });
  route('GET', '/api/user/wallet-reviews', (ctx) => {
    const u = requireUser(ctx);
    const lim = settings.get('withdraw.review');
    ctx.res.statusCode = 200;
    const rows = P('SELECT * FROM wallet_reviews WHERE user_id = ? ORDER BY id DESC').all(u.id).map(reviewShape);
    const bodyOut = JSON.stringify({ success: true, message: null, data: rows, limits: { max_mb: lim.max_video_mb, max_seconds: lim.max_seconds } });
    ctx.res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(bodyOut) });
    ctx.res.end(bodyOut);
  });
  route('POST', '/api/user/wallet-reviews', async (ctx) => {
    const u = requireVerified(ctx);
    const b = await body(ctx);
    const wl = P('SELECT * FROM whitelist_addresses WHERE id = ? AND user_id = ?').get(int(b.whitelist_address_id), u.id);
    if (!wl || !wl.verified_at) throw new HttpError(422, 'validation_failed', { errors: { whitelist_address_id: ['invalid'] } });
    const t = app.now();
    P(`UPDATE wallet_reviews SET status = 'expired', updated_at = ? WHERE user_id = ? AND whitelist_address_id = ? AND status IN ('awaiting_video','pending')`).run(t, u.id, wl.id);
    const code = 'BCT-' + createHash('sha256').update(`${u.id}:${wl.id}:${t}:${Math.random()}`).digest('hex').slice(0, 6).toUpperCase();
    const id = Number(P(`INSERT INTO wallet_reviews (user_id, whitelist_address_id, network, address, code, status, created_at, updated_at) VALUES (?,?,?,?,?,'awaiting_video',?,?)`)
      .run(u.id, wl.id, wl.network, wl.address, code, t, t).lastInsertRowid);
    ok(ctx.res, reviewShape(P('SELECT * FROM wallet_reviews WHERE id = ?').get(id)), 'created', 201);
  });
  route('POST', '/api/user/wallet-reviews/:id/code', (ctx) => {
    const u = requireUser(ctx);
    const r = P('SELECT * FROM wallet_reviews WHERE id = ? AND user_id = ?').get(idParam(ctx), u.id);
    if (!r) return fail(ctx.res, 404, 'not_found');
    ok(ctx.res, { code: r.code, phrase: `BackComTrader ${r.code}` });
  });
  route('POST', '/api/user/wallet-reviews/:id/video', async (ctx) => {
    const u = requireVerified(ctx);
    const r = P('SELECT * FROM wallet_reviews WHERE id = ? AND user_id = ?').get(idParam(ctx), u.id);
    if (!r) return fail(ctx.res, 404, 'not_found');
    if (r.status !== 'awaiting_video') throw new HttpError(409, 'invalid_transition', { data: { from: r.status, to: 'pending' } });
    const lim = settings.get('withdraw.review');
    const max = Math.max(5, Math.min(100, Number(lim.max_video_mb) || 60)) * 1024 * 1024;
    const { files, fields } = await readMultipart(ctx.req, max + 64 * 1024);
    const f = files.find((x) => x.field === 'video') || files[0];
    if (!f) throw new HttpError(422, 'validation_failed', { errors: { video: ['required'] } });
    const saved = app.storage.save(f.data, { kinds: ['video'], maxBytes: max, folder: 'reviews', ownerId: u.id, visibility: 'private' });
    const seconds = Math.min(Number(fields.seconds) || 0, 3600);
    const t = app.now();
    const ticketId = tx(db, () => {
      const tid = Number(P(`INSERT INTO tickets (user_id, subject, category, status, created_at, updated_at) VALUES (?,?,'wallet_verification','open',?,?)`)
        .run(u.id, `Wallet verification ${r.network} ${r.address.slice(0, 10)}…`, t, t).lastInsertRowid);
      P(`INSERT INTO ticket_contents (ticket_id, author, content, created_at) VALUES (?,'system',?,?)`).run(tid, `Video uploaded for wallet review #${r.id} (${r.network} ${r.address}).`, t);
      P(`UPDATE wallet_reviews SET status = 'pending', video_path = ?, video_seconds = ?, video_size = ?, ticket_id = ?, updated_at = ? WHERE id = ?`).run(saved.path, seconds, f.data.length, tid, t, r.id);
      return tid;
    });
    notifier.admin(`Ví chờ xác minh #${r.id}: ${u.email} · ${r.network}`);
    ok(ctx.res, { ...reviewShape(P('SELECT * FROM wallet_reviews WHERE id = ?').get(r.id)), ticket_id: ticketId }, 'uploaded');
  });

  // ============================================================================================== UID links (crypto)
  route('GET', '/api/user/user-exchanges', (ctx) => {
    const u = requireUser(ctx);
    const rows = P(`${UE_JOIN} WHERE ue.user_id = ? ORDER BY ue.created_at DESC`).all(u.id);
    ok(ctx.res, { data: rows.map((r) => userExchangeShape(r)), total_volume: Math.round(rows.reduce((s, r) => s + (r.trading_volume || 0), 0) * 100) / 100 });
  });
  route('GET', '/api/user/user-exchanges/volume-stats', (ctx) => {
    const u = requireUser(ctx);
    ok(ctx.res, P(`SELECT e.id AS exchange_id, e.name, COALESCE(SUM(ue.trading_volume),0) AS volume FROM user_exchanges ue JOIN exchanges e ON e.id = ue.exchange_id
      WHERE ue.user_id = ? GROUP BY e.id ORDER BY volume DESC`).all(u.id));
  });
  const myLink = (ctx, u) => {
    const r = P(`${UE_JOIN} WHERE ue.id = ? AND ue.user_id = ?`).get(idParam(ctx), u.id);
    if (!r) throw new HttpError(404, 'Connection not found.');
    return r;
  };
  route('GET', '/api/user/user-exchanges/:id', (ctx) => ok(ctx.res, userExchangeShape(myLink(ctx, requireUser(ctx)))));
  route('GET', '/api/user/user-exchanges/:id/history', (ctx) => {
    const u = requireUser(ctx);
    const r = myLink(ctx, u);
    const rows = P(`${TXQ} WHERE t.user_exchange_id = ? AND t.user_id = ? ORDER BY t.created_at DESC LIMIT 200`).all(r.id, u.id);
    const data = P('SELECT period_from, period_to, trading_volume, fee_profit_cents, cashback_cents, credited, source FROM affiliate_data WHERE user_exchange_id = ? ORDER BY period_to DESC LIMIT 200').all(r.id);
    ok(ctx.res, { connection: userExchangeShape(r), transactions: rows.map((t) => txShape(t)),
      periods: data.map((d) => ({ period: `${d.period_from} ~ ${d.period_to}`, volume: d.trading_volume, cashback: num(d.cashback_cents), credited: Boolean(d.credited), source: d.source })) });
  });

  const kickAutocheck = (linkId, slug, uid) => {
    const a = app.integrations.forExchange(slug);
    if (!a?.checkUid) return;
    a.checkUid(uid).then(({ raw, ...s }) => {
      P('UPDATE user_exchanges SET auto_check = ? WHERE id = ?').run(JSON.stringify({ ...s, checked_at: iso(app.now()) }), linkId);
    }).catch((e) => P('UPDATE user_exchanges SET auto_check = ? WHERE id = ?').run(JSON.stringify({ error: e.message, checked_at: iso(app.now()) }), linkId));
  };
  route('POST', '/api/user/user-exchanges', async (ctx) => {
    const u = requireVerified(ctx);
    const b = await body(ctx);
    limit(app, `ue:${u.id}`, 20, 60 * MIN);
    const e = {};
    const ex = P('SELECT * FROM exchanges WHERE id = ?').get(int(b.exchange_id));
    assertOffered(ex);
    const uid = str(b.uid);
    if (!ex || ex.status !== 'active' || !ex.allow_connect) e.exchange_id = ['invalid'];
    else if (ex.broker_type !== 'crypto') e.exchange_id = ['use_forex_endpoint'];
    if (!UID_RE.test(uid)) e.uid = ['invalid'];
    assertValid(e);
    if (P(`SELECT 1 FROM user_exchanges WHERE exchange_id = ? AND uid = ? AND status IN ('pending','approved')`).get(ex.id, uid)) {
      throw new HttpError(409, 'uid_taken', { errors: { uid: ['taken'] } });
    }
    const t = app.now();
    const id = Number(P(`INSERT INTO user_exchanges (user_id, exchange_id, uid, connection_type, status, wallet_address, created_at, updated_at) VALUES (?,?,?,'manual','pending',?,?,?)`)
      .run(u.id, ex.id, uid, optStr(b.wallet_address), t, t).lastInsertRowid);
    notifier.admin(`Yêu cầu liên kết UID mới: ${ex.name} ${uid} · ${u.email}`);
    kickAutocheck(id, ex.slug, uid);
    ok(ctx.res, userExchangeShape(P(`${UE_JOIN} WHERE ue.id = ?`).get(id)), 'created', 201);
  });
  route('POST', '/api/user/user-exchanges/:id/reconnect', async (ctx) => {
    const u = requireVerified(ctx);
    const r = myLink(ctx, u);
    const b = await body(ctx);
    if (!['rejected', 'inactive'].includes(r.status)) throw new HttpError(409, 'invalid_transition', { data: { from: r.status, to: 'pending' } });
    assertOffered({ slug: r.ex_slug });
    const uid = str(b.uid) || r.uid;
    if (!UID_RE.test(uid)) throw new HttpError(422, 'validation_failed', { errors: { uid: ['invalid'] } });
    if (P(`SELECT 1 FROM user_exchanges WHERE exchange_id = ? AND uid = ? AND status IN ('pending','approved') AND id <> ?`).get(r.exchange_id, uid, r.id)) {
      throw new HttpError(409, 'uid_taken', { errors: { uid: ['taken'] } });
    }
    P(`UPDATE user_exchanges SET uid = ?, status = 'pending', reject_reason = NULL, auto_check = NULL, updated_at = ? WHERE id = ?`).run(uid, app.now(), r.id);
    kickAutocheck(r.id, r.ex_slug, uid);
    ok(ctx.res, userExchangeShape(P(`${UE_JOIN} WHERE ue.id = ?`).get(r.id)), 'resubmitted');
  });
  route('PUT', '/api/user/user-exchanges/:id', async (ctx) => {
    const u = requireVerified(ctx);
    const r = myLink(ctx, u);
    const b = await body(ctx);
    if (r.status !== 'pending') throw new HttpError(409, 'not_editable');
    assertOffered({ slug: r.ex_slug });
    const uid = str(b.uid) || r.uid;
    if (!UID_RE.test(uid)) throw new HttpError(422, 'validation_failed', { errors: { uid: ['invalid'] } });
    P('UPDATE user_exchanges SET uid = ?, wallet_address = COALESCE(?, wallet_address), updated_at = ? WHERE id = ?').run(uid, optStr(b.wallet_address), app.now(), r.id);
    ok(ctx.res, userExchangeShape(P(`${UE_JOIN} WHERE ue.id = ?`).get(r.id)));
  });
  const deleteLink = (ctx) => {
    const u = requireUser(ctx);
    const r = myLink(ctx, u);
    if (r.status === 'approved') throw new HttpError(409, 'contact_support_to_remove');
    if (P('SELECT 1 FROM transactions WHERE user_exchange_id = ?').get(r.id)) P(`UPDATE user_exchanges SET status = 'inactive', updated_at = ? WHERE id = ?`).run(app.now(), r.id);
    else P('DELETE FROM user_exchanges WHERE id = ?').run(r.id);
    ok(ctx.res, null, 'deleted');
  };
  route('DELETE', '/api/user/user-exchanges/:id', deleteLink);
  // API-key ("auto") connections from the source app: we keep links manual and verify through partner APIs instead.
  route('POST', '/api/exchanges/validate-api', async (ctx) => {
    requireUser(ctx);
    await body(ctx);
    fail(ctx.res, 422, 'auto_connect_unavailable', { api_key: ['not_supported'] });
  });
  route('POST', '/api/exchanges/:id/sync', (ctx) => {
    const u = requireUser(ctx);
    const r = myLink(ctx, u);
    kickAutocheck(r.id, r.ex_slug, r.uid);
    ok(ctx.res, { queued: Boolean(app.integrations.forExchange(r.ex_slug)) }, 'queued', 202);
  });
  route('PUT', '/api/exchanges/:id/wallet', async (ctx) => {
    const u = requireUser(ctx);
    const r = myLink(ctx, u);
    const b = await body(ctx);
    const addr = optStr(b.wallet_address);
    if (addr && !ADDRESS_RE.test(addr)) throw new HttpError(422, 'validation_failed', { errors: { wallet_address: ['invalid'] } });
    P('UPDATE user_exchanges SET wallet_address = ?, blockchain = COALESCE(?, blockchain), updated_at = ? WHERE id = ?').run(addr, optStr(b.blockchain), app.now(), r.id);
    ok(ctx.res, userExchangeShape(P(`${UE_JOIN} WHERE ue.id = ?`).get(r.id)));
  });
  route('DELETE', '/api/exchanges/:id', deleteLink);
  route('GET', '/api/user/exchanges', (ctx) => {
    const u = requireUser(ctx);
    const links = P('SELECT exchange_id, status FROM user_exchanges WHERE user_id = ? UNION ALL SELECT exchange_id, status FROM user_forex_exchanges WHERE user_id = ?').all(u.id, u.id);
    const rows = P(`SELECT * FROM exchanges WHERE ${OFFERED} ORDER BY order_id`).all();
    ok(ctx.res, rows.map((e) => ({ ...exchangeShape(e), connections: links.filter((l) => l.exchange_id === e.id).map((l) => l.status) })));
  });

  // ============================================================================================== forex accounts
  route('GET', '/api/user/user-forex-exchanges', (ctx) => {
    const u = requireUser(ctx);
    // Exness pays these customers itself (nothing is credited to the wallet), so the page shows what Exness paid back and the
    // lots traded: broker_paid_usd per link, broker_lots (all of the customer's Exness clients) once, on the first such link.
    let lotsShown = false;
    ok(ctx.res, P(`${FX_JOIN} WHERE f.user_id = ? ORDER BY f.created_at DESC`).all(u.id).map((r) => {
      const state = app.exness?.customerState(r, u.email) || app.xm?.customerState(r);
      if (state !== 'broker_pays') return state ? { ...forexShape(r), broker_check: state } : forexShape(r);
      const lots = lotsShown ? 0 : (app.exness.userStats(u.id)?.lots || 0);
      lotsShown = true;
      return { ...forexShape(r), broker_check: state, broker_paid_usd: app.exness.brokerPaidFor(r.id), broker_lots: lots };
    }));
  });
  route('GET', '/api/user/user-forex-exchanges/available-exchanges', (ctx) => {
    requireUser(ctx);
    ok(ctx.res, P(`SELECT * FROM exchanges WHERE ${OFFERED} AND broker_type = 'forex' AND allow_connect = 1 ORDER BY order_id`).all().map((e) => exchangeShape(e)));
  });
  route('GET', '/api/user/user-forex-exchanges/vantage-check', (ctx) => {
    requireUser(ctx);
    ok(ctx.res, { state: 'unavailable' });
  });
  const myFx = (ctx, u) => {
    const r = P(`${FX_JOIN} WHERE f.id = ? AND f.user_id = ?`).get(idParam(ctx), u.id);
    if (!r) throw new HttpError(404, 'Resource not found.');
    return r;
  };
  const FX_KEYS = ['client_uid', 'mt5_account', 'mt4_account', 'account', 'account_id', 'uid', 'login'];
  route('POST', '/api/user/user-forex-exchanges', async (ctx) => {
    const u = requireVerified(ctx);
    const b = await body(ctx);
    limit(app, `fx:${u.id}`, 20, 60 * MIN);
    const ex = P('SELECT * FROM exchanges WHERE id = ?').get(int(b.exchange_id));
    assertOffered(ex);
    const cd = b.connection_data && typeof b.connection_data === 'object' && !Array.isArray(b.connection_data) ? b.connection_data : {};
    const clean = {};
    for (const [k, v] of Object.entries(cd).slice(0, 10)) if (/^[a-z0-9_]{1,40}$/.test(k) && (typeof v === 'string' || typeof v === 'number')) clean[k] = String(v).trim().slice(0, 120);
    const key = FX_KEYS.find((k) => clean[k]);
    const e = {};
    if (!ex || ex.status !== 'active' || ex.broker_type !== 'forex' || !ex.allow_connect) e.exchange_id = ['invalid'];
    const emailOk = Boolean(clean.email) && /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(clean.email);
    // E-mail-identified link: the app's Exness / Vantage flow sends only {email}, like the source. The broker account
    // e-mail is the link's uid until the admin records the MT account / client UID on approval (affiliate imports match
    // uid OR account_number). A 6-digit code goes to that e-mail to prove the customer owns it.
    // Exness with the Partnership API: the account is identified by the broker e-mail only, proven by the code sent to it.
    // A typed account number proves nothing about who typed it, so it is not accepted.
    const exnessByEmail = ex?.slug === 'exness' && Boolean(app.exness?.configured);
    if (exnessByEmail) {
      if (!emailOk) e['connection_data.email'] = ['invalid'];
      for (const k of Object.keys(clean)) if (k !== 'email') delete clean[k];
    }
    const byEmail = exnessByEmail ? emailOk : !key && emailOk;
    if (byEmail) clean.email = clean.email.toLowerCase();
    if (!exnessByEmail && !byEmail && (!key || !UID_RE.test(clean[key]))) e['connection_data'] = ['invalid'];
    if (ex?.slug === 'xm' && !XM_CLIENT_ID_RE.test(clean[key] || '')) e['connection_data.account_id'] = ['ib_account_invalid'];
    if (clean.email && !emailOk) e['connection_data.email'] = ['invalid'];
    assertValid(e);
    const uid = byEmail ? clean.email : clean[key];
    const held = P(`SELECT id, user_id, status, email_verified_at FROM user_forex_exchanges WHERE exchange_id = ? AND uid = ? AND status IN ('pending','approved')`).get(ex.id, uid);
    if (held) {
      // somebody else's unproven request on an e-mail reserves nothing: whoever can read that inbox must be able to link it
      if (!(byEmail && held.user_id !== u.id && held.status === 'pending' && !held.email_verified_at)) throw new HttpError(409, 'fx_account_taken', { errors: { connection_data: ['taken'] } });
      P(`UPDATE user_forex_exchanges SET status = 'inactive', updated_at = ? WHERE id = ?`).run(app.now(), held.id);
    }
    const t = app.now();
    const id = Number(P(`INSERT INTO user_forex_exchanges (user_id, exchange_id, uid, account_number, connection_data, created_at, updated_at) VALUES (?,?,?,?,?,?,?)`)
      .run(u.id, ex.id, uid, clean.mt5_account || clean.mt4_account || clean.account || null, JSON.stringify(clean), t, t).lastInsertRowid);
    notifier.admin(`Yêu cầu liên kết tài khoản ${ex.name} mới: ${uid} · ${u.email}`);
    // without SMTP the link stays pending with no code, and the admin checks it in the broker's partner area
    const codeSent = byEmail && mailer.configured;
    if (codeSent) sendCode(u, 'fx_email', { bound: { fx: id }, minutes: 10, to: clean.email, action: tplLang(u.locale) === 'en' ? 'confirm your CFD account' : 'xác nhận tài khoản CFD', summary: `${ex.name} ${uid}` });
    if (ex.slug === 'exness') app.exness?.verifyLinkSoon(id); // Exness Partnership API: under bc1000 / doitacsan? (no-op without keys)
    if (ex.slug === 'xm') app.xm?.verifyLinkSoon(id); // XM Trader Verification API: under our XM affiliate accounts? (no-op without tokens)
    ok(ctx.res, forexShape(P(`${FX_JOIN} WHERE f.id = ?`).get(id), { codeSent }), 'created', 201);
  });
  route('GET', '/api/user/user-forex-exchanges/:id', (ctx) => ok(ctx.res, forexShape(myFx(ctx, requireUser(ctx)))));
  route('PUT', '/api/user/user-forex-exchanges/:id', async (ctx) => {
    const u = requireVerified(ctx);
    const r = myFx(ctx, u);
    const b = await body(ctx);
    if (!['pending', 'rejected'].includes(r.status)) throw new HttpError(409, 'not_editable');
    assertOffered({ slug: r.ex_slug });
    if (r.ex_slug === 'exness' && app.exness?.configured) throw new HttpError(409, 'not_editable');   // remove it and link again
    const cd = b.connection_data && typeof b.connection_data === 'object' ? b.connection_data : {};
    const merged = { ...(json(r.connection_data, {}) || {}) };
    for (const [k, v] of Object.entries(cd).slice(0, 10)) if (/^[a-z0-9_]{1,40}$/.test(k) && (typeof v === 'string' || typeof v === 'number')) merged[k] = String(v).trim().slice(0, 120);
    const key = FX_KEYS.find((k) => merged[k]);
    if (!key || !UID_RE.test(merged[key])) throw new HttpError(422, 'validation_failed', { errors: { connection_data: ['invalid'] } });
    if (r.ex_slug === 'xm' && !XM_CLIENT_ID_RE.test(merged[key])) throw new HttpError(422, 'validation_failed', { errors: { 'connection_data.account_id': ['ib_account_invalid'] } });
    if (r.ex_slug === 'xm' && P(`SELECT 1 FROM user_forex_exchanges WHERE exchange_id = ? AND uid = ? AND id <> ?
      AND status IN ('pending','approved')`).get(r.exchange_id, merged[key], r.id)) {
      throw new HttpError(409, 'fx_account_taken', { errors: { connection_data: ['taken'] } });
    }
    // a new identifier needs its own proof
    P(`UPDATE user_forex_exchanges SET uid = ?, connection_data = ?, status = 'pending', reject_reason = NULL, email_verified_at = NULL, account_number = NULL, updated_at = ? WHERE id = ?`).run(merged[key], JSON.stringify(merged), app.now(), r.id);
    if (r.ex_slug === 'exness') app.exness?.verifyLinkSoon(r.id);
    if (r.ex_slug === 'xm') app.xm?.verifyLinkSoon(r.id);
    ok(ctx.res, forexShape(P(`${FX_JOIN} WHERE f.id = ?`).get(r.id)));
  });
  route('DELETE', '/api/user/user-forex-exchanges/:id', (ctx) => {
    const u = requireUser(ctx);
    const r = myFx(ctx, u);
    if (r.status === 'approved') throw new HttpError(409, 'contact_support_to_remove');
    P(`UPDATE user_forex_exchanges SET status = 'inactive', updated_at = ? WHERE id = ?`).run(app.now(), r.id);
    ok(ctx.res, null, 'deleted');
  });
  route('GET', '/api/user/user-forex-exchanges/:id/rebates', (ctx) => {
    const u = requireUser(ctx);
    const r = myFx(ctx, u);
    const rows = P('SELECT synced_at, volume, lots, rebate_cents, period, source FROM forex_sync_runs WHERE user_forex_exchange_id = ? ORDER BY synced_at DESC LIMIT 200').all(r.id);
    ok(ctx.res, forexRebates(r, rows, app.now()));
  });
  // Rebates are credited per reconciliation period (affiliate report import), not streamed per trade: nothing to
  // re-sync on demand. Same answer as the source when a sync is not due.
  route('POST', '/api/user/user-forex-exchanges/:id/rebates', (ctx) => {
    myFx(ctx, requireUser(ctx));
    ok(ctx.res, { queued: false, manual: true }, 'not_due');
  });
  route('POST', '/api/user/user-forex-exchanges/:id/resend-email', (ctx) => {
    const u = requireUser(ctx);
    const r = myFx(ctx, u);
    limit(app, `fx-mail:${u.id}`, 1, 60_000);
    const to = String(r.uid).includes('@') ? r.uid : u.email;
    sendCode(u, 'fx_email', { bound: { fx: r.id }, minutes: 10, to, action: tplLang(u.locale) === 'en' ? 'confirm your CFD account' : 'xác nhận tài khoản CFD', summary: `${r.ex_name} ${r.uid}` });
    ok(ctx.res, { email: maskEmail(to) }, 'otp_sent');
  });
  route('POST', '/api/user/user-forex-exchanges/:id/verify-email', async (ctx) => {
    const u = requireUser(ctx);
    const r = myFx(ctx, u);
    const b = await body(ctx);
    codes.consume(u.id, 'fx_email', b.code, { bound: { fx: r.id }, field: 'code' });
    P('UPDATE user_forex_exchanges SET email_verified_at = ?, updated_at = ? WHERE id = ?').run(app.now(), app.now(), r.id);
    if (r.ex_slug === 'exness') app.exness?.verifyLinkSoon(r.id); // ownership now proven: auto-approve may apply
    ok(ctx.res, forexShape(P(`${FX_JOIN} WHERE f.id = ?`).get(r.id)), 'verified');
  });

  // ============================================================================================== notifications
  route('GET', '/api/user/notifications', (ctx) => {
    const u = requireUser(ctx);
    const rows = P(`SELECT n.*, e.name AS ex_name, e.logo AS ex_logo FROM notifications n LEFT JOIN exchanges e ON e.id = n.exchange_id
      WHERE n.user_id = ? ORDER BY n.created_at DESC, n.id DESC LIMIT 100`).all(u.id);
    ok(ctx.res, rows.map((n) => ({ id: n.id, type: n.type, title: n.title, message: n.message, read: Boolean(n.read_at), created_at: iso(n.created_at),
      exchange: n.ex_name || null, exchange_logo: n.ex_logo || null, link: n.link })), 'Notifications retrieved successfully');
  });
  route('PATCH', '/api/user/notifications/read-all', (ctx) => {
    const u = requireUser(ctx);
    const n = P('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').run(app.now(), u.id).changes;
    ok(ctx.res, { updated: n }, 'ok');
  });
  route('PATCH', '/api/user/notifications/:id/read', (ctx) => {
    const u = requireUser(ctx);
    if (!P('UPDATE notifications SET read_at = COALESCE(read_at, ?) WHERE id = ? AND user_id = ?').run(app.now(), idParam(ctx), u.id).changes) return fail(ctx.res, 404, 'not_found');
    ok(ctx.res, null, 'ok');
  });

  // ============================================================================================== rewards
  route('GET', '/api/user/checkin/config', (ctx) => { requireUser(ctx); ok(ctx.res, rewards.checkinConfig(), 'Success.'); });
  route('GET', '/api/user/checkin/status', (ctx) => ok(ctx.res, rewards.checkinStatus(requireUser(ctx).id), 'Success.'));
  route('POST', '/api/user/checkin', (ctx) => {
    const u = requireVerified(ctx);
    limit(app, `checkin:${u.id}`, 10, 60 * MIN);
    ok(ctx.res, rewards.checkin(u), 'Success.');
  });

  const eventShape = (e) => ({
    id: String(e.id), slug: e.slug, title: e.title, en_title: e.en_title, description: e.description, en_description: e.en_description,
    details: e.details, en_details: e.en_details, start_date: iso(e.start_date), end_date: iso(e.end_date), is_check: Boolean(e.is_check),
    type: e.type, social_link: e.social_link, reward_point: e.reward_point, thumbnail: e.thumbnail, status: e.status,
    condition: json(e.condition, []) || [], phase: rewards.phase(e), created_at: iso(e.created_at), updated_at: iso(e.updated_at),
  });
  route('GET', '/api/user/events', (ctx) => {
    const u = requireUser(ctx);
    const rows = P(`SELECT * FROM events WHERE status = 'active' ORDER BY start_date DESC, id DESC`).all();
    const claimed = new Map(P('SELECT event_id, points, claimed_at FROM event_claims WHERE user_id = ?').all(u.id).map((c) => [c.event_id, c]));
    if (ctx.url.searchParams.get('group_by') === 'claim_status') {
      const out = { claimable: [], unclaimable: [], claimed: [] };
      for (const e of rows) {
        const c = claimed.get(e.id);
        if (c) out.claimed.push({ event: eventShape(e), status: 'claimed', reason: null, claimed_at: iso(c.claimed_at), points: c.points });
        else if (rewards.phase(e) !== 'ongoing') out.unclaimable.push({ event: eventShape(e), status: 'unclaimable', reason: rewards.phase(e) });
        else if (e.type === 'checkin') out.unclaimable.push({ event: eventShape(e), status: 'unclaimable', reason: 'use_checkin' });
        else out.claimable.push({ event: eventShape(e), status: 'claimable', reason: null });
      }
      return ok(ctx.res, out, 'Success.');
    }
    ok(ctx.res, rows.map((e) => ({ ...eventShape(e), claimed: claimed.has(e.id) })), 'Success.');
  });
  route('POST', '/api/user/events/:id/claim', async (ctx) => {
    const u = requireVerified(ctx);
    limit(app, `claim:${u.id}`, 20, 10 * MIN);
    ok(ctx.res, await rewards.claimEvent(u, ctx.params.id), 'claimed');
  });

  route('GET', '/api/user/redemption/inventory', (ctx) => {
    const u = requireUser(ctx);
    ok(ctx.res, P(`SELECT * FROM reward_items WHERE status = 'active' ORDER BY point, id`).all().map((it) => rewards.itemShape(it, u.id)), 'Success.');
  });
  route('POST', '/api/user/redemption/redeem', async (ctx) => {
    const u = requireVerified(ctx);
    const b = await body(ctx);
    limit(app, `redeem:${u.id}`, 10, 10 * MIN);
    ok(ctx.res, rewards.redeem(u, { itemId: b.item_id ?? b.reward_item_id, quantity: b.quantity ?? 1, recipientInfo: b.recipient_info ?? null }), 'redeemed', 201);
  });
  // Points history (Rewards > Points history): every points_ledger row, newest first, in the source's
  // {data: [{type, points_earned, points_spent, status, note, event?, inventory?, shipping_address?}], pagination} shape.
  // type: checkin | event | cash | swag (redemptions, with the item) | refund | admin.
  route('GET', '/api/user/redemption/history', (ctx) => {
    const u = requireUser(ctx);
    const q = ctx.url.searchParams;
    const per = Math.min(100, Math.max(1, int(q.get('per_page')) || 50));
    const page = Math.max(1, int(q.get('page')) || 1);
    const total = P('SELECT COUNT(*) AS n FROM points_ledger WHERE user_id = ?').get(u.id).n;
    const rows = P(`SELECT l.*, e.title AS ev_title, e.en_title AS ev_en_title,
        h.type AS h_type, h.status AS h_status, h.recipient_info AS h_recipient, i.name AS i_name, i.en_name AS i_en_name, i.cash_amount_cents AS i_cash
      FROM points_ledger l
      LEFT JOIN events e ON l.ref_type = 'event' AND e.id = l.ref_id
      LEFT JOIN reward_histories h ON l.ref_type = 'reward_history' AND h.id = l.ref_id
      LEFT JOIN reward_items i ON i.id = h.reward_item_id
      WHERE l.user_id = ? ORDER BY l.created_at DESC, l.id DESC LIMIT ? OFFSET ?`).all(u.id, per, (page - 1) * per);
    const data = rows.map((l) => {
      const earned = l.delta > 0 ? l.delta : 0, spent = l.delta < 0 ? -l.delta : 0;
      const base = { id: l.id, points_earned: earned, points_spent: spent, created_at: iso(l.created_at) };
      if (l.reason === 'redeem' && l.h_type) {
        const info = json(l.h_recipient, null);
        const addr = info && typeof info === 'object' ? [info.name, info.phone, info.address].filter(Boolean).join(', ') : info;
        return { ...base, type: l.h_type, status: l.h_status, note: l.i_en_name || l.i_name,
          inventory: { type: l.h_type, cash_amount: l.i_cash == null ? null : num(l.i_cash), name: l.i_name, en_name: l.i_en_name },
          ...(l.h_type === 'swag' && addr ? { shipping_address: String(addr) } : {}) };
      }
      if (l.reason === 'event') return { ...base, type: 'event', status: 'Complete', note: l.ev_en_title || l.ev_title || null, event: { title: l.ev_title, en_title: l.ev_en_title } };
      return { ...base, type: l.reason, status: 'Complete', note: null };
    });
    ok(ctx.res, { data, pagination: { current_page: page, per_page: per, total, total_pages: Math.max(1, Math.ceil(total / per)) } }, 'Success.');
  });

  // Exness Turbo (source /dashboard/exness-turbo): program rules + whether the user's Exness account is connected.
  // Per-trade holding times are not imported yet, so no period / trade numbers are reported (detail null, never zeros
  // presented as results); the page then says the period is reconciled monthly.
  route('GET', '/api/user/exness-turbo', (ctx) => {
    const u = requireUser(ctx);
    const now = app.now();
    const program = { ...TURBO, state: now < Date.parse(TURBO.start) ? 'soon' : now > Date.parse(TURBO.end) ? 'ended' : 'live' };
    const links = venues.has({ slug: 'exness' }) ? P(`SELECT f.account_number, f.uid, f.status FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id
      WHERE f.user_id = ? AND e.slug = 'exness' ORDER BY f.id`).all(u.id) : [];
    const approved = links.filter((l) => l.status === 'approved');
    const paid = P(`SELECT COALESCE(SUM(amount_cents),0) AS c FROM transactions WHERE user_id = ? AND type = 'exness_turbo' AND status IN ('approved','completed')`).get(u.id).c;
    ok(ctx.res, {
      program, connected: approved.length > 0, pending_connection: !approved.length && links.some((l) => l.status === 'pending'),
      accounts: approved.map((l) => ({ account: String(l.account_number || l.uid), type: null })),
      periods: [], detail: null, paid_total: num(paid), synced_at: null, note: 'not_synced',
    });
  });

  // ============================================================================================== referral
  route('GET', '/api/user/referral/referred-users', (ctx) => {
    const u = requireUser(ctx);
    ok(ctx.res, rewards.referralRows(u.id).map((r) => ({ id: r.id, uid: r.uid, name: r.name, email: maskEmail(r.email), joined_at: r.joined_at,
      volume: Math.round(r.volume * 100) / 100, reward: num(r.reward_cents), claimed: num(r.claimed_cents) })), 'Referred users retrieved successfully');
  });
  route('GET', '/api/user/referral/reward-summary', (ctx) => {
    const u = users.ensureReferralCode(requireUser(ctx));
    const { _rows, _total, _claimed, ...s } = rewards.referralSummary(u.id);
    const register = `${appBase(u.locale)}/register`;
    ok(ctx.res, { ...s, referral_code: u.referral_code, referral_link: `${origin}${register}?ref=${encodeURIComponent(u.referral_code)}` }, 'Reward summary retrieved successfully');
  });
  route('POST', '/api/user/referral/claim-reward', (ctx) => {
    const u = requireVerified(ctx);
    limit(app, `ref-claim:${u.id}`, 5, 10 * MIN);
    ok(ctx.res, rewards.claimReferral(u), 'claimed');
  });

  // ============================================================================================== tickets
  const ticketShape = (t, contents) => ({ id: t.id, subject: t.subject, category: t.category, status: t.status, unread: Boolean(t.user_unread),
    created_at: iso(t.created_at), updated_at: iso(t.updated_at),
    ...(contents ? { contents: contents.map((c) => ({ id: c.id, author: c.author === 'customer' ? 'you' : c.author, content: c.content, created_at: iso(c.created_at) })) } : {}) });
  route('GET', '/api/user/tickets', (ctx) => {
    const u = requireUser(ctx);
    const rows = P('SELECT * FROM tickets WHERE user_id = ? ORDER BY updated_at DESC LIMIT 200').all(u.id);
    ok(ctx.res, { tickets: rows.map((t) => ticketShape(t)), unread: rows.filter((t) => t.user_unread).length });
  });
  route('POST', '/api/user/tickets', async (ctx) => {
    const u = requireVerified(ctx);
    const b = await body(ctx);
    limit(app, `ticket:${u.id}`, 10, 60 * MIN);
    const e = {};
    const subject = str(b.subject), content = str(b.content);
    const category = TICKET_CATEGORIES.includes(b.category) ? b.category : 'general';
    if (!subject || subject.length > 200) e.subject = ['invalid'];
    if (!content || content.length > 5000) e.content = ['invalid'];
    assertValid(e);
    const t = app.now();
    const id = tx(db, () => {
      const tid = Number(P('INSERT INTO tickets (user_id, subject, category, status, created_at, updated_at) VALUES (?,?,?,\'open\',?,?)').run(u.id, subject, category, t, t).lastInsertRowid);
      P(`INSERT INTO ticket_contents (ticket_id, author, author_id, content, created_at) VALUES (?,'customer',?,?,?)`).run(tid, u.id, content, t);
      return tid;
    });
    notifier.admin(`Ticket hỗ trợ mới #${id} (${category}) · ${u.email}: ${subject}`);
    ok(ctx.res, ticketShape(P('SELECT * FROM tickets WHERE id = ?').get(id), P('SELECT * FROM ticket_contents WHERE ticket_id = ? ORDER BY id').all(id)), 'created', 201);
  });
  const myTicket = (ctx, u) => {
    const t = P('SELECT * FROM tickets WHERE id = ? AND user_id = ?').get(idParam(ctx), u.id);
    if (!t) throw new HttpError(404, 'Ticket not found.');
    return t;
  };
  route('GET', '/api/user/tickets/:id', (ctx) => {
    const u = requireUser(ctx);
    const t = myTicket(ctx, u);
    if (t.user_unread && !ctx.viewAs) P('UPDATE tickets SET user_unread = 0 WHERE id = ?').run(t.id);
    const review = P('SELECT * FROM wallet_reviews WHERE ticket_id = ?').get(t.id);
    ok(ctx.res, { ...ticketShape(t, P('SELECT * FROM ticket_contents WHERE ticket_id = ? ORDER BY id').all(t.id)), wallet_review: review ? reviewShape(review) : null });
  });
  route('POST', '/api/user/tickets/:id/contents', async (ctx) => {
    const u = requireUser(ctx);
    const t = myTicket(ctx, u);
    const b = await body(ctx);
    const content = str(b.content);
    if (!content || content.length > 5000) throw new HttpError(422, 'validation_failed', { errors: { content: ['invalid'] } });
    limit(app, `ticket-reply:${u.id}`, 30, 60 * MIN);
    const now = app.now();
    P(`INSERT INTO ticket_contents (ticket_id, author, author_id, content, created_at) VALUES (?,'customer',?,?,?)`).run(t.id, u.id, content, now);
    P(`UPDATE tickets SET status = 'open', updated_at = ? WHERE id = ?`).run(now, t.id);
    ok(ctx.res, ticketShape(P('SELECT * FROM tickets WHERE id = ?').get(t.id), P('SELECT * FROM ticket_contents WHERE ticket_id = ? ORDER BY id').all(t.id)), 'replied', 201);
  });
  route('PUT', '/api/user/tickets/:id', async (ctx) => {
    const u = requireUser(ctx);
    const t = myTicket(ctx, u);
    const b = await body(ctx);
    if (b.status !== 'closed') throw new HttpError(422, 'validation_failed', { errors: { status: ['invalid'] } });
    P(`UPDATE tickets SET status = 'closed', updated_at = ? WHERE id = ?`).run(app.now(), t.id);
    ok(ctx.res, ticketShape(P('SELECT * FROM tickets WHERE id = ?').get(t.id)));
  });

  // ============================================================================================== view-as (end)
  route('POST', '/api/view-as/end', (ctx) => {
    if (ctx.viewAs) db.prepare('UPDATE view_as_tokens SET ended_at = ? WHERE token_hash = ?').run(app.now(), ctx.viewAs.token_hash);
    ctx.res.setHeader('Set-Cookie', `${app.config.secureCookies ? '__Host-bct_viewas' : 'bct_viewas'}=; Max-Age=0; Path=/; HttpOnly${app.config.secureCookies ? '; Secure' : ''}; SameSite=Lax`);
    ok(ctx.res, null, 'view_as_ended');
  });
}
