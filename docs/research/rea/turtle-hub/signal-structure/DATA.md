# DATA — what each Signal / Market Structure view needs, and where BackComTrader gets it

Rule: Turtle's hosts (`*.turtletrading.vn`) are reference only and are never called by BackComTrader. Every row below names the reference feed (see `endpoints.json`) and the BackComTrader replacement:

- **public-client**: a public keyless API the browser can call directly (CORS checked 2026-12-02, `cors-probe-public-sources.txt`, plus `../../turtle-apps/cors-probe-public-exchanges.txt`).
- **public-server**: public and keyless, but it needs our server: no CORS, history must be accumulated, a rate limit applies, or heavy compute is needed.
- **own-engine**: we compute it ourselves from public inputs, either client-side or in a server cron. The reference algorithm is not observable.
- **feed/key**: needs an API key, a paid feed or a licence.
- **drop**: not rebuilt.

CORS status of the sources we checked:

- Open to the browser:
  - Hyperliquid info API and WebSocket.
  - Binance spot and futures market data, including the futures-data ratio endpoints, aggTrades, depth, premiumIndex and openInterest.
  - Bybit v5 market data (echoes the Origin).
  - OKX public funding-rate (echoes the Origin).
  - Deribit public v2 (echoes the Origin).
  - Coinbase Exchange order book.
  - alternative.me Fear & Greed.
  - World Bank API.
- Not open to the browser:
  - OKX rubik long/short ratio (no CORS header).
  - CFTC public reporting (403 from a plain client).
  - FRED graph CSV (timed out with no CORS).
  - CBOE delayed quotes (307 redirect, no CORS).
  - Stooq CSV.
  - Every RSS feed tried (VnExpress, CafeF, CoinDesk, Cointelegraph).

## Signal tab — asset page

| View / need | Reference feed | BackComTrader source | Kind |
|---|---|---|---|
| 1H/4H/1D candles, 1 500 bars each (crypto perps and the TradFi perps GOLD, SILVER, WTI, SP500, US100, JP225) | Hyperliquid `candleSnapshot` (public) | Same public API: `POST api.hyperliquid.xyz/info` with `{type:"candleSnapshot",req:{coin,interval,startTime,endTime}}`. HIP-3 TradFi coins use the `xyz:` prefix | public-client |
| Live price, forming bars | Hyperliquid WS `trades` + `candle` | Same public WebSocket | public-client |
| Signal state per asset: signal list, current side, entry, stop, bars in trade (`g, n, ne, nt, ns, nb`) | `/api/bundle.json` (private, refreshed on 15-min boundaries) | **Own signal engine**, run every 15 min as a server cron over public candles and published as a static JSON with the same shape. A crypto-only client-side version is possible. The rules must be ours: a stop-and-reverse system on multi-TF price action, e.g. pivot breakout plus SMA filter plus ATR stop, which the VN30 payload's parameter names `sp,sr,pl,pr,sw,ap,po` and state fields hint at. Never port Turtle's thresholds | own-engine (server cron) |
| Regime per TF (`rh/rf/rd`) and the multi-TF label `c` | private bundle | Own trend-regime classifier per TF on our candles. Label table and gauge as in SIG-MTF-1, the same table the chart tool uses (AUTH-127/AUTH-131) | own-engine |
| Sparklines 7/30/365 | bundle `sp` | Derived from daily closes, which come from the public Hyperliquid 1d candles | public-client |
| Large taker trades (≥ $10k, last ~200 of the day, by venue) | `/api/whale/<coin>/recent.json` | Live: public trade streams aggregated in the browser: Binance spot `<sym>@aggTrade`, Binance futures `<sym>@aggTrade`, OKX `trades`, Bybit `publicTrade`, Hyperliquid `trades`, each filtered by notional. The day's history needs our collector, a small Node service persisting the same streams (writes `/api/tape/<coin>/recent.json`) | public-client (live) + public-server (history) |
| Macro state badge (risk-on/off + confidence) | `phantichcoban…/data/macro_sentiment.json`, an LLM panel | Rule-based macro regime on our server. Inputs: FRED series (DGS10, DXY proxy, VIX, CPI), via the FRED API with a free key or keyless graph CSV fetched server-side; World Bank for VN; alternative.me F&G. Confidence = share of agreeing rules. No LLM | public-server (FRED key optional) |
| Liquidation pressure card (modelled clusters around price) | `/api/liqheatmap/<sym>.json` (hourly model) | Own model on the server. Inputs: public open interest (Binance `openInterest` + `openInterestHist`, Bybit tickers, OKX open-interest, Hyperliquid `metaAndAssetCtxs`), recent candles, and a leverage-tier assumption that spreads new OI at entry price across 5×…100× liquidation prices; hourly cron | own-engine (server) |
| Crowd positioning card: retail L/S, whale L/S, COT, F&G | `/api/positioning/grid.json` | Retail L/S: Binance `globalLongShortAccountRatio` + Bybit `account-ratio` (public-client). Whale L/S: Binance `topLongShortPositionRatio` (public-client). Funding: Binance `premiumIndex`, Bybit tickers, OKX funding-rate, HL ctxs (public-client). F&G: alternative.me (public-client). COT: CFTC weekly reports, server cron. A 60 s server cache is recommended to stay under exchange rate limits | public-client + public-server (COT) |
| Options card (net GEX, flip, max pain, call/put walls) | `/api/gex/<sym>/today.json` | BTC/ETH/SOL: Deribit public options data (`get_instruments`, `get_book_summary_by_currency` for OI and mark IV, `get_index_price`), plus our own Black-Scholes gamma × OI × S² aggregation, flip = zero-crossing of the gamma profile, max pain from OI, every 1–3 min on the server. Compute is heavy for a phone, so do it server-side. TradFi (SPY/QQQ/GLD/SLV/USO): no keyless CORS source. Needs a server pulling delayed CBOE chains (licence terms to check) or a paid options feed | own-engine (server) / feed for TradFi |
| Related news (5 headlines per asset) | `news.turtletrading.vn/api/news/…` | Our RSS aggregator on the server. Crypto: CoinDesk, Cointelegraph, The Block, Decrypt. Markets/macro: Reuters (if licensed), MarketWatch, Investing.com RSS. VN: VnExpress Kinh doanh, CafeF, VietnamBiz, Tuổi Trẻ Kinh doanh. Match on aliases and refresh every 10 min. BackComTrader already has a news/econ-calendar stack to reuse | public-server |
| Watchlist, layout sizes, indicator settings | localStorage | localStorage with BackComTrader keys | client |
| Signal alerts (Web Push) | hub push server (AUTH-21…26) | Own push server + alert engine (DELTA chart item 1) | server |

