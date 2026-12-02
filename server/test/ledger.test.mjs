// Unit tests: money parsing, double-entry ledger, audit chain, rebate rules, TOTP, bound codes, spreadsheet readers,
// partner-API signatures.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, createHash } from 'node:crypto';
import { openDb, tx, loadMigrations } from '../lib/db.mjs';
import { toCents, fmt, pct, ratio } from '../lib/money.mjs';
import { Ledger, LedgerError } from '../lib/ledger.mjs';
import { Audit } from '../lib/audit.mjs';
import { computeRebate, parseRules, rulesFromBrokerJson } from '../lib/rebates.mjs';
import { hotp, totp, verifyTotp, base32Encode, base32Decode } from '../lib/totp.mjs';
import { Codes } from '../lib/codes.mjs';
import { parseCsv, parseXlsx, buildXlsx, readSheet } from '../lib/tabular.mjs';
import { sheetRecords, mapHeader } from '../services/affiliate.mjs';
import { riskScore } from '../routes/admin-finance.mjs';
import * as okx from '../integrations/okx.mjs';
import * as bybit from '../integrations/bybit.mjs';
import * as gate from '../integrations/gate.mjs';
import * as mexc from '../integrations/mexc.mjs';
import { createIntegrations } from '../integrations/index.mjs';
import { lastWeekVn } from '../jobs.mjs';

function freshDb() {
  const db = openDb(':memory:');
  db.prepare(`INSERT INTO users (uid, email, name, created_at, updated_at) VALUES ('u1','a@x.io','A',1,1),('u2','b@x.io','B',1,1)`).run();
  return db;
}

describe('money', () => {
  test('toCents parses numbers and report strings exactly', () => {
    assert.equal(toCents('12.34'), 1234);
    assert.equal(toCents(0.1 + 0.2), 30);
    assert.equal(toCents('1,234.56'), 123456);
    assert.equal(toCents('1.234,56'), 123456);
    assert.equal(toCents('7,96'), 796);
    assert.equal(toCents('$7.965'), 797);
    assert.equal(toCents('12.344'), 1234);
    assert.equal(toCents('-3.5'), -350);
    assert.equal(toCents('(2.00)'), -200);
    assert.equal(toCents('1 000'), 100000);
    assert.equal(toCents('12 USDT'), 1200);
    assert.equal(toCents('abc'), null);
    assert.equal(toCents(''), null);
    assert.equal(toCents(NaN), null);
  });
  test('fmt / pct / ratio stay in integers', () => {
    assert.equal(fmt(51240), '512.40');
    assert.equal(fmt(-5), '-0.05');
    assert.equal(pct(1001, 30), 300); // 300.3 -> 300
    assert.equal(pct(1005, 50), 503); // 502.5 -> 503 (half away from zero)
    assert.equal(ratio(3000, 100, 30), 10000);
  });
});

describe('migrations', () => {
  test('numbered files apply in order and set user_version', () => {
    const db = openDb(':memory:');
    const ms = loadMigrations();
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, ms.length);
    assert.ok(ms.length >= 2);
  });
  test('tx() nests with savepoints: inner failure rolls back only the inner part', () => {
    const db = freshDb();
    tx(db, () => {
      db.prepare(`UPDATE users SET name = 'outer' WHERE id = 1`).run();
      assert.throws(() => tx(db, () => { db.prepare(`UPDATE users SET name = 'inner' WHERE id = 2`).run(); throw new Error('boom'); }));
    });
    assert.equal(db.prepare('SELECT name FROM users WHERE id = 1').get().name, 'outer');
    assert.equal(db.prepare('SELECT name FROM users WHERE id = 2').get().name, 'B');
  });
});

