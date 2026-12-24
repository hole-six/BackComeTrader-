// Chart hub alert engine: decides WHAT to send; server/integrations/hub-push.mjs sends it (Web Push + Telegram).
// One timer (default every 30 s, HUB_ALERTS_INTERVAL_MS); each pass below keeps its own cadence:
//   price      every pass   price rules (hub modal "Giá" + the chart's own alerts) against 1m bars since the last pass
//   indicator  per new closed candle of the rule's timeframe: rsi_level, rsi_wma, price_ema, ema_ema, macd_signal, price_band
//   signal     per new closed 1h candle: the same engine as the Signal tab (BCHubSigCore.engine in hub-signal.js);
//              prefs.mtf drops a signal against the daily regime
//   liq/whale  every 60 s from the collector's files <HUB_DATA_DIR>/hub/liq/<coin>/<day>.json, tape/<coin>/recent.json
//              (missing files = nothing to do; the collector is a separate job)
//   calendar   every 5 min: high-impact events of the live econ calendar (<HUB_DATA_DIR>/econ/econcal.<lang>.json written by
//              server/integrations/hub-econ.mjs), about 1 h before (currency filter)
//   gex        every 2 min: <HUB_DATA_DIR>/hub/gex/<sym>/today.json, spot crossing the gamma flip or reaching the biggest
//              call / put strike (each strike at most once per 12 h); US ETFs are worded at the price of their market
//              (GLD → gold), the unit the page shows
//   repeats    every pass: re-sends of unacknowledged alerts (prefs.repeat 1..2)
// Semantics (src/api/chart.md §1, hub.md §1):
//   hub price rule  "above" fires when price trades at/above the level (also when it already is); "below" mirrors it;
//                   one-shot: the rule is consumed (active = 0) and disappears from the modal and the chart.
//   chart rule      cross / up / down between the previous price and the 1m high/low since the last pass;
//                   repeat:false fires once then active = 0; repeat:true fires on every cross, at most once per 60 s.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { Feeds, TF_SEC, indicatorCross, indText } from './hub-feeds.mjs';

const require = createRequire(import.meta.url);
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const DEFAULT_DATA_DIR = '/var/lib/backcomtrader/data';
const GEX_SYMS = ['BTC', 'ETH', 'SOL', 'SPY', 'QQQ', 'GLD', 'SLV', 'USO'];
const GEX_NAME = { SPY: 'US500', QQQ: 'NAS100', GLD: 'XAUUSD', SLV: 'XAGUSD', USO: 'WTI' };

let SIG = null;
function sigCore() {
  if (SIG === null) { try { SIG = require(join(ROOT, 'assets/js/pages/hub-signal.js')); } catch { SIG = false; } }
  return SIG || null;
}

/** Price display like the chart: 2 dp ≥ 1000, 3 ≥ 1, 5 ≥ 0.01, else 8; en-US grouping. */
export function fmtPrice(v) {
  const a = Math.abs(+v);
  const dp = a >= 1000 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 5 : 8;
  return (+v).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: dp });
}
const fmtUsd = (n) => (n >= 1e6 ? '$' + (n / 1e6).toFixed(n >= 1e7 ? 0 : 2).replace(/\.?0+$/, '') + 'M' : '$' + Math.round(n / 1e3) + 'K');
const disp = (k) => String(k).replace(/^(HL|VN|US|FUT|FX|M):/, '');
const chartUrl = (lang, sym) => `/${lang}/tools/chart?sym=${encodeURIComponent(sym)}`;
const vnTime = (ms) => { const d = new Date(ms + 7 * 3600_000); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };

/** Pure: does a hub rule (above/below, state semantics) or a chart rule (cross/up/down, edge semantics) fire? */
export function priceHit(rule, { prev, last, hi, lo }) {
  const L = rule.level;
  if (rule.src === 'hub') return rule.cond === 'below' ? lo <= L || last <= L : hi >= L || last >= L;
  if (prev == null) return false;
  const up = prev < L && Math.max(hi, last) >= L;
  const dn = prev > L && Math.min(lo, last) <= L;
  return rule.cond === 'up' ? up : rule.cond === 'down' ? dn : up || dn;
}

