# screens — layout of the Phân tích, News and BĐS tabs (for a 1:1 behavioural rebuild)

Measured 2026-12-02 in Chromium at **1440×900** and **390×844**, dark theme. Sources: `pages/<name>.json` (computed boxes `[x, y, w, h]`, display, grid templates, gaps, paddings, font sizes, media queries, headings, visible text), `shots/<name>-1440.png` and `shots/<name>-390.png` (first 2 400–2 600 px of each page; news pages are shot inside the hub frame). The layout below is the reference's **structure and behaviour**. The rebuild uses BackComTrader's own tokens, fonts, icons (Muse 3D set for feature slots) and copy.

## 0. Hub frame (what surrounds every tab)

- The hub page is full-height. Each tab is a full-bleed iframe above a **fixed bottom tab bar, 40 px tall, at y = 854 at 900 px height** (6 px side margin, 2 px gap).
- 1440 px: eight equal buttons of ≈ 194 px for `Chart · Signal · Market Structure · Phân tích · News · Training · Quant`, plus a narrow `Khác` (54 px) that opens a menu containing `BĐS`.
- The active tab gets a highlighted background and a 2 px top accent.
- A round assistant button (42 px) floats at bottom-right, 20 px above the bar.
- Hub URLs: `/phantich`, `/news`, `/bds`. Each child page reports its URL up, so a share link restores the exact sub-page.
- Theme comes in through `?hubtheme=dark|light` or a `{type:"hubtheme", v}` postMessage. Same-origin links are rewritten to carry `hubtheme`.
- BackComTrader equivalent: our `/tools/*` pages inside the site shell. The bottom bar is not needed unless we build a hub.

## 1. Phân tích (analysis site shell)

**Header** (`header.site-header`, sticky, 53 px at 1440):

- One flex row, padding 0 18 px, gap 12 px.
- Left: primary nav, 408 px wide, items 34 px tall with an icon and label: `Cổ phiếu` (active: tinted pill) · `Crypto` · `Cổ phiếu Mỹ` · `Vĩ mô ▾`. `Vĩ mô ▾` is a dropdown of macro pages: VN30, S&P 500, Crypto, Gold, WTI, and "Định giá chỉ số" (index valuation).
- Centre: search box, 520 × 36 px, with a magnifier icon and the placeholder "Tìm mã hoặc tên công ty…". Its dropdown holds ≤ 8 rows: icon (📈 or 🪙), bold symbol, muted name, industry tag. Arrow keys move the highlight, Enter opens the highlighted row (or the first), Esc closes.
- Right: secondary nav, `So sánh` and `Giới thiệu`.
- **≤ 720 px**: the header is 89 px. Row 1 is the nav (32 px). Row 2 is the full-width search (36 px). Padding 7/12 px. The secondary nav is hidden.

**Main container**:

- Full width. Padding 18 px 18 px 28 px (12 px 12 px 28 px on mobile).
- Detail pages (index valuation, ticker, macro) cap content at **1180 px** wide, left-aligned.

**Footer**: 11.5 px text in two lines: a research-only disclaimer, then "Cập nhật ngày <date> · About & data sources · Disclaimer · Privacy".

### 1.1 VN stock screener (`/`)

- **Hero**: H1 22 px; lead 13 px "N mã trên HOSE / HNX / UPCOM…".
- **Body**: CSS grid `282px 1fr`, gap 12 px. On mobile it is one column, gap 10 px.

**Sidebar** (`details.screener-sidebar`, open at desktop and **sticky**; collapsed `<details>` "Bộ lọc ▾" at ≤ 720 px, 44 px tall). Sections top to bottom:

1. A full-width "↺ Xóa bộ lọc" button.
2. **WATCHLIST**: a select ("— Tất cả mã —" or "Name (n)"), then six 32 px icon buttons (create, rename, delete, export CSV, import CSV, open on chart). Below them: a checkbox "Chỉ xem watchlist đang chọn" and a hint line ("Chưa có watchlist nào — bấm + để tạo" / "N watchlist đã tạo" / "n mã trong "X"").
3. **CHIẾN LƯỢC (1 CLICK)**: a select with 8 strategies. Their description shows under it.
4. **TÌM MÃ / TÊN**: a text input.
5. **SÀN**: three checkboxes in a bordered box, hint "Bỏ chọn hết = xem tất cả".
6. **NGÀNH**: a multi-select list (~6 rows visible), hint "Ctrl/Cmd-click chọn nhiều".
7. **MOAT**: five checkboxes.
8. Range pairs "từ / đến": margin of safety (with a sign hint), P/E, P/B, P/S, EV/EBITDA, ROE, ROIC.
9. Single minimums: ROA, net margin, dividend yield (range), dividend years, market cap (range), volume, D/E maximum, 5-year revenue growth, 5-year profit growth.
10. A checkbox "Chỉ FCF dương".

**Results** (`main.screener-main`):

- **Results bar**: bold "1.518 mã" on the left; on the right a muted hint ("Click cột để sort — Click ★ trong header…").
- **Table** with a sticky header, 12 px uppercase muted header labels and ~29 px rows. **21 columns**: ★ · MÃ (accent-coloured mono link) · SÀN · TÊN (ellipsis) · NGÀNH (muted link that filters) · MOAT (pill: green Wide / amber Narrow / grey None / red Xói mòn) · GIÁ · GIÁ TRỊ NỘI TẠI · BIÊN AN TOÀN % (green when ≥ 0, red when < 0, signed, 1 dp) · VỐN HÓA · VH ĐỊNH GIÁ · P/E · P/B · ROE · ROIC · BIÊN LN · CỔ TỨC · SỐ NĂM TRẢ CT · NỢ/VCSH · TĂNG DT 5Y · TĂNG LN 5Y.
- Numbers use vi-VN grouping ("1.832.838", "59,8"). The sorted header shows ▲ or ▼.
- The table scrolls horizontally inside its wrapper. A **fixed proxy scrollbar** pinned to the viewport bottom mirrors that scroll while the table is on screen.
- At 390 px the table keeps all columns and scrolls sideways. Name cells truncate.

### 1.2 Index valuation (`/dinh-gia-chi-so`, also embedded on `/macro/vn30` and `/macro/us500`)

- **Title row**: a large accent "P/E", then " — Định giá chỉ số", then a sub-line "Cập nhật hằng ngày." and a divider.
- **Card** (`section.index-pe`, 1180 px; background card colour, 1 px border, radius 10 px, padding ≈ 14/15 px). Inside:
  - H2 with a 3 px accent bar: "P/E chỉ số so với lịch sử".
  - A row: muted "So với" + 4 segmented buttons, 32 px tall: `5 năm · 10 năm (default) · 20 năm · Tất cả`. The active one has an accent fill and white text.
  - **Table**: Chỉ số (left) | Hiện tại (bold) | TB | ±1σ "lo–hi" | Phân vị "N%" with a 56 × 6 px track and a 3 × 10 px tick | Đánh giá pill (green "Rẻ so với lịch sử", neutral "Quanh mức thường", red "Đắt so với lịch sử").
  - Rows are clickable (pointer, hover tint). The selected row is tinted, with a 3 px accent inset on its first cell. The DAX row carries a small bordered "proxy" tag.
  - **Chart** below:
    - Title "<Index> — P/E" (or just the name for CAPE).
    - SVG with height = clamp(220, 0.42 × width, 320). Padding l 38 / r 10 / t 10 / b 24.
    - 5 horizontal grid lines with labels.
    - Year labels: roughly one per 90 px.
    - A ±1σ band in the accent colour at 12 % opacity, the mean as a dashed line, the P/E line 1.6 px, and an end dot r 3.5.
  - A hover crosshair and dot, with a tooltip pill at the top: "dd/mm/yyyy · P/E 12.34".
  - Legend: line "P/E", dashed "Trung bình", band "±1σ". Then a muted note "Nguồn: <link>" (+ " · trục cắt đỉnh X (date)").
