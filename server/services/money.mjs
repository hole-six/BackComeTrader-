// Money service: every wallet movement goes through here. Each operation writes a `transactions` row (the business
// record) and one balanced ledger entry, in one SQLite transaction, keyed by an idempotency key.
//
// Withdrawal state machine (state-machines.md §1):
//   (request + e-mail OTP) -> pending      ledger: wallet -> hold            (amount)
//   pending  -> rejected                   ledger: hold -> wallet            (refund)
//   pending  -> approved (onchain tx id)   ledger: hold -> sys:payout (amount - fee), hold -> sys:fees (fee)
//   approved -> completed                  no money moves (confirmation of the on-chain transfer)
import { randomBytes } from 'node:crypto';
import { tx } from '../lib/db.mjs';
import { HttpError } from '../lib/http.mjs';
import { fmt } from '../lib/money.mjs';
import { LedgerError } from '../lib/ledger.mjs';
import { effectiveNetworks } from '../lib/settings.mjs';

export const WITHDRAW_TRANSITIONS = { pending: ['approved', 'rejected'], approved: ['completed'], completed: [], rejected: [] };

const SOURCE_ACCOUNT = { cashback: 'sys:cashback', referral_reward: 'sys:referral', deposit: 'sys:adjust', reward: 'sys:rewards' };

export const newTxUid = () => 'TX-' + randomBytes(6).toString('hex').toUpperCase();

export class Money {
  constructor(app) {
    this.app = app;
    this.db = app.db;
    this.ledger = app.ledger;
    const p = (s) => this.db.prepare(s);
    this.q = {
      byIdem: p('SELECT * FROM transactions WHERE idem_key = ?'),
      byId: p('SELECT * FROM transactions WHERE id = ?'),
      ins: p(`INSERT INTO transactions (tx_uid, user_id, wallet_id, type, amount_cents, fee_cents, direction, status, note, onchain_transaction_id,
              exchange_id, user_exchange_id, whitelist_address_id, network, address, detail, source, period, idem_key, created_at, updated_at, completed_at)
              VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`),
      setStatus: p(`UPDATE transactions SET status = ?, note = COALESCE(?, note), onchain_transaction_id = COALESCE(?, onchain_transaction_id),
                    decided_by = COALESCE(?, decided_by), decided_at = COALESCE(?, decided_at), completed_at = COALESCE(?, completed_at), updated_at = ?
                    WHERE id = ? AND status = ?`),
      pendingCount: p(`SELECT COUNT(*) AS n FROM transactions WHERE user_id = ? AND type = 'withdraw' AND source = 'user' AND status = 'pending'`),
      sum24h: p(`SELECT COALESCE(SUM(amount_cents),0) AS s FROM transactions WHERE user_id = ? AND type = 'withdraw' AND source = 'user'
                 AND status IN ('pending','approved','completed') AND created_at > ?`),
      ueStats: p(`UPDATE user_exchanges SET backcom_cashback_cents = backcom_cashback_cents + ?, exchange_cashback_cents = exchange_cashback_cents + ?,
                  trading_volume = trading_volume + ?, last_cashback_at = ?, updated_at = ? WHERE id = ?`),
    };
  }

  /**
   * Credit a wallet (cashback, referral reward, admin deposit, cash reward). Idempotent on idemKey: a repeat returns
   * {transaction, duplicate:true} without moving money.
   */
  credit(user, { type, amountCents, idemKey, source, note = null, detail = null, exchangeId = null, userExchangeId = null, period = null,
    actorId = null, sourceAccount = null, status = 'completed', exchangeRebateCents = 0, volume = 0, strict = false }) {
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new HttpError(422, 'invalid_amount', { errors: { amount: ['invalid'] } });
    if (!idemKey) throw new Error('credit(): idemKey required');
    return tx(this.db, () => {
      const prev = this.q.byIdem.get(idemKey);
      if (prev) {
        if (strict) throw new HttpError(409, 'already_applied', { data: { transaction_id: prev.id } });
        return { transaction: prev, duplicate: true };
      }
      const w = this.ledger.wallet(user.id);
      const t = this.app.now();
      const r = this.q.ins.run(newTxUid(), user.id, w.id, type === 'reward' ? 'deposit' : type, amountCents, 0, 1, status, note, null, exchangeId, userExchangeId,
        null, null, null, detail == null ? null : (typeof detail === 'string' ? detail : JSON.stringify(detail)), source, period, idemKey, t, t, t);
      const id = Number(r.lastInsertRowid);
      this.ledger.transfer({
        from: sourceAccount || SOURCE_ACCOUNT[type] || 'sys:adjust', to: w.account_code, amount: amountCents,
        idemKey: `tx:${idemKey}`, kind: type, refType: 'transaction', refId: id, actorId, memo: note,
      });
      if (userExchangeId && (type === 'cashback')) this.q.ueStats.run(amountCents, exchangeRebateCents, volume || 0, t, t, userExchangeId);
      return { transaction: this.q.byId.get(id), duplicate: false };
    });
  }

