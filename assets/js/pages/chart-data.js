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
 *                Main dex: every perp listed by {"type":"meta"} (ids HL:<COIN>, delisted ones kept for history)
 *   market       our own relay /api/market/* (server/routes/market.mjs) — VN stocks/indices (VNDirect dchart, VPS
 *                fallback), US stocks/ETFs, CME futures, forex and macro series (Yahoo Finance chart API, server-side).
 *                Ids VN:<T>, US:<T>, FUT:<root>, FX:<pair>, M:<series>. Live: one shared Server-Sent Events stream
 *                (/api/market/stream) carries the server's 1–3 s upstream polls; a slow REST poll reconciles OHLCV.
 *   oanda        the same relay when the server has an OANDA v20 account (GET /api/market/sources says so): XAUUSD, XAGUSD,
 *                FX pairs and OA:* CFDs use OANDA candles (17:00 New York alignment, like TradingView's OANDA:*) and the
 *                server's single OANDA pricing stream through the same SSE. The token never leaves the server.
 *   hlspot       XAUUSD / XAGUSD without OANDA: Hyperliquid xyz candles for history, live price = Swissquote spot mid
 *                (server-polled ~1 s, SSE ids FX:XAUUSD / FX:XAGUSD). PAXG/USDT is only a last-resort fallback for XAUUSD
 *                when Hyperliquid fails, and then the legend shows a warning chip "PAXG proxy, lệch ~0.4%".
 * TradingView parity (docs/research/chart-data/SYNC-AUDIT.md): Binance symbols are Binance SPOT (klines + trade stream),
 * Hyperliquid symbols are perps (labelled so); FX / metals / CFD-index symbols follow the 17:00 New York day and drop
 * weekend bars, stocks anchor intraday buckets to the exchange open (CORE.sessionBucket).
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
  const FX_NOTE = { vi: 'Tỷ giá forex qua máy chủ BackComTrader (nguồn công khai, có thể trễ vài giây đến vài phút).', en: 'Forex rate through the BackComTrader relay (public source, may lag by seconds to minutes).' };
  const GOLD_NOTE = { vi: 'Giá gần giao ngay: hợp đồng vĩnh cửu Hyperliquid xyz:GOLD (bám giá oracle vàng giao ngay, cập nhật từng giao dịch). Thường lệch ±0,1% so với OANDA:XAUUSD; nến cuối tuần bị bỏ, nến ngày chốt 17:00 New York như TradingView.',
    en: 'Near-spot price: Hyperliquid xyz:GOLD perpetual (tracks a spot-gold oracle, tick by tick). Usually within ±0.1% of OANDA:XAUUSD; weekend bars are dropped and daily bars roll at 17:00 New York like TradingView.' };
  const SPOT_NOTE = { vi: 'Giá trực tiếp: giá giao ngay Swissquote (giữa bid/ask, máy chủ BackComTrader cập nhật ~1 giây), thường lệch dưới 0,05% so với OANDA:XAUUSD. Nến lịch sử: Hyperliquid xyz (có thể lệch ±0,1%). Nến cuối tuần bị bỏ, nến ngày chốt 17:00 New York như TradingView.',
    en: 'Live price: Swissquote spot (bid/ask mid, refreshed ~1 s by the BackComTrader server), usually within 0.05% of OANDA:XAUUSD. History candles: Hyperliquid xyz (can differ by ±0.1%). Weekend bars are dropped and daily bars roll at 17:00 New York like TradingView.' };
  const OANDA_NOTE = { vi: 'Giá OANDA (giữa bid/ask) qua máy chủ BackComTrader: cùng nguồn với mã OANDA:* trên TradingView, nến ngày chốt 17:00 New York, giá trực tiếp từ luồng giá OANDA.',
    en: 'OANDA prices (bid/ask mid) through the BackComTrader relay: the same source as TradingView\'s OANDA:* symbols, daily bars roll at 17:00 New York, live from the OANDA price stream.' };
  const PAXG_EN = typeof document !== 'undefined' && !/^vi/i.test((document.documentElement && document.documentElement.lang) || 'vi');
  const HLS = { note: HL_NOTE, session: 'fx' }; // HL xyz perps quoted like TradingView CFDs: forex week, 17:00 NY day
  const US_NOTE = { vi: 'Cổ phiếu Mỹ (dữ liệu sàn qua Yahoo, thời gian thực), phiên chính 09:30–16:00 New York như NASDAQ/NYSE trên TradingView.', en: 'US stock (exchange data via Yahoo, real-time), regular session 09:30–16:00 New York like NASDAQ/NYSE on TradingView.' };
  const USS = (t, name) => C('US:' + t, name, 'stock', 'market', 'US:' + t, { dp: 2, note: US_NOTE, session: 'usstock', exch: 'US', disp: t });
  const XYZS = (t, name) => C('XYZ:' + t, name + ' perp', 'stock', 'hyperliquid', 'xyz:' + t, { dp: 2, note: HL_NOTE, disp: t + '.P', short: t + '.P' });
  const SYMBOLS = [
    // oa: the relay id OANDA serves this symbol under (used when /api/market/sources reports OANDA on); spot: the relay's
    // Swissquote live price (hlspot provider) used otherwise. PAXG is a last resort only, shown as a warning chip.
    C('XAUUSD', 'Gold / US Dollar', 'commodity', 'hyperliquid', 'xyz:GOLD', { dp: 2, vi: 'Vàng / Đô la Mỹ', note: GOLD_NOTE, session: 'fx', proxy: true, oa: 'FX:XAUUSD', spot: 'FX:XAUUSD',
      fallback: { provider: 'binance', ref: 'PAXGUSDT', label: PAXG_EN ? 'PAXG proxy, ~0.4% off' : 'PAXG proxy, lệch ~0.4%', note: { vi: 'Cảnh báo: nguồn vàng chính không phản hồi, đang tạm dùng PAXG/USDT (token vàng trên Binance) — thường thấp hơn giá vàng giao ngay ~0,4%.', en: 'Warning: the gold feeds are not answering; showing PAXG/USDT (a gold token on Binance) instead, which usually trades ~0.4% below spot gold.' } } }),
    C('XAGUSD', 'Silver / US Dollar', 'commodity', 'hyperliquid', 'xyz:SILVER', { dp: 3, vi: 'Bạc / Đô la Mỹ', note: HL_NOTE, session: 'fx', proxy: true, oa: 'FX:XAGUSD', spot: 'FX:XAGUSD' }),
    C('WTI', 'WTI Crude Oil', 'commodity', 'hyperliquid', 'xyz:CL', { dp: 2, vi: 'Dầu thô WTI', ...HLS }),
    C('BRENT', 'Brent Crude Oil', 'commodity', 'hyperliquid', 'xyz:BRENTOIL', { dp: 2, vi: 'Dầu Brent', ...HLS }),
    C('COPPER', 'Copper', 'commodity', 'hyperliquid', 'xyz:COPPER', { dp: 4, vi: 'Đồng', ...HLS }),
    C('NATGAS', 'Natural Gas', 'commodity', 'hyperliquid', 'xyz:NATGAS', { dp: 3, vi: 'Khí tự nhiên', ...HLS }),
    C('EURUSD', 'Euro / US Dollar', 'forex', 'hyperliquid', 'xyz:EUR', { dp: 5, vi: 'Euro / Đô la Mỹ', ...HLS, oa: 'FX:EURUSD' }),
    C('GBPUSD', 'British Pound / US Dollar', 'forex', 'hyperliquid', 'xyz:GBP', { dp: 5, vi: 'Bảng Anh / Đô la Mỹ', ...HLS, oa: 'FX:GBPUSD' }),
    C('USDJPY', 'US Dollar / Japanese Yen', 'forex', 'hyperliquid', 'xyz:JPY', { dp: 3, vi: 'Đô la Mỹ / Yên Nhật', ...HLS, oa: 'FX:USDJPY' }),
    // formerly ECB daily reference rates; now intraday through the relay (same ids, so saved layouts keep working)
    C('AUDUSD', 'Australian Dollar / US Dollar', 'forex', 'market', 'FX:AUDUSD', { dp: 5, vi: 'Đô la Úc / Đô la Mỹ', note: FX_NOTE, session: 'fx', exch: 'FX' }),
    C('USDCAD', 'US Dollar / Canadian Dollar', 'forex', 'market', 'FX:USDCAD', { dp: 5, vi: 'Đô la Mỹ / Đô la Canada', note: FX_NOTE, session: 'fx', exch: 'FX' }),
    C('USDCHF', 'US Dollar / Swiss Franc', 'forex', 'market', 'FX:USDCHF', { dp: 5, vi: 'Đô la Mỹ / Franc Thụy Sĩ', note: FX_NOTE, session: 'fx', exch: 'FX' }),
    C('NZDUSD', 'New Zealand Dollar / US Dollar', 'forex', 'market', 'FX:NZDUSD', { dp: 5, vi: 'Đô la New Zealand / Đô la Mỹ', note: FX_NOTE, session: 'fx', exch: 'FX' }),
    C('EURJPY', 'Euro / Japanese Yen', 'forex', 'market', 'FX:EURJPY', { dp: 3, vi: 'Euro / Yên Nhật', note: FX_NOTE, session: 'fx', exch: 'FX' }),
    C('US500', 'S&P 500 Index', 'index', 'hyperliquid', 'xyz:SP500', { dp: 1, vi: 'Chỉ số S&P 500', ...HLS }),
    C('NAS100', 'Nasdaq-100 Index', 'index', 'hyperliquid', 'xyz:XYZ100', { dp: 1, vi: 'Chỉ số Nasdaq-100', ...HLS }),
    C('JP225', 'Nikkei 225 Index', 'index', 'hyperliquid', 'xyz:JP225', { dp: 0, vi: 'Chỉ số Nikkei 225', ...HLS }),
    C('KR200', 'KOSPI 200 Index', 'index', 'hyperliquid', 'xyz:KR200', { dp: 2, vi: 'Chỉ số KOSPI 200', ...HLS }),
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
    // bare US tickers chart the exchange (NASDAQ:AAPL on TradingView); the 24/7 Hyperliquid perps stay as AAPL.P (XYZ:AAPL)
    ...[['AAPL', 'Apple Inc.'], ['NVDA', 'NVIDIA Corp.'], ['TSLA', 'Tesla Inc.'], ['MSFT', 'Microsoft Corp.'], ['AMZN', 'Amazon.com Inc.'], ['GOOGL', 'Alphabet Inc.'], ['META', 'Meta Platforms Inc.']]
      .flatMap(([t, n]) => [USS(t, n), XYZS(t, n)]),
  ];
  const SYM_BY_ID = Object.fromEntries(SYMBOLS.map((s) => [s.id, s]));
  // src = source chip (HL, BN, VN, US, CME, FX, MACRO); exch = the tag shown on search rows (HL, BN, HOSE, HNX, UPCOM, US…)
  // kind gates timeframes (CORE.tfAllowed: 'daily' => D/W/M only); session picks the market-hours rule (CORE.marketLive)
  const SRC_TAG = { binance: 'BN', hyperliquid: 'HL', ratio: 'R', oanda: 'OANDA' };
  const MKT_SRC = { VN: 'VN', US: 'US', FUT: 'CME', FX: 'FX', M: 'MACRO' };
  const MKT_SESSION = { VN: 'vn', US: 'usstock', FUT: 'fx', FX: 'fx', M: 'fx' };
  const srcOf = (s) => (s.provider === 'market' ? MKT_SRC[String(s.ref).split(':')[0]] || 'MACRO' : SRC_TAG[s.provider]);
  const kindOf = (s) => (s.daily ? 'daily' : s.provider === 'market' || s.provider === 'oanda' ? 'mkt' : 'crypto');
  SYMBOLS.forEach((s) => { s.src = srcOf(s); s.kind = kindOf(s); s.exch = s.exch || s.src; });
  // reverse map of provider refs (xyz:GOLD -> XAUUSD) for prefixed input such as "xyz:GOLD", "bn:BTCUSDT", "fx:EURUSD"
  const REF_TO_ID = {}; SYMBOLS.forEach((s) => { REF_TO_ID[String(s.ref).toUpperCase()] = s.id; });
  // bare ticker -> ids of prefixed symbols with that display ticker (HPG -> VN:HPG), in load order
  const BY_DISP = {};
  const dispOf = (s) => (s ? s.disp || s.id : '');
  SYMBOLS.forEach((s) => { if (s.disp) (BY_DISP[s.disp.toUpperCase()] = BY_DISP[s.disp.toUpperCase()] || []).push(s.id); }); // AAPL.P -> XYZ:AAPL
  const RATIO = {};
  function ratioSym(a, b) {
    const A = resolve(a), B = resolve(b); if (!A || !B || A.id === B.id || A.provider === 'ratio' || B.provider === 'ratio') return null;
    const id = 'R:' + A.id + ',' + B.id;
    if (!RATIO[id]) RATIO[id] = { id, name: dispOf(A) + ' / ' + dispOf(B), short: dispOf(A) + '/' + dispOf(B), cat: 'ratio', provider: 'ratio', ref: id, legs: [A.id, B.id], src: 'R', exch: 'R', kind: A.daily || B.daily ? 'daily' : 'ratio', daily: !!(A.daily || B.daily) };
    return RATIO[id];
  }
  // x: {id, name, cat, provider, ref, short?, disp?, exch?, session?, daily?, vi?, delisted?}
  function addDynamic(list) {
    for (const x of list) {
      // bare Hyperliquid coins ("BTC") are keyed HL:BTC so that "BTC" keeps resolving to BTCUSDT (Binance)
      const refKey = x.provider === 'hyperliquid' && !String(x.ref).includes(':') ? 'HL:' + String(x.ref).toUpperCase() : String(x.ref).toUpperCase();
      if (SYM_BY_ID[x.id] || REF_TO_ID[refKey]) continue;
      const s = C(x.id, x.name, x.cat, x.provider, x.ref, { short: x.short, dyn: true });
      if (x.disp) s.disp = x.disp;
      if (x.vi) s.vi = x.vi;
      if (x.session) s.session = x.session;
      if (x.daily) { s.daily = true; s.note = DAILY_NOTE; }
      if (x.dp) s.dp = x.dp;
      s.src = srcOf(s); s.exch = x.exch || s.src;
      s.kind = kindOf(s);
      if (s.provider === 'market' && !s.note) s.note = MKT_NOTE[s.src];
      if (s.provider === 'oanda' && !s.note) s.note = OANDA_NOTE;
      SYMBOLS.push(s); SYM_BY_ID[s.id] = s; REF_TO_ID[refKey] = s.id;
      if (s.disp) (BY_DISP[s.disp.toUpperCase()] = BY_DISP[s.disp.toUpperCase()] || []).push(s.id);
    }
  }
  const DAILY_NOTE = { vi: 'Nguồn này chỉ có nến ngày (D/W/M).', en: 'This source has daily bars only (D/W/M).' };
  const MKT_NOTE = {
    VN: { vi: 'Giá cổ phiếu Việt Nam qua máy chủ BackComTrader (VNDirect, dự phòng VPS); đơn vị nghìn đồng, cập nhật ~20 giây trong phiên.', en: 'Vietnam stock prices through the BackComTrader relay (VNDirect, VPS fallback); in thousand VND, refreshed ~20 s during the session.' },
    US: { vi: 'Giá cổ phiếu Mỹ qua máy chủ BackComTrader (nguồn công khai), chỉ phiên chính, cập nhật ~20 giây.', en: 'US stock prices through the BackComTrader relay (public source), regular session only, refreshed ~20 s.' },
    CME: { vi: 'Hợp đồng tương lai kỳ hạn gần (CME/CBOT/NYMEX/COMEX) qua máy chủ BackComTrader, có thể trễ ~10 phút.', en: 'Front-month futures (CME/CBOT/NYMEX/COMEX) through the BackComTrader relay, may be delayed ~10 min.' },
    FX: FX_NOTE,
    MACRO: { vi: 'Chuỗi vĩ mô / chỉ số qua máy chủ BackComTrader (nguồn công khai), có thể trễ.', en: 'Macro series / index through the BackComTrader relay (public source), may be delayed.' },
  };
  // TradingView-style names; a list = first id that is loaded (the relay catalog arrives after first paint).
  // SPX / NDX / DJI are the cash indices (SP:SPX, NASDAQ:NDX, DJ:DJI on TradingView); US500 / NAS100 are the 24 h CFD-style perps.
  const ALIASES = { GOLD: 'XAUUSD', XAU: 'XAUUSD', SILVER: 'XAGUSD', XAG: 'XAGUSD', SPX: ['M:SPX', 'US500'], SP500: 'US500', NDX: ['M:NDX', 'NAS100'],
    NASDAQ: 'NAS100', USOIL: 'WTI', UKOIL: 'BRENT', NIKKEI: 'JP225', VANG: 'XAUUSD', BAC: 'XAGUSD', US30: ['M:DJI'], DJI: ['M:DJI'], DJIA: ['M:DJI'],
    DXY: ['M:DXY'], AAPL: 'US:AAPL', NVDA: 'US:NVDA', TSLA: 'US:TSLA', MSFT: 'US:MSFT', AMZN: 'US:AMZN', GOOGL: 'US:GOOGL', META: 'US:META', VIX: ['M:VIX'], VNINDEX: ['VN:VNINDEX'], VN30F1: ['VN:VN30F1M'], 'VN30F1!': ['VN:VN30F1M'], NAS100USD: 'NAS100', SPX500: 'US500', XAUUSDT: 'XAUUSD' };
  const alias = (u) => { const a = ALIASES[u]; if (!a) return null; for (const id of [].concat(a)) if (SYM_BY_ID[id]) return SYM_BY_ID[id]; return null; };
  function resolve(id) {
    if (!id) return null;
    if (typeof id === 'object' && id.id) return id;
    let raw = String(id).trim();
    const rm = raw.match(/^r:([^,]+),(.+)$/i); if (rm) return ratioSym(rm[1], rm[2]);
    if (raw.includes('/')) { const [a, b] = raw.split('/'); const direct = SYM_BY_ID[(a + b).toUpperCase()]; if (direct) return direct; const r = ratioSym(a, b); if (r) return r; }
    const fm = raw.match(/^([A-Za-z0-9]{1,4})(1!|=F)$/); if (fm && SYM_BY_ID['FUT:' + fm[1].toUpperCase()]) return SYM_BY_ID['FUT:' + fm[1].toUpperCase()]; // ES1!, GC=F
    const pm = raw.match(/^([a-z]+):(.+)$/i);
    if (pm) {
      const p = pm[1].toLowerCase(), rest = pm[2].toUpperCase();
      const full = p.toUpperCase() + ':' + rest; // HL:BTC, VN:HPG, US:AAPL, FUT:ES, FX:EURUSD, M:DXY
      if (SYM_BY_ID[full]) return SYM_BY_ID[full];
      if (FEED_SYMS[full]) return FEED_SYMS[full]; // RP:<KEY> replay-feed symbols (Training / Quant)
      if (REF_TO_ID[full]) return SYM_BY_ID[REF_TO_ID[full]]; // fx:AUDUSD -> AUDUSD
      if (p === 'xyz' && REF_TO_ID['XYZ:' + rest]) return SYM_BY_ID[REF_TO_ID['XYZ:' + rest]];
      if (/^(vn|us|fut|fx|m|hl)$/.test(p)) return null; // relay / HL catalog not loaded yet: chart.js retries after loadUniverse
      raw = rest;
    }
    if (REF_TO_ID[raw.toUpperCase()]) return SYM_BY_ID[REF_TO_ID[raw.toUpperCase()]];
    const u = raw.toUpperCase().replace(/[^A-Z0-9.]/g, '');
    if (SYM_BY_ID[u]) return SYM_BY_ID[u];
    if (alias(u)) return alias(u);
    if (SYM_BY_ID[u + 'USDT']) return SYM_BY_ID[u + 'USDT'];
    if (BY_DISP[u]) return SYM_BY_ID[BY_DISP[u][0]];
    return null;
  }
  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
  // ranked search over the whole universe (BCChartCore.searchRank: exact ticker > prefix > contains > name), aliases included
  function search(q, cat, src) {
    const rows = SYMBOLS.map((s) => ({ sym: s.id, disp: s.disp || s.id, name: [s.name, s.vi].filter(Boolean).join(' '), cat: s.cat, src: s.src, exchange: s.exch,
      alt: [s.short, s.ref].concat(Object.keys(ALIASES).filter((a) => [].concat(ALIASES[a]).includes(s.id))).filter(Boolean).join(' '), s }));
    const core = window.BCChartCore;
    if (core && core.searchRank) return core.searchRank(rows, q, cat || 'all', src || 'all').map((r) => r.s);
    const f = fold(q).trim();
    return rows.filter((r) => (!cat || cat === 'all' || r.cat === cat) && (!f || fold(r.disp + ' ' + r.name + ' ' + r.alt).includes(f))).map((r) => r.s);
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
  // ---------- live-tick telemetry: when the last tick for a feed arrived and, when the source stamps its events, the lag ----------
  // LIVE[provider:ref] = { at: receive ms, src: source event ms | 0, lag: at - src | null }. The legend reads it (liveInfo).
  const LIVE = {};
  function noteTick(key, srcMs) { const at = Date.now(); const o = LIVE[key] || (LIVE[key] = {}); o.at = at; o.src = srcMs || 0; o.lag = srcMs ? Math.max(0, at - srcMs) : null; }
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
      if (m.e === 'kline') { m.k.E = m.E; return { key: m.s.toLowerCase() + '@kline_' + m.k.i, data: m.k }; }
      if (m.e === '24hrMiniTicker') return { key: m.s.toLowerCase() + '@miniTicker', data: m };
      if (m.e === 'aggTrade') return { key: m.s.toLowerCase() + '@aggTrade', data: m };
      return null;
    },
  });
  const binance = {
    label: 'Binance',
    intervals: Object.fromEntries(TF.map((t) => [t.id, t.id])),
    async history(ref, iv, { endSec, limit }) {
      const quick = await cachedCandles('bn', ref, iv, { endSec, limit: limit || 1000 });
      if (quick) return quick;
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
    // Spot kline pushes arrive every ~1-2 s; the aggTrade stream is tick-by-tick, so trades between two kline pushes move
    // the forming candle at once (close/high/low, volume) and open the next candle on the first trade after the boundary.
    // Every kline push then resets the bar to Binance's own values, so closed candles always equal the REST klines.
    stream(ref, iv, onBar) {
      const key = 'binance:' + ref, sec = TF_BY_ID[iv] ? TF_BY_ID[iv].sec : 0, fixed = sec && sec <= 86400;
      let cur = null, closeT = 0;
      const offK = bnHub.add(ref.toLowerCase() + '@kline_' + iv, null, (k) => {
        noteTick(key, k.E);
        if (cur && k.t / 1000 < cur.time) return; // a late push for a bar the trades already closed
        cur = { time: k.t / 1000, open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v }; closeT = k.T / 1000;
        onBar(Object.assign({}, cur));
      });
      const offT = bnHub.add(ref.toLowerCase() + '@aggTrade', null, (m) => {
        if (!cur) return;
        const p = +m.p, q = +m.q, ts = m.T / 1000; noteTick(key, m.T);
        if (ts > closeT) { if (!fixed) return; const t = Math.floor(ts / sec) * sec; cur = { time: t, open: p, high: p, low: p, close: p, volume: q }; closeT = t + sec - 0.001; }
        else if (ts >= cur.time) { cur.close = p; if (p > cur.high) cur.high = p; if (p < cur.low) cur.low = p; cur.volume += q; } else return;
        onBar(Object.assign({}, cur));
      });
      return () => { offK(); offT(); };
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

  // ---------- first page from our own candle cache (/api/market/candles), else straight from the provider ----------
  let relayOffUntil = 0;
  async function cachedCandles(src, ref, tf, { endSec, limit }) {
    if (endSec || !(limit >= 200 && limit <= 1500) || Date.now() < relayOffUntil) return null;
    const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), 1500);
    try {
      const r = await fetch(`/api/market/candles?src=${src}&ref=${encodeURIComponent(ref)}&tf=${tf}&limit=${limit}`, { signal: ac.signal });
      if (!r.ok) { if (r.status >= 500 || r.status === 429) relayOffUntil = Date.now() + 60000; return null; }
      const d = (await r.json()).data;
      return d && d.bars && d.bars.length ? d.bars.map((b) => ({ time: b[0], open: b[1], high: b[2], low: b[3], close: b[4], volume: b[5] })) : null;
    } catch (e) { relayOffUntil = Date.now() + 60000; return null; } finally { clearTimeout(timer); }
  }

  // ---------- provider: Hyperliquid (main dex perps "BTC", HIP-3 xyz dex "xyz:GOLD") ----------
  const HL = 'https://api.hyperliquid.xyz/info';
  const hlPost = (body) => getJSON(HL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const hlHub = WsHub('wss://api.hyperliquid.xyz/ws', {
    sub: (a) => ({ method: 'subscribe', subscription: a }),
    unsub: (a) => ({ method: 'unsubscribe', subscription: a }),
    route: (m) => {
      if (m.channel === 'candle') return { key: 'candle:' + m.data.s + ':' + m.data.i, data: m.data };
      if (m.channel === 'allMids') return { key: 'mids:' + (m.data.dex || ''), data: m.data.mids };
      if (m.channel === 'trades' && m.data && m.data.length) return { key: 'trades:' + m.data[0].coin, data: m.data };
      return null;
    },
    ping: { method: 'ping' }, rate: 20,
  });
  const hlBar = (c) => ({ time: c.t / 1000, open: +c.o, high: +c.h, low: +c.l, close: +c.c, volume: +c.v });
  const HL_CTX = {}; // dex -> { at, data, p }
  const hlDex = (ref) => (/^xyz:/i.test(ref) ? 'xyz' : '');
  async function hlContexts(dex) {
    const hlCtx = HL_CTX[dex] = HL_CTX[dex] || { at: 0, data: null, p: null };
    if (hlCtx.data && Date.now() - hlCtx.at < 60000) return hlCtx.data;
    if (hlCtx.p) return hlCtx.p;
    hlCtx.p = hlPost(dex ? { type: 'metaAndAssetCtxs', dex } : { type: 'metaAndAssetCtxs' }).then(([meta, ctxs]) => {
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
      const quick = await cachedCandles('hl', ref, iv, { endSec, limit: limit || 1500 });
      if (quick) return quick;
      const end = endSec ? endSec * 1000 - 1 : Date.now();
      const n = Math.min(5000, limit || 1500);
      const start = end - n * tfSec * 1000;
      const rows = await hlPost({ type: 'candleSnapshot', req: { coin: ref, interval: iv, startTime: Math.max(0, start), endTime: end } });
      return (rows || []).map(hlBar);
    },
    // candle pushes carry Hyperliquid's own OHLCV; the trades channel moves the forming candle's price on every fill in
    // between (and opens the next candle on the first fill after the boundary). Volume stays the candle push's value.
    stream(ref, iv, onBar) {
      const key = 'hyperliquid:' + ref, sec = TF_BY_ID[iv] ? TF_BY_ID[iv].sec : 0, fixed = sec && sec <= 86400;
      let cur = null, snap = true;
      const offC = hlHub.add('candle:' + ref + ':' + iv, { type: 'candle', coin: ref, interval: iv }, (c) => {
        const b = hlBar(c); if (cur && b.time < cur.time) return;
        if (!LIVE[key] || !LIVE[key].src) noteTick(key, 0);
        cur = b; onBar(Object.assign({}, b));
      });
      const offT = hlHub.add('trades:' + ref, { type: 'trades', coin: ref }, (rows) => {
        if (snap) { snap = false; return; } // the first message replays recent fills
        if (!cur) return;
        let moved = false;
        for (const t of rows) {
          const p = +t.px, ts = t.time / 1000; noteTick(key, t.time);
          if (ts >= cur.time + sec) { if (!fixed) continue; const bt = Math.floor(ts / sec) * sec; cur = { time: bt, open: p, high: p, low: p, close: p, volume: 0 }; }
          else if (ts >= cur.time) { cur.close = p; if (p > cur.high) cur.high = p; if (p < cur.low) cur.low = p; } else continue;
          moved = true;
        }
        if (moved) onBar(Object.assign({}, cur));
      });
      return () => { offC(); offT(); };
    },
    async quotes(refs) {
      const out = {};
      await Promise.all([...new Set(refs.map(hlDex))].map(async (dex) => {
        const ctx = await hlContexts(dex);
        for (const ref of refs) {
          if (hlDex(ref) !== dex) continue;
          const c = ctx[ref]; if (!c) continue;
          const last = +(c.midPx || c.markPx), prev = +c.prevDayPx;
          out[ref] = { last, prev, chgPct: prev ? (last - prev) / prev * 100 : 0, vol: +c.dayNtlVlm };
        }
      }));
      return out;
    },
    streamQuotes(refs, onQuote) {
      const offs = [...new Set(refs.map(hlDex))].map((dex) => {
        const set = new Set(refs.filter((r) => hlDex(r) === dex));
        return hlHub.add('mids:' + dex, dex ? { type: 'allMids', dex } : { type: 'allMids' }, (mids) => {
          const prevs = (HL_CTX[dex] && HL_CTX[dex].data) || {};
          for (const ref of set) {
            if (mids[ref] == null) continue;
            const last = +mids[ref], prev = prevs[ref] ? +prevs[ref].prevDayPx : 0;
            onQuote(ref, { last, prev, chgPct: prev ? (last - prev) / prev * 100 : undefined });
          }
        });
      });
      return () => offs.forEach((f) => f());
    },
  };

  // ---------- provider: BackComTrader market relay (/api/market/*) — VN, US, CME, FX, macro; polled ----------
  // The relay serves 1m/5m/15m/30m/1h/1d; everything else is aggregated here. Bars are {t,o,h,l,c,v} on the wire.
  const MKT_API = '/api/market';
  async function mktGet(path, tries = 2) {
    let err;
    for (let i = 0; i < tries; i++) {
      try {
        const r = await limitedFetch(MKT_API + path, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
        let j = null; try { j = await r.json(); } catch (e) { /* not JSON */ }
        if (r.ok && j && j.success) return j.data;
        err = new Error((j && j.message) || 'HTTP ' + r.status); err.status = r.status;
        if (r.status < 500 && r.status !== 429) break;
      } catch (e) { err = e; }
      if (i < tries - 1) await sleep(2000);
    }
    throw err;
  }
  const mktBar = (b) => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v });
  const FX_LIKE = { session: 'fx' }; // FX:XAUUSD / OA:* relay ids behind XAUUSD, XAGUSD … follow the forex week and 17:00 NY day
  const mktSym = (ref) => SYM_BY_ID[REF_TO_ID[String(ref).toUpperCase()]] || (/^(FX|OA):/i.test(String(ref)) ? FX_LIKE : null);
  const mktLive = (ref) => { const s = mktSym(ref); const core = window.BCChartCore; return !s || !core || s.daily ? true : core.marketLive(s.session || 'fx', Date.now() / 1000); };
  const market = {
    label: 'BackComTrader',
    intervals: { '1m': '1m', '3m': { base: '1m' }, '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '2h': { base: '1h' }, '4h': { base: '1h' },
      '6h': { base: '1h' }, '8h': { base: '1h' }, '12h': { base: '1h' }, '1d': '1d', '3d': { base: '1d' }, '1w': { base: '1d' }, '1M': { base: '1d' } },
    async history(ref, iv, { endSec, limit }) {
      const q = '/bars?sym=' + encodeURIComponent(ref) + '&tf=' + iv + '&limit=' + Math.max(1, Math.min(5000, limit || 1000)) + (endSec ? '&to=' + Math.floor(endSec) : '');
      const d = await mktGet(q);
      return (d.bars || []).map(mktBar);
    },
    // Live candle: every price the server pushes over SSE (its 1–3 s upstream poll) moves the forming candle in place
    // (close/high/low; a new bucket opens a new candle), and a REST poll of the latest bars reconciles OHLCV with the source:
    // every 60 s while the stream is up, every 20 s (60 s for D) when it is not. Market closed / tab hidden: nothing runs.
    stream(ref, iv, onBar) {
      let stop = false, timer = 0, cur = null;
      const sym = mktSym(ref), ses = sym && sym.session && sym.session !== 'idx' ? sym.session : null;
      const bucket = (t) => (CORE && CORE.sessionBucket ? CORE.sessionBucket(t, iv, ses, false) : Math.floor(t / 60) * 60);
      const emit = (b) => { if (!cur || b.time >= cur.time) cur = Object.assign({}, b); onBar(b); };
      const tick = async () => {
        if (stop) return;
        if (!document.hidden && mktLive(ref)) {
          try { const d = await mktGet('/bars?sym=' + encodeURIComponent(ref) + '&tf=' + iv + '&limit=3', 1); if (!stop) (d.bars || []).map(mktBar).forEach(emit); } catch (e) { /* next tick */ }
        }
        if (!stop) timer = setTimeout(tick, SSE.ok ? 60000 : iv === '1d' ? 60000 : 20000);
      };
      timer = setTimeout(tick, 1500); // first reconcile soon after the history load, so ticks have a bar to move
      const off = sseAdd(ref, (k) => {
        if (stop || !cur || !(k.p > 0)) return;
        const t = bucket(k.t);
        if (t < cur.time) return;
        if (t > cur.time) { if (sym && CORE && !sym.daily && !CORE.marketLive(sym.session || 'fx', k.t)) return; cur = { time: t, open: k.p, high: k.p, low: k.p, close: k.p, volume: 0 }; }
        else { cur.close = k.p; if (k.p > cur.high) cur.high = k.p; if (k.p < cur.low) cur.low = k.p; }
        onBar(Object.assign({}, cur));
      });
      return () => { stop = true; clearTimeout(timer); off(); };
    },
    // daily-bar snapshot; answers younger than 20 s are reused (chart.js refreshes quotes every 9 s)
    async quotes(refs) {
      const out = {}, now = Date.now();
      const need = refs.filter((r) => { const c = QCACHE.get(r); if (c && now - c.at < 20000) { out[r] = c.q; return false; } return true; });
      for (let i = 0; i < need.length; i += 40) {
        const d = await mktGet('/quotes?syms=' + need.slice(i, i + 40).map(encodeURIComponent).join(','), 1);
        for (const [r, q] of Object.entries(d)) { out[r] = q; QCACHE.set(r, { at: Date.now(), q }); }
      }
      return out;
    },
    // quotes ride the same SSE stream (last price + change vs the previous session close); a shared 30 s poller covers
    // symbols the stream does not carry (over its symbol cap, or the stream is down)
    streamQuotes(refs, onQuote) {
      const subs = refs.map((r) => { const set = QSUBS.get(r) || new Set(); QSUBS.set(r, set); set.add(onQuote); return [r, set]; });
      const offs = refs.map((r) => sseAdd(r, (k) => { if (k.p > 0) onQuote(r, { last: k.p, prev: k.pc, chgPct: k.pc ? (k.p - k.pc) / k.pc * 100 : undefined }); }, true));
      if (!qTimer) qTimer = setTimeout(qTick, 30000);
      return () => { offs.forEach((f) => f()); subs.forEach(([r, set]) => { set.delete(onQuote); if (!set.size) QSUBS.delete(r); }); };
    },
  };
  // ---------- one shared Server-Sent Events stream for every watched relay symbol (/api/market/stream?syms=…) ----------
  // Messages are JSON arrays of ticks {s: id, p: last, t: source time (s), pc: previous close}. The set of symbols is the
  // union of live candles (first) and quotes, capped at SSE_MAX; it reconnects (debounced) when the set changes.
  const SSE_MAX = 60;
  const SSE = { es: null, key: '', subs: new Map(), t: 0, ok: false, paused: false, set: new Set(), last: new Map() }; // subs: ref -> {bars:Set, quotes:Set}
  function sseAdd(ref, h, quote) {
    if (typeof EventSource === 'undefined') return () => {};
    let e = SSE.subs.get(ref); if (!e) { e = { bars: new Set(), quotes: new Set() }; SSE.subs.set(ref, e); }
    (quote ? e.quotes : e.bars).add(h); sseSync();
    return () => { (quote ? e.quotes : e.bars).delete(h); if (!e.bars.size && !e.quotes.size && SSE.subs.get(ref) === e) SSE.subs.delete(ref); sseSync(); };
  }
  function sseSync() { clearTimeout(SSE.t); SSE.t = setTimeout(sseOpen, 250); }
  function sseOpen() {
    const all = [...SSE.subs.entries()].sort((a, b) => (b[1].bars.size ? 1 : 0) - (a[1].bars.size ? 1 : 0)).map((x) => x[0]);
    const want = SSE.paused || (typeof document !== 'undefined' && document.hidden) ? [] : all.slice(0, SSE_MAX);
    const key = want.slice().sort().join(',');
    if (key === SSE.key && (SSE.es || !key)) return;
    if (SSE.es) { SSE.es.close(); SSE.es = null; SSE.ok = false; }
    SSE.key = key; SSE.set = new Set(want);
    if (!key) return;
    const es = SSE.es = new EventSource(MKT_API + '/stream?syms=' + want.map(encodeURIComponent).join(','));
    es.onopen = () => { SSE.ok = true; };
    es.onerror = () => { SSE.ok = false; }; // EventSource retries by itself (server sends retry: 3000)
    es.onmessage = (ev) => {
      let arr; try { arr = JSON.parse(ev.data); } catch (er) { return; }
      SSE.ok = true;
      for (const k of [].concat(arr)) {
        const e = SSE.subs.get(k.s); if (!e) continue;
        SSE.last.set(k.s, k);
        noteTick('market:' + k.s, k.t ? k.t * 1000 : 0);
        e.bars.forEach((h) => { try { h(k); } catch (er) { console.error(er); } });
        e.quotes.forEach((h) => { try { h(k); } catch (er) { console.error(er); } });
      }
    };
  }
  HUBS.push({ url: MKT_API + '/stream', pause() { SSE.paused = true; sseOpen(); }, resume() { SSE.paused = false; sseOpen(); }, get open() { return SSE.ok; }, get size() { return SSE.set.size; } });
  const QCACHE = new Map(); // ref -> {at, q}
  const QSUBS = new Map(); // ref -> Set(onQuote)
  let qTimer = 0;
  async function qTick() {
    qTimer = 0;
    const live = [...QSUBS.keys()].filter((r) => mktLive(r) && !(SSE.ok && SSE.set.has(r)));
    if (!document.hidden && live.length) {
      try { const q = await market.quotes(live); for (const r of live) if (q[r]) (QSUBS.get(r) || []).forEach((h) => { try { h(r, q[r]); } catch (e) { console.error(e); } }); } catch (e) { /* next tick */ }
    }
    if (QSUBS.size && !qTimer) qTimer = setTimeout(qTick, 30000);
  }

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
  // ---------- provider: replay feed (/api/hub/replay/*) — Training + Quant history for FX, gold, indices, VN, US ----------
  // Same relay sources as "market", plus our server's monthly 5m store so replay history grows past the sources' short
  // intraday window. Symbols come from the manifest (feedSymbols()); ids RP:<KEY>, kept out of the chart search.
  // Rows on the wire are [t,o,h,l,c,v]; Demo Live polls the latest bars (no websocket).
  const FEED_API = '/api/hub/replay';
  const FEED_SYMS = {}; // 'RP:EURUSD' -> symbol
  let feedManifestP = null;
  const feedBar = (r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] });
  const feedLive = (ref) => { const s = FEED_SYMS['RP:' + ref]; const core = window.BCChartCore; return !s || !core ? true : core.marketLive(s.session || 'fx', Date.now() / 1000); };
  async function feedGet(path, tries = 2) {
    let err;
    for (let i = 0; i < tries; i++) {
      try {
        const r = await limitedFetch(FEED_API + path, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
        let j = null; try { j = await r.json(); } catch (e) { /* not JSON */ }
        if (r.ok && j && j.success) return j.data;
        err = new Error((j && j.message) || 'HTTP ' + r.status); err.status = r.status;
        if (r.status < 500 && r.status !== 429) break;
      } catch (e) { err = e; }
      if (i < tries - 1) await sleep(2000);
    }
    throw err;
  }
  const feed = {
    label: 'BackComTrader replay',
    intervals: { '1m': '1m', '3m': { base: '1m' }, '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '2h': { base: '1h' }, '4h': '4h',
      '6h': { base: '1h' }, '8h': { base: '1h' }, '12h': { base: '1h' }, '1d': '1d', '3d': { base: '1d' }, '1w': { base: '1d' }, '1M': { base: '1d' } },
    async history(ref, iv, { endSec, limit }) {
      const rows = await feedGet('/bars?sym=' + encodeURIComponent(ref) + '&tf=' + iv + '&limit=' + Math.max(1, Math.min(5000, limit || 1000)) + (endSec ? '&end=' + Math.floor(endSec) : ''));
      return (rows || []).map(feedBar);
    },
    stream(ref, iv, onBar) {
      let stop = false, timer = 0;
      const every = iv === '1d' ? 60000 : 20000;
      const tick = async () => {
        if (stop) return;
        if (!document.hidden && feedLive(ref)) {
          try { const rows = await feedGet('/bars?sym=' + encodeURIComponent(ref) + '&tf=' + iv + '&limit=3', 1); if (!stop) rows.map(feedBar).forEach(onBar); } catch (e) { /* next tick */ }
        }
        if (!stop) timer = setTimeout(tick, every);
      };
      timer = setTimeout(tick, every);
      return () => { stop = true; clearTimeout(timer); };
    },
    async quotes(refs) {
      const out = {};
      await Promise.all(refs.map(async (ref) => {
        try { const r = await feedGet('/bars?sym=' + encodeURIComponent(ref) + '&tf=1d&limit=2', 1); const a = r[r.length - 1], b = r[r.length - 2]; if (a) out[ref] = { last: a[4], prev: b ? b[4] : a[1], chgPct: b && b[4] ? (a[4] - b[4]) / b[4] * 100 : 0 }; } catch (e) { /* skip */ }
      }));
      return out;
    },
    streamQuotes() { return () => {}; },
  };
  const FEED_SESSION = { forex: 'fx', commodity: 'fx', index: 'fx', vn: 'vn', us: 'usstock' };
  const FEED_CAT = { forex: 'forex', commodity: 'commodity', index: 'index', vn: 'stock', us: 'stock' };
  /** Replay-feed symbols from the server manifest (cached for the page). Each has .first (first 5m bar, sec), .group, .fx. */
  function feedSymbols() {
    if (!feedManifestP) {
      feedManifestP = feedGet('/manifest').then((m) => Object.entries(m.symbols || {}).map(([key, x]) => {
        const id = 'RP:' + key;
        const s = FEED_SYMS[id] || C(id, x.name || key, FEED_CAT[x.group] || 'index', 'feed', key, { disp: key, short: x.label || key, vi: x.vi, dp: x.dp });
        Object.assign(s, { first: x.first, last: x.last, fx: !!x.fx, group: x.group, srcId: x.src, session: x.src && /^M:/.test(x.src) && x.group === 'index' ? 'idx' : FEED_SESSION[x.group] || 'fx', src: 'RP', exch: 'RP', kind: 'mkt' });
        FEED_SYMS[id] = s;
        return s;
      })).catch((e) => { feedManifestP = null; throw e; });
    }
    return feedManifestP;
  }
  // ---------- provider: OANDA through the relay (same endpoints and SSE as "market"; 4h / 1w are native OANDA bars) ----------
  const oanda = Object.assign({}, market, {
    label: 'OANDA',
    intervals: { '1m': '1m', '3m': { base: '1m' }, '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '2h': { base: '1h' }, '4h': '4h',
      '6h': { base: '1h' }, '8h': { base: '4h' }, '12h': { base: '4h' }, '1d': '1d', '3d': { base: '1d' }, '1w': '1w', '1M': { base: '1d' } },
    async history(ref, iv, o) {
      const bars = await market.history(ref, iv, o);
      if (!bars.length && !(o && o.endSec)) { const e = new Error('oanda_unavailable'); e.status = 503; throw e; } // server lost OANDA: caller falls back
      return bars;
    },
  });
  // ---------- provider: Hyperliquid candles + Swissquote spot live price (XAUUSD / XAGUSD while OANDA is off) ----------
  // History is Hyperliquid's (UTC grid; session filter / 17:00 NY rebuild as for any HL session symbol). The live candle is
  // seeded with the forming HL candle, then every Swissquote tick from the relay SSE (ids FX:XAUUSD / FX:XAGUSD) moves it.
  const SPOT_OF = { 'xyz:GOLD': 'FX:XAUUSD', 'xyz:SILVER': 'FX:XAGUSD' };
  const hlPrev = (ref) => { const c = HL_CTX.xyz && HL_CTX.xyz.data && HL_CTX.xyz.data[ref]; return c ? +c.prevDayPx : 0; };
  const hlspot = {
    label: 'Swissquote + Hyperliquid',
    intervals: hyperliquid.intervals,
    history: (ref, iv, o) => hyperliquid.history(ref, iv, o),
    stream(ref, iv, onBar) {
      const sec = TF_BY_ID[iv] ? TF_BY_ID[iv].sec : 0;
      let cur = null, stop = false;
      if (!sec || !SPOT_OF[ref]) return hyperliquid.stream(ref, iv, onBar);
      hyperliquid.history(ref, iv, { limit: 2, tfSec: sec }).then((rows) => {
        const b = rows && rows[rows.length - 1]; if (stop || !b) return;
        if (cur && cur.time > b.time) return;
        if (cur && cur.time === b.time) { cur.open = b.open; cur.high = Math.max(cur.high, b.high); cur.low = Math.min(cur.low, b.low); cur.volume = b.volume; } else cur = Object.assign({}, b);
        onBar(Object.assign({}, cur));
      }).catch(() => {});
      const off = sseAdd(SPOT_OF[ref], (k) => {
        if (stop || !(k.p > 0)) return;
        const t = Math.floor(k.t / sec) * sec;
        if (cur && t < cur.time) return;
        if (!cur || t > cur.time) { if (CORE && !CORE.marketLive('fx', k.t)) return; cur = { time: t, open: k.p, high: k.p, low: k.p, close: k.p, volume: 0 }; }
        else { cur.close = k.p; if (k.p > cur.high) cur.high = k.p; if (k.p < cur.low) cur.low = k.p; }
        onBar(Object.assign({}, cur));
      });
      return () => { stop = true; off(); };
    },
    async quotes(refs) {
      const q = await hyperliquid.quotes(refs);
      for (const r of refs) {
        const k = SSE.last.get(SPOT_OF[r]); if (!k || !q[r]) continue;
        const prev = q[r].prev || hlPrev(r); q[r].last = k.p; q[r].chgPct = prev ? (k.p - prev) / prev * 100 : q[r].chgPct;
      }
      return q;
    },
    streamQuotes(refs, onQuote) {
      const offs = refs.filter((r) => SPOT_OF[r]).map((r) => sseAdd(SPOT_OF[r], (k) => {
        if (!(k.p > 0)) return; const prev = hlPrev(r);
        onQuote(r, { last: k.p, prev: prev || undefined, chgPct: prev ? (k.p - prev) / prev * 100 : undefined });
      }, true));
      return () => offs.forEach((f) => f());
    },
  };

  // ---------- which feed the server offers: GET /api/market/sources (cached 6 h in localStorage, refreshed once per page) ----------
  const SRC_KEY = 'bc_chart_src_v1';
  const SRCS = { oanda: false, env: null, oa: new Set(), spot: new Set(Object.values(SPOT_OF)), known: false, p: null };
  function applySources(d) {
    if (!d || !d.oanda) return;
    SRCS.oanda = !!d.oanda.on; SRCS.env = d.oanda.env || null; SRCS.oa = new Set(d.oanda.syms || []);
    if (d.spot && Array.isArray(d.spot.syms)) SRCS.spot = new Set(d.spot.syms);
    SRCS.known = true;
    addDynamic((d.oanda.extra || []).map(([id, name, exch, cat]) => ({ id, name, cat, exch: exch || 'OANDA', provider: 'oanda', ref: id, session: 'fx', disp: String(id).slice(3), short: String(id).slice(3) })));
  }
  try { const c = JSON.parse(localStorage.getItem(SRC_KEY) || 'null'); if (c && c.ts && Date.now() - c.ts < 6 * 3600000) applySources(c.d); } catch (e) { /* storage blocked */ }
  function loadSources() {
    if (!SRCS.p) {
      SRCS.p = mktGet('/sources', 1).then((d) => {
        applySources(d);
        try { localStorage.setItem(SRC_KEY, JSON.stringify({ ts: Date.now(), d })); } catch (e) { /* quota */ }
      }).catch(() => { SRCS.known = true; });
    }
    return SRCS.p;
  }
  /** Waits for the sources answer only when nothing is cached yet (at most ms), so the first candles use the right feed. */
  function srcReady(ms = 1200) { const p = loadSources(); return SRCS.known ? Promise.resolve() : Promise.race([p, sleep(ms)]); }
  const oaRefOf = (sym) => (sym.provider === 'oanda' ? sym.ref : sym.oa || (sym.provider === 'market' && /^FX:/.test(String(sym.ref)) ? sym.ref : null));

  const PROVIDERS = { binance, hyperliquid, market, ratio, feed, oanda, hlspot };
  function registerProvider(name, impl) { PROVIDERS[name] = impl; }

  // ---------- public API ----------
  // A "feed" is the provider actually used for a symbol (primary, or fallback after a failure).
  const feedState = {}; // symId -> 'fallback'
  // Source + delay badge, the way TradingView names the exchange and its delay. delay: 0 real-time, n = minutes late
  // (measured, SYNC-AUDIT.md), -1 near real-time (seconds), null = the source does not say.
  const EN = typeof document !== 'undefined' && !/^vi/i.test((document.documentElement && document.documentElement.lang) || 'vi');
  const DELAY_TXT = (d) => (d === 0 ? (EN ? 'real-time' : 'trực tiếp') : d === -1 ? (EN ? 'near real-time' : 'gần trực tiếp') : d > 0 ? (EN ? 'delayed ' + d + ' min' : 'trễ ' + d + ' phút') : (EN ? 'may be delayed' : 'có thể trễ'));
  function sourceOf(sym, provider) {
    if (provider === 'binance') return { name: 'Binance', delay: 0 };
    if (provider === 'hyperliquid') return { name: sym.proxy ? (EN ? 'Hyperliquid · spot proxy' : 'Hyperliquid · giá gần giao ngay') : 'Hyperliquid perp', delay: 0 };
    if (provider === 'oanda') return { name: 'OANDA', delay: 0 };
    if (provider === 'hlspot') return { name: EN ? 'Swissquote spot' : 'Swissquote giao ngay', delay: 0 };
    if (provider === 'market') {
      const src = sym.src, ses = sym.session;
      if (src === 'VN') return { name: 'VNDirect', delay: 0 };
      if (src === 'US') return { name: 'Yahoo', delay: 0 };
      if (src === 'CME') return { name: 'Yahoo · ' + sym.exch, delay: 10 };
      if (src === 'FX') return { name: 'Yahoo FX', delay: -1 };
      if (sym.id === 'M:DXY') return { name: 'Yahoo · ICE', delay: 10 };
      if (ses === 'usstock') return { name: 'Yahoo', delay: 0 };
      return { name: 'Yahoo', delay: null };
    }
    return { name: (PROVIDERS[provider] || {}).label || provider, delay: null };
  }
  function feedOf(sym) {
    if (feedState[sym.id] === 'fallback' && sym.fallback) { const fb = Object.assign({ fallback: true }, sym.fallback); fb.srcLabel = fb.label; fb.delay = 0; return fb; }
    // srcLabel: the legend badge "<source> · <delay>" (Binance · trực tiếp, Yahoo · COMEX · trễ 10 phút, VNDirect · trực tiếp …)
    // OANDA when the server has it for this symbol (feedState 'base' = it failed this session); Swissquote live for spot metals
    const oa = oaRefOf(sym);
    if (oa && feedState[sym.id] !== 'base' && (sym.provider === 'oanda' || (SRCS.oanda && SRCS.oa.has(oa)))) {
      return { provider: 'oanda', ref: oa, label: 'OANDA · ' + oa.replace(/^(FX|OA):/, ''), note: OANDA_NOTE, source: 'OANDA', delay: 0, srcLabel: 'OANDA · ' + DELAY_TXT(0), liveKey: 'market:' + oa };
    }
    if (sym.spot && sym.provider === 'hyperliquid' && SRCS.spot.has(sym.spot) && SPOT_OF[sym.ref]) {
      const so = sourceOf(sym, 'hlspot');
      return { provider: 'hlspot', ref: sym.ref, label: so.name + ' · ' + sym.spot.slice(3) + (EN ? ' (candles: Hyperliquid ' : ' (nến: Hyperliquid ') + sym.ref + ')', note: SPOT_NOTE, source: so.name, delay: 0, srcLabel: so.name + ' · ' + DELAY_TXT(0), liveKey: 'market:' + sym.spot };
    }
    const so = sourceOf(sym, sym.provider);
    return { provider: sym.provider, ref: sym.ref, label: PROVIDERS[sym.provider].label + ' · ' + sym.ref, note: sym.note, source: so.name, delay: so.delay,
      srcLabel: sym.provider === 'ratio' ? PROVIDERS.ratio.label : so.name + ' · ' + DELAY_TXT(so.delay) };
  }
  /** Live-feed health for the legend: {age: ms since the last tick, lag: source→browser ms (when the source stamps ticks)}. */
  function liveInfo(symId) {
    const sym = resolve(symId); if (!sym) return null;
    const f = feedOf(sym); const o = LIVE[f.liveKey || f.provider + ':' + f.ref];
    return o ? { age: Date.now() - o.at, lag: o.lag, delay: f.delay } : { age: null, lag: null, delay: f.delay };
  }
  function supports(sym, tf) {
    if (sym.provider === 'ratio') return sym.legs.every((l) => supports(resolve(l), tf));
    return !!plan(sym, tf);
  }
  // custom timeframes (e.g. 7h, 90m, 2d) are aggregated from the largest native base that divides them (BCChartCore.calcBase)
  const CORE = window.BCChartCore;
  const tfSecOf = (tf) => (TF_BY_ID[tf] ? TF_BY_ID[tf].sec : CORE ? CORE.tfSecs(tf) : 0);
  // Session alignment (TradingView parity): relay symbols get exchange-anchored buckets; Hyperliquid / Binance bars are on a
  // UTC grid, so for a session symbol (XAUUSD, EURUSD, US500 … on HL) bars > 1 h are rebuilt from 1 h bars on the 17:00 New
  // York day and closed-session (weekend) bars are dropped. 'idx' (world indices) keeps the UTC grid.
  const UTC_NATIVE = { hyperliquid: 1, binance: 1, hlspot: 1 };
  const sessionOf = (sym) => (sym && sym.provider !== 'ratio' && sym.session && sym.session !== 'crypto' && sym.session !== 'idx' ? sym.session : null);
  function plan(sym, tf) {
    const feed = feedOf(sym);
    const p = PROVIDERS[feed.provider];
    const session = sessionOf(sym), filter = !!(session && UTC_NATIVE[feed.provider]);
    if (filter && CORE && tfSecOf(tf) > 3600) {
      const sec = tfSecOf(tf), u = CORE.tfUnit(tf), daily = u === 'd' || u === 'w' || u === 'M';
      const base = daily ? '1h' : ['1h', '30m', '15m', '5m', '1m'].find((b) => typeof p.intervals[b] === 'string' && sec % tfSecOf(b) === 0);
      if (!base) return null;
      return { feed, p, iv: p.intervals[base], baseSec: tfSecOf(base), aggSec: sec, aggTf: tf, session, labelled: false, daily, filter };
    }
    const S = (o) => Object.assign(o, { session, labelled: o.baseSec >= 86400, filter });
    let iv = p.intervals[tf];
    if (!iv && CORE && CORE.isTf(tf)) {
      const ladder = [CORE.calcBase(tf).base, '1d', '4h', '1h', '15m', '5m', '1m'];
      const base = ladder.find((b) => typeof p.intervals[b] === 'string' && tfSecOf(tf) % tfSecOf(b) === 0 && tfSecOf(tf) > tfSecOf(b));
      if (!base) return null;
      iv = { base };
    }
    if (!iv) return null;
    if (typeof iv === 'object') return S({ feed, p, iv: p.intervals[iv.base], baseSec: tfSecOf(iv.base), aggSec: tfSecOf(tf), aggTf: tf });
    return S({ feed, p, iv, baseSec: tfSecOf(tf), aggSec: 0 });
  }
  const aggBy = (bars, pl) => (CORE && pl.aggTf ? (CORE.aggregateSession ? CORE.aggregateSession(bars, pl.aggTf, pl.session, pl.labelled) : CORE.aggregate(bars, pl.aggTf)) : aggregate(bars, pl.aggSec));
  const bucketBy = (t, pl) => (CORE && pl.aggTf ? (CORE.sessionBucket ? CORE.sessionBucket(t, pl.aggTf, pl.session, pl.labelled) : CORE.bucketStart(t, pl.aggTf)) : bucketStart(t, pl.aggSec));
  const openOnly = (bars, pl) => (pl.filter && CORE ? bars.filter((b) => CORE.marketLive(pl.session, b.time)) : bars);
  // Session days for a UTC-grid feed: the 1 h bars the feed still serves (HL: last 5000) folded into 17:00 NY days, older
  // days from the feed's own UTC daily bars (weekend days dropped). Returns day bars labelled with their trading date.
  async function sessionDays(pl, ref, endSec, want) {
    const raw = await pl.p.history(ref, pl.iv, { endSec, limit: Math.min(5000, want * 24 + 48), tfSec: 3600 });
    let days = CORE.aggregateSession(openOnly(raw, pl), '1d', pl.session, false);
    if (days.length > 1 && raw.length >= Math.min(5000, want * 24 + 48) - 2) days = days.slice(1); // the oldest day was cut by the page limit
    if (days.length < want) {
      const first = days.length ? days[0].time : endSec || Date.now() / 1000;
      const iv = pl.p.intervals['1d'];
      if (typeof iv === 'string') {
        const older = (await pl.p.history(ref, iv, { endSec: first, limit: want - days.length, tfSec: 86400 }).catch(() => []))
          .filter((b) => b.time < first && new Date(b.time * 1000).getUTCDay() % 6 !== 0);
        days = older.concat(days);
      }
    }
    return days;
  }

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
    if (oaRefOf(sym) || sym.spot) await srcReady();
    let pl = plan(sym, tf);
    if (!pl) throw new Error('Timeframe ' + tf + ' not available for ' + sym.id);
    const ratio = pl.aggSec ? Math.ceil(pl.aggSec / pl.baseSec) : 1;
    const req = { endSec: opt.endSec, limit: (opt.limit || 1000) * ratio, tfSec: pl.baseSec };
    const dayWant = () => (pl.daily ? Math.min(5000, (opt.limit || 1000) * Math.max(1, Math.round(pl.aggSec / 86400))) : 0); // of the current plan
    const fetchRaw = (q) => (pl.daily ? sessionDays(pl, pl.feed.ref, q.endSec, dayWant()) : pl.p.history(pl.feed.ref, pl.iv, q).then((b) => openOnly(b, pl)));
    let bars;
    for (;;) {
      try {
        bars = await fetchRaw(req);
        if (!bars.length && !opt.endSec) throw new Error('empty');
        break;
      } catch (e) {
        // OANDA failed -> the symbol's own feed (Hyperliquid + Swissquote, Yahoo FX …); that failed -> the visible fallback (PAXG chip)
        if (pl.feed.provider === 'oanda' && sym.provider !== 'oanda' && !opt.endSec) feedState[sym.id] = 'base';
        else if (sym.fallback && !pl.feed.fallback && !opt.endSec) feedState[sym.id] = 'fallback';
        else throw e;
        const np = plan(sym, tf); if (!np) throw e;
        pl = np; req.tfSec = pl.baseSec; req.limit = (opt.limit || 1000) * (pl.aggSec ? Math.ceil(pl.aggSec / pl.baseSec) : 1);
      }
    }
    bars.sort((a, b) => a.time - b.time);
    if (pl.daily) bars = pl.aggTf === '1d' ? bars : CORE.aggregateSession(bars, pl.aggTf, pl.session, true);
    else if (pl.aggSec) bars = aggBy(bars, pl);
    // de-dup
    const out = [];
    for (const b of bars) { if (out.length && out[out.length - 1].time === b.time) out[out.length - 1] = b; else out.push(b); }
    return out;
  }

  // Live candles. For aggregated timeframes the base-interval candles are folded into the current bucket.
  function subscribeBars(symId, tf, onBar) {
    const sym = resolve(symId); const pl = sym && plan(sym, tf);
    if (!pl) return () => {};
    const live = (b) => !pl.filter || !CORE || CORE.marketLive(pl.session, b.time); // no weekend ticks on session symbols
    if (!pl.aggSec) return pl.p.stream(pl.feed.ref, pl.iv, (b) => { if (live(b)) onBar(b); });
    const parts = new Map(); let bucket = 0;
    // seed the current bucket with the base candles that closed before we subscribed
    pl.p.history(pl.feed.ref, pl.iv, { limit: Math.ceil(pl.aggSec / pl.baseSec) + 1, tfSec: pl.baseSec }).then((rows) => {
      const t = bucketBy(Date.now() / 1000, pl);
      for (const b of rows) if (live(b) && bucketBy(b.time, pl) === t && !parts.has(b.time)) { bucket = t; parts.set(b.time, b); }
    }).catch(() => {});
    return pl.p.stream(pl.feed.ref, pl.iv, (b) => {
      if (!live(b)) return;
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

  // ---------- symbol universe, cached 7 days per part in localStorage; never blocks first paint ----------
  //   bn   all Binance USDT spot pairs              (bc_chart_univ_v1)
  //   hl   all Hyperliquid main-dex perps            (bc_chart_univ_hl_v1)  HL:<COIN>
  //   mkt  the relay catalog: VN, US, CME, FX, macro (bc_chart_univ_mkt_v1) VN:HPG, US:AAPL, FUT:ES, FX:EURUSD, M:DXY
  // Cached parts are added synchronously when this file loads, so saved layouts and watchlists resolve at once.
  const WEEK = 7 * 86400000;
  const PARTS = {
    hl: {
      key: 'bc_chart_univ_hl_v1',
      fetch: () => hlPost({ type: 'meta' }).then((m) => m.universe.map((u) => (u.isDelisted ? [u.name, 1] : [u.name]))),
      add: (rows) => addDynamic(rows.filter((r) => /^[A-Za-z0-9]{1,20}$/.test(r[0])).map(([c, del]) => ({ id: 'HL:' + c.toUpperCase(), disp: c, short: c, name: c + '-USD perp' + (del ? ' · delisted' : ''), cat: 'crypto', provider: 'hyperliquid', ref: c, exch: 'HL' }))),
    },
    bn: {
      key: 'bc_chart_univ_v1', legacy: (c) => (c && c.v === 1 ? c.crypto : null),
      fetch: () => getJSON(BN_REST.map((b) => b + '/ticker/price')).then((rows) => rows.filter((r) => /USDT$/.test(r.symbol) && !/(UP|DOWN|BULL|BEAR)USDT$/.test(r.symbol) && +r.price > 0)
        .map((r) => ({ id: r.symbol, name: r.symbol.replace(/USDT$/, '') + ' / Tether', cat: 'crypto', provider: 'binance', ref: r.symbol, short: r.symbol.replace(/USDT$/, '') }))),
      add: (rows) => addDynamic(rows),
    },
    mkt: {
      key: 'bc_chart_univ_mkt_v1',
      fetch: () => mktGet('/symbols').then((d) => d.rows),
      add: (rows) => addDynamic(rows.map(([id, name, exch, cat, extra]) => {
        const pfx = String(id).split(':')[0]; const disp = String(id).slice(pfx.length + 1);
        return { id, disp, name, exch, cat, provider: 'market', ref: id, session: extra && extra !== 'd' ? extra : MKT_SESSION[pfx], daily: extra === 'd' };
      })),
    },
  };
  const ORDER = ['hl', 'bn', 'mkt'];
  function readPart(name) {
    const P = PARTS[name];
    try {
      const c = JSON.parse(localStorage.getItem(P.key) || 'null');
      if (c && c.v === 2 && Array.isArray(c.rows)) return c;
      const old = P.legacy && P.legacy(c); if (old) return { v: 2, ts: c.ts, rows: old };
    } catch (e) { /* storage blocked */ }
    return null;
  }
  const hydrated = {};
  ORDER.forEach((n) => { const c = readPart(n); if (c) { try { PARTS[n].add(c.rows); hydrated[n] = c.ts; } catch (e) { /* bad cache */ } } });
  const partRequests = new Map();
  function loadUniversePart(name) {
    const time = hydrated[name];
    if (time && Date.now() - time < WEEK) return Promise.resolve(true);
    if (partRequests.has(name)) return partRequests.get(name);
    const p = PARTS[name].fetch().then((rows) => {
      if (!Array.isArray(rows) || !rows.length) return false;
      PARTS[name].add(rows);
      hydrated[name] = Date.now();
      try { localStorage.setItem(PARTS[name].key, JSON.stringify({ v: 2, ts: hydrated[name], rows })); } catch (e) { /* quota */ }
      return true;
    }).catch(() => false).finally(() => partRequests.delete(name));
    partRequests.set(name, p);
    return p;
  }
  function loadUniverse(part) {
    loadSources();
    const names = Object.hasOwn(PARTS, part) ? [part] : ORDER;
    return Promise.all(names.map(loadUniversePart)).then(() => SYMBOLS);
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

  // ---------- TradingView's official free widget ("Advanced Real-Time Chart", tradingview.com/widget-docs) ----------
  // Opens the same symbol on TradingView's own data, inside their embed (iframe from s3.tradingview.com). Their terms ask
  // to keep the attribution link, which tvWidget() always renders. tvSymbol() maps our ids to TradingView tickers.
  const TV_FIXED = { XAUUSD: 'OANDA:XAUUSD', XAGUSD: 'OANDA:XAGUSD', EURUSD: 'FX:EURUSD', GBPUSD: 'FX:GBPUSD', USDJPY: 'FX:USDJPY',
    WTI: 'TVC:USOIL', BRENT: 'TVC:UKOIL', COPPER: 'CAPITALCOM:COPPER', NATGAS: 'CAPITALCOM:NATURALGAS', US500: 'FOREXCOM:SPXUSD', NAS100: 'FOREXCOM:NSXUSD',
    JP225: 'TVC:NI225', KR200: 'KRX:KOSPI200', 'M:DXY': 'TVC:DXY', 'M:VIX': 'TVC:VIX', 'M:US10Y': 'TVC:US10Y', 'M:US30Y': 'TVC:US30Y', 'M:US05Y': 'TVC:US05Y',
    'M:US13W': 'TVC:US03MY', 'M:SPX': 'SP:SPX', 'M:NDX': 'NASDAQ:NDX', 'M:IXIC': 'NASDAQ:IXIC', 'M:DJI': 'DJ:DJI', 'M:RUT': 'TVC:RUT', 'M:SOX': 'NASDAQ:SOX',
    'M:N225': 'TVC:NI225', 'M:HSI': 'TVC:HSI', 'M:SSEC': 'SSE:000001', 'M:KOSPI': 'TVC:KOSPI', 'M:TWII': 'TWSE:TAIEX', 'M:STI': 'TVC:STI', 'M:NIFTY': 'NSE:NIFTY',
    'M:ASX200': 'ASX:XJO', 'M:DAX': 'XETR:DAX', 'M:FTSE': 'TVC:UKX', 'M:CAC40': 'EURONEXT:PX1', 'M:STOXX50': 'TVC:SX5E', 'VN:VNINDEX': 'HOSE:VNINDEX',
    'VN:VN30': 'HOSE:VN30', 'VN:VN100': 'HOSE:VN100', 'VN:HNXINDEX': 'HNX:HNXINDEX', 'VN:HNX30': 'HNX:HNX30', 'VN:UPCOMINDEX': 'UPCOM:UPINDEX',
    'VN:VN30F1M': 'HNX:VN30F1M', 'VN:VN30F2M': 'HNX:VN30F2M' };
  const FX_MAJOR = /^(EUR|GBP|AUD|NZD|USD|CAD|CHF|JPY){2}$/;
  function tvSymbol(symId) {
    const s = resolve(symId); if (!s || s.provider === 'ratio') return null;
    if (TV_FIXED[s.id]) return TV_FIXED[s.id];
    const d = String(s.disp || s.id);
    if (s.provider === 'binance') return 'BINANCE:' + s.ref;
    if (s.provider === 'hyperliquid') return /^xyz:/i.test(s.ref) ? String(s.ref).slice(4).toUpperCase() : 'BINANCE:' + String(s.ref).toUpperCase() + 'USDT.P';
    if (s.provider === 'oanda') return 'OANDA:' + d;
    if (s.provider !== 'market') return null;
    const src = s.src;
    if (src === 'VN') return (/^(HOSE|HNX|UPCOM)$/.test(s.exch) ? s.exch : 'HOSE') + ':' + d;
    if (src === 'US') return d.replace('.', '_');
    if (src === 'CME') return ({ ICE: 'ICEUS', CBOT: 'CBOT', COMEX: 'COMEX', NYMEX: 'NYMEX' }[s.exch] || 'CME') + ':' + d + '1!';
    if (src === 'FX') return (FX_MAJOR.test(d) ? 'FX:' : 'FX_IDC:') + d;
    return d;
  }
  const TV_IV = { '1m': '1', '3m': '3', '5m': '5', '15m': '15', '30m': '30', '1h': '60', '2h': '120', '4h': '240', '1d': 'D', '1w': 'W', '1M': 'M' };
  /** Render TradingView's Advanced Real-Time Chart widget into `box`; returns the TradingView ticker used (or null). */
  function tvWidget(box, symId, tf, { dark = true, lang = 'vi' } = {}) {
    const tv = tvSymbol(symId); if (!tv || !box) return null;
    box.textContent = '';
    const wrap = document.createElement('div'); wrap.className = 'tradingview-widget-container'; wrap.style.cssText = 'height:100%;width:100%';
    const w = document.createElement('div'); w.className = 'tradingview-widget-container__widget'; w.style.cssText = 'height:calc(100% - 32px);width:100%';
    const cp = document.createElement('div'); cp.className = 'tradingview-widget-copyright';
    const a = document.createElement('a'); a.href = 'https://www.tradingview.com/'; a.rel = 'noopener nofollow'; a.target = '_blank';
    a.textContent = lang !== 'vi' ? 'Track all markets on TradingView' : 'Theo dõi mọi thị trường trên TradingView';
    cp.appendChild(a);
    const sc = document.createElement('script'); sc.type = 'text/javascript'; sc.async = true;
    sc.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    sc.textContent = JSON.stringify({ autosize: true, symbol: tv, interval: TV_IV[tf] || (CORE && CORE.tfSecs(tf) >= 86400 ? 'D' : '60'), timezone: 'Etc/UTC',
      theme: dark ? 'dark' : 'light', style: '1', locale: lang !== 'vi' ? 'en' : 'vi_VN', allow_symbol_change: true, calendar: false, support_host: 'https://www.tradingview.com' });
    wrap.appendChild(w); wrap.appendChild(cp); wrap.appendChild(sc); box.appendChild(wrap);
    return tv;
  }

  function autoDp(price) {
    const a = Math.abs(price);
    if (a >= 1000) return 2; if (a >= 10) return 3; if (a >= 1) return 4; if (a >= 0.1) return 5; if (a >= 0.001) return 6; return 8;
  }

  window.BCChartData = {
    TF, TF_BY_ID, normTf, tfSecOf, SYMBOLS, resolve, search, getBars, subscribeBars, getQuotes, subscribeQuotes,
    feedOf, supports, registerProvider, providers: PROVIDERS, autoDp, aggregate, bucketStart, sleep, loadUniverse, pause, resume, SRC_TAG, hubs: HUBS,
    flowRef, takerBars, aggTrades, streamAggTrades, feedSymbols, liveInfo, sessionOf, tvSymbol, tvWidget,
    sources: () => ({ oanda: SRCS.oanda, env: SRCS.env, oa: [...SRCS.oa], spot: [...SRCS.spot], known: SRCS.known }), loadSources,
  };
})();
