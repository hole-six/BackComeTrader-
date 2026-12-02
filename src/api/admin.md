# API contract: admin endpoints (`/api/admin/*`)

Served by `server/routes/admin-core.mjs`, `admin-finance.mjs`, `admin-content.mjs`, `admin-ops.mjs` (notifications, leads inbox, system live/history, forex card) and `admin.mjs` (notify). Paths
follow app.backcom.io's admin services (REA: `docs/research/rea/admin/api-admin.json`, `state-machines.md`,
`LEDGER.md` ADM-1…96). The source's response shapes are inferred from what its UI reads (ADM-91). The shapes below are
the ones this server returns, and the /admin front-end should code against them.

## Conventions

- Same envelope, cookie session, CSRF (`Origin` must equal the site origin), dates and pagination as `src/api/user.md`.
  List payloads put rows under a resource key: `users`, `transactions`, `user_exchanges`, `events`,
  `reward_inventories`, `campaigns`, `posts`, `categories`, `exchanges`, `items`. The `pagination` object is next to it.
- **401** without a session. **403 `forbidden`** without the permission. **403 `root_admin_only`** for root-only
  actions.
- Multipart updates may use the source's spoofing: `POST /api/admin/x/{id}?_method=PUT` (also `PATCH`/`DELETE`).
- Every write is recorded in the append-only, hash-chained audit log (`GET /api/admin/audit-log`).
- Every money movement is one balanced double-entry ledger posting in integer cents with an idempotency key.

## Roles and permissions

| Role | How it is granted | Scope |
|---|---|---|
| `admin` | Every verified address in `ADMIN_EMAILS`, or `role=admin` set by the root | The full panel except the root-only actions |
| `staff` | `role=staff` (root) | Read users, wallets and transactions; verify UID links; consult and FB leads; tickets; events, campaigns, posts, rewards delivery; referrals (read); affiliate data (read); dashboard |
| `editor` | `role=editor` (root) | Posts and categories as drafts only (403/422 `editor_cannot_publish`, `editor_cannot_edit_published`); exchanges (read) |
| root | `ROOT_ADMIN_EMAIL`, else the first `ADMIN_EMAILS` entry | Admin, plus: wallet adjustments, affiliate import, crypto batch approval (all three need an e-mailed code), e-mail change, view-as, granting roles |
| wallet reviewer | `WALLET_REVIEWERS` (comma list); when empty, any admin | `/api/admin/wallet-reviews*` |

With `ADMIN_REQUIRE_2FA=true`, every staff, editor and admin account must have TOTP enabled; otherwise it gets
`403 two_factor_setup_required`.

`GET /api/admin/me` returns `{user, role, root, permissions[]}`. The UI uses it to gate the sidebar.

### Root money-operation codes

1. `POST …/adjust-code`, `…/approve-code` or `/api/admin/affiliate/import-code` mails a 6-digit code to the root's
   own address. The response is `{sent_to (masked), expires_in: 600}`.
2. The code is valid for 10 minutes and works once, with at most 5 attempts.
3. It is **bound** to the exact operation: wallet + direction + amount; batch + amount + rows; or exchange + period +
   file SHA-256 + valid rows + total.
4. Submitting a different amount or file answers `422 invalid_code`.

## Dashboard, system, audit, settings, integrations

