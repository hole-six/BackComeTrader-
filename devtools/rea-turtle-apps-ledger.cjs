// turtle-apps research: single source for the obligation list.
// Writes docs/research/rea/turtle-apps/{ledger-input.json, LEDGER.md, endpoints.json}.
// Then: bash devtools/rea.sh build-reconstruction-obligation-ledger docs/research/rea/turtle-apps/ledger-input.json
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', 'docs/research/rea/turtle-apps');
// Evidence files are either REA bundles ({records:[…]}), a single Evidence object, or NDJSON progress + Evidence.
const rd = f => {
  const t = fs.readFileSync(path.join(DIR, f), 'utf8');
  let j; try { j = JSON.parse(t); } catch (e) { j = t.split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(x => x && x.evidence_id).pop(); }
  if (j && !j.records && j.evidence_id) j = { evidence_format: 2, artifacts: [], providers: j.provider ? [j.provider] : [], environments: j.environment ? [j.environment] : [], scenarios: [], captures: [], unknowns: [], records: [j] };
  return j;
};

// ---- evidence aliases (REA evidence ids are the record ids inside each bundle) ----
const EV = {
  E1: ['hub-chart-bundle.json', 'analyze-web-bundle of app.turtletrading.vn/chart (hub shell)'],
  E2: ['chart-bundle.json', 'analyze-web-bundle of chart.turtletrading.vn (chart app, standalone)'],
  E3: ['chart-inspect.json', 'inspect-web-page + script sources of the chart app (multi.js line refs "L123")'],
  E4a: ['chart-listeners-1.json', 'event listeners: #p2-symbtn'], E4b: ['chart-listeners-2.json', 'event listeners: TF pill'],
  E4c: ['chart-listeners-3.json', 'event listeners: Indicators dd-btn'], E4d: ['chart-listeners-4.json', 'event listeners: Layout dd-btn'],
  E4e: ['chart-listeners-5.json', 'event listeners: #resize-handle'], E4f: ['chart-listeners-6.json', 'event listeners: watchlist + button'],
  E4g: ['chart-listeners-7.json', 'event listeners: .p2-gear'], E4h: ['chart-listeners-8.json', 'event listeners: drawing tool button'],
  E4i: ['chart-listeners-9.json', 'event listeners: #watchlist contextmenu'],
  E5: ['chart-observe-session.json', 'observe-web-session during driven chart flow'],
  E6: ['chart-js-application.json', 'analyze-javascript-application (multi.js graph)'],
  E7: ['chart-har-capture.json', 'inspect-web-network-capture of a chart HAR'],
  E8: ['chart-endpoints-compare.json', 'compare-static-and-observed-endpoints (multi.js vs HAR)', 'compare_static_and_observed_endpoints'],
  E9: ['hub-blog-bundle.json', 'analyze-web-bundle of app.turtletrading.vn/blog (hub shell)'],
  E10: ['hub-blog-inspect.json', 'inspect-web-page + sources of the hub shell (hub.js line refs "H123")'],
  E11: ['blog-home-bundle.json', 'analyze-web-bundle of blog.turtletrading.vn'],
  E12: ['blog-home-inspect.json', 'inspect-web-page + sources of the blog (inline scripts)'],
  E13: ['wiki-home-inspect.json', 'inspect-web-page + sources of wiki.turtletrading.vn'],
};
const SUPP = {
  D1: 'chart-flow-driver.json (Playwright-driven chart flow: TF, search, pick, HUD, keys, chart types, storage)',
  D2: 'chart-flow2-driver.json (indicators, layout, settings, network + WebSocket frames, storage)',
  D3: 'blog-flow-driver.json (blog search, pagination, tag, archive, post, theme, EN, contact)',
  D4: 'chart-mobile-390.json (chart layout at 390px)',
  D5: 'blog-mobile-390.json / blog-desktop-1440.json (blog layout)',
  D6: 'chart-state-snapshot.json (persisted chart2 state shape)',
  D7: 'cors-probe-public-exchanges.txt (CORS of Binance/Hyperliquid public APIs)',
  TV: 'test-vectors.json (machine-readable vectors, cross-checked 50/50 against the reference functions)',
};
const idOf = {}; const recOf = {};
for (const [k, [f, , op]] of Object.entries(EV)) { const j = rd(f); const r = op ? j.records.find(x => x.operation === op) : j.records[0]; idOf[k] = r.evidence_id; recOf[k] = j; }

// ---- obligations ----
// id, title, layer, family, loc (where in reference), ev (aliases), s (supporting), body (markdown lines)
const O = [];
const ob = (id, t, layer, fam, loc, ev, s, body, extra = {}) => O.push({ id, t, layer, fam, loc, ev, s, body, ...extra });

// ===================== CHART =====================
ob('C-ENG-1', 'Chart engine = TradingView Lightweight Charts v5.2.0 (standalone build), with attribution', 'application', 'chart-engine', 'chart.turtletrading.vn/vendor/lightweight-charts-v5.2.0.standalone.production.js; multi.js L28', ['E2', 'E3', 'E7'], ['D2'], [
  'Use Lightweight Charts **5.2.0** standalone (vendored under `assets/vendor/`), one chart instance per pane, custom series/primitives for P&F, Kagi, drawings, bands.',
  'Keep the TradingView attribution logo link (`#tv-attr-logo`, "Charting by TradingView") bottom-left of the time axis — LWC licence requirement, observed in the reference.',
  'App boots only when `window.LightweightCharts` exists (retry every 100 ms) (L13104).']);
ob('C-ENG-2', 'Non-blocking boot: render first candles before the symbol universe loads; cache universe 7 days', 'runtime', 'boot', 'multi.js L328-L372, L13104-L13112', ['E3', 'E2'], ['D6'], [
  'First paint must not wait for catalogs. Hydrate symbol sets from a localStorage cache `{v:1, ts, stock[], fx[], us[], fut[], macro[], crypto[], hl[], hip3[], pcbstock[]}` when `Date.now()-ts < 7*86400000`; refresh catalogs in parallel and re-save.',
  'Only a bare symbol that cannot be classified from cache/static lists waits for the universe.',
  'Every localStorage access is wrapped in try/catch (third-party iframe storage can throw); failure = cold path, never a crash.']);
ob('C-LAY-1', 'Desktop shell layout: top toolbar, left drawing rail, chart grid, resizable right watchlist', 'application', 'layout', 'chart document; multi.js L9104-L9135', ['E3', 'E4e'], ['D1', 'D2'], [
  'Toolbar (left→right): symbol box (live dot + symbol + search icon) · favourite TF pills · `▾` more-TF dropdown · Layout · Indicators · Candle type · Drawing menu · Image (download / copy PNG) · right side: Overview link.',
  'Left rail (36×34 buttons): cursor, favourites-bar toggle, grouped tools with flyouts (lines, shapes, fib, patterns, text), brush, fixed-range volume profile, position, measure, magnet, hide-drawings eye, hide-indicators (Shift+I), hide-alerts (Shift+A), lock alerts, clear all.',
  'Right watchlist width is a CSS var `--right-w`, dragged by a 4 px handle (pointer capture): `clamp(96, 480)`, default **200**, class `wl-compact` when `< 180`; persisted in the state blob (`rightw`). Drag left = wider. All panes resize on drag (rAF-throttled).']);
ob('C-LAY-2', 'Multi-pane layouts: 44 split-tree templates up to 16 panes; toolbar retargets the active pane', 'application', 'layout', 'multi.js L116-L195, L10972-L10985', ['E3', 'E4d'], ['D2'], [
  'Template ids (exact order, grouped by pane count in the Layout dropdown): `1, 2v, 2h, 3v, 3h, 3-1L2R, 3-2L1R, 3-1T2B, 3-2T1B, 4-2x2, 4v, 4h, 4-1L3R, 4-3T1B, 4-1T3B, 5-1L4R, 5-1T4B, 5-2T3B, 6-3x2, 6-2x3, 6v, 6h, 6-1L5R, 6-1T5B, 7-3T4B, 7v, 7-1L6R, 8-4x2, 8-2x4, 8v, 8h, 9-3x3, 9-1L8R, 9v, 9h, 10-5x2, 10v, 10h, 12-4x3, 12-6x2, 12v, 14-7x2, 16-4x4, 16-8x2`.',
  'Tree nodes: `{t:"leaf",i}` / `{t:"split",dir:"row"|"col",kids,sizes}`; dividers between siblings are draggable and sizes persisted. Unknown saved template → fall back to `1`.',
  'New cells get default symbols in order `BTC, ETH, SOL, BNB, XRP, DOGE, ADA, AVAX, LINK, TRX, SUI, LTCUSDT, DOT, NEAR, APTUSDT, ARB` with TF `1h`.',
  'Clicking a pane makes it active (dot colour `#2dd4bf`, inactive `#30363d`); symbol box, TF row, indicators, chart type and settings act on the active pane. Observed: choosing `2v` → 2 panes, back to `1` → 1 pane (D2 layout-2v/layout-1).',
  'Per-pane maximize button toggles a single pane full-grid.']);
ob('C-LAY-3', 'Sync-in-layout toggles: Symbol, Interval, Crosshair, Time, Drawings (all off by default)', 'application', 'layout', 'multi.js L9138-L9142, L10303', ['E3'], ['D2', 'D6'], [
  'Layout dropdown footer "Đồng bộ trong layout": Symbol · Interval · Crosshair · Thời gian · Hình vẽ → state `syncSym, syncInt, syncCross, syncTime, syncDraw` (defaults false).',
  'syncSym: picking a symbol (search, watchlist, ↑/↓) sets it on every pane. syncInt: TF change applies to all panes. syncDraw: drawings mirrored to every pane showing the same base ticker.']);
