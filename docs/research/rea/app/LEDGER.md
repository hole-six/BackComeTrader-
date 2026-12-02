# app — reconstruction obligation ledger (Backcom App, signed-in area)

Source: `https://app.backcom.io` ("Backcom App", the logged-in area of backcom.io, owned by the user), observed read-only on 2026-12-01 in the owner's signed-in Chrome over CDP `127.0.0.1:9350`, in a separate tab. Build `bAZPcMhXuAZbZW02_4UH9` (Next.js pages router, next-i18next, axios, zod + react-hook-form, Recharts, framer-motion, Radix dialogs). Rebuild target: BackComTrader `/app/...` (see ROUTEMAP.md), gold re-skin, plain HTML/CSS/JS, dynamic backend later.

This file lists **APP-1…APP-137**. Machine-readable companions: `routes.json` (52 routes), `endpoints.json` (113 endpoints, 35 observed with redacted shapes, 63 writes never called), `test-vectors.json` (274 vectors, 15 observed), `i18n-en.json` / `i18n-vi.json` (28 namespaces), `screens/` (desktop + 390 px WebP, personal data blurred).

Line refs `pretty/<file> L###` point to formatted copies of the public chunks in `pretty/` (originals in `src/chunks/`, REA export in `rea-scripts/`). Tools that produced everything are in `tools/` (run with `NODE_PATH=devtools/node_modules`): `crawl.cjs`, `states.cjs`, `states2.cjs`, `auth.cjs`, `drive*.cjs`, `i18n-auth.cjs`, `ports.cjs` + `vectors.cjs`, `endpoints.cjs`, `routes.cjs`, `ledger.cjs`.

REA `build-reconstruction-obligation-ledger`: evidence `ev_b21390e4180843371d561628c6c8fc14229c88dd2d184ed3d588e60ed40c93f8`, ledger `rol_4daecf787595f105a3354dee1e5fa88d5301f45958d113a2e9982673a6c49ecd` — 183 obligations, 180 required, 0 verified (nothing implemented yet). Full output: `LEDGER-rea.json`.

## Evidence

| Alias | REA evidence id | File | What |
|---|---|---|---|
| EB | `ev_003b81f786d4ec7e1c24a7d39328c2b81d0ed2b4667e97d9787b33fc2c580df7` | ev/rea-bundle-dashboard.json | analyze-web-bundle of the signed-in dashboard tab (88 endpoint candidates, chunk graph) |
| EI | `ev_d88d402bdbf0c17aff336dde18293ddc8620b8bc32ef1df6789b3ff8ecb89056` | ev/rea-inspect-session.json | inspect-web-page during 16 client-side route changes: storage KEY names, JSON body shapes, WebSocket shapes (values redacted by REA) |
| EIS | `ev_1cb76bac5b4066de62e0501ae42abc41d02d36ab2bb3624d2fdc51a9936bde82` | ev/rea-inspect-scripts.json | inspect-web-page of the dashboard with script sources (input of export-web-scripts) |
| EX | `ev_2509446a522ef3d56af823d201cbc539b99dabd9674d08c4fe98fe794a54c357` | ev/rea-export-scripts.json | export-web-scripts -> rea-scripts/ (55 verified scripts + manifest) |
| EO | `ev_94df617832963774dd9649d1d72b2371c2782eb3a9248605363c5748a9b17bcc` | ev/rea-observe-session.json | observe-web-session (45 s) while 8 routes were driven through Playwright |
| EL1 | `ev_5fb94a6e1289b29b447c407a3a7464c32d7a2198eca536a8ff0240fcf7b6407a` | ev/rea-listeners-1.json | inspect-web-event-listeners [role=tablist] button[role=tab] (chart range) |
| EL2 | `ev_c15d05b52087edc6de2c45ea3319b0416f320726a908e4814331b98109bbc4e3` | ev/rea-listeners-2.json | inspect-web-event-listeners button[aria-pressed] (hide balance) |
| EL3 | `ev_706f3d9ae267dbfe65861a839c117632708f6f924aeeca33df7fb6a74e35172f` | ev/rea-listeners-3.json | inspect-web-event-listeners theme toggle |
| EL4 | `ev_3312995b1e37237eabf3f7a8ac3a4cdaa6365f7f989ff6f9dde6b678d55eb5f7` | ev/rea-listeners-4.json | inspect-web-event-listeners notifications bell |
| EH | `ev_be6574845c5f8066377c26cc27a91326d2536bfd9351f9def25045c7d9d2fdce` | ev/rea-har-main.json | inspect-web-network-capture of har/main.har (redacted HAR of the full crawl) |
| EHA | `ev_b485a65c1dcb6181663b4cf8943434d33c60de84e1d8670f1d54a975b10bec90` | ev/rea-har-api.json | inspect-web-network-capture of har/api-only.har (41 unique /api requests, no bodies) |
| EC | `ev_f344fb02e8d5cbefc9769a21395cc0bebdba2ca0701353e91b1cace7d71a48a8` | ev/rea-compare-endpoints.json | analyze-javascript-application (5 key chunks) + compare-static-and-observed-endpoints vs api-only HAR |
| ET | `ev_569c294bf1c8fb3ce442c3eda7cd212ef493f38e20b38d5199ad7ee0a2daf03d` | ev/rea-targets.raw.json | list-browser-targets on the owner CDP browser (our tab F372…, owner tab untouched) |

Supporting (Playwright `connectOverCDP` because `capture-browser-scenario` is broken in this install):

- **D1 crawl** — `ev/pages/*.json` (redacted outlines per route), `ev/crawl-*.json`, `har/main.har`, `har/extra.har`, `har/vi.har`, screenshots `screens/<route>-desktop.webp|-390.webp` and `screens/vi-*`.
- **D2 states** — `ev/states.json`, `ev/states2.json`, `har/states*.har`, `screens/state-*` (loading, error, mocked populated data labelled `--mock-`, menus, drawer, theme, collapse, validation).
- **D3 auth** — `ev/pages/auth-*.json`, `ev/crawl-auth.json`, `ev/google-oauth-start.json`, `har/auth.har`, `screens/auth-*` (fresh isolated context, no account).
- **D4 code** — `src/_buildManifest.js`, `src/chunks/**` (100 page/shared chunks + 7 lazy), `pretty/**`.
- **D5 data** — `ev/api-shapes.json` (redacted JSON shapes of every GET the app made), `ev/websockets.json`, `ev/ssg-page-namespaces.json`, `ev/blocked-writes.json`.

## Screens (one per route)

