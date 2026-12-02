# Backend: BackComTrader API (`server/`)

One small Node 24 service serves everything the site, `/app` and `/admin` need:

- sign-in (Google, e-mail/password, optional TOTP);
- transactional e-mail and the consult form;
- the rebate platform: exchanges, UID links, affiliate imports and rebate crediting, wallets on a double-entry
  ledger, withdrawals, rewards, referral, tickets;
- the admin panel API.

The spec is in `docs/DECISIONS.md` ("Backend v1" and "Admin panel"). The HTTP contracts are in:

- `src/api/auth.md`: auth, sessions, admin notify;
- `src/api/user.md`: every user endpoint;
- `src/api/admin.md`: every admin endpoint, with roles;
- `src/api/home-static.md`: `POST /api/consult`.

## What it is

- **Runtime:** Node 24 ESM on its own install at `/opt/node24`. The VPS's system Node 18 belongs to other sites and
  cannot run `node:sqlite`.
  - Built-ins only: `node:http`, `node:sqlite`, `node:crypto`, `node:zlib`, `node:fs`.
  - One dependency: `nodemailer`, pinned in `server/package-lock.json`.
  - XLSX/CSV reading and writing, multipart parsing, TOTP and the partner-API signatures are implemented in-tree.
- **Process:** the systemd service `backcomtrader-api` listens on `127.0.0.1:4700`. Nginx proxies same-origin
  `/api/` to it. There is no CORS.
- **Storage:** one SQLite file (`DB_PATH`, default `/var/lib/backcomtrader/app.db`, WAL mode). Uploads go to
  `UPLOAD_DIR` (default `<db dir>/uploads`), served at `/api/storage-file/*`.
  - **Migrations:** numbered SQL files in `server/db/migrations/` (`0001_init.sql` is backend v1, `0002_core.sql` the
    rebate platform). They are applied in order on start, inside a transaction each, and tracked in
    `PRAGMA user_version`.
- **Seed:** on first start, the exchange catalogue (19 exchanges and brokers, their partner codes and rebate rules) is
  loaded from `server/db/seed/exchanges.json`. That file is generated from the site's `src/data/brokers.json` with
  `node server/db/seed/build.mjs`. The seed runs only while the `exchanges` table is empty, so admin edits stick.
- **It degrades cleanly.** With no Google, SMTP, Telegram or partner keys, the server still starts and serves everything
  that does not need them:
  - Google routes answer `503 google_not_configured`.
  - Anything that must send a code or mail (register, forgot, withdraw OTP, root money codes, broadcast) answers
    `503 mail_not_configured`.
  - Partner-API features answer `422 integration_not_configured`, and imports fall back to CSV.
  - Telegram linking answers `503 telegram_not_configured`; `/api/health` reports `telegram: "not_configured"`; the
    webhook answers 401.

## Folder map

