// Row -> JSON shapes shared by the user and admin APIs (same field names as the source app).
import { iso, json } from './api.mjs';
import { fmt, num } from './money.mjs';

export function exchangeShape(e, { admin = false } = {}) {
  if (!e) return null;
  const out = {
    id: e.id, order_id: e.order_id, name: e.name, ref_code: e.ref_code, slug: e.slug, broker_type: e.broker_type,
    allow_connect: e.allow_connect ? 1 : 0, logo: e.logo, tutorialUrl: e.tutorial_url, uuidGuideUrl: e.uuid_guide_url,
    description: e.description, auto_rate: e.auto_rate, manual_rate: e.manual_rate,
    spot_maker_fee: e.spot_maker_fee, spot_taker_fee: e.spot_taker_fee, future_maker_fee: e.future_maker_fee, future_taker_fee: e.future_taker_fee,
    volume_24h: e.volume_24h, active_trader: e.active_trader, detail: e.detail, rating: e.rating, auto_link: e.auto_link,
    connection_fields: json(e.connection_fields), status: e.status, website: e.website,
    created_at: iso(e.created_at), updated_at: iso(e.updated_at),
  };
  if (admin) {
    Object.assign(out, {
      broker_id: e.broker_id, auto_profit: e.auto_profit, manual_profit: e.manual_profit, manual_link: e.manual_link,
      tutorial_url: e.tutorial_url, uuid_guide_url: e.uuid_guide_url, api_config: json(e.api_config), rebate_rules: json(e.rebate_rules, {}),
    });
  }
  return out;
}

export const exchangeMini = (e) => (e && e.id ? { id: e.id, name: e.name, logo: e.logo, slug: e.slug } : null);

/** Transaction row. `t` may carry joined columns ex_name/ex_logo/ex_slug and u_name/u_email. */
export function txShape(t, { admin = false } = {}) {
  const out = {
    id: t.id, transaction_id: t.tx_uid, type: t.type, amount: fmt(t.amount_cents), fee: fmt(t.fee_cents),
    receive_amount: fmt(Math.max(0, t.amount_cents - (t.fee_cents || 0))),
    direction: t.direction < 0 ? 'debit' : 'credit', status: t.status, note: t.note, detail: t.detail,
    onchain_transaction_id: t.onchain_transaction_id, network: t.network, address: t.address, period: t.period,
    source: t.source, exchange_id: t.exchange_id, user_exchange_id: t.user_exchange_id,
    exchange: t.exchange_id ? { id: t.exchange_id, name: t.ex_name ?? null, logo: t.ex_logo ?? null, slug: t.ex_slug ?? null } : null,
    whitelist_address: t.address ? { id: t.whitelist_address_id, network: t.network, address: t.address } : null,
    created_at: iso(t.created_at), updated_at: iso(t.updated_at), completed_at: iso(t.completed_at),
  };
  if (admin) {
    out.user = { id: t.user_id, name: t.u_name ?? null, username: t.u_name ?? null, email: t.u_email ?? null };
    out.user_exchange_uuid = t.ue_uid ?? null;
    out.audited_at = iso(t.audited_at);
    out.decided_by = t.decided_by;
    out.decided_at = iso(t.decided_at);
    out.idem_key = t.idem_key;
  }
  return out;
}

export function userExchangeShape(r, { admin = false } = {}) {
  const out = {
    id: r.id, user_id: r.user_id, uid: r.uid, status: r.status, connection_type: r.connection_type,
    reject_reason: r.reject_reason, spot_rate: r.spot_rate, futures_rate: r.futures_rate,
    total_exchange_cashback_amount: fmt(r.exchange_cashback_cents), total_backcom_cashback_amount: fmt(r.backcom_cashback_cents),
    trading_volume: r.trading_volume,
    exchange: { id: r.exchange_id, name: r.ex_name ?? null, logo: r.ex_logo ?? null, slug: r.ex_slug ?? null, auto_rate: r.ex_auto_rate ?? null, manual_rate: r.ex_manual_rate ?? null },
    pending: { volume: r.pending_volume || 0, rebate: null, since: r.pending_since || null, auto_paid: false },
    last_cashback_at: iso(r.last_cashback_at), created_at: iso(r.created_at), updated_at: iso(r.updated_at),
  };
  if (admin) {
    out.user = { id: r.user_id, name: r.u_name ?? null, email: r.u_email ?? null };
    out.auto_check = json(r.auto_check);
    out.decided_by = r.decided_by;
    out.decided_at = iso(r.decided_at);
  }
  return out;
}

export function forexShape(r, { admin = false, codeSent = null } = {}) {
  // e-mail-identified link (uid = broker account e-mail): the app asks for the 6-digit code until it is verified
  const byEmail = String(r.uid ?? '').includes('@');
  const out = {
    id: r.id, user_id: r.user_id, uid: r.uid, account_number: r.account_number, status: r.status, reject_reason: r.reject_reason,
    rebate_earned: num(r.rebate_earned_cents), trading_lots: r.trading_lots, trading_volume: r.trading_volume,
    connection_data: json(r.connection_data, {}), email_verified: Boolean(r.email_verified_at),
    email_verification_required: codeSent ?? (byEmail && !r.email_verified_at && r.status === 'pending'),
    exchange: { id: r.exchange_id, name: r.ex_name ?? null, logo: r.ex_logo ?? null, slug: r.ex_slug ?? null },
    pending: { included: false, amount: 0 },
    last_sync_at: iso(r.last_sync_at), created_at: iso(r.created_at), updated_at: iso(r.updated_at),
  };
  if (admin) out.user = { id: r.user_id, name: r.u_name ?? null, email: r.u_email ?? null };
  return out;
}

export const UE_JOIN = `SELECT ue.*, e.name AS ex_name, e.logo AS ex_logo, e.slug AS ex_slug, e.auto_rate AS ex_auto_rate, e.manual_rate AS ex_manual_rate,
  u.name AS u_name, u.email AS u_email FROM user_exchanges ue JOIN exchanges e ON e.id = ue.exchange_id JOIN users u ON u.id = ue.user_id`;
export const FX_JOIN = `SELECT f.*, e.name AS ex_name, e.logo AS ex_logo, e.slug AS ex_slug, u.name AS u_name, u.email AS u_email
  FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id JOIN users u ON u.id = f.user_id`;
export const TX_JOIN = `SELECT t.*, e.name AS ex_name, e.logo AS ex_logo, e.slug AS ex_slug, u.name AS u_name, u.email AS u_email, ue.uid AS ue_uid
  FROM transactions t JOIN users u ON u.id = t.user_id LEFT JOIN exchanges e ON e.id = t.exchange_id LEFT JOIN user_exchanges ue ON ue.id = t.user_exchange_id`;
