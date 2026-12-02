// Chart hub "Training" (bar replay + Demo Live) and "Quant" (backtester) — licensed market-data feed, documented STUB
// (not wired into any route yet). OWNER: hub module training-quant. Contract: src/api/hub.md "Training + Quant".
//
// What works TODAY without a server (assets/js/pages/hub-training.js, hub-quant.js): crypto replay/backtests on Binance
// public klines (keyless, CORS open, history since 2017), XAUUSD through the PAXG/USDT proxy, Hyperliquid xyz perps for
// the last 5000 bars, Demo Live on Binance public WebSocket, real BTC/ETH/SOL funding from Binance futures (keyless).
//
// What needs this server + a key (no keyless intraday source exists):
//   - Forex majors/crosses, XAUUSD spot, XAGUSD, oil, SPX500, NAS100, DE30, JP225 … at 5m back to ~2010 for Replay/Quant;
//   - Demo Live for those symbols (streaming quotes);
//   - optional: VN30F1M / VN stocks daily (public VN APIs, keyless but unofficial — owner must clear their ToS first).
//
// Planned routes (same origin, JSON):
//   GET /api/hub/replay/manifest                       → { v:1, tf:"5m", symbols: { EURUSD: { first, last, fx:true, label } … } }
//   GET /api/hub/replay/bars?sym=EURUSD&tf=5m&end=<sec>&limit=1000
//                                                      → [[t,o,h,l,c,v], …] ascending, t < end (same paging as Binance klines)
//   GET /api/hub/replay/live?sym=EURUSD  (Server-Sent Events) → data: {"t":sec,"o":…,"h":…,"l":…,"c":…,"v":…} forming 5m candle
// The browser adapter would register a `feed` provider in chart-data.js (registerProvider) so Training/Quant need no change.
// Bars are cached on disk per symbol/month (server/data/replay/<sym>/<yyyy-mm>.json) so the vendor is hit once per month.

export const meta = {
  provider: 'hub-replay-feed', name: 'Training/Quant licensed FX & index feed', kind: 'market-data', docs: 'src/api/hub.md',
  env: ['REPLAY_FEED_PROVIDER', 'OANDA_API_TOKEN', 'OANDA_ENV', 'TWELVEDATA_API_KEY'],
};

export const PROVIDERS = {
  oanda: { env: ['OANDA_API_TOKEN', 'OANDA_ENV'], history: 'https://api-fxpractice.oanda.com/v3/instruments/{ins}/candles', stream: 'https://stream-fxpractice.oanda.com/v3/accounts/{acct}/pricing/stream' },
  twelvedata: { env: ['TWELVEDATA_API_KEY'], history: 'https://api.twelvedata.com/time_series', stream: 'wss://ws.twelvedata.com/v1/quotes/price' },
};
export const SYMBOLS = ['EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'AUDUSD', 'USDCAD', 'NZDUSD', 'EURJPY', 'EURGBP', 'GBPJPY', 'AUDJPY', 'XAUUSD', 'XAGUSD', 'WTI', 'SPX500', 'NAS100', 'DE30', 'JP225'];
export const TFS = ['1m', '5m', '15m', '30m', '1h', '4h', '1d'];

export class NotConfigured extends Error {
  constructor(what) { super(`${what}: the licensed replay feed is not configured (see docs/KEYS.md "Chart hub Training/Quant feed")`); this.code = 'not_configured'; this.status = 501; }
}

/** Which env vars are missing for the chosen provider. */
export function status(env = process.env) {
  const p = PROVIDERS[env.REPLAY_FEED_PROVIDER || ''];
  if (!p) return { ok: false, missing: ['REPLAY_FEED_PROVIDER (oanda | twelvedata)'] };
  const missing = p.env.filter((k) => !env[k]);
  return { ok: !missing.length, provider: env.REPLAY_FEED_PROVIDER, missing };
}

/** Validate a bars query exactly as the browser adapter will send it. */
export function normalizeBarsQuery(q) {
  const sym = String((q && q.sym) || '').toUpperCase(); const tf = String((q && q.tf) || '5m');
  const end = Math.floor(Number(q && q.end) || Date.now() / 1000); const limit = Math.max(1, Math.min(1000, Math.floor(Number(q && q.limit) || 1000)));
  if (!SYMBOLS.includes(sym)) return { ok: false, error: 'symbol' };
  if (!TFS.includes(tf)) return { ok: false, error: 'tf' };
  if (end < 946684800) return { ok: false, error: 'end' };
  return { ok: true, value: { sym, tf, end, limit } };
}

export async function bars(query, env = process.env) {
  const q = normalizeBarsQuery(query); if (!q.ok) { const e = new Error('bad query: ' + q.error); e.status = 400; throw e; }
  if (!status(env).ok) throw new NotConfigured('bars');
  throw new NotConfigured('bars (route + vendor client not built yet)');
}
export async function liveStream() { throw new NotConfigured('live'); }