| Path | Purpose |
|---|---|
| `server/index.mjs` | Entry point: config, HTTP, mail worker, job scheduler, graceful SIGTERM. |
| `server/app.mjs` | `createApp()`: router (exact + `:param` paths, `?_method=` spoofing), global rate limit, CSRF Origin check, view-as, security headers, errors, wiring of every service. |
| `server/db/migrations/*.sql` | Schema, applied on start. |
| `server/db/seed/` | `exchanges.json` (catalogue seed) + `build.mjs` (rebuilds it from `src/data/brokers.json`). |
| `server/lib/db.mjs` | `openDb`, migration runner, `tx()` (BEGIN IMMEDIATE, nested savepoints). |
| `server/lib/ledger.mjs` | Double-entry ledger: accounts, balanced postings, idempotency keys, invariant check. |
| `server/lib/money.mjs` | Integer-cent parsing (`toCents`), formatting, percentage maths. |
| `server/lib/audit.mjs` | Append-only, SHA-256 hash-chained admin audit log + `verify()`. |
| `server/lib/roles.mjs` | Roles (user, staff, editor, admin, root, wallet reviewer) and permissions. |
| `server/lib/codes.mjs` | 6-digit e-mail codes bound to the operation (withdraw OTP, whitelist OTP, root money codes). |
| `server/lib/totp.mjs` | RFC 6238 TOTP, base32, recovery codes. |
| `server/lib/rebates.mjs` | The site's rebate rules as one calculation (crypto fee share, forex IB share, $/lot). |
| `server/lib/settings.mjs` | Key/value settings with defaults (withdraw limits, networks, audit, rewards…), 30 s cache. |
| `server/lib/tabular.mjs` | CSV reader, XLSX reader (ZIP + SpreadsheetML) and writer. |
| `server/lib/multipart.mjs`, `storage.mjs` | Upload parsing; files on disk with magic-byte type checks. |
| `server/lib/notify.mjs`, `telegram.mjs` | In-app notifications + e-mail + Telegram mirror; Bot API client (paced sends, admin alerts); Cloudflare Turnstile check. |
| `server/lib/telegram-bot.mjs`, `server/routes/telegram.mjs` | The Telegram bot: link tokens, `/start <token>`, commands, menu, rate limit, notifications, admin alerts, webhook + long polling; user and admin endpoints. |
| `server/telegram-setup.mjs` | Owner CLI: bot token (hidden), getMe, webhook secret, admin chat id, setWebhook + setMyCommands. |
| `server/lib/api.mjs`, `shapes.mjs` | Route helpers (guards, pagination, validation) and the shared JSON shapes. |
| `server/lib/{config,crypto,http,sessions,users,google,ratelimit}.mjs` | Backend v1 (config, crypto, HTTP, sessions, users, Google, limiter). |
| `server/services/money.mjs` | Credits, admin debits and the withdrawal state machine. |
| `server/services/affiliate.mjs` | Report parsing, preview, import + crediting, partner-API rows, crypto payout batches. |
| `server/services/rewards.mjs` | Points ledger, check-in, events, redemption, referral rewards. |
| `server/routes/auth.mjs`, `consult.mjs`, `admin.mjs` | Backend v1 routes (auth extended with 2FA and referral codes). |
| `server/routes/public.mjs` | Exchanges, campaigns, posts, countries, geo, ticker, storage files. |
| `server/routes/user.mjs`, `twofa.mjs` | Every `/api/user/*` endpoint; `/api/2fa/*`. |
| `server/routes/admin-core.mjs` | Admin me, dashboard, users, settings, integrations, audit, system/jobs, consult, FB leads, tickets, broadcast, uploads. |
| `server/routes/admin-finance.mjs` | Wallets, adjustments, transactions, withdrawals, payout audit, reserve, link queues, affiliate import, batches, referrals, wallet reviews. |
| `server/routes/admin-content.mjs` | Exchanges, partner codes, events, reward inventory and histories, campaigns, posts, categories. |
| `server/integrations/*.mjs` | Partner-API adapters (`okx`, `bybit`, `gate`, `mexc`) and the registry (`index.mjs`). |
| `server/jobs.mjs` | Scheduler: `crypto_weekly` (Monday 09:00 GMT+7), `uid_autocheck` (30 min), `cleanup` (hourly). |
| `server/mail/` | Gold VI/EN templates (adds `uid-link-status` and `security-code`), SQLite outbox, Gmail SMTP. |
| `server/create-admin.mjs` | Owner CLI: create or reset the local `administrator` account (hidden password prompt). |
| `server/setup.mjs` | Interactive env writer. It keeps keys it does not ask about, so optional keys added by hand survive. |
| `server/test/*.test.mjs` | node:test suites (`node --test server/test`). |
| `deploy/deploy-api.sh` | One-command VPS deploy (Node 24 install, code, deps, unit, nginx swap). |
| `deploy/backcomtrader-api.service`, `deploy/nginx-api.snippet.conf` | Hardened systemd unit (`ExecStart=/opt/node24/bin/node`); the `/api/` proxy block. |

## Environment variables

Read from `/etc/backcomtrader/api.env` (server) or `server/.env` (dev). Real environment variables override the file.

**Core (backend v1):**

| Variable | Example / default | Needed for |
|---|---|---|
| `PORT` | `4700` | yes |
| `APP_ORIGIN` | `https://backcomtrader.vn` (dev `http://localhost:4700`) | CSRF check, `Secure`/`__Host-` cookies, links in mails |
| `SESSION_SECRET` | 64 random chars (setup generates it) | sessions, tokens, code HMACs, TOTP sealing. If missing, a random one is used per run. |
| `ACCESS_TOKEN_TTL_S` | `900` | access-token lifetime in seconds. Leave unset in production; shorten it only in a local test. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | see owner steps | Google sign-in |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_APP_PASSWORD`, `MAIL_FROM_NAME` | `smtp.gmail.com`, `465`, Gmail + app password | all e-mail, including OTP and root codes |
| `DB_PATH` | `/var/lib/backcomtrader/app.db` | yes |
| `ADMIN_EMAILS` | `owner@gmail.com,ops@gmail.com` | the bootstrap admins (verified addresses only) and consult lead mails |

**Rebate platform (all optional):**

| Variable | Default | Effect |
|---|---|---|
| `ROOT_ADMIN_EMAIL` | first `ADMIN_EMAILS` entry | The single root account: money moves, e-mail change, view-as, roles |
| `WALLET_REVIEWERS` | empty (any admin) | Who may decide on-chain wallet reviews |
| `ADMIN_REQUIRE_2FA` | `false` | `true` makes TOTP mandatory for staff, editor and admin accounts |
| `UPLOAD_DIR` | `<db dir>/uploads` | Where uploads (images, proofs, review videos) are stored |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_ADMIN_CHAT_ID` | empty | The Telegram bot (below): user linking, commands, notifications; admin alerts to one or more chat ids; checks for `is_check` events. Written by `server/telegram-setup.mjs`. `TELEGRAM_MODE=polling` for local dev. |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | empty | When the secret is set, withdrawal requests need a Turnstile token |
| `FB_LEADS_INGEST_TOKEN` | empty | Bearer token for `POST /api/integrations/fb-leads` (Chrome extension) |
| `JOBS` | `true` | `false` disables the scheduler |
| `API_RATE_LIMIT_PER_MIN` | `600` | Global per-IP limit for `/api/*` |
| Partner API keys | empty | See "Partner-API connectors" below |

