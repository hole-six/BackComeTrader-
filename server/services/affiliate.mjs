// Affiliate data: broker/exchange IB reports (CSV/XLSX upload or partner-API sync) -> per-account rebate -> wallet credit.
//
//   preview  parse + match each UID to an approved link + compute the rebate with the site's rules; nothing is written.
//   import   (root admin + e-mailed code bound to exchange, period, file hash, valid rows and total) writes affiliate_data
//            and credits wallets. Each row runs in its own savepoint: a failing row is rolled back and reported, the
//            rest still import. Idempotency key per account and period: aff:{exchange}:{uid}:{from}:{to}, shared with
//            the crypto batches, so the same commission can never be credited twice.
//   batches  rows synced from partner APIs (source=api) are grouped weekly into crypto_payouts; approving a batch
//            (root + code) credits BackComTrader's share; exchanges in "auto" mode are recorded only.
import { createHash } from 'node:crypto';
import { tx } from '../lib/db.mjs';
import { tplLang } from '../lib/langs.mjs';
import { HttpError } from '../lib/http.mjs';
import { toCents, fmt, num } from '../lib/money.mjs';
import { computeRebate, parseRules } from '../lib/rebates.mjs';

// Header aliases. XM (Partners Platform → Reports → Lot Rebate Statistics / Trader Transactions) and Vantage (IB Portal →
// Rebate Report) names are listed too: their exports carry "Login" / "MT4/MT5 ID" / "Account Number" / "Trading Account",
// "Lots" / "Volume (Lots)" / "Traded Lots", and "Lot Rebate" / "Rebate (USD)" / "Rebate Amount" next to a "Commission"
// column that can be the CLIENT's trading commission: an earnings column (fee_profit_strong) always wins over a plain
// "Commission" one (docs/research/broker-apis/XM-VANTAGE.md, fixtures server/test/fixtures/partner-reports/).
const CUR = '(?:[ _]?\\((?:usd|usdt|us\\$|\\$)\\)|[ _]usdt?)?';
const ALIASES = {
  uid: /^(uid|user[ _]?id|client[ _]?(uid|id|account|login)|client[ _]?account[ _]?(no\.?|number|id)|account([ _]?(no\.?|number|id|#))?|login([ _]?id)?|mt[45]?[ _]?(account|login|id)|mt4\/mt5[ _]?(account|login|id)|trading[ _]?account([ _]?(no\.?|number|id))?|real[ _]?account([ _]?(no\.?|number))?|invitee[ _]?uid|sub[ _]?uid|customer[ _]?(id|uid)|referral[ _]?uid|trader[ _]?(id|login)|tài khoản|số tài khoản)$/i,
  fee_profit_strong: new RegExp(`^((total|net|ib|my|partner|affiliate|lot)[ _]?)?(rebates?|rebate[ _]?amount|lot[ _]?rebates?|earnings?|rewards?|payout|ib[ _]?commission|my[ _]?commission|partner[ _]?commission|affiliate[ _]?commission|commission[ _]?earned|hoa hồng)${CUR}$`, 'i'),
  fee_profit: /^(fee[ _]?profit|commission|commissions|my[ _]?commission|ib[ _]?commission|affiliate[ _]?commission|net[ _]?commission|total[ _]?commission|commission[ _]?amount|commission[ _]?\((usdt?|\$)\)|commission[ _]?usdt?|reward|rewards|rebate|rebates|earnings?|payout|amount[ _]?\(usdt?\)|hoa hồng)$/i,
  fee_profit_loose: /(commission|reward|rebate|earning|hoa hồng|profit)/i,
  trading_volume: /^(trading[ _]?volume|volume|volume[ _]?\(usdt?\)|volume[ _]?usdt?|turnover|trade[ _]?volume|total[ _]?volume|khối lượng)$/i,
  lots: /^(lots?|volume[ _]?\(lots?\)|volume[ _]?lots?|traded[ _]?lots|total[ _]?lots|closed[ _]?lots|lots?[ _]?traded|lot[ _]?volume|số lot)$/i,
  acc_fee: /^(acc[ _]?fee|trading[ _]?fees?|fees?[ _]?paid|total[ _]?fees?|fee|fees|phí)$/i,
};

export function mapHeader(row) {
  const cols = {};
  const cells = row.map((c) => String(c ?? '').trim());
  // an explicit earnings column first (Vantage / XM exports also have the client's "Commission")
  const strong = cells.findIndex((c) => ALIASES.fee_profit_strong.test(c));
  if (strong >= 0) cols.fee_profit = strong;
  cells.forEach((c, i) => {
    if (i === strong) return;
    for (const k of ['uid', 'fee_profit', 'lots', 'trading_volume', 'acc_fee']) {
      if (cols[k] === undefined && ALIASES[k].test(c)) { cols[k] = i; return; }
    }
  });
  if (cols.fee_profit === undefined) {
    const i = cells.findIndex((c, idx) => ALIASES.fee_profit_loose.test(c) && !/(status|type|date|rate|%|tier|level|plan)/i.test(c) && !Object.values(cols).includes(idx));
    if (i >= 0) cols.fee_profit = i;
  }
  return cols;
}

/** Turn a sheet into records: [{row, uid, fee_profit_cents, trading_volume, lots, acc_fee_cents, error}] */
export function sheetRecords(sheet) {
  let headerAt = -1, cols = null;
  for (let i = 0; i < Math.min(sheet.length, 25); i++) {
    const c = mapHeader(sheet[i]);
    if (c.uid !== undefined && c.fee_profit !== undefined) { headerAt = i; cols = c; break; }
  }
  if (headerAt < 0) throw new HttpError(422, 'unrecognised_columns', { errors: { file: ['columns_not_found'] }, data: { expected: ['uid', 'commission (fee_profit)', 'volume?', 'lots?', 'fee?'] } });
  const out = [];
  for (let i = headerAt + 1; i < sheet.length; i++) {
    const r = sheet[i];
    let uid = String(r[cols.uid] ?? '').trim().replace(/\.0+$/, '');
    if (/^\d+(\.\d+)?e\+?\d+$/i.test(uid)) uid = BigInt(Math.round(Number(uid))).toString();
    if (!uid || /^(total|tổng|sum)/i.test(uid)) continue;
    const fee = toCents(r[cols.fee_profit]);
    const rec = {
      row: i + 1, uid,
      fee_profit_cents: fee,
      trading_volume: cols.trading_volume !== undefined ? Number(String(r[cols.trading_volume] ?? '').replace(/[,\s$]/g, '')) || 0 : 0,
      lots: cols.lots !== undefined ? Number(String(r[cols.lots] ?? '').replace(/[,\s]/g, '')) || 0 : 0,
      acc_fee_cents: cols.acc_fee !== undefined ? Math.max(0, toCents(r[cols.acc_fee]) || 0) : 0,
      error: fee === null ? 'invalid_amount' : null,
    };
    out.push(rec);
  }
  // one row per UID: sum duplicates inside the same file
  const byUid = new Map();
  for (const r of out) {
    const p = byUid.get(r.uid);
    if (!p) { byUid.set(r.uid, { ...r, rows: [r.row] }); continue; }
    p.rows.push(r.row);
    if (r.error || p.error) { p.error = p.error || r.error; continue; }
    p.fee_profit_cents += r.fee_profit_cents; p.trading_volume += r.trading_volume; p.lots += r.lots; p.acc_fee_cents += r.acc_fee_cents;
  }
  return [...byUid.values()];
}

export class Affiliate {
  constructor(app) {
    this.app = app;
    this.db = app.db;
    const p = (s) => this.db.prepare(s);
    this.q = {
      ex: p('SELECT * FROM exchanges WHERE id = ?'),
      linkCrypto: p(`SELECT ue.*, u.email, u.name, u.locale, u.email_notifications FROM user_exchanges ue JOIN users u ON u.id = ue.user_id
                     WHERE ue.exchange_id = ? AND ue.uid = ? AND ue.status = 'approved' AND u.status = 'active'`),
      linkForex: p(`SELECT f.*, u.email, u.name, u.locale, u.email_notifications FROM user_forex_exchanges f JOIN users u ON u.id = f.user_id
                    WHERE f.exchange_id = ? AND (f.uid = ? OR f.account_number = ?) AND f.status = 'approved' AND u.status = 'active'`),
      overlap: p(`SELECT * FROM affiliate_data WHERE exchange_id = ? AND uid = ? AND period_from <= ? AND period_to >= ? LIMIT 1`),
      insData: p(`INSERT INTO affiliate_data (exchange_id, user_id, user_exchange_id, uid, trading_volume, lots, fee_profit_cents, acc_fee_cents, cashback_cents,
                  exchange_rebate_cents, period_from, period_to, import_id, source, credited, raw, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`),
      markCredited: p('UPDATE affiliate_data SET credited = 1, transaction_id = ? WHERE id = ?'),
      insImport: p(`INSERT INTO affiliate_imports (exchange_id, filename, file_sha256, period_from, period_to, rows_total, actor_id, created_at) VALUES (?,?,?,?,?,?,?,?)`),
      updImport: p(`UPDATE affiliate_imports SET imported = ?, duplicate_period = ?, skipped = ?, failed = ?, wallet_credited_cents = ?, users_credited = ? WHERE id = ?`),
      fxStats: p(`UPDATE user_forex_exchanges SET rebate_earned_cents = rebate_earned_cents + ?, trading_lots = trading_lots + ?, trading_volume = trading_volume + ?,
                  last_sync_at = ?, updated_at = ? WHERE id = ?`),
      fxRun: p('INSERT INTO forex_sync_runs (user_forex_exchange_id, synced_at, volume, lots, rebate_cents, period, source) VALUES (?,?,?,?,?,?,?)'),
      user: p('SELECT * FROM users WHERE id = ?'),
    };
  }

  /** The exchange row for an import, batch build or batch approval: 409 venue_hidden when it is not offered
   *  (server/lib/supported.mjs). Rows already imported and credited for a hidden venue stay untouched. */
  exchange(id) {
    const e = this.q.ex.get(id);
    if (!e) throw new HttpError(422, 'validation_failed', { errors: { exchange_id: ['invalid'] } });
    if (this.app.venues && !this.app.venues.has(e)) throw new HttpError(409, 'venue_hidden', { errors: { exchange_id: ['venue_hidden'] } });
    return e;
  }

  static period(from, to) {
    const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
    const errors = {};
    if (!ok(from)) errors.import_time_from = ['invalid'];
    if (!ok(to)) errors.import_time_to = ['invalid'];
    if (!errors.import_time_from && !errors.import_time_to && from > to) errors.import_time_from = ['before_to'];
    if (Object.keys(errors).length) throw new HttpError(422, 'validation_failed', { errors });
    return { from, to };
  }

  /** Classify every record. Pure read. */
  evaluate(exchange, records, { from, to }) {
    const forex = exchange.broker_type === 'forex';
    const rows = [];
    const totals = { rows: records.length, valid: 0, will_update: 0, issues: 0, volume: 0, cashback: 0, cashback_cents: 0, fee_profit_cents: 0 };
    for (const r of records) {
      const link = r.error ? null : forex ? this.q.linkForex.get(exchange.id, r.uid, r.uid) : this.q.linkCrypto.get(exchange.id, r.uid);
      const dup = r.error ? null : this.q.overlap.get(exchange.id, r.uid, to, from);
      let status = 'valid';
      let calc = { cashback_cents: 0, exchange_rebate_cents: 0, fee_cents: 0, capped: false };
      if (r.error) status = 'invalid';
      else if (r.fee_profit_cents <= 0) status = 'zero';
      else if (exchange.slug === 'exness' && this.app.exness?.brokerPays(r.uid)) status = 'paid_by_broker';   // Exness's own auto-rebate
      else if (!link) status = 'no_user';
      else if (dup) status = 'duplicate_period';
      if (!r.error && r.fee_profit_cents > 0) calc = computeRebate(exchange, forex ? null : link, { feeProfitCents: r.fee_profit_cents, accFeeCents: r.acc_fee_cents, lots: r.lots });
      if (status === 'valid' && calc.cashback_cents <= 0) status = 'zero';
      const wallet = link ? this.app.ledger.wallet(link.user_id) : null;
      if (status === 'valid') { totals.valid++; totals.will_update++; totals.cashback_cents += calc.cashback_cents; } else if (status !== 'zero') totals.issues++;
      totals.volume += r.trading_volume || 0;
      totals.fee_profit_cents += Math.max(0, r.fee_profit_cents || 0);
      rows.push({
        row: r.row, rows: r.rows, uid: r.uid, fee_profit: r.fee_profit_cents == null ? null : num(r.fee_profit_cents), trading_volume: r.trading_volume,
        lots: r.lots, acc_fee: num(r.acc_fee_cents), status,
        user: link ? { id: link.user_id, email: link.email, name: link.name } : null,
        link_id: link ? link.id : null,
        fee_change: num(calc.fee_cents), cashback: num(calc.cashback_cents), cashback_cents: calc.cashback_cents,
        exchange_rebate: num(calc.exchange_rebate_cents), capped: calc.capped,
        wallet_amount: wallet ? fmt(wallet.balance_cents) : null,
        duplicate: dup ? { current_total: num(dup.cashback_cents), new_total: num(calc.cashback_cents), found_in: `${dup.period_from} ~ ${dup.period_to}`, source: dup.source } : null,
        _rec: r, _link: link, _calc: calc,
      });
    }
    totals.cashback = num(totals.cashback_cents);
    totals.volume = Math.round(totals.volume * 100) / 100;
    return { rows, totals };
  }

  static bound({ exchangeId, from, to, sha, valid, cashbackCents }) {
    return { exchange_id: exchangeId, period_from: from, period_to: to, file_sha256: sha, rows: valid, amount: cashbackCents };
  }

  preview({ exchangeId, sheet, from, to, fileData }) {
    const exchange = this.exchange(exchangeId);
    Affiliate.period(from, to);
    const records = sheetRecords(sheet);
    const { rows, totals } = this.evaluate(exchange, records, { from, to });
    const sha = createHash('sha256').update(fileData).digest('hex');
    return {
      exchange: { id: exchange.id, name: exchange.name, broker_type: exchange.broker_type, rules: parseRules(exchange) },
      period: { from, to },
      rows: rows.map(clean),
      totals,
      bound: Affiliate.bound({ exchangeId: exchange.id, from, to, sha, valid: totals.valid, cashbackCents: totals.cashback_cents }),
    };
  }

  /** Import + credit. Caller already verified the root code against the same bound. */
  import({ exchangeId, sheet, from, to, fileData, filename, actor }) {
    const exchange = this.exchange(exchangeId);
    Affiliate.period(from, to);
    const records = sheetRecords(sheet);
    const sha = createHash('sha256').update(fileData).digest('hex');
    const result = { imported: 0, duplicate_period: 0, skipped: 0, failed: 0, wallet_credited: 0, wallet_credited_cents: 0, users_credited: 0, rows: [], failed_rows: [] };
    const credited = new Map();
    const importId = tx(this.db, () => {
      const t = this.app.now();
      const id = Number(this.q.insImport.run(exchange.id, filename || null, sha, from, to, records.length, actor?.id ?? null, t).lastInsertRowid);
      const { rows } = this.evaluate(exchange, records, { from, to });
      for (const r of rows) {
        if (r.status === 'duplicate_period') { result.duplicate_period++; result.rows.push(clean(r)); continue; }
        if (r.status !== 'valid') { result.skipped++; result.rows.push(clean(r)); continue; }
        try {
          tx(this.db, () => this.creditRow(exchange, r, { from, to, importId: id, source: 'file', actor }));
          result.imported++;
          result.wallet_credited_cents += r.cashback_cents;
          credited.set(r.user.id, (credited.get(r.user.id) || 0) + r.cashback_cents);
          result.rows.push({ ...clean(r), status: 'imported' });
        } catch (e) {
          result.failed++;
          const dupe = /UNIQUE constraint failed: affiliate_data/.test(e.message);
          if (dupe) { result.failed--; result.duplicate_period++; }
          result.failed_rows.push({ row: r.row, uid: r.uid, user: r.user, wallet_added: false, reason: dupe ? 'duplicate_period' : (e.message || 'error'),
            existing_range: r.duplicate?.found_in || null, found_on_exchange: Boolean(r.user) });
        }
      }
      result.users_credited = credited.size;
      result.wallet_credited = num(result.wallet_credited_cents);
      this.q.updImport.run(result.imported, result.duplicate_period, result.skipped, result.failed, result.wallet_credited_cents, result.users_credited, id);
      return id;
    });
    result.import_id = importId;
    result.bound = Affiliate.bound({ exchangeId: exchange.id, from, to, sha, valid: result.imported + result.failed, cashbackCents: result.wallet_credited_cents });
    for (const [userId, cents] of credited) this.notifyCredit(userId, cents, exchange, `${from} ~ ${to}`);
    return result;
  }

  /** Insert one affiliate_data row and credit the wallet (inside the caller's savepoint). */
  creditRow(exchange, r, { from, to, importId = null, source = 'file', actor = null, dataId = null }) {
    const t = this.app.now();
    const forex = exchange.broker_type === 'forex';
    let id = dataId;
    if (!id) {
      id = Number(this.q.insData.run(exchange.id, r.user.id, forex ? null : r.link_id, r.uid, r._rec.trading_volume || 0, r._rec.lots || 0,
        r._rec.fee_profit_cents, r._rec.acc_fee_cents || 0, r.cashback_cents, r._calc.exchange_rebate_cents || 0, from, to, importId, source, 0,
        null, t).lastInsertRowid);
    }
    const user = this.q.user.get(r.user.id);
    const { transaction } = this.app.money.credit(user, {
      type: 'cashback', amountCents: r.cashback_cents, idemKey: `aff:${exchange.id}:${r.uid}:${from}:${to}`,
      source: source === 'api' ? 'api_batch' : 'file_import', note: `${from} ~ ${to}`, period: `${from}~${to}`,
      detail: { period: `${from} ~ ${to}`, fee: num(r._calc.fee_cents), commission: num(r._rec.fee_profit_cents), source, uid: r.uid, import_id: importId },
      exchangeId: exchange.id, userExchangeId: forex ? null : r.link_id, actorId: actor?.id ?? null,
      exchangeRebateCents: r._calc.exchange_rebate_cents || 0, volume: r._rec.trading_volume || 0,
    });
    this.q.markCredited.run(transaction.id, id);
    if (forex && r.link_id) {
      this.q.fxStats.run(r.cashback_cents, r._rec.lots || 0, r._rec.trading_volume || 0, t, t, r.link_id);
      this.q.fxRun.run(r.link_id, t, r._rec.trading_volume || 0, r._rec.lots || 0, r.cashback_cents, `${from}~${to}`, source);
    }
    return transaction;
  }

  notifyCredit(userId, cents, exchange, period) {
    const user = this.q.user.get(userId);
    if (!user) return;
    const balance = this.app.ledger.wallet(userId).balance_cents;
    this.app.notifier.user(user, 'cashback', tplLang(user.locale) === 'en'
      ? `${fmt(cents)} USDT rebate from ${exchange.name} (${period}) was credited to your wallet.`
      : `Đã cộng ${fmt(cents)} USDT hoàn phí ${exchange.name} (${period}) vào ví.`, {
      link: '/app/rebates/transactions', exchangeId: exchange.id,
      mail: { template: 'rebate-credited', data: { amount: num(cents), currency: 'USDT', broker: exchange.name, period, balance: num(balance), url: this.app.config.appOrigin + '/app/wallet' } },
    });
  }

  // ---------------------------------------------------------------------------------------------- API sync + batches
  /** Store rows fetched from a partner API (source=api, not yet credited). Returns {inserted, duplicates}. */
  storeApiRows(exchange, rows, { from, to }) {
    let inserted = 0, duplicates = 0;
    const t = this.app.now();
    tx(this.db, () => {
      for (const x of rows) {
        const uid = String(x.uid || '').trim();
        const fee = toCents(x.commission);
        if (!uid || fee === null || fee <= 0) continue;
        if (this.q.overlap.get(exchange.id, uid, to, from)) { duplicates++; continue; }
        const link = exchange.broker_type === 'forex' ? this.q.linkForex.get(exchange.id, uid, uid) : this.q.linkCrypto.get(exchange.id, uid);
        const calc = computeRebate(exchange, exchange.broker_type === 'forex' ? null : link, { feeProfitCents: fee, accFeeCents: toCents(x.fee) || 0, lots: x.lots || 0 });
        this.q.insData.run(exchange.id, link?.user_id ?? null, exchange.broker_type === 'forex' ? null : link?.id ?? null, uid, Number(x.volume) || 0, Number(x.lots) || 0, fee,
          toCents(x.fee) || 0, calc.cashback_cents, calc.exchange_rebate_cents, from, to, null, 'api', 0, JSON.stringify(x.raw ?? null).slice(0, 4000), t);
        inserted++;
      }
    });
    return { inserted, duplicates };
  }

  /** Build (or rebuild) the batch for an exchange and period from uncredited API rows. */
  buildBatch(exchangeId, { from, to }) {
    const exchange = this.exchange(exchangeId);
    const rule = parseRules(exchange);
    return tx(this.db, () => {
      const t = this.app.now();
      let batch = this.db.prepare('SELECT * FROM crypto_payouts WHERE exchange_id = ? AND period_from = ? AND period_to = ?').get(exchange.id, from, to);
      if (batch && batch.status !== 'pending') throw new HttpError(409, 'batch_locked', { data: { status: batch.status } });
      if (!batch) {
        const id = Number(this.db.prepare(`INSERT INTO crypto_payouts (exchange_id, period_from, period_to, built_at, split) VALUES (?,?,?,?,?)`)
          .run(exchange.id, from, to, t, JSON.stringify({ exchange_pct: rule.exchange_pct, backcom_pct: rule.backcom_pct, commission_to_fee_divisor: rule.commission_pct })).lastInsertRowid);
        batch = this.db.prepare('SELECT * FROM crypto_payouts WHERE id = ?').get(id);
      }
      this.db.prepare(`UPDATE affiliate_data SET batch_id = NULL WHERE batch_id = ? AND credited = 0`).run(batch.id);
      this.db.prepare('DELETE FROM crypto_payout_rows WHERE batch_id = ?').run(batch.id);
      const data = this.db.prepare(`SELECT * FROM affiliate_data WHERE exchange_id = ? AND source = 'api' AND credited = 0 AND period_from >= ? AND period_to <= ?
        AND (batch_id IS NULL OR batch_id = ?)`).all(exchange.id, from, to, batch.id);
      const ins = this.db.prepare(`INSERT INTO crypto_payout_rows (batch_id, affiliate_data_id, user_id, user_exchange_id, uid, volume, commission_cents, fee_cents,
        exchange_rebate_cents, backcom_credit_cents, status) VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
      const users = new Set();
      let volume = 0, commission = 0, backcom = 0;
      for (const d of data) {
        const link = d.user_exchange_id ? this.db.prepare(`SELECT * FROM user_exchanges WHERE id = ? AND status = 'approved'`).get(d.user_exchange_id)
          : this.q.linkCrypto.get(exchange.id, d.uid);
        const calc = computeRebate(exchange, link, { feeProfitCents: d.fee_profit_cents, accFeeCents: d.acc_fee_cents, lots: d.lots });
        let status = 'pending';
        if (rule.mode === 'auto') status = 'recorded';
        else if (!link) status = 'skipped';
        else if (calc.cashback_cents <= 0) status = 'skipped';
        ins.run(batch.id, d.id, link?.user_id ?? null, link?.id ?? null, d.uid, d.trading_volume, d.fee_profit_cents, calc.fee_cents, calc.exchange_rebate_cents,
          status === 'pending' ? calc.cashback_cents : 0, status);
        this.db.prepare('UPDATE affiliate_data SET batch_id = ?, user_id = COALESCE(user_id, ?), user_exchange_id = COALESCE(user_exchange_id, ?), cashback_cents = ? WHERE id = ?')
          .run(batch.id, link?.user_id ?? null, link?.id ?? null, calc.cashback_cents, d.id);
        volume += d.trading_volume; commission += d.fee_profit_cents;
        if (status === 'pending') { backcom += calc.cashback_cents; users.add(link.user_id); }
      }
      this.db.prepare('UPDATE crypto_payouts SET users = ?, volume = ?, commission_cents = ?, backcom_cents = ?, built_at = ? WHERE id = ?')
        .run(users.size, volume, commission, backcom, t, batch.id);
      return this.db.prepare('SELECT * FROM crypto_payouts WHERE id = ?').get(batch.id);
    });
  }

  approveBatch(batchId, actor) {
    const exchange0 = this.db.prepare('SELECT exchange_id FROM crypto_payouts WHERE id = ?').get(batchId);
    if (!exchange0) throw new HttpError(404, 'not_found');
    const exchange = this.exchange(exchange0.exchange_id);
    const credited = new Map();
    const out = tx(this.db, () => {
      const b = this.db.prepare('SELECT * FROM crypto_payouts WHERE id = ?').get(batchId);
      if (b.status !== 'pending') throw new HttpError(409, 'invalid_transition', { data: { from: b.status, to: 'approved' } });
      const rows = this.db.prepare(`SELECT r.*, d.trading_volume AS d_volume, d.lots AS d_lots, d.acc_fee_cents AS d_acc FROM crypto_payout_rows r
        JOIN affiliate_data d ON d.id = r.affiliate_data_id WHERE r.batch_id = ? AND r.status = 'pending'`).all(b.id);
      let total = 0;
      for (const r of rows) {
        try {
          tx(this.db, () => {
            const user = this.q.user.get(r.user_id);
            const res = this.app.money.credit(user, {
              type: 'cashback', amountCents: r.backcom_credit_cents, idemKey: `aff:${exchange.id}:${r.uid}:${b.period_from}:${b.period_to}`,
              source: 'api_batch', note: `${b.period_from} ~ ${b.period_to}`, period: `${b.period_from}~${b.period_to}`,
              detail: { period: `${b.period_from} ~ ${b.period_to}`, fee: num(r.fee_cents), commission: num(r.commission_cents), batch_id: b.id, uid: r.uid },
              exchangeId: exchange.id, userExchangeId: r.user_exchange_id, actorId: actor?.id, exchangeRebateCents: r.exchange_rebate_cents, volume: r.d_volume,
            });
            const status = res.duplicate ? 'duplicate_period' : 'credited';
            this.db.prepare('UPDATE crypto_payout_rows SET status = ?, transaction_id = ? WHERE id = ?').run(status, res.transaction.id, r.id);
            this.db.prepare('UPDATE affiliate_data SET credited = 1, transaction_id = ? WHERE id = ?').run(res.transaction.id, r.affiliate_data_id);
            if (!res.duplicate) { total += r.backcom_credit_cents; credited.set(r.user_id, (credited.get(r.user_id) || 0) + r.backcom_credit_cents); }
          });
        } catch (e) {
          this.db.prepare(`UPDATE crypto_payout_rows SET status = 'error' WHERE id = ?`).run(r.id);
        }
      }
      this.db.prepare(`UPDATE crypto_payouts SET status = 'approved', processed_at = ?, processed_by = ? WHERE id = ?`).run(this.app.now(), actor?.id ?? null, b.id);
      return { credited_cents: total, users: credited.size };
    });
    const b = this.db.prepare('SELECT * FROM crypto_payouts WHERE id = ?').get(batchId);
    for (const [userId, cents] of credited) this.notifyCredit(userId, cents, exchange, `${b.period_from} ~ ${b.period_to}`);
    return out;
  }

  rejectBatch(batchId, actor) {
    const b = this.db.prepare('SELECT * FROM crypto_payouts WHERE id = ?').get(batchId);
    if (!b) throw new HttpError(404, 'not_found');
    if (b.status !== 'pending') throw new HttpError(409, 'invalid_transition', { data: { from: b.status, to: 'rejected' } });
    this.db.prepare(`UPDATE crypto_payouts SET status = 'rejected', processed_at = ?, processed_by = ? WHERE id = ?`).run(this.app.now(), actor?.id ?? null, b.id);
  }
}

function clean(r) {
  const { _rec, _link, _calc, ...rest } = r;
  return rest;
}
