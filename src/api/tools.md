# /tools API contract (for the future same-origin backend)

Owner: T4-tools. Source of truth: backcom.io as observed 2026-12-01 (docs/research/rea/tools/endpoints.json, LEDGER.md A1, items 8, 18–20,
56–58, 61). Every backcom.io endpoint below sends **no** `Access-Control-Allow-Origin`, so the static rebuild cannot call backcom.io from
the browser. The page JS already calls these routes as **same-origin relative URLs**, exactly as the source does. A backend mounted on the
same origin (Node + Hono/Express, docs/DECISIONS.md "Dynamic site") only has to implement this contract; no page code changes.

Until that backend exists, each client has an offline fallback (listed per endpoint). Nothing in the fallback invents data.

| Route | Method | Used by | Offline fallback (static host) |
|---|---|---|---|
| `/data/econ/calendar.json` (+ `<yyyy-mm>.json`, `econcal.<lang>.json`) | GET (static, nginx) | economic calendar, /tools "Market right now", chart macro band, hub News, hub alerts | small build-time fallback `/{lang}/tools/economic-calendar/econcal.json` |
| `/api/account-check` | POST | account checker | `chua-kiem` result card with the support chat channels |
| `https://api.alternative.me/fng/` | GET | fear & greed (third party, CORS `*`, called directly) | build-time snapshot re-rendered with its stale notice |

---

## 1. Live economic calendar: `/data/econ/*` (static JSON written by the API's data job)

The `/api/econcal` routes of the source are **not** implemented: the calendar is a set of static files refreshed by
`server/integrations/hub-econ.mjs` (HubData job `econ_calendar`) and served by nginx at `https://backcomtrader.vn/data/econ/`
(`Cache-Control: public, max-age=30`). Sources and terms: docs/DECISIONS.md "Economic calendar: live sources".

Cadence: every 5 min; every 1 min while a high-impact event without its actual is within ±15 min; every 15 s within ±5 min of it
(Nasdaq only, one date, no retries; a 15-s run that brings nothing new rewrites `live.json` only, the full set at most once a minute).
A Nasdaq 429 pauses Nasdaq with an exponential back-off (15 s · 2^n, ≤ 10 min). Forex Factory this week ≤ 1 per 10 min (conditional
GET), next week ≤ 1 per hour; Nasdaq today + yesterday (US Eastern) per run, older days once (≤ 4 per run, ≤ 190 days back).
History: every event is kept in a private SQLite file (`/var/lib/backcomtrader/econ.db`), actuals included, so past weeks stay
browsable through the month files; every raw Nasdaq row is kept too (table `nq`) for the per-series history.
Countries: Forex Factory rows carry a currency (EUR → `eu`, or `de fr it es` when the title names the country); Nasdaq rows carry a
country, mapped by `server/lib/econ-class.mjs` COUNTRIES (52 countries in 4 regions + "Global"; unknown names are skipped). A country only has
events when a source lists releases for it (Nasdaq: the majors plus e.g. India, Brazil, South Korea, South Africa, Russia, Hong Kong…).

### 1.1 `GET /data/econ/calendar.json` (Monday of last week → Sunday of next week, UTC dates)
```json
{ "v": 1, "generated": "2026-12-03T10:05:23.870Z", "snapshotAt": "2026-12-03T10:05:23.870Z",
  "sources": { "ff": { "at": 1796291723871, "ok": true }, "nasdaq": { "at": 1796292323870, "ok": true } },
  "from": "2026-11-23", "to": "2026-12-13", "months": ["2026-11", "2026-12"],
  "events": [ { "id": "f1x2y3z", "time": "2026-12-02T00:30:00.000Z", "currency": "AUD", "country": "au", "impact": "high",
                "title": "GDP q/q", "title_vi": "Tổng sản phẩm quốc nội (GDP) (quý)", "actual": "0.3%", "forecast": "0.5%",
                "previous": "0.4%", "revised": "", "unit": "%", "better": "worse", "src": "ff+nasdaq",
                "released": "2026-12-02T01:10:00.000Z", "category": "activity", "info": "gdp", "freq": "q", "org": "ABS",
                "sk": "s1ab2cd" } ] }
```
| Field | Rule |
|---|---|
| `id` | stable per event: `f…` schedule (Forex Factory) event, `n…` Nasdaq-only event |
| `time` | UTC ISO; `allDay: true` / `tentative: true` when the feed gives no clock time (time = 00:00 UTC of that date) |
| `currency` | ISO code (`USD EUR GBP JPY AUD NZD CAD CHF CNY` from Forex Factory, any other from Nasdaq, e.g. `INR BRL KRW ZAR`) or `ALL` (OPEC etc.) |
| `country` | key of `server/lib/econ-class.mjs` COUNTRIES (`us eu de fr it es gb jp au nz ca ch cn in kr br za ru hk … world`); flag `/assets/img/tools/flags/<key>.svg` (us/gb/au/ca/ch/in/hk use `<key>.country.svg`) |
| `impact` | `low` | `med` | `high` | `hol` (bank holiday); Nasdaq-only events of the majors are `low` inside the schedule weeks; other countries and older days are guessed from the title (never `high` outside the majors); Nasdaq holiday titles are `hol` |
| `title_vi` | deterministic dictionary (`server/lib/econ-vi.mjs`), equals `title` when the name is unknown |
| `actual`, `forecast`, `previous` | display strings as published, `""` when unknown |
| `revised` | a later, different "previous" from the schedule feed |
| `unit` | `%`, `K`, `M`, `B`, `T` or `""` |
| `better` | `better` | `worse` | `same` vs forecast (else vs previous), by the direction table `direction()` in `server/lib/econ-class.mjs`, currency-impact convention ("better" = good for that currency): higher is better for growth, jobs, wages, balances, inflation (CPI, HICP, PPI, PCE, deflators, import/ISM prices, inflation expectations) and policy rates; lower is better for jobless measures, deficits and debt; `null` for speeches, auctions, inventories, reserves… The page shows "Xanh: tốt cho đồng tiền · Đỏ: xấu cho đồng tiền" above the list. |
| `released` | when our job first saw the actual (drives "just released") |
| `category` | `employment` `activity` `inflation` `credit` `cb` (central banks) `confidence` `balance` `bonds` `other`, from the title (`category()`, ordered keyword table, tested) |
| `speech` | `true` for speeches / testimonies ("Phát biểu" toggle) |
| `info`, `freq`, `org` | description key (texts VI + EN in `server/lib/econ-info.mjs`), frequency `w m q mt x`, publisher ("BLS", "Eurostat", "HCOB / S&P Global"…); omitted when unknown |
| `sk` | series key (currency + country + title) into `history.json` |

