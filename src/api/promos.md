# Promos API contract (for the future same-origin backend)

Owner: T3-promos-events. Source of truth: backcom.io as observed 2026-12-01 (docs/research/rea/promos/LEDGER.md PROMO-06, PROMO-13,
PROMO-32; endpoints.json EP-01..EP-08).

## 0. What the source does (and why the static build makes no request)

No promo page on backcom.io calls an application API from the browser (REA PROMO-32: `analyze-web-bundle` found 0 endpoints, and
`compare-static-and-observed-endpoints` matched 0 of 42 observed request groups, all of which were assets). The two dynamic data sets
are **server-rendered** into the HTML by Next.js ISR (`s-maxage=60, stale-while-revalidate=600`):

| Data | Page | Refresh on source | Static build today |
|---|---|---|---|
| Exness gold commission rates `{std, pro, raw, liveAt}` | `/{lang}/exness-turbo` (calculator, hero "02" card, gauge) | every 15 min (Exness live table) | `src/data/promos/turbo.json` → `{vi,en}.calcProps.rates`, dated by `_snapshot.ratesAt` |
| Turbo leaderboard (rows + "Cập nhật HH:MM DD/MM/YYYY") | `/{lang}/exness-turbo#bang-xep-hang` | hourly (Backcom DB) | `src/data/promos/turbo-leaderboard.json` (`snapshotAt`, `updated`, `rows`) |

The client is therefore "exactly as the source": **no fetch**. Adding one would break parity (PROMO-32 "the rebuild must not add
fetches"). The offline behaviour is the snapshot itself, which always shows its own timestamp (the calculator note quotes `liveAt`,
the board header quotes `updated`), so a stale snapshot is never presented as live.

There are no forms on promo pages: the Vantage X3 sign-up is an external Google Form (`https://forms.gle/5ixd8B16eyNa1p3ZA`, EP-08)
and the XM/Exness CTAs are partner links. Nothing on these pages POSTs to backcom.io.

## 1. Dynamic phase: render on the server, same as the source

Page modules are pure render functions over JSON (`src/pages/promos/*.mjs`, `(ctx) => [{ url, html }]`). In the Node (Hono/Express)
phase the server calls the same `render(lang)` with the data below instead of `loadData('turbo.json')` /
`loadData('turbo-leaderboard.json')`, and caches the HTML like the source: `Cache-Control: public, max-age=0, s-maxage=60,
stale-while-revalidate=600`. The JSON routes below are the data layer the server (and any later client revalidation) reads; they must be
same-origin and need no CORS.

| Route | Method | Consumer | Fallback when the route fails |
|---|---|---|---|
| `/api/promos/turbo/rates` | GET | Turbo page render (calculator, gauge, KPI card) | last good snapshot (`turbo.json`) with its `liveAt` |
| `/api/promos/turbo/leaderboard` | GET | Turbo page render (leaderboard) | last good snapshot (`turbo-leaderboard.json`) with its `updated` |
| `/api/promos/offers` | GET | `/{lang}/bonus` hub stats + cards, "Ưu Đãi Khác" on details | `src/data/promos/bonus.json` |

---

## 2. `GET /api/promos/turbo/rates?lang=vi|en`

Gold (XAUUSD) commission per lot that Exness pays under the Backcom.io partner code, per account type.

### Response 200
```json
{
  "symbol": "XAUUSD",
  "unit": "USD/lot",
  "std": 7.96,
  "pro": 3.47,
  "raw": 3,
  "at": "2026-12-01T03:10:00Z",
  "liveAt": "10:10 01/12/2026"
}
```
- `std` / `pro` / `raw` are numbers (no rounding: the page formats with `usd()` = `toLocaleString('en-US', {min/max 2 decimals})`).
- `raw` covers "Raw & Zero".
- `liveAt` is pre-formatted for the language: VI in Vietnam time `HH:MM DD/MM/YYYY`, EN in UTC `HH:MM UTC, D Mon YYYY`
  (e.g. `03:10 UTC, 1 Dec 2026`). `at` is the same instant in ISO 8601.
