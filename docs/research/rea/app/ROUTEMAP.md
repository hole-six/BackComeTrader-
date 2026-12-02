# app — route map (Backcom App -> BackComTrader /app)

Source routes come from `src/_buildManifest.js` (build `bAZPcMhXuAZbZW02_4UH9`, admin routes excluded) and the live crawl. Local routes follow the plan `/app/...`, with the Vietnamese copy under `/vi/app/...`, which mirrors the source's locale prefix (EN at the root, VI under `/vi`). Each source route keeps its job. Only the URL changes, and Backcom brand text becomes BackComTrader.

| Source route | Local route | Entry point | What it does | Access | Ledger |
|---|---|---|---|---|---|
| `/login` | `/app/login` | public | Email + password sign-in, remember me, 2FA step, Google sign-in, link to register/forgot password | public (signed-in users are sent to /dashboard) | APP-1 |
| `/register` | `/app/register` | public | Sign-up: intro step on mobile, name/email/phone/telegram/password/referral/terms, Google sign-up | public | APP-2 |
| `/forgot-password` | `/app/forgot-password` | public | Request a password-reset email | public | APP-3 |
| `/auth/reset-password` | `/app/reset-password` | public | Set a new password from the emailed token, then redirect to /login after 2 s | public (token in query) | APP-4 |
| `/auth/verify-email` | `/app/verify-email` | auth | Verify email with code/link; layout forces users with email_verified_at = null here | signed-in (unauth -> /login) | APP-5 |
| `/auth/complete-profile` | `/app/complete-profile` | auth | Telegram-registered users complete name, country, birth date, gender | signed-in (unauth -> /login?callbackUrl=...) | APP-6 |
| `/auth/google` | `/app/auth/google` | public | Google OAuth callback: exchanges the code, stores token, or hands a 2FA temp token to /login | public | APP-7 |
| `/auth/logout` | `/app/logout` | account menu "Sign out" | Calls POST /auth/logout, clears token + user_info, redirects (NOT visited in this research) | signed-in | APP-8 |
| `/dashboard` | `/app/dashboard` | sidebar Dashboard | Greeting + tier + UID, 6 quick actions, balance card, 4 KPIs, monthly rebate chart (3M/6M/1Y), My Accounts, Recent Activity, For You (banner carousel + campaigns) | signed-in | APP-9 |
| `/dashboard/exchanges` | `/app/rebates/crypto` | Rebates > Crypto Rebates | Linked exchange UIDs with rebate split, pending settlement, status tabs, filters, sort | signed-in | APP-10 |
| `/dashboard/exchanges/[id]` | `/app/rebates/crypto/[id]` | card in Crypto Rebates | One linked exchange: rebate details + daily history; "Connection not found." when missing | signed-in | APP-11 |
| `/dashboard/exchanges/connect` | `/app/rebates/connect` | Connect Exchanges / Connect Brokers (?type=crypto|forex) | Pick an exchange or broker, read its guide/video/ref code, submit UID or MT account (+email for IB brokers) | signed-in | APP-12 |
| `/dashboard/forex-exchanges` | `/app/rebates/forex` | Rebates > Forex Rebates | Linked MT4/MT5 broker accounts with rebate and lots, email verification for some brokers | signed-in | APP-13 |
| `/dashboard/forex-exchanges/[id]` | `/app/rebates/forex/[id]` | row in Forex Rebates | One broker account: rebates; "Connection not found." when missing | signed-in | APP-14 |
| `/dashboard/transactions` | `/app/rebates/transactions` | Rebates > Transactions; balance History | All wallet transactions grouped by day, kind tabs, status/source/range filters, search, CSV export, detail modal | signed-in | APP-15 |
| `/dashboard/withdraw` | `/app/rebates/withdraw` | Rebates > Withdraw; balance Withdraw | 3-step withdrawal (amount, network, whitelisted wallet/UID) + email OTP (+2FA) modal, recent withdrawals | signed-in | APP-16 |
| `/dashboard/exness-turbo` | `/app/exness-turbo` | sidebar Exness Turbo (NEW) | Exness short-hold bonus program: connect prompt, monthly period hero, by-tier and by-day breakdown, trades, rules | signed-in | APP-17 |
| `/dashboard/tasks` | `/app/rewards/tasks` | Reward Hub > Tasks | Points balance, next reward progress, 7-day check-in streak, volume tasks per exchange | signed-in | APP-18 |
| `/dashboard/rewards` | `/app/rewards/shop` | Reward Hub > Rewards | Redeem points for USDT vouchers or gifts; points history | signed-in | APP-19 |
| `/dashboard/campaigns` | `/app/events` | not in sidebar (dashboard campaign links) | Campaign/event list filtered by exchange with detail modal | signed-in | APP-20 |
| `/dashboard/referral` | `/app/referral` | sidebar Referral; quick action Refer Friends | Referral code/link, claimable USDT, friends list with 1M-volume milestones, how it works | signed-in | APP-21 |
| `/dashboard/academy` | `/app/academy` | sidebar Academy | Course catalogue with level filter and My courses | signed-in | APP-22 |
| `/dashboard/academy/[slug]` | `/app/academy/[slug]` | course card | Course outline, enroll, progress | signed-in | APP-23 |
| `/dashboard/academy/[slug]/[lesson]` | `/app/academy/[slug]/[lesson]` | lesson list | Lesson reader with mark complete | signed-in | APP-24 |
| `/dashboard/academy/[slug]/quiz/[id]` | `/app/academy/[slug]/quiz/[id]` | lesson end | Lesson quiz: answer, submit, score vs pass score, attempts | signed-in | APP-25 |
| `/dashboard/tools` | `/app/tools` | sidebar Tools | Index of 5 trading tools (rebate comparison is routed but not listed) | signed-in | APP-26 |
| `/dashboard/tools/position-size-calculator` | `/app/tools/position-size-calculator` | Tools | Lot size for a given risk (same logic as public tool, see ../tools/LEDGER.md) | signed-in | APP-27 |
| `/dashboard/tools/rebate-comparison` | `/app/tools/rebate-comparison` | direct link only | Forex broker rebate comparison table (SSG props rows, dataDate) | signed-in | APP-28 |
| `/dashboard/tools/economic-calendar` | `/app/tools/economic-calendar` | Tools | Economic calendar (SSG props initial, bounds, updatedAtLabel) | signed-in | APP-29 |
| `/dashboard/tools/fear-greed-index` | `/app/tools/fear-greed-index` | Tools | Crypto Fear & Greed (SSG props series, staleSince) | signed-in | APP-30 |
| `/dashboard/tools/forex-market-hours` | `/app/tools/forex-market-hours` | Tools | Forex session clock | signed-in | APP-31 |
| `/dashboard/tools/candlestick-patterns` | `/app/tools/candlestick-patterns` | Tools | 44 candlestick + 9 chart pattern flashcards (SSG props cards) | signed-in | APP-32 |
| `/dashboard/support` | `/app/support` | sidebar Support | Ticket list with unread count; New ticket | signed-in | APP-33 |
| `/dashboard/support/create` | `/app/support/new` | Support > New ticket | Subject, category, message form | signed-in | APP-34 |
| `/dashboard/support/[id]` | `/app/support/[id]` | ticket row | Ticket thread with replies (polled), reply box, close; "Ticket not found." for missing ids | signed-in | APP-35 |
| `/dashboard/settings` | `/app/settings` | sidebar Settings | Settings shell; default tab = Profile | signed-in | APP-36 |
| `/dashboard/settings/profile` | `/app/settings/profile` | Settings > Profile | Referral code card, avatar (library/upload/remove), first/last name, email (read-only), country | signed-in | APP-37 |
| `/dashboard/settings/security` | `/app/settings/security` | Settings > Security | Change password (identity by password or email code), email verification status, 2FA setup/disable | signed-in | APP-38 |
| `/dashboard/settings/wallets` | `/app/settings/wallets` | Settings > Withdrawal Wallets | Whitelisted addresses and exchange UIDs; add (OTP); on-chain wallet video verification | signed-in | APP-39 |
| `/dashboard/settings/emails` | `/app/settings/emails` | Settings > Email | Master switch + per-category email toggles (weekly report, promotions) | signed-in | APP-40 |
| `/dashboard/settings/telegram` | `/app/settings/telegram` | Settings > Telegram; Telegram link prompt "Link Now" | Link/unlink Telegram via bot deep link or Mini App | signed-in | APP-41 |
| `/dashboard/notifications` | `/app/notifications` | header bell "View all" | Full notification list with Mark all as read | signed-in | APP-42 |
| `/dashboard/docs` | `/app/docs` | sidebar Documentation | Help-centre topic index (live figures) | signed-in | APP-43 |
| `/dashboard/docs/[id]` | `/app/docs/[topic]` | docs index | Topic articles: start, rebates, connect, forex, balance, withdraw, wallets, security, telegram, referral, rewards, faq, support | signed-in | APP-44 |
| `/dashboard/docs/exchanges` | `/app/docs/exchanges` | docs index | Per-exchange guide index | signed-in | APP-45 |
| `/dashboard/docs/exchanges/[slug]` | `/app/docs/exchanges/[slug]` | docs exchanges | How to get rebates on one exchange (okx, exness, hfm, vantage, vtmarkets, ecmarkets, ultima, ...) | signed-in | APP-46 |
| `/dashboard/install-app` | `/app/install` | sidebar Install App | PWA install guide: this device detection, Chrome/Edge install button, iPhone 4-step and Android guides | signed-in | APP-47 |
| `/dashboard/404` | `/app/404` | in-app 404 | Dashboard-styled "Page Not Found" with Back to Dashboard / Contact Support | signed-in | APP-48 |
| `/404` | `/app/[...missing]` | unknown path | Global 404 "This Page Fell Off The Chart" with requested path and shortcuts | any | APP-49 |
| `/premium` | `/app/premium` | not in nav (direct link) | B-Snipers premium group landing (VI copy) | signed-in (unauth -> /login?callbackUrl=%2Fpremium) | APP-50 |
| `/` | `/app` | root | Redirects to /dashboard or /login | any | APP-51 |
| `/view-as` | — (not rebuilt) | admin only | Admin impersonation end page (out of scope) | admin | — |

