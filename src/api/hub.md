# Chart hub (`/{lang}/tools/chart`, bottom tab bar): API contracts for the future backend

The hub is static today: the shell (`assets/js/pages/chart-hub.js`) and every module (`assets/js/pages/hub-<id>.js`)
run in the browser on public keyless data (`chart-data.js`, `hub-data.js`). Anything that needs a server or a key is
listed here as a contract, with a documented stub under `server/integrations/`. Routes live under `/api/hub/`, return
JSON (UTF-8) and send no CORS headers (same origin only). Module builders: add your own section below (one `##` per
module), and re-read this file before editing because several people edit it.

Behaviour reference: `docs/research/rea/turtle-hub/*/LEDGER.md` (HUB-*), a third-party app. We reproduce behaviour
only; we never call its endpoints and never copy its code, text or assets.

---

## 1. Hub shell: notifications ("Khác → Bật thông báo") — KHC-3…KHC-6

**Status: ✅ built (2026-12-03).** Server: `server/integrations/hub-push.mjs` (subscriptions, prefs, rules, delivery,
history, repeat/ack), `server/lib/hub-alerts.mjs` (engine), `server/lib/hub-feeds.mjs` (bars + indicator math),
`server/lib/webpush.mjs` (VAPID + RFC 8291 aes128gcm with node:crypto, no dependency), routes `server/routes/hub.mjs`,
tests `server/test/hub-push.test.mjs` (RFC 8291 Appendix A vector, routes, engine rules, sync merge). Client:
`assets/js/pages/chart-cloud.js` (loaded by chart-hub.js), service worker `public/sw-hub.js`. No keys to paste: the
VAPID pair is generated on first start and kept in SQLite (`hub_kv`); `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` /
`VAPID_SUBJECT` in the env override it. Everything belongs to the signed-in account: every subscribed device of the
user gets every alert in its own language, and a user who linked Telegram also gets it there (`prefs.tg: false` turns
the Telegram copy off). Endpoints are accepted only on the browsers' push services (FCM, Mozilla, WNS, Apple).

### Client behaviour already shipped

- Khác row by state: unsupported (no service worker / PushManager / Notification) → hidden; permission denied →
  "Thông báo bị chặn" (click explains how to unblock for our host); a push subscription exists → "Thông báo";
  otherwise "Bật thông báo". Rechecked at boot and when the modal opens.
- Modal tabs: Tín hiệu · Giá · Chỉ báo · Thanh lý · Cá mập · Sự kiện · Lịch sử. Choices are kept in
  `localStorage.bc_hub_notif_v1` = `{signal:[sym], liq:{coin:minUsd}, whale:{coin:minUsd}, price_alerts:[{coin, level,
  dir:"above"|"below", note, rule_key}], indicator_alerts:[{coin, tf, kind, dir:"up"|"down"|"both", params}], mtf,
  repeat:0..2, more:{calendar, radar, gex, calendarCcy:[ccy]}}`. Legacy reads: `coins` → `signal`; a liq/whale array →
  `{coin: 250000}`; invalid rules are dropped on load.