### APP-1. [SCREEN] Screen /login -> /app/login
- Purpose: Email + password sign-in, remember me, 2FA step, Google sign-in, link to register/forgot password.
- Entry: public. Access: public (signed-in users are sent to /dashboard).
- Observed title EN "Sign In".
- No page-specific API call on load (layout calls only) or not loaded.
- Evidence: ev/pages/auth-login.json; screens/auth-login--email-suggest-desktop.webp, screens/auth-login--empty-submit-desktop.webp, screens/auth-login-390.webp, screens/auth-login-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-2. [SCREEN] Screen /register -> /app/register
- Purpose: Sign-up: intro step on mobile, name/email/phone/telegram/password/referral/terms, Google sign-up.
- Entry: public. Access: public.
- Observed title EN "Sign Up".
- No page-specific API call on load (layout calls only) or not loaded.
- Evidence: ev/pages/auth-register.json; screens/auth-register--invalid-desktop.webp, screens/auth-register-390.webp, screens/auth-register-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-3. [SCREEN] Screen /forgot-password -> /app/forgot-password
- Purpose: Request a password-reset email.
- Entry: public. Access: public.
- Observed title EN "Forgot Password".
- No page-specific API call on load (layout calls only) or not loaded.
- Evidence: ev/pages/auth-forgot-password.json; screens/auth-forgot-password--empty-submit-desktop.webp, screens/auth-forgot-password-390.webp, screens/auth-forgot-password-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-4. [SCREEN] Screen /auth/reset-password -> /app/reset-password
- Purpose: Set a new password from the emailed token, then redirect to /login after 2 s.
- Entry: public. Access: public (token in query).
- Observed title EN "Reset Password".
- No page-specific API call on load (layout calls only) or not loaded.
- Evidence: ev/pages/auth-auth_reset-password.json; screens/auth-auth_reset-password--empty-submit-desktop.webp, screens/auth-auth_reset-password-390.webp, screens/auth-auth_reset-password-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-5. [SCREEN] Screen /auth/verify-email -> /app/verify-email
- Purpose: Verify email with code/link; layout forces users with email_verified_at = null here.
- Entry: auth. Access: signed-in (unauth -> /login).
- Observed title EN "Sign In"; final URL /login.
- No page-specific API call on load (layout calls only) or not loaded.
- Evidence: ev/pages/auth-auth_verify-email.json; screens/auth-auth_verify-email-390.webp, screens/auth-auth_verify-email-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-6. [SCREEN] Screen /auth/complete-profile -> /app/complete-profile
- Purpose: Telegram-registered users complete name, country, birth date, gender.
- Entry: auth. Access: signed-in (unauth -> /login?callbackUrl=...).
- Observed title EN "Sign In"; final URL /login?callbackUrl=%2Fauth%2Fcomplete-profile.
- No page-specific API call on load (layout calls only) or not loaded.
- Evidence: ev/pages/auth-auth_complete-profile.json; screens/auth-auth_complete-profile-390.webp, screens/auth-auth_complete-profile-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-7. [SCREEN] Screen /auth/google -> /app/auth/google
- Purpose: Google OAuth callback: exchanges the code, stores token, or hands a 2FA temp token to /login.
- Entry: public. Access: public.
- Observed title EN "Signing In With Google".
- No page-specific API call on load (layout calls only) or not loaded.
- Evidence: ev/pages/auth-auth_google.json; screens/auth-auth_google-390.webp, screens/auth-auth_google-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-8. [SCREEN] Screen /auth/logout -> /app/logout
- Purpose: Calls POST /auth/logout, clears token + user_info, redirects (NOT visited in this research).
- Entry: account menu "Sign out". Access: signed-in.
- Observed title EN "—".
- No page-specific API call on load (layout calls only) or not loaded.
- Evidence: code only
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-9. [SCREEN] Screen /dashboard -> /app/dashboard
- Purpose: Greeting + tier + UID, 6 quick actions, balance card, 4 KPIs, monthly rebate chart (3M/6M/1Y), My Accounts, Recent Activity, For You (banner carousel + campaigns).
- Entry: sidebar Dashboard. Access: signed-in.
- Observed title EN "Dashboard | Backcom", VI "Bảng Điều Khiển | Backcom"; H1: <PII>.
- GETs on load: GET /api/user/transactions/summary, GET /api/user/dashboard/stats, GET /api/user/user-exchanges, GET /api/campaigns, GET /api/user/user-forex-exchanges, GET /api/user/profile, GET /api/user/notifications, GET /api/user/dashboard/cashback-chart, GET /api/market/ticker.
- Evidence: ev/pages/dashboard.json; screens/dashboard--dialog-desktop.webp, screens/dashboard-390.webp, screens/dashboard-desktop.webp, screens/vi-dashboard--dialog-desktop.webp, screens/vi-dashboard-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-10. [SCREEN] Screen /dashboard/exchanges -> /app/rebates/crypto
- Purpose: Linked exchange UIDs with rebate split, pending settlement, status tabs, filters, sort.
- Entry: Rebates > Crypto Rebates. Access: signed-in.
- Observed title EN "Crypto Rebates | Backcom", VI "Hoàn Phí Crypto | Backcom"; H1: Crypto Rebates.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/user/user-exchanges, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_exchanges.json; screens/dashboard_exchanges-390.webp, screens/dashboard_exchanges-desktop.webp, screens/vi-dashboard_exchanges-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-11. [SCREEN] Screen /dashboard/exchanges/[id] -> /app/rebates/crypto/[id]
- Purpose: One linked exchange: rebate details + daily history; "Connection not found." when missing.
- Entry: card in Crypto Rebates. Access: signed-in.
- Observed title EN "Crypto — Rebate Details | Backcom"; H1: … · Rebate Details.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/user/user-exchanges/1/history, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_exchanges_1.json; screens/dashboard_exchanges_1-390.webp, screens/dashboard_exchanges_1-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-12. [SCREEN] Screen /dashboard/exchanges/connect -> /app/rebates/connect
- Purpose: Pick an exchange or broker, read its guide/video/ref code, submit UID or MT account (+email for IB brokers).
- Entry: Connect Exchanges / Connect Brokers (?type=crypto|forex). Access: signed-in.
- Observed title EN "Connect a Crypto Exchange - Backcom.io", VI "Kết Nối Sàn Crypto - Backcom.io"; H1: Connect a Crypto Exchange.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/user/user-forex-exchanges, GET /api/exchanges, GET /api/user/user-exchanges, GET /api/market/ticker, GET /api/public/exchange-guides.
- Evidence: ev/pages/dashboard_exchanges_connect_type_crypto.json; screens/dashboard_exchanges_connect_type_crypto-390.webp, screens/dashboard_exchanges_connect_type_crypto-desktop.webp, screens/vi-dashboard_exchanges_connect_type_crypto-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-13. [SCREEN] Screen /dashboard/forex-exchanges -> /app/rebates/forex
- Purpose: Linked MT4/MT5 broker accounts with rebate and lots, email verification for some brokers.
- Entry: Rebates > Forex Rebates. Access: signed-in.
- Observed title EN "Forex Rebates | Backcom", VI "Backcom Forex | Backcom"; H1: Forex Rebates.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/user/user-forex-exchanges, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_forex-exchanges.json; screens/dashboard_forex-exchanges-390.webp, screens/dashboard_forex-exchanges-desktop.webp, screens/vi-dashboard_forex-exchanges-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-14. [SCREEN] Screen /dashboard/forex-exchanges/[id] -> /app/rebates/forex/[id]
- Purpose: One broker account: rebates; "Connection not found." when missing.
- Entry: row in Forex Rebates. Access: signed-in.
- Observed title EN "Forex — Rebates | Backcom"; H1: … · Rebates.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/user/user-forex-exchanges/1, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_forex-exchanges_1.json; screens/dashboard_forex-exchanges_1-390.webp, screens/dashboard_forex-exchanges_1-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-15. [SCREEN] Screen /dashboard/transactions -> /app/rebates/transactions
- Purpose: All wallet transactions grouped by day, kind tabs, status/source/range filters, search, CSV export, detail modal.
- Entry: Rebates > Transactions; balance History. Access: signed-in.
- Observed title EN "Transaction History | Backcom", VI "Lịch Sử Giao Dịch | Backcom"; H1: Transaction History.
- GETs on load: GET /api/user/transactions/summary, GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_transactions.json; screens/dashboard_transactions-390.webp, screens/dashboard_transactions-desktop.webp, screens/vi-dashboard_transactions-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-16. [SCREEN] Screen /dashboard/withdraw -> /app/rebates/withdraw
- Purpose: 3-step withdrawal (amount, network, whitelisted wallet/UID) + email OTP (+2FA) modal, recent withdrawals.
- Entry: Rebates > Withdraw; balance Withdraw. Access: signed-in.
- Observed title EN "Withdraw | Backcom", VI "Rút Tiền | Backcom"; H1: Withdraw.
- GETs on load: GET /api/user/transactions/summary, GET /api/user/networks, GET /api/user/whitelist-addresses, GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_withdraw.json; screens/dashboard_withdraw-390.webp, screens/dashboard_withdraw-desktop.webp, screens/vi-dashboard_withdraw-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-17. [SCREEN] Screen /dashboard/exness-turbo -> /app/exness-turbo
- Purpose: Exness short-hold bonus program: connect prompt, monthly period hero, by-tier and by-day breakdown, trades, rules.
- Entry: sidebar Exness Turbo (NEW). Access: signed-in.
- Observed title EN "Exness Turbo | Backcom.io", VI "Exness Turbo | Backcom.io"; H1: Exness Turbo.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/user/exness-turbo, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_exness-turbo.json; screens/dashboard_exness-turbo-390.webp, screens/dashboard_exness-turbo-desktop.webp, screens/vi-dashboard_exness-turbo-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-18. [SCREEN] Screen /dashboard/tasks -> /app/rewards/tasks
- Purpose: Points balance, next reward progress, 7-day check-in streak, volume tasks per exchange.
- Entry: Reward Hub > Tasks. Access: signed-in.
- Observed title EN "Rewards Hub | Backcom", VI "Trung Tâm Thưởng | Backcom"; H1: Rewards Hub.
- GETs on load: GET /api/user/checkin/config, GET /api/user/wallet, GET /api/user/checkin/status, GET /api/user/profile, GET /api/user/notifications, GET /api/user/redemption/inventory, GET /api/exchanges, GET /api/user/events, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_tasks.json; screens/dashboard_tasks-390.webp, screens/dashboard_tasks-desktop.webp, screens/vi-dashboard_tasks-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-19. [SCREEN] Screen /dashboard/rewards -> /app/rewards/shop
- Purpose: Redeem points for USDT vouchers or gifts; points history.
- Entry: Reward Hub > Rewards. Access: signed-in.
- Observed title EN "Redeem Rewards | Backcom", VI "Đổi Thưởng | Backcom"; H1: Redeem Rewards.
- GETs on load: GET /api/user/wallet, GET /api/user/profile, GET /api/user/redemption/inventory, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_rewards.json; screens/dashboard_rewards-390.webp, screens/dashboard_rewards-desktop.webp, screens/vi-dashboard_rewards-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-20. [SCREEN] Screen /dashboard/campaigns -> /app/events
- Purpose: Campaign/event list filtered by exchange with detail modal.
- Entry: not in sidebar (dashboard campaign links). Access: signed-in.
- Observed title EN "Events | Backcom", VI "Tổng Hợp Sự Kiện | Backcom"; H1: Events.
- GETs on load: GET /api/campaigns, GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_campaigns.json; screens/dashboard_campaigns-390.webp, screens/dashboard_campaigns-desktop.webp, screens/vi-dashboard_campaigns-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-21. [SCREEN] Screen /dashboard/referral -> /app/referral
- Purpose: Referral code/link, claimable USDT, friends list with 1M-volume milestones, how it works.
- Entry: sidebar Referral; quick action Refer Friends. Access: signed-in.
- Observed title EN "Referral Program | Backcom", VI "Giới Thiệu Bạn Bè | Backcom"; H1: Referral Program.
- GETs on load: GET /api/user/referral/reward-summary, GET /api/user/referral/referred-users, GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_referral.json; screens/dashboard_referral-390.webp, screens/dashboard_referral-desktop.webp, screens/vi-dashboard_referral-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-22. [SCREEN] Screen /dashboard/academy -> /app/academy
- Purpose: Course catalogue with level filter and My courses.
- Entry: sidebar Academy. Access: signed-in.
- Observed title EN "Academy | Backcom", VI "Học Viện | Backcom"; H1: Academy.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/user/academy/courses, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_academy.json; screens/dashboard_academy-390.webp, screens/dashboard_academy-desktop.webp, screens/vi-dashboard_academy-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-23. [SCREEN] Screen /dashboard/academy/[slug] -> /app/academy/[slug]
- Purpose: Course outline, enroll, progress.
- Entry: course card. Access: signed-in.
- Observed title EN "Forex Basics For Beginners | Backcom"; H1: Forex Basics For Beginners.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/user/academy/courses/forex-basics, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_academy_forex-basics.json; screens/dashboard_academy_forex-basics-390.webp, screens/dashboard_academy_forex-basics-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-24. [SCREEN] Screen /dashboard/academy/[slug]/[lesson] -> /app/academy/[slug]/[lesson]
- Purpose: Lesson reader with mark complete.
- Entry: lesson list. Access: signed-in.
- Observed title EN "What Forex Is, Who Trades It, And What The Odds Really Are | Backcom"; H1: What Forex Is, Who Trades It, And What The Odds Really Are.
- GETs on load: GET /api/user/notifications, GET /api/user/profile, GET /api/user/academy/courses/forex-basics/lessons/what-is-forex, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_academy_forex-basics_what-is-forex.json; screens/dashboard_academy_forex-basics_what-is-forex-390.webp, screens/dashboard_academy_forex-basics_what-is-forex-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-25. [SCREEN] Screen /dashboard/academy/[slug]/quiz/[id] -> /app/academy/[slug]/quiz/[id]
- Purpose: Lesson quiz: answer, submit, score vs pass score, attempts.
- Entry: lesson end. Access: signed-in.
- Observed title EN "Lesson 1 Check | Backcom"; H1: Lesson 1 Check.
- GETs on load: GET /api/user/academy/quizzes/1, GET /api/user/notifications, GET /api/user/profile, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_academy_forex-basics_quiz_1.json; screens/dashboard_academy_forex-basics_quiz_1-390.webp, screens/dashboard_academy_forex-basics_quiz_1-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-26. [SCREEN] Screen /dashboard/tools -> /app/tools
- Purpose: Index of 5 trading tools (rebate comparison is routed but not listed).
- Entry: sidebar Tools. Access: signed-in.
- Observed title EN "Trading Tools | Backcom", VI "Công Cụ Giao Dịch | Backcom"; H1: Trading Tools.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_tools.json; screens/dashboard_tools-390.webp, screens/dashboard_tools-desktop.webp, screens/vi-dashboard_tools-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-27. [SCREEN] Screen /dashboard/tools/position-size-calculator -> /app/tools/position-size-calculator
- Purpose: Lot size for a given risk (same logic as public tool, see ../tools/LEDGER.md).
- Entry: Tools. Access: signed-in.
- Observed title EN "Position Size Calculator | Backcom", VI "Tính Khối Lượng Vào Lệnh | Backcom"; H1: Position Size Calculator.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_tools_position-size-calculator.json; screens/dashboard_tools_position-size-calculator-390.webp, screens/dashboard_tools_position-size-calculator-desktop.webp, screens/vi-dashboard_tools_position-size-calculator-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-28. [SCREEN] Screen /dashboard/tools/rebate-comparison -> /app/tools/rebate-comparison
- Purpose: Forex broker rebate comparison table (SSG props rows, dataDate).
- Entry: direct link only. Access: signed-in.
- Observed title EN "Forex Broker Rebate Comparison | Backcom", VI "So Sánh Hoàn Phí Các Sàn Forex | Backcom"; H1: Forex Broker Rebate Comparison.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_tools_rebate-comparison.json; screens/dashboard_tools_rebate-comparison-390.webp, screens/dashboard_tools_rebate-comparison-desktop.webp, screens/vi-dashboard_tools_rebate-comparison-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-29. [SCREEN] Screen /dashboard/tools/economic-calendar -> /app/tools/economic-calendar
- Purpose: Economic calendar (SSG props initial, bounds, updatedAtLabel).
- Entry: Tools. Access: signed-in.
- Observed title EN "Economic Calendar | Backcom", VI "Lịch Kinh Tế | Backcom"; H1: Economic Calendar.
- GETs on load: GET /api/user/notifications, GET /api/user/profile, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_tools_economic-calendar.json; screens/dashboard_tools_economic-calendar-390.webp, screens/dashboard_tools_economic-calendar-desktop.webp, screens/vi-dashboard_tools_economic-calendar-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-30. [SCREEN] Screen /dashboard/tools/fear-greed-index -> /app/tools/fear-greed-index
- Purpose: Crypto Fear & Greed (SSG props series, staleSince).
- Entry: Tools. Access: signed-in.
- Observed title EN "Crypto Fear & Greed Index | Backcom", VI "Chỉ Số Sợ Hãi & Tham Lam Crypto | Backcom"; H1: Crypto Fear & Greed Index.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_tools_fear-greed-index.json; screens/dashboard_tools_fear-greed-index-390.webp, screens/dashboard_tools_fear-greed-index-desktop.webp, screens/vi-dashboard_tools_fear-greed-index-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-31. [SCREEN] Screen /dashboard/tools/forex-market-hours -> /app/tools/forex-market-hours
- Purpose: Forex session clock.
- Entry: Tools. Access: signed-in.
- Observed title EN "Forex Market Hours | Backcom", VI "Giờ Giao Dịch 4 Phiên Forex | Backcom"; H1: Forex Market Hours.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_tools_forex-market-hours.json; screens/dashboard_tools_forex-market-hours-390.webp, screens/dashboard_tools_forex-market-hours-desktop.webp, screens/vi-dashboard_tools_forex-market-hours-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-32. [SCREEN] Screen /dashboard/tools/candlestick-patterns -> /app/tools/candlestick-patterns
- Purpose: 44 candlestick + 9 chart pattern flashcards (SSG props cards).
- Entry: Tools. Access: signed-in.
- Observed title EN "Candlestick Patterns | Backcom", VI "Mô Hình Nến Nhật | Backcom"; H1: Candlestick Patterns.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_tools_candlestick-patterns.json; screens/dashboard_tools_candlestick-patterns-390.webp, screens/dashboard_tools_candlestick-patterns-desktop.webp, screens/vi-dashboard_tools_candlestick-patterns-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-33. [SCREEN] Screen /dashboard/support -> /app/support
- Purpose: Ticket list with unread count; New ticket.
- Entry: sidebar Support. Access: signed-in.
- Observed title EN "Support | Backcom", VI "Hỗ Trợ | Backcom"; H1: Support.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/user/tickets, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_support.json; screens/dashboard_support-390.webp, screens/dashboard_support-desktop.webp, screens/vi-dashboard_support-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-34. [SCREEN] Screen /dashboard/support/create -> /app/support/new
- Purpose: Subject, category, message form.
- Entry: Support > New ticket. Access: signed-in.
- Observed title EN "New ticket | Backcom", VI "Tạo ticket | Backcom"; H1: New ticket.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_support_create.json; screens/dashboard_support_create-390.webp, screens/dashboard_support_create-desktop.webp, screens/vi-dashboard_support_create-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-35. [SCREEN] Screen /dashboard/support/[id] -> /app/support/[id]
- Purpose: Ticket thread with replies (polled), reply box, close; "Ticket not found." for missing ids.
- Entry: ticket row. Access: signed-in.
- Observed title EN "Support | Backcom".
- GETs on load: GET /api/user/profile, GET /api/user/tickets/1, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_support_1.json; screens/dashboard_support_1-390.webp, screens/dashboard_support_1-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-36. [SCREEN] Screen /dashboard/settings -> /app/settings
- Purpose: Settings shell; default tab = Profile.
- Entry: sidebar Settings. Access: signed-in.
- Observed title EN "Profile · Settings | Backcom", VI "Hồ Sơ · Cài Đặt | Backcom"; H1: Profile; final URL /dashboard/settings/profile.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker, GET /api/countries.
- Evidence: ev/pages/dashboard_settings.json; screens/dashboard_settings-390.webp, screens/dashboard_settings-desktop.webp, screens/vi-dashboard_settings-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-37. [SCREEN] Screen /dashboard/settings/profile -> /app/settings/profile
- Purpose: Referral code card, avatar (library/upload/remove), first/last name, email (read-only), country.
- Entry: Settings > Profile. Access: signed-in.
- Observed title EN "Profile · Settings | Backcom", VI "Hồ Sơ · Cài Đặt | Backcom"; H1: Profile.
- GETs on load: GET /api/user/profile, GET /api/countries, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_settings_profile.json; screens/dashboard_settings_profile-390.webp, screens/dashboard_settings_profile-desktop.webp, screens/vi-dashboard_settings_profile-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-38. [SCREEN] Screen /dashboard/settings/security -> /app/settings/security
- Purpose: Change password (identity by password or email code), email verification status, 2FA setup/disable.
- Entry: Settings > Security. Access: signed-in.
- Observed title EN "Security · Settings | Backcom", VI "Bảo Mật · Cài Đặt | Backcom"; H1: Security.
- GETs on load: GET /api/user/profile, GET /api/2fa/status, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_settings_security.json; screens/dashboard_settings_security-390.webp, screens/dashboard_settings_security-desktop.webp, screens/vi-dashboard_settings_security-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-39. [SCREEN] Screen /dashboard/settings/wallets -> /app/settings/wallets
- Purpose: Whitelisted addresses and exchange UIDs; add (OTP); on-chain wallet video verification.
- Entry: Settings > Withdrawal Wallets. Access: signed-in.
- Observed title EN "Withdrawal Wallets · Settings | Backcom", VI "Ví Rút Tiền · Cài Đặt | Backcom"; H1: Withdrawal Wallets.
- GETs on load: GET /api/user/whitelist-addresses, GET /api/user/profile, GET /api/user/notifications, GET /api/user/networks, GET /api/user/wallet-reviews, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_settings_wallets.json; screens/dashboard_settings_wallets-390.webp, screens/dashboard_settings_wallets-desktop.webp, screens/vi-dashboard_settings_wallets-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-40. [SCREEN] Screen /dashboard/settings/emails -> /app/settings/emails
- Purpose: Master switch + per-category email toggles (weekly report, promotions).
- Entry: Settings > Email. Access: signed-in.
- Observed title EN "Email Preferences · Settings | Backcom", VI "Email Của Tôi · Cài Đặt | Backcom"; H1: Email Preferences.
- GETs on load: GET /api/user/email-preferences, GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_settings_emails.json; screens/dashboard_settings_emails-390.webp, screens/dashboard_settings_emails-desktop.webp, screens/vi-dashboard_settings_emails-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-41. [SCREEN] Screen /dashboard/settings/telegram -> /app/settings/telegram
- Purpose: Link/unlink Telegram via bot deep link or Mini App.
- Entry: Settings > Telegram; Telegram link prompt "Link Now". Access: signed-in.
- Observed title EN "Telegram · Settings | Backcom", VI "Telegram · Cài Đặt | Backcom"; H1: Telegram.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_settings_telegram.json; screens/dashboard_settings_telegram-390.webp, screens/dashboard_settings_telegram-desktop.webp, screens/vi-dashboard_settings_telegram-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-42. [SCREEN] Screen /dashboard/notifications -> /app/notifications
- Purpose: Full notification list with Mark all as read.
- Entry: header bell "View all". Access: signed-in.
- Observed title EN "Notifications | Backcom", VI "Thông Báo | Backcom"; H1: Notifications.
- GETs on load: GET /api/user/notifications, GET /api/user/profile, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_notifications.json; screens/dashboard_notifications-390.webp, screens/dashboard_notifications-desktop.webp, screens/vi-dashboard_notifications-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-43. [SCREEN] Screen /dashboard/docs -> /app/docs
- Purpose: Help-centre topic index (live figures).
- Entry: sidebar Documentation. Access: signed-in.
- Observed title EN "Documentation | Backcom", VI "Tài Liệu | Backcom"; H1: Documentation.
- GETs on load: GET /api/user/profile, GET /api/exchanges, GET /api/user/notifications, GET /api/user/referral/reward-summary, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_docs.json; screens/dashboard_docs-390.webp, screens/dashboard_docs-desktop.webp, screens/vi-dashboard_docs-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-44. [SCREEN] Screen /dashboard/docs/[id] -> /app/docs/[topic]
- Purpose: Topic articles: start, rebates, connect, forex, balance, withdraw, wallets, security, telegram, referral, rewards, faq, support.
- Entry: docs index. Access: signed-in.
- Observed title EN "Quick Start | Documentation | Backcom"; H1: Quick Start.
- GETs on load: GET /api/user/notifications, GET /api/user/profile, GET /api/user/referral/reward-summary, GET /api/user/networks, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_docs_start.json; screens/dashboard_docs_start-390.webp, screens/dashboard_docs_start-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-45. [SCREEN] Screen /dashboard/docs/exchanges -> /app/docs/exchanges
- Purpose: Per-exchange guide index.
- Entry: docs index. Access: signed-in.
- Observed title EN "Exchange Guides | Documentation | Backcom", VI "Hướng Dẫn Theo Sàn | Tài Liệu | Backcom"; H1: Exchange Guides.
- GETs on load: GET /api/user/profile, GET /api/user/referral/reward-summary, GET /api/exchanges, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_docs_exchanges.json; screens/dashboard_docs_exchanges-390.webp, screens/dashboard_docs_exchanges-desktop.webp, screens/vi-dashboard_docs_exchanges-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-46. [SCREEN] Screen /dashboard/docs/exchanges/[slug] -> /app/docs/exchanges/[slug]
- Purpose: How to get rebates on one exchange (okx, exness, hfm, vantage, vtmarkets, ecmarkets, ultima, ...).
- Entry: docs exchanges. Access: signed-in.
- Observed title EN "How to Get OKX Rebates | Backcom"; H1: How to Get OKX Rebates.
- GETs on load: GET /api/exchanges, GET /api/user/profile, GET /api/public/exchange-guides, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_docs_exchanges_okx.json; screens/dashboard_docs_exchanges_okx-390.webp, screens/dashboard_docs_exchanges_okx-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-47. [SCREEN] Screen /dashboard/install-app -> /app/install
- Purpose: PWA install guide: this device detection, Chrome/Edge install button, iPhone 4-step and Android guides.
- Entry: sidebar Install App. Access: signed-in.
- Observed title EN "Install Backcom.io On Your Phone - Backcom.io", VI "Cài Backcom.io Lên Điện Thoại - Backcom.io"; H1: Install Backcom.io On Your Phone.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_install-app.json; screens/dashboard_install-app-390.webp, screens/dashboard_install-app-desktop.webp, screens/vi-dashboard_install-app-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-48. [SCREEN] Screen /dashboard/404 -> /app/404
- Purpose: Dashboard-styled "Page Not Found" with Back to Dashboard / Contact Support.
- Entry: in-app 404. Access: signed-in.
- Observed title EN "Page Not Found | Backcom"; H1: Page Not Found.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/dashboard_404.json; screens/dashboard_404-390.webp, screens/dashboard_404-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-49. [SCREEN] Screen /404 -> /app/[...missing]
- Purpose: Global 404 "This Page Fell Off The Chart" with requested path and shortcuts.
- Entry: unknown path. Access: any.
- Observed title EN "404 — Backcom", VI "404 — Backcom"; H1: This Page Fell Off The Chart.
- GETs on load: GET /api/user/profile.
- Evidence: ev/pages/dashboard_this-route-does-not-exist.json; screens/dashboard_this-route-does-not-exist-390.webp, screens/dashboard_this-route-does-not-exist-desktop.webp, screens/vi-dashboard_this-route-does-not-exist-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-50. [SCREEN] Screen /premium -> /app/premium
- Purpose: B-Snipers premium group landing (VI copy).
- Entry: not in nav (direct link). Access: signed-in (unauth -> /login?callbackUrl=%2Fpremium).
- Observed title EN "B-Snipers Premium | Backcom", VI "B-Snipers Premium | Backcom"; H1: B-SNIPERS.
- GETs on load: GET /api/user/profile, GET /api/user/notifications, GET /api/market/ticker.
- Evidence: ev/pages/premium.json; screens/premium-390.webp, screens/premium-desktop.webp, screens/vi-premium-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

