# Exness Partnership API: research notes (2026-12-05)

Primary source: the official developer portal **https://www.exness-api.com/** and its OpenAPI contract
**https://www.exness-api.com/openapi/partnership.public.yaml** ("Exness Partner API", OpenAPI 3.1.1, version 1.1.0).
Code: `server/integrations/exness-partner.mjs` (client), `server/integrations/exness-sync.mjs` (verification,
auto-detection, rebate sync), `server/routes/admin-exness.mjs` (admin panel API), `server/exness-setup.mjs` (key install),
tests `server/test/exness.test.mjs` (mocked API, no network). Owner steps: docs/KEYS.md §5.2.

## Pages relied on

| Topic | Page |
|---|---|
| Key creation, scopes, key formats, host (DNS widget) | https://www.exness-api.com/authentication/api-key-and-host-setup |
| Request signing (headers, EXN-DATA fields, errors 1000-1002) | https://www.exness-api.com/authentication/request-signing |
| First request (default link), error table | https://www.exness-api.com/partnership/get-started/send-first-request |
| Scope choice, retry/recovery rules | https://www.exness-api.com/partnership/get-started/recommended-integration-flow |
| Rate limits, page sizes, date ranges | https://www.exness-api.com/partnership/guides/api-configuration-and-limits |
| Official Node example (signing code) | https://www.exness-api.com/partnership/guides/code-examples |
| Reports guide | https://www.exness-api.com/partnership/guides/reports |
| Endpoint reference | https://www.exness-api.com/reference/partnership/exness-partner-api and the OpenAPI file above |

## Authentication (confirmed, documented)

- **Ed25519 request signing**, no token exchange, no nonce. Every request carries:
  `EXN-API-KEY` (key id, `exnsk-…`), `EXN-TIMESTAMP` (Unix ms), `EXN-SIGN-VERSION: 1`,
  `EXN-DATA` = base64url (no `=`) of the JSON payload
  `{"api_key","idempotency_key":"","timestamp":<ms number>,"sign_version":1,"method":"GET","path":"<path+query exactly as sent>","body_hash":"<base64url sha256(body)>"}`,
  `EXN-SIGN` = base64url (no `=`) Ed25519 signature of the **decoded** EXN-DATA bytes.
  Empty body hash: `47DEQpj8HBSa-_TImW-5JCeuQeRkm5NMpJWZG3hSuFU`.
- Query strings are signed exactly as transmitted (no reordering/re-encoding; duplicate params rejected). Array filters
  use `style: form, explode: false` → `client_account=1,2,3`.
- `EXN-IDEMPOTENCY-KEY`: the signing page lists it as required and empty for GET; the official Node example sends none.
  **Our client follows the example and, on `3001 REQUEST_INVALID_PARAMETERS`, retries once with the empty header and keeps
  sending it** (to confirm with the first real call: harmless either way).
