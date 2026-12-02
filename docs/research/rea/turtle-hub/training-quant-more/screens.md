# screens — layout for a 1:1 behavioural rebuild (BackComTrader brand)

Measured 2026-12-02 in our own headless Chromium on port 9363, at desktop 1440×900 and phone 390×844 / 768×1000. Screenshots are in `shots/`; they are evidence only and must not be reused as assets. Sizes are CSS px. The **layout and behaviour** are what we keep. Colours, fonts, icons and copy follow BackComTrader's DESIGN.md tokens (yellow brand on near-black), never the reference palette. The reference palette is listed only so the token mapping can be checked: bg `#0e1116`, panel `#161b22`, panel2 `#1c2230`, border `#283041`, text `#e6e6e6`, muted `#8b95a5`, up `#26a69a`, down `#ef4444`. In our rebuild the up/down candle colours stay green/red, and the accent becomes our yellow.

## 0. Hub shell and bottom tab bar (where these tools live)

- **Desktop (≥769 px).** The page is a vertical flex box. On top is the tool area (`main#frames`, flex 1, 850 px high at 900 px viewport). At the bottom is the tab bar: 50 px high, `--panel` background and a 1 px top border.
  - Tabs, left → right: Chart · Signal · Market Structure · Phân tích · News · **Training** · **Quant** · `⋯ Khác`. The seven tabs share the width equally (194 px each at 1440). Each button is 40 px high, with the icon and label side by side, and the label at 13 px.
  - "Khác" is a narrow 54 px button at the far right.
  - Active tab: text colour = text, plus a 2 px accent bar at the top, inset 18 % on both sides.
  - Evidence: shots/hub-replay.png, driver-hub.json `tabbar`.
- **Phone (≤768 px).** The icon sits above the label, label 9 px. Tabs: Chart, Signal, **Structure** (short name), Phân tích, News, Training, then Khác (42 px). **Quant leaves the bar** and appears inside Khác (it is `mobileOnly` there). Each tab is about 51 px wide at 390 px. Evidence: shots/hub-mobile-390.png, driver-hub.json `mobile-tabbar`.
- **Khác popover.** Absolutely positioned 8 px from the right edge, 6 px above the tab bar. Style: panel2 background, 1 px border, 12 px radius, 5 px padding, min-width min(184 px, 100vw−16), shadow `0 8px 28px rgba(0,0,0,.5)`.
  - Rows, in order: the header "CÔNG CỤ KHÁC" (uppercase muted); `📲 Cài đặt app` (only when the PWA install prompt is available); Quant (phone only); Tài chính; BĐS; Wiki; Blog; the notification row (`🔔 Bật thông báo` / `🔔 Thông báo` / `🔕 Thông báo bị chặn`, hidden when push is unsupported); `⚙️ Cài đặt`.
  - A full-screen transparent scrim closes the popover.
  - BackComTrader shows only the rows for tools we have.
  - Evidence: shots/hub-more.png.

## 1. Training — desktop 1440×900 (`stacked` layout, the default)

The CSS grid `#app` has columns `1fr 320px` and rows `56px minmax(150px,1fr) 6px auto`.

1. **Header (row 1, spans both columns).** 56 px high, panel background, 1 px bottom border. Content is a single non-wrapping line that scrolls horizontally (3 px scrollbar) with a 6 px gap. Left → right:
   - title "Training" (14 px/600);
   - `▯ Trade` (sidebar toggle);
   - `?` help;
   - three custom dropdown buttons: `BTC ▾`, `5m ▾`, `HTF Off ▾`;
   - `HTF2 Off ▾`;
   - the layout select `▤ 2 dòng`;
   - `⛶ Y` (reset price scale);
   - `Nến ▾` (bar style);
   - `Phiên` (session lines, toggle button);
   - **`▶ Play`**, an accent-filled button that becomes `⏸ Pause`;
   - `Step`;
   - the speed select `20×`;
   - `📡 Demo Live`, which becomes `⏹ Thoát Demo`;
   - a datetime-local input;
   - `Jump`, `Random`, `Stop`;
   - the status pair `No position` / `$10,000.00`;
   - the right-aligned LIVE badge `LIVE BTC $59,770.5` (only in live mode).