| Method | Path | Perm | Notes |
|---|---|---|---|
| GET | `/api/admin/dashboard/home` | dashboard.read | `{pending: {withdrawals, crypto_batches, crypto_connections, forex_connections, failed_jobs_24h}, today: {cashback, paid_out: {value, prev, requests}, new_users: {value, prev, logged_in}, new_connections}, flow_30d: [{date, in, out}], by_exchange: [{exchange, logo, cashback, users}], recent: [...], lifetime: {...}, monthly: [{month, volume, cashback}]}` |
| GET | `/api/admin/system` | system.read | `{server: {node, uptime, uptime_s, rss_mb, heap_mb, disk_pct, disk_free_gb, build}, db: {ok, ms, engine}, redis: {configured: false, ok: false}, queue: {waiting, failed_24h, last_error, stuck, failed_last}, jobs, ledger, exchanges: [{name, slug, status, api: ok\|off\|none, daily, mode, last_batch, users}], forex: [{name, configured, check, last_sync}], sessions: [], status: {ok, warn, err}, ram_pct, disk_pct, load, queue_waiting, errors_24h, pending, sessions_disconnected}` (the UI fields come from `server/routes/admin-ops.mjs`) |
| GET | `/api/admin/system/live` | system.read | `{at, cpu, load, cores, ram_pct, ram_app_mb, net_in: null, net_out: null, db_ms, queue: {waiting, stuck, disk_pct}}`, polled every 3 s by /admin/system |
| GET | `/api/admin/system/history` | system.read | `?range=5m\|1h\|24h\|7d` → `{range, points: [{t, cpu, ram}]}` from in-memory samples (one a minute, since the last restart) |
| GET | `/api/admin/notifications` | dashboard.read | Header bell + sidebar counts: `{items: [{title, text, href, icon, tone, count}], counts: {"/admin/requests": n, …}, total}` over pending withdrawals, crypto batches, crypto/forex links, wallet reviews, open tickets, new leads, undelivered rewards and failed jobs |
| GET | `/api/admin/dashboard/forex` | dashboard.read | Forex IB card from imported broker reports (30 days): `{brokers: [{name, rebate_cents, lots, peak_accounts, last_sync}], series: [{date, by: {broker: cents}}], totals: {rebate_cents, rebate, rebate_delta, lots, lots_delta}, top}` |
| GET | `/api/admin/analytics/ga` | dashboard.read | `{error: "not_configured"}` (GA4 is not in v1; the dashboard shows its setup card) |
| GET / POST | `/api/admin/system/jobs` | system.read / settings.write | GET `?part=logs&job=` gives the run log. Each job also has `name, schedule, next_at, last_status, last_at, fails_24h, running` for the UI. POST `{key: crypto_weekly\|uid_autocheck\|cleanup, action: run\|enable\|disable}`. |
| GET | `/api/admin/audit-log` | audit.read | `?target_type&target_id&actor_id&action&page` → `{items: [{id, actor_id, actor_email, action, target_type, target_id, payload, ip, created_at, prev_hash, hash}], pagination}` |
| GET | `/api/admin/audit-log/verify` | audit.read | `{audit: {ok, rows, brokenAt}, ledger: {ok, total, unbalanced, drift}}` |
| GET / PUT / DELETE | `/api/admin/settings` | settings.read / write | GET → `[{key, value, default, updated_at, updated_by}]`. PUT `{key, value}`. DELETE `{key}` resets to the default. Changes take effect within 30 s. |
| GET | `/api/admin/integrations` | integrations.read | `{core: [{id, name, configured, keys: [{key, set}]}], exchanges: [{id, exchange, name, kind, mode: api\|csv_import, capabilities, docs, configured, keys}]}`. Key values are never returned. |
| POST | `/api/admin/integrations/{provider}/check-uid` | links.decide | `{uid}` → the partner API's answer (`linked`, volumes…) |
| GET | `/api/admin/telegram` | integrations.read | `{configured, token_set, bot_username, webhook_secret_set, admin_chat_set, admin_chats, mode, webhook: {set, matches, pending_update_count, last_error_date, last_error_message} | null, webhook_url (path masked), webhook_set_at, last_update_at, linked_users, recent_chats: [{chat_id, type, title, linked, blocked, is_admin_chat, last_seen_at}]}`. The token and secret are never returned. |
| POST | `/api/admin/telegram/webhook` | settings.write | setWebhook (secret path + `secret_token`) + setMyCommands (VI, EN). 503 `telegram_not_configured`, 422 `telegram_webhook_secret_missing`, 502 `telegram_error`. Audited. |
| POST | `/api/admin/telegram/test` | settings.write | Test message to every `TELEGRAM_ADMIN_CHAT_ID` → `{results: [{chat_id, ok, error?}]}`. 422 `telegram_admin_chat_missing`. 5/min. Audited. |
| POST | `/api/admin/telegram/broadcast` | broadcast.send | `{text ≤3500, locale?: vi|en, dry_run?}` → `{recipients}` (dry run) or 202 `{id, queued}`. Linked users with `announcement` on; also an in-app notification. 5/hour. |
| POST | `/api/telegram/webhook/{secret path}` | Telegram | 401 unless the path and `X-Telegram-Bot-Api-Secret-Token` match `TELEGRAM_WEBHOOK_SECRET`. Exempt from the Origin check. |
| POST | `/api/admin/uploads` | any content perm | multipart `file` (PNG/JPEG/WebP/GIF ≤5 MB, checked by magic bytes) + `folder` → `{path, url, mime, size}` |

