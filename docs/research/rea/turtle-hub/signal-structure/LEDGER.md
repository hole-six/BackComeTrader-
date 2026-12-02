# turtle-hub / signal-structure — reconstruction obligation ledger (Signal + Market Structure tabs)

Reference (third party; rebuild the behaviour only, never reuse its code, text, images or data, never call its backend): Turtle hub `https://app.turtletrading.vn/chart?sym=XAUUSD&tf=1m`, bottom tab bar → **Signal** (frame `signals.turtletrading.vn/chart/<sym>`, board `/`) and → **Market Structure** (frame `signals.turtletrading.vn/gex/?sym=&tf=`). Observed 2026-12-02 in our own headless Chromium (CDP port 9361), no account (Turtle has none). This ledger adds **HUB-signal-structure-1…85**; `AUTH-n` refers to `../../turtle-apps-auth/LEDGER.md`, the chart/reader pass.

**Headline.** Both tabs are thin renderers over Turtle's private data host: almost every number (signals, regimes, GEX, liquidation maps, footprint, CVD, big tape, positioning, macro) is precomputed server-side and polled as JSON; only candles and live prices come straight from the public Hyperliquid API. The client logic worth rebuilding is the presentation and the derived math listed below (PnL/R, flip pairing, gauge, ladders, divergence, footprint lenses, level behaviour, wall history, liquidation consume-on-touch). The signal and regime rules themselves are **not** in the client, so BackComTrader must define its own engine. Data sourcing per view is in `DATA.md`; layout in `screens.md`.

Line refs: `CE####` = `src/sig_chart-engine.js`, `SIG-n` = `src/sig_inline_n.js`, `BD###` = `src/board_inline_9.js`, `MS####` = `src/ms_inline_9.js`, `SC##` = `src/ms_structure-core.js`, `PT###` = `src/ms_papertrade.js` (all saved from the live session as evidence). Machine-readable: `endpoints.json` (reference endpoints with observed facts and the BackComTrader source), `test-vectors.json` (vectors re-computed from these rules and asserted against live values). Builders/drivers: `tools/` (run from the project root with `NODE_PATH=devtools/node_modules`).

REA `build-reconstruction-obligation-ledger`: evidence `ev_79f2176b1b8e814fe6725342f5c8196bd279da8c952d811c439eeaf036f30c5d`, ledger `rol_1f62363123ec9f4038df1ae57356f8c0a332fe786e95d7e7acf0102f8e64d522` — 147 obligations (85 reviewed below + 62 derived from the evidence), 143 required, 0 verified (nothing implemented yet), 4 out-of-scope; by layer: protocol 53, persistence 38, runtime 45, application 11. Full page: `LEDGER-rea.json`.

## Evidence

| Alias | REA evidence id | File | What |
|---|---|---|---|
| SB | `ev_cb0462fb1b9d47def124b0a207ef246dd4f9a14b17c52730209d2e472f26ff03` | sig-hub-bundle.json | analyze-web-bundle of the hub Signal tab (app.turtletrading.vn/signals/btc + signals.turtletrading.vn frame) |
| SI | `ev_ca352b47ef5603b88705c0019d30fbbefcc4a261cd4de5de4182e21fd6903f1d` | sig-inspect.json | inspect-web-page --include-storage-keys --include-script-sources --include-json-body-shapes --include-websocket-shapes (Signal tab) |
| SH | `ev_e036327862eae9a29fc35e85e8da1c2693c024b6f02aa2107b9db45c023491e7` | signal-har-capture.json | inspect-web-network-capture of signal-session.api.har (API requests of the Signal session) |
| SA | `ev_c313624f468f1f4b6714d5cc10ac42286304066cd666e0e5f0e82862202a4b47` | sig-js-application.json | analyze-javascript-application (structure-only) over the Signal modules (chart engine, card modules, board) |
| SC | `ev_6b1de83819b70efc89b38ed89860170ffbdbd566959528a02121f623dfee0cf4` | signal-endpoints-compare.json | compare-static-and-observed-endpoints, Signal app vs Signal HAR |
| MB | `ev_33f53ce5954f1ca5ee872bda5cc0e9275f18de77707d54ec6eda385cb80948d6` | ms-hub-bundle.json | analyze-web-bundle of the hub Market Structure tab (app.turtletrading.vn/gex + signals.turtletrading.vn/gex frame) |
| MI | `ev_67cdaeb23cdd8d0cb9a44fa9b2cc0dfd53bc292bc67bfbac29b01e82e520db10` | ms-inspect.json | inspect-web-page with storage keys, sources, JSON and WebSocket shapes (Market Structure tab) |
| MH | `ev_9dac89c59206a2dcb38fe5f5ed6cc4ac10b502942fff5adb000587b3049aba9b` | structure-har-capture.json | inspect-web-network-capture of structure-session.api.har |
| MA | `ev_d099f5deb52e61d6bf0146eec02eced6d39e729ef64300655de7a53f2ade62e1` | ms-js-application.json | analyze-javascript-application (structure-only) over the Market Structure modules |
| MC | `ev_9d0e8d0ebd1f198add45d8d590c0b93f76a01f67b84ab854f2368e1239bbc479` | structure-endpoints-compare.json | compare-static-and-observed-endpoints, Market Structure app vs HAR |
| SO | `ev_19985a07996e5c6b5c1f6ec243d60531ad1a9afd513a7ebae359a18f679204c0` | signal-session-observe.json | observe-web-session while the Signal driver ran (navigation timeline: hub path /signals/btc → /signals) |
| MO | `ev_b33886ecc921ecbeaddcc3a05d06c50adf90befa83cb92e2ef9f7b184b6d5043` | structure-session-observe.json | observe-web-session while the Market Structure driver ran |
| XS | `ev_ca352b47ef5603b88705c0019d30fbbefcc4a261cd4de5de4182e21fd6903f1d` (source) | scripts-signal/manifest.json | export-web-scripts of SI (28 scripts) |
| XM | `ev_67cdaeb23cdd8d0cb9a44fa9b2cc0dfd53bc292bc67bfbac29b01e82e520db10` (source) | scripts-structure/manifest.json | export-web-scripts of MI |
| SL | 34 records | listeners/sig-*.json | inspect-web-event-listeners on every Signal control (page held top-level) |
| ML | 25 records | listeners/ms-*.json | inspect-web-event-listeners on every Market Structure control |

Supporting (Playwright over the same CDP browser; fresh contexts, local UI state only, nothing submitted):

