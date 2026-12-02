# Admin screens: rebuild spec (app.backcom.io `/admin/*`, 73 routes)

**Source.** Every screen comes from the public build manifest (`src/admin-routes.json`, 73 routes) and its downloaded
page chunk (`src/chunks/pages/admin/**`). The readable copy is `pretty/pages_admin_*.js` and the string digest is
`digest/*.txt`. No admin page was opened on the live site, so the layout below is read from code and class names, not
from screenshots. The pixel-parity step needs owner-provided screenshots (see LEDGER ADM-90).

**Text.** UI strings are quoted exactly. They are Vietnamese unless shown in English, because the source panel is not
localized (see `i18n-admin-vi.json` / `i18n-admin-en.json`).

**API.** Methods and paths are listed in `api-admin.json`.

## 0. Shell, shared components, roles

**Shell** (`src/chunks/6044-…js` module 56044, `pretty/6044-b198b706d47634e1.js:1-300`):

- Page `<title>`: `"{title} - Backcom.io"`. The default title is `"Admin Dashboard"`.
- Body `bg-background`.
- **Desktop sidebar** (`lg:` and up):
  - Fixed, `w-72`, `bg-background-light/95 backdrop-blur-sm`, `border-r border-white/5`.
  - Top bar `h-16`, `border-b`, `px-6`: logo `/images/logo-backcom.png` (120×33) followed by the text
    "Dashboard" (`ml-2 text-xl font-semibold text-white`).
  - Nav area: `px-4 py-5`.
- **Mobile drawer**:
  - `fixed inset-y-0 left-0 z-50 w-72`, slide-in `duration-300`.
  - Overlay `bg-black/80 backdrop-blur-sm`.
  - Logo 96×24, and a close button labelled "Close sidebar" (screen-reader text).
- **Top bar**:
  - `sticky top-0 z-40 h-16`, `border-b border-white/5`, `bg-background-light/95`, `px-4 sm:px-6 lg:px-8`.
  - Hamburger button, hidden from `lg:` up (screen-reader text "Open sidebar").
  - Right side: a bell button ("Notifications"; no handler) and a 1px divider.
  - User pill (`rounded-full bg-white/5 px-4 py-2`):
    - Avatar icon, then `user.name`.
    - Gold "VIP 1" chip: `bg-gradient-to-r from-amber-200 via-yellow-300 to-amber-400 text-[10px] font-bold text-black`.
    - The pill opens a dropdown (`w-56`) with one item, "Sign out", linking to `/auth/logout`.
- **Main**: `py-10`, inner `px-4 sm:px-6 lg:px-8`.
- **Nav groups**:
  - Group header: uppercase `text-[10px] font-semibold tracking-[0.14em]`, collapsible. Open groups persist in
    localStorage `admin-nav-open-v1`. The group holding the active route is forced open.
  - Item: `rounded-lg p-2 text-sm font-medium`.
    - Active item: `bg-primary text-background`.
    - Inactive item: `text-text-muted hover:bg-white/5`.
  - Items with children are collapsibles, with a chevron that rotates 90° when open. Child links are indented
    `ml-4 px-4 py-2`.

| Group | Items (href) |
|---|---|
| Tổng Quan | Dashboard `/admin` · Trạng Thái Hệ Thống `/admin/system` |
| Khách Hàng | Khách Hàng `/admin/users` · Đăng Ký Tư Vấn `/admin/consult` · Khách Nhóm Facebook `/admin/fb-leads` · Kết Nối Sàn ▸ (Crypto `/admin/user-exchanges`, Forex `/admin/user-forex-exchanges`) · Giới Thiệu `/admin/referrals` · Hỗ Trợ `/admin/tickets` |
| Tài Chính | Yêu Cầu Rút Tiền `/admin/requests` · Duyệt Ví `/admin/wallet-reviews` · Giao Dịch `/admin/transactions` · Chi Trả Crypto `/admin/crypto-payouts` · Exness Turbo `/admin/exness-turbo` · Dữ Liệu Affiliate ▸ (Nhập File `/admin/affiliate-import`, Đã Nhập `/admin/affiliate-data`) |
| Marketing | Email Marketing ▸ (Soạn Email `/admin/marketing/email`, Mẫu Email `/admin/marketing/templates`, Automations `/admin/marketing/automations`, Danh Bạ `/admin/marketing/audience`, Phân Nhóm `/admin/marketing/segments`, Xem Trước `/admin/marketing/preview`, Hiệu Suất Email `/admin/marketing/performance`) · Chiến Dịch Sàn `/admin/campaigns` · Link Theo Dõi ▸ (Link Rút Gọn `/admin/short-links`, Link Bio `/admin/bio`) · Sự Kiện & Thưởng ▸ (Sự Kiện `/admin/events`, Thống Kê Sự Kiện `/admin/events/statistics`, Vật Phẩm `/admin/inventory`, Thống Kê Vật Phẩm `/admin/inventory/statistics`, Lịch Sử Thưởng `/admin/reward-histories`) |
| Nội Dung | Academy ▸ (Khoá Học `/admin/academy`, Danh Mục `/admin/academy/categories`) · Blog ▸ (Bài Viết `/admin/blog`, Danh Mục `/admin/categories`) |
| Website | Sàn & Hoàn Phí `/admin/site/exchanges` · Video Hướng Dẫn `/admin/site/videos` · Loại Tài Khoản `/admin/site/account-types` · Bonus `/admin/site/bonuses` · Đánh Giá `/admin/site/reviews` · Bài Viết `/admin/site/posts` · Chuyên Mục `/admin/site/categories` · Ảnh `/admin/site/media` |
| Cấu Hình | Sàn Giao Dịch `/admin/exchanges` · Cài Đặt `/admin/settings` |

**Role gate** (module 56044, function `em`):

- While auth is loading, or for a user without access, the shell shows a centred spinner:
  `h-12 w-12 animate-spin rounded-full border-b-2 border-t-2 border-primary`.
- Not authenticated: `router.replace("/auth/login")`.
- `role==="editor"`: allowed only on paths starting with `/admin/site`; anything else redirects to
  `/admin/site/exchanges`. The sidebar then shows only the Website group, and the logo links to
  `/admin/site/exchanges`.
- Any other role except `admin`: redirect to `/dashboard`.
- "Root admin" is a server-side check. The UI shows the 403 message "Chỉ root admin…".

**Shared components:**

- **Page header** (module 35101):
  - Title `text-xl font-semibold text-white sm:text-2xl`.
  - Description `mt-1 text-sm text-text-muted`.
  - Actions `flex flex-wrap items-center gap-2`.
  - It also sets the document title.
