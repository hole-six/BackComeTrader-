// Background jobs (started by index.mjs, not by tests). One timer ticks every minute; each job decides if it is due.
//   crypto_weekly   Monday 09:00 Asia/Ho_Chi_Minh: for every exchange with a partner-API adapter that exposes
//                   commissions, fetch last week's commission, store it (source=api) and build the pending batch.
//   uid_autocheck   every 30 min: ask the partner API whether pending UID links are under our affiliate code and store
//                   the answer on the link (admins still decide; the answer is shown in the queue).
//   cleanup         hourly: expire unconfirmed withdraw drafts and stale wallet reviews.
//   email_lifecycle every 15 min (08:00-21:00 ICT): lifecycle e-mail automations (server/mail/lifecycle.mjs); each
//                   automation is OFF until the owner turns it on in Admin -> Email Tự Động.
//   email_campaigns every minute: start scheduled e-mail campaigns, close finished ones (server/mail/campaigns.mjs).
//   exness_sync     daily after 09:00 ICT (Admin setting): Exness Partnership API rewards per account per UTC day ->
//                   wallet cashback (dry run by default), catch-up of missed days, backoff after a failure
//                   (server/integrations/exness-sync.mjs). Registered only when the Exness API key is configured.
//   exness_rates    every 6 h: partner reward per lot of our tier -> exchanges.account_types[].per_lot_usd (the $/lot shown on the site)
//                   (server/integrations/exness-rates.mjs). Registered only when the Exness API key is configured.
//   exness_detect   every 20 min: Clients report (new clients) + POST /affiliation for verified users without an Exness
//                   link: a match creates the link (pending, or approved with the owner's auto-approve toggle).
//   exness_verify   every 30 min: ask the Exness API whether pending Exness links are under our partner codes.
//   report_inbox    every 15 min when REPORT_INBOX_* is set: XM / Vantage report files mailed to the report mailbox ->
//                   dry-run preview + owner notification (server/integrations/report-inbox.mjs); never credits by itself.
//   partner_rematch every 30 min when an XM / Vantage postback token is set: unmatched broker clients -> accounts that
//                   signed up / verified since (server/integrations/partner-postback.mjs).
//   (chart hub data: server/integrations/hub-jobs.mjs, started with the jobs but on its own scheduler)
// Runs are logged in job_runs; jobs can be disabled from /api/admin/system/jobs (setting system.jobs).
// Supported brokers (server/lib/supported.mjs): crypto_weekly is crypto-only, so it is not scheduled at all while no crypto
// venue is offered (default: Exness, XM, Vantage are forex). uid_autocheck and the API sync skip hidden venues.
import { iso } from './lib/api.mjs';
import { startHubData } from './integrations/hub-jobs.mjs';
import { syncExnessRates } from './integrations/exness-rates.mjs';

const VN = 7 * 3_600_000;

export function lastWeekVn(nowMs) {
  const d = new Date(nowMs + VN);
  const dow = (d.getUTCDay() + 6) % 7; // 0 = Monday
  const monday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow);
  const from = new Date(monday - 7 * 86_400_000).toISOString().slice(0, 10);
  const to = new Date(monday - 86_400_000).toISOString().slice(0, 10);
  return { from, to };
}