describe('ledger', () => {
  test('balanced entries, cached balances and the global zero-sum invariant', () => {
    const db = freshDb();
    const l = new Ledger({ db });
    const w = l.wallet(1);
    l.transfer({ from: 'sys:cashback', to: w.account_code, amount: 1500, idemKey: 'k1', kind: 'cashback' });
    l.transfer({ from: w.account_code, to: w.hold_code, amount: 500, idemKey: 'k2', kind: 'withdraw_hold' });
    const w2 = l.wallet(1);
    assert.equal(w2.balance_cents, 1000);
    assert.equal(w2.hold_cents, 500);
    assert.equal(l.balance('sys:cashback'), -1500);
    const c = l.check();
    assert.equal(c.ok, true);
    assert.equal(c.total, 0);
  });
  test('idempotency: the same key posts once; strict mode answers 409', () => {
    const db = freshDb();
    const l = new Ledger({ db });
    const w = l.wallet(1);
    const a = l.transfer({ from: 'sys:adjust', to: w.account_code, amount: 100, idemKey: 'same', kind: 'x' });
    const b = l.transfer({ from: 'sys:adjust', to: w.account_code, amount: 100, idemKey: 'same', kind: 'x' });
    assert.equal(a.duplicate, false);
    assert.equal(b.duplicate, true);
    assert.equal(l.wallet(1).balance_cents, 100);
    assert.throws(() => l.transfer({ from: 'sys:adjust', to: w.account_code, amount: 100, idemKey: 'same', kind: 'x', strict: true }), (e) => e.status === 409);
  });
  test('rejects unbalanced or fractional lines and negative guarded balances', () => {
    const db = freshDb();
    const l = new Ledger({ db });
    const w = l.wallet(1);
    assert.throws(() => l.post({ idemKey: 'u', kind: 'x', lines: [{ account: 'sys:adjust', amount: -100 }, { account: w.account_code, amount: 99 }] }), LedgerError);
    assert.throws(() => l.post({ idemKey: 'f', kind: 'x', lines: [{ account: 'sys:adjust', amount: -1.5 }, { account: w.account_code, amount: 1.5 }] }), LedgerError);
    assert.throws(() => l.transfer({ from: w.account_code, to: 'sys:payout', amount: 1, idemKey: 'neg', kind: 'x', nonNegative: [w.account_code] }), (e) => e.code === 'insufficient_funds');
    assert.equal(l.wallet(1).balance_cents, 0, 'failed posting rolled back');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ledger_entries').get().n, 0);
  });
  test('ledger and points tables are append-only', () => {
    const db = freshDb();
    const l = new Ledger({ db });
    l.transfer({ from: 'sys:adjust', to: l.wallet(1).account_code, amount: 5, idemKey: 'a', kind: 'x' });
    assert.throws(() => db.prepare('UPDATE ledger_lines SET amount_cents = 999').run(), /append-only/);
    assert.throws(() => db.prepare('DELETE FROM ledger_entries').run(), /append-only/);
    db.prepare(`INSERT INTO points_ledger (user_id, delta, reason, idem_key, created_at) VALUES (1, 10, 'x', 'p1', 1)`).run();
    assert.throws(() => db.prepare('DELETE FROM points_ledger').run(), /append-only/);
  });
});

describe('audit log', () => {
  test('hash chain verifies and rows cannot be changed', () => {
    const db = freshDb();
    const a = new Audit({ db, now: () => 1000 });
    a.log({ id: 1, email: 'a@x.io' }, 'wallet.credit', { targetType: 'wallet', targetId: 1, payload: { amount: '1.00' } });
    a.log(null, 'job.run', { targetType: 'job', targetId: 'cleanup' });
    assert.deepEqual(a.verify(), { ok: true, rows: 2, brokenAt: null });
    assert.throws(() => db.prepare(`UPDATE audit_log SET action = 'x'`).run(), /append-only/);
    assert.throws(() => db.prepare('DELETE FROM audit_log').run(), /append-only/);
  });
});

