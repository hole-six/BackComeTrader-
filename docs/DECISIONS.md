# Decisions and roadmap

## Decided (2026-12-01)
- **Source of truth for content and logic:** backcom.io, which the user owns. It is cloned 1:1 (VI + EN), following the
  ai-website-cloner method. Its logic is reverse-engineered with REA (see docs/REA.md).
- **Utilities:** a chart app (`/tools/chart`) and a reading hub (`/library`), modelled on app.turtletrading.vn's
  behaviour and rebuilt from scratch under the BackCom brand.
- **Order (user clarification 2026-12-01):** first finish the FULL 1:1 clone of backcom.io's UI. The re-skin then KEEPS
  backcom.io's own layout, components, spacing, typography and motion, which the user likes, and only shifts the colour
  tone to the yellow family taken from DESIGN.md. The user finds the Binance sample itself not beautiful, so it is a
  colour reference only, not a layout/component reference. Token names stay identical, so the re-skin is a token swap
  plus a fix-up of hard-coded colours, gradients, glows and images that assume lime/mint.
- **New visual identity (after the clone):** a yellow brand on a deep near-black canvas, based on `DESIGN.md`
  (`npx getdesign@latest add binance`) and used as design-system inspiration only. We use our own logo, our own name and
  fonts that support Vietnamese (BinanceNova/BinancePlex are proprietary, so they are not used). The site must not
  be mistakable for Binance.
- **Icons:** keep the broker and exchange logos. A new yellow icon set for BackCom's own UI will be generated with an
  image AI (Muse) from the prompts in `docs/brand/ICON-PROMPTS.md`. SVG placeholders are used until those images exist.
- **GEO/SEO:** an AI-readable layer of factual Markdown + JSON + HTML Q&A and comparisons (thousands of questions,
  generated from a sourced facts dataset), plus llms.txt / llms-full.txt and JSON-LD.
  - Answers are computed from data that carries a source URL and a check date.
  - Claims about competitors are sourced, and anything we cannot verify is shown as "unknown".
  - There are no invented rankings, reviews or superlatives. Where BackCom is better on a measurable criterion, the
    answer says so with the numbers.

- **Brand name (user, 2026-12-01): BackComTrader.** The logo wordmark and site name become "BackComTrader", using
  logo concept A (Return Loop). backcom.io stays the content source; the user will buy the new domain later.
- **Data conflicts in source copy:** compute the partner count from data (19 = 10 brokers + 9 exchanges). Use the EN
  term for the Exness partner tier on EN pages and the VI term on VI pages, but present them as one tier (resolved by me
  with the user's go-ahead).
- **Self-scored ratings (4.8/5 Review/Rating JSON-LD):** remove them and replace with a factual rebate offer.
- **Icons (DONE 2026-12-01, binding for the re-skin):** the full-site 3D gold icon/illustration set was generated with
  Muse (muse.ai): 50 icons + 17 scenes, all in `assets/img/icons3d/` (transparent WebP; scenes also come as `-dark`).
  The slot mapping is in `docs/brand/muse/MAPPING.md`. The re-skin MUST use these images in every feature-size
  icon/illustration slot (eco cards, users/handshake/trophy spots, steps, category tiles, tool cards, mega-menu feature
  icons, heroes, empty states, blog cover plate, promo plate). Use them instead of hue-shifting the lime renders.
  Hue-shift only lime rasters that have no Muse equivalent (e.g. screenshots and article images that contain lime UI).

- **Brand wording rule (decided by me):** "Backcom" is also the generic VI/EN word for a rebate. BackComTrader
  replaces only references to the company, site or product ("Backcom.io", Backcom App/Bot/Score, site title suffix,
  JSON-LD Organization with alternateName "Backcom.io"). Generic uses ("Nhận Backcom 100%", "Backcom Exness") stay.
- **Ratings:** visible self-scored stars and scores are removed from broker/exchange UI and replaced with sourced facts.
  Real reader votes on articles stay, labelled as reader votes.
- **Raster artwork with the old wordmark:** regenerate covers and banners from HTML templates (Muse cover/promo plates
  plus the real title) and re-shoot tool screenshots from our own pages.

- **App (app.backcom.io → /app), user rule 2026-12-01: "giống 100% trước, sau đó chỉnh cho hoàn hảo".** The app UI must
  first be proven 100% identical to the source: layout, spacing, type, components, states and motion. It must also
  carry a source-skin switch (`?skin=source`) that loads app.backcom.io's original colour tokens, so it can be
  pixel-compared side by side with the REA screenshots. Only after parity passes does the gold BackComTrader skin
  become the default, followed by a design-perfection pass (alignment, spacing rhythm, contrast, motion, empty
  states, mobile ergonomics) that must not break the parity of layout or behaviour.

- **Telegram:** use **https://t.me/SP_BackComTrader** for support (owner, 2026-12-04) and
  **https://t.me/backcomtrader16666** for the public community group. Account linking and alerts use the bot configured on the server.
- **Production:** https://trade.wavestore.id.vn on VPS 14.225.255.110 (nginx static, Let's Encrypt). Deploy with
  `bash deploy/deploy.sh`.

- **Backend v1 (owner, 2026-12-01): Gmail sign-in and email notifications are set up now; the owner supplies the
  credentials later.**
  - **Runtime:** `server/` is a small Node 24 API (node:http, node:sqlite, node:crypto; the only dependency is nodemailer).
    It runs on the VPS as the systemd service `backcomtrader-api` on 127.0.0.1:4700. Nginx proxies same-origin `/api/` to
    it, replacing the 501 stub.
  - **Auth (same flow shape as app.backcom.io):**
    - Google OAuth 2.0 authorization code + PKCE: `/api/auth/google` → Google → `/api/auth/google/callback`.
    - Email/password register, login, verify and forgot/reset.
    - Session in an HttpOnly, Secure, SameSite=Lax signed cookie.
    - Endpoints: `/api/auth/me` and `/api/auth/logout`.
    - The /app front-end must call these. Contract: `src/api/auth.md`.
  - **Email:** Gmail SMTP (smtp.gmail.com:465) with a Google **App Password** for transactional mail: verify, welcome,
    login alert, password reset, rebate credited and withdrawal status. Templates are branded gold BackComTrader.
  - **Secrets:** they live only in `/etc/backcomtrader/api.env` on the server (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET,
    SMTP_USER, SMTP_APP_PASSWORD, SESSION_SECRET, …). Never in git. `.env.example` documents them, and
    `node server/setup.mjs` writes the file interactively, so the owner pastes the app password there themselves.

- **Admin panel (owner, 2026-12-01):** a full /admin panel alongside /app.
  - Same rule as the app: 100% identical to app.backcom.io's admin first (reverse-engineered statically from its
    shipped bundles), then re-toned gold and polished as the most refined UI on the site.
  - Backend: the full user + admin APIs in server/ (node:sqlite; double-entry money with integer cents; audit log).
  - The API runs on its own Node 24 at /opt/node24, because the VPS system Node 18 belongs to other sites.
  - Every credential only the owner can obtain is listed with step-by-step instructions in docs/KEYS.md.
