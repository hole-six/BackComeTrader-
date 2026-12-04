# Chart hub big lists — baseline (before the list work)

Owner request (2026-12-04): "in the chart hub the Signal and Phân tích tabs — and any other big list — load ALL data at
once, so opening them is super laggy". Measured on commit `4bc20bd` (origin/main before this work).

## How it was measured

`devtools/hub-lists-perf.cjs` (new): a local build of `src/pages/chart` (`BUILD_OUT=.out-lists node build.mjs
--only=pages/chart`) served like nginx serves the live site (gzip level 5, ETag), a fake signed-in member for
`/api/auth/me`, every other `/api/*` and `/data/*` proxied to https://backcomtrader.vn (live data files of 2026-12-04).
Chromium via Playwright + CDP:

- **desktop**: 1440×900, no throttling.
- **phone**: iPhone 14 viewport (390×844, touch), CPU throttled 4×, DevTools "Fast 4G" (165 ms RTT, 9 Mbps down).
- The owner's flow: the chart opens (`?sym=BTCUSDT&tf=1h`), first candles drawn, 3 s settle, then the tab is opened
  (`BCHub.open(tab, params)`, the same path as a tab click). Every time below starts at that click. "Deep link" =
  a cold `?tab=signal&sig=all` page load instead.
- bytes = CDP `dataReceived` (raw) / `encodedDataLength` (on the wire) of the data requests; long tasks from the Long
  Tasks API; DOM = `getElementsByTagName('*')` / `tbody tr`; scroll = the list's scroll container scrolled 80 px per
  frame for up to 5 s (`scrollTop` set in `requestAnimationFrame`), FPS = frames / time; heap = CDP `JSHeapUsedSize`
  after a forced GC. JSON.parse = `JSON.parse` of the file text timed in the page (same throttling).
- One run per profile on a shared machine (other jobs running): single numbers vary ±20 %; the differences below are
  10–100×, far above the noise.

```
cd devtools && node hub-lists-perf.cjs --dir=../.out-lists --out=baseline.json
```

## Results

### desktop

| metric | value |
|---|---|
| Signal board: data downloaded raw / gzip | 5769 / 1753 KB |
| Signal board: first rows VN / spot / US | 357 ms / 393 ms / 415 ms |
| Signal board: long tasks while opening | 1 · max 91 ms |
| Signal board: "show more" ×3 → rows | 743 ms, 1 · max 2120 ms |
| Signal board expanded: DOM nodes / table rows | 105065 / 4688 |
| Signal board: scroll FPS / long tasks | 7 fps · 26 · max 248 ms |
| Signal board: DOM rows after scrolling to the end | 4688 |
| Signal board: search "ap" settles | 157 ms, 4 · max 1665 ms |
| Signal board: JS heap (expanded) | 15.8 MB |
| Signal ?tab= deep link (cold): first rows VN / spot / US | 733 ms / 786 ms / 795 ms |
| Signal US stock page: data / ready | 2814 / 1006 KB, 1 935 ms |
| Analysis VN: first rows | 1 262 ms, 5 · max 1076 ms |
| Analysis VN: DOM nodes / rows | 44022 / 1498 |
| Analysis VN: scroll FPS / long tasks | 20 fps · 14 · max 169 ms |
| Analysis VN: sort click | 1 347 ms, 1 · max 372 ms |
| Analysis VN: typing 3 keys | 4 · max 450 ms |
| Analysis US: first rows | 1 131 ms, 2 · max 912 ms |
| Analysis US: DOM nodes / rows | 39337 / 1966 |
| Analysis US: scroll FPS / long tasks | 24 fps · 16 · max 139 ms |
| Analysis US: sort click | 1 290 ms, 1 · max 358 ms |
| Analysis US: typing 3 keys | 4 · max 569 ms |
| Analysis crypto: first rows | 189 ms, 1 · max 69 ms |
| Analysis crypto: DOM nodes / rows | 4423 / 176 |
| Analysis crypto: scroll FPS / long tasks | 50 fps · 0 · max 0 ms |
| Analysis crypto: sort click | 94 ms, 0 · max 0 ms |
| Analysis crypto: typing 3 keys | 0 · max 0 ms |
| News: first items | 2 819 ms, 1 · max 129 ms |
| BĐS: first rows / DOM rows | 210 ms / 469 |
| BĐS: scroll FPS / long tasks | 60 fps · 0 · max 0 ms |
| Chart search: open → list / typing "eth" | 77 ms / 338 ms, 0 · max 0 ms |

JSON.parse (in page):
- /data/hub/signals/bundle.json: 58 KB, 0.3 ms
- /data/hub/signals/spot.json: 494 KB, 3 ms
- /data/hub/signals/vn.json: 1390 KB, 6 ms
- /data/hub/signals/us.json: 2813 KB, 11 ms
- /data/analysis/vn-stocks.json: 450 KB, 1.5 ms
- /data/analysis/us-stocks.json: 696 KB, 2.2 ms
- /data/analysis/crypto.json: 36 KB, 0.2 ms
- /data/news/feed.json: 329 KB, 0.5 ms
- /data/bds/districts.json: 121 KB, 0.3 ms
- /api/market/symbols: 227 KB, 0.7 ms

### phone

