# Admin UI on the real backend: integration results

Task admin-integrate, 2026-12-02. The /admin front-end (`assets/js/admin/`) was run in live mode against the real
server in `server/`. The server ran on Node 24.15 with `STATIC_DIR=dist`, a throwaway SQLite DB and
`ADMIN_EMAILS=admin@example.test` on port 4409. Every admin flow was walked end to end with test data, and the bugs it
found were fixed.

## How to re-run

```bash
MSYS_NO_PATHCONV=1 node build.mjs --only=src/pages/admin   # refresh dist/ (admin pages + assets)
node --test server/test                                    # backend: 156 tests
node devtools/integ-admin.cjs                              # this walk (about 90 s); --keep leaves the server up
node devtools/parity-admin.cjs                             # admin UI parity in demo mode (83 checks)
```

`devtools/integ-admin.cjs` starts everything it needs:

- **API server:** a child process on this Node, at `http://localhost:4409`, with a temp DB, `STATIC_DIR=dist`,
  `ADMIN_EMAILS=admin@example.test`, `JOBS=false` and an FB-leads token.
- **SMTP sink:** a tiny one, in-process. Mail is still queued and "sent", and the walk reads the verify links and the
  6-digit root codes back from the durable `mail_outbox`.

Without SMTP the server refuses e-mail sign-up (`503 mail_not_configured`) and cannot send root codes. That is why the
walk uses a sink instead of switching mail off. The results land in `integration.json` next to this file, and the
screenshots in `shots/integ-*.jpg`.

## Results

| Suite | Result |
|---|---|
| `node --test server/test` | **156/156** pass: 147 existing plus 9 new in `server/test/admin-ops.test.mjs` |
| `devtools/integ-admin.cjs` | **49/49** steps pass, plus 1 known gap owned by the app (AUTH-3b below) |
| `devtools/parity-admin.cjs` (demo mode) | **83/83** pass, 15 server-side rows listed, no JS errors |

The walk, step by step, all through the UI unless marked (API = what /app calls):

| # | Flow | What was checked |
|---|---|---|
| AUTH-1…6 | Shared session | 1. Sign-up mails a verify link (API). 2. Signed out, `/admin/requests` sends you to `/vi/app/login?callbackUrl=%2Fadmin%2Frequests`. 3. The **app's login form** sets the `bct_sid` cookie. 4. With that same cookie `/admin` opens in live mode as root admin, with no second login. 5. Logging out from /admin makes `/api/auth/me` answer 401. |
| DASH-1, 2 | Dashboard, system | Both render from the server: KPIs, cash flow, by-exchange, live CPU/RAM/DB tiles, server card, job table and worker log |
| EX-1…3 | Create an exchange | `/admin/exchanges/add` saves "Integ Exchange" with rebate rules (backcom 80 %, commission 100 %), and the exchange appears in the list |
| USER-1, 2 | Customer signs up | Register, verify and log in (API); the customer appears in `/admin/users` |
| UID-1…4 | UID link approved | The customer links UID 88001234 (API). The admin approves it in `/admin/user-exchanges`; the DB row is `approved` with `decided_by` set, and the customer gets a notification. |
| AFF-1…6 | Affiliate CSV import | 1. Preview: 1 valid row, 1 unknown UID, the Total row ignored. 2. Rebate: fees 62.50 × 80 % = 50.00. 3. A root code is mailed, bound to the preview. 4. Import credits 50.00 USDT to 1 user, and the wallet shows 50.00. 5. Re-importing the same period is marked `duplicate_period`, and no new code is issued. |
| WAL-1, 2 | Manual wallet credit | The approved link row shows the wallet. Credit +5.00 with the mailed root code brings the wallet to 55.00. |
| WD-1…5 | Withdrawal approved | 1. Whitelist a TRC20 address with OTP (API). 2. Request 30.00 with OTP, which puts it on hold (API). 3. `/admin/requests` lists it. 4. Approve with a TxID. 5. The wallet shows 25.00 with nothing on hold. |
| RW-1…4 | Reward redeemed | 1. Create a swag item (1,000 points, stock 5) in `/admin/inventory/create`. 2. Check-in and redeem (API). 3. `/admin/reward-histories` lists it. 4. Mark it Complete with a note. |
| LEAD-1…3 | Leads | A consult form lead and a Facebook-group lead (Bearer ingest) both show in `/admin/leads`, and the consult lead is marked Contacted |
| BC-1…3 | E-mail broadcast | The dry run counts 2 recipients, the send queues 2 mails and the sink receives them, and the history lists the send |
| OPS-1…5 | Ops | 1. The notifications endpoint answers. 2. The audit log has every write (`exchange.create`, `link.approved`, `root_code.issue`, `affiliate.import`, `wallet.credit`, `withdraw.approved`, `reward_item.create`, `reward_history.update`, `consult.update`, `broadcast.send`). 3. The audit hash chain is intact and the double-entry ledger balances. 4. No demo fallback. 5. `/en/admin` works on the same session. |
| SWEEP-1…3 | Every screen | All 66 admin routes (lists, detail pages, forms; the v1-missing modules show their notice) render against the live data with no screen error, no demo fallback, and no `NaN` / `undefined` / `[object Object]` text |
| JS | Console | No JavaScript errors on the admin or app pages |