ob('C-LAY-4', 'Responsive: ≤820 px = mobile mode (stacked panes, chip watchlist, hidden rail, floating MTF)', 'application', 'responsive', 'multi.js L9063, L10972-L11010', ['E3'], ['D4'], [
  '`isMobile = innerWidth <= 820`. Crossing the breakpoint on resize re-applies the whole layout; otherwise panes just resize.',
  'Mobile: grid is a column of `mobileN` panes (default 1, max cells) with draggable horizontal dividers (mouse + touch, persisted `mobileSizes`).',
  'Measured at 390×844 (D4): toolbar row 49 px (symbol box + TF pills), watchlist becomes a horizontal chip strip at y=49 h=49 (sort + menu buttons, chips with remove icon), left rail `display:none`, MTF pane hidden and replaced by a floating "MTF" pill (52×26 at right), drawing-favourites bar floats near the bottom, `scrollWidth == 390` (no horizontal scroll).']);
ob('C-SYM-1', 'Symbol box opens a multi-asset search modal ("view" mode); watchlist "+" opens "add" mode', 'application', 'symbol-search', 'multi.js L10370-L10470', ['E3', 'E4a', 'E4f'], ['D1'], [
  'View mode: picking a row switches the active pane (all panes when syncSym) and closes. Add mode: also appends to the active watchlist.',
  'Each row: source tag badge (e.g. HL, BN), display symbol (bold), full name, ★/☆ toggle that adds/removes from watchlist without closing.',
  'Observed for query `ETH` (D1): `HL ETH Ethereum ★`, `HL ETC Ethereum Classic`, `HL ETHFI Ether.fi`, `HL ENA Ethena`, `HL NEIROETH`, `BN ETHUSDT`, `BN ETCUSDT`, `BN ETHWUSDT` — order = universe order (HL perps first, then Binance).']);
ob('C-SYM-2', 'Search modal filters, paging and touch rules', 'application', 'symbol-search', 'chart document #sym-search-cats/#sym-search-srcs; multi.js L10375-L10470', ['E3'], ['D1', 'TV'], [
  'Category chips: Tất cả(all) · Crypto · Forex · Cổ phiếu(stock) · Hàng hóa(commodity) · Chỉ số(index) · Vĩ mô(macro). Source chips: Mọi sàn(all) · HL · Binance · OANDA · VN · US · CME(fut) · Macro. Both reset to "all" each time the modal opens.',
  'Filter = `(cat==all||o.cat==cat) && (src==all||o.src==src) && (q=="" || sym.includes(q) || name.includes(q) || exchange.includes(q))`, all lower-cased, input debounced **120 ms**.',
  'Results rendered **60 per batch**; next batch when scrolled within **120 px** of the bottom. Empty → single row "Không tìm thấy". Free-text symbols not in the universe cannot be added.',
  'Pointer: a move > **8 px** between pointerdown and pointerup cancels the pick (scroll protection). Escape or backdrop click closes. Input autofocus only when `innerWidth > 768`. When the on-screen keyboard shrinks the visual viewport by > 150 px, the modal is pinned to `visualViewport` (class `kb-open`).']);
ob('C-SYM-3', 'Ratio symbols: "÷ Tỷ lệ" picks numerator then denominator → r:A,B shown as A/B', 'application', 'symbol-search', 'multi.js L10379-L10410, L873+', ['E3'], ['TV'], [
  'Toggle shows hint "Chọn tài sản 1 (tử số)…" then "Tử số: X — chọn tài sản 2 (mẫu số)…". Same leg twice is ignored. Result symbol `R:<A>,<B>` (upper-cased); display `A/B`; in add mode it is saved to the watchlist.',
  'Ratio bars = legA / legB on matching times; TF allowed only if both legs allow it (max of the two gates); no live merge (static on load).']);
ob('C-SYM-4', 'Symbol model: optional source prefix + ticker, input aliases and canonicalisation', 'application', 'symbol-model', 'multi.js L520-L541, L633-L634, L1434', ['E3', 'E6'], ['TV'], [
  'Prefixes: `r:` ratio, `xyz:` HL builder synthetics (GOLD, CL…), `bs:` Binance spot, `bn:` Binance USDT-perp, `fx:` forex/metals (OANDA), `us:` US stocks, `ig:` IG metals, `m:` macro, `fut:` CME futures. Bare tickers are classified by catalogs: VN derivative (VN30F…), VN stock, VN index (VNINDEX, VN30, VN100, HNXINDEX), forex, US, futures, macro, else crypto (Hyperliquid primary; if HL lacks the base but Binance has it → binance/binance-spot).',
  'Input aliases (case-insensitive): `btc.d|btcd|btcdom|btcdomusdt → bn:btcdomusdt` (display BTC.D), `wtioil → xyz:CL`, `us100 → xyz:XYZ100`, `es1!|es=f → fut:ES`, `nq1!|nq=f → fut:NQ`, `aluminium|zinc|copper → ig:…`; any `XXXX1!` / `XXXX=F` → `fut:XXXX`; repeated `xyz:` collapses (`XYZ:XYZ:GOLD → xyz:GOLD`).',
  'Display aliases: `ltcusdt → LTC`, `aptusdt → APT` (default list uses the USDT form so it is not mistaken for VN tickers LTC/APT).',
  'BackCom note: keep the same symbol-model *shape* but map only the sources BackCom actually serves (see endpoints.json); never route to Turtle\'s data plane.']);
ob('C-TF-1', 'Interval set, favourites row and grouped ▾ menu', 'application', 'timeframes', 'multi.js L29-L36, L10707-L10760', ['E3', 'E4b'], ['D1', 'TV'], [
  'All TFs: `1m 3m 5m 15m 30m | 1h 2h 4h 6h 8h 12h | 1d 3d | 1w | 1M` grouped MINUTES/HOURS/DAYS/WEEKS/MONTHS.',
  'Default favourites `["5m","15m","1h","4h","1d","1w"]`, rendered as pills sorted by minutes; active TF pill highlighted. If the active TF is not a favourite, the ▾ button shows it (observed "1m ▾" for `tf=1m`).',
  '▾ menu: per category header, rows `★/☆ <tf>`; ★ toggles pin, clicking the label picks it and closes. Disabled (greyed, tooltip "Symbol này không có khung <tf>") when the active symbol\'s source gate forbids it.',
  'Observed: clicking `1h` makes it the only active pill (D1 tf-1h).']);
ob('C-TF-2', 'TF arithmetic: minutes/seconds per TF string', 'application', 'timeframes', 'multi.js L37-L40', ['E3', 'E6'], ['TV'], [
  '`tfMins(k) = (parseInt(k)||1) * {m:1,h:60,d:1440,w:10080,M:43200}[unit]`, `tfSecs = tfMins*60`. Vectors: 1m→1, 45m→45, 2h→120, 1d→1440, 1w→10080, 1M→43200.']);
ob('C-TF-3', 'TF → native base interval + aggregation multiplier', 'application', 'timeframes', 'multi.js L88-L97, L401-L402, L625-L626', ['E3', 'E6'], ['TV'], [
  'Map: 1m(1m×1) 3m(1m×3) 5m(5m×1) 15m(15m×1) 30m(15m×2) 1h(1h×1) 2h(1h×2) 3h(1h×3) 4h(4h×1) 6h(1h×6) 8h(1h×8) 12h(1h×12); daily+ from 1d.',
  'Custom TF fallback: largest base in ladder `[1d 86400, 4h 14400, 1h 3600, 15m 900, 5m 300, 1m 60]` with `secs >= base && secs % base == 0` → `{base, mult: secs/base}`; else `{1m, max(1,tfMins)}`. Vectors: 7h→1h×7, 90m→15m×6, 5h→1h×5, 2d→1d×2, 45m→15m×3, 10m→5m×2, 1w→1d×7.']);
ob('C-TF-4', 'Client-side bar aggregation rules', 'application', 'timeframes', 'multi.js L409-L423', ['E3', 'E6'], ['TV'], [
  'Bucket start = `floor(t/r)*r` with r = 60a / 3600a / 86400a; weeks anchored to Monday: `floor((t-345600)/r)*r + 345600`; months = `Date.UTC(year, month, 1)`.',
  'Within a bucket: open = first open, high = max, low = min, close = last close, volume = sum. Output sorted ascending. Vectors in test-vectors.json (5m from 1m, 1w and 1M from 1d).']);
ob('C-TF-5', 'Per-source TF gates and TF resolution on symbol change', 'application', 'timeframes', 'multi.js L503-L504, L5320', ['E3'], ['TV'], [
  'Minimum TF seconds: macro 86400, VN stock with daily-only data 86400, VN stock/index/US stock 3600, VN derivative 900, everything else 0.',
  'On symbol change: effective TF = wanted TF if allowed, else `1h` if allowed, else `1d`; the wanted TF is remembered so switching back to a 24/7 symbol restores it. `setTF` on a forbidden TF is ignored.']);
ob('C-TF-6', 'Favourite TF toggle keeps at least one favourite', 'application', 'timeframes', 'multi.js L10795-L10800', ['E3'], ['TV'], ['Removing the last remaining favourite is a no-op; pins persist in state `favTfs`.']);
ob('C-TF-7', 'Custom timeframes', 'application', 'timeframes', 'multi.js L10761-L10790', ['E3'], ['TV'], [
  'Menu footer "Thêm:" number input (1–999, default 2) + unit select m/h(default)/d/w + "Thêm". Accept only `/^\\d+[mhdw]$/`. New custom TF is pushed to `customTfs` (unless it is a built-in) and pinned; custom rows have a × delete that also unpins.']);
