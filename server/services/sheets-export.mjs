// Google Sheets report (owner 2026-12-11): registered users, each broker's customer and IB links, users not connected
// yet, and who referred whom, kept in the owner's spreadsheet automatically: the job sheets_export looks every minute and
// rewrites the tabs only when something changed (otherwise it just stamps the "checked at" time), styled like a Google
// Sheets table. "Đồng bộ ngay" in the admin forces a full rewrite and restyle.
// The service-account key is uploaded once in Admin > Integrations (root only) and stored sealed with a key derived from
// SESSION_SECRET; it is never returned, logged or written in a tab.
import { createHash } from 'node:crypto';
import { seal, unseal } from '../lib/crypto.mjs';
import { createSheetsClient, parseServiceAccount, sheetIdFrom, SheetsError } from '../integrations/google-sheets.mjs';

const KEY = 'sheets.sa';            // {sealed}
const CONF = 'sheets.export';       // {spreadsheet_id, enabled}
const STATE = 'sheets.state';       // {last_at, checked_at, last_error, rows, tabs, hash, shapes, look}
export const DEFAULT_SHEET_ID = '1e0vjDG_A-gupr9sD_6WPvKXBGWaDJPU_G5ar0i3XbzI'; // the owner's sheet (2026-12-11)
export const EVERY_MS = 60_000;
const FULL_MS = 15 * 60_000;        // rewrite everything at least this often (a tab the owner deleted comes back)
const LOOK = 3;                     // bump when the styling changes, so every tab is styled again once
const TIME_CELL = ['Tổng quan', 'B2'];
const RETIRED_TABS = ['Vantage']; // one Vantage tab until 2026-12-11, now 'Vantage - Khách' and 'Vantage - IB'
const COLORS = { exness: '#F4B400', xm: '#D93025', vantage: '#1A73E8' };

const STATUS = { approved: 'Đã duyệt', pending: 'Chờ duyệt', rejected: 'Từ chối', inactive: 'Đã gỡ' };
const RANK = { approved: 4, pending: 3, rejected: 2, inactive: 1 };
const usd = (cents) => Math.round(Number(cents || 0)) / 100;