## Signal tab — board

| Need | Reference | BackComTrader | Kind |
|---|---|---|---|
| 11 perp/commodity/index rows: state, PnL, regimes, label, sparkline | bundle.json | Own engine output (same cron as above) | own-engine |
| VN30F1M futures row | `/api/derivative/vn30f1m.json` | VN futures bars from a Vietnamese public source on the server (exchange/broker public chart endpoints, CORS-blocked → proxy), then the same engine | public-server |
| VN stocks (≈ 205), D1/W1 | `stocks-summary.json` | VN EOD bars (Vietnamese public market-data endpoints via server) + engine D1/W1 | public-server |
| Binance spot coins (≈ 324), D1/W1 | `/api/stock/spot-summary.json` | Binance `api/v3/klines` 1d/1w (public-client, CORS *), so the board can compute it client-side, or a server cron for speed | public-client / own cron |
| US S&P 500 + ETFs (562), D1/W1 | `/api/stock/us-stocks-summary.json` | US EOD bars: Stooq CSV (keyless, no CORS) or another EOD source on the server | public-server |
| Live prices for the 11 perps | Hyperliquid WS trades | Same public WS | public-client |

## Market Structure tab

| Layer / panel | Reference feed | BackComTrader source | Kind |
|---|---|---|---|
| Candles 1m…1d, 30-day window, live | Hyperliquid candleSnapshot + WS `candle`/`allMids` (incl. `dex:"xyz"`) | Same public API/WS | public-client |
| GEX snapshot (stats bar, levels, VPVR, GEX profile, strike table, touch %, pin, ATM IV, σ, vanna, charm, HVL, net dollar) | `/api/gex/<sym>/today.json` | As in the options card: Deribit public + own model on the server (crypto); TradFi needs a chain feed. Touch probability and pin risk are model outputs. We define them ourselves, e.g. touch = probability of reaching the strike within the horizon under lognormal IV (barrier formula), pin = probability of finishing within ±x % of max pain. Net dollar = our tape's buy−sell per price bucket | own-engine (server) / feed |
| GEX history (walls, flip over time) | `/api/gex/<sym>/<day>.json` | Our server appends each snapshot as `[ts, spot, flip, maxPain, netGex, top12]` into daily files and keeps 30 days | own-engine (server) |
| Footprint (buy/sell per price cell, 8 venues) | `/api/footprint/<slug>/<tf>/…` | Live from page open: browser aggregates public trade streams per price bucket. History (30 days) needs our collector | public-client (live) + public-server (history) |
| CVD (cumulative taker delta) | `/api/cvd/<slug>/bundle*.json` | Same collector, as cumulative Σ(buy − sell) per 60 s / 300 s. A live-only CVD can run client-side | public-server |
| Big Tape (≥ threshold prints, weeks) | `/api/whale/<slug>/bigtape*.json`, `recent.json` | Collector (see large taker trades) | public-server |
| OB Spot (Binance spot + Coinbase L2) | `/api/book/<slug>/latest.json` | Browser: Binance spot depth WS `<sym>@depth@100ms` + REST snapshot `api/v3/depth` (CORS *), Coinbase `level2` WS, merged per price bucket | public-client |
| OB Perp (Binance perp + Hyperliquid) | `/api/book/<slug>/perp_latest.json` | Binance futures depth WS + `fapi/v1/depth` (CORS *), Hyperliquid WS `l2Book` | public-client |
| Liq Zones heatmap (modelled, 30 days × hourly) | `/api/liqheatmap/<sym>.json` | Own model (see liquidation card) | own-engine (server) |
| HL Liq (empirical hourly levels) | `/api/liqheatmap_emp/<sym>_hist.json` | Hyperliquid positions are public but not bulk-queryable without heavy crawling, so optional. Recommend dropping in v1 | drop (v1) |
| Liq Flow (realized liquidations, ≥ $20k) + LiqVol histogram | `/api/liq/<sym>/aggliq.json`, `bigliq.json`, `/api/cga/<sym>/liqagg.json` | Public liquidation streams: Binance `!forceOrder@arr`, Bybit `allLiquidation.<sym>`, OKX `liquidation-orders`. Live in the browser, history via our collector. The reference's cross-exchange volume came from a keyed aggregator, so our collector replaces it | public-client (live) + public-server |
| Regime strip: funding, retail L/S, whale L/S, COT index, F&G | `/api/cga/<sym>/pos.json`, `/api/cot/<sym>.json`, `/api/sentiment/<sym>.json` | Funding/L-S/F&G as in the positioning card (public-client). COT: CFTC weekly (server cron; index = position of net spec in its 26/52-week range, z-score over the same window). OANDA retail book (GLD/SLV/FX) needs an OANDA key, so show "—" | public-client + public-server; OANDA = feed/key |
| House exposure / Papertrade layer | `/api/papertrade/*` | Not rebuilt (third-party venue data) | drop |
| TradFi tape/footprint/book on HL proxies | various | Hyperliquid xyz perps: trades, l2Book, candles (public) | public-client |

## Minimum server for a faithful v1

1. Cron every 15 min: signal engine plus regimes and labels for 11 perps and Binance spot. Daily: VN stocks, VN30F1M, US stocks. Output: static JSON.
2. Trade/liquidation collector, a WebSocket client for Binance, Bybit, OKX, Coinbase and Hyperliquid. Outputs: big tape, footprint per TF, CVD, liquidation bins. Keeps 30 days.
3. Options job every 1–3 min (Deribit, BTC/ETH/SOL), producing the GEX snapshot and the daily history.
4. Positioning cache every 60 s (exchange ratios, funding, F&G) and weekly COT.
5. RSS aggregator every 10 min, plus macro rules daily or hourly.

Everything else (candles, live prices, books, live footprint/tape since page open, math, drawing) runs in the browser against public APIs. This fits DECISIONS.md: the site is static today and the dynamic backend is deferred, so steps 1–5 belong to `server/` once the backend is enabled. Until then the views can ship crypto-only, client-side, with a "since page open" label on order-flow layers.
