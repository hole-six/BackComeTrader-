# Chart data vs TradingView — sync audit (2026-12-03)

Owner request: *"make the chart's data synchronised like TradingView's"* + *"lowest latency possible on the chart"*.
Goal: our candles and live prices match what a trader sees on tradingview.com for the same symbol / timeframe as closely
as **legitimately** possible, and update in real time.

Ground rules we kept: TradingView's own data is licensed, so nothing here reads tradingview.com, its private endpoints or
its websockets. We use the **same underlying public exchange feeds** wherever TradingView shows them (BINANCE:BTCUSDT =
Binance's public API → must match exactly), documented public sources elsewhere, and TradingView's **official free
embeddable widget** for an exact "TradingView view" (toggle, see §5).

Verification: `node devtools/verify-chart-sync.cjs [--api=…] [--latency=20]` runs the shipped `chart-core.js` +
`chart-data.js` in Node against the live sources (crypto / session checks must match exactly, exit 1 otherwise); results
of the 2026-12-03 run are quoted below.

## 1. Symbol-by-symbol

"TV default" = the ticker TradingView's search puts first / the commonly used one (public knowledge; check the symbol
header on tradingview.com for the delay badge of your plan). "Ours" = what `/vi/tools/chart` charts for that input.

| Input | TV default | Ours (source) | Price type: TV vs ours | Match today |
|---|---|---|---|---|
| BTCUSDT | BINANCE:BTCUSDT | Binance **spot** REST klines + `stream.binance.com` kline + aggTrade | spot = spot | **Exact** OHLCV (150 closed candles × 1m/5m/1h/4h/1d/1w) |
| ETHUSDT | BINANCE:ETHUSDT | same | spot = spot | **Exact** |
| HL:BTC (perp) | HYPERLIQUID-style perps are not TV defaults | Hyperliquid candles + trades WS, labelled **"Hyperliquid perp"** | perp | Exact vs Hyperliquid's own candles |
| XAUUSD | OANDA:XAUUSD (OTC spot, OANDA quotes) | Hyperliquid **xyz:GOLD** perp (tracks a spot-gold oracle), labelled **"Hyperliquid · spot proxy"**; fallback Binance PAXGUSDT | OTC spot vs oracle-tracking perp | ±0.1 % (basis below); weekend bars removed, 17:00 NY days |
| XAGUSD | OANDA:XAGUSD | Hyperliquid xyz:SILVER, "spot proxy" | same | ±0.1–0.2 % |
| EURUSD / GBPUSD / USDJPY | FX:EURUSD, FX:GBPUSD, FX:USDJPY | Hyperliquid xyz:EUR / GBP / JPY perps (real-time, 4–5 significant digits); deep history: FX:EURUSD (Yahoo spot) | spot vs perp | ≈1 pip; TV shows 5 dp, HL prices have 5 significant figures |
| Other FX (AUDUSD…, FX:*) | FX:AUDUSD / FX_IDC:* | Yahoo `=X` spot via relay | spot = spot (different dealer pool) | ±1–3 pips; daily now 17:00 NY |
| DXY | TVC:DXY | Yahoo DX-Y.NYB (ICE US Dollar Index) via relay | index = index | Same index, **10 min late** |
| SPX / US500 | SP:SPX (cash) / CFDs such as FOREXCOM:SPXUSD | `SPX` → **M:SPX** (Yahoo ^GSPC, cash index, regular hours); `US500` → Hyperliquid xyz:SP500 perp (24 h CFD-style) | cash = cash; US500 ≈ CFD | SPX: same index values, regular session; US500: CFD-like, near-24 h |
| NDX / NAS100 | NASDAQ:NDX / CFD | `NDX` → M:NDX (Yahoo ^NDX); `NAS100` → xyz:XYZ100 perp | same pattern | same pattern |
| US30 | DJ:DJI / CFD | `US30` / `DJI` → M:DJI (Yahoo ^DJI) | cash index | same index |
| USOIL / WTI | TVC:USOIL (front futures CFD) / NYMEX:CL1! | `WTI` → xyz:CL perp; `CL=F` / `CL1!` → FUT:CL (Yahoo, NYMEX front month) | perp vs CFD/futures | perp ±0.2 %; FUT:CL = NYMEX front month, **10 min late** |
| VN-Index | HOSE:VNINDEX | VN:VNINDEX (VNDirect dchart) | index = index | closes **exact** vs VNDirect |
| VN30F1M | HNX:VN30F1M (VN30F1!) | **new** VN:VN30F1M / VN:VN30F2M (VNDirect generic front / next month) | futures = futures | same exchange data |
| HPG | HOSE:HPG | VN:HPG (VNDirect, VPS fallback) | same exchange | daily closes **exact** vs VNDirect; unit differs (below) |
| AAPL / NVDA / TSLA | NASDAQ:AAPL … | **US:AAPL** (Yahoo, exchange data) — bare `AAPL` now means the stock; the 24/7 Hyperliquid perp moved to `AAPL.P` (XYZ:AAPL) | stock = stock | daily closes **exact** vs Yahoo (= consolidated close) |

