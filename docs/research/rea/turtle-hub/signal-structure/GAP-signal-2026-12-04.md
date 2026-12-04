# GAP — chart hub "Signal" tab vs the reference (2026-12-04)

Scope: our Signal tab (`assets/js/pages/hub-signal.js`, CSS `assets/css/pages/hub-signal.css`, server jobs
`server/integrations/hub-market.mjs` → `/data/hub/signals/{bundle,spot,vn,us}.json`) against the reference hub's Signal tab,
observed read-only on 2026-12-04 (logged-out visitor view, headless Chromium; no form submitted, nothing posted; only the
JSON the page itself loaded was kept for the numeric comparison). Obligations: `LEDGER.md` HUB-signal-structure-1…45.
Nothing of the reference's code, text, icons or images is reused; labels below are ours.

Status: **done** = same behaviour; **fixed** = was missing/different, implemented in this pass; **left** = not done (reason).

## 1. Numeric parity (owner priority: "khớp chỉ số")

### 1.1 What the reference computes (inferred from its published outputs, our own re-implementation)

| Piece | Observation | Our engine v2 (`BCHubSigCore`) |
|---|---|---|
| Signal engine (perps) | Signal times sit on 5-minute bars; `p` = that 5m bar's high (long) / low (short); live entry `ne` = the level crossed; original stop `x` and current stop `ns` = the latest opposite swing | `engine2`: pivots on closed **15m** bars, strictly above/below the **26** bars before and **10** after (equal neighbours are not pivots), usable once confirmed; triggers on **5m** wicks; stop-and-reverse; `x` = opposite pivot at entry, `ns` = latest opposite pivot; stops rounded to 2 dp (≥ 1) |
| Signal engine (daily boards: Binance spot, VN, US) | `entry` = the extreme of the first **4h** bar that broke the level; "flat" = the engine is short (long-only display); stop = opposite swing | `engine2` on D1 pivots (**11** / **6**), D1 triggers; server refines the newest signal's price with Binance 4h klines (`refineDaily`) |
| Regime 1H/4H/1D (perps) | codes 1/−1/2/0 per TF | `regimePerp`: share of the last 80 closes above SMA(30) ≥ 60 % with close > SMA(200) → up; ≤ 40 % with close < SMA(200) → down; else sideways; < 200 bars → neutral |
| Regime D1/W1 (daily boards) | up / down / sideways / neutral / unavailable (< 101 bars) | `regimeDaily`: correlation of log close vs time over 100 bars, \|r\| ≥ 0.36 → trend by sign, else sideways; < 101 bars → n/a |
| Multi-TF label | categories: all aligned up/down, mostly up/down, all sideways, mixed (up and down), transition, one TF only, not enough data | `confluence2` (rules 1–9, ordered fast → slow: "mostly" needs a strict majority or the fastest TF carrying the trend; otherwise transition) with our own wording |
| PnL R | 1R = \|entry − original stop of the last signal\| | unchanged (`openPnl`) |
| Previous-trade R | last two signals, 1R from the older one | unchanged (`lastR`) |
| Sparklines | perps: 7D = 60 hourly points, 30D = 48 four-hour points, 1Y = 52 daily; daily boards: 7 / 30 daily, 52 | `perpSpark` + daily closes; default range **7D** |
| Spot universe | 421 Binance USDT pairs, BTC/ETH/SOL excluded (they are on the perp table), stables/wrapped/gold tokens out, ≥ ~$0.2M 24h volume, by volume | `spotUniverse`: same rule (≥ $200K, cap 450) |

### 1.2 Side-by-side table — perp board, reference snapshot 2026-12-04 02:14 UTC vs our engine on the same public Hyperliquid candles

Reproduced by `devtools/parity-hub-signal-structure.cjs` §SIG-NUM from `signal-numbers-2026-12-04.json` (80+ of 90 fields equal; the
remaining ones are listed). Mark price for R = the reference bundle price.

