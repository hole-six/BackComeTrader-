# API contract: home + static pages + site chrome (area home-static)

Source of truth: backcom.io, reverse-engineered with REA (docs/research/rea/home-static/LEDGER.md, endpoints.json, test-vectors.json).
backcom.io sends **no CORS headers**, so the static build cannot call its APIs from another origin. Every client below calls a
**same-origin relative URL exactly like the source** and degrades gracefully while there is no backend. The future Node server
(docs/DECISIONS.md "Dynamic site") implements these routes with the same request/response shapes; no client change is needed.

| Route | Method | Used by | Static-build behaviour today |
|---|---|---|---|
| `/api/consult` | POST | consult modal (every page, `source:"popup"`), `/vi/dang-ky-hoan-phi` + `/en/rebate-signup` (`source:"page"`), `/vi/partner` + `/en/partner` | request is sent; the static host answers 404/405 -> "failed" alert **plus the chat channels** (Zalo/Telegram/WhatsApp via `/{lang}/go/*`, EN: Telegram/WhatsApp/Email) |
| `/{lang}/go/{telegram,zalo,whatsapp}` | GET | support FAB, consult modal channels, partner success text, offline fallback | static noindex page: `<meta http-equiv=refresh>` + `location.replace()` + visible link |
| `/cdn-cgi/trace` | GET | GA4-lite geo lookup (source only) | not used (GA4-lite is not shipped in the static clone) |

Client code: `assets/js/core.js` (ConsultForm + ConsultModal, all `form[data-consult]`), `assets/js/pages/home.js` (PartnerForm).
Markup/config: `src/layout/chrome.mjs` (`consultFormHtml`, `consultConfig`, `consultChannels`, `GO_TARGETS`, `THANKS`).

## POST /api/consult

### Request

```http
POST /api/consult
Content-Type: application/json
(credentials: same-origin)
```

```json
{
  "name": "Ann",                     // trimmed, 1-80 chars, must not match /(https?:\/\/|www\.|<|>)/i
  "email": "a@b.cd",                 // trimmed, <=191, /^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[A-Za-z]{2,}$/
  "phone": "0123456",                // trimmed, /^\+?[0-9 ().-]+$/, 6-15 digits, <=32 chars
  "telegram": "@ann",                // trimmed, optional; validated after stripping ^(https?://)?(t.me|telegram.me)/ (<=64, no links) but SENT unstripped
  "exchange": "XM",                  // option value | "Sàn Khác" (value on VI and EN) | partner form: "Đối tác · <type>" / "Partner · <type>" (sliced to 64)
  "website": "",                     // honeypot, must be empty
  "locale": "vi",                    // "vi" | "en" | "ko"
  "source": "page",                  // "page" | "popup"
  "page": "/vi/dang-ky-hoan-phi",    // location.pathname
  "fillMs": 6700                     // Math.round(performance.now() - formMountTime); partner form waits until >= 2100 ms before posting
}
```

The client validates before sending (test vectors TV-CF-01..08); `exchange` is not validated client-side.

### Responses (observed on backcom.io 2026-12-01)

| Status | Body | Client action |
|---|---|---|
| 200 / 201 | any | ConsultForm: `location.assign(thanks)` -> `/vi/dang-ky-hoan-phi-giao-dich-thanh-cong` or `/en/rebate-signup-success`. PartnerForm: success panel (`role=status`, focused) |
| 400 | `{"success":false,"message":"badJson"|"badBody","data":null}` | ConsultForm: alert `errors.failed`. PartnerForm: `errInvalid` |
| 405 | (GET) | n/a |
| 422 | `{"success":false,"message":"Thông tin đăng ký chưa hợp lệ.","errors":{"email":["invalid"],"phone":["invalid"],"telegram":["invalid"],"fillMs":["too_fast"]},"data":null}` | ConsultForm: each key of `name,email,phone,telegram,exchange` -> field error (copy `errors[key]`), focus first in field order; key `fillMs` -> alert `errors.tooFast`; no mappable key -> alert `errors.failed`. PartnerForm: `errInvalid`. Message is localised by `locale` |
| 429 | (rate limited, not provoked) | ConsultForm: alert `errors.tooMany`. PartnerForm: `errTooMany` |
| other / network error | — | alert `errors.failed` / `errFailed` |

Server rules to reproduce: reject `fillMs` below the threshold (100 ms rejected, ~6.7 s accepted -> pick e.g. 1500 ms); silently
accept a non-empty honeypot without storing; rate-limit per IP; do **not** reject unknown `exchange` values (the source accepts them);
answer only same-origin (no CORS needed once the site and API share the origin).

### Offline fallback (static build, no backend)

`failed` with status 404, 405, 501, 502-504 or a network error is treated as "no backend": the alert text is followed by
`chatTitle` + the channel links of `consultChannels(lang)` (`data-offline`, `data-track-id=consult_fallback_<name>`).
The partner form does the same with its `errFailed` text. 400/429/500 keep the exact source messages without the fallback.

## /{lang}/go/{channel}

Source: HTTP 302. Targets: `telegram` -> `https://t.me/SP_BackComTrader`, `zalo` -> `https://zalo.me/0826016666`,
`whatsapp` -> `https://wa.me/qr/7RCHRXO2AWDYB1` (the same for `vi` and `en`). The server phase should answer a real 302 and drop the
static pages. `/go/facebook` (-> `https://www.facebook.com/backcomtrader.vn`) has no local page; `src/layout/redirects.mjs` rewrites it.

## Not network APIs, but state the server phase must keep compatible

| Key | Store | Shape | Rule |
|---|---|---|---|
| `bc-theme` | localStorage | `"light"`/`"dark"` | default dark, `prefers-color-scheme` ignored |
| `bc_disc_v1` | localStorage | `String(Date.now())` | disclaimer hidden for 30 days |
| `bc_consent_v1` | localStorage | `{"rev":2,"ts","analytics","marketing"}` | valid 1 year, `ts <= now+60s`; `?cookie-preview` never writes |
| `bc_riskbar_v1` | localStorage | `"1"` | risk bar closed forever |
| `bc_turbo_bar_until` | localStorage | `String(Date.now()+7d)` | turbo bar ends 2027-04-28T23:59:59Z |
| `bc_ad_src` | sessionStorage | `{"luc",utm_*,fbclid}` | attribution; rewrites go.backcom.io/exness (campaign map `exness-1111`->`44806`) and app.backcom.io links |

Analytics: consent defaults are queued into `dataLayer` (no network). Meta Pixel `1043666184690051` loads only after marketing
consent and only on non-local hosts. GA4-lite (`G-8NLTVFVY00`) is not shipped (optional per ledger HS-006).