ob('C-KEY-1', 'Keyboard shortcuts', 'application', 'shortcuts', 'multi.js L12516-L12570, L9622-L9650', ['E3'], ['D1'], [
  '`↑/↓` previous/next watchlist symbol (wraps); `←/→` previous/next tracked TF; `Space`/`Shift+Space` next/previous symbol (not when a button has focus) — observed: ArrowRight 1h→4h, ArrowDown ETH→SOL (D1).',
  '`Esc`: close settings / indicator modal / drawing modal, else disarm tool, cancel pending drawing, close menus. `Enter` finishes a multi-point drawing.',
  '`Shift+I` hide/show indicators, `Shift+D` hide/show drawings, `Shift+A` hide/show alert lines (only when no modal open and no tool armed).',
  '`Delete`/`Backspace` delete selected drawing (toast "Hình đang khóa 🔒 — mở khóa trong Sửa… trước" when locked); `Ctrl/⌘+C`, `Ctrl/⌘+V` copy/paste drawing (internal clipboard, pasted with an offset); `Alt+I` invert price scale; `Ctrl/⌘+Z` undo, `Ctrl/⌘+Shift+Z` or `Ctrl/⌘+Y` redo; holding `Ctrl/⌘` inverts magnet.',
  'Shortcuts are ignored while typing in INPUT/TEXTAREA/SELECT/contentEditable.']);
ob('C-DATA-1', 'Candle data model and source formats', 'protocol', 'data-model', 'multi.js L644-L660, L931-L970; observed fxbars/klines JSON', ['E3', 'E7', 'E8'], ['D2', 'D7'], [
  'Internal bar: `{time: unixSeconds(UTC bucket start), open, high, low, close, vol, volume}` ascending, numbers.',
  'Observed snapshot format (Turtle static plane, reference only): `{"pair":"XAUUSD","interval":"1m","bars":[[openMs,o,h,l,c,v],…]}`; crypto `{"sym":"ETH","src":"hl","interval":"1h","bars":[[ms,o,h,l,c,v],…]}`.',
  'Hyperliquid `candleSnapshot` objects `{t,T,s,i,o,c,h,l,v,n}` (strings) → `time=floor(t/1000)`, numbers via `+x`. Binance klines arrays `[openMs,"o","h","l","c","v",closeMs,…]`.']);
ob('C-DATA-2', 'History window per load', 'protocol', 'data-model', 'multi.js L645-L650, L613', ['E3'], [], [
  'Display load ≈ **500 bars**: HL window `hours = max(72, min(87600, round(N*barSec/3600)))`, `endTime` rounded down to a 20 s grid (cache-friendly); Binance `limit=1500`. Older bars are lazy-backfilled when panning left.']);
ob('C-DATA-3', 'Realtime transport: one WebSocket per feed, fan-out, reconnect with backoff', 'protocol', 'realtime', 'multi.js L988-L1118', ['E3', 'E7', 'E8'], ['D2'], [
  'Forming candle: Hyperliquid WS `{"method":"subscribe","subscription":{"type":"candle","coin":C,"interval":base}}` → `{"channel":"candle","data":{t,T,s,i,o,c,h,l,v,n}}` replaces/extends the last bar (incl. volume); unsubscribe when the last listener leaves. Binance: `<pair>@bookTicker` mid = (bid+ask)/2 updates last close (futures payload has `e:"bookTicker"`; spot has no `e`).',
  'Multiplexed feeds send the **full** subscription set on every change (server replaces its set). Observed relay frames: `{"sub":[…],"b":1}` → batched `{"t":[[sym,mid],…]}`; fx `{"sub":["XAUUSD"]}` → `{"sym","bid","ask","mid","ts"}` ~3–4/s.',
  'Reconnect: on close wait `back` ms (start 1000), then `back = min(2*back, 30000)`; reset to 1000 on open; onerror → close. Ticks older than 20 min (US relay) are ignored.']);
ob('C-DATA-4', 'Fetch retry, bad-symbol memo and fallbacks', 'protocol', 'errors', 'multi.js L403-L408, L636-L660', ['E3'], [], [
  'Retry up to 3 attempts; wait `3000 + 2000*i` ms (3 s, 5 s); 4xx other than 429 returns immediately; AbortError propagates.',
  'A symbol whose history request fails with 5xx after retries is memoised as bad for **5 min** (no request storm). Empty HL history for a non-`xyz:` coin falls back to Binance klines. Static snapshot 404 memo 10 min; snapshot older than 10 min treated as stale.']);
ob('C-DATA-5', 'Timers, polling and pause-on-hide', 'runtime', 'timers', 'multi.js L8850-L8880, L9615-L9619', ['E3'], [], [
  'Clock loop aligned to the second: next tick at `1000 - Date.now()%1000 + 15` ms. 1 s interval: repaint dirty watchlist, countdown badges, live dot.',
  'Watchlist REST poll every **9 s**; snapshot-based live refetch every 12 s; MTF refresh every **5 min**.',
  'When hidden (`document.hidden` or host message `{type:"tt-vis",vis:false}`): stop all WebSockets and polls; on show resume and trigger a resize.']);
ob('C-DATA-6', 'Market-hours gates (live dot, countdown, polling)', 'runtime', 'timers', 'multi.js L430-L455', ['E3'], ['TV'], [
  'VN (ICT=UTC+7): open Mon–Fri 08:45–11:30 and 13:00–15:00 (`525≤m<690 || 780≤m<900`), "session live" 08:45–15:05. US regular ≈ 14:30–21:00 UTC Mon–Fri. Forex/metals/CME: closed on the forex weekend. Crypto 24/7. Macro and ratio never "live".',
  'Live dot pulses only when the market is live; countdown hidden when closed.']);
ob('C-CHART-1', 'Chart types (10) and non-time chart parameters', 'application', 'chart-types', 'multi.js L9946, L1149-L1350; settings modal', ['E3'], ['D1'], [
  'Candle-type dropdown (observed order, D1): Nến (Candles) · Heikin Ashi · Hollow Candle · Bars (OHLC) · Line (close) · Area · Renko · Point & Figure · Kagi · Line Break. Short labels: Nến, HA, Hollow, Bar, Line, Area, P&F, Renko, Kagi, LB.',
  'Non-time types: box size mode `atr` (Auto — ATR(14), default) | `pct` (% giá) | `abs` (fixed value) + value; P&F reversal boxes default 3; Line Break lines default 3. Countdown hidden and custom code disabled on non-time types.']);
ob('C-CHART-2', 'Default appearance, theme presets and colour overrides', 'application', 'appearance', 'multi.js L196-L246', ['E3'], ['D6', 'TV'], [
  'Defaults: bg `#0e1116` (light hub: `#ffffff`), candles up `#26a69a` / down `#ef4444`, wick visible, border hidden, volume colours derived from candle colours, scale normal, grid v+h on, volume on, last-price line on, autoscale, follow new bar on, closed-only off, crosshair normal, legend on, econ band off, clock on, watermark off (opacity 13%, range 4–40).',
  'Presets: Dark·Xanh/Đỏ `{#0e1116,#26a69a,#ef4444}`, Dark·Mono `{#0e1116,#d1d4dc,#787b86}`, Light·Xanh/Đỏ `{#ffffff,#089981,#f23645}`, Light·Mono `{#ffffff,#6b7280,#1f2937}`.',
  'Auto text/grid/border from bg luminance `L=(0.299r+0.587g+0.114b)/255`: L>0.55 → text `#2a2e39`, grid `#e6e8ec`, border `#c2c8d2`; else `#cdd3dc`, `#161b22`, `#283041`. The page chrome theme follows the active pane bg (L>0.55 → light).']);
ob('C-CHART-3', 'Heikin Ashi and Hollow candle formulas', 'application', 'chart-types', 'multi.js L1122-L1147', ['E3', 'E6'], ['TV'], [
  'HA: `close=(O+H+L+C)/4`, `open = prev ? (prevHA.open+prevHA.close)/2 : (O+C)/2`, `high=max(H,haO,haC)`, `low=min(L,haO,haC)`; visual only (indicators use real OHLC).',
  'Hollow: colour by close vs previous close (up if no prev or close ≥ prevClose); body transparent when close ≥ open, filled otherwise.']);
ob('C-CHART-4', 'Price precision and number formatting', 'application', 'formatting', 'multi.js L259-L292', ['E3', 'E6'], ['TV'], [
  'Scale decimals: forex `≥1000→2, ≥50→3, else 5`; cross pairs (bs: not quoted in USDT/USDC/FDUSD/TUSD/DAI) `≥0.01→5 else 8`; others `≥1000→2, ≥1→3, ≥0.01→5, else 8`.',
  'HUD/watchlist text: `toLocaleString("en-US",{maximumFractionDigits:max})`, max: forex as above; others `≥1000→1, ≥1→3, ≥0.01→5, ≥0.0001→6, else 8`; null → "—". Volume: `≥1e9 x.xxB, ≥1e6 x.xxM, ≥1e3 x.xxK`, else ≤2 decimals.',
  'Indicator sub-pane precision: median |v| of last 2000 points → `min(10, max(2, 1 - floor(log10(median))))`.']);
ob('C-CHART-5', 'Header legend + hover OHLCV HUD with day % change', 'application', 'legend', 'multi.js L5296-L5320', ['E3'], ['D1'], [
  'Pane header always shows `SYMBOL · TF`. While hovering a bar: `O<v> H<v> L<v> C<v> V<vol> ±x.xx%` (values coloured up when close≥open); empty when not hovering. Observed: `O1,657.3 H1,663.1 L1,655.2 C1,659.4 V18.62K +0.78%` (D1).',
  'Day %: TF ≥ 1d uses own bars; intraday uses daily bars; baseline = close of the day before the hovered bar\'s day (or the found day itself if the bar lies after its 24 h span); `(close-base)/base*100`, 2 decimals, sign shown.']);
ob('C-CHART-6', 'Bar-close countdown badge under the last-price label', 'application', 'timers', 'multi.js L5488-L5510, countdownRemain/fmtCountdown', ['E3'], ['TV'], [
  'Remaining = next bucket start − now (weeks anchored Monday 345600, months next UTC month); VN daily+ counts to session close (stock 15:00 / derivative 14:30 ICT); forex aligned to the 17:00 New-York session.',
  'Text: `<60s "0:ss"`, `<1h "m:ss"`, `<24h "Hh Mm"`, else `"Dd Hh"`. Background green `rgba(38,166,154,.92)` if last bar up else red `rgba(239,83,80,.92)`; font `max(9,min(13,round(axisW/6)))` px; hidden for non-time charts, closed markets, or when the crosshair is near.']);
