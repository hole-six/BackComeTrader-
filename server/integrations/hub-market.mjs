// Chart hub "Signal" + "Market Structure" tabs — server data jobs, documented STUB (not wired into jobs.mjs or any route).
// OWNER: hub module signal-structure. Contract: src/api/hub.md "Signal + Market Structure". Keys: docs/KEYS.md
// "Chart hub Signal / Market Structure data". Ledger: docs/research/rea/turtle-hub/signal-structure/LEDGER.md + DATA.md.
//
// What works TODAY without a server (assets/js/pages/hub-signal.js, hub-structure.js), all keyless + CORS open:
//   - Candles + live prices: Hyperliquid info/WS (crypto perps, HIP-3 xyz proxies for gold/silver/oil/indices) via BCChartData.
//   - Signal state per asset: OUR engine (BCHubSigCore.engine: 24-bar breakout, stop-and-reverse, 2×ATR(14) initial stop,
//     3×ATR trailing) + per-TF regime (BCChartCore.mtfTrend) computed in the browser from public candles.
//   - Large taker trades / Big Tape / footprint / net dollar / CVD (live): Binance spot+perp aggTrade, Bybit publicTrade,
//     OKX trades, Hyperliquid trades, Coinbase matches — SINCE PAGE OPEN only. Historical CVD from Binance kline taker volume.
//   - Liquidations (live): Binance forceOrder, Bybit allLiquidation, OKX liquidation-orders — since page open.
//   - Liquidation zones: OUR model (BCHubSigCore.liqModel) on Binance openInterestHist + futures klines.
//   - Options GEX (BTC/ETH/SOL): OUR Black-Scholes model (BCHubSigCore.gexSnapshot) on Deribit book summaries.
//   - Positioning: Binance/Bybit account + top-trader ratios, funding (Binance, Bybit, OKX, Hyperliquid), alternative.me F&G.
//   - Macro badge: OUR rule-based regime (S&P 500, BTC, gold, EURUSD daily regimes + F&G votes). No LLM.
//
// What needs THIS server (static JSON written under OUT_DIR; the browser falls back to the client path or an honest empty
// state while a file is missing):
//   1. signals/bundle.json           every 15 min  OUR engine over public candles for the perps + Binance spot (D1/W1);
//                                                  daily for VN stocks, VN30F1M and US stocks (needs a VN/US EOD source).
//   2. tape/<coin>/recent.json, footprint/<coin>/<tf>/<day>.json, cvd/<coin>.json, liq/<coin>/<day>.json
//                                    continuous     trade + liquidation COLLECTOR (WebSocket clients for the venues above),
//                                                  30-day retention. Removes the "since page open" limit.
//   3. gex/<sym>/today.json + gex/<sym>/<YYYY-MM-DD>.json
//                                    every 1–3 min  Deribit (keyless) for BTC/ETH/SOL; SPY/QQQ/GLD/SLV/USO need an options
//                                                  chain feed (OPTIONS_FEED_PROVIDER + OPTIONS_FEED_API_KEY) — CBOE delayed
//                                                  quotes have licence terms to check first.
//   4. positioning/grid.json (60 s) + cot/<sym>.json (weekly, CFTC public reporting, keyless but 403 to plain clients →
//      send a real User-Agent) + optional OANDA retail book (OANDA_API_TOKEN) for GLD/SLV/FX.
//   5. macro/state.json (hourly) from FRED series (keyless CSV, FRED_API_KEY optional) + World Bank; news/<slug>.json
//      (10 min) from the RSS aggregator of the News module (server/integrations/hub-news.mjs).
// Push alerts for signal flips need the hub push server (server/integrations/hub-push.mjs) + job 1.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export const meta = {
  provider: 'hub-market', name: 'Chart hub Signal / Market Structure data jobs', kind: 'market-data', docs: 'src/api/hub.md',
  env: ['OPTIONS_FEED_PROVIDER', 'OPTIONS_FEED_API_KEY', 'FRED_API_KEY', 'OANDA_API_TOKEN', 'VN_DATA_PROVIDER', 'VN_DATA_API_KEY', 'US_EOD_PROVIDER', 'US_EOD_API_KEY', 'HUB_COLLECTOR_ENABLED'],
};

export const OUT_DIR = '/data/hub';
export const PERPS = ['BTC', 'ETH', 'SOL', 'HYPE', 'xyz:GOLD', 'xyz:SILVER', 'xyz:CL', 'xyz:SP500', 'xyz:XYZ100', 'xyz:JP225'];
export const MS_SYMBOLS = { BTC: 'deribit', ETH: 'deribit', SOL: 'deribit', SPY: 'feed', QQQ: 'feed', GLD: 'feed', SLV: 'feed', USO: 'feed' };
export const VENUES = {
  binance_perp: 'wss://fstream.binance.com/ws/<sym>@aggTrade', binance_spot: 'wss://stream.binance.com:9443/ws/<sym>@aggTrade',
  bybit: 'wss://stream.bybit.com/v5/public/linear (publicTrade.<SYM>, allLiquidation.<SYM>)', okx: 'wss://ws.okx.com:8443/ws/v5/public (trades, liquidation-orders)',
  hl: 'wss://api.hyperliquid.xyz/ws (trades)', coinbase_spot: 'wss://ws-feed.exchange.coinbase.com (matches)', binance_liq: 'wss://fstream.binance.com/ws/<sym>@forceOrder',
};

