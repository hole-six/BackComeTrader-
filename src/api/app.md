# API contract: BackComTrader user app (`/app`)

The future Node backend must serve these endpoints so the `/app` front-end runs on real data. The front-end calls them
through **one** data layer, `assets/js/app/api.js`. Paths, methods, request bodies and response shapes are the ones
app.backcom.io uses (REA: `docs/research/rea/app/endpoints.json`, ledger `LEDGER.md` APP-134/135). Auth flow details
for the backend v1 that already exists in `server/` are in `src/api/auth.md`; this file lists where the app differs.

Sections: [Conventions](#conventions) · [Demo mode](#demo-mode) · [Auth](#auth-shell-builder-1) ·
[Shell](#shell-notifications-ticker-builder-1) · [Dashboard](#dashboard-builder-1) · then one section per other builder
(appended below by the builders who own those pages).

## Conventions

- **Base URL.** `API_BASE + path`. `API_BASE` comes from `<meta name="bct-api-base" content="">` (empty = same origin) or
  `window.BCT_API_BASE`. Every path below already includes `/api`.
- **Credentials.** Same origin: `credentials: 'same-origin'`; cross-origin base: `include` (the backend must then send
  `Access-Control-Allow-Origin: <app origin>` + `Access-Control-Allow-Credentials: true`). The session is an HttpOnly
  cookie (backend v1: `__Host-bct_sid`). **No token is ever exposed to JavaScript** (app.backcom.io kept a bearer
  token in a `token` cookie; BackComTrader does not).
- **Headers sent.** `Accept: application/json`, `X-Locale: en|vi` (from the page language), `Content-Type:
  application/json` when there is a body. Non-GET requests are CSRF-checked by Origin (see `auth.md`).
- **Envelope.** Success: `{"success": true, "message": <string|null>, "data": <any>}`. Failure:
  `{"success": false, "message": "<code or text>", "data": null, "errors": {"field": ["code", …]}}`. The client
  treats `message` objects as field errors (source behaviour `rt()`), and HTTP status + `success` together decide `ok`.
- **401** on any `/api/user/*` call means "signed out": the shell redirects to `/app/login?callbackUrl=<path>`
  (VI: `/vi/app/login?…`).
- **Storage URLs.** Image fields may be absolute (`https://<host>/storage/...`) or relative (`/storage/...`,
  `images/...`). The client normalises them (`fmt.assetUrl`). Prefer relative `/storage/...`.
- **Money** is returned as numbers or numeric strings with 2 decimals (`"512.40"`); the client parses both. Dates are
  ISO 8601 (UTC) strings.

## Demo mode

When an endpoint does not answer (network error, or 404/405/501/502/503/504 without the JSON envelope, or 404 with
`message: "not_found"`), `api.js` serves it from a registered demo handler (`registerMock`) backed by
`assets/js/app/mock/*.json`, and shows a small **"Demo data"** badge. Data in those files is clearly fake
(`demo@example.com`, `DEMO-…` UIDs). Demo writes persist in `localStorage` under `bct_demo_*`.
Flags: `?demo=1` forces demo for the tab, `?demo=0` (or `?live=1`) forces the live API only.

Demo sign-in rules (for QA): any valid email + any password signs in as the demo user; `unverified@…` answers
`403 email_not_verified`; `2fa@…` answers `two_factor_required` (code `123456` or recovery `DEMO123456`).

---

## Auth (shell builder 1)

Pages: `/app/login`, `/app/register`, `/app/forgot-password`, `/app/reset-password` (alias `/app/auth/reset-password`),
`/app/verify-email` (alias `/app/auth/verify-email`), `/app/complete-profile`, `/app/auth/google`, `/app/logout`,
`/app` (redirect). VI copies under `/vi/app/…`.

| Method | Path | Request | Success `data` | Errors / notes |
|---|---|---|---|---|
| GET | `/api/user/profile` | — | user object (below) | 401 when signed out. The shell falls back to `GET /api/auth/me` (`data.user`, backend v1). |
| GET | `/api/user/me` | — | user object | same as profile (legacy) |
| POST | `/api/auth/login` | `{email, password, remember}` | `{user}` **or** `{two_factor_required: true, temp_token}` | 401 `invalid_credentials`; 403 `email_not_verified` (`data.email`) or `account_disabled`; 422 `validation_failed`; 429 `too_many_requests` (`Retry-After`). Session cookie: 30 days when `remember`, else browser session / 1 day. |
| POST | `/api/2fa/verify` | `{temp_token, code}` or `{temp_token, recovery_code}` | `{user}` | 422 invalid code. Code `^\d{6}$`, recovery `^[A-Za-z0-9]{10}$`. |
| POST | `/api/auth/register` | `{first_name, last_name, email, phone (E.164), telegram_username?, password, password_confirmation, referral_code?, locale}` | `{email}` (201 `verification_sent`) | 422 field codes: `first_name`/`last_name` (name rule codes below), `email` (`required`, `invalid`, ASCII only), `phone` (`required`, `invalid`, `taken`), `password` (`min`, `uppercase`, `lowercase`, `number`), `password_confirmation` (`mismatch`). Backend v1 also accepts `name`. |
| POST | `/api/password/email` | `{email}` | — (`reset_link_sent`) | 422 `email` invalid / not found. Backend v1 path: `POST /api/auth/forgot` (client tries it second). |
| POST | `/api/password/reset` | `{token, email, password, password_confirmation}` | — | 422 `invalid_token`, password `min` (8). Backend v1: `POST /api/auth/reset`. Client redirects to login after 2 s. |
| POST | `/api/auth/email/send-code` | `{email}` | — | verify-email page: sends a 6-digit code |
| POST | `/api/auth/email/verify-code` | `{email, code}` | — | 422 `invalid` |
| POST | `/api/auth/email/resend` | `{email}` | — | dashboard banner; client cooldown 60 s (`email_verification_countdown_<email>`). Backend v1: `POST /api/auth/verify/resend`. |
| GET | `/api/auth/google/start?locale=en\|vi&remember=1\|0[&ref=<code>]` | full-page navigation | 302 to `accounts.google.com` | backend v1 implements it (PKCE). On failure the callback redirects to `/app/login?google_error=<admin\|suspended\|unverified\|cancelled\|throttled>` (source codes) or `?error=<code>` (backend v1 codes); the login page shows both. |
| POST | `/api/auth/google/exchange` | `{code?}` | `{user}` or `{two_factor_required, temp_token}` | only for a backend that returns to `/app/auth/google#h=…` like the source; backend v1 signs in on the callback directly. |
| POST | `/api/auth/logout` | `{}` | — | clears the session cookie. The client also clears `user_info`. |

**User object** (`GET /api/user/profile`): `id, uid, name, email, role, status, country, first_name, last_name, avatar,
referral_code, referred_by, phone, gender, birth, email_notifications, telegram_id, telegram_username,
email_verified_at (null = unverified → the shell sends the user to /app/verify-email), two_factor_enabled, created_at,
updated_at, tier (null|"Basic"|"Pro"|"Elite"), referral_reward_per_million, referral_max_volume_millions`.

**Client validation (must match server):**
- Login email: trimmed, required, `/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/`; password required.
- Register: names = name rule (NFC, strip control/zero-width, collapse spaces; reject in this order: `email` (contains
  @), `link`, `symbols` (`<>"`{}[]\|=^~*#$%;`), `digits` (5+ digits), `no_letter`, `reserved` (backcomtrader, backcom,
  gemback, ibhub, admin, administrator, support, official, moderator, cskh, hỗ trợ, quản trị, chính thức), `too_long`
  (> 50)); email ASCII + regex; phone valid for the chosen country, ≤ 32 chars, sent as E.164; password ≥ 8 with upper,
  lower and a digit; confirmation equal; terms accepted.
- Reset: password ≥ 8, confirmation required and equal.
- Complete profile: names (name rule), country required, birth `YYYY-MM-DD` in the past, gender `male|female|other`.

## Shell: notifications, ticker (builder 1)

| Method | Path | Request | Success `data` | Notes |
|---|---|---|---|---|
| GET | `/api/user/notifications` | — | `[{id, type, title, message, read, created_at, exchange?, exchange_logo?, link?}]` | Polled every 60 s while visible, on focus/visibility, and when the bell opens. `type`: `transaction_approved`, `transaction_rejected`, `forex_approved`, `ticket_reply`, `wallet_verified`, `wallet_rejected`, `deposit`. Optional `link` = app path (e.g. `/rebates/transactions`). |
| PATCH | `/api/user/notifications/{id}/read` | — | — | optimistic in the client |
| PATCH | `/api/user/notifications/read-all` | — | — | |
| GET | `/api/market/ticker` | — | `{quotes: [{key, price, changePct}] (22), updatedAt, stale}` | Keys: XAU BTC EUR ETH XAG WTI SOL BRENT BNB SPY XRP QQQ DOGE XPT TON NVDA ADA TSLA LINK TRX SUI AVAX. Re-polled every 30 s only when no WebSocket is open. Without a backend the client uses the public keyless Binance REST (`data-api.binance.vision` spot, `fapi.binance.com` futures). Live updates always come from `wss://stream.binance.com:9443/stream` (spot) and `wss://fstream.binance.com/market/stream` (futures). |

## Dashboard (builder 1)

Loaded in parallel on `/app/dashboard`:

| Method | Path | Request | Success `data` (fields the UI uses) |
|---|---|---|---|
| GET | `/api/user/transactions/summary` | `?page&per_page&type` (dashboard: no params, uses the first 7 rows) | `{summary: {balance: {current: "512.40", total_earned}, withdraw: {completed, pending}, by_type, total_volume}, transactions: {data: [{id, transaction_id, type: cashback\|withdraw\|referral_reward, amount, status: completed\|pending\|approved\|rejected, created_at, exchange: {name, logo}\|null, note, detail}], pagination: {total, count, per_page, current_page, total_pages, links}}}` |
| GET | `/api/user/dashboard/stats` | — | `{total_volume: {value, change}, total_cashback: {value, change}, pending_cashback: {value, change}, connected_exchanges: {value, total}}` |
| GET | `/api/user/dashboard/cashback-chart` | `?period=3m\|6m\|1y[&exchange_id]` | `[{month: "Dec 2026", total, exchanges: [{name, value}]}]` (months in UTC; missing months are drawn as 0) |
| GET | `/api/user/user-exchanges` | — | `{data: [{id, uid, status, total_exchange_cashback_amount, total_backcom_cashback_amount, trading_volume, exchange: {id, name, logo, auto_rate, manual_rate}, pending: {volume, rebate, since, auto_paid}, reject_reason}], total_volume}` |
| GET | `/api/user/user-forex-exchanges` | — | `[{id, status, rebate_earned, trading_lots, connection_data: {client_uid\|mt5_account\|mt4_account\|account\|email}, exchange: {id, name, logo}, pending: {included, amount}}]` |
| GET | `/api/campaigns` | `?exchange_id` | `{campaigns: [{id, tag, exchange_name, title, title_vi, thumbnail, thumbnail_vi, link_to_post, description(_vi), content(_vi) (HTML, sanitised client-side), start_date, end_date, created_at}]}`; the dashboard keeps `tag == "Backcom"` (BackComTrader's own campaigns), newest first, max 4. |
| GET | `/api/user/profile` | — | `email_verified_at` (banner), `telegram_id` (Telegram link prompt), `tier`, `uid`, `name`, `avatar` |

Formulas the UI applies (server must send raw values): available = `summary.balance.current`; Rebates To Wallet =
`summary.balance.total_earned` (hint uses `stats.pending_cashback.value`); Forex Rebates = Σ forex `rebate_earned`;
Crypto Volume = `stats.total_volume.value` ($K from 10,000, $M from 1M, $B from 1B); Active Accounts = crypto + forex
rows whose status is approved/verified/connected/active. Status codes: `approved|verified|connected|active` → verified,
`rejected|failed|invalid|declined` → rejected, `inactive|disabled|disconnected|suspended` → inactive, anything else →
pending. Tier: missing/`Basic` → Silver, `Pro`, `Elite` shown upper-cased (Platinum 10 % at 10M, Diamond 5 % at 3M,
Gold 3 % at 1M, Silver 0 %).

<!-- Builders 2 and 3: append your sections below this line (one "## <Area> (builder N)" heading each). -->

## App v2 changes (2026-12-02): supported brokers only

No endpoint, request or response shape changed. What the front-end reads differs while `src/config/brokers.mjs` supports
no crypto venue (docs/DECISIONS.md "Supported brokers": Exness, XM, Vantage):

- `/app/dashboard` no longer calls `GET /api/user/user-exchanges` (crypto list). Balance, KPIs and activity still come
  from `GET /api/user/transactions/summary` + `GET /api/user/dashboard/stats`; the broker cards and "Next steps" use
  `GET /api/user/user-forex-exchanges` (matched to `exchange.slug` or `exchange.name`) and the profile
  (`email_verified_at`, `telegram_id`, `two_factor_enabled`). The "Crypto Volume" KPI is replaced by "Lots Traded"
  (Σ `trading_lots`); `stats.total_volume` is no longer shown.
- `/app/rebates/connect` lists only venues in `window.BC_SUPPORTED` from `GET /api/exchanges`; `?type=crypto` falls back
  to `forex`. Partner links and codes shown are the owner's (`#ap-boot` → `partners`: Exness `bc1000` +
  `https://one.toexness.com/a/bc1000`; XM and Vantage pending owner, see docs/PARTNER-CODES.md).
- `/app/rebates/withdraw` and Settings → Withdrawal wallets offer exchange-UID networks (`*_internal_transfer`) only while
  their exchange is supported, so today only the on-chain USDT networks (`tron`, `bsc`) are offered.
- `/app/rebates/crypto` and `/app/rebates/crypto/detail` are static redirects to `/app/rebates/forex`.