- Timestamp must be "close to server time"; the window is not published (VPS uses NTP).
- **Key formats:** "Generate for me" gives `private_key` = **128 hex characters** = 32-byte seed + 32-byte public key
  (not PEM). "I'll use my own public key" = PKCS#8 PEM private key, SPKI DER public key registered as Base64.
  We accept both (hex stored as is, PEM stored as `b64:` + base64 in api.env; the hex form's public half is checked).
- **Scopes:** Partnership **Read-only = `partnership.all:read`** (every GET plus the read-only `POST /affiliation`) or
  Full access = `partnership.all`. Transfers scopes: "Partner transfers" needs Partnership (any level), "Internal
  transfers" needs Full access. 1-4 scopes per key, up to 30 keys per user. **We need Read-only only, no Transfers.**
- **Host:** no fixed public host; "Partnership API host provided for your access", shown by the **DNS widget in Key
  Management** → `EXNESS_PARTNER_API_BASE`, asked by the setup script.

## Endpoints used

| Use | Endpoint | Notes |
|---|---|---|
| Connection test | `GET /v1/partnership/partner/default-link` | `{full_default_link, domain, code, path, url}` |
| Client count / new clients | `GET /v1/partnership/reports/clients` | `limit/offset` (default 100, max 1000), `reg_date_from/to`, rows: `client_uid` (first 8 chars), `reg_date`, `client_country`, `volume_lots`, `reward_usd`, `kyc_passed`, `ftd_received`…; `totals.count`. **No e-mail.** |
| Account → link code | `GET /v1/partnership/reports/clients/accounts` | default 10, max 1000; filters `client_account`, `client_uid`, `partner_code`; rows `client_account`, `client_uid`, `partner_code` (= link code, e.g. bc1000), `reward_usd`… |
| Is this e-mail our client? | `POST /v1/partnership/affiliation` `{"email"}` | read scope; `{affiliation: bool, accounts: [..], client_uid}`; extra limit **100 / 60 s** |
| Reward per account per day | `GET /v1/partnership/reports/rewards?aggregate_by=day&reward_date_from&reward_date_to` | rows `reward_date` (UTC date-time, "date of reward credit"), `client_account`, `client_uid`, `link_code`, `volume_lots`, `volume_mln_usd`, `reward` (partner currency), `reward_usd` (decimal strings), `orders_count`; `totals.count` |

Pagination: offset (`limit` + `offset`), keep filters/order stable, use `totals.count`. Dates: `YYYY-MM-DD` filters,
UTC timestamps. Reports are eventually consistent (hence the 2-day look-back in the daily job).

## Limits and errors

- **600 requests / 60 s per partner** shared by all keys; `POST /affiliation` 100 / 60 s. 429 → `Retry-After` (seconds)
  or numeric `retry_after` timestamp. Our client: 429 waits Retry-After (cap 2 min), 5xx/network retries 1-2-4 s, then
  fails; the daily job backs off 30 min → 6 h. A normal day costs a handful of requests (rewards: 1 per 1000 rows).
- Two error envelopes: Partnership `{code: "ValidationError"|"AuthenticationFailed"|"PermissionDenied"|"NotFound"|"Throttled"|"Error"|"ServiceTransportError", message, details}`
  and numeric `{code: 1000 AUTH_INVALID_API_KEY (unknown/expired/revoked/IP-blocked) | 1001 AUTH_INVALID_SIGNATURE | 1002 AUTH_FORBIDDEN | 1003 AUTH_RATE_LIMIT | 3001 REQUEST_INVALID_PARAMETERS | 1/2/3 system, error_message, description}`.

## Not available (checked in the contract)

- **No client e-mail / contacts** in any report (only contact-sharing statuses) → no automatic invitation e-mail to Exness
  clients without a web account; they are listed for the owner instead.
- **No per-client sub-ID / click-ID**: campaign links accept up to 5 `tags` (needs Full access to create), but tags only
  filter the aggregate conversion report, never a client row → a personal "open Exness with your link" URL cannot be
  matched, so it was not built. Matching is by the user's verified e-mail (`POST /affiliation`) and MT account.
- The older exnessaffiliates.com JWT API (e-mail/password login) could not be verified and is not used.

## To confirm with the first real call

1. The host from the DNS widget answers `GET /v1/partnership/partner/default-link` (setup script does this).
2. Whether GET needs the empty `EXN-IDEMPOTENCY-KEY` header (auto-handled).
3. `reward_date` with `aggregate_by=day` is midnight UTC of the credit day (we take the first 10 characters).
4. `reward_usd` is filled for a USD partner account (fallback: `reward` when the currency is USD).
5. Dry-run totals for a few days equal the Rewards report in the partner area before dry run is switched off.

## Live check against production (2026-12-14, read-only calls from the VPS)

Compared with the current docs (OpenAPI 1.1.0, request-signing, limits, reports guide) and with real answers:

- **Signing and headers match the docs and the official Node example.** GET and the signed `POST /affiliation` both work
  with **no** `EXN-IDEMPOTENCY-KEY` header (the auth page says "required, empty for GET" but the Partnership API accepts
  none; no 3001 retry happened). The fallback stays as insurance. A `User-Agent` is now sent (docs: clients should identify).
- **All endpoints used exist with the documented parameters**: default-link, reports/clients, reports/clients/accounts,
  reports/rewards (`aggregate_by` required), autorebates/clients, autorebates/groups, affiliation. Page sizes and the
  600/100 per 60 s limits are respected.
- **`client_uid` is 36 characters in every answer** (rewards, accounts, clients), although the docs say "first eight
  characters" for rewards / accounts / affiliation. Filters accept both lengths. Code that compares UIDs now matches by
  prefix (exness_clients vs checks); `matchLink` already did.
- `link_code` / `partner_code` **can be null** (docs say so for accounts and reward history). In the last 30 days 286 of 615
  reward rows (USD 1,486) had no link code, and `vibackcom` (same partner account as bc1000) had 168 rows (USD 1,967). Only
  `bc1000` was ours; `doitacsan` is **not** a link of this partner account (`GET /partner/links`). Owner decision needed.
- Exness itself pays most accounts (auto-rebate groups "Bc1000" AUTO 100 %, "BC100" 100 %, "BC95" 95 %...): 384 of 620
  listed accounts are already paid by the broker, so the web only credits accounts Exness does not pay.

## $/lot shown on the site (2026-12-21)

`server/integrations/exness-rates.mjs` (job `exness_rates`, every 6 h) writes the partner's reward per lot into
`exchanges.account_types[].per_lot_usd`. Verified against the live API with our key (read-only probe from the VPS):

- `GET /partner-tier/partner-state` -> tier **Brilliant** (tier_id 5, is_ib true).
- `GET /lot-commission?symbol=<symbol>&account_type=<type>` -> `multipliers` keyed by lower-case tier
  (`common`, `common advanced`, `bronze`, `silver`, `gold`, `brilliant`). Brilliant: **XAUUSD Standard 8**, **XAUUSD Pro 3.5**,
  **XAUUSDr Raw Spread 3**, XAUUSDz Zero 3. The symbol is the instrument of that account type (Standard/Pro: no suffix, Raw: r, Zero: z);
  XAUUSDm / XAUUSDc / EURUSDm answer 404 "Ticks for … not found"; "Standard Plus" answers an empty object.
- The hand-typed site values were 7.96 / 3.47 / 3.00 (a snapshot of 2026-12-01); the API says 8 / 3.5 / 3.
- Exness calls revenue-share amounts an estimate that can vary with spread.