ob('C-CHART-7', 'Clock with timezone picker', 'application', 'timezone', 'multi.js L1524-L1526', ['E3'], ['D2'], [
  'Bottom-right of time axis, e.g. `10:57:22UTC+7` (D2); click opens timezone list: Giờ máy (device), UTC, Asia/Ho_Chi_Minh, Asia/Singapore, Asia/Hong_Kong, Asia/Shanghai, Asia/Tokyo, Asia/Kolkata, Asia/Dubai, Europe/London, Europe/Berlin, America/New_York, America/Chicago, America/Los_Angeles, Australia/Sydney. Choice persisted (`tz`) and applied to axis labels (`dd/MM` for days, year label at year ticks).']);
ob('C-SET-1', 'Per-pane chart settings modal', 'application', 'settings', 'multi.js L11080-L11200; settings modal text', ['E3', 'E4g'], ['D2'], [
  'Opened by the pane gear (or pane right-click menu). Title "Cài đặt biểu đồ — <SYMBOL>". Tabs: 🎨 Theme · 🕯️ Nến & Màu · 📐 Scale & Grid · ⚙️ Khác.',
  'Fields: theme preset + "Lưu theme hiện tại…" + "Mặc định"; background; text; bar style; box size/value/reversal/LB lines; up/down, border up/down, wick up/down, volume up/down colours each with visibility checkbox; price scale Normal/Logarithmic/Percentage/Indexed to 100; grid colour; scale border; vertical/horizontal grid; invert scale (Alt+I); volume bars; indicator legend; last price line; macro events; clock; watermark + opacity; follow new bar; closed bars only; crosshair Normal (free) / Magnet (close) / Magnet OHLC.',
  'Buttons: Reset view · Mặc định (save as default appearance for new panes) · Áp mọi khung (apply to all panes) · Cancel (revert live preview) · Apply. Changes preview live; Escape = Cancel. Apply pushes one undo entry.']);
ob('C-IND-1', 'Indicator menu: tabs, search, collapsible categories', 'application', 'indicators', 'multi.js L11407-L11530, L1619-L1631', ['E3', 'E4c'], ['D2'], [
  'Tabs: Indicator · Định giá (only for indices with a valuation feed) · Structure · Strategy · Đang bật (active list with "Ẩn tất cả indicator"). First row: "Chỉ báo custom / Pine" entry.',
  'Search box "Tìm indicator…" matches key + name + Vietnamese synonyms (e.g. `rsi` → RSI and Hurst entries, `bollinger` → BB). Categories (collapsed by default, open state remembered per browser): Xu hướng & MA(12) · Dao động(14) · Kênh & Băng(5) · Biến động(6) · Khối lượng(8) · Cấu trúc giá(6) · Trạng thái / Regime(12).',
  'Clicking an entry adds an instance to the active pane and closes the menu; observed legend `RSI(14,9,45)` (D2).']);
ob('C-IND-2', 'Indicator catalogue and defaults (core set BackCom must offer)', 'application', 'indicators', 'multi.js L1552-L1618', ['E3', 'E6'], ['D6', 'TV'], [
  'Core (required): SMA(20, close, #ff9800, w2) · EMA(9, #ffc107, w2) · WMA(20) · HMA(20) · VWMA(20) · MA Cross(ema 9/21, buy/sell markers) · VWAP(session; anchors session/week/month/nbars N=20) · BB(20, 2σ, fill 8%) · Donchian(20) · Keltner(EMA20, ATR10, ×2) · Envelope(20, 2.5%) · Ichimoku(9,26,52,26) · Supertrend(10, ×3) · Parabolic SAR(0.02, 0.2) · RSI(14 + EMA9 + WMA45 on RSI, levels 70/50/30) · MACD(12,26,9; 4-colour histogram) · Stochastic(14,3,3) · ATR(14) · ADX(14) · CCI(20) · Williams %R(14) · MFI(14) · OBV · ROC(9) · Momentum(10) · Awesome Oscillator(5,34) · Volume + MA(20).',
  'Extended (optional parity): Linear Regression, LinReg Candles, UT Bot, Pivot HL, Pivot MT4+CPR, ZigZag, Fractal, SMC, Volume Profile, TRIX, TSI, Ultimate, A/D, HV, Vortex, Aroon, Elder Ray, Chandelier, Alligator, CMF, Delta, Volatility Percentile, Breakout Compression, HTF candles, 12 regime overlays.',
  'Instance shape persisted per cell: `{type, params:{…defaults…, color, width 1–5, opacity 0–100, style, hidden:{}}, hidden:false}`.']);
ob('C-IND-3', 'Moving-average family formulas and price source', 'application', 'indicator-math', 'multi.js L1769-L1840', ['E3', 'E6'], ['TV'], [
  'SMA: first value at index p−1. EMA: **SMA-seeded** at p−1, `k=2/(p+1)`. WMA weights 1..p newest heaviest, denom `p(p+1)/2`. RMA (Wilder): SMA-seeded, `prev=(prev*(p-1)+x)/p`. HMA: `WMA(2*WMA(n/2) − WMA(n), round(√n))` with half=round(n/2). VWMA: Σ(src·vol)/Σvol over p.',
  'Source selector: close (default), open, high, low, hl2, hlc3, ohlc4. Std-dev is population (/p). All arrays are index-aligned with leading nulls.']);
ob('C-IND-4', 'Oscillator / band formulas', 'application', 'indicator-math', 'multi.js L1841-L1868, L2226-L2470, L2205-L2225', ['E3', 'E6'], ['TV'], [
  'RSI Wilder: seed avg gain/loss over first p deltas, first value at index p, `100-100/(1+ag/(al||1e-10))`; EMA/WMA computed on the RSI series. MACD: EMA(fast)−EMA(slow); signal = EMA(signal) over the non-null MACD segment; hist = macd−signal.',
  'BB: SMA ± k·σ(pop). ATR Wilder: TR[0]=H−L; SMA seed at p−1. Stoch: rawK=(C−LL)/(HH−LL)·100 (50 if HH=LL), K=SMA(rawK,smoothK), D=SMA(K,smoothD). CCI: (TP−SMA(TP))/(0.015·meanDev). W%R: −100·(HH−C)/(HH−LL) (−50 if flat). MFI: first at index p, 100 if no negative flow. OBV starts 0.',
  'ADX: Wilder sums from bar 1; DI at index p; ADX first at 2p−1 = mean DX[p..2p−1], then Wilder. Supertrend: ATR-band ratchet, initial dir = close>hl2. PSAR: initial trend = close[1]≥close[0], AF step/max, SAR clamped to prior two bars\' lows/highs. ROC `(c−c[n])/c[n]*100`, Momentum `c−c[n]`, AO `SMA(hl2,5)−SMA(hl2,34)`, Keltner `EMA ± m·ATR`, VWAP resets when `floor(t/86400)` (session), week `floor((t−345600)/604800)` or UTC month changes.',
  'All verified by vectors on the `hourly80` fixture (test-vectors.json).']);
ob('C-IND-5', 'Indicator legend controls and settings modal', 'application', 'indicators', 'multi.js L6874, L11800-L11930', ['E3'], ['D2'], [
  'Each indicator legend row (top-left of its pane): label with params (e.g. `RSI(14,9,45)`), current value(s), eye (hide/show), gear (settings), × (remove). Observed classes `leg-item, leg-eye, leg-gear, leg-close` (D2).',
  'Settings modal tabs: Inputs (paramSchema with min/max/step), Style (per-line colour/width 1–5/opacity/line style, fill opacity, last-value label), Visibility (per-TF ranges, C-IND-6). Last-used params become the default for the next instance (`indDefaults`).']);
ob('C-IND-6', 'Indicator visibility per timeframe range', 'application', 'indicators', 'multi.js L41-L76', ['E3', 'E6'], ['TV'], [
  'Per category MINUTES(1–59) HOURS(1–24) DAYS(1–366) WEEKS(1–52) MONTHS(1–12): `{on,min,max}`; absent config = visible everywhere; category off → hidden on all its TFs; else visible iff within-unit number ∈ [min,max] (swap if min>max). All-default config is deleted.']);
ob('C-IND-7', 'Overlay vs sub-pane placement, fixed scales and reference lines', 'application', 'indicators', 'multi.js L1552-L1618, L1696-L1742', ['E3'], ['D1'], [
  'Overlays draw on the price pane; oscillators get their own sub-pane below (observed RSI pane with 70/50/30 levels, D1 screenshot). RSI and Stochastic use a fixed 0–100 scale. Reference lines: ADX 20/40, CCI −100/100, W%R −80/−20, MFI 20/80, AO/ROC/Momentum/TRIX/TSI/CMF/Elder 0, Ultimate 30/70, Vortex 1, Aroon 30/70.',
  'Indicators compute on raw bars including the forming bar; "closed bars only" affects only the main series.']);
ob('C-DRAW-1', 'Drawing tool catalogue (37) with rail groups and flyouts', 'application', 'drawing', 'chart document [data-tool]; multi.js L12395-L12470', ['E3', 'E4h'], ['D2'], [
  'Tools: cursor, hline, tline, hray, arrow, path, channel, linreg, infoline, crossline, arrowup, arrowdown, callout, pricelabel, avwap, vline, rect, ellipse, range, fib, fibext, fibfan, fibtime, fibchannel, pitchfork (Andrews/Schiff/Modified in edit), elliott, elliottabc, xabcd, abcd, hns, triangle, gannfan, gannbox, vprofile, text, brush, long (position).',
  'Rail groups show the last-used tool\'s glyph; armed tool highlighted (`armed`); chart area gets class `drawing` and pan is locked while a tool is armed. Clicking cursor disarms.']);
