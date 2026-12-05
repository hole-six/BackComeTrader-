// Partner-report inbox: XM / Vantage commission exports arrive by e-mail -> previewed with the manual importer -> the
// owner confirms (same e-mailed root code as Admin → Affiliate Import). docs/KEYS.md §5.6.
//
// Neither XM nor Vantage has a reporting API (docs/research/broker-apis/XM-VANTAGE.md), so the export file is the source.
// The owner (or a partner manager's scheduled report, if the broker agrees to send one) mails the .xlsx / .csv to a
// dedicated mailbox (a separate Gmail with IMAP + an app password). Every 15 minutes, when configured:
//   poll()     IMAP: mail of the last 14 days not processed yet (UIDVALIDITY:UID, so opening it in Gmail first is fine) -> MIME -> spreadsheet attachments (also inside mail forwarded
//              "as attachment"). Sender must be allowed (REPORT_INBOX_ALLOWED_FROM, default: owner + admin e-mails + the
//              brokers' domains) and must not fail SPF/DKIM/DMARC (Authentication-Results). Broker from the subject tag
//              [XM] / [Vantage], else filename / sender; period from the subject, else the filename (YYYY-MM-DD).
//              Each file is stored (report_inbox_items, sha256-unique) with a dry-run preview (Affiliate.preview: nothing
//              written) and the owner is told: Telegram + e-mail with rows, matched customers and the USDT to credit.
//   import()   only through Admin: POST /api/admin/affiliate/import-code with the item's `bound` (e-mailed code), then
//              POST /api/admin/partner/inbox/:id/import {email_code}: the code is bound to exchange, period, file SHA-256,
//              rows and amount exactly like a manual import, and Affiliate.import writes with the same idempotency key
//              aff:{exchange}:{uid}:{from}:{to}. A file already imported (same SHA-256) is refused.
// Nothing is ever credited without the owner's code. The mailbox password never leaves this module (scrubbed errors).
import { createHash } from 'node:crypto';
import { HttpError } from '../lib/http.mjs';
import { iso } from '../lib/api.mjs';
import { num, fmt } from '../lib/money.mjs';
import { readSheet } from '../lib/tabular.mjs';
import { ImapClient, imapDate, scrubImap } from '../lib/imap.mjs';
import { parseMessage, authVerdict } from '../lib/mime.mjs';
import { BROKERS, detectBroker, detectPeriod } from './partner-brokers.mjs';
import { OWNER_EMAIL } from '../lib/roles.mjs';

export const STATE = 'partner.inbox.state';
const SHEET_RE = /\.(xlsx|xls|csv|tsv)$/i;
const SHEET_TYPES = /^(text\/csv|text\/tab-separated-values|application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|application\/vnd\.ms-excel)$/i;
const MAX_FILE = 10 * 1024 * 1024;
const MAX_MAIL = 25 * 1024 * 1024;
const DAY = 86_400_000;

/** Backoff after `fails` consecutive failures: 15 min, 30 min, 1 h ... 6 h. */
export const backoffMs = (fails) => Math.min(6 * 3_600_000, 15 * 60_000 * 2 ** Math.max(0, fails - 1));