describe('rebate rules', () => {
  const okxEx = { broker_type: 'crypto', rebate_rules: JSON.stringify({ kind: 'crypto', total_pct: 50, exchange_pct: 20, backcom_pct: 30, commission_pct: 30 }) };
  test('crypto: fee = commission x 100 / d; credit = fee x backcom%; capped at commission', () => {
    const r = computeRebate(okxEx, null, { feeProfitCents: 3000 });
    assert.equal(r.fee_cents, 10000);
    assert.equal(r.cashback_cents, 3000);
    assert.equal(r.exchange_rebate_cents, 2000);
    const withFee = computeRebate(okxEx, null, { feeProfitCents: 3000, accFeeCents: 8000 });
    assert.equal(withFee.cashback_cents, 2400);
    const over = computeRebate(okxEx, { spot_rate: 45 }, { feeProfitCents: 3000 });
    assert.equal(over.cashback_cents, 3000, 'override above commission is capped');
    assert.equal(over.capped, true);
    const lower = computeRebate(okxEx, { spot_rate: 15 }, { feeProfitCents: 3000 });
    assert.equal(lower.cashback_cents, 1500);
  });
  test('forex: share of IB commission, fixed $/lot', () => {
    const xm = { broker_type: 'forex', rebate_rules: JSON.stringify({ kind: 'forex', ib_share_pct: 90 }) };
    assert.equal(computeRebate(xm, null, { feeProfitCents: 10000 }).cashback_cents, 9000);
    const ic = { broker_type: 'forex', rebate_rules: JSON.stringify({ kind: 'forex', per_lot_usd: 4 }) };
    assert.equal(computeRebate(ic, null, { feeProfitCents: 10000, lots: 12.5 }).cashback_cents, 5000);
    assert.equal(computeRebate(ic, null, { feeProfitCents: 3000, lots: 12.5 }).cashback_cents, 3000, 'capped at commission');
  });
  test('auto-mode exchanges (exchange pays itself) credit nothing', () => {
    const bingx = { broker_type: 'crypto', rebate_rules: JSON.stringify({ kind: 'crypto', total_pct: 50, exchange_pct: 50, backcom_pct: 0 }) };
    assert.equal(parseRules(bingx).mode, 'auto');
    assert.equal(computeRebate(bingx, null, { feeProfitCents: 5000 }).cashback_cents, 0);
  });
  test('seed rules come from the site data (brokers.json hub)', () => {
    assert.deepEqual(rulesFromBrokerJson({ kind: 'crypto', hub: { en: { total: 50, ex: { pct: 20 }, bc: { pct: 30 } } } }).backcom_pct, 30);
    assert.equal(rulesFromBrokerJson({ kind: 'forex', hub: { en: { ib: '90%' } } }).ib_share_pct, 90);
    assert.equal(rulesFromBrokerJson({ kind: 'forex', hub: { en: { ib: '$4/lot' } } }).per_lot_usd, 4);
  });
});

describe('TOTP (RFC 6238 / 4226 vectors)', () => {
  const secret = base32Encode(Buffer.from('12345678901234567890'));
  test('HOTP RFC 4226 appendix D', () => {
    assert.deepEqual([0, 1, 2, 3, 9].map((c) => hotp(secret, c)), ['755224', '287082', '359152', '969429', '520489']);
  });
  test('TOTP 59 s -> 287082 (RFC 6238, SHA-1, 6 digits) and ±1 step window', () => {
    assert.equal(totp(secret, 59_000), '287082');
    assert.ok(verifyTotp(secret, '287082', 59_000 + 30_000) >= 0);
    assert.equal(verifyTotp(secret, '287082', 59_000 + 90_000), -1);
    assert.equal(base32Decode(secret).toString(), '12345678901234567890');
  });
});

describe('bound one-time codes', () => {
  test('a code only works for the exact operation, once, within 5 attempts', () => {
    const db = freshDb();
    let now = 1_000_000;
    const c = new Codes({ db, key: Buffer.alloc(32, 7), now: () => now });
    const code = c.issue(1, 'wallet_adjust', { bound: { wallet: 1, direction: 'credit', amount: 1000 } });
    assert.throws(() => c.consume(1, 'wallet_adjust', code, { bound: { wallet: 1, direction: 'credit', amount: 100000 } }), (e) => e.status === 422);
    assert.equal(c.consume(1, 'wallet_adjust', code, { bound: { wallet: 1, direction: 'credit', amount: 1000 } }), true);
    assert.throws(() => c.consume(1, 'wallet_adjust', code, { bound: { wallet: 1, direction: 'credit', amount: 1000 } }), (e) => e.status === 422, 'single use');
    const c2 = c.issue(1, 'x', { ttlMs: 1000 });
    now += 2000;
    assert.throws(() => c.consume(1, 'x', c2), (e) => e.message === 'code_expired');
    const c3 = c.issue(1, 'y');
    for (let i = 0; i < 5; i++) assert.throws(() => c.consume(1, 'y', c3 === '000000' ? '111111' : '000000'));
    assert.throws(() => c.consume(1, 'y', c3), (e) => e.extra.errors.email_code[0] === 'too_many_attempts');
  });
});