2. **Main chart (row 2, column 1).** Lightweight Charts candles plus a volume histogram. The 42 px left drawing rail sits at the left edge. A floating, draggable favourites bar sits bottom-centre. While loading, the chart shows the centred text `Loading BTC 2026…`. The right offset is 30 bars, and the visible window is the last 500 bars.
3. **Resizer (row 3).** 6 px high, with a 30×2 grip that turns green on hover. Drag it to resize the HTF row. Its height is persisted.
4. **HTF row (row 4).** Holds the HTF and HTF2 panes side by side; collapsed when both are off. Each pane has a caption ("HTF 1h", "HTF2 4h") and its own volume.
5. **Aside (column 2, rows 2–4).** 320 px wide, scrolls vertically. The sections are collapsible headers (UPPERCASE 11 px muted with a `▾` at the right):
   - **PLACE ORDER.**
     - Segmented control `Market | Limit | Stop` in three equal columns, 34 px high; the active one is filled.
     - Rows, each with an 80 px label column and an input: `Size USD` [1000], `Trigger` [price] (Limit/Stop only), `SL` [stop loss], `TP` [take profit].
     - The text "Auto khối lượng theo Risk % (cần SL)" with a right-aligned two-way pill `Vốn gốc | Vốn hiện tại`.
     - Six equal chips: `0.3% 0.5% 0.7% 1% 2% 3%`.
     - A risk info line and a preview line, each 11 px.
     - **BUY (B)** (green) and **SELL (S)** (red) side by side, each 50 % wide and 34 px high.
     - **FLAT (F)**, full width and grey.
     - The position box, a panel2 card with 11 px text: "Flat — right-click / long-press chart để đặt limit/stop · kéo đường SL/TP để dời", or the position details.
   - **PENDING ORDERS (n)**: rows `LIMIT L @63988.48 $2000  SL…/TP…  ✕`.
   - **INDICATORS**: type select, a params input with the hint placeholder, and `+ Add`; the hint line ("Period (e.g. 20)"); the full-width `Chỉ báo custom / Pine` button; then the list of active indicators (colour dot, label, ⚙, ✕).
   - **HTF INDICATORS** and **HTF2 INDICATORS**: the same controls, plus the hint "Áp lên pane HTF. Bật HTF ở thanh trên để xem."
   - **CLOSED TRADES (n)**: win/loss tinted rows, newest first, at most 50: `BTC L 65866→65181 (SL)` / `đóng 2026-06-17 15:30` / `-$111.92`.
   - **FEES & SLIPPAGE**: `Fee % per side` [0.04], `Slippage bps` [2], and the note "Applies vào market entry+exit. SL/TP hit cũng tính slippage."
   - **SAVED SESSIONS**: `Save current`, then the list (`BTC 4 trades -$6.29` / local date-time / `↺ ✕`).
6. **Layouts.**
   - `cols` (▥ 2 cột): grid `var(--colMain) 6px var(--colHtf) 320px`. The column resizer is 6 px with an ew-resize cursor; the minimum column is 200 px. The fraction is saved per layout.
   - `cols3` (▥ 3 cột): turns HTF (1h) and HTF2 (4h) on if they are off, and stacks HTF and HTF2 vertically in column 3.
   - When HTF is off in a column layout, the grid becomes `1fr 320px` and the splitter is hidden.
   - Evidence: TR2779-2870, shots/hub-replay.png.
7. **Overlays.**
   - Toast: bottom-centre, fades after 1.8 s.
   - Context menu (`#ctxMenu`): rows with 6 px/10 px padding and 6 px radius; separator rows are muted with a top border.
   - **Stop → stats modal**: a grid of 14 cards (label 10 px uppercase, value 16 px coloured), then 4 charts in a 2×2 grid (Equity, Drawdown, P&L distribution, R-multiple distribution), then the trades table. `Close` at the top right.
   - **Chart settings modal**:
    - A 140 px left nav with four tabs: `Theme | Nến & Màu | Scale & Grid | Khác`. The active tab is in the accent colour on a 13 % accent tint.
    - The pane area scrolls, with max-height 58vh.
    - Panes:
      - Theme: preset, Nền, Text.
      - Nến & Màu: bar style; up/down, border, wick and volume colours, each with a `↺` reset; "Hiện border nến".
      - Scale & Grid: price scale Normal / Logarithmic / Percentage / Indexed to 100; grid and border colours; vertical/horizontal grid.
      - Khác: volume bars, last price line, "Đường phiên Á/Âu/Mỹ", crosshair Normal (free) / Magnet (close) / Magnet OHLC.
    - Footer buttons: `Reset view | Cancel | Apply`.
   - **Help modal**: a centred card with the guide sections.
   - **Custom indicator modal**: the shared chart editor.
   - Evidence: shots/replay-stats.png, shots/replay-settings.png, shots/replay-custom.png.

## 2. Training — phone (≤768 px)

- Grid: one column, rows `min-content minmax(140px,1fr) 6px auto 92px`.
- **Header** wraps into three fixed lines:
  - line 1: symbol/TF/HTF/HTF2, one line that swipes horizontally;
  - line 2: play and draw controls (horizontal scroll);
  - line 3: Jump/Random/Stop and status (100 % width, 11 px).
  - The title is hidden. Controls are 32 px high, 12 px text.