ob('C-DRAW-2', 'Drawing creation interactions', 'application', 'drawing', 'multi.js L8636-L8790, L4539-L4553', ['E3'], [], [
  '1-point tools: click (desktop) / tap. 2-point: click-click on desktop, drag on touch. Multi-point vertex counts: channel 3, pitchfork 3, schiff 3, modschiff 3, fibext 3, fibchannel 3, triangle 3, abcd 4 (A B C D), elliottabc 4 (0 A B C), xabcd 5 (X A B C D), hns 5 (LS · H · RS), elliott 6 (0–5), path unlimited.',
  'Path: toast "Đường dẫn: bấm/chạm để thêm điểm; bấm/chạm đúp hoặc Enter để kết thúc. Esc để hủy."; double-click/Enter finishes, Esc cancels. Brush = freehand while dragging.',
  'Magnet snaps price to the bar\'s O/H/L/C on the price pane; holding Ctrl/⌘ inverts the magnet state.']);
ob('C-DRAW-3', 'Selection, editing, locking, copy/paste', 'application', 'drawing', 'multi.js L12397-L12415, L8749-L8790, L12545-L12557', ['E3'], [], [
  'Click selects (hline thickens +2 px, max 4), Alt+click cycles overlapping drawings, double-click opens edit modal (colour, width, style, text, font size 8–48, lock). Right-click menu. Delete/Backspace removes unless locked. Ctrl+C copies selected (or hovered), Ctrl+V pastes offset.']);
ob('C-DRAW-4', 'Fibonacci levels and colours', 'application', 'drawing', 'multi.js L4535-L4536, L4554', ['E3'], ['TV'], [
  'Retracement levels `[0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.618]` colours `#a09a9a #ef4444 #ffc107 #26a69a #03a9f4 #9c27b0 #a09a9a #ff9800 #e91e63`; extension levels `[0, 0.382, 0.618, 1, 1.272, 1.618, 2, 2.618]`.']);
ob('C-DRAW-5', 'Harmonic leg ratio validation', 'application', 'drawing', 'multi.js L4555-L4556', ['E3'], ['TV'], [
  'Ratios shown between legs for xabcd/abcd; a leg is "valid" (green) when within ±0.03 of any of `0.382 0.5 0.618 0.707 0.786 0.886 1 1.13 1.272 1.414 1.618 2 2.24 2.618 3.14 3.618`.']);
ob('C-DRAW-6', 'Drawing persistence and visibility', 'persistence', 'drawing', 'multi.js L8278-L8320', ['E3'], ['D6'], [
  'Drawings saved per cell under a bucket keyed by base ticker (`drawSymKey` = strip `prefix:` and upper-case, so BN:BTCUSDT ≡ BTCUSDT); reloaded and de-duplicated on symbol switch; derived refs never persisted.',
  'Eye button hides all drawings without deleting (`drawsHidden` per cell); trash clears all on the active pane (undoable). Last-used style per tool remembered (`drawDefaults`).']);
ob('C-DRAW-7', 'Measure tool readout', 'application', 'drawing', 'multi.js L5081-L5110, L294-L309', ['E3'], ['TV'], [
  'Drag from A to B: Δprice and `%=(B−A)/A*100` (decimals 4 if |A|<10 else 2), bar count (nearest-bar binary search, gap-safe), duration `fmtDur` (`Dd Hh` | `Hh Mm` | `Mm` | `Ss`), summed volume.']);
ob('C-DRAW-8', 'Position (long/short) tool', 'application', 'drawing', 'multi.js L4840-L4850', ['E3'], [], [
  'Entry with draggable TP and SL; labels `TP <price>  +x.xx%` and `SL <price>  -x.xx%` where % = |level−entry|/entry·100.']);
ob('C-DRAW-9', 'Floating favourite-tools bar', 'application', 'drawing', 'drawing-favorites.js; multi.js L12436-L12460', ['E3'], ['D6'], [
  'Default favourites `[cursor, tline, rect, channel, fib, path, text, long]`, visible, position `{x:.5, y:.88}` (fractions of chart area, clamped 0..1). Drag handle moves it; star opens a picker; × hides it; rail toggle shows it again. State persisted (`drawingFavorites`) and excluded from config undo.']);
ob('C-UNDO-1', 'Undo/redo for drawings and configuration', 'application', 'undo', 'multi.js L9191-L9268, L8301-L8340', ['E3'], ['TV'], [
  'Drawings: per-pane snapshot stack, max **80**. Configuration (indicators, settings, layout, symbol/TF, watchlist): whole-state snapshots, max **40**, identical consecutive snapshots collapsed, new action clears redo.',
  'Ctrl+Z undoes whichever stack has the newer timestamp; toasts "↶ Hoàn tác: <label>" / "↷ Làm lại: <label>" (labels e.g. "đổi mã (BTC)", "đổi khung 1h", "đổi cài đặt").']);
ob('C-WL-1', 'Watchlist panel, multiple named lists and manage modal', 'application', 'watchlist', 'multi.js L9552-L9620, L9857-L9945, L10471-L10630', ['E3', 'E4f', 'E4i'], ['D6'], [
  'Header: list picker (select, default "Watchlist 1"), "+" add symbol (search add-mode), "☰" manage. Rows: symbol (optional full name), price, % change, × remove; active symbol highlighted; scroll position kept on re-render.',
  'Manage modal "Quản lý watchlist": list of lists (switch, inline rename — Enter commits, add, delete), bulk "Nhập nhiều mã (dán danh sách)", current list with drag handle ⠿ reorder (touch-friendly), colour flag, ×; toggles "Tên đầy đủ" and "Nhóm".',
  'State: `watchlists:[{name, syms[]}]`, `activeWl` (index, clamped). Symbols are de-duplicated case-insensitively and stripped of quotes/brackets.']);
ob('C-WL-2', 'Watchlist sections (groups) and context menu', 'application', 'watchlist', 'multi.js L1121, L9642-L9660', ['E3', 'E4i'], [], [
  'Section markers are entries starting with `§` (`§[c]:name`, nested levels), collapsible; a row is hidden if any ancestor section is collapsed. Right-click (desktop) / long-press (mobile) opens a menu to add/rename/remove sections.']);
ob('C-WL-3', 'Colour flags and flag filter', 'application', 'watchlist', 'multi.js L1351, L9738-L9752', ['E3'], [], [
  'Flag colours `#ef5350 #ff9800 #ffd54f #66bb6a #42a5f5 #ab47bc`. Filter bar appears only when ≥1 flag is used: "Tất cả" + one swatch per used colour; filtering shows a flat list (no sections); filter auto-clears if no symbol keeps that colour.']);
ob('C-WL-4', 'Watchlist price and % change', 'application', 'watchlist', 'multi.js L10090-L10145', ['E3'], ['TV'], [
  '`pct = (price − baseline)/baseline*100`; text `(pct≥0?"+":"") + pct.toFixed(2) + "%"`; price and % coloured up/down. Crypto baseline = today\'s UTC daily open (fallback rolling-24h open, then exchange %); stocks/forex/futures/hip3 = previous session close; no price → "—" and empty %.',
  'Realtime ticks mark rows dirty and are painted at most once per second.']);
ob('C-WL-5', 'Watchlist navigation', 'application', 'watchlist', 'multi.js L9632-L9641', ['E3'], ['D1'], [
  'Clicking a row sets the active pane symbol (all panes if syncSym). ↑/↓/Space cycle through non-section symbols with wrap-around; unknown current symbol starts from the first/last.']);
ob('C-MTF-1', 'Multi-timeframe trend panel (optional parity)', 'application', 'mtf', 'multi.js L4389-L4391, L10823-L10900', ['E3'], ['D4'], [
  'Panel follows the active symbol and classifies 1H/4H/1D as uptrend (green) / downtrend (red) / sideways (`#f0b35e`) / neutral (dim); refresh every 5 min; desktop pill toggles it (default on); mobile shows a floating "MTF" button that lazily loads the sheet. BackCom may compute this from its own bars (e.g. EMA/structure) — the reference uses a private feed.'], { optional: true });
ob('C-EXP-1', 'Image export of the active pane', 'application', 'export', 'multi.js L9524-L9550; #p2-dl-png #p2-copy-png', ['E3'], [], ['"Ảnh" dropdown: download PNG and copy PNG to clipboard (screenshot of active pane incl. legend).']);
ob('C-PERS-1', 'Persisted state blob (one localStorage key) and defaults', 'persistence', 'persistence', 'multi.js L98, L9138-L9190', ['E3'], ['D6', 'D1'], [
  'Reference key `chart2_v5` (BackCom: use its own namespaced key, e.g. `bc_chart_v1`). Shape: `{tpl, tree, active, mobileN, mobileSizes, syncTime, syncCross, syncSym, syncInt, syncDraw, cells:[{sym, tf, wantTf, s:{settings}, view, inds[], draws{}, drawsHidden}], favTfs, customTfs, themes[], defaultTheme, mtf, watchlists, activeWl, drawDefaults, indDefaults, drawingFavorites, rightw, tz, wlFlags, wlFlagFilter, wlFullName}` (keys observed in D6).',
  'Fresh/invalid state → `{tpl:"1", active:0, mobileN:1, sync*:false, cells: 16 defaults @1h}`; corrupt cells dropped; missing settings merged with defaults; `autoscale` is never persisted (always true on load); invalid `activeWl` → 0.',
  'Saved on every mutation (TF change, symbol pick, indicator add, layout change …). Observed after flow: tpl "1", cell `{sym:"SOL", tf:"4h"}` (D1).']);
ob('C-PERS-2', 'Other persistence keys', 'persistence', 'persistence', 'multi.js L337, L1629, L3832, L4088-L4091, L9100', ['E3'], ['D6'], [
  'Indicator-category open state (`pro_btc_ind_cats` → `{<label>:1}`), universe cache (`chart2_univ_v1`, TTL 7 d), custom-code sources/drafts/recent (`chart2_stratcode_v1`, `chart2_codedraft_v1`, `chart2_customcode_recent_v1`, max 12 recent), last draw style (`pro_btc_draw_defaults`), session id in sessionStorage (`tt_sid`, analytics — BackCom must not copy analytics).']);