export class AlertEngine {
  /** @param {object} o {db, push: HubPush, feeds?: Feeds, market?, now, log, env, fetchImpl, origin, dataDir, econcal?} */
  constructor({ db, push, feeds = null, market = null, now = Date.now, log = console, env = {}, fetchImpl = globalThis.fetch, origin = 'https://backcomtrader.vn', dataDir = null, econcal = null }) {
    Object.assign(this, { db, push, now, log, env, fetchImpl, origin });
    this.feeds = feeds || new Feeds({ fetchImpl, now, market, log });
    this.dataDir = dataDir || env.HUB_DATA_DIR || DEFAULT_DATA_DIR;
    this.econcalLoader = econcal; // tests inject (lang) => snapshot
    this.interval = Math.max(5_000, Number(env.HUB_ALERTS_INTERVAL_MS) || 30_000);
    this.timer = null;
    this.busy = false;
    this.lastPx = new Map();     // key -> last price seen
    this.lastPass = new Map();   // key -> unix s of the previous price pass
    this.closedSeen = new Map(); // `${key}|${tf}` -> last closed bar time evaluated
    this.due = {};               // pass -> next run (ms)
    this.cal = { at: 0, rows: { vi: [], en: [] } };
    this.stats = { passes: 0, fired: 0, errors: 0, last: null };
  }

  start() {
    if (this.timer) return;
    const run = () => this.tick().catch((e) => { this.stats.errors++; this.log.error?.('[hub-alerts]', e.message); });
    this.timer = setInterval(run, this.interval);
    this.timer.unref?.();
    setTimeout(run, 5_000).unref?.();
  }
  stop() { clearInterval(this.timer); this.timer = null; }

  every(name, ms) { const t = this.now(); if ((this.due[name] || 0) > t) return false; this.due[name] = t + ms; return true; }

  async tick() {
    if (this.db.isOpen === false) { this.stop(); return null; }
    if (this.busy) return null;
    this.busy = true;
    const out = {};
    try {
      out.price = await this.safe('price', () => this.pricePass());
      out.indicator = await this.safe('indicator', () => this.indicatorPass());
      if (this.every('signal', 5 * 60_000)) out.signal = await this.safe('signal', () => this.signalPass());
      if (this.every('flow', 60_000)) out.flow = await this.safe('flow', () => this.flowPass());
      if (this.every('calendar', 5 * 60_000)) out.calendar = await this.safe('calendar', () => this.calendarPass());
      if (this.every('gex', 2 * 60_000)) out.gex = await this.safe('gex', () => this.gexPass());
      out.repeats = await this.safe('repeats', () => this.push.sendRepeats());
      this.stats.passes++; this.stats.last = this.now();
      return out;
    } finally { this.busy = false; }
  }

  async safe(name, fn) {
    try { return await fn(); } catch (e) { this.stats.errors++; this.log.warn?.(`[hub-alerts] ${name}: ${e.message}`); return { error: e.message }; }
  }

  fire(userId, type, build, opts = {}) {
    this.stats.fired++;
    const prefs = this.push.prefsOf(userId) || {};
    const repeat = opts.repeat != null ? opts.repeat : (['price', 'indicator', 'signal'].includes(type) ? prefs.repeat || 0 : 0);
    return this.push.deliver(userId, type, build, { repeat, ...opts });
  }