### APP-51. [SCREEN] Screen / -> /app
- Purpose: Redirects to /dashboard or /login.
- Entry: root. Access: any.
- Observed title EN "—".
- No page-specific API call on load (layout calls only) or not loaded.
- Evidence: code only
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

## Shell, navigation and layout

### APP-52. [SHELL] App shell: fixed glass sidebar (desktop), glass top bar, content max-width 1400 px
- Desktop (lg >= 1024 px): left sidebar `lg-glass` rounded 2xl, width 16 rem (expanded) or 5.5 rem (collapsed); top bar fixed at top-3/right-3, height 56 px, left edge follows the sidebar width.
- Content column `mx-auto max-w-[1400px] space-y-5 px-2 py-4 sm:px-4 lg:px-2 lg:py-2`.
- Brand logo at top of sidebar links to /dashboard. "App V2" label under resources (title "Backcom App V2"; "V2" when collapsed).
- Evidence: pretty/1584.js L420-560; screens/dashboard-desktop.webp
- REA review evidence: EB `ev_003b81f786d4…`, EIS `ev_1cb76bac5b40…`

### APP-53. [SHELL] Sidebar navigation items, order, badges and active rule
- Order: Dashboard /dashboard · Rebates (group) · Exness Turbo /dashboard/exness-turbo (exness highlight style + NEW badge) · Reward Hub (group, flame badge icon) · Referral · Academy · Tools · Support · Settings.
- Rebates group sub-items: Crypto Rebates /dashboard/exchanges, Forex Rebates /dashboard/forex-exchanges, Transactions /dashboard/transactions, Withdraw /dashboard/withdraw. Reward Hub sub-items: Tasks /dashboard/tasks, Rewards /dashboard/rewards.
- Active rule eH(href): pathname === href, or startsWith(href + "/") for /dashboard/settings, /dashboard/docs, /dashboard/tools only.
- Groups auto-expand when the current path equals one of their sub hrefs; expanded groups are remembered in state (array of names).
- role=admin inserts "Admin Dashboard" (/admin, red ADMIN badge) at index 1; role=editor inserts "Quản lý Website" (/admin/site/exchanges, EDITOR badge). BackComTrader: no admin items in the user app.
- Evidence: pretty/1584.js L256-330; screens/state-mobile-drawer-390.webp; ev/pages/dashboard.json links
- REA review evidence: EB `ev_003b81f786d4…`, EO `ev_94df61783296…`

