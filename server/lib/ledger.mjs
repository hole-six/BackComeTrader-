// Double-entry ledger. One posting = one ledger_entries row + lines that sum to zero, written in one transaction.
// Idempotent: the idem_key is UNIQUE; posting the same key again returns the first entry (or throws when the
// caller asks for strict mode, e.g. the admin wallet adjust that must answer 409).
import { tx } from './db.mjs';
import { HttpError } from './http.mjs';

export const SYSTEM_ACCOUNTS = ['sys:cashback', 'sys:referral', 'sys:rewards', 'sys:adjust', 'sys:payout', 'sys:fees'];

export class LedgerError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

export class Ledger {
  constructor({ db, now = Date.now }) {
    this.db = db;
    this.now = now;
    const p = (s) => db.prepare(s);
    this.q = {
      acc: p('SELECT * FROM ledger_accounts WHERE code = ?'),
      accById: p('SELECT * FROM ledger_accounts WHERE id = ?'),
      accIns: p('INSERT INTO ledger_accounts (code, user_id, kind, created_at) VALUES (?,?,?,?)'),
      accAdd: p('UPDATE ledger_accounts SET balance_cents = balance_cents + ? WHERE id = ?'),
      entryByKey: p('SELECT * FROM ledger_entries WHERE idem_key = ?'),
      entryIns: p('INSERT INTO ledger_entries (idem_key, kind, memo, ref_type, ref_id, actor_id, created_at) VALUES (?,?,?,?,?,?,?)'),
      lineIns: p('INSERT INTO ledger_lines (entry_id, account_id, amount_cents) VALUES (?,?,?)'),
      lines: p('SELECT l.*, a.code FROM ledger_lines l JOIN ledger_accounts a ON a.id = l.account_id WHERE l.entry_id = ? ORDER BY l.id'),
      walletByUser: p('SELECT * FROM wallets WHERE user_id = ?'),
      walletIns: p('INSERT INTO wallets (user_id, account_id, hold_account_id, created_at, updated_at) VALUES (?,?,?,?,?)'),
      walletTouch: p('UPDATE wallets SET updated_at = ? WHERE id = ?'),
      sumAll: p('SELECT COALESCE(SUM(amount_cents),0) AS s FROM ledger_lines'),
      sumBad: p('SELECT entry_id, SUM(amount_cents) AS s FROM ledger_lines GROUP BY entry_id HAVING s <> 0 LIMIT 5'),
      drift: p(`SELECT a.id, a.code, a.balance_cents, COALESCE(SUM(l.amount_cents),0) AS real
                FROM ledger_accounts a LEFT JOIN ledger_lines l ON l.account_id = a.id GROUP BY a.id HAVING real <> a.balance_cents LIMIT 5`),
    };
  }

  /** Get or create an account by code. */
  account(code, { userId = null, kind = 'system' } = {}) {
    let a = this.q.acc.get(code);
    if (!a) {
      this.q.accIns.run(code, userId, kind, this.now());
      a = this.q.acc.get(code);
    }
    return a;
  }

  /** The user's wallet row (created on first use) with live balances in cents. */
  wallet(userId) {
    let w = this.q.walletByUser.get(userId);
    if (!w) {
      tx(this.db, () => {
        w = this.q.walletByUser.get(userId);
        if (w) return;
        const a = this.account(`user:${userId}:wallet`, { userId, kind: 'wallet' });
        const h = this.account(`user:${userId}:hold`, { userId, kind: 'hold' });
        const t = this.now();
        this.q.walletIns.run(userId, a.id, h.id, t, t);
        w = this.q.walletByUser.get(userId);
      });
    }
    const acc = this.q.accById.get(w.account_id);
    const hold = this.q.accById.get(w.hold_account_id);
    return { ...w, balance_cents: acc.balance_cents, hold_cents: hold.balance_cents, account_code: acc.code, hold_code: hold.code };
  }

  balance(code) {
    return this.q.acc.get(code)?.balance_cents ?? 0;
  }

  /**
   * Post one balanced entry.
   * @param {object} o
   * @param {string} o.idemKey     unique key; a repeat returns {entry, duplicate:true} (or throws 409 when strict)
   * @param {string} o.kind
   * @param {Array<{account:string, amount:number}>} o.lines  integer cents, sum must be 0
   * @param {Array<string>} [o.nonNegative]  account codes that must not go below zero after posting
   */
  post({ idemKey, kind, lines, memo = null, refType = null, refId = null, actorId = null, strict = false, nonNegative = [] }) {
    if (!idemKey || typeof idemKey !== 'string') throw new LedgerError('idem_key_required');
    if (!Array.isArray(lines) || lines.length < 2) throw new LedgerError('unbalanced', 'an entry needs at least two lines');
    let sum = 0;
    for (const l of lines) {
      if (!Number.isSafeInteger(l.amount) || l.amount === 0) throw new LedgerError('bad_amount', `bad line amount ${l.amount}`);
      sum += l.amount;
    }
    if (sum !== 0) throw new LedgerError('unbalanced', `lines sum to ${sum}`);
    return tx(this.db, () => {
      const existing = this.q.entryByKey.get(idemKey);
      if (existing) {
        if (strict) throw new HttpError(409, 'already_applied', { data: { entry_id: existing.id } });
        return { entry: existing, duplicate: true };
      }
      const r = this.q.entryIns.run(idemKey, kind, memo, refType, refId, actorId, this.now());
      const entryId = Number(r.lastInsertRowid);
      for (const l of lines) {
        const a = typeof l.account === 'object' ? l.account : this.account(l.account, l.opts || {});
        this.q.lineIns.run(entryId, a.id, l.amount);
        this.q.accAdd.run(l.amount, a.id);
      }
      for (const code of nonNegative) {
        if (this.balance(code) < 0) throw new LedgerError('insufficient_funds', `${code} would go negative`);
      }
      return { entry: this.q.entryByKey.get(idemKey), duplicate: false };
    });
  }

  /** Move `amount` cents from one account to another (two lines). */
  transfer({ from, to, amount, ...rest }) {
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new LedgerError('bad_amount', 'transfer amount must be a positive integer');
    return this.post({ ...rest, lines: [{ account: from, amount: -amount }, { account: to, amount }] });
  }

  entryLines(entryId) {
    return this.q.lines.all(entryId);
  }

  /** Global invariants: all lines sum to 0, every entry balances, cached balances equal the line sums. */
  check() {
    const total = this.q.sumAll.get().s;
    const unbalanced = this.q.sumBad.all();
    const drift = this.q.drift.all();
    return { ok: total === 0 && !unbalanced.length && !drift.length, total, unbalanced, drift };
  }
}