- The **aside** becomes a right drawer: fixed, 88vw wide (max 360 px), slides in with a 0.2 s transform, sits over a backdrop, and opens with `Trade`.
- **Bottom action bar** (92 px, z-index above the drawer), so play and orders always stay reachable:
  - `KL $ [−] [1000] [+]`. The ± step is 100. Holding a button repeats it after 400 ms, then every 90 ms.
  - Chips `500 1k 5k`.
  - `BUY` `SELL` `FLAT` (market only).
  - `▶` and `⏭`.
- HTF panes: the `mobileHtfLayoutSel` choice is `2 cột` (split) or `3 hàng` (rows), each with its own persisted height. Desktop layouts are forced to `stacked`.
- Evidence: replay CSS `@media (max-width:768px)`, TR2869-2920, TR5256-5300.

## 3. Quant — desktop 1440×900

- **Toolbar** (panel background). Its controls wrap onto three lines at 1440:
  - Line 1:
    - `Quant` title in the accent colour;
    - nav tabs `Backtester` (active pill), `📖 Docs`, `↗ Manual Replay` (link to Training);
    - `Symbol [BTC · 2017-26 ▾]`, a searchable picker;
    - `Order flow [Không dùng footprint ▾]`;
    - `TF [1h ▾]`;
    - `From [01/01/2024]`, `To [12/31/2024]`;
    - `⇥ Latest`;
    - `[Range… ▾]` (YTD, 1 year, 2 years, 3 years, 5 years, Max);
    - `Initial $ [10000]`.
  - Line 2:
    - `Slip(%) [0.05]`, `Fee(%) [0.02]`;
    - `Swap/Funding [Lịch sử (nếu có) ▾]`, `Funding(%/8h) [0.01]`;
    - the link button `0,01% / vòng`;
    - `Risk(%) [1]`;
    - icon buttons `Sweep`, `Matrix`, `Stats`, `Market Lab`, `History`, `Import .js`.
  - Line 3: `↺ Reset`.
- **Strategy bar.** In order:
  - `Strategy [✎ (current draft) ▾]`;
  - icon buttons save / save as / versions / delete / reload template / undo / redo;
  - `≡ Format`, `</> Compile`;
  - **`▶ Run`**, accent-filled; it becomes a red `⏹ Stop` while running;
  - `📈 Apply to Chart`, `⚙ Debug`;
  - the checkbox `step every bar`;
  - right-aligned muted text "Chạy 100% trong trình duyệt — code không rời máy bạn".
- **Status line**, 12 px: "Sẵn sàng. Chọn symbol + Run. ⚡ Strategy JS (instant, không cần load)." Below it come the results, e.g. "Xong trong 0.2s (path slow). 490 lệnh."
- **Workspace.** Split left/right with a draggable divider; the width is persisted.
  - Left: the code editor (about 600 px, line numbers, dark theme).
  - Right: the price chart with trade markers, the equity chart, and the strategy params table (`fast  default 10`, …).
  - Evidence: shots/hub-quant.png, shots/quant-run.png.
- **Session Stats modal.** Opens automatically after a run. Inset 30 px, with a header of title + `Chiều [Long + Short ▾]` + `✕`. Sections, in order:
  1. Strategy Results band.
  2. CHARTS, as a 2-column grid of cards: Equity Curve (Buy & Hold and ATH markers checkboxes), Drawdown (%) (with a ≥ % threshold input), Run-up/Drawdown timeline, Underwater duration distribution, P&L distribution, R-multiple distribution, MAE and MFE distributions, a Duration-vs-growth scatter, and Edge half-life (rolling-Sharpe window).
  3. PERFORMANCE, RISK-ADJUSTED, DRAWDOWN & PAIN, PER-SIDE STATS table, TAIL & DISTRIBUTION, TRADE BEHAVIOR, VS BUY-HOLD BENCHMARK, ALPHA / BETA, TRADE CLUSTERS (K=4) table, TRIPLE-BARRIER OUTCOMES, ML HELPERS. These are tile grids: label 10 px uppercase, value 15 px.
  4. Strategy × Market Regime: K-means tiles, the entry-regime table, the meta-labeling filter (WR threshold 50 %, `Áp dụng Meta-Filter`), and HMM (`Chạy HMM Analysis`).
  5. TIME PATTERNS: a day-of-week × UTC-hour heatmap (metric select) and a monthly returns grid (year × month + Σ year).
  6. MONTE CARLO percentiles.
  7. Robustness & Depth Tests: MC (variant, block size, paths, `Chạy lại MC`, spaghetti chart, stats table), Null test, IS/OOS table, WFA, Permutation, CPCV/PBO, Noise injection, Param sensitivity.
  8. The full trades table: `# Open Close Side Size Entry Exit PnL Fee Net R Hold Barrier Reason`.
  - Evidence: driver-quant2.json `session-stats-text`, `session-stats-tables`.