Optional: `HOST` (default `127.0.0.1`), `TRUST_PROXY` (default `true`, loopback only), `STATIC_DIR` (dev only: also
serve `dist/`), `CONFIG_FILE` (explicit env-file path).

## Data model

All of it is in `server/db/migrations/0002_core.sql`, following `docs/research/rea/admin/data-model.md`.

- **Times and units:**
  - Times are Unix ms.
  - Money is INTEGER cents of USDT.
  - Volumes are REAL USD; points are INTEGER.
  - Enums are the source's exact values (`pending|approved|completed|rejected`, `Pending|Delivery|Complete`, …).
- **Identity:**
  - `users` gains: `role, tier, country, phone, zalo, facebook, address, gender, birth, referral_code, referred_by,
    telegram_*, two_factor_*, last_login_ip, email_categories`.
  - Related tables: `user_bans`, `email_change_log`, `view_as_tokens`, `otp_codes`, `audit_log`, `settings`.
- **Money:**
  - The ledger: `ledger_accounts`, `ledger_entries`, `ledger_lines`.
  - Business records: `wallets`, `transactions`, `payment_proofs`, `withdraw_drafts`.
  - Addresses and reviews: `whitelist_addresses`, `wallet_reviews`.
- **Exchanges:**
  - Catalogue: `brokers`, `exchanges` (with `rebate_rules`), `partner_codes`.
  - Links: `user_exchanges`; `user_forex_exchanges` with `forex_sync_runs`.
- **Affiliate:** `affiliate_imports`, `affiliate_data` (unique per exchange, UID and period), `crypto_payouts`,
  `crypto_payout_rows`.
- **Engagement:**
  - Notifications: `notifications`.
  - Points and rewards: `points_ledger`, `events`, `event_claims`, `checkins`, `reward_items`, `reward_histories`.
  - Referral: `referral_configs`, `referral_rewards`.
- **Content and support:**
  - Content: `campaigns`, `post_categories`, `posts`.
  - Support: `tickets`, `ticket_contents`.
  - Leads: `consult_leads` (gains `status, note, handled_by, app_user_id`), `fb_leads`.
  - Other: `broadcasts`, `uploads`, `job_runs`.

## Money: double-entry, integer cents, idempotent, audited

- **One posting** is one `ledger_entries` row and at least two `ledger_lines` whose `amount_cents` sum to zero.
  - The lines and the cached account balances are written in the same `BEGIN IMMEDIATE` transaction.
  - Fractional or zero lines, and unbalanced entries, are rejected before writing.
- **Accounts:**
  - Per user: `user:{id}:wallet` (available) and `user:{id}:hold` (withdrawals in flight).
  - System: `sys:cashback`, `sys:referral`, `sys:rewards`, `sys:adjust`, `sys:payout`, `sys:fees`.
  - System accounts mirror user balances, so the sum over all accounts is always 0.
- **Idempotency:** every posting has a UNIQUE `idem_key`, and every money-moving `transactions` row has a UNIQUE
  `idem_key` too. Keys:
  - affiliate credit: `aff:{exchange}:{uid}:{from}:{to}`, shared by file imports and API batches;
  - admin adjustment: `adj:{request_id}`; a repeat answers 409;
  - withdrawal: `wdraft:{draft}`, then `wd:{id}:hold|payout|refund`;
  - referral claim: `refclaim:{user}:T{cumulative}`;
  - cash reward: `reward:{history}`.
- **Append-only:** triggers abort any UPDATE or DELETE on `ledger_entries`, `ledger_lines`, `points_ledger` and
  `audit_log`. Corrections are new postings.
- **Admin audit:** every admin write is logged with actor, IP, target and a diff. Each row's hash covers the previous
  row's hash, so offline tampering breaks the chain.
- **Checks:** `GET /api/admin/audit-log/verify` re-walks the chain and checks the ledger invariants: global sum 0,
  every entry balanced, cached balances equal to the line sums.
- **Root money codes:** wallet adjustments, affiliate imports and batch approvals need a 6-digit code mailed to the
  root. The code is bound to the exact amount and rows, valid 10 minutes, and works once.

## Roles

