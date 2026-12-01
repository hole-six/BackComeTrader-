# BackCom brand v2: "Gold on Graphite"

The visual identity applied to backcom.io after the 1:1 clone is finished. It takes its system
discipline from `DESIGN.md` (deep near-black canvas, one warm accent, trading green/red, modest
weights, tabular numbers) and is deliberately its own brand: own name, own mark, own gold, own
canvas tone, open fonts with full Vietnamese support.

| Deliverable | Path |
|---|---|
| Logo concepts (3) + construction notes | `logo/` (`logo/README.md`, preview `logo/index.html`) |
| Tokens (drop-in for `assets/css/tokens.css`) | `tokens-v2.css` |
| Font faces for previews | `fonts-v2.css`, Inter files in `fonts/` |
| Interim SVG icons (77) + sprite + manifest | `icons/` (preview `icons/index.html`) |
| AI icon / illustration prompt pack | `ICON-PROMPTS.md` |
| Mockups for review | `mockups/home-v2.html`, `mockups/broker-v2.html` |
| Type specimen (Vietnamese check) | `type-specimen.html` |
| Screenshots (1440 + 390, dark + light) | `screens/` |

---

## 1. Principles

1. **Money comes back.** Every brand device points to the rebate loop: the return-arrow mark, the
   concentric return arcs, the ticket-notch referral code. If a decoration does not say "returns to
   you", leave it out.
2. **Numbers first.** Rates, lots and payouts are the content. They get the number face, tabular
   figures, the biggest size on the card and, for the one figure that matters, gold.
3. **One accent, used scarcely.** Gold marks the primary action and the single key figure per view.
   Everything else is graphite and ink. If three things on screen are gold, two are wrong.
4. **Calm, factual, Vietnamese-first.** Modest weights, generous line-height for stacked diacritics,
   no hype styling. Disclosures (IB relationship, CFD risk) are styled as content, never hidden.
5. **Not Binance.** Different name, mark, hue, canvas temperature, type and shapes (see §10).

## 2. Logo

Recommended: **A · Return Loop**, a lowercase "b" whose bowl is a return arrow flowing back into the
stem. Full construction, clear space and the two alternates (B · Orbit, C · Rebate Ticket) are in
`logo/README.md`.

- Dark surfaces: gold mark + off-white wordmark (`horizontal-on-dark.svg`).
- Light surfaces: gold tile with ink glyph + ink wordmark (`horizontal-on-light.svg`). The site header
  inlines this version with the wordmark in `currentColor` so one asset serves both themes.
- App/PWA: `app-icon.svg` (gold) or `app-icon-dark.svg`; favicon: `favicon.svg`.
- Minimum: mark 16 px, horizontal lockup 96 px wide. Never recolour the mark outside gold / ink /
  off-white, never put the gold mark on a gold or white surface without its tile, never stretch or
  add effects.

**Naming (decision for the owner).** The logo says **BackCom**. Current site copy says
"Backcom.io" and "Backcom". Suggested rule for the re-skin: brand = "BackCom", domain = "backcom.io"
(lowercase), product names "BackCom App", "BackCom Bot". The mockups keep the current copy verbatim
so the review compares design, not wording.

## 3. Colour

All values are tokens in `tokens-v2.css`; page CSS uses tokens, never raw hex.

### 3.1 Core palette