ob('C-URL-1', 'Deep link ?sym=&tf= applies to the active cell, then is removed from the URL', 'application', 'url-state', 'multi.js L9180-L9184, L13113-L13121', ['E3', 'E5'], ['D1', 'TV'], [
  '`sym` upper-cased; a `/` means ratio (`A/B → R:A,B`); `tf` used as-is. After boot the one-shot params `chart2, wl, wlname, wlt, favtf, inds, cs, draws, dd, sym, tf` are deleted with `history.replaceState` (observed URL `?sym=XAUUSD&tf=1m&hubtheme=dark` → `?hubtheme=dark`). Reloading the clean URL restores from storage.']);
ob('C-URL-2', '?hubtheme=light|dark controls default chart background unless the user chose one', 'application', 'url-state', 'multi.js L9174-L9178, L232; inline theme script', ['E3'], [], [
  'If the pane bg is still a factory default (`#0e1116`/`#ffffff`/empty) and no user default theme exists, set bg `#ffffff` (light) or `#0e1116` (dark). Live update via `postMessage({type:"hubtheme",v})`. Before scripts run, the page applies `data-theme` from `?hubtheme`, else from the saved active pane bg luminance, else dark (no flash).']);
ob('C-URL-3', 'Share/import params ?wl, ?wlname, ?chrome=0', 'application', 'url-state', 'multi.js L9583-L9606, L1-L4', ['E3'], ['TV'], [
  '`?wl=A,B,C` (CSV or JSON array) → tokens trimmed of quotes/brackets, upper-cased, merged into the active list without duplicates. With `&wlname=<name>` (trimmed, ≤40 chars, default "Phân tích") → find-or-create that named list, replace its symbols, make it active. `?chrome=0` hides watchlist, symbol picker and MTF (embed mode).']);
ob('C-ERR-1', 'Error and empty states', 'application', 'errors', 'multi.js L10457, L1371-L1380, L8960-L9000', ['E3'], ['D1'], [
  'Search with no match → "Không tìm thấy" (observed for `zzqqxx`, D1). Toasts for actions (alerts, undo, locked drawing). Unknown symbol on the primary feed → fallback feed or "không có symbol" message, never a crash. Storage unavailable → run with defaults. In-app confirm dialog: Enter = OK, Esc = cancel, Tab cycles focus.']);

// ===================== READER HUB =====================
ob('R-HUB-1', 'Hub structure: tabs + "Khác" popover; reader lives in its own route', 'application', 'reader-hub', 'hub.js H132-H160, H543-H560', ['E9', 'E10', 'E1'], [], [
  'Reference shell tabs: Chart · Signal · Structure (Market Structure) · Phân tích · News · Training · Quant, plus "Khác" popover: Tài chính, BĐS, Wiki, Blog. Child apps load in hidden-until-painted iframes kept alive (LRU cap 7 desktop / 4 iOS); pretty URLs `/blog/<post-path>` ↔ `blog.turtletrading.vn/<post-path>`; last tab remembered (`th_tab`).',
  'BackCom: `/{lang}/library` is a normal page of the site (no iframe shell); keep the URL ↔ article path mapping 1:1 (`/{lang}/library/<path>`).']);
ob('R-HUB-2', 'Reader home: featured post, card list, sidebar widgets', 'application', 'reader-hub', 'blog.turtletrading.vn/ (HTML)', ['E11', 'E12'], ['D3', 'D5'], [
  'Header: brand, language switch ("🌐 EN", `hreflang` alternate), nav Trang chủ · My Wiki · Book · Contact (icons, current page `aria-current="page"`). Disclaimer/hero block then featured post.',
  'Cards (12 per page): thumbnail, date (e.g. "28 TH10 2026"), title (link), excerpt truncated with "…". Sidebar widgets: search box, "Bài nổi bật" (popular list), "Chủ đề" (tags with post counts), "Lưu trữ" (years → months).']);
ob('R-HUB-3', 'Pagination', 'application', 'reader-hub', '/page/N', ['E11'], ['D3', 'TV'], [
  '`/page/N` (EN `/en/page/N`), title suffix " — trang N". Pager shows current page, next page, last page and "Sau ›" (EN "Next ›"); page 1: `2, 10, Sau ›`; page 2: `2(cur), 3, 10, Sau ›` (D3). 12 cards per page, 10 pages.']);
ob('R-HUB-4', 'Client-side title search', 'application', 'reader-search', 'blog inline script (E12 source-8)', ['E12'], ['D3', 'TV'], [
  'On every `input`: `v = value.trim().toLowerCase()`; empty → clear results; else titles where `title.toLowerCase().includes(v)`, first **8**, rendered as links; none → "Không thấy bài nào.". No diacritic folding (observed: "toán" → 3 hits, "TOÁN" → 3, "toan hoc" → none; "a" → 8 = capped) (D3).',
  'Title/URL index is embedded in the page (all posts).']);
ob('R-HUB-5', 'Tag and archive pages', 'application', 'reader-hub', '/tag/<slug>, /archive/<year>', ['E11'], ['D3'], [
  'Tag page heading "Chủ đề: <Tag>", title "<Tag> · <Site>", all posts unpaginated (observed 15). Archive heading "Lưu trữ: <year>", all posts of the year unpaginated (observed 44 for 2025). Tag slugs e.g. dau-tu-tai-chinh, xac-suat-ngau-nhien, phuong-phap-backtest, vi-mo-vang, triet-hoc-dao, ai-tri-thuc, tam-ly-ky-luat, chien-luoc-edge, crypto-blockchain, khac.']);
ob('R-HUB-6', 'Article detail page', 'application', 'reader-article', '/YYYY/MM/<slug>', ['E11', 'E12'], ['D3'], [
  'Title, date line ("24 Th10 2026"), HTML body with images, JSON-LD `Article` (headline, description, datePublished, image), 3 related-post cards, footer link "Tất cả bài viết" back to home; same header and sidebar as home.',
  'Verified absent in the reference: table of contents, reading-progress bar, font-size/line-height controls, bookmarks, highlights, notes (D3 post: toc 0, progress 0, font controls 0; only `tt_theme` in localStorage).',
  'BackCom: if T7 adds reader controls they are a BackCom extension (not parity) — define them separately; do not claim reference parity.']);
ob('R-HUB-7', '"Book" navigation item', 'application', 'reader-hub', 'header nav', ['E12'], ['D3'], [
  '"Book" opens an external store product page for the author\'s book (no in-app book detail page in the reference). BackCom: point to its own book/catalogue page or remove; never reuse the reference link.']);
ob('R-HUB-8', 'Contact page without a form', 'application', 'reader-hub', '/contact', ['E11'], ['D3'], ['Static text with Telegram/Facebook/Email links; no form is submitted (0 forms). BackCom uses its own contact details.']);
ob('R-HUB-9', 'Bilingual mirror', 'application', 'i18n', '/en/', ['E11'], ['D3'], [
  '`/en/` mirrors the structure with EN labels: Home, Featured, Topics, Archive, "Next ›", hero "Free Tools for Traders"; the language switch toggles between `/` and `/en/` equivalents.']);
ob('R-THEME-1', 'Theme parameter and persistence (reader)', 'persistence', 'theme', 'blog inline script (E12 source-9)', ['E12', 'E10'], ['D3', 'TV'], [
  'Theme = `?hubtheme` || localStorage `tt_theme` || "dark"; applied as `<html data-theme>`; saved only when it came from the URL or a live message. `message {type:"hubtheme", v}` switches live and saves; `pageshow` re-applies the stored value (bfcache).',
  'Observed: `?hubtheme=light` → light and stored; next visit without param stays light (D3). Hub side stores its own choice in `th_theme` and appends `hubtheme=<theme>` to every child URL.',
  'BackCom: map to the site theme toggle (`html[data-theme]`), accept `?hubtheme=light|dark` as an override, persist under a BackCom key.']);
ob('R-THEME-2', 'Same-host links carry the current theme', 'application', 'theme', 'blog ui-v2.js carry(); inline script', ['E12'], ['D3', 'TV'], [
  'On load (and on DOM mutations) every same-host `<a href>` gets `hubtheme=<current>` set (and `uiv2` removed unless legacy); hash-only links untouched. Observed `/page/2?hubtheme=dark`, `/contact?hubtheme=light`.']);
ob('R-RESP-1', 'Reader responsive layout', 'application', 'responsive', 'blog CSS', ['E11'], ['D5'], [
  'Container `max-width:1120px; padding:26px 22px 70px; grid 1fr 300px; gap 46px` (measured 786 + 292 px at 1440). `≤860px`: single column, gap 30, sidebar after content. `≤600px`: body 16px. `≤560px`: card image above text. Brand 24 px at ≤400, 21 px at ≤360. At 390 px: no horizontal scroll, content 366 px wide (D5).']);
ob('R-RESP-2', 'Desktop vs mobile embedding rule', 'application', 'responsive', 'blog inline script (E12 source-4)', ['E12'], [], [
  'Reference: desktop top-level visits bounce into the hub shell; mobile user agents stay standalone (iframe scrolling issues). BackCom: the library is never framed, so no redirect is needed; must scroll natively on mobile.']);
ob('R-PTR-1', 'Pull-to-refresh on touch devices (optional)', 'application', 'gesture', 'tt-ptr.js', ['E12'], [], ['Only on `pointer:coarse`, only when scrolled to top; release after ≥72 px pull reloads; gestures starting inside scrollable panes/modals are ignored.'], { optional: true });
ob('R-WIKI-1', 'Linked knowledge wiki behaviour (optional parity)', 'application', 'reader-wiki', 'wiki.turtletrading.vn (Quartz)', ['E13'], [], [
  'Static wiki with full-text search (`Ctrl/⌘+K` toggles, index `static/contentIndex.json`), folder explorer (open state `fileTree` in localStorage, scroll `explorerScrollTop` in sessionStorage), graph view (visited nodes `graph-visited`, zoom 0.5–3), theme key `theme`, collapsible callouts, backlinks. BackCom only needs this if it ships a wiki.'], { optional: true });

