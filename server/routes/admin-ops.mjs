// Admin operations endpoints the /admin front-end reads (docs/research/admin-ui/API-CONTRACT.md):
//   GET /api/admin/notifications       header bell + sidebar counts, built from the pending queues
//   GET /api/admin/leads               one inbox over consult_leads + fb_leads
//   GET /api/admin/dashboard/forex     forex IB card (30 days of imported broker commission)
//   GET /api/admin/system/live         CPU / RAM / DB / queue tiles (polled every 3 s)
//   GET /api/admin/system/history      CPU / RAM samples kept in memory (5m | 1h | 24h | 7d)
//   GET /api/admin/analytics/ga        {error: 'not_configured'} (GA4 is not in backend v1; the dashboard shows its setup card)
// Plus the shared system snapshot used by GET /api/admin/system (admin-core.mjs).
import os from 'node:os';
import { statfsSync } from 'node:fs';
import { dirname } from 'node:path';
import { num } from '../lib/money.mjs';
import { ok } from '../lib/http.mjs';
import { sha256 } from '../lib/crypto.mjs';
import { requireAdmin, str, pageParams, pageInfo, likeClause, iso, json, DAY, MIN } from '../lib/api.mjs';
import { staffReadJoin, unreadForStaff } from '../lib/support.mjs';

const LEAD_STATUS = ['new', 'contacted', 'done', 'spam'];
const RANGES = { '5m': 5 * MIN, '1h': 60 * MIN, '24h': DAY, '7d': 7 * DAY };

/** CPU, RAM, disk and DB probes, shared by /system, /system/live and the history sampler. */
export function systemProbe(app) {
  if (!app._probe) {
    const cpuTimes = () => os.cpus().reduce((a, c) => { const t = c.times; a.idle += t.idle; a.total += t.user + t.nice + t.sys + t.idle + t.irq; return a; }, { idle: 0, total: 0 });
    let last = cpuTimes();
    let lastCpu = 0;
    const samples = []; // {t, cpu, ram}
    const probe = {
      cpu() {
        const now = cpuTimes();
        const dt = now.total - last.total;
        if (dt > 0) lastCpu = Math.max(0, Math.min(100, Math.round((1 - (now.idle - last.idle) / dt) * 100)));
        last = now;
        return lastCpu;
      },
      ramPct: () => Math.round((1 - os.freemem() / os.totalmem()) * 100),
      disk() {
        try {
          const dir = app.config.dbPath && app.config.dbPath !== ':memory:' ? dirname(app.config.dbPath) : process.cwd();
          const s = statfsSync(dir);
          const total = s.blocks * s.bsize;
          const free = s.bavail * s.bsize;
          return { pct: total ? Math.round((1 - free / total) * 100) : 0, free_gb: Math.round((free / 1073741824) * 10) / 10 };
        } catch { return { pct: 0, free_gb: null }; }
      },
      dbMs() {
        try { const t0 = performance.now(); app.db.prepare('SELECT 1').get(); return Math.round((performance.now() - t0) * 100) / 100; } catch { return null; }
      },
      sample() {
        const s = { t: app.now(), cpu: probe.cpu(), ram: probe.ramPct() };
        samples.push(s);
        const cut = app.now() - 7 * DAY;
        while (samples.length && samples[0].t < cut) samples.shift();
        return s;
      },
      samples,
    };
    probe.sample();
    const timer = setInterval(() => { try { probe.sample(); } catch { /* ignore */ } }, MIN);
    timer.unref?.();
    app._probe = probe;
  }
  return app._probe;
}