| Role | Scope |
|---|---|
| `user` | `/api/user/*` only |
| `staff` | Support and operations |
| `editor` | Content drafts |
| `admin` | Everything except root actions |
| root | Admin plus money, e-mail change, view-as and roles (`ROOT_ADMIN_EMAIL`, else the first `ADMIN_EMAILS` entry) |
| wallet reviewer | `WALLET_REVIEWERS` |

- The bootstrap admins are the verified addresses in `ADMIN_EMAILS`. The root grants `staff`, `editor` or `admin` to
  others with `PUT /api/admin/users/{id} {role}`.
- **Two hard-coded admin accounts** (owner decision 2026-12-02, `server/lib/roles.mjs`; the only exceptions in code):
  - **Owner** `backcomtrader.vn@gmail.com` (`OWNER_EMAIL`): always admin + root once verified and active, whatever
    `ADMIN_EMAILS` / `ROOT_ADMIN_EMAIL` say.
  - **Local admin** (`LOCAL_ADMIN_USERNAME = 'administrator'`): signs in on `/app/login` with the username
    `administrator` (typed in the e-mail field) and a password. It does not use Gmail: no e-mail, no verification, no
    e-mailed codes. It is admin while active and never root, so root money actions stay with the owner.
    - Storage: a normal `users` row under the reserved address `administrator@local.invalid` (RFC 2606 `.invalid`,
      `LOCAL_ADMIN_EMAIL`), so no schema change is needed. `POST /api/auth/login` maps the username to it.
    - The mailer drops every `*.invalid` recipient, broadcasts and `notify` skip it, and forgot-password and
      verification resend ignore it. Registration rejects the username and any `.invalid` address. The root cannot
      move an account onto the address, or move the local admin off it.
    - Create it or reset its password on the VPS (the owner types the password twice, hidden; a reset signs out its
      sessions; it prints only `ok: administrator account created|updated`):
      `sudo /opt/node24/bin/node /var/www/backcomtrader/api/create-admin.mjs`.
      It needs `sudo` because `/etc/backcomtrader/api.env` is root-only; it reads the file, then drops to the
      database owner (`deploy`) before writing.
- The full permission table is in `src/api/admin.md`. The server enforces every permission; the UI gate is cosmetic
  (ADM-2).

## Partner-API connectors (`server/integrations/`)

An adapter exists only where the provider publishes a documented partner/affiliate API. Every key is optional; without
keys the exchange falls back to CSV/XLSX import. The status page `GET /api/admin/integrations` lists every key as set
or unset, never its value.

| Provider | Endpoints used (public docs) | Env keys | Used for |
|---|---|---|---|
| OKX | `GET /api/v5/affiliate/invitee/detail?uid=` | `OKX_AFFILIATE_API_KEY`, `OKX_AFFILIATE_API_SECRET`, `OKX_AFFILIATE_API_PASSPHRASE` | Auto-checking UID links (invitee, KYC, accFee, volMonth). Commission is imported from the affiliate dashboard export. |
| Bybit | `GET /v5/user/aff-customer-info?uid=` | `BYBIT_AFFILIATE_API_KEY`, `BYBIT_AFFILIATE_API_SECRET` | Auto-checking UID links (30/365-day volume, deposits). Commission via portal export. |
| Gate.io | `GET /api/v4/rebate/partner/commission_history`, `GET /api/v4/rebate/user/sub_relation` | `GATE_PARTNER_API_KEY`, `GATE_PARTNER_API_SECRET` | UID check + weekly commission sync (USDT records) → crypto batches |
| MEXC | `GET /api/v3/rebate/affiliate/commission`, `GET /api/v3/rebate/affiliate/referral` | `MEXC_AFFILIATE_API_KEY`, `MEXC_AFFILIATE_API_SECRET` | UID check + weekly commission sync → crypto batches |
| Binance, Bitget, BingX, KuCoin, Bitunix | none used | `*_PARTNER_API_KEY` placeholders listed on the status page | CSV/XLSX import. BingX, KuCoin and Bitunix pay their users themselves (auto mode). |
| Exness, XM, Vantage, HFM, ECMarkets, IC Markets, VT Markets, Ultima, Tickmill, TMGM | none (no public partner API) | placeholders | CSV/XLSX export from each partner portal → `/admin/affiliate-import` |

Signatures follow each provider's documentation and are unit-tested against the documented algorithm:

- OKX: base64 HMAC-SHA256 of `ts + method + path`.
- Bybit: hex HMAC-SHA256 of `ts + key + recvWindow + query`.
- Gate: hex HMAC-SHA512 of `method\npath\nquery\nsha512(body)\nts`.
- MEXC: hex HMAC-SHA256 of the query string.

None has been called against the live APIs yet (no keys). Before relying on one, create a **read-only** key on the
affiliate/partner account, run `POST /api/admin/integrations/{provider}/check-uid {uid}` with a known UID, and run one
manual `POST /api/admin/affiliate-data/sync/{exchangeId}` before trusting the Monday job.

