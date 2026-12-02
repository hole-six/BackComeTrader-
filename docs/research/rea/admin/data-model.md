# Inferred data model (app.backcom.io, admin and user sides)

How the model was inferred:

- From field names the admin and app chunks read or send: table cells, form schemas (zod), request bodies and
  service response unwrapping.
- From the redacted response shapes in `../app/endpoints.json`.

The source backend is Laravel + MariaDB + Redis: `?_method=PUT` spoofing, `paginate=false`, the `current_page/last_page`
pagination, and "MariaDB · SELECT 1" and "Redis PING" on `/admin/system`.

Our v1 server (`server/`, node:sqlite) currently has `users, sessions, auth_tokens, known_devices, mail_outbox,
consult_leads`. Everything below is the target model for the rebate backend.

Notation: `field: type` · `?` = nullable · `→ Entity` = FK. Enums are exact source values.

## Identity

### User
`id, uid (public id), name, first_name, last_name, email, email_verified_at?, password_hash, avatar?, role: user|admin|editor,
status: active|inactive|suspended|pending|deleted, tier: basic|vip1|vip2|vip3, country (ISO2, ≤10), phone ≤20?, zalo ≤20?,
facebook ≤500 (URL)?, address ≤500?, gender: male|female|other?, birth?, referral_code, referred_by → User?,
telegram_id?, telegram_username?, email_notifications: bool, two_factor_enabled: bool, last_login_at?, last_login_ip?,
created_at, updated_at`.

The users list returns these derived columns: `exchanges_count, approved_exchanges_count, forex_connections, trading_volume,
total_backcom_cashback_amount, total_exchange_cashback_amount, wallet_balance`, and `ban {reason, at}|null`
(`pretty/pages_admin_users-387f13fe2ff54e9f.js:1830-2050`, validation strings in the users digest).

### UserBan (history)
`id, user_id → User, action: ban|unban, reason (≥3; presets: Giả Mạo Backcom.io, Lừa Đảo Khách, Spam / Quảng Cáo,
Gian Lận Hoàn Phí, Nick Ảo / Nick Trùng), note?, by → User(admin), at`.

### UserAttribution
`user_id, method: email|google|telegram, first_touch {source, medium, campaign, landing, at} (kept 90 days),
last_touch {…}`. A migration table exists in the source (`prisma/sql/2026-10-27-user-attributions.sql`, quoted in the
short-links UI).

### EmailChangeLog
`user_id, old_email, new_email, reason, by (root admin), at`. Changing the email revokes all sessions and forces
email-code verification.

### ImpersonationToken (view-as)
`token, admin_id, user_id, expires_at (+30 min), read_only = true`. The user side ends it with `POST /api/view-as/end`.

### AdminAuditLog
Every settings save is logged ("Mỗi lần lưu được ghi vào nhật ký admin"), and so is every video view
("Xem video (được ghi nhật ký)"). Shape: `id, admin_id, action, target_type, target_id, payload, at`.

### RootAdminCode (money-op OTP)
`id, purpose: wallet_adjust|crypto_batch|exness_pay|affiliate_import, bound_amount, bound_rows, code_hash,
sent_to, expires_at (+10 min), used_at?`. Wallet adjusts also carry an idempotency `request_id` (unique; a second use
returns 409).

## Money

### Wallet
`id, user_id → User (one per user; admin can create: POST /admin/wallets {user_id}), balance (USDT), currency=USDT,
created_at, updated_at`.

### Transaction (the ledger)
`id, user_id → User, wallet_id → Wallet, type: cashback|withdraw|deposit|referral_reward (deposit = "Admin cộng"),
amount, status: pending|approved|completed|rejected, note? (≤1000, the reject reason shown to the user),
onchain_transaction_id? (≤255), exchange_id → Exchange?, user_exchange_id → UserExchange?, user_exchange_uuid?,
whitelist_address_id → WhitelistAddress? (withdrawals), detail (json: period, fee, source), source:
api_batch|file_import|referral|admin_manual, period?, created_at, updated_at`.

- Credit sources in the audit file: "API sàn (đợt duyệt)", "Import file sàn", "Thưởng giới thiệu", "Admin cộng tay".
- The audit reconciles: cashback + deposits + referral + Rewards Hub cash redemptions − withdrawals (pending, approved
  and completed) = ledger balance; the wallet balance must match within a tolerance.

### PaymentProof
`id, transaction_id → Transaction, file (storage path, served via /storage/* → /api/storage-file/*), created_at`.

