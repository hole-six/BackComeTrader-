import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tx } from './db.mjs';
import { normalizeSubscription, sendPush } from './webpush.mjs';
import { hubDataRoot } from '../integrations/hub-jobs.mjs';
import { tplLang } from './langs.mjs';

const MIN = 60_000, DAY = 1440 * MIN;
export const SYMBOLS = { btc: 'BTC', eth: 'ETH', sol: 'SOL', gold: 'GOLD', silver: 'SILVER', wti: 'WTI', sp500: 'S&P 500', us100: 'Nasdaq 100', jp225: 'Nikkei 225', hype: 'HYPE', vn30f1m: 'VN30F1M' };
const PTKT_TICKERS = { gold: 'XAUUSD', silver: 'XAGUSD', btc: 'BTCUSD', wti: 'WTI (OIL)' };
const TOPICS = ['chart', 'gold', 'announcement', 'partner', 'account'];
export const DEVICE = /^[a-zA-Z0-9_-]{16,64}$/;
const LIVE = "u.status = 'active' AND d.invalid_at IS NULL AND f.revoked_at IS NULL AND f.expires_at > ?";
const TELEGRAM_SIGNAL = `u.status = 'active' AND c.type = 'private' AND c.blocked_at IS NULL
  AND u.telegram_id = c.chat_id AND json_extract(
    CASE WHEN json_valid(u.telegram_prefs) THEN u.telegram_prefs ELSE '{}' END, '$.signal'
  ) = 1`;
