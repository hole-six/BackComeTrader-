# /tools API contract (for the future same-origin backend)

Owner: T4-tools. Source of truth: backcom.io as observed 2026-12-01 (docs/research/rea/tools/endpoints.json, LEDGER.md A1, items 8, 18–20,
56–58, 61). Every backcom.io endpoint below sends **no** `Access-Control-Allow-Origin`, so the static rebuild cannot call backcom.io from
the browser. The page JS already calls these routes as **same-origin relative URLs**, exactly as the source does. A backend mounted on the
same origin (Node + Hono/Express, docs/DECISIONS.md "Dynamic site") only has to implement this contract; no page code changes.

Until that backend exists, each client has an offline fallback (listed per endpoint). Nothing in the fallback invents data.

| Route | Method | Used by | Offline fallback (static host) |
|---|---|---|---|
| `/api/econcal` | GET | economic calendar | build-time snapshot `/{lang}/tools/economic-calendar/econcal.json` |
| `/api/econcal/week.json` | GET | calendar (2nd endpoint), /tools "Market right now" | snapshot, then the source's error copy |
| `/api/account-check` | POST | account checker | `chua-kiem` result card with the support chat channels |
| `https://api.alternative.me/fng/` | GET | fear & greed (third party, CORS `*`, called directly) | build-time snapshot re-rendered with its stale notice |

---

## 1. `GET /api/econcal?from=YYYY-MM-DD&to=YYYY-MM-DD&locale=vi|en`

Second endpoint with the same contract: `GET /api/econcal/week.json?…` (same query, same response).

### Client rules (assets/js/pages/tools-econcal.js, port of module 77942)
- The page first loads `initial` (see §1.4). It calls the API **only** when the requested range is not inside `[initial.from, initial.to]`
  or `initial.failed` is true.
- Endpoints are tried in order `['/api/econcal', '/api/econcal/week.json']`, **starting from the index that last succeeded**. A non-2xx
  moves to the next one. When all fail and the snapshot holds no day of the range, the UI shows `tools.econcal.empty` (`failed: true`).
- Responses are memoised per `"from|to"` for the page lifetime. `aria-busy="true"` is set on the list while loading.
- `locale` is `en` on EN pages and `vi` on VI pages. Request header: `accept: application/json`.

### Response 200
```json
{
  "from": "2026-12-28",
  "to": "2027-01-03",
  "days": [
    {
      "key": "2026-12-28",
      "high": 2,
      "rows": [
        {
          "iso": "2026-12-28T13:30:00+00:00",
          "time": "13:30",
          "cur": "USD",
          "flag": "🇺🇸",
          "imp": "high",
          "name": "Non Farm Payrolls",
          "titleEn": "Non Farm Payrolls",
          "actual": "—",
          "forecast": "50K",
          "previous": "64K",
          "trend": "up",
          "past": false,
          "href": "/vi/..."
        }
      ]
    }
  ]
}
```
| Field | Rule |
|---|---|
| `from`, `to` | the range after server clamping |
| `days[].key` | `locale=en`: UTC date; `locale=vi` or no locale: Asia/Ho_Chi_Minh date |
| `days[].high` | count of rows with `imp === "high"` that day (drives the day-strip dot) |
| `rows[].iso` | ISO 8601 with offset: `+00:00` for en, `+07:00` for vi |
| `rows[].time` | `HH:MM` in the payload zone (VI shows it as is; EN re-formats `iso` into the viewer zone) |
| `rows[].imp` | `low` \| `medium` \| `high` |
| `rows[].name` | localised for vi; `titleEn` (vi / default locale only) is what EN widgets show |
| `actual`, `forecast`, `previous` | strings, `"—"` when unknown |
| `trend` | optional `up` \| `down`, colours Actual |
| `href` | optional internal link (the name renders as `<a>`) |

### Server rules (observed)
- `400 {"error":"from/to phải là ngày YYYY-MM-DD"}` when `from` or `to` is missing or malformed.
- The range is clamped to `[today-30, today+30]` and to at most 30 days after `from`
  (`from=2026-11-01&to=2026-12-30` → `2026-11-01..2026-12-01`). A range fully after the window collapses to the last day of the window.
- A missing locale behaves like `vi`.
- Headers: `content-type: application/json`, `cache-control: public, s-maxage=3600, stale-while-revalidate=86400`.

### 1.4 The `initial` payload (SSR prop on the source, a static file here)
`GET /{lang}/tools/economic-calendar/econcal.json` (built from `src/data/tools/econcal.{lang}.json`):
```json
{ "snapshotAt": "ISO", "source": "api", "bounds": { "today": "2026-11-30", "min": "2026-10-31", "max": "2026-12-30" },
  "updatedAtLabel": "06:01 30/11/2026 UTC", "data": { "from": "2026-10-31", "to": "2026-12-30", "days": [ /* as above */ ], "failed": false } }
```
A backend should serve the same document (fresh, refreshed hourly) or inject it into the page; `data.failed: true` makes the client go
straight to the API.

## 2. `GET /api/econcal/week.json?from=D(now)&to=D(now+7d)` ("Market right now" on /tools)
- `D(ts) = new Date(ts + 7h).toISOString().slice(0, 10)` (Vietnam date) for both locales; one fetch on mount.
- Picks the first row with `imp === "high"` and `Date.parse(iso) > Date.now()`; EN shows `titleEn || name`, VI shows `name`.
- Response: same shape as §1. Non-2xx → the client tries the snapshot; if that fails too it shows
  "Mở Lịch Kinh Tế để xem tin sắp tới" / "Open the Economic Calendar for upcoming events". No high row → the "none" copy.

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