| Role | Token | Dark | Light |
|---|---|---|---|
| Page canvas | `--color-page` | `#0B0B0C` | `#F6F5F1` |
| Card | `--color-surface-1` | `#141416` | `#FFFFFF` |
| Raised / table head | `--color-surface-2` | `#1B1B1F` | `#FFFFFF` |
| Hover / nested | `--color-surface-3` | `#232328` | `#EEEDE8` |
| Hairline | `--color-hairline` | `#26262B` | `#E3E1DA` |
| Border (inputs, secondary buttons) | `--color-edge-soft` | `#34343B` | `#D2D0C8` |
| Strong border / UI | `--color-edge` | `#6E6E76` | `#77756E` |
| Headline ink | `--color-ink` | `#F7F6F2` | `#121110` |
| Body ink | `--color-ink-3` / `--color-ink-4` | `#CFCEC8` / `#A9A8A3` | `#3A3833` / `#57554F` |
| Meta / captions | `--color-ink-dim` | `#8E8E93` | `#6B6963` |
| **BackCom Gold** (fills, CTA) | `--color-cta`, `--gold-500` | `#FFC72C` | `#FFC72C` |
| Gold as text / icon accent | `--color-accent` | `#FFC72C` | `#805B00` |
| Text on gold | `--color-cta-ink` | `#121110` | `#121110` |
| Price up / received | `--color-up` | `#33D17A` | `#0E7A43` |
| Price down / missed | `--color-down` | `#FF5F57` | `#C42B2B` |
| Warning (risk) | `--color-warn` | `#FF9F1A` | `#8F5600` |
| Info | `--color-info` | `#6CB4FF` | `#1C62B5` |

