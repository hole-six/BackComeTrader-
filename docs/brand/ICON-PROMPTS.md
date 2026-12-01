# BackCom: AI icon & illustration prompt pack (Muse AI or any image model)

Goal: one cohesive set of **gold-on-graphite 3D icons and illustrations** for BackCom's own UI,
replacing the lime 3D renders (`eco-*.webp`, `users-3d.webp`, `handshake-3d.webp`, `trophy-3d.webp`,
lime article covers). Broker and exchange logos are **not** generated: they stay the partners' own logos.

Small UI glyphs (16–24 px: menus, buttons, chevrons, table icons) stay vector: use the interim SVG set
in `icons/` permanently for those. The AI set is for **feature slots of 48 px and up** (category tiles,
steps, ecosystem cards, empty states, heroes).

---

## 1. How to run this so the set stays consistent

1. Generate the **anchor icon first**: `bc-ic-rebate` (prompt #1). Make 4–8 variants, pick the best.
2. Lock the look: reuse the same **seed** if Muse exposes it, and attach the chosen anchor image as a
   **style / image reference** for every other prompt (reference strength ≈ 0.5–0.65: enough to copy
   material, light and angle without copying the object).
3. Paste the **Shared style block** (section 2) in front of every subject line, unchanged. Only the
   subject line changes between icons.
4. Always add the **Negative prompt** (section 3).
5. Generate at **1024 × 1024**, then export (section 6). Review the set as a contact sheet before
   accepting: same camera angle, same light direction, object fills the same share of the frame.
6. If a model insists on adding text, add "no typography, no numbers" to the subject line and lower
   the guidance / CFG a notch.

## 2. Shared style block (copy verbatim before every icon subject)

```
BackCom icon set. Soft 3D render of a single object, rounded geometric forms with generous bevels,
clean product-design look, premium fintech. Materials: satin brushed gold metal (#FFC72C to #F2B50C)
as the hero material, accents in deep warm graphite (#232328, #141416) and a little off-white enamel
(#F7F6F2); optional tiny trading-green accent (#33D17A) only where it means "up/received".
Camera: 3/4 front view, 30 degree elevation, slight isometric feel, object centered, object occupies
about 70 percent of the frame. Lighting: soft studio key light from the upper left, warm gold rim light
from the right, subtle ambient occlusion, soft contact shadow directly under the object.
Background: perfectly plain solid #0B0B0C (or transparent), no environment, no floor texture.
Style consistency: same material, same light direction, same camera angle and same scale for every icon
in the set. Smooth surfaces, minimal detail, readable as a silhouette at 64 px. No text.
```

**Palette (hex)**: Gold 500 `#FFC72C` · Gold 600 `#F2B50C` · Gold 300 `#FFD457` · Gold 200 `#FFDF85` ·
Graphite `#0B0B0C` / `#141416` / `#232328` · Off-white `#F7F6F2` · Up green `#33D17A` (sparingly) ·
Warning amber `#FF9F1A` (risk icon only).

**Light-theme variant**: same prompt, replace the background sentence with
`Background: perfectly plain solid #F6F5F1` and add `slightly deeper gold (#E0A800) so it holds on light`.
Generate light variants only for slots that sit on light cards without a tile; otherwise use the
transparent PNG on both themes.

## 3. Negative prompt (always)

```
text, letters, numbers, typography, watermark, signature, logo, brand marks, Binance logo,
rotated square diamond pattern, four diamonds, Bitcoin logo, Ethereum logo, real company logos,
neon green, lime green, cyan glow, purple, rainbow, gradient background, scenery, floor, table,
reflections of a room, people faces, realistic hands, photo, photorealistic skin, clutter,
multiple objects, cropped object, frame, border, drop shadow box, low contrast, blurry, noisy,
plastic toy look, cartoon eyes, emoji style, flat 2D, outline stroke, sticker border
```

## 4. Icon prompts (one per slot)

File name = `bc-ic-<name>`. "Subject" is appended to the shared style block. "Used on" names the
backcom.io page/section that consumes it (interim SVG with the same name lives in `icons/`).

### 4.1 Rebate core

| # | File | Used on | Subject |
|---|---|---|---|
| 1 | `bc-ic-rebate` | Home ecosystem "Hoàn Phí", mega menu, VIP, broker hero (ANCHOR) | A thick gold coin standing upright, a smooth gold ribbon arrow loops around it and points back toward the coin (a return loop), graphite inner ring on the coin face, no symbols on the coin |
| 2 | `bc-ic-payout` | Broker "Cách Trả Tiền Hoàn", app section, payout FAQ | A rounded graphite wallet slightly open, three gold coins sliding out of it toward the viewer, a small green upward chevron on the wallet clasp |
| 3 | `bc-ic-daily-payout` | Broker KPI "Hàng ngày", payout cycle | A rounded desk calendar block in graphite with an off-white page, a gold coin resting on top of the page, one small green check tab |
| 4 | `bc-ic-lifetime` | "Backcom Trọn Đời" feature card | A smooth gold infinity loop made of a flat ribbon, gently twisted, standing on its edge |
| 5 | `bc-ic-percent` | "Tới 100% Hoa Hồng IB" | A bold rounded percent sign in gold, the two dots as small coins, slight thickness |
| 6 | `bc-ic-coins` | "$8.2M+ Đã Hoàn Lại" stat, payout empty state | A neat stack of five gold coins with one coin leaning against the stack, graphite coin edges |
| 7 | `bc-ic-instant` | "Tự động" / automation badges | A chunky gold lightning bolt with rounded corners, floating above a small graphite disc |

### 4.2 Markets, brokers, exchanges (category icons)

| # | File | Used on | Subject |
|---|---|---|---|
| 8 | `bc-ic-forex` | Mega menu "Forex", /broker hero, home broker tabs | A small graphite panel with a gold rising line chart and two stacked currency coins in front (blank faces, no currency symbols) |
| 9 | `bc-ic-crypto` | Mega menu "Crypto", /exchange hero | A gold coin with a geometric hexagon pattern engraved on the face and a few short circuit traces, no real cryptocurrency logo |
| 10 | `bc-ic-brokers` | "Hỗ Trợ 10+ Sàn", partner strip, /broker listing header | A small rounded classical building with four gold columns and a graphite roof, simplified like a bank token |
| 11 | `bc-ic-compare` | /so-sanh-hoan-phi-cac-san, tools list | A gold balance scale with a short coin stack on each pan, one pan slightly lower |
| 12 | `bc-ic-spread` | Account type cards, glossary | Two rounded gold arrows pointing away from each other on top of a graphite bar |
| 13 | `bc-ic-lots` | Calculators, "Số lot" inputs | Three stacked rounded graphite slabs with gold edges, like layered blocks, top one slightly offset |
| 14 | `bc-ic-platform` | "Nền tảng MT4/MT5", LamboEA | A rounded graphite monitor on a small stand, the screen shows an abstract gold candlestick chart, no text |
| 15 | `bc-ic-leverage` | Account specs, risk pages | A gold lever / slider control with two round knobs on graphite rails |

### 4.3 Tools

| # | File | Used on | Subject |
|---|---|---|---|
| 16 | `bc-ic-calculator` | /tools, position-size + rebate calculators | A rounded graphite calculator with gold round buttons and an off-white blank display |
| 17 | `bc-ic-economic-calendar` | /tools/economic-calendar | A graphite calendar block with a gold ring binder and a small gold flag pin on one day, blank page |
| 18 | `bc-ic-market-hours` | /tools/gio-giao-dich-forex | A gold globe with a thin graphite clock ring orbiting it, clock hands on the ring |
| 19 | `bc-ic-candlestick` | /tools/candlestick-patterns | Three chunky 3D candlesticks of different heights, two gold, one graphite, with thin wicks |
| 20 | `bc-ic-fear-greed` | /tools/chi-so-so-hai-tham-lam | A semicircle gauge dial, graphite body, segmented arc fading from red-orange to gold to green, gold needle |
| 21 | `bc-ic-position-size` | /tools/position-size-calculator | A gold target disc with a small graphite block stack placed at its centre |
| 22 | `bc-ic-account-check` | /tools/kiem-tra-tai-khoan, mega menu "Check Backcom" | An off-white ID card with a graphite avatar silhouette, a gold magnifying glass over it and a small green check badge |
| 23 | `bc-ic-chart-tool` | /tools/chart (new chart app) | A floating graphite chart window with gold candlesticks and a thin gold trend line, rounded corners |
| 24 | `bc-ic-library` | /library (reader hub) | An open book standing slightly upright, off-white pages, gold cover edges and a gold bookmark ribbon |
| 25 | `bc-ic-blog` | /blog, "Kiến Thức & Hướng Dẫn" | A folded graphite newspaper with blank gold header bar and blank text lines |
| 26 | `bc-ic-academy` | Ecosystem "Academy" | A gold graduation cap resting on a closed graphite book |

### 4.4 Products & programmes

| # | File | Used on | Subject |
|---|---|---|---|
| 27 | `bc-ic-app` | "Backcom App" section, mega menu | A rounded smartphone in graphite, screen shows a simple gold bar chart and a coin, no text |
| 28 | `bc-ic-telegram-bot` | "Backcom Bot", mega menu | A friendly rounded robot head in graphite with gold visor and a small off-white chat bubble beside it, no faces drawn on the bubble |
| 29 | `bc-ic-copy-trade` | /copy-trading, ecosystem "Copy Trade" | Two overlapping rounded chart cards, back one graphite, front one gold, a small curved arrow from back to front |
| 30 | `bc-ic-ea-bot` | /lamboea, ecosystem "EA Bot" | A gold microchip with rounded pins and a tiny engraved line chart on top |
| 31 | `bc-ic-vip` | /vip, mega menu "VIP Program" | A round brilliant-cut gem in gold-tinted crystal sitting on a small graphite pedestal (round gem, not a square diamond) |
| 32 | `bc-ic-private-club` | Ecosystem "Private Club" | A gold key with a crown-shaped bow, lying at a slight angle |
| 33 | `bc-ic-promo` | /bonus, mega menu "Promotions" | A rounded gift box, graphite box with gold ribbon and bow, lid slightly lifted with a soft glow inside |
| 34 | `bc-ic-event` | /su-kien-san, event cards | A gold ticket with semicircle notches on both sides and a dotted tear line, a few small gold confetti pieces |
| 35 | `bc-ic-lucky-draw` | /xm-lucky-draw, lucky-draw events | A small prize wheel in graphite and gold segments on a stand with a gold pointer |
| 36 | `bc-ic-trophy` | "Top Partner Exness", V-Race, leaderboards | A sleek gold trophy cup with two rounded handles on a graphite base |
| 37 | `bc-ic-referral` | /chuong-trinh-gioi-thieu, referral code box | Two gold chain links joined together with a small coin hanging from them |
| 38 | `bc-ic-announcement` | Exness Turbo bar, event news | A rounded gold megaphone with graphite mouthpiece, two short sound arcs |

### 4.5 Steps (onboarding)

| # | File | Used on | Subject |
|---|---|---|---|
| 39 | `bc-ic-step-register` | "3 Bước" step 01, broker guide | An off-white user card with a graphite avatar silhouette and a gold plus badge in the corner |
| 40 | `bc-ic-step-link` | Step 02 "Liên Kết UID" | Two rounded gold chain links snapping together in front of a small graphite card |
| 41 | `bc-ic-step-receive` | Step 03 "Giao Dịch & Nhận Hoàn Phí" | A gold coin dropping into a shallow graphite tray, small green upward chevron above it |

### 4.6 Trust, security, support, community

| # | File | Used on | Subject |
|---|---|---|---|
| 42 | `bc-ic-security` | Trust sections, regulated badge, account safety | A rounded gold shield with a graphite inner panel and an off-white check mark |
| 43 | `bc-ic-license` | Broker "Giấy Phép" | An off-white certificate sheet with blank lines and a gold rosette seal with two ribbon tails |
| 44 | `bc-ic-transparency` | "Dữ Liệu Minh Bạch", "Theo Dõi Minh Bạch" | A gold magnifying lens over a small graphite dashboard tile with bars |
| 45 | `bc-ic-support` | "Hỗ Trợ 24/7", contact page | A rounded graphite headset with gold ear cups and a small gold chat bubble |
| 46 | `bc-ic-contact` | /contact-us, FAQ channels | A gold rounded chat bubble overlapping a graphite one, three small dots inside the front bubble |
| 47 | `bc-ic-community` | /cong-dong, "10K+ trader" | Three abstract capsule-shaped people figures (rounded heads, no faces), the middle one gold, two graphite |
| 48 | `bc-ic-partner` | /partner, "Hợp Tác Cùng Backcom.io" | Two abstract mitten-shaped hands meeting in a handshake, one gold, one graphite, no fingers detail |
| 49 | `bc-ic-risk` | Risk disclaimer, warnings (amber, not gold) | A rounded warning triangle in amber (#FF9F1A) with an off-white exclamation mark, graphite base |
| 50 | `bc-ic-faq` | FAQ blocks, help centre | A rounded gold question mark standing on a small graphite disc |

## 5. Illustration & hero prompts (3D scenes)

Same shared style block, but replace the **Camera** and **object occupies** sentences with the scene
framing given below, and allow several objects. Keep the background `#0B0B0C` and leave the
**negative space** described so headlines can sit on top.

| # | File | Used on | Prompt (scene) |
|---|---|---|---|
| H1 | `bc-hero-home` | Home hero right side / OG image | Wide 3:2 scene. A tall stack of gold coins in the centre; a broad satin-gold ribbon rises from the base, loops around the stack and returns to the bottom like a circular arrow; three small graphite chart cards with gold candlesticks float around at different depths; soft gold rim light, deep graphite background, empty space on the left third for text |
| H2 | `bc-hero-app` | "Backcom App" section (replaces `app-mockup-v2.webp`) | 4:3 scene. A modern smartphone tilted 20 degrees showing an abstract dashboard with a gold bar chart and coin list (no readable text), a few gold coins floating out of the screen, graphite background |
| H3 | `bc-eco-rebates` | Ecosystem card "Hoàn Phí" (replaces `eco-rebates.webp`) | 4:3 card scene. The rebate coin with return-loop ribbon (from icon #1) on a small rounded graphite plinth, two smaller coins orbiting |
| H4 | `bc-eco-tools` | Ecosystem "Công Cụ" (replaces `eco-tools.webp`) | 4:3. A calculator, a gauge dial and a small calendar block arranged on a rounded graphite plinth, gold accents |
| H5 | `bc-eco-ea` | Ecosystem "EA Bot" (replaces `eco-ea.webp`) | 4:3. A gold microchip on a plinth with a small robot arm placing a gold candlestick onto a graphite chart tile |
| H6 | `bc-eco-copy` | Ecosystem "Copy Trade" (replaces `eco-copy.webp`) | 4:3. Two chart cards, one mirrored behind the other, a gold curved arrow linking them, on a plinth |
| H7 | `bc-eco-club` | Ecosystem "Private Club" (replaces `eco-club.webp`) | 4:3. A gold crown-bow key in front of a rounded graphite door slightly ajar with warm gold light inside |
| H8 | `bc-eco-academy` | Ecosystem "Academy" (replaces `eco-academy.webp`) | 4:3. A graduation cap on a stack of three books, one open with gold-edged pages |
| H9 | `bc-spot-users` | Partner block "10K+ trader" (replaces `users-3d.webp`) | 1:1. A small group of five abstract capsule people on a round plinth, middle one gold |
| H10 | `bc-spot-handshake` | Partner block "Đối tác chính thức" (replaces `handshake-3d.webp`) | 1:1. Two mitten hands in a handshake, gold and graphite, a small gold coin above |
| H11 | `bc-spot-trophy` | Partner block "Top Partner Exness" (replaces `trophy-3d.webp`) | 1:1. Gold trophy on a graphite base with a few coins at its foot |
| H12 | `bc-hero-vip` | /vip hero | 3:2. A stylised gold whale made of smooth faceted metal swimming above a field of graphite coins, gold particles, text space on the left |
| H13 | `bc-hero-library` | /library hero | 3:2. An open book with pages turning into floating gold chart cards and candlesticks, bookmark ribbons in gold |
| H14 | `bc-hero-chart` | /tools/chart hero | 3:2. A large floating graphite trading panel with gold candlesticks, a magnifier and ruler tool nearby |
| H15 | `bc-empty-state` | Empty results, 404 | 1:1. A single gold coin rolling away from a broken gold loop ribbon, playful but clean |
| H16 | `bc-cover-plate` | Blog article cover background (replaces lime covers) | 16:9. Abstract graphite backdrop with a soft gold return-loop arc entering from the right and faint chart grid lines; the left 55 percent stays empty and dark for the article title added in HTML/Figma, no text |
| H17 | `bc-promo-plate` | Promo/event banners, Exness Turbo | 21:9. Graphite backdrop with a gold ticket, confetti and a lightning bolt on the right third, left two thirds empty |

Subject framing for heroes: `wide establishing shot, objects arranged on the right/centre, depth of
field slight, background stays plain #0B0B0C`.

## 6. File naming, export and placement

| Asset | Master | Exports | Format |
|---|---|---|---|
| Icons `bc-ic-*` | 1024 × 1024, transparent | 512, 256, 128 (and 96 for dense lists) | PNG master + WebP (quality 90) + AVIF optional |
| Ecosystem / spot `bc-eco-*`, `bc-spot-*` | 1600 × 1200 or 1200 × 1200 | 800 w and 400 w | WebP, transparent or `#0B0B0C` |
| Heroes `bc-hero-*` | 2400 × 1600 | 1600 w, 1200 w, 800 w (`srcset`) | WebP (quality 85) |
| Cover plate `bc-cover-plate` | 1920 × 1080 | 1280 × 720 | WebP |
| Promo plate | 2520 × 1080 | 1680 × 720, 840 × 360 | WebP |

Naming rules: lowercase, hyphenated, prefix `bc-`, size suffix only on exports
(`bc-ic-rebate-512.webp`, `bc-hero-home-1600.webp`), `-light` suffix for light-theme variants.
Optional vector versions (via a vectoriser) use the same base name with `.svg`.

Placement at re-skin time (owner T0): `assets/img/brand/3d/` for icons and spots,
`assets/img/brand/hero/` for heroes and plates. Pages reference them by name; the interim SVG with
the same `<name>` stays as the fallback inside `<picture>` or as the small-size glyph.

Display rules: icons sit on `--color-surface-2` tiles or directly on the page; never put them on a
gold fill (gold-on-gold disappears); show at 48, 64 or 96 px; heroes keep their negative space for
headlines. Alt text describes the meaning in Vietnamese (e.g. `alt="Hoàn phí quay về ví của bạn"`),
or `alt=""` when purely decorative.

## 7. Acceptance checklist for the generated set

- [ ] Same camera angle and light direction across all 50 icons (lay them out 10 × 5 and compare).
- [ ] No text, numbers, real logos, Bitcoin/Ethereum marks or Binance-like diamond patterns.
- [ ] Gold reads as BackCom Gold (warm, `#FFC72C` range), not lemon yellow and not orange.
- [ ] Each icon is recognisable as a silhouette at 64 px on `#0B0B0C` and on `#F6F5F1`.
- [ ] Green only where it means "up/received"; amber only on the risk icon.
- [ ] Transparent PNGs have clean edges (no dark halo when placed on light cards).