| Asset | Field | Reference | Ours | Diff | Reason |
|---|---|---|---|---|---|
| BTC | side / entry / stop / orig. stop | SHORT / 60,050 / 60,196 / 61,495 | SHORT / 60,050 / 60,196 / 61,495 | 0 | — |
| BTC | PnL R @ 52,309 · last R | +5.36R · −0.15R | +5.36R · −0.15R | 0 | — |
| BTC | 1H/4H/1D · label | ↓↓↓ · all down | ↓↓↓ · all down | 0 | — |
| ETH | LONG / 1,625 / 1,480.2 / 1,480.2 · last R | same · +0.93R | same · +0.93R | 0 | — |
| SOL | LONG / 69.10 / 62.34 / 62.34 | 69.10 | 69.104 | 0.006 % | reference stores the first live trade past the level |
| SOL | last R | +1.99R | +1.71R | 0.28R | older signal price (5m bar extreme) differs — trade-level fill vs our bar data |
| HYPE | LONG / 66.431 / x 57 | ns 61.93 | ns 57 | — | reference trails to a swing our pivot rule does not accept (left side 21 bars); rule not observable |
| GOLD | SHORT / 3,725.3 / 3,780 / 3,780 · ↑→↓ mixed | 3,725.3 | 3,725.7 | 0.01 % | live fill vs level |
| WTI | SHORT / 86.235 / 87.6 / 87.6 · →→↓ transition | ns 87.6 | ns 86.08 | — | reference did not trail to the newer swing (same rule gap as HYPE) |
| SP500 | SHORT / 7,368 / 7,418.4 / 7,425.3 · ↑→↓ mixed | same | same | 0 | (fixed by the strict-tie pivot rule) |
| SILVER | LONG / 44.532 / 44.16 / 42.26 | entry 44.532, 13:39 | 43.738, 08:25 | entry 1.8 % | reference entered 5 h later on a higher swing; rule not observable |
| US100 | LONG / 27,558 / 26,955 / 26,955 | same | same | 0 | — |
| JP225 | LONG / 61,754 / 60,544 / 60,544 | 61,754 · 4H sideways | 61,725 · 4H up | 0.05 % · 4H | live fill; HIP-3 JP225 4h history starts 2026-04 (1 435 bars) |
| 10 perps | 30 regime codes | — | 29/30 equal | JP225 4H | see above |
| Board | BTC row text (ref 10:34 local) | SHORT 52,592 · 60,050 · 60,196 · +12.42% (+5.16R) · −0.15R · ↓↓↓ | live local build at 11:4x: SHORT · 60,050 · 60,196 · (+5.57R at 52,000) · −0.15R · ↓↓↓ | price only | mark moved between the two reads |

History (last 40 reference signals over 50 days, BTC): 37/40 signal times on the same 15-minute bucket, 33 with the same original
stop; differences are short whipsaw pairs the reference does not take (no observable rule; SMA / trend filters tested and
rejected — they lower the match).

### 1.3 Daily boards (reference spot summary, 421 coins, D1 engine on public Binance klines)

| Field | Match |
|---|---|
| state (long / flat) | 406/421 (96 %) |
| entry date | 311/421 (74 %) |
| current stop | 328/421 (78 %) |
| entry price | 198/421 with D1 extremes; the 4h refinement (server) uses the reference's 4h-bar rule (checked by hand on LINK, UNI, SUI, ADA) |
| D1 regime | 91 % (W1 72 %: the reference's weekly bars are not Binance's; left) |

VN / US stock boards use the same engine on our relay's bars (VNDirect / Yahoo): numbers differ where the price series
differ (e.g. FPT: reference 55.80 vs ours 54.545 — dividend-adjusted vs unadjusted history). The reference's VN label also
uses a third timeframe we cannot identify (left).

### 1.4 Sidebar numbers

