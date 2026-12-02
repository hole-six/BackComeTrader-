# Chart on phones: audit and fixes (2026-12-02)

Owner ask: "Tối ưu điện thoại cho biểu đồ chart". Scope: /vi|en/tools/chart, its dialogs and sheets, and every hub tab.

## How it was tested

- Local build of `src/pages/chart` (+ tools/econcal for the macro band data), served by `devtools/chart-mobile-serve.cjs`.
  The server fakes a signed-in member on `/api/auth/me` and proxies every other `/api/*` call to the live site.
- `devtools/chart-mobile-audit.cjs` runs Playwright Chromium with touch emulation on 6 devices: iPhone SE 375×667,
  iPhone 14 390×844, iPhone 14 Pro Max 430×932, Galaxy S20 360×800, landscape phone 844×390 and tablet 768×1024.
  It takes screenshots of the chart, search, indicators, settings, alerts, layout, watchlist, draw and the hub tabs,
  and checks each one for overflow, targets under 40 px and text under 12 px.
- `devtools/chart-mobile-gestures.cjs` sends real CDP touch events on an iPhone 14, with the CPU throttled 4× for the
  performance step. Result: 15/15.
- Screenshots: `before/` and `after/` (`<device>-<view>.png`; every view for iPhone 14 and Galaxy S20, key views for
  the other devices). The metrics are in each folder's `audit.json`.

## Issues found → fixed

| Area | Before | After |
|---|---|---|
| Landscape phone (844×390) | Got the desktop layout: watchlist column, 46 px toolbar, status bar and 52 px site header. Chart was 543×216 px. | Phone layout for short touch screens (`(max-height:520px) and (pointer:coarse)`, same query in CSS and `isMobile()`). The site header is hidden. Toolbar and action row share one 44 px row. Hub bar is 42 px with icons next to labels. Watchlist opens as a right-hand drawer and menus as a right-hand sheet. Chart is now **844×303 px**. The Signal tab stacks so its chart stays at least 240 px tall. |
| Chart height (portrait) | 26 px status bar with 10.5 px text | Status bar hidden on phones. The data source is already the legend badge, and the time zone is in Settings. The chart gains 18 px on every phone after the larger targets below (SE 406→424, iPhone 14 583→601, S20 539→557). |
| Toolbar | Overflowed with a hard cut and no hint; pills 28 px tall, buttons 32–34 px | Still one row and never wraps. It scrolls sideways with a 32 px fade on whichever side has more (`data-ovf`; also on the action row, the watchlist chips and the dialog chip/tab strips). All targets are 40 px. |
| Safe areas | `env()` was always 0 because the viewport had no `viewport-fit=cover` | The chart page sets `viewport-fit=cover`. Header, app sides, sheets, dialogs, menus and the hub bar all pad with `env(safe-area-inset-*)` (notch, home indicator). |
| Touch | Tap flash; text and callout selectable on chart chrome | `touch-action: manipulation` on controls (no 300 ms delay), `touch-action: none` on the stage (no page scroll or zoom hijack), `user-select: none` and no callout on chart chrome, no tap highlight. |
| Gestures | Pan, pinch, price-axis drag and long-press crosshair worked (lightweight-charts). No double-tap reset. | Double-tap on the chart resets the view (time scale, auto price scale, latest bar). It only triggers with the cursor tool and when no drawing is selected. All gestures are verified by the gesture script. |
| Drawing by touch | 6–8 px hit radius; handles 4.5 px; the finger hides the point; the favourites bar covered the time axis | Touch hit radius is ×2.2 and touch handles are 7 px. Dragging a handle by touch moves it relatively (the point moves by the finger delta, so it stays visible), with a dashed crosshair guide while dragging or creating. The favourites bar is hidden on phones (the Vẽ row opens the full 44 px tool strip). The drawing layer's DPR is capped at 3. |
| Dialogs | Bottom sheets 88 dvh, close button 32×28. Inputs at 13–14 px (iOS zooms in on focus). Settings tabs wrapped to 2 lines. Checkbox rows squeezed into a 130 px column. | Full-screen sheets with a sticky 56 px header and a 44 px close button; prompts and confirms stay bottom sheets. Lists scroll inside (`overscroll-behavior: contain`) and footers are sticky. Fields are 16 px. The open dialog is pinned to `visualViewport` (height and offsetTop), so the input stays above the keyboard. Tabs are one scrolling row. |
| Header over sheets | `#main` is `isolation: isolate`, so its fixed sheets sat under the sticky site header (z 40) and the hub bar | `#main` is lifted to z 45 while a dialog, sheet or menu is open. Sheets cover the header and the hub bar. |
| Menus (timeframe, type, layout, draw, screenshot) | Small desktop drop-downs (items 34 px) | Bottom sheets on phones with a grabber and a dimmed backdrop. Items are 44 px and stars 40 px. |
| Layouts | All 44 desktop templates on a phone. The "panes on phone" choice was capped by the current template (tpl 1 offered only "1"). | Phones get a picker for 1·2·3·4 stacked panes, plus the sync toggles. Picking more panes than the template has switches to a template with that many panes. One pane is still the default. The desktop menu is unchanged (44 templates). |
| Watchlist | Bottom sheet under the hub bar; delete buttons 20 px; text 10.5–11 px | The sheet covers the hub bar. Rows are 56 px or more, delete buttons 40 px, text 12 px or larger, with a safe-area bottom. A closed sheet leaves the tab order. |
| Legend / axis | OHLC 10.5–12 px; buttons 22 px; axis labels 11 px | Text is 12 px. Legend buttons are 30 px visual with a 40 px hit slop. The axes use 12 px on phones. The MTF pill and go-live button have 40 px targets. |
| Hub bar | Labels 10 px | 12 px labels. Each tab is sized to its label, so "Structure" and "Phân tích" fit whole at 360 px, also with the Back button showing. |
| Hub tabs at 360 px | No page overflow (tables already scroll inside their box). Many controls were 26–36 px and text 9.5–11 px. | Tables at 12 px. Signal, Structure, Phân tích, News, Training, Quant, BĐS and Wiki controls are 40 px (or have a hit slop), text is 12 px and inputs are 16 px. The closed wiki drawer leaves the tab order. |
| Canvas DPR | — | Real phones size lightweight-charts canvases from `devicePixelContentBox`. Headless Chromium reports 1× for that box even on desktop, so that number is an emulation artifact. The drawing layer uses `min(3, devicePixelRatio)`. |
| Performance | — | With the CPU throttled 4×, 6 full-width pans gave 2 long tasks; the worst was 53 ms, with nothing over 100 ms. Rotation resizes the chart and drawing layer. The pause on `visibilitychange` is kept. |

## Left as is

- The site-wide slim header (account and burger buttons at 36 px) is shared chrome in components.css.
- The lightweight-charts attribution logo (35×19) is required by the library licence.
- Countdown labels on the hub module mini charts stay at 9–11.5 px (overlays beside the price axis).
- Inline text links inside sentences and table cells (tickers, sources) are exempt from the target size.
- `devtools/QA2-hub.cjs` waits for a second `.hub-group` on /vi/tools. The layout-v3 tools page has only one (live too), so the script was already stale. The page was checked by hand: no overflow at 390 px, and the chart and library links are present.
