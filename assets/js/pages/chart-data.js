/* BackComTrader chart — market data adapter layer.
 *
 * Every feed the chart uses goes through window.BCChartData. Feeds are "providers" registered with
 * registerProvider(name, impl); a symbol in the catalog names its provider + provider-specific ref.
 * To swap a feed later (e.g. a paid FX feed or your own backend), register a new provider with the
 * same interface and point the catalog entries at it — chart.js never talks to an exchange directly.
 *
 * Provider interface (all times are UNIX seconds, bars are {time, open, high, low, close, volume}):
 *   intervals: { '<tf id>': '<provider interval>' | { base: '<tf id>' } }   // base => aggregate locally
 *   history(ref, providerInterval, { endSec, limit, tfSec }) -> Promise<bar[]>   (ascending, may be empty)
 *   stream(ref, providerInterval, onBar) -> unsubscribe()                         (onBar(bar) for live candle)
 *   quotes(refs) -> Promise<{ [ref]: { last, chgPct, high, low, vol } }>          (24h snapshot)
 *   streamQuotes(refs, onQuote) -> unsubscribe()                                  (onQuote(ref, {last, ...}))
 *
 * Public, keyless, CORS-enabled sources used (verified 2026-12-01):
 *   binance      https://api.binance.com/api/v3 (+ data-api.binance.vision fallback), wss://stream.binance.com:9443/ws
 *   hyperliquid  https://api.hyperliquid.xyz/info (POST), wss://api.hyperliquid.xyz/ws — HIP-3 "xyz" perps give gold,
 *                silver, oil, EURUSD, GBPUSD, USDJPY, S&P 500, Nasdaq-100, Nikkei 225 (perp prices track the oracle,
 *                they are a reference quote, not a broker feed)
 *   ecb          https://api.frankfurter.dev/v1 — ECB daily reference rates (daily closes only) for other FX majors
 */
