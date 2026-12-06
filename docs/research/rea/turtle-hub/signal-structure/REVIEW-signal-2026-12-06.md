# Signal review for BackComTrader

The reference was compared against the existing observation ledger and the BackComTrader implementation. The chart uses BackComTrader's own public feed inputs, price-action engine and UI.

| Area | Status |
|---|---|
| Symbol picker and watchlist | Search by code or name across supported markets. VN and US stocks, indices, currency pairs, futures, Binance Spot and Hyperliquid are distinguished by market or venue. |
| Symbol chart | D1/W1 for daily assets; H1/H4/D1 for perps and VN30F1M. Higher views use the existing source candles. The view selection does not change the engine's signal rules. |
| Readout | Source, timeframe, OHLC and reported volume, linked crosshair, volume visibility, markers and a return to the newest candles. Open Chart carries the selected symbol and timeframe. |
| Signal details | Open state, previous signals with time held and R where available, and market-specific sidebar cards. VND stock turnover uses the thousands-of-VND quote conversion. |
| Notifications | The signal view links to the existing notifications panel. Market browsing coverage is broader than the alert engine's configured rules. |
| Access | Guest visitors can use the main Chart. Signal and its private feeds require approved broker or IB access. |

## Remaining data gaps

- Per-stock net flows by foreign, proprietary and domestic investor class need a verified feed. Neither price candles nor aggregate volume can supply these breakdowns. The stock view reports traded-value estimates from its own candles.
- The reference's private macro commentary and some of its signal thresholds remain unverified. BackComTrader reports its own public-source rules and does not guarantee matching entries or stops.
- Options, funding and liquidation panels depend on the market and the availability of a supported feed. It is normal for a symbol to have prices without these datasets.