### Network (withdraw method; settings `withdraw.networks`)
`code (e.g. TRC20, BEP20, internal), name, chain, enabled, min_withdraw, fee (< min), image_url`. The user API is
`GET /api/user/networks` (map code → {name, image_url}); `GET /api/user/chains`.

### WhitelistAddress
`id, user_id, network, address, label?, verified (OTP), review_status (see WalletReview), created_at`. Batch create
and delete are supported. Internal transfers must target an approved exchange UID of the same user
(setting "Chỉ rút về UID sàn đã kết nối").

### WalletReview
`id, user_id, whitelist_address_id, network, address, code (must appear in the video),
status: awaiting_video|pending|approved|rejected|expired, video {drive_file_id, seconds, size_mb}?, reason?,
decided_by?, decided_at?, ticket_id → Ticket, created_at`. Videos live in Google Drive (OAuth via
`/admin/integrations/gdrive/connect`) and are deleted after the retention days.

### PayoutAuditSnapshot (computed, not necessarily stored)
`request, user {age_days, email_verified, two_factor, last_login_ip, referred_by}, risk {score, level, flags[{severity,
code, title, detail}]}, ledger {...}, cashback {by_exchange, rows}, withdrawals {count, total_paid, median_prior, rows},
monthly, connections, addresses, linked {address_shared_users, address_withdraw_users, same_ip_users,
shared_exchange_uids}, generated_at`. Opening it with `?mark=1` stores "audited".

### ProofOfReserve (computed)
`updated_at, reserve_total, customer_wallets_total, coverage (sufficient | tight | short), exchanges[{exchange,
exchange_logo, balance, share}]`.

## Exchanges and UID links

### Broker (master)
`id, name, is_master`. It groups exchanges in the admin filter ("(Master)").

### Exchange (app catalogue)
From the schema in `pretty/4270-4f87c16b4879c14a.js:40-49`:

- Identity and status: `id, name, logo, status: active|inactive, broker_type: crypto|forex, allow_connect: bool,
  broker_id → Broker`.
- Content: `description ≤5000, detail ≤5000, tutorial_url, uuid_guide_url`.
- Rebate rates: `auto_rate, auto_profit, manual_rate, manual_profit`.
- Fees: `spot_maker_fee, spot_taker_fee, future_maker_fee, future_taker_fee (0..100)`.
- Stats: `rating 0..5, volume_24h, active_trader`.
- Links: `auto_link, manual_link, ref_code`.
- API: `api_key, api_secret, api_passphrase, api_config (json), api_url, connection_fields [{name, label, type,
  required}]`.
- Timestamps: `created_at`.

Table labels: auto_rate = "Auto Cashback", auto_profit = "Auto Profit", manual_rate = "Manual Cashback",
manual_profit = "Manual Profit".

### UserExchange (crypto UID link)
`id, user_id, exchange_id, uid, connection_type: manual|auto, api credentials? (auto), blockchain?, wallet_address?,
spot_rate? (% override), futures_rate?, status: pending|approved|rejected|inactive, reject_reason?, last_cashback_at?,
created_at`.

### UserForexExchange
`id, user_id, exchange_id, uid, account_number (MT), email_verified (code flow), connection_data {rebate, volume, lots},
status (pending|approved|rejected…), reject_reason?, last_sync_at, created_at`.

### ForexSyncRun
`id, user_forex_exchange_id, synced_at, volume, lots, rebate, period`.

### AffiliateData (imported or synced commission rows)
`id, exchange_id, inviter_user_id → User, uid, trading_volume, fee_profit, acc_fee, cashback, period_from, period_to,
import_id?, created_at`. Unique key `(exchange_id, uid, period)`, which produces the "Duplicate Period" result.

### CryptoPayoutBatch / CryptoPayoutRow
- Batch: `id, exchange, period (week), status: pending|approved|rejected, users, volume, commission, backcom_amount,
  split {exchange_pct, backcom_pct}, built_at, processed_at`.
- Row: `batch_id, user_id, uid, volume, commission, fee, exchange_rebate, backcom_credit,
  status: credited|duplicate_period|skipped|error|held|recorded`.
- Payout mode per exchange (setting `crypto.payout`): `approve | auto | import`, with a Monday close at 9h or 10h.

### ExnessTurboPeriod / Payout / Order
- Period: `period YYYY-MM, status: calculating|ended|locked|paid, locked_at, paid_at, due_at`.
- Payout: `payout_id, user_id, orders, period_reward, carry, pay, status: provisional|awaiting|held|carried|paid,
  hold_reason, flags[big|ultra_short]`.
