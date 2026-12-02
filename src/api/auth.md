# API contract: auth, sessions and account e-mail (backend v1)

Implemented by `server/` (Node 24, see `docs/BACKEND.md`). Binding decision: `docs/DECISIONS.md` "Backend v1".
Front-end helper: `assets/js/auth-client.js` (ES module). The /app front-end should call that module rather than
`fetch` these routes by hand.

The flow mirrors app.backcom.io (REA: `docs/research/rea/app/`):

- the same response envelope;
- the same Google start path `/api/auth/google/start?locale=&remember=&ref=`;
- the same callback path `/api/auth/google/callback`;
- the same field names (`email`, `password`, `password_confirmation`, `first_name`, `last_name`, `remember`);
- the same page routes under `/app` (`/app/login`, `/app/register`, `/app/forgot-password`,
  `/app/auth/reset-password`, `/app/auth/verify-email`, `/app/dashboard`).

There is one deliberate difference. app.backcom.io keeps a bearer token in localStorage and exchanges a one-time `#h=`
hash through `/auth/google/exchange`. Here the session is an **HttpOnly cookie**, so no token ever reaches JavaScript
and the Google callback signs the user in directly.

## Conventions

- **Same origin only.** There are no CORS headers. Send `credentials: 'same-origin'`.
- **CSRF.** Every non-GET request must carry `Origin: <APP_ORIGIN>`, or a `Referer` on that origin when Origin is
  absent. Otherwise the server answers `403 bad_origin`. Browsers add Origin to `fetch` POSTs automatically.
- **Bodies are JSON.** Send `Content-Type: application/json`. Any other type is `415`, and malformed JSON is
  `400 badJson`. The body limit is 16 KB (`413`).
- **Envelope.** Success is `{"success":true,"message":<code|null>,"data":<object|null>}`. Failure is
  `{"success":false,"message":"<code>","data":null|{...},"errors":{"<field>":["<code>",...]}}`. The `errors` key is
  present only for field errors.
- **Rate limits** answer `429 too_many_requests` with a `Retry-After` header (seconds) and `data.retry_after`.
- **Not configured.** When Google or SMTP credentials are missing, the routes that depend on them answer `503` with
  `message` `google_not_configured` or `mail_not_configured`. Everything else keeps working.
- Every `/api` response carries `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, and HSTS on https.

## Cookies

| Cookie (https / http dev) | Content | Attributes |
|---|---|---|
| `__Host-bct_at` / `bct_at` | **access token**: `a1.<userId>.<familyId>.<issuedMs>.<expiresMs>.<persistent>` + HMAC. Verified with no DB hit (signature, expiry, and an in-memory list of families revoked in the last 15 min). | HttpOnly, Secure, SameSite=Lax, Path=/. About 15 min (`ACCESS_TOKEN_TTL_S`, default 900): Max-Age 900, or a browser-session cookie when `remember:false`. |
| `__Host-bct_rt` / `bct_rt` | **refresh token**: `<familyId>.<256-bit secret>` + HMAC. SQLite (`auth_families`) stores only its SHA-256, one row per signed-in device (token family). | HttpOnly, Secure, SameSite=Lax, Path=/. Max-Age 365 days, **sliding** (every rotation pushes it forward). With `remember:false` ("Ghi nhớ đăng nhập" off; it defaults to on) it is a browser-session cookie and the server-side expiry is 1 day (sliding). |
| `__Host-bct_sid` / `bct_sid` | v1 session (before 2026-12-02). Still accepted once: the next request migrates it to a token family (same persistence), deletes the old row and clears this cookie. | — |
| `__Host-bct_oauth` / `bct_oauth` | AES-256-GCM sealed `{state, nonce, PKCE verifier, next, remember, locale}` | HttpOnly, Secure, SameSite=Lax, Max-Age 600. Cleared by the callback. |
| `__Host-bct_dev` / `bct_dev` | random device id, used only for "new sign-in" alerts | HttpOnly, Secure, SameSite=Lax, Max-Age 400 days. |

## User object

`data.user` in `/me`, `/login` and `/verify` (JSON) has this shape. It is a subset of app.backcom.io
`/api/user/profile`.

```json
{
  "id": 12, "uid": "x1Y2z3…", "name": "Ann Tran", "email": "ann@example.com",
  "first_name": "Ann", "last_name": "Tran", "avatar": null,
  "role": "user",                  // "admin" when the verified e-mail is in ADMIN_EMAILS
  "status": "active", "locale": "vi",
  "email_verified_at": "2026-12-01T05:40:25.000Z",   // null until verified
  "email_notifications": true,
  "has_password": true, "google_linked": false,
  "created_at": "…", "updated_at": "…", "last_login_at": "…"
}
```

## Routes

### GET /api/auth/providers
Answers `200 {data:{google:boolean, password:true, register:boolean}}`. The UI uses it to hide the Google button
when Google is not configured, and to hide sign-up when mail is not configured.

### GET /api/auth/google?next=/app/dashboard[&locale=vi|en][&remember=0]
Also available as `GET /api/auth/google/start?locale=&remember=&ref=` (the app.backcom.io path; `callbackUrl` is
accepted as an alias of `next`).

The server sets the sealed OAuth cookie and answers **302** to `https://accounts.google.com/o/oauth2/v2/auth` with:

- `response_type=code`, `scope=openid email profile`, `prompt=select_account`, `access_type=online`;
- `state` and `nonce` (192-bit random values);
- `code_challenge` (S256) and `code_challenge_method=S256`;
- `hl=<locale>` when given.

`next` must be a same-origin path. Anything else (`//host`, `https://…`, backslashes, `/api/…`) becomes
`/app/dashboard`. Answers `503 google_not_configured` when Google is not set up.

### GET /api/auth/google/callback?code=&state=
This is Google's redirect target. The server:

1. checks `state` against the cookie and that the cookie is at most 10 minutes old;
2. exchanges the code with the PKCE verifier;
3. verifies the ID token: RS256 signature against Google's JWKS (cached per its Cache-Control), `iss`, `aud` (and
   `azp`), `exp`/`iat` with 60 s skew, `nonce` and `email_verified`;
4. upserts the user: by Google `sub` first, then by e-mail (linking). New Google users are created verified and get the
   welcome mail;
5. starts a new token family (any previous one of this browser is revoked) and redirects **302** to `next`. Admins
   (admin, staff, editor) always land on `/admin` (`/en/admin` for EN), except when `next` is an `/admin` deep link or
   the chart (`/vi/tools/chart…`, `/en/tools/chart…`, which requires sign-in): those are kept.

Linking to an existing **unverified** password account first removes that unproven password and its sessions. This
stops pre-registration account takeover.

On failure it answers **302** to `/app/login?error=<code>`:

| `error` | Meaning |
|---|---|
| `google_access_denied` | the user cancelled on Google |
| `google_state` | missing, expired or forged state (or the cookie was lost) |
| `google_email_unverified` | the Google account's e-mail is not verified |
| `google_failed` | token exchange or ID-token verification failed (details in the server log) |
| `account_disabled` | `users.status` is not `active` |

### POST /api/auth/register
Request: `{"name":"Ann Tran","email":"ann@example.com","password":"Secret123","password_confirmation":"Secret123","locale":"vi"}`.
Instead of `name` you may send `first_name` + `last_name`. `password_confirmation` and `locale` are optional;
`locale` defaults to Accept-Language, then `vi`.