- Save: nothing selected → `POST /api/hub/push/unsubscribe`; otherwise permission is requested ("Bạn chưa cấp quyền
  thông báo." if refused), then `POST /api/hub/push/subscribe`. Non-2xx → "Không lưu được: <message>"; the choices
  stay on the device.

### Endpoints

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/hub/push/vapid` | – | `{ publicKey }` (same key as `/api/chart/push/vapid`) |
| POST | `/api/hub/push/subscribe` | `{ device, subscription: PushSubscriptionJSON, lang, prefs, price_alerts, indicator_alerts }` | `201 { device }` |
| POST | `/api/hub/push/unsubscribe` | `{ device }` | `204` |
| GET | `/api/hub/push/history?limit=50&lang=` | – | `{ items: [{ t: ms, title, body, url, type }] }` (the account's last 200) |
| GET | `/api/hub/push/prefs` | – | `{ prefs, price_alerts, indicator_alerts, devices, telegram }` (server truth; a fired one-shot is gone) |
| POST | `/api/hub/push/test` | `{ device, lang }` | `{ sent }` — one "alerts are on" push (first enable) |
| POST | `/api/hub/push/ack` | `{ id }` | `204` — from `/sw-hub.js` on click / close / visible chart tab: stops the repeats |

All but `vapid` and `ack` need a session (401 otherwise). `subscribe` with `subscription` registers the device; with
`prefs` (and the two lists) it full-replaces the modal's choices; both may come in one call. `unsubscribe` removes this
device and clears the choices ("nothing selected"). Symbols the server cannot price → `422` "Mã chưa hỗ trợ cảnh báo".

`prefs` carries a type key only when that tab has a selection: `signal: [sym]`, `liq` / `whale:
{coin: minUsd}` with minUsd ∈ {100000, 250000, 500000, 1000000, 2000000, 5000000}, `calendar: [ccy] | null` (null = all
currencies), `radar: null`, `gex: null` (present = on), always with `mtf: bool, repeat: 0..2`. Vector:
`docs/research/rea/turtle-hub/training-quant-more/test-vectors.json` H-2.

### Engines (server jobs, our own data only) — ✅ `server/lib/hub-alerts.mjs`, every 30 s in the API process

- Price alerts: keyed by chart symbol id (built-ins, `<BASE>USDT` Binance, `HL:`, `VN:`, `US:`, `FUT:`, `FX:`, `M:`;
  ratios are not alertable), checked against the 1m high/low since the previous pass. Modal rules: `above` fires when
  price trades at/above the level (also when it already is), one-shot, then consumed. Chart rules: `src/api/chart.md` §1.
- Indicator alerts: evaluated on closed candles of `tf`; kinds `rsi_level, rsi_wma, price_ema, ema_ema, macd_signal,
  price_band`; `dir` up / down / both.
- Signal: our own signal engine (see the Signal module's section); `mtf: true` drops signals against the higher
  timeframe.
- Liquidations / whales: per coin above the threshold, read from the collector's `/data/hub/liq/<coin>/<day>.json` and
  `/data/hub/tape/<coin>/recent.json` (missing files = nothing sent; first look starts at "now", no backlog; one push per
  pass per coin with the biggest row + "and n more"). Calendar: high-impact rows of our econ calendar snapshot about 1 h
  before (≤ 65 min), optional currency filter, once per event. GEX: `/data/hub/gex/<sym>/today.json`, spot crossing
  `gamma_flip`. Radar (leverage overload): not sent yet (no overload rule in the positioning file).
- Repeat 1–2 (price, indicator, signal): re-send after about 1 min, then about 3 min (tag `<tag>#r1`, `#r2`), until acknowledged.
- Delivery: `410`/`404` from the push service deletes the subscription; at most 60 alerts per user per 10 min.
- Service worker `/sw-hub.js` (scope `/`, push only, no fetch handler): shows the push, stores per-device history
  (IndexedDB `bc-hub-push`/`hist`, 120 rows, never synced) for the Lịch sử tab, tells open chart tabs (`{bcAlertFired}`)
  so a fired line disappears, focuses or opens the alert's `/{lang}/tools/chart?…` url on click.

---

## Khác: Wiki, settings, device sync, feedback, notify module (module `more-wiki-settings`)

Owner files: `assets/js/pages/hub-wiki.js`, `hub-settings.js`, `hub-notify.js`, `assets/css/pages/hub-more.css`,
content `src/data/hub/wiki/*`, generator `src/pages/chart/hub-wiki.mjs`, parity `devtools/parity-hub-more.cjs`.
Behaviour reference: `docs/research/rea/turtle-hub/training-quant-more/LEDGER.md` KHC-3…KHC-9, WIKI-1, WIKI-2, BLOG-1.

### Wiki (no backend)

- Static JSON built with the chart pages: `GET /data/hub/wiki/{vi,en}.json` =
  `{ v:1, lang, title, tagline, domains:[{id, icon, t, s, n}], tagNames:{tag: label}, tags:{tag: count},
  tools:{key:{t, hub|null, h|null}}, pages:{slug:{d, t, s, tags, b:[block], l:[slug], bl:[slug], r:[{h,t}], k:[{h,t}], o:[tool], w}} }`
  (`l` links, `bl` backlinks, `r` our blog posts, `k` our library books, `w` word count). Our own content only; the build
  fails on any broken wiki link, missing translation, unknown/hidden blog post, tool or book.
- Deep link: `/{lang}/tools/chart?tab=wiki&w=<slug>` (`w=tag:<id>` tag page, `w=d:<domain>` domain page).
- Per-device state (ctx.store): `bc_hub_wiki_visited`, `bc_hub_wiki_tree`, `bc_hub_wiki_reader`.

### Settings / Sync / Feedback

| Method | Path | Body | Response | Stub |
|---|---|---|---|---|
| POST | `/api/hub/report` | `{ kind: "bug"\|"idea", message: 10..4000, contact?: ≤120, context: { url, tab, lang, vw, vh, theme, ua } }` | `201 {}`; `400 { error }`; `429` | `server/integrations/hub-report.mjs` (`normalizeReport`, `relayText`) |
| GET | `/api/hub/sync?since=<rev>` | – | `{ rev, keys: {k: {v, at, rev, dev} \| {del, at, rev}} }` | ✅ `server/integrations/hub-sync.mjs` |
| PUT | `/api/hub/sync` | `{ dev, keys: {k: {v, at} \| {del: true, at}} }` | `{ rev, applied, conflicts }` (per-key last writer wins by `at`) | ✅ 〃 |
| GET | `/api/hub/sync/versions?k=` | – | `{ current, versions: [{id, k, rev, at, dev, size, del}] }` (last 20 per key) | ✅ 〃 |
| POST | `/api/hub/sync/restore` | `{ k, id }` | `{ rev }` (the current value is kept as a version first) | ✅ 〃 |

- ✅ **Sync is tied to the account** (2026-12-03): every chart user is signed in, so the anonymous group code
  (create/join/leave) is replaced by "✅ Đã đồng bộ với tài khoản của bạn" in Khác → Cài đặt (last sync time, "Đồng bộ
  ngay", "Lịch sử phiên bản" with Khôi phục). Client `assets/js/pages/chart-cloud.js`: pull every 30 s while the chart
  is open, push on change (5 s dirty check), on hide and on pagehide. Synced keys: `bc-theme`, `bc_chart_v1` (without
  `cells[].view`, `active`, `maxed`), `bc-chart:draw:<sym>` (drawings), `bc_chart_code_v1`, `bc_chart_indcats`,
  `bc_hub_notif_v1`, `bc_hub_settings_fab_hidden`, `bc_hub_wiki_reader`, `bc_hub_wiki_tree`, `bc_hub_signal_watchlist`,
  `bc_hub_analysis_watchlists.v1`, `bc_hub_structure_layers`. Never: the alerts list (its own home: `/api/chart/alerts`),
  the device id, drafts, caches, the last tab, contact fields. A browser's first visit adopts the account's values before
  the chart starts (one request in chart-hub.js, so share-link params still apply on top); later, a change made on
  another device is applied at load (one reload, only before the first click or key) or behind a "Tải lại" bar, so the
  open chart never saves over it. Writes from this browser (any tab) are never re-applied. Limits:
  400 KB per value, 4 MB / 600 keys per account, 60 writes a minute.

- Client: the feedback form falls back to copying the text and opening https://t.me/backcomtrader_vn on any non-2xx.
  The module `hub-settings.js` (not loaded by the shell) still has the offline settings code `BCT1.<base64 JSON {v:1,t,k}>` over the allow-list `bc-theme,
  bc_hub_settings_fab_hidden, bc_hub_notif_v1, bc_hub_tab, bc_chart_v1, bc_chart_alerts_v1, bc_hub_wiki_reader,
  bc_hub_wiki_tree`.
- Settings keys: `bc-theme` (light|dark, H-4), `bc_hub_settings_fab_hidden` ("1" = floating MTF button hidden;
  inverted like the reference's AI-button switch, H-5), `bc_hub_settings_report_contact`.

### Notify module (`hub-notify.js`)

Same endpoints and store as §1. Differences from the shell's built-in modal, so the shell can delegate to it: `prefs`
follows H-2 exactly (`radar: null` / `gex: null` when on, `calendar: [ccy] | null`), the Events tab includes the
leverage-overload radar, symbol lists come from `BCChartData.SYMBOLS`, and the subscription path is complete:
`GET /api/hub/push/vapid` → `navigator.serviceWorker.register('/sw-hub.js', {scope: '/'})` → `pushManager.subscribe` →
`POST /api/hub/push/subscribe { device, subscription, lang, prefs, price_alerts, indicator_alerts }`, first enable →
`POST /api/hub/push/test { device, lang }` (add this route; it sends one "alerts are on" push). Device id:
`localStorage.bc_hub_notif_device`. History: IndexedDB `bc-hub-push` / store `hist` rows `{ t, title, body, url }` written
by `/sw-hub.js`, plus the legacy `localStorage.bc_hub_notif_hist`.

---

## Training + Quant (module `training-quant`) — TRN-1…38, QNT-1…23

Owner files: `assets/js/pages/hub-training.js`, `hub-quant.js`, `assets/css/pages/hub-training.css`, `hub-quant.css`,
parity `devtools/parity-hub-training-quant.cjs`. Stub: `server/integrations/hub-replay-feed.mjs`. Keys: `docs/KEYS.md`
"Chart hub Training/Quant feed".

### Client behaviour already shipped (no backend)

- Training replays Binance public 5m klines (1m when a pane timeframe is not a multiple of 5) for BTC, ETH, SOL, BNB,
  XRP, DOGE and XAUUSD via the PAXG/USDT proxy; Demo Live streams Binance public candles. Paper account $10,000, fills,
  fees, SL/TP, pendings, risk sizing, stats, saved sessions (IndexedDB `bc-hub-training/sessions`) all run in the browser.
  Per-device keys (ctx.store): `bc_hub_training_{autosave, live-account-v1, costs, custom-tfs-v1, layout, col-frac,
  three-col-frac, htf-row-h, mobile-htf-layout-v1, mobile-htf-split-height-v1, mobile-htf-rows-height-v1, barstyle,
  sessionlines, chart-prefs, zoom-main, range-<sym>}`.
- Quant backtests in the browser on Binance / Hyperliquid klines; "Lịch sử" funding reads Binance futures
  `GET https://fapi.binance.com/fapi/v1/fundingRate` (keyless, CORS open) for BTC/ETH/SOL, or `BCHubData.fundingHistory(ref,
  fromSec, toSec) → [[sec, rate]]` when hub-data.js provides it. Keys: `bc_hub_quant_{strategy, strats, history,
  last-named-slot, editor-width, execution-costs, toolbar, pending-import, first-<sym>}`. History is pruned to ~5 MB.
- Apply to Chart opens `/{lang}/tools/chart#strat=<urlencoded base64(UTF-8 code)>`; the chart's code runner
  (`chart-pine.js` `codeFromHash` + `runProgram`) runs the same `onInit/onBar` file.

### Server feed (built, keyless) ✅

| Need | Route | Status |
|---|---|---|
| FX / metals / indices / VN / US history for Replay and Quant | `GET /api/hub/replay/manifest` → `{v, tf:"5m", updated, symbols:{KEY:{first, last, fx, label, name, vi, group, src, dp}}}`; `GET /api/hub/replay/bars?sym=&tf=1m|5m|15m|30m|1h|4h|1d&end=<sec>&limit≤5000` → `[[t,o,h,l,c,v]]` ascending, `t < end` (a future `end` is clamped to the forming bar) | ✅ `server/lib/hubdata/replay.mjs` + `server/routes/hub-replay.mjs` on our market relay (`server/lib/market`: Yahoo for FX, COMEX/NYMEX/CME futures, DAX/Nikkei, US; VNDirect for VN). 64 symbols: 11 FX majors/crosses, XAUUSD = COMEX GC front month, XAGUSD = SI, WTI = CL, SPX500 = ES, NAS100 = NQ, US30 = YM, DE30 = DAX cash, JP225 = Nikkei cash, VN-Index, VN30, 30 VN large caps, 13 US stocks/ETFs. The sources keep 5m for only ~60 days (Yahoo) / ~3 months (VNDirect), so a 6-hourly job copies it into a monthly store (`/var/lib/backcomtrader/replay/<KEY>/<yyyy-mm>.json`, 5 years kept): 5m replay history grows from 2026-12-03; 1h ≈ 2 years (Yahoo) / 3 months (VN); 1d decades. |
| Demo Live for FX / gold / indices / VN / US | same `bars` route polled every 20 s (`limit=3`) while the market is open | ✅ (SSE not needed) |
| VN30F1M (optional) | — | VNDirect dchart returns no 5m bars for VN30F1M; not in the replay list. |
| Order-flow footprints for Quant (optional) | build job → `/data/hub/orderflow/<sym>-<yyyy-mm>.json` | not built (heavy aggTrades zips). The selector stays on "no footprint". |

Browser: `chart-data.js` registers the `feed` provider (ids `RP:<KEY>`, kept out of the chart search) and exports
`BCChartData.feedSymbols()` (manifest). Training adds Commodities / Forex / Indices / VN / US groups from it (XAUUSD switches
from the PAXG proxy to COMEX gold; the proxy stays as "PAXG"); Quant's datalist lists the same symbols (e.g. `RP:AAPL`).

## Analysis, News, Real estate (module `analysis-news-bds`) — HUB-analysis-news-bds-1…100

Owner files: `assets/js/pages/hub-analysis.js`, `hub-news.js`, `hub-bds.js`, `assets/css/pages/hub-analysis.css`,
`hub-news.css`, `hub-bds.css`, parity `devtools/parity-hub-analysis-news-bds.cjs` (132 computed vectors + UI checks with
synthetic fixtures). Stubs: `server/integrations/hub-analysis.mjs`, `hub-news.mjs`, `hub-bds.mjs`. Keys: `docs/KEYS.md`
"Chart hub Analysis / News / Real-estate data". Ledger: `docs/research/rea/turtle-hub/analysis-news-bds/LEDGER.md`.

### Client behaviour already shipped (no backend)

- **URL state** (kept per tab by the shell): Analysis `a_v` (vn | crypto | us | compare | pe | macro-<vn30|us500|crypto|gold|wti> | ticker-<SYM>),
  VN screener `s_*` (q, ind, <metric>_min/_max, fcf, wl, wl_name, ex, moat, disc_min/max, sort), crypto `c_*`, compare
  `cmp_domain` + `cmp_symbols`; News `n_s` (home | hot | news | analysis | community | video | repo | pred | picks | cal),
  `n_topic`, `n_q`, `n_page`, `n_src`, `n_all`; Real estate `b_v` (map | trend | prov-<slug> | dist-<slug>), `b_r`
  (trend region), screener `b_s_*`.
- **Per-device keys** (ctx.store): `bc_hub_analysis_{view, watchlists.v1}`, `bc_hub_news_{cal_kind, cal_ccy}`;
  sessionStorage `bct.ls:vn`, `bct.ls:crypto` (list snapshot, 6 h), `bct.news.repos` (10 min).
- **Browser, keyless (CORS open):** DefiLlama `lite/protocols2` + `overview/fees?dataType=dailyRevenue|dailyHoldersRevenue`,
  CoinGecko `simple/price`, alternative.me Fear & Greed, World Bank indicators, MarketWatch RSS, GitHub search API,
  Polymarket Gamma + CLOB `prices-history`, our live econ calendar `/data/econ/econcal.{lang}.json` (static copy `/{lang}/tools/economic-calendar/econcal.json` as fallback),
  quotes via `BCChartData.getQuotes`. When `window.BCHubData` exposes `json(url, {signal})` / `text(url, {signal, fresh})`
  the modules use it instead of a plain fetch.
- Every formula runs client-side: index P/E month-end statistics (population σ, midrank percentile, zones 20/80, axis
  clipping, daily key rolling at 12:45 UTC), screener null rules, presets, bounded margin of safety, live overlay from the
  daily baseline, 3-stage DCF + scenarios + verdict (MOS 30 %), watchlists + RFC-4180 CSV, compare best cell + bar
  charts, header search score ladder, news topic rules + hot clustering (≥ 2 sources / 6 h), new-items poll (60 s),
  calendar filters, countdown and hot cadence (30 min / 90 s), prediction merge by normalised question, BĐS buckets,
  per-province quantile breaks, trend span label and gross yield.

### Static JSON our server writes (missing file → honest empty state, never invented numbers)

| File | Cadence | Source | Kind |
|---|---|---|---|
| `/data/analysis/index-pe/summary.json` `{items:[{key, metric pe\|cape, name, source, source_url, basis, proxy, stats{last, last_date, first_date, n_months, mean10, std10, pct10}}]}` | daily after 19:20 ICT, fetched with `?d=<dayKey>` | ✅ VNDirect finfo VN-Index/VN30 P/E (daily since 2017-12); Shiller S&P 500 P/E + CAPE (monthly, CSV mirror of ie_data); Nasdaq-100 P/E computed by us (Σ market cap / Σ FY net income of the current constituents, SEC EDGAR + prices, `proxy:true`, monthly). Nikkei omitted (indexes.nikkei.co.jp answers 403 to our server), DAX omitted (no free series). `server/lib/hubdata/index-pe.mjs` | keyless, server |
| `/data/analysis/index-pe/<key>.json` `{…header, data:[{time:"YYYY-MM-DD", pe}]}` | daily | ✅ as above (header also has `freq`: daily | monthly) | keyless, server |
| `/data/analysis/us-stocks.json` `{updated, rows:[{s, n, sector, moat, p, ps, iv, mc, pe, pb, roe, roa, nm, gm, dy, de, rg, pg, fcf3, dcfIn{base, g1, r, gT, netcash, shares?, method}}]}` | daily (fundamentals refreshed ≤ 500 companies/day, each ≤ 7 days old) | ✅ SEC EDGAR companyfacts for every US stock in the relay catalog (~2,450 companies; 20-F/40-F, funds, SPACs skipped) + Nasdaq last sale / relay quotes. `server/lib/hubdata/us-stocks.mjs` | keyless, `SEC_USER_AGENT` optional |
| `/data/analysis/us-index.json` `{updated, rows:[{s, n, sector, p, iv, mc, pe}]}` (reduced index, used when the full file is missing; no moat filter) | daily | ✅ same job | keyless |
| `/data/analysis/us/<SYM>.json` `{s, n, desc, years[4], series{rev, ni, fcf, capex, equity, buyback, gm, om, nm, roe}}` (stock page cards; fetched with 2 retries 2.5 s apart, never on 404) | weekly per company | ✅ same job | keyless |
| `/data/analysis/macro.json` `{series:[{name, vi, en, value, date, source, for:[slugs]}]}` | daily | ✅ FRED CSV, 13 series. `server/lib/hubdata/macro.mjs` | keyless, server |
| `/data/analysis/outlook/<vn|us|gold|usd|oil|crypto>.json` `{verdict, state, horizon, prob, confidence, score, headline, summary, why[], wrong_if[], sectors[], changes, factors[], history[], ai?}` + `outlook/index.json` | 08:00 + 15:30 ICT + after high-impact US releases | ✅ rule engine `server/lib/outlook/engine.mjs`, job `server/lib/hubdata/outlook.mjs`; optional AI headline/summary (`ANTHROPIC_API_KEY`) | keyless (AI optional), server |
| `/data/analysis/crypto.json` `{rows:[{s, n, slug, cat, p, mc, rev, tvl, pe, ry, moat}]}` (M$) | hourly | ✅ DefiLlama + CoinGecko, the page's own formulas. `server/lib/hubdata/crypto.mjs` | keyless |
| `/data/analysis/vn-stocks.json` `[{s, n, ex, ind, moat, p, iv, mc, pe, pb, ps, ev, roe, roic, roa, nm, dy, yd, vol, de, rg, pg, fcf}]` | daily after 16:00 ICT | ✅ VNDirect finfo statements (all ~1,500 HOSE/HNX/UPCOM stocks, nightly batch ≤ 1 req/s, each ≤ 7 days old) + our ratios/DCF. `server/lib/hubdata/vn-fundamentals.mjs` | public, unofficial (check ToS) |
| `/data/analysis/vn-prices.json` `{updated_at, prices:{SYM: p}}` | 90 s in VN hours (30 min outside) | ✅ VNDirect finfo bulk stock_prices (one call). `server/lib/hubdata/vn-prices.mjs` | public, unofficial |
| `/data/analysis/vn-tick.json` `{t, prices:{SYM: p_in_thousands}}` | 15 s, Mon–Fri 09:00–15:05 ICT | ✅ same bulk call | public, unofficial |
| `/data/analysis/vn/<SYM>.json` `{s, n, ex, ind, profile, p, ref, vol, hi, lo, price_ts, years[15], partial, series{rev, np, eps, fcf, mc, gm, icr, roe, roic, eq, sh, de, payout, dy, dso, dio, cr, at}, iv, dcfIn{base, g1, r, gT, netcash, shares, method}, ratios{years, rows[[key, …]]}}` (VN ticker page `a_v=ticker-<SYM>`) | nightly per symbol | ✅ VNDirect finfo statements (15 years) + our ratios, profile sentence and DCF | public, unofficial (check ToS) |
| `/data/analysis/vn-ohlc/<SYM>.json` `{bars:[[t, o, h, l, c, v]]}` 5 years | daily after 15:30 ICT | ✅ bulk day bar appended + 5-year backfill via the relay (150 symbols/run) | public, unofficial |
| `/data/analysis/vn-news/<SYM>.json` `{items:[{title, url, source, ts, preview}]}` | 30 min, round-robin | ✅ VNDirect finfo news/disclosures (titles + links; preview only for issuer disclosures) | public, unofficial |
| ✅ `/data/news/feed.json` `{items:[{title, url, source, ts, tier, topic}], updated}` | 10 min | 118 RSS/Atom feeds from 65 outlets, VN (VnExpress, CafeF, Tuổi Trẻ, Thanh Niên, Dân trí, VietNamNet, Znews, VOV, VTV, VietnamPlus, ĐTCK, Thời báo Tài chính, VietnamBiz, Vietstock, VnEconomy) + international (CNBC, WSJ, Bloomberg, FT, NYT, Economist, BBC, Guardian, Fortune, Forbes, Business Insider, Nasdaq, Seeking Alpha, OilPrice, SCMP, Straits Times, CNA, Al Jazeera, 7 crypto outlets, Fed, SEC, CFTC, BEA, ECB, BoE, BoJ, BoC, BIS, Project Syndicate, VoxEU) + 16 YouTube channels; titles + links only, topics by the page's `topicOf`; ≤ 1200 items, 7 days, ≤ 60 per source+tier (`FEEDS` in `hub-news.mjs`) | keyless, LIVE 2026-12-03 |
| ✅ `/data/news/earnings.json` `{events:[{ts, title, eps_forecast, eps_last, session, mcap}], updated}` | 15 min | Nasdaq earnings calendar, today + 6 days (browser-like headers); ts = 08:00 / 16:00 / 12:00 ET | keyless, LIVE |
| `/data/news/vn-events.json` `{events:[{ts, title, note}]}` | hourly | ✅ VNDirect finfo corporate actions (−7 to +60 days), our own notes | public, unofficial |
| ✅ `/data/news/kalshi.json` `{markets:[{question, category, outcomes:[{label, p, d}], vol24, end, url, key?}], updated}` | 2 min | Kalshi public search (trending, no sports; top 60 by 24 h volume), fallback trade-api v2 events; `p` in %, `d` in points | keyless, LIVE |
| `/data/news/picks.json` `{items:[{title, url, source, tag, note}]}` | manual | editors | no AI |
| ✅ `/data/bds/summary.json`, `districts.json`, `trend/regions.json`, `trend/<vn\|province>.json`, `province/<slug>.json` (shapes in `server/integrations/hub-bds.mjs`; districts = the pre-7/2025 ones grouped under the 34 provinces; province text generated from the numbers) | nightly 02:30 ICT, monthly points | Cho Tot Nhà public listing API (sale + rent asking prices, aggregates only: median, P10–P90, count per district × type × month; ≤ 1 req/s, bounded pages; private SQLite `bds.db`). Job `bds` in `hub-jobs.mjs` | keyless, public data (check ToS), LIVE 2026-12-03 |
| ✅ `/data/bds/district/<slug>.json` `{tags, sections[{title, body}], as_of, as_of_alt, series[{cat, points[[date, median, p10, p90, n]]}], series_alt[{cat, points[[date, average]]}]}` (district chart: quarterly resample, dashed second source; our own description text generated from the numbers) | nightly, monthly points | main: Cho Tot Nhà as above; dashed: Mogi.vn district price reference (`/MarketPrice/GetHousePriceSummary_ByDistrict`, weekly; previous month from its % change) | keyless, public data (check ToS), LIVE 2026-12-03 |

Out of scope by default (AI text): macro verdicts, "market focus" digest (replaced by a deterministic top-clusters card),
AI reading picks, article summaries, moat analysis (moat column shows "—").

## Signal + Market Structure (module `signal-structure`) — HUB-signal-structure-1…85

Owner files: `assets/js/pages/hub-signal.js`, `hub-structure.js`, `assets/css/pages/hub-signal.css`, `hub-structure.css`,
parity `devtools/parity-hub-signal-structure.cjs` (65 vectors + browser checks with deterministic fixtures for every
public API). Stub: `server/integrations/hub-market.mjs`. Keys: `docs/KEYS.md` "Chart hub Signal / Market Structure data".
Ledger: `docs/research/rea/turtle-hub/signal-structure/LEDGER.md` + `DATA.md`.

### Client behaviour already shipped (no backend)

- **URL state** (kept per tab by the shell): Signal `sig` (`all` = board, or an asset slug such as `btc`, `gold`, `eth`);
  Market Structure `ms` (BTC | ETH | SOL | SPY | QQQ | GLD | SLV | USO), `mtf` (1m…1d), `mlayers`.
- **Per-device keys** (ctx.store): `bc_hub_signal_{watchlist, last, whale-thr, layout-sidebar-w, panel-h-px, spark-range}`,
  `bc_hub_structure_{sym, tf, layers, axis,
  showlv, showvpvr, showwh, whdays, cvddiv, fplens, deltavol, liqmin, tapemin_<SYM>, imbmin_<SYM>, gexhist_<SYM>}`;
  sessionStorage keeps the board's expanded tables and sort.
- **Browser, keyless (CORS open):** Hyperliquid info + WS (candles, live prices, trades, HIP-3 proxies for gold, silver,
  oil, S&P 500, Nasdaq 100, Nikkei), Binance spot + futures (klines with taker volume, aggTrade, forceOrder, depth,
  openInterestHist, account and top-trader long/short ratios, funding), Bybit v5 (trades, liquidations, ratios, funding),
  OKX (trades, liquidation orders, funding), Coinbase book + matches, Deribit `get_book_summary_by_currency` (options),
  alternative.me Fear & Greed.
- Our own engines run client-side (the same UMD cores `BCHubSigCore` / `BCHubMsCore` load in Node for the server):
  signal engine `bct-sar-v1` (24-bar breakout, stop-and-reverse, 2×ATR(14) initial stop, 3×ATR trailing), per-TF regime
  and confluence label, open PnL + R, history pairing, Black-Scholes GEX snapshot (net/call/put GEX, flip, max pain,
  ±1σ/±2σ, HVL, 12 levels, touch %), liquidation-zone model on open-interest history, level behaviour, footprint lenses,
  CVD divergence, money-ladder sliders, regime strip and verdict, rule-based macro badge (no LLM). GEX history is
  recorded in localStorage while the page is open.
- Layers that need history (Big Tape, footprint, realized liquidations, CVD, liquidity heatmap) read the server files below and add
  live trades from the page's own sockets on top. History starts the day the server began recording; the page says so.
- **Market Structure v2 modules** (loaded by `hub-structure.js`, each registers `window.BCMs.<name> = {core, create(env)}`; one that fails
  to load only hides its button): `hub-ms-kit.js` (settings panel, modal, colour ramps), `hub-ms-footprint.js`, `hub-ms-heat.js`
  (liquidity heatmap), `hub-ms-liqmap.js` (liquidation map window + chart layer), `hub-ms-tape.js` (full Big Tape window). Settings are
  stored under `bc_hub_structure_{fp2_*, heat_*, lmap_*, tape2_*}`.

### Static JSON our server writes (missing file → client path or honest empty state, never invented numbers)

| File | Cadence | Source | Kind |
|---|---|---|---|
| ✅ `/data/hub/signals/bundle.json` `{u, engine, coins:{<slug>:{g:[{t,s,p,x}], n, ne, nt, ns, nb, rh, rf, rd, c, p, prevClose, sp:{7,30,365}, bars?}}}` | 15 min, on the boundary + 20 s | our engine (`hub-signal.js` core loaded in Node): the 10 board perps on Hyperliquid 1h ×1500 + 1d ×400, and VN30F1M on VNDirect 1h/1d through `/api/market` (its row also carries 500 hourly candles for the asset page) | keyless, LIVE 2026-12-03 |
| ✅ `/data/hub/signals/spot.json` `{u, engine, order:[BASE], rows:{<BASE>:{g (last 6), n, ne, nt, ns, nb, rd, rw, p, sp}}}` | hourly | same engine (look 20) on Binance spot D1/W1, top 324 USDT pairs by volume | keyless, LIVE |
| ✅ `/data/hub/signals/vn.json`, `us.json` `{u, engine, total, order:[SYM by 20-day traded value], rows:{SYM:{…spot row, nm, lq, at}}, skip}` | batched: one chunk every 15 min (VN 200, US 300 codes), each row refreshed once a day after the close (VN 15:30–23:30 ICT, US 04:15–12:00 ICT) | same engine D1/W1 on `/api/market` bars for EVERY catalog code: VN all HOSE/HNX/UPCOM (~1 550), US the whole list (~2 700 stocks + ETFs); streamed per symbol, RSS peak logged per run | keyless (VNDirect / Yahoo via our relay), LIVE |
| ✅ `/data/hub/tape/<coin>/recent.json`, `cvd/<coin>.json` (btc, eth, sol, spy, qqq, gld, slv, uso), `liq/<coin>/<day>.json` (btc, eth, sol) | continuous (flush 30 s), liq 30-day retention | collector `server/integrations/hub-collector.mjs` (ETF symbols also take Binance / Bybit / OKX trades of XAU, XAG, CL, SPY, QQQ perps; SPY / QQQ converted with a live median ratio per venue): Binance futures `/market` aggTrade + forceOrder, Bybit publicTrade + allLiquidation, OKX trades + liquidation-orders, Hyperliquid trades (BTC/ETH/SOL + HIP-3 xyz:SP500/XYZ100/GOLD/SILVER/CL for SPY/QQQ/GLD/SLV/USO; no public HL liquidation stream) | keyless, LIVE |
| ✅ `/data/hub/fp/<sym>/<YYYY-MM-DD>.json` `{u, tf:300, step, bars:[[t, k0, [buy…], [sell…]]]}` and `fp/<sym>/m1.json` (same, `tf:60`, rolling 12 h) for the 8 symbols | ≤ 90 s, only when changed; 14 days | collector: every taker trade by (5-min / 1-min bar, price bucket `[(k0+i)*step, (k0+i+1)*step)`), base units; a print more than 5% off the last accepted price is left out | keyless; history starts when the collector starts |
| ✅ `/data/hub/depth/<sym>/<YYYY-MM-DD>.json` `{u, tf:300, step, venues:{perp, spot}, cols:[[t, mid, perp, spot]]}` and `depth/<sym>/live.json` `{…, tf:60, col}` (perp / spot = `null` or `[k0, [thousand USD…]]`) | 1 snapshot / min, 5-min averages, 14 days | `hub-depth.mjs`: Hyperliquid l2Book, Binance futures + spot depth, OKX books-full, Coinbase level 2, within ±6 % of mid. `venues` carries each venue's reach: the middle of a column is heavier partly because more venues publish there | keyless |
| ✅ `/data/hub/liqmap/<sym>.json` `{u, sym, px, step, band, hl:{u, wallets, positions, long_usd, short_usd, oi_usd, cover}, gmx, bins:[[k, side, l5, l10, l20, lhi, gmx, nhl, ngmx]]}` | 2 min; a full wallet scan takes 1–2 h after an API restart (nothing is written below 3 % coverage) | `hub-liqmap.mjs`: liquidation prices of REAL open positions: Hyperliquid leaderboard wallets + wallets seen in the public trade feed → `clearinghouseState`; GMX v2 squid. `cover` = share of the coin's Hyperliquid open interest that was read (always shown) | keyless |
| ✅ `/data/hub/gex/<sym>/today.json` + `gex/<sym>/<YYYY-MM-DD>.json` (btc, eth, sol, spy, qqq, gld, slv, uso) | 2 min crypto / 10 min ETFs (history rows ≥ 170 s apart, 30 days) | `gexSnapshot` (same core) on Deribit book summaries (crypto) and Yahoo Finance delayed option chains, expiries ≤ 45 days, real 16:00 New York expiry (ETFs; CBOE's CDN is Cloudflare-blocked from the VPS) | keyless, LIVE |
| ✅ `/data/hub/positioning/grid.json` (keys BTC, ETH, SOL, HYPE, xyz:GOLD, xyz:SILVER, xyz:CL, xyz:SP500, xyz:XYZ100, xyz:JP225) | 60 s | Binance/Bybit ratios, Binance/Bybit/OKX/Hyperliquid funding, alternative.me F&G (same averaging as the page) + `cot` | keyless, LIVE |
| ✅ `/data/hub/positioning/cot/<SYM>.json` (BTC, ETH, SOL, GOLD, SILVER, WTI, SP500, US100, JP225) `{date, net, oi, index, z, state, lean, rows:[[date, net, oi]]}` | every 12 h (CFTC publishes Fridays) | CFTC legacy futures-only archive `www.cftc.gov/files/dea/history/deacot<year>.zip` (publicreporting.cftc.gov answers 403 to the VPS); non-commercial net, 52-week index + z | keyless, LIVE. OANDA book: key, not built |
| ✅ `/data/hub/macro/state.json` `{u, state, confidence, votes:{spx, btc, gold, usd, fng, dgs10, vix}, inputs}` | hourly | the page's 5 votes (Hyperliquid daily regimes S&P 500, BTC, gold, EURUSD + F&G) + FRED DGS10 (20-day change ±0.25 pt) and VIXCLS (≤ 15 / ≥ 22); `macroRegime` | keyless, LIVE |
| ✅ `/data/hub/flow/<coin>.json` `{u, step, window_h, rows:[{price, buy, sell}], hours:[[hourSec, [[bucket, buy, sell]]]]}` (8 coins; HIP-3 prices for the ETFs) | ≤ 2 min | collector: every taker trade by (UTC hour, price bucket), 7 days; the GEX jobs merge it into `netdollar` / `nd_bucket` / `hvl` of `gex/<sym>/today.json` (crypto 7 d, ETFs 24 h ÷ divisor) | keyless |
| ✅ `/data/hub/liqagg/<coin>.json` `{u, interval: 900, bars:[[t, longUsd, shortUsd]]}` (btc, eth, sol) | flush 30 s | collector force orders summed per 15 min, 14 days (LiqVol histogram) | keyless |

Market Structure numbers follow the reference conventions fitted on 2026-12-04 (GEX model v2 `BCHubMsCore.gexModel`, positioning venues, COT TFF/Disaggregated 152-week reading, ETF live re-pricing every 60 s by `hub_gex_etf_live`): `docs/research/rea/turtle-hub/signal-structure/GAP-structure-2026-12-04.md` §Numbers.

Exact shapes: `SHAPES` in `server/integrations/hub-market.mjs`. Signal-flip push alerts also need `hub-push.mjs`.

Runtime: `server/lib/hub-runtime.mjs` (scheduler, atomic 0644 writes, retries, last good file kept) started by `Jobs.start()`
through `server/integrations/hub-jobs.mjs`; root `HUB_DATA_DIR` (default `/var/lib/backcomtrader/data`), `HUB_DATA=off` /
`HUB_COLLECTOR=off` switches; nginx block `# BCT-DATA`. The browser reads every file through `BCHubMarket.srv()` and keeps
its client path when a file is missing or stale (bundle > 16 min, grid > 3 min, GEX > 6 min, macro > 2 h, tape > 15 min).

### Board list API ✅ (`server/lib/hub-lists.mjs`, `server/routes/hub-lists.mjs`, owner 2026-12-04 "Signal tab is laggy")

The Signal board's spot / VN / US tables no longer download `signals/{spot,vn,us}.json` (0.5 / 1.4 / 2.9 MB). The API
keeps a compact in-memory index of each file (rebuilt when its mtime changes, checked at most every 5 s) and serves one
page at a time. Signed-in accounts can read the Signal endpoints and fallback files. Guests receive 401.

| Method | Path | Query | Response `data` |
|---|---|---|---|
| GET | `/api/hub/list/:board` (`signal-spot`, `signal-vn`, `signal-us`) | `page` (1…), `size` (1…200, default 50), `sort` (`rank` default · `sym` `side` `price` `entry` `stop` `pnl` `lastr` `rd` `rw` `label`), `dir` (`asc`/`desc`), `q` (≤ 64 chars, symbol or name), `side` (`long,flat`), `cf` (`uptrend,downtrend,sideways,neutral`), `rd` / `rw` (`-1,0,1,2`), `syms` (≤ 500, watchlist), `range` (`7`/`30`/`365` sparkline) | `{board, u, engine, all, total, page, size, pages, sort, dir, range, cols, rows: [[s, nm, n, p, ne, ns, x, lr, rd, rw, sp]], facets: {side, cf, rd, rw}}` — `sp` scaled to 0…100 ints; a facet ignores its own filter |
| GET | `/api/hub/list/:board/item/:sym` | – | `{board, u, engine, sym, row}` (the file row: signal history, sparklines) |
| GET | `/api/hub/list/:board/names` | – | `{board, u, rows: [[sym, name]]}` in board order (watchlist picker) |

Unknown / repeated / out-of-range parameters → 400 (`no-store`); unknown board or symbol, or a board file not written
yet → 404. Signal responses use `Cache-Control: private, no-store`. Successful board responses carry an `ETag`
and are compressed when the client accepts gzip.
240 requests/min per IP. Tests: `server/test/hub-lists.test.mjs`.
