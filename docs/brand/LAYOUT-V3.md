# Layout v3: "Gold Vault"

**Status:** binding for every page layout from 2026-12-02 (docs/DECISIONS.md, "Layout redesign v3").
**Why:** the owner says the site still looks like backcom.io. The colour re-skin (BRAND.md v2) kept backcom.io's
composition, so anyone who knows backcom.io recognises it at first glance. v3 changes the **composition**, not
the brand. A visitor who knows backcom.io must see a different site in the first screen.

| Kept (do not change) | Changed (must change) |
|---|---|
| Every function and behaviour: calculators, forms, consult modal, copy chips, tabs, tracking hooks (`data-track*`), theme, language, cookie, disclaimer, sticky CTA | Composition and section order |
| Data, facts, copy facts, rates and formulas | Grid system (12-col + asymmetric bento) |
| Gold BackComTrader tokens in `assets/css/tokens.css` (colours, fonts, number face) | Component shapes (bigger radii, layered panels, pills) |
| Muse 3D icons and scenes (`assets/img/icons3d/`, `docs/brand/muse/MAPPING.md`) | Header, mega menu, mobile menu and footer structure |
| SEO wiring: canonical, hreflang, JSON-LD, Markdown twins (`data-md-skip`) | Hero archetype (centred display + instrument) |
| Supported brokers = Exness, XM, Vantage only (`src/config/brokers.mjs`) | Section heads, card grids, list patterns |

The reference implementation is the homepage (`src/pages/home/home-v3.mjs`, `assets/css/pages/home-v3.css`,
`assets/js/pages/home-v3.js`) and the v3 chrome (`src/layout/chrome.mjs`, section "v3 chrome" of
`assets/css/components.css`). Copy their classes and patterns. Do not re-create backcom.io's patterns listed in
the tables below.

---

## 1. The five things that make backcom.io recognisable (never repeat them)

1. **The left-copy / right-card hero.** H1 + lead + 2 buttons + 3 stats on the left, a framed widget on the right.
2. **One full-width floating header bar** with the links centred inside it, and a promo bar on top.
3. **Uniform 3-up card grids with 18 px radius**, every section built the same way: left H2 + sub, right "see all" link.
4. **The broker network tree** (chips wired to a "Backcom.io" hub node) and the orbit/cycle diagrams.
5. **The footer**: logo + intro left, CTA right, then 5 equal link columns and a risk paragraph.

v3 answers each of them: a **centred display hero with an instrument underneath**, a **header of detached islands**,
an **asymmetric bento grid with numbered section heads**, **timelines and pricing triptychs instead of diagrams**,
and a **brand-panel footer**.

## 2. Grid

### 2.1 Containers

| Token (components.css, v3 block) | Value | Use |
|---|---|---|
| `--v3-wrap` | `min(1240px, 100% - 2 * var(--v3-gutter))` | Marketing content |
| `--v3-wrap-wide` | `min(1360px, 100% - 2 * var(--v3-gutter))` | Instruments, bento, tables |
| `--v3-gutter` | 16 px (< 640) · 24 px (≥ 640) · 32 px (≥ 1280) | Side gutter |
| `--v3-col-gap` | 16 px (< 1024) · 24 px (≥ 1024) | Grid gap |

Use `.v3-wrap` / `.v3-wrap--wide` (`margin-inline: auto; width: var(--v3-wrap)`). Never let a page scroll
horizontally at 375 / 390 px.

### 2.2 12-column grid

`.v3-grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: var(--v3-col-gap); }`
Spans: `.c-12 .c-8 .c-7 .c-6 .c-5 .c-4 .c-3`. Tablet (640–1023) collapses to 6 columns (`c-8/7/6/5` → 6,
`c-4/3` → 3). Phone (< 640) is 1 column, except tiles marked `.c-pair` which stay 2-up.

Preferred splits (pick asymmetric ones, avoid 6/6 for copy + visual):

