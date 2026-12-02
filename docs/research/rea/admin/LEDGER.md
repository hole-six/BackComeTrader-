# Admin + user API reconstruction ledger (ADM-*)

Task `admin-rea`. Source: the app.backcom.io admin panel, which ships in the same Next.js build as the user app.

**Scope and method.**

- Static analysis only, of public `/_next/static` chunks.
- The 73 `/admin*` routes come from `_buildManifest.js`. Their 114 missing chunk files were downloaded into `src/chunks/`
  (16 were already in `../app/src`). The admin route → chunk map is in `src/admin-routes.json`.
- No admin page or admin API on the live site was opened, and the owner's browser was not used.
- `/_next/data/*/admin/*.json` was **not** fetched either, because it is admin page data. Admin i18n therefore comes
  from the hard-coded strings in the chunks.

**Evidence conventions.**

- `src/chunks/…:1:col` = the minified original.
- `pretty/…:line` = the readable copy (`../app/tools/fmt.mjs`).
- `digest/…txt` = the per-module string/API digest, built with a Babel AST (`@babel/parser`, nothing executed).
- `../app/pretty/…` = shared app chunks that hold admin services: 9208, 2039, 5404 and 9505.

**REA evidence.** See the index at the end.

- Application analysis of all admin chunks: `ev/rea-admin-analysis.json` (evidence `ev_6d719ce0…5838`, 3,646
  sources, semantic complete).
- `trace-application-feature` per admin seed: `trace/*.result.json`, summary in `trace/SUMMARY.json`.
- `compare-javascript-export-shapes`: `shapes/*.result.json`.
- `trace-javascript-semantics`: see ADM-93.

Status: **E** = established from code. **I** = inferred (server-side behaviour seen only through the UI). **G** = gap /
needs owner input.

## A. Shell, auth, roles

| ID | Obligation | St | Evidence |
|---|---|---|---|
| ADM-1 | `/admin*` requires a session. Unauthenticated → `/auth/login`. `role==="admin"` sees everything. `role==="editor"` is limited to `/admin/site/*`, other paths redirect to `/admin/site/exchanges`, and the sidebar shows only the Website group. Any other role → `/dashboard`. A full-screen spinner shows until the check passes. | E | `pretty/6044-b198b706d47634e1.js` fn `em`, `eo()`; trace `admin-site-exchanges` |
| ADM-2 | The server must enforce the same roles. The UI gate is only cosmetic, since all admin data comes from `/api/admin/*`. | I | 403 toasts "Chỉ root admin…" in users/crypto-payouts/exness pages |
| ADM-3 | A "root admin" capability, distinct from `role=admin`, guards: email change, view-as, granting editor, wallet adjust, crypto batch approve, Exness pay, affiliate import. | E | `digest/pages_admin_users-…txt` ("Chỉ root admin được…"), module 51184 |
| ADM-4 | Wallet reviewers are an env allow-list, `WALLET_REVIEWERS`. | E | settings digest "chỉ email trong .env WALLET_REVIEWERS" |
| ADM-5 | Sidebar has 7 groups and 45 links (plus "Sign out" in the user menu), exactly as in screens.md §0. Collapsible state lives in localStorage `admin-nav-open-v1`. The active link is the longest matching prefix. | E | `pretty/6044-…js:41-160` |
| ADM-6 | Page title is `"{title} - Backcom.io"` → BackComTrader brand on re-skin. Keep the gold VIP chip. | E | module 56044 |
| ADM-7 | Money-moving admin actions need a root-admin email OTP: 6 digits, 10 min, bound to amount and row count. Flow: request code → submit with `email_code`. Wallet adjust also carries an idempotency `request_id`; a repeat returns 409. | E | `pretty/pages_admin_user-exchanges-…js:345-358`, crypto-payouts `approve-code`, exness `pay-code`, affiliate `import-code` |
| ADM-8 | Impersonation: `POST /admin/users/{id}/view-as` returns a token for a 30-minute read-only session that opens in a new tab. The user side ends it with `POST /api/view-as/end`. | E | `src/chunks/pages/admin/users-…js:1:81152`, `../app/endpoints.json` |