- The Standard rate also drives the hero "02" card and the gauge example ("1 lot vàng Standard giữ {secs} giây: hoa hồng $7.96 …").

### Errors
- `503 { "error": "upstream_unavailable", "at": "<last good ISO>" }` when the Exness table cannot be read. The server then renders the
  last good values with their own `liveAt`; it never renders zeros.

## 3. `GET /api/promos/turbo/leaderboard?period=YYYY-MM`

`period` defaults to the current Turbo period (`turboPeriod(now)` in assets/js/pages/promos.js: the VN calendar month, first period
2026-11, program end 2027-04-28T23:59:59Z).

### Response 200
```json
{
  "period": "2026-12",
  "periodLabel": { "vi": "Kỳ Tháng 12/2026", "en": "Period 12/2026" },
  "updatedAt": "2026-12-01T03:29:00Z",
  "updated": { "vi": "Cập nhật 10:29 01/12/2026", "en": "Updated 03:29 UTC, 1 Dec 2026" },
  "count": 30,
  "rows": [
    { "rank": 1, "acct": "427***70", "orders": 90, "lot": 27.0, "bonus": 8.66 }
  ]
}
```
Rules the page relies on (PROMO-13):
- Only accounts with a reward appear; `count === rows.length` and the header reads "**{count}** tài khoản có thưởng".
- Sorted by `bonus` descending; `rank` is 1-based and contiguous.
- `acct` is masked server-side: first 3 digits, `***`, last 2 (`/^\d{3}\*\*\*\d{2}$/`). The full account number never leaves the server.
- `orders` = closed orders held ≤ 300 s; `lot` and `bonus` are rendered with 2 decimals (`bonus` as `$x.xx`).
- Ranks 1–10 are shown; 11–N go into `<details>` with the summary "Xem Hạng 11–{count}" (EN "Show Ranks 11–{count}").
- The numbers are provisional (footnote on the page); the official figures are settled after month-end reconciliation.

## 4. `GET /api/promos/offers?lang=vi|en`

The promotions the bonus hub lists. Today this is `src/data/promos/bonus.json` (`listing` + `details`).

### Response 200
```json
{
  "offers": [
    {
      "slug": "vantage-levelup-x3-diem-thuong",
      "broker": "Vantage",
      "category": "Khối Lượng",
      "title": "Vantage LevelUP X3 Điểm Thưởng — Độc Quyền Khách Backcom.io",
      "headline": "X3 Điểm VC LevelUP",
      "badge": "MỚI",
      "validFrom": "2026-12-01T00:00:00+07:00",
      "validThrough": "2027-02-28T23:59:59+07:00",
      "status": "live",
      "url": "/vi/bonus/vantage-levelup-x3-diem-thuong",
      "image": "/assets/img/promos/bonus/vantage-levelup-x3-diem-thuong-backcom-io.webp"
    }
  ]
}
```
- `status` is `live` | `ended`, computed from `validThrough` against server time (no expiry → `validThrough: null`, always live).
- Hub stats are derived, never typed: "Ưu đãi đang chạy" = number of live offers, "Sàn có ưu đãi" = distinct brokers of live offers
  (2 / 2 on 2026-12-01). Ended offers are listed under "Đã Kết Thúc" (VI 3, EN 1: the VI-only programs have no EN page).
- An ended detail page shows "Chương trình đã kết thúc ngày DD/MM/YYYY. Nội dung bên dưới giữ lại để tham khảo." and its CTA becomes
  "Xem Ưu Đãi Đang Chạy" → `/{lang}/bonus`. The JSON-LD Offer gets `availability: Discontinued` from the same dates.

## 5. Not part of this contract
- `/cdn-cgi/trace` and the Cloudflare challenge XHR (EP-02/EP-03) are Cloudflare infrastructure used by the T0 analytics script.
- GA4 beacons (EP-04) are T0; promo pages only add `data-track*` attributes.
- YouTube (EP-05/EP-06) is a cross-origin iframe, mounted only while a video dialog is open.
