// Admin finance: wallets + root-only adjustments (e-mailed code + request_id idempotency), transactions and the
// withdrawal approve/reject flow, payout audit (risk score, ledger reconciliation), proof of reserve, UID-link and
// forex-account verification queues, affiliate import (preview -> code -> import), affiliate data, crypto payout batches,
// referrals, wallet reviews.
import { ok, fail, HttpError } from '../lib/http.mjs';
import { readMultipart } from '../lib/multipart.mjs';
import { readSheet, buildXlsx } from '../lib/tabular.mjs';
import { toCents, fmt, num } from '../lib/money.mjs';
import { tx } from '../lib/db.mjs';
import { Affiliate } from '../services/affiliate.mjs';
import { lastWeekVn } from '../jobs.mjs';
import {
  requireAdmin, body, assertValid, str, optStr, int, numOr, idParam, pageParams, pageInfo, limit, iso, likeClause, dateStr, json, MIN, DAY,
} from '../lib/api.mjs';
import { txShape, userExchangeShape, forexShape, TX_JOIN, UE_JOIN, FX_JOIN } from '../lib/shapes.mjs';
import { maskEmail } from './user.mjs';
import { effectiveNetworks } from '../lib/settings.mjs';

export const LINK_TRANSITIONS = { pending: ['approved', 'rejected'], approved: ['inactive', 'rejected'], inactive: ['approved'], rejected: ['approved'] };
const SEVERITY = { high: 30, medium: 12, low: 4 };

export function riskScore(flags) {
  const score = Math.min(100, flags.reduce((s, f) => s + (SEVERITY[f.severity] || 0), 0));
  return { score, level: score >= 60 ? 'high' : score >= 25 ? 'medium' : 'low' };
}

