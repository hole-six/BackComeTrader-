# screens — layout spec for a 1:1 behavioural rebuild (Signal + Market Structure)

These are the reference geometry and visual roles measured live at a desktop size of 1440 × 900. In the hub, the iframe is 1440 × 850 because the 50 px bottom tab bar sits below it. The phone measurements are at 390 × 844.

BackComTrader keeps the geometry and behaviour but applies its own tokens: the gold accent on a near-black canvas, its fonts and its icons. Rebuild call/put, buy/sell and long/short with BackComTrader's green/red semantic tokens, not Turtle's hex values.

Evidence:
- `shots/` (file names below)
- `signal-session-driver.json` (layout-metrics-desktop, sidebar-scroll), `structure-session-driver.json` (layout-metrics-desktop, mobile-390), `mobile-signal.json`
- `src/sig_styles.css`, `src/ms_styles.css`

Obligation ids are `HUB-signal-structure-N` in LEDGER.md.

## Hub frame (both tabs)

- The hub shell shows the tool full-bleed above a fixed bottom tab bar, about 50 px tall. Its eight items (icon + label) are Chart, Signal, Market Structure, Phân tích, News, Training, Quant, and a "More" item. The active item has a tinted background and a top highlight.
- At 390 px the tab bar shows Chart, Signal, Structure (shortened label), Phân tích, News, Training and More. Quant moves into More.
- BackComTrader version: these tools live under `/tools/signals` and `/tools/structure` in the normal site shell, with the site's own nav. A bottom bar is only needed if the tool hub is rebuilt as an app.
- Shots: `nav-Signal.png`, `nav-Market_Structure.png`, `sig-14-mobile-board.png`.

## A. Signal — asset page (`/tools/signals/<slug>`)

### Desktop grid (1440 × 850 frame)

```
┌ header 54 ─────────────────────────────────────────────────────────────────────────────┐
│ ‹  BTC  ● $59,744  +0.12%  [⚠ note]                         [▥ fundamentals] [↗ chart] │
├ watchlist 45 ──────────────────────────────────────────────────────────────────────────┤
│ [+ Add BTC] [+]  (pills…)                                                         [☰]  │
├──────────────────────────────────────────────────────────────┬─4─┬─ sidebar 320 ───────┤
│ chart label "Bitcoin 1H · State: SIDEWAYS" (top-left chip)   │   │ MULTI-TF STATE       │
│                                                              │ r │  card + gauge        │
│                   1H candles + volume + markers              │ e │ LARGE TAKER TRADES   │
│                                              price scale │cd│ │ s │  slider + 5 rows     │
│                                                              │ i │ MACRO STATE badge    │
├ 4 px resize (panel height) ──────────────────────────────────┤ z │ LIQUIDATION PRESSURE │
│                                                              │ e │  canvas 95 px        │
│                                                              │   │ CROWD POSITIONING    │
│                                                              │   │ OPTIONS POSITIONING  │
│                                                              │   │ RELATED NEWS (scroll)│
├ trade panel (default 140 px) ────────────────────────────────┴───┴──────────────────────┤
│ [▮ Open signal (1)] [▤ Signal history (182)]                                           │
│ SIDE  ENTRY  PRICE  STOP  PNL %  PNL R  OPENED  HOLD                                   │
├ footer 51 ─────────────────────────────────────────────────────────────────────────────┤
│        Note: automated, may be wrong, not investment advice.                           │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

#### Header (54 px, panel bg, padding 8 × 16)

- Left side:
  - back chevron (32 px hit area);
  - symbol, 16 px, weight 680;
  - live price, 14 px, weight 600, tabular figures, with a 9 px pulsing green dot before it;
  - daily change, 13 px, weight 600, green/red/grey;
  - a warning "note" button, 74 × 34: amber text on amber at 8 %, radius 4, padding 6 × 9, 12.5 px weight 560.
- Right side:
  - an outline link with icon (muted text) to fundamentals;
  - a primary-tinted link (accent text on accent at 13 %) to the chart tool;
  - both 34 px tall, radius 4.

#### Watchlist (45 px, padding 6 × 20)

- Add button: 90 × 26, green tint, radius 6, 12 px.
- "+" button: 30 × 26, accent tint, 18 px glyph.
- Pills: radius 6, 12 px, panel bg, 1 px border. The active pill uses the accent border, a tinted background and weight 600.
- The ☰ manager button (34 × 32) is right-aligned.
- The picker panel is fixed-position and up to 440 px wide.

#### Chart area

- The 1H pane fills the area.
- The chart label is a chip in the top-left corner (10, 6): 11 px, weight 600, padding 7 × 10, radius 6, translucent bg. It reads "Bitcoin 1H · State:" followed by the coloured state (green / red / amber `#f0b35e` / muted).
- A small "TV" attribution mark sits bottom-left. BackComTrader keeps the Lightweight Charts attribution as its licence requires.
- The countdown label sits right under the last-price label on the price scale: 10 px, weight 600, padding 2 × 6, radius 6, white on green or red at 92 %.
- The 4H and 1D panes exist below the 1H pane in a 60 / 40 split, but this view hides them.