### APP-54. [SHELL] Resources block: Blog (external), Documentation, Install App, Collapse
- Blog -> https://backcom.io/blog (new tab, external icon). BackComTrader maps it to /{lang}/blog.
- Documentation /dashboard/docs (active also for sub paths). Install App /dashboard/install-app.
- Collapse button toggles the compact sidebar (icons only, labels hidden, items centred); state is in memory only (resets on reload).
- Evidence: pretty/1584.js L470-520; screens/state-sidebar-collapsed-desktop.webp
- REA review evidence: EB `ev_003b81f786d4…`

### APP-55. [SHELL] Top bar right cluster: ticker, language menu, theme toggle, bell, account menu
- Left->right: live ticker (flex-1), language dropdown (flag + code), theme toggle, notifications button (badge), user button (avatar initial or image, name + email).
- Account dropdown: Settings link, Sign out -> /auth/logout (destructive; never auto-triggered).
- Evidence: pretty/1584.js L500-640; screens/state-account-menu-desktop.webp, screens/state-language-menu-desktop.webp
- REA review evidence: EB `ev_003b81f786d4…`, EL3 `ev_706f3d9ae267…`, EL4 `ev_3312995b1e37…`

### APP-56. [SHELL] Mobile chrome (< 1024 px): top bar + bottom tab bar + slide-in drawer
- Top bar: logo, language button, theme toggle, bell link (/dashboard/notifications), grid button that opens the drawer.
- Bottom tab bar (5): Rebates (/dashboard/exchanges), Transactions, Dashboard (logo image, centre), Reward Hub (/dashboard/tasks, badge), Settings; active item gets an animated pill (framer-motion layout id).
- Drawer: close button, profile card (avatar, name, email, tier chip) -> /dashboard/settings, full nav incl. groups and resources, language segmented EN/VI, theme toggle, Sign out.
- Drawer closes on route change.
- Evidence: pretty/1584.js L640-900; screens/state-mobile-drawer-390.webp; screens/dashboard-390.webp
- REA review evidence: EB `ev_003b81f786d4…`, EO `ev_94df61783296…`

### APP-57. [SHELL] Auth guard and email-verification gate
- No session -> pages push /auth/login (alias of /login); middleware also 307-redirects /_next/data for unauthenticated users; SSR redirect keeps callbackUrl (observed /login?callbackUrl=%2Fdashboard).
- Signed-in user with email_verified_at === null is replaced to /auth/verify-email by the layout.
- Non-admin opening an admin page -> /dashboard.
- Evidence: pretty/1584.js L247-253; pretty/pages_dashboard_exchanges L22; ev/crawl-auth.json
- REA review evidence: EB `ev_003b81f786d4…`, EHA `ev_b485a65c1dcb…`

