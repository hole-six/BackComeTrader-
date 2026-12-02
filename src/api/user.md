# API contract: user endpoints (`/api/user/*` and friends)

Served by `server/routes/user.mjs`, `server/routes/public.mjs` and `server/routes/twofa.mjs`. Paths, methods and
response shapes follow app.backcom.io (REA catalogue `docs/research/rea/admin/api-user.json`, observed shapes in
`docs/research/rea/app/endpoints.json`). Sign-in, sessions and e-mail verification are in `src/api/auth.md`; the
front-end data layer is described in `src/api/app.md`.

## Conventions

- **Envelope:** `{success, message, data}`. Errors are `{success: false, message: "<code>", data, errors?: {field: [code]}}`.
- **Auth:** the HttpOnly session cookie from `auth.md`. Every `/api/user/*` call answers `401 unauthenticated` when
  signed out. Money, link and reward writes also need a verified e-mail (`403 email_not_verified`).
- **CSRF:** every non-GET request needs `Origin` (or `Referer`) equal to the site origin, otherwise `403 bad_origin`.
- **Bodies:** `application/json` (64 KB). Uploads are `multipart/form-data` (avatar 2 MB, payment proof 5 MB, review
  video up to `withdraw.review.max_video_mb`).
- **Money:** amounts in transaction and wallet objects are strings with 2 decimals (`"512.40"`); aggregate stats are
  numbers. Internally all money is integer cents in a double-entry ledger (see `docs/BACKEND.md`).
- **Dates:** ISO 8601 UTC strings.
- **Pagination:** `?page&per_page`; responses carry
  `pagination: {total, count, per_page, current_page, last_page, total_pages, links: {next, prev}}`.
- **Rate limits:** a global 600 requests per minute per IP, plus per-action limits that answer
  `429 too_many_requests` with `Retry-After`.
- **View-as:** while an admin impersonates a user, `/api/user/*` reads answer as that user and every write answers
  `403 view_as_read_only`. `GET /api/user/profile` then carries `view_as: {admin_id, expires_at, read_only}`.

## Profile and settings

| Method | Path | Request | `data` |
|---|---|---|---|
| GET | `/api/user/profile` (alias `/api/user/me`) | — | The user object from `auth.md`, plus `country, phone, zalo, facebook, address, gender, birth, tier, referral_code, referred_by, telegram_id, telegram_username, two_factor_enabled, referral_reward_per_million, referral_max_volume_millions, view_as` |
| PUT | `/api/user/profile` | Any of `first_name, last_name` (name rule, ≤100), `country` (ISO2), `phone`/`zalo` (6–20 digits), `facebook` (facebook.com URL), `address` (≤500), `gender` (`male\|female\|other`), `birth` (`YYYY-MM-DD`, past), `telegram_username`, `locale` (`vi\|en`) | Updated user. 422 lists the field codes. |
| POST | `/api/user/avatar` | multipart `avatar` (PNG/JPEG/WebP/GIF ≤2 MB), or JSON `{avatar_key}` from the library | `{avatar}` (a `/api/storage-file/...` URL or a `/assets/img/avatars/<key>.webp` path) |
| DELETE | `/api/user/avatar` | — | `{avatar: null}` |
| PUT | `/api/user/password` (alias `/api/auth/change-password`) | `{password, new_password, new_password_confirmation}`. Accounts without a password send `{email_code}` from `POST /api/2fa/email-code` instead of `password`. | `password_changed`. Every other session is signed out. |
| GET / PUT | `/api/user/email-preferences` | PUT `{email_notifications, categories: [{key: weekly_report\|promotions, enabled}]}` | `{email_notifications, categories}` |
| GET | `/api/countries` | — | `[{code, name}]` (ISO 3166 regions) |
| GET | `/api/geo/country` | — | `{country}` from `CF-IPCountry` / `X-Country-Code`; defaults to `VN` |

## Two-factor authentication (`/api/2fa/*`, optional)