## B. Customers

| ID | Obligation | St | Evidence |
|---|---|---|---|
| ADM-10 | `GET /admin/users` params: `page`, `per_page=20`, `sort_by`/`sort_direction` from the presets newest/active/oldest/email, `status`, `tier` (basic/vip), `segment` (new7, unverified, no_exchange, has_cashback, has_balance, dormant), and `email` or `name` as the search key. | E | `pretty/pages_admin_users-387f13fe2ff54e9f.js:1755-1805`; trace `admin-users` |
| ADM-11 | The users row needs the aggregates exchanges_count, approved_exchanges_count, forex_connections, trading_volume, total_backcom_cashback_amount, total_exchange_cashback_amount, wallet_balance, two_factor_enabled, email_verified_at, ban. | E | users page lines 1830-2050 |
| ADM-12 | `GET /admin/users/overview` feeds the overview cards (totals, funnel, countries, top customers). | E | `src/chunks/pages/admin/users-…js:1:83813` |
| ADM-13 | `PUT /admin/users/{id}` validation: first/last name ≤100, country ≤10, tier basic/vip1/vip2/vip3, status active/inactive/suspended, role user/admin(/editor), phone/zalo ≤20 (zalo must be a phone), facebook a URL ≤500, address ≤500. | E | users digest validation strings |
| ADM-14 | Ban/unban takes a reason (≥3 chars, 5 preset chips) and an optional note, and keeps a history. A ban logs the user out and blocks password, Google and Telegram logins. Wallet and data are kept. | E | users `@1:75041/75912`, dialog copy |
| ADM-15 | Email change (root): new valid email ≠ current, reason ≥3. The user is logged out everywhere; the next login needs a code sent to the new email; Google follows the new email. | E | users `@1:32413` |
| ADM-16 | Signup attribution (first/last touch, method, landing) is shown per user. Unknown before 27/10/2026. | E | users `@1:30343` |
| ADM-17 | Consult leads: list/search/status new→contacted→done/spam, internal note, handled_by, link to an app account, a 10-char IP hash. Extends our `consult_leads` table. | E | `pretty/pages_admin_consult-…js:381-400` |
| ADM-18 | FB leads: same model, fed by a Chrome extension (an ingest endpoint is needed; source not in the chunks). | E/G | fb-leads digest |
| ADM-19 | Tickets: list filters status/category/q. The detail thread can reply with `close`, which emails the customer; status changes via PUT. Wallet-verification tickets link to the wallet review. | E | tickets digests `@1:7786, 7851, 8080, 8401` |

## C. Exchange links (UID) and rebates

| ID | Obligation | St | Evidence |
|---|---|---|---|
| ADM-20 | `GET /admin/user-exchanges` filters: status, user_id, exchange_id, created_from/to, per_page, sort_by, sort_direction, page, search. Response key `user_exchanges` + `pagination`. | E | `../app/pretty/2039-…js:261-266`; trace `admin-user-exchanges` |
| ADM-21 | Verify UID link: `PATCH /admin/user-exchanges/{id}/status {status:"approved"}`. Reject: `{status:"rejected", reject_reason (1-1000)}`; the reason is shown to the user. | E | `../app/pretty/2039-…js:292-300`, `pretty/81-…js:8-9` |
| ADM-22 | Per-link Binance rebate override: `PUT /admin/user-exchanges/{id} {spot_rate, futures_rate}`. Empty = default. | E | `src/chunks/pages/admin/user-exchanges-…js:1:6724` |
| ADM-23 | Forex connections: list/detail/approve/reject/sync/sync-bulk/sync-history/delete. | E | `digest-app/9505…txt`; trace `admin-user-forex-exchanges` |
| ADM-24 | Exchange catalogue CRUD with the full field set (rates auto/manual × rate/profit, fees, API config, connection_fields) and a status toggle. | E | `pretty/4270-…js:40-49`, 2039 service; trace `admin-exchanges` |
| ADM-25 | Crypto weekly rebate batches. A Monday 09:00 VN cron (10:00 for late exchanges) builds the batch. Per-exchange mode is approve, auto (record only) or import. Approval credits only Backcom's share, needs root OTP, and skips rows already imported for the same period. Rebuild and reject are supported. | E | crypto-payouts digest; settings `crypto.payout`; trace `admin-crypto-payouts` |
| ADM-26 | Exness Turbo monthly program. Hold ≤5 min tiers 5/4/3/2/1 %. Lock ≥1 day after period end, reopen only before payment, pay needs root OTP. Hold/release per payout. Carry-over below the minimum. Flags big/ultra_short. | E | exness-turbo digest; trace `admin-exness-turbo` |
| ADM-27 | Affiliate import is preview → root code → import, and credits wallets. Duplicate period is skipped and failed rows are rolled back. File ≤10MB, xlsx/xls/csv. Time range From < To. | E | affiliate-import digest, 9208 `@1:14517-16180`; trace `admin-affiliate-import` |
| ADM-28 | Affiliate data per exchange: inviter aggregates, detail modal, sync. | E | 9208 `@1:19632-20962`; trace `admin-affiliate-data` |

