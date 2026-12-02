# Owner requests: master checklist (nothing may be missed)

Every request from the owner, in order. The final QA must verify each line on the LIVE site https://backcomtrader.vn.
Status: ✅ done & live · 🔄 in progress (who) · ⏳ waiting on owner

## Identity & contacts
- ✅ Brand name **BackComTrader**; main domain **backcomtrader.vn** (www + trade.wavestore.id.vn → 301)
- ✅ Owners **Nam Anh (co-founder & CEO)** + **Hà Vi (co-founder)**: about page, JSON-LD founder, legal operator (live)
- ✅ Email **backcomtrader.vn@gmail.com**, which replaces support@backcom.io everywhere
- ✅ Zalo/phone **0826016666** (0826.016.666), which replaces 0358…
- ✅ Telegram **t.me/backcomtradervn**
- ✅ WhatsApp **wa.me/qr/7RCHRXO2AWDYB1**
- ✅ Facebook **facebook.com/share/1Bhr6mVALj/**, YouTube **@backcomtradervn**, TikTok **@backcomtrader.vn**; no X or Instagram
- ✅ **NO backcom.io anywhere** (site live = 0; CI scrub-dist safety net; app/admin text still to clean in app-v2) (text, links, app.backcom.io, go.backcom.io, alternateName, Trustpilot/Myfxbook of backcom.io, old testimonials naming Backcom.io, old team/channel names, old brand kit, AI-hub Backcom.io entity) (identity sweep)
- 🔄 LamboEA renamed "Nam Anh EA" by the sweep. The owner may want another name (ask only if they raise it)
- ⏳ Logo: keep current concept A for now; 5 "Cashback Exchange"-style concepts in docs/brand/logo-v2/ for later choice

## Brokers & partner codes
- ✅ **Only Exness, XM, Vantage** on the public site (live: home, menus, footer, broker hub, compare, tools, promos, blog widgets, AI hub; 27 hidden routes 404) · 🔄 app + admin (app-v2)
- ✅ Exness rebate link **one.toexness.com/a/bc1000**, code **bc1000**
- ✅ IB recruitment **one.toexness.com/a/doitacsan**, code **doitacsan** (partner page)
- ⏳ XM and Vantage links/codes: owner to send
- ⏳ Decide whether the menu "Trở thành đối tác" goes to /partner (current) or straight to the doitacsan link

## Copy rules
- ✅ Disclaimer says **"giao dịch CFD"**, not "forex" (VI + EN)
- 🔄 Generic "Backcom" (rebate) kept only where it is the generic word

## Design
- ✅ **Layout v3 "Gold Vault"** LIVE (commit 9f474bf): new home (Rebate Terminal 3 brokers, guide studio, duel comparison, timeline steps, spec-sheet "Vì sao chọn", spotlight testimonials, app section removed), v3 header/mega menus/footer
  - hero without the 10-broker tree; broker picker with 3 brokers + bc1000; new comparison; new 3-steps + tools; REMOVE the app-phone section; new "Vì sao chọn" + ecosystem; new testimonials; new mega menus; new footer
- ✅ Broker, tools, promos, blog and static templates in v3 (live; parity: home 281/281, brokers 73/73, tools 301/301, blog 53/53, library 111/111)
- 🔄 User app /app redesigned to perfection, 3 brokers only (app-v2 workflow)
- 🔄 Admin /admin shows only the 3 brokers, polished (app-v2 backend+admin)

## Chart & library
- ✅ Chart features parity with Turtle (logged-out + logged-in REA)
- ✅ Chart hub bottom tab bar like Turtle, all 8 tabs + Khác LIVE (commit 9985ee1, 88/88 live checks). Server data jobs for Phân tích (VN/US stocks), News feed, BĐS and option-chain GEX are still to build (backend)
- ✅ Library reader + RSS

## Accounts, backend, ops
- ✅ Backend live (/api), Google sign-in configured, Gmail SMTP configured (test mail 250 OK)
- ✅ Root admin **backcomtrader.vn@gmail.com** (hard-coded owner exception, verified)
- ✅ Local admin **administrator** (no Gmail): login accepts "administrator"; the owner set the password with create-admin.mjs
- ✅ Login button → our /app (never app.backcom.io); JS/CSS no-cache so deploys show immediately
- ✅ GitHub repo hole-six/BackComeTrader-; CI/CD auto-deploy working (VPS_SSH_KEY repaired in CI)
- ✅ AI comparison hub + GEO/SEO layer (subdomain name still open)

## Waiting on owner (raised 2026-12-02)
- ⏳ XM and Vantage signup currently open xm.com / vantagemarkets.com WITHOUT referral (go.backcom.io removed). Owner must send the XM + Vantage partner links/codes, which go in PARTNER_GO in src/config/brand.mjs
- ✅ Stats (10K+, $8.2M+, 98.6%, 1,250+): owner said leave them as they are (2026-12-02)
- ✅ Community page: owner channels only (Telegram, Facebook, TikTok, YouTube, Zalo, WhatsApp); Lambo Club + old feed removed (live)

## Final-audit residuals to fix
- EN community meta title/description still says "Telegram, YouTube & X" (src/data/en/static/meta.json)
- Header/footer still link the old BackcomOfficialBot and /vi/lamboea; decide: hide the bot link (not ours), keep the EA page under its new name
- static v3 community section labels: "Telegram" / "Mọi kênh" should read "Kênh chính thức" / "Official channels"
- A few blog posts about hidden brokers still mention that broker code in meta or alt text
- /app and /admin text: app.backcom.io + old support email (app-v2 handles; CI scrub covers the shipped output)
- Chart: on phones the Chart tab shows the chart own bottom bar above the hub bar; merge them (chart.js)
- Nam Anh EA (ex-LamboEA) pages: the EA download links were removed with download.backcom.io; the owner must provide the EA files/links, or the download buttons stay hidden
- Chart page: header dropdown menus pop open on hover right above the chart toolbar (owner complaint). They must open on click only in app chrome, close on outside click, Escape or chart interaction, and none may be open on load
- ✅ Admin edits broker display data at /admin → Exchanges → gold eye (/admin/exchanges/display/:id): $/lot per account type, IB %, payout, partner code, signup + IB links, logo, order, highlight, live preview; site reads GET /api/public/brokers (live)
- ✅ administrator account is admin on the server (role=admin, verified); app redirects admins to /admin after login (commit 9e25c4a)
- ✅ Both admin accounts (administrator, backcomtrader.vn@gmail.com) always land on /admin after ANY sign-in, password or Google, from every login form (commit d6b9d1d + API redeploy)
- ✅ Chart requires sign-in (nginx auth_request → 302 to login with callbackUrl, query kept; client gate panel; login returns to the chart, admins included)
- ✅ Header shows the signed-in user (name/avatar) on every page; menu: Trang quản trị (admins), App, Biểu đồ, Trang chủ, Đăng xuất; app ↔ admin ↔ home links
- ✅ Persistent login like Facebook: access token (~15 min) + rotating refresh token (365 days, reuse detection), remember-me default on, device list + sign out devices