| Method | Path | Request | `data` |
|---|---|---|---|
| GET | `/api/2fa/status` | — | `{two_factor_enabled, two_factor_secret, recovery_codes_left}` |
| POST | `/api/2fa/email-code` | — | Mails a 6-digit code (10 min, 60 s cooldown) used by setup and password change. |
| POST | `/api/2fa/setup` | `{password}` or `{email_code}` | `{secret, otpauth_url}`. The client draws the QR code from `otpauth_url`. |
| POST | `/api/2fa/enable` | `{code}` (TOTP) | `{two_factor_enabled: true, recovery_codes: [10 × ^[A-Z0-9]{10}$]}`. Codes are shown once. |
| POST | `/api/2fa/disable` | `{code}` or `{recovery_code}` | `{two_factor_enabled: false}` |
| POST | `/api/2fa/recovery-codes` | `{code}` or `{recovery_code}` | `{recovery_codes}` (a new set) |
| POST | `/api/2fa/recovery-codes/get` | — | `{recovery_codes: [], remaining}`. Only hashes are stored, so codes cannot be shown again. |
| POST | `/api/2fa/verify` | `{temp_token, code}` or `{temp_token, recovery_code}` | `{user, next}`. This is the second login step. |

With 2FA on, `POST /api/auth/login` answers `200 {two_factor_required: true, temp_token}` (valid 5 min) instead of
signing in. Google sign-in sets a short `bct_2fa` cookie and redirects to `/app/login?two_factor=1`; the page then
posts `{code}` to `/api/2fa/verify` without a `temp_token`. A withdrawal by a 2FA user also needs `two_factor_code`.

## Dashboard

| Method | Path | Request | `data` |
|---|---|---|---|
| GET | `/api/user/dashboard/stats` | — | `{total_volume: {value, change}, total_cashback: {value, change}, pending_cashback: {value, change}, connected_exchanges: {value, total}}` |
| GET | `/api/user/dashboard/cashback-chart` | `?period=3m\|6m\|1y[&exchange_id]` | `[{month: "Dec 2026", total, exchanges: [{name, value}]}]`, newest month first |
| GET | `/api/user/dashboard/volume-chart` | same | same shape (volume) |
| GET | `/api/campaigns` | `?exchange_id` | `{campaigns: [{id, exchange_id, exchange_name, exchange, title, title_vi, thumbnail, thumbnail_vi, link_to_post, description(_vi), content(_vi), tag, start_date, end_date, created_at}]}` |

## Wallet, balance and rebate history

| Method | Path | Request | `data` |
|---|---|---|---|
| GET | `/api/user/wallet` | — | `{id, user_id, balance, pending_withdraw, currency: "USDT", cashback_amount_30d, reward_points, status, created_at, updated_at}` (`id`/`user_id` are strings, like the source) |
| GET | `/api/user/wallets` | — | `[wallet]` |
| GET | `/api/user/transactions/summary` | `?page&per_page&type&status&exchange_id&date_from&date_to` | `{transactions: {data: [Transaction], pagination}, summary: {by_type: [{type, count, total}], withdraw: {completed, pending}, balance: {current, total_earned}, total_volume}}` |
| GET | `/api/user/transactions` | same filters | `{data: [Transaction], pagination}` |
| GET | `/api/transactions/{id}` | — | Transaction (own only) |
| GET / POST | `/api/transactions/{id}/payment-proofs` | POST multipart files (image/PDF ≤5 MB, up to 5) | `[{id, file, url, created_at}]`. Files are private: only the owner and staff can open them. |

**Transaction:** `{id, transaction_id ("TX-…"), type: cashback|withdraw|deposit|referral_reward, amount, fee,
receive_amount, direction: credit|debit, status: pending|approved|completed|rejected, note, detail (JSON string),
onchain_transaction_id, network, address, period, source: file_import|api_batch|admin_manual|referral|reward|user,
exchange_id, user_exchange_id, exchange: {id, name, logo, slug}|null, whitelist_address: {id, network, address}|null,
created_at, updated_at, completed_at}`.