#### Resize handles

- 4 px wide.
- They show col-resize or row-resize cursors and are highlighted while dragged.

#### Sidebar (panel bg, padding 12, scrolls)

- Section headers: 10.5 px, weight 680, upper-case, muted.
- Section order and heights at 415 px content width:
  - multi-TF 243;
  - taker trades 254;
  - macro 72;
  - liquidation 189;
  - positioning 189;
  - options 217;
  - news 431.
- Multi-TF card:
  - padding 12, radius 6, 3 px coloured left border;
  - label 13 px with a coloured ● (bold);
  - detail line in muted text;
  - chips row, centred, gap 6: chips 11 px, weight 600, padding 2 × 8, radius 6, tinted 18 %;
  - a semicircle gauge (SVG viewBox ~200 × 110) with five 16 px arcs (red, dark red, amber, olive, green; the active arc is 18 px and fully opaque, the others 45 %);
  - a white needle with a hub dot;
  - two tiny captions, "strong down" left and "strong up" right.
- Taker trades:
  - title with a count chip;
  - "≥ $250K" label (accent) plus a full-width range input;
  - rows 28 px (padding 5 × 0, 1 px separators, 12 px tabular): time (muted), venue badge (amber pill), ▲ / ▼ arrow, amount right-aligned in green or red;
  - a link row underneath.
- Macro: the title carries a badge pill (11 px, weight 600, radius 10, tint 18 %); a link sits below.
- Liquidation:
  - title with the ratio (11 px, green = short-heavy, red = long-heavy);
  - a summary line;
  - a 95 px canvas (radius 6);
  - a legend "▮ Long (below price)" in red and "▮ Short (above price)" in green.
- Positioning and options:
  - key/value rows of 28 px (12 px), with values in green / red / neutral;
  - a title badge (11 px, weight 700, radius 4);
  - a link row at the end.
- News: 5 items with padding 10 × 0, a link title (13 px) plus muted meta; the last line is a search link.

#### Trade panel

- Panel bg. Its height is the `--panel-h` variable (default 140, persisted). Its body scrolls.
- Tabs (36 px): 12 px, weight 500. The active tab has accent text on accent at 13 % and a 2 px accent bottom border. Counts are muted.
- Table:
  - `th` 10–11 px, upper-case, muted, padding 8 × 12, sticky;
  - `td` 13 px, tabular, padding 8 × 12;
  - numeric columns right-aligned;
  - LONG green / SHORT red at weight 600; PnL green / red;
  - a "show more" button is centred under the history table.

#### Footer

- 51 px, page bg, centred 13 px muted text with bold fragments.

#### Modals

- Risk note:
  - a centred card about 620 px wide on a dark backdrop;
  - header with a warning icon, title and ×;
  - body paragraphs, a bulleted list and a "disclaimer" heading;
  - closes on ×, backdrop click or Esc.
- Indicator manager (hidden entry): a centred card with an active list, an "add" disclosure, a type picker, parameter inputs, a colour input and an Add button.

Shots: `sig-01-loaded.png`, `sig-03-risk.png`, `sig-04-hist.png`, `sig-05-hist-more.png`, `sig-06-picker.png`, `sig-07-picker-search.png`, `sig-08-wl-added.png`, `sig-09-resized.png`, `sig-10-ind-modal.png`, `sig-11-sidebar-bottom.png`.

### Phone (≤ 768 px; measured at 390 × 844)

The page scrolls as one column. The page is 2 434 px tall.

1. Header, 40 px. The daily change is hidden and the two actions become icon buttons (58 px group).
2. Watchlist strip, 45 px, horizontally scrolling. The ☰ button is pinned left (sticky). Pills become flat 11 × 14 cells with separators; the active pill gets a 2 px accent left border. The inline × is visible (two-tap remove), and "+" is a large 22 px cell.
3. 1H chart, y 85, height 44 vh (371 px, minimum 260). Vertical drags scroll the page.
4. Trade panel, y 456, auto height; its body is capped at 60 vh with internal scroll. Tabs and table scroll horizontally.
5. Sidebar, y 564: all seven sections at full width (366 px content).
6. Footer, 88 px.

The resize handles are hidden, and number inputs are 16 px so iOS does not zoom.

