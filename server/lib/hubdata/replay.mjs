// Chart hub Training (bar replay + Demo Live) and Quant (backtester) history feed, built on our keyless market relay
// (server/lib/market: VNDirect dchart for VN, Yahoo Finance chart API for FX / CME futures / indices / US stocks).
//
//   GET /api/hub/replay/manifest  → { v:1, tf:"5m", updated, symbols:{ EURUSD:{ first, last, fx, label, name, vi, group, src, dp } … } }
//   GET /api/hub/replay/bars?sym=EURUSD&tf=5m&end=<sec>&limit=1000 → [[t,o,h,l,c,v], …] ascending, every t < end
//
// Depth (what the public sources give; `first` in the manifest is the real first 5m bar we can serve):
//   - Intraday depth of the public sources is shallow: Yahoo (FX, CME futures, indices, US stocks) serves 5m for the last
//     ~60 days, VNDirect (VN stocks/indices) for the last ~3 months (older 5m data there is only one sample day a month).
//     So a sync job (every 6 h) copies the continuous recent 5m window into monthly files (<replay dir>/<KEY>/<yyyy-mm>.json)
//     and the 5m history grows from the first sync on (kept 5 years). 1h comes from the relay (Yahoo ~2 years, VNDirect
//     ~3 months), 1d for decades.
// XAUUSD is COMEX gold front-month futures (GC): the best keyless intraday gold series (true spot needs a licensed feed;
// the PAXG/USDT crypto proxy stays available in Training as its own symbol).
import { DataStore } from './store.mjs';

export const TFS = { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1d': 86400 };
const MAX_LIMIT = 5000;
const DAY = 86400;
const KEEP_MONTHS = 60; // 5 years of 5m history in the store

// [key, relay id, label, en name, vi name, group, fx, dp]
const FX = [['EURUSD', 'Euro / US Dollar', 'Euro / Đô la Mỹ', 5], ['GBPUSD', 'British Pound / US Dollar', 'Bảng Anh / Đô la Mỹ', 5],
  ['USDJPY', 'US Dollar / Japanese Yen', 'Đô la Mỹ / Yên Nhật', 3], ['USDCHF', 'US Dollar / Swiss Franc', 'Đô la Mỹ / Franc Thụy Sĩ', 5],
  ['AUDUSD', 'Australian Dollar / US Dollar', 'Đô la Úc / Đô la Mỹ', 5], ['USDCAD', 'US Dollar / Canadian Dollar', 'Đô la Mỹ / Đô la Canada', 5],
  ['NZDUSD', 'New Zealand Dollar / US Dollar', 'Đô la NZ / Đô la Mỹ', 5], ['EURJPY', 'Euro / Japanese Yen', 'Euro / Yên Nhật', 3],
  ['EURGBP', 'Euro / British Pound', 'Euro / Bảng Anh', 5], ['GBPJPY', 'British Pound / Japanese Yen', 'Bảng Anh / Yên Nhật', 3],
  ['AUDJPY', 'Australian Dollar / Japanese Yen', 'Đô la Úc / Yên Nhật', 3]];
const OTHER = [
  ['XAUUSD', 'FUT:GC', 'Gold (COMEX GC futures)', 'Vàng (hợp đồng tương lai COMEX GC)', 'commodity', 2],
  ['XAGUSD', 'FUT:SI', 'Silver (COMEX SI futures)', 'Bạc (hợp đồng tương lai COMEX SI)', 'commodity', 3],
  ['WTI', 'FUT:CL', 'WTI crude oil (NYMEX CL futures)', 'Dầu WTI (hợp đồng tương lai NYMEX CL)', 'commodity', 2],
  ['SPX500', 'FUT:ES', 'S&P 500 (CME E-mini futures)', 'S&P 500 (hợp đồng tương lai E-mini CME)', 'index', 2],
  ['NAS100', 'FUT:NQ', 'Nasdaq-100 (CME E-mini futures)', 'Nasdaq-100 (hợp đồng tương lai E-mini CME)', 'index', 2],
  ['US30', 'FUT:YM', 'Dow Jones (CBOT E-mini futures)', 'Dow Jones (hợp đồng tương lai E-mini CBOT)', 'index', 0],
  ['DE30', 'M:DAX', 'DAX 40 (cash index)', 'DAX 40 (chỉ số)', 'index', 1],
  ['JP225', 'M:N225', 'Nikkei 225 (cash index)', 'Nikkei 225 (chỉ số)', 'index', 0],
];
const VN_IDX = [['VNINDEX', 'VN-Index'], ['VN30', 'VN30 Index']];
const VN_STOCKS = 'ACB BCM BID CTG DGC FPT GAS GVR HDB HPG LPB MBB MSN MWG PLX SAB SHB SSB SSI STB TCB TPB VCB VHM VIB VIC VJC VNM VPB VRE'.split(' ');
const US = 'AAPL MSFT NVDA AMZN GOOGL META TSLA AVGO JPM NFLX AMD SPY QQQ'.split(' ');

/** The replay universe: key -> {key, id, name, vi, group, fx, dp}. Every symbol keeps its 5m bars on disk (shallow sources). */
export function replaySymbols(market) {
  const out = new Map();
  const add = (key, id, name, vi, group, fx, dp) => {
    if (market && !market.symbol(id)) return; // not in the relay catalog
    out.set(key, { key, id, name, vi: vi || name, group, fx, dp, store: true });
  };
  for (const [k, name, vi, dp] of FX) add(k, 'FX:' + k, name, vi, 'forex', true, dp);
  for (const [k, id, name, vi, group, dp] of OTHER) add(k, id, name, vi, group, false, dp);
  for (const [k, name] of VN_IDX) add(k, 'VN:' + k, name, name, 'vn', false, 2);
  for (const k of VN_STOCKS) { const s = market && market.symbol('VN:' + k); add(k, 'VN:' + k, s ? s.name : k, s ? s.name : k, 'vn', false, 2); }
  for (const k of US) { const s = market && market.symbol('US:' + k); add(k, 'US:' + k, s ? s.name : k, s ? s.name : k, 'us', false, 2); }
  return out;
}

export function normalizeBarsQuery(q, nowS) {
  const sym = String(q.get('sym') || '').toUpperCase();
  const tf = String(q.get('tf') || '5m');
  const endRaw = q.get('end');
  let end = endRaw == null || endRaw === '' ? nowS + DAY : Number(endRaw);
  const limit = q.has('limit') ? Number(q.get('limit')) : 1000;
  if (!/^[A-Z0-9]{2,10}$/.test(sym)) return { error: 'bad_symbol' };
  if (!Object.hasOwn(TFS, tf)) return { error: 'bad_timeframe' };
  if (!Number.isInteger(end) || end < 946684800 || end > nowS + 366 * DAY) return { error: 'bad_end' };
  end = Math.min(end, nowS + DAY); // forward pages (Training reads ahead) end at the forming bar
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) return { error: 'bad_limit' };
  return { sym, tf, end, limit };
}

