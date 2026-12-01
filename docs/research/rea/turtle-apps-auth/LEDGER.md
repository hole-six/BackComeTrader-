# turtle-apps-auth — reconstruction obligation ledger, signed-in pass (chart app + reading hub)

Reference (third party, behaviour only — never reuse their code/text/images, never call their backend): `https://app.turtletrading.vn/chart?sym=XAUUSD&tf=1m` (hub shell iframing `chart.turtletrading.vn`) and `https://app.turtletrading.vn/blog?hubtheme=dark` (iframing `blog.turtletrading.vn`), observed 2026-12-01 in the browser the user signed in to. Continues `../turtle-apps/LEDGER.md` (obligations #1–#77); this file adds **AUTH-1…AUTH-142**. "extends #N" refers to that ledger.

**Headline finding:** Turtle has no user account and no paid plan. Being "signed in" changes nothing that a page or request can see (AUTH-1). The features the logged-out pass missed were simply not exercised: price alerts (Web Push), anonymous device sync, the custom-code editor, strategy overlays, structure overlays and valuation are all free and anonymous. The only paid element anywhere is the user's own LLM key for the optional AI assistant.

Line refs: `L####` = `src/chart_multi.js` (same build as the logged-out E3 source), `HUB####` = `src/hub_inline_3.js`, `HS####` = `src/hub_chart` (hub HTML), `CI####` = `src/chart_index.html`, `HSW##`/`CSW##` = service workers, `RSB##` = `src/hub_replay-session-bridge.js`. Machine-readable: `endpoints.json` (42 reference endpoints + 15 live-observed requests/sockets), `test-vectors.json` (133 vectors). Builder: `node docs/research/rea/turtle-apps-auth/tools/rea-turtle-apps-auth-ledger.cjs` (regenerates `ledger-input.json`, not kept because it duplicates the evidence). Drivers in `tools/` run with `NODE_PATH=devtools/node_modules`.

REA `build-reconstruction-obligation-ledger`: evidence `ev_a84821a3b6edf3ba6a691bee319689f4aa64e213e1c1d2d0f01b206586290b31`, ledger `rol_23a288d7692de8d01597cf622e0de6feed156bcc4eaf72ad72895b2c9cc1170c` — 142 obligations (142 reviewed below + 0 derived from the evidence), 137 required, 0 verified (nothing implemented against it yet), 5 out-of-scope. Full page: `LEDGER-rea.json`.

## Evidence

| Alias | REA evidence id | File | What |
|---|---|---|---|
| EA1 | `ev_be12e5f12f352c6fef62ac21da94bb05ae980e0dd8390c3be21f30ebca7cc9dc` | rea-hub-chart-bundle.json | analyze-web-bundle of the signed-in hub chart tab (app.turtletrading.vn/chart) |
| EA2 | `ev_41964ba2b94d5e72d73229dcb6b55fb55e7fd917394e999c184d4b48ae2d8557` | rea-hub-blog-bundle.json | analyze-web-bundle of the signed-in hub reader tab (app.turtletrading.vn/blog) |
| EA3 | `ev_71bc4a196cbefa4b3e514c23b1a4643eed30cbb230bde9a0a149da20c2c601c9` | rea-chart-inspect.json | inspect-web-page of the hub chart tab with JSON/WebSocket shapes and storage key names |
| E3 | `ev_bf707a916c038f58ef4f224381604130f38d50eb9134462ac7cd9c7c92fa3053` | ../turtle-apps/chart-inspect.json | logged-out pass: inspect-web-page + script sources of chart.turtletrading.vn (multi.js; same build tag v=920afc7342 and the same 13 124 lines as the live file, saved again as src/chart_multi.js (sha256 f8849813…)) |
| EA4 | `ev_7de44ee438a4573328ded88e1bc70cda31f77152deddac2bca1505bfa7726cfb` | rea-chart-observe.json | observe-web-session on the hub chart tab (15 s) |

Supporting (Playwright over the same CDP browser, because `capture-browser-scenario` is broken in this install):

- **DA1** driver-chart-menus.json — every toolbar menu, rail flyout, indicator tab, context menu, TF menu, MTF card, tooltips
- **DA2** driver-chart-overlays.json, driver-chart-overlays2.json — strategies, GEX/CVD, valuation, custom-code editor tabs (all removed again; the pane was restored to XAUUSD 1m)
- **DA3** driver-chart-network.json, driver-chart-network2.json — requests, response samples, CORS/cache headers, WebSocket frames
- **DA4** driver-hub-tabs.json — the other hub tabs (opened in new tabs, read, closed)
- **DA5** driver-blog.json — reader structure, a post, feeds
- **DA6** recon-1.json, dom-chart-ids.json — storage keys, frames, scripts, DOM ids
- **src/** — sources saved from the live session (evidence only): chart_multi.js, chart_multi.min.js, chart_index.html, chart_inline_*.js, chart_drawing-favorites.js, chart_sw.js, hub_inline_*.js, hub_chart, hub_sw.js, hub_ui-v2.js, hub_replay-session-bridge.js, blog_home.html, blog_post.html
- **drafts/** — per-area working drafts (A alerts/sync/hub/AI, B strategy/code, C overlays/indicators/MTF/SMC, D BackCom inventory, E live observations) merged here
- **shots/** — screenshots of each state

## Signed-in session — what is (not) different, chart UI and transport observed live

### AUTH-1. [OBS-1] "Signed in" changes nothing: there is no account, so every feature below is available anonymously
- Storage seen in the signed-in session: hub `localStorage` = `th_tab`, `th_prefs_v1` (4 635 chars); chart frame = `chart2_v5` (11 892), `chart2_univ_v1` (29 022); blog frame = `tt_theme`; every frame `sessionStorage.tt_sid` (36 chars, analytics session id). No cookie is readable from script in any frame, no auth header or token is sent on any data request, and `th_sync_group` is absent (this browser is not in a sync group).
- Source check: no login/logout/account code in the hub (3 560 lines) or chart (13 124 lines); hub guide text repeats "không cần đăng nhập" for sync, wealth and bug report.
- Paid plan: none. The only "trả phí" strings are third-party LLM provider labels for the BYOK assistant (the user brings their own key).
- Therefore the logged-out ledger gaps were features that were simply not exercised, not features behind a login.
- Evidence: DA6 recon-1.json; src/hub_inline_3.js HUB1309-HUB1325, HUB2953-HUB2970; src/hub_chart HS291, HS371, HS435
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-2. [OBS-2] Desktop toolbar in the current UI (v2) and hidden cross-links
- Visible, left → right: logo, symbol box (live dot · symbol · search icon), favourite TF pills, `<tf> ▾` more menu, `Bố cục ▢ ▾`, `Chỉ báo ▾`, `Nến ▾`, `Ảnh ▾`, right-aligned `Tổng quan` (opens the Market Overview page as its own hub key `overview`).
- Present in the DOM but `display:none` in v2: `⏯ Replay` (Replay Trainer), `🛠 Build Strategy` (Quant), `🐋 Big Tape` (whale tape page), `📊 Market Structure` (GEX + order-flow page), `MTF` pill, `✏️` drawing dropdown (the rail replaces it). BackCom needs only the visible set; cross-links become links to its own tools.
- Evidence: DA1 step toolbar-hidden-buttons; shots/recon-0.png
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-3. [OBS-3] Snapshot ("Ảnh") menu: whole grid vs selected pane, download vs clipboard (extends #56)
- Four items: `Tải PNG (toàn bộ)`, `Copy ảnh (toàn bộ)`, `Tải PNG (khung chọn)`, `Copy ảnh (khung chọn)`.
- "toàn bộ" composites every pane canvas at its on-screen position inside the grid (background = grid bg, device-pixel-ratio scaled); while a pane is maximised only that pane; a single-pane layout = that pane. File name `multichart-<N>panes.png`.
- "khung chọn" = the active pane only (pane canvases incl. price/time axes); file name `<SYMBOL>-<tf>.png`.
- Every image gets a header strip prepended: height `max(44, round(0.05·h))`, background `#0e1116` with a 1 px `#161b22` rule; left text `"<SYMBOL> · <tf>  ·  dd/MM/yyyy HH:mm ICT"` (vi-VN, Asia/Ho_Chi_Minh, 24 h) in weight 600 at 45 % of the strip height, colour `#e6e6e6`; right text = site host in `#8b95a5` at 32 %; side padding 36 % of the strip height. BackCom stamps its own host.
- Copy uses `ClipboardItem({"image/png": Promise<Blob>})` built synchronously inside the click (Safari gesture rule). Toasts: "Đã copy ảnh chart"; failure "Copy lỗi: <msg>"; no Clipboard API → "Trình duyệt không hỗ trợ copy — dùng Tải PNG"; no canvas → "Không chụp được chart". Toast: fixed bottom 30 px centred, green `#178f7f` / red `#c0392b`, fades after 1 900 ms.
- The pane context menu also offers "Copy ảnh chart" / "Tải PNG" for that pane.
- Evidence: DA1 step export-menu; src/chart_multi.js L9524-L9528, L12790-L12880
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-4. [OBS-4] Pane context menu (right-click / long-press) — full item list and conditions
- Observed on XAUUSD (hub-embedded): `🔔 Thêm cảnh báo @ <price> ▲|▼` · `🔔 Quản lý cảnh báo…` · `🔓 Cho phép kéo đường cảnh báo` (or `🔒 Khóa đường cảnh báo`) · `↺ Tự co giãn scale giá` · `Scale: Normal → Logarithmic` (cycles to the next scale mode) · `Crosshair: Normal (free) → Magnet (close)` (cycles) · `Volume bars ✓` · `Tiêu đề chỉ báo ✓` (indicator legend) · `Ẩn indicator  Shift+I` · `Ẩn hình vẽ  Shift+D` · `Ẩn đường cảnh báo (vẫn nhận thông báo)  Shift+A` · `Xóa hình vẽ (<n>)` · `🗑 Xóa hết indicator/overlay/strategy (<n>)` (danger style, disabled at 0) · `Copy ảnh chart` · `Tải PNG` · `🎨 Đồng bộ theme → mọi khung` · `Cài đặt biểu đồ…`.
- When the click lands on an existing alert line the first item becomes `🔕 Xoá cảnh báo @ <price>` (danger). Alert items appear only when the chart is embedded in the hub and the symbol has an alert key (AL-1/AUTH-10, AL-4/AUTH-13). "Quản lý cảnh báo…" posts `{__ttNotif:true, tab:"price"}` to the hub, which opens the notification modal on its price tab.
- Evidence: DA1 step ctx-menu; shots/chart-ctx.png; src/chart_multi.js L12990-L13040
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-5. [OBS-5] Left drawing rail: groups, members and tooltips (extends #40)
- Rail order: cursor (`Con trỏ (Esc)`), favourites-bar toggle, | group **lines**: hline, tline (Shift locks 45°), hray, arrow, path, channel, linreg (regression + σ band), infoline (angle/Δprice/Δ%/bars), crossline, vline · group **shapes**: rect, ellipse, triangle (filled), range (price/date) · group **fib**: fib, fibext, fibfan, fibtime, fibchannel · group **patterns**: pitchfork (Andrews/Schiff/Modified in edit), elliott (1-5, 6 pts), elliottabc (4 pts), xabcd (5 pts + ratios, green = match), abcd (4 pts), hns (5 pts + neckline), gannfan (1x1…8x1), gannbox (2 pts + fib grid) · group **marks**: text, callout, pricelabel, arrowup, arrowdown, avwap · then brush, vprofile (fixed range), long (position, drag TP/SL), measure, magnet | eye (hide drawings, Shift+D), ƒ (hide indicators, Shift+I), 🔔 (hide alert lines, still notified, Shift+A), lock (alert-line drag lock; armed = locked), 🗑 clear all.
- Each group button shows the last-used member's glyph plus a ▸ flyout; tooltips come from `data-tip` (45 distinct tips captured verbatim in DA1 step `tips`).
- Evidence: DA1 steps rail-lines … rail-marks, tips; dom-chart-ids.json
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-6. [OBS-6] Indicator menu as rendered live (cross-check of IND-1/AUTH-102…IND-8/AUTH-109)
- XAUUSD tabs: Indicator · Định giá · Structure · Strategy · Đang bật (no Onchain tab for gold). Indicator tab first row `Chỉ báo custom / Pine` (tooltip "Tự viết chỉ báo, hoặc dán Pine Script để Rùa AI chuyển"), then 7 collapsed categories with counts 12 / 14 / 5 / 6 / 8 / 6 / 12 = 63 entries (exact keys and labels per category in DA1 step ind-tab-ind).
- Search returns keys, e.g. `rsi` → rsi, hurstreg; `regime` → compression, trenddet, volregime, adxregime, bullbear, supertrendreg, drawdownreg, volumereg, hmmreg; `volume` → vwma, volume, obv, vwap, volprofile, volumereg; `pivot` → pivot, pivotpoints; `phân kỳ` → none.
- Định giá (on XAUUSD, no P/E feed) lists quick-switch rows: VN-Index, VN30, S&P 500, Nasdaq 100, Nikkei 225, DAX (proxy Đức). Clicking VN-Index switched the pane to VNINDEX · 1d and added a P/E sub-pane: legend `P/E · VN-Index 10.45 · phân vị 10N 1%` (value · 10-year percentile), dashed level labelled `TB10N 15.15` (10-year mean) and the band lines (IND-7/AUTH-108).
- Structure (BTC and XAUUSD): `GEX (gamma walls)`, `CVD (subpane)` only. Strategy: SONIC R, BOB VOLMAN, 9 Lines. Đang bật empty state: "Chưa bật gì trên khung này."
- Evidence: DA1 steps ind-tabs, ind-tab-*; DA2 steps ind-search-synonyms, val-vnindex; shots/chart-ind-*.png, shots/chart3-val-vnindex.png
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-7. [OBS-7] Strategy and overlay legends as rendered live
- Strategy legend row: `<NAME> ⚪ no pos` (white dot when flat) with eye / gear / trash; only one strategy slot — adding BOB VOLMAN replaced SONIC R, and 9 Lines replaced BOB.
- SONIC R on BTC 15m drew 3 yellow EMA-band lines + a white slow EMA, SELL marker, exit label `EXIT SELL +x.xx`, a red trailing-stop step band above price and a green/red profit/risk box for the trade.
- GEX legend `GEX`: horizontal walls labelled at the left edge, e.g. `P -25.0M`, `P -19.1M` (put walls, red, thick), `HVL` (blue), `1σ` / `2σ` (dashed grey) — matches OVL-6/AUTH-95.
- CVD legend `CVD`: separate sub-pane.
- Evidence: DA2 steps strat-*; DA2b ovl-gex, ovl-cvd; shots/chart2-strat-sonic.png, shots/chart3-ovl-gex.png, shots/chart3-ovl-cvd.png
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-8. [OBS-8] Realtime and history transport observed (no auth on any call)
- Crypto (BTC, src hl): history from Turtle's static plane `GET data.signals…/api/klines/hl/BTC/<base>-recent.json` (1m, 15m, 1d seen; `Cache-Control: public, max-age=5`), tail top-up with `POST api.hyperliquid.xyz/info {"type":"candleSnapshot","req":{"coin":"BTC","interval":"15m","startTime","endTime"}}` (window 4 500 000 ms = 75 min), then `wss://api.hyperliquid.xyz/ws` `{"method":"subscribe","subscription":{"type":"candle","coin":"BTC","interval":"15m"}}`; switching TF sends `unsubscribe` for the old interval on the same socket. Server frames `{"channel":"candle","data":{t,T,s,i,o,c,h,l,v,n}}` (~157 frames in ~60 s for BTC 15m).
- Forex/gold (XAUUSD): `GET …/api/fxbars/XAUUSD/<base>-recent.json` + `wss://data.signals.turtletrading.vn/ws/fx` send `{"sub":["XAUUSD"]}`, receive `{"sym","bid","ask","mid","ts"}` ≈ 3–4 frames/s. Turtle-private relay.
- Built-in strategies: `POST chart.turtletrading.vn/api/strat-overlay` body `{"strat":"sonic","key":"BTC:15m","bars":[[tSec,o,h,l,c,v],…]}` → `{"manual":{"Entry":[{time,value},…],…}, …}`, `Cache-Control: public, max-age=300`.
- Panels: MTF `GET …/mtf/fx%3AXAUUSD?h=<floor(now/300000)>` → `{"u":ms,"src":"fx","coins":{"XAUUSD":{"rh":1,"rf":-1,"rd":-1}}}`; bundle `GET …/api/bundle.json?h=<floor(now/60000)>` → `{"u":ms,"coins":{"BTC":{"g":[{t,s,p,x}…]…}}}`; overview `…/api/overview/crypto-recent.json` (max-age 30, stale-while-revalidate).
- Overlays/valuation: `…/api/gex/btc/today.json?d=<bucket>` → `{spot, net_gex, net_gex_0dte, call_gex, put_gex, gex_notional, pc_ratio, vanna, …}` (max-age 30); `…/api/cvd/btc/bundle.json?d=<bucket>` → `{"symbol":"BTC","unit":"$M","step":300,"rows":[{t,c}…]}`; `…/api/index-pe/vnindex.json?d=<bucket>` → `{key,metric:"pe",name,source:"VCI",basis,freq:"daily",source_url,…}`; VN stock `…/api/index/VNINDEX.json`, `…/api/stock/live.json?t=…`, `…/api/stock/h1live.json?t=…` (max-age 15).
- Every response above had `Access-Control-Allow-Origin: *` and carried no user identity. BackCom must not call them (see endpoints.json); public exchange APIs (Hyperliquid, Binance) are the only reusable sources.
- Evidence: DA3 driver-chart-network.json, driver-chart-network2.json
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-9. [OBS-9] Persisted chart state keys seen after the session (extends #57)
- `chart2_v5` top-level keys observed: `tpl, tree, active, mobileN, syncTime, syncCross, syncSym, syncInt, syncDraw, cells, favTfs, customTfs, themes, defaultTheme, mtf, watchlists, activeWl, drawDefaults, indDefaults, drawingFavorites` (optional keys such as `rightw`, `tz`, `wlFlags` are written only once set). Cell keys include `sym, tf, s, view, wantTf` plus layer keys when used.
- The hub mirrors this blob inside `th_prefs_v1.chart` (SYNC-3/AUTH-29) so it survives iOS iframe storage partitioning.
- Evidence: DA2 step localStorage-chart2-cell0; DA6 recon-1.json
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

## Price alerts (chart ↔ hub ↔ Web Push)

### AUTH-10. [AL-1] Alertable symbols: chart symbol → namespaced alert key, plus the hub's acceptance filter
- `alertKey(sym)` maps a pane symbol through `classify()` to the key that exactly one server-side watcher ticks:
  - crypto (Hyperliquid-native) → upper-cased, `BN:` prefix removed, `USDT|USDC` suffix removed (`BTC`, `btcusdt`→`BTC`);
  - hip3 → `"xyz:" + SYMBOL` (`xyz:gold`→`xyz:GOLD`);
  - binance perp → `"bn:" + binancePair(sym)` (bare base gets `USDT` added: `bn:ETH`→`bn:ETHUSDT`);
  - binance spot → `"bs:" + pair` (pair kept whole: `bs:PEPEUSDT`);
  - forex → `"fx:" + SYMBOL` with non-alphanumerics removed (`fx:EUR_USD`→`fx:EURUSD`);
  - VN stock, derivative or index → `"vn:" + SYMBOL` (`vn:FPT`, `vn:VNINDEX`, `vn:VN30F1M`);
  - anything else → `null`: US stocks (`us:`), IG metals (`ig:`), macro (`m:`), CME futures (`fut:`), ratios (`r:`), empty.
- How a bare crypto symbol routes depends on the Hyperliquid roster. Before it loads (`hlReady()` false), bare symbols stay HL-native. Once it loads, a base that HL does not list but Binance does becomes `bn:`/`bs:` (`L534-L540`). So the same symbol can produce a different key before and after the universe arrives.
- `null` hides every alert item in the chart's context menu. The menu also needs `inHub()` (`window.self !== window.top`, and a cross-origin access error counts as true).
- The hub runs a coarse second filter, `_alertKeyOk(k)`: `/^(BTC|ETH|SOL|HYPE)$/` or `/^(xyz|bn|bs|vn|fx):/`. **Mismatch:** an HL-native coin other than those four (for example `DOGE`, `kPEPE`) gets a non-null chart key, so the "add" menu item shows, but the hub answers `{__ttAlertResult, ok:false, reason:"unsupported"}`. The chart then shows "Mã này chưa hỗ trợ cảnh báo". A rebuild should use one shared allow-list on both sides.
- The hub modal's own price tab offers only `CRYPTO_SYMS` (10 entries): `BTC ETH SOL HYPE xyz:GOLD xyz:CL xyz:SP500 xyz:SILVER xyz:XYZ100 xyz:JP225` (`HUB2167-HUB2172`).
- Vectors: V-AL-KEY-1..14, V-AL-OK-1..7.
- Evidence: L516-L558, L559, HUB2827-HUB2836, HUB2921-HUB2922, HUB2167-HUB2172
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-11. [AL-2] Server-truth rule cache and alert price-line rendering on the chart
- The chart keeps no rules of its own. It holds `ctrl._alertsByKey[key] = [{id, level:+level, dir, note||"", rule_key||""}]`, which only the hub fills (`_onAlertList`). Nothing is persisted on the chart side.
- `renderAlerts()` runs on every `_updateLastLine` (data update, style change, TF change):
  - it returns early if there is no series or a drag is in progress (`_dAlert`);
  - the first render of a key not yet in the cache calls `_reqAlerts(key)`;
  - it is signature-guarded: `sig = key|hidden|id:level:dir:note,...`, and lines are rebuilt only when the sig or the series object changes.
- Each rule becomes an LWC price line: `{price:+level, color:"#f5a623", lineWidth:1, lineStyle:2 (dashed), axisLabelVisible:true, title:"🔔 " + ("▲" if dir==="above" else "▼") + (note ? " " + note.slice(0,24) : "")}`. The line also carries `_alertId` and `_alertLevel`.
- `cell.alertsHidden` removes the lines from display only; the rules keep firing.
- `_reqAlerts(key)` does nothing outside an iframe. It is deduplicated per key for 4000 ms (`_alertReq[key]` timestamp) and posts `{__ttAlertsReq:true, key}` to `https://app.turtletrading.vn`.
- On `{__ttAlerts:true, key, list}`, the chart clears the pending-add timer, replaces the cache entry, resets `_alertSig` on every pane whose `alertKey(sym) === key`, and re-renders those panes.
- Evidence: L5401-L5435, L12884-L12895, L8882-L8887
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-12. [AL-3] Alert price formatting
- `fmtAlertPrice(v, pane)`:
  - `prec = pricePrec(pane.last ?? v, pane.src, isCrossPair(pane.sym))`;
  - output is `(+v).toLocaleString("en-US", {minimumFractionDigits:prec, maximumFractionDigits:prec})`.
- `pricePrec` decimals:
  - forex: 2 if |v| ≥ 1000, 3 if ≥ 50, otherwise 5;
  - cross pair: 5 if ≥ 0.01, otherwise 8;
  - everything else: 2 if ≥ 1000, 3 if ≥ 1, 5 if ≥ 0.01, otherwise 8.
- `isCrossPair` = a `bs:` symbol whose quote is not `USDT|USDC|FDUSD|TUSD|DAI`.
- Used in the context-menu labels. The hub's rule list uses plain `toLocaleString("en-US")` with no fixed precision (`HUB2563`).
- Vectors: V-AL-FMT-1..7.
- Evidence: L250, L255-L263, L560-L563
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-13. [AL-4] Chart context menu alert items (only inside the hub, only for a non-null key)
- Inserted after the drawing items, in this order:
  1. if a line is within 6 px of the click (`_alertHit`; skipped when hidden): "🔕 Xoá cảnh báo @ <fmt level>" (danger) → `delPriceAlert`;
  2. if `series.coordinateToPrice(y)` is finite and > 0: "🔔 Thêm cảnh báo @ <fmt price>" followed by " ▲" or " ▼". The direction is derived as `price < pane.last ? "below" : "above"` (above when `last` is null). Click → `addPriceAlert(pane, price, dir)`;
  3. "🔔 Quản lý cảnh báo…" → posts `{__ttNotif:true, tab:"price"}` to the hub, which opens the notification modal on the Giá tab;
  4. lock toggle: label "🔓 Cho phép kéo đường cảnh báo" while locked (`alertsLocked !== false`), "🔒 Khóa đường cảnh báo" while unlocked;
  5. a separator.
- The general section always has "🔔 Hiện đường cảnh báo" or "🔔 Ẩn đường cảnh báo (vẫn nhận thông báo)", shortcut label `Shift+A`, even outside the hub.
- Evidence: L12996-L13011, L13025, L12915-L12924
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-14. [AL-5] Add and delete flows from the chart, the 4 s hub-timeout toast, result toasts
- **Add** (`addPriceAlert`):
  - null key → toast "Chưa hỗ trợ cảnh báo cho mã này" (error); `price ≤ 0` → "Giá không hợp lệ";
  - then `window.prompt("Ghi chú cảnh báo (có thể để trống):", "")`. Cancel aborts; otherwise the note is trimmed and cut to 160 chars;
  - posts `{__ttAlert:true, key, level:+price, dir, note, sym: dispSym(pane.sym)}` and toasts "Đang đặt cảnh báo…";
  - arms a 4000 ms timer that toasts "Hub không phản hồi — đóng hẳn rồi mở lại app Turtle Hub để cập nhật" (error). An incoming `__ttAlertResult` or `__ttAlerts` clears the timer.
- **Result** `{__ttAlertResult:true, ok, reason}`:
  - ok → "Đã đặt cảnh báo 🔔";
  - `reason:"denied"` → "Chưa cấp quyền thông báo"; `"unsupported"` → "Mã này chưa hỗ trợ cảnh báo"; anything else (`"error"`, `"noop"`) → "Không đặt được cảnh báo".
  - The same toasts follow a drag-edit result (the edit flow has no "updated" wording).
- **Delete** (`delPriceAlert`): posts `{__ttAlertDel:true, key, id}` and toasts "Đang xoá cảnh báo…". There is no timeout and no result message. The hub answers only with a refreshed `__ttAlerts` list, and only if the id existed.
- Evidence: L12896-L12913, L8893-L8897, HUB2921-HUB2933
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-15. [AL-6] Drag an alert line to re-price it
- Draggable only when all of these hold: inside the hub; `cell.alertsLocked === false` (**default is locked**, because `undefined` counts as locked); lines not hidden; no drawing tool armed; no drawing endpoint under the pointer; left mouse button or touch.
- Hit zone: within 6 px (mouse) or 14 px (touch) of a line, and inside the main price pane only (x between the left and right price-scale widths, y within pane 0's height). Hover inside the zone sets cursor `ns-resize`.
- During the drag:
  - chart pan is locked;
  - the level follows `ctrl.snapPrice(...)`. With magnet on (or Ctrl/Meta held, which inverts it), the price snaps to the nearest O/H/L/C of the nearest bar; on non-time charts it never snaps;
  - the price line updates live; `renderAlerts` is suppressed so ticks do not snap the line back.
- On pointerup or cancel, `editPriceAlert(pane, id, level)` runs:
  - `dir = level < pane.last ? "below" : "above"`;
  - **optimistic** update of the cached rule (level and dir) so the next tick does not snap back;
  - posts `{__ttAlertEdit:true, key, id, level:+level, dir}` and toasts "Đang cập nhật cảnh báo…".
- Evidence: L8637-L8648, L8774, L8784-L8785, L8800, L12925-L12944, L12614-L12625
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-16. [AL-7] Hide and lock alert lines (per pane, persisted, synced) — extends #57
- `pane.cell.alertsHidden` (bool) and `pane.cell.alertsLocked` (absent or true = locked, false = draggable) live inside the persisted `chart2_v5` cell, so they also travel in the hub `chart2` blob and through group sync.
- Toggles:
  - Shift+A, unless a modifier is held, focus is in an input, a tool is armed, or a modal is open;
  - buttons `.alerts-eye-btn` and `.alerts-lock-btn`, in the drawing ▾ menu ("🔔 Ẩn/hiện đường cảnh báo (Shift+A)", "🔒 Khóa/mở khóa đường cảnh báo") and on the left rail (🔔, 🔒/🔓);
  - the context menu.
- Both toggles do nothing during a drag. Each one saves and repaints the button state:
  - eye: `armed` class, `aria-pressed`, tooltip "Hiện|Ẩn đường cảnh báo (vẫn nhận thông báo) (Shift+A)";
  - lock: tooltip "Mở khóa kéo đường cảnh báo" or "Khóa đường cảnh báo"; label "Đường cảnh báo đang khóa" or "Có thể kéo đường cảnh báo".
- Evidence: L5436-L5445, L12470-L12471, L12528-L12535, L12632-L12650; chart_index.html 1345-1346, 1453-1454
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-17. [AL-8] Chart ↔ hub alert postMessage protocol (complete list)
- Chart → hub. Each message is posted to the exact target `https://app.turtletrading.vn`:
  - `{__ttAlertsReq:true, key}`
  - `{__ttAlert:true, key, level:number, dir:"above"|"below", note:string≤160, sym:displaySymbol}`
  - `{__ttAlertDel:true, key, id}`
  - `{__ttAlertEdit:true, key, id, level:number, dir}`
  - `{__ttNotif:true, tab:"price"}`
- Hub → chart (replies go to `e.source` at `e.origin`):
  - `{__ttAlerts:true, key, list:[{id, level, dir, note, rule_key}]}`. The list is the server's rules filtered by `a.coin === key`; with no push subscription it is always `[]`.
  - `{__ttAlertResult:true, ok:boolean, reason?:"denied"|"unsupported"|"error"|"noop"}`
  - `{__ttAlertFiredPing:true}`, posted with target `"*"` to **every** iframe.
- Origin checks:
  - the hub accepts any `^https://[a-z0-9-]+\.turtletrading\.vn$`;
  - the chart accepts only `e.origin === "https://app.turtletrading.vn"`;
  - an add needs `typeof key === "string"` and `level > 0`; delete and edit need `id != null`, and edit also needs `level > 0`. Hub-side `dir` is forced to `"below"` only when it equals `"below"`, otherwise `"above"`.
- Evidence: L566, L8882-L8898, L12888, L12903, L12912, L12943, L13006, HUB2909-HUB2949
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-18. [AL-9] Hub executes chart mutations: reconcile with server, full-replace subscribe, id churn
- `_applyChartAlert(mut)`:
  1. waits for `serviceWorker.ready` (failure → `{ok:false, reason:"error"}`);
  2. gets the push subscription. If there is none, it calls `Notification.requestPermission()` (not granted → `reason:"denied"`), then `pushManager.subscribe({userVisibleOnly:true, applicationServerKey:_b64ToU8(VAPID_PUBLIC_KEY)})` (failure → `"error"`);
  3. base prefs come from **server truth** `GET /prefs`. Only if the server has none does it rebuild them from localStorage `th_notif_v1`, so opt-ins are never clobbered;
  4. `_priceAlerts` is replaced from `GET /alerts`;
  5. applies `mut(list)`. Add pushes `{coin:key, level, dir, note, rule_key:"pa-"+Date.now().toString(36)+random6}`. Delete or edit of an unknown id returns `false` → `reason:"noop"`;
  6. `POST /subscribe {subscription, prefs, price_alerts, indicator_alerts, sync_group}`. This **full-replaces** rules and prefs server-side;
  7. if the device was not subscribed before, also fires `POST /test {endpoint}` (welcome push) and sets state "on";
  8. re-reads `GET /alerts`, because a subscribe re-inserts the rules and their **ids change**, then saves `th_notif_v1`.
- `_fetchServerAlerts` also re-hydrates `_indAlerts` from the server (unless the modal is open). Otherwise a chart-bridge subscribe would wipe the indicator rules.
- After add or edit the hub replies with the result, then `sendList(key)`. Delete replies with `sendList` only.
- Evidence: HUB2838-HUB2858, HUB2875-HUB2908, HUB2913-HUB2940
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-19. [AL-10] Fired one-shot → chart line disappears without reload
- When a push arrives whose `d.tag` starts with `"pa-"`, the service worker posts `{__ttAlertFired:true}` to every window client (`includeUncontrolled`).
- The hub's `navigator.serviceWorker` message listener forwards `{__ttAlertFiredPing:true}` to every iframe.
- The chart then de-duplicates the keys of its visible panes, deletes `_alertReq[key]` (bypassing the 4 s dedupe) and re-requests each key. The server no longer lists the consumed rule, so its line is removed.
- Evidence: HSW182-HSW187, HUB2942-HUB2949, L8888-L8891
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-20. [AL-11] Web Push subscription lifecycle and "Khác" menu state
- Supported only if `serviceWorker`, `PushManager` and `Notification` all exist.
- The service worker `/sw.js` is registered at boot, then `reg.update()` and `refreshNotifState()` run.
- `_notifState` values: `"unsupported"` (no menu item), `"denied"` (item "🔕 Thông báo bị chặn", whose click alerts how to re-enable the permission), `"on"` (item "🔔 Thông báo"), `"off"` (item "🔔 Bật thông báo").
- **Subscribe** happens only on modal Save, or on the first chart alert action:
  - permission is requested; if not granted, alert "Bạn chưa cấp quyền thông báo.";
  - `subscribe({userVisibleOnly:true, applicationServerKey})`. The VAPID key is `"BOj3lKjeiOpP0NfYB-Pr0g3KP3ROw81TZ3IYJuo9anQ3e6t3ziOHcM8Oqnu_rcqFQRCRV8X7QwIjB_sqJtfXobo"`, base64url → 65-byte uncompressed P-256 point (V-AL-VAPID-1).
- **Unsubscribe** (`disableNotif`): a fire-and-forget `POST /unsubscribe {endpoint}`, then `sub.unsubscribe()`, state "off", modal closes. Triggers:
  - "🔕 Tắt hết", after confirming "Tắt tất cả thông báo (mọi loại)?";
  - saving with nothing selected in any tab.
- No push support → alert "Trình duyệt chưa hỗ trợ thông báo đẩy. Trên iPhone: mở bằng Safari → Chia sẻ → Thêm vào MH chính, rồi mở app vừa thêm." (on iOS, push needs the installed PWA, `HS362-HS364`).
- Evidence: HUB1024-HUB1050, HUB2074-HUB2103, HUB2754-HUB2825, HUB1961-HUB1966
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-21. [AL-12] Notification modal (hub) — tabs, price tab, save semantics
- Full-screen `#notifModal`.
- Header "🔔 Thông báo". "🔕 Tắt hết" is shown only when subscribed (rechecked against the live subscription when the modal opens).
- Tabs `N_TABS` in this order: signal "🟢 Tín hiệu", price "⏰ Giá", ind "📐 Chỉ báo", liq "💥 Thanh lý", whale "🦈 Cá mập", more "⚡ Sự kiện", hist "📜 Lịch sử". A tab with ≥1 selection shows a green dot.
- Footer: Huỷ (close without saving) and Lưu.
- Device Back closes the modal (`history.pushState({notif:true})`).
- The initial tab comes from `__ttNotif.tab` if it is in `["signal","price","liq","whale","more","hist"]`, otherwise "signal". **Quirk:** "ind" cannot be deep-linked.
- On open: `_loadNotifPrefs()`, then `_refreshPriceAlertsFromServer()` (server rules replace the local list and are saved), and the stock, US and spot lists are fetched.
- **Price tab**:
  - copy "Báo khi giá chạm mốc bạn đặt. Các máy trong cùng nhóm Sync thiết bị sẽ cùng nhận rule và cùng được gửi push.";
  - form: coin select (`CRYPTO_SYMS`, label `SYMBOL-without-xyz · name`), number input "Giá mục tiêu", direction toggle ▲ "Vượt lên" / ▼ "Giảm xuống" (default above, reset to above on every open), note input (maxlength 160, "Ghi chú cảnh báo (tuỳ chọn)"), button "+ Thêm cảnh báo";
  - an invalid level alerts "Nhập giá mục tiêu hợp lệ.";
  - each rule row shows the coin with its `(xyz|bn|bs|vn|fx):` prefix removed, "▲ vượt lên" or "▼ giảm xuống", the level via `toLocaleString("en-US")`, the escaped note, and × delete. Delete is local until Save;
  - empty list: "Chưa có cảnh báo giá nào.".
- **Save**: with nothing selected in any tab, it saves locally and runs `disableNotif`. Otherwise: permission, subscribe, `POST /subscribe` (prefs built locally) with `price_alerts`, `indicator_alerts` and `sync_group`, then write `th_notif_v1`, then `POST /test` if this is the first enable, then state "on" and close. Any error alerts "Không lưu được: …". The button reads "Đang lưu…" while busy.
- There is no client cap on the number of price alerts.
- Evidence: HUB2202-HUB2210, HUB2309-HUB2460, HUB2556-HUB2589, HUB2754-HUB2813
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-22. [AL-13] `th_notif_v1` shape, push prefs payload, boot reconcile (union merge + group binding)
- `th_notif_v1` (localStorage, device source of truth, **synced** by group sync as a heavy key):
  - `signal:[sym]`, `liq:{coin:usd}`, `whale:{coin:usd}`;
  - `price_alerts:[{coin, level, dir, note, rule_key, id?}]`;
  - `indicator_alerts:[{coin, tf, kind, dir, params}]`;
  - `mtf:bool`, `repeat:0|2`;
  - `more:{calendar, radar, gex, calendarCcy:[ccy]}`.
  - Legacy shape `{coins:[...]}` = signal-only.
- Load filters: a price alert needs `coin`, `level > 0` and `dir ∈ {above, below}`; an indicator alert needs `dir ∈ {up, down, both}`; `repeat` is clamped to 0..2.
- `_coerceThr`: an array becomes `{coin:250000}`; values that parse to > 0 are kept (V-AL-THR-1..2).
- `prefs` sent to the server: `{mtf, repeat}`, plus only non-empty types: `signal:[...]`, `liq`, `whale`. Events: `calendar` is a currency list, or `null` for all currencies; `radar:null`, `gex:null`. A present key means enabled (`push_send._wants` server-side).
- **Boot reconcile** (`_reconcilePrefsFromLocal`, on every load where a subscription exists):
  - `merged = _mergePrefs(GET /prefs, local)` is a UNION. `mtf` comes from local, else server; `repeat` from local, else server, else 0. `signal: null` (= all) wins over lists, otherwise the lists are unioned; liq/whale maps are merged with local winning; calendar/radar/gex take local if present, else server;
  - the server alert list replaces the local one when `alerts && (!syncGroup || alerts.length || !local.length)`;
  - `POST /subscribe` with `sync_group: th_sync_group.code || null`, so a device that left its group is unbound.
- `_canonPrefs` is defined (sorted keys, sorted arrays) but unused in the visible code.
- Vectors: V-AL-PREFMERGE-1..2, V-AL-CANON-1.
- Evidence: HUB2104-HUB2160, HUB2262-HUB2307
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-23. [AL-14] Other alert types managed in the same modal (indicator, signal, liquidation, whale, events)
- **Indicator alerts** are evaluated server-side on closed candles:
  - coins: `CRYPTO_SYMS`;
  - TF ∈ `5m 15m 30m 1h 2h 4h 12h 1d 1w`;
  - kinds: `rsi_level{len 14, level 30}`, `rsi_wma{len 14, wma 45}`, `price_ema{len 34}`, `ema_cross{fast 34, slow 89}`, `macd{fast 12, slow 26, signal 9}`, `band{len 20, mult 2, type bb|kc}`;
  - dir up, down or both (default down);
  - each param must be > 0, otherwise alert `Nhập giá trị hợp lệ cho "<label>".`;
  - **max 40 per device** ("Tối đa 40 cảnh báo chỉ báo mỗi máy.");
  - row text comes from `_indRuleText` (e.g. "RSI(14) cắt xuống 30", "Giá đóng ngoài dải Bollinger(20)").
- **Signal**: checkbox list of `CRYPTO_SYMS` + VN stocks (`/api/stocklist`, cached `th_stocklist_v1`) + US stocks (`us:SYM`, `/api/uslist`, `th_uslist_v1`) + spot coins (`spot:SYM`, `/api/spotlist`, `th_spotlist_v1`), with search and "bỏ hết", plus the MTF option "Chỉ nhận tín hiệu thuận xu hướng".
- **Thanh lý** (`BTC ETH SOL HYPE`) and **Cá mập** (`BTC ETH SOL`): checkbox plus a per-coin threshold select. Presets 100K/250K/500K/1M/2M/5M, default 250000.
- **Sự kiện**: on/off for calendar (optional currency chips USD EUR GBP JPY AUD CAD CHF NZD CNY; none selected = all), radar and gex, and the repeat option.
- Evidence: HUB2173-HUB2253, HUB2590-HUB2700, HUB2702-HUB2752
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-24. [AL-15] One-shot vs repeat, acknowledgement, service-worker push display and click
- Price alerts are **one-shot**: they fire once and are consumed server-side (guide: "Báo một lần khi giá vượt mốc", `HS346`).
- `prefs.repeat = 2`, from the "🔁 Nhắc lại tới khi mình xem" checkbox, makes the server **re-send the same notification** about 1 min and then about 3 min later, for signals and price alerts. Repeat tags look like `"<tag>#r1"`.
- **Ack** = `POST https://data.signals.turtletrading.vn/push/ack`, `Content-Type: text/plain` (CORS-simple), `keepalive`, body `{endpoint, tag: tag.split("#")[0]}`. The service worker sends it when:
  - the notification is clicked;
  - the notification is closed (not fired on iOS);
  - at push time, if any hub window is visible.
- **push**: the payload JSON is `{title, body, url, tag}`; non-JSON is treated as body text. Defaults: title "🐢 Turtle Hub", body "Có thông báo mới — mở app để xem", tag "signal". `showNotification(title, {body, icon:"/icon-192.png", badge:"/icon-192.png", tag, vibrate:[500,200,500,200,500], requireInteraction:true, data:{url: url||"/", tag}})`. `renotify` is deliberately **not** set: it suppresses the notification on macOS Chromium and on iOS.
- **notificationclick**: close, ack, then focus the first window whose url contains the SW origin and `navigate(url)`; with no window, `clients.openWindow(url)`.
- The chart's own service worker (`chart_sw.js`) is a CDN/failover fetch worker with no push handlers.
- Evidence: HSW117-HSW217, HUB2531-HUB2544, CSW1-CSW30
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-25. [AL-16] Notification history (per device, IndexedDB)
- The service worker logs every non-repeat push (tag without `#r`) to IndexedDB `tt-hub-notif` version 1, store `log` (keyPath `id`).
- Record shape: `{id: Date.now()+"-"+random5, ts, title, body, url, tag}`.
- The store is capped at 120 records; the oldest are deleted by cursor order. Every failure is silent.
- The 📜 Lịch sử tab reads the log:
  - header "Thông báo đã nhận trên thiết bị này";
  - newest 120 rows, formatted `dd/mm HH:MM`, bold title, then body;
  - empty: "Chưa có thông báo nào"; read error: "Không đọc được lịch sử trên thiết bị này.";
  - clicking a row closes the modal and navigates to `url`.
- Evidence: HSW89-HSW115, HSW176-HSW181, HUB2469-HUB2504
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-26. [AL-17] Server-side alert engine (not observable — contract only) *(reference-only / optional)*
- Server-side, not observable:
  - the watcher daemons and their namespaces, each owned by exactly one daemon: HL bare/`xyz:`; Binance `bn:`/`bs:` (all-tickers loop); VN `vn:` (price-board batch); forex `fx:` (OANDA stream);
  - the crossing rule against `dir` (above = price rises through level, below = falls through);
  - consumption of one-shots; repeat scheduling and cancel-on-ack;
  - fan-out to every subscription in the same `sync_group`;
  - rule-id assignment (ids change on every `/subscribe`);
  - push tag format `pa-<disp>` (comment in the SW, `HSW183`);
  - any per-key or per-device rule limit, and rate limits.
- An alert on an unwatched key simply never fires (`HUB2832-HUB2833`).
- Evidence: L544-L547, HUB2827-HUB2833, HSW182-HSW187, HUB2568
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

## Cross-device settings sync (hub)

### AUTH-27. [SYNC-1] Anonymous sync group lifecycle: create / join / copy / leave
- Device-local key `th_sync_group = {code, dev, ts}`. It is never synced. `ts` is the server high-water mark.
- `dev` = `"d" + Math.random().toString(36).slice(2,10) + Date.now().toString(36).slice(-4)`.
- **Create** ("Tạo nhóm"):
  - needs a Turnstile token, otherwise "Đang xác minh chống spam — thử lại sau 1-2 giây.";
  - `POST /api/sync/group {token, dev, changes:[{k, v: enc(value), ts: now}]}` carrying the full snapshot (SYNC-2/AUTH-28);
  - response `{code, serverTs}`. Then save `{code, dev, ts: serverTs||0}`, seed the push hashes, start the loop, and show "Đã tạo nhóm <code> — máy này sẽ tự đồng bộ.";
  - errors: `error:"turnstile_failed"` → "Xác minh chống spam thất bại — thử lại."; other → "Tạo nhóm không thành công — thử lại."; network → "Lỗi mạng — thử lại sau.";
  - the token is consumed and the widget reset every time.
- **Join**:
  - input upper-cased, non-`[A-Z0-9]` removed, must be exactly 8 chars ("Mã nhóm gồm 8 ký tự."); the input has maxlength 12 and placeholder `VD: K7MPQ2XR`;
  - confirm "Tham gia nhóm? Cài đặt nhóm sẽ áp lên máy này (app tải lại), và từ giờ máy này tự đồng bộ với nhóm.";
  - `GET /api/sync/pull?grp=CODE&since=0&dev=NEW`. 404 → "Mã nhóm không tồn tại hoặc đã hết hạn."; other non-ok → "Máy chủ lỗi (HTTP n)."; `!j.ok` → "Dữ liệu nhóm không hợp lệ.";
  - on success: save, decode, apply all keys, then `location.replace("/")` after 400 ms. If the group is empty, start the loop with "(nhóm còn trống)".
  - Join needs **no Turnstile**.
- **Copy**: `navigator.clipboard.writeText(code)`.
- **Leave**: confirm, then only `localStorage.removeItem("th_sync_group")`. Settings stay and the server is not told. The push binding is cleared on the next boot reconcile (AL-13/AUTH-22).
- UI: `#sgrpOn` shows "✅ Máy này đang trong nhóm" + code + 📋 Copy mã nhóm / 🕘 Lịch sử / Rời nhóm; `#sgrpOff` shows the create and join areas (`HS428-HS460`).
- Evidence: HUB1418-HUB1426, HUB1744-HUB1752, HUB1822-HUB1870, HS428-HS460
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-28. [SYNC-2] Which keys sync and which are skipped
- Snapshot = **every hub (app.turtletrading.vn) localStorage key**, except `SYNC_SKIP_KEYS` and `th_sync_group`.
- `SYNC_SKIP_KEYS` verbatim: `ttDbg, th_stocklist_v1, th_spotlist_v1, th_uslist_v1, th_tab, tt_copilot_cfg, tt_copilot_hist, tt_copilot_btnpos`. These cover the debug flag, refetchable caches, per-device navigation, the BYOK credential, chat history and button position.
- The same skip list applies on import, so old blobs carrying them are ignored.
- What is synced in practice: `th_prefs_v1`, `th_theme`, `th_notif_v1`, `th_copilot_hidden`. Also any other hub key, notably `tt_report_contact` (the bug-report contact email/Telegram, a **privacy leak into the group store**) and `tt_sync_purged_v1`.
- Child-origin storage (`chart2_v5` and others) is **not** read directly. It travels only through the hub mirror in `th_prefs_v1` (SYNC-4/AUTH-30).
- History labels: `th_prefs_v1` "Cài đặt công cụ — chart, watchlist, indicator, drawing", `th_theme` "Giao diện sáng/tối", `th_notif_v1` "Thông báo", `th_copilot_hidden` "Rùa AI — ẩn/hiện", `tt_copilot_cfg` "Rùa AI — cấu hình".
- Evidence: HUB1309-HUB1322, HUB1542-HUB1552, HUB1576-HUB1597, HUB1757-HUB1763
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-29. [SYNC-3] `th_prefs_v1` shape and push-time stripping
- `th_prefs_v1` = `{<toolKey>: {...}}`, written by the relays:
  - `chart: {sym, tf, chart2}` (legacy `wl, wlt, favtf, inds, cs, draws, dd` are deleted once `chart2` arrives);
  - `signals: {sym, tf?, wl?, wlt?, favtf?}`;
  - `structure: {sym, tf, gexAxis, gexLayers, gexStore}`;
  - `replay: {sym?, rs}` (full training session JSON);
  - `phantichcoban: {pcb}` (watchlist store `pcb.watchlists.v2`);
  - `wealth: {wealth}` (portfolio store `wealth.v1`);
  - `quant: {<childLocalStorageKey>: value}` (strategies plus sweep/backtest cache, about 2 MB).
- `sgrpStripPrefs(raw)` runs on a copy; localStorage is untouched:
  - drops sub-key `quant`;
  - drops any sub-object whose `JSON.stringify` length is > `150*1024`;
  - for `chart.chart2`: LZ-decodes it (or takes raw JSON starting with `{`), deletes `active` and every `cells[].view`, then re-encodes with `LZString.compressToEncodedURIComponent`. Without LZString loaded the step does nothing.
  - Returns the input unchanged on parse error or when nothing changed.
- Effect: zoom/scroll and the focused pane are per device, and so are `quant` and oversize stores.
- Vectors: V-SYNC-STRIP-1..4.
- Evidence: HUB154-HUB160, HUB1449-HUB1490, HUB247-HUB265
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-30. [SYNC-4] Child → hub state relay (`__ttNav`, quant, wealth) — what the chart sends
- **Chart side** (`_reportNav`, only when framed):
  - debounced 600 ms; immediate on hide, pause or flush;
  - message `{__ttNav:true, sym: dispSym(active.sym) (a ratio sends raw "r:A,B"), tf, chart2?}`, posted to `https://app.turtletrading.vn`;
  - `chart2` = `LZString.compressToEncodedURIComponent(JSON.stringify(state + {codeSrc}))`, accepted only if ≤ 30000 chars (raw JSON fallback if LZString is missing);
  - over the cap, it strips in this order: `codeSrc` → every `cells[].draws` → `indDefaults`, `drawDefaults` → `watchlists`. If still over, it sends without `chart2` and logs a console warning;
  - `codeSrc = {hash: source}` holds the custom indicator/strategy code in use. The hash is `stratCodeHash` (V-SYNC-CODEHASH).
- **Hub side** (`message` listener):
  - drops the message while `_syncImporting`, or when the source is in `_staleSrc`;
  - trusted = origin `^https://[a-z0-9-]+\.turtletrading\.vn$` (or local replay preview);
  - tool key = `d.tabKey` if trusted and in `{chart, signals, structure, replay, phantichcoban, wealth}`, else `ORIGIN_KEY[origin]` (chart, signals);
  - copies `sym`, `tf`, `wl`, `wlt`, `favtf`, `inds`, `cs`, `draws`, `dd`, `chart2`, `gex*` (structure only), `rs`, `pcb`, `wealth`;
  - `pcb`/`wealth` may not overwrite a store that has items with an empty one (`_keepsData`, V-SYNC-KEEP-1..2);
  - writes the whole `_prefs` to `th_prefs_v1` and refreshes the address bar if the tool is active.
- **Quant**: origin `https://quant.turtletrading.vn`, `{__ttQuant:true, op:"getAll"|"set"|"del", key, value}`. getAll replies `{__ttQuant:true, op:"dump", data}`.
- **Wealth**: `{__ttWealthPull:1}` is answered with `{__ttWealth: _prefs.wealth.wealth || ""}`.
- Evidence: L10633-L10668, L3847-L3862, L9039, HUB221-HUB283, HUB346-HUB370
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-31. [SYNC-5] Hub → child state replay on (re)load — extends #59
- `srcOf("chart")` builds `https://chart.turtletrading.vn/?sym&tf[&wl&wlt&favtf&inds&cs&draws]&chart2&dd` from `_prefs.chart`, and `withTheme` adds `hubtheme`.
- Others:
  - signals → `/chart/<sym>?wl`;
  - structure → `/gex?sym&tf&axis&layers&gexstore`;
  - phantichcoban → `?pcb`;
  - wealth → `?wealth`;
  - replay → `?sym&hubstate=2`. The session goes by message, see HUB-5/AUTH-43.
- Deep links (pretty paths, shared links) keep their own URL but get the durable blob grafted on (`withBlob`: param `chart2`/`gexstore`/`pcb`/`wealth` is set only if absent), so a reload of `/chart?sym=` never boots to defaults.
- Chart boot: a `?chart2` value (LZ, or raw JSON starting with `{`) wins over its own localStorage when it has `tpl` and `cells[]`. Then `codeSrc` is adopted only for entries whose `stratCodeHash` matches and which are not already stored, and removed from state. `?sym`/`?tf`/`?wl` apply on top.
- Evidence: HUB444-HUB495, HUB756-HUB772, L9140-L9149
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-32. [SYNC-6] Per-value encoding: `r:` / `g:`
- `sgrpEnc(s)`:
  - non-string → returned as is;
  - `CompressionStream` available and length > 1024 → `"g:" + base64(gzip(UTF-8 s))`, with binary-to-string done in 0x8000-byte chunks;
  - otherwise, or on error → `"r:" + s`.
- `decodeSyncPayload(text)`: `r:` → slice; `g:` → atob → `DecompressionStream("gzip")` → UTF-8; anything else is returned unchanged (legacy).
- Encoding is **per key**, so the server can keep last-write-wins per key.
- Reason given in the comment: a raw 40 KB POST took about 23 s at Cloudflare, versus about 2.6 s for 5 KB.
- Vectors: V-SYNC-ENC-1..3, V-SYNC-DEC-1..2.
- Evidence: HUB1396-HUB1412, HUB1432-HUB1448
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-33. [SYNC-7] Push loop: change detection, tombstones, transport, cadence
- `_sgrpPushed[k] = sgrpHash(value)` per key. djb2 = `h=5381; h=((h<<5)+h+charCode)|0` (signed 32-bit, V-SYNC-HASH-1..4).
- `sgrpPushNow`:
  - exits if there is no group, or a push is in flight;
  - changed keys = hash differs; removed keys → `{k, v:null}` tombstone;
  - every change in the batch carries the same `ts: Date.now()` (client clock);
  - sends over the open WebSocket as `{t:"push", changes}` (marked pushed right away), otherwise `POST /api/sync/push {grp, dev, changes}`, marked pushed only on 2xx.
- Triggers:
  - `setInterval(sgrpPushNow, 3000)`, a dirty check with no network when clean;
  - `storage` events from another window → 3000 ms debounce;
  - `visibilitychange→hidden` and `pagehide` → immediate;
  - WebSocket open → immediate.
- At loop start the hashes are seeded from the current snapshot, so nothing already present is re-pushed.
- Evidence: HUB1428, HUB1552-HUB1574, HUB1719-HUB1742
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-34. [SYNC-8] Pull path: WebSocket primary, adaptive HTTP poll fallback
- WebSocket `wss://app.turtletrading.vn/api/sync/ws?grp=&dev=&since=<ts>`.
  - Server frames: `{t:"sync", changes:[{k, v}], serverTs}`.
  - On open: up = true, backoff reset to 1000 ms, push.
  - On close: reconnect with backoff 1 s → ×2 → max 30 s. No reconnect while hidden: it reconnects on focus or `online`.
- HTTP poll `GET /api/sync/pull?grp=&since=<ts>&dev=` (`cache:no-store`) → `{ok, changes, serverTs}`.
  - Runs only while the WebSocket is down and the page is visible.
  - Self-scheduling: 8000 ms, or 25000 ms after 4 consecutive empty pulls. Focus resets the empty count.
- One catch-up pull at loop start. On focus return: reconnect the WebSocket, and pull if it is still down.
- `st.ts = max(st.ts, serverTs)` after each batch, even an empty one.
- Evidence: HUB1418-HUB1422, HUB1647-HUB1701, HUB1719-HUB1740
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-35. [SYNC-9] Applying incoming changes, merge rules (LWW), heavy keys
- Values are decoded per key. Heavy keys = `{th_prefs_v1, th_theme, th_notif_v1}`.
- `applySyncedKeys`:
  - skips skip-list keys and `th_sync_group`;
  - `null` removes the key;
  - `th_prefs_v1` is merged with `sgrpMergePrefs`: top-level tool sub-keys from the incoming value **replace** local ones (`Object.assign(local, incoming)`), and local-only sub-keys (such as the stripped `quant`) survive. Local `cells[i].view` and `active` are grafted into the incoming `chart2` when it lacks them (V-SYNC-MERGE-1);
  - `_sgrpPushed[k]` is set to the hash of the **stripped** stored form, so the applied value is not echoed back;
  - `_prefs` is reloaded.
- A heavy change applies `th_theme` live (`html[data-theme]`). For each tool whose durable blob changed, the hidden iframe is removed (it cold-loads with the new state next time) and the chart is marked dirty, so the next switch to Chart rebuilds the frame. The active frame is never reloaded underneath the user.
- **LWW**: per localStorage key, decided by the server using the client `ts`. Inside `th_prefs_v1` the merge is coarse, per tool sub-object. Server-side, not observable: tie-breaking and clock-skew handling.
- `sgrpReloadIfPending` is dead code: `_sgrpReloadPending` is never set to true.
- Evidence: HUB1517-HUB1645, HUB1703-HUB1706, HUB812-HUB815
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-36. [SYNC-10] Echo, stale-writer and conflict guards
- `_syncImporting` drops `__ttNav`/`__ttQuant` relays during an import.
- **Stale-echo fence** `_staleEcho[tool]`: a Set of djb2 hashes of the pre-sync blob (for chart2, the stripped form). A relay whose blob hash matches is dropped entirely; the first relay that does not match lifts the fence.
- `_staleSrc` (WeakSet of `contentWindow`s) holds frames known to be stale; all their relays are ignored. This also covers the dying relay of a frame being rebuilt.
- **Adopt-silently**: a relay that is semantically equal (`sgrpSemEq`: canonical JSON with sorted keys; chart2 LZ-decoded without view/active) but byte-different is stored without a push. This applies only when no unpushed diff exists (V-SYNC-SEMEQ, V-SYNC-CANON).
- **Multi-window**: a `storage` event on `th_prefs_v1` from another hub window replaces `_prefs`. Frames whose blob changed are fenced: the focused active frame gets an echo fence, others become `_staleSrc`. Hidden ones are removed; the active one is rebuilt on focus/visibility (`_xwinStale`).
- **Pull-to-refresh** from a child (`{__ttPtrReload:true}`, active frame only) rebuilds the frame from current prefs instead of reloading the stale one-shot URL blob.
- One-time `sgrpPurgeSensitive` pushes tombstones for `tt_copilot_cfg` and `tt_copilot_hist`, then sets `tt_sync_purged_v1="1"`.
- Evidence: HUB167-HUB220, HUB236-HUB262, HUB283-HUB345, HUB1492-HUB1516, HUB1707-HUB1717
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-37. [SYNC-11] Version history and restore
- Server-side (described in a comment): each key keeps its **last 8 versions** under `h:<key>:<ts>`.
- 🕘 Lịch sử toggles `#sgrpHist`:
  - `GET /api/sync/history?grp=` → `{ok, keys:[{k}]}`, then for each key `GET …&k=<enc>` → `{ok, current:{ts, bytes}, versions:[{ts, bytes, dev}]}`;
  - each row shows `HH:MM:SS[ · dd/mm]`, bytes, "máy " + dev.slice(0,6), and a Khôi phục button;
  - empty: "Chưa có bản cũ nào… mỗi key giữ 8 bản gần nhất."; error: "Không tải được lịch sử — thử lại sau.".
- Restore:
  - confirm `Khôi phục "<label>" về bản lúc <time>?`;
  - `POST /api/sync/restore {grp, k, ts, dev}` → `{ok}` or `{error}`;
  - success → "✅ Đã khôi phục" and `location.replace("/")` after 900 ms. It applies to every device; the current version is saved first, so the restore can be undone.
- Evidence: HUB1754-HUB1820
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-38. [SYNC-12] Turnstile, credentials, TTL and security posture
- Turnstile:
  - script `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit`, loaded lazily when the report or sync overlay opens;
  - sitekey `0x4AAAAAADUJNOjTet5X4IOI`, shared with the report form; on localhost the test key `1x00000000000000000000AA`;
  - theme follows the hub theme; tokens are single-use and reset after every submit; an expired token resets.
- The **group code is the only credential** for pull, push, WebSocket, history and restore. Anyone with the 8 chars can read and overwrite all synced keys.
- The bug report sends only `(djb2(code)>>>0).toString(36)` (V-HUB-SG-1), never the code.
- Server-side, not observable: group TTL (the join error says "đã hết hạn"), the old one-shot path's TTL of 7 days (comment `HUB1309`), payload size caps, rate limits.
- Evidence: HUB1110, HUB1132-HUB1153, HUB1322-HUB1342, HUB1270-HUB1275, HUB1838-HUB1846
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

## Other hub services touching the chart

### AUTH-39. [HUB-1] Overlay stack, ⚙️ Cài đặt (theme, Rùa AI toggle), guide — extends #72
- Overlays (Hướng dẫn, Báo lỗi, Sync, Cài đặt) share one modal stack:
  - each open pushes a hide callback plus one history entry;
  - ✕ calls `history.back()`; a single `popstate` handler closes only the top layer, so a nested Sync opened from Cài đặt returns to Cài đặt.
- "⋯ Khác" menu: header "Công cụ khác", optional "📲 Cài đặt app" (`beforeinstallprompt`), external tools, the 🔔 notification item, then "⚙️ Cài đặt".
- Cài đặt contents:
  - "Giao diện sáng" switch → `setTheme`: `html[data-theme]`, `localStorage th_theme`, and `postMessage({type:"hubtheme", v}, "*")` to every iframe, with `?hubtheme` on child URLs;
  - "Icon Rùa AI" switch → `th_copilot_hidden = "1"|"0"`. This one is synced. Hiding also closes the panel;
  - rows that open Sync, Hướng dẫn and Báo lỗi.
- The guide is static HTML: tool cards, install steps, the 🔔 section (the text says "5 tab", while the code has 7), Sync, theme, Rùa AI, Báo lỗi.
- Hidden gesture: long-pressing "Khác" for 750 ms toggles the build-scoped `ttDbg` flag, then reloads.
- Evidence: HUB1015-HUB1104, HUB1355-HUB1394, HUB716-HUB735, HS282-HS395, HS466-HS490
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-40. [HUB-2] Báo lỗi / Góp ý (`POST /api/report`) — describe only
- Form:
  - type toggle `bug` (🐞 Báo lỗi) or `feature` (💡 Đề xuất);
  - message, at least 3 chars ("Mô tả rõ hơn chút nhé (tối thiểu 3 ký tự).");
  - optional contact, maxlength 120. `normContact`: email kept as is; `@user`, `user`, `t.me/user`, `telegram.me/user` (user `[A-Za-z][A-Za-z0-9_]{4,31}`) → `"@user"`; empty → `""`; anything else → invalid, with the long format error (V-HUB-CONTACT-1..6). Stored in `tt_report_contact` on success, removed when blank;
  - up to 10 screenshots ("Tối đa 10 ảnh."), each downscaled to max 1600 px as JPEG 0.85.
- Multipart fields:
  - `type`, `message`, `contact?`;
  - `meta` (JSON cut to 1200 chars): env ∈ telegram:<platform> | pwa | mobile-web | web-desktop, std, tab, ua (170 chars), vw, vh, vv, scr, dpr, dm, on, net, ifr {w, h, shown}, url (search, 160 chars), t ISO, bld, sg, ws, sgEmpty, hubErr (last 3);
  - `diag?` (reply to `{__ttDiag:1}`, which is sent twice: at 0 and 600 ms; JSON cut to 1800 chars);
  - `cf-turnstile-response`;
  - `photo` ×n (`report<i>.jpg`).
- Responses:
  - ok → "Đã gửi — cảm ơn nhiều! 🙏", clear the form, close after 1400 ms;
  - error JSON `{error:"turnstile_failed"}` → "Xác minh chống spam thất bại — thử lại.";
  - `{warn, popup}`: `warn` text is shown, and when `popup` is true also `window.alert` (escalated or blocked);
  - otherwise → "Gửi không thành công — thử lại sau."; network → "Lỗi mạng — thử lại sau.".
- Server relays to the maintainer's Telegram (server-side, not observable).
- Evidence: HUB1106-HUB1307, HS397-HS425
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-41. [HUB-3] Chart in-frame diagnostics responder (`__ttDiag`) — also the liveness probe
- On `{__ttDiag:1}` the chart replies with `{__ttDiagResult:1, ...}`, posted to `e.source` with target "*". Fields:
  - canvas: `cv` (canvas count), `cvH`/`cvW` (max client size), `lwc`;
  - layout: `bh`, `deh`, `vv`, `rs` (readyState), `url` (180 chars);
  - storage: `ls` = "key:length" list cut to 320 chars; `cs` = the first 260 chars of `chart2_v5`;
  - pixels: `pxN`/`pxS` (distinct colours sampled on a 5×5 grid of the largest canvas), `cvOp`, `cvVis`, `cvFil`;
  - errors: `err` (last 3 of up to 6 captured errors and rejections).
- **No origin check** on the request, so any embedding page can read these fields. A rebuild should restrict it to the hub origin.
- The hub treats the frame as alive if `cv > 0 && cvH > 0` (canvas tabs) or `bh > 0` (others). No healthy reply → the frame is reloaded.
- Evidence: CI10, HUB1192-HUB1205, HUB742-HUB752, HUB1966-HUB2000
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-42. [HUB-4] Keep-alive iframes, LRU eviction, pause/resume (not in the old ledger)
- Keep-alive tabs: `chart, signals, structure, quant, replay, news, phantichcoban, blog, wiki, overview`. Pausable: `chart, signals, structure`.
- Switching away hides keep-alive frames and removes the rest. A pausable frame gets `{type:"tt-vis", vis:false}`: the chart stops its WebSockets, pauses panes and reports nav immediately.
- Switching back sends `{type:"tt-vis", vis:true, t}`. Frames hidden longer than 20000 ms (`DISCARD_GRACE_MS`) are liveness-probed first.
- LRU: `KA_CAP` = 4 hidden frames on iOS/iPadOS, 7 elsewhere; the oldest hidden frame is evicted. `STICKY` is empty.
- When the app is hidden, non-keep-alive frames are removed and pausable ones paused.
- On the chart tab, ↑ ↓ ← → / Space keys pressed in the hub shell are forwarded as `{__ttKey:true, key}` (to origin chart.turtletrading.vn), and then the iframe is focused.
- Evidence: HUB670-HUB714, HUB773-HUB790, HUB812-HUB960, HUB2036-HUB2062, L8876-L8880, L8886
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-43. [HUB-5] Replay (Training) session bridge — state by message, never by URL
- Protocol `tt-replay-state-request-v2` / `tt-replay-state-reply-v2`:
  - the child sends `{type:REQUEST, id}`, where id = `"replay-" + base36 ts + "-" + random`, at most 96 chars, to the parent origin;
  - parent origin = `https://app.turtletrading.vn`, or `http://127.0.0.1:8930` on localhost;
  - timeout 8000 ms → error "Không nhận được phiên Training từ Hub. Tải lại trang để thử lại.".
- The hub answers only if the request comes from the replay iframe's `contentWindow`, with an exact origin match, and the source is not in `_staleSrc`. Reply: `{type:REPLY, id, rs: _prefs.replay.rs || null}`.
- `validate`: null or "" → null; otherwise the value must be a JSON object string, else it throws. Malformed stored state is passed through, so the child shows a recovery error instead of falling back to defaults.
- `cleanURL` removes `rs` and `hubstate` from the query and `rs` from the hash. `frameURL` = cleanURL plus `hubstate=2`.
- A legacy `?rs=` in a deep link is imported once into `_prefs.replay.rs`, and the old frame is marked stale. Share and history URLs carry only `sym`.
- Evidence: RSB1-RSB59, HUB434-HUB443, HUB473-HUB480, HUB794-HUB800
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

## Rùa AI assistant (BYOK) and its chart bridge

### AUTH-44. [AI-1] BYOK configuration, provider table, base-URL rules
- `tt_copilot_cfg` (hub localStorage, **not synced**) = `{provider, base, keys:{<prov>:key}, models:{<prov>:model}}`. A legacy `{key, model}` is migrated once into the current provider's slot (default provider `groq`).
- `hasKey`: for no-key providers, a base URL is enough. Otherwise a key is required, and `custom` also needs a base.
- Providers (`label · base · default model`):
  - groq — `https://api.groq.com/openai/v1` — `openai/gpt-oss-120b`
  - openrouter — `https://openrouter.ai/api/v1` — `meta-llama/llama-3.3-70b-instruct` (adds headers `HTTP-Referer: https://app.turtletrading.vn`, `X-Title: Rùa AI`)
  - mistral — `https://api.mistral.ai/v1` — `mistral-small-latest`
  - gemini — `https://generativelanguage.googleapis.com/v1beta/openai` — `gemini-flash-latest`
  - openai — `https://api.openai.com/v1` — `gpt-4o-mini`
  - cerebras — `https://api.cerebras.ai/v1` — `gpt-oss-120b`
  - deepseek — `https://api.deepseek.com/v1` — `deepseek-chat`
  - anthropic — `https://api.anthropic.com/v1` — `claude-haiku-5-5` (header `anthropic-dangerous-direct-browser-access: true`; its `/models` call uses `x-api-key` + `anthropic-version: 2023-06-01`)
  - xai — `https://api.x.ai/v1` — `grok-4.7`
  - ninerouter — `http://localhost:20128/v1` (local; guide `/9router`)
  - local — `http://localhost:11434/v1` (Ollama, no key)
  - custom — user base and model
- `checkBase`: custom and local providers reject `http:` unless the host is localhost or 127.0.0.1 ("Base URL phải là https:// (http chỉ dùng cho localhost)").
- A network failure on custom or local shows a CORS hint linking to `/9router#domain`.
- "Liệt kê model" sends `GET {base}/models` and reads `data[]` or `models[]` ids.
- Privacy: the key never touches Turtle servers. Telemetry `tt.track` events (`copilot_tool` {name}, `copilot_cors_fail` {prov}, `copilot_pine_ask`, `copilot_open`) do not carry the key.
- Evidence: HUB2950-HUB2976, HUB3008-HUB3035, HUB3388-HUB3410
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-45. [AI-2] Agent loop, request shape, retries, history persistence
- Request: `POST {base}/chat/completions` with headers `Content-Type: application/json`, `Authorization: Bearer <key>` (+ provider extras). Body: `{model, messages, temperature:0.3, tools:TOOLS, tool_choice:"auto"}`.
- Messages are sanitised to `role, content, tool_calls, tool_call_id, name`, so `reasoning_content` and similar fields are dropped.
- Token trimming:
  - tool-call arguments longer than 1500 chars, in all but the latest assistant `tool_calls`, become `{action, note:"(code của lần gọi trước — đã rút gọn…)"}`;
  - if the latest tool result has `ok:true`, earlier tool results longer than 2000 chars are collapsed.
- Errors:
  - 429: wait `retry-after`, or a value parsed from "try again in Xs|ms|m", clamped to 3..30 s (default 8);
  - 502/503/529: overload, wait clamped to 3..20 s (default 6);
  - both retry up to 3 times, reporting the wait via a status line;
  - 413: Vietnamese "request too long" advice (switch to Gemini or a paid model);
  - other non-2xx: "HTTP n — body";
  - non-JSON response → error.
- Loop:
  - append the user message, call, push the assistant message with `tool_calls`;
  - execute the tools **sequentially**, push `{role:"tool", tool_call_id, content: JSON(out)}`, repeat;
  - at most **14 hops**, then a canned "split the task" reply; `usage.total_tokens` is summed.
- History `tt_copilot_hist`:
  - the system message plus the last 40 messages, trimmed so the list starts at a user message (tool_call/tool pairs never split);
  - the system prompt is regenerated on load (it carries the active tab name);
  - reset clears the history.
- The system prompt (Vietnamese) gives the role, the active tab, Quant/Chart workflows (fetch the API guide once, then one write call, retry the same name at most 3 times) and rules (answer in Vietnamese, "mình/bạn", read before answering, no invented features).
- `get_help` serves a static per-tab knowledge base (`HELP`) on demand.
- Evidence: HUB3155-HUB3300, HUB2990-HUB3007
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

### AUTH-46. [AI-3] Tool definitions and the chart bridge (what the AI can do to the chart)
- **Tools** (OpenAI function schema):
  - `get_current_view{}`
  - `switch_tab{tab ∈ chart, signals, structure, phantichcoban, news, replay, quant, wealth, wiki, positioning, overview}` (activates the tab, waits 450 ms)
  - `chart_command{action, symbol, timeframe, chartType, panes, template, paneIndex, indicator, period, id, enabled, kind, index, name, code}`
  - `quant_command`, `structure_command`, `signals_command`, `positioning_command`, `phantichcoban_command`, `replay_command` (per-tab actions; outside chart scope)
  - `get_help{topic ∈ app, chart, indicators, signals, structure, phantichcoban, news, replay, quant, wealth, bds, wiki, positioning, overview, provider9router}`
- `chart_command` enums:
  - `action` ∈ setSymbol, setTimeframe, setChartType, setLayout, setPaneSymbol, addIndicator, setIndicatorParams, removeIndicator, toggleFavoriteTimeframe, setMTF, setSync, addToWatchlist, removeFromWatchlist, switchWatchlist, getCustomCodeGuide, applyCustomCode, removeCustomCode;
  - `timeframe` ∈ 1m 3m 5m 15m 30m 1h 2h 4h 6h 8h 12h 1d 3d 1w 1M;
  - `chartType` ∈ candles heikin hollow bars line area pnf renko kagi lb;
  - `indicator` ∈ sma ema wma hma vwma vwap bb donchian supertrend ichimoku psar keltner rsi macd atr stoch adx cci willr mfi obv ao roc momentum cmf volprofile;
  - `kind` ∈ symbol timeframe time.
- **Transport**:
  - `ensureReady` pings `{__ttCopilotPing:1, rid}` every 500 ms until `{__ttCopilotPong:1, rid}` arrives. Timeouts: 8 s for read, 12 s for chart, 15 s for quant, 10 s for others;
  - then `askFrame` posts `{rid, __ttCopilotCtx:1}` or `{rid, __ttCopilotCmd:1, cmd:args}` to the active iframe (target "*") and waits for `__ttCopilotCtxResult`/`__ttCopilotCmdResult` with a matching rid;
  - reply timeouts: ctx 3000 ms; chart 3500 ms, or 30000 ms for applyCustomCode; quant 30000 ms; other tabs 6000 ms;
  - the reply sender must be `*.turtletrading.vn`. Chart commands are refused unless `activeKey === "chart"` ("Chưa ở tab Chart…").
- **Chart ctx snapshot**: symbol, timeframe, source, lastPrice, lastBar {o, h, l, c, volume}, changePct (2 decimals, vs the previous close), barsLoaded, indicators [{id, type, period}], customIndicators [{name, hidden, result, code ≤4000}], customIndicatorLimit 8, strategy, paneCount, chartType, favoriteTimeframes, layout {template, activePane, panes[{symbol, timeframe, chartType}]}, mtf {enabled, direction, hasData}, sync {symbol, timeframe, time}, watchlists [{name, count}], activeWatchlist, watchlist (≤60, section headers removed).
- **Chart command semantics**:
  - setSymbol: normalise the symbol; apply to every pane if sync-symbol is on, else to the active pane;
  - setTimeframe: `pickTf`;
  - addIndicator: must exist in `INDICATOR_DEFS`; optional `{period}`;
  - removeIndicator: by id, else the first of that type;
  - setIndicatorParams: by id, else type; sets period/params, then re-attaches and saves;
  - setChartType: whitelist;
  - setLayout: template, or panes mapped `{1:"1", 2:"2v", 3:"3v", 4:"4-2x2", 6:"6-3x2"}` (default "1");
  - setPaneSymbol: paneIndex (default: active pane);
  - toggleFavoriteTimeframe;
  - setMTF: `enabled !== false`;
  - setSync: kind maps to syncInt / syncTime / syncSym;
  - add/remove/switch watchlist (by index or name);
  - getCustomCodeGuide: returns the LLM guide text;
  - applyCustomCode: strips code fences; requires an active pane, a time-axis chart and loaded bars; test-runs the code (worker, 8 s timeout) on the active pane's bars; on error returns the line error. Then updates the indicator with the same name, or adds it (max 8 per pane, name ≤40);
  - removeCustomCode: by name, or the only one present.
  - Each reply is `{ok, msg}` in Vietnamese.
- **Alerts are not exposed to the AI.** No tool creates or deletes price alerts.
- **Pine hand-off**: the chart's code modal posts `{__ttCopilotAsk:1, rid, text}` to the parent (target "*"). The hub accepts it only from `*.turtletrading.vn`, acks with `{__ttCopilotAskAck:1, rid}`, opens the panel, fills in up to 30000 chars and auto-sends if a key exists. With no ack within 1500 ms, the chart falls back to copying the prompt.
- Copilot button 💬: draggable; position `tt_copilot_btnpos` {left, top} is per device and clamped to the viewport.
- Evidence: HUB2977-HUB2989, HUB3048-HUB3153, HUB3466-HUB3520, L8899-L9035, L7095, L12126-L12144
- REA review evidence: EA1 `ev_be12e5f12f35…`, EA3 `ev_71bc4a196cbe…`, E3 `ev_bf707a916c03…`

## Built-in strategy overlays

### AUTH-47. [STRAT-1] Strategy tab: three built-ins plus "re-apply last Quant strategy", one strategy slot per pane
- The indicator menu tab bar reads `Indicator · (Onchain) · Định giá · (Structure) · Strategy · Đang bật`. This extends #33.
- The Strategy tab holds a `menu-grid` with one button per `STRAT_LIST` entry, in this order: `{id:"sonic", label:"SONIC R"}`, `{id:"bob", label:"BOB VOLMAN"}`, `{id:"nine", label:"9 Lines"}`. Click → `pane.setStrategy(id, label)`.
- If the Quant source store holds anything (QSTRAT-2/AUTH-61), an extra button appears: `📥 Từ Quant (gần nhất)`. Its tooltip is "Strategy gần nhất bấm Apply to Chart bên quant.turtletrading.vn — source chỉ nằm trên máy này". It applies the LAST inserted source of `chart2_stratcode_v1` as `"STRATEGY (Quant)"`. If that source has been evicted, the toast is `Không còn source strategy trên máy này — Apply lại từ Quant`.
- Each pane has exactly one strategy slot (`pane.strat`). Built-in and Quant strategies share it, so adding one first calls `clearStrategy()` on whatever is there.
- New slot defaults: `signalMode:"last"`, `signalLimit:5`.
- Chart types without a time axis (Renko/P&F/Kagi/Line Break):
  - Adding a strategy is refused with the toast `Strategy không khả dụng trên chart phi thời gian — đổi Kiểu về Nến/Bars/Line`.
  - An existing strategy keeps its state but draws nothing.
  - The whole menu is replaced by "Indicator / Strategy / Overlay không khả dụng trên chart phi thời gian (P&F, Renko, Kagi, Line Break)…".
- Built-in parameters are fixed on the server. The client knows only the labels; the signal rules (Sonic R EMA "dragon" band, Bob Volman price action, 9 Lines) are NOT in the client. The comments only reveal that Sonic and Bob use `ema_slow=1200`.
- Evidence: L3728-L3730, L7164-L7170, L11426-L11443, L11510-L11517, L11575-L11576, L7222-L7225.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-48. [STRAT-2] Built-in compute = POST /api/strat-overlay (same origin), browser draws geometry only
- Request: `POST /api/strat-overlay`, `content-type: application/json`, body `{strat: "<sonic|bob|nine>", key: "<sym>:<tf>", bars: [[time, open, high, low, close, vol||0], …]}`. `time` is unix seconds and the bars are ascending.
- Response (JSON), as consumed by the renderer:
  - `declared: {name: {pts: [[t, v], …], color, lineWidth, pane}}`
  - `manual: {name: [{time, value} | {brk: true}]}`
  - `manualConfig: {name: {color, lineWidth, lineStyle, pane, type}}`
  - `fills: [{a: manualName, b: manualName, color}]`
  - `trades: [{openTime, closeTime, entry, exit, side: 1|-1, pnl, partial?}]`
  - `pos: {openTime, entry, side} | null`
  - optional `error` (string) and `drawings`
- Failure: if `!r.ok` the client throws `"overlay " + status`. The legend value becomes `lỗi: overlay 500` (generally `"lỗi: " + message`), but only if the request is still the current one (`st._seq === seq`).
- Nothing is POSTed when there are fewer than 3 bars.
- BackCom must compute these strategies itself, because the reference server must never be called. The rules need a separate spec or live observation of geometry on fixed data.
- Evidence: L7243-L7270, L7327-L7362.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-49. [STRAT-3] Warm-up deep history for crypto (compute input ≠ display window)
- When the pane source is `crypto` or `hip3` and the display has fewer than 1400 bars, the client fetches a deep history of 1600 bars (`fetchHL(sym, tf, null, 1600)`) just for the compute run. The comment explains why: "~1600 bars warms ema_slow=1200 + leaves room for trades".
- The deep cache lives on the PANE (`_stratDeep = {key: sym+":"+tf, t: lastBarTime, p: promise, bars}`), so every layer shares one fetch.
- The cache is reused while the key matches and the cached last bar is at least the display's last bar time.
- If the deep fetch returns no more bars than the display has, or fails, the client falls back to the display bars.
- Results line up with the display by time:
  - Sub-pane points outside the display window are dropped.
  - Drawings before the window are placed at `round((t − t0)/avgSpacing)` logical bars.
- Non-crypto sources POST the display bars as they are.
- Evidence: L7222-L7242, L645-L647, L7306-L7311, L7394.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-50. [STRAT-4] When strategy and custom-code layers re-run (no per-tick recompute)
- `_reattachStrat` (full re-run) is triggered by:
  - first data load
  - a symbol or TF change
  - a bar-style rebuild
  - un-hiding a layer
  - a change of TF-visibility settings
- Each re-run clears the old geometry, sets the legend to `đang tải…`, and POSTs (built-in) or runs the code (custom).
- `_stratTick` on every data update re-runs only when the last bar's `time` differs from `_lastBarTime`, i.e. a new bar opened. Otherwise it only refreshes the open-position % badge (STRAT-9/AUTH-55) and the forming bar's `barcolor` (CODE-17/AUTH-82).
- Layers that are hidden, or whose TF falls outside their visibility range, neither re-run nor refresh the badge. They catch up when shown again.
- Race guard: each run bumps `st._seq`. A response is dropped when the layer was removed or the `sym:tf` changed. A superseded response is dropped ONLY if something is already drawn; otherwise it is rendered anyway, so a reload never stays blank.
- `_rerunStrat` (after a code or param edit) re-runs without tearing down series, so sub-panes keep their position.
- Evidence: L7206-L7221, L7138-L7144, L7243-L7256, L7582-L7588, L5712, L5785, L5963, L7163.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-51. [STRAT-5] Lines: declared series and manual broken polylines
- **Declared lines.** Each `declared` line becomes an LWC `LineSeries` with:
  - `color: override||d.color||"#888"` and `lineWidth: override||d.lineWidth||1`
  - `priceLineVisible:false, lastValueVisible:false, crosshairMarkerVisible:false`
  - pane `d.pane`; a pane ≥1 is a NEW sub-pane (see CODE-15/AUTH-80)
  - data = points with finite values only
- **Manual lines on pane 0.** These are NOT `LineSeries`. They all go into one `StratLines` primitive on the price series:
  - polylines are drawn with `lineJoin:"round"`
  - a dashed line uses `[4,3]`, scaled by the pixel ratio
  - zOrder is `"normal"`
- **Segment splitting** (`stratSplitLines`). A new segment starts:
  - after a `{brk:true}` marker
  - after a null or non-finite value
  - when the time gap exceeds `1.5 × barSpacing`, where `barSpacing = max(1, bars[1].time − bars[0].time)`
  - Single-point segments are kept. See vector STRAT-V1.
- Series are reused across re-runs by key (`"d:"+name`, `"m:"+name`, same constructor, same pane). Unused series are removed.
- Evidence: L3731-L3744, L3345-L3393, L7286, L7295-L7301, L7327-L7351.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-52. [STRAT-6] Fill bands between two manual lines
- `resp.fills[i] = {a, b, color}` → `stratFillSegs(manual[a], manual[b], barSpacing)` builds `[{time, top, bottom}]` segments, matching top to bottom by exact time.
- A segment breaks on `brk`, on a missing bottom, or on a gap greater than `1.5 × barSpacing`. Segments are drawn as `CloudPrimitive` bands at zOrder `"bottom"`.
- Only segments with at least 2 visible points are painted. See STRAT-V2.
- The user can turn the layer off with `style.fillOff`.
- Evidence: L3745-L3760, L7352-L7355, L2640-L2667.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-53. [STRAT-7] Trade entry/exit markers
- One `StratMarkers` primitive per layer, zOrder `"top"`. Exits are drawn first so entries sit on top.
- **Entry** (skipped when `partial`):
  - filled triangle pointing right at `(openTime, entry)`, width 10 px, half-height 5 px
  - colour `#26a69a` (side 1) or `#ef4444` (side −1)
  - text `BUY`/`SELL` in `11px sans-serif`, right-aligned 3 px left of the triangle
- **Exit** (when `closeTime` and `exit` are set):
  - triangle pointing left, colour `STRAT_EXIT_COLOR = "#c084fc"`
  - text in `10px sans-serif`, left-aligned: `EXIT BUY|SELL ±pnl`, or `TP½ ±pnl` for partial exits
- `stratPnlFmt` formats the pnl: |v| ≥ 1000 → `toFixed(0)`, ≥ 10 → `toFixed(1)`, else `toFixed(2)`. A `+` is prefixed when pnl ≥ 0. See STRAT-V6.
- If `resp.pos` exists and no trade has the same openTime/side/entry, an entry marker is added at `pos.openTime`, or at the last bar time when that is null.
- Turned off by `style.mkOff`.
- Evidence: L3773-L3820, L7356-L7362.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-54. [STRAT-8] Signal view: all / last N / active-only
- `signalMode ∈ {all, last, active}`. `signalLimit` is clamped to 1..100 (default 5). Invalid saved modes fall back to `"all"`.
- `last`:
  - Take the non-partial trades that have an openTime, sorted by openTime.
  - The cutoff is the openTime of the Nth from the end. With N or fewer trades, nothing is cut.
- `active`: the cutoff is `pos.openTime`. With no open position the cutoff is +∞, so no trades and no manual points are shown.
- Trimming applies to the trades AND to every manual line: points with `time >= cutoff` are kept, and `brk` markers are always kept. Declared lines and fills are not trimmed.
- These modes are only offered for the slot strategy, not for custom-code layers, which always use `"all"`.
- Vectors STRAT-V3, V4, V5.
- Evidence: L3761-L3772, L7075, L11877-L11879, L7103.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-55. [STRAT-9] Legend row and status text (no performance-stats panel)
- One legend row per layer, in pane 0, with the strategy first:
  - dot `#a78bfa`; for a code layer, the colour of its first line
  - name = label, plus ` ✎` when param overrides exist
  - eye (hide), ⚙ (settings modal) and ✕ (remove) controls
- Value text states:
  - `đang tải…` while running
  - `— (ẩn ở khung này)` outside its TF range
  - `lỗi: <msg>` on error or when `resp.error` is set
  - `⚪ no pos` when there is no open position
  - otherwise `🟢 LONG +x.xx%` or `🔴 SHORT −x.xx%`, where pnl% = `(lastClose − entry)/entry × 100 × side`, refreshed from the last close on every tick with no re-run (STRAT-V7)
- There is NO win-rate, profit-factor or equity readout in the chart. Those exist only in Quant (HUB3002).
- `.strategy-badge` CSS (purple pulse badge, classes long/short/flat/err, sb-pnl-up/down) is still in the stylesheet, but no script uses it: it is a leftover.
- Evidence: L6992-L6994, L7055-L7058, L7558-L7580, CI909-CI926, HUB3002.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-56. [STRAT-10] Strategy / custom-layer settings modal (reuses #ind-modal)
- Title: `Strategy — <label>`, or `Chỉ báo custom — <label>` for a code layer. Only the tabs Inputs / Style / Hiển thị are visible, and Delete is hidden.
- The generic Color / Width / Opacity / Line-style / Last-value fields are hidden.
- The modal opens on the `style` tab for a built-in and on `inputs` for a custom layer.
- **Inputs, built-in:** text "Strategy built-in chạy trên server, tham số cố định. Sang tab Style để đổi màu/độ dày/ẩn lớp, hoặc Hiển thị để giới hạn khung thời gian."
- **Inputs, slot strategies (built-in and Quant):**
  - select `Tín hiệu trên chart` with options "Chỉ N tín hiệu cuối" (last), "Chỉ vị thế realtime còn hiệu lực" (active), "Toàn bộ lịch sử" (all)
  - a number field `Số tín hiệu cuối` (1..100)
- **Inputs, custom layers:** one number field per parsed param (QSTRAT-4/AUTH-63), plus the button `✍️ Mở trình sửa code`.
- **Style tab:**
  - one row per drawn line: an on checkbox, a colour input, width 1-5, and an `đứt` (dashed) checkbox for manual lines only
  - the row list is the union of the names drawn last time and the names that already have overrides
  - "Lớp khác" holds three checkboxes: `Vùng tô (fill)` (only if fills exist), `Hình vẽ (label/line/box/table/shape/nền/màu nến)` (only if drawings exist), `Marker vào/ra lệnh`
- **Save rules:**
  - An override is stored only when it differs from the server or code default. `style = {d:{name:{off?,c?,w?}}, m:{name:{off?,c?,w?,dash?}}, fillOff?, mkOff?, drawOff?}`, or null.
  - A TF-visibility change → full reattach.
  - A param change → re-run.
  - Otherwise → redraw from the cached response, with no compute or POST.
- Evidence: L11859-L11920, L12163-L12207, CI1617-CI1637.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-57. [STRAT-11] "Áp mọi chart" for the slot strategy
- The checkbox `Áp mọi chart` is shown only when the modal is editing `pane.strat`; custom-code layers cannot be broadcast.
- On Apply, every other pane that has a time axis gets:
  - the same strategy (same builtin id, or same Quant hash)
  - `label`, `hidden`, `signalMode`, `signalLimit`, `style` and `tfVis` copied
  - `pov` copied too, for custom strategies only
- The settings are set BEFORE attaching, so there is one compute per pane. Non-time panes are skipped.
- Toast: `Đã áp <label> cho <n> chart khác`, plus ` · bỏ qua <k> chart không theo thời gian` when some were skipped.
- Evidence: L11917, L12205, L12375-L12393, CI1636.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-58. [STRAT-12] Per-timeframe visibility for strategy and code layers
- `st.tfVis` uses the indicator TF-visibility model (`{MINUTES|HOURS|DAYS|WEEKS|MONTHS: {on, min, max}}` over the number inside the unit). A missing config means visible everywhere.
- Rules:
  - a muted category hides every TF in it
  - otherwise the layer is visible when `min ≤ n ≤ max`
- Outside the range, the layer neither draws nor computes, and the legend shows `— (ẩn ở khung này)`.
- Modal hint: "Hiện strategy theo khung thời gian. Ngoài phạm vi = không vẽ và KHÔNG chạy tính toán." This extends #38. Vector STRAT-V8.
- Evidence: L41-L56, L7215, L7278, L11913, L12200-L12204.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-59. [STRAT-13] Slot persistence in cell state
- `cell.strat` is either `{builtin, label, hidden, style, tfVis, signalMode, signalLimit, psf?}` or `{custom:true, ch, pov, label, hidden, style, tfVis, signalMode, signalLimit, psf?}`. It is saved on every change and written into the chart2 state blob. This extends #57.
- `psf = {subPaneN: stretchFactor}`, rounded to 4 decimals.
  - It records the user-dragged height of each strategy sub-pane before removal.
  - It is reapplied when the pane is rebuilt.
  - When a NEW sub-pane appears, the price pane's factor is restored.
- On load (`loadStrat`):
  - The saved style, tfVis, signal mode and psf are restored.
  - A custom slot whose source hash is missing on this device is dropped (`strat = null`) rather than shown as a dead row.
- Evidence: L7071-L7091, L275-L279, L7188-L7193, L7366-L7368.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

## Quant strategy import (#strat=)

### AUTH-60. [QSTRAT-1] `#strat=<base64>` intake on boot
- After the first `apply()`, the boot code matches `location.hash` against `/strat=([^&]+)/`.
- Decoding: `code = decodeURIComponent(escape(atob(decodeURIComponent(m[1]))))`, i.e. URL-decode, then base64, then UTF-8. The Quant side therefore encodes as `encodeURIComponent(btoa(unescape(encodeURIComponent(code))))`.
- The hash is removed at once: `history.replaceState(null, "", location.pathname + location.search)`, so F5 does not re-apply.
- If the code is non-blank, it is applied to the active pane, or `panes[0]`, as `setStrategyCode(code, "STRATEGY (Quant)")`.
- A decode error is caught and logged as `[chart2] strat từ hash`, with no toast. Boot continues.
- Rationale stated in the source: a URL fragment is never sent to a server.
- Hub path (inferred, needs live confirmation): Quant posts `{__ttGo:true, key:"chart", url:"https://chart.turtletrading.vn/…#strat=…"}`. The hub calls `activate("chart", url)`, adds `?chart2=` (withBlob) and `?hubtheme=` through `new URL`, which keeps the fragment, and loads a fresh iframe with that src. The hub's only Quant-specific code is a key/value store relay (`__ttQuant` getAll/set/del).
- Vectors QSTRAT-V1, V2.
- Evidence: L8833-L8845, HUB355-HUB372, HUB376-HUB393, HUB763-HUB772, HUB855-HUB935.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-61. [QSTRAT-2] Local source store `chart2_stratcode_v1` (hash → code, LRU 24)
- `localStorage["chart2_stratcode_v1"] = {hash: code}`. The source never goes into the state blob; the cell holds only `ch` (the hash).
- Hash: `h = 5381`; for each char `h = ((h × 33) ^ charCode) >>> 0`; result = `h.toString(36) + "-" + length.toString(36)`. Example: `"abc"` → `375fut-3`.
- Put:
  - an existing key is deleted, then re-inserted at the end (newest last)
  - while the store holds 24 or more keys, the oldest key is evicted
  - `STRAT_CODE_MAX = 24` covers the sources of every active custom layer (8 per pane × panes) plus a few recent ones
- The store is shared by Quant strategies AND editor custom indicators. "Last" (for 📥) = the last key.
- Lost source at run time gives the legend `lỗi: mất source strategy trên máy này — bấm Apply to Chart lại từ Quant`, or `lỗi: mất source trên máy này — dán lại code` for a code layer.
- Vectors QSTRAT-V3, V4.
- Evidence: L3832-L3846, L7077-L7079, L7260-L7262.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-62. [QSTRAT-3] Client-side execution of the Quant strategy (same response contract as built-ins)
- `setStrategyCode(code, "STRATEGY (Quant)")` sets the slot to `{custom:true, code, ch, label, pov:null, signalMode:"last", signalLimit:5}`.
- It runs through `codeRun(stratEffCode(st), bars)`. This is NOT wrapped with the `pine.*` library; only `isCode` layers are (CODE-9/AUTH-74).
- It runs in the same worker as custom indicators (CODE-7/AUTH-72). The response is the same shape as STRAT-2/AUTH-48, plus optional `drawings`, and goes through the same renderer.
- Bars sent: `{time, open, high, low, close, volume: vol||volume||0}`.
- Quant strategies can place orders (`ctx.buy_market`/`sell_market`/`close_all`; the runtime is not saved), which produce trades and pos → BUY/SELL markers and the pnl badge.
- A layer with no orders and some plots shows the last values of its lines instead of `no pos` (CODE-18/AUTH-83).
- Evidence: L3822-L3831, L3910-L3917, L7171-L7177, L7260-L7263, L7559-L7567.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-63. [QSTRAT-4] Editing parameters by rewriting the source literal (Quant Params-panel parity)
- Parse (`stratParseParams`), using two regexes:
  - bracket form: `/ctx\.params\[(?:"([^"]+)"|'([^']+)')\]\s*=\s*(-?\d+(?:\.\d+)?)/g`
  - dot form: `/ctx\.params\.([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(-?\d+(?:\.\d+)?)/g`
  - The bracket pass runs first. The first occurrence of a name wins. Only numeric literals count.
  - Output order: bracket params, then dot params. See QSTRAT-V6.
- Each param becomes a number input (`step="any"`, max-width 110 px) with the label "mặc định <def>".
- Hint: "Đổi số ở đây = vá thẳng literal trong source rồi chạy lại… Để trống ô = quay về mặc định."
- Save: `pov[name] = v` only for finite values that differ from the default. An empty `pov` becomes null. A change triggers a re-run.
- Run: `stratInjectParams` replaces EVERY matching `ctx.params[...] = <num>` and `ctx.params.name = <num>` literal with the override. It does not assign after `onInit`, because derived values captured inside `onInit` must change too. See QSTRAT-V7.
- When the code changes, `pov` is reset to null. The legend name gets ` ✎` while overrides exist.
- No params found → "Code này không khai báo tham số dạng `ctx.params.x = <số>` trong onInit — không có gì để chỉnh…".
- Evidence: L3918-L3939, L11867-L11876, L12171-L12180, L7132.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-64. [QSTRAT-5] Cross-device source relay through the hub state blob (privacy-relevant)
- On every state post to the hub (debounced 600 ms, or immediately on hide), `codeSrcOf(state)` collects `{hash: source}` for every custom code layer and every custom slot strategy across all cells, in cell order. It is attached as `codeSrc` in the LZ-compressed `chart2` blob.
- Over the 30,000-char cap, `codeSrc` is dropped FIRST, then draws, then indDefaults/drawDefaults, then watchlists.
- On boot, `?chart2` → `codeSrcAdopt` stores each entry ONLY if `stratCodeHash(code) === key` and the key is not already stored. Corrupt or truncated sources are ignored. `codeSrc` is then deleted from the state. See QSTRAT-V5.
- Privacy consequence (contrary to the fragment rationale):
  - The hub replays `chart2` as a QUERY parameter of the chart iframe URL, so it reaches the chart server's request line.
  - It is also part of the hub's opt-in device-sync push (`/api/sync/push`). Only the `quant` sub-key is excluded, and any sub-object over 150 KB is stripped.
- For BackCom: keep sources local, or sync them only explicitly.
- Evidence: L3847-L3863, L9148, L10640-L10666, HUB444-HUB458, HUB1449-HUB1460, HUB1569.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-65. [QSTRAT-6] Migration: editor code saved in the strategy slot becomes a custom-code layer
- During pane construction (`loadCodes`, which runs after `loadStrat`): if the slot is custom and its label is not `"STRATEGY (Quant)"`, it is moved into `pane.codes` and the slot is cleared. The state is written straight into the cell.
- Editing a slot strategy from the code editor keeps it in the slot (`setStrategyCode(code, name)`).
- When the editor opens on a Quant slot, the name field is emptied.
- Evidence: L7109-L7118, L5202-L5203, L12095, L12120.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

## Custom code / Pine-like indicator engine and editor

### AUTH-66. [CODE-1] Entry points
- First row of the Indicator tab: a full-width button `</> Chỉ báo custom / Pine`, tooltip "Tự viết chỉ báo, hoặc dán Pine Script để Rùa AI chuyển". It opens the editor for a NEW layer.
- "Đang bật" tab: each layer is one row. The dot is `#22d3ee` for code and `#a78bfa` for a strategy, followed by the label and ` ✎` when overrides exist, then the controls:
  - `✎` (Sửa code), for custom layers only
  - `⚙` ("Cài đặt chỉ báo" or "Cài đặt strategy")
  - `×` ("Gỡ chỉ báo" or "Tắt strategy")
- Legend ⚙ → settings modal → `✍️ Mở trình sửa code`.
- Rùa AI tool calls (CODE-21/AUTH-86).
- Evidence: L11451, L11533-L11541, L11577-L11579, L11906-L11909.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-67. [CODE-2] Editor modal: layout, tabs, keys
- The DOM is built once by JS (`#cc-modal`, a `.modal-backdrop`) and inherits the theme CSS variables. The box is `660px` wide, max `94vw`.
- Head: `Chỉ báo custom / Pine` with a ✕ button.
- Tabs: `Code` | `Chuyển từ Pine` | `Hướng dẫn`.
- **Code tab:**
  - a slot note (amber, hidden when empty)
  - `Tên` input (maxlength 40, placeholder "Chỉ báo custom")
  - a row with the `Chèn mẫu…` select, the `Code gần đây` select and the button `＋ Chỉ báo mới`
  - a monospace textarea (`12px/1.45`, height `42vh`, min 200 px, vertical resize, `tab-size:2`, no wrap) whose placeholder is an EMA-20 example
  - a status line: dim by default, `ok` = `#26a69a`, `err` = `#ef5350`
- **Pine tab:**
  - help text, a Pine textarea, the buttons `🐢 Nhờ Rùa AI chuyển` (primary) and `📋 Copy prompt (AI khác)`
  - its own status line
  - a note: "Rùa AI dùng API key của chính bạn…"
- **Footer:** `Gỡ khỏi chart` (visible only if the layer is applied), a spacer, `Đóng`, and `▶ Chạy & áp lên chart` (primary). Run and Remove are hidden outside the Code tab.
- **Slot note texts:**
  - `Đang sửa "<label>" trên <SYM> <tf> — bấm Chạy để cập nhật.`
  - `Khung này đã đủ 8 chỉ báo custom — gỡ bớt một cái để thêm.`
  - `Thêm chỉ báo mới vào <SYM> <tf> (đang có k/8).`
- **Keys:**
  - Tab inserts 2 spaces in the code and Pine textareas
  - Ctrl/⌘+Enter in the code textarea runs
  - Esc closes
  - a backdrop click closes only when more than 400 ms have passed since opening
- **Mobile (≤768 px):** inputs use 16 px font, and the textarea is `36vh`.
- `＋ Chỉ báo mới` → loads template[0], clears the name, sets status "Đang soạn chỉ báo mới — bấm Chạy để thêm vào khung."
- `Gỡ khỏi chart` → removes the layer; status "Đã gỡ "<label>" khỏi khung này (code vẫn còn trong ô và trong danh sách gần đây)." If the layer was never applied: "Chỉ báo này chưa áp lên chart."
- Evidence: L11974-L11994, L11995-L12061, L12063-L12081.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-68. [CODE-3] Built-in templates (insert with undo)
- The `Chèn mẫu…` select lists `CODE_TEMPLATES`:
  1. `ema-band` "EMA + dải ATR (trên giá)": params len=50, mult=2; `fill_band("Trên","Dưới","blue")`; plots EMA yellow (width 2), Trên/Dưới blue at `e ± mult·ATR(14)`.
  2. `rsi-pane` "RSI + ngưỡng (khung phụ)": len=14; RSI purple on pane 1 (width 2); 70/30 gray dashed on pane 1.
  3. `macd-hist` "MACD histogram 2 màu (khung phụ)": `macd(12,26,9)`; "Hist +" teal and "Hist −" red histograms (each NaN on the other sign); MACD blue; Signal orange; all on pane 1.
  4. `custom-series` "Tự tính trên chuỗi riêng (pine.*): linreg, ema, close[n]": a squeeze-momentum style `linreg(close − avg(highest(high,n), lowest(low,n)), n, 0)` as a 2-colour histogram on pane 1; `pine.ema(vals,9)` orange on pane 1; Momentum 10 = `close − close[10]` cyan on pane 2.
- Choosing a template (or a recent entry) replaces the textarea. If the old content was non-blank and different, the status shows "Đã thay code." with a `↶ Hoàn tác` button that restores it ("Đã hoàn tác.").
- Template[0] is the default content of a new editor.
- Evidence: L4034-L4084, L12032-L12037, L12094.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-69. [CODE-4] Recent list (12), drafts, and keeping Quant code out of the editor
- `localStorage["chart2_customcode_recent_v1"]` = array of hashes, newest last, max `CODE_RECENT_MAX = 12`. `codeRecentAdd` de-duplicates, then pushes. See CODE-V13.
- An entry is added on `addCode` and on `updateCode` for code layers only. Quant strategies are never added. The 2026-10-13 rationale: picking one would turn a private Quant strategy into a custom indicator whose code then goes into Rùa AI's context and so to an external LLM.
- The recent select lists hashes still in the store, newest first:
  - placeholder `Code gần đây (N)`, or `Code gần đây — chưa có`
  - option label = the first non-empty trimmed line with a leading `//` stripped, cut to 60 chars
- Drafts: `localStorage["chart2_codedraft_v1"] = {code, name, pine}`, saved 400 ms after any input in the three fields.
- When opening for a NEW layer, the draft code is restored unless:
  - (a) it equals the code of a layer already in the pane, ignoring fences and whitespace, or
  - (b) its hash is in the source store but not in the recent list, i.e. it is a Quant strategy
  - In both cases template[0] is used instead.
- The draft Pine text is restored when the Pine box is empty.
- Help-text inconsistency: it says "Code lưu trên trình duyệt này (6 code gần nhất)", but the constant is 12. This extends #58.
- Evidence: L4085-L4093, L7127, L7133, L12082-L12105, L11971.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-70. [CODE-5] Run & apply flow (editor)
- Order of checks, each with its error status:
  1. Strip code fences: `/```[a-zA-Z]*[ \t]*\n([\s\S]*?)```/` takes the first fenced block, so a whole AI answer can be pasted. The textarea is updated to the stripped code.
  2. Empty → "Ô code đang trống — chèn một mẫu hoặc dán code."
  3. Non-time chart → "Khung đang ở kiểu Renko/P&F/Kagi/Line Break — đổi Kiểu về Nến rồi chạy lại."
  4. No bars → "Chart chưa tải xong nến — thử lại sau vài giây."
- Then the status shows "Đang chạy…" and `codeTryRun(code, pane._data)` runs a test on the pane's bars without touching the chart.
- On failure → `Lỗi: <message> (dòng N)`.
- If the run succeeds but draws nothing (no lines, no trades, no drawings) → "Code chạy được nhưng không vẽ gì — thiếu ctx.plot(...) / pine.label… trong onBar, hoặc mọi giá trị đều NaN/null."
- On success:
  - an existing layer → `updateCode` (or `setStrategyCode` for the slot)
  - otherwise → `addCode`; if the pane is full → "Khung này đã đủ 8 chỉ báo custom — gỡ bớt một cái rồi chạy lại."
  - status: `✓ <summary> — đã thêm vào|cập nhật trên <SYM> <tf>.`
- A run sequence number drops stale results.
- The applied layer then runs again through the normal pipeline, so the code runs twice.
- Evidence: L4098, L4273-L4281, L12107-L12126.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-71. [CODE-6] Layer model: one strategy slot plus up to 8 custom codes per pane
- `pane._layers()` = `[strat (lid "s")] + codes (lid "c1", "c2", …, a per-pane counter)`. Every layer runs through the same fetch/run → `_renderStratOverlay` pipeline.
- `CODE_MAX = 8` per pane. Over the limit: toast `Tối đa 8 chỉ báo custom mỗi khung`.
- Non-time chart: toast `Chỉ báo custom không khả dụng trên chart phi thời gian — đổi Kiểu về Nến/Bars/Line`.
- Code layer object: `{lid, custom:true, isCode:true, code, ch, label (default "Chỉ báo custom"), pov, hidden, style, tfVis, signalMode:"all", signalLimit:5}`.
- Remove → detach the geometry, splice the layer out, save, rebuild the menu and legend.
- Hide → the eye toggles every series, primitive, marker plugin, table DOM node and barcolor series of that layer.
- Evidence: L7092-L7136, L7145-L7163.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-72. [CODE-7] Worker sandbox and job protocol
- Worker: `new Worker("/strategy/code-worker.js", {type: "module"})`, one shared worker per page, created lazily.
- If construction fails → `trình duyệt không chạy được worker: <msg>`.
- Messages:
  - worker → main: `{ready:true}` once, after the engine and wasm (~400 KB) load
  - main → worker: `{id, code, bars}`
  - worker → main: `{id, resp}` or `{id, error: {message, stack}}`
  - A `resp.error` string is also treated as a failure.
- Queue: a FIFO with one job at a time, so the timer measures that job only. Ids increase.
- Timeouts:
  - `CODE_LOAD_TIMEOUT = 25000` ms until ready. When it expires, the worker is killed and ALL queued jobs fail with `engine tải quá lâu — kiểm tra mạng rồi thử lại`.
  - An `onerror` before ready → `không tải được engine[: msg]`, and all jobs fail.
  - `CODE_RUN_TIMEOUT = 8000` ms per job. On expiry the worker is terminated (the only way to stop synchronous code). Only the current job fails, with `Code chạy quá 8 giây nên đã bị dừng — gần như chắc chắn có vòng lặp không thoát (while/for thiếu điều kiện dừng), hoặc tính quá nặng trên mỗi nến.` The rest of the queue is re-enqueued on a fresh worker.
- If `postMessage` throws, the job fails and the next one starts.
- Guide limit text: about 1600 bars per run; no import, fetch, DOM or localStorage inside user code.
- The worker cannot read the page's login data or settings (help text).
- Evidence: L3864-L3917, L3948, L4023, L11968-L11972.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-73. [CODE-8] Error text with user line numbers
- `codeErrLine(e)`: match `/(?:<anonymous>|Function):(\d+):\d+/` in `e.stack`; line = `max(1, n − 2)`, because `new Function` adds 2 header lines.
- `codeErrText(e)` = `message + " (dòng N)"` when a line was found. Example: stack `<anonymous>:7:12` → "x is not defined (dòng 5)" (CODE-V3).
- The `pine.*` library is appended AFTER the user code, so line numbers stay aligned.
- Pipeline errors show in the legend as `lỗi: <text>`.
- Evidence: L4094-L4096, L4118, L7257-L7262.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-74. [CODE-9] Program contract and the `codeWrap` wrapper
- `function onInit(ctx)` is optional and runs once before the first bar. `function onBar(bar, ctx)` is required and runs oldest → newest.
- `bar = {time (unix s), open, high, low, close, volume}`.
- Variables declared outside the functions persist across bars (Pine `var`) and reset on every re-run, because each run evaluates the source fresh.
- `codeWrap(code)` = code + `;var pine = (<codePineLib source>)();` + a guard that wraps the user's `onBar`, so `pine._push(bar, ctx)` runs before every user call.
- If `onBar` is declared with `const`, it cannot be wrapped: the code still runs, but the `pine.*` history arrays stay empty.
- `_push` also installs `ctx.__ttDraw = pine._collect`, which the worker reads after the last bar to obtain `resp.drawings`. This is inferred from the comment; the worker is not saved.
- Wrapping applies to editor/Rùa AI code layers only, not to Quant strategies.
- Vector CODE-V10 runs a wrapped program against a stub ctx.
- Evidence: L3950-L3955, L4122-L4150, L4268-L4272, L7262.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-75. [CODE-10] `ctx.*` API surface (documented contract; implementation in the unsaved runtime.js)
- `ctx.plot(name, value, color?, pane?, lineStyle?, lineWidth?, type?)`:
  - `name` must be unique. A NaN/null value means no point, which breaks the line.
  - Colour names: `green|teal|red|blue|sky|cyan|yellow|gold|orange|purple|pink|magenta|lime|white|gray`, or hex/rgba. The colour is FIXED by the first plot call.
  - `pane`: 0 = price pane; 1, 2, … = one separate sub-pane per number.
  - `lineStyle`: 0 solid, 2 dashed. `lineWidth`: 1-4.
  - `type`: `"line"` (default) or `"histogram"` (pane ≥1 only).
- `hline(70)` → `ctx.plot("70", 70, "gray", 1, 2)`.
- `ctx.fill_band(nameA, nameB, color)` in `onInit`, pane 0 lines only.
- `ctx.color(name, alpha)` → an rgba string.
- `ctx.params.<name> = <number>` in `onInit` declares an editable numeric input. Booleans become 0/1; strings stay constants.
- `ctx.bar_idx()`, `ctx.n_bars()`; `barstate.islast` ≡ `ctx.bar_idx() === ctx.n_bars() − 1`.
- `ctx.htf(tf, indicator, params)` reads a higher TF of the SAME symbol, built-in indicators only:
  - tf ∈ `15m 30m 1h 4h 1d 1w 1M`
  - uses the last CLOSED HTF bar
  - must be called in onBar
  - example: `ctx.htf("1d","ema",{period:20})`
- Orders: `ctx.buy_market(size, sl?, tp?)`, `ctx.sell_market(size, sl?, tp?)`, `ctx.close_all()`.
- Per the help text, Quant's engine has many more functions (`ctx.declare`, `risk_size`, `position`, `evaluateBatch`, …). The `declared` response field corresponds to `ctx.declare`.
- Evidence: L3946-L4033, HUB3002.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-76. [CODE-11] `ctx.ta.*` built-in indicator catalogue (current-bar values on raw price)
- Every function returns the value at the current bar, or NaN before warm-up. It works on raw OHLCV only. `source ∈ "close"|"open"|"high"|"low"|"hl2"|"hlc3"|"ohlc4"`.
- Signatures and return values, as documented:
  - Moving averages: `sma|ema|rma|wma|hma|dema|tema(len, source?)`, `vwma(len)`, `alma(len, offset=0.85, sigma=6, source?)`, `linreg(len, offset=0, source?)`
  - Oscillators: `rsi(len=14, source?)`, `cci(len)`, `roc(len, source?)`, `williams_r(len)`, `mfi(len)`, `cmf(len)`, `obv()`, `ad_line()`, `ao()`, `tsi(long, short, source?)`, `uo(p1, p2, p3)`
  - Volatility: `atr(len)`, `tr()` (no args), `stdev(len, source?)`, `adx(len)` → `{adx, plusDI, minusDI}`
  - `macd(fast=12, slow=26, signal=9, source?)` → `{macd, signal, histogram}`
  - Bands: `bbands(len=20, std=2, source?)`, `keltner(len, mult, source?)`, `donchian(len)` → `{upper, mid, lower}`
  - `stoch(len=14, kSmooth=1, dSmooth=3)` → `{k, d}`; `stoch_rsi(rsiLen, stochLen, kSmooth, dSmooth, source?)` → `{k, d}`
  - Trend: `supertrend(len=10, mult=3)` → `{trend, upper, lower}`, `psar(step, max)`, `aroon(len)` → `{up, down}`
  - Extremes: `highest(len, source="high")`, `lowest(len, source="low")`, `vwap("session")`
  - `ichimoku(9, 26, 52, 26)` → `{tenkan, kijun, senkouA, senkouB, chikou}`
  - `pivot_high`/`pivot_low` exist but look ahead and return objects. The guide says not to use them for indicators.
- Formulas are in the unsaved runtime. For parity, reuse BackCom's indicator math (ledger #35/#36), and do a live spot-check against TradingView values.
- Evidence: L3972-L3982, L3990, L4171.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-77. [CODE-12] `pine.*` history arrays and series semantics
- Before every `onBar`, `pine._push(bar)` appends to `pine.open/high/low/close/volume/time` and to the derived arrays:
  - `hl2 = (h+l)/2`
  - `hlc3 = (h+l+c)/3`
  - `ohlc4 = (o+h+l+c)/4`
  - `tr = max(h−l, |h−prevClose|, |l−prevClose|)`; on the first bar (no finite previous close) `tr = h−l`
- `volume` defaults to 0. `pine.bar_index` = `close.length − 1`; it is −1 before the first bar. Arrays run oldest → newest, and the last element is the current bar.
- User series: declare `const xs = []` outside the functions, `xs.push(v)` on every bar (NaN included), then call `pine.fn(xs, …)`.
- NUMBER arguments: every `pine.*` function also accepts a number in place of an array. Each call site then keeps a hidden array, keyed by call order within the bar. The call-site index is reset at each `_push`.
  - This means the call must run on EVERY bar (not inside an `if` or after an early return), as Pine also warns.
  - Example (CODE-V14): `sma(v·2, 2)` and `sma(v, 3)` keep independent histories.
- Evidence: L4123-L4150, L3984-L3993.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-78. [CODE-13] `pine.*` ta helpers — formulas
- All of them return NaN when fewer than `n` values exist OR any of the last `n` values is non-finite (`tail`), except ema/rma (see below).
- Formulas:
  - `sum(a,n)` = Σ of the last n values. `sma` = sum/n.
  - `wma(a,n)` = Σ t[i]·(i+1) / Σ(i+1), where i=0 is the oldest of the window.
  - `stdev(a,n)` = √(Σ(t−mean)²/n), the biased version, same as Pine `ta.stdev`.
  - `highest`/`lowest` = max/min of the last n values.
  - `linreg(a,n,off=0)`: x = 0..n−1, slope `sl = (n·Σxy − Σx·Σy)/(n·Σxx − (Σx)²)` (0 if the denominator is 0); result = `(Σy − sl·Σx)/n + sl·(n−1−off)`.
  - `ema(a,n)`: α = 2/(n+1). `rma(a,n)`: α = 1/n.
    - Both are incremental per (array, kind+n), O(1) per bar.
    - Non-finite inputs are SKIPPED.
    - The seed is the SMA of the first n finite values; after that `v = α·x + (1−α)·v`.
  - `change(a,k=1)` = a[0] − a[k].
  - `at(a,k)` = `a[len−1−k]`; undefined or null → NaN.
  - `crossover(a,b)` = `a0 > b0 && a1 <= b1`. `crossunder(a,b)` = `a0 < b0 && a1 >= b1`. Comparisons with NaN are false.
  - `nz(x, y=0)` returns y for non-finite x. `avg(...)` = arithmetic mean of its arguments.
  - `pivothigh(a, L, R=L)` / `pivotlow`: candidate `c = len−1−R`; NaN if `c−L < 0` or `a[c]` is non-finite.
    - The candidate must be STRICTLY greater (high) or smaller (low) than every other value from `c−L` to the current bar.
    - It returns `a[c]` at the confirming bar, so there is no look-ahead.
- Vectors CODE-V5 … V9.
- Evidence: L4125-L4180.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-79. [CODE-14] `pine.*` drawing API (Pine label/line/box/table/plotshape/bgcolor/barcolor/linefill)
- Coordinates: x = bar index (`pine.bar_index` = the current bar; past and future indices allowed), y = price.
- **`pine.label(x, y, text, {color="#2962ff", textcolor="#ffffff", style="down"|"up"|"left"|"right"|"none", size="normal", pane=0})`**
  - setters: `set_x/y/text/color/textcolor/style/size`, `set_xy`
- **`pine.line(x1, y1, x2, y2, {color="#2962ff", width=1, style="solid"|"dashed"|"dotted", extend="none"|"right"|"left"|"both", pane=0})`**
  - setters: `set_x1/y1/x2/y2/color/width/style/extend`, `set_xy1`, `set_xy2`
- **`pine.box(left, top, right, bottom, {border_color="#2962ff", bgcolor="rgba(41,98,255,0.15)", border_width=1, border_style="solid", text="", text_color="#e6edf3", extend="none", pane=0})`**
  - setters: `set_left/top/right/bottom/border_color/bgcolor/border_width/text/text_color/extend`, `set_lefttop`, `set_rightbottom`
- Every label/line/box handle has `.delete()`.
- **`pine.table(id, position, cells?|opts?, opts?)`**
  - Calling it again with the same id edits the same table.
  - Default position `top_right`. Other positions: `top_left|top_center|top_right|middle_*|bottom_*`.
  - `opts {bgcolor, border_color, text_size}`.
  - `cells` = a rows×cols array of strings or `{text, bgcolor, text_color}`.
  - The handle has `.cell(col, row, text, {bgcolor, text_color})` (column first), `.clear()` and `.delete()`. `pine.table_cell(t, col, row, text, opts)` does the same as `.cell`.
- **`pine.shape(cond, {shape:"circle"|"arrowUp"|"arrowDown"|"square", location:"above"|"below"|"inbar"|"absolute", price, color="#2962ff", text, size="small", pane})`** marks the current bar when `cond` is truthy.
- **`pine.bgcolor(color, {pane})`** and **`pine.barcolor(color)`** mark the current bar. Falsy colour = no-op.
- **`pine.linefill(l1, l2, color="rgba(41,98,255,0.15)")`** has `set_color`, `get_line1`, `get_line2` and `delete`.
- Only the FINAL state is drawn.
- `_collect` caps:
  - labels, lines, boxes and fills: the 500 newest live (not deleted) of each
  - shapes: the 3000 newest
  - tables: 40 rows × 12 columns
  - bg and barc: no cap
- Objects with non-finite coordinates are dropped. A linefill is kept only if both of its lines survive.
- x is serialised as `{t: barTime}` when it falls within the bars, or `{f: barsIntoFuture}` beyond the last bar. Negative x is clamped to 0.
- Vector CODE-V10 shows the collected output.
- Evidence: L4181-L4266, L4004-L4017.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-80. [CODE-15] Plot rendering: price pane, separate sub-panes, gaps, series reuse
- Manual plots (`ctx.plot`) on pane 0 → the StratLines polyline primitive (STRAT-5/AUTH-51).
- `pane = n ≥ 1`:
  - Each distinct `n` gets its own NEW LWC pane, allocated in order of appearance (`B.panes().length`). Plots never land in another indicator's pane.
  - Data is spread over the display bar times: a bar with no value becomes whitespace `{time}`, and trailing whitespace is trimmed.
  - `type:"histogram"` → `HistogramSeries {color, priceLineVisible:false, lastValueVisible:false}`.
  - Otherwise → `LineSeries {color, lineWidth, lineStyle: dashed?2:0, …}`.
  - Because LWC lines in this build don't break at whitespace, a line WITH gaps keeps the series only for its price scale (`lineVisible:false`) and draws the visible line as a StratLines primitive attached to that series (dash `[4,3]`).
- Style overrides (`ov.c`, `ov.w`, `ov.dash`, `ov.off`) are applied per name.
- Series precision is fitted to the values.
- Evidence: L7291-L7326, L7346, L7371.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-81. [CODE-16] Drawing rendering: labels, lines, boxes, linefills, background
- One `CodeDrawPrim` per pane group, attached to the price series (pane 0) or to the layer's first series in sub-pane n. If sub-pane n has no `ctx.plot`, its shapes are skipped because there is no price scale.
- Two views:
  - `"bottom"`: bgcolor, painted as full-height rectangles one `barSpacing` wide, centred on the bar
  - `"top"`: boxes, then linefills, then lines, then labels
- x mapping: bar time → logical index of the displayed bar.
  - An unknown time → the next bar (binary search).
  - A time before the window → estimated from the average spacing.
  - `{f}` → `n−1+f`.
  - Logical values are rounded to integers before `logicalToCoordinate`.
- Line extend: the segment is extrapolated to x=0 and/or x=pane width.
- Dash patterns: `dashed` = `[6w, 4w]`, `dotted` = `[w, 3w]`.
- Linefill = the quad line1 (left→right) + line2 (right→left).
- Box: fill, then the border if `border_width > 0`, then centred text in `11px system-ui`. Extend right/left pushes the box to the pane edge.
- Label:
  - font `600 <fs>px system-ui`, with fs from `CODE_FS = {tiny:9, small:10, normal:11, large:13, huge:16, auto:11}`
  - padding 4, arrow 5, rounded rect radius 3, multi-line (`\n`), line height fs+2
  - arrow side by style: down = the label sits above the point; up = below; left/right = beside; none/center = no arrow, centred
- Vector CODE-V12.
- Evidence: L7375-L7479, L7521-L7536.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-82. [CODE-17] plotshape markers, barcolor overlay, tables as DOM
- **Shapes** become LWC series markers through `createSeriesMarkers(targetSeries, markers)`. Only bar times present in the data are used, sorted by time.
  - shape: contains "up" → `arrowUp`; "down" → `arrowDown`; "square" → `square`; anything else → `circle`
  - location: "abs" with a price → `atPriceMiddle`; "below" → `belowBar`; "inbar"/"in_bar" → `inBar`; else `aboveBar`
  - size map: `{tiny:.6, small:1, normal:1.4, large:2, huge:2.6, auto:1}`, default 1
  - text is passed through
  - Vector CODE-V11.
- **barcolor** applies only when the chart style is candles/hollow/heikin/bars.
  - It adds an extra Candlestick (or Bar) series on pane 0 holding only the coloured bars, with OHLC taken from the main series as displayed (so Heikin-Ashi is respected). Colour = body, border and wick.
  - The last call on a bar wins.
  - When the coloured bar is the forming one, its OHLC follows ticks (`_codeBarTick`).
- **Tables** are absolutely positioned DOM `<table>` elements inside the chart canvas host:
  - `z-index:4`, `pointer-events:none`, radius 4
  - position offsets of 6 px, plus the price-scale width on the right and the time-scale height at the bottom
  - cell padding `3px 7px`
  - default cell background `rgba(19,23,34,0.86)`, text `#e6edf3`
  - font from `CODE_FS[text_size]`
  - HTML-escaped
- Evidence: L7480-L7519, L7537-L7556.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-83. [CODE-18] Legend value and run summary for code layers
- `codeRunSummary(resp)`:
  - lines = each declared line's last point, plus each manual line's last finite value
  - `flat` = all values equal from the end, back to the first change
  - `stale` = the line's last time is earlier than the latest time across all lines
  - draws = the total count across labels/lines/boxes/tables/shapes/bg/barc/fills
  - trades = trades.length + (pos ? 1 : 0)
- Legend value for a custom layer with no trades and no position: up to 4 lines that are neither flat nor stale, formatted `name value`, joined with ` · `. Number format `codeNum`: |v| ≥ 1000 → 2 decimals, ≥ 1 → up to 3 decimals, else 4 significant digits.
- If no line qualifies: an empty value for code layers, `⚪ no pos` for Quant strategies.
- Summary text (editor status and Rùa AI reply): `Vẽ N đường: name [khung p] = v · …` (first 8 lines), plus ` · K hình vẽ` and ` · T lệnh` when non-zero.
- Vectors CODE-V2, V4.
- Evidence: L4097-L4117, L7559-L7567.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-84. [CODE-19] Pine → JS conversion contract (`CODE_GUIDE_LLM`) and "Copy prompt"
- `CODE_GUIDE_LLM` is the single API document the AI sees, returned by `getCustomCodeGuide` and embedded in the prompt. Header: `=== API CHỈ BÁO CODE — chart.turtletrading.vn ===`. Sections: CẤU TRÚC, VẼ, INPUT, CHỈ BÁO CÓ SẴN, THƯ VIỆN pine.*, HÌNH VẼ, STRATEGY, CHƯA HỖ TRỢ, GIỚI HẠN, VÍ DỤ.
- Key rules:
  - plain JS; "KHÔNG có Pine runtime"
  - translate each Pine variable to one JS line, keeping the order of operations ("linreg(a - b) ≠ linreg(a) - b")
  - `close[1]` → `pine.at(pine.close, 1)`; `na` → NaN; `math.*` → `Math.*`
  - a per-bar colour change → two plots, each NaN when its condition is false
  - `request.security` → `ctx.htf` only for the same symbol and built-in indicators
- Unsupported, to be skipped and reported: `alertcondition`, `polyline`, `request.security` to another symbol, and a colour that changes bar by bar within one plot.
- `codePinePrompt(pine)` = "Chuyển Pine Script dưới đây thành code chỉ báo cho chart TurtleTrading, đúng API mô tả bên dưới. Trả về DUY NHẤT một khối ```js```, sau đó liệt kê ngắn phần nào của Pine chưa chuyển được." + guide + `=== PINE SCRIPT ===` + a fenced pine block.
- Copy prompt order:
  1. `navigator.clipboard.writeText`
  2. fallback: `execCommand("copy")` on a hidden textarea
  3. last resort: a read-only textarea is shown with "Trình duyệt chặn copy tự động — bấm vào ô dưới, chọn hết (Ctrl/⌘+A) rồi copy:"
- Success text: "Đã copy prompt. Dán vào ChatGPT/Claude/Gemini → copy khối code nó trả về → dán vào tab Code → ▶ Chạy."
- Empty Pine → "Dán Pine Script vào ô trên trước."
- Evidence: L3940-L4033, L4282-L4285, L12145-L12162.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-85. [CODE-20] "🐢 Nhờ Rùa AI chuyển" bridge to the hub assistant (BYOK)
- Click with Pine text:
  - makes the editor's pane active, since Rùa AI applies to the ACTIVE pane
  - posts `{__ttCopilotAsk:1, rid:"cc"+Date.now(), text: codeAskText(pine)}` to `window.parent` (target `"*"`)
  - waits 1500 ms for `{__ttCopilotAskAck:1, rid}`
- Ack received → the modal closes and the toast reads `Đã gửi Pine sang 🐢 Rùa AI — theo dõi trong khung chat`.
- No ack (standalone chart or an old hub) → falls back to Copy prompt, prefixed "Không mở được Rùa AI ở đây (cần mở chart trong app.turtletrading.vn). ".
- `codeAskText` tells the agent to: call `chart_command(getCustomCodeGuide)` → write the code → call `chart_command(applyCustomCode, {code, name})`, fixing and re-applying on error; then report the drawn lines and the unconverted Pine parts.
- Hub side:
  - accepts the message only from `*.turtletrading.vn`
  - acks, tracks `copilot_pine_ask`, opens the panel, fills the input with `text.slice(0, 30000)`
  - auto-sends unless busy; with no key, Send opens Settings
- The API key stays in the browser. Providers named: Mistral/Gemini (free), OpenAI/Claude/DeepSeek; Groq is advised against.
- Evidence: L4286-L4288, L12128-L12144, L11929-L11935, HUB3466-HUB3479.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-86. [CODE-21] Copilot chart commands for custom code, and the context snapshot
- Accepted only from `*.turtletrading.vn` origins. Replies are `postMessage`d with the request's `rid`.
- **`getCustomCodeGuide`** → `{ok:true, msg: CODE_GUIDE_LLM}`.
- **`applyCustomCode {code, name}`**:
  - code = fence-stripped and trimmed
  - errors, in check order:
    - `Không có khung chart nào đang chọn.`
    - `Thiếu code (tham số code).`
    - a non-time-chart message pointing to `setChartType 'candles'`
    - `Chart chưa tải xong nến — thử lại sau vài giây.`
  - then `codeTryRun`; on failure → `Code chạy lỗi: <err> — sửa theo API trong getCustomCodeGuide rồi gọi applyCustomCode lại.`
  - `name = String(name || "Chỉ báo custom").slice(0, 40)`; an existing layer with the same label is UPDATED, otherwise one is added
  - a full pane → `Khung đã đủ 8 chỉ báo custom — nhờ user gỡ bớt (hoặc removeCustomCode) rồi thử lại.`
  - success → `Đã thêm|Đã cập nhật "<name>" trên <SYM> <tf> (khung có k/8 chỉ báo custom). <summary>. User sửa code ở menu Chỉ báo → Đang bật → ✎. Nhắc user so với TradingView cùng mã + khung.`
- **`removeCustomCode {name?}`**:
  - removes the layer with that name, or the only layer when there is just one
  - errors: `Khung đang chọn chưa có chỉ báo custom nào.`, or the list of names to choose from
- Context snapshot (`__ttCopilotCtx`): `customIndicators: [{name, hidden, result: legend text, code: first 4000 chars}]`, `customIndicatorLimit: 8`, `strategy: {name, custom}`.
- Hub-side behaviour:
  - timeout 30000 ms for applyCustomCode, 3500 ms for other commands
  - older tool-call arguments over 1500 chars are shortened to `{action, note}`
  - once the last tool step has succeeded, earlier tool results over 2000 chars (such as the ~2.5k-token guide) are replaced with a note
  - the system prompt allows at most 3 fix-and-retry rounds with the SAME name
- Evidence: L8902-L8924, L8939-L8955, L9025-L9031, HUB2981, HUB3115, HUB3164-HUB3180, HUB3233.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-87. [CODE-22] Custom-code persistence and the cross-device rule
- `cell.codes = [{ch, label, hidden, pov, style, tfVis, psf?}]`. The key is deleted when the array is empty. The source itself lives in `chart2_stratcode_v1` (QSTRAT-2/AUTH-61).
- On load, an entry whose source is missing on this device is dropped silently.
- The help text warns: "Sang máy khác phải dán lại — nên giữ bản gốc ở đâu đó". In practice the hub `codeSrc` relay (QSTRAT-5/AUTH-64) does carry sources to devices in the same sync group, when the blob fits the 30 KB cap.
- There is no share-by-URL or export/import UI for custom code. The only URL intake is Quant's `#strat=`, and it targets the strategy slot, not the code list.
- Evidence: L7105-L7123, L11971, L3847-L3849, L8833-L8845.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-88. [CODE-23] Help tab content ("Hướng dẫn")
- Headings, in order:
  1. "Chỉ báo code là gì?" — the chart doesn't run Pine; it uses JS with Pine-like helpers, run in the browser.
  2. "Cách nhanh nhất: nhờ Rùa AI chuyển từ Pine" — 5 steps: set up a key; get the Pine source via TradingView's `{ }` button (protected scripts impossible); paste into the Pine tab; compare against TradingView (the first few dozen bars may differ during warm-up); continue editing via Đang bật → ✎ and legend ⚙.
  3. "Dùng ChatGPT / Claude / Gemini bên ngoài".
  4. "Tự viết" — an onInit/onBar example.
  5. A Pine → code mapping table with 18 rows, among them:
     - `ta.ema(close,20)` → `ctx.ta.ema(20)`, or `ctx.ta.ema(20,"hl2")`
     - `plot` → `ctx.plot`
     - `hline` → `ctx.plot("70",70,"gray",1,2)`
     - `input.int` → `ctx.params.len = 14`
     - `var x = 0` → `let x = 0;` outside the functions
     - `close[1]` → `pine.at(pine.close,1)`
     - `ta.linreg` on a custom series → `xs.push` + `pine.linreg`
     - `na`/`nz` → `NaN`/`pine.nz`
     - `fill` → `ctx.fill_band`
     - `request.security` → `ctx.htf`
     - label/line/box/plotshape/bgcolor/table/barcolor/linefill → their `pine.*` equivalents
  6. "Giới hạn hiện tại":
     - 8 per pane alongside the Strategy, each fully recomputed on a new bar
     - drawing support list; no `alertcondition`; no per-bar colour
     - 8 s max per run
     - `request.security` same-symbol HTF only
     - the forming bar is recomputed at close, not per tick
     - "6 code gần nhất" (see CODE-4/AUTH-69)
     - runs in a worker
- Evidence: L11923-L11973.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-89. [CODE-24] Recompute cost model and limits (summary of gates)
- Each code layer re-runs its WHOLE program on every new bar (no incremental state), so at most 8 layers × panes run per new bar. They are queued one at a time in the shared worker.
- The run timeout is 8 s, and each job's clock starts only when it is dequeued.
- Crypto deep history (1600 bars) is shared across a pane's layers.
- Gates that stop a run:
  - non-time chart
  - fewer than 3 bars
  - layer hidden
  - TF outside the layer's visibility range
  - missing source
- A forming bar does not re-run (STRAT-4/AUTH-50). Its barcolor follows ticks.
- Evidence: L7095, L3864-L3868, L7226-L7229, L7244, L7582-L7588.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

## Crypto / structure data overlays (GEX, CVD, on-chain; dormant liq/OB/tape)

### AUTH-90. [OVL-1] Overlay catalogue: 16 live overlays, 8 dormant handlers, per-symbol gates
- Live catalogue (in menu order, key → menu label → gate):
  - The 12 on-chain overlays are gated on base ∈ {BTC, ETH}: `mvrv` "MVRV (on-chain · D1)", `rprice` "Realized Price (on-chain · D1)", `nupl` "NUPL · Đường theo vùng màu (D1)", `mvrvp` "MVRV Percentile 365D (on-chain · D1)", `rpbands` "Realized Price Bands 1× / 2× / 3× (D1)", `nfpressure` "Exchange Flow Pressure 7D / 30D (D1)", `mvrvz` "MVRV Z-Score (on-chain · D1)", `nf` "Exchange Net Flow (on-chain · D1)", `res` "Exchange Reserve (on-chain · D1)", `aa` "Active Addresses (on-chain · D1)", `hr` "Hash Rate (on-chain · D1)", `puell` "Puell Multiple (on-chain · D1)".
  - Valuation overlays (cat "valuation"): `pe` "P/E chỉ số · so với trung bình 10 năm (D1/W/M)" (gate: an index P/E key exists) and `cape` "CAPE (Shiller P/E) · lợi nhuận thực TB 10 năm, ít méo ở đáy suy thoái" (gate: the P/E key is sp500).
  - Structure overlays (cat "structure"): `gex` "GEX (gamma walls)" and `cvd` "CVD (subpane)". Both are gated on the base being one of the 8 market-structure assets BTC, ETH, SOL, SP500, XYZ100 (US100), XAU, XAG, CL. **"Crypto-gated" therefore means these 8 assets, including 5 TradFi instruments.**
- **Gate bug (reproduce or fix consciously):** the `hr` gate compares the upper-cased base with lowercase `"btc"`, so Hash Rate never qualifies and never renders, even on BTC.
- Legend metadata (short name, dot colour): MVRV #f0b90b · R.Price #9b6dff · NUPL #facc15 · MVRV Percentile (365D) #f0b90b · RP Bands · 1× / 2× / 3× #9b6dff · Flow Pressure · 7D / 30D (%) #26a69a · MVRV-Z #facc15 · Net Flow #26a69a · Reserve #42a5f5 · Active Adr #26c6da · Hash Rate #ff9800 · Puell #ab47bc · P/E #42a5f5 · CAPE #ffa726 · GEX #26a69a · CVD #26a69a.
- Dormant handlers are present but absent from both the catalogue and the dispatch table: `liq` (liquidation heatmap), `depth` (book heatmap), `bookspot`/`bookperp` (ladder), `bubble` (Big Tape), `oid`, `ofi`, `avi`. They are specified in OVL-10/AUTH-99…OVL-12/AUTH-101 for completeness only. On load, any persisted key not in the catalogue is deleted from `cell.ov` (migration comment: liq/bookspot/bookperp/bubble/depth/oid/ofi/avi removed; gex/cvd restored 2026-07-07).
- Funding rate: not present anywhere in this build. Open interest exists only as the dormant OI-delta handler.
- Evidence: L4290-L4388, L7591-L7600, L8257-L8275; vector OVL-V2.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-91. [OVL-2] Overlay state, toggling, persistence and legend rows
- Per-pane state is `cell.ov = {key: boolean}`, saved with the chart2 state blob. Overlay hidden flags (eye) are session-only (`_ov[key].hidden`). TF-visibility rules live in `cell.ovTfVis[key]`, with the same `{MINUTES…MONTHS:{on,min,max}}` semantics as indicators (extends #38). Only the structure overlays (GEX/CVD) get the ⚙ "Hiển thị theo khung" modal, which shows only the "Hiển thị" tab.
- Subpane heights are persisted: `cell.cvdSF` (CVD stretch factor, 4 dp) and `cell.ocPaneSF[key]` for nupl/mvrvp/nfpressure/pe/cape.
- Toggle rules:
  - On a non-time chart type (P&F/Renko/Kagi/Line Break), enabling is refused with the toast "Data overlay không khả dụng trên chart phi thời gian — đổi Kiểu về Nến/Bars/Line". Disabling is still allowed, and saved overlays re-appear when the chart type returns to a time axis.
  - Enabling any on-chain overlay on BTC/ETH while the TF ≠ 1d switches the pane to 1d.
  - Enabling P/E or CAPE on an index while the TF is intraday (m/h) switches it to 1d.
- Dispatch: for every catalogue key, the overlay is attached iff all four hold: enabled, gate(sym) true, TF-visible, and time axis. Otherwise it is detached.
- A symbol or TF change calls reattach-all: detach everything, drop the depth/on-chain caches, then re-apply. "Xóa toàn bộ chỉ báo" (confirm dialog) also switches every overlay off.
- Overlays render as indicator-style legend rows in the pane that hosts their series. Each row has a dot, name, value, eye, optional ⚙ and ✕ (✕ = toggle off).
  - NUPL row reads "NUPL · <zone short>" with value "<nupl·100 to 2 dp>% · d/m".
  - P/E row reads "P/E · <feed name>". The CAPE row reads "CAPE · S&P 500". Both show the value "<last 2 dp> · phân vị 10N <round(pct10)>%".
- Evidence: L7591-L7637, L6990-L7010, L6173-L6174, L6760-L6768, L11842-L11852, L12210-L12213.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-92. [OVL-3] Symbol → data slug mapping and TF bucketing for overlay data
- `ovBase(sym)`: strip any `prefix:`, upper-case, strip a trailing USDT/USDC, then alias GOLD/XAUUSD/PAXG→XAU, SILVER/XAGUSD→XAG, WTICOUSD→CL, SPX500USD→SP500, NAS100USD→XYZ100.
- Slugs per overlay kind (liq/cvd/book/gex):

  | base | liq | cvd | book | gex |
  |---|---|---|---|---|
  | BTC | btc | btc | btc | btc |
  | ETH | eth | eth | eth | eth |
  | SOL | sol | sol | sol | sol |
  | SP500 | sp500 | sp500 | sp500 | spy |
  | XYZ100 | us100 | us100 | us100 | qqq |
  | XAU | gld | gold | gold | gld |
  | XAG | slv | silver | silver | slv |
  | CL | uso | wti | wti | uso |

  Any other base falls back to its lowercase base.
- `ovBucket(ts, tf)`: for m/h/d, `floor(ts/tfSec)*tfSec`. For Nw, Monday-anchored `floor((ts−345600)/(604800·N))·604800·N+345600`. For NM, calendar months grouped in blocks of N from year 0 (`floor((12·Y+M)/N)·N`).
- Evidence: L4296-L4306, L4348-L4350; vectors OVL-V1, OVL-V2.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-93. [OVL-4] CVD subpane (cumulative volume delta candles)
- Data: `GET {DS}/api/cvd/<cvdSlug>/bundle.json` when TF ≥ 15 min, else `bundle-1m.json`. The cache-buster `?d=floor(now/900000)` gives 15-min buckets. Rows `{t, c}` have c = cumulative taker delta in $M. This replaced 15 daily-file fetches that tripped HTTP 429.
- Fetched once per attach (symbol/TF change). There is **no polling**, so the live CVD only advances on re-attach.
- Computation: each sample is assigned to `ovBucket(t, tf)`. Per bucket, open = first c, high = max, low = min, close = last c. **Only buckets whose time equals a loaded price-bar time are kept**, so TradFi weekends and gaps are dropped. Fixture: 12 five-minute samples on 15m → 3 candles (OVL-V3).
- Rendering: a CandlestickSeries in a new pane appended below the existing panes. Up #26a69a, down #ef4444 (wicks the same), no borders. Price format 2 dp (minMove 0.01). Last-value label on, price line off. Own price scale `cvd_<sym>`, scale margins 0.15/0.15, autoscale. A remembered stretch factor (`cell.cvdSF`) is re-applied, and the main pane's height is restored after the async add.
- Error states: a fetch failure, empty rows or a symbol change mid-flight all mean nothing is drawn, with no toast.
- Evidence: L7677-L7709, L6198-L6199; vector OVL-V3.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-94. [OVL-5] "Delta (order flow)" indicator (registry `delta`) driven by the CVD bundle
- Inputs: chart symbol (must pass the 8-asset structure gate) and TF. Shared cache per `slug|file`. File = bundle-1m.json when TF < 15m (TTL 60 s), else bundle.json (TTL 300 s). The cache-buster is `floor(now/ttl)`. On failure the last good rows are kept, and waiting indicators are re-rendered when data lands.
- Bar delta = (last cumulative c whose bucket equals the bar time) − (last c from any earlier bucket), rounded to 4 dp. It is null when the bar has no sample or there is no prior sample. Off-gate symbols give an all-null series with `avail:false`. Fixture: 15m bars → `[null, −1.2, 1.8, 1.3]` (OVL-V4).
- Render: histogram in its own subpane, coloured up #26a69a / down #ef5350 at opacity 85. "Kiểu Volume" (`volStyle`) plots |delta| instead. Values are formatted as $M with a sign: ≥1000 → "B", ≥1 → "M", else "K".
- Legend label: "Delta" or "Delta |vol|".
- Evidence: L1599, L2086-L2128, L2432, L2510, L11751-L11754; vector OVL-V4.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-95. [OVL-6] GEX gamma walls (options levels as price lines + left-pinned labels)
- Data: `GET {DS}/api/gex/<gexSlug>/today.json?d=floor(now/900000)`. It is fetched once per attach. Nothing is drawn if `levels` is empty.
- Axis ratio (maps option-underlying prices onto the chart axis, stable across reloads):
  - liveR = last chart close ÷ (`spot_close` ‖ `spot`).
  - Candidate anchors = {1} ∪ positive `flow_divisor` values.
  - Pick the anchor with the smallest |liveR/anchor − 1|, provided it is below 0.06. Otherwise use liveR itself. A non-finite result falls back to 1.
  - Example: last close 5905, spot_close 588, divisor 10 → ratio 10 (OVL-V9).
- Lines (all with the axis label hidden):
  - Each level: call → rgba(38,166,154,.7), put → rgba(239,83,80,.7). Width = 1+round(3·|gex|/max|gex|), solid. Label "C "/"P " + `gexFmtUsd(gex)` (≥1e9 → x.xxB, ≥1e6 → x.xM, ≥1e3 → xk).
  - `gamma_flip` #f5b301 w2 dashed, label "FLIP".
  - `max_pain` #a855f7 w1 style 3, label "MaxPain".
  - em_up1/em_dn1/em_up2/em_dn2 rgba(125,143,163,.5) w1 dashed, labels "1σ"/"2σ".
  - `hvl` rgba(56,189,248,.8) w1 solid, label "HVL".
- Labels primitive (z top, left-pinned at x=2): 14 px rounded badges with bold 10 px monospace text. Fill is the line's rgb; text is #0e1116 when the badge luminance is > 150, else white. Sorted by y and nudged down so badges don't overlap (gap 15 px). A connector line is drawn when a badge is displaced more than 2 px. Labels within 8 px of the top or 6 px of the bottom are culled.
- Gear ⚙ = TF visibility (OVL-2/AUTH-91).
- Evidence: L4428, L7710-L7770; vector OVL-V9.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-96. [OVL-7] On-chain feed and derived daily metrics (NUPL, MVRV percentile, flow pressure)
- Data: one fetch per pane per symbol, `GET {DS}/api/onchain/mvrv/<btc|eth>.json?d=floor(now/86400000)&v=2`. It is in-flight de-duplicated, because enabling N overlays fires N requests in one loop and that caused 429s. `time` 'YYYY-MM-DD' is mapped to UTC midnight seconds.
- Derived per row, with no forward fill and no look-ahead:
  - NUPL = 1 − 1/MVRV, only when the row is on a daily boundary and MVRV > 0.
  - MVRV percentile = 100·(count(< current) + 0.5·count(= current))/365 over the last 365 rows. It is emitted only after **365 consecutive valid daily rows**; any gap resets the run.
  - Flow pressure N ∈ {7, 30}: 100·Σ nf[t−N+1..t] / res[t−N]. It is null if any day in the window is missing or non-consecutive, or if the opening reserve is ≤ 0.
- NUPL zones (key/short/label/colour):

  | value | zone | short | label | colour |
  |---|---|---|---|---|
  | < 0 | capitulation | Đầu hàng | "Đầu hàng · <0%" | #ef5350 |
  | < 0.25 | hope | Hy vọng | "Hy vọng / Sợ hãi · 0–25%" | #fb923c |
  | < 0.5 | optimism | Lạc quan | "Lạc quan / Lo âu · 25–50%" | #facc15 |
  | < 0.75 | belief | Niềm tin | "Niềm tin / Phủ nhận · 50–75%" | #26a69a |
  | otherwise | euphoria | Hưng phấn | "Hưng phấn / Tham lam · ≥75%" | #42a5f5 |

- Evidence: L7969-L8020, L8134-L8144; vector IND-V3.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-97. [OVL-8] On-chain series rendering (per overlay)
- Every on-chain overlay attaches only when TF = 1d and the base is BTC/ETH. Each gets its own new subpane unless noted. Line width is 2, last value on, scale margins 0.12/0.12, and reference lines are dashed with the axis label visible.
- Per overlay:
  - `mvrv`: line #f0b90b, 2 dp. Refs 1 "MVRV 1.0" #26a69a and 3.7 "MVRV 3.7" #ef4444.
  - `rprice`: line #9b6dff on the **main price pane**, right scale.
  - `mvrvz`: #facc15. Refs 0 "0" #888 and 2 "Z 2.0" #ef4444.
  - `nf`: histogram, volume format, coloured **+inflow red #ef5350 / −outflow green #26a69a**.
  - `res`: #42a5f5, volume format. `aa`: #26c6da, volume format. `hr`: #ff9800, volume format (unreachable, OVL-1/AUTH-90).
  - `puell`: #ab47bc. Refs 0.5 #26a69a and 4.0 #ef4444.
  - `nupl`: plotted as % (×100). Each point is coloured by its zone and gaps are kept as whitespace. Custom "%" formatter (2 dp). Refs 0%/25%/50%/75% coloured #888/#fb923c/#26a69a/#42a5f5.
  - `mvrvp`: #f0b90b with gaps. Refs P20 #26a69a and P80 #ef5350.
  - `rpbands`: three lines on the main pane, RP×1 #9b6dff solid, RP×2 #42a5f5 dashed, RP×3 #ef5350 dashed.
  - `nfpressure`: shared subpane with 7D #26a69a solid and 30D #ff9800 dashed, % format, ref 0 "0%".
- nupl/mvrvp/rpbands/nfpressure are re-filtered to the loaded price-bar times whenever the main series data changes, so they show only on the price timeline.
- A missing field gives the toast "Chưa đủ dữ liệu cho <name>".
- Evidence: L8021-L8193; legend L7004-L7008.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-98. [OVL-9] Dormant: liquidation heatmap primitive (spec only if revived) *(reference-only / optional)*
- Data: `GET {DS}/api/liqheatmap/<liqSlug>.json?h=floor(now/1800000)` returns a grid `price_bins × time_axis` of long_intensity + short_intensity, plus `max_intensity` and `current_price`. If the chart's last close differs from `current_price` by more than 2%, all bins and the current price are rescaled by that ratio.
- Drawing (z bottom, behind candles):
  - Only bins within ±28% of the current price are drawn.
  - Each bin is clipped at the first bar (at or after the band's first non-zero column) whose high-low range contains the bin price ("consume on touch").
  - The last column extends to the last bar + 6 px.
  - Cell height is clamped to 1–4 px.
- Colour ramp: two functions share the name `liqColor`. The second declaration wins by hoisting:
  - r = √(v/max). Below 0.08 → transparent.
  - alpha = min(0.72, 0.14+0.58·r).
  - r < 0.4 → rgba(56,140,255); r < 0.7 → rgba(245,180,40); else rgba(239,83,80).
  - The earlier warm ramp (LIQ_MIN 0.22, LIQ_NEAR 0.15) is dead.
- Evidence: L4417-L4478, L7640-L7653; vector OVL-V5.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-99. [OVL-10] Dormant: order-book depth heatmap and right-pinned ladder (spot/perp) *(reference-only / optional)*
- Depth data: `liquidity/<base>/today.json` and `liquidity_binance/<base>/today.json`, merged by ts with Binance sizes added per price.
- Depth heatmap:
  - Keep the last snapshot per TF bucket.
  - Per bucket, consider prices within 0.85–1.15 × mid whose notional (size·price) is at least DEPTH_NOTIONAL (BTC 5e5, ETH 1e5, SOL 1e5, otherwise 2.5e5).
  - Split each level into k = max(1, round((bucket_usd/mid)/0.0012)) sub-rows.
  - Intensity A = usd/maxUsd, drawn only when ≥ 0.05. alpha = 0.06+0.79·((A−0.05)/0.95)^2.2, ×1.5 (cap 0.95) at or above the 90th percentile.
  - Bids rgba(38,166,154,α), asks rgba(239,83,80,α). Row height 1–4 px.
- Ladder:
  - `book/<bookSlug>/latest.json` (spot) or `perp_latest.json` (perp), polled every 8 s and skipped while the tab is hidden. The source cites a rate limit of 10 req/10 s.
  - Levels are rescaled by lastClose/mid when they differ by more than 0.2%.
  - Bars are pinned to the right edge of the plot, length = MAXW·size/maxVisible with MAXW = min(130, 18% of width), height 3 px, alpha min(0.8, 0.18+0.6·size/max).
  - Spot colours 45,212,191 / 239,83,80. Perp colours 96,165,250 / 251,146,60. The TradFi label is "Orderbook".
- Evidence: L4406-L4415, L4480-L4525, L7655-L7675, L7771-L7809; vector OVL-V6.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-100. [OVL-11] Dormant: Big Tape bubbles, OI delta, OFI and AVI subpanes *(reference-only / optional)*
- Big Tape: `whale/<bookSlug>/bigtape.json?t=floor(now/300000)` gives trades {ts, px, usd, side}.
  - Each trade is snapped to its TF bucket, kept only when a real bar exists at that time, and drawn only if usd ≥ min.
  - Radius = clamp(√(usd/floor)·6, 4, 30), where floor = min ‖ floor_usd ‖ 1e5. Buy fill rgba(38,166,154,.45) with stroke .9; sell rgba(239,83,80,.45).
  - Price basis ratio = last close ÷ px of the trade nearest the last bar.
  - Per-asset minimum (TAPE_CFG default/max): BTC 5e6/1e7, ETH 2e6/5e6, SOL 2e5/1e6, SP500/XYZ100/XAU 2e5/1e6, XAG/CL 1e5/1e6, otherwise 1e6/1e7.
  - Size slider popover "Big Tape — lệnh tối thiểu ≥X": range [max(5e4, def/4), max], step max(1e4, (hi−lo)/50). It persists `state.tapemin[base]`, with a fallback to the legacy localStorage key `chart_tapemin_<BASE>`.
- OI delta: `liquidity/<base>/oi.json` rows {ts, oi_usd}. Per bucket Σ(oi[i]−oi[i−1])/1e6, coloured green (≥0) or red (<0), with a zero line.
- OFI: from the depth rows, last snapshot per bucket, (bidUSD−askUSD)/(bid+ask) within ±2.5% of mid.
- AVI: from 15 CVD day files, (Σbuy−Σsell)/(Σbuy+Σsell) with buy = hl_buy+bn_buy and sell = hl_sell+bn_sell.
- OFI and AVI are both plotted as sign·√min(1,|x|), coloured +cyan rgba(34,220,255,.95) / −magenta rgba(255,85,210,.95), with refs 0 and ±0.5.
- Evidence: L4351-L4357, L7810-L7967; vectors OVL-V7, OVL-V8.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-101. [OVL-12] Overlay data refresh cadence and cache keys (summary)
- On-chain: daily cache-buster, fetched once per symbol per pane.
- GEX and CVD: 15-min cache-buster, fetched on attach only.
- Delta indicator: 60 s / 300 s TTL.
- P/E: daily key rolling at 12:45 UTC, one fetch per page life.
- Econ calendar: 5 min.
- Footprint: today.json 30 s, manifest 60 s, live VP range re-keyed every 60 s.
- The source states a Cloudflare limit of 10 req/10 s on data.signals and avoids parallel bursts.
- None of the overlays talk to public exchange APIs directly. Every overlay endpoint is Turtle's own relay (`data.signals.turtletrading.vn` / `news.turtletrading.vn`), publicly readable with no auth. **BackCom must source equivalents itself** (Coin Metrics community, its own CVD from exchange trades, options GEX from its own model) and must never call these relays.
- Evidence: L4291, L7686-L7691, L7803, L2092, L4328, L2744, L3533, L3545, L3564.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

## Indicator menu tabs, full catalogue, valuation (P/E, CAPE)

### AUTH-102. [IND-1] Indicator menu tab bar, visibility and empty states (extends #33)
- The menu is built for the **active pane**. With no pane: "Chọn một khung để thêm indicator". On a non-time chart type: "Indicator / Strategy / Overlay không khả dụng trên chart phi thời gian (P&F, Renko, Kagi, Line Break). Đổi **Kiểu** về Nến/Bars/Line để dùng lại — cấu hình đã bật sẽ tự hiện."
- Tabs, in order:
  - "Indicator".
  - "Onchain": only if some on-chain overlay passes its gate (BTC/ETH).
  - "Định giá": **always shown**.
  - "Structure": only if GEX/CVD pass (the 8 structure assets).
  - "Strategy".
  - "Đang bật": badge = active indicators + active overlays + strategy/custom layers, hidden when 0.
- The selected tab is remembered on the controller for the page session only (not persisted). If the remembered tab is Onchain/Structure and is unavailable for the new symbol, the menu falls back to Indicator.
- The menu rebuilds after overlay toggles and when the active pane changes while the menu is open.
- Tab bar is sticky (CI338-CI352).
- Evidence: L11407-L11444, L11594, L10819, CI1279-CI1281.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-103. [IND-2] Indicator tab: search, custom-code entry, collapsible categories (extends #33)
- Contents, top to bottom:
  - Search input "Tìm indicator…" (v1 UI prefixes 🔍).
  - A full-width entry "</> Chỉ báo custom / Pine" (tooltip "Tự viết chỉ báo, hoặc dán Pine Script để Rùa AI chuyển"). It opens the code editor; another agent covers that editor.
  - Category accordions in the IND_CATS order: Xu hướng & MA (12) · Dao động (14) · Kênh & Băng (5) · Biến động (6) · Khối lượng (8) · Cấu trúc giá (6) · Trạng thái / Regime (12).
  - Any registry key missing from all categories goes under "Khác" (none today).
- Each category header shows a ▸ caret, the name and a count badge. Collapsed is the default. Open state persists in localStorage `pro_btc_ind_cats` as `{label:1}`. Header clicks made while a search is active do not overwrite the saved state.
- Buttons read "+ <display name>". The search haystack is key + name + IND_ALIAS synonyms, lower-cased, matched as a substring.
  - Example synonyms: delta "order flow dòng lệnh taker … cvd footprint", rangevol/compression "… nén biến động compression percentile breakout", hmmreg "hmm hidden markov … baum welch viterbi", hurstreg "hurst exponent dfa …", emacross "… golden death cross …", trenddet "… turtle".
  - While searching: matching categories auto-expand, non-matching ones hide, and badges show the hit count. The empty state reads "Không tìm thấy indicator nào.". Clearing the search restores the saved open state.
- Clicking "+" adds an instance to the active pane. **Mobile closes the menu; desktop keeps it open for multi-add** (corrects #33).
- Evidence: L1617-L1649, L11446-L11463, L11546-L11571.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-104. [IND-3] Full indicator catalogue (63 registry entries) with defaults
Placement "subpane (slot n)" is the registry's sub-pane hint. Every non-overlay entry gets its own pane below price. Fixed 0–100 scales apply to RSI and Stochastic, which share the scale group `bounded-0-100`. Every entry also carries generic style params color/width/opacity/style (line style 0 solid), plus `hidden:{}` per line where it has lines. Regime entries use `bgOpacity` (strip alpha %) and `showLabel:true`. Legend label formats are listed under the table.

| # | key | display name | category | placement | default params | default style | lines / refs / states / inputs |
|---|---|---|---|---|---|---|---|
| 1 | `sma` | SMA | Xu hướng & MA | overlay | period=20, source=close | color #ff9800, w2 | source selector · inputs: period[1–500] |
| 2 | `ema` | EMA | Xu hướng & MA | overlay | period=9, source=close | color #ffc107, w2 | source selector · inputs: period[1–10000] |
| 3 | `emacross` | MA Cross | Xu hướng & MA | overlay | maType=ema, fastLen=9, slowLen=21, source=close | color #42a5f5, w2 | source selector · lines: fast(#42a5f5) slow(#ff9800) markers · inputs: fastLen[1–400] slowLen[1–400] |
| 4 | `linregcandles` | LinReg Candles | Xu hướng & MA | overlay | signalLength=11, smaSignal=true, linReg=true, linregLength=11 | color #ffffff, w1 | lines: candles signal(#ffffff) · inputs: signalLength[1–200] linregLength[1–200] |
| 5 | `utbot` | UT Bot Alerts | Xu hướng & MA | overlay | keyValue=1, atrPeriod=10, heikinAshi=false | color #26a69a, w1 | lines: candles markers · inputs: keyValue[0.1–100 step 0.1] atrPeriod[1–500] |
| 6 | `vwap` | VWAP | Khối lượng | overlay | anchor=session, vwlen=20 | color #9c27b0, w2 |  |
| 7 | `bb` | BB | Kênh & Băng | overlay | period=20, stddev=2, source=close | color #9575cd, w1, fill 8% | source selector · lines: middle upper(#9575cd) lower(#9575cd) fill · inputs: period[1–500] stddev[0.5–5 step 0.1] |
| 8 | `donchian` | Donchian | Kênh & Băng | overlay | period=20 | color #42a5f5, w1, fill 8% | lines: upper lower(#42a5f5) middle(#42a5f5) fill · inputs: period[1–500] |
| 9 | `pivot` | Pivot HL | Cấu trúc giá | overlay | left=5, right=5 | color #ab47bc, w1, fill 8% | lines: upper(#ef4444) lower(#26a69a) markers fill · inputs: left[1–100] right[1–100] |
| 10 | `supertrend` | Supertrend | Xu hướng & MA | overlay | period=10, mult=3 | color #26a69a, w2 | lines: up(#26a69a) down(#ef4444) · inputs: period[1–100] mult[0.5–10 step 0.1] |
| 11 | `zigzag` | ZigZag | Cấu trúc giá | overlay | mode=mt4, depth=15, dev=5, devPct=0, backstep=3, majorDepth1=60, majorDepth2=120 | color #f23645, w2 | lines: line major1 major2 · inputs: depth[2–1000] dev[0–10000 step 1] devPct[0–20 step 0.1] backstep[1–200] majorDepth1[0–1000] majorDepth2[0–1000] |
| 12 | `rsi` | RSI | Dao động | subpane (slot 1) · fixed 0–100 | period=14, emaLen=9, wmaLen=45, rsiUpper=70, rsiMid=50, rsiLower=30, rsiMidLineOn=true, rsiSubOn=false, rsiObOn=true, rsiOsOn=true, rsiMidOn=true | color #9c27b0, w1, fill 22% | refs [30,70] · lines: rsi ema(#ff9800) wma(#ef4444) · inputs: period[1–500] emaLen[1–200] wmaLen[1–200] |
| 13 | `macd` | MACD | Dao động | subpane (slot 2) | fast=12, slow=26, signal=9 | color #26a69a, w1, fill 100% | lines: macd signal(#ef4444) hist · inputs: fast[1–100] slow[1–200] signal[1–100] |
| 14 | `atr` | ATR | Biến động | subpane (slot 3) | period=14 | color #ffa726, w1 | inputs: period[1–500] |
| 15 | `stoch` | Stochastic | Dao động | subpane (slot 4) · fixed 0–100 | period=14, smoothK=3, smoothD=3 | color #42a5f5, w1 | refs [20,80] · lines: k d(#ef4444) · inputs: period[1–100] smoothK[1–50] smoothD[1–50] |
| 16 | `adx` | ADX | Biến động | subpane (slot 1) | period=14 | color #42a5f5, w1 | refs [20,40] · lines: adx plusDI(#26a69a) minusDI(#ef4444) · inputs: period[1–100] |
| 17 | `cci` | CCI | Dao động | subpane (slot 1) | period=20 | color #26c6da, w1 | refs [-100,100] · inputs: period[1–500] |
| 18 | `willr` | Williams %R | Dao động | subpane (slot 1) | period=14 | color #ec407a, w1 | refs [-80,-20] · inputs: period[1–500] |
| 19 | `mfi` | MFI | Khối lượng | subpane (slot 1) | period=14 | color #66bb6a, w1 | refs [20,80] · inputs: period[1–500] |
| 20 | `obv` | OBV | Khối lượng | subpane (slot 1) | — | color #8d6e63, w1 |  |
| 21 | `ichimoku` | Ichimoku | Xu hướng & MA | overlay | tenkan=9, kijun=26, senkou=52, disp=26, cloudOpacity=16 | color #2962ff, w1, fill 16% | lines: tenkan(#2962ff) kijun(#c2185b) spanA(#26a69a) spanB(#ef5350) chikou(#787b86) cloud · inputs: tenkan[1–100] kijun[1–200] senkou[1–400] disp[1–100] |
| 22 | `smc` | SMC | Cấu trúc giá | overlay | swingLen=5, maxZones=5, boxOpacity=14 | color #facc15, w1, fill 14% | lines: bos choch swing fvg ifvg ob eqh eql pdz · inputs: swingLen[2–50] maxZones[1–30] |
| 23 | `volprofile` | Volume Profile | Khối lượng | overlay | mode=visible, rows=24, widthPct=30, sessions=5 | color #ff9800, w1, op 45, fill 45% | lines: poc va · inputs: rows[5–100] widthPct[10–60] |
| 24 | `psar` | Parabolic SAR | Xu hướng & MA | overlay | step=0.02, max=0.2 | color #26c6da, w3 | inputs: step[0.001–0.5 step 0.001] max[0.05–1 step 0.01] |
| 25 | `keltner` | Keltner Channel | Kênh & Băng | overlay | period=20, atrPeriod=10, mult=2, source=close | color #26a69a, w1, fill 8% | source selector · lines: middle upper(#26a69a) lower(#ef5350) fill · inputs: period[1–500] atrPeriod[1–200] mult[0.5–10 step 0.1] |
| 26 | `ao` | Awesome Oscillator | Dao động | subpane (slot 1) | fast=5, slow=34 | color #26a69a, w1, fill 70% | refs [0] · inputs: fast[1–100] slow[1–200] |
| 27 | `roc` | ROC | Dao động | subpane (slot 1) | period=9, source=close | color #42a5f5, w1 | source selector · refs [0] · inputs: period[1–500] |
| 28 | `wma` | WMA | Xu hướng & MA | overlay | period=20, source=close | color #ff7043, w2 | source selector · inputs: period[1–500] |
| 29 | `hma` | HMA | Xu hướng & MA | overlay | period=20, source=close | color #ec407a, w2 | source selector · inputs: period[1–500] |
| 30 | `vwma` | VWMA | Xu hướng & MA | overlay | period=20, source=close | color #7e57c2, w2 | source selector · inputs: period[1–500] |
| 31 | `momentum` | Momentum | Dao động | subpane (slot 1) | period=10, source=close | color #42a5f5, w1 | source selector · refs [0] · inputs: period[1–500] |
| 32 | `trix` | TRIX | Dao động | subpane (slot 1) | period=15 | color #26c6da, w1 | refs [0] · inputs: period[1–200] |
| 33 | `cmf` | CMF | Khối lượng | subpane (slot 1) | period=20 | color #66bb6a, w1 | refs [0] · inputs: period[1–500] |
| 34 | `tsi` | TSI | Dao động | subpane (slot 1) | long=25, short=13 | color #ab47bc, w1 | refs [0] · inputs: long[1–200] short[1–100] |
| 35 | `ultimate` | Ultimate Oscillator | Dao động | subpane (slot 1) | fast=7, mid=14, slow=28 | color #ffa726, w1 | refs [30,70] · inputs: fast[1–50] mid[1–100] slow[1–200] |
| 36 | `ad` | A/D Line | Khối lượng | subpane (slot 1) | — | color #8d6e63, w1 |  |
| 37 | `hv` | Historical Volatility | Biến động | subpane (slot 1) | period=20 | color #ef5350, w1 | inputs: period[2–500] |
| 38 | `vortex` | Vortex | Dao động | subpane (slot 1) | period=14 | color #26a69a, w1 | refs [1] · lines: plus minus(#ef5350) · inputs: period[1–200] |
| 39 | `aroon` | Aroon | Dao động | subpane (slot 1) | period=14 | color #26a69a, w1 | refs [30,70] · lines: up down(#ef5350) · inputs: period[1–200] |
| 40 | `elderray` | Elder Ray | Dao động | subpane (slot 1) | period=13 | color #26a69a, w1 | refs [0] · lines: bull bear(#ef5350) · inputs: period[1–200] |
| 41 | `envelope` | Envelope | Kênh & Băng | overlay | period=20, pct=2.5, source=close | color #42a5f5, w1, fill 8% | source selector · lines: middle upper(#42a5f5) lower(#42a5f5) fill · inputs: period[1–500] pct[0.1–20 step 0.1] |
| 42 | `chandelier` | Chandelier Exit | Biến động | overlay | period=22, mult=3 | color #26a69a, w1 | lines: long short(#ef5350) · inputs: period[1–200] mult[0.5–10 step 0.1] |
| 43 | `alligator` | Alligator | Xu hướng & MA | overlay | — | color #2962ff, w1 | lines: jaw(#2962ff) teeth(#ef5350) lips(#26a69a) |
| 44 | `linreg` | Linear Regression | Kênh & Băng | overlay | period=100, mult=2, source=close | color #ab47bc, w1, fill 8% | source selector · lines: middle upper(#ab47bc) lower(#ab47bc) fill · inputs: period[2–1000] mult[0.5–5 step 0.1] |
| 45 | `pivotpoints` | Pivot MT4 + CPR | Cấu trúc giá | overlay | anchor=D1, history=1, sessionOffset=0, extendToClose=true | color #facc15, w1, fill 12% | lines: pivot tc(#42a5f5) bc(#42a5f5) r1(#ef5350) r2(#ef5350) r3(#ef5350) s1(#26a69a) s2(#26a69a) s3(#26a69a) cpr · inputs: history[1–30] sessionOffset[-12–14 step 0.5] |
| 46 | `volume` | Volume + MA | Khối lượng | subpane (slot 1) | maPeriod=20, highlightPct=100 | color #42a5f5, w1, op 80 | lines: bars ma(#42a5f5) · inputs: maPeriod[1–500] highlightPct[1–1000] |
| 47 | `delta` | Delta (order flow) | Khối lượng | subpane (slot 1) | volStyle=false | color #26a69a, w1, op 85 |  |
| 48 | `fractal` | Fractal | Cấu trúc giá | overlay | periods=2 | color #787b86, w1 | lines: up(#ef5350) down(#26a69a) · inputs: periods[1–20] |
| 49 | `rangevol` | Volatility Percentile | Biến động | subpane (slot 1) | method=range, period=20, history=200 | color #00bcd4, w2 | refs [0.2,0.8] · inputs: period[2–200] history[20–1000] |
| 50 | `compression` | Breakout Compression | Biến động | subpane (slot 1) | period=20, history=200, persistence=5 | color #facc15, w2 | refs [0.8,0.95] · inputs: period[2–200] history[20–1000] persistence[1–50] |
| 51 | `htf` | Nến khung lớn (HTF) | Cấu trúc giá | overlay | htfSec=0, boxMode=false | w1, fill 12% |  |
| 52 | `trenddet` | Trend Detector | Trạng thái / Regime | overlay · regime strip | smaLen=100, atrLen=14, atrMult=1.5, bgOpacity=55 | color #26a69a, w1, bg 55% | states: uptrend=Tăng ↑ #26a69a; downtrend=Giảm ↓ #ef5350; sideways=Đi ngang ↔ #787b86; neutral=— |
| 53 | `volregime` | Volatility Regime | Trạng thái / Regime | overlay · regime strip | win=20, p33=33, p66=66, p90=90, bgOpacity=60 | color #ff9800, w1, bg 60% | states: low=Thấp #26a69a; normal=Vừa #787b86; high=Cao #ff9800; extreme=Cực đoan #ef5350 · inputs: win[5–200] p33[5–60] p66[40–90] p90[70–99] |
| 54 | `adxregime` | Trend Strength (ADX) | Trạng thái / Regime | overlay · regime strip | period=14, trendTh=25, rangeTh=20, bgOpacity=55 | color #26a69a, w1, bg 55% | states: up=Mạnh ↑ #26a69a; down=Mạnh ↓ #ef5350; weak=Đang hình thành #ffb300; range=Sideway/Yếu #607d8b; neutral=— · inputs: period[2–100] trendTh[15–50] rangeTh[10–40] |
| 55 | `bullbear` | Bull / Bear (MA) | Trạng thái / Regime | overlay · regime strip | maLen=200, bgOpacity=55 | color #26a69a, w1, bg 55% | states: bull=Bull (Tăng giá) #26a69a; bear=Bear (Giảm giá) #ef5350; neutral=— · inputs: maLen[20–400] |
| 56 | `supertrendreg` | SuperTrend Regime | Trạng thái / Regime | overlay · regime strip | period=10, mult=3, bgOpacity=55 | color #26a69a, w1, bg 55% | states: up=Tăng ↑ #26a69a; down=Giảm ↓ #ef5350 · inputs: period[2–100] mult[0.5–10 step 0.1] |
| 57 | `chopreg` | Choppiness | Trạng thái / Regime | overlay · regime strip | period=14, chopTh=61.8, trendTh=38.2, bgOpacity=55 | color #26a69a, w1, bg 55% | states: trend=Trending #26a69a; transition=Chuyển tiếp #ffb300; chop=Sideway/Nhiễu #607d8b · inputs: period[2–200] chopTh[50–75 step 0.1] trendTh[25–50 step 0.1] |
| 58 | `squeeze` | TTM Squeeze | Trạng thái / Regime | overlay · regime strip | len=20, bbMult=2, kcMult=1.5, bgOpacity=55 | color #ff9800, w1, bg 55% | states: squeeze=Nén (sắp bung) #ff9800; up=Bung ↑ #26a69a; down=Bung ↓ #ef5350 · inputs: len[5–100] bbMult[1–4 step 0.1] kcMult[1–4 step 0.1] |
| 59 | `structure` | Market Structure | Trạng thái / Regime | overlay · regime strip | bgOpacity=55 | color #26a69a, w1, bg 55% | states: uptrend=Tăng (HH/HL) #26a69a; downtrend=Giảm (LH/LL) #ef5350; range=Đi ngang #607d8b |
| 60 | `drawdownreg` | Drawdown Regime | Trạng thái / Regime | overlay · regime strip | t1=3, t2=10, t3=20, bgOpacity=55 | color #26a69a, w1, bg 55% | states: high=Gần đỉnh #26a69a; pullback=Điều chỉnh nhẹ #ffb300; correction=Điều chỉnh #ff7043; bear=Gấu (>-20%) #ef5350 · inputs: t1[1–10] t2[5–20] t3[15–40] |
| 61 | `volumereg` | Volume Regime | Trạng thái / Regime | overlay · regime strip | period=20, hiPct=150, loPct=50, bgOpacity=55 | color #42a5f5, w1, bg 55% | states: high=Cao (conviction) #42a5f5; normal=Bình thường #607d8b; low=Thấp (yếu) #37474f · inputs: period[2–200] hiPct[110–300] loPct[20–90] |
| 62 | `hmmreg` | HMM Regime | Trạng thái / Regime | overlay · regime strip | iters=15, bgOpacity=55 | color #26a69a, w1, bg 55% | states: up=Trend ↑ (xác suất) #26a69a; chop=Chop/Nhiễu #607d8b; down=Trend ↓ (xác suất) #ef5350 · inputs: iters[3–40] |
| 63 | `hurstreg` | Hurst Exponent | Trạng thái / Regime | overlay · regime strip | window=100, persistTh=55, revertTh=45, bgOpacity=55 | color #26a69a, w1, bg 55% | states: trend=Trend-bền (H>0.5) #26a69a; random=Ngẫu nhiên (H≈0.5) #607d8b; revert=Hồi quy (H<0.5) #ab47bc · inputs: window[40–400] persistTh[50–70] revertTh[30–50] |

- Legend label formats:
  - Moving averages and bands: SMA(p[,src]), EMA, WMA, HMA, VWMA, `<MATYPE> Cross(f,s)`, BB(p,k), Keltner(p,m), Env(p,pct%), LinReg(p), Donchian(p).
  - Oscillators: RSI(p,ema,wma), MACD(f,s,sig), Stoch(p,k,d), %R(p), MFI(p), ADX(p), CCI(p), AO(f,s), ROC(p), Mom(p), TRIX(p), TSI(l,s), UO(f,m,s), Aroon(p), Vortex(p), Elder(p), HV(p), ATR(p), CE(p,m).
  - Volume: VWAP / VWAP(W) / VWAP(M) / VWAP(Nb), Volume MA(n), "Delta" or "Delta |vol|", OBV, A/D.
  - Structure: ZigZag MT4(d,dev,bs) or ZigZag %(d,%,bs), Pivot(l,r), "Pivot D1 + CPR", Fractal(n), SMC(len, vùng z), HTF Auto|1H|4H|1D|1W|1M, VP Visible / VP Phiên(n).
  - Volatility scores: "Vol Percentile · Range(20)", "Breakout Compression(20×5)".
  - Regimes: Trend Detector, Vol Regime(20), Trend Strength(14), Bull/Bear(200), SuperTrend Rgm(10,3), Choppiness(14), TTM Squeeze(20), Market Structure, Drawdown Regime, Volume Regime(20), HMM Regime, Hurst(100).
- The `[src]` suffix appears only when the source is not close.
- Evidence: L1552-L1627 (registry + categories), L2504-L2561 (labels); generated by evaluating the registry literal in a scratch harness.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-105. [IND-4] Indicator settings modal: type-specific inputs not covered by #37
- Generic inputs come from paramSchema (number fields with min/max/step). A source selector appears when `src`: Đóng cửa/Mở cửa/Cao nhất/Thấp nhất/HL2/HLC3/OHLC4.
- When the registry has refs: a "Đường ngưỡng" checkbox (`refsOn`) and a free-text "Mức ngưỡng" field split on ; or , (empty = default). RSI has its own block instead:
  - Main levels Quá mua 70 / Trung 50 (toggle) / Quá bán 30.
  - "Hiện 20/40/60/80/90 (mờ)" sub-levels.
  - Zone fills overbought #26a69a, oversold #ef5350, neutral #7e57c2.
  - Main level colour #5b6572, sub-level colour #2a2e39.
- Type-specific fields:
  - emacross: MA type (EMA/SMA/WMA/HMA/RMA/VWMA).
  - linregcandles: "Hồi quy OHLC" and "Simple MA (tắt = EMA)".
  - utbot: "Heikin Ashi close".
  - rangevol: method Range HH–LL / ATR % / Realized Vol / Parkinson H–L.
  - pivotpoints: anchor D1/W1/MN1, "Kéo dài Pivot", CPR colours TC ≥ BC / TC < BC.
  - vwap: anchor session/week/month/N nến, N 2–1000.
  - volprofile: mode "Vùng đang nhìn (VPVR)"/"Theo phiên/ngày", sessions 1–15, Mua/Bán colours, POC/VA colours.
  - htf: "Khung lớn" Tự động/1 giờ/4 giờ/1 ngày/1 tuần/1 tháng (0/3600/14400/86400/604800/2629800) and "Hộp cả cây (bỏ râu, high↔low)", up/down colours.
  - smc: 13 colour pickers (FVG tăng/giảm, IFVG tăng/giảm, OB tăng/giảm, BOS, CHoCH, Swing HH/HL, TK đỉnh (EQH), TK đáy (EQL), Premium, Discount) and per-element Show checkboxes.
  - Regimes: one colour per state that has a colorParam, plus "Hiện chữ trên chart" (`showLabel`).
  - delta: "Kiểu Volume".
  - Divergence for rsi/macd/stoch/obv/mfi: see REG-13/AUTH-123.
- Hidden generic fields: smc hides colour/width/style. Regimes hide colour/width/stroke opacity/style. HTF hides colour/style. "Last value" is hidden for primitive-only types (smc, volprofile, fractal, regimes, htf).
- Evidence: L11615-L11812.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-106. [IND-5] Onchain tab content
- Intro text: "BTC / ETH · dữ liệu ngày từ Coin Metrics, không phải thời gian thực."
- Then one checkbox row per gated on-chain overlay, labelled as in OVL-1/AUTH-90 and checked if enabled. On BTC/ETH that gives 11 visible rows; hash rate is hidden by the gate bug. Changing a checkbox toggles the overlay (OVL-2/AUTH-91), including the forced switch to D1.
- Evidence: L11465-L11476, L11580.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-107. [IND-6] Định giá (valuation) tab content and quick-switch flow
- Symbols with a P/E key (the symbol is stripped of its prefix and non-alphanumerics, then upper-cased):

  | key | matching symbols |
  |---|---|
  | vnindex | `VNINDEX` |
  | vn30 | `VN30` and `VN30F…` |
  | sp500 | `SP500\|SPX500USD\|SPX500\|US500\|SPX` |
  | nas100 | `XYZ100\|NAS100USD\|NAS100\|US100\|NDX` |
  | jp225 | `JP225\|JP225USD\|JP225YJPY\|NIKKEI225\|NIKKEI\|N225` |
  | de40 | `DE30EUR\|DE40EUR\|DE30\|DE40\|GER40\|GER30\|DAX` |

  CAPE exists only when the key is sp500 (`sp500_cape`).
- When the symbol is supported: checkboxes for P/E and (S&P only) CAPE, then a "Chỉ số khác" caption and quick-switch buttons for the other indices.
- When it is not supported: only the quick-switch buttons.
- Quick-switch list: VNINDEX "VN-Index", VN30 "VN30", SPX500USD "S&P 500", NAS100USD "Nasdaq 100", JP225USD "Nikkei 225", DE30EUR "DAX (proxy Đức)". The index currently shown is excluded.
- Clicking a quick-switch button:
  1. Changes the symbol of the active pane, or of all panes when symbol-sync is on.
  2. Updates the header symbol and closes the menu.
  3. Polls every 250 ms (max 60 tries) until the pane has bars.
  4. Enables P/E if it is off (which forces D1), persists the cells, and re-renders the watchlist and menu.
- Evidence: L4310-L4323, L11477-L11496, L11584-L11593; vector IND-V1.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-108. [IND-7] P/E & CAPE subpane series: alignment, 10-year band, backfill
- Data (C-EP-5): rows with pe > 0 become `{t: UTC-midnight sec of time, pe}`. Stats come from `stats.mean10 ‖ mean` and `std10 ‖ std`.
- The series is not attached on an m/h TF. A failed load gives the toast "Chưa tải được dữ liệu P/E|CAPE".
- Alignment: each price bar gets the last observation dated before the **next** bar's open, so it works for D1/W1/MN and for monthly feeds on daily bars. Observations older than 45 days give whitespace (no stale fill). Re-aligned whenever the main series data changes. Fixture in IND-V2.
- Render: a line in its own subpane, P/E #42a5f5 or CAPE #ffa726, w2, 2 dp. **Step line** when freq is "monthly". Last value on.
- Price lines:
  - Mean "TB10N" #8b949e dashed with the axis label.
  - mean+σ "+1σ" #ef5350 dotted.
  - mean−σ "−1σ" #26a69a dotted (no axis label).
  - A custom autoscale widens the range to include mean ± σ so the band never scrolls out of view.
- Backfill: if the P/E history starts before the loaded bars, older price pages are requested through the normal lazy-load path, at most 8 pages, 250 ms apart, waiting up to 30 s for in-flight loads. It stops when history is exhausted or the source cannot page. The viewport is kept.
- The subpane height persists (OVL-2/AUTH-91).
- Evidence: L4324-L4345, L8195-L8255.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-109. [IND-8] Structure tab, Strategy tab (names only) and Đang bật tab
- **Structure tab** (8 structure assets only): checkbox rows "GEX (gamma walls)" and "CVD (subpane)". A dead label override renames "bookspot" to "Orderbook" for TradFi.
- **Strategy tab:** buttons "SONIC R", "BOB VOLMAN", "9 Lines". Then, when this browser holds a strategy applied from Quant, a button "📥 Từ Quant (gần nhất)". Behaviour belongs to another agent.
- **Đang bật tab:**
  - "Chưa bật gì trên khung này." when empty.
  - Otherwise, a master button "Ẩn tất cả indicator" / "👁 Hiện tất cả indicator" (only when indicators exist).
  - Then one row per indicator: colour dash, label (click = settings), ⚙, ×.
  - One row per overlay: dot, legend name, ⚙ only for structure overlays, × "Tắt overlay".
  - One row per strategy/custom-code layer: cyan #22d3ee for code, violet #a78bfa for strategies, ✎ "Sửa code" for custom ones, ⚙, × "Gỡ chỉ báo"/"Tắt strategy".
- Evidence: L11497-L11542, L3730.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-110. [IND-9] Indicator instance persistence shape (extends #34)
- Per cell, each indicator is saved as `{type, params, hidden, sf?}`, where sf is the subpane stretch factor (4 dp). There is also a cell-level `indsHidden` (master hide), `mainSF`, `cvdSF` and `ocPaneSF`.
- Per-line overrides live inside params: `lineColors{}`, `lineWidths{}` (1–5), `lastVals{}`, `markerSizes{}` (1–4), `hidden{}`, `fillOpacity`, `fillColor`, `refs[]`, `refsOn`, `tfVis`, and divergence `div/divType/divLook`.
- Evidence: L6165-L6174, L1656-L1676, L11679-L11699.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

## Regime bands, divergence, volume profile, HTF candles, macro band

### AUTH-111. [REG-1] Regime strip primitive, stacking and current-state pill
- Each regime indicator draws vertical colour bands over time ranges, behind the candles (z bottom).
- **Dynamic stacking:** active regime indicators, in pane order, get slot k = [0.05·k, 0.05·k+0.04] of the pane height (pixel space from the top). One regime sits at the top and N regimes stack without overlapping. The registry `band` values ([0,0.04], [0.05,0.09], [0.10,0.14], [0.15,0.19]…) are only initial placeholders.
- Segments: runs of equal per-bar state are merged. A segment's t2 is the first bar of the next run; the final run ends at the last bar. A null state or null colour leaves a gap (e.g. "neutral" has no colour). A zero-width segment becomes 1 px. See REG-V9.
- Colour = the user's colorParam ‖ the registry state colour, at alpha = fillOpacity ‖ legacy `bgOpacity` (default 55; volregime 60).
- State pill (z top): text "<name without parenthetical>: <state label>", e.g. "Trend Detector: Tăng ↑".
  - Weight-600 11 px system font, **right-aligned** 8 px from the right edge, vertically centred on the strip.
  - Pill fill = the solid state colour at 0.95. Text is #0e1116 when luminance > 0.6, else #fff. A 1 px ring is drawn at 28% alpha.
  - With no state, the label is "—" in #cfd8dc. "Hiện chữ trên chart" off hides the pill.
- Recompute only when the bar count changes (on a closed bar), never per tick.
- Evidence: L2669-L2736, L3122-L3144, L6489-L6492, L6632-L6651; vector REG-V9.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-112. [REG-2] Trend Detector (trenddet) — per-bar port of the server "detectRegime"
- Needs ≥ 100 bars, otherwise every bar is "neutral".
- Inputs: smaLen 100, atrLen 14, atrMult 1.5. The ATR is Wilder RMA seeded with the SMA of the first atrLen true ranges, where TR[0] = H−L.
- CTF swings (3-bar pattern):
  - Swing high at i when H[i] < H[i−2] and H[i−1] < H[i−2]. Its value is max(H[i], H[i−1]), carried forward.
  - Swing low is the mirror (min of L[i], L[i−1]).
- The HTF is resampled from the loaded bars. Step-up by CTF seconds:
  - ≤ 300 → 1H; ≤ 1800 → 4H; ≤ 3600 → 1D; ≤ 14400 → 1W; ≤ 43200 → 1W; otherwise 1M (2629800).
  - Buckets: epoch-floored, except weeks (Monday 00:00 UTC, offset 345600) and months (calendar).
  - HTF swing highs/lows use the same 3-bar rule on HTF candles. Only the **last closed HTF bucket** (current bucket − 1) is used, which avoids look-ahead.
- Per bar, with a = ATR, sma = SMA(close, 100), hH/hL = HTF swing high/low:
  - cond1Up: close > sma + 1.5a **and** close > hH + 1.5a.
  - cond1Dn: close < sma − 1.5a **and** close < hL − 1.5a.
  - cond2Up, over the last 5 bars (i−4..i): minH = min of the CTF swing highs and minS = min of the SMAs. True when minH > hH **and** (minH > hL **or** hH < hL) **and** minH > minS.
  - cond2Dn: maxL = max of the swing lows and maxS = max of the SMAs. True when (maxL < hH **or** hH < hL) **and** maxL < hL **and** maxL < maxS.
  - State = uptrend if cond1Up‖cond2Up, else downtrend if cond1Dn‖cond2Dn, else sideways.
  - It stays neutral where SMA, ATR or the HTF swing levels are missing.
- Colours: Tăng ↑ #26a69a, Giảm ↓ #ef5350, Đi ngang ↔ #787b86, neutral uncoloured.
- Observed property (REG-V5): a steady HTF uptrend that never prints an HTF swing high leaves the bars "neutral".
- Evidence: L2862-L2929, L3043-L3081; vectors REG-V5, REG-V11, REG-V12.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-113. [REG-3] Volatility Regime (volregime)
- Log returns r[i] = ln(C[i]/C[i−1]).
- σ[i] = sample standard deviation (divisor c−1) over the last `win` = 20 returns, starting at i = win, with ≥ 2 values required.
- Thresholds are **whole-window** quantiles of all σ: q(f) = sorted[min(n−1, floor(f·n))] with f = p33/100, p66/100, p90/100 (defaults 33/66/90). At least 4 σ values are needed.
- State per bar: ≥ q90 extreme "Cực đoan" #ef5350, ≥ q66 high "Cao" #ff9800, ≥ q33 normal "Vừa" #787b86, otherwise low "Thấp" #26a69a.
- Inputs: win 5–200, p33 5–60, p66 40–90, p90 70–99.
- Note: the quantiles use the full loaded window, which includes future bars relative to each bar (look-ahead by design).
- Evidence: L3082-L3106, L1605; vector REG-V6.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-114. [REG-4] ADX strength, Bull/Bear (MA) and SuperTrend regimes
- **ADX** (period 14, trendTh 25, rangeTh 20):
  - Wilder sums of TR, +DM and −DM from bar 1 (+DM counts when up > dn and up > 0).
  - DI = 100·sum/ATRsum. DX = 100·|pdi−mdi|/(pdi+mdi).
  - First ADX = mean of the first `period` DX values, then Wilder smoothing. Needs ≥ 2·period+1 bars.
  - ADX < rangeTh → range "Sideway/Yếu" #607d8b. ADX ≥ trendTh → up "Mạnh ↑" #26a69a if pdi ≥ mdi, else down "Mạnh ↓" #ef5350. Otherwise weak "Đang hình thành" #ffb300.
- **Bull/Bear** (maLen 200): close ≥ SMA200 → bull "Bull (Tăng giá)" #26a69a, else bear "Bear (Giảm giá)" #ef5350. Null before the SMA exists.
- **SuperTrend regime** (10, ×3):
  - Bands use hl2 ± m·ATR(Wilder, SMA-seeded, TR[0] = H−L) with the usual ratchet: the upper band can only fall while the previous close ≤ the previous upper band, and the lower band is the mirror.
  - Initial direction = close > hl2. It flips down when close < the previous lower band and up when close > the previous upper band.
  - up "Tăng ↑" / down "Giảm ↓".
- Evidence: L3145-L3201; vector REG-V7.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-115. [REG-5] Choppiness and TTM Squeeze regimes
- **Choppiness** (14, chopTh 61.8, trendTh 38.2):
  - CI = 100·log10(ΣTR(n)/(maxH−minL))/log10(n), from i = n, where TR[0] = 0 and TR[i] is the standard true range.
  - ≥ chopTh → chop "Sideway/Nhiễu" #607d8b; ≤ trendTh → trend "Trending" #26a69a; otherwise transition "Chuyển tiếp" #ffb300.
- **TTM Squeeze** (len 20, bbMult 2, kcMult 1.5):
  - Mid = SMA20, sd = population stdev, ATR = Wilder.
  - If the BB upper < KC upper and the BB lower > KC lower → squeeze "Nén (sắp bung)" #ff9800.
  - Otherwise up "Bung ↑" #26a69a if close ≥ mid, else down "Bung ↓" #ef5350.
- Evidence: L3202-L3230; vector REG-V7.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-116. [REG-6] Market Structure, Drawdown and Volume regimes
- **Market Structure (Dow):**
  - Uses the CTF 3-bar swings carried forward (REG-2/AUTH-112). A change in the carried swing high shifts prevH ← lastH and sets lastH to the new value; lows likewise.
  - Once both prev values exist: HH and HL → uptrend "Tăng (HH/HL)" #26a69a; LH and LL → downtrend "Giảm (LH/LL)" #ef5350; otherwise range "Đi ngang" #607d8b.
  - The state persists between swing changes.
- **Drawdown:**
  - Running peak of close within the loaded window. dd = (C−peak)/peak.
  - dd ≥ −3% → high "Gần đỉnh" #26a69a; ≥ −10% → pullback "Điều chỉnh nhẹ" #ffb300; ≥ −20% → correction "Điều chỉnh" #ff7043; otherwise bear "Gấu (>-20%)" #ef5350.
  - Example: closes 100, 102, 103, 97, 89, 80, 100.5 → high, high, high, pullback, correction, bear, high (REG-V10).
- **Volume regime** (20, hiPct 150, loPct 50):
  - ratio = vol/SMA(vol,20). ≥ 1.5 → high "Cao (conviction)" #42a5f5; ≤ 0.5 → low "Thấp (yếu)" #37474f; otherwise normal "Bình thường" #607d8b.
  - All null when the symbol has no volume (FX).
- Evidence: L3231-L3268; vectors REG-V8, REG-V10.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-117. [REG-7] HMM and Hurst regimes (heavy, new-bar only)
- **HMM** (iters 15, clamped 3–40; needs ≥ 80 bars and ≥ 50 returns):
  - 3-state Gaussian HMM on log returns.
  - Initial means are the 17th/50th/83rd percentiles. Variances are the global variance (floor 1e-12). A = 0.8 diagonal / 0.1 off-diagonal; π uniform.
  - Scaled Baum-Welch for `iters` rounds (updating μ, σ², A, π), then Viterbi in log space with a +1e-300 guard.
  - States are labelled by ascending mean: down "Trend ↓ (xác suất)" #ef5350, chop "Chop/Nhiễu" #607d8b, up "Trend ↑ (xác suất)" #26a69a. Bar 0 is null.
- **Hurst (DFA)** (window 100 with a minimum of 40, persistTh 55, revertTh 45):
  - For each i ≥ W: profile = cumulative sum of the demeaned returns in the window. Scales are those of {4, 8, 16, 32} that are ≤ W/2.
  - Per scale, linearly detrend non-overlapping boxes. F = √(Σe²/(nb·s)).
  - H = least-squares slope of ln F against ln s.
  - H ≥ 0.55 → trend "Trend-bền (H>0.5)" #26a69a; ≤ 0.45 → revert "Hồi quy (H<0.5)" #ab47bc; otherwise random "Ngẫu nhiên (H≈0.5)" #607d8b.
- Evidence: L3269-L3343; vector REG-V8.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-118. [REG-8] Volatility Percentile (rangevol) and Breakout Compression scores
- **rangevol** (method range|atr|realized|parkinson, period 20, history 200):
  - Raw window measure over the last `period` bars, by method:
    - range: ln(HH/LL).
    - atr: mean(TR/prevClose).
    - realized: population stdev of log returns (needs > 1).
    - parkinson: √(Σln²(H/L)/(n·4ln2)).
  - Score = fraction of earlier raws (from max(period−1, i−history) to i−1) that are ≤ the current raw. It needs ≥ min(20, history) samples. The score is **plotted on bar i+1**, and the forming last bar is excluded.
  - Refs 0.2 and 0.8. Subpane line #00bcd4 w2.
- **compression** (period 20, history 200, persistence 5):
  - raw = ln(HH/LL).
  - The history ends before the current window starts (k ≤ i−period, from max(period−1, histEnd−history+1)).
  - narrow = 1 − (less + 0.5·equal)/total, with total ≥ min(20, history).
  - sustained = mean of narrow over the last `persistence` bars, all of which must exist.
  - Score √clamp01(narrow·sustained), plotted on bar i+1.
  - Refs 0.8 and 0.95. Line #facc15 w2.
- Both recompute only on a new bar.
- Evidence: L2930-L2994, L6652-L6655; vector REG-V14.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-119. [REG-9] HTF candles overlay (htf)
- HTF = params.htfSec when > 0, else the REG-2/AUTH-112 step-up table. If HTF ≤ CTF (CTF = spacing of the last two bars), it is forced back to the step-up value.
- Buckets are built from the loaded bars with the REG-2/AUTH-112 bucket keys: O = first open, H/L = extremes, C = last close, plus first/last bar time and index.
- Drawing (polyline primitive plus a fill primitive behind the candles):
  - Candle mode: the wick is a vertical line at the time of the bucket's **middle real bar** (so it always maps to a coordinate), width = `width` (1). The body is a closed hollow rectangle open↔close from the first to the last bar time, width = width+1. The fill is the body area at fillOpacity (default 12%).
  - Box mode ("Hộp cả cây"): one hollow high↔low rectangle, no wick, filled high↔low.
- Up/down is decided by close ≥ open. Colours #26a69a / #ef5350 at stroke opacity. The forming bucket is drawn live and rebuilt every tick.
- Evidence: L2995-L3042, L6484-L6488, L6706; vector REG-V13.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-120. [REG-10] Divergence detection on oscillator subpanes (RSI / MACD / Stoch / OBV / MFI)
- Settings fields:
  - "Phân kỳ" checkbox "Hiện phân kỳ" (`div`, default off).
  - "Loại": Thường (đảo chiều) | Ẩn (tiếp diễn) | Cả hai (`divType`, default both).
  - "Độ nhạy pivot" 2–50 (`divLook`, default 5).
  - Help text: "Pivot nhỏ = nhiều tín hiệu (nhạy/nhiễu); lớn = ít, chắc hơn. Nét liền = thường, nét đứt = ẩn."
- Oscillator series used: RSI line, MACD line (not the histogram), Stoch %K, the OBV array, the MFI array.
- Pivots are taken on the **oscillator** with a symmetric look: strictly greater (high) or strictly lower (low) than every value within ±look. Pivots whose left neighbourhood contains a null are skipped; a right-side null kills the pivot.
- Consecutive same-type pivots no more than 60 bars apart are compared on the **price** at the pivot bars:
  - Highs: price high HH with osc LH → regular bearish "Bear". Otherwise price LH with osc HH → hidden bearish "H.Bear".
  - Lows: price low LL with osc HL → regular bullish "Bull". Otherwise price HL with osc LL → hidden "H.Bull".
- Drawing on the oscillator's own pane:
  - Segments connect the oscillator values at the two pivots. Regular lines are solid w2; hidden lines are w1 dashed [4,3].
  - Green #26a69a for bullish, red #ef5350 for bearish.
  - Circle markers with text at the 2nd pivot: above the bar for bearish, below for bullish, size 1.
  - Labels are de-cluttered: a label within max(look, 4) bars of the previous kept label at the same position is dropped. Lines are kept.
- Recomputed only on a new bar. Confirmed-only, so a signal can appear at the earliest `look` bars after the pivot.
- Evidence: L3394-L3461, L6546-L6557, L11710-L11716; vectors REG-V1, REG-V2.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-121. [REG-11] Volume Profile binning, POC and 70% value area
- Rows = clamp(rows, 5, 100), default 24. Range = [min low, max high] of the bars in the profile. A flat range is widened by |min|·1e-4. rowH = (max−min)/rows.
- Each bar's volume is spread over the rows its low–high span overlaps, in proportion to the overlap. A zero-span bar spreads evenly over its rows. The volume counts as **up** when close ≥ open, else down. A total of 0 draws nothing (macro sources without volume).
- POC = the first row with the maximum sum.
- VA: start at the POC and repeatedly add the neighbour row with the larger sum (ties go to the upper row; an exhausted side counts as −1) until the accumulated volume ≥ 70% of the total.
- Line prices: POC = min+(poc+0.5)·rowH, VAH = min+(vaHi+1)·rowH, VAL = min+vaLo·rowH.
- Fixtures: REG-V3 (POC 12.25, VA 11–13) and REG-V4 (flat guard).
- Evidence: L3463-L3502, L3641-L3655; vectors REG-V3, REG-V4.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-122. [REG-12] Volume Profile modes and rendering
- **visible** mode (default, "VP Visible"):
  - One profile over the bars inside the visible time range, needing ≥ 2 bars. It is anchored to the **right edge**, growing left, with max width = widthPct (10–60, default 30)% of the pane width.
- **session** mode ("VP Phiên(n)"):
  - The last `sessions` (1–15, default 5) trading days. VN stock/index/derivative symbols use the 09:00 ICT session bucket; everything else uses the UTC day.
  - Each profile is anchored at its session's first bar, growing right, with width = max(8, widthPct·session span px).
  - Sessions entirely off-screen are skipped. A session whose start has scrolled off is anchored at x = 0.
- Rows:
  - The bar length is proportional to row volume ÷ max row volume, split into an up part then a down part.
  - Rows inside the VA use the up/down colour at fillOpacity (default 45). Rows outside use 45% of that alpha. A 1 px gap separates rows.
- POC line: solid, width = `width`, colour pocColor ‖ color #ff9800. VAH/VAL: dashed [3,3] w1, colour vaColor ‖ color. Toggles "POC" and "Value Area 70% (VAH/VAL)".
- Binning is cached by range, bar count and last close, and recomputed in the pane view on pan, zoom or data change.
- Evidence: L3602-L3726, L1575, L11728-L11734.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-123. [REG-13] Volume Profile "exact" footprint upgrade (⚡)
- For 8 instruments (aliases: BTC/BTCUSDT→btc, ETH→eth, SOL→sol, XAUUSD/xyz:GOLD→gold, XAGUSD/xyz:SILVER→silver, WTICOUSD/xyz:CL→wti, SPX500USD/xyz:SP500→sp500, NAS100USD/US100/XYZ100→us100; also bn:/fx:/us: prefixes), the bar-approximated profile is upgraded to real per-price buy/sell bins from the footprint feed (C-EP-10).
- File TF = the chart TF if it is 1m/5m/15m/1h/4h/1d. Otherwise 1m for minute aggregates, 1h for hour aggregates, 1d for d/w/M.
- **All-or-nothing:** every UTC day that has chart bars in the range must have a file. A manifest `_dates.json` miss or an empty file means fall back to the approximation (no half-exact profile).
- Exact bins reuse the approximation's min/max/rows. Bin prices off the axis are clamped to the edge rows. The same POC/VA rules apply.
- While pending, the approximation is drawn (or the last good exact result, to avoid flicker), and a redraw follows when the data arrives.
- In visible mode the exact lookup waits until the visible range has been stable for 250 ms, then re-pokes after 300 ms. Live ranges re-key every 60 s.
- An exact profile draws "⚡" at its top corner. Caches are trimmed at 120 bins / 60 last-good / 250 files.
- Evidence: L3503-L3601, L3630-L3633, L3686, L3702-L3709.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-124. [REG-14] Macro economic event band (setting "Sự kiện vĩ mô (high impact)", default off)
- Data: `news.turtletrading.vn/api/calendar?kind=macro` (C-EP-9). Shared cache 5 min. Events are sorted by ts and those without ts are dropped. A failure memoises the old or empty list for 5 min.
- Currency filter (`econCcys`):
  - The symbol is stripped of its prefix and non-alphanumerics, then upper-cased.
  - Include the last 3 letters if they are one of USD, EUR, GBP, JPY, AUD, NZD, CAD, CHF, CNY. For 6-character symbols, also the first 3.
  - If nothing matches (crypto, US or VN stocks), use USD.
  - Always include "All".
- Placement: each event maps to a **fractional logical bar index**: the containing bar + (ts−barTime)/tfSec (max 0.99). Future events extrapolate as lastIndex + (ts−lastT)/tfSec, up to 60 bars right of the last bar. Events within the same quarter-bar (round(l·4)/4) form one group.
- Drawing:
  - A vertical band at each group, width clamp(barSpacing, 2, 14), colour = candle-down colour ‖ #ef4444 at alpha 0.09, behind the candles.
  - A pill pinned to the bottom of the price pane (z top): text "<CCY>" or "<CCY>·<n>", bold 9 px. bg α 0.18, border α 0.85, text in the solid colour.
  - Pills closer than 26 px to the previous one are skipped; the bands remain.
- Hover hit-test (raw pointer within 30 px above the pane bottom):
  - Tooltip header "<day> <date>".
  - Up to 5 rows "<time> · <ccy> <title>" with "TT <actual> · DB <forecast> · Trước <previous>", then "+n tin nữa".
- Hidden on non-time chart types.
- Evidence: L2738-L2860, L5990-L6016, L6042-L6060, L6083-L6110, L220, CI1589; vectors REG-V15, REG-V16.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-125. [REG-15] Regime/indicator compute invariants worth keeping
- Indicators compute on raw bars including the forming bar (extends #39). The exceptions are rangevol/compression, which exclude the forming bar and shift by one.
- Regimes, divergence, rangevol and compression recompute only when the bar count changes. HTF, SMC and VP rebuild on every tick.
- Master-hidden or individually hidden indicators pause their recompute and catch up when un-hidden.
- Evidence: L1548-L1551, L6643-L6660, L6706-L6707.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

## MTF confluence panel

### AUTH-126. [MTF-1] Data routing and endpoints (follows the active pane's symbol)
- base = ovBase(sym), kind = classify(sym), display = friendly symbol.
- VN equities (kind stock|index|derivative): `GET {DS}/api/<kind>/<sym>.json`, using `confluence {color, label, detail}`, `d1.regime` and `w1.regime` (MTF-5/AUTH-130).
- Everything else (crypto/binance, forex, US, …):
  1. Bundle fast path: `GET {DS}/api/bundle.json?h=floor(now/60000)` with no-cache, a 5-min controller cache and in-flight de-dup. Look up `coins[base]`.
  2. If missing or `rh == null`, the status becomes "computing…" and the general endpoint `GET https://data.signals.turtletrading.vn/mtf/<apiSym>?h=floor(now/300000)` is called (first entry of `coins`). apiSym is the bare base for crypto, `fx:<PAIR>` for forex, and the raw symbol otherwise.
- Every request carries a sequence number, so stale responses are ignored.
- Caches: VN and general responses are cached 5 min per key.
- No data → card "—" and "Không có dữ liệu MTF cho <disp>.", status "n/a".
- Evidence: L10840-L10912; endpoints C-EP-6/7/8.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-127. [MTF-2] Classification codes and confluence states (exact texts)
- Server codes per TF (1H = rh, 4H = rf, 1D = rd): 1 uptrend, −1 downtrend, 2 sideways, 0 (or anything else) neutral.
- Chips: "1H ↑", "4H ↓", "1D ~", or "—" for neutral. Classes: uptrend green, downtrend red, sideways #f0b35e, neutral dim. Chip backgrounds are the colour at 18% alpha.
- Confluence (the first matching rule wins; up/dn/sw = counts of 1/−1/2):

  | # | condition | class | label | detail |
  |---|---|---|---|---|
  | 1 | up = 3 | uptrend | "Đồng thuận tăng" | "1H, 4H, 1D đều tăng." |
  | 2 | dn = 3 | downtrend | "Đồng thuận giảm" | "1H, 4H, 1D đều giảm." |
  | 3 | up ≥ 2 and dn = 0 | uptrend | "Đa phần tăng" | "Đa số khung tăng, không khung nào giảm." |
  | 4 | dn ≥ 2 and up = 0 | downtrend | "Đa phần giảm" | "Đa số khung giảm, không khung nào tăng." |
  | 5 | sw = 3 | sideways | "Đều đi ngang" | "1H, 4H, 1D đều đi ngang." |
  | 6 | up > 0 and dn > 0 | sideways | "Phân kỳ" | "Có khung tăng và khung giảm cùng lúc — chưa đồng pha." |
  | 7 | otherwise | sideways | "Đang chuyển" | "Các khung đang chuyển trạng thái." |

- Note: all-neutral (0,0,0) falls through to rule 7 ("Đang chuyển", sideways), not neutral. A neutral card comes only from the empty or no-data path.
- The card gets class `confluence-card <class>` with a 3 px left border: green / red / #f0b35e / dim.
- Evidence: L4389-L4401, L10913-L10918, CI805-CI819; vector MTF-V1.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-128. [MTF-3] Gauge (meter) value and drawing
- zone = 4 if up = 3; 0 if dn = 3; 3 if up ≥ 2 and dn = 0; 1 if dn ≥ 2 and up = 0; otherwise 2.
- The needle rotates by 36·(zone−2)° about (100,100). The matching arc gets class `active` (opacity 1; the others stay at 0.35).
- SVG viewBox 0 0 200 130, radius-80 semicircle split into 5 arcs:
  - zone 0 #ef4444: (20,100)→(35.28,52.98).
  - zone 1 #f78c6c: →(75.28,23.92).
  - zone 2 #f0b35e: →(124.72,23.92).
  - zone 3 #9ccc65: →(164.72,52.98).
  - zone 4 #26a69a: →(180,100).
  - Stroke width 8. Ticks "Giảm" (left) and "Tăng" (right) in 8 px monospace. Needle triangle (96,100)-(100,28)-(104,100), pivot circle r = 7.
- Max width 180 px (240 px on the mobile sheet). Empty state resets the needle to 0° with no active arc.
- Evidence: L4402-L4405, L10919, L10935-L10936, CI1481-CI1493, CI820-CI825; vector MTF-V2.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-129. [MTF-4] Header, status text and LIVE indicator
- Header: "MTF — <SYM>" (uppercase small caps style). Status text cycles: "loading…" → ("computing…") → "live" when the market is open, or "closed", or "n/a".
- The header colour follows the consensus: uptrend var(--green), downtrend var(--red), sideways #f0b35e, neutral var(--text-dim). It stays neutral until data loads.
- When the symbol's market is open (`marketLive(classify(sym))`), a 7 px dot pulses at 1.4 s (opacity 1↔0.35 with an expanding glow) and the status turns the consensus colour. When closed, the dot is static gray #6b7280 and the status is gray.
- The status flips between live and closed as the session opens and closes, but only once data is loaded.
- The mobile FAB uses the same colour, and its dot pulses only when the market is open and data is loaded.
- Evidence: L10671-L10683, L10883, CI772-CI790, CI1476.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-130. [MTF-5] Toggle, defaults, refresh cadence, mobile sheet, VN variant
- Placement: the desktop panel sits in the right sidebar under the watchlist (CI1474-CI1496). `state.mtf` defaults to true.
- Desktop (UI v2): at startup, if the window is wider than 820 px and the panel is hidden, it is **forced on**. The comment says it is "core context on desktop". The "MTF" pill toggles it, persists `state.mtf` and refreshes.
- Refresh triggers: an interval every 300000 ms (5 min) for the active symbol, active-pane change, symbol change of the active pane, universe roster arrival, opening the sheet, and enabling the panel.
- Mobile (≤ 820 px):
  - The pill is hidden. A floating "MTF" button sits at the top-right of the chart (top 38 px, right 6 px, 26 px tall, consensus-coloured border).
  - The first tap opens a bottom sheet (fixed, 8 px insets, max width 420 px, z 201) over a dim backdrop rgba(0,0,0,.45). The sheet uses larger type: label 15 px, detail 13 px, chips 12 px.
  - Fetching is **lazy**: nothing is requested until the first open. Afterwards the button keeps its consensus colour.
  - The backdrop or ✕ closes the sheet.
- VN equities variant: the card class comes from `confluence.color`. The label is `confluence.label` with leading non-word characters stripped; the detail is `confluence.detail`. Chips are "D1 ↑/↓/~/—" and "W1 …".
  - Gauge: uptrend → zone 4 if the label contains "Cả 3" or "đồng pha", else 3. Downtrend → 0 or 1 by the same test. Otherwise zone 2.
- The panel state is also exposed to the in-app assistant context (enabled, direction, hasData), with an action that switches the panel on or off.
- Evidence: L8849, L9155, L9309-L9310, L9534-L9546, L10820-L10838, L10921-L10930, L5329, L8930, L9017-L9020, CI1137-CI1148, CI1460-CI1462.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-131. [MTF-6] Server-side classification rule (inferred — needs live confirmation) *(reference-only / optional)*
- The client never classifies MTF itself. The codes come from Turtle's `signal-board/worker-mtf/regime.js` `detectRegime`.
- The chart's Trend Detector is documented as a "vectorized per-bar port" of that worker, which returns only the last bar's state ("Pine © VuTien_Turtle_Trader"). So the per-TF code is most likely Trend Detector's **last-bar state** (REG-2/AUTH-112) on 1H, 4H and 1D bars respectively:
  - codes 1/−1/2 = uptrend/downtrend/sideways;
  - 0 = neutral for insufficient data;
  - HTF per the Pine convention cited in the comments (1h→1D, 4h→1W, 1d→1M).
- BackCom may compute MTF locally with the REG-2/AUTH-112 algorithm on its own 1H/4H/1D bars, then apply MTF-2/AUTH-127/MTF-3/AUTH-128 unchanged.
- Confirm against live bundle.json values for a few symbols before claiming parity.
- Evidence: L2862-L2866, L4389-L4390, L10913-L10918.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

## Market structure / SMC indicator

### AUTH-132. [SMC-1] SMC swing detection and HH/LH/HL/LL labels
- L = max(2, round(swingLen)), default 5. Needs n ≥ 2L+3 bars, otherwise empty.
- A pivot high at i (L ≤ i < n−L) requires H[i] **strictly greater** than every high within ±L. A pivot low mirrors this with lows. The pivots are confirmed L bars later.
- Labels compare each pivot with the previous pivot of the same kind: high → "HH" if higher, else "LH"; low → "LL" if lower, else "HL". The first pivot of each kind gets no label.
- The labels are kept sorted by time, last 150.
- Drawn as circle markers above (highs) or below (lows) the bar, in the swing colour #787b86 at stroke opacity.
- Evidence: L2315-L2330, L1763; vectors SMC-V1, SMC-V3.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-133. [SMC-2] BOS / CHoCH and order blocks
- Walk the bars, holding the latest **confirmed** pivot high/low. A pivot becomes available at bar idx+L.
- When close > the unbroken pivot high:
  - Record a bullish break from the pivot bar to the break bar at the pivot price. It is a **CHoCH** if the prior trend was −1, else a **BOS**.
  - Mark the pivot broken and set trend = +1.
  - Bullish OB = the last down-close candle (close < open) between the break bar−1 and the pivot bar. Its zone is that candle's high..low. It extends until the first later bar whose low ≤ the OB low (then inactive), else to the last bar (active).
- When close < the unbroken pivot low: the mirror. Bearish OB = the last up-close candle, invalidated by a later high ≥ its high. Trend = −1.
- Only one break is evaluated per bar, and the high break takes precedence. Keep the last 80 breaks.
- Drawing: a dashed [4,3] w1 horizontal line from pivot to break, coloured BOS #facc15 or CHoCH #ff6d00. An arrow marker at the break bar (bull: arrowDown above the bar; bear: arrowUp below) with the text "BOS"/"CHoCH". BOS and CHoCH have separate toggles.
- Evidence: L2335-L2354, L1762; vector SMC-V1.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-134. [SMC-3] Fair Value Gaps and Inversion FVGs
- Bull FVG at the middle bar m when H[m−1] < L[m+1]: zone L[m+1] (top) .. H[m−1] (bottom). Bear FVG when L[m−1] > H[m+1]: zone L[m−1] .. H[m+1].
- Fill tracking from m+2: the remaining zone shrinks with wicks (bull: top ← min(top, max(bottom, low)); bear: bottom ← max(bottom, min(top, high))). When top ≤ bottom the gap is filled and inactive, ending at that bar. Otherwise it stays active to the last bar.
- **Inversion:** the first *closed* bar (the forming bar is excluded) that **closes** beyond the original far edge (bull: close < bottom; bear: close > top) stops tracking and creates an IFVG.
  - The IFVG has the opposite direction over the **original** gap bounds, starting at the inversion bar.
  - It is mitigated by later retests from the other side (bull origin: bottom ← max(bottom, min(top, high)); bear origin: top ← min(top, max(bottom, low))) and becomes inactive when it closes up.
  - A wick sweep alone consumes an FVG without creating an IFVG.
- Colours: FVG up #26a69a / down #ef5350. IFVG up #00bfa5 / down #ff5252. Boxes are filled at fillOpacity (legacy `boxOpacity`, default 14%).
- Evidence: L2355-L2386, L1756-L1758; vector SMC-V2.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-135. [SMC-4] Zone budget: maxZones nearest active zones with per-kind reservation
- Candidates: only **active** FVG, IFVG and OB zones whose kind is not hidden. Inactive zones are never drawn.
- Sort by distance from the last close (0 if inside the zone, else the gap to the nearest edge). Ties go to the newer t1.
- Reservation: take the nearest zone of each kind first. If that set fits in `maxZones` (1–30, default 5), fill the remaining slots by distance. Otherwise keep the nearest `maxZones` overall.
- Output per kind is re-sorted by t1. Zones extend to the last bar.
- Evidence: L2387-L2404; vectors SMC-V1, SMC-V2.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-136. [SMC-5] Equal highs / equal lows (liquidity)
- tol = 0.25 × the mean bar range (H−L) over bars 1..n−1. This is a whole-window average, not a rolling ATR.
- Consecutive pivot highs within tol form an EQH at max(both) from the earlier pivot. It extends until the first later bar whose high > the level (the sweep), else to the last bar. Consecutive pivot lows form an EQL at min(both), ended by a low < the level.
- Keep the last 60.
- Drawn as a dashed [2,2] w1 line, EQH #ab47bc and EQL #ab47bc, with separate toggles "Thanh khoản đỉnh (EQH)" / "Thanh khoản đáy (EQL)".
- Evidence: L2331-L2334, L1765; vector SMC-V3.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-137. [SMC-6] Premium / Discount zones (hidden by default)
- Use the last pivot high and the last pivot low. The wave is valid when high > low, they are on different bars, and **no bar from the earlier of the two pivots onward** trades above the high or below the low. Once price leaves the range, the pair stays stale until a new pair is confirmed.
- When valid: eq = (high+low)/2. Premium box eq..high, colour #ef5350. Discount box low..eq, colour #26a69a. Both run from the wave start to the last bar.
- The default `hidden.pdz = true`, so the user must enable "Premium/Discount".
- Evidence: L2405-L2412, L1574, L1760; vectors SMC-V1, SMC-V2.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

### AUTH-138. [SMC-7] SMC indicator wiring, params and style
- Registry `smc` "SMC", overlay, category "Cấu trúc giá". Inputs: "Swing length" 2–50 (5) and "Tối đa vùng đang hiện" 1–30 (5).
- Elements with Show toggles: BOS (phá cấu trúc), CHoCH (đảo cấu trúc), Swing HH/HL/LH/LL, Fair Value Gap, Inversion FVG, Order Block, EQH, EQL, Premium/Discount.
- Colour params: fvgUp, fvgDn, ifvgUp, ifvgDn, obUp #2962ff, obDn #ff6d00, struct #facc15, choch #ff6d00, swing #787b86, eqh, eql, prem, disc.
- Lines and markers use the stroke opacity; boxes use fillOpacity.
- Rendering: one fill primitive for all boxes (behind the candles), one polyline primitive for BOS/CHoCH/EQH/EQL, and series markers for swing and break labels sorted by time.
- Recomputed every tick (it is not gated).
- Legend label "SMC(<len>, vùng <z>)".
- Distinct from the regime-strip "Market Structure" indicator (REG-6/AUTH-116), which only colours the HH/HL vs LH/LL state.
- Evidence: L1574, L1751-L1768, L6474-L6479, L6672-L6674, L11738-L11742, L12290-L12291.
- REA review evidence: E3 `ev_bf707a916c03…`, EA1 `ev_be12e5f12f35…`

## Reading hub (blog) in the signed-in session

### AUTH-139. [READ-1] Reading hub: signed-in view is identical; no personal reading features exist
- Blog frame storage: `localStorage.tt_theme` only, `sessionStorage.tt_sid`; no cookies; one form control (search `#q`); no comment widget, no saved/bookmark, no reading history or progress, no TOC, no share buttons on posts (the only "Chia sẻ" text is inside an article body).
- Post page: Article JSON-LD (+ 2 Organization nodes), related section (`.related`), same header/sidebar.
- BackCom's library extras (highlights, notes, progress) are therefore BackCom-only; parity needs none of them.
- Evidence: DA5 driver-blog.json steps home-structure, post-fetch; src/blog_home.html, src/blog_post.html; EA2
- REA review evidence: EA2 `ev_41964ba2b94d…`

### AUTH-140. [READ-2] Home list order is curated, not chronological; "Bài nổi bật" is a separate ranked list
- Page 1 order observed (card dates): 28/10, 21/10, 14/11, 11/11, 7/10, 1/10, 31/10, 25/9, 24/10, 17/9, 15/10, 14/10 (2026), after a pinned disclaimer card dated 1/10/2024 ("CÔNG CỤ MIỄN PHÍ HỖ TRỢ TRADER", class `featured`).
- "Bài nổi bật" sidebar (7 items): TẤT TẬT VỀ ĐẦU TƯ TÀI CHÍNH!, TẤT TẬT VỀ LÝ THUYẾT TRÒ CHƠI, ĐẠO ĐỨC KINH KỲ 1…, DOSTOEVSKY…, LÀM SAO BIẾT MÌNH ĐÚNG?, RỐT CUỘC CÁI GÌ ĐANG TỒN TẠI?, PHÁT FREE KHÓA HỌC…; 5 of 7 are also on page 1. The ranking is computed server-side at build time (likely popularity); it cannot be derived from the page. BackCom: define its own explicit `featured`/`rank` field in data.
- Excerpts end with "…" at varying lengths (37–181 chars observed).
- Topic counts: Đầu tư & Tài chính 30, Xác suất & Ngẫu nhiên 24, Phương pháp & Backtest 18, Vĩ mô & Vàng 16, Triết học & Đạo 15, AI & Tri thức 15, Tâm lý & Kỷ luật 13, Chiến lược & Edge 11, Crypto & Blockchain 7, Khác 1. Archive: years → months with counts (2026: Th11 2, Th10 13, Th9 7 …).
- Evidence: DA5 driver-blog.json; src/blog_home.html
- REA review evidence: EA2 `ev_41964ba2b94d…`

### AUTH-141. [READ-3] Feeds and machine-readable surfaces
- `GET /feed.xml` → RSS 2.0 (`application/xml`, channel title, link, `language vi`, description, atom self link). `/sitemap.xml` → urlset with `xhtml:link rel="alternate" hreflang` pairs (vi/en). `/robots.txt` carries Cloudflare content-signal terms. `/rss.xml`, `/atom.xml`, `/search.json`, `/index.json` → 404 (search index stays embedded in each page, #66).
- BackCom: publish `/library/feed.xml` and include library URLs with hreflang in its sitemap.
- Evidence: DA5 step feeds
- REA review evidence: EA2 `ev_41964ba2b94d…`

### AUTH-142. [READ-4] Hub embedding of the reader
- Hub route `/blog` ↔ `blog.turtletrading.vn/?hubtheme=<theme>`; the hub keeps the reader iframe alive while other tabs are used and restores the last tab from `th_tab` (per device, never synced).
- Evidence: DA6 recon-1.json; src/hub_inline_3.js HUB132-HUB160, HUB543-HUB620
- REA review evidence: EA2 `ev_41964ba2b94d…`

## Hub tab map — candidate future BackComTrader utilities (named only, no deep REA)

| Hub tab (route) | Child app | What it does | Candidate BackCom utility |
|---|---|---|---|
| Chart (/chart) | chart.turtletrading.vn | Multi-chart (this ledger + #1–#62) | already /tools/chart |
| Signal (/signals/btc) | signals.turtletrading.vn/chart/<sym> | Per-asset signal page: live 1H regime state + countdown, open signal table (direction, entry, SL, PnL % and R, age) and signal history (181 for BTC), multi-TF regime card, big taker trades (≥$250K), macro regime (Risk-Off · confidence %), liquidation pressure ratio (Σshort vs Σlong), positioning (crowd/whale L/S, COT σ, Fear & Greed), options positioning (net GEX, flip, max pain, call/put walls), related news | Signal / asset dashboard per symbol |
| Market Structure (/gex) | signals.turtletrading.vn/gex | Order-flow + options workstation: footprint, CVD, big tape (≥$5M), spot/perp order-book heatmaps, liquidation heatmap, GEX levels, volume; GEX profile by strike, net/0DTE/call/put GEX, P/C, flip, max pain, pin %, ATM IV, 1σ, vanna, charm; funding, retail/whale L/S, COT, F&G, house exposure; GEX history, level behaviour, net dollar flow; guide | Options & order-flow (GEX) dashboard (needs a data source) |
| Positioning (/positioning, cross-link) | signals.turtletrading.vn/positioning | Cross-asset crowd-positioning table: retail L/S, whale L/S, funding, COT index σ, Fear/Greed, contrarian flag for crypto, indices, metals, energy, FX, VN100; house exposure (papertrade, GMX); Perp Radar | Positioning / sentiment table |
| Phân tích (/phantich) | phantichcoban.turtletrading.vn | Fundamental screener: 1 518 VN stocks (HOSE/HNX/UPCOM) + Crypto, US stocks, Macro tabs; filters (exchange, industry, watchlists, 1-click strategies), columns price, intrinsic value, margin of safety %, market cap, valuation, P/E, P/B, moat (Wide/Narrow); compare; per-stock analysis | Stock/crypto fundamental screener |
| News (/news) | news.turtletrading.vn | AI-summarised news hub: "market focus today" bullets by theme (macro, geopolitics, crypto), top 12 stories in 24 h, sections (geopolitics, markets, crypto, tech, VN business/policy/life), analysis, community, video, repos, predictions, recommended reading, event calendar | News digest + economic calendar (BackCom has an econ calendar tool) |
| Training (/replay) | replay.turtletrading.vn | Bar-replay trainer: symbol/TF, HTF and HTF2 panes, layouts, play/step at 1×–500×, demo-live, jump/random, $10 000 paper account, market/limit/stop orders with SL/TP, risk-% auto sizing, pending orders, closed trades, ~40 indicators + custom code | Chart replay / paper-trading trainer |
| Quant (/quant) | quant.turtletrading.vn | In-browser JS strategy backtester: data 2017-26, TF, range, initial capital, slippage, fee, funding; parameter sweep, robustness matrix (symbol × TF × period), walk-forward, portfolio synthesis, stats, market lab, history, strategy versions, import .js, debug step-by-bar, "Apply to Chart" (→ #strat=) | Strategy backtester |
| Overview (/overview, toolbar link) | chart.turtletrading.vn/overview | Market overview: crypto / VN / US bubbles or table, 1h–1Y windows, size by % or market cap, top 50–all, breadth (% advancing), Fear & Greed | Market heat-map / bubbles |
| Khác → Tài chính (/wealth) | wealth.turtletrading.vn | Personal net-worth tracker: portfolio (crypto, VN/US stocks, gold, cash), on-chain wallets, cash flow, spending, journal, goals, debts, trades; prices hourly; local + device sync | Portfolio / net-worth tracker |
| Khác → BĐS (/bds) | bds.turtletrading.vn | Vietnam real-estate prices: choropleth of asking price per m² by province, 34 province profiles, district price table (price, growth %/yr, gross rental yield), trends | Out of BackCom scope |
| Khác → Wiki (/wiki) | wiki.turtletrading.vn | Quartz knowledge graph: 1 038 concepts, 12 domains, hubs, search, graph view, tags, backlinks, sources to blog posts (old #77) | Glossary / knowledge base for /library |
| Khác → Blog (/blog) | blog.turtletrading.vn | Reader (old #63–#76, READ-*) | already /library |
| Khác → Cài đặt / Bật thông báo / Hướng dẫn / Báo lỗi | hub overlays | Theme, AI-icon toggle, device sync, notifications (price/indicator/signal/liquidation/whale/events), guide, bug report (HUB-*, AL-*, SYNC-*) | Settings + alerts centre |

Evidence: DA4 driver-hub-tabs.json; shots/hub-*.png; src/hub_inline_3.js HUB132-HUB160, HUB543-HUB557.

## Gaps and limits of this research

- No price alert, sync group, watchlist or bug report was created: alert creation needs a browser notification permission and a Web Push subscription, and a sync group is server-side. The alert and sync protocols are specified from source (AL-*, SYNC-*), message shapes and endpoints are static; the push payload, `/subscribe` response body, server rate limits and TTLs are not observed.
- The built-in strategy rules (SONIC R, BOB VOLMAN, 9 Lines) run on Turtle's server (`/api/strat-overlay`); only the request/response contract and the drawing are specified (STRAT-*). The custom-code worker runtime (`/strategy/code-worker.js`, `/strategy/runtime.js`) was not saved; `ctx.*` is specified from the in-app guide and renderer.
- The MTF classification is server-side (codes rh/rf/rd); the client mapping to texts/gauge is verified live (OBS-V1/V2), the server rule is inferred (MTF-6).
- Liquidation map, order book, Big Tape, OI-delta, OFI and AVI overlays are dormant in this build (OVL-9…11): their code is specified but they could not be observed in the chart; the same data is live on the separate Market Structure page (hub map).
- All Turtle data endpoints are anonymous and CORS-open but private; none may be used by BackCom. Forex/gold ticks, GEX, CVD, P/E, on-chain and MTF need BackCom-owned sources.
- REA `capture-browser-scenario` is broken in this install, and REA attaches only to top-level page targets (the chart is a cross-origin iframe), so REA bundles cover the hub shell; chart-frame behaviour comes from Playwright drivers and the saved source. The old E3 bundle is reused as the chart-source evidence because the served multi.js is the same build.
- Hub tab survey (part 3) is names and visible features only.