| Split | Use |
|---|---|
| 7 / 5 | Section head (H2 left, lead right, aligned to the baseline) |
| 8 / 4 | Article body + rail, broker detail body + sticky rate rail |
| 5 / 7 | Visual-first rows (visual on the right takes the larger share) |
| 4 / 4 / 4 | Pricing triptych only |
| 3 × 4 | Stats band, small facts |

### 2.3 Bento grid (asymmetric)

`.v3-bento { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); grid-auto-rows: minmax(132px, auto); gap: var(--v3-col-gap); }`

| Tile | Span (≥ 1024) | Tablet | Phone | Content |
|---|---|---|---|---|
| `.b-xl` | 7 cols × 2 rows | 6 × 2 | full | Flagship (chart, broker terminal, lead article) with a live preview |
| `.b-lg` | 5 cols × 2 rows | 6 × 2 | full | Second feature with a Muse scene |
| `.b-md` | 4 cols × 1 row | 3 × 1 | full | Feature with Muse icon 64 px + 2 lines |
| `.b-sm` | 3 cols × 1 row | 3 × 1 | half (`.c-pair`) | Shortcut: icon + title |
| `.b-wide` | 8 cols × 1 row | 6 × 1 | full | Horizontal strip (tabs, chips, app store row) |

Rules: one `b-xl` per bento; the row pattern must not be symmetric (e.g. `xl+lg`, then `md+md+sm+…`); tiles
carry a 64 px+ Muse icon or a real preview, never an empty icon tile.

## 3. Shapes and surfaces

### 3.1 Radii (larger than backcom.io's 8 / 12 / 18)

| Token | Value | Use |
|---|---|---|
| `--v3-r-xs` | 10 px | Inputs inside panels, small tags |
| `--v3-r-sm` | 14 px | Buttons that are not pills, list rows |
| `--v3-r-md` | 20 px | Inner panels (the "inset" of a layered card) |
| `--v3-r-lg` | 28 px | Cards, bento tiles, mega panel |
| `--v3-r-xl` | 36 px | Hero instrument, brand/CTA panels, bottom sheet top corners |
| pill | 999 px | Nav pill, CTAs, chips, segmented controls |

Buttons are **pills** everywhere in v3 (`.v3-btn`, height 48, large 56, mobile 52).

### 3.2 Layered glass panel (the v3 card)

A v3 card is two layers: an outer **frame** (`.v3-panel`, radius 28, 1 px hairline, subtle top highlight, deep
soft shadow) holding one or more **insets** (`.v3-inset`, radius 20, one surface step up or down). The number
or preview sits in the inset; the label and action sit on the frame. This "frame + inset" is the v3 signature; a
flat single-surface card is the backcom.io look.

```css
.v3-panel { border-radius: var(--v3-r-lg); border: 1px solid var(--color-hairline);
  background: linear-gradient(180deg, color-mix(in srgb, var(--color-surface-2) 86%, transparent), color-mix(in srgb, var(--color-surface-1) 92%, transparent));
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--color-ink) 7%, transparent), var(--v3-shadow);
  -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); }
.v3-inset { border-radius: var(--v3-r-md); background: var(--color-well); border: 1px solid var(--color-hairline); }
```

Featured panel (`.v3-panel--gold`): a 1 px gold-edge ring (`--color-accent-edge`) plus a gold wash from the top
(`--color-accent-faint`), never a solid gold surface. Glass is allowed only on panels that float over a scene or
a gradient (hero, header, sheets); on plain page background use the opaque gradient above.
`prefers-reduced-transparency: reduce` removes the blur.

## 4. Typography for display

All sizes come from tokens.css; v3 only changes how they are used.

