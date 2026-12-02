// The site's rebate rules (the source site's broker/exchange pages, src/data/brokers.json) turned into one calculation.
//
// Crypto exchanges (rebate on trading fees, "Total X% = exchange pays E% + BackComTrader pays B%"):
//   fee        = the account's trading fees for the period. Taken from the report (acc_fee) when present, otherwise
//                derived from our commission: fee = commission x 100 / commission_pct (the admin's "Phí = hoa hồng x 100 / d").
//   cashback   = fee x backcom_pct / 100   (what we credit to the wallet; the exchange pays its E% itself)
//   exchange   = fee x exchange_pct / 100  (informational: paid directly by the exchange)
//   A per-link override (user_exchanges.spot_rate, the admin "% hoàn Binance") replaces backcom_pct.
//   The credit is capped at the commission we actually received unless rules.allow_over_commission is true.
// Forex brokers (IB commission per lot, "= 100% of the IB commission <broker> pays BackComTrader"):
//   cashback   = commission x ib_share_pct / 100
//   or, for a fixed per-lot offer ("$4/lot"), cashback = lots x per_lot_usd, capped at the commission received.
//
// All arithmetic is integer cents with half-away-from-zero rounding (lib/money.mjs).
import { pct, ratio } from './money.mjs';

export function parseRules(exchange) {
  let r = exchange?.rebate_rules;
  if (typeof r === 'string') { try { r = JSON.parse(r); } catch { r = {}; } }
  r = r && typeof r === 'object' ? r : {};
  const kind = r.kind || exchange?.broker_type || 'crypto';
  if (kind === 'forex') {
    return { kind, ib_share_pct: num(r.ib_share_pct, 100), per_lot_usd: r.per_lot_usd == null ? null : num(r.per_lot_usd, null), unit: r.unit || 'USD/lot', cadence: r.cadence || 'daily', allow_over_commission: Boolean(r.allow_over_commission) };
  }
  const backcom = num(r.backcom_pct, 0);
  return {
    kind: 'crypto',
    total_pct: num(r.total_pct, backcom + num(r.exchange_pct, 0)),
    exchange_pct: num(r.exchange_pct, 0),
    backcom_pct: backcom,
    commission_pct: num(r.commission_pct, backcom || num(r.total_pct, 0) || 100),
    cadence: r.cadence || 'weekly',
    allow_over_commission: Boolean(r.allow_over_commission),
    mode: r.mode || (backcom > 0 ? 'approve' : 'auto'),
  };
}

function num(v, d) {
  const n = Number(v);
  return v === null || v === undefined || v === '' || !Number.isFinite(n) ? d : n;
}

/**
 * @param {object} exchange      exchanges row (rebate_rules JSON)
 * @param {object|null} link     user_exchanges row (spot_rate override) or null
 * @param {object} row           {feeProfitCents, accFeeCents?}
 * @returns {{cashback_cents, exchange_rebate_cents, fee_cents, rate_pct, capped, rule}}
 */
export function computeRebate(exchange, link, { feeProfitCents = 0, accFeeCents = 0, lots = 0 } = {}) {
  const rule = parseRules(exchange);
  const override = link && link.spot_rate != null && link.spot_rate !== '' ? Number(link.spot_rate) : null;
  if (rule.kind === 'forex') {
    if (rule.per_lot_usd != null && override == null && Number(lots) > 0) {
      let cashback = Math.max(0, Math.round(Number(lots) * rule.per_lot_usd * 100));
      let capped = false;
      if (!rule.allow_over_commission && feeProfitCents > 0 && cashback > feeProfitCents) { cashback = feeProfitCents; capped = true; }
      return { cashback_cents: cashback, exchange_rebate_cents: 0, fee_cents: feeProfitCents, rate_pct: null, capped, rule };
    }
    const rate = override ?? rule.ib_share_pct;
    const cashback = Math.max(0, pct(feeProfitCents, rate));
    return { cashback_cents: cashback, exchange_rebate_cents: 0, fee_cents: feeProfitCents, rate_pct: rate, capped: false, rule };
  }
  const fee = accFeeCents > 0 ? accFeeCents : ratio(feeProfitCents, 100, rule.commission_pct);
  const rate = override ?? rule.backcom_pct;
  let cashback = Math.max(0, pct(fee, rate));
  let capped = false;
  if (!rule.allow_over_commission && cashback > feeProfitCents) { cashback = Math.max(0, feeProfitCents); capped = true; }
  return { cashback_cents: cashback, exchange_rebate_cents: Math.max(0, pct(fee, rule.exchange_pct)), fee_cents: fee, rate_pct: rate, capped, rule };
}

/** Rules for one broker record of src/data/brokers.json (seed). */
export function rulesFromBrokerJson(b) {
  const hub = b.hub?.en || b.hub?.vi || {};
  if (b.kind === 'forex') {
    const raw = String(hub.ib || '100%');
    if (/\/\s*lot/i.test(raw)) {
      return { kind: 'forex', ib_share_pct: 100, per_lot_usd: Number(raw.replace(/[^\d.]/g, '')) || 0, unit: 'USD/lot', cadence: hub.cadence || 'daily' };
    }
    return { kind: 'forex', ib_share_pct: Number(raw.replace(/[^\d.]/g, '')) || 100, unit: 'USD/lot', cadence: hub.cadence || 'daily' };
  }
  const ex = Number(hub.ex?.pct || 0);
  const bc = Number(hub.bc?.pct || 0);
  const total = Number(hub.total || ex + bc);
  return { kind: 'crypto', total_pct: total, exchange_pct: ex, backcom_pct: bc, commission_pct: bc || total, cadence: bc ? 'weekly' : (hub.ex?.cadence || 'daily'), mode: bc ? 'approve' : 'auto', up_to: Boolean(hub.upTo) };
}