- **≤ 560 px**: card padding .85/.7 rem. The ±1σ column and the percentile bar are hidden. The zone pill shows the short label (Rẻ / Thường / Đắt). The proxy tag is hidden.

### 1.3 Macro page (`/macro/<slug>`)

Inside the 1180 px article:

- **Header**: H1 20 px "VN30 — <long name>"; a meta line "Loại: … · Slug: … · Xem tín hiệu kỹ thuật →".
- A profile paragraph (13.3 px).
- An **expander** (`details`, open by default, radius 8 px). Its summary line is "🌍 Nhận định vĩ mô: <call> <horizon> · trạng thái <emoji label> · Độ tự tin N% · cập nhật …".
  - Body: a verdict card (pill "Nhận định · <call>", meta, headline, base case, then a 2-column "Vì sao / Nhận định sai nếu" (one column ≤ 640 px), then "Ngành").
  - Then: summary, key factors, a risks alert, an outlook paragraph, and a muted disclaimer.
- The index P/E card (only for vn30/us500, with title "Định giá P/E so với lịch sử").
- A link "Xem P/E 6 chỉ số …" and an info alert.
- BackComTrader replaces the AI expander with a data panel (DATA.md §1).

### 1.4 Crypto screener (`/crypto/`)

The same shell as 1.1, without the watchlist and strategy blocks.

- **Sidebar**: search, LOẠI multi-select (≈ 56 categories), moat checkboxes, ranges (P/E, real yield %/yr, market cap M$), minimums (1-year revenue, TVL).
- **Table**: 10 columns: SYMBOL · TÊN · LOẠI · GIÁ ($, 4 dp en-US) · VỐN HÓA (M$) · DOANH THU 1Y (M$) · TVL (M$) · P/E · LỢI SUẤT (%) · MOAT.
- Count "N dự án".

### 1.5 US stocks (`/us`, `/us/<SYM>`)

- **Index**: H1 "Cổ phiếu Mỹ — phân tích cơ bản"; meta "535 mã · cập nhật <ts> · lọc bên trái…".
  - A full-width symbol box: "🔍 Nhập mã Mỹ … rồi Enter".
  - The screener grid as in 1.1. The sidebar is a `<details>` with a header row "Bộ lọc ▾" and a "Xoá lọc" button.
  - 16 columns: MÃ · CÔNG TY · NGÀNH · MOAT · GIÁ ($) · GIÁ TRỊ NỘI TẠI · DCF ±% · VỐN HÓA ($5.21T) · P/E · P/B · ROE · BIÊN LN · CỔ TỨC · NỢ/VCSH · TĂNG DT · TĂNG LN. Signed % columns are coloured up or down.
  - A muted note below the table.
- **Stock page**:
  - Header + description.
  - Charts "Phân tích cơ bản 4 năm" (10+ Plotly cards).
  - "Định giá (Valuation)" card:
    - method line;
    - note;
    - a 3-tile intrinsic grid (Giá hợp lý / Giá mua an toàn (−30%) / Giá thị trường + delta badge);
    - a verdict box coloured by band;
    - an optional warning;
    - a scenario grid of 3 cards (one column on mobile);
    - a projection bar chart (blue phase 1, amber phase 2, green PV);
    - a parameters list;
    - a disclaimer.
  - Then moat (AI), "Dòng tiền & vị thế", insider sections.

### 1.6 Compare (`/compare`)

- **Hero**: H1 "So sánh cùng ngành"; lead "Pick 2–5 mã…".
- **Controls card** (radius 8 px, padding ≈ 17 px):
  - Tabs `Cổ phiếu | Crypto` (36 px).
  - Label "Thêm mã".
  - Input with a dropdown of ≤ 8 suggestions (symbol, name, industry tag).
  - Chips row "SYM ×" ("Chưa chọn mã nào." when empty).
  - Full-width "Xoá tất cả".