- Cash rewards appear as `type: deposit, source: reward`.
- Admin credits appear as `deposit` or `cashback` with `source: admin_manual`; admin deductions as `withdraw` with
  `source: admin_manual`.

## Withdrawals (e-mail OTP)

| Method | Path | Request | `data` |
|---|---|---|---|
| GET | `/api/user/networks` | — | `{code: {name, chain, min_amount, fee, image, image_url, status}}` from setting `withdraw.networks` (TRC20, BEP20 and the exchange "UID" internal transfers) |
| GET | `/api/user/chains` | — | `[{code, name, chain, min_amount, fee, image_url}]` (active only) |
| POST | `/api/user/transactions` (alias `/api/user/payout-requests`) | `{type: "withdraw", amount, whitelist_address_id}` or `{type, amount, detail: JSON.stringify({network, address})}` | `{otp_required: true, two_factor_required, email (masked), expires_in: 300, draft_id}`. A 6-digit code is mailed. Nothing is held yet. |
| POST | `/api/user/withdraw/verify-otp` | `{otp, email?, two_factor_code?}` | `201` Transaction, `status: "pending"`. The amount moves from the wallet to the hold account. |
| POST | `/api/user/withdraw/resend-otp` | `{}` | `{email, expires_in}` (60 s cooldown) |

Rules (422 `message` / `errors`):

- `invalid_amount`, `below_minimum` (network `min_amount`), `below_fee`, `insufficient_funds`.
- `above_max_per_request`, `pending_limit` (`max_pending_per_user`), `daily_limit` (`max_per_24h`, which counts
  pending, approved and completed).
- `not_whitelisted`: on-chain networks need a verified whitelist address.
- `uid_not_connected`: internal transfers must target one of the user's approved UIDs on that exchange, when
  `only_connected_uid` is on.
- `wallet_review_required`: when `withdraw.review.required_for_onchain` is on.
- `captcha_failed`: when `TURNSTILE_SECRET_KEY` is set; send `cf_turnstile_response`.

After that, the admin decides (`src/api/admin.md`):

- `pending → approved` (on-chain id required) `→ completed`, or `pending → rejected` (refunded to the wallet).
- The user receives an in-app notification and a `withdrawal-status` e-mail at every step.

## Whitelist addresses and on-chain wallet review

| Method | Path | Request | `data` |
|---|---|---|---|
| GET | `/api/user/whitelist-addresses` | — | `[{id, network, chain, address, label, verified, verified_at, created_at}]` |
| POST | `/api/user/whitelist-addresses` | `{network\|chain, address, label?}` | `201` address, plus `otp_required` (a code is mailed) |
| POST | `/api/user/whitelist-addresses/batch` | `{addresses: [{network, address, label}]}` (≤10) | `{addresses, otp_required}` |
| POST | `/api/user/whitelist-addresses/verify-otp` | `{otp}` | The verified addresses |
| GET / PUT / DELETE | `/api/user/whitelist-addresses/{id}` | PUT `{label}` | Address / `deleted`. Answers 409 `address_in_use` while a pending withdrawal uses it. |
| DELETE | `/api/user/whitelist-addresses/batch` | `{ids}` | `{deleted}` |
| GET | `/api/user/wallet-reviews` | — | `data: [review]` plus a top-level `limits: {max_mb, max_seconds}`, as in the source |
| POST | `/api/user/wallet-reviews` | `{whitelist_address_id}` (verified) | `201 {id, status: "awaiting_video", network, address, code: "BCT-XXXXXX", …}` |
| POST | `/api/user/wallet-reviews/{id}/code` | — | `{code, phrase}`: the code that must be visible in the video |
| POST | `/api/user/wallet-reviews/{id}/video` | multipart `video` (MP4/MOV) + `seconds` | Review `status: "pending"` and `ticket_id`. A `wallet_verification` support ticket opens automatically. |

## Exchange accounts (UID links)