## Rebate pipeline

1. **Links.** The user submits a UID (`POST /api/user/user-exchanges`). A configured adapter records whether the UID
   is under our code (`auto_check`). Staff approve or reject it in the queue; the user gets an e-mail and a
   notification.
2. **Commission data:**
   - File: the partner report (CSV/XLSX, ≤10 MB) goes through `/admin/affiliate-import`. The preview shows, per row,
     the matched user, the computed credit and any duplicate period. The root then requests a code and imports.
   - API: the Monday 09:00 (GMT+7) `crypto_weekly` job, or the manual sync, stores commission rows and builds a
     pending batch. The root approves it with a code.
3. **Calculation:** `server/lib/rebates.mjs` applies the site's published rules (`src/data/brokers.json`):
   - crypto: `credit = fee × backcom_pct` with `fee = commission × 100 / commission_pct`, capped at the commission;
   - forex: `credit = commission × ib_share_pct` (Exness 100 %, XM 90 %) or `lots × $/lot` (IC Markets $4);
   - a per-link `spot_rate` overrides the share.
   The defaults set `commission_pct = backcom_pct`, which passes 100 % of our commission through. Edit
   `rebate_rules` per exchange when the real commission share differs.
4. **Credit:** each account and period posts once (`aff:` idempotency key), updates the link's totals, and sends the
   `rebate-credited` e-mail and a notification.

## Telegram bot

Spec and source behaviour: docs/research/rea/telegram-bot/LEDGER.md. Owner steps: docs/KEYS.md §4.

- **Linking:** `POST /api/auth/create-telegram-link-token` stores sha256 of a 32-char one-time token (10 min; a new one
  cancels the older) and returns `t.me/<bot>?start=<token>`. The bot's `/start <token>` links that private chat:
  `users.telegram_id/telegram_username/telegram_linked_at` + `telegram_chats.user_id`. One Telegram account belongs to one
  user (linking elsewhere moves it). Unlink: `POST /api/auth/unlink-telegram {password}` or the bot's `/unlink`.
- **Commands:** /start /help /balance /rebates /accounts /withdraw /ref /support /lang /unlink (+ /id). VI by default, EN
  by the user's locale or /lang. Inline menu. 20 actions per chat per minute. Groups: only /id, /help, /start.
  Read-only: no money moves from Telegram.
- **Notifications:** `Notifier.user()` mirrors every in-app notification to the linked chat when its category is on
  (`users.telegram_prefs`: rebate, withdraw, account, ticket, reward, announcement). A 403 from Telegram marks the chat
  blocked until the user talks to the bot again.
- **Admin alerts:** `Notifier.admin()` → every `TELEGRAM_ADMIN_CHAT_ID`: consult leads, withdrawals, UID/forex links,
  tickets, wallet reviews, affiliate imports, crypto batches, failed jobs, permanently failed mail (10/hour).
- **Transport:** webhook `POST /api/telegram/webhook/<sha256(secret) prefix>` with the `X-Telegram-Bot-Api-Secret-Token`
  check (401 otherwise, Origin check exempt), or long polling with `TELEGRAM_MODE=polling`. Sends are paced (~25/s)
  with one retry on 429. Tables: `telegram_chats`, `telegram_link_tokens`, `telegram_meta` (migration 0005).

## Security summary

- **Sessions (access + refresh tokens, like Facebook; details in src/api/auth.md):**
  - access cookie `__Host-bct_at`: about 15 min, HMAC-signed, checked with no DB hit;
  - refresh cookie `__Host-bct_rt`: opaque 256-bit secret, 365 days sliding ("Ghi nhớ đăng nhập" on, the default) or a
    browser-session cookie with a 1-day server-side expiry; stored only as a SHA-256 hash in `auth_families` (one row
    per device = token family, created by `server/lib/sessions.mjs` itself, outside the migration chain);
  - every use rotates it; reuse of an older token revokes the family (theft detection); a 30 s grace covers parallel
    requests;
  - expired access + valid refresh is refreshed transparently by the middleware (`ctx.session()`); clients also retry
    once via `POST /api/auth/refresh`;
  - logout revokes the family; a password change or reset, a ban or an admin action revokes all of them; revoked
    families are also kept in memory for 15 min so their access tokens die at once;
  - v1 sessions (`__Host-bct_sid`, table `sessions`) are migrated to a family on their next use;
  - all cookies are HttpOnly, Secure, SameSite=Lax and `__Host-` prefixed; sign-in always starts a new family.