## D. Wallets, withdrawals, transactions

| ID | Obligation | St | Evidence |
|---|---|---|---|
| ADM-30 | Withdrawal state machine pending → approved → completed, or pending → rejected (refund). Approve/reject buttons only while pending. See state-machines.md §1. | E | `pretty/pages_admin_requests-…js:786-795, 890-915, 976` |
| ADM-31 | Approve body: `onchain_transaction_id` required 1-255, `note` ≤1000. Reject body: `note`, which is shown to the user. Endpoint `PATCH /admin/transactions/{id}/status`. | E | `pretty/4105-…js:8-9`, 9208 `@1:6169`; trace `admin-transactions` |
| ADM-32 | The requests queue lists `type=withdraw` (default status pending, 15 per page, network filter). Risk is scored in batches via `POST /admin/payout-audit/risk {ids}`. The KPIs come from `GET /admin/payout-audit/overview`. | E | requests `@1:35891/36439`; trace `admin-payout-audit`, `admin-requests` |
| ADM-33 | Payout audit file `GET /admin/payout-audit/{id}[?mark=1]` returns request, user, risk {score, level, flags}, ledger reconciliation with tolerance, cashback by exchange/rows, withdrawals, monthly, linked accounts (same address, same IP, shared UID). Risk score: High +30, Medium +12, Low +4, capped at 100. | E | `pretty/pages_admin_requests_[id]-…js` |
| ADM-34 | Mandatory-audit setting: from an amount or a risk score, approval is allowed only on the audit page (the server must refuse elsewhere). | I | settings digest `withdraw.audit` |
| ADM-35 | Withdraw limits: max pending per user, max per request, max per 24 h (pending + approved), only to a connected UID. Networks: enabled, min, fee < min. | E | settings digest |
| ADM-36 | Proof of Reserve card: exchange balances vs the sum of customer wallets, with coverage sufficient/tight/short. | E | 9208 `@1:16838`, requests digest |
| ADM-37 | Transactions list filters: status, type (cashback/withdraw/deposit/referral_reward), username, address, date_from/to, exchange_id, sort_by/sort_order. Overview range 7d/30d/90d/12m/all, persisted in `bc.adminTxRange`. Bulk approve/reject skips non-pending rows. | E | `pretty/pages_admin_transactions-…js:637-730` |
| ADM-38 | Monthly Excel export `GET /admin/transactions/export-monthly-report {start_date,end_date}` returns a blob. | E | 9208 `@1:18271` |
| ADM-39 | Manual wallet adjust: request a code with `{direction, amount, user_exchange_id, note}`, then `PUT /admin/wallets/{id}` with `{amount, user_exchange_id, note, request_id, email_code, type: cashback|withdraw}`. 409 = already applied. | E | `pretty/pages_admin_user-exchanges-…js:345-358`; trace `admin-wallets` |
| ADM-40 | On-chain wallet review: video checklist (4 items), watch-before-approve, decide `{approve, reason}`, Google Drive OAuth connect, retention-based deletion. A review auto-opens a ticket. | E | wallet-reviews digest; trace `admin-wallet-reviews` |