/** dd/mm/yyyy HH:MM in Vietnam time, '' for nothing. */
export function vnTime(ms) {
  if (!ms) return '';
  const d = new Date(Number(ms) + 7 * 3_600_000);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
const json = (s) => { try { return JSON.parse(s || '{}') || {}; } catch { return {}; } };

export class SheetsExport {
  constructor(app, { fetchImpl = null } = {}) {
    this.app = app;
    this.db = app.db;
    this.fetchImpl = fetchImpl || app.fetchImpl || globalThis.fetch;
    this.client = null;
  }

  sa() {
    const v = this.app.settings.get(KEY);
    if (!v?.sealed) return null;
    const sa = unseal(this.app.keys.sheets, v.sealed);
    return sa?.client_email ? sa : null;
  }
  conf() { const c = this.app.settings.get(CONF); return { spreadsheet_id: DEFAULT_SHEET_ID, enabled: true, ...(c && typeof c === 'object' ? c : {}) }; }
  state() { const s = this.app.settings.get(STATE); return s && typeof s === 'object' ? s : {}; }
  get configured() { return Boolean(this.sa() && this.conf().spreadsheet_id); }

  status() {
    const sa = this.sa(), c = this.conf(), s = this.state();
    return {
      configured: this.configured, enabled: c.enabled !== false, has_key: Boolean(sa), service_email: sa?.client_email || null,
      spreadsheet_id: c.spreadsheet_id || null, spreadsheet_url: c.spreadsheet_id ? `https://docs.google.com/spreadsheets/d/${c.spreadsheet_id}/edit` : null,
      every_minutes: EVERY_MS / 60_000, last_at: s.last_at || null, checked_at: s.checked_at || s.last_at || null, last_error: s.last_error || null, rows: s.rows ?? null, tabs: s.tabs ?? null,
    };
  }

  /** Store the uploaded key file (sealed). Returns the service-account e-mail to share the spreadsheet with. */
  setKey(text, actorId = null) {
    const sa = parseServiceAccount(text);
    this.app.settings.set(KEY, { sealed: seal(this.app.keys.sheets, sa), email: sa.client_email }, actorId);
    this.client = null;
    return sa.client_email;
  }
  clearKey(actorId = null) { this.app.settings.reset(KEY); this.client = null; this.app.settings.set(STATE, {}, actorId); }

  setConf({ spreadsheet, enabled }, actorId = null) {
    const c = this.conf();
    if (spreadsheet !== undefined) {
      const id = sheetIdFrom(spreadsheet);
      if (!id) throw new SheetsError('invalid spreadsheet link', { code: 'bad_sheet' });
      c.spreadsheet_id = id;
    }
    if (enabled !== undefined) c.enabled = Boolean(enabled);
    this.app.settings.set(CONF, c, actorId);
    return this.status();
  }

  sheets() {
    const sa = this.sa();
    if (!sa) throw new SheetsError('no service account key yet', { code: 'not_configured' });
    if (!this.client || this.client.email !== sa.client_email) this.client = createSheetsClient({ sa, fetchImpl: this.fetchImpl, now: this.app.now });
    return this.client;
  }

  /** Customer or IB, as far as the broker's own check tells (Exness partner code doitacsan, XM's IB program). */
  role(slug, link) {
    if (slug === 'exness') {
      const c = this.app.exness?.checkFor?.(link.id);
      const code = String(c?.partner_code || '').toLowerCase();
      return { role: code === 'doitacsan' ? 'IB' : 'Khách', code: c?.partner_code || '', check: !c ? '' : c.error ? 'Lỗi API' : !c.found ? 'Không thuộc mã của mình' : `Thuộc mã ${c.partner_code || '?'}` };
    }
    if (slug === 'xm') {
      const c = this.app.xm?.checkFor?.(link.id);
      return { role: c?.program === 'ib' ? 'IB' : 'Khách', code: c?.info?.campaign || '', check: !c ? '' : c.error ? 'Lỗi API / kiểm tay' : !c.found ? 'Không thuộc tài khoản của mình' : `Thuộc tài khoản ${c.program === 'ib' ? 'IB' : 'khách'}` };
    }
    return { role: 'Khách', code: link.ref_code || '', check: '' };
  }

  /** Every tab as rows (header first). Read-only queries. */
  build() {
    const db = this.db;
    const brokers = db.prepare(`SELECT id, slug, name FROM exchanges WHERE broker_type = 'forex' AND status = 'active' ORDER BY order_id, id`).all()
      .filter((e) => !this.app.venues || this.app.venues.has({ slug: e.slug }));
    const users = db.prepare(`SELECT u.*, r.email AS ref_email, r.name AS ref_name,
        (SELECT COUNT(*) FROM users x WHERE x.referred_by = u.id) AS referred_count,
        (SELECT balance_cents FROM ledger_accounts la WHERE la.code = 'user:' || u.id || ':wallet') AS balance_cents,
        (SELECT COALESCE(SUM(amount_cents), 0) FROM transactions t WHERE t.user_id = u.id AND t.type = 'cashback' AND t.status IN ('approved','completed')) AS cashback_cents,
        (SELECT COALESCE(SUM(amount_cents), 0) FROM transactions t WHERE t.user_id = u.id AND t.type = 'referral_reward' AND t.status IN ('approved','completed')) AS referral_cents,
        (SELECT COALESCE(SUM(amount_cents), 0) FROM transactions t WHERE t.user_id = u.id AND t.type = 'withdraw' AND t.status = 'completed') AS withdrawn_cents
      FROM users u LEFT JOIN users r ON r.id = u.referred_by ORDER BY u.created_at DESC`).all();
    const links = db.prepare(`SELECT f.*, e.slug AS ex_slug, e.name AS ex_name FROM user_forex_exchanges f JOIN exchanges e ON e.id = f.exchange_id ORDER BY f.created_at DESC`).all();
    const byUser = new Map();
    for (const l of links) { if (!byUser.has(l.user_id)) byUser.set(l.user_id, []); byUser.get(l.user_id).push(l); }
    const userById = new Map(users.map((u) => [u.id, u]));
    const account = (l) => l.account_number || l.uid;
    const brokerCell = (u, slug) => {
      const mine = (byUser.get(u.id) || []).filter((l) => l.ex_slug === slug).sort((a, b) => RANK[b.status] - RANK[a.status]);
      if (!mine.length) return 'Chưa kết nối';
      const best = mine[0];
      const role = this.role(slug, best).role;
      return `${STATUS[best.status] || best.status} · ${role} · ${mine.filter((l) => l.status === best.status).map(account).join(', ')}`;
    };
    // trading in the last 30 days, per link (rebate sync runs: API, file import, report inbox)
    const since = this.app.now() - 30 * 86_400_000;
    const recent = new Map(db.prepare(`SELECT user_forex_exchange_id AS id, COALESCE(SUM(lots), 0) AS lots, COALESCE(SUM(rebate_cents), 0) AS cents, MAX(synced_at) AS last
      FROM forex_sync_runs WHERE synced_at >= ? GROUP BY user_forex_exchange_id`).all(since).map((r) => [r.id, r]));
    const lots30 = (l) => Math.round(Number(recent.get(l.id)?.lots || 0) * 100) / 100;
    const activity = (l) => (lots30(l) > 0 ? 'Đang giao dịch' : Number(l.trading_lots || 0) > 0 ? 'Ngừng giao dịch (30 ngày)' : l.status === 'approved' ? 'Chưa có giao dịch' : '');
    const brokerLots = (u, slug) => {
      const mine = (byUser.get(u.id) || []).filter((l) => l.ex_slug === slug && l.status === 'approved');
      if (!mine.length) return '';
      const n = Math.round(mine.reduce((s, l) => s + lots30(l), 0) * 100) / 100;
      return n > 0 ? n : 0;
    };
    // e-mail: what the person agreed to receive, the last mail that went out, failures (mail_outbox)
    const mail = new Map(db.prepare(`SELECT lower(to_addr) AS a, MAX(sent_at) AS last_at, SUM(status = 'failed') AS failed, COUNT(*) AS total FROM mail_outbox GROUP BY lower(to_addr)`).all().map((r) => [r.a, r]));
    const lastSubject = new Map(db.prepare(`SELECT lower(m.to_addr) AS a, m.subject FROM mail_outbox m JOIN (SELECT lower(to_addr) AS a, MAX(sent_at) AS s FROM mail_outbox WHERE sent_at IS NOT NULL GROUP BY lower(to_addr)) x
      ON lower(m.to_addr) = x.a AND m.sent_at = x.s`).all().map((r) => [r.a, r.subject]));
    const cats = (u) => json(u.email_categories);
    const wants = (u, k) => (u.email_notifications && u.email_verified_at && cats(u)[k] !== false ? 'Có' : 'Không');
    const live = (u) => (byUser.get(u.id) || []).some((l) => l.status === 'approved');
    const waiting = (u) => (byUser.get(u.id) || []).some((l) => l.status === 'pending');
    const signupWith = (u) => (u.google_sub ? (u.password_hash ? 'Google + mật khẩu' : 'Google') : 'Email');

    const userHead = ['Mã người dùng', 'Họ tên', 'Email', 'Email đã xác minh', 'Số điện thoại', 'Zalo', 'Telegram', 'Facebook', 'Quốc gia', 'Đăng ký bằng', 'Ngày đăng ký', 'Đăng nhập gần nhất', 'Trạng thái tài khoản', 'Hạng',
      ...brokers.map((b) => b.name), ...brokers.map((b) => `${b.name}: lot 30 ngày`), 'Số sàn đã duyệt', 'Đang giao dịch (30 ngày)', 'Người giới thiệu', 'Số người đã giới thiệu',
      'Hoàn phí đã cộng (USD)', 'Thưởng giới thiệu (USD)', 'Đã rút (USD)', 'Số dư ví (USD)',
      'Nhận email (tổng)', 'Email khuyến mãi', 'Email báo cáo tháng', 'Email hoạt động', 'Email gần nhất đã gửi', 'Tiêu đề email gần nhất', 'Email gửi lỗi', 'Đã liên kết bot Telegram', 'Bảo mật 2 lớp'];
    const userRows = users.map((u) => [
      u.uid, u.name || [u.first_name, u.last_name].filter(Boolean).join(' '), u.email, u.email_verified_at ? 'Có' : 'Chưa', u.phone || '', u.zalo || '', u.telegram_username ? '@' + String(u.telegram_username).replace(/^@/, '') : '', u.facebook || '', u.country || '',
      signupWith(u), vnTime(u.created_at), vnTime(u.last_login_at), u.status === 'active' ? 'Hoạt động' : u.status, u.tier || '',
      ...brokers.map((b) => brokerCell(u, b.slug)), ...brokers.map((b) => brokerLots(u, b.slug)),
      new Set((byUser.get(u.id) || []).filter((l) => l.status === 'approved').map((l) => l.ex_slug)).size,
      (byUser.get(u.id) || []).some((l) => l.status === 'approved' && lots30(l) > 0) ? 'Có' : 'Không',
      u.ref_email ? `${u.ref_name || ''} <${u.ref_email}>`.trim() : '', u.referred_count || 0,
      usd(u.cashback_cents), usd(u.referral_cents), usd(u.withdrawn_cents), usd(u.balance_cents),
      u.email_notifications ? 'Có' : 'Không', wants(u, 'promotions'), wants(u, 'monthly_report'), wants(u, 'activity'),
      vnTime(mail.get(String(u.email).toLowerCase())?.last_at), lastSubject.get(String(u.email).toLowerCase()) || '', Number(mail.get(String(u.email).toLowerCase())?.failed || 0),
      u.telegram_id ? 'Có' : 'Chưa', u.two_factor_enabled ? 'Bật' : 'Tắt',
    ]);

    const linkHead = ['Mã liên kết', 'Họ tên', 'Email web', 'Số điện thoại', 'Zalo', 'Tài khoản sàn', 'Email trên sàn', 'Email sàn đã xác minh', 'Vai trò', 'Mã / chương trình', 'Kết quả kiểm API', 'Trạng thái', 'Lý do từ chối', 'Ngày gửi', 'Ngày duyệt', 'Hoạt động', 'Lot 30 ngày', 'Hoàn phí 30 ngày (USD)', 'Lot (tổng)', 'Khối lượng', 'Hoàn phí (USD, tổng)', 'Đồng bộ gần nhất', 'Người giới thiệu'];
    const linkRow = (l, r) => {
      const u = userById.get(l.user_id) || {};
      const cd = json(l.connection_data);
      return [l.id, u.name || '', u.email || '', u.phone || '', u.zalo || '', account(l), cd.email || (String(l.uid).includes('@') ? l.uid : ''), l.email_verified_at ? 'Có' : (cd.email || String(l.uid).includes('@') ? 'Chưa' : ''),
        r.role, r.code, r.check, STATUS[l.status] || l.status, l.reject_reason || '', vnTime(l.created_at), vnTime(l.decided_at),
        activity(l), lots30(l), usd(recent.get(l.id)?.cents), Number(l.trading_lots || 0), Number(l.trading_volume || 0), usd(l.rebate_earned_cents), vnTime(l.last_sync_at), u.ref_email || ''];
    };
    // Vantage has one link for customers and IBs: its IBs are the IB registrations sent from the app (Bot EA page,
    // code backcomtrader) and checked by an admin in the Vantage partner portal.
    let ibRequests = [];
    try { ibRequests = db.prepare(`SELECT * FROM bot_ea_ib_requests ORDER BY id DESC`).all(); } catch { /* table not created yet */ }
    const ibHead = ['Mã yêu cầu', 'Họ tên', 'Email web', 'Số điện thoại', 'Zalo', 'Telegram', 'Tài khoản / mã IB', 'Vai trò', 'Mã đối tác', 'Trạng thái', 'Lý do từ chối', 'Ghi chú của khách', 'Ngày gửi', 'Ngày duyệt', 'Người giới thiệu'];
    const ibRow = (r) => {
      const u = userById.get(r.user_id) || {};
      return [r.id, u.name || '', u.email || '', u.phone || '', u.zalo || '', u.telegram_username ? '@' + String(u.telegram_username).replace(/^@/, '') : '',
        r.ib_account, 'IB', 'backcomtrader', STATUS[r.status] || r.status, r.reject_reason || '', r.note || '', vnTime(r.created_at), vnTime(r.decided_at), u.ref_email || ''];
    };
    const brokerTabs = [];
    const counts = [];
    for (const b of brokers) {
      const mine = links.filter((l) => l.ex_slug === b.slug).map((l) => ({ l, r: this.role(b.slug, l) }));
      const color = COLORS[b.slug] || '#5B3D9E';
      const vantageIb = b.slug === 'vantage' ? ibRequests.filter((r) => r.broker === 'vantage') : [];
      brokerTabs.push({ title: `${b.name} - Khách`, color, frozenCols: 2, rows: [linkHead, ...mine.filter((x) => x.r.role !== 'IB').map((x) => linkRow(x.l, x.r))] });
      brokerTabs.push(b.slug === 'vantage'
        ? { title: `${b.name} - IB`, color, frozenCols: 2, rows: [ibHead, ...vantageIb.map(ibRow)] }
        : { title: `${b.name} - IB`, color, frozenCols: 2, rows: [linkHead, ...mine.filter((x) => x.r.role === 'IB').map((x) => linkRow(x.l, x.r))] });
      const n = (s) => mine.filter((x) => x.l.status === s).length;
      counts.push([b.name, n('approved'), n('pending'), n('rejected'), n('inactive'), mine.filter((x) => x.r.role === 'IB' && x.l.status === 'approved').length + vantageIb.filter((r) => r.status === 'approved').length,
        new Set(mine.filter((x) => x.l.status === 'approved').map((x) => x.l.user_id)).size,
        mine.filter((x) => x.l.status === 'approved' && lots30(x.l) > 0).length, Math.round(mine.reduce((s, x) => s + lots30(x.l), 0) * 100) / 100,
        usd(mine.reduce((s, x) => s + Number(x.l.rebate_earned_cents || 0), 0))]);
    }

    const notConnected = users.filter((u) => !live(u));
    const looseHead = ['Mã người dùng', 'Họ tên', 'Email', 'Email đã xác minh', 'Số điện thoại', 'Zalo', 'Telegram', 'Ngày đăng ký', 'Đăng nhập gần nhất', 'Tình trạng', 'Người giới thiệu'];
    const looseRows = notConnected.map((u) => [u.uid, u.name || '', u.email, u.email_verified_at ? 'Có' : 'Chưa', u.phone || '', u.zalo || '', u.telegram_username ? '@' + String(u.telegram_username).replace(/^@/, '') : '',
      vnTime(u.created_at), vnTime(u.last_login_at),
      waiting(u) ? `Đang chờ duyệt: ${(byUser.get(u.id) || []).filter((l) => l.status === 'pending').map((l) => `${l.ex_name} ${account(l)}`).join(', ')}` : (byUser.get(u.id) || []).some((l) => l.status === 'rejected') ? 'Bị từ chối, chưa gửi lại' : 'Chưa gửi tài khoản sàn nào',
      u.ref_email || '']);

    const refHead = ['Người giới thiệu', 'Email người giới thiệu', 'Mã giới thiệu', 'Người được giới thiệu', 'Email người được giới thiệu', 'Số điện thoại', 'Ngày đăng ký', ...brokers.map((b) => b.name)];
    const refRows = users.filter((u) => u.referred_by).map((u) => {
      const r = userById.get(u.referred_by) || {};
      return [r.name || '', r.email || '', r.referral_code || '', u.name || '', u.email, u.phone || '', vnTime(u.created_at), ...brokers.map((b) => brokerCell(u, b.slug))];
    });

    const summary = [
      ['Mục', 'Số lượng'],
      ['Cập nhật lúc (giờ Việt Nam)', vnTime(this.app.now())],
      ['Người dùng đã đăng ký', users.length],
      ['Email đã xác minh', users.filter((u) => u.email_verified_at).length],
      ['Có ít nhất một sàn đã duyệt', users.length - notConnected.length],
      ['Chưa có sàn nào được duyệt', notConnected.length],
      ['Đang chờ duyệt', users.filter(waiting).length],
      ['Người dùng do người khác giới thiệu', refRows.length],
      ['Có giao dịch trong 30 ngày', users.filter((u) => (byUser.get(u.id) || []).some((l) => l.status === 'approved' && lots30(l) > 0)).length],
      ['Nhận email khuyến mãi', users.filter((u) => wants(u, 'promotions') === 'Có').length],
      ['Người có email gửi lỗi', users.filter((u) => Number(mail.get(String(u.email).toLowerCase())?.failed || 0) > 0).length],
      [],
      ['Sàn', 'Đã duyệt', 'Chờ duyệt', 'Từ chối', 'Đã gỡ', 'IB đã duyệt', 'Người dùng đã duyệt', 'Đang giao dịch (30 ngày)', 'Lot 30 ngày', 'Hoàn phí đã ghi (USD)'],
      ...counts,
    ];
    const brokerHeadAt = summary.length - counts.length - 1;
    return [
      { title: 'Tổng quan', color: '#5B3D9E', list: false, headerRows: [0, brokerHeadAt], labelRows: brokerHeadAt - 1, rows: summary },
      { title: 'Người dùng', color: '#1A73E8', frozenCols: 2, rows: [userHead, ...userRows] },
      ...brokerTabs,
      { title: 'Chưa kết nối', color: '#9AA0A6', frozenCols: 2, rows: [looseHead, ...looseRows] },
      { title: 'Ai giới thiệu ai', color: '#188038', rows: [refHead, ...refRows] },
    ];
  }

  /**
   * Bring the spreadsheet up to date. Unchanged data (ignoring the time cell) only stamps the time; changed data rewrites
   * the tabs and restyles the ones whose size changed. force (the admin button) rewrites and restyles everything.
   * Records the outcome; throws on failure.
   */
  async sync(actorId = null, { force = actorId !== null } = {}) {
    const c = this.conf();
    try {
      if (!c.spreadsheet_id) throw new SheetsError('no spreadsheet link yet', { code: 'not_configured' });
      const tabs = this.build();
      const s = this.state();
      const now = this.app.now(), iso = new Date(now).toISOString();
      const hash = createHash('sha256').update(JSON.stringify(tabs.map((t) => [t.title, t.rows.map((r, i) => (t.title === TIME_CELL[0] && i === 1 ? [r[0]] : r))]))).digest('hex');
      const shapes = Object.fromEntries(tabs.map((t) => [t.title, `${t.rows.length}x${Math.max(1, ...t.rows.map((r) => r.length))}`]));
      const fresh = s.last_at && now - Date.parse(s.last_at) < FULL_MS;
      if (!force && fresh && s.hash === hash && s.look === LOOK && !s.last_error) {
        await this.sheets().setCell(c.spreadsheet_id, TIME_CELL[0], TIME_CELL[1], vnTime(now));
        this.app.settings.set(STATE, { ...s, checked_at: iso }, actorId);
        return { tabs: s.tabs, rows: s.rows, changed: false, styled: 0 };
      }
      const restyle = force || s.look !== LOOK || !s.shapes ? null : new Set(tabs.filter((t) => s.shapes[t.title] !== shapes[t.title]).map((t) => t.title));
      const r = await this.sheets().writeTabs(c.spreadsheet_id, tabs, { restyle, retire: RETIRED_TABS });
      this.app.settings.set(STATE, { last_at: iso, checked_at: iso, last_error: null, rows: r.rows, tabs: r.tabs, hash, shapes, look: LOOK }, actorId);
      return { ...r, changed: true };
    } catch (e) {
      this.app.settings.set(STATE, { ...this.state(), last_error: String(e.message).replace(/-----BEGIN[\s\S]*?-----END[^-]*-----/g, '<key>').slice(0, 300), last_error_at: new Date(this.app.now()).toISOString() }, actorId);
      throw e;
    }
  }

  due(t, last) { return this.configured && this.conf().enabled !== false && (!last || t - last >= EVERY_MS - 5_000); }
}