- **Empty state**: a card with the centred muted text "Chọn ít nhất 2 mã…", shown while fewer than 2 symbols are picked.
- **Result**:
  - A metric × symbol table (header cell = symbol link + 40-character name). The best cell in each row is highlighted.
  - Then a grid of bar charts, one per metric that has a direction. Each is 260 px tall, with a title at top-left, the value on the bar, and a dotted average line labelled "TB: x".

### 1.7 VN ticker page (`/ticker/<SYM>`)

All inside the 1180 px article:

- **Header**: a large accent symbol, then ☆, then "— <company>". Meta line "<exchange> · <industry> · Xem tín hiệu kỹ thuật →".
- A 3-line clamped profile with "Xem thêm".
- **Macro strip**: a collapsed `details`, 47 px tall.
- **Price tiles**: a 4-column grid (2×2 at 390 px):
  - GIÁ, with a coloured change pill;
  - VOLUME;
  - CAO NHẤT ⓘ;
  - THẤP NHẤT ⓘ.
- **"Phân tích cơ bản 15 năm"** (accent H2 with a bar), sub-line "Ngành: … · Chỉ số …".
  - A **2-column grid of 18 chart cards** (one column ≤ 640 px). Each card has a title "n. Name", a y-axis unit and bars or a line.
  - The current partial year is drawn in a darker, translucent bar.
  - Under each chart: "Mới nhất: X · Tăng trưởng bình quân 15 năm: Y%", then a muted 11 px help line with thresholds.
- Valuation section (same layout as 1.5).
- Overview / moat, ownership.
- **5-year technical chart**: a close-price area + an SMA 200 line, with volume bars in a second row. A link "Xem chart đầy đủ →".
- Ratios table for 4 years.
- News list: title, source, "hôm nay / hôm qua / N ngày trước / dd/mm", 200-character preview.
- A back link.

## 2. News (`news.turtletrading.vn`, its own visual shell)

- **Frame**: body width 100 %. The content column is **1040 px centred** (x = 200 at 1440), with 20 px inner padding. So cards are 1000 px wide.
- **Header** (sticky, 101 px):
  - Row 1 (58 px): brand "📰 News Hub" (16 px), then a search form, 520 × 39 px, placeholder "Tìm tiêu đề, nội dung hoặc nguồn".
  - Row 2 (42 px): **tier nav** of 10 pills, 34 px tall (padding 6/9 px, 12 px text, radius 6 px, icon + label): Trang chủ · Tin nổi bật (red accent) · Tin tức · Phân tích · Cộng đồng · Video · Repo · Dự đoán · Đề xuất đọc · Lịch sự kiện.
  - The active pill is tinted with a border.
- **≤ 640 px**: row 1 is 55 px with an icon-only brand (22 px) and the search filling the rest. The tier nav scrolls horizontally (`overflow-x:auto`, 1 001 px of content in a 390 px box), pills 38 px tall. The active pill is kept in view, but when it fits in the first screen the strip is pinned to scrollLeft 0.
- **Suggest dropdown** under the search: ≤ 8 rows (title, then the source in muted text). The highlighted row is tinted.

### 2.1 Home

1. **"Tâm điểm thị trường hôm nay"** card (radius 8 px). It is hidden when there is no data.
   - Header line: 🎯 + title.
   - Rows of 3–5 items, each: a direction square (▲ green / ▼ red / ■ grey on a tinted background), a tag chip (Vĩ mô / Crypto / Chứng khoán / Địa chính trị), then the text.
2. **"Tin nổi bật — 12 tin 24h qua"** card, red-tinted with a red border and padding 12/16 px.
   - A compact list of 5 rows: title on the left, relative time on the right ("39 phút", "1 giờ").
   - A `<details>` "▸ Xem thêm 7 tin nổi bật" that expands the remaining 7.
3. **Topic grid**: one column of 8 topic cards with a 12 px gap. Each card has:
   - a header "Topic →" linking to the topic page;
   - 5 items, each: an optional 🔥 thumbnail square (the first hot item shows a 48 px tinted tile), a tier badge (TIN TỨC / BÀI PHÂN TÍCH / CỘNG ĐỒNG / VIDEO / REPO), the title (bold, 14–15 px), and a line with source + relative time;
   - "Xem thêm →".