Setting keys and their defaults (`server/lib/settings.mjs`):

- `withdraw.networks`, `withdraw.limits {max_pending_per_user, max_per_request, max_per_24h, only_connected_uid}`.
- `withdraw.review {required_for_onchain, max_video_mb, max_seconds, retention_days}`.
- `withdraw.audit {enabled, from_amount, from_risk_score}`.
- `crypto.payout {monday_time}`.
- `rewards.checkin {max_streak, points[]}`, `rewards.referral {reward_per_million, max_volume_millions, min_volume_usd}`.
- `general`, `system.jobs`, `treasury.balances {exchanges: [{exchange, balance}], updated_at}` (feeds the proof of
  reserve).

## Users

| Method | Path | Perm | Notes |
|---|---|---|---|
| GET | `/api/admin/users` | users.read | `?page&per_page(20)&sort_by=created_at\|last_login_at\|email&sort_direction&status&tier=basic\|vip\|vip1..3&role&segment=new7\|unverified\|no_exchange\|has_cashback\|has_balance\|dormant&search\|email\|name` → `{users: [UserRow], pagination}` |
| GET | `/api/admin/users/select` | users.read | `?q&limit` → `[{id, uid, name, email, avatar}]` |
| GET | `/api/admin/users/overview` | users.read | `{total, vip, new: {d7, d30}, signups, active: {d7, dormant30}, wallets: {total, holders, max}, verified, twofa, telegram, funnel: [{key, label, count}], countries, top_customers}` |
| GET | `/api/admin/users/{id}` | users.read | UserRow + `wallet {id, balance, hold}`, `points`, `referrals_count` |
| PUT | `/api/admin/users/{id}` | users.write (role: root) | `first_name, last_name ≤100, gender, birth, country ≤10, phone/zalo ≤20, facebook URL ≤500, address ≤500, email_notifications, tier, status: active\|inactive\|suspended, role: user\|staff\|editor\|admin` |
| DELETE | `/api/admin/users/{id}` | users.write | Soft delete (`status=deleted`, sessions ended). Answers 409 `wallet_not_empty`. |
| GET / POST | `/api/admin/users/{id}/ban` | users.read / users.ban | POST `{action: ban\|unban, reason ≥3 (presets), note?}`. A ban sets `suspended` and signs the user out; the history is kept. |
| POST | `/api/admin/users/{id}/email` | root | `{email, reason ≥3}`. The address must be verified again; the Google link and all sessions are cleared; the change is logged. |
| POST | `/api/admin/users/{id}/view-as` | root | `{token, url: "/api/view-as/start?token=…", expires_at, read_only: true}`. Open `url` in a new tab: 30 minutes, read-only, `/api/user/*` only. |
| GET | `/api/admin/users/{id}/attribution` | users.read | `{method, first, last, referred_by}` |
| GET | `/api/admin/users/{id}/cashback-withdrawal-history` | transactions.read | `{transactions, pagination}` |

**UserRow:** `{id, uid, name, first_name, last_name, email, avatar, role, stored_role, status, country, tier, phone,
zalo, facebook, address, gender, birth, email_verified_at, two_factor_enabled, telegram_username, referral_code,
referred_by, email_notifications, google_linked, has_password, exchanges_count, approved_exchanges_count,
forex_connections, trading_volume, total_backcom_cashback_amount, total_exchange_cashback_amount, wallet_balance,
ban: {reason, at}|null, created_at, updated_at, last_login_at, last_login_ip}`.

## Wallets and manual adjustments