| Card | Reference | Ours | Status |
|---|---|---|---|
| Crowd / whale L/S | retail = mean(Binance global account, Bybit account, OKX account), whale = mean(Binance top-trader position, OKX top-trader) — e.g. SOL 3.374 / 1.554 vs public 5m values 3.37 / 1.56 | server grid (Market Structure agent) now averages the same venues incl. OKX (no CORS → server only) | fixed in the shared server job (structure pass); client fallback has no OKX (CORS) |
| COT | BTC +2.56σ · net short 0.9K · index 99 | legacy report on the live server (z 0.5, net long) | structure pass moved to TFF/Disaggregated + index = round(100·Φ(z)); deploy pending on their side |
| Options card | Net GEX −$48.9M · flip 59,406 · max pain 64,000 · 62,000 / 52,000 · ELEVATED_NEG_GEX | server GEX model v2 (structure pass, MS-NUM checks) | badge now shows the snapshot code (fixed); numbers follow their model |
| Macro badge | LLM panel ("risk_off_strong · 72 %") | rule-based regime from public series | left: the reference state is an LLM opinion, not reproducible |
| Liquidation pressure | hourly private model (↑ 8.87×, Σshort $4.45B · Σlong $501.5M) | own OI-based model | left: model not observable; ours documented in DATA.md |
| Large taker trades | 171 trades ≥ $250K today (own collector) | collector 24 h + live streams | source-related (different collectors/venues) |

## 2. Element-by-element gap list

### Asset page (perps)
| Element | Status |
|---|---|
| Header: back, symbol, live price + pulse, day %, risk note, fundamentals, open chart | done |
| Watchlist strip, + Add, picker (tabs, search, Esc, outside click), drag reorder, mobile two-tap remove | done; picker now also lists VN / US stock codes once the boards loaded (fixed) |
| 1H chart, markers, countdown, regime chip, live updates | done; candles and live ticks now come straight from the public Hyperliquid feed for every perp, incl. gold/silver/indices (was the chart tool's feed mix: OANDA/Swissquote/session filters → different numbers) (fixed) |
| MTF card + gauge | fixed (new label rules + transition / one-TF / no-data states) |
| Trade panel: open signal, history (5 + show more, panel grows), PnL % / R, opened (UTC±h), hold | done; numbers from engine v2 (fixed) |
| Large taker trades, macro, liquidation, crowd positioning, options, news | done (numbers: §1.4) |
| Risk note modal, resizable layout, keep-alive pause/resume, theme | done |
| Alerts | done — in the hub notification centre (LEDGER 33), not on the page |
| Dormant indicator manager / overlays (LEDGER 31/32) | left: hidden in the reference too |

### Daily asset pages (Binance spot, VN stocks, US stocks) — **missing before this pass**
| Element | Status |
|---|---|
| Route `?sig=s:<coin>`, `v:<code>`, `u:<code>`; board rows open them (VN/US rows used to jump to the Chart tab) | fixed |
| D1 chart (Binance / market relay), chip "<name> D1 · state", D1 countdown | fixed |
| MTF card on D1/W1 | fixed |
| Open signal = long only, stop = original stop, opened date, hold in days; history = completed longs only | fixed |
| Spot sidebar: macro, derivatives positioning of the coin's Binance perp (funding, OI, crowd / top-trader L/S, lean badge), trading hours, news | fixed (badge: our crowd-lean rule; the reference's "tension" score formula is not observable) |
| Stock sidebar: macro, liquidity (20-session average traded value), trading hours, news | fixed |
| VN money-flow card (foreign / proprietary / domestic net, 5 sessions) | left: no keyless public source for per-stock investor-type flows |
| VN macro badge (separate VN macro document) | left: reference is an LLM document; we show our global macro regime |

### Board (all assets)
| Element | Status |
|---|---|
| Title, subtitle, 4 header links, risk link, search, 5 sections, footer | done |
| Perp table columns, fixed order, live prices | done; live prices now from Hyperliquid trades for every perp row (fixed) |
| VN / spot / US tables (D1/W1), long-only display | done; spot universe now the reference's rule (~420 coins, BTC/ETH/SOL excluded) (fixed) |
| Labels per category (2-TF and 3-TF wording) | fixed |
| Sparklines, 7D/30D/1Y picker | fixed: default 7D, perp series intraday (60 / 48 / 52 points) |
| Show more / collapse, search across tables, sort + restored scroll, star → watchlist | done; stars on every table (VN/US rows open pages now) |
| Row navigation | fixed (VN/US/spot open their signal pages) |
| Mobile: tables scroll horizontally, range picker hidden, no page overflow at 390 px | done (checked 390 × 844) |
| "Vietnamese exchanges — coming soon" | done |

