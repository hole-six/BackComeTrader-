# turtle-hub / training-quant-more — reconstruction obligation ledger

Reference (third party, behaviour only — never reuse its code, text, images or data, never call its backend, never submit anything): `https://app.turtletrading.vn/chart?sym=XAUUSD&tf=1m`. From there the bottom tab bar leads to **Training** (iframe `replay.turtletrading.vn`), **Quant** (iframe `quant.turtletrading.vn`) and **⋯ Khác** → Wiki (`wiki.`), Blog (`blog.`), **Bật thông báo** (hub notification modal) and **Cài đặt** (hub settings overlay).

Observed on 2026-12-02 in our own headless Chromium (CDP port 9363), with no account; Turtle has none (AUTH-1). Telemetry and analytics beacons were aborted, and the push, sync and report endpoints were guarded so that only GET requests could pass. Nothing was saved or created on the reference.

This file adds **HUB-training-quant-more-1 … HUB-training-quant-more-88** and continues `../../turtle-apps/LEDGER.md` (#1–#77) and `../../turtle-apps-auth/LEDGER.md` (AUTH-1…142).

Section tags:

| Tag | Area |
|---|---|
| TRN | Training |
| QNT | Quant |
| KHC | Khác / hub |
| WIKI | Wiki |
| BLOG | Blog |

Formulas below are restated in our own words from the module logic. Constants are the reference's values.

Machine-readable files:

- `endpoints.json`: 25 static reference endpoints with our replacement for each, plus 115 observed request groups.
- `test-vectors.json`: 37 vectors, 37/37 passing. Our own implementation was checked against live readings, and the Quant ones also against the reference engine run in a scratch-only harness.
- `DATA.md`: each data need mapped to our public source or to the server or feed it needs.
- `screens.md`: layout.

REA `build-reconstruction-obligation-ledger`: evidence `ev_5f21e4edcdd0d6359a984e62dd0c7d2e639fe8de2322000a5bb4e9cce4e3ee67`, ledger `rol_cf366b0e8a9f3140c90c4213eb5b15d220409b66b1c9943b072f75e942f34b0d` — 182 obligations (88 reviewed here), 180 required, 0 verified (nothing built against it yet), 2 out-of-scope. Full page: `LEDGER-rea.json`. Builder: `node docs/research/rea/turtle-hub/training-quant-more/tools/build-rea-ledger.cjs <scratch>`.

Line refs:

| Prefix | File |
|---|---|
| `TR####` | `src/replay_inline_7.js` (Training main module, 5 575 lines) |
| `QA####` | `src/quant_app.js` |
| `QE####` | `src/quant_engine.js` |
| `QI6:` | `src/quant_inline_6.js` |
| `HUB####` | `src/hub_inline_3.js` (hub, same build as AUTH) |
| `TCI` | `src/replay_custom-indicators.js` |

`src/` holds the sources saved from the live session; they are evidence only. Drivers in `tools/` run with `NODE_PATH=devtools/node_modules` against port 9363.

## Evidence

| Alias | REA evidence id | File | What |
|---|---|---|---|
| ER1 | `ev_d0b87135306f5d391f34381909b2cbf2117b9c5c6a020629b7b8cf8bb08ee8f9` | rea-replay-bundle.json | analyze-web-bundle, Training (hub /replay page, replay origin allowed; 28 scripts) |
| ER2 | `ev_c913b1b5dc7b5a7f0d805e19b750988f1e9d781b6ecc471379c3c135e5777a13` | rea-replay-inspect.json | inspect-web-page --include-storage-keys --include-script-sources (+JSON/WS shapes) |
| ER3 | 34 records, `listeners/replay-01…34.json` | listeners/ | inspect-web-event-listeners on every Training control (top-level replay page at 768 px, which skips the desktop redirect) |
| ER4 | `ev_69e80ffdfac9588b14f463cefd74a03a58190552c3e8b486c8ce125e6db2e467` | rea-replay-observe.json | observe-web-session for 150 s while `tools/drive-replay.cjs` exercised every control |
| ER5 | `ev_c843558478e0ae53cbb5698c43fa14f244bfd34c718a96f3d0e1d9493665cb9c` | rea-replay-jsapp.json | export-web-scripts (`scripts-replay/`) → analyze-javascript-application |
| ER6 | `ev_52fe15f89d520c52b486abd157d6c5e070947f57486f65bf5fc8f5542c9d911a` | rea-replay-har.json | inspect-web-network-capture of `har/replay-all.har` (45 entries) |
| ER7 | `ev_03b938af71db9185883d7d21f768c0e365bfe98ed2fa22e1725510d662e2cd97` | rea-replay-endpoints-compare.json | compare-static-and-observed-endpoints (ER5 vs ER6) |
| EQ1 | `ev_3f6eb59189ba44af5c337fa8ea24fff18d2de749f363b8cd26aec6949bb23f7d` | rea-quant-bundle.json | analyze-web-bundle, Quant (top-level quant page) |
| EQ2 | `ev_ea5c49fd5af8ffe7ad9c88c32cb376d09db0152dcc43eec30697c427b7950ec4` | rea-quant-inspect.json | inspect-web-page with storage keys and sources |
| EQ3 | 31 records, `listeners/quant-01…31.json` | listeners/ | inspect-web-event-listeners on every Quant control |
| EQ4 | `ev_2a09245e42d3b9c62847eac1c9016282cb698a58c055d5503de8dd08708d19c2` | rea-quant-observe.json | observe-web-session for 170 s during `tools/drive-quant.cjs` |
| EQ5 | `ev_68858080dae24fe57d22d51e5890db45c2e5543e2655c9693f633d2647089931` | rea-quant-jsapp.json | export-web-scripts (`scripts-quant/`) → analyze-javascript-application |
| EQ6 | `ev_ae9c30b4dce4f860ac6cecffa7bfe3e52cdc1f5260ea9e6c2f4cc25fb4edebed` | rea-quant-har.json | inspect-web-network-capture of `har/quant-all.har` (62) |
| EQ7 | `ev_f14b396d5285cd1e0ebb3a67a90c5c11a2d2c7250f9445f8bb74763cbc4b012c` | rea-quant-endpoints-compare.json | compare-static-and-observed-endpoints (EQ5 vs EQ6) |
| EH1 | `ev_385ae9b8e00a8afae06c66011e633bbe3dd6342908606569e744a9d227d6bb51` | rea-hub-bundle.json | analyze-web-bundle, hub shell (Khác, Cài đặt, notifications) |
| EH2 | `ev_a114d1c0668fe147d0b909dcb7fefd3030ace8bc77d10375d26d45fc26879e10` | rea-hub-inspect.json | inspect-web-page with storage keys and sources |
| EH3 | 10 records, `listeners/hub-01…10.json` | listeners/ | listeners on #moreBtn, #setThemeSw, #setCopSw, #setSync, #setGuide, #setReport, #setClose, tabs, #scrim |
| EH4 | `ev_f53cc425c2dea9c884385c5c41ca1af5f9c2ecfcf8a261fac7359690c341b738` | rea-hub-observe.json | observe-web-session for 120 s during `tools/drive-hub.cjs` (Khác, notifications, settings, wiki, blog) |
| EH5 | `ev_bd87b363aadeae32d75fc90a5963549632e6485f37ef7fd6becf885cf1701a80` | rea-hub-jsapp.json | export-web-scripts (`scripts-hub/`) → analyze-javascript-application |
| EH6 | `ev_c699773205022d91d84331b7eef85e9c98968522c1b88fa45c9065f67f444f8d` | rea-hub-har.json | inspect-web-network-capture of `har/hub-all.har` (56) |
| EH7 | `ev_97eafd29ec194ee56d001644480e7cc1c95d37e2d14f28c71f3103f371a4ee60` | rea-hub-endpoints-compare.json | compare-static-and-observed-endpoints (EH5 vs EH6) |
| EW1 | `ev_49e924593d06af05cd10a813482a352deb747018ea469475d02aba884dfebfed` | rea-wiki-bundle.json | analyze-web-bundle, hub /wiki (wiki origin allowed) |
| EW2 | `ev_773de9f8d7586fc84099e92259ce9f4be95f04fb9bac7492d3f23a49c9b87006` | rea-wiki-inspect.json | inspect-web-page with storage keys and sources (`scripts-wiki/`) |
| EB1 | `ev_2cf10044a7feb54018dbe9a4d093eb8d254d2cd2419eb5eae2782135764d3748` | rea-blog-bundle.json | analyze-web-bundle, hub /blog |
| EB2 | `ev_9b5d102dd1f5632cc68dfb3e6b75053b433fca00f50b4cfd10f5409b19668819` | rea-blog-inspect.json | inspect-web-page with storage keys and sources (`scripts-blog/`) |

Supporting files (Playwright over the same CDP browser; REA `capture-browser-scenario` is unusable in this install):

| Alias | File(s) | What |
|---|---|---|
| DR | driver-replay.json, driver-replay-session.json | every Training control, step by step, with the state read back |
| DQ | driver-quant.json, driver-quant2.json | Quant run, modals, presets, Apply to Chart (window.open stubbed) |
| DH | driver-hub.json | Khác menu, notification flow (blocked branch live, modal tabs read only), Cài đặt, wiki, blog |
| HT | hubtab-replay.json, hubtab-quant.json, recon-0.json | first-load network of each tab inside the hub |
| HAR | har/*.har | our HAR recorder (no bodies, no cookies) |
| TV | test-vectors.json | test vectors |

## Training — modes, data, time

### HUB-training-quant-more-1. [TRN-1] Purpose, two modes, paper account of $10 000
- Training is a paper-trading trainer. Every trade is simulated; no order ever reaches an exchange.
- It has two modes:
  - **Replay**: historical bars revealed one source bar at a time.
  - **Demo Live**: real-time prices on a persistent virtual account.
- The starting balance is `initialEquity = 10000`. Equity is shown as `$10,000.00`, using en-US grouping with 2 decimals; negative values show as `-$x`.
- The help modal states both modes and the shortcuts (TRN-36).
- Evidence: TR636-667 (STATE), TR4299-4302 (money format), DR `boot-state`. ER1, ER2.

### HUB-training-quant-more-2. [TRN-2] Symbol universe and deep link `?sym=`
- The dropdown groups and their values:

  | Group | Values |
  |---|---|
  | Crypto | btc, eth, sol, bnb, xrp, doge |
  | Forex | eurusd, gbpusd, usdjpy, usdchf, audusd, usdcad, nzdusd, eurjpy, eurgbp, gbpjpy, audjpy |
  | Commodity / Index | xauusd, oil, spx500, nas100, dax "DE30 (DAX)", nikkei225 "JP225 (Nikkei 225)" |
  | VN Phái sinh | vn30f1m |
  | VN Stock | about 120 tickers, values `vn_<ticker>`, labelled in upper case |

- The manifest also covers 53 instruments: 35 FX pairs, XAG, Dow, FTSE, STOXX50, Hang Seng and others. Quant exposes all of them; the Training dropdown shows only the subset above.
- `?sym=<value>` selects a symbol if the manifest knows it, or if it is `vn_<t>` with a known stock. A valid deep link that differs from the autosaved symbol wins over resume.
- Every symbol change rewrites the URL to `?sym=…`. It keeps `hubtheme`, and keeps `uiv2=0` / `hubstate=2` when present.
- Evidence: DR `symbol-options`, src/replay_data_manifest.json, TR3253-3262, TR5512-5524.

### HUB-training-quant-more-3. [TRN-3] Data model and loading order
- **Manifest.** Shape: `{tf:"5m", fmt:"[time,open,high,low,close,volume]", coins:{sym:{years[], firstBar, lastBar, totalBars, label?, dual?, daily?}}, stocks:{tf:"1d", path, symbols:{t:{start,end,totalBars,firstBar,lastBar,h1?}}}}`.
  - A separate m1 manifest `{version, symbols:{sym:{firstBar,lastBar,months[]}}}` is merged into each coin as `.m1`.
  - Both files carry the cache-buster `?v=<DATA_VERSION>`.
- **Bars.** One file per symbol per year, holding 5m bars as tuples `[t,o,h,l,c,v]` (t in Unix seconds).
- **Load order.**
  - The latest year loads first, so the chart is usable at once. The remaining years then load newest to oldest in the background.
  - After each background year, the source array is rebuilt and the cursor is re-found by binary search on its timestamp, so the replay position never jumps.
  - When the load completes, a toast says `<SYM> fully loaded — <n> years available`.
- **Retry.** Every fetch is tried up to 3 times, with 350 ms then 700 ms backoff, on network errors and 5xx responses. A 4xx response fails at once.
- **Load messages.** While loading, the chart shows the centred message `Loading <SYM> <year>...`. Failures toast `load year <y> failed: <msg>` or `Manifest load failed: <msg>`.
- **Special symbols.**
  - VN stocks: a single daily file, with `isStock` set. Only TFs that are a whole number of days ≥ 1d stay enabled (TRN-5).
  - Dual symbol VN30F1M: daily file when TF ≥ 1d, 5m year files below that. Crossing the boundary reloads the base and keeps the cursor date.
- **Our source:** DATA.md §1.
- Evidence: TR2921-3071, TR3245-3367, HT (`data/btc-5m-2026.json` first, then 2025…2017), HAR replay-boot.har, ER6, ER7.

### HUB-training-quant-more-4. [TRN-4] Initial cursor, padding bars
- **Fresh load.** The cursor and start cursor go to `floor(0.5 × sourceBars.length)` of the loaded latest year, which is the middle of the year. The account resets: no position, no trades, no pendings, equity = initial, empty equity curve.
- **Padding bars.** These are bars of an FX-session symbol with volume 0 and O=H=L=C. They are skipped by the cursor, by aggregation and by indicators while not in live mode, but they stay in storage so saved indices remain valid.
- Evidence: TR3316-3330, TR529-537, DR `boot-state` (cursor 926127 of 973935 after the full load, i.e. the middle of the 2026 file re-indexed after the older years arrived).

### HUB-training-quant-more-5. [TRN-5] Timeframes, HTF/HTF2, 1m mode, custom timeframes
- **Main TF list:** 1m 3m 5m 15m 30m 1h 4h 6h 12h 1d 3d 1w 1M, in minutes 1,3,5,15,30,60,240,360,720,1440,4320,10080,43200.
- **HTF and HTF2 lists:** Off, 15m … 1M. Both default to **Off**.
- **Availability.** A TF is disabled when the symbol cannot provide it. A TF that is not a multiple of 5 needs the 1m source. If that is missing, the toast reads `1m chưa có cho <SYM>`; a TF with no base data toasts `Symbol này không có dữ liệu nền cho <tf>`.
- **1m mode** (any selected pane needs it):
  - The source becomes 1-minute bars, in a window of `M1_WINDOW_MONTHS = 4` monthly files around the cursor.
  - While playing, the next month is pre-loaded when fewer than `M1_EXTEND_LEAD = 3000` bars remain.
  - Switching keeps the cursor time.
- **Custom TFs** (form `n` + unit m/h/d/w, n 1–999):
  - minutes = n × {1, 60, 1440, 10080};
  - standard values and duplicates are ignored;
  - the label is canonical: weeks if divisible by 10080, else days if divisible by 1440, else hours if divisible by 60, else minutes;
  - they appear in an optgroup "Tuỳ chỉnh", prefixed `HTF ` / `HTF2 ` in the aux selects;
  - deleting one that is in use toasts `Đổi khỏi khung <label> trước khi xoá`;
  - they persist in `replay-custom-tfs-v1`, and also travel inside the autosave and the live account.
- Evidence: TR415-487, TR2961-2995, TR3073-3160, TR4801-4850, DR `tf-options`, `tf-1m` (sourceTf 1, 145 440 bars = 4 months), TV TR-7.

### HUB-training-quant-more-6. [TRN-6] Aggregation and bar-bucket rules
- A higher-TF bar is folded from source bars: open of the first, max of highs, min of lows, close of the last, sum of volumes.
- **Bucket start** for a bar time t (seconds):
  - Weekly-type TF (multiple of 10080 minutes): weeks are anchored to Monday 00:00 UTC. Bucket = floor((t − 345600)/s)·s + 345600, where s = TF in seconds and 345600 = 1970-01-05.
  - Monthly (43200): the first day of t's UTC calendar month.
  - FX/metals/indices with TF ≥ 1h that divides a day: anchored to the **17:00 New York** session open.
    - The open is 21:00 UTC when New York is in daylight time, 22:00 UTC otherwise.
    - DST runs from the second Sunday of March 07:00 UTC to the first Sunday of November 06:00 UTC, evaluated at the session date + 12 h.
    - The daily bucket is the session open itself, since a session can be 23–25 h. Intraday buckets = open + floor((t − open)/s)·s.
  - Everything else, crypto included: floor(t/s)·s, UTC aligned.
- During play the last bucket is updated in place. A new bucket opens a new bar and fires the "new bar" step of every indicator.
- Evidence: TR488-528, TR539-557, TR594-620, TV TR-6a…g.

### HUB-training-quant-more-7. [TRN-7] Windows, zoom and price precision
- **Main pane:** at most `MAIN_HIST_BARS = 5000` main-TF bars before the cursor (source slice = 5000 × mainTf/sourceTf).
- **HTF panes:** at most `HTF_HIST_BARS = 3000`.
- **Visible range:** the last 500 bars, or the sticky saved zoom (≥ 5 bars), with a right padding of 30 bars. The chart option `rightOffset` is 30.
- A new TF clears the sticky zoom. Jump and Random re-enable autoscale on every pane (`resetPriceScales`). The `Y` button does the same.
- **Price precision:**
  - FX-session symbols: 2 decimals for ≥ 1000, 3 for ≥ 50, else 5.
  - Others: 2 for ≥ 1000, 3 for ≥ 1, 5 for ≥ 0.01, else 8.
  - `minMove` = 10^−precision.
- Times are shown in the viewer's local time zone, both on the axis and in the lists.
- Evidence: TR3368-3423, TR568-581, TR688-729, TV TR-8.

## Training — playback

### HUB-training-quant-more-8. [TRN-8] Play / Pause / speed / Step / auto-pause
- **Speeds:** 1× 2× 3× 5× 20× 100× 500×; the default is **20×**.
- **Speed meaning:** source bars per second (5m bars, or 1m bars in 1m mode).
  - One step happens every 1000/speed ms. Several steps run per animation frame to catch up, capped at **50 steps per frame**.
  - Each step does the following, in order:
    1. advance the cursor (skipping padding);
    2. fold the bar into the main, HTF and HTF2 panes and their volume;
    3. update each pane's indicators;
    4. evaluate pending orders;
    5. evaluate the open position;
    6. update the status bar.
  - Reaching the end stops play.
  - An exception inside a step pauses play instead of killing the loop.
- **Labels:** `▶ Play` / `⏸ Pause` (title "Click to play/pause (Space)"). The mobile ▶/⏸ mirrors it.
- **Step:** exactly one source bar per click, or per → key.
- **Auto-pause:** play pauses only when the page becomes hidden, and resumes once on return if it was playing. Window blur and focus are ignored.
- Evidence: TR3424-3500, TR4666-4691, ER3 (`#playPause` click, `#step` click, `#speed` change), DR `play`/`after-play` (100× for about 2.5 s → +250 bars), `after-step` (+1), `ArrowRight` (+1), TV TR-14.

### HUB-training-quant-more-9. [TRN-9] Jump to date, Random, Stop
- **Jump:** a `datetime-local` input, read in the viewer's time zone. It fires on change, or on the `Jump` button.
  - With nothing picked: `Pick a date/time first`.
  - Invalid value: `Invalid time`.
  - Year not available: `No data for <yyyy> (available: <first>–<last>)`.
  - After the end of data: `Out of range (data ends <time>)`.
  - It loads the needed year (or the m1 months) first, then moves the cursor to the first bar at or after the date.
- **Random:**
  - It picks a time uniformly between **10 % and 90 %** of the symbol's full first→last range (the m1 range in 1m mode), loads that year, and seeks.
  - If no range is known, it picks between 15 % and 85 % of the loaded bars.
  - If the load fails: `Random load failed` or `Random failed`.
- **Both Jump and Random** pause play, set the start cursor, clear the position, trades and pendings, reset equity to the initial value, empty the equity curve, rebuild, and reset the price scales.
- **Stop:** pauses, closes any open position at the current close with reason `session-end`, then opens the stats modal (TRN-21).
- Evidence: TR4692-4766, TR5300-5307, ER3, DR `seek-2020` (2020-03-12 10:00 local → bar 1583982000), `random` (cursor time 2025-06-05, inside 10–90 %), TV TR-13.

## Training — orders and positions

### HUB-training-quant-more-10. [TRN-10] Order ticket
- **Order type:** segmented `Market | Limit | Stop`; Market is the default. Limit and Stop show the `Trigger` price field.
- **Size USD:** default 1000.
- **SL and TP:** optional prices.
- **BUY (B), SELL (S), FLAT (F):** BUY places a long, SELL a short, FLAT closes the position at the current close with reason `manual`.
- **Market:** fills now (TRN-11).
- **Limit/Stop:** a trigger price is required, else `enter price for limit|stop`. The order is added to the pending list, and the toast reads `LIMIT LONG @ 63988.48 placed`.
- After placing, the SL, TP and trigger inputs are cleared.
- Evidence: TR4171-4194, TR4970-4975, ER3 (`#buy`, `#sell`, `#flat` click), DR `limit-order`, `stop-order`, `limit-no-price`.

### HUB-training-quant-more-11. [TRN-11] Market fill, fees, slippage, one position, reverse
- **Single position.** Only one position exists at a time. Ordering the same side again toasts `Đã LONG — bấm FLAT (F) để đóng trước` (or `SHORT`). Ordering the opposite side first closes the current position at that price with reason `reverse`.
- **Entry fill** = price × (1 + slip) for a long, × (1 − slip) for a short, where slip = slipBps/10000. The price is the current source bar's close.
- **qty** = sizeUsd / entryFill.
- **Entry fee** = sizeUsd × feePct/100.
- **Initial risk.** If an SL is set at entry, initialRisk = |entryFill − SL| × qty. It is locked: moving the SL later does not change the R denominator.
- **Exit fill** = price × (1 − slip) for a long, × (1 + slip) for a short.
  - gross = ±(exitFill − entry) × qty;
  - exit fee = exitFill × qty × feePct/100;
  - **pnl = gross − entryFee − exitFee** (net);
  - pnlPct = pnl/sizeUsd × 100;
  - R = pnl/initialRisk, or null without an SL.
- After the exit, equity += pnl and a point (exit time, equity) is appended to the equity curve.
- **Markers:** an entry arrow (L green below the bar, S red above) at the main-TF bucket of the entry time. The exit shows a circle labelled `<reason> ±<pnl rounded>`.
- Evidence: TR4196-4242, DR `buy-market`, `buy-again`, `sell-market-manual`, TV TR-1, TR-4.

### HUB-training-quant-more-12. [TRN-12] SL/TP evaluation
- An open position is checked on every new source bar **after** the entry bar. The entry bar itself is never used, since its range includes prices from before the entry.
- Long: low ≤ SL → close at SL (reason `SL`); otherwise high ≥ TP → close at TP (`TP`).
- Short: high ≥ SL → `SL`; otherwise low ≤ TP → `TP`.
- If both levels are inside the same bar, **SL wins**.
- Exits still pass through the exit slippage of TRN-11.
- Because replay steps in 5m (or 1m) bars, an SL hit inside a higher-TF bar is never missed.
- Evidence: TR4244-4257, DR `speed-500-play` (SL at 65193.91 → exit 65180.87, pnl −111.92), TV TR-1, TR-12.

### HUB-training-quant-more-13. [TRN-13] Pending limit/stop orders
- **Order record:** `{id: Date.now()+random, side, type, price, sl, tp, sizeUsd}`.
- **Triggers:**
  - limit long when low ≤ price;
  - limit short when high ≥ price;
  - stop long when high ≥ price;
  - stop short when low ≤ price.
- A triggered order opens a position at its **order price**, through the same entry slippage and fee rules. It is removed from the list, and the list re-renders.
- **List:** `PENDING ORDERS (n)`, rows `LIMIT L @63988.48 $2000  SL x / TP y  ✕`. ✕ cancels the order.
- **Chart lines:** pending lines are faint and sparse-dotted. They can be dragged. Dragging a pending line across the current price switches it between limit and stop.
- Evidence: TR4259-4278, TR4438-4458, TR2264-2318, TR2473-2590, DR `limit-order`, `stop-order`, `cancel-pending`, TV TR-11.

### HUB-training-quant-more-14. [TRN-14] Risk-% auto sizing
- **Chips:** 0.3, 0.5, 0.7, 1, 2, 3 (%). Clicking the active chip again returns to manual size.
- **Base:** two-way pill `Vốn gốc` (initial equity) / `Vốn hiện tại` (current equity, the default).
- **Formula.** With a chip active and an SL entered:
  - riskAmt = base × pct/100;
  - entry = current close (Market) or the trigger price;
  - size = riskAmt × entry / |entry − SL|, rounded and written into Size USD.
  - Writing it programmatically does not count as a manual edit.
- **Info line:** `Risk $100.00 · KL $10,000 · 0.1519 đv @ 65852.43`, where the unit count is shown with 4 significant digits. Without an SL: `Risk $100.00 · đặt SL để auto khối lượng`.
- The size is recomputed whenever the SL, TP or trigger changes, and on every status update, because the market entry moves with the bar.
- Typing into Size USD by hand turns auto mode off.
- **Persistence:** `replay-costs` = `{feePct, slipBps, riskPct, riskBase}`.
- Evidence: TR4363-4426, ER3 (`#riskChips button` click, `#riskBase button` click, `#sizeUsd` input), DR `risk-chips`, `risk-1pct`, TV TR-2.

### HUB-training-quant-more-15. [TRN-15] Order preview
- When the entry is known and size > 0, a preview line is shown. It is gross of fees.
- `Lỗ ≈ −$<|entry−SL|·qty>` in red when an SL is set.
- `Lời ≈ +$<|TP−entry|·qty>` in green when a TP is set.
- `R:R 1:<profit/loss, 2 decimals>` when both are set. Here qty = size/entry.
- Evidence: TR4389-4403, DR `tp-preview` ("Lỗ ≈ −$100.00 / Lời ≈ +$200.00 / R:R 1:2.00"), TV TR-3.

### HUB-training-quant-more-16. [TRN-16] Position box and status bar
- **Header status:**
  - flat: `No position`;
  - open: `LONG 0.1518 @ 65865.60 | uPnL -$2.00`.
- **Equity readout** = equity + uPnL, where uPnL = ±(close − entry) × qty.
- **Position box:**
  - Flat: "Flat — right-click / long-press chart để đặt limit/stop · B/S (hoặc thanh dưới) để market".
  - Open: the side and qty (4 decimals), `Entry $x`, `uPnL`, then `SL $x ✕` or `+ Add SL` (a prompt asks for the price, prefilled with the close), and the same for TP. ✕ clears the level.
  - The box is rebuilt only when its structure changes. Every tick updates the numbers only.
- Evidence: TR4304-4362, DR `posInfo`.

### HUB-training-quant-more-17. [TRN-17] Chart context menu (right-click or long-press, main and HTF panes)
- **Flat, no pending:**
  - `BUY <LIMIT|STOP> @ $<price>` and `SELL <STOP|LIMIT> @ $<price>`, then `Cancel`.
  - A click **below** the current price gives buy = limit and sell = stop. A click above gives buy = stop and sell = limit.
  - An invalid size toasts `Size invalid`.
- **Flat with pendings:** first a muted header for the pending nearest the clicked price, `↳ LIMIT L @$x (nearest of n)`. Then `Set|Move SL → $p`, `Set|Move TP → $p`, `Clear SL`, `Clear TP` (when set), `Cancel order`, a separator, then the BUY/SELL rows. Toasts: `SL cleared`, `TP cleared`, `Order cancelled`.
- **With a position:** `Set|Move SL → $p`, `Set|Move TP → $p`, `Clear SL`, `Clear TP`, `Cancel`.
- Prices in the menu use 2 decimals.
- Evidence: TR2591-2778, ER3 (`#chart` contextmenu and touchstart listeners), DR `ctx-menu-flat`, TV TR-10.

### HUB-training-quant-more-18. [TRN-18] SL/TP lines and dragging
- The position's SL and TP are drawn as price lines. The cursor changes on hover near a line.
- Dragging a line (mouse or touch) moves the level and updates the status, the preview and the autosave.
- The pending lines of TRN-13 behave the same way.
- Evidence: TR2226-2363, TR2473-2590.

### HUB-training-quant-more-19. [TRN-19] Fees and slippage inputs
- **Defaults:** `Fee % per side` 0.04, a taker fee per side. `Slippage bps` 2, i.e. 0.02 % adverse on market fills.
- A new value is accepted only when it is a number ≥ 0, and it is saved to `replay-costs` on change.
- The note says costs also apply to SL/TP exits.
- Evidence: TR4752-4766, ER3 (`#feePct`, `#slipBps` change), DR `fees` (`{"feePct":0.05,"slipBps":3}`).

### HUB-training-quant-more-20. [TRN-20] Closed trades list
- Heading `CLOSED TRADES (n)`. Rows run newest first, showing at most 50.
- Row format: `<SYM> <L|S> <entry 0dp>→<exit 0dp> (<reason>)`, a second line `đóng <local time>`, and the pnl on the right.
- Rows are tinted win when pnl ≥ 0, loss otherwise.
- Evidence: TR4428-4436, DR `trades-list`.

## Training — results, sessions, persistence

### HUB-training-quant-more-21. [TRN-21] Stats modal (Stop)
- With no trades: `No trades in this session.`
- **Cards, in order:** Total P&L · Final Equity · Trades · Win Rate (1 dp %) · Profit Factor (2 dp or ∞) · Avg Win · Avg Loss · Expectancy · Max Drawdown · Sharpe (approx) · Total Fees · Avg Hold · Avg Hold (Win) · Avg Hold (Loss).
- **Card colours:** positive or negative by sign. The win rate is positive at ≥ 50 %, PF at ≥ 1, Sharpe at ≥ 1.
- **Charts:**
  - Equity line: x = trade index, padded with whitespace to at least 20 points.
  - Drawdown area.
  - P&L histogram: 20 equal bins from min to max. Bin colour is green if the bin centre is ≥ 0, else red. Labels are `$x`, 0 dp at |v| ≥ 100, else 1 dp. It needs **≥ 3 trades**, otherwise `Need ≥3 trades for distribution (have n)`.
  - R-multiple histogram: 20 bins over [min(−3, minR), max(3, maxR)]. It needs ≥ 3 trades with an SL, otherwise "Set SL khi mở lệnh để có R-multiple / R = P&L ÷ rủi ro ban đầu (|entry−SL|·qty)".
- **Trades table:** `# · SYM · SIDE · entry time · entry · exit · reason · qty · fees · pnl · pnl %`.
- **Close** hides the modal.
- Evidence: TR5352-5470, ER3 (`#stop` click), DR `stop-stats`, shots/replay-stats.png.

### HUB-training-quant-more-22. [TRN-22] Stats formulas
- wins = trades with pnl > 0. losses = trades with pnl ≤ 0, so zero counts as a loss.
- winRate = wins/n.
- PF = Σwin / |Σloss|. If there are no losses: ∞ when Σwin > 0, else 0.
- avgWin = Σwin/#wins. avgLoss = −|Σloss|/#losses.
- **expectancy** = winRate·avgWin + (1 − winRate)·avgLoss.
- **Equity path:** start from the initial equity, add each trade's pnl, and track the running peak. maxDD = max(peak − equity) in **dollars**.
- **Sharpe (approx)** = mean/sd × √252, over per-trade returns pnl/initialEquity, where sd is the **population** sd (÷n). It is 0 when sd = 0.
- totalFees = Σfees.
- Average holds = mean of (exit − entry) seconds, overall, for wins and for losses.
- Duration format: `<d>d <h>h`, `<h>h <m>m`, `<m>m` or `<s>s`.
- Evidence: TR5314-5350, TR4289-4298, DR `stop-stats` + driver-replay-session.json (4 trades → −$6.29, 25.0 %, PF 0.60, avg win $9.50, avg loss −$5.26, expectancy −$1.57, max DD −$15.79, Sharpe −3.59, fees −$6.40, holds 30m), TV TR-5, TR-9.

### HUB-training-quant-more-23. [TRN-23] Saved sessions (IndexedDB)
- **Storage:** database `replay-trainer` v1, store `sessions`, keyPath `id`.
- **`Save current`** writes `{id:"sess-<ms>", symbol, cursor, startCursor, closedTrades, equity, equityCurve, activeIndicators, htfIndicators, htf2Indicators, mainTf, htfTf, htf2Tf, customTfs, zoom, htfZoom, htf2Zoom, htfRowH, trades:<count>, pnl:<Σpnl>, createdAt}`, then toasts `Session saved`.
- **List:** the 15 newest, rows `<SYM> <n> trades <pnl>` with a local date-time underneath, plus `↺` (restore) and `✕` (delete).
- Restore re-applies the TFs, indicators, cursor (by time), trades and equity.
- Sessions exist in Replay only. Demo Live saves itself continuously (TRN-32).
- Evidence: TR622-633, TR4460-4476, TR4582-4656, ER3 (`#saveSess` click), DR `save-session`, `idb`.

### HUB-training-quant-more-24. [TRN-24] Autosave and resume
- **Key:** `replay-autosave` = `{symbol, cursor, startCursor, startCursorTime, cursorTime, closedTrades, equity, equityCurve, activeIndicators, htfIndicators, htf2Indicators, mainTf, htfTf, htf2Tf, customTfs, savedAt, zoom, htfZoom, htf2Zoom, htfRowH}`.
- **When it is written:**
  - debounced **1200 ms** after any status update;
  - immediately when the page is hidden, and on pagehide;
  - never while in Demo Live.
- **Restore** works **by time** (`cursorTime`), not by raw index, because the background year load shifts indices.
- **Boot order:**
  1. Load the bars with no indicators and HTF off.
  2. Restore the session, unless a different `?sym=` deep link or a Demo Live resume takes precedence.
  3. Default indicators on a fresh start: EMA 50 and EMA 200.
- Inside the hub, the same blob is mirrored to the parent along with the live account, drawings (< 25 000 chars) and visual prefs (TRN-35). BackComTrader is same-origin, so localStorage alone is enough.
- Evidence: TR4484-4580, TR5470-5575, DR `ls-keys`, `final-autosave-shape`.

## Training — chart features

### HUB-training-quant-more-25. [TRN-25] Indicators: 39 types, three independent lists
- **Types and their default params**, in input order. The params field accepts comma-separated numbers.

  | Type | Defaults |
  |---|---|
  | EMA, SMA, WMA, VWMA, HMA, CCI, Williams %R, MFI, ROC, Momentum, ADX/DMI, Aroon, TRIX, CMF, Hist Volatility, Vortex, Elder Ray, Donchian | period 20 |
  | ATR | 14 |
  | Bollinger | 20, 2 |
  | RSI | 14, 9, 45 (period, EMA of RSI, WMA of RSI) |
  | MACD | 12, 26, 9 |
  | Stochastic | 14, 3, 3 |
  | Supertrend | 10, 3 |
  | Ichimoku | 9, 26, 52 |
  | Parabolic SAR | 0.02, 0.2 |
  | Keltner | 20, 10, 2 |
  | Awesome | 5, 34 |
  | TSI | 25, 13 |
  | Ultimate | 7, 14, 28 |
  | Envelope | 20, 2.5 |
  | Chandelier | 22, 3 |
  | Linear Regression | 100, 2 |
  | Volume Profile | 24 rows (add `session` for per-session profiles) |
  | VWAP | no parameters; resets per session |
  | OBV, A/D, Alligator, Pivot Points | no parameters |

- **Lists.** The main pane, the HTF pane and the HTF2 pane each have their own list and their own parameters. The HTF list hint reads "Áp lên pane HTF. Bật HTF ở thanh trên để xem."
- **Colours:** palette `#ffa726 #42a5f5 #ab47bc #ffeb3b #26c6da #ef5350 #66bb6a #ff7043`, assigned in rotation.
- **Rows** have ⚙ (settings modal: inputs, colour, width, opacity, zones) and ✕.
- **RSI:**
  - Wilder smoothing: average gain and loss are seeded over the first `period` changes, then avg = (avg·(p−1) + x)/p.
  - RSI = 100 − 100/(1 + avgGain/avgLoss), with avgLoss floored at 1e-10.
  - Zones at 70/50/30 with fills; the fill opacity is 22 % for the outer zones and 0.32× that for the middle band.
- **Divergence** (RSI, MACD, Stochastic; add `div`, `divr` regular or `divh` hidden):
  - Confirmed pivots use a symmetric lookback of 5 bars (`divLook`).
  - Consecutive pivot pairs at most 60 bars apart are compared.
  - Higher price high with a lower oscillator high = regular bear. Lower price high with a higher oscillator high = hidden bear. The mirror cases give bull.
  - Drawing: solid 2 px lines for regular, dashed 4/3 at 1 px for hidden. Markers read `Bull` / `Bear` / `H.Bull` / `H.Bear`.
- **Our code:** BackComTrader reuses its own chart indicator library.
- Evidence: TR1-403, TR1156-1186, TR1303-1373, TR1374-1980, DR `ind-types`, `ind-hints`, `ind-add-rsi`, `htf-ind-add`, ER3 (`#indAdd`, `#htfIndAdd` click).

### HUB-training-quant-more-26. [TRN-26] Custom / Pine indicators in Training
- A `Chỉ báo custom / Pine` button sits in each list and opens the shared code-indicator editor (chart AUTH-66…89).
- **Limits:** at most **8 code layers per pane**, a run timeout of **8 s**, a first-load timeout of **25 s**.
- The code runs in a worker. It is re-run only when the fingerprint (symbol, TF, cursor time, bar count, first/last bar OHLCV) changes.
- Runtime objects are never stored in sessions. Only `{code, params.inputs}` is saved.
- Evidence: TCI1-30, src/replay_custom-compat.js, DR `custom-ind-entry` (button `.tci-open`).

### HUB-training-quant-more-27. [TRN-27] HTF panes, layouts and resizing
- **HTF and HTF2:** extra panes, each with its own TF, synced crosshair, indicators and volume. Both are off by default.
- **Layouts** (select `▤ 2 dòng | ▥ 2 cột | ▥ 3 cột` = `stacked | cols | cols3`):
  - `stacked`: the HTF row sits under the main chart, with a draggable 6 px resizer whose height is persisted.
  - `cols`: the main chart and the HTF column sit side by side, with a column resizer. Its fraction is persisted in `replay-col-frac`, or in `replay-three-col-frac` for cols3.
  - **Column clamp:**
    - avail = app width − 320 − 6;
    - min main = min(200, avail/2), or avail/3 in 3-column mode;
    - min aux = min(200, ×2 in 3-column mode, avail − min main).
  - `cols3`: if HTF is off it turns on at 1h (or 1d), and HTF2 at 4h (or 1w), then everything rebuilds.
- **Phone:** column layouts are forced to `stacked`. The phone HTF layout is `2 cột | 3 hàng` (`replay-mobile-htf-layout-v1`), with heights in `replay-mobile-htf-split-height-v1` / `-rows-height-v1`.
- The layout is saved in `replay-layout` and re-applied on resize.
- Evidence: TR2139-2220, TR2779-2920, ER3 (`#htfSel`, `#layoutSel` change), DR `htf-60`, `htf2-240`, `layouts`, screens.md §1–2.

### HUB-training-quant-more-28. [TRN-28] Bar style
- Options: `candles | heikin | line | bars`, labelled 🕯️ Nến, 📊 Heikin, 📈 Line, ▏ Bars. Saved in `replay-barstyle`.
- **Heikin-Ashi:**
  - close = (O+H+L+C)/4;
  - open = (previous HA open + previous HA close)/2, with the first bar using (O+C)/2;
  - high = max(H, HA open, HA close);
  - low = min(L, HA open, HA close).
- Non-candle styles are drawn as an overlay series that mirrors the candle data.
- Evidence: TR735-797, ER3 (`#barStyleSel` change), DR `barstyles`.

### HUB-training-quant-more-29. [TRN-29] Session lines (Á / Âu / Mỹ)
- The `Phiên` toggle is saved in `replay-sessionlines` (`'1'`/`'0'`).
- **Opens:**
  - Asia at 00:00 UTC, labelled "Á";
  - London at 07:00 UTC in British summer time (last Sunday of March 01:00 UTC → last Sunday of October), else 08:00, labelled "Âu";
  - New York at 12:00 UTC in US daylight time, else 13:00, labelled "Mỹ".
- **Drawing:** dashed 3/3 vertical lines, with a 9 px label at the top. They are snapped to the first real bar at or after the open (within 1 day).
- Lines are drawn only when the visible span is **≤ 45 days**, and they are recomputed when the visible range changes.
- Evidence: TR798-870, ER3 (`#sessionLinesBtn` click), DR `session-lines`.

### HUB-training-quant-more-30. [TRN-30] Chart settings modal
- It opens from the gear on pointerup (a single tap on mobile). Tabs: `Theme | Nến & Màu | Scale & Grid | Khác`.
- **Theme presets:**

  | Preset | Theme | Background | Up / down |
  |---|---|---|---|
  | — Custom — | keep | keep | keep |
  | Theo hub (tự động) | follow hub | follow hub | follow hub |
  | Dark · Xanh/Đỏ | dark | #0e1116 | #26a69a / #ef4444 |
  | Dark · Mono | dark | #0e1116 | #d1d4dc / #787b86 |
  | Light · Xanh/Đỏ | light | #fff | #089981 / #f23645 |
  | Light · Mono | light | #fff | #6b7280 / #1f2937 |

  BackComTrader uses its own presets.
- **Derived colours:**
  - When the background changes, any colour field the user has not touched is re-derived from the background luminance. Luma = 0.299R + 0.587G + 0.114B (on 0–255, divided by 255). Above 0.55 counts as light: text/grid/border = dark-on-light set. Otherwise the light-on-dark set is used.
  - The border, wick and volume colours follow the up/down colours unless the user overrode them.
  - Editing a border colour turns border visibility on.
  - Choosing a preset clears border visibility and the derived overrides.
- **Options:**
  - price scale: Normal / Logarithmic / Percentage / Indexed to 100;
  - crosshair: Normal (free) / Magnet (close) / Magnet OHLC;
  - checkboxes: vertical grid, horizontal grid, volume bars, last price line (all default on; only "off" is stored); border visibility (default off); session lines.
- **Buttons:** `Reset view` (autoscale every pane), `Cancel`, `Apply`.
- **Persistence:** `replay-chart-prefs`, which stores only the fields that differ from the defaults.
- Evidence: TR924-1015, TR5005-5140, ER3 (`#chartSettingsBtn` mousedown/pointerup/click), DR `settings`, `settings-theme-opts`, shots/replay-settings.png.

### HUB-training-quant-more-31. [TRN-31] Drawing tools and favourites
- The same drawing engine and rail as the chart: 40+ tools, favourites bar, fixed-range Volume Profile, magnet, hide/clear.
- Drawings are anchored in time and keyed **per symbol**. They are stored in `replay_draws` and survive TF changes.
- Fixed-range VP drawings are also per symbol, with an edit modal: rows, width, opacity, up/down colours, delete.
- **Our code:** reuse BackComTrader's `chart-drawings.js`.
- Evidence: TR1016-1050, TR2003-2138, src/replay_drawing-tools.js, controls-replay.json (draw tools list).

## Training — Demo Live, mobile, keys, embedding

### HUB-training-quant-more-32. [TRN-32] Demo Live
- **Toggle:** `📡 Demo Live` ⇄ `⏹ Thoát Demo`. In live mode:
  - the header badge reads `LIVE <coin> $<price>`;
  - `↺ Reset tài khoản demo` appears, with the confirm "Reset tài khoản demo về $10,000?\nToàn bộ lịch sử trade sẽ bị xoá.";
  - the symbol list shrinks to the live-capable symbols;
  - replay-only controls do nothing (Play, Step, speed, Jump, Random, saved sessions).
- **Live-capable symbols:**
  - Crypto: btc, eth, sol, bnb, xrp, doge, via the Hyperliquid main dex.
  - FX majors and crosses, XAU, silver, oil, brent, natgas, copper, SPX500, NAS100, Dow, DAX, FTSE, Nikkei, ASX, via an OANDA feed.
  - Any other symbol toasts `Demo Live chưa hỗ trợ symbol này.`
- **Entering:**
  - The TF comes from the saved live account, or defaults to **5m with HTF off**.
  - The seed is **1500 base bars** (5m, or 1m when a pane needs it), extended so that the oldest open position or pending order is covered, capped at **5000**.
  - Older history pages in as you scroll.
  - Toast: `📡 Live <coin> — paper trade giá thật. Balance $<eq> · <n> lệnh đã đóng`. For a non-24/7 symbol whose last bar is older than **900 s**, it reads `📡 <coin> đang NGOÀI GIỜ — giá tạm đứng, tự chạy khi mở cửa. …` instead.
- **Execution:** the same fill, SL/TP and pending engine as Replay (TRN-11…13). It runs on each forming-candle update; the last bucket is re-folded from its 5m constituents, so volume is never double counted.
- **Countdown badge:** time left to the main-TF candle close, formatted `0:ss`, `m:ss`, `h m` or `d h`. It sits at the last close's y + 18 px and is green or red by candle direction. It fades to 0.15 when the crosshair is within 24 px, and updates every 1 s.
- **Gap on re-entry.** If a position was open while the page was closed:
  - Daily candles are scanned from entry to the seed window, and the first day touching SL or TP closes the position at that level.
  - If one day touched both, that day's 5m candles decide. If they cannot, SL is assumed, as the cautious choice.
  - The rest is then backfilled at 5m.
- **Feed watchdog:**
  - No tick for **45 s** → stale.
  - It checks every **5 s**.
  - Fallback is a REST poll every **10 s**.
  - Reconnect backoff = min(30 s, 2 s × 2^(n−1)).
  - If the relay is unhealthy, it falls back to the provider's own socket.
- **Account** in `replay-live-account-v1`:
  - `{equity, customTfs, customIndicators, closedTrades, equityCurve}`, with equity and history **shared across coins**;
  - per-coin `positions{coin}`, `pendings{coin}`, `lastTicks{coin}`;
  - `liveActive, lastSym, mainTf, htfTf, htf2Tf, viewPrefs, savedAt`.
  - It is written read-modify-write on every close, pending change and status update.
  - On reload while `liveActive`, Demo Live resumes automatically, unless a different `?sym=` is given.
- Evidence: TR3502-4163, ER3 (`#liveToggle` click), DR `live-enter` (`LIVE BTC $59,770.5`, src hl, base 5m, countdown `2:06`, 23 symbols, Reset visible), `live-acct`, `live-exit`, HAR replay.har (`POST api.hyperliquid.xyz/info` ×2), TV TR-9.

### HUB-training-quant-more-33. [TRN-33] Phone layout and quick bar
- At ≤ 768 px:
  - the header wraps into three lines;
  - the sidebar becomes a right drawer (88vw, max 360 px) behind a backdrop, opened with `Trade`;
  - a fixed 92 px bottom bar is added.
- **Bottom bar:**
  - `KL $` with `−` / `+`. The step is the input's step, 100. Holding repeats after 400 ms, then every 90 ms.
  - Chips `500 / 1k / 5k`. The chip matching the current size is highlighted.
  - The bar's size input and the sidebar's Size USD mirror each other both ways.
  - `BUY` / `SELL` are **market only**, whatever order type is selected. Limit and stop go through a long-press on the chart.
  - `FLAT`, `▶/⏸`, `⏭`.
- The bottom bar sits above the drawer and backdrop, so Pause always works.
- Evidence: TR5256-5300, ER3 (`#sidebarToggle`, `#mBuy` click, `#mSizePlus` pointerdown/up/leave/cancel), replay CSS `@media (max-width:768px)`, screens.md §2.

### HUB-training-quant-more-34. [TRN-34] Keyboard shortcuts
- `B` buy, `S` sell, `F` flat (manual, at the close), `Space` play/pause (default prevented), `→` step.
- Keys are ignored while focus is in an INPUT. `Esc` disarms the VP tool or closes its editor.
- Evidence: TR5241-5249, TR2129, DR `ArrowRight`, `sell-market-manual` (F).

### HUB-training-quant-more-35. [TRN-35] Hub embedding — session relay (reference-only, BackComTrader is same-origin)
- Inside the hub, the frame URL carries `hubstate=2`. On boot the child asks the parent for the last session (`tt-replay-state-request-v2`, 8 s timeout).
  - The message `Đang khôi phục phiên Training…` shows meanwhile.
  - On failure it shows the error and never relays defaults over the stored session.
- Every autosave is mirrored up as `{__ttNav, tabKey:"replay", sym, rs}`, with the live account, the drawings (< 25 000 chars) and the 7 visual-pref keys attached.
- Share and history URLs carry only `?sym`.
- On a phone the hub opens Training as a tab. A desktop top-level visit redirects to `app.turtletrading.vn/?go=replay&u=…`.
- **Our page:** same-origin, so none of this relay is needed.
- Evidence: TR4484-4580, TR5470-5500, src/replay_inline_2.js, AUTH-43.

### HUB-training-quant-more-36. [TRN-36] Help modal
- The `?` button opens a centred help card. A click on the backdrop or `✕` closes it.
- Sections:
  - purpose and the two modes;
  - Demo Live;
  - replay controls (Play/Space, Step/→, speeds, Random, Jump in local time, Stop);
  - orders (types, `qty = USD / giá`, SL/TP, B/S/F, right-click rules, dragging, phone bar);
  - indicators and HTF;
  - saving sessions;
  - Stop statistics;
  - notes: paper only; Replay covers 21 symbols, 5 minutes → 1 month, data 2016 → now, updated weekly; Demo Live covers crypto 24/7 plus gold/oil/index/FX in market hours; the SL/TP rule; the 5m tick.
- BackComTrader writes its own copy.
- Evidence: TR5285-5288, src/replay_dom.html (helpModal), ER3 (`#helpBtn` click), DR `help`.

### HUB-training-quant-more-37. [TRN-37] Toasts and loading states
- Toast: bottom-centre, replaced by the next one, hidden after **1800 ms**.
- The loading text is centred in the chart. Load errors are toasted, never thrown.
- Evidence: TR4658-4664, TR2954-2960.

### HUB-training-quant-more-38. [TRN-38] Training persistence keys (complete list)
- localStorage:

  | Key | Value |
  |---|---|
  | `replay-autosave` | TRN-24 |
  | `replay-live-account-v1` | TRN-32 |
  | `replay-costs` | `{feePct, slipBps, riskPct, riskBase}` |
  | `replay-custom-tfs-v1` | `[{minutes,label}]` |
  | `replay-layout` | `stacked`, `cols` or `cols3` |
  | `replay-col-frac` | 4-dp fraction |
  | `replay-three-col-frac` | 4-dp fraction |
  | `replay-mobile-htf-layout-v1` | `split` or `rows` |
  | `replay-mobile-htf-split-height-v1` | px |
  | `replay-mobile-htf-rows-height-v1` | px |
  | `replay-barstyle` | bar style |
  | `replay-sessionlines` | `1` or `0` |
  | `replay-chart-prefs` | changed fields only |
  | `replay_draws` | drawings |
  | drawing favourites | favourites store |

- IndexedDB `replay-trainer/sessions`.
- sessionStorage `tt_sid` holds analytics state; do not replicate it.
- No cookies. No account.
- Evidence: ER2 (storage keys), DR `ls-keys`, `final-ls`, TR415, TR924, TR2794, TR2869-2870, TR3558.

## Quant — backtester

### HUB-training-quant-more-39. [QNT-1] Toolbar fields and defaults
- `Symbol`: a searchable picker, default `BTC · 2017-26`.
- `Order flow`: default `Không dùng footprint`.
- `TF`: one of 5m 15m 30m 1h 2h 4h 6h 8h 12h 1d 1w 1M; default **1h**.
- `From` 2024-01-01 / `To` 2024-12-31.
- `⇥ Latest` sets To to the last bar; the status reads `To = <date> (last bar)`.
- `Range…` = YTD / 1 year / 2 years / 3 years / 5 years / Max. These are relative to To; Max = the symbol's first year.
- `Initial $`: 10000, step 1000.
- `Slip(%)`: 0.05, step 0.01.
- `Fee(%)`: 0.02, step 0.005.
- `Swap/Funding`: `Lịch sử (nếu có) | Mức cố định | Không swap/funding`.
- `Funding(%/8h)`: 0.01, step 0.001. It is disabled unless the mode is the flat rate.
- `0,01% / vòng`: a preset that sets fee 0.005, slip 0, funding 0, mode none.
- `Risk(%)`: 1, step 0.1.
- The cost settings are saved in `quant:execution-costs` = `{fundingMode, fee, slippage, funding}`.
- Evidence: src/quant_dom.html, EQ2, EQ3 (`#preset-latest` click; `#preset-range`, `#funding-mode`, `#slippage`, `#fee`, `#funding` change; `#cost-roundtrip-preset` click), DQ `preset-latest`, `preset-range`, `roundtrip-preset`, `funding-modes`, `restore-costs`, TV Q-11, Q-12.

### HUB-training-quant-more-40. [QNT-2] Symbol universe and timeframe constants
- **Symbol sources:**
  - the same manifest as Training: crypto 6, FX 35, commodities and indices 11, VN30F1M, about 120 VN stocks. Labels show `<SYM> · <firstYY>-<lastYY>`;
  - external prefixes: `bn:<X>` (Binance spot `XUSDT`, listed as "── Binance (live) ──"), `hl:<X>`, `fx:<PAIR>`, `us:<TICKER>`.
- **barsPerYear** by TF:

  | TF | barsPerYear |
  |---|---|
  | 5m | 365·24·12 = 105 120 |
  | 15m | 35 040 |
  | 30m | 17 520 |
  | 1h | 8 760 |
  | 2h | 4 380 |
  | 4h | 2 190 |
  | 6h | 1 460 |
  | 8h | 1 095 |
  | 12h | 730 |
  | 1d | 365 |
  | 1w | 52 |
  | 1M | 12 |

- Bucketing is `fixed` (floor), `week` or `month`.
- Evidence: QA1418-1429, QA1480-1510, DQ `options`, TV Q-9.

### HUB-training-quant-more-41. [QNT-3] Data fetch for a run
- **Stored symbols:** every 5m year file between From and To is fetched (QA1702), then aggregated client-side to the TF.
  - The finer **base bars** are kept for sub-bar SL/TP resolution (QNT-7).
  - VN stocks use the daily file, or the 1h file for intraday TFs.
  - VN30F1M uses the daily file for TFs ≥ 1d.
- **External symbols:** the fetch interval is mapped from the TF:
  - 1d for TFs ≥ 1d;
  - 4h for 4h–12h;
  - 1h for 1–3h;
  - 15m for 15m–30m;
  - 5m for 5m;
  - else 1m.
  - Then the bars are aggregated.
  - `bn:` → Binance klines, limit 1000.
  - `hl:` → Hyperliquid candleSnapshot, 5000 bars back from now.
  - `us:` → daily only; for any other TF: "<X> (US) chỉ có daily data — đổi TF sang 1d / 1w / 1M."
- **Funding:** in mode "Lịch sử", BTC/ETH/SOL load a real settlement series. A missing series fails loudly, and other symbols fall back to the flat rate.
- **Order flow:** the selector loads footprint datasets for strategies that call `ctx.footprint()`.
- An empty range shows `Không có bars trong range đã chọn — check date pickers.`
- **Our sources:** DATA.md §2.
- Evidence: QA1480-1560, QA1630-1720, QA1795-1835, HAR quant-boot.har (all 2017-2026 BTC years, `manifest.json?_=<ts>`), EQ6, EQ7.

### HUB-training-quant-more-42. [QNT-4] Strategy editor and strategy store
- **Editor:** a code editor (Monaco in the reference) with JS highlighting. The splitter width is saved in `replay-code:editor-width`.
- **`Strategy` select:**
  - `📝 (current draft)`, saved in `replay-code:strategy`;
  - 16 built-in templates, each as a normal and a `(Fast)` vectorised variant: SMA Crossover, RSI Mean Reversion, MACD Trend, Donchian Breakout, BB Mean Reversion, Supertrend Follow, ATR Channel, Chandelier Exit, VWAP Reclaim, Triple Confluence;
  - saved strategies.
- **Icon buttons:** save, save as, versions (Strategy Versions modal, plus a Diff side-by-side view), delete, reload template, undo, redo.
- `Format`.
- `Compile`: runs a precheck. On error it shows `❌ Compile FAIL (line n): <msg>` and jumps to the line.
- `Import .js`: opens a file chooser; the import is staged as `quant:pending-import`.
- **Stores:**
  - `replay-code:strats` = `{name: code | {current, versions:[{ts, code}]}}`;
  - `replay-code:last-named-slot`;
  - `quant:local-only-strategies` = `{names[], localOnlyDraft}`, i.e. private strategies that are never mirrored.
- The templates' text is the reference's. BackComTrader writes its own templates.
- Evidence: QA266, QA827-900, QA11840-11905, src/quant_dom.html, EQ3 (`#strat-sel` change; `#save-strat-btn`, `#save-as-btn`, `#versions-btn`, `#del-strat-btn`, `#compile-btn`, `#format-btn`, `#import-strategy-btn` click), DQ `strat-templates`, `compile`, `import-btn` (file chooser).

### HUB-training-quant-more-43. [QNT-5] Strategy contract and ctx API
- **Contract:** `onInit(ctx)` declares params and indicators. `onBar(bar, ctx)` runs per bar. A Fast strategy provides `evaluateBatch` (vectorised) instead.
- **Parameters:** `ctx.params.*` defaults appear in the params table (`fast default 10`). The Params panel rewrites the literal in the source.
- **API groups:**

  | Group | Members |
  |---|---|
  | Orders | `buy_market, sell_market, buy_limit, sell_limit, buy_stop, sell_stop, close_all, close_partial, cancel_all, set_sl, set_tp, set_triple_barrier` |
  | Sizing | `risk_size(sl_price, risk_pct, entry), size_fixed_pct, size_kelly, size_vol_target, size_confidence` |
  | State | `position(), equity(), bar_idx(), n_bars(), hour(), day_of_week()` |
  | Data | `value(name), array, array_for, htf, htf_array, ltf, footprint, footprint_meta, funding, funding_apr, funding_z` |
  | Regime | `regime(), regime_hmm(), regime_proba(), pause_below_sharpe(), is_paused()` |
  | Debug and plots | `log, assert, break, watch, plot, plot_break, fill_band, color, declare` |
  | ta | `sma ema wma rma dema tema hma kama alma lsma vwma vwap rsi stoch stoch_rsi macd atr tr adx aroon cci mfi obv ad_line cmf roc tsi uo ao williams_r bbands keltner donchian supertrend psar ichimoku linreg stdev highest lowest pivot_high pivot_low zigzag heikin_ashi bos fvg order_block liquidity_sweep doji hammer engulfing cusum ffd` |

- The Docs page "📚 Quant Backtester — API Reference" documents it. BackComTrader writes its own docs.
- Evidence: src/quant_ctx-api-docs.js, src/quant_stdlib.js, src/quant_indicators.js, DQ2 `docs`.

### HUB-training-quant-more-44. [QNT-6] Run lifecycle and status
- `▶ Run` becomes a red `⏹ Stop` while busy. The status lines, in order:
  - `Đã tải <n> bars <tf>. Đang chạy strategy...`;
  - with funding: `… + funding thật (<k> settlements)`;
  - when finished: `Xong trong <s>s (path slow|fast). <n> lệnh.`
- The run is fully client-side. The strip reads "Chạy 100% trong trình duyệt — code không rời máy bạn".
- Finishing auto-saves a History entry (`auto: HH:MM:SS d/M/yyyy`; QNT-18) and opens Session Stats (QNT-11).
- A second Run while busy is refused (state.busy).
- Evidence: QA1880-1990, EQ3 (`#run-btn` click), DQ `run` ("Xong trong 0.2s (path slow). 490 lệnh."), `history-after-run`.

### HUB-training-quant-more-45. [QNT-7] Engine fill model (differs from Training)
- **Per-bar order of operations:**
  1. funding;
  2. pending orders;
  3. SL/TP;
  4. scheduled closes;
  5. MAE/MFE update;
  6. strategy `onBar`;
  7. queued market orders;
  8. equity mark (cash + open PnL at the close).
- **Market orders** are queued and fill at the **next bar's open** ± slippage. When the opposite side is held, it closes first with reason `flip`.
- **Limit orders** fill when touched, at **min(open, limit)** for a buy or max(open, limit) for a sell, with **no slippage**. They expire after `pendingTTL = 5` bars.
- **Stop orders** fill at max(open, stop) for a buy or min(open, stop) for a sell, **plus** slippage.
- When one order fills, opposite-side pendings are dropped.
- **SL gap:** if the bar opens beyond the SL, the exit is at that open with adverse slip, reason `sl_gap`.
- **SL and TP in the same bar:**
  1. First the finer base bars are walked to see which level was hit first.
  2. If that is still ambiguous, `fillModel` decides: `open-distance` (the default; the level closer to the open wins, ties go to SL), `pessimistic` (SL) or `optimistic` (TP).
  3. Such bars are counted in "Ambiguous bars".
- SL and TP exits apply adverse slippage.
- Partial closes book a pro-rated trade.
- Evidence: QE287-700, TV Q-1 … Q-5.

### HUB-training-quant-more-46. [QNT-8] Fees, funding, sizing cap, units
- **UI to engine conversion:** Slip% × 100 = slippage bps. Fee% × 100 = fee bps. Funding %/8h × 100 = bps, divided by 10 000 = rate. The rate is 0 in mode "none".
- **Funding interval** = max(1, round(480 / TF minutes)) bars.
- **Fee** = |notional| × feeBps/10 000, charged at entry (from cash) and at exit.
- Trade pnl is gross. netPnl = pnl − (entry fee + exit fee).
- **Funding** at a settlement bar: cash += −side × size × close × rate. With rate > 0, longs pay. A real series overrides the flat rate.
- **risk_size** = equity × riskPct / |entry − SL|, where equity includes open PnL. It is capped at maxLeverage (**50**) × equity / entry, and returns 0 for a missing SL or a zero distance.
- Evidence: QA1741, QA1900-1935, QE287-292, QE593-628, TV Q-6, Q-7, Q-9.

### HUB-training-quant-more-47. [QNT-9] Core metrics
- **Returns:** per bar, r = (eq_t − eq_{t−1}) / max(|eq_{t−1}|, 1e-9).
- **Sharpe** = mean/sd × √barsPerYear, with the **sample** sd (n−1).
- **Sortino** = mean / √(Σr²/count) over negative r only, × √barsPerYear.
- **maxDD %** = max over t of (peak − eq)/peak. maxDDValue = the dollar version.
- **Profit factor:** wins are pnl > 0, losses pnl < 0 (zero is excluded). PF = Σwin/|Σloss|; with no losses it is ∞ when Σwin > 0.
- **Expectancy** = WR·avgWin + (1 − WR)·avgLoss.
- **avgR:** pnl/initial risk, grouped per position (open time, side, entry) so partial exits are combined.
- **Annualised return** = (1 + totalReturn)^(1/(bars/barsPerYear)) − 1. **Calmar** = annual return / maxDD.
- **Holds** are in bars, for all trades, wins and losses.
- These differ from Training's simpler per-trade stats (TRN-22).
- Evidence: QE2369-2440, TV Q-8, DQ2 `session-stats-text`.

### HUB-training-quant-more-48. [QNT-10] Extended metrics
- **PSR:** Φ(SRbar / √((1 − skew·SRbar + (kurt−1)/4·SRbar²)/(N−1))). **DSR** uses the same formula with a deflation term for the number of trials.
- **Ω** = Σgains/Σ|losses| of per-bar returns.
- **Ulcer index** = √(mean of DD%²).
- **Underwater:** a bar counts as underwater when DD ≥ **0.5 %**. Reported as the longest streak and the % of time.
- **VaR/CVaR 95/99:** the 5th/1st percentile of the sorted per-bar returns, and the mean of the tail. Only computed when there are more than 20 returns.
- **Tail ratio** = |p95|/|p05|. **Common sense** = tail ratio × PF, with PF capped at 100.
- **Magdon-Ismail theoretical DD** (more than 10 trades, mean > 0) = σ²/(2μ)·(γ + ln(Nμ²/σ²)), with γ = 0.5772156649. The M-I ratio = maxDD / that value.
- **Benchmark:** buy-and-hold return; alpha = total − benchmark; information ratio from per-bar log excess returns × √barsPerYear.
- **CAPM:** OLS of strategy on benchmark per-bar returns gives β, Jensen α per bar (and × barsPerYear), t-stats and R².
- **Triple barrier:** a trade is labelled tp, sl, or timeout (any other reason), with a win rate per label.
- **Other:** win and loss streaks; fee drag = totalFees/initial; funding drag; average fee per trade.
- Evidence: QE2440-2732, DQ2 `session-stats-text` (PERFORMANCE … ML HELPERS tiles).

### HUB-training-quant-more-49. [QNT-11] Session Stats modal
- It opens after each run, or via `Stats`. The header has `Chiều` = Long + Short / Chỉ Long / Chỉ Short (filters every section) and `✕`. A `Strategy Logs` button sits at the top.
- **Charts:**
  - Equity Curve (Buy & Hold overlay and ATH-marker toggles; the start line is labelled);
  - Drawdown (%) with a "≥ x %" threshold;
  - Run-up / Drawdown timeline;
  - Underwater duration distribution, with the empty text "Không có đoạn underwater ≥0.5% …";
  - P&L distribution and R-multiple distribution (SL trades only), each with "±k (x%) outliers clipped";
  - MAE and MFE distributions in R units;
  - Duration vs Growth scatter (winners green ◆, losers red ●, the last 194 transactions);
  - Edge Half-Life, a rolling 90-bar annualised Sharpe with a window input.
- **Tile groups:** PERFORMANCE (21 tiles, from TOTAL P&L … to FUNDING DRAG), RISK-ADJUSTED, DRAWDOWN & PAIN (including RoR closed and RoR MC at 50 %), PER-SIDE table, TAIL & DISTRIBUTION, TRADE BEHAVIOR, VS BUY-HOLD, ALPHA/BETA, TRADE CLUSTERS (K = 4, with a Keep checkbox and a filtered summary), TRIPLE-BARRIER, ML HELPERS (average uniqueness).
- **Trades table columns:** `# · Open Time · Close Time · Side · Size · Entry · Exit · PnL · Fee · Net · R · Hold (bars) · Barrier · Reason`.
- Evidence: DQ2 `session-stats-text`, `session-stats-sections`, `session-stats-tables`, shots/quant-run.png, screens.md §3.

### HUB-training-quant-more-50. [QNT-12] Per-side table
- Columns: Long / Short / Long + Short.
- Rows: Số lệnh · Total P&L · Tỷ trọng P&L (share of the total) · Return · CAGR · Win rate · Profit Factor · Expectancy/lệnh · Avg R · Avg win / Avg loss · Giữ TB (nến) thắng / thua · Max DD · Calmar · Sharpe · Sortino · Chuỗi thua dài nhất · Phí.
- Each side is computed on its own equity path.
- Evidence: QE2732-2771, DQ2 `session-stats-tables` (240/250/490 trades, PF 1.16/0.70/0.91).

### HUB-training-quant-more-51. [QNT-13] Robustness and depth tests
- Each test has a default input and its own `Chạy` button:

  | Test | Defaults and behaviour |
  |---|---|
  | Monte Carlo | variant Shuffle / Bootstrap / Block bootstrap; block 5; paths 100. Spaghetti chart; stats table of min/max equity, worst DD, mean DD, DD p05/p50/p95/p99, actual DD, a "TYPICAL / …" verdict, loss probability and streaks. Percentiles also from 1000 shuffles. |
  | Null hypothesis | n 1000 |
  | Edge test | n 1000, k 1,2,3,4, H 0 |
  | IS/OOS | split 0.75; table Sharpe, Sortino, Return, PnL, Max DD, PF, WR, Trades with Δ |
  | Walk-forward | train 0.4, folds 5, mode Anchored / Rolling; efficiency = OOS Sharpe / IS Sharpe, below 0.5 = overfit warning |
  | Permutation | Fisher-Yates or block 20; n 500 |
  | CPCV/PBO | k groups 6, k test 2, trials 20 |
  | Noise injection | scale 0.5, n 200, mode trade re-price or re-run signals |
  | Parameter sensitivity | range ±20 %, n 100, metric Calmar / Sharpe / Total PnL / PF |
  | Others | Rolling Sharpe window 90; DD threshold 0; Bayesian Sharpe; risk of ruin; variance ratio; GARCH |

- Evidence: QE1324-2368, QE3869-4060, src/quant_dom.html inputs, DQ2 `session-stats-text` (MC table, IS/OOS table).

### HUB-training-quant-more-52. [QNT-14] Regime and time analytics
- **K-means regime** (30 % warm-up fit): Trend-Up / Chop / Trend-Down. It shows % of time and Sharpe per regime, and a per-trade entry-regime table (N, WR, PF, Total and Avg PnL, Avg R, Avg hold).
- **Meta-labeling filter:** a WR threshold (default **50 %**) that keeps only regimes at or above it. `Áp dụng Meta-Filter` previews the effect, with an in-sample warning.
- **HMM:** a 3-state Gaussian trained by EM, warm-up 30 %, 30 iterations. It runs lazily on `Chạy HMM Analysis`.
- **Time-of-day:** a day-of-week × UTC-hour heatmap, metric Avg PnL / Win Rate / Count.
- **Monthly returns:** year × month % equity change, with a Σ year column.
- **Trade clusters:** K = 4.
- Evidence: QE3035-3700, DQ2 `session-stats-text`.

### HUB-training-quant-more-53. [QNT-15] Parameter Sweep and True Walk-Forward
- The modal has two tabs: `Standard Sweep | True Walk-Forward`. It contains:
  - data config: symbol, TF and portfolio weighting (Equal / Vol-target 1/σ / HRP);
  - mode: Grid (full) / LHS (k samples, smooth) / Random (k), with k = 50 and 10 generations;
  - objective: Calmar / Sharpe / Sortino / PF / Total PnL / Expectancy …;
  - True WFA: train 0.5, folds 4, Anchored or Rolling, with its own objective;
  - results paging 50 / 100 / 250 / 500 / All.
- Work runs in a pool of module Web Workers, with an LRU of 8 compiled strategies.
- **Tuning flags:** `SWEEP_WORKERS_DISABLED`, `SWEEP_POOL_SIZE`, `SWEEP_RECYCLE_AFTER`.
- Evidence: src/quant_dom.html (Parameter Sweep modal), QA11440-11640, EQ3 (`#sweep-btn` click).

### HUB-training-quant-more-54. [QNT-16] Robustness Matrix
- **Inputs:**
  - strategies: one or more, from the built-ins, saved strategies and the current draft;
  - symbols: one or more, grouped with counts such as "Crypto (1/6)" and "Forex (0/35)";
  - TFs × periods;
  - objective Calmar / Sharpe / Sortino / PF / Total Return %;
  - portfolio weighting Equal / Vol-target / HRP / Profitable only.
- **Output:** a grid of metrics per symbol × TF × period, and a synthetic portfolio.
- Evidence: src/quant_dom.html (Robustness Matrix modal), EQ3 (`#matrix-btn` click).

### HUB-training-quant-more-55. [QNT-17] Market Lab
- **Header text:** "Phân tích đặc tính thị trường — MÔ TẢ, không DỰ ĐOÁN". Its date range is synced both ways with the toolbar.
- **Tools:** Market Structure (random walk, stationarity, Hurst, vol clustering, hidden cycles, regime); fat tails; cointegration of A/B with max lag 1. Each tool has its own symbol and TF selectors, which can follow the toolbar.
- `📌` saves a snapshot and `⇄ Diff` compares two ranges.
- Evidence: src/quant_dom.html (Market Lab modal), src/quant_cointegration.js, EQ3 (`#market-lab-btn` click).

### HUB-training-quant-more-56. [QNT-18] History
- **Auto-save:** every Run, Sweep, Matrix and True WFA is saved to `replay-code:history`. Entries look like `{id, version, type, name:"auto: …", savedAt, config:{symbol, tf, dateStart, dateEnd, initialCash, slippageBps, feeBps, fundingRate, fundingMode, orderflowDataset, …, stratCode}, …}`.
- **Controls:**
  - filter All / Backtest / Sweep / Matrix / True WFA;
  - search;
  - sort Date (pinned first) / Name A→Z / Sharpe ↓ / PnL ↓ / MaxDD ↑;
  - `Lưu backtest hiện tại`, `So sánh đã chọn` (tick 2), `Xóa auto-save`;
  - ☆ pin;
  - Load restores without re-running.
- **Storage limits:** the budget is about 5 MB. The oldest unpinned entries are pruned automatically. Equity curves are downsampled to 1000 / 300 points.
- Evidence: src/quant_dom.html (History modal), DQ `history-after-run`, DQ2 `final-ls` (history 524 151 chars after 2 runs), EQ3 (`#history-btn` click).

### HUB-training-quant-more-57. [QNT-19] Apply to Chart
- **Refusals:**
  - while busy: `Đợi backtest xong đã rồi mới Apply to Chart.`;
  - when the precheck fails: `❌ Compile FAIL …`;
  - for Python: `Apply to Chart cần strategy JS (Python không support).`;
  - without `onBar`: `Chart indicator cần onBar(bar, ctx) — evaluateBatch chưa hỗ trợ trên chart.`
- **Encoding:** code → UTF-8 → base64 → URL-encode, placed in the fragment `#strat=<b64>`. A fragment is never sent to a server.
- **Inside the hub:** it posts `{__ttGo, key:"chart", url}` and shows `📈 Đã áp strategy lên Web Chart trong app.`
- **Standalone:** `window.open(url)` and `📈 Đã mở Web Chart với strategy — đổi symbol/TF trên chart để chạy lại như indicator.`
- **BackComTrader:** open `/{lang}/tools/chart#strat=…`; chart side AUTH-60…65.
- Evidence: QA2384-2408, EQ3 (`#live-btn` click), DQ2 `apply-to-chart` (len 1534 fragment), TV Q-10.

### HUB-training-quant-more-58. [QNT-20] Debug mode
- `⚙ Debug` runs with per-bar pauses at `ctx.break()`. With `step every bar` checked it pauses every bar; "skip N" defaults to 100.
- It shows a debug chart marker, a watch table (`ctx.watch`) and logs.
- Evidence: QE1218-1266, src/quant_dom.html (`debug-skip-n` 100), EQ3 (`#debug-btn` click), DQ2 `debug`.

### HUB-training-quant-more-59. [QNT-21] Quant persistence keys
- localStorage:
  - `replay-code:strategy` (draft);
  - `replay-code:strats`;
  - `replay-code:history`;
  - `replay-code:last-named-slot`;
  - `replay-code:editor-width`;
  - `__saved__:<name>` (legacy);
  - `quant:execution-costs`;
  - `quant:orderflow-source`;
  - `quant:local-only-strategies`;
  - `quant:pending-import`;
  - `SWEEP_*` flags.
- sessionStorage `__ttQuantHydrated`.
- **Hub mirror (reference-only):** keys matching `^(__saved__:|replay-code:|quant:(orderflow-source|execution-costs)$)` are mirrored to the hub, with private strategies stripped, and merged back on load. When the merge changes something, the page reloads once.
- BackComTrader is same-origin, so it keeps plain localStorage.
- Evidence: QI6:1-90, QA (storage grep), EQ2, DQ `ls-keys`, `final-ls`.

### HUB-training-quant-more-60. [QNT-22] Docs page and cross-links
- Nav: `Backtester` (active) · `Docs` → `/docs.html` ("API Reference — Quant Backtester": Strategy contract, minimal onBar example, …) · `Manual Replay` ↗ → Training.
- Evidence: DQ `nav`, DQ2 `docs`.

### HUB-training-quant-more-61. [QNT-23] Responsive placement
- On desktop, Quant is a bottom tab. On a phone it moves into Khác (`mobileOnly`).
- A top-level desktop visit redirects into the hub; at phone width the page stays standalone.
- The toolbar wraps.
- Evidence: HUB143-152, src/quant_dom.html, screens.md §3.

## Khác — hub shell, notifications, settings

### HUB-training-quant-more-62. [KHC-1] Bottom tab bar
- **Tab keys:** chart, signals, structure ("Market Structure" on wide screens, "Structure" on phones), phantichcoban, news, replay ("Training"), quant, then `⋯ Khác`.
- **Active state:** a 2 px accent bar at the top, inset 18 %; the icon is at full opacity.
- **Desktop:** icon and label side by side.
- **Phone:** icon over label, label at 9 px. The Quant tab is hidden on phones.
- Switching a tab updates the address to `/<slug>` (replay → `/replay?sym=…`, quant → `/quant`), and `th_tab` remembers the last tab.
- Evidence: HUB132-160, HUB543-557, EH1, EH3, DH `tabbar`, `mobile-tabbar`, HT.

### HUB-training-quant-more-63. [KHC-2] Khác popover
- **Rows:**
  1. header "Công cụ khác";
  2. `📲 Cài đặt app`, only when `beforeinstallprompt` has fired;
  3. Quant (phone only);
  4. Tài chính, BĐS, Wiki, Blog (each opens in-app, `data-i`);
  5. the notification row (KHC-3);
  6. `⚙️ Cài đặt`, last.
- Rows without an in-app key show `↗` and open outside.
- The scrim closes the popover.
- BackComTrader lists only its own tools.
- Evidence: HUB1028-1050, EH3 (`#moreBtn` click/pointer…, `#scrim` click), DH `more-open`, shots/hub-more.png.

### HUB-training-quant-more-64. [KHC-3] "Bật thông báo" state machine
- **State** = unsupported (no service worker, PushManager or Notification) / denied (permission denied) / on (a push subscription exists) / off.
- **Row by state:**
  - unsupported: no row;
  - denied: `🔕 Thông báo bị chặn`. Clicking it alerts "Thông báo đang bị chặn. Hãy bật lại quyền Notifications cho app.turtletrading.vn trong cài đặt trình duyệt." (BackComTrader names its own host.)
  - off: `🔔 Bật thông báo`;
  - on: `🔔 Thông báo`.
- Clicking the off or on row opens the notification modal (KHC-4).
- If push is unsupported when the modal is requested, it alerts "Trình duyệt chưa hỗ trợ thông báo đẩy. Trên iPhone: mở bằng Safari → Chia sẻ → Thêm vào MH chính, rồi mở app vừa thêm."
- The state is rechecked against the real subscription at boot and when the modal opens.
- Evidence: HUB1025-1037, HUB2082-2103, HUB2754-2780, DH `perm` (headless: permission denied → state denied), `notif-click` (alert text captured), TV H-3.

### HUB-training-quant-more-65. [KHC-4] Notification modal and save flow
- **Tabs:** `🟢 Tín hiệu | ⏰ Giá | 📐 Chỉ báo | 💥 Thanh lý | 🦈 Cá mập | ⚡ Sự kiện | 📜 Lịch sử`. A tab shows a green ● when it has selections.
- **Tab contents:**
  - **Tín hiệu:**
    - "Tín hiệu mua/bán từ tab signal.";
    - card checkbox "Chỉ nhận tín hiệu thuận xu hướng" (MTF filter);
    - search, "Đã chọn: n · bỏ hết";
    - groups: CRYPTO / HÀNG HÓA (BTC, ETH, SOL, HYPE, GOLD, CL, SP500, SILVER, XYZ100, JP225), CỔ PHIẾU VN, CỔ PHIẾU MỸ, COIN SPOT. These lists load lazily.
  - **Giá:**
    - "Báo khi giá chạm mốc bạn đặt. Các máy trong cùng nhóm Sync…";
    - symbol + level, direction `Vượt lên | Giảm xuống`, an optional note, `Thêm cảnh báo`;
    - the rule list with ×; empty: "Chưa có cảnh báo giá nào."
  - **Chỉ báo:**
    - "Báo khi chỉ báo giao cắt, tính trên nến đã đóng (giống TradingView)…";
    - symbol;
    - TF: 5 phút / 15 phút / 30 phút / 1 giờ / 2 giờ / 4 giờ / 12 giờ / 1 ngày / 1 tuần;
    - kind: RSI cắt mức, RSI cắt WMA của RSI, Giá cắt EMA, EMA cắt EMA, MACD cắt signal, Giá ra ngoài dải;
    - direction: Cắt lên / Cắt xuống / Cả hai;
    - empty: "Chưa có cảnh báo chỉ báo nào."
  - **Thanh lý / Cá mập:** a per-coin checkbox plus a threshold. Presets: ≥$100K, ≥$250K (the default), ≥$500K, ≥$1M, ≥$2M, ≥$5M.
  - **Sự kiện:**
    - Lịch sự kiện (about 1 h before FOMC/CPI/NFP/rates, with an optional currency filter USD EUR GBP JPY AUD CAD CHF NZD CNY; empty = all);
    - Radar quá tải;
    - GEX gamma flip;
    - "Nhắc lại tới khi mình xem": repeat 0–2, re-alerting after about 1 min and then about 3 min until tapped.
  - **Lịch sử:** "Thông báo đã nhận trên thiết bị này" / "Chưa có thông báo nào".
- **Footer:** `Huỷ` closes without saving.
- **`Lưu`:**
  - If nothing is selected anywhere, it disables notifications (unsubscribe).
  - Otherwise it requests permission. If that is not granted: "Bạn chưa cấp quyền thông báo."
  - It then subscribes with the VAPID key and POSTs `{subscription, prefs, price_alerts, indicator_alerts, sync_group}`. On the first enable it also pings a test.
  - The button reads `Đang lưu…` while working. An error shows `Không lưu được: <msg>`.
- `🔕 Tắt hết` asks to confirm "Tắt tất cả thông báo (mọi loại)?"
- **Prefs payload:** a type key is present only when its tab has a selection (`signal`, `liq`, `whale`, `calendar` (a list or null), `radar`, `gex`), always alongside `{mtf, repeat}`.
- **Needs:** server and feeds (DATA.md §3).
- Evidence: HUB2195-2420, HUB2754-2830, DH `notif-modal-direct`, `notif-tab-*` (read only; Lưu never pressed), shots/hub-notif-*.png, TV H-1, H-2.

### HUB-training-quant-more-66. [KHC-5] `th_notif_v1` shape
- `{signal:[coins], liq:{coin:minUsd}, whale:{coin:minUsd}, price_alerts:[{coin, level>0, dir:"above"|"below", note, rule_key}], indicator_alerts:[{coin, tf, kind, dir:"up"|"down"|"both", params}], mtf:bool, repeat:0..2, more:{calendar, radar, gex, calendarCcy:[…]}}`.
- **Legacy reads:** `coins` is accepted as `signal`, and a liq/whale array becomes `{coin: 250000}`.
- Invalid rules are dropped when the store is loaded.
- Evidence: HUB2195-2307, TV H-1.

### HUB-training-quant-more-67. [KHC-6] Notification history (per device)
- The Lịch sử tab lists the notifications received on this device, as rows of time, bold title and body. A row click opens its URL.
- The history lives in the service worker's IndexedDB and is never synced.
- Evidence: HUB (`#nHist`), AUTH-25, DH `notif-tab-hist`.

### HUB-training-quant-more-68. [KHC-7] Cài đặt overlay — every option
- **GIAO DIỆN:**
  - `Giao diện sáng` switch (sub "Đổi giữa nền sáng và tối", icon ☀️/🌙):
    - sets `html[data-theme]`, saves `th_theme` = light|dark;
    - posts `{type:"hubtheme", v}` to every iframe;
    - adds `?hubtheme=` to child URLs.
    - Observed: light, aria-checked true, iframes re-themed.
  - `Icon Rùa AI` switch (sub "Hiện nút 💬 trợ lý AI ở góc màn hình"):
    - storage is **inverted**: `th_copilot_hidden` = "1" means hidden;
    - hiding also closes the AI panel.
    - Observed: ls "1", aria false, button display none.
- **KHÁC:**
  - `Sync thiết bị` ("Đồng bộ cài đặt giữa các máy"): opens the sync overlay (AUTH-27…38).
  - `Hướng dẫn dùng` ("Giới thiệu các công cụ & mẹo"): opens the static guide.
  - `Báo lỗi / Góp ý` ("Gửi phản hồi tới nhóm phát triển"): opens the report form (AUTH-40).
- **Overlay behaviour:** all overlays are full-screen and share one stack. ✕ calls history.back; Back closes the top layer only, so a nested overlay returns to Cài đặt.
- **BackComTrader** keeps the theme switch and the guide. It replaces the AI-icon row only if it ships an assistant. Sync and report need the server.
- Evidence: HUB1340-1400, HUB716-735, EH3 (`#setThemeSw`, `#setCopSw`, `#setSync`, `#setGuide`, `#setReport`, `#setClose` click), DH `settings-open`, `theme-toggle`, `copilot-toggle`, `settings-sync-row`, `settings-report-row`, shots/hub-settings*.png, TV H-4, H-5.

### HUB-training-quant-more-69. [KHC-8] Hub persistence keys touched by these tabs
- localStorage:
  - `th_tab` (last tab);
  - `th_theme`;
  - `th_copilot_hidden`;
  - `th_notif_v1`;
  - `th_prefs_v1`, which holds `replay.{sym, rs}` and `quant.{…}` mirrors among others (AUTH-29);
  - `th_sync_group` (when a sync group is joined);
  - `tt_report_contact`;
  - US/stock list caches.
- sessionStorage `tt_sid` (analytics; do not replicate).
- **Device-sync labels:** th_prefs_v1 = "Cài đặt công cụ…", th_theme = "Giao diện sáng/tối", th_notif_v1 = "Thông báo", th_copilot_hidden = "Rùa AI — ẩn/hiện".
- Evidence: EH2 (storage keys), DH `hub-ls`, HUB1423, HUB1755-1762.

### HUB-training-quant-more-70. [KHC-9] Hidden long-press on "Khác" *(reference-only / optional)*
- A long press of 750 ms on Khác toggles a build-scoped debug flag and reloads. Do not replicate it.
- Evidence: EH3 (`#moreBtn` pointerdown/up/cancel/leave), AUTH-39.

## Wiki

### HUB-training-quant-more-71. [WIKI-1] Knowledge wiki structure and features
- It is a Quartz static site.
- **Home "index":** 🧭 navigation pages and 📚 concepts by domain, with counts. Meta & Tư duy hệ thống 69 · Triết học & Đạo 168 · Thống kê & Xác suất 112 · Tâm lý Giao dịch 115 · Quản lý Rủi ro 152 · Backtest & Kiểm định 41 · Crypto & Blockchain 79 · Cấu trúc Thị trường 83 · Hệ thống Giao dịch 88 · Đầu tư 62 · Vĩ mô & Kinh tế 43 · Lý thuyết Trò chơi 26. Total **1 038 concepts**; with hubs and meta pages, 1 053 pages.
- **Left sidebar:** title, search, dark mode, reader mode, explorer tree "Nội dung" (state saved in `fileTree`).
- **Right sidebar:** "Sơ đồ" local graph (visited nodes saved in `graph-visited`), "Mục lục" TOC, "Liên kết ngược" backlinks.
- **Search:** full text over title, content and tags (forward tokenisation), opened in a modal with a preview.
- **Other:** tags pages; theme saved in `theme`; RSS `index.xml` with the 10 most recent pages; `sitemap.xml` with 1 053 URLs.
- **BackComTrader:** an optional glossary under `/library` (DELTA L5), built at build time from our own content.
- Evidence: EW1, EW2, DH `wiki-home`, `wiki-graph-theme`, src/wiki_postscript.js (flexsearch index, graph-visited, fileTree), src/wiki_index.xml, src/wiki_sitemap.xml, shots/hub-wiki*.png.

### HUB-training-quant-more-72. [WIKI-2] Wiki data model
- `contentIndex.json` = `{slug: {slug, filePath, title, links[slug], tags[], content}}`.
- **Tag counts:** risk_management 271, philosophy 224, trading_psychology 204, statistics 192, meta 144, trading_systems 140, market_structure 125, investing 102, crypto_blockchain 97, backtest_validation 72, epistemology 69, macro_economics 64, game_theory 39.
- **Derived from it:** backlinks = the reverse of `links`; the graph = links; the domain pages are grouped by tags.
- Evidence: src/wiki_contentIndex.stats.json (statistics measured from the live index, which was then deleted; no content is kept).

## Blog

### HUB-training-quant-more-73. [BLOG-1] Blog vs BackComTrader `/library`
- **What the reference blog has:** home with featured posts, a post list, search, tags, an archive, a post reader, `feed.xml` (RSS 2.0, vi), `sitemap.xml` and Article JSON-LD. It has no bookmarks, no reading progress, no highlights and no TOC drawer (`../../turtle-apps/LEDGER.md` #63–#76, AUTH-139…142).
- **What BackComTrader `/library` already has:** progress, resume, bookmarks, highlights, notes, in-book search, a TOC drawer, an RSS feed (`src/pages/library/rss.mjs`), and reader pages that stay crawlable (index.mjs:638).
- **Remaining gaps:**
  - the glossary/wiki (WIKI-1, optional);
  - check that the library sitemap entries carry hreflang (DELTA L3);
  - an optional "Bài nổi bật" rank field (DELTA L4).
- Evidence: EB1, EB2, DH `blog-home` (7 hero/post headings, nav, `tt_theme` only), DELTA.md L1-L6.

## Data needs (one obligation per view; detail in DATA.md)

### HUB-training-quant-more-74. [DATA-1] Training Replay data for crypto from a public keyless source
- **Need:** our own static store with the same shape (manifest + yearly 5m files + monthly 1m files), generated by a build job from Binance public klines or the data.binance.vision archives. No Turtle file is used.
- The store is shared with Quant.
- Evidence: TRN-3, DATA.md §1, ER6.

### HUB-training-quant-more-75. [DATA-2] FX, metals and index intraday history needs a feed
- No keyless intraday source exists.
- **Options:** daily from FRED/ECB, PAXGUSDT as a gold proxy, or a licensed feed through `server/`. Until one is chosen, Training and Quant offer crypto (and VN, after a ToS check) only.
- Evidence: DATA.md §1, §6.

### HUB-training-quant-more-76. [DATA-3] Demo Live crypto uses public WS directly, with a watchdog
- Hyperliquid or Binance public REST and WS, browser-direct, with the TRN-32 stale watchdog and REST fallback.
- FX live needs a server and a feed.
- Evidence: TRN-32, DATA.md §1.

### HUB-training-quant-more-77. [DATA-4] Notifications need our own push server and alert engine
- **Server side:** VAPID Web Push, subscriptions and rules in node:sqlite. Watchers read public exchange streams for price, indicator, liquidation and whale alerts, and our econ calendar for events.
- Signal alerts need a signal engine we do not have.
- Evidence: KHC-4, DATA.md §3.

### HUB-training-quant-more-78. [DATA-5] Quant needs no server for its core
- Backtest, metrics, robustness tests, Sweep, Matrix, Market Lab and History are all client-side.
- Funding history and US daily come from build jobs. Order-flow data is optional and heavy.
- Evidence: QNT-3, DATA.md §2.

## Cross-cutting

### HUB-training-quant-more-79. [X-1] Never call the reference; no telemetry clones
- BackComTrader must not load any turtletrading.vn URL, script, data file, WS or push endpoint.
- Analytics (`analytics.`, `tt-telemetry.js`, `/t/e`), the Cloudflare challenge and RUM are not replicated.
- Evidence: endpoints.json (`class` field), ER6, EQ6, EH6.

### HUB-training-quant-more-80. [X-2] Brand re-skin
- All UI copy, presets, templates, colours and icons are BackComTrader's own: DESIGN.md tokens, the Muse icon set, Vietnamese-capable fonts.
- The layout and behaviour follow screens.md. Reference strings quoted in this ledger are for behaviour matching only and must be rewritten.
- Evidence: docs/DECISIONS.md, screens.md.

### HUB-training-quant-more-81. [X-3] Light/dark theme parity inside the tools
- Both tools follow the site theme: dark is the default, and light is available.
- Charts re-derive their canvas colours from the theme unless the user overrode them (TRN-30). The pre-paint background avoids a white flash on cold load.
- Evidence: src/replay_inline_0.js, TR940-958, src/replay_dom.html `:root` / `[data-theme=light]`.

### HUB-training-quant-more-82. [X-4] Safe storage access
- Every localStorage or IndexedDB access is wrapped in try/catch. A failure means defaults, never a crash, because storage can be partitioned or blocked.
- Evidence: TR415-470, TR4530-4580, QI6.

### HUB-training-quant-more-83. [X-5] Training ↔ Quant ↔ Chart links
- Quant's "Manual Replay" opens Training. Quant's Apply to Chart opens the chart with `#strat=`.
- Training's symbol deep link `?sym=` is reachable from other tools.
- Evidence: QNT-19, QNT-22, TRN-2.

### HUB-training-quant-more-84. [X-6] Performance guards
- **Sliding windows:** 5000 / 3000 bars, so nothing scans hundreds of thousands of bars on every tick.
- At most 50 replay steps per frame.
- The position box DOM is rebuilt only when its structure changes.
- Autosave is debounced by 1200 ms.
- Quant runs its hot loop over typed-array columns, and Sweep runs in workers.
- Evidence: TR3368-3423, TR4325-4340, QE97-139, QA11440.

### HUB-training-quant-more-85. [X-7] Accessibility and touch
- Switches use `role=switch` with `aria-checked`.
- Search inputs use a 16 px font, so iOS does not zoom.
- Touch targets are at least 32 px on phones. Long-press stands in for right-click.
- `prefers-reduced-motion` is honoured.
- Evidence: DH `settings-open` (role switch), hub CSS, replay CSS `@media (prefers-reduced-motion: reduce)`.

### HUB-training-quant-more-86. [X-8] Number and time formatting
- **Money:** en-US grouping, 2 decimals, `-$` prefix for negatives.
- **Times:** local time zone, `YYYY-MM-DD HH:MM` in lists.
- **Durations and countdowns:** as in TRN-22 and TRN-32.
- **Quant:** `$-3055.82 (-30.56%)` style tiles, and `±k (x%) outliers clipped`.
- Evidence: TR4288-4302, DQ2 `session-stats-text`, TV TR-9.

### HUB-training-quant-more-87. [X-9] Third-party libraries
- **Reference libraries:** Lightweight Charts 5.0.5 (Training) / 5.0.7 (Quant), Monaco 0.45.0 (jsDelivr), Plotly 2.35.2, lz-string 1.5.0 (hub), a WASM indicator module.
- **BackComTrader:** uses its own vendored LWC (5.2.0, already used by /tools/chart, with the TradingView attribution kept). The editor is vendored, and Plotly is not needed.
- Evidence: HT (script list), ER1, EQ1, src/quant_INDEX.json.

### HUB-training-quant-more-88. [X-10] Gaps and limits of this research *(reference-only / optional)*
- **Not exercised end to end:**
  - the notification save: permission is denied in headless Chromium, and saving would create a server subscription;
  - sync groups;
  - bug reports;
  - Strategy Versions save/delete;
  - Import .js with a real file;
  - Sweep, Matrix and Market Lab runs (their modals and inputs are specified from the DOM and the source; outputs were not observed);
  - Demo Live FX (OANDA path), which was not entered.
- **Network capture:** REA `observe-web-session` retains navigation only, so the network evidence comes from our HAR recorder. WebSocket frames were not captured; the socket URLs come from the source.
- **Endpoint matching:** REA `compare-static-and-observed-endpoints` matched few groups (1/39, 0/52, 0/49) because the URLs are template-built. `endpoints.json` holds a manual join instead.
- **Listener inspection:** REA attaches only to top-level documents. Training and Quant listeners were therefore inspected on top-level pages opened at 768 px (the desktop redirect is skipped below 769 px). Wiki and Blog listeners were not inspected; they are a static Quartz site and the already-researched reader.
- **Redirect side effect:** reloading the top-level Training and Quant pages at 1440 px redirected them into the hub after the boot HAR was recorded. The two hub copies were left open and harmless.
- Evidence: this file, endpoints.json `rea_compare`.
