// Exness $/lot shown on the site, kept in step with the Exness Partnership API (owner 2026-12-21: "tự động").
//
// The number a visitor sees ("Exness 7.96/lot", the broker card, the rebate table) is exchanges.account_types[].per_lot_usd of
// the exness row. Until now it was typed by hand from a snapshot. This job asks Exness for the partner's real reward per
// lot (GET /partner-tier/partner-state for the tier, GET /lot-commission for the rate of that tier) and writes it into the
// same field, so the whole site (broker-live.js swaps the values in at runtime) follows.
//
//   standard      <- XAUUSD  / "Standard"      (revenue share: Exness calls the amount an estimate that varies with spread)
//   pro           <- XAUUSD  / "Pro"
//   raw           <- XAUUSDr / "Raw Spread"    (Zero gives the same figure)
//   standard_cent <- standard / 100            (a cent lot is 1/100 of a standard lot)
//   standard_plus     not published by lot-commission (empty answer): never touched here, stays an admin value
//
// Guard rails: nothing is written when the API answers without a rate for our tier; a change of more than MAX_CHANGE
// (35 %) is NOT applied but reported to the admin (a wrong tier or a changed contract must not reprice the site); every
// applied change is audit-logged. Switch the job off with the admin job toggle (system.jobs.exness_rates = false) to go
// back to hand-edited numbers.
import { accountTypes } from '../lib/broker-display.mjs';

export const RATE_MAP = Object.freeze([
  { key: 'standard', symbol: 'XAUUSD', accountType: 'Standard' },
  { key: 'pro', symbol: 'XAUUSD', accountType: 'Pro' },
  { key: 'raw', symbol: 'XAUUSDr', accountType: 'Raw Spread' },
  { key: 'standard_cent', from: 'standard', divisor: 100 },
]);
export const MAX_CHANGE = 0.35;
const round4 = (n) => Math.round(n * 10000) / 10000;

/**
 * @param app     { db, now, audit?, notifier?, log? }
 * @param client  Exness client (partnerTier, lotCommission)
 * @returns { tier, changed: [{key, from, to}], unchanged: [key], skipped: [{key, reason}], flagged: [{key, from, to}] }
 */
export async function syncExnessRates(app, client, { slug = 'exness', maxChange = MAX_CHANGE } = {}) {
  const row = app.db.prepare('SELECT * FROM exchanges WHERE slug = ?').get(slug);
  if (!row) return { tier: null, changed: [], unchanged: [], skipped: [{ key: '*', reason: 'no_exchange_row' }], flagged: [] };
  const types = accountTypes(row);
  const tier = await client.partnerTier();
  const out = { tier: tier.tier_name, changed: [], unchanged: [], skipped: [], flagged: [] };
  if (!tier.tier_key) { out.skipped.push({ key: '*', reason: 'no_tier' }); return out; }

  const fresh = {};
  for (const m of RATE_MAP) {
    if (m.from) continue;
    try {
      const r = await client.lotCommission({ symbol: m.symbol, accountType: m.accountType });
      const v = r.multipliers[tier.tier_key];
      if (Number.isFinite(v) && v > 0 && v <= 1000) fresh[m.key] = round4(v);
      else out.skipped.push({ key: m.key, reason: 'no_rate_for_tier' });
    } catch (e) {
      out.skipped.push({ key: m.key, reason: `api_${e.status || e.code || 'error'}` });
    }
  }
  for (const m of RATE_MAP) if (m.from && fresh[m.from] != null) fresh[m.key] = round4(fresh[m.from] / m.divisor);

  let dirty = false;
  const next = types.map((t) => {
    const to = fresh[t.key];
    if (to == null) return t;
    const from = Number(t.per_lot_usd);
    if (from === to) { out.unchanged.push(t.key); return t; }
    if (from > 0 && Math.abs(to - from) / from > maxChange) { out.flagged.push({ key: t.key, from, to }); return t; }
    out.changed.push({ key: t.key, from, to });
    dirty = true;
    return { ...t, per_lot_usd: to };
  });
  if (dirty) {
    app.db.prepare('UPDATE exchanges SET account_types = ?, updated_at = ? WHERE slug = ?').run(JSON.stringify(next), app.now(), slug);
    app.audit?.log(null, 'exchange.rates_synced', { targetType: 'exchange', targetId: row.id, payload: { source: 'exness_api', tier: tier.tier_name, changed: out.changed } });
  }
  if (out.flagged.length) {
    app.notifier?.admin(`Exness: mức $/lot từ API lệch hơn ${Math.round(maxChange * 100)}% so với số đang hiển thị, chưa tự cập nhật: ${out.flagged.map((x) => `${x.key} ${x.from} -> ${x.to}`).join(', ')} (hạng ${tier.tier_name}). Kiểm tra trong Admin > Sàn.`);
  }
  return out;
}