## Query parameters and redirects to keep

- `/app/rebates/connect?type=crypto|forex&exchange_id=<id>` opens a tab and can preselect an exchange (the source also reads localStorage `pendingExchangeConnect`).
- `/app/rebates/forex?connect=1` redirects to `/app/rebates/connect?type=forex`.
- `/app/rebates/transactions?showPayoutModal=1` redirects to `/app/rebates/withdraw`.
- `/app/exness-turbo?period=YYYY-MM` selects a month (shallow).
- `/app/register?referral_code=<code>&skipIntro=true` prefills the referral code and skips the mobile intro.
- `/app/login?callbackUrl=<path>&google_error=<code>`: send the user back after sign-in and show the Google error message.
- Unauthenticated `/app/*` redirects to `/app/login?callbackUrl=...`. A signed-in user whose email is unverified goes to `/app/verify-email`.
- Unknown `/app/*` paths show the global 404 ("This Page Fell Off The Chart"). `/app/404` is the in-app 404.

## Navigation mapping

- Sidebar: Dashboard `/app/dashboard`. **Rebates** group: Crypto `/app/rebates/crypto`, Forex `/app/rebates/forex`, Transactions `/app/rebates/transactions`, Withdraw `/app/rebates/withdraw`. Exness Turbo `/app/exness-turbo`. **Reward Hub** group: Tasks `/app/rewards/tasks`, Rewards `/app/rewards/shop`. Then Referral `/app/referral`, Academy `/app/academy`, Tools `/app/tools`, Support `/app/support`, Settings `/app/settings`.
- Resources: Blog `/{lang}/blog` (our site), Documentation `/app/docs`, Install App `/app/install`.
- Mobile bottom bar: Rebates, Transactions, Dashboard (logo), Reward Hub, Settings.
- Settings tabs: `/app/settings/profile`, `/security`, `/wallets`, `/telegram`, `/emails`, plus the cookie-settings entry. That entry reuses the site consent dialog from T0.
- Tools: the in-app tools reuse the public tool modules already built under `/{lang}/tools/...` (T4). Either embed them or link to them; do not fork their logic.

## Build notes

- Keep page modules as pure render functions over JSON (`(ctx) => [{url, html}]`) and hydrate with vanilla JS from the endpoints in `endpoints.json`. Until the backend exists, use a fixture adapter that returns the redacted shapes.
- Any content from the source that would make the rebuild look like it has real data stays out of the static build (the account data, campaigns, inventory stock, tickets). Fetch it at runtime only.
- There are no self-assigned ratings anywhere. Tier names and rebate percentages come from data.