| Method | Path | Perm | Notes |
|---|---|---|---|
| GET | `/api/admin/wallets` | wallets.read | `{wallets: [{id, user_id, user, balance, hold, currency, status, …}], pagination}` |
| GET | `/api/admin/wallets/{id}` | wallets.read | Wallet + `ledger: [{entry_id, kind, amount, memo, ref_type, ref_id, created_at}]` |
| GET | `/api/admin/wallets/user/{userId}` | wallets.read | Wallet (created on first access) |
| POST | `/api/admin/wallets` · `/api/admin/wallets/users` | wallets.read | `{user_id}` · `{user_ids}` → ensure wallets exist |
| POST | `/api/admin/wallets/{id}/adjust-code` | root | `{direction: credit\|deduct, amount, user_exchange_id?, note}` → code mailed |
| PUT | `/api/admin/wallets/{id}` | root | `{amount, type: cashback\|deposit\|withdraw, note ≤500 (required), request_id (8–100 chars, idempotency key), email_code, user_exchange_id?}` → Wallet + `transaction`. Errors: 409 `already_applied` (same `request_id`); 422 `insufficient_funds` for a deduction larger than the balance. |

## Transactions and withdrawals

| Method | Path | Perm | Notes |
|---|---|---|---|
| GET | `/api/admin/transactions` | transactions.read | `?type&status&exchange_id&user_id&network&source&username\|search&address&date_from&date_to&sort_by=created_at\|amount\|status&sort_order&page&per_page` → `{transactions: [Transaction + user {id, name, username, email}, user_exchange_uuid, audited_at, decided_by, decided_at, idem_key], pagination}`. `amount` is unsigned; `direction` (`credit`\|`debit`) gives the sign. `whitelist_address` is `{id, network, address}`. |
| GET | `/api/admin/transactions/overview` | transactions.read | `?range=7d\|30d\|90d\|12m\|all` → `{totals: {cashback, withdraw, referral_reward, deposit}, counts: {cashback, withdraw, referral_reward, deposit}, status_counts, by_exchange: [{id, name, logo, amount, count}], top_users: [{id, name, username, email, amount}], daily}` |
| PATCH | `/api/admin/transactions/{id}/status` | withdrawals.decide | `{status: approved\|rejected\|completed, onchain_transaction_id (1–255, required to approve), note ≤1000 (reject reason shown to the user)}` |
| GET | `/api/admin/transactions/export-monthly-report` | transactions.read | `?start_date&end_date` → `.xlsx` attachment (one row per transaction) |

The withdrawal state machine (`server/services/money.mjs`, state-machines.md §1):

| From → to | Ledger effect | User sees |
|---|---|---|
| (request + OTP) → `pending` | wallet → hold | `withdraw_pending` notification and e-mail |
| `pending` → `approved` (on-chain id) | hold → `sys:payout` (amount − fee) + `sys:fees` (fee) | `withdrawal-status` e-mail "Approved" |
| `approved` → `completed` | none (confirmation) | e-mail "Completed" |
| `pending` → `rejected` (note) | hold → wallet (refund) | e-mail "Rejected" with the reason |
| anything else | 409 `invalid_transition` | — |

