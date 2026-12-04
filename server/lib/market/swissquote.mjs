// Spot metals live price for the chart relay when OANDA is not configured: Swissquote's public best-bid/offer quotes.
//   GET https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD   (keyless, JSON, ~0.5 s from the VPS)
// The answer is a list of trading platforms, each with spread profiles {spreadProfile, bid, ask} and a ts (ms). The tightest
// profile ("elite", else "prime", "premium", "standard") is used and its mid (bid+ask)/2 is the tick: within ~0.01% of
// OANDA:XAUUSD, unlike PAXG/USDT (a token that trades ~0.4% under spot). Polled server-side by MarketStream only while
// somebody watches the symbol and the FX week is open; browsers never call Swissquote.

export const SQ_BASE = 'https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/';
/** relay id -> Swissquote instrument path */
export const SQ_INSTRUMENTS = { 'FX:XAUUSD': 'XAU/USD', 'FX:XAGUSD': 'XAG/USD' };
const PROFILES = ['elite', 'prime', 'premium', 'standard'];

/** Parse one bboquotes answer into {bid, ask, mid, t (s), profile} or null when it carries no usable price. */
export function parseSwissquote(j) {
  if (!Array.isArray(j)) return null;
  for (const prof of PROFILES) {
    let best = null;
    for (const row of j) {
      const p = Array.isArray(row?.spreadProfilePrices) ? row.spreadProfilePrices.find((x) => x?.spreadProfile === prof) : null;
      const bid = +p?.bid, ask = +p?.ask, ts = +row?.ts;
      if (!(bid > 0) || !(ask >= bid) || (ask - bid) / bid > 0.01) continue; // crossed / absurd spreads are skipped
      if (!best || ts > best.ts) best = { bid, ask, ts };
    }
    if (best) return { bid: best.bid, ask: best.ask, mid: +((best.bid + best.ask) / 2).toPrecision(8), t: best.ts > 0 ? Math.floor(best.ts / 1000) : null, profile: prof };
  }
  return null;
}

export const swissquoteUrl = (id) => (SQ_INSTRUMENTS[id] ? SQ_BASE + SQ_INSTRUMENTS[id] : null);