describe('spreadsheet readers', () => {
  test('CSV: quotes, semicolons, BOM', () => {
    const rows = parseCsv('﻿UID;Commission;Volume\n"123";"1.234,50";"10 000"\n456;2,5;\n');
    assert.deepEqual(rows, [['UID', 'Commission', 'Volume'], ['123', '1.234,50', '10 000'], ['456', '2,5', '']]);
  });
  test('XLSX round trip through the built-in writer and reader', () => {
    const buf = buildXlsx([['Client UID', 'Commission (USDT)', 'Trading volume'], ['1001', 30, 250000], ['1002', '12.5', 1000]]);
    const rows = parseXlsx(buf);
    assert.deepEqual(rows[0], ['Client UID', 'Commission (USDT)', 'Trading volume']);
    assert.deepEqual(rows[1], ['1001', '30', '250000']);
    assert.deepEqual(readSheet({ filename: 'r.xlsx', data: buf })[2], ['1002', '12.5', '1000']);
    assert.throws(() => readSheet({ filename: 'old.xls', data: Buffer.from('BIFF8 legacy') }), (e) => e.status === 415);
  });
  test('header detection and per-UID aggregation', () => {
    assert.deepEqual(mapHeader(['Account', 'Lots', 'Reward', 'Fee']), { uid: 0, lots: 1, fee_profit: 2, acc_fee: 3 });
    const recs = sheetRecords([['Report for week'], ['UID', 'Commission', 'Volume'], ['1001', '10', '100'], ['1001', '5', '50'], ['1.002E+3', 'x', '1'], ['Total', '15', '150']]);
    assert.equal(recs.length, 2);
    assert.deepEqual([recs[0].uid, recs[0].fee_profit_cents, recs[0].trading_volume, recs[0].rows], ['1001', 1500, 150, [3, 4]]);
    assert.equal(recs[1].uid, '1002');
    assert.equal(recs[1].error, 'invalid_amount');
    assert.throws(() => sheetRecords([['a', 'b'], ['1', '2']]), (e) => e.message === 'unrecognised_columns');
  });
});

describe('payout risk score', () => {
  test('High +30, Medium +12, Low +4, capped at 100', () => {
    assert.deepEqual(riskScore([{ severity: 'high' }, { severity: 'medium' }, { severity: 'low' }]), { score: 46, level: 'medium' });
    assert.deepEqual(riskScore(Array(5).fill({ severity: 'high' })), { score: 100, level: 'high' });
    assert.deepEqual(riskScore([{ severity: 'low' }]), { score: 4, level: 'low' });
  });
});

