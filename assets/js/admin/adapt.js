/* Live-backend adapters. OWNER: admin-ui.
 * The screens are written against one UI shape (money as integer *_cents, the REA field names; the demo backend in
 * mock.js speaks it natively). Our server (src/api/admin.md) returns money as decimals ("512.40" in objects, numbers
 * in aggregates) and a few different keys. Each adapter maps one live answer to the UI shape; unknown fields pass
 * through. Virtual endpoints compose a UI-only endpoint from real ones when the server has no such route. */
import { filterVenues } from './venues.js';
const c = (v) => { if (v === null || v === undefined || v === '') return 0; const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[$,\s]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) : 0; };
const arr = (x) => (Array.isArray(x) ? x : x && typeof x === 'object' ? Object.entries(x).map(([k, v]) => (typeof v === 'object' ? { key: k, ...v } : { key: k, count: v })) : []);
const sev = (s) => ({ high: 'high', medium: 'medium', low: 'low', h: 'high', m: 'medium', l: 'low' }[String(s || '').toLowerCase()] || 'low');
const flagOf = (f) => (typeof f === 'string' ? { level: 'low', text: f } : { level: sev(f.severity || f.level), code: f.code, text: [f.title || f.text || f.code, f.detail].filter(Boolean).join(' — ') });
const stripAdmin = (h) => (h ? String(h) : '/admin');
function parseDetail(t) { if (!t.whitelist_address && t.address) t = { ...t, whitelist_address: t.address }; if (t.whitelist_address || !t.detail) return t; try { const d = typeof t.detail === 'string' ? JSON.parse(t.detail) : t.detail; return { ...t, network: t.network || d.network, whitelist_address: d.address || d.whitelist_address }; } catch (e) { return t; } }
// Live rows: amount is unsigned with direction 'debit'|'credit' (the UI shows debits as negative); whitelist_address
// is an object {id, network, address} in lists and a plain address in the audit file.
const tx = (t) => {
  const deb = t.direction === 'debit' || t.direction === -1;
  const wl = t.whitelist_address && typeof t.whitelist_address === 'object' ? t.whitelist_address.address : t.whitelist_address;
  const amount = deb && t.amount != null && !String(t.amount).trim().startsWith('-') ? '-' + String(t.amount).trim() : t.amount;
  return parseDetail({ ...t, amount, whitelist_address: wl, username: t.username || (t.user && (t.user.name || t.user.username)), email: t.email || (t.user && t.user.email), user_exchange_id: t.user_exchange_id || t.user_exchange_uuid });
};
const listMap = (key, fn) => (d) => { if (Array.isArray(d)) return { [key]: d.map(fn) }; const rows = d[key] || d.items || d.data || []; return { ...d, [key]: rows.map(fn) }; };
const uLite = (u) => (u ? { ...u, name: u.name || [u.first_name, u.last_name].filter(Boolean).join(' ') } : u);