## E. Rewards, events, referral, campaigns

| ID | Obligation | St | Evidence |
|---|---|---|---|
| ADM-50 | Events CRUD (form fields and validation per module 24134), bulk status `{event_ids, status}`, statistics, event types `/config/event-types` (checkin/social/referral/custom). Slug or id is accepted in the path. | E | `../app/pretty/5404-…js:1-70`, `pretty/4703-…js`, `pretty/pages_admin_events-…js:425-447`; trace `admin-events` |
| ADM-51 | Reward inventory CRUD (module 38907: type swag/cash, unit pcs/set/cash, `cash_amount` required for cash, `limit_per_user` 0 = unlimited), bulk status `{item_ids, status}`, statistics. | E | `../app/pretty/5404-…js:175-243`, `pretty/8413-…js`; trace `admin-inventory` |
| ADM-52 | Redemption histories: filters type/status/user_id/search. Inline PATCH `{status: Pending\|Delivery\|Complete, note}`. | E | `../app/pretty/5404-…js:378-390`, reward-histories `:523-571`; trace `admin-reward-histories` |
| ADM-53 | Referral admin: users-with-referrals list (search, sort), per-user details summary, per-user config `{reward_per_million, max_volume_millions}` overriding the defaults in `rewards.referral`. | E | `../app/pretty/5404-…js:315-370`, referral details digest; trace `admin-referrals` |
| ADM-54 | Campaigns CRUD (EN+VI with fallback, tag enum, a 2MB thumbnail per locale, `?_method=PUT` multipart). | E | `pretty/pages_admin_campaigns-…js:935-936`, 9208 `@1:2169-4385`; trace `admin-campaigns` |
| ADM-55 | Check-in config (max streak, points per day) and Telegram activity rewards live in settings `rewards.*`. | E | settings digest |

## F. Content, marketing, links, CMS, system

| ID | Obligation | St | Evidence |
|---|---|---|---|
| ADM-60 | App blog posts/categories CRUD (modules 3299, 5838); the service calls `admin/posts` (no leading slash). | E | 9208 `@1:8139-13795` |
| ADM-61 | Academy categories/courses/lessons/quizzes CRUD, reorder and thumbnail upload; published courses sync to the public academy. | E | `pretty/1355-…js:287+`, `pretty/2939-…js`; trace `admin-academy` |
| ADM-62 | Website CMS under `/admin/site/*`: exchange profiles, rates, instruments, videos, bonuses, account types (rebate ≤ ceiling), reviews, media (WebP + 3 sizes), posts, categories. Editors write drafts only. | E | `pretty/4266-…js:163`, `pretty/8315-…js:198`, `pretty/1735-…js:357`; traces `admin-site-*` |
| ADM-63 | Short links (go.backcom.io) and bio pages analytics: bot-filtered, ≤3 per browser per link per day, utm attribution, sign-up attribution. | E | short-links/bio digests; traces `admin-short-links`, `admin-bio` |
| ADM-64 | Email marketing: contacts, CRM sources sync, suppressions, segments (static/dynamic/system, rule count), documents editor (render/test), automations (lifecycle kinds), preview, performance. | E | marketing digests; trace `admin-marketing` (11 endpoints) |
| ADM-65 | Settings: key/value with defaults. GET list, PUT `{key, value}`, DELETE `{key}` resets to default (confirm). Effective in 30 s and audit-logged. | E | settings `@1:20667-22779`; trace `admin-settings` |
| ADM-66 | System status: live (3 s), history ranges, jobs (run, enable, disable) with logs, exchange API health, forex config, Binance web-session QR login. Sound alarm thresholds come from `system.alerts`. | E | system digest; trace `admin-system` (8 endpoints) |
| ADM-67 | Dashboard home: pending tasks, today KPIs vs yesterday, 30-day flow, cashback by exchange, latest feed, lifetime (cached 5 min), monthly; plus forex IB card, GA realtime/week, system light. | E | `pretty/pages_admin-af6ca83c810e08ba.js:279-1100`; trace `admin-dashboard`, `admin-analytics` |