- **DataTable** (module 11648):
  - Wrapper `rounded-lg border border-white/5`, horizontal scroll.
  - Optional checkbox column (`w-10`): select all or indeterminate.
  - Loading with no rows: 8 skeleton rows.
  - Error: red icon, message and a " Retry" button.
  - Empty: inbox icon plus `emptyText` (default "No data found").
  - Selected row `bg-white/[0.03]`; rows are clickable when `onRowClick` is set.
- **Pagination** (module 68476): "Showing {from} to {to} of {total} results", "Previous", "Page {n} of {m}", "Next".
  Buttons: `px-3 py-1.5 text-sm border border-white/10 rounded`.
- **Status badge** (module 56408):
  - Base `inline-flex rounded-md border px-2 py-1 text-xs font-medium`.
  - Tones:
    - success: green-500/10, text green-400.
    - warn: yellow.
    - danger: red.
    - info: blue.
    - muted: gray.
  - Default mapping:
    - success: active, approved, completed, paid, verified, done, published, delivered, ongoing.
    - warn: pending, processing, review, unverified, draft, queued, out_of_stock, scheduled.
    - danger: rejected, failed, cancelled, suspended, banned, expired, refunded.
    - info: delivery, shipping.
  - Label = Capitalised status, with underscores replaced by spaces.
- **Search box** (module 31225): placeholder "Search...", clear button "Clear search", debounce 400 ms.
- **List hook** (module 42330): filters, page, `perPage` (default 15), a debounced search, and abortable fetches.
- **Confirm dialog** (63712 / 59209): title, description, `confirmLabel`, Cancel; failures toast "Action failed".
- **Root-admin email-code step** (module 51184):
  - Text "Chỉ root admin. Cần mã 6 số gửi về email root admin; mã gắn với đúng tổng tiền và số dòng đang hiện."
  - Button "Gửi mã về email", then input "Mã 6 số" with the note "Đã gửi tới {email}. Mã có hiệu lực 10 phút."
  - Link "Gửi lại mã".
- **Count-up numbers** and a spotlight hover effect (module 2020, CSS vars `--fx-x`, `--fx-y`, `--fx-spot-color`,
  `--fx-spot-size`); motion is reduced under `prefers-reduced-motion`.
- **Fonts and colours**: tokens `bg-background`, `bg-background-light`, `text-text`, `text-text-muted`, `primary`
  (lime `#8DFF08` in the payout sparkline), and white/5 borders.
- **Dates**: `Asia/Ho_Chi_Minh`, vi-VN number format.

---

## 1. Overview

### `/admin` — Trung Tâm Điều Hành (control center)
- **Header**: title "Trung Tâm Điều Hành". Subtitle "{n} việc đang chờ xử lý." or "Không có việc nào đang chờ.". Right
  side: "Cập nhật {time}" and a "Làm mới" button.
- **Row 1, pending task cards** (each links to its queue):
  - "Lệnh rút chờ duyệt" ({count} · {sum} USDT · cũ nhất {age}).
  - "Đợt hoàn phí crypto chờ duyệt".
  - "Kết nối sàn crypto chờ duyệt".
  - "Kết nối forex chờ duyệt".
  - "Job lỗi trong 24 giờ" (sub "xem System Status").
- **Row 2, today KPIs** (with "so với hôm qua (…)"):
  - "Cashback cộng hôm nay" (USDT · n khoản).
  - "Rút đã chi hôm nay" (n lệnh rút mới tạo hôm nay).
  - "Khách mới hôm nay" (n khách đã đăng nhập hôm nay).
  - "Kết nối sàn mới hôm nay" (crypto + forex).
- **Charts**:
  - "Dòng tiền 30 ngày" (bars in/out, legend "vào … · ra …", link "chi tiết" to `/admin/transactions`).
  - "Cashback theo sàn · 30 ngày" (horizontal bars, "n khách · amount").
  - "Mới nhất" (feed: "khách mới, giao dịch, kết nối sàn").
  - "Từ trước tới nay" (cache 5 phút): Khách, Kết nối sàn đang chạy, Tổng volume, Tổng cashback, Backcom đã trả, Sàn
    tự hoàn.
  - "Volume & cashback theo tháng".