export function registerAdminOpsRoutes(route, app) {
  const { db } = app;
  const P = (s) => db.prepare(s);
  const probe = () => systemProbe(app);

  const queueState = () => {
    const t = app.now();
    const q = P(`SELECT SUM(status = 'queued') AS waiting, SUM(status = 'queued' AND created_at < ?) AS stuck, SUM(status = 'failed' AND created_at > ?) AS failed_24h FROM mail_outbox`).get(t - 30 * MIN, t - DAY);
    return { waiting: q.waiting || 0, stuck: q.stuck || 0, failed_24h: q.failed_24h || 0 };
  };

  // ---------------------------------------------------------------------------------------------- notifications
  route('GET', '/api/admin/notifications', (ctx) => {
    const me = requireAdmin(app, ctx, 'dashboard.read');
    const t = app.now();
    const wd = P(`SELECT COUNT(*) AS n, COALESCE(SUM(amount_cents),0) AS s FROM transactions WHERE type = 'withdraw' AND source = 'user' AND status = 'pending'`).get();
    const cb = P(`SELECT COUNT(*) AS n FROM crypto_payouts WHERE status = 'pending'`).get().n;
    const ue = P(`SELECT COUNT(*) AS n FROM user_exchanges WHERE status = 'pending'`).get().n;
    const fx = P(`SELECT COUNT(*) AS n FROM user_forex_exchanges WHERE status = 'pending'`).get().n;
    const wr = P(`SELECT COUNT(*) AS n FROM wallet_reviews WHERE status = 'pending'`).get().n;
    const tk = app.roles.can(me, 'tickets.read')
      ? P(`SELECT COUNT(*) AS n FROM tickets t ${staffReadJoin} WHERE ${unreadForStaff}`).get(me.id).n : 0;
    const leads = P(`SELECT COUNT(*) AS n FROM consult_leads WHERE status = 'new'`).get().n + P(`SELECT COUNT(*) AS n FROM fb_leads WHERE status = 'new'`).get().n;
    const rh = P(`SELECT COUNT(*) AS n FROM reward_histories WHERE status = 'Pending'`).get().n;
    const be = app.botEa ? app.botEa.pendingCount() : 0;
    const jobs = P('SELECT COUNT(*) AS n FROM job_runs WHERE ok = 0 AND started_at > ?').get(t - DAY).n;
    const items = [];
    const counts = {};
    const add = (n, href, icon, tone, vi, en, text = '') => {
      if (!n) return;
      counts[href] = n;
      items.push({ title: ctx.req.headers['x-locale'] === 'en' ? en : vi, text, href, icon, tone, count: n });
    };
    add(wd.n, '/admin/requests', 'banknotes', 'warn', `${wd.n} lệnh rút chờ duyệt`, `${wd.n} withdrawals awaiting approval`, `${num(wd.s).toFixed(2)} USDT`);
    add(cb, '/admin/crypto-payouts', 'coins', 'warn', `${cb} đợt hoàn phí crypto chờ duyệt`, `${cb} crypto rebate batches to approve`);
    add(ue, '/admin/user-exchanges', 'link', 'info', `${ue} kết nối sàn crypto chờ duyệt`, `${ue} crypto links to review`);
    add(fx, '/admin/user-forex-exchanges', 'chart', 'info', `${fx} kết nối CFD chờ duyệt`, `${fx} CFD links to review`);
    add(wr, '/admin/wallet-reviews', 'shieldCheck', 'warn', `${wr} ví on-chain chờ duyệt`, `${wr} on-chain wallets to review`);
    add(tk, '/admin/tickets', 'lifebuoy', 'info', `${tk} cuộc trò chuyện có tin nhắn mới`, `${tk} conversations with new messages`);
    add(leads, '/admin/leads', 'inbox', 'info', `${leads} lead mới`, `${leads} new leads`);
    add(rh, '/admin/reward-histories', 'gift', 'info', `${rh} lượt đổi thưởng chờ giao`, `${rh} redemptions to deliver`);
    add(be, '/admin/bot-ea', 'sparkles', 'info', `${be} yêu cầu Bot EA chờ duyệt (IB / kích hoạt)`, `${be} Bot EA requests to review (IB / activation)`);
    add(jobs, '/admin/system', 'alert', 'err', `${jobs} job lỗi trong 24 giờ`, `${jobs} failed jobs in 24 h`);
    ok(ctx.res, { items, counts, total: items.reduce((a, x) => a + x.count, 0) });
  });

  // ---------------------------------------------------------------------------------------------- leads inbox
  route('GET', '/api/admin/leads', (ctx) => {
    requireAdmin(app, ctx, 'consult.read');
    const q = ctx.url.searchParams;
    const status = LEAD_STATUS.includes(q.get('status')) ? q.get('status') : null;
    const source = ['consult', 'fb'].includes(q.get('source')) ? q.get('source') : null;
    const s = str(q.get('search') || q.get('q'));
    const parts = [];
    const args = [];
    const part = (kind, sql, cols) => {
      const where = [];
      if (status) { where.push('l.status = ?'); args.push(status); }
      if (s) { const l = likeClause(cols.map((c) => 'l.' + c), s); where.push(l.sql); args.push(...l.args); }
      parts.push(`${sql}${where.length ? ' WHERE ' + where.join(' AND ') : ''}`);
    };
    if (source !== 'fb') {
      part('consult', `SELECT 'consult' AS source_kind, l.id, l.name, l.phone, l.email, l.telegram, l.zalo, l.exchange, l.page, NULL AS group_name, NULL AS answers, l.ip, l.app_user_id,
        l.status, l.note, l.handled_by, l.created_at FROM consult_leads l`, ['name', 'email', 'phone', 'telegram']);
    }
    if (source !== 'consult') {
      part('fb', `SELECT 'fb' AS source_kind, l.id, l.name, l.phone, NULL AS email, NULL AS telegram, NULL AS zalo, NULL AS exchange, NULL AS page, l.group_name, l.answers, NULL AS ip, l.app_user_id,
        l.status, l.note, l.handled_by, l.created_at FROM fb_leads l`, ['name', 'phone', 'answers', 'group_name']);
    }
    const union = parts.join(' UNION ALL ');
    const { page, perPage, offset } = pageParams(q, { perPage: 20 });
    const total = P(`SELECT COUNT(*) AS n FROM (${union})`).get(...args).n;
    const rows = P(`SELECT x.*, h.email AS handled_by_email FROM (${union}) x LEFT JOIN users h ON h.id = x.handled_by ORDER BY x.created_at DESC, x.id DESC LIMIT ? OFFSET ?`).all(...args, perPage, offset);
    const counts = Object.fromEntries(LEAD_STATUS.map((st) => [st, 0]));
    for (const t of ['consult_leads', 'fb_leads']) for (const r of P(`SELECT status, COUNT(*) AS n FROM ${t} GROUP BY status`).all()) counts[r.status] = (counts[r.status] || 0) + r.n;
    const leads = rows.map((l) => {
      const answers = json(l.answers, []);
      return {
        id: l.id, source_kind: l.source_kind, name: l.name, phone: l.phone, email: l.email, telegram: l.telegram, zalo: l.zalo,
        message: l.source_kind === 'fb' ? (Array.isArray(answers) ? answers.join(' · ') : '') : (l.exchange ? `Quan tâm sàn: ${l.exchange}` : ''),
        page: l.source_kind === 'fb' ? l.group_name : l.page, exchange: l.exchange, ip_hash10: l.ip ? sha256('ip:' + l.ip).slice(0, 10) : null,
        user_id: l.app_user_id ?? (l.email ? app.users.byEmail(l.email)?.id || null : null), status: l.status, note: l.note,
        handled_by: l.handled_by_email || null, created_at: iso(l.created_at),
      };
    });
    ok(ctx.res, { leads, counts, pagination: pageInfo(total, page, perPage, leads.length) });
  });

  // ---------------------------------------------------------------------------------------------- forex IB card
  route('GET', '/api/admin/dashboard/forex', (ctx) => {
    requireAdmin(app, ctx, 'dashboard.read');
    const t = app.now();
    const day = (ms) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
    const from = day(t - 30 * DAY), prevFrom = day(t - 60 * DAY);
    const rows = P(`SELECT e.name, a.period_to AS d, SUM(a.fee_profit_cents) AS c, SUM(a.lots) AS lots, COUNT(*) AS accts FROM affiliate_data a JOIN exchanges e ON e.id = a.exchange_id
      WHERE e.broker_type = 'forex' AND ${app.venues.sql('e.slug')} AND a.period_to >= ? GROUP BY e.id, a.period_to ORDER BY a.period_to`).all(from);
    const prev = P(`SELECT COALESCE(SUM(a.fee_profit_cents),0) AS c, COALESCE(SUM(a.lots),0) AS lots FROM affiliate_data a JOIN exchanges e ON e.id = a.exchange_id
      WHERE e.broker_type = 'forex' AND ${app.venues.sql('e.slug')} AND a.period_to >= ? AND a.period_to < ?`).get(prevFrom, from);
    const brokers = new Map();
    const series = new Map();
    for (const r of rows) {
      const b = brokers.get(r.name) || { name: r.name, rebate_cents: 0, lots: 0, trades: null, peak_accounts: 0, last_sync: null };
      b.rebate_cents += r.c; b.lots += r.lots; b.peak_accounts = Math.max(b.peak_accounts, r.accts);
      brokers.set(r.name, b);
      const s = series.get(r.d) || { date: r.d, by: {} };
      s.by[r.name] = (s.by[r.name] || 0) + r.c;
      series.set(r.d, s);
    }
    for (const b of brokers.values()) {
      b.lots = Math.round(b.lots * 100) / 100;
      const last = P(`SELECT MAX(i.created_at) AS t FROM affiliate_imports i JOIN exchanges e ON e.id = i.exchange_id WHERE e.name = ?`).get(b.name);
      b.last_sync = iso(last?.t);
    }
    const total = [...brokers.values()].reduce((a, b) => ({ c: a.c + b.rebate_cents, lots: a.lots + b.lots }), { c: 0, lots: 0 });
    const delta = (v, p) => (p ? Math.round(((v - p) / Math.abs(p)) * 100) : v ? 100 : 0);
    const top = P(`SELECT u.name, u.email, SUM(a.lots) AS lots, SUM(a.cashback_cents) AS c FROM affiliate_data a JOIN exchanges e ON e.id = a.exchange_id JOIN users u ON u.id = a.user_id
      WHERE e.broker_type = 'forex' AND a.period_to >= ? GROUP BY u.id ORDER BY lots DESC LIMIT 5`).all(from)
      .map((x) => ({ name: x.name, email: x.email, lots: Math.round(x.lots * 100) / 100, rebate_cents: x.c }));
    ok(ctx.res, {
      brokers: [...brokers.values()].sort((a, b) => b.rebate_cents - a.rebate_cents),
      series: [...series.values()],
      totals: { rebate_cents: total.c, rebate: num(total.c), rebate_delta: delta(total.c, prev.c), lots: Math.round(total.lots * 100) / 100, lots_delta: delta(total.lots, prev.lots) },
      top,
    });
  });

  // GA4 is not part of backend v1 (ADM-95): answer 200 with an error marker so the dashboard shows its setup card.
  route('GET', '/api/admin/analytics/ga', (ctx) => {
    requireAdmin(app, ctx, 'dashboard.read');
    ok(ctx.res, { error: 'not_configured', configured: false, keys: ['GA4_PROPERTY_ID', 'GA_SERVICE_ACCOUNT_FILE'] });
  });

  // ---------------------------------------------------------------------------------------------- system live / history
  route('GET', '/api/admin/system/live', (ctx) => {
    requireAdmin(app, ctx, 'system.read');
    const p = probe();
    const s = p.sample();
    const disk = p.disk();
    const q = queueState();
    ok(ctx.res, {
      at: iso(s.t), cpu: s.cpu, load: Math.round(os.loadavg()[0] * 100) / 100, cores: os.cpus().length,
      ram_pct: s.ram, ram_app_mb: Math.round(process.memoryUsage().rss / 1048576),
      net_in: null, net_out: null, db_ms: p.dbMs(),
      queue: { waiting: q.waiting, stuck: q.stuck, disk_pct: disk.pct },
    });
  });
  route('GET', '/api/admin/system/history', (ctx) => {
    requireAdmin(app, ctx, 'system.read');
    const range = RANGES[ctx.url.searchParams.get('range')] ? ctx.url.searchParams.get('range') : '1h';
    const cut = app.now() - RANGES[range];
    const pts = probe().samples.filter((x) => x.t >= cut);
    // At most ~60 bars: average consecutive samples into buckets.
    const size = Math.max(1, Math.ceil(pts.length / 60));
    const points = [];
    for (let i = 0; i < pts.length; i += size) {
      const g = pts.slice(i, i + size);
      points.push({ t: iso(g[g.length - 1].t), cpu: Math.round(g.reduce((a, x) => a + x.cpu, 0) / g.length), ram: Math.round(g.reduce((a, x) => a + x.ram, 0) / g.length) });
    }
    ok(ctx.res, { range, points, sampled_every_s: 60, note: 'in-memory samples since the last restart' });
  });

  /** Extra fields for GET /api/admin/system (the UI's server card, status strip and exchange tables). */
  app.systemExtras = () => {
    const p = probe();
    const disk = p.disk();
    const q = queueState();
    const t = app.now();
    const failedJob = P('SELECT job, started_at, error FROM job_runs WHERE ok = 0 ORDER BY id DESC LIMIT 1').get();
    const failedMail = P(`SELECT template, created_at, last_error FROM mail_outbox WHERE status = 'failed' ORDER BY id DESC LIMIT 1`).get();
    const failedLast = failedJob ? { job: failedJob.job, at: iso(failedJob.started_at), error: failedJob.error }
      : failedMail ? { job: 'mail:' + (failedMail.template || 'message'), at: iso(failedMail.created_at), error: failedMail.last_error } : null;
    const integ = app.integrations.status(app.config, app.mailer, app.venues);
    const exStatus = new Map((integ.exchanges || []).map((x) => [x.exchange, x]));
    const exchanges = P(`SELECT e.id, e.name, e.slug, e.status, (SELECT COUNT(DISTINCT user_id) FROM user_exchanges WHERE exchange_id = e.id AND status = 'approved') AS users
      FROM exchanges e WHERE e.broker_type = 'crypto' AND e.status = 'active' AND ${app.venues.sql('e.slug')} ORDER BY e.order_id, e.id`).all().map((e) => {
      const st = exStatus.get(e.slug);
      const last = P(`SELECT status, period_from, period_to FROM crypto_payouts WHERE exchange_id = ? ORDER BY id DESC LIMIT 1`).get(e.id);
      const configured = Boolean(st && st.configured);
      return {
        name: e.name, slug: e.slug, status: configured ? 'connected' : 'csv_import', api: st ? (configured ? 'ok' : 'off') : 'none',
        daily: Boolean(st && configured && (st.capabilities || []).includes('commissions')),
        mode: configured && (st.capabilities || []).includes('commissions') ? 'approve' : 'import',
        last_batch: last ? { status: last.status, period: `${last.period_from} ~ ${last.period_to}` } : null, users: e.users,
      };
    });
    const forex = P(`SELECT e.id, e.name, (SELECT MAX(created_at) FROM affiliate_imports WHERE exchange_id = e.id) AS last FROM exchanges e
      WHERE e.broker_type = 'forex' AND e.status = 'active' AND ${app.venues.sql('e.slug')} ORDER BY e.order_id, e.id`).all()
      .map((e) => ({ name: e.name, configured: false, check: 'unsupported', last_sync: iso(e.last) }));
    const ledgerOk = app.ledger.check().ok;
    const dbMs = p.dbMs();
    const ram = p.ramPct();
    const errors24 = P('SELECT COUNT(*) AS n FROM job_runs WHERE ok = 0 AND started_at > ?').get(t - DAY).n + q.failed_24h;
    const checks = [dbMs === null ? 'err' : dbMs > 200 ? 'warn' : 'ok', ledgerOk ? 'ok' : 'err', disk.pct >= 92 ? 'err' : disk.pct >= 80 ? 'warn' : 'ok',
      ram >= 90 ? 'err' : ram >= 75 ? 'warn' : 'ok', q.stuck ? 'warn' : 'ok', errors24 ? 'warn' : 'ok', app.mailer.configured ? 'ok' : 'warn'];
    const pending = P(`SELECT COUNT(*) AS n FROM transactions WHERE type = 'withdraw' AND source = 'user' AND status = 'pending'`).get().n
      + P(`SELECT COUNT(*) AS n FROM user_exchanges WHERE status = 'pending'`).get().n + P(`SELECT COUNT(*) AS n FROM user_forex_exchanges WHERE status = 'pending'`).get().n;
    return {
      server: { uptime_s: Math.round(process.uptime()), disk_pct: disk.pct, disk_free_gb: disk.free_gb, build: `api v${app.version || ''}`.trim(), platform: `${os.platform()} ${os.arch()}` },
      db: { engine: `SQLite (node:sqlite ${process.versions.sqlite || ''})`.trim() },
      redis: { configured: false, ok: false },
      queue: { stuck: q.stuck, failed_last: failedLast },
      exchanges, forex, sessions: [],
      status: { ok: checks.filter((x) => x === 'ok').length, warn: checks.filter((x) => x === 'warn').length, err: checks.filter((x) => x === 'err').length },
      ram_pct: ram, disk_pct: disk.pct, load: Math.round(os.loadavg()[0] * 100) / 100, queue_waiting: q.waiting, errors_24h: errors24, pending, sessions_disconnected: 0,
    };
  };
}