| Role | Token | v3 rule |
|---|---|---|
| Hero H1 | `--text-display` (44 → 84 px) | **Centred**, max 14 words, 2 lines on desktop, one gold-gradient keyword (`.v3-gold`) |
| Section H2 | `--text-h1` (30 → 48 px) | One step bigger than backcom.io's H2; left in a 7/5 split or centred over a bento |
| Section index | 12 px mono caps | `01 /` + eyebrow above every H2 (`.v3-kicker`) |
| Card title | `--text-h4` 24 px | Bento and pricing cards |
| Big numbers | `--text-num-display` via `.num` | Terminal results, stats band (gold for the single key figure only) |
| Lead | `--text-lead` 18 px | Max 60ch, `--color-ink-4` |

Display headings use `letter-spacing: -0.035em`, `text-wrap: balance`, line-height ≥ 1.08 (≥ 1.12 when the
line has stacked Vietnamese marks).

## 5. Spacing

| Token | Value | Use |
|---|---|---|
| `--v3-sec` | `clamp(72px, 9vw, 136px)` | Vertical space between sections (backcom.io used 56–80) |
| `--v3-sec-sm` | `clamp(48px, 6vw, 88px)` | Between a band and the next section |
| head → body | 40 px (desktop) · 28 px (phone) | Section head to its grid |
| panel padding | 28 px (desktop) · 20 px (phone) | `.v3-panel` |
| inset padding | 20 px · 16 px | `.v3-inset` |

## 6. Section archetypes

| Id | Archetype | Structure | Replaces (backcom.io) |
|---|---|---|---|
| S1 | **Display hero** | Trust chips row → centred H1 → centred lead → centred CTA pair → full-width instrument (terminal, search, table preview) → slim ticker. Muse scene behind with parallax | Left copy / right widget hero |
| S2 | **Numbered head** | `01 / Eyebrow`, H2 (7 cols) and lead + link (5 cols, bottom-aligned) | Left H2 + sub, right link |
| S3 | **Bento** | S2 head + `.v3-bento` | 3-up card grids |
| S4 | **Timeline** | Horizontal rail with huge outlined numerals and Muse icons, no card frames; connector line fills gold on reveal; vertical on phones | 3 step cards |
| S5 | **Pricing triptych** | 3 columns, the middle one raised (`--gold`), rows of facts with hairlines, one CTA per column | Long broker tables / tab lists |
| S6 | **Stats band** | Full-bleed band, 3–4 big numbers split by vertical hairlines, one gold | Stats inside the hero |
| S7 | **Two-pane FAQ** | S2 head on top; questions as rounded accordion rows in the left pane (8 cols); a sticky gold help pane on the right (4 cols: Muse `bc-ic-faq`, contact rows, consult CTA) | Side heading + contacts left, single list right |
| S8 | **Split CTA** | `.v3-panel--gold` 6/5: copy + quick picks + CTAs, Muse scene on a lit ring stage | Wide CTA band with grid lines |
| S11 | **Duel** | Two facing panels (dim "without" vs raised gold "with"), VS medallion, shared switch on top, meters | 3-column yes/no tables |
| S12 | **Spec sheet** | Sticky intro + scene left (5 cols); hairline index rows right (7 cols): big figure, title + text, icon | Uniform stat/feature cards |
| S13 | **Spotlight + feed** | One large featured quote panel + a chat-window feed of alternating bubbles | Testimonial masonry |
| S9 | **Rail page** | 8/4: content left, sticky rail right (rate card, TOC, CTA) with v3 panels | Same idea, but restyle as layered panels with the rail first on mobile only where the CTA matters |
| S10 | **Index list** | Large rows (title + meta + arrow), hover reveals a thumbnail | Card walls |

Alternate the section background between page canvas and a **band** (`.v3-band`: surface-1 with top and bottom
hairlines). Never put two bands next to each other.

## 7. Hero archetype (S1) in detail

