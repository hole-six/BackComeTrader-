# Admin UI ↔ backend: what /admin calls

The admin front-end (`assets/js/admin/`) codes against `src/api/admin.md` (our server) and the REA catalogue
`docs/research/rea/admin/api-admin.json`. This page lists what the UI sends and the few places where it needs more
than the server has today.

## How data flows

- `api.js` is the only data layer. It calls same-origin `/api/...` with the session cookie.
- When no backend answers it switches to DEMO mode (`mock.js`), with clearly fake data and a "Demo data" badge.
  "No backend" means a network error, or 404/405/501–504 without the JSON envelope. `?demo=1` forces demo mode and
  `?live=1` forces the live API.
- `adapt.js` maps live answers to the UI shape:
  - money becomes integer `*_cents` (the server sends `"512.40"` strings in objects and numbers in aggregates);
  - a few keys differ: `items` vs resource keys, `ip_hash10`, `approved_uids`, `auto_rate`, the risk `flags[].severity`
    and so on.
- `adaptBody()` maps the exchange form fields (`auto_cashback_rate` → `auto_rate`, `referral_link` → `auto_link`).
- Error codes from `src/api/admin.md` get readable VI/EN messages in `errText()`: `root_admin_only`, `audit_required`,
  `invalid_code`, `already_applied`, `insufficient_funds`, `watch_video_first`, `invalid_transition`, `csv_import_only`,
  `store_in_env`, `editor_cannot_publish`, `two_factor_setup_required`, `mail_not_configured`, `batch_locked`, …
- A `404 not_found` from a v1-missing feature shows "Tính năng này chưa có trên backend v1 (ADM-95)".

## Guard

1. `GET /api/auth/me`: a 401 redirects to `/{vi/}app/login?callbackUrl=…`.
2. `GET /api/admin/me` → `{role, root, permissions}`. The roles `admin`, `staff` and `editor` may enter. Any other
   role is sent to the app dashboard.
3. `editor` sees only `/admin/site/*`. The UI check is cosmetic; the server enforces permissions.

## Endpoints the UI needed beyond the first server contract

All of these now exist on the server (task admin-integrate, `server/routes/admin-ops.mjs`; results in `INTEGRATION.md`).
The UI fallbacks stay in place for an older server.

| UI | Endpoint | Status | Fallback in the UI |
|---|---|---|---|
| Header bell + sidebar counts | `GET /api/admin/notifications` → `{items: [{title, text, href, icon, tone}], counts: {"/admin/requests": n, …}}` | exists | Built from `dashboard/home` `pending` (virtual endpoint in `adapt.js`) when the route 404s |
| Leads inbox | `GET /api/admin/leads?status&source=consult\|fb&search&page&per_page` → `{leads: [...consult and fb rows + source_kind, message], pagination}` | exists | Merges `consult` + `fb-leads` in the browser (first 100 of each) when the route 404s |
| Dashboard forex IB card | `GET /api/admin/dashboard/forex` | exists (from imported broker reports) | The card is hidden when the call fails |
| Dashboard GA cards | `GET /api/admin/analytics/ga?part=realtime\|week` | answers `{error: "not_configured"}` | Shows the 3-step "Chưa nối Google Analytics" setup card |
| System live strip | `GET /api/admin/system/live`, `GET /api/admin/system/history?range=` | exists (history = in-memory samples since restart) | "Mất kết nối — đang thử lại" banner; the rest of the page still renders from `GET /api/admin/system` |
| Integrations page | `GET /api/admin/integrations` (`core` + `exchanges`) | exists | Falls back to `/api/health` (Google + mail) |
| Broadcast | `POST /api/admin/broadcast` (audiences, `dry_run` count), `POST /api/admin/notify` (one user, templates), `GET /api/admin/broadcasts` | exists | — |
| Marketing, short links, bio, website CMS, academy, Exness Turbo | per `api-admin.json` | v1: 404 by design (ADM-95) | Screens are complete and run on demo data; live mode shows the v1 notice |

## Money-moving flows

Each flow sends exactly these calls.

- **Wallet adjust:** `POST /api/admin/wallets/{id}/adjust-code {direction, amount, user_exchange_id, note}`, then
  `PUT /api/admin/wallets/{id} {amount, type: cashback|withdraw, note, request_id (uuid), email_code, user_exchange_id}`.
  The same `request_id` is reused on retry, and a repeat gives 409 `already_applied`.
- **Crypto batch:** `POST /api/admin/crypto-payouts/{id}/approve-code`, then
  `POST /api/admin/crypto-payouts/{id} {action: "approve", email_code}`.
- **Affiliate import:** `POST /api/admin/affiliate/preview-excel` (multipart), then `POST /api/admin/affiliate/import-code`,
  then `POST /api/admin/affiliate/import-excel` (multipart + `email_code`).
- **Withdrawal approve:** `PATCH /api/admin/transactions/{id}/status {status: "approved", onchain_transaction_id, note}`.
  - From the audit page the UI also sends `from_audit: true`. The audit file was opened with
    `GET /api/admin/payout-audit/{id}?mark=1` first, which is what the server checks.
  - A 409 `audit_required` tells the admin to approve from the audit page.

## Demo conventions

- E-mails end in `@demo.invalid`, names start with "Demo" and addresses contain "DEMO".
- The root code is always `246810`, and the code-sent hint shows it.
- Data is seeded, so screenshots are stable. Changes live in `sessionStorage` (`ad_demo_db`) for the tab.
- `?role=editor|staff|user|guest` previews the role gate.