(function () {
  'use strict';

  // ---------- timeframes ----------
  const TF = [
    { id: '1m', sec: 60, g: 'min' }, { id: '3m', sec: 180, g: 'min' }, { id: '5m', sec: 300, g: 'min' },
    { id: '15m', sec: 900, g: 'min' }, { id: '30m', sec: 1800, g: 'min' },
    { id: '1h', sec: 3600, g: 'hour' }, { id: '2h', sec: 7200, g: 'hour' }, { id: '4h', sec: 14400, g: 'hour' },
    { id: '6h', sec: 21600, g: 'hour' }, { id: '8h', sec: 28800, g: 'hour' }, { id: '12h', sec: 43200, g: 'hour' },
    { id: '1d', sec: 86400, g: 'day' }, { id: '3d', sec: 259200, g: 'day' },
    { id: '1w', sec: 604800, g: 'week' }, { id: '1M', sec: 2592000, g: 'month' },
  ];
  const TF_BY_ID = Object.fromEntries(TF.map((t) => [t.id, t]));
  function normTf(s) {
    if (!s) return null;
    s = String(s).trim();
    if (TF_BY_ID[s]) return s;
    const m = s.match(/^(\d+)\s*([a-zA-Z]+)$/);
    if (!m) return null;
    let [, n, u] = m;
    if (u === 'M' || /^mo/i.test(u)) u = 'M';
    else if (/^m/i.test(u)) u = 'm';
    else if (/^h/i.test(u)) u = 'h';
    else if (/^d/i.test(u)) u = 'd';
    else if (/^w/i.test(u)) u = 'w';
    const id = n + u;
    return TF_BY_ID[id] ? id : null;
  }

  // ---------- symbol catalog ----------
  // cat: crypto | forex | commodity | index | stock.  dp: price decimals (omit => auto from price)
  const C = (id, name, cat, provider, ref, extra) => Object.assign({ id, name, cat, provider, ref }, extra || {});
  const HL_NOTE = { vi: 'Giá hợp đồng vĩnh cửu Hyperliquid (xyz) — giá tham chiếu, có thể lệch nhẹ so với báo giá của sàn.',
    en: 'Hyperliquid (xyz) perpetual price — a reference quote that can differ slightly from your broker.' };
  const ECB_NOTE = { vi: 'Tỷ giá tham chiếu ECB, chỉ có nến ngày (D/W/M).', en: 'ECB reference rate, daily bars only (D/W/M).' };
  const SYMBOLS = [
    C('XAUUSD', 'Gold / US Dollar', 'commodity', 'hyperliquid', 'xyz:GOLD', { dp: 2, vi: 'Vàng / Đô la Mỹ', note: HL_NOTE,
      fallback: { provider: 'binance', ref: 'PAXGUSDT', label: 'PAXG/USDT', note: { vi: 'Đang dùng PAXG/USDT (token vàng trên Binance) làm giá thay thế XAUUSD.', en: 'Using PAXG/USDT (gold token on Binance) as an XAUUSD proxy.' } } }),
    C('XAGUSD', 'Silver / US Dollar', 'commodity', 'hyperliquid', 'xyz:SILVER', { dp: 3, vi: 'Bạc / Đô la Mỹ', note: HL_NOTE }),
    C('WTI', 'WTI Crude Oil', 'commodity', 'hyperliquid', 'xyz:CL', { dp: 2, vi: 'Dầu thô WTI', note: HL_NOTE }),
    C('BRENT', 'Brent Crude Oil', 'commodity', 'hyperliquid', 'xyz:BRENTOIL', { dp: 2, vi: 'Dầu Brent', note: HL_NOTE }),
    C('COPPER', 'Copper', 'commodity', 'hyperliquid', 'xyz:COPPER', { dp: 4, vi: 'Đồng', note: HL_NOTE }),
    C('NATGAS', 'Natural Gas', 'commodity', 'hyperliquid', 'xyz:NATGAS', { dp: 3, vi: 'Khí tự nhiên', note: HL_NOTE }),
    C('EURUSD', 'Euro / US Dollar', 'forex', 'hyperliquid', 'xyz:EUR', { dp: 5, vi: 'Euro / Đô la Mỹ', note: HL_NOTE }),
    C('GBPUSD', 'British Pound / US Dollar', 'forex', 'hyperliquid', 'xyz:GBP', { dp: 5, vi: 'Bảng Anh / Đô la Mỹ', note: HL_NOTE }),
    C('USDJPY', 'US Dollar / Japanese Yen', 'forex', 'hyperliquid', 'xyz:JPY', { dp: 3, vi: 'Đô la Mỹ / Yên Nhật', note: HL_NOTE }),
    C('AUDUSD', 'Australian Dollar / US Dollar', 'forex', 'ecb', 'AUD/USD', { dp: 5, vi: 'Đô la Úc / Đô la Mỹ', note: ECB_NOTE, daily: true }),
    C('USDCAD', 'US Dollar / Canadian Dollar', 'forex', 'ecb', 'USD/CAD', { dp: 5, vi: 'Đô la Mỹ / Đô la Canada', note: ECB_NOTE, daily: true }),
    C('USDCHF', 'US Dollar / Swiss Franc', 'forex', 'ecb', 'USD/CHF', { dp: 5, vi: 'Đô la Mỹ / Franc Thụy Sĩ', note: ECB_NOTE, daily: true }),
    C('NZDUSD', 'New Zealand Dollar / US Dollar', 'forex', 'ecb', 'NZD/USD', { dp: 5, vi: 'Đô la New Zealand / Đô la Mỹ', note: ECB_NOTE, daily: true }),
    C('EURJPY', 'Euro / Japanese Yen', 'forex', 'ecb', 'EUR/JPY', { dp: 3, vi: 'Euro / Yên Nhật', note: ECB_NOTE, daily: true }),
    C('US500', 'S&P 500 Index', 'index', 'hyperliquid', 'xyz:SP500', { dp: 1, vi: 'Chỉ số S&P 500', note: HL_NOTE }),
    C('NAS100', 'Nasdaq-100 Index', 'index', 'hyperliquid', 'xyz:XYZ100', { dp: 1, vi: 'Chỉ số Nasdaq-100', note: HL_NOTE }),
    C('JP225', 'Nikkei 225 Index', 'index', 'hyperliquid', 'xyz:JP225', { dp: 0, vi: 'Chỉ số Nikkei 225', note: HL_NOTE }),
    C('KR200', 'KOSPI 200 Index', 'index', 'hyperliquid', 'xyz:KR200', { dp: 2, vi: 'Chỉ số KOSPI 200', note: HL_NOTE }),
    C('BTCUSDT', 'Bitcoin / Tether', 'crypto', 'binance', 'BTCUSDT', { short: 'BTC' }),
    C('ETHUSDT', 'Ethereum / Tether', 'crypto', 'binance', 'ETHUSDT', { short: 'ETH' }),
    C('BNBUSDT', 'BNB / Tether', 'crypto', 'binance', 'BNBUSDT', { short: 'BNB' }),
    C('SOLUSDT', 'Solana / Tether', 'crypto', 'binance', 'SOLUSDT', { short: 'SOL' }),
    C('XRPUSDT', 'XRP / Tether', 'crypto', 'binance', 'XRPUSDT', { short: 'XRP' }),
    C('DOGEUSDT', 'Dogecoin / Tether', 'crypto', 'binance', 'DOGEUSDT', { short: 'DOGE' }),
    C('ADAUSDT', 'Cardano / Tether', 'crypto', 'binance', 'ADAUSDT', { short: 'ADA' }),
    C('TRXUSDT', 'TRON / Tether', 'crypto', 'binance', 'TRXUSDT', { short: 'TRX' }),
    C('LINKUSDT', 'Chainlink / Tether', 'crypto', 'binance', 'LINKUSDT', { short: 'LINK' }),
    C('AVAXUSDT', 'Avalanche / Tether', 'crypto', 'binance', 'AVAXUSDT', { short: 'AVAX' }),
    C('SUIUSDT', 'Sui / Tether', 'crypto', 'binance', 'SUIUSDT', { short: 'SUI' }),
    C('TONUSDT', 'Toncoin / Tether', 'crypto', 'binance', 'TONUSDT', { short: 'TON' }),
    C('LTCUSDT', 'Litecoin / Tether', 'crypto', 'binance', 'LTCUSDT', { short: 'LTC' }),
    C('DOTUSDT', 'Polkadot / Tether', 'crypto', 'binance', 'DOTUSDT', { short: 'DOT' }),
    C('PAXGUSDT', 'PAX Gold / Tether', 'crypto', 'binance', 'PAXGUSDT', { short: 'PAXG', vi: 'PAX Gold (token vàng) / Tether' }),
    C('AAPL', 'Apple Inc.', 'stock', 'hyperliquid', 'xyz:AAPL', { dp: 2, note: HL_NOTE }),
    C('NVDA', 'NVIDIA Corp.', 'stock', 'hyperliquid', 'xyz:NVDA', { dp: 2, note: HL_NOTE }),
    C('TSLA', 'Tesla Inc.', 'stock', 'hyperliquid', 'xyz:TSLA', { dp: 2, note: HL_NOTE }),
    C('MSFT', 'Microsoft Corp.', 'stock', 'hyperliquid', 'xyz:MSFT', { dp: 2, note: HL_NOTE }),
    C('AMZN', 'Amazon.com Inc.', 'stock', 'hyperliquid', 'xyz:AMZN', { dp: 2, note: HL_NOTE }),
    C('GOOGL', 'Alphabet Inc.', 'stock', 'hyperliquid', 'xyz:GOOGL', { dp: 2, note: HL_NOTE }),
    C('META', 'Meta Platforms Inc.', 'stock', 'hyperliquid', 'xyz:META', { dp: 2, note: HL_NOTE }),
  ];
  const SYM_BY_ID = Object.fromEntries(SYMBOLS.map((s) => [s.id, s]));
  const SRC_TAG = { binance: 'BN', hyperliquid: 'HL', ecb: 'ECB', ratio: 'R' };
  SYMBOLS.forEach((s) => { s.src = SRC_TAG[s.provider]; s.kind = s.daily ? 'daily' : 'crypto'; });
  // reverse map of provider refs (xyz:GOLD -> XAUUSD) for prefixed input such as "xyz:GOLD", "bn:BTCUSDT", "fx:EURUSD"
  const REF_TO_ID = {}; SYMBOLS.forEach((s) => { REF_TO_ID[String(s.ref).toUpperCase()] = s.id; });
  const RATIO = {};
  function ratioSym(a, b) {
    const A = resolve(a), B = resolve(b); if (!A || !B || A.id === B.id || A.provider === 'ratio' || B.provider === 'ratio') return null;
    const id = 'R:' + A.id + ',' + B.id;
    if (!RATIO[id]) RATIO[id] = { id, name: A.id + ' / ' + B.id, short: A.id + '/' + B.id, cat: 'ratio', provider: 'ratio', ref: id, legs: [A.id, B.id], src: 'R', kind: A.daily || B.daily ? 'daily' : 'ratio', daily: !!(A.daily || B.daily) };
    return RATIO[id];
  }
  function addDynamic(list) { for (const x of list) { if (SYM_BY_ID[x.id]) continue; const s = C(x.id, x.name, x.cat, x.provider, x.ref, { short: x.short, dyn: true }); s.src = SRC_TAG[s.provider]; s.kind = 'crypto'; SYMBOLS.push(s); SYM_BY_ID[s.id] = s; REF_TO_ID[String(s.ref).toUpperCase()] = s.id; } }
  const ALIASES = { GOLD: 'XAUUSD', XAU: 'XAUUSD', SILVER: 'XAGUSD', XAG: 'XAGUSD', SPX: 'US500', SP500: 'US500', NDX: 'NAS100',
    NASDAQ: 'NAS100', USOIL: 'WTI', UKOIL: 'BRENT', NIKKEI: 'JP225', VANG: 'XAUUSD', BAC: 'XAGUSD' };
  function resolve(id) {
    if (!id) return null;
    if (typeof id === 'object' && id.id) return id;
    let raw = String(id).trim();
    const rm = raw.match(/^r:([^,]+),(.+)$/i); if (rm) return ratioSym(rm[1], rm[2]);
    if (raw.includes('/')) { const [a, b] = raw.split('/'); const direct = SYM_BY_ID[(a + b).toUpperCase()]; if (direct) return direct; const r = ratioSym(a, b); if (r) return r; }
    const pm = raw.match(/^([a-z]+):(.+)$/i);
    if (pm) { const p = pm[1].toLowerCase(), rest = pm[2].toUpperCase(); if (p === 'xyz' && REF_TO_ID['XYZ:' + rest]) return SYM_BY_ID[REF_TO_ID['XYZ:' + rest]]; raw = rest; }
    if (REF_TO_ID[raw.toUpperCase()]) return SYM_BY_ID[REF_TO_ID[raw.toUpperCase()]];
    const u = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (SYM_BY_ID[u]) return SYM_BY_ID[u];
    if (ALIASES[u]) return SYM_BY_ID[ALIASES[u]];
    if (SYM_BY_ID[u + 'USDT']) return SYM_BY_ID[u + 'USDT'];
    return null;
  }
  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
  function search(q, cat) {
    const f = fold(q).trim();
    return SYMBOLS.filter((s) => (!cat || cat === 'all' || s.cat === cat) &&
      (!f || fold(s.id).includes(f) || fold(s.name).includes(f) || fold(s.vi).includes(f) || fold(s.short).includes(f) ||
        Object.entries(ALIASES).some(([a, t]) => t === s.id && fold(a).startsWith(f))))
      .sort((a, b) => (fold(b.id).startsWith(f) ? 1 : 0) - (fold(a.id).startsWith(f) ? 1 : 0));
  }

  // ---------- helpers ----------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const LIMITS = { 'api.hyperliquid.xyz': 3, 'api.binance.com': 6, 'data-api.binance.vision': 6 };
  const active = {}, queue = {};
  function slot(host) {
    const max = LIMITS[host] || 6; active[host] = active[host] || 0;
    if (active[host] < max) { active[host]++; return Promise.resolve(); }
    return new Promise((r) => (queue[host] = queue[host] || []).push(r));
  }
  function release(host) { const q = queue[host]; if (q && q.length) q.shift()(); else active[host] = Math.max(0, (active[host] || 1) - 1); }
  async function limitedFetch(u, opt) { let host = ''; try { host = new URL(u).host; } catch (e) { /* relative */ } await slot(host); try { return await fetch(u, opt); } finally { release(host); } }
  // Retry up to 3 attempts on 5xx / 429 (waits 3 s, 5 s); other 4xx fail at once; network errors move to the next URL.
  async function getJSON(urls, opt) {
    let err;
    for (const u of [].concat(urls)) {
      for (let i = 0; i < 3; i++) {
        try {
          const r = await limitedFetch(u, opt);
          if (r.ok) return await r.json();
          err = new Error(r.status + ' ' + u); err.status = r.status;
          if (r.status < 500 && r.status !== 429) throw err;
          if (i < 2) await sleep(3000 + 2000 * i);
        } catch (e) { err = e; if (e.name === 'AbortError' || !e.status || (e.status < 500 && e.status !== 429)) break; }
      }
      if (err && err.name === 'AbortError') break;
    }
    throw err;
  }
  function bucketStart(t, sec) {
    if (sec >= 2592000) { const d = new Date(t * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000; }
    if (sec === 604800) return Math.floor((t - 345600) / 604800) * 604800 + 345600; // weeks start Monday 00:00 UTC
    return Math.floor(t / sec) * sec;
  }
  function aggregate(bars, sec) {
    const out = [];
    for (const b of bars) {
      const t = bucketStart(b.time, sec);
      const last = out[out.length - 1];
      if (last && last.time === t) {
        last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low);
        last.close = b.close; last.volume += b.volume;
      } else out.push({ time: t, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume });
    }
    return out;
  }

  // Small reconnecting WebSocket hub (one socket per provider, ref-counted subscriptions).
  // Outgoing (un)subscribe messages are coalesced (batch) and rate-limited: Binance drops connections that
  // send more than 5 messages per second.
  const HUBS = [];
  function WsHub(url, { sub, unsub, batchSub, batchUnsub, route, ping, rate = 4 }) {
    let ws = null, open = false, retry = 0, pingT = null, flushT = 0, drainT = 0, paused = false, idleT = 0;
    const subs = new Map(); // key -> {arg, handlers:Set}
    const pSub = new Map(), pUnsub = new Map(), outq = [];
    const ready = () => open && ws && ws.readyState === 1;
    function connect() {
      if (ws || paused) return;
      try { ws = new WebSocket(url); } catch (e) { return schedule(); }
      ws.onopen = () => {
        open = true; retry = 0; outq.length = 0; pUnsub.clear();
        for (const [key, s] of subs) pSub.set(key, s.arg);
        flush();
        if (ping) pingT = setInterval(() => { if (ready()) ws.send(JSON.stringify(ping)); }, 30000);
      };
      ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch (er) { return; }
        const hit = route(m);
        if (!hit) return;
        const s = subs.get(hit.key);
        if (s) s.handlers.forEach((h) => { try { h(hit.data); } catch (er) { console.error(er); } });
      };
      ws.onclose = () => { open = false; ws = null; clearInterval(pingT); if (subs.size && !paused) schedule(); };
      ws.onerror = () => { try { ws.close(); } catch (e) { /* noop */ } };
    }
    // reconnect backoff: 1 s doubling to 30 s, reset on open
    function schedule() { if (paused) return; setTimeout(connect, Math.min(30000, 1000 * 2 ** retry++)); }
    function idle() { clearTimeout(idleT); idleT = setTimeout(() => { if (!subs.size && ws) { try { ws.close(); } catch (e) { /* noop */ } } }, 5000); }
    function kick() { if (!flushT) flushT = setTimeout(flush, 40); }
    function flush() {
      clearTimeout(flushT); flushT = 0;
      if (!ready()) return;
      if (batchSub) {
        if (pUnsub.size) outq.push(batchUnsub([...pUnsub.keys()]));
        if (pSub.size) outq.push(batchSub([...pSub.keys()]));
      } else {
        for (const [k, arg] of pUnsub) outq.push(unsub(arg, k));
        for (const [k, arg] of pSub) outq.push(sub(arg, k));
      }
      pSub.clear(); pUnsub.clear(); drain();
    }
    function drain() {
      if (drainT || !outq.length) return;
      if (!ready()) { outq.length = 0; return; }
      ws.send(JSON.stringify(outq.shift()));
      drainT = setTimeout(() => { drainT = 0; drain(); }, 1000 / rate);
    }
    HUBS.push({ url, pause() { paused = true; if (ws) { try { ws.close(); } catch (e) { /* noop */ } } }, resume() { paused = false; retry = 0; if (subs.size) connect(); }, get open() { return ready(); }, get size() { return subs.size; } });
    return {
      add(key, arg, handler) {
        let s = subs.get(key);
        if (!s) { s = { arg, handlers: new Set() }; subs.set(key, s); pUnsub.delete(key); pSub.set(key, arg); kick(); }
        s.handlers.add(handler);
        connect();
        return () => {
          s.handlers.delete(handler);
          if (!s.handlers.size && subs.get(key) === s) {
            subs.delete(key);
            if (pSub.has(key)) pSub.delete(key); else if (unsub || batchUnsub) { pUnsub.set(key, arg); kick(); }
            if (!subs.size) idle();
          }
        };
      },
    };
  }

  // ---------- provider: Binance spot ----------
  const BN_REST = ['https://api.binance.com/api/v3', 'https://data-api.binance.vision/api/v3'];
  let bnId = 1;
  const bnHub = WsHub('wss://stream.binance.com:9443/ws', {
    batchSub: (keys) => ({ method: 'SUBSCRIBE', params: keys, id: bnId++ }),
    batchUnsub: (keys) => ({ method: 'UNSUBSCRIBE', params: keys, id: bnId++ }),
    route: (m) => {
      if (m.e === 'kline') return { key: m.s.toLowerCase() + '@kline_' + m.k.i, data: m.k };
      if (m.e === '24hrMiniTicker') return { key: m.s.toLowerCase() + '@miniTicker', data: m };
      if (m.e === 'aggTrade') return { key: m.s.toLowerCase() + '@aggTrade', data: m };
      return null;
    },
  });
  const binance = {
    label: 'Binance',
    intervals: Object.fromEntries(TF.map((t) => [t.id, t.id])),
    async history(ref, iv, { endSec, limit }) {
      // Binance serves at most 1000 klines per request: page backwards for deeper loads (up to 5000)
      let want = Math.min(5000, limit || 1000), end = endSec ? endSec * 1000 - 1 : 0, out = [];
      while (want > 0) {
        const n = Math.min(1000, want);
        const q = `/klines?symbol=${ref}&interval=${iv}&limit=${n}` + (end ? `&endTime=${end}` : '');
        const rows = await getJSON(BN_REST.map((b) => b + q));
        const bars = rows.map((k) => ({ time: k[0] / 1000, open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] }));
        out = bars.concat(out); want -= n;
        if (bars.length < n) break;
        end = bars[0].time * 1000 - 1;
      }
      return out;
    },
    stream(ref, iv, onBar) {
      return bnHub.add(ref.toLowerCase() + '@kline_' + iv, null, (k) =>
        onBar({ time: k.t / 1000, open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v }));
    },
    async quotes(refs) {
      const rows = await getJSON(BN_REST.map((b) => b + '/ticker/24hr?symbols=' + encodeURIComponent(JSON.stringify(refs))));
      const out = {};
      for (const r of rows) out[r.symbol] = { last: +r.lastPrice, chgPct: +r.priceChangePercent, high: +r.highPrice, low: +r.lowPrice, vol: +r.quoteVolume, open: +r.openPrice };
      return out;
    },
    streamQuotes(refs, onQuote) {
      const offs = refs.map((ref) => bnHub.add(ref.toLowerCase() + '@miniTicker', null, (m) =>
        onQuote(ref, { last: +m.c, open: +m.o, chgPct: (m.c - m.o) / m.o * 100, high: +m.h, low: +m.l, vol: +m.q })));
      return () => offs.forEach((f) => f());
    },
  };

  // ---------- provider: Hyperliquid (HIP-3 xyz dex) ----------
  const HL = 'https://api.hyperliquid.xyz/info';
  const hlPost = (body) => getJSON(HL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const hlHub = WsHub('wss://api.hyperliquid.xyz/ws', {
    sub: (a) => ({ method: 'subscribe', subscription: a }),
    unsub: (a) => ({ method: 'unsubscribe', subscription: a }),
    route: (m) => {
      if (m.channel === 'candle') return { key: 'candle:' + m.data.s + ':' + m.data.i, data: m.data };
      if (m.channel === 'allMids') return { key: 'mids:' + (m.data.dex || ''), data: m.data.mids };
      return null;
    },
    ping: { method: 'ping' }, rate: 20,
  });
  const hlBar = (c) => ({ time: c.t / 1000, open: +c.o, high: +c.h, low: +c.l, close: +c.c, volume: +c.v });
  const hlCtx = { at: 0, data: null, p: null };
  async function hlContexts(dex) {
    if (hlCtx.data && Date.now() - hlCtx.at < 60000) return hlCtx.data;
    if (hlCtx.p) return hlCtx.p;
    hlCtx.p = hlPost({ type: 'metaAndAssetCtxs', dex }).then(([meta, ctxs]) => {
      const out = {};
      meta.universe.forEach((u, i) => { out[u.name] = ctxs[i]; });
      hlCtx.data = out; hlCtx.at = Date.now(); hlCtx.p = null;
      return out;
    }).catch((e) => { hlCtx.p = null; throw e; });
    return hlCtx.p;
  }
  const hyperliquid = {
    label: 'Hyperliquid',
    intervals: Object.assign(Object.fromEntries(TF.map((t) => [t.id, t.id])), { '6h': { base: '2h' } }),
    async history(ref, iv, { endSec, limit, tfSec }) {
      const end = endSec ? endSec * 1000 - 1 : Date.now();
      const n = Math.min(5000, limit || 1500);
      const start = end - n * tfSec * 1000;
      const rows = await hlPost({ type: 'candleSnapshot', req: { coin: ref, interval: iv, startTime: Math.max(0, start), endTime: end } });
      return (rows || []).map(hlBar);
    },
    stream(ref, iv, onBar) {
      return hlHub.add('candle:' + ref + ':' + iv, { type: 'candle', coin: ref, interval: iv }, (c) => onBar(hlBar(c)));
    },
    async quotes(refs) {
      const ctx = await hlContexts('xyz');
      const out = {};
      for (const ref of refs) {
        const c = ctx[ref]; if (!c) continue;
        const last = +(c.midPx || c.markPx), prev = +c.prevDayPx;
        out[ref] = { last, prev, chgPct: prev ? (last - prev) / prev * 100 : 0, vol: +c.dayNtlVlm };
      }
      return out;
    },
    streamQuotes(refs, onQuote) {
      const set = new Set(refs);
      return hlHub.add('mids:xyz', { type: 'allMids', dex: 'xyz' }, (mids) => {
        const prevs = hlCtx.data || {};
        for (const ref of set) {
          if (mids[ref] == null) continue;
          const last = +mids[ref], prev = prevs[ref] ? +prevs[ref].prevDayPx : 0;
          onQuote(ref, { last, prev, chgPct: prev ? (last - prev) / prev * 100 : undefined });
        }
      });
    },
  };

  // ---------- provider: ECB reference rates via Frankfurter (daily closes) ----------
  const FX = 'https://api.frankfurter.dev/v1';
  const ecbCache = {};
  async function ecbSeries(ref) {
    if (ecbCache[ref]) return ecbCache[ref];
    const [base, quote] = ref.split('/');
    const from = new Date(Date.now() - 6 * 365 * 86400000).toISOString().slice(0, 10);
    ecbCache[ref] = getJSON(`${FX}/${from}..?base=${base}&symbols=${quote}`).then((j) => {
      const days = Object.keys(j.rates).sort();
      const out = [];
      let prev = null;
      for (const d of days) {
        const c = j.rates[d][quote];
        const o = prev == null ? c : prev;
        out.push({ time: Date.parse(d + 'T00:00:00Z') / 1000, open: o, high: Math.max(o, c), low: Math.min(o, c), close: c, volume: 0 });
        prev = c;
      }
      return out;
    }).catch((e) => { delete ecbCache[ref]; throw e; });
    return ecbCache[ref];
  }
  const ecb = {
    label: 'ECB',
    intervals: { '1d': '1d', '3d': { base: '1d' }, '1w': { base: '1d' }, '1M': { base: '1d' } },
    async history(ref, iv, { endSec }) {
      if (endSec) return []; // the whole series is delivered by the first call
      return ecbSeries(ref);
    },
    stream() { return () => {}; },
    async quotes(refs) {
      const out = {};
      await Promise.all(refs.map(async (ref) => {
        try {
          const s = await ecbSeries(ref); const a = s[s.length - 1], b = s[s.length - 2] || a;
          out[ref] = { last: a.close, chgPct: (a.close - b.close) / b.close * 100 };
        } catch (e) { /* skip */ }
      }));
      return out;
    },
    streamQuotes() { return () => {}; },
  };

  // ---------- provider: ratio of two symbols (R:A,B) — bars = legA / legB on matching times, no live merge ----------
  const ratio = {
    label: 'Ratio',
    intervals: Object.fromEntries(TF.map((t) => [t.id, t.id])),
    async history(ref, iv, { endSec, limit }) {
      const s = RATIO[ref]; if (!s) return [];
      const [A, B] = await Promise.all(s.legs.map((l) => getBars(l, iv, { endSec, limit })));
      const mb = new Map(B.map((b) => [b.time, b]));
      const out = [];
      for (const a of A) { const b = mb.get(a.time); if (!b || !b.close || !b.open) continue; const o = a.open / b.open, c = a.close / b.close; out.push({ time: a.time, open: o, close: c, high: Math.max(o, c, a.high / b.high), low: Math.min(o, c, a.low / b.low), volume: 0 }); }
      return out;
    },
    stream() { return () => {}; },
    async quotes(refs) {
      const out = {};
      const legs = [...new Set(refs.flatMap((r) => (RATIO[r] ? RATIO[r].legs : [])))];
      const q = await getQuotes(legs);
      for (const r of refs) {
        const s = RATIO[r]; if (!s) continue; const a = q[s.legs[0]], b = q[s.legs[1]];
        if (a && b && b.last) { const last = a.last / b.last; const pa = a.chgPct != null ? a.last / (1 + a.chgPct / 100) : a.last, pb = b.chgPct != null ? b.last / (1 + b.chgPct / 100) : b.last; out[r] = { last, chgPct: (last - pa / pb) / (pa / pb) * 100 }; }
      }
      return out;
    },
    streamQuotes() { return () => {}; },
  };
  const PROVIDERS = { binance, hyperliquid, ecb, ratio };
  function registerProvider(name, impl) { PROVIDERS[name] = impl; }

  // ---------- public API ----------
  // A "feed" is the provider actually used for a symbol (primary, or fallback after a failure).
  const feedState = {}; // symId -> 'fallback'
  function feedOf(sym) {
    if (feedState[sym.id] === 'fallback' && sym.fallback) return Object.assign({ fallback: true }, sym.fallback);
    return { provider: sym.provider, ref: sym.ref, label: PROVIDERS[sym.provider].label + ' · ' + sym.ref, note: sym.note };
  }
  function supports(sym, tf) {
    if (sym.provider === 'ratio') return sym.legs.every((l) => supports(resolve(l), tf));
    return !!plan(sym, tf);
  }
  // custom timeframes (e.g. 7h, 90m, 2d) are aggregated from the largest native base that divides them (BCChartCore.calcBase)
  const CORE = window.BCChartCore;
  const tfSecOf = (tf) => (TF_BY_ID[tf] ? TF_BY_ID[tf].sec : CORE ? CORE.tfSecs(tf) : 0);
  function plan(sym, tf) {
    const feed = feedOf(sym);
    const p = PROVIDERS[feed.provider];
    let iv = p.intervals[tf];
    if (!iv && CORE && CORE.isTf(tf)) {
      const ladder = [CORE.calcBase(tf).base, '1d', '4h', '1h', '15m', '5m', '1m'];
      const base = ladder.find((b) => typeof p.intervals[b] === 'string' && tfSecOf(tf) % tfSecOf(b) === 0 && tfSecOf(tf) > tfSecOf(b));
      if (!base) return null;
      iv = { base };
    }
    if (!iv) return null;
    if (typeof iv === 'object') return { feed, p, iv: p.intervals[iv.base], baseSec: tfSecOf(iv.base), aggSec: tfSecOf(tf), aggTf: tf };
    return { feed, p, iv, baseSec: tfSecOf(tf), aggSec: 0 };
  }
  const aggBy = (bars, pl) => (CORE && pl.aggTf ? CORE.aggregate(bars, pl.aggTf) : aggregate(bars, pl.aggSec));
  const bucketBy = (t, pl) => (CORE && pl.aggTf ? CORE.bucketStart(t, pl.aggTf) : bucketStart(t, pl.aggSec));

  const BAD = {}; // symbol -> until (ms): history failed with 5xx after retries; memoised 5 min so we never storm an API
  const CACHE = new Map(); // key -> { at, p }
  async function getBars(symId, tf, opt = {}) {
    const sym = resolve(symId);
    if (!sym) throw new Error('Unknown symbol ' + symId);
    if (BAD[sym.id] && BAD[sym.id] > Date.now()) throw new Error('Temporarily unavailable ' + sym.id);
    const key = [sym.id, tf, opt.limit || 1000, opt.endSec || ''].join('|'); const ttl = opt.endSec ? 600000 : 15000;
    const hit = CACHE.get(key);
    if (hit && Date.now() - hit.at < ttl) return (await hit.p).slice();
    const p = getBarsRaw(sym, tf, opt);
    CACHE.set(key, { at: Date.now(), p });
    if (CACHE.size > 200) CACHE.delete(CACHE.keys().next().value);
    try { return (await p).slice(); } catch (e) { CACHE.delete(key); if (e.status >= 500) BAD[sym.id] = Date.now() + 300000; throw e; }
  }
  async function getBarsRaw(sym, tf, opt) {
    let pl = plan(sym, tf);
    if (!pl) throw new Error('Timeframe ' + tf + ' not available for ' + sym.id);
    const ratio = pl.aggSec ? Math.ceil(pl.aggSec / pl.baseSec) : 1;
    const req = { endSec: opt.endSec, limit: (opt.limit || 1000) * ratio, tfSec: pl.baseSec };
    let bars;
    try {
      bars = await pl.p.history(pl.feed.ref, pl.iv, req);
      if (!bars.length && !opt.endSec) throw new Error('empty');
    } catch (e) {
      if (sym.fallback && !pl.feed.fallback && !opt.endSec) {
        feedState[sym.id] = 'fallback';
        pl = plan(sym, tf);
        bars = await pl.p.history(pl.feed.ref, pl.iv, { endSec: opt.endSec, limit: req.limit, tfSec: pl.baseSec });
      } else throw e;
    }
    bars.sort((a, b) => a.time - b.time);
    if (pl.aggSec) bars = aggBy(bars, pl);
    // de-dup
    const out = [];
    for (const b of bars) { if (out.length && out[out.length - 1].time === b.time) out[out.length - 1] = b; else out.push(b); }
    return out;
  }

  // Live candles. For aggregated timeframes the base-interval candles are folded into the current bucket.
  function subscribeBars(symId, tf, onBar) {
    const sym = resolve(symId); const pl = sym && plan(sym, tf);
    if (!pl) return () => {};
    if (!pl.aggSec) return pl.p.stream(pl.feed.ref, pl.iv, onBar);
    const parts = new Map(); let bucket = 0;
    // seed the current bucket with the base candles that closed before we subscribed
    pl.p.history(pl.feed.ref, pl.iv, { limit: Math.ceil(pl.aggSec / pl.baseSec) + 1, tfSec: pl.baseSec }).then((rows) => {
      const t = bucketBy(Date.now() / 1000, pl);
      for (const b of rows) if (bucketBy(b.time, pl) === t && !parts.has(b.time)) { bucket = t; parts.set(b.time, b); }
    }).catch(() => {});
    return pl.p.stream(pl.feed.ref, pl.iv, (b) => {
      const t = bucketBy(b.time, pl);
      if (t !== bucket) { parts.clear(); bucket = t; }
      parts.set(b.time, b);
      const arr = [...parts.values()].sort((x, y) => x.time - y.time);
      onBar(aggBy(arr, pl)[0]);
    });
  }

  // Quotes for a list of symbol ids: groups by provider, returns {symId: quote}
  function groupByProvider(ids) {
    const g = {};
    for (const id of ids) {
      const s = resolve(id); if (!s) continue;
      const f = feedOf(s);
      (g[f.provider] = g[f.provider] || []).push({ id: s.id, ref: f.ref });
    }
    return g;
  }
  async function getQuotes(ids) {
    const out = {};
    await Promise.all(Object.entries(groupByProvider(ids)).map(async ([prov, list]) => {
      try {
        const q = await PROVIDERS[prov].quotes(list.map((x) => x.ref));
        for (const x of list) if (q[x.ref]) out[x.id] = q[x.ref];
      } catch (e) { console.warn('quotes', prov, e.message); }
    }));
    return out;
  }
  function subscribeQuotes(ids, onQuote) {
    const offs = Object.entries(groupByProvider(ids)).map(([prov, list]) => {
      const byRef = {}; list.forEach((x) => { (byRef[x.ref] = byRef[x.ref] || []).push(x.id); });
      return PROVIDERS[prov].streamQuotes(Object.keys(byRef), (ref, q) => (byRef[ref] || []).forEach((id) => onQuote(id, q)));
    });
    return () => offs.forEach((f) => f());
  }

  // ---------- symbol universe (all Binance USDT spot pairs), cached 7 days; never blocks first paint ----------
  const UNIV_KEY = 'bc_chart_univ_v1';
  let univP = null;
  function loadUniverse() {
    if (univP) return univP;
    try { const c = JSON.parse(localStorage.getItem(UNIV_KEY) || 'null'); if (c && c.v === 1 && Date.now() - c.ts < 7 * 86400000) { addDynamic(c.crypto || []); univP = Promise.resolve(SYMBOLS); return univP; } } catch (e) { /* storage blocked */ }
    univP = getJSON(BN_REST.map((b) => b + '/ticker/price')).then((rows) => {
      const crypto = rows.filter((r) => /USDT$/.test(r.symbol) && !/(UP|DOWN|BULL|BEAR)USDT$/.test(r.symbol) && +r.price > 0)
        .map((r) => ({ id: r.symbol, name: r.symbol.replace(/USDT$/, '') + ' / Tether', cat: 'crypto', provider: 'binance', ref: r.symbol, short: r.symbol.replace(/USDT$/, '') }));
      addDynamic(crypto);
      try { localStorage.setItem(UNIV_KEY, JSON.stringify({ v: 1, ts: Date.now(), crypto })); } catch (e) { /* quota */ }
      return SYMBOLS;
    }).catch(() => SYMBOLS);
    return univP;
  }
  // pause every WebSocket while the page is hidden; resume re-subscribes
  const pause = () => HUBS.forEach((h) => h.pause());
  const resume = () => HUBS.forEach((h) => h.resume());

  // ---------- trade-based order flow (Binance public data): taker-buy split per bar + live aggTrades ----------
  // The Binance ref used for order flow: the symbol's own Binance feed, or <BASE>USDT for crypto quoted elsewhere.
  function flowRef(sym) {
    if (!sym || sym.provider === 'ratio') return null;
    const f = feedOf(sym); if (f.provider === 'binance') return f.ref;
    if (sym.cat !== 'crypto') return null;
    const base = String(sym.short || sym.id).replace(/USDT?$/i, '').toUpperCase(); const alt = SYM_BY_ID[base + 'USDT'];
    return alt && alt.provider === 'binance' ? alt.ref : null;
  }
  // klines carry the exchange's own per-bar aggregate of real trades: quote volume (k[7]) and taker-buy quote volume (k[10])
  async function takerBars(ref, tf, { limit = 1000, endSec } = {}) {
    if (!TF_BY_ID[tf]) return [];
    let want = Math.min(5000, limit), end = endSec ? endSec * 1000 - 1 : 0, out = [];
    while (want > 0) {
      const n = Math.min(1000, want);
      const rows = await getJSON(BN_REST.map((b) => b + `/klines?symbol=${ref}&interval=${tf}&limit=${n}` + (end ? `&endTime=${end}` : '')));
      const bars = rows.map((k) => ({ time: k[0] / 1000, qv: +k[7], tbq: +k[10] }));
      out = bars.concat(out); want -= n; if (bars.length < n) break; end = bars[0].time * 1000 - 1;
    }
    return out;
  }
  // individual aggregated trades since startMs (paged, capped) — used to seed the forming bar's intrabar CVD path
  async function aggTrades(ref, startMs, { pages = 3 } = {}) {
    let out = [], from = startMs;
    for (let k = 0; k < pages; k++) {
      const rows = await getJSON(BN_REST.map((b) => b + `/aggTrades?symbol=${ref}&startTime=${from}&limit=1000`));
      out = out.concat(rows.map((t) => ({ p: +t.p, q: +t.q, m: !!t.m, T: t.T, a: t.a })));
      if (rows.length < 1000) break; from = rows[rows.length - 1].T + 1;
    }
    return out;
  }
  function streamAggTrades(ref, onTrade) { return bnHub.add(ref.toLowerCase() + '@aggTrade', null, (m) => onTrade({ p: +m.p, q: +m.q, m: !!m.m, T: m.T, a: m.a })); }

  function autoDp(price) {
    const a = Math.abs(price);
    if (a >= 1000) return 2; if (a >= 10) return 3; if (a >= 1) return 4; if (a >= 0.1) return 5; if (a >= 0.001) return 6; return 8;
  }

  window.BCChartData = {
    TF, TF_BY_ID, normTf, tfSecOf, SYMBOLS, resolve, search, getBars, subscribeBars, getQuotes, subscribeQuotes,
    feedOf, supports, registerProvider, providers: PROVIDERS, autoDp, aggregate, bucketStart, sleep, loadUniverse, pause, resume, SRC_TAG, hubs: HUBS,
    flowRef, takerBars, aggTrades, streamAggTrades,
  };
})();
