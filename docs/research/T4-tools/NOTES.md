# T4-tools — reverse-engineering notes

Source: backcom.io (Next.js 16 / Turbopack, Tailwind v4). Captured 2026-12-01. Raw material in this folder:
`src/*.html` (rendered pages), `rsc/*.txt` (decoded RSC flight payloads), `chunks/*.js` (client chunks),
`css/` (production CSS + extracted `bct.css`, `fx.css`), `styles/` (inline `<style>` blocks of the tools),
`messages-{vi,en}.json` (next-intl `tools.*` messages), `shots/` (source screenshots 1440 / 390).

## Route map (source -> local, all VI + EN)
| source | local module | client JS |
|---|---|---|
| /vi/tools, /en/tools | src/pages/tools/hub.mjs | tools-fxcore.js + tools-hub.js |
| /{vi,en}/tools/candlestick-patterns | candlestick.mjs | tools-candlestick.js |
| /vi/tools/chi-so-so-hai-tham-lam, /en/tools/fear-greed-index | feargreed.mjs | tools-feargreed.js |
| /{vi,en}/tools/economic-calendar | econcal.mjs (+ `/…/economic-calendar/econcal.json` snapshot route) | tools-econcal.js |
| /vi/tools/gio-giao-dich-forex, /en/tools/forex-market-hours | sessions.mjs | tools-fxcore.js + tools-sessions.js |
| /vi/tools/kiem-tra-tai-khoan, /en/tools/account-checker | account.mjs | tools-account.js |
| /{vi,en}/tools/position-size-calculator | lotsize.mjs | tools-lotsize.js |
Shared page frame (breadcrumb, header, guide steps, inline TOC, article, FAQ, aside with App card / More tools / sticky TOC)
in `src/pages/tools/_shared.mjs`. Long-form content is extracted verbatim by `devtools/T4-extract.cjs` (+ `T4-extract-hub.cjs`)
into `src/data/tools/pages/{lang}.{tool}.json`; images rewritten to `assets/img/tools/{guide,hub,brokers,flags}/`.

## Chunks -> features
- `01s_ftm1zq2ka.js` module 77942: economic calendar. `58552`: TocSpy (IntersectionObserver rootMargin `-15% 0px -70% 0px`, `a[data-tocl].is-on`).
- `1etg_-xy7zskn.js`: 42858 candlestick explorer, 77036 lot-size calculator, 55127 forex-sessions board, 99967 session engine.
- `1bangrg_5utqw.js` 59594: account checker (dictionaries vi/en/ko, broker list, Turnstile, request/response, polling).
- `0y1k4mom19wkh.js` 42984: hub "Market right now" card.
- Fear & Greed has no client component: fully server-rendered from alternative.me (only a CSS needle animation).

