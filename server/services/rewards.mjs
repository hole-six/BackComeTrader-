// Points (check-in, events), reward redemption and referral rewards.
// Points live in the append-only points_ledger (idempotency key per award); cash rewards and referral claims move
// money through the Money service (double-entry ledger).
import { tx } from '../lib/db.mjs';
import { HttpError } from '../lib/http.mjs';
import { num } from '../lib/money.mjs';
import { iso, json } from '../lib/api.mjs';

const VN = 7 * 3_600_000;
export const vnDay = (ms) => new Date(ms + VN).toISOString().slice(0, 10);

export class Rewards {
  constructor(app) {
    this.app = app;
    this.db = app.db;
    const p = (s) => this.db.prepare(s);
    this.q = {
      points: p('SELECT COALESCE(SUM(delta),0) AS p FROM points_ledger WHERE user_id = ?'),
      pointsIns: p('INSERT INTO points_ledger (user_id, delta, reason, ref_type, ref_id, idem_key, created_at) VALUES (?,?,?,?,?,?,?)'),
      pointsByKey: p('SELECT * FROM points_ledger WHERE idem_key = ?'),
      lastCheckin: p('SELECT * FROM checkins WHERE user_id = ? ORDER BY day DESC LIMIT 1'),
      checkinIns: p('INSERT INTO checkins (user_id, day, streak_day, points, created_at) VALUES (?,?,?,?,?)'),
      event: p('SELECT * FROM events WHERE id = ? OR slug = ?'),
      claim: p('SELECT * FROM event_claims WHERE event_id = ? AND user_id = ?'),
      claimIns: p('INSERT INTO event_claims (event_id, user_id, points, claimed_at) VALUES (?,?,?,?)'),
      item: p('SELECT * FROM reward_items WHERE id = ? OR slug = ?'),
      userRedeemed: p('SELECT COALESCE(SUM(quantity),0) AS n FROM reward_histories WHERE user_id = ? AND reward_item_id = ?'),
      redeemedCount: p('SELECT COALESCE(SUM(quantity),0) AS n FROM reward_histories WHERE reward_item_id = ?'),
      stockDec: p('UPDATE reward_items SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ?'),
      histIns: p(`INSERT INTO reward_histories (user_id, reward_item_id, type, points, quantity, status, recipient_info, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)`),
      histTx: p('UPDATE reward_histories SET transaction_id = ? WHERE id = ?'),
    };
    // Rebate imports are the source of customer trading volume. Ignore unapproved and unsupported broker links.
    const volume = (table) => `SELECT a.user_id, MAX(a.trading_volume,0) AS volume
      FROM ${table} a JOIN exchanges e ON a.exchange_id = e.id
      WHERE a.status = 'approved' AND ${app.venues.sql('e.slug')}`;
    const referralVolumes = volume('user_forex_exchanges') + ' UNION ALL ' + volume('user_exchanges');
    this.q.referrerTraded = p(`SELECT EXISTS(SELECT 1 FROM (${referralVolumes}) WHERE user_id = ? AND volume > 0) AS traded`);
    this.q.referredVolume = p(`SELECT u.id, u.uid, u.name, u.email, u.created_at,
      COALESCE((SELECT SUM(volume) FROM (${referralVolumes}) WHERE user_id = u.id), 0) AS volume,
      COALESCE((SELECT SUM(reward_cents) FROM referral_rewards WHERE referrer_id = ? AND referred_id = u.id),0) AS claimed_cents
      FROM users u WHERE u.referred_by = ? ORDER BY u.created_at DESC`);
  }

  points(userId) { return this.q.points.get(userId).p; }

  award(userId, delta, reason, { refType = null, refId = null, idemKey }) {
    if (this.q.pointsByKey.get(idemKey)) return false;
    this.q.pointsIns.run(userId, delta, reason, refType, refId, idemKey, this.app.now());
    return true;
  }

  // ---------------------------------------------------------------------------------------------- check-in
  checkinConfig() {
    const c = this.app.settings.get('rewards.checkin');
    const max = Math.max(1, Math.min(31, Number(c.max_streak) || 7));
    const pts = {};
    for (let d = 1; d <= max; d++) pts[d] = Number(c.points?.[d - 1] ?? c.points?.[c.points.length - 1] ?? 0);
    return { max_streak: max, points_per_day: pts };
  }

  checkinStatus(userId) {
    const now = this.app.now();
    const today = vnDay(now);
    const yesterday = vnDay(now - 86_400_000);
    const last = this.q.lastCheckin.get(userId);
    const live = last && (last.day === today || last.day === yesterday);
    const nextMidnightVn = Date.parse(today + 'T00:00:00Z') - VN + 86_400_000;
    return { streak: live ? last.streak_day : 0, last_checkin: last ? last.day : null, checked_in_today: Boolean(last && last.day === today), next_reset: iso(nextMidnightVn) };
  }