Shots: `mob-sig-asset-0.png` … `mob-sig-asset-2800.png`.

## B. Signal — board (`/tools/signals`)

### Desktop

- Header (57 px):
  - title "Signals — multi-asset" and a subtitle line;
  - on the right, four icon + label links: notifications (bell), big tape, perp radar, market structure.
- Below the header: a one-line risk-note link, then a search input (40 px, icon inset 38 px, radius 4, panel bg, 1 px border) at the full content width (1 144 px).
- Sections:
  - each section heading is 11 px, weight 680, upper-case, muted;
  - each section holds one table, 1 142 px wide.
- Tables:
  - `th`: 10.5 px, weight 600, muted, padding 9 × 10, tinted bg; clickable to sort, with an ▲ / ▼ state class;
  - `td`: 13 px, weight 600, padding 10, row height 45.
- Row contents:
  - symbol column: a ☆ / ★ toggle (12 px) before the symbol, with the long name as a muted second line;
  - side badges: LONG / SHORT / FLAT, 11 px, weight 700, padding 2 × 7, radius 4, tint 10 % plus a 30 % border;
  - glyphs: ↑ green, ↓ red, → amber, — muted;
  - multi-TF label: ● plus upper-case text;
  - sparkline: 72 × 24 (the column is 125–144 px wide);
  - the header of the sparkline column holds a 7D / 30D / 1Y picker.
- Under each table: a "show N more ↓" button (radius 4, 1 px border, 13 px). "Coming soon" text sits in the last section.

### Phone

- Header 55 px; search 366 px wide.
- Each table keeps all columns and scrolls horizontally. The perp table is about 820 px wide.
- The range picker is hidden.
- Shots: `desk-sig-board.png`, `sig-12-board.png`, `sig-13-board-scrolled.png`, `mob-sig-board-0.png`, `mob-sig-board-900.png`.

## C. Market Structure (`/tools/structure`)

### Desktop (1440 × 850 frame)

```
┌ header 128 (panel bg) ─────────────────────────────────────────────────────────────────┐
│ ▮▮ Market Structure  [BTC▾] [15m▾] (Axis) [📖]  [Footprint][CVD][Big Tape] | [OB Spot][OB Perp] │
│ [Liq ▾]  Tape ≥$5.0M ═══●══  ☑ GEX lv  ☑ Vol  ☐ GEX History (range▾)                  │
│ [▼ below flip] [NEG_GEX @live]  SPOT  NET GEX  0DTE  CALL GEX  PUT GEX  P/C  FLIP  MAX PAIN  PIN  ATM IV  1σ  VANNA  CHARM │
├──────────────────────────────── main grid: 1fr | 270 | 280, 1 px gaps ──────────────────┤
│ chart 888 × 702                          [⛶]│ GEX PROFILE   net $x │ STRIKE PROFILE ~23h │
│  left badges: P -34.3M, HVL, 1σ, 2σ, FLIP…  │  diverging bars      │  table (6 cols)     │
│  candles + bubbles + levels + VPVR          │  legend               │ (GEX HISTORY list) │
│                                             │ REGIME  → positioning │ LEVEL BEHAVIOR      │
│  LiqVol histogram (bottom 18 %)   cd badge  │  5 gauges + house +   │  shares + note      │
│                                      [Fit]  │  verdict              │ NET DOLLAR buy−sell │
│                                             │ BIG TAPE ≥$5.0M       │  diverging bars     │
│                                             │  list + link          │  updated HH:mm:ss   │
└─────────────────────────────────────────────┴──────────────────────┴─────────────────────┘
```

#### Header (128 px) in three bars

- Command bar, 8 × 6 offset:
  - brand: accent icon plus "Market Structure", 13 px, weight 680;
  - dropdown buttons: 58–60 × 32, bg panel2, 12 px, weight 600, radius 4, padding 5 × 9, with a caret;
  - guide button: an icon-only 32 × 32 square;
  - layer buttons: 30 px tall, 10.5 px, weight 600, radius 4, padding 5 × 6, muted on panel2; the "on" state is accent text on accent at 13 %;
  - groups are separated by a muted "|", and the liquidity group starts a new row on desktop.
- Status bar, y ≈ 48:
  - the Liq ▾ button (shows "Liq · n ▾" when on);
  - a slider label (11.5 px, weight 500) and a 100 px range input;
  - checkbox toggles (11 px, weight 600, muted); the history range dropdown appears inline once GEX History is on.