const scope = lang => lang === 'en' ? '/app' : '/vi/app';
const site = lang => lang === 'en' ? '/en' : '/vi';
const short = (s, n = 220) => Array.from(String(s || '').replace(/\s+/g, ' ').trim()).slice(0, n).join('');
const plain = s => short(String(s || '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*/g, ''));
const internal = href => /^\/(?!\/)[^\\\u0000-\u0020]*$/.test(href || '') && !/^\/(?:api|admin|en\/admin)(?:\/|$)/.test(href) ? href : null;
const both = builder => ({ vi: builder('vi'), en: builder('en') });
const price = (value, lang) => value.toLocaleString(lang === 'en' ? 'en-US' : 'vi-VN', { maximumSignificantDigits: 12 });

export function preferences(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !Array.isArray(input.signals)) return null;
  if (input.signals.length > Object.keys(SYMBOLS).length || input.signals.some(sym => typeof sym !== 'string' || !Object.hasOwn(SYMBOLS, sym))) return null;
  if (TOPICS.some(topic => typeof input[topic] !== 'boolean')) return null;
  return { signals: [...new Set(input.signals)], ...Object.fromEntries(TOPICS.map(topic => [topic, input[topic]])) };
}

export function announcementSlot(a, now) {
  if (!a.active || a.audience === 'visitors' || a.push_mode === 'off' || now < a.starts_at || now >= a.ends_at) return null;
  if (a.push_mode === 'once') return a.starts_at;
  const period = a.push_mode === 'daily' ? DAY : a.push_mode === 'weekly' ? 7 * DAY : 0;
  if (!period) return null;
  const slot = a.starts_at + Math.floor((now - a.starts_at) / period) * period;
  return now - slot < 60 * MIN ? slot : null;
}

export class PwaPush {
  constructor(app) {
    this.app = app;
    this.db = app.db;
    this.root = hubDataRoot(app.config);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS pwa_devices (
        id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        family TEXT NOT NULL REFERENCES auth_families(id) ON DELETE CASCADE, device TEXT NOT NULL,
        endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
        lang TEXT NOT NULL, prefs TEXT NOT NULL, enabled_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, invalid_at INTEGER,
        UNIQUE(user_id, device)
      );
      CREATE TABLE IF NOT EXISTS pwa_events (
        id TEXT PRIMARY KEY, topic TEXT NOT NULL, ref INTEGER, symbol TEXT, source_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL, payload TEXT NOT NULL, announcement_version INTEGER
      );
      CREATE TABLE IF NOT EXISTS pwa_delivery (
        event_id TEXT NOT NULL REFERENCES pwa_events(id) ON DELETE CASCADE,
        device_id INTEGER NOT NULL REFERENCES pwa_devices(id) ON DELETE CASCADE,
        attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'queued',
        PRIMARY KEY(event_id, device_id)
      );
      CREATE INDEX IF NOT EXISTS pwa_due ON pwa_delivery(status, next_at);
      CREATE INDEX IF NOT EXISTS pwa_event_ref ON pwa_events(ref, source_at);
      CREATE TABLE IF NOT EXISTS telegram_signal_delivery (
        event_id TEXT NOT NULL REFERENCES pwa_events(id) ON DELETE CASCADE,
        chat_id TEXT NOT NULL REFERENCES telegram_chats(chat_id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'queued',
        PRIMARY KEY(event_id, chat_id)
      );
      CREATE INDEX IF NOT EXISTS telegram_signal_due ON telegram_signal_delivery(status, next_at);
      CREATE TABLE IF NOT EXISTS telegram_sr_admin_delivery (
        event_id TEXT NOT NULL REFERENCES pwa_events(id) ON DELETE CASCADE,
        chat_id TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
        next_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'queued',
        PRIMARY KEY(event_id, chat_id)
      );
      CREATE INDEX IF NOT EXISTS telegram_sr_admin_due ON telegram_sr_admin_delivery(status, next_at);
      CREATE TABLE IF NOT EXISTS telegram_ptkt_delivery (
        event_id TEXT NOT NULL REFERENCES pwa_events(id) ON DELETE CASCADE,
        chat_id TEXT NOT NULL, thread_id INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
        next_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'queued',
        PRIMARY KEY(event_id, chat_id)
      );
      CREATE INDEX IF NOT EXISTS telegram_ptkt_due ON telegram_ptkt_delivery(status, next_at);
    `);
  }

  device(user, family, device) {
    return this.db.prepare('SELECT * FROM pwa_devices WHERE user_id=? AND family=? AND device=?').get(user.id, family, device);
  }

  save(user, family, device, input) {
    const prefs = preferences(input.prefs);
    const sub = normalizeSubscription(input.subscription, { allowLoopback: !/^https:/.test(this.app.config.appOrigin) });
    if (!family || !DEVICE.test(device) || !prefs || !sub) return null;
    const now = this.app.now();
    tx(this.db, () => {
      const old = this.db.prepare('SELECT * FROM pwa_devices WHERE endpoint=? OR (user_id=? AND device=?)').all(sub.endpoint, user.id, device);
      const same = old.length === 1 && old[0].endpoint === sub.endpoint && old[0].family === family && old[0].user_id === user.id && old[0].device === device;
      if (same) {
        this.db.prepare('UPDATE pwa_devices SET prefs=?, p256dh=?, auth=?, lang=?, updated_at=?, enabled_at=CASE WHEN invalid_at IS NULL THEN enabled_at ELSE ? END, invalid_at=NULL WHERE id=?')
          .run(JSON.stringify(prefs), sub.keys.p256dh, sub.keys.auth, tplLang(input.lang) === 'en' ? 'en' : 'vi', now, now, old[0].id);
      } else {
        const remove = this.db.prepare('DELETE FROM pwa_devices WHERE id=?');
        for (const row of old) remove.run(row.id);
        this.db.prepare('INSERT INTO pwa_devices (user_id, family, device, endpoint, p256dh, auth, lang, prefs, enabled_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
          .run(user.id, family, device, sub.endpoint, sub.keys.p256dh, sub.keys.auth, tplLang(input.lang) === 'en' ? 'en' : 'vi', JSON.stringify(prefs), now, now);
        this.db.prepare('DELETE FROM pwa_devices WHERE user_id=? AND id NOT IN (SELECT id FROM pwa_devices WHERE user_id=? ORDER BY updated_at DESC,id DESC LIMIT 12)')
          .run(user.id, user.id);
      }
    });
    return prefs;
  }

  remove(user, family, device) {
    this.db.prepare('DELETE FROM pwa_devices WHERE user_id=? AND family=? AND device=?').run(user.id, family, device);
  }

  eligible(json, topic, symbol) {
    const p = JSON.parse(json);
    return topic === 'signal' ? p.signals.includes(symbol) : p[topic] === true;
  }

  enqueue({ id, topic, at, expires, payload, userId = null, ref = null, symbol = null, version = null, srEntry = false }) {
    const now = this.app.now();
    if (expires <= now) return 0;
    return tx(this.db, () => {
      const ev = this.db.prepare('INSERT OR IGNORE INTO pwa_events (id, topic, ref, symbol, source_at, expires_at, payload, announcement_version) VALUES (?,?,?,?,?,?,?,?)')
        .run(id, topic, ref, symbol, at, expires, JSON.stringify(payload), version);
      if (!ev.changes) return 0;
      const rows = this.db.prepare(`SELECT d.id,d.prefs FROM pwa_devices d JOIN users u ON u.id=d.user_id JOIN auth_families f ON f.id=d.family
        WHERE ${LIVE} AND d.enabled_at <= ? AND (? IS NULL OR d.user_id = ?)`).all(now, at, userId, userId);
      const put = this.db.prepare('INSERT INTO pwa_delivery (event_id,device_id,next_at) VALUES (?,?,?)');
      let count = 0;
      for (const row of rows) if (this.eligible(row.prefs, topic, symbol)) { put.run(id, row.id, now); count++; }
      if (topic === 'signal' && this.app.bot?.configured) {
        const ptkt = this.app.bot.ptktDestination();
        if (ptkt && ptkt.enabled_at <= at && Object.hasOwn(PTKT_TICKERS, symbol)) {
          this.db.prepare('INSERT INTO telegram_ptkt_delivery (event_id, chat_id, thread_id, next_at) VALUES (?,?,?,?)')
            .run(id, ptkt.chat_id, ptkt.thread_id, now);
        }
        if (srEntry) {
          const putAdmin = this.db.prepare('INSERT OR IGNORE INTO telegram_sr_admin_delivery (event_id, chat_id, next_at) VALUES (?,?,?)');
          for (const chatId of this.app.telegram?.adminChatIds || []) putAdmin.run(id, String(chatId), now);
        }
        this.db.prepare(`INSERT INTO telegram_signal_delivery (event_id, chat_id, user_id, next_at)
          SELECT ?, c.chat_id, u.id, ? FROM telegram_chats c JOIN users u ON u.id=c.user_id
          WHERE ${TELEGRAM_SIGNAL} AND u.telegram_linked_at <= ?
            AND NOT EXISTS (SELECT 1 FROM telegram_sr_admin_delivery a WHERE a.event_id=? AND a.chat_id=c.chat_id)`).run(id, now, at, id);
      }
      return count;
    });
  }

  async snapshot(path) {
    if (!this.root) return null;
    try { return JSON.parse(await readFile(join(this.root, path), 'utf8')); }
    catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  }

  importSignal(bundle, now) {
    if (bundle?.engine !== 'bct-pivot-v2' || !Number.isFinite(bundle.u) || now - bundle.u > 35 * MIN || bundle.u > now + MIN) return 0;
    let count = 0;
    for (const [symbol, name] of Object.entries(SYMBOLS)) {
      const row = bundle.coins?.[symbol];
      if (row?.stale || !Array.isArray(row?.g) || !row.g.length) continue;
      const triggerMin = symbol === 'vn30f1m' ? (row.triggerMin === 15 ? 15 : 60) : 5;
      const hasReadTime = Number.isFinite(row.triggerReadAt);
      const lastClose = hasReadTime ? Math.min(row.triggerReadAt, now) : now;
      for (const signal of hasReadTime ? row.g : row.g.slice(-1)) {
        if (!signal || ![0, 1].includes(signal.s) || !Number.isFinite(signal.p) || signal.p <= 0 || !Number.isFinite(signal.t)) continue;
        // A forming candle in the saved snapshot cannot become confirmed merely by waiting.
        const at = signal.t + triggerMin * MIN;
        if (at > lastClose || now - at >= 35 * MIN) continue;
        const side = signal.s === 1 ? 'LONG' : 'SHORT';
        const srEntry = hasReadTime && Number.isFinite(signal.entry) && signal.entry > 0;
        count += this.enqueue({ id: `signal:${symbol}:${signal.t}:${side}`, topic: 'signal', symbol, at, expires: at + 35 * MIN, srEntry,
          payload: both(lang => {
            const en = lang === 'en';
            const label = srEntry ? (en ? 'S/R signal' : 'Tín hiệu S/R') : (en ? 'Chart signal' : 'Tín hiệu Chart');
            const lines = [`${en ? 'Signal price' : 'Giá tín hiệu'}: ${price(signal.p, lang)}`];
            if (srEntry) {
              lines.unshift(`${en ? 'S/R entry' : 'Điểm vào S/R'}: ${price(signal.entry, lang)}`);
              if (Number.isFinite(signal.x) && signal.x > 0) lines.push(`${en ? 'Initial stop' : 'Dừng lỗ ban đầu'}: ${price(signal.x, lang)}`);
              lines.push(`${en ? 'Confirmed candle' : 'Nến xác nhận'}: ${triggerMin === 60 ? 'H1' : `M${triggerMin}`}`);
            }
            return { title: `${label} · ${name} ${side}`, body: lines.join('\n'), url: `${site(lang)}/tools/chart?tab=signal&sig=${symbol}` };
          }) });
      }
    }
    return count;
  }

  importGold(summary, now) {
    const at = Number(summary?.at) * 1000;
    if (!Number.isFinite(at) || at > now || now - at > 50 * MIN || !/^\d{4}-\d{2}-\d{2}$/.test(summary.day) || !summary.vi || !summary.en) return 0;
    const text = lang => String(summary[lang]).split('\n').filter(line => line.startsWith('• ')).slice(0, 3).join(' ');
    return this.enqueue({ id: `gold:${summary.day}:${short(summary.slot, 16)}`, topic: 'gold', at, expires: at + 50 * MIN,
      payload: both(lang => ({
        title: lang === 'en' ? 'BackComTrader gold prices' : 'Bản tin giá vàng BackComTrader',
        body: short(text(lang)), url: lang === 'en' ? '/en/gold-price' : '/vi/gia-vang',
      })) });
  }

  importAnnouncements(now) {
    const rows = this.db.prepare("SELECT * FROM announcements WHERE active=1 AND push_mode<>'off' AND starts_at<=? AND ends_at>? AND audience<>'visitors' ORDER BY priority DESC,id").all(now, now);
    let count = 0;
    for (const a of rows) {
      const slot = announcementSlot(a, now);
      if (slot == null) continue;
      const topic = a.push_topic === 'partner' ? 'partner' : 'announcement';
      // Count each occurrence once, even across restarts and edits. Inactive or superseded queued versions are discarded.
      count += this.enqueue({ id: `ann:${a.id}:${slot}`, topic, ref: a.id, version: a.version,
        at: a.push_mode === 'once' ? now : Math.max(slot, a.created_at), expires: Math.min(a.ends_at, now + 60 * MIN),
        payload: both(lang => ({ title: a.title, body: plain(a.body), url: `${scope(lang)}/notifications?notice=${a.id}` })) });
    }
    return count;
  }

  announcement(id) {
    const now = this.app.now();
    return this.db.prepare("SELECT id,title,body,cta_label,cta_url,ends_at FROM announcements WHERE id=? AND active=1 AND starts_at<=? AND ends_at>? AND audience<>'visitors'").get(id, now, now);
  }

  stats(ref) {
    const last = this.db.prepare('SELECT id,source_at FROM pwa_events WHERE ref=? ORDER BY source_at DESC LIMIT 1').get(ref);
    if (!last) return null;
    const rows = this.db.prepare('SELECT status,COUNT(*) AS n FROM pwa_delivery WHERE event_id=? GROUP BY status').all(last.id);
    return { at: last.source_at, queued: 0, sent: 0, failed: 0, ...Object.fromEntries(rows.map(row => [row.status,row.n])) };
  }

  personal(userId, topic, id, build, liveMinutes = 30) {
    const now = this.app.now();
    return this.enqueue({ id, topic, at: now, expires: now + liveMinutes * MIN, userId,
      payload: both(lang => {
        const m = build(lang);
        return { title: short(m.title, 120), body: short(m.body), url: internal(m.url) || scope(lang) + '/notifications' };
      }) });
  }

  async send(device, payload, id, expires, topic) {
    return sendPush({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      { kind: 'bct-app', ...payload, tag: id, expires },
      { vapid: this.app.hubPush.vapid(), now: this.app.now, urgency: ['account','signal','chart','test'].includes(topic) ? 'high' : 'normal',
        ttl: Math.max(1, Math.floor((expires - this.app.now()) / 1000)), topic: createHash('sha256').update(id).digest('base64url').slice(0, 30),
        fetchImpl: (url, opts) => this.app.fetchImpl(url, { ...opts, redirect: 'error' }) });
  }

  async test(user, family, device) {
    const d = this.device(user, family, device);
    if (!d || d.invalid_at != null) return { sent: 0 };
    const en = d.lang === 'en';
    const res = await this.send(d, { title: en ? 'BackComTrader notifications are on' : 'BackComTrader đã bật thông báo',
      body: en ? 'This is a test notification.' : 'Đây là thông báo thử.', url: scope(d.lang) + '/settings/push',
    }, 'bct-test', this.app.now() + 5 * MIN, 'test');
    if (res.gone) this.db.prepare('UPDATE pwa_devices SET invalid_at=? WHERE id=? AND endpoint=?').run(this.app.now(), d.id, d.endpoint);
    return { sent: res.ok ? 1 : 0, renew: res.gone };
  }

  async flush() {
    const now = this.app.now();
    this.db.prepare("UPDATE pwa_delivery SET status='failed' WHERE status='queued' AND event_id IN (SELECT id FROM pwa_events WHERE expires_at<=?)").run(now);
    const rows = this.db.prepare(`SELECT q.*,e.topic,e.ref,e.symbol,e.payload,e.expires_at,e.announcement_version,d.endpoint,d.p256dh,d.auth,d.prefs,d.lang
      FROM pwa_delivery q JOIN pwa_events e ON e.id=q.event_id JOIN pwa_devices d ON d.id=q.device_id
      JOIN users u ON u.id=d.user_id JOIN auth_families f ON f.id=d.family
      WHERE ${LIVE} AND q.status='queued' AND q.next_at<=? AND e.expires_at>? ORDER BY q.next_at LIMIT 120`).all(now, now, now);
    const mark = this.db.prepare('UPDATE pwa_delivery SET status=?,next_at=?,attempts=? WHERE event_id=? AND device_id=?');
    let sent = 0;
    for (let i = 0; i < rows.length; i += 12) {
      await Promise.all(rows.slice(i, i + 12).map(async row => {
        const active = this.db.prepare(`SELECT d.prefs FROM pwa_devices d JOIN users u ON u.id=d.user_id JOIN auth_families f ON f.id=d.family WHERE ${LIVE} AND d.id=?`).get(this.app.now(), row.device_id);
        const current = row.ref == null ? null : this.db.prepare('SELECT * FROM announcements WHERE id=?').get(row.ref);
        const due = this.app.now();
        if (!active || !this.eligible(active.prefs, row.topic, row.symbol) || due >= row.expires_at ||
            (row.ref != null && (current?.version !== row.announcement_version || announcementSlot(current, due) == null))) {
          mark.run('failed', due, row.attempts, row.event_id, row.device_id);
          return;
        }
        const payload = JSON.parse(row.payload);
        const pending = mark.run('queued', due + 2 * MIN, row.attempts + 1, row.event_id, row.device_id);
        if (!pending.changes) return;
        let res;
        try { res = await this.send(row, payload[row.lang] || payload.vi, row.event_id, row.expires_at, row.topic); }
        catch (e) { res = { status: 400 }; this.app.log.warn?.('[pwa-push] invalid subscription key'); }
        if (res.ok) sent++;
        if (res.gone) {
          this.db.prepare('UPDATE pwa_devices SET invalid_at=? WHERE id=? AND endpoint=?').run(due, row.device_id, row.endpoint);
        }
        const retry = !res.ok && (res.status === 0 || res.status === 429 || res.status >= 500) && row.attempts < 2;
        mark.run(res.ok ? 'sent' : retry ? 'queued' : 'failed', due + (row.attempts + 1) * 2 * MIN, row.attempts + 1, row.event_id, row.device_id);
      }));
    }
    this.db.prepare("DELETE FROM pwa_events WHERE expires_at < ? AND NOT EXISTS (SELECT 1 FROM announcements a WHERE a.id=pwa_events.ref AND a.push_mode='once' AND a.ends_at>?)").run(now - 31 * DAY, now);
    return sent;
  }

  async flushTelegramSignals() {
    if (!this.app.bot?.configured) return 0;
    const select = this.db.prepare(`SELECT u.locale, c.chat_id, c.lang AS chat_lang
      FROM telegram_chats c JOIN users u ON u.id=c.user_id
      WHERE c.chat_id=? AND u.id=? AND u.telegram_linked_at<=? AND ${TELEGRAM_SIGNAL}`);
    const admins = new Set((this.app.telegram?.adminChatIds || []).map(String));
    const now = this.app.now();
    const due = ['telegram_sr_admin_delivery', 'telegram_signal_delivery', 'telegram_ptkt_delivery'].flatMap(table => {
      this.db.prepare(`UPDATE ${table} SET status='failed' WHERE status='queued'
        AND event_id IN (SELECT id FROM pwa_events WHERE expires_at<=?)`).run(now);
      const mark = this.db.prepare(`UPDATE ${table} SET status=?,next_at=?,attempts=? WHERE event_id=? AND chat_id=?`);
      const claim = this.db.prepare(`UPDATE ${table} SET next_at=?,attempts=attempts+1
        WHERE event_id=? AND chat_id=? AND status='queued' AND next_at<=? AND attempts=?`);
      const rows = this.db.prepare(`SELECT q.*, e.source_at,e.expires_at,e.topic,e.symbol,e.payload
        FROM ${table} q JOIN pwa_events e ON e.id=q.event_id
        WHERE q.status='queued' AND q.next_at<=? AND e.expires_at>? ORDER BY q.next_at LIMIT 120`).all(now, now);
      return rows.map(row => ({ row, mark, claim, table }));
    }).sort((a, b) => a.row.next_at - b.row.next_at).slice(0, 120);
    let sent = 0;
    for (const { row, mark, claim, table } of due) {
      const at = this.app.now();
      let chat = null;
      if (at < row.expires_at) {
        if (table === 'telegram_ptkt_delivery') {
          const ptkt = this.app.bot.ptktDestination();
          if (row.topic === 'signal' && Object.hasOwn(PTKT_TICKERS, row.symbol)
              && ptkt?.chat_id === row.chat_id && ptkt.thread_id === row.thread_id && ptkt.enabled_at <= row.source_at) {
            chat = { chat_id: row.chat_id, thread_id: row.thread_id, locale: 'vi' };
          }
        } else if (table === 'telegram_sr_admin_delivery') {
          if (admins.has(row.chat_id)) chat = { chat_id: row.chat_id, locale: 'vi' };
        } else {
          chat = select.get(row.chat_id, row.user_id, row.source_at);
        }
      }
      if (!chat) { mark.run('failed', at, row.attempts, row.event_id, row.chat_id); continue; }
      const attempts = row.attempts + 1;
      const next = at + attempts * 2 * MIN;
      if (!claim.run(next, row.event_id, row.chat_id, at, row.attempts).changes) continue;
      const payload = JSON.parse(row.payload);
      if (table === 'telegram_ptkt_delivery') {
        const ticker = PTKT_TICKERS[row.symbol];
        payload.vi.title = payload.vi.title.replace(/ · .+ (LONG|SHORT)$/, ` · ${ticker} $1`);
      }
      const result = await this.app.bot.sendChartSignal(chat, payload);
      if (result) sent++;
      mark.run(result ? 'sent' : attempts < 3 ? 'queued' : 'failed', next, attempts, row.event_id, row.chat_id);
    }
    return sent;
  }

  async run() {
    const now = this.app.now();
    const read = (path) => this.snapshot(path).catch(e => { this.app.log.warn?.(`[pwa-push] ${path}: ${e.message}`); return null; });
    const [bundle, gold] = await Promise.all([read('hub/signals/bundle.json'), read('gold/summary.json')]);
    const queued = this.importSignal(bundle, now) + this.importGold(gold, now) + this.importAnnouncements(now);
    const [sent, telegramSent] = await Promise.all([this.flush(), this.flushTelegramSignals()]);
    return { queued, sent, telegramSent };
  }
}
