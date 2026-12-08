// Broker S2S postbacks / webhooks (XM "Webhook integration", Vantage CPA/Hybrid via Cellxpert postbacks) -> customer
// links. docs/research/broker-apis/XM-VANTAGE.md, docs/KEYS.md §5.4 / §5.5.
//
//   GET|POST /api/partner/postback/:broker/:token   broker -> us. 404 unless <BROKER>_POSTBACK_TOKEN is set and the path
//                   token equals it (constant-time). Query string, form body or JSON body; field names are matched
//                   loosely (afp / subid / s1 / clickid ..., account / login / trader_id ..., email, event / type ...).
//   handle()        every call is stored once (partner_postbacks, dedupe on broker + event + account + e-mail + sub-ID),
//                   then matched to a BackComTrader user:
//                     1. sub-ID = the user's referral_code (the personal link carries it: XM_SUBID_PARAM /
//                        VANTAGE_SUBID_PARAM, see personalLink()),
//                     2. else the client e-mail = a verified BackComTrader e-mail.
//                   A match with an account number creates the forex link: status pending with the "Đã xác minh" mark
//                   (connection_data.verified_by = 'broker_postback'), or approved when the owner turned auto_approve on
//                   for that broker (default OFF). The user and the admins are notified. No match -> status
//                   'unmatched', listed in Admin (GET /api/admin/partner/postbacks?status=unmatched) to invite them.
//   Postbacks never move money: commission still comes from the report (manual import or the report inbox).
import { createHash, timingSafeEqual } from 'node:crypto';
import { tx } from '../lib/db.mjs';
import { iso } from '../lib/api.mjs';
import { toCents } from '../lib/money.mjs';
import { BROKERS, personalLink } from './partner-brokers.mjs';

export const SETTING = 'partner.postback';
export const DEFAULT_SETTINGS = Object.freeze({ xm: Object.freeze({ auto_approve: false }), vantage: Object.freeze({ auto_approve: false }) });

const norm = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
const FIELDS = {
  subid: ['subid', 'sub', 'sub1', 's1', 'afp', 'affsub', 'affsub1', 'clickid', 'cid', 'trackingcode', 'bc', 'ref', 'referralcode', 'utmcontent'],
  account: ['account', 'accountid', 'accountnumber', 'accountno', 'login', 'mtlogin', 'mt4', 'mt5', 'mt4login', 'mt5login', 'mtaccount', 'tradingaccount',
    'traderid', 'clientaccount', 'realaccount', 'userid', 'clientid', 'customerid', 'leadid'],
  email: ['email', 'clientemail', 'customeremail', 'useremail', 'mail', 'traderemail'],
  event: ['event', 'eventtype', 'eventname', 'type', 'action', 'conversiontype', 'goal', 'status'],
  amount: ['commission', 'commissionamount', 'amount', 'payout', 'transactionsum', 'depositamount', 'ftdamount'],
  country: ['country', 'isocountry', 'geo', 'countrycode'],
};
const FIELD_OF = new Map(Object.entries(FIELDS).flatMap(([f, keys]) => keys.map((k) => [k, f])));

/** Registration / first deposit / other from a free-form event name. */
export function eventKind(v) {
  const s = norm(v);
  if (!s) return 'other';
  if (/^(ftd|firstdeposit|firsttimedeposit|deposit|sale|qualified|qualifiedcpa|cpa|depositor|funded)/.test(s)) return 'ftd';
  if (/(reg|registration|lead|signup|accountopen|openaccount|newclient|realaccount|account|install)/.test(s)) return 'registration';
  return 'other';
}

