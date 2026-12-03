# Owner requests: master checklist (nothing may be missed)

Every request from the owner, in order. The final QA must verify each line on the LIVE site https://backcomtrader.vn.
Status: ✅ done & live · 🔄 in progress (who) · ⏳ waiting on owner

Final audit 2026-12-02 (live, after deploy of 7a4f865): `devtools/qa-owner-live.cjs` (31 pages: raw-HTML greps + rendered links)
and `devtools/qa-owner-ui.cjs` (menus, home slider, chart mobile; 19/19). 0 hits on every page for backcom.io (any case),
app./go.backcom.io, Jack Lambo, Lambo Club, 0358…, support@backcom, TM_Backcom, BackcomTradingClub, BackcomGlobal,
BackcomOfficialBot, wa.me/backcomio, x.com/backcom, "giao dịch CFD forex". Parity on the shipped tree: home 281/281,
brokers 73/73, promos 245/245, blog 53/53, chart 173/173, chart hub 77/77.

## Identity & contacts
- ✅ Brand name **BackComTrader**; main domain **backcomtrader.vn** (www + trade.wavestore.id.vn → 301, verified)
- ✅ Owners **Nam Anh (co-founder & CEO)** + **Hà Vi (co-founder)**: about page (VI + EN verified), JSON-LD founder, legal operator (terms, privacy)
- ✅ Email **backcomtrader.vn@gmail.com**, which replaces support@backcom.io everywhere (every mailto verified)
- ✅ Zalo/phone **0826016666** (0826.016.666), which replaces 0358… (tel: links, /{lang}/go/zalo → zalo.me/0826016666)
- ✅ Telegram **t.me/backcomtradervn** (/{lang}/go/telegram; blog community box and EA support link now point here too)
- ✅ WhatsApp **wa.me/qr/7RCHRXO2AWDYB1** (/{lang}/go/whatsapp)
- ✅ Facebook **facebook.com/share/1Bhr6mVALj/**, YouTube **@backcomtradervn**, TikTok **@backcomtrader.vn**; no X or Instagram (no foreign social link on any audited page)
- ✅ **NO backcom.io anywhere**: 0 on all audited pages incl. /vi/app/login, /admin, /ai/; CI scrub-dist residual 0 (text, links, app.backcom.io, go.backcom.io, alternateName, Trustpilot/Myfxbook, old testimonials, old team/channel names, old brand kit, AI-hub entity). Also removed in the audit: the old BackcomOfficialBot links, old Telegram invite groups, t.me/jacklambo, backcom.io's YouTube "Video Guide" blocks on the broker pages and backcom.io's Meta Pixel id
- ✅ LamboEA renamed **"Nam Anh EA"** (menus, footer, /lamboea pages; the MT5 file name "LamboEA_Agent" in the install steps is kept as a file identifier). The owner may want another name (ask only if they raise it)
- ⏳ Logo: keep current concept A for now; 5 "Cashback Exchange"-style concepts in docs/brand/logo-v2/ for later choice

## Brokers & partner codes
- ✅ **Only Exness, XM, Vantage** on the public site (live: home, menus, footer, broker hub, compare, tools, promos, blog widgets, AI hub; 27 hidden routes 404); app + admin aligned (99ef572; login/admin HTML clean)
- ✅ Exness rebate link **one.toexness.com/a/bc1000**, code **bc1000** (every Exness CTA on the audited pages; /{lang}/go/exness → /a/bc1000)
- ✅ IB recruitment **one.toexness.com/a/doitacsan**, code **doitacsan** (partner page VI + EN)
- ⏳ XM and Vantage links/codes: owner to send. Today every XM / Vantage CTA goes through /{lang}/go/xm and /{lang}/go/vantage (no go.backcom.io left, also in the source), which open xm.com / vantagemarkets.com WITHOUT referral. **Owner inputs:** XM partner link + code, Vantage partner link (+ "cao" tier link if different) + code, Vantage IB number. The copy chips still show the old site's codes (XM BCGLOBAL, Vantage supervip/standard) until then (docs/PARTNER-CODES.md)
- ⏳ Decide whether the menu "Trở thành đối tác" goes to /partner (current) or straight to the doitacsan link

## Copy rules
- ✅ Disclaimer says **"giao dịch CFD"**, not "forex" (VI + EN)
- ✅ Generic "Backcom" (rebate) kept only where it is the generic word (brand wording rule in brandHtml; scripts/brand/test.mjs 254/254)

## Design
- ✅ **Layout v3 "Gold Vault"** LIVE (commit 9f474bf): new home (Rebate Terminal 3 brokers, guide studio, duel comparison, timeline steps, spec-sheet "Vì sao chọn", spotlight testimonials, app section removed), v3 header/mega menus/footer
  - hero without the 10-broker tree; broker picker with 3 brokers + bc1000; new comparison; new 3-steps + tools; REMOVE the app-phone section; new "Vì sao chọn" + ecosystem; new testimonials; new mega menus; new footer
- ✅ Broker, tools, promos, blog and static templates in v3 (live; parity: home 281/281, brokers 73/73, tools 301/301, blog 53/53, library 111/111)
- ✅ Owner slogan in the home hero: "Hiểu Giao Dịch." (gold) / "Rõ Chi Phí." + "Kiến thức trading / Backcom minh bạch" (EN "Understand Your Trades." / "Know Your Costs." / "Trading knowledge / Transparent rebates") (live)
- ✅ Home lot slider works again: dragging updates the lot label, the fill and all 3 cards with the ~700 ms skew/blur count; presets 10/50/100/250/500; the gold fill ends under the thumb (scrub URL_TAIL fix + source links on /{lang}/go) (live)
- 🔄 User app /app redesigned to perfection, 3 brokers only (app-v2 workflow)
- 🔄 Admin /admin shows only the 3 brokers, polished (app-v2 backend+admin)

## Chart & library
- ✅ Chart features parity with Turtle (logged-out + logged-in REA)
- ✅ Chart hub bottom tab bar like Turtle, all 8 tabs + Khác LIVE (commit 9985ee1, 88/88 live checks). Server data jobs for Phân tích (VN/US stocks), News feed, BĐS and option-chain GEX are still to build (backend)
- ✅ Khác → BĐS has real data (2026-12-03): nightly job `bds` aggregates public Cho Tot Nhà asking prices (sale + rent) + Mogi.vn district averages (dashed); 26/34 provinces, 260 districts, 467 district×type series, Nov–Dec 2026 and growing monthly; verified live (/data/bds/* 200) and on the chart build (map, trend, province, district chart)
- ✅ Chart symbol search finds as many symbols as the reference: every Hyperliquid perp (HL:, delisted kept), Binance USDT pairs, VN stocks + indices (HOSE/HNX/UPCOM with company names), US stocks/ETFs (~2 700), CME futures, forex and macro series through our relay /api/market; chips Tất cả · Crypto · Forex · Cổ phiếu · Hàng hóa · Chỉ số · Vĩ mô and Mọi nguồn · HL · Binance · FX · VN · US · CME · Vĩ mô; rows show the exchange tag; ranking exact > prefix > contains > name ("hp" → HPOS, HPG, HHP, PHP, HPE, HPQ, MCHP, DOC). Verified with devtools/verify-chart-market.cjs (14/14, local build + live /api)
- ✅ Chart optimised for phones ("Tối ưu điện thoại cho biểu đồ chart"): landscape phones get the compact phone layout (chart 844×303 instead of 543×216), viewport-fit=cover + safe-area insets, one-row toolbar with 40 px targets and edge fades, full-screen dialogs (sticky header, 44 px close, 16 px inputs pinned above the keyboard), menus as bottom sheets, 1–4 stacked-pane picker, watchlist sheet, double-tap reset, touch-friendly drawing (bigger hit radius, relative handle drag + guide), 12 px text floor incl. hub bar and hub tabs. Audited on iPhone SE / 14 / 14 Pro Max, Galaxy S20, landscape and tablet; gestures + 4× CPU throttle 15/15; chart parity 173/173. Report: docs/research/chart-mobile/REPORT.md
- ✅ Chart hub Signal / Market Structure / News on REAL server data (LIVE 2026-12-03, commits 65aa214 + cdfdf4c): /data/hub/signals (10 perps + VN30F1M every 15 min, 324 Binance spot hourly, 300 VN + 680 US stocks daily, same engine as the page), GEX every 2 min BTC/ETH/SOL (Deribit) + every 10 min SPY/QQQ/GLD/SLV/USO (free delayed Yahoo chains) with 30-day history, positioning grid 60 s + CFTC COT, macro badge hourly (+FRED), trade/liquidation collector (Binance/Bybit/OKX/Hyperliquid; tape + CVD for all 8 Market Structure symbols, liquidations BTC/ETH/SOL, 30 days), News 119 VN + international feeds every 10 min, Nasdaq earnings 15 min, Kalshi 2 min. Served by nginx /data/ (BCT-DATA). Verified with devtools/verify-hub-data.cjs (18/18, local build + live /data). Not built: footprint history (stays live), OANDA retail book (key), HL liquidations (no public stream)
- ✅ Chart hub Phân tích + Định giá + Training/Quant on REAL data (LIVE 2026-12-03, commits 548a7d1, 0df2197, deee181): index P/E (VN-Index/VN30 VNDirect, S&P 500 P/E + CAPE Shiller, Nasdaq-100 computed from SEC EDGAR; Nikkei blocked by its site, DAX no free series), FRED macro, crypto fundamentals, US screener + stock pages from SEC EDGAR (whole catalog, ~2,450 companies, refreshed every ~5 days), VN screener + 15-year ticker pages + news + corporate-action calendar from VNDirect finfo (all ~1,500 codes, nightly ≤ 1 req/s; public data, check ToS), VN prices/tick/5y OHLC; chart Định giá tab (P/E + CAPE sub-panes); Training replays FX/XAUUSD (COMEX GC)/indices/VN/US via /api/hub/replay (5m history stored from 2026-12-03 on), Quant backtests them (e.g. RP:AAPL)
- ✅ Library reader + RSS
- ✅ Chart alerts with the tab closed + settings synced to the account (2026-12-03): Web Push (server makes its own VAPID key, node:crypto RFC 8291) + Telegram copy for linked users; price (modal + the chart's own alerts, all symbol sources), indicator (6 kinds, closed candles), signal flips, liquidation/whale (collector files), calendar ~1 h before, GEX flip, repeat until seen; hub rules drawn on the chart; Khác → Cài đặt "Đã đồng bộ với tài khoản" (watchlists, layouts, drawings, indicators, code, theme; 20 versions + restore). Local E2E 19/19 (real service worker, push decrypted, tab closed); server tests 18/18 + full suite; chart parity 173/173, hub shell 77/77
- ✅ Chart "Onchain" tab (2026-12-03): 12 daily on-chain series for BTC/ETH, each its own series (most in their own sub-pane, realized price + ×1/×2/×3 bands on the price pane): NUPL coloured by sentiment zone, MVRV, MVRV percentile (vs all history), MVRV Z-score, realized price, exchange net flow (histogram), flow pressure 7D/30D, exchange balance, active addresses, hash rate and Puell (BTC). Server job `server/integrations/hub-onchain.mjs` (every 6 h, keyless Coin Metrics Community, our own derived maths, no look-ahead) writes `/data/hub/onchain/<btc|eth>/<metric>.json` + `index.json`; the chart aligns them to D1 bars, saves flags and sub-pane heights per pane, and says "BTC/ETH only" elsewhere (`assets/js/pages/chart-onchain.js`)

## Accounts, backend, ops
- ✅ Backend live (/api), Google sign-in configured, Gmail SMTP configured (test mail 250 OK)
- ✅ Root admin **backcomtrader.vn@gmail.com** (hard-coded owner exception, verified)
- ✅ Local admin **administrator** (no Gmail): login accepts "administrator"; the owner set the password with create-admin.mjs
- ✅ Login button → our /app (never app.backcom.io); JS/CSS no-cache so deploys show immediately
- ✅ GitHub repo hole-six/BackComeTrader-; CI/CD auto-deploy working (VPS_SSH_KEY repaired in CI)
- ✅ AI comparison hub + GEO/SEO layer (subdomain name still open)

## Waiting on owner (raised 2026-12-02)
- ⏳ XM and Vantage partner links/codes (see "Brokers & partner codes"): they go in PARTNER_GO in src/config/brand.mjs
- ✅ Bot EA (Nam Anh EA) free for partners only (2026-12-03): app page /vi/app/bot-ea (EN /app/bot-ea) with the 2 ways to become a partner (approved Exness/XM/Vantage account linked in the app, or IB via doitacsan + in-app request), live checklist, and for eligible users a gold "Tham gia nhóm Telegram tải Bot EA" button (link from GET /api/user/bot-ea only); admin /admin/bot-ea approves IB requests, lists eligible customers and edits the Telegram link (default t.me/backcomtradervn); /lamboea download buttons now open the app page
- ⏳ Nam Anh EA download: the bot is downloaded in the partners' Telegram group (link editable at /admin/bot-ea). Optional: an HTTPS build link → NAM_ANH_EA_DOWNLOAD_URL at build time would turn the /lamboea buttons back into direct downloads
- ⏳ Optional: the owner's Meta Pixel id (GitHub → Actions variable META_PIXEL_ID); without it no pixel loads (the old site's pixel was removed). Own Cloudflare Turnstile key for the account checker (docs/KEYS.md)
- ⏳ Optional: BackComTrader's own tutorial videos for the broker pages (the old site's video blocks were removed)
- ✅ Stats (10K+, $8.2M+, 98.6%, 1,250+): owner said leave them as they are (2026-12-02)
- ✅ Community page: owner channels only (Telegram, Facebook, TikTok, YouTube, Zalo, WhatsApp); Lambo Club + old feed removed (live)

## Final-audit residuals (all fixed, live 2026-12-02 unless marked)
- ✅ EN community meta: "BackComTrader Community: Telegram, YouTube, TikTok"; description names Facebook, YouTube and TikTok, no X
- ✅ Header/footer: the old BackcomOfficialBot links are gone (also from the signup thank-you page, with the old group invite); the EA link stays, labelled "Nam Anh EA" → /{lang}/lamboea
- ✅ Community page section labels: "Kênh chính thức" / "Official channels" (the YouTube + TikTok section reads "Video" / "Videos")
- ✅ Blog posts about hidden brokers: the broker's partner code is out of their meta descriptions, titles, excerpts and image alt text (8 posts + blog listing); body text stays as general information
- ✅ /app and /admin: no backcom.io or old support email in the shipped pages (CI scrub residual 0); source cleanup continues in app-v2
- ✅ Chart on phones: one bottom bar only (the hub bar). The chart's own action bar (watchlist, indicators, draw, alerts, rebate) sits as a slim row under the chart toolbar (verified on the shipped build; the live chart is sign-in only, the CSS is live)
- ✅ Chart / reader slim header: menus open on click or tap only (no hover-open), close on outside click, chart click, Escape, leaving the menu, scroll or wheel; none open on load (verified live on the app-chrome reader page and on the chart build)
- ✅ Default og:image is on backcomtrader.vn; docs/KEYS.md has no backcom.io wording
- ⏳ Nam Anh EA download files: waiting on owner (see "Waiting on owner")
- ✅ Admin edits broker display data at /admin → Exchanges → gold eye (/admin/exchanges/display/:id): $/lot per account type, IB %, payout, partner code, signup + IB links, logo, order, highlight, live preview; site reads GET /api/public/brokers (live)
- ✅ administrator account is admin on the server (role=admin, verified); app redirects admins to /admin after login (commit 9e25c4a)
- ✅ Both admin accounts (administrator, backcomtrader.vn@gmail.com) always land on /admin after ANY sign-in, password or Google, from every login form (commit d6b9d1d + API redeploy)
- ✅ Chart requires sign-in (nginx auth_request → 302 to login with callbackUrl, query kept; client gate panel; login returns to the chart, admins included)
- ✅ Header shows the signed-in user (name/avatar) on every page; menu: Trang quản trị (admins), App, Biểu đồ, Trang chủ, Đăng xuất; app ↔ admin ↔ home links
- ✅ Persistent login like Facebook: access token (~15 min) + rotating refresh token (365 days, reuse detection), remember-me default on, device list + sign out devices
- ✅ Telegram bot built and deployed (REA: docs/research/rea/telegram-bot/; server/lib/telegram-bot.mjs): link via /start token from /app Settings > Telegram, /balance /rebates /accounts /withdraw /ref /support /lang /unlink, notifications (rebate, withdrawal, account links, tickets, rewards, broadcasts) with per-type opt-out, admin alerts, /admin Integrations panel (status, Đặt webhook, Gửi thử, chat ids, broadcast), setup command. /api/health shows telegram "not_configured" until the token is set
- ✅ Bot created by owner: **t.me/backcomtrader_bot** (2026-12-02)
- ⏳ Owner: revoke the token that was pasted in chat (BotFather → /mybots → API Token → Revoke), then run `sudo /opt/node24/bin/node /var/www/backcomtrader/api/telegram-setup.mjs` (token + admin chat id; docs/KEYS.md §4)
- ✅ Học viện (academy) in the app: 3 free courses (Lộ trình CFD cơ bản 20 bài with 4 tabs + quiz + Tự kiểm tra cards; Lộ trình CFD trung cấp 26 bài with A–D quiz + explanations; Các vùng tìm entry sell with the 9-layer figure switcher), progress saved per user. Routes: /vi/app/hoc-vien, /vi/app/hoc-vien/<khoá>, /vi/app/hoc-vien/<khoá>/<bài> (EN /app/hoc-vien/…); linked from the app sidebar and the site Tools menu (2026-12-02)
- ✅ Chart client-side parity with the signed-in reference (2026-12-03): SMC per the reference (inversion FVG, EQH/EQL, premium/discount, zone budget), volume profile on the visible range or per session with POC/VA, Quant strategies in the strategy slot + "📥 Từ Quant (gần nhất)", ?chart2/favtf/wlt/dd share params, reference indicator-menu tabs; row-by-row status in docs/research/rea/turtle-apps-auth/DELTA-STATUS.md
- ✅ App navigation (2026-12-03): sidebar Tổng Quan = Tổng Quan + five glowing gold items (Backcom = Hoàn Phí Sàn, Biểu đồ, Signal → chart ?tab=signal, Bot EA → /app/bot-ea, Chỉ báo → chart ?panel=indicators opens the indicator menu) + Blog + Tài liệu (library); no duplicates below (app help centre stays as "Hướng dẫn"); drawer + gold Chart tab in the phone bottom bar; same five in the public header ("Nổi bật" menu) and mobile drawer (gold tile row). "← Quay lại" on chart / blog / library for signed-in members coming from the app (history.back or the stored app page). Smooth in-app router (assets/js/app/router.js): fixed sidebar, only the content swaps, prefetch on hover/touch, gold progress bar + skeleton, back/forward, per-page cleanup of listeners/timers; View Transitions where supported.
- ✅ Thông Báo Tổng (announcement banner, 2026-12-03): Admin → Marketing → Thông Báo Tổng (/admin/announcements): title, text, optional image, button + link, who sees it, start / end (Vietnam time), priority, on/off, live desktop + phone preview, duplicate, delete. Shows as a premium card when people open the website or the app; closed once it stays closed, signed-in members are reminded once more, every edit shows it again once. No announcement is active until the owner creates one.
- ✅ Bot EA group (2026-12-03): the gold "Bot EA" sidebar item is now an expandable group (chevron, gold rail, remembered open state, auto-open on its pages, keyboard + mobile drawer, flyout on the collapsed rail) with Tặng EA (/app/bot-ea, unchanged), Thuê VPS (/app/vps: HostingViet forex VPS partner link as the main button with affiliate disclosure, suggested MT5 configurations, FAQ, "need us to install MT5 + EA?" form) and Trade quỹ (/app/trade-quy: how funded trading works, rules checklist, honest CFD risk warning, FAQ, consultation form). Both forms land in Admin → Đăng Ký Tư Vấn with a "Thuê VPS" / "Trade quỹ" badge and the request details, plus the Telegram alert and e-mail. Public header "★ Nổi bật" and mobile tiles show the three links under Bot EA. HostingViet link lives in src/config/brand.mjs VPS_PARTNER.
- ✅ Lịch kinh tế trực tiếp (2026-12-03, như vn.investing.com/economic-calendar): /vi|en/tools/economic-calendar đọc /data/econ/calendar.json do máy chủ làm mới 5 phút/lần (1 phút quanh tin tác động cao) từ Forex Factory (lịch, tác động, dự báo) + Nasdaq (số thực tế), lưu lịch sử SQLite; trang tự tải lại 60 s, đếm ngược tin kế tiếp, đánh dấu tin vừa công bố, thực tế xanh/đỏ so dự báo, 1–3 vạch tác động, cờ, chọn múi giờ (mặc định giờ VN), Hôm qua/Hôm nay/Ngày mai/Tuần này/Tuần sau/Tùy chọn, lọc tác động + đồng tiền (gồm CNY) + tìm kiếm + chỉ tác động cao, tiêu đề ngày dính, dạng thẻ trên điện thoại; cảnh báo lịch, dải vĩ mô của biểu đồ và tab Tin tức đọc cùng nguồn. Tab widget Investing.com chưa thêm (cần chủ site chấp nhận điều khoản của họ).