### 1.2 `GET /data/econ/<yyyy-mm>.json` and `/data/econ/index.json`
`{ v, month, generated, events: [Event] }` for every month we hold (UTC month of `time`); `index.json` = `{ v, generated, months: [{ month, count }] }`.
The page loads month files only for a range outside `calendar.json` ("Tháng này", custom).

### 1.2b `GET /data/econ/live.json` and `/data/econ/history.json`
`live.json` = `{ v, generated, snapshotAt, hot: { id, time, fast } | null, events: [Event] }` with the events of now − 3 h … now + 6 h,
rewritten on every run (every 15 s around a high-impact release). The page polls it every 12 s from 5 min before to 10 min after a
high-impact release that still waits for its actual, and merges it into `calendar.json` by `id`.
`history.json` = `{ v, generated, series: { <sk>: { h: [[time, actual, forecast, previous], …] newest first (≤ 8), n: next release time | null } } }`
for the series of `calendar.json` (written on normal runs). Releases come from our own events with the same currency + country +
title, then older raw Nasdaq rows of the same title tokens followed backwards by value (Nasdaq lists m/m and y/y twins under one name;
the row whose actual equals the "previous" being followed wins). History starts with what the server has stored (backfill ≤ 190 days).

### 1.3 Legacy shape `GET /data/econ/econcal.<vi|en>.json` (same as the old build-time snapshot)
Read by `server/lib/hub-alerts.mjs` (from disk), the chart macro band (`assets/js/pages/chart-layers.js`), hub News "Lịch"
(`hub-news.js`) and the /tools "Market right now" tile (`tools-hub.js`):
`{ snapshotAt, source: "live", updatedAtLabel, data: { from, to, days: [{ key, high, rows: [{ iso, time, cur, flag, imp: low|medium|high,
name, titleEn, actual, forecast, previous, trend?, past }] }] } }` — VI groups by Vietnam date (`iso` +07:00, `name` = VI title), EN by UTC
date (`iso` +00:00). Missing values are `"—"`. Each client falls back to the build-time copy at
`/{lang}/tools/economic-calendar/econcal.json` (same shape, made from `src/data/tools/econcal-fallback.json`).

### 1.4 Page (assets/js/pages/tools-econcal.js)
Loads `calendar.json` with `cache: no-cache` on open and every 60 s while the tab is visible (at once when it comes back), and
`live.json` every 12 s around high-impact releases (status line "Đang cập nhật nhanh"); a row whose actual arrives flashes and keeps a
"Vừa công bố" tag for 10 min. The server-rendered list and the embedded fallback show until it arrives. Views: yesterday / today /
tomorrow / this week / next week / this month / custom (≤ 62 days). Quick row: search (VI + EN names, country names, category;
accent-insensitive), importance chips, currency chips (majors + "Khác"), "Bộ lọc" button with the number of active filters. Filter
panel (right drawer, bottom sheet ≤ 700 px): countries by region with flags (search, select all / clear), importance 1/2/3 checkboxes,
the 9 categories, show economic events / holidays / speeches, time zone (≈ 40 IANA zones labelled with their live GMT offset and
cities, default GMT+7 Hà Nội, + the device zone) and "Giờ còn lại" (time column becomes "còn 1 giờ 12 phút"); "Áp dụng" applies,
"Mặc định" restores the defaults. Choices persist in `localStorage.bc_econcal_v3` (v2 choices are migrated). Rows: time, country (flag +
name + currency), 1–3 importance bars, event + category tag, actual (green/red by `better`), forecast, previous; holidays are grey rows
"Ngày lễ · Thị trường X nghỉ". Clicking a row opens its detail drawer: what it measures, country, currency, category, importance,
frequency, publisher, data source, next release, the last 6 releases (table + sparkline) from `history.json`.