- **Chart gate:** `/vi/tools/chart` and `/en/tools/chart` (every hub tab) require sign-in. nginx `auth_request` calls
  `GET /api/auth/check` (204/401); a 401 goes to `GET /api/auth/gate`, which redirects to the login page with the
  original URL as `callbackUrl` (block `BCT-CHART-AUTH` in deploy/nginx-backcomtrader.vn.conf). The chart page also
  shows a sign-in panel when `/api/auth/me` says signed out (assets/js/site-auth.js). After sign-in a chart callback is
  honoured for everyone, admins included.
- **Devices:** `GET /api/auth/sessions`, `DELETE /api/auth/sessions/:id`, `POST /api/auth/sessions/revoke-all`
  (app Settings > Security > "Thiết bị đã đăng nhập").
- **CSRF:** every non-GET needs `Origin` (or `Referer`) equal to `APP_ORIGIN`. The only exemptions are bearer-token
  machine endpoints (`/api/integrations/fb-leads`). Bodies are JSON (64 KB) or bounded multipart.
- **Rate limits:**
  - global 600 requests per minute per IP;
  - login, register, forgot and reset as in v1;
  - withdraw requests 10 per hour, OTP checks 10 per 15 min, resend 1 per minute;
  - whitelist 10 per hour, root codes 10 per 10 min, check-in, claims, redemptions, tickets and broadcast (5 per hour)
    each have their own limit.
- **Codes:** 6 digits, stored as HMAC, bound to the operation, 5 attempts, single use.
- **2FA (optional):**
  - Users: TOTP (RFC 6238, ±1 step, no replay of the last step), plus 10 recovery codes stored as hashes.
  - A login with 2FA returns a sealed 5-minute `temp_token` instead of a session.
  - `ADMIN_REQUIRE_2FA=true` enforces 2FA for every staff account.
- **View-as:** root only. It is a separate signed 30-minute cookie that works only together with the root's own
  session. `/api/user/*` reads only; every write answers 403. It is audit-logged.
- **Uploads:** checked by magic bytes (PNG, JPEG, GIF, WebP, PDF, MP4, MOV); SVG and HTML are refused.
  - Files are served with `Content-Security-Policy: sandbox`.
  - Proofs and videos are private (owner or staff only).
  - Path traversal is blocked.
- **Secrets** live only in `/etc/backcomtrader/api.env` (root:root 600). Exchange API secrets in an admin request body
  are refused (`422 store_in_env`).
- **Headers:** `no-store`, `nosniff`, `X-Frame-Options: DENY`, `CSP default-src 'none'`, COOP/CORP, HSTS on https.

## Local development

Use Node 24 (`node -v` must print v24.x):

```bash
cd server && npm ci && cd ..
node server/setup.mjs                     # writes server/.env (APP_ORIGIN http://localhost:4700)
node build.mjs                            # if dist/ is not built yet
STATIC_DIR=dist node server/index.mjs     # site + API on http://localhost:4700
curl -s http://localhost:4700/api/health
node --test server/test                   # all suites; offline (Google, SMTP and partner APIs are mocked)
```

To get an admin locally: put your address in `ADMIN_EMAILS`, register, and click the verify link. Without SMTP, read
the link from the outbox: `sqlite3 server/data/app.db "select text from mail_outbox order by id desc limit 1"`.

## Deploy (for whoever deploys; nothing here has been run on the VPS)

The script is `deploy/deploy-api.sh`. It is idempotent, uses key auth only (the same key as `deploy/deploy.sh`) and
was written but not run.

```bash
bash deploy/deploy-api.sh               # Node 24 if missing, code, npm ci, unit, restart, nginx swap
bash deploy/deploy-api.sh --no-nginx    # everything except the nginx step
```

What it does:

1. **Node.** Installs Node `NODE_VERSION` (default `v24.15.0`) to `/opt/node-<ver>-linux-<arch>` and links it as
   `/opt/node24`, only when `/opt/node24/bin/node` is missing or not v24.
   - It downloads the official nodejs.org tarball and `SHASUMS256.txt` and verifies with `sha256sum -c`.
   - It checks that `node:sqlite` loads.
   - The system Node 18 is not touched.
2. **Code.** Runs `rsync --delete` from `server/` to `/var/www/backcomtrader/api`, without `node_modules`, `data`,
   `.env` or tests (tar over ssh when rsync is missing locally).
   - The files are owned by `root:deploy` and are read-only for the service.
   - The `deploy` system user is created if needed.
3. **Dependencies.** Runs `npm ci --omit=dev` with `/opt/node24/bin` first on the PATH.
4. **Service.** Installs `deploy/backcomtrader-api.service` (`ExecStart=/opt/node24/bin/node …`), runs
   daemon-reload, enable and restart, then waits up to 20 s for `http://127.0.0.1:4700/api/health`.
   - If it does not come up, the script prints the journal and fails.
   - If `/etc/backcomtrader/api.env` is missing, it writes a minimal one (mode 600) and tells you to run `setup.mjs`.
