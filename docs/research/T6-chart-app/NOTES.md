# T6-chart-app — research notes and implementation map

Routes: `/vi/tools/chart`, `/en/tools/chart` (query `?sym=XAUUSD&tf=1m`; `tf` accepts 1m 3m 5m 15m 30m 1h 2h 4h 6h 8h 12h 1d 3d 1w 1M,
case-insensitive for d/w; `1M` means month). Built by `src/pages/chart/chart.mjs` with `renderPage({chrome:'app'})`.

## Reference studied: app.turtletrading.vn/chart (third party, behaviour only, nothing copied)

Inspected with Playwright (`devtools/T6-inspect*.cjs`; screenshots `ref-*.png`, DOM `ref-chart-dom.html`, network `ref-network.txt`).

- Shell: `app.turtletrading.vn/chart` is a hub page that iframes `chart.turtletrading.vn/?sym=…&tf=…&hubtheme=dark`; the hub adds a
  bottom tab bar (Chart / Signal / Market Structure / …). The chart document loads `vendor/lightweight-charts-v5.2.0.standalone.production.js`,
  `lz-string` (compressing saved layouts) and a 700 KB `multi.min.js` app bundle.
- **Engine: TradingView Lightweight Charts v5.2.0** — the bundle uses `addSeries(CandlestickSeries|LineSeries|HistogramSeries, opts, paneIndex)`,
  `chart.panes()` (multi-pane indicators), `attachPrimitive` (29×: drawings are series primitives), `subscribeCrosshairMove`,
  `subscribeVisibleLogicalRangeChange` (lazy history), `takeScreenshot` (image export).
- Layout (1440): 46 px top bar [symbol button + search icon | timeframe pills 5m 15m 1h 4h 1d 1w + "1m ▾" more menu | Bố cục (layout/sync) |
  Chỉ báo | Nến (type) | Ảnh (snapshot) | … Tổng quan]; 40 px left tool rail (cursor, favourites toggle, line group, box group, fib group,
  pitchfork, text, brush, fixed volume profile, position (TP/SL), measure, magnet, hide drawings, hide indicators, hide alerts, lock, clear);
  chart with legend "● XAUUSD · 1m"; right resizable watchlist (rows: symbol, last, change %, remove) + multi-timeframe gauge widget; floating
  draggable "favourite drawing tools" bar; status: clock with time zone picker, gear (chart settings).
- Mobile (390): top bar scrolls horizontally, watchlist becomes a horizontal chip strip, the tool rail disappears, floating tool bar remains,
  bottom tab bar.
- Menus seen: timeframe menu grouped Minutes/Hours/Days/Weeks/Months with ★ favourites + custom "Thêm: n [m|h|d]"; chart types
  (Candles, Heikin Ashi, Hollow, Bars, Line, Area, Renko, P&F, Kagi, Line Break); indicator dialog with tabs + search + categories
  (trend & MA, oscillators, channels & bands, volatility, volume, structure, regime); settings dialog (Theme, Candles & colours, Scale & grid,
  Other; Reset view / Defaults / Apply-to-all-frames); watchlist manager (multiple lists, drag sort, colour flags, paste import).
- Data model (from network): candles are fetched as JSON snapshots per symbol+interval from their own backend
  (`/api/fxbars/XAUUSD/1m-recent.json`, `/api/klines/hl/…`), then live ticks over their WebSockets (`/ws/fx` sends
  `{"sym":"XAUUSD","bid","ask","mid","ts"}` ≈3/s; `/ws/crypto` sends `{"t":[["BTC",price],…]}`); crypto also uses public
  `fapi.binance.com` + `api.hyperliquid.xyz/info`. Their backend is **not** used by BackCom.
- Persistence: localStorage (`pro_btc_draw_defaults`, `pro_btc_ind_cats`, per-chart tape keys), layouts compressed with lz-string.

## Data sources chosen (public, keyless, CORS `*`, verified 2026-12-01)