- **Single admin account.** The active verified account selected by `ROOT_ADMIN_EMAIL` has admin and root access
  (see `server/lib/roles.mjs`). Production uses `backcomtrader.vn@gmail.com`.
  The username `administrator` remains available for the legacy customer-app login at
  `administrator@local.invalid`. The legacy account has the user role and the reserved address receives no email.

- **Main domain (owner, 2026-12-02): https://backcomtrader.vn.**
  - www.backcomtrader.vn and trade.wavestore.id.vn redirect 301 to it.
  - ORIGIN in src/lib/seo.mjs, BRAND.domain, canonicals, sitemaps, the backend APP_ORIGIN, the Google OAuth origins
    and redirect URI, and CI SITE_URL all use backcomtrader.vn.
  - backcom.io stays the legacy source site.
- **Chart hub bottom bar (owner, 2026-12-02):** the bottom tab bar on /tools/chart must match app.turtletrading.vn's
  layout. It is a full-width bar under the chart: Chart · Signal · Market Structure · Phân tích · News · Training ·
  Quant · "··· Khác" (popover: BĐS, Wiki, Blog, Bật thông báo, Cài đặt).
  - Tabs: evenly spaced, icon + label; the active tab has a filled pill and an accent top line.
  - It is restyled to BackComTrader gold, and is prettier, not different.
  - It must work on every device: desktop shows full labels; tablet compacts the spacing; mobile becomes a
    bottom-anchored bar that scrolls horizontally (or shows icons over short labels) with safe-area insets and
    44px touch targets.

- **Supported brokers (owner, 2026-12-02, temporary): only Exness, XM and Vantage.**
  - Every BackComTrader offering surface lists only these 3: home, nav and mega menus, footer, broker hub, compare
    page, calculators, signup and consult forms, promos, tools, /app connect flows, admin seeds, the AI hub's
    BackComTrader entity (supported_brokers) and JSON-LD.
  - All other forex brokers and every crypto exchange are hidden: no links to them, their pages are not built, and
    they are removed from sitemaps and llms.
  - General information articles (blog posts that mention other brokers) may stay, but any widget or CTA in them
    that offers BackComTrader rebates for a hidden broker must be removed or limited to the 3.
  - Implement this with ONE switch, `src/config/brokers.mjs` → `SUPPORTED = ['exness','xm','vantage']`, so it is
    reversible.
- **Socials (owner, 2026-12-04):**
  - Facebook https://www.facebook.com/backcomtrader.vn
  - YouTube https://www.youtube.com/@backcomtradervn
  - Telegram https://t.me/SP_BackComTrader
  - TikTok https://www.tiktok.com/@backcomtrader.vn
  - X https://x.com/backcomtradervn
  - Email: backcomtrader.vn@gmail.com, replacing support@backcom.io everywhere. It is also the intended Gmail SMTP_USER for notifications (owner supplies the App Password via server/setup.mjs) and an ADMIN_EMAILS entry.
  - Zalo / phone (owner, Nam Anh): 0826016666 (zalo.me/0826016666, shown as 0826.016.666), replacing 0358360365 everywhere incl. /{lang}/go/zalo
  - WhatsApp (owner as contact) https://wa.me/qr/7RCHRXO2AWDYB1, replacing wa.me/backcomio everywhere incl. /{lang}/go/whatsapp
  - These replace the old Backcom social links in the footer, the community/contact pages, the support FAB where
    relevant, and the Organization sameAs.

- **Layout redesign v3 (owner, 2026-12-02), supersedes "refine, don't redesign" for page LAYOUTS.** The owner says the
  site still looks the same as backcom.io. Pages need clearly different layouts and composition, above all the FIRST
  SCREEN (hero). Spec: docs/brand/LAYOUT-V3.md.
  - Kept: functions and behaviour, data, the gold BackComTrader tokens, the Muse icons and the copy facts.
  - Changed: composition, section order, grids, component shapes, header and footer structure.
  - The "home polish v3" step of the chart-hub workflow must NOT touch the homepage once the v3 home exists. It only
    adds hub links to it.

- **Owners (owner, 2026-12-02):** BackComTrader is owned by **Anh Nam Anh** and **Chị Hà Vi** (EN: Nam Anh and Hà Vi,
  co-founders and owners).
  - Replace the old backcom.io founder persona "Jack Lambo (CEO & Founder)" wherever it presents the company's
    founder or owner: about page team, Organization JSON-LD founder, author/editorial profile, legal operator
    wording.
  - Nam Anh = co-founder & CEO; Hà Vi = co-founder.
  - Do not invent bios, photos or credentials. Use initials avatars or brand art and neutral role lines.
  - The old blog writer profiles (Datji, Bermouth) may stay as contributors.