- Order: `closed_at, account, account_type (Standard|Pro|Zero/Raw, with SR 40/25/20 %), symbol, hold_seconds, tier,
  reward`.

## Referral
- Setting `rewards.referral` holds the defaults: `reward_per_million` (USDT per 1M volume), `max_volume_millions`, and
  a minimum volume in USD.
- Per-user override: `ReferralConfig {user_id, reward_per_million, max_volume_millions}`.
- `ReferralReward {referrer_id, referred_id, volume, reward, claimed: bool}`. The summary returns `total_referred_users,
  total_volume, total_reward, claimed_reward, pending_reward`; the user claims with `POST /api/user/referral/claim-reward`.

## Rewards, events and check-in

### Event
From the schema in `pretty/4703-a2292d9d93e7820f.js`:
`id, slug (^[a-z0-9_-]+$), title ≤255, en_title, type: checkin|social|referral|custom, reward_point: int≥0,
status: active|inactive, thumbnail ≤500, description, en_description, details, en_details, start_date?, end_date?
(≥ start), social_link (URL), is_check: bool (server verifies), config: json (e.g. {"telegram":{"chat_id":"-100…"}}),
condition: json, created_at, updated_at`.

### EventClaim
`event_id, user_id, status (claim_status grouping on the user side), points, claimed_at`.

### CheckIn
The config lives in setting `rewards.checkin` (max streak days; points per day). Record: `user_id, date, streak_day,
points`.

### RewardItem (reward inventory)
From the schema in `pretty/8413-940475b26634c220.js`:
`id, slug (^[a-z0-9-]+$), type: swag|cash, status: active|inactive, name ≤255, en_name, point: int≥1, unit: pcs|set|cash,
stock: int≥0, cash_amount (USDT; required >0 for cash), limit_per_user: int (0 = no limit), available_countries[]?,
thumbnail, description, en_description`.

### RewardHistory (redemption)
`id, user_id, reward_item_id, type: swag|cash, points, quantity, status: Pending|Delivery|Complete, note?, created_at`.
The user's points balance is shown on tasks and rewards (`GET /api/user/wallet`).

## Content and marketing
- **Campaign**: `id, exchange_id, title (EN), title_vi, description, description_vi, content ≤50000, content_vi,
  thumbnail, thumbnail_vi (2MB image), link_to_post, tag: "On going"|"Ended"|"Coming soon"|"Exclusive",
  start_date, end_date`.
- **Post** (app blog): `id, title, slug, excerpt ≤500, content (HTML), category_id, is_published, author_name,
  thumbnail, created_at`.
- **Category** (app blog): `id, name, slug, description, is_active, order`.
- **AcademyCategory** `{name, name_vi, slug, description(_vi), order, is_active}`.
- **Course** `{title(_vi), slug, category_id, level: beginner|intermediate|advanced, status: draft|published|coming_soon,
  order, duration_minutes, excerpt(_vi), content(_vi), seo_title(_vi), seo_description(_vi), faq[{q,a,q_vi,a_vi}] ≤50,
  thumbnail}`, with Lesson and Quiz children (ordered).
- **Ticket** `{id, user_id, subject, category: general|account|withdraw|rebate|wallet_verification,
  status: open|pending|closed}`.
  - TicketContent `{ticket_id, author: staff|customer|system, content, created_at}`.
- **ConsultLead** `{id, name, phone, email, telegram, zalo, exchange, source, country, ip_hash (first 10 chars shown),
  app_user_id?, status: new|contacted|done|spam, note, handled_by, created_at}`. This is our existing `consult_leads`
  table, plus status, note and handled_by.
- **FbLead** `{id, name, phone, group, answers, first_seen_at, app_user_id?, status, note}`.
- **ShortLink** `{slug (go.backcom.io/{slug}), target, enabled, redirect_code, post_id?, created_at}`.
  - Clicks: bot-filtered, at most 3 per browser per link per day, with utm_source/medium/campaign, referrer, device,
    OS and country.
- **BioPage** (go.backcom.io): `{slug, title, channel_url, enabled}`, with views, unique viewers, button clicks and
  ref clicks (utm_campaign = channel).
- Marketing:
  - Contacts (users + external CRM contacts per source: Exness/HFM/XM/Vantage).
  - Suppression `{email, reason: ib_partner|test|invalid|other}`.
  - Segment `{id, name, kind: static|dynamic|system, rules json, members}`.
  - Document (email template / campaign, block types: logo, heading, text, image, button, columns, divider, spacer,
    html).
  - Automation kinds: weekly_report, welcome_1..3, economic_calendar, first_rebate, pending_balance,
    stuck_connection, inactive, milestone.
  - Campaign performance (sent, open rate, click rate, bounce + spam, unsubscribe).