describe('partner-API adapters (signatures per the providers\' public docs, mocked transport)', () => {
  const capture = (response) => {
    const calls = [];
    const fetchImpl = async (url, opts) => { calls.push({ url, opts }); return new Response(JSON.stringify(response), { status: 200 }); };
    return { calls, fetchImpl };
  };
  const now = () => Date.UTC(2026, 11, 1, 3, 0, 0);
  test('OKX: base64 HMAC-SHA256 of ts+GET+path', async () => {
    const m = capture({ code: '0', data: [{ joinTime: '1700000000000', kycTime: '1', volMonth: '1000', accFee: '2', affiliateCode: 'X' }] });
    const a = okx.create({ env: { OKX_AFFILIATE_API_KEY: 'k', OKX_AFFILIATE_API_SECRET: 's', OKX_AFFILIATE_API_PASSPHRASE: 'p' }, fetchImpl: m.fetchImpl, now });
    const r = await a.checkUid('123');
    assert.equal(r.linked, true);
    const h = m.calls[0].opts.headers;
    const ts = new Date(now()).toISOString();
    assert.equal(h['OK-ACCESS-TIMESTAMP'], ts);
    assert.equal(h['OK-ACCESS-SIGN'], createHmac('sha256', 's').update(ts + 'GET/api/v5/affiliate/invitee/detail?uid=123').digest('base64'));
  });
  test('Bybit: hex HMAC-SHA256 of ts+key+recvWindow+query', async () => {
    const m = capture({ retCode: 0, result: { uid: '9', tradeVol30Day: '50' } });
    const a = bybit.create({ env: { BYBIT_AFFILIATE_API_KEY: 'k', BYBIT_AFFILIATE_API_SECRET: 's' }, fetchImpl: m.fetchImpl, now });
    assert.equal((await a.checkUid('9')).linked, true);
    const h = m.calls[0].opts.headers;
    assert.equal(h['X-BAPI-SIGN'], createHmac('sha256', 's').update(String(now()) + 'k' + '10000' + 'uid=9').digest('hex'));
  });
  test('Gate: hex HMAC-SHA512 of method/path/query/sha512(body)/ts; USDT-only commissions', async () => {
    const m = capture([{ user_id: 7, commission_amount: '1.5', commission_asset: 'USDT' }, { user_id: 7, commission_amount: '2', commission_asset: 'USDT' }, { user_id: 8, commission_amount: '1', commission_asset: 'GT' }]);
    const a = gate.create({ env: { GATE_PARTNER_API_KEY: 'k', GATE_PARTNER_API_SECRET: 's' }, fetchImpl: m.fetchImpl, now });
    const r = await a.fetchCommissions({ from: '2026-11-23', to: '2026-11-29' });
    assert.deepEqual(r.rows.map((x) => [x.uid, x.commission]), [['7', 3.5]]);
    assert.equal(r.skipped.length, 1);
    const u = new URL(m.calls[0].url);
    const ts = String(Math.floor(now() / 1000));
    const expect = createHmac('sha512', 's').update(`GET\n/api/v4/rebate/partner/commission_history\n${u.search.slice(1)}\n${createHash('sha512').update('').digest('hex')}\n${ts}`).digest('hex');
    assert.equal(m.calls[0].opts.headers.SIGN, expect);
  });
  test('MEXC: hex HMAC-SHA256 of the query string', async () => {
    const m = capture({ data: { resultList: [{ uid: '55', total: '4.25' }], totalPage: 1 } });
    const a = mexc.create({ env: { MEXC_AFFILIATE_API_KEY: 'k', MEXC_AFFILIATE_API_SECRET: 's' }, fetchImpl: m.fetchImpl, now });
    const r = await a.fetchCommissions({ from: '2026-11-23', to: '2026-11-29' });
    assert.deepEqual(r.rows.map((x) => [x.uid, x.commission]), [['55', 4.25]]);
    const u = new URL(m.calls[0].url);
    const sig = u.searchParams.get('signature');
    const q = u.search.slice(1).replace(/&signature=.*$/, '');
    assert.equal(sig, createHmac('sha256', 's').update(q).digest('hex'));
  });
  test('registry: unconfigured adapters are never used; status lists keys without values', () => {
    const reg = createIntegrations({ env: { OKX_AFFILIATE_API_KEY: 'k' } });
    assert.equal(reg.forExchange('okx'), null);
    const st = reg.status({ google: { configured: false }, turnstile: {}, telegram: {}, fbLeadsToken: '' }, { configured: false });
    const o = st.exchanges.find((x) => x.id === 'okx');
    assert.equal(o.configured, false);
    assert.deepEqual(o.keys.find((k) => k.key === 'OKX_AFFILIATE_API_KEY'), { key: 'OKX_AFFILIATE_API_KEY', set: true });
    assert.ok(!JSON.stringify(st).includes('"k"'));
    assert.ok(st.exchanges.find((x) => x.id === 'exness').mode === 'csv_import');
  });
  test('last week (Mon-Sun) in Vietnam time', () => {
    assert.deepEqual(lastWeekVn(Date.UTC(2026, 11, 7, 2, 0)), { from: '2026-11-30', to: '2026-12-06' }); // Mon 09:00 VN
    assert.deepEqual(lastWeekVn(Date.UTC(2026, 11, 6, 16, 59)), { from: '2026-11-23', to: '2026-11-29' }); // Sun 23:59 VN
  });
});