  checkin(user) {
    return tx(this.db, () => {
      const now = this.app.now();
      const today = vnDay(now);
      const last = this.q.lastCheckin.get(user.id);
      if (last && last.day === today) throw new HttpError(409, 'already_checked_in');
      const cfg = this.checkinConfig();
      const streak = last && last.day === vnDay(now - 86_400_000) ? (last.streak_day % cfg.max_streak) + 1 : 1;
      const points = cfg.points_per_day[streak] || 0;
      const id = Number(this.q.checkinIns.run(user.id, today, streak, points, now).lastInsertRowid);
      if (points > 0) this.award(user.id, points, 'checkin', { refType: 'checkin', refId: id, idemKey: `checkin:${user.id}:${today}` });
      return { streak, today: { day: today, points }, points: this.points(user.id) };
    });
  }

  // ---------------------------------------------------------------------------------------------- events
  phase(e, now = this.app.now()) {
    if (e.start_date && now < e.start_date) return 'upcoming';
    if (e.end_date && now > e.end_date) return 'ended';
    return 'ongoing';
  }

  async claimEvent(user, idOrSlug) {
    const e = this.q.event.get(Number(idOrSlug) || -1, String(idOrSlug));
    if (!e || e.status !== 'active') throw new HttpError(404, 'not_found');
    if (this.phase(e) !== 'ongoing') throw new HttpError(422, 'event_not_active');
    if (this.q.claim.get(e.id, user.id)) throw new HttpError(409, 'already_claimed');
    if (e.is_check) {
      const ok = await this.verifyEventCondition(user, e);
      if (!ok) throw new HttpError(422, 'condition_not_met');
    }
    return tx(this.db, () => {
      if (this.q.claim.get(e.id, user.id)) throw new HttpError(409, 'already_claimed');
      this.q.claimIns.run(e.id, user.id, e.reward_point, this.app.now());
      if (e.reward_point > 0) this.award(user.id, e.reward_point, 'event', { refType: 'event', refId: e.id, idemKey: `event:${e.id}:${user.id}` });
      return { event_id: e.id, points: e.reward_point, balance: this.points(user.id) };
    });
  }

  /** is_check events: Telegram membership via getChatMember when the bot token and the user's telegram_id exist. */
  async verifyEventCondition(user, e) {
    const cfg = json(e.config, {}) || {};
    const chat = cfg.telegram?.chat_id;
    const tg = this.app.telegram;
    if (!chat || !tg?.token || !user.telegram_id) return false;
    try {
      const r = await this.app.fetchImpl(`${tg.apiBase}/bot${tg.token}/getChatMember?chat_id=${encodeURIComponent(chat)}&user_id=${encodeURIComponent(user.telegram_id)}`,
        { signal: AbortSignal.timeout(8000) });
      const j = await r.json();
      return Boolean(j.ok && ['creator', 'administrator', 'member', 'restricted'].includes(j.result?.status));
    } catch {
      return false;
    }
  }

  // ---------------------------------------------------------------------------------------------- redemption
  itemShape(it, userId = null) {
    const redeemed = this.q.redeemedCount.get(it.id).n;
    const mine = userId ? this.q.userRedeemed.get(userId, it.id).n : 0;
    return {
      id: it.id, slug: it.slug, type: it.type, name: it.name, en_name: it.en_name, description: it.description, en_description: it.en_description,
      limit_per_user: it.limit_per_user, point: it.point, cash_amount: it.cash_amount_cents == null ? null : num(it.cash_amount_cents), unit: it.unit,
      stock: it.stock, redeemed_count: redeemed, remaining_stock: it.stock, user_redeemed_count: mine,
      user_remaining_limit: it.limit_per_user > 0 ? Math.max(0, it.limit_per_user - mine) : null,
      thumbnail: it.thumbnail, status: it.status, available_country: json(it.available_countries, []) || [],
      created_at: iso(it.created_at), updated_at: iso(it.updated_at),
    };
  }