- **Identity sweep (owner: "chỗ nào chưa sửa thì sửa đi cả"):** every visible leftover of the old site's identity
  must be replaced with BackComTrader's:
  - old domains and app links (app.backcom.io → /app, www.backcom.io), old contact or social handles, old team names;
  - "Backcom.io Trading Club"-style channel names that are not ours;
  - brand-asset downloads that ship the old logo;
  - the media kit.
  - Facts in src/data/geo about Backcom.io stay factual.

- **Exness partner codes (owner, 2026-12-02):**
  - Rebate signup ("Link backcom full 100% tự động"): https://one.toexness.com/a/bc1000. Partner code shown to users:
    **bc1000**. It replaces one.toexness.com/a/backcomio and every Exness partner code or ID of the old site in
    signup CTAs, calculators, broker page, guides and "change partner" instructions, blog CTAs, the app connect flow
    and admin seeds.
  - IB partner recruitment ("Mã tuyển đối tác IB"): https://one.toexness.com/a/doitacsan, code **doitacsan**. Used on
    the partner/IB program page and the "become a partner" CTAs.
  - XM and Vantage codes and links are still the old site's until the owner sends ours. Track them in
    docs/PARTNER-CODES.md as "pending owner".

- **Chart hub work PAUSED (owner, 2026-12-02).** Status when paused:
  - Done: the REA of all Turtle hub tabs; the hub shell with the bottom tab bar; the Phân tích, News and BĐS
    modules; the Training and Quant modules.
  - Interrupted: the Signal + Market Structure modules and the Khác (Wiki / settings / notifications) modules.
  - Resume later with Workflow resumeFromRunId wf_1f8ed95d-a9d. Drop its "home polish v3" step, because layout-v3
    owns the homepage.
  - Until it resumes, unfinished tabs must show the shell's placeholder, not a broken module.

- **NO backcom.io anywhere (owner, 2026-12-02), supersedes every earlier "keep backcom.io where factual / legacy"
  rule.** The public site, the app, the admin and the AI hub must contain nothing that refers to backcom.io or its
  identity. Everything must relate only to BackComTrader and its owners.
  - Remove "Backcom.io" and "backcom.io" text, links (backcom.io, app.backcom.io, go.backcom.io), alternateName
    "Backcom.io" in JSON-LD, and the "Backcom.io wallet / rebate table" wording.
  - Remove backcom.io's Trustpilot and Myfxbook review links, testimonials that name Backcom, old team, channel and
    community names, and the old brand-kit files.
  - AI hub: delete the Backcom.io entity facts and every Q&A or comparison that mentions Backcom.io. BackComTrader's
    own entity uses only owner-confirmed facts (3 brokers, contacts, owners).
  - The generic word "Backcom" (meaning rebate) may stay in VI copy where it is the generic term.
  - Source research files under docs/research are internal and not shipped, so they may keep their references.

- **Accounts across the site (owner, 2026-12-02):**
  - **Access levels (updated 2026-12-06).** The Chart tab, gold prices, library, public tools and comparisons, and app
    installation guide are public. An approved broker account or approved IB registration unlocks Signal, Academy,
    the EA and indicator downloads, and the VPS and funded-trading app pages. Published partner training videos require
    an approved IB registration. Site administrators can verify resource and training access.
  - **Customer referral rewards.** New rewards require the referrer to have recorded trading volume on an approved
    account. Eligible volume comes from the referred customer's approved accounts at supported venues.
  - **Admins and the chart:** admins still land on /admin after any sign-in, except that an /admin deep link or a chart
    callback is honoured (the chart's login round-trip must come back to the chart).
  - **The header shows the signed-in user** (avatar initials + name) on every public page, the drawer, the bottom sheet
    and the chart's slim header, with Trang quản trị (admin/staff/editor), BackComTrader App, Biểu đồ, Trang chủ and
    Đăng xuất. /app and /admin link to each other and to Trang chủ.
  - **Login persists like Facebook:** ~15-min signed access cookie + 365-day rotating refresh cookie stored hashed as a
    token family; reuse revokes the family; logout revokes the family; a password change revokes all families.
    "Ghi nhớ đăng nhập" defaults to on. Settings > Security lists the signed-in devices. Details: docs/BACKEND.md.

- **Chart market data sources (2026-12-02):** the chart symbol universe adds our own relay `/api/market/*`
  (server/routes/market.mjs, public GET, no keys): VN stocks and indices from VNDirect's dchart history API
  (`dchart-api.vndirect.com.vn`, VPS `histdatafeed.vps.com.vn` as fallback; 1/5/15/30/60 min + daily), and US stocks/ETFs,
  CME futures (front month), forex and macro series (DXY, US yields, VIX, world indices) from the Yahoo Finance chart API
  fetched server-side (no CORS in the browser; Stooq is behind a JS challenge). Hyperliquid main-dex perps come straight
  from `api.hyperliquid.xyz` in the browser. The VN/US lists are generated by scripts/market/build-catalog.mjs
  (VNDirect finfo + Nasdaq screener, market cap ≥ US$1 B + curated ETFs) and committed. The relay only serves catalog
  symbols, caches in memory + SQLite, polls instead of streaming (client refresh ~20 s intraday) and answers 502 JSON when
  the upstreams fail. ECB daily rates are retired: AUDUSD, USDCAD, USDCHF, NZDUSD and EURJPY now chart intraday through the
  relay under the same ids. Gaps: XAUUSD/XAGUSD spot stay on Hyperliquid (Yahoo has no spot metals); cocoa (FUT:CC) has
  daily bars only; Yahoo keeps 1-minute bars for 30 days and 5–30-minute bars for 60 days.

- **Academy / Học viện (owner, 2026-12-02):** the owner's three free CFD courses (captured from their own
  lab.tradingmientrung.com/app/hoc-tap; owner confirmed the rights) live inside the signed-in app at /vi/app/hoc-vien
  (EN /app/hoc-vien, same Vietnamese content with English chrome and a "This course is in Vietnamese" notice), noindex
  like all of /app; logged-out visitors get the app's login redirect. Content is committed data (src/data/academy/*.json)
  made once by scripts/academy/build-data.mjs: sanitised to semantic HTML, old brand -> BackComTrader, no link to the old
  site, the old site's Exness signup line -> our /{lang}/go/exness, watermark/app chrome dropped. The capture (raw/) stays
  gitignored. The lesson images carried a baked-in "Tradingmientrung / lab.tradingmientrung.com" watermark: removed by
  scripts/academy/dewatermark.cjs (alpha-blend inversion of the measured stamp + fill pass; the two dark text cards are
  redrawn); a few narrow images keep faint fragments, clean originals from the owner's CMS would replace them. Course 1
  "Kiểm tra nhanh" had no answer key in the capture: the key was written from each lesson's own text and "Tự kiểm tra"
  answers (C1_KEYS in build-data.mjs). Progress (completed lessons, quiz answers) is localStorage only, per user id
  ("bct_academy_v1:<id>"); no server change. The sidebar "Học Viện" item now points here (the older demo /app/academy
  pages are still built but no longer linked); the public Tools menu, drawer and footer link to it.