### Data / refresh / states
| Element | Status |
|---|---|
| Server bundle every 15 min (engine v2), history kept beyond the 5 000-bar API window (merged run after run, ≤ 400 signals) | fixed |
| Client fallback when the server file is missing / old engine: same engine on public candles (board uses the light 2 000 × 15m + 1 500 × 5m window, same open state) | fixed |
| Loading / empty / error states (candles retry 3 s, no open signal, no history, no trades, news error, server-pending) | done |
| Deep links `?tab=signal&sig=<slug>`, `?wl=`, reload reopens the symbol | done (new slugs included) |

## 3. Tests

- `devtools/parity-hub-signal-structure.cjs`: §SIG-NUM (engine v2 / regimes / labels against the reference snapshot, label rules,
  daily engine, spot universe) + updated SIG-MTF-1, BOARD-4/5/8, SIG-OPT-1 checks.
- `server/test/hub-market.test.mjs`: engine v2 bundle entry, history merge, daily row + 4h refinement, spot universe.

## 4. Re-check 2026-12-04 08:05 UTC (reference snapshot) vs our live server bundle 08:31 UTC

"Entry" on the page and the board is `ne` (the level crossed, ≈ the first live trade). `g[-1].p` in the JSON is the signal
bar's extreme (high for a long, low for a short) — the reference stores the same two numbers (BTC: `ne` 60 050, `g[-1].p`
59 794). Reading `g[-1].p` as the entry explains the "59 794 vs 60 050" report; the page shows 60 050 like the reference.

| Row | Reference side · entry · orig. stop · stop · since (UTC) | Ours | Status |
|---|---|---|---|
| BTC | SHORT · 60 050 · 61 495 · 60 196 · 12-01 22:35 | same | = |
| ETH | LONG · 1 625 · 1 480.2 · 1 480.2 · 12-03 21:00 | same | = |
| SOL | LONG · 69.10 · 62.34 · 62.34 · 12-03 21:15 | 69.104 · same | = (live fill) |
| HYPE | **SHORT** · 61.929 · 67.01 · 67.01 · 12-04 05:05 | LONG · 66.432 · 57 · 57 | **differs** — the reference trails to the 61.929 swing low (12-03 20:05), which no fixed pivot window accepts together with the BTC/JP225 history (see below) |
| GOLD | SHORT · 3 725.3 · 3 780 · 3 780 · 12-04 02:05 | 3 725.7 · same | = (live fill) |
| WTI | SHORT · 86.235 · 87.6 · 87.6 · 12-03 09:00 | 86.343 · 87.6 · 86.08 · 08:35 | **differs** (entry time/level, current stop) |
| SP500 | SHORT · 7 368 · 7 425.3 · 7 418.4 · 12-02 23:50 | same | = |
| SILVER | SHORT · 44.157 · 46.84 · 46.84 · 12-04 05:00 | same | = |
| US100 | SHORT · 26 955 · 27 691 · 27 691 · 12-04 05:30 | same | = |
| JP225 | SHORT · 60 498 · 62 154 · 62 154 · 12-04 03:30 | 60 544 · same | = (live fill) |
| VN30F1M | LONG · 1 769 · 1 731 · 1 731 (board) | 1 768.7 · 1 730.6 · 1 741 | entry/orig. stop =, current stop differs |

Rules tried against 3 reference snapshots × 10 perps + 133 historical signals + the VN30F1M payload: fixed pivots on 15m
(L 18–30 / R 8–13), on 5m (L 20–120 / R 10–60, incl. 65/35 from the published parameter names), asymmetric windows,
alternating swings, swing-between-fractals, Donchian channels, delayed pivot use, SMA/trend filters on 5m/15m/1h/4h,
close/body triggers. Best two (15m 26/10 deployed; 5m 61–65/30–35) both reproduce 22/30 snapshot states; each misses a
different pair (15m: HYPE, WTI; 5m: BTC, WTI). The remaining differences need a rule the reference does not expose.

Positioning (reference 08:41 vs our server 08:53): crowd/whale L/S and COT match for BTC/ETH/SOL/HYPE (e.g. BTC 3.74 / 2.276
vs 3.753 / 2.262; COT +2.56σ net short 941 identical), US100/WTI retail match; SILVER retail differs (reference 1.33 vs ours
4.85) and S&P 500 (1.227 vs 1.085) — Market Structure server job, reported to that pass.