| metric | value |
|---|---|
| Signal board: data downloaded raw / gzip | 5769 / 1753 KB |
| Signal board: first rows VN / spot / US | 2 380 ms / 2 577 ms / 3 343 ms |
| Signal board: long tasks while opening | 12 · max 567 ms |
| Signal board: "show more" ×3 → rows | 7 774 ms, 1 · max 13920 ms |
| Signal board expanded: DOM nodes / table rows | 105065 / 4688 |
| Signal board: scroll FPS / long tasks | 8 fps · 25 · max 626 ms |
| Signal board: DOM rows after scrolling to the end | 4688 |
| Signal board: search "ap" settles | 667 ms, 4 · max 13009 ms |
| Signal board: JS heap (expanded) | 15.7 MB |
| Signal ?tab= deep link (cold): first rows VN / spot / US | 6 014 ms / 6 456 ms / 6 602 ms |
| Signal US stock page: data / ready | 2814 / 1006 KB, 3 138 ms |
| Analysis VN: first rows | 12 212 ms, 5 · max 10909 ms |
| Analysis VN: DOM nodes / rows | 44022 / 1498 |
| Analysis VN: scroll FPS / long tasks | 4 fps · 17 · max 2313 ms |
| Analysis VN: sort click | 11 149 ms, 1 · max 2469 ms |
| Analysis VN: typing 3 keys | 9 · max 4562 ms |
| Analysis US: first rows | 7 583 ms, 6 · max 6325 ms |
| Analysis US: DOM nodes / rows | 39337 / 1966 |
| Analysis US: scroll FPS / long tasks | 12 fps · 33 · max 589 ms |
| Analysis US: sort click | 8 886 ms, 1 · max 2511 ms |
| Analysis US: typing 3 keys | 9 · max 7456 ms |
| Analysis crypto: first rows | 2 037 ms, 10 · max 693 ms |
| Analysis crypto: DOM nodes / rows | 4423 / 176 |
| Analysis crypto: scroll FPS / long tasks | 53 fps · 1 · max 52 ms |
| Analysis crypto: sort click | 685 ms, 1 · max 192 ms |
| Analysis crypto: typing 3 keys | 4 · max 297 ms |
| News: first items | 15 627 ms, 5 · max 797 ms |
| BĐS: first rows / DOM rows | 1 809 ms / 469 |
| BĐS: scroll FPS / long tasks | 52 fps · 11 · max 75 ms |
| Chart search: open → list / typing "eth" | 656 ms / 1 170 ms, 4 · max 228 ms |

JSON.parse (in page):
- /data/hub/signals/bundle.json: 58 KB, 1.1 ms
- /data/hub/signals/spot.json: 494 KB, 19.4 ms
- /data/hub/signals/vn.json: 1390 KB, 122.2 ms
- /data/hub/signals/us.json: 2813 KB, 123.6 ms
- /data/analysis/vn-stocks.json: 450 KB, 16 ms
- /data/analysis/us-stocks.json: 696 KB, 29 ms
- /data/analysis/crypto.json: 36 KB, 3.3 ms
- /data/news/feed.json: 329 KB, 4.9 ms
- /data/bds/districts.json: 121 KB, 3.5 ms
- /api/market/symbols: 227 KB, 6 ms

(The perp table of the Signal board comes from the 11-row `bundle.json` and is not part of this work.)

## What is slow, and why

- **Signal board** (`hub-signal.js renderBoard`): opening the board downloads all four boards in full —
  `us.json` 2.8 MB, `vn.json` 1.4 MB, `spot.json` 0.5 MB, plus Binance's 24 h ticker for *every* pair (1.0 MB, only
  needed when our spot file is missing): **5.8 MB raw / 1.75 MB gzip**, then parses them (`vn.json` + `us.json` ≈
  245 ms of JSON.parse alone on the phone). "Show more" renders every row of the three tables at once
  (**4 688 rows, 105 000 DOM nodes**, each with an inline SVG sparkline): a **14 s** long task on the phone, and the
  board then scrolls at **8 fps** (long tasks up to 626 ms). Each search keystroke re-sorts and re-renders all four
  tables (a 13 s long task on the phone). Every row also re-read the watchlist from storage (`wlLoad()` per row).
  The live perp prices forced a synchronous reflow per tick (`void px.offsetWidth`), which made every layout of the
  huge board run on the main thread.
- **Signal asset page of a stock** (`loadStockAsset`) downloaded the whole 2.8 MB `us.json` (or `vn.json`) to read one row.
- **Analysis screeners** (`hub-analysis.js viewVn / viewUs`): the files are small enough (125 / 183 KB gzip, parse
  16 / 29 ms on the phone) but every filter change, sort and keystroke rebuilds the whole table — **1 498 rows × 21
  columns = 44 000 DOM nodes** (VN), 1 966 × 16 = 39 000 (US). Opening VN on the phone: **12.2 s** (one 10.9 s
  long task); a sort click 11 s; scrolling 4 fps.
- **News** (`hub-news.js loadFeed`): waits for *all* sources (our `feed.json` + 4 MarketWatch RSS + GitHub topics)
  before showing anything, then clusters the 1 200+ items with an O(n²) Jaccard that rebuilt both token sets on every
  comparison (≈ 0.9 s on desktop): first items after **2.8 s** desktop / **15.6 s** phone. (The list itself is
  already paged 50 per page.)
- **BĐS screener**: 467 rows rendered at once (6 700 DOM nodes); fine on desktop, 1.8 s to first rows on the phone.
- **Chart symbol search**: the universe (5 355 symbols: `/api/market/symbols` 237 KB + Binance prices 156 KB) is
  fetched after the first candles and cached 7 days, and the list already renders 60 rows at a time; the cost is the
  ranking on every keystroke (5 diacritic folds per symbol), 1.2 s for "eth" on the phone.
- Economic calendar (≈ 100 filtered events), Quant (a `<datalist>`) and Training symbol lists are small: not changed.
- Every tab module already loads lazily on first open (`chart-hub.js`); the data loads were the problem, not the code.