| Status | Body |
|---|---|
| 201 | `{"success":true,"message":"verification_sent","data":{"email":"ann@example.com"}}`. The **same answer when the e-mail already exists** (no enumeration): the owner is mailed a verify link if the account is unverified, otherwise a password-reset link with a "someone tried to sign up" note. |
| 422 | `message:"validation_failed"`, `errors` codes. `name`: `required`, `invalid` (more than 80 chars or a link). `email`: `required`, `invalid`. `password`: any of `required`, `min` (8), `max` (128), `uppercase`, `lowercase`, `number` (the source's rules). `password_confirmation`: `mismatch`. |
| 429 | more than 10 registrations per IP per hour |
| 503 | `mail_not_configured` |

The verification mail links to `GET /api/auth/verify?token=…`, valid 48 h, one use. The password is stored as scrypt
(N=2^15, r=8, p=1, 16-byte salt).

### GET /api/auth/verify?token=
For browser navigation (the link in the e-mail):

- **302** `/app/login?verified=1`, or `/app/dashboard?verified=1` if that same user is already signed in;
- **302** `/app/auth/verify-email?error=invalid|expired` on failure.

The first successful verification sends the welcome mail. A token that was already used counts as success when the
user is verified, because mail scanners pre-open links. With `Accept: application/json` (and no `text/html`) the route
answers `200 {message:"email_verified", data:{user}}` or `400 {message:"invalid_token", errors:{token:["invalid"|"expired"]}}`.

### POST /api/auth/verify/resend
Request: `{"email":"…"}`. Always answers `200 {message:"verification_sent"}`. A new link is sent only to an
existing, unverified password account, at most 3 per IP+e-mail per hour. Answers `503 mail_not_configured` when mail
is not set up.

### POST /api/auth/login
Request: `{"email":"…","password":"…","remember":true}`.

| Status | Body |
|---|---|
| 200 | `{"success":true,"message":"login_ok","data":{"user":{…}}}` plus the session cookie (any previous session is rotated) |
| 401 | `{"success":false,"message":"invalid_credentials","errors":{"email":["invalid_credentials"]},"data":null}`. The same for a wrong password, an unknown e-mail or a Google-only account; the timing is equalised with a dummy scrypt. |
| 403 | `email_not_verified` (with `data:{"email":…}`; show the resend option), or `account_disabled` |
| 422 | `validation_failed` (`email`/`password`: `required`) |
| 429 | more than 10 attempts per IP+e-mail, or 50 per IP, in 15 minutes. A success resets the IP+e-mail counter. |

When the device cookie or the IP has not been seen before for this user, a **"new sign-in" alert** is e-mailed with
the time (GMT+7), device, IP and method, plus a reset-password link. The user's first ever sign-in sends no alert.
Google sign-ins follow the same rule.

### POST /api/auth/forgot
Request: `{"email":"…"}`. Always answers `200 {"success":true,"message":"reset_sent","data":null}`. The reset mail
is sent only for an existing active account, at most 3 per IP+e-mail and 20 per IP per hour (silently). The link is
`/app/auth/reset-password?token=…`, valid 60 minutes, one use. Each new link revokes the older ones. Answers
`503 mail_not_configured` when mail is not set up.

### POST /api/auth/reset
Request: `{"token":"…","password":"NewPass456","password_confirmation":"NewPass456"}`.

- **200** `{message:"password_reset"}`. The server sets the password, marks the e-mail verified, revokes every reset
  token and **signs out every session** of the user. The user then signs in again.
- **400** `{message:"invalid_token", errors:{token:["invalid"|"expired"]}}`.
- **422** `validation_failed`, with the same password codes as register.
- **429** more than 20 per IP per 15 minutes.

### GET /api/auth/me
Answers `200 {"success":true,"message":null,"data":{"user":{…}}}`, or `401 {"success":false,"message":"unauthenticated","data":null}`.

### POST /api/auth/logout
Answers `200 {message:"logged_out"}`. It revokes this browser's token family (its access and refresh tokens stop
working at once), clears the cookies, and is idempotent.

## Sessions: access + refresh tokens

- **Sign-in** (password, Google, 2FA) starts a token family and sets both cookies.
- **Every request** first checks the access cookie (no DB hit). When it has expired but the refresh cookie is valid,
  the server **refreshes transparently** on that response: the refresh token rotates (new secret, the row keeps the
  current and the previous hash) and a new access token is issued. Users who keep coming back stay signed in.
- **Rotation race:** the token rotated out less than 30 s ago still gets a new access token (no new refresh token), so
  parallel tabs and requests do not sign each other out.
- **Reuse = theft:** presenting any older refresh token of a live family revokes the whole family (both the thief and
  the real user must sign in again).
- **Revocation:** logout revokes the family; changing the password (`PUT /api/user/password`) revokes every family of
  the user and starts a new one for the current device; a password reset, a ban or an admin action revokes them all.
- **Clients** (`assets/js/auth-client.js`, `assets/js/app/api.js`, `assets/js/admin/api.js`, `assets/js/site-auth.js`)
  retry once after a `401`: one shared `POST /api/auth/refresh`, then the request again.

### POST /api/auth/refresh
Rotates the refresh token and issues a new access token. `200 {message:"refreshed", data:{user}}`, or
`401 unauthenticated` (cookies cleared) when the refresh token is missing, expired, revoked or reused. Same-origin
POST (CSRF check). 120 per IP per minute.

### GET /api/auth/check
For nginx `auth_request` (the chart pages). `204` when the cookies carry a live session, `401` otherwise; no body.
A live access token is checked with no DB hit. An expired access token with a valid refresh token also passes, but
nothing is rotated or set here (a subrequest cannot pass cookies to the browser): the page's own `/api/auth/me` call
refreshes the pair.