// ---- endpoints ----
const endpoints = {
  generated: '2026-12-01', area: 'turtle-apps',
  rule: 'Behaviour reference only. BackCom must NEVER call Turtle hosts (*.turtletrading.vn). Use public exchange APIs (CORS-open, see cors) or BackCom-owned data.',
  evidence: { staticVsObserved: idOf.E8, har: idOf.E7, jsGraph: idOf.E6, chartInspect: idOf.E3, driver: 'chart-flow2-driver.json' },
  reference_endpoints: [
    { id: 'tt-catalog-fx', method: 'GET', url: 'https://chart.turtletrading.vn/api/fx/catalog', response: '[{s,n,i,c,p}] symbol,name,instrument,category,precision', cors: 'ACAO *', staticObserved: 'matched', use: 'forex/metal/index universe', backcom: 'replace with own static catalog JSON' },
    { id: 'tt-catalog-us', method: 'GET', url: 'https://chart.turtletrading.vn/api/usstock/catalog', response: '[{s,n,c}]', cors: 'ACAO *', staticObserved: 'matched', backcom: 'own catalog' },
    { id: 'tt-catalog-fut', method: 'GET', url: 'https://chart.turtletrading.vn/api/fut/catalog', response: '[{s,n,c}]', cors: 'ACAO *', staticObserved: 'matched', backcom: 'own catalog' },
    { id: 'tt-catalog-macro', method: 'GET', url: 'https://chart.turtletrading.vn/api/macro/catalog', response: '[{s,n,kind,unit}]', cors: 'ACAO *', staticObserved: 'matched', backcom: 'own catalog' },
    { id: 'tt-stocks-summary', method: 'GET', url: 'https://data.signals.turtletrading.vn/api/stock/stocks-summary.json', response: '{stocks:[{symbol,name,exchange,last_close}]}', cors: 'ACAO *', staticObserved: 'observed-only (string-built)', backcom: 'not needed' },
    { id: 'tt-pcb-stocks', method: 'GET', url: 'https://phantichcoban.turtletrading.vn/data/stocks.json', response: 'array or {rows|stocks:[{s,…}]}', cors: 'ACAO *', staticObserved: 'observed-only', backcom: 'not needed' },
    { id: 'tt-spot-catalog', method: 'GET', url: 'https://data.signals.turtletrading.vn/api/stock/spot-catalog.json', response: '[{s,n}]', cors: 'ACAO *', staticObserved: 'observed-only', backcom: 'derive from Binance exchangeInfo' },
    { id: 'tt-klines-static', method: 'GET', url: 'https://data.signals.turtletrading.vn/api/klines/{src}/{KEY}/{base}-recent.json', request: 'src hl|bn, base ∈ 1m 5m 15m 1h 4h 1d', response: '{sym,src,interval,bars:[[ms,o,h,l,c,v]]}; 404 when not covered (observed for hl/XAUUSD)', cors: 'ACAO *, Cache-Control max-age=5', staticObserved: 'observed-only (string-built)', backcom: 'use exchange klines directly' },
    { id: 'tt-fxbars', method: 'GET', url: 'https://data.signals.turtletrading.vn/api/fxbars/{PAIR}/{base}-recent.json', response: '{pair,interval,bars:[[ms,o,h,l,c,v]]}; stale if Last-Modified > 10 min', cors: 'ACAO *, max-age=5', staticObserved: 'observed-only', backcom: 'BackCom needs its own forex/gold source (no free CORS-open OANDA equivalent identified) — gap' },
    { id: 'tt-dayopens', method: 'GET', url: 'https://data.signals.turtletrading.vn/api/klines/bn/dayopens-recent.json', response: 'map pair → day open', cors: 'ACAO *', staticObserved: 'matched', backcom: 'Binance 1d kline limit=1 open' },
    { id: 'tt-overview', method: 'GET', url: 'https://data.signals.turtletrading.vn/api/overview/crypto-recent.json', cors: 'ACAO *', staticObserved: 'matched', backcom: 'not needed' },
    { id: 'tt-bundle', method: 'GET', url: 'https://data.signals.turtletrading.vn/api/bundle.json?h=<hash>', use: 'MTF signals bundle', cors: 'ACAO *', staticObserved: 'observed-only', backcom: 'compute MTF locally' },
    { id: 'tt-mtf', method: 'GET', url: 'https://data.signals.turtletrading.vn/mtf/{key}?h=<hash>', use: 'MTF panel', cors: 'ACAO *', staticObserved: 'observed-only', backcom: 'compute locally' },
    { id: 'tt-econ', method: 'GET', url: 'https://news.turtletrading.vn/api/calendar?kind=macro', use: 'macro events band (TTL 5 min)', staticObserved: 'static only', backcom: 'optional; own calendar' },
    { id: 'tt-strat-overlay', method: 'POST?', url: 'https://chart.turtletrading.vn/api/strat-overlay', staticObserved: 'not-observed-in-capture', backcom: 'out of scope' },
    { id: 'tt-fxquotes', method: 'GET', url: 'https://data.signals.turtletrading.vn/api/fxbars/fxquotes-recent.json', staticObserved: 'not-observed-in-capture', backcom: 'out of scope' },
    { id: 'tt-ws-crypto', method: 'WS', url: 'wss://data.signals.turtletrading.vn/ws/crypto', request: '{"sub":[coins…],"b":1}', response: '{"t":[[sym,mid],…]} batched (~6.7/s)', staticObserved: 'observed-only', backcom: 'use Hyperliquid/Binance public WS directly' },
    { id: 'tt-ws-fx', method: 'WS', url: 'wss://data.signals.turtletrading.vn/ws/fx', request: '{"sub":["XAUUSD"]}', response: '{"sym","bid","ask","mid","ts"}', staticObserved: 'observed-only', backcom: 'gap: needs a BackCom forex tick source' },
    { id: 'tt-ws-us', method: 'WS', url: 'wss://data.signals.turtletrading.vn/ws/us', request: '{"sub":[tickers]}', response: '{"sym","price","mid","ts"} (ignore if ts older than 20 min)', staticObserved: 'static only', backcom: 'out of scope' },
    { id: 'tt-hub-sync', method: 'POST', url: 'https://app.turtletrading.vn/api/sync/{push|restore|group}', use: 'cross-device settings sync (hub)', staticObserved: 'static (E1)', backcom: 'out of scope' },
    { id: 'tt-hub-report', method: 'POST', url: 'https://app.turtletrading.vn/api/report', use: 'bug report form (not submitted in research)', staticObserved: 'static (E1)', backcom: 'out of scope' },
    { id: 'tt-telemetry', method: 'POST', url: 'https://data.signals.turtletrading.vn/t/e, https://analytics.turtletrading.vn/api/send', use: 'analytics', backcom: 'do not replicate' },
  ],
  public_endpoints_backcom_may_use: [
    { id: 'hl-info', method: 'POST', url: 'https://api.hyperliquid.xyz/info', request: ['{"type":"meta"} → {universe:[{name,…}]} (skip names starting @ or #)', '{"type":"perpDexs"} → [{name:"xyz",assetToStreamingOiCap:[[asset,…]]}]', '{"type":"candleSnapshot","req":{"coin":"BTC","interval":"1h","startTime":ms,"endTime":ms}} → [{t,T,s,i,o,c,h,l,v,n}]'], intervals: ['1m', '5m', '15m', '1h', '4h', '1d'], cors: 'ACAO * (preflight allows content-type)', staticObserved: 'matched', notes: 'coin is case-sensitive; builder assets use lowercase prefix xyz:GOLD' },
    { id: 'hl-ws', method: 'WS', url: 'wss://api.hyperliquid.xyz/ws', request: '{"method":"subscribe","subscription":{"type":"candle","coin":"ETH","interval":"1h"}}', response: '{"channel":"subscriptionResponse",…} then {"channel":"candle","data":{t,T,s,i,o,c,h,l,v,n}}', staticObserved: 'observed-only' },
    { id: 'bn-fapi-exchangeInfo', method: 'GET', url: 'https://fapi.binance.com/fapi/v1/exchangeInfo', response: '{symbols:[{baseAsset,quoteAsset,contractType,status}]} keep PERPETUAL+USDT+TRADING', cors: 'ACAO *', staticObserved: 'matched' },
    { id: 'bn-fapi-klines', method: 'GET', url: 'https://fapi.binance.com/fapi/v1/klines?symbol=BTCUSDT&interval=1h&limit=1500', response: '[[openMs,"o","h","l","c","v",closeMs,"qv",trades,"tbb","tbq","0"]]', cors: 'ACAO *', staticObserved: 'static (string-built)' },
    { id: 'bn-spot-klines', method: 'GET', url: 'https://api.binance.com/api/v3/klines?symbol=PEPEUSDT&interval=1h&limit=1500', response: 'same row shape', cors: 'ACAO *' },
    { id: 'bn-ws-futures', method: 'WS', url: 'wss://fstream.binance.com/ws/<pair>@bookTicker', response: '{e:"bookTicker",b,a,…} mid=(b+a)/2' },
    { id: 'bn-ws-spot', method: 'WS', url: 'wss://stream.binance.com:9443/ws/<pair>@bookTicker', response: '{u,s,b,B,a,A} (no e field)' },
  ],
  reader: { endpoints: [], note: 'The reader (blog) is fully static HTML; no fetch/XHR observed during search, pagination, tag, archive, post, theme or EN flows (D3 net: 0 fetch/xhr). Search index is embedded in the page.' },
};