const A = {
  // job list (array) -> {jobs, logs}; the log (?part=logs, rows with msg) passes through as an array
  'GET /api/admin/system/jobs': (d) => (Array.isArray(d) && !(d[0] && 'msg' in d[0]) ? { jobs: d, logs: [] } : d),
  'POST /api/admin/system/jobs': (d) => (Array.isArray(d) ? { jobs: d, logs: [] } : d),
  'GET /api/admin/dashboard/home': (d) => {
    const P = d.pending || {}; const T = d.today || {};
    const kv = (x) => (x && typeof x === 'object' ? x : { value: x });
    const cb = kv(T.cashback), po = kv(T.paid_out), nu = kv(T.new_users), nc = kv(T.new_connections);
    return {
      ...d,
      pending: { ...P, withdrawals: { ...(P.withdrawals || {}), total_cents: c((P.withdrawals || {}).total) }, crypto_batches: { exchanges: [], ...(P.crypto_batches || {}), total_cents: c((P.crypto_batches || {}).total) }, crypto_connections: P.crypto_connections || { count: 0 }, forex_connections: P.forex_connections || { count: 0 }, failed_jobs_24h: P.failed_jobs_24h || 0 },
      today: { cashback: { value_cents: c(cb.value), prev_cents: c(cb.prev ?? T.cashback_prev), count: cb.count ?? T.cashback_count ?? 0 }, paid_out: { value_cents: c(po.value), prev_cents: c(po.prev), requests: po.requests || 0 }, new_users: { value: nu.value || 0, prev: nu.prev || 0, logged_in: nu.logged_in || 0 }, new_connections: { value: nc.value || 0, prev: nc.prev || 0 } },
      flow_30d: (d.flow_30d || []).map((r) => ({ date: r.date, in_cents: c(r.in), out_cents: c(r.out) })),
      by_exchange: (d.by_exchange || []).map((r) => ({ ...r, cashback_cents: c(r.cashback) })),
      recent: (d.recent || []).map((r) => ({ ...r, text: r.text || (r.kind === 'new_user' ? `${r.name || r.email}` : r.kind === 'transaction' ? `${r.type} ${r.amount} USDT` : `${r.exchange || ''} UID ${r.uid || ''}`), sub: r.sub || r.email || (r.user && r.user.email) || '', amount_cents: r.amount !== undefined ? c(r.amount) * (r.direction === 'debit' ? -1 : 1) : r.amount_cents, href: r.href || (r.kind === 'new_user' ? '/admin/users?q=' + encodeURIComponent(r.email || '') : r.kind === 'transaction' ? '/admin/transactions' : '/admin/user-exchanges') })),
      lifetime: { ...(d.lifetime || {}), total_cashback_cents: c((d.lifetime || {}).total_cashback), backcom_paid_cents: c((d.lifetime || {}).backcom_paid), exchange_rebated_cents: c((d.lifetime || {}).exchange_rebated) },
      monthly: (d.monthly || []).slice().sort((a, b) => String(a.month).localeCompare(String(b.month))).map((m) => ({ ...m, cashback_cents: c(m.cashback) })),
    };
  },
  'GET /api/admin/users/overview': (d) => {
    const sp = (d.signups || []).map((x) => (typeof x === 'number' ? x : x.count ?? x.n ?? 0));
    const f = d.funnel || []; const get = (k) => (f.find((x) => x.key === k) || {}).count || 0;
    return { ...d, signups_30d: sp.slice(-30), new_7d: (d.new || {}).d7 ?? d.new_7d ?? 0, new_30d: (d.new || {}).d30 ?? d.new_30d ?? 0, active_7d: (d.active || {}).d7 ?? d.active_7d ?? 0, dormant_30d: (d.active || {}).dormant30 ?? d.dormant_30d ?? 0,
      wallet_total_cents: c((d.wallets || {}).total), with_balance: (d.wallets || {}).holders ?? 0, top_wallet_cents: c((d.wallets || {}).max),
      funnel: f.map((x) => ({ ...x, label: { registered: 'Đăng ký', verified: 'Xác minh email', linked: 'Kết nối sàn', approved: 'Được duyệt', earned: 'Có cashback' }[x.key] || x.label, key: { registered: 'all', linked: 'connected', earned: 'has_cashback' }[x.key] || x.key })),
      quick: d.quick || { new7: (d.new || {}).d7 || 0, unverified: (d.total || 0) - (d.verified || 0), no_exchange: (d.total || 0) - get('linked') },
      countries: (d.countries || []).map((x) => ({ code: x.code || x.country, count: x.count })), top: (d.top_customers || d.top || []).map((x) => ({ ...x, cashback_cents: c(x.cashback) })) };
  },
  'GET /api/admin/users/select': (d) => ({ users: (Array.isArray(d) ? d : d.users || []).map(uLite) }),
  'GET /api/admin/transactions': listMap('transactions', tx),
  'PATCH /api/admin/transactions/:id/status': (d) => tx(d),
  'GET /api/admin/transactions/overview': (d) => {
    const t = d.totals || {}; const sc = d.status_counts || {};
    return { ...d, totals: { cashback_cents: c(t.cashback && t.cashback.total !== undefined ? t.cashback.total : t.cashback), withdraw_cents: Math.abs(c(t.withdraw && t.withdraw.total !== undefined ? t.withdraw.total : t.withdraw)), referral_reward_cents: c(t.referral_reward && t.referral_reward.total !== undefined ? t.referral_reward.total : t.referral_reward), deposit_cents: c(t.deposit && t.deposit.total !== undefined ? t.deposit.total : t.deposit), counts: { cashback: (t.cashback && t.cashback.count) || (d.counts || {}).cashback || 0, withdraw: (t.withdraw && t.withdraw.count) || (d.counts || {}).withdraw || 0, referral_reward: (t.referral_reward && t.referral_reward.count) || (d.counts || {}).referral_reward || 0, deposit: (t.deposit && t.deposit.count) || (d.counts || {}).deposit || 0 } },
      top_exchanges: arr(d.by_exchange || d.top_exchanges).map((x) => ({ id: x.id || x.exchange_id, name: x.name || x.exchange, cashback_cents: c(x.cashback ?? x.total ?? x.amount), count: x.count || 0 })), top_users: arr(d.top_users).map((x) => ({ ...x, name: x.name || x.username || x.email, amount_cents: c(x.amount ?? x.total) })), series: arr(d.daily || d.series).map((x) => ({ date: x.date, in_cents: c(x.in ?? x.credit), out_cents: Math.abs(c(x.out ?? x.debit)) })) };
  },
  'GET /api/admin/payout-audit/overview': (d) => {
    const p = d.pending || {}; const rl = p.risk_levels || {}; const paid = d.paid || {};
    return { ...d, queue: { count: p.count || 0, total_cents: Math.abs(c(p.total)), oldest_at: p.oldest_at }, risk: { high: rl.high || 0, medium: rl.medium || 0, low: rl.low || 0, scored: (rl.high || 0) + (rl.medium || 0) + (rl.low || 0) },
      paid_30d: { total_cents: Math.abs(c(paid.d30)), series: arr(paid.daily).map((x) => Math.abs(c(typeof x === 'object' ? x.total ?? x.amount : x))), d7_cents: Math.abs(c(paid.d7)), rejected_cents: Math.abs(c(((d.status || {}).rejected || {}).total)) },
      by_network: arr(p.by_network).map((x) => ({ network: x.network || x.key, count: x.count || 0, total_cents: Math.abs(c(x.total)) })) };
  },
  'POST /api/admin/payout-audit/risk': (d) => { const src = d.scores || d.risk || {}; const out = {}; for (const [id, r] of Object.entries(src)) out[id] = { score: r.score || 0, level: sev(r.level), flags: (r.flags || r.top || []).map(flagOf) }; return { scores: out }; },
  'GET /api/admin/payout-audit/:id': (d) => {
    const lg = d.ledger || {}; const L = d.linked || {};
    const cb = Array.isArray(d.cashback) ? { rows: d.cashback } : d.cashback || {};
    const exName = (e) => (e && typeof e === 'object' ? e.name || e.slug : e);
    const det = (x) => { try { return typeof x.detail === 'string' ? JSON.parse(x.detail) : x.detail || {}; } catch (e) { return {}; } };
    const byEx = arr(cb.by_exchange || d.by_exchange).map((x) => ({ exchange: exName(x.exchange) || x.name, count: x.count || 0, fee_cents: c(x.fee ?? x.fees), cashback_cents: c(x.cashback ?? x.total ?? x.amount), volume: x.volume || 0 }));
    const wd = d.withdrawals && !Array.isArray(d.withdrawals) && typeof d.withdrawals === 'object' ? d.withdrawals.rows || [] : d.withdrawals;
    const au = d.user || {};
    return { ...d, request: tx(d.request || {}), user: { ...uLite(au), email_verified_at: au.email_verified_at ?? (au.email_verified ? au.created_at || true : null), two_factor_enabled: au.two_factor_enabled ?? !!au.two_factor, exchanges_count: au.exchanges_count ?? (Array.isArray(d.connections) ? d.connections.length : 0) }, risk: { score: (d.risk || {}).score || 0, level: sev((d.risk || {}).level), flags: ((d.risk || {}).flags || []).map(flagOf) },
      ledger: { cashback_cents: c(lg.cashback), deposit_cents: c(lg.deposits), referral_cents: c(lg.referral), rewards_cents: c(lg.rewards), withdraw_cents: Math.abs(c(lg.withdrawals)) + Math.abs(c(lg.deducts)), book_cents: c(lg.expected), wallet_cents: c(lg.wallet_balance) + c(lg.hold), wallets: 1, diff_cents: c(lg.diff), tolerance_cents: c(lg.tolerance) || 1 },
      by_exchange: byEx, credits: arr(cb.rows || d.credits).map((x) => { const dt = det(x); return { date: x.date || x.created_at, source: x.source || x.type, exchange: exName(x.exchange), uid: x.uid || dt.uid || x.user_exchange_uuid || '', period: x.period || dt.period, fee_cents: c(dt.fee ?? x.fee), amount_cents: c(x.amount), other_user: x.other_user }; }),
      withdrawals: arr(wd).map((w) => ({ id: w.id, date: w.date || w.created_at, amount_cents: Math.abs(c(w.amount)), status: w.status, network: w.network, address: w.address || w.whitelist_address })),
      monthly: arr(d.monthly).map((m) => ({ month: m.month, in_cents: c(m.in), out_cents: Math.abs(c(m.out)) })),
      linked: { whitelist: arr(d.addresses).map((a) => ({ ...a, this: a.this ?? a.address === (d.request || {}).whitelist_address })), same_address: arr(L.address_shared_users).map(uLite), same_withdraw_address: arr(L.address_withdraw_users).map(uLite), same_ip: arr(L.same_ip_users).map(uLite), same_uid: arr(L.shared_exchange_uids).map(uLite) }, built_at: d.generated_at || d.built_at };
  },
  'GET /api/admin/proof-of-reserve': (d) => { const tot = c(d.reserve_total), owed = c(d.customer_wallets_total); return { ...d, exchanges: arr(d.exchanges).map((x) => ({ name: x.exchange || x.name, balance_cents: c(x.balance) })), total_cents: tot, owed_cents: owed, coverage: owed ? Math.round((tot / owed) * 100) / 100 : tot ? 9.99 : 0 }; },
  'GET /api/admin/networks': (d) => (Array.isArray(d) ? d : Object.entries(d || {}).map(([code, v]) => ({ code, label: (v && v.name) || code, ...v }))),
  'GET /api/admin/user-forex-exchanges': listMap('user_forex_exchanges', (x) => ({ ...x, rebate: x.rebate ?? x.rebate_earned, lots: x.lots ?? x.trading_lots, volume: x.volume ?? x.trading_volume, last_sync_at: x.last_sync_at || x.last_synced_at })),
  'GET /api/admin/referrals/user/:id/details': (d) => { const s = d.summary || {}; return { ...d, summary: { total_referred: s.total_referred ?? s.total_referred_users ?? 0, total_volume: s.total_volume || 0, total_reward_cents: c(s.total_reward), claimed_cents: c(s.claimed_reward), pending_cents: c(s.pending_reward) }, config: { ...(d.config || {}), is_default: d.config ? !d.config.custom : true }, referred: arr(d.referred || d.referred_users).map((u) => ({ ...u, joined_at: u.joined_at || u.created_at, volume: u.volume ?? u.trading_volume ?? 0, reward_cents: c(u.reward) })) }; },
  'GET /api/admin/wallet-reviews': (d) => { const items = d.reviews || d.items || []; const counts = {}; items.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; }); return { ...d, counts: d.counts || counts, drive: d.drive || { connected: !!(d.gdrive && d.gdrive.connected), configured: !!(d.gdrive && d.gdrive.connected), email: d.gdrive && d.gdrive.email, storage: d.gdrive && d.gdrive.storage }, reviews: items.map((r) => ({ ...r, user: uLite(r.user), video: r.video ? { seconds: r.video.seconds, mb: r.video.mb ?? r.video.size_mb } : null, uids: r.uids || r.approved_uids || [], shared_count: r.shared_count ?? r.shared_with_accounts ?? 0 })) }; },
  'GET /api/admin/crypto-payouts': (d) => ({ exchanges: d.exchanges || filterVenues(['Binance', 'OKX', 'Bybit', 'Bitget', 'MEXC']), batches: (Array.isArray(d) ? d : d.batches || []).map(batch) }),
  'GET /api/admin/crypto-payouts/:id': (d) => batch(d),
  'POST /api/admin/crypto-payouts/:id': (d) => batch(d),
  'POST /api/admin/crypto-payouts': (d) => batch(d),
  'GET /api/admin/exness-turbo': (d) => ({ periods: Array.isArray(d) ? d : d.periods || [] }),
  'GET /api/admin/consult': listMap('leads', (x) => ({ ...x, ip_hash: x.ip_hash || x.ip_hash10, user_id: x.user_id ?? x.app_user_id })),
  'GET /api/admin/fb-leads': listMap('leads', (x) => ({ ...x, answers: Array.isArray(x.answers) ? x.answers.join(' · ') : x.answers, user_id: x.user_id ?? x.app_user_id, first_seen_at: x.first_seen_at || x.created_at })),
  'GET /api/admin/settings': (d) => ({ settings: (Array.isArray(d) ? d : d.settings || []).map((s) => ({ ...s, group: s.group || { treasury: 'general' }[s.key.split('.')[0]] || s.key.split('.')[0], label: s.label || s.key, is_default: s.is_default ?? JSON.stringify(s.value) === JSON.stringify(s.default) })) }),
  'PUT /api/admin/settings': (d) => d,
  'GET /api/admin/integrations': (d) => {
    if (d.integrations) return d;
    const core = (d.core || []).map((x) => ({ key: x.id, name: x.name, desc: x.description || '', configured: !!x.configured, env: (x.keys || []).map((k) => ({ name: k.key || k.name, set: !!k.set })), doc: [x.id, x.name].concat(x.docs ? [x.docs] : []), used_by: x.used_by || [] }));
    const ex = (d.exchanges || []).map((x) => ({ key: 'ex_' + (x.id || x.exchange), name: x.name || x.exchange, desc: [x.kind, x.mode === 'csv_import' ? 'CSV import' : x.mode, (x.capabilities || []).join(', ')].filter(Boolean).join(' · '), configured: !!x.configured, env: (x.keys || []).map((k) => ({ name: k.key || k.name, set: !!k.set })), doc: [x.exchange, x.name, x.kind === 'forex' ? 'forex' : 'crypto', x.docs].filter(Boolean) }));
    return { integrations: [...core, ...ex] };
  },
  'GET /api/admin/audit-log': (d) => listMap('logs', (x) => ({ ...x, actor: x.actor || x.actor_email || (x.actor_id ? '#' + x.actor_id : 'system'), summary: x.summary || `${x.action}${x.target_type ? ' · ' + x.target_type + (x.target_id ? ' #' + x.target_id : '') : ''}`, target: x.target || (x.target_type ? `${x.target_type}:${x.target_id ?? ''}` : ''), meta: x.meta || x.payload }))(d),
  'GET /api/admin/events/statistics': (d) => ({ ...d, total: d.total ?? d.total_events, active: d.active ?? d.active_events, inactive: d.inactive ?? d.inactive_events, total_rewards: d.total_rewards ?? d.total_rewards_distributed ?? 0, by_type: arr(d.by_type || d.events_by_type).map((x) => ({ type: x.type || x.key, count: x.count })) }),
  'GET /api/admin/reward-inventory/statistics': (d) => ({ ...d, total: d.total ?? d.total_items, active: d.active ?? d.active_items, inactive: d.inactive ?? d.inactive_items, out_of_stock: d.out_of_stock ?? d.out_of_stock_items, stock_value: d.stock_value ?? d.total_stock_value ?? 0, by_type: arr(d.by_type || d.items_by_type).map((x) => ({ type: x.type || x.key, count: x.count })) }),
  'GET /api/admin/reward-histories': listMap('reward_histories', (h) => ({ ...h, item_name: h.item_name || (h.item && (h.item.name || h.item.en_name)), point: h.point ?? h.points ?? (h.item && h.item.point), quantity: h.quantity ?? h.qty ?? 1, type: h.type || (h.item && h.item.type) })),
  'GET /api/admin/tickets/:id': (t) => ticket(t),
  'POST /api/admin/tickets/:id/contents': (t) => ticket(t),
  'PUT /api/admin/tickets/:id': (t) => ticket(t),
  'GET /api/admin/tickets': listMap('tickets', (t) => ({ ...t, last_message: t.last_message || (t.last_content ? { content: t.last_content } : null), updated_at: t.updated_at || t.created_at })),
  'GET /api/admin/exchanges': (d) => listMap('exchanges', exch)(d),
  // also matches /api/admin/exchanges/filter (an array): map each row, never spread an array into an object
  'GET /api/admin/exchanges/:id': (d) => (Array.isArray(d) ? d.map(exch) : exch(d)),
  'GET /api/admin/affiliate-data': (d) => listMap('inviters', (x) => ({ ...(x.inviter || {}), ...x, id: (x.inviter && x.inviter.id) || x.id, name: (x.inviter && x.inviter.name) || x.name, email: (x.inviter && x.inviter.email) || x.email, referral_code: (x.inviter && x.inviter.referral_code) || x.referral_code, total_cashback_cents: c(x.total_cashback), total_acc_fee_cents: c(x.total_acc_fee) }))(d),
  'GET /api/admin/affiliate-data/:id': (d) => ({ ...d, summary: { ...(d.summary || {}), total_cashback_cents: c((d.summary || {}).total_cashback), total_acc_fee_cents: c((d.summary || {}).total_acc_fee) }, user_exchanges: arr(d.user_exchanges).map((u) => ({ ...u, acc_fee_cents: c(u.acc_fee), count: u.count ?? u.affiliate_data_count })) }),
  'POST /api/admin/affiliate/preview-excel': (d) => { const t = d.totals || d.summary || {}; return { ...d, summary: { total: t.rows ?? t.total ?? 0, valid: t.valid || 0, will_update: t.will_update || 0, issues: t.issues || 0, volume: t.volume || 0, cashback_cents: c(t.cashback) }, rows: (d.rows || []).map((r) => ({ ...r, volume: r.volume ?? r.trading_volume, status: { valid: 'will_update', no_user: 'not_found', zero: 'no_cashback', invalid: 'not_found' }[r.status] || r.status, wallet_amount_cents: c(r.wallet_amount), cashback_cents: c(r.cashback) })) }; },
  'POST /api/admin/affiliate/import-excel': (d) => ({ ...d, duplicate: d.duplicate ?? d.duplicate_period, wallet_credited_cents: c(d.wallet_credited), not_imported: (d.not_imported || d.failed_rows || []).map((x) => ({ user: (x.user && (x.user.email || x.user.name)) || x.user || x.uid, wallet_added: x.wallet_added, existing: x.existing || x.existing_range || x.reason, found_on: x.found_on || x.found_on_exchange })) }),
  'GET /api/admin/wallets/user/:id': (w) => ({ ...w, balance_cents: c(w.balance) }),
  'PUT /api/admin/wallets/:id': (w) => ({ ...w, balance_cents: c(w.balance) }),
  'GET /api/admin/user-exchanges': listMap('user_exchanges', (x) => ({ ...x, wallet: x.wallet ? { ...x.wallet, balance_cents: x.wallet.balance_cents ?? c(x.wallet.balance) } : x.wallet })),
  'GET /api/admin/broadcasts': (d) => ({ broadcasts: (Array.isArray(d) ? d : d.broadcasts || d.items || []).map((b) => ({ ...b, to: b.to || b.audience, queued: b.queued ?? b.recipients ?? 0, by: b.by || b.actor_email })) }),
};
function batch(b) {
  if (!b || typeof b !== 'object') return b;
  const sp = b.split || {};
  return { ...b, period_start: b.period_start || b.period_from, period_end: b.period_end || b.period_to, commission_cents: c(b.commission), backcom_cents: c(b.backcom_amount ?? b.backcom), exchange_pct: b.exchange_pct ?? sp.exchange_pct ?? 0, backcom_pct: b.backcom_pct ?? sp.backcom_pct ?? 0, divisor: b.divisor ?? sp.commission_pct ?? 100,
    rows: (b.rows || []).map((r) => ({ ...r, user: uLite(r.user), commission_cents: c(r.commission), fee_cents: c(r.fee), exchange_cents: c(r.exchange_rebate), backcom_cents: c(r.backcom_credit) })) };
}
function exch(e) { return e && typeof e === 'object' ? { ...e, auto_cashback_rate: e.auto_cashback_rate ?? e.auto_rate, auto_profit_rate: e.auto_profit_rate ?? e.auto_profit, manual_cashback_rate: e.manual_cashback_rate ?? e.manual_rate, manual_profit_rate: e.manual_profit_rate ?? e.manual_profit, payout_mode: e.payout_mode || (e.rebate_rules && e.rebate_rules.mode), referral_link: e.referral_link || e.auto_link } : e; }
function ticket(t) {
  if (!t || typeof t !== 'object') return t;
  const msgs = t.messages || (t.contents || t.thread || []).map((m, i) => ({ ...m, id: m.id || i, author: m.author || (m.is_admin || m.author_type === 'admin' || m.sender === 'staff' ? 'staff' : m.author_type === 'system' || m.sender === 'system' ? 'system' : 'customer'), name: m.name || m.author_name || (m.user && m.user.name) || '', content: m.content || m.body || '', created_at: m.created_at }));
  return { ...t, messages: msgs, user: uLite(t.user) };
}
/** Find the adapter for a method + path (":id" matches one segment). */
const compiled = Object.entries(A).map(([k, fn]) => { const [m, p] = k.split(' '); return { m, re: new RegExp('^' + p.replace(/:\w+/g, '[^/]+') + '$'), fn }; });
export function adapt(method, path, data) {
  if (data === null || data === undefined) return data;
  const hit = compiled.find((x) => x.m === method && x.re.test(path));
  try { return hit ? hit.fn(data) : data; } catch (e) { console.warn('[adapt]', method, path, e); return data; }
}
/** Map UI request bodies to the live server where names differ. */
export function adaptBody(method, path, body) {
  if (!body || typeof body !== 'object') return body;
  if (/^\/api\/admin\/exchanges(\/\d+)?$/.test(path) && (method === 'POST' || method === 'PUT')) {
    const b = { ...body }; const mv = (from, to) => { if (b[from] !== undefined && b[to] === undefined) b[to] = b[from]; };
    mv('auto_cashback_rate', 'auto_rate'); mv('auto_profit_rate', 'auto_profit'); mv('manual_cashback_rate', 'manual_rate'); mv('manual_profit_rate', 'manual_profit'); mv('referral_link', 'auto_link');
    if (b.payout_mode && !b.rebate_rules) b.rebate_rules = { mode: b.payout_mode };
    return b;
  }
  return body;
}
/** Virtual endpoints: built from real ones when the server has no such route (404). */
export const VIRTUAL = {
  'GET /api/admin/leads': async (request, q) => {
    const per = 100;
    const [a, b] = await Promise.all([request('GET', '/api/admin/consult', { query: { status: q.status, q: q.search, per_page: per } }), request('GET', '/api/admin/fb-leads', { query: { status: q.status, q: q.search, per_page: per } })]);
    const rows = [...((a.ok && (a.data.leads || a.data.items)) || []).map((x) => ({ ...x, source_kind: 'consult', message: x.exchange ? `Quan tâm sàn: ${x.exchange}` : x.message || '' })), ...((b.ok && (b.data.leads || b.data.items)) || []).map((x) => ({ ...x, source_kind: 'fb', message: x.answers, page: x.group }))]
      .filter((x) => !q.source || x.source_kind === q.source).sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)));
    const pp = +q.per_page || 20, pg = +q.page || 1;
    return { ok: a.ok || b.ok, status: a.ok || b.ok ? 200 : a.status, data: { leads: rows.slice((pg - 1) * pp, pg * pp), pagination: { current_page: pg, per_page: pp, total: rows.length, last_page: Math.max(1, Math.ceil(rows.length / pp)) } } };
  },
  'GET /api/admin/notifications': async (request) => {
    const r = await request('GET', '/api/admin/dashboard/home', {});
    if (!r.ok) return r;
    const P = r.data.pending; const items = []; const counts = {};
    const add = (n, title, href, icon, tone, text = '') => { if (n) { items.push({ title, text, href: stripAdmin(href), icon, tone }); counts[href.split('?')[0]] = n; } };
    add(P.withdrawals.count, `${P.withdrawals.count} lệnh rút chờ duyệt`, '/admin/requests', 'banknotes', 'warn', `${(P.withdrawals.total_cents / 100).toFixed(2)} USDT`);
    add(P.crypto_batches.count, `${P.crypto_batches.count} đợt hoàn phí crypto chờ duyệt`, '/admin/crypto-payouts', 'coins');
    add(P.crypto_connections.count + (P.forex_connections.count || 0), `${P.crypto_connections.count + (P.forex_connections.count || 0)} kết nối sàn chờ duyệt`, '/admin/user-exchanges', 'link', 'info');
    add(P.failed_jobs_24h, `${P.failed_jobs_24h} job lỗi trong 24 giờ`, '/admin/system', 'alert', 'err');
    return { ok: true, status: 200, data: { items, counts } };
  },
};
