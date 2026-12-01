# Muse 3D icon set → site mapping

Generated with Meta Muse (muse.ai) on 2026-12-01 from docs/brand/ICON-PROMPTS.md (anchor: variant 4 of bc-ic-rebate).
Sources: docs/brand/muse/zip/extracted/*.png (1024², solid #0B0B0C). Web files: assets/img/icons3d/ (built by devtools/muse-process.cjs):
- icons: `<name>.webp` (512, transparent) and `<name>-256.webp`
- scenes (bc-hero-*, bc-eco-*, bc-spot-*, plates, empty-state): `<name>.webp` (transparent, max 1600) and `<name>-dark.webp` (original dark background)

Rules: use these for every feature-size icon/illustration slot (48 px and up) instead of lime renders or interim SVGs. Keep small UI glyphs (≤24 px) as SVG. Broker/exchange logos stay as they are. Always set width/height and loading="lazy" (except above-the-fold hero), alt text from the slot meaning (VI/EN).

| File | Use on |
|---|---|
| `bc-ic-rebate` | Home ecosystem "Hoàn Phí", mega menu, VIP, broker hero (ANCHOR) |
| `bc-ic-payout` | Broker "Cách Trả Tiền Hoàn", app section, payout FAQ |
| `bc-ic-daily-payout` | Broker KPI "Hàng ngày", payout cycle |
| `bc-ic-lifetime` | "Backcom Trọn Đời" feature card |
| `bc-ic-percent` | "Tới 100% Hoa Hồng IB" |
| `bc-ic-coins` | "$8.2M+ Đã Hoàn Lại" stat, payout empty state |
| `bc-ic-instant` | "Tự động" / automation badges |
| `bc-ic-forex` | Mega menu "Forex", /broker hero, home broker tabs |
| `bc-ic-crypto` | Mega menu "Crypto", /exchange hero |
| `bc-ic-brokers` | "Hỗ Trợ 10+ Sàn", partner strip, /broker listing header |
| `bc-ic-compare` | /so-sanh-hoan-phi-cac-san, tools list |
| `bc-ic-spread` | Account type cards, glossary |
| `bc-ic-lots` | Calculators, "Số lot" inputs |
| `bc-ic-platform` | "Nền tảng MT4/MT5", LamboEA |
| `bc-ic-leverage` | Account specs, risk pages |
| `bc-ic-calculator` | /tools, position-size + rebate calculators |
| `bc-ic-economic-calendar` | /tools/economic-calendar |
| `bc-ic-market-hours` | /tools/gio-giao-dich-forex |
| `bc-ic-candlestick` | /tools/candlestick-patterns |
| `bc-ic-fear-greed` | /tools/chi-so-so-hai-tham-lam |
| `bc-ic-position-size` | /tools/position-size-calculator |
| `bc-ic-account-check` | /tools/kiem-tra-tai-khoan, mega menu "Check Backcom" |
| `bc-ic-chart-tool` | /tools/chart (new chart app) |
| `bc-ic-library` | /library (reader hub) |
| `bc-ic-blog` | /blog, "Kiến Thức & Hướng Dẫn" |
| `bc-ic-academy` | Ecosystem "Academy" |
| `bc-ic-app` | "Backcom App" section, mega menu |
| `bc-ic-telegram-bot` | "Backcom Bot", mega menu |
| `bc-ic-copy-trade` | /copy-trading, ecosystem "Copy Trade" |
| `bc-ic-ea-bot` | /lamboea, ecosystem "EA Bot" |
| `bc-ic-vip` | /vip, mega menu "VIP Program" |
| `bc-ic-private-club` | Ecosystem "Private Club" |
| `bc-ic-promo` | /bonus, mega menu "Promotions" |
| `bc-ic-event` | /su-kien-san, event cards |
| `bc-ic-lucky-draw` | /xm-lucky-draw, lucky-draw events |
| `bc-ic-trophy` | "Top Partner Exness", V-Race, leaderboards |
| `bc-ic-referral` | /chuong-trinh-gioi-thieu, referral code box |
| `bc-ic-announcement` | Exness Turbo bar, event news |
| `bc-ic-step-register` | "3 Bước" step 01, broker guide |
| `bc-ic-step-link` | Step 02 "Liên Kết UID" |
| `bc-ic-step-receive` | Step 03 "Giao Dịch & Nhận Hoàn Phí" |
| `bc-ic-security` | Trust sections, regulated badge, account safety |
| `bc-ic-license` | Broker "Giấy Phép" |
| `bc-ic-transparency` | "Dữ Liệu Minh Bạch", "Theo Dõi Minh Bạch" |
| `bc-ic-support` | "Hỗ Trợ 24/7", contact page |
| `bc-ic-contact` | /contact-us, FAQ channels |
| `bc-ic-community` | /cong-dong, "10K+ trader" |
| `bc-ic-partner` | /partner, "Hợp Tác Cùng Backcom.io" |
| `bc-ic-risk` | Risk disclaimer, warnings (amber, not gold) |
| `bc-ic-faq` | FAQ blocks, help centre |
| `bc-hero-home` | Home hero right side / OG image |
| `bc-hero-app` | "Backcom App" section (replaces `app-mockup-v2.webp`) |
| `bc-eco-rebates` | Ecosystem card "Hoàn Phí" (replaces `eco-rebates.webp`) |
| `bc-eco-tools` | Ecosystem "Công Cụ" (replaces `eco-tools.webp`) |
| `bc-eco-ea` | Ecosystem "EA Bot" (replaces `eco-ea.webp`) |
| `bc-eco-copy` | Ecosystem "Copy Trade" (replaces `eco-copy.webp`) |
| `bc-eco-club` | Ecosystem "Private Club" (replaces `eco-club.webp`) |
| `bc-eco-academy` | Ecosystem "Academy" (replaces `eco-academy.webp`) |
| `bc-spot-users` | Partner block "10K+ trader" (replaces `users-3d.webp`) |
| `bc-spot-handshake` | Partner block "Đối tác chính thức" (replaces `handshake-3d.webp`) |
| `bc-spot-trophy` | Partner block "Top Partner Exness" (replaces `trophy-3d.webp`) |
| `bc-hero-vip` | /vip hero |
| `bc-hero-library` | /library hero |
| `bc-hero-chart` | /tools/chart hero |
| `bc-empty-state` | Empty results, 404 |
| `bc-cover-plate` | Blog article cover background (replaces lime covers) |
| `bc-promo-plate` | Promo/event banners, Exness Turbo |