export function registerAdminFinanceRoutes(route, app) {
  const { db, users, ledger, money, affiliate, codes, mailer, notifier, settings, audit } = app;
  const origin = app.config.appOrigin;
  const P = (s) => db.prepare(s);
  const log = (ctx, actor, action, targetType, targetId, payload) => audit.log(actor, action, { targetType, targetId, payload, ip: ctx.ip });

  /** Root-admin money-op code: 6 digits to the root's own address, bound to the operation, 10 minutes. */
  const sendRootCode = (ctx, me, purpose, bound, summary) => {
    if (!mailer.configured) throw new HttpError(503, 'mail_not_configured');
    limit(app, `root-code:${me.id}`, 10, 10 * MIN);
    const code = codes.issue(me.id, purpose, { bound, ttlMs: 10 * MIN, sentTo: me.email });
    mailer.send('security-code', { to: me.email, locale: me.locale, data: { name: me.name, code, minutes: 10, action: summary.action, summary: summary.text } });
    log(ctx, me, 'root_code.issue', purpose, bound.wallet || bound.batch || bound.exchange_id || null, { bound });
    return { sent_to: maskEmail(me.email), expires_in: 600 };
  };

  // ============================================================================================== wallets
  const walletRow = (w) => {
    const full = ledger.wallet(w.user_id);
    const u = users.byId(w.user_id);
    return { id: w.id, user_id: w.user_id, user: u ? { id: u.id, name: u.name, email: u.email } : null, balance: fmt(full.balance_cents), hold: fmt(full.hold_cents),
      currency: full.currency, status: full.status, created_at: iso(full.created_at), updated_at: iso(full.updated_at) };
  };
  route('GET', '/api/admin/wallets', (ctx) => {
    requireAdmin(app, ctx, 'wallets.read');
    const { page, perPage, offset } = pageParams(ctx.url.searchParams, { perPage: 15 });
    const total = P('SELECT COUNT(*) AS n FROM wallets').get().n;
    const rows = P(`SELECT w.* FROM wallets w JOIN ledger_accounts a ON a.id = w.account_id ORDER BY a.balance_cents DESC, w.id LIMIT ? OFFSET ?`).all(perPage, offset);
    ok(ctx.res, { wallets: rows.map(walletRow), pagination: pageInfo(total, page, perPage, rows.length) });
  });
  route('GET', '/api/admin/wallets/user/:userId', (ctx) => {
    requireAdmin(app, ctx, 'wallets.read');
    const u = users.byId(idParam(ctx, 'userId'));
    if (!u) return fail(ctx.res, 404, 'not_found');
    ok(ctx.res, walletRow(ledger.wallet(u.id)));
  });
  route('GET', '/api/admin/wallets/:id', (ctx) => {
    requireAdmin(app, ctx, 'wallets.read');
    const w = P('SELECT * FROM wallets WHERE id = ?').get(idParam(ctx));
    if (!w) return fail(ctx.res, 404, 'not_found');
    const entries = P(`SELECT e.*, l.amount_cents FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id WHERE l.account_id IN (?, ?) ORDER BY e.id DESC LIMIT 100`).all(w.account_id, w.hold_account_id);
    ok(ctx.res, { ...walletRow(w), ledger: entries.map((e) => ({ entry_id: e.id, kind: e.kind, amount: fmt(e.amount_cents), memo: e.memo, ref_type: e.ref_type, ref_id: e.ref_id, created_at: iso(e.created_at) })) });
  });
  route('POST', '/api/admin/wallets', async (ctx) => {
    requireAdmin(app, ctx, 'wallets.read');
    const b = await body(ctx);
    const u = users.byId(int(b.user_id));
    if (!u) throw new HttpError(422, 'validation_failed', { errors: { user_id: ['invalid'] } });
    const existed = Boolean(P('SELECT 1 FROM wallets WHERE user_id = ?').get(u.id));
    ok(ctx.res, walletRow(ledger.wallet(u.id)), existed ? 'exists' : 'created', existed ? 200 : 201);
  });
  route('POST', '/api/admin/wallets/users', async (ctx) => {
    requireAdmin(app, ctx, 'wallets.read');
    const b = await body(ctx);
    const ids = Array.isArray(b.user_ids) ? b.user_ids.map(Number).filter(Number.isInteger).slice(0, 500) : [];
    ok(ctx.res, ids.map((id) => users.byId(id)).filter(Boolean).map((u) => walletRow(ledger.wallet(u.id))));
  });

  const adjustBound = (w, direction, cents) => ({ wallet: w.id, direction, amount: cents });
  route('POST', '/api/admin/wallets/:id/adjust-code', async (ctx) => {
    const me = requireAdmin(app, ctx, 'wallets.adjust');
    const w = P('SELECT * FROM wallets WHERE id = ?').get(idParam(ctx));
    if (!w) return fail(ctx.res, 404, 'not_found');
    const b = await body(ctx);
    const cents = toCents(b.amount);
    const e = {};
    if (!['credit', 'deduct'].includes(b.direction)) e.direction = ['invalid'];
    if (!Number.isSafeInteger(cents) || cents <= 0 || cents > 100_000_000) e.amount = ['invalid'];
    assertValid(e);
    const u = users.byId(w.user_id);
    ok(ctx.res, sendRootCode(ctx, me, 'wallet_adjust', adjustBound(w, b.direction, cents), {
      action: me.locale === 'en' ? 'confirm a manual wallet adjustment' : 'xác nhận cộng / trừ ví thủ công',
      text: `${b.direction === 'credit' ? '+' : '-'}${fmt(cents)} USDT · ${u?.email} · ${str(b.note).slice(0, 80)}`,
    }), 'code_sent');
  });
  route('PUT', '/api/admin/wallets/:id', async (ctx) => {
    const me = requireAdmin(app, ctx, 'wallets.adjust');
    const w = P('SELECT * FROM wallets WHERE id = ?').get(idParam(ctx));
    if (!w) return fail(ctx.res, 404, 'not_found');
    const b = await body(ctx);
    const cents = toCents(b.amount);
    const type = b.type || 'cashback';
    const requestId = str(b.request_id);
    const note = str(b.note);
    const e = {};
    if (!['cashback', 'deposit', 'withdraw'].includes(type)) e.type = ['invalid'];
    if (!Number.isSafeInteger(cents) || cents <= 0 || cents > 100_000_000) e.amount = ['invalid'];
    if (!/^[A-Za-z0-9_.:-]{8,100}$/.test(requestId)) e.request_id = ['invalid'];
    if (!note || note.length > 500) e.note = ['invalid'];
    assertValid(e);
    const idemKey = `adj:${requestId}`;
    const prev = P('SELECT id FROM transactions WHERE idem_key = ?').get(idemKey);
    if (prev) throw new HttpError(409, 'already_applied', { data: { transaction_id: prev.id } });
    const direction = type === 'withdraw' ? 'deduct' : 'credit';
    codes.consume(me.id, 'wallet_adjust', b.email_code, { bound: adjustBound(w, direction, cents) });
    const u = users.byId(w.user_id);
    let link = null;
    if (b.user_exchange_id) {
      link = P('SELECT * FROM user_exchanges WHERE id = ? AND user_id = ?').get(int(b.user_exchange_id), u.id);
      if (!link) throw new HttpError(422, 'validation_failed', { errors: { user_exchange_id: ['invalid'] } });
    }
    const r = direction === 'credit'
      ? money.credit(u, { type: type === 'deposit' ? 'deposit' : 'cashback', amountCents: cents, idemKey, source: 'admin_manual', note, sourceAccount: 'sys:adjust',
        exchangeId: link?.exchange_id ?? null, userExchangeId: link?.id ?? null, actorId: me.id, strict: true, detail: { by: me.email, request_id: requestId } })
      : money.debit(u, { amountCents: cents, idemKey, note, actorId: me.id, userExchangeId: link?.id ?? null, exchangeId: link?.exchange_id ?? null });
    log(ctx, me, `wallet.${direction}`, 'wallet', w.id, { user_id: u.id, amount: fmt(cents), type, note, request_id: requestId, transaction_id: r.transaction.id });
    notifier.user(u, direction === 'credit' ? 'deposit' : 'deduct', u.locale === 'en'
      ? `${direction === 'credit' ? '+' : '-'}${fmt(cents)} USDT: ${note}` : `${direction === 'credit' ? '+' : '-'}${fmt(cents)} USDT: ${note}`, { link: '/app/wallet' });
    ok(ctx.res, { ...walletRow(w), transaction: txShape(P(`${TX_JOIN} WHERE t.id = ?`).get(r.transaction.id), { admin: true }) }, 'adjusted');
  });

  // ============================================================================================== transactions
  const txWhere = (q) => {
    const where = [];
    const args = [];
    if (['cashback', 'withdraw', 'deposit', 'referral_reward'].includes(q.get('type'))) { where.push('t.type = ?'); args.push(q.get('type')); }
    if (['pending', 'approved', 'completed', 'rejected'].includes(q.get('status'))) { where.push('t.status = ?'); args.push(q.get('status')); }
    if (int(q.get('exchange_id'))) { where.push('t.exchange_id = ?'); args.push(int(q.get('exchange_id'))); }
    if (int(q.get('user_id'))) { where.push('t.user_id = ?'); args.push(int(q.get('user_id'))); }
    if (q.get('network')) { where.push('t.network = ?'); args.push(q.get('network')); }
    if (q.get('source')) { where.push('t.source = ?'); args.push(q.get('source')); }
    const un = str(q.get('username') || q.get('search'));
    if (un) { const l = likeClause(['u.name', 'u.email', 't.tx_uid'], un); where.push(l.sql); args.push(...l.args); }
    const addr = str(q.get('address'));
    if (addr) { const l = likeClause(['t.address', 't.onchain_transaction_id'], addr); where.push(l.sql); args.push(...l.args); }
    const from = dateStr(q.get('date_from')), to = dateStr(q.get('date_to'));
    if (from) { where.push('t.created_at >= ?'); args.push(Date.parse(from + 'T00:00:00Z')); }
    if (to) { where.push('t.created_at < ?'); args.push(Date.parse(to + 'T00:00:00Z') + DAY); }
    return { w: where.length ? 'WHERE ' + where.join(' AND ') : '', args };
  };
  route('GET', '/api/admin/transactions', (ctx) => {
    requireAdmin(app, ctx, 'transactions.read');
    const q = ctx.url.searchParams;
    const { w, args } = txWhere(q);
    const sortBy = ['created_at', 'amount_cents', 'status'].includes(q.get('sort_by') === 'amount' ? 'amount_cents' : q.get('sort_by')) ? (q.get('sort_by') === 'amount' ? 'amount_cents' : q.get('sort_by')) : 'created_at';
    const dir = (q.get('sort_order') || q.get('sort_direction')) === 'asc' ? 'ASC' : 'DESC';
    const { page, perPage, offset } = pageParams(q, { perPage: 15 });
    const total = P(`SELECT COUNT(*) AS n FROM transactions t JOIN users u ON u.id = t.user_id ${w}`).get(...args).n;
    const rows = P(`${TX_JOIN} ${w} ORDER BY t.${sortBy} ${dir}, t.id ${dir} LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    ok(ctx.res, { transactions: rows.map((t) => txShape(t, { admin: true })), pagination: pageInfo(total, page, perPage, rows.length) });
  });
  route('GET', '/api/admin/transactions/overview', (ctx) => {
    requireAdmin(app, ctx, 'transactions.read');
    const range = ctx.url.searchParams.get('range') || '30d';
    const days = { '7d': 7, '30d': 30, '90d': 90, '12m': 365, all: 36500 }[range] || 30;
    const since = app.now() - days * DAY;
    const totals = Object.fromEntries(P(`SELECT type, COALESCE(SUM(amount_cents),0) AS c FROM transactions WHERE created_at >= ? AND status <> 'rejected' GROUP BY type`).all(since).map((r) => [r.type, num(r.c)]));
    const statuses = Object.fromEntries(P(`SELECT status, COUNT(*) AS n FROM transactions WHERE created_at >= ? GROUP BY status`).all(since).map((r) => [r.status, r.n]));
    const counts = Object.fromEntries(P(`SELECT type, COUNT(*) AS n FROM transactions WHERE created_at >= ? AND status <> 'rejected' GROUP BY type`).all(since).map((r) => [r.type, r.n]));
    ok(ctx.res, {
      range, totals: { cashback: totals.cashback || 0, withdraw: totals.withdraw || 0, referral_reward: totals.referral_reward || 0, deposit: totals.deposit || 0 }, status_counts: statuses,
      counts: { cashback: counts.cashback || 0, withdraw: counts.withdraw || 0, referral_reward: counts.referral_reward || 0, deposit: counts.deposit || 0 },
      by_exchange: P(`SELECT e.id, e.name, e.logo, COALESCE(SUM(t.amount_cents),0) AS c, COUNT(*) AS n FROM transactions t JOIN exchanges e ON e.id = t.exchange_id WHERE t.created_at >= ? AND t.type = 'cashback' GROUP BY e.id ORDER BY c DESC`).all(since).map((r) => ({ id: r.id, name: r.name, logo: r.logo, amount: num(r.c), count: r.n })),
      top_users: P(`SELECT u.id, u.name AS username, u.email, COALESCE(SUM(t.amount_cents),0) AS c FROM transactions t JOIN users u ON u.id = t.user_id WHERE t.created_at >= ? AND t.type = 'cashback' GROUP BY u.id ORDER BY c DESC LIMIT 10`).all(since).map((r) => ({ id: r.id, username: r.username, name: r.username, email: r.email, amount: num(r.c) })),
      daily: P(`SELECT strftime('%Y-%m-%d', created_at / 1000, 'unixepoch', '+7 hours') AS date, COALESCE(SUM(CASE WHEN direction = 1 THEN amount_cents END),0) AS i,
        COALESCE(SUM(CASE WHEN direction = -1 AND status <> 'rejected' THEN amount_cents END),0) AS o FROM transactions WHERE created_at >= ? GROUP BY date ORDER BY date`).all(since).map((r) => ({ date: r.date, in: num(r.i), out: num(r.o) })),
    });
  });

  const auditRequired = (t) => {
    const a = settings.get('withdraw.audit') || {};
    if (!a.enabled) return false;
    if (t.amount_cents >= Math.round(Number(a.from_amount || 0) * 100)) return true;
    return payoutAudit(t).risk.score >= Number(a.from_risk_score || 101);
  };
  route('PATCH', '/api/admin/transactions/:id/status', async (ctx) => {
    const me = requireAdmin(app, ctx, 'withdrawals.decide');
    const id = idParam(ctx);
    const b = await body(ctx);
    const t = P('SELECT * FROM transactions WHERE id = ?').get(id);
    if (!t) return fail(ctx.res, 404, 'not_found');
    const e = {};
    if (!['approved', 'rejected', 'completed'].includes(b.status)) e.status = ['invalid'];
    const onchain = optStr(b.onchain_transaction_id);
    if (b.status === 'approved' && (!onchain || onchain.length > 255)) e.onchain_transaction_id = ['required'];
    if (b.note && str(b.note).length > 1000) e.note = ['max'];
    assertValid(e);
    if (b.status === 'approved' && auditRequired(t) && !t.audited_at) throw new HttpError(409, 'audit_required', { data: { href: `/admin/requests/${t.id}` } });
    const updated = money.decideWithdraw(me, id, { status: b.status, onchainId: onchain, note: optStr(b.note) });
    log(ctx, me, `withdraw.${b.status}`, 'transaction', id, { amount: fmt(t.amount_cents), onchain_transaction_id: onchain, note: optStr(b.note) });
    const u = users.byId(t.user_id);
    if (u) {
      const msg = { approved: ['Withdrawal approved', 'Đã duyệt yêu cầu rút'], rejected: ['Withdrawal rejected and refunded', 'Yêu cầu rút bị từ chối, tiền đã hoàn về ví'], completed: ['Withdrawal completed', 'Rút tiền hoàn tất'] }[b.status];
      notifier.user(u, b.status === 'rejected' ? 'transaction_rejected' : b.status === 'completed' ? 'transaction_completed' : 'transaction_approved',
        `${u.locale === 'en' ? msg[0] : msg[1]}: ${fmt(t.amount_cents)} USDT${b.note ? ' · ' + str(b.note) : ''}`, {
          link: '/app/wallet', force: true,
          mail: { template: 'withdrawal-status', data: { amount: num(t.amount_cents), currency: 'USDT', status: b.status, network: t.network, address: t.address, txid: onchain || t.onchain_transaction_id, reason: b.status === 'rejected' ? optStr(b.note) : null, url: origin + '/app/wallet' } },
        });
    }
    ok(ctx.res, txShape(P(`${TX_JOIN} WHERE t.id = ?`).get(updated.id), { admin: true }), 'updated');
  });

  route('GET', '/api/admin/transactions/export-monthly-report', (ctx) => {
    const me = requireAdmin(app, ctx, 'transactions.read');
    const q = ctx.url.searchParams;
    const from = dateStr(q.get('start_date')), to = dateStr(q.get('end_date'));
    if (!from || !to || from > to) throw new HttpError(422, 'validation_failed', { errors: { start_date: ['invalid'] } });
    const rows = P(`${TX_JOIN} WHERE t.created_at >= ? AND t.created_at < ? ORDER BY t.created_at`).all(Date.parse(from + 'T00:00:00Z'), Date.parse(to + 'T00:00:00Z') + DAY);
    const sheet = [['ID', 'Transaction', 'Date (UTC)', 'User', 'Email', 'Type', 'Direction', 'Status', 'Amount USDT', 'Fee USDT', 'Exchange', 'Network', 'Address', 'On-chain TX', 'Source', 'Period', 'Note']];
    for (const t of rows) sheet.push([t.id, t.tx_uid, iso(t.created_at), t.u_name, t.u_email, t.type, t.direction < 0 ? 'debit' : 'credit', t.status, num(t.amount_cents), num(t.fee_cents), t.ex_name || '', t.network || '', t.address || '', t.onchain_transaction_id || '', t.source || '', t.period || '', t.note || '']);
    const buf = buildXlsx(sheet, `Report ${from.slice(0, 7)}`);
    log(ctx, me, 'transactions.export', 'report', `${from}~${to}`, { rows: rows.length });
    ctx.res.writeHead(200, { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Length': buf.length,
      'Content-Disposition': `attachment; filename="backcomtrader-report-${from}-${to}.xlsx"` });
    ctx.res.end(buf);
  });

  // ============================================================================================== payout audit
  function payoutAudit(t) {
    const u = users.byId(t.user_id);
    const w = ledger.wallet(t.user_id);
    const now = app.now();
    const flags = [];
    const flag = (severity, code, title, detail) => flags.push({ severity, code, title, detail });
    const ageDays = Math.floor((now - u.created_at) / DAY);
    const sums = P(`SELECT
        COALESCE(SUM(CASE WHEN type = 'cashback' AND direction = 1 THEN amount_cents END),0) AS cashback,
        COALESCE(SUM(CASE WHEN type = 'deposit' AND source = 'admin_manual' THEN amount_cents END),0) AS deposits,
        COALESCE(SUM(CASE WHEN type = 'referral_reward' THEN amount_cents END),0) AS referral,
        COALESCE(SUM(CASE WHEN type = 'deposit' AND source = 'reward' THEN amount_cents END),0) AS rewards,
        COALESCE(SUM(CASE WHEN direction = -1 AND source = 'user' AND status IN ('pending','approved','completed') THEN amount_cents END),0) AS withdrawals,
        COALESCE(SUM(CASE WHEN direction = -1 AND source = 'admin_manual' THEN amount_cents END),0) AS deducts
      FROM transactions WHERE user_id = ?`).get(u.id);
    const expected = sums.cashback + sums.deposits + sums.referral + sums.rewards - sums.withdrawals - sums.deducts;
    const diff = w.balance_cents - expected;
    const prior = P(`SELECT amount_cents FROM transactions WHERE user_id = ? AND type = 'withdraw' AND source = 'user' AND status IN ('approved','completed') AND id <> ? ORDER BY amount_cents`).all(u.id, t.id).map((r) => r.amount_cents);
    const median = prior.length ? prior[Math.floor(prior.length / 2)] : 0;
    const addrShared = t.address ? P(`SELECT DISTINCT u.id, u.email FROM whitelist_addresses w JOIN users u ON u.id = w.user_id WHERE w.address = ? AND w.user_id <> ?`).all(t.address, u.id) : [];
    const addrWithdraw = t.address ? P(`SELECT DISTINCT u.id, u.email FROM transactions x JOIN users u ON u.id = x.user_id WHERE x.address = ? AND x.user_id <> ? AND x.type = 'withdraw'`).all(t.address, u.id) : [];
    const sameIp = u.last_login_ip ? P(`SELECT id, email FROM users WHERE last_login_ip = ? AND id <> ? LIMIT 20`).all(u.last_login_ip, u.id) : [];
    const sharedUids = P(`SELECT x.uid, e.name AS exchange, u2.email FROM user_exchanges x JOIN user_exchanges y ON y.exchange_id = x.exchange_id AND y.uid = x.uid AND y.user_id <> x.user_id
      JOIN users u2 ON u2.id = y.user_id JOIN exchanges e ON e.id = x.exchange_id WHERE x.user_id = ? LIMIT 20`).all(u.id);
    const wl = t.whitelist_address_id ? P('SELECT * FROM whitelist_addresses WHERE id = ?').get(t.whitelist_address_id) : null;
    if (ageDays < 3) flag('high', 'new_account', 'Account younger than 3 days', `${ageDays} days`);
    if (Math.abs(diff) > 1) flag('high', 'ledger_mismatch', 'Wallet balance does not match the transaction history', `diff ${fmt(diff)}`);
    if (t.amount_cents > sums.cashback + sums.referral + sums.rewards + sums.deposits) flag('high', 'exceeds_earnings', 'Amount exceeds everything ever credited', fmt(t.amount_cents));
    if (addrShared.length || addrWithdraw.length) flag('high', 'shared_address', 'Address used by other accounts', [...addrShared, ...addrWithdraw].map((x) => x.email).join(', '));
    if (median && t.amount_cents > median * 3 && t.amount_cents > 50_000) flag('medium', 'unusual_amount', 'More than 3x the median prior withdrawal', `median ${fmt(median)}`);
    if (!prior.length) flag('medium', 'first_withdrawal', 'First withdrawal', null);
    if (sameIp.length) flag('medium', 'shared_ip', 'Last login IP shared with other accounts', sameIp.map((x) => x.email).join(', '));
    if (sharedUids.length) flag('medium', 'shared_uid', 'Exchange UID also linked by another account', sharedUids.map((x) => `${x.exchange} ${x.uid}`).join(', '));
    if (wl && now - wl.created_at < DAY) flag('medium', 'new_address', 'Address added less than 24 h ago', iso(wl.created_at));
    if (!u.two_factor_enabled) flag('low', 'no_2fa', 'Two-factor authentication is off', null);
    const lastCb = P(`SELECT MAX(created_at) AS t FROM transactions WHERE user_id = ? AND type = 'cashback'`).get(u.id).t;
    if (lastCb && t.created_at - lastCb < 3_600_000 && t.created_at >= lastCb) flag('low', 'quick_cashout', 'Withdrawal within 1 h of a rebate credit', null);
    return {
      request: { id: t.id, amount: fmt(t.amount_cents), fee: fmt(t.fee_cents), status: t.status, network: t.network, address: t.address, created_at: iso(t.created_at), wallet_added_at: iso(wl?.created_at), onchain_transaction_id: t.onchain_transaction_id, note: t.note, audited_at: iso(t.audited_at) },
      user: { id: u.id, name: u.name, email: u.email, age_days: ageDays, country: u.country, created_at: iso(u.created_at), email_verified: Boolean(u.email_verified_at), two_factor: Boolean(u.two_factor_enabled), last_login_at: iso(u.last_login_at), last_login_ip: u.last_login_ip, referred_by: u.referred_by },
      risk: { ...riskScore(flags), flags },
      ledger: { cashback: num(sums.cashback), deposits: num(sums.deposits), referral: num(sums.referral), rewards: num(sums.rewards), withdrawals: num(sums.withdrawals), deducts: num(sums.deducts), expected: num(expected), wallet_balance: num(w.balance_cents), hold: num(w.hold_cents), diff: num(diff), ok: Math.abs(diff) <= 1, tolerance: 0.01 },
      cashback: {
        by_exchange: P(`SELECT e.name AS exchange, COALESCE(SUM(t.amount_cents),0) AS c, COUNT(*) AS n FROM transactions t JOIN exchanges e ON e.id = t.exchange_id WHERE t.user_id = ? AND t.type = 'cashback' GROUP BY e.id`).all(u.id).map((r) => ({ exchange: r.exchange, amount: num(r.c), count: r.n })),
        rows: P(`${TX_JOIN} WHERE t.user_id = ? AND t.type = 'cashback' ORDER BY t.id DESC LIMIT 50`).all(u.id).map((x) => txShape(x, { admin: true })),
      },
      withdrawals: { count: prior.length, total_paid: num(prior.reduce((s, x) => s + x, 0)), median_prior: num(median), rows: P(`${TX_JOIN} WHERE t.user_id = ? AND t.type = 'withdraw' ORDER BY t.id DESC LIMIT 50`).all(u.id).map((x) => txShape(x, { admin: true })) },
      connections: P(`${UE_JOIN} WHERE ue.user_id = ?`).all(u.id).map((r) => userExchangeShape(r, { admin: true })),
      addresses: P('SELECT * FROM whitelist_addresses WHERE user_id = ?').all(u.id).map((a) => ({ id: a.id, network: a.network, address: a.address, verified: Boolean(a.verified_at), created_at: iso(a.created_at) })),
      linked: { address_shared_users: addrShared, address_withdraw_users: addrWithdraw, same_ip_users: sameIp, shared_exchange_uids: sharedUids },
      generated_at: iso(now),
    };
  }
  route('GET', '/api/admin/payout-audit/overview', (ctx) => {
    requireAdmin(app, ctx, 'transactions.read');
    const pend = P(`SELECT * FROM transactions WHERE type = 'withdraw' AND source = 'user' AND status = 'pending'`).all();
    const levels = { high: 0, medium: 0, low: 0 };
    for (const t of pend.slice(0, 200)) levels[payoutAudit(t).risk.level]++;
    const now = app.now();
    const paid = (d) => num(P(`SELECT COALESCE(SUM(amount_cents),0) AS c FROM transactions WHERE type = 'withdraw' AND source = 'user' AND status IN ('approved','completed') AND decided_at >= ?`).get(now - d * DAY).c);
    ok(ctx.res, {
      pending: { count: pend.length, total: num(pend.reduce((s, t) => s + t.amount_cents, 0)), oldest_at: iso(pend.reduce((m, t) => Math.min(m, t.created_at), Infinity) === Infinity ? null : pend.reduce((m, t) => Math.min(m, t.created_at), Infinity)),
        by_network: P(`SELECT network, COUNT(*) AS count, COALESCE(SUM(amount_cents),0) AS c FROM transactions WHERE type = 'withdraw' AND source = 'user' AND status = 'pending' GROUP BY network`).all().map((r) => ({ network: r.network, count: r.count, total: num(r.c) })),
        risk_levels: levels },
      status: Object.fromEntries(['pending', 'approved', 'completed', 'rejected'].map((s) => {
        const r = P(`SELECT COUNT(*) AS n, COALESCE(SUM(amount_cents),0) AS c FROM transactions WHERE type = 'withdraw' AND source = 'user' AND status = ?`).get(s);
        return [s, { count: r.n, total: num(r.c) }];
      })),
      paid: { d7: paid(7), d30: paid(30), daily: P(`SELECT strftime('%Y-%m-%d', decided_at / 1000, 'unixepoch', '+7 hours') AS date, COALESCE(SUM(amount_cents),0) AS c FROM transactions
        WHERE type = 'withdraw' AND source = 'user' AND status IN ('approved','completed') AND decided_at >= ? GROUP BY date ORDER BY date`).all(now - 30 * DAY).map((r) => ({ date: r.date, total: num(r.c) })) },
      audit: settings.get('withdraw.audit'),
    });
  });
  route('POST', '/api/admin/payout-audit/risk', async (ctx) => {
    requireAdmin(app, ctx, 'transactions.read');
    const b = await body(ctx);
    const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter(Number.isInteger).slice(0, 100) : [];
    const risk = {};
    for (const id of ids) {
      const t = P(`SELECT * FROM transactions WHERE id = ? AND type = 'withdraw'`).get(id);
      if (!t) continue;
      const a = payoutAudit(t);
      risk[id] = { score: a.risk.score, level: a.risk.level, top: a.risk.flags.slice(0, 3).map((f) => f.title) };
    }
    ok(ctx.res, { risk });
  });
  route('GET', '/api/admin/payout-audit/:id', (ctx) => {
    const me = requireAdmin(app, ctx, 'transactions.read');
    const t = P(`SELECT * FROM transactions WHERE id = ? AND type = 'withdraw'`).get(idParam(ctx));
    if (!t) return fail(ctx.res, 404, 'not_found');
    if (ctx.url.searchParams.get('mark') === '1' && app.roles.can(me, 'withdrawals.decide')) {
      P('UPDATE transactions SET audited_at = ? WHERE id = ?').run(app.now(), t.id);
      log(ctx, me, 'withdraw.audited', 'transaction', t.id, null);
      t.audited_at = app.now();
    }
    ok(ctx.res, payoutAudit(t));
  });
  route('GET', '/api/admin/proof-of-reserve', (ctx) => {
    requireAdmin(app, ctx, 'transactions.read');
    const tr = settings.get('treasury.balances') || {};
    const ex = Array.isArray(tr.exchanges) ? tr.exchanges : [];
    const reserveCents = ex.reduce((s, x) => s + (toCents(x.balance) || 0), 0);
    const cust = P(`SELECT COALESCE(SUM(a.balance_cents),0) AS c FROM ledger_accounts a WHERE a.kind IN ('wallet','hold')`).get().c;
    const ratio = cust ? reserveCents / cust : Infinity;
    ok(ctx.res, {
      updated_at: tr.updated_at || null, reserve_total: num(reserveCents), customer_wallets_total: num(cust),
      coverage: ratio >= 1.1 ? 'sufficient' : ratio >= 1 ? 'tight' : 'short',
      exchanges: ex.map((x) => ({ exchange: x.exchange, exchange_logo: x.exchange_logo || null, balance: num(toCents(x.balance) || 0), share: reserveCents ? Math.round(((toCents(x.balance) || 0) / reserveCents) * 10000) / 100 : 0 })),
      note: ex.length ? null : 'Set treasury balances with PUT /api/admin/settings {key:"treasury.balances", value:{exchanges:[{exchange, balance}], updated_at}}',
    });
  });
  route('GET', '/api/admin/networks', (ctx) => { requireAdmin(app, ctx, 'transactions.read'); ok(ctx.res, effectiveNetworks(settings, app.venues)); });

  // ============================================================================================== UID links (crypto)
  route('GET', '/api/admin/user-exchanges', (ctx) => {
    requireAdmin(app, ctx, 'links.read');
    const q = ctx.url.searchParams;
    const where = [];
    const args = [];
    if (['pending', 'approved', 'rejected', 'inactive'].includes(q.get('status'))) { where.push('ue.status = ?'); args.push(q.get('status')); }
    if (int(q.get('user_id'))) { where.push('ue.user_id = ?'); args.push(int(q.get('user_id'))); }
    if (int(q.get('exchange_id'))) { where.push('ue.exchange_id = ?'); args.push(int(q.get('exchange_id'))); }
    const cf = dateStr(q.get('created_from')), ct = dateStr(q.get('created_to'));
    if (cf) { where.push('ue.created_at >= ?'); args.push(Date.parse(cf + 'T00:00:00Z')); }
    if (ct) { where.push('ue.created_at < ?'); args.push(Date.parse(ct + 'T00:00:00Z') + DAY); }
    const s = str(q.get('search'));
    if (s) { const l = likeClause(['u.email', 'u.name', 'ue.uid', 'e.name', 'ue.wallet_address'], s); where.push(l.sql); args.push(...l.args); }
    const dir = q.get('sort_direction') === 'asc' ? 'ASC' : 'DESC';
    const { page, perPage, offset } = pageParams(q, { perPage: 20 });
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = P(`SELECT COUNT(*) AS n FROM user_exchanges ue JOIN exchanges e ON e.id = ue.exchange_id JOIN users u ON u.id = ue.user_id ${w}`).get(...args).n;
    const rows = P(`${UE_JOIN} ${w} ORDER BY ue.created_at ${dir}, ue.id ${dir} LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    // The customer's wallet (or null) on each row: the queue's "Credit / debit" action needs its id.
    const walletQ = P(`SELECT w.id, a.balance_cents AS b, h.balance_cents AS hold FROM wallets w JOIN ledger_accounts a ON a.id = w.account_id JOIN ledger_accounts h ON h.id = w.hold_account_id WHERE w.user_id = ?`);
    const walletOf = (uid) => { const w = walletQ.get(uid); return w ? { id: w.id, balance: fmt(w.b), hold: fmt(w.hold), balance_cents: w.b } : null; };
    ok(ctx.res, { user_exchanges: rows.map((r) => ({ ...userExchangeShape(r, { admin: true }), wallet: walletOf(r.user_id) })), pagination: pageInfo(total, page, perPage, rows.length) });
  });
  route('PATCH', '/api/admin/user-exchanges/:id/status', async (ctx) => {
    const me = requireAdmin(app, ctx, 'links.decide');
    const id = idParam(ctx);
    const b = await body(ctx);
    const r = P(`${UE_JOIN} WHERE ue.id = ?`).get(id);
    if (!r) return fail(ctx.res, 404, 'not_found');
    const reason = str(b.reject_reason);
    if (!['approved', 'rejected', 'inactive'].includes(b.status)) throw new HttpError(422, 'validation_failed', { errors: { status: ['invalid'] } });
    if (b.status === 'rejected' && (!reason || reason.length > 1000)) throw new HttpError(422, 'validation_failed', { errors: { reject_reason: ['required'] } });
    if (!(LINK_TRANSITIONS[r.status] || []).includes(b.status)) throw new HttpError(409, 'invalid_transition', { data: { from: r.status, to: b.status } });
    if (b.status === 'approved' && !app.venues.has({ slug: r.ex_slug })) throw new HttpError(409, 'venue_hidden', { errors: { exchange_id: ['venue_hidden'] } });
    if (b.status === 'approved' && P(`SELECT 1 FROM user_exchanges WHERE exchange_id = ? AND uid = ? AND status = 'approved' AND id <> ?`).get(r.exchange_id, r.uid, r.id)) {
      throw new HttpError(409, 'uid_taken');
    }
    const upd = P(`UPDATE user_exchanges SET status = ?, reject_reason = ?, decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ? AND status = ?`)
      .run(b.status, b.status === 'rejected' ? reason : null, me.id, app.now(), app.now(), id, r.status);
    if (!upd.changes) throw new HttpError(409, 'invalid_transition');
    log(ctx, me, `link.${b.status}`, 'user_exchange', id, { uid: r.uid, exchange: r.ex_name, reason: reason || null });
    const u = users.byId(r.user_id);
    if (u && b.status !== 'inactive') {
      notifier.user(u, b.status === 'approved' ? 'exchange_approved' : 'exchange_rejected',
        `${r.ex_name} UID ${r.uid}${b.status === 'rejected' ? ': ' + reason : ''}`, {
          link: '/app/rebates/connect', exchangeId: r.exchange_id, force: true,
          mail: { template: 'uid-link-status', data: { exchange: r.ex_name, uid: r.uid, status: b.status, reason: b.status === 'rejected' ? reason : null, url: origin + '/app/rebates/connect' } },
        });
    }
    ok(ctx.res, userExchangeShape(P(`${UE_JOIN} WHERE ue.id = ?`).get(id), { admin: true }), 'updated');
  });
  route('PUT', '/api/admin/user-exchanges/:id', async (ctx) => {
    const me = requireAdmin(app, ctx, 'links.decide');
    const id = idParam(ctx);
    const b = await body(ctx);
    const rate = (v) => (v === null || v === '' || v === undefined ? null : numOr(v, NaN));
    const spot = rate(b.spot_rate), fut = rate(b.futures_rate);
    const e = {};
    if (spot !== null && !(spot >= 0 && spot <= 100)) e.spot_rate = ['invalid'];
    if (fut !== null && !(fut >= 0 && fut <= 100)) e.futures_rate = ['invalid'];
    assertValid(e);
    if (!P('UPDATE user_exchanges SET spot_rate = ?, futures_rate = ?, updated_at = ? WHERE id = ?').run(spot, fut, app.now(), id).changes) return fail(ctx.res, 404, 'not_found');
    log(ctx, me, 'link.rates', 'user_exchange', id, { spot_rate: spot, futures_rate: fut });
    ok(ctx.res, userExchangeShape(P(`${UE_JOIN} WHERE ue.id = ?`).get(id), { admin: true }), 'updated');
  });
  route('DELETE', '/api/admin/user-exchanges/:id', (ctx) => {
    const me = requireAdmin(app, ctx, 'links.decide');
    const id = idParam(ctx);
    const r = P('SELECT * FROM user_exchanges WHERE id = ?').get(id);
    if (!r) return fail(ctx.res, 404, 'not_found');
    const used = P('SELECT 1 FROM transactions WHERE user_exchange_id = ? UNION SELECT 1 FROM affiliate_data WHERE user_exchange_id = ? LIMIT 1').get(id, id);
    if (used) P(`UPDATE user_exchanges SET status = 'inactive', updated_at = ? WHERE id = ?`).run(app.now(), id);
    else P('DELETE FROM user_exchanges WHERE id = ?').run(id);
    log(ctx, me, used ? 'link.deactivate' : 'link.delete', 'user_exchange', id, { uid: r.uid });
    ok(ctx.res, null, used ? 'deactivated' : 'deleted');
  });

  // ============================================================================================== forex accounts
  route('GET', '/api/admin/user-forex-exchanges', (ctx) => {
    requireAdmin(app, ctx, 'links.read');
    const q = ctx.url.searchParams;
    const where = [];
    const args = [];
    if (['pending', 'approved', 'rejected', 'inactive'].includes(q.get('status'))) { where.push('f.status = ?'); args.push(q.get('status')); }
    if (int(q.get('exchange_id'))) { where.push('f.exchange_id = ?'); args.push(int(q.get('exchange_id'))); }
    if (int(q.get('user_id'))) { where.push('f.user_id = ?'); args.push(int(q.get('user_id'))); }
    const s = str(q.get('search'));
    if (s) { const l = likeClause(['u.email', 'u.name', 'f.uid', 'f.account_number', 'e.name'], s); where.push(l.sql); args.push(...l.args); }
    const { page, perPage, offset } = pageParams(q, { perPage: 20 });
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = P(`SELECT COUNT(*) AS n FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id JOIN users u ON u.id = f.user_id ${w}`).get(...args).n;
    const rows = P(`${FX_JOIN} ${w} ORDER BY f.created_at ${q.get('sort_direction') === 'asc' ? 'ASC' : 'DESC'} LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    const checks = app.exness ? app.exness.checksFor(rows.filter((r) => r.ex_slug === 'exness').map((r) => r.id)) : new Map();
    const xmChecks = app.xm?.configured ? app.xm.checksFor(rows.filter((r) => r.ex_slug === 'xm').map((r) => r.id)) : new Map();
    ok(ctx.res, { user_forex_exchanges: rows.map((r) => ({ ...forexShape(r, { admin: true }), ...(r.ex_slug === 'exness' ? { exness_check: checks.get(r.id) || null, exness_api: Boolean(app.exness?.configured) } : {}), ...(r.ex_slug === 'xm' && app.xm?.configured ? { xm_check: xmChecks.get(r.id) || null, xm_api: true } : {}) })), pagination: pageInfo(total, page, perPage, rows.length) });
  });
  route('POST', '/api/admin/user-forex-exchanges/sync-bulk', (ctx) => {
    requireAdmin(app, ctx, 'links.decide');
    fail(ctx.res, 422, 'csv_import_only', null, { href: '/admin/affiliate-import' });
  });
  route('GET', '/api/admin/user-forex-exchanges/:id', (ctx) => {
    requireAdmin(app, ctx, 'links.read');
    const r = P(`${FX_JOIN} WHERE f.id = ?`).get(idParam(ctx));
    if (!r) return fail(ctx.res, 404, 'not_found');
    ok(ctx.res, { ...forexShape(r, { admin: true }), ...(r.ex_slug === 'exness' ? { exness_check: app.exness?.checkFor(r.id) || null, exness_api: Boolean(app.exness?.configured) } : {}), ...(r.ex_slug === 'xm' && app.xm?.configured ? { xm_check: app.xm.checkFor(r.id), xm_api: true } : {}) });
  });
  route('PATCH', '/api/admin/user-forex-exchanges/:id/status', async (ctx) => {
    const me = requireAdmin(app, ctx, 'links.decide');
    const id = idParam(ctx);
    const b = await body(ctx);
    const r = P(`${FX_JOIN} WHERE f.id = ?`).get(id);
    if (!r) return fail(ctx.res, 404, 'not_found');
    const reason = str(b.reject_reason);
    if (!['approved', 'rejected', 'inactive'].includes(b.status)) throw new HttpError(422, 'validation_failed', { errors: { status: ['invalid'] } });
    if (b.status === 'rejected' && (!reason || reason.length > 1000)) throw new HttpError(422, 'validation_failed', { errors: { reject_reason: ['required'] } });
    if (!(LINK_TRANSITIONS[r.status] || []).includes(b.status)) throw new HttpError(409, 'invalid_transition', { data: { from: r.status, to: b.status } });
    if (b.status === 'approved' && !app.venues.has({ slug: r.ex_slug })) throw new HttpError(409, 'venue_hidden', { errors: { exchange_id: ['venue_hidden'] } });
    // optional on approval: the MT account / client UID the admin found in the broker's partner area (e-mail-identified
    // links have none yet), so affiliate imports can match it
    const acct = b.status === 'approved' ? str(b.account_number) : '';
    if (acct && !/^[A-Za-z0-9_-]{4,32}$/.test(acct)) throw new HttpError(422, 'validation_failed', { errors: { account_number: ['invalid'] } });
    if (b.status === 'approved' && r.ex_slug === 'exness' && app.exness?.configured) {
      const problem = await app.exness.approvalProblem(id, acct);
      if (problem) throw new HttpError(409, problem);
    }
    if (b.status === 'approved' && r.ex_slug === 'xm' && app.xm?.configured) {
      const problem = await app.xm.approvalProblem(id, acct);
      if (problem) throw new HttpError(409, problem);
    }
    if (acct && P(`SELECT 1 FROM user_forex_exchanges WHERE exchange_id = ? AND id <> ? AND status IN ('pending','approved') AND (uid = ? OR account_number = ?)`).get(r.exchange_id, id, acct, acct)) {
      throw new HttpError(409, 'fx_account_taken', { errors: { account_number: ['taken'] } });
    }
    const connectionData = acct ? JSON.stringify({ ...(json(r.connection_data, {}) || {}), account: acct }) : null;
    const checkCurrentXmId = b.status === 'approved' && r.ex_slug === 'xm';
    const identifierGuard = checkCurrentXmId ? 'AND uid = ? AND account_number IS ?' : '';
    const updated = P(`UPDATE user_forex_exchanges SET status = ?, reject_reason = ?, decided_by = ?, decided_at = ?, updated_at = ?,
      account_number = COALESCE(?, account_number), connection_data = COALESCE(?, connection_data) WHERE id = ? AND status = ? ${identifierGuard}`)
      .run(b.status, b.status === 'rejected' ? reason : null, me.id, app.now(), app.now(), acct || null, connectionData, id, r.status,
        ...(checkCurrentXmId ? [r.uid, r.account_number] : []));
    if (!updated.changes) throw new HttpError(409, 'invalid_transition');
    if (b.status === 'approved' && r.ex_slug === 'exness') app.exness?.requeueFrom(r.created_at);
    log(ctx, me, `forex.${b.status}`, 'user_forex_exchange', id, { uid: r.uid, reason: reason || null, ...(acct ? { account_number: acct } : {}) });
    const u = users.byId(r.user_id);
    if (u && b.status !== 'inactive') {
      notifier.user(u, b.status === 'approved' ? 'forex_approved' : 'forex_rejected', `${r.ex_name} ${r.uid}${b.status === 'rejected' ? ': ' + reason : ''}`, {
        link: '/app/rebates/connect', exchangeId: r.exchange_id, force: true,
        mail: { template: 'uid-link-status', data: { exchange: r.ex_name, uid: acct || r.account_number || r.uid, status: b.status, reason: b.status === 'rejected' ? reason : null, url: origin + '/app/rebates/connect' } },
      });
    }
    ok(ctx.res, forexShape(P(`${FX_JOIN} WHERE f.id = ?`).get(id), { admin: true }), 'updated');
  });
  route('POST', '/api/admin/user-forex-exchanges/:id/sync', (ctx) => {
    requireAdmin(app, ctx, 'links.decide');
    if (!P('SELECT 1 FROM user_forex_exchanges WHERE id = ?').get(idParam(ctx))) return fail(ctx.res, 404, 'not_found');
    fail(ctx.res, 422, 'csv_import_only', null, { href: '/admin/affiliate-import' });
  });
  route('GET', '/api/admin/user-forex-exchanges/:id/sync-history', (ctx) => {
    requireAdmin(app, ctx, 'links.read');
    ok(ctx.res, P('SELECT * FROM forex_sync_runs WHERE user_forex_exchange_id = ? ORDER BY synced_at DESC LIMIT 200').all(idParam(ctx))
      .map((r) => ({ synced_at: iso(r.synced_at), volume: r.volume, lots: r.lots, rebate: num(r.rebate_cents), period: r.period, source: r.source })));
  });
  route('DELETE', '/api/admin/user-forex-exchanges/:id', (ctx) => {
    const me = requireAdmin(app, ctx, 'links.decide');
    const id = idParam(ctx);
    const r = P('SELECT * FROM user_forex_exchanges WHERE id = ?').get(id);
    if (!r) return fail(ctx.res, 404, 'not_found');
    const used = P('SELECT 1 FROM forex_sync_runs WHERE user_forex_exchange_id = ? LIMIT 1').get(id);
    if (used) P(`UPDATE user_forex_exchanges SET status = 'inactive', updated_at = ? WHERE id = ?`).run(app.now(), id);
    else P('DELETE FROM user_forex_exchanges WHERE id = ?').run(id);
    log(ctx, me, used ? 'forex.deactivate' : 'forex.delete', 'user_forex_exchange', id, { uid: r.uid });
    ok(ctx.res, null, used ? 'deactivated' : 'deleted');
  });

  // ============================================================================================== affiliate import
  /** Read the multipart upload (file ≤10 MB, xlsx/xls/csv) + exchange_id + import_time_from/to. */
  async function readImport(ctx) {
    const { fields, files } = await readMultipart(ctx.req, 10 * 1024 * 1024 + 64 * 1024);
    const f = files.find((x) => x.field === 'file') || files[0];
    const e = {};
    if (!f) e.file = ['required'];
    else if (!/\.(xlsx|xls|csv|tsv|txt)$/i.test(f.filename)) e.file = ['type'];
    else if (f.data.length > 10 * 1024 * 1024) e.file = ['too_large'];
    if (!int(fields.exchange_id)) e.exchange_id = ['required'];
    assertValid(e);
    const sheet = readSheet(f);
    const from = dateStr(fields.import_time_from) || str(fields.import_time_from).slice(0, 10);
    const to = dateStr(fields.import_time_to) || str(fields.import_time_to).slice(0, 10);
    return { fields, file: f, sheet, exchangeId: int(fields.exchange_id), from, to };
  }
  route('POST', '/api/admin/affiliate/preview-excel', async (ctx) => {
    requireAdmin(app, ctx, 'affiliate.read');
    const r = await readImport(ctx);
    ok(ctx.res, affiliate.preview({ exchangeId: r.exchangeId, sheet: r.sheet, from: r.from, to: r.to, fileData: r.file.data }));
  });
  route('POST', '/api/admin/affiliate/import-code', async (ctx) => {
    const me = requireAdmin(app, ctx, 'affiliate.import');
    let bound;
    if (String(ctx.req.headers['content-type'] || '').startsWith('multipart/')) {
      const r = await readImport(ctx);
      bound = affiliate.preview({ exchangeId: r.exchangeId, sheet: r.sheet, from: r.from, to: r.to, fileData: r.file.data }).bound;
    } else {
      const b = await body(ctx);
      const src = b.bound && typeof b.bound === 'object' ? b.bound : b;
      bound = { exchange_id: int(src.exchange_id), period_from: str(src.period_from), period_to: str(src.period_to), file_sha256: str(src.file_sha256), rows: int(src.rows, 0), amount: int(src.amount, 0) };
      if (!bound.exchange_id || !/^[a-f0-9]{64}$/.test(bound.file_sha256)) throw new HttpError(422, 'validation_failed', { errors: { bound: ['invalid'] } });
    }
    if (!bound.rows) throw new HttpError(422, 'nothing_to_import');
    ok(ctx.res, { ...sendRootCode(ctx, me, 'affiliate_import', bound, {
      action: me.locale === 'en' ? 'confirm an affiliate import (wallets will be credited)' : 'xác nhận nhập file affiliate (cộng tiền vào ví)',
      text: `${bound.rows} rows · ${fmt(bound.amount)} USDT · ${bound.period_from} ~ ${bound.period_to}`,
    }), bound }, 'code_sent');
  });
  route('POST', '/api/admin/affiliate/import-excel', async (ctx) => {
    const me = requireAdmin(app, ctx, 'affiliate.import');
    const r = await readImport(ctx);
    const pv = affiliate.preview({ exchangeId: r.exchangeId, sheet: r.sheet, from: r.from, to: r.to, fileData: r.file.data });
    codes.consume(me.id, 'affiliate_import', r.fields.email_code, { bound: pv.bound });
    const result = affiliate.import({ exchangeId: r.exchangeId, sheet: r.sheet, from: r.from, to: r.to, fileData: r.file.data, filename: r.file.filename, actor: me });
    log(ctx, me, 'affiliate.import', 'affiliate_import', result.import_id, { exchange_id: r.exchangeId, period: `${r.from}~${r.to}`, imported: result.imported, credited: result.wallet_credited, duplicate_period: result.duplicate_period, failed: result.failed });
    notifier.admin(`Nhập báo cáo hoa hồng #${result.import_id}: ${result.imported} dòng, cộng ${result.wallet_credited} USDT cho ${result.users_credited} khách`);
    ok(ctx.res, result, 'imported');
  });
  route('GET', '/api/admin/affiliate/imports', (ctx) => {
    requireAdmin(app, ctx, 'affiliate.read');
    ok(ctx.res, P(`SELECT i.*, e.name AS exchange, u.email AS actor FROM affiliate_imports i JOIN exchanges e ON e.id = i.exchange_id LEFT JOIN users u ON u.id = i.actor_id ORDER BY i.id DESC LIMIT 200`).all()
      .map((i) => ({ id: i.id, exchange: i.exchange, exchange_id: i.exchange_id, filename: i.filename, period_from: i.period_from, period_to: i.period_to, rows_total: i.rows_total, imported: i.imported,
        duplicate_period: i.duplicate_period, skipped: i.skipped, failed: i.failed, wallet_credited: num(i.wallet_credited_cents), users_credited: i.users_credited, actor: i.actor, created_at: iso(i.created_at) })));
  });

  route('GET', '/api/admin/affiliate-data', (ctx) => {
    requireAdmin(app, ctx, 'affiliate.read');
    const q = ctx.url.searchParams;
    const ex = int(q.get('exchange_id'));
    if (!ex) return ok(ctx.res, { data: [], pagination: pageInfo(0, 1, 15) });
    const s = str(q.get('search'));
    const l = s ? likeClause(['u.email', 'u.name', 'u.referral_code', 'a.uid'], s) : null;
    const order = q.get('sort_by') === 'total_volume' ? 'total_volume' : 'total_refs';
    const dir = q.get('sort_order') === 'asc' ? 'ASC' : 'DESC';
    const { page, perPage, offset } = pageParams(q, { perPage: 15 });
    const base = `FROM affiliate_data a JOIN users u ON u.id = a.user_id WHERE a.exchange_id = ? ${l ? 'AND ' + l.sql : ''}`;
    const args = [ex, ...(l ? l.args : [])];
    const total = P(`SELECT COUNT(DISTINCT a.user_id) AS n ${base}`).get(...args).n;
    const rows = P(`SELECT u.id, u.name, u.email, u.referral_code, COUNT(DISTINCT a.uid) AS total_refs, COALESCE(SUM(a.trading_volume),0) AS total_volume,
        COALESCE(SUM(a.cashback_cents),0) AS cb, COALESCE(SUM(a.acc_fee_cents),0) AS fee ${base} GROUP BY u.id ORDER BY ${order} ${dir} LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    ok(ctx.res, { data: rows.map((r) => ({ inviter: { id: r.id, name: r.name, email: r.email, referral_code: r.referral_code }, total_refs: r.total_refs, total_volume: Math.round(r.total_volume * 100) / 100,
      total_cashback: num(r.cb), total_acc_fee: num(r.fee) })), pagination: pageInfo(total, page, perPage, rows.length) });
  });
  route('GET', '/api/admin/affiliate-data/:inviterId', (ctx) => {
    requireAdmin(app, ctx, 'affiliate.read');
    const uid = idParam(ctx, 'inviterId');
    const u = users.byId(uid);
    if (!u) return fail(ctx.res, 404, 'not_found');
    const ex = int(ctx.url.searchParams.get('exchange_id'));
    const rows = P(`SELECT a.*, e.name AS exchange FROM affiliate_data a JOIN exchanges e ON e.id = a.exchange_id WHERE a.user_id = ? ${ex ? 'AND a.exchange_id = ?' : ''} ORDER BY a.period_to DESC`).all(...(ex ? [uid, ex] : [uid]));
    const byUid = new Map();
    for (const r of rows) {
      const k = `${r.exchange}|${r.uid}`;
      const p = byUid.get(k) || { exchange: r.exchange, uid: r.uid, trading_volume: 0, acc_fee: 0, cashback: 0, affiliate_data_count: 0 };
      p.trading_volume += r.trading_volume; p.acc_fee += r.acc_fee_cents; p.cashback += r.cashback_cents; p.affiliate_data_count++;
      byUid.set(k, p);
    }
    ok(ctx.res, {
      inviter: { id: u.id, name: u.name, email: u.email, referral_code: u.referral_code },
      summary: { total_refs: byUid.size, total_volume: Math.round(rows.reduce((s, r) => s + r.trading_volume, 0) * 100) / 100, total_cashback: num(rows.reduce((s, r) => s + r.cashback_cents, 0)), total_acc_fee: num(rows.reduce((s, r) => s + r.acc_fee_cents, 0)) },
      user_exchanges: [...byUid.values()].map((x) => ({ ...x, trading_volume: Math.round(x.trading_volume * 100) / 100, acc_fee: num(x.acc_fee), cashback: num(x.cashback) })),
      rows: rows.slice(0, 200).map((r) => ({ id: r.id, exchange: r.exchange, uid: r.uid, period: `${r.period_from} ~ ${r.period_to}`, volume: r.trading_volume, fee_profit: num(r.fee_profit_cents), cashback: num(r.cashback_cents), credited: Boolean(r.credited), source: r.source })),
    });
  });
  route('POST', '/api/admin/affiliate-data/sync/:exchangeId', async (ctx) => {
    const me = requireAdmin(app, ctx, 'payouts.build');
    const ex = P('SELECT * FROM exchanges WHERE id = ?').get(idParam(ctx, 'exchangeId'));
    if (!ex) return fail(ctx.res, 404, 'not_found');
    if (!app.venues.has(ex)) return fail(ctx.res, 409, 'venue_hidden', { exchange_id: ['venue_hidden'] });
    const a = app.integrations.forExchange(ex.slug);
    if (!a || !a.fetchCommissions) return fail(ctx.res, 422, a ? 'commissions_not_supported' : 'integration_not_configured', null, { href: '/admin/affiliate-import' });
    const b = String(ctx.req.headers['content-type'] || '').startsWith('application/json') ? await body(ctx) : {};
    const period = b.period_from && b.period_to ? Affiliate.period(dateStr(b.period_from), dateStr(b.period_to)) : lastWeekVn(app.now());
    let fetched;
    try { fetched = await a.fetchCommissions(period); } catch (e) { return fail(ctx.res, 502, 'integration_error', null, { message: e.message }); }
    const stored = affiliate.storeApiRows(ex, fetched.rows, period);
    const batch = affiliate.buildBatch(ex.id, period);
    log(ctx, me, 'affiliate.sync', 'exchange', ex.id, { ...period, ...stored, batch_id: batch.id });
    ok(ctx.res, { ...period, ...stored, skipped: fetched.skipped?.length || 0, batch_id: batch.id }, 'synced');
  });

  // ============================================================================================== crypto payout batches
  const batchShape = (b) => ({ id: b.id, period: `${b.period_from} ~ ${b.period_to}`, period_from: b.period_from, period_to: b.period_to, exchange: b.ex_name, exchange_id: b.exchange_id,
    status: b.status, users: b.users, volume: Math.round(b.volume * 100) / 100, commission: num(b.commission_cents), backcom_amount: num(b.backcom_cents), split: json(b.split, {}),
    built_at: iso(b.built_at), processed_at: iso(b.processed_at) });
  const BATCH = 'SELECT c.*, e.name AS ex_name FROM crypto_payouts c JOIN exchanges e ON e.id = c.exchange_id';
  route('GET', '/api/admin/crypto-payouts', (ctx) => {
    requireAdmin(app, ctx, 'affiliate.read');
    ok(ctx.res, P(`${BATCH} ORDER BY c.period_to DESC, c.id DESC LIMIT 200`).all().map(batchShape));
  });
  route('GET', '/api/admin/crypto-payouts/:id', (ctx) => {
    requireAdmin(app, ctx, 'affiliate.read');
    const b = P(`${BATCH} WHERE c.id = ?`).get(idParam(ctx));
    if (!b) return fail(ctx.res, 404, 'not_found');
    const rows = P(`SELECT r.*, u.name, u.email FROM crypto_payout_rows r LEFT JOIN users u ON u.id = r.user_id WHERE r.batch_id = ? ORDER BY r.backcom_credit_cents DESC`).all(b.id);
    ok(ctx.res, { ...batchShape(b), rows: rows.map((r) => ({ id: r.id, user: r.user_id ? { id: r.user_id, name: r.name, email: r.email } : null, uid: r.uid, volume: r.volume, commission: num(r.commission_cents),
      fee: num(r.fee_cents), exchange_rebate: num(r.exchange_rebate_cents), backcom_credit: num(r.backcom_credit_cents), status: r.status, transaction_id: r.transaction_id })) });
  });
  route('POST', '/api/admin/crypto-payouts', async (ctx) => {
    const me = requireAdmin(app, ctx, 'payouts.build');
    const b = await body(ctx);
    const ex = P('SELECT * FROM exchanges WHERE id = ? OR lower(name) = lower(?) OR slug = lower(?)').get(int(b.exchange_id, -1), str(b.exchange), str(b.exchange));
    if (!ex) throw new HttpError(422, 'validation_failed', { errors: { exchange: ['invalid'] } });
    const period = b.period_from && b.period_to ? Affiliate.period(dateStr(b.period_from), dateStr(b.period_to)) : lastWeekVn(app.now());
    const batch = affiliate.buildBatch(ex.id, period);
    log(ctx, me, 'payout.build', 'crypto_payout', batch.id, period);
    ok(ctx.res, batchShape(P(`${BATCH} WHERE c.id = ?`).get(batch.id)), 'built', 201);
  });
  const batchBound = (b) => ({ batch: b.id, amount: b.backcom_cents, rows: P(`SELECT COUNT(*) AS n FROM crypto_payout_rows WHERE batch_id = ? AND status = 'pending'`).get(b.id).n });
  route('POST', '/api/admin/crypto-payouts/:id/approve-code', (ctx) => {
    const me = requireAdmin(app, ctx, 'payouts.approve');
    const b = P(`${BATCH} WHERE c.id = ?`).get(idParam(ctx));
    if (!b) return fail(ctx.res, 404, 'not_found');
    if (b.status !== 'pending') throw new HttpError(409, 'invalid_transition', { data: { from: b.status } });
    const bound = batchBound(b);
    ok(ctx.res, sendRootCode(ctx, me, 'crypto_batch', bound, {
      action: me.locale === 'en' ? 'approve a crypto rebate batch' : 'duyệt đợt hoàn phí crypto',
      text: `${b.ex_name} ${b.period_from} ~ ${b.period_to} · ${fmt(b.backcom_cents)} USDT · ${bound.rows} rows`,
    }), 'code_sent');
  });
  route('POST', '/api/admin/crypto-payouts/:id', async (ctx) => {
    const me = requireAdmin(app, ctx, 'payouts.build');
    const id = idParam(ctx);
    const b0 = P(`${BATCH} WHERE c.id = ?`).get(id);
    if (!b0) return fail(ctx.res, 404, 'not_found');
    const b = await body(ctx);
    if (b.action === 'rebuild') {
      affiliate.buildBatch(b0.exchange_id, { from: b0.period_from, to: b0.period_to });
      log(ctx, me, 'payout.rebuild', 'crypto_payout', id, null);
    } else if (b.action === 'reject') {
      affiliate.rejectBatch(id, me);
      log(ctx, me, 'payout.reject', 'crypto_payout', id, null);
    } else if (b.action === 'approve') {
      if (!app.roles.can(me, 'payouts.approve')) throw new HttpError(403, 'root_admin_only');
      codes.consume(me.id, 'crypto_batch', b.email_code, { bound: batchBound(b0) });
      const r = affiliate.approveBatch(id, me);
      log(ctx, me, 'payout.approve', 'crypto_payout', id, { credited: fmt(r.credited_cents), users: r.users });
    } else {
      throw new HttpError(422, 'validation_failed', { errors: { action: ['invalid'] } });
    }
    ok(ctx.res, batchShape(P(`${BATCH} WHERE c.id = ?`).get(id)), 'ok');
  });
  route('GET', '/api/admin/exness-turbo', (ctx) => { requireAdmin(app, ctx, 'affiliate.read'); ok(ctx.res, [], 'not_enabled'); });

  // ============================================================================================== referrals
  route('GET', '/api/admin/referrals/users-with-referrals', (ctx) => {
    requireAdmin(app, ctx, 'referrals.read');
    const q = ctx.url.searchParams;
    const s = str(q.get('search'));
    const l = s ? likeClause(['u.email', 'u.name', 'u.uid'], s) : null;
    const sortBy = q.get('sort_by') === 'email' ? 'u.email' : q.get('sort_by') === 'referrals_count' ? 'referrals_count' : 'u.created_at';
    const dir = q.get('sort_direction') === 'asc' ? 'ASC' : 'DESC';
    const { page, perPage, offset } = pageParams(q, { perPage: 15 });
    const w = `WHERE EXISTS (SELECT 1 FROM users r WHERE r.referred_by = u.id) ${l ? 'AND ' + l.sql : ''}`;
    const args = l ? l.args : [];
    const total = P(`SELECT COUNT(*) AS n FROM users u ${w}`).get(...args).n;
    const rows = P(`SELECT u.id, u.uid, u.name, u.email, (SELECT COUNT(*) FROM users r WHERE r.referred_by = u.id) AS referrals_count FROM users u ${w} ORDER BY ${sortBy} ${dir} LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    const pg = pageInfo(total, page, perPage, rows.length);
    ok(ctx.res, { current_page: pg.current_page, data: rows, total, per_page: perPage, last_page: pg.last_page });
  });
  route('GET', '/api/admin/referrals/user/:userId/details', (ctx) => {
    requireAdmin(app, ctx, 'referrals.read');
    const uid = idParam(ctx, 'userId');
    const u = users.byId(uid);
    if (!u) return fail(ctx.res, 404, 'not_found');
    const { _rows, _total, _claimed, referral_config, ...summary } = app.rewards.referralSummary(uid);
    const cfg = app.rewards.referralConfig(uid);
    ok(ctx.res, { user: { id: u.id, name: u.name, email: u.email, referral_code: u.referral_code }, summary, config: { reward_per_million: cfg.reward_per_million, max_volume_millions: cfg.max_volume_millions, custom: cfg.custom },
      referred_users: _rows.map((r) => ({ id: r.id, uid: r.uid, name: r.name, email: r.email, joined_at: r.joined_at, volume: Math.round(r.volume * 100) / 100, reward: num(r.reward_cents), claimed: num(r.claimed_cents) })) });
  });
  route('PUT', '/api/admin/referrals/user/:userId/config', async (ctx) => {
    const me = requireAdmin(app, ctx, 'referrals.write');
    const uid = idParam(ctx, 'userId');
    if (!users.byId(uid)) return fail(ctx.res, 404, 'not_found');
    const b = await body(ctx);
    const per = numOr(b.reward_per_million, NaN), max = numOr(b.max_volume_millions, NaN);
    const e = {};
    if (!(per >= 0 && per <= 10_000)) e.reward_per_million = ['invalid'];
    if (!(max >= 0 && max <= 100_000)) e.max_volume_millions = ['invalid'];
    assertValid(e);
    P(`INSERT INTO referral_configs (user_id, reward_per_million_cents, max_volume_millions, updated_at, updated_by) VALUES (?,?,?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET reward_per_million_cents = excluded.reward_per_million_cents, max_volume_millions = excluded.max_volume_millions, updated_at = excluded.updated_at, updated_by = excluded.updated_by`)
      .run(uid, Math.round(per * 100), max, app.now(), me.id);
    log(ctx, me, 'referral.config', 'user', uid, { reward_per_million: per, max_volume_millions: max });
    ok(ctx.res, app.rewards.referralConfig(uid), 'saved');
  });

  // ============================================================================================== wallet reviews (video)
  const reviewRow = (r) => ({
    id: r.id, status: r.status, user: { id: r.user_id, email: r.email, name: r.name }, network: r.network, address: r.address, code: r.code,
    video: r.video_path ? { seconds: r.video_seconds, size_mb: Math.round((r.video_size / 1048576) * 10) / 10 } : null,
    approved_uids: P(`SELECT e.name AS exchange, ue.uid FROM user_exchanges ue JOIN exchanges e ON e.id = ue.exchange_id WHERE ue.user_id = ? AND ue.status = 'approved'`).all(r.user_id),
    shared_with_accounts: P('SELECT COUNT(DISTINCT user_id) AS n FROM whitelist_addresses WHERE address = ? AND user_id <> ?').get(r.address, r.user_id).n,
    reason: r.reason, ticket_id: r.ticket_id, decided_at: iso(r.decided_at), created_at: iso(r.created_at),
  });
  route('GET', '/api/admin/wallet-reviews', (ctx) => {
    requireAdmin(app, ctx, 'wallet_reviews.decide');
    const st = ctx.url.searchParams.get('status') || 'pending';
    const rows = P(`SELECT r.*, u.email, u.name FROM wallet_reviews r JOIN users u ON u.id = r.user_id WHERE r.status = ? ORDER BY r.id DESC LIMIT 200`).all(st);
    ok(ctx.res, { gdrive: { connected: false, configured: false, email: null, storage: 'local' }, limits: settings.get('withdraw.review'), items: rows.map(reviewRow) });
  });
  route('GET', '/api/admin/wallet-reviews/:id/video', (ctx) => {
    const me = requireAdmin(app, ctx, 'wallet_reviews.decide');
    const r = P('SELECT * FROM wallet_reviews WHERE id = ?').get(idParam(ctx));
    if (!r || !r.video_path) return fail(ctx.res, 404, 'not_found');
    const data = app.storage.read(r.video_path);
    const meta = app.storage.meta(r.video_path);
    if (!data) return fail(ctx.res, 404, 'not_found');
    log(ctx, me, 'wallet_review.video_view', 'wallet_review', r.id, null);
    ctx.res.writeHead(200, { 'Content-Type': meta?.mime || 'video/mp4', 'Content-Length': data.length, 'Cache-Control': 'private, no-store' });
    ctx.res.end(data);
  });
  route('POST', '/api/admin/wallet-reviews/:id/decide', async (ctx) => {
    const me = requireAdmin(app, ctx, 'wallet_reviews.decide');
    const id = idParam(ctx);
    const b = await body(ctx);
    const r = P('SELECT * FROM wallet_reviews WHERE id = ?').get(id);
    if (!r) return fail(ctx.res, 404, 'not_found');
    if (r.status !== 'pending') throw new HttpError(409, 'invalid_transition', { data: { from: r.status } });
    const approve = b.approve === true;
    const reason = str(b.reason);
    if (!approve && (!reason || reason.length > 1000)) throw new HttpError(422, 'validation_failed', { errors: { reason: ['required'] } });
    if (approve && !P(`SELECT 1 FROM audit_log WHERE action = 'wallet_review.video_view' AND target_id = ? AND actor_id = ?`).get(String(id), me.id)) {
      throw new HttpError(409, 'watch_video_first');
    }
    const t = app.now();
    tx(db, () => {
      P('UPDATE wallet_reviews SET status = ?, reason = ?, decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ?').run(approve ? 'approved' : 'rejected', approve ? null : reason, me.id, t, t, id);
      if (r.ticket_id) {
        P(`INSERT INTO ticket_contents (ticket_id, author, author_id, content, created_at) VALUES (?,'system',?,?,?)`).run(r.ticket_id, me.id, approve ? 'Wallet verified.' : `Wallet not verified: ${reason}`, t);
        P(`UPDATE tickets SET status = 'closed', user_unread = 1, updated_at = ? WHERE id = ?`).run(t, r.ticket_id);
      }
    });
    log(ctx, me, `wallet_review.${approve ? 'approve' : 'reject'}`, 'wallet_review', id, { reason: reason || null });
    const u = users.byId(r.user_id);
    if (u) notifier.user(u, approve ? 'wallet_verified' : 'wallet_rejected', `${r.network} ${r.address}${approve ? '' : ': ' + reason}`, { link: '/app/wallet', force: true,
      mail: { template: 'generic', data: { subject: approve ? (u.locale === 'en' ? 'Wallet verified' : 'Ví đã được xác minh') : (u.locale === 'en' ? 'Wallet not verified' : 'Ví chưa được xác minh'), body: `${r.network} ${r.address}${approve ? '' : '\n\n' + reason}` } } });
    ok(ctx.res, reviewRow(P('SELECT r.*, u.email, u.name FROM wallet_reviews r JOIN users u ON u.id = r.user_id WHERE r.id = ?').get(id)), 'decided');
  });
}