// File shapes (same field names the browser already uses, so the client can switch source without code changes)
export const SHAPES = {
  'signals/bundle.json': '{u: updatedMs, engine: "bct-sar-v1", coins: {<id>: {g:[{t, s:1|0, p, x}], n, ne, nt, ns, nb, rh, rf, rd, c:{k, rule}, p, sp:{7:[], 30:[], 365:[]}}}}',
  'tape/<coin>/recent.json': '{u, rows:[{ts, venue, side:"buy"|"sell", px, sz, usd}]}  (≥ $10k, newest last, 3 days)',
  'footprint/<coin>/<tf>/<day>.json': '{tf, step, bars:[{t, cells:{<price>:[buy, sell]}, src:{<venue>: vol}}]}',
  'cvd/<coin>.json': '{step: 300, points:[[t, cumUsdM]]}',
  'liq/<coin>/<day>.json': '{rows:[{ts, venue, side:"long"|"short", px, usd}]}',
  'gex/<sym>/today.json': 'BCHubSigCore.gexSnapshot output: {spot, net_gex, zero_dte_gex, call_gex, put_gex, pc_ratio, vanna, charm, regime, signal, gamma_flip, max_pain, pin_risk, atm_iv, em1, em2, up1, dn1, up2, dn2, horizon_h, nearest_expiry, levels[12], profile[], hvl, ts}',
  'gex/<sym>/<day>.json': '[[ts, spot, flip, maxPain, netGex, [[strike, gex]×12]]]  (the browser recorder writes the same rows to localStorage)',
  'positioning/grid.json': '{u, rows:{<SYM>: {retail, retailBy, whale, whaleBy, funding, fundingBy, fng:{value, cls}, cot:{z, net, state, lean}}}}',
  'macro/state.json': '{u, state:"risk_on"|"risk_off"|"neutral", confidence, votes:{spx, btc, gold, usd, fng, dgs10, vix}}',
};

// The pure cores are UMD files shared with the browser, so the server computes exactly what the page shows.
export function cores() {
  return { sig: require('../../assets/js/pages/hub-signal.js'), ms: require('../../assets/js/pages/hub-structure.js') };
}

export class NotConfigured extends Error {
  constructor(what) { super(`${what}: not configured (see docs/KEYS.md "Chart hub Signal / Market Structure data")`); this.code = 'not_configured'; this.status = 501; }
}

/** Compute one bundle entry from public candles (arrays of {time, open, high, low, close, volume}). */
export function signalEntry(bars1h, bars1d) {
  const { sig } = cores();
  const agg = (bars, sec) => { const out = []; for (const b of bars) { const t = Math.floor(b.time / sec) * sec, l = out[out.length - 1]; if (l && l.time === t) { l.high = Math.max(l.high, b.high); l.low = Math.min(l.low, b.low); l.close = b.close; l.volume += b.volume; } else out.push({ ...b, time: t }); } return out; };
  const st = sig.engine(bars1h.slice(0, -1));
  st.rh = sig.regimeCode(bars1h); st.rf = sig.regimeCode(agg(bars1h, 14400)); st.rd = sig.regimeCode(bars1d);
  st.c = sig.confluence([st.rh, st.rf, st.rd]);
  const dc = bars1d.map((b) => b.close); st.sp = { 7: dc.slice(-7), 30: dc.slice(-30), 365: sig.downsample(dc.slice(-365), 52) };
  return st;
}

export function create({ env = {}, fetchImpl = globalThis.fetch, now = Date.now } = {}) {
  const has = (k) => Boolean(env[k]);
  return {
    meta,
    status: () => ({ collector: has('HUB_COLLECTOR_ENABLED'), tradfiOptions: has('OPTIONS_FEED_PROVIDER') && has('OPTIONS_FEED_API_KEY'), fred: true, fredKey: has('FRED_API_KEY'), oanda: has('OANDA_API_TOKEN'), vnStocks: has('VN_DATA_PROVIDER') && has('VN_DATA_API_KEY'), usStocks: has('US_EOD_PROVIDER') }),
    // job 3, crypto: keyless. Returns the snapshot object written to gex/<sym>/today.json.
    async gexCrypto(base) {
      const { sig } = cores(); const cur = base === 'SOL' ? 'USDC' : base;
      const sum = await (await fetchImpl(`https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${cur}&kind=option`)).json();
      const idx = await (await fetchImpl(`https://www.deribit.com/api/v2/public/get_index_price?index_name=${base.toLowerCase()}_usd${cur === 'USDC' ? 'c' : ''}`)).json();
      const rows = (sum.result || []).filter((r) => r.instrument_name.startsWith(base + '-') || r.instrument_name.startsWith(base + '_USDC-')).map((r) => ({ name: r.instrument_name, oi: +r.open_interest || 0, iv: +r.mark_iv || 0, size: 1 }));
      return sig.gexSnapshot(rows, idx.result && idx.result.index_price, now());
    },
    async gexTradfi(sym) { if (!has('OPTIONS_FEED_PROVIDER')) throw new NotConfigured(`TradFi option chain for ${sym}`); throw new NotConfigured(`OPTIONS_FEED_PROVIDER=${env.OPTIONS_FEED_PROVIDER} adapter`); },
    async collector() { if (!has('HUB_COLLECTOR_ENABLED')) throw new NotConfigured('trade/liquidation collector (HUB_COLLECTOR_ENABLED=1)'); throw new NotConfigured('collector service (to be written: one WebSocket client per VENUES entry)'); },
    async cot() { throw new NotConfigured('CFTC COT job (keyless; needs a User-Agent and a weekly cron)'); },
    async vnStocks() { if (!has('VN_DATA_PROVIDER')) throw new NotConfigured('VN stock/VN30F1M EOD bars'); throw new NotConfigured('VN data adapter'); },
  };
}
