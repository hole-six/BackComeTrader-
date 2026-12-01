# Blog API contract (for the future same-origin backend)

The blog pages call the same **relative** URLs as backcom.io. backcom.io sends no `Access-Control-Allow-Origin` header on any
of them (REA ledger `blog.api.post-rating-cors`, `blog.embed.checker`), so the static rebuild cannot use the live API. Until a
backend serves these routes on the rebuild's own origin, the client degrades gracefully, as described per route below.

Client code: `assets/js/pages/blog.js`. Reference handler for `/api/post-rating`: `src/api/blog-rating.mjs` (pure function,
injectable store). Parity checks: `devtools/parity-blog.cjs` (`blog.rating.*`, `blog.api.post-rating-cors`, `blog.embed.checker`).
Evidence: `docs/research/rea/blog/LEDGER.md`, `endpoints.json`, `ev/http-probes.txt`.

Every response is JSON with `content-type: application/json` and `cache-control: no-store`.

## 1. `/api/post-rating` (article star rating)

Used only on posts whose data carries a rating record, `post.rating = { score, count }`. These are the 292 legacy kk-star
posts; the record is extracted from the source's server props by `node scripts/scrape-posts.mjs --repair`. Three widgets
render on such a page (header desktop compact 16 px, header mobile compact 20 px, feedback 22 px). They share **one** GET.

### GET `/api/post-rating?path={encodeURIComponent(path)}`

| | |
|---|---|
| `path` | root-relative post path, e.g. `/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong` |
| request options | `cache: "no-store"`; memoised per path (one request per page) |
| 200 | `{"success":true,"data":{"count":<int ≥0>,"sum":<number ≥0>}}`; unknown but well-formed paths return zero counts |
| 400 | `{"success":false,"message":"badPath","data":null}` when `path` is missing, does not start with `/`, equals `/`, or contains `?` |

The client accepts `data` only when `count` and `sum` are both finite and ≥ 0. Otherwise it treats the call as failed.

Display: `count = server.count + live.count`, `sum = server.score × server.count + live.sum`, `avg = count > 0 ? sum / count : 0`.
The text reads `"<b>{avg.toFixed(1)}</b>/5 · {count} lượt|votes"`. When `count = 0`, the compact widgets show "Chưa có đánh giá" / "No ratings yet"
and the feedback widget shows nothing. Lit stars = the reader's own vote, or else (compact only) `Math.round(avg)`.

### POST `/api/post-rating`

```http
POST /api/post-rating
Content-Type: application/json

{"path":"/vi/gdp-la-gi-gdp-my-anh-huong-thi-truong","stars":4,"voter":"3f2c…(32 hex)"}
```

| field | rule |
|---|---|
| `path` | same rule as GET |
| `stars` | integer 0..5; `0` clears the reader's vote |
| `voter` | `localStorage.bc_voter`, `/^[A-Za-z0-9_-]{16,64}$/`. The client generates 16 random bytes as 32 hex chars when the stored value is missing or invalid |
| 200 | `{"success":true,"data":{"count","sum"}}`, the new live totals (one vote per voter and path) |

Client side effects:

- It stores `localStorage["bc_rate_" + path] = String(stars)` (removed for 0).
- It dispatches `window` `CustomEvent("bc-rate", {detail:{key, v}})`, then `{key, v, live}` after a valid reply.
- Other widgets sync through that event, and other tabs through the `storage` event.

The reference implementation (`handlePostRating`) also answers OPTIONS with 204 and `allow: GET, HEAD, OPTIONS, POST`, as the source does.

**Offline fallback (current static build):**

- The GET fails (the static server returns a 404 HTML page), so the widgets show the server `score`/`count` from the post data, read-only.
- Voting still works locally: the vote is saved in localStorage and the own-vote stars light up. The POST fails silently, which is exactly the source's behaviour on a failed POST.

## 2. `/api/checkers/*` (embedded broker checker, VI posts)

The 11 VI posts with a `[data-bc-blog="checker"]` block get the working checker. The 11 EN posts are **locked**: the UI sits
in `[data-checker-locked] > [inert]` under the "Track Your {Broker} Rebates In The Backcom App" notice, and they make **no** request.

Live state on 2026-12-01: every probed `/api/checkers/exness/*` GET returned `503 {"error":"notConfigured"}` without CORS headers.

Error code → message key (Exness): `notConfigured→errNotConfigured`, `badInput→err`, `tooMany→errTooMany`, `unreachable→errConn`,
`badResponse→errBadResponse`, `upstreamError→err`, anything else → `err`. XM maps `badInput→errInvalid`, `upstreamError→errReady`.
Vantage maps `badInput→errEmail`, `upstreamError→errLookup`. Only the latest request may update the UI (request counter).

### Exness