  redeem(user, { itemId, quantity = 1, recipientInfo = null }) {
    const qty = Number(quantity) || 1;
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) throw new HttpError(422, 'validation_failed', { errors: { quantity: ['invalid'] } });
    const result = tx(this.db, () => {
      const it = this.q.item.get(Number(itemId) || -1, String(itemId));
      if (!it || it.status !== 'active') throw new HttpError(404, 'not_found');
      const countries = json(it.available_countries, []) || [];
      if (countries.length && (!user.country || !countries.includes(user.country))) throw new HttpError(422, 'not_available_in_country');
      if (it.limit_per_user > 0 && this.q.userRedeemed.get(user.id, it.id).n + qty > it.limit_per_user) throw new HttpError(422, 'limit_reached');
      const cost = it.point * qty;
      if (this.points(user.id) < cost) throw new HttpError(422, 'insufficient_points');
      if (!this.q.stockDec.run(qty, this.app.now(), it.id, qty).changes) throw new HttpError(422, 'out_of_stock');
      const t = this.app.now();
      const hid = Number(this.q.histIns.run(user.id, it.id, it.type, cost, qty, it.type === 'cash' ? 'Complete' : 'Pending',
        recipientInfo ? JSON.stringify(recipientInfo).slice(0, 2000) : null, t, t).lastInsertRowid);
      this.award(user.id, -cost, 'redeem', { refType: 'reward_history', refId: hid, idemKey: `redeem:${hid}` });
      let transaction = null;
      if (it.type === 'cash' && it.cash_amount_cents > 0) {
        transaction = this.app.money.credit(user, {
          type: 'reward', amountCents: it.cash_amount_cents * qty, idemKey: `reward:${hid}`, source: 'reward',
          note: it.en_name || it.name, detail: { reward_history_id: hid, item: it.slug },
        }).transaction;
        this.q.histTx.run(transaction.id, hid);
      }
      return { id: hid, status: it.type === 'cash' ? 'Complete' : 'Pending', points_spent: cost, points: this.points(user.id), transaction_id: transaction?.id ?? null };
    });
    return result;
  }

  // ---------------------------------------------------------------------------------------------- referral
  referralConfig(userId) {
    const d = this.app.settings.get('rewards.referral');
    const o = this.db.prepare('SELECT * FROM referral_configs WHERE user_id = ?').get(userId);
    return {
      reward_per_million: o ? num(o.reward_per_million_cents) : Number(d.reward_per_million) || 0,
      max_volume_millions: o ? o.max_volume_millions : Number(d.max_volume_millions) || 0,
      min_volume: Number(d.min_volume_usd) || 0,
      custom: Boolean(o),
    };
  }

  /** Per referred user: volume (crypto + forex), reward (cents), claimed (cents). */
  referralRows(userId, tradingCustomer = Boolean(this.q.referrerTraded.get(userId).traded)) {
    const cfg = this.referralConfig(userId);
    const perMillionCents = Math.round(cfg.reward_per_million * 100);
    const capVol = cfg.max_volume_millions > 0 ? cfg.max_volume_millions * 1_000_000 : Infinity;
    const rows = this.q.referredVolume.all(userId, userId);
    return rows.map((r) => {
      const eligible = tradingCustomer && r.volume >= cfg.min_volume ? Math.min(r.volume, capVol) : 0;
      const reward = Math.floor((eligible * perMillionCents) / 1_000_000);
      return { ...r, reward_cents: Math.max(reward, r.claimed_cents), joined_at: iso(r.created_at) };
    });
  }

  referralSummary(userId) {
    const tradingCustomer = Boolean(this.q.referrerTraded.get(userId).traded);
    const rows = this.referralRows(userId, tradingCustomer);
    const total = rows.reduce((s, r) => s + r.reward_cents, 0);
    const claimed = rows.reduce((s, r) => s + r.claimed_cents, 0);
    const cfg = this.referralConfig(userId);
    return {
      total_referred_users: rows.length,
      trading_customer: tradingCustomer,
      total_volume: Math.round(rows.reduce((s, r) => s + r.volume, 0) * 100) / 100,
      total_reward: num(total), claimed_reward: num(claimed), pending_reward: num(total - claimed),
      referral_config: { referral_reward_per_million: cfg.reward_per_million, referral_max_volume_millions: cfg.max_volume_millions, min_volume: cfg.min_volume },
      _rows: rows, _total: total, _claimed: claimed,
    };
  }

  claimReferral(user) {
    return tx(this.db, () => {
      const s = this.referralSummary(user.id);
      const pending = s._total - s._claimed;
      if (pending <= 0) throw new HttpError(422, 'nothing_to_claim');
      const key = `T${s._total}`;
      const t = this.app.now();
      const { transaction } = this.app.money.credit(user, {
        type: 'referral_reward', amountCents: pending, idemKey: `refclaim:${user.id}:${key}`, source: 'referral',
        note: 'Referral reward', detail: { referred_users: s.total_referred_users, total_reward: s.total_reward },
      });
      const ins = this.db.prepare(`INSERT OR IGNORE INTO referral_rewards (referrer_id, referred_id, period, volume, reward_cents, claimed, transaction_id, created_at)
        VALUES (?,?,?,?,?,1,?,?)`);
      for (const r of s._rows) {
        const delta = r.reward_cents - r.claimed_cents;
        if (delta > 0) ins.run(user.id, r.id, key, r.volume, delta, transaction.id, t);
      }
      return { total_claimed: num(pending), transaction_id: transaction.id };
    });
  }
}
