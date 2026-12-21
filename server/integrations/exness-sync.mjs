// Exness Partnership API -> customer links and wallet rebates (docs/research/exness-api/README.md, docs/KEYS.md §5.2).
//
// Dormant until the owner runs server/exness-setup.mjs: without EXNESS_PARTNER_API_KEY + _SECRET nothing here calls
// the network, no job is scheduled and the admin panel only shows "chưa cấu hình".
//
//   verifyLink(id)  a customer linked an Exness account / e-mail: ask the API whether that client is under our partner
//                   account (codes bc1000 / doitacsan). The answer is stored in exness_api_checks (shown on the admin
//                   approval screen). Owner toggle auto_approve (default OFF) approves the link when it matches AND the
//                   customer proved ownership (verified e-mail code, or the Exness client e-mail = the BackComTrader e-mail).
//   sync({from,to}) per-account partner reward per UTC day -> the approved link (MT account / client UID / e-mail) ->
//                   computeRebate (exness rules, ib_share_pct 100) -> Affiliate.creditRow with the SAME idempotency key
//                   as a manual import (aff:{exchange_id}:{account}:{day}:{day}); affiliate_data.source 'api', ledger
//                   source 'api_batch'. A day already covered by a manual import for that account (any overlapping period)
//                   is skipped as duplicate_period, and a later manual import over an API-credited day is refused the
//                   same way, so one commission can never be credited twice.
//   dry run         owner toggle dry_run (default ON): the same evaluation, nothing written except the preview kept for
//                   the admin panel ("Chế độ thử: chỉ xem, không cộng tiền").
//   daily()         job (server/jobs.mjs exness_sync): after sync_time (default 09:00 ICT = 02:00 UTC, the previous UTC day
//                   is closed) syncs every day after the cursor up to yesterday (UTC), at most catch_up_days back.
//                   The 2 days before the cursor are re-read (late report rows); credited account-days are skipped.
//                   The 2 days before the cursor are re-read (late report rows); credited account-days are skipped.
//                   Failures back off 30 min, 1 h, 2 h ... 6 h. The cursor only moves in live mode.
// Secrets: the key id / private key never leave lib code; errors are scrubbed (scrubSecrets) before they are stored,
// logged or shown.
import { tx } from '../lib/db.mjs';
import { toCents, num, fmt } from '../lib/money.mjs';
import { computeRebate } from '../lib/rebates.mjs';
import { iso } from '../lib/api.mjs';
import { createExnessClient, scrubSecrets, OUR_CODES } from './exness-partner.mjs';

export const SETTING = 'exness.partner';
export const STATE = 'exness.partner.state';
export const DEFAULT_SETTINGS = Object.freeze({ dry_run: true, auto_approve: false, auto_detect: true, start_date: null, sync_time: '09:00', catch_up_days: 7 });
const DAY = 86_400_000;
const VN = 7 * 3_600_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// exness-api.com documents client_uid as "first eight characters" in the rewards / accounts / affiliation answers, but the
// live API returns the full 36-character UID there and in the Clients report. Compare UIDs by prefix so either length matches.
const UID_PREFIX = (a, b) => `(${a} = ${b} OR (length(${b}) >= 8 AND length(${a}) > length(${b}) AND substr(${a}, 1, length(${b})) = ${b}) OR (length(${a}) >= 8 AND length(${b}) > length(${a}) AND substr(${b}, 1, length(${a})) = ${a}))`;
const CLIENT_REFRESH_MS = 3 * 3_600_000; // full Clients report re-read (live lots / reward per client)
const LOOKBACK = 2; // days re-read before the cursor by the daily job (late report rows)