Gold basis measured 2026-12-03 11:13 UTC (verify-chart-sync): our XAUUSD 3744.95 · COMEX GC=F 3758.7 (−0.37 %, futures
contango + 10 min delay) · PAXG 3733.8 (+0.30 %) · XAUT 3731.2 (+0.37 %); a broker spot mid (Swissquote public quote)
read 3735.2 two minutes earlier (+0.07 % vs Hyperliquid's 3737.7 at that moment). So the Hyperliquid perp is the closest
free *real-time* proxy of OANDA:XAUUSD; the tokens trade at a persistent 0.3–0.4 % discount and COMEX futures at a premium.

## 2. Time, sessions and candle boundaries

| Market | TradingView | Ours before | Ours now |
|---|---|---|---|
| Crypto (Binance) | UTC days; weeks Monday 00:00 UTC; months 1st | same (Binance native klines) | same; 1m–1M are all native Binance intervals, so no local aggregation at all |
| FX / metals / CFD indices / energy (XAUUSD, EURUSD, US500, WTI… on HL) | day = 17:00 → 17:00 New York, labelled with the trading date; no weekend bars; 4h bars on the 17:00 NY grid (22/02/06… UTC in winter, 21/01/05… in summer) | UTC days from Hyperliquid, perp weekend trading shown (shaded) | 1 h bars folded on the 17:00 NY day (`CORE.sessionBucket`), DST-aware; Fri 17:00 → Sun 17:00 NY bars dropped (live ticks too); 2h–12h and custom TFs restart at the session open; weekly bars start Monday (= the Sunday 17:00 session); older days that Hyperliquid no longer serves in 1 h (~7 months) come from its UTC daily bars minus weekends |
| FX relay (FX:*) | same 17:00 NY day | Yahoo `1d` = London-midnight days | relay builds FX dailies from Yahoo 1 h bars on the 17:00 NY day (≈2 years), older days fall back to Yahoo's own dailies |
| CME / ICE futures (FUT:*, M:DXY) | exchange session (18:00 → 17:00 ET), daily close = settlement | Yahoo dailies — already session days with settlement close (checked: H/L equal the 17:00-NY fold, close = settlement) | unchanged |
| US stocks / cash indices | 09:30–16:00 ET, exchange date, 1h bars at 09:30, 10:30…, 2h/4h on the 09:30 grid; extended hours off by default | Yahoo regular session, 1h at :30; 2h/4h aggregated on the UTC grid; market-hours check ignored DST | 2h/4h/custom anchored at 09:30 NY; DST-aware session (13:30–20:00 UTC in summer) |
| VN (HOSE/HNX/UPCOM, VN30F) | 09:00–11:30, 13:00–14:45 (+ATC/put-through to 15:00) ICT, exchange date | VNDirect bars, exchange date | same bars; 2h/4h anchored at 09:00 ICT |

`marketLive()` (live dot, countdown, polling) was hard-coded to 22:00 UTC / 14:30 UTC and therefore one hour off for half
of the year; it now follows New York DST. The bar countdown follows the session grid for 2h–12h (FX, US).

## 3. Delays and live-update latency

Binance / Hyperliquid rows: measured 2026-12-03 from a browser in Vietnam (Playwright, local build, 25 s; "e2e" = source event time → next animation
frame after our callback, i.e. painted; includes clock skew, ±20 ms). Server poll numbers are the VPS's own.

| Feed | Transport | Source update interval | e2e median / p90 | Legend badge |
|---|---|---|---|---|
| Binance spot | browser → `stream.binance.com` WS: kline (pushes every ~2 s) **+ aggTrade (every trade)** | per trade | **41 / 51 ms** (1447 updates in 25 s) | Binance · trực tiếp |
| Hyperliquid (HL perps, XAUUSD/EURUSD proxies) | browser → `api.hyperliquid.xyz` WS: candle **+ trades** channel | per fill (~1 block) | **347 / 670 ms** (xyz:GOLD); BTC trades median 334 ms | Hyperliquid · spot proxy / perp · trực tiếp |
| Yahoo FX majors (relay) | server polls v7 *spark* every 2 s (one request per 20 watched symbols) → SSE | USDJPY 1–3 s, EURUSD **60 s**, 4 decimals | live site (backcomtrader.vn, 30 s): USDJPY **1.3 / 2.1 s**; EURUSD ≈17 s (Yahoo stamps EURUSD once a minute) | Yahoo FX · gần trực tiếp |
| Yahoo US stocks / cash indices (relay) | same | real-time during the session | ≈2–4 s (poll + Yahoo) — measure in session | Yahoo · trực tiếp |
| Yahoo CME / COMEX / NYMEX / ICE (relay) | same | quotes change every 2–4 s but are **10 min old** (exchange licence) | live site: 602 / 604 s | Yahoo · COMEX · trễ 10 phút |
| VNDirect (relay) | server polls the last 1-minute bar every max(2 s, 0.25 s × symbols) → SSE | VNDirect's chart feed (not measured in session yet) | poll ≤2 s + source | VNDirect · trực tiếp |

Previously relay symbols polled `/api/market/bars` every 20 s per pane (30 s for quotes). Now one EventSource per page
(`/api/market/stream?syms=…`, ≤60 symbols) carries every tick; each tick moves the forming candle in place (close / high
/ low, a new bucket opens a new candle) and a REST poll reconciles OHLCV every 60 s (20 s if the stream is down). Binance
candles move on every trade instead of every 2 s kline push; every kline push resets the bar to Binance's own values, so
closed candles still equal the REST klines exactly. Rendering is already coalesced per animation frame in
`chart-pane.js` (`onLive` → `requestAnimationFrame(flushLive)`).

The legend shows the source + delay badge and, next to it, the live lag: `41 ms`, `trễ ~2.5 s` (source time known) or
`· 1.4 s` (age of the last tick when the source does not stamp events).

Yahoo's edge caches an identical spark URL for minutes (`Cache-Control: public, max-age=300`): the first deploy saw
one frozen answer per 5 min, so each poll now carries a per-poll query value (`&_=<ms>`), which brought USDJPY from
"frozen" to 1.3 s. Node-side check of the same feeds (`verify-chart-sync --latency=30`, live relay): Binance aggTrade
31 / 39 ms, kline push 29 ms (every ~2 s), Hyperliquid trades BTC 281 / 387 ms, xyz:GOLD 284 / 538 ms.

Server side (`server/lib/market/stream.mjs`): only symbols someone is watching, only while their market is open, only while
a stream is connected; Yahoo errors / 429 double the poll interval up to 30 s; ≤4 streams per IP, ≤400 in total;
heartbeat every 20 s (nginx `proxy_read_timeout 60s`), `X-Accel-Buffering: no` so nginx does not buffer.

## 4. What still differs, and why

- **XAUUSD / XAGUSD / EURUSD…** are not OANDA's / FXCM's quotes: OANDA has no free keyless API and dealer quotes are
  not redistributable. The Hyperliquid perps are the best free *real-time* proxy (±0.1 %); the 17:00–18:00 NY daily
  metals break that OANDA shows as a gap is still traded on Hyperliquid (the 1 h bar is kept). Broker public quote
  endpoints (e.g. Swissquote's) are undocumented with no redistribution terms, so we did not use them.
- **FX volume**: TV shows tick volume for FX/CFDs; Hyperliquid volume is contracts traded on the perp; Yahoo FX has none.
- **US stocks**: Yahoo's real-time quote is the consolidated tape; TV's free plan shows Cboe One real-time and full
  NASDAQ/NYSE with the paid add-on — intraday volumes differ by venue coverage, prices agree. Extended hours: not shown
  (TV default is off as well).
- **Futures / DXY**: CME / ICE licences: Yahoo is 10 min late; TV free is also delayed for CME, real-time needs a paid
  exchange package.
- **VN prices** are in **thousand VND** (VNDirect / VN broker convention), TV shows full VND (20.1 vs 20,100). Changing
  units would break every saved drawing / alert on VN symbols, so we kept it (one-line change in the relay if wanted).
- **History depth**: Hyperliquid xyz perps exist since Dec 2025 (gold daily 347 bars); FX relay dailies on the 17:00 NY
  day go back ~2 years, older ones are London-midnight days. TV has decades.
- **EURUSD on Yahoo** updates once a minute with 4 decimals — that is why EURUSD/GBPUSD stay on Hyperliquid.

## 5. "Xem bằng TradingView" (official widget)

TradingView's free **Advanced Real-Time Chart** widget (tradingview.com/widget-docs → Charts → Advanced Chart; embed
script `s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js`, rendered in their own iframe from
tradingview-widget.com). The **TV** button in each pane's legend opens it over the pane with the mapped ticker
(`BCChartData.tvSymbol`: XAUUSD → OANDA:XAUUSD, EURUSD → FX:EURUSD, BTCUSDT → BINANCE:BTCUSDT, HPG → HOSE:HPG,
FUT:GC → COMEX:GC1!, M:DXY → TVC:DXY, SPX → SP:SPX, US500 → FOREXCOM:SPXUSD …); × returns to our chart; it follows symbol
/ timeframe changes. The attribution link "Theo dõi mọi thị trường trên TradingView" required by the widget terms is
always rendered. Widget data is whatever TradingView licenses for widgets (some exchanges are delayed or unavailable
there) — we do not read anything out of it.

## 6. Files

- `assets/js/pages/chart-core.js` — `nyOffsetSec`, DST-aware `marketLive`, `tradingDay`, `sessionStart`, `sessionBucket`,
  `aggregateSession`.
- `assets/js/pages/chart-data.js` — sources & badges (`feedOf().srcLabel`, `liveInfo`), session plans / weekend filter /
  17:00 NY days for UTC-grid feeds, Binance aggTrade and Hyperliquid trades merged into the forming candle, SSE client,
  aliases (SPX, NDX, US30, DXY, AAPL…), `tvSymbol` / `tvWidget`.
- `assets/js/pages/chart-pane.js` — legend lag indicator, session countdown for 2h–12h, TV toggle.
- `server/lib/market/session.mjs`, `stream.mjs`, `index.mjs` (FX 17:00 NY dailies), `catalog.mjs` (VN30F1M/F2M),
  `server/routes/market.mjs` (`GET /api/market/stream`).
- Tests: `server/test/market-stream.test.mjs` (recorded fixtures in `server/test/fixtures/market/`),
  `devtools/verify-chart-sync.cjs`; `verify-chart-market.cjs` (`--fake-user`) and `parity-chart.cjs` (`FAKE_USER=1`) run
  against a local build.
