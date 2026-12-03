# Chart performance — baseline (before any optimisation)

Owner request: "the main chart is a bit slower than TradingView". Measured 2026-12-03 on commit `45ade60`
(chart code before the chart-perf work and before the data agent's SSE / per-trade changes).

## How it was measured

`devtools/chart-perf.cjs` (new): a local build of `src/pages/chart` served the way nginx serves the live site
(gzip level 5, ETag, the live `Cache-Control` rules, HTTP/1.1 like the live server at the time), a fake signed-in
member for `/api/auth/me`, every other `/api/*` and `/data/*` proxied to https://backcomtrader.vn, Binance and
Hyperliquid reached directly. Chromium via Playwright + CDP.

- **desktop**: 1440×900, no throttling.
- **phone**: iPhone 14 viewport (390×844, touch, DPR 3), CPU throttled 4×, DevTools "Fast 4G" (165 ms RTT,
  9 Mbps down / 1.5 Mbps up).
- URL `/vi/tools/chart?sym=BTCUSDT&tf=15m`; 3 runs per profile, medians below. "cold" = new browser profile,
  "warm" = second visit with the same profile (HTTP cache + storage).
- First candle = first animation frame with bars in the active pane and the loading state hidden.
  Live tick = first later frame in which the last bar changed. Long tasks from the Long Tasks API.
- The machine was shared with other jobs (30–75 % CPU from other processes), so single numbers vary ±20 %.

```
cd devtools && node chart-perf.cjs --dir=../.out-chartperf --assets=<frozen copy of assets/> --runs=3 --soak=10
```

## Results (median of 3)

| metric | desktop | phone (4× CPU, Fast 4G) |
|---|---|---|
| FCP | 168 ms | 772 ms |
| LCP | 168 ms | 1 948 ms |
| DOMContentLoaded | 308 ms | 1 941 ms |
| **first candle, cold** | **756 ms** (678–1 032) | **2 763 ms** (2 575–2 956) |
| **first candle, warm** | **492 ms** (378–525) | **1 908 ms** (1 797–2 216) |
| first websocket message (cold) | 726 ms | 2 233 ms |
| first live update on screen (cold) | 1 971 ms | 5 352 ms |
| requests on first load | 60 | 60 |
| same-origin JS (16 files) raw / gzip | 929 KB / 297 KB | same |
| same-origin CSS (6 files) raw / gzip | 277 KB / 58 KB | same |
| warm visit: revalidation requests (304) | 15 | 15 |
| long tasks during load (cold) | 3 · 261 ms total · max 107 ms | 9 · 1 580 ms total · max 319 ms |
| long tasks during load (warm) | 0 | 9 · 997 ms total · max 226 ms |
| long tasks during pan + zoom | 0 | 4 · 324 ms total · max 131 ms |
| symbol switch, first time XAUUSD / VN:HPG / US:AAPL / BTCUSDT | 529 / 542 / 134 / 48 ms | — / 781 / 695 / 663 ms |
| symbol switch, same list again (in-memory cache ≤ 15 s) | 47 / 51 / 46 / 49 ms | 327 / 329 / 323 / 287 ms |
| timeframe switch 1h / 4h / back to 15m / 1h again | 240 / 188 / 36 / 59 ms | 380 / 380 / 607 / 331 ms |
| 4-pane layout (2×2) until all 4 panes have bars | 188 ms, no long task | (phones stack 1 pane) |
| JS heap after 10 min streaming BTCUSDT 1m (desktop) | 7.3 MB → 8.0 MB, DOM nodes 2 907 → 2 908, listeners 176 → 176 | |

Notes: on the throttled phone the `?sym=BTCUSDT` deep link was lost in 2 of 3 cold runs (the chart opened the default
XAUUSD 1m); first-load numbers are still comparable (one request either way).

## Where the time went (waterfall + CPU profile)

Desktop cold, 756 ms to the first candle:
- all 25 CSS/JS files arrive by ~50 ms (local), but the bars request only starts at **~270 ms**: it waits for every
  deferred script (lightweight-charts, hub, indicators, pine, drawings, valuation, onchain, layers, pane, chart.js) to
  run and for chart.js to build the panes.
- `chart-hub.js` makes a **synchronous** XHR `/api/hub/sync?since=0` on a browser's first visit (≈100 ms blocked).
- Binance intraday history = **two sequential requests** (1 000 + 500 bars, ≈430 ms together) before anything is drawn.
- Boot also fires the MTF card (3 kline requests), watchlist quotes (13 requests) and the symbol universe
  (`/api/market/symbols` 59 KB + Binance `ticker/price` + HL meta) in the same burst as the first bars.

Phone cold, ≈2.8 s:
- **HTTP/1.1** (the live server did not negotiate h2): 25 render/parse-blocking CSS/JS files over 6 connections at
  165 ms RTT → the last script lands at ~1.6 s; 14 font files compete for the same 1.1 MB/s.
- then ~300 ms of script evaluation (4× CPU) before the bars request starts (~1.9 s), then the bars.

Phone warm, ≈1.9 s, everything cached: 15 revalidation round trips (`Cache-Control: no-cache` on every JS/CSS) plus
~1 s of main-thread work: script evaluation ~0.5 s, style/layout ~0.4 s including **forced layouts** in the boot path
(`renderWatchlist` reads `scrollTop` 3× — once each from boot, `syncAll()` and the universe refresh —
`placeFavBar` reads `getBoundingClientRect`, `layoutPaneLegends` reads it even with no sub-pane legend).

Live updates: ticks were queued and applied in a `requestAnimationFrame`, then lightweight-charts painted in the *next*
frame (≈1–2 frames tick → paint). Every 250 ms the indicators were fully recomputed and repainting plots (ZigZag,
regression, Ichimoku…) re-set with `setData` even when unchanged.

## Server relay (measured on the VPS, `curl` to 127.0.0.1:4700)

| request | cache miss (upstream) | memory hit |
|---|---|---|
| `/api/market/bars?sym=VN:HPG&tf=1d&limit=1000` | 265 ms | 2 ms |
| `/api/market/bars?sym=US:AAPL&tf=15m&limit=1500` | 213 ms | 2–3 ms |
| same, 16 s later (15 s TTL expired) | 188 ms | — |

Responses were already gzip (`Content-Encoding: gzip`) with `Cache-Control: public, max-age=10`. A latest window
expires after 15 s (60 s daily), so a popular chart opened after that waits ~200 ms for the upstream every time.
From the client network: TTFB 64–120 ms for cached relay hits, 260–300 ms for misses; the chart HTML 70 ms.