4. A link "Xem toàn bộ tin (gồm tin lọc)" (`?show_all=1`).
5. Footer (10 px): a "powered by" line and a compliance note ("directory of links; titles may be machine-translated").

### 2.2 Tier pages (`/tin-nong`, `/loai/<tier>`)

- Breadcrumb "Trang chủ / <Tier>".
- The same topic cards, filtered to that tier (`/tin-nong`: hot only, every item 🔥).

### 2.3 Topic / search feed (`/topic/<cat>`, `/?q=`)

- Breadcrumb.
- Meta "762 kết quả • trang 1/16".
- **Flat list**, 50 items per page, ~75 px each:
  - line 1: tier badge, category badge, ★ relevance badge, source link (filters by `source=`), relative time;
  - line 2: H3 title link to the original article (new tab, `nofollow`).
- Pager "← Trước | Sau →".
- A floating **"N tin mới"** pill appears (fixed at top centre) when the poll finds new items. Clicking it reloads.

### 2.4 Predictions (`/du-doan`)

- Breadcrumb, then an explainer paragraph (13 px).
- A **3-column grid** (≈ 325 px cards, gap 12 px) at 1000 px; **1 column ≤ 640 px**.
- Card (radius 8 px, padding 14 px, flex column, gap 10 px):
  - head chips: category + venue;
  - VI question in bold, EN question in muted text;
  - for merged markets, **tabs** `Kalshi | Polymarket` (`role=tab`, `aria-selected`);
  - pane with ≤ 5 outcome rows: a horizontal bar fill to p %, the label, then "94%" and a coloured Δ "-1";
  - a sparkline SVG (100 × 28 viewBox) with "lo–hi% / từ MM/YYYY";
  - foot: "💰 $6.4M / 24h · ⏳ YYYY-MM-DD · Mở ↗".

### 2.5 Calendar (`/lich-vi-mo`)

One card (radius 8 px, 998 px):

- **Countdown banner** (42 px): ⏳ + bold event + flag + time "T4 02/12 14:30 · còn 5h13p", right-aligned.
- **Head** (padding 11/14 px):
  - H2 "Lịch sự kiện sắp tới";
  - row 1: kind buttons `Tất cả · 🌐 Vĩ mô · 🇺🇸 Earnings · 🇻🇳 Sự kiện VN`;
  - row 2 (only for ALL or Vĩ mô): currency pills `Mọi tiền tệ · 🇺🇸 USD · …`, right-aligned.
- **List**, rows 41 px (63 px with a detail line):
  - line 1: bold "T6 04/12" + time, then flag + currency, then title, then a "còn …" chip on the next event;
  - line 2: "thực tế · dự báo · trước" (macro), "EPS dự báo … (năm ngoái …) · session · vốn hóa …" (earnings), or a note (VN events).
  - The next event row has an accent left border. Past rows are dimmed.
- Footer note naming the sources and the timezone (ICT).

### 2.6 Reading picks (`/de-xuat-doc`) — reference only (AI); grouped by date: tag "🧩 Đào sâu", "Score n", title, source, original title, rationale paragraph.

## 3. BĐS (real-estate site)

- **App bar** (`nav.bds-appbar`, 46 px, radius 8 px, bordered, inside an 18 px page padding):
  - left: brand "🏢 Bất động sản";
  - right: links `🗺 Toàn quốc` (active pill) and `📈 Xu hướng`.
  - At 390 px it is 42 px with 12–13 px text.