5. **Nginx.** Backs up the site config and replaces the `location /api/ { return 501 … }` stub (or the previous
   `# BCT-API-BEGIN … END` block) with `deploy/nginx-api.snippet.conf`.
   - It runs `nginx -t`; on failure it restores the backup and exits non-zero. On success it reloads nginx.
   - The snippet allows 12 MB bodies on `/api/` and 110 MB on the review-video upload path.

Afterwards:

- Run `sudo /opt/node24/bin/node /var/www/backcomtrader/api/setup.mjs` (owner steps below), then
  `sudo systemctl restart backcomtrader-api`.
- **Keep the nginx config in sync:** `bash deploy/deploy.sh --nginx` re-installs
  `deploy/nginx-backcomtrader.vn.conf`, which still contains the 501 stub. Update that file's `/api/` block
  from the snippet, or re-run `deploy-api.sh` after it.
- **Smoke test:**
  - `curl -s https://backcomtrader.vn/api/health` should show `"version":"2.0.0"`.
  - Sign in with an `ADMIN_EMAILS` account, then open `/api/admin/me` and `/api/admin/integrations`.
  - `/api/admin/audit-log/verify` should show `ledger.ok` and `audit.ok` true.

## Owner steps (do these once; about 15 minutes)

### 1. Create the Google OAuth client (Google Cloud Console)

1. Open https://console.cloud.google.com/ while signed in with the Google account that should own the app. Create a
   project (top bar, project picker, **New project**) named `BackComTrader`, and select it.
2. Go to **APIs & Services → OAuth consent screen**. In the newer UI this is **Google Auth Platform → Get started**.
   - App name: `BackComTrader`. User support email: your address.
   - Audience: **External**. Contact email: your address. Accept the policy and click **Create**.
3. Under **Branding**:
   - App home page: `https://backcomtrader.vn/vi`
   - Privacy policy: `https://backcomtrader.vn/vi/privacy-policy`
   - Terms of service: `https://backcomtrader.vn/vi/term-of-service`
   - Authorized domains: add `wavestore.id.vn`. Save.
   - Uploading a logo is optional, and it triggers Google's brand verification. Skip it for now if you want sign-in
     working immediately.
4. Under **Data access (Scopes)**: add `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile`. These are
   non-sensitive, so no Google review is needed. Save.
5. Under **Audience**: while the status is "Testing", only the listed test users can sign in. Add your own Gmail as a
   test user to try it, then click **Publish app** (status "In production") so every Google user can sign in.
6. Under **Clients** (or APIs & Services → Credentials): click **Create client** (Create credentials → OAuth client
   ID), choose Application type **Web application** and name it `BackComTrader web`.
   - **Authorized JavaScript origins:**
     - `https://backcomtrader.vn`
     - `http://localhost:4700` (local development)
   - **Authorized redirect URIs** (they must match exactly: scheme, host, port and path, with no trailing slash):
     - `https://backcomtrader.vn/api/auth/google/callback`
     - `http://localhost:4700/api/auth/google/callback` (local development)
   - Click **Create**.
7. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`) and the **Client secret** (it starts with
   `GOCSPX-`). The new console shows the secret only once, so download the JSON or keep it somewhere safe. Never
   commit it.

When the site moves to its final domain later, add the new origin and the new `…/api/auth/google/callback` to the same
client, then run `setup.mjs` again with the new `APP_ORIGIN`. `node server/setup.mjs --print-google` prints the exact
values for the current config.

### 2. Create a Gmail App Password (for sending mail)

1. Use the Gmail account that should send the mail. It becomes the From address, for example
   `backcomtrader.noreply@gmail.com`. A separate account is recommended.
2. Turn on **2-Step Verification**: https://myaccount.google.com/signinoptions/two-step-verification. App Passwords do
   not exist without it.
3. Open https://myaccount.google.com/apppasswords, enter the name `BackComTrader server` and click **Create**.
4. Google shows a 16-letter password such as `abcd efgh ijkl mnop`. Copy it now; it is shown once. The spaces do not
   matter. This password, not your normal Gmail password, goes into `SMTP_APP_PASSWORD`.
5. Things to know:
   - Changing the Google account password revokes every App Password; create a new one if that happens.
   - Gmail limits sending to roughly 500 recipients per day for a normal account (more for Workspace). That is fine for
     transactional mail; large broadcasts need a bulk provider.
   - If the account is a Google Workspace account and the App Passwords page says the setting is not available, the
     Workspace admin must allow it.

### 3. Paste the values on the server: `node server/setup.mjs`

SSH into the VPS and run:

```bash
sudo /opt/node24/bin/node /var/www/backcomtrader/api/setup.mjs
```

`setup.mjs` is the same file as `server/setup.mjs` in the repo. It writes `/etc/backcomtrader/api.env` (mode 600). It
asks for:

- `APP_ORIGIN`: press Enter for `https://backcomtrader.vn`.
- `PORT`: Enter for `4700`.
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from step 1. The secret input is masked.
- `SMTP_USER` (the Gmail address) and `SMTP_APP_PASSWORD` from step 2. The input is masked and checked to be 16 letters.
- `MAIL_FROM_NAME` (Enter for `BackComTrader`), `ADMIN_EMAILS` (who receives consult leads and may send notices) and
  `DB_PATH` (Enter).