When `withdraw.audit.enabled` and the amount is ≥ `from_amount` (or the risk score is ≥ `from_risk_score`), approval
answers `409 audit_required` until the audit file was opened with `?mark=1`. Bulk approve/reject is a client loop
over the PATCH; rows that are not pending get 409.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/payout-audit/overview` | `{pending: {count, total, oldest_at, by_network, risk_levels}, status: {pending\|approved\|completed\|rejected: {count, total}}, paid: {d7, d30, daily}, audit}` |
| POST | `/api/admin/payout-audit/risk` | `{ids}` → `{risk: {[id]: {score, level, top[]}}}` |
| GET | `/api/admin/payout-audit/{id}[?mark=1]` | `{request, user, risk: {score, level, flags: [{severity, code, title, detail}]}, ledger: {cashback, deposits, referral, rewards, withdrawals, deducts, expected, wallet_balance, hold, diff, ok, tolerance}, cashback, withdrawals, connections, addresses, linked: {address_shared_users, address_withdraw_users, same_ip_users, shared_exchange_uids}, generated_at}`. `mark=1` (withdrawals.decide) records `audited_at`. |
| GET | `/api/admin/proof-of-reserve` | `{updated_at, reserve_total, customer_wallets_total, coverage: sufficient\|tight\|short, exchanges: [{exchange, balance, share}]}` from setting `treasury.balances` |
| GET | `/api/admin/networks` | setting `withdraw.networks` |

**Risk score:** each flag adds High +30, Medium +12 or Low +4, capped at 100. A score of 60 or more is `high`, 25 or
more is `medium`.

| Severity | Flags |
|---|---|
| High | account younger than 3 days; ledger mismatch; amount above everything ever credited; address used by another account |
| Medium | more than 3× the median prior withdrawal; first withdrawal; shared login IP; UID also linked by another account; address added less than 24 h ago |
| Low | 2FA off; withdrawal within 1 h of a credit |

## UID-link and forex verification queues

| Method | Path | Perm | Notes |
|---|---|---|---|
| GET | `/api/admin/user-exchanges` | links.read | `?status&user_id&exchange_id&created_from&created_to&search&sort_direction&page&per_page` → `{user_exchanges: [UserExchange + user, wallet: {id, balance, hold, balance_cents} or null, auto_check, decided_by, decided_at], pagination}`. `auto_check` is the partner API's answer when an adapter is configured. |
| PATCH | `/api/admin/user-exchanges/{id}/status` | links.decide | `{status: approved\|rejected\|inactive, reject_reason (1–1000, required to reject; shown to the user)}`. Transitions: pending→approved\|rejected, approved→inactive\|rejected, inactive→approved, rejected→approved; the user's reconnect moves rejected→pending. The user gets a `uid-link-status` e-mail and a notification. |
| PUT | `/api/admin/user-exchanges/{id}` | links.decide | `{spot_rate, futures_rate}` (0–100 or null = default). This is the per-link rebate override (the source's "% hoàn Binance"). |
| DELETE | `/api/admin/user-exchanges/{id}` | links.decide | Deleted, or `deactivated` when the link has transactions or affiliate rows |
| GET | `/api/admin/user-forex-exchanges` · `/{id}` · `/{id}/sync-history` | links.read | Same filters; rows have `account_number`, `connection_data`, `rebate_earned`, `trading_lots` |
| PATCH | `/api/admin/user-forex-exchanges/{id}/status` | links.decide | Same as crypto |
| POST | `/api/admin/user-forex-exchanges/{id}/sync` · `/sync-bulk` | links.decide | `422 csv_import_only` (no broker has a public API; use the affiliate import) |
| DELETE | `/api/admin/user-forex-exchanges/{id}` | links.decide | Same as crypto |

## Affiliate data, rebate calculation and crediting

| Method | Path | Perm | Notes |
|---|---|---|---|
| POST | `/api/admin/affiliate/preview-excel` | affiliate.read | multipart `file` (.xlsx/.csv/.tsv ≤10 MB; legacy .xls → 415 `xls_not_supported`), `exchange_id`, `import_time_from`, `import_time_to` (`YYYY-MM-DD`, from ≤ to) → `{exchange: {id, name, broker_type, rules}, period, rows: [{row, rows, uid, fee_profit, trading_volume, lots, acc_fee, status: valid\|no_user\|duplicate_period\|zero\|invalid, user, link_id, fee_change, cashback, exchange_rebate, capped, wallet_amount, duplicate: {current_total, new_total, found_in, source}}], totals: {rows, valid, will_update, issues, volume, cashback}, bound}` |
| POST | `/api/admin/affiliate/import-code` | root | Either the same multipart as the preview, or JSON `{bound}` from the preview → code mailed. Answers 422 `nothing_to_import`. |
| POST | `/api/admin/affiliate/import-excel` | root | The same multipart + `email_code` → `{imported, duplicate_period, skipped, failed, wallet_credited, users_credited, rows, failed_rows: [{row, uid, user, wallet_added, reason, existing_range, found_on_exchange}], import_id}` |
| GET | `/api/admin/affiliate/imports` | affiliate.read | Import history |
| GET | `/api/admin/affiliate-data` | affiliate.read | `?exchange_id (required)&search&sort_by=total_refs\|total_volume&sort_order&page&per_page` → `{data: [{inviter, total_refs, total_volume, total_cashback, total_acc_fee}], pagination}` |
| GET | `/api/admin/affiliate-data/{userId}` | affiliate.read | `{inviter, summary, user_exchanges: [{exchange, uid, trading_volume, acc_fee, cashback, affiliate_data_count}], rows}` |
| POST | `/api/admin/affiliate-data/sync/{exchangeId}` | payouts.build | `{period_from?, period_to?}` (default: last Monday–Sunday, GMT+7). Fetches commission from the partner API and builds the pending batch. Answers 422 `integration_not_configured` / `commissions_not_supported`. |

**Report columns** are matched by header, case-insensitive, in the first 25 rows:

- UID: `uid`, `client uid`, `account`, `login`, `mt5 account`, …
- Commission: `commission`, `fee profit`, `reward`, `rebate`, …
- Volume: `volume`, `trading volume`, `turnover`.
- Lots: `lots`.
- Fees paid: `fee`, `trading fees`, `acc fee`.

Duplicate UIDs within one file are summed. Rows starting with "Total" are ignored. Amounts accept `1,234.56`,
`1.234,56` and `$7.96`.

**Rebate rules** (`server/lib/rebates.mjs`, stored per exchange in `rebate_rules`, seeded from
`src/data/brokers.json`):

- Crypto: `fee = acc_fee`, or `commission × 100 / commission_pct`; `credit = fee × backcom_pct / 100`, capped at the
  commission. A per-link `spot_rate` replaces `backcom_pct`. Exchanges with `backcom_pct = 0` (BingX, KuCoin, Bitunix)
  pay their users themselves: `mode: auto`, recorded only.
- Forex: `credit = commission × ib_share_pct / 100` (Exness and most brokers 100 %, XM 90 %), or
  `lots × per_lot_usd` for fixed offers (IC Markets $4/lot), capped at the commission.

**Idempotency:** each credit uses the key `aff:{exchange}:{uid}:{from}:{to}`, shared by file imports and API
batches. `affiliate_data` is unique on `(exchange_id, uid, period_from, period_to)`, and an overlapping period is
reported as `duplicate_period`. A row that fails rolls back alone; the others still import.

## Crypto payout batches

| Method | Path | Perm | Notes |
|---|---|---|---|
| GET | `/api/admin/crypto-payouts` | affiliate.read | `[{id, period, period_from, period_to, exchange, exchange_id, status: pending\|approved\|rejected, users, volume, commission, backcom_amount, split, built_at, processed_at}]` |
| GET | `/api/admin/crypto-payouts/{id}` | affiliate.read | Batch + `rows: [{user, uid, volume, commission, fee, exchange_rebate, backcom_credit, status: pending\|credited\|duplicate_period\|skipped\|error\|recorded, transaction_id}]` |
| POST | `/api/admin/crypto-payouts` | payouts.build | `{exchange_id\|exchange, period_from?, period_to?}` → build or rebuild. Answers 409 `batch_locked` once approved or rejected. |
| POST | `/api/admin/crypto-payouts/{id}/approve-code` | root | Code bound to batch + amount + pending rows |
| POST | `/api/admin/crypto-payouts/{id}` | payouts.build; approve = root | `{action: rebuild\|reject\|approve, email_code}` |
| GET | `/api/admin/exness-turbo` | affiliate.read | `[]` (`not_enabled`) |

The Monday 09:00 (GMT+7) job `crypto_weekly` syncs and builds batches automatically for every exchange whose adapter
supports commissions.

## Referrals

| Method | Path | Perm | Notes |
|---|---|---|---|
| GET | `/api/admin/referrals/users-with-referrals` | referrals.read | `?search&sort_by=created_at\|email\|referrals_count&sort_direction&page&per_page` → `{current_page, data: [{id, uid, name, email, referrals_count}], total, per_page, last_page}` (Laravel shape, as in the source) |
| GET | `/api/admin/referrals/user/{userId}/details` | referrals.read | `{user, summary: {total_referred_users, total_volume, total_reward, claimed_reward, pending_reward}, config: {reward_per_million, max_volume_millions, custom}, referred_users: [...]}` |
| PUT | `/api/admin/referrals/user/{userId}/config` | referrals.write | `{reward_per_million, max_volume_millions}` |

## Wallet reviews (on-chain address video check)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/wallet-reviews` | `?status=pending\|awaiting_video\|approved\|rejected\|expired` → `{gdrive: {connected: false, storage: "local"}, limits, items: [{id, status, user, network, address, code, video: {seconds, size_mb}, approved_uids: [{exchange, uid}], shared_with_accounts, reason, ticket_id, decided_at, created_at}]}` |
| GET | `/api/admin/wallet-reviews/{id}/video` | Streams the video. Each view is audit-logged. |
| POST | `/api/admin/wallet-reviews/{id}/decide` | `{approve: true}` or `{approve: false, reason}`. Approval answers 409 `watch_video_first` until this reviewer has opened the video. The linked ticket is closed and the user is notified. |