### GET /api/auth/gate
nginx `error_page 401` target for the chart. Reads `X-Original-URI` (set by nginx) or `?next=`, and answers
`302 /vi/app/login?callbackUrl=<that URL, query string kept>` (EN pages: `/app/login?callbackUrl=/en/tools/chart…`).
Anything that is not a same-origin path falls back to `/vi/tools/chart`.

### GET /api/auth/sessions
Signed-in devices (active token families), current first, then most recently used:
`{"sessions":[{"id","device":"Chrome · Windows","user_agent","ip","country":"VN"|null,"created_at","last_used_at","expires_at","persistent","current"}]}`.
`country` is filled only when the proxy passes `CF-IPCountry` / `X-Country-Code`.

### DELETE /api/auth/sessions/:id
"Đăng xuất thiết bị": revokes that family. `200 {data:{revoked:1, current:bool}}`; when it was the current device the
cookies are cleared too. `404` for an unknown, revoked or foreign id.

### POST /api/auth/sessions/revoke-all
"Đăng xuất tất cả": body `{"include_current":false}` revokes every other family; `true` also signs this device out.
`200 {data:{revoked:n, current:bool}}`.

### GET /api/health
Answers `200 {data:{status:"ok", version, uptime_s, google:"configured"|"not_configured", mail:"configured"|"not_configured"}}`.

### POST /api/admin/notify (admin session)
Only for a signed-in user whose verified e-mail is in `ADMIN_EMAILS`. Otherwise it answers `401 unauthenticated` or
`403 forbidden`.

```json
{ "to": "all" | "user@example.com" | 12,
  "template": "generic" | "rebate-credited" | "withdrawal-status",
  "subject": "…", "body": "Paragraph 1\n\nParagraph 2", "ctaLabel": "Open", "ctaUrl": "https://…",   // generic
  "data": { "amount": 42.1, "currency": "USD", "broker": "Exness", "period": "…", "balance": 512.4, "url": "…" },  // rebate-credited
  "data": { "amount": 100, "currency": "USDT", "status": "pending|approved|processing|completed|rejected|cancelled",
            "network": "TRC20", "address": "…", "txid": "…", "reason": "…", "url": "…" },                     // withdrawal-status
  "locale": "vi" | "en" }   // optional; default: each user's own locale
```

- `to:"all"` means every active, verified user with `email_notifications` on (capped at 2,000; Gmail's own daily
  limit applies).
- Answers **202** `{data:{queued:n}}`.
- Errors: `422 validation_failed`, `404 user_not_found`, `503 mail_not_configured`.

## E-mail templates (server/mail/templates.mjs)

Each template is rendered in VI and EN, as HTML (responsive, gold on graphite, table layout, 600 px fluid) plus text:

- `verify`
- `welcome`
- `login-alert`
- `password-reset`
- `rebate-credited`
- `withdrawal-status`
- `generic`
- `consult-lead` (admin)
- `test`

Mail goes through a durable SQLite outbox. Retries come after 30 s, 2 min, 10 min, 30 min and 2 h; SMTP 5xx (other
than an auth error) fails at once. The rebate and withdrawal mails are ready for the future wallet backend. Call
`app.mailer.send('rebate-credited', {to, locale, data})` or use `/api/admin/notify`.

## Front-end checklist for /app

- On load: `await auth.me()`. If it returns null, redirect to `/app/login?next=<current path>` (or `callbackUrl`,
  like the source).
- Login page:
  - `auth.login(email, password, {remember})`.
  - On `email_not_verified`, show "check your inbox" plus `auth.resendVerification(email)`.
  - On `invalid_credentials`, show the field error.
  - On `too_many_requests`, use `retryAfter`.
  - On `backend_unavailable`, show the chat channels.
- Google button: `auth.signInWithGoogle(next)`. Hide it when `(await auth.providers()).google` is false.
- `/app/login` reads `?error=` (the Google codes above) and `?verified=1` with `auth.readAuthRedirect()`.
- `/app/auth/verify-email` reads `?error=invalid|expired` and offers resend.
- `/app/auth/reset-password` reads `?token=` and calls `auth.resetPassword(token, pw, pw2)`. On success it sends the
  user to `/app/login`.
- Logout: `await auth.logout()`, then `location.assign('/app/login')`.