| Provider | REST | Realtime | Symbols |
|---|---|---|---|
| `hyperliquid` | `POST https://api.hyperliquid.xyz/info` `{type:'candleSnapshot', req:{coin:'xyz:GOLD', interval, startTime, endTime}}` (≤5000 bars, newest first window), `{type:'metaAndAssetCtxs', dex:'xyz'}` for 24h stats (`prevDayPx`, `midPx`, `dayNtlVlm`) | `wss://api.hyperliquid.xyz/ws` `subscribe {type:'candle', coin, interval}` and `{type:'allMids', dex:'xyz'}` | XAUUSD=xyz:GOLD, XAGUSD=xyz:SILVER, WTI=xyz:CL, BRENT=xyz:BRENTOIL, COPPER, NATGAS, EURUSD=xyz:EUR, GBPUSD=xyz:GBP, USDJPY=xyz:JPY, US500=xyz:SP500, NAS100=xyz:XYZ100, JP225, KR200, US stocks (AAPL, NVDA, TSLA, MSFT, AMZN, GOOGL, META) |
| `binance` | `GET https://api.binance.com/api/v3/klines` (fallback `data-api.binance.vision`), `ticker/24hr?symbols=[…]` | `wss://stream.binance.com:9443/ws` with one batched `SUBSCRIBE` (`<sym>@kline_<iv>`, `<sym>@miniTicker`) — Binance drops sockets that send >5 msgs/s, so the hub coalesces + rate-limits | BTC, ETH, BNB, SOL, XRP, DOGE, ADA, TRX, LINK, AVAX, SUI, TON, LTC, DOT, PAXG (all /USDT) |
| `ecb` | `GET https://api.frankfurter.dev/v1/<from>..?base=AUD&symbols=USD` | none (daily) | AUDUSD, USDCAD, USDCHF, NZDUSD, EURJPY — daily closes only, so only 1D/3D/1W/1M; bars are built as open = previous close |

- Gold/FX are Hyperliquid **perpetual** prices (oracle-tracked, ~0.1 % from spot). The UI labels this: legend badge, info card note,
  status bar "Nguồn dữ liệu: Hyperliquid · xyz:GOLD". If Hyperliquid is unreachable, XAUUSD automatically falls back to
  **Binance PAXGUSDT** and the legend/status show "PAXG/USDT — Giá thay thế / Proxy price" (tested by blocking the host: `devtools/T6-fallback.cjs`).
- Timeframes a provider lacks are aggregated locally (`{ base: '2h' }` → 6h on Hyperliquid; ECB 3D/1W/1M from daily). Live updates for
  aggregated frames fold base candles into the open bucket (seeded from REST so the bucket is complete).
- Lazy history: when the visible logical range starts < 40 bars from the left edge, older bars are fetched with `endSec = first bar time`
  and prepended while keeping the view still.

## Data-adapter layer (`assets/js/pages/chart-data.js`, global `BCChartData`)

Swap a feed by registering a provider with the same interface and pointing catalog entries at it:

```js
BCChartData.registerProvider('mybackend', {
  label: 'My feed',
  intervals: { '1m': '1', '5m': '5', '1h': '60', '6h': { base: '1h' } /* aggregated */ },
  async history(ref, iv, { endSec, limit, tfSec }) { return [{ time, open, high, low, close, volume }] /* ascending, unix s */ },
  stream(ref, iv, onBar) { /* call onBar(bar) for the forming candle */ return () => {/* unsubscribe */}; },
  async quotes(refs) { return { [ref]: { last, chgPct, high, low, vol } }; },
  streamQuotes(refs, onQuote) { /* onQuote(ref, {last, chgPct?}) */ return () => {}; },
});
// then edit SYMBOLS in chart-data.js: C('XAUUSD', 'Gold / US Dollar', 'commodity', 'mybackend', 'XAUUSD', {...})
```

Public API used by `chart.js`: `getBars(sym, tf, {endSec, limit})`, `subscribeBars(sym, tf, cb)`, `getQuotes(ids)`,
`subscribeQuotes(ids, cb)`, `resolve`, `search`, `feedOf`, `supports`, `normTf`, `TF`. chart.js never talks to an exchange directly.