## G. User-side API (for the backend team)

| ID | Obligation | St | Evidence |
|---|---|---|---|
| ADM-70 | Implement the user catalog in `api-user.json`: 134 endpoints = 113 from `../app/endpoints.json` (35 observed with response shapes) + 21 found in the chunks (wallets, payment proofs, API-key connection sync/wallet/delete, forex verify/resend/rebates, reconnect, academy progress, posts, storage-file rewrite). | E | `api-user.json` |
| ADM-71 | The user withdraw flow is `POST /api/user/transactions` (type withdraw) plus OTP verify/resend, and it must produce the admin-visible `pending` transaction with `whitelist_address`. | E/I | `../app/endpoints.json`, requests page row shape |
| ADM-72 | Whitelist addresses (OTP-verified, batch) and on-chain wallet reviews (code, video upload) are the producers of the admin wallet-review queue. | E | `../app/endpoints.json` |
| ADM-73 | Redeem (`POST /api/user/redemption/redeem`) creates a `Pending` reward history. Event claim → points. Check-in → streak. Referral claim → wallet credit (`referral_reward`). | I | 5404 services, endpoints.json |
| ADM-74 | Every response uses the envelope `{success, message, data}`; lists use `pagination {current_page, last_page/total_pages, total, per_page}`. | E | 42330 list hook, 68476 pagination |
| ADM-75 | Our auth stays per `src/api/auth.md` (cookie session, Google PKCE). The source's Bearer-token cookie and `/api/auth/*` variants are reference only. | E | docs/DECISIONS.md "Backend v1" |

## H. Gaps, risks, next steps

| ID | Item | St |
|---|---|---|
| ADM-90 | No admin screenshots exist; the layout in screens.md is code-derived. A 1:1 visual check needs the owner to capture the admin screens (task rule: we must not open them). | G |
| ADM-91 | Response shapes for admin endpoints are inferred from the fields the UI reads. Nothing was observed live; see api-admin.json, where field lists marked by braces are UI reads. | I |
| ADM-92 | `compare-javascript-export-shapes`: both runs returned `status: missing` for left and right. REA does not address webpack-module exports by chunk path. The admin bundle carries a functionally identical copy of the app wallet service (module 31039 in the user-exchanges page vs 80613 in app 5404). This was confirmed manually: same 11 endpoints and the same messages in the digests. | E (manual) |
| ADM-93 | `trace-javascript-semantics` on the admin-services evidence (forward influence): `semantics/adjust-code.result.json` (`ev_37a4ea57…8012`, partial, 2 nodes / 1 relation: the "/adjust-code" literal flows into the wallet code request) and `semantics/reject-status.result.json` (`ev_cd8c46b0…0703`, ambiguous, 9 nodes / 6 relations: "rejected" reaches the status PATCH body and badge maps). Minified dispatch limits precision, so bodies rest on the cited source lines. Feature traces cover all 41 admin path seeds; `/admin/posts` and `/admin/reward-inventory` return 0 matches because those services live in app chunks 9208 and 5404, which were read directly. | E |
| ADM-94 | Admin i18n: 4,123 strings (2,522 Vietnamese-source, 1,601 English-source). 1,091 Vietnamese strings were translated to English (the core screens). The 1,431 remaining, mostly marketing/CMS/system, are listed in `i18n-admin-en.json._meta.untranslated`. | G |
| ADM-95 | The source admin depends on infrastructure we do not have: MariaDB/Redis queue, Google Drive, GA4, Binance web session, exchange APIs, a Chrome extension. v1 should ship the finance core (users, UID links, wallets, withdrawals, transactions, rewards, events, referral, tickets, consult, settings) and leave the rest for later. | I |
| ADM-96 | Brand: the admin shows "Backcom.io" in titles and copy, and uses the `/images/logo-backcom.png` logo. Apply the BackComTrader rename rule (company/product references only) and the gold skin after parity. | E |

