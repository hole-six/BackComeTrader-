// Candle cache for the chart's two browser-side feeds (Hyperliquid, Binance spot): the first page of a chart is answered
// from our own memory (tens of ms from Vietnam) instead of waiting for several requests to a far-away provider. Closed
// candles never change, so a refresh only asks for the tail. The chart then patches the newest bars straight from the
// provider and keeps its own live socket, so a cached page is never what the trader reads as "now".
// Upstream use is bounded: one request per series per refresh, in-flight de-duplication and a per-minute budget.
import { UpstreamError } from './index.mjs';

export const CANDLE_TFS = { '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '8h': 28800, '12h': 43200, '1d': 86400, '3d': 259200, '1w': 604800 };
const REF = { hl: /^(?:xyz:)?[A-Za-z0-9]{1,16}$/, bn: /^[A-Z0-9]{5,20}$/ };
const SIZES = [500, 1000, 1500];
const FRESH_MS = 3000, STALE_MAX_MS = 120_000, MAX_SERIES = 200, PER_MIN = 90, TIMEOUT_MS = 8000;
// the series most people open: kept warm while the chart is in use
export const POPULAR = [['hl', 'xyz:GOLD'], ['hl', 'xyz:SILVER'], ['bn', 'BTCUSDT'], ['bn', 'ETHUSDT']];
const POPULAR_TFS = ['5m', '15m', '1h', '4h', '1d'];
const WARM_EVERY_MS = 60_000, WARM_WHILE_MS = 30 * 60_000;

export class CandleCache {
  constructor({ fetchImpl = globalThis.fetch, now = Date.now, log = console } = {}) {
    this.fetchImpl = fetchImpl; this.now = now; this.log = log;
    this.series = new Map();   // key -> { at, size, bars: [[t, o, h, l, c, v]] }
    this.inflight = new Map();
    this.calls = [];
    this.usedAt = 0;
    this.timer = null;
  }

  valid(src, ref, tf) { return Object.hasOwn(REF, src) && REF[src].test(ref) && Object.hasOwn(CANDLE_TFS, tf); }

  /** { at, bars } with the newest `limit` candles; `at` is when the tail was last read from the provider. */
  async get(src, ref, tf, limit) {
    this.usedAt = this.now();
    const size = SIZES.find((n) => n >= limit) || SIZES.at(-1);
    const key = `${src}|${ref}|${tf}`;
    const have = this.series.get(key);
    const out = (s) => ({ at: s.at, bars: s.bars.slice(-limit) });
    if (have && have.size >= size) {
      const age = this.now() - have.at;
      if (age < FRESH_MS) return out(have);
      if (age < Math.min(STALE_MAX_MS, CANDLE_TFS[tf] * 1000)) {
        this.refresh(key, src, ref, tf, size).catch((e) => this.log.warn?.('[candles]', e.message));
        return out(have);
      }
    }
    return out(await this.refresh(key, src, ref, tf, size));
  }

  refresh(key, src, ref, tf, size) {
    const running = this.inflight.get(key);
    if (running && running.size >= size) return running.p;
    const p = this.load(key, src, ref, tf, size).finally(() => { if (this.inflight.get(key)?.p === p) this.inflight.delete(key); });
    this.inflight.set(key, { size, p });
    return p;
  }

  async load(key, src, ref, tf, size) {
    const have = this.series.get(key);
    const sec = CANDLE_TFS[tf];
    const gap = have && have.bars.length ? Math.ceil((this.now() / 1000 - have.bars.at(-1)[0]) / sec) + 2 : Infinity;
    const tailOnly = have && have.size >= size && gap < 400;
    const want = Math.max(size, have?.size || 0);
    const fresh = await this.upstream(src, ref, tf, tailOnly ? Math.max(3, gap) : want);
    let bars = fresh;
    if (tailOnly && fresh.length) bars = have.bars.filter((b) => b[0] < fresh[0][0]).concat(fresh).slice(-want);
    else if (tailOnly) bars = have.bars;
    if (!bars.length) throw new UpstreamError('no candles', 404);
    const entry = { at: this.now(), size: want, bars };
    this.series.delete(key);
    this.series.set(key, entry);
    if (this.series.size > MAX_SERIES) this.series.delete(this.series.keys().next().value);
    return entry;
  }

  budget() {
    const t = this.now();
    while (this.calls.length && this.calls[0] <= t - 60_000) this.calls.shift();
    if (this.calls.length >= PER_MIN) throw new UpstreamError('candle budget used up', 429);
    this.calls.push(t);
  }

  async upstream(src, ref, tf, n) {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    if (src === 'hl') {
      this.budget();
      const end = this.now();
      const r = await this.fetchImpl('https://api.hyperliquid.xyz/info', {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal,
        body: JSON.stringify({ type: 'candleSnapshot', req: { coin: ref, interval: tf, startTime: Math.max(0, end - n * CANDLE_TFS[tf] * 1000), endTime: end } }),
      });
      if (!r.ok) throw new UpstreamError(`hyperliquid ${r.status}`, r.status);
      const rows = await r.json();
      return (Array.isArray(rows) ? rows : []).map((c) => [c.t / 1000, +c.o, +c.h, +c.l, +c.c, +c.v]);
    }
    let out = [], end = 0, left = n;   // Binance serves at most 1000 per request
    while (left > 0) {
      const take = Math.min(1000, left);
      this.budget();
      const r = await this.fetchImpl(`https://data-api.binance.vision/api/v3/klines?symbol=${ref}&interval=${tf}&limit=${take}${end ? `&endTime=${end}` : ''}`, { signal });
      if (!r.ok) throw new UpstreamError(`binance ${r.status}`, r.status === 400 ? 404 : r.status);
      const rows = await r.json();
      const bars = (Array.isArray(rows) ? rows : []).map((k) => [k[0] / 1000, +k[1], +k[2], +k[3], +k[4], +k[5]]);
      out = bars.concat(out); left -= take;
      if (bars.length < take) break;
      end = bars[0][0] * 1000 - 1;
    }
    return out;
  }

  /** Keep the popular series warm, only while somebody has used the chart in the last half hour. */
  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.warm(), WARM_EVERY_MS);
    this.timer.unref?.();
  }
  async warm() {
    if (!this.usedAt || this.now() - this.usedAt > WARM_WHILE_MS) return;
    for (const [src, ref] of POPULAR) {
      for (const tf of POPULAR_TFS) {
        try { await this.refresh(`${src}|${ref}|${tf}`, src, ref, tf, 1000); } catch (e) { this.log.warn?.('[candles] warm', e.message); return; }
      }
    }
  }
  stop() { clearInterval(this.timer); this.timer = null; }
}