export class ReportInbox {
  constructor(app, { imapFactory = null } = {}) {
    this.app = app;
    this.db = app.db;
    const env = app.config.env || {};
    this.cfg = {
      host: String(env.REPORT_INBOX_HOST || 'imap.gmail.com').trim(),
      port: Number(env.REPORT_INBOX_PORT || 993),
      user: String(env.REPORT_INBOX_USER || '').trim(),
      pass: String(env.REPORT_INBOX_APP_PASSWORD || '').replace(/\s+/g, ''),
      box: String(env.REPORT_INBOX_FOLDER || 'INBOX').trim(),
    };
    const extra = String(env.REPORT_INBOX_ALLOWED_FROM || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    this.allowed = [...new Set([OWNER_EMAIL, ...(app.config.adminEmails || []), ...extra,
      ...Object.values(BROKERS).flatMap((b) => b.senders.map((d) => '@' + d))].map((s) => String(s || '').toLowerCase()).filter(Boolean))];
    this.imapFactory = imapFactory || ((o) => new ImapClient(o));
    this.running = null;
    this.db.exec(`CREATE TABLE IF NOT EXISTS report_inbox_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      broker TEXT,
      exchange_id INTEGER REFERENCES exchanges(id),
      message_id TEXT,
      mail_uid INTEGER,
      sender TEXT,
      subject TEXT,
      auth TEXT,
      filename TEXT,
      sha256 TEXT NOT NULL UNIQUE,
      file BLOB,
      period_from TEXT,
      period_to TEXT,
      status TEXT NOT NULL,
      summary TEXT,
      note TEXT,
      import_id INTEGER,
      received_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL)`);
    this.db.exec('CREATE INDEX IF NOT EXISTS report_inbox_status ON report_inbox_items(status, received_at)');
    this.db.exec('CREATE TABLE IF NOT EXISTS report_inbox_seen (mail_key TEXT PRIMARY KEY, done_at INTEGER NOT NULL)');
  }

  markDone(key, t) {
    this.db.prepare('INSERT OR IGNORE INTO report_inbox_seen (mail_key, done_at) VALUES (?,?)').run(key, t);
    this.db.prepare('DELETE FROM report_inbox_seen WHERE done_at < ?').run(t - 60 * DAY); // older than the 14-day search window
  }

  get configured() { return Boolean(this.cfg.user && this.cfg.pass.length >= 8 && this.cfg.host); }

  clean(e) { return scrubImap(String(e?.message || e), this.cfg.pass).slice(0, 300); }

  state() { const v = this.app.settings.get(STATE); return v && typeof v === 'object' ? v : {}; }
  saveState(patch) { this.app.settings.set(STATE, { ...this.state(), ...patch }); }

  /** Job gate: every 15 min, backoff after failures. */
  due(t, last) {
    const s = this.state();
    if (s.next_after && t < Date.parse(s.next_after)) return false;
    return !last || t - last >= 15 * 60_000;
  }

  senderAllowed(addr) {
    const a = String(addr || '').toLowerCase();
    if (!a.includes('@')) return false;
    const d = a.split('@')[1];
    return this.allowed.some((x) => (x.startsWith('@') ? d === x.slice(1) || d.endsWith('.' + x.slice(1)) : a === x));
  }

  exchangeFor(broker) { return broker ? this.db.prepare('SELECT * FROM exchanges WHERE slug = ?').get(broker) || null : null; }

  /** Job body. Returns a summary; errors are stored in the state (scrubbed), never thrown. */
  async poll({ max = 25 } = {}) {
    if (!this.configured) return { skipped: 'not_configured' };
    if (this.running) return this.running;
    this.running = this.pollOnce({ max }).finally(() => { this.running = null; });
    return this.running;
  }

  async pollOnce({ max }) {
    const t = this.app.now();
    const out = { mails: 0, files: 0, new_items: 0, duplicates: 0, ignored: 0, errors: 0 };
    const imap = this.imapFactory({ host: this.cfg.host, port: this.cfg.port });
    try {
      await imap.open();
      await imap.login(this.cfg.user, this.cfg.pass);
      const sel = await imap.select(this.cfg.box);
      // every mail of the last 14 days not processed yet (by UIDVALIDITY:UID): reading a report in Gmail first
      // (which marks it \Seen) does not hide it from the server
      const done = this.db.prepare('SELECT 1 FROM report_inbox_seen WHERE mail_key = ?');
      const uids = (await imap.search(`SINCE ${imapDate(t - 14 * DAY)}`)).filter((u) => !done.get(`${this.cfg.box}:${sel.uidvalidity}:${u}`)).slice(0, max);
      for (const uid of uids) {
        out.mails++;
        const key = `${this.cfg.box}:${sel.uidvalidity}:${uid}`;
        try {
          const size = await imap.size(uid);
          if (size && size > MAX_MAIL) { out.ignored++; this.app.log?.warn?.(`[report-inbox] mail ${uid} too large (${size} bytes): skipped`); this.markDone(key, t); await imap.markSeen(uid); continue; }
          const raw = await imap.fetchRaw(uid);
          if (!raw) continue;
          const r = this.ingest(raw, { uid });
          out.files += r.files; out.new_items += r.created.length; out.duplicates += r.duplicates; out.ignored += r.ignored ? 1 : 0;
          this.markDone(key, t);
          await imap.markSeen(uid);
          for (const id of r.created) this.notifyOwner(id);
        } catch (e) {
          out.errors++;
          this.app.log?.warn?.('[report-inbox] mail', uid, this.clean(e));
        }
      }
      this.saveState({ last_poll: { at: iso(t), ...out }, fails: 0, next_after: null, last_error: null });
    } catch (e) {
      const fails = (this.state().fails || 0) + 1;
      const msg = this.clean(e);
      this.saveState({ last_poll: { at: iso(t), error: msg }, fails, last_error: msg, next_after: iso(t + backoffMs(fails)) });
      if (fails === 1 || e.auth) this.app.notifier.admin(`Hộp thư báo cáo XM/Vantage: không đọc được (${msg}). Thử lại sau ${Math.round(backoffMs(fails) / 60_000)} phút.`);
      out.error = msg;
    } finally {
      await imap.logout();
    }
    return out;
  }

  /** One raw message -> stored items. Pure apart from DB writes (tests call it directly). */
  ingest(raw, { uid = null } = {}) {
    const m = parseMessage(raw);
    const res = { files: 0, created: [], duplicates: 0, ignored: null };
    const auth = authVerdict(m.authResults);
    const files = m.attachments.filter((p) => SHEET_RE.test(p.filename || '') || SHEET_TYPES.test(p.contentType));
    if (!files.length) { res.ignored = 'no_spreadsheet'; return res; }
    const sender = m.fromAddress;
    const forwardedFrom = m.forwarded.map((f) => f.from).filter(Boolean);
    const t = this.app.now();
    const reject = !this.senderAllowed(sender) ? 'sender_not_allowed' : auth === 'fail' ? 'sender_auth_failed' : null;
    for (const f of files) {
      res.files++;
      const sha = createHash('sha256').update(f.data).digest('hex');
      if (this.db.prepare('SELECT 1 FROM report_inbox_items WHERE sha256 = ?').get(sha)) { res.duplicates++; continue; }
      const broker = detectBroker({ subject: m.subject, filename: f.filename, fromAddress: sender, forwardedFrom, text: m.text });
      const period = detectPeriod(m.subject, f.filename, ...m.forwarded.map((x) => x.subject));
      const exchange = this.exchangeFor(broker);
      let status = 'preview', note = null, summary = null, keep = f.data;
      if (reject) { status = 'rejected'; note = reject; keep = null; }
      else if (f.data.length > MAX_FILE) { status = 'error'; note = 'file_too_large'; keep = null; }
      else if (!exchange) { status = 'needs_broker'; note = 'broker_not_detected'; }
      else if (!period) { status = 'needs_period'; note = 'period_not_detected'; }
      if (status === 'preview') {
        try { summary = this.summarize(this.previewOf({ exchange, file: { filename: f.filename, data: f.data }, period })); }
        catch (e) { status = 'error'; note = String(e.message || e).slice(0, 120); }
      }
      const id = Number(this.db.prepare(`INSERT INTO report_inbox_items (broker, exchange_id, message_id, mail_uid, sender, subject, auth, filename, sha256, file, period_from, period_to,
        status, summary, note, received_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(broker, exchange?.id ?? null, m.messageId ? m.messageId.slice(0, 300) : null, uid,
        sender || null, (m.subject || '').slice(0, 300), auth, (f.filename || 'report').slice(0, 200), reject ? `${sha}#rejected#${t}#${res.files}#${uid ?? ''}` : sha, keep, period?.from ?? null, period?.to ?? null,
        status, summary ? JSON.stringify(summary) : null, note, t, t).lastInsertRowid);
      if (status !== 'rejected') res.created.push(id);
      else this.app.log?.warn?.(`[report-inbox] ${reject}: ${sender}`);
    }
    return res;
  }

  previewOf({ exchange, file, period }) {
    const sheet = readSheet(file);
    return this.app.affiliate.preview({ exchangeId: exchange.id, sheet, from: period.from, to: period.to, fileData: file.data });
  }

  summarize(pv) {
    const t = pv.totals;
    return { rows: t.rows, valid: t.valid, issues: t.issues, cashback: t.cashback, cashback_cents: t.cashback_cents, fee_profit: num(t.fee_profit_cents),
      no_user: pv.rows.filter((r) => r.status === 'no_user').length, duplicate_period: pv.rows.filter((r) => r.status === 'duplicate_period').length };
  }

  item(id) { return this.db.prepare('SELECT * FROM report_inbox_items WHERE id = ?').get(id) || null; }

  shape(r, { preview = null } = {}) {
    let summary = null;
    try { summary = r.summary ? JSON.parse(r.summary) : null; } catch { /* ignore */ }
    return { id: r.id, broker: r.broker, exchange_id: r.exchange_id, sender: r.sender, subject: r.subject, auth: r.auth, filename: r.filename, sha256: r.sha256,
      period_from: r.period_from, period_to: r.period_to, status: r.status, note: r.note, summary, import_id: r.import_id, has_file: r.file !== null && r.file !== undefined,
      received_at: iso(r.received_at), updated_at: iso(r.updated_at), ...(preview ? { preview } : {}) };
  }

  list({ status = null, limit = 100 } = {}) {
    const rows = this.db.prepare(`SELECT id, broker, exchange_id, sender, subject, auth, filename, sha256, NULL AS file, (file IS NOT NULL) AS has_blob, period_from, period_to, status, summary, note,
      import_id, received_at, updated_at FROM report_inbox_items ${status ? 'WHERE status = ?' : ''} ORDER BY received_at DESC, id DESC LIMIT ?`).all(...(status ? [status, limit] : [limit]));
    return rows.map((r) => ({ ...this.shape(r), has_file: Boolean(r.has_blob) }));
  }

  /** Resolve the item + overrides (admin may fix broker / period) into what preview and import need. */
  resolve(id, { exchangeId = null, from = null, to = null } = {}) {
    const r = this.item(id);
    if (!r) throw new HttpError(404, 'not_found');
    if (!r.file) throw new HttpError(409, 'no_file', { data: { status: r.status } });
    if (r.status === 'imported') throw new HttpError(409, 'already_imported', { data: { import_id: r.import_id } });
    if (r.status === 'dismissed') throw new HttpError(409, 'dismissed');
    const exchange = exchangeId ? this.db.prepare('SELECT * FROM exchanges WHERE id = ?').get(exchangeId) : r.exchange_id ? this.db.prepare('SELECT * FROM exchanges WHERE id = ?').get(r.exchange_id) : null;
    if (!exchange) throw new HttpError(422, 'validation_failed', { errors: { exchange_id: ['required'] } });
    const period = { from: from || r.period_from, to: to || r.period_to };
    if (!period.from || !period.to) throw new HttpError(422, 'validation_failed', { errors: { import_time_from: ['required'] } });
    // a file already imported by hand (same bytes) must not be imported again from the inbox
    const done = this.db.prepare('SELECT id FROM affiliate_imports WHERE file_sha256 = ? AND exchange_id = ? AND imported > 0 LIMIT 1').get(r.sha256, exchange.id);
    if (done) throw new HttpError(409, 'already_imported', { data: { import_id: done.id } });
    return { row: r, exchange, period, file: { filename: r.filename, data: Buffer.from(r.file) } };
  }

  /** Fresh dry-run preview (what an import would credit now) + the bound for the root code. */
  preview(id, overrides = {}) {
    const x = this.resolve(id, overrides);
    const pv = this.previewOf(x);
    const changed = (overrides.exchangeId && overrides.exchangeId !== x.row.exchange_id) || (overrides.from && overrides.from !== x.row.period_from) || (overrides.to && overrides.to !== x.row.period_to);
    if (changed || ['needs_period', 'needs_broker', 'error'].includes(x.row.status)) {
      this.db.prepare(`UPDATE report_inbox_items SET exchange_id = ?, broker = ?, period_from = ?, period_to = ?, status = 'preview', note = NULL, summary = ?, updated_at = ? WHERE id = ?`)
        .run(x.exchange.id, x.exchange.slug, x.period.from, x.period.to, JSON.stringify(this.summarize(pv)), this.app.now(), id);
    }
    return { item: this.shape(this.item(id)), ...pv };
  }

  /** Import after the caller consumed the root code against preview(id).bound. */
  import(id, { actor, overrides = {} }) {
    const x = this.resolve(id, overrides);
    const sheet = readSheet(x.file);
    const result = this.app.affiliate.import({ exchangeId: x.exchange.id, sheet, from: x.period.from, to: x.period.to, fileData: x.file.data,
      filename: `inbox#${id} ${x.file.filename}`.slice(0, 200), actor });
    this.db.prepare(`UPDATE report_inbox_items SET status = 'imported', import_id = ?, updated_at = ? WHERE id = ?`).run(result.import_id, this.app.now(), id);
    return result;
  }

  dismiss(id) {
    const r = this.item(id);
    if (!r) throw new HttpError(404, 'not_found');
    if (r.status === 'imported') throw new HttpError(409, 'already_imported');
    this.db.prepare(`UPDATE report_inbox_items SET status = 'dismissed', file = NULL, updated_at = ? WHERE id = ?`).run(this.app.now(), id);
  }

  notifyOwner(id) {
    const r = this.item(id);
    if (!r) return;
    const s = r.summary ? JSON.parse(r.summary) : null;
    const name = r.broker ? BROKERS[r.broker]?.name || r.broker : '?';
    const url = `${this.app.config.appOrigin}/admin/affiliate-import?inbox=${r.id}`;
    const what = r.status === 'preview' && s
      ? `${s.rows} dòng, ${s.valid} khớp khách, cộng ${fmt(s.cashback_cents)} USDT (${s.no_user} TK chưa có khách, ${s.duplicate_period} trùng kỳ)`
      : r.status === 'needs_period' ? 'chưa rõ kỳ báo cáo: chọn kỳ trong Admin' : r.status === 'needs_broker' ? 'chưa rõ sàn: chọn sàn trong Admin' : `lỗi: ${r.note || '?'}`;
    const text = `Báo cáo ${name} ${r.period_from || '?'} ~ ${r.period_to || '?'} (${r.filename}) vừa tới hộp thư: ${what}. Chế độ thử, chưa cộng tiền. Xác nhận: ${url}`;
    this.app.notifier.admin(text);
    this.app.notifier.ownerMail(`[BackComTrader] Báo cáo ${name} chờ xác nhận`, text, { ctaUrl: url, ctaLabel: 'Xem và xác nhận' });
  }

  status() {
    const counts = Object.fromEntries(this.db.prepare('SELECT status, COUNT(*) AS n FROM report_inbox_items GROUP BY status').all().map((r) => [r.status, r.n]));
    const s = this.state();
    return { configured: this.configured, host: this.cfg.host, mailbox: this.cfg.user ? this.cfg.user.replace(/^(.{2}).*(@.*)$/, '$1…$2') : null,
      allowed_senders: this.allowed, counts, last_poll: s.last_poll || null, last_error: s.last_error || null, next_after: s.next_after || null };
  }
}
