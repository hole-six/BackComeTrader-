# Partner codes inventory

Spec: docs/DECISIONS.md, "Exness partner codes" (owner, 2026-12-02) + owner message 2026-12-04 (XM / Vantage). Supported
brokers: Exness, XM and Vantage only (src/config/brokers.mjs). Single source: src/config/brand.mjs `PARTNER_GO` (the
/{lang}/go/<broker> targets) + `PARTNER_CODES` (client code, IB code, IB link); live values: the exchanges rows (Admin →
Exchanges → gold eye, GET /api/public/brokers).

| Broker | Use | Link | Code shown to users |
|---|---|---|---|
| Exness | client rebate signup ("Link backcom full 100% tự động") | https://one.toexness.com/a/bc1000 | **bc1000** |
| Exness | IB partner recruitment ("Mã tuyển đối tác IB") | https://one.toexness.com/a/doitacsan | **doitacsan** |
| Vantage | clients AND IB (one link) | https://www.vantagemarkets.com/vi/?affid=MzIzNjAxODY=&invitecode=backcomtrader | **backcomtrader** |
| XM | client signup | **TODO: XM client link: waiting for owner** (/{lang}/go/xm → https://www.xm.com/ without referral) | **BACKCOMTRADER** ("nhập mã BACKCOMTRADER khi đăng ký") |
| XM | IB partner recruitment | https://affs.click/fd5EX | **DOITACSAN** |

/{lang}/go/exness|vantage|xm are real nginx 302s (deploy/nginx-backcomtrader.vn.conf, also on the VPS) with the static
fallback pages built from PARTNER_GO. The Vantage "move my account under IB" e-mail uses IB **32360186** (the number
inside the new affid, base64 MzIzNjAxODY=).

## 2026-12-04: XM / Vantage codes (owner)

Replaced in the site sources (src/data/brokers.json broker pages + hub, src/data/{vi,en}/static/home.json, forex.json,
promos/bonus.json + meta.json + xm-lucky-draw.{vi,en}.html, ~40 posts, src/pages/app/*, server/mail/templates.mjs,
the app / admin mocks):

- XM `BCGLOBAL` → `BACKCOMTRADER` (copy chips, "mã đối tác", headings). Kept: slugs, heading ids and image file names
  that contain `bcglobal` (the screenshots still show the old code), and Gate.io's own BCGLOBAL (hidden crypto venue:
  cryptocodes page, gate-io broker data).
- XM old-site client link `https://affs.click/5fhln` → /{lang}/go/xm.
- Vantage `supervip`, `standard` (as a code) and the old-site `bcglobal` chips → `backcomtrader`; Vantage affiliate links
  (`affid=MzIzNjkzNjE=&invitecode=standard`, `affid=MzIzNjY4MTM=&invitecode=supervip`, `affid=MjMxNDk3Mjk=&invitecode=bcglobal`,
  `vigco.co/la-com-inv/vi/bcglobal`, `?affid=23149729`) → the owner's link; IB `32369361` / `32366813` → `32360186`.
  Kept: the internal rebate-tier keys `supervip` / `standard` and the two tier rates ($18 "link Backcom Cao", $10 "link
  thường"), pending the owner's confirmation of the rate for the single link.
- Live DB: server/lib/seed.mjs `applyOwnerPartnerCodes()` (every start; only rows still on BCGLOBAL / supervip / standard)
  sets ref_code, auto_link, ib_code, ib_url, adds the old values to display_aliases (broker-live.js swaps them on any
  stale static page) and makes the new code the default partner_codes row. server/db/seed/exchanges.json rebuilt.

Old values that this replaces (Exness only):

- `https://one.toexness.com/a/backcomio`, backcom.io's Exness partner link
- `https://go.backcom.io/exness[?utm_…]`, backcom.io's redirector, which ends at /a/backcomio. It is replaced by the bare
  owner link, and its utm query is dropped.
- `https://one.toexness.com/a/ytkbbzsx16`, another old-site Exness link in one post
- the Exness code `backcomio`: copy chips (`data-copy`, `data-copy-code`, `data-code`, `<code>`), "Mã giới thiệu" /
  "Referral code" text, `code` fields
- `bcglobal` shown as the code in the Exness CTA block of the two "change Exness partner" posts. That was an old-site
  copy error: BCGLOBAL is XM's code.
- backcom.io's Exness ad-campaign rewrite (`utm_campaign=exness-1111` → `?campaign=44806`) in core.js and brokers.js.
  That campaign belongs to the old partner account, so the map is now empty and the owner's link is never given a
  campaign id that is not ours.

**Numeric Exness Partner IDs:** none exist in the site data. The Exness "change partner / đổi IB" instructions (broker
page, exness-turbo promo, home broker cards, posts) work through the partner link: live chat → "Đổi đối tác" → the
form asks for the partner link, and you paste https://one.toexness.com/a/bc1000. The code to enter is bc1000. No
wording claims a numeric ID.

## Replaced (site data and code)

Counts are occurrences. link = one.toexness.com/a/backcomio|ytkbbzsx16 → /a/bc1000; go = go.backcom.io/exness… →
one.toexness.com/a/bc1000; code = `backcomio` → `bc1000`.

| File | Context | Old | New | Count |
|---|---|---|---|---|
| src/data/brokers.json | Exness broker page (vi/en): hero signup, `code`, hub table `go`/`goN`, steps ("Mã giới thiệu", "đổi đối tác" link), FAQ, JSON-LD FAQ, pre-rendered body (copy chips `data-copy`, hub `bkh-code` chip), meta description "Mã backcomio" | one.toexness.com/a/backcomio, go.backcom.io/exness?…, backcomio | one.toexness.com/a/bc1000, bc1000 | link 4, go 36, code 80 |
| src/data/vi/static/home.json | Home Exness card code chip (`code.code`/`code.url`), calculator CTA (`home_calc`), picker "+ Đăng Ký" (`home_picker`), Exness steps, `haveCodes` | same | same | link 2, go 2, code 5 |
| src/data/en/static/home.json | same (EN) | same | same | link 2, go 2, code 5 |
| src/data/vi/static/forex.json | /vi/forex Exness card: "Đăng Ký" link, "Mã Giới Thiệu" code | go.backcom.io/exness, backcomio | bc1000 link, bc1000 | go 1, code 1 |
| src/data/promos/turbo.json | /vi,/en/exness-turbo: signup, code, steps, "đổi đối tác" link | one.toexness.com/a/backcomio, backcomio | bc1000 link, bc1000 | link 4, code 8 |
| src/data/vi/static/partner.json | /vi/partner hero CTA row: **added** "Đăng Ký Đối Tác IB Exness" → doitacsan link + copy chip "Mã IB: doitacsan" | (none) | one.toexness.com/a/doitacsan, doitacsan | 1 |
| src/data/en/static/partner.json | /en/partner hero CTA row: **added** "Join As An Exness IB" + chip "IB code: doitacsan" | (none) | one.toexness.com/a/doitacsan, doitacsan | 1 |
| src/data/vi/posts/cach-chuyen-ib-doi-tac-exness-de-nhan-hoan-phi.json | change-partner post: Exness CTA block `data-code`, "Mã: bcglobal" chip, CTA links | bcglobal, go.backcom.io/exness | bc1000, bc1000 link | chip 2, go 3 |
| src/data/en/posts/how-to-transfer-exness-ib-partner-for-rebates.json | same (EN), "Code: bcglobal" | bcglobal, go.backcom.io/exness | bc1000, bc1000 link | chip 2, go 3 |
| src/data/vi/posts/so-sanh-san-exness-va-xm.json | Exness signup link "Link đăng ký Exness qua BackComTrader", Exness CTA block chip | one.toexness.com/a/ytkbbzsx16, /a/backcomio, backcomio | bc1000 link, bc1000 | link 3, go 1, code 4 |
| 26 other Exness / rebate posts (vi + en)¹ | Exness CTA blocks (`data-broker="Exness" data-code`, `<code>` chip, `data-copy-url`), inline signup links, "partner code backcomio" text | one.toexness.com/a/backcomio, go.backcom.io/exness, backcomio | bc1000 link, bc1000 | link 26, go 36, code 56 |
| 560 other posts in src/data/{vi,en}/posts | "Top sàn Forex uy tín 2026" carousel: Exness card link (plus article-end links) | go.backcom.io/exness | one.toexness.com/a/bc1000 | go 564 |
| src/data/{vi,en}/blog-index.json, src/pages/blog/_taxonomy.json | blog archive Exness ad `href` | go.backcom.io/exness?…blog_archive_ad… | bc1000 link | go 4 |
| src/pages/blog/_article.mjs | sidebar broker list (Exness row); ad slot fallback href | go.backcom.io/${slug}… for exness; go.backcom.io/exness?… | bc1000 link | 2 |
| src/pages/blog/_shared.mjs | top-brokers carousel default (TCX) Exness href | go.backcom.io/exness | bc1000 link | 1 |
| assets/js/pages/blog.js | account-checker result CTA fallback for Exness | 'https://go.backcom.io/' + broker | bc1000 link when broker = exness | 1 |
| assets/js/core.js | click tracking: go.backcom.io/exness base, Exness path check, ad-campaign map | /a/backcomio/, CAMP exness-1111→44806 | /a/bc1000/, CAMP {} | 2 |
| assets/js/pages/brokers.js | same block on broker pages | same | same | 2 |
| src/pages/brokers/index.mjs | `sponsor()`: rel="sponsored nofollow" also on one.toexness.com links | go.backcom.io only | go.backcom.io + one.toexness.com | 1 |
| src/config/brand.mjs | `referralCode`, `partnerCodes.alt` (+ `exnessIb`) | backcomio | bc1000 (+ doitacsan) | 2 |
| src/pages/system/styleguide.mjs | mono type sample | backcomio · XAUUSD | bc1000 · XAUUSD | 1 |
| .github/workflows/deploy.yml | "Brand Telegram guard" step: rewrites one.toexness.com/a/backcomio → /a/bc1000 in dist (safety net) | n/a | n/a | 1 line |

¹ backcom-1-lot-btc-exness, backcom-exness-la-gi-cach-nhan-hoan-phi-giao-dich-exness, backcom-la-gi-hoan-phi-giao-dich,
cach-dang-ky-tai-khoan-exness, danh-gia-san-exness, hoan-phi-exness-muc-hoan-cach-tinh-va-thoi-gian-nhan,
huong-dan-dang-nhap-exness-vao-mt4-mt5, khong-tim-thay-server-exness-mt5, loi-khi-mo-tai-khoan-exness-cach-xu-ly,
nap-rut-tien-exness-thoi-gian-xu-ly, nap-toi-thieu-exness-theo-loai-tai-khoan, rebate-forex-la-gi-cach-tinh-so-tien-hoan-theo-lot,
san-forex-spread-thap-chi-phi-giao-dich, spread-vang-exness-xauusd-theo-tai-khoan (vi); exness-account-opening-error-fixes,
exness-deposit-and-withdrawal-time, exness-gold-spread-by-account-type, exness-minimum-deposit-by-account-type, exness-review,
how-to-log-in-to-exness-mt4-mt5, how-to-open-an-exness-account, top-low-spread-forex-brokers-optimize-trading-costs,
what-is-backcom-exness-how-to-get-exness-rebate, what-is-backcom-forex-how-traders-get-fees-back,
what-is-backcom-rebate-5-checks, what-is-forex-rebate-how-to-calculate-cashback-per-lot (en).

Parity runners (expectations about the Exness link and code only, mapped through `exnessOwn()`, with a comment citing
DECISIONS.md): devtools/parity-home-static.cjs, devtools/parity-brokers.cjs, devtools/parity-blog.cjs.

Not changed on purpose:

- `src/data/geo/**` and the AI hub built from it (`ai/`) are legacy facts about Backcom.io. The deploy guard still
  rewrites any /a/backcomio link in dist.
- `mexc-backcomio` (MEXC code; hidden broker), `wa.me/backcomio` and `youtube.com/@backcomio` (identity sweep; deploy
  guard), `/brand/kit/backcomio-*` asset names, and blog slugs and heading ids that contain `backcomio`.
- The nav, footer and contact "Become a Partner / Trở Thành Đối Tác" links still go to /{lang}/partner, which is the
  partner/IB program page. That page now carries the doitacsan link and code.

## For the /app, /admin and server/ owners (not edited here)

- **/app connect-Exness flow:** `assets/js/app/mock/accounts.json` (Exness entries at lines ~254, ~430, ~640) has
  `"ref_code": "backcomio"` and `"auto_link"`/`"register_url": "https://go.backcom.io/exness"`. Change them to
  `ref_code: "bc1000"` and `https://one.toexness.com/a/bc1000`. The connect instructions for an existing account must
  say: change partner through Exness live chat ("Đổi đối tác" → paste https://one.toexness.com/a/bc1000) or open a new
  account via that link. Code bc1000; no numeric Partner ID.
- **Admin exchanges seed:** `server/db/seed/exchanges.json` (Exness: `ref_code`, `auto_link`, `partner_codes[0]`) still
  says backcomio / go.backcom.io/exness. It is generated from src/data/brokers.json (already updated), so rerun
  `node server/db/seed/build.mjs` from the repo root. The Exness row then becomes code `bc1000`, link
  `https://one.toexness.com/a/bc1000`. A live DB that was already seeded needs the same update in admin → exchanges.
- **Rebate import mapping (Exness CSV/XLSX, Partner area > Reports):** attribute rows to the owner's partner account
  (link code bc1000). Keep accepting the old `backcomio` rows only as history if any were imported. IB-recruitment
  sub-partners come through doitacsan and are not rebate clients.

## History: XM and Vantage before 2026-12-04 (superseded, see the top of this file)

**Status 2026-12-02:** no backcom.io link is left for XM or Vantage. Every XM / Vantage signup CTA goes through our own
redirect pages **/{lang}/go/xm** and **/{lang}/go/vantage**, which open the official broker sites WITHOUT any referral
(PARTNER_GO in src/config/brand.mjs: https://www.xm.com/ and https://www.vantagemarkets.com/). In src/data/brokers.json
the 74 XM / Vantage go.backcom.io links (xm, vantage, vantage-cao: hero, content, calculator, hub table) were replaced by
those pages; in posts, promos and home copy the CI scrub (scrubLegacy) rewrites them the same way at deploy time.

**The owner must send:** (1) the XM partner / referral link and the code to show users; (2) the Vantage partner link
(plus the higher-tier "cao" link if it differs) and code; (3) the Vantage IB number for the "move my account under IB"
copy. Then change PARTNER_GO.xm / PARTNER_GO.vantage in src/config/brand.mjs and the code chips listed below.

| Broker | Where | Current value (old site's unless marked done) |
|---|---|---|
| XM | signup links everywhere (≈664 refs) | done: `/{lang}/go/xm` (brokers.json in source; posts / promos via the CI scrub) |
| XM | code shown / copy chips (brokers.json, home.json, posts, promos/bonus.json, xm-lucky-draw) | `BCGLOBAL` |
| XM | XM Partners links in posts | `https://partners.xm.com/vn`, `/vn/paymentplans` |
| Vantage | signup links (≈676 refs, incl. vantage-cao) | done: `/{lang}/go/vantage` (brokers.json in source; posts / promos via the CI scrub) |
| Vantage | link codes / tiers | `supervip` ("link Backcom Cao"), `standard` |
| Vantage | direct affiliate link | `https://www.vantagemarkets.com/vi/?affid=MzIzNjkzNjE=&invitecode=standard` |
| Vantage | "move my account under IB …" copy text (home.json change-partner steps) | IB `32366813`, `32369361` |
| Vantage | CTA chips in 6 Vantage posts (old-site copy error) | `bcglobal` |