1. **Trust chips** (pill chips, 32 px): avatar stack + "10K+ trader", payout cadence, "Đối tác IB chính thức".
2. **H1**, centred, `--text-display`, one keyword in `.v3-gold` (the gold gradient text).
3. **Lead**, centred, 60ch.
4. **CTA pair**: gold pill (primary) + ghost pill; on phones they stack full width.
5. **Instrument**: the page's main tool at full width, in a `.v3-panel` with radius 36. Home: the Rebate Terminal.
   Broker hub: the 3-broker terminal / search. Tools hub: the tool switcher. Blog: search + topic chips.
6. **Slim ticker** (36 px) under the instrument: live/dated figures in the number face, separated by dots.
7. **Muse scene** behind the instrument (`bc-hero-*`), large, low contrast, with pointer/scroll parallax
   (max 12 px, transform only; off under reduced motion and on coarse pointers).

The first screen at 1440 × 900 must show 1–4 and the top of 5. At 390 × 844 it must show 1–4 and the first
instrument card peeking in.

## 8. Motion

| Pattern | Spec |
|---|---|
| Reveal | Existing `data-rv` (core.js). v3 adds `data-rv="rise"`: 24 px rise + fade, 640 ms `--ease-out-expo` |
| Parallax | `[data-v3-parallax="depth"]` on scene layers: `translate3d` by pointer offset × depth (≤ 12 px) and scroll × 0.08; rAF-throttled |
| Numbers | Spin (skew + blur, 700 ms) for calculator results; count-up for stats (core.js `data-countup`) |
| Hover | Tiles lift 4 px and the frame border warms to `--color-accent-edge`, 200 ms |
| Menus | Mega panel: opacity + `scale(.98)` → 1, 220 ms. Bottom sheet: `translateY(100%)` → 0, 320 ms expo, scrim fade |
| Timeline | Connector fills gold left → right when the section enters, 900 ms |
| Reduced motion | All of the above off (tokens set durations to 0; JS checks `prefers-reduced-motion`) |

## 9. Header v3 (structure)

```
┌ utility row (36 px, full-bleed, hairline bottom) ────────────────────────────────────────────────┐
│ ● LIVE  Exness $7.96/lot · XM $18/lot · Vantage $18/lot · Exness Turbo +5% →     [VI ▾] [☀/☾] │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
  [logo island]          ( Trang Chủ  Backcom ▾  Sản Phẩm ▾  Công Cụ ▾  Blog  Liên Hệ ▾ )        [Đăng Nhập] [Nhận Hoàn Phí →]
                          └─ floating centred pill, glass, 52 px ─┘                               └─ CTA cluster (pills) ┘
```

- Three **detached islands**: logo (no container), the nav pill (centred, glass, radius 999), and the CTA
  cluster (ghost "Đăng Nhập" pill + gold "Nhận Hoàn Phí" pill). backcom.io has one bar containing all three.
- The **utility row** carries the rate ticker (Exness, XM, Vantage from data) and the Exness Turbo link (the old
  promo bar, same `#ldtb` id, close button and expiry), the language switcher and the theme toggle.
- **Mega menu** = a large panel (up to 960 px wide, radius 28) with two zones: a grid of items with **Muse 3D
  icons in 56 px tiles**, and a **featured card** on the right (Muse scene + one gold CTA). The rebates mega keeps
  its broker sub-panel (`[data-sub]`, `data-active`).
- **< 1024 px:** utility row shows the ticker only; main row = logo + gold CTA pill (icon-only < 380 px) + menu
  button. The menu opens a **bottom sheet** (radius 36 top corners, grip, scrim, max-height 86 dvh) with a quick
  grid of the 3 brokers, accordion groups, and a footer row with language + theme.
- Hooks that must stay: `details[data-bcnav]`, `data-bcnav-bar` (hover open), `details[data-bc-drawer]`,
  `.bc-nav`, `.bc-dr-list`, `.bc-hd-theme [data-bc-theme-toggle]` + the drawer toggle, `.bc-lang*`, `#ldtb`,
  `#ldtbClose`, `.bc-header`.
- The slim `chrome: 'app'` header (chart, library) is owned by the chart-hub work and is not part of v3 yet.