/** Map a flat params object to {subid, account, email, event, amount_cents, country}. Unknown keys are ignored. */
export function normalizeParams(params, { accountField = null } = {}) {
  const out = { subid: null, account: null, email: null, event: null, amount_cents: null, country: null };
  const pick = (f, v) => {
    const s = String(v ?? '').trim();
    if (!s || /^\[.*\]$|^\{.*\}$|^%.*%$/.test(s)) return; // unreplaced macro: [afp], {subid}, %email%
    if (out[f] === null || out[f] === undefined) out[f] = s;
  };
  if (accountField) for (const [k, v] of Object.entries(params)) if (norm(k) === norm(accountField)) pick('account', v);
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && typeof v === 'object') continue;
    const f = FIELD_OF.get(norm(k));
    if (!f) continue;
    if (f === 'amount') { if (out.amount_cents === null) { const c = toCents(v); if (c !== null) out.amount_cents = c; } continue; }
    pick(f, v);
  }
  if (out.email && !/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(out.email)) out.email = null;
  if (out.email) out.email = out.email.toLowerCase();
  if (out.account && !/^[A-Za-z0-9_.-]{3,40}$/.test(out.account)) out.account = null;
  if (out.subid && !/^[A-Za-z0-9_.-]{1,64}$/.test(out.subid)) out.subid = null;
  if (out.country) out.country = out.country.slice(0, 3).toUpperCase();
  return out;
}

/** Strip anything secret-looking before a raw payload is stored or shown. */
export function scrubPayload(params) {
  const o = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (/token|secret|password|passwd|key|signature|sig|hash|auth/i.test(k)) { o[k] = '<redacted>'; continue; }
    o[k] = typeof v === 'string' ? v.slice(0, 300) : v;
  }
  return o;
}

const sha = (s) => createHash('sha256').update(String(s)).digest();

export class PartnerPostbacks {
  constructor(app) {
    this.app = app;
    this.db = app.db;
    this.env = app.config.env || {};
    this.db.exec(`CREATE TABLE IF NOT EXISTS partner_postbacks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      broker TEXT NOT NULL,
      event TEXT NOT NULL,
      event_raw TEXT,
      subid TEXT,
      account TEXT,
      email TEXT,
      country TEXT,
      amount_cents INTEGER,
      status TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      link_id INTEGER REFERENCES user_forex_exchanges(id) ON DELETE SET NULL,
      matched_by TEXT,
      note TEXT,
      raw TEXT,
      dedupe TEXT NOT NULL UNIQUE,
      hits INTEGER NOT NULL DEFAULT 1,
      received_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL)`);
    this.db.exec('CREATE INDEX IF NOT EXISTS partner_postbacks_status ON partner_postbacks(broker, status, received_at)');
  }

  token(broker) { return String(this.env[BROKERS[broker]?.postbackEnv] || '').trim(); }
  configured(broker) { return Boolean(BROKERS[broker]) && this.token(broker).length >= 24; }
  subIdParam(broker) { return String(this.env[BROKERS[broker]?.subIdParamEnv] || '').trim() || null; }

  /** Constant-time check of the path token. */
  authorized(broker, token) {
    if (!this.configured(broker)) return false;
    return timingSafeEqual(sha(this.token(broker)), sha(String(token || '')));
  }

  settings() {
    const v = this.app.settings.get(SETTING);
    const s = v && typeof v === 'object' ? v : {};
    return Object.fromEntries(Object.keys(BROKERS).map((b) => [b, { ...DEFAULT_SETTINGS[b], ...(s[b] && typeof s[b] === 'object' ? s[b] : {}) }]));
  }

  saveSettings(patch, actorId = null) {
    const cur = this.settings();
    for (const b of Object.keys(BROKERS)) if (patch?.[b] && 'auto_approve' in patch[b]) cur[b].auto_approve = patch[b].auto_approve === true;
    this.app.settings.set(SETTING, cur, actorId);
    return cur;
  }

  exchange(broker) { return this.db.prepare('SELECT * FROM exchanges WHERE slug = ?').get(broker) || null; }

  /** Personal broker link for a user (null until <BROKER>_SUBID_PARAM is configured and the exchange has a link). */
  linkFor(broker, user) {
    const ex = this.exchange(broker);
    const param = this.subIdParam(broker);
    if (!ex || !param || !user?.referral_code) return null;
    // the client signup link (exchanges.auto_link, Admin → Exchanges); XM has none until the owner sends it
    const base = typeof ex.auto_link === 'string' && /^https:\/\//.test(ex.auto_link) ? ex.auto_link : null;
    return personalLink(base, param, user.referral_code);
  }