  /** Admin deduct: wallet -> sys:adjust. Fails with 422 insufficient_funds when the wallet would go negative. */
  debit(user, { amountCents, idemKey, note, actorId, userExchangeId = null, exchangeId = null, strict = true, source = 'admin_manual' }) {
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new HttpError(422, 'invalid_amount', { errors: { amount: ['invalid'] } });
    return tx(this.db, () => {
      const prev = this.q.byIdem.get(idemKey);
      if (prev) {
        if (strict) throw new HttpError(409, 'already_applied', { data: { transaction_id: prev.id } });
        return { transaction: prev, duplicate: true };
      }
      const w = this.ledger.wallet(user.id);
      if (w.balance_cents < amountCents) throw new HttpError(422, 'insufficient_funds', { errors: { amount: ['insufficient_funds'] } });
      const t = this.app.now();
      const r = this.q.ins.run(newTxUid(), user.id, w.id, 'withdraw', amountCents, 0, -1, 'completed', note, null, exchangeId, userExchangeId,
        null, null, null, null, source, null, idemKey, t, t, t);
      const id = Number(r.lastInsertRowid);
      this.post(() => this.ledger.transfer({
        from: w.account_code, to: 'sys:adjust', amount: amountCents, idemKey: `tx:${idemKey}`, kind: 'adjust_debit',
        refType: 'transaction', refId: id, actorId, memo: note, nonNegative: [w.account_code],
      }));
      return { transaction: this.q.byId.get(id), duplicate: false };
    });
  }

  post(fn) {
    try { return fn(); } catch (e) {
      if (e instanceof LedgerError && e.code === 'insufficient_funds') throw new HttpError(422, 'insufficient_funds', { errors: { amount: ['insufficient_funds'] } });
      throw e;
    }
  }