- **DS** signal-session-driver.json + **DSR** signal-session-responses.json — Signal session: tab-bar click, every control, board, mobile; responses (status, cache, CORS, JSON shapes, samples) and WebSocket frames. HAR: signal-session.clean.har (full) / signal-session.api.har (API only).
- **DM** structure-session-driver.json + **DMR** structure-session-responses.json — Market Structure session (all symbols, TFs, layers, lenses, sliders, focus, mobile). HAR: structure-session.clean.har / structure-session.api.har.
- **DM2** structure-session2-driver.json — liquidity-menu options, view toggles, GEX history ranges, remaining symbols (script clicks in the main hub tab).
- **MOB** mobile-signal.json — 390×844 measurements of the asset page and the board; **DOMS**/**DOMM** signal-btc-dom.json / ms-btc-dom.json — control inventories; **shots/** — every state.
- **src/** — page HTML, inline modules, chart-engine, structure-core, papertrade, styles (evidence only).

Listener map (selector → native listener types; "—" = delegated to a parent or the hub link bridge):

- Signal: `#risk-info-btn` click · `#risk-modal-x` click · `#risk-modal-bg` click · `.tp-tab[data-pane=tp-pos]` click · `.tp-tab[data-pane=tp-hist]` click · `#tp-hist-toggle` click · `#whale-thr` input · `#wl-picker-trigger` click · `.wl-add` click · `.wl-quick-add` click · `#wl-picker-search` input/keydown · `#resize-x` mousedown · `#resize-w` mousedown · `#resize-y` mousedown · `#resize-z` mousedown · `.ind-pane-btn` click · `#ind-add` click · `#ind-type` change · `#ind-close` click · `#ind-modal` click/input · `#lh-toggle` click · `#lm-toggle` click · `#ofi-toggle` click · `#oid-toggle` click · `#cvd-toggle` click · `#avi-toggle` click · `#chart-1h` — · `.nav-back` — · `.ptcb-link` — · `.pro-chart-link` — · `.whale-link` — · `.st-link` — · `#liqmag-canvas` — · `#news-list a` —
- Market Structure: `#symDD` click · `#tfDD` click · `#axisBtn` click · `#helpBtn` click · `#layers` click · `[data-l=fp]` — · `[data-l=cvd]` — · `[data-l=tape]` — · `[data-l=book]` — · `[data-l=bookp]` — · `#liqMenuBtn` — · `#liqMenu` change · `#tapeFlt` input · `#imbFlt` input · `#liqFlt` input · `#viewToggles` change/click · `#gexLvBtn` — · `#whDD` — · `#chartFullscreenBtn` click · `#resetBtn` click · `#chart` dblclick · `#guideX` click · `#guideBg` click · `.poslink` — · `#tapeFullLink` —

## Signal tab — hub entry, per-asset page shell and data

### HUB-signal-structure-1. [SIG-HUB-1] Bottom tab "Signal" opens the per-asset signal page of the last symbol; the back arrow opens the signal board
- Clicking the Signal button in the hub's bottom tab bar switches the hub to the key `signals` and changes the hub path to `/signals/<slug>` (fresh profile: `btc`). The visible iframe is the per-asset page `/chart/<slug>`; the board is `/` (hub path `/signals`).
- The page reports its slug (and its watchlist order) to the hub with a `{__ttNav, sym, wl}` message so a reload reopens the same symbol; the hub replays the list as `?wl=` (URL wins over local storage, see SIG-WL-1 (HUB-signal-structure-23)).
- The tab is keep-alive and pausable in the hub: hidden → the page stops its sockets and timers (SIG-KEEP-1 (HUB-signal-structure-28)).
- BackComTrader: one route `/tools/signals/<slug>` (asset) and `/tools/signals` (board) under its own shell; no iframe needed.
- Evidence: DS tabbar-click-signal, board-index-via-back; SO timeline (/signals/btc → /signals); CE7-8, CE1677-1700; AUTH-30, AUTH-31, AUTH-42 in ../../turtle-apps-auth/LEDGER.md
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-2. [SIG-PAGE-1] Asset page skeleton: header, watchlist strip, chart | sidebar | trade panel grid, disclaimer footer
- Header (54 px desktop): back arrow, symbol (16 px, weight 680), live price with a pulsing dot, % vs previous daily close, a warning-style "risk note" button; right side two outline links: fundamental analysis (external) and "open in chart tool" (→ BackComTrader `/tools/chart?sym=`).
- Watchlist strip under the header (SIG-WL-*), then a CSS grid: columns `1fr 4px var(--sidebar-w, clamp(240px,25vw,420px))`, rows `1fr 4px var(--panel-h,140px)`, areas charts|resize|sidebar / resize|resize|sidebar / panel×3.
- Charts area: 1H pane on top; 4H and 1D panes exist below but are hidden in the current single-chart view (they still load data).
- Sidebar (scrolls, 7 sections in order): multi-TF state, large taker trades, macro state, liquidation pressure, crowd positioning, options positioning, related news.
- Footer: one-line "automated, may be wrong, not investment advice" disclaimer.
- Evidence: DOMS controls/ids; DS layout-metrics-desktop, sidebar-scroll; shots sig-01-loaded, sig-11-sidebar-bottom; sig_styles.css (.layout, .charts-area, single-chart rule)
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-3. [SIG-DATA-1] Boot: signal bundle + 1H/4H/1D candles fetched in parallel, early in the page head, consumed once
- Four requests start while the page parses: the signal bundle and three candle snapshots (1h, 4h, 1d) of 1 500 bars each, window = now − 1 500 × interval → now.
- The first render consumes these promises once; if one is missing or failed it refetches the same request.
- Candle row → `[openMs, o, h, l, c, v]` (numbers); chart time = openMs / 1000.
- If candles fail and nothing has rendered yet, retry every 3 s until candles arrive; a failed bundle does not block candles (bundle-dependent widgets skip that round).
- BackComTrader: candles from the public Hyperliquid info API (keyless); signals from its own engine (DATA.md §Signal engine).
- Evidence: SIG-5 (early fetch), CE869-885 (fetch), CE1161-1247 (tick); DSR bundle.json, hyperliquid candleSnapshot request bodies; SH/SC matched bundle.json and hyperliquid info
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-4. [SIG-DATA-2] Signal bundle data model (per asset)
- Envelope `{u: updatedMs, coins: {<id>: state}}`; ids are perp names (`BTC`, `xyz:GOLD`, …).
- State: `g` = signal list `[{t: ms, s: 1 long | 0 short, p: price, x: original stop | null}]` (oldest first, ~180 entries); `n` = current side (1 long, 0 short, other = flat); `ne` entry price; `nt` entry time ms; `ns` current stop; `nb` bars in trade; `rh`/`rf`/`rd` regime codes for 1H/4H/1D (1 up, −1 down, 2 sideways, 0 neutral); `c` = `{l: label, d: detail, k: colour key}`; `p` last price; `sp` = sparkline closes `{7: [...], 30: [...], 365: [52 points]}`; `e` set on error.
- The VN30 futures payload has a richer shape (see BOARD-3 (HUB-signal-structure-36)) that reveals the engine's parameter names (`sp, sr, pl, pr, sw, ap, po`) and state fields (pivot high/low, long/short entry levels, SMA, ATR) — the rules themselves are not in the client.
- Evidence: DSR shapes of bundle.json and derivative/vn30f1m.json; CE1169-1180; BD105-139
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-5. [SIG-REFRESH-1] Refresh cadence of the asset page
- Bundle + candles: re-run at the next 15-minute wall-clock boundary + 5 s, then again every boundary (loop guarded: skipped while the hub hides the tab).
- Live price/candles: WebSocket (SIG-CHART-3 (HUB-signal-structure-8)); countdown + clock: every 1 s; news: every 10 min; whale card 15 s; options card 180 s; positioning card 60 s; liquidation card 5 min (data published hourly); macro badge: on load only (hour cache key).
- Evidence: CE1249-1251, CE1607-1628; SIG-21..25; DSR request counts
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-6. [SIG-CHART-1] 1H chart pane: candles + volume, initial window, time formatting, touch behaviour
- Candles: up #26a69a, down #ef4444, no borders. Volume histogram in the same pane on its own scale (top margin 0.8); candle scale margins top 0.05 / bottom 0.25; volume bar colour = candle direction at 50 % alpha.
- Initial visible window: last 120 bars (4H 100, 1D 90), user can scroll back through all 1 500; a size watchdog re-applies the window until the pane has real width and height (fixes a "one fat candle" first paint).
- Time axis in the viewer's local time zone: day ticks `dd/MM`, intraday `HH:mm`; crosshair `dd/MM HH:mm`; crosshair mode free (no magnet).
- Mobile: vertical finger drag scrolls the page, horizontal pans the chart.
- Chart colours follow the theme tokens (re-applied on theme change).
- Evidence: CE19-24, CE26-58, CE66-121, CE140-170, CE1203-1236; shots sig-01-loaded
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-7. [SIG-CHART-2] Signal markers on the 1H chart
- One marker per signal in `g`: time bucketed to the hour (floor(t / 3 600 000) × 3 600 s); duplicates with the same hour and side are dropped; sorted by time.
- Long: arrow up below the bar, green, text "Long"; Short: arrow down above the bar, red, text "Short".
- Evidence: CE891-907, CE1223-1225; shots nav-Signal.png
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-8. [SIG-CHART-3] Live updates over the public Hyperliquid WebSocket
- On open: subscribe `trades` for the coin and `candle` for 1h, 4h and 1d.
- Each trade price > 0 → live tick (SIG-HEAD-1 (HUB-signal-structure-9), SIG-PANEL-2 (HUB-signal-structure-14), countdown position).
- Each candle message → update the matching pane's forming bar (or append when the bar time is newer), update volume, recompute that pane's indicators. Ignore candle messages until the REST baseline exists.
- Reconnect after close with back-off 1 s doubling to 30 s; never connect while hidden; close on pagehide (not beforeunload, to stay bfcache-eligible).
- Evidence: CE1265-1294, CE1367-1416, CE1651-1653; DSR sockets (wss://api.hyperliquid.xyz/ws sent frames)
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-9. [SIG-HEAD-1] Live price and daily change in the header
- Price text = "$" + en-US number with at most 2 decimals; "—" for null/0. Class `up`/`down` vs the previous tick (colour flash).
- Daily change = (price − previous daily close) / previous daily close × 100, where previous daily close = close of the second-to-last 1D bar; text with sign and 2 decimals; class up if > 0.005, down if < −0.005, else flat. Hidden below 768 px.
- Evidence: CE1296-1336, CE867; vectors SIG-V-livepct
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-10. [SIG-CHART-4] Bar-close countdown label on each pane's price scale
- Remaining time to the next interval boundary (UTC-aligned multiples of 1h/4h/1d). Formats: 1h `mm:ss`; 4h `hh:mm:ss`; 1d `<h>h<mm>m`.
- Position: 18 px below the last-price label (y = price-to-pixel of the last tick + 18), right edge; background green or red at 0.92 alpha by the forming candle's direction; fades to 0.15 opacity while the crosshair is within 24 px vertically.
- Hidden when no trade arrived in the last 60 s (weekend/closed TradFi perps keep a stale price).
- Evidence: CE1419-1455; DS chart-hover-zoom (countdown texts); vectors SIG-V-countdown
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-11. [SIG-REGIME-1] Regime label in each pane title
- Title "<asset name> <TF> · <state>"; state from the bundle code: 1 UPTREND (green), −1 DOWNTREND (red), 2 SIDEWAYS (amber #f0b35e), 0 NEUTRAL (muted).
- Codes are produced server-side by an unpublished rule (the chart pass inferred a trend detector on each TF; AUTH-131). BackComTrader computes its own regime per TF (DATA.md).
- Evidence: CE15-16, CE908-912, CE1238-1240; DS initial-state regime1h/4h/1d
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-12. [SIG-MTF-1] Multi-timeframe state card with gauge
- Card class from the bundle colour key `k` (uptrend / downtrend / sideways / neutral) with a 3 px left border in that colour.
- Label = bundle label with leading emoji stripped, prefixed with a coloured dot; detail line below. (Reference labels differ from the chart tool's MTF texts; BackComTrader uses one label table for both, AUTH-127.)
- Chips row "1H x · 4H x · 1D x" with ↑ (1), ↓ (−1), ~ (2), — (other), each tinted at 18 % alpha.
- Gauge zone from the three codes (up = count of 1, dn = count of −1): up = 3 → 4; dn = 3 → 0; up ≥ 2 and dn = 0 → 3; dn ≥ 2 and up = 0 → 1; otherwise 2. Needle rotation = (zone − 2) × 36° about (100, 100); the matching arc is fully opaque and 18 px wide, others 45 % opacity, 16 px. Arc colours red → amber → green; captions "strong down" / "strong up".
- Evidence: CE913-962; DS initial-state (needle rotate(0 100 100), chips "1H ~ 4H ~ 1D ↓"); vectors SIG-V-gauge-*, SIG-V-chips
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-13. [SIG-PANEL-1] Trade panel tabs (open signal / signal history)
- Two tabs: open signal with count "(1)" or empty, history with count "(N)". Clicking switches the active tab (`aria-selected`), shows the matching pane; empty states for both.
- Evidence: CE996-1018, CE1082-1112; DS history-tab; listeners SL tp-tab click
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-14. [SIG-PANEL-2] Open signal row and live PnL
- Shown when side is long (1) or short (0) and an entry exists. Columns: side (LONG green / SHORT red), entry, current price, stop (current stop `ns`), PnL %, PnL R, opened at, holding time.
- Current price = last live trade price, else bundle price. PnL % = (mark − entry) / entry × 100 × (+1 long, −1 short). 1R = |entry − original stop of the last signal (`g[-1].x`)|; PnL R = (mark − entry) × sign / 1R; "—" when unavailable. Positive green, negative red, 2 decimals with sign.
- Opened-at format `YYYY-MM-DD HH:mm (UTC±h)` in local time; holding time from SIG-FMT-1 (HUB-signal-structure-16). Mark, % , R and holding time update on every live tick.
- Evidence: CE963-975, CE1074-1112, CE1338-1364, CE869-877; vectors SIG-V-openpos-1
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-15. [SIG-PANEL-3] Signal history (closed trades derived by pairing consecutive signals)
- Every signal after the first closes the previous one (stop-and-reverse): closed trade i = entry g[i], exit g[i+1]; the last signal is the open trade. PnL % = (exit − entry)/entry × 100 × sign; R = (exit − entry) × sign / |entry − g[i].x| ("—" when x is null); duration = exit time − entry time.
- Newest first. Show 5 rows; a "show more (N−5)" button expands to all and changes to "collapse".
- Desktop: expanding raises the panel height to fit the table (+36 tabs +44 button +4), capped at 60 % of the viewport, restored on collapse; ignored ≤ 768 px.
- Columns: side, opened, closed, entry, exit, PnL %, PnL R, holding time.
- Evidence: CE1020-1072, CE1113-1160; DS history-tab (5 → 182 rows, panel 510px, back to 5); vectors SIG-V-hist-*
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-16. [SIG-FMT-1] Number, time and duration formats used by the asset page
- Price: "$" + en-US grouping, ≤ 2 decimals, "—" for null/0/NaN.
- Duration: < 60 s "Ns"; < 60 min "Nm"; < 48 h "x.xh"; < 7 d "Nd Hh" (or "Nd" when hours round to 0); else "Nd".
- Time: local `YYYY-MM-DD HH:mm (UTC+h)`.
- Indicator values on sub-panes get a precision from the median magnitude of the last 2 000 points: clamp(2, 10, 1 − floor(log10(median))).
- Evidence: CE867-877, CE976-994, CE556-588; vectors SIG-V-duration
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-17. [SIG-WHALE-1] Large taker trades card
- Source: the last ~200 large trades of the day across venues `{ts, venue, side, px, sz, usd}`; polled every 15 s (only while visible; paused by the hub).
- Threshold slider 0..8 over $10K, 25K, 50K, 100K, 250K, 500K, 1M, 2M, 5M (default index 4 = $250K); label `$NK` / `$x.xxM` (one decimal from $10M).
- Header count "N lệnh" of trades ≥ threshold, or "—". List = last 5 qualifying trades, newest first: local `HH:mm:ss`, venue badge (venue upper-case; a `_spot` suffix becomes "·S"), ▲ buy / ▼ sell, USD amount coloured by side. Empty state when none.
- Link to a full big-tape page (BackComTrader: the Market Structure tape list or a future tape page).
- Evidence: SIG-22; DS whale-threshold-ladder (200/200/200/200/155/57/… counts); DSR whale recent shape; vectors SIG-V-whale-ladder, SIG-V-whale-venue
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-18. [SIG-MACRO-1] Macro state badge
- One badge from a macro-regime document (hour cache key): state key → label + colour class (risk-on/bullish/defensive-up = green; risk-off/bearish/defensive-down = red; neutral = amber); suffix "· confidence N%" with N = round(confidence × 100); "—" on error. Link to a macro page.
- The reference state is produced by an LLM panel; BackComTrader uses a rule-based regime from public macro series instead (DATA.md).
- Evidence: SIG-21; DSR macro_sentiment shape; DS initial-state macro "Risk-Off · tin cậy 66%"; vectors SIG-V-macro
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-19. [SIG-LIQ-1] Liquidation pressure card (modelled liquidation clusters around the price)
- Input: price bins with long and short liquidation amounts for the current snapshot and the current price.
- Σlong, Σshort over all bins. Heavier side short when Σshort ≥ Σlong. Ratio = heavier / lighter (∞ if lighter is 0). Header "↑ r×" (short-heavy, green) or "↓ r×" (long-heavy, red); summary "<side> heavier — Σshort $x · Σlong $y" with B/M/K formatting.
- Canvas (full card width × 95 px, DPR-aware): per bin a long bar (red .55) and a short bar (green .55), height ∝ value / max bar × 65 % of height; cumulative long line walking left from the current price and cumulative short line walking right, scaled to 95 % of height (max of the two totals); dashed vertical current-price marker; min/max price labels at the bottom corners, current price at top (clamped 22 px from edges); price label format ≥10 000 → "x.xK", ≥100 → integer, ≥1 → 2 dec, else 4 dec.
- When the live price differs from the file price by more than 5 % (|ln(live/file)|), all bin prices are rescaled by live/file (index/ETF axis mismatch).
- Refetch every 5 min; redraw on resize (250 ms debounce) and theme change.
- Evidence: SIG-23; DS initial-state liq "↑ 2.26× | Short (trên giá) nặng hơn — Σshort $5.38B · Σlong $2.38B"; vectors SIG-V-liqratio
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-20. [SIG-POS-1] Crowd positioning card with contrarian verdict
- Input: the asset's row of a cross-asset positioning grid (polled every 60 s): retail L/S ratio, whale L/S ratio, COT (z-score, net state, net size), Fear & Greed (value, class).
- Rows: crowd ratio "x.xx · long|short|balanced" (long > 1.05, short < 0.95), whale ratio likewise, COT "+z.zσ · net <state> n.nK", Fear/Greed "<value> · <class>" (green ≥ 55, red ≤ 45).
- Leans: retail > 1.3 → −1, < 0.77 → +1 (fade the crowd); whale > 1.15 → +1, < 0.87 → −1 (follow whales); COT lean as given; F&G ≥ 75 → −1, ≤ 25 → +1. Net ≥ 2 → "contrarian LONG" (green badge); ≤ −2 → "contrarian SHORT" (red); else neutral (grey).
- Link to a cross-asset positioning page (future BackComTrader utility).
- Evidence: SIG-25; DSR positioning grid shape/sample; DS initial-state posCard; vectors SIG-V-poscard*
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-21. [SIG-OPT-1] Options positioning card
- Input: the asset's options snapshot (polled every 180 s; the source republishes every ~180 s).
- Badge = the snapshot's signal code (e.g. negative gamma) or NEG/POS γ from the regime (red/green).
- Rows: Net GEX (signed $ B/M/K, red if < 0), Flip (price × axis divisor + "price above/below"), Max Pain, nearest call strike ≥ spot as resistance (green), nearest put strike ≤ spot as support (red). Axis divisor maps ETF-axis strikes onto the perp chart axis (crypto = 1).
- Link to Market Structure for the same symbol.
- Evidence: SIG-24; DS initial-state struct; vectors SIG-V-optcard, SIG-V-optcard-usd
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-22. [SIG-NEWS-1] Related news list
- Five headlines for the asset (slug + aliases), refreshed every 10 min; Vietnamese title when available; raw article URL opened in a new tab; meta "<source> · <dd/MM/yy HH:mm>" (vi-VN); HTML-escaped. Empty and error states; a final "search more news" link.
- Evidence: CE1457-1496; DSR news shape; DOMS news anchors
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-23. [SIG-WL-1] Watchlist model and URL rules
- Local storage `signals-watchlist-v1` = `{order: [slug…]}` (legacy `pinned` ignored). Load order: `?wl=` JSON array (filtered to known slugs, mirrored to storage) → storage → empty default.
- Universe of 1 129 symbols in five categories: perp/commodity/index (10), VN futures (1), Binance spot (347), VN stocks (209), US stocks (562). Slug → URL: US `/us?sym=<label>`; VN stock `/stock/<slug>`; spot `/spot/<label lower>`; others `<folder>/<slug>`.
- Every save reports `{__ttNav, sym, wl}` to the hub.
- Evidence: SIG-4 (universe), CE1657-1700; DS watchlist-add-remove (storage {"order":["btc"]} → {"order":[]})
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-24. [SIG-WL-2] Watchlist pills
- One pill per slug (current symbol highlighted); desktop drag-and-drop reorder (insert before the drop target); "+ Add <SYM>" button when the current symbol is not in the list; a "+" button opens the picker anchored to itself; hover/touch prefetches the target page.
- Mobile inline ×: first tap arms removal (stored in session storage `wl:rmArmed` with a 5 s TTL, red ×, visual reset after 2.5 s) and lets the pill navigate; a second tap on the armed × removes without navigating.
- Evidence: CE1724-1866; listeners SL .wl-add, .wl-quick-add; shots sig-08-wl-added
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-25. [SIG-WL-3] Watchlist manager / add picker
- Fixed panel (moved to body), width up to 440 px: current list rows (⠿ handle with pointer-event drag reorder, label link, × remove), then search box, then category tabs (only categories with candidates; default = current page's category) and the candidate list; typing searches all categories by slug/label substring. Clicking a candidate adds it and navigates to it.
- Empty texts for "no match" and "everything already added".
- Placement: under the anchor (8 px gutter, 6 px gap, max 420 px tall), opens upwards when there is more room above; repositions on resize/scroll; closes on outside pointerdown/click and Esc (focus returns to the trigger).
- Evidence: CE1868-2066; DS watchlist-picker (tabs Perp 10 · VN futures 1 · Spot 347 · VN stocks 209 · US 562; search "eth"; Esc closes); vectors SIG-V-wl-tabs
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-26. [SIG-LAYOUT-1] Resizable layout persisted per browser
- Drag handles: sidebar width (200–700 px, default 320) → `sb:layout-sidebar-w`; trade panel height (80–800 px) → `sb:panel-h-px`; 1H vs lower charts split (30–78 %, default 60) → `sb:layout-main-h`; 4H vs 1D split (20–80 %, default 50) → `sb:layout-sub-l`. Saved on mouse-up, applied on load (clamped). Handles hidden ≤ 768 px.
- Evidence: CE1498-1605; DS resize-handles (440 / 220 stored); vectors SIG-V-layout
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-27. [SIG-RISK-1] Risk note modal
- The header warning button opens a modal (×, backdrop click and Esc close) explaining that signals are automated from multi-timeframe price action, how to use them (trade with the timeframe majority, check fundamentals, check market structure, size positions by context, stop beyond the opposite swing, take profit at structure), and a no-advice disclaimer. BackComTrader writes its own text.
- Evidence: SIG-26; DS risk-modal (opened, 2 004 chars, closed); listeners SL #risk-info-btn, #risk-modal-x, #risk-modal-bg
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-28. [SIG-KEEP-1] Pause and resume
- Hub hide (keep-alive bus) → close the WebSocket and stop news and clock timers; card polls stop. Resume → reconnect, restart timers, refetch news and the bundle immediately, restart the 15-min loop. Standalone tab: the same on `visibilitychange` for the card polls.
- Evidence: SIG-2, CE1630-1650, SIG-22/24/25
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-29. [SIG-THEME-1] Theme
- Dark/light from the hub (`?hubtheme=` at load and a live message); canvas charts re-read CSS tokens; card canvases redraw. Dark tokens: bg #0e1116, panel #161b22, panel2 #1c2230, border #283041, text #e6e6e6, muted #8b95a5. BackComTrader maps to its own gold-on-near-black tokens.
- Evidence: SIG-12, CE60-65; sig_styles.css :root
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-30. [SIG-RESP-1] Asset page responsive rules (≤ 768 px)
- One column, page scrolls: header 40 px (daily change hidden, actions as icons), watchlist as a flat horizontally-scrolling chip strip with the manager button pinned left (active chip = 2 px green left border), 1H chart 44 vh (min 260 px), trade panel (auto height, body max 60 vh), then the sidebar sections at full width, then the footer. Resize handles hidden; inputs 16 px to avoid iOS zoom.
- Evidence: sig_styles.css @media (max-width: 768px); MOB asset (header 40, chart 371 at y 85, panel y 456, sidebar y 564, doc 2 434 px); shots mob-sig-asset-*
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-31. [SIG-IND-1] Per-pane indicator manager (present but hidden in the single-chart view) *(reference-only / optional)*
- Ten types: EMA 20, SMA 50, WMA 20, Bollinger 20/2, VWAP (daily UTC reset), Donchian 20 (with midline) on the price pane; RSI 14 (70/30 lines), MACD 12/26/9 (histogram coloured by sign), ATR 14, Stochastic 14/3/3 (80/20 lines) in sub-panes. EMA seeded with the SMA of the first `period` values; RSI and ATR use Wilder smoothing; MACD signal seeded with an SMA.
- Stored per symbol and TF in `sb:indicators:<SYM>:<TF>`; edit colour, opacity (30–100 %), width 1–4, parameters (clamped to min/max); sub-panes renumbered after removal.
- The entry button is hidden by CSS; BackComTrader's chart tool already covers indicators, so this is optional.
- Evidence: CE170-866; DS indicator-modal-dormant (display none; EMA 20 added → stored → removed)
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-32. [SIG-OVL-1] Dormant chart overlays on the asset page (liquidation heatmap, depth map, OFI, OI delta, CVD, AVI) *(reference-only / optional)*
- Six toggle buttons and their modules exist but are hidden with `display: none !important`. Their working versions live on the Market Structure page (MS-*).
- Evidence: SIG-15..SIG-20; sig_styles.css (.lh-toggle … display:none); listeners SL #lh-toggle … #avi-toggle
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

### HUB-signal-structure-33. [SIG-ALERT-1] Signal alerts are managed in the hub notification centre (Web Push)
- Per-asset signal alerts (with an "only with the trend" option and "repeat until seen") are configured in the hub's notification modal and delivered by a server push engine (AUTH-21…AUTH-26). The asset page itself has no alert control.
- BackComTrader: needs its own push server and alert engine (DELTA chart item 1).
- Evidence: AUTH-21, AUTH-22, AUTH-23, AUTH-24 in ../../turtle-apps-auth/LEDGER.md; DOMS (no alert control on the page)
- REA review evidence: SI `ev_ca352b47ef56…`, SB `ev_cb0462fb1b9d…`, SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`

## Signal tab — board (all assets)

### HUB-signal-structure-34. [BOARD-1] Board layout and sections
- Title + subtitle, header links (notifications, big tape, perp radar, Market Structure), risk note, a search box, then tables: (1) perp crypto + VN futures + commodities + indices (11 rows), (2) VN stocks top liquidity (205), (3) Binance spot coins D1 (324), (4) US S&P 500 + ETF (562), (5) "Vietnamese exchanges — coming soon"; disclaimer footer.
- Evidence: DS board-index-via-back (text, controls); src/signal-board.html; shots sig-12-board, desk-sig-board
- REA review evidence: SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`, SI `ev_ca352b47ef56…`

### HUB-signal-structure-35. [BOARD-2] Perp/commodity table row
- Columns: symbol (+ long name), side badge LONG/SHORT/FLAT, price (live), entry, stop (`ns`), unrealized PnL "% (R)" (flat → "—"), "R of the previous trade", 1H/4H/1D regime glyphs (↑ ↓ → —), multi-TF label, sparkline.
- Price format: ≥ 1 000 → integer with grouping; ≥ 1 → ≤ 2 decimals; else 4 decimals. Unrealized as SIG-PANEL-2 (HUB-signal-structure-14) using bundle price. Previous-trade R = from the last two signals (entry g[-2], exit g[-1], 1R = |entry − g[-2].x|).
- Order fixed: BTC, GOLD, WTI, VN30F1M, SP500, ETH, SOL, HYPE, SILVER, US100, JP225.
- Evidence: BD6, BD29-93; DS board text (BTC SHORT 59,713 · 60,050 · 61,495 · +0.56% (+0.23R) · −0.15R); vectors BOARD-V-price, BOARD-V-lastR, SIG-V-openpos-2/3
- REA review evidence: SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`, SI `ev_ca352b47ef56…`

### HUB-signal-structure-36. [BOARD-3] VN30 futures adapter
- A separate payload is mapped to the same row shape: side from state display, entry, stop = original stop else exit stop, price = last close, signals with original stops, confluence, regimes by name (up/down/sideways/neutral/unavailable → codes), sparklines built from daily closes (7, 30, 365 downsampled to 52).
- Evidence: BD105-143; DSR derivative shape/sample (params, state)
- REA review evidence: SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`, SI `ev_ca352b47ef56…`

### HUB-signal-structure-37. [BOARD-4] Stock / US / spot table rows
- Columns: symbol + name, state badge, price (≥ 1 → 2 dec; ≥ 0.01 → 4; ≥ 0.0001 → 6; else 8), entry and stop only when long (flat hides the raw short levels), unrealized only when long, last long trade R, D1/W1 regime glyphs (unavailable "·"), label coloured by keywords (up/down/sideways), sparkline. Search haystack = symbol + name + industry.
- Evidence: BD315-389, BD391-505; vectors BOARD-V-rowprice, BOARD-V-confcolor
- REA review evidence: SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`, SI `ev_ca352b47ef56…`

### HUB-signal-structure-38. [BOARD-5] Sparklines and their range selector
- 72 × 24 SVG polyline (2 px padding, stroke 1.5), green if last ≥ first else red; range select 7D / 30D / 1Y in every table header, kept in sync, re-renders all tables.
- Evidence: BD145-175, BD509-523; vectors BOARD-V-spark
- REA review evidence: SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`, SI `ev_ca352b47ef56…`

### HUB-signal-structure-39. [BOARD-6] Collapsed tables and "show more"
- Each table shows 5 rows with "show N more ↓" / "collapse ↑"; expanded state per table in session storage `sb:home:expand`.
- Evidence: BD95-100, BD172-195; DS board controls (coin-expand … us-stock-expand)
- REA review evidence: SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`, SI `ev_ca352b47ef56…`

### HUB-signal-structure-40. [BOARD-7] Search across tables
- Non-empty query expands every table, hides the show-more buttons and hides rows whose haystack lacks the query; clearing restores collapsed views.
- Evidence: BD535-594
- REA review evidence: SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`, SI `ev_ca352b47ef56…`

### HUB-signal-structure-41. [BOARD-8] Column sort and restored scroll
- Header click sorts ascending, then descending (sparkline column excluded); numeric value extracted from the cell text; empty cells always last. Sort per table and scroll position saved in session storage (`sb:home:sort`, `sb:home:scroll`) and re-applied when rows arrive.
- Evidence: BD596-662
- REA review evidence: SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`, SI `ev_ca352b47ef56…`

### HUB-signal-structure-42. [BOARD-9] Board live prices and refresh
- Hyperliquid trades WebSocket for the 11 perp coins updates the price cell (up/down flash) and the unrealized PnL cell. Bundle refresh at each 15-min boundary + 5 s; retry every 6 s until the first bundle loads; reconnect back-off 1 s → 30 s.
- Evidence: BD196-305; DSR sockets (board HL subscriptions)
- REA review evidence: SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`, SI `ev_ca352b47ef56…`

### HUB-signal-structure-43. [BOARD-10] Star column toggles the shared watchlist
- ☆/★ before each symbol adds/removes the slug in `signals-watchlist-v1` (capture-phase click, does not open the row).
- Evidence: board_inline_10.js
- REA review evidence: SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`, SI `ev_ca352b47ef56…`

### HUB-signal-structure-44. [BOARD-11] Row navigation
- Row click → asset page (perp: `chart/<slug>`, futures: `/derivative/vn30f1m`, VN stock: `stock/<slug>`, US: `us?sym=`, spot: `spot/<slug>`), with prefetch on hover/touch.
- Evidence: BD172-195, BD375-505
- REA review evidence: SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`, SI `ev_ca352b47ef56…`

### HUB-signal-structure-45. [BOARD-12] Board responsive behaviour
- ≤ 768 px: tables keep their columns and scroll horizontally (perp table ≈ 820 px wide in a 390 px viewport); search full width; range selector hidden.
- Evidence: MOB board/boardCols; shots mob-sig-board-*
- REA review evidence: SA `ev_c313624f468f…`, SH `ev_e036327862ea…`, SC `ev_6b1de83819b7…`, SI `ev_ca352b47ef56…`

## Market Structure tab

### HUB-signal-structure-46. [MS-HUB-1] Bottom tab "Market Structure" and state relay to the hub
- Clicking the tab sets hub key `structure`, path `/gex`; the frame loads `/gex/?sym=<SYM>&tf=<TF>`. After boot the page rewrites its URL to `?sym&tf` (+ `uiv2` when present) on every change, dropping one-shot params.
- Every setting change posts `{__ttNav, tabKey: 'structure', sym, tf, gexAxis, gexLayers, gexStore: all gex_* keys}` to the hub so a killed PWA restores them; the hub replays them as `?sym&tf&axis&layers&gexstore`.
- Keep-alive and pausable: hub message `tt-vis` false/true and `visibilitychange` pause/resume (MS-TIMERS-1 (HUB-signal-structure-81)).
- Evidence: DM tabbar-click-structure; MO timeline; MS1660-1670; AUTH-30, AUTH-31, AUTH-42
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-47. [MS-UI-1] Header: command bar, status bar, metric bar
- Command bar: brand (icon + "Market Structure"), symbol dropdown, timeframe dropdown, price-axis button (stocks only), guide button, layer buttons grouped "order flow" [Footprint, CVD, Big Tape] | "order book" [OB Spot, OB Perp] | (desktop line break) "liquidity" [Liq ▾ menu]. Active buttons have the `on` style; separators "|".
- Status bar: Big Tape threshold slider with label, imbalance slider (only with the Imb lens), view toggles "GEX lv", "Vol", "GEX History" (+ history range dropdown when on).
- Metric bar: badges + stats (MS-GEX-2 (HUB-signal-structure-54)), right-aligned, wraps.
- Dropdowns are custom lists (not native selects); they close on outside click.
- Evidence: DOMM; DM layout-metrics-desktop (header 128 px); shots ms-01-loaded; listeners ML #symDD, #tfDD, #layers, #viewToggles
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-48. [MS-SYM-1] Symbols and the TradFi proxy mapping
- BTC, ETH, SOL (crypto options) and SPY, QQQ, GLD, SLV, USO (US-listed options). Default BTC; `?sym` wins over `gex_sym` storage; unknown → BTC. Switching symbol: per-symbol tape/imbalance thresholds reload, full boot (MS-BOOT-1 (HUB-signal-structure-82)).
- TradFi candles and tape use Hyperliquid perps as proxies: SPY→S&P 500 perp, QQQ→Nasdaq-100 perp, GLD→gold, SLV→silver, USO→WTI; liquidation zones exist for all five, HL-only layers are excluded.
- Layer availability: Papertrade BTC/ETH only; stocks allow tape, CVD, footprint, OB (single book), Liq Flow and Liq Zones.
- Evidence: MS2-19; DM sym-eth, sym-spy-axis, sym-gld; DM2 sym-sol-qqq-slv-uso
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-49. [MS-TF-1] Timeframes
- 1m, 5m, 15m, 30m, 1h, 4h, 1d; default 15m; `?tf` wins over `gex_tf`. A TF switch only reloads candles, liquidation volume, and (if on) footprint and CVD; everything symbol-keyed stays, then the view resets to the newest bars.
- Evidence: MS71-73, MS1696-1707; DM tf-1h, tf-back-15m
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-50. [MS-CANDLE-1] Candle history window and lazy loading
- Source: Hyperliquid candle snapshots. Full window = 30 days capped to 500…5 000 bars (`max(500, min(5000, ceil(2 592 000 / tfSec)))`); first request min(full, 1 500) bars; older chunks of ≤ 1 500 load when the visible left edge comes within 30 bars of the loaded start, until the window or venue history ends (a short reply < 90 % / < 50 % marks it done).
- Up to 3 attempts per load (0.5 s, 1 s back-off); results discarded when the symbol/TF changed meanwhile.
- Initial view: last 120 bars by time; "Fit" re-enables auto-scale on both panes and resets the view.
- Evidence: MS132-235; DM tf-1h; vectors MS-V-candle-window
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-51. [MS-CANDLE-2] Live candle and gap healing
- WebSocket: subscribe the candle channel for the coin/TF and mid prices (including the TradFi dex); mids nudge the forming bar's close/high/low between candle messages (skipped once the bar period has elapsed); candle messages replace the forming bar; heavy overlay redraws at most every 1.2 s; ping every 30 s; reconnect after 3 s unless hidden.
- REST correction: last 2 bars every 15 s.
- Gap guard: an incoming bar more than 1.5 bar periods after the last bar is not appended; a full refetch (up to 5 tries, 0.6 s × n back-off) heals the hole; after a successful refetch within 30 s the bar is let through (real session gap).
- Evidence: MS163-285; DMR sockets (allMids, candle subscriptions)
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-52. [MS-CD-1] Bar-close countdown badge
- Under the last-price label on the right scale; font = clamp(9, 13, round(axisWidth / 6)) px; min width ≈ axis width − 6; format < 60 s "0:ss", < 1 h "m:ss", < 24 h "Hh Mm", else "Dd Hh"; colour by candle direction; fades near the crosshair. No market-hours gate (24/7 proxies).
- Evidence: MS286-305; shots nav-Market_Structure.png ("8:02"); vectors MS-V-countdown
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-53. [MS-GEX-1] Options snapshot (GEX) data model, polling and error states
- Snapshot fields: spot, net GEX, 0DTE GEX, call GEX, put GEX, notional, P/C ratio, vanna, charm, regime (positive/negative), signal code, gamma flip, max pain, pin risk, ATM IV, expected move 1σ/2σ and their up/down prices, touch horizon (h), nearest expiry, levels[12] {strike, gex, side, rel, call_oi, put_oi, dist, touch_prob}, profile[] {strike, gex}, net dollar[] {price, buy, sell, net}, bucket, HVL, publish time; stock extras: asof, spot_close, spot_src.
- Poll every 45 s (source publishes ~60 s). Errors: 403/429 → "reloading (rate limit)" + one retry after 10 s; network → "reconnecting" + retry 4 s; else retries at 0.5/1.5/4 s then "no data for <SYM>" (404) or "server error (HTTP n)". Footer "updated HH:mm:ss".
- Evidence: MS1605-1634; DMR gex today shapes (BTC, SPY); MC observed group gex today (11 requests)
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-54. [MS-GEX-2] Metric bar: live flip badge, regime badge and 14 stats
- Live spot = forming candle close (falls back to snapshot spot). Live regime = spot ≥ flip ? positive : negative. Badge 1: "▲ above flip" (green) / "▼ below flip" (red) with a tooltip explaining long-gamma (mean-revert) vs short-gamma (trend/gap) and a ⚡ flag when it differs from the snapshot regime.
- Badge 2: signal code + "@live" (crypto always; stocks when re-priced live) or "@close", coloured by the snapshot regime.
- Stats: Spot (+ "close x" for stocks when drift ≥ 0.05 %), Net GEX, 0DTE, Call GEX (green), Put GEX (red), P/C, Flip (amber), Max Pain (purple), Pin %, ATM IV %, 1σ "±x", Vanna, Charm (signed colours). USD format ≥1e9 "x.xxB", ≥1e6 "x.xM", ≥1e3 "xk".
- Rebuild the toggles row only when its markup changes (keeps an open dropdown alive).
- Evidence: MS1382-1424; DM initial-state, sym-eth, sym-spy-axis, sym-gld (stats/badges); vectors MS-V-liveregime
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-55. [MS-GEX-3] GEX levels on the chart with left-edge badges
- For each level: horizontal line (no axis label), width = 1 + round(3 × |gex| / max|gex|), call teal α .7 / put red α .7, badge "C|P $x". Gamma flip amber dashed width 2 "FLIP"; max pain purple dotted "MaxPain"; ±1σ (α .55) and ±2σ (α .32) grey dashed; HVL sky blue solid.
- Badges drawn on a canvas at the left edge: 14 px tall, ≥ 15 px apart (pushed down in price order, connector line when moved > 2 px), text dark if colour luminance (0.299R + 0.587G + 0.114B) > 150 else white; hidden outside the pane.
- Toggle "GEX lv" (`gex_showlv`, default on).
- Evidence: MS306-335, MS647-670; DM2 view-toggles (gex_showlv "0"); shots ms-01-loaded, ms2-gexlv-off; vectors MS-V-levelwidth, MS-V-badgetext
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-56. [MS-GEX-4] Option-gamma VPVR at the left edge
- For each profile strike with gex ≠ 0: a 3 px bar at the strike's y, width = min(110, 15 % of chart width) × |gex| / max|gex|, teal α .42 (≥ 0) / red α .42. Toggle "Vol" (`gex_showvpvr`, default on).
- Evidence: MS527-536; DM2 view-toggles (gex_showvpvr "0")
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-57. [MS-GEX-5] GEX profile panel
- Strikes with gex ≠ 0 inside [0.5 × live spot, 1.6 × live spot], highest on top; diverging bars from the centre line (width 50 % × |gex| / max), call colour right, put colour left; the first strike ≤ live spot is the "spot" row, and the list auto-scrolls to keep it centred when it changes. Header shows "net $x". Legend: call γ (resistance), put γ (support).
- Evidence: MS1430-1451; DM initial-state (profile rows, spot row); vectors MS-V-profileband
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-58. [MS-GEX-6] Strike profile table
- Levels sorted by touch probability (desc). Columns: strike (coloured by side), $GEX, call OI, put OI ("·" for 0), distance % from live spot (2 dec, sign), touch % (green > 60, amber > 30, grey). Header shows the touch horizon "~Nh" (or "~Nd" ≥ 24 h).
- Evidence: MS1452-1462, MS1420-1423; DM initial-state touch rows; vectors MS-V-dist, MS-V-touchcolor, MS-V-horizon
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-59. [MS-GEX-7] Net dollar flow panel
- Price buckets of net taker dollars (buy − sell), highest price on top, diverging bars like MS-GEX-5 (HUB-signal-structure-57), spot row + auto-scroll; "no flow data" when empty.
- Evidence: MS1463-1482
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-60. [MS-GEX-8] Level behaviour statistics
- Over the last 240 candles and the current GEX levels, tolerance = 0.08 % of spot. For each candle that reaches a level (high ≥ level − tol and low ≤ level + tol) and whose previous close is not exactly on it: approaching from below if previous close < level.
- Class: break if the close ends beyond the level; else "held after heavy flow" if taker dollars on the approach side, traded within ±tol during that bar, reach the tape floor; else fakeout if the wick pierced the level; else respect. Show the four shares and the count of tests, with a note that this describes the past only.
- Evidence: MS1354-1380, SC17-36; DM initial-state mbo (Respect 17% · held 43% · Fakeout 7% · Break 33% · 42 tests); vectors MS-V-levelbehavior
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-61. [MS-GEX-9] GEX history (walls and flip over time)
- Toggle "GEX History" (`gex_showwh`, default off) + range 24h / 3 / 7 / 30 days (`gex_whdays`, default 3, rolling N × 24 h).
- Data: one file per UTC day of snapshots [time, spot, flip, max pain, net GEX, top-12 [strike, gex]]; loaded newest → oldest one at a time, stopping at the first missing day; today (and yesterday during the first 15 min of a UTC day) fetched with a 3-minute cache key; closed days cached per symbol; retry back-off 3 → 6 → 12 → 24 → 30 s; repaint after each day.
- Chart: step lines snapped to candle times — call wall (largest positive gex) teal, put wall (most negative) red, flip amber dashed; a bar with no snapshot within 30 min before its close shows a gap; lines do not affect auto-scale.
- Change log (newest 80): strike entered/left the top list (only when the next snapshot agrees; the newest applies at once), call/put wall moves "from → to"; header "N changes · since <time>"; empty texts while recording starts.
- Evidence: MS1486-1597; DM2 view-toggles (148 changes since 29-11 09:05; 24h/7-day switches); shots ms2-gexhist-3d, ms2-gexhist-7d; vectors MS-V-wallhist
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-62. [MS-AXIS-1] TradFi price axis (real index vs ETF)
- For stocks, axis ratio = mean of the last 3 proxy closes / snapshot spot (recomputed on each candle load). Mode "real" (default, index/spot price) keeps candles and multiplies all option prices (spot, flip, max pain, σ prices, HVL, strikes, profile, net dollar, liquidation bins) by the ratio; mode "ETF" divides candles, tape and book prices by the ratio instead. Button "Axis: real price" / "Axis: ETF" (stocks only), stored `gex_axis`; switching re-scales cached data without refetching and resets the view.
- Evidence: MS12-31, MS148-160, MS1598-1603; DM sym-spy-axis (before/after); vectors MS-V-axisratio
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-63. [MS-RL-1] Request pacing for the data host
- All data requests pass a token bucket (capacity 14, refill 2 per second); user-initiated toggles may overdraw it so clicks never wait; 403/429 responses wait 10 s before the single retry, other errors retry after 0.3 s and 0.9 s.
- BackComTrader: apply the same pacing to its own API (or none if it serves pre-built files).
- Evidence: MS336-352
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-64. [MS-LAYER-1] Layer state, defaults and dispatch
- Layers: cvd, liq (zones), liqr (HL liq), liqb (liq flow), fp (footprint), book (OB spot), bookp (OB perp), tape (big tape), liqpaper. State from `?layers=` JSON → `gex_layers` → defaults (only tape on); retired keys dropped; unsupported layers forced off for stocks.
- Toggling a layer saves, re-renders the buttons, reports to the hub and runs only that layer's loaders (liq flow fans out to 3 feeds); the Liq button shows "Liq · n ▾" when n liquidity layers are on.
- Evidence: MS35-48, MS1284-1352; DM layer-* steps; DM2 liq-options (gex_layers values)
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-65. [MS-CVD-1] CVD sub-pane
- Cumulative taker delta points ($M) — 30 days at 5-minute steps, or 3 days at 1-minute steps when TF = 1m — re-bucketed to the chart TF as OHLC candles whose open is chained to the previous close; second pane, 120 px tall, values "NM"; refreshed every 60 s (cached per 5-min/1-min key).
- Evidence: MS353-401; DM layer-cvd+divergence (2 panes); vectors MS-V-cvdbucket
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-66. [MS-CVD-2] Automatic CVD/price divergence on the CVD pane
- Toggle "⤢ divergence" appears next to CVD when on (`gex_cvddiv`, default on). Confirmed pivots on the CVD close series (5 bars each side, strict). For consecutive pivot highs ≤ 60 bars apart compare price highs (max high within ±5 bars of each pivot): price higher + CVD lower → bearish (solid red), price lower + CVD higher → hidden bearish (dashed). Pivot lows likewise for bullish / hidden bullish (green). Labels Bear / H.Bear / Bull / H.Bull above/below, decluttered (min gap max(5, 4) bars per side). Recomputed when CVD or candles change.
- Evidence: MS402-478; DM layer-cvd+divergence (gex_cvddiv toggled to "0"); vectors MS-V-pivots
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-67. [MS-FP-1] Footprint layer: data, history, health
- When on, candles turn hollow grey. Today's footprint polled every 4 s (mobile at 1m: every 3rd tick); a date manifest (refreshed every 5 min or at UTC rollover) lists older days, loaded lazily one day at a time when they intersect the view. Bar = {time, price bucket → [buy, sell] in coin units, source volumes, quality}.
- Button label "Footprint · live/total" where a source is live if connected and its last trade/exchange time is within 15 s; tooltip notes late trades dropped.
- Evidence: MS999-1086, MS1089-1104; DM layer-footprint+lenses ("Footprint · 8/8"); vectors MS-V-fphealth
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-68. [MS-FP-2] Footprint rendering and lenses
- Cells span [price, price + bucket] across 94 % of the bar width (clipped to the candle's high/low except BTC/ETH). Numbers (lens "#", default on) when the bar is ≥ 46 px wide and the cell ≥ 9 px tall: sell left, buy right, POC in gold bold, the dominant side coloured when > 1.5× the other; otherwise volume-shaded cells.
- Per bar: faint gold ticks at the 70 % value area grown from the POC (add the larger neighbour, ties upward).
- Lenses (combinable, `gex_fp_lens`): Imb — bubbles where |buy − sell| × price ≥ the imbalance threshold, radius clamp(3, 26, √(usd/threshold) × 5); Stack — runs of ≥ 3 consecutive cells where one side ≥ 3× the other; Profile — visible-range volume profile at the left (max min(120, 18 % width)) with POC/VAH/VAL dashed guides; Void — bins ≤ 30 % of the profile max flanked on both sides by bins ≥ 3× heavier; Δ — per-bar delta histogram in its own sub-pane (or |Δ| "volume style", `gex_deltavol`).
- Evidence: MS860-998, MS479-499; DM layer-footprint+lenses (lens toggles, pane count); shots ms-09-fp-lenses, ms-10-fp-deltavol; vectors MS-V-valuearea, MS-V-lvn, MS-V-stack, MS-V-imb-radius
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-69. [MS-TAPE-1] Big Tape layer and list
- Boot loads the last ~3 days of large prints; the multi-week body is loaded only when the view (or the 240-bar level-behaviour window) reaches older times; bodies cached per symbol (5-minute key, up to 3 symbols). A 10 s tail poll merges new prints (dedupe by time|venue|usd).
- Chart bubbles: snapped to bar time; radius clamp(4, 30, √(usd / floor) × 6) with floor = threshold; buy green / sell red fill α .45, stroke α .9; only prints ≥ threshold.
- List (right column): last 50 prints ≥ threshold, newest first: `dd/MM`, `HH:mm`, BUY/SELL, price, $amount, venue; header "≥$x"; link to a full tape page.
- Evidence: MS1175-1257, MS573-588; DM layer-tape-off-on, tape-slider-ladder; vectors MS-V-tape-radius
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-70. [MS-TAPE-2] Money ladder sliders (tape, imbalance, liquidation flow)
- Ladder = {1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8} × 10^4…10^8 plus 1e9 (51 steps); a slider's value is the ladder index (nearest in log distance).
- Big Tape default per symbol: BTC $5M, ETH $2M, SOL/SPY/QQQ/GLD $200k, SLV/USO $100k; range default/25 … default×100; stored `gex_tapemin_<SYM>`. Imbalance default = 20 % of the tape default (`gex_imbmin_<SYM>`); Liq Flow $20k … $50M (`gex_liqmin`). Labels "Tape ≥$x", "Imb ≥$x", "Liq Flow ≥$x".
- Evidence: MS55-70, MS1745-1764; DM tape-slider-ladder, liq-menu; DM2 SOL range 0..33; vectors MS-V-ladder, MS-V-tape-labels, MS-V-liqflow-labels, MS-V-imb-default
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-71. [MS-BOOK-1] Order-book ladders (OB Spot, OB Perp)
- Aggregated L2 snapshots polled every 3 s: spot = Binance spot + Coinbase, perp = Binance perp + Hyperliquid; per-source freshness required (connected, ready, not stale, received and exchange times within the source's stale limit (15 s default), no future times > 5 s); a stale book is not drawn and the button tooltip says so, otherwise it lists the venues.
- Drawn as right-pinned horizontal bars at each price level at the plot's right edge; length ∝ size / max size among visible levels (max min(130, 18 % width)); alpha 0.18 + 0.6 × size/max (≤ 0.8); spot bid teal / ask red, perp bid blue / ask orange.
- A client-side alternative (unused by default) buckets public REST depth from Binance futures (1 000), Bybit (500) and OKX (400 × contract value) by 50/5/0.1 for BTC/ETH/SOL.
- Evidence: MS1087-1174, MS1258-1274, MS537-572, SC37-61; DM layer-ob-spot-perp (tooltips list binance_spot, coinbase / binance_perp, hl_perp); vectors MS-V-bookfresh, MS-V-depthbucket
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-72. [MS-LIQ-1] Liquidity menu
- "Liq ▾" opens a 250 px menu: "potential zones" group (Liq Zones, HL Liq, Papertrade) and "already happened" group (Liq Flow + its threshold slider), with a note that the two are different data; closes on outside click, Esc (focus back) and scroll.
- Evidence: MS1287-1306; DM liq-menu; DM2 liq-options; shots ms-15-liqmenu
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-73. [MS-LIQ-2] Liquidation zones heatmap (modelled)
- Matrix of price bins × hourly columns (long + short intensity). Only bins within ±28 % of the current price. Colour by r = √(v / max): < 0.08 none; < 0.4 blue; < 0.7 amber; else red; alpha min(0.72, 0.14 + 0.58 r); cell height ≤ 4 px.
- Consume on touch: a bin's band ends at the first candle (after the bin first held liquidity) whose high–low range contains the bin price; computed per data signature, incremental for the forming candle; the last column extends to the newest candle + 6 px.
- Evidence: MS500-506, MS671-732; DM2 liq-options (liq on); shots ms2-liq-liq; vectors MS-V-liqzone-color
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-74. [MS-LIQ-3] HL liquidation levels (empirical hourly columns)
- Each hourly column spans to the next column (last to the newest candle); bins drawn as bars of height 2–8 px by √(total/max), long orange / short violet, alpha 0.07 + 0.5 √(total/max); refreshed with a 2-minute key.
- Evidence: MS627-646, MS733-740; shots ms2-liq-liqr
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-75. [MS-LIQ-4] Liquidation flow bubbles (realized)
- Realized liquidations from several venues (+ Hyperliquid inferred) summed per (bar, price); drawn when the sum ≥ the Liq Flow threshold; radius clamp(3, 26, 3 + 6 log10(total / 20 000)); colour by dominant side (reported: long pink / short cyan; inferred-only bins swap colours, use dashed rings and lighter fill; mixed bins get an extra dashed outer ring); y clamped into the candle's range.
- Evidence: MS589-626, MS741-762; shots ms2-liq-liqb; vectors MS-V-liqflow-radius
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-76. [MS-LIQ-5] Liquidation volume histogram (always on for crypto)
- Cross-exchange liquidation volume aggregated to the chart TF, bottom 18 % of the price pane, colour by dominant side, value "$x"; refreshed every 60 s; not shown for stocks.
- Evidence: MS763-784; shots nav-Market_Structure.png (LiqVol)
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-77. [MS-LIQ-6] Papertrade layers (third-party venue) — reference only *(reference-only / optional)*
- BTC/ETH only: a venue-specific liquidation heatmap history and "house exposure" row (house long = traders' short). Data belongs to a third-party venue; not rebuilt.
- Evidence: PT1-380; DMR papertrade latest shape
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-78. [MS-REGIME-1] Regime strip (crowd gauges + verdict)
- Cells with a 0–1 position (marker clamped to 3–97 %) and colour (> 0.58 green, < 0.42 red, else grey): Funding (average; position 0.5 + clamp(±0.5, f / 0.0005 × 0.5); value f × 100 with 3 decimals; long-heavy / short-heavy / balanced), Retail L/S (crypto exchange tiers; OANDA retail book for GLD/SLV/FX), Whale L/S, COT Index (position from the long/short ratio, else net sign; value z-score σ; tag "net <state> n.nK"), Fear/Greed (v/100; class with "Extreme " shortened to "x"). L/S ratios map to position by 0.5 + clamp(±0.5, log₄(ratio) × 0.5). Tooltips list per-exchange values.
- Verdict: leans funding > 0.00005 → −1, < −0.00005 → +1, plus retail/whale/COT/F&G as SIG-POS-1 (HUB-signal-structure-20); net ≥ 2 contrarian LONG, ≤ −2 contrarian SHORT, else "crowd neutral/mixed (net ±n)" (grey). A link opens a cross-asset positioning page.
- Refresh: positioning 60 s, COT hourly key, retail book 10-minute key.
- Evidence: MS785-841; DM initial-state regime (net −1), sym-eth/spy/gld regime; vectors MS-V-regime-pos, MS-V-regime-verdict
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-79. [MS-VIEW-1] Focus mode and Fit
- Focus button (top-right of the chart) and double-click on the chart toggle a focus view: browser fullscreen on the page, or a CSS fallback where the header stays fixed and only the chart is shown; Esc leaves the fallback; the chart is resized afterwards. "Fit" resets zoom and auto-scale.
- Evidence: MS1708-1744; DM focus-fit (fullscreen true, class chart-focus-open); listeners ML #chartFullscreenBtn, #chart dblclick, #resetBtn; shots ms-20-focus
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-80. [MS-GUIDE-1] Guide modal
- Guide button opens a modal with four short sections: which venues are merged, executed volume vs resting orders, what the model layers mean (levels, touch, pin are model outputs), how to read the page; closes with ×, backdrop or Esc. BackComTrader writes its own guide.
- Evidence: DM guide (4 headings, 2 273 chars); MS1772-1775; listeners ML #helpBtn, #guideX, #guideBg
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-81. [MS-TIMERS-1] Refresh timers, pause and resume
- Timers: 1 s (book freshness, countdown); 45 s options snapshot; 15 s last two candles; 60 s (CVD, liquidation feeds, liquidation volume, HL liq, positioning, full tape if loaded, GEX history); 4 s footprint; 10 s tape tail.
- Pause (tab hidden or hub message) stops all timers, sockets and book polls. Resume: restart timers and sockets, reload the snapshot; if hidden for < 2 bar periods refresh the last 2 bars, else heal the full window; reload CVD and the tape tail.
- Evidence: MS1778-1806; MO; DMR request counts
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-82. [MS-BOOT-1] Boot order
- Crypto: snapshot, candles and all layers in one parallel burst (renderers tolerate missing pieces). Stocks: snapshot → candles → layers in series (the axis ratio needs the snapshot spot). Then reset the view, scroll to real time, final repaint, set the full-tape link, start the tape tail and the candle socket, load GEX history if on.
- Evidence: MS1671-1695
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-83. [MS-RESP-1] Market Structure responsive rules (≤ 900 px)
- The page scrolls; header wraps (6 × 8 px gaps); layer buttons and the stats row scroll horizontally without wrapping; separators hidden; main becomes one column: chart 82 dvh (min 360 px), then the GEX-profile/regime/tape column (profile and net-dollar lists 230 px, tape list 240 px, table max 280 px), then strike/level/net-dollar column. On mobile the price-axis drag-to-rescale is disabled and vertical swipes scroll the page.
- Evidence: ms_styles.css @media (max-width:900px); MS89-130; DM mobile-390 (header 166, chart 649 at y 166, columns at 816 and 1 625, doc 2 500 px); shots ms-21/22-mobile-*
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-84. [MS-THEME-1] Market Structure theme tokens
- Dark: bg #0c1117, panel #131a22, panel2 #0f151c, border #1f2a36, text #d6e0ea, muted #7d8fa3, teal #2dd4bf, call #26a69a, put #ef5350, flip #f5b301, max pain #a855f7; mono font for numbers; a light set exists. Chart colours switch with the theme. BackComTrader maps these semantic roles onto its own tokens (keep call/put green/red semantics).
- Evidence: ms_styles.css :root, html[data-theme=light]; MS108-118
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

### HUB-signal-structure-85. [MS-AI-1] Read-only context and commands for the hub assistant *(reference-only / optional)*
- The page answers assistant messages with a context snapshot (symbol, TF, spot, regime, GEX figures, walls, σ, layers, lenses, axis) and executes commands by clicking its own controls (set symbol/TF, toggle layer/lens/axis). Optional (AI is not core per DELTA).
- Evidence: MS1810-1871
- REA review evidence: MI `ev_67cdaeb23cdd…`, MB `ev_33f53ce5954f…`, MA `ev_d099f5deb52e…`, MH `ev_9dac89c59206…`, MC `ev_9d0e8d0ebd1f…`

## Gaps and limits

- The signal engine (when a LONG/SHORT flips, stops), the per-TF regime classifier and the multi-TF label texts are computed on Turtle's servers; only their outputs are visible. The VN30 futures payload exposes parameter names and state fields of a pivot/SMA/ATR breakout system but not the rule. BackComTrader must specify its own engine and label table (start from AUTH-127/AUTH-131).
- GEX, liquidation-zone model, HL empirical levels, footprint, CVD, big tape history, aggregated books, positioning and COT summaries are server products; their algorithms are not observable. DATA.md lists the public inputs and what must run on our own server.
- observe-web-session records navigation only; network evidence comes from the HARs (Playwright) and REA HAR inspection. REA's static/observed comparison matched few endpoints because most URLs are template-built; endpoints.json reconciles them by hand.
- Big JS-application evidence with full semantic graphs (≈35–50 MB) was not kept; the structure-only analyses SA/MA are.
- The asset page's indicator manager and six chart overlays are present but hidden in the current UI (SIG-IND-1, SIG-OVL-1).