  // ------------------------------------------------------------------------------------------ price
  async pricePass() {
    const rules = this.db.prepare("SELECT * FROM hub_alert_rules WHERE kind = 'price' AND active = 1").all();
    const keys = [...new Set(rules.map((r) => r.key))];
    const nowS = Math.floor(this.now() / 1000);
    let fired = 0;
    await Promise.all(keys.map(async (key) => {
      let px;
      try { px = await this.feeds.price(key, this.lastPass.get(key) || nowS - 90); } catch (e) { this.log.warn?.(`[hub-alerts] price ${key}: ${e.message}`); return; }
      const prevKey = this.lastPx.get(key);
      for (const r of rules.filter((x) => x.key === key)) {
        const prev = r.ref != null ? r.ref : prevKey;
        const hit = priceHit(r, { prev, last: px.last, hi: px.hi, lo: px.lo });
        if (r.ref != null) this.db.prepare('UPDATE hub_alert_rules SET ref = NULL WHERE id = ?').run(r.id);
        if (!hit) continue;
        if (r.src === 'chart' && r.repeat && r.fired_at && this.now() - r.fired_at < 60_000) continue;
        const oneShot = r.src === 'hub' || !r.repeat;
        this.db.prepare('UPDATE hub_alert_rules SET fired = fired + 1, fired_at = ?, active = ?, updated_at = ? WHERE id = ?').run(this.now(), oneShot ? 0 : 1, this.now(), r.id);
        fired++;
        await this.fire(r.user_id, 'price', (lang) => {
          const vi = lang !== 'en';
          const dir = r.cond === 'above' || r.cond === 'up' ? (vi ? 'vượt lên' : 'rose above') : r.cond === 'below' || r.cond === 'down' ? (vi ? 'giảm xuống' : 'fell below') : (vi ? 'cắt qua' : 'crossed');
          return { title: `🔔 ${disp(key)} ${dir} ${fmtPrice(r.level)}`, body: (vi ? 'Giá hiện tại ' : 'Last price ') + fmtPrice(px.last) + (r.note ? ' · ' + r.note : ''), url: chartUrl(lang, key), tag: 'bc-alert-' + r.id };
        }, r.src === 'chart' && r.repeat ? { repeat: 0 } : {});
      }
      this.lastPx.set(key, px.last);
      this.lastPass.set(key, nowS);
    }));
    return { keys: keys.length, rules: rules.length, fired };
  }