const monthKey = (t) => new Date(t * 1000).toISOString().slice(0, 7);
const prevMonth = (mk) => { const [y, m] = mk.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
const row = (b) => [b.t, b.o, b.h, b.l, b.c, b.v];

/** Fold ascending [t,o,h,l,c,v] rows into `sec` buckets (UTC). */
export function aggregateRows(rows, sec) {
  const out = [];
  for (const r of rows) {
    const t = Math.floor(r[0] / sec) * sec;
    const last = out[out.length - 1];
    if (last && last[0] === t) { last[2] = Math.max(last[2], r[2]); last[3] = Math.min(last[3], r[3]); last[4] = r[4]; last[5] += r[5]; } else out.push([t, r[1], r[2], r[3], r[4], r[5]]);
  }
  return out;
}

/** Merge rows into an ascending, de-duplicated list (later rows win on equal t). */
export function mergeRows(a, b) {
  const m = new Map();
  for (const r of a) m.set(r[0], r);
  for (const r of b) m.set(r[0], r);
  return [...m.values()].sort((x, y) => x[0] - y[0]);
}

export class Replay {
  /** @param {{market: import('../market/index.mjs').Market, dir: string, now?: Function, log?: object}} o */
  constructor({ market, dir, now = Date.now, log = console }) {
    this.market = market;
    this.store = new DataStore({ dir, log });
    this.now = now;
    this.log = log;
    this.syms = replaySymbols(market);
    this.months = new Map(); // `${key}|${yyyy-mm}` -> {at, rows}
  }

  nowS() { return Math.floor(this.now() / 1000); }

  // ---------- monthly 5m store ----------
  async readMonth(key, mk) {
    const ck = `${key}|${mk}`;
    const hit = this.months.get(ck);
    if (hit && this.now() - hit.at < 10 * 60_000) return hit.rows;
    const rows = (await this.store.readJson(`${key}/${mk}.json`, null)) || [];
    this.months.set(ck, { at: this.now(), rows });
    if (this.months.size > 400) this.months.delete(this.months.keys().next().value);
    return rows;
  }

  async storedMonths(key) {
    return (await this.store.list(key)).map((f) => f.match(/^(\d{4}-\d{2})\.json$/)).filter(Boolean).map((m) => m[1]).sort();
  }

  /** Stored 5m rows with t < end, the last `n` of them. */
  async storeRows(key, end, n) {
    const months = await this.storedMonths(key);
    if (!months.length) return [];
    let mk = monthKey(end - 1);
    if (mk > months[months.length - 1]) mk = months[months.length - 1];
    let out = [];
    while (mk >= months[0] && out.length < n) {
      if (months.includes(mk)) out = (await this.readMonth(key, mk)).filter((r) => r[0] < end).concat(out);
      mk = prevMonth(mk);
    }
    return out.slice(-n);
  }

  /** Copy the source's recent continuous 5m window (Yahoo ~60 days, VNDirect ~90 days) into the monthly store. Closed bars only. */
  async sync(key) {
    const s = this.syms.get(key);
    if (!s || !s.store) return { key, skipped: true };
    const meta = this.market.symbol(s.id);
    const nowS = this.nowS();
    const bars = meta.up === 'vn' ? await this.market.vnBars(meta.us, '5m', nowS - 85 * DAY, nowS + 60) : await this.market.yahooBars(meta.us, '5m', nowS - 59 * DAY, nowS + 60);
    const closed = bars.filter((b) => b.t + 300 <= nowS).map(row);
    if (!closed.length) return { key, added: 0 };
    const byMonth = new Map();
    for (const r of closed) { const mk = monthKey(r[0]); if (!byMonth.has(mk)) byMonth.set(mk, []); byMonth.get(mk).push(r); }
    let added = 0;
    for (const [mk, rows] of byMonth) {
      const old = (await this.store.readJson(`${key}/${mk}.json`, null)) || [];
      const merged = mergeRows(old, rows);
      added += merged.length - old.length;
      await this.store.writeJson(`${key}/${mk}.json`, merged, { validate: (x) => Array.isArray(x) && x.length > 0 });
      this.months.delete(`${key}|${mk}`);
    }
    // prune months older than KEEP_MONTHS
    const months = await this.storedMonths(key);
    for (const mk of months.slice(0, Math.max(0, months.length - KEEP_MONTHS))) await this.store.remove(`${key}/${mk}.json`);
    return { key, added, months: Object.fromEntries([...byMonth].map(([k, v]) => [k, v.length])) };
  }

  async syncAll() {
    const out = [];
    for (const [key, s] of this.syms) {
      if (!s.store) continue;
      try { out.push(await this.sync(key)); } catch (e) { out.push({ key, error: e.message }); }
    }
    this._manifest = null;
    const failed = out.filter((x) => x.error);
    if (failed.length === out.length && out.length) throw new Error('replay sync: every symbol failed (' + failed[0].error + ')');
    return { symbols: out.length, failed: failed.map((x) => x.key), added: out.reduce((a, x) => a + (x.added || 0), 0) };
  }

  // ---------- bars ----------
  /** [[t,o,h,l,c,v]] ascending, t < end, at most `limit` rows. */
  async bars(key, tf, end, limit) {
    const s = this.syms.get(key);
    if (!s) { const e = new Error('unknown_symbol'); e.status = 404; throw e; }
    const nowS = this.nowS();
    const relay = async (rtf, n, to) => {
      const latest = to > nowS;
      const r = await this.market.bars(s.id, rtf, { limit: Math.min(MAX_LIMIT, n), to: latest ? null : to });
      return r.bars.filter((b) => b.t < to).map(row);
    };
    let rows;
    if (tf === '4h') rows = aggregateRows(await relay('1h', limit * 4 + 4, end), TFS['4h']);
    else if (s.store && (tf === '5m' || tf === '15m' || tf === '30m')) {
      const k = TFS[tf] / 300;
      const need = limit * k + k;
      let base = await this.storeRows(key, end, need);
      const lastT = base.length ? base[base.length - 1][0] : 0;
      // bars newer than the store (the forming bar and anything after the last sync) come from the relay
      if (end > lastT + 300 && end > nowS - 55 * DAY) {
        try {
          const recent = (await relay('5m', Math.min(MAX_LIMIT, need), end)).filter((r) => r[0] > lastT);
          base = mergeRows(base, recent).slice(-need);
        } catch (e) { if (!base.length) throw e; }
      }
      rows = k === 1 ? base : aggregateRows(base, TFS[tf]);
    } else rows = await relay(tf, limit, end);
    return rows.filter((r) => r[0] < end).slice(-limit);
  }

  // ---------- manifest ----------
  async manifest() {
    if (this._manifest && this.now() - this._manifest.at < 5 * 60_000) return this._manifest.data;
    const nowS = this.nowS();
    const symbols = {};
    for (const [key, s] of this.syms) {
      let first, last = null;
      const months = await this.storedMonths(key);
      if (months.length) {
        const a = await this.readMonth(key, months[0]), b = await this.readMonth(key, months[months.length - 1]);
        first = a.length ? a[0][0] : undefined; last = b.length ? b[b.length - 1][0] : null;
      }
      if (first == null) first = nowS - 55 * DAY; // before the first sync: inside the relay's own window
      symbols[key] = { first, last, fx: s.fx, label: key, name: s.name, vi: s.vi, group: s.group, src: s.id, dp: s.dp };
    }
    const data = { v: 1, tf: '5m', updated: new Date(this.now()).toISOString(), symbols };
    this._manifest = { at: this.now(), data };
    return data;
  }
}