- **Chart hub BĐS data (owner wants every tab populated, 2026-12-03):** Khác → BĐS runs on public keyless sources
  instead of a licence. Main: the Cho Tot Nhà public listing JSON (gateway.chotot.com/v1/public/ad-listing, the API behind
  nha.chotot.com), sale + rent, land / house / apartment, per old province; second (dashed line on the district chart):
  Mogi.vn's district price reference (/MarketPrice/GetHousePriceSummary_ByDistrict). **Public data, check ToS:** neither
  site grants a licence; we read only what any visitor's browser reads, identify ourselves (BackComTrader User-Agent), pace
  ≤ 1 request/s with bounded pages per night, and publish ONLY aggregates (median, P10–P90, count per district × type ×
  month). No listing text, photos, names, phones, addresses or ids leave the server; the per-listing rows used to
  de-duplicate a month live in a private SQLite file (/var/lib/backcomtrader/bds.db) and are pruned after 2 months. If
  either portal objects, set BDS_CRAWL=off (files keep the stored aggregates) and switch to a licensed export.
  History: the source has none, so series start from the active stock at the first crawl (from the previous month, by
  last posting month) and grow monthly; growth %/yr and the verdict stay empty until a series spans 6 months. Districts
  are the pre-7/2025 ones (that is how listings are filed), grouped under the 34 provinces of the tile map. Province and
  district text is generated by our code from the numbers (no copied text, no AI). batdongsan.com.vn and nhatot price
  pages answer 403 from the VPS and were not used.

- **Chart hub Analysis data + Training/Quant feed (2026-12-03):** every `/data/analysis/*` file and `/api/hub/replay/*` is
  built by our server jobs (`server/lib/hubdata/`), keyless:
  - VN fundamentals (vn-stocks, vn/<SYM>: 15-year statements, ratios, DCF inputs), ticker news (vn-news) and the
    corporate-action calendar (news/vn-events) come from **VNDirect finfo** (`api-finfo.vndirect.com.vn/v4`): a public,
    keyless, **unofficial** API of the same family as our chart relay. **Public data, check ToS.** We take raw statements,
    share counts and event fields only; every ratio, the DCF/intrinsic value, the profile sentence and event notes are
    our own; the company summary text is never read; news = titles + links (previews only for issuers' own
    disclosures). One shared pacer ≤ 1 request/s, nightly incremental batch (each symbol refreshed ≤ every 7 days). A
    licensed feed (FiinGroup / Vietstock / SSI) can replace it behind the same JSON contract if VNDirect objects.
  - VN prices / tick / 5-year OHLC: VNDirect finfo bulk stock_prices + dchart via our relay (same caveat).
  - US stocks: SEC EDGAR companyfacts for every catalog stock (public, the SEC asks only for an identifying User-Agent and
    ≤ 10 req/s; we use ≤ 4.5), prices from Nasdaq's public screener / our relay. Moat stays "—" (no AI text).
  - Index P/E: VNDirect finfo (VN-Index, VN30), Shiller's public dataset via its CSV mirror (S&P 500 P/E, CAPE), Nasdaq-100
    computed by us from EDGAR + prices (labelled proxy: current constituents). Nikkei omitted (its site answers 403 to the
    VPS); DAX omitted (no free series). Macro: FRED CSV. Crypto: DefiLlama + CoinGecko, the page's own formulas.
  - Training/Quant replay: Yahoo Finance + VNDirect through our relay (public, unofficial; same caveat as the chart). Their
    5m history is only 60–90 days deep, so we store it monthly from 2026-12-03 on; XAUUSD = COMEX gold futures (spot needs
    a licensed feed). Dukascopy's deep FX/gold history was not used (redistribution licence unclear).