Videos are stored under `UPLOAD_DIR`, not in Google Drive (the source used Drive).

## Catalogue and content

| Method | Path | Perm | Notes |
|---|---|---|---|
| GET | `/api/admin/brokers` · `/api/admin/exchanges/filter` | exchanges.read | Master brokers · `[{id, name, slug, logo, broker_type, status}]` |
| GET | `/api/admin/exchanges` | exchanges.read | `?paginate=false&status&broker_type&broker_id&search&sort_by&sort_direction` → `[ExchangeAdmin]` or `{exchanges, pagination}` |
| GET / POST / PUT / DELETE | `/api/admin/exchanges[/{id\|slug}]` | exchanges.write | Fields: `name*, slug, status, broker_type*, allow_connect, broker_id, order_id, description, detail, tutorial_url, uuid_guide_url, website, logo, auto_rate, auto_profit, manual_rate, manual_profit, spot/future maker/taker fees (0–100), rating (0–5), volume_24h, active_trader, auto_link, manual_link, ref_code, connection_fields[], api_config{}, rebate_rules{kind, total_pct, exchange_pct, backcom_pct, commission_pct, ib_share_pct, per_lot_usd, mode}`. A `null` or empty number field is ignored (forms send blanks as null). `api_key/secret` in a body → 422 `store_in_env` (secrets live only in the env file). DELETE deactivates an exchange that has history. Multipart with `logo` is accepted. |
| PATCH | `/api/admin/exchanges/{id}/status` | exchanges.write | `{status}` |
| GET / PUT | `/api/admin/exchanges/{id|slug}/display` | exchanges.read / write | What the site and app show per broker (owner: "Admin must be able to edit these numbers and what is displayed"; `server/lib/broker-display.mjs`). Body: any of `name, logo, active, sort, highlight, ib_share_pct (0–100), payout_cadence (daily|weekly|monthly), payout_time, payout_time_en, partner_code, signup_url (https or /path), ib_code, ib_url, account_types: [{key?, name*, name_en, per_lot_usd* 0–1000, note, note_en, default}]` (≤ 12, exactly one default = the headline $/lot). The partner code becomes the default partner code; the previous code/links go to `replaces` so the static pages swap them. Audited as `exchange.display` ([before, after] per column); `GET /api/public/brokers` answers the new values at once. 422 field errors (`account_types.N.per_lot_usd`), 409 `venue_hidden`. The catalogue PUT also accepts these keys. |
| GET / POST | `/api/admin/exchanges/{id}/partner-codes` | exchanges.read / write | `{code, link, label, tier, is_default, status}`. The default code becomes the exchange's `ref_code` / `auto_link`. |
| PUT / DELETE | `/api/admin/partner-codes/{id}` | exchanges.write | |
| GET / POST / PUT / DELETE | `/api/admin/events[/{id\|slug}]` | events.write | `{title*, slug, en_title, type*: checkin\|social\|referral\|custom, reward_point ≥0, status, thumbnail, description(s), details, start_date, end_date ≥ start, social_link, is_check, config{telegram: {chat_id}}, condition}`. Events with claims are deactivated instead of deleted. |
| POST | `/api/admin/events/bulk-update-status` | events.write | `{event_ids, status}` |
| GET | `/api/admin/events/statistics` | events.write | `{total_events, active_events, inactive_events, total_rewards_distributed, total_claims, events_by_type, top_events}` |
| GET / POST / PUT / DELETE | `/api/admin/reward-inventory[/{id\|slug}]` | rewards.read / write | `{type*: swag\|cash, status, name*, en_name, slug, point* ≥1, unit: pcs\|set\|cash, stock ≥0, cash_amount (required >0 for cash), limit_per_user (0 = unlimited), available_countries[], thumbnail, description(s)}` → `{reward_inventories, pagination}` |
| POST | `/api/admin/reward-inventory/bulk-update-status` · `/bulk-update-stock` | rewards.write | `{item_ids, status}` · `{item_ids, stock}` |
| GET | `/api/admin/reward-inventory/statistics` | rewards.read | `{total_items, active_items, inactive_items, out_of_stock_items, total_stock_value, items_by_type, redemptions}` |
| GET | `/api/admin/reward-histories` | rewards.read | `?type&status=Pending\|Delivery\|Complete&user_id&search&page` → `{data, reward_histories, pagination}` |
| PATCH | `/api/admin/reward-histories/{id}` | rewards.write | `{status, note}`. The user gets a `reward` notification. |
| GET / POST / PUT / DELETE | `/api/admin/campaigns[/{id}]` | campaigns.write | `{exchange_id*, title*, title_vi, link_to_post* (URL or /path), description(_vi) ≤5000, content(_vi) ≤50000, tag*: On going\|Ended\|Coming soon\|Exclusive\|Backcom, start_date, end_date ≥ start, thumbnail(_vi)}` (multipart files accepted, 2 MB) |
| GET | `/api/admin/campaigns/statistics` | campaigns.write | `{total, running, by_tag, by_exchange, total_clicks}` |
| GET / POST / PUT / DELETE | `/api/admin/categories[/{id}]` | posts.write | `{name*, slug, description, is_active, order}` |
| GET / POST / PUT / DELETE | `/api/admin/posts[/{id}]` | posts.write (publish: posts.publish) | `{title*, slug*, excerpt ≤500, content* (HTML), category_id*, is_published, is_featured, author_name, thumbnail}` |