- **Other modals.** Each uses the same frame: header + ✕ (`.modal-close`). They are:
  - Parameter Sweep (tabs `Standard Sweep | True Walk-Forward`);
  - Robustness Matrix (strategy checklist, symbol groups with counts "Crypto (1/6)", TF and period pickers, objective, portfolio weighting);
  - Market Lab (date range synced with the toolbar, tool cards);
  - History (filter, search, sort, `Lưu backtest hiện tại`, `So sánh đã chọn`, `Xóa auto-save`, rows with ☆ pin and ☐ compare);
  - Strategy Versions;
  - Strategy Diff (side-by-side).
  - Evidence: src/quant_dom.html modal headers.
- **Phone.** Quant is reached from Khác. Top-level desktop visits redirect into the hub, and phone visits stay standalone (inline gate at 769 px).

## 4. Khác → Cài đặt (full-screen overlay)

- `position:fixed; inset:0`, bg colour, flex column.
- **Top bar** (panel background): title `Cài đặt` and a `✕` (closes with history.back).
- **Body.** Sections with uppercase muted headers:
  - **GIAO DIỆN**
    - Row "Giao diện sáng" (sub "Đổi giữa nền sáng và tối"). Right side: a ☀️/🌙 icon and a 46×27 switch (radius 14; the knob slides; the on state uses the accent).
    - Row "Icon Rùa AI" (sub "Hiện nút 💬 trợ lý AI ở góc màn hình"), with a switch.
  - **KHÁC**: three link rows with a chevron:
    - "Sync thiết bị" / "Đồng bộ cài đặt giữa các máy";
    - "Hướng dẫn dùng" / "Giới thiệu các công cụ & mẹo";
    - "Báo lỗi / Góp ý" / "Gửi phản hồi tới nhóm phát triển".
    - Each opens a nested full-screen overlay. Back returns to Cài đặt.
- Evidence: shots/hub-settings.png, shots/hub-settings-light.png, driver-hub.json `settings-open`.

## 5. Khác → Thông báo modal (opened from "Bật thông báo")

- Full-screen `#notifModal`.
- **Top bar**: `🔔 Thông báo`, a red `🔕 Tắt hết` (only when subscribed) and `×`.
- **Tab strip**, scrolling horizontally. Each tab is at least 74 px, 13 px/600, with a 2 px green underline on the active tab and a `●` dot when the tab has selections. Tabs: `🟢 Tín hiệu`, `⏰ Giá`, `📐 Chỉ báo`, `💥 Thanh lý`, `🦈 Cá mập`, `⚡ Sự kiện`, `📜 Lịch sử`.
- **Body** (14 px/16 px padding):
  - a description line;
  - card checkboxes (`.mtf`);
  - a search box (16 px font, so iOS does not zoom);
  - "Đã chọn: n · bỏ hết";
  - group headers (CRYPTO / HÀNG HÓA, CỔ PHIẾU VN, CỔ PHIẾU MỸ, COIN SPOT);
  - checkbox rows: symbol in bold plus a name on the right. Liquidation and whale rows also carry a threshold select from ≥$100K to ≥$5M.
  - The Giá and Chỉ báo tabs show an add form (symbol select + level input / TF + kind; direction pills; a full-width blue "Thêm cảnh báo") and a list of rules with a red `×`.
- **Footer**: `Huỷ` (grey) and `Lưu` (green), each 50 %, 13 px padding, 10 px radius.
- Evidence: shots/hub-notif-*.png, HUB2309-2420.

## 6. Wiki (Quartz static site inside the hub)

- Three columns on desktop:
  - left sidebar: site title "Turtle Trading Wiki", search button, dark-mode and reader-mode toggles, and the explorer tree "Nội dung";
  - centre article: breadcrumbs, title, body;
  - right sidebar: "Sơ đồ" local graph (canvas), "Mục lục" TOC, "Liên kết ngược" backlinks.
- Home ("index") lists 🧭 navigation pages and 📚 concepts by domain, with counts: Meta 69 · Triết học 168 · Thống kê 112 · Tâm lý 115 · Rủi ro 152 · Backtest 41 · Crypto 79 · Cấu trúc thị trường 83 · Hệ thống 88 · Đầu tư 62 · Vĩ mô 43 · Lý thuyết trò chơi 26 = **1 038 concepts**.
- Search opens a modal overlay with a result list and a preview.
- On phone the sidebars collapse into a top bar with a menu button.
- Evidence: shots/hub-wiki.png, shots/hub-wiki-page.png, driver-hub.json `wiki-home`.

## 7. Blog

Same reader as researched in `../../turtle-apps/LEDGER.md` #63–#76 and `../../turtle-apps-auth/LEDGER.md` READ-*. Our `/library` already exceeds it (see LEDGER BLOG-1). Evidence: shots/hub-blog.png.