export const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d, n) => utcDay(Date.parse(d + 'T00:00:00Z') + n * DAY);
export function daysBetween(from, to) {
  const out = [];
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Backoff after `fails` consecutive failures: 30 min, 1 h, 2 h, 4 h, then 6 h. */
export const backoffMs = (fails) => Math.min(6 * 3_600_000, 30 * 60_000 * 2 ** Math.max(0, fails - 1));

export class ExnessSync {
  constructor(app, { client = null } = {}) {
    this.app = app;
    this.db = app.db;
    const env = app.config.env || {};
    this.client = client || createExnessClient({ env, fetchImpl: app.fetchImpl, now: app.now, log: app.log });
    this.codes = String(env.EXNESS_PARTNER_CODES || OUR_CODES.join(',')).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    this.keyExpires = DATE_RE.test(String(env.EXNESS_PARTNER_KEY_EXPIRES || '')) ? env.EXNESS_PARTNER_KEY_EXPIRES : null;
    this.db.exec(`CREATE TABLE IF NOT EXISTS exness_broker_rebates (
      account TEXT PRIMARY KEY, client_uid TEXT, size REAL NOT NULL, paid_cents INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)`);
    this.db.exec(`CREATE TABLE IF NOT EXISTS exness_api_checks (
      link_id INTEGER PRIMARY KEY REFERENCES user_forex_exchanges(id) ON DELETE CASCADE,
      result TEXT NOT NULL, checked_at INTEGER NOT NULL)`);
    // auto-detection (no migration number: created here, idempotent): which verified users were asked about, and the
    // partner's clients seen in the Clients report (to list the ones with no BackComTrader account)
    this.db.exec(`CREATE TABLE IF NOT EXISTS exness_user_checks (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, affiliated INTEGER NOT NULL, client_uid TEXT, accounts TEXT,
      link_id INTEGER, note TEXT, checked_at INTEGER NOT NULL)`);
    this.db.exec(`CREATE TABLE IF NOT EXISTS exness_clients (
      client_uid TEXT PRIMARY KEY, reg_date TEXT, country TEXT, info TEXT, matched_user_id INTEGER, first_seen_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
    this.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    this.running = null;
  }

  get configured() { return Boolean(this.client?.configured); }

  exchange() { return this.db.prepare(`SELECT * FROM exchanges WHERE slug = 'exness'`).get() || null; }

  // ------------------------------------------------------------------------------------------- settings + state
  settings() {
    const v = this.app.settings.get(SETTING);
    return { ...DEFAULT_SETTINGS, ...(v && typeof v === 'object' ? v : {}) };
  }

  saveSettings(patch, actorId = null) {
    const cur = this.settings();
    const next = { ...cur };
    const errors = {};
    if ('dry_run' in patch) next.dry_run = Boolean(patch.dry_run);
    if ('auto_approve' in patch) next.auto_approve = Boolean(patch.auto_approve);
    if ('auto_detect' in patch) next.auto_detect = Boolean(patch.auto_detect);
    if ('start_date' in patch) {
      if (patch.start_date === null || patch.start_date === '') next.start_date = null;
      else if (DATE_RE.test(String(patch.start_date))) next.start_date = String(patch.start_date);
      else errors.start_date = ['invalid'];
    }
    if ('sync_time' in patch) {
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(patch.sync_time))) next.sync_time = String(patch.sync_time);
      else errors.sync_time = ['invalid'];
    }
    if ('catch_up_days' in patch) {
      const n = Number(patch.catch_up_days);
      if (Number.isInteger(n) && n >= 1 && n <= 31) next.catch_up_days = n; else errors.catch_up_days = ['invalid'];
    }
    if (Object.keys(errors).length) return { errors };
    this.app.settings.set(SETTING, next, actorId);
    return { before: cur, after: next };
  }

  state() {
    const v = this.app.settings.get(STATE);
    return v && typeof v === 'object' ? v : {};
  }

  saveState(patch) { this.app.settings.set(STATE, { ...this.state(), ...patch }); }

  // ------------------------------------------------------------------------------------------- admin panel
  status() {
    const s = this.settings(), st = this.state();
    const t = this.app.now();
    const daysLeft = this.keyExpires ? Math.floor((Date.parse(this.keyExpires + 'T00:00:00Z') - t) / DAY) : null;
    return {
      configured: this.configured,
      key_id: this.client?.keyIdHint || null, // last 4 characters only
      base_url: this.client?.base || null,
      auth: this.client?.authMode || null,
      partner_codes: this.codes,
      key_expires: this.keyExpires,
      key_days_left: daysLeft,
      key_expiry_warning: daysLeft !== null && daysLeft <= 14,
      settings: s,
      cursor: st.cursor || null,
      last_run: st.last_run || null,
      last_ok_at: st.last_ok_at || null,
      last_error: st.last_error || null,
      last_error_at: st.last_error_at || null,
      fails: st.fails || 0,
      last_test: st.last_test || null,
      last_summary: st.last_summary || null,
      last_preview: st.last_preview || null,
      last_detect: st.last_detect || null,
      unmatched_clients: this.configured ? this.unmatchedCount() : 0,
      next_run_at: this.configured ? iso(this.nextAt()) : null,
      running: Boolean(this.running),
    };
  }

  async test() {
    if (!this.configured) return { ok: false, error: 'not_configured' };
    try {
      const r = await this.client.ping();
      const out = { ok: true, at: iso(this.app.now()), clients: r.clients, last_reward_date: r.last_reward_date || null };
      this.saveState({ last_test: out });
      return out;
    } catch (e) {
      const out = { ok: false, at: iso(this.app.now()), error: this.clean(e) };
      this.saveState({ last_test: out });
      return out;
    }
  }

  clean(e) { return scrubSecrets(e?.message || String(e), this.client?.secrets || []).slice(0, 500); }

  // ------------------------------------------------------------------------------------------- account verification
  checkFor(linkId) {
    const r = this.db.prepare('SELECT result FROM exness_api_checks WHERE link_id = ?').get(linkId);
    if (!r) return null;
    try { return JSON.parse(r.result); } catch { return null; }
  }

  /** Map of link id -> stored check for a list of links (admin queue). */
  checksFor(ids) {
    const out = new Map();
    const list = [...new Set(ids.map(Number).filter(Number.isInteger))].slice(0, 500);
    if (!list.length) return out;
    for (const r of this.db.prepare(`SELECT link_id, result FROM exness_api_checks WHERE link_id IN (${list.map(() => '?').join(',')})`).all(...list)) {
      try { out.set(r.link_id, this.withPayer(JSON.parse(r.result))); } catch { /* skip */ }
    }
    return out;
  }

  /** Only these link codes are the owner's (bc1000, doitacsan unless EXNESS_PARTNER_CODES says otherwise). */
  codeAllowed(code) { return Boolean(code) && this.codes.includes(String(code).toLowerCase()); }

  /** Refresh what Exness already pays back by itself. Throws when it cannot be read: crediting must not run blind. */
  async refreshBrokerRebates() {
    const r = await this.client.autorebates();
    const t = this.app.now();
    const ins = this.db.prepare('INSERT OR REPLACE INTO exness_broker_rebates (account, client_uid, size, paid_cents, updated_at) VALUES (?,?,?,?,?)');
    tx(this.db, () => {
      this.db.exec('DELETE FROM exness_broker_rebates');
      for (const a of r.accounts) ins.run(a.account, a.client_uid, a.size, Math.round(a.paid_usd * 100), t);
    });
    this.saveState({ broker_codes: r.codes, broker_at: iso(t) });
    return { accounts: r.accounts.length, codes: r.codes };
  }

  /** Does Exness itself pay this account's rebate (its own group, or an automatic group of its link code)? */
  brokerPays(account, partnerCode = null) {
    const row = account ? this.db.prepare('SELECT size FROM exness_broker_rebates WHERE account = ?').get(String(account)) : null;
    if (row) return row.size > 0;
    return Boolean(partnerCode) && (this.state().broker_codes || []).includes(String(partnerCode).toLowerCase());
  }

  /** Why an Exness link must not be approved, or null. Asks the API when there is no usable answer yet. */
  async approvalProblem(linkId, typedAccount = '') {
    if (!this.configured) return null;
    let c = this.checkFor(linkId);
    if (!c || c.error) c = await this.verifyLink(linkId);
    if (!c || c.error) return 'exness_check_failed';
    if (!c.found) return 'exness_not_our_client';
    if (c.code_ok !== true) return 'exness_other_code';
    if (typedAccount && c.accounts?.length && !c.accounts.includes(String(typedAccount))) return 'exness_account_mismatch';
    return null;
  }

  /** A link approved now must also get the days since it was requested: move the cursor back (credits never repeat). */
  requeueFrom(ms) {
    const cursor = this.state().cursor;
    if (!cursor || !ms) return;
    const day = addDays(utcDay(ms), -1);
    if (day < cursor) this.saveState({ cursor: day });
  }

  /**
   * For the customer: has the broker confirmed this link is one of our clients? Only told once they have proven the
   * e-mail is theirs, so nobody can probe whether somebody else's address is a client.
   */
  customerState(link, userEmail) {
    if (!this.configured || !link || link.ex_slug !== 'exness') return null;
    const uid = String(link.uid || '').toLowerCase();
    if (!link.email_verified_at && uid !== String(userEmail || '').toLowerCase()) return null;
    const c = this.checkFor(link.id);
    if (!c || c.error) return 'checking';
    if (!c.found) return 'not_found';
    if (c.code_ok !== true) return 'other_code';
    return (c.accounts || []).some((a) => this.brokerPays(a, c.partner_code)) || this.brokerPays(null, c.partner_code) ? 'broker_pays' : 'found';
  }

  /** What Exness has paid back into this link's trading accounts, as the broker reports it (USD). */
  brokerPaidFor(linkId) {
    const accounts = this.checkFor(linkId)?.accounts || [];
    if (!accounts.length) return 0;
    const r = this.db.prepare(`SELECT COALESCE(SUM(paid_cents), 0) AS c FROM exness_broker_rebates WHERE account IN (${accounts.map(() => '?').join(',')})`).get(...accounts.map(String));
    return r.c / 100;
  }

  /** Clients, trading accounts and partner reward of the last 30 days, grouped by link code (cached 1 h). */
  async overview() {
    const t = this.app.now();
    if (this.overviewCache && t - this.overviewCache.at < 3_600_000) return this.overviewCache.data;
    const to = utcDay(t), from = addDays(to, -30);
    const [accounts, rewards] = [await this.client.accounts({}), await this.client.rewards({ from, to })];
    const by = new Map();
    const row = (code) => {
      const k = code || '';
      if (!by.has(k)) by.set(k, { code: k, ours: this.codes.includes(k.toLowerCase()), accounts: 0, clients: new Set(), cents: 0 });
      return by.get(k);
    };
    for (const a of accounts) { const r = row(a.partner_code); r.accounts++; if (a.client_uid) r.clients.add(a.client_uid); }
    for (const x of rewards) row(x.partner_code).cents += toCents(x.reward) || 0;
    const rows = [...by.values()].map((r) => ({ code: r.code, ours: r.ours, accounts: r.accounts, clients: r.clients.size, reward: num(r.cents) }))
      .sort((a, b) => b.reward - a.reward || b.accounts - a.accounts);
    const data = { from, to, at: iso(t), rows };
    this.overviewCache = { at: t, data };
    return data;
  }

  /** For the owner's screens: does Exness already pay this client by itself? */
  withPayer(c) {
    if (!c || !c.found) return c;
    return { ...c, broker_pays: (c.accounts || []).some((a) => this.brokerPays(a, c.partner_code)) || this.brokerPays(null, c.partner_code) };
  }

  linkRow(id) {
    return this.db.prepare(`SELECT f.*, e.slug AS ex_slug, e.name AS ex_name, u.email AS u_email, u.id AS u_id FROM user_forex_exchanges f
      JOIN exchanges e ON e.id = f.exchange_id JOIN users u ON u.id = f.user_id WHERE f.id = ?`).get(id);
  }

  /** Fire-and-forget check after a customer links / edits / verifies an Exness account. */
  verifyLinkSoon(id) {
    if (!this.configured) return;
    setTimeout(() => this.verifyLink(id).catch((e) => this.app.log.warn?.('[exness] check failed:', this.clean(e))), 0).unref?.();
  }

  /** Ask the API whether this link's client is under our partner account; store the answer; maybe auto-approve. */
  async verifyLink(id) {
    if (!this.configured) return null;
    const link = this.linkRow(id);
    if (!link || link.ex_slug !== 'exness') return null;
    let cd = {};
    try { cd = JSON.parse(link.connection_data || '{}') || {}; } catch { /* ignore */ }
    const uid = String(link.uid || '');
    // an e-mail link is identified by that e-mail alone (the one the 6-digit code went to). Another address typed next to
    // an account number is never used: it would hand somebody else's accounts to whoever typed it.
    const ownEmail = String(cd.email || '').toLowerCase() === String(link.u_email || '').toLowerCase() ? String(link.u_email).toLowerCase() : null;
    const ids = uid.includes('@') ? { email: uid.toLowerCase(), account: null, client_uid: null } : {
      email: ownEmail,
      account: link.account_number || cd.mt5_account || cd.mt4_account || cd.account || cd.login || (/^\d{5,12}$/.test(uid) ? uid : null),
      client_uid: cd.client_uid || null,
    };
    let result;
    try {
      const c = await this.client.findClient(ids);
      if (!c) result = { found: false, under_partner: false, matched_by: null };
      else {
        const code = c.partner_code ? String(c.partner_code).toLowerCase() : null;
        result = {
          found: true,
          // the Partnership API only lists our own clients, so a hit is under our partner account; the code tells which link
          under_partner: true,
          code_ok: code ? this.codes.includes(code) : null,
          partner_code: c.partner_code || null,
          matched_by: c.matched_by || null,
          client_uid: c.client_uid || null,
          accounts: (c.accounts || []).slice(0, 20),
          email_match: Boolean(c.email && link.u_email && String(c.email).toLowerCase() === String(link.u_email).toLowerCase()),
        };
      }
    } catch (e) {
      result = { error: this.clean(e) };
    }
    result.checked_at = iso(this.app.now());
    // a failed re-check never replaces a good answer
    if (result.error && this.checkFor(id)?.found) return this.checkFor(id);
    this.db.prepare(`INSERT INTO exness_api_checks (link_id, result, checked_at) VALUES (?,?,?)
      ON CONFLICT(link_id) DO UPDATE SET result = excluded.result, checked_at = excluded.checked_at`).run(id, JSON.stringify(result), this.app.now());
    if (result.client_uid) this.db.prepare(`UPDATE exness_clients SET matched_user_id = COALESCE(matched_user_id, :user) WHERE ${UID_PREFIX('client_uid', ':uid')}`).run({ user: link.user_id, uid: String(result.client_uid) });
    if (!result.error) await this.maybeAutoApprove(link, result);
    return result;
  }

  async maybeAutoApprove(link, result) {
    if (!this.settings().auto_approve || link.status !== 'pending' || !result.under_partner || result.code_ok !== true) return false;
    const owns = (String(link.uid).includes('@') && Boolean(link.email_verified_at)) || (result.matched_by === 'email' && result.email_match);
    if (!owns) return false;
    if (this.app.venues && !this.app.venues.has({ slug: 'exness' })) return false;
    const t = this.app.now();
    const acct = !link.account_number && result.accounts?.length === 1 ? String(result.accounts[0]) : null;
    const taken = acct && this.db.prepare(`SELECT 1 FROM user_forex_exchanges WHERE exchange_id = ? AND id <> ? AND status IN ('pending','approved') AND (uid = ? OR account_number = ?)`)
      .get(link.exchange_id, link.id, acct, acct);
    const changed = tx(this.db, () => {
      if (acct && !taken) {
        let cd = {};
        try { cd = JSON.parse(link.connection_data || '{}') || {}; } catch { /* ignore */ }
        this.db.prepare('UPDATE user_forex_exchanges SET account_number = ?, connection_data = ? WHERE id = ?').run(acct, JSON.stringify({ ...cd, account: acct }), link.id);
      }
      return this.db.prepare(`UPDATE user_forex_exchanges SET status = 'approved', reject_reason = NULL, decided_by = NULL, decided_at = ?, updated_at = ? WHERE id = ? AND status = 'pending'`)
        .run(t, t, link.id).changes;
    });
    if (!changed) return false;
    this.requeueFrom(link.created_at);
    this.app.audit?.log(null, 'forex.approved', { targetType: 'user_forex_exchange', targetId: link.id, payload: { uid: link.uid, auto: 'exness_api', partner_code: result.partner_code || null } });
    const u = this.app.users?.byId ? this.app.users.byId(link.user_id) : this.db.prepare('SELECT * FROM users WHERE id = ?').get(link.user_id);
    if (u) {
      this.app.notifier.user(u, 'forex_approved', `${link.ex_name} ${link.uid}`, {
        link: '/app/rebates/connect', exchangeId: link.exchange_id, force: true,
        mail: { template: 'uid-link-status', data: { exchange: link.ex_name, uid: link.uid, status: 'approved', reason: null, url: this.app.config.appOrigin + '/app/rebates/connect' } },
      });
    }
    this.app.notifier.admin(`Exness API tự duyệt liên kết #${link.id} (${link.uid}${result.partner_code ? ', mã ' + result.partner_code : ''}).`);
    return true;
  }

  /** Job: check pending Exness links that have no answer yet (or an error older than 1 h). */
  async verifyPending({ limit = 20 } = {}) {
    if (!this.configured) return { checked: 0 };
    const t = this.app.now();
    const rows = this.db.prepare(`SELECT f.id, c.result, c.checked_at FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id
      LEFT JOIN exness_api_checks c ON c.link_id = f.id WHERE e.slug = 'exness' AND f.status = 'pending' ORDER BY f.id LIMIT 200`).all();
    let checked = 0;
    for (const r of rows) {
      if (checked >= limit) break;
      const prev = r.result ? JSON.parse(r.result) : null;
      if (prev && !prev.error && (prev.found || t - r.checked_at < 6 * 3_600_000)) continue; // found, or "not found" re-checked every 6 h
      if (prev?.error && t - r.checked_at < 3_600_000) continue;
      await this.verifyLink(r.id);
      checked++;
    }
    return { checked };
  }

  // ------------------------------------------------------------------------------------------- auto-detection
  // A customer who registers at Exness through bc1000 / doitacsan gets linked without typing anything:
  //   1. the Clients report (reg_date_from = last run - 1 day) lists new clients under our partner account. It carries no
  //      e-mail (the API exposes no client contacts) and no sub-ID / click-ID: exness-api.com documents campaign-link
  //      tags only as aggregate conversion-report filters, never per client, so a personal sign-up link cannot be matched.
  //   2. so matching goes the other way: each verified BackComTrader user without an Exness link is asked about with
  //      POST /affiliation {their verified e-mail, trimmed + lower-case}. affiliation = true means that very e-mail is an
  //      Exness client under our partner: exactly one user (e-mails are unique), and ownership is proven by the verified
  //      sign-in e-mail. A link is created with the account numbers (pending, or approved when auto_approve is on), the
  //      user and the admin are notified.
  //   3. clients from step 1 that no user matched are listed in Admin "Khách Exness chưa có tài khoản web".
  // Never-asked users first (newest first), recent sign-ups again every 6 h (30 min after new clients appeared), the rest
  // weekly; at most 30 per run, ~0.65 s apart (POST /affiliation allows 100 per 60 s). A user who has ANY Exness link row
  // (pending, approved, rejected, removed) is never touched again, so a rejected link is not recreated.

  /** Clients report since the last run -> exness_clients. Returns the number of client UIDs seen for the first time. */
  async pullClients() {
    const t = this.app.now();
    const st = this.state();
    // a full pull lists every client under the partner account with its CURRENT volume_lots / reward_usd (those totals keep
    // growing, so they are re-read every 3 hours); in between only new registrations are pulled
    const full = !st.clients_all || !st.clients_full_at || t - st.clients_full_at >= CLIENT_REFRESH_MS;
    const regFrom = full ? null : (st.clients_cursor || utcDay(t - 30 * DAY));
    const rows = await this.client.clients({ regFrom });
    let fresh = 0;
    const ins = this.db.prepare(`INSERT INTO exness_clients (client_uid, reg_date, country, info, first_seen_at, updated_at) VALUES (?,?,?,?,?,?)
      ON CONFLICT(client_uid) DO UPDATE SET reg_date = excluded.reg_date, country = excluded.country, info = excluded.info, updated_at = excluded.updated_at`);
    tx(this.db, () => {
      for (const r of rows) {
        const had = this.db.prepare('SELECT 1 FROM exness_clients WHERE client_uid = ?').get(r.client_uid);
        ins.run(r.client_uid, r.reg_date, r.country, JSON.stringify(r), t, t);
        if (!had) fresh++;
      }
    });
    this.saveState({ clients_cursor: utcDay(t - DAY), clients_all: true, ...(full ? { clients_full_at: t } : {}) });
    return fresh;
  }

  /**
   * Real trading numbers of one web user from the Exness API (admin user page): lots and the reward Exness pays us (Clients
   * report, refreshed every 3 h) and what Exness itself already paid back to the customer's accounts (autorebates).
   * Null when no Exness client is matched to the user.
   */
  userStats(userId) {
    const clients = this.db.prepare('SELECT client_uid, info, updated_at FROM exness_clients WHERE matched_user_id = ?').all(userId);
    if (!clients.length) return null;
    let lots = 0, reward = 0, updated = 0, paid = 0;
    const rb = this.db.prepare(`SELECT COALESCE(SUM(paid_cents), 0) AS c FROM exness_broker_rebates WHERE ${UID_PREFIX('client_uid', ':uid')}`);
    for (const c of clients) {
      let info = {}; try { info = JSON.parse(c.info) || {}; } catch { /* keep {} */ }
      lots += Number(info.volume_lots) || 0; reward += Number(info.reward_usd) || 0; updated = Math.max(updated, c.updated_at || 0);
      paid += Number(rb.get({ uid: c.client_uid }).c) || 0;
    }
    const r2 = (n) => Math.round(n * 100) / 100;
    return { clients: clients.length, lots: r2(lots), reward_usd: r2(reward), paid_by_exness_usd: r2(paid / 100), updated_at: updated ? iso(updated) : null };
  }

  usersToCheck(limit, recentWindowMs) {
    const t = this.app.now();
    const ex = this.exchange();
    return this.db.prepare(`SELECT u.id, u.email, u.name, u.locale, u.email_notifications, c.user_id AS checked FROM users u
      LEFT JOIN exness_user_checks c ON c.user_id = u.id
      WHERE u.status = 'active' AND u.email_verified_at IS NOT NULL AND u.email LIKE '%@%'
        AND NOT EXISTS (SELECT 1 FROM user_forex_exchanges f WHERE f.user_id = u.id AND f.exchange_id = ?)
        AND (c.user_id IS NULL OR (c.affiliated = 0 AND ((u.created_at > ? AND c.checked_at < ?) OR c.checked_at < ?)))
      ORDER BY (c.user_id IS NULL) DESC, u.created_at DESC, u.id DESC LIMIT ?`)
      .all(ex.id, t - 30 * DAY, t - recentWindowMs, t - 7 * DAY, limit);
  }

  /** One user: ask POST /affiliation with their verified e-mail; create the link when they are our client. */
  async detectUser(u) {
    const t = this.app.now();
    const exchange = this.exchange();
    const email = String(u.email).trim().toLowerCase();
    const a = await this.client.affiliation(email);
    const save = (affiliated, extra = {}) => this.db.prepare(`INSERT INTO exness_user_checks (user_id, affiliated, client_uid, accounts, link_id, note, checked_at) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET affiliated = excluded.affiliated, client_uid = excluded.client_uid, accounts = excluded.accounts, link_id = excluded.link_id,
      note = excluded.note, checked_at = excluded.checked_at`).run(u.id, affiliated ? 1 : 0, a.client_uid, JSON.stringify(a.accounts), extra.link_id ?? null, extra.note ?? null, t);
    if (!a.affiliated) { save(false); return { status: 'not_client' }; }
    if (a.client_uid) this.db.prepare(`UPDATE exness_clients SET matched_user_id = :user WHERE ${UID_PREFIX('client_uid', ':uid')}`).run({ user: u.id, uid: String(a.client_uid) });
    // the accounts' link codes (bc1000 / doitacsan); a client of ours on an unknown code is still linked, flagged code_ok false
    let codes = [];
    if (a.accounts.length) { try { codes = (await this.client.accounts({ accounts: a.accounts })).map((r) => String(r.partner_code || '').toLowerCase()).filter(Boolean); } catch { /* codes unknown */ } }
    const code = codes.find((c) => this.codes.includes(c)) || codes[0] || null;
    const codeOk = code ? this.codes.includes(code) : null;
    if (codeOk !== true) { save(true, { note: 'other_code' }); return { status: 'other_code' }; }
    // an account already linked by someone else: never guess, the admin decides
    const clash = a.accounts.length ? this.db.prepare(`SELECT f.id, f.user_id FROM user_forex_exchanges f WHERE f.exchange_id = ? AND f.user_id <> ? AND f.status IN ('pending','approved')
      AND (f.uid IN (SELECT value FROM json_each(?)) OR f.account_number IN (SELECT value FROM json_each(?)) OR lower(f.uid) = ?) LIMIT 1`).get(exchange.id, u.id, JSON.stringify(a.accounts), JSON.stringify(a.accounts), email)
      : this.db.prepare(`SELECT f.id, f.user_id FROM user_forex_exchanges f WHERE f.exchange_id = ? AND f.user_id <> ? AND f.status IN ('pending','approved') AND lower(f.uid) = ? LIMIT 1`).get(exchange.id, u.id, email);
    if (clash) {
      save(true, { note: `conflict: link #${clash.id} of user #${clash.user_id}` });
      this.app.notifier.admin(`Exness API: khách ${email} thuộc mã ${code || '?'} nhưng tài khoản ${a.accounts.join(', ') || email} đã gắn với liên kết #${clash.id} của người khác. Kiểm tra tay.`);
      return { status: 'conflict', link_id: clash.id };
    }
    const approve = this.settings().auto_approve && codeOk !== false && (!this.app.venues || this.app.venues.has({ slug: 'exness' }));
    const acct = a.accounts[0] || null;
    const cd = { email, ...(acct ? { account: acct } : {}), accounts: a.accounts.slice(0, 20), source: 'exness_api' };
    let linkId;
    try {
      linkId = tx(this.db, () => {
        const id = Number(this.db.prepare(`INSERT INTO user_forex_exchanges (user_id, exchange_id, uid, account_number, connection_data, status, email_verified_at, decided_at, created_at, updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?)`).run(u.id, exchange.id, acct || email, acct, JSON.stringify(cd), approve ? 'approved' : 'pending', t, approve ? t : null, t, t).lastInsertRowid);
        const result = { found: true, under_partner: true, code_ok: codeOk, partner_code: code, matched_by: 'auto_detect', client_uid: a.client_uid, accounts: a.accounts.slice(0, 20), email_match: true, checked_at: iso(t) };
        this.db.prepare('INSERT INTO exness_api_checks (link_id, result, checked_at) VALUES (?,?,?) ON CONFLICT(link_id) DO UPDATE SET result = excluded.result, checked_at = excluded.checked_at').run(id, JSON.stringify(result), t);
        return id;
      });
    } catch (e) {
      save(true, { note: 'insert failed: ' + this.clean(e).slice(0, 120) });
      return { status: 'conflict' };
    }
    save(true, { link_id: linkId });
    this.app.audit?.log(null, approve ? 'forex.approved' : 'forex.detected', { targetType: 'user_forex_exchange', targetId: linkId, payload: { auto: 'exness_api_detect', accounts: a.accounts, partner_code: code } });
    const shown = acct || email;
    this.app.notifier.user(u, approve ? 'forex_approved' : 'forex_detected', u.locale === 'en'
      ? `We recognised your Exness account ${shown} (registered through BackComTrader)${approve ? ' and connected it: rebates are credited automatically.' : '. It is waiting for a quick check by our team.'}`
      : `Đã nhận diện tài khoản Exness ${shown} đăng ký qua BackComTrader${approve ? ' và đã kết nối: hoàn phí sẽ tự cộng vào ví.' : '. Tài khoản đang chờ duyệt nhanh.'}`, {
      link: '/app/rebates/connect', exchangeId: exchange.id, force: true,
      mail: { template: 'uid-link-status', data: { exchange: exchange.name, uid: shown, status: approve ? 'approved' : 'pending', reason: null, url: this.app.config.appOrigin + '/app/rebates/connect' } },
    });
    this.app.notifier.admin(`Exness API nhận diện khách ${email} (mã ${code || '?'}, TK ${a.accounts.join(', ') || '-'}): liên kết #${linkId} ${approve ? 'đã tự duyệt' : 'chờ duyệt (đã xác minh qua API)'}.`);
    return { status: approve ? 'linked_approved' : 'linked_pending', link_id: linkId };
  }

  /** Job body (exness_detect). */
  async autoDetect({ limit = 30, spacingMs = 650 } = {}) {
    if (!this.configured) return { skipped: 'not_configured' };
    if (!this.settings().auto_detect) return { skipped: 'auto_detect_off' };
    if (this.app.venues && !this.app.venues.has({ slug: 'exness' })) return { skipped: 'venue_hidden' };
    const fresh = await this.pullClients();
    try { await this.refreshBrokerRebates(); } catch (e) { this.app.log.warn?.('[exness] auto-rebate list:', this.clean(e)); }
    const users = this.usersToCheck(limit, fresh > 0 ? 30 * 60_000 : 6 * 3_600_000);
    const out = { new_clients: fresh, checked: 0, linked: 0, conflicts: 0, errors: 0 };
    for (const [i, u] of users.entries()) {
      if (i) await this.sleep(spacingMs);
      try {
        const r = await this.detectUser(u);
        out.checked++;
        if (r.status.startsWith('linked')) out.linked++;
        if (r.status === 'conflict') out.conflicts++;
      } catch (e) {
        out.errors++;
        if (e.status === 429 || e.status === 401 || e.status === 403) { out.stopped = this.clean(e); break; }
      }
    }
    out.unmatched = this.unmatchedCount();
    this.saveState({ last_detect: { at: iso(this.app.now()), ...out } });
    return out;
  }

  unmatchedCount() {
    return this.db.prepare(`SELECT COUNT(*) AS n FROM exness_clients c WHERE c.matched_user_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM exness_api_checks k WHERE json_extract(k.result, '$.client_uid') IS NOT NULL AND ${UID_PREFIX('c.client_uid', "json_extract(k.result, '$.client_uid')")})`).get().n;
  }

  /** Admin list "Khách Exness chưa có tài khoản web" (newest first). */
  unmatchedClients({ limit = 200 } = {}) {
    return this.db.prepare(`SELECT * FROM exness_clients c WHERE c.matched_user_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM exness_api_checks k WHERE json_extract(k.result, '$.client_uid') IS NOT NULL AND ${UID_PREFIX('c.client_uid', "json_extract(k.result, '$.client_uid')")})
      ORDER BY c.reg_date DESC, c.first_seen_at DESC LIMIT ?`).all(limit).map((r) => {
      let info = {};
      try { info = JSON.parse(r.info || '{}'); } catch { /* ignore */ }
      return { client_uid: r.client_uid, reg_date: r.reg_date, country: r.country, volume_lots: info.volume_lots ?? null, reward_usd: info.reward_usd ?? null,
        kyc_passed: info.kyc_passed ?? null, ftd_received: info.ftd_received ?? null, first_seen_at: iso(r.first_seen_at) };
    });
  }

  // ------------------------------------------------------------------------------------------- rebate sync
  /** Approved Exness link for an API row: MT account, then client UID, then e-mail. */
  matchLink(exchangeId, row) {
    const q = (sql, ...a) => this.db.prepare(`SELECT f.*, u.email, u.name, u.locale FROM user_forex_exchanges f JOIN users u ON u.id = f.user_id
      WHERE f.exchange_id = ? AND f.status = 'approved' AND u.status = 'active' AND ${sql} ORDER BY f.id LIMIT 1`).get(exchangeId, ...a);
    const acct = row.account ? String(row.account) : null;
    if (acct) { const l = q('(f.account_number = ? OR f.uid = ?)', acct, acct); if (l) return { link: l, by: 'account' }; }
    // e-mail-identified links: the accounts the API listed for that e-mail (POST /affiliation, stored by verifyLink)
    if (acct) {
      const l = q(`f.email_verified_at IS NOT NULL AND EXISTS (SELECT 1 FROM exness_api_checks c, json_each(c.result, '$.accounts') j WHERE c.link_id = f.id AND j.value = ?)`, acct);
      if (l) return { link: l, by: 'api_check' };
    }
    // a NEW trading account of a client we already identified by an e-mail they proved to own (code sent to it, or the
    // verified BackComTrader sign-in e-mail): not in the stored account list yet, but it carries the same client UID.
    // Answers found by a typed account number are excluded: a number proves nothing about who typed it.
    if (row.client_uid) {
      const l = q(`f.uid LIKE '%@%' AND f.email_verified_at IS NOT NULL AND EXISTS (SELECT 1 FROM exness_api_checks c WHERE c.link_id = f.id
        AND json_extract(c.result, '$.client_uid') = ? AND json_extract(c.result, '$.matched_by') IN ('email', 'auto_detect'))`, String(row.client_uid));
      if (l) return { link: l, by: 'client' };
    }
    // the API returns the first 8 characters of the client UID; customers may have typed the full one
    if (row.client_uid && String(row.client_uid).length >= 8) {
      const cu = String(row.client_uid);
      const l = q(`(f.uid = ? OR f.account_number = ? OR (length(f.uid) > 8 AND substr(f.uid, 1, ?) = ? AND f.uid NOT LIKE '%@%'))`, cu, cu, cu.length, cu);
      if (l) return { link: l, by: 'client_uid' };
    }
    if (row.email) { const l = q('lower(f.uid) = ?', String(row.email).toLowerCase()); if (l) return { link: l, by: 'email' }; }
    return { link: null, by: null };
  }

  /** An API-matched e-mail / client-UID link learns its MT account (so manual imports match it too). */
  recordAccount(link, account) {
    if (!/^[A-Za-z0-9_-]{4,32}$/.test(account)) return;
    const taken = this.db.prepare(`SELECT 1 FROM user_forex_exchanges WHERE exchange_id = ? AND id <> ? AND status IN ('pending','approved') AND (uid = ? OR account_number = ?)`)
      .get(link.exchange_id, link.id, account, account);
    if (taken) return;
    let cd = {};
    try { cd = JSON.parse(link.connection_data || '{}') || {}; } catch { /* ignore */ }
    this.db.prepare('UPDATE user_forex_exchanges SET account_number = ?, connection_data = ? WHERE id = ? AND account_number IS NULL').run(account, JSON.stringify({ ...cd, account }), link.id);
    link.account_number = account;
  }

  /** Before a sync: approved e-mail links with no MT account and no stored API answer get one (cap: 50 per run). */
  async refreshEmailLinks({ limit = 50 } = {}) {
    const rows = this.db.prepare(`SELECT f.id FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id LEFT JOIN exness_api_checks c ON c.link_id = f.id
      WHERE e.slug = 'exness' AND f.status = 'approved' AND f.account_number IS NULL AND f.uid LIKE '%@%'
        AND (c.link_id IS NULL OR json_extract(c.result, '$.found') IS NOT 1) ORDER BY f.id LIMIT ?`).all(limit);
    let n = 0;
    for (const r of rows) {
      const c = this.checkFor(r.id);
      if (c && c.checked_at && this.app.now() - Date.parse(c.checked_at) < 12 * 3_600_000) continue;
      try { await this.verifyLink(r.id); n++; } catch { /* stored as error */ }
    }
    return n;
  }

  /** Evaluate (and in live mode credit) every account-day in [from, to]. */
  async sync({ from, to, dryRun = this.settings().dry_run, actor = null, reason = 'manual' } = {}) {
    if (!this.configured) throw Object.assign(new Error('exness_not_configured'), { code: 'not_configured' });
    if (this.running) throw Object.assign(new Error('exness_sync_running'), { code: 'running' });
    const exchange = this.exchange();
    if (!exchange) throw new Error('exness exchange row missing');
    if (this.app.venues && !this.app.venues.has(exchange)) throw Object.assign(new Error('venue_hidden'), { code: 'venue_hidden' });
    if (!DATE_RE.test(from) || !DATE_RE.test(to) || from > to) throw Object.assign(new Error('invalid_period'), { code: 'invalid_period' });
    this.running = { from, to, dryRun };
    const started = this.app.now();
    try {
      await this.refreshEmailLinks();
      const raw = await this.client.rewards({ from, to });
      // one row per (day, account): the API may split a day by instrument / reward type
      const groups = new Map();
      for (const x of raw) {
        if (!x.date || !DATE_RE.test(x.date) || x.date < from || x.date > to) continue;
        const account = String(x.account || x.client_uid || '').trim();
        if (!account) continue;
        const k = `${x.date}|${account}`;
        const cents = toCents(x.reward);
        const g = groups.get(k) || { date: x.date, account, client_uid: x.client_uid || null, email: x.email || null, partner_code: x.partner_code || null, reward_cents: 0, lots: 0, volume: 0, bad: false };
        if (cents === null) g.bad = true; else g.reward_cents += cents;
        g.lots += Number(x.lots) || 0;
        g.volume += Number(x.volume) || 0;
        groups.set(k, g);
      }
      await this.refreshBrokerRebates();
      const rows = [];
      const totals = { other_code: 0, broker_paid: 0, accounts: 0, account_days: 0, credited: 0, would_credit: 0, cashback_cents: 0, commission_cents: 0, duplicate: 0, no_link: 0, no_link_commission_cents: 0, zero: 0, errors: 0 };
      const credited = new Map(); // user id -> cents
      const accounts = new Set();
      for (const g of [...groups.values()].sort((a, b) => (a.date + a.account).localeCompare(b.date + b.account))) {
        accounts.add(g.account);
        totals.account_days++;
        totals.commission_cents += Math.max(0, g.reward_cents);
        const { link, by } = this.matchLink(exchange.id, g);
        const uid = g.account;
        const calc = g.reward_cents > 0 ? computeRebate(exchange, null, { feeProfitCents: g.reward_cents, lots: g.lots }) : { cashback_cents: 0, exchange_rebate_cents: 0, fee_cents: 0 };
        const idemKey = `aff:${exchange.id}:${uid}:${g.date}:${g.date}`;
        const dup = this.db.prepare('SELECT period_from, period_to, source FROM affiliate_data WHERE exchange_id = ? AND uid = ? AND period_from <= ? AND period_to >= ? LIMIT 1').get(exchange.id, uid, g.date, g.date)
          || (this.db.prepare('SELECT 1 FROM transactions WHERE idem_key = ?').get(idemKey) ? { source: 'ledger' } : null);
        let status;
        if (g.bad) status = 'error';
        else if (g.reward_cents <= 0 || calc.cashback_cents <= 0) status = 'zero';
        else if (!this.codeAllowed(g.partner_code)) status = 'other_code';
        else if (this.brokerPays(uid, g.partner_code)) status = 'broker_paid';
        else if (!link) status = 'no_link';
        else if (dup) status = 'duplicate';
        else status = dryRun ? 'would_credit' : 'credit';
        const row = { date: g.date, account: uid, client_uid: g.client_uid, partner_code: g.partner_code, lots: round2(g.lots), volume: round2(g.volume),
          commission: num(g.reward_cents), cashback: num(calc.cashback_cents), status, matched_by: by,
          user: link ? { id: link.user_id, email: link.email } : null, link_id: link?.id ?? null,
          duplicate_of: dup && dup.period_from ? `${dup.period_from} ~ ${dup.period_to} (${dup.source})` : dup ? 'ledger' : null };
        if (status === 'credit') {
          try {
            const r = { uid, user: { id: link.user_id }, link_id: link.id, cashback_cents: calc.cashback_cents,
              _rec: { trading_volume: g.volume, lots: g.lots, fee_profit_cents: g.reward_cents, acc_fee_cents: 0 }, _calc: calc };
            tx(this.db, () => this.app.affiliate.creditRow(exchange, r, { from: g.date, to: g.date, source: 'api', actor }));
            row.status = 'credited';
            if (!link.account_number && by !== 'account') this.recordAccount(link, uid);
            totals.credited++;
            totals.cashback_cents += calc.cashback_cents;
            credited.set(link.user_id, (credited.get(link.user_id) || 0) + calc.cashback_cents);
          } catch (e) {
            if (/UNIQUE constraint failed/.test(e.message)) { row.status = 'duplicate'; totals.duplicate++; }
            else { row.status = 'error'; row.error = this.clean(e); totals.errors++; }
          }
        } else if (status === 'would_credit') { totals.would_credit++; totals.cashback_cents += calc.cashback_cents; }
        else if (status === 'duplicate') totals.duplicate++;
        else if (status === 'no_link') { totals.no_link++; totals.no_link_commission_cents += g.reward_cents; }
        else if (status === 'zero') totals.zero++;
        else if (status === 'other_code') totals.other_code++;
        else if (status === 'broker_paid') totals.broker_paid++;
        else totals.errors++;
        rows.push(row);
      }
      totals.accounts = accounts.size;
      const period = from === to ? from : `${from} ~ ${to}`;
      for (const [userId, cents] of credited) this.app.affiliate.notifyCredit(userId, cents, exchange, period);
      const summary = {
        at: iso(this.app.now()), from, to, dry_run: dryRun, reason, ms: this.app.now() - started,
        users: dryRun ? new Set(rows.filter((r) => r.status === 'would_credit').map((r) => r.user.id)).size : credited.size,
        ...Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, k.endsWith('_cents') ? num(v) : v]).map(([k, v]) => [k.replace(/_cents$/, ''), v])),
      };
      const patch = { last_run: summary, last_ok_at: summary.at, last_error: null, fails: 0 };
      if (dryRun) patch.last_preview = { ...summary, rows: rows.slice(0, 300) };
      else patch.last_summary = { ...summary, rows: rows.filter((r) => r.status !== 'zero').slice(0, 300) };
      this.saveState(patch);
      this.app.notifier.admin(`Exness API ${dryRun ? 'CHẠY THỬ (không cộng tiền)' : 'đồng bộ'} ${period}: ${summary.accounts} tài khoản, `
        + `${dryRun ? `sẽ cộng ${fmt(totals.cashback_cents)} USDT (${totals.would_credit} dòng)` : `đã cộng ${fmt(totals.cashback_cents)} USDT cho ${credited.size} khách`}`
        + `${totals.no_link ? `; ${totals.no_link} dòng chưa liên kết (${fmt(totals.no_link_commission_cents)} USD hoa hồng)` : ''}`
        + `${totals.broker_paid ? `; ${totals.broker_paid} dòng Exness tự hoàn (web không cộng)` : ''}${totals.other_code ? `; ${totals.other_code} dòng mã khác (bỏ qua)` : ''}`
        + `${totals.duplicate ? `; ${totals.duplicate} dòng đã có (nhập tay/API)` : ''}${totals.errors ? `; ${totals.errors} lỗi` : ''}.`);
      return { ...summary, rows };
    } catch (e) {
      const st = this.state();
      const msg = this.clean(e);
      this.saveState({ last_error: msg, last_error_at: iso(this.app.now()), fails: (st.fails || 0) + 1, last_run: { at: iso(this.app.now()), from, to, dry_run: dryRun, reason, error: msg } });
      throw Object.assign(new Error(msg), { code: e.code || 'exness_error', status: e.status });
    } finally {
      this.running = null;
    }
  }

  /** Days the daily job should cover now: after the cursor (or start_date / yesterday) up to yesterday (UTC). */
  pendingDays(t = this.app.now()) {
    const s = this.settings();
    const yesterday = utcDay(t - DAY);
    const floor = addDays(yesterday, -(Math.max(1, s.catch_up_days) - 1));
    let from = this.state().cursor ? addDays(this.state().cursor, 1) : (s.start_date || yesterday);
    if (s.start_date && from < s.start_date) from = s.start_date;
    if (from < floor) from = floor;
    return from > yesterday ? null : { from, to: yesterday };
  }

  /** Daily job body. Live: credits and moves the cursor. Dry run: refreshes the preview only. */
  async daily() {
    if (!this.configured) return { skipped: 'not_configured' };
    const days = this.pendingDays();
    if (!days) return { skipped: 'up_to_date', cursor: this.state().cursor || null };
    const dryRun = this.settings().dry_run;
    // look back LOOKBACK days before the new ones: reports update asynchronously, so an account-day that appeared late is
    // still picked up; account-days already credited are skipped by the idempotency key (no double credit)
    let from = days.from;
    if (this.state().cursor && !dryRun) {
      const back = addDays(days.from, -LOOKBACK);
      const s = this.settings();
      from = s.start_date && back < s.start_date ? (s.start_date < days.from ? s.start_date : days.from) : back;
    }
    const r = await this.sync({ from, to: days.to, dryRun, reason: 'daily' });
    if (!dryRun) this.saveState({ cursor: days.to }); // row errors are in the summary + admin alert; "Đồng bộ ngay" can redo a range
    const { rows, ...summary } = r;
    return summary;
  }

  /** Today's run slot (ms): sync_time in ICT. */
  slot(t) {
    const [h, m] = String(this.settings().sync_time || '09:00').split(':').map(Number);
    const d = new Date(t + VN);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m) - VN;
  }

  /** Job due: once a day after sync_time (ICT); after a failure, retried with backoff (30 min … 6 h). */
  due(t, lastAt) {
    if (!this.configured) return false;
    const st = this.state();
    if (st.fails && st.last_error_at) return t - Date.parse(st.last_error_at) >= backoffMs(st.fails);
    const slot = this.slot(t);
    return t >= slot && (!lastAt || lastAt < slot);
  }

  nextAt(t = this.app.now()) {
    const st = this.state();
    if (st.fails && st.last_error_at) return Math.max(t, Date.parse(st.last_error_at) + backoffMs(st.fails));
    const slot = this.slot(t);
    const last = this.db.prepare(`SELECT started_at FROM job_runs WHERE job = 'exness_sync' ORDER BY id DESC LIMIT 1`).get()?.started_at;
    return t < slot || !last || last < slot ? Math.max(t, slot) : slot + DAY;
  }
}

const round2 = (x) => Math.round((Number(x) || 0) * 100) / 100;