Gold ramp `--gold-50 … --gold-900` and graphite ramp `--graphite-0 … --graphite-900` are available
for illustrations and charts. Canvas tones are neutral-warm graphite (not Binance's blue-black).

**Why the light accent changes:** BackCom Gold on white is 1.56 : 1, so on light surfaces gold is a
*fill* (buttons, highlights, tiles) and text/icon accents use deep gold `#805B00`.

### 3.2 Contrast (WCAG 2.2, checked with the relative-luminance formula)

| Pair | Ratio | Level |
|---|---|---|
| Dark · ink on page | 18.19 | AAA |
| Dark · ink-2 on surface-1 | 14.59 | AAA |
| Dark · ink-3 on surface-2 | 10.89 | AAA |
| Dark · ink-4 on surface-2 | 7.21 | AAA |
| Dark · ink-dim on surface-1 / surface-2 | 5.64 / 5.27 | AA |
| Dark · gold accent on page / surface-2 | 12.61 / 11.00 | AAA |
| Dark · gold on accent-soft (badge) | 10.11 | AAA |
| Dark · cta-ink on gold / on hover gold | 12.09 / 13.30 | AAA |
| Dark · up green on surface-1 | 9.24 | AAA |
| Dark · down red on surface-1 | 6.16 | AA |
| Dark · warn / info on page | 9.58 / 9.00 | AAA |
| Dark · edge (UI border) on page | 3.89 | AA non-text (≥ 3) |
| Light · ink on page | 17.29 | AAA |
| Light · ink-3 on surface-1 | 11.71 | AAA |
| Light · ink-4 on page | 6.83 | AA |
| Light · ink-dim on surface-1 / surface-3 | 5.49 / 4.68 | AA |
| Light · deep-gold accent on surface-1 / surface-3 / accent-soft | 6.15 / 5.25 / 5.46 | AA |
| Light · cta-ink on gold | 12.09 | AAA |
| Light · up / down on surface-1 | 5.41 / 5.63 | AA |
| Light · warn / info on surface-1 | 6.00 / 6.06 | AA |
| Light · edge (UI border) on surface-1 | 4.61 | AA non-text |
| Light · gold `#FFC72C` on white | 1.56 | Fail: never use as text |

### 3.3 Usage rules

- Gold: primary CTA, the single key number per card (e.g. "$398/tháng"), active chip/segment, focus
  ring, eyebrow labels, the logo. Not for body text, not for large surfaces, not for table values.
- Green/red: price direction and money received/missed only (rebate amounts, "Bỏ lỡ ≈ $398"). Never
  generic success/error: use `--color-success` / `--color-alert` for form states.
- Partner brand colours (Exness yellow etc.) appear only inside partner logos.

## 4. Typography

| Face | Token | Role | Why |
|---|---|---|---|
| **Be Vietnam Pro** 400/500/600/700 | `--font-sans` | All text: display, headings, body, buttons, nav | Designed for Vietnamese; already self-hosted in `/assets/fonts` |
| **Inter** (variable 400–700, OFL) | `--font-num` + `font-feature-settings: var(--num-features)` | Every number: rates, stats, prices, dates, table figures | Be Vietnam Pro has **no tabular figures** (verified: `tnum` changes nothing); Inter's `tnum` aligns columns |
| **JetBrains Mono** | `--font-mono` | Codes and symbols: `backcomio`, `XAUUSD`, licence numbers | Already self-hosted; unambiguous characters |

Verified in Chromium (`type-specimen.html`, `screens/type-specimen.png`): every Vietnamese subset
loads (Be Vietnam Pro ×4 weights, Inter, JetBrains Mono), all tone marks and stacked marks render
(Ấ Ầ Ẩ Ẫ Ậ Ộ Ợ Ữ Ự Đ ₫) with no collisions at line-height 1.12.

**Hierarchy** (from the DESIGN.md scale, desktop → mobile via `clamp`):

| Token | Size | Weight | Line height | Tracking | Use |
|---|---|---|---|---|---|
| `--text-display` | 64 → 40 px | 700 | 1.12 | −0.025em | Home hero H1 only |
| `--text-h1` | 48 → 32 px | 600 | 1.14 | −0.022em | Page titles (broker H1) |
| `--text-h2` | 40 → 28 px | 600 | 1.16 | −0.02em | Section heads |
| `--text-h3` | 32 → 24 px | 600 | 1.22 | −0.015em | CTA bands, broker section heads |
| `--text-h4` | 24 px | 600 | 1.3 | −0.01em | Sub-sections |
| `--text-title` | 20 px | 600 | 1.35 | −0.01em | Card titles |
| `--text-title-sm` | 16 px | 600 | 1.4 | 0 | FAQ rows, step labels |
| `--text-lead` | 18 px | 400 | 1.6 | 0 | Section intros |
| `--text-body` | 16 px | 400 | 1.625 | 0 | Marketing body (VN reads better at 16 than 14) |
| `--text-small` | 14 px | 400 | 1.55 | 0 | Dense product UI, cards |
| `--text-caption` | 13 px | 400–500 | 1.5 | 0 | Meta, footer, notes |
| `--text-micro` | 12 px | 500–600 | 1.34 | 0.06em caps | Table headers, eyebrows |
| `--text-num-display` | 44 → 32 px | 600 | 1.08 | −0.025em | Stat numbers, calculator result |
| `--text-num-md` / `-sm` | 16 / 14 px | 500–600 | 1.4 | 0 | Table figures, inline prices |
| `--text-button` / `--text-nav` | 15 / 14 px | 600 / 500 | 1 | 0 | Buttons / nav links |

Rules: maximum weight 700 (display only); headings 600; never set Vietnamese headings below
line-height 1.12; use `text-wrap: balance` on headings; numbers always in `.num` (Inter + tnum).

## 5. Space, layout, shape

- 4 px base; tokens `--space-1 … --space-16`; section rhythm `--space-section` (56 → 80 px).
- Containers: `--container-page` 1280 px (marketing), `--container-wide` 1440 px (tables/apps);
  gutters 24 px desktop, 16 px mobile. Header 64 px.
- Grids: 12-column mental model; broker detail = main + 380 px rail (`8/4`); cards 3-up → 2-up → 1-up.
- **Radii (BackCom shape language, softer than Binance):** 6 tags · 8 small inputs · **10 buttons and
  inputs** · 14 menus/small cards · **18 cards** · **24 hero panels and CTA bands** · pill for chips
  and segmented controls.
- **Signature shapes:** the *return arcs* (concentric open circles ending in small arrowheads, 10–20 %
  opacity, used once per page in hero/CTA bands) and the *ticket notch* (semicircle side cut-outs +
  dashed tear line) reserved for referral-code and voucher components.
- Elevation is flat: depth comes from surface steps (page → surface-1 → surface-2). Shadows only on
  floating panels (`--bc-elev-2`) and the hero CTA glow (`--shadow-cta`).

## 6. Components

Reference implementation: the inline CSS of `mockups/home-v2.html` and `mockups/broker-v2.html`.

**Buttons** (height 40, large 48, radius 10, 15/600):
- *Primary*: gold fill, ink text; hover `--color-cta-hover`, press `--color-cta-press` + 1 px down;
  disabled `--color-cta-disabled`. One primary per view region (hero, card, row group).
- *Secondary*: surface-2 fill, `--color-edge-soft` border, ink text.
- *Ghost*: transparent, ink-2 text, surface-2 on hover (nav "Đăng Nhập", "Hướng dẫn").
- *Link*: accent colour, 600, underline on hover, trailing arrow icon.
- Icon buttons 40 × 40, radius 10, hairline border. Focus: 2 px `--color-focus` outline, 2 px offset.

**Cards:** surface-1, 1 px hairline, radius 18, padding 20–24. Inside an alternate section
(surface-1 band) cards step up to surface-2. Featured card: gold-edge border (`--color-accent-edge`)
plus a faint gold top wash. Hover for clickable cards: border to accent-edge, translate −2 px.

**Tables (rates, broker list):** card container; header row surface-2, 12 px caps 600 ink-dim;
rows 13–16 px vertical padding, hairline separators, hover surface-2; first column = logo + name or
mono symbol; figures right-aligned in `.num`; the recommended column gets `--color-accent-faint`
background and ink 600 text (not gold text); "Live" badge = up-soft pill with pulsing dot; wide
tables scroll horizontally inside the card with a "kéo ngang" hint. Mobile broker list collapses each
row to logo + name + rate + one action.

**Navigation:** sticky 64 px header, translucent page colour + blur, hairline bottom. Links 14/500
ink-4 → ink on hover/active. Right cluster: theme toggle, language, ghost "Đăng Nhập", primary CTA.
≤ 1080 px: hamburger opens a full-height drawer with icon + label rows and stacked CTAs. Promo bar
above the header: surface-1, 40 px, bolt tile + one gold figure + link. Broker pages add a sticky
sub-nav with a 2 px gold underline on the active anchor.

**Chips & segmented controls:** pill, 32–36 px, surface-2 + edge-soft border; selected chip =
accent-soft fill + accent-edge border; segmented control selected = gold fill + ink text. Badges:
22 px, radius 6, neutral (surface-3), gold (accent-soft + accent), up (up-soft + up).

**Forms:** inputs/selects 44 px, radius 10, surface-2 fill, edge-soft border; focus = accent border
+ `--shadow-focus`; labels 12/600 ink-dim above the field; range slider = 6 px track, gold fill to
the value, 22 px gold thumb with a page-colour ring; numeric inputs use the number face, right-aligned.
Error = `--color-alert` border + message; success = `--color-success`.

**Calculators:** inputs left, result right (stack on mobile); the result lives in a well
(`--color-well` dark / surface-3 light) with the monthly figure in num-display gold (ink in light
theme) and the yearly figure in ink; an equation line underneath (`10 lot × $7.96/lot · Vàng`);
comparison bars where the selected option is gold and others `--color-edge`; a disclaimer line closes
the card.

**Referral code ticket:** surface-2 ticket with notches, label 11.5 px, code in JetBrains Mono 18/600,
dashed separator, gold "Sao chép" action that confirms "Đã chép".

**FAQ:** hairline-separated rows, tabular index number, 16/600 question, plus icon in a 28 px tile
that rotates to × and turns gold-soft when open.

**Disclosures:** risk notice uses warn-soft background + warn-edge border + amber icon, 13 px text,
always visible in the footer and next to broker CTAs.

## 7. Iconography

- **UI glyphs (interim set, `icons/`)**: 77 icons on a 24 px grid, 2 px live-area padding, 1.75 stroke,
  round caps and joins, `currentColor`. One detail per icon uses `var(--icon-accent, currentColor)`:
  set `--icon-accent: var(--color-accent)` for the two-tone gold look, or leave it for one colour.
  Use inline `<svg><use href="#bc-name"/></svg>` with `_sprite.svg`, or the single files.
  `_manifest.json` lists name, group and where each icon is used.
- Sizes: 16 (inline), 20 (default), 24 (feature lists), inside 40–56 px tiles for cards.
- **Feature icons & illustrations**: generated from `ICON-PROMPTS.md` (soft 3D, satin gold + warm
  graphite, same camera and light). They replace the current lime 3D images. Until they exist, the
  interim SVG in a gold-soft tile fills the slot (as in the mockups).
- Partner/broker logos are shown as supplied, on a white rounded square, never recoloured.

## 8. Imagery

- 3D renders: one object or a tight group, satin gold + graphite, plain dark background, no text in
  images. Article covers: dark plate with a gold return-arc (prompt H16) and the title set in HTML.
- People: real customer/author photos only (circular avatars, 2 px page-colour ring when stacked).
- Charts: graphite panels, gold for the primary series, `--color-series-2` for comparison, green/red
  only for price direction; grid lines `--color-chart-grid`.
- Existing lime artwork (article covers, `eco-*.webp`) must be regenerated before launch; the mockups
  still show three current covers, which is the visible gap.

## 9. Motion

150 ms colour/border transitions (`--default-transition-duration`), 300–400 ms `--ease-out-expo` for
bars and number changes, 2 px hover lift on clickable cards, no parallax, no auto-playing marquees on
mobile. Respect `prefers-reduced-motion` (tokens set durations to 0).

## 10. Do / Don't

**Do**
- Use one gold primary CTA per region and gold for the single figure that matters.
- Put every number in the number face with tabular figures; right-align table figures.
- Keep the IB disclosure and CFD risk line next to sign-up CTAs.
- Switch gold text to deep gold (`#805B00`) or ink in light theme; keep gold *fills* identical in both.
- Use the return arcs at most once per page; use the ticket notch only for codes/vouchers.
- Test every new screen at 375/390 px with no horizontal scroll, and in both themes.

**Don't**
- Don't use Binance yellow `#FCD535`/`#F0B90B`, BinanceNova/BinancePlex, rotated-square/diamond
  marks, "SAFU"-style slogans or Binance illustrations.
- Don't make whole tables, every badge or every button gold: a 10-row broker list with gold rates, badges and buttons reaches 30+ gold items; keep gold to the featured row's CTA.
- Don't use green/red for anything except price direction or money received/missed.
- Don't set gold text on white or light surfaces.
- Don't add mesh/aurora gradients, glassmorphism or neon glows (the v1 lime glow style is retired).
- Don't push Vietnamese headings below 1.12 line-height or above weight 700.
- Don't recolour or redraw partner logos.

## 11. Re-skin notes (for the team applying v2 site-wide)

1. Replace `assets/css/tokens.css` with `tokens-v2.css` (all 163 v1 token names exist, values change;
   the two `--lightningcss-*` build artefacts are not carried over). `--color-brand-lime/mint` now
   resolve to gold so legacy references follow automatically.
2. Copy `docs/brand/fonts/inter-var-*.woff2` to `assets/fonts/` and add the three Inter `@font-face`
   rules from `fonts-v2.css` to `assets/css/fonts.css` (T0). Add a `.num` utility to components.css.
3. Radii values grew (buttons 10, cards 18): check any component that hard-coded geometry around
   the old 8/12 px.
4. Replace `assets/img/brand/backcom-icon.svg`, favicons and `logo-backcom.png` with the chosen
   concept's files (`favicon.svg`, `app-icon.svg` exports at 180/192/512).
5. Swap lime-specific effects (`.bc-hero-glow`, `.bc-hero-dots`, lime gradients in CTAs) for the
   return-arc motif and flat surfaces.
6. Regenerate article covers and 3D images from `ICON-PROMPTS.md` before launch.