- **Bot EA partner rule (owner 2026-12-03):** the Bot EA (Nam Anh EA, MT5) is free, but only for partners. A customer is
  eligible when EITHER (a) at least one Exness / XM / Vantage account linked in the app is **approved** by an admin
  (user_forex_exchanges / user_exchanges status `approved`, i.e. opened under our partner link / code), OR (b) their IB
  registration under our recruitment link (Exness `doitacsan`, https://one.toexness.com/a/doitacsan) was approved by an
  admin (request sent from the app's Bot EA page; table `bot_ea_ib_requests`, only the newest request counts; admin can
  revoke). Eligible users get the Telegram group link where the bot is downloaded: an admin setting (`bot_ea`.telegram_url,
  default https://t.me/backcomtradervn, /admin/bot-ea) served ONLY by the signed-in GET /api/user/bot-ea to eligible
  users, never in static HTML/JS. Code: server/routes/bot-ea.mjs, src/pages/app/bot-ea.mjs, assets/js/app/bot-ea.js,
  assets/js/admin/screens/botea.js; tests server/test/bot-ea.test.mjs. Public /lamboea download CTAs open /{vi/}app/bot-ea.

- **Bot EA activation (owner 2026-12-17):** the two bots (Super Profit, Nam Anh One Click, `.ex5`, MT5 only) check a Google
  Sheet of MT5 account numbers by themselves and cannot be changed by us, so activation stays a manual sheet edit. An
  ELIGIBLE user (rule above) sends one MT5 account number on /{vi/}app/bot-ea (platform fixed MT5, must tick "cannot change
  or withdraw it myself"); table `bot_ea_activations` (pending / active / rejected, one live request per account, newest per
  user counts). The admin opens /admin/bot-ea (tab "Kích hoạt EA", default), copies the number into the sheet, then presses ✓
  ("Đã thêm vào trang tính?" confirm) which marks it active and notifies the user; ✗ rejects or revokes with a reason (remove the
  number from the sheet by hand). The sheet link is an admin setting (`bot_ea`.sheet_url, https://docs.google.com/spreadsheets
  only), shown to admins only. No automatic write to the sheet. Code: server/routes/bot-ea.mjs, src/pages/app/bot-ea.mjs,
  assets/js/app/bot-ea.js, assets/js/admin/screens/botea.js; test "activation" in server/test/bot-ea.test.mjs.

- **Market Structure data and layout (owner 2026-12-24, free sources only):** ETF option chains stay on Yahoo (free, delayed) but its implied volatility is never used: without live quotes it holds placeholders. server/lib/option-iv.mjs solves IV from bid/ask or last trades; a chain far from the listed index (VIX, VXN, GVZ, VXSLV, OVX), too thin or missing open interest is refused and the last good one stays. ATM IV = expiry closest to 30 days. 1σ = one session (252 days for ETFs, 365 for crypto). ETF price → market price uses the server ratio only, never one per timeframe. Max pain pools all expiries unless one is picked. GEX history of ETFs before chain_v 3 is not shown. The page has Basic and Advanced modes (Advanced is the default), one "Ask" button instead of the floating chat buttons, and no announcement pop-ups on the chart page.
- **Inactive customers (owner + team 2026-12-24):** a customer who opens an account under us for the perks and then stops
  trading is handled BY HAND, never automatically. Admin → Bot EA → tab "Không giao dịch" lists customers with an approved
  broker account and no trades for ≥ 30 / 60 / 90 days (last trading day from affiliate_data: Exness API daily, XM / Vantage
  from imported reports; lots shown to admins only). The admin sends reminder e-mails (2–3 times agreed, at most one a
  day, no lots or amounts in them), then presses "Tạm khoá": the Bot EA, indicators, resources and Partner Training close
  (eligibility false, table `ecosystem_holds`); the app account and rebates keep working. The internal note is never shown
  to the customer. The customer's Bot EA page explains the pause and has "Tôi đã giao dịch lại" (optional MT4/MT5 number,
  once a day) which alerts the admins; the admin checks the new trades and presses "Mở lại". Remove / re-add the MT5 number
  in the activation sheet by hand. Code: server/routes/bot-ea.mjs (/api/admin/bot-ea/inactive,
  /api/admin/users/:id/ecosystem/remind|pause|resume, /api/user/bot-ea/resume-request), assets/js/admin/hold.js.

- **Bot EA files on the web (owner 2026-12-21):** the two bots (EA Super Profit `EASP0826016666.ex5`, EA Nam Anh One Click `NamAnh_One_Click.ex5`) are partners-only items of the indicator library (tag "Bot EA", slugs `bot-ea-super-profit`, `bot-ea-one-click`): same signed download, versions and admin upload as the indicators, same partner rule as the Bot EA page. Seeds in server/lib/bot-ea-seed.mjs (binaries are not in git: copy to UPLOAD_DIR/indicators/seed/<name> on the VPS, size + SHA-256 must match). The Super Profit guide is the owner's docx (v3.62) as Markdown (tables as lists); One Click has install steps only. For a partners-only item the public API and the app answer to non-partners without guide / steps / FAQ, and the item is never prerendered. The Bot EA page shows a download section to eligible users; the Telegram group stays for questions.

- **Customer referral hidden (owner 2026-12-21):** "giới thiệu khách" / referral code is gone from the app UI: menu item, /referral (now a redirect to the dashboard), dashboard shortcut, banner and "next step", the code card in Settings, and the visible code field on sign-up (a hidden field still takes ?ref= / ?referral_code=). The API, stored codes and the personal XM / Vantage links stay on the server, so it can be switched back on. Customers also see no refund amounts on the broker check, the CFD accounts page or the dashboard broker cards: they only check whether their account is under our link.

- **Referral also closed on the public site (owner 2026-12-21):** the footer link "Chương Trình Giới Thiệu" is gone in all 28 languages, /vi/chuong-trinh-gioi-thieu and /en/refer-a-friend (and the other languages) are noindex redirect stubs to the partner page, and the "referral vs partner" block of the partner page is removed. The CFD accounts page (/app/rebates/forex) no longer lists lots, volume or refund amounts (only the connection state); the per-account detail page is unchanged.

- **Adding Bot EAs without a developer (owner 2026-12-21):** a bot is a library item of type "Bot EA": Admin → Chỉ Báo & Bot EA → Thêm → Loại = Bot EA (adds the tag "Bot EA", visibility "Partner label", EA install-step template), upload the .ex5, then "Sửa chi tiết" for the guide (Markdown editor, or "Nhập từ file Word (.docx)" which converts a Word guide: assets/js/admin/docx-md.js, tables become lists, pictures are not imported). The Bot EA page lists every item tagged "Bot EA" for eligible partners (assets/js/app/bot-ea.js), so a new bot shows up by itself; new versions go through "Thay file". The two seeded bots (server/lib/bot-ea-seed.mjs) are ordinary items from then on.

- **Announcement banner (owner 2026-12-03):** one admin-written programme / promotion notice ("Thông Báo Tổng",
  /admin/announcements, permission campaigns.write, audit-logged) shown as a centred card (phone: bottom sheet) over a
  blurred backdrop when people open the site or the app, only between its start and end (Vietnam time in the admin,
  epoch ms in the DB, window [starts_at, ends_at)). Several may run: the highest priority wins per audience
  (all / visitors / users). Public GET /api/public/announcement?for=visitor|user (cached 60 s). **Frequency changed 2026-12-22 (owner):** it shows on every visit, once on the public site and once
  inside the app; closing is remembered only for that visit (sessionStorage `bc_ann_visit:site|app`), never for good, so it
  comes back on the next visit for everyone (signed in or not). Edits and on/off behave as before. Body = plain text with only **bold**, [text](url) and line breaks; links / CTA https:// or
  site-relative only; image = own upload (jpg/png/webp <= 2 MB, /api/storage-file/announcements/…). Never on /admin or
  the sign-in pages; waits for the cookie bar, the risk disclaimer and any open modal (chart sign-in gate). Table created at
  startup (no migration number). Code: server/routes/announcements.mjs, assets/js/announce.js, assets/css/announce.css,
  assets/js/admin/screens/announce.js; tests server/test/announcements.test.mjs.

- **Economic calendar: live sources (owner request 2026-12-03, reference vn.investing.com/economic-calendar):** the page and every
  calendar consumer now read live files that `server/integrations/hub-econ.mjs` writes to /data/econ/ every 5 min (1 min within
  ±15 min of a high-impact release still waiting for its actual). Sources, all public and keyless, server-side only:
  (1) FairEconomy / Forex Factory weekly feeds nfs.faireconomy.media/ff_calendar_thisweek.xml + ff_calendar_nextweek.xml
  (schedule, impact, forecast, previous; no actual column): conditional GET (ETag / If-Modified-Since), this week at most once per
  10 min, next week at most once per hour, because the feed changes about hourly and FairEconomy blocks clients that poll more;
  (2) Nasdaq economic events api.nasdaq.com/api/calendar/economicevents?date= (the JSON behind nasdaq.com's public calendar, same
  host and browser-like headers as the earnings job) for actual figures, matched to the schedule by currency + time ± 5 min + title
  tokens + equal forecast/previous; unmatched rows of the 9 majors are kept as low-impact events. Observed quirks: its `date` is one
  day ahead of the US-Eastern date of the rows (re-detected every fetch), some dates answer "No record found" for a while, and
  European actuals can lag the release by an hour or more (US data is faster). No investing.com page, endpoint or widget is used:
  its official widget (vn.investing.com/webmaster-tools/economic-calendar) generates its embed code only after the site owner
  accepts Investing.com's terms, so we could not verify the embed URL ourselves; the owner can add it later. Every event is kept in a
  private SQLite file (/var/lib/backcomtrader/econ.db) so past weeks and actuals stay browsable (month files /data/econ/<yyyy-mm>.json).
  VI event names come from a deterministic dictionary (server/lib/econ-vi.mjs); unknown names stay English. The build no longer bakes
  the old snapshot (src/data/tools/econcal.{vi,en}.json removed); it renders a small fallback (src/data/tools/econcal-fallback.json,
  `node scripts/market/econcal-fallback.mjs`). Contract: src/api/tools.md §1.
- **Chart gold/FX feed: OANDA v20, Swissquote spot fallback (2026-12-04):** the owner wants XAUUSD, XAGUSD and FX on
  /vi/tools/chart to match TradingView's default `OANDA:*` symbols. With `OANDA_API_TOKEN` / `OANDA_ACCOUNT_ID` /
  `OANDA_ENV` set (fxTrade Practice account, `server/oanda-setup.mjs`, docs/KEYS.md §4b) the relay serves OANDA candles
  (price=M, `alignmentTimezone=America/New_York`, `dailyAlignment=17`) and one shared OANDA pricing stream fanned out over
  `/api/market/stream`; the token never leaves the server. Without it, XAUUSD/XAGUSD keep Hyperliquid xyz history candles
  but take their live price from Swissquote's public spot quotes (server-polled ~1 s while watched, mid of the "elite"
  profile). PAXG/USDT (~0.4% below spot) no longer stands in silently: it is only a last-resort XAUUSD fallback when
  Hyperliquid fails, shown with the warning chip "PAXG proxy, lệch ~0.4%". **Licensing (owner's decision):** OANDA's API
  terms cover the account holder's own use; displaying OANDA prices to site visitors may require OANDA's permission. The
  same caution applies to Swissquote's public quote feed. Turning OANDA off = removing the three keys and restarting.

- **Gold price hub: sources (2026-12-04):** /vi/gia-vang + /en/gold-price read /data/gold/* written by the server job
  `server/integrations/hub-gold.mjs` (every 5 min 07:30–22:00 ICT, hourly otherwise; ≤ 1 request/s per host; every change
  kept in SQLite /var/lib/backcomtrader/gold.db; the last good price of a source is served as "stale" when it fails).
  Domestic sources = the price boards the dealers publish themselves, read server-side, keyless: **PNJ** (edge-api.pnj.io
  get-gold-price, the JSON behind pnj.com.vn's board, plus get-gold-price-history per day → up to 2 years of backfill, 10 days
  per run), **Bảo Tín Minh Châu** (btmc.vn/Home/BGiaVang fragment), **Phú Quý** (phuquygroup.vn table), **Mi Hồng**
  (mihong.vn/gia-vang-trong-nuoc), **Bảo Tín Mạnh Hải** (baotinmanhhai.vn/bang-gia-vang), **Ngọc Thẩm**
  (ngoctham.com/bang-gia-vang). **SJC** company prices: every sjc.com.vn host/path tried (PriceService, /xml/tygiavang.xml,
  www/api/app/cdn/mobile/giavang subdomains) answers the VPS with a Cloudflare browser challenge — tried every 6 h, never
  worked around. Since 2026-12-04 SJC's published prices come from the public JSON behind **Tuổi Trẻ**'s gold board
  (eth.cnnd.vn api-gold, company=SJC: "Vàng SJC 1L, 10L, 1KG", 5 chỉ, nhẫn SJC, by zone, with SJC's update time), else
  **VnExpress**'s gold widget JSON (gw.vnexpress.net tygia_vangv202206, SJC 1L/5c/2c-1c-5 phân, nữ trang; daily). **DOJI**
  serves its own board only encrypted (banggia.doji.vn; the old update.giavang.doji.vn feed and giavang.doji.vn/api are
  gone/offline): DOJI prices come from the same Tuổi Trẻ JSON (company=DOJI), else **Dân Trí**'s gold JSON
  (webapi.dantri.com.vn/gia-vang), used only when ≤ 36 h old. Republished brands are labelled "theo Tuổi Trẻ / VnExpress /
  Dân Trí" on the page (brand.via, hero.*.via) and in the summary. Not used: CafeF (apiweb.cafef.vn needs an API key),
  24h.com.vn (HTML copy of giavang.net, an aggregator). **Cross-checks:** each run compares the same sell price from two
  sources (SJC: Tuổi Trẻ vs VnExpress; DOJI: Tuổi Trẻ vs Dân Trí when both are < 2 h apart; PNJ / BTMC / BTMH boards vs
  Tuổi Trẻ's copies) and logs `[hub-data] gold cross-check: …` when they differ by more than 1% (also latest.json `checks`).
  World: XAU/USD from OANDA
  when configured, else Swissquote public quotes, else Hyperliquid PAXG (last resort); USD/VND = Vietcombank's public rate
  XML (sell; ≤ 1 request / 30 min, the feed asks ≤ 1 / 5 min). Converted world price = XAU/USD × USD/VND (VCB sell) ×
  1.20565. World history before our own polls = COMEX GC front-month daily (Yahoo via the market relay), noted in the file.
  **Terms:** all are public data published for display; none has a published API licence — check each dealer's and
  newspaper's ToS (Tuổi Trẻ, VnExpress, Dân Trí republish the dealers' prices in their own widgets) before any commercial
  redistribution; prices are facts, but credit the source by name and link, keep the "giá tham khảo, có thể khác tại cửa hàng" disclaimer and the source names. The
  feature list was inspired by giavangvietnam.com (third party): nothing copied, no data taken from it.
  Summary: deterministic VI/EN text (no AI) at 08:30 and 15:30 ICT → page, Telegram admin chats, and the gold group when
  `TELEGRAM_GOLD_CHAT_ID` is set (`server/gold-telegram-setup.mjs`). Telegram button URL = admin setting "gold"
  (Admin → Cài Đặt → Giá vàng; default https://t.me/backcomtrader16666), public via GET /api/public/gold-config.

- **Customer e-mail system (owner request 2026-12-04):** lifecycle automations + broadcast campaigns go through the
  same Gmail SMTP outbox, paced so the consumer Gmail account is never blocked (server/mail/pacing.mjs): non-transactional
  mail is sent one at a time 08:00–21:00 ICT, 60–180 s random gap, ≤ 30/h, ≤ 1 per customer per 48 h and 3 per week,
  daily cap warming up 100 → +25/clean day → `MAIL_DAILY_LIMIT` (300 incl. transactional) − 100 reserve; throttling
  answers or bounce spikes auto-pause bulk 6/12/24 h and alert the owner. Transactional mail (verification, security,
  money, status decisions) is never budgeted or opted out. Every automation is OFF until the owner switches it on
  (Admin → Email Tự Động); every non-transactional mail has a signed one-click unsubscribe (List-Unsubscribe +
  List-Unsubscribe-Post) and the customer picks categories in Settings → Email (onboarding / activity / monthly_report /
  promotions; `weekly_report` retired). Only verified addresses get anything except verification reminders. New tables
  are created at startup (user_emails, email_campaigns, email_campaign_recipients, email_unsubscribes, mail_state; new
  mail_outbox columns), no migration number. Onboarding contact Telegram = t.me/backcomtrader16666 (as asked); the
  mail footer keeps the brand Telegram t.me/backcomtradervn. Moving to Brevo / SES / Resend = env only (docs/KEYS.md §2).

- **Macro outlook: deterministic engine + optional AI summary (owner-approved 2026-12-04; replaces "no AI text" for this
  card only):** server job `outlook` (server/lib/hubdata/outlook.mjs, rules in server/lib/outlook/engine.mjs) scores 6 asset
  classes (VN, US, gold, USD, oil, crypto) from transparent factor rules on our own collected data (relay daily bars, FRED,
  econ calendar surprises, index P/E percentiles, CFTC COT, funding, F&G), maps the score to Tích cực / Trung tính / Tiêu cực
  (±0.15), probability and confidence by fixed formulas, and fills every text from templates with the real numbers, sources
  and dates; never invents a figure. Runs after 08:00 + 15:30 ICT and after high-impact US releases; history in SQLite
  (`outlook.db`). Layer 2 is OFF without `ANTHROPIC_API_KEY`: with it, ≤ 1 Claude Messages API call per asset per run
  (default model claude-sonnet-5-5, official SDK, server-side refusal fallback, structured JSON output) rewrites only the
  headline + summary from the facts, is validated (no number outside the facts, verdict word present, length, language) and
  falls back to the rule text on any failure; monthly cap `OUTLOOK_AI_BUDGET_USD` (default 10). AI text is always labelled
  "Tóm tắt do AI viết từ dữ liệu". No text from the reference app is used.

## Deferred
- **Domain and deployment:** the user will buy the domain and set up hosting later. Do not deploy yet.
- **Subdomain for the AI comparison hub:** the name is still open (candidates: compare., ai., hoi.). Content is built
  under `ai/` and can be mounted on any subdomain.
- **Dynamic site:** the user wants a dynamic web app later.
  - Keep page modules as pure render functions over JSON data (`(ctx) => [{url, html}]`), so the same functions can
    run server-side later (Node + Hono/Express, data moved from JSON to a DB, with live rebate rates, accounts,
    account-check and rebate dashboards).
  - Avoid patterns that only work as static files.

- **No "forex" wording (owner, 2026-12-07: "xóa toàn bộ chữ forex trong hệ thống"):** readers see "CFD" instead. The
  built site is rewritten by `scripts/brand/no-forex.mjs` (rules: `server/lib/no-forex.mjs`) as a deploy step; server
  messages are edited in source. Kept on purpose: URLs and slugs (changing them breaks existing links and search results),
  file names, code identifiers, database values, words inside images, and third-party content (TradingView widget, news).

- **"forex" is kept where it is searched for (owner, 2026-12-08, narrows the 2026-12-07 rule):** blog and library pages,
  the comparison hub, llms files, Markdown twins and data files keep the word; home, product, app, admin pages, e-mails
  and the header/footer of content pages keep saying "CFD" (`scripts/brand/no-forex.mjs`).

- **No payouts or history in the menus (owner 2026-12-17):** rebates are received through the broker, not paid out in the app,
  so "Lịch Sử" (/rebates/transactions) and "Rút Tiền" (/rebates/withdraw) are removed from the user sidebar / drawer, the dashboard
  quick actions, balance buttons, "view all" link and the PWA shortcut; "Yêu Cầu Rút Tiền" (/admin/requests) and "Giao Dịch"
  (/admin/transactions) are removed from the admin sidebar and palette. Only the entries were removed: the pages, routes, API,
  e-mails and notifications that point at them still exist (restore the entries in `src/pages/app/_shell.mjs` NAV_GROUPS and
  `assets/js/admin/routes.js` NAV to show them again). Browser parity suites in devtools/ that click these menu items now fail by design.

- **Deposits and withdrawals hidden (owner 2026-12-17, temporary):** money goes straight to the broker and users do not care about
  in-app payouts, so everything about deposit / withdrawal is hidden, not deleted. User app: History and Withdraw pages
  (/rebates/transactions, /rebates/withdraw) and Settings "Withdrawal wallets" (/settings/wallets) are tiny redirects (to the broker
  rebates list / profile, same helper as the crypto redirect, `cryptoRedirect` in src/pages/app/rebates.mjs); menu entries, dashboard
  "withdrawn / pending withdrawal" figures and buttons, activity "view all", the withdraw support category, the PWA shortcut and the
  reward "go to withdraw" button are gone. Admin: sidebar and palette drop Withdrawals, Transactions and Wallet reviews, and the
  overview drops the withdrawals task, "withdrawals paid today" and the 30-day cash flow card. To bring it back, restore the original
  pages from git history (commit before this change), the menu entries and the dashboard block. Server API, e-mails, the Telegram bot's
  /withdraw command, the admin screens (still reachable by URL), the help articles and admin settings (min withdrawal etc.) are untouched.

  **Update 2026-12-17 (hide everything about deposits / withdrawals):** also hidden: the dashboard balance card (`.db-main[hidden]`, kept in the DOM so the
  script still runs), the Help-centre articles Balance / Withdraw / Withdrawal wallets and every paragraph, list item, step or FAQ that talks about
  withdrawing, wallets or balances (filter `PAYOUT_RE` in src/pages/app/docs.mjs), the Telegram bot's /balance and /withdraw commands (not listed, not
  accepted; handlers kept in server/lib/telegram-bot.mjs), the Telegram "withdrawal status" toggle in Settings, wording about withdrawals in the Telegram
  link sheet, onboarding and e-mail settings strings (vi / en only), and in the admin: the Withdrawals, Transactions, Wallet reviews and Request audit
  routes (`hidden: true` in assets/js/admin/routes.js shows a "Hidden for now" notice), the customers' wallet column / wallet total / wallet balance, and the
  "Withdrawals" settings group. Still there: the server API and e-mail templates, the Reward Hub (vouchers credit a balance), the "Rebate to wallet" KPI
  on the dashboard, other languages' translated strings, admin e-mail template choices and server-side admin alert counts.

- **No refund amounts or lots anywhere customers look (owner 2026-12-22):** the broker pays the refund; customers only check that their account is under our link (XM: Trader Verification API says "found" / "not found"). The per-account forex refund page (`/rebates/forex/detail`) is closed: its links are gone (forex list, accounts page, dashboard button) and the page redirects to the forex list. The API still returns the figures (admin uses them); only the customer UI hides them.
- **AI assistant "Lisa" (owner 2026-12-23):** an AI customer-care chat on every page (public site, app, admin) with a role per page (site, blog, broker, app, Bot EA, chart, signal, admin), answering from a RAG memory of every page of the site (the `.md` twins + the app pages' HTML), built-in facts and the team's own knowledge (Admin → Trợ Lý AI → Kiến thức, "Dạy lại" turns a corrected answer into knowledge). Section-aware suggested questions follow the part of the page being read; it hands over to the support chat for account matters. Provider Deploy (DeepSeek V4.1 Flash), key `DEPLOY_API_KEY` only on the server. **Budget rule:** default budget 20 USD; the admin's "Đã chi" is the real provider cost × a multiplier (default 2, editable, shown next to the real cost in Settings); answers stop when that shown spend reaches the budget. The assistant never gives investment advice, never asks for passwords / OTP, never states a customer's refund amounts or lots, and says "CFD" not "forex". Spec: docs/ai-assistant.md; server: server/routes/ai.mjs + server/lib/ai/; widget: assets/js/ai-chat.js; admin: assets/js/admin/screens/ai.js.
- **Market Structure v2 (owner 2026-12-24, "đầy đủ nút và giao diện"):** the page offers the same set of tools as the reference (footprint with settings, liquidity heatmap, liquidation map, full Big Tape, CVD divergence, GEX history), rebuilt with our own code, words and colours and only free public data. Three rules: (1) a liquidation level is either read from a real open position or labelled an estimate, and the share of open interest covered is always shown; (2) heatmap and footprint history starts when our server started recording, never back-filled or simulated; (3) not built: the reference's "Papertrade" / house-exposure layer, because it is that site's own customer data.