## Bugs found and fixed

**Server (`server/`):**

1. **New module `routes/admin-ops.mjs`** for the endpoints the UI called but the server lacked. They used to answer 404
   and fill the console with errors. All are documented in `src/api/admin.md`:
   - `GET /api/admin/notifications` (bell and sidebar counts);
   - `GET /api/admin/leads` (merged consult and FB inbox with status/source/search filters);
   - `GET /api/admin/dashboard/forex` (from imported broker reports);
   - `GET /api/admin/system/live` and `/system/history` (in-memory CPU/RAM samples);
   - `GET /api/admin/analytics/ga`, which answers `{error: "not_configured"}` so the dashboard shows its setup card.
2. **`/admin/system` crashed** ("Cannot read properties of null (reading 'configured')"), and so did the dashboard
   status strip. `GET /api/admin/system` now also returns the UI's fields: disk, uptime, build, DB engine, Redis state,
   stuck and last failed job, the crypto and forex connection tables, and the status counts.
   - `jobs.list()` gained `name, schedule, next_at, last_status, last_at, fails_24h, running`.
3. **Exchanges created in the admin form could not be saved** (422). Blank number inputs arrive as `null`, and the
   server rejected them. `exFields()` now ignores a null or empty number.
4. **No wallet on UID-link rows**, so the "Credit / debit" button was always disabled. `GET /api/admin/user-exchanges`
   now returns `wallet: {id, balance, hold}` on each row.
5. **Transaction overview:** added per-type `counts`, a `count` per exchange, and `id`/`name` on top users.
   - **Dashboard:** added `today.cashback_count` and `cashback_prev`.
6. **Partner-key names did not match the guide.** `docs/KEYS.md` and `.env.example` say `OKX_AFF_API_KEY`… and
   `ROOT_ADMIN_EMAILS`. The adapters read `OKX_AFFILIATE_API_KEY`, `GATE_PARTNER_API_KEY`… and `ROOT_ADMIN_EMAIL`.
   Keys pasted as the guide says would have been silently ignored. `lib/config.mjs` now accepts both spellings
   (`ENV_ALIASES`); the adapter's own name wins when both are set.
7. **Dev static server:** `/admin/...` and `/en/admin/...` deep links now fall back to the admin shell, as the nginx
   snippet does. Before, they answered 404 with `STATIC_DIR`.

**Admin UI (`assets/js/admin/`):**

1. **The exchange form had no rebate rules.** It only sent `{mode}`, so a new exchange had `backcom_pct = 0` and an
   affiliate import credited **nothing**. `screens/config.js` now has a "Quy tắc hoàn phí / Rebate rules" section:
   - crypto: backcom %, exchange %, commission %;
   - forex: IB share %, USD/lot.

   They are sent as one `rebate_rules` object. Editing loads them from `rules`.
2. **The exchange pickers were empty on every screen** (affiliate import, link filters, campaigns). The adapter for
   `GET /api/admin/exchanges/:id` also matched `/exchanges/filter` and spread the array into an object. It now maps
   arrays row by row.
3. **The affiliate import code request failed with 422.** The UI sent `{exchange_id, rows, amount}`, but the server
   binds the code to the preview's `bound` (which includes the file SHA-256). The UI now sends `{bound}`.
4. **Transactions:**
   - debits showed as `+30.00`: live amounts are unsigned with a `direction`, and the adapter now signs them;
   - `whitelist_address` is an object in lists, which would print `[object Object]`, and is now flattened;
   - the overview counts, top-exchange amounts and top-user names read the right keys.
5. **Payout audit file** (`/admin/requests/:id`): the exchange printed `[object Object]`, the withdrawal history
   printed `undefined` rows, the by-exchange cashback showed 0, a verified e-mail showed "chưa xác minh", and the link
   count was blank. All of these are mapped now.
6. **System screen:**
   - the job log comes from `?part=logs`;
   - a job that never ran shows "Chưa chạy" instead of "Lỗi";
   - the network tile shows "—", since v1 does not measure the network;
   - an exchange adapter without keys says "Chưa có khoá" instead of "Lỗi";
   - the empty Binance-session card explains that v1 does not use web sessions.
7. **Requests:** the network filter and the table show the server's network names (TRON (TRC20)…) instead of the raw
   keys.

## Known gaps