// ---- REA ledger input ----
const merged = { evidence_format: 2, artifacts: [], providers: [], environments: [], scenarios: [], captures: [], unknowns: [], records: [] };
const seen = { a: new Set(), p: new Set(), e: new Set(), r: new Set(), s: new Set(), c: new Set(), u: new Set() };
for (const j of Object.values(recOf)) {
  (j.artifacts || []).forEach(x => { const k = JSON.stringify(x); if (!seen.a.has(k)) { seen.a.add(k); merged.artifacts.push(x); } });
  (j.providers || []).forEach(x => { if (!seen.p.has(x.id + x.version)) { seen.p.add(x.id + x.version); merged.providers.push(x); } });
  (j.environments || []).forEach(x => { if (!seen.e.has(x.id)) { seen.e.add(x.id); merged.environments.push(x); } });
  (j.scenarios || []).forEach(x => { if (!seen.s.has(x.evidence_id)) { seen.s.add(x.evidence_id); merged.scenarios.push(x); } });
  (j.captures || []).forEach(x => { if (!seen.c.has(x.evidence_id)) { seen.c.add(x.evidence_id); merged.captures.push(x); } });
  (j.unknowns || []).forEach(x => { if (!seen.u.has(x.unknown_id)) { seen.u.add(x.unknown_id); merged.unknowns.push(x); } });
  (j.records || []).forEach(x => { if (!seen.r.has(x.evidence_id)) { seen.r.add(x.evidence_id); merged.records.push(x); } });
}
// REA requires canonical (sorted) bundle sections
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
merged.artifacts.sort((a, b) => cmp(a.digest.sha256 + a.format, b.digest.sha256 + b.format));
merged.providers.sort((a, b) => cmp(a.id + '\u0000' + a.version, b.id + '\u0000' + b.version));
merged.environments.sort((a, b) => cmp(a.id, b.id));
merged.records.sort((a, b) => cmp(a.evidence_id, b.evidence_id));
merged.scenarios.sort((a, b) => cmp(a.evidence_id, b.evidence_id));
merged.captures.sort((a, b) => cmp(a.evidence_id, b.evidence_id));
merged.unknowns.sort((a, b) => cmp(a.unknown_id, b.unknown_id));
const fixtureAuth = o => o.id.startsWith('R-') ? 'renderer' : (/C-(IND-[34]|TF-[2-4]|CHART-[34])/.test(o.id) ? 'unit' : 'renderer');
const reviewed = O.map(o => ({
  obligation_id: o.id, obligation_version: 1, title: o.t, application_layer: o.layer, family: o.fam,
  target: { artifact_sha256: null, application_node_id: null, semantic_node_id: null, location: o.loc },
  required: !o.optional, required_case_kinds: o.id.match(/ERR|DATA-4/) ? ['positive', 'negative', 'malformed'] : ['positive', 'negative'],
  required_original_authority: o.ev.some(k => k === 'E7' || k === 'E5' || k === 'E8') ? 'runtime' : 'static',
  required_fixture_authority: fixtureAuth(o), required_verifier_authority: fixtureAuth(o) === 'unit' ? 'unit' : 'renderer',
  requires_parser_type: false, dependency_obligation_ids: [], residual_unknown_ids: [], unavailable_authority: [],
  required_next_evidence: [], disposition: o.optional ? 'out-of-scope' : 'active',
  review_evidence_ids: [...new Set(o.ev.map(k => idOf[k]))],
}));
const ledgerInput = { evidence_bundle: merged, reviewed_obligations: reviewed, manifest: { bindings: [], contradictions: [] } };
fs.writeFileSync(path.join(DIR, 'ledger-input.json'), JSON.stringify(ledgerInput));
fs.writeFileSync(path.join(DIR, 'endpoints.json'), JSON.stringify(endpoints, null, 1));

// ---- LEDGER.md ----
const short = id => id.slice(0, 15) + '…';
let md = `# turtle-apps — reconstruction obligation ledger (chart app + reading hub)\n\n`;
md += `Reference (third party, behaviour only — never reuse their code/text/images, never call their backend): \`https://app.turtletrading.vn/chart?sym=XAUUSD&tf=1m\` (shell iframing \`chart.turtletrading.vn\`) and \`https://app.turtletrading.vn/blog?hubtheme=dark\` (shell iframing \`blog.turtletrading.vn\`). Research date 2026-12-01, REA rea-agents 7.0.0. BackCom targets: \`/{lang}/tools/chart\` (T6) and \`/{lang}/library\` (T7).\n\n`;
md += `Each obligation is a feature the BackCom version must offer, with inputs → expected outputs, constants verbatim and the evidence that backs it. "L####" = line in the chart source retained in E3 (multi.js); "H####" = line in the hub shell source retained in E10. Machine-readable checks: \`test-vectors.json\` (${JSON.parse(fs.readFileSync(path.join(DIR, 'test-vectors.json'), 'utf8')).vectors.length} vectors; the formula vectors were cross-checked 50/50 against the reference functions in a scratch-only harness) and \`endpoints.json\`. REA ledger page: \`LEDGER-rea.json\` (from \`ledger-input.json\`).\n\n`;
try {
  const L = JSON.parse(fs.readFileSync(path.join(DIR, 'LEDGER-rea.json'), 'utf8')), s = L.normalized_result.summary;
  md += `REA \`build-reconstruction-obligation-ledger\`: evidence \`${L.evidence_id}\`, ledger \`${L.normalized_result.ledger_id}\` — ${s.total} obligations (${O.length} reviewed below + ${s.total - O.length} derived network-endpoint obligations), ${s.required} required, ${s.verified} verified (nothing implemented yet → status "unowned"), ${s.total - s.required} out-of-scope. \`ledger-input.json\` is not kept (13 MB, duplicates the evidence); regenerate with \`node devtools/rea-turtle-apps-ledger.cjs\`.\n\n`;
} catch (e) {}
md += `## Evidence\n\n| Alias | REA evidence id | File | What |\n|---|---|---|---|\n`;
for (const [k, [f, what]] of Object.entries(EV)) md += `| ${k} | \`${idOf[k]}\` | ${f} | ${what} |\n`;
md += `\nSupporting (non-REA, Playwright-driven in the same CDP browser because \`capture-browser-scenario\` needs \`playwright-core\` that is not installed in the shared REA install):\n\n`;
for (const [k, v] of Object.entries(SUPP)) md += `- **${k}** — ${v}\n`;
const sections = [['C-ENG', 'Chart — engine & boot'], ['C-LAY', 'Chart — layout, panes, responsive'], ['C-SYM', 'Chart — symbols & search'], ['C-TF', 'Chart — timeframes'], ['C-KEY', 'Chart — keyboard'], ['C-DATA', 'Chart — data model, realtime, timers'], ['C-CHART', 'Chart — rendering, formatting, legend'], ['C-SET', 'Chart — settings'], ['C-IND', 'Chart — indicators'], ['C-DRAW', 'Chart — drawing tools'], ['C-UNDO', 'Chart — undo/redo'], ['C-WL', 'Chart — watchlist'], ['C-MTF', 'Chart — MTF panel'], ['C-EXP', 'Chart — export'], ['C-PERS', 'Chart — persistence'], ['C-URL', 'Chart — URL/query state'], ['C-ERR', 'Chart — errors'], ['R-HUB', 'Reader hub — structure & pages'], ['R-THEME', 'Reader hub — theme'], ['R-RESP', 'Reader hub — responsive'], ['R-PTR', 'Reader hub — gestures'], ['R-WIKI', 'Reader hub — wiki']];
let n = 0;
for (const [pre, title] of sections) {
  const items = O.filter(o => o.id.startsWith(pre + '-'));
  if (!items.length) continue;
  md += `\n## ${title}\n`;
  for (const o of items) {
    n++;
    md += `\n### ${n}. [${o.id}] ${o.t}${o.optional ? ' *(optional parity)*' : ''}\n`;
    md += o.body.map(b => `- ${b}`).join('\n') + '\n';
    md += `- Evidence: ${o.ev.map(k => `${k} \`${short(idOf[k])}\``).join(', ')}${o.s.length ? ' · ' + o.s.join(', ') : ''} · Reference location: ${o.loc}\n`;
  }
}
md += `\n## Gaps and limits of this research\n\n`;
md += [
  '`capture-browser-scenario` could not run (REA install lacks `playwright-core`); user flows were driven with Playwright over the same CDP browser (D1–D3) and recorded with `observe-web-session` (navigation-only, E5) plus a HAR (E7).',
  '`recover-javascript-sources` needs a Linux Wakaru binary (unavailable on Windows); not needed because the chart source is served unminified with comments (multi.js, 13 124 lines).',
  'REA `inspect-web-page` network sections were attach-limited (empty); network/WebSocket evidence comes from the HAR (E7/E8) and the driver logs (D2).',
  'The chart/blog/wiki documents redirect top-level visits into the hub shell; for observation only, the research browser stripped that frame-guard (devtools/rea-turtle-apps-browser.cjs).',
  'Not exercised: price alerts (hub push subscription), custom-code/Pine editor and Quant strategy overlays, crypto structure overlays (liquidation map, order book, CVD, GEX, big tape), valuation (P/E) tab, hub settings sync / bug report forms, Copilot bridge. They are listed as reference behaviour only (endpoints.json) and are out of scope for BackCom v1.',
  'Forex/gold (XAUUSD default symbol) data comes from Turtle\'s private OANDA relay; no CORS-open free forex source was identified — BackCom must choose its own source (e.g. a crypto gold proxy such as PAXG or the Hyperliquid builder asset xyz:GOLD) or serve its own data.',
  'Blog excerpt length and featured-post selection rule were not derived exactly (static HTML generated server-side).',
  'Exact drawing render geometry (fib fan angles, Gann box grid, pitchfork variants) and indicator visuals beyond values were not specified line by line; implement from the listed constants and LWC primitives.',
].map(x => '- ' + x).join('\n') + '\n';
fs.writeFileSync(path.join(DIR, 'LEDGER.md'), md);
console.log('obligations', O.length, 'required', O.filter(o => !o.optional).length);