  userBySubid(subid) {
    if (!subid) return null;
    return this.db.prepare(`SELECT * FROM users WHERE lower(referral_code) = lower(?) AND status = 'active'`).get(subid) || null;
  }

  userByEmail(email) {
    if (!email) return null;
    return this.db.prepare(`SELECT * FROM users WHERE lower(email) = ? AND email_verified_at IS NOT NULL AND status = 'active'`).get(email) || null;
  }

  /** Process one postback. Returns {id, status, duplicate}. Never throws on bad data (the broker only needs a 200). */
  handle(broker, params, { ip = null } = {}) {
    const p = normalizeParams(params, { accountField: this.env[`${broker.toUpperCase()}_POSTBACK_ACCOUNT_FIELD`] || null });
    const kind = eventKind(p.event);
    const t = this.app.now();
    const dedupe = createHash('sha256').update([broker, kind, p.account || '', p.email || '', p.subid || ''].join('|')).digest('hex');
    const prev = this.db.prepare('SELECT * FROM partner_postbacks WHERE dedupe = ?').get(dedupe);
    if (prev) {
      this.db.prepare('UPDATE partner_postbacks SET hits = hits + 1, updated_at = ? WHERE id = ?').run(t, prev.id);
      return { id: prev.id, status: prev.status, duplicate: true };
    }
    const raw = JSON.stringify({ ...scrubPayload(params), _ip: ip }).slice(0, 4000);
    const id = Number(this.db.prepare(`INSERT INTO partner_postbacks (broker, event, event_raw, subid, account, email, country, amount_cents, status, raw, dedupe, received_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(broker, kind, p.event ? String(p.event).slice(0, 60) : null, p.subid, p.account, p.email, p.country, p.amount_cents,
      'received', raw, dedupe, t, t).lastInsertRowid);
    let res;
    try { res = this.match(broker, id, p, kind); } catch (e) { res = { status: 'error', note: String(e.message || e).slice(0, 200) }; }
    this.db.prepare('UPDATE partner_postbacks SET status = ?, user_id = ?, link_id = ?, matched_by = ?, note = ?, updated_at = ? WHERE id = ?')
      .run(res.status, res.user_id ?? null, res.link_id ?? null, res.matched_by ?? null, res.note ?? null, t, id);
    return { id, status: res.status, duplicate: false };
  }

  /** Match a stored postback to a user and create / update the forex link. */
  match(broker, id, p, kind, { quiet = false } = {}) {
    const exchange = this.exchange(broker);
    if (!exchange) return { status: 'error', note: 'exchange missing' };
    if (!p.account && !p.email && !p.subid) return { status: 'ignored', note: 'no account, e-mail or sub-ID' };
    let user = this.userBySubid(p.subid);
    let by = user ? 'subid' : null;
    if (!user) { user = this.userByEmail(p.email); by = user ? 'email' : null; }
    // an account already linked: same user -> nothing to do (FTD noted); other user -> the admin decides
    const existing = p.account ? this.db.prepare(`SELECT * FROM user_forex_exchanges WHERE exchange_id = ? AND status IN ('pending','approved')
      AND (uid = ? OR account_number = ?) ORDER BY id LIMIT 1`).get(exchange.id, p.account, p.account) : null;
    if (existing) {
      if (user && existing.user_id !== user.id) {
        this.app.notifier.admin(`${exchange.name} postback: TK ${p.account} (sub-ID ${p.subid || '-'}, ${p.email || '-'}) khớp khách #${user.id} nhưng đã gắn với liên kết #${existing.id} của khách #${existing.user_id}. Kiểm tra tay.`);
        return { status: 'conflict', user_id: user.id, link_id: existing.id, matched_by: by, note: `account on link #${existing.id} of user #${existing.user_id}` };
      }
      this.markVerified(existing, { broker, kind, by: by || 'account', postbackId: id });
      return { status: 'already_linked', user_id: existing.user_id, link_id: existing.id, matched_by: by || 'account' };
    }
    if (!user) {
      if (!quiet && (kind === 'registration' || kind === 'ftd')) this.notifyUnmatched(exchange, p, kind);
      return { status: 'unmatched' };
    }
    if (!p.account) {
      // matched user but no trading account in the payload: keep it for the admin, nothing to link yet
      if (!quiet) this.app.notifier.admin(`${exchange.name} postback: khách ${user.email} (${by === 'subid' ? 'sub-ID' : 'e-mail'}) vừa ${kind === 'ftd' ? 'nạp lần đầu' : 'đăng ký'} nhưng chưa có số tài khoản. Chờ báo cáo / postback tiếp theo.`);
      return { status: 'matched_no_account', user_id: user.id, matched_by: by };
    }
    return this.createLink({ broker, exchange, user, by, p, kind, postbackId: id });
  }