export class Jobs {
  constructor(app) {
    this.app = app;
    this.timer = null;
    this.running = new Set();
    const crypto = !app.venues || app.venues.kindSupported('crypto');
    this.defs = {
      ...(crypto ? { crypto_weekly: { name: 'Crypto weekly payout', schedule: 'Mon 09:00 (VN)', desc: 'Monday 09:00 (VN): sync partner-API commission for last week and build crypto payout batches', due: (t, last) => {
        const d = new Date(t + VN);
        const [h, m] = String(app.settings.get('crypto.payout').monday_time || '09:00').split(':').map(Number);
        return d.getUTCDay() === 1 && (d.getUTCHours() > h || (d.getUTCHours() === h && d.getUTCMinutes() >= m)) && (!last || t - last > 20 * 3_600_000);
      }, run: () => this.cryptoWeekly() } } : {}),
      uid_autocheck: { name: 'UID auto-check', schedule: 'every 30 min', desc: 'Every 30 min: check pending UID links against partner APIs', due: (t, last) => !last || t - last >= 30 * 60_000, run: () => this.uidAutocheck() },
      email_lifecycle: { name: 'Email automations', schedule: 'every 15 min (08-21 ICT)', desc: 'Every 15 min: queue lifecycle e-mails (reminders, onboarding, care, monthly report) for the automations the owner turned on', due: (t, last) => !last || t - last >= 15 * 60_000, run: () => this.app.lifecycle?.run() },
      email_campaigns: { name: 'Email campaigns', schedule: 'every minute', desc: 'Every minute: start scheduled e-mail campaigns and close finished ones', due: (t, last) => !last || t - last >= 55_000, run: () => this.app.campaigns?.tick() },
      cleanup: { name: 'Cleanup', schedule: 'hourly', desc: 'Hourly: expire old withdraw drafts and abandoned wallet reviews', due: (t, last) => !last || t - last >= 3_600_000, run: () => this.cleanup() },
      ...(app.exness?.configured ? {
        exness_sync: { name: 'Exness rebate sync', schedule: 'daily (ICT, Admin setting)', desc: 'Exness Partnership API: partner reward per account per day -> wallet cashback (dry run until the owner turns it off)', due: (t, last) => app.exness.due(t, last), run: () => app.exness.daily() },
        exness_rates: { name: 'Exness $/lot rates', schedule: 'every 6 hours', desc: 'Exness Partnership API: the partner reward per lot of our tier (XAUUSD Standard / Pro / Raw) -> the $/lot shown on the site (a change over 35% is only reported, never applied)', due: (t, last) => !last || t - last >= 6 * 3_600_000, run: () => syncExnessRates(app, app.exness.client) },
        exness_detect: { name: 'Exness auto-detect', schedule: 'every 20 min', desc: 'Exness Partnership API: new clients under our codes -> link them to the BackComTrader user with the same verified e-mail', due: (t, last) => !last || t - last >= 20 * 60_000, run: () => app.exness.autoDetect() },
        exness_verify: { name: 'Exness account check', schedule: 'every 30 min', desc: 'Exness Partnership API: are pending Exness links under bc1000 / doitacsan?', due: (t, last) => !last || t - last >= 30 * 60_000, run: () => app.exness.verifyPending() },
      } : {}),
      ...(app.reportInbox?.configured ? { report_inbox: { name: 'XM / Vantage report inbox', schedule: 'every 15 min', desc: 'Read XM / Vantage commission reports mailed to the report mailbox and preview them for the owner (nothing is credited without the owner code)', due: (t, last) => app.reportInbox.due(t, last), run: () => app.reportInbox.poll() } } : {}),
      ...(Object.keys(app.config.env || {}).some((k) => /^(XM|VANTAGE)_POSTBACK_TOKEN$/.test(k) && String(app.config.env[k]).length >= 24) ? { partner_rematch: { name: 'XM / Vantage postback re-match', schedule: 'every 30 min', desc: 'Link broker clients reported by postback to website accounts created or verified since (sub-ID / verified e-mail)', due: (t, last) => !last || t - last >= 30 * 60_000, run: () => app.postbacks.rematch() } } : {}),
      sheets_export: { name: 'Google Sheets report', schedule: 'every minute', desc: 'Every minute: keep the owner Google Sheet up to date (users, broker links customer / IB, users not connected, referrals); tabs are rewritten only when something changed', due: (t, last) => Boolean(app.sheets?.due(t, last)), run: () => app.sheets.sync() },
      pwa_push: { name: 'PWA push notifications', schedule: 'every minute', desc: 'Send queued device notifications and scan for due Signal, gold and admin notices', due: (t, last) => !last || t - last >= 60_000, run: () => app.pwaPush.run() },
    };
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick().catch((e) => this.app.log.error?.('[jobs]', e.message)), 60_000);
    this.timer.unref?.();
    this.hub = startHubData(this.app); // chart hub /data/hub + /data/news files (own timers, not in job_runs)
  }

  stop() { clearInterval(this.timer); this.timer = null; this.hub?.stop(); this.hub = null; }

  enabled(key) {
    const s = this.app.settings.get('system.jobs') || {};
    return s[key] !== false;
  }

  lastRun(key) {
    return this.app.db.prepare('SELECT * FROM job_runs WHERE job = ? ORDER BY id DESC LIMIT 1').get(key) || null;
  }

  async tick() {
    const t = this.app.now();
    for (const [key, d] of Object.entries(this.defs)) {
      if (!this.enabled(key) || this.running.has(key)) continue;
      if (d.due(t, this.lastRun(key)?.started_at)) await this.run(key);
    }
  }

  async run(key) {
    const d = this.defs[key];
    if (!d) return null;
    if (this.running.has(key)) return { running: true };
    this.running.add(key);
    const db = this.app.db;
    const id = Number(db.prepare('INSERT INTO job_runs (job, started_at) VALUES (?, ?)').run(key, this.app.now()).lastInsertRowid);
    try {
      const info = await d.run();
      db.prepare('UPDATE job_runs SET finished_at = ?, ok = 1, info = ? WHERE id = ?').run(this.app.now(), JSON.stringify(info ?? null).slice(0, 4000), id);
      return { ok: true, info };
    } catch (e) {
      db.prepare('UPDATE job_runs SET finished_at = ?, ok = 0, error = ? WHERE id = ?').run(this.app.now(), String(e.message).slice(0, 1000), id);
      this.app.log.error?.(`[jobs] ${key} failed:`, e.message);
      this.app.notifier?.admin(`Tác vụ nền ${key} lỗi: ${String(e.message).slice(0, 300)}`);
      return { ok: false, error: e.message };
    } finally {
      this.running.delete(key);
    }
  }

  /** Next time the job is due (ms), for the admin countdown. */
  nextAt(key, lastAt) {
    const t = this.app.now();
    if (key === 'uid_autocheck') return lastAt ? Math.max(t, lastAt + 30 * 60_000) : t + 60_000;
    if (key === 'cleanup') return lastAt ? Math.max(t, lastAt + 3_600_000) : t + 60_000;
    if (key === 'pwa_push') return lastAt ? Math.max(t, lastAt + 60_000) : t + 60_000;
    if (key === 'email_lifecycle') return lastAt ? Math.max(t, lastAt + 15 * 60_000) : t + 60_000;
    if (key === 'exness_sync') return this.app.exness.nextAt(t);
    if (key === 'exness_rates') return lastAt ? Math.max(t, lastAt + 6 * 3_600_000) : t + 60_000;
    if (key === 'exness_detect') return lastAt ? Math.max(t, lastAt + 20 * 60_000) : t + 60_000;
    if (key === 'exness_verify') return lastAt ? Math.max(t, lastAt + 30 * 60_000) : t + 60_000;
    if (key === 'partner_rematch') return lastAt ? Math.max(t, lastAt + 30 * 60_000) : t + 60_000;
    if (key === 'report_inbox') return lastAt ? Math.max(t, lastAt + 15 * 60_000) : t + 60_000;
    if (key === 'sheets_export') return lastAt ? Math.max(t, lastAt + 60_000) : t + 60_000;
    if (key === 'email_campaigns') return lastAt ? Math.max(t, lastAt + 60_000) : t + 60_000;
    if (key === 'crypto_weekly') {
      const [h, m] = String(this.app.settings.get('crypto.payout').monday_time || '09:00').split(':').map(Number);
      const d = new Date(t + VN);
      const dow = (d.getUTCDay() + 6) % 7;
      let next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow, h, m) - VN;
      if (next <= t) next += 7 * 86_400_000;
      return next;
    }
    return null;
  }

  list() {
    const db = this.app.db;
    const since = this.app.now() - 86_400_000;
    return Object.entries(this.defs).map(([key, d]) => {
      const last = this.lastRun(key);
      const errors24 = db.prepare('SELECT COUNT(*) AS n FROM job_runs WHERE job = ? AND started_at > ? AND ok = 0').get(key, since).n;
      return {
        key, job: key, desc: d.desc, enabled: this.enabled(key),
        last_run: last ? { at: iso(last.started_at), ok: last.ok === 1, error: last.error } : null,
        runs_24h: db.prepare('SELECT COUNT(*) AS n FROM job_runs WHERE job = ? AND started_at > ?').get(key, since).n,
        errors_24h: errors24,
        queued: this.running.has(key),
        // UI fields (/admin/system): label, schedule text, next due time, last status
        name: d.name || key, schedule: d.schedule || '', next_at: iso(this.nextAt(key, last?.started_at)),
        last_status: last ? (last.ok === 1 ? 'ok' : last.ok === 0 ? 'failed' : 'running') : null, last_at: iso(last?.started_at), fails_24h: errors24,
        running: this.running.has(key),
      };
    });
  }

  async cryptoWeekly() {
    const { from, to } = lastWeekVn(this.app.now());
    const out = [];
    const exchanges = this.app.db.prepare(`SELECT * FROM exchanges WHERE broker_type = 'crypto' AND status = 'active'`).all().filter((e) => !this.app.venues || this.app.venues.has(e));
    for (const ex of exchanges) {
      const a = this.app.integrations.forExchange(ex.slug);
      if (!a || !a.fetchCommissions) continue;
      try {
        const { rows, skipped } = await a.fetchCommissions({ from, to });
        const stored = this.app.affiliate.storeApiRows(ex, rows, { from, to });
        const batch = this.app.affiliate.buildBatch(ex.id, { from, to });
        out.push({ exchange: ex.slug, ...stored, skipped: skipped?.length || 0, batch_id: batch.id });
        this.app.notifier.admin(`Lô crypto ${ex.name} ${from}~${to}: ${batch.users} khách, ${batch.backcom_cents / 100} USDT chờ duyệt`);
      } catch (e) {
        out.push({ exchange: ex.slug, error: e.message });
      }
    }
    return { from, to, exchanges: out };
  }

  async uidAutocheck() {
    const db = this.app.db;
    const rows = db.prepare(`SELECT ue.id, ue.uid, e.slug FROM user_exchanges ue JOIN exchanges e ON e.id = ue.exchange_id
      WHERE ue.status = 'pending' AND (ue.auto_check IS NULL) ORDER BY ue.id LIMIT 50`).all().filter((r) => !this.app.venues || this.app.venues.has(r.slug));
    let checked = 0;
    for (const r of rows) {
      const a = this.app.integrations.forExchange(r.slug);
      if (!a || !a.checkUid) continue;
      try {
        const res = await a.checkUid(r.uid);
        const { raw, ...summary } = res;
        db.prepare('UPDATE user_exchanges SET auto_check = ?, updated_at = ? WHERE id = ?').run(JSON.stringify({ ...summary, checked_at: iso(this.app.now()) }), this.app.now(), r.id);
        checked++;
      } catch (e) {
        db.prepare('UPDATE user_exchanges SET auto_check = ? WHERE id = ?').run(JSON.stringify({ error: e.message, checked_at: iso(this.app.now()) }), r.id);
      }
    }
    return { checked };
  }

  cleanup() {
    const db = this.app.db;
    const t = this.app.now();
    const drafts = db.prepare('DELETE FROM withdraw_drafts WHERE expires_at < ? AND transaction_id IS NULL').run(t - 86_400_000).changes;
    const reviews = db.prepare(`UPDATE wallet_reviews SET status = 'expired', updated_at = ? WHERE status = 'awaiting_video' AND created_at < ?`).run(t, t - 7 * 86_400_000).changes;
    return { drafts, reviews };
  }
}
