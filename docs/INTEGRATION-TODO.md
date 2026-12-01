# Integration TODO (collected from the REA ledgers, 2026-12-01)

## Routes missing from docs/routes.json (found by REA home-static)
/en/refer-a-friend, /en/rebate-signup, /en/rebate-signup-success, /vi/dang-ky-hoan-phi-giao-dich-thanh-cong,
/vi/canh-bao-rui-ro, /en/risk-warning, /{vi,en}/go/{telegram,zalo,whatsapp} (302 → t.me/TM_Backcom, zalo.me/0358360365,
wa.me/backcomio), /vi/exness-turbo, /en/exness-turbo (check they exist). /vi/exchange is a 200 noindex "not available"
page and /vi/exchange/<slug> redirects 301 to EN.

## backcom.io APIs send no CORS headers. The static build needs a same-origin backend (planned dynamic phase)
- POST /api/consult (consult + partner forms). Until there is a backend, fall back to the chat channels.
- /api/account-check (Turnstile captcha, 10 s polling for up to 6 min, handles 429).
- /api/econcal (+ week.json fallback): embed a 61-day window at build time.
- /api/post-rating: show ratings read-only until there is a backend.
- Fear & greed: server-rendered from alternative.me. Snapshot it at build time (alternative.me itself may allow CORS; check).
- Turbo commission table and leaderboard (server-side, refreshed every 15 min and hourly): snapshot JSON + timestamp.
- Rates refresh every 15 min on the source. Snapshot dated 2026-12-01.
Design for the dynamic phase: one `src/api/` layer whose function signatures can later be served by Node (Hono).

## Source defects to decide (do not copy silently)
- The xm-lucky-draw video lightbox never loads (iframe stays about:blank).
- The okx-bot CTA href is "#".
- The blog search index stops around 2026-10-02. Recommendation: index all posts.

## Chart data
XAUUSD on Turtle comes from a private OANDA relay. No free browser-callable forex feed exists. Options: PAXG proxy, the
Hyperliquid xyz:GOLD builder asset, or our own relay in the dynamic phase.

## Library
Turtle's reading hub has no reader controls (TOC, progress, fonts, bookmarks). Our /library reader features are a
BackCom extension, which is fine. Turtle's "Book" entries link to an external store.

## Test vectors for automated logic parity
docs/research/rea/<area>/test-vectors.json (tools: 142 vectors). The QA/REA-audit phase must run them against dist/.
