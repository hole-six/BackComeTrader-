# Brokers area: API contract for the future same-origin backend

Scope: `/{vi,en}/broker/*`, `/en/exchange/*` detail pages (client: `assets/js/pages/brokers.js`).
Source of truth: backcom.io, captured 2026-12-01 (`docs/research/rea/brokers/endpoints.json`, LEDGER BRK-68, BRK-69, BRK-80).

backcom.io's `/api/*` sends **no** `Access-Control-Allow-Origin` header and its OPTIONS preflight returns 204 without CORS headers.
A browser on any other origin cannot call it. So the client always calls the **same-origin relative** URL, exactly as the
source does, and the backend has to be served from the same origin as the pages (planned Node/Hono phase, `docs/DECISIONS.md`).

Nothing else on these pages talks to a server. Rates, tiers, scores, partner links, sorting, filters, search, compare and every
calculator are pure client functions over the data embedded at build time (`<script id="t2-islands">`, from
`src/data/brokers.json`). See LEDGER BRK-01 and BRK-81.

| Endpoint | Used by | Static build (no backend) behaviour |
|---|---|---|
| `GET /api/post-rating?path=` | star rating, on page load | non-2xx or network error, so the build-time snapshot (`BlogRating.initial`) stays on screen (read-only) |
| `POST /api/post-rating` | star click | the vote is still stored locally (`bc_rate_{id}`), and the aggregate keeps the snapshot |
| `POST /api/reviews` | review form `.bk2-rvform` | the verbatim fail message, plus a line linking the support chat (Telegram `t.me/SP_BackComTrader`, Zalo `zalo.me/0826016666`) |

## 1. `GET /api/post-rating?path={encodeURIComponent(id)}`

- **When:** on mount, once per page. `id` is `BlogRating.id`, e.g. `/vi/broker/exness`. Note that EN exchange pages use the VI id, e.g. `/vi/exchange/okx`.
- **Request:** `fetch(url, { cache: 'no-store' })`.
- **200 response:** `{ "success": true, "data": { "count": 4, "sum": 20 } }`. `count` and `sum` are finite numbers ≥ 0. Headers: `content-type: application/json`, `cache-control: no-store`.
- **400 response:** `{ "success": false, "message": "badPath", "data": null }` (when `path` is missing or invalid).
- **Client:**
  - shown count = `props.count + live.count`;
  - shown sum = `props.score * props.count + live.sum`;
  - text `"{(sum/count).toFixed(1)}/5 · {count} lượt|votes"`, or "Chưa có đánh giá" / "No ratings yet" when the count is 0;
  - any failure keeps the snapshot.

## 2. `POST /api/post-rating`

- **Headers:** `Content-Type: application/json`.
- **Body:** `{ "path": "/vi/broker/exness", "stars": 1..5, "voter": "^[A-Za-z0-9_-]{16,64}$" }`.
  - `voter` is 32 hex characters from `crypto.getRandomValues(16 bytes)`, kept in localStorage `bc_voter`.
- **2xx response:** `{ "success": true, "data": { "count": n, "sum": n } }`. The new aggregate replaces the cached live value.
- **400 response:** `{ "success": false, "message": "badBody", "data": null }`.
- **Client:**
  - fire-and-forget;
  - stars are saved in localStorage `bc_rate_{id}`; 0 removes the key, so clicking the current star clears the vote;
  - no request is sent when clearing.
- **Server rules to keep:**
  - one vote per (`path`, `voter`); a new vote replaces the old one;
  - reject `stars` outside 1..5 and bad voters with 400.

## 3. `POST /api/reviews`

- **Headers:** `Content-Type: application/json`.
- **Body:**

```json
{
  "exchange": "exness",                 // form[data-exchange], the broker/exchange slug
  "authorName": "trimmed, 1-40 chars",
  "body": "trimmed, 10-4000 chars, at most 1 link",
  "categoryRatings": { "management": 1-5, "spread": 1-5, "platform": 1-5, "withdrawal": 1-5 },  // each may be undefined
  "fillMs": 4049,                       // Date.now() - page mount time
  "website": "",                        // honeypot input; must stay empty
  "captchaToken": "..."                 // added by the lazy captcha widget on the origin (Cloudflare Turnstile); absent offline
}
```

- **Responses and the client messages they trigger:**

  | Status | Body | Client |
  |---|---|---|
  | 201 | (any) | `ok`: "Đã nhận đánh giá, đang chờ duyệt." / "Review received — pending moderation."; form reset, submit stays disabled |
  | 429 | (any) | `limit` |
  | 422 | `{ success:false, message, errors:{ fillMs:["too_fast"], authorName:["length_1_40"], body:["length_10_4000"], captcha:[…] }, data:null }` | `errors.captcha` gives `captcha`, `errors.fillMs` containing `too_fast` gives `fast`, anything else gives `invalid` |
  | 400 | `{ success:false, message:"badBody", data:null }` | `fail` |
  | 405 | for GET | (not called) |
  | network error, 404, 5xx | none | `fail` + the chat-channel fallback line (static build) |

- The verbatim message sets (vi, en) live in `brokers.js` (`MSG`). The source also ships a `ko` set, which the rebuild does not serve.
- **Client pre-checks** (the same rules the server enforces, so an offline build answers instantly):
  - name 1–40;
  - body 10–4000 with at most 1 `http(s)://` link, otherwise `invalid`;
  - `fillMs < 3000` gives `fast`.
  - The browser's own `required` / `minlength=10` validation runs first, as on the source.
- **Server rules to keep:**
  - honeypot non-empty: accept silently (201) but drop;
  - `fillMs < 3000`: 422 `too_fast`;
  - verify `captchaToken` server-side;
  - rate-limit per IP with 429;
  - store as pending moderation.

## 4. Not APIs, but part of the dynamic phase

- **Rates:**
  - backcom.io re-renders the rate tables every 15 minutes (ISR: `s-maxage=60, stale-while-revalidate=600`), with the footer "cập nhật hh:mm dd/mm/yyyy (giờ VN), làm mới 15 phút/lần";
  - the static build freezes the 2026-12-01 snapshot per page;
  - each page keeps its own snapshot: the compare page's numbers differ from the hub and detail pages on the source (BRK-03).
  - A server version should keep the render functions in `src/pages/brokers/index.mjs` and swap the JSON for a DB read.
- **Attribution (TrackClicks):**
  - client-only: sessionStorage `bc_ad_src` and link rewriting;
  - it needs no endpoint.
  - It is site-wide on the source; until `assets/js/core.js` carries it, `brokers.js` runs it on the broker pages, guarded by `window.__bcTrackClicks`.