## 10. Footer v3 (structure)

1. **Brand panel** (`.v3-panel--gold`, radius 36): logo, a display line ("Mỗi lot đều quay về ví bạn"), the
   footer CTA (gold pill) and a ghost "Đăng ký tư vấn" pill; return-arc motif on the right.
2. **Socials row**: three large tiles, Facebook, YouTube, Telegram (handles from DECISIONS.md), each a pill
   tile with icon, network name and handle.
3. **Link columns**: the existing footer columns (ids `ftnav-*` kept) in a 4-col grid + an info column.
4. **Trust / legal strip**: "Đối tác IB chính thức" chips of the 3 supported brokers (backcom.io's Myfxbook / Trustpilot pages are not linked, DECISIONS "NO backcom.io anywhere"; our own review links show here once they exist), risk warning (always visible, warn
   styling), copyright, cookie settings button (`data-cookie-settings`).

## 11. Mobile patterns

| Pattern | Rule |
|---|---|
| Instrument cards | Horizontal scroll-snap row with a 24 px peek of the next card; shared controls stay above the row |
| Bento | Single column; `.b-sm` tiles pair 2-up |
| Timeline | Vertical rail, nodes on the left |
| Pricing triptych | Swipe row (scroll-snap) with the featured column first |
| Menus | Bottom sheet, 52 px rows, 44 px minimum touch targets, safe-area insets |
| Sticky CTA | Existing `[data-sticky-cta]` bar (home), shown past the hero and hidden over the broker section |
| Type | Display 44 px, H2 30 px; centred hero copy stays centred |

## 12. Page types: backcom.io had X → v3 does Y

### 12.1 Home (`/vi`, `/en`): reference implementation

Owner feedback of 2026-12-02 (docs/research/layout-v3/OWNER-FEEDBACK.md) is binding for every row below.

