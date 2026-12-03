# DELTA — what BackComTrader's chart and library still lack vs the signed-in Turtle reference

Date 2026-12-01. Reference: `LEDGER.md` in this folder (AUTH-1…AUTH-142) plus the logged-out ledger `../turtle-apps/LEDGER.md` (#1–#77). BackCom code read for this list: `src/pages/chart/chart.mjs`, `assets/js/pages/chart.js`, `chart-core.js`, `chart-data.js`, `chart-drawings.js`, `chart-indicators.js`, `chart-pane.js`, `src/pages/library/index.mjs`, `shared.mjs`, `assets/js/pages/library.js`, `library-reader.js`. The full row-by-row inventory with file:line is `drafts/D-backcom-inventory.md` (old ledger: 67 done, 9 partial, 1 missing (the optional wiki)). Line numbers can drift because other work is still landing in those files.

Two facts frame the list:
- **No Turtle feature needs an account or a paid plan** (AUTH-1). Everything below is free and anonymous in the reference. The only paid element anywhere is the user's own LLM key for the optional AI assistant.
- Several items need a **server or a data source BackCom does not have yet**. The site is still static and the dynamic site is deferred (docs/DECISIONS.md). Those items are marked *needs backend* or *needs data*.

## Chart — ranked by user value

| # | Missing feature | Reference behaviour (ledger ids) | BackCom today (file:line) | Dependency |
|---|---|---|---|---|
| 1 | ✅ **DONE 2026-12-03 — Background price alerts**: alerts that fire when the tab is closed, plus an alert centre | Web Push with a VAPID key and a service worker. Rules live on the server per alert key and fire once; "repeat" re-sends until acknowledged. The notification modal has tabs for price, indicator (≤40), signal, liquidation, whale and event alerts, plus a per-device notification history. Alert lines are drawn from the server's rule list (AUTH-10…AUTH-26) | Local alerts only: a modal with conditions, repeat and a log (chart.js:790-823). They fire as a toast, a beep or `new Notification()` only while the page is open and streaming (chart.js:756-790). There is no service worker or PushManager anywhere in `assets/js` or `src`. **Now:** Web Push (VAPID + RFC 8291 in node:crypto, key pair generated on the server), `/sw-hub.js`, per-account rules and engine (price, indicator, signal, liquidation/whale, calendar, GEX, repeat + ack), the chart's own alerts mirrored to the server, hub rules drawn as chart lines, Telegram copy for linked users (`server/lib/hub-alerts.mjs`, `server/integrations/hub-push.mjs`, `assets/js/pages/chart-cloud.js`, `src/api/hub.md` §1) | ✅ built |
| 2 | **Real forex/gold/index feed and market-hours gating** | XAUUSD is the default symbol, served from a private tick relay. The live dot, countdown and polling follow forex-weekend, VN and US sessions (#19, #21, #24, AUTH-8) | XAUUSD falls back to the PAXGUSDT proxy (chart-data.js:58-59, 470-476). FX majors are ECB daily only. `marketLive` exists (chart-core.js:270-281) but is called only with `daily`/`crypto` (chart-pane.js:509), so weekends and sessions are ignored (chart.js:335) | needs data (own forex/metal tick source) |
| 3 | **Custom-code indicator editor (JS with Pine-like helpers)** | "Chỉ báo custom / Pine" modal with Code, "Chuyển từ Pine" and "Hướng dẫn" tabs. Includes templates, a recent list (12), drafts, a module-worker sandbox (8 s per run, 25 s first load), up to 8 code layers per pane, `pine.*` series/ta/drawing API, error lines mapped to user code, and a "Copy prompt" for converting Pine with any AI (AUTH-66…AUTH-89) | Missing. The indicator menu has no Custom entry (chart.js:929-965) | client-only |
| 4 | **Strategy overlays on the chart** (trade markers, stop/target lines, bands, signal view, status legend) and "Apply to chart" from a backtester | One strategy slot per pane. SONIC R, BOB VOLMAN and 9 Lines are computed via `/api/strat-overlay`; the browser draws lines, fills and markers. Signal view: all / last N / active. Legend shows "⚪ no pos" or the position. A Quant strategy arrives via `#strat=<base64>` (AUTH-47…AUTH-65, AUTH-7) | Only the signal markers of MA Cross, Supertrend and UT Bot (chart-indicators.js:295-312). No strategy slot, no trade geometry, no import | client-only if BackCom computes its own rules. Turtle's built-in rules are server-side and unknown |
| 5 | **Pane context menu** (right-click on the empty chart) | Add alert at the clicked price, manage alerts, lock/unlock alert drag, auto-scale, cycle scale mode, cycle crosshair, toggles for volume and indicator titles, hide indicators/drawings/alerts, clear drawings (n), clear indicators/overlays/strategy (n), copy/download that pane, sync theme to all panes, chart settings (AUTH-4) | Only a drawing context menu, when the click hits a drawing (chart-drawings.js:648-652, chart.js:1112-1118), and the watchlist menu (chart.js:663) | client-only |
| 6 | **Divergence detection** on oscillator sub-panes | Regular and hidden divergences between price pivots and RSI, MACD, Stoch, OBV and MFI, drawn on the sub-pane (AUTH-120) | Missing (no divergence code in `chart-*.js`) | client-only |
| 7 | **Macro-events band** on the price pane | High-impact economic events as a band at the bottom of the price pane, toggled in settings, default off (AUTH-124) | Missing in the chart. The site already has an economic-calendar tool (`assets/js/pages/tools-econcal.js`) whose data could feed it | client-only (reuse own calendar data) |
| 8 | ✅ **DONE 2026-12-03 — Cross-device settings sync** | Anonymous group code: Turnstile only when creating a group. Per-key last-writer-wins, gzip `g:`/`r:` values, WebSocket with poll fallback, version history and restore. Skips credentials and per-device keys (AUTH-27…AUTH-38) | Missing; everything is localStorage (`bc_chart_v1` …). **Now:** synced to the signed-in account instead of an anonymous group (every chart user is signed in): per-key last-writer-wins, version history (20 per key) + restore, 30 s poll, per-device view stripped, Khác → Cài đặt shows "Đã đồng bộ với tài khoản" (`server/integrations/hub-sync.mjs`, `assets/js/pages/chart-cloud.js`) | ✅ built |
| 9 | **MTF confluence card** (label, explanation, gauge) | 7 confluence states with exact texts (e.g. "Phân kỳ", "Đang chuyển"), a 5-zone gauge with the needle at 36·(zone−2)°, coloured chips and a LIVE dot (AUTH-127…AUTH-129; checked live, vectors OBS-V1/V2) | The panel exists, with its own EMA20/50 + RSI classification (chart.js:725-750, chart-core.js:398-412), but has no confluence label, explanation or gauge | client-only |
| 10 | **Snapshot of the whole grid**, and Safari-safe copy | Four modes: whole grid or selected pane, download or copy. A header strip with symbol · TF · time. The `ClipboardItem` is built synchronously inside the click (AUTH-3) | Active pane only (chart.js:1124-1131). The canvas is awaited before `ClipboardItem` is built, which loses the user gesture on Safari | client-only |
| 11 | **GEX gamma walls and trade-based CVD** (BTC/ETH; also SPX, NDX, gold, silver, WTI in the reference) | GEX: put/call walls, HVL, ±1σ/2σ as price lines with left labels. CVD: cumulative-delta candles in a sub-pane. "Delta (order flow)" uses the CVD bundle (AUTH-93…AUTH-95, AUTH-7) | CVD/Delta is estimated from OHLC (chart-indicators.js:369). No GEX | needs data (options chain and aggregated trades) |
| 12 | **Settings parity fixes** | Default theme for new panes; volume up/down colours; clock toggle; macro-events toggle (#32) | "Set default" saves `S.defaultTheme` (chart.js:1072) but new cells never read it (chart.js:35-39). No volume colours, clock or macro toggles | client-only |
| 13 | **Share links and view persistence** | One-shot params `inds, cs, draws, dd, favtf, chart2, wlt`; per-pane `view` persisted (#57, #59) | Only `sym, tf, wl, wlname, chrome` (chart.js:81-90). The visible range is not persisted | client-only |
| 14 | **Valuation tab** (P/E and CAPE for indices) | Shown on every symbol, with quick-switch rows (VN-Index, VN30, S&P 500, Nasdaq 100, Nikkei 225, DAX). Sub-pane with the 10-year mean ±1σ band and a percentile in the legend, e.g. "P/E · VN-Index 10.45 · phân vị 10N 1%" (AUTH-107, AUTH-108, OBS-V7) | Missing | needs data |
| 15 | ✅ **DONE 2026-12-03 — On-chain overlays** (BTC/ETH; Onchain tab) | 12 daily overlays (NUPL, MVRV percentile, flow pressure …), each rendered as its own series (AUTH-96, AUTH-97, AUTH-106) | **Now:** `server/integrations/hub-onchain.mjs` (every 6 h, Coin Metrics Community, keyless) writes `/data/hub/onchain/<btc|eth>/<metric>.json` + `index.json` with our own derived series (NUPL, MVRV, MVRV percentile vs all history, MVRV-Z, realized price, net flow, flow pressure 7D/30D, exchange balance, active addresses, hash rate + Puell for BTC). `assets/js/pages/chart-onchain.js` draws the 12 overlays (sub-panes, realized price + bands on the price pane), Onchain tab with checkboxes in the indicator menu (turning one on switches the pane to D1), "BTC/ETH only" note and quick switch elsewhere. Differences on purpose: hash rate works (no gate bug), percentile uses the full history | done |
| 16 | **Visible-range volume profile** that really uses the visible range, plus POC and 70 % value area per the reference binning | Modes, binning, POC and VA rules (AUTH-121…AUTH-123) | `VPROFILE` is labelled "visible range" but uses the last N bars, default 300 (chart-indicators.js:370) | client-only |
| 17 | **Indicator-menu tabs** Strategy / Định giá / Onchain, and the "Đang bật" (active) list per layer type | Tab bar rules and empty states (AUTH-102, AUTH-103, AUTH-109) | Tabs are Indicators / Structure / Regime / Active (chart.js:929-965) | follows #3, #4, #14, #15 |
| 18 | **Wider symbol universe** (VN stocks/indices, US stocks, CME futures, macro series) | Source chips HL · Binance · OANDA · VN · US · CME · Macro (#8, #10) | HL, Binance and ECB only (chart.js:861-862). The full prefix model in chart-core.js:201-229 is not wired | needs data |
| 19 | **SMC details check**: equal highs/lows, inversion FVGs, zone budget, premium/discount | AUTH-132…AUTH-138 | SMC exists with mitigation (chart-indicators.js:377, 411-436). Compare against SMC-3…SMC-6 before claiming parity | client-only |
| 20 | **AI assistant (BYOK)** | 10 tools; `chart_command` has 17 actions, including applying custom code (AUTH-44…AUTH-46) | Missing | optional. Only worth doing if AI is the core ask |
| 21 | **Bug report / feedback overlay** | Text, optional screenshot and contact; Turnstile (AUTH-40) | Missing | needs backend. Low value |

Not worth copying:
- The dormant liquidation, order-book and Big Tape overlays (AUTH-98…AUTH-100). They are switched off in the reference chart itself and live on its separate Market Structure page.
- The diagnostics responder (AUTH-41).
- Analytics (`tt_sid`, telemetry).
- Two reference flaws:
  - Anyone who has an 8-character sync code can read and overwrite that group's settings (AUTH-38).
  - The bug-report contact field is synced to the group store (AUTH-28).

## Library (reading hub)

Signed in, the reference reader is the same as logged out (AUTH-139). It has no saved posts, reading history, progress, comments or share buttons. BackCom's library is already ahead on reader features: progress, resume, bookmarks, highlights, notes, in-book search and the TOC drawer. What remains:

| # | Missing / differing | Reference (ids) | BackCom today | Dependency |
|---|---|---|---|---|
| L1 | **RSS feed** for articles | `/feed.xml`, RSS 2.0, `language vi` (AUTH-141) | None found in `src/pages/library` | static build |
| L2 | **Article pages indexable**, with Article JSON-LD | Posts are indexable, with Article and Organization JSON-LD (AUTH-139) | Article reader pages are emitted with `robots: noindex,follow` (index.mjs:638). Check whether this is intentional | static build |
| L3 | **Sitemap entries with hreflang** for library URLs | `/sitemap.xml` with `xhtml:link` alternates (AUTH-141) | Not verified in this pass. Check that the site sitemap lists `/vi|en/library/...` with alternates | static build |
| L4 | **"Bài nổi bật" as a ranked list** separate from the home order | Server-side, popularity-like ranking; the home list is not chronological (AUTH-140) | Editorial: pinned `catalog.featured`, else newest (index.mjs:131, 153-155). Acceptable. Add an explicit `rank` field only if a popularity list is wanted | data field |
| L5 | **Knowledge wiki / glossary** | Quartz wiki with 1 038 concepts, graph, backlinks (old #77; hub map) | Missing (optional) | content |
| L6 | **Share action** (Web Share / copy link) | None in the reference either | None | optional BackCom extra |

## Candidate future utilities (from the hub tab map in LEDGER.md)

Ranked by fit for a trader/rebate audience:
1. Bar-replay paper-trading trainer (Training).
2. In-browser strategy backtester (Quant), which would also feed chart item #4.
3. Per-asset signal dashboard (Signal).
4. Market overview heat-map/bubbles (Overview).
5. Cross-asset positioning and sentiment table (Positioning).
6. News digest with event calendar (News). BackCom already has an econ calendar.
7. Options/order-flow workstation (Market Structure). Needs data.
8. Portfolio / net-worth tracker (Tài chính).
9. Fundamental screener (Phân tích).
10. Real estate (BĐS). Out of scope.