  /** Validate a withdraw request against settings `withdraw.*`. Returns {network, feeCents}. */
  checkWithdraw(user, { amountCents, network, address }) {
    const s = this.app.settings;
    const networks = effectiveNetworks(s, this.app.venues);
    const limits = s.get('withdraw.limits') || {};
    const errors = {};
    const net = networks[network];
    if (!net || net.status !== 'active') errors.network = ['invalid'];
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) errors.amount = ['invalid'];
    if (!address || String(address).length > 255) errors.address = ['invalid'];
    if (Object.keys(errors).length) throw new HttpError(422, 'validation_failed', { errors });
    const min = Math.round(Number(net.min_amount || 0) * 100);
    const fee = Math.round(Number(net.fee || 0) * 100);
    if (amountCents < min) throw new HttpError(422, 'below_minimum', { errors: { amount: ['min'] }, data: { min_amount: fmt(min) } });
    if (amountCents <= fee) throw new HttpError(422, 'below_fee', { errors: { amount: ['min'] } });
    if (limits.max_per_request && amountCents > Math.round(limits.max_per_request * 100)) {
      throw new HttpError(422, 'above_max_per_request', { errors: { amount: ['max'] }, data: { max_per_request: limits.max_per_request } });
    }
    if (limits.max_pending_per_user && this.q.pendingCount.get(user.id).n >= limits.max_pending_per_user) {
      throw new HttpError(422, 'pending_limit', { errors: { amount: ['pending_limit'] } });
    }
    if (limits.max_per_24h && this.q.sum24h.get(user.id, this.app.now() - 86_400_000).s + amountCents > Math.round(limits.max_per_24h * 100)) {
      throw new HttpError(422, 'daily_limit', { errors: { amount: ['daily_limit'] } });
    }
    if (net.chain === 'Internal Transfer' && limits.only_connected_uid) {
      const slug = net.exchange || String(network).replace(/_internal_transfer$/, '');
      const okUid = this.db.prepare(`SELECT 1 FROM user_exchanges ue JOIN exchanges e ON e.id = ue.exchange_id
        WHERE ue.user_id = ? AND ue.status = 'approved' AND e.slug = ? AND ue.uid = ?`).get(user.id, slug, String(address).trim());
      if (!okUid) throw new HttpError(422, 'uid_not_connected', { errors: { address: ['uid_not_connected'] } });
    }
    const review = s.get('withdraw.review') || {};
    if (net.chain !== 'Internal Transfer' && review.required_for_onchain) {
      const ok = this.db.prepare(`SELECT 1 FROM wallet_reviews WHERE user_id = ? AND network = ? AND address = ? AND status = 'approved'`).get(user.id, network, address);
      if (!ok) throw new HttpError(422, 'wallet_review_required', { errors: { address: ['wallet_review_required'] } });
    }
    return { net, feeCents: fee };
  }

  /** Create the pending withdrawal and hold the funds (after the OTP was verified). */
  createWithdraw(user, { amountCents, network, address, whitelistId = null, detail = null, idemKey }) {
    return tx(this.db, () => {
      const prev = this.q.byIdem.get(idemKey);
      if (prev) return { transaction: prev, duplicate: true };
      const { feeCents } = this.checkWithdraw(user, { amountCents, network, address });
      const w = this.ledger.wallet(user.id);
      if (w.balance_cents < amountCents) throw new HttpError(422, 'insufficient_funds', { errors: { amount: ['insufficient_funds'] } });
      const t = this.app.now();
      const r = this.q.ins.run(newTxUid(), user.id, w.id, 'withdraw', amountCents, feeCents, -1, 'pending', null, null, null, null,
        whitelistId, network, String(address).trim(), detail == null ? null : (typeof detail === 'string' ? detail : JSON.stringify(detail)), 'user', null, idemKey, t, t, null);
      const id = Number(r.lastInsertRowid);
      this.post(() => this.ledger.transfer({
        from: w.account_code, to: w.hold_code, amount: amountCents, idemKey: `wd:${id}:hold`, kind: 'withdraw_hold',
        refType: 'transaction', refId: id, actorId: user.id, nonNegative: [w.account_code],
      }));
      return { transaction: this.q.byId.get(id), duplicate: false };
    });
  }

  /** Admin decision on a withdrawal: approved | rejected | completed. */
  decideWithdraw(actor, txId, { status, onchainId = null, note = null }) {
    return tx(this.db, () => {
      const t0 = this.q.byId.get(txId);
      if (!t0) throw new HttpError(404, 'not_found');
      if (t0.type !== 'withdraw' || t0.source !== 'user') throw new HttpError(422, 'not_a_withdrawal');
      if (!(WITHDRAW_TRANSITIONS[t0.status] || []).includes(status)) {
        throw new HttpError(409, 'invalid_transition', { data: { from: t0.status, to: status } });
      }
      const w = this.ledger.wallet(t0.user_id);
      const t = this.app.now();
      if (status === 'approved') {
        const lines = [{ account: w.hold_code, amount: -t0.amount_cents }, { account: 'sys:payout', amount: t0.amount_cents - t0.fee_cents }];
        if (t0.fee_cents > 0) lines.push({ account: 'sys:fees', amount: t0.fee_cents });
        this.ledger.post({ idemKey: `wd:${t0.id}:payout`, kind: 'withdraw_payout', lines, refType: 'transaction', refId: t0.id, actorId: actor?.id, nonNegative: [w.hold_code] });
      } else if (status === 'rejected') {
        this.ledger.transfer({ from: w.hold_code, to: w.account_code, amount: t0.amount_cents, idemKey: `wd:${t0.id}:refund`, kind: 'withdraw_refund',
          refType: 'transaction', refId: t0.id, actorId: actor?.id, memo: note, nonNegative: [w.hold_code] });
      }
      const r = this.q.setStatus.run(status, note, onchainId, actor?.id ?? null, status === 'completed' ? null : t, status === 'completed' ? t : null, t, t0.id, t0.status);
      if (!r.changes) throw new HttpError(409, 'invalid_transition', { data: { from: t0.status, to: status } });
      return this.q.byId.get(t0.id);
    });
  }
}
