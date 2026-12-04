# Chart hub big lists — result (before / after)

Owner request (2026-12-04): Signal, Phân tích and the other big hub lists loaded everything at once and were "super
laggy". Baseline and method: [HUB-LISTS-BASELINE.md](HUB-LISTS-BASELINE.md) (same harness,
`devtools/hub-lists-perf.cjs`; "after" = this work's build with the list API served by a local API on a copy of the
live 2026-12-04 data files, `--api=http://127.0.0.1:<port>`). Desktop 1440×900; phone = iPhone 14 viewport, 4× CPU,
Fast 4G. Times start at the tab click with the chart already open. One run per profile on a shared machine: phone
numbers move ±30 % between runs (a quieter run had the Signal board's first rows at 0.74 s, Analysis VN at 1.07 s);
the 10–100× changes are far outside that.

## What changed

1. **List API** `GET /api/hub/list/:board` (`signal-spot`, `signal-vn`, `signal-us`; `server/lib/hub-lists.mjs`,
   `server/routes/hub-lists.mjs`, contract in `src/api/hub.md`): one page (default 50, `size` ≤ 200) + `total`, `all`,
   facet counts; sort / dir / q / side / cf / rd / rw / syms (watchlist) / range (sparkline). Served from a compact
   in-memory index (≈ 100 B + three 0…100 sparklines per row; ~4 700 rows in all) rebuilt when the job's file changes
   (mtime, checked at most every 5 s); responses cached per query until then, ETag/304, `max-age=60`, gzip. Also
   `/item/:sym` (one full row for the asset page) and `/names` (the watchlist picker). Bad / unknown / repeated
   parameters → 400. The static files stay (SEO, history, and the client's fallback when the API is down).
2. **Signal board** (`hub-signal.js`): spot / VN / US tables load page 1 (50 rows) from the API; "Xem thêm" expands to
   the loaded rows, the next page loads when the table is scrolled to its end (or with "Tải thêm 50 · n/total"), the
   following page is prefetched on idle, pages are cached in memory 5 min across re-renders and tab switches, stale
   requests are aborted. Search is debounced 150 ms and runs on the server; header sorts run on the server. The perp
   table (11 rows, bundle) is unchanged. Binance's 1 MB all-pairs ticker is only fetched in the fallback. Stars use one
   watchlist read per paint (was one per row); the live perp prices no longer force a reflow per tick.
   Asset pages of a spot coin / stock read one row (`/item/<SYM>`, ~1 KB) instead of the whole file (up to 2.8 MB).
3. **`BCHub.vrows`** (`chart-hub.js`): virtual `<tbody>` — only the rows near the visible part of the scroll container
   are in the DOM, between spacer rows; the window moves in large steps (hysteresis; every change re-lays out the
   whole table), all live bodies measure first and write after (no layout thrash), next pages are appended without a
   re-render. Used by the Signal board tables (> 50 rows) and the Analysis VN / US screeners (> 100 rows). Short light
   lists stay whole (Analysis crypto ≤ 250 rows, BĐS 467 rows): windowing them was measured to scroll *worse* on the
   phone (see the A/B below).
4. **Analysis screeners** (`hub-analysis.js`): virtualised bodies; typing in a filter re-filters 150 ms after the last
   key on long lists; the VN live-price overlay looks rows up by symbol (was `Array.find` per visible row). Filters,
   presets, sorting, watchlists / bulk star / CSV, deep links (`s_*`, `c_*`) unchanged. The files stay client-side:
   parse 10 / 17 ms on the phone (< 50 ms, so no worker), and the watchlist filter + bulk actions need the whole set.
5. **News** (`hub-news.js`): first paint as soon as our `feed.json` is in (+ whatever else answered within 400 ms); the
   slow external RSS / GitHub parts are merged when they arrive (re-rendered in place while the reader has not
   scrolled or clicked). Clustering keeps token sets per item and only compares clusters inside the 6 h window:
   same clusters (checked on the live feed), 864 → 53 ms for 1 200 items on desktop.
6. **Chart symbol search** (`chart-core.js searchRank`): the diacritic-folded keys of each of the 5 355 symbols are
   memoised instead of folded 5× per symbol per keystroke. The universe itself was already fetched after the first
   candles, cached 7 days and shown 60 rows at a time, so no server search was needed.
7. A `?tab=<module>` link preloads the module's script + CSS together with the chart's own scripts.
8. Data for each tab still loads only when the tab is first opened (modules were already lazy).

## Results (final build)

### desktop

| metric | before | after |
|---|---|---|
| Signal board: data downloaded raw / gzip | 5769 / 1753 KB | 89 / 36 KB |
| Signal board: first rows VN / spot / US | 357 ms / 393 ms / 415 ms | 145 ms / 145 ms / 145 ms |
| Signal board: long tasks while opening | 1 · max 91 ms | 0 · max 0 ms |
| Signal board: "show more" ×3 → rows | 743 ms, 1 · max 2120 ms | 50 ms, 0 · max 0 ms |
| Signal board expanded: DOM nodes / table rows | 105065 / 4688 | 4996 / 142 |
| Signal board: scroll FPS / long tasks | 7 fps · 26 · max 248 ms | 59 fps · 0 · max 0 ms |
| Signal board: DOM rows after scrolling to the end | 4688 | 184 |
| Signal board: search "ap" settles | 157 ms, 4 · max 1665 ms | 187 ms, 0 · max 0 ms |
| Signal board: JS heap (expanded) | 15.8 MB | 8 MB |
| Signal ?tab= deep link (cold): first rows VN / spot / US | 733 ms / 786 ms / 795 ms | 425 ms / 425 ms / 425 ms |
| Signal US stock page: data / ready | 2814 / 1006 KB, 1 935 ms | 2 / 2 KB, 768 ms |
| Analysis VN: first rows | 1 262 ms, 5 · max 1076 ms | 245 ms, 1 · max 78 ms |
| Analysis VN: DOM nodes / rows | 44022 / 1498 | 2924 / 33 |
| Analysis VN: scroll FPS / long tasks | 20 fps · 14 · max 169 ms | 56 fps · 1 · max 53 ms |
| Analysis VN: sort click | 1 347 ms, 1 · max 372 ms | 86 ms, 0 · max 0 ms |
| Analysis VN: typing 3 keys | 4 · max 450 ms | 1 · max 66 ms |
| Analysis US: first rows | 1 131 ms, 2 · max 912 ms | 229 ms, 1 · max 70 ms |
| Analysis US: DOM nodes / rows | 39337 / 1966 | 2559 / 33 |
| Analysis US: scroll FPS / long tasks | 24 fps · 16 · max 139 ms | 58 fps · 0 · max 0 ms |
| Analysis US: sort click | 1 290 ms, 1 · max 358 ms | 82 ms, 0 · max 0 ms |
| Analysis US: typing 3 keys | 4 · max 569 ms | 1 · max 50 ms |
| Analysis crypto: first rows | 189 ms, 1 · max 69 ms | 158 ms, 1 · max 61 ms |
| Analysis crypto: DOM nodes / rows | 4423 / 176 | 4395 / 174 |
| Analysis crypto: scroll FPS / long tasks | 50 fps · 0 · max 0 ms | 60 fps · 0 · max 0 ms |
| Analysis crypto: sort click | 94 ms, 0 · max 0 ms | 72 ms, 0 · max 0 ms |
| Analysis crypto: typing 3 keys | 0 · max 0 ms | 0 · max 0 ms |
| News: first items | 2 819 ms, 1 · max 129 ms | 620 ms, 3 · max 80 ms |
| BĐS: first rows / DOM rows | 210 ms / 469 | 149 ms / 469 |
| BĐS: scroll FPS / long tasks | 60 fps · 0 · max 0 ms | 60 fps · 0 · max 0 ms |
| Chart search: open → list / typing "eth" | 77 ms / 338 ms, 0 · max 0 ms | 61 ms / 315 ms, 0 · max 0 ms |

### phone

| metric | before | after |
|---|---|---|
| Signal board: data downloaded raw / gzip | 5769 / 1753 KB | 89 / 36 KB |
| Signal board: first rows VN / spot / US | 2 380 ms / 2 577 ms / 3 343 ms | 1 272 ms / 1 272 ms / 1 390 ms |
| Signal board: long tasks while opening | 12 · max 567 ms | 6 · max 279 ms |
| Signal board: "show more" ×3 → rows | 7 774 ms, 1 · max 13920 ms | 285 ms, 1 · max 180 ms |
| Signal board expanded: DOM nodes / table rows | 105065 / 4688 | 4952 / 140 |
| Signal board: scroll FPS / long tasks | 8 fps · 25 · max 626 ms | 31 fps · 18 · max 315 ms |
| Signal board: DOM rows after scrolling to the end | 4688 | 187 |
| Signal board: search "ap" settles | 667 ms, 4 · max 13009 ms | 1 729 ms, 8 · max 179 ms |
| Signal board: JS heap (expanded) | 15.7 MB | 8.9 MB |
| Signal ?tab= deep link (cold): first rows VN / spot / US | 6 014 ms / 6 456 ms / 6 602 ms | 2 143 ms / 2 145 ms / 2 145 ms |
| Signal US stock page: data / ready | 2814 / 1006 KB, 3 138 ms | 2 / 2 KB, 1 707 ms |
| Analysis VN: first rows | 12 212 ms, 5 · max 10909 ms | 1 209 ms, 5 · max 226 ms |
| Analysis VN: DOM nodes / rows | 44022 / 1498 | 2924 / 33 |
| Analysis VN: scroll FPS / long tasks | 4 fps · 17 · max 2313 ms | 32 fps · 11 · max 288 ms |
| Analysis VN: sort click | 11 149 ms, 1 · max 2469 ms | 440 ms, 1 · max 67 ms |
| Analysis VN: typing 3 keys | 9 · max 4562 ms | 2 · max 535 ms |
| Analysis US: first rows | 7 583 ms, 6 · max 6325 ms | 1 557 ms, 3 · max 466 ms |
| Analysis US: DOM nodes / rows | 39337 / 1966 | 2559 / 33 |
| Analysis US: scroll FPS / long tasks | 12 fps · 33 · max 589 ms | 31 fps · 18 · max 207 ms |
| Analysis US: sort click | 8 886 ms, 1 · max 2511 ms | 285 ms, 0 · max 0 ms |
| Analysis US: typing 3 keys | 9 · max 7456 ms | 2 · max 106 ms |
| Analysis crypto: first rows | 2 037 ms, 10 · max 693 ms | 1 573 ms, 4 · max 410 ms |
| Analysis crypto: DOM nodes / rows | 4423 / 176 | 4395 / 174 |
| Analysis crypto: scroll FPS / long tasks | 53 fps · 1 · max 52 ms | 56 fps · 1 · max 58 ms |
| Analysis crypto: sort click | 685 ms, 1 · max 192 ms | 477 ms, 1 · max 89 ms |
| Analysis crypto: typing 3 keys | 4 · max 297 ms | 4 · max 159 ms |
| News: first items | 15 627 ms, 5 · max 797 ms | 1 746 ms, 6 · max 728 ms |
| BĐS: first rows / DOM rows | 1 809 ms / 469 | 1 547 ms / 469 |
| BĐS: scroll FPS / long tasks | 52 fps · 11 · max 75 ms | 54 fps · 6 · max 100 ms |
| Chart search: open → list / typing "eth" | 656 ms / 1 170 ms, 4 · max 228 ms | 553 ms / 951 ms, 5 · max 129 ms |

JSON.parse on the phone (for reference; the board no longer parses the signal files): `us.json` 77 ms, `vn.json`
45 ms, `vn-stocks.json` 10 ms, `us-stocks.json` 17 ms, `feed.json` 3 ms. Signal board on the API: 89 KB raw / 36 KB
gzip for the whole board (the 58 KB perp bundle is most of it); a list page is 5–6 KB raw / 2–3 KB gzip.

### A/B on the phone, interleaved runs (base build, then this build, scenario by scenario)

Heavy lists (final build):

| metric | before | after |
|---|---|---|
| Signal board: "show more" ×3 → rows | 5 276 ms, long task 14 495 ms | 474 ms, no long task |
| Signal board: scroll | 6 fps · 22 long tasks, max 485 ms | 30 fps · 14, max 278 ms |
| Analysis VN: first rows | 7 255 ms (one 6 229 ms task) | 1 414 ms |
| Analysis VN: scroll | 8 fps · 31 long tasks, max 569 ms | 33 fps · 9, max 367 ms |
| Analysis US: first rows | 5 337 ms | 1 691 ms |
| Analysis US: scroll | 19 fps · 17, max 485 ms | 32 fps · 18, max 206 ms |

Light lists, windowed (rejected — kept whole in the final build):

| metric | whole (before) | windowed |
|---|---|---|
| Analysis crypto: first rows | 1 197 ms, 3 · max 323 ms | 1 252 ms, 2 · max 323 ms |
| Analysis crypto: DOM nodes / rows | 4395 / 174 | 2301 / 27 |
| Analysis crypto: scroll FPS / long tasks | 43 fps · 1 · max 417 ms | 22 fps · 33 · max 102 ms |
| Analysis crypto: sort click | 410 ms, 1 · max 111 ms | 124 ms, 0 · max 0 ms |
| Analysis crypto: typing 3 keys | 3 · max 167 ms | 3 · max 174 ms |
| BĐS: first rows / DOM rows | 964 ms / 469 | 1 126 ms / 27 |
| BĐS: scroll FPS / long tasks | 57 fps · 1 · max 63 ms | 32 fps · 29 · max 185 ms |

## Targets (throttled phone)

- **DOM rows ≤ ~100**: met for the big lists — a screener keeps ~33 rows, the Signal board 140 over its four tables
  with three expanded (184 after scrolling through 150+ loaded US rows); before: 1 498 / 1 966 / 4 688.
- **First rows < 1 s**: the tab's own work is now small (one ≤ 6 KB page, ≤ 60 rows, no long task > ~300 ms on the
  throttled CPU), but the measured time from the click still includes downloading the module script, its CSS and the
  data over Fast 4G (165 ms RTT each): 0.74–1.3 s for the Signal board, 1.1–1.6 s for the screeners depending on the
  run (was 2.4–3.3 s and 7.6–12.2 s). Desktop: 145–245 ms.
- **No long task > 100 ms while scrolling**: met on desktop (0 long tasks). On the 4×-throttled phone the remaining
  long tasks while scrolling (max ~200–300 ms, from ~500–2 300 ms) are the browser re-laying out the whole auto-width
  table when the window moves; FPS went from 4–12 to ~30. Fixed column widths (`table-layout: fixed`) would remove most
  of that but changes how the tables look, so it is left for a design decision.
- Search on the board settles in ~0.2 s desktop / ~1.7 s phone: that figure includes the live perp prices that keep
  the board changing; the longest task while typing went from 13 s to 0.18 s.

## Checks

- `server/test/hub-lists.test.mjs` (11 tests: paging, sorting with empty values last, search, filters + facets, bad
  parameters → 400, size cap 200, 404s, item / names, ETag / gzip, reload on file change, board numbers vs the page core)
  and the whole server suite: 516 pass.
- `parity-hub-analysis-news-bds.cjs` 164/164, `parity-hub-signal-structure.cjs` 132/132 (fake-auth server, no live
  data), `verify-hub-data.cjs` 18/18 on both paths (list API, and the static-file fallback against the live site),
  `chart-mobile-gestures.cjs` 15/15, `verify-chart-market.cjs` 14/14, `parity-chart.cjs` 173/174 (the one failure, 401s
  from the live `/api` behind a fake sign-in, happens on the base build too). `verify-hub-data.cjs` now accepts the list
  API requests as the data source of the board (the only test change).