- Metric bar (42 px, padding 6 × 10, wraps, right-aligned):
  - two badges (12 px, weight 700, padding 2–3 × 7–10, radius 4–6, tint 15 % plus a 1 px coloured border);
  - stats as stacked pairs: key 9.5 px, weight 600, upper-case, muted; value 12.5 px, weight 600, monospace. Value colours: green/red for signed values, amber for FLIP, purple for MAX PAIN.

#### Main grid

- Columns `1fr 270px 280px`, 1 px gaps drawn by the border colour (bg #283041 shows through).
- The panes use the page bg.

#### Chart pane

- Focus button (30 × 32) at top-right; "Fit" button (50 × 26, accent text, grey tint) at bottom-right above the time axis.
- Overlays:
  - level lines and left badges (14 px tall, radius 3, 10 px weight 700 monospace);
  - VPVR bars at the left edge;
  - tape bubbles, liquidation bubbles, heatmap bands and order-book ladders pinned at the right plot edge;
  - countdown badge on the price scale.
- CVD and Δ sub-panes appear below the price pane at 120 px and 90 px.
- The LiqVol histogram fills the bottom 18 % of the price pane.

#### Side panes

- Pane headers: 34 px, panel2 bg, 10.5 px, weight 700, upper-case, muted, with the right-side `small` in accent at 8.75 px.
- List rows are 18 px: a price label (10 px, monospace) and a bar track with a centre line. The spot row is highlighted and auto-scrolled into view.
- Regime strip:
  - a grid of cells (83 × 49), each with a label, a 4 px bar with a coloured marker, a value and a sub-text;
  - a house-exposure card (264 × 85, out of scope);
  - a verdict line (11 px, weight 600, amber or grey).
- Big Tape list rows (19 px, 10 px monospace): date, time, BUY/SELL (green/red), price, $ (coloured), venue (muted).
- Strike table: header 10 px on panel2, cells 10 px with padding 1 × 3, strike coloured by side, touch % coloured.
- Level behaviour: one line of four bold coloured shares plus "N tests" and a muted note.
- Net dollar: the same bar list as GEX profile, followed by "updated HH:mm:ss" (muted).

#### Menus and modals

- Liquidity menu: a 250 px floating card with group titles, checkbox rows, the Liq Flow slider and a note. It closes on outside click, Esc or scroll.
- Guide: a modal card with an icon title, ×, and a scrollable body. Its h3 headings have a 3 px accent left rule.
- Focus mode: the header becomes fixed, only the chart shows full screen, and Esc exits.

Shots:
- `ms-01-loaded.png`, `ms-02-guide.png`, `ms-03-tf1h.png`, `ms-04-eth.png`, `ms-05-spy.png`, `ms-06-spy-etf.png`, `ms-07-gld.png`
- `ms-08-fp.png`, `ms-09-fp-lenses.png`, `ms-10-fp-deltavol.png`, `ms-11-cvd.png`, `ms-12-tape-off.png`, `ms-13-obspot.png`, `ms-14-obperp.png`, `ms-15-liqmenu.png`
- `ms2-liq-*.png`, `ms2-gexlv-off.png`, `ms2-vol-off.png`, `ms2-gexhist-3d.png`, `ms2-gexhist-7d.png`, `ms-20-focus.png`

### Phone (≤ 900 px; measured at 390 wide inside the hub)

The page scrolls. The document is 2 500 px tall.

1. Header, 166 px. Bars wrap with 6 × 8 gaps. The layer buttons and the stats row are single-line horizontal scrollers (the stats row is 773 px wide); separators are hidden.
2. Chart, y 166, 82 dvh of the frame (649 px, minimum 360). Price-axis drag is disabled and vertical swipes scroll the page.
3. Column 2, y 816, 809 px: GEX profile list 230 px, regime strip at natural height, Big Tape list 240 px.
4. Column 3, y 1 625, 854 px: strike table (max 280 px with scroll), level behaviour, net dollar list 230 px.

Shots: `ms-21-mobile.png`, `ms-22-mobile-700.png` … `ms-22-mobile-2800.png`.

## D. Motion and states (both tabs)

- The live price flashes green or red on each tick (colour transition 0.3 s). The dot before the price pulses (2 s loop).
- Countdown labels fade to 15 % opacity while the crosshair is near them.
- The history panel animates its height through the `--panel-h` variable.
- Gauge arcs change opacity over 0.3 s.
- Loading text "Loading…" and empty states:
  - no open signal;
  - no history;
  - no trades at or above the threshold;
  - no GEX data;
  - no flow data;
  - "start recording" for GEX history.
- Errors:
  - "Error loading news";
  - "Could not load liq data";
  - the structure banner messages for rate-limit, reconnect, no data and server error;
  - stale-book tooltips.
- Hidden or paused tabs stop all motion (sockets closed) and catch up on resume.