  // ------------------------------------------------------------------------------------------ indicator
  async indicatorPass() {
    const rules = this.db.prepare("SELECT * FROM hub_alert_rules WHERE kind = 'ind' AND active = 1").all();
    const groups = new Map();
    for (const r of rules) { const g = `${r.key}|${r.tf}`; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); }
    const nowS = Math.floor(this.now() / 1000);
    let fired = 0, evaluated = 0;
    for (const [g, list] of groups) {
      const [key, tf] = g.split('|');
      const sec = TF_SEC[tf];
      const lastClosedOpen = Math.floor(nowS / sec) * sec - sec; // open time of the newest bar that should be closed
      const seen = this.closedSeen.get(g);
      if (seen != null && seen >= lastClosedOpen && list.every((r) => r.last_bar != null)) continue;
      let bars;
      try { bars = await this.feeds.bars(key, tf, 300); } catch (e) { this.log.warn?.(`[hub-alerts] bars ${g}: ${e.message}`); continue; }
      const closed = bars.filter((b) => b.t + sec <= nowS);
      if (closed.length < 30) continue;
      const lastT = closed[closed.length - 1].t;
      this.closedSeen.set(g, lastT);
      for (const r of list) {
        if (r.last_bar === lastT) continue;
        this.db.prepare('UPDATE hub_alert_rules SET last_bar = ? WHERE id = ?').run(lastT, r.id);
        if (r.last_bar == null) continue; // first look: remember the bar, never fire on a cross older than the rule
        evaluated++;
        const params = JSON.parse(r.params || '{}');
        const x = indicatorCross(r.ind, params, closed);
        if (!x || (r.cond !== 'both' && r.cond !== x.dir)) continue;
        fired++;
        this.db.prepare('UPDATE hub_alert_rules SET fired = fired + 1, fired_at = ? WHERE id = ?').run(this.now(), r.id);
        await this.fire(r.user_id, 'indicator', (lang) => ({
          title: `📐 ${disp(key)} ${tf} · ${indText(r.ind, params, x.dir, lang)}`,
          body: (lang === 'en' ? 'Closed candle · price ' : 'Nến đã đóng · giá ') + fmtPrice(closed[closed.length - 1].c),
          url: chartUrl(lang, key) + `&tf=${tf}`, tag: 'bc-ind-' + r.id,
        }));
      }
    }
    return { groups: groups.size, evaluated, fired };
  }

  // ------------------------------------------------------------------------------------------ signal
  usersWith(type) {
    return this.db.prepare('SELECT user_id, prefs FROM hub_push_prefs').all().map((r) => { try { return { user_id: r.user_id, prefs: JSON.parse(r.prefs) }; } catch { return null; } })
      .filter((r) => r && r.prefs && type in r.prefs);
  }

  async signalPass() {
    const C = sigCore();
    if (!C || !C.engine) return { skipped: 'no engine' };
    const users = this.usersWith('signal');
    const syms = [...new Set(users.flatMap((u) => u.prefs.signal || []))];
    let fired = 0;
    for (const sym of syms) {
      let b1h, b1d;
      try { [b1h, b1d] = await Promise.all([this.feeds.bars(sym, '1h', 1000), this.feeds.bars(sym, '1d', 400)]); } catch (e) { this.log.warn?.(`[hub-alerts] signal ${sym}: ${e.message}`); continue; }
      const nowS = Math.floor(this.now() / 1000);
      const toCore = (bs) => bs.map((b) => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v }));
      const closed = toCore(b1h.filter((b) => b.t + 3600 <= nowS));
      const st = C.engine(closed);
      const g = st.g[st.g.length - 1] || null;
      const k = `sig:${sym}`;
      const seen = this.push.kv(k);
      this.push.setKv(k, g ? g.t : 0);
      if (seen == null || !g || g.t <= seen) continue; // first look stores the current state without alerting
      const rd = C.regimeCode ? C.regimeCode(toCore(b1d)) : 0;
      for (const u of users.filter((x) => (x.prefs.signal || []).includes(sym))) {
        if (u.prefs.mtf && ((g.s === 1 && rd === -1) || (g.s === 0 && rd === 1))) continue;
        fired++;
        await this.fire(u.user_id, 'signal', (lang) => {
          const vi = lang !== 'en';
          const side = g.s === 1 ? (vi ? 'MUA' : 'LONG') : (vi ? 'BÁN' : 'SHORT');
          return { title: `🟢 ${vi ? 'Tín hiệu' : 'Signal'} ${side} ${disp(sym)} @ ${fmtPrice(g.p)}`, body: `${vi ? 'Khung 1H · cắt lỗ' : '1H · stop'} ${fmtPrice(g.x)}`, url: `/${lang}/tools/chart?tab=signal&sym=${encodeURIComponent(sym)}`, tag: 'bc-sig-' + sym };
        });
      }
    }
    return { syms: syms.length, fired };
  }

  // ------------------------------------------------------------------------------------------ liquidations + whales
  async readJson(rel) {
    try { return JSON.parse(await readFile(join(this.dataDir, rel), 'utf8')); } catch { return null; }
  }

  async coinFile(kind, coin, day) {
    for (const c of [coin, coin.toLowerCase()]) {
      const j = await this.readJson(kind === 'liq' ? `hub/liq/${c}/${day}.json` : `hub/tape/${c}/recent.json`);
      if (j) return j;
    }
    return null;
  }

  async flowPass() {
    const out = {};
    const day = new Date(this.now()).toISOString().slice(0, 10);
    for (const kind of ['liq', 'whale']) {
      const users = this.usersWith(kind);
      const coins = [...new Set(users.flatMap((u) => Object.keys(u.prefs[kind] || {})))];
      let fired = 0, files = 0;
      for (const coin of coins) {
        const j = await this.coinFile(kind, coin, day);
        if (!j || !Array.isArray(j.rows)) continue;
        files++;
        const ms = (ts) => (ts < 1e12 ? ts * 1000 : ts);
        const k = `${kind}:${coin}`;
        const cursor = this.push.kv(k);
        const rows = j.rows.filter((r) => r && Number(r.usd) > 0 && Number.isFinite(ms(Number(r.ts))));
        const maxTs = rows.reduce((m, r) => Math.max(m, ms(Number(r.ts))), cursor || 0);
        this.push.setKv(k, maxTs);
        if (cursor == null) continue; // first look: start from now, no backlog
        const fresh = rows.filter((r) => ms(Number(r.ts)) > cursor && this.now() - ms(Number(r.ts)) < 30 * 60_000);
        for (const u of users) {
          const thr = (u.prefs[kind] || {})[coin];
          if (!thr) continue;
          const hits = fresh.filter((r) => Number(r.usd) >= thr).sort((a, b) => b.usd - a.usd);
          if (!hits.length) continue;
          fired++;
          const top = hits[0];
          await this.fire(u.user_id, kind, (lang) => {
            const vi = lang !== 'en';
            const side = kind === 'liq' ? (top.side === 'short' ? (vi ? 'SHORT bị thanh lý' : 'SHORT liquidated') : (vi ? 'LONG bị thanh lý' : 'LONG liquidated')) : (top.side === 'sell' ? (vi ? 'Cá mập BÁN' : 'Whale SELL') : (vi ? 'Cá mập MUA' : 'Whale BUY'));
            const more = hits.length > 1 ? (vi ? ` · và ${hits.length - 1} lệnh khác` : ` · and ${hits.length - 1} more`) : '';
            return { title: `${kind === 'liq' ? '💥' : '🦈'} ${coin}: ${side} ${fmtUsd(Number(top.usd))}`, body: `@ ${fmtPrice(top.px)}${top.venue ? ' · ' + top.venue : ''}${more}`, url: `/${lang}/tools/chart?tab=structure&ms=${encodeURIComponent(coin)}`, tag: `bc-${kind}-${coin}` };
          });
        }
      }
      out[kind] = { coins: coins.length, files, fired };
    }
    return out;
  }

  // ------------------------------------------------------------------------------------------ calendar
  async loadCalendar(lang) {
    if (this.econcalLoader) return this.econcalLoader(lang);
    // 1. the live file the econ job writes next to us; 2. HUB_ECONCAL_URL or the same file over HTTPS; 3. the static fallback
    if (this.dataDir && !this.env.HUB_ECONCAL_URL) { try { return JSON.parse(await readFile(join(this.dataDir, `econ/econcal.${lang}.json`), 'utf8')); } catch { /* not written yet */ } }
    for (const u of [this.env.HUB_ECONCAL_URL || `${this.origin}/data/econ/econcal.{lang}.json`, `${this.origin}/{lang}/tools/economic-calendar/econcal.json`]) {
      try { const r = await this.fetchImpl(u.replace('{lang}', lang), { headers: { accept: 'application/json' } }); if (r.ok) return await r.json(); } catch { /* next */ }
    }
    return null;
  }

  async calendarRows() {
    if (this.now() - this.cal.at > 10 * 60_000 || !this.cal.rows.vi.length) {   // live file: re-read every 10 min
      for (const lang of ['vi', 'en']) {
        const snap = await this.loadCalendar(lang);
        const days = snap?.data?.days || snap?.days || [];
        const rows = days.flatMap((d) => d.rows || []).filter((r) => r && r.imp === 'high' && r.iso);
        if (rows.length) this.cal.rows[lang] = rows;
      }
      this.cal.at = this.now();
    }
    return this.cal.rows;
  }

  async calendarPass() {
    const users = this.usersWith('calendar');
    if (!users.length) return { users: 0 };
    const rows = await this.calendarRows();
    const t = this.now();
    let fired = 0;
    const soon = rows.vi.filter((r) => { const s = Date.parse(r.iso); return s > t && s - t <= 65 * 60_000; });
    for (const ev of soon) {
      const id = `cal:${ev.iso}|${ev.cur}|${ev.name}`.slice(0, 200);
      if (this.push.kv(id)) continue;
      this.push.setKv(id, t);
      const en = rows.en.find((r) => r.iso === ev.iso && r.cur === ev.cur) || ev;
      const start = Date.parse(ev.iso);
      for (const u of users) {
        const f = u.prefs.calendar;
        if (Array.isArray(f) && f.length && !f.includes(ev.cur)) continue;
        fired++;
        await this.fire(u.user_id, 'calendar', (lang) => {
          const vi = lang !== 'en'; const r = vi ? ev : en;
          const mins = Math.max(1, Math.round((start - this.now()) / 60_000));
          return { title: `⚡ ${r.cur} · ${r.name}`, body: vi ? `Còn khoảng ${mins} phút (${vnTime(start)} giờ VN) · dự báo ${r.forecast || '—'} · trước ${r.previous || '—'}` : `In about ${mins} min (${vnTime(start)} Vietnam time) · forecast ${r.forecast || '—'} · previous ${r.previous || '—'}`, url: `/${lang}/tools/chart?tab=news&n_s=cal`, tag: 'bc-cal-' + start };
        });
      }
    }
    // forget events older than 3 days
    this.db.prepare("DELETE FROM hub_kv WHERE k LIKE 'cal:%' AND updated_at < ?").run(t - 3 * 86_400_000);
    return { users: users.length, upcoming: soon.length, fired };
  }

  // ------------------------------------------------------------------------------------------ GEX gamma flip
  async gexPass() {
    const users = this.usersWith('gex');
    if (!users.length) return { users: 0 };
    let dirs = [];
    try { dirs = await readdir(join(this.dataDir, 'hub/gex')); } catch { return { users: users.length, files: 0 }; }
    let fired = 0, files = 0;
    for (const d of dirs.filter((x) => GEX_SYMS.includes(x.toUpperCase()))) {
      const j = await this.readJson(`hub/gex/${d}/today.json`);
      const spot = Number(j?.spot), flip = Number(j?.gamma_flip), now = this.now();
      if (!(spot > 0) || (Number(j.ts) > 0 && now - Number(j.ts) > 20 * 60_000)) continue;
      files++;
      const sym = d.toUpperCase(), unit = Number(j.flow_divisor) > 0 ? Number(j.flow_divisor) : 1, tag = GEX_NAME[sym] ? `${sym} (${GEX_NAME[sym]})` : sym, ver = j.chain_v ? `:v${j.chain_v}` : '';
      fired += await this.gexWalls(users, sym, tag, j, spot, unit, ver, now);
      if (!(flip > 0)) continue;
      const regime = spot >= flip ? 'pos' : 'neg';
      const k = `gex:${sym}${ver}`; // a new chain version starts a new state: a recalculated flip is not a crossing
      const prev = this.push.kv(k);
      this.push.setKv(k, regime);
      if (!prev || prev === regime) continue;
      for (const u of users) {
        fired++;
        await this.fire(u.user_id, 'gex', (lang) => {
          const vi = lang !== 'en';
          return { title: `🧲 GEX ${tag}: ${regime === 'pos' ? (vi ? 'giá lên trên gamma flip' : 'price above the gamma flip') : (vi ? 'giá xuống dưới gamma flip' : 'price below the gamma flip')} ${fmtPrice(flip * unit)}`, body: regime === 'pos' ? (vi ? 'Gamma dương: biến động thường bị nén.' : 'Positive gamma: moves tend to be dampened.') : (vi ? 'Gamma âm: biến động dễ bị khuếch đại.' : 'Negative gamma: moves tend to be amplified.'), url: `/${lang}/tools/chart?tab=structure&ms=${sym}`, tag: 'bc-gex-' + sym };
        });
      }
    }
    return { users: users.length, files, fired };
  }

  /** Spot reaching the biggest call strike (resistance) or put strike (support) since the previous pass. */
  async gexWalls(users, sym, tag, j, spot, unit, ver, now) {
    let prev = null; try { prev = JSON.parse(this.push.kv(`gexpx:${sym}${ver}`) || 'null'); } catch { /* start over */ }
    this.push.setKv(`gexpx:${sym}${ver}`, JSON.stringify([now, spot]));
    if (!prev || now - prev[0] > 10 * 60_000) return 0; // no recent price: nothing to compare with
    const lv = Array.isArray(j.levels) ? j.levels : [], top = (sg) => lv.filter((l) => l.gex * sg > 0).sort((a, b) => Math.abs(b.gex) - Math.abs(a.gex))[0];
    let fired = 0;
    for (const [l, side] of [[top(1), 'call'], [top(-1), 'put']]) {
      if (!l || !(l.strike > 0) || (prev[1] - l.strike) * (spot - l.strike) > 0) continue;
      const k = `gexlv:${sym}:${l.strike}`; if (now - Number(this.push.kv(k) || 0) < 12 * 3_600_000) continue;
      this.push.setKv(k, String(now));
      for (const u of users) {
        fired++;
        await this.fire(u.user_id, 'gex', (lang) => {
          const vi = lang !== 'en', px = fmtPrice(l.strike * unit);
          return { title: side === 'call' ? (vi ? `🧲 GEX ${tag}: giá chạm mức kháng cự lớn ${px}` : `🧲 GEX ${tag}: price reached the big resistance level ${px}`) : (vi ? `🧲 GEX ${tag}: giá chạm mức hỗ trợ lớn ${px}` : `🧲 GEX ${tag}: price reached the big support level ${px}`),
            body: vi ? 'Mức quyền chọn lớn nhất phía này. Đây là kết quả mô hình, không phải khuyến nghị mua bán.' : 'The biggest option level on this side. A model output, not a recommendation to trade.', url: `/${lang}/tools/chart?tab=structure&ms=${sym}`, tag: `bc-gexlv-${sym}` };
        });
      }
    }
    return fired;
  }
}