| backcom.io had | v3 does |
|---|---|
| Left copy + right calculator with the 10-broker network tree | Centred display H1 + full-width **Rebate Terminal**: 3 broker cards (Exness, XM, Vantage), one shared lots slider, per-card account type, monthly/yearly result and CTA. No network tree |
| Hero stats in a row under the CTAs | Trust chips above the H1 + a separate **stats band** lower down |
| "Mọi Công Cụ Trader Cần" 6 tool cards, 3-up | **Bento** "Trung Tâm Giao Dịch BackComTrader" (chart XL tile with live preview and hub tab strip, library LG with scene, tools / AI / app MD, ecosystem strip, compare SM) |
| "Backcom là gì" cycle diagram + 3 step cards | Intro left + a tilted **rebate slip** right (50 lot × the first broker's $/lot, countup), then a **frameless timeline**: huge outlined numerals on a gold rail, Muse icon per step, no cards |
| Vertical list of 10 brokers + "Hướng dẫn nhanh" card (code `backcomio`) | **Pricing triptych** of the 3 brokers (Exness raised, gold rate inset, code chip `bc1000`, CTA), then a **guide studio**: 3 large broker tabs over a two-pane card (identity + rate left, guide steps right) |
| "Có Và Không Có Hoàn Phí" 3-column table | **Duel**: a pill lots switch on top; a dim hatched "Trực tiếp / KOL" panel (struck-through items, empty meter, $0) facing a raised gold BackComTrader panel (big figure, full gold meter, 4 checked items, CTA), split by a VS medallion. Stacks good-first on phones |
| "Vì sao chọn" 4 stat cards (10+ / ∞ / 24/7 / data) + ecosystem orbit | **Spec sheet**: sticky intro with a Muse shield scene left; 4 hairline index rows right (big figure, title + text, icon), the broker row shows "3" and the 3 broker chips; "Hoàn Phí Trọn Đời". No orbit anywhere |
| "Trader nói gì" masonry marquee + Myfxbook / Trustpilot strip | **Spotlight + community feed**: one large featured quote panel left; a chat window right ("Cộng đồng BackComTrader") whose messages scroll as alternating bubbles (TwTrack kept). backcom.io's review links are not shown (DECISIONS "NO backcom.io anywhere") |
| "Trải Nghiệm Hoàn Phí Minh Bạch" app-phone section | **Removed** from the homepage |
| FAQ: side heading + contacts on the left, one list on the right | **Two-pane FAQ**: questions left, sticky gold help pane right |
| Partner CTA band | **Split final CTA** "Bắt Đầu Nhận Hoàn Phí Hôm Nay": 3 broker quick picks with their $/lot and own signup links, CTAs, Muse wallet + coins on a lit ring stage; partner row below |

### 12.2 Broker hub (`/vi/broker`)

| backcom.io had | v3 does |
|---|---|
| Left H1 + right 4-fact box | Centred H1 + the same **3-broker terminal** pattern as home (or a 3-card triptych) as the instrument |
| Sort chips + filter row + 10-row table with checkboxes | **Pricing triptych** (S5) of Exness / XM / Vantage with gold rate, payout, licences, code chip, CTA; a compact sortable table below for detail |
| Grouped rows "priority / others" | Featured column raised in the triptych |

### 12.3 Broker detail (`/vi/broker/{slug}`)

| backcom.io had | v3 does |
|---|---|
| Left identity card + right green rate card side by side | Full-width **identity strip** (logo tile 72 px, name, chips) over an 8/4 **rail page**; the rate card becomes the first item of a sticky rail of layered panels |
| Score bars (Quản lý, Spread…) | Removed (no self-scored ratings); fact chips instead |
| Sticky mini card + TOC in the right rail | Rail = rate panel (code chip, CTA) + TOC as a numbered pill list; on phones a bottom "Nhận hoàn phí" bar |
| Section after section in one column | Sections alternate canvas / band; account types as a horizontal snap row of v3 cards |

### 12.4 Compare (`/vi/so-sanh-hoan-phi-cac-san`)

| backcom.io had | v3 does |
|---|---|
| One long sortable table, then a numbered "how to use" article | **Triptych** of the 3 brokers at the top (pricing-table style), then a symbol × broker matrix in one v3 panel |
| Right rail "other tools" | Bento strip of related tools at the end |

### 12.5 Tools hub (`/vi/tools`)

| backcom.io had | v3 does |
|---|---|
| Left H1 + right "market now" widget | Centred H1 + **tool switcher instrument** (segmented pills that preview each tool live in one panel) |
| Grouped rows of image cards | **Bento** of tools (chart XL, calculators MD, calendar/hours SM) with Muse icons |
| "5-step process" cards | **Timeline** (S4) |

### 12.6 Tool page (`/vi/tools/{tool}`)

| backcom.io had | v3 does |
|---|---|
| Title block then the tool card, then article | **Instrument-first**: compact centred title, the tool in a radius-36 `.v3-panel` full width, results in insets |
| Inputs left / result right in one flat card | Inputs as a top control bar (pills, sliders), result as a big inset with the number face |
| Related tools list | Bento strip (S3, 4 × `.b-sm`) |

### 12.7 Blog index (`/vi/blog`)

| backcom.io had | v3 does |
|---|---|
| Left H1 + right search, filter panel, lead card + side list, 3-up card grid, category cards | Centred H1 + **search instrument** with topic chips; **magazine bento** (one XL lead with cover, 2 LG, the rest as an index list S10); categories as a chip cloud |
| Ad banner in the right rail | App card in the bento instead |

### 12.8 Article (`/vi/{slug}`)

| backcom.io had | v3 does |
|---|---|
| Classic title + cover + body + right rail | **Cover plate hero** (Muse cover plate, title set in HTML, centred), body 8/4 with a floating TOC pill on the left on desktop, reader votes kept |
| Related posts 3-up | Index list (S10) |

### 12.9 Static page (about, partner, community, contact)

| backcom.io had | v3 does |
|---|---|
| Left text hero + image, then stacked text sections | Centred display hero with a Muse scene, then **bento** facts and a **timeline** for history/process; forms in a `.v3-panel` with insets |

### 12.10 Legal (privacy, terms, cookie, risk)

| backcom.io had | v3 does |
|---|---|
| Plain heading + long body | Compact title band with the effective date and a print button in pills; **8/4 rail page** with a sticky numbered TOC; body max 72ch; risk callouts in warn panels |

## 13. Implementation reference (shared classes)

| Need | Use (defined in `assets/css/components.css`, "v3" block) |
|---|---|
| Containers | `.v3-wrap`, `.v3-wrap--wide`; section spacing `.v3-sec`; alternate band `.v3-band` |
| Section head (S2) | `.v3-head` > `.v3-kicker` (`<span class="v3-kicker__n">01 /</span>Eyebrow`) + `.v3-head__row` > `h2.v3-h2` + `.v3-lead` / `.v3-link` |
| Cards | `.v3-panel` (frame), `.v3-panel--gold` (featured), `.v3-inset` (inner well) |
| Buttons and chips | `.v3-btn` + `--gold` / `--line` / `--glass`, sizes `--lg`, `--block`; `.v3-chip` (+ `--glass`, `.v3-chip__dot`); `.v3-new` badge |
| Gold keyword | `.v3-gold` (gradient text; deep gold in light theme through `--bc-grad-text`) |
| Bento | `.v3-bento` > `.b-xl` / `.b-lg` / `.b-md` / `.b-sm` / `.b-sm4` / `.b-wide` |
| Reveal | `data-rv="rise"` (plus the existing `data-rv` variants) |
| Tokens | `--v3-r-xs…xl`, `--v3-sec`, `--v3-sec-sm`, `--v3-gutter`, `--v3-col-gap`, `--v3-shadow`, `--v3-hl` |
| Header / footer | `.bc-hd3-util`, `.bc-hd3`, `.bc-hd3-glass`, `.bc-hd3-pill`, `.bc-hd3-actions`, `.bc-mega3`, `.bc-mega-feat`, `.bc-sheet-*`; footer `.bc-ft3*` |

Page CSS keeps its own prefix: home `.h3-*` (`src/pages/home/home-v3.mjs`, `assets/css/pages/home-v3.css`), static pages
`.sv3-*` (`v3Layout()` in `src/pages/home/static.mjs`, `assets/css/pages/static-v3.css`), brokers `bkv3` (`src/pages/brokers/v3-layout.mjs`,
`assets/css/pages/brokers-v3.css`), promos `.pr3-*` / `.ev3`, tools `.hub3-*`. The 1024–1279 px header tightens the nav pills and
turns the CTA into an icon pill (label kept for screen readers) so the three islands fit without a horizontal scroll.
QA montages of the 16 key pages (backcom.io vs ours, 1440 and 390, dark and light) plus per-page checks (`checks.json`):
`node devtools/layout-v3-compare.cjs --ours=http://localhost:<port>` → `docs/research/layout-v3/compare/`. Screenshots: run
`node devtools/layout-v3-shots.cjs --out=../docs/research/layout-v3/<page> --ours=http://localhost:<port>/vi/<path> --src=https://backcom.io/vi/<path> --name=<page>`.

## 14. Checklist for every page

- [ ] First screen is not a left/right split; H1 is centred or the page leads with a full-width instrument.
- [ ] No uniform 3-up card grid of equal cards; use bento, triptych, timeline or index list.
- [ ] Section heads are numbered (S2).
- [ ] Cards are frame + inset, radius 28 (inset 20); buttons are pills.
- [ ] Only Exness, XM and Vantage appear in offering surfaces.
- [ ] Behaviour hooks, ids and `data-track*` attributes are unchanged; the parity suite's behavioural checks pass.
- [ ] 1440 and 390, dark and light screenshots next to backcom.io in `docs/research/layout-v3/<page>/`.