| Gap | Owner | Fix |
|---|---|---|
| After the app login, an admin coming from `/admin/...` lands on `/vi/app/dashboard`, not back on the admin page. `safeCallback()` in `assets/js/app/auth.js` only accepts `/app` paths. The session itself is shared, so opening `/admin` again works without logging in. (AUTH-3b) | app (`assets/js/app/auth.js`) | One line in `safeCallback`, before the `/app` test: `if (/^\/(en\/)?admin(\/\|$\|\?)/.test(v)) return v;` |
| Production nginx (`deploy/nginx-backcomtrader.vn.conf`) has no admin SPA fallback, so deep links such as `/admin/requests/12` 404 when opened directly. `robots.txt` does not list `/admin`. | deploy / owner | Paste `docs/research/admin-ui/nginx-admin.conf` into the 443 server block. Add `Disallow: /admin` and `Disallow: /en/admin` to `public/robots.txt`. |
| Marketing, short links, bio pages, the website CMS, academy and Exness Turbo are not in backend v1 (ADM-95). In live mode they show the "not in backend v1" notice. | backend (later) | — |
| Crypto payout batches need a partner API with commissions (Gate.io, MEXC). Without keys `/admin/crypto-payouts` stays empty, so commission comes from the CSV import (tested above). | owner keys | KEYS.md §6 |
| CPU/RAM history is kept in memory, so it starts empty after each restart. Network in/out is not measured. | backend (later) | — |
| Pages that write data are covered by the walk; reject paths, tickets, wallet video reviews and crypto batches were not walked live, because there is no test data source for them. Their screens render (SWEEP). | — | — |

## Owner checklist (from docs/KEYS.md)

Do these in order. Without the first block, admins cannot approve money.

**Before the admin can work:**

- [ ] **Gmail App Password** (KEYS.md §2): `SMTP_USER` and `SMTP_APP_PASSWORD` in `/etc/backcomtrader/api.env`. Without
  them, e-mail sign-up answers 503, and so do the root admin's 6-digit codes (affiliate import, wallet adjust, crypto
  batch approval), withdrawal OTPs and whitelist OTPs.
- [ ] **Admins** (KEYS.md, "nothing to obtain"): `ADMIN_EMAILS=you@…,staff@…`, plus `ROOT_ADMIN_EMAIL` (or
  `ROOT_ADMIN_EMAILS` as KEYS.md writes it; both work now). The root admin must sign up and verify that exact address.
  Optional: `WALLET_REVIEWERS`, and `ADMIN_REQUIRE_2FA=true` once every admin has TOTP on.
- [ ] **Google OAuth client** (KEYS.md §1): `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`; the redirect URI is
  `https://backcomtrader.vn/api/auth/google/callback`. Then run
  `sudo /opt/node24/bin/node /var/www/backcomtrader/api/setup.mjs` and restart `backcomtrader-api`.
- [ ] **nginx:** add the admin SPA block (`docs/research/admin-ui/nginx-admin.conf`) and `Disallow: /admin` in
  robots.txt (see Known gaps).
- [ ] After deploy, open `/admin/integrations`: Google and Gmail should show configured. Then run one small affiliate
  import with a real portal CSV to see the code mail arrive.

**Money rules:**

- [ ] Check every exchange's rebate rules in `/admin/exchanges/edit/{id}` (the new Rebate rules section). The seed
  passes 100 % of the commission through; set the real `backcom %` / `commission %` (crypto) or `IB share %` (forex).
- [ ] Set `treasury.balances` in `/admin/settings` so the Proof of Reserve card on `/admin/requests` is meaningful.
- [ ] Keep `PAYOUT_MODE=manual` (KEYS.md §7). Payouts are approved in `/admin/requests` with the on-chain TxID. Never
  put a wallet key or seed on the server.

**Optional, when wanted:**

- [ ] Facebook-group leads: set `FB_LEADS_INGEST_TOKEN` and give the same token to the Chrome extension.
- [ ] Telegram bot (KEYS.md §4): `TELEGRAM_BOT_TOKEN` and `TELEGRAM_ADMIN_CHAT_ID` for admin alerts on new
  withdrawals, links and leads.
- [ ] Cloudflare Turnstile (KEYS.md §3): `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.
- [ ] Crypto affiliate API keys (KEYS.md §6): read-only and IP-locked, e.g. `OKX_AFF_API_KEY/SECRET/PASSPHRASE`,
  `BYBIT_AFF_*`, `GATE_AFF_*`, `MEXC_AFF_*`. Test each with "Check UID" in `/admin/integrations`. Gate.io and MEXC
  also enable the Monday crypto batches.
- [ ] Exness Partnership API (KEYS.md §5.2). Until then, forex commission comes from the portal CSV import.
- [ ] GA4 and Meta Pixel (KEYS.md §8): build-time IDs for the public site. The admin's GA cards stay on their setup
  card in v1.
- [ ] `VPS_SSH_KEY` GitHub secret (KEYS.md §9) for auto-deploy.