## 2. /tools "Market right now" tile
Reads `/data/econ/econcal.<lang>.json` (fallback: the static copy), picks the first row with `imp === "high"` in the next 7 days;
EN shows `titleEn || name`, VI shows `name`. Nothing found → the "none" copy; both files fail → the error copy.

## 3. `POST /api/account-check`

### Request
Headers `Content-Type: application/json`, `Accept: application/json`; fetch options `cache: "no-store"`, `credentials: "same-origin"`,
an `AbortController` signal (switching broker or tab aborts it).
```json
{ "broker": "xm", "value": "12345", "captchaToken": "<Cloudflare Turnstile token, omitted when empty>", "locale": "en" }
```
Poll request (state `dong-bo`): `{ "broker": "xm", "value": "12345", "pollToken": "<from the previous response>", "locale": "en" }`.

- `broker`: exness, xm, vantage, hfm (forex, automatic) and okx, bybit, binance, bingx, mexc, kucoin, bitget, gate-io (crypto, automatic).
  Manual brokers (icmarkets, ecmarkets, vtmarkets, ultima, tickmill, tmgm, bitunix) never call the API.
- `value`: trimmed; non-email values have `[\s-]+` removed. The client already validated it (email `^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$`,
  xm `^\d{5,12}$`, hfm `^\d{4,12}$`, uid `^\d{4,20}$`); the server must validate again.
- Captcha: Turnstile site key `0x4AAAAAAFAKhh_A8abAiUK5`, action `account_check` (bound to backcom.io; a new domain needs its own key).

### Responses
| Status | Body | UI |
|---|---|---|
| 200 | `{"success":true,"data":{"state":"da-ve\|chua-ve\|dong-bo\|chua-kiem","reason":"left_ib\|busy\|no_api\|upstream_error\|null","masked":"tes•••@example.com","checkedAt":"ISO","remaining":4,"limit":5,"pollToken":"(dong-bo only)","retryAfterSec":10}}` | result card for the state |
| 422 | `{"success":false,"message":"Yêu cầu chưa hợp lệ.","error":"invalid_input","errors":{"value":["invalid_email\|invalid_account\|invalid_wallet\|invalid_uid"]},"data":null}` | inline field error |
| 422 | `{…,"errors":{"captcha":["failed"]},"data":null}` | status error `captcha` (widget resets) |
| 429 | `{"data":{"limit":5}}` + `Retry-After: <seconds or HTTP date>` | `het-luot` (limit default 5, wait default 86400 s) |
| ≥ 500 | any | status error `network` |
| other / `success !== true` / unknown state | any | status error `generic` |
| GET | 405 | (not used by the client) |

Client clamps: `retryAfterSec` 3..60 (default 10), `masked` ≤ 254 chars, `checkedAt` ≤ 40, `pollToken` ≤ 2048. `dong-bo` without a
`pollToken` is treated as `chua-kiem` / `upstream_error`. Polling re-POSTs after `retryAfterSec` and stops after 360 s total with
`chua-kiem` / `upstream_error`; a network error retries, any other error stops. Response headers observed: `cache-control: no-store`,
`x-robots-tag: noindex, nofollow`.

### Offline fallback (no backend)
A `404` or `405` from the route means no backend is mounted. The client then shows the `chua-kiem` card (reason `upstream_error`, masked
value computed locally) with the support channels: VI `/vi/go/telegram`, `/vi/go/zalo`; EN `/en/go/whatsapp`, `mailto:support%40backcom.io`.
It never shows a guessed "under / not under Backcom.io" verdict.

## 4. Fear & greed: `GET https://api.alternative.me/fng/?limit=31` (third party)
- alternative.me sends `Access-Control-Allow-Origin: *` (checked 2026-12-01), so the browser calls it directly; no backend route is needed.
- Response: `{"name":"Fear and Greed Index","data":[{"value":"12","value_classification":"Extreme Fear","timestamp":"1796083200","time_until_update":"73404"}, …]}`,
  newest first. Now = `data[0]`, yesterday = `data[1]`, 7 days = `data[7]`, 30 days = `data[30]`, chart = `data[29..0]`.
- Fallback: the page embeds the build-time snapshot (`src/data/tools/feargreed.json`) and re-renders it when the fetch fails; its
  stale notice shows when the newest reading is older than today (UTC). An empty `data` array shows the source's `empty` copy.
- If the backend later proxies it (the source renders it server-side, revalidating hourly), keep the same JSON shape.