### APP-58. [SHELL] Global loading splash while the user/session loads
- Full-screen splash: logo mark with animated dots, "Trade Smarter, Earn More", "Loading..." (observed when /api/user/* GETs were delayed 7 s).
- Axios interceptors dispatch window CustomEvent "showLoading" when a request is pending for > 300 ms and "hideLoading" when the counter returns to 0.
- Evidence: screens/state-dashboard-loading-desktop.webp, screens/state-dashboard-loading-390.webp; src/chunks/pages/_app (t7/re)
- REA review evidence: EB `ev_003b81f786d4…`

### APP-59. [SHELL] Tier modal exists but has no trigger (dead UI) *(optional / out of scope)*
- A dialog (title dashboard:tier.title, list of Platinum/Diamond/Gold/Silver with bonus and volume, current tier ring) is rendered with open state eF, but nothing calls eL(true); only its Close button exists.
- BackComTrader: optional; if shown, use the tier table from APP-TIER obligations and no invented benefits.
- Evidence: pretty/1584.js L885-915
- REA review evidence: EB `ev_003b81f786d4…`

### APP-60. [SHELL] Cookie consent bar on every app page
- Fixed bottom card "Cookies On Backcom.io" with Customise, Reject, Accept and a Cookie Policy link (https://backcom.io/en/cookie-policy | /vi/chinh-sach-cookie); sets CSS var --bc-consent-h (122 px) on <html>; GA4 loads consent-gated.
- Settings has a "Cookie Settings" tab entry (measurement cookies and privacy).
- Evidence: screens/dashboard-desktop.webp; ev/pages/dashboard_settings_emails.json
- REA review evidence: EB `ev_003b81f786d4…`

## Live ticker

### APP-61. [TICK] Live ticker instruments (22) with label, Binance symbol, source, digits and group
- XAU/USD XAUUSDT fut 2 metal · BTC BTCUSDT spot 0 crypto · EUR/USD EURUSDT spot 4 fx · ETH spot 2 · XAG/USD XAGUSDT fut 3 metal · WTI CLUSDT fut 2 energy · SOL spot 2 · Brent BZUSDT fut 2 energy · BNB spot 2 · S&P 500 (SPY) SPYUSDT fut 2 equity · XRP spot 4 · Nasdaq (QQQ) QQQUSDT fut 2 equity · DOGE spot 5 · XPT/USD XPTUSDT fut 2 metal · TON spot 3 · NVDA fut 2 · ADA spot 4 · TSLA fut 2 · LINK spot 2 · TRX spot 4 · SUI spot 4 · AVAX spot 2.
- Icons /images/market/<KEY>.png (svg for XAU, XAG, WTI, BRENT, XPT); on error a coloured dot by group (metal amber, energy orange, fx sky, equity violet, crypto primary).
- Evidence: pretty/1584.js L8-60
- REA review evidence: EB `ev_003b81f786d4…`, EI `ev_d88d402bdbf0…`

### APP-62. [TICK] Ticker data: REST snapshot + two Binance WebSocket streams
- On mount: GET /api/market/ticker -> data.quotes[{key,price,changePct}] (22), plus WebSockets wss://stream.binance.com:9443/stream?streams=<spot syms>@ticker/... and wss://fstream.binance.com/market/stream?streams=<fut syms>@ticker/....
- Message: JSON {stream, data:{s, c, P, ...}}; only data.s (symbol), data.c (last price) and data.P (24 h %) are used; ignored unless price is finite and > 0.
- Updates are buffered and flushed every 1000 ms; a changed price flashes up (emerald) or down (red) for 700 ms.
- REST re-poll every 30 s only when no socket is OPEN and the tab is visible. Reconnect backoff min(30 s, 1 s·2^(n-1)); sockets close when the tab is hidden and reopen (plus REST) on visible.
- Evidence: pretty/1584.js L100-160; ev/websockets.json; test vectors APP-V* "ticker"
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`, EH `ev_be6574845c5f…`

### APP-63. [TICK] Ticker rendering: LIVE pill, marquee, tooltip
- LIVE pill emerald + pulsing dot when any socket is open, title "Live prices from Binance" / "Giá trực tiếp từ Binance"; grey "Connecting…" / "Đang kết nối…" otherwise.
- Marquee: list duplicated (second copy aria-hidden), CSS var --lg-marquee-duration = max(20, round(scrollWidth/60)) s, recomputed by ResizeObserver; skeleton of 4 pills before first data.
- Each item: icon, label, price toLocaleString en-US with the instrument digits, ▲/▼ + |changePct|.toFixed(2)%; title "<label> · 24h change: +x.xx%" (VI "Thay đổi 24 giờ"). Region aria-label "Market prices" / "Giá thị trường".
- BackComTrader: keep the same feed design but source quotes from our own backend later (no Binance branding implied).
- Evidence: pretty/1584.js L60-190; screens/dashboard-desktop.webp
- REA review evidence: EB `ev_003b81f786d4…`, EI `ev_d88d402bdbf0…`

## Notifications

### APP-64. [NOTIF] Notifications polling hook and unread badge
- GET /api/user/notifications on mount, every 60 s when !document.hidden, and on window focus / visibilitychange.
- unread = items with read !== true; badge on the bell shows count, "9+" when > 9 (primary background).
- Opening the dropdown forces a silent refresh.
- Evidence: pretty/1584.js L1346-1375; ev/states.json; screens/state-notifications-dropdown-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`, EL4 `ev_3312995b1e37…`

### APP-65. [NOTIF] Notifications dropdown and page
- Dropdown (desktop): title, "N unread" pill, "Mark all as read" (only when unread > 0), list max-height 420 px, empty text, "View all" -> /dashboard/notifications.
- Item icon by type: transaction_approved, transaction_rejected, forex_approved, ticket_reply, wallet_verified, wallet_rejected, deposit (each with its own icon/tone); exchange_logo image wins when present.
- Clicking an item marks it read optimistically (PATCH /api/user/notifications/{id}/read) and navigates; "Mark all" PATCH /api/user/notifications/read-all (writes; not exercised).
- Page /dashboard/notifications: H1 "Notifications", subtitle "Stay updated with your trading activities", Mark all as read, empty "No notifications yet".
- Evidence: pretty/1584.js L540-600, L1376-1420; screens/state-notifications-dropdown--mock-desktop.webp; screens/dashboard_notifications-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

## Language

### APP-66. [I18N] Locales and URL scheme
- Next i18n: en (default, no prefix) and vi (/vi prefix). Translations come from next-i18next stores embedded in SSG page props (28 namespaces, 3,634 EN / 3,631 VI strings in i18n-en.json / i18n-vi.json).
- Every API request carries X-Locale: vi|en from <html lang>.
- BackComTrader: /app/... routes with the same two locales (lang switch keeps the path).
- Evidence: ev/ssg-page-namespaces.json; src/chunks/pages/_app (X-Locale interceptor)
- REA review evidence: EB `ev_003b81f786d4…`, EHA `ev_b485a65c1dcb…`

### APP-67. [I18N] Language switch keeps the route and reloads 3 namespaces
- Menu items English / Tiếng Việt with flags /images/flags/{en,vi}.svg; current item highlighted.
- eX(code): reloadResources(code, [common, dashboard, dashboard/navigation]) -> changeLanguage -> router.push(same pathname+query, asPath, {locale, scroll:false}) -> <html lang> updated. No API write.
- Evidence: pretty/1584.js L330-345; screens/state-language-menu-desktop.webp; screens/vi-dashboard-desktop.webp
- REA review evidence: EB `ev_003b81f786d4…`, EO `ev_94df61783296…`

## Theme

### APP-68. [THEME] Theme toggle (dark default) persisted in localStorage "theme"
- Inline head script: stored "light"|"dark" else dark (prefers-color-scheme also maps to dark); adds class "dark" on <html>.
- Toggle button aria-label "Switch to light mode" / "Switch to dark mode", title "Light mode"/"Dark mode"; labelled variant shows "Light"/"Dark".
- Light theme restyles cards and ticker text (text-gray-900); `keep-dark` sections (balance hero) stay dark.
- Evidence: pretty/1584.js L201-210; screens/state-dashboard-light-desktop.webp, screens/state-dashboard-light-390.webp
- REA review evidence: EB `ev_003b81f786d4…`, EL3 `ev_706f3d9ae267…`, EI `ev_d88d402bdbf0…`

## Dashboard

### APP-69. [DASH] Dashboard data loading (5 parallel sources)
- Promise.all(GET /user/transactions/summary, GET /user/dashboard/stats) -> summary + first 7 transactions + stats.volume/pending; toast "toast.loading_error" on failure.
- Promise.allSettled(GET /user/user-exchanges, GET /user/user-forex-exchanges) -> account rows.
- GET /campaigns -> filter tag === "Backcom", sort by created_at||start_date desc.
- GET /user/profile -> email_verified_at (verification banner) when the user has no telegram_id.
- Page renders only after mount (client-only); title "<index.title> | Backcom".
- Evidence: pretty/pages_dashboard L680-760; har/main.har
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`, EH `ev_be6574845c5f…`

### APP-70. [DASH] Welcome card: avatar, greeting by hour, name, tier badge, copyable UID
- Greeting key home.greeting.morning (< 12 h local), afternoon (< 18 h), evening.
- H1 = user.name || user.email; tier badge text "Silver" for missing/"Basic" tier (silver gradient), else tier.toUpperCase() (gold gradient).
- UID chip "UID <uid>" copies to clipboard, toast home.uid_copied, check icon for 1.5 s.
- Avatar: image if user.avatar, else first letter of name uppercased in a primary-tinted circle.
- Evidence: pretty/pages_dashboard L780-800, L757; screens/dashboard-desktop.webp
- REA review evidence: EB `ev_003b81f786d4…`, EI `ev_d88d402bdbf0…`

### APP-71. [DASH] Quick actions grid (6)
- Connect Exchanges -> /dashboard/exchanges/connect?type=crypto; Connect Brokers -> ?type=forex; Withdraw -> /dashboard/withdraw; History -> /dashboard/transactions; Earn Rewards -> /dashboard/tasks; Refer Friends -> /dashboard/referral.
- grid-cols-3 on mobile, 6 from sm; icon tile + 2-line label.
- Evidence: pretty/pages_dashboard L760-770; screens/dashboard-390.webp
- REA review evidence: EB `ev_003b81f786d4…`

### APP-72. [DASH] Available balance card with hide toggle
- available = parseFloat(summary.balance.current); Withdrawn = summary.withdraw.completed; Withdrawing = summary.withdraw.pending (amber).
- Amounts "$" + CZ(x) (2 decimals en-US) with count-up animation; skeleton while loading.
- Eye button toggles hidden: localStorage dashboard_balance_hidden "1"/"0"; hidden = blur(10px) + opacity .75 + scale .97 over 320 ms, then digits replaced by 8 (screen-reader hidden).
- Buttons: Withdraw (primary) -> /dashboard/withdraw, History -> /dashboard/transactions.
- Evidence: pretty/5940-* M()/C(); pretty/pages_dashboard L810; screens/state-balance-hidden-desktop.webp
- REA review evidence: EL2 `ev_c15d05b52087…`, EI `ev_d88d402bdbf0…`

### APP-73. [DASH] KPI cards (4) and their formulas
- Rebates To Wallet = summary.balance.total_earned (accent); hint "$x cashback pending" when stats.pending_cashback.value > 0 else "All time, credited to your Backcom wallet".
- Forex Rebates = Σ forex rebate_earned; hint "Paid directly by your brokers".
- Crypto Volume = stats.total_volume.value formatted S(): ≥1e9 "$x.xB", ≥1e6 "$x.xM", ≥1e4 "$x.xK", else "$"+CZ; hint "<Σ trading_lots> forex lots traded".
- Active Accounts = verified crypto + verified forex (status approved/verified/connected/active); hint "<c> crypto · <f> forex".
- Evidence: pretty/pages_dashboard L815-830; screens/state-dashboard--mock-populated-desktop.webp; test vectors (observed) dashboard KPIs
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

## Dashboard chart

### APP-74. [CHART] Monthly Rebates chart: periods, request, buckets
- Tabs 3m / 6m (default) / 1y (role=tablist, uppercase); each change GETs /api/user/dashboard/cashback-chart?period=<p> (observed 6m, 3m, 1y).
- Buckets = every month from the 1st of (now − period) to the current month, UTC, keyed "Mon YYYY" (6m -> 7 bars).
- Missing months render 0; response months map by key.
- Evidence: pretty/pages_dashboard L296-316; ev/states2.json; screens/state-dashboard-chart-3m-desktop.webp, screens/state-dashboard-chart-1y-desktop.webp
- REA review evidence: EL1 `ev_5fb94a6e1289…`, EHA `ev_b485a65c1dcb…`, EI `ev_d88d402bdbf0…`

### APP-75. [CHART] Chart aggregation: top-4 exchanges + Other, colours, labels, total
- Series = exchanges sorted by summed value desc; top 4 get #8DFF08, #08FFB5, #38BDF8, #A78BFA; the rest are summed into "__other" (#6B7280, label home.chart.other).
- X label: EN month short, VI "T<n>"; when the range spans 2 calendar years and period is 1y, label gets "/YY".
- Total for period = Σ row.total ("$"+CZ, skeleton while first load); legend chips shown when there is data.
- Empty state when not loading and total = 0: dashed box "No rebates in this period yet" + hint.
- Evidence: pretty/pages_dashboard L306-345; screens/state-dashboard--mock-populated-desktop.webp; vectors "chart"
- REA review evidence: EI `ev_d88d402bdbf0…`

### APP-76. [CHART] Chart drawing (Recharts stacked bars)
- Height 220 px, margin {4,4,0,0}, barCategoryGap 28 %, maxBarSize 36, stackId "r", top segment radius [5,5,0,0], no animation; horizontal grid rgba(255,255,255,.06).
- Y axis width 48, ticks: ≥1000 -> "$x.xk" (≥10000 no decimals) else "$x", integers only; axis text #6B7280 11 px.
- Tooltip glass: month key, "$total", then series with value > 0 (colour dot, name, "$value"). Refetch keeps old bars at 50 % opacity.
- BackComTrader: render with our vendored chart lib or SVG; colours from gold token scale.
- Evidence: pretty/pages_dashboard L370-420
- REA review evidence: EB `ev_003b81f786d4…`

## Dashboard

### APP-77. [DASH] My Accounts card
- Rows: crypto (exchange.name, "UID <uid>", earned = total_exchange_cashback_amount + total_backcom_cashback_amount) and forex (exchange.name, ref = connection_data.client_uid ?? mt5_account ?? mt4_account ?? account ?? email, earned = rebate_earned).
- Sorted by earned desc, top 5; header "<n> Crypto · <m> Forex"; status chip only when not verified (Pending amber / Rejected red / Inactive grey); row links to the crypto or forex list.
- Footer buttons View crypto / View forex. Empty: "No accounts yet", hint, Connect Exchanges + Connect Brokers.
- Evidence: pretty/5940-* $(); pretty/pages_dashboard L720-745; screens/dashboard-desktop.webp (empty) and state-dashboard--mock-populated-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

### APP-78. [DASH] Recent Activity card
- First 7 transactions from summary; each: icon (withdraw/referral image or exchange logo), title (Withdrawal / Referral reward / exchange name / Cashback), date ("Yesterday, 19:07", "Nov 29, 19:07"), signed amount ("+$" incoming, "-$" withdraw) and status label: completed "Completed" (primary), pending "Processing" (amber), approved "Approved" (sky), rejected "Failed" (red).
- Header link View all -> /dashboard/transactions; empty "No transactions yet".
- Evidence: pretty/5940-* F(); screens/state-dashboard--mock-populated-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`

### APP-79. [DASH] For You: banner carousel + campaigns + campaign modal
- Carousel banners: /images/banners/gioi-thieu-ban-be-720x90.png -> /dashboard/referral and /images/banners/okx-720x90.png -> https://go.backcom.io/okx (external); autoplay 5 s with 500 ms fade, pauses on hover, swipe/drag > 50 px, dots "Go to banner N".
- Campaign list (max 4): thumb (16:9), title (title_vi when vi), date range dd/MM - dd/MM; click opens a modal: thumbnail, H1, start/end, sanitised HTML content (sanitize-html allowlist), CTA Join -> link_to_post (http/https only, window.open noopener) else Close.
- Empty "No campaigns"; skeletons while loading.
- Evidence: pretty/pages_dashboard L170-230, L440-520; screens/state-campaign-modal-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

### APP-80. [DASH] Telegram link prompt dialog
- Shown on dashboard when user has no telegram_id and localStorage tg_link_prompt_snooze_until <= now.
- Content: Telegram logo, title, description, 3 benefits (quick login, alerts, rewards), "Link Now" -> /dashboard/settings/telegram, "Maybe later" -> snooze now + 3 days (259 200 000 ms). Close/Escape just closes.
- Evidence: pretty/pages_dashboard L206-290, L700-705; screens/dashboard--dialog-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`

### APP-81. [DASH] Email verification banner
- When profile.email_verified_at is null: amber status banner, Resend button (POST /auth/email/resend {email}) with 60 s cooldown stored in localStorage email_verification_countdown_<email>, "Resend in Ns" label, dismiss button.
- Evidence: pretty/pages_dashboard L505-560
- REA review evidence: EB `ev_003b81f786d4…`

## Tiers

### APP-82. [TIER] Tier table and mapping
- Tiers: Platinum bonus 10 % at 10 000 000 USDT volume, Diamond 5 % at 3 000 000, Gold 3 % at 1 000 000, Silver 0 % at 0 (gradients #E0E0E0→#C0C0C0, #40E0D0→#1E90FF, #FFD700→#FFA500, #C0C0C0→#A0A0A0).
- API user.tier values map: Basic -> Silver, Pro -> Gold, Elite -> Diamond and Platinum. Missing tier = Silver (observed for this account).
- BackComTrader: show tier names from data only; no self-assigned ratings.
- Evidence: pretty/1584.js L192-199, L226-229; vectors "tier"
- REA review evidence: EB `ev_003b81f786d4…`, EI `ev_d88d402bdbf0…`

## Crypto rebates

### APP-83. [REB] Crypto Rebates list: data mapping
- GET /api/user/user-exchanges -> data.data[] + data.total_volume.
- exchangeCashback = total_exchange_cashback_amount + (pending.auto_paid ? pending.rebate : 0); backcomCashback = total_backcom_cashback_amount; earned = sum; volume = trading_volume; rate = exchange.auto_rate + exchange.manual_rate; split = rate_split {spot:{ex,bc}, futures:{ex,bc}}.
- pending {volume, rebate|null, since YYYY-MM-DD, autoPaid}.
- Evidence: pretty/pages_dashboard_exchanges L205-230; vectors "rebates"
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

### APP-84. [REB] Crypto Rebates header totals and pending settlement line
- Totals: verified count, Σ exchange side, Σ Backcom side, volume (= total_volume + pending volume shown as "$2.6M" in the mock), Σ pending volume, Σ pending rebate (non auto-paid).
- Pending line "<n> accounts · $<x>K awaiting settlement" (observed).
- Per-exchange summary chips grouped by exchange name, sorted by earned desc then count desc ("OKX · 1").
- Evidence: pretty/pages_dashboard_exchanges L270-300; ev/states.json mock_exchanges; screens/state-exchanges--mock-populated-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`

### APP-85. [REB] Crypto account card
- Logo (fallback initial), name, UID, status pill (Verified/Pending/Rejected/Inactive), rate badge with tooltip (auto vs manual rate or spot/futures split).
- Rows: Volume (short format ≥1e9 B, ≥1e6 M, ≥1e3 K, else integer), <Exchange> "$exchangeCashback" sub "<spot.ex>% spot" or "<autoRate>%", Backcom "$backcomCashback" sub "<spot.bc>/<futures.bc>%" or "<manualRate>%".
- Verified + pending (not auto-paid): amber box "Pending · since <date>" with rebate amount or volume, empty text when no volume, title with rebate hint. Rejected: reason + Reconnect (write, not exercised). Last update relative time ("5m ago").
- Evidence: pretty/pages_dashboard_exchanges L60-130; screens/state-exchanges--mock-populated-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`

### APP-86. [REB] Crypto list filters, tabs and sorting
- Status tabs with counts: All, Verified, Pending, Rejected; exchange select (all + names); search matches uid or exchange name (case-insensitive).
- Sort keys: earned, volume (incl. pending volume), pending (pending.rebate ?? pending.volume/1e6, −1 when none or auto-paid), synced (last update), name; asc/desc.
- Empty state with Connect Exchanges CTA; header "Crypto Rebates · <count>" with subtitle "Link your exchange UIDs and track your rebates".
- Evidence: pretty/pages_dashboard_exchanges L300-360; screens/dashboard_exchanges-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`

### APP-87. [REB] Crypto rebate detail /dashboard/exchanges/[id]
- id must be digits; GET /api/user/user-exchanges/{id}/history (and the account); 404 {success:false,"Resource not found."} renders "… · Rebate Details" with "Connection not found." (observed for id 1).
- Daily history list/chart of rebates; volume stats via /user/user-exchanges/volume-stats (static).
- Evidence: ev/pages/dashboard_exchanges_1.json; screens/dashboard_exchanges_1-desktop.webp; har/extra.har
- REA review evidence: EHA `ev_b485a65c1dcb…`, EH `ev_be6574845c5f…`

## Forex rebates

### APP-88. [FX] Forex Rebates list
- GET /api/user/user-forex-exchanges -> array; displayed earned = max(0, rebate_earned − (pending.included ? pending.amount : 0)); lots = trading_lots; account label from connection_data (e.g. "Mt5 Account").
- Same status tabs / broker filter / search / sort pattern as crypto; header "Forex Rebates", subtitle "Connect your MT4/MT5 accounts and track your forex rebates", Connect Brokers CTA.
- ?connect query -> replace /dashboard/exchanges/connect?type=forex.
- Evidence: pretty/pages_dashboard_forex-exchanges L250-275; screens/state-forex-exchanges--mock-populated-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

### APP-89. [FX] Forex email verification code (6 digits)
- Some broker connections require email verification: 6-digit code input, auto-submit at 6 digits, resend countdown (1 s ticks), success/error states.
- Evidence: pretty/pages_dashboard_forex-exchanges L40-60
- REA review evidence: EB `ev_003b81f786d4…`

### APP-90. [FX] Forex detail /dashboard/forex-exchanges/[id]
- Loads the account; missing -> "… · Rebates" + "Connection not found." (observed for id 1).
- Evidence: ev/pages/dashboard_forex-exchanges_1.json; screens/dashboard_forex-exchanges_1-desktop.webp
- REA review evidence: EHA `ev_b485a65c1dcb…`

## Connect an exchange or broker

### APP-91. [CONN] Connect page: exchange picker
- Tabs Crypto (11) / Forex (8) from ?type; GET /api/exchanges?paginate=false; order: allow_connect desc then order_id (forex keeps API order); search "Search exchanges…".
- Observed crypto list: OKX up to 50 %, Bybit 50 %, Binance 20 %, BingX 50 %, MEXC 50 %, Kucoin 60 %, Bitget 50 %, Bitunix 60 %, Blofin 50 %, LBank 60 %, Gate.io 60 %.
- Preselect from ?exchange_id|id|exchange or localStorage pendingExchangeConnect (removed after use).
- Evidence: pretty/pages_dashboard_exchanges_connect L500-520; ev/states2.json; screens/dashboard_exchanges_connect_type_crypto-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`, EO `ev_94df61783296…`

### APP-92. [CONN] Connect page: guide panel
- GET /api/public/exchange-guides?lang=en|vi: register_url (sign-up with partner code), ref_code ("Referral code" copy), videos (first YouTube = Video guide), guide html, existing-account guide.
- Exchange detail html shown only when stripped text > 20 chars, else description in <p>; sanitised.
- VN-only copy hidden on EN when it matches /vietnam|zalo|0358|\+84|\bVND\b|Backcom (Exness|XM|Vantage|HFM)\b|Vietnamese diacritics/i.
- Fee/rebate bar widths: rebate % of fee, remaining = 1 − min(100,x)/100.
- Evidence: pretty/pages_dashboard_exchanges_connect L140-190, L491-493, L920-975
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

### APP-93. [CONN] Connect validation (client)
- Crypto: single field uid (#connect-uid, placeholder "Enter your <Exchange> UID"), trimmed, required (uid.validation.required); Binance only: /^\d+$/ (uid.validation.invalid_format). Forex brokers with connection_fields render those fields instead.
- Forex IB flow: uid /^\d{4,12}$/ (ib_uid_invalid{label}) unless byAccount; account /^\d{4,12}$/ (ib_account_invalid); email required + /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i (fx_email_required / fx_email_invalid).
- Server error codes starting ib_ / fx_ map to v2.<code> messages with {label, exchange}; field focus follows the error key (account_id -> account, email -> email, else uid).
- Submit "Confirm Connection" (write: POST /api/user/user-exchanges or /user/user-forex-exchanges; not exercised).
- Evidence: pretty/pages_dashboard_exchanges_connect L425-440, L1015-1050; vectors "connect"
- REA review evidence: EB `ev_003b81f786d4…`

### APP-94. [CONN] Vantage email check polling
- After POST returns fx_vantage_syncing: poll GET /api/user/user-forex-exchanges/vantage-check?email= every 10 s for up to 360 s; state found -> connect; not_found -> fx_email_not_affiliated; left_ib -> fx_email_left_ib; unavailable or timeout -> fx_broker_unavailable.
- Evidence: pretty/pages_dashboard_exchanges_connect L985-1012
- REA review evidence: EB `ev_003b81f786d4…`

## Transactions

### APP-95. [TX] Transactions: load all pages
- GET /api/user/transactions/summary?page=N&per_page=200 for N = 1..25, stopping when N ≥ pagination.total_pages or a page has < 200 rows; summary from page 1; rows sorted by created_at desc.
- Refresh button reloads (toast refresh_success); ?showPayoutModal -> /dashboard/withdraw.
- Evidence: pretty/pages_dashboard_transactions L60-80
- REA review evidence: EHA `ev_b485a65c1dcb…`, EI `ev_d88d402bdbf0…`

### APP-96. [TX] Transaction normaliser
- kind = lower(type) in cashback|withdraw|referral_reward|bonus|weekly_bonus|deposit; "referral" -> referral_reward; else other. status in completed|approved|pending|rejected else pending.
- amount = |parseFloat(amount)|; outgoing = kind withdraw; source = exchange.name; uid = user_exchange.uuid; period from note "YYYY-MM-DD ~ YYYY-MM-DD"; network/address from whitelist_address or detail JSON; txid = onchain_transaction_id; reason = detail.reason.
- Kind group: cashback | withdraw | reward (all others).
- Network label: tron TRC20, bsc BEP20, solana Solana, aptos Aptos, eth/erc20 ERC20, internal_transfer_<ex> | <ex>_internal_transfer -> "<Exchange> UID".
- Evidence: pretty/3330.js L22-45; vectors "transactions"
- REA review evidence: EB `ev_003b81f786d4…`

### APP-97. [TX] Transactions filters, grouping and paging
- Kind tabs with counts (All, Rebates, Withdrawals, Rewards); status select; source select (unique sorted sources); range all|last7|last30|last90|1 year; search over code, source, uid, address, txid, amount.toFixed(2). Reset button when any filter is active.
- Visible window 40 rows, "load more" adds pages; resets to 40 when filters change; "shown / total".
- Day groups: header Today / Yesterday / weekday-day-month(-year when not current year) and day net = Σ non-rejected (withdraw negative).
- Evidence: pretty/pages_dashboard_transactions L80-235; screens/state-transactions--mock-populated-desktop.webp
- REA review evidence: EB `ev_003b81f786d4…`

### APP-98. [TX] Transaction row and detail modal
- Row: icon (tx images or exchange logo), title (cashback -> source; else type label), time, period label "dd/MM – dd/MM" (VI) / "MM/dd – MM/dd" (EN, year added when years differ), amount "+$"/"−$", status pill (completed primary, approved sky, pending amber pulsing, rejected red).
- Detail modal: big amount, status, rejected reason box, on-chain proof for approved/completed withdrawals (explorer links: tronscan, bscscan, etherscan, solscan, polygonscan, arbiscan, aptos explorer, tonviewer), definition list of fields.
- Evidence: src/chunks/3330 (functions y, N, A, L); pretty/3330.js L45-130
- REA review evidence: EB `ev_003b81f786d4…`

### APP-99. [TX] CSV export
- Button Export CSV (disabled when loading or 0 rows) exports the filtered list: UTF-8 BOM, header date,transaction_id,type,status,amount_usd,source,uid,period_from,period_to,network,address,txid; amount signed toFixed(2); every cell quoted with "" escaping; filename backcom-transactions-YYYY-MM-DD.csv (BackComTrader: backcomtrader-transactions-…); toast v2.csv_done.
- Evidence: src/chunks/3330 function L; vectors "CSV"
- REA review evidence: EB `ev_003b81f786d4…`

### APP-100. [TX] Transactions header and states
- H1 "Transaction History" + count, subtitle "Every rebate, reward and withdrawal on your Backcom wallet", Export CSV, Withdraw (primary star border), refresh icon; summary tiles (balance current etc.).
- Error: toast loading_error (observed with 500 mocks); empty list text.
- Evidence: screens/dashboard_transactions-desktop.webp; screens/state-transactions-error-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`

## Withdraw

### APP-101. [WD] Withdraw page data
- GET /api/user/transactions/summary?type=withdraw&per_page=5 (balance + recent withdrawals), GET /api/user/networks (map id -> name, chain, fee, min_amount, image), GET /api/user/whitelist-addresses (is_active !== false), GET /api/user/profile (email, verified, 2FA).
- Observed networks: TRON (TRC20) fee 2.5 min 10; BSC (BEP20) fee 1 min 10; Aptos 0.5/10; Solana 0.5/10; exchange UID transfers (Bybit, Binance, OKX, MEXC, BingX, Bitget, Gate.io, KuCoin) fee 0 min 10.
- Evidence: pretty/pages_dashboard_withdraw L534-556; har/main.har
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

### APP-102. [WD] Withdraw 3-step form and blocking rules
- Step 1 Amount: "Available: $x" (click = max), number input step 0.01 placeholder 0.00 (big digits), chips 25 % / 50 % / 75 % / MAX -> floor(100·x)/100; chips disabled when available ≤ 0.
- Step 2 Network radiogroup in two groups: BLOCKCHAIN (chain !~ /internal/i) and EXCHANGE UID TRANSFER; each "Fee $x · Min $y" or "No fee · Min $y"; wallet count badge.
- Step 3 Receiving wallet radiogroup filtered by network (auto-select when exactly one); "Manage wallets" -> /dashboard/settings/wallets; empty "no wallet for network" + Add wallet.
- Summary aside: amount, fee, you receive = max(0, amount − fee). Recent withdrawals list.
- Blocked when email unverified or a pending withdrawal exists; banner "Your balance is below the $10 minimum withdrawal." when available < min over networks (observed).
- Evidence: pretty/pages_dashboard_withdraw L141-330, L556; screens/dashboard_withdraw-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`

### APP-103. [WD] Withdraw validation (zod, onTouched)
- amount required (amount_required); > available -> amount_max; < network min -> amount_min{min}; ≤ fee -> amount_min{max(min, fee)}; network required (network_required); wallet required (wallet_required).
- Observed: typing 5 with $0 available shows the amount error (state-withdraw-amount-invalid). Evidence: pretty/pages_dashboard_withdraw L180-196; vectors "withdraw"; screens/state-withdraw-amount-invalid-desktop.webp
- REA review evidence: EB `ev_003b81f786d4…`

### APP-104. [WD] Withdraw OTP / 2FA confirmation modal
- Submit (write, not exercised) POSTs /api/user/transactions {type:"withdraw", amount, detail: JSON.stringify({name, network, address}), whitelist_address_id}; success opens the modal with confirm line wd.confirm_line{amount, wallet, network} and a 5:00 countdown (m:ss).
- OTP /^\d{6}$/; if 2FA enabled also a code: 6 digits, or 10-char recovery code (alnum only, auto-sanitised) via a toggle; auto-submits when complete; POST /user/withdraw/verify-otp; field errors from errors.otp / errors.two_factor_code; resend POST /user/withdraw/resend-otp resets 5 min.
- Evidence: pretty/pages_dashboard_withdraw L400-445, L560-600; src/chunks/1840 module 56815
- REA review evidence: EB `ev_003b81f786d4…`

## Exness Turbo

### APP-105. [TURBO] Exness Turbo data and program
- GET /api/user/exness-turbo?page=N[&period=YYYY-MM]; success:false -> message error.
- Observed program: 2026-10-31T17:00Z – 2027-04-28T23:59:59Z, tiers ≤60 s 5 %, ≤120 s 4 %, ≤180 s 3 %, ≤240 s 2 %, ≤300 s 1 %, min_payout 1, pay_by_day 10, state live; periods per month with state running/reconciling and pay_by.
- Not connected: hero "Connect Your Exness Account To Earn Exness Turbo" + Connect Exness; How It Works rules list from i18n (returnObjects) with {min, day}.
- Evidence: pretty/pages_dashboard_exness-turbo L150-215; har/main.har; screens/dashboard_exness-turbo-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

### APP-106. [TURBO] Exness Turbo period hero, charts and dates
- Period name period_name{m, y, month(long, UTC)}; switching period updates ?period shallowly and resets page 1.
- Hero state = payout.status paid ? paid : detail.state; amount = payout.amount ?? summary.bonus; days left = max(0, ceil((end − now)/1 day)); notes for carried{min}, held, paid{date}, locked{pay_by}, reconciling{pay_by}, running{days, pay_by}.
- By-tier bars width max(share %, trades ? 2 : 0); by-day bars for each ICT (+7 h) day from start to min(now, end), max 40 bars, height max(6, bonus/max·100) % or 3 px.
- Dates: YYYY-MM-DD in UTC, timestamps in Asia/Ho_Chi_Minh; trade time "dd/MM HH:mm:ss" (VI) or "MM/dd HH:mm:ss" (EN).
- Evidence: pretty/pages_dashboard_exness-turbo L80-100, L180-330; vectors "turbo"
- REA review evidence: EB `ev_003b81f786d4…`

## Reward Hub: tasks

### APP-107. [TASK] Reward Hub header: points and next reward
- GET /api/user/wallet -> reward_points; GET /api/user/redemption/inventory -> next affordable/cheapest reward "Next: Voucher 5 USDT", progress "0 / 500K", "500K points to go"; Redeem button -> /dashboard/rewards.
- Evidence: pretty/pages_dashboard_tasks L40-60, L524-540; screens/dashboard_tasks-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

### APP-108. [TASK] Daily check-in streak
- GET /api/user/checkin/config {max_streak 7, points_per_day 1K,2K,3K,4K,5K,6K,10K} and /checkin/status {streak, last_checkin, next_reset}.
- State: last_checkin == today (UTC) -> done; == yesterday -> current = streak+1 (wraps to 1 after max); else current 1. Days reset 00:00 UTC; hint shows the local time of UTC midnight ("07:00 AM your time"); live HH:MM:SS countdown.
- Check in + button (write POST /api/user/checkin, not exercised); copy "Missing a day restarts from day 1", "Day 7 pays the most".
- Evidence: pretty/pages_dashboard_tasks L159-230; screens/dashboard_tasks-desktop.webp; vectors "checkin"
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

### APP-109. [TASK] Tasks list (volume tasks per exchange)
- GET /api/user/events?group_by=claim_status -> claimable/unclaimable/claimed; type /^([a-z0-9]+)_(\d+(\.\d+)?)m_volume$/i = volume task (exchange, level M); "social" and others (join_telegram_group) are filtered out of the list (only kind volume shown).
- Grouped by exchange: sorted by level; current = max "have X.XM" from reasons or max claimed level; next target "$<level>M", left $round(1e6·(level − current)); claimable points sum; groups sorted claimable desc then current desc.
- Reasons -> messages: "Telegram not linked" (link to settings/telegram), "Please join our Telegram group", "No approved exchange…" (connect CTA), "Need N approved exchanges with volume, have M".
- Claim (write) errors: /too many/i -> rate_limited; /already claimed/i -> mark claimed; per-task cooldown 10–15 s. Empty "Nothing left here. Check back for new tasks." (observed).
- Evidence: pretty/pages_dashboard_tasks L257-340, L425-500, L524-580
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

## Reward Hub: rewards

### APP-110. [RWD] Rewards shop
- Inventory items: type cash (USDT voucher to wallet) or swag (gift shipped); observed 5/10/20/30/50/100 USDT vouchers at 500K–10M points and two gifts at 1M / 5M.
- Item state: out (remaining_stock ≤ 0), limit (limit_per_user > 0 and user_remaining_limit ≤ 0), short (points < cost), ok (glow card); low stock badge "N left" when 0 < stock ≤ 10; progress min(100, max(2, points/cost·100)) % with "N points to go".
- Filters All / USDT vouchers / Gifts / I can afford; tabs Rewards | Points history; How it works 3 steps.
- Redeem modal: cash needs no recipient; gift requires recipientInfo ≥ 10 chars (fill_recipient_info); POST /api/user/redemption/redeem (write); 429 or /too many/ -> rate_limited.
- Evidence: pretty/pages_dashboard_rewards L300-380, L590-640; screens/dashboard_rewards-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

### APP-111. [RWD] Points history
- Excludes type reward_deduction; totals earned = Σ points_earned, spent = Σ points_spent; filter all | earn | spend; 30 rows per page.
- Evidence: pretty/pages_dashboard_rewards L513-530
- REA review evidence: EB `ev_003b81f786d4…`

## Referral

### APP-112. [REF] Referral program data and per-friend milestones
- GET /api/user/referral/referred-users and /reward-summary {total_referred_users, total_volume, total_reward, claimed_reward, pending_reward, referral_config{referral_reward_per_million 10, referral_max_volume_millions 10, min_volume 1 000 000}}.
- milestones = volume < min ? 0 : min(floor(volume/1e6), max); reward = milestones × per million; maxed when milestones ≥ max; left = (milestones+1)·1e6 − volume; segmented bar of max segments with the current one partially filled (volume mod 1e6).
- Friends list search (name or uid), sort Most volume | Newest; "already earning" = milestones > 0.
- Evidence: pretty/pages_dashboard_referral L151-305; vectors "referral"
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

### APP-113. [REF] Referral page layout and claim
- Code card (copy + Share), referral link (Copy link), Ready to claim "0.00 USDT", Claimed so far, claim button "Nothing to claim yet" (disabled at 0) -> POST /user/referral/claim-reward (write) with claim_ok{amount} / claim_none.
- KPIs Friends Invited, Their Trading Volume, Total Rewards; How It Works 3 steps; Eligible exchanges chips OKX, Bybit, BingX, Bitget, KuCoin.
- Evidence: screens/dashboard_referral-desktop.webp; pretty/pages_dashboard_referral L160-175
- REA review evidence: EI `ev_d88d402bdbf0…`

## Academy

### APP-114. [ACAD] Academy catalogue, course, lesson, quiz
- GET /api/user/academy/courses?lang&per_page -> courses (title/title_vi, excerpt/_vi, cover, level, duration_minutes, lessons_count); tabs All courses | My courses; level filter All/Beginner/Intermediate/Advanced; observed 2 courses (Forex Basics 149 min · 14 lessons; Reading Charts 13 lessons).
- Course page GET /courses/{slug}?lang, enroll (write), progress % count-up. Lesson GET /courses/{slug}/lessons/{lesson}?lang, complete/uncomplete (write).
- Quiz GET /quizzes/{id}?lang: pass score, attempts, best score; submit (write) -> score count-up, (correct/total), passed (emerald) or failed (amber) message, per-question correct/incorrect borders.
- Evidence: src/chunks academy service (base /user/academy); pretty/pages_dashboard_academy_[slug]_quiz_[id] L40-170; screens/dashboard_academy-desktop.webp, screens/dashboard_academy_forex-basics_quiz_1-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

## Tools

### APP-115. [TOOLS] Tools index and the 6 in-app tools
- Index lists 5: Forex Market Hours, Economic Calendar, Position Size Calculator, Candlestick Patterns (44 + 9 flashcards), Fear & Greed Index; Rebate Comparison is routed but not listed.
- Tool pages reuse the public backcom.io tool logic already reverse-engineered in ../tools/LEDGER.md; their SSG props are cards (candlestick), initial/bounds/updatedAtLabel/locale (economic calendar), series/staleSince/failed (fear & greed), rows/dataDate (rebate comparison).
- Evidence: ev/ssg-page-namespaces.json otherProps; screens/dashboard_tools-desktop.webp; ../tools/LEDGER.md
- REA review evidence: EO `ev_94df61783296…`, EI `ev_d88d402bdbf0…`

## Support

### APP-116. [SUP] Support tickets list, create and detail
- List GET /api/user/tickets {tickets[], unread}; relative time just now / Xm / Xh / Xd ago (< 30 days) with VI variants; empty "No tickets yet" + New ticket.
- Create: subject (trim ≥ 3), category (default general), message (trim ≥ 5) -> submit enabled; POST /api/user/tickets {subject, category, content} (write).
- Detail: id must be digits; GET /api/user/tickets/{id}; non-200 -> "Ticket not found." (observed id 1); polling refresh; reply POST /tickets/{id}/contents; close PUT /tickets/{id} (writes).
- Evidence: pretty/pages_dashboard_support L60-160; pretty/pages_dashboard_support_create L15-40; pretty/pages_dashboard_support_[id] L155-175; screens/state-support-create-disabled-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

## Settings

### APP-117. [SET] Settings shell and tabs
- Left tab list (desktop) / horizontal scroller (mobile): Profile (Name, country and referral code), Security (Password, email and two-factor), Withdrawal Wallets (Whitelisted addresses and exchange UIDs), Telegram (Link Telegram for login and alerts), Email (Choose which emails you get), Cookie Settings (Measurement cookies and privacy).
- /dashboard/settings renders Profile (title "Profile · Settings").
- Evidence: ev/pages/dashboard_settings_*.json; screens/dashboard_settings_profile-390.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EO `ev_94df61783296…`

### APP-118. [SET] Profile tab
- Referral code card (copy, share, referral link, "View referral rewards"), avatar (Choose avatar from trader/NFT library, Upload photo jpeg/png/webp, remove), Personal Information: first name, last name (required, max 255, name rule), email (read-only), country select (GET /api/countries, default from /api/geo/country -> ipapi.co -> ipinfo.io -> ipwho.is -> "US").
- Save Changes -> PUT /api/user/profile (write, not exercised).
- Evidence: pretty/pages_dashboard_settings_profile L100-140, L288-320, L488; screens/dashboard_settings_profile-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

### APP-119. [SET] Name rule (register, profile, complete-profile)
- Normalise NFC, strip control/zero-width chars, collapse spaces; then in order: contains "@" -> email; link/domain -> link; any of <>"`{}[]\|=^~*#$%; -> symbols; ≥ 5 digits -> digits; no letter -> no_letter; reserved words (backcom, gemback, ibhub, admin, administrator, support, official, moderator, cskh, hỗ trợ, quản trị, chính thức) -> reserved; > 50 chars -> too_long. Unchanged current value is accepted.
- Messages inline EN/VI (e.g. "Name cannot include Backcom, Admin, Support…" / "Tên không được dùng chữ Backcom, Admin, Hỗ Trợ…"). BackComTrader adds "backcomtrader" to the reserved list.
- Evidence: src/chunks/pages/register module GC; vectors "name rule"
- REA review evidence: EB `ev_003b81f786d4…`

### APP-120. [SET] Security tab
- Password card -> change password: identity by current password or 6-digit email code (send code, 60 s countdown stored per email in localStorage); new password required min 8; confirm required + match (errors.min_length / mismatch).
- Email Verification status (Verified chip). Two-Factor: status GET /api/2fa/status; enable wizard scan (QR + manual key; apps Google Authenticator, Authy, Microsoft Authenticator, 2FAS) -> confirm identity -> 6-digit code -> recovery codes; disable with 6-digit or recovery code (≥ 6 chars when toggled). All writes not exercised.
- Evidence: pretty/pages_dashboard_settings_security L25-40, L100-112, L190-260, L315-325, L455-490; screens/dashboard_settings_security-desktop.webp; screens/state-security-password-invalid-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

### APP-121. [SET] Withdrawal Wallets tab
- Your Addresses list ("0 wallets", empty text); Add New Addresses: network select (active networks; default first), address trim required, label max 100; exchange-UID networks need a connected approved UID, on-chain wallets need a short video verification before use.
- Add is confirmed with a 6-digit OTP (POST batch + verify-otp, writes). Video review: GET /api/user/wallet-reviews {data, limits{max_mb 60, max_seconds 120}}; get phrase code; upload mp4/quicktime ≤ max_mb; list refreshes every 30 s.
- Internal-transfer detection: /_internal_transfer$|^internal_transfer_/i; internal_transfer_<x> normalised to <x>_internal_transfer.
- Evidence: pretty/pages_dashboard_settings_wallets L160-175, L280-400, L486-505; screens/dashboard_settings_wallets-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

### APP-122. [SET] Email preferences and Telegram tabs
- Email: GET /api/user/email-preferences {email_notifications, categories[{key weekly_report|promotions, enabled}]}; master switch "Receive Emails From Backcom.io" and per-type toggles (Weekly Rebate Report — Monday morning; Promotions & Events); each change PUTs the whole object (write).
- Telegram: benefits list (one-tap login, security alerts, check-in & price prediction rewards), Connect via bot t.me/BackcomOfficialBot deep link token (POST /auth/create-telegram-link-token) or Mini App (telegram-web-app.js); unlink (write).
- Evidence: pretty/pages_dashboard_settings_emails L180-195; pretty/pages_dashboard_settings_telegram L355-445; screens/dashboard_settings_emails-desktop.webp, screens/dashboard_settings_telegram-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

## Documentation

### APP-123. [DOCS] Documentation centre
- Index "Pick a topic to open its guide. Figures in each article come straight from the live system." Topics: start, rebates, connect, forex, exchanges (ecmarkets, exness, hfm, ultima, vantage, vtmarkets, okx…), balance, withdraw, wallets, security, telegram, referral, rewards, faq, support.
- Articles embed live figures (e.g. network fees/minimums) from the same APIs (GET /user/networks etc. observed on docs pages).
- Evidence: ev/pages/dashboard_docs.json, dashboard_docs_start.json; screens/dashboard_docs-desktop.webp, screens/dashboard_docs_exchanges_okx-desktop.webp
- REA review evidence: EO `ev_94df61783296…`, EHA `ev_b485a65c1dcb…`

## Install App (PWA)

### APP-124. [PWA] Install App page
- Detects device (iPad / iPhone / Android / Computer) and standalone mode ("Opened from the icon" vs "Open in the browser"); "This Device" badge on the matching guide.
- Desktop: Install button when the browser offers an install prompt; steps Install With Chrome Or Edge, Pin It To The Taskbar. iPhone/iPad 4-step illustrated guide (Share -> Add to Home Screen), Android guide; iOS note about Chrome Share button.
- No manifest.json or sw.js is served at the root (404 observed) — BackComTrader must ship its own webmanifest + service worker before promising installability.
- Evidence: pretty/pages_dashboard_install-app L70-160; screens/dashboard_install-app-desktop.webp, screens/dashboard_install-app-390.webp
- REA review evidence: EO `ev_94df61783296…`

## Events and Premium

### APP-125. [EVT] Events (campaigns) page and Premium page *(optional / out of scope)*
- /dashboard/campaigns: H1 Events, exchange filter chips (All, Binance, Bybit, OKX, Kucoin) and tag chips, cards with Start/End and Event Details modal.
- /premium: B-Snipers premium group landing (VI copy, Join button) — community offer; BackComTrader keeps it out of scope unless the owner wants it.
- Evidence: screens/dashboard_campaigns-desktop.webp, screens/premium-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`

## Public auth pages

### APP-126. [AUTH] Login page
- Email (trim, required, /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/) + password (required) + remember (localStorage rememberMe). Empty submit shows "Email is required", "Password is required" (observed).
- Email domain suggestions: gmail.com, yahoo.com, hotmail.com, outlook.com, protonmail.com, icloud.com, zoho.com, yandex.com, aol.com, mail.com (filtered by typed domain prefix).
- POST /auth/login -> two_factor_required -> 2FA step (6 digits or recovery 10 alnum); "Your email address is not verified." -> email_not_verified + resend; success -> /dashboard. ?google_error=admin|suspended|unverified|cancelled -> messages. Signed-in visitors -> /dashboard.
- Evidence: pretty/pages_login L14-60, L150-330; screens/auth-login-desktop.webp, screens/auth-login--empty-submit-desktop.webp
- REA review evidence: EHA `ev_b485a65c1dcb…`

### APP-127. [AUTH] Register page
- Mobile intro step unless ?skipIntro=true or width ≥ 1024; ?referral_code prefill; Telegram prefill from localStorage telegram_user.
- Fields: first/last name (name rule), email (ASCII only + email regex), phone (libphonenumber valid, ≤ 32 chars, country default from geo, stored E.164), telegram username (optional), password (≥ 8, upper, lower, number, live checklist), confirm (match), referral code (optional), terms (required).
- Success: token cookie, user_info, sessionStorage email_code_sent_<id>, then email verification.
- Evidence: pretty/pages_register L248-570; screens/auth-register_skipIntro_true-desktop.webp, screens/auth-register-390.webp
- REA review evidence: EHA `ev_b485a65c1dcb…`

### APP-128. [AUTH] Forgot / reset password, verify email, complete profile
- Forgot: email trim required + email() -> POST /password/email.
- Reset: password required ≥ 8, confirm required + match; success message then /login after 2000 ms.
- Complete profile (Telegram sign-ups): first/last name (name rule), country required, birth /^\d{4}-\d{2}-\d{2}$/ and in the past, gender male|female|other.
- Evidence: pretty/pages_forgot-password L227; pretty/pages_auth_reset-password L246-262; pretty/pages_auth_complete-profile L349; screens/auth-forgot-password-desktop.webp, screens/auth-auth_reset-password-desktop.webp
- REA review evidence: EHA `ev_b485a65c1dcb…`

### APP-129. [AUTH] Google OAuth start and callback
- Button: window.location = /api/auth/google/start?locale=vi|en&remember=1|0[&ref=<code>] -> 302 to accounts.google.com (observed; not completed).
- Callback /auth/google POSTs /api/auth/google/exchange (observed attempt, blocked by our guard) -> access_token + user (cookie 30 d when remember, else 1 d) or two_factor_required -> sessionStorage pending_2fa_token -> /login 2FA step.
- Evidence: src/chunks module 64756; ev/google-oauth-start.json; ev/blocked-writes.json; screens/auth-auth_google-desktop.webp
- REA review evidence: EHA `ev_b485a65c1dcb…`

### APP-130. [AUTH] Session token and sign-out
- Token cookie "token" (expires 30 days with remember, 1 day otherwise); axios sends Authorization: Bearer <token>; user cached in localStorage user_info.
- 401 during admin view-as -> /view-as?ended=1. /auth/logout page: POST /auth/logout, clear cookie, user, user_info, toast.
- BackComTrader: httpOnly session cookie from our backend later; never expose tokens to JS.
- Evidence: src/chunks/pages/_app (cookie helpers, interceptors); pretty/pages_auth_logout
- REA review evidence: EB `ev_003b81f786d4…`

## Loading, empty and error states

### APP-131. [ERR] Error, empty and not-found states
- API failure: toast (e.g. dashboard "toast.loading_error"), cards fall back to zero/empty states (observed with 500 mocks).
- Missing records: "Connection not found." (crypto/forex detail), "Ticket not found." (support detail).
- In-app 404 (/dashboard/404): "Page Not Found", Back to Dashboard, Contact Support. Global 404: "ORDER REJECTED · 404", "This Page Fell Off The Chart", requested path, Back to dashboard / Go back, shortcuts Exchanges/Withdraw/Support, decorative price ladder "PRICE NOT FOUND".
- Empty states observed: no accounts, no rebates in period, no transactions, no friends, no tickets, no notifications, no wallets, no tasks.
- Evidence: screens/state-dashboard-error-desktop.webp, screens/dashboard_404-desktop.webp, screens/dashboard_this-route-does-not-exist-desktop.webp, screens/dashboard_exchanges_1-desktop.webp
- REA review evidence: EI `ev_d88d402bdbf0…`, EHA `ev_b485a65c1dcb…`

### APP-132. [ERR] Skeleton loading
- Cards use `bc-shimmer` skeletons (balance, KPI values, chart area, account rows ×4, activity rows ×5, campaigns ×2); list pages have structured skeletons (tabs, search bar, card grid).
- Evidence: pretty/5940-* k(); pretty/2733 j(); screens/state-dashboard-loading-desktop.webp
- REA review evidence: EB `ev_003b81f786d4…`

## Persistence

### APP-133. [STORE] Browser storage keys (names only; values never read)
- localStorage: user_info, user (legacy), telegram_user, theme, rememberMe, dashboard_balance_hidden, pendingExchangeConnect, tg_link_prompt_snooze_until, email_verification_countdown_<email>, 2FA email-code countdown key.
- sessionStorage: pending_2fa_token, email_code_sent_<userId>, bc_view_as. Cookie: token (+ consent cookie).
- Observed live (REA, values redacted): theme, user_info, tg_link_prompt_snooze_until, dashboard_balance_hidden.
- BackComTrader: keep only UI prefs in localStorage (theme, balance hidden, snoozes); auth in httpOnly cookie.
- Evidence: grep of src/chunks; ev/rea-inspect-session.json storage
- REA review evidence: EI `ev_d88d402bdbf0…`, EIS `ev_1cb76bac5b40…`

## API contract

### APP-134. [API] API client contract
- Same-origin base /api, JSON, validateStatus always true (callers branch on status/body.success), Authorization Bearer, X-Locale. Envelope {success, message, data}; errors {message, errors{field:[msg]}} where message may be an object (normalised to errors).
- Storage URLs from the API are normalised: absolute app(-v2).backcom.io|localhost /storage/... -> relative path; relative paths prefixed with "/".
- 113 client endpoints catalogued in endpoints.json (35 observed with redacted response shapes; all writes listed but never called).
- REA compare-static-and-observed-endpoints matched 0/45 static observations because static paths omit the axios "/api" base — reconciliation done manually in endpoints.json.
- Evidence: src/chunks/pages/_app (t8 axios instance, rt()); pretty/5940-* v(); endpoints.json; ev/rea-compare-endpoints.json
- REA review evidence: EC `ev_f344fb02e8d5…`, EHA `ev_b485a65c1dcb…`, EB `ev_003b81f786d4…`

### APP-135. [API] Read endpoints the rebuild backend must provide first
- Dashboard: /user/profile, /user/dashboard/stats, /user/dashboard/cashback-chart?period, /user/transactions/summary, /user/user-exchanges, /user/user-forex-exchanges, /campaigns, /user/notifications, /market/ticker.
- Rebates: /exchanges?paginate=false, /public/exchange-guides?lang, /user/user-exchanges/{id}/history, /user/networks, /user/whitelist-addresses.
- Rewards/referral/academy/support/settings: /user/wallet, /user/checkin/config, /user/checkin/status, /user/events?group_by=claim_status, /user/redemption/inventory, /user/exness-turbo, /user/referral/referred-users, /user/referral/reward-summary, /user/academy/courses(...), /user/tickets(/{id}), /user/email-preferences, /2fa/status, /user/wallet-reviews, /countries, /geo/country.
- Shapes: endpoints.json -> endpoints[].response (redacted).
- Evidence: ev/api-shapes.json; har/api-only.har
- REA review evidence: EHA `ev_b485a65c1dcb…`, EH `ev_be6574845c5f…`, EI `ev_d88d402bdbf0…`

## Responsive

### APP-136. [RESP] Responsive rules at 390 px
- No horizontal scroll on any route at 390 px (document scrollWidth 375 = viewport minus scrollbar on every crawled route).
- Dashboard stacks to one column; KPI grid 2 columns; quick actions 3 columns; chart keeps 220 px; bottom tab bar fixed with safe area; settings tabs become a horizontal scroller; withdraw steps stack with the summary below.
- Evidence: ev/crawl-main.json scrollW390; screens/*-390.webp (every route)
- REA review evidence: EO `ev_94df61783296…`, EI `ev_d88d402bdbf0…`

## Research safety

### APP-137. [SAFE] Research safety log (for reviewers) *(optional / out of scope)*
- All crawling ran in a separate tab of the owner browser (window.name rea-app); every non-GET request from that tab was aborted (ev/blocked-writes.json: only analytics/YouTube/CSP beacons and POST /api/auth/google/exchange from the cookie-less auth context).
- Auth pages were opened in a fresh isolated browser context; forms were submitted only empty or invalid.
- UI preferences toggled for screenshots were restored (theme dark, balance shown); localStorage keys dashboard_balance_hidden and theme now exist with default-equivalent values.
- Personal data is redacted in every written file; screenshots blur name, email, UID, referral code/link and inputs.
- Evidence: tools/lib.cjs guard(); ev/blocked-writes.json
- REA review evidence: ET `ev_569c294bf1c8…`, EO `ev_94df61783296…`

## Gaps and limits

- The account is new and empty (no linked exchanges, no transactions, no tickets, no friends), so populated states were rendered from **synthetic mock responses in our own tab only** (files named `--mock-`); formulas come from the code and are pinned by test vectors.
- Detail pages for real records (exchange/forex/ticket ids) could only be observed in their not-found state.
- No write endpoint was called; request bodies of writes are read from the client code, so server-side validation messages beyond the mapped error codes are unknown.
- `capture-browser-scenario` is broken in this install; flows were driven with Playwright and recorded with `observe-web-session` + redacted HARs. `inspect-web-page` needs a stable document, so its JSON shapes were collected during client-side (Next router) navigation.
- REA endpoint comparison could not match static paths (axios base `/api` is not resolved by the analyzer); `endpoints.json` holds the manual reconciliation.
- Admin routes (`/admin/**`, `/view-as`) exist in the build manifest but are out of scope.