## Website CMS (`/admin/site/*`, the backcom.io public site; our static `src/data/*` today)
- **SiteExchangeProfile**:
  - Display: logo_url, logo_square_url, rating 0..5, joined_count, is_hot, sort_order.
  - Specs: broker_type, platforms[], year_established, founder, company_name, category_ratings{management, spread,
    platform, withdrawal, information, regulation, users: 1..5}.
  - i18n blocks: headquarters, short_description ≤320, description (sanitised HTML), seo_content, pros, cons, tips_do,
    tips_dont, faqs ≤20, seo{title, description}.
  - Payout: cadence, payout_day, payout_time_utc (HH:MM), payout_note, payout_details (6 cells).
  - licenses[{authority, country, number, flag}], spec_features[], spec_currencies, spec_min_lot, spec_markets.
  - guide{steps, link steps, notes, rate table note, rateTableTitle}.
  - signup_links[{key, label, spread, ref_code, tier}], partner code, web ref code, signup link, official website,
    site slug, default locale.
  - Rebate total + rebate_split ≤4 legs {payer, cadence, note}.
  - Fields are per locale (vi, en, ko).
- **RateTable** (per exchange) uses the units $/lot, $/contract and $/million.
  **Instrument** `{code (A–Z0–9._#-, ≤32), group, display_name{vi,en}, aliases[]}`.
- **Bonus** `{slug, exchange_id, bonus_type: deposit|no_deposit|volume|lucky_draw|cashback|contest|other,
  badge: none|hot|new|ending_soon, start_date, end_date?, featured_home, thumbnail_url, cta_path, sort_order,
  status: draft|published, title_/headline_value_/short_description_/cta_label_/seo_title_/seo_description_{vi,en,ko},
  faq}`.
- **AccountType** `{slug, exchange_id, kind: standard|cent|zero|ecn|micro|pro|vip|islamic|shares|other,
  name_{vi,en,ko}, commission_note_*, features_*, min_deposit_usd, spread_from_pips, max_leverage,
  commission_per_lot_usd, rebate_amount (≤ exchange maxRebate), rebate_unit, is_popular, logo_url, sort_order, status}`.
- **Review** `{author_name ≤40, body 10..4000 (≤1 link), management, spread, platform, withdrawal (ratings),
  is_verified, status}`.
- **Media** `{file (WebP + sizes 160, 480×270, 1200×630; JPG/PNG/WebP/GIF ≤10MB), alt_{vi,en,ko} ≤250, source_url}`.
- **Video** `{exchange_id, youtube, region, title, sort_order, status}`.
- **SitePost** `{locale, slug (unicode lowercase), title, h1, excerpt, image, authorName, authorAvatar, publishedAt,
  seoTitle, seoDescription, og*, faq ≤40, tagsText, status, categoryIds ≤10, primaryCategoryId, translationOf}`.
- **SiteCategory** `{locale, slug, name, h1, subHtml, sortOrder}`.

## Settings (key/value, with defaults; effective in 30 s)
Keys: `withdraw.networks`, `withdraw.limits {max_pending_per_user, max_per_request, max_per_24h,
only_connected_uid}`, `withdraw.review {max_video_mb, max_seconds, retention_days}`, `withdraw.audit {enabled,
from_amount, from_risk_score}`, `crypto.payout {per exchange mode, monday_time}`, `rewards.checkin {max_streak,
points[]}`, `rewards.referral {reward_per_million, max_volume_millions, min_volume_usd}`, `rewards.telegram {normal,
top}`, `telegram.routing {main_chat, community_group, topics: new_users, connections, payouts, referral, tx_review,
affiliate_import, consult, tickets}`, `telegram.content {community links, /start images, check-in image}`,
`system.alerts {cpu/ram/disk warn and error %, db_slow_ms}`, `general {app_name, default_locale, mail_from_name,
mail_from, email_header_image}`.

## Relations (summary)
User 1–1 Wallet; User 1–n Transaction, UserExchange, UserForexExchange, WhitelistAddress, WalletReview, Ticket,
RewardHistory, EventClaim, CheckIn; User n–1 User (referred_by); Exchange 1–n UserExchange, AffiliateData, Campaign,
CryptoPayoutBatch; Transaction n–1 UserExchange / WhitelistAddress; WalletReview 1–1 Ticket; RewardHistory n–1
RewardItem; EventClaim n–1 Event.