- **Widgets**:
  - **System status** strip: counts "ổn / cảnh báo / lỗi"; RAM, Đĩa, Tải, Hàng đợi, lỗi/24h; "Chờ duyệt:",
    "Phiên chưa kết nối:"; link "Chi tiết →".
  - **Google Analytics** realtime "Khách đang xem web" (30-minute bars, "người đang online", "Theo quốc gia", refreshes
    every 30 s) and a 7-day card ("người dùng · phiên · mới", "Nguồn truy cập", "Quốc gia (7 ngày)").
    When GA is not configured, a setup card shows "Chưa nối Google Analytics. Cần 3 bước một lần:".
  - **Forex** card "Forex · cả IB · 30 ngày": USD hoa hồng, deltas, stacked daily bars by broker (aria "Hoa hồng forex
    cả IB theo ngày, chồng theo sàn"), "Theo sàn" list (lot, lệnh, TK/ngày, sync age), and "Khách đã kết nối app,
    nhiều lot nhất".
- **APIs**: dashboard/home, transactions/overview?range=30d, dashboard/forex, analytics/ga, system?light=1.
- **Evidence**: `pretty/pages_admin-af6ca83c810e08ba.js:279-1100`.

### `/admin/system` — Trạng Thái Hệ Thống
- **Header**: description "CPU, RAM, mạng, cơ sở dữ liệu cập nhật 3 giây/lần, có cảnh báo âm thanh. Kết nối sàn kiểm
  tra mỗi phút." Button "Kiểm tra lại".
- **Live strip**: "Trực tiếp · cập nhật 3 giây/lần".
  - Tiles: CPU (Tải, nhân), RAM (app), Mạng (KB/s or MB/s), Cơ sở dữ liệu (ms or "lỗi"), Hàng đợi (chờ · kẹt · đĩa).
  - Range tabs 5 phút / 1 giờ / 24 giờ / 7 ngày.
  - Sound alarm: "Âm thanh: Bật/Tắt", "Nghe thử", "Tạm im 15 phút" / "Bỏ tạm im", "Bấm vào trang một lần để bật âm
    thanh". The alarm state is in localStorage `bc.sysAlarm`.
  - Alarm reasons: CPU quá tải / cao, RAM gần đầy / cao, Ổ đĩa gần đầy, Cơ sở dữ liệu lỗi / chậm, "n job kẹt quá 30
    phút", "Không gọi được máy chủ (n lần liền)". The banner "Mất kết nối — đang thử lại" shows when the server cannot
    be reached.
- **Cards**:
  - "Máy chủ" (Ổ đĩa /, Đã chạy, Node, Build).
  - "Dữ liệu & hàng đợi" (Cơ sở dữ liệu "MariaDB · SELECT 1", Redis "PING" or "Chưa cấu hình", Hàng đợi job, Job lỗi
    gần nhất).
- **"Job & lịch chạy"** table (giờ VN · đếm ngược tới lần chạy kế tiếp).
  - Columns: Job, Lần tới, Còn, Lần chạy gần nhất, 24 giờ, Bật / chạy.
  - Row actions: toggle "Tắt/Bật lịch" (confirm) and "Chạy ngay" (confirm "Chạy {job} ngay bây giờ?"; disabled with
    "Job đang chờ hoặc đang chạy").
- **"Nhật ký worker"**: filters job ("Mọi job"), level (Tất cả / Lỗi + cảnh báo / Chỉ lỗi), search "Tìm trong log…",
  "Tự cập nhật 15 giây", reload.
- **"Kết nối API sàn Crypto"** table: Sàn, Trạng thái, Kiểm API, Số theo ngày, Chi trả (API · duyệt rồi cộng ví /
  API · tự ghi / Import tay), Đợt gần nhất (CHỜ DUYỆT / đã xử lý), Khách.
- **"Kết nối Forex"**: Cấu hình (đủ khoá / chưa hỗ trợ), Kiểm kết nối, Đồng bộ gần nhất.
- **"Phiên đăng nhập"** (Binance web session):
  - States: Đang kết nối, Hết hạn — cần quét lại, Lỗi, Chưa kết nối. Fields: Đăng nhập lúc, Dùng được lần cuối, Hết
    hạn (ước), Lỗi gần nhất.
  - Buttons: "Đăng nhập bằng QR" / "Quét QR lại" (QR modal with live status texts), "Kiểm tra phiên", "Xoá phiên"
    (confirm), and "Nhập cookie / token" (modal: Cookie, Token đăng nhập, csrf header, User-Agent; "Lưu và kiểm tra").

## 2. Customers

### `/admin/users` — Khách Hàng
- **Header**: "Khách Hàng", description "Tăng trưởng, mức độ hoạt động và giá trị của khách. Bấm phễu hoặc một khách
  để lọc bảng; bấm một dòng để xem chi tiết.", button "Làm mới".
- **Overview cards** (GET users/overview):
  - "Tổng khách": count, VIP count, 30-day sign-up sparkline, "+n trong 7 ngày · +n trong 30 ngày".
  - "Hoạt động": logged in within 7 days, "% tổng", link "n khách không đăng nhập quá 30 ngày →" (sets segment
    dormant).
  - "Tiền trong ví khách": USDT total, "n khách có số dư · ví lớn nhất", link "Xem khách còn số dư →".
  - "Xác minh & bảo mật": Email đã xác minh, Bật 2FA, Liên kết Telegram.
  - "Phễu khách hàng": clickable steps; hint "% so với bước trước · bấm để lọc"; quick links "n khách mới", "n chưa
    xác minh", "n chưa kết nối sàn", "xem khách có cashback".
  - "Quốc gia": flag list.
  - "Khách giá trị nhất" ("theo cashback Backcom").
- **Filter bar**:
  - Segment chips: Tất cả, Mới 7 ngày, Chưa xác minh email, Chưa kết nối sàn, Có cashback, Còn số dư ví, Ngủ đông 30
    ngày.
  - Search-by select: "Tìm: Email" / "Tìm: Tên", with placeholders "Tìm theo email…" / "Tìm theo tên…".
  - Tier select: Mọi hạng / Basic / VIP.
  - Status select: Mọi trạng thái / Đang hoạt động / Đã khoá / Chờ.
  - Sort: Mới tham gia / Đăng nhập gần đây / Tham gia lâu nhất / Email A → Z.
  - Counter "{n} khách khớp".
  - Defaults: `sort=newest`, `searchBy=email`, `perPage=20`.
- **Table columns**:
  - **Khách**: avatar, name, email (or "No email"); email-verified and 2FA icons ("Email đã xác minh" / "Email chưa
    xác minh", "Đã bật 2FA" / "Chưa bật 2FA"); VIP chip; status badge (suspended → Đã khoá, pending → Chờ, deleted →
    Đã xoá, inactive → Ngưng); ban line "Khoá: {reason | không ghi lý do}".
  - **Quốc gia**: flag and name (Intl.DisplayNames vi).
  - **Sàn**: "{approved} sàn crypto đã duyệt / {n} kết nối · {forex} forex".
  - **Volume**.
  - **Cashback**: "Backcom trả … · sàn tự hoàn …".
  - **Số dư ví**.
  - **Hoạt động**: "Đăng nhập lần cuối {rel}" or "chưa từng", plus "tham gia {date}".
  - **Liên hệ**: Telegram, Zalo and Facebook icons; copy address.
  - **Actions**:
    - "Xem như khách" (root; opens a new tab, read-only for 30 minutes).
    - "Biên tập viên" / "Đặt biên tập" (root, with window.confirm).
    - "Chi tiết".
    - "Khoá" / "Mở khoá".
- **User detail modal** ("User details" / "Edit User"):
  - Tabs: Personal · Contact · Account · Trading · Activity · System.
  - Personal: First Name, Last Name, Gender (Male / Female / Other), Birth Date, Country (code).
  - Contact: Email, Phone, Telegram ID, Telegram Username, Email Notifications (Enabled / Disabled), Zalo, Facebook,
    Address.
  - Account: User ID, Referral Code, Referred By, Tier (Basic / VIP1 / VIP2 / VIP3), Status (Active / Inactive /
    Suspended), Role (User / Admin), Email Verified (+ at).
  - Trading: Trading Volume, Exchanges Count, Approved Exchanges, Total Backcom Cashback, Total Exchange Cashback.
  - Activity: Last Login (or "Never"), Last Login IP, Account Created, Last Updated.
  - "Signup Source" block: "Đăng ký bằng {method} · vào trang {landing}", Lần đầu / Lần cuối, or "Không rõ (vào thẳng
    App hoặc đăng ký trước 27/10/2026)".
  - Buttons: "Đổi Email", Cancel, Save Changes ("Saving...").
  - Validation messages are listed in `digest/pages_admin_users-…txt` (for example "Tier must be one of: basic, vip1,
    vip2, vip3").
- **Đổi Email dialog** (root only):
  - Shows "Email hiện tại", a warning paragraph, and the "Email Mới" field (placeholder "ten@gmail.com").
  - "Lý Do Đổi" offers preset chips (Khách Mất Email Cũ, Khách Gõ Nhầm Email, Khách Yêu Cầu Đổi) plus a textarea.
  - Buttons: Huỷ, "Đổi Email" (shows "Đang Đổi…" while saving).
- **Khoá / Mở Khoá Nick dialog**:
  - Explanatory text and "Lý Do Khoá" (preset chips + textarea, at least 3 characters).
  - "Ghi Chú (tuỳ chọn)".
  - For an unban: "Đang Khoá Vì … từ …".
  - "Lịch Sử" list (Khoá / Mở).
- **Evidence**: `pretty/pages_admin_users-387f13fe2ff54e9f.js:524-2237`.

### `/admin/consult` — Đăng Ký Tư Vấn
- **Header**: description "Khách để lại liên hệ ở popup “Đăng Ký Tư Vấn” trên backcom.io. Mỗi lượt cũng báo về nhóm
  Telegram Backcom Workspace."
- **Controls**: status tabs Tất Cả / Mới / Đã Liên Hệ / Xong / Spam (badge colours: new amber, contacted sky, done
  green, spam red) and search "Tìm theo tên, email, số điện thoại hoặc Telegram".
- **Cards** (not a table), each showing:
  - Name, status badge, "Sàn: …".
  - Phone, with tel: link, Zalo link and copy.
  - Email, with mailto: link and copy.
  - Telegram.
  - "Gửi từ {page}"; "Đã có tài khoản App #id" / "Chưa có tài khoản App".
  - IP hash, tooltip "10 ký tự đầu của mã băm IP — không phải IP".
  - Nguồn, Quốc gia, "Xử lý bởi".
- **Card actions**: "Đã Liên Hệ", "Xong", "Spam", "Về Mới", and "Ghi Chú" / "Sửa Ghi Chú" (internal note textarea;
  "Lưu Ghi Chú", toast "Đã lưu ghi chú").
- **Empty states**: "Không còn đăng ký nào chờ liên hệ." / "Chưa có đăng ký nào."
- **Backend link**: maps 1:1 onto our `consult_leads` (`POST /api/consult`).

### `/admin/fb-leads` — Khách Nhóm Facebook
- Same card layout as consult.
- Description: "Khách để lại số điện thoại khi xin vào nhóm Facebook — tiện ích Chrome tự gửi về đây."
- Filters: status (Tất Cả, …), group filter "Tất Cả Nhóm", search "Tìm theo tên, số điện thoại hoặc câu trả lời".
- Card actions: " Gọi", " Zalo", " Chép Số", "Không trả lời"; badge "Có Tài Khoản App #"; "xin vào {group}"; first
  seen time (VN).

### `/admin/user-exchanges` — Kết Nối Sàn Crypto
- **Header**: description "Duyệt kết nối mới, tra UID và cộng / trừ ví khách."
- **Controls**: status tabs Tất cả / Chờ duyệt / Đã duyệt / Từ chối / Ngừng; search "Tìm email, tên, UID, sàn, địa chỉ
  ví…"; "Bộ lọc" drawer (status, exchange, user id, created from/to, sort).
- **Columns**:
  - **Khách**: name, email, "Ví {balance}" or "Tạo ví".
  - **Sàn & UID**: logo, name, UID + copy ("Sao chép UID"), type badge Thủ công / Tự động.
  - **% hoàn**: Binance only, "Spot x · Fut y", pencil "Sửa % hoàn".
  - **Trạng thái**: badge; when rejected, the reject reason in red below.
  - **Thời gian**: "Kết nối {date}", "Hoàn gần nhất {date | Chưa có}".
  - **Thao tác**: Duyệt, Từ chối, "Cộng / trừ ví", Xoá.
- **Dialogs**:
  - Approve (confirm, "Approve exchange").
  - Reject: "Reject User Exchange", reason required; "This will be visible to the user."
  - Delete: "Delete User Exchange … This action cannot be undone."
  - Create wallet.
  - "% hoàn Binance": UID, hint "% phí Backcom hoàn. Để trống = mặc định. Spot: Binance tự hoàn thêm 20%.", fields Spot
    (%) and Futures (%) with "(mặc định)" placeholders, buttons Huỷ / Lưu.
  - **Update Wallet Balance**: "A positive amount adds cashback, a negative amount deducts. Both need a code sent to
    the root admin email."
    - Shows Current Balance; Amount ("Use a negative number to deduct."); Note (required, ≤500).
    - "Send Code To Email" → Verification code ("6-digit code", "Sent to … Valid for 10 minutes.", "Resend code").
    - Confirm button: "Confirm Credit" / "Confirm Deduction".

### `/admin/user-forex-exchanges` — Forex User Exchanges
- **Header**: description "Manage forex exchange connections", button "Bulk Sync".
- **Controls**: search "Tìm email, tên, số tài khoản MT, UID, sàn…" and a "Filters" dialog ("Filter Connections").
- **Columns**:
  - User: name, email, "UID …".
  - Exchange.
  - Connection Data: "Rebate: · Volume: · Lots: · Last Sync:"; "Reason:" when rejected.
  - Status (sortable).
  - Date (sortable).
  - Actions as icon buttons: View Detail, Approve, Reject, Trigger Sync, Sync History, Delete.
- **Dialogs**:
  - "Connection Detail": User, Exchange, Connection Data, Created, Last Sync.
  - "Sync History": columns Synced At, Volume, Lots, Rebate, Period.
  - "Reject Forex Connection" ("Provide a reason visible to the user.").
  - Delete ("Delete the {exchange} connection for {user}? This action cannot be undone.").

### `/admin/referrals` — Referrals Management
- **Header**: description "Manage users with referrals and their reward information".
- **Controls**: search "Search by email, name, or UID..."; "Sort by:" Created At / Email; "Direction:" Descending /
  Ascending; reload.
- **Columns**: User ("UID: …"), Email, Referrals Count, Actions ("View Details" → `/admin/referrals/{id}`).

### `/admin/referrals/[userId]` — Referral Details
- **Header**: "Back to Referrals".
- **Stat cards**: Total Referred, Total Volume, Total Reward, Claimed Reward, Pending Reward (USDT).
- **"Referral Configuration"** card ("Configure referral reward settings for this user", "Edit"):
  - "Reward per Million (USDT)" with hint "Reward amount in USDT per million volume".
  - "Max Volume (Millions)" with hint "Maximum volume in millions to calculate reward".
  - Buttons: Save / Cancel.
- **"Referred Users"** table: User (UID), Joined Date, Volume, Reward.

### `/admin/tickets` — Ticket Hỗ Trợ
- **Header**: description "Khách tạo ticket ở Hỗ trợ; gửi video xác minh ví cũng tự mở ticket. Trả lời ở đây sẽ email
  báo khách."
- **Controls**: status tabs Chờ trả lời / Chờ khách / Đã xong / Tất cả; topic select "Mọi chủ đề" (Chung, Tài khoản,
  Rút tiền, Hoàn phí, Xác minh ví); search "Tiêu đề, email, #id"; reload.
- **List**: rows show subject, user, category, status, time. Empty state: "Không có ticket nào."

### `/admin/tickets/[id]`
- Back link "Tất cả ticket"; thread bubbles labelled Bạn / Backcom / Khách / Hệ thống.
- Composer: placeholder "Trả lời khách… (Ctrl + Enter để gửi). Khách nhận email báo có trả lời.", checkbox "Đóng ticket
  sau khi gửi", button "Gửi" or "Gửi & đóng".
- Side panel:
  - Khách.
  - "Ví cần xác minh" (status labels Chờ khách quay / Chờ duyệt video / Đã duyệt / Đã từ chối / Bỏ dở; "Khách đã xoá
    ví này."; link "Mở trang Duyệt Ví").
  - Trạng thái select.

## 3. Finance

### `/admin/requests` — Payout Requests (withdrawal queue)
- **Header**: "Payout Requests", description "Hàng chờ rút tiền, rủi ro từng lệnh và dòng tiền đã chi. Bấm một dòng để
  xem nhanh hồ sơ.", button "Làm mới".
- **KPI cards** (rounded-2xl, white/[0.03]; tones warn and error):
  - "Hàng chờ duyệt": count, sum, "Lệnh cũ nhất chờ {rel}" / "Không có lệnh nào đang chờ".
  - "Rủi ro trong hàng chờ": high/medium/low counts, "Chấm n lệnh cũ nhất", foot "Theo bộ luật kiểm toán".
  - "Đã chi 30 ngày": sum, 30-bar sparkline (lime `#8DFF08`), "7 ngày: … USDT · từ chối 30 ngày: …".
  - "Hàng chờ theo mạng": by network, or "Không có lệnh chờ.".
- **Proof of Reserve card**:
  - Title "Proof of Reserve", subtitle "Số dư ví sàn so với ví khách", "Cập nhật …".
  - Donut "Tỷ trọng dự trữ theo sàn", "Tổng dự trữ".
  - Rows: Dự trữ trên sàn, Tổng ví khách (đang nợ), Tỷ lệ bao phủ ("{x}x · đủ | sát | thiếu"); warning "Dự trữ thấp
    hơn tổng ví khách … — cần nạp thêm trước khi chi lớn."
- **Filters**:
  - Status tabs with counts: Chờ duyệt (default) / Đã duyệt / Hoàn tất / Từ chối / Tất cả.
  - Network select "Mọi mạng".
  - Search "Tìm theo tên, email hoặc địa chỉ ví (trang hiện tại)…" (client-side, current page only).
  - `type=withdraw`, `perPage=15`.
- **Two-pane layout**: the table on the left and a sticky quick-view panel on the right.
- **Columns**:
  - Khách: initial avatar, name or "Unnamed User", email.
  - Số tiền (right-aligned, `font-display`).
  - Mạng · ví nhận: network icon and label, short address + copy.
  - Rủi ro: pill "{score} cao|TB|thấp", tooltip lists the top flags.
  - Thời gian: relative time; the badge shows when not pending.
  - Actions: approve (green check, "Duyệt chi") and reject (red X) shown only while pending; "Kiểm toán" → audit page.
- **Quick view**:
  - Empty: "Chọn một lệnh để xem nhanh" / "Điểm rủi ro, đối soát ví, nguồn cashback và lịch sử rút của khách hiện ở
    đây."
  - Content: risk ring "Điểm rủi ro {n}", account age "n ngày tuổi", amount, note, on-chain id; flags (or "Không có dấu
    hiệu bất thường theo bộ luật.", "+n cờ khác"); ledger mini (Ví / Theo sổ / Ví dư / Lệch / khớp); "Cashback theo
    sàn · {total} USDT"; "Rút gần nhất · đã chi … · đang xét".
  - Buttons: Duyệt, Từ chối, "Mở hồ sơ kiểm toán đầy đủ".
- **Approve dialog** (module 4105): transaction hash (required) and note. **Reject dialog**: reason.
- **Toasts**: "Payout approved successfully" / "Request rejected successfully" / errors.
- **Empty states**: "Không có lệnh rút nào đang chờ duyệt" / "Không có lệnh rút" / "Không có lệnh nào khớp tìm kiếm
  trên trang này".

### `/admin/requests/[id]` — Kiểm Toán Yêu Cầu Rút #{id}
- **Header**: breadcrumb "Payout Requests"; description "Đối soát số dư, nguồn tiền cashback, hành vi rút và tài khoản
  liên kết. Chỉ đọc — duyệt hay từ chối là quyết định của admin."; buttons "Kiểm tra lại", "Duyệt chi", "Từ chối".
- **Sections**:
  - "Yêu cầu": USDT, Trạng thái, Tạo lúc, Mạng, Ví nhận (copy, "Mở trên explorer"), Ví thêm lúc, On-chain, Ghi chú.
  - "Kết luận rủi ro": ring (r=50), "{n} cờ · theo luật", flags grouped Cao / Trung bình / Thấp.
  - "Đối soát sổ giao dịch ↔ số dư ví": Cashback, Admin cộng (deposit), Thưởng giới thiệu, "+ Đổi thưởng Rewards Hub
    (voucher USDT)", "− Rút (chờ / đã duyệt / hoàn tất)", "= Số dư theo sổ", "Số dư ví thực tế (n ví)", "Chênh lệch
    (dung sai …)", Khớp / Ví dư + / Ví thiếu, plus an explanatory note.
  - "Dòng tiền theo tháng": bars Tiền cộng vào / Rút ra.
  - "Cashback theo sàn" table: Sàn, Số lần, Phí khách trả, Cashback / phí, Volume.
  - "Lịch sử tiền cộng vào (n)": Ngày, Nguồn, Sàn · UID, Kỳ, Phí, Số tiền; collapsible "Xem tất cả n khoản" / "Thu
    gọn"; "(kết nối của user khác)" marker.
  - "Lịch sử rút (n)": "Đã chi … USDT · trung vị …".
  - "Khách hàng": Tài khoản (n ngày), email đã / chưa xác minh, 2FA bật / tắt, Đăng nhập cuối, Giới thiệu bởi, Quốc
    gia, Kết nối sàn.
  - "Ví nhận & tài khoản liên kết": Ví whitelist (n), "ví này", Khai báo cùng ví nhận, Đã rút về cùng ví, Cùng IP đăng
    nhập, Cùng UID sàn.
  - Footer: "Hồ sơ dựng lúc … Điểm rủi ro: mỗi cờ Cao +30, Trung bình +12, Thấp +4 (tối đa 100)…".

### `/admin/wallet-reviews` — Duyệt Ví On-Chain
- **Header**: description "Khách thêm ví on-chain phải quay video: hồ sơ sàn có UID → trang Nạp có đúng địa chỉ → mã
  xác minh. Chỉ rút được về ví khi đã duyệt. Video tự xoá sau hạn lưu."
- **Google Drive status line**: "Google Drive: đã kết nối {email}" or "Chưa kết nối Google Drive — khách chưa gửi video
  được"; "Thiếu GDRIVE_CLIENT_ID / SECRET trong .env"; buttons Kết nối / Kết nối lại.
- **Status tabs**: Chờ duyệt, Chờ khách quay, Đã duyệt, Từ chối, Bỏ dở.
- **Two-pane layout**: list on the left (customer, network, address, "ví dùng chung n TK") and a detail panel on the
  right.
- **Detail panel**:
  - Fields: Khách, Mạng, Địa chỉ, "Mã phải thấy trong video", Video (n giây · n MB), "UID đã kết nối (đã duyệt)";
    shared-wallet warning.
  - Safety notice "Chỉ xem video tại đây…".
  - Button "Xem video (được ghi nhật ký)" (loads a blob).
  - 4-item checklist with "Đã kiểm".
  - Reject reason input; buttons "Từ chối" and "Duyệt ví" (disabled until the video was watched and all checks are
    ticked).
- **Empty states**: "Không có yêu cầu nào.", "Chọn một yêu cầu để xem video".

### `/admin/transactions` — Giao Dịch
- **Header**: description "Tiền vào ví khách, tiền rút và mọi giao dịch. Bấm một sàn hoặc một khách ở phần tổng quan để
  lọc bảng."
- **Header controls**: range tabs 7 ngày / 30 ngày / 90 ngày / 12 tháng / Tất cả (stored in `bc.adminTxRange`), "Xuất
  báo cáo", "Làm mới".
- **Overview**: totals per type (Cashback, Rút tiền, Thưởng giới thiệu, Admin cộng); top exchanges and top customers
  (click to filter).
- **Filters**:
  - Type chips: Tất cả, Cashback, Rút tiền, Thưởng giới thiệu, Admin cộng.
  - Status: Mọi trạng thái, Chờ, Đã duyệt, Hoàn tất, Từ chối.
  - "Lọc nâng cao" drawer: All Status / Pending / Approved / Completed / Rejected; All Types / Cashback / Withdraw /
    Deposit; Date From, Date To, Username, Address, Per Page.
  - Active filter chips ("Sàn: …", "Khách: …", "Ví: …", "Từ …", "Đến …") with "Bỏ" and "Bỏ hết".
- **Bulk bar**: "Đã chọn n giao dịch", "Duyệt tất cả", "Từ chối tất cả".
- **Columns** (sortable headers): Thời gian, Khách, Loại, Sàn, Số tiền, Trạng thái, Actions (Approve, Reject, View
  Details).
- **Transaction Details modal**: Transaction ID, Type, Amount, Status, Exchange, Username, Email, Created At, Updated
  At, Onchain Transaction ID, User Exchange UUID, Detail, Note; "Internal Transaction" badge.
- **Export panel**: title "Export Monthly Report", subtitle "Generate Excel report with cashback, withdrawal, and bonus
  data"; Start Month / End Month pickers (month + year selects, January–December); validation messages; buttons
  "Export Excel Report" / "Exporting...".
- **Confirms**:
  - "Approve this transaction?" / "Approve n transactions?"; "The user will be notified…".
  - "Reject this transaction?" with the reason field "Reason (optional, shown to the user)".

### `/admin/crypto-payouts` — Duyệt Hoàn Phí Crypto
- **Header**: description "Thứ Hai 9h sáng (giờ VN) hệ thống tự tổng kết tuần trước…"; button "Tổng kết tuần trước
  ({exchange})" ("Đang tổng kết…").
- **Batch table**: Kỳ, Sàn, Trạng thái (Chờ duyệt / Đã cộng tiền / Đã từ chối), Khách, Volume, Hoa hồng sàn, Backcom
  trả, Tổng kết lúc.
- **Batch detail**:
  - Line "Tỷ lệ: sàn tự hoàn x% + Backcom y% của phí. Phí = hoa hồng × 100 / d. Tổng kết … · xử lý …".
  - Buttons "Tổng kết lại", "Từ chối", "Duyệt & cộng {amount}".
  - Rows table: Khách, UID, Volume, Hoa hồng sàn, Phí, Sàn tự hoàn, Backcom cộng ví, Trạng thái.
- **Dialogs**: reject confirm; "Duyệt và cộng tiền?" plus the email-code step.

### `/admin/exness-turbo` — Exness Turbo
- **Header**: rules paragraph (tiers and SR %) and button "Quét Lại Từ 01/11".
- **Period table**: Kỳ ("Tháng m/yyyy"), Trạng thái, Khách, Lệnh ≤ 5 phút, Lot, Hoàn phí, Trả khách, Exness trả (ước),
  Hạn trả.
- **Period detail**:
  - Totals line.
  - Buttons: "Chốt Kỳ" (disabled with "Kỳ phải kết thúc ít nhất 1 ngày"), "Mở Lại", "Trả Vào Ví {amount}".
  - Rows: Khách, Lệnh, Thưởng kỳ, Cộng dồn, Trả, Trạng thái; flags "Cần Xem: …"; "Giữ lại" / "Thả".
- **Order drill-down**: up to the latest 1,000 orders; columns Đóng lúc (VN), TK, Mã, Giữ, Bậc, Thưởng.
- **Dialogs**: lock, reopen, hold with reason, pay with email code.

### `/admin/affiliate-import` — Affiliate Import
- **Header**: "Import affiliate data from Excel/CSV files for exchanges".
- **Form**:
  - Drop zone ".xlsx,.xls,.csv up to 10MB".
  - Exchange select.
  - Quick Select Last Week / Last Month.
  - Import Time From / To ("From" must be before "To").
  - Button "Preview Data".
- **Preview**:
  - KPIs: Total Rows, Valid Rows, Will Update, Issues, Total Volume, Total Cashback.
  - Tabs "With cashback (n)" / "All rows (n)".
  - Columns: Row, UID, Fee Profit, Trading Volume, Status, Details (User, Fee Change, Wallet Amount, Cashback,
    Duplicate time period / Current Total / New Total / Found in).
- **Import**: button "Import Data (n rows)" → confirm "Xác nhận import và cộng tiền" ("Import n dòng dữ liệu affiliate
  của {exchange}, cộng khoảng {amount} vào ví khách. Không hoàn tác được.") plus the email code.
- **Result**: KPIs Imported, Duplicate Period, Skipped, Failed, Wallet Credited, Users Credited; a "Not imported (n)"
  table (User, Wallet Added, Existing range, Found on exchange #) and the rollback note.

### `/admin/affiliate-data` — Affiliate Data
- **Controls**: exchange combobox (required; "Select an exchange to view its affiliate data."); Sort By Total Refs /
  Total Volume; Sort Order; Items Per Page.
- **Columns**: Inviter (name, email, "Code: …"), Total Refs, Total Volume, Total Cashback, Total Acc Fee, Actions "View
  Details".
- **Detail modal** "Affiliate Data Detail":
  - Inviter Information (Name, Email, Referral Code).
  - Summary: Total Refs, Volume, Cashback, Acc Fee.
  - "User Exchanges" table: Exchange, UID, Trading Volume, Acc Fee, Affiliate Data Count.

## 4. Marketing

### `/admin/campaigns` — Campaigns
- **Header**: description "Manage exchange campaigns and promotions", button "New Campaign".
- **KPIs**: Total Campaigns, Active, Scheduled.
- **Filters**: search "Search campaigns...", All Exchanges, All Tags (On going / Ended / Coming soon / Exclusive),
  Start Date From / To, End Date From / To.
- **Cards**: thumbnail (or "No thumbnail"), exchange, tag, dates; Edit / Delete.
- **Modal** "Create Campaign" / "Edit Campaign" (EN/VI tabs: "Fill in both English and Vietnamese content; empty
  Vietnamese fields fall back to English."):
  - Exchange, Title, Description, Content, Thumbnail per locale (drop zone "PNG, JPG, GIF up to 2MB").
  - Link to Post, Tag, Start Date, End Date.

### `/admin/short-links`, `/admin/short-links/[slug]` — Link Rút Gọn
- **Header**: description "Mọi link go.backcom.io (link ref sàn, link trong bài, trang bio) và click đến từ đâu…";
  button "Tạo Link"; range Hôm nay / 7 / 14 / 30 / 90 ngày.
- **Tabs**: Tất Cả Link / Click Từ Đâu / Đăng Ký App / Gắn Với Sàn.
- **KPIs**: Click, Người bấm riêng, Có gắn nguồn, Số link.
- **Link table**: slug "go.backcom.io/…" (copy; "(tắt)" when off), target, clicks, "So kỳ trước", "Nguồn chính", "Từ
  trước tới nay", "Sửa".
- **Charts**: Click theo ngày; Kênh; Nguồn; Trang giới thiệu; "Chiến dịch / bài viết ra click · utm_campaign".
- **Đăng Ký App tab**: KPIs Đăng Ký App, Biết Nguồn, Nguồn Lớn Nhất, Cách Đăng Ký; "Đăng ký theo ngày"; "Đăng ký theo
  nguồn" (Lần Chạm Cuối / Đầu).
- **Detail page**: target, redirect code, "· ĐANG TẮT", "Sửa Link", "Mở go.backcom.io", KPIs, "Đến từ đâu", "Chiến dịch
  / bài".
- **Source labels**: module 83273 map (post, bio, broker, bonus, home, telegram, zalo, email, video, sidebar, satellite,
  article_*, broker_*, popup, test).

### `/admin/bio`, `/admin/bio/[slug]` — Link Bio
- **List page**:
  - KPIs: Lượt xem, Người xem riêng, Click nút (CTR), Click link ref.
  - Columns: Kênh, Link kênh (TikTok, copy), Xem, Click, CTR, Click ref, Nút nhiều click nhất; status Đang chạy / Đang
    tắt; actions Chi tiết, Sửa trang.
- **Detail page**:
  - Funnel: Xem trang bio → Bấm một nút → Qua link ref.
  - Theo ngày; "Từng nút trên trang" (Nút, Đích, Click, Người riêng, Tỉ lệ / xem).
  - "Link ref theo sàn"; Thiết bị / Hệ điều hành / Quốc gia.

### `/admin/events`, `/admin/events/[id]`, `/admin/events/create`, `/admin/events/edit/[id]`
- **List** "Events Management" ("Manage and organize your events"):
  - Button "Create Event".
  - Filters: "Search events...", status (All Status / Active / Inactive), "Event type...", "Start from" date.
  - Bulk bar "n event(s) selected": Activate / Deactivate.
  - Columns: Event (thumbnail, title, slug), Type, Reward Points, Status, Start Date, Actions (View / Edit / Delete).
- **Detail**:
  - Header: "Slug: …", Edit, Delete.
  - "Basic Information": Type, Reward Points, Status, Requires Check (Yes / No).
  - "Event Dates": Start Date, End Date.
  - Social Link; Description / English Description; Details / English Details.
  - Metadata: Created At, Updated At.
- **Form** (module 24134), three sections:
  - "Basic Information": Title *, Slug (with "Auto": "Auto-generates from title. Edit manually to customize."), English
    Title, Type *, Reward Points *, Status *, Thumbnail URL, Description, English Description.
  - "Additional Information": Start Date, End Date, Social Link, Requires Check, Details, English Details.
  - "Configuration": tabs Form Builder (key/value rows, "Add Field", dot notation) and JSON Editor.
  - Buttons: Cancel, "Create Event" / "Save Changes".

### `/admin/events/statistics`
- Cards: Total Events, Active Events, Inactive Events, Total Rewards Distributed.
- "Events by Type" bars.

### `/admin/inventory` (+ `[id]`, `create`, `edit/[id]`, `statistics`)
- **List** "Inventory Management":
  - Button "Add Inventory".
  - Filters: search by name, type (All Types / Swag / Cash), status, stock (All Stock / In Stock / Out of Stock).
  - Bulk bar "n item(s) selected".
  - Columns: Item, Type, Points, Stock, Status, Actions.
- **Detail**: Points Required, Cash Amount (USDT), Stock, Limit per User, Available Countries.
- **Form** (module 38907), three sections:
  - "Basic Information": Type * (radio Swag / Cash), Status *, Name *, English Name, Slug (Auto).
  - "Pricing & Stock": Points, Unit * (Pieces / Set / Cash), Stock, Cash Amount (USDT), Limit per User ("0 = no limit").
  - "Media & Description".
- **Statistics**: Total Items, Active, Inactive, Out of Stock Items, Total Stock Value, Items by Type, "Refresh
  Statistics".

### `/admin/reward-histories` — Reward Histories
- **Header**: description "Manage user redemptions (swag and cash)".
- **Filters**: "Note contains...", type (All types / Swag / Cash), status (All statuses / Pending / Delivery /
  Complete), User ID, Reload.
- **Columns**: ID, User, Type, Points, Qty, Status, Note, actions.
- **Inline editing**: "Edit" turns Status and Note into a select and an input; Save / Cancel.

### `/admin/marketing/*`
Lower priority for the v1 backend; listed so the rebuild has full coverage.

- **email**: campaign composer list.
- **email/editor**: block editor with blocks Logo, Tiêu đề, Văn bản, Ảnh, Nút bấm, Hai cột, Phân cách, Khoảng trống,
  HTML; "Footer thương hiệu Backcom.io"; render / test.
- **templates**: "Mẫu email".
- **automations**: groups "Định Kỳ" and "Theo Hành Vi"; per automation 7 / 30-day and total counts, "Lỗi 30 ngày", "Đã
  huỷ nhận"; toggles "Bật / Tắt gửi thật".
- **audience**:
  - Contacts with filters (language, Telegram linked, exchange Exness / HFM / XM / Vantage).
  - Sorts: Đăng ký mới nhất, Đăng ký cũ nhất, Hoàn phí cao nhất, Số dư cao nhất, Hoạt động gần nhất, Email A → Z.
  - CRM tab KPIs: Tổng Có Email, Đang Có Trong CRM, Đã Có Tài Khoản Backcom.io, Đã Huỷ Nhận Mail, Đang Hoạt Động, Đã Rời
    IB.
  - Suppression list (reasons Tệp khách IB / đối tác, Mail test, Mail sai / ảo, Khác).
  - Export to blob.
- **segments**: Nhóm Hệ Thống / Nhóm Động / Nhóm Tĩnh; rule builder with "Trạng Thái (Có / Không)", "Con Số", "Thuộc
  Tính"; live count; system groups cannot be edited.
- **preview**: kind select (Báo cáo tuần, Chào mừng #1–3, Lịch kinh tế, Hoàn phí đầu tiên, Tiền chờ rút, Kết nối bị
  kẹt, Lâu không giao dịch, Cột mốc), locale, user id, send test.
- **performance** (+ `[kind]/[period]`):
  - Columns: Chiến Dịch, Ngày Gửi, Đã Gửi, Tỷ Lệ Mở, Tỷ Lệ Bấm, Trả Về + Spam, Huỷ Đăng Ký.
  - Detail: "Mở / Bấm Theo Giờ (48 Giờ Đầu)", "Link Được Bấm Nhiều Nhất", recipients table (Email, Tên, Nguồn, Trạng
    Thái, Gửi Lúc, Mở Lúc, Bấm Lúc).
- **subscribers**: placeholder page.

## 5. Content

- **`/admin/academy`** ("Courses, lessons and quizzes. Published courses sync to backcom.io/academy."):
  - Course list with reorder and delete ("Delete this course?").
  - `create` / `edit/[id]`: course form (module 2939) plus Lessons and Quizzes tabs with reorder and delete dialogs.
  - `categories`: CRUD dialog (name, name_vi, slug, description(_vi), order, is_active).
  - Shared labels: Beginner / Intermediate / Advanced, Draft / Published / Coming soon, Public / Members, English /
    Tiếng Việt.
- **`/admin/blog`** "Blog Posts" ("Manage your blog posts and articles"):
  - Columns: Post, Category, Status, Created.
  - `create` / `edit/[id]` form (module 3299: title, slug, excerpt, rich content, category, is_published, author_name).
- **`/admin/categories`** "Categories" ("Manage blog categories and topics"):
  - Columns: Name, Slug, Posts, Status, Created.
  - `create` / `edit/[id]` (module 5838).

## 6. Website CMS (editor role allowed)

- **`/admin/site/exchanges`** "Sàn & Hoàn Phí":
  - List with filter Mọi thị trường / Forex / Crypto.
  - Columns: Sàn, Thị trường, Hoàn tiêu đề / tối đa, Thanh toán, Ô hoàn · Video, app link; "Mở trên backcom.io".
  - "Thêm sàn lên website" creates a draft profile from an app exchange.
- **`/admin/site/exchanges/[id]`**:
  - Tabs: Thông tin chung · Mô tả · Hướng dẫn · SEO & FAQ · Tiền & Link; "Chưa lưu" indicator; " Lưu hồ sơ".
  - The tabs carry the profile fields in data-model.md, plus a rate table and an instruments editor.
  - Editors see only the text parts.
- **`/admin/site/videos`**: exchange, YouTube link, region (VN / global), title, order, status.
- **`/admin/site/account-types`**: list (Loại tài khoản, Sàn, Nạp tối thiểu, Spread, Đòn bẩy, Hoàn phí) and a dialog
  form with a rebate ceiling check ("Mức hoàn vượt trần … — server sẽ từ chối").
- **`/admin/site/bonuses`** (+ `new`, `[id]`): list (Bonus, Thời gian, Hiển thị, Trang chủ) and the form in module 365.
- **`/admin/site/reviews`**:
  - Moderation list with bulk actions.
  - Edit form: author, body (≤1 link), 4 ratings, verified.
- **`/admin/site/posts`** (+ `new`, `[id]`): locale tabs, bulk publish, form in module 3674, translations
  (`?translationOf=`).
- **`/admin/site/categories`**: per-locale categories; "Chỉ admin chính được sửa".
- **`/admin/site/media`**: upload ("JPG, PNG, WebP hoặc GIF, tối đa 10MB…"), alt per locale, source URL.

## 7. Configuration

- **`/admin/exchanges`** "Exchanges" ("Manage the exchanges available for users to connect."):
  - Button "Add Exchange"; search; " Filter" dialog (Broker, Status, Broker Type, Sort By, Sort Direction, Created
    From / To, Items Per Page, Reset, Apply Filters).
  - Columns: Exchange, Broker, Type, Status (click to toggle), Auto Cashback, Auto Profit, Manual Cashback, Manual
    Profit, Actions (edit, delete).
  - `add` / `edit/[id]`: the Exchange form (module 4270).
- **`/admin/settings`** "Cài Đặt" ("Chỉnh có hiệu lực trong vòng 30 giây, không cần deploy. Mỗi lần lưu được ghi vào
  nhật ký admin. Khoá API, token và mật khẩu không nằm ở đây."):
  - Left: group nav ("Nhóm cài đặt": Rút tiền, Hoàn phí crypto, Thưởng, Telegram, Cảnh báo hệ thống, Thông tin chung).
  - Right: one card per key, with "Đã chỉnh · {who/when}" or "Đang dùng mặc định", buttons "Về mặc định" (confirm),
    "Huỷ thay đổi", "Lưu".
  - Field lists are in data-model.md under Settings.
- **`/admin/404`**: "Not Found".