| Method | Path | Request | `data` |
|---|---|---|---|
| GET | `/api/exchanges` | `?paginate=false&broker_type` | `[Exchange]` (active ones) |
| GET | `/api/exchanges/available` · `/api/exchanges/count` · `/api/exchanges/{id\|slug}` | — | `[Exchange]` · `{total, crypto, forex}` · Exchange |
| GET | `/api/public/exchange-guides` | — | `[{slug, name, kind, logo, tutorial_url, uuid_guide_url, ref_code, signup}]` |
| GET | `/api/public/brokers` | — (no auth) | `{brokers: [{slug, name, kind, logo, sort, highlight, ib_share_pct, payout_cadence, payout_time, payout_time_en, partner_code, signup_url, ib_code, ib_url, per_lot_usd, account_types: [{key, name, name_en, per_lot_usd, note, note_en, default}], replaces: {codes, links, ib_codes, ib_links}, updated_at}], updated_at}`. Active offered brokers in admin order. `Cache-Control: public, max-age=60, stale-while-revalidate=300` + weak `ETag` (304 on `If-None-Match`); cached in memory until an admin edit. Read by `assets/js/broker-live.js` (site) and the /app connect flow. |
| GET | `/api/user/exchanges` | — | `[Exchange + connections: [status…]]` |
| GET | `/api/user/user-exchanges` | — | `{data: [UserExchange], total_volume}` |
| POST | `/api/user/user-exchanges` | `{exchange_id, uid, wallet_address?}` (crypto exchanges) | `201` UserExchange `pending`. Errors: 409 `uid_taken`; 422 `exchange_id: use_forex_endpoint`. |
| GET | `/api/user/user-exchanges/{id}` | — | UserExchange (404 `Connection not found.`) |
| GET | `/api/user/user-exchanges/{id}/history` | — | `{connection, transactions, periods: [{period, volume, cashback, credited, source}]}` |
| GET | `/api/user/user-exchanges/volume-stats` | — | `[{exchange_id, name, volume}]` |
| PUT | `/api/user/user-exchanges/{id}` | `{uid, wallet_address}` (pending only) | UserExchange |
| POST | `/api/user/user-exchanges/{id}/reconnect` | `{uid?}` (rejected or inactive only) | UserExchange back to `pending` |
| DELETE | `/api/user/user-exchanges/{id}` (alias `DELETE /api/exchanges/{id}`) | — | `deleted`. Approved links answer 409 `contact_support_to_remove`; links with history become `inactive`. |
| POST | `/api/exchanges/{id}/sync` | — | `202 {queued}`: re-runs the partner-API UID check when an adapter is configured |
| PUT | `/api/exchanges/{id}/wallet` | `{wallet_address, blockchain?}` | UserExchange |
| POST | `/api/exchanges/validate-api` | — | `422 auto_connect_unavailable`. API-key ("auto") connections are not offered; links are verified with partner APIs instead. |

- **Exchange:** `{id, order_id, name, ref_code, slug, broker_type, allow_connect, logo, tutorialUrl, uuidGuideUrl,
  description, auto_rate, manual_rate, spot/future maker/taker fees, volume_24h, active_trader, detail, rating,
  auto_link, connection_fields, status, website, created_at, updated_at}`.
- **UserExchange:** `{id, user_id, uid, status: pending|approved|rejected|inactive, connection_type, reject_reason,
  spot_rate, futures_rate, total_exchange_cashback_amount, total_backcom_cashback_amount, trading_volume,
  exchange: {id, name, logo, slug, auto_rate, manual_rate}, pending: {volume, rebate, since, auto_paid},
  last_cashback_at, created_at, updated_at}`.

## Forex accounts