`SESSION_SECRET` is generated automatically. Running setup again keeps it, unless you pass `--rotate-secret`, which
signs everyone out. The script also prints the exact Google Console values (origins and redirect URIs) for the
`APP_ORIGIN` you entered.

Then:

```bash
sudo systemctl restart backcomtrader-api
curl -s http://127.0.0.1:4700/api/health                        # google/mail: "configured"
sudo /opt/node24/bin/node /var/www/backcomtrader/api/mail/test.mjs you@gmail.com   # a test mail arrives
```

### 4. Optional keys (add them to `/etc/backcomtrader/api.env` by hand; `setup.mjs` keeps them)

- `ROOT_ADMIN_EMAIL`: set this when the root should not be the first `ADMIN_EMAILS` entry.
- `TELEGRAM_BOT_TOKEN` + `TELEGRAM_ADMIN_CHAT_ID`:
  1. Create a bot with @BotFather and copy its token.
  2. Add the bot to the admin group.
  3. Read the group id (`-100…`) from `https://api.telegram.org/bot<token>/getUpdates` after posting one message in
     the group.
- `TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`: Cloudflare dashboard → Turnstile → Add site (domain
  `backcomtrader.vn`). Set them only once the /app withdrawal form renders the widget.
- Partner API keys: see "Partner-API connectors". Create **read-only** keys on the affiliate/partner account.
  - OKX also needs the key's passphrase.
  - Restrict each key to the VPS IP `14.225.255.110` where the exchange allows it.
- `FB_LEADS_INGEST_TOKEN`: any long random string, e.g. `openssl rand -hex 32`. Give the same value to the Chrome
  extension.

Then run `sudo systemctl restart backcomtrader-api` and check `GET /api/admin/integrations`.

## Operations

- **Logs:** `journalctl -u backcomtrader-api -f`. Mail retries, job failures and Telegram errors are logged.
- **Integrity:** sign in as an admin and open `/api/admin/audit-log/verify`. It shows the audit chain and the ledger
  invariants.
- **Jobs:** `GET /api/admin/system/jobs` (with `?part=logs` for the run log); `POST {key, action: run|enable|disable}`.
- **Mail queue:** `sqlite3 /var/lib/backcomtrader/app.db "select id,to_addr,template,status,attempts,last_error from mail_outbox order by id desc limit 20"`.
- **Backup:** `sqlite3 /var/lib/backcomtrader/app.db ".backup '/root/backcomtrader-$(date +%F).db'"`. This is safe
  while the service runs. Also back up `/var/lib/backcomtrader/uploads`.
- **Disable a user:** use the admin ban (`POST /api/admin/users/{id}/ban`), which keeps a history and signs the user
  out.
- **Never** edit `ledger_*`, `points_ledger` or `audit_log` by hand: triggers block it, and corrections must be new
  postings (an admin adjustment).

## Tests

`node --test server/test` (or `cd server && npm test`) runs 147 tests, fully offline:

- **Backend v1** (99): auth flows, Google OAuth with real RS256, sessions, rate limits, mail templates (VI/EN), the
  consult form, admin notify.
- **Unit** (26, `ledger.test.mjs`):
  - money parsing;
  - ledger balance, idempotency, append-only triggers and the zero-sum invariant;
  - nested transactions; the audit hash chain;
  - rebate rules per exchange type;
  - RFC 4226/6238 TOTP vectors; bound codes;
  - CSV/XLSX readers and writer; header detection;
  - the risk score;
  - partner-API signatures for OKX, Bybit, Gate and MEXC, against their documented algorithms;
  - the Monday week window.
- **Integration** (22, `platform.test.mjs`, `payouts.test.mjs`):
  - roles: 401/403, root-only, staff and editor scopes, CSRF;
  - the UID-link state machine with e-mails;
  - affiliate preview → code → import → credit, duplicate-period protection, forex;
  - withdrawals: OTP, hold, reject refund, approve, complete, invalid transitions, limits, mandatory audit;
  - root adjustments: bound code, 409 replay, no overdraft;
  - rewards, check-in, redemption, referral claim;
  - 2FA login and recovery; `ADMIN_REQUIRE_2FA`;
  - ban and e-mail change; view-as;
  - inbox, tickets, broadcast, integrations status;
  - a partner-API batch with root approval and cross-source idempotency;
  - jobs, wallet-review video, uploads, FB-lead ingest, catalogue/partner-code/campaign CRUD.
