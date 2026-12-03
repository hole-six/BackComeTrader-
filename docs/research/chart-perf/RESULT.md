# Chart performance — result (before / after)

Request: make the BackComTrader chart (`/vi/tools/chart`) feel as fast as TradingView. Baseline and method:
[BASELINE.md](BASELINE.md). Tool: `devtools/chart-perf.cjs` (local build served like nginx, fake signed-in member,
`/api` + `/data` proxied to the live site, Chromium + CDP; phone = iPhone 14 viewport, 4× CPU, "Fast 4G").

**Before** = `ea17e53` (current chart code incl. the data agent's live-feed work, without this work), HTTP/1.1, JS/CSS
`no-cache`, as the live server was. **After** = `67d42ad` + follow-ups, measured on HTTP/1.1 and on **HTTP/2** (what the
live server now speaks). Runs were interleaved (before → after → after-h2, 3 rounds; the machine was shared with other
jobs, so treat ±20 % as noise). Medians.

## Targets

| target | result |
|---|---|
| first candle < 1.0 s desktop, warm | **0.18–0.20 s** (was 0.44 s) |
| first candle < 2.0 s throttled phone, warm | **1.07 s h2 / 1.27 s h1** (was 2.25 s) |
| symbol switch < 300 ms for cached data | **31–62 ms desktop, 83–144 ms phone** (bars on screen) |

## Load

| | desktop before | desktop after (h1 / h2) | phone before | phone after (h1 / h2) |
|---|---|---|---|---|
| FCP, cold | 144 ms | 128 / 128 ms | 960 ms | 920 / 820 ms |
| LCP, cold | 144 ms | 128 / 128 ms | 3 316 ms | 2 668 / 1 620 ms |
| **first candle, cold** | **785 ms** | **389 / 431 ms** | **3 002 ms** | **2 393 / 1 826 ms** |
| **first candle, warm** | **441 ms** | **201 / 177 ms** (fresh bars 269 / 271) | **2 249 ms** | **1 267 / 1 069 ms** |
| DOMContentLoaded, warm | 186 ms | 140 / 136 ms | 1 483 ms | 1 088 / 810 ms |
| warm visit: JS/CSS revalidations (304) | 15 | **0** | 15 | **0** |
| JS raw / gzip (first load) | 954 / 306 KB | 969 / 311 KB (+ chart-boot.js 3 KB) | same | same |
| long tasks during load, warm | 1 · 50 ms | 0 | 8 · 1 192 ms | 11 · 1 364 / 10 · 931 ms |

The phone "after h1" cold runs all opened XAUUSD 1m (the deep-link bug below, fixed afterwards), the others BTCUSDT 15m —
one request either way.

## Interaction

| | desktop before | desktop after (h1 / h2) | phone before | phone after (h1 / h2) |
|---|---|---|---|---|
| symbol switch, first time: VN:HPG / US:AAPL / BTCUSDT | 574 / 316 / 46 ms | 351 / 319 / 51 · 149 / 80 / 45 ms | 633 / 359 / 653 ms | 383 / 400 / 216 · 284 / 321 / 165 ms |
| symbol switch, cached (bars on screen) | 37–48 ms | 31–62 ms | 124–170 ms | 83–144 ms |
| timeframe 1h / 4h / 15m (back) / 1h (again) | 171 / 167 / 41 / 36 ms | 171 / 175 / 45 / 39 ms | 442 / 439 / 634 / 111 ms | 493 / 430 / 122 / 158 · 489 / 367 / 344 / 170 ms |
| 2×2 layout, all 4 panes drawn | 228 ms | 212 / 170 ms | — | — |
| long tasks while panning + zooming | 0 | 0 | 4 · 260 ms (max 80) | 8 · 472 (max 69) / 1 · 51 ms |
| `chart-mobile-gestures` pan check (4× CPU) | 37–41 long tasks, worst 98–108 ms (flaky) | — | | **2–4 long tasks, worst 58 ms** |

Cached symbol switches were already fast in memory (15 s); the IndexedDB cache now makes them instant after that too
(and across visits), with the network refresh drawn when it lands.

## Live ticks (BTCUSDT 1m, Binance per-trade feed, 30 s)

Tick-to-paint = candle websocket message → the animation frame in which the chart draws the updated series.

| | desktop before | desktop after | phone before | phone after |
|---|---|---|---|---|
| volume only: p50 / p90 | 22 / 29 ms | **5 / 23 ms** | 56 / 96 ms | 131 / 346 ms |
| volume only: long tasks while streaming | 0 | 0 | 122 · 8.4 s | **32 · 2.0 s** |
| + 8 indicators: p50 / p90 | 24 / 56 ms | **8 / 26 ms** | 84 / 180 ms | 535 / 766 ms |
| + 8 indicators: long tasks while streaming | 0 | 0 | 216 · **21.8 s of 30 s** | **77 · 10.5 s** |
| `parity-chart` perf (5 000 bars + 9 indicators, wheel zoom while streaming): frame p95 | 133–217 ms (fail) | **17–33 ms (pass)** | | |

On a desktop every tick is painted in the next frame. On a 4×-throttled phone a single redraw of the chart takes
60–300 ms, so drawing every trade saturated the main thread (73 % in long tasks with 8 indicators: pan, zoom and taps
lag). Now, while long tasks are being observed, ticks are applied at most every 5 × the longest recent task
(100 ms–1 s, about 20 % of the main thread), so the phone stays responsive at the cost of tick latency on heavy
charts; at rest the fast path is used again. Real phones run 2–4× faster than this throttle.

Memory after 10 min streaming BTCUSDT 1m (desktop): before 7.3 → 8.0 MB, after 7.1 → 7.8 MB; DOM nodes and listeners
flat (2 914 / 179).

## Server relay (`/api/market/bars`, from the VPS)

| | before | after |
|---|---|---|
| cache miss (upstream) | 190–265 ms | same (first request of a symbol) |
| memory hit | 2–3 ms | 2–3 ms |
| latest window just past its 15 s / 60 s TTL | 188–220 ms (upstream again) | **4–8 ms** (stale-while-revalidate) |

Stale-while-revalidate only for first-page requests (`limit` ≥ 100) and at most min(2 bars, 5 min) stale; the chart's
live poll / stream (limit 3) always waits for fresh data, so no bar is skipped. Responses are gzip via nginx with
`Cache-Control: public, max-age=10` (unchanged). Test: `server/test/market-swr.test.mjs`.

## What changed

Transport / caching
- nginx (`deploy/nginx-backcomtrader.vn.conf`, live): **HTTP/2** on backcomtrader.vn (it negotiated HTTP/1.1 only:
  25 render-blocking files over 6 sockets on a phone), and a one-year **immutable** cache for `/assets` CSS/JS requested
  with `?h=<hash>`; everything else still revalidates.
- `src/layout/layout.mjs`: every page's own CSS/JS URL gets `?h=<8 hex of the file + the CI rewrite scripts>`, so
  repeat visits load scripts and styles without a single round trip and a changed file always has a new URL.
  (A first version keyed on `?v=` for ~2.5 h, which also hit hand-set release tags; app `VERSION`, admin `V` and
  `announce.css` were bumped so no browser keeps a copy cached in that window.)
- `dns-prefetch` for the Binance stream host next to the existing preconnects.

Critical path
- `chart-boot.js` (new) runs right after `chart-core.js` + `chart-data.js`, before lightweight-charts and the rest:
  it starts the bars request of the panes that will be on screen (URL `?sym=&tf=` or the saved layout) through the same
  in-memory cache key the pane uses, and keeps the last 1 000 bars per symbol + TF in IndexedDB (60 entries).
- Panes draw cached bars at once, then swap in the fresh ones (same series, view kept at the same distance from the
  last bar; live updates start on the fresh data). Tests and `loadedSym` still mean "fresh bars".
- First page is 1 000 bars for every provider (one Binance request instead of 1 000 + 500 in sequence); older pages
  still load when you scroll left.
- Boot: the watchlist, quote feeds, MTF card and universe refresh start after the first candles (or 2.5 s); no forced
  layouts in the boot path (watchlist `scrollTop`, favourites bar, empty pane-legend layout).
- Hub deep-link fix: on a slow network the hub's first tab activation (a timer) could run before chart.js and drop
  `?sym=&tf=` from the URL, so the chart opened the default symbol; the chart tab now keeps its one-shot query.

Rendering / live
- The first tick of a frame goes to the series at once (painted in the next frame); further ticks in that frame fold
  into one update; only the last one or two points are built (no full re-map of the bars per tick).
- Indicator tick updates touch only the last point (plus the previous one after a new bar). Before, every tick tried
  to update the second-to-last point, which lightweight-charts rejects, and fell back to `setData` of every plot.
  Repainting plots (ZigZag, regression, Ichimoku…) are re-set only when their values changed; new bars do the full
  re-set in idle time; the tick-time recompute adapts to its own cost.
- Ticks wait while the user wheels / drags / pinches; adaptive rate under long tasks (see above).
- Watchlist quote flashes restart in one frame for all rows instead of a forced reflow per row (that reflow was the
  worst long task while panning on a phone).

Kept as is (measured, not worth it now): critical-CSS inlining (CSS is not on the first-candle path once on HTTP/2 and
immutable cache), lazy-loading valuation/on-chain/pine (16 KB gzip, created by the layers at pane creation), DPR cap
(lightweight-charts sizes its canvases itself and the mobile suite checks full DPR), the synchronous first-visit
`/api/hub/sync` XHR in chart-hub.js (by design, first visit of a browser only).

## Tests

- `devtools/parity-chart.cjs`: 173/174 — the one failure is console 401s from `/api/hub/sync` in the fake-auth harness
  (same on the before build). Waits now require fresh bars (`loadedSym`) and the code layer's own pane.
- `devtools/verify-chart-market.cjs` 14/14, `devtools/chart-mobile-gestures.cjs` 15/15, `devtools/verify-hub-data.cjs`
  18/18, server `npm test` green.

Reproduce:
```
BUILD_OUT=.out-chartperf node build.mjs --only=pages/chart
cd devtools && node chart-perf.cjs --dir=../.out-chartperf [--h2] --runs=3 [--tick=30 --tickinds=0|8] [--soak=10]
```