- **Home**:
  1. **Card "Hồ sơ tỉnh/thành (34)"** (padding 16 px, ≈ 918 px tall):
     - a sub-line;
     - centred category buttons `Giá đất (default) · Nhà riêng · Chung cư`;
     - a centred **SVG map of Vietnam** (≈ 260 × 560 px at desktop, scales to width on mobile). Provinces are filled by bucket. Dashed label boxes show "Q.Đ. Hoàng Sa (Việt Nam)" and "Q.Đ. Trường Sa (Việt Nam)" east of the coast;
     - a horizontal **legend** of 6 colour swatches + grey, with labels under it and a caption "tr/m² (giá rao, trung vị các quận)";
     - a muted explanation line;
     - a hover tooltip near the cursor (flips left near the right edge).
  2. A centred outlined button "📈 Biểu đồ xu hướng giá theo thời gian (so sánh tỉnh & quận)".
  3. H2 "Bảng giá rao theo quận/huyện".
  4. **Screener grid** `282px 1fr` (as in §1.1):
     - sidebar: reset, search ("Cầu Giấy, Hải Châu, Đà Nẵng…"), LOẠI HÌNH checkboxes, TỈNH/THÀNH multi-select (28), ranges for price, growth and rental yield with a hint "Gross ước tính…";
     - table with 7 columns: QUẬN/HUYỆN (accent link) · TỈNH/THÀNH · LOẠI (chip link) · GIÁ (TR/M²) · TĂNG GIÁ (%/NĂM) signed and coloured · LỢI SUẤT (%) · ĐỊNH GIÁ TƯƠNG ĐỐI (pill 🟢 Thuê đỡ giá / 🟡 Cân bằng / 🔴 Kỳ vọng cao);
     - count "559 chuỗi".
  5. A muted footnote that these are asking prices, not transaction prices.
- **Trend page** (`/xu-huong`, its own lighter shell: body max 1240 px, padding 16/20 px):
  - H1 21 px.
  - Sub-line 12.5 px with the definitions, source names, as-of date and series count.
  - **Bar**: a custom dropdown button (190 × 34 px; full width on mobile) with a panel of options and a separator "──── theo tỉnh ────". Then category buttons (75/77/41 px; three equal flex buttons on mobile). Empty categories are disabled, dimmed, and suffixed " —".
  - **Card** with a Plotly line chart, 540 px tall (640 px on mobile with the legend below). Hint "Click legend ẩn/hiện · double-click cô lập…".
  - **Card** with the table title "<Region> · <Cat> — mới nhất + %N năm" and a scrollable table (Tỉnh/Quận | Giá mới nhất | %N năm | Đầu chuỗi) in a 340 px-tall scroll box.
  - Footnote.
- **Province page** (`/tinh-<slug>`):
  - back link "← Bản đồ toàn quốc";
  - H1 + type line + tag chips;
  - intro;
  - "Bản đồ <province>": category buttons, district SVG with a per-province quantile legend (caption "thang riêng theo tỉnh"), a list of district links "Name ›" in a multi-column flow;
  - 13 H2 profile sections (potential, location, climate, economy, infrastructure, connectivity, health and education, safety, hazards, population, affordability, tourism and supply, investment view).
- **District page** (`/<prov>__<district>`):
  - back links;
  - H1 + province;
  - Plotly chart "Giá rao theo thời gian (tr/m²)": one solid line per category from the main portal, a dashed line from the second portal, quarterly. A note on the sources and sync dates;
  - a summary table per category (Giá mới nhất · Tăng giá %/năm "/N năm" · Đầu chuỗi · Số tin · Lợi suất · Định giá);
  - definitions of yield and verdict;
  - tag chips + description sections.

## 4. Breakpoints seen in the CSS (`pages/*.json → media`)

- `max-width: 900px`: analysis shell.
- `max-width: 720px`: analysis header goes to 2 rows, sidebars collapse to `<details>`, secondary nav hides.
- `max-width: 640px`: ticker chart grid goes to 1 column, macro verdict columns go to 1; news header goes compact and the prediction grid to 1 column.
- `max-width: 600px`: news.
- `max-width: 560px`: index P/E table goes compact.
- `max-width: 768px` (JS): Plotly legend moves below the chart on the BĐS trend page.
- `prefers-reduced-motion`: honoured.
- Light theme exists everywhere through `data-theme`.