## Formulas / logic (ported 1:1)
### Position size (77036)
Products: EURUSD/GBPUSD/AUDUSD/NZDUSD pip 1e-4 contract 1e5; USDJPY pip .01; USDCHF/USDCAD pip 1e-4; XAUUSD pip .1 contract 100.
`risk$ = balance × risk% / 100`; `dist = pips × pip` (or |entry − stop|); `pipValue = base==USD ? pip×contract/rate : pip×contract`;
`lossPerLot = dist/pip × pipValue`; `lots = floor(risk$/lossPerLot × 100)/100`. USD-base pairs need the current price
(USDJPY pre-filled 150.00). Warnings in priority: balance, risk, stopLoss, rate, belowMin (<0.01), riskHigh (>2%).
Tolerant parser accepts `10.000,5`, `10,000`, `1,5`. Defaults: XAUUSD, $10,000, 1%, 50 pip -> 0.20 lot · 20.00 oz.
### Forex sessions (99967 + 55127)
12 centres (Vietnam VI-only), local hours open/close (Sydney 7–16, Tokyo 9–18, London/NY 8–17…), DST via Intl time zone
maths (`zonedTs` double offset pass). Windows clipped to the interbank week 17:00 Sun → 17:00 Fri America/New_York.
Activity strip: 96 × 15-min slots, height = `6 + 94 × median EURUSD tick volume` (two hard-coded profiles, BST/GMT,
chosen by London offset), level = number of open majors. Overlaps merged per day. Ticks every second; timezone list
VI (12 zones) / EN (16 zones), viewer zone prepended; 24h toggle.
### Economic calendar (77942)
State: view week/day/range, week offset (bounds ±30 days around today), impact all/med+/high, currency (default **USD**).
Range clamps to 31 days. Day order: today & future ascending, past descending. VI shows Vietnam time as published;
EN converts with Intl to the viewer's zone (days grouped by UTC date, small date label when the local day differs).
Data endpoints: `GET /api/econcal?from&to&locale` and `/api/econcal/week.json` (route caps 31 days).
### Candlestick (42858)
53 cards (44 candles + 9 chart patterns) from the RSC `cards` prop -> `src/data/tools/candlestick.{lang}.json`.
Search: NFD accent-folding, alias table, stop-word fallback token matching. Example chart: CRC32(slug)-seeded LCG
(`s = (1103515245·s + 12345) & 0x7fffffff`, BigInt), 6 lead-in candles, the pattern scaled ×0.2, entry/SL beyond the
pattern range ±6 %+0.4, TP = 2R, 5 follow-through candles; chart patterns use the `path` + `lv` [entry, SL, TP] + neckline/trendlines.
Deep link `#nen-<slug>` opens the dialog.
### Fear & Greed
Source data: `https://api.alternative.me/fng/?limit=90` (newest first). Gauge: value v -> angle −90°+1.8v; arcs per band
with 0.8° gaps; bands 0–25/26–46/47–54/55–75/76–100 with gauge-1..5 colours and badge gradients
(#D93636→#A81E1E, #FFB84D→#F07E0A, #FFE680→#E3C21F, #B8F07A→#6FCF2B, #8DFF08→#08FFB5). Compare rows: data[0], [1], [7], [30].
30-day chart: y = 200 − 2v on a 1000×200 viewBox, Catmull-Rom (1/6) curve, zone washes, dots titled `date · value · label`.
Stale notice when the newest reading is > 48 h old.
### Account checker (59594)
`POST /api/account-check` JSON `{broker, value, captchaToken?, locale}`; poll with `{broker, value, pollToken, locale}`.
200 `{success:true,data:{state, masked, checkedAt, reason, remaining, limit, pollToken, retryAfterSec}}`,
states `da-ve | chua-ve | dong-bo | chua-kiem`, reasons `left_ib | busy | no_api | upstream_error`; 422 `errors.value` =
invalid_email/account/wallet/uid or `errors.captcha`; 429 (+ Retry-After) = `het-luot` (5 checks / 24 h); ≥500 = network.
`dong-bo` polls every retryAfterSec (3–60, default 10) for max 360 s, then falls back to `chua-kiem/upstream_error`.
Validation: email `^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$`, XM 5–12 digits, HFM 4–12, UID 4–20. Manual-mode brokers (IC Markets,
EC Markets, VT Markets, Ultima, Tickmill, TMGM, Bitunix) never call the API: a local `chua-kiem/no_api` result with a masked value.
Cloudflare Turnstile site key `0x4AAAAAAFAKhh_A8abAiUK5` (action `account_check`, interaction-only).

## Live data vs snapshots (CORS)
| feature | endpoint | CORS | local behaviour |
|---|---|---|---|
| Fear & Greed | api.alternative.me/fng | `Access-Control-Allow-Origin: *` | **live** from the browser (hourly refresh); SSR fallback = `src/data/tools/feargreed.json` |
| Economic calendar | backcom.io/api/econcal | none (same-origin only) | live only when served from backcom.io; otherwise `/{lang}/tools/economic-calendar/econcal.json` built from `src/data/tools/econcal.{lang}.json` (61 days, refresh with `node devtools/T4-snapshot.cjs`) |
| Hub next event | backcom.io/api/econcal/week.json | none | same snapshot |
| Account check | backcom.io/api/account-check (+ Turnstile) | none, key bound to backcom.io | real request logic; off backcom.io the POST fails and the source's own error message is shown |
| Hub top rebate | SSR prop `{ECMarkets, $38, XAUUSD}` | — | hard-coded snapshot |

## Deliberate changes
- Hub: added a "Trading Chart / Biểu Đồ Giao Dịch" card -> `/{lang}/tools/chart` (T6) in "Risk Management & Analysis",
  thumbnail `assets/img/tools/hub/trading-chart-768x432.svg` (made for this card); tool count 7 -> 8 in the eyebrow and first FAQ answer.
- One shared candlestick dialog instead of one hidden dialog per card (same behaviour, smaller DOM).