| call | when | request | 200 response |
|---|---|---|---|
| `GET /api/checkers/exness/symbols` | mount | none | `{"groups":[{"key":"metals\|oil\|crypto\|forex\|indices\|stocks","symbols":["XAUUSD",…]}]}`. Replaces the default instruments `XAUUSD, EURUSD, GBPUSD, BTCUSD, USOIL`; the first symbol is selected |
| `GET /api/checkers/exness/calc?type={Standard\|Standard Cent\|Pro\|Zero\|Raw Spread}&symbol={sym}` | "Tính toán" (lots = `parseFloat(input)`, must be > 0, else "Nhập số lô hợp lệ.", no request) | `cache: no-store` | `{"multipliers":{"common":n,"common advanced":n,"bronze":n,"silver":n,"gold":n,"brilliant":n}}` |
| `GET /api/checkers/exness/backcom?account={/^\d{6,}$/ after trim}` | "Check Backcom" | `cache: no-store` | `{"linked":bool,"fallback":{"processedRebateUsd":n\|null,"rewardUsd":n\|null,"volumeLots":n\|null}}` |
| `GET /api/checkers/exness/rewards?account=` and `/rewards-daily?account=` | in parallel, only when linked | `cache: no-store` | `{"rewards":{"total","totalLots","lastPayment":{"date","amount"},"pending":{"volumeLots","countOrders"}}}` / `{"daily":[{"date","reward","lots"}]}` |
| `POST /api/checkers/exness/email` | "Check Email" (email `/^[^@\s]+@[^@\s]+\.[^@\s]+$/`, ≤ 254 chars) | JSON `{"email":"…"}` | `{"affiliation":bool,"accounts":["…"]}` |
| `GET /api/checkers/exness/transactions?account=&from=YYYY-MM-DD&to=YYYY-MM-DD` | "Tạo báo cáo" (from ≤ to, range ≤ 30 days; presets yest / 7d / tweek / lweek / 30d, default 30d) | `cache: no-store` | `{"rows":[{"close","date","orderId","symbol","type","lots","volumeMlnUsd","reward"}]}`. The client offers a CSV download |

Calculator formula (verbatim from the source):

- `rate = brilliant`. If it is missing, the client shows `tierMissing`.
- `others` = the values present among the five lower tiers.
- `otherMin = min(others)` (or `rate` when there are none), and `otherMax = max(others)` (or `rate`).
- `total = rate·lots`, `otherMinTotal = otherMin·lots`, `otherMaxTotal = otherMax·lots`.
- `gain = (rate − otherMin)·lots`.
- `pct = otherMin > 0 ? round((rate/otherMin − 1)·100) : 0`.

### XM

- On mount, the client calls `GET /api/checkers/xm/profiles` → `{"profiles":[{"id":2,"label":"IB2"}]}`. Only id 2 is used; the default is `[{id:2,label:"IB2"}]`.
- The lookup is `GET /api/checkers/xm/check?id={/^\d{4,12}$/}&profile={id}`, one per profile, with `cache: no-store`.
- The response is `{"synced":bool,"found":bool,"trader":{"platform","accountType","registrationDate"}}`.

### Vantage

- The lookup is `GET /api/checkers/vantage/lookup?q={email}`, with `cache: no-store`.
- The response is `{"profile":{"name","email","mt5_accounts":[]},"totals":{"rebate","lots","currency"},"accounts":[{"mt5_account",…}]}`.

**Offline fallback (current static build):** when a call fails at the network level, or the reply is not JSON (the static
server answers with its 404 page), the result card shows the source's generic message ("Có lỗi xảy ra, thử lại sau." /
"Không kết nối được máy chủ dữ liệu"). Below it, the client adds the support chat channels so the reader can ask for a manual
check: Zalo, Telegram and WhatsApp on VI pages; Telegram, WhatsApp and email on EN pages. Input validation runs fully on the client.

## 3. Static data the blog reads today (to be replaced by DB queries)

| file | built by | used for |
|---|---|---|
| `/{lang}/blog/posts.json` | `src/pages/blog/blog.mjs` (`clientIndex`) | `?pg=N` pages, `?thi-truong=` filter, search result cards |
| `/{lang}/blog/search.json` | `src/pages/blog/blog.mjs` (`searchIndex`) | `?q=` search over **every** post. The source's index stops at 2026-10-02; this is a deliberate deviation. Rows are `[slug, foldedTitle, foldedUniqueTokens]` |

A future `GET /api/blog/search?q=&pg=` should keep the same rules:

- The query is trimmed, case-insensitive and diacritics-insensitive (`đ→d`).
- Whitespace-separated terms are ANDed as substrings of the title or the content.
- Title matches come first, then content matches; each group is ordered by publish date, newest first.
- 9 results per page. `pg` beyond the last page is a 404.