| Method | Path | Request | `data` |
|---|---|---|---|
| GET | `/api/user/user-forex-exchanges` | — | `[{id, status, rebate_earned, trading_lots, trading_volume, connection_data, email_verified, exchange: {id, name, logo, slug}, pending: {included, amount}, …}]` |
| GET | `/api/user/user-forex-exchanges/available-exchanges` | — | `[Exchange]` (forex) |
| POST | `/api/user/user-forex-exchanges` | `{exchange_id, connection_data: {client_uid\|mt5_account\|mt4_account\|account\|account_id\|uid\|login, email?}}` | `201` account `pending`. 409 `fx_account_taken`. |
| GET / PUT / DELETE | `/api/user/user-forex-exchanges/{id}` | PUT `{connection_data}` (pending or rejected) | Account (404 `Resource not found.`) |
| GET | `/api/user/user-forex-exchanges/{id}/rebates` | — | `[{synced_at, period, volume, lots, rebate, source}]` |
| POST | `/api/user/user-forex-exchanges/{id}/resend-email` · `/verify-email` | verify: `{code}` | Mails / checks a 6-digit code (`email_verified: true`) |
| GET | `/api/user/user-forex-exchanges/vantage-check` | `?email` | `{state: "unavailable"}` (no Vantage API) |

## Notifications

| Method | Path | `data` |
|---|---|---|
| GET | `/api/user/notifications` | `[{id, type, title, message, read, created_at, exchange, exchange_logo, link}]`, newest first, max 100 |
| PATCH | `/api/user/notifications/{id}/read` | — |
| PATCH | `/api/user/notifications/read-all` | `{updated}` |

Types: `cashback, deposit, deduct, withdraw_pending, transaction_approved, transaction_rejected,
transaction_completed, exchange_approved, exchange_rejected, forex_approved, forex_rejected, ticket_reply,
wallet_verified, wallet_rejected, reward, referral_reward, announcement`.

## Rewards, check-in and events

| Method | Path | Request | `data` |
|---|---|---|---|
| GET | `/api/user/checkin/config` | — | `{max_streak, points_per_day: {"1": …}}` (setting `rewards.checkin`) |
| GET | `/api/user/checkin/status` | — | `{streak, last_checkin (YYYY-MM-DD, GMT+7), checked_in_today, next_reset}` |
| POST | `/api/user/checkin` | — | `{streak, today: {day, points}, points}`. Answers 409 `already_checked_in`. Missing a day resets the streak; it cycles after `max_streak`. |
| GET | `/api/user/events` | `?group_by=claim_status` | `{claimable: [{event, status, reason}], unclaimable: [...], claimed: [...]}`; without the parameter, `[event + claimed]` |
| POST | `/api/user/events/{id\|slug}/claim` | — | `{event_id, points, balance}`. Errors: 409 `already_claimed`; 422 `event_not_active` / `condition_not_met`. `is_check` events verify Telegram membership through the bot. |
| GET | `/api/user/redemption/inventory` | — | `[{id, slug, type: swag\|cash, name, en_name, point, cash_amount, unit, stock, redeemed_count, remaining_stock, user_redeemed_count, user_remaining_limit, thumbnail, status, available_country, …}]` |
| POST | `/api/user/redemption/redeem` | `{item_id, quantity?, recipient_info?}` | `201 {id, status, points_spent, points, transaction_id}`. Cash items credit the wallet immediately (`Complete`); swag items start at `Pending`. Errors: 422 `insufficient_points`, `out_of_stock`, `limit_reached`, `not_available_in_country`. |
| GET | `/api/user/redemption/history` | — | `[{id, item, type, points, quantity, status, note, created_at}]` |
| GET | `/api/user/exness-turbo` | — | `{program: null, …, note: "not_enabled"}` (the Turbo program is not part of v1) |

## Referral

| Method | Path | `data` |
|---|---|---|
| GET | `/api/user/referral/reward-summary` | `{total_referred_users, total_volume, total_reward, claimed_reward, pending_reward, referral_config: {referral_reward_per_million, referral_max_volume_millions, min_volume}, referral_code, referral_link}` |
| GET | `/api/user/referral/referred-users` | `[{id, uid, name, email (masked), joined_at, volume, reward, claimed}]` |
| POST | `/api/user/referral/claim-reward` | `{total_claimed, transaction_id}`. The wallet is credited with `type: referral_reward`. Answers 422 `nothing_to_claim`. |