  markVerified(link, { broker, kind, by, postbackId }) {
    let cd = {};
    try { cd = JSON.parse(link.connection_data || '{}') || {}; } catch { /* ignore */ }
    const next = { ...cd, verified_by: 'broker_postback', verified_source: `${broker}_postback`, verified_at: iso(this.app.now()), postback_id: postbackId };
    if (kind === 'ftd') next.ftd = true;
    if (!cd.matched_by) next.matched_by = by;
    this.db.prepare('UPDATE user_forex_exchanges SET connection_data = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(next), this.app.now(), link.id);
  }

  createLink({ broker, exchange, user, by, p, kind, postbackId }) {
    const t = this.app.now();
    const approve = this.settings()[broker]?.auto_approve === true && (!this.app.venues || this.app.venues.has(exchange));
    const cd = { account: p.account, ...(p.email ? { email: p.email } : {}), source: `${broker}_postback`, verified_by: 'broker_postback', matched_by: by,
      verified_at: iso(t), postback_id: postbackId, ...(kind === 'ftd' ? { ftd: true } : {}) };
    let linkId;
    try {
      linkId = tx(this.db, () => Number(this.db.prepare(`INSERT INTO user_forex_exchanges (user_id, exchange_id, uid, account_number, connection_data, status, email_verified_at, decided_at, created_at, updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)`).run(user.id, exchange.id, p.account, p.account, JSON.stringify(cd), approve ? 'approved' : 'pending', t, approve ? t : null, t, t).lastInsertRowid));
    } catch (e) {
      return { status: 'conflict', user_id: user.id, matched_by: by, note: 'insert failed: ' + String(e.message).slice(0, 120) };
    }
    this.app.audit?.log(null, approve ? 'forex.approved' : 'forex.detected', { targetType: 'user_forex_exchange', targetId: linkId, payload: { auto: `${broker}_postback`, account: p.account, matched_by: by } });
    const en = user.locale === 'en';
    this.app.notifier.user(user, approve ? 'forex_approved' : 'forex_detected', en
      ? `We recognised your ${exchange.name} account ${p.account} (registered through BackComTrader)${approve ? ' and connected it: rebates are credited automatically.' : '. It is waiting for a quick check by our team.'}`
      : `Đã nhận diện tài khoản ${exchange.name} ${p.account} đăng ký qua BackComTrader${approve ? ' và đã kết nối: hoàn phí sẽ tự cộng vào ví.' : '. Tài khoản đang chờ duyệt nhanh.'}`, {
      link: '/app/rebates/connect', exchangeId: exchange.id, force: true,
      mail: { template: 'uid-link-status', data: { exchange: exchange.name, uid: p.account, status: approve ? 'approved' : 'pending', reason: null, url: this.app.config.appOrigin + '/app/rebates/connect' } },
    });
    this.app.notifier.admin(`${exchange.name} postback nhận diện khách ${user.email} (${by === 'subid' ? 'sub-ID' : 'e-mail đã xác minh'}, TK ${p.account}): liên kết #${linkId} ${approve ? 'đã tự duyệt' : 'chờ duyệt (Đã xác minh)'}.`);
    return { status: approve ? 'linked_approved' : 'linked_pending', user_id: user.id, link_id: linkId, matched_by: by };
  }

  notifyUnmatched(exchange, p, kind) {
    const n = this.db.prepare(`SELECT COUNT(*) AS n FROM partner_postbacks WHERE broker = ? AND status = 'unmatched'`).get(exchange.slug).n;
    // one alert per 10 unmatched clients, so a busy day does not flood the admin chat
    if (n % 10 === 0) this.app.notifier.admin(`${exchange.name}: ${n + 1} khách mới (${kind === 'ftd' ? 'nạp lần đầu' : 'đăng ký'}) chưa có tài khoản BackComTrader. Xem Admin → Affiliate Import (khách chưa có tài khoản) để mời họ.`);
  }

  /** Admin list. */
  list({ broker = null, status = null, limit = 200 } = {}) {
    const w = [], a = [];
    if (broker && BROKERS[broker]) { w.push('p.broker = ?'); a.push(broker); }
    if (status) { w.push('p.status = ?'); a.push(status); }
    return this.db.prepare(`SELECT p.*, u.email AS user_email FROM partner_postbacks p LEFT JOIN users u ON u.id = p.user_id ${w.length ? 'WHERE ' + w.join(' AND ') : ''}
      ORDER BY p.received_at DESC, p.id DESC LIMIT ?`).all(...a, Math.min(500, Math.max(1, limit))).map((r) => ({
      id: r.id, broker: r.broker, event: r.event, event_raw: r.event_raw, subid: r.subid, account: r.account, email: r.email, country: r.country,
      amount: r.amount_cents === null ? null : r.amount_cents / 100, status: r.status, matched_by: r.matched_by, note: r.note, hits: r.hits,
      user: r.user_id ? { id: r.user_id, email: r.user_email } : null, link_id: r.link_id, received_at: iso(r.received_at),
    }));
  }

  /** Re-run matching for unmatched rows (after a client signs up on the website with the same e-mail). Job + admin button. */
  rematch({ broker = null, limit = 200 } = {}) {
    const rows = this.db.prepare(`SELECT * FROM partner_postbacks WHERE status = 'unmatched' ${broker ? 'AND broker = ?' : ''} ORDER BY id DESC LIMIT ?`)
      .all(...(broker ? [broker, limit] : [limit]));
    let linked = 0;
    for (const r of rows) {
      const res = this.match(r.broker, r.id, { subid: r.subid, account: r.account, email: r.email }, r.event, { quiet: true });
      if (res.status === 'unmatched' || res.status === r.status) continue;
      this.db.prepare('UPDATE partner_postbacks SET status = ?, user_id = ?, link_id = ?, matched_by = ?, note = ?, updated_at = ? WHERE id = ?')
        .run(res.status, res.user_id ?? null, res.link_id ?? null, res.matched_by ?? null, res.note ?? null, this.app.now(), r.id);
      if (String(res.status).startsWith('linked')) linked++;
    }
    return { checked: rows.length, linked };
  }

  status() {
    const counts = Object.fromEntries(this.db.prepare('SELECT broker, status, COUNT(*) AS n FROM partner_postbacks GROUP BY broker, status').all()
      .reduce((m, r) => { (m.get(r.broker) || m.set(r.broker, {}).get(r.broker))[r.status] = r.n; return m; }, new Map()));
    return Object.fromEntries(Object.keys(BROKERS).map((b) => [b, {
      configured: this.configured(b), subid_param: this.subIdParam(b), auto_approve: this.settings()[b].auto_approve,
      endpoint: `${this.app.config.appOrigin}/api/partner/postback/${b}/<token>`, counts: counts[b] || {},
      last: iso(this.db.prepare('SELECT MAX(received_at) AS t FROM partner_postbacks WHERE broker = ?').get(b).t),
    }]));
  }
}