## REA evidence index

- Analysis (all admin chunks): `ev/rea-admin-analysis.json`, summary `ev/rea-admin-analysis.summary.json`.
  - Parent evidence `ev_6d719ce0523bd0db65a5f12b46e2d1bda226a3bd35d8ea01b271daf1fd075838`.
  - Summary view `ev_d352621f964e09084675437fa4e18f49abb04095aff386bd98d43a5e45b7e010`.
- Small analyses used for shape comparison:
  - `ev/rea-admin-services-analysis.json` (`ev_cd47fa8d197430ea63a96c493581519799b08d2ec674affa3660785b496cab17`).
  - `ev/rea-app-services-analysis.json` (`ev_143715307815d8c2a96052fea5378562d9bcce2f7f485c903364b6c77e00ed11`).
  - Merged and canonicalised into `ev/rea-services-merged-bundle.json`.
- Export-shape comparisons:
  - `shapes/wallet-service.result.json` (`ev_1c420f693b479faa823a974e987a9b881d798784f95e3187114419e1d060c56a`).
  - `shapes/events-service.result.json` (`ev_7462f7fb55eaa5dd361a4ed0cd2828673993fe064ccadd118426c1fc3c68c008`).
- Feature traces (seed → evidence id):
  - `admin-academy` (seed `/admin/academy`): `ev_9bf7a6387e8ba8cc6d2306177c30ed9d2dccce4bce5768e64972ed4610b3dbd1` · 63 seed matches, 157 nodes
  - `admin-affiliate-data` (seed `/admin/affiliate-data`): `ev_9f19631f225bad1f0cf088cf8a00dbe0ef898ea84171a9e76f7c84d509786406` · 26 seed matches, 59 nodes
  - `admin-affiliate-import` (seed `/admin/affiliate-import`): `ev_a82af8857cc7994f732b21db9d684315e45bfc8e8d8ea8ebd406c9f28823ec45` · 22 seed matches, 56 nodes
  - `admin-analytics` (seed `/admin/analytics`): `ev_d49ac3607d175febac0a8aa0e1bff623c31fd36ff715d91f7bdc57891770af9e` · 1 seed matches, 51 nodes, endpoints /admin/transactions/overview, /admin/dashboard/forex, /admin/system, /admin/dashboard/home, /admin/analytics/ga
  - `admin-bio` (seed `/admin/bio`): `ev_05306a8cd207b48d10d2b8fe202ea5dde9d401b4d44762aced548eff8739d37f` · 27 seed matches, 77 nodes
  - `admin-blog` (seed `/admin/blog`): `ev_99ddc562fdf67effe61b8fc4f75f2c191419b46a2b301cf08d5c0b341d9e8dfc` · 39 seed matches, 88 nodes, endpoints /admin/categories
  - `admin-campaigns` (seed `/admin/campaigns`): `ev_c2f1a1c554c3cc9444e4823cd95f56c5e1a21b1dcbd43ccc5138ce5b15da273a` · 35 seed matches, 75 nodes
  - `admin-categories` (seed `/admin/categories`): `ev_d2b71ed4992a9d6dba563c4995d03de1a57501cb29395ec89b75784b00d84c71` · 42 seed matches, 203 nodes, endpoints /admin/categories
  - `admin-consult` (seed `/admin/consult`): `ev_878c42afb84f20588fd130f87400af39b5ee3ac02a532265d5d1b1fdec457d12` · 24 seed matches, 47 nodes
  - `admin-crypto-payouts` (seed `/admin/crypto-payouts`): `ev_748e047d085bebb656451f7be5016613c0a732022d0da9dba91c225810ae2c0f` · 13 seed matches, 34 nodes, endpoints /admin/crypto-payouts
  - `admin-dashboard` (seed `/admin/dashboard`): `ev_f2dd8f22bcb8b9841d08925fadd4d92594493f67a285591ab4ef5c11990a522b` · 2 seed matches, 51 nodes, endpoints /admin/transactions/overview, /admin/dashboard/forex, /admin/system, /admin/dashboard/home, /admin/analytics/ga
  - `admin-events` (seed `/admin/events`): `ev_8e01778b9e59266dc6bc3afd79e61cb4e20b0231c6ea1d561721f12ee4600e54` · 67 seed matches, 163 nodes, endpoints /admin/events/statistics, /admin/events/bulk-update-status, /config/event-types, /admin/events
  - `admin-exchanges` (seed `/admin/exchanges`): `ev_147cccb316a8ea8b010d926355e9281f07342c4f7789b76f2765dbf9c5524b5d` · 44 seed matches, 105 nodes
  - `admin-exness-turbo` (seed `/admin/exness-turbo`): `ev_4036a5067f58acd39f1150056f31139eaf6b0536862b67e78cdea1dd1f313cc2` · 11 seed matches, 32 nodes, endpoints /admin/exness-turbo
  - `admin-fb-leads` (seed `/admin/fb-leads`): `ev_ce7d995037aaa2d22791f5842fa3bacb08ea4ffc611f6b93774e70425702e68a` · 23 seed matches, 52 nodes
  - `admin-integrations` (seed `/admin/integrations`): `ev_435145276f496f56f7856313bb6bfc76cd1e62077bfe716fffbe9b7c07f22334` · 1 seed matches, 28 nodes, endpoints /admin/integrations/gdrive/connect
  - `admin-inventory` (seed `/admin/inventory`): `ev_904be44dd5526db058f2e93417ffbeec0e1da4cf189614bd032a1f037367b248` · 54 seed matches, 143 nodes
  - `admin-marketing` (seed `/admin/marketing`): `ev_3c6f6a49d33d61621d9a8b9d86c85d5ea4f47584b8d6a5f00ad237a83b969704` · 120 seed matches, 356 nodes, endpoints /admin/marketing/external-contacts/export, /admin/marketing/segments, /admin/marketing/contacts, /admin/marketing/contacts/export, /admin/marketing/performance, /admin/marketing/fields, /admin/marketing/preview, /admin/marketing/segments/count, /admin/marketing/external-contacts, /admin/marketing/sources, /admin/marketing/suppressions
  - `admin-payout-audit` (seed `/admin/payout-audit`): `ev_6db9b7eb47cc0c09e408e6727cb514b9e24878bf5c820cd25c068def84a0d612` · 2 seed matches, 65 nodes, endpoints /user/payout-requests, /admin/payout-audit/overview, /admin/payout-audit/risk, /user/networks
  - `admin-posts` (seed `/admin/posts`): `ev_9d24572a5646b4ade9f1fe9571d6f54f1f52dcff96d26e1b5fb9dc2b29994f1f` · 0 seed matches, 0 nodes
  - `admin-referrals` (seed `/admin/referrals`): `ev_83fa93fd3f0bfe70cf41d030819f8f00c23a7659a050fe2032364fa961e96cba` · 44 seed matches, 98 nodes
  - `admin-requests` (seed `/admin/requests`): `ev_45039d21d25ec3b128865d81e17548ea8cb0654dfde74ecc51dae00196fda2e8` · 31 seed matches, 109 nodes, endpoints /user/payout-requests, /admin/payout-audit/overview, /admin/payout-audit/risk, /user/networks
  - `admin-reward-histories` (seed `/admin/reward-histories`): `ev_e7565c591e7e5db2e3fd43376e6bbed83f815b29bf66c07a8f240361db702699` · 24 seed matches, 51 nodes
  - `admin-reward-inventory` (seed `/admin/reward-inventory`): `ev_faee85f8ed8095325902e424a97b8fd748d6120f12def03042bbd1a19e630ece` · 0 seed matches, 0 nodes
  - `admin-settings` (seed `/admin/settings`): `ev_008498293595e4314a6e64d7e4c88ffd575135ea96adc62815ea57b0602d860f` · 11 seed matches, 32 nodes, endpoints /admin/settings
  - `admin-short-links` (seed `/admin/short-links`): `ev_5f87f1d4cbe6a5ffc4f409cea98ace3d3da8f76be3d5188080b0c1f81edf058a` · 14 seed matches, 70 nodes
  - `admin-site-account-types` (seed `/admin/site/account-types`): `ev_51e750289139807a5093959cb9e36f93b8404ac9117409d19351b000681cdc28` · 17 seed matches, 49 nodes
  - `admin-site-bonuses` (seed `/admin/site/bonuses`): `ev_b00b917e634a356dd61ac58df1cdbb87dee2950772078a0ce354c039a1ccb234` · 31 seed matches, 73 nodes
  - `admin-site-exchanges` (seed `/admin/site/exchanges`): `ev_11a6829f505946eb985abfd93f8addd29816f0f1bed1ae05e88bc7607f62cd9c` · 19 seed matches, 85 nodes
  - `admin-site-media` (seed `/admin/site/media`): `ev_81358d9f81d7a096ecce92ab0a24ef401068e9277a97b9010a52052ab45cad12` · 26 seed matches, 56 nodes
  - `admin-site-posts` (seed `/admin/site/posts`): `ev_7cd1f319b8fdb44d77c455e81efe80612f583b991f419d97a841e8a3e36bc924` · 17 seed matches, 51 nodes
  - `admin-site-reviews` (seed `/admin/site/reviews`): `ev_6dea913d755c464568a690a097d396462b074653fb6752a22512e549a09d9607` · 17 seed matches, 52 nodes
  - `admin-site-videos` (seed `/admin/site/videos`): `ev_9a78e02ec7dd44da446e53a3af852754219d1a45b5b75496db2403e34b3f2ff1` · 8 seed matches, 21 nodes
  - `admin-system` (seed `/admin/system`): `ev_e468ba330e345a5b92a45150d0a7d88a147a69eac4954c3151a0f5d9aedb11fa` · 23 seed matches, 104 nodes, endpoints /admin/transactions/overview, /admin/system/history, /admin/dashboard/forex, /admin/system, /admin/dashboard/home, /admin/analytics/ga, /admin/system/live, /admin/system/jobs
  - `admin-tickets` (seed `/admin/tickets`): `ev_5afd0f7491e6e4c442475fef3924c9e062a4cc3c548772fb786796ab75e9156c` · 23 seed matches, 73 nodes, endpoints /admin/tickets
  - `admin-transactions` (seed `/admin/transactions`): `ev_72586c0bfd70239198b0778705b68310ec0539c7d138bbc489cace77c5ae677f` · 14 seed matches, 92 nodes, endpoints /admin/transactions/overview, /admin/dashboard/forex, /admin/system, /admin/dashboard/home, /admin/analytics/ga
  - `admin-user-exchanges` (seed `/admin/user-exchanges`): `ev_e07b74b360c57f741dd224ce738ad6a32ce27ded0d79ccf803e19a69ca320554` · 9 seed matches, 52 nodes, endpoints /admin/wallets/users, /user/wallet, /user/wallets, /user/chains, /admin/wallets
  - `admin-user-forex-exchanges` (seed `/admin/user-forex-exchanges`): `ev_2c935d33233008a430f452953f35bd0a42f8488002f4e5b24c55656f117cf13a` · 6 seed matches, 39 nodes
  - `admin-users` (seed `/admin/users`): `ev_0f354f5c04fb2cf950951f58e6b6740314d1add438942e72eb78633152d779ea` · 34 seed matches, 71 nodes, endpoints /admin/users/overview
  - `admin-wallet-reviews` (seed `/admin/wallet-reviews`): `ev_d33254d84e71cbf0d38b516a0db52d672afff4a36f046e18b54ab0f9528e8d8b` · 11 seed matches, 30 nodes, endpoints /admin/integrations/gdrive/connect
  - `admin-wallets` (seed `/admin/wallets`): `ev_cc3781acd48db241bfaa38374cf6d77a43ddd08fe9ea4992556c57f53be6e04e` · 2 seed matches, 50 nodes, endpoints /admin/wallets/users, /user/wallet, /user/wallets, /user/chains, /admin/wallets