- **Reward per referred user:** `min(volume, max_volume_millions × 1M) / 1M × reward_per_million`, counted once the
  user's volume (crypto plus forex) reaches `min_volume_usd`.
- **Rates:** the defaults are in setting `rewards.referral`; a per-user override is set by an admin.
- **Referral code:** sign-up takes `referral_code` (or `ref`) on `POST /api/auth/register`.

## Telegram (server/lib/telegram-bot.mjs)

The old site linked through a Telegram Mini App (`?startapp=`); ours uses the bot's `/start <token>`
(docs/research/rea/telegram-bot/LEDGER.md TG-3/TG-4).

| Method | Path | Request | `data` |
|---|---|---|---|
| POST | `/api/auth/create-telegram-link-token` | — | `{token, bot_url: "https://t.me/<bot>?start=<token>", bot_username, expires_in: 600, expires_at}`. One-time, 10 minutes; a new token cancels the older one. 503 `telegram_not_configured`; 429 after 10 per 10 min; 403 under view-as. |
| POST | `/api/auth/unlink-telegram` | `{password}` (required when the account has a password) | `{}`, message `Telegram disconnected`. 422 `password: required|invalid`. The bot tells the chat it was unlinked. |
| GET | `/api/user/telegram` | — | `{configured, bot_username, bot_url, linked, telegram_id, telegram_username, linked_at, blocked, categories: [{key: rebate|withdraw|account|ticket|reward|announcement, enabled}]}` |
| PUT | `/api/user/telegram` | `{categories: [{key, enabled}]}` | Same as GET. Off = no Telegram message for that category (the in-app row is still written). |

The profile's `telegram_id` / `telegram_username` are set when the bot links the chat. The app polls `GET /api/user/telegram`
every 3 s while the link dialog is open.

## Support tickets

| Method | Path | Request | `data` |
|---|---|---|---|
| GET | `/api/user/tickets` | — | `{tickets: [{id, subject, category, status, unread, created_at, updated_at}], unread}` |
| POST | `/api/user/tickets` | `{subject ≤200, category: general\|account\|withdraw\|rebate\|wallet_verification, content ≤5000}` | `201` ticket with `contents` |
| GET | `/api/user/tickets/{id}` | — | Ticket + `contents: [{author: you\|staff\|system, content, created_at}]` + `wallet_review` (404 `Ticket not found.`) |
| POST | `/api/user/tickets/{id}/contents` | `{content}` | Ticket; status goes back to `open` |
| PUT | `/api/user/tickets/{id}` | `{status: "closed"}` | Ticket |

## Content, tools and files

| Method | Path | `data` |
|---|---|---|
| GET | `/api/posts?page&per_page` | `{posts: [Post without content], pagination}` |
| GET | `/api/posts/featured?limit` · `/api/posts/search?q` · `/api/posts/category/{slug}` | Same list shapes |
| GET | `/api/posts/{slug}` · `/api/posts/{slug}/related?limit` | Post (`views` +1) · `[Post]` |
| GET | `/api/post-categories` | `[{id, name, slug, description, order}]` |
| GET | `/api/config/event-types` | `{checkin, social, referral, custom}` |
| GET | `/api/market/ticker` | `{quotes: [{key, price, changePct}] (22), updatedAt, stale}`: 30 s cache over Binance public REST; 503 `ticker_unavailable` lets the client fall back |
| GET | `/api/storage-file/{path}` | The uploaded file. Public uploads are cached immutable; private ones (proofs, review videos) go only to the owner or staff. |
| POST | `/api/view-as/end` | Ends an admin view-as session |

## Not implemented in v1

These answer with an explicit status so the app can show its fallback:

- Academy (`/api/user/academy/*`, 404).
- Telegram login and the Mini App (`/api/auth/telegram-login`, `/api/auth/link-telegram-with-token`, 404). Linking uses the bot instead (below).
- Exness Turbo (`not_enabled`).
- Vantage check (`unavailable`).
- API-key auto connections (`422 auto_connect_unavailable`).