## Implementation map

- `assets/vendor/lightweight-charts/` — lightweight-charts **5.2.0** standalone build (same engine as the reference), `LICENSE` (Apache-2.0),
  `NOTICE` (attribution). Attribution is shown by the library's TradingView logo link (`layout.attributionLogo: true`) and the status-bar link
  "Biểu đồ dùng TradingView Lightweight Charts™" → tradingview.com.
- `chart-indicators.js` (`BCIndicators`) — SMA, EMA, Bollinger (population σ), VWAP (session/week/month anchor, UTC resets), RSI (Wilder),
  MACD (EMA fast/slow, signal EMA, 4-colour histogram), Stochastic (%K smoothing, %D), ATR (RMA/SMA/EMA/WMA), Volume (+MA, overlay or own pane),
  Heikin-Ashi transform. Oscillators get their own pane (`addSeries(..., paneIndex)`), with dashed level lines and fixed 0–100 autoscale.
- `chart-drawings.js` (`BCDrawings`) — canvas overlay on pane 0. Tools: trend, ray, horizontal, vertical, rectangle, fib retracement
  (0…1 with zones), text (dialog, double-click to edit), measure (Alt+M or Shift+drag: Δprice, %, bars, duration), long/short position
  (entry/stop/target handles, R:R). Points are `{t, p}` (unix time + price) snapped to bars, so drawings survive timeframe changes.
  Select / drag body or handles / delete (Del) / clone / colour + width toolbar / Ctrl+Z undo / magnet (snap to OHLC) / hide / lock.
  Saved per symbol in `localStorage['bc-chart:draw:<SYM>']`. A capture-phase pointer listener decides whether a gesture belongs to a drawing
  and only then stops the event before lightweight-charts sees it, so pan/zoom/crosshair keep working everywhere else.
- `chart.js` — top bar (symbol search with categories + ★ watchlist toggle, timeframe pills + full menu with ★ favourites, chart types
  candles / hollow / Heikin-Ashi / bars / line / area / baseline, indicators dialog + per-indicator settings with Inputs/Style tabs, snapshot
  menu: download PNG / copy to clipboard / open), crosshair OHLC legend with per-indicator values and eye/gear/remove, sub-pane legends,
  bar-close countdown on the price axis, "go to realtime" button, watchlist (live quotes with flash, drag reorder, remove, add), symbol info
  card, rebate CTA (top bar, side card, mobile nav) → `/{lang}/broker`, chart settings (up/down colours, grid, crosshair mode, log/% scale,
  time zone, countdown, reset layout), theme sync with the site (`html[data-theme]` + `localStorage['bc-theme']`, MutationObserver,
  storage event), fullscreen, keyboard shortcuts (`?` lists them), URL sync (`history.replaceState`), layout persistence
  (`localStorage['bc-chart:layout']`), responsive mobile layout (bottom nav, watchlist bottom sheet, horizontal tool strip, sheet dialogs).

## Checks run (devtools)

- `T6-shot.cjs` desktop 1440 / mobile 390 screenshots (`local-desktop.png`, `local-mobile.png`) vs `ref-desktop.png`, `ref-mobile.png`.
- `T6-interact.cjs` — search by typing, tf pill, typed tf (`4h`⏎), 6h aggregation alignment, 1M, all chart types, all 9 indicators
  (5 panes), settings dialog apply, removal, all drawing tools, select+move, Delete, Ctrl+Z, localStorage size, PNG download, theme toggle,
  settings (tz/log), ECB symbol forced to 1D, reload restores symbol/tf/indicators/drawings. No page errors.
- `T6-live.cjs` — live candle updates for BTCUSDT (Binance WS) and XAUUSD (Hyperliquid WS), watchlist quotes, 768/1920, mobile sheet,
  touch drawing via CDP touch events.
- `T6-fallback.cjs` — Hyperliquid blocked → XAUUSD served from PAXGUSDT with proxy labels; EN + light theme render.