## Inbox, tickets, broadcast

| Method | Path | Perm | Notes |
|---|---|---|---|
| GET | `/api/admin/leads` | consult.read | One inbox over both tables: `?status&source=consult\|fb&search&page&per_page(20)` → `{leads: [{id, source_kind: consult\|fb, name, phone, email, telegram, message, page, user_id, status, note, handled_by, created_at}], counts, pagination}`. Updates still go to `PATCH /api/admin/consult/{id}` or `/fb-leads/{id}`. |
| GET | `/api/admin/consult` | consult.read | `?status=new\|contacted\|done\|spam&q&page` → `{items: [{id, name, phone, email, telegram, zalo, exchange, source, page, locale, country, ip_hash10, app_user_id, status, note, handled_by, created_at}], counts, pagination}` |
| PATCH | `/api/admin/consult/{id}` | consult.write | `{status?, note?}`. Records `handled_by`. |
| GET / PATCH | `/api/admin/fb-leads[/{id}]` | consult.read / write | Same, plus `group`, `answers` and the `groups` list |
| POST | `/api/integrations/fb-leads` | Bearer `FB_LEADS_INGEST_TOKEN` | Ingest for the Chrome extension (ADM-18). Exempt from the Origin check. `{leads: [{name, phone, group, answers[], fb_profile}]}` (≤200) → `{received, inserted}`. Leads are de-duplicated on profile + group. |
| GET | `/api/admin/tickets` | tickets.read | `?status&category&q (subject, email, #id)` → `{tickets, pagination}` |
| GET | `/api/admin/tickets/{id}` | tickets.read | Thread + linked `wallet_review` |
| POST | `/api/admin/tickets/{id}/contents` | tickets.write | `{content, close?}`. The status becomes `pending` (or `closed`); the customer gets an e-mail and a notification. |
| PUT | `/api/admin/tickets/{id}` | tickets.write | `{status: open\|pending\|closed}` |
| POST | `/api/admin/broadcast` | broadcast.send | `{subject, body, audience: all\|has_balance\|has_exchange\|no_exchange\|user_ids, user_ids?, locale?, ctaUrl?, ctaLabel?, in_app?, in_app_only?, dry_run?}` → `202 {id, queued}` or `{recipients, dry_run}`. Only verified users who keep e-mail on are included. Max 2,000 e-mails per send, 5 sends per hour. |
| GET | `/api/admin/broadcasts` | broadcast.send | Send history |
| POST | `/api/admin/notify` | admin | Backend v1 one-off notice (`src/api/auth.md`) |

## Not implemented in v1

These depend on infrastructure we do not have (ADM-95):

- Marketing (contacts, segments, documents, automations, performance).
- Short links and bio pages.
- The website CMS (`/api/admin/site/*`).
- Academy admin.
- GA4 analytics.
- The Binance web session (`sessions` is always `[]`).
- Exness Turbo.
- Google Drive for review videos.

They answer `404 not_found`.
